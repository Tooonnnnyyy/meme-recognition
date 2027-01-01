import test from 'node:test'
import assert from 'node:assert/strict'
import { busyPart, byHand, findInPhoto, foundBy, nearestHole } from '../src/breadboard/photo/read.js'
import { renumber } from '../src/breadboard/photo/rows.js'
import { printed } from '../src/breadboard/photo/names.js'
import { drawBoard, view } from './helpers/draw-board.js'

// The same scene, drawn at the size that is asked for.
const shot = (set, covered) => size => { const k = size / 960, width = Math.round(960 * k), height = Math.round(540 * k); return drawBoard({ width, height, H: view({ ...set, width, height, pitch: set.pitch * k }), covered }) }

test('two looks at different sizes that agree make a sure answer', () => {
  const found = findInPhoto(shot({ pitch: 24, tilt: 0.3 }), { sizes: [1280, 960] }); assert.ok(found); assert.equal(found.sure, true); assert.equal(found.boardId, 'half')
  // Places come out in pixels of the first size.
  const [x, y] = found.lens.hole('e15'), want = view({ width: 1280, height: 720, pitch: 32, tilt: 0.3 }); const z = want[6] * 14 + want[7] * 7 + want[8]
  assert.ok(Math.hypot(x - (want[0] * 14 + want[1] * 7 + want[2]) / z, y - (want[3] * 14 + want[4] * 7 + want[5]) / z) < 6)
})

test('a picture without a board gives nothing', () => assert.equal(findInPhoto(size => ({ width: size, height: size >> 1, data: new Uint8ClampedArray(size * (size >> 1) * 4).fill(90) }), { sizes: [640, 480] }), null))

// Square holes on an even grid that fills the whole picture: a perforated board, a wall of windows.
const grid = (pitch, hole = 0.25) => size => { const k = size / 960, width = size, height = Math.round(540 * k), data = new Uint8ClampedArray(width * height * 4).fill(255), step = pitch * k, odd = x => Math.abs(x / step - Math.round(x / step)) < hole; for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set(odd(x) && odd(y) ? [38, 38, 40] : [222, 196, 140], (y * width + x) * 4); return { data, width, height } }
const noise = size => { const width = size, height = Math.round(size * 0.6), data = new Uint8ClampedArray(width * height * 4).fill(255); let s = 7; for (let i = 0; i < data.length; i++) { if (i % 4 === 3) continue; s = (Math.imul(s, 1103515245) + 12345) >>> 0; data[i] = s >>> 24 } return { data, width, height } }

test('holes without a groove between them are no breadboard', () => { for (const pitch of [24, 31]) assert.equal(findInPhoto(grid(pitch), { sizes: [1280, 960] }), null, `pitch ${pitch}`) })

test('a handful of holes that happen to fit is no breadboard', () => assert.equal(findInPhoto(noise, { sizes: [960, 768] }), null))

test('a board with half of its holes under parts is still one', () => {
  const covered = (u, v) => (u > 3 && u < 11 && v > -1 && v < 5) || (u > 13 && u < 22 && v > 6 && v < 12), found = findInPhoto(shot({ pitch: 24, tilt: 0.3 }, covered), { sizes: [1280, 960] }); assert.ok(found); assert.equal(found.boardId, 'half')
})

test('the nearest hole to a touch is found, and nothing far from the board', () => {
  const { lens, boardId } = findInPhoto(shot({ pitch: 24 }), { sizes: [960] }), [x, y] = lens.hole('c7')
  assert.equal(nearestHole(lens, boardId, [x + 5, y - 4])?.id, 'c7'); assert.equal(nearestHole(lens, boardId, [-400, -400]), null)
})

test('the busy part of the board is where the parts are', () => {
  const covered = (u, v) => (Math.abs(v - 8) < 0.5 && u > 12 && u < 20) || Math.hypot(u - 20, v - 3) < 1.4
  const take = shot({ pitch: 24 }, covered), found = findInPhoto(take, { sizes: [960] }), box = busyPart(found.cut(take(960)), found.lens, found.seen)
  const [x0] = found.lens.at(12, 8), [x1] = found.lens.at(21.4, 3); assert.ok(box.x < x0 && box.x > found.lens.at(6, 8)[0], `left ${box.x}`); assert.ok(box.x + box.w > x1 && box.x + box.w < found.lens.at(28, 3)[0], `right ${box.x + box.w}`)
})

test('two taps on the holes printed a10 and a20 put the names right', () => {
  const found = findInPhoto(shot({ pitch: 24, tilt: 0.3, angle: 0.15 }), { sizes: [960] }), near = (a, b, what) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1.2, `${what}: ${a} ${b}`), called = (was, id, now) => { const at = nearestHole(now.lens, now.boardId, was.lens.hole(id)); return printed(now, at.id) }
  const slid = renumber(found, 'a16', 'a26'); near(slid.lens.hole('c10'), found.lens.hole('c16'), 'slid'); near(slid.lens.hole('j3'), found.lens.hole('j9'), 'slid far'); assert.deepEqual(called(found, 'a16', slid), { row: 'a', number: 10 })
  const round = renumber(found, 'j21', 'i11'); near(round.lens.hole('c10'), found.lens.hole('h21'), 'turned'); near(round.lens.hole('f20'), found.lens.hole('e11'), 'turned far'); assert.deepEqual(called(found, 'j21', round), { row: 'a', number: 10 }); assert.deepEqual(called(found, 'a11', round), { row: 'j', number: 20 })
  const rails = ['T+', 'T-', 'B+', 'B-'].flatMap(r => [1, 9, 20].map(k => r + k)), all = ['T+', 'T-', 'B+', 'B-'].flatMap(r => Array.from({ length: 25 }, (_, k) => found.lens.hole(`${r}${k + 1}`)))
  for (const id of rails) { const [x, y] = round.lens.hole(id); assert.ok(all.some(p => Math.hypot(p[0] - x, p[1] - y) < 2.5), `rail hole ${id} is still on a hole`) }
  assert.equal(renumber(found, 'a10', 'a20').lens.hole('c10')[0], found.lens.hole('c10')[0]); assert.equal(renumber(found, 'a10', 'a17'), null)
  // Print that runs along a lying board has its a on the other side.
  for (const [ten, twenty] of [['j10', 'j20'], ['a21', 'a11']]) { const lying = renumber(found, ten, twenty); assert.deepEqual(called(found, ten, lying), { row: 'a', number: 10 }); assert.deepEqual(called(found, twenty, lying), { row: 'a', number: 20 }) }
})

const corner = H => (u, v) => { const z = H[6] * u + H[7] * v + H[8]; return [(H[0] * u + H[1] * v + H[2]) / z, (H[3] * u + H[4] * v + H[5]) / z] }, grey = { width: 960, height: 540, data: new Uint8ClampedArray(960 * 540 * 4).fill(200) }

test('four corner holes tapped by hand stand in for the finder, also where no holes can be made out', () => {
  const at = corner(view({ pitch: 24, tilt: 0.3 })), hand = byHand(grey, { a1: at(0, 11), j1: at(0, 0), jEnd: at(29, 0), aEnd: at(29, 11) }, 'half'), [x, y] = hand.lens.hole('e15'), want = at(14, 7); assert.ok(Math.hypot(x - want[0], y - want[1]) < 0.5)
  assert.equal(hand.sure, false, 'a person looks at the dots before they count')
})

test('corners of a board whose a lies at the top give the names as printed', () => {
  const at = corner(view({ pitch: 24, tilt: 0.3 })), hand = byHand(grey, { a1: at(0, 0), j1: at(0, 11), jEnd: at(29, 11), aEnd: at(29, 0) }, 'half'), near = nearestHole(hand.lens, 'half', at(9, 0)); assert.deepEqual(printed(hand, near.id), { row: 'a', number: 10 })
})

test('corners tapped twice, crossed over or all in one place are no board', () => {
  const at = corner(view({ pitch: 24, tilt: 0.3 })), [a1, j1, jEnd, aEnd] = [at(0, 11), at(0, 0), at(29, 0), at(29, 11)]
  for (const taps of [{ a1, j1: a1, jEnd, aEnd }, { a1, j1, jEnd: aEnd, aEnd: jEnd }, { a1, j1: a1, jEnd: a1, aEnd: a1 }, { a1, j1, jEnd: j1, aEnd }]) assert.equal(byHand(grey, taps, 'half'), null)
})

test('shaky taps on the corners are pulled onto the holes, and the rails are found too', () => {
  const set = { pitch: 24, tilt: 0.3, angle: 0.1 }, H = view(set), frame = shot(set)(960), at = corner(H), shake = ([x, y], dx, dy) => [x + dx, y + dy]
  const hand = byHand(frame, { a1: shake(at(0, 11), 6, -5), j1: shake(at(0, 0), -5, 6), jEnd: shake(at(29, 0), 7, 4), aEnd: shake(at(29, 11), -4, -7) }, 'half'); assert.ok(hand.seen.rails.top && hand.seen.rails.bottom)
  for (const [id, u, v] of [['a1', 0, 11], ['j30', 29, 0], ['e15', 14, 7], ['c22', 21, 9]]) { const [x, y] = hand.lens.hole(id), want = at(u, v); assert.ok(Math.hypot(x - want[0], y - want[1]) < 1.5, `${id} is ${Math.hypot(x - want[0], y - want[1]).toFixed(1)} px off`) }
})

test('a touch beside the board belongs to no hole, and not to the last row', () => {
  const H = view({ pitch: 24 }), { lens } = foundBy({ H, columns: 30, boardId: 'half', rails: null, width: 960, height: 620, warp: null }, true)
  assert.equal(nearestHole(lens, 'half', lens.at(30, 9)), null); assert.equal(nearestHole(lens, 'half', lens.at(-1, 2)), null); assert.equal(nearestHole(lens, 'half', lens.at(12.4, 9.3))?.id, 'c13')
})

test('each corner that is tapped counts as the hole beside it, so that a long board does not slip by a row', () => {
  const size = { width: 1400, height: 620 }, H = view({ ...size, boardId: 'full', pitch: 19, tilt: 0.3, angle: 0.04 }), frame = drawBoard({ ...size, boardId: 'full', H }), at = (u, v) => { const z = H[6] * u + H[7] * v + H[8]; return [(H[0] * u + H[1] * v + H[2]) / z, (H[3] * u + H[4] * v + H[5]) / z] }
  let seed = 11; const off = () => { seed = seed * 16807 % 2147483647; const a = seed / 2147483647 * 2 * Math.PI; return [Math.cos(a) * 0.38, Math.sin(a) * 0.38] }, beside = (u, v) => { const [a, b] = off(); return at(u + a, v + b) }
  for (let n = 0; n < 8; n++) { const hand = byHand(frame, { a1: beside(0, 11), j1: beside(0, 0), jEnd: beside(62, 0), aEnd: beside(62, 11) }, 'full'); for (const [id, u, v] of [['a1', 0, 11], ['j20', 19, 0], ['e32', 31, 7], ['a45', 44, 11], ['j63', 62, 0]]) { const [x, y] = hand.lens.hole(id), [p, q] = at(u, v), d = Math.hypot(x - p, y - q) / hand.lens.pitch(u, v); assert.ok(d < 0.3, `try ${n}, ${id}: ${d.toFixed(2)} holes off`) } }
})
