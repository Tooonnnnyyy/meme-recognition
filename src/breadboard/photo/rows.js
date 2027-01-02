// The rows of the board in the photo: which of them really have holes, and how they are
// counted on the board itself.
import { BOARDS, LAST_V, ROW_V } from '../core/board.js'
import { toGray } from '../vision/holes.js'
import { makeLikeness, prolonged, rowEvidence, settle, shiftGrid, spotsNear } from '../vision/lattice.js'
import { railFrom } from '../vision/rails.js'
import { railsBeside } from '../vision/tracker.js'
import { fitWarp } from '../vision/warp.js'
import { foundBy, renamed } from './read.js'

const STRIPS = [0, 1, 2, 3, 4, 7, 8, 9, 10, 11], DARK = 4, IN_VIEW = 4      // grey levels; holes of a row
const HOLES = 0.5, BARE = 0.25, REAL = 6, NONE = -1.5, AGREE = 0.4            // shares of a row; of 10, see rowEvidence; in holes
const KINDS = [...Object.values(BOARDS).sort((a, b) => a.columns - b.columns).map(b => b.id), 'full64'], rows = (from, to) => Array.from({ length: Math.max(0, to - from + 1) }, (_, k) => from + k)

// row (from 0): the share of its ten places that are darker than the plastic around them, or
// null where the photo ends. On real boards a row of holes has more than half, bare plastic or a table a fifth at most.
export function rowsSeen({ data, width, height }, lens, from, to) {
  const grey = ([x, y]) => {
    const i = Math.round(x), j = Math.round(y); if (!(i > 0 && j > 0 && i < width - 1 && j < height - 1)) return null; let sum = 0
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const q = ((j + b) * width + i + a) * 4; sum += data[q] * 0.3 + data[q + 1] * 0.59 + data[q + 2] * 0.11 }
    return sum / 9
  }
  const out = new Map()
  for (let u = from; u <= to; u++) {
    let seen = 0, dark = 0
    for (const v of STRIPS) { const [c, ...around] = [[0, 0], [-0.5, 0], [0.5, 0], [0, -0.5], [0, 0.5]].map(([a, b]) => grey(lens.at(u + a, v + b))); if (c === null || around.includes(null)) continue; seen++; if (Math.min(...around) - c > DARK) dark++ }
    out.set(u, seen < IN_VIEW ? null : dark / seen)
  }
  return out
}

// Is a place in the photo, with a ring round it?
const shownIn = (lens, { width, height }) => (u, v) => { const [x, y] = lens.at(u, v), r = lens.pitch(u, v) / 2; return x > r && y > r && x < width - r && y < height - r }

// The same for a closer look: how much a row resembles the holes of this very board, learnt from rows from to to.
// A row of holes has 8 or more of 10, the letters printed beyond the ends 5 at most, bare ground less than nothing.
function likely({ data, width, height }, { seen, lens }, from, to) {
  const look = makeLikeness(toGray(data, width * height), width, height, seen.H, rows(from, to).flatMap(u => STRIPS.map(v => lens.bend(u, v)))); return rowEvidence((u, v) => look(...lens.bend(u, v)), from, to)
}

// How the rows of a grid end: how many lie on bare ground beyond the last holes, and is there a row of holes beside
// them? In the middle of a board a plain part looks like bare ground too, so what lies between holes does not count.
function ends(found, frame) {
  const last = found.columns - 1, like = likely(frame, found, 0, last), line = rows(0, last).map(like), bare = l => { let n = 0, sum = 0; for (const e of l) { sum += Math.max(0, e); if (sum >= REAL) break; if (e < NONE) n++ } return n }
  return { bare: bare(line) + bare(line.reverse()), more: Math.max(like(-1), like(last + 1)) >= REAL }
}

// Do they end where the holes end? If not, the board is one that is not known here, or the grid lies wrong.
export function endsRight(found, frame) { const { bare, more } = ends(found, frame); return bare < 3 && !more }

// Does a stretch of six rows lie between the real ones? Then there are more holes half a row further on than on the rows.
// On real boards the difference is 0.05 at most, where a grid had slipped it was 0.3.
export function between({ columns, lens }, frame) {
  const on = rowsSeen(frame, lens, 0, columns - 1), off = rowsSeen(frame, lens, 0.5, columns - 1.5)
  return rows(0, columns - 7).some(from => { const all = rows(from, from + 5).filter(u => on.get(u) !== null && off.get(u + 0.5) !== null); return all.length > 4 && all.reduce((sum, u) => sum + off.get(u + 0.5) - on.get(u), 0) / all.length > 0.15 })
}

// With one half of the strip hidden or outside the photo, a rail beside the other half fills the place of two of its
// rows, and the row beyond those two shows no hole at all; or it lies outside the photo, and the two have a gap after
// every five holes. Then everything lies seven rows too far across. It is moved back when that puts the rail where
// rails are; if not, nobody can be sure of this grid. A small board has no rails, so that one is a piece of a longer one.
const MOVED = [[2, [3, 4], 7], [9, [8, 7], -7]]           // the row without a hole, the two beside it, and how far the rows are off
export function offRail(found, frame) {
  const open = openIn(frame, found), shown = shownIn(found.lens, frame), inView = v => rows(0, found.columns - 1).filter(u => shown(u, v)), share = (all, v) => all.filter(u => open(u, v)).length / all.length
  const gaps = ([v, w]) => { const all = inView(v).filter(u => shown(u, w)), half = found.columns / 2; return [all.filter(u => u < half), all.filter(u => u >= half)].some(part => rows(0, 5).some(p => { const gap = part.filter(u => u % 6 === p), rest = part.filter(u => u % 6 !== p); return gap.length > 1 && [v, w].every(r => share(gap, r) < 0.1 && share(rest, r) >= 0.7) })) }
  const off = MOVED.find(([out, two]) => { const a = inView(out); return two.some(v => { const b = inView(v); return b.length >= IN_VIEW && share(b, v) >= HOLES }) && (a.length < IN_VIEW ? gaps(two) : share(a, out) < 0.05) })?.[2]; if (!off) return found
  const boardId = BOARDS[found.boardId].railGroups ? found.boardId : 'half', { columns } = BOARDS[boardId], { width, height } = frame, fine = settle(frame, shiftGrid(found.seen.H, 0, off), columns), place = fine && fitWarp(fine.H, columns, fine.spots), rails = fine && railsBeside(frame, { ...fine, columns, boardId }, place || undefined)
  return rails?.[off > 0 ? 'top' : 'bottom']?.score ? { ...foundBy({ H: fine.H, columns, boardId, rails, width, height, warp: place?.data ?? null, print: null }, found.sure), others: found.others } : { ...found, sure: false }
}

// The holes stay where they are and get other numbers: counted from the other end if turned, then `by` rows
// further on. A row of holes, or two that can hardly be seen, that would come to lie before the first or after the
// last row proves a longer board, and so does a number that somebody has read on it (least). Null when no board is
// long enough, or when its other rows would lie on bare ground: then the numbers cannot be right. Numbers that are
// one too high ask for a 64th row, so the rails must show it.
function counted(found, { turned, by, least = 0 }, frame) {
  const slid = renamed(found, { turned, by }), end = by + found.columns - 1; if (!frame || !by) return slid
  const like = likely(frame, slid, by, end), holes = (from, to) => rows(Math.max(by, from), Math.min(end, to)).reduce((sum, u) => sum + Math.max(0, like(u)), 0) >= REAL
  const boardId = KINDS.slice(KINDS.indexOf(found.boardId)).find(id => BOARDS[id].columns >= least && !holes(BOARDS[id].columns, end)); if (!boardId || holes(by, -1)) return null
  const { columns } = BOARDS[boardId], shown = shownIn(slid.lens, frame); if (boardId === found.boardId && !rows(0, columns - 1).some(u => (u < by || u > end) && [0, 5, LAST_V].some(v => shown(u, v)))) return railed(slid, frame)
  const next = laidOn(slid, frame, boardId, Math.max(0, by), Math.min(columns - 1, end)) || ending(slid, frame, boardId, false); return ends(next, frame).bare < 3 && (boardId !== 'full64' || showsMore(next)) ? next : null
}

// Is one of the rows before the first number without holes? Then that is bare plastic or a printed letter.
function bareBefore(found, { turned, by }, frame) {
  if (!frame) return false; const last = found.columns - 1, like = likely(frame, found, 0, last); return rows(0, -by - 1).map(k => like(turned ? last - k : k)).some(e => e !== null && e < REAL)
}

// The board with its rows and letters as they are printed; names is what readPrint found. Null when they do not fit the holes.
export function asPrinted(found, names, frame = null) {
  let way = names, offset = 0, side = null, total = null
  if (names.twoWay) {
    // Two sets of numbers for two ways to hold it. The letters stand at both ends, each time with the a on the side whose
    // numbers begin there: if the photo shows only one end, they count. Otherwise the numbers that stand upright in it say
    // where a is. On a standing board none do; there the letters at the near end are read from the left, so a comes first.
    const last = found.columns - 1, [over, down] = found.lens.at(last / 2, 6).map((p, k) => p - found.lens.at(last / 2, 5)[k]), foot = Math.abs(down) > 0.3 * Math.abs(over) ? down : over, feet = w => (w.turned ? -foot : foot)
    // The two numbers of a row add up to the same everywhere. That tells how long the board is and how many rows lie before number 1.
    total = last + 2 + names.top.by + names.bottom.by; const before = total - 1 - BOARDS[total > BOARDS.half.columns + 4 ? 'full' : found.boardId].columns, start = w => (before % 2 ? w.by : before / 2)
    const begins = (w, v) => Boolean(frame) && shownIn(found.lens, frame)(w.turned ? last + w.by - start(w) : start(w) - w.by, v), top = begins(names.top, 0), bottom = begins(names.bottom, LAST_V)
    side = (top === bottom ? feet(names.top) >= feet(names.bottom) : top) ? 'top' : 'bottom'; way = { ...names[side], wide: true }; offset = start(way)
    if (way.turned) side = side === 'top' ? 'bottom' : 'top'
  } else if (found.columns >= BOARDS.full.columns && (way.by === -1 || way.by === -2) && !bareBefore(found, way, frame)) offset = way.by    // some long boards count from the second or third row
  const right = counted(found, { turned: way.turned, by: way.by - offset, least: names.least }, frame)
  // Numbers that are read along a lying board go with an a at the top, on every board looked at.
  return right && foundBy({ ...right.seen, print: offset || way.wide ? { by: offset, flipped: Boolean(way.wide), side, ...(side && { sum: total }) } : null }, right.sure)
}

// Do two looks put the same names on the holes that the photo shows?
export function alike(a, b, frame) {
  const shown = shownIn(a.lens, frame), near = (u, v) => { const [x, y] = a.lens.at(u, v), [p, q] = b.lens.at(u, v); return Math.hypot(x - p, y - q) < AGREE * a.lens.pitch(u, v) }
  return a.boardId === b.boardId && JSON.stringify(a.print) === JSON.stringify(b.print) && rows(0, a.columns - 1).every(u => [0, LAST_V].every(v => !shown(u, v) || near(u, v)))
}

// The two numbers a person is asked to tap when the rows do not fit, and others in case the photo does not show those.
// With the photo only pairs that can be in it, if the rows count from the other end, the likeliest mistake, or as they
// stand: ten apart, in a close-up five. None at all: then the person has to say which numbers there are.
const TENS = [10, 20, 30, 40, 50].map(n => [n, n + 10]), BETWEEN = TENS.map(p => p.map(n => n - 5)), FIVES = [...TENS, ...BETWEEN].map(([n]) => [n, n + 5]).sort((p, q) => p[0] - q[0])
export function rowsToTap(found, picture) {
  if (!picture) return found === 'mini' ? [[5, 15], ...TENS] : TENS
  const { lens, columns } = found, shown = shownIn(lens, picture), seen = n => n > 0 && n <= columns && [0, LAST_V].some(v => shown(n - 1, v))
  const pairs = list => [true, false].flatMap(turned => list.filter(p => p.every(n => seen(turned ? columns + 1 - n : n)))), far = [...pairs(TENS), ...pairs(BETWEEN)]
  return [...new Set((far.length ? far : pairs(FIVES)).map(String))].map(p => p.split(',').map(Number))
}

// A person taps two holes of row `row` that are printed with these numbers. Returns null when they are not that far apart,
// or when the first one lies where this grid has no such row: then the grid lies wrong, and other numbers would not help.
export function renumber(found, one, two, [n, m] = rowsToTap(found.boardId)[0], frame = null, row = 'a') {
  const last = found.columns - 1, [u, v] = found.lens.place(one), [s, t] = found.lens.place(two), way = Math.round(s) - Math.round(u); if (!way || Math.abs(way) !== Math.abs(m - n) || ![ROW_V[row], LAST_V - ROW_V[row]].includes(Math.round(v)) || Math.abs(t - v) > 1.5) return null
  const turned = way * (m - n) < 0, by = n - 1 - (turned ? last - Math.round(u) : Math.round(u)), right = asPrinted(found, { turned, by, wide: (turned === v > LAST_V / 2) === ROW_V[row] > LAST_V / 2, least: Math.max(n, m) }, frame); return right && { ...right, sure: true }
}

// The same on the photo itself: a close-up can turn out to be a longer board, and every row
// of holes that can be seen must have a number afterwards. Null when the taps do not fit.
export function byTwoTaps(found, frame, one, two, numbers, row) {
  const right = renumber(found, one, two, numbers, frame, row); if (!right) return null
  const now = resized(right, frame, true), beside = [...rowsSeen(frame, now.lens, -40, -2), ...rowsSeen(frame, now.lens, now.columns + 1, now.columns + 40)].filter(([, share]) => share !== null && share >= HOLES).length; return beside < 3 ? now : null
}

// Is a hole open to the eye, or does something lie on it? Learnt from the holes of this board, most of which are open.
function openIn({ data, width, height }, { seen, lens, columns }) { const look = makeLikeness(toGray(data, width * height), width, height, seen.H, rows(0, columns - 1).flatMap(u => STRIPS.map(v => lens.bend(u, v)))); return (u, v) => look(...lens.bend(u, v))?.shape > 0.7 }

// Nobody could read the numbers: one hole to hold against the print. It is in the photo, if possible open and on the
// edge, where letters and numbers are easy to follow, with a round number, and as near to the middle as there is.
export function holeToAsk(found, picture, frame = null) {
  const { lens, columns } = found, shown = shownIn(lens, picture), open = frame ? openIn(frame, found) : () => true, plain = n => (n % 5 ? 2 : n % 10 ? 1 : 0), far = (u, v) => { const [x, y] = lens.at(u, v); return Math.hypot(x - picture.width / 2, y - picture.height / 2) }
  const all = rows(1, columns).flatMap(n => Object.entries(ROW_V).filter(([, v]) => shown(n - 1, v)).map(([row, v]) => ({ id: row + n, cost: plain(n) + (v % LAST_V ? 3 : 0) + (open(n - 1, v) ? 0 : 6), far: far(n - 1, v) })))
  return all.sort((p, q) => p.cost - q.cost || p.far - q.far)[0]?.id ?? null
}

// A second hole to name, in the same line of holes: ten rows on, or as far as the photo reaches.
export function otherToAsk(found, picture, one, frame = null) {
  const { lens, columns } = found, shown = shownIn(lens, picture), open = frame ? openIn(frame, found) : () => true, [row] = one, from = +one.slice(1), way = (columns + 1) / 2 - from, far = n => Math.abs(n - from), cost = n => (far(n) === 10 ? 0 : far(n) === 5 ? 1 : 2) * 100 - far(n) - (way * (n - from) > 0 ? 0.5 : 0) + (open(n - 1, ROW_V[row]) ? 0 : 300)
  return row + rows(1, columns).filter(n => n !== from && far(n) <= 10 && shown(n - 1, ROW_V[row])).sort((a, b) => cost(a) - cost(b))[0]
}

// Close-ups of a long board can pass for a short one and the other way round. Holes that go
// on beyond the grid, or a grid that goes on beyond the holes, tell. known: somebody has read the numbers.
export const resized = (found, frame, known) => railed(lastRow(fitted(found, frame, known), frame, known), frame)

function fitted(found, frame, known) {
  const { boardId, columns } = found; if (!BOARDS[boardId].railGroups) return found
  const seen = rowsSeen(frame, found.lens, -40, columns + 10), holes = u => seen.get(u) !== null && seen.get(u) >= HOLES, bare = u => seen.get(u) !== null && seen.get(u) <= BARE
  const count = (test, from, to) => { let n = 0; for (let u = from; u <= to; u++) if (test(u)) n++; return n }
  // The letters one row beyond the end look like holes as well, so that row says nothing.
  if (boardId === 'half') {
    let first = 0; if (!known && count(holes, -6, -2) >= 3) while (first > -33 && (holes(first - 1) || holes(first - 2))) first--
    return first < 0 || count(holes, columns + 1, columns + 5) >= 3 ? laidOn(first ? renamed(found, { turned: false, by: -first }) : found, frame, 'full', -first, columns - 1 - first) || found : found
  }
  const short = BOARDS.half.columns
  return known && count(bare, short + 1, short + 10) >= 4 && count(holes, short + 1, columns - 1) <= 1 && count(holes, 0, short - 1) >= 10 ? ending(found, frame, 'half') : found
}

// The rails of a long board stand in the middle of it, also where it has a 64th row: there they lie half a hole further
// on. Is this such a board, when its rows are counted `by` further on? Both rails have to be seen and to agree.
const halfOn = (r, by) => { const d = r.phase + r.jump / 2 + by - BOARDS.full64.railStart; return Math.abs(d - 6 * Math.round(d / 6)) < 0.15 }
const showsMore = ({ seen: { rails } }, by = 0) => [rails?.top, rails?.bottom].every(r => r?.score && halfOn(r, by))

// Some rails step one hole aside in the middle of the board. A photo of one half does not show that step, and there a
// board of 63 rows looks like one of 64. So where the middle, or one of the rails, is not in view, the row itself has
// to show holes.
function hasMore(found, frame, by) {
  const { seen: { rails }, lens, columns } = found, both = [rails?.top, rails?.bottom].filter(r => r?.score), shown = shownIn(lens, frame), middle = [25, 37].every(u => [-3, LAST_V + 3].some(v => shown(u, v))), at = by ? -1 : columns
  return both.length > 0 && both.every(r => halfOn(r, by)) && ((both.length > 1 && middle) || rowsSeen(frame, lens, at, at).get(at) > BARE)
}

// Its 64th row, where the photo shows the place: after the last or before the first. Known numbers stay with their rows.
function lastRow(found, frame, known) {
  const { columns, lens, print, sure } = found, by = found.boardId === 'full' ? [0, 1].find(n => hasMore(found, frame, n)) : undefined, shown = shownIn(lens, frame); if (by === undefined || ![0, 5, LAST_V].some(v => shown(by ? -1 : columns, v))) return found
  const start = by ? foundBy({ ...renamed(found, { turned: false, by }).seen, print: known ? { flipped: false, side: null, ...print, by: (print?.by || 0) - by } : null }, sure) : found; return laidOn(start, frame, 'full64', by, columns - 1 + by) || found
}

// The board with the rails that lie beside its rows now. Where parts hide them there, what was seen of them
// before still holds, if this kind of board can have its rails in that place.
function withRails({ seen, lens, sure }, frame, spots = null) {
  let pitch = 0; for (let u = 0; u < seen.columns; u += 3) for (const v of [0, LAST_V]) { const [x, y] = lens.at(u, v); if (x > 0 && y > 0 && x < frame.width && y < frame.height) pitch = Math.max(pitch, lens.pitch(u, v)) }
  const { gray, points } = spots || spotsNear(frame, Math.max(3, Math.round(pitch / 2))), now = railsBeside(frame, { ...seen, gray, points }, lens.bend), { railStart } = BOARDS[seen.boardId]
  const rail = side => { const r = seen.rails?.[side], old = r?.score && railFrom(r, r.phase, seen.boardId); return !now[side]?.score && old && Math.abs(old.phase + old.jump / 2 - railStart) < 0.7 ? old : now[side] }
  return foundBy({ ...seen, rails: { top: rail('top'), bottom: rail('bottom') } }, sure)
}

// Rails repeat every six rows: where rows were counted anew they may have to begin with another group of five.
function railed(now, frame) {
  const { railStart } = BOARDS[now.boardId], { top, bottom } = now.seen.rails || {}; return [top, bottom].some(r => r && Math.abs(r.phase + r.jump / 2 - railStart) > 2) ? withRails(now, frame) : now
}

// The same grid on a shorter or a longer board: nothing moves, it only ends sooner or later.
const ending = (found, frame, boardId, sure = found.sure) => withRails(foundBy({ ...found.seen, columns: BOARDS[boardId].columns, boardId }, sure), frame)

// The grid `start` as a board of this kind. Rows first to last lie on their holes and stay there, as far as the photo
// shows them; the others come from the holes that follow them.
function laidOn(start, frame, boardId, first, last) {
  const { columns } = BOARDS[boardId], { width, height } = frame, { lens } = start, shown = shownIn(lens, frame), own = rows(first, last).flatMap(u => STRIPS.filter(v => shown(u, v)).map(v => [u, v, ...lens.at(u, v)])); if (own.length < 40) return null
  const fine = prolonged(frame, { H: start.seen.H, bend: lens.bend }, own, columns), next = foundBy({ H: fine.H, columns, boardId, rails: start.seen.rails, width, height, warp: fine.place?.data ?? null, print: start.print }, start.sure)
  return own.every(([u, v, x, y]) => { const [p, q] = next.lens.at(u, v); return Math.hypot(x - p, y - q) < 0.3 * lens.pitch(u, v) }) ? withRails(next, frame, fine) : null
}
