// The rows of the board in the photo: which of them really have holes, and how they are
// counted on the board itself.
import { BOARDS, LAST_V } from '../core/board.js'
import { fitHomography } from '../vision/homography.js'
import { settle, spotsNear } from '../vision/lattice.js'
import { railsBeside } from '../vision/tracker.js'
import { fitWarp } from '../vision/warp.js'
import { foundBy, renamed } from './read.js'

const STRIPS = [0, 1, 2, 3, 4, 7, 8, 9, 10, 11], DARK = 4, IN_VIEW = 4      // grey levels; holes of a row
const HOLES = 0.5, BARE = 0.25                                                // shares of a row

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

// The board with its rows and letters as they are printed; names is what readPrint found.
export function asPrinted(found, names) {
  let way = names, offset = 0, side = null
  if (names.twoWay) {
    // Two rows of numbers for two ways to hold it: the one that stands upright in the photo counts.
    const middle = (found.columns - 1) / 2, down = found.lens.at(middle, 6)[1] - found.lens.at(middle, 5)[1], feet = w => (w.turned ? -down : down), sum = names.top.by + names.bottom.by
    side = feet(names.top) >= feet(names.bottom) ? 'top' : 'bottom'; way = { ...names[side], wide: true }; offset = sum % 2 ? way.by : sum / 2
    if (way.turned) side = side === 'top' ? 'bottom' : 'top'
  } else if (found.boardId === 'full' && (way.by === -1 || way.by === -2)) offset = way.by    // some long boards count from the second or third row
  const { seen } = renamed(found, { turned: way.turned, by: way.by - offset })
  // Numbers that are read along a lying board go with an a at the top, on every board looked at.
  return foundBy({ ...seen, print: offset || way.wide ? { by: offset, flipped: Boolean(way.wide), side } : null }, found.sure)
}

// The two rows a person is asked for when the numbers do not fit, and two others in case the photo shows neither.
export const rowsToTap = boardId => (boardId === 'mini' ? [[5, 15]] : [[10, 20], [30, 40], [50, 60]])

// A person taps the two holes in row a that are printed with these numbers. Returns null when they are not that far apart.
export function renumber(found, one, two, [n, m] = rowsToTap(found.boardId)[0]) {
  const last = found.columns - 1, [u, v] = found.lens.place(one), way = Math.round(found.lens.place(two)[0]) - Math.round(u); if (Math.abs(way) !== m - n) return null
  const turned = way < 0, by = n - 1 - (turned ? last - Math.round(u) : Math.round(u)); return { ...asPrinted(found, { turned, by, wide: turned === v > LAST_V / 2 }), sure: true }
}

// The same on the photo itself: a close-up can turn out to be a longer board, and every row
// of holes that can be seen must have a number afterwards. Null when the taps do not fit.
export function byTwoTaps(found, frame, one, two, numbers) {
  const right = renumber(found, one, two, numbers); if (!right) return null
  const now = resized(right, frame, true), beside = [...rowsSeen(frame, now.lens, -40, -2), ...rowsSeen(frame, now.lens, now.columns + 1, now.columns + 40)].filter(([, share]) => share !== null && share >= HOLES).length; return beside < 3 ? now : null
}

// Nobody could read the numbers: one hole to hold against the print. It has a round number, lies
// on the edge, where letters and numbers are easy to follow, in view and as near to the middle as there is.
export function holeToAsk({ lens, boardId, columns }, { width, height }) {
  const numbers = boardId === 'mini' ? [5, 10, 15] : [10, 20, 30, 40, 50, 60], inside = ([x, y]) => x > 0 && y > 0 && x < width && y < height
  const all = numbers.filter(n => n <= columns).flatMap(n => ['a', 'j'].map(l => ({ id: `${l}${n}`, at: lens.hole(`${l}${n}`) }))), far = ({ at: [x, y] }) => Math.hypot(x - width / 2, y - height / 2)
  const seen = all.filter(h => inside(h.at)); return (seen.length ? seen : all).sort((p, q) => far(p) - far(q))[0].id
}

// Close-ups of a long board can pass for a short one and the other way round. Holes that go
// on beyond the grid, or a grid that goes on beyond the holes, tell. known: somebody has read the numbers.
// Rails repeat every six rows: after rows were counted anew they may have to begin with another group of five.
export function resized(found, frame, known) {
  const now = fitted(found, frame, known), { railStart } = BOARDS[now.boardId], { top, bottom } = now.seen.rails || {}
  return [top, bottom].some(r => r && Math.abs(r.phase + r.jump / 2 - railStart) > 2) ? withRails(now.seen, frame, now) : now
}

function fitted(found, frame, known) {
  const { boardId, columns } = found; if (!BOARDS[boardId].railGroups) return found
  const rows = rowsSeen(frame, found.lens, -40, columns + 10), holes = u => rows.get(u) !== null && rows.get(u) >= HOLES, bare = u => rows.get(u) !== null && rows.get(u) <= BARE
  const count = (test, from, to) => { let n = 0; for (let u = from; u <= to; u++) if (test(u)) n++; return n }
  // The letters one row beyond the end look like holes as well, so that row says nothing.
  if (boardId === 'half') {
    let first = 0; if (!known && count(holes, -6, -2) >= 3) while (first > -33 && (holes(first - 1) || holes(first - 2))) first--
    return first < 0 || count(holes, columns + 1, columns + 5) >= 3 ? laidOn(found, frame, -first) || found : found
  }
  const short = BOARDS.half.columns
  return known && count(bare, short + 1, short + 10) >= 4 && count(holes, short + 1, columns - 1) <= 1 && count(holes, 0, short - 1) >= 10 ? cut(found, frame) : found
}

// The same grid on a short board: nothing moves, it only ends sooner.
const cut = (found, frame) => withRails({ ...found.seen, columns: BOARDS.half.columns, boardId: 'half' }, frame, found)

// Rows that are known to be right, and the rails that lie beside them.
function withRails(seen, frame, { lens, sure }) {
  let pitch = 0; for (let u = 0; u < seen.columns; u += 3) for (const v of [0, LAST_V]) { const [x, y] = lens.at(u, v); if (x > 0 && y > 0 && x < frame.width && y < frame.height) pitch = Math.max(pitch, lens.pitch(u, v)) }
  return foundBy({ ...seen, rails: railsBeside(frame, { ...seen, ...spotsNear(frame, Math.max(3, Math.round(pitch / 2))) }, lens.bend) }, sure)
}

// The short grid moved on by some rows and made longer. It stays where it is; only the rows
// that are new come from the holes that follow.
function laidOn(found, frame, by) {
  const { columns } = BOARDS.full, boardId = 'full', start = by ? renamed(found, { turned: false, by }) : found, fine = settle(frame, start.seen.H, columns, true); if (!fine) return null
  const own = [...rowsSeen(frame, start.lens, by, by + found.columns - 1)].filter(([, share]) => share !== null).map(([u]) => u), holes = [...own.flatMap(u => STRIPS.map(v => [u, v, ...start.lens.at(u, v)])), ...fine.spots.filter(([u]) => u < by || u >= by + found.columns)]
  const H = fitHomography(holes.map(([u, v]) => [u, v]), holes.map(([, , x, y]) => [x, y])), place = H && fitWarp(H, columns, holes, 0.5); if (!H) return null
  const rails = railsBeside(frame, { ...fine, H, columns, boardId }, place || undefined), { width, height } = frame, next = foundBy({ H, columns, boardId, rails, width, height, warp: place?.data ?? null, print: found.print }, found.sure)
  return own.every(u => [0, LAST_V].every(v => { const [x, y] = start.lens.at(u, v), [p, q] = next.lens.at(u, v); return Math.hypot(x - p, y - q) < 0.3 * start.lens.pitch(u, v) })) ? next : null
}
