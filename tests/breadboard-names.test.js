import test from 'node:test'
import assert from 'node:assert/strict'
import { lettersOf, printed, rowAt } from '../src/breadboard/photo/names.js'

const plain = { boardId: 'full', columns: 63 }
// Numbers printed along the top edge only count for the whole board, two behind the real rows.
const lying = { ...plain, print: { by: -2, flipped: true, side: 'top' } }

test('a hole is called what is printed beside it, a rail by its line', () => {
  assert.deepEqual(printed(plain, 'f27'), { row: 'f', number: 27 }); assert.deepEqual(printed(plain, 'B-12'), { rail: 'B-', place: null })
})

test('the line of a hole has one of two letters, whichever way they run', () => {
  assert.deepEqual(['j30', 'a5', 'f15', 'd2'].map(lettersOf), [['a', 'j'], ['a', 'j'], ['e', 'f'], ['d', 'g']])
})

test('a rail whose lines could not be told apart goes by its place: nearer the rows or at the edge', () => {
  const guess = plus => ({ ...plain, seen: { rails: { top: { sign: 'guessed', plus }, bottom: { sign: 'seen', plus: 'near' } } } }), at = (found, id) => printed(found, id).place
  assert.equal(at(guess('near'), 'T+3'), 'inner'); assert.equal(at(guess('near'), 'T-3'), 'outer'); assert.equal(at(guess('far'), 'T+3'), 'outer'); assert.equal(at(guess('far'), 'T-3'), 'inner'); assert.equal(at(guess('far'), 'B+3'), null)
})

test('on a board that is read lying down, a is the row at the top, and so are its rails', () => {
  assert.deepEqual(printed(lying, 'j12'), { row: 'a', number: 10 }); assert.deepEqual(printed(lying, 'a12'), { row: 'j', number: 10 }); assert.deepEqual(printed(lying, 'f12'), { row: 'e', number: 10 })
  assert.deepEqual(printed(lying, 'T+3'), { rail: 'B+', place: null })
})

test('where a printed number stands', () => {
  assert.equal(rowAt(plain, 'top', 10), 9); assert.equal(rowAt(plain, 'bottom', 10), 9); assert.equal(rowAt(lying, 'top', 10), 11)
  assert.equal(rowAt(lying, 'bottom', 10), null, 'the numbers there stand on their head and belong to the other way of holding it')
  assert.equal(rowAt(plain, 'top', 70), null); assert.equal(rowAt(plain, 'top', 0), null)
})
