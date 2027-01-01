import test from 'node:test'
import assert from 'node:assert/strict'
import { getBoard, holeLabel, nearestHole } from '../src/breadboard/core/board.js'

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
