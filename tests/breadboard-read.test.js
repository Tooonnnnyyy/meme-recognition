import test from 'node:test'
import assert from 'node:assert/strict'
import { busyPart, byHand, findInPhoto, nearestHole, renumber } from '../src/breadboard/photo/read.js'
import { drawBoard, view } from './helpers/draw-board.js'

// The same scene, drawn at the size that is asked for.
const shot = (set, covered) => size => { const k = size / 960, width = Math.round(960 * k), height = Math.round(540 * k); return drawBoard({ width, height, H: view({ ...set, width, height, pitch: set.pitch * k }), covered }) }

test('two looks at different sizes that agree make a sure answer', () => {
  const found = findInPhoto(shot({ pitch: 24, tilt: 0.3 }), { sizes: [1280, 960] }); assert.ok(found); assert.equal(found.sure, true); assert.equal(found.boardId, 'half')
  // Places come out in pixels of the first size.
  const [x, y] = found.lens.hole('e15'), want = view({ width: 1280, height: 720, pitch: 32, tilt: 0.3 }); const z = want[6] * 14 + want[7] * 7 + want[8]
  assert.ok(Math.hypot(x - (want[0] * 14 + want[1] * 7 + want[2]) / z, y - (want[3] * 14 + want[4] * 7 + want[5]) / z) < 6)
})

test('a picture without a board gives nothing', () => assert.equal(findInPhoto(size => ({ width: size, height: size >> 1, data: new Uint8ClampedArray(size * (size >> 1) * 4).fill(90) }), { sizes: [640, 480] }), null))

test('the nearest hole to a touch is found, and nothing far from the board', () => {
  const { lens, boardId } = findInPhoto(shot({ pitch: 24 }), { sizes: [960] }), [x, y] = lens.hole('c7')
  assert.equal(nearestHole(lens, boardId, [x + 5, y - 4])?.id, 'c7'); assert.equal(nearestHole(lens, boardId, [-400, -400]), null)
})

test('the busy part of the board is where the parts are', () => {
  const covered = (u, v) => (Math.abs(v - 8) < 0.5 && u > 12 && u < 20) || Math.hypot(u - 20, v - 3) < 1.4
  const take = shot({ pitch: 24 }, covered), found = findInPhoto(take, { sizes: [960] }), box = busyPart(found.cut(take(960)), found.lens, found.seen)
  const [x0] = found.lens.at(12, 8), [x1] = found.lens.at(21.4, 3); assert.ok(box.x < x0 && box.x > found.lens.at(6, 8)[0], `left ${box.x}`); assert.ok(box.x + box.w > x1 && box.x + box.w < found.lens.at(28, 3)[0], `right ${box.x + box.w}`)
})

test('two taps beside the printed 10 and 20 put the row numbers right', () => {
  const found = findInPhoto(shot({ pitch: 24, tilt: 0.3, angle: 0.15 }), { sizes: [960] }), near = (a, b, what) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1.2, `${what}: ${a} ${b}`)
  const slid = renumber(found, 'a16', 'a26'); near(slid.lens.hole('c10'), found.lens.hole('c16'), 'slid'); near(slid.lens.hole('j3'), found.lens.hole('j9'), 'slid far')
  const round = renumber(found, 'a21', 'b11'); near(round.lens.hole('c10'), found.lens.hole('h21'), 'turned'); near(round.lens.hole('f20'), found.lens.hole('e11'), 'turned far')
  const rails = ['T+', 'T-', 'B+', 'B-'].flatMap(r => [1, 9, 20].map(k => r + k)), all = ['T+', 'T-', 'B+', 'B-'].flatMap(r => Array.from({ length: 25 }, (_, k) => found.lens.hole(`${r}${k + 1}`)))
  for (const id of rails) { const [x, y] = round.lens.hole(id); assert.ok(all.some(p => Math.hypot(p[0] - x, p[1] - y) < 2.5), `rail hole ${id} is still on a hole`) }
  assert.equal(renumber(found, 'a10', 'a20').lens.hole('c10')[0], found.lens.hole('c10')[0]); assert.equal(renumber(found, 'a10', 'a17'), null)
})

test('four corner holes tapped by hand stand in for the finder', () => {
  const H = view({ pitch: 24, tilt: 0.3 }), at = (u, v) => { const z = H[6] * u + H[7] * v + H[8]; return [(H[0] * u + H[1] * v + H[2]) / z, (H[3] * u + H[4] * v + H[5]) / z] }
  const hand = byHand({ width: 960, height: 540 }, { a1: at(0, 11), j1: at(0, 0), jEnd: at(29, 0), aEnd: at(29, 11) }, 'half'), [x, y] = hand.lens.hole('e15'), want = at(14, 7); assert.ok(Math.hypot(x - want[0], y - want[1]) < 0.5)
})
