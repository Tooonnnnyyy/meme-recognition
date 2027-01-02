// A module plugged into a drawn board, for drawBoard's `covered`. It stands above the surface, so from the side it
// hides holes that it does not stand on. look: what was given to lookAt; seat: { kind, u, v, dir }; rise: how much higher
// its far end stands than the one with the socket; cable: whether a plug is in the socket.
import { BOARDS } from '../../src/breadboard/core/board.js'
import { MODULES } from '../../src/breadboard/core/modules.js'

const METAL = [206, 206, 200], PLASTIC = [30, 30, 32]
const eyeFor = ({ boardId = 'half', slant = 0, side = 0, away = 45 }) => { const [s, b] = [slant, side].map(d => d * Math.PI / 180); return [(BOARDS[boardId].columns - 1) / 2 - away * Math.sin(b) * Math.sin(s), 5.5 + away * Math.cos(b) * Math.sin(s), away * Math.cos(s)] }
// Where on the surface a thing at this height is seen: what it covers from the camera's place.
export const coverAt = (look, u, v, high) => { const eye = eyeFor(look), k = high / eye[2]; return [(u - eye[0] * k) / (1 - k), (v - eye[1] * k) / (1 - k)] }

export function moduleOver(look, seat, { high = 1.5, rise = 0, paint = [22, 96, 62], metal = METAL, legs = [], cable = false } = {}) {
  const { gap, side: wide, usb, end, left } = MODULES[seat.kind], n = left.length, eye = eyeFor(look)
  // Where the line from the eye to a place on the surface passes at a height, seen from the first pin: along and across.
  const pass = (u, v, h) => { const k = h / eye[2]; return [(u + (eye[0] - u) * k - seat.u) * seat.dir, v + (eye[1] - v) * k - seat.v] }
  const on = (u, v, more) => { let h = high + more, a, c; for (let k = 0; k < 4; k++) { [a, c] = pass(u, v, h); h = high + more + rise * a / (n - 1) } return [a, c] }
  const pin = (a, c, r) => { const k = Math.round(a); return k >= 0 && k < n && Math.hypot(a - k, Math.min(Math.abs(c), Math.abs(c - gap))) < r }
  return (u, v) => {
    for (const [leg, tint] of legs) if (Math.hypot(u - leg[0], v - leg[1]) < 0.45) return tint
    let [a, c] = on(u, v, 1.1); if (a > -usb - 0.5 && a < 1.8 && Math.abs(c - gap / 2) < 1.5) return [168, 170, 176]          // the socket
    if (cable && a > -usb - 9 && a < -usb - 0.4 && Math.abs(c - gap / 2) < 2.1) return [44, 44, 48]
    ;[a, c] = on(u, v, 0); if (a > -usb && a < n - 1 + end && c > -wide && c < gap + wide) return pin(a, c, 0.3) ? metal : Math.abs(a - n * 0.55) < 1.4 && Math.abs(c - gap / 2) < 1.4 ? PLASTIC : paint
    for (let h = 1; h >= 0; h -= 0.2) { [a, c] = pass(u, v, h); if (a > -0.5 && a < n - 0.5 && Math.min(Math.abs(c), Math.abs(c - gap)) < 0.5) return PLASTIC }
    return false
  }
}
