/* App shell: shared state, drawing loop, image -> pattern, and the top-level wiring. */
(function (root) {
  'use strict';
  var XS = root.XS = root.XS || {};
  var Model = XS.Model, Render = XS.Render, Tools = XS.Tools, Panels = XS.Panels, Exporter = XS.Exporter, Quantize = XS.Quantize;
  var esc = Exporter.esc, num = Exporter.num;
  var $ = function (id) { return document.getElementById(id); };

  var SAVE_KEY = 'xstitch.autosave.v1';
  var ZOOM_100 = 12;          // pixels per stitch shown as "100%"
  var MAX_SOURCE = 1600;      // working copy of the photo, longest side
  var PART_NAME = { h: 'half', q: '¼', t: '¾' };

  var state = {
    tool: 'pan', activeColor: 0, highlight: -1,
    show: { colors: true, symbols: true, codes: false, grid: true, backstitch: true, stitched: false },
    view: { scale: 8, ox: 0, oy: 0 }, fitted: true, interacting: false,
    halfDir: '/', brush: 1, snapHalf: false, frogBack: true,
    confetti: { on: false, size: 1, mask: null, count: 0, groups: 0 },
    hover: null, line: null, dot: null,
    source: null,               // { canvas, name, w, h }
    aspect: 1, lock: true
  };

  var canvas, ctx, dpr = 1, raf = 0, working = false;
  var toastTimer = 0, saveTimer = 0, lastStitchTool = 'full', lastDims = '';

  function clampInt(v, lo, hi, fallback) {
    v = Math.round(Number(v));
    return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fallback;
  }
  function later(fn) { return new Promise(function (resolve) { setTimeout(resolve, 40); }).then(fn); }

  /* ---------- drawing ---------- */

  function paint() {
    raf = 0;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Render.draw(ctx, {
      project: Model.project, version: Model.version,
      width: canvas.clientWidth, height: canvas.clientHeight,
      scale: state.view.scale, ox: state.view.ox, oy: state.view.oy,
      show: state.show, highlight: state.highlight,
      confetti: state.confetti.on ? state.confetti.mask : null,
      rulers: true, fast: state.interacting, background: '#ece8e0',
      hover: state.hover, line: state.line, dot: state.dot
    });
  }
  function redraw() { if (!raf) raf = requestAnimationFrame(paint); }

  function viewChanged() {
    $('zoomLabel').textContent = Model.project.w ? Math.round(100 * state.view.scale / ZOOM_100) + '%' : '—';
    redraw();
  }

  function resize() {
    var wrap = $('chartWrap');
    dpr = window.devicePixelRatio || 1;
    var w = Math.max(1, Math.round(wrap.clientWidth * dpr)), h = Math.max(1, Math.round(wrap.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    if (state.fitted && Model.project.w) Tools.fit(); else redraw();
  }

  /* ---------- feedback ---------- */

  function toast(message, isError) {
    var el = $('toast');
    el.textContent = message;
    el.classList.toggle('error', !!isError);
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, isError ? 6000 : 3600);
  }

  function setBusy(on, label) {
    working = on;
    $('busy').hidden = !on;
    if (on) $('busy').lastChild.textContent = label || 'Charting your pattern…';
  }

  function setStatusMsg(text) { $('statusMsg').textContent = text || ''; }

  /** Status bar: what is under the pointer. */
  function status(cell) {
    var P = Model.project;
    if (!cell) { $('statusPos').textContent = ''; $('statusColor').innerHTML = ''; return; }
    $('statusPos').textContent = 'Column ' + (cell.x + 1) + ' · Row ' + (cell.y + 1);
    var tag = function (c, prefix) {
      var e = P.palette[c];
      return e ? '<i style="background:' + e.hex + '"></i>' + (prefix || '') + 'DMC ' + esc(e.code) + ' ' + esc(e.name) + ' ' + esc(e.symbol) : '';
    };
    var full = Model.fullAt(cell.x, cell.y), parts = Model.partsAt(cell.x, cell.y);
    $('statusColor').innerHTML = full >= 0 ? tag(full)
      : parts ? parts.map(function (p) { return tag(p.c, PART_NAME[p.t] + ' '); }).join(' + ')
      : '<span style="color:var(--muted)">no stitch</span>';
  }

  /* ---------- size controls ---------- */

  function targetSize() {
    return { w: clampInt($('inWidth').value, 5, Model.MAX_SIDE, 100), h: clampInt($('inHeight').value, 5, Model.MAX_SIDE, 100) };
  }

  function updateSizeInfo() {
    var t = targetSize(), P = Model.project;
    var text = t.w + ' × ' + t.h + ' = ' + num(t.w * t.h) + ' stitches';
    if (P.w && (P.w !== t.w || P.h !== t.h)) text += ' (chart is now ' + P.w + ' × ' + P.h + ')';
    $('sizeInfo').textContent = text;
  }

  function markDirty() {
    if (!state.source || !Model.project.w) return;
    $('btnGenerate').classList.add('attention');
    $('genStatus').textContent = 'Settings changed — press Generate to update the chart.';
  }

  function sizeEdited(which) {
    if (state.lock && state.aspect) {
      if (which === 'w') $('inHeight').value = clampInt(Number($('inWidth').value) / state.aspect, 5, Model.MAX_SIDE, 100);
      else $('inWidth').value = clampInt(Number($('inHeight').value) * state.aspect, 5, Model.MAX_SIDE, 100);
    }
    updateSizeInfo(); Panels.refreshFabric(); markDirty();
  }

  /** Sets the longer side to n stitches, keeping the image's proportions. */
  function setLongSide(n) {
    var a = state.aspect || 1;
    $('inWidth').value = a >= 1 ? n : clampInt(n * a, 5, Model.MAX_SIDE, n);
    $('inHeight').value = a >= 1 ? clampInt(n / a, 5, Model.MAX_SIDE, n) : n;
    updateSizeInfo(); Panels.refreshFabric(); markDirty();
  }

  /* ---------- image in ---------- */

  function setSource(drawable, name) {
    var sw = drawable.naturalWidth || drawable.width, sh = drawable.naturalHeight || drawable.height;
    if (!sw || !sh) throw new Error('The image is empty.');
    var k = Math.min(1, MAX_SOURCE / Math.max(sw, sh));
    var cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(sw * k)); cv.height = Math.max(1, Math.round(sh * k));
    var c = cv.getContext('2d');
    c.imageSmoothingQuality = 'high';
    c.drawImage(drawable, 0, 0, cv.width, cv.height);
    state.source = { canvas: cv, name: name, w: sw, h: sh };
    state.aspect = sw / sh;

    var tk = Math.min(1, 520 / Math.max(cv.width, cv.height)), th = document.createElement('canvas');
    th.width = Math.max(1, Math.round(cv.width * tk)); th.height = Math.max(1, Math.round(cv.height * tk));
    th.getContext('2d').drawImage(cv, 0, 0, th.width, th.height);
    $('thumb').src = th.toDataURL('image/png');
    $('thumb').hidden = false; $('dropHint').hidden = true;
    $('imgInfo').textContent = name + ' · ' + sw + ' × ' + sh + ' px';
    $('btnGenerate').disabled = false;

    var t = targetSize();
    setLongSide(Math.max(t.w, t.h));
    if (!Model.hasStitches() && /^Untitled/.test(Model.project.name)) {
      Model.project.name = name.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Untitled pattern';
      $('projectName').value = Model.project.name;
    }
  }

  function loadImageFile(file) {
    if (!file) return;
    if (!/^image\//.test(file.type)) { toast('That file is not an image (use PNG, JPG or WebP).', true); return; }
    var name = file.name.replace(/\.[^.]+$/, '');
    var use = function (drawable) {
      try { setSource(drawable, name); generate(); } catch (err) { toast(err.message, true); }
    };
    var viaImg = function () {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); use(img); };
      img.onerror = function () { URL.revokeObjectURL(url); toast('Could not read that image.', true); };
      img.src = url;
    };
    // Decoding straight from the file works the same from file:// as from a server.
    if (root.createImageBitmap) root.createImageBitmap(file).then(use, viaImg); else viaImg();
  }

  /** A built-in flower so the app can be tried without any file. */
  function sampleCanvas() {
    var cv = document.createElement('canvas');
    cv.width = 480; cv.height = 480;
    var c = cv.getContext('2d'), i;
    var sky = c.createLinearGradient(0, 0, 0, 480);
    sky.addColorStop(0, '#bfe3f5'); sky.addColorStop(1, '#fdf3d8');
    c.fillStyle = sky; c.fillRect(0, 0, 480, 480);
    c.strokeStyle = '#3f8f29'; c.lineWidth = 14; c.lineCap = 'round';
    c.beginPath(); c.moveTo(240, 474); c.quadraticCurveTo(222, 360, 240, 250); c.stroke();
    var leaf = function (x, y, rot, color) {
      c.save(); c.translate(x, y); c.rotate(rot); c.fillStyle = color;
      c.beginPath(); c.ellipse(0, -48, 21, 50, 0, 0, Math.PI * 2); c.fill(); c.restore();
    };
    leaf(234, 392, -0.95, '#47a72f'); leaf(238, 350, 0.85, '#628a28');
    for (i = 0; i < 10; i++) {
      c.save(); c.translate(240, 196); c.rotate(i * Math.PI / 5);
      var g = c.createLinearGradient(0, -36, 0, -166);
      g.addColorStop(0, '#d1286a'); g.addColorStop(1, '#ffb0be');
      c.fillStyle = g;
      c.beginPath(); c.ellipse(0, -100, 35, 68, 0, 0, Math.PI * 2); c.fill();
      c.restore();
    }
    var core = c.createRadialGradient(230, 186, 4, 240, 196, 48);
    core.addColorStop(0, '#ffe793'); core.addColorStop(0.7, '#ffa32b'); core.addColorStop(1, '#ae7720');
    c.fillStyle = core;
    c.beginPath(); c.arc(240, 196, 45, 0, Math.PI * 2); c.fill();
    return cv;
  }

  function loadSample() {
    try { setSource(sampleCanvas(), 'Sample flower'); generate(); } catch (err) { toast(err.message, true); }
  }

  /* ---------- image -> pattern ---------- */

  /** The source image at stitch resolution: supersampled, then box-averaged. */
  function rasterize(w, h) {
    var src = state.source.canvas;
    var k = Math.max(1, Math.min(8, Math.floor(Math.min(src.width / w, src.height / h))));
    var tmp = document.createElement('canvas');
    tmp.width = w * k; tmp.height = h * k;
    var c = tmp.getContext('2d', { willReadFrequently: true });
    // enlarging a tiny image (pixel art, icons) must stay crisp; shrinking should be smooth
    c.imageSmoothingEnabled = src.width >= w && src.height >= h; c.imageSmoothingQuality = 'high';
    c.drawImage(src, 0, 0, tmp.width, tmp.height);
    var data = c.getImageData(0, 0, tmp.width, tmp.height).data;
    return k === 1 ? data : Quantize.boxDownscale(data, w, h, k);
  }

  function generate() {
    if (!state.source || working) return;
    var size = targetSize();
    $('inWidth').value = size.w; $('inHeight').value = size.h;
    var colors = clampInt($('inColors').value, 2, 120, 24);
    $('inColors').value = colors; $('rngColors').value = colors;
    setBusy(true);
    later(function () {
      var t0 = performance.now();
      var rgba = rasterize(size.w, size.h);
      Quantize.adjust(rgba, {
        brightness: Number($('adjBrightness').value), contrast: Number($('adjContrast').value), saturation: Number($('adjSaturation').value)
      });
      var out = Quantize.buildPattern(rgba, size.w, size.h, {
        colors: colors, dither: Number($('rngDither').value) / 100, removeBackground: $('chkRemoveBg').checked
      });
      if (!out.palette.length) throw new Error('The image is fully transparent — there is nothing to stitch.');
      state.activeColor = 0; state.highlight = -1; state.fitted = true;
      Model.transact('Generate pattern', function () { Model.setPattern(size.w, size.h, out.cells, out.palette); });
      $('btnGenerate').classList.remove('attention');
      var note = out.palette.length < colors ? ' The image only needed ' + out.palette.length + ' of the ' + colors + ' colors.' : '';
      $('genStatus').textContent = 'Charted ' + size.w + ' × ' + size.h + ' stitches in ' + out.palette.length + ' DMC colors.' + note;
      var ms = performance.now() - t0;
      setStatusMsg('Pattern generated in ' + (ms < 950 ? Math.max(1, Math.round(ms)) + ' ms' : (ms / 1000).toFixed(1) + ' s'));
    }).catch(function (err) {
      toast('Could not chart this image: ' + err.message, true);
    }).then(function () { setBusy(false); });
  }

  /* ---------- tools, threads, view ---------- */

  function setTool(name) {
    state.tool = name;
    if (name !== 'pan' && name !== 'pick') lastStitchTool = name;
    document.querySelectorAll('.tool').forEach(function (b) {
      var on = b.dataset.tool === name;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
    });
    document.querySelectorAll('#toolOpts .opt').forEach(function (o) { o.hidden = o.dataset.for.split(' ').indexOf(name) < 0; });
    state.hover = null; state.dot = null;
    Tools.setCursor();
    redraw();
  }

  function pickColor(idx) {
    var e = Model.project.palette[idx];
    if (!e) return;
    state.activeColor = idx;
    Panels.refreshPalette();
    if (state.tool === 'pick') setTool(lastStitchTool);
    setStatusMsg('Stitching with DMC ' + e.code + ' ' + e.name);
  }

  /** Highlights one thread across the chart (and makes it the active thread); -1 or a repeat click clears it. */
  function toggleHighlight(idx) {
    if (idx < 0 || idx === state.highlight || !Model.project.palette[idx]) state.highlight = -1;
    else { state.highlight = idx; state.activeColor = idx; }
    Panels.refreshPalette();
    redraw();
  }

  function setView(key, on) {
    state.show[key] = on;
    var b = document.querySelector('.toggle[data-view="' + key + '"]');
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
    redraw();
  }

  /* ---------- project lifecycle ---------- */

  function save() {
    clearTimeout(saveTimer);
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(Model.toJSON())); } catch (e) { /* storage full or blocked: keep working */ }
  }
  function scheduleSave() { clearTimeout(saveTimer); saveTimer = setTimeout(save, 700); }

  /** Reopens the pattern baked into a standalone file, or the last autosave. */
  function restore() {
    var embedded = Exporter.embeddedProject(), saved = null;
    try { saved = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) { saved = null; }
    var candidates = embedded && (!saved || saved.id !== embedded.id) ? [embedded, saved] : [saved, embedded];
    for (var i = 0; i < candidates.length; i++) {
      if (!candidates[i]) continue;
      try { Model.fromJSON(candidates[i]); return true; } catch (e) { /* try the next one */ }
    }
    return false;
  }

  function onModel(kind) {
    var P = Model.project, dimsNow = P.w + 'x' + P.h;
    if (kind === 'load') {
      state.highlight = -1; state.activeColor = 0;
      Panels.syncInputs();
      if (P.w) {
        $('inWidth').value = P.w; $('inHeight').value = P.h;
        if (!state.source) state.aspect = P.w / P.h;
      }
    }
    if (dimsNow !== lastDims) { lastDims = dimsNow; state.fitted = true; }
    $('emptyState').hidden = P.w > 0;
    $('btnUndo').disabled = !Model.canUndo();
    $('btnRedo').disabled = !Model.canRedo();
    $('btnUndo').title = 'Undo' + (Model.canUndo() ? ': ' + Model.undoLabel() : '') + ' (Ctrl+Z)';
    $('btnRedo').title = 'Redo' + (Model.canRedo() ? ': ' + Model.redoLabel() : '') + ' (Ctrl+Y)';
    Panels.refresh();
    updateSizeInfo();
    if (state.fitted && P.w) Tools.fit(); else viewChanged();
    scheduleSave();
  }

  function undo() { var label = Model.undo(); if (label) setStatusMsg('Undid: ' + label); }
  function redo() { var label = Model.redo(); if (label) setStatusMsg('Redid: ' + label); }

  function newProject() {
    state.source = null; state.aspect = 1;
    $('thumb').hidden = true; $('thumb').removeAttribute('src'); $('dropHint').hidden = false;
    $('imgInfo').textContent = 'No image yet';
    $('btnGenerate').disabled = true; $('btnGenerate').classList.remove('attention');
    $('genStatus').textContent = '';
    $('inWidth').value = 100; $('inHeight').value = 100;
    setStatusMsg('');
    Model.reset(0, 0);
  }

  function openProjectFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        Model.fromJSON(JSON.parse(String(reader.result)));
        toast('Opened “' + Model.project.name + '”.');
      } catch (err) {
        toast(err instanceof SyntaxError ? 'That file is not valid JSON.' : err.message, true);
      }
    };
    reader.onerror = function () { toast('Could not read that file.', true); };
    reader.readAsText(file);
  }

  function openFile(file) {
    if (!file) return;
    if (/\.json$/i.test(file.name) || file.type === 'application/json') openProjectFile(file); else loadImageFile(file);
  }

  /* ---------- export menu ---------- */

  var DONE = {
    png: 'Chart image saved.', svg: 'Chart SVG saved.', csv: 'Thread list saved.', json: 'Project file saved.',
    html: 'Standalone app saved — it runs offline in any browser.', 'html-pattern': 'Standalone app with this pattern saved.'
  };

  function closeMenu() { $('exportMenu').hidden = true; $('btnExport').setAttribute('aria-expanded', 'false'); }

  function runExport(kind) {
    closeMenu();
    if (kind !== 'html' && !Model.project.w) { toast('Create a pattern first.', true); return; }
    var view = { show: state.show }, job;
    if (kind === 'print') {
      setBusy(true, 'Laying out the pages…');
      job = later(function () { return Exporter.print(view); }).then(function () { setBusy(false); }, function (err) { setBusy(false); throw err; });
    } else {
      job = later(function () {
        if (kind === 'png') return Exporter.png(view);
        if (kind === 'svg') return Exporter.svg(view);
        if (kind === 'csv') return Exporter.csv();
        if (kind === 'json') return Exporter.json();
        return Exporter.standalone(kind === 'html-pattern');
      }).then(function () { toast(DONE[kind]); });
    }
    job.catch(function (err) { toast(err.message, true); });
  }

  /* ---------- keyboard ---------- */

  var TOOL_KEYS = { v: 'pan', b: 'full', h: 'half', q: 'quarter', t: 'three', l: 'backstitch', g: 'fill', i: 'pick', e: 'frog', f: 'frog' };

  function onKey(e) {
    var key = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
    if (mod && key === 's') { e.preventDefault(); if (Model.project.w) runExport('json'); return; }
    if (Tools.isTyping(e) || $('dlgDmc').open) return;
    if (mod && key === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if (mod && key === 'y') { e.preventDefault(); redo(); return; }
    if (mod || e.altKey) return;
    if (TOOL_KEYS[key]) { setTool(TOOL_KEYS[key]); return; }
    if (key === '+' || key === '=') Tools.zoomBy(1.25);
    else if (key === '-' || key === '_') Tools.zoomBy(0.8);
    else if (key === '0') Tools.fit();
    else if (key === 'escape') { closeMenu(); if (state.highlight >= 0) toggleHighlight(-1); }
    else if (key === 'arrowleft') Tools.panBy(60, 0);
    else if (key === 'arrowright') Tools.panBy(-60, 0);
    else if (key === 'arrowup') Tools.panBy(0, 60);
    else if (key === 'arrowdown') Tools.panBy(0, -60);
    else return;
    e.preventDefault();
  }

  /* ---------- wiring ---------- */

  function bind() {
    var on = function (id, type, fn) { $(id).addEventListener(type, fn); };

    // top bar
    on('projectName', 'input', function () { Model.project.name = $('projectName').value.trim() || 'Untitled pattern'; scheduleSave(); });
    ['btnOpenImage', 'dropZone', 'btnEmptyOpen'].forEach(function (id) { on(id, 'click', function () { $('fileImage').click(); }); });
    on('fileImage', 'change', function () { loadImageFile($('fileImage').files[0]); $('fileImage').value = ''; });
    on('btnSample', 'click', loadSample);
    on('btnEmptySample', 'click', loadSample);
    on('btnOpenProject', 'click', function () { $('fileProject').click(); });
    on('fileProject', 'change', function () { openProjectFile($('fileProject').files[0]); $('fileProject').value = ''; });
    Panels.confirmButton($('btnNew'), 'Discard this pattern?', newProject);
    on('btnUndo', 'click', undo);
    on('btnRedo', 'click', redo);
    on('btnExport', 'click', function (e) {
      e.stopPropagation();
      var open = $('exportMenu').hidden;
      $('exportMenu').hidden = !open; $('btnExport').setAttribute('aria-expanded', String(open));
    });
    on('exportMenu', 'click', function (e) { var b = e.target.closest('[data-export]'); if (b) runExport(b.dataset.export); });
    document.addEventListener('click', function (e) { if (!e.target.closest('.menu-wrap')) closeMenu(); });

    // image adjustments and conversion settings
    [['adjBrightness', 'outBrightness'], ['adjContrast', 'outContrast'], ['adjSaturation', 'outSaturation']].forEach(function (pair) {
      on(pair[0], 'input', function () {
        $(pair[1]).textContent = $(pair[0]).value;
        $('thumb').style.filter = 'brightness(' + (1 + Number($('adjBrightness').value) / 200) + ') contrast(' + (1 + Number($('adjContrast').value) / 100) +
          ') saturate(' + (1 + Number($('adjSaturation').value) / 100) + ')';
        markDirty();
      });
    });
    on('inWidth', 'input', function () { sizeEdited('w'); });
    on('inHeight', 'input', function () { sizeEdited('h'); });
    on('lockAspect', 'click', function () {
      state.lock = !state.lock;
      $('lockAspect').classList.toggle('on', state.lock); $('lockAspect').setAttribute('aria-pressed', String(state.lock));
      if (state.lock) sizeEdited('w');
    });
    on('sizePresets', 'click', function (e) { var b = e.target.closest('[data-size]'); if (b) setLongSide(Number(b.dataset.size)); });
    on('rngColors', 'input', function () { $('inColors').value = $('rngColors').value; markDirty(); });
    on('inColors', 'input', function () { $('rngColors').value = clampInt($('inColors').value, 2, 120, 24); markDirty(); });
    on('rngDither', 'input', function () { var v = Number($('rngDither').value); $('outDither').textContent = v ? v + '%' : 'Off'; markDirty(); });
    on('chkRemoveBg', 'change', markDirty);
    on('btnGenerate', 'click', generate);

    // toolbar
    document.querySelectorAll('.tool').forEach(function (b) { b.addEventListener('click', function () { setTool(b.dataset.tool); }); });
    document.querySelectorAll('.toggle').forEach(function (b) { b.addEventListener('click', function () { setView(b.dataset.view, !state.show[b.dataset.view]); }); });
    document.querySelectorAll('.seg').forEach(function (b) {
      b.addEventListener('click', function () {
        state.halfDir = b.dataset.half;
        document.querySelectorAll('.seg').forEach(function (s) { s.classList.toggle('on', s === b); });
      });
    });
    on('optBrush', 'change', function () { state.brush = clampInt($('optBrush').value, 1, 3, 1); });
    on('optSnapHalf', 'change', function () { state.snapHalf = $('optSnapHalf').checked; });
    on('optFrogBack', 'change', function () { state.frogBack = $('optFrogBack').checked; });
    on('btnZoomIn', 'click', function () { Tools.zoomBy(1.25); });
    on('btnZoomOut', 'click', function () { Tools.zoomBy(0.8); });
    on('btnZoomFit', 'click', function () { Tools.fit(); });

    // files dropped or pasted anywhere
    var depth = 0;
    var hasFiles = function (e) { return !!e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0; };
    window.addEventListener('dragenter', function (e) { if (hasFiles(e)) { e.preventDefault(); depth++; $('dropVeil').hidden = false; } });
    window.addEventListener('dragover', function (e) { if (hasFiles(e)) e.preventDefault(); });
    window.addEventListener('dragleave', function (e) { if (hasFiles(e)) { depth = Math.max(0, depth - 1); if (!depth) $('dropVeil').hidden = true; } });
    window.addEventListener('drop', function (e) {
      depth = 0; $('dropVeil').hidden = true;
      if (!hasFiles(e)) return;
      e.preventDefault();
      openFile(e.dataTransfer.files[0]);
    });
    window.addEventListener('paste', function (e) {
      var files = e.clipboardData && e.clipboardData.files;
      if (files && files.length && /^image\//.test(files[0].type)) { e.preventDefault(); loadImageFile(files[0]); }
    });

    window.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', function () { if (document.hidden) save(); });
    window.addEventListener('pagehide', save);
  }

  function init() {
    canvas = $('chart');
    ctx = canvas.getContext('2d');
    var api = {
      state: state, redraw: redraw, viewChanged: viewChanged, status: status, toast: toast,
      pickColor: pickColor, toggleHighlight: toggleHighlight, metaChanged: scheduleSave, targetSize: targetSize
    };
    Panels.init(api);
    Tools.init(canvas, api);
    bind();
    Model.on(onModel);
    setTool('pan');
    if (!restore()) { Panels.syncInputs(); onModel('init'); }
    if (root.ResizeObserver) new ResizeObserver(resize).observe($('chartWrap')); else window.addEventListener('resize', resize);
    resize();
  }

  XS.App = { state: state, generate: generate, redraw: redraw, toast: toast, setTool: setTool, loadSample: loadSample };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(typeof self !== 'undefined' ? self : globalThis);
