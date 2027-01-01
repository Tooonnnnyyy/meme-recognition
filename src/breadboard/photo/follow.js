// Finds the way of a wire, a resistor or a lamp in the photo, from the cut-out of
// everything that lies on the board: the cheapest way from leg to leg that stays on
// the part, and in the middle of it.
import { LAST_V } from '../core/board.js'

const FINE = 7                       // cells from one hole to the next
const isPin = end => !end || end.startsWith('pin:')

export function follower(cut, w, h, lens) {
  const pitch = lens.pitch(lens.columns / 2, LAST_V / 2), cell = Math.max(1, pitch / FINE), W = Math.floor(w / cell), Hh = Math.floor(h / cell), solid = new Float32Array(W * Hh), vivid = new Float32Array(W * Hh), tint = new Float32Array(W * Hh * 3)
  for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) {
    let a = 0, n = 0, c = 0; const sum = [0, 0, 0]
    for (let y = Math.floor(j * cell); y < (j + 1) * cell && y < h; y += 2) for (let x = Math.floor(i * cell); x < (i + 1) * cell && x < w; x += 2) { const q = (y * w + x) * 4; n++; a += cut[q + 3]; for (let t = 0; t < 3; t++) sum[t] += cut[q + t]; c += Math.max(cut[q], cut[q + 1], cut[q + 2]) - Math.min(cut[q], cut[q + 1], cut[q + 2]) }
    solid[j * W + i] = a / n / 255; vivid[j * W + i] = c / n / 255; for (let t = 0; t < 3; t++) tint[(j * W + i) * 3 + t] = sum[t] / n / 255
  }
  // Only what lies on the board counts; beside it the cut-out knows nothing.
  const inside = new Uint8Array(W * Hh), net = [[-1, -4.6], [lens.columns, -4.6], [lens.columns, LAST_V + 4.6], [-1, LAST_V + 4.6]].map(p => lens.at(...p))
  for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) { const x = (i + 0.5) * cell, y = (j + 0.5) * cell; let s = false; for (let k = 0, m = 3; k < 4; m = k++) if ((net[k][1] > y) !== (net[m][1] > y) && x < (net[m][0] - net[k][0]) * (y - net[k][1]) / (net[m][1] - net[k][1]) + net[k][0]) s = !s; inside[j * W + i] = s ? 1 : 0 }
  const on = solid.map((s, k) => (inside[k] ? s : 0)), depth = deep(on, W, Hh)
  const cellOf = ([x, y]) => [Math.max(0, Math.min(W - 1, Math.floor(x / cell))), Math.max(0, Math.min(Hh - 1, Math.floor(y / cell)))], spotOf = k => [(k % W + 0.5) * cell, (Math.floor(k / W) + 0.5) * cell]
  // Anything thicker than two wires side by side is not a wire: a hand, a probe, a chip.
  // The head of a lamp may be thicker, above all one that stands close to the camera.
  const thicker = (limit, rim = 0) => { const out = new Uint8Array(W * Hh); for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) { if (depth[j * W + i] <= FINE * limit) continue; const r = depth[j * W + i] + rim; for (let b = Math.ceil(-r); b <= r; b++) for (let a = Math.ceil(-r); a <= r; a++) if (a * a + b * b <= r * r && i + a >= 0 && j + b >= 0 && i + a < W && j + b < Hh) out[(j + b) * W + i + a] = 1 } return out }
  const bulk = { wire: thicker(1.15), led: thicker(2.1) }; bulk.resistor = bulk.wire; const stout = thicker(0.3, 1)
  let taken = new Uint8Array(W * Hh)   // where another part was found to lie
  // A way over bare board is dear, one across another part less so: parts do cross. The
  // legs of a resistor are thin, only its short body is not: thick places cost more.
  const price = (k, type) => { const part = bulk[type][k] ? 0 : Math.min(1, on[k] / 0.5), thick = type === 'resistor' && stout[k]; return (thick ? 9 : 1 + 4 / (1 + depth[k])) * (taken[k] ? (thick ? 3 : 1.8) : 1) + 42 * (1 - part) ** 2 }

  // Cheapest ways from one place to everywhere within reach.
  function spread(from, reach, type) {
    const [i0, j0] = cellOf(from), cost = new Float64Array(W * Hh).fill(Infinity), back = new Int32Array(W * Hh).fill(-1), heap = new Heap(), start = j0 * W + i0; cost[start] = 0; heap.push(start, 0)
    while (heap.size) {
      const [k, c] = heap.pop(); if (c > cost[k]) continue; const i = k % W, j = Math.floor(k / W)
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const p = i + a, q = j + b, n = q * W + p; if ((!a && !b) || p < 0 || q < 0 || p >= W || q >= Hh || Math.hypot(p - i0, q - j0) > reach) continue; const next = c + price(n, type) * Math.hypot(a, b); if (next < cost[n]) { cost[n] = next; back[n] = k; heap.push(n, next) } }
    }
    return { cost, way: to => { const out = []; for (let k = to; k >= 0; k = back[k]) out.push(k); return out.reverse() } }
  }
  const held = way => way.filter(k => on[k] > 0.45).length / way.length
  const soft = (points, ends) => { let p = points; for (let n = 0; n < 3; n++) p = p.map((_, k) => { const a = p[Math.max(0, k - 2)], b = p[k], c = p[Math.min(p.length - 1, k + 2)]; return [(a[0] + 2 * b[0] + c[0]) / 4, (a[1] + 2 * b[1] + c[1]) / 4] }); return [...(ends[0] ? [ends[0]] : []), ...p.filter((_, k) => k % 2 === 0), ...(ends[1] ? [ends[1]] : [])] }

  // The head: the thickest colourful place that hangs on both legs.
  function lamp(ends) {
    const [a, b] = ends.map(e => lens.hole(e)), from = spread([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], 9 * FINE, 'led'); let best = -1, most = 0
    for (let k = 0; k < on.length; k++) { if (!Number.isFinite(from.cost[k]) || on[k] < 0.5 || depth[k] < FINE * 0.45 || bulk.led[k]) continue; const score = Math.min(depth[k], FINE * 1.9) / FINE * (0.35 + vivid[k]) - 0.0025 * from.cost[k]; if (score > most) { most = score; best = k } }
    if (best < 0 || held(from.way(best)) < 0.5) return null
    // The middle of the head, not just its thickest cell.
    const [ci, cj] = [best % W, Math.floor(best / W)], r = Math.ceil(FINE * 0.8); let sx = 0, sy = 0, n = 0
    for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) { const k = j * W + i; if (i < 0 || j < 0 || i >= W || j >= Hh || on[k] < 0.5 || vivid[k] < vivid[best] * 0.6) continue; sx += i; sy += j; n++ }
    return { at: n ? [(sx / n + 0.5) * cell, (sy / n + 0.5) * cell] : spotOf(best), size: Math.min(FINE * 1.8, Math.max(FINE * 0.7, depth[best])) * cell }
  }

  function between(a, b, reach, type) { const s = spread(a, reach, type), [i, j] = cellOf(b), k = j * W + i; return Number.isFinite(s.cost[k]) ? s.way(k) : [] }

  // A resistor has a body: the way has to lead through something thicker than a leg.
  function throughBody(a, b, reach) {
    const s = spread(a, reach, 'resistor'), e = spread(b, reach, 'resistor'); let best = -1, least = Infinity
    for (let k = 0; k < on.length; k++) { if (on[k] < 0.5 || taken[k] || bulk.resistor[k] || depth[k] < FINE * 0.32) continue; const c = s.cost[k] + e.cost[k] - 80 * Math.min(0.5, depth[k] / FINE); if (c < least) { least = c; best = k } }
    return best < 0 ? [] : [...s.way(best), ...e.way(best).reverse()]
  }

  // A wire to the Arduino: along its housing and on, as far as it stays on the board.
  function outwards(from) {
    const s = spread(from, 30 * FINE, 'wire'), [i0, j0] = cellOf(from); let best = -1, most = 0
    for (let k = 0; k < on.length; k++) { if (on[k] < 0.5 || bulk.wire[k] || depth[k] < FINE * 0.14 || !Number.isFinite(s.cost[k])) continue; const far = Math.hypot(k % W - i0, Math.floor(k / W) - j0), gain = far * 3.3 - s.cost[k] * 0.72; if (far > 3 * FINE && gain > most) { most = gain; best = k } }
    if (best < 0) return null; const way = s.way(best); return held(way) > 0.8 ? way : null
  }

  // The cells of a way and what beside it has the same colour, but never the last bit of
  // another leg before it goes into its hole.
  const alike = (k, n) => Math.abs(tint[k * 3] - tint[n * 3]) + Math.abs(tint[k * 3 + 1] - tint[n * 3 + 1]) + Math.abs(tint[k * 3 + 2] - tint[n * 3 + 2]) < 0.7
  const claim = (way, spare) => { for (const k of way) { const i = k % W, j = Math.floor(k / W), r = Math.ceil(Math.max(FINE * 0.3, Math.min(FINE * 1.1, depth[k] + 1.5))); for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const p = i + a, q = j + b, n = q * W + p; if (p < 0 || q < 0 || p >= W || q >= Hh || a * a + b * b > r * r || !(alike(k, n) || stout[n])) continue; if (!spare.some(([x, y]) => Math.hypot(p - x, q - y) < FINE * 0.45)) taken[n] = 1 } } }

  function bent(line, to) {
    if (isPin(to)) return line; const end = lens.hole(to), old = line.at(-1), from = line.slice(0, -1).filter(p => Math.hypot(p[0] - old[0], p[1] - old[1]) > pitch * 1.3); return [...(from.length ? from : [line[0]]), end]
  }

  const self = {
    lamp,
    // All parts at once. Wires first, then the parts with two known ends, which keep off
    // them; then the wires once more, now that it is known what is not a wire.
    trace(parts) {
      const lines = new Map(), holes = parts.flatMap(p => p.ends.filter(e => !isPin(e)).map(e => ({ id: p.id, at: cellOf(lens.hole(e)) }))), wires = parts.filter(p => p.type === 'wire'), rest = parts.filter(p => p.type !== 'wire')
      const keepOff = (list, me) => { taken = new Uint8Array(W * Hh); for (const p of list) { const l = lines.get(p.id); if (l && p !== me) claim(l.line.map(q => { const [i, j] = cellOf(q); return j * W + i }), holes.filter(h => h.id !== p.id).map(h => h.at)) } }
      for (const [list, off] of [[wires, []], [rest, wires], [wires, rest]]) for (const p of list) { keepOff(off, p); const line = self.lineOf(p, ...p.ends); if (line || !lines.has(p.id)) lines.set(p.id, line && { line, ends: p.ends }) }
      taken = new Uint8Array(W * Hh)
      // Also for a part with one leg somewhere else than in the photo: the same way, with a new last bit.
      return { lineOf: (part, from, to = null) => {
        const l = lines.get(part.id); if (!l) return null; if (l.ends[0] === from) return to && l.ends[1] !== to ? bent(l.line, to) : l.line
        const back = [...l.line].reverse(); if (l.ends[1] === from) return to && l.ends[0] !== to ? bent(back, to) : back
        return l.ends[1] === to ? [...bent(back, from)].reverse() : l.ends[0] === to ? [...bent(l.line, from)].reverse() : null
      } }
    },
    lineOf(part, from, to) {
      if (isPin(from) || isPin(to)) { const hole = lens.hole(isPin(from) ? to : from), way = outwards(hole); if (!way) return null; const line = soft(way.map(spotOf), [hole, null]); return isPin(from) ? line.reverse() : line }
      const a = lens.hole(from), b = lens.hole(to), reach = Math.max(11 * FINE, Math.hypot(a[0] - b[0], a[1] - b[1]) / cell * 1.6); let way
      if (part.type === 'led') { const head = lamp([from, to]); if (!head) return null; way = [...between(a, head.at, reach, 'led'), ...between(b, head.at, reach, 'led').reverse()] } else way = throughBody(a, b, reach)
      return way.length > 3 && held(way) > 0.6 ? soft(way.map(spotOf), [a, b]) : null
    },
  }
  return self
}

// How many cells deep inside a part: steps to the nearest cell that is not part of it.
function deep(on, W, H) {
  const d = new Float32Array(W * H), at = (i, j) => (i < 0 || j < 0 || i >= W || j >= H ? 0 : d[j * W + i])
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i; d[k] = on[k] > 0.45 ? Math.min(at(i - 1, j) + 1, at(i, j - 1) + 1, at(i - 1, j - 1) + 1.414, at(i + 1, j - 1) + 1.414) : 0 }
  for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) { const k = j * W + i; if (d[k]) d[k] = Math.min(d[k], at(i + 1, j) + 1, at(i, j + 1) + 1, at(i + 1, j + 1) + 1.414, at(i - 1, j + 1) + 1.414) }
  return d
}

class Heap {
  constructor() { this.k = []; this.c = [] }
  get size() { return this.k.length }
  push(k, c) { let i = this.k.length; this.k.push(k); this.c.push(c); while (i) { const p = (i - 1) >> 1; if (this.c[p] <= c) break; this.k[i] = this.k[p]; this.c[i] = this.c[p]; i = p } this.k[i] = k; this.c[i] = c }
  pop() { const k0 = this.k[0], c0 = this.c[0], k = this.k.pop(), c = this.c.pop(), n = this.k.length; if (n) { let i = 0; for (;;) { let m = 2 * i + 1; if (m >= n) break; if (m + 1 < n && this.c[m + 1] < this.c[m]) m++; if (this.c[m] >= c) break; this.k[i] = this.k[m]; this.c[i] = this.c[m]; i = m } this.k[i] = k; this.c[i] = c } return [k0, c0] }
}
