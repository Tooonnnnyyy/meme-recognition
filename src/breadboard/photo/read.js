// Reads one photo carefully: where the board is, and whether two looks agree on it.
import { BOARDS, LAST_V, getBoard } from '../core/board.js'
import { apply, fitHomography } from '../vision/homography.js'
import { pitchAt, settle, slideColumns, turnAround } from '../vision/lattice.js'
import { turnRail } from '../vision/rails.js'
import { BoardTracker, railsBeside } from '../vision/tracker.js'
import { fitWarp } from '../vision/warp.js'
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
export function foundBy(seen, sure) { const lens = makeLens(seen); return { seen, lens, boardId: seen.boardId, columns: seen.columns, sure, cut: frame => cutOut(frame, lens, seen) } }

// The finder cannot read numbers: with one end of a board covered, or a board that looks
// the same from both sides, they can be off. A person taps the holes beside the printed
// 10 and 20. Returns null when the two are not ten rows apart.
export function renumber(found, ten, twenty) {
  const { seen, lens, sure } = found, last = seen.columns - 1, u = id => Math.round(lens.place(id)[0]), way = u(twenty) - u(ten); if (Math.abs(way) !== 10) return null
  const turned = way < 0, by = 9 - (turned ? last - u(ten) : u(ten)), { bend } = lens; if (!turned && !by) return foundBy(seen, sure)
  const was = (a, b) => (turned ? [last - (a - by), LAST_V - b] : [a - by, b]), now = (p, q) => (turned ? [last - p + by, LAST_V - q] : [p + by, q])
  const { top, bottom } = seen.rails || {}, rails = turned ? { top: turnRail(bottom, seen.boardId), bottom: turnRail(top, seen.boardId) } : { top, bottom }, slide = r => r && { ...r, phase: r.phase + by }
  return foundBy({ ...seen, H: slideColumns(turned ? turnAround(seen.H, seen.columns) : seen.H, -by), rails: { top: slide(rails.top), bottom: slide(rails.bottom) }, warp: null, place: (a, b) => now(...bend(...was(a, b))) }, true)
}

// When nothing was found, or in the wrong place: the four corner holes, tapped one after
// the other. Nobody hits them exactly, so the grid is then pulled onto the holes near it.
export function byHand(frame, { a1, j1, jEnd, aEnd }, boardId) {
  const { width, height } = frame, { columns, railGroups } = BOARDS[boardId], last = columns - 1, ends = [[0, LAST_V], [0, 0], [last, 0], [last, LAST_V]], taps = [a1, j1, jEnd, aEnd], H = fitHomography(ends, taps)
  const fine = settle(frame, H, columns), reach = pitchAt(H, last / 2, LAST_V / 2) * 0.8, near = fine && ends.every((p, k) => { const [x, y] = apply(fine.H, ...p); return Math.hypot(x - taps[k][0], y - taps[k][1]) < reach })
  if (!near) return foundBy({ H, columns, boardId, rails: null, width, height, warp: null }, true)
  const place = fitWarp(fine.H, columns, fine.spots), rails = railGroups ? railsBeside(frame, { ...fine, boardId }, place || undefined) : null
  return foundBy({ H: fine.H, columns, boardId, rails, width, height, warp: place?.data ?? null }, true)
}

// Every hole with its place on the photo, for finding the one under a finger.
const spots = new WeakMap()
export function nearestHole(lens, boardId, [x, y], reach = 1.5) {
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
