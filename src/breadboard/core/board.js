// Breadboard geometry and its hidden wiring.
//
// Everything is measured in "pitch" units: 1 pitch = 2.54 mm, the distance
// between two neighbouring holes. `u` runs along the columns (column 1 is u=0)
// and `v` runs across the rows, from the j side to the a side.

export const PITCH_MM = 2.54

// Terminal rows from top (j) to bottom (a). Rows f and e are 3 pitches apart,
// so a DIP chip or a push button can straddle the centre channel.
export const ROW_V = { j: 0, i: 1, h: 2, g: 3, f: 4, e: 7, d: 8, c: 9, b: 10, a: 11 }
export const ROWS = Object.keys(ROW_V)
export const LAST_V = 11

// Power rails: two rows above j and two rows below a, in groups of five holes
// with one position left out between groups. Measured on maker photos of eleven
// boards: the near row sits 2.7 to 3.0 pitches outside the strip, the far row one
// further. On 400-point boards the rail holes fall between the numbered columns.
const RAIL_NEAR = 2.8
const RAIL_FAR = 3.8

export const BOARDS = {
  half: { id: 'half', columns: 30, railGroups: 5, railStart: 0.5, size: [32.5, 21.6], splitRails: false },
  full: { id: 'full', columns: 63, railGroups: 10, railStart: 2, size: [65, 21.6], splitRails: false },
  mini: { id: 'mini', columns: 17, railGroups: 0, railStart: 0, size: [18.5, 13.8], splitRails: false },
}

// On some long boards every rail is cut in the middle, and on a photo the two kinds look
// alike. So nothing that looks for a board knows this one: a person has to say so.
const CUT = { split: { ...BOARDS.full, id: 'split', splitRails: true } }
export const kindOf = boardId => BOARDS[boardId] || CUT[boardId]

// With column 1 on the left and row j on top, every printed board checked reads
// minus, plus above the strip and minus, plus below it.
export const RAILS = {
  'T-': { v: -RAIL_FAR, sign: '-' },
  'T+': { v: -RAIL_NEAR, sign: '+' },
  'B-': { v: LAST_V + RAIL_NEAR, sign: '-' },
  'B+': { v: LAST_V + RAIL_FAR, sign: '+' },
}

export function railColumns(board) {
  const out = []
  for (let g = 0; g < board.railGroups; g++) for (let k = 0; k < 5; k++) out.push(board.railStart + g * 6 + k)
  return out
}

// All holes of a board. `net` names the metal clip under the hole: holes with
// the same net are joined before anyone plugs in a wire.
export function buildHoles(boardId = 'half') {
  const board = kindOf(boardId)
  const holes = [], middle = board.railGroups * 5 / 2
  for (const row of ROWS) {
    const side = ROW_V[row] <= ROW_V.f ? 'top' : 'bottom'
    for (let c = 1; c <= board.columns; c++) {
      holes.push({ id: `${row}${c}`, kind: 'strip', row, column: c, u: c - 1, v: ROW_V[row], net: `${side}:${c}` })
    }
  }
  if (board.railGroups) {
    for (const [name, rail] of Object.entries(RAILS)) {
      railColumns(board).forEach((u, k) => {
        holes.push({ id: `${name}${k + 1}`, kind: 'rail', rail: name, sign: rail.sign, index: k + 1, u, v: rail.v, net: `rail:${name}${board.splitRails ? (k < middle ? ':1' : ':2') : ''}` })
      })
    }
  }
  return holes
}

const cache = new Map()
export function getBoard(boardId = 'half') {
  if (!cache.has(boardId)) {
    const holes = buildHoles(boardId)
    const byId = new Map(holes.map(h => [h.id, h]))
    cache.set(boardId, { ...kindOf(boardId), holes, byId })
  }
  return cache.get(boardId)
}

export function nearestHole(boardId, u, v, maxDistance = 0.6) {
  let best = null
  let bestD = maxDistance
  for (const h of getBoard(boardId).holes) {
    const d = Math.hypot(h.u - u, h.v - v)
    if (d < bestD) { bestD = d; best = h }
  }
  return best
}

// "row 14, left half" is what a beginner can find on the board.
export function holeLabel(hole) {
  if (!hole) return '?'
  return hole.kind === 'rail' ? `${hole.sign === '+' ? '+' : '−'} rail` : `${hole.row}${hole.column}`
}
