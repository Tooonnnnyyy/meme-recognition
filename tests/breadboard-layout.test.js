import test from 'node:test'
import assert from 'node:assert/strict'
import { coveredBy, deskOf, spotOf } from '../src/breadboard/scene/layout.js'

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

test('the picture makes room for the paper: beside it on a wide window or a phone on its side, below it on a phone', () => {
  const box = (left, top, right, bottom) => ({ left, top, right, bottom })
  assert.deepEqual(coveredBy(box(0, 0, 1440, 789), box(1044, 20, 1420, 600)), { right: 404, bottom: 0 })
  assert.deepEqual(coveredBy(box(0, 0, 667, 331), box(351, 0, 667, 331)), { right: 324, bottom: 0 })
  assert.deepEqual(coveredBy(box(0, 0, 390, 664), box(0, 397, 390, 664)), { right: 0, bottom: 267 })
  assert.deepEqual(coveredBy(box(0, 0, 390, 664), null), { right: 0, bottom: 0 })
})
