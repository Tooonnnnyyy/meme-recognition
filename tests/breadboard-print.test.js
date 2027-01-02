import test from 'node:test'
import assert from 'node:assert/strict'
import { decodeModel, runModel } from '../src/breadboard/vision/reader.js'
import { evened, namesFrom, readPrint } from '../src/breadboard/vision/print.js'
import { findInPhoto, foundBy, renamed } from '../src/breadboard/photo/read.js'
import { readPhoto } from '../src/breadboard/photo/job.js'
import { drawBoard, view } from './helpers/draw-board.js'
import weights from '../src/breadboard/vision/print-model.json' with { type: 'json' }
import fixture from './fixtures/breadboard-print.json' with { type: 'json' }

const model = decodeModel(weights)

// What the network would say: `said` in every stance but the right one is rubbish.
// clues[side][stance][c][r]: how much better the number r explains the piece at column c than a bare edge.
function clues(columns, { stance, number, unseen = () => false, wrong = {} }) {
  const out = {}; let s = 5; const noise = () => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return (s >>> 16) / 65536 }
  for (const side of ['top', 'bottom']) out[side] = [0, 1, 2, 3].map(k => Array.from({ length: columns }, (_, c) => {
    const n = number(c, side), here = n !== null && !unseen(c, side) && k === (typeof stance === 'function' ? stance(side) : stance), said = wrong[`${side}${c}`] ?? n
    return Array.from({ length: 64 }, (_, r) => (here ? (r === said ? 5 : r % 10 === said % 10 ? 1 : -1.5) : -0.3) + noise() * 0.4)
  }))
  return out
}
const fives = n => (n === 1 || n % 5 === 0) && n > 0 ? n : null

test('the row numbers are read whichever end lies left and however many rows are out of sight', () => {
  for (const [turned, by] of [[false, 0], [false, 6], [true, 0], [true, -6]]) {
    const way = namesFrom(clues(30, { stance: turned ? 3 : 2, number: c => fives((turned ? 29 - c : c) + by + 1) }), 30)
    assert.ok(way, `${turned} ${by}`); assert.equal(way.turned, turned); assert.equal(way.by, by)
  }
})

test('covered and misread numbers do no harm, and too few numbers say nothing', () => {
  const set = { stance: 2, number: c => fives(c + 1) }
  const way = namesFrom(clues(63, { ...set, unseen: (c, side) => side === 'top' || c < 20, wrong: { bottom24: 35, bottom34: 15 } }), 63); assert.ok(way); assert.equal(way.by, 0); assert.equal(way.turned, false)
  assert.equal(namesFrom(clues(63, { ...set, unseen: (c, side) => side === 'top' || c !== 24 }), 63), null); assert.equal(namesFrom(clues(63, { stance: 2, number: () => null }), 63), null)
})

test('boards with a number beside every row, and boards whose print stands on its head', () => {
  const every = namesFrom(clues(30, { stance: 2, number: c => c + 4 }), 30); assert.ok(every); assert.equal(every.by, 3); assert.equal(every.step, 1); assert.equal(every.wide, false)
  const back = namesFrom(clues(63, { stance: 1, number: c => fives(c + 1) }), 63); assert.ok(back); assert.equal(back.by, 0); assert.equal(back.turned, false); assert.equal(back.wide, false)
  const wide = namesFrom(clues(63, { stance: 0, number: c => fives(c + 1) }), 63); assert.ok(wide); assert.equal(wide.by, 0); assert.equal(wide.wide, true)
})

test('sides that count against each other are told apart from a plain board', () => {
  const both = namesFrom(clues(63, { stance: side => (side === 'top' ? 0 : 1), number: (c, side) => { const n = side === 'top' ? c - 1 : 61 - c; return n === 0 ? 0 : fives(n) } }), 63)
  assert.ok(both?.twoWay); assert.equal(both.top.by, -2); assert.equal(both.top.turned, false); assert.equal(both.bottom.by, -2); assert.equal(both.bottom.turned, true)
})

test('the number network gives the same answers here as where it was trained', () => {
  fixture.pieces.forEach((text, k) => {
    const { x, w } = runModel(model, evened(Float32Array.from(Buffer.from(text, 'base64'))), 24, 24), n = model.classes.length
    fixture.answers[k].forEach((want, i) => assert.ok(Math.abs(x[(w + 1) * n + i] - want) < 2e-3, `piece ${k}, answer ${i}: ${x[(w + 1) * n + i]} for ${want}`))
  })
})

const tall = ({ row }) => fives(row) && { text: String(row), read: [0, -1], down: [1, 0] }

test('a photo that shows only part of a long board gets the numbers that are printed on it', () => {
  // Both ends lie outside the picture, so counting holes cannot tell where row 1 is.
  for (const set of [{ pitch: 30, dx: -120 }, { pitch: 34, tilt: 0.1 }]) {
    const size = { width: 1400, height: 620, boardId: 'full' }, H = view({ ...size, ...set }), frame = drawBoard({ ...size, H, numbers: tall }), found = findInPhoto(() => frame, { sizes: [1400] }); assert.ok(found)
    const way = readPrint(model, frame, found.lens, found.boardId); assert.ok(way && !way.twoWay, JSON.stringify(way)); assert.ok(way.by, 'the finder alone is some rows off')
    const right = renamed(found, way)
    for (const [id, u, v] of [['a24', 23, 11], ['j35', 34, 0], ['e44', 43, 7]]) { const z = H[6] * u + H[7] * v + H[8], want = [(H[0] * u + H[1] * v + H[2]) / z, (H[3] * u + H[4] * v + H[5]) / z], [x, y] = right.lens.hole(id); assert.ok(Math.hypot(x - want[0], y - want[1]) < 4, `${id} at ${x.toFixed(0)},${y.toFixed(0)}, printed at ${want.map(Math.round)}`) }
  }
})

test('the renamed board is plain data and puts every hole where it was, bent lens included', () => {
  const H = view({ pitch: 24, tilt: 0.3 }), frame = drawBoard({ H, bend: 0.02 }), found = findInPhoto(() => frame, { sizes: [960] }); assert.ok(found?.seen.warp, 'the lens bends')
  for (const way of [{ turned: false, by: 3 }, { turned: true, by: -2 }]) {
    const right = renamed(found, way), again = foundBy(JSON.parse(JSON.stringify(right.seen)), true), row = c => (way.turned ? 29 - c : c) + way.by + 1, letter = l => (way.turned ? 'jihgfedcba'['abcdefghij'.indexOf(l)] : l)
    for (const [l, c] of [['a', 8], ['e', 14], ['j', 20]]) { const [x, y] = again.lens.hole(`${letter(l)}${row(c)}`), [p, q] = found.lens.hole(`${l}${c + 1}`); assert.ok(Math.hypot(x - p, y - q) < 0.6, `${l}${c + 1}: ${Math.hypot(x - p, y - q)}`) }
  }
})

test('what the page hears about a photo: where the board is under its printed names, its parts, and the legs', () => {
  const size = { width: 1400, height: 620, boardId: 'full' }, H = view({ ...size, pitch: 30, dx: -120 }), frame = drawBoard({ ...size, H, numbers: tall }), news = []
  readPhoto([frame], n => news.push(n)); assert.deepEqual(news.map(n => Object.keys(n)[0]), ['found', 'cut', 'odds', 'module'])
  const [{ found, named }, { cut }, { odds }, { module }] = news; assert.equal(named, true); assert.equal(module, null, 'nothing stands on it'); assert.ok(cut.length === 1400 * 620 * 4)
  // Row 1 lies outside the picture, so nothing can be said about it under its right name.
  const right = foundBy(JSON.parse(JSON.stringify(found.seen)), found.sure), [x] = right.lens.hole('e1'); assert.ok(x < 0); assert.equal(odds.e1 ?? null, null); assert.ok(Object.keys(odds).length > 200)
  const z = H[6] * 34 + H[8], [p, q] = right.lens.hole('j35'); assert.ok(Math.hypot(p - (H[0] * 34 + H[2]) / z, q - (H[3] * 34 + H[5]) / z) < 4)
})

test('a board without numbers: the page hears that nobody has read them; one that a person has shown is not read', () => {
  const size = { width: 1000, height: 620, boardId: 'half' }, frame = drawBoard({ ...size, H: view({ ...size, pitch: 26 }) }), news = []; readPhoto([frame], n => news.push(n)); assert.equal(news[0].named, false)
  const { found } = news[0], again = []; readPhoto([frame], n => again.push(n), found.seen); assert.ok(!again.some(n => 'found' in n)); assert.ok(again.some(n => n.odds))
})

test('what is told of a photo leaves out a rail that was snapped off', () => {
  const size = { width: 1000, height: 560, boardId: 'half' }, tell = rails => { const news = []; readPhoto([drawBoard({ ...size, H: view({ ...size, pitch: 26 }), rails })], n => news.push(n)); return news[0].found.seen.rails }
  const gone = tell({ top: null }); assert.equal(gone.top.off, true); assert.ok(!gone.bottom.off); assert.ok(!tell({}).top.off)
})
