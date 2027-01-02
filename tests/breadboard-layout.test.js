import test from 'node:test'
import assert from 'node:assert/strict'
import { clipPlaces, coveredBy, deskOf, linesOn, namesAbove, spotOf } from '../src/breadboard/scene/layout.js'

const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

test('holes sit one pitch apart, with the wide channel in the middle', () => {
  const at = id => spotOf(id, { boardId: 'half' })
  assert.ok(Math.abs(gap(at('a1'), at('a2')) - 1) < 1e-9)
  assert.ok(Math.abs(gap(at('e5'), at('f5')) - 3) < 1e-9)
  assert.ok(Math.abs(at('a1').x + at('a30').x) < 1e-9, 'the strip is centred')
})

test('rails move with the board that was seen', () => {
  const rails = { top: { near: 2.5, phase: 0, plus: 'far' }, bottom: { near: 3, phase: 0, plus: 'near' } }
  const at = id => spotOf(id, { boardId: 'half', rails })
  assert.ok(Math.abs(gap(at('B+1'), at('a1')) - 3) < 1e-9)
  assert.ok(Math.abs(gap(at('T-1'), at('j1')) - 2.5) < 1e-9)
})

test('metal is drawn from the first hole of a rail to its last, also where the holes leave a wider gap in the middle', () => {
  const railsOf = jump => { const side = { near: 2.8, phase: 2, gap: 1, jump, plus: 'near', score: 1 }; return { top: side, bottom: side } }
  const bars = (boardId, net, jump) => clipPlaces(boardId, railsOf(jump)).get(net).map(p => [p.from, p.to]), reach = (...way) => [Math.min(...bars(...way).flat()), Math.max(...bars(...way).flat())]
  for (const jump of [0, 1]) {
    for (const net of ['rail:T+', 'rail:B-']) { const list = bars('full', net, jump).sort((a, b) => a[0] - b[0]); assert.ok(list.slice(1).every(([from], k) => Math.abs(from - list[k][1]) < 0.05), `${net}, ${jump}`) }
    const cut = reach('split', 'rail:T+:2', jump)[0] - reach('split', 'rail:T+:1', jump)[1]; assert.ok(cut > 0.5 + jump && cut < 1 + jump, `a rail that is cut stays cut: ${cut}`)
    for (const [hole, x] of [['T+1', reach('full', 'rail:T+', jump)[0]], ['T+50', reach('full', 'rail:T+', jump)[1]]]) assert.ok(Math.abs(Math.abs(spotOf(hole, { boardId: 'full', rails: railsOf(jump) }).x - x) - 0.7) < 1e-9, hole)
  }
  assert.equal(clipPlaces('half', railsOf(0)).get('bottom:7').length, 1)
  assert.equal(clipPlaces('half', { ...railsOf(0), top: { ...railsOf(0).top, score: 0 } }).has('rail:T+'), false, 'a rail the photo does not show is not made up')
})

test('a board from a photo gets red and blue lines only where they were read, the practice board has them all', () => {
  const rail = sign => ({ near: 2.8, phase: 0, gap: 1, jump: 0, slant: 0, stretch: 0, plus: 'near', sign, score: 0.9 }); assert.deepEqual(linesOn(null, false), ['T+', 'T-', 'B+', 'B-'])
  assert.deepEqual(linesOn({ top: rail('guessed'), bottom: rail('seen') }, true), ['B+', 'B-']); assert.deepEqual(linesOn(null, true), []); assert.deepEqual(linesOn({ top: null, bottom: { ...rail('seen'), score: 0 } }, true), [])
})

test('Arduino pins are where the real board has them', () => {
  const at = id => spotOf(id, { boardId: 'half' })
  assert.ok(Math.abs(gap(at('pin:13'), at('pin:12')) - 1) < 0.01)
  assert.ok(Math.abs(gap(at('pin:8'), at('pin:7')) - 1.6) < 0.01, 'the odd gap between 7 and 8')
  assert.ok(Math.abs(gap(at('pin:13'), at('pin:GND')) - 1) < 0.01)
  assert.ok(at('pin:5V').z > at('pin:13').z + 18, '5V is on the far edge')
})

test('the Arduino never overlaps the breadboard', () => {
  for (const boardId of ['mini', 'half', 'full']) { const { board, uno } = deskOf(boardId); assert.ok(uno.back > board.front + 1, boardId) }
})

test('the names of the two holes never cover the resistor they are about', () => {
  // A window: y grows downwards, so what is nearer to the viewer has the larger y.
  const at = { f27: { x: 500, y: 300 }, f26: { x: 480, y: 300 }, e26: { x: 470, y: 340 }, j26: { x: 490, y: 200 } }, project = id => at[id] ?? null, resistor = ends => [{ id: 'resistor', type: 'resistor', ends }, { id: 'lamp', type: 'led', ends: ['j26', 'j25'] }], fix = { from: 'f27', to: 'f26' }
  assert.equal(namesAbove(resistor(['e26', 'f27']), fix, project), true, 'it lies towards the viewer'); assert.equal(namesAbove(resistor(['f27', 'j26']), fix, project), false, 'it lies away from them')
  // It has moved, or a part that stands up from its holes is the one that moves.
  assert.equal(namesAbove(resistor(['e26', 'f26']), fix, project), true); assert.equal(namesAbove([{ id: 'lamp', type: 'led', ends: ['f27', 'e26'] }], fix, project), false); assert.equal(namesAbove(resistor(['e26', 'f27']), null, project), false)
  assert.equal(namesAbove(resistor(['a1', 'f27']), fix, project), false, 'its other end is not in view')
})

test('the picture makes room for the paper: beside it on a wide window or a phone on its side, below it on a phone', () => {
  const box = (left, top, right, bottom) => ({ left, top, right, bottom })
  assert.deepEqual(coveredBy(box(0, 0, 1440, 789), box(1044, 20, 1420, 600)), { right: 404, bottom: 0 })
  assert.deepEqual(coveredBy(box(0, 0, 667, 331), box(351, 0, 667, 331)), { right: 324, bottom: 0 })
  assert.deepEqual(coveredBy(box(0, 0, 390, 664), box(0, 397, 390, 664)), { right: 0, bottom: 267 })
  assert.deepEqual(coveredBy(box(0, 0, 390, 664), null), { right: 0, bottom: 0 })
})
