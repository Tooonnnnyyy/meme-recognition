import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as rowsOf from '../src/breadboard/photo/rows.js'
import { printed, rowAt } from '../src/breadboard/photo/names.js'
import { readPrint } from '../src/breadboard/vision/print.js'
import { decodeModel } from '../src/breadboard/vision/reader.js'
import { railsBeside } from '../src/breadboard/vision/tracker.js'
import { findInPhoto, foundBy, renamed } from '../src/breadboard/photo/read.js'
import { numbered } from '../src/breadboard/photo/job.js'
import { BOARDS, getBoard } from '../src/breadboard/core/board.js'
import { fitHomography, invert } from '../src/breadboard/vision/homography.js'
import { prolonged, settle, slideColumns, spotsNear, turnAround } from '../src/breadboard/vision/lattice.js'
import { bent, drawBoard, view } from './helpers/draw-board.js'

const { asPrinted, between, byTwoTaps, holeToAsk, otherToAsk, renumber, resized, rowsSeen, rowsToTap } = rowsOf

const model = decodeModel(JSON.parse(readFileSync(new URL('../src/breadboard/vision/print-model.json', import.meta.url))))
const size = { width: 1400, height: 620 }, grid = (H, boardId) => foundBy({ H, columns: { mini: 17, half: 30, full: 63 }[boardId], boardId, rails: null, ...size, warp: null }, true)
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

// How far the worst hole in view lies beside its place, in holes.
const worst = (found, place, { width, height }) => { let most = [0]; for (let u = 0; u < found.columns; u++) for (const v of [0, 1, 2, 3, 4, 7, 8, 9, 10, 11]) { const p = place(u, v), d = off(found.lens.at(u, v), p) / found.lens.pitch(u, v); if (p[0] > 12 && p[1] > 12 && p[0] < width - 12 && p[1] < height - 12 && d > most[0]) most = [d, u, v] } return most.map(x => +x.toFixed(2)) }

test('a longer grid follows the holes to its end where parts leave only two of each row open, bent lens included', () => {
  // Rows 1 to 35 are open. A flat grid laid on them alone would lie whole rows off at the other end.
  for (const [bend, open] of [[0.05, [1, 10]], [0.05, [0, 4]], [0.07, [3, 8]]]) {
    const H = view({ ...size, boardId: 'full', pitch: 20, tilt: -0.2 }), covered = (u, v) => Math.round(u) > 34 && v > -0.6 && v < 11.6 && !open.includes(Math.round(v)), frame = drawBoard({ ...size, boardId: 'full', H, bend, covered })
    const own = Array.from({ length: 30 }, (_, u) => [0, 4, 7, 11].map(v => [u, v])).flat(), near = settle(frame, fitHomography(own, own.map(([u, v]) => lensed(H, u, v, bend))), 30), first = foundBy({ H: near.H, columns: 30, boardId: 'half', rails: null, ...size, warp: near.place.data }, true)
    const long = resized(first, frame, true); assert.equal(long.boardId, 'full'); const [d, u, v] = worst(long, (u, v) => lensed(H, u, v, bend), size); assert.ok(d < 0.3, `bend ${bend}, lines ${open} open: ${d} holes off at ${u},${v}`)
  }
})

test('one line of holes left open beside a module is enough to count the rows behind it', () => {
  // Rows 19 to 36 are known, the board goes on to row 1. The rows between lie under a module with dots all over it, and the
  // first grid leads more than a row astray: with the wrong count it fits the open rows behind the module as well.
  const wide = { width: 1400, height: 800 }, lines = [0, 1, 2, 3, 4, 7, 8, 9, 10, 11], middle = 26.5
  for (const [astray, first, open, seed, bend] of [[-0.0022, 3, [10, 11], 1, 0.03], [0.0022, 6, [10, 11], 1, 0.03], [0.0022, 6, [0, 11], 1, 0.03], [0.0022, 6, [11], 2, 0.03], [-0.0022, 3, [11], 0, 0.03]]) {
    const some = (i, j) => ((Math.imul(i * 73856093 ^ j * 19349663 ^ seed * 83492791, 2654435761) >>> 0) % 1000) / 1000
    const dot = (u, v) => { for (let i = Math.floor(u) - 1; i <= u + 1; i++) for (let j = Math.floor(v) - 1; j <= v + 1; j++) if (seed && some(i, j) < 0.5 && Math.hypot(u - i - some(i + 99, j), v - j - some(i, j + 99)) < 0.22) return true; return false }
    const H = view({ ...wide, boardId: 'full', pitch: 32, tilt: 0.1, dx: 430 }), covered = (u, v) => Math.round(u) >= first && Math.round(u) < 18 && v > -0.6 && v < 11.6 && !open.includes(Math.round(v)) && (dot(u, v) ? [42, 38, 24] : [214, 208, 190]), frame = drawBoard({ ...wide, boardId: 'full', H, bend, covered }), real = (u, v) => bent(...at(H, u, v), bend, wide.width, wide.height)
    const known = Array.from({ length: 18 }, (_, k) => 18 + k).filter(u => lines.every(v => { const [x, y] = real(u, v); return x > 8 && y > 8 && x < wide.width - 8 && y < wide.height - 8 })), own = known.map(u => lines.map(v => [u, v, ...real(u, v)])).flat()
    const some4 = [0, 4, 7, 11], held = known.map(u => some4.map(v => [u, v])).flat(), ends = some4.map(v => [0, v]), guess = fitHomography([...held, ...ends], [...held.map(([u, v]) => real(u, v)), ...some4.map(v => real(astray * (middle * middle - 36), v))])
    const { H: G, place } = prolonged(frame, { H: guess, bend: (u, v) => [u, v] }, own, 63); let most = [0]
    for (let u = 0; u < first; u++) for (const v of lines) { const d = off(at(G, ...(place ? place(u, v) : [u, v])), real(u, v)) / 32; if (d > most[0]) most = [d, u, v] }
    assert.ok(most[0] < 0.3, `astray ${astray}, lines ${open} open, dots ${seed}: ${most[0].toFixed(2)} holes off at ${most.slice(1)}`)
  }
})

test('where a part leaves only every other hole of two lines open, the rows are counted along them all the same', () => {
  const lines = [0, 1, 2, 3, 4, 7, 8, 9, 10, 11]
  for (const [bend, tilt, open] of [[0.03, 0.2, [0, 11]], [0.03, -0.2, [10, 11]], [0.05, 0.2, [3, 8]]]) {
    const H = view({ ...size, boardId: 'full', pitch: 20, tilt }), covered = (u, v) => Math.round(u) >= 30 && v > -0.6 && v < 11.6 && (!open.includes(Math.round(v)) || Math.round(u) % 2 === 1), frame = drawBoard({ ...size, boardId: 'full', H, bend, covered }), real = (u, v) => lensed(H, u, v, bend)
    const four = Array.from({ length: 30 }, (_, u) => [0, 4, 7, 11].map(v => [u, v])).flat(), guess = fitHomography(four, four.map(([u, v]) => real(u, v))), own = Array.from({ length: 30 }, (_, u) => lines.map(v => [u, v, ...real(u, v)])).flat()
    const { H: G, place } = prolonged(frame, { H: guess, bend: (u, v) => [u, v] }, own, 63); let most = [0]; for (let u = 0; u < 63; u++) for (const v of lines) { const d = off(at(G, ...place(u, v)), real(u, v)) / 20; if (d > most[0]) most = [d, u, v] }
    assert.ok(most[0] < 0.3, `bend ${bend}, lines ${open} open: ${most[0].toFixed(2)} holes off at ${most.slice(1)}`)
  }
})

test('where the lines go on behind some rows that lie wholly under a part, the rows are still counted right', () => {
  // Rows 1 to n are known, then only some lines are open up to row a, then nothing for a few rows, then the whole board.
  const lines = [0, 1, 2, 3, 4, 7, 8, 9, 10, 11]
  for (const [bend, tilt, n, a, rows, open] of [[0.02, 0.2, 36, 50, 3, [0, 11]], [0.03, -0.2, 36, 50, 3, [10, 11]], [0.05, -0.2, 36, 50, 3, [3]], [0.05, 0.2, 36, 50, 3, [10, 11]], [0.05, 0.2, 30, 40, 3, [0, 11]]]) {
    const H = view({ ...size, boardId: 'full', pitch: 20, tilt }), covered = (u, v) => { const r = Math.round(u); return v > -0.6 && v < 11.6 && (r >= a ? r < a + rows : r >= n && !open.includes(Math.round(v))) }, frame = drawBoard({ ...size, boardId: 'full', H, bend, covered }), real = (u, v) => lensed(H, u, v, bend)
    const four = Array.from({ length: n }, (_, u) => [0, 4, 7, 11].map(v => [u, v])).flat(), guess = fitHomography(four, four.map(([u, v]) => real(u, v))), own = Array.from({ length: n }, (_, u) => lines.map(v => [u, v, ...real(u, v)])).flat()
    const { H: G, place } = prolonged(frame, { H: guess, bend: (u, v) => [u, v] }, own, 63); let most = [0]; for (let u = 0; u < 63; u++) for (const v of lines) { const d = off(at(G, ...place(u, v)), real(u, v)) / 20; if (d > most[0]) most = [d, u, v] }
    assert.ok(most[0] < 0.3, `bend ${bend}, lines ${open} open to row ${a}, ${rows} rows covered: ${most[0].toFixed(2)} holes off at ${most.slice(1)}`)
  }
})

test('dots on a part over the last rows do not lead the grid away', () => {
  // A plate with dark dots all over it, as big as holes but in no order, lies on rows 17 to 30.
  const H = view({ ...size, pitch: 24, tilt: 0.1 }), lines = [0, 1, 2, 3, 4, 7, 8, 9, 10, 11], own = Array.from({ length: 16 }, (_, u) => lines.map(v => [u, v, ...at(H, u, v)])).flat()
  for (const [seed, share] of [[1, 0.4], [2, 0.4], [5, 0.4], [6, 0.4], [13, 0.4], [23, 0.4], [14, 0.55]]) {
    const some = (i, j) => ((Math.imul(i * 73856093 ^ j * 19349663 ^ seed * 83492791, 2654435761) >>> 0) % 1000) / 1000
    const dot = (u, v) => { for (let i = Math.floor(u) - 1; i <= u + 1; i++) for (let j = Math.floor(v) - 1; j <= v + 1; j++) if (some(i, j) < share && Math.hypot(u - i - some(i + 99, j), v - j - some(i, j + 99)) < 0.24) return true; return false }
    const frame = drawBoard({ ...size, H, covered: (u, v) => u > 15.5 && u < 29.6 && v > -0.6 && v < 11.6 && (dot(u, v) ? [45, 45, 48] : [214, 208, 190]) }), long = prolonged(frame, { H, bend: (u, v) => [u, v] }, own, 30)
    const [d, u, v] = worst(foundBy({ H: long.H, columns: 30, boardId: 'half', rails: null, ...size, warp: long.place?.data ?? null }, true), (u, v) => at(H, u, v), size); assert.ok(d < 0.3, `dots ${seed}: ${d} holes off at ${u},${v}`)
  }
})

test('rows of which the photo shows only a hole or two keep their places when they get other numbers', () => {
  // Rows f to j lie outside the photo, and a little askew: towards row 1 less and less of the other half is in view.
  const big = { width: 1400, height: 800 }, bend = 0.03, H = view({ ...big, boardId: 'full', pitch: 21, angle: 0.12 }), { data } = drawBoard({ ...big, boardId: 'full', H, bend }), from = 400, frame = { width: 1400, height: 400, data: data.slice(from * 1400 * 4) }
  const place = (u, v) => { const [x, y] = bent(...at(H, u, v), bend, big.width, big.height); return [x, y - from] }, up = H.map((h, k) => (k > 2 && k < 6 ? h - from * H[k + 3] : h)), { H: M, place: lens } = settle(frame, up, 63), found = foundBy({ H: M, columns: 63, boardId: 'full', rails: null, width: 1400, height: 400, warp: lens.data }, true); assert.ok(worst(found, place, frame)[0] < 0.1)
  const right = asPrinted(renamed(found, { turned: false, by: -1 }), { turned: false, by: 1, wide: false }, frame); assert.ok(right); const [d, u, v] = worst(right, place, frame); assert.ok(d < 0.1, `${d} holes off at ${u},${v}`)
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

const tall = ({ row }) => (row === 1 || row % 5 === 0) && { text: String(row), read: [0, -1], down: [1, 0] }
const beside = (found, id, [x, y]) => { const [p, q] = found.lens.hole(id); return Math.hypot(p - x, q - y) / found.lens.pitch(...found.lens.place(id)) }

test('numbers above 30 prove a long board: the grid stays on its holes and gets longer', () => {
  // A close-up of rows 38 to 63 that passed for a board of 30 rows: its row 1 is printed 34.
  const H = view({ ...size, boardId: 'full', pitch: 40, dx: -940 }), frame = drawBoard({ ...size, boardId: 'full', H, numbers: tall }), { found, named } = numbered(grid(slideColumns(H, 33), 'half'), frame)
  assert.equal(named, true); assert.equal(found.boardId, 'full'); for (const [id, u, v] of [['a45', 44, 11], ['j62', 61, 0], ['e50', 49, 7]]) { const [x, y] = at(H, u, v); assert.ok(x > 0 && x < size.width); assert.ok(beside(found, id, [x, y]) < 0.3, `${id}: ${beside(found, id, [x, y]).toFixed(2)} holes off`) }
})

test('printed numbers settle which row is which where no end of the board is in view', () => {
  // Rows 9 to 55 of a long board fill the photo. Two looks agree on every hole, but without numbers the board could begin elsewhere as well.
  const sizes = [1400, 1120], photo = numbers => s => { const k = s / 1400, now = { boardId: 'full', width: s, height: Math.round(620 * k) }; return drawBoard({ ...now, H: view({ ...now, pitch: 30 * k }), numbers }) }
  for (const [numbers, sure] of [[null, false], [tall, true]]) {
    const take = photo(numbers), first = findInPhoto(take, { sizes }); assert.ok(first); assert.equal(first.sure, false)
    const { found, named } = numbered(first, take(1400)); assert.equal(named, sure); assert.equal(found.sure, sure); if (!sure) continue
    const H = view({ ...size, boardId: 'full', pitch: 30 }); for (const [id, u, v] of [['a12', 11, 11], ['j50', 49, 0]]) assert.ok(beside(found, id, at(H, u, v)) < 0.3, id)
  }
})

test('whatever the numbers say, no hole in the photo loses its ring: the board turns out longer, or the numbers are not believed', () => {
  // Rows 9 to 55 of a long board are in view. Grids of every length lie on them, some rows further on or turned.
  const H = view({ ...size, boardId: 'full', pitch: 30 }), frame = drawBoard({ ...size, boardId: 'full', H }), ids = (letters, n) => [...letters].flatMap(l => Array.from({ length: n }, (_, c) => `${l}${c + 1}`))
  for (const [boardId, from, fits] of [['mini', 12, 8], ['half', 20, 7], ['full', 0, 1]]) {
    const part = grid(slideColumns(H, from), boardId), shown = ids('aej', part.columns).map(id => part.lens.hole(id)).filter(([x, y]) => x > 0 && y > 0 && x < size.width && y < size.height); let kept = 0
    for (const turned of [false, true]) for (const by of [-40, -7, -1, 0, 5, 13, 21, 33, 46]) {
      const right = asPrinted(part, { turned, by, wide: false }, frame); if (!right) continue; kept++
      const rings = ids('abcdefghij', right.columns).map(id => right.lens.hole(id)); for (const p of shown) assert.ok(rings.some(q => off(p, q) < 0.3 * 30), `${boardId}, turned ${turned}, ${by} rows on: no ring at ${p.map(Math.round)}`)
    }
    assert.ok(kept >= fits, `${boardId}: only ${kept} ways to count were taken`)
  }
})

// Dark letters one row before the first, as many boards have them: they look like half a row of holes.
const letters = (frame, H) => { for (const v of [1, 3, 7, 9, 11]) { const [x, y] = at(H, -1, v).map(Math.round); for (let b = -6; b <= 6; b++) for (let a = -6; a <= 6; a++) if (Math.hypot(a, b) < 6) frame.data.set([40, 40, 42], ((y + b) * frame.width + x + a) * 4) } return frame }

test('two rows that can hardly be seen keep their rings as well; one that only looks like holes may lose them', () => {
  // Parts hide four of ten holes in the rows at both ends of a board that lies in the photo with both ends.
  const H = view({ ...size, pitch: 24 }), frame = letters(drawBoard({ ...size, H, covered: (u, v) => (u < 3.5 || u > 25.5) && u > -0.6 && v > -1 && v < 3.5 }), H), right = grid(H, 'half')
  for (const by of [-9, -4, -2]) assert.equal(asPrinted(right, { turned: false, by, wide: false }, frame), null, `${by} rows on`)
  const moved = asPrinted(grid(slideColumns(H, -1), 'half'), { turned: false, by: -1, wide: false }, frame); assert.ok(moved); assert.ok(beside(moved, 'a1', at(H, 0, 11)) < 0.1)
})

test('numbers that would put many rows on bare ground are not believed', () => {
  const H = view({ ...size, pitch: 24 }), frame = drawBoard({ ...size, H }); for (const by of [4, 13, 33]) assert.equal(asPrinted(grid(H, 'half'), { turned: false, by, wide: false }, frame), null, `${by} rows on`)
})

test('rows under a hand or a chip are not bare ground: numbers that ask for them are believed, and the right grid stays sure', () => {
  const H = view({ ...size, pitch: 24 }), over = (share, one, other) => (u, v) => u > -0.6 && u < 5.6 && v > -0.6 && v < 11.6 && (((share(u, v) % 1) + 1) % 1 < 0.6 ? one : other)
  for (const [name, covered] of [['hand', over((u, v) => (u + v) * 0.385, [205, 170, 150], [120, 90, 75])], ['chip', over((u, v) => u * 0.8 + v * 0.4, [45, 45, 48], [120, 120, 124])]]) {
    const frame = drawBoard({ ...size, H, covered }), late = grid(slideColumns(H, 6), 'half'); assert.ok(asPrinted(late, { turned: false, by: 6, wide: false }, frame), name); assert.equal(numbered(grid(H, 'half'), frame).found.sure, true, name)
  }
})

test('a board is only sure when its rows end where the holes end', () => {
  const H = view({ ...size, pitch: 24 }), sure = (frame, found) => numbered(found, frame).found.sure, all = drawBoard({ ...size, H })
  assert.equal(sure(all, grid(H, 'half')), true); assert.equal(sure(letters(drawBoard({ ...size, H }), H), grid(H, 'half')), true)
  // A plain part in the middle looks like bare plastic. Seven such rows at one end do as well: there the board may be
  // shorter. Not so under a part with a pattern of its own.
  assert.equal(sure(drawBoard({ ...size, H, covered: (u, v) => u > 11.5 && u < 18.5 && v > -0.6 && v < 11.6 }), grid(H, 'half')), true)
  const end = (u, v) => u > 22.5 && u < 29.6 && v > -0.6 && v < 11.6; assert.equal(sure(drawBoard({ ...size, H, covered: end }), grid(H, 'half')), false)
  assert.equal(sure(drawBoard({ ...size, H, covered: (u, v) => end(u, v) && Math.floor(u * 3) % 2 === 0 && Math.floor(v * 2.6) % 2 === 0 }), grid(H, 'half')), true)
  // One row of real holes without a ring: some boards have a row more than any that is known here.
  const L = view({ ...size, boardId: 'full', pitch: 20 }); assert.equal(sure(drawBoard({ ...size, boardId: 'full', H: L }), grid(slideColumns(L, 1), 'full')), false)
})

test('a grid that lies between the rows for a stretch is never sure', () => {
  // One half of the strip is outside the photo and the board is seen at a slant: with too little to hold on to, the grid slips
  // by half a row towards one end, while it fits everywhere else.
  const H = view({ ...size, boardId: 'full', pitch: 34, dx: 380 }), frame = drawBoard({ ...size, boardId: 'full', H }), sure = H => numbered(grid(H, 'full'), frame).found.sure; assert.equal(sure(H), true)
  // Places u are drawn together towards the first row: off by half a row at row 1, by nothing from row 12 on.
  const slipped = grid(H, 'full'), fits = slipped.lens, slip = u => u + 0.55 * Math.max(0, 1 - u / 9); const lens = { ...fits, at: (u, v, deep) => fits.at(slip(u), v, deep), bend: (u, v) => fits.bend(slip(u), v) }
  assert.equal(between({ ...slipped, lens }, frame), true); assert.equal(between(slipped, frame), false)
  // Parts that lie on some rows do not count as gaps between them.
  const busy = drawBoard({ ...size, boardId: 'full', H, covered: (u, v) => v > -0.6 && v < 11.6 && Math.floor(u / 2) % 3 === 0 && Math.floor(v) % 3 !== 1 ? [40, 90, 170] : false }); assert.equal(between(grid(H, 'full'), busy), false)
})

test('numbers that start on a later row are not believed where only bare plastic or a letter stands before the first one', () => {
  // Some long boards print their 0 or 1 on the second or third row. Here the rows before it are the printed letters.
  const H = view({ ...size, boardId: 'full', pitch: 34, dx: 560 }), frame = letters(drawBoard({ ...size, boardId: 'full', H }), H), early = grid(slideColumns(H, -1), 'full'), right = asPrinted(early, { turned: false, by: -1, wide: false }, frame)
  assert.ok(right, 'the numbers are believed'); assert.equal(right.seen.print, null, 'and the board counts like any other'); assert.ok(beside(right, 'a1', at(H, 0, 11)) < 0.1); assert.ok(beside(right, 'a20', at(H, 19, 11)) < 0.1)
  // With real holes before the first number it is such a board.
  const odd = asPrinted(grid(H, 'full'), { turned: false, by: -2, wide: false }, drawBoard({ ...size, boardId: 'full', H })); assert.equal(odd.seen.print.by, -2); assert.ok(beside(odd, 'a1', at(H, 0, 11)) < 0.1)
})

test('two looks that count their rows differently agree when both find the same numbers at the same holes', () => {
  const H = view({ ...size, boardId: 'full', pitch: 40, dx: -500 }), look = (d, x = 0) => ({ ...grid(slideColumns([H[0], H[1], H[2] + x, ...H.slice(3)], d), 'full'), sure: false }), one = drawBoard({ ...size, boardId: 'full', H, numbers: tall }), sure = (frame, others) => numbered({ ...look(-4), others }, frame).found.sure
  assert.equal(sure(one, [look(7)]), true); assert.equal(sure(one, []), false); assert.equal(sure(one, [look(7, 20)]), false); assert.equal(sure(drawBoard({ ...size, boardId: 'full', H }), [look(7)]), false)
})

test('rows and rails that come into view under new numbers lie on the holes behind a covered stretch, bent lens included', () => {
  // Only rows 1 to 36 were to be seen when the grid was laid, and it was begun 24 rows too early.
  const bend = 0.03, H = view({ ...size, boardId: 'full', pitch: 20, tilt: 0.3 }), frame = drawBoard({ ...size, boardId: 'full', H, bend, covered: (u, v) => u > 36 && u < 47 && v > -1 && v < 12 }), own = Array.from({ length: 36 }, (_, u) => [0, 4, 7, 11].map(v => [u, v])).flat()
  const near = fitHomography(own, own.map(([u, v]) => lensed(H, u, v, bend))), early = foundBy({ ...grid(slideColumns(near, -24), 'full').seen, rails: { top: { near: 2.8, phase: 26, plus: 'near' }, bottom: { near: 2.8, phase: 26, plus: 'far' } } }, true)
  const right = asPrinted(early, { turned: false, by: -24, wide: false }, frame); assert.ok(right)
  for (const [id, u, v] of [['a3', 2, 11], ['j30', 29, 0], ['a55', 54, 11], ['j62', 61, 0], ['T+1', 2, -2.8], ['B+50', 60, 14.8]]) assert.ok(beside(right, id, lensed(H, u, v, bend)) < 0.3, `${id}: ${beside(right, id, lensed(H, u, v, bend)).toFixed(2)} holes off`)
})

test('rails that were measured are not forgotten when a grid moves on and they lie under parts there', () => {
  // The grid was begun six rows too late. On the whole board a module hides nearly all of one rail, which has its red line outside.
  const H = view({ ...size, pitch: 24 }), frame = drawBoard({ ...size, H, near: 3.1, redOutside: { top: true, bottom: true }, covered: (u, v) => v < -1.4 && (u < 6.5 || u > 11) }), rail = { near: 3.1, phase: 0.5, gap: 1, jump: 0, slant: 0, stretch: 0, score: 0.4, plus: 'far', sign: 'seen' }
  const late = foundBy({ ...grid(slideColumns(H, 6), 'half').seen, rails: { top: rail, bottom: rail } }, true), right = asPrinted(late, { turned: false, by: 6, wide: false }, frame); assert.ok(right)
  for (const [id, u, v] of [['T-7', 7.5, -3.1], ['T+25', 28.5, -4.1], ['B+25', 28.5, 15.1], ['a2', 1, 11]]) assert.ok(beside(right, id, at(H, u, v)) < 0.3, `${id} ${JSON.stringify(right.seen.rails)}`)
})

test('a rail that is broken in the middle is broken there under new numbers as well', () => {
  // Rows 20 to 48 of a long board, counted six too low: nothing tells where its middle is but the numbers.
  const broken = { phase: 1.5, jump: 1 }, H = view({ ...size, boardId: 'full', pitch: 50, dx: -95 }), frame = drawBoard({ ...size, boardId: 'full', H, rails: { top: broken, bottom: broken } }), rail = { near: 2.8, gap: 1, slant: 0, stretch: 0, score: 1, plus: 'near', sign: 'seen', ...broken }
  const low = foundBy({ ...grid(slideColumns(H, 6), 'full').seen, rails: { top: rail, bottom: { ...rail, plus: 'far' } } }, true), right = asPrinted(low, { turned: false, by: 6, wide: false }, frame); assert.ok(right)
  for (const [id, u, v] of [['T+18', 21.5, -2.8], ['T-25', 29.5, -3.8], ['T+26', 32.5, -2.8], ['B+33', 40.5, 14.8], ['B-36', 44.5, 13.8]]) assert.ok(beside(right, id, at(H, u, v)) < 0.3, `${id}: ${beside(right, id, at(H, u, v)).toFixed(2)} holes off`)
})

// Upright digits on a board that lies, numbers two behind the rows, and the other side on its head.
const both = ({ row, side }) => { const n = side === 'top' ? row - 2 : 62 - row; return n >= 0 && n % 5 === 0 ? { text: String(n), read: side === 'top' ? [1, 0] : [-1, 0], down: side === 'top' ? [0, 1] : [0, -1] } : false }

const holeAt = (found, [x, y]) => BOARDS[found.boardId] && getBoard(found.boardId).holes.find(({ id, kind }) => kind !== 'rail' && off(found.lens.hole(id), [x, y]) < 6)?.id

test('a board with two ways to hold it goes by the numbers that stand upright in the photo', () => {
  for (const angle of [0, Math.PI]) {
    const H = view({ ...size, boardId: 'full', pitch: 21, angle }), frame = drawBoard({ ...size, boardId: 'full', H, numbers: both }), found = findInPhoto(() => frame, { sizes: [1400] }), names = readPrint(model, frame, found.lens, found.boardId); assert.ok(names?.twoWay)
    const right = asPrinted(found, names, frame), hole = (u, v) => ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'].flatMap(r => Array.from({ length: 63 }, (_, c) => `${r}${c + 1}`)).find(id => off(right.lens.hole(id), at(H, u, v)) < 5)
    // Held one way the hole at the top left is a; held the other way round it is the one at the other end.
    const [u, v] = angle ? [62 - 11, 11] : [11, 0]; assert.deepEqual(printed(right, hole(u, v)), { row: 'a', number: 10 })
    const shown = right.lens.at(rowAt(right, right.print.side, 10), right.print.side === 'top' ? 0 : 11); assert.ok(off(shown, at(H, u, v)) < 5)
    // That number goes for the whole row, also on the side where the other set is printed. Turned round, that one stands upright.
    for (const row of [7, 12, 27, 42, 57]) for (const v of [0, 11]) assert.equal(printed(right, hole(row - 1, v)).number, +both({ row, side: angle ? 'bottom' : 'top' }).text, `row ${row}, line ${v}`)
  }
})

test('a grid that lies on thirty rows in the middle of a board with two sets of numbers gets the other rows as well', () => {
  for (const from of [12, 13]) {
    const H = view({ ...size, boardId: 'full', pitch: 21 }), frame = drawBoard({ ...size, boardId: 'full', H, numbers: both }), middle = grid(slideColumns(H, from), 'half'), names = readPrint(model, frame, middle.lens, 'half'); assert.ok(names?.twoWay)
    const right = asPrinted(middle, names, frame); assert.equal(right?.boardId, 'full'); assert.ok(worst(right, (u, v) => at(H, u, v), size)[0] < 0.1)
    for (const row of [2, 12, 42, 62]) for (const [side, v] of [['top', 0], ['bottom', 11]]) assert.equal(printed(right, holeAt(right, at(H, row - 1, v))).number, row - 2, `${side}, row ${row}`)
  }
})

test('on a lying board with two sets of numbers the upright one counts, whichever end the photo shows', () => {
  // The letters at the other end and the numbers along the other edge stand on their heads there.
  for (const [dx, row] of [[-500, 52], [500, 12], [0, 32]]) for (const angle of [0, Math.PI]) {
    const H = view({ ...size, boardId: 'full', pitch: 21, dx: angle ? -dx : dx, angle }), frame = drawBoard({ ...size, boardId: 'full', H, numbers: both }), found = findInPhoto(() => frame, { sizes: [1400] }), names = readPrint(model, frame, found.lens, found.boardId); assert.ok(names?.twoWay, `${dx}`)
    const right = asPrinted(found, names, frame), number = angle ? 62 - row : row - 2; assert.deepEqual([0, 11].map(v => printed(right, holeAt(right, at(H, row - 1, angle ? 11 - v : v)))), [{ row: 'a', number }, { row: 'j', number }], `${dx} ${angle}`)
  }
})

test('on a standing board with two sets of numbers the letters at the end that the photo shows count', () => {
  // The a stands on the side whose numbers begin at that end, and those numbers go with it.
  const tall = { width: 760, height: 1100 }; for (const angle of [Math.PI / 2, -Math.PI / 2]) for (const end of [0, 1]) {
    const H = view({ ...tall, boardId: 'full', pitch: 23, dy: (end ? -1 : 1) * Math.sign(angle) * 330, angle }), frame = drawBoard({ ...tall, boardId: 'full', H, numbers: both }), shows = u => { const [, y] = at(H, u, 5.5); return y > 0 && y < tall.height }; assert.deepEqual([shows(0), shows(62)], [!end, Boolean(end)])
    const found = findInPhoto(() => frame, { sizes: [1100] }), names = readPrint(model, frame, found.lens, found.boardId); assert.ok(names?.twoWay, `${angle} ${end}`); const right = asPrinted(found, names, frame), row = end ? 52 : 12, number = end ? 62 - row : row - 2
    assert.deepEqual([0, 11].map(v => printed(right, holeAt(right, at(H, row - 1, end ? 11 - v : v)))), [{ row: 'a', number }, { row: 'j', number }], `${angle.toFixed(2)}, end ${end}`)
  }
})

test('on a standing board with two ways to hold it a comes first from the left, as the letters do at the near end', () => {
  for (const angle of [Math.PI / 2, -Math.PI / 2, Math.PI / 2 - 0.15, -Math.PI / 2 - 0.15, Math.PI / 2 + 0.15]) {
    const tall = { width: 760, height: 1400 }, H = view({ ...tall, boardId: 'full', pitch: 20, angle }), frame = drawBoard({ ...tall, boardId: 'full', H, numbers: both }), found = findInPhoto(() => frame, { sizes: [1400] }), names = readPrint(model, frame, found.lens, found.boardId); assert.ok(names?.twoWay, `turned by ${angle.toFixed(2)}`)
    const right = asPrinted(found, names, frame), hole = (u, v) => getBoard('full').holes.filter(h => h.kind !== 'rail').find(h => off(right.lens.hole(h.id), at(H, u, v)) < 5).id, ends = [[0, 0], [0, 11], [62, 0], [62, 11]].sort((p, q) => at(H, ...q)[1] - at(H, ...p)[1]).slice(0, 2).sort((p, q) => at(H, ...p)[0] - at(H, ...q)[0])
    assert.deepEqual(ends.map(p => printed(right, hole(...p)).row), ['a', 'j'], `turned by ${angle.toFixed(2)}`)
    // The numbers are those beside the a.
    const [u, v] = ends[0], side = v ? 'bottom' : 'top'; assert.equal(Boolean(u), Boolean(v)); for (const row of [12, 42]) for (const line of [0, 11]) assert.equal(printed(right, hole(row - 1, line)).number, +both({ row, side }).text, `turned by ${angle.toFixed(2)}, row ${row}, line ${line}`)
  }
})

test('print that runs along a lying board puts a at the top; print on a standing board leaves the letters alone', () => {
  const H = view({ ...size, boardId: 'full', pitch: 21 }), draw = numbers => drawBoard({ ...size, boardId: 'full', H, numbers }), fives = row => row === 1 || row % 5 === 0
  for (const [read, down, row] of [[[1, 0], [0, 1], 'a'], [[0, -1], [1, 0], 'j']]) {
    const frame = draw(({ row: r }) => fives(r) && { text: String(r), read, down }), found = findInPhoto(() => frame, { sizes: [1400] }), names = readPrint(model, frame, found.lens, found.boardId); assert.ok(names); const right = asPrinted(found, names, frame)
    const id = ['a25', 'j25'].find(h => off(right.lens.hole(h), at(H, 24, 0)) < 5); assert.deepEqual(printed(right, id), { row, number: 25 })
  }
})

// A photo of the rows c1 to c2 of a board, and of its strips from v1 to v2, seen straight from above.
const part = (boardId, c1, c2, v1 = -2, v2 = 13) => { const p = 40; return [grid([p, 0, p * (1.7 - c1), 0, p, -p * v1, 0, 0, 1], boardId), { width: p * (c2 - c1 + 1.4), height: p * (v2 - v1) }] }

test('one hole to compare with the print: a round number on the edge of the board, in view and near the middle', () => {
  const half = findInPhoto(() => drawBoard({ ...size, H: view({ ...size, pitch: 24 }) }), { sizes: [1400] }), one = holeToAsk(half, size); assert.match(one, /^[aj](10|20)$/)
  // Only rows 1 to 14 are in view: then it can only be row 10.
  assert.match(holeToAsk(...part('half', 1, 14)), /^[aj]10$/)
  const mini = foundBy({ H: view({ ...size, boardId: 'mini', pitch: 30 }), columns: 17, boardId: 'mini', rails: null, ...size, warp: null }, true); assert.match(holeToAsk(mini, size), /^[aj](5|10|15)$/)
})

test('a question about a hole is always about one that the photo shows', () => {
  for (const [shown, right] of [[['full', 1, 63], /^[aj]30$/], [['half', 11, 19], /^[aj]15$/], [['full', 36, 39], /^[aj]3[6-9]$/], [['mini', 6, 9], /^[aj][6-9]$/], [['half', 8, 22, 5, 13], /^a(10|20)$/], [['half', 8, 22, 2, 9], /^[defgh](10|20)$/]]) {
    const [found, { width, height }] = part(...shown), id = holeToAsk(found, { width, height }), [x, y] = found.lens.hole(id); assert.match(id, right); assert.ok(x > 0 && y > 0 && x < width && y < height, `${shown}: ${id}`)
  }
})

test('only numbers that can be in the photo are asked for, whichever end the rows count from', () => {
  const ask = (...shown) => rowsToTap(...part(...shown))
  // The whole board: round tens, then rows between them in case a part hides one of those.
  assert.deepEqual(ask('half', 1, 30), [[10, 20], [20, 30], [5, 15], [15, 25]]); assert.deepEqual(ask('mini', 1, 17), [[5, 15]])
  // One end of a long board. As they stand the numbers did not fit, so first what they are when the rows count from the other end.
  assert.deepEqual(ask('full', 1, 25).slice(0, 3), [[40, 50], [50, 60], [10, 20]])
  // Few rows: five apart. One round number in view or none: nothing to ask for, the person has to say which numbers there are.
  assert.deepEqual(ask('mini', 1, 11), [[10, 15], [5, 10]]); assert.deepEqual(ask('half', 12, 18), []); assert.deepEqual(ask('mini', 6, 9), [])
})

test('a small board is numbered by its rows 5 and 15, for it has no row 20; a close-up may show neither 10 nor 20', () => {
  assert.deepEqual(rowsToTap('mini')[0], [5, 15]); assert.deepEqual(rowsToTap('half')[0], [10, 20]); assert.deepEqual(rowsToTap('full'), rowsToTap('half'))
  // What passes for a small board can be a piece of a long one, and every stretch of twenty rows shows two tens.
  assert.ok(rowsToTap('mini').some(([, m]) => m > 17)); for (let c = 1; c < 44; c++) assert.ok(rowsToTap('full').some(([n, m]) => n >= c && m < c + 20), `rows ${c} to ${c + 19}`)
  const mini = foundBy({ H: view({ ...size, boardId: 'mini', pitch: 30 }), columns: 17, boardId: 'mini', rails: null, ...size, warp: null }, true), right = renumber(mini, 'j13', 'j3', [5, 15])
  assert.ok(right); assert.ok(off(right.lens.hole('a5'), mini.lens.hole('j13')) < 0.6); assert.ok(off(right.lens.hole('a15'), mini.lens.hole('j3')) < 0.6); assert.equal(renumber(mini, 'a5', 'a13', [5, 15]), null)
})

test('a second hole to name lies in the same line, ten rows on where the photo reaches that far', () => {
  const both = (...shown) => { const [found, picture] = part(...shown), one = holeToAsk(found, picture), two = otherToAsk(found, picture, one), [x, y] = found.lens.hole(two); assert.ok(x > 0 && y > 0 && x < picture.width && y < picture.height, `${shown}: ${two}`); return [one, two] }
  for (const [shown, far] of [[['full', 1, 63], 10], [['half', 1, 30], 10], [['mini', 1, 17], 5], [['half', 12, 18], 3], [['full', 36, 39], 2], [['half', 8, 22, 2, 9], 10]]) { const [one, two] = both(...shown); assert.equal(one[0], two[0]); assert.equal(Math.abs(one.slice(1) - two.slice(1)), far, `${shown}: ${one} and ${two}`) }
})

test('nobody is asked about a hole with something on it when others lie open', () => {
  const H = view({ ...size, pitch: 24 }), frame = drawBoard({ ...size, H }), found = grid(H, 'half'), one = holeToAsk(found, size, frame), two = otherToAsk(found, size, one, frame), cover = id => { const [x, y] = found.lens.hole(id).map(Math.round); for (let b = -40; b <= 40; b++) for (let a = -40; a <= 40; a++) { const q = ((y + b) * size.width + x + a) * 4; frame.data.set([40, 42, 46 + ((a * a + b * b) % 7)], q) } }
  assert.equal(one, holeToAsk(found, size)); assert.equal(two, otherToAsk(found, size, one)); const far = (a, b) => off(found.lens.hole(a), found.lens.hole(b))
  cover(two); const next = otherToAsk(found, size, one, frame); assert.ok(far(next, two) > 48, `${next} lies under the part on ${two}`); assert.equal(next[0], one[0])
  cover(one); const other = holeToAsk(found, size, frame); assert.match(other, /^[a-j](10|20)$/); assert.ok(far(other, one) > 48, `${other} lies under the part on ${one}`)
})

test('two names read off the board settle a close-up whose rows were counted from anywhere', () => {
  // Rows 32 to 42 of a long board, only the lines next to the groove: no number that is asked for is in the photo.
  const H = view({ ...size, boardId: 'full', pitch: 130, dx: -650 }), frame = drawBoard({ ...size, boardId: 'full', H }), rows = Array.from({ length: 63 }, (_, u) => u).filter(u => { const [x] = at(H, u, 5); return x > 0 && x < size.width }), [first] = rows
  for (const turned of [false, true]) {
    const found = foundBy({ ...grid(turned ? turnAround(slideColumns(H, first - 4), 17) : slideColumns(H, first - 4), 'mini').seen }, true), one = holeToAsk(found, size), two = otherToAsk(found, size, one), name = id => { const [x, y] = found.lens.hole(id), best = getBoard('full').holes.filter(h => h.kind === 'strip').map(h => ({ id: h.id, d: off(at(H, h.u, h.v), [x, y]) })).sort((a, b) => a.d - b.d)[0]; assert.ok(best.d < 10); return best.id }
    const right = byTwoTaps(found, frame, one, two, [one, two].map(id => +name(id).slice(1)), name(one)[0]); assert.ok(right, `${one} and ${two}`); for (const u of rows) assert.ok(beside(right, `f${u + 1}`, at(H, u, 4)) < 0.3, `f${u + 1}`)
  }
})

test('two taps that leave real holes without a number are refused; two that fit make a longer board if they have to', () => {
  const H = view({ ...size, boardId: 'full', pitch: 20 }), frame = drawBoard({ ...size, boardId: 'full', H }), found = findInPhoto(() => frame, { sizes: [1400] }); assert.equal(found.boardId, 'full')
  assert.equal(byTwoTaps(found, frame, 'j21', 'j11'), null); assert.equal(byTwoTaps(found, frame, 'a30', 'a40'), null); assert.equal(byTwoTaps(found, frame, 'a10', 'a18'), null)
  const turned = byTwoTaps(found, frame, 'j54', 'j44'); assert.ok(turned); assert.ok(off(turned.lens.hole('a10'), found.lens.hole('j54')) < 0.6)
  // A close-up of rows 15 to 43 that passed for a short board: its row 6 is printed 20, its row 16 is printed 30.
  const near = view({ ...size, boardId: 'full', pitch: 44, tilt: 0.1, dx: 100 }), close = drawBoard({ ...size, boardId: 'full', H: near }), part = renamed(firstThirty(close, near, 0), { turned: false, by: -14 }), whole = byTwoTaps(part, close, 'a6', 'a16', [20, 30])
  assert.equal(whole?.boardId, 'full'); assert.ok(off(whole.lens.hole('a40'), at(near, 39, 11)) < 6)
})

test('two holes with any two numbers settle how the rows count, also when what was found is a piece of a longer board', () => {
  // The last 17 rows of a long board passed for a small one, counted from the wrong end.
  const H = view({ ...size, boardId: 'full', pitch: 60, dx: -1390 }), frame = drawBoard({ ...size, boardId: 'full', H }), turn = [-1, 0, 62, 0, -1, 11, 0, 0, 1], mul = (a, b) => [0, 1, 2].flatMap(r => [0, 1, 2].map(c => a[3 * r] * b[c] + a[3 * r + 1] * b[3 + c] + a[3 * r + 2] * b[6 + c]))
  const small = grid(mul(H, turn), 'mini'); assert.ok(off(small.lens.hole('j1'), at(H, 62, 11)) < 1)
  for (const [one, two, numbers] of [['j4', 'j14', [60, 50]], ['j14', 'j4', [50, 60]], ['j9', 'j4', [55, 60]], ['j4', 'j7', [60, 57]]]) {
    const right = byTwoTaps(small, frame, one, two, numbers); assert.ok(right, `${numbers}`); assert.equal(right.boardId, 'full'); assert.equal(right.sure, true)
    for (const [id, u, v] of [['a60', 59, 11], ['a50', 49, 11], ['j63', 62, 0], ['j47', 46, 0]]) assert.ok(beside(right, id, at(H, u, v)) < 0.3, `${numbers} ${id}: ${beside(right, id, at(H, u, v)).toFixed(2)} holes off`)
  }
  for (const [one, two, numbers] of [['j4', 'j14', [60, 55]], ['j4', 'j4', [60, 60]], ['j4', 'j14', [1, 11]], ['j4', 'j14', [20, 10]]]) assert.equal(byTwoTaps(small, frame, one, two, numbers), null, `${numbers}`)
  // Where the photo does not show row a, two holes in another row say the same.
  for (const [one, two, row] of [['a4', 'a14', 'j'], ['e4', 'e14', 'f']]) { const right = byTwoTaps(small, frame, one, two, [60, 50], row); assert.equal(right?.print, null); assert.ok(beside(right, 'a60', at(H, 59, 11)) < 0.3) }
  assert.deepEqual(printed(byTwoTaps(small, frame, 'a4', 'a14', [60, 50]), 'j60'), { row: 'a', number: 60 })
})

// A grid of 63 rows that begins at row `from` of a board with 64, its rails measured as the finder does it.
const ofMore = (H, frame, from) => { const g = grid(slideColumns(H, from), 'full'); return foundBy({ ...g.seen, rails: railsBeside(frame, { ...g.seen, ...spotsNear(frame, 10) }) }, true) }

test('a long board with a 64th row gets that row as well, at the end to which its rails point', () => {
  // A part lies on the last row, so that only the rails can tell. Bent lens, and a grid that begins with row 1 or with row 2.
  const H = view({ ...size, boardId: 'full64', pitch: 20 }), frame = drawBoard({ ...size, boardId: 'full64', H, covered: u => u > 62.5 })
  for (const [from, known] of [[0, true], [1, false]]) {
    const more = resized(ofMore(H, frame, from), frame, known); assert.equal(more.columns, 64, `from row ${from + 1}`)
    for (const [id, u, v] of [['a1', 0, 11], ['j2', 1, 0], ['f33', 32, 4], ['a64', 63, 11], ['T+1', 2.5, -2.8], ['B-50', 60.5, 13.8]]) assert.ok(beside(more, id, at(H, u, v)) < 0.2, `from row ${from + 1}, ${id}: ${beside(more, id, at(H, u, v)).toFixed(2)} holes off`)
  }
})

// A grid that lies right on this photo, its rails measured as the finder does it.
const laid = (H, frame, boardId) => { const g = foundBy({ H, columns: BOARDS[boardId].columns, boardId, rails: null, width: frame.width, height: frame.height, warp: null }, true); return foundBy({ ...g.seen, rails: railsBeside(frame, { ...g.seen, ...spotsNear(frame, 10) }) }, true) }

test('rails that step one hole aside in the middle do not make a 64th row in a close-up of one half', () => {
  const close = { width: 900, height: 620 }, step = { phase: 1.5, jump: 1 }
  for (const dx of [465, -465]) { const H = view({ ...close, boardId: 'full', pitch: 27, dx }), frame = drawBoard({ ...close, boardId: 'full', H, rails: { top: step, bottom: step } }), found = laid(H, frame, 'full'); assert.ok(found.seen.rails.top.score && found.seen.rails.bottom.score); assert.equal(resized(found, frame, true).columns, 63, `${dx}`) }
})

test('a 64th row is found with one rail in the photo as well, when there are holes in it', () => {
  const H = view({ ...size, boardId: 'full64', pitch: 20, dy: -140 }), frame = drawBoard({ ...size, boardId: 'full64', H }), found = ofMore(H, frame, 0); assert.equal(found.seen.rails.top.score, 0); assert.ok(found.seen.rails.bottom.score); assert.equal(resized(found, frame, true).columns, 64)
  // With a part on that row nobody knows, and a hole too many is worse than one too few.
  const under = drawBoard({ ...size, boardId: 'full64', H, covered: u => u > 62.5 }); assert.equal(resized(ofMore(H, under, 0), under, true).columns, 63)
})

test('numbers that were read before the 64th row was found keep their names', () => {
  // Such a board may count from 0: then the row that was missing is called 0.
  const H = view({ ...size, boardId: 'full64', pitch: 20 }), frame = drawBoard({ ...size, boardId: 'full64', H }), more = resized(ofMore(H, frame, 1), frame, true); assert.equal(more.columns, 64)
  for (const [u, number] of [[0, 0], [1, 1], [40, 40], [63, 63]]) { const id = ['a', 'j'].flatMap(r => Array.from({ length: 64 }, (_, c) => `${r}${c + 1}`)).find(h => off(more.lens.hole(h), at(H, u, 11)) < 5); assert.deepEqual(printed(more, id), { row: 'a', number }) }
})

test('two taps on a board with 64 rows are believed from both ends, a count that is one row off is not', () => {
  const H = view({ ...size, boardId: 'full64', pitch: 20 }), frame = drawBoard({ ...size, boardId: 'full64', H }), ring = (found, u, v) => ['a', 'j'].flatMap(r => Array.from({ length: found.columns }, (_, c) => `${r}${c + 1}`)).find(h => off(found.lens.hole(h), at(H, u, v)) < 5)
  for (const from of [0, 1]) {
    const found = resized(ofMore(H, frame, from), frame, false), tap = (n, m, d = 0) => byTwoTaps(found, frame, ring(found, n - 1 + d, 11), ring(found, m - 1 + d, 11), [n, m]), back = (n, m, d = 0) => byTwoTaps(found, frame, ring(found, 64 - n + d, 0), ring(found, 64 - m + d, 0), [n, m])
    assert.ok(beside(tap(10, 20), 'a64', at(H, 63, 11)) < 0.2); assert.ok(beside(back(10, 20), 'a64', at(H, 0, 0)) < 0.2); assert.ok(beside(back(50, 60), 'a1', at(H, 63, 0)) < 0.2)
    assert.equal(tap(10, 20, -1), null); assert.equal(back(10, 20, 1), null)
  }
  // The last 20 rows passed for a small board. Its numbers prove the 64th row; on a board of 63 the same numbers are wrong.
  for (const boardId of ['full64', 'full']) {
    const near = view({ ...size, boardId, pitch: 28, dx: -1100 }), close = drawBoard({ ...size, boardId, H: near }), small = grid(slideColumns(near, BOARDS[boardId].columns - 17), 'mini'), right = byTwoTaps(small, close, 'a4', 'a14', [51, 61])
    if (boardId === 'full') assert.equal(right, null); else { assert.equal(right?.columns, 64); assert.ok(beside(right, 'a64', at(near, 63, 11)) < 0.2) }
  }
})

test('two looks that agree by their numbers still do when the 64th row is added afterwards', () => {
  // A part hides that row, so the second look cannot know of it.
  const H = view({ ...size, boardId: 'full64', pitch: 28, dx: -500 }), frame = drawBoard({ ...size, boardId: 'full64', H, numbers: tall, covered: u => u > 62.5 }), other = grid(slideColumns(H, 7), 'full'), { found } = numbered({ ...ofMore(H, frame, -4), sure: false, others: [other] }, frame)
  assert.equal(found.columns, 64); assert.equal(found.sure, true); assert.ok(beside(found, 'a64', at(H, 63, 11)) < 0.2)
})

test('where only one half of the strip can be seen, the rail beside it is not taken for the other half', () => {
  const plate = [90, 95, 110], top = (u, v) => v < 5.5 && v > -7 && plate, plugs = (u, v, n) => Math.abs(v - 12 - n) < 0.5 && u % 5 < 3 && plate
  const over = { 'a flat part over j to f': { covered: top }, 'the same, and things over more than half of the outer row of the rail': { covered: (u, v, n) => plugs(u, v, n) || top(u, v) }, 'a flat part over e to a': { covered: (u, v) => v > 5.5 && v < 18 && plate }, 'a photo that ends at the groove': { dy: -310 }, 'a photo that ends at the groove and behind the last hole of the rail': { dy: -310, cut: 11 + 3.2 + 1.6 } }
  for (const [said, set] of Object.entries(over)) for (const near of [2.8, 3.2]) {
    const H = view({ ...size, boardId: 'full', pitch: 21, ...set }), height = set.cut ? Math.round(at(H, 31, set.cut - 3.2 + near)[1]) : size.height, frame = drawBoard({ ...size, height, boardId: 'full', H, near, covered: set.covered && ((u, v) => set.covered(u, v, near)) }), { found } = numbered(findInPhoto(() => frame), frame), back = invert(H), here = `${said}, rails ${near} away`; assert.ok(found.sure, here)
    const truly = id => { const [x, y] = found.lens.hole(id), z = back[6] * x + back[7] * y + back[8]; return (back[3] * x + back[4] * y + back[5]) / z }, seen = ['top', 'bottom'].filter(side => found.seen.rails[side].score); assert.equal(seen.length, 1, `${here}: one rail`)
    for (const h of getBoard('full').holes) {
      if (h.kind === 'rail' ? !seen.includes(h.id[0] === 'T' ? 'top' : 'bottom') : h.index % 20) continue
      const v = truly(h.id), rows = h.kind === 'rail' ? [-near - 1, -near, 11 + near, 12 + near] : [0, 1, 2, 3, 4, 7, 8, 9, 10, 11]; assert.ok(rows.some(r => Math.abs(r - v) < 0.3), `${here}: ${h.id} lies on row ${v.toFixed(2)}`)
    }
  }
})

test('17 rows of one half of a long board with its rail are no small board', () => {
  const H = view({ width: 640, height: 400, boardId: 'full', pitch: 36, dx: 20, dy: -230 }), frame = drawBoard({ width: 640, height: 400, boardId: 'full', H }), { found } = numbered(findInPhoto(() => frame), frame)
  assert.notEqual(found.boardId, 'mini'); assert.equal(['top', 'bottom'].filter(side => found.seen.rails[side].score).length, 1)
})
