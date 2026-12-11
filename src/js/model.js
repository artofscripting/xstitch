/*
 * The pattern: full crosses, fractional stitches, backstitch, palette,
 * undo/redo history, confetti analysis and save/load. No DOM in here.
 *
 * Stitch storage
 *   cells[i]  0 = bare fabric, else (palette index + 1) for a full cross
 *   frac      Map(cell index -> parts[]), part = { t, o, c }
 *               t 'h' half          o '/' or '\'
 *               t 'q' quarter       o 'tl' | 'tr' | 'br' | 'bl' (corner it starts from)
 *               t 't' three-quarter o = the corner its short leg comes from
 *   back      [{ x1, y1, x2, y2, c }] in grid-line units (0.5 steps allowed)
 * Parts, palette entries and backstitch segments are never mutated in place,
 * which is what makes the shallow undo snapshots safe.
 */
(function (root) {
  'use strict';
  var XS = root.XS = root.XS || {};
  var C = XS.Color;

  var MAX_SIDE = 500;
  var BIT = { tl: 1, tr: 2, br: 4, bl: 8 };
  var OPP = { tl: 'br', tr: 'bl', br: 'tl', bl: 'tr' };
  var TYPE_NAME = { h: 'half', q: 'quarter', t: 'three-quarter' };
  var TYPE_CODE = { 'half': 'h', 'quarter': 'q', 'three-quarter': 't' };

  /** Which corners of the square a part occupies, as a bit mask. */
  function mask(part) {
    if (part.t === 'h') return part.o === '/' ? 10 : 5;
    if (part.t === 'q') return BIT[part.o];
    return 15 & ~BIT[OPP[part.o]];
  }

  var P = null;
  var version = 0, dirty = false, statsCache = null;
  var listeners = [];
  var undoStack = [], redoStack = [], pending = null;

  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

  function blank(w, h) {
    return {
      id: uid(), name: 'Untitled pattern', w: w, h: h,
      cells: new Uint16Array(w * h), frac: new Map(), back: [], palette: [],
      fabric: XS.Calc.defaults(), notes: '', ort: { log: [], memo: '' }
    };
  }

  function touch() { version++; dirty = true; statsCache = null; }
  function emit(kind) { for (var i = 0; i < listeners.length; i++) listeners[i](kind); }
  function inside(x, y) { return x >= 0 && y >= 0 && x < P.w && y < P.h; }

  /* ---------- reading ---------- */

  function fullAt(x, y) { return inside(x, y) ? P.cells[y * P.w + x] - 1 : -1; }
  function partsAt(x, y) { return inside(x, y) ? P.frac.get(y * P.w + x) || null : null; }
  function colorAt(x, y) {
    var f = fullAt(x, y);
    if (f >= 0) return f;
    var parts = partsAt(x, y);
    return parts ? parts[parts.length - 1].c : -1;
  }
  function hasStitches() {
    if (!P) return false;
    if (P.frac.size || P.back.length) return true;
    for (var i = 0; i < P.cells.length; i++) if (P.cells[i]) return true;
    return false;
  }

  /* ---------- stitching ---------- */

  function setFull(x, y, c) {
    if (!inside(x, y)) return false;
    var i = y * P.w + x;
    if (P.cells[i] === c + 1 && !P.frac.has(i)) return false;
    P.cells[i] = c + 1; P.frac.delete(i); touch();
    return true;
  }

  function clearCell(x, y) {
    if (!inside(x, y)) return false;
    var i = y * P.w + x;
    if (!P.cells[i] && !P.frac.has(i)) return false;
    P.cells[i] = 0; P.frac.delete(i); touch();
    return true;
  }

  /** Adds a half / quarter / three-quarter stitch, making room for it in the square. */
  function addPart(x, y, part) {
    if (!inside(x, y)) return false;
    var i = y * P.w + x, full = P.cells[i] - 1, next;
    if (full >= 0) {
      // Splitting a full cross: its color keeps whatever the new part leaves free.
      next = [part];
      if (full !== part.c) {
        if (part.t === 'q') next.unshift({ t: 't', o: OPP[part.o], c: full });
        else if (part.t === 't') next.unshift({ t: 'q', o: OPP[part.o], c: full });
      }
      P.cells[i] = 0;
    } else {
      var cur = P.frac.get(i) || [], m = mask(part), q;
      for (q = 0; q < cur.length; q++) if (cur[q].t === part.t && cur[q].o === part.o && cur[q].c === part.c) return false;
      next = [];
      for (q = 0; q < cur.length; q++) {
        var pm = mask(cur[q]);
        if (!(pm & m)) next.push(cur[q]);
        // an overlapped part of another color keeps the corners the new part leaves free
        else if (cur[q].c !== part.c) pushRemainder(next, pm & ~m, cur[q].c);
      }
      next.push(part);
    }
    P.frac.set(i, next); touch();
    return true;
  }

  /** Re-expresses the leftover corners of a trimmed part as a half or as quarters. */
  function pushRemainder(list, bits, c) {
    if (bits === 5) { list.push({ t: 'h', o: '\\', c: c }); return; }
    if (bits === 10) { list.push({ t: 'h', o: '/', c: c }); return; }
    for (var corner in BIT) if (bits & BIT[corner]) list.push({ t: 'q', o: corner, c: c });
  }

  function addBack(x1, y1, x2, y2, c) {
    if (x1 === x2 && y1 === y2) return false;
    for (var i = 0; i < P.back.length; i++) {
      var b = P.back[i];
      if (b.c !== c) continue;
      if ((b.x1 === x1 && b.y1 === y1 && b.x2 === x2 && b.y2 === y2) || (b.x1 === x2 && b.y1 === y2 && b.x2 === x1 && b.y2 === y1)) return false;
    }
    P.back.push({ x1: x1, y1: y1, x2: x2, y2: y2, c: c }); touch();
    return true;
  }

  function distToSegment(px, py, b) {
    var vx = b.x2 - b.x1, vy = b.y2 - b.y1, len2 = vx * vx + vy * vy;
    var t = len2 ? ((px - b.x1) * vx + (py - b.y1) * vy) / len2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    return Math.hypot(px - (b.x1 + t * vx), py - (b.y1 + t * vy));
  }

  /** Unpicks backstitch lines passing within `tol` stitch units of a point. */
  function eraseBackNear(px, py, tol) {
    var keep = P.back.filter(function (b) { return distToSegment(px, py, b) > tol; });
    if (keep.length === P.back.length) return false;
    P.back = keep; touch();
    return true;
  }

  /** Flood-fills the connected area of full crosses (or bare fabric) with a color. */
  function fill(x, y, c) {
    if (!inside(x, y)) return 0;
    var w = P.w, h = P.h, cells = P.cells, start = y * w + x;
    if (P.frac.has(start)) return setFull(x, y, c) ? 1 : 0;
    var from = cells[start], to = c + 1;
    if (from === to) return 0;
    var stack = [start], n = 0;
    cells[start] = to;
    var visit = function (j) { if (cells[j] === from && !P.frac.has(j)) { cells[j] = to; stack.push(j); } };
    while (stack.length) {
      var i = stack.pop(), cx = i % w, cy = (i - cx) / w;
      n++;
      if (cx > 0) visit(i - 1);
      if (cx < w - 1) visit(i + 1);
      if (cy > 0) visit(i - w);
      if (cy < h - 1) visit(i + w);
    }
    touch();
    return n;
  }

  /** Replaces the whole chart (used when a pattern is generated from an image). */
  function setPattern(w, h, cells, palette) {
    P.w = w; P.h = h; P.cells = cells; P.palette = palette; P.frac = new Map(); P.back = [];
    touch();
  }

  /* ---------- palette ---------- */

  function findCode(code) {
    for (var i = 0; i < P.palette.length; i++) if (P.palette[i].code === code) return i;
    return -1;
  }

  function addColor(dmc) {
    var at = findCode(dmc.code);
    if (at >= 0) return at;
    P.palette = P.palette.concat([XS.DMC.toPaletteEntry(dmc, XS.Symbols.nextFree(P.palette))]);
    touch();
    return P.palette.length - 1;
  }

  /** Renumbers every stitch: map[oldIndex] = newIndex, or -1 to unpick it. */
  function remap(map) {
    var cells = P.cells, i, to;
    for (i = 0; i < cells.length; i++) if (cells[i]) cells[i] = map[cells[i] - 1] + 1;
    var frac = new Map();
    P.frac.forEach(function (parts, key) {
      var out = [];
      for (var q = 0; q < parts.length; q++) {
        var t2 = map[parts[q].c];
        if (t2 >= 0) out.push(t2 === parts[q].c ? parts[q] : { t: parts[q].t, o: parts[q].o, c: t2 });
      }
      if (out.length) frac.set(key, out);
    });
    P.frac = frac;
    var back = [];
    for (i = 0; i < P.back.length; i++) {
      var b = P.back[i];
      to = map[b.c];
      if (to >= 0) back.push(to === b.c ? b : { x1: b.x1, y1: b.y1, x2: b.x2, y2: b.y2, c: to });
    }
    P.back = back;
  }

  /** Deletes palette[idx]; its stitches move to `into` (old numbering), or are unpicked if into < 0. */
  function dropColor(idx, into) {
    var map = [];
    for (var i = 0; i < P.palette.length; i++) {
      var target = i === idx ? into : i;
      map.push(target < 0 ? -1 : target > idx ? target - 1 : target);
    }
    remap(map);
    P.palette = P.palette.filter(function (e, i2) { return i2 !== idx; });
    touch();
  }

  function labOf(entry) {
    var lab = [0, 0, 0];
    C.rgbToOklab(entry.rgb[0], entry.rgb[1], entry.rgb[2], lab, 0);
    return lab;
  }
  function labDist(a, b) { return (a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1]) + (a[2] - b[2]) * (a[2] - b[2]); }

  function nearestOther(idx) {
    var me = labOf(P.palette[idx]), best = -1, bd = Infinity;
    for (var i = 0; i < P.palette.length; i++) {
      if (i === idx) continue;
      var d = labDist(me, labOf(P.palette[i]));
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  /** Swaps a palette entry for another DMC shade; returns the index it ends up at. */
  function replaceColor(idx, dmc) {
    var existing = findCode(dmc.code);
    if (existing === idx) return idx;
    if (existing >= 0) { dropColor(idx, existing); return existing > idx ? existing - 1 : existing; }
    var palette = P.palette.slice();
    palette[idx] = XS.DMC.toPaletteEntry(dmc, P.palette[idx].symbol);
    P.palette = palette; touch();
    return idx;
  }

  /** Removes a color; any stitches in it merge into the closest remaining color. */
  function removeColor(idx) { dropColor(idx, P.palette.length > 1 ? nearestOther(idx) : -1); }

  /** Drops threads that no longer have a single stitch. Returns how many were removed. */
  function pruneUnused() {
    var per = stats().per, removed = 0;
    for (var i = per.length - 1; i >= 0; i--) {
      var s = per[i];
      if (s.full || s.half || s.quarter || s.three || s.back) continue;
      dropColor(i, -1); removed++;
    }
    return removed;
  }

  /* ---------- statistics ---------- */

  function stats() {
    if (statsCache) return statsCache;
    var per = [], i, stitched = 0;
    for (i = 0; i < P.palette.length; i++) per.push({ full: 0, half: 0, quarter: 0, three: 0, back: 0 });
    for (i = 0; i < P.cells.length; i++) if (P.cells[i]) { per[P.cells[i] - 1].full++; stitched++; }
    P.frac.forEach(function (parts) {
      stitched++;
      for (var q = 0; q < parts.length; q++) {
        var s = per[parts[q].c];
        if (parts[q].t === 'h') s.half++; else if (parts[q].t === 'q') s.quarter++; else s.three++;
      }
    });
    for (i = 0; i < P.back.length; i++) {
      var b = P.back[i];
      per[b.c].back += Math.hypot(b.x2 - b.x1, b.y2 - b.y1);
    }
    var tot = { full: 0, half: 0, quarter: 0, three: 0, back: 0 };
    for (i = 0; i < per.length; i++) for (var key in tot) tot[key] += per[i][key];
    statsCache = { per: per, total: tot, stitchedCells: stitched };
    return statsCache;
  }

  /* ---------- confetti ---------- */

  /** Groups of touching same-color full crosses (diagonals count as touching). */
  function components() {
    var w = P.w, h = P.h, n = w * h, cells = P.cells;
    var label = new Int32Array(n).fill(-1), sizes = [], stack = new Int32Array(n);
    for (var s = 0; s < n; s++) {
      var v = cells[s];
      if (!v || label[s] !== -1) continue;
      var id = sizes.length, size = 0, sp = 0;
      stack[sp++] = s; label[s] = id;
      while (sp) {
        var i = stack[--sp], x = i % w, y = (i - x) / w;
        size++;
        for (var dy = -1; dy <= 1; dy++) {
          var ny = y + dy;
          if (ny < 0 || ny >= h) continue;
          for (var dx = -1; dx <= 1; dx++) {
            var nx = x + dx;
            if (nx < 0 || nx >= w || (!dx && !dy)) continue;
            var j = ny * w + nx;
            if (label[j] === -1 && cells[j] === v) { label[j] = id; stack[sp++] = j; }
          }
        }
      }
      sizes.push(size);
    }
    return { label: label, sizes: sizes };
  }

  /** Flags stitches belonging to a same-color group of `maxSize` stitches or fewer. */
  function findConfetti(maxSize) {
    var comp = components(), n = P.cells.length;
    var maskArr = new Uint8Array(n), count = 0, groups = 0, i;
    for (i = 0; i < comp.sizes.length; i++) if (comp.sizes[i] <= maxSize) groups++;
    for (i = 0; i < n; i++) if (P.cells[i] && comp.sizes[comp.label[i]] <= maxSize) { maskArr[i] = 1; count++; }
    return { mask: maskArr, count: count, groups: groups };
  }

  /**
   * Merges each confetti stitch into the color most common around it
   * (ties go to the closest shade). Isolated stitches on bare fabric are kept.
   */
  function cleanConfetti(maxSize) {
    var comp = components(), w = P.w, h = P.h, cells = P.cells, next = cells.slice(), merged = 0;
    var labs = P.palette.map(labOf);
    var pickBest = function (tally, own) {
      var best = 0, top = 0, bd = Infinity;
      for (var key in tally) {
        var cnt = tally[key], d = labDist(labs[own - 1], labs[key - 1]);
        if (cnt > top || (cnt === top && d < bd)) { top = cnt; bd = d; best = Number(key); }
      }
      return best;
    };
    for (var i = 0; i < cells.length; i++) {
      var v = cells[i];
      if (!v || comp.sizes[comp.label[i]] > maxSize) continue;
      var x = i % w, y = (i - x) / w, solid = {}, any = {}, hasSolid = false, hasAny = false;
      for (var dy = -1; dy <= 1; dy++) {
        var ny = y + dy;
        if (ny < 0 || ny >= h) continue;
        for (var dx = -1; dx <= 1; dx++) {
          var nx = x + dx;
          if (nx < 0 || nx >= w || (!dx && !dy)) continue;
          var j = ny * w + nx, u = cells[j];
          if (!u || u === v) continue;
          any[u] = (any[u] || 0) + 1; hasAny = true;
          if (comp.sizes[comp.label[j]] > maxSize) { solid[u] = (solid[u] || 0) + 1; hasSolid = true; }
        }
      }
      if (!hasAny) continue;
      next[i] = pickBest(hasSolid ? solid : any, v);
      merged++;
    }
    if (merged) { P.cells = next; touch(); }
    return merged;
  }

  /* ---------- undo / redo ---------- */

  function snapshot() {
    return { w: P.w, h: P.h, cells: P.cells.slice(), frac: new Map(P.frac), back: P.back.slice(), palette: P.palette.slice() };
  }
  function restore(s) {
    P.w = s.w; P.h = s.h; P.cells = s.cells.slice(); P.frac = new Map(s.frac); P.back = s.back.slice(); P.palette = s.palette.slice();
    touch();
  }
  function trimHistory() {
    var bytes = 0;
    for (var i = undoStack.length - 1; i >= 0; i--) {
      bytes += undoStack[i].snap.cells.byteLength;
      if (bytes > 48e6 || undoStack.length - i > 100) { undoStack.splice(0, i + 1); break; }
    }
  }

  /** Call before changing stitches; pair with commit(). */
  function checkpoint(label) { pending = { label: label, snap: snapshot() }; dirty = false; }

  /** Records the checkpoint if anything actually changed. Returns true if it did. */
  function commit() {
    var changed = !!(pending && dirty);
    if (changed) { undoStack.push(pending); trimHistory(); redoStack.length = 0; }
    pending = null;
    if (changed) emit('change');
    return changed;
  }

  /** Abandons an in-progress checkpoint and puts the chart back as it was. */
  function rollback() {
    if (pending && dirty) { restore(pending.snap); emit('change'); }
    pending = null;
  }

  function transact(label, fn) { checkpoint(label); var out = fn(); commit(); return out; }

  function undo() {
    if (!undoStack.length) return null;
    var e = undoStack.pop();
    redoStack.push({ label: e.label, snap: snapshot() });
    restore(e.snap); emit('change');
    return e.label;
  }
  function redo() {
    if (!redoStack.length) return null;
    var e = redoStack.pop();
    undoStack.push({ label: e.label, snap: snapshot() });
    restore(e.snap); emit('change');
    return e.label;
  }

  /* ---------- save / load ---------- */

  function toJSON() {
    var w = P.w, rows = [], y, x;
    for (y = 0; y < P.h; y++) {
      var row = new Array(w);
      for (x = 0; x < w; x++) row[x] = P.cells[y * w + x] - 1;
      rows.push(row);
    }
    var fractional = [];
    P.frac.forEach(function (parts, key) {
      fractional.push({
        x: key % w, y: (key - key % w) / w,
        parts: parts.map(function (p) { return { type: TYPE_NAME[p.t], at: p.o, color: p.c }; })
      });
    });
    return {
      app: 'xstitch', version: 1, id: P.id, name: P.name, savedAt: new Date().toISOString(),
      width: w, height: P.h,
      fabric: Object.assign({}, P.fabric),
      palette: P.palette.map(function (e) { return { code: e.code, name: e.name, hex: e.hex, symbol: e.symbol }; }),
      rows: rows, // rows[y][x] = palette index, -1 = no stitch
      fractional: fractional,
      backstitch: P.back.map(function (b) { return [b.x1, b.y1, b.x2, b.y2, b.c]; }),
      notes: P.notes,
      ort: { log: P.ort.log.slice(), memo: P.ort.memo }
    };
  }

  function num(v, lo, hi, fallback) { v = Number(v); return isFinite(v) && v >= lo && v <= hi ? v : fallback; }

  function fromJSON(o) {
    if (!o || o.app !== 'xstitch' || !Array.isArray(o.rows) || !Array.isArray(o.palette)) throw new Error('This is not an XStitch project file.');
    var h = o.rows.length, w = h && Array.isArray(o.rows[0]) ? o.rows[0].length : 0;
    if ((h && !w) || w > MAX_SIDE || h > MAX_SIDE) throw new Error('Pattern size is missing or too large.');
    var np = blank(w, h), syms = XS.Symbols.list, x, y;
    if (typeof o.id === 'string' && o.id) np.id = o.id;
    np.name = String(o.name || np.name).slice(0, 120);

    np.palette = o.palette.map(function (e, i) {
      e = e || {};
      var known = XS.DMC.get(e.code);
      var hex = /^#[0-9a-f]{6}$/i.test(e.hex || '') ? e.hex.toUpperCase() : known ? known.hex : '#888888';
      var symbol = Array.from(String(e.symbol || syms[i % syms.length])).slice(0, 2).join('');
      return { code: String(e.code == null ? '?' : e.code), name: String(e.name || (known ? known.name : 'Custom')), hex: hex, rgb: C.hexToRgb(hex), symbol: symbol };
    });
    var n = np.palette.length;
    var okColor = function (c) { return Number.isInteger(c) && c >= 0 && c < n; };

    for (y = 0; y < h; y++) {
      var row = o.rows[y] || [];
      for (x = 0; x < w; x++) { var v = row[x]; np.cells[y * w + x] = okColor(v) ? v + 1 : 0; }
    }
    (Array.isArray(o.fractional) ? o.fractional : []).forEach(function (f) {
      if (!f || !Number.isInteger(f.x) || !Number.isInteger(f.y) || f.x < 0 || f.y < 0 || f.x >= w || f.y >= h || !Array.isArray(f.parts)) return;
      var parts = [], used = 0;
      f.parts.forEach(function (p) {
        var t = p && TYPE_CODE[p.type];
        if (!t || !okColor(p.color)) return;
        if (t === 'h' ? (p.at !== '/' && p.at !== '\\') : !BIT[p.at]) return;
        var part = { t: t, o: p.at, c: p.color };
        if (mask(part) & used) return;
        used |= mask(part); parts.push(part);
      });
      if (parts.length) { np.frac.set(f.y * w + f.x, parts); np.cells[f.y * w + f.x] = 0; }
    });
    (Array.isArray(o.backstitch) ? o.backstitch : []).forEach(function (b) {
      if (!Array.isArray(b) || b.length < 5 || !okColor(b[4])) return;
      var q = b.slice(0, 4).map(function (val) { return Math.round(Number(val) * 2) / 2; });
      if (q.some(function (val) { return !isFinite(val) || val < 0; }) || q[0] > w || q[2] > w || q[1] > h || q[3] > h) return;
      if (q[0] === q[2] && q[1] === q[3]) return;
      np.back.push({ x1: q[0], y1: q[1], x2: q[2], y2: q[3], c: b[4] });
    });

    var f = o.fabric || {}, d = XS.Calc.defaults();
    np.fabric = {
      type: XS.Calc.FABRICS[f.type] ? f.type : d.type,
      count: num(f.count, 6, 60, d.count), over: num(f.over, 1, 2, d.over) === 2 ? 2 : 1,
      strands: Math.round(num(f.strands, 1, 6, d.strands)), bsStrands: Math.round(num(f.bsStrands, 1, 6, d.bsStrands)),
      color: /^#[0-9a-f]{6}$/i.test(f.color || '') ? f.color : d.color,
      margin: num(f.margin, 0, 20, d.margin), waste: num(f.waste, 0, 200, d.waste)
    };
    np.notes = String(o.notes || '');
    var ort = o.ort || {};
    np.ort = {
      memo: String(ort.memo || ''),
      log: (Array.isArray(ort.log) ? ort.log : []).slice(0, 2000).map(function (e) {
        e = e || {};
        return { date: String(e.date || '').slice(0, 30), pinches: num(e.pinches, 0, 1000, 1), note: String(e.note || '').slice(0, 300) };
      })
    };

    P = np; undoStack = []; redoStack = []; pending = null;
    touch(); dirty = false;
    emit('load');
  }

  function reset(w, h) {
    P = blank(w || 0, h || 0); undoStack = []; redoStack = []; pending = null;
    touch(); dirty = false;
    emit('load');
  }

  P = blank(0, 0);

  XS.Model = {
    MAX_SIDE: MAX_SIDE, OPP: OPP,
    get project() { return P; },
    get version() { return version; },
    on: function (fn) { listeners.push(fn); },
    emit: emit,
    inside: inside, fullAt: fullAt, partsAt: partsAt, colorAt: colorAt, hasStitches: hasStitches,
    setFull: setFull, clearCell: clearCell, addPart: addPart, addBack: addBack, eraseBackNear: eraseBackNear,
    fill: fill, setPattern: setPattern,
    addColor: addColor, replaceColor: replaceColor, removeColor: removeColor, pruneUnused: pruneUnused, findCode: findCode,
    stats: stats, findConfetti: findConfetti, cleanConfetti: cleanConfetti,
    checkpoint: checkpoint, commit: commit, rollback: rollback, transact: transact, undo: undo, redo: redo,
    canUndo: function () { return undoStack.length > 0; },
    canRedo: function () { return redoStack.length > 0; },
    undoLabel: function () { return undoStack.length ? undoStack[undoStack.length - 1].label : ''; },
    redoLabel: function () { return redoStack.length ? redoStack[redoStack.length - 1].label : ''; },
    toJSON: toJSON, fromJSON: fromJSON, reset: reset
  };
})(typeof self !== 'undefined' ? self : globalThis);
