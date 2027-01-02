import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MODULES, backFrom, freeBeside, pinAt, pinsOf, seatsOn, startsOf } from '../src/breadboard/core/modules.js'

// Read off the makers' own drawings, with the USB socket at the top.
test('the names of the pins stand where the makers draw them', () => {
  const { pico, xiao, nano } = MODULES, name = (m, side, k) => m[side][k - 1]
  assert.deepEqual([pico.left.length, pico.right.length, xiao.left.length, xiao.right.length, nano.left.length, nano.right.length], [20, 20, 7, 7, 15, 15])
  // Raspberry Pi Pico: pin 1 is GP0, pin 20 GP15, pin 21 (bottom right) GP16, pin 36 3V3, pin 40 VBUS.
  assert.deepEqual([name(pico, 'left', 1), name(pico, 'left', 20), name(pico, 'right', 20), name(pico, 'right', 5), name(pico, 'right', 1)], ['GP0', 'GP15', 'GP16', '3V3', 'VBUS'])
  // Every eighth pin or so is a ground: 3, 8, 13, 18 on the left, 23, 28, 33, 38 on the right.
  assert.deepEqual(pico.left.flatMap((n, k) => (n === 'GND' ? [k + 1] : [])), [3, 8, 13, 18]); assert.deepEqual(pico.right.flatMap((n, k) => (n === 'GND' ? [40 - k] : [])), [38, 33, 28, 23])
  // All the numbered pins there are, each of them once.
  assert.deepEqual([...pico.left, ...pico.right].filter(n => n.startsWith('GP')).map(n => +n.slice(2)).sort((a, b) => a - b), [...Array.from({ length: 23 }, (_, k) => k), 26, 27, 28])
  assert.deepEqual(xiao.left, ['D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6']); assert.deepEqual(xiao.right, ['5V', 'GND', '3V3', 'D10', 'D9', 'D8', 'D7'])
  assert.deepEqual([name(nano, 'left', 1), name(nano, 'left', 15), name(nano, 'right', 1), name(nano, 'right', 15)], ['D13', 'VIN', 'D12', 'TX1'])
})

test('a hole carries the name of the pin that stands in its strip, whichever way the module lies', () => {
  // USB beside row 1: seen from above with row 1 on the left, the side with GP0 is then the one beside a.
  const one = { kind: 'pico', u: 0, v: 2, dir: 1 }
  assert.deepEqual(['a1', 'b1', 'e1', 'j1', 'a20', 'j20'].map(h => pinAt(one, h)), ['GP0', 'GP0', 'GP0', 'VBUS', 'GP15', 'GP16'])
  assert.deepEqual(['a21', 'j21', 'T+1', 'B-3'].map(h => pinAt(one, h)), [null, null, null, null])
  // USB beside the last row: everything turned by half a turn.
  const other = { kind: 'pico', u: 29, v: 2, dir: -1 }
  assert.deepEqual(['j30', 'a30', 'j11', 'a11', 'a10'].map(h => pinAt(other, h)), ['GP0', 'VBUS', 'GP15', 'GP16', null])
  // A small one in the middle of a board.
  const small = { kind: 'xiao', u: 7, v: 3, dir: 1 }
  assert.deepEqual(['a8', 'a14', 'j8', 'j9', 'j14', 'j7', 'a15'].map(h => pinAt(small, h)), ['D0', 'D6', '5V', 'GND', 'D7', null, null])
})

test('beside a pin only the holes that the module leaves free count', () => {
  const pico = { kind: 'pico', u: 0, v: 2, dir: 1 }, xiao = { kind: 'xiao', u: 7, v: 3, dir: 1 }
  assert.deepEqual(freeBeside(pico, 'a1'), ['a1', 'b1']); assert.deepEqual(freeBeside(pico, 'j1'), ['i1', 'j1'])
  // Its pins stand in g and c: three holes stay free on one side, two on the other.
  assert.deepEqual(freeBeside(xiao, 'j8'), ['h8', 'i8', 'j8']); assert.deepEqual(freeBeside(xiao, 'a8'), ['a8', 'b8'])
  assert.deepEqual(freeBeside(pico, 'a25'), [])
})

test('the pins of a module, in the order of its rows, for writing them beside the board', () => {
  const pins = pinsOf({ kind: 'xiao', u: 7, v: 3, dir: 1 })
  assert.equal(pins.length, 14); assert.deepEqual(pins.find(p => p.name === 'D0'), { name: 'D0', hole: 'c8', side: 'bottom' }); assert.deepEqual(pins.find(p => p.name === '3V3'), { name: '3V3', hole: 'g10', side: 'top' })
  for (const p of pins) assert.equal(pinAt({ kind: 'xiao', u: 7, v: 3, dir: 1 }, p.hole), p.name)
})

test('a module stands across the gutter with every pin in a hole, and moves row by row as far as the board goes', () => {
  const all = seatsOn('pico', 30); assert.ok(all.some(s => s.u === 0 && s.v === 2 && s.dir === 1)); assert.ok(all.some(s => s.u === 29 && s.v === 2 && s.dir === -1))
  for (const s of all) for (const { hole, side } of pinsOf(s)) { assert.match(hole, /^[a-j]([1-9]|[12]\d|30)$/); assert.equal(side === 'top', hole[0] > 'e') }
  assert.equal(new Set(all.map(s => [s.u, s.v, s.dir].join())).size, all.length); assert.equal(all.length, 2 * 11 * 5)
})

test('the photo leaves the row open by one, and whoever looks at the board says which it is', () => {
  const first = { kind: 'pico', u: 0, v: 2, dir: 1, high: 1.6 }, rows = (seat, columns) => startsOf(seat, columns).map(s => s.u)
  assert.deepEqual(rows(first, 30), [0, 1]); assert.deepEqual(rows({ ...first, u: 4 }, 30), [3, 4, 5]); assert.deepEqual(rows({ ...first, u: 10 }, 30), [9, 10]); assert.deepEqual(rows({ ...first, u: 29, dir: -1 }, 30), [28, 29]); assert.deepEqual(rows({ ...first, u: 19, dir: -1 }, 30), [19, 20])
  // In the photo it stays where it was seen; only the holes change.
  const spot = { p: 4.4, q: 2.3, s: 1.04, dir: 1 }; assert.deepEqual(startsOf({ ...first, u: 4, spot }, 30), [3, 4, 5].map(u => ({ ...first, u, spot })))
})

test('whoever goes back while the pins get their names sees the question before this one', () => {
  const kind = 'pico', shown = { kind, u: 4, v: 2, dir: 1 }, seat = { ...shown, u: 5 }, touch = [10, 20]
  // Which module, its socket, which end that is, its row, and the names; and two corner pins from wherever somebody asked for them.
  assert.equal(backFrom({}), null); assert.deepEqual(backFrom({ kind }), {}); assert.deepEqual(backFrom({ kind, shown, end: true }), { kind }); assert.deepEqual(backFrom({ kind, shown }), { kind }); assert.deepEqual(backFrom({ kind, shown, seat }), { kind, shown })
  // Nobody was asked for a module that the page has found by itself: there it goes back to whether it is one, and then out.
  const mine = { kind, shown, guess: 'right' }; assert.deepEqual(backFrom({ ...mine, seat }), mine); assert.deepEqual(backFrom({ ...mine, end: true }), { ...mine, guess: 'open' }); assert.deepEqual(backFrom(mine), { ...mine, guess: 'open' }); assert.equal(backFrom({ ...mine, guess: 'open', end: true }), null)
  for (const from of [{ kind }, { kind, shown }, { kind, shown, seat }, { ...mine, seat }]) { assert.deepEqual(backFrom({ ...from, taps: [touch] }), { ...from, taps: [] }); assert.deepEqual(backFrom({ ...from, taps: [] }), from) }
})
