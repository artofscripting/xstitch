'use strict';
/*
 * Bundles src/index.html + every local stylesheet and script it references
 * into ONE self-contained .html file that runs offline from file://.
 *
 *   npm run build:html            -> dist/xstitch.html
 *   node scripts/build-html.js out/my-name.html
 *
 * The dev server reuses buildStandalone() for GET /standalone.html, which is
 * what the in-app "Standalone HTML app" export downloads.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'src');

const isRemote = (ref) => /^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(ref) || /^data:/i.test(ref);

function readLocal(ref) {
  const clean = ref.split(/[?#]/)[0].replace(/^\.?\//, '');
  const file = path.normalize(path.join(SRC, clean));
  if (!file.startsWith(SRC + path.sep)) throw new Error('Refusing to inline a file outside src/: ' + ref);
  return fs.readFileSync(file, 'utf8');
}

function attr(tag, name) {
  const m = new RegExp('\\s' + name + '\\s*=\\s*("([^"]*)"|\'([^\']*)\')', 'i').exec(tag);
  return m ? (m[2] !== undefined ? m[2] : m[3]) : null;
}

function buildStandalone() {
  let html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
  const inlined = [];
  const blocks = [];
  // Inlined code is parked behind placeholders so later passes never mistake
  // markup-looking strings inside the JS/CSS for real tags.
  const park = (text) => '\u0000XS' + (blocks.push(text) - 1) + '\u0000';

  // <link rel="stylesheet" href="css/x.css">  ->  <style>…</style>
  html = html.replace(/<link\b[^>]*>/gi, (tag) => {
    const rel = attr(tag, 'rel');
    const href = attr(tag, 'href');
    if (!rel || rel.toLowerCase() !== 'stylesheet' || !href || isRemote(href)) return tag;
    const css = readLocal(href).replace(/<\/style/gi, '<\\/style');
    inlined.push(href);
    return '<style data-xs="' + href + '">\n' + park(css) + '\n</style>';
  });

  // <script src="js/x.js"></script>  ->  <script>…</script>
  html = html.replace(/<script\b([^>]*)>\s*<\/script>/gi, (tag, attrs) => {
    const src = attr('<script ' + attrs + '>', 'src');
    if (!src || isRemote(src)) return tag;
    const js = readLocal(src).replace(/<\/script/gi, '<\\/script');
    inlined.push(src);
    return '<script data-xs="' + src + '">\n' + park(js) + '\n</script>';
  });

  // Marker so the app knows it is running as the single-file build.
  html = html.replace(/<head(\s[^>]*)?>/i, (m) => m + '\n<meta name="xstitch-standalone" content="1">');

  // Anything still pointing at a local file would break offline: fail loudly.
  const leftovers = [];
  html.replace(/<(?:script|link|img)\b[^>]*>/gi, (tag) => {
    const ref = attr(tag, 'src') || (/^<link/i.test(tag) ? attr(tag, 'href') : null);
    if (ref && !isRemote(ref) && !ref.startsWith('#')) leftovers.push(ref);
    return tag;
  });
  if (leftovers.length) throw new Error('Unbundled relative references remain: ' + leftovers.join(', '));

  html = html.replace(/\u0000XS(\d+)\u0000/g, (m, i) => blocks[Number(i)]);
  buildStandalone.lastInlined = inlined;
  return html;
}

module.exports = { buildStandalone };

if (require.main === module) {
  const out = path.resolve(ROOT, process.argv[2] || path.join('dist', 'xstitch.html'));
  const html = buildStandalone();
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
  const kb = (Buffer.byteLength(html) / 1024).toFixed(1);
  console.log('Bundled ' + buildStandalone.lastInlined.length + ' files -> ' + path.relative(ROOT, out) + ' (' + kb + ' KB)');
  console.log('Open that file in any browser - no server or network needed.');
}
