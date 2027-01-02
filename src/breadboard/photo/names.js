// What a hole is called on the board in the photo. Inside the program row 1 is at one end,
// j on one side and a on the other; what is printed may differ (see asPrinted in rows.js).
import { getBoard } from '../core/board.js'
import { PLUS_BY_DEFAULT } from '../vision/tracker.js'

const LETTERS = 'abcdefghij', OTHER = { T: 'B', B: 'T' }

// found.print: { by: printed number minus row, flipped: the letters run the other way, side, sum } or nothing when both agree.
// side: on a board with two sets of numbers, one for each way to hold it, the side where the set stands that counts here,
// for the holes on both sides: a letter of one set beside a number of the other would be the name of another hole.
// sum: what the two numbers of a row add up to there.
// place: 'inner' or 'outer' for a rail whose printed lines were not read; its plus and minus are only a guess.
export function printed({ boardId, print, seen }, id) {
  const hole = getBoard(boardId).byId.get(id); if (!hole) return null
  if (hole.kind === 'rail') {
    const [side, sign] = hole.rail, at = side === 'T' ? 'top' : 'bottom', { plus = PLUS_BY_DEFAULT[at], sign: read } = seen?.rails?.[at] || {}, place = !seen || read === 'seen' ? null : (sign === '+') === (plus === 'near') ? 'inner' : 'outer'
    return { rail: (print?.flipped ? OTHER[side] : side) + sign, place }
  }
  return { row: print?.flipped ? LETTERS[9 - LETTERS.indexOf(hole.row)] : hole.row, number: hole.column + (print?.by || 0) }
}

// The same hole by the other set, where a board has two. Null for a rail: that has no number.
export function printedToo(found, id) { const { row, number } = (found.print?.side && printed(found, id)) || {}; return row ? { row: LETTERS[9 - LETTERS.indexOf(row)], number: found.print.sum - number } : null }

// The two letters that the line of a hole can have on the board, whichever way they run.
export const lettersOf = id => [id[0], LETTERS[9 - LETTERS.indexOf(id[0])]].sort()

// Where a number is printed along one side, counted from 0, or null when it is not there.
export function rowAt({ columns, print }, side, number) {
  const u = number - 1 - (print?.by || 0); return u >= 0 && u < columns && (print?.side || side) === side ? u : null
}
