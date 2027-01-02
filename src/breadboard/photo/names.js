// What a hole is called on the board in the photo. Inside the program row 1 is at one end,
// j on one side and a on the other; what is printed may differ (see asPrinted in rows.js).
import { getBoard } from '../core/board.js'
import { PLUS_BY_DEFAULT } from '../vision/tracker.js'

const LETTERS = 'abcdefghij', OTHER = { T: 'B', B: 'T' }

// found.print: { by: printed number minus row, flipped: the letters run the other way,
// side, sum: each side has its own numbers and they run against each other; `by` is for this side, and the two numbers of
// a row add up to sum } or nothing when both agree. A hole goes by the number on its own side: that is the one people read.
// place: 'inner' or 'outer' for a rail whose printed lines were not read; its plus and minus are only a guess.
const onSide = (print, side, number) => (print?.side && print.side !== side ? print.sum - number : number)

export function printed({ boardId, print, seen }, id) {
  const hole = getBoard(boardId).byId.get(id); if (!hole) return null
  if (hole.kind === 'rail') {
    const [side, sign] = hole.rail, at = side === 'T' ? 'top' : 'bottom', { plus = PLUS_BY_DEFAULT[at], sign: read } = seen?.rails?.[at] || {}, place = !seen || read === 'seen' ? null : (sign === '+') === (plus === 'near') ? 'inner' : 'outer'
    return { rail: (print?.flipped ? OTHER[side] : side) + sign, place }
  }
  return { row: print?.flipped ? LETTERS[9 - LETTERS.indexOf(hole.row)] : hole.row, number: onSide(print, hole.row > 'e' ? 'top' : 'bottom', hole.column + (print?.by || 0)) }
}

// The two letters that the line of a hole can have on the board, whichever way they run.
export const lettersOf = id => [id[0], LETTERS[9 - LETTERS.indexOf(id[0])]].sort()

// Where a number is printed on one side, counted from 0, or null when it is not there.
export function rowAt({ columns, print }, side, number) {
  const u = onSide(print, side, number) - 1 - (print?.by || 0); return u >= 0 && u < columns ? u : null
}
