/*
 * Image pixels -> a chosen number of DMC threads -> stitch grid.
 * Pure number crunching (no DOM), so it also runs under Node for tests.
 */
(function (root) {
  'use strict';
  var XS = root.XS = root.XS || {};
  var C = XS.Color, DMC = XS.DMC;

  function clamp8(v) { return v < 0 ? 0 : v > 255 ? 255 : Math.round(v); }

  /** In-place brightness / contrast / saturation, each -100..100. */
  function adjust(rgba, o) {
    var br = (o.brightness || 0) * 1.275;
    var c = (o.contrast || 0) * 1.275;
    var cf = (259 * (c + 255)) / (255 * (259 - c));
    var sat = 1 + (o.saturation || 0) / 100;
    if (!br && !c && sat === 1) return rgba;
    for (var p = 0; p < rgba.length; p += 4) {
      var r = rgba[p], g = rgba[p + 1], b = rgba[p + 2];
      if (sat !== 1) {
        var gray = 0.299 * r + 0.587 * g + 0.114 * b;
        r = gray + (r - gray) * sat; g = gray + (g - gray) * sat; b = gray + (b - gray) * sat;
      }
      rgba[p] = clamp8(cf * (r - 128) + 128 + br);
      rgba[p + 1] = clamp8(cf * (g - 128) + 128 + br);
      rgba[p + 2] = clamp8(cf * (b - 128) + 128 + br);
    }
    return rgba;
  }

  /**
   * Averages k x k blocks of a (w*k) x (h*k) RGBA image down to w x h.
   * Done in linear light with alpha weighting so fine detail keeps its brightness.
   */
  function boxDownscale(src, w, h, k) {
    var out = new Uint8ClampedArray(w * h * 4);
    var lin = new Float32Array(256);
    for (var i = 0; i < 256; i++) { var c = i / 255; lin[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
    var toSrgb = function (v) { return 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055); };
    var sw = w * k, area = k * k;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var r = 0, g = 0, b = 0, a = 0;
        for (var dy = 0; dy < k; dy++) {
          var p = ((y * k + dy) * sw + x * k) * 4;
          for (var dx = 0; dx < k; dx++, p += 4) {
            var al = src[p + 3];
            r += lin[src[p]] * al; g += lin[src[p + 1]] * al; b += lin[src[p + 2]] * al; a += al;
          }
        }
        var o = (y * w + x) * 4;
        if (a > 0) { out[o] = toSrgb(r / a); out[o + 1] = toSrgb(g / a); out[o + 2] = toSrgb(b / a); }
        out[o + 3] = a / area;
      }
    }
    return out;
  }

  /** Clears the border-connected area of the dominant edge color. Returns cells removed. */
  function removeBackground(cells, w, h) {
    var tally = {}, border = 0, x, y, v;
    var seeBorder = function (i) { v = cells[i]; border++; if (v) tally[v] = (tally[v] || 0) + 1; };
    for (x = 0; x < w; x++) { seeBorder(x); if (h > 1) seeBorder((h - 1) * w + x); }
    for (y = 1; y < h - 1; y++) { seeBorder(y * w); if (w > 1) seeBorder(y * w + w - 1); }
    var bg = 0, top = 0;
    for (var key in tally) if (tally[key] > top) { top = tally[key]; bg = Number(key); }
    if (!bg || top < border * 0.3) return 0;

    var stack = new Int32Array(w * h), sp = 0, removed = 0;
    var push = function (i) { if (cells[i] === bg) { cells[i] = 0; stack[sp++] = i; removed++; } };
    for (x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
    for (y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
    while (sp) {
      var i = stack[--sp], cx = i % w, cy = (i - cx) / w;
      if (cx > 0) push(i - 1);
      if (cx < w - 1) push(i + 1);
      if (cy > 0) push(i - w);
      if (cy < h - 1) push(i + w);
    }
    return removed;
  }

  /**
   * rgba: w*h*4 bytes. opts: { colors, dither 0..1, removeBackground }.
   * Returns { cells, palette, requested, removed } where cells[i] is 0 for
   * "no stitch" or (palette index + 1).
   */
  function buildPattern(rgba, w, h, opts) {
    opts = opts || {};
    var want = Math.max(1, Math.min(opts.colors | 0 || 1, 250));
    var out = run(rgba, w, h, want, opts);
    // Unpicking the background frees one thread: spend it on the design instead.
    if (opts.removeBackground && out.removed && out.palette.length === want - 1 && want < 250) {
      var again = run(rgba, w, h, want + 1, opts);
      if (again.palette.length === want) out = again;
    }
    out.requested = want;
    return out;
  }

  function run(rgba, w, h, want, opts) {
    var n = w * h;
    var lab = new Float32Array(n * 3);
    var opaque = new Uint8Array(n);
    var i, j, k, p, d, dL, dA, dB;

    // 1. Convert to OKLab and pool similar pixels into 5-bit-per-channel bins.
    var BINS = 32768;
    var bL = new Float64Array(BINS), bA = new Float64Array(BINS), bB = new Float64Array(BINS), bN = new Uint32Array(BINS);
    var nOpaque = 0;
    for (i = 0, p = 0; i < n; i++, p += 4) {
      var al = rgba[p + 3];
      if (al < 128) continue; // transparent -> bare fabric
      var r = rgba[p], g = rgba[p + 1], b = rgba[p + 2];
      if (al < 255) { var t = al / 255; r = Math.round(r * t + 255 * (1 - t)); g = Math.round(g * t + 255 * (1 - t)); b = Math.round(b * t + 255 * (1 - t)); }
      C.rgbToOklab(r, g, b, lab, i * 3);
      opaque[i] = 1; nOpaque++;
      var bin = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      bL[bin] += lab[i * 3]; bA[bin] += lab[i * 3 + 1]; bB[bin] += lab[i * 3 + 2]; bN[bin]++;
    }
    if (!nOpaque) return { cells: new Uint16Array(n), palette: [], removed: 0 };

    var m = 0;
    for (i = 0; i < BINS; i++) if (bN[i]) m++;
    var pL = new Float32Array(m), pA = new Float32Array(m), pB = new Float32Array(m), pW = new Float32Array(m);
    for (i = 0, j = 0; i < BINS; i++) {
      if (!bN[i]) continue;
      pL[j] = bL[i] / bN[i]; pA[j] = bA[i] / bN[i]; pB[j] = bB[i] / bN[i]; pW[j] = bN[i]; j++;
    }
    var K = Math.min(want, m);

    // 2. Seed K centers far apart (k-means++ flavour, deterministic). The square
    //    root lets small but distinct areas (an eye, a flower) claim a color.
    var cL = new Float32Array(K), cA = new Float32Array(K), cB = new Float32Array(K);
    var minD = new Float32Array(m).fill(Infinity);
    var noise = Math.max(2, nOpaque * 0.0003);
    var pick = 0;
    for (j = 1; j < m; j++) if (pW[j] > pW[pick]) pick = j;
    for (k = 0; k < K; k++) {
      cL[k] = pL[pick]; cA[k] = pA[pick]; cB[k] = pB[pick];
      var bestScore = -1, bestJ = 0;
      for (j = 0; j < m; j++) {
        dL = pL[j] - cL[k]; dA = pA[j] - cA[k]; dB = pB[j] - cB[k];
        d = dL * dL + dA * dA + dB * dB;
        if (d < minD[j]) minD[j] = d;
        var score = minD[j] * Math.sqrt(pW[j]) * (pW[j] < noise ? 0.1 : 1);
        if (score > bestScore) { bestScore = score; bestJ = j; }
      }
      pick = bestJ;
    }

    // 3. Lloyd iterations (weighted k-means).
    var assign = new Int32Array(m).fill(-1);
    var err = new Float32Array(m);
    var sL = new Float64Array(K), sA = new Float64Array(K), sB = new Float64Array(K), sW = new Float64Array(K);
    var assignPoints = function (L, A, B) {
      var moved = 0;
      sL.fill(0); sA.fill(0); sB.fill(0); sW.fill(0);
      for (var q = 0; q < m; q++) {
        var best = 0, bd = Infinity, x = pL[q], y = pA[q], z = pB[q];
        for (var c = 0; c < K; c++) {
          var e0 = x - L[c], e1 = y - A[c], e2 = z - B[c];
          var dd = e0 * e0 + e1 * e1 + e2 * e2;
          if (dd < bd) { bd = dd; best = c; }
        }
        if (assign[q] !== best) { assign[q] = best; moved++; }
        var wq = pW[q];
        sL[best] += x * wq; sA[best] += y * wq; sB[best] += z * wq; sW[best] += wq;
        err[q] = bd * wq;
      }
      return moved;
    };
    var recenter = function () {
      var reseeded = 0;
      for (var c = 0; c < K; c++) {
        if (sW[c] > 0) { cL[c] = sL[c] / sW[c]; cA[c] = sA[c] / sW[c]; cB[c] = sB[c] / sW[c]; continue; }
        var worst = 0; // empty cluster: move it onto the worst-represented color
        for (var q = 1; q < m; q++) if (err[q] > err[worst]) worst = q;
        cL[c] = pL[worst]; cA[c] = pA[worst]; cB[c] = pB[worst]; err[worst] = 0; reseeded++;
      }
      return reseeded;
    };
    for (var iter = 0; iter < 24; iter++) {
      var moved = assignPoints(cL, cA, cB);
      if (!(recenter() + moved)) break;
    }

    // 4. Snap every center to its own (distinct) DMC shade, heaviest first,
    //    then refine: re-pool pixels around the real threads and re-snap.
    var thread = new Int32Array(K).fill(-1);
    var tL = new Float32Array(K), tA = new Float32Array(K), tB = new Float32Array(K);
    var order = [];
    for (k = 0; k < K; k++) order.push(k);
    var snap = function () {
      var taken = new Uint8Array(DMC.count), changed = false;
      order.sort(function (x, y) { return sW[y] - sW[x] || x - y; });
      for (var q = 0; q < K; q++) {
        var c = order[q];
        var idx = DMC.nearestIndex(cL[c], cA[c], cB[c], taken);
        taken[idx] = 1;
        if (thread[c] !== idx) { thread[c] = idx; changed = true; }
        var t3 = DMC.list[idx].lab;
        tL[c] = t3[0]; tA[c] = t3[1]; tB[c] = t3[2];
      }
      return changed;
    };
    snap();
    for (var round = 0; round < 4; round++) {
      assignPoints(tL, tA, tB);
      recenter();
      if (!snap()) break;
    }

    // 5. Final per-pixel assignment, optionally with Floyd-Steinberg dithering.
    var cells = new Uint16Array(n);
    var strength = Math.max(0, Math.min(1, Number(opts.dither) || 0));
    var nearest = function (L, A, B) {
      var best = 0, bd = Infinity;
      for (var c = 0; c < K; c++) {
        var e0 = L - tL[c], e1 = A - tA[c], e2 = B - tB[c];
        var dd = e0 * e0 + e1 * e1 + e2 * e2;
        if (dd < bd) { bd = dd; best = c; }
      }
      return best;
    };
    var lim = function (v) { return v < -0.15 ? -0.15 : v > 0.15 ? 0.15 : v; };
    var paint = function () {
      var x, y, c, tally = new Uint32Array(K);
      if (strength > 0) {
        var e0 = new Float32Array((w + 2) * 3), e1 = new Float32Array((w + 2) * 3);
        for (y = 0; y < h; y++) {
          var dir = (y & 1) ? -1 : 1; // serpentine scan
          for (var xx = 0; xx < w; xx++) {
            x = dir === 1 ? xx : w - 1 - xx;
            var at = y * w + x;
            if (!opaque[at]) continue;
            var eo = (x + 1) * 3;
            var L = lab[at * 3] + e0[eo], A = lab[at * 3 + 1] + e0[eo + 1], B = lab[at * 3 + 2] + e0[eo + 2];
            c = nearest(L, A, B);
            cells[at] = c + 1; tally[c]++;
            var qL = lim((L - tL[c]) * strength), qA = lim((A - tA[c]) * strength), qB = lim((B - tB[c]) * strength);
            var fwd = eo + dir * 3, back = eo - dir * 3;
            e0[fwd] += qL * 0.4375; e0[fwd + 1] += qA * 0.4375; e0[fwd + 2] += qB * 0.4375;
            e1[back] += qL * 0.1875; e1[back + 1] += qA * 0.1875; e1[back + 2] += qB * 0.1875;
            e1[eo] += qL * 0.3125; e1[eo + 1] += qA * 0.3125; e1[eo + 2] += qB * 0.3125;
            e1[fwd] += qL * 0.0625; e1[fwd + 1] += qA * 0.0625; e1[fwd + 2] += qB * 0.0625;
          }
          var swap = e0; e0 = e1; e1 = swap; e1.fill(0);
        }
      } else {
        for (var q = 0; q < n; q++) {
          if (!opaque[q]) continue;
          c = nearest(lab[q * 3], lab[q * 3 + 1], lab[q * 3 + 2]);
          cells[q] = c + 1; tally[c]++;
        }
      }
      return tally;
    };

    // A thread that ended up with no stitches is re-aimed at the worst-matched
    // colors, so the chart really uses the number of threads that was asked for.
    var retarget = function (idle) {
      var isIdle = new Uint8Array(K), taken = new Uint8Array(DMC.count), near = new Float32Array(m), c, q, dd, hit = 0;
      for (c = 0; c < idle.length; c++) isIdle[idle[c]] = 1;
      for (c = 0; c < K; c++) if (!isIdle[c]) taken[thread[c]] = 1;
      for (q = 0; q < m; q++) {
        var bd = Infinity;
        for (c = 0; c < K; c++) {
          if (isIdle[c]) continue;
          dd = (pL[q] - tL[c]) * (pL[q] - tL[c]) + (pA[q] - tA[c]) * (pA[q] - tA[c]) + (pB[q] - tB[c]) * (pB[q] - tB[c]);
          if (dd < bd) bd = dd;
        }
        near[q] = bd;
      }
      for (var z = 0; z < idle.length; z++) {
        var skip = new Uint8Array(m);
        for (var tries = 0; tries < 60; tries++) {
          var worst = -1, we = 0;
          for (q = 0; q < m; q++) { if (!skip[q] && near[q] * pW[q] > we) { we = near[q] * pW[q]; worst = q; } }
          if (worst < 0) break;
          skip[worst] = 1;
          var idx = DMC.nearestIndex(pL[worst], pA[worst], pB[worst], taken);
          if (idx < 0) break;
          var t3 = DMC.list[idx].lab;
          dd = (pL[worst] - t3[0]) * (pL[worst] - t3[0]) + (pA[worst] - t3[1]) * (pA[worst] - t3[1]) + (pB[worst] - t3[2]) * (pB[worst] - t3[2]);
          if (dd >= near[worst] * 0.98) continue; // nothing better on the shade card for this color
          c = idle[z];
          thread[c] = idx; taken[idx] = 1; tL[c] = t3[0]; tA[c] = t3[1]; tB[c] = t3[2];
          for (q = 0; q < m; q++) {
            dd = (pL[q] - t3[0]) * (pL[q] - t3[0]) + (pA[q] - t3[1]) * (pA[q] - t3[1]) + (pB[q] - t3[2]) * (pB[q] - t3[2]);
            if (dd < near[q]) near[q] = dd;
          }
          hit++;
          break;
        }
      }
      return hit;
    };

    var tally = paint();
    for (var pass = 0; pass < 4; pass++) {
      var idle = [];
      for (k = 0; k < K; k++) if (!tally[k]) idle.push(k);
      if (!idle.length || !retarget(idle)) break;
      tally = paint();
    }

    var removed = opts.removeBackground ? removeBackground(cells, w, h) : 0;

    // 6. Drop unused threads; most-used thread first (it gets the boldest symbol).
    var counts = new Uint32Array(K + 1);
    for (i = 0; i < n; i++) counts[cells[i]]++;
    var used = [];
    for (k = 1; k <= K; k++) if (counts[k]) used.push(k);
    used.sort(function (x, y) { return counts[y] - counts[x] || x - y; });
    var remap = new Uint16Array(K + 1), palette = [];
    for (j = 0; j < used.length; j++) {
      remap[used[j]] = j + 1;
      palette.push(DMC.toPaletteEntry(DMC.list[thread[used[j] - 1]], XS.Symbols.list[j % XS.Symbols.list.length]));
    }
    for (i = 0; i < n; i++) cells[i] = remap[cells[i]];

    return { cells: cells, palette: palette, removed: removed };
  }

  XS.Quantize = { buildPattern: buildPattern, adjust: adjust, boxDownscale: boxDownscale, removeBackground: removeBackground };
})(typeof self !== 'undefined' ? self : globalThis);
