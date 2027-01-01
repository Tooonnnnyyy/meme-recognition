// The two photos on the first screen: one real picture, and a copy in which one leg of
// the resistor sits one hole further. What happens in each is worked out by the same
// engine that checks a visitor's board, not written down here.
import { simulate } from '../core/circuit.js'
import { trace } from '../core/diagnose.js'
import { insideMetal, measure } from './film.js'

const STATE = { high: ['13'] }
export const FRONT = {
  parts: moved => ({
    in: { id: 'in', type: 'wire', ends: ['pin:13', 'a26'] },
    resistor: { id: 'resistor', type: 'resistor', ohms: 220, ends: ['e26', moved ? 'f27' : 'f26'] },
    lamp: { id: 'lamp', type: 'led', color: 'red', ends: ['j26', 'j25'] },
    out: { id: 'out', type: 'wire', ends: ['f25', 'pin:GND'] },
  }),
  // What has to stay in view, in pixels of the picture.
  keep: { x: 130, y: 250, w: 1240, h: 670 },
}

// The way of the current as one path, with the stretches that run under the plastic.
export function frontStory(lens, front, moved) {
  const parts = Object.values(FRONT.parts(moved)), lit = simulate({ boardId: front.boardId, parts, ...STATE }).lamps.lamp.state === 'lit', { legs, stopsAt } = trace(parts, 'lamp', STATE, front.boardId)
  const stretches = [], lineOf = leg => { const name = leg.part === 'resistor' && moved ? 'moved' : leg.part, part = parts.find(p => p.id === leg.part), points = front.lines[name]; return leg.from === part.ends[0] ? points : [...points].reverse() }
  legs.forEach((leg, k) => { const before = legs[k - 1]; if (before) stretches.push({ under: true, hole: before.to, points: insideMetal(lens, before.to, leg.from) }); stretches.push({ part: leg.part, points: lineOf(leg), behind: front.behind?.[leg.part] }) })
  const used = [...new Set(legs.flatMap(l => [l.from, l.to]).filter(e => !e.startsWith('pin:')))]
  if (!lit) { const end = legs.at(-1).to; stretches.push({ under: true, hole: end, points: insideMetal(lens, end, `j${end.slice(1)}`) }) }
  let from = 0; const path = measure(stretches.flatMap(s => s.points)), way = stretches.map(s => { const m = measure(s.points), one = { ...s, from, to: from + m.total }; from = path.at[path.points.indexOf(s.points.at(-1))] ?? from + m.total; return one })
  return { parts, lit, stopsAt: lit ? null : stopsAt, fix: lit ? null : { from: stopsAt, to: FRONT.parts(false).resistor.ends[1] }, path, way, used, lamp: front.lamp, lampPart: 'lamp', rows: lit ? [{ hole: 'f26' }] : [{ hole: 'f26', tone: 'right' }, { hole: stopsAt, tone: 'wrong' }] }
}
