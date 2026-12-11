# XStitch

Turn any image into a counted cross-stitch pattern, mapped to DMC stranded cotton.
Everything runs in the browser: your image never leaves the computer.

**Try it: <https://artofscripting.github.io/xstitch/>**

## Run it locally

There are no dependencies to install.

```bash
npm start            # http://127.0.0.1:3000 (tries the next port if 3000 is busy)
npm run build:html   # bundles the whole app into dist/xstitch.html
npm test             # smoke test of the pattern logic and the bundler
```

`dist/xstitch.html` is one self-contained file. Double-click it, e-mail it, put it on a USB stick: it works offline in any modern browser.
The same file can be produced from inside the app with **Export → Standalone app (HTML)**, optionally with your current pattern baked in.

Requires Node 18 or newer.

To choose the address, pass flags (they work the same in PowerShell, cmd and bash):

```bash
node server.js --port 8080                  # another port, this computer only
node server.js --host 0.0.0.0 --port 3300   # reachable from other devices on your network
```

With `--host 0.0.0.0` the server prints the network addresses to open from a phone or tablet. Anyone on that network can load the app; patterns and images still stay in each visitor's own browser. The `HOST` and `PORT` environment variables are honoured as well.

## Hosting

The live site is the single-file build, published with GitHub Pages. Every push to `main` runs [.github/workflows/pages.yml](.github/workflows/pages.yml): it runs the tests, bundles the app and deploys the bundle as the site's `index.html`. A failing test stops the deploy.

To host your own copy, fork the repository and set **Settings → Pages → Source** to **GitHub Actions**. Or upload `dist/xstitch.html` to any static host: that one file is the whole app.

## What it does

**Image to pattern**
- PNG, JPG or WebP by file picker, drag and drop, or paste. Transparent areas become bare fabric.
- Width and height in stitches (5 to 500) with an aspect-ratio lock and size presets.
- Choose the exact number of thread colors (2 to 120). Colors are clustered in OKLab space and each one is matched to its own DMC shade, so you get the number you asked for.
- Optional dithering, brightness / contrast / saturation, and "leave the background unstitched".

**Fabric and floss ("X over Y")**
- Aida, evenweave or linen; counts 11 to 40; strands of floss (X) and fabric threads or blocks stitched over (Y).
- Finished size and fabric to cut, in inches and centimetres. 28-count over 2 is treated as 14 stitches per inch.
- Guidance on whether your strand count suits the fabric, plus a needle size.
- Skein and metre estimates for every thread, counting half, quarter and three-quarter stitches and backstitch.

**Chart**
- Zoom with the wheel or pinch, pan by dragging (Move tool, middle button, or hold Space). Bold lines every 10 stitches, numbered rulers, centre arrows.
- Toggle colors, symbols, DMC codes, grid, backstitch, and a "Stitched" preview of the finished piece.
- Click a thread, or a stitch with the Move tool, to highlight that color across the chart.

**Editing**
- Full cross, half stitch (either leg), quarter and three-quarter stitches (click near the corner), backstitch lines (drag between grid corners, Shift for half squares), fill, and a color picker (right-click).
- Frog tool to unpick stitches, and undo / redo for everything, including regenerating the pattern.
- Add, swap or remove DMC threads. Swapping lists the closest shades first.

**Confetti check**
- Flags lone stitches (same-color groups of 1 to 10) and can merge them into the surrounding color. Threads left with no stitches are dropped.

**Notes and ORT jar**
- Project notes, a tips panel (counted vs. stamped, railroading, fractional stitches, frogging) and a jar for logging your thread snippings.
- The project autosaves in the browser.

**Export**
- Print / save as PDF: summary page, thread key, and chart pages split on the 10-stitch lines.
- PNG and SVG charts, CSV thread shopping list, JSON project file (reopen with **Open project**).

## Keyboard

| Key | Action |
| --- | --- |
| V B H Q T L G I E | Move, full, half, quarter, three-quarter, backstitch, fill, pick, frog |
| Ctrl+Z / Ctrl+Y | Undo / redo |
| + / − / 0 | Zoom in / out / fit |
| Arrows, Space+drag | Pan |
| Esc | Clear the highlight |
| Ctrl+S | Save the project file |

## Project layout

```
server.js               zero-dependency static server; also serves /standalone.html
scripts/build-html.js   inlines every script and stylesheet into one HTML file
src/index.html          page markup
src/css/styles.css      styles, including the print layout
src/js/
  color.js              sRGB to OKLab, chart symbols
  dmc-data-1.js, -2.js  DMC shade table (489 shades)
  dmc.js                nearest-shade lookup
  quantize.js           image to N DMC colors (k-means, dithering, background removal)
  calc.js               finished size, strand guidance, floss estimates
  model.js              stitches, palette, undo history, confetti, save / load
  render.js             canvas chart renderer (screen, PNG, print)
  tools.js              pointer, wheel and touch handling
  exporter.js           PNG, SVG, CSV, JSON, print, standalone HTML
  panels.js             thread list, DMC picker, fabric panel, notes, ORT jar
  app.js                state and wiring
test/smoke.js           tests for the DOM-free modules
.github/workflows/
  pages.yml             tests, bundles and deploys the site to GitHub Pages
```

The scripts are plain browser scripts sharing one `XS` namespace (no modules), which is what lets the bundler inline them and the result run from `file://`.

## Accuracy

- DMC colors are the commonly published screen approximations. Real floss varies with dye lot and monitor, so check shades against a thread card before buying.
- Floss estimates assume 8 m skeins and a waste allowance you can change (35% by default). Treat them as a guide and round up for large single-color areas.
