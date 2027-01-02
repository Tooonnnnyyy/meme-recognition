// Power rails are pieces of plastic of their own. Makers put them 2.5 to 4.5 holes beside the
// strip, half a hole along or not, some clip on askew, and on many long boards the second half
// is set off by a hole. So look.
import { apply, invert, solve } from './homography.js'
import { makeLikeness } from './lattice.js'
import { BOARDS, LAST_V, ROW_V } from '../core/board.js'

const clampShape = s => Math.max(-0.2, Math.min(1, (s.shape - 0.35) / 0.5)), wrap = (a, n) => ((a % n) + n) % n, neat = x => +x.toFixed(3)

// What lies `along` columns after the first hole of a rail, as [u, holes outside the strip]. near and
// phase are those of its middle; slant and stretch say by how much its two ends differ.
export function railSpot({ near, phase, gap = 1, jump = 0, slant = 0, stretch = 0 }, groups, along, outer) {
  const s = along / (groups * 6 - 2 + jump) - 0.5; return [phase + along + stretch * s, near + slant * s + (outer ? gap : 0), s]
}
// Columns from the first hole to hole k (from 0): one is left out after every five, one more where the rail is broken.
export const railAlong = (k, groups, jump = 0) => k + Math.floor(k / 5) + (k >= groups * 2.5 ? jump : 0)

// A spot tells where the inner row would begin if it were hole k of it, or of the outer one. In tenths of a hole.
const LOW = 24, ROWS = 25, PERIOD = 60, NEAR = []
for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) if (Math.hypot(x, y) <= 3) NEAR.push([x, y, 4 - Math.hypot(x, y)])
const least = (rows, n, at) => solve(Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => rows.reduce((s, r) => s + r[i] * r[j], i && i === j ? 0.01 * rows.length : 0))), Array.from({ length: n }, (_, i) => rows.reduce((s, r) => s + r[i] * r[at], 0)))

// points: the dark spots of the picture. Returns { top: { near, phase, ..., score }, bottom } in board units, or null per side.
export function findRails({ gray, H, boardId, points }, width, height, place = (u, v) => [u, v]) {
  const { columns, railGroups: groups, railStart } = BOARDS[boardId], beside = { top: [], bottom: [] }; if (!groups) return { top: null, bottom: null }
  const examples = []; for (let c = 1; c < columns - 1; c += 2) for (const v of Object.values(ROW_V)) examples.push(place(c, v))
  const look = makeLikeness(gray, width, height, H, examples), back = invert(H)
  // Only spots that look like the holes of this strip count: letters, wires and the grain of the table do not.
  for (const p of points) {
    const [a, b] = apply(back, p.x, p.y), far = b < 0 ? -b : b - LAST_V; if (far < 2 || far > 6.5 || a < -4 || a > columns + 3 || !(look(a, b)?.shape > 0.5)) continue
    let u = a, v = b; for (let k = 0; k < 2; k++) { const [x, y] = place(u, v); u += a - x; v += b - y }
    beside[b < 0 ? 'top' : 'bottom'].push([u, b < 0 ? -v : v - LAST_V])
  }
  const each = (jump, visit) => { for (let along = 0; along < groups * 6 - 1 + jump; along++) for (const outer of [0, 1]) visit(along, outer, wrap(along - (along >= groups * 3 ? jump : 0), 6) < 5) }
  // How much more like holes its holes look than the gaps between its groups of five.
  const worth = (rail, side) => {
    let on = 0, nOn = 0, off = 0, nOff = 0
    each(rail.jump, (along, outer, hole) => { const [u, d] = railSpot(rail, groups, along, outer), s = look(...place(u, side === 'top' ? -d : LAST_V + d)); if (!s) return; if (hole) { on += clampShape(s); nOn++ } else { off += clampShape(s); nOff++ } })
    return nOn > 7 ? on / nOn - (nOff ? off / nOff : 0) : 0
  }
  const better = (best, rail, side, by) => { const score = worth(rail, side); return score > (best ? best.score + by : 0.3) ? { ...rail, score } : best }
  const voted = side => {
    // Every half of the board votes on its own. What stands between two groups of five counts against.
    const votes = [0, 1].map(() => new Float32Array(ROWS * PERIOD)); let best = null
    for (const [u, d] of beside[side]) for (let k = 0; k < 6; k++) for (const row of [0, 10]) {
      const half = votes[groups > 5 && u > (columns - 1) / 2 ? 1 : 0], n = Math.round(10 * d) - row - LOW, p = Math.round(10 * (u - k)) + 60 * 9
      for (const [x, y, w] of NEAR) if (n + y >= 0 && n + y < ROWS) half[(n + y) * PERIOD + (p + x) % PERIOD] += k < 5 ? w : -3 * w
    }
    for (const jump of groups > 5 ? [0, 1] : [0]) {
      let most = 0, at = 0; for (let n = 0; n < ROWS; n++) for (let p = 0; p < PERIOD; p++) { const sum = votes[0][n * PERIOD + p] + votes[1][n * PERIOD + (p + 10 * jump) % PERIOD]; if (sum > most) { most = sum; at = n * PERIOD + p } }
      const first = railStart - jump / 2 - 3; let rail = { near: (LOW + Math.floor(at / PERIOD)) / 10, phase: first + wrap((at % PERIOD) / 10 - first, 6), gap: 1, jump, slant: 0, stretch: 0 }
      // Then the rail is pulled onto the spots it goes by.
      for (const reach of [0.45, 0.3, 0.2]) {
        const pairs = []; each(jump, (along, outer, hole) => { if (!hole) return; const [u, d, s] = railSpot(rail, groups, along, outer); let e = reach * reach, q = null; for (const m of beside[side]) { const f = (m[0] - u) ** 2 + (m[1] - d) ** 2; if (f < e) { e = f; q = m } } if (q) pairs.push([1, s, outer, q[0] - u, q[1] - d]) })
        if (pairs.length < 8) break
        const [a, b] = least(pairs, 2, 3), [c, d, e] = least(pairs, 3, 4); rail = { ...rail, phase: rail.phase + a, stretch: rail.stretch + b, near: rail.near + c, slant: rail.slant + d, gap: rail.gap + e }
      }
      // Where the spots show only one of the two rows: is it the inner or the outer one?
      for (const row of [0, -rail.gap, rail.gap]) best = better(best, { ...rail, near: rail.near + row }, side, 0.05)
    }
    return best
  }
  // Pale holes are no dark spots, but they still look like holes: try beside the place of the other rail, or the usual one.
  const tried = (side, other) => {
    let best = null; const start = { near: 2.8, phase: railStart, gap: 1, jump: 0, ...other, slant: 0, stretch: 0 }
    for (const step of [0.15, 0.05]) { const from = best || start; if (step < 0.1 && !best) break; for (let n = -2; n < 3; n++) for (let p = -2; p < 3; p++) best = better(best, { ...from, near: from.near + n * step, phase: from.phase + p * step }, side, 0) }
    return best
  }
  const top = voted('top'), bottom = voted('bottom'), tidy = rail => rail && Object.fromEntries(Object.entries(rail).map(([key, x]) => [key, neat(x)]))
  return { top: tidy(top || tried('top', bottom)), bottom: tidy(bottom || tried('bottom', top)) }
}

// Rail holes repeat every six columns and start at a known column, so they also tell whether the
// strip was placed a column or two too far along. Half a hole beside it is another make of board or
// another kind, and then they say nothing.
export function columnSlip(rails, boardId) {
  const slips = [rails.top, rails.bottom].filter(Boolean).map(r => r.phase + r.jump / 2 - BOARDS[boardId].railStart), by = Math.round(slips[0])
  return slips.length && slips.every(s => Math.abs(s - by) < 0.3) ? by : 0
}

// By how much is the inner one of the two printed lines of a rail redder than the outer one? In logarithms; 0 when
// there is nothing to compare. Light and ink differ too much for a colour of its own: each line is held against the
// plastic between the two rows, then against the other line. Black counts as minus, like blue.
const LOG = Float32Array.from({ length: 256 }, (_, x) => Math.log(x + 8)), STEP = 0.05, REACH = 1.3
export function railColours({ data, width, height }, H, rails, columns, place = (u, v) => [u, v]) {
  const side = (rail, edge, sign) => {
    if (!rail) return 0
    const lean = [], from = -REACH, n = Math.round((rail.gap + 2 * REACH) / STEP), t = new Float32Array(n + 1)
    for (let u = 0.5; u < columns - 1; u += columns / 40) {
      // From the line inside to the line outside, straight across the rail.
      const row = rail.near + rail.slant * (u / (columns - 1) - 0.5), [x, y] = apply(H, ...place(u, edge + sign * (row + from))), [p, q] = apply(H, ...place(u, edge + sign * (row + rail.gap + REACH)))
      const ink = k => { const a = Math.round(x + (p - x) * k / n), b = Math.round(y + (q - y) * k / n); return a < 0 || b < 0 || a >= width || b >= height ? -1 : (b * width + a) * 4 }, plain = ink(n >> 1); if (plain < 0) continue
      for (let k = 0; k <= n; k++) { const i = ink(k); if (i < 0) { t[k] = NaN; continue } const r = LOG[data[i]] - LOG[data[plain]], g = LOG[data[i + 1]] - LOG[data[plain + 1]], b = LOG[data[i + 2]] - LOG[data[plain + 2]]; t[k] = r - (g + b) / 2 + 0.5 * Math.min(0, Math.max(r, g, b)) }
      // A line lies 0.45 to 1.05 holes beside its row and stands out from both of its sides. The edge of the board does not.
      const line = (a, z) => { let red = 0, dark = 0; for (let k = a; k <= z; k++) { const l = t[k] - t[k - 5], m = t[k] - t[k + 5]; if (l > 0 && m > 0) red = Math.max(red, Math.min(l, m)); if (l < 0 && m < 0) dark = Math.max(dark, Math.min(-l, -m)) } return Math.max(-1, Math.min(1, red - dark)) }
      lean.push(line(5, 17) - line(n - 17, n - 5))
    }
    return lean.length > 9 ? lean.sort((a, b) => a - b)[lean.length >> 1] : 0
  }
  return { top: side(rails.top, 0, -1), bottom: side(rails.bottom, LAST_V, 1) }
}

// Rail holes repeat every six rows. When the rows are counted anew, the first one is again the one near row 1.
export const railFrom = (rail, phase, boardId) => rail && { ...rail, phase: phase - 6 * Math.ceil((phase + (rail.jump || 0) / 2 - BOARDS[boardId].railStart - 3) / 6) }

// The same rail seen after the board was turned by 180 degrees.
export function turnRail(rail, boardId) {
  if (!rail) return rail
  const { columns, railGroups } = BOARDS[boardId]
  return { ...rail, phase: columns - 1 - (rail.phase + railGroups * 6 - 2 + (rail.jump || 0)), slant: -(rail.slant || 0) }
}
