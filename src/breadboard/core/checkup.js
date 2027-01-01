// A person has marked where the legs of a one-lamp circuit go in. What is there to
// say? One thing only: it is right, move this leg, turn the lamp, look here, unplug.
import { getBoard } from './board.js'
import { clipOf, simulate } from './circuit.js'
import { diagnose } from './diagnose.js'
import { lessonParts } from './lesson-parts.js'
import { lesson } from './lessons.js'

export const ENDS = ['signal', 'resistor-1', 'resistor-2', 'long', 'short', 'ground']
export const LESSON = lesson('first-light'), STATE = { high: ['13'] }

// The same marks as parts, and back: which part and which of its ends a mark is.
const PLACE = { signal: ['wire-1', 1], 'resistor-1': ['resistor', 0], 'resistor-2': ['resistor', 1], long: ['lamp', 0], short: ['lamp', 1], ground: ['wire-2', 1] }
export const partOf = end => PLACE[end][0]
const markOf = (part, k) => ENDS.find(e => PLACE[e][0] === part && PLACE[e][1] === k)
export const partsOf = (marks, legsKnown = true) => lessonParts({ resistor: { ends: [marks['resistor-1'], marks['resistor-2']] }, lamp: { ends: [marks.long, marks.short], long: legsKnown ? marks.long : null }, wires: [{ hole: marks.signal, pin: '13' }, { hole: marks.ground, pin: 'GND' }] })

function judge(marks, boardId, legsKnown) {
  const parts = partsOf(marks, legsKnown), d = diagnose(LESSON, parts, { boardId })
  if (simulate({ boardId, parts, ...STATE }).shortFrom.includes('13')) return { kind: 'short', d }
  if (d.works) return { kind: 'works', d, longLeg: d.check.find(c => c.kind === 'long-leg')?.hole ?? null }
  const { fix, steps } = d; if (!fix || !steps) return { kind: 'lost', d }
  // left: how many repairs follow after this one.
  if (fix.kind === 'turn') return { kind: 'turn', d, reason: fix.reason, left: steps - 1 }
  return { kind: 'move', d, end: markOf(fix.part, fix.end), from: fix.from, to: fix.to, reason: fix.reason, left: steps - 1 }
}

// marks: hole per end, null where nobody can see it. legsKnown: can the long leg of the lamp be told?
export function verdictOf(marks, { boardId = 'half', legsKnown = true } = {}) {
  const hidden = ENDS.filter(e => !marks[e]); if (!hidden.length) return judge(marks, boardId, legsKnown)
  if (hidden.length > 1) return { kind: 'blind', hidden }
  // Try the hidden leg in every strip that is in use: does one of them make it work?
  const [end] = hidden, board = getBoard(boardId), taken = new Set(ENDS.map(e => marks[e])), strips = new Set(ENDS.filter(e => marks[e]).map(e => clipOf(board, marks[e])))
  let best = null
  for (const net of strips) {
    const spot = board.holes.find(h => h.net === net && !taken.has(h.id)); if (!spot) continue
    const v = judge({ ...marks, [end]: spot.id }, boardId, legsKnown)
    if (v.kind === 'works') return { kind: 'look', end, hole: spot.id, d: v.d, longLeg: v.longLeg }
    if (v.kind !== 'lost' && v.end !== end && (!best || (v.left ?? 9) < (best.left ?? 9))) best = v
  }
  return best || { kind: 'blind', hidden }
}

// The marks after the advice was followed.
export function moved(marks, v) {
  if (v.kind === 'turn') return { ...marks, long: marks.short, short: marks.long }
  return v.kind === 'move' ? { ...marks, [v.end]: v.to } : marks
}
