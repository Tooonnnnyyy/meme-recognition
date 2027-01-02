// What to put on the screen for a circuit in a given state: lamps that are on, the
// way of the current, and the metal clips it uses.
import { getBoard } from './board.js'
import { clipOf, simulate } from './circuit.js'
import { applyFix, doesAll, trace } from './diagnose.js'

const isOn = l => l.state !== 'dark'

export function show({ parts, d, state, boardId = 'half' }) {
  const board = getBoard(boardId), on = { high: state.high || [], pressed: state.pressed || [] }, sim = simulate({ boardId, parts, ...on })
  const lamps = Object.fromEntries(Object.entries(sim.lamps).map(([id, l]) => [id, isOn(l) ? 1 : 0])), flows = []
  for (const [id, lit] of Object.entries(lamps)) if (lit) flows.push(trace(parts, id, on, boardId))
  if (!d.works) {                    // the lamp that should be on, as far as its current gets
    const wanted = d.broken.filter(b => (b.state.high || []).every(pin => on.high.includes(pin)) && (b.state.pressed || []).every(id => on.pressed.includes(id)))
    for (const b of wanted) if (!lamps[b.lamp]) { const way = trace(parts, b.lamp, { ...b.state }, boardId); if (way.legs.length) flows.push(way) }
  }
  const live = new Set(flows.flatMap(f => f.legs.flatMap(l => [l.from, l.to])).map(e => clipOf(board, e)).filter(c => c && !c.startsWith('pin:')))
  const nets = [...live].map(net => ({ net, live: true })), lost = !d.works && d.fix?.kind === 'move' ? clipOf(board, d.fix.from) : null
  if (lost && !lost.startsWith('pin:') && !live.has(lost)) nets.push({ net: lost, live: false })
  return { lamps, pressed: on.pressed, flows, nets, short: sim.short, burn: Object.values(sim.lamps).some(l => l.state === 'overloaded') }
}

// The states the picture goes through. A lamp that nobody switches stays on: going dark
// now and then would look like one more fault.
export const played = ({ checks }) => (checks.some(c => c.pressed?.length) ? checks : checks.filter(c => c.lit.length))

// The question a fault asks, in terms of what somebody at the table would notice.
export function question(lesson, parts, boardId = 'half') {
  const results = lesson.checks.map(c => ({ c, lamps: simulate({ boardId, parts, high: c.high || [], pressed: c.pressed || [] }).lamps }))
  const want = [...new Set(lesson.checks.flatMap(c => c.lit))], dark = want.filter(id => results.some(r => r.c.lit.includes(id) && r.lamps[id] && !isOn(r.lamps[id])))
  const always = results.some(r => want.some(id => !r.c.lit.includes(id) && r.lamps[id] && isOn(r.lamps[id])))
  if (!dark.length && always) return { key: 'ask.always' }
  if (lesson.checks.some(c => c.pressed?.length)) return { key: 'ask.button' }
  if (want.length === 1) return { key: 'ask.one' }
  return dark.length === 1 ? { key: 'ask.color', color: lesson.parts.find(p => p.id === dark[0]).color } : { key: 'ask.all' }
}

export function storyOf(d) {
  if (d.story.stopsAt) return { key: 'stops.at', hole: d.story.stopsAt }
  const pin = d.story.state.high?.[0] || '5V'
  return d.story.path.length ? { key: 'stops.nowhere' } : { key: 'stops.start', pin }
}

// A nudge towards the fault that does not name the part. Only what holds for this very fault is said: a leg belongs on
// the strip where the current stops if putting one there makes everything work.
export function hintOf(lesson, parts, d, boardId = 'half') {
  const { fix } = d, board = getBoard(boardId); if (!fix) return null
  if (fix.kind === 'turn') return 'hint.turn'
  if (fix.reason === 'same-clip') return 'hint.same'
  if (fix.reason === 'wrong-pin') return 'hint.pin'
  const net = d.story.stopsAt && clipOf(board, d.story.stopsAt), used = new Set(parts.flatMap(p => p.ends)), free = net && board.holes.find(h => h.net === net && !used.has(h.id))
  const helps = (p, end) => doesAll(lesson, applyFix(parts, { kind: 'move', part: p.id, end, to: free.id }), d.roles, boardId)
  if (free && parts.some(p => p.type !== 'button' && p.ends.some((e, k) => !e.startsWith('pin:') && clipOf(board, e) !== net && helps(p, k)))) return 'hint.strip'
  return [fix.from, fix.to].every(h => board.byId.get(h)?.kind === 'rail') ? 'hint.rail' : 'hint.row'
}

// The parts the current goes through, as far as it gets, each with the two holes of it. fix: the one to be moved is among
// them, marked, or comes after them.
export function wayOf(d, parts, fix = null) {
  const rows = d.story.path.map(l => ({ part: parts.find(p => p.id === l.part), from: l.from, to: l.to, ok: l.part !== fix?.part })), part = fix && parts.find(p => p.id === fix.part)
  if (part && rows.every(r => r.ok)) { const from = fix.from || part.ends[0]; rows.push({ part, from, to: part.ends.find(e => e !== from), ok: false }) }
  return rows
}
