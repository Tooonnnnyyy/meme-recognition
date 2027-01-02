// The smallest repair of a one-lamp circuit, found by trying every way to build it.
//
// Six legs meet in three strips: the wire from the pin and the first part, the first part
// and the second, the second part and the wire to GND. Either part may come first, and a
// resistor works both ways round. The three strips must differ: a part with both legs on
// one piece of metal is passed by.
import { getBoard } from './board.js'
import { clipOf, simulate } from './circuit.js'
import { STIFF, far, strain, whyWrong } from './diagnose.js'
import { PLACE, partsOf } from './lesson-parts.js'

const WAYS = [['resistor-1', 'resistor-2'], ['resistor-2', 'resistor-1']].flatMap(([x, y]) => [
  [['signal', x], [y, 'long'], ['short', 'ground']],
  [['signal', 'long'], ['short', x], [y, 'ground']],
])
const OTHER = { 'resistor-1': 'resistor-2', 'resistor-2': 'resistor-1', long: 'short', short: 'long' }
const typeOf = end => (end === 'long' || end === 'short' ? 'led' : OTHER[end] ? 'resistor' : 'wire')
const swapped = marks => ({ ...marks, long: marks.short, short: marks.long })
const AWAY = 3                       // how many rows to the side a fresh strip may lie
const REACH = { resistor: 18, led: 8 }   // how many holes apart its two legs can go in
const FEW = 4                        // so many moves are worth a longer search

// The strips two legs could meet in, and which of them would have to move there. A fresh strip
// lies near one of theirs; wide: or near that of any other leg.
function meetings(board, at, [p, q], taken, wide) {
  const a = clipOf(board, at[p]), b = clipOf(board, at[q]), seen = [p, q].filter(e => at[e]), out = [], fresh = new Set()
  if (a) out.push({ net: a, move: b && b !== a ? [q] : [] })
  if (b && b !== a) out.push({ net: b, move: a ? [p] : [] })
  if (!a && !b) out.push({ net: null, move: [] })  // both hidden: they may well meet, somewhere
  for (const net of wide ? taken : [a, b]) { const m = /^(top|bottom):(\d+)$/.exec(net || ''); if (m) for (let d = -AWAY; d <= AWAY; d++) { const c = +m[2] + d, next = `${m[1]}:${c}`; if (c > 0 && c <= board.columns && !taken.has(next) && !fresh.has(next)) { fresh.add(next); out.push({ net: next, move: seen }) } } }
  return out
}

// The nearest free hole for every leg that moves, and how much bending and carrying that is.
// torn: how many parts would have to reach further than their legs do. Only parts that are
// moved, now or in an earlier step (out): the others stand where somebody has seen them.
function carry(board, at, moves, out) {
  const used = new Set(Object.values(at).filter(Boolean)), now = { ...at }; let effort = 0
  // Some long boards have their rails cut in the middle: two legs that meet in one stay in one half of it.
  const half = h => h.index <= board.railGroups * 5 / 2, across = (h, me) => h.kind === 'rail' && board.columns >= 60 && Object.entries(now).some(([e, id]) => e !== me && id && board.byId.get(id).rail === h.rail && half(board.byId.get(id)) !== half(h))
  for (const [end, net] of moves) {
    const from = board.byId.get(at[end]), mate = OTHER[end] && board.byId.get(now[OTHER[end]]), type = typeOf(end); let best = null, least = Infinity
    for (const h of board.holes) {
      if (h.net !== net || used.has(h.id)) continue
      const cost = far(h, from) + (h.row && h.row === from.row ? -0.3 : 0) + (mate ? strain({ type, ends: [mate.id, null] }, 1, h, board) + (far(h, mate) > (type === 'led' ? 4.7 : 12) ? 20 : 0) : 0) + (across(h, end) ? 1000 : 0); if (cost < least) { least = cost; best = h }
    }
    if (!best) return null
    used.add(best.id); now[end] = best.id; effort += least + STIFF[type]
  }
  const torn = [['resistor-1', 'resistor-2'], ['long', 'short']].filter(([p, q]) => (out.has(typeOf(p)) || moves.some(([e]) => e === p || e === q)) && now[p] && now[q] && far(board.byId.get(now[p]), board.byId.get(now[q])) > REACH[typeOf(p)]).length
  return { now, effort, torn }
}

// Nobody should burn a lamp on the way to the answer.
const danger = (board, marks, legsKnown) => { const s = simulate({ boardId: board.id, parts: partsOf(marks, legsKnown), high: ['13'] }); return s.shortFrom.includes('13') ? 'short' : s.lamps.lamp.state === 'overloaded' ? 'burn' : null }

// The steps one after the other: as the current meets them, but never through a state
// that burns something if there is another order. A lamp is turned before one of its legs
// is moved, unless that is the dangerous order; until it is turned, the leg has its other name.
function inOrder(board, marks, steps, legsKnown) {
  if (steps.length < 2) return { list: steps, bad: 0 }
  const early = m => (m.kind === 'move' && typeOf(m.end) === 'led' && steps.some(s => s.kind === 'turn') ? 1 : 0)
  const options = steps.map(m => { const say = early(m) ? { ...m, end: OTHER[m.end] } : m, after = m.kind === 'turn' ? swapped(marks) : { ...marks, [say.end]: m.to }; return { m, say, after, bad: danger(board, after, legsKnown) ? 1 : 0 } }).sort((a, b) => a.bad - b.bad || early(a.m) - early(b.m) || a.m.stage - b.m.stage)
  let best = null
  for (const o of steps.length > 4 ? options.slice(0, 1) : options) { const rest = inOrder(board, o.after, steps.filter(s => s !== o.m), legsKnown), bad = o.bad + rest.bad; if (!best || bad < best.bad) best = { list: [o.say, ...rest.list], bad }; if (!best.bad) break }
  return best
}

// The way the current takes through the board as it is: part by part, until it stops or is
// back at GND. seat: the hole of every leg by the role it plays; blocked: the lamp is the wrong way round.
function flowOf(board, seat, way, blocked, legsKnown) {
  const net = end => clipOf(board, seat[end]), same = (p, q) => net(p) === net(q), part = (from, to) => ({ part: PLACE[from][0], from: seat[from], to: seat[to] })
  const out = { part: 'wire-1', from: 'pin:13', to: seat.signal }, home = { part: 'wire-2', from: seat.ground, to: 'pin:GND' }, round = (...legs) => ({ legs: [out, ...legs, home], stopsAt: null, round: true })
  const between = (p, q) => same('signal', p) && same(q, 'ground')
  if (same('signal', 'ground')) return round()
  if (!blocked && between('long', 'short')) return round(part('long', 'short'))
  if (!legsKnown && between('short', 'long')) return round(part('short', 'long'))
  for (const [p, q] of [['resistor-1', 'resistor-2'], ['resistor-2', 'resistor-1']]) if (between(p, q)) return round(part(p, q))
  const legs = [out]; let last = 'signal'
  for (const [, next] of way) {
    if (!same(last, next)) return { legs, stopsAt: seat[last], round: false }
    if (next === 'ground') return { legs: [...legs, home], stopsAt: null, round: true }
    if (next === 'long' && blocked) return { legs, stopsAt: seat.long, round: false }
    legs.push(part(next, OTHER[next])); last = OTHER[next]
  }
  return { legs, stopsAt: seat[last], round: false }
}

// marks: a hole per leg, null for one that nobody can see. Such a leg counts as right; `look`
// says which strip it has to be in. Null when two hidden legs should meet: nothing to go by.
// before: the marks as they were before the first step was played.
export function repairOf(marks, { boardId = 'half', legsKnown = true, before = marks } = {}) {
  const board = getBoard(boardId), out = new Set(Object.keys(marks).filter(e => before[e] && marks[e] !== before[e]).map(typeOf)); let best = null
  // First with strips close by. Only when that takes many moves, or a part would be torn, look further away for a shorter way;
  // also when a part is halfway to a new place.
  for (const wide of [false, true]) for (const turned of [false, true]) {
    if (wide && best && best.count < (out.size ? 2 : FEW)) break
    const at = turned ? swapped(marks) : marks, taken = new Set(Object.values(at).map(h => clipOf(board, h))), turns = turned && legsKnown ? 1 : 0
    for (const way of WAYS) {
      const [one, two, three] = way.map(pair => meetings(board, at, pair, taken, wide))
      for (const a of one) for (const b of two) for (const c of three) {
        if (new Set([a.net ?? 1, b.net ?? 2, c.net ?? 3]).size < 3) continue
        const few = a.move.length + b.move.length + c.move.length + turns; if ((best && few > best.count) || (wide && few >= FEW)) continue
        const moves = [a, b, c].flatMap(s => s.move.map(end => [end, s.net])), done = carry(board, at, moves, out); if (!done) continue
        const count = few + done.torn * 10; if (best && count > best.count) continue       // rather move more legs than tear one off
        const effort = done.effort + turns * 0.5; if (!best || count < best.count || effort < best.effort - 1e-9) best = { count, effort, turned, turns, way, nets: [a.net, b.net, c.net], at, moves, now: done.now }
      }
    }
  }
  if (!best || best.nets.includes(null)) return null
  const { way, nets, at, now, turned, turns } = best, stage = end => way.findIndex(pair => pair.includes(end)), name = end => (turned && !legsKnown && typeOf(end) === 'led' ? OTHER[end] : end)
  const used = new Set(Object.values(now).filter(Boolean)), whole = { ...now }, look = []
  for (const end of way.flat()) {
    if (at[end]) continue
    const net = nets[stage(end)], beside = board.byId.get(whole[OTHER[end]] || now[way[stage(end)].find(e => e !== end)])
    const hole = board.holes.filter(h => h.net === net && !used.has(h.id)).sort((p, q) => far(p, beside) - far(q, beside))[0]; if (!hole) return null
    used.add(hole.id); whole[end] = hole.id; look.push({ end: turned && typeOf(end) === 'led' ? OTHER[end] : end, hole: hole.id })   // the lamp has not been turned yet
  }
  const unseen = Object.fromEntries(look.map(l => [l.end, l.hole])), start = { ...marks, ...unseen }, rough = partsOf(start, legsKnown)
  const steps = best.moves.map(([end]) => ({ kind: 'move', end: name(end), from: at[end], to: now[end], stage: stage(end), reason: whyWrong(rough.find(p => p.ends.includes(at[end])), board.byId.get(at[end]), board.byId.get(now[end]), board) }))
  if (turns) steps.push({ kind: 'turn', reason: 'backwards', stage: stage('long') })
  const seat = { ...at, ...Object.fromEntries(look.map((l, k) => [way.flat().filter(e => !at[e])[k], l.hole])) }
  return { moves: inOrder(board, start, steps, legsKnown).list.map(({ stage: _, ...m }) => m), look, longLeg: legsKnown ? null : whole.long, flow: flowOf(board, seat, way, turns > 0, legsKnown) }
}
