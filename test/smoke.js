'use strict';
/* Smoke test for the DOM-free logic modules:  npm test */
const assert = require('assert');
const path = require('path');
const fs = require('fs');

const js = (name) => path.join(__dirname, '..', 'src', 'js', name);
['color.js', 'dmc-data-1.js', 'dmc-data-2.js', 'dmc.js', 'calc.js', 'quantize.js', 'model.js'].forEach((f) => require(js(f)));
const XS = globalThis.XS;
const { DMC, Calc, Quantize, Model, Symbols } = XS;

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log('  ok  ' + name);
}

function makeImage(w, h, fn) {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = fn(x, y), o = (y * w + x) * 4;
    rgba[o] = c[0]; rgba[o + 1] = c[1]; rgba[o + 2] = c[2]; rgba[o + 3] = c.length > 3 ? c[3] : 255;
  }
  return rgba;
}

test('DMC table is complete and consistent', () => {
  assert.ok(DMC.count >= 480, 'expected ~489 shades, got ' + DMC.count);
  assert.strictEqual(new Set(DMC.list.map((d) => d.code)).size, DMC.count);
  DMC.list.forEach((d) => { assert.match(d.hex, /^#[0-9A-F]{6}$/, d.code); assert.ok(d.name.length > 1, d.code); });
  assert.strictEqual(DMC.get('310').name, 'Black');
  assert.strictEqual(DMC.get('blanc').code, 'Blanc');
  assert.strictEqual(DMC.nearestToRgb(0, 0, 0).code, '310');
  assert.strictEqual(DMC.nearestToRgb(255, 255, 255).code, 'B5200');
  assert.ok(Symbols.list.length >= 150 && new Set(Symbols.list).size === Symbols.list.length, 'symbols must be unique');
});

test('quantizer returns exactly the requested number of distinct DMC colors', () => {
  const w = 80, h = 60;
  const img = makeImage(w, h, (x, y) => [Math.round(255 * x / w), Math.round(255 * y / h), Math.round(127 + 127 * Math.sin(x / 7))]);
  [2, 5, 12, 30, 64].forEach((k) => {
    const out = Quantize.buildPattern(img, w, h, { colors: k });
    assert.strictEqual(out.palette.length, k, 'asked for ' + k);
    assert.strictEqual(new Set(out.palette.map((p) => p.code)).size, k);
    assert.strictEqual(new Set(out.palette.map((p) => p.symbol)).size, k);
    for (let i = 0; i < out.cells.length; i++) assert.ok(out.cells[i] >= 1 && out.cells[i] <= k);
  });
});

test('quantizer handles flat art, transparency, dithering and background removal', () => {
  const checker = makeImage(20, 20, (x, y) => ((x >> 2) + (y >> 2)) % 2 ? [0, 0, 0] : [255, 255, 255]);
  const two = Quantize.buildPattern(checker, 20, 20, { colors: 10 });
  assert.deepStrictEqual(two.palette.map((p) => p.code).sort(), ['310', 'B5200']);

  const holes = makeImage(10, 10, (x) => (x < 5 ? [200, 30, 30, 0] : [200, 30, 30, 255]));
  const cut = Quantize.buildPattern(holes, 10, 10, { colors: 4 });
  assert.strictEqual(cut.cells[0], 0);
  assert.ok(cut.cells[9] > 0);

  const grad = makeImage(64, 16, (x) => [x * 4, x * 4, x * 4]);
  const plain = Quantize.buildPattern(grad, 64, 16, { colors: 4 });
  const dith = Quantize.buildPattern(grad, 64, 16, { colors: 4, dither: 1 });
  const changes = (c) => { let n = 0; for (let i = 1; i < 64; i++) if (c[i] !== c[i - 1]) n++; return n; };
  assert.ok(changes(dith.cells) > changes(plain.cells), 'dithering should mix colors along a gradient');

  const dot = makeImage(30, 30, (x, y) => (Math.hypot(x - 15, y - 15) < 8 ? [220, 20, 60] : [250, 250, 250]));
  const noBg = Quantize.buildPattern(dot, 30, 30, { colors: 3, removeBackground: true });
  assert.strictEqual(noBg.cells[0], 0);
  assert.ok(noBg.cells[15 * 30 + 15] > 0);
  assert.ok(noBg.removed > 500);
});

test('fabric maths: size, strand guidance, floss', () => {
  const aida = Object.assign(Calc.defaults(), { type: 'aida', count: 14, over: 1, strands: 2 });
  const even = Object.assign(Calc.defaults(), { type: 'evenweave', count: 28, over: 2, strands: 2 });
  assert.strictEqual(Calc.finishedSize(140, 70, aida).inW, 10);
  assert.strictEqual(Calc.finishedSize(140, 70, even).inH, 5);
  assert.ok(Math.abs(Calc.finishedSize(140, 70, aida).cmW - 25.4) < 1e-9);
  assert.strictEqual(Calc.finishedSize(140, 70, aida).cutInW, 16);
  assert.strictEqual(Calc.advice(aida).level, 'ok');
  assert.strictEqual(Calc.advice(aida).rec, 2);
  assert.strictEqual(Calc.advice(even).rec, 2);
  assert.strictEqual(Calc.advice(Object.assign({}, aida, { strands: 1 })).level, 'thin');
  assert.strictEqual(Calc.advice(Object.assign({}, aida, { count: 18, strands: 4 })).level, 'thick');
  assert.strictEqual(Calc.advice(Object.assign({}, aida, { count: 11, strands: 3 })).level, 'ok');
  const use = Calc.flossUsage({ full: 2000, half: 0, quarter: 0, three: 0, back: 0 }, aida);
  assert.ok(use.skeins > 0.8 && use.skeins < 1.2, 'about one skein per 2000 stitches on 14ct, got ' + use.skeins);
  assert.strictEqual(Calc.flossUsage({ full: 0, half: 0, quarter: 0, three: 0, back: 0 }, aida).buy, 0);
});

test('model: stitches, fractional rules, undo/redo', () => {
  Model.reset(10, 10);
  const black = Model.addColor(DMC.get('310')), red = Model.addColor(DMC.get('321'));
  assert.strictEqual(Model.addColor(DMC.get('310')), black, 'adding the same shade twice reuses it');

  Model.transact('paint', () => { Model.setFull(2, 2, black); Model.setFull(3, 2, black); });
  assert.strictEqual(Model.fullAt(2, 2), black);
  assert.ok(Model.canUndo() && !Model.canRedo());

  // a quarter of another color splits the full cross into 3/4 + 1/4
  Model.transact('quarter', () => Model.addPart(2, 2, { t: 'q', o: 'br', c: red }));
  assert.strictEqual(Model.fullAt(2, 2), -1);
  assert.deepStrictEqual(Model.partsAt(2, 2), [{ t: 't', o: 'tl', c: black }, { t: 'q', o: 'br', c: red }]);
  // a "/" half stitch trims the black three-quarter down to the corner it leaves free
  Model.transact('half', () => Model.addPart(2, 2, { t: 'h', o: '/', c: red }));
  assert.deepStrictEqual(Model.partsAt(2, 2), [{ t: 'q', o: 'tl', c: black }, { t: 'q', o: 'br', c: red }, { t: 'h', o: '/', c: red }]);

  let s = Model.stats();
  assert.deepStrictEqual([s.per[black].full, s.per[black].quarter, s.per[red].quarter, s.per[red].half], [1, 1, 1, 1]);

  // a second quarter next to a 3/4 leaves the rest of the square stitched, as two quarters
  Model.setFull(6, 6, black);
  Model.addPart(6, 6, { t: 'q', o: 'tl', c: red });
  Model.addPart(6, 6, { t: 'q', o: 'tr', c: red });
  assert.deepStrictEqual(Model.partsAt(6, 6), [{ t: 'q', o: 'br', c: black }, { t: 'q', o: 'bl', c: black }, { t: 'q', o: 'tl', c: red }, { t: 'q', o: 'tr', c: red }]);
  // trimming a 3/4 by its own corner leaves its diagonal leg: a half stitch
  Model.setFull(7, 7, black);
  Model.addPart(7, 7, { t: 'q', o: 'br', c: red });
  Model.addPart(7, 7, { t: 'q', o: 'tl', c: red });
  assert.deepStrictEqual(Model.partsAt(7, 7), [{ t: 'h', o: '/', c: black }, { t: 'q', o: 'br', c: red }, { t: 'q', o: 'tl', c: red }]);
  Model.clearCell(6, 6); Model.clearCell(7, 7);

  assert.strictEqual(Model.undo(), 'half');
  assert.strictEqual(Model.undo(), 'quarter');
  assert.strictEqual(Model.fullAt(2, 2), black);
  assert.strictEqual(Model.partsAt(2, 2), null);
  assert.strictEqual(Model.redo(), 'quarter');
  assert.strictEqual(Model.partsAt(2, 2).length, 2);

  // an empty transaction leaves no history entry
  const before = Model.undoLabel();
  Model.transact('nothing', () => Model.setFull(3, 2, black));
  assert.strictEqual(Model.undoLabel(), before);

  // rollback restores mid-stroke changes
  Model.checkpoint('stroke'); Model.setFull(9, 9, red); Model.rollback();
  assert.strictEqual(Model.fullAt(9, 9), -1);
});

test('model: backstitch, fill, confetti, palette edits, save/load', () => {
  Model.reset(12, 12);
  const a = Model.addColor(DMC.get('310')), b = Model.addColor(DMC.get('321')), c = Model.addColor(DMC.get('699'));
  Model.transact('fill', () => Model.fill(0, 0, a));
  assert.strictEqual(Model.stats().per[a].full, 144);

  Model.transact('specks', () => { Model.setFull(5, 5, b); Model.setFull(8, 8, c); Model.setFull(9, 9, c); });
  assert.strictEqual(Model.findConfetti(1).count, 1);
  assert.strictEqual(Model.findConfetti(2).count, 3);
  assert.strictEqual(Model.transact('clean', () => Model.cleanConfetti(1)), 1);
  assert.strictEqual(Model.fullAt(5, 5), a);
  assert.strictEqual(Model.fullAt(8, 8), c);

  Model.transact('line', () => { Model.addBack(0, 0, 4, 0, b); Model.addBack(4, 0, 0, 0, b); Model.addBack(1.5, 2, 3, 6, c); });
  assert.strictEqual(Model.project.back.length, 2, 'duplicate line ignored');
  assert.strictEqual(Model.stats().per[b].back, 4);
  Model.transact('frog', () => Model.eraseBackNear(2, 0.1, 0.3));
  assert.strictEqual(Model.project.back.length, 1);

  Model.transact('quarter', () => Model.addPart(0, 0, { t: 'q', o: 'tl', c: c }));
  const saved = JSON.parse(JSON.stringify(Model.toJSON()));
  const codesBefore = Model.project.palette.map((p) => p.code);

  // swapping a shade for one already in the palette merges the two
  const at = Model.transact('swap', () => Model.replaceColor(c, DMC.get('310')));
  assert.strictEqual(at, a);
  assert.strictEqual(Model.project.palette.length, 2);
  assert.strictEqual(Model.fullAt(8, 8), a);
  assert.strictEqual(Model.project.back[0].c, a);
  Model.transact('remove', () => Model.removeColor(Model.findCode('321')));
  assert.deepStrictEqual(Model.project.palette.map((p) => p.code), ['310']);

  Model.fromJSON(saved);
  assert.deepStrictEqual(Model.project.palette.map((p) => p.code), codesBefore);
  assert.strictEqual(Model.fullAt(8, 8), c);
  assert.deepStrictEqual(Model.partsAt(0, 0), [{ t: 't', o: 'br', c: a }, { t: 'q', o: 'tl', c: c }]);
  assert.strictEqual(Model.project.back.length, 1);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(Model.toJSON())).rows, saved.rows);
  assert.throws(() => Model.fromJSON({ app: 'other' }), /not an XStitch/);
});

test('single-file bundle has no external references', () => {
  if (!fs.existsSync(path.join(__dirname, '..', 'src', 'index.html'))) return console.log('      (skipped: src/index.html not present yet)');
  const { buildStandalone } = require('../scripts/build-html');
  const html = buildStandalone();
  assert.ok(!/<script[^>]+\ssrc=/i.test(html.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, (m) => m.slice(0, m.indexOf('>') + 1))), 'no script src left');
  assert.ok(!/<link[^>]+rel=["']stylesheet/i.test(html.split('<script')[0]), 'no stylesheet links left');
  assert.ok(html.includes('xstitch-standalone'));
});

console.log('\n' + passed + ' checks passed.');
