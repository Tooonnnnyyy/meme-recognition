import test from 'node:test'
import assert from 'node:assert/strict'
import { lesson } from '../src/breadboard/core/lessons.js'
import { FAULTS, builtWrong, newFault } from '../src/breadboard/core/faults.js'
import { getBoard } from '../src/breadboard/core/board.js'
import { clipOf } from '../src/breadboard/core/circuit.js'
import { diagnose } from '../src/breadboard/core/diagnose.js'
import * as shows from '../src/breadboard/core/show.js'

const { hintOf, played, question, show, storyOf, wayOf } = shows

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

// ---- the hint beside the X-ray ----

const puzzle = n => { const fault = FAULTS[n] || newFault(n), plan = lesson(fault.lesson), parts = builtWrong(fault); return { plan, parts, d: diagnose(plan, parts) } }
const onto = (parts, id, end, hole) => parts.map(p => (p.id === id ? { ...p, ends: p.ends.map((e, k) => (k === end ? hole : e)) } : p))
// Every leg that could be put on a strip, each in a hole of it that is free.
const legsOnto = (parts, net) => { const board = getBoard('half'), used = new Set(parts.flatMap(p => p.ends)), free = board.holes.find(h => h.net === net && !used.has(h.id)); return parts.filter(p => p.type !== 'button').flatMap(p => p.ends.flatMap((e, k) => (e.startsWith('pin:') || clipOf(board, e) === net ? [] : [onto(parts, p.id, k, free.id)]))) }

test('the hint beside the X-ray is true for the fault on the screen', () => {
  const board = getBoard('half'), seen = new Set()
  for (let n = 0; n < 60; n++) {
    const { plan, parts, d } = puzzle(n), hint = hintOf(plan, parts, d), text = `puzzle ${n + 1}: ${hint}`, part = parts.find(p => p.id === d.fix.part); seen.add(hint)
    if (hint === 'hint.strip') assert.ok(legsOnto(parts, clipOf(board, d.story.stopsAt)).some(p => diagnose(plan, p).works), `${text}: no leg put on that strip helps`)
    else if (hint === 'hint.same') assert.equal(clipOf(board, part.ends[0]), clipOf(board, part.ends[1]), text)
    else if (hint === 'hint.turn') assert.equal(d.fix.kind, 'turn', text)
    else if (hint === 'hint.pin') assert.ok(d.fix.from.startsWith('pin:') && d.fix.to.startsWith('pin:'), text)
    else if (hint === 'hint.rail') assert.ok([d.fix.from, d.fix.to].every(h => board.byId.get(h).kind === 'rail'), text)
    else { assert.equal(hint, 'hint.row', text); assert.equal(d.fix.kind, 'move', text); assert.notEqual(clipOf(board, d.fix.from), clipOf(board, d.fix.to), text) }
  }
  assert.deepEqual([0, 1, 2, 5, 9, 10].map(n => { const { plan, parts, d } = puzzle(n); return hintOf(plan, parts, d) }), ['hint.strip', 'hint.same', 'hint.turn', 'hint.pin', 'hint.row', 'hint.rail'])
})

test('where the current found another way round, no strip is pointed at', () => {
  // Puzzle 10 with its resistor on the yellow strip: the lamp is always on.
  const { plan, parts } = puzzle(9), moved = onto(parts, 'resistor', 0, 'c10'), d = diagnose(plan, moved); assert.equal(d.works, false); assert.equal(storyOf(d).key, 'stops.nowhere'); assert.notEqual(hintOf(plan, moved, d), 'hint.strip')
})

test('the part that has to be moved never gets a tick', () => {
  for (let n = 0; n < 40; n++) {
    const { parts, d } = puzzle(n), way = wayOf(d, parts, d.fix), bad = way.filter(r => !r.ok), { ends } = parts.find(p => p.id === d.fix.part)
    assert.deepEqual(bad.map(r => r.part.id), [d.fix.part], `puzzle ${n + 1}`); assert.deepEqual([bad[0].from, bad[0].to].sort(), [...ends].sort(), `puzzle ${n + 1}: its two real holes`)
    // Without the answer it only tells how far the current gets.
    assert.ok(wayOf(d, parts).every(r => r.ok)); assert.deepEqual(wayOf(d, parts).map(r => r.part.id), d.story.path.map(l => l.part))
  }
})
