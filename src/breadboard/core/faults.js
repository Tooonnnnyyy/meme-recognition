// Beginner mistakes, each made on a circuit that was right. The kinds and their
// order follow what studies of first circuits report: legs that do not share a clip
// first, then lamps the wrong way round, then wrong pins and rails.
import { ROWS, getBoard } from './board.js'
import { simulate } from './circuit.js'
import { lesson } from './lessons.js'

// change: [part, leg, new place] or [part, 'turn']
export const FAULTS = [
  { id: 'one-off', lesson: 'first-light', change: [['ground', 0, 'a12']], reason: 'next-column' },
  { id: 'same-column', lesson: 'first-light', change: [['lamp', 1, 'd10']], reason: 'same-clip' },
  { id: 'backwards', lesson: 'first-light', change: [['lamp', 'turn']], reason: 'backwards' },
  { id: 'across-the-gap', lesson: 'first-light', change: [['lamp', 1, 'f11']], reason: 'other-half' },
  { id: 'resistor-short', lesson: 'first-light', change: [['resistor', 1, 'c9']], reason: 'next-column' },
  { id: 'wrong-pin', lesson: 'first-light', change: [['signal', 0, 'pin:12']], reason: 'wrong-pin' },
  { id: 'wrong-rail', lesson: 'traffic-light', change: [['ground', 1, 'B+25']], reason: 'other-rail' },
  { id: 'yellow-off', lesson: 'traffic-light', change: [['yellow-signal', 1, 'a11']], reason: 'next-column' },
  { id: 'green-turned', lesson: 'traffic-light', change: [['green-lamp', 'turn']], reason: 'backwards' },
  { id: 'button-skipped', lesson: 'button', change: [['resistor', 0, 'c11']], reason: 'next-column' },
  { id: 'button-rail', lesson: 'button', change: [['back', 1, 'B+16']], reason: 'other-rail' },
]

// The same circuit some columns further along. Rail legs follow to the nearest hole.
function slide(parts, by) {
  if (!by) return parts
  const board = getBoard('half'), at = id => board.byId.get(id), taken = new Set()
  const moved = id => {
    const h = at(id); if (!h) return id
    if (h.kind !== 'rail') return h.row + (h.column + by)
    const near = board.holes.filter(x => x.net === h.net && !taken.has(x.id)).sort((a, b) => Math.abs(a.u - h.u - by) - Math.abs(b.u - h.u - by))[0]
    taken.add(near.id); return near.id
  }
  return parts.map(p => ({ ...p, ends: p.ends.map(moved) }))
}

export function builtWrong(fault) {
  let parts = slide(lesson(fault.lesson).parts, fault.along || 0)
  for (const [id, leg, to] of fault.change) parts = parts.map(p => (p.id !== id ? p : { ...p, ends: leg === 'turn' ? [p.ends[1], p.ends[0]] : p.ends.map((e, k) => (k === leg ? to : e)) }))
  return parts
}

const pick = (list, r) => list[Math.floor(r() * list.length)]
function dice(seed) { let a = (seed * 0x9e3779b1) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }

// One leg in a wrong but believable place, or null when this leg cannot go wrong that way.
function slip(part, kind, r, used) {
  const leg = Math.floor(r() * 2), id = part.ends[leg], other = part.ends[1 - leg], h = getBoard('half').byId.get(id)
  const free = to => (to && !used.has(to) && getBoard('half').byId.has(to) ? [part.id, leg, to] : null)
  if (kind === 'turn') return part.type === 'led' ? [part.id, 'turn'] : null
  if (kind === 'pin') return id.startsWith('pin:') && id !== 'pin:GND' && id !== 'pin:5V' ? [part.id, leg, `pin:${+id.slice(4) + (r() < 0.5 ? 1 : -1)}`] : null
  if (!h) return null
  if (kind === 'rail') return h.kind === 'rail' ? free(id[0] + (id[1] === '+' ? '-' : '+') + id.slice(2)) : null
  if (h.kind === 'rail') return null
  if (kind === 'column') return free(h.row + (h.column + (r() < 0.5 ? 1 : -1)))
  if (kind === 'half') return part.type === 'led' ? free(ROWS[9 - ROWS.indexOf(h.row)].replace(/[ghij]/, 'f').replace(/[abcd]/, 'e') + h.column) : null
  if (kind === 'same') { const o = getBoard('half').byId.get(other); return part.type === 'led' && o?.kind === 'strip' ? free(pick(ROWS.slice(ROWS.indexOf(o.row) < 5 ? 0 : 5, ROWS.indexOf(o.row) < 5 ? 5 : 10).filter(x => Math.abs(ROWS.indexOf(x) - ROWS.indexOf(o.row)) === 1), r) + o.column) : null }
  return null
}

const KINDS = ['column', 'column', 'column', 'column', 'same', 'turn', 'turn', 'half', 'rail', 'pin']
const isBroken = (fault, l) => l.checks.some(c => {
  const lit = Object.entries(simulate({ parts: builtWrong(fault), high: c.high || [], pressed: c.pressed || [] }).lamps).filter(([, x]) => x.state !== 'dark').map(([id]) => id)
  return lit.length !== c.lit.length || c.lit.some(id => !lit.includes(id))
})
const isSafe = (fault, l) => l.checks.every(c => { const r = simulate({ parts: builtWrong(fault), high: c.high || [], pressed: c.pressed || [] }); return !r.short && Object.values(r.lamps).every(x => x.state !== 'overloaded') })

// Fault number n, the same for everybody: a slip that breaks the circuit without
// damaging anything.
export function newFault(n) {
  const r = dice(n)
  for (;;) {
    const l = lesson(pick(['first-light', 'first-light', 'traffic-light', 'button'], r)), last = Math.max(...l.parts.flatMap(p => p.ends).map(e => getBoard('half').byId.get(e)?.column || 0))
    const along = Math.floor(r() * (29 - last)), parts = builtWrong({ lesson: l.id, along, change: [] }), used = new Set(parts.flatMap(p => p.ends))
    const change = slip(pick(parts.filter(p => p.type !== 'button'), r), pick(KINDS, r), r, used)
    const fault = change && { id: `n${n}`, lesson: l.id, along, change: [change] }
    if (fault && isBroken(fault, l) && isSafe(fault, l)) return fault
  }
}
