/* Parses the DMC shade table and answers "which thread is closest to this color?". */
(function (root) {
  'use strict';
  var XS = root.XS = root.XS || {};
  var C = XS.Color;

  var list = [];
  var byCode = {};
  var raw = (XS.DMC_RAW || '').split(';');
  for (var i = 0; i < raw.length; i++) {
    if (!raw[i]) continue;
    var f = raw[i].split(',');
    var rgb = C.hexToRgb(f[2]);
    var lab = [0, 0, 0];
    C.rgbToOklab(rgb[0], rgb[1], rgb[2], lab, 0);
    var entry = { code: f[0], name: f[1], hex: '#' + f[2], rgb: rgb, lab: lab, order: list.length };
    if (byCode[entry.code.toLowerCase()]) continue; // guard against duplicate codes
    byCode[entry.code.toLowerCase()] = entry;
    list.push(entry);
  }
  delete XS.DMC_RAW;

  // Flat OKLab table for fast nearest-color scans.
  var N = list.length;
  var LAB = new Float32Array(N * 3);
  for (var k = 0; k < N; k++) {
    LAB[k * 3] = list[k].lab[0];
    LAB[k * 3 + 1] = list[k].lab[1];
    LAB[k * 3 + 2] = list[k].lab[2];
  }

  /**
   * Index (into DMC.list) of the thread closest to an OKLab color.
   * `taken` is an optional Uint8Array marking shades that may not be returned.
   */
  function nearestIndex(L, a, b, taken) {
    var best = -1, bestD = Infinity;
    for (var j = 0, o = 0; j < N; j++, o += 3) {
      if (taken && taken[j]) continue;
      var dL = LAB[o] - L, da = LAB[o + 1] - a, db = LAB[o + 2] - b;
      var d = dL * dL + da * da + db * db;
      if (d < bestD) { bestD = d; best = j; }
    }
    return best;
  }

  function nearestToRgb(r, g, b) {
    var lab = [0, 0, 0];
    C.rgbToOklab(r, g, b, lab, 0);
    return list[nearestIndex(lab[0], lab[1], lab[2])];
  }

  /** Looks a shade up by its code, case-insensitively ("310", "blanc", "B5200"). */
  function get(code) {
    return byCode[String(code).trim().toLowerCase()] || null;
  }

  /** A fresh palette entry (the shape stored in a project) for a DMC shade. */
  function toPaletteEntry(dmc, symbol) {
    return { code: dmc.code, name: dmc.name, hex: dmc.hex, rgb: dmc.rgb.slice(), symbol: symbol || '' };
  }

  XS.DMC = {
    list: list,
    count: N,
    get: get,
    nearestIndex: nearestIndex,
    nearestToRgb: nearestToRgb,
    toPaletteEntry: toPaletteEntry
  };
})(typeof self !== 'undefined' ? self : globalThis);
