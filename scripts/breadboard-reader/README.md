# Training the breadboard reader

`src/breadboard/vision/reader-model.json` is a small network (94 KB, 7 answers per hole: empty, jumper, flat wire,
resistor, LED, button, other). It was trained only on made-up pictures from these scripts, never on real photos, so
real photos can be used to test it.

Needs: Node 22 with this repository's packages, Playwright with Chromium, ffmpeg, and Python with `numpy` and `jax`.

```bash
cd scripts/breadboard-reader
node render.mjs pictures 1000 800 4 random 3      # 800 boards, 4 views each (about 30 minutes on 4 cores)
for p in 0 1 2 3; do node sheets.mjs pictures sheets $p 4 & done; wait   # flatten them with the app's own code
python train.py sheets reader 1000 "" 3000        # 50 minutes; the last part is kept for checking
cp reader.json ../../src/breadboard/vision/reader-model.json
python fixture.py reader.json sheets/p0.strip ../../tests/fixtures/breadboard-reader.json
```

`scene.js` draws the boards (sizes, plastics, wires, lamps, clutter, light), `degrade.mjs` adds what a camera adds
(lens bend, sharpening, noise). The network runs in plain JavaScript: `src/breadboard/vision/reader.js`.

## The printed row numbers

`src/breadboard/vision/print-model.json` (98 KB) reads the small numbers along the edges of the board: is there an
upright number at this place, and which one. A single number is often too small to read; the page adds up what it sees
along both edges and only trusts an answer that is far ahead of the next one (`src/breadboard/vision/print.js`).
It was trained on drawn pieces too. Needs `numpy`, `jax`, `opencv-python-headless`, `pillow` and a few system fonts.

```bash
cd scripts/breadboard-reader/numbers
for s in 1 2 3; do python make.py pieces$s.npz 50000 $s & done; wait
python train.py "pieces*.npz" numbers 420                     # 7 minutes on 4 cores
cp numbers.json ../../../src/breadboard/vision/print-model.json
python fixture.py numbers.json numbers-check.npz ../../../tests/fixtures/breadboard-print.json
```

## Next

What would help most: 60 labelled photos of beginners' own boards, as a test set first.
