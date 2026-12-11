/* Pointer, wheel and touch handling for the chart: pan, zoom and the stitch tools. */
(function (root) {
  'use strict';
  var XS = root.XS = root.XS || {};
  var Model = XS.Model;

  var LABEL = { full: 'Full stitches', half: 'Half stitches', quarter: 'Quarter stitches', three: 'Three-quarter stitches', frog: 'Frogging' };
  var MIN_SCALE = 0.5, MAX_SCALE = 64;

  var canvas, app, state;
  var drag = null;            // { mode: 'pan' | 'paint' | 'line', ... }
  var touches = new Map();    // pointerId -> {x, y} for two-finger pinch
  var pinch = null;
  var spaceHeld = false;
  var idleTimer = 0;

  function local(e) {
    var r = canvas.getBoundingClientRect(), v = state.view;
    var x = e.clientX - r.left, y = e.clientY - r.top;
    return { x: x, y: y, fx: (x - v.ox) / v.scale, fy: (y - v.oy) / v.scale };
  }

  /** Marks the view as "in motion" so the renderer can skip costly symbols until it settles. */
  function busy() {
    state.interacting = true;
    clearTimeout(idleTimer);
    idleTimer = setTimeout(function () { state.interacting = false; app.redraw(); }, 140);
  }

  function setCursor() {
    var c = drag && drag.mode === 'pan' ? 'grabbing' : (state.tool === 'pan' || spaceHeld) ? 'grab' : '';
    if (c) canvas.setAttribute('data-cursor', c); else canvas.removeAttribute('data-cursor');
  }

  function zoomAt(factor, px, py) {
    var v = state.view, next = Math.max(MIN_SCALE, Math.min(MAX_SCALE, v.scale * factor));
    var f = next / v.scale;
    if (f === 1) return;
    v.ox = px - (px - v.ox) * f; v.oy = py - (py - v.oy) * f; v.scale = next;
    state.fitted = false;
    busy();
    app.viewChanged();
  }

  function zoomBy(factor) {
    zoomAt(factor, canvas.clientWidth / 2, canvas.clientHeight / 2);
  }

  function fit() {
    var P = Model.project;
    if (!P.w || !canvas.clientWidth) return;
    var f = XS.Render.fit(P, canvas.clientWidth, canvas.clientHeight, true);
    state.view.scale = f.scale; state.view.ox = f.ox; state.view.oy = f.oy;
    state.fitted = true;
    app.viewChanged();
  }

  function panBy(dx, dy) {
    state.view.ox += dx; state.view.oy += dy; state.fitted = false;
    busy();
    app.viewChanged();
  }

  function snapPoint(pt, e) {
    var P = Model.project, step = state.snapHalf || (e && e.shiftKey) ? 0.5 : 1;
    return {
      x: Math.max(0, Math.min(P.w, Math.round(pt.fx / step) * step)),
      y: Math.max(0, Math.min(P.h, Math.round(pt.fy / step) * step))
    };
  }

  function needsColor() {
    if (Model.project.palette[state.activeColor]) return false;
    app.toast('Add a thread first: Threads → + Add DMC.');
    return true;
  }

  /* ---------- stitch tools ---------- */

  function applyAt(fx, fy) {
    var cx = Math.floor(fx), cy = Math.floor(fy), tool = drag.tool, key, c = state.activeColor;
    if (tool === 'frog' && state.frogBack) Model.eraseBackNear(fx, fy, 0.3 + (state.brush - 1) * 0.5);
    if (tool === 'full' || tool === 'frog') {
      key = cx + ',' + cy;
      if (key === drag.lastKey) return;
      drag.lastKey = key;
      var n = state.brush, off = Math.floor((n - 1) / 2);
      for (var yy = 0; yy < n; yy++) for (var xx = 0; xx < n; xx++) {
        if (tool === 'full') Model.setFull(cx - off + xx, cy - off + yy, c); else Model.clearCell(cx - off + xx, cy - off + yy);
      }
    } else if (tool === 'half') {
      key = cx + ',' + cy;
      if (key === drag.lastKey) return;
      drag.lastKey = key;
      Model.addPart(cx, cy, { t: 'h', o: state.halfDir, c: c });
    } else {
      var corner = (fy - cy < 0.5 ? 't' : 'b') + (fx - cx < 0.5 ? 'l' : 'r');
      key = cx + ',' + cy + corner;
      if (key === drag.lastKey) return;
      drag.lastKey = key;
      Model.addPart(cx, cy, { t: tool === 'quarter' ? 'q' : 't', o: corner, c: c });
    }
  }

  /** Applies the brush along the path from the previous pointer position, so fast drags leave no gaps. */
  function strokeTo(pt) {
    var a = drag.lastPt;
    if (!a) { applyAt(pt.fx, pt.fy); drag.lastPt = pt; return; }
    var dx = pt.fx - a.fx, dy = pt.fy - a.fy;
    var steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * 2.5));
    for (var i = 1; i <= steps; i++) applyAt(a.fx + dx * i / steps, a.fy + dy * i / steps);
    drag.lastPt = pt;
  }

  function pick(pt) {
    var c = Model.colorAt(Math.floor(pt.fx), Math.floor(pt.fy));
    if (c >= 0) app.pickColor(c);
  }

  function updateHover(pt, e) {
    var P = Model.project, t = state.tool;
    var cx = Math.floor(pt.fx), cy = Math.floor(pt.fy), insideChart = Model.inside(cx, cy);
    state.hover = null; state.dot = null;
    if (insideChart && !spaceHeld) {
      if (t === 'full' || t === 'frog') {
        var off = Math.floor((state.brush - 1) / 2);
        state.hover = { x: cx - off, y: cy - off, size: state.brush };
      } else if (t === 'half' || t === 'quarter' || t === 'three' || t === 'fill' || t === 'pick') {
        state.hover = { x: cx, y: cy, size: 1 };
      }
    }
    if (t === 'backstitch' && !spaceHeld && pt.fx > -1 && pt.fy > -1 && pt.fx < P.w + 1 && pt.fy < P.h + 1) state.dot = snapPoint(pt, e);
    app.status(insideChart ? { x: cx, y: cy } : null);
  }

  /* ---------- pointer events ---------- */

  function beginPinch() {
    if (drag && drag.mode === 'paint') Model.rollback();
    drag = null; state.line = null; state.hover = null; state.dot = null;
    var p = Array.from(touches.values());
    pinch = {
      dist: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1,
      mx: (p[0].x + p[1].x) / 2, my: (p[0].y + p[1].y) / 2,
      scale: state.view.scale, ox: state.view.ox, oy: state.view.oy
    };
  }

  function movePinch() {
    var p = Array.from(touches.values());
    if (p.length < 2) return;
    var dist = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1;
    var mx = (p[0].x + p[1].x) / 2, my = (p[0].y + p[1].y) / 2;
    var scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, pinch.scale * dist / pinch.dist)), f = scale / pinch.scale;
    state.view.scale = scale;
    state.view.ox = mx - (pinch.mx - pinch.ox) * f;
    state.view.oy = my - (pinch.my - pinch.oy) * f;
    state.fitted = false;
    busy();
    app.viewChanged();
  }

  function onDown(e) {
    if (!Model.project.w) return;
    var pt = local(e);
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* synthetic events */ }
    if (e.pointerType === 'touch') {
      touches.set(e.pointerId, pt);
      if (touches.size === 2) { beginPinch(); return; }
      if (touches.size > 2) return;
    }
    if (e.button === 2) { pick(pt); return; }
    var tool = e.button === 1 || spaceHeld ? 'pan' : state.tool;
    if (e.button !== 0 && e.button !== 1) return;
    e.preventDefault();

    if (tool === 'pan') {
      drag = { mode: 'pan', x: pt.x, y: pt.y, ox: state.view.ox, oy: state.view.oy, moved: false, click: tool === state.tool && e.button === 0 };
    } else if (tool === 'pick') {
      pick(pt);
    } else if (tool !== 'frog' && needsColor()) {
      return;
    } else if (tool === 'fill') {
      var n = Model.transact('Fill', function () { return Model.fill(Math.floor(pt.fx), Math.floor(pt.fy), state.activeColor); });
      if (n) app.toast('Filled ' + n.toLocaleString() + ' stitch' + (n === 1 ? '' : 'es') + '.');
    } else if (tool === 'backstitch') {
      var from = snapPoint(pt, e);
      drag = { mode: 'line', from: from, to: from };
    } else {
      Model.checkpoint(LABEL[tool]);
      drag = { mode: 'paint', tool: tool, lastKey: '', lastPt: null };
      strokeTo(pt);
    }
    setCursor();
    app.redraw();
  }

  function onMove(e) {
    var pt = local(e);
    if (e.pointerType === 'touch' && touches.has(e.pointerId)) {
      touches.set(e.pointerId, pt);
      if (pinch) { movePinch(); return; }
    }
    if (!drag) { updateHover(pt, e); app.redraw(); return; }
    if (drag.mode === 'pan') {
      if (Math.abs(pt.x - drag.x) + Math.abs(pt.y - drag.y) > 3) drag.moved = true;
      if (drag.moved) {
        state.view.ox = drag.ox + pt.x - drag.x; state.view.oy = drag.oy + pt.y - drag.y; state.fitted = false;
        busy();
        app.viewChanged();
      }
      return;
    }
    if (drag.mode === 'paint') {
      strokeTo(pt);
      updateHover(pt, e);
    } else if (drag.mode === 'line') {
      drag.to = snapPoint(pt, e);
      var entry = Model.project.palette[state.activeColor];
      state.line = { x1: drag.from.x, y1: drag.from.y, x2: drag.to.x, y2: drag.to.y, color: entry ? entry.hex : '#000' };
      state.dot = drag.to;
    }
    app.redraw();
  }

  function onUp(e) {
    var wasTouch = touches.delete(e.pointerId);
    if (pinch) { if (touches.size < 2) pinch = null; return; }
    if (!drag) return;
    var d = drag;
    drag = null;
    if (d.mode === 'pan') {
      if (!d.moved && d.click) {
        var pt = local(e), c = Model.colorAt(Math.floor(pt.fx), Math.floor(pt.fy));
        app.toggleHighlight(c);
      }
    } else if (d.mode === 'paint') {
      Model.commit();
    } else if (d.mode === 'line') {
      state.line = null;
      if (d.from.x !== d.to.x || d.from.y !== d.to.y) {
        Model.transact('Backstitch', function () { Model.addBack(d.from.x, d.from.y, d.to.x, d.to.y, state.activeColor); });
      }
    }
    if (wasTouch) { state.hover = null; state.dot = null; }
    setCursor();
    app.redraw();
  }

  function onCancel(e) {
    touches.delete(e.pointerId);
    if (touches.size < 2) pinch = null;
    if (drag && drag.mode === 'paint') Model.rollback();
    drag = null; state.line = null;
    setCursor();
    app.redraw();
  }

  function onWheel(e) {
    if (!Model.project.w) return;
    e.preventDefault();
    var pt = local(e);
    var k = e.ctrlKey ? 0.01 : e.deltaMode === 1 ? 0.05 : 0.0016;
    zoomAt(Math.exp(-e.deltaY * k), pt.x, pt.y);
  }

  function isTyping(e) {
    var t = e.target;
    return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
  }

  function init(canvasEl, appApi) {
    canvas = canvasEl; app = appApi; state = appApi.state;
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onCancel);
    canvas.addEventListener('pointerleave', function () {
      if (drag) return;
      state.hover = null; state.dot = null;
      app.status(null);
      app.redraw();
    });
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    window.addEventListener('keydown', function (e) {
      if (e.code !== 'Space' || isTyping(e) || e.target.tagName === 'BUTTON') return;
      e.preventDefault();
      if (!spaceHeld) { spaceHeld = true; state.hover = null; state.dot = null; setCursor(); app.redraw(); }
    });
    window.addEventListener('keyup', function (e) {
      if (e.code === 'Space' && spaceHeld) { spaceHeld = false; setCursor(); }
    });
    window.addEventListener('blur', function () { spaceHeld = false; setCursor(); });
    setCursor();
  }

  XS.Tools = { init: init, zoomAt: zoomAt, zoomBy: zoomBy, fit: fit, panBy: panBy, setCursor: setCursor, isTyping: isTyping };
})(typeof self !== 'undefined' ? self : globalThis);
