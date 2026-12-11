/* Color math (sRGB <-> OKLab) and the chart symbol set. */
(function (root) {
  'use strict';
  var XS = root.XS = root.XS || {};

  // sRGB channel (0-255) -> linear light, as a lookup table.
  var LIN = new Float32Array(256);
  for (var i = 0; i < 256; i++) {
    var c = i / 255;
    LIN[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }

  /** Writes OKLab (L, a, b) for an sRGB color into out[o..o+2]. */
  function rgbToOklab(r, g, b, out, o) {
    var lr = LIN[r], lg = LIN[g], lb = LIN[b];
    var l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
    var m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
    var s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
    out[o] = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s;
    out[o + 1] = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
    out[o + 2] = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
  }

  function hexToRgb(hex) {
    var h = String(hex).replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    if (h.length !== 6 || isNaN(n)) return [0, 0, 0];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function rgbToHex(r, g, b) {
    return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1).toUpperCase();
  }

  /** Perceived brightness 0-255 (used to pick black or white symbol ink). */
  function luma(r, g, b) {
    return 0.299 * r + 0.587 * g + 0.114 * b;
  }

  /** Mixes a color toward white; t = 0 keeps it, t = 1 is white. */
  function fade(rgb, t) {
    return [
      Math.round(rgb[0] + (255 - rgb[0]) * t),
      Math.round(rgb[1] + (255 - rgb[1]) * t),
      Math.round(rgb[2] + (255 - rgb[2]) * t)
    ];
  }

  XS.Color = { rgbToOklab: rgbToOklab, hexToRgb: hexToRgb, rgbToHex: rgbToHex, luma: luma, fade: fade };

  /*
   * Chart symbols, most distinctive first (the most-used thread gets the first
   * symbol). Only glyphs without an emoji presentation are used, so they
   * render as plain monochrome text in canvas, SVG and print.
   */
  var SYMBOLS = (
    '● ○ ■ □ ▲ △ ▼ ▽ ◆ ◇ ★ ☆ + × ◐ ◑ ◒ ◓ ▣ ▤ ▥ ▦ ▧ ▨ ◧ ◨ ◩ ◪ ' +
    '# @ % & $ ? ! = ~ ^ < > / \\ | : ; ÷ ± ≠ ≡ ≈ ∞ √ ∩ ∪ ⊂ ⊃ ⊕ ⊗ ⊙ ⊞ ⊠ ⊡ ⊥ ∴ ∵ ' +
    '← ↑ → ↓ ◈ ◉ ◍ ◎ ◖ ◗ ◢ ◣ ◤ ◥ ◰ ◱ ◲ ◳ ◴ ◵ ◶ ◷ ╬ ' +
    'A B C D E F G H J K L M N P Q R S T U V W Y Z ' +
    'a b d e f g h k m n q r t y 2 3 4 5 6 7 8 9 ' +
    '§ ¶ † ‡ ¤ ¢ £ ¥ € Ω Σ Φ Ψ Θ Λ Ξ Π λ π µ ß'
  ).split(' ');

  XS.Symbols = {
    list: SYMBOLS,
    /** First symbol not already used by the given palette. */
    nextFree: function (palette) {
      var used = {};
      for (var i = 0; i < palette.length; i++) used[palette[i].symbol] = true;
      for (var j = 0; j < SYMBOLS.length; j++) if (!used[SYMBOLS[j]]) return SYMBOLS[j];
      return SYMBOLS[palette.length % SYMBOLS.length];
    }
  };
})(typeof self !== 'undefined' ? self : globalThis);
