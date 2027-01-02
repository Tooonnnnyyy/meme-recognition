import test from 'node:test'
import assert from 'node:assert/strict'
import { verdictOf } from '../src/breadboard/core/checkup.js'
import { getBoard } from '../src/breadboard/core/board.js'
import { frontAnswer } from '../src/breadboard/photo/front.js'
import { LEGS, solidOf } from '../src/breadboard/photo/solid.js'

const marks = (signal, r1, r2, long, short, ground) => ({ signal, 'resistor-1': r1, 'resistor-2': r2, long, short, ground }), net = id => getBoard('half').byId.get(id).net
const of = m => { const v = verdictOf(m, { boardId: 'half', legsKnown: true }); return { v, s: solidOf(v, 'half') } }, colors = s => Object.fromEntries(s.view.nets.map(n => [n.net, n.color]))

test('a leg one hole off: yellow as far as the current gets, red where it stops, green where the leg belongs', () => {
  const { v, s } = of(marks('a10', 'e10', 'f11', 'j10', 'j9', 'f9')); assert.equal(v.kind, 'move'); assert.deepEqual(s.fix, { from: 'f11', to: 'f10' }); assert.deepEqual(s.holes, ['f11', 'f10'])
  assert.deepEqual(colors(s), { [net('a10')]: undefined, [net('f11')]: '#ff5a4d', [net('f10')]: '#46d98a' }); assert.equal(s.view.lamps.lamp, 0)
})

test('a board that works: everything yellow, the lamp on, and it is about the lamp', () => {
  const { s } = of(marks('a10', 'e10', 'f10', 'j10', 'j9', 'f9')); assert.equal(s.fix, null); assert.equal(s.view.lamps.lamp, 1); assert.deepEqual(s.holes, ['j10', 'j9']); assert.ok(Object.values(colors(s)).every(c => c === undefined)); assert.equal(s.legs, null)
})

test('a lamp the wrong way round: its legs get their names', () => {
  const { v, s } = of(marks('a10', 'e10', 'f10', 'j9', 'j10', 'f9')); assert.equal(v.kind, 'turn'); assert.equal(s.fix, null); assert.deepEqual(s.legs, { j9: LEGS[0], j10: LEGS[1] }); assert.equal(colors(s)[net('j10')], '#ff5a4d')
})

test('a rail keeps out of red and green: these are the colours printed beside it', () => {
  const { v, s } = of(marks('B-12', 'B+12', 'a10', 'b10', 'b11', 'a11')); assert.equal(v.reason, 'other-rail'); const all = colors(s); for (const hole of ['B-12', 'B+12']) { assert.ok(net(hole) in all, `${hole} is shown`); assert.ok(!['#ff5a4d', '#46d98a'].includes(all[net(hole)]), `${hole}: ${all[net(hole)]}`) }
  assert.notEqual(all[net('B-12')], all[net('B+12')])
})

test('the same for the two photos on the first screen', () => {
  const at = id => getBoard('full').byId.get(id).net, bad = solidOf({ d: frontAnswer({ boardId: 'full' }, true) }, 'full'), good = solidOf({ d: frontAnswer({ boardId: 'full' }, false) }, 'full')
  assert.deepEqual(bad.fix, { from: 'f27', to: 'f26' }); assert.deepEqual(colors(bad), { [at('a26')]: undefined, [at('f27')]: '#ff5a4d', [at('f26')]: '#46d98a' }); assert.equal(good.fix, null); assert.equal(good.view.lamps.lamp, 1)
})
