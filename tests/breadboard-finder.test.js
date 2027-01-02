import test from 'node:test'
import assert from 'node:assert/strict'
import { bent, drawBoard, lookAt, view } from './helpers/draw-board.js'
import { apply } from '../src/breadboard/vision/homography.js'
import { darkBlobs, integral, integralSquares } from '../src/breadboard/vision/holes.js'
import { findBoard } from '../src/breadboard/vision/lattice.js'
import { columnSlip } from '../src/breadboard/vision/rails.js'
import { BoardTracker, holeSpot } from '../src/breadboard/vision/tracker.js'

const settle = (frame, tracker = new BoardTracker(), times = 4) => { let seen = null; for (let k = 0; k < times; k++) seen = tracker.update(frame); return seen }
const off = (seen, H, id, u, v) => { const [x, y] = holeSpot(seen, id), [a, b] = apply(H, u, v); return Math.hypot(x - a, y - b) / seen.pitch }

test('a board is found whole, turned and tilted, with every corner hole in place', () => {
  for (const set of [{}, { angle: 0.35 }, { angle: -0.6, pitch: 17 }, { tilt: 0.25 }, { boardId: 'full', pitch: 13.5 }]) {
    const H = view(set), seen = settle(drawBoard({ ...set, H })), last = set.boardId === 'full' ? 63 : 30
    assert.ok(seen, JSON.stringify(set)); assert.equal(seen.boardId, set.boardId || 'half')
    for (const [id, u, v] of [['j1', 0, 0], ['a1', 0, 11], [`a${last}`, last - 1, 11], [`j${last}`, last - 1, 0]]) assert.ok(off(seen, H, id, u, v) < 0.15, `${JSON.stringify(set)} ${id} off by ${off(seen, H, id, u, v)}`)
  }
})

test('a board seen steeply is found to its near end, where the holes look twice as big', () => {
  for (const set of [{ tilt: 0.72, pitch: 20 }, { tilt: -0.7, pitch: 20, angle: 0.1 }, { tilt: 0.66, pitch: 19, angle: -0.25 }]) {
    const H = view(set), seen = settle(drawBoard({ ...set, H })); assert.ok(seen, JSON.stringify(set))
    for (const [id, u, v] of [['j1', 0, 0], ['a1', 0, 11], ['a30', 29, 11], ['j30', 29, 0], ['c28', 27, 9], ['h3', 2, 2]]) assert.ok(off(seen, H, id, u, v) < 0.25, `${JSON.stringify(set)} ${id} off by ${off(seen, H, id, u, v).toFixed(2)}`)
  }
})

test('a hole seen from the side is a squeezed square and still a hole, a scratch or a letter is none', () => {
  // One dark shape on plain plastic, upright or turned by 45 degrees.
  const spots = shape => [1, Math.SQRT1_2].map(c => { const w = 60, s = Math.sqrt(1 - c * c), gray = new Uint8ClampedArray(w * w).map((_, i) => { const x = i % w - 30, y = Math.floor(i / w) - 30; return shape(Math.abs(c * x + s * y), Math.abs(c * y - s * x)) ? 40 : 210 }); return darkBlobs(gray, integral(gray, w, w), integralSquares(gray, w, w), w, w, 14).length }).join(' ')
  assert.equal(spots((x, y) => x < 7.5 && y < 7.5), '1 1', 'seen from above'); assert.equal(spots((x, y) => x < 6.5 && y < 2.5), '1 1', 'seen at 67 degrees'); assert.equal(spots((x, y) => x / 11 + y / 4 < 1), '1 1', 'the same, over a corner')
  assert.equal(spots((x, y) => x < 9.5 && y < 1.5), '0 0', 'a scratch'); assert.equal(spots((x, y) => Math.max(x, y) < 7 && Math.max(x, y) > 4), '0 0', 'a printed letter')
})

test('a board seen steeply from any side is found, and with its full length', () => {
  // The rows lie closer together than the letters, or the other way round, and every hole is as much squeezed as the steps are.
  for (const slant of [50, 60, 66]) for (const [side, turn] of [[0, 0], [25, 20], [45, 45], [65, 0], [90, 45]]) {
    const H = lookAt({ slant, side, turn }), seen = settle(drawBoard({ H })), what = `slant ${slant} side ${side} turn ${turn}`; assert.ok(seen, what); assert.equal(seen.boardId, 'half', what)
    for (const [id, u, v] of [['j1', 0, 0], ['a1', 0, 11], ['a30', 29, 11], ['j30', 29, 0]]) assert.ok(off(seen, H, id, u, v) < 0.25, `${what} ${id} off by ${off(seen, H, id, u, v).toFixed(2)}`)
  }
})

test('wood grain around the board does not hold the grid in the wrong place', () => {
  const big = (u, v) => Math.hypot(u - 20, v - 4.5) < 2 || (Math.abs(v - 9 + (u - 20) * 0.2) < 0.7 && u > 19 && u < 27)
  for (const set of [{ tilt: 0.5, pitch: 21, angle: 0.25 }, { tilt: -0.55, pitch: 21, angle: -0.2 }, { tilt: 0.6, pitch: 20 }, { tilt: 0.3, pitch: 26, angle: 0.3 }]) for (const grain of [12, 25]) {
    const H = view(set), seen = settle(drawBoard({ ...set, H, grain, covered: big })); assert.ok(seen, JSON.stringify(set))
    for (const [id, u, v] of [['j1', 0, 0], ['a1', 0, 11], ['a30', 29, 11], ['j30', 29, 0]]) assert.ok(off(seen, H, id, u, v) < 0.25, `${JSON.stringify(set)} grain ${grain} ${id} off by ${off(seen, H, id, u, v).toFixed(2)}`)
  }
})

test('a band of parts across the board does not cut off its other end', () => {
  for (const set of [{ boardId: 'full', tilt: 0.5, pitch: 13, bend: 0.05 }, { boardId: 'full', tilt: -0.6, pitch: 13, bend: 0.05, angle: 0.06 }, { tilt: 0.5, pitch: 23, bend: 0.06 }]) {
    const { columns } = { columns: set.boardId === 'full' ? 63 : 30 }, band = (u, v) => Math.abs(u - columns * 0.45) < columns * 0.11 && v > -1 && v < 12, H = view(set), seen = settle(drawBoard({ ...set, H, covered: band }))
    assert.ok(seen, JSON.stringify(set)); assert.equal(seen.boardId, set.boardId || 'half', JSON.stringify(set))
    for (const [id, u, v] of [['j1', 0, 0], ['a1', 0, 11], [`a${columns}`, columns - 1, 11], [`j${columns}`, columns - 1, 0]]) { const [x, y] = holeSpot(seen, id), [a, b] = bent(...apply(H, u, v), set.bend, 960, 540), e = Math.hypot(x - a, y - b) / seen.pitch; assert.ok(e < 0.45, `${JSON.stringify(set)} ${id} off by ${e.toFixed(2)}`) }
  }
})

test('parts that leave only small islands of holes in view do not hide the board', () => {
  // Something lies over every fourth row: fifteen holes at most are left side by side.
  for (const set of [{ pitch: 24 }, { pitch: 24, angle: 0.3, tilt: 0.3 }]) {
    const H = view(set), seen = settle(drawBoard({ ...set, H, covered: (u, v) => v > -1.2 && v < 12.2 && u - 4 * Math.floor(u / 4) > 2.5 && u - 4 * Math.floor(u / 4) < 3.5 })), what = JSON.stringify(set); assert.ok(seen, what); assert.equal(seen.boardId, 'half', what)
    for (const [id, u, v] of [['j1', 0, 0], ['a1', 0, 11], ['a30', 29, 11], ['j30', 29, 0]]) assert.ok(off(seen, H, id, u, v) < 0.25, `${what} ${id} off by ${off(seen, H, id, u, v).toFixed(2)}`)
  }
})

test('a lens that bends straight lines does not move the ends of a long board off their holes', () => {
  const size = { boardId: 'full', width: 1500, height: 900, pitch: 21, dy: 250, tilt: 0.3 }, H = view(size)
  for (const bend of [0.03, 0.05, 0.06, 0.07]) {
    const seen = settle(drawBoard({ ...size, H, bend })); assert.ok(seen); assert.equal(seen.boardId, 'full')
    for (const [id, u, v] of [['j1', 0, 0], ['a1', 0, 11], ['a6', 5, 11], ['c32', 31, 9], ['a63', 62, 11], ['j63', 62, 0]]) { const [x, y] = holeSpot(seen, id), [a, b] = bent(...apply(H, u, v), bend, size.width, size.height), e = Math.hypot(x - a, y - b) / seen.pitch; assert.ok(e < 0.25, `bend ${bend} ${id} off by ${e.toFixed(2)}`) }
  }
})

test('a battery with print on it, lying across the board, is not taken for rows of holes', () => {
  // The print stands between two rows. Who counts it as a row calls every hole behind the battery by another number.
  const size = { width: 1100, height: 420, boardId: 'full' }, H = view({ ...size, pitch: 16 }), frame = drawBoard({ ...size, H, covered: (u, v) => u > 37.5 && u < 50.5 && v > -1.2 })
  for (let u = 40.5; u < 48; u++) for (const v of [1, 2, 3, 4, 7, 8, 9, 10]) { const [x, y] = apply(H, u, v).map(Math.round); for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) frame.data.set([8, 30, 20], ((y + b) * size.width + x + a) * 4) }
  const seen = settle(frame); assert.ok(seen); assert.equal(seen.boardId, 'full')
  for (const [id, u, v] of [['j1', 0, 0], ['a1', 0, 11], ['a30', 29, 11], ['a52', 51, 11], ['a63', 62, 11], ['j63', 62, 0]]) assert.ok(off(seen, H, id, u, v) < 0.25, `${id} off by ${off(seen, H, id, u, v).toFixed(2)}`)
})

test('a long module across the middle, one power rail broken off: still the whole board', () => {
  // A development board covers 20 rows; some people snap one of the rails off.
  for (const [from, set] of [[12.5, { pitch: 13.5 }], [12.5, { pitch: 13, tilt: 0.35 }], [20.5, { pitch: 13, tilt: 0.35, bend: 0.02 }], [20.5, { pitch: 13, tilt: -0.3, bend: 0.03 }]]) {
    const H = view({ boardId: 'full', ...set }), covered = (u, v) => (u > from && u < from + 20 && v > -1 && v < 12) || v < -1.4, seen = settle(drawBoard({ boardId: 'full', ...set, H, covered })), what = `${JSON.stringify(set)} from ${from}`
    assert.ok(seen, what); assert.equal(seen.boardId, 'full', what)
    for (const [id, u, v] of [['j1', 0, 0], ['a1', 0, 11], ['a63', 62, 11], ['j63', 62, 0]]) { const [x, y] = holeSpot(seen, id), [a, b] = bent(...apply(H, u, v), set.bend || 0, 960, 540), e = Math.hypot(x - a, y - b) / seen.pitch; assert.ok(e < 0.45, `${what} ${id} off by ${e.toFixed(2)}`) }
  }
})

test('a large part over one end does not make a board shorter: its power rails show how long it is', () => {
  const last = { half: 30, full: 63, mini: 17 }
  for (const [set, from, to] of [[{ pitch: 22 }, -2, 12.5], [{ pitch: 22, angle: 0.2, tilt: 0.3 }, 16.5, 31], [{ pitch: 20, tilt: -0.3 }, 14.5, 31], [{ boardId: 'full', pitch: 13.5 }, -2, 24.5], [{ boardId: 'mini', pitch: 24 }, 90, 91]]) {
    const H = view(set), id = set.boardId || 'half', n = last[id], seen = settle(drawBoard({ ...set, H, covered: (u, v) => u > from && u < to && v > -1.2 && v < 12.2 })), what = JSON.stringify(set)
    assert.ok(seen, what); assert.equal(seen.boardId, id, what)
    // Without coloured rails nothing tells which way round a small board lies.
    const turned = id === 'mini' && off(seen, H, 'j1', 0, 0) > 5
    for (const [hole, u, v] of [['j1', 0, 0], ['a1', 0, 11], [`a${n}`, n - 1, 11], [`j${n}`, n - 1, 0]]) { const e = turned ? off(seen, H, hole, n - 1 - u, 11 - v) : off(seen, H, hole, u, v); assert.ok(e < 0.3, `${what} ${hole} off by ${e.toFixed(2)}`) }
  }
})

test('a flat part over one end does not push the board out over the table', () => {
  // No rail is in view. At the free end bare plastic follows the last row; under the part there may be more holes.
  for (const [set, n, from] of [[{ pitch: 24, tilt: 0.3 }, 30, 23.5], [{ pitch: 24 }, 30, 18.5], [{ boardId: 'mini', pitch: 28 }, 17, 13.5]]) {
    const H = view(set), seen = settle(drawBoard({ ...set, H, covered: (u, v) => v < -1 || v > 12 || u > from })), what = JSON.stringify(set); assert.ok(seen, what); assert.equal(seen.columns, n, what)
    // Without coloured rails nothing tells which way round it lies.
    const turned = off(seen, H, 'j1', 0, 0) > 5, e = turned ? off(seen, H, `a${n}`, 0, 0) : off(seen, H, 'j1', 0, 0); assert.ok(e < 0.3, `${what}: ${e.toFixed(1)} holes off`)
  }
})

test('the power rails tell a close-up of a long board from a short one, and where its last row is', () => {
  const size = { width: 1000, height: 900, boardId: 'full' }, rail = v => v < -1.2 || v > 12.2
  for (const [what, set, covered] of [
    // Parts on most of the board: only its last 17 rows and the last five holes of every rail are free, and one hole in five between the parts.
    ['parts up to row 46', { pitch: 28, dx: -560 }, (u, v) => (rail(v) ? u < 55.5 : u < 45.5 && (Math.round(u) * 3 + Math.round(v)) % 5 > 0)],
    // Three legs stand in the last row, the rows before it are free, one rail lies outside the photo.
    ['legs in the last row', { pitch: 46, dx: -1060, dy: -190 }, (u, v) => u > 61.5 && u < 62.5 && v > -0.5 && v < 8.5],
    // The first 28 rows in view, and ten holes of one rail.
    ['rows 1 to 28', { pitch: 34, dx: 614 }, (u, v) => v < -1.2 || (v > 12.2 && (u < 7.5 || u > 19.5))]]) {
    const H = view({ ...size, ...set }), seen = settle(drawBoard({ ...size, H, covered })); assert.ok(seen, what); assert.equal(seen.boardId, 'full', what)
    // Where the coloured lines are covered too, it may be counted from the other end.
    const round = off(seen, H, 'a1', 62, 0) < 1
    for (const [id, u, v] of [['a50', 49, 11], ['a10', 9, 11]]) { const e = round ? off(seen, H, id, 62 - u, 11 - v) : off(seen, H, id, u, v); assert.ok(e < 0.3, `${what}: ${id} off by ${e.toFixed(2)}`) }
  }
})

test('the grid ends where the board ends and not on the bare table, however many rows wires hide at the other side', () => {
  // The last 12 rows of a long board are free, 14 more in view lie under wires of two colours, and beside the board there is table for 9 rows.
  const size = { width: 1050, height: 700, boardId: 'full' }, H = view({ ...size, pitch: 30, dx: -657 }), frame = drawBoard({ ...size, H, covered: u => u < 50.5 }), { data } = frame
  for (let k = 0; k < data.length; k += 4) if (data[k] === 30 && data[k + 1] === 110 && (k / 4 % size.width + 2 * Math.floor(k / 4 / size.width)) % 46 < 20) data.set([232, 200, 70], k)
  const seen = settle(frame); assert.ok(seen); assert.equal(seen.boardId, 'full')
  const ends = ['a1', 'j1', 'a63', 'j63'].map(id => Math.min(off(seen, H, id, 62, 0), off(seen, H, id, 62, 11))); assert.equal(ends.filter(e => e < 0.3).length, 2, `corners off by ${ends.map(e => e.toFixed(1))}`)
})

test('rails move the grid only by whole rows, and those of a long board never a short grid', () => {
  const slip = (a, b, board, jump = 0) => columnSlip({ top: { phase: a, jump }, bottom: { phase: b, jump } }, board)
  assert.equal(slip(1.5, 1.5, 'half'), 1); assert.equal(slip(3, 3, 'full'), 1); assert.equal(slip(2, 2, 'full'), 0); assert.equal(slip(0.5, 1.5, 'half'), 0)
  for (const [phase, board] of [[2.5, 'full'], [1.5, 'full'], [2, 'half'], [1, 'half']]) assert.equal(slip(phase, phase, board), 0, `${phase} on ${board}`)
  // A rail that is broken in the middle begins half a hole sooner. Measured places are never quite round.
  assert.equal(slip(1.5, 1.5, 'full', 1), 0); assert.equal(slip(2.46, 2.53, 'full', 1), 1); assert.equal(slip(2.94, 3.07, 'full'), 1); assert.equal(slip(2.94, 3.4, 'full'), 0)
  // Some makers begin their rails half a hole further on.
  const H = view({ boardId: 'full', pitch: 13.5 }), seen = settle(drawBoard({ boardId: 'full', H, phase: 2.5 })); for (const [id, u, v] of [['j1', 0, 0], ['a63', 62, 11]]) assert.ok(off(seen, H, id, u, v) < 0.3, `${id} off by ${off(seen, H, id, u, v).toFixed(2)}`)
})

test('printed numbers beside the strip are not taken for a row of holes', () => {
  for (const print of [90, 120, 150, 180]) for (const set of [{}, { angle: 0.2, pitch: 20 }, { pitch: 28, angle: -0.1, tilt: 0.3 }]) {
    const H = view(set), seen = settle(drawBoard({ ...set, H, print, covered: (u, v) => v > 9.5 && v < 11.5 && u > 7.5 && u < 13.5 })); assert.ok(seen)
    for (const [id, u, v] of [['j1', 0, 0], ['a30', 29, 11]]) assert.ok(off(seen, H, id, u, v) < 0.15, `grey ${print} ${JSON.stringify(set)} ${id} off by ${off(seen, H, id, u, v).toFixed(2)}`)
  }
})

test('a board held upside down still gets column 1 and row a right', () => {
  const H = view({ angle: Math.PI }), seen = settle(drawBoard({ H }))
  assert.ok(off(seen, H, 'j1', 0, 0) < 0.15)
  assert.ok(off(seen, H, 'a30', 29, 11) < 0.15)
})

test('plus and minus follow the printed colours, whichever line is outside', () => {
  const H = view({})
  for (const redOutside of [{ top: false, bottom: true }, { top: true, bottom: true }, { top: false, bottom: false }]) {
    const seen = settle(drawBoard({ H, redOutside }))
    const turned = off(seen, H, 'j1', 0, 0) > 1, place = (side, red) => (side === 'top' ? -1 : 1) * (2.8 + (red ? 1 : 0)) + (side === 'top' ? 0 : 11)
    const at = (id, side) => off(seen, H, id, turned ? 29 - 24.5 : 0.5, place(side, redOutside[side]))
    if (!turned) { assert.ok(at('T+1', 'top') < 0.2, `T+ ${JSON.stringify(redOutside)}`); assert.ok(at('B+1', 'bottom') < 0.2, `B+ ${JSON.stringify(redOutside)}`) }
  }
})

test('rail holes are found where this board has them', () => {
  const H = view({ boardId: 'full', pitch: 13.5 }), seen = settle(drawBoard({ boardId: 'full', H, near: 2.6, phase: 1.5 }))
  assert.ok(off(seen, H, 'B-1', 1.5, 13.6) < 0.2)
  assert.ok(off(seen, H, 'T+50', 1.5 + 58, -2.6) < 0.2)
})

test('the same board stays the same board while it moves', () => {
  const tracker = new BoardTracker(); let generation = null
  for (let k = 0; k < 14; k++) {
    const H = view({ angle: 0.1 + k * 0.02, dx: k * 6, dy: k * 3 }), seen = tracker.update(drawBoard({ H }))
    assert.ok(seen, `frame ${k}`); assert.ok(off(seen, H, 'c12', 11, 9) < 0.15, `frame ${k}`)
    if (k > 2) assert.equal(seen.generation, generation); generation = seen.generation
  }
})

test('a jump of about one hole between two pictures never shifts the numbers', () => {
  for (const [dx, dy, angle] of [[24, 0, 0], [-26, 0, 0], [0, 24, 0], [0, -23, 0], [25, 25, 0], [48, 0, 0], [-47, 3, 0.05], [70, -24, 0.02], [130, 20, -0.04], [120, 0, 0], [-96, 0, 0], [144, 24, 0]]) for (const start of [0, 0.3]) {
    const tracker = new BoardTracker(); settle(drawBoard({ H: view({ angle: start }) }), tracker)
    const H = view({ angle: start + angle, dx, dy }), seen = tracker.update(drawBoard({ H }))
    if (seen) for (const [id, u, v] of [['j1', 0, 0], ['a30', 29, 11]]) assert.ok(off(seen, H, id, u, v) < 0.15, `moved by ${dx},${dy}: ${id} off by ${off(seen, H, id, u, v).toFixed(2)}`)
  }
})

test('no board, no answer', () => {
  const frame = { data: new Uint8ClampedArray(320 * 240 * 4).fill(180), width: 320, height: 240 }
  assert.equal(findBoard(frame), null)
  assert.equal(new BoardTracker().update(frame), null)
})
