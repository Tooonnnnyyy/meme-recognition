import test from 'node:test'
import assert from 'node:assert/strict'
import { LAST_V } from '../src/breadboard/core/board.js'
import { Layer, beyond, glassHoles, holesOn, moved, rulerSpots, singly, stepFrom, touched } from '../src/breadboard/photo/pointer.js'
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

test('beside the photo there is no hole to touch, even where the board goes on', () => {
  const found = { lens: from(-40, 500), boardId: 'half' }, size = [1200, 700], at = (x, y) => touched(found, size, [x, y], 0.75)
  assert.equal(at(20, 500), 'a3'); assert.equal(at(2, 500), 'a2', 'a hole that the edge cuts in two'); assert.equal(at(-38, 500), null); assert.equal(at(600, 690), null, 'nothing but table')
  const open = id => touched(found, size, found.lens.hole(id), 0.75) === id; assert.equal(stepFrom(found.lens, 'half', 'a3', LEFT, open), 'a3'); assert.equal(stepFrom(found.lens, 'half', 'a3', RIGHT, open), 'a4')
})

test('whoever only looks inside finds nothing where a rail was snapped off; a leg may still be put there', () => {
  const side = { near: 2.8, phase: 0.5, gap: 1, jump: 0, slant: 0, stretch: 0, plus: 'near', sign: 'guessed', score: 0 }, lens = makeLens({ H: [30, 0, 100, 0, 30, 170, 0, 0, 1], columns: 30, boardId: 'half', rails: { top: { ...side, off: true }, bottom: side }, width: 1200, height: 700 }), found = { lens, boardId: 'half' }, size = [1200, 700]
  for (const [hole, looking] of [['T+5', null], ['B+5', 'B+5'], ['c5', 'c5']]) { assert.equal(touched(found, size, lens.hole(hole), 0.75), hole); assert.equal(touched(found, size, lens.hole(hole), 0.75, true), looking) }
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

test('a dot leaves its hole visible, however small the board is on a phone', () => {
  const arcs = [], ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'arc' ? (x, y, r) => arcs.push(r) : k === 'measureText' ? () => ({ width: 30 }) : () => {}), set: (o, k, v) => { o[k] = v; return true } }), canvas = { style: {}, getContext: () => ctx }
  for (const scale of [0.1, 0.3, 1]) { arcs.length = 0; const layer = new Layer(canvas, { css: [1200 * scale, 700 * scale], dpr: 1, size: [1200, 700], fit: { scale, x: 0, y: 0 }, spot: ([x, y]) => ({ x: x * scale, y: y * scale }) }); layer.set({ found: { lens, boardId: 'half', seen: {}, columns: 30 }, wave: -1e9, every: true }); assert.ok(arcs.length > 600); assert.ok(Math.max(...arcs) <= 30 * scale * 0.36, `a rim of ${Math.max(...arcs)} where holes are ${30 * scale} apart`) }
})

test('while the numbers are being put right no hole is called by the wrong one', () => {
  const said = [], ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'fillText' ? text => said.push(text) : k === 'measureText' ? () => ({ width: 30 }) : () => {}), set: (o, k, v) => { o[k] = v; return true } }), layer = new Layer({ style: {}, getContext: () => ctx }, { css: [1200, 700], dpr: 1, size: [1200, 700], fit: { scale: 1, x: 0, y: 0 }, spot: ([x, y]) => ({ x, y }) })
  layer.set({ found: { lens, boardId: 'half', seen: {}, columns: 30 }, wave: -1e9, hover: 'a3', named: true }); assert.deepEqual(said, ['a3']); said.length = 0; layer.set({ nameOf: () => '' }); assert.deepEqual(said, [], 'a ring without an empty plate')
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

test('with the arrow keys a point moves over the photo and never leaves it', () => {
  const size = [1600, 1200]; assert.deepEqual(moved([800, 600], RIGHT, 12, size), [812, 600]); assert.deepEqual(moved([800, 600], UP, 1.5, size), [800, 598.5])
  assert.deepEqual(moved([1595, 600], RIGHT, 12, size), [1599, 600]); assert.deepEqual(moved([3, 2], LEFT, 12, size), [1, 2]); assert.deepEqual(moved([3, 2], UP, 12, size), [3, 1])
})

test('where the photo ends before the board does, a number stands at the edge of the photo and not beside it in the dark', () => {
  // The photo ends below line a: of that side nothing is to be seen, of the other one everything.
  const at = (u, v) => [100 + u * 30, 500 - (LAST_V - v) * 30], lens = { at }, photo = [1100, 470], way = { columns: 30, top: -4.9, bottom: LAST_V + 4.9, photo }
  const all = rulerSpots(lens, way, ([x, y]) => ({ x, y }), [1100, 800]), below = all.filter(s => s.y > 300); assert.deepEqual(all.filter(s => s.y < 300).map(s => s.n), [10, 20, 30]); assert.deepEqual(below.map(s => s.n), [10, 20, 30])
  for (const s of below) { assert.ok(s.y <= photo[1] && s.y > photo[1] - 12, `${s.n} at ${s.y}`); assert.equal(s.tick, null) }
})

test('the names of the holes of a pin stand where its line leads, off the module, and in view', () => {
  const size = [60, 26], view = [400, 300], last = { x: 200, y: 200 }, r = 8, module = [[120, 40], [280, 40], [280, 180], [120, 180]], box = (p, away, off = module) => beyond(p, r, away, size, view, off), middle = ([x, y]) => [x + 30, y + 13]
  // Straight on, clear of the ring: below the last hole, or above it.
  assert.deepEqual(middle(box(last, [0, 1])), [200, 200 + 8 + 8 + 13]); assert.deepEqual(middle(box({ x: 200, y: 100 }, [0, -1], [[120, 120], [280, 120], [280, 260], [120, 260]])), [200, 100 - 29])
  assert.deepEqual(middle(box({ x: 320, y: 110 }, [1, 0], [[120, 40], [300, 40], [300, 180], [120, 180]])), [366, 110])
  // No room there: beside the ring, and never over the module or out of view.
  for (const [p, away] of [[{ x: 200, y: 285 }, [0, 1]], [{ x: 20, y: 285 }, [0, 1]], [{ x: 385, y: 285 }, [0, 1]], [{ x: 200, y: 196 }, [0, 1]]]) { const [x, y] = box(p, away); assert.ok(x >= 4 && y >= 4 && x + 60 <= 396 && y + 26 <= 296, `${x},${y}`); assert.ok(y >= 180 || x >= 280 || x + 60 <= 120, `${x},${y} lies on the module`); assert.ok(p.x < x - r || p.x > x + 60 + r || p.y < y - r || p.y > y + 26 + r, `${x},${y} covers the ring`) }
})

test('a pin has one line to its holes and one plate with their names, none beside the pin of a neighbour', () => {
  const said = [], rings = [], ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'fillText' ? (text, x, y) => said.push([text, x, y]) : k === 'arc' ? (x, y, r) => rings.push([x, y, r]) : k === 'measureText' ? text => ({ width: 8 * text.length }) : () => {}), set: (o, k, v) => { o[k] = v; return true } })
  const layer = new Layer({ style: {}, getContext: () => ctx }, { css: [1200, 700], dpr: 1, size: [1200, 700], fit: { scale: 1, x: 0, y: 0 }, spot: ([x, y]) => ({ x, y }) }), [b, a] = ['b10', 'a10'].map(h => lens.hole(h)), from = [b[0] + 40, b[1] - 40]
  layer.set({ found: { lens, boardId: 'half', seen: {}, columns: 30 }, wave: -1e9, inside: true, lead: { from, holes: ['b10', 'a10'], away: [0, 1], text: 'a10 b10', outline: [[300, 200], [800, 200], [800, b[1] - 15], [300, b[1] - 15]] }, hover: 'b10', named: true, nameOf: id => id })
  assert.equal(said.length, 1); assert.equal(said[0][0], 'a10 b10'); assert.ok(said[0][2] > a[1] + 15); for (const p of [b, a]) assert.ok(rings.some(([x, y, r]) => x === p[0] && y === p[1] && r > 6)); assert.ok(rings.some(([x, y]) => x === from[0] && y === from[1]))
  // Small on a phone, the names are there all the same.
  said.length = 0; layer.view.fit.scale = 0.5; layer.draw(); assert.equal(said.length, 1)
})

test('where nothing is printed the first row gets its number too, for the person counts from there', () => {
  const view = [1200, 700], all = first => rulerSpots(lens, { columns: 30, top: -4, bottom: LAST_V + 4, first }, ([x, y]) => ({ x, y }), view), ones = all(true).filter(({ n }) => n === 1)
  assert.equal(all(false).filter(({ n }) => n === 1).length, 0); assert.equal(ones.length, 2); for (const { x } of ones) assert.ok(Math.abs(x - lens.hole('a1')[0]) < 12, `${x}`)
})

test('the second press of a double one is not taken by the button that came instead, however long that took to appear', () => {
  const frames = [], paint = at => { for (const f of frames.splice(0)) f(at) }, counts = singly(f => frames.push(f)), press = (timeStamp, clientX = 100, clientY = 50) => counts({ timeStamp, clientX, clientY })
  assert.equal(press(1000), true); assert.equal(press(1120), false, 'before anything new was drawn')
  // The 3D view keeps a slow phone busy for two seconds. The second tap waits that long, and may say that it is a new one.
  assert.equal(press(3100), false, 'while the first one is still being answered')
  paint(3150); paint(3180); assert.equal(press(3300), false, 'just when the new button came up')
  assert.equal(press(3700), true, 'once it could be seen'); paint(3710); paint(3720)
  assert.equal(press(3800, 300, 50), true, 'somewhere else, at any time')
})
