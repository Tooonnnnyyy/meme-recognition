// Reads the row numbers printed along the two long sides of a board.
//
// The finder counts holes. With one end hidden its row 1 can be some rows off, and it
// cannot tell one end of a board from the other. The print can. Every way the numbers
// may run predicts a whole list of them; the list that fits the photo best wins, if it
// wins clearly. A covered or misread number then does no harm.
import { BOARDS, LAST_V } from '../core/board.js'
import { runModel } from './reader.js'

const PER = 16, SIDE = 24, OUT = 0.95             // pixels per hole, size of a piece, and how far its middle lies outside the strip
const MOST = 63, REACH = 45                       // the highest number on any board; how many rows the count may be off

// How digits can stand: which way they are read and where their feet are, in (u, v).
const STANCE = [[[1, 0], [0, 1]], [[-1, 0], [0, -1]], [[0, -1], [1, 0]], [[0, 1], [-1, 0]]]
// Three ways to print them, each as [stance with row 1 on the left, stance with row 1 on the
// right]: upright on a standing board, upright on a lying one, and that upside down.
const STYLES = [[2, 3], [0, 1], [1, 0]], WIDE = 1

// One square piece of the photo per hole, just outside the strip, with u to the right.
function pieceAt({ data, width, height }, lens, c, v) {
  const reach = SIDE / 2 / PER, [a, b, d, e] = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => lens.at(c + x * reach, v + y * reach)), out = new Float32Array(SIDE * SIDE); let lost = 0
  const light = (m, n) => { const q = (n * width + m) * 4; return data[q] * 0.3 + data[q + 1] * 0.59 + data[q + 2] * 0.11 }
  for (let y = 0, k = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++, k++) {
    let sum = 0, got = 0
    for (let n = 0; n < 4; n++) { // four looks per pixel, so that a sharp photo is averaged, not skipped through
      const s = (x + 0.25 + (n & 1) * 0.5) / SIDE, t = (y + 0.25 + (n >> 1) * 0.5) / SIDE
      const px = (a[0] * (1 - s) + b[0] * s) * (1 - t) + (d[0] * (1 - s) + e[0] * s) * t, py = (a[1] * (1 - s) + b[1] * s) * (1 - t) + (d[1] * (1 - s) + e[1] * s) * t, i = Math.floor(px), j = Math.floor(py)
      if (!(i >= 0 && j >= 0 && i < width - 1 && j < height - 1)) continue
      const f = px - i, g = py - j; sum += (light(i, j) * (1 - f) + light(i + 1, j) * f) * (1 - g) + (light(i, j + 1) * (1 - f) + light(i + 1, j + 1) * f) * g; got++
    }
    out[k] = got ? sum / got : NaN; if (!got) lost++
  }
  if (lost > SIDE * SIDE * 0.1) return null
  // How much there is to see around its middle: nothing on bare plastic.
  const inner = []; for (let y = 4; y < SIDE - 4; y++) for (let x = 4; x < SIDE - 4; x++) inner.push(out[y * SIDE + x])
  inner.sort((a, b) => a - b); return { piece: evened(out), range: inner[Math.floor(inner.length * 0.95)] - inner[Math.floor(inner.length * 0.05)] }
}

// Brightness against the middle one, in units of the usual distance from it: a shadow or
// a grey board then looks like any other.
export function evened(piece) {
  const known = piece.filter(z => z === z).sort(), n = known.length, middle = (known[(n - 1) >> 1] + known[n >> 1]) / 2; let spread = 0; for (const z of known) spread += Math.abs(z - middle)
  spread = spread / n * 2 + 5; return piece.map(z => (z === z ? (z - middle) / spread : 0))
}

function turnedPiece(piece, [read, down]) {
  const out = new Float32Array(piece.length), m = (SIDE - 1) / 2
  for (let j = 0, k = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++, k++) { const a = i - m, b = j - m; out[k] = piece[(a * read[1] + b * down[1] + m) * SIDE + a * read[0] + b * down[0] + m] }
  return out
}

// What the network says about a piece, for every number r: how much likelier is this picture
// with r printed here than with nothing? As logarithms, so that the pieces can be added up.
const HIDDEN = 0.15, STRAY = 0.03                 // a number nobody can see; a mark where none belongs
const BARE = new Array(MOST + 1).fill(Math.log(HIDDEN / (1 - STRAY)))
function weigh(z, at) {
  const seen = 1 / (1 + Math.exp(-z[at])), share = (from, n) => { let top = -Infinity, sum = 0; for (let k = 0; k < n; k++) top = Math.max(top, z[at + from + k]); const out = []; for (let k = 0; k < n; k++) { out.push(Math.exp(z[at + from + k] - top)); sum += out[k] } return out.map(p => p / sum) }
  const tens = share(1, 7), units = share(8, 10), bare = (1 - STRAY) * (1 - seen) + STRAY * seen + 5e-5
  return Array.from({ length: MOST + 1 }, (_, r) => Math.log(((1 - HIDDEN) * seen * tens[Math.floor(r / 10)] * units[r % 10] * 60 + HIDDEN * (1 - seen) + 5e-5) / bare))
}

// clues[side][stance][c]: a list by number, or nothing where the photo ends. The answer says
// how to count: from the other end if turned, then `by` rows further on.
const ENOUGH = 15, AHEAD = 10
export function namesFrom(clues, columns) {
  const last = columns - 1, ways = []
  STYLES.forEach((pair, style) => { for (const turned of [false, true]) for (const step of [1, 5]) for (let by = -REACH; by <= REACH; by++) {
    const way = { turned, by, step, wide: style === WIDE, gain: 0, read: 0, top: 0, bottom: 0 }
    for (const side of ['top', 'bottom']) {
      const list = clues[side][pair[+turned]]
      for (let c = 0; c < columns; c++) { const r = (turned ? last - c : c) + by + 1; if (!list[c] || r < 0 || r > MOST || (r % step && r !== 1)) continue; way[side] += list[c][r]; if (list[c][r] > 1) way.read++ }
    }
    way.gain = way.top + way.bottom; ways.push(way)
  } })
  const lead = key => { const best = ways.reduce((a, b) => (b[key] > a[key] ? b : a)), next = ways.reduce((a, b) => (b[key] > a && (b.turned !== best.turned || b.by !== best.by) ? b[key] : a), 0); return { ...best, ahead: best[key] - next } }
  const both = lead('gain'), top = lead('top'), bottom = lead('bottom'), clear = (way, key) => way[key] > ENOUGH && way.ahead > AHEAD
  // Some boards number each side from its own left, so that the two run against each other.
  if (clear(top, 'top') && clear(bottom, 'bottom') && top.top + bottom.bottom - both.gain > ENOUGH) return { twoWay: true, top, bottom }
  return clear(both, 'gain') && both.read > 2 ? both : null
}

// Returns how the rows are counted on the board, or null when the photo does not show it.
export function readPrint(model, frame, lens, boardId) {
  if (!BOARDS[boardId].railGroups) return null // the small boards have no numbers
  const n = model.classes.length, clues = { top: STANCE.map(() => []), bottom: STANCE.map(() => []) }, spots = []
  for (const side of ['top', 'bottom']) for (let c = 0; c < lens.columns; c++) { const spot = pieceAt(frame, lens, c, side === 'top' ? -OUT : LAST_V + OUT); if (spot) spots.push({ side, c, ...spot }) }
  if (!spots.length) return null
  // Most places are bare: only the others are worth the network's time.
  const ranges = spots.map(s => s.range).sort((a, b) => a - b), least = Math.min(20, 0.16 * ranges[Math.floor(ranges.length * 0.85)])
  for (const { side, c, piece, range } of spots) STANCE.forEach((way, k) => { if (range < least) { clues[side][k][c] = BARE; return } const { x, w } = runModel(model, turnedPiece(piece, way), SIDE, SIDE); clues[side][k][c] = weigh(x, (w + 1) * n) })
  return namesFrom(clues, lens.columns)
}
