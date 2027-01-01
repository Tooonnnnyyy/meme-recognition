// Keeps hold of one board from frame to frame, always in the same frame of reference:
// column 1 on the left, row j on top, as printed.
import { LAST_V, getBoard, kindOf } from '../core/board.js'
import { fitHomography, apply } from './homography.js'
import { census, findBoard, gridSlip, matchSpots, shiftGrid, slideColumns, spotsNear, turnAround } from './lattice.js'
import { columnSlip, findRails, railColours, turnRail } from './rails.js'
import { fitWarp } from './warp.js'

const same = (u, v) => [u, v]
const PLUS_BY_DEFAULT = { top: 'near', bottom: 'far' }
// Which row of a rail is plus: the red one, or what most makers do when no colour shows.
const plusOf = (lean, side) => (Math.abs(lean) < 0.05 ? PLUS_BY_DEFAULT[side] : lean > 0 ? 'near' : 'far')
const leanOf = tint => (tint ? Math.max(-1, Math.min(1, tint.near - tint.far)) : 0)

// The rails beside a grid that is known to be right.
export function railsBeside(frame, { gray, H, columns, boardId }, place) {
  const rails = findRails({ gray, H, boardId }, frame.width, frame.height, place), tint = railColours(frame, H, rails, columns, place)
  return Object.fromEntries(['top', 'bottom'].map(side => [side, rails[side] && { ...rails[side], plus: plusOf(leanOf(tint[side]), side) }]))
}

// Where a hole is on this very board, in board units. Rails differ from maker to maker.
export function holePlace(id, boardId = 'half', rails = null) {
  const hole = getBoard(boardId).byId.get(id); if (!hole) return null
  if (hole.kind !== 'rail') return [hole.u, hole.v]
  const side = id[0] === 'T' ? 'top' : 'bottom', rail = rails?.[side], near = rail?.near ?? 2.8, plus = rail?.plus || PLUS_BY_DEFAULT[side]
  const row = (id[1] === '+') === (plus === 'near') ? near : near + 1, k = +id.slice(2) - 1
  return [(rail?.phase ?? kindOf(boardId).railStart) + k + Math.floor(k / 5), side === 'top' ? -row : LAST_V + row]
}
export const holeSpot = (seen, id) => { const p = holePlace(id, seen.boardId, seen.rails); return p && apply(seen.H, ...seen.place(...p)) }

// Pixel distance between neighbouring holes near the middle of the board.
export function pitchOf(H, columns) { const a = apply(H, columns / 2, 5.5), b = apply(H, columns / 2 + 1, 5.5), c = apply(H, columns / 2, 6.5); return Math.sqrt(Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))) }

const SAFE = 0.35                    // a smaller move cannot be mistaken for another hole
const cornersOf = (H, columns) => [[0, 0], [columns - 1, 0], [columns - 1, LAST_V], [0, LAST_V]].map(([u, v]) => apply(H, u, v))
const offBy = (H, spots) => spots.reduce((s, [u, v, x, y]) => { const [a, b] = apply(H, u, v); return s + Math.hypot(a - x, b - y) }, 0) / spots.length

// The board a moment later. Null when in doubt: then the whole picture is searched.
function follow(frame, last) {
  const { width, height } = frame, { columns, boardId } = last, { gray, points } = spotsNear(frame, last.radius)
  let H = last.H, spots = null
  const refit = reach => { spots = matchSpots(H, columns, points, reach); return spots.length >= 50 && (H = fitHomography(spots.map(s => [s[0], s[1]]), spots.map(s => [s[2], s[3]]))) }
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
  spots = matchSpots(H, columns, points, 0.34)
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
    const now = (this.last && follow(frame, this.last)) || this.search(frame)
    if (!now) { if (++this.lost > 12) this.last = null; return null }
    this.lost = 0
    now.width = frame.width; now.height = frame.height
    now.place = fitWarp(now.H, now.columns, now.spots) || same
    // Rails and colours are checked often at first, then only now and then.
    if (now.fresh || this.age < 6 || this.age % 12 === 0) this.look(frame, now)
    this.age++
    this.last = now
    const rail = side => this.rails[side] && { ...this.rails[side], plus: plusOf(this.plus[side], side) }
    return { H: now.H, place: now.place, columns: now.columns, boardId: now.boardId, rails: { top: rail('top'), bottom: rail('bottom') }, generation: this.generation, spots: now.spots.length, hidden: now.hidden, pitch: pitchOf(now.H, now.columns), sure: Math.abs(this.turn) > 0.5 }
  }

  search(frame) {
    const found = findBoard(frame); if (!found) return null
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
    const tint = railColours(frame, now.H, rails, now.columns, now.place), lean = side => leanOf(tint[side])
    this.plus.top += lean('top'); this.plus.bottom += lean('bottom')
    // Most makers print red inside on the j side and outside on the a side.
    this.turn += Math.max(-1, Math.min(1, lean('top') - lean('bottom')))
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
