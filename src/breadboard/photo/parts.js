// Cuts the parts out of a photo of a breadboard without knowing what they are. A board
// repeats itself from hole to hole: whatever differs from the same spot at the
// neighbouring holes was put there by a person.
import { LAST_V, kindOf } from '../core/board.js'
import { invert, solve } from '../vision/homography.js'

const Q = 12                                // samples from one hole to the next
// Neighbours to compare with: some close by, some beyond the widest part.
const STRIP = [-15, -11, -8, -5, -3, -2, -1, 1, 2, 3, 5, 8, 11, 15], RAIL = [-24, -18, -12, -6, 6, 12, 18, 24]
const ROWS = [0, 1, 2, 3, 4, 7, 8, 9, 10, 11]
const FADE = 3                              // holes
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

// How much every spot of the flattened board looks like a part: 0 to 1.
function difference(frame, lens, { boardId, rails }) {
  const { columns, railGroups } = kindOf(boardId), edge = side => (railGroups ? (rails?.[side]?.near ?? 2.8) + 2 : 1.5), u0 = -1.1, v0 = -edge('top'), W = Math.round((columns + 1.2) * Q), Hh = Math.round((LAST_V + edge('top') + edge('bottom')) * Q)
  const { data, width: w, height: h } = frame, tone = [0, 1, 2].map(() => new Float32Array(W * Hh).fill(NaN))
  for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) {
    const [x, y] = lens.at(u0 + (i + 0.5) / Q, v0 + (j + 0.5) / Q), a = Math.floor(x - 0.5), b = Math.floor(y - 0.5); if (!(a >= 0 && b >= 0 && a < w - 1 && b < h - 1)) continue
    const fx = x - 0.5 - a, fy = y - 0.5 - b, q = (b * w + a) * 4, at = c => (data[q + c] * (1 - fx) + data[q + 4 + c] * fx) * (1 - fy) + (data[q + w * 4 + c] * (1 - fx) + data[q + w * 4 + 4 + c] * fx) * fy, r = at(0), g = at(1), l = at(2), k = j * W + i
    tone[0][k] = (r * 0.3 + g * 0.59 + l * 0.11) / 255; tone[1][k] = (r - g) / 255; tone[2][k] = (l - g) / 255
  }
  flatten(tone, W, Hh, u0, v0)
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
  // Rails are seldom printed quite straight: there the match may sit a little beside.
  const out = new Float32Array(W * Hh)
  for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, slack = inRail[j] ? 3 : 0; if (Number.isNaN(tone[0][k])) continue
    let least = Infinity; for (let b = -slack; b <= slack; b++) { const m = k + b * W; if (j + b < 0 || j + b >= Hh || Number.isNaN(usual[0][m])) continue; const d = Math.abs(tone[0][k] - usual[0][m]) + 1.5 * (Math.abs(tone[1][k] - usual[1][m]) + Math.abs(tone[2][k] - usual[2][m])); if (d < least) least = d }
    out[k] = least === Infinity ? 0 : least
  }
  // Single odd samples are noise; a part fills its surroundings.
  const calm = new Float32Array(W * Hh)
  for (let j = 1; j < Hh - 1; j++) for (let i = 1; i < W - 1; i++) { list.length = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) list.push(out[(j + b) * W + i + a]); list.sort((a, b) => a - b); calm[j * W + i] = smooth(0.1, 0.24, list[4]) }
  fill(calm, W, Hh); sweep(calm, W, Hh)
  return { calm, W, Hh, u0, v0 }
}

// Takes the light of the room out: a smooth hill of brightness over the bare plastic
// between the holes, found in spite of everything that lies on it.
function flatten(tone, W, Hh, u0, v0) {
  const spots = []; for (const r of ROWS) for (let u = 0.5; u < (W / Q) - 1; u++) { const i = Math.round((u - u0) * Q - 0.5), j = Math.round((r + (r === 4 || r === 11 ? -0.5 : 0.5) - v0) * Q - 0.5), t = tone[0][j * W + i]; if (!Number.isNaN(t) && t > 0.04) spots.push([(i - W / 2) / W, (j - Hh / 2) / Hh, t]) }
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
// beside it steps back; what reaches over the edge fades into that within a few holes.
export function cutOut(frame, lens, seen, beside = 0.5) {
  const { calm, W, Hh, u0, v0 } = difference(frame, lens, seen), { data, width: w, height: h } = frame, out = new Uint8ClampedArray(data), back = invert(seen.H), bend = lens.bend, hold = (x, most) => Math.max(0, Math.min(most, x))
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const z = back[6] * x + back[7] * y + back[8], a = (back[0] * x + back[1] * y + back[2]) / z, b = (back[3] * x + back[4] * y + back[5]) / z, q = (y * w + x) * 4
    let alpha = beside
    if (a > u0 - FADE && b > v0 - FADE && a < u0 + W / Q + FADE && b < v0 + Hh / Q + FADE) {
      const [p, r] = bend(a, b), I = (2 * a - p - u0) * Q - 0.5, J = (2 * b - r - v0) * Q - 0.5, i = hold(I, W - 1.001), j = hold(J, Hh - 1.001), m = Math.floor(i), n = Math.floor(j), fx = i - m, fy = j - n, k = n * W + m   // the bend is small: its opposite undoes it
      const part = (calm[k] * (1 - fx) + calm[k + 1] * fx) * (1 - fy) + (calm[k + W] * (1 - fx) + calm[k + W + 1] * fx) * fy, off = Math.hypot(I - i, J - j) / Q
      alpha = off > 0 ? beside + (1 - beside) * smooth(0.5, 1, part) * (1 - smooth(0, FADE, off)) : part
    }
    out[q + 3] = alpha * 255
  }
  return out
}

export const boardOutline = (lens, { boardId, rails }) => { const { columns, railGroups } = kindOf(boardId), e = side => (railGroups ? (rails?.[side]?.near ?? 2.8) + 2 : 1.5); return [[-1.2, -e('top')], [columns + 0.2, -e('top')], [columns + 0.2, LAST_V + e('bottom')], [-1.2, LAST_V + e('bottom')]].map(p => lens.at(...p)) }

