// Paints a plain breadboard as a camera would see it, so that the finder can be
// tested without picture files. Board units: one hole to the next = 1.
import { invert } from '../../src/breadboard/vision/homography.js'
import { BOARDS } from '../../src/breadboard/core/board.js'

const ROWS = new Set([0, 1, 2, 3, 4, 7, 8, 9, 10, 11])

// H maps board (u, v) to pixels. Column 1 is at u = 0, row j at v = 0.
export function drawBoard({ boardId = 'half', width = 960, height = 540, H, near = 2.8, phase, redOutside = { top: false, bottom: true }, covered = () => false, print = 0, printed = [-1, 6], grain = 0, bend = 0 }) {
  const { columns, railGroups, railStart } = BOARDS[boardId], start = phase ?? railStart, back = invert(H)
  const data = new Uint8ClampedArray(width * height * 4).fill(255)
  const rail = (u, v) => {
    if (!railGroups) return null
    for (const [side, edge, sign] of [['top', 0, -1], ['bottom', 11, 1]]) {
      const d = sign * (v - edge)
      for (const [row, outer] of [[near, false], [near + 1, true]]) {
        if (Math.abs(d - row) < 0.25) { const k = u - start, c = Math.round(k); if (Math.abs(k - c) < 0.25 && c >= 0 && c < railGroups * 6 - 1 && c % 6 !== 5) return [40, 40, 42] }
        if (Math.abs(d - row - (outer ? 0.72 : -0.72)) < 0.09 && u > -0.3 && u < columns - 0.7) return redOutside[side] === outer ? [214, 44, 50] : [40, 92, 205]
      }
    }
    return null
  }
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const [p, q] = bent(x, y, -bend, width, height), z = back[6] * p + back[7] * q + back[8], u = (back[0] * p + back[1] * q + back[2]) / z, v = (back[3] * p + back[4] * q + back[5]) / z
    const edge = railGroups ? near + 2 : 1.4
    // Wood grain: short faint streaks all over the table.
    const streak = grain && ((Math.imul((x >> 2) + 7919 * ((y / 2) | 0), 2654435761) >>> 0) % 100) < grain
    let c = grain ? (streak ? [168, 156, 138] : [214, 203, 186]) : [96, 78, 64]
    if (u > -1.3 && u < columns + 0.3 && v > -edge && v < 11 + edge) {
      c = [236, 233, 224]
      const i = Math.round(u), j = Math.round(v)
      if (i >= 0 && i < columns && ROWS.has(j) && Math.abs(u - i) < 0.25 && Math.abs(v - j) < 0.25) c = [38, 38, 40]
      c = rail(u, v) || c
      // Small grey numbers beside the strip, as most makers print them.
      if (print && i >= 0 && i < columns && printed.includes(j) && Math.abs(u - i) < 0.16 && Math.abs(v - j) < 0.2) c = [print, print, print]
      if (covered(u, v)) c = [30, 110, 70]
    }
    data.set(c, (y * width + x) * 4)
  }
  return { data, width, height }
}

// Where a lens that bends straight lines puts a point of the ideal picture.
export function bent(x, y, k, width, height) { const r = (width ** 2 + height ** 2) / 4, a = x - width / 2, b = y - height / 2, s = 1 + k * (a * a + b * b) / r; return [width / 2 + a * s, height / 2 + b * s] }

// A board lying in front of the camera: size in pixels per hole, turned and tilted.
export function view({ boardId = 'half', pitch = 24, width = 960, height = 540, angle = 0, tilt = 0, dx = 0, dy = 0 }) {
  const cu = (BOARDS[boardId].columns - 1) / 2, c = Math.cos(angle) * pitch, s = Math.sin(angle) * pitch, x = width / 2 + dx, y = height / 2 + dy
  const g = tilt / BOARDS[boardId].columns
  // Turn about the middle of the board, then let one end sink away from the camera.
  const H = [c + x * g, -s, x - c * cu + s * 5.5 - x * g * cu, s + y * g, c, y - s * cu - c * 5.5 - y * g * cu, g, 0, 1 - g * cu]
  return H.map(v => v / H[8])
}
