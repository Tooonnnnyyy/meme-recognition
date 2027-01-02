import test from 'node:test'
import assert from 'node:assert/strict'
import { imageFrom } from '../src/breadboard/photo/image.js'
import { readInBackground } from '../src/breadboard/photo/open.js'
import { view } from './helpers/draw-board.js'

const seen = { H: view({ pitch: 24 }), columns: 30, boardId: 'half', rails: null, width: 960, height: 620, warp: null }
// A worker that says what the test wants it to say.
function withWorker(script, run) { const was = globalThis.Worker; globalThis.Worker = class { constructor() { script.worker = this } postMessage() {} terminate() { script.ended = true } }; try { return run() } finally { globalThis.Worker = was } }

test('the page hears where the board is, whether its numbers were read, and every later step', () => {
  const heard = [], script = {}; withWorker(script, () => readInBackground([], n => heard.push(n))); const say = data => script.worker.onmessage({ data })
  say({ found: { seen, sure: true }, named: false }); assert.equal(heard[0].found.boardId, 'half'); assert.equal(heard[0].named, false); assert.ok(heard[0].found.lens.hole('c7'))
  say({ cut: new Uint8ClampedArray(4), busy: null }); assert.equal(heard[1].busy, null); say({ odds: { a1: 2 } }); assert.deepEqual(heard[2], { odds: { a1: 2 } })
})

test('a step that fails after the board was found is no missing board; one that fails before it is', () => {
  const late = [], a = {}; withWorker(a, () => readInBackground([], n => late.push(n))); a.worker.onmessage({ data: { found: { seen, sure: true }, named: true } }); a.worker.onmessage({ data: { failed: 'x' } }); assert.deepEqual(late[1], { failed: true })
  const early = [], b = {}; withWorker(b, () => readInBackground([], n => early.push(n))); b.worker.onmessage({ data: { failed: 'x' } }); assert.deepEqual(early, [{ found: null }])
  // Somebody has shown where the board is: then it is there, whatever fails.
  const hand = [], c = {}; withWorker(c, () => readInBackground([], n => hand.push(n), seen)); c.worker.onmessage({ data: { failed: 'x' } }); assert.deepEqual(hand, [{ failed: true }])
})

test('when neither the worker nor its stand-in arrives over the network, the page is told so', async () => {
  const heard = [], script = {}; withWorker(script, () => readInBackground([], n => heard.push(n), null, () => Promise.reject(new Error('offline')))); script.worker.onerror({ preventDefault() {} }); await new Promise(r => setTimeout(r, 5)); assert.deepEqual(heard, [{ broken: true }]); assert.ok(script.ended)
})

// A closed frame on another site lets no worker start.
test('without a worker the page does one step at a time and can show each before the next; it stops when somebody goes on', async () => {
  const was = globalThis.Worker, log = [], name = n => Object.keys(n)[0], wait = ms => new Promise(r => setTimeout(r, ms)); globalThis.Worker = class { constructor() { throw new Error('not here') } }
  const program = (...all) => Promise.resolve({ *reading() { for (const news of all) { if (news === 'fault') throw new Error(news); log.push(name(news)); yield [news] } } }), found = { found: { seen, sure: true }, named: true }, hear = n => { log.push('heard ' + name(n)); setTimeout(() => log.push('shown')) }
  try {
    readInBackground([], hear, null, () => program(found, { odds: {} }, 'fault')); await wait(250); assert.deepEqual(log.splice(0), ['found', 'heard found', 'shown', 'odds', 'heard odds', 'shown', 'heard failed', 'shown'])
    const leave = readInBackground([], n => { hear(n); leave() }, null, () => program(found, { odds: {} })); await wait(200); assert.deepEqual(log, ['found', 'heard found', 'shown'])
  } finally { globalThis.Worker = was }
})

test('the pixels of our own photos can be read in a closed frame too, and a photo somebody opens needs no permission', async () => {
  const was = globalThis.Image; globalThis.Image = class { decode() { this.asked = [this.src, this.crossOrigin]; return Promise.resolve() } }
  try {
    assert.deepEqual((await imageFrom('./assets/sample.webp')).asked, ['./assets/sample.webp', 'anonymous'])
    assert.deepEqual((await imageFrom('blob:null/1f')).asked, ['blob:null/1f', undefined])
  } finally { globalThis.Image = was }
})
