// What many pictures say together about every hole. Ten pictures from one spot are
// worth little more than one; three pictures from different sides settle most doubts.
import { BOARDS, LAST_V, getBoard } from '../core/board.js'
import { holePlace } from './tracker.js'

const N = 7, FLOOR = 0.002
const STEP = 9                       // degrees between views that count as different
const FADE = 9000                    // after this many milliseconds a view counts a third
// Training gave plugged holes more weight than empty ones; this takes it back out.
const TILT = [0, 0.6, 0.6, 0.7, 0.7, 0.7, 0.3]

// Which cell of which sheet shows which hole: [{ id, sheet: 'strip'|'top'|'bottom', i, j }].
export function cellsOf(boardId, rails) {
  const out = []
  for (const h of getBoard(boardId).holes) {
    if (h.kind === 'strip') { out.push({ id: h.id, sheet: 'strip', i: h.u + 1, j: h.v + 1 }); continue }
    const sheet = h.id[0] === 'T' ? 'top' : 'bottom', rail = rails?.[sheet]; if (!rail) continue
    const [u, v] = holePlace(h.id, boardId, rails), part = ((rail.phase % 1) + 1) % 1, first = sheet === 'top' ? -(rail.near + 1) : LAST_V + rail.near, i = Math.round(u - part) + 1
    if (i >= 0 && i < BOARDS[boardId].columns + 2) out.push({ id: h.id, sheet, i, j: Math.round(v - first) + 1 })
  }
  return out
}

const logs = p => { const o = new Float64Array(N); for (let c = 0; c < N; c++) o[c] = Math.log(Math.max(FLOOR, p[c])) - TILT[c]; const m = o[0]; for (let c = 0; c < N; c++) o[c] -= m; return o }

export class Evidence {
  constructor() { this.clear() }
  clear() { this.holes = new Map(); this.looks = 0; this.now = 0 }

  // shares: Map(hole -> 7 shares). view: [degrees sideways, degrees up], where the camera stood.
  add(shares, { view = [0, 0], time = 0, weight = 1 } = {}) {
    const key = `${Math.round(view[0] / STEP)},${Math.round(view[1] / STEP)}`; this.looks++; this.now = time
    for (const [id, p] of shares) {
      const l = logs(p); let h = this.holes.get(id); if (!h) this.holes.set(id, h = { views: new Map(), against: 0 })
      // Several looks in a row that contradict what was known: something was moved.
      const known = h.views.size ? plugged(this.sum(h)) : 0, said = plugged(l)
      h.against = known * said < 0 && Math.abs(known) > 1.2 && Math.abs(said) > 1.2 ? h.against + 1 : Math.max(0, h.against - 1)
      if (h.against >= 3) { h.views.clear(); h.against = 0 }
      const v = h.views.get(key)
      if (!v) h.views.set(key, { l, n: weight, time })
      else { const keep = Math.min(v.n, 5), all = keep + weight; for (let c = 0; c < N; c++) v.l[c] = (v.l[c] * keep + l[c] * weight) / all; v.n = all; v.time = time }
    }
  }

  // Views are not independent of each other: n of them count like n to the power 0.6.
  sum(h) {
    const o = new Float64Array(N); let all = 0
    for (const v of h.views.values()) { const w = Math.exp(-(this.now - v.time) / FADE); all += w; for (let c = 0; c < N; c++) o[c] += v.l[c] * w }
    if (all > 0) { const k = Math.min(all, 1) < 1 ? 1 / all : Math.pow(all, 0.6) / all; for (let c = 0; c < N; c++) o[c] *= k }
    return o
  }

  read() {
    const out = new Map()
    for (const [id, h] of this.holes) { const o = this.sum(h); let top = -Infinity, s = 0; for (const x of o) top = Math.max(top, x); const p = Array.from(o, x => Math.exp(x - top)); for (const x of p) s += x; out.set(id, p.map(x => x / s)) }
    return out
  }
}
const plugged = l => { let s = 0; for (let c = 1; c < N; c++) s += Math.exp(Math.min(30, l[c])); return Math.log(s) }

// A reading of the board, in the form the diagnosis works with. What the camera
// cannot see stays open: the far end of a wire, and which lamp leg is the long one.
export function asParts(reading) {
  return reading.parts.filter(p => p.type !== 'other').map(p => (p.type === 'wire' ? { ...p, ends: p.ends.length === 1 ? [null, p.ends[0]] : p.ends } : p.type === 'led' ? { ...p, directionKnown: false } : p))
}
