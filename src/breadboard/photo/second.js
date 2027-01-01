// A second pair of eyes. A small trained network says for every hole whether something is
// plugged in. It is not good enough to read a board alone, but good at one question: is
// the leg really in this hole, or in the one beside it? It speaks up only when it is sure.
import { ROW_V, getBoard } from '../core/board.js'
import { cutSheet, stripSheet } from '../vision/sheets.js'
import { nearestHole } from './read.js'

const LEAD = 3            // difference in log odds, about 20 to 1
const CLASSES = 7, JUMPER = 1, TALL = 4   // plugs of jumper wires stand about this many holes high

// { hole: log odds that something is plugged in }, for all holes outside the rails.
export function oddsOf(frame, { seen, lens, boardId }, read) {
  const sheet = stripSheet(seen.columns), cut = cutSheet(frame, seen.H, sheet, lens.bend), shares = read(cut), out = {}, plugs = []
  for (const h of getBoard(boardId).holes) {
    if (h.kind !== 'strip') continue
    const cell = (h.v + 1) * sheet.cols + h.u + 1; if (!cut.seen[cell]) continue
    const empty = Math.min(1 - 1e-4, Math.max(1e-4, shares[cell * CLASSES])); out[h.id] = Math.log((1 - empty) / empty)
    const kinds = Array.from({ length: CLASSES - 1 }, (_, k) => shares[cell * CLASSES + k + 1]); if (out[h.id] > 0 && kinds.indexOf(Math.max(...kinds)) === JUMPER - 1) plugs.push(h)
  }
  // Seen from the side, a tall plug covers the hole behind the one it stands in: both may be it.
  const seenAt = { ...out }
  for (const h of plugs) for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const foot = getBoard(boardId).holes.find(g => g.kind === 'strip' && g.u === h.u + a && g.v === h.v + b); if (foot && out[foot.id] !== undefined && covers(lens, foot, h)) out[foot.id] = Math.max(out[foot.id], seenAt[h.id]) }
  return out
}

function covers(lens, foot, other) {
  const [x, y] = lens.at(other.u, other.v), near = 0.45 * lens.pitch(other.u, other.v)
  for (let up = 0.5; up <= TALL; up += 0.25) { const [p, q] = lens.at(foot.u, foot.v, -up); if (Math.hypot(p - x, q - y) < near) return true } return false
}

// Marks beside a hole that looks plugged while the marked one looks empty, strongest first.
// sure: 'end:hole' of everything the person has looked at twice.
export function doubts(marks, odds, boardId, sure = new Set()) {
  const taken = new Set(Object.values(marks)), last = getBoard(boardId).columns, out = []
  for (const [end, hole] of Object.entries(marks)) {
    if (!hole || odds[hole] === undefined || ROW_V[hole[0]] === undefined || sure.has(`${end}:${hole}`)) continue
    const n = Number(hole.slice(1)), strip = Object.keys(ROW_V).filter(l => (ROW_V[l] > 5) === (ROW_V[hole[0]] > 5))
    // Another hole of the same strip that looks plugged would not change anything.
    const here = Math.max(...strip.map(l => `${l}${n}`).filter(id => id === hole || !taken.has(id)).map(id => odds[id] ?? -Infinity))
    for (const k of [n - 1, n + 1]) { const other = `${hole[0]}${k}`; if (k < 1 || k > last || taken.has(other) || !(odds[other] > 0) || odds[other] - here <= LEAD) continue; out.push({ end, hole, other, lead: odds[other] - here }) }
  }
  return out.sort((a, b) => b.lead - a.lead).filter((d, k, list) => list.findIndex(e => e.end === d.end) === k)
}

// After the rows were numbered anew.
export function rename(odds, was, now) {
  const out = {}; for (const [hole, v] of Object.entries(odds)) { const at = nearestHole(now.lens, now.boardId, was.lens.hole(hole), 0.6); if (at) out[at.id] = v } return out
}
