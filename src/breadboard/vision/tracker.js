// Keeps hold of one board from frame to frame, always in the same frame of reference:
// column 1 on the left, row j on top, as printed.
import { BOARDS, LAST_V, getBoard, kindOf } from '../core/board.js'
import { fitHomography, apply } from './homography.js'
import { boardSteps, census, findBoard, gridSlip, matchSpots, shiftGrid, slideColumns, spotFinder, turnAround } from './lattice.js'
import { columnSlip, findRails, railAlong, railColours, railSpot, turnRail } from './rails.js'
import { fitWarp } from './warp.js'

const same = (u, v) => [u, v]
export const PLUS_BY_DEFAULT = { top: 'near', bottom: 'far' }
const OTHER = { top: 'bottom', bottom: 'top', near: 'far', far: 'near' }

// Which row is plus, by the printed lines. On all boards looked at the lines of both rails come in the same order from
// one edge to the other, so a faint pair goes by the clearer one.
const CLEAR = 0.06
const plusOf = (lean, side) => { const own = lean[side], both = own - lean[OTHER[side]], way = Math.abs(own) > CLEAR ? own : Math.abs(both) > CLEAR ? both : 0; return way ? (way > 0 ? 'near' : 'far') : null }

// The rails as the page gets them. Both of a board are alike, so one that cannot be seen is taken to lie like the other.
// sign: 'seen' when the printed lines tell plus from minus, 'guessed' when it is only what most makers do.
function signed(rails, lean, boardId) {
  const { railGroups, railStart } = BOARDS[boardId]
  return Object.fromEntries(['top', 'bottom'].map(side => {
    const own = rails[side], { near = 2.8, phase = railStart, gap = 1, jump = 0 } = rails[OTHER[side]] || {}, plus = plusOf(lean, side)
    return [side, railGroups ? { ...(own || { near, phase, gap, jump, slant: 0, stretch: 0, score: 0 }), plus: plus || PLUS_BY_DEFAULT[side], sign: own && plus ? 'seen' : 'guessed' } : null]
  }))
}

// The rails beside a grid that is known to be right.
export function railsBeside(frame, { gray, H, columns, boardId, points }, place) { const rails = findRails({ gray, H, boardId, points }, frame.width, frame.height, place); return signed(rails, railColours(frame, H, rails, columns, place), boardId) }

// Where a hole is on this very board, in board units. Rails differ from maker to maker. straight: leave out how
// askew they are in the photo.
export function holePlace(id, boardId = 'half', rails = null, straight = false) {
  const hole = getBoard(boardId).byId.get(id); if (!hole) return null
  if (hole.kind !== 'rail') return [hole.u, hole.v]
  const side = id[0] === 'T' ? 'top' : 'bottom', { railGroups, railStart } = kindOf(boardId), rail = { near: 2.8, phase: railStart, plus: PLUS_BY_DEFAULT[side], ...rails?.[side], ...(straight && { slant: 0, stretch: 0 }) }
  const [u, far] = railSpot(rail, railGroups, railAlong(+id.slice(2) - 1, railGroups, rail.jump), (id[1] === '+') !== (rail.plus === 'near')); return [u, side === 'top' ? -far : LAST_V + far]
}
export const holeSpot = (seen, id) => { const p = holePlace(id, seen.boardId, seen.rails); return p && apply(seen.H, ...seen.place(...p)) }

// Pixel distance between neighbouring holes near the middle of the board.
export function pitchOf(H, columns) { const a = apply(H, columns / 2, 5.5), b = apply(H, columns / 2 + 1, 5.5), c = apply(H, columns / 2, 6.5); return Math.sqrt(Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))) }

const SAFE = 0.35                    // a smaller move cannot be mistaken for another hole
const cornersOf = (H, columns) => [[0, 0], [columns - 1, 0], [columns - 1, LAST_V], [0, LAST_V]].map(([u, v]) => apply(H, u, v))
const offBy = (H, spots) => spots.reduce((s, [u, v, x, y]) => { const [a, b] = apply(H, u, v); return s + Math.hypot(a - x, b - y) }, 0) / spots.length

// The board a moment later. Null when in doubt: then the whole picture is searched.
function follow(frame, last, finder) {
  const { width, height } = frame, { columns, boardId } = last, { gray } = finder, ends = boardSteps(last.H, columns, width, height); if (!ends) return null
  const points = finder.fitting(last.H, ...ends)
  let H = last.H, spots = null
  const refit = reach => { spots = matchSpots(H, columns, points, reach, last.place); return spots.length >= 50 && (H = fitHomography(spots.map(s => [s[0], s[1]]), spots.map(s => [s[2], s[3]]))) }
  for (const reach of [0.45, 0.34, 0.25]) if (!refit(reach)) return null
  const old = cornersOf(last.H, columns), jump = cornersOf(H, columns).reduce((s, [x, y], k) => Math.max(s, Math.hypot(x - old[k][0], y - old[k][1])), 0) / pitchOf(H, columns)
  if (jump > 3) return null
  let count = census(H, columns, points, width, height)
  // Moved by about one hole the picture looks almost the same: then the gap in the
  // middle and the ends of the strip have to say whether the numbers still fit.
  const changed = count.marks.some((m, k) => m !== null && last.count.marks[k] !== null && Math.abs(m - last.count.marks[k]) > 0.25)
  if (jump > SAFE || changed) {
    const { du, dv } = gridSlip(gray, width, height, H, columns, boardId)
    if (Math.abs(du) > 2) return null
    if (du || dv) { H = shiftGrid(H, du, dv); if (!refit(0.34)) return null; count = census(H, columns, points, width, height) }
  }
  spots = matchSpots(H, columns, points, 0.34, fitWarp(H, columns, spots, 0.9))
  const error = offBy(H, spots) / pitchOf(H, columns)
  if (error > Math.max(0.075, last.error * 1.6) || count.filled < last.count.filled * 0.82) return null
  return { ...last, H, spots, gray, points, count, error, fresh: false }
}

export class BoardTracker {
  constructor() { this.generation = 0; this.reset() }
  reset() { this.last = null; this.lost = 0; this.forget() }
  forget() { this.turn = 0; this.age = 0; this.rails = { top: null, bottom: null }; this.plus = { top: 0, bottom: 0 }; this.generation++ }

  // null when no board is visible. `generation` changes when everything learnt about
  // single holes must be forgotten, because the frame of reference changed.
  update(frame) {
    if (this.frame !== frame) { this.frame = frame; this.finder = spotFinder(frame) }          // a photo is looked at several times
    const now = (this.last && follow(frame, this.last, this.finder)) || this.search(frame)
    if (!now) { if (++this.lost > 12) this.last = null; return null }
    this.lost = 0
    now.width = frame.width; now.height = frame.height
    now.place = fitWarp(now.H, now.columns, now.spots, 0.9) || same
    // Rails and colours are checked often at first, then only now and then.
    if (now.fresh || this.age < 6 || this.age % 12 === 0) this.look(frame, now)
    this.age++
    this.last = now
    return { H: now.H, place: now.place, columns: now.columns, boardId: now.boardId, rails: signed(this.rails, this.plus, now.boardId), generation: this.generation, spots: now.spots.length, hidden: now.hidden, lead: now.lead, pitch: pitchOf(now.H, now.columns), sure: Math.abs(this.turn) > 0.5 }
  }

  search(frame) {
    const found = findBoard(frame, this.finder); if (!found) return null
    const before = this.last
    if (before && before.boardId === found.boardId) {
      // Same board again: choose the reading that continues the old one.
      const [x, y] = apply(before.H, 2, 0), [p, q] = apply(found.H, 2, 0), T = turnAround(found.H, found.columns), [r, s] = apply(T, 2, 0)
      if (Math.hypot(r - x, s - y) < Math.hypot(p - x, q - y)) { found.H = T; found.spots = matchSpots(T, found.columns, found.points) }
    } else this.forget()
    found.error = offBy(found.H, found.spots) / pitchOf(found.H, found.columns)
    found.count = census(found.H, found.columns, found.points, frame.width, frame.height)
    found.fresh = true
    return found
  }

  look(frame, now) {
    const rails = findRails(now, frame.width, frame.height, now.place), slip = columnSlip(rails, now.boardId)
    if (slip) { this.move(now, slideColumns(now.H, slip)); for (const side of [rails.top, rails.bottom]) if (side) side.phase -= slip }
    const keep = (a, b) => (b && (!a || b.score > a.score * 0.8) ? b : a)
    this.rails = { top: keep(this.rails.top, rails.top), bottom: keep(this.rails.bottom, rails.bottom) }
    const lean = railColours(frame, now.H, rails, now.columns, now.place), way = lean.top - lean.bottom
    for (const side of ['top', 'bottom']) this.plus[side] = this.plus[side] && lean[side] ? (this.plus[side] + lean[side]) / 2 : this.plus[side] || lean[side]
    // Most makers print red inside on the j side and outside on the a side.
    if (Math.abs(way) > CLEAR) this.turn += Math.sign(way)
    if (this.turn < -0.5) this.turnRound(now)
  }

  // Also called when a person says that the page has the board upside down.
  turnRound(now = this.last) {
    if (!now) return
    this.turn = Math.abs(this.turn) + 1
    this.rails = { top: turnRail(this.rails.bottom, now.boardId), bottom: turnRail(this.rails.top, now.boardId) }
    this.plus = { top: this.plus.bottom, bottom: this.plus.top }
    this.move(now, turnAround(now.H, now.columns))
  }

  move(now, H) { now.H = H; now.spots = matchSpots(H, now.columns, now.points); now.count = census(H, now.columns, now.points, now.width, now.height); now.place = fitWarp(H, now.columns, now.spots) || same; this.generation++ }
}
