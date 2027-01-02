import test from 'node:test'
import assert from 'node:assert/strict'
import { getBoard } from '../src/breadboard/core/board.js'
import { solidInside } from '../src/breadboard/photo/inside.js'
import { makeLens } from '../src/breadboard/photo/lens.js'
import { insideSays } from '../src/breadboard/words.js'
import { translator } from '../src/i18n/index.js'
import { view } from './helpers/draw-board.js'

const en = translator('en'), zh = translator('zh'), half = { boardId: 'half', columns: 30 }, long = { boardId: 'full', columns: 63 }, title = (t, found, hole) => insideSays(t, found, hole).title, hint = (t, found, hole) => insideSays(t, found, hole).hint

test('a strip goes by its two ends as they are printed, whichever of its five holes was touched', () => {
  for (const hole of ['f27', 'h27', 'j27']) { assert.equal(title(en, half, hole), 'f27 to j27 are one piece of metal.'); assert.equal(title(zh, half, hole), 'f27 到 j27 是同一片金属。') }
  assert.equal(title(en, half, 'c4'), 'a4 to e4 are one piece of metal.'); assert.match(hint(en, half, 'c4'), /five holes.*groove/); assert.match(hint(zh, half, 'c4'), /五个孔.*凹槽/)
  // The print runs the other way round and begins elsewhere.
  assert.equal(title(en, { ...long, print: { by: -2, flipped: true, side: null } }, 'h27'), 'a25 to e25 are one piece of metal.')
})

test('a row without a number of its own is simply "these five holes"', () => {
  const zero = { ...long, print: { by: -2, flipped: false, side: null } }; assert.equal(title(en, zero, 'b1'), 'These five holes are one piece of metal.'); assert.equal(title(zh, zero, 'b1'), '这五个孔是同一片金属。'); assert.equal(title(en, zero, 'b2'), 'a0 to e0 are one piece of metal.')
})

test('a rail is one piece from end to end, apart from the rails on the other side', () => {
  assert.equal(title(en, half, 'T+7'), 'The red rail beside column\u00a0j is one piece of metal.'); assert.equal(title(zh, half, 'T+7'), 'j\u00a0旁边红线那排孔，整条是同一片金属。'); assert.match(hint(en, half, 'B-3'), /other side/); assert.match(hint(zh, half, 'B-3'), /对面/)
  const plain = { ...half, seen: { rails: { top: { plus: 'near', sign: 'guessed' }, bottom: null } } }; assert.equal(title(en, plain, 'T+3'), 'The inner row of holes beside column\u00a0j is one piece of metal.')
})

test('on a long board nobody knows whether a rail is cut in the middle, until somebody says so', () => {
  assert.match(hint(en, long, 'T+7'), /cut it in the middle/); assert.match(hint(zh, long, 'T+7'), /中间断开/); assert.doesNotMatch(hint(en, half, 'T+7'), /cut/); assert.doesNotMatch(hint(en, long, 'c4'), /cut/)
  const cut = { boardId: 'split', columns: 63 }; assert.equal(title(en, cut, 'T+7'), 'This half of the red rail beside column\u00a0j is one piece of metal.'); assert.equal(title(zh, cut, 'T+7'), 'j\u00a0旁边红线那排孔，这半段是同一片金属。'); assert.doesNotMatch(hint(en, cut, 'T+7'), /cut/)
})

const seen = boardId => { const { columns } = getBoard(boardId); return { boardId, columns, lens: makeLens({ H: view({ tilt: 0.3 }), columns, boardId, rails: null, width: 960, height: 540 }) } }

test('in 3D the strip that was touched glows, and there are no parts that nobody has named', () => {
  const found = seen('half'), none = solidInside(found, null), one = solidInside(found, 'c12'); assert.deepEqual(none.view.nets, []); assert.deepEqual(one.view.nets, [{ net: 'bottom:12' }])
  assert.equal(none.parts.length, 0); assert.equal(none.parts, one.parts, 'the same list, so nothing counts as moved'); assert.equal(one.touched, 'c12', 'a rail the photo does not show is there once somebody touched a hole of it'); assert.equal(one.fix, null); assert.equal(one.legs, null); assert.deepEqual(one.view.flows, [])
})

test('the 3D view looks at the place that was touched, or else at where things are plugged in, and never beyond the board', () => {
  const found = seen('half'), columns = s => s.holes.map(h => +h.slice(1)), wide = ([a, b]) => b - a + 1, at = hole => { const [x, y] = found.lens.hole(hole); return { x: x - 40, y: y - 30, w: 80, h: 60 } }
  for (const [hole, busy, from, to] of [['c12', null, 6, 18], [null, at('e20'), 14, 26], ['a1', null, 1, 13], ['j30', at('e5'), 18, 30], ['T+25', null, 18, 30]]) assert.deepEqual(columns(solidInside(found, hole, busy)), [from, to], `${hole}`)
  assert.equal(wide(columns(solidInside(found, null, null))), 13); const small = solidInside({ ...seen('mini') }, null, null); assert.ok(columns(small).every(c => c >= 1 && c <= 17)); assert.ok(one(solidInside(found, 'c12')))
  function one({ holes }) { return holes.every(h => getBoard('half').byId.has(h)) && new Set(holes.map(h => h[0])).size === 2 }
})
