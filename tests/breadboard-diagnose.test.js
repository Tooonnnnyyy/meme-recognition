import test from 'node:test'
import assert from 'node:assert/strict'
import { LESSONS, lesson } from '../src/breadboard/core/lessons.js'
import { applyFix, diagnose, trace } from '../src/breadboard/core/diagnose.js'
import { getBoard } from '../src/breadboard/core/board.js'

const change = (parts, id, end, to) => parts.map(p => (p.id === id ? { ...p, ends: p.ends.map((e, k) => (k === end ? to : e)) } : p))
const first = lesson('first-light'), lights = lesson('traffic-light'), button = lesson('button')
// What a camera knows: it cannot see the Arduino end of a wire, nor which lamp leg is the long one.
const asSeen = parts => parts.map(p => ({ ...p, ends: p.ends.map(e => (e && e.startsWith('pin:') ? null : e)), ...(p.type === 'led' ? { directionKnown: false } : {}) }))

test('every lesson works when it is built as drawn', () => {
  assert.ok(LESSONS.length >= 3)
  for (const l of LESSONS) assert.equal(diagnose(l, l.parts).works, true, l.id)
})

test('the same circuit built somewhere else on the board also works', () => {
  const moved = first.parts.map(p => ({ ...p, ends: p.ends.map(e => e.replace(/^([a-e])(\d+)$/, (_, r, c) => 'jihgf'['abcde'.indexOf(r)] + (+c + 12))) }))
  assert.equal(diagnose(first, moved).works, true)
})

test('a wire one column off is found and named', () => {
  const result = diagnose(first, change(first.parts, 'ground', 0, 'a12'))
  assert.equal(result.works, false)
  assert.equal(result.steps, 1)
  assert.equal(result.fix.part, 'ground')
  assert.equal(result.fix.from, 'a12')
  assert.match(result.fix.to, /^[a-e]11$/)
  assert.equal(result.fix.reason, 'next-column')
})

test('a wire on the wrong side of the channel is explained as the other half', () => {
  const result = diagnose(first, change(first.parts, 'ground', 0, 'g11'))
  assert.equal(result.fix.part, 'ground')
  assert.match(result.fix.to, /^[a-e]11$/)
  assert.equal(result.fix.reason, 'other-half')
})

test('ground on the far rail is explained as the other side of the board', () => {
  const result = diagnose(lights, change(lights.parts, 'ground', 1, 'T-10'))
  assert.equal(result.fix.part, 'ground')
  assert.match(result.fix.to, /^B-/)
  assert.equal(result.fix.reason, 'rail-sides')
})

test('both lamp legs in one column is explained as the same clip', () => {
  const result = diagnose(first, change(change(first.parts, 'lamp', 1, 'd10'), 'ground', 0, 'a11'))
  assert.equal(result.fix.part, 'lamp')
  assert.match(result.fix.to, /^[a-e]11$/)
  assert.equal(result.fix.reason, 'same-clip')
})

test('a lamp known to be backwards is fixed by turning it round', () => {
  const parts = first.parts.map(p => (p.id === 'lamp' ? { ...p, ends: [p.ends[1], p.ends[0]], directionKnown: true } : p))
  const result = diagnose(first, parts)
  assert.deepEqual([result.fix.kind, result.fix.part], ['turn', 'lamp'])
})

test('a part that is not there is reported as missing', () => {
  const result = diagnose(first, first.parts.filter(p => p.type !== 'resistor'))
  assert.equal(result.works, false)
  assert.deepEqual(result.missing, [{ type: 'resistor', count: 1 }])
})

test('what the camera cannot see becomes something to check by eye', () => {
  const result = diagnose(first, asSeen(first.parts))
  assert.equal(result.works, true)
  assert.deepEqual(result.check.filter(c => c.kind === 'pin').map(c => [c.part, c.pin]).sort(), [['ground', 'GND'], ['signal', '13']])
  assert.deepEqual(result.check.filter(c => c.kind === 'long-leg'), [{ kind: 'long-leg', part: 'lamp', hole: first.parts.find(p => p.id === 'lamp').ends[0] }])
})

test('a mistake is still found when the Arduino ends and lamp direction are unknown', () => {
  const result = diagnose(lights, asSeen(change(lights.parts, 'yellow-signal', 1, 'a11')))
  assert.equal(result.works, false)
  assert.equal(result.steps, 1)
  assert.equal(result.fix.reason, 'next-column')
  assert.ok(diagnose(lights, applyFix(asSeen(change(lights.parts, 'yellow-signal', 1, 'a11')), result.fix)).works)
})

test('the story follows the current from the pin to the place where it stops', () => {
  const { story } = diagnose(first, change(first.parts, 'ground', 0, 'a12'))
  assert.deepEqual(story.path.map(s => s.part), ['signal', 'resistor', 'lamp'])
  assert.equal(story.stopsAt, 'e11')
})

test('any single leg moved by one column is repaired in one step', () => {
  const board = getBoard('half')
  for (const l of LESSONS) for (const part of l.parts) part.ends.forEach((end, k) => {
    if (part.type === 'button') return
    for (const by of [-1, 1]) {
      const to = end.replace(/^([a-j])(\d+)$/, (_, r, c) => r + (+c + by))
      if (to === end || !board.byId.has(to) || l.parts.some(p => p.ends.includes(to))) continue
      const broken = change(l.parts, part.id, k, to), result = diagnose(l, broken)
      if (result.works) continue
      assert.equal(result.steps, 1, `${l.id} ${part.id} ${end} -> ${to}`)
      assert.ok(diagnose(l, applyFix(broken, result.fix)).works, `${l.id} ${part.id} ${end} -> ${to}: ${JSON.stringify(result.fix)}`)
    }
  })
})

test('two mistakes are repaired one after the other', () => {
  let parts = change(change(button.parts, 'feed', 1, 'a9'), 'back', 0, 'a19')
  let result = diagnose(button, parts)
  assert.equal(result.steps, 2)
  for (let k = 0; k < 2; k++) { parts = applyFix(parts, result.fix); result = diagnose(button, parts) }
  assert.equal(result.works, true)
})

test('a fix never points at a hole that is already taken', () => {
  const parts = change(first.parts, 'ground', 0, 'a12')
  const { fix } = diagnose(first, parts)
  assert.ok(!parts.some(p => p.ends.includes(fix.to)))
})

test('a wire in the wrong Arduino pin is sent to the right one', () => {
  const broken = change(first.parts, 'signal', 0, 'pin:12'), result = diagnose(first, broken)
  assert.deepEqual([result.fix.part, result.fix.from, result.fix.to, result.fix.reason], ['signal', 'pin:12', 'pin:13', 'wrong-pin'])
  assert.ok(diagnose(first, applyFix(broken, result.fix)).works)
})

test('moving a wire is preferred to bending the legs of a lamp', () => {
  const result = diagnose(button, change(button.parts, 'back', 0, 'a19'))
  assert.equal(result.fix.part, 'back')
})

// The camera sees where each wire end goes in, not which two ends are one wire.
const loosen = parts => parts.flatMap(p => (p.type !== 'wire' ? [p] : p.ends.filter(e => !e.startsWith('pin:')).map(e => ({ id: `${p.id}@${e}`, type: 'wire', ends: [null, e] }))))

test('wire ends are joined in the way that makes sense for the lesson, and a person is asked to check it', () => {
  const result = diagnose(button, loosen(button.parts))
  assert.ok(result.works)
  const pairs = result.check.filter(c => c.kind === 'pair').map(c => [...c.holes].sort().join(' ')).sort()
  assert.deepEqual(pairs, ['B+8 a10', 'B-16 a18'])
  assert.deepEqual(result.check.filter(c => c.kind === 'pin').map(c => `${c.hole} ${c.pin}`).sort(), ['B+1 5V', 'B-2 GND'])
})

test('a wire one column off is still found when no two ends are known to belong together', () => {
  const result = diagnose(button, loosen(change(button.parts, 'back', 0, 'a19')))
  assert.equal(result.works, false)
  assert.deepEqual([result.fix.from, result.fix.to, result.fix.reason], ['a19', 'a18', 'next-column'])
})

test('each lamp of a bigger circuit has its own way for the current', () => {
  const way = trace(lights.parts, 'yellow-lamp', { high: ['12'] })
  assert.deepEqual(way.legs.map(l => l.part), ['yellow-signal', 'yellow-lamp', 'yellow-resistor', 'ground'])
  assert.equal(way.stopsAt, null)
  assert.equal(trace(button.parts, 'lamp', { high: [], pressed: [] }).stopsAt !== null, true)
  assert.equal(trace(button.parts, 'lamp', { high: [], pressed: ['button'] }).stopsAt, null)
})

test('a lamp the wrong way round and a wire off as well: two short repairs, not a stretched lamp', () => {
  let parts = change(first.parts, 'signal', 1, 'a4'); parts = parts.map(p => (p.type === 'led' ? { ...p, ends: [p.ends[1], p.ends[0]] } : p))
  const kinds = []; for (let k = 0; k < 3; k++) { const d = diagnose(first, parts); if (d.works) break; kinds.push(d.fix.kind); parts = applyFix(parts, d.fix) }
  assert.deepEqual(kinds.sort(), ['move', 'turn']); assert.ok(diagnose(first, parts).works)
})

test('a lamp straight on the pin is a fault with a way out, and nobody is led through it', () => {
  // The wire to ground sits in the row of the lamp's short leg, the resistor hangs loose.
  let parts = first.parts.map(p => (p.id === 'signal' ? { ...p, ends: ['pin:13', 'a10'] } : p)); const d = diagnose(first, parts); assert.equal(d.works, false); assert.ok(d.fix)
  parts = applyFix(parts, d.fix); assert.ok(diagnose(first, parts).works, JSON.stringify(d.fix))
})

test('two faults that hide each other still have a first step, and it ends well', () => {
  // The button is passed by and something else is off too: neither repair alone makes anything better.
  for (const [feed, lamp, resistor, back] of [['a12', ['e18', 'e17'], ['c12', 'c17'], 'a18'], ['a10', ['e17', 'e18'], ['c10', 'c16'], 'a20'], ['a10', ['e17', 'e18'], ['c9', 'c16'], 'a18']]) {
    let parts = button.parts.map(p => ({ ...p, ends: p.id === 'feed' ? ['B+8', feed] : p.id === 'lamp' ? lamp : p.id === 'resistor' ? resistor : p.id === 'back' ? [back, 'B-16'] : p.ends })), n = 0
    for (; n < 6; n++) { const d = diagnose(button, parts); if (d.works) break; assert.ok(d.fix, `no advice after ${n} steps: ${JSON.stringify(parts.map(p => p.ends))}`); parts = applyFix(parts, d.fix) }
    assert.ok(n < 5 && diagnose(button, parts).works, `${n} steps`)
  }
})
