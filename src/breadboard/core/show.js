// What to put on the screen for a circuit in a given state: lamps that are on, the
// way of the current, and the metal clips it uses.
import { getBoard } from './board.js'
import { clipOf, simulate } from './circuit.js'
import { trace } from './diagnose.js'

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
