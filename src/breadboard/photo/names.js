// What a hole is called on the board in the photo. Inside the program row 1 is at one end,
// j on one side and a on the other; what is printed may differ (see asPrinted in rows.js).
import { getBoard } from '../core/board.js'

const LETTERS = 'abcdefghij', OTHER = { T: 'B', B: 'T' }

// found.print: { by: printed number minus row, flipped: the letters run the other way,
// side: the numbers on this side only } or nothing when both agree. place: 'inner' or 'outer' for a
// rail whose printed lines could not be told apart; its plus and minus are only a guess.
export function printed({ boardId, print, seen }, id) {
  const hole = getBoard(boardId).byId.get(id); if (!hole) return null
  if (hole.kind === 'rail') {
    const [side, sign] = hole.rail, here = seen?.rails?.[side === 'T' ? 'top' : 'bottom'], place = here?.sign === 'guessed' ? ((sign === '+') === (here.plus === 'near') ? 'inner' : 'outer') : null
    return { rail: (print?.flipped ? OTHER[side] : side) + sign, place }
  }
  return { row: print?.flipped ? LETTERS[9 - LETTERS.indexOf(hole.row)] : hole.row, number: hole.column + (print?.by || 0) }
}

// The two letters that the line of a hole can have on the board, whichever way they run.
export const lettersOf = id => [id[0], LETTERS[9 - LETTERS.indexOf(id[0])]].sort()

// Where a number is printed on one side, counted from 0, or null when it is not there.
export function rowAt({ columns, print }, side, number) {
  const u = number - 1 - (print?.by || 0); return u >= 0 && u < columns && (!print?.side || print.side === side) ? u : null
}
