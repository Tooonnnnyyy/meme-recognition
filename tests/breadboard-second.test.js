import test from 'node:test'
import assert from 'node:assert/strict'
import { doubts, oddsOf, rename } from '../src/breadboard/photo/second.js'
import { findInPhoto } from '../src/breadboard/photo/read.js'
import { renumber } from '../src/breadboard/photo/rows.js'
import { drawBoard, view } from './helpers/draw-board.js'

const marks = { signal: 'a26', 'resistor-1': 'e26', 'resistor-2': 'f26', long: 'j26', short: 'j25', ground: 'f25' }
const odds = (plugged, rest = -5) => { const o = {}; for (const l of 'abcdefghij') for (let n = 1; n <= 30; n++) o[`${l}${n}`] = plugged[`${l}${n}`] ?? rest; return o }
const all = over => odds({ a26: 5, e26: 5, f26: 5, j26: 5, j25: 5, f25: 5, ...over })

test('marks that the reader sees as well are not questioned', () => assert.deepEqual(doubts(marks, all({}), 'half'), []))

test('a mark one row off is questioned, with the hole that looks plugged', () => {
  const [d, ...more] = doubts(marks, all({ f26: -4, f27: 4 }), 'half')
  assert.deepEqual([d.end, d.hole, d.other, more.length], ['resistor-2', 'f26', 'f27', 0])
})

test('a hole the person marked for another leg is no reason to doubt', () => assert.deepEqual(doubts(marks, all({ f26: -4 }), 'half'), []))

test('a small lead is no reason either', () => {
  assert.deepEqual(doubts(marks, all({ f26: -0.5, f27: 1.5 }), 'half'), [])
  assert.deepEqual(doubts(marks, all({ f26: -5, f27: -1 }), 'half'), [], 'the other hole has to look plugged by itself')
})

test('what the person has confirmed stays', () => assert.deepEqual(doubts(marks, all({ f26: -4, f27: 4 }), 'half', new Set(['resistor-2:f26'])), []))

test('the same strip is the same answer, and rails or hidden legs are left alone', () => {
  assert.deepEqual(doubts({ ...marks, 'resistor-2': 'f26' }, all({ f26: -4, g26: 5 }), 'half'), [])
  assert.deepEqual(doubts({ ...marks, ground: 'B-4', short: null }, all({}), 'half'), [])
})

test('the strongest doubt comes first', () => assert.deepEqual(doubts(marks, all({ f26: -2, f27: 3, a26: -4, a27: 6 }), 'half').map(d => d.end), ['signal', 'resistor-2']))

// A stand-in for the network that calls every red cell plugged.
const red = ({ rgb, width, sheet }) => { const out = []; for (let j = 0; j < sheet.rows; j++) for (let i = 0; i < sheet.cols; i++) { const q = ((j * 16 + 8) * width + i * 16 + 8) * 3, on = rgb[q] > 180 && rgb[q + 1] < 90 ? 0.999 : 0.001; out.push(1 - on, 0, 0, on, 0, 0, 0) } return out }
const scene = opt => {
  const H = view({ pitch: 26, tilt: 0.12, angle: 0.06 }), frame = drawBoard({ width: 1000, height: 560, H, ...opt }), found = findInPhoto(() => frame, { sizes: [1000] })
  const dot = id => { const [x, y] = found.lens.hole(id); for (let b = -8; b <= 8; b++) for (let a = -8; a <= 8; a++) if (a * a + b * b <= 64) frame.data.set([220, 30, 30, 255], ((Math.round(y) + b) * frame.width + Math.round(x) + a) * 4) }
  return { frame, found, dot }
}

test('every cell of the flattened board gets the name of its hole', () => {
  const { frame, found, dot } = scene({}), on = ['a3', 'j28', 'e14', 'f15', 'c30']; on.forEach(dot)
  const o = oddsOf(frame, found, red); assert.equal(Object.keys(o).length, 300)
  for (const [id, v] of Object.entries(o)) assert.equal(v > 3, on.includes(id), `${id} ${v}`)
})

// Seen at a slant, the tall plug of a jumper wire covers the hole behind the one it stands in.
test('a tall plug may stand in the hole in front of the one it seems to fill', () => {
  const H = view({ pitch: 26, tilt: 0.55 }), frame = drawBoard({ width: 1000, height: 620, H }), found = findInPhoto(() => frame, { sizes: [1000] }); assert.ok(found)
  const { lens } = found, [x, y] = lens.hole('c15'), up = lens.at(14, 9, -3), behind = ['b', 'd'].map(l => `${l}15`).concat(['c14', 'c16']).map(id => ({ id, d: Math.hypot(lens.hole(id)[0] - up[0], lens.hole(id)[1] - up[1]) })).sort((a, b) => a.d - b.d)[0].id
  const shares = kind => ({ sheet }) => { const out = []; for (let j = 0; j < sheet.rows; j++) for (let i = 0; i < sheet.cols; i++) { const row = { a: 11, b: 10, c: 9, d: 8 }[behind[0]], hit = i === Number(behind.slice(1)) && j === row + 1; const p = Array(7).fill(0); p[0] = hit ? 0.001 : 0.999; p[kind] = 1 - p[0]; out.push(...p) } return out }
  assert.ok(Math.hypot(up[0] - x, up[1] - y) > 10, 'the camera looks from the side')
  const tall = oddsOf(frame, found, shares(1)), thin = oddsOf(frame, found, shares(3))
  assert.ok(tall[behind] > 3 && tall.c15 > 3, `${behind} ${tall.c15}`); assert.ok(thin.c15 < -3, 'a bare leg has no height to speak of')
})

test('new row numbers give the same holes their new names', () => {
  const { frame, found, dot } = scene({}); dot('c12'); const right = renumber(found, 'a12', 'a22'); assert.ok(right)
  const o = rename(oddsOf(frame, found, red), found, right); assert.ok(o.c10 > 3, String(o.c10)); assert.ok(!(o.c12 > 3))
})
