// A person has marked where the legs of a one-lamp circuit go in. What is there to
// say? One thing only: it is right, move this leg, turn the lamp, look here, unplug.
import { getBoard } from './board.js'
import { simulate } from './circuit.js'
import { ENDS, PLACE, partsOf } from './lesson-parts.js'
import { repairOf } from './repair.js'

export { ENDS, partsOf }
export const STATE = { high: ['13'] }

// marks: hole per end, null where nobody can see it. legsKnown: can the long leg of the lamp be told?
// A leg nobody can see counts as right until somebody has looked: `assume` names it, and a
// short circuit or a burning lamp is only called that when every leg of it was seen.
// shown: the leg the advice is about, as it was marked.
// before: the marks of the photo, when some legs were moved on the screen since.
export function verdictOf(marks, { boardId = 'half', legsKnown = true, before = marks } = {}) {
  const hidden = ENDS.filter(e => !marks[e]), plan = repairOf(marks, { boardId, legsKnown, before }), seen = (...ends) => ends.every(e => marks[e])
  const alarmIn = parts => { const now = simulate({ boardId, parts, ...STATE }); return now.shortFrom.includes('13') && seen('signal', 'ground') ? 'short' : now.lamps.lamp?.state === 'overloaded' && seen('signal', 'long', 'short', 'ground') ? 'burn' : null }
  if (!plan) return { ...(hidden.length ? { kind: 'blind', hidden } : { kind: 'lost' }), alarm: alarmIn(partsOf(marks, legsKnown).filter(p => p.ends.every(Boolean))) }
  const { moves: [step], moves, look, longLeg, flow } = plan, parts = partsOf({ ...marks, ...Object.fromEntries(look.map(l => [l.end, l.hole])) }, legsKnown)
  const fix = !step ? null : step.kind === 'turn' ? { kind: 'turn', part: 'lamp', reason: step.reason } : { ...step, part: PLACE[step.end][0], end: PLACE[step.end][1] }, d = { parts, fix, flow, works: !step, story: { state: STATE, stopsAt: flow.stopsAt } }
  if (!step) return look.length ? { kind: 'look', ...look[0], more: look.length - 1, d, longLeg, assume: [] } : { kind: 'works', d, longLeg, assume: [] }
  const alarm = alarmIn(parts), end = step.kind === 'turn' ? (marks.long ? 'long' : 'short') : step.end
  return { ...step, step: step.kind, kind: alarm || step.kind, d, left: moves.length - 1, assume: look, shown: { end, hole: marks[end] } }
}

// What may burn as long as the board has power; said before anything else.
export const alarmOf = v => v?.alarm || (v?.step && v.kind !== v.step ? v.kind : null)

// The marks after the advice was followed.
export function moved(marks, v) {
  if ((v.step || v.kind) === 'turn') return { ...marks, long: marks.short, short: marks.long }
  return v.to ? { ...marks, [v.end]: v.to } : marks
}

// The marks keep the names the person gave the two legs of the lamp, also after it was turned
// on the screen. Whoever asks about one of them, or writes it down, has to use that name.
export const turned = steps => steps.filter(s => s.step === 'turn').length % 2 === 1
export function asMarked(v, steps) {
  if (!v || !turned(steps)) return v
  const name = end => ({ long: 'short', short: 'long' }[end] || end)
  return { ...v, end: v.kind === 'look' ? name(v.end) : v.end, shown: v.shown && { ...v.shown, end: name(v.shown.end) } }
}

// A rail with a leg in either half of a long board. Whether it is cut in between decides
// over the whole circuit, and only a look at the board can tell. A leg that nobody can see
// may sit in the other half of a rail it shares.
export function railInDoubt(marks, boardId, { legsKnown = true } = {}) {
  const board = getBoard(boardId), middle = board.railGroups * 5 / 2; if (board.splitRails || board.columns < 60) return null
  const halves = new Map(); for (const h of Object.values(marks).map(id => board.byId.get(id))) if (h?.kind === 'rail') halves.set(h.rail, (halves.get(h.rail) || new Set()).add(h.index <= middle))
  const apart = [...halves].find(([, sides]) => sides.size > 1)?.[0]; if (apart || !halves.size || !Object.values(marks).includes(null)) return apart ?? null
  return repairOf(marks, { boardId, legsKnown })?.look.map(l => board.byId.get(l.hole)).find(h => h.kind === 'rail')?.rail ?? null
}
