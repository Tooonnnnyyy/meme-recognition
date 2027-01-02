// A board under X-ray for whoever only wants to see which holes are joined. Nobody has said what is
// plugged in, so there are no parts and no current, only the piece of metal that was touched.
import { getBoard } from '../core/board.js'
import { nearestHole } from './read.js'

const NO_PARTS = [], WIDE = 13           // rows; as many as fit beside each other close by

// The same as solidOf gives for an answer. busy: where things are plugged in, in the photo; it is
// what the 3D view looks at as long as no hole was touched.
export function solidInside({ lens, boardId }, hole, busy = null) {
  const board = getBoard(boardId), { columns } = board, near = hole || (busy && nearestHole(lens, boardId, [busy.x + busy.w / 2, busy.y + busy.h / 2], 99)?.id), middle = near ? Math.round(lens.place(near)[0]) + 1 : (columns + 1) / 2
  const from = Math.round(Math.max(1, Math.min(columns - WIDE + 1, middle - (WIDE - 1) / 2)))
  return { parts: NO_PARTS, touched: hole, fix: null, legs: null, holes: [`j${from}`, `a${Math.min(columns, from + WIDE - 1)}`], view: { lamps: {}, pressed: [], flows: [], nets: hole ? [{ net: board.byId.get(hole).net }] : [] } }
}
