// Reads one photo carefully: where the board is, and whether two looks agree on it.
import { BOARDS, LAST_V, getBoard, provenBy } from '../core/board.js'
import { fitHomography } from '../vision/homography.js'
import { pitchAt, rowsBetween, settle, slideColumns, spotsNear, turnAround } from '../vision/lattice.js'
import { turnRail } from '../vision/rails.js'
import { BoardTracker, railsBeside } from '../vision/tracker.js'
import { fitWarp, recounted } from '../vision/warp.js'
import { makeLens } from './lens.js'
import { boardOutline, cutOut } from './parts.js'
import { looksReal } from './real.js'

const SIZES = [1600, 1280, 2000], AGREE = 0.4          // longest sides in pixels; in holes
const CLEAR = 5                                        // the lead an end gives (see placeColumns): a row of something flat, table or part, is worth no more

function look(frame) {
  const tracker = new BoardTracker(); let seen = null
  // Where the first search finds nothing, the next one in the same photo would not either.
  for (let k = 0; k < 3; k++) { seen = tracker.update(frame) || seen; if (!seen) return null }
  const { H, place, columns, boardId, rails, spots, lead } = seen, now = { H, place, columns, boardId, rails, spots, lead, width: frame.width, height: frame.height }
  return looksReal(frame, makeLens(now)) ? now : null
}

// How far apart two looks put the holes that the photo shows, in holes. It may be of any size. Along a
// long board one of them may count from the other end or begin some rows further on: what the holes are
// called is for the numbers to say. But no row in view may be missing in one of them.
export function apart(a, b) {
  if (a.boardId !== b.boardId) return Infinity
  const A = makeLens(a), B = makeLens(b), k = a.width / b.width, last = a.columns - 1, off = (u, v, s, t) => { const [x, y] = A.at(u, v), [p, q] = B.at(s, t); return Math.hypot(x - p * k, y - q * k) / A.pitch(u, v) }
  const rowsOf = (lens, { width, height }) => Array.from({ length: last + 1 }, (_, u) => u).filter(u => [0, 5, LAST_V].some(v => { const [x, y] = lens.at(u, v); return x > 0 && y > 0 && x < width && y < height })), shown = rowsOf(A, a), others = rowsOf(B, b), middle = shown[shown.length >> 1]; let least = Infinity
  for (const turned of shown.length > 4 ? [false, true] : []) {
    const side = v => (turned ? LAST_V - v : v), ends = s => off(middle, 0, s, side(0)) + off(middle, LAST_V, s, side(LAST_V)); let here = 0; for (let s = 1; s <= last; s++) if (ends(s) < ends(here)) here = s
    const there = u => here + (turned ? middle - u : u - middle), back = s => middle + (turned ? here - s : s - here), inside = u => u >= 0 && u <= last
    if (shown.every(u => inside(there(u))) && others.every(s => inside(back(s)))) least = Math.min(least, Math.max(...[shown[1], middle, shown.at(-2)].flatMap(u => [0, 7, LAST_V].map(v => off(u, v, there(u), side(v))))))
  }
  return least
}

// take(size): the photo with its longest side `size` pixels long. Everything that comes
// back is in pixels of the first size. sure: two looks put every hole in the same place, and one of them at
// least saw where the board ends; with both ends under parts any count would fit as well. Otherwise the
// others come along, for the numbers may still show that two of them mean the same.
export function findInPhoto(take, { sizes = SIZES, tell = () => {} } = {}) {
  const looks = []; let best = null, sure = false
  for (const size of sizes) {
    const now = look(take(size)); tell(now); if (!now) continue
    const twin = looks.find(l => apart(l, now) < AGREE); looks.push(now)
    if (twin) { best = twin; sure = Math.max(twin.lead, now.lead) > CLEAR; break }
  }
  best ||= looks.sort((a, b) => b.spots - a.spots)[0]; if (!best) return null
  const { width, height } = take(sizes[0]), laid = ({ H, columns, boardId, rails, place, width: w }) => foundBy({ H: H.map((v, i) => (i < 6 ? v * width / w : v)), columns, boardId, rails, width, height, warp: place.data ?? null }, sure)
  return sure ? laid(best) : { ...laid(best), others: looks.filter(l => l !== best).map(laid) }
}

// Plain data in, so that it can come from a worker.
export function foundBy(seen, sure) { const lens = makeLens(seen); return { seen, lens, boardId: seen.boardId, columns: seen.columns, print: seen.print || null, sure, cut: frame => cutOut(frame, lens, seen) } }

// The same board once somebody has marked a leg in a rail that nobody could see: then that rail is there.
export function provenIn(found, holes) { const rails = provenBy(found.seen.rails, holes); return rails === found.seen.rails ? found : { ...found, ...foundBy({ ...found.seen, rails }, found.sure) } }

// Beside the strip no rail was found. Is there any plastic? Some boards had a rail snapped off. Light differs from end to
// end, so every place is held against the plastic between the holes close by. What parts hide does not look like plastic
// either, but they never hide all of it. Of what lies outside the photo nobody knows.
const BARE = 0.3
export function edged(found, { data, width, height }) {
  const { lens, columns, seen } = found, lost = ['top', 'bottom'].filter(side => seen.rails?.[side]?.score === 0); if (!lost.length) return found
  const ink = (u, v) => { const [x, y] = lens.at(u, v).map(Math.round), k = (y * width + x) * 4; return x < 0 || y < 0 || x >= width || y >= height ? null : [data[k], data[k + 1], data[k + 2]] }, sum = c => c[0] + c[1] + c[2] + 1
  const snapped = side => {
    const from = d => (side === 'top' ? -d : LAST_V + d); let like = 0, all = 0
    for (let u = 0.5; u < columns - 1; u++) {
      const near = [-3, -2, -1, 0, 1, 2, 3].flatMap(s => [-1.5, -0.5, 0.75, 1.1].map(d => ink(Math.max(0.5, Math.min(columns - 1.5, u + s)), from(d)))).filter(Boolean).sort((a, b) => sum(a) - sum(b)), own = near[Math.floor(near.length * 0.7)]; if (near.length < 6) continue
      for (const d of [2.3, 3.3, 4.3]) { const c = ink(u, from(d)); if (!c) continue; all++; const k = sum(c) / sum(own); if (k > 0.72 && k < 1.45 && Math.hypot(...c.map((x, t) => x / k - own[t])) < 0.16 * Math.max(...own)) like++ }
    }
    return all >= columns && like < all * BARE
  }
  const gone = lost.filter(snapped); return gone.length ? { ...found, ...foundBy({ ...seen, rails: { ...seen.rails, ...Object.fromEntries(gone.map(side => [side, { ...seen.rails[side], off: true }])) } }, found.sure) } : found
}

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
  const { width, height } = frame, { columns, railGroups } = BOARDS[boardId], round4 = last => [[0, LAST_V], [0, 0], [last, 0], [last, LAST_V]], ends = round4(columns - 1), rough = fitHomography(ends, taps); if (!rough) return null
  const corners = taps.map((p, k) => holeBeside(frame, p, pitchAt(rough, ...ends[k]))), H = fitHomography(ends, corners) || rough, plain = foundBy({ H, columns, boardId, rails: null, width, height, warp: null, print }, false)
  // Some long boards have 64 rows and nobody counts them, so the strip itself has to tell.
  const strip = boardId === 'full' && rowsBetween(frame, H, corners), kind = strip && ['full', 'full64'].find(id => BOARDS[id].columns === strip.columns), fine = kind ? settle(frame, strip.H, strip.columns, 31) : settle(frame, H, columns); if (!fine) return plain
  const seen = { columns: fine.columns, boardId: kind || boardId }, place = fitWarp(fine.H, fine.columns, fine.spots), rails = railGroups ? railsBeside(frame, { ...fine, ...seen }, place || undefined) : null, hand = foundBy({ H: fine.H, ...seen, rails, width, height, warp: place?.data ?? null, print }, false)
  return round4(fine.columns - 1).every((e, k) => { const [x, y] = hand.lens.at(...e), near = ([p, q]) => Math.hypot(x - p, y - q) < 0.6 * hand.lens.pitch(...e); return near(taps[k]) || near(corners[k]) }) ? edged(hand, frame) : plain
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
// which everything that is not bare board is solid. Rails count as well, but the lines printed
// beside them leave traces in it, so there it takes twice as much.
export function busyPart(cut, lens, seen, margin = 2.6) {
  const { columns, width: w, height: h, rails } = seen, STEP = 0.25, parts = [[0, LAST_V], ...(rails?.top?.score ? [[0.6 - lens.edge('top'), -1.5]] : []), ...(rails?.bottom?.score ? [[LAST_V + 1.5, LAST_V + lens.edge('bottom') - 0.6]] : [])]
  const share = (u, from, to) => { let n = 0, all = 0; for (let v = from; v <= to; v += STEP) for (let s = -0.5; s < 0.5; s += STEP) { const [x, y] = lens.at(u + s, v), a = Math.round(x), b = Math.round(y); if (a < 0 || b < 0 || a >= w || b >= h) continue; all++; if (cut[(b * w + a) * 4 + 3] > 150) n++ } return all ? n / all : 0 }
  const full = Array.from({ length: columns }, (_, u) => Math.max(...parts.map((p, k) => share(u, ...p) * (k ? 0.5 : 1))))
  const busy = full.map((s, u) => [s, u]).filter(([s, u]) => s > 0.06 && (full[u - 1] > 0.03 || full[u + 1] > 0.03)).map(([, u]) => u), from = busy.length ? busy[0] - margin : 0, to = busy.length ? busy.at(-1) + margin : columns - 1
  const corners = busy.length ? [[from, -3.5], [to, -3.5], [to, LAST_V + 3.5], [from, LAST_V + 3.5]].map(p => lens.at(...p)) : boardOutline(lens, seen), xs = corners.map(p => p[0]), ys = corners.map(p => p[1])
  const x = Math.max(0, Math.min(...xs)), y = Math.max(0, Math.min(...ys)); return { x, y, w: Math.min(w, Math.max(...xs)) - x, h: Math.min(h, Math.max(...ys)) - y }
}
