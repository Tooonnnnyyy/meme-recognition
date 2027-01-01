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

Next step that would help most: 60 labelled photos of beginners' own boards, as a test set first.
