import test from 'node:test'
import assert from 'node:assert/strict'
import { Evidence, asParts, cellsOf } from '../src/breadboard/vision/evidence.js'
import { holePlace } from '../src/breadboard/vision/tracker.js'
import { getBoard } from '../src/breadboard/core/board.js'
import { railSheet, stripSheet } from '../src/breadboard/vision/sheets.js'
import { lesson } from '../src/breadboard/core/lessons.js'
import { diagnose } from '../src/breadboard/core/diagnose.js'

const rails = { top: { near: 2.7, phase: 1.5, plus: 'near' }, bottom: { near: 3, phase: 2.5, plus: 'near' } }
const share = (k, much) => { const p = new Array(7).fill((1 - much) / 6); p[k] = much; return p }

test('every hole has its own cell, and the cell lies exactly on the hole', () => {
  for (const [boardId, r] of [['half', null], ['half', rails], ['full', rails], ['mini', null]]) {
    const { columns, holes } = getBoard(boardId), list = cellsOf(boardId, r), seen = new Set()
    assert.equal(list.length, r || boardId === 'mini' ? holes.length : holes.filter(h => h.kind === 'strip').length, boardId)
    for (const { id, sheet, i, j } of list) {
      const s = sheet === 'strip' ? stripSheet(columns) : railSheet(columns, ((r[sheet].phase % 1) + 1) % 1, sheet === 'top' ? -(r.top.near + 1) : 11 + r.bottom.near), [u, v] = holePlace(id, boardId, r)
      assert.ok(Math.abs(s.u0 + i - u) < 1e-9 && Math.abs(s.v0 + j - v) < 1e-9, `${id} at ${u},${v}, cell ${s.u0 + i},${s.v0 + j}`)
      const key = `${sheet} ${i} ${j}`; assert.ok(!seen.has(key), key); seen.add(key)
    }
  }
})

test('one doubtful picture stays doubtful, several views that agree become sure', () => {
  const e = new Evidence(); e.add(new Map([['a5', share(1, 0.6)], ['a6', share(0, 0.9)]]), { view: [0, 0], time: 0 })
  const once = e.read().get('a5')[1]; assert.ok(once > 0.4 && once < 0.75)
  e.add(new Map([['a5', share(1, 0.6)]]), { view: [20, 0], time: 300 }); e.add(new Map([['a5', share(1, 0.6)]]), { view: [0, 20], time: 600 })
  assert.ok(e.read().get('a5')[1] > once + 0.08)
})

test('the same view a hundred times is no better than one good look', () => {
  const e = new Evidence(); for (let k = 0; k < 100; k++) e.add(new Map([['a5', share(1, 0.6)]]), { view: [0, 0], time: k * 30 })
  assert.ok(e.read().get('a5')[1] < 0.75)
})

test('a wire that was moved is forgotten after a few looks', () => {
  const e = new Evidence(); for (let k = 0; k < 6; k++) e.add(new Map([['a12', share(1, 0.95)], ['a11', share(0, 0.97)]]), { view: [k * 9, 0], time: k * 200 })
  assert.ok(e.read().get('a12')[1] > 0.9)
  for (let k = 0; k < 4; k++) e.add(new Map([['a12', share(0, 0.97)], ['a11', share(1, 0.95)]]), { view: [20, 9], time: 2000 + k * 200 })
  const now = e.read(); assert.ok(now.get('a12')[0] > 0.8, `old hole ${now.get('a12')[0]}`); assert.ok(now.get('a11')[1] > 0.8, `new hole ${now.get('a11')[1]}`)
})

test('a hole nobody can see for a moment keeps what was known', () => {
  const e = new Evidence(); e.add(new Map([['a5', share(1, 0.95)]]), { view: [0, 0], time: 0 }); e.add(new Map([['a6', share(0, 0.95)]]), { view: [0, 0], time: 400 })
  assert.ok(e.read().get('a5')[1] > 0.8)
})

test('a reading becomes parts that the diagnosis understands', () => {
  const l = lesson('first-light'), reading = { parts: [{ id: 'wire-1', type: 'wire', ends: ['a5'] }, { id: 'resistor-1', type: 'resistor', ends: ['c5', 'c10'] }, { id: 'led-1', type: 'led', ends: ['e10', 'e11'] }, { id: 'wire-2', type: 'wire', ends: ['a12'] }, { id: 'other-1', type: 'other', ends: ['j29'] }] }
  const parts = asParts(reading); assert.equal(parts.length, 4); assert.deepEqual(parts[0].ends, [null, 'a5']); assert.equal(parts[2].directionKnown, false)
  const d = diagnose(l, parts); assert.equal(d.works, false); assert.equal(d.fix.from, 'a12'); assert.equal(d.fix.to, 'a11')
})
