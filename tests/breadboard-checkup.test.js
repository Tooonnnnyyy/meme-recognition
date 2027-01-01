import test from 'node:test'
import assert from 'node:assert/strict'
import { ENDS, moved, verdictOf } from '../src/breadboard/core/checkup.js'
import { clipOf } from '../src/breadboard/core/circuit.js'
import { getBoard } from '../src/breadboard/core/board.js'

const right = { signal: 'a10', 'resistor-1': 'c10', 'resistor-2': 'c15', long: 'd15', short: 'd16', ground: 'a16' }
const clip = hole => clipOf(getBoard('half'), hole)

test('six marks are all it takes, in the order the current meets them', () => assert.deepEqual(ENDS, ['signal', 'resistor-1', 'resistor-2', 'long', 'short', 'ground']))

test('a good circuit is good wherever it stands, and with the lamp before the resistor', () => {
  assert.equal(verdictOf(right).kind, 'works')
  assert.equal(verdictOf({ signal: 'j3', long: 'g3', short: 'g4', 'resistor-1': 'f4', 'resistor-2': 'f9', ground: 'h9' }).kind, 'works')
  assert.equal(verdictOf({ ...right, 'resistor-1': 'c15', 'resistor-2': 'c10' }).kind, 'works')
})

test('a leg one hole off is named, with the hole it belongs in', () => {
  const v = verdictOf({ ...right, 'resistor-2': 'c14' }); assert.equal(v.kind, 'move'); assert.equal(v.end, 'resistor-2'); assert.equal(v.from, 'c14'); assert.equal(clip(v.to), clip('c15')); assert.equal(v.reason, 'next-column')
  assert.equal(verdictOf(moved({ ...right, 'resistor-2': 'c14' }, v)).kind, 'works')
})

test('a lamp the wrong way round has to be turned; when nobody can tell its legs apart that is said', () => {
  const v = verdictOf({ ...right, long: 'd16', short: 'd15' }); assert.equal(v.kind, 'turn'); assert.equal(verdictOf(moved({ ...right, long: 'd16', short: 'd15' }, v)).kind, 'works')
  const open = verdictOf({ ...right, long: 'd16', short: 'd15' }, { legsKnown: false }); assert.equal(open.kind, 'works'); assert.equal(open.longLeg, 'd15')
  assert.equal(verdictOf(right).longLeg, null)
})

test('a wire from the pin that touches the wire to ground is a short circuit, before anything else', () => assert.equal(verdictOf({ ...right, signal: 'a16' }).kind, 'short'))

test('a leg nobody can see: say which strip it has to be in, never that it is wrong', () => {
  for (const [end, strip] of [['short', 'd16'], ['long', 'd15'], ['resistor-2', 'c15'], ['resistor-1', 'c10'], ['signal', 'a10'], ['ground', 'a16']]) {
    const v = verdictOf({ ...right, [end]: null }); assert.equal(v.kind, 'look', end); assert.equal(v.end, end); assert.equal(clip(v.hole), clip(strip), end)
  }
})

test('a hidden leg does not hide a fault in the legs that can be seen', () => {
  const v = verdictOf({ ...right, signal: 'a9', short: null }); assert.equal(v.kind, 'move'); assert.ok(['signal', 'resistor-1'].includes(v.end), v.end)
})

test('with two legs hidden it asks for another photo instead of guessing', () => {
  const v = verdictOf({ ...right, short: null, long: null }); assert.equal(v.kind, 'blind'); assert.deepEqual(v.hidden, ['long', 'short'])
})

test('it says nothing about code: a right circuit stays right', () => assert.equal(verdictOf(right).from, undefined))

test('with several legs off it starts where the current stops, and says how many are left', () => {
  let marks = { signal: 'a20', 'resistor-1': 'e26', 'resistor-2': 'f22', long: 'j17', short: 'j14', ground: 'f11' }
  const row = hole => +hole.slice(1), stops = [[20, 26], [22, 17], [14, 11]]
  for (const [k, pair] of stops.entries()) {
    const v = verdictOf(marks); assert.equal(v.kind, 'move'); assert.deepEqual([row(v.from), row(v.to)].sort(), [...pair].sort(), `step ${k + 1}: ${v.from} to ${v.to}`); assert.equal(v.left, 2 - k)
    marks = moved(marks, v)
  }
  assert.equal(verdictOf(marks).kind, 'works')
})

test('whatever two legs are off, the first advice is about the strip where the current stops', () => {
  const good = { signal: 'a5', 'resistor-1': 'c5', 'resistor-2': 'c10', long: 'e10', short: 'e11', ground: 'a11' }; let cases = 0
  for (const [p, a] of ENDS.entries()) for (const b of ENDS.slice(p + 1)) for (const by of [2, 3]) {
    const off = h => h[0] + (+h.slice(1) + by * 6), v = verdictOf({ ...good, [a]: off(good[a]), [b]: off(good[b]) }); if (v.kind !== 'move' || !v.left) continue; cases++
    const { stopsAt } = v.d.story, strip = h => h.slice(1); assert.ok([v.from, v.to].some(h => strip(h) === strip(stopsAt)), `${a} and ${b} by ${by * 6}: stops at ${stopsAt}, advice ${v.from} to ${v.to}`)
  }
  assert.ok(cases > 12, `${cases} cases`)
})
