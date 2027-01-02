import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { decodeModel, readCells } from '../src/breadboard/vision/reader.js'

const load = path => JSON.parse(fs.readFileSync(new URL(path, import.meta.url), 'utf8'))
const model = decodeModel(load('../src/breadboard/vision/reader-model.json'))
const cases = load('./fixtures/breadboard-reader.json')
const features = ({ sheet }) => Float32Array.from(new Int8Array(Buffer.from(sheet, 'base64')), v => v / 127)

test('the browser gives the same answers as the program that trained the reader', () => {
  for (const c of cases) {
    const answer = readCells(model, features(c), c.cols * 16, c.rows * 16)
    assert.equal(answer.length, c.cols * c.rows * model.classes.length)
    answer.forEach((v, i) => assert.ok(Math.abs(v - c.answer[i]) < 2e-3, `cell ${i}: ${v} instead of ${c.answer[i]}`))
  }
})

test('the answers for one hole add up to one', () => {
  const [c] = cases, n = model.classes.length, answer = readCells(model, features(c), c.cols * 16, c.rows * 16)
  for (let i = 0; i < answer.length; i += n) assert.ok(Math.abs(answer.slice(i, i + n).reduce((a, b) => a + b) - 1) < 1e-5)
})

test('two sheets of different size can be read one after the other', () => {
  const [a, b] = cases, first = readCells(model, features(a), a.cols * 16, a.rows * 16)
  const half = features(b).slice(0, b.cols * 16 * 16 * 2 * 4)
  assert.equal(readCells(model, half, b.cols * 16, 32).length, b.cols * 2 * model.classes.length)
  assert.deepEqual(readCells(model, features(a), a.cols * 16, a.rows * 16), first)
})
