// Cuts the parts out of a photo of a breadboard without knowing what they are. A board
// repeats itself from hole to hole: whatever differs from the same spot at the
// neighbouring holes was put there by a person.
import { LAST_V, getBoard, kindOf } from '../core/board.js'
import { invert, solve } from '../vision/homography.js'

const Q = 12                                // samples from one hole to the next
// Neighbours to compare with: some close by, some beyond the widest part.
const STRIP = [-15, -11, -8, -5, -3, -2, -1, 1, 2, 3, 5, 8, 11, 15], RAIL = [-24, -18, -12, -6, 6, 12, 18, 24]
const ROWS = [0, 1, 2, 3, 4, 7, 8, 9, 10, 11]
const FADE = 2                              // holes
const bright = (r, g, b) => r * 0.3 + g * 0.59 + b * 0.11
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

// How much every spot of the flattened board looks like a part: 0 to 1.
function difference(frame, lens, { boardId }) {
  const { columns, railGroups } = kindOf(boardId), { edge } = lens, u0 = -1.1, v0 = -edge('top'), W = Math.round((columns + 1.2) * Q), Hh = Math.round((LAST_V + edge('top') + edge('bottom')) * Q)
  const { data, width: w, height: h } = frame, tone = [0, 1, 2].map(() => new Float32Array(W * Hh).fill(NaN))
  for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) {
    const [x, y] = lens.at(u0 + (i + 0.5) / Q, v0 + (j + 0.5) / Q), a = Math.floor(x - 0.5), b = Math.floor(y - 0.5); if (!(a >= 0 && b >= 0 && a < w - 1 && b < h - 1)) continue
    const fx = x - 0.5 - a, fy = y - 0.5 - b, q = (b * w + a) * 4; for (let c = 0; c < 3; c++) tone[c][j * W + i] = ((data[q + c] * (1 - fx) + data[q + 4 + c] * fx) * (1 - fy) + (data[q + w * 4 + c] * (1 - fx) + data[q + w * 4 + 4 + c] * fx) * fy) / 255
  }
  flatten(tone, W, Hh, u0, v0); const asSeen = tone.map(t => t.slice()); even(tone, W, Hh, u0, v0, getBoard(boardId).holes.map(h => lens.place(h.id)).filter(Boolean))
  for (const t of [tone, asSeen]) for (let k = 0; k < W * Hh; k++) { const r = t[0][k], g = t[1][k], b = t[2][k]; t[0][k] = bright(r, g, b); t[1][k] = r - g; t[2][k] = b - g }
  // How each row of the board usually looks, over its whole length; the ten rows of holes
  // look alike and are taken together. This tells which neighbours show bare board, so that
  // a cover over most of a row is not taken for normal.
  const inRail = Array.from({ length: Hh }, (_, j) => { const v = v0 + (j + 0.5) / Q; return Boolean(railGroups) && (v < -1.7 || v > LAST_V + 1.7) }), list = [], usual = [0, 1, 2].map(() => new Float32Array(W * Hh).fill(NaN))
  const middle = () => { list.sort((a, b) => a - b); return list[list.length >> 1] }
  const rows = Array.from({ length: Hh }, (_, j) => { const period = (inRail[j] ? 6 : 1) * Q; return [0, 1, 2].map(c => Float32Array.from({ length: period }, (_, p) => { list.length = 0; for (let i = p; i < W; i += period) { const t = tone[c][j * W + i]; if (!Number.isNaN(t)) list.push(t) } return list.length ? middle() : NaN })) })
  const norms = rows.map((own, j) => {
    const v = v0 + (j + 0.5) / Q, alike = ROWS.map(r => j + Math.round((r - v) * Q) + Math.round((v - Math.round(v)) * Q)); if (inRail[j] || !ROWS.includes(Math.round(v))) return own
    return own.map((_, c) => Float32Array.from(own[c], (_, p) => { list.length = 0; for (const k of alike) { const t = rows[k]?.[c][p]; if (t !== undefined && !Number.isNaN(t)) list.push(t) } return list.length ? middle() : NaN }))
  })
  for (let j = 0; j < Hh; j++) {
    const near = inRail[j] ? RAIL : STRIP, norm = norms[j], period = norm[0].length
    const bare = i => Math.abs(tone[0][j * W + i] - norm[0][i % period]) < 0.2 && Math.abs(tone[1][j * W + i] - norm[1][i % period]) + Math.abs(tone[2][j * W + i] - norm[2][i % period]) < 0.16
    for (let i = 0; i < W; i++) {
      if (Number.isNaN(tone[0][j * W + i])) continue
      const good = near.map(n => i + n * Q).filter(a => a >= 0 && a < W && !Number.isNaN(tone[0][j * W + a]) && bare(a))
      for (let c = 0; c < 3; c++) { if (good.length < 3) { usual[c][j * W + i] = norm[c][i % period]; continue } list.length = 0; for (const a of good) list.push(tone[c][j * W + a]); usual[c][j * W + i] = middle() }
    }
  }
  // Coloured plastic has less of its colour where it is darker. What fits the usual look
  // either as it was seen or with the light evened out is bare board.
  const out = new Float32Array(W * Hh), apart = (t, k, m) => { const dim = Math.max(0.4, Math.min(1.5, (t[0][k] + 0.02) / (usual[0][m] + 0.02))); return Math.abs(t[0][k] - usual[0][m]) + 1.5 * (Math.abs(t[1][k] - usual[1][m] * dim) + Math.abs(t[2][k] - usual[2][m] * dim)) }
  // Rails are seldom printed quite straight: there the match may sit a little beside.
  for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, slack = inRail[j] ? 3 : 0; if (Number.isNaN(tone[0][k])) continue
    let least = Infinity; for (let b = -slack; b <= slack; b++) { const m = k + b * W; if (j + b < 0 || j + b >= Hh || Number.isNaN(usual[0][m])) continue; least = Math.min(least, apart(tone, k, m), apart(asSeen, k, m)) }
    out[k] = least === Infinity ? 0 : least
  }
  soft(out, tone, usual, W, Hh)
  // Single odd samples are noise; a part fills its surroundings.
  const calm = new Float32Array(W * Hh)
  for (let j = 1; j < Hh - 1; j++) for (let i = 1; i < W - 1; i++) { list.length = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) list.push(out[(j + b) * W + i + a]); list.sort((a, b) => a - b); calm[j * W + i] = smooth(0.1, 0.24, list[4]) }
  fill(calm, W, Hh); sweep(calm, W, Hh)
  return { calm, W, Hh, u0, v0 }
}

// Where the board is only a little darker or brighter than usual, evenly and without an edge nearby, light or a
// shadow falls on it. A part has edges, or a colour of its own.
function soft(out, tone, usual, W, H, reach = Q / 3) {
  const one = new Float64Array((W + 1) * (H + 1)), two = new Float64Array((W + 1) * (H + 1)), light = new Float32Array(W * H)
  for (let j = 0; j < H; j++) {
    let a = 0, b = 0
    for (let i = 0; i < W; i++) { const k = j * W + i, q = (j + 1) * (W + 1) + i + 1, m = Math.min(2, (tone[0][k] + 0.02) / (usual[0][k] + 0.02)) || 1; light[k] = m; a += m; b += m * m; one[q] = one[q - W - 1] + a; two[q] = two[q - W - 1] + b }
  }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, m = light[k]; if (out[k] < 0.05 || m < 0.5 || m > 1.3 || Math.abs(tone[1][k] - usual[1][k] * m) + Math.abs(tone[2][k] - usual[2][k] * m) > 0.07) continue
    const a = Math.max(0, i - reach), b = Math.min(W, i + reach + 1), c = Math.max(0, j - reach) * (W + 1), d = Math.min(H, j + reach + 1) * (W + 1), mean = s => (s[d + b] - s[c + b] - s[d + a] + s[c + a]) * (W + 1) / ((b - a) * (d - c))
    out[k] *= smooth(0.03, 0.1, Math.sqrt(Math.max(0, mean(two) - mean(one) ** 2)))
  }
}

// Takes the light of the room out: a smooth hill of brightness over the bare plastic
// between the holes, found in spite of everything that lies on it.
function flatten(tone, W, Hh, u0, v0) {
  const spots = []; for (const r of ROWS) for (let u = 0.5; u < (W / Q) - 1; u++) { const i = Math.round((u - u0) * Q - 0.5), j = Math.round((r + (r === 4 || r === 11 ? -0.5 : 0.5) - v0) * Q - 0.5), k = j * W + i, t = bright(tone[0][k], tone[1][k], tone[2][k]); if (!Number.isNaN(t) && t > 0.04) spots.push([(i - W / 2) / W, (j - Hh / 2) / Hh, t]) }
  if (spots.length < 40) return
  const terms = (x, y) => [1, x, y, x * x, y * y, x * y], sorted = spots.map(p => p[2]).sort((a, b) => a - b), level = sorted[Math.floor(sorted.length * 0.6)]; let fit = [level, 0, 0, 0, 0, 0]
  const at = (x, y) => terms(x, y).reduce((s, t, k) => s + t * fit[k], 0)
  for (let round = 0; round < 6; round++) {
    const G = Array.from({ length: 6 }, (_, a) => Array.from({ length: 6 }, (_, b) => (a === b ? 1e-3 * (a ? 30 : 1) : 0))), I = new Array(6).fill(0); I[0] = 1e-3 * level; let n = 0
    for (const [x, y, t] of spots) { if (Math.abs(t - at(x, y)) > Math.max(0.1, 0.3 - round * 0.05)) continue; n++; const q = terms(x, y); for (let a = 0; a < 6; a++) { I[a] += q[a] * t; for (let b = 0; b < 6; b++) G[a][b] += q[a] * q[b] } }
    const next = n > 30 && solve(G, I); if (!next) return; fit = next
  }
  for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) { const k = Math.max(0.6, Math.min(1.8, level / Math.max(0.05, at((i - W / 2) / W, (j - Hh / 2) / Hh)))); for (let c = 0; c < 3; c++) tone[c][j * W + i] *= k }
}

// Takes out what colours only some of the plastic, such as the glow of a lamp or a soft
// shadow. Bare board is where the hole looks like most holes do, whatever its colour; the
// light there holds for what lies around it, more the closer it is.
const HALF = Q / 2
function even(tone, W, Hh, u0, v0, places) {
  const cells = places.map(([u, v]) => ({ i: Math.round((u - u0) * Q - 0.5), j: Math.round((v - v0) * Q - 0.5) })).filter(({ i, j }) => i > HALF && j > HALF && i < W - HALF - 1 && j < Hh - HALF - 1), size = Q * Q, list = []
  const look = (i, j) => { const out = new Float32Array(size); let sum = 0, square = 0; for (let b = 0; b < Q; b++) for (let a = 0; a < Q; a++) { const k = (j + b - HALF) * W + i + a - HALF, t = bright(tone[0][k], tone[1][k], tone[2][k]); out[b * Q + a] = t; sum += t; square += t * t } const mean = sum / size, wide = Math.sqrt(Math.max(0, square / size - mean * mean)); if (!(wide > 0.004)) return null; for (let n = 0; n < size; n++) out[n] = (out[n] - mean) / wide; return out }
  const middle = () => { list.sort((a, b) => a - b); return list[list.length >> 1] }, seen = cells.map(c => look(c.i, c.j)), some = seen.filter(Boolean); if (some.length < 30) return
  const hole = Float32Array.from({ length: size }, (_, n) => { list.length = 0; for (const s of some) list.push(s[n]); return middle() }), norm = Math.hypot(...hole); if (norm < size ** 0.5 * 0.35) return
  const like = s => { let sum = 0; for (let n = 0; n < size; n++) sum += s[n] * hole[n]; return sum / norm / Math.sqrt(size) }, plain = [...hole.keys()].filter(n => hole[n] > 0), sure = []
  cells.forEach(({ i, j }, c) => {
    let best = seen[c] ? like(seen[c]) : 0; if (best < 0.75) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (a || b) { const s = look(i + a, j + b); if (s) best = Math.max(best, like(s)) }
    if (!seen[c] || best < 0.74) return
    const colour = tone.map(t => { list.length = 0; for (const n of plain) list.push(t[(j + ((n / Q) | 0) - HALF) * W + i + n % Q - HALF]); return Math.log(Math.max(0.02, middle())) }); sure.push({ x: i / Q, y: j / Q, much: (best - 0.68) ** 2, colour })
  })
  if (sure.length < 20) return
  const usual = tone.map((_, c) => { list.length = 0; for (const s of sure) list.push(s.colour[c]); return middle() }); for (const s of sure) s.colour = s.colour.map((t, c) => t - usual[c])
  // The light on a net of half holes, and smoothly in between. What the first round leaves over
  // where the light changes fast, the next one takes up.
  const step = HALF, nx = Math.ceil(W / step) + 1, ny = Math.ceil(Hh / step) + 1, net = tone.map(() => new Float32Array(nx * ny))
  const at = (g, x, y) => { const a = x | 0, b = y | 0, fx = x - a, fy = y - b, n = b * nx + a; return (g[n] * (1 - fx) + g[n + 1] * fx) * (1 - fy) + (g[n + nx] * (1 - fx) + g[n + nx + 1] * fx) * fy }
  for (let round = 0; round < 3; round++) {
    const left = sure.map(s => s.colour.map((t, c) => t - at(net[c], s.x * 2, s.y * 2)))
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      let all = 0, r = 0, g = 0, b = 0
      for (let n = 0; n < sure.length; n++) { const s = sure[n], d = (s.x - x / 2) ** 2 + (s.y - y / 2) ** 2, much = s.much * (d < 20 ? Math.exp(-d / 1.6) : 0) + s.much * (round ? 0 : 0.004 / (1 + d * d / 90)); all += much; r += much * left[n][0]; g += much * left[n][1]; b += much * left[n][2] }
      const k = y * nx + x; all += round ? 0.02 : 1e-9; net[0][k] += r / all; net[1][k] += g / all; net[2][k] += b / all
    }
  }
  for (const g of net) for (let k = 0; k < g.length; k++) g[k] = Math.max(0.3, Math.min(4, Math.exp(-g[k])))
  for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) for (let c = 0; c < 3; c++) tone[c][j * W + i] *= at(net[c], i / step, j / step)
}

// Dark things look like the dark holes below them: close the gaps inside a part.
function fill(calm, W, H, reach = Q * 0.55 | 0) {
  const sum = new Float64Array((W + 1) * (H + 1)); for (let j = 0; j < H; j++) { let row = 0; for (let i = 0; i < W; i++) { row += calm[j * W + i]; sum[(j + 1) * (W + 1) + i + 1] = sum[j * (W + 1) + i + 1] + row } }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const a = Math.max(0, i - reach), b = Math.min(W, i + reach + 1), c = Math.max(0, j - reach), d = Math.min(H, j + reach + 1), mean = (sum[d * (W + 1) + b] - sum[c * (W + 1) + b] - sum[d * (W + 1) + a] + sum[c * (W + 1) + a]) / ((b - a) * (d - c)), k = j * W + i; calm[k] = Math.max(calm[k], smooth(0.62, 0.78, mean)) }
}

// Printed numbers and scratches: pieces that are small in every direction.
function sweep(calm, W, H) {
  const seen = new Uint8Array(W * H), stack = []
  for (let start = 0; start < seen.length; start++) {
    if (seen[start] || calm[start] < 0.3) continue
    const piece = [start]; seen[start] = 1; stack.push(start); let i0 = W, i1 = 0, j0 = H, j1 = 0
    while (stack.length) { const k = stack.pop(), i = k % W, j = (k / W) | 0; i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const p = i + a, q = j + b, n = q * W + p; if (p < 0 || q < 0 || p >= W || q >= H || seen[n] || calm[n] < 0.3) continue; seen[n] = 1; piece.push(n); stack.push(n) } }
    if (Math.max(i1 - i0, j1 - j0) < Q * 1.35) for (const k of piece) calm[k] = 0
  }
}

// RGBA of the photo in which the board is clear and the parts on it are solid. The table
// beside it steps back; what reaches over the edge fades into that within a few holes, as far
// as it still looks like what is on the edge there.
export function cutOut(frame, lens, seen, beside = 0.5) {
  const { calm, W, Hh, u0, v0 } = difference(frame, lens, seen), { data, width: w, height: h } = frame, out = new Uint8ClampedArray(data), back = invert(seen.H), bend = lens.bend, hold = (x, most) => Math.max(0, Math.min(most, x))
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const z = back[6] * x + back[7] * y + back[8], a = (back[0] * x + back[1] * y + back[2]) / z, b = (back[3] * x + back[4] * y + back[5]) / z, q = (y * w + x) * 4
    let alpha = beside
    if (a > u0 - FADE && b > v0 - FADE && a < u0 + W / Q + FADE && b < v0 + Hh / Q + FADE) {
      const [p, r] = bend(a, b), I = (2 * a - p - u0) * Q - 0.5, J = (2 * b - r - v0) * Q - 0.5, i = hold(I, W - 1.001), j = hold(J, Hh - 1.001), m = Math.floor(i), n = Math.floor(j), fx = i - m, fy = j - n, k = n * W + m   // the bend is small: its opposite undoes it
      const part = (calm[k] * (1 - fx) + calm[k + 1] * fx) * (1 - fy) + (calm[k + W] * (1 - fx) + calm[k + W + 1] * fx) * fy, off = Math.hypot(I - i, J - j) / Q
      alpha = off > 0 ? beside : part
      const over = off > 0 ? smooth(0.5, 1, part) * (1 - smooth(0, FADE, off)) : 0
      if (over) { const [X, Y] = lens.at(u0 + (i + 0.5) / Q, v0 + (j + 0.5) / Q).map((p, k) => hold(Math.floor(p), (k ? h : w) - 1)), o = (Y * w + X) * 4; alpha += (1 - beside) * over * (1 - smooth(0.1, 0.25, Math.max(...[0, 1, 2].map(c => Math.abs(data[q + c] - data[o + c]))) / 255)) }
    }
    out[q + 3] = alpha * 255
  }
  return out
}

// The bare legs of parts are as thin as the edges of the holes and as bright as the plastic, so the cut-out loses
// pieces of them. Once their way is known they are made whole. legs: a line of points in the photo, how wide the
// leg is on both sides of it, and how far along it goes; all in pixels.
export function withLegs({ data, width, height }, legs) {
  const out = new Uint8ClampedArray(data)
  for (const { line, wide, long = Infinity } of legs) {
    let gone = 0
    for (let k = 1; k < line.length && gone < long; k++) {
      const [x0, y0] = line[k - 1], dx = line[k][0] - x0, dy = line[k][1] - y0, far = Math.hypot(dx, dy); if (!far) continue
      const end = Math.min(1, (long - gone) / far), r = wide + 1; gone += far
      for (let y = Math.max(0, Math.floor(Math.min(y0, y0 + dy * end) - r)); y <= Math.min(height - 1, Math.max(y0, y0 + dy * end) + r); y++) for (let x = Math.max(0, Math.floor(Math.min(x0, x0 + dx * end) - r)); x <= Math.min(width - 1, Math.max(x0, x0 + dx * end) + r); x++) {
        const t = Math.max(0, Math.min(end, ((x - x0) * dx + (y - y0) * dy) / far / far)), q = (y * width + x) * 4 + 3, a = 255 * smooth(wide + 1, wide - 1, Math.hypot(x - x0 - dx * t, y - y0 - dy * t)); if (a > out[q]) out[q] = a
      }
    }
  }
  return out
}

// The bare metal of these parts, for withLegs. Of a wire that is only the pin in the hole.
export const legsOf = (parts, lineOf, lens) => parts.flatMap(p => {
  const hole = p.ends.find(e => !e.startsWith('pin:')), line = hole && lineOf(p, hole, p.ends.find(e => e !== hole)), pitch = hole && lens.pitch(...lens.place(hole)); return line ? [{ line, wide: pitch * 0.12, ...(p.type === 'wire' && { long: pitch * 1.6 }) }] : []
})

export const boardOutline = ({ at, columns, edge }) => [[-1.2, -edge('top')], [columns + 0.2, -edge('top')], [columns + 0.2, LAST_V + edge('bottom')], [-1.2, LAST_V + edge('bottom')]].map(p => at(...p))

