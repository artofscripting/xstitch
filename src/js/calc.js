/* Fabric maths: finished size, "X over Y" strand guidance, floss estimates. */
(function (root) {
  'use strict';
  var XS = root.XS = root.XS || {};

  var FABRICS = {
    aida: { label: 'Aida', count: 14, over: 1, unit: 'block' },
    evenweave: { label: 'Evenweave', count: 28, over: 2, unit: 'thread' },
    linen: { label: 'Linen', count: 32, over: 2, unit: 'thread' }
  };
  var COUNTS = [11, 14, 16, 18, 20, 22, 25, 28, 32, 36, 40];
  var SKEIN_METERS = 8;   // one DMC skein
  var SKEIN_STRANDS = 6;  // of six-strand floss

  function defaults() {
    return { type: 'aida', count: 14, over: 1, strands: 2, bsStrands: 1, color: '#FFFFFF', margin: 3, waste: 35 };
  }

  /** Stitches per inch once "over Y" is taken into account (28-count over 2 = 14). */
  function stitchesPerInch(f) { return f.count / f.over; }

  function finishedSize(w, h, f) {
    var spi = stitchesPerInch(f);
    var inW = w / spi, inH = h / spi, m = Number(f.margin) || 0;
    return {
      spi: spi, inW: inW, inH: inH, cmW: inW * 2.54, cmH: inH * 2.54,
      cutInW: inW + 2 * m, cutInH: inH + 2 * m, cutCmW: (inW + 2 * m) * 2.54, cutCmH: (inH + 2 * m) * 2.54
    };
  }

  /** Sensible strand counts for full crosses at a given stitches-per-inch. */
  function strandRange(spi, type) {
    if (spi <= 6.5) return { min: 5, max: 6, rec: 6 };
    if (spi <= 9) return { min: 4, max: 6, rec: 4 };
    if (spi <= 11.5) return { min: 3, max: 4, rec: 3 };
    if (spi <= 13) return { min: 2, max: 3, rec: 3 };
    if (spi <= 14.5) return { min: 2, max: 3, rec: 2 };
    if (spi <= 16.5) return { min: 2, max: 2, rec: 2 };
    if (spi <= 18.5) return { min: 1, max: 2, rec: type === 'aida' ? 2 : 1 };
    if (spi <= 20.5) return { min: 1, max: 2, rec: 1 };
    return { min: 1, max: 1, rec: 1 };
  }

  function needleSize(spi) {
    if (spi <= 6.5) return '18';
    if (spi <= 9) return '20';
    if (spi <= 12) return '22';
    if (spi <= 14.5) return '24';
    if (spi <= 16.5) return '24 or 26';
    if (spi <= 22.5) return '26';
    return '28';
  }

  function trimNum(v) { return String(Math.round(v * 10) / 10); }

  /**
   * Guidance for the chosen "X over Y" on this fabric.
   * level: 'ok' | 'thin' | 'thick'.
   */
  function advice(f) {
    var fab = FABRICS[f.type] || FABRICS.aida;
    var spi = stitchesPerInch(f);
    var r = strandRange(spi, f.type);
    var x = Number(f.strands);
    var level = x < r.min ? 'thin' : x > r.max ? 'thick' : 'ok';
    var unit = fab.unit + (f.over > 1 ? 's' : '');
    var label = x + ' over ' + f.over + ' on ' + f.count + '-count ' + fab.label;
    var range = r.min === r.max ? String(r.rec) : r.min + '–' + r.max;
    var recText = r.rec + ' strand' + (r.rec > 1 ? 's' : '') + ' over ' + f.over;

    var verdict;
    if (level === 'ok') {
      verdict = x === r.rec ? 'Good coverage — this is the usual choice.'
        : x < r.rec ? 'Works for a lighter, more delicate look; ' + recText + ' covers more fully.'
        : 'Works for extra-plump coverage; ' + recText + ' is the usual choice.';
    } else if (level === 'thin') {
      verdict = 'Too thin — fabric will show through the stitches. Try ' + recText + '.';
    } else {
      verdict = 'Too thick — hard to pull through and stitches will crowd. Try ' + recText + '.';
    }

    var notes = [];
    if (f.type === 'aida' && f.over > 1) notes.push('Aida is woven in blocks and normally stitched over 1; over 2 doubles the stitch size.');
    if (f.type !== 'aida' && f.over === 1 && f.count >= 25) notes.push('Over 1 on ' + f.count + '-count is very fine work — use a tent or carefully anchored cross so threads do not slip under the weave.');
    if (f.type !== 'aida' && f.over === 2) notes.push('Over 2 lets quarter and three-quarter stitches use the centre hole of each square.');

    return {
      level: level, label: label, spi: spi, rec: r.rec, min: r.min, max: r.max,
      headline: label + ' = ' + trimNum(spi) + ' stitches per inch',
      detail: 'Each stitch: ' + x + ' strand' + (x > 1 ? 's' : '') + ' of floss over ' + f.over + ' fabric ' + unit + '.',
      verdict: verdict,
      range: 'Typical for this fabric: ' + range + ' strand' + (r.max > 1 ? 's' : '') + '.',
      needle: 'Tapestry needle size ' + needleSize(spi),
      notes: notes
    };
  }

  /**
   * Thread needed for one palette color.
   * stat: { full, half, quarter, three, back } where back is backstitch length in stitch units.
   * A full cross uses two diagonals on the front plus two straight legs on the back.
   */
  function flossUsage(stat, f) {
    var pitchCm = 2.54 * f.over / f.count;
    var perCross = (2 * Math.SQRT2 + 2) * pitchCm;
    var waste = 1 + (f.waste == null ? 35 : Number(f.waste)) / 100;
    var crossEq = stat.full + stat.half * 0.5 + stat.quarter * 0.25 + stat.three * 0.75;
    var crossCm = crossEq * perCross * waste;
    var backCm = stat.back * pitchCm * 3 * waste; // 1 on the front + 2 travelling behind
    var strandMeters = (crossCm * f.strands + backCm * f.bsStrands) / 100;
    var skeins = strandMeters / (SKEIN_METERS * SKEIN_STRANDS);
    return {
      stitches: crossEq,
      meters: (crossCm + backCm) / 100,
      skeins: skeins,
      buy: strandMeters > 0 ? Math.max(1, Math.ceil(skeins - 1e-9)) : 0
    };
  }

  function fmtInches(v) { return (Math.round(v * 100) / 100).toFixed(v < 10 ? 2 : 1) + '″'; }
  function fmtCm(v) { return (Math.round(v * 10) / 10).toFixed(1) + ' cm'; }
  function fmtSize(inW, inH) {
    return fmtInches(inW) + ' × ' + fmtInches(inH) + '  (' + fmtCm(inW * 2.54).replace(' cm', '') + ' × ' + fmtCm(inH * 2.54) + ')';
  }

  XS.Calc = {
    FABRICS: FABRICS, COUNTS: COUNTS, SKEIN_METERS: SKEIN_METERS,
    defaults: defaults, stitchesPerInch: stitchesPerInch, finishedSize: finishedSize,
    strandRange: strandRange, needleSize: needleSize, advice: advice, flossUsage: flossUsage,
    fmtInches: fmtInches, fmtCm: fmtCm, fmtSize: fmtSize
  };
})(typeof self !== 'undefined' ? self : globalThis);
