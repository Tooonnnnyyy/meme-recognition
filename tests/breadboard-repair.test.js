import test from 'node:test'
import assert from 'node:assert/strict'
import { repairOf } from '../src/breadboard/core/repair.js'
import { clipOf, simulate } from '../src/breadboard/core/circuit.js'
import { getBoard } from '../src/breadboard/core/board.js'

const ENDS = ['signal', 'resistor-1', 'resistor-2', 'long', 'short', 'ground'], board = getBoard('half'), strip = hole => clipOf(board, hole)
// What really happens on the board, by the laws of electricity: lit, dark, short or burn.
function really(m) {
  const parts = [{ id: 'a', type: 'wire', ends: ['pin:13', m.signal] }, { id: 'b', type: 'wire', ends: ['pin:GND', m.ground] }, { id: 'r', type: 'resistor', ohms: 220, ends: [m['resistor-1'], m['resistor-2']] }, { id: 'l', type: 'led', ends: [m.long, m.short] }]
  const s = simulate({ parts, high: ['13'] }); return s.shortFrom.includes('13') ? 'short' : s.lamps.l.state === 'overloaded' ? 'burn' : s.lamps.l.state
}
const follow = (m, move) => (move.kind === 'turn' ? { ...m, long: m.short, short: m.long } : { ...m, [move.end]: move.to })
const near = (a, b) => { const p = board.byId.get(a), q = board.byId.get(b); return Math.hypot(p.u - q.u, p.v - q.v) }

// Circuits as people build them: either part first, on either side of the groove, some wires in the rails.
const GOOD = [
  { signal: 'a10', 'resistor-1': 'c10', 'resistor-2': 'c15', long: 'd15', short: 'd16', ground: 'a16' },
  { signal: 'j5', long: 'h5', short: 'h6', 'resistor-1': 'g6', 'resistor-2': 'g11', ground: 'j11' },
  { signal: 'a20', 'resistor-1': 'e20', 'resistor-2': 'f20', long: 'h20', short: 'h21', ground: 'j21' },
  { signal: 'b8', 'resistor-1': 'd8', 'resistor-2': 'd12', long: 'e12', short: 'f12', ground: 'i12' },
  { signal: 'a10', 'resistor-1': 'b10', 'resistor-2': 'b14', long: 'c14', short: 'B-12', ground: 'B-3' },
]
let seed = 11; const pick = n => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n }

test('a circuit that works needs nothing, and one that needs nothing works', () => {
  for (const m of GOOD) { assert.equal(really(m), 'lit'); assert.deepEqual(repairOf(m).moves, []) }
  const strips = board.holes.filter(h => h.kind === 'strip' && h.column > 9 && h.column < 15).map(h => h.id); let lit = 0
  for (let n = 0; n < 1500; n++) { const m = {}; for (const e of ENDS) { let h; do { h = strips[pick(strips.length)] } while (Object.values(m).includes(h)); m[e] = h } const works = really(m) === 'lit'; lit += works; assert.equal(repairOf(m).moves.length === 0, works, JSON.stringify(m)) }
  assert.ok(lit >= 3, `${lit} of them light up by chance`)
})

test('whatever legs are off: never more steps than legs, every step safe, and then it lights up', () => {
  let boards = 0, unsafe = 0
  for (const good of GOOD) for (let n = 0; n < 120; n++) {
    const wrong = new Set(); while (wrong.size < 1 + n % 3) wrong.add(ENDS[pick(6)])
    let m = { ...good }; for (const e of wrong) { const h = board.byId.get(m[e]); if (h.kind !== 'strip') continue; const by = [-3, -2, -1, 1, 2, 3][pick(6)], to = `${h.row}${Math.max(1, Math.min(30, h.column + by))}`; if (!Object.values(m).includes(to)) m[e] = to }
    if (n % 7 === 0) m = { ...m, long: m.short, short: m.long }
    const { moves } = repairOf(m), what = `${JSON.stringify(m)} ${JSON.stringify(moves)}`; boards++
    assert.ok(moves.length <= wrong.size + (n % 7 === 0), what)
    for (const [k, move] of moves.entries()) {
      const before = really(m); if (move.kind === 'move') { assert.equal(m[move.end], move.from, what); assert.ok(!Object.values(m).includes(move.to), `${what}: ${move.to} is taken`) }
      m = follow(m, move); const now = really(m); if (k < moves.length - 1 && ['short', 'burn'].includes(now) && !['short', 'burn'].includes(before)) unsafe++
    }
    assert.equal(really(m), 'lit', what); assert.ok(near(m.long, m.short) <= Math.max(4.7, near(good.long, good.short)) + 4, what)
  }
  assert.ok(boards > 500); assert.equal(unsafe, 0, `${unsafe} of ${boards} plans pass through a state that can burn the lamp`)
})

test('the step a teacher would name: the wire before the lamp, the short way before the long one', () => {
  const [good] = GOOD
  assert.deepEqual(repairOf({ ...good, signal: 'a9' }).moves.map(m => [m.end, m.from, m.to]), [['signal', 'a9', 'a10']])
  assert.deepEqual(repairOf({ ...good, 'resistor-2': 'c14' }).moves.map(m => [m.end, m.to]), [['resistor-2', 'c15']])
  assert.deepEqual(repairOf({ signal: 'a26', 'resistor-1': 'e26', 'resistor-2': 'f27', long: 'j26', short: 'j25', ground: 'f25' }).moves.map(m => [m.end, m.from, m.to]), [['resistor-2', 'f27', 'f26']])
})

test('a lamp the wrong way round is turned, also when a wire is off as well', () => {
  const [good] = GOOD, back = { ...good, long: good.short, short: good.long }
  assert.deepEqual(repairOf(back).moves.map(m => m.kind), ['turn'])
  const both = repairOf({ ...back, signal: 'a9' }).moves; assert.deepEqual(both.map(m => m.kind).sort(), ['move', 'turn']); assert.equal(both.find(m => m.kind === 'move').to, 'a10')
})

test('both legs of a part in one row: one of them moves to another row', () => {
  const flat = { signal: 'a20', 'resistor-1': 'c20', 'resistor-2': 'c25', long: 'd25', short: 'e25', ground: 'a25' }, { moves } = repairOf(flat); assert.ok(moves.length <= 2); assert.ok(['long', 'short'].includes(moves[0].end), JSON.stringify(moves)); assert.notEqual(strip(moves[0].to), strip('d25'))
  const { moves: all } = repairOf({ signal: 'a20', 'resistor-1': 'b20', 'resistor-2': 'e20', long: 'b25', short: 'e25', ground: 'a25' }); assert.ok(all.length <= 3); assert.ok(all.length)
})

test('the lamp is never left on the pin without the resistor on the way to the answer', () => {
  let m = { signal: 'a20', long: 'd20', short: 'd21', 'resistor-1': 'b20', 'resistor-2': 'b25', ground: 'a26' }; const { moves } = repairOf(m); assert.equal(moves.length, 2)
  for (const move of moves) { m = follow(m, move); assert.notEqual(really(m), 'burn') } assert.equal(really(m), 'lit')
})

test('when turning the lamp first would put it straight on the pin, its leg is moved first and the lamp is turned after that', () => {
  let m = { signal: 'T-20', 'resistor-1': 'T-24', 'resistor-2': 'b6', long: 'd8', short: 'T-17', ground: 'e8' }; const { moves } = repairOf(m)
  assert.deepEqual(moves.map(s => s.kind), ['move', 'turn']); assert.equal(moves[0].from, m[moves[0].end])
  for (const move of moves) { m = follow(m, move); assert.ok(!['burn', 'short'].includes(really(m)), JSON.stringify(moves)) } assert.equal(really(m), 'lit')
})

test('a leg nobody can see counts as right until somebody looks, and it is said where it has to be', () => {
  const [good] = GOOD
  for (const end of ENDS) { const { moves, look } = repairOf({ ...good, [end]: null }); assert.deepEqual(moves, [], end); assert.deepEqual(look.map(l => l.end), [end]); assert.equal(strip(look[0].hole), strip(good[end]), end); assert.ok(!Object.values(good).includes(look[0].hole) || look[0].hole === good[end]) }
  // The long leg is under the lamp, the wire from the pin is one row off: the wire is what moves, and only to its own row.
  const v = repairOf({ signal: 'a19', 'resistor-1': 'c20', 'resistor-2': 'c25', long: null, short: 'd26', ground: 'a26' }); assert.deepEqual(v.moves.map(x => [x.end, x.to]), [['signal', 'a20']]); assert.equal(strip(v.look[0].hole), strip('a25'))
  // Both legs of the lamp are hidden under it: each has its row.
  const both = repairOf({ ...good, long: null, short: null }); assert.deepEqual(both.moves, []); assert.deepEqual(both.look.map(l => [l.end, strip(l.hole)]), [['long', strip('a15')], ['short', strip('a16')]])
  // Two legs that should meet and both are hidden: nothing can be said about that row.
  assert.equal(repairOf({ ...good, 'resistor-2': null, long: null, 'resistor-1': null }), null)
})

test('following the advice never makes a board worse when one leg is off and another one is hidden', () => {
  let boards = 0, right = 0
  for (const good of GOOD.slice(0, 2)) for (const wrong of ENDS) for (const by of [-1, 1]) for (const hidden of ENDS) {
    if (hidden === wrong) continue; const real = { ...good, [wrong]: good[wrong][0] + (+good[wrong].slice(1) + by) }; if (new Set(Object.values(real)).size < 6 || really(real) === 'lit') continue; boards++
    let m = { ...real, [hidden]: null }; const { moves, look } = repairOf(m); for (const move of moves) m = follow(m, move)
    // The person looks: is the hidden leg where it has to be? If not, it is marked and the page thinks again.
    if (strip(look[0].hole) !== strip(real[hidden])) { let now = { ...m, [hidden]: real[hidden] }; for (const move of repairOf(now).moves) now = follow(now, move); m = now } else m = { ...m, [hidden]: real[hidden] }
    if (really(m) === 'lit') right++
  }
  assert.ok(boards > 90, `${boards} boards`); assert.equal(right, boards)
})

test('when nobody can tell the legs of the lamp apart, neither is moved for that: one of them has to be the long one', () => {
  const [good] = GOOD, back = { ...good, long: good.short, short: good.long }
  for (const m of [good, back]) { const r = repairOf(m, { legsKnown: false }); assert.deepEqual(r.moves, []); assert.equal(r.longLeg, 'd15') }
  const r = repairOf({ ...back, ground: 'a17' }, { legsKnown: false }); assert.deepEqual(r.moves.map(x => [x.end, x.to]), [['ground', 'a16']]); assert.equal(r.longLeg, 'd15')
})

test('on a long board no move crosses the middle of a rail: some rails are cut there', () => {
  let boards = 0
  for (const rail of ['B-', 'T-']) for (const other of [3, 12, 24, 27, 38, 49]) for (const from of [`${rail === 'B-' ? 'B+' : 'T+'}${51 - other}`, `${rail === 'B-' ? 'T-' : 'B-'}${51 - other}`, 'c60', 'h2']) {
    // The lamp goes back into a rail, the wire to GND sits somewhere else.
    const u = Math.min(60, Math.max(3, Math.round(other * 1.2))), marks = { signal: `a${u}`, 'resistor-1': `c${u}`, 'resistor-2': `c${u > 30 ? u - 6 : u + 6}`, long: `d${u > 30 ? u - 6 : u + 6}`, short: `${rail}${other}`, ground: from }, v = repairOf(marks, { boardId: 'full' }), [move] = v.moves
    boards++; const now = { ...marks, [move.end]: move.to }, halves = new Set([now.short, now.ground].filter(h => /^[BT]/.test(h)).map(h => +h.slice(2) <= 25)); assert.ok(halves.size < 2, `${JSON.stringify(marks)} ${move.end} ${move.from} ${move.to}`)
  }
  assert.equal(boards, 48)
})

test('no part is asked to reach further than its legs: then the other end of the gap moves', () => {
  let far = 0
  for (const boardId of ['half', 'full']) for (const gap of [1, 2, 5, 9, 14, 19, 25, 40]) {
    const on = getBoard(boardId), led = 10 + gap; if (led + 1 > on.columns) continue
    let m = { signal: 'a5', 'resistor-1': 'b5', 'resistor-2': 'b10', long: `c${led}`, short: `c${led + 1}`, ground: `a${led + 1}` }; const { moves } = repairOf(m, { boardId }); for (const move of moves) m = follow(m, move)
    const span = (a, b) => { const [p, q] = [a, b].map(e => on.byId.get(m[e])); return Math.hypot(p.u - q.u, p.v - q.v) }, what = `${boardId}, ${gap} rows apart: ${moves.map(s => `${s.end} ${s.from} to ${s.to}`).join(', ')}`
    assert.ok(span('resistor-1', 'resistor-2') <= 18, `the resistor spans ${span('resistor-1', 'resistor-2')} holes; ${what}`); assert.ok(span('long', 'short') <= 8, `the lamp spans ${span('long', 'short')} holes; ${what}`)
    assert.ok(moves.length < 4, what); if (gap < 14) assert.equal(moves.length, 1, what); else far++
  }
  assert.ok(far > 3)
})
