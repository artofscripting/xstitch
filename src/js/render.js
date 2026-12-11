/*
 * Draws the chart on a 2D canvas. One code path serves the live view,
 * the PNG export and the printed chart pages.
 */
(function (root) {
  'use strict';
  var XS = root.XS = root.XS || {};
  var C = XS.Color;

  var SYM_FONT = '"Segoe UI Symbol","Apple Symbols","Noto Sans Symbols 2","Noto Sans Symbols","DejaVu Sans","Arial Unicode MS",sans-serif';
  var UI_FONT = '-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif';
  var RULER = 22;
  var CONFETTI = '#e6007e';

  function css(rgb) { return 'rgb(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ')'; }

  /** The color a thread is painted with under the current view, or null for "leave blank". */
  function shade(entry, idx, colors, hl) {
    if (colors) return hl >= 0 && hl !== idx ? C.fade(entry.rgb, 0.82) : entry.rgb;
    return hl === idx ? entry.rgb : null;
  }

  function inkFor(entry, idx, colors, hl) {
    if (hl >= 0 && hl !== idx) return colors ? '#b3ada3' : '#c4bfb6';
    if (!colors && hl < 0) return '#111111';
    return C.luma(entry.rgb[0], entry.rgb[1], entry.rgb[2]) > 150 ? '#111111' : '#ffffff';
  }

  /* ---- one-pixel-per-stitch bitmap of the full crosses (cached) ---- */
  var cache = { canvas: null, key: '' };
  function colorBitmap(P, version, colors, hl) {
    var key = [version, P.w, P.h, colors ? 1 : 0, hl].join('|');
    if (cache.key === key && cache.canvas) return cache.canvas;
    var cv = cache.canvas || (cache.canvas = document.createElement('canvas'));
    cv.width = P.w; cv.height = P.h;
    var ctx = cv.getContext('2d');
    var img = ctx.createImageData(P.w, P.h), px = new Uint32Array(img.data.buffer);
    var look = new Uint32Array(P.palette.length + 1);
    for (var i = 0; i < P.palette.length; i++) {
      var rgb = shade(P.palette[i], i, colors, hl);
      if (rgb) look[i + 1] = ((255 << 24) | (rgb[2] << 16) | (rgb[1] << 8) | rgb[0]) >>> 0;
    }
    for (var n = 0; n < px.length; n++) px[n] = look[P.cells[n]];
    ctx.putImageData(img, 0, 0);
    cache.key = key;
    return cv;
  }

  /* ---- fractional stitch shapes ---- */
  function partPath(ctx, part, x, y, s) {
    var h = s / 2, o = part.o;
    ctx.beginPath();
    if (part.t === 'q') {
      ctx.rect(x + (o === 'tr' || o === 'br' ? h : 0), y + (o === 'bl' || o === 'br' ? h : 0), h, h);
    } else if (part.t === 't') {
      if (o === 'tl') { ctx.moveTo(x, y); ctx.lineTo(x + s, y); ctx.lineTo(x, y + s); }
      else if (o === 'tr') { ctx.moveTo(x, y); ctx.lineTo(x + s, y); ctx.lineTo(x + s, y + s); }
      else if (o === 'br') { ctx.moveTo(x + s, y); ctx.lineTo(x + s, y + s); ctx.lineTo(x, y + s); }
      else { ctx.moveTo(x, y); ctx.lineTo(x + s, y + s); ctx.lineTo(x, y + s); }
      ctx.closePath();
    } else {
      var d = s * 0.3; // half stitch: a band along one diagonal
      if (o === '/') {
        ctx.moveTo(x, y + s - d); ctx.lineTo(x + s - d, y); ctx.lineTo(x + s, y); ctx.lineTo(x + s, y + d); ctx.lineTo(x + d, y + s); ctx.lineTo(x, y + s);
      } else {
        ctx.moveTo(x + d, y); ctx.lineTo(x + s, y + s - d); ctx.lineTo(x + s, y + s); ctx.lineTo(x + s - d, y + s); ctx.lineTo(x, y + d); ctx.lineTo(x, y);
      }
      ctx.closePath();
    }
  }

  /** Where a part's small symbol sits, as fractions of the square. */
  function partAnchor(part) {
    if (part.t === 'h') return [0.5, 0.5];
    var k = part.t === 'q' ? 0.25 : 0.3;
    return [part.o === 'tl' || part.o === 'bl' ? k : 1 - k, part.o === 'tl' || part.o === 'tr' ? k : 1 - k];
  }

  function eachVisiblePart(o, v, fn) {
    var P = o.project, s = o.scale;
    P.frac.forEach(function (parts, key) {
      var cx = key % P.w, cy = (key - cx) / P.w;
      if (cx < v.x0 || cx >= v.x1 || cy < v.y0 || cy >= v.y1) return;
      for (var q = 0; q < parts.length; q++) fn(parts[q], o.ox + cx * s, o.oy + cy * s);
    });
  }

  function drawBlocks(ctx, o, v) {
    var P = o.project, s = o.scale, colors = o.show.colors, hl = o.highlight;
    if (colors || hl >= 0) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(colorBitmap(P, o.version, colors, hl), v.x0, v.y0, v.x1 - v.x0, v.y1 - v.y0,
        o.ox + v.x0 * s, o.oy + v.y0 * s, (v.x1 - v.x0) * s, (v.y1 - v.y0) * s);
    }
    eachVisiblePart(o, v, function (part, x, y) {
      var rgb = shade(P.palette[part.c], part.c, colors, hl);
      partPath(ctx, part, x, y, s);
      if (rgb) { ctx.fillStyle = css(rgb); ctx.fill(); }
      else { ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1; ctx.stroke(); }
    });
  }

  /* ---- "stitched" preview: real thread legs on the fabric ---- */
  function drawStitched(ctx, o, v) {
    var P = o.project, s = o.scale, w = P.w, hl = o.highlight, cells = P.cells;
    var fab = C.hexToRgb(P.fabric.color), darkFab = C.luma(fab[0], fab[1], fab[2]) < 90;
    var x, y, cx, cy, i;

    if (s >= 6 && (v.x1 - v.x0) * (v.y1 - v.y0) < 60000) { // weave holes
      ctx.fillStyle = darkFab ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.13)';
      var dot = Math.max(1, s * 0.09);
      for (cy = v.y0; cy <= v.y1; cy++) for (cx = v.x0; cx <= v.x1; cx++) ctx.fillRect(o.ox + cx * s - dot / 2, o.oy + cy * s - dot / 2, dot, dot);
    }

    var lw = s * Math.min(0.5, 0.28 + 0.06 * P.fabric.strands), inset = lw * 0.3;
    var under = [], over = []; // per color: flat [x1, y1, x2, y2, ...] leg lists
    var leg = function (list, c, ax, ay, bx, by) { (list[c] || (list[c] = [])).push(ax, ay, bx, by); };
    for (cy = v.y0; cy < v.y1; cy++) {
      y = o.oy + cy * s;
      for (cx = v.x0; cx < v.x1; cx++) {
        var c = cells[cy * w + cx];
        if (!c) continue;
        x = o.ox + cx * s;
        leg(under, c - 1, x + inset, y + inset, x + s - inset, y + s - inset);
        leg(over, c - 1, x + inset, y + s - inset, x + s - inset, y + inset);
      }
    }
    eachVisiblePart(o, v, function (part, px, py) {
      var a = px + inset, b = py + inset, e = px + s - inset, f = py + s - inset, mx = px + s / 2, my = py + s / 2;
      var corner = { tl: [a, b], tr: [e, b], br: [e, f], bl: [a, f] };
      if (part.t === 'h') {
        if (part.o === '/') leg(over, part.c, a, f, e, b); else leg(under, part.c, a, b, e, f);
        return;
      }
      if (part.t === 't') {
        if (part.o === 'tl' || part.o === 'br') leg(under, part.c, a, f, e, b); else leg(under, part.c, a, b, e, f);
      }
      leg(over, part.c, corner[part.o][0], corner[part.o][1], mx, my);
    });

    ctx.lineCap = 'round';
    ctx.lineWidth = lw;
    var strokeLegs = function (list, darken) {
      for (i = 0; i < list.length; i++) {
        var pts = list[i];
        if (!pts) continue;
        var rgb = P.palette[i].rgb;
        ctx.globalAlpha = hl >= 0 && hl !== i ? 0.16 : 1;
        ctx.strokeStyle = css([Math.round(rgb[0] * darken), Math.round(rgb[1] * darken), Math.round(rgb[2] * darken)]);
        ctx.beginPath();
        for (var q = 0; q < pts.length; q += 4) { ctx.moveTo(pts[q], pts[q + 1]); ctx.lineTo(pts[q + 2], pts[q + 3]); }
        ctx.stroke();
      }
    };
    strokeLegs(under, 0.8);
    strokeLegs(over, 1);
    ctx.globalAlpha = 1;
  }

  function drawConfetti(ctx, o, v) {
    var P = o.project, s = o.scale, w = P.w, mask = o.confetti;
    if (!mask || mask.length !== P.cells.length) return;
    ctx.fillStyle = 'rgba(255,255,255,0.62)';
    ctx.fillRect(o.ox + v.x0 * s, o.oy + v.y0 * s, (v.x1 - v.x0) * s, (v.y1 - v.y0) * s);
    var lw = Math.max(1.5, s * 0.14);
    ctx.lineWidth = lw; ctx.strokeStyle = CONFETTI;
    for (var cy = v.y0; cy < v.y1; cy++) {
      for (var cx = v.x0; cx < v.x1; cx++) {
        var i = cy * w + cx;
        if (!mask[i] || !P.cells[i]) continue;
        var x = o.ox + cx * s, y = o.oy + cy * s;
        if (s < 6) { ctx.fillStyle = CONFETTI; ctx.fillRect(x - 1, y - 1, Math.max(s, 1) + 2, Math.max(s, 1) + 2); continue; }
        ctx.fillStyle = P.palette[P.cells[i] - 1].hex;
        ctx.fillRect(x, y, s, s);
        ctx.strokeRect(x + lw / 2, y + lw / 2, s - lw, s - lw);
      }
    }
  }

  function boldStep(s) { return s * 10 >= 12 ? 10 : s * 50 >= 12 ? 50 : 100; }

  function drawGrid(ctx, o, v) {
    var P = o.project, s = o.scale, i, p;
    var fab = C.hexToRgb(P.fabric.color);
    var lightLines = (o.show.colors || o.show.stitched) && C.luma(fab[0], fab[1], fab[2]) < 90;
    var top = o.oy + v.y0 * s, bottom = o.oy + v.y1 * s, left = o.ox + v.x0 * s, right = o.ox + v.x1 * s;
    if (s >= 5) {
      ctx.beginPath();
      for (i = v.x0; i <= v.x1; i++) { if (i % 10 === 0) continue; p = Math.round(o.ox + i * s) + 0.5; ctx.moveTo(p, top); ctx.lineTo(p, bottom); }
      for (i = v.y0; i <= v.y1; i++) { if (i % 10 === 0) continue; p = Math.round(o.oy + i * s) + 0.5; ctx.moveTo(left, p); ctx.lineTo(right, p); }
      ctx.strokeStyle = lightLines ? 'rgba(255,255,255,0.26)' : 'rgba(0,0,0,0.17)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    var step = boldStep(s);
    ctx.beginPath();
    for (i = Math.ceil(v.x0 / step) * step; i <= v.x1; i += step) { p = Math.round(o.ox + i * s) + 0.5; ctx.moveTo(p, top); ctx.lineTo(p, bottom); }
    for (i = Math.ceil(v.y0 / step) * step; i <= v.y1; i += step) { p = Math.round(o.oy + i * s) + 0.5; ctx.moveTo(left, p); ctx.lineTo(right, p); }
    ctx.strokeStyle = lightLines ? 'rgba(255,255,255,0.72)' : 'rgba(0,0,0,0.62)';
    ctx.lineWidth = s >= 14 ? 2 : s >= 5 ? 1.3 : 1;
    ctx.stroke();
  }

  function drawSymbols(ctx, o, v) {
    var P = o.project, s = o.scale, w = P.w, cells = P.cells, colors = o.show.colors, hl = o.highlight;
    var wantSym = o.show.symbols && s >= 7, wantCode = o.show.codes && s >= 20;
    if (!wantSym && !wantCode) return;
    if (o.fast && (v.x1 - v.x0) * (v.y1 - v.y0) > 9000) return;

    var inks = [], distinct = [], i, cx, cy, c, y;
    for (i = 0; i < P.palette.length; i++) {
      inks[i] = inkFor(P.palette[i], i, colors, hl);
      if (distinct.indexOf(inks[i]) < 0) distinct.push(inks[i]);
    }
    var symFont = (wantCode ? s * 0.5 : s * 0.7).toFixed(2) + 'px ' + SYM_FONT, symDy = wantCode ? s * 0.36 : s * 0.52;
    var codeFont = '600 ' + (wantSym ? s * 0.26 : s * 0.33).toFixed(2) + 'px ' + UI_FONT, codeDy = wantSym ? s * 0.79 : s * 0.52;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (var d = 0; d < distinct.length; d++) {
      var ink = distinct[d];
      ctx.fillStyle = ink;
      if (wantSym) {
        ctx.font = symFont;
        for (cy = v.y0; cy < v.y1; cy++) {
          y = o.oy + cy * s + symDy;
          for (cx = v.x0; cx < v.x1; cx++) {
            c = cells[cy * w + cx];
            if (c && inks[c - 1] === ink) ctx.fillText(P.palette[c - 1].symbol, o.ox + cx * s + s / 2, y);
          }
        }
      }
      if (wantCode) {
        ctx.font = codeFont;
        for (cy = v.y0; cy < v.y1; cy++) {
          y = o.oy + cy * s + codeDy;
          for (cx = v.x0; cx < v.x1; cx++) {
            c = cells[cy * w + cx];
            if (c && inks[c - 1] === ink) ctx.fillText(P.palette[c - 1].code, o.ox + cx * s + s / 2, y, s - 2);
          }
        }
      }
    }
    if (wantSym && s >= 14) {
      eachVisiblePart(o, v, function (part, x, py) {
        var at = partAnchor(part);
        ctx.font = (s * (part.t === 'h' ? 0.34 : 0.4)).toFixed(2) + 'px ' + SYM_FONT;
        ctx.fillStyle = inkFor(P.palette[part.c], part.c, colors, hl);
        ctx.fillText(P.palette[part.c].symbol, x + at[0] * s, py + at[1] * s + s * 0.02);
      });
    }
  }

  function drawBack(ctx, o, stitched) {
    var P = o.project, s = o.scale, hl = o.highlight;
    var lw = stitched ? Math.max(1, s * (0.07 + 0.03 * P.fabric.bsStrands)) : Math.max(1.6, s * 0.17);
    ctx.lineCap = 'round';
    for (var i = 0; i < P.back.length; i++) {
      var b = P.back[i], e = P.palette[b.c];
      if (!e) continue;
      var x1 = o.ox + b.x1 * s, y1 = o.oy + b.y1 * s, x2 = o.ox + b.x2 * s, y2 = o.oy + b.y2 * s;
      ctx.globalAlpha = hl >= 0 && hl !== b.c ? 0.2 : 1;
      if (!stitched) {
        ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = lw + 2;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      }
      ctx.strokeStyle = e.hex; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** Editing feedback: hovered square(s), backstitch rubber band, snap point. */
  function drawOverlays(ctx, o) {
    var s = o.scale;
    if (o.hover) {
      var x = o.ox + o.hover.x * s, y = o.oy + o.hover.y * s, size = o.hover.size * s;
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.strokeRect(x, y, size, size);
      ctx.lineWidth = 1.5; ctx.strokeStyle = '#111'; ctx.strokeRect(x, y, size, size);
    }
    if (o.line) {
      ctx.lineCap = 'round'; ctx.lineWidth = Math.max(2, s * 0.17); ctx.strokeStyle = o.line.color;
      ctx.setLineDash([Math.max(4, s * 0.4), Math.max(4, s * 0.3)]);
      ctx.beginPath(); ctx.moveTo(o.ox + o.line.x1 * s, o.oy + o.line.y1 * s); ctx.lineTo(o.ox + o.line.x2 * s, o.oy + o.line.y2 * s); ctx.stroke();
      ctx.setLineDash([]);
    }
    if (o.dot) {
      ctx.beginPath(); ctx.arc(o.ox + o.dot.x * s, o.oy + o.dot.y * s, Math.max(3.5, s * 0.16), 0, Math.PI * 2);
      ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#111'; ctx.stroke();
    }
  }

  function drawRulers(ctx, o, r) {
    var P = o.project, s = o.scale, R = RULER, v, p;
    ctx.fillStyle = '#f4f0e8';
    ctx.fillRect(0, 0, o.width, R);
    ctx.fillRect(0, 0, R, o.height);
    var step = s * 10 >= 26 ? 10 : s * 20 >= 26 ? 20 : s * 50 >= 26 ? 50 : 100;
    ctx.font = '10px ' + UI_FONT;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#5c554c'; ctx.strokeStyle = '#8d8579'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (v = Math.ceil(r.x0 / step) * step; v <= r.x1; v += step) {
      p = o.ox + v * s;
      if (p < R - 0.5 || p > o.width) continue;
      ctx.moveTo(Math.round(p) + 0.5, R - 5); ctx.lineTo(Math.round(p) + 0.5, R);
      if (v > 0) ctx.fillText(String(v), p, R / 2 - 2);
    }
    for (v = Math.ceil(r.y0 / step) * step; v <= r.y1; v += step) {
      p = o.oy + v * s;
      if (p < R - 0.5 || p > o.height) continue;
      ctx.moveTo(R - 5, Math.round(p) + 0.5); ctx.lineTo(R, Math.round(p) + 0.5);
      if (v > 0) ctx.fillText(String(v), R / 2 - 2, p, R - 5);
    }
    ctx.stroke();
    // centre marks: start stitching where the two arrows meet
    ctx.fillStyle = '#b8324a';
    var mx = o.ox + (P.w / 2) * s, my = o.oy + (P.h / 2) * s;
    if (mx > R && mx < o.width && P.w / 2 >= r.x0 && P.w / 2 <= r.x1) { ctx.beginPath(); ctx.moveTo(mx - 5, R - 7); ctx.lineTo(mx + 5, R - 7); ctx.lineTo(mx, R); ctx.fill(); }
    if (my > R && my < o.height && P.h / 2 >= r.y0 && P.h / 2 <= r.y1) { ctx.beginPath(); ctx.moveTo(R - 7, my - 5); ctx.lineTo(R - 7, my + 5); ctx.lineTo(R, my); ctx.fill(); }
    ctx.fillStyle = '#f4f0e8'; ctx.fillRect(0, 0, R, R);
    ctx.strokeStyle = '#cfc7b8';
    ctx.beginPath(); ctx.moveTo(0, R + 0.5); ctx.lineTo(o.width, R + 0.5); ctx.moveTo(R + 0.5, 0); ctx.lineTo(R + 0.5, o.height); ctx.stroke();
  }

  /**
   * o: { project, version, width, height, scale, ox, oy, show, highlight,
   *      confetti, rulers, range, fast, background, hover, line, dot }
   * (ox, oy) is where stitch (0,0) lands; sizes are in the context's units.
   */
  function draw(ctx, o) {
    var P = o.project, s = o.scale, pad = o.rulers ? RULER : 0;
    ctx.save();
    if (o.background) { ctx.fillStyle = o.background; ctx.fillRect(0, 0, o.width, o.height); }
    if (P.w && P.h) {
      var r = o.range || { x0: 0, y0: 0, x1: P.w, y1: P.h };
      var v = {
        x0: Math.max(r.x0, Math.floor((pad - o.ox) / s)), y0: Math.max(r.y0, Math.floor((pad - o.oy) / s)),
        x1: Math.min(r.x1, Math.ceil((o.width - o.ox) / s)), y1: Math.min(r.y1, Math.ceil((o.height - o.oy) / s))
      };
      var stitched = !!o.show.stitched && s >= 3;
      var rx = o.ox + r.x0 * s, ry = o.oy + r.y0 * s, rw = (r.x1 - r.x0) * s, rh = (r.y1 - r.y0) * s;
      ctx.fillStyle = o.show.colors || stitched ? P.fabric.color : '#ffffff';
      ctx.fillRect(rx, ry, rw, rh);
      if (v.x1 > v.x0 && v.y1 > v.y0) {
        if (stitched) drawStitched(ctx, o, v); else drawBlocks(ctx, o, v);
        if (o.confetti) drawConfetti(ctx, o, v);
        if (o.show.grid) drawGrid(ctx, o, v);
        if (!stitched) drawSymbols(ctx, o, v);
        if (o.show.backstitch) drawBack(ctx, o, stitched);
      }
      ctx.strokeStyle = '#2a2622'; ctx.lineWidth = 1.5;
      ctx.strokeRect(rx, ry, rw, rh);
      drawOverlays(ctx, o);
      if (o.rulers) drawRulers(ctx, o, r);
    }
    ctx.restore();
  }

  /** View transform that fits the whole chart into a width x height area. */
  function fit(P, width, height, rulers) {
    var pad = rulers ? RULER : 0, m = 16;
    var s = Math.min((width - pad - 2 * m) / P.w, (height - pad - 2 * m) / P.h);
    s = Math.max(0.5, Math.min(s, 40));
    return { scale: s, ox: pad + (width - pad - P.w * s) / 2, oy: pad + (height - pad - P.h * s) / 2 };
  }

  /**
   * Renders (part of) the chart to a new canvas for export.
   * o: { scale, show, rulers, range, highlight, pixelRatio }
   */
  function toCanvas(P, version, o) {
    var r = o.range || { x0: 0, y0: 0, x1: P.w, y1: P.h };
    var pad = o.rulers ? RULER : 0, k = o.pixelRatio || 1;
    var edge = o.rulers ? 14 : 2; // room for the last ruler label
    var cw = pad + (r.x1 - r.x0) * o.scale + edge, ch = pad + (r.y1 - r.y0) * o.scale + edge;
    var cv = document.createElement('canvas');
    cv.width = Math.ceil(cw * k); cv.height = Math.ceil(ch * k);
    var ctx = cv.getContext('2d');
    ctx.scale(k, k);
    draw(ctx, {
      project: P, version: version, width: cw, height: ch, scale: o.scale,
      ox: pad + 1 - r.x0 * o.scale, oy: pad + 1 - r.y0 * o.scale,
      show: o.show, highlight: o.highlight == null ? -1 : o.highlight, confetti: null,
      rulers: !!o.rulers, range: r, background: '#ffffff'
    });
    return cv;
  }

  XS.Render = { RULER: RULER, SYM_FONT: SYM_FONT, UI_FONT: UI_FONT, draw: draw, fit: fit, toCanvas: toCanvas, inkFor: inkFor, partPath: partPath, partAnchor: partAnchor };
})(typeof self !== 'undefined' ? self : globalThis);
