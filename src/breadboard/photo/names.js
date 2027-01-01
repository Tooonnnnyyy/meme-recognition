// What a hole is called on the board in the photo. Inside the program row 1 is at one end,
// j on one side and a on the other; what is printed may differ (see asPrinted in rows.js).
import { getBoard } from '../core/board.js'

const LETTERS = 'abcdefghij', OTHER = { T: 'B', B: 'T' }

// found.print: { by: printed number minus row, flipped: the letters run the other way,
// side: the numbers on this side only } or nothing when both agree.
export function printed({ boardId, print }, id) {
  const hole = getBoard(boardId).byId.get(id); if (!hole) return null
  if (hole.kind === 'rail') return { rail: print?.flipped ? OTHER[hole.rail[0]] + hole.rail[1] : hole.rail }
  return { row: print?.flipped ? LETTERS[9 - LETTERS.indexOf(hole.row)] : hole.row, number: hole.column + (print?.by || 0) }
}

// Where a number is printed on one side, counted from 0, or null when it is not there.
export function rowAt({ columns, print }, side, number) {
  const u = number - 1 - (print?.by || 0); return u >= 0 && u < columns && (!print?.side || print.side === side) ? u : null
}
