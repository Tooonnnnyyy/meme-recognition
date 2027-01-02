import test from 'node:test'
import assert from 'node:assert/strict'
import { layNames } from '../src/breadboard/photo/label.js'

const SIZE = { wide: text => text.length * 10, high: 20 }, box = ({ at: [x, y], text }) => [x - text.length * 5, y - 10, x + text.length * 5, y + 10], meet = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]

test('a name stands at its best spot as long as that is free', () => {
  const [a, b] = layNames([{ text: 'f27', spots: [[100, 100], [200, 100]] }, { text: 'f26', spots: [[140, 100], [0, 0]] }], SIZE); assert.deepEqual([a.at, b.at], [[100, 100], [140, 100]])
})

test('two names never cover each other: the second one takes its next spot', () => {
  const out = layNames([{ text: 'e25', spots: [[100, 100]] }, { text: 'f25', spots: [[110, 105], [100, 112], [160, 100]] }], SIZE); assert.deepEqual(out[1].at, [160, 100]); assert.ok(!meet(box(out[0]), box(out[1])))
})

test('a name does not cover the ring it belongs to, nor another one, and stays in the window', () => {
  const [name] = layNames([{ text: 'a1', spots: [[50, 50], [5, 90], [50, 120]] }], { ...SIZE, rings: [{ x: 52, y: 52, r: 8 }], inside: [0, 0, 200, 200] }); assert.deepEqual(name.at, [50, 120])
})

test('when every spot is taken it is better to touch a ring than to cover a name or leave the window', () => {
  const [, b] = layNames([{ text: 'e25', spots: [[100, 100]] }, { text: 'f25', spots: [[100, 100], [-50, 0], [150, 150]] }], { ...SIZE, rings: [{ x: 150, y: 150, r: 9 }], inside: [0, 0, 300, 300] }); assert.deepEqual(b.at, [150, 150])
})

test('small letters on a small photo: a name moves out just as far as its own ring needs', () => {
  const ring = { x: 100, y: 100, r: 9 }, [name] = layNames([{ text: 'f27', from: [100, 100], spots: [[100, 112], [300, 300]] }], { ...SIZE, rings: [ring] }), [, top] = box(name)
  assert.ok(top > 100 + 9 && top < 100 + 9 + 4, `${name.at}: below the ring, and close to it`); assert.equal(name.at[0], 100)
  // Far enough already: it stays where it was put. To the side the whole word has to get out of the way.
  assert.deepEqual(layNames([{ text: 'f27', from: [100, 100], spots: [[100, 140]] }], { ...SIZE, rings: [ring] })[0].at, [100, 140])
  const [side] = layNames([{ text: 'f27', from: [100, 100], spots: [[90, 100]] }], { ...SIZE, rings: [ring] }); assert.ok(box(side)[2] < 91 && box(side)[2] > 86, `${box(side)}`)
})
