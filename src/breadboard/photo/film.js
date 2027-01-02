// The pieces an X-ray of a photo is made of: the film itself, the metal inside the
// board, and the way of the current. Plain numbers only; view.js puts them on a canvas.
import { getBoard } from '../core/board.js'
import { clipOf } from '../core/circuit.js'

// Just under the plastic, so that it stays under its own holes: drawn at its true depth, a
// clip seen from the side would lie half a row beside them and seem to belong to the next one.
export const METAL_DEPTH = 0.2
const HALF = 0.37, OVER = 0.44              // half the width of a clip, and how far it reaches past its last hole

const FILM = [[0, 8, 20, 36], [0.3, 13, 38, 62], [0.6, 46, 102, 142], [1, 206, 234, 250]]
const ramp = (() => { const out = new Uint8ClampedArray(256 * 3); for (let i = 0; i < 256; i++) { const t = i / 255, k = FILM.findIndex((s, n) => n && t <= s[0]), a = FILM[k - 1], b = FILM[k], f = (t - a[0]) / (b[0] - a[0]); for (let c = 0; c < 3; c++) out[i * 3 + c] = a[c + 1] + (b[c + 1] - a[c + 1]) * f } return out })()

// The picture as film: plastic goes dark, every rim and edge stays as a fine light line.
export function filmOf(data, w, h, radius) {
  const r = Math.max(1, Math.round(radius)), light = new Float32Array(w * h), sum = new Float64Array((w + 1) * (h + 1)), out = new Uint8ClampedArray(w * h * 4)
  for (let i = 0, q = 0; i < light.length; i++, q += 4) light[i] = (data[q] * 0.3 + data[q + 1] * 0.59 + data[q + 2] * 0.11) / 255
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += light[y * w + x]; sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row } }
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1)
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), near = (sum[y1 * (w + 1) + x1] - sum[y0 * (w + 1) + x1] - sum[y1 * (w + 1) + x0] + sum[y0 * (w + 1) + x0]) / ((y1 - y0) * (x1 - x0))
      const edge = light[y * w + x] - near, t = 0.17 + 0.1 * near + (edge > 0 ? 1.15 * edge : -0.28 * edge), k = (Math.max(0, Math.min(1, t)) * 255 | 0) * 3, q = (y * w + x) * 4
      out[q] = ramp[k]; out[q + 1] = ramp[k + 1]; out[q + 2] = ramp[k + 2]; out[q + 3] = 255
    }
  }
  return out
}

// The clip that holds `hole`, as seen through the lens: its outline, the two springs
// that pinch a leg at every hole, and its two ends.
export function metalOf(lens, boardId, hole) {
  const board = getBoard(boardId), net = clipOf(board, hole), spots = board.holes.filter(h => h.net === net).map(h => lens.place(h.id)), long = Math.abs(spots.at(-1)[0] - spots[0][0]) > 1
  const along = long ? 0 : 1, lo = Math.min(...spots.map(s => s[along])), hi = Math.max(...spots.map(s => s[along])), across = spots[0][1 - along]
  const at = (s, side) => (long ? lens.at(s, across + side, METAL_DEPTH) : lens.at(across + side, s, METAL_DEPTH)), steps = []
  for (let s = lo - OVER, n = Math.ceil((hi - lo + 2 * OVER) / 0.25), k = 0; k <= n; k++) steps.push(s + (hi - lo + 2 * OVER) * k / n)
  const outline = [...steps.map(s => at(s, -HALF)), ...[...steps].reverse().map(s => at(s, HALF))]
  const pinch = s => 0.2 - 0.13 * Math.exp(-(((s - Math.round(s - lo) - lo) / 0.16) ** 2)), springs = [-1, 1].map(side => steps.flatMap(s => [s, Math.min(hi + OVER, s + 0.125)]).map(s => at(s, side * pinch(s))))
  return { net, outline, springs, ends: [at(lo - OVER, 0), at(hi + OVER, 0)], middle: at((lo + hi) / 2, 0) }
}

// One hole per clip, for everything that can be seen between two columns. there: does the photo show this hole's rail?
export function clipsBetween(boardId, from, to, there = () => true) {
  const board = getBoard(boardId), seen = new Map()
  for (const h of board.holes) if (!seen.has(h.net) && (h.kind === 'rail' ? there(h.id) : h.u >= from && h.u <= to)) seen.set(h.net, h.id)
  return [...seen.values()]
}

// The way from one hole to another inside their common clip.
export function insideMetal(lens, from, to) {
  const a = lens.place(from), b = lens.place(to), n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2)), points = [lens.at(...a)]
  for (let k = 0; k <= n; k++) points.push(lens.at(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, METAL_DEPTH))
  return [...points, lens.at(...b)]
}

export function measure(points) { const at = [0]; for (let k = 1; k < points.length; k++) at.push(at[k - 1] + Math.hypot(points[k][0] - points[k - 1][0], points[k][1] - points[k - 1][1])); return { points, at, total: at.at(-1) } }
export function pointAt({ points, at, total }, s) { const t = Math.max(0, Math.min(total, s)); let k = 1; while (k < at.length - 1 && at[k] < t) k++; const f = (t - at[k - 1]) / (at[k] - at[k - 1] || 1), a = points[k - 1], b = points[k]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f] }
export function piece(path, from, to) { const a = Math.max(0, from), b = Math.min(path.total, to); return b - a <= 0 ? [] : [pointAt(path, a), ...path.points.filter((_, k) => path.at[k] > a && path.at[k] < b), pointAt(path, b)] }

// Where a picture goes in a window: no empty edges, and as large as the part that
// matters (`keep`, in picture pixels) allows. whole: show all of `keep`, even with edges.
// keep.hold: 'right' when a window too narrow for all of it should rather lose the left.
export function fitPicture([w, h], keep, width, height, whole = false) {
  const inside = Math.min(width / keep.w, height / keep.h), scale = whole ? inside : Math.max(width / w, height / h, inside)
  const put = (size, room, a, b, hold) => { const middle = hold && b * scale > room ? a + b - room / scale / 2 : a + b / 2; return size * scale <= room ? (room - size * scale) / 2 : Math.min(0, Math.max(room - size * scale, room / 2 - middle * scale)) }
  return { scale, x: put(w, width, keep.x, keep.w, keep.hold === 'right'), y: put(h, height, keep.y, keep.h) }
}

const CLOSEST = 6
// by: how much closer, round the point [x, y] of the window; then moved by [dx, dy].
export function zoomPicture(fit, [w, h], [width, height], by, [x, y], [dx, dy] = [0, 0]) {
  const scale = Math.min(CLOSEST, Math.max(Math.min(width / w, height / h), fit.scale * by)), k = scale / fit.scale
  const put = (at, size, room) => (size * scale <= room ? (room - size * scale) / 2 : Math.min(room / 2, Math.max(room / 2 - size * scale, at)))
  return { scale, x: put(x - (x - fit.x) * k + dx, w, width), y: put(y - (y - fit.y) * k + dy, h, height) }
}
