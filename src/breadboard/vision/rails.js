// Power rails are not in the same place on every board: 400-point boards shift them
// half a hole along the strip, and makers put them 2.5 to 3.1 holes away. So look.
import { apply } from './homography.js'
import { makeLikeness } from './lattice.js'
import { BOARDS, LAST_V, ROW_V } from '../core/board.js'

const clampShape = s => Math.max(-0.2, Math.min(1, (s.shape - 0.35) / 0.5))

// Returns { top: { near, phase, score }, bottom } in board units, or null per side.
export function findRails({ gray, H, boardId }, width, height, place = (u, v) => [u, v]) {
  const board = BOARDS[boardId]
  if (!board.railGroups) return { top: null, bottom: null }
  const examples = []
  for (let c = 1; c < board.columns - 1; c += 2) for (const v of Object.values(ROW_V)) examples.push(place(c, v))
  const look = makeLikeness(gray, width, height, H, examples)
  const memo = new Map()
  const at = (u, v) => { const key = Math.round(u * 20) * 4096 + Math.round(v * 20); if (!memo.has(key)) { const s = look(...place(u, v)); memo.set(key, s ? clampShape(s) : null) } return memo.get(key) }
  const side = sign => {
    let best = null
    const edge = sign < 0 ? 0 : LAST_V
    for (let near = 2.4; near <= 3.25; near += 0.1) for (let phase = board.railStart - 2.5; phase <= board.railStart + 3; phase += 0.5) {
      let on = 0, nOn = 0, off = 0, nOff = 0
      for (let g = 0; g < board.railGroups; g++) for (let k = 0; k < 6; k++) {
        if (k === 5 && g === board.railGroups - 1) continue
        for (const row of [near, near + 1]) { const s = at(phase + g * 6 + k, edge + sign * row); if (s === null) continue; if (k < 5) { on += s; nOn++ } else { off += s; nOff++ } }
      }
      if (nOn < board.railGroups * 4) continue
      const score = on / nOn - (nOff ? off / nOff : 0)
      if (!best || score > best.score) best = { near: +near.toFixed(2), phase, score, seen: nOn }
    }
    return best && best.score > 0.3 ? best : null
  }
  return { top: side(-1), bottom: side(1) }
}

// Rail holes repeat every six columns and start at a known column, so they also tell
// whether the strip was placed a column or two too far along.
export function columnSlip(rails, boardId) {
  const expected = BOARDS[boardId].railStart, slips = []
  for (const side of [rails.top, rails.bottom]) if (side) slips.push(Math.round(side.phase - expected))
  return slips.length && slips.every(s => s === slips[0]) ? slips[0] : 0
}

// How red or blue is the printed line beside each rail row? Above 0 is red (plus),
// below 0 is blue or black (minus). Lines lie on the outer side of each pair.
export function railColours(frame, H, rails, columns, place = (u, v) => [u, v]) {
  const { data, width, height } = frame
  const tint = v => {
    let sum = 0, n = 0
    for (let u = 1; u < columns - 1; u += 0.5) {
      const [x, y] = apply(H, ...place(u, v)), ix = x | 0, iy = y | 0
      if (ix < 0 || iy < 0 || ix >= width || iy >= height) continue
      const q = (iy * width + ix) * 4, r = data[q], g = data[q + 1], b = data[q + 2], m = Math.max(40, r, g, b)
      sum += clip((r - Math.max(g, b)) / m) - clip((b - r) / m); n++
    }
    return n > 12 ? sum / n : 0
  }
  // The line lies between 0.5 and 1 hole beside its row: take the most coloured spot.
  const line = (edge, sign, row, way) => { let best = 0; for (let d = 0.5; d <= 1; d += 0.08) { const t = tint(edge + sign * (row + way * d)); if (Math.abs(t) > Math.abs(best)) best = t } return best }
  const side = (rail, edge, sign) => rail && { near: line(edge, sign, rail.near, -1), far: line(edge, sign, rail.near + 1, 1) }
  return { top: side(rails.top, 0, -1), bottom: side(rails.bottom, LAST_V, 1) }
}
const clip = v => Math.max(-0.3, Math.min(0.6, v))

// The same rail seen after the board was turned by 180 degrees.
export function turnRail(rail, boardId) {
  if (!rail) return rail
  const { columns, railGroups } = BOARDS[boardId]
  return { ...rail, phase: columns - 1 - (rail.phase + railGroups * 6 - 2) }
}
