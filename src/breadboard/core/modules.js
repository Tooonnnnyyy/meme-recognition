// Small computer modules that are plugged into a breadboard, and the names of their pins. On a Pico the names are
// printed on the underside only: once it is plugged in, nobody can read them.
//
// Names from the makers' own drawings, with the USB socket at the top: left and right, each from the top down.
//   Raspberry Pi Pico (all of them): https://datasheets.raspberrypi.com/pico/Pico-R3-A4-Pinout.pdf
//   Seeed Studio XIAO (all of them): https://files.seeedstudio.com/wiki/XIAO_WiFi/XIAO_ESP32-C3_front_pinout.png
//   Arduino Nano, the classic one (the Nano ESP32 has other names beside AREF, 5V and one RST): https://docs.arduino.cc/resources/pinouts/A000005-full-pinout.pdf
// Lengths in hole distances: gap from one row of pins to the other, side and usb and end from the pins to the edges.
import { LAST_V, ROWS, ROW_V } from './board.js'

// What a pin is for, where that is not simply a number in the code: said by the same makers, and by the data sheet of the
// Pico and Seeed's page about the XIAO ESP32-C3 (its strapping pins).
const gp = (...numbers) => numbers.map(n => `GP${n}`), run = (letter, from, to) => Array.from({ length: Math.abs(to - from) + 1 }, (_, k) => letter + (from + Math.sign(to - from) * k))
export const MODULES = {
  pico: {
    gap: 7, side: 0.634, usb: 0.54, end: 0.54,
    left: [...gp(0, 1), 'GND', ...gp(2, 3, 4, 5), 'GND', ...gp(6, 7, 8, 9), 'GND', ...gp(10, 11, 12, 13), 'GND', ...gp(14, 15)],
    right: ['VBUS', 'VSYS', 'GND', '3V3_EN', '3V3', 'ADC_VREF', ...gp(28), 'GND', ...gp(27, 26), 'RUN', ...gp(22), 'GND', ...gp(21, 20, 19, 18), 'GND', ...gp(17, 16)],
    uses: { VBUS: 'usb', VSYS: 'feed', GND: 'minus', '3V3_EN': 'switch', '3V3': 'plus', ADC_VREF: 'measure', RUN: 'restart', GP26: 'both', GP27: 'both', GP28: 'both' }, feed: [1.8, 5.5], most: 3.3,
  },
  xiao: { gap: 6, side: 0.5, usb: 1, end: 1.08, left: run('D', 0, 6), right: ['5V', 'GND', '3V3', ...run('D', 10, 7)], uses: { '5V': 'usb', GND: 'minus', '3V3': 'plus', D0: 'start', D8: 'start', D9: 'start' }, most: 3.3 },
  nano: {
    gap: 6, side: 0.54, usb: 1.5, end: 1.4, left: ['D13', '3V3', 'AREF', ...run('A', 0, 7), '5V', 'RST', 'GND', 'VIN'], right: [...run('D', 12, 2), 'GND', 'RST', 'RX0', 'TX1'],
    uses: { '3V3': 'plus', AREF: 'measure', A6: 'only', A7: 'only', '5V': 'five', RST: 'restart', GND: 'minus', VIN: 'feed', RX0: 'shared', TX1: 'shared' }, feed: [7, 12],
  },
}
// key: of the words about it; low, high: how many volts a battery there may have; empty: nothing belongs in there.
// Where the code pins of a module bear only 3.3 volts, that is said as well (most).
export function useOf(kind, name) {
  const { uses, feed: [low, high] = [], most } = MODULES[kind], key = uses[name] || 'code'; return { key: key === 'code' && most ? 'code.low' : key, low, high, empty: key === 'switch' || key === 'measure' }
}
// How a pin is written in a program: 15 for GP15, 13 for D13 of a Nano, D3 on a XIAO.
export const codeOf = (kind, name) => name.replace({ pico: /^GP/, nano: /^D/ }[kind] || '', '')
export const pinsOn = kind => MODULES[kind].left.length

// seat: { kind, u, v, dir }. The pin nearest to the USB socket, on the side of row j, stands in column u + 1 and line v;
// the next ones follow towards higher columns (dir 1) or lower ones (-1). With row 1 on the left and the socket beside
// it, the side that is left when the socket is at the top lies beside a.
const sideOf = ({ dir }, top) => (top === (dir < 0) ? 'left' : 'right'), LINE = Object.fromEntries(ROWS.map(r => [ROW_V[r], r]))
const split = hole => (/^[a-j]\d+$/.test(hole) ? { v: ROW_V[hole[0]], u: hole.slice(1) - 1 } : null)

// The name of the pin in the same strip as this hole, or null.
export function pinAt(seat, hole) { const at = split(hole), k = at && (at.u - seat.u) * seat.dir; return at ? MODULES[seat.kind][sideOf(seat, at.v <= ROW_V.f)][k] ?? null : null }

// The holes of the same strip that the module does not cover: a wire goes there.
export function freeBeside(seat, hole) {
  const at = split(hole), top = at?.v <= ROW_V.f; if (!pinAt(seat, hole)) return []
  return ROWS.filter(r => (top ? ROW_V[r] < seat.v : ROW_V[r] > seat.v + MODULES[seat.kind].gap)).map(r => `${r}${at.u + 1}`).sort()
}

// Every pin: its name, the hole it stands in, and which side of the gutter that is.
export const pinsOf = seat => [[seat.v, 'top'], [seat.v + MODULES[seat.kind].gap, 'bottom']].flatMap(([v, side]) => Array.from({ length: pinsOn(seat.kind) }, (_, k) => ({ name: MODULES[seat.kind][sideOf(seat, side === 'top')][k], hole: `${LINE[v]}${seat.u + seat.dir * k + 1}`, side })))

// Every way a module can stand on a board: across the gutter, with all its pins in holes.
export function seatsOn(kind, columns) {
  const { gap } = MODULES[kind], n = pinsOn(kind), out = []
  for (const dir of [1, -1]) for (let u = 0; u < columns; u++) { const last = u + dir * (n - 1); if (last < 0 || last >= columns) continue; for (let v = Math.max(0, ROW_V.e - gap); v <= ROW_V.f && v + gap <= LAST_V; v++) out.push({ kind, u, v, dir }) }
  return out
}
// The pin that the picture of a module begins with: next to the USB socket, on its left with the socket at the top.
export const firstPin = seat => pinsOf(seat).find(p => p.side === (seat.dir < 0 ? 'top' : 'bottom'))

// A photo shows well where a module lies in the picture, but the row it stands in only to within one: its top is above the
// board, and from the side that looks like a row more or less. These are the rows to ask about.
export const startsOf = (seat, columns) => [-1, 0, 1].map(by => ({ ...seat, u: seat.u + by })).filter(({ u }) => { const last = u + seat.dir * (pinsOn(seat.kind) - 1); return Math.min(u, last) >= 0 && Math.max(u, last) < columns })

// Giving the names goes in steps: which module, where its socket is, whether that is the right end, which row, the names; or
// by two corner pins. guess: the page has found the module by itself; 'open' while asking whether it is one, then 'right'.
// Everything that is known so far is in one object, and this is the step before. Null: before the first.
export const backFrom = ({ taps, ...known }) => {
  const { kind, shown, seat, guess } = known; if (taps) return taps.length ? { ...known, taps: [] } : known
  if (guess) return guess === 'open' ? null : { kind, shown, guess: seat ? guess : 'open' }
  return seat ? { kind, shown } : shown ? { kind } : kind ? {} : null
}
