/* Getting the pattern out: PNG, SVG, CSV, JSON, a print layout, and the app itself as one HTML file. */
(function (root) {
  'use strict';
  var XS = root.XS = root.XS || {};
  var Model = XS.Model, Calc = XS.Calc, Render = XS.Render;

  var EMBED_ID = 'xs-embedded-project';
  var EMBED_RE = /<script type="application\/json" id="xs-embedded-project"[^>]*>[\s\S]*?<\/script>\s*/g;

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]; });
  }
  function num(n) { return Math.round(n).toLocaleString('en-US'); }

  function fileBase() {
    var n = String(Model.project.name || '').trim().replace(/[\\/:*?"<>|.]+/g, ' ').trim().replace(/\s+/g, '-').slice(0, 60);
    return n || 'pattern';
  }

  function download(blob, name) {
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  }

  /** One row per palette color with stitch counts and floss estimate. */
  function threads() {
    var P = Model.project, st = Model.stats();
    return P.palette.map(function (e, i) {
      var s = st.per[i];
      return { index: i, entry: e, stat: s, count: s.full + s.half + s.quarter + s.three, use: Calc.flossUsage(s, P.fabric) };
    });
  }

  /** Threads that actually appear in the chart (what a key or shopping list should show). */
  function usedThreads() { return threads().filter(function (r) { return r.use.buy > 0; }); }

  function totals() {
    var rows = threads(), t = { stitches: 0, skeins: 0, buy: 0, meters: 0, used: 0 };
    rows.forEach(function (r) {
      t.stitches += r.count; t.skeins += r.use.skeins; t.buy += r.use.buy; t.meters += r.use.meters;
      if (r.use.buy) t.used++;
    });
    return t;
  }

  /* ---------- PNG ---------- */

  function png(view) {
    var P = Model.project;
    // big enough to read the symbols, small enough for every browser's canvas limits
    var cellPx = Math.max(4, Math.min(28, Math.floor(Math.min(7600 / Math.max(P.w, P.h), Math.sqrt(40e6 / (P.w * P.h))))));
    var k = cellPx >= 16 ? 2 : 1;
    var cv = Render.toCanvas(P, Model.version, { scale: cellPx / k, pixelRatio: k, show: view.show, rulers: true });
    return new Promise(function (resolve, reject) {
      cv.toBlob(function (blob) {
        if (!blob) return reject(new Error('The browser could not encode the image.'));
        download(blob, fileBase() + '-chart.png');
        resolve();
      }, 'image/png');
    });
  }

  /* ---------- SVG ---------- */

  function partPoints(part, x, y, s) {
    var h = s / 2, o = part.o, d = s * 0.3;
    if (part.t === 'q') {
      var qx = x + (o === 'tr' || o === 'br' ? h : 0), qy = y + (o === 'bl' || o === 'br' ? h : 0);
      return [qx, qy, qx + h, qy, qx + h, qy + h, qx, qy + h];
    }
    if (part.t === 't') {
      if (o === 'tl') return [x, y, x + s, y, x, y + s];
      if (o === 'tr') return [x, y, x + s, y, x + s, y + s];
      if (o === 'br') return [x + s, y, x + s, y + s, x, y + s];
      return [x, y, x + s, y + s, x, y + s];
    }
    if (o === '/') return [x, y + s - d, x + s - d, y, x + s, y, x + s, y + d, x + d, y + s, x, y + s];
    return [x + d, y, x + s, y + s - d, x + s, y + s, x + s - d, y + s, x, y + d, x, y];
  }

  function svg(view) {
    var P = Model.project, w = P.w, h = P.h, s = 20, show = view.show, cells = P.cells;
    var rows = usedThreads(), padL = 36, padT = 62, cw = w * s, chH = h * s;
    var colW = 270, cols = Math.max(1, Math.floor(Math.max(cw, colW) / colW)), keyRows = Math.ceil(rows.length / cols) || 1;
    var keyTop = padT + chH + 46, W = padL * 2 + Math.max(cw, colW), H = keyTop + keyRows * 28 + 24;
    var size = Calc.finishedSize(w, h, P.fabric), fab = Calc.FABRICS[P.fabric.type];
    var out = [], x, y, i, c;

    out.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" font-family="Segoe UI Symbol, Apple Symbols, DejaVu Sans, Arial, sans-serif">');
    out.push('<rect width="100%" height="100%" fill="#fff"/>');
    out.push('<text x="' + padL + '" y="26" font-size="18" font-weight="700">' + esc(P.name) + '</text>');
    out.push('<text x="' + padL + '" y="43" font-size="11" fill="#555">' + esc(w + ' × ' + h + ' stitches · ' + rows.length + ' DMC colors · ' +
      P.fabric.count + '-count ' + fab.label + ', ' + P.fabric.strands + ' over ' + P.fabric.over + ' · ' + Calc.fmtSize(size.inW, size.inH)) + '</text>');
    out.push('<g transform="translate(' + padL + ',' + padT + ')">');
    out.push('<rect width="' + cw + '" height="' + chH + '" fill="' + (show.colors ? P.fabric.color : '#fff') + '"/>');

    if (show.colors) { // one path per thread, each row merged into runs
      var paths = P.palette.map(function () { return []; });
      for (y = 0; y < h; y++) {
        x = 0;
        while (x < w) {
          c = cells[y * w + x];
          if (!c) { x++; continue; }
          var x2 = x + 1;
          while (x2 < w && cells[y * w + x2] === c) x2++;
          paths[c - 1].push('M' + x * s + ' ' + y * s + 'h' + (x2 - x) * s + 'v' + s + 'h-' + (x2 - x) * s + 'z');
          x = x2;
        }
      }
      paths.forEach(function (d, n) { if (d.length) out.push('<path fill="' + P.palette[n].hex + '" d="' + d.join('') + '"/>'); });
    }
    P.frac.forEach(function (parts, key) {
      var cx = key % w, cy = (key - cx) / w;
      parts.forEach(function (part) {
        var style = show.colors ? 'fill="' + P.palette[part.c].hex + '"' : 'fill="none" stroke="#666" stroke-width="1"';
        out.push('<polygon ' + style + ' points="' + partPoints(part, cx * s, cy * s, s).join(' ') + '"/>');
      });
    });

    if (show.grid) {
      var thin = '', bold = '';
      for (i = 0; i <= w; i++) { if (i % 10) thin += 'M' + i * s + ' 0v' + chH; else bold += 'M' + i * s + ' 0v' + chH; }
      for (i = 0; i <= h; i++) { if (i % 10) thin += 'M0 ' + i * s + 'h' + cw; else bold += 'M0 ' + i * s + 'h' + cw; }
      out.push('<path d="' + thin + '" fill="none" stroke="#000" stroke-opacity=".2" stroke-width="1"/>');
      out.push('<path d="' + bold + '" fill="none" stroke="#000" stroke-opacity=".65" stroke-width="2"/>');
    }
    out.push('<rect width="' + cw + '" height="' + chH + '" fill="none" stroke="#222" stroke-width="2"/>');

    if (show.symbols) {
      var texts = P.palette.map(function () { return []; });
      for (i = 0; i < cells.length; i++) {
        c = cells[i];
        if (c) texts[c - 1].push('<text x="' + ((i % w) * s + 10) + '" y="' + (Math.floor(i / w) * s + 15) + '">' + esc(P.palette[c - 1].symbol) + '</text>');
      }
      texts.forEach(function (t, n) {
        if (t.length) out.push('<g font-size="14" text-anchor="middle" fill="' + Render.inkFor(P.palette[n], n, show.colors, -1) + '">' + t.join('') + '</g>');
      });
      P.frac.forEach(function (parts, key) {
        var cx = key % w, cy = (key - cx) / w;
        parts.forEach(function (part) {
          var at = Render.partAnchor(part);
          out.push('<text font-size="8" text-anchor="middle" fill="' + Render.inkFor(P.palette[part.c], part.c, show.colors, -1) + '" x="' +
            ((cx + at[0]) * s).toFixed(1) + '" y="' + ((cy + at[1]) * s + 3).toFixed(1) + '">' + esc(P.palette[part.c].symbol) + '</text>');
        });
      });
    }

    if (show.backstitch) {
      P.back.forEach(function (b) {
        out.push('<line x1="' + b.x1 * s + '" y1="' + b.y1 * s + '" x2="' + b.x2 * s + '" y2="' + b.y2 * s + '" stroke="' + P.palette[b.c].hex + '" stroke-width="3.4" stroke-linecap="round"/>');
      });
    }
    for (i = 10; i <= w; i += 10) out.push('<text x="' + i * s + '" y="-6" font-size="10" text-anchor="middle" fill="#555">' + i + '</text>');
    for (i = 10; i <= h; i += 10) out.push('<text x="-6" y="' + (i * s + 3.5) + '" font-size="10" text-anchor="end" fill="#555">' + i + '</text>');
    out.push('</g>');

    out.push('<text x="' + padL + '" y="' + (keyTop - 14) + '" font-size="14" font-weight="700">Thread key</text>');
    rows.forEach(function (r, n) {
      var kx = padL + Math.floor(n / keyRows) * colW, ky = keyTop + (n % keyRows) * 28, e = r.entry;
      out.push('<rect x="' + kx + '" y="' + ky + '" width="20" height="20" fill="' + e.hex + '" stroke="#000" stroke-width=".6"/>');
      out.push('<text x="' + (kx + 10) + '" y="' + (ky + 15) + '" font-size="13" text-anchor="middle" fill="' + Render.inkFor(e, r.index, true, -1) + '">' + esc(e.symbol) + '</text>');
      out.push('<text x="' + (kx + 28) + '" y="' + (ky + 14) + '" font-size="11"><tspan font-weight="700">DMC ' + esc(e.code) + '</tspan> ' + esc(e.name) +
        ' · ' + num(r.count) + ' st · ' + r.use.buy + ' sk</text>');
    });
    out.push('</svg>');
    download(new Blob([out.join('\n')], { type: 'image/svg+xml' }), fileBase() + '-chart.svg');
  }

  /* ---------- CSV / JSON ---------- */

  function csv() {
    var cell = function (v) {
      v = String(v);
      if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; // never let a spreadsheet read a cell as a formula
      return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
    };
    var lines = [['DMC', 'Name', 'Hex', 'Full stitches', 'Half', 'Quarter', 'Three-quarter', 'Backstitch length (stitches)', 'Thread (m)', 'Skeins (estimate)', 'Skeins to buy']];
    usedThreads().forEach(function (r) {
      var s = r.stat;
      lines.push([r.entry.code, r.entry.name, r.entry.hex, s.full, s.half, s.quarter, s.three, s.back.toFixed(1), r.use.meters.toFixed(2), r.use.skeins.toFixed(2), r.use.buy]);
    });
    var text = lines.map(function (l) { return l.map(cell).join(','); }).join('\r\n');
    download(new Blob(['﻿' + text], { type: 'text/csv' }), fileBase() + '-threads.csv');
  }

  function json() {
    download(new Blob([JSON.stringify(Model.toJSON())], { type: 'application/json' }), fileBase() + '.xstitch.json');
  }

  /* ---------- print / PDF ---------- */

  function buildPrint(view) {
    var P = Model.project, rows = usedThreads(), tot = totals();
    var size = Calc.finishedSize(P.w, P.h, P.fabric), adv = Calc.advice(P.fabric), fab = Calc.FABRICS[P.fabric.type];
    var colors = !!view.show.colors;
    var show = { colors: colors, symbols: view.show.symbols || !colors, codes: false, grid: true, backstitch: true, stitched: false };
    var html = [], name = esc(P.name);

    var preview = Render.toCanvas(P, Model.version, {
      scale: Math.max(1, Math.floor(420 / Math.max(P.w, P.h))), rulers: false,
      show: { colors: true, symbols: false, codes: false, grid: false, backstitch: true, stitched: false }
    }).toDataURL('image/png');

    html.push('<section class="pr-page">');
    html.push('<div class="pr-title">' + name + '</div>');
    html.push('<div class="pr-sub">Counted cross-stitch chart · ' + P.w + ' × ' + P.h + ' stitches · ' + rows.length + ' DMC colors</div>');
    html.push('<div class="pr-cols"><img class="pr-preview" alt="" src="' + preview + '"><table class="pr-meta">');
    var meta = [
      ['Design size', P.w + ' × ' + P.h + ' stitches'],
      ['Fabric', P.fabric.count + '-count ' + fab.label + ', stitched over ' + P.fabric.over],
      ['Finished size', Calc.fmtSize(size.inW, size.inH)],
      ['Cut fabric at least', Calc.fmtSize(size.cutInW, size.cutInH)],
      ['Floss', P.fabric.strands + ' strand' + (P.fabric.strands > 1 ? 's' : '') + ' for crosses, ' + P.fabric.bsStrands + ' for backstitch'],
      ['Needle', adv.needle],
      ['Stitches', num(tot.stitches)],
      ['Skeins to buy', tot.buy + ' (8 m skeins)']
    ];
    meta.forEach(function (m) { html.push('<tr><th>' + esc(m[0]) + '</th><td>' + esc(m[1]) + '</td></tr>'); });
    html.push('</table></div>');

    html.push('<div class="pr-h">Thread key</div><table class="pr-key"><thead><tr><th>Symbol</th><th>DMC</th><th>Name</th><th class="r">Stitches</th><th class="r">Skeins</th></tr></thead><tbody>');
    rows.forEach(function (r) {
      var e = r.entry, style = colors ? 'background:' + e.hex + ';color:' + Render.inkFor(e, r.index, true, -1) : 'background:#fff;color:#000';
      html.push('<tr><td><span class="pr-sw" style="' + style + '">' + esc(e.symbol) + '</span></td><td><b>' + esc(e.code) + '</b></td><td>' + esc(e.name) +
        '</td><td class="r">' + num(r.count) + '</td><td class="r">' + r.use.buy + '</td></tr>');
    });
    html.push('</tbody></table>');
    if (P.notes.trim()) html.push('<div class="pr-h">Notes</div><div class="pr-notes">' + esc(P.notes) + '</div>');
    html.push('<div class="pr-foot">Start from the centre: the red arrows on the chart edges mark it. Skein estimates include ' + esc(P.fabric.waste) +
      '% waste. Printed and on-screen colors only approximate real floss — check shades against a DMC card.</div>');
    html.push('</section>');

    // chart pages, split on the bold 10-stitch lines
    var perX = P.w <= 60 ? P.w : 50, perY = P.h <= 80 ? P.h : 70;
    var nx = Math.ceil(P.w / perX), ny = Math.ceil(P.h / perY), page = 0;
    for (var ty = 0; ty < ny; ty++) {
      for (var tx = 0; tx < nx; tx++) {
        var range = { x0: tx * perX, y0: ty * perY, x1: Math.min(P.w, (tx + 1) * perX), y1: Math.min(P.h, (ty + 1) * perY) };
        var tile = Render.toCanvas(P, Model.version, { scale: 14, pixelRatio: 2, show: show, rulers: true, range: range }).toDataURL('image/png');
        page++;
        html.push('<section class="pr-page"><div class="pr-cap"><span>' + name + ' — chart ' + page + ' of ' + nx * ny + '</span><span>Columns ' +
          (range.x0 + 1) + '–' + range.x1 + ', rows ' + (range.y0 + 1) + '–' + range.y1 + '</span></div><img class="pr-tile" alt="" src="' + tile + '"></section>');
      }
    }
    return html.join('');
  }

  function print(view) {
    var rootEl = document.getElementById('printRoot');
    rootEl.innerHTML = buildPrint(view);
    var imgs = Array.prototype.slice.call(rootEl.querySelectorAll('img'));
    var ready = imgs.map(function (img) { return img.decode ? img.decode().catch(function () {}) : Promise.resolve(); });
    return Promise.all(ready).then(function () {
      var clear = function () { rootEl.innerHTML = ''; window.removeEventListener('afterprint', clear); };
      window.addEventListener('afterprint', clear);
      window.print();
    });
  }

  /* ---------- the app itself as a single file ---------- */

  function isStandalone() { return !!document.querySelector('meta[name="xstitch-standalone"]'); }

  function appSource() {
    if (isStandalone() && XS.pristineHTML) return Promise.resolve(XS.pristineHTML);
    if (/^https?:$/.test(location.protocol)) {
      return fetch('standalone.html', { cache: 'no-store' }).then(function (r) {
        if (!r.ok) throw new Error('The dev server could not build the file (HTTP ' + r.status + ').');
        return r.text();
      }).then(function (text) {
        if (text.indexOf('xstitch-standalone') < 0) throw new Error('This server has no /standalone.html. Run "npm run build:html" instead.');
        return text;
      });
    }
    return Promise.reject(new Error('Run "npm run build:html" to create dist/xstitch.html.'));
  }

  /** Downloads the whole app as one offline .html file, optionally opening with the current pattern. */
  function standalone(withPattern) {
    return appSource().then(function (html) {
      html = html.replace(EMBED_RE, '');
      if (withPattern) {
        var data = JSON.stringify(Model.toJSON()).replace(/</g, '\\u003c');
        var tag = '<script type="application/json" id="' + EMBED_ID + '" data-xs>' + data + '<' + '/script>\n';
        var at = html.lastIndexOf('</body>');
        html = at >= 0 ? html.slice(0, at) + tag + html.slice(at) : html + tag;
      }
      // Deliberately not typed text/html: some browser extensions rewrite HTML blobs and would inject their own code.
      download(new Blob([html], { type: 'application/octet-stream' }), withPattern ? fileBase() + '-xstitch.html' : 'xstitch.html');
    });
  }

  /** The pattern baked into this page by standalone(true), if any. */
  function embeddedProject() {
    var el = document.getElementById(EMBED_ID);
    if (!el) return null;
    try { return JSON.parse(el.textContent); } catch (e) { return null; }
  }

  XS.Exporter = {
    threads: threads, totals: totals, png: png, svg: svg, csv: csv, json: json, print: print,
    standalone: standalone, embeddedProject: embeddedProject, isStandalone: isStandalone, esc: esc, num: num
  };
})(typeof self !== 'undefined' ? self : globalThis);
