import test from 'node:test'
import assert from 'node:assert/strict'
import { Layer, glassHoles, holesOn, rulerSpots, stepFrom } from '../src/breadboard/photo/pointer.js'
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

test('a rail that the photo does not show gets no dots', () => {
  const rail = score => ({ near: 2.8, phase: 0.5, gap: 1, jump: 0, slant: 0, stretch: 0, plus: 'near', sign: 'guessed', score }), rails = { top: rail(0), bottom: rail(0.9) }
  const ids = holesOn({ lens: makeLens({ H: [30, 0, 100, 0, 30, 170, 0, 0, 1], columns: 30, boardId: 'half', rails, width: 1200, height: 700 }), boardId: 'half' }, [1200, 700]); assert.equal(ids.length, 350); assert.ok(ids.includes('B+3') && !ids.includes('T+3') && !ids.includes('T-3'))
})

// Chrome sometimes drops a clearing that nothing is drawn after: the old rings then stay on the
// answer. So a layer without anything to show is not shown.
test('a layer with nothing to show is hidden, whatever the browser left on it', () => {
  const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'measureText' ? () => ({ width: 30 }) : () => {}), set: (o, k, v) => { o[k] = v; return true } }), canvas = { style: {}, getContext: () => ctx }
  const view = { css: [400, 300], dpr: 1, size: [400, 300], fit: { scale: 1, x: 0, y: 0 }, spot: ([x, y]) => ({ x, y }) }, layer = new Layer(canvas, view), shown = () => canvas.style.visibility !== 'hidden'
  const lens = { hole: () => [50, 50], place: () => [3, 4], pitch: () => 20, at: (u, v) => [u * 20, v * 20] }
  layer.draw(); assert.equal(shown(), false)
  layer.set({ found: { lens, boardId: 'half', seen: {}, columns: 30 }, wave: -1e9 }); assert.equal(shown(), false)
  layer.set({ marks: [{ hole: 'a3', text: 'pin' }] }); assert.equal(shown(), true); layer.set({ marks: [] }); assert.equal(shown(), false)
  layer.set({ hover: 'a3' }); assert.equal(shown(), true); layer.set({ hover: null }); assert.equal(shown(), false)
  layer.set({ dots: [[5, 5]] }); assert.equal(shown(), true); layer.set({ dots: [], notes: [{ spots: [[90, 90]], text: 'in' }] }); assert.equal(shown(), true); layer.set({ notes: [] }); assert.equal(shown(), false)
})
