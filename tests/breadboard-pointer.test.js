import test from 'node:test'
import assert from 'node:assert/strict'
import { glassHoles, holesOn, rulerSpots, stepFrom } from '../src/breadboard/photo/pointer.js'
import { makeLens } from '../src/breadboard/photo/lens.js'

// A board seen from straight above, 30 pixels from hole to hole, with a1 at (100, 500).
const from = (x, y, p = 30) => makeLens({ H: [p, 0, x, 0, p, y - 11 * p, 0, 0, 1], columns: 30, boardId: 'half', rails: null, width: 1200, height: 700 })
const lens = from(100, 500), LEFT = [-1, 0], RIGHT = [1, 0], UP = [0, -1], DOWN = [0, 1]

test('the arrow keys go to the next hole, across the groove too, and stop at the edge', () => {
  assert.equal(stepFrom(lens, 'half', 'c5', RIGHT), 'c6'); assert.equal(stepFrom(lens, 'half', 'c5', LEFT), 'c4')
  assert.equal(stepFrom(lens, 'half', 'c5', UP), 'd5'); assert.equal(stepFrom(lens, 'half', 'e5', UP), 'f5'); assert.equal(stepFrom(lens, 'half', 'f5', DOWN), 'e5')
  assert.equal(stepFrom(lens, 'half', 'c1', LEFT), 'c1')
})

test('they follow the picture, not the letters, when the board lies on its side', () => {
  const side = makeLens({ H: [0, 30, 100, 30, 0, 60, 0, 0, 1], columns: 30, boardId: 'half', rails: null, width: 700, height: 1200 })
  assert.equal(stepFrom(side, 'half', 'e5', DOWN), 'e6'); assert.equal(stepFrom(side, 'half', 'e5', LEFT), 'f5'); assert.equal(stepFrom(side, 'half', 'f5', RIGHT), 'e5')
})

const seen = (lens, w, h) => rulerSpots(lens, { columns: 30, top: -2.8, bottom: 13.8 }, ([x, y]) => ({ x, y }), [w, h])

test('the row numbers stand outside the board where there is room', () => {
  const at = seen(lens, 1100, 700), ten = at.filter(s => s.n === 10); assert.deepEqual([...new Set(at.map(s => s.n))], [10, 20, 30]); assert.equal(ten.length, 2)
  for (const s of ten) { assert.ok(Math.abs(s.x - (100 + 9 * 30)) < 1); assert.ok(s.tick, 'points at its row'); assert.ok(s.y < 170 - 2.8 * 30 || 170 + 13.8 * 30 < s.y) }
})

test('on a close photo they stay in view at the edge, still on their row', () => {
  const near = from(-200, 380, 60), at = seen(near, 900, 420); assert.deepEqual([...new Set(at.map(s => s.n))], [10])
  for (const s of at) { assert.ok(s.x > 12 && s.x < 888 && s.y > 12 && s.y < 408, `${s.x},${s.y}`); assert.ok(Math.abs(s.x - (-200 + 9 * 60)) < 1) }
  assert.equal(at.length, 2); assert.ok(Math.abs(at[0].y - at[1].y) > 200, 'one at each side')
})

test('the magnifier shows a hole larger than the photo does, and is left out where a mouse needs none', () => {
  for (const finger of [true, false]) assert.equal(glassHoles(20, 200, finger), 5.4)
  const holes = glassHoles(60, 200, true); assert.ok(200 / holes >= 60 * 1.2); assert.equal(glassHoles(60, 200, false), null)
})

test('where each side counts from its own left, each side shows its own numbers', () => {
  const rowOf = (side, n) => (side === 'top' ? n + 1 : 28 - n), at = rulerSpots(lens, { columns: 30, top: -2.8, bottom: 13.8, rowOf: (side, n) => { const u = rowOf(side, n); return u >= 0 && u < 30 ? u : null } }, ([x, y]) => ({ x, y }), [1100, 700])
  const top = at.filter(s => s.y < 335), bottom = at.filter(s => s.y > 335); assert.deepEqual(top.map(s => [s.n, Math.round((s.x - 100) / 30)]), [[10, 11], [20, 21]]); assert.deepEqual(bottom.map(s => [s.n, Math.round((s.x - 100) / 30)]), [[10, 18], [20, 8]])
})

test('rows that lie outside the photo get no number, even when there is room in the window', () => {
  const at = rulerSpots(lens, { columns: 30, top: -2.8, bottom: 13.8, photo: [600, 700] }, ([x, y]) => ({ x, y }), [1100, 700]); assert.deepEqual([...new Set(at.map(s => s.n))], [10])
})

test('only holes that lie on the photo get a dot', () => {
  const ids = holesOn({ lens, boardId: 'half' }, [600, 700]); assert.ok(ids.includes('a1') && ids.includes('j17')); assert.ok(!ids.includes('a18') && !ids.includes('j30')); assert.equal(holesOn({ lens, boardId: 'half' }, [1200, 700]).length, 400)
})
