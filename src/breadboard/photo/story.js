// What happens on a board, drawn on its photo: the way of the current as one line, the
// stretches of it that run under the plastic, and the places worth pointing at.
import { LAST_V, getBoard } from '../core/board.js'
import { clipOf, simulate } from '../core/circuit.js'
import { trace } from '../core/diagnose.js'
import { insideMetal, measure } from './film.js'

const isPin = end => Boolean(end?.startsWith('pin:'))

// A wire, a resistor or a lamp as a curve in the air: a photo does not tell its shape,
// only where it goes in. A wire to the Arduino leaves over the nearer long side.
export function curveOf(lens, part, from, to) {
  const at = (p, h) => lens.at(p[0], p[1], -h)
  if (isPin(from) || isPin(to) || !from || !to) {
    const p = lens.place(isPin(from) || !from ? to : from), way = p[1] > LAST_V / 2 ? 1 : -1, points = Array.from({ length: 13 }, (_, k) => { const t = k / 12; return at([p[0] + way * 0.6 * t * t, p[1] + way * 6.5 * t], 3.4 * Math.sin(Math.min(1, t * 1.6) * Math.PI / 2)) })
    return isPin(from) || !from ? points.reverse() : points
  }
  const a = lens.place(from), b = lens.place(to), high = part.type === 'led' ? 3.3 : 1.5
  return Array.from({ length: 17 }, (_, k) => { const t = k / 16, s = part.type === 'led' ? Math.min(1, Math.max(0, (t - 0.38) / 0.24)) : t; return at([a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s], high * Math.min(1, Math.sin(Math.PI * t) * (part.type === 'led' ? 1.06 : 1.6))) })
}

// d: a diagnosis. lineOf(part, from, to) may know where a part really runs in the photo;
// null from it means that it does not, and then that stretch is a guess. lamp: where its head
// is in the photo; without it no light is drawn. plain: a rail. Its printed line is red or
// blue, so the colours that mean wrong and right stay off its metal and its name.
// hidden: a hole nobody could look into. The current waits there. alarm: it runs where it
// burns something. d.flow: the way the current takes, when it is known already. moves: what
// was done on the screen until it worked.
export function storyOn(lens, boardId, d, { state = d.story?.state || { high: ['13'] }, lineOf = () => null, lamp = null, names = null, nameOf = id => id, behind = {}, hidden = null, alarm = false, moves = [] } = {}) {
  const board = getBoard(boardId), isRail = hole => board.byId.get(hole)?.kind === 'rail', { parts } = d, led = parts.find(p => p.type === 'led'), glows = Boolean(led) && simulate({ boardId, parts, ...state }).lamps[led.id]?.state === 'lit', lit = glows && !hidden && !alarm
  const all = d.flow || (led ? trace(parts, led.id, state, boardId) : { legs: [], stopsAt: null }), round = Boolean(all.round) && !lit && !hidden, stretches = [], till = hidden ? all.legs.findIndex(l => l.from === hidden || l.to === hidden) : -1
  // Up to the hidden leg: a part that starts there is not reached any more.
  const legs = till < 0 ? all.legs : all.legs.slice(0, till + (all.legs[till].to === hidden ? 1 : 0)), stopsAt = hidden || all.stopsAt
  legs.forEach((leg, k) => {
    const before = legs[k - 1]; if (before && !isPin(before.to)) stretches.push({ under: true, hole: before.to, points: insideMetal(lens, before.to, leg.from) })
    const part = parts.find(p => p.id === leg.part), line = lineOf(part, leg.from, leg.to); stretches.push({ part: leg.part, points: line || curveOf(lens, part, leg.from, leg.to), guess: !line, behind: behind[leg.part] })
  })
  const end = legs.at(-1)?.to
  if (!lit && !hidden && end && !isPin(end)) {                     // it still fills the strip it ended in
    const far = board.holes.filter(h => h.net === clipOf(board, end)).sort((a, b) => Math.hypot(b.u - board.byId.get(end).u, b.v - board.byId.get(end).v) - Math.hypot(a.u - board.byId.get(end).u, a.v - board.byId.get(end).v))[0]
    stretches.push({ under: true, hole: end, points: insideMetal(lens, end, far.id) })
  }
  if (till >= 0 && end && !isPin(end) && end !== hidden) stretches.push({ under: true, hole: end, points: insideMetal(lens, end, hidden) })
  const fix = !lit && d.fix?.kind === 'move' && d.fix.from && !isPin(d.fix.from) ? { from: d.fix.from, to: isPin(d.fix.to) ? null : d.fix.to } : null, turn = !lit && !hidden && d.fix?.kind === 'turn'
  // goal: the strip that waits for the leg that moves. It is no wrong place, even when the current stops there.
  const path = measure(stretches.flatMap(s => s.points)), goal = fix?.to && clipOf(board, fix.to); let n = 0
  const stages = stretches.map((s, k) => { const from = k ? path.at[n] : 0; n += s.points.length; return { ...s, from, to: k === stretches.length - 1 ? path.total : path.at[n], ...(s.under && { goal: clipOf(board, s.hole) === goal, plain: isRail(s.hole) }) } })
  // A name stands beyond the end of its strip, where it covers no metal, or else beside its
  // hole, on the side away from the other one that is named. On a rail it stands beside it.
  const label = (hole, tone, other) => {
    const [u, v] = lens.place(hole), way = (other && Math.sign(u - lens.place(other)[0])) || (tone === 'right' ? 1 : -1), put = spots => ({ text: nameOf(hole), tone, plain: isRail(hole), from: lens.hole(hole), at: spots[0], spots })
    if (isRail(hole)) return put([[way * 1.9, 0], [0, -1.2], [0, 1.2], [-way * 1.9, 0]].map(([a, b]) => lens.at(u + a, v + b)))
    const strip = board.holes.filter(h => h.net === clipOf(board, hole)).map(h => lens.place(h.id)[1]), [a, b] = [Math.min(...strip) - 1.15, Math.max(...strip) + 1.15], [near, far] = v - a <= b - v ? [a, b] : [b, a]
    return put([lens.at(u, near), lens.at(u + way * 1.4, v), lens.at(u - way * 1.4, v), lens.at(u, far)])
  }
  // What a finger would point at: the leg to move and where to, both legs of a lamp to turn,
  // and once it works the same for everything that was done.
  const pairOf = ({ from, to }) => [{ hole: from, tone: 'wrong', other: to }, ...(to ? [{ hole: to, tone: 'right', other: from }] : [])], bothOf = tone => led.ends.map((hole, k) => ({ hole, tone, other: led.ends[1 - k] }))
  const points = lit ? moves.flatMap(m => (m.step === 'turn' ? bothOf('right') : pairOf(m))) : hidden ? [{ hole: hidden, tone: 'ask' }] : fix ? pairOf(fix) : turn ? bothOf('wrong') : stopsAt && !isPin(stopsAt) ? [{ hole: stopsAt, tone: 'wrong', silent: true }] : []
  const rings = points.map(({ hole, tone }) => ({ hole, tone, plain: isRail(hole), ...(!lit && tone !== 'wrong' && { strip: true }) }))
  const said = points.filter(p => !p.silent).map(p => label(p.hole, p.tone === 'ask' ? undefined : p.tone, p.other)).map(l => (hidden ? { ...l, text: l.text.replace(/^[a-j](?=-?\d)/, '') } : l))
  return { parts, lit, ask: Boolean(hidden), short: alarm, round, stopsAt: lit || isPin(stopsAt) ? null : stopsAt, fix: hidden ? null : fix, rings, path, way: stages, lampPart: led?.id, lamp, names: names || said }
}

// The picture that belongs to a verdict on a person's own board.
export const storyFor = (lens, boardId, v, options = {}) => storyOn(lens, boardId, v.d, { ...options, hidden: v.kind === 'look' ? v.hole : null, alarm: v.kind === 'short' || v.kind === 'burn' })
