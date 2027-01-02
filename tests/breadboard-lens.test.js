import test from 'node:test'
import assert from 'node:assert/strict'
import { makeLens, halfPlane } from '../src/breadboard/photo/lens.js'
import { warpOf, fitWarp } from '../src/breadboard/vision/warp.js'
import { BoardTracker, holeSpot } from '../src/breadboard/vision/tracker.js'
import { drawBoard, view } from './helpers/draw-board.js'

const look = set => { const t = new BoardTracker(); let s; for (let k = 0; k < 3; k++) s = t.update(drawBoard({ ...set, H: view(set) })); return s }

test('on the surface the lens agrees with the holes that were found', () => {
  const seen = look({ tilt: 0.4, angle: 0.2, pitch: 21 }), lens = makeLens({ ...seen, width: 960, height: 540 })
  for (const id of ['a1', 'j30', 'e14', 'T+3', 'B-20']) { const [x, y] = lens.hole(id), [a, b] = holeSpot(seen, id); assert.ok(Math.hypot(x - a, y - b) < 0.01, id) }
})

test('deeper things move away from the camera side, and by more the deeper they are', () => {
  const seen = look({ tilt: 0.5, pitch: 21 }), lens = makeLens({ ...seen, width: 960, height: 540 }), far = d => { const a = lens.at(3, 5), b = lens.at(3, 5, d); return Math.hypot(a[0] - b[0], a[1] - b[1]) }
  assert.ok(far(3) > far(1) * 2 && far(3) < 3 * lens.pitch(3, 5)); assert.ok(far(-2) > 1)
})

test('a lens correction can be sent as plain numbers and used again', () => {
  const H = view({ pitch: 22 }), spots = []; for (let u = 0; u < 30; u += 1) for (const v of [0, 2, 4, 7, 9, 11]) { const k = (u - 14.5) / 30; const z = H[6] * u + H[7] * v + H[8]; spots.push([u, v, (H[0] * u + H[1] * v + H[2]) / z + 9 * k ** 3 * 4, (H[3] * u + H[4] * v + H[5]) / z + 5 * k * k]) }
  const warp = fitWarp(H, 30, spots), again = warpOf(JSON.parse(JSON.stringify(warp.data)))
  for (const [u, v] of [[0, 0], [29, 11], [12.5, 4]]) assert.deepEqual(again(u, v), warp(u, v)); assert.deepEqual(warpOf(null)(3, 4), [3, 4])
})

test('the sweep line cuts the picture where the column is, and keeps the side of column 1', () => {
  const seen = look({ angle: 0.3, pitch: 20 }), lens = makeLens({ ...seen, width: 960, height: 540 }), inside = (p, [x, y]) => { let s = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) s = !s; return s }
  const poly = halfPlane(lens, 14.5, 960, 540); assert.ok(inside(poly, lens.at(3, 5))); assert.ok(inside(poly, lens.at(13, 9))); assert.ok(!inside(poly, lens.at(16, 2))); assert.ok(!inside(poly, lens.at(28, 9)))
  assert.equal(halfPlane(lens, -80, 960, 540).length, 0); assert.equal(halfPlane(lens, 90, 960, 540).length, 4)
})
