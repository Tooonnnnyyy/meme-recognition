// An answer about a one-lamp circuit, as the 3D view shows it: the strips have the colours they
// have in the photo. Yellow as far as the current gets, red where it stops, and green where the
// leg belongs. A rail has a red or a blue line of its own, so it stays yellow and gets pale instead.
import { getBoard } from '../core/board.js'
import { STATE } from '../core/checkup.js'
import { show } from '../core/show.js'

const STOPS = '#ff5a4d', GOAL = '#46d98a', PALE = '#f6ecd6', loose = hole => !hole || hole.startsWith('pin:')
// What the legs of a lamp are called that has to be turned round.
export const LEGS = ['long', 'short']

// v: { d, kind }, with d as the diagnosis gives it.
export function solidOf({ d, kind }, boardId) {
  const { ends } = d.parts.find(p => p.type === 'led'), { fix } = d, moves = fix?.kind === 'move' && !loose(fix.from) && !loose(fix.to) ? { from: fix.from, to: fix.to } : null
  const view = show({ parts: d.parts, d: { ...d, broken: d.works ? [] : [{ lamp: 'lamp', state: STATE }] }, state: STATE, boardId }), net = hole => (loose(hole) ? null : getBoard(boardId).byId.get(hole).net)
  const stops = d.works ? null : net(d.story.stopsAt), goal = d.works || fix?.kind !== 'move' ? null : net(fix.to), live = new Set(view.nets.filter(n => n.live).map(n => n.net)); if (stops) live.add(stops)
  const rails = new Set(getBoard(boardId).holes.filter(h => h.kind === 'rail').map(h => h.net)), rail = n => rails.has(n), nets = [...live].map(n => ({ net: n, color: n === stops && n !== goal && !rail(n) ? STOPS : undefined })); if (goal && !live.has(goal)) nets.push({ net: goal, color: rail(goal) ? PALE : GOAL })
  return { parts: d.parts, fix: moves, holes: moves ? [moves.from, moves.to] : ends, legs: kind === 'turn' && !ends.some(loose) ? Object.fromEntries(ends.map((h, k) => [h, LEGS[k]])) : null, view: { ...view, nets } }
}
