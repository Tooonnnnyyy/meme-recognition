import test from 'node:test'
import assert from 'node:assert/strict'
import { lesson } from '../src/breadboard/core/lessons.js'
import { FAULTS, builtWrong } from '../src/breadboard/core/faults.js'
import { diagnose } from '../src/breadboard/core/diagnose.js'
import { played, question, show, storyOf } from '../src/breadboard/core/show.js'

const first = lesson('first-light'), lights = lesson('traffic-light'), button = lesson('button'), fault = id => FAULTS.find(f => f.id === id)
const see = (l, parts, state) => { const d = diagnose(l, parts); return { d, view: show({ parts, d, state: state || d.story.state }) } }

test('a right circuit with its pin on: lamp on, current all the way round, three clips in use', () => {
  const { view } = see(first, first.parts, { high: ['13'] })
  assert.deepEqual(view.lamps, { lamp: 1 }); assert.equal(view.flows.length, 1); assert.equal(view.flows[0].stopsAt, null)
  assert.deepEqual(view.nets.map(n => n.net).sort(), ['bottom:10', 'bottom:11', 'bottom:5']); assert.ok(view.nets.every(n => n.live))
})

test('a right circuit with its pin off: nothing moves', () => {
  const { view } = see(first, first.parts, { high: [] }); assert.deepEqual(view.lamps, { lamp: 0 }); assert.deepEqual(view.flows, []); assert.deepEqual(view.nets, [])
})

test('a broken circuit: the current ends where it really ends, and the clip of the wrong leg shows too', () => {
  const { view } = see(first, builtWrong(fault('one-off')))
  assert.equal(view.flows[0].stopsAt, 'e11'); assert.deepEqual(view.nets.filter(n => !n.live).map(n => n.net), ['bottom:12'])
  assert.deepEqual(view.nets.filter(n => n.live).map(n => n.net).sort(), ['bottom:10', 'bottom:11', 'bottom:5'])
})

test('the other lamps of a broken circuit still show their current', () => {
  const { view } = see(lights, builtWrong(fault('yellow-off')), { high: ['11', '12'] })
  assert.equal(view.lamps['green-lamp'], 1); assert.equal(view.lamps['yellow-lamp'], 0); assert.equal(view.flows.length, 2)
  assert.deepEqual(view.flows.map(f => f.stopsAt === null).sort(), [false, true])
})

test('a pressed button passes current on', () => {
  assert.equal(see(button, button.parts, { high: [], pressed: ['button'] }).view.lamps.lamp, 1)
  assert.equal(see(button, button.parts, { high: [], pressed: [] }).view.lamps.lamp, 0)
})

test('the question names what a person would notice', () => {
  const ask = id => { const f = fault(id), l = lesson(f.lesson), parts = builtWrong(f); return question(l, parts) }
  assert.deepEqual(ask('one-off'), { key: 'ask.one' })
  assert.deepEqual(ask('wrong-rail'), { key: 'ask.all' })
  assert.deepEqual(ask('yellow-off'), { key: 'ask.color', color: 'yellow' })
  assert.deepEqual(ask('button-skipped'), { key: 'ask.button' })
  assert.deepEqual(question(button, button.parts.map(p => (p.id === 'feed' ? { ...p, ends: ['B+8', 'a12'] } : p))), { key: 'ask.always' })
})

test('the story says where the current stops, or that it never starts', () => {
  const tell = id => { const f = fault(id); return storyOf(diagnose(lesson(f.lesson), builtWrong(f))) }
  assert.deepEqual(tell('one-off'), { key: 'stops.at', hole: 'e11' })
  assert.deepEqual(tell('wrong-pin'), { key: 'stops.start', pin: '13' })
  assert.deepEqual(tell('backwards'), { key: 'stops.at', hole: 'c10' })
})

test('a lamp straight on the pin is an alarm, not a success', () => {
  const parts = first.parts.map(p => (p.id === 'signal' ? { ...p, ends: ['pin:13', 'a10'] } : p)), { d, view } = see(first, parts, { high: ['13'] }); assert.equal(d.works, false); assert.equal(view.burn, true); assert.equal(view.short, false)
  assert.equal(see(first, first.parts, { high: ['13'] }).view.burn, false)
})

test('a lamp that nobody switches stays on in the picture; lamps that take turns and a button keep changing', () => {
  assert.deepEqual(played(first).map(c => c.high), [['13']]); assert.equal(played(lights).length, 3); assert.deepEqual(played(button).map(c => c.pressed), [['button'], []])
})
