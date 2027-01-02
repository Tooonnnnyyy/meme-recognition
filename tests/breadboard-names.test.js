import test from 'node:test'
import assert from 'node:assert/strict'
import { lettersOf, printed, printedToo, rowAt } from '../src/breadboard/photo/names.js'
import { holePlace } from '../src/breadboard/vision/tracker.js'

const plain = { boardId: 'full', columns: 63 }
// Two sets of numbers that run against each other, for two ways to hold it. The ones along the top edge count here.
const lying = { ...plain, print: { by: -2, flipped: true, side: 'top', sum: 60 } }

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
  assert.deepEqual(printed(lying, 'j12'), { row: 'a', number: 10 }); assert.deepEqual(printed(lying, 'f12'), { row: 'e', number: 10 })
  assert.deepEqual(printed(lying, 'T+3'), { rail: 'B+', place: null })
})

test('on a board with two ways to hold it letter and number are of one set, for holes on either side', () => {
  // As this one lies the hole is j10, and a50 after half a turn. Beside each other j and 50 stand nowhere.
  assert.deepEqual(printed(lying, 'a12'), { row: 'j', number: 10 }); assert.deepEqual(printed(lying, 'e12'), { row: 'f', number: 10 }); assert.deepEqual(printed(lying, 'a63'), { row: 'j', number: 61 })
})

test('what the other set calls the same hole, for whoever holds the board the other way round', () => {
  assert.deepEqual(printedToo(lying, 'a12'), { row: 'a', number: 50 }); assert.deepEqual(printedToo(lying, 'f12'), { row: 'f', number: 50 }); assert.deepEqual(printedToo(lying, 'a63'), { row: 'a', number: -1 })
  // A rail has no number, and most boards have one set only.
  assert.equal(printedToo(lying, 'T+3'), null); assert.equal(printedToo(plain, 'a12'), null); assert.equal(printedToo({ ...plain, print: { by: -2, flipped: true, side: null } }, 'a12'), null)
})

test('where a printed number stands', () => {
  assert.equal(rowAt(plain, 'top', 10), 9); assert.equal(rowAt(plain, 'bottom', 10), 9); assert.equal(rowAt(lying, 'top', 10), 11)
  // Along the other edge the other set is printed: none of our numbers belongs there.
  assert.equal(rowAt(lying, 'bottom', 10), null); assert.equal(rowAt(lying, 'bottom', 50), null)
  assert.equal(rowAt(plain, 'top', 70), null); assert.equal(rowAt(plain, 'top', 0), null)
})

test('when no rail could be looked at, as after four corners by hand, no colour is claimed: a rail is the inner or the outer one', () => {
  for (const rails of [null, { top: null, bottom: null }]) for (const side of ['T', 'B']) {
    const found = { boardId: 'full', print: null, seen: { rails } }, out = sign => Math.abs(holePlace(`${side}${sign}7`, 'full', rails)[1] - 5.5), [inner, outer] = ['+', '-'].sort((a, b) => out(a) - out(b))
    assert.equal(printed(found, `${side}${inner}7`).place, 'inner'); assert.equal(printed(found, `${side}${outer}7`).place, 'outer')
  }
})
