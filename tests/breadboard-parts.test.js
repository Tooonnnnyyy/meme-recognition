import test from 'node:test'
import assert from 'node:assert/strict'
import { makeLens } from '../src/breadboard/photo/lens.js'
import { cutOut, legsOf, withLegs } from '../src/breadboard/photo/parts.js'
import { BoardTracker } from '../src/breadboard/vision/tracker.js'
import { invert } from '../src/breadboard/vision/homography.js'
import { drawBoard, view } from './helpers/draw-board.js'

function scene(set, covered) {
  const frame = drawBoard({ ...set, H: view(set), covered }), t = new BoardTracker(); let seen; for (let k = 0; k < 3; k++) seen = t.update(frame)
  const lens = makeLens({ ...seen, width: frame.width, height: frame.height }), data = cutOut(frame, lens, seen)
  return { frame, lens, alpha: (u, v) => { const [x, y] = lens.at(u, v); return data[(Math.round(y) * frame.width + Math.round(x)) * 4 + 3] / 255 } }
}

test('what lies on the board is cut out of the photo, holes and plastic are not', () => {
  const part = (u, v) => (Math.abs(v - 8) < 0.5 && u > 4 && u < 12) || Math.hypot(u - 20, v - 3) < 1.4
  for (const set of [{ pitch: 24 }, { pitch: 22, tilt: 0.4, angle: 0.2 }]) {
    const { alpha } = scene(set, part)
    for (const [u, v] of [[6, 8], [10.5, 8], [20, 3], [20.8, 3.5]]) assert.ok(alpha(u, v) > 0.8, `part at ${u},${v}: ${alpha(u, v).toFixed(2)}`)
    for (const [u, v] of [[15, 8], [25, 3], [15.5, 8.5], [3, 10], [12, 5.5], [8, 0], [27.5, 10.5], [5.5, -2.8]]) assert.ok(alpha(u, v) < 0.25, `board at ${u},${v}: ${alpha(u, v).toFixed(2)}`)
  }
})

test('beside the board the photo steps back into the dark', () => {
  const { frame, lens } = scene({ pitch: 20 }, () => false), seen = new BoardTracker().update(frame), data = cutOut(frame, lens, seen), q = (4 * frame.width + 4) * 4
  assert.ok(data[q + 3] > 110 && data[q + 3] < 145, `${data[q + 3]}`); assert.equal(data[q], frame.data[q])
})

test('what reaches over the edge of the board fades out there instead of being cut off', () => {
  const { alpha } = scene({ pitch: 16 }, (u, v) => Math.abs(u - 15) < 1 && v > 5), edge = 11 + 4.8, bare = alpha(24, edge + 0.7)
  assert.ok(alpha(15, edge - 0.4) > 0.9); assert.ok(alpha(15, edge + 0.5) > 0.85, `just outside ${alpha(15, edge + 0.5).toFixed(2)}`); assert.ok(Math.abs(alpha(15, edge + 5) - bare) < 0.03, 'further out like the table'); assert.ok(Math.abs(bare - 0.5) < 0.05, `table ${bare.toFixed(2)}`)
})

test('the table beside a part that ends at the edge steps back like the rest of the table', () => {
  const edge = 11 + 4.8, { alpha } = scene({ pitch: 16 }, (u, v) => Math.abs(u - 15) < 1 && v > 5 && v < edge), bare = alpha(24, edge + 0.7)
  assert.ok(alpha(15, edge - 0.4) > 0.9); for (const far of [0.4, 0.7, 1.5, 2.5]) assert.ok(Math.abs(alpha(15, edge + far) - bare) < 0.05, `${far} holes outside: ${alpha(15, edge + far).toFixed(2)}, the table ${bare.toFixed(2)}`)
})

test('something that covers a long stretch of the board is still a part, all the way through', () => {
  const { alpha } = scene({ pitch: 24, tilt: 0.3 }, (u, v) => Math.abs(v - 9) < 1.6 && u > 3 && u < 24)
  for (const [u, v] of [[8, 9], [12.5, 9.5], [14, 8], [18, 10], [21, 9.3]]) assert.ok(alpha(u, v) > 0.8, `cover at ${u},${v}: ${alpha(u, v).toFixed(2)}`)
  for (const [u, v] of [[27.5, 9], [12, 3], [20, 1.5], [1.5, 9.5]]) assert.ok(alpha(u, v) < 0.25, `board at ${u},${v}: ${alpha(u, v).toFixed(2)}`)
})

test('specks such as printed numbers are left out, a thin leg is not', () => {
  const { alpha } = scene({ pitch: 24 }, (u, v) => (Math.abs(u - 10) < 0.22 && Math.abs(v + 1) < 0.25) || (Math.abs(u - 20) < 0.13 && v > 6.9 && v < 11))
  assert.ok(alpha(10, -1) < 0.25, `speck ${alpha(10, -1).toFixed(2)}`); assert.ok(alpha(20, 8.5) > 0.6, `leg ${alpha(20, 8.5).toFixed(2)}`)
})

// Light and plastic of any colour: `paint(u, v)` gives what each channel is multiplied with. A part keeps its own colour.
function tinted(set, covered, paint, own = null) {
  const H = view(set), frame = drawBoard({ ...set, H, covered }), back = invert(H), { width: w, height: h } = frame, data = new Uint8ClampedArray(frame.data), t = new BoardTracker(); let seen; for (let k = 0; k < 3; k++) seen = t.update(frame)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const z = back[6] * x + back[7] * y + back[8], u = (back[0] * x + back[1] * y + back[2]) / z, v = (back[3] * x + back[4] * y + back[5]) / z; if (u < -1.5 || u > 30.5 || v < -5.5 || v > 16.5 || ((covered(u, v) && !own))) continue
    if (covered(u, v)) { data.set(own, (y * w + x) * 4); continue }
    const f = paint(u, v); for (let c = 0; c < 3; c++) data[(y * w + x) * 4 + c] *= f[c]
  }
  const lens = makeLens({ ...seen, width: w, height: h }), cut = cutOut({ ...frame, data }, lens, seen)
  return (u, v) => { const [x, y] = lens.at(u, v); return cut[(Math.round(y) * w + Math.round(x)) * 4 + 3] / 255 }
}
const wire = (u, v) => Math.abs(v - 8 - 0.12 * (u - 12)) < 0.35 && u > 6 && u < 18
const BARE = [[3, 2], [9.5, 2.5], [15, 1], [21, 3.4], [26.5, 2], [4, 10], [10, 10.6], [21.5, 8.5], [26, 9.5], [12.5, 5.5], [24, 5.6]], ON = [[8, 7.5], [12, 8], [15, 8.36]]

test('a board of coloured plastic is as clear as a white one, also where it gets darker', () => {
  for (const [name, colour] of [['green', [0.12, 0.66, 0.34]], ['red', [0.85, 0.14, 0.16]], ['blue', [0.16, 0.3, 0.9]], ['yellow', [0.95, 0.8, 0.12]]]) {
    const alpha = tinted({ pitch: 24, tilt: 0.3 }, wire, (u, v) => colour.map(c => c * (1.05 - 0.016 * u - 0.012 * v)), name === 'red' ? [40, 120, 210] : [196, 58, 50])
    for (const [u, v] of BARE) assert.ok(alpha(u, v) < 0.25, `${name} board at ${u},${v}: ${alpha(u, v).toFixed(2)}`)
    for (const [u, v] of ON) assert.ok(alpha(u, v) > 0.7, `wire on ${name} at ${u},${v}: ${alpha(u, v).toFixed(2)}`)
  }
})

test('the glow of a lamp and a soft shadow on the board are not parts, a wire in them is one', () => {
  const near = (u, v, a, b, r) => Math.exp(-((u - a) ** 2 + (v - b) ** 2) / (2 * r * r))
  for (const [name, paint] of [['red glow', (u, v) => { const g = 0.75 * near(u, v, 20, 3, 4); return [1, 1 - g, 1 - g] }], ['shadow', (u, v) => { const g = 1 - 0.55 * near(u, v, 9, 3, 3.5); return [g, g, g] }], ['blue light', () => [0.3, 0.42, 1]]]) {
    const alpha = tinted({ pitch: 24 }, wire, paint)
    for (const [u, v] of BARE) assert.ok(alpha(u, v) < 0.25, `${name}, board at ${u},${v}: ${alpha(u, v).toFixed(2)}`)
    for (const [u, v] of ON) assert.ok(alpha(u, v) > 0.7, `${name}, wire at ${u},${v}: ${alpha(u, v).toFixed(2)}`)
  }
})

test('light that falls softly into the groove between two parts is not a part, a grey leg across it is one', () => {
  const near = (u, v, a, b, r) => Math.exp(-((u - a) ** 2 + (v - b) ** 2) / (2 * r * r)), leg = (u, v) => Math.abs(u - 22) < 0.14 && v > 3 && v < 8
  for (const much of [-0.22, 0.14]) {
    const alpha = tinted({ pitch: 26 }, leg, (u, v) => { const g = 0.86 * (1 + (v > 4.6 && v < 6.4 ? much * near(u, v, 14, 5.5, 1.3) : 0)); return [g, g, g] }, [150, 148, 145])
    for (const u of [13, 14, 15]) assert.ok(alpha(u, 5.5) < 0.2, `light ${much} at ${u}: ${alpha(u, 5.5).toFixed(2)}`)
    for (const v of [5, 5.5, 6]) assert.ok(alpha(22, v) > 0.6, `leg at ${v}: ${alpha(22, v).toFixed(2)}`)
  }
})

test('a leg that passes close to another part takes nothing away from it', () => {
  const width = 80, height = 40, data = new Uint8ClampedArray(width * height * 4).fill(190), q = (x, y) => (y * width + x) * 4 + 3; for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data[q(x, y)] = y >= 13 ? 255 : 0
  const out = withLegs({ data, width, height }, [{ line: [[10, 10], [60, 10]], wide: 3 }]); for (let y = 13; y < height; y++) for (let x = 0; x < width; x++) assert.equal(out[q(x, y)], 255, `${x},${y}`)
})

test('a leg whose way is known is whole, also where its metal looked like the board', () => {
  const width = 80, height = 40, data = new Uint8ClampedArray(width * height * 4).fill(190); for (let k = 3; k < data.length; k += 4) data[k] = 0
  const alpha = (d, x, y) => d[(y * width + x) * 4 + 3], out = withLegs({ data, width, height }, [{ line: [[10, 10], [60, 10]], wide: 3 }, { line: [[10, 30], [60, 30]], wide: 3, long: 20 }, { line: [[70, 30], [95, 30]], wide: 3 }])
  for (const x of [10, 35, 60]) assert.equal(alpha(out, x, 10), 255); assert.equal(alpha(out, 35, 16), 0); assert.ok(alpha(out, 35, 13) > 0 && alpha(out, 35, 13) < 255, 'its edge is soft')
  // Only as far as it is bare metal, and nothing outside the photo.
  assert.equal(alpha(out, 25, 30), 255); assert.equal(alpha(out, 45, 30), 0); assert.equal(alpha(out, 79, 30), 255); assert.equal(alpha(out, 0, 31), 0)
  assert.equal(alpha(data, 35, 10), 0, 'what was cut out before stays as it was'); assert.equal(out[(10 * width + 35) * 4], 190)
})

test('of a wire only the pin in the hole is bare metal, of a resistor or a lamp the whole way', () => {
  const lens = { place: id => [+id.slice(1), 0], pitch: u => 10 + u }, parts = [{ id: 'w', type: 'wire', ends: ['pin:13', 'a10'] }, { id: 'r', type: 'resistor', ends: ['e10', 'f20'] }, { id: 'l', type: 'led', ends: ['j1', 'j2'] }], lines = { w: [[0, 0], [9, 9]], r: [[5, 5], [6, 6]], l: null }
  const [w, r, ...none] = legsOf(parts, (p, from, to) => lines[p.id] && { ...lines[p.id], from, to }, lens); assert.equal(none.length, 0); assert.deepEqual([w.line.from, w.line.to], ['a10', 'pin:13'], 'it begins in the hole')
  assert.ok(w.long > 20 && w.long < 50); assert.equal(r.long, undefined); assert.ok(w.wide > 1 && w.wide < 4)
})
