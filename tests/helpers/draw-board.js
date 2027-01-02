// Paints a plain breadboard as a camera would see it, so that the finder can be
// tested without picture files. Board units: one hole to the next = 1.
import { invert } from '../../src/breadboard/vision/homography.js'
import { BOARDS } from '../../src/breadboard/core/board.js'

const ROWS = new Set([0, 1, 2, 3, 4, 7, 8, 9, 10, 11])

// Digits of 5 x 7 dots, a row of dots per number.
const DOTS = { 0: [14, 17, 17, 17, 17, 17, 14], 1: [4, 12, 4, 4, 4, 4, 14], 2: [14, 17, 1, 6, 8, 16, 31], 3: [14, 17, 1, 6, 1, 17, 14], 4: [2, 6, 10, 18, 31, 2, 2], 5: [31, 16, 30, 1, 1, 17, 14], 6: [14, 16, 16, 30, 17, 17, 14], 7: [31, 1, 2, 4, 4, 8, 8], 8: [14, 17, 17, 14, 17, 17, 14], 9: [14, 17, 17, 15, 1, 1, 14] }
// Is there ink at (a, b) of the number `text`, in hole distances from its middle? a runs the way it is read, b down.
function inked(text, a, b) {
  const high = 0.52, wide = 0.27, gap = 0.05, x = a + (text.length * (wide + gap) - gap) / 2, k = Math.floor(x / (wide + gap)), p = (x - k * (wide + gap)) / wide * 5, q = (b + high / 2) / high * 7
  return k >= 0 && k < text.length && p >= 0 && p < 5 && q >= 0 && q < 7 && Boolean(DOTS[text[k]][Math.floor(q)] >> (4 - Math.floor(p)) & 1)
}

// H maps board (u, v) to pixels. Column 1 is at u = 0, row j at v = 0. rails: what a side has of its
// own, { near, phase, slant, jump }, or null where the rail is snapped off; lines: the two printed
// colours, null for one that is not printed; light: what falls on everything; covered: is a part over
// the place, on the board or beside it, or which colour it has there.
export function drawBoard({ boardId = 'half', width = 960, height = 540, H, near = 2.8, phase, rails = {}, redOutside = { top: false, bottom: true }, lines: [red, blue] = [[214, 44, 50], [40, 92, 205]], light = null, covered = () => false, print = 0, printed = [-1, 6], numbers = null, grain = 0, bend = 0 }) {
  const { columns, railGroups, railStart } = BOARDS[boardId], back = invert(H), sides = {}
  for (const side of ['top', 'bottom']) { const bare = !railGroups || rails[side] === null, own = { near, phase: phase ?? railStart, slant: 0, jump: 0, ...rails[side] }; sides[side] = { ...own, bare, edge: bare ? 1.4 : own.near + 2 + Math.abs(own.slant) / 2 } }
  const data = new Uint8ClampedArray(width * height * 4).fill(255)
  const rail = (u, v) => {
    for (const [side, edge, sign] of [['top', 0, -1], ['bottom', 11, 1]]) {
      const { bare, near, phase, slant, jump } = sides[side]; if (bare) continue
      const d = sign * (v - edge) - slant * (u / (columns - 1) - 0.5)
      for (const [row, outer] of [[near, false], [near + 1, true]]) {
        if (Math.abs(d - row) < 0.25) { const along = u - phase, k = along - (along > railGroups * 3 - 0.5 ? jump : 0), c = Math.round(k); if (Math.abs(k - c) < 0.25 && c >= 0 && c < railGroups * 6 - 1 && c % 6 !== 5) return [40, 40, 42] }
        const line = redOutside[side] === outer ? red : blue; if (line && Math.abs(d - row - (outer ? 0.72 : -0.72)) < 0.09 && u > -0.3 && u < columns - 0.7) return line
      }
    }
    return null
  }
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const [p, q] = bent(x, y, -bend, width, height), z = back[6] * p + back[7] * q + back[8], u = (back[0] * p + back[1] * q + back[2]) / z, v = (back[3] * p + back[4] * q + back[5]) / z
    // Wood grain: short faint streaks all over the table.
    const streak = grain && ((Math.imul((x >> 2) + 7919 * ((y / 2) | 0), 2654435761) >>> 0) % 100) < grain
    let c = grain ? (streak ? [168, 156, 138] : [214, 203, 186]) : [96, 78, 64]
    if (u > -1.3 && u < columns + 0.3 && v > -sides.top.edge && v < 11 + sides.bottom.edge) {
      c = [236, 233, 224]
      const i = Math.round(u), j = Math.round(v)
      if (i >= 0 && i < columns && ROWS.has(j) && Math.abs(u - i) < 0.25 && Math.abs(v - j) < 0.25) c = [38, 38, 40]
      c = rail(u, v) || c
      // Small grey numbers beside the strip, as most makers print them.
      if (print && i >= 0 && i < columns && printed.includes(j) && Math.abs(u - i) < 0.16 && Math.abs(v - j) < 0.2) c = [print, print, print]
      // Row numbers as digits: numbers({ row, side }) says what stands beside a hole, read and down which way.
      if (numbers) for (const [side, edge] of [['top', -0.95], ['bottom', 11.95]]) {
        if (Math.abs(v - edge) > 0.6) continue
        const said = i >= 0 && i < columns && numbers({ row: i + 1, side }); if (!said) continue
        const a = (u - i) * said.read[0] + (v - edge) * said.read[1], b = (u - i) * said.down[0] + (v - edge) * said.down[1]; if (inked(said.text, a, b)) c = [60, 60, 64]
      }
    }
    const part = covered(u, v); if (part) c = part === true ? [30, 110, 70] : part
    data.set(light ? c.map((x, k) => x * light[k]) : c, (y * width + x) * 4)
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

// A camera over the board, in degrees: slant 0 looks straight down, side says what comes near (0: row a, 90: the end
// with row 1), turn rolls the picture. away: how many holes the camera is from the middle of the board.
export function lookAt({ boardId = 'half', slant = 0, side = 0, turn = 0, away = 45, pitch = 24, width = 960, height = 540 }) {
  const [s, b, r] = [slant, side, turn].map(d => d * Math.PI / 180), { cos, sin } = Math, x = [cos(b), sin(b)], y = [-sin(b) * cos(s), cos(b) * cos(s)], z = [sin(b) * sin(s) / away, -cos(b) * sin(s) / away]
  const to = k => [pitch * (cos(r) * x[k] - sin(r) * y[k]) + width / 2 * z[k], pitch * (sin(r) * x[k] + cos(r) * y[k]) + height / 2 * z[k], z[k]], [a, c] = [to(0), to(1)], mid = [width / 2, height / 2, 1], cu = (BOARDS[boardId].columns - 1) / 2
  return [0, 1, 2].flatMap(k => [a[k], c[k], mid[k] - a[k] * cu - c[k] * 5.5]).map((h, _, H) => h / H[8])
}
