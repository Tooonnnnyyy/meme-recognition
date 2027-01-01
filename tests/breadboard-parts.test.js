import test from 'node:test'
import assert from 'node:assert/strict'
import { makeLens } from '../src/breadboard/photo/lens.js'
import { cutOut } from '../src/breadboard/photo/parts.js'
import { BoardTracker } from '../src/breadboard/vision/tracker.js'
import { drawBoard, view } from './helpers/draw-board.js'

function scene(set, covered) {
  const frame = drawBoard({ ...set, H: view(set), covered }), t = new BoardTracker(); let seen; for (let k = 0; k < 3; k++) seen = t.update(frame)
  const lens = makeLens({ ...seen, width: frame.width, height: frame.height }), data = cutOut(frame, lens, seen)
  return { frame, lens, alpha: (u, v) => { const [x, y] = lens.at(u, v); return data[(Math.round(y) * frame.width + Math.round(x)) * 4 + 3] / 255 } }
}

test('what lies on the board is cut out of the photo, holes and plastic are not', () => {
  const part = (u, v) => (Math.abs(v - 8) < 0.5 && u > 4 && u < 12) || Math.hypot(u - 20, v - 3) < 1.4
  for (const set of [{ pitch: 24 }, { pitch: 22, tilt: 0.4, angle: 0.2 }]) {
    const { alpha } = scene(set, part)
    for (const [u, v] of [[6, 8], [10.5, 8], [20, 3], [20.8, 3.5]]) assert.ok(alpha(u, v) > 0.8, `part at ${u},${v}: ${alpha(u, v).toFixed(2)}`)
    for (const [u, v] of [[15, 8], [25, 3], [15.5, 8.5], [3, 10], [12, 5.5], [8, 0], [27.5, 10.5], [5.5, -2.8]]) assert.ok(alpha(u, v) < 0.25, `board at ${u},${v}: ${alpha(u, v).toFixed(2)}`)
  }
})

test('beside the board the photo steps back into the dark', () => {
  const { frame, lens } = scene({ pitch: 20 }, () => false), seen = new BoardTracker().update(frame), data = cutOut(frame, lens, seen), q = (4 * frame.width + 4) * 4
  assert.ok(data[q + 3] > 110 && data[q + 3] < 145, `${data[q + 3]}`); assert.equal(data[q], frame.data[q])
})

test('what reaches over the edge of the board fades out there instead of being cut off', () => {
  const { alpha } = scene({ pitch: 16 }, (u, v) => Math.abs(u - 15) < 1 && v > 5), edge = 11 + 4.8, bare = alpha(24, edge + 0.7)
  assert.ok(alpha(15, edge - 0.4) > 0.9); assert.ok(alpha(15, edge + 0.7) > 0.85, `just outside ${alpha(15, edge + 0.7).toFixed(2)}`); assert.ok(Math.abs(alpha(15, edge + 5) - bare) < 0.03, 'further out like the table'); assert.ok(Math.abs(bare - 0.5) < 0.05, `table ${bare.toFixed(2)}`)
})

test('something that covers a long stretch of the board is still a part, all the way through', () => {
  const { alpha } = scene({ pitch: 24, tilt: 0.3 }, (u, v) => Math.abs(v - 9) < 1.6 && u > 3 && u < 24)
  for (const [u, v] of [[8, 9], [12.5, 9.5], [14, 8], [18, 10], [21, 9.3]]) assert.ok(alpha(u, v) > 0.8, `cover at ${u},${v}: ${alpha(u, v).toFixed(2)}`)
  for (const [u, v] of [[27.5, 9], [12, 3], [20, 1.5], [1.5, 9.5]]) assert.ok(alpha(u, v) < 0.25, `board at ${u},${v}: ${alpha(u, v).toFixed(2)}`)
})

test('specks such as printed numbers are left out, a thin leg is not', () => {
  const { alpha } = scene({ pitch: 24 }, (u, v) => (Math.abs(u - 10) < 0.22 && Math.abs(v + 1) < 0.25) || (Math.abs(u - 20) < 0.13 && v > 6.9 && v < 11))
  assert.ok(alpha(10, -1) < 0.25, `speck ${alpha(10, -1).toFixed(2)}`); assert.ok(alpha(20, 8.5) > 0.6, `leg ${alpha(20, 8.5).toFixed(2)}`)
})
