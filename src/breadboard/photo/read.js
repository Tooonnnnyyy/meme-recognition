// Reads one photo carefully: where the board is, and whether two looks agree on it.
import { BOARDS, LAST_V, getBoard } from '../core/board.js'
import { fitHomography } from '../vision/homography.js'
import { pitchAt, settle, slideColumns, spotsNear, turnAround } from '../vision/lattice.js'
import { turnRail } from '../vision/rails.js'
import { BoardTracker, railsBeside } from '../vision/tracker.js'
import { fitWarp, recounted } from '../vision/warp.js'
import { makeLens } from './lens.js'
import { boardOutline, cutOut } from './parts.js'
import { looksReal } from './real.js'

const SIZES = [1600, 1280, 2000], AGREE = 0.4          // longest sides in pixels; in holes

function look(frame) {
  const tracker = new BoardTracker(); let seen = null
  for (let k = 0; k < 3; k++) seen = tracker.update(frame) || seen
  if (!seen) return null
  const { H, place, columns, boardId, rails, spots } = seen, now = { H, place, columns, boardId, rails, spots, width: frame.width, height: frame.height }
  return looksReal(frame, makeLens(now)) ? now : null
}

// How far apart two looks put the same holes, in holes. The photo may be of any size.
function apart(a, b) {
  if (a.boardId !== b.boardId) return Infinity
  const A = makeLens(a), B = makeLens(b), k = a.width / b.width; let most = 0
  for (const id of ['a2', 'j2', `a${a.columns - 1}`, `j${a.columns - 1}`, `e${a.columns >> 1}`]) { const [x, y] = A.hole(id), [p, q] = B.hole(id), [u, v] = A.place(id); most = Math.max(most, Math.hypot(x - p * k, y - q * k) / A.pitch(u, v)) }
  return most
}

// take(size): the photo with its longest side `size` pixels long. Everything that comes
// back is in pixels of the first size. sure: two looks put every hole in the same place.
export function findInPhoto(take, { sizes = SIZES, tell = () => {} } = {}) {
  const looks = []; let best = null, sure = false
  for (const size of sizes) {
    const now = look(take(size)); tell(now); if (!now) continue
    const twin = looks.find(l => apart(l, now) < AGREE); looks.push(now)
    if (twin) { best = twin; sure = true; break }
  }
  best ||= looks.sort((a, b) => b.spots - a.spots)[0]; if (!best) return null
  const { width, height } = take(sizes[0]), k = width / best.width, H = best.H.map((v, i) => (i < 6 ? v * k : v))
  return foundBy({ H, columns: best.columns, boardId: best.boardId, rails: best.rails, width, height, warp: best.place.data ?? null }, sure)
}

// Plain data in, so that it can come from a worker.
export function foundBy(seen, sure) { const lens = makeLens(seen); return { seen, lens, boardId: seen.boardId, columns: seen.columns, print: seen.print || null, sure, cut: frame => cutOut(frame, lens, seen) } }

// The same board with its rows counted anew: from the other end if turned, then `by` rows
// further on. Every hole stays where it is on the photo and only gets another name.
export function renamed({ seen, sure }, { turned, by }) {
  const { top, bottom } = seen.rails || {}, rails = turned ? { top: turnRail(bottom, seen.boardId), bottom: turnRail(top, seen.boardId) } : { top, bottom }, slide = r => r && { ...r, phase: r.phase + by }
  return foundBy({ ...seen, H: slideColumns(turned ? turnAround(seen.H, seen.columns) : seen.H, -by), rails: { top: slide(rails.top) ?? null, bottom: slide(rails.bottom) ?? null }, warp: recounted(seen.warp, { turned, by }, seen.columns) ?? null, print: null }, sure)
}

// When nothing was found, or in the wrong place: the four corner holes, tapped one after
// the other. Nobody hits them exactly, and on a long board a third of a hole at a corner makes
// a whole row in the middle. So each tap counts as the hole beside it, then the grid is pulled
// onto all holes near it. Never sure. Null when the four do not go round a board.
export function byHand(frame, { a1, j1, jEnd, aEnd }, boardId) {
  const way = round([a1, j1, jEnd, aEnd], Math.hypot(frame.width, frame.height) * 0.02); if (!way) return null
  // Seen from above, a board whose a lies at the top goes round the other way.
  const flipped = way < 0, taps = flipped ? [j1, a1, aEnd, jEnd] : [a1, j1, jEnd, aEnd], print = flipped ? { by: 0, flipped, side: null } : null
  const { width, height } = frame, { columns, railGroups } = BOARDS[boardId], last = columns - 1, ends = [[0, LAST_V], [0, 0], [last, 0], [last, LAST_V]], rough = fitHomography(ends, taps); if (!rough) return null
  const corners = taps.map((p, k) => holeBeside(frame, p, pitchAt(rough, ...ends[k]))), H = fitHomography(ends, corners) || rough, fine = settle(frame, H, columns), plain = foundBy({ H, columns, boardId, rails: null, width, height, warp: null, print }, false); if (!fine) return plain
  const place = fitWarp(fine.H, columns, fine.spots), rails = railGroups ? railsBeside(frame, { ...fine, boardId }, place || undefined) : null, hand = foundBy({ H: fine.H, columns, boardId, rails, width, height, warp: place?.data ?? null, print }, false)
  return ends.every((e, k) => { const [x, y] = hand.lens.at(...e); return Math.hypot(x - corners[k][0], y - corners[k][1]) < 0.6 * hand.lens.pitch(...e) }) ? hand : plain
}

// The nearest hole to a tap that is less than half a hole beside it; the tap itself where none can be seen.
function holeBeside({ data, width, height }, [x, y], pitch) {
  const r = Math.round(pitch * 3), x0 = Math.max(0, Math.round(x) - r), y0 = Math.max(0, Math.round(y) - r), w = Math.min(width, Math.round(x) + r) - x0, h = Math.min(height, Math.round(y) + r) - y0; if (w < 9 || h < 9) return [x, y]
  const piece = new Uint8ClampedArray(w * h * 4); for (let j = 0; j < h; j++) piece.set(data.subarray(((y0 + j) * width + x0) * 4, ((y0 + j) * width + x0 + w) * 4), j * w * 4)
  let best = [x, y], least = 0.45 * pitch; for (const p of spotsNear({ data: piece, width: w, height: h }, Math.max(3, Math.round(pitch * 0.5))).points) { const d = Math.hypot(p.x + x0 - x, p.y + y0 - y); if (d < least) { least = d; best = [p.x + x0, p.y + y0] } }
  return best
}

// Which way round four corners go: 1 or -1, or 0 when they cross over or lie too close together.
function round(corners, least) {
  const turns = corners.map((p, k) => { const q = corners[(k + 1) % 4], r = corners[(k + 2) % 4], a = [q[0] - p[0], q[1] - p[1]], b = [r[0] - q[0], r[1] - q[1]], l = Math.hypot(...a), m = Math.hypot(...b); return l < least || m < least ? 0 : (a[0] * b[1] - a[1] * b[0]) / l / m })
  return turns.every(s => s > 0.05) ? 1 : turns.every(s => s < -0.05) ? -1 : 0
}

// Every hole with its place on the photo, for finding the one under a finger. Whoever
// touches the row after the last one means that row and not the last.
const spots = new WeakMap()
export function nearestHole(lens, boardId, [x, y], reach = 0.75) {
  if (!spots.has(lens)) spots.set(lens, getBoard(boardId).holes.map(h => ({ id: h.id, at: lens.hole(h.id) })).filter(h => h.at))
  let best = null, d = Infinity
  for (const h of spots.get(lens)) { const e = Math.hypot(h.at[0] - x, h.at[1] - y); if (e < d) { d = e; best = h } }
  return best && d <= reach * lens.pitch(...lens.place(best.id)) ? best : null
}

// The part of the photo with something plugged in, as a box: from the cut-out, in
// which everything that is not bare board is solid.
export function busyPart(cut, lens, seen, margin = 2.6) {
  const { columns, width: w, height: h } = seen, full = [], STEP = 0.25
  for (let u = 0; u < columns; u++) {
    let n = 0, all = 0
    for (let v = 0; v <= LAST_V; v += STEP) for (let s = -0.5; s < 0.5; s += STEP) { const [x, y] = lens.at(u + s, v), a = Math.round(x), b = Math.round(y); if (a < 0 || b < 0 || a >= w || b >= h) continue; all++; if (cut[(b * w + a) * 4 + 3] > 150) n++ }
    full.push(all ? n / all : 0)
  }
  const busy = full.map((s, u) => [s, u]).filter(([s, u]) => s > 0.06 && (full[u - 1] > 0.03 || full[u + 1] > 0.03)).map(([, u]) => u), from = busy.length ? busy[0] - margin : 0, to = busy.length ? busy.at(-1) + margin : columns - 1
  const corners = busy.length ? [[from, -3.5], [to, -3.5], [to, LAST_V + 3.5], [from, LAST_V + 3.5]].map(p => lens.at(...p)) : boardOutline(lens, seen), xs = corners.map(p => p[0]), ys = corners.map(p => p[1])
  const x = Math.max(0, Math.min(...xs)), y = Math.max(0, Math.min(...ys)); return { x, y, w: Math.min(w, Math.max(...xs)) - x, h: Math.min(h, Math.max(...ys)) - y }
}
