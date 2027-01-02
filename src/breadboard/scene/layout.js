// Where everything lies on the desk, in pitches (one hole to the next = 1).
// x runs along the board, z towards the person, y up; the top of the board is y = 0.
import { BOARDS, LAST_V } from '../core/board.js'
import { holePlace } from '../vision/tracker.js'

const MM = 1 / 2.54
export const BOARD_HEIGHT = 8.5 * MM

// Centre of each Arduino UNO R3 header hole, in mm from the lower left corner.
const PINS = { AREF: [23.88, 50.8], GND: [26.42, 50.8], 13: [28.96, 50.8], 12: [31.5, 50.8], 11: [34.04, 50.8], 10: [36.58, 50.8], 9: [39.12, 50.8], 8: [41.66, 50.8], 7: [45.72, 50.8], 6: [48.26, 50.8], 5: [50.8, 50.8], 4: [53.34, 50.8], 3: [55.88, 50.8], 2: [58.42, 50.8], 1: [60.96, 50.8], 0: [63.5, 50.8], RESET: [33.02, 2.54], '3V3': [35.56, 2.54], '5V': [38.1, 2.54], GND2: [40.64, 2.54], GND3: [43.18, 2.54], VIN: [45.72, 2.54], A0: [50.8, 2.54], A1: [53.34, 2.54], A2: [55.88, 2.54], A3: [58.42, 2.54], A4: [60.96, 2.54], A5: [63.5, 2.54] }
export const UNO = { width: 68.58 * MM, depth: 53.34 * MM, pins: PINS, headerTop: 8.5 * MM + 0.9 - BOARD_HEIGHT }

export function deskOf(boardId, rails = null) {
  const { columns, railGroups } = BOARDS[boardId]
  const near = side => rails?.[side]?.near ?? 2.8
  const back = railGroups ? -near('top') - 2.15 : -2.2, front = LAST_V + (railGroups ? near('bottom') + 2.15 : 2.2)
  const middle = LAST_V / 2, half = (columns - 1) / 2 + 2.05
  return { board: { columns, half, back: back - middle, front: front - middle }, uno: { left: -UNO.width / 2, back: front - middle + 3.4 } }
}

// A hole such as `a5` or `B-3`, or an Arduino pin such as `pin:13`.
export function spotOf(id, { boardId = 'half', rails = null } = {}) {
  if (id?.startsWith('pin:')) {
    const pin = PINS[id.slice(4)]; if (!pin) return null
    const { uno } = deskOf(boardId, rails)
    return { x: uno.left + pin[0] * MM, y: UNO.headerTop, z: uno.back + UNO.depth - pin[1] * MM }
  }
  const place = holePlace(id, boardId, rails, true); if (!place) return null
  return { x: place[0] - (BOARDS[boardId].columns - 1) / 2, y: 0, z: place[1] - LAST_V / 2 }
}

// How much of the picture the paper with the text covers, at its right or at the bottom.
export const coveredBy = (box, paper) => (!paper ? { right: 0, bottom: 0 } : paper.left > box.left ? { right: box.right - paper.left + 8, bottom: 0 } : { right: 0, bottom: box.bottom - paper.top })
