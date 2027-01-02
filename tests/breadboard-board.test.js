import test from 'node:test'
import assert from 'node:assert/strict'
import { BOARDS, cutOf, getBoard, guessedAt, holeLabel, kindOf, nearestHole, provenBy } from '../src/breadboard/core/board.js'

test('boards have the number of holes printed on the box', () => {
  assert.deepEqual(['half', 'full', 'mini'].map(id => getBoard(id).holes.length), [400, 830, 170])
})

test('five holes of a column share a clip and the channel separates the halves', () => {
  const { byId } = getBoard('half')
  assert.equal(new Set('abcde'.split('').map(r => byId.get(`${r}7`).net)).size, 1)
  assert.equal(new Set('fghij'.split('').map(r => byId.get(`${r}7`).net)).size, 1)
  assert.notEqual(byId.get('e7').net, byId.get('f7').net)
  assert.notEqual(byId.get('a7').net, byId.get('a8').net)
})

test('rail holes of a half-size board fall between the numbered columns, on a full-size board on them', () => {
  const columns = id => getBoard(id).holes.filter(h => h.rail === 'B-').map(h => h.u + 1)
  assert.deepEqual(columns('half').slice(0, 7), [1.5, 2.5, 3.5, 4.5, 5.5, 7.5, 8.5])
  assert.deepEqual([columns('full')[0], columns('full').at(-1)], [3, 61])
})

test('red is the outer line on the a side and the inner line on the j side', () => {
  const v = id => getBoard('half').byId.get(id).v
  assert.ok(v('T-1') < v('T+1') && v('T+1') < v('j1') && v('a1') < v('B-1') && v('B-1') < v('B+1'))
})

test('the nearest hole is found only when it is close', () => {
  assert.equal(nearestHole('half', 4.2, 10.9).id, 'a5')
  assert.equal(nearestHole('half', 4.5, 5.5), null)
  assert.equal(holeLabel(getBoard('half').byId.get('c12')), 'c12')
})

test('a long board with 64 rows is known by its name, but no list offers it', () => {
  assert.deepEqual(Object.keys(BOARDS).sort(), ['full', 'half', 'mini']); assert.ok(Object.values(BOARDS).every(b => b.columns < 64))
  const { byId, holes } = getBoard('full64'), first = byId.get('T+1').u, last = byId.get('T+50').u; assert.equal(holes.length, 840); assert.equal(byId.get('a64').u, 63)
  assert.equal(first, 63 - last)            // its rails stand in the middle, like those of the board with 63 rows
  for (const id of ['full', 'full64']) { const cut = kindOf(cutOf(id)), rail = k => getBoard(cut.id).byId.get(`B-${k}`).net; assert.equal(cut.columns, BOARDS[id].columns); assert.equal(rail(1), rail(25)); assert.notEqual(rail(25), rail(26)) }
})

test('a rail that the photo does not show is only guessed at, until somebody finds a leg in it', () => {
  const rails = { top: { near: 2.8, score: 0 }, bottom: { near: 2.8, score: 0.9 } }; assert.deepEqual(['T+3', 'T-1', 'B+3', 'a5', 'j5'].map(id => guessedAt(rails, id)), [true, true, false, false, false]); assert.equal(guessedAt(null, 'T+3'), false)
  const now = provenBy(rails, ['a5', 'T-7', null, 'pin:13']); assert.equal(guessedAt(now, 'T+3'), false); assert.equal(now.top.near, 2.8); assert.equal(guessedAt(rails, 'T+3'), true, 'what was found in the photo stays as it was')
  assert.ok(!provenBy({ ...rails, top: { ...rails.top, off: true } }, ['T-7']).top.off, 'somebody put a leg in it: it is there after all')
  assert.equal(provenBy(rails, ['a5', 'B-7']), rails); assert.equal(provenBy(null, ['T-7']), null)
})
