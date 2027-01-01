import test from 'node:test'
import assert from 'node:assert/strict'
import { ENDS, alarmOf, asMarked, moved, railInDoubt, verdictOf } from '../src/breadboard/core/checkup.js'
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

test('with two legs hidden that should meet it asks for another photo instead of guessing', () => {
  const v = verdictOf({ ...right, 'resistor-2': null, long: null }); assert.equal(v.kind, 'blind'); assert.deepEqual(v.hidden, ['resistor-2', 'long'])
})

// Follows the advice to its end; what the page calls each step on the way.
const upTo = (marks, options) => { const kinds = []; let v = verdictOf(marks, options); for (let n = 0; n < 9 && !['works', 'look', 'blind', 'lost'].includes(v.kind); n++) { kinds.push(v.kind); marks = moved(marks, v); v = verdictOf(marks, options) } return [...kinds, v.kind] }

test('the lamp straight between the pin and ground: out with the cable first, then one leg to move', () => {
  const m = { signal: 'a20', 'resistor-1': 'b20', 'resistor-2': 'b25', long: 'd20', short: 'd21', ground: 'a21' }, v = verdictOf(m)
  assert.equal(v.kind, 'burn'); assert.ok(v.from && v.to && v.end); const way = upTo(m); assert.equal(way.at(-1), 'works'); assert.ok(!way.slice(1).includes('burn') && !way.slice(1).includes('short'), way.join())
})

test('a short circuit also says what to move once the cable is out', () => {
  const m = { ...right, signal: 'a16', ground: 'b16' }, v = verdictOf(m); assert.equal(v.kind, 'short'); assert.deepEqual([v.end, v.from, clip(v.to)], ['signal', 'a16', clip('a10')]); assert.deepEqual(upTo(m), ['short', 'works'])
})

test('a short circuit is said first, also when no single leg can be named', () => {
  const heap = { signal: 'B-3', 'resistor-1': 'B-37', 'resistor-2': 'B-6', long: 'B-15', short: 'B+4', ground: 'B-18' }, v = verdictOf(heap, { boardId: 'full' }); assert.deepEqual([v.kind, v.alarm], ['lost', 'short'])
  const one = verdictOf({ ...heap, short: 'c4' }, { boardId: 'full' }); assert.deepEqual([one.kind, one.step], ['short', 'move'], 'one leg in a row is enough to start from')
  const half = verdictOf({ signal: 'B+3', 'resistor-1': 'T-2', 'resistor-2': null, long: null, short: null, ground: 'B+4' }); assert.deepEqual([half.kind, half.alarm], ['blind', 'short'])
  assert.equal(verdictOf({ ...right, 'resistor-2': null, long: null }).alarm, null)
})

test('what may burn comes first, whatever else there is to say', () => {
  assert.equal(alarmOf(verdictOf({ ...right, signal: 'a16', ground: 'b16' })), 'short'); assert.equal(alarmOf(verdictOf({ signal: 'a20', 'resistor-1': 'b20', 'resistor-2': 'b25', long: 'd20', short: 'd21', ground: 'a21' })), 'burn')
  assert.equal(alarmOf(verdictOf({ signal: 'B-3', 'resistor-1': 'B-37', 'resistor-2': 'B-6', long: 'B-15', short: 'B+4', ground: 'B-18' }, { boardId: 'full' })), 'short')
  for (const calm of [right, { ...right, 'resistor-2': 'c14' }, { ...right, long: 'd16', short: 'd15' }, { ...right, short: null }]) assert.equal(alarmOf(verdictOf(calm)), null); assert.equal(alarmOf(null), null)
})

test('a guess about a hidden leg is never told as a fact', () => {
  // The long leg is under the lamp; only the wire from the pin is off, by one row.
  const v = verdictOf({ signal: 'a19', 'resistor-1': 'c20', 'resistor-2': 'c25', long: null, short: 'd26', ground: 'a26' }); assert.deepEqual([v.kind, v.end, v.to], ['move', 'signal', 'a20']); assert.deepEqual(v.assume.map(a => [a.end, clip(a.hole)]), [['long', clip('a25')]])
  // Nobody has seen where the wire to GND goes: no word of a short circuit.
  const w = verdictOf({ signal: 'a20', 'resistor-1': 'c20', 'resistor-2': 'c25', long: 'd25', short: 'e25', ground: null }); assert.equal(w.kind, 'move'); assert.ok(['long', 'short', 'resistor-2'].includes(w.end))
  assert.deepEqual(verdictOf(right).assume, [])
})

test('both legs of the lamp are under it: each has its strip, one after the other', () => {
  const v = verdictOf({ ...right, long: null, short: null }); assert.deepEqual([v.kind, v.end, clip(v.hole), v.more], ['look', 'long', clip('a15'), 1])
  const w = verdictOf({ ...right, long: v.hole, short: null }); assert.deepEqual([w.kind, w.end, clip(w.hole), w.more], ['look', 'short', clip('a16'), 0]); assert.equal(verdictOf({ ...right, long: v.hole, short: w.hole }).kind, 'works')
})

test('a part with both legs in one row is named, not "more than one leg"', () => {
  const v = verdictOf({ signal: 'a20', 'resistor-1': 'c20', 'resistor-2': 'c25', long: 'd25', short: 'e25', ground: 'a25' }); assert.equal(v.kind, 'move'); assert.equal(v.reason, 'same-clip'); assert.equal(v.d.fix.part, 'lamp')
  // The resistor lies in one row: the lamp gets everything. The wire comes off first, so that nothing burns meanwhile.
  const m = { signal: 'a10', 'resistor-1': 'c10', 'resistor-2': 'd10', long: 'e10', short: 'e11', ground: 'a11' }; assert.deepEqual(upTo(m), ['burn', 'move', 'works']); assert.equal(verdictOf(m).end, 'signal')
})

test('from the blue rail on one side to the blue rail on the other: two sides, not two colours', () => {
  const m = { signal: 'a10', 'resistor-1': 'b10', 'resistor-2': 'b14', long: 'c14', short: 'B-12', ground: 'T-3' }, v = verdictOf(m); assert.equal(v.kind, 'move'); assert.equal(v.reason, 'rail-sides')
  assert.equal(verdictOf({ ...m, ground: 'B+3' }).reason, 'other-rail')
})

test('a long board may have rails that are cut in the middle: the page asks, and then knows better', () => {
  const m = { signal: 'a40', 'resistor-1': 'c40', 'resistor-2': 'c45', long: 'd45', short: 'B-38', ground: 'B-3' }
  assert.equal(verdictOf(m, { boardId: 'full' }).kind, 'works'); assert.equal(railInDoubt(m, 'full'), 'B-')
  const v = verdictOf(m, { boardId: 'split' }); assert.equal(v.kind, 'move'); assert.equal(v.reason, 'rail-gap'); assert.equal(verdictOf(moved(m, v), { boardId: 'split' }).kind, 'works')
  // Nothing to ask when both legs are in one half, on a short board, or once it is known.
  assert.equal(railInDoubt({ ...m, ground: 'B-30' }, 'full'), null); assert.equal(railInDoubt({ ...m, ground: 'T-3' }, 'full'), null); assert.equal(railInDoubt({ ...right, short: 'B-24', ground: 'B-3' }, 'half'), null); assert.equal(railInDoubt(m, 'split'), null)
})

test('there is always a next step, whatever a person marks', () => {
  const holes = ['a', 'c', 'e', 'f', 'h', 'j'].flatMap(r => [8, 9, 10, 11, 12].map(c => r + c)).concat(['B-4', 'B+4', 'T-9', 'T+9']); let seed = 5; const pick = n => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n }
  for (let n = 0; n < 400; n++) { const m = {}; for (const e of ENDS) { let h; do { h = holes[pick(holes.length)] } while (Object.values(m).includes(h)); m[e] = h } assert.equal(upTo(m).at(-1), 'works', JSON.stringify(m)) }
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

test('a lamp that is the wrong way round and has one leg nobody can see: the hidden leg keeps its own name', () => {
  for (const hidden of ['long', 'short']) {
    const marks = { signal: 'a10', 'resistor-1': 'b10', 'resistor-2': 'b15', long: 'd20', short: 'd15', ground: 'e20', [hidden]: null }, v = verdictOf(marks)
    assert.equal(v.step, 'turn'); assert.deepEqual(v.assume.map(a => a.end), [hidden]); assert.equal(v.assume[0].hole.slice(1), hidden === 'long' ? '20' : '15')
    assert.ok(v.d.parts.find(p => p.type === 'led').ends.every(Boolean), 'both legs of the lamp have a place on the drawing'); assert.deepEqual(v.shown, hidden === 'long' ? { end: 'short', hole: 'd15' } : { end: 'long', hole: 'd20' })
    const after = verdictOf(moved(marks, v)); assert.equal(after.kind, 'look'); assert.equal(after.end, hidden === 'long' ? 'short' : 'long')
  }
})

test('whatever was marked, the leg to move is one that somebody has seen, and only hidden legs are assumed', () => {
  let seed = 9; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, pick = a => a[Math.floor(rnd() * a.length)], holes = getBoard('half').holes.map(h => h.id)
  for (let n = 0; n < 1500; n++) {
    const marks = Object.fromEntries(ENDS.map(e => [e, rnd() < 0.2 ? null : pick(holes)])), legsKnown = rnd() < 0.7; if (new Set(Object.values(marks)).size < 6 - Object.values(marks).filter(h => !h).length + (Object.values(marks).includes(null) ? 1 : 0)) continue
    const v = verdictOf(marks, { legsKnown }); for (const a of v.assume || []) assert.equal(marks[a.end], null, JSON.stringify(marks)); if (v.step) { assert.ok(v.shown.hole); assert.equal(marks[v.shown.end], v.shown.hole, JSON.stringify(marks)) } if (v.step === 'move') assert.equal(v.shown.hole, v.from)
    if (v.d) assert.ok(v.d.parts.find(p => p.type === 'led').ends.every(Boolean), JSON.stringify(marks))
  }
})

// What the page does with an answer: it plays a move on the screen, or writes down where a hidden leg is.
const played = (marks, options) => {
  const kinds = []; let steps = []
  for (let n = 0; n < 12; n++) {
    const v = asMarked(verdictOf(steps.reduce(moved, marks), options), steps); kinds.push(v.kind); if (['works', 'blind', 'lost'].includes(v.kind)) break
    if (v.kind === 'look') { assert.equal(marks[v.end], null, `${v.end} was seen in ${marks[v.end]}`); marks = { ...marks, [v.end]: v.hole } } else steps = [...steps, v]
  }
  return kinds
}

test('the lamp is the wrong way round and one leg of it is out of sight: "it is there" ends it', () => {
  const back = { signal: 'a10', 'resistor-1': 'b10', 'resistor-2': 'b15', long: 'd20', short: 'd15', ground: 'e20' }
  for (const hidden of ['long', 'short']) assert.deepEqual(played({ ...back, [hidden]: null }), ['turn', 'look', 'works'], hidden)
  assert.deepEqual(played(back), ['turn', 'works'])
})

test('after the lamp was turned on the screen, a leg still goes by the name it was marked with', () => {
  const marks = { signal: 'e11', 'resistor-1': 'd9', 'resistor-2': 'c10', long: 'T+6', short: 'b11', ground: 'd10' }, first = verdictOf(marks); assert.equal(first.step, 'turn')
  const then = verdictOf(moved(marks, first)); assert.deepEqual([then.step, then.end, then.from], ['move', 'short', 'T+6'], 'on the real board the lamp has been turned by then: its short leg is the one to move')
  const said = asMarked(then, [first]); assert.equal(said.end, 'short'); assert.deepEqual(said.shown, { end: 'long', hole: 'T+6' }, '"it is not there" asks again for the leg that was marked there')
  assert.equal(asMarked(null, [first]), null); assert.deepEqual(asMarked(first, []), first)
})

test('wherever a circuit stands, hidden legs and a lamp the wrong way round come to an end', () => {
  const rows = ['a', 'b', 'c', 'd', 'e'], other = ['f', 'g', 'h', 'i', 'j']; let seed = 3, n = 0; const pick = k => { seed = seed * 48271 % 2147483647; return seed % k }
  while (n < 300) {
    const half = pick(2) ? rows : other, c = [0, 1, 2, 3].map(() => 1 + pick(30)); if (new Set(c).size < 4) continue
    const [p, q, r] = c, used = new Set(), at = col => { let h; do h = half[pick(5)] + col; while (used.has(h)); used.add(h); return h }, good = { signal: at(p), 'resistor-1': at(p), 'resistor-2': at(q), long: at(q), short: at(r), ground: at(r) }
    const marks = { ...good, long: good.short, short: good.long, [ENDS[pick(6)]]: null }, kinds = played(marks); n++; assert.equal(kinds.at(-1), 'works', `${JSON.stringify(marks)}: ${kinds.join()}`)
  }
})

test('step after step, no part is left stretched further than its legs reach', () => {
  const on = getBoard('full'), span = (m, a, b) => { const [p, q] = [a, b].map(e => on.byId.get(m[e])); return Math.hypot(p.u - q.u, p.v - q.v) }
  for (const gap of [2, 9, 14, 19, 25, 31, 40]) for (const lampFirst of [true, false]) {
    const r = (lampFirst ? 6 : 10) + gap, marks = lampFirst ? { signal: 'a5', long: 'b5', short: 'b6', 'resistor-1': `b${r}`, 'resistor-2': `b${r + 5}`, ground: `a${r + 5}` } : { signal: 'a5', 'resistor-1': 'b5', 'resistor-2': 'b10', long: `c${r}`, short: `c${r + 1}`, ground: `a${r + 1}` }
    const way = []; let now = marks, v; for (let n = 0; n < 8; n++) { v = verdictOf(now, { boardId: 'full', before: marks }); if (!v.step) break; way.push(`${v.end} ${v.from} to ${v.to}`); now = moved(now, v) }
    const what = `${lampFirst ? 'lamp' : 'resistor'} first, ${gap} rows apart: ${way.join(', ')}`; assert.equal(v.kind, 'works', what); assert.ok(way.length < 4, what)
    assert.ok(span(now, 'resistor-1', 'resistor-2') <= 18, `the resistor spans ${span(now, 'resistor-1', 'resistor-2')}; ${what}`); assert.ok(span(now, 'long', 'short') <= 8, `the lamp spans ${span(now, 'long', 'short')}; ${what}`)
  }
  // What somebody marked that way is that way: a long way from leg to leg is no fault by itself.
  const wide = { signal: 'a5', 'resistor-1': 'b5', 'resistor-2': 'b30', long: 'c30', short: 'c31', ground: 'a31' }; assert.equal(verdictOf(wide, { boardId: 'full', before: wide }).kind, 'works')
})

test('a hidden leg that shares a rail of a long board: is that rail cut? It may sit in the other half', () => {
  const m = { signal: 'a40', 'resistor-1': 'c40', 'resistor-2': 'c45', long: 'd45', short: 'B-38', ground: null }; assert.equal(railInDoubt(m, 'full'), 'B-')
  // Nothing to ask where the hidden leg belongs in a row, or on a short board.
  assert.equal(railInDoubt({ ...m, signal: null, ground: 'B-40' }, 'full'), null); assert.equal(railInDoubt({ signal: 'a10', 'resistor-1': 'c10', 'resistor-2': 'c15', long: 'd15', short: 'B-14', ground: null }, 'half'), null)
  assert.equal(clipOf(getBoard('split'), verdictOf(m, { boardId: 'split' }).hole), clipOf(getBoard('split'), 'B-38'), 'once it is known to be cut, only the half with the other leg will do')
})
