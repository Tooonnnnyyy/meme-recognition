// Where everything lies on the desk, in pitches (one hole to the next = 1).
// x runs along the board, z towards the person, y up; the top of the board is y = 0.
import { LAST_V, getBoard, guessedAt, kindOf } from '../core/board.js'
import { holePlace } from '../vision/tracker.js'

const MM = 1 / 2.54
export const BOARD_HEIGHT = 8.5 * MM

// Centre of each Arduino UNO R3 header hole, in mm from the lower left corner.
const PINS = { AREF: [23.88, 50.8], GND: [26.42, 50.8], 13: [28.96, 50.8], 12: [31.5, 50.8], 11: [34.04, 50.8], 10: [36.58, 50.8], 9: [39.12, 50.8], 8: [41.66, 50.8], 7: [45.72, 50.8], 6: [48.26, 50.8], 5: [50.8, 50.8], 4: [53.34, 50.8], 3: [55.88, 50.8], 2: [58.42, 50.8], 1: [60.96, 50.8], 0: [63.5, 50.8], RESET: [33.02, 2.54], '3V3': [35.56, 2.54], '5V': [38.1, 2.54], GND2: [40.64, 2.54], GND3: [43.18, 2.54], VIN: [45.72, 2.54], A0: [50.8, 2.54], A1: [53.34, 2.54], A2: [55.88, 2.54], A3: [58.42, 2.54], A4: [60.96, 2.54], A5: [63.5, 2.54] }
export const UNO = { width: 68.58 * MM, depth: 53.34 * MM, pins: PINS, headerTop: 8.5 * MM + 0.9 - BOARD_HEIGHT }

export function deskOf(boardId, rails = null) {
  const { columns, railGroups } = kindOf(boardId)
  const reach = side => (railGroups && !rails?.[side]?.off ? (rails?.[side]?.near ?? 2.8) + 2.15 : 1.5)
  const back = -reach('top'), front = LAST_V + reach('bottom')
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
  return { x: place[0] - (kindOf(boardId).columns - 1) / 2, y: 0, z: place[1] - LAST_V / 2 }
}

// The metal of every net: one place per clip of five holes. On a rail the clips are one piece, from a bit before its
// first hole to a bit behind its last: `from` and `to` are each clip's share of it, up to halfway to the next clip,
// also where some long boards leave a wider gap in the middle. Of a rail that the photo does not show nothing is made up.
export const shownOn = (boardId, rails) => getBoard(boardId).holes.filter(h => !guessedAt(rails, h.id))
// The rails with a printed red or blue line. On a photo nothing is claimed that was not read there.
export const linesOn = (rails, photo) => ['T+', 'T-', 'B+', 'B-'].filter(id => !photo || (rails?.[id[0] === 'T' ? 'top' : 'bottom']?.sign === 'seen' && !guessedAt(rails, `${id}1`)))
const BEYOND = 0.7                   // how far a rail goes on behind its last hole
export function clipPlaces(boardId, rails) {
  const out = new Map(), groups = new Map(), mean = list => list.reduce((sum, x) => sum + x, 0) / list.length
  for (const h of shownOn(boardId, rails)) { const rail = h.kind === 'rail', key = rail ? `${h.net}|${Math.floor((h.index - 1) / 5)}` : h.net; if (!groups.has(key)) groups.set(key, { net: h.net, rail, spots: [] }); groups.get(key).spots.push(spotOf(h.id, { boardId, rails })) }
  for (const { net, rail, spots } of groups.values()) { if (!out.has(net)) out.set(net, []); const x = spots.map(s => s.x); out.get(net).push({ x: mean(x), z: mean(spots.map(s => s.z)), rail, ...(rail && { from: Math.min(...x) - BEYOND, to: Math.max(...x) + BEYOND }) }) }
  for (const list of out.values()) list.slice(1).forEach((b, k) => { const a = list[k]; a.to = b.from = (a.to + b.from) / 2 })
  return out
}

// How much of the picture the paper with the text covers, at its right or at the bottom.
export const coveredBy = (box, paper) => (!paper ? { right: 0, bottom: 0 } : paper.left > box.left ? { right: box.right - paper.left + 8, bottom: 0 } : { right: 0, bottom: box.bottom - paper.top })

// Do the names of the hole a leg leaves and of the one it goes to stand above their rings? Beside them they would
// cover the part they are about where that lies towards the viewer. Only a resistor lies; the rest stands up.
export function namesAbove(parts, fix, project) {
  const legs = fix && [fix.from, fix.to], part = legs && parts.find(p => p.type === 'resistor' && p.ends.some(e => legs.includes(e))), here = part && project(part.ends.find(e => legs.includes(e))), there = part && project(part.ends.find(e => !legs.includes(e)))
  return Boolean(here && there && there.y > here.y)
}
