import test from 'node:test'
import assert from 'node:assert/strict'
import { tintAlong, tintOfLamp } from '../src/breadboard/photo/tint.js'

const W = 120, H = 80, rgb = h => [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16))
function picture(paint) { const data = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) data.set([...paint(x, y), 255], (y * W + x) * 4); return { data, width: W, height: H } }
const near = (a, b, d) => rgb(a).every((v, k) => Math.abs(v - b[k]) <= d)

test('a wire has the colour of its coat, not of the black plug it ends in', () => {
  const frame = picture((x, y) => (Math.abs(y - 40) > 3 ? [240, 236, 220] : x < 40 ? [20, 20, 22] : [230, 180, 20])), line = Array.from({ length: 24 }, (_, k) => [k * 4 + 2, 40])
  assert.ok(near(tintAlong(frame, line, 45), [230, 180, 20], 4)); assert.equal(tintAlong(frame, line, 400), null)
})

test('a clear lamp has the colour of its glass, also with a bright spot on it', () => {
  const frame = picture((x, y) => { const d = Math.hypot(x - 60, y - 40); return d > 18 ? [240, 236, 220] : d < 6 ? [255, 250, 248] : [40, 190, 90] })
  assert.ok(near(tintOfLamp(frame, { at: [60, 40], size: 18 }), [40, 190, 90], 6)); assert.equal(tintOfLamp(frame, { at: [-500, 40], size: 18 }), null)
})
