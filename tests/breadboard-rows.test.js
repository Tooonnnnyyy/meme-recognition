import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { asPrinted, byTwoTaps, holeToAsk, renumber, resized, rowsSeen, rowsToTap } from '../src/breadboard/photo/rows.js'
import { printed, rowAt } from '../src/breadboard/photo/names.js'
import { readPrint } from '../src/breadboard/vision/print.js'
import { decodeModel } from '../src/breadboard/vision/reader.js'
import { findInPhoto, foundBy, renamed } from '../src/breadboard/photo/read.js'
import { bent, drawBoard, view } from './helpers/draw-board.js'

const model = decodeModel(JSON.parse(readFileSync(new URL('../src/breadboard/vision/print-model.json', import.meta.url))))
const size = { width: 1400, height: 620 }, grid = (H, boardId) => foundBy({ H, columns: { half: 30, full: 63 }[boardId], boardId, rails: null, ...size, warp: null }, true)
const at = (H, u, v) => { const z = H[6] * u + H[7] * v + H[8]; return [(H[0] * u + H[1] * v + H[2]) / z, (H[3] * u + H[4] * v + H[5]) / z] }, off = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])

test('rows with holes and bare rows are told apart, and rows outside the photo are neither', () => {
  const H = view({ ...size, pitch: 24 }), seen = rowsSeen(drawBoard({ ...size, H }), grid(H, 'half').lens, -40, 60); assert.equal(seen.get(-40), null); assert.ok(seen.get(3) > 0.8); assert.ok(seen.get(-4) < 0.2); assert.ok(seen.get(34) < 0.2)
})

test('a grid of 30 rows on a board whose holes go on becomes a long one, with every hole in its place', () => {
  // 45 rows of a long board are in view, a little tilted; the short grid covers the first 30.
  const H = view({ ...size, boardId: 'full', pitch: 30, dx: 330, tilt: 0.15 }), frame = drawBoard({ ...size, boardId: 'full', H }), long = resized(grid(H, 'half'), frame, true)
  assert.equal(long.boardId, 'full'); assert.equal(long.columns, 63); for (const [id, u, v] of [['a5', 4, 11], ['j30', 29, 0], ['e41', 40, 7]]) assert.ok(off(long.lens.hole(id), at(H, u, v)) < 5, `${id}: ${off(long.lens.hole(id), at(H, u, v))}`)
})

// The finder's own grid on a drawn board, its rows counted as they were drawn, and only the first 30 of them.
const lensed = (H, u, v, bend) => bent(...at(H, u, v), bend, size.width, size.height)
const firstThirty = (frame, H, bend) => {
  const seen = findInPhoto(() => frame, { sizes: [1400] }), whole = seen.lens.at(0, 5)[0] < seen.lens.at(5, 5)[0] ? seen : renamed(seen, { turned: true, by: 0 }), mark = lensed(H, 30, 5, bend); let by = null; for (let u = -62; u < 125; u++) if (off(whole.lens.at(u, 5), mark) < whole.lens.pitch(u, 5) / 2) by = 30 - u
  assert.notEqual(by, null); return foundBy({ ...renamed(whole, { turned: false, by }).seen, columns: 30, boardId: 'half', rails: null }, true)
}

test('a longer grid keeps to the holes behind a covered stretch and through a bent lens', () => {
  for (const bend of [0, 0.03]) {
    const H = view({ ...size, boardId: 'full', pitch: 20, tilt: 0.45 }), frame = drawBoard({ ...size, boardId: 'full', H, bend, covered: (u, v) => u > 37 && u < 50 && v > 3 }), long = resized(firstThirty(frame, H, bend), frame, true); assert.equal(long.boardId, 'full')
    for (const [id, u, v] of [['a3', 2, 11], ['j40', 39, 0], ['a55', 54, 11], ['j61', 60, 0]]) { const d = off(long.lens.hole(id), lensed(H, u, v, bend)) / long.lens.pitch(u, v); assert.ok(d < 0.3, `${id}, bend ${bend}: ${d.toFixed(2)} holes off`) }
  }
})

test('only rows that are in the photo have to agree before a grid gets longer', () => {
  // A close-up of rows 15 to 43: half of the short grid lies outside the picture.
  const H = view({ ...size, boardId: 'full', pitch: 44, tilt: 0.1, dx: 100 }), frame = drawBoard({ ...size, boardId: 'full', H, bend: 0.03 }), long = resized(firstThirty(frame, H, 0.03), frame, true); assert.equal(long.boardId, 'full')
  for (const [u, v] of [[16, 0], [20, 11], [30, 7], [36, 0], [41, 11]]) { const d = off(long.lens.at(u, v), lensed(H, u, v, 0.03)) / long.lens.pitch(u, v); assert.ok(d < 0.3, `${u},${v}: ${d.toFixed(2)} holes off`) }
})

test('a grid of 63 rows on a short board becomes a short one; a grid that fits stays', () => {
  const H = view({ ...size, pitch: 24, dx: -250 }), frame = drawBoard({ ...size, H }); assert.equal(resized(grid(H, 'full'), frame, true).boardId, 'half'); const right = grid(H, 'half'); assert.equal(resized(right, frame, true), right)
  const L = view({ ...size, boardId: 'full', pitch: 20 }), long = grid(L, 'full'); assert.equal(resized(long, drawBoard({ ...size, boardId: 'full', H: L }), true), long)
})

test('a board that was cut to its real length can still be turned round, bent lens included', () => {
  const bend = 0.03, H = view({ ...size, pitch: 24, dx: -250 }), frame = drawBoard({ ...size, H, bend }), plain = findInPhoto(() => frame, { sizes: [1400] }), long = foundBy({ ...plain.seen, columns: 63, boardId: 'full', rails: null }, true), right = resized(long, frame, true)
  assert.equal(right.boardId, 'half'); const turned = renamed(right, { turned: true, by: 0 }); for (const [a, b] of [['a3', 'j28'], ['e20', 'f11'], ['j29', 'a2']]) assert.ok(off(turned.lens.hole(b), right.lens.hole(a)) < 0.6, `${a} ${b}`)
})

test('rows that are missing at the start are added too when nobody has read the numbers', () => {
  // Rows 11 to 40 carry the short grid, rows 1 to 10 are bare of it.
  const H = view({ ...size, boardId: 'full', pitch: 26, dx: 300 }), frame = drawBoard({ ...size, boardId: 'full', H }), shifted = [H[0], H[1], H[2] + 10 * H[0], H[3], H[4], H[5] + 10 * H[3], H[6], H[7], H[8] + 10 * H[6]], long = resized(grid(shifted.map(v => v / shifted[8]), 'half'), frame, false)
  assert.equal(long.boardId, 'full'); assert.ok(off(long.lens.hole('a3'), at(H, 2, 11)) < 5)
})

// Upright digits on a board that lies, numbers two behind the rows, and the other side on its head.
const both = ({ row, side }) => { const n = side === 'top' ? row - 2 : 62 - row; return n >= 0 && n % 5 === 0 ? { text: String(n), read: side === 'top' ? [1, 0] : [-1, 0], down: side === 'top' ? [0, 1] : [0, -1] } : false }

test('a board with two ways to hold it goes by the numbers that stand upright in the photo', () => {
  for (const angle of [0, Math.PI]) {
    const H = view({ ...size, boardId: 'full', pitch: 21, angle }), frame = drawBoard({ ...size, boardId: 'full', H, numbers: both }), found = findInPhoto(() => frame, { sizes: [1400] }), names = readPrint(model, frame, found.lens, found.boardId); assert.ok(names?.twoWay)
    const right = asPrinted(found, names, frame), hole = (u, v) => ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'].flatMap(r => Array.from({ length: 63 }, (_, c) => `${r}${c + 1}`)).find(id => off(right.lens.hole(id), at(H, u, v)) < 5)
    // Held one way the hole at the top left is a; held the other way round it is the one at the other end.
    const [u, v] = angle ? [62 - 11, 11] : [11, 0]; assert.deepEqual(printed(right, hole(u, v)), { row: 'a', number: 10 })
    const shown = right.lens.at(rowAt(right, right.print.side, 10), right.print.side === 'top' ? 0 : 11); assert.ok(off(shown, at(H, u, v)) < 5)
  }
})

test('print that runs along a lying board puts a at the top; print on a standing board leaves the letters alone', () => {
  const H = view({ ...size, boardId: 'full', pitch: 21 }), draw = numbers => drawBoard({ ...size, boardId: 'full', H, numbers }), fives = row => row === 1 || row % 5 === 0
  for (const [read, down, row] of [[[1, 0], [0, 1], 'a'], [[0, -1], [1, 0], 'j']]) {
    const frame = draw(({ row: r }) => fives(r) && { text: String(r), read, down }), found = findInPhoto(() => frame, { sizes: [1400] }), names = readPrint(model, frame, found.lens, found.boardId); assert.ok(names); const right = asPrinted(found, names, frame)
    const id = ['a25', 'j25'].find(h => off(right.lens.hole(h), at(H, 24, 0)) < 5); assert.deepEqual(printed(right, id), { row, number: 25 })
  }
})

test('one hole to compare with the print: a round number on the edge of the board, in view and near the middle', () => {
  const half = findInPhoto(() => drawBoard({ ...size, H: view({ ...size, pitch: 24 }) }), { sizes: [1400] }), one = holeToAsk(half, size); assert.match(one, /^[aj](10|20)$/)
  // Only rows 1 to 14 are in view: then it can only be row 10.
  const H = view({ ...size, pitch: 60, dx: 1100, tilt: 0.2 }), near = foundBy({ H, columns: 30, boardId: 'half', rails: null, ...size, warp: null }, true); assert.match(holeToAsk(near, size), /^[aj]10$/)
  const mini = foundBy({ H: view({ ...size, boardId: 'mini', pitch: 30 }), columns: 17, boardId: 'mini', rails: null, ...size, warp: null }, true); assert.match(holeToAsk(mini, size), /^[aj](5|10|15)$/)
})

test('a small board is numbered by its rows 5 and 15, for it has no row 20; a close-up may show neither 10 nor 20', () => {
  assert.deepEqual(rowsToTap('mini'), [[5, 15]]); assert.deepEqual(rowsToTap('half'), [[10, 20], [30, 40], [50, 60]]); assert.deepEqual(rowsToTap('full'), rowsToTap('half'))
  const mini = foundBy({ H: view({ ...size, boardId: 'mini', pitch: 30 }), columns: 17, boardId: 'mini', rails: null, ...size, warp: null }, true), right = renumber(mini, 'j13', 'j3', [5, 15])
  assert.ok(right); assert.ok(off(right.lens.hole('a5'), mini.lens.hole('j13')) < 0.6); assert.ok(off(right.lens.hole('a15'), mini.lens.hole('j3')) < 0.6); assert.equal(renumber(mini, 'a5', 'a13', [5, 15]), null)
})

test('two taps that leave real holes without a number are refused; two that fit make a longer board if they have to', () => {
  const H = view({ ...size, boardId: 'full', pitch: 20 }), frame = drawBoard({ ...size, boardId: 'full', H }), found = findInPhoto(() => frame, { sizes: [1400] }); assert.equal(found.boardId, 'full')
  assert.equal(byTwoTaps(found, frame, 'j21', 'j11'), null); assert.equal(byTwoTaps(found, frame, 'a30', 'a40'), null); assert.equal(byTwoTaps(found, frame, 'a10', 'a18'), null)
  const turned = byTwoTaps(found, frame, 'j54', 'j44'); assert.ok(turned); assert.ok(off(turned.lens.hole('a10'), found.lens.hole('j54')) < 0.6)
  // A close-up of rows 15 to 43 that passed for a short board: its row 6 is printed 20, its row 16 is printed 30.
  const near = view({ ...size, boardId: 'full', pitch: 44, tilt: 0.1, dx: 100 }), close = drawBoard({ ...size, boardId: 'full', H: near }), part = renamed(firstThirty(close, near, 0), { turned: false, by: -14 }), whole = byTwoTaps(part, close, 'a6', 'a16', [20, 30])
  assert.equal(whole?.boardId, 'full'); assert.ok(off(whole.lens.hole('a40'), at(near, 39, 11)) < 6)
})
