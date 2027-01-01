import test from 'node:test'
import assert from 'node:assert/strict'
import { assemble, doubts } from '../src/breadboard/core/assemble.js'
import { getBoard } from '../src/breadboard/core/board.js'
import { lesson } from '../src/breadboard/core/lessons.js'

const CLASS = ['empty', 'jumper', 'flat', 'resistor', 'led', 'button', 'other']
const random = seed => () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }

// What the reader would say about a board: sure about most holes, wrong about a few.
function evidence(parts, { seed = 1, falseAlarms = 0, share = 0.92 } = {}) {
  const R = random(seed), board = getBoard('half'), out = new Map()
  for (const h of board.holes) { const p = new Array(7).fill(0.002); p[0] = 0.988; out.set(h.id, p) }
  const say = (id, type, much) => { const p = new Array(7).fill((1 - much) / 12); p[0] = (1 - much) / 2; p[CLASS.indexOf(type)] = much; out.set(id, p) }
  for (let k = 0; k < falseAlarms; k++) say(board.holes[Math.floor(R() * 300)].id, CLASS[1 + Math.floor(R() * 6)], 0.3 + R() * 0.3)
  for (const p of parts) for (const e of p.ends) if (out.has(e)) say(e, p.type === 'wire' ? 'jumper' : p.type, share)
  return out
}
const first = lesson('first-light'), lights = lesson('traffic-light'), button = lesson('button')
const holes = parts => parts.map(p => `${p.type} ${p.ends.filter(e => e && !e.startsWith('pin:')).sort().join(' ')}`).sort()
// Wires come back as single ends: which two ends belong together is decided later.
const singles = parts => holes(parts.flatMap(p => (p.type === 'wire' ? p.ends.filter(e => !e.startsWith('pin:')).map(e => ({ type: 'wire', ends: [e] })) : [p])))

test('a clearly read board gives back exactly its parts', () => {
  for (const l of [first, lights, button]) assert.deepEqual(holes(assemble(evidence(l.parts), { want: l.parts })[0].parts), singles(l.parts))
})

test('false alarms all over the board do not add or move parts', () => {
  for (let seed = 1; seed <= 20; seed++) for (const l of [first, lights]) {
    const seen = evidence(l.parts, { seed, falseAlarms: 12 })
    assert.deepEqual(holes(assemble(seen, { want: l.parts })[0].parts), singles(l.parts), `seed ${seed} ${l.id}`)
  }
})

test('a part nobody plugged in is not made up', () => {
  const without = first.parts.filter(p => p.type !== 'led')
  assert.deepEqual(holes(assemble(evidence(without), { want: first.parts })[0].parts), singles(without))
})

test('one wire more than the lesson has is still reported when it is clearly there', () => {
  const extra = [...first.parts, { id: 'x', type: 'wire', ends: ['pin:5V', 'j20'] }]
  assert.deepEqual(holes(assemble(evidence(extra), { want: first.parts })[0].parts), singles(extra))
})

test('lamp legs may be spread over a few holes but never across the whole board', () => {
  const spread = first.parts.map(p => (p.id === 'lamp' ? { ...p, ends: ['e10', 'e12'] } : p))
  assert.deepEqual(holes(assemble(evidence(spread), { want: first.parts })[0].parts), singles(spread))
  const silly = first.parts.map(p => (p.id === 'lamp' ? { ...p, ends: ['e10', 'e24'] } : p))
  assert.ok(!assemble(evidence(silly), { want: first.parts })[0].parts.some(p => p.type === 'led' && p.ends.includes('e10') && p.ends.includes('e24')))
})

test('when two holes fit almost equally well the leg is named as a doubt with both choices', () => {
  const seen = evidence(first.parts)
  seen.set('c5', [0.45, 0.01, 0.01, 0.5, 0.01, 0.01, 0.01]); seen.set('c6', [0.5, 0.01, 0.01, 0.45, 0.01, 0.01, 0.01])
  const readings = assemble(seen, { want: first.parts }), [d] = doubts(readings)
  assert.equal(d.type, 'resistor')
  assert.deepEqual([...d.options].sort(), ['c5', 'c6'])
  assert.deepEqual(doubts(assemble(evidence(first.parts), { want: first.parts })), [])
})

test('without a lesson the clearly visible parts are still put together', () => {
  assert.deepEqual(holes(assemble(evidence(lights.parts, { seed: 4, falseAlarms: 6 }), {})[0].parts), singles(lights.parts))
})
