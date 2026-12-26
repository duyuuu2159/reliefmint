> **Development has moved.** [Open the maintained project](https://github.com/duyuuu2159/duyu-offline/tree/main/apps/reliefmint). This repository preserves the original versions and history.

# ReliefMint

[简体中文](README.zh-CN.md) · MIT · Offline · No runtime dependencies

Make a low-relief plaque from a photograph or drawing and export a **closed, flat-backed STL or OBJ**. Rotate the actual mesh in a browser, inspect a height map, then generate the same model from a saved project on the command line. The CPU renderer does not need a graphics API or server.

![A chalk whale in front of the moon, made from the included Moonfall study](docs/desktop-en.png)

**Language links.** Open `reliefmint.html?lang=zh-CN` or append `?lang=en` to the editor URL to choose the initial UI language. Without a recognised value the usual default applies. The language switch stays available.

## Try it

1. Extract the repository and open [index.html](index.html). Switch between Moonfall, Highland and Interference or drop in a local PNG, JPEG, WebP, PGM or ReliefMint JSON file.
2. Set width in millimetres. Height follows the image aspect ratio. Base is the flat foundation; depth is the extra height available to bright tones. Use Invert to raise dark tones instead. A gamma below 1 lifts midtones. Blur is in grid steps. Turn off the raised rim for edge-to-edge artwork.
3. Drag or focus the canvas and use the arrow keys. Press `+`, `−` or `0` to change or reset the view. Try the four preview finishes. Neither camera nor finish changes the geometry. Undo with Ctrl/⌘ + Z; hold Shift to redo.
4. Export STL directly, or use the adjacent arrow for OBJ, 8-bit height PNG, transparent preview or project. **Save a project before closing.** Nothing is uploaded or automatically persisted.

The [mobile interface](docs/mobile-zh.png) also supports touch rotation. The preview's lighting and shadows are illustrative, not a simulation of a particular filament or fabrication process.

## CLI and library

Node.js 20+; no installation required. Output files are created exclusively. Use a fresh path on each invocation. The command prints a JSON summary on success and returns status 2 on error.

```sh
node tools/convert.cjs examples/ridges.pgm ridges.stl --quality draft
node tools/convert.cjs examples/ridges.pgm source.json --width 80 --no-rim --invert
node tools/convert.cjs source.json raised.obj --depth 3.5 --blur 1
node tools/convert.cjs panel.reliefmint.json plate.stl
node tools/inline.cjs portable.html
```

The fourth command expects a project exported by the browser. PGM inputs may be ASCII P2 or binary P5, one image with maximum value 1–65,535; 16-bit P5 samples are big-endian. Read PGM and JSON in the CLI; convert other image types in the browser. Run `node tools/convert.cjs --help` for ranges. The executable in a local npm install is called `reliefmint`.

```js
const R = require('./src/mesh.js');
const image = {width: 2, height: 2, data: Uint8Array.of(255, 0, 255, 0)};
const model = R.mesh(image, {width: 72, base: 2, depth: 4, rim: false, blur: 0});
console.log(model.volume.toFixed(2));  // 20736.00 mm³
const binary = R.stl(model);
```

## What is represented

- A rectangular height field, **not** automatic 3D reconstruction. The browser composites transparency over white, scales the longest edge down to 768 pixels and uses a weighted RGB intensity. Width: 20–240 mm. Aspect ratio: 1:4 to 4:1, both axes at least 2 pixels. Bitmap imports: up to 16 MiB and 32 megapixels; PGM: up to 4 MiB and 768 pixels per side. Use trusted inputs within your device's memory budget.
- The source is sampled on a regular grid with up to 4×4 sub-samples per vertex. After optional inversion, gamma and a separable Gaussian, the rim modifies the boundary band. Height = base + depth × normalized intensity. The 2D PNG encodes this processed intensity, not a lossless original. Draft / Standard / Fine use 96 / 192 / 336 segments on the longer side.
- Two triangles per cell form the top. The perimeter has shared vertices with the walls, and the underside fans into one centre. Normals face out. The top uses +Z, the upper image edge is +Y and the back is at Z=0. A 90 × 60 mm standard plate has **51,072 triangles**. The displayed peak depends on actual samples. Volume is the integral of the triangulated top, not an estimate of material use.
- STL and OBJ lack intrinsic units. **Import in millimetres**; check the bed, thickness, detail, layer settings and actual size in a slicer. Try a small test print. No physical fabrication test is implied.
- The JSON project stores the reduced grayscale source and all mesh settings, not your original filename, color data, camera or undo history. Its image is still recognizable. Inspect before sharing.

## Development and verification

`npm test` runs geometry, format, CLI, serialization, numerical, malformed input and non-overwrite tests. `npm run portable` creates dist/reliefmint.html. Use Python 3.10+ for an independent check without third-party modules:

```sh
python tests/inspect.py ridges.stl
```

The optional browser suite requires `playwright-core` available to Node and `BROWSER_EXE` pointing to Chromium or Edge. Run `npm run test:browser`, then `python tests/inspect.py .qa/browser/panel.stl .qa/browser/panel.obj`. Override the input HTML with `STUDIO_PATH` and the output folder with `QA_OUT`. Tests compare browser and CLI bytes, all edge incidences and windings, connectedness, Euler characteristic, normals and signed volume. Viewports and touch are simulated.

Please include a small reproducible fixture and demonstrate volume and edge consistency when changing the triangulator. All code and the three procedural studies are under [MIT](LICENSE).
