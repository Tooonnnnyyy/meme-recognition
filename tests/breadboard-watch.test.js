import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { Watcher, viewAngles } from '../src/breadboard/vision/watch.js'
import { Understander } from '../src/breadboard/vision/understand.js'
import { decodeModel } from '../src/breadboard/vision/reader.js'
import { lesson } from '../src/breadboard/core/lessons.js'
import { drawBoard, view } from './helpers/draw-board.js'

const model = decodeModel(JSON.parse(fs.readFileSync(new URL('../src/breadboard/vision/reader-model.json', import.meta.url), 'utf8')))
const shot = opt => drawBoard({ width: 960, height: 540, H: view({ pitch: 24, ...opt }) })

test('a still board is found, flattened and handed over for reading', () => {
  const w = new Watcher(); let look = null
  for (let k = 0; k < 3; k++) look = w.look(shot({ angle: 0.1 }), { read: true })
  assert.equal(look.boardId, 'half'); assert.equal(look.columns, 30); assert.ok(look.steady)
  assert.equal(look.sheets.strip.x.length, 32 * 16 * 14 * 16 * 4); assert.ok(look.sheets.top && look.sheets.bottom)
  assert.equal(look.place, undefined, 'only plain data goes to the other worker'); structuredClone(look)
})

test('a board in quick motion is followed but not read', () => {
  const w = new Watcher(); for (let k = 0; k < 2; k++) w.look(shot({ dx: 0 }), { read: true })
  const look = w.look(shot({ dx: 9 }), { read: true }); assert.ok(look); assert.equal(look.steady, false); assert.equal(look.sheets, undefined)
})

test('no board: nothing to say', () => { const w = new Watcher(); assert.equal(w.look({ data: new Uint8ClampedArray(320 * 200 * 4).fill(120), width: 320, height: 200 }, { read: true }), null) })

test('the view angles say from where the camera looks', () => {
  const straight = viewAngles(view({ pitch: 24 }), 30, 960, 540); assert.ok(Math.hypot(...straight) < 3, straight.join())
  const tilted = viewAngles(view({ pitch: 24, tilt: 0.5 }), 30, 960, 540); assert.ok(Math.abs(tilted[0] - straight[0]) > 8, tilted.join())
})

test('an empty board is read as empty, and the lesson lists what is missing', () => {
  const w = new Watcher(), u = new Understander(model); let look
  for (let k = 0; k < 2; k++) look = w.look(shot({}), { read: true })
  u.take(look); const a = u.answer(lesson('first-light'))
  assert.deepEqual(a.parts, []); assert.equal(a.works, false); assert.deepEqual(a.missing.map(m => `${m.count} ${m.type}`).sort(), ['1 led', '1 resistor', '2 wire'])
})

test('a new frame of reference starts from nothing', () => {
  const u = new Understander(model), w = new Watcher(); let look; for (let k = 0; k < 2; k++) look = w.look(shot({}), { read: true })
  u.take(look); assert.equal(u.looks, 1); u.take({ ...look, generation: look.generation + 1 }); assert.equal(u.looks, 1); u.take({ ...look, generation: look.generation + 1 }); assert.equal(u.looks, 2)
})
