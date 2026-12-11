/* Side panels: thread list, DMC picker, fabric guidance, summary, confetti check, notes and the ORT jar. */
(function (root) {
  'use strict';
  var XS = root.XS = root.XS || {};
  var Model = XS.Model, Calc = XS.Calc, Exporter = XS.Exporter, DMC = XS.DMC;
  var esc = Exporter.esc, num = Exporter.num;
  var $ = function (id) { return document.getElementById(id); };

  var JAR_PINCHES = 60; // a full jar
  var app, state, sort = 'use', dmcMode = null;

  function plural(n, word, many) { return num(n) + ' ' + (n === 1 ? word : (many || word + 's')); }
  function clampNum(v, lo, hi, fallback) { v = Number(v); return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fallback; }

  /* ---------- threads ---------- */

  function codeOrder(a, b) {
    var na = parseInt(a.entry.code, 10), nb = parseInt(b.entry.code, 10);
    if (isNaN(na) !== isNaN(nb)) return isNaN(na) ? 1 : -1;
    return isNaN(na) ? a.entry.code.localeCompare(b.entry.code) : na - nb || a.entry.code.localeCompare(b.entry.code);
  }

  function refreshPalette() {
    var P = Model.project, rows = Exporter.threads();
    if (state.activeColor >= P.palette.length) state.activeColor = Math.max(0, P.palette.length - 1);
    if (state.highlight >= P.palette.length) state.highlight = -1;
    rows.sort(sort === 'code' ? codeOrder : function (a, b) { return b.count - a.count || a.index - b.index; });
    $('paletteCount').textContent = P.palette.length;
    $('btnClearHighlight').disabled = state.highlight < 0;
    $('paletteList').innerHTML = rows.length ? rows.map(function (r) {
      var e = r.entry, cls = 'pal-row' + (r.index === state.activeColor ? ' active' : '') + (r.index === state.highlight ? ' hl' : '') + (r.use.buy ? '' : ' unused');
      return '<div class="' + cls + '" data-idx="' + r.index + '" title="DMC ' + esc(e.code) + ' ' + esc(e.name) + ' · ' + e.hex + '">' +
        '<span class="sw" style="background:' + e.hex + ';color:' + XS.Render.inkFor(e, r.index, true, -1) + '">' + esc(e.symbol) + '</span>' +
        '<span class="code">' + esc(e.code) + '</span><span class="name">' + esc(e.name) + '</span>' +
        '<span class="num">' + num(r.count) + '</span>' +
        '<span class="num" title="' + r.use.skeins.toFixed(2) + ' skein · ' + r.use.meters.toFixed(1) + ' m of thread">' + r.use.buy + '</span>' +
        '<span class="acts"><button class="mini" type="button" data-act="swap" title="Swap for another DMC shade">⇄</button>' +
        '<button class="mini" type="button" data-act="del" title="Remove this thread (its stitches merge into the closest shade)">✕</button></span></div>';
    }).join('') : '<div class="pal-empty">No threads yet. Generate a pattern, or add a DMC shade to stitch by hand.</div>';
    refreshActive();
  }

  /** The "active thread" chip in the toolbar. */
  function refreshActive() {
    var e = Model.project.palette[state.activeColor], chip = $('activeColor');
    chip.innerHTML = e ? '<i style="background:' + e.hex + '"></i>DMC ' + esc(e.code) : '';
    if (e) chip.title = 'Active thread: DMC ' + e.code + ' ' + e.name;
  }

  function removeThread(idx) {
    var P = Model.project, e = P.palette[idx], many = P.palette.length > 1;
    Model.transact('Remove thread', function () {
      Model.removeColor(idx);
      state.highlight = -1;
      if (state.activeColor === idx) state.activeColor = 0; else if (state.activeColor > idx) state.activeColor--;
    });
    app.toast('Removed DMC ' + e.code + (many ? '; its stitches merged into the closest shade.' : '.') + ' Undo brings it back.');
  }

  /* ---------- DMC picker ---------- */

  function fillDmc(query) {
    var q = query.trim().toLowerCase();
    var items = DMC.list.filter(function (d) { return !q || d.code.toLowerCase().indexOf(q) === 0 || d.name.toLowerCase().indexOf(q) >= 0; });
    if (q) {
      items.sort(function (a, b) { return (b.code.toLowerCase() === q) - (a.code.toLowerCase() === q) || (b.code.toLowerCase().indexOf(q) === 0) - (a.code.toLowerCase().indexOf(q) === 0) || a.order - b.order; });
    } else if (dmcMode && dmcMode.type === 'swap') {
      var cur = Model.project.palette[dmcMode.idx], ref = [0, 0, 0];
      XS.Color.rgbToOklab(cur.rgb[0], cur.rgb[1], cur.rgb[2], ref, 0);
      var dist = function (d) { return Math.pow(d.lab[0] - ref[0], 2) + Math.pow(d.lab[1] - ref[1], 2) + Math.pow(d.lab[2] - ref[2], 2); };
      items = items.slice().sort(function (a, b) { return dist(a) - dist(b); });
    }
    $('dmcGrid').innerHTML = items.length ? items.map(function (d) {
      return '<button type="button" class="dmc-item" data-code="' + esc(d.code) + '" title="DMC ' + esc(d.code) + ' ' + esc(d.name) + '"><i style="background:' + d.hex + '"></i><b>' +
        esc(d.code) + '</b><span>' + esc(d.name) + '</span></button>';
    }).join('') : '<div class="pal-empty">No DMC shade matches that search.</div>';
    $('dmcGrid').scrollTop = 0;
  }

  function openDmc(mode) {
    dmcMode = mode;
    var cur = mode.type === 'swap' ? Model.project.palette[mode.idx] : null;
    $('dmcTitle').textContent = cur ? 'Swap DMC ' + cur.code + ' ' + cur.name + ' for… (closest shades first)' : 'Add a DMC thread';
    $('dmcSearch').value = '';
    fillDmc('');
    var dlg = $('dlgDmc');
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
    $('dmcSearch').focus();
  }

  function closeDmc() {
    var dlg = $('dlgDmc');
    if (dlg.close) dlg.close(); else dlg.removeAttribute('open');
  }

  function chooseDmc(code) {
    var dmc = DMC.get(code), mode = dmcMode;
    if (!dmc || !mode) return;
    closeDmc();
    if (mode.type === 'add') {
      var had = Model.findCode(dmc.code) >= 0;
      Model.transact('Add thread', function () { state.activeColor = Model.addColor(dmc); });
      if (had) { refreshPalette(); app.redraw(); }
      app.toast(had ? 'DMC ' + dmc.code + ' is already in your threads — selected it.' : 'Added DMC ' + dmc.code + ' ' + dmc.name + '.');
    } else {
      var before = Model.project.palette.length, old = Model.project.palette[mode.idx];
      Model.transact('Swap thread', function () {
        var at = Model.replaceColor(mode.idx, dmc);
        state.activeColor = at;
        if (state.highlight >= 0) state.highlight = at;
      });
      app.toast('DMC ' + old.code + ' → DMC ' + dmc.code + (Model.project.palette.length < before ? ' (merged with the thread you already had).' : '.'));
    }
  }

  /* ---------- fabric & floss ---------- */

  function syncFabricInputs() {
    var f = Model.project.fabric, sel = $('selCount');
    if (!Array.prototype.some.call(sel.options, function (o) { return Number(o.value) === f.count; })) sel.add(new Option(String(f.count), String(f.count)));
    $('selFabric').value = f.type; sel.value = String(f.count); $('selOver').value = String(f.over);
    $('selStrands').value = String(f.strands); $('selBsStrands').value = String(f.bsStrands);
    $('fabricColor').value = f.color.toLowerCase(); $('inMargin').value = f.margin; $('inWaste').value = f.waste;
  }

  function onFabric(e) {
    var f = Model.project.fabric;
    if (e.target.id === 'selFabric') {
      var d = Calc.FABRICS[$('selFabric').value];
      f.type = $('selFabric').value; f.count = d.count; f.over = d.over;
      f.strands = Calc.strandRange(d.count / d.over, f.type).rec;
      syncFabricInputs();
    } else {
      f.count = Number($('selCount').value); f.over = Number($('selOver').value) === 2 ? 2 : 1;
      f.strands = Number($('selStrands').value); f.bsStrands = Number($('selBsStrands').value);
      f.color = $('fabricColor').value; f.margin = clampNum($('inMargin').value, 0, 20, 3); f.waste = clampNum($('inWaste').value, 0, 200, 35);
    }
    refreshFabric(); refreshPalette(); refreshSummary();
    app.redraw(); app.metaChanged();
  }

  function dims() {
    var P = Model.project;
    return P.w ? { w: P.w, h: P.h, planned: false } : Object.assign({ planned: true }, app.targetSize());
  }

  function refreshFabric() {
    var f = Model.project.fabric, d = dims(), a = Calc.advice(f), s = Calc.finishedSize(d.w, d.h, f);
    var mark = a.level === 'ok' ? '✓ ' : '⚠ ';
    $('fabricInfo').innerHTML =
      '<div class="big">' + esc(a.headline) + '</div><div>' + esc(a.detail) + '</div>' +
      '<dl><dt>' + (d.planned ? 'Planned size' : 'Finished size') + '</dt><dd>' + esc(Calc.fmtInches(s.inW) + ' × ' + Calc.fmtInches(s.inH)) + '<br>' + esc(s.cmW.toFixed(1) + ' × ' + s.cmH.toFixed(1) + ' cm') + '</dd>' +
      '<dt>Cut fabric at least</dt><dd>' + esc(Calc.fmtInches(s.cutInW) + ' × ' + Calc.fmtInches(s.cutInH)) + '<br>' + esc(s.cutCmW.toFixed(1) + ' × ' + s.cutCmH.toFixed(1) + ' cm') + '</dd>' +
      '<dt>Needle</dt><dd>' + esc(a.needle.replace('Tapestry needle size', 'Tapestry')) + '</dd></dl>' +
      '<div class="verdict ' + a.level + '">' + mark + esc(a.verdict) + '</div>' +
      '<ul><li>' + esc(a.range) + '</li>' + a.notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul>';
  }

  function refreshSummary() {
    var P = Model.project, el = $('summary');
    if (!P.w) { el.innerHTML = '<dt>No pattern yet</dt><dd></dd>'; return; }
    var st = Model.stats(), t = Exporter.totals(), s = Calc.finishedSize(P.w, P.h, P.fabric), tot = st.total;
    var kinds = [plural(tot.full, 'full cross', 'full crosses')];
    if (tot.half) kinds.push(num(tot.half) + ' half');
    if (tot.quarter) kinds.push(num(tot.quarter) + ' ¼');
    if (tot.three) kinds.push(num(tot.three) + ' ¾');
    var rows = [
      ['Design', P.w + ' × ' + P.h + ' stitches'],
      ['Stitched squares', num(st.stitchedCells) + ' of ' + num(P.w * P.h)],
      ['Stitches', kinds.join(' · ')],
      ['Backstitch', tot.back ? tot.back.toFixed(1) + ' stitch lengths' : 'none'],
      ['Threads', plural(t.used, 'DMC color')],
      ['Finished size', Calc.fmtInches(s.inW) + ' × ' + Calc.fmtInches(s.inH) + ' · ' + s.cmW.toFixed(1) + ' × ' + s.cmH.toFixed(1) + ' cm'],
      ['Floss to buy', plural(t.buy, 'skein') + ' (' + t.skeins.toFixed(1) + ' used)']
    ];
    el.innerHTML = rows.map(function (r) { return '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('');
  }

  /* ---------- confetti ---------- */

  function refreshConfetti() {
    var P = Model.project, c = state.confetti, info;
    c.size = Math.round(clampNum($('inConfetti').value, 1, 10, 1));
    c.on = $('chkConfetti').checked;
    if (!P.w) {
      c.mask = null; c.count = 0; c.groups = 0;
      info = 'Generate a pattern to check it.';
    } else {
      var found = Model.findConfetti(c.size), full = Model.stats().total.full;
      c.mask = found.mask; c.count = found.count; c.groups = found.groups;
      info = c.count
        ? plural(c.count, 'confetti stitch', 'confetti stitches') + ' in ' + plural(c.groups, 'spot') + ' — ' + (100 * c.count / Math.max(1, full)).toFixed(1) + '% of the chart.'
        : 'No confetti at this setting — nice and tidy.';
    }
    $('confettiInfo').textContent = info;
    $('btnConfettiClean').disabled = !c.count;
  }

  function cleanConfetti() {
    var merged = 0, pruned = 0, size = state.confetti.size;
    Model.transact('Merge confetti', function () {
      merged = Model.cleanConfetti(size);
      if (merged) pruned = Model.pruneUnused();
      if (pruned) { state.highlight = -1; state.activeColor = 0; }
    });
    app.toast(merged
      ? 'Merged ' + plural(merged, 'stray stitch', 'stray stitches') + (pruned ? ' and dropped ' + plural(pruned, 'thread') + ' no longer needed' : '') + '. Undo brings them back.'
      : 'Nothing to merge: the remaining lone stitches sit on bare fabric.');
  }

  /* ---------- notes & ORT jar ---------- */

  function refreshOrt() {
    var ort = Model.project.ort, total = 0;
    ort.log.forEach(function (e) { total += e.pinches; });
    var pct = Math.min(100, Math.round(100 * total / JAR_PINCHES));
    $('ortFill').style.height = pct + '%';
    $('ortTotal').textContent = !total ? 'Your ORT jar is empty'
      : pct >= 100 ? 'Jar is full (' + plural(total, 'pinch', 'pinches') + ')! Time for a new one.'
      : plural(total, 'pinch', 'pinches') + ' saved · jar ' + pct + '% full';
    $('ortLog').innerHTML = ort.log.slice(0, 60).map(function (e) {
      return '<li><time>' + esc(e.date) + '</time><span>+' + e.pinches + (e.note ? ' · ' + esc(e.note) : '') + '</span></li>';
    }).join('');
  }

  function today() {
    var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  /** A button that asks for a second click instead of opening a blocking confirm dialog. */
  function confirmButton(btn, question, action) {
    var label = btn.textContent, timer = 0;
    btn.addEventListener('click', function () {
      if (btn.dataset.armed) {
        clearTimeout(timer); delete btn.dataset.armed; btn.textContent = label;
        action();
        return;
      }
      btn.dataset.armed = '1'; btn.textContent = question;
      timer = setTimeout(function () { delete btn.dataset.armed; btn.textContent = label; }, 3500);
    });
  }

  /* ---------- wiring ---------- */

  /** Copies project values into the form controls (after load / new). */
  function syncInputs() {
    var P = Model.project;
    $('projectName').value = P.name;
    $('notes').value = P.notes;
    $('ortMemo').value = P.ort.memo;
    syncFabricInputs();
  }

  function refresh() {
    refreshConfetti();
    refreshPalette();
    refreshFabric();
    refreshSummary();
    refreshOrt();
  }

  function init(appApi) {
    app = appApi; state = appApi.state;
    Calc.COUNTS.forEach(function (c) { $('selCount').add(new Option(String(c), String(c))); });

    $('paletteList').addEventListener('click', function (e) {
      var row = e.target.closest('.pal-row');
      if (!row) return;
      var idx = Number(row.dataset.idx), act = e.target.closest('[data-act]');
      if (!act) app.toggleHighlight(idx);
      else if (act.dataset.act === 'swap') openDmc({ type: 'swap', idx: idx });
      else removeThread(idx);
    });
    $('selSort').addEventListener('change', function () { sort = $('selSort').value; refreshPalette(); });
    $('btnAddColor').addEventListener('click', function () { openDmc({ type: 'add' }); });
    $('btnClearHighlight').addEventListener('click', function () { app.toggleHighlight(-1); });

    $('dmcSearch').addEventListener('input', function () { fillDmc($('dmcSearch').value); });
    $('dmcSearch').addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      var first = $('dmcGrid').querySelector('.dmc-item');
      if (first) chooseDmc(first.dataset.code);
    });
    $('dmcGrid').addEventListener('click', function (e) {
      var item = e.target.closest('.dmc-item');
      if (item) chooseDmc(item.dataset.code);
    });
    $('dmcClose').addEventListener('click', closeDmc);
    $('dlgDmc').addEventListener('click', function (e) { if (e.target === $('dlgDmc')) closeDmc(); });

    ['selFabric', 'selCount', 'selOver', 'selStrands', 'selBsStrands', 'inMargin', 'inWaste'].forEach(function (id) { $(id).addEventListener('change', onFabric); });
    $('fabricColor').addEventListener('input', onFabric);

    $('inConfetti').addEventListener('input', function () { refreshConfetti(); app.redraw(); });
    $('chkConfetti').addEventListener('change', function () { refreshConfetti(); app.redraw(); });
    $('btnConfettiClean').addEventListener('click', cleanConfetti);

    $('notes').addEventListener('input', function () { Model.project.notes = $('notes').value; app.metaChanged(); });
    $('ortMemo').addEventListener('input', function () { Model.project.ort.memo = $('ortMemo').value; app.metaChanged(); });
    $('btnOrtAdd').addEventListener('click', function () {
      Model.project.ort.log.unshift({ date: today(), pinches: Number($('ortAmount').value) || 1, note: $('ortNote').value.trim().slice(0, 300) });
      $('ortNote').value = '';
      refreshOrt(); app.metaChanged();
    });
    confirmButton($('btnOrtReset'), 'Really empty it?', function () {
      Model.project.ort.log = [];
      refreshOrt(); app.metaChanged();
    });
  }

  XS.Panels = {
    init: init, refresh: refresh, syncInputs: syncInputs, refreshPalette: refreshPalette, refreshActive: refreshActive,
    refreshFabric: refreshFabric, refreshConfetti: refreshConfetti, confirmButton: confirmButton
  };
})(typeof self !== 'undefined' ? self : globalThis);
