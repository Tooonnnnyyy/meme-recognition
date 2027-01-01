import test from 'node:test'
import assert from 'node:assert/strict'
import { storyFor, storyOn } from '../src/breadboard/photo/story.js'
import { verdictOf } from '../src/breadboard/core/checkup.js'
import { makeLens } from '../src/breadboard/photo/lens.js'
import { lessonParts } from '../src/breadboard/core/lesson-parts.js'
import { diagnose } from '../src/breadboard/core/diagnose.js'
import { lesson } from '../src/breadboard/core/lessons.js'
import { view } from './helpers/draw-board.js'

const one = lesson('first-light'), lens = makeLens({ H: view({ tilt: 0.3 }), columns: 30, boardId: 'half', rails: null, width: 960, height: 540 })
const tell = said => { const parts = lessonParts(said), d = diagnose(one, parts, { boardId: 'half' }); return { d, story: storyOn(lens, 'half', d) } }
const right = { resistor: { ends: ['c10', 'c15'] }, lamp: { ends: ['d15', 'd16'], long: 'd15' }, wires: [{ hole: 'a10', pin: '13' }, { hole: 'a16', pin: 'GND' }] }

test('on any photo the way of the current is one unbroken line from pin to pin', () => {
  const { story } = tell(right); assert.equal(story.lit, true); assert.equal(story.stopsAt, null); assert.ok(story.path.total > 200)
  story.way.forEach((s, k) => { const next = story.way[k + 1]; if (next) { assert.ok(Math.abs(next.from - s.to) < 1e-6); const a = s.points.at(-1), b = next.points[0]; assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1.5, `gap after ${s.part || s.hole}`) } })
  assert.deepEqual(story.way.filter(s => s.part).map(s => s.part), ['wire-1', 'resistor', 'lamp', 'wire-2'])
})

test('it stops at the leg that sits one hole off and points at the hole where it belongs', () => {
  const { d, story } = tell({ ...right, resistor: { ends: ['c10', 'c14'] } }); assert.equal(story.lit, false); assert.equal(story.stopsAt, 'c14'); assert.equal(story.fix.from, 'c14'); assert.equal(story.fix.to.slice(1), '15'); assert.equal(d.fix.to, story.fix.to)
  assert.ok(story.way.at(-1).under); assert.ok(story.names.some(n => n.text === 'c14' && n.tone === 'wrong') && story.names.some(n => n.text === story.fix.to && n.tone === 'right'))
})

test('a pin nobody named is taken as the right one; a wrong one never starts the current', () => {
  const unnamed = tell({ ...right, wires: [{ hole: 'a10', pin: null }, { hole: 'a16', pin: 'GND' }] }).story; assert.equal(unnamed.lit, true)
  const { story } = tell({ ...right, wires: [{ hole: 'a10', pin: 'GND' }, { hole: 'a16', pin: 'GND' }] }); assert.equal(story.lit, false); assert.deepEqual(story.way, []); assert.equal(story.path.total, 0); assert.equal(story.fix, null)
})

test('a leg nobody can see: the current waits there with a question, it is not called wrong', () => {
  const v = verdictOf({ signal: 'a10', 'resistor-1': 'c10', 'resistor-2': 'c15', long: 'd15', short: null, ground: 'a16' }), story = storyFor(lens, 'half', v)
  assert.equal(v.kind, 'look'); assert.equal(story.lit, false); assert.equal(story.ask, true); assert.equal(story.stopsAt, v.hole); assert.equal(story.fix, null)
  assert.deepEqual(story.way.filter(s => s.part).map(s => s.part), ['wire-1', 'resistor', 'lamp']); assert.equal(story.names[0].text, v.hole.slice(1)); assert.equal(story.names[0].tone, undefined)
})

test('a short circuit shows the strip that joins both wires and no lamp', () => {
  const story = storyFor(lens, 'half', verdictOf({ signal: 'a16', 'resistor-1': 'c10', 'resistor-2': 'c15', long: 'd15', short: 'd16', ground: 'b16' }))
  assert.equal(story.lit, false); assert.equal(story.short, true); assert.deepEqual(story.way.filter(s => s.part).map(s => s.part), ['wire-1', 'wire-2']); assert.ok(story.way.some(s => s.under && s.hole.endsWith('16'))); assert.ok(story.path.total > 100)
})

test('every verdict has a picture', () => {
  const ok = { signal: 'a10', 'resistor-1': 'c10', 'resistor-2': 'c15', long: 'd15', short: 'd16', ground: 'a16' }
  for (const marks of [ok, { ...ok, 'resistor-2': 'c14' }, { ...ok, long: 'd16', short: 'd15' }, { ...ok, signal: 'a11' }, { ...ok, 'resistor-2': 'd10' }, { ...ok, ground: 'j16' }, { ...ok, signal: 'a30', ground: 'j1' }]) {
    const v = verdictOf(marks), story = storyFor(lens, 'half', v); assert.ok(story.path.total > 0, JSON.stringify(marks)); assert.equal(story.lit, v.kind === 'works'); if (!story.lit && !story.short && !story.round) assert.ok(story.stopsAt, `${v.kind} ${JSON.stringify(marks)}`)
  }
})

test('a lamp that would burn is drawn as an alarm, not as a light', () => {
  const v = verdictOf({ signal: 'a20', 'resistor-1': 'b20', 'resistor-2': 'b25', long: 'd20', short: 'd21', ground: 'a21' }), story = storyFor(lens, 'half', v)
  assert.equal(story.lit, false); assert.equal(story.short, true); assert.deepEqual(story.way.filter(s => s.part).map(s => s.part), ['wire-1', 'lamp', 'wire-2']); assert.deepEqual(story.rings.map(r => [r.hole, r.tone]), [[v.from, 'wrong'], [v.to, 'right']])
  // The same board in the words of the practice page.
  const d = diagnose(one, v.d.parts, { boardId: 'half' }); assert.equal(storyOn(lens, 'half', d).lit, false)
})

test('a lamp with both legs in one strip: the current goes round without it', () => {
  const v = verdictOf({ signal: 'a20', 'resistor-1': 'c20', 'resistor-2': 'c25', long: 'd25', short: 'e25', ground: 'a25' }), story = storyFor(lens, 'half', v)
  assert.equal(story.lit, false); assert.equal(story.short, false); assert.equal(story.round, true); assert.equal(story.stopsAt, null); assert.deepEqual(story.way.filter(s => s.part).map(s => s.part), ['wire-1', 'resistor', 'wire-2']); assert.equal(story.rings[0].hole, v.from)
})

test('a lamp the wrong way round stops the current at its leg', () => {
  const v = verdictOf({ signal: 'a10', 'resistor-1': 'c10', 'resistor-2': 'c15', long: 'd16', short: 'd15', ground: 'a16' }), story = storyFor(lens, 'half', v); assert.equal(v.kind, 'turn'); assert.equal(story.stopsAt, 'd15'); assert.deepEqual(story.way.filter(s => s.part).map(s => s.part), ['wire-1', 'resistor']); assert.deepEqual(story.rings.map(r => r.hole).sort(), ['d15', 'd16'])
})

test('two rails side by side: each name stands on its own side of the two holes', () => {
  const v = verdictOf({ signal: 'a10', 'resistor-1': 'b10', 'resistor-2': 'b14', long: 'c14', short: 'B-12', ground: 'B+12' }), story = storyFor(lens, 'half', v, { nameOf: h => (h[1] === '-' ? 'blue' : h[1] === '+' ? 'red' : h) })
  assert.equal(v.reason, 'other-rail'); const [wrong, right] = ['wrong', 'right'].map(tone => story.names.find(n => n.tone === tone)); assert.deepEqual([wrong.text, right.text].sort(), ['blue', 'red'])
  const pitch = lens.pitch(...lens.place('B-12')); assert.ok(Math.abs(wrong.at[0] - right.at[0]) > 2.5 * pitch, `${wrong.at} ${right.at}`)
})
