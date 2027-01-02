import test from 'node:test'
import assert from 'node:assert/strict'
import { glowOf, tintAlong, tintOfLamp, tintsOf } from '../src/breadboard/photo/tint.js'

const W = 120, H = 80, rgb = h => [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16))
function picture(paint) { const data = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) data.set([...paint(x, y), 255], (y * W + x) * 4); return { data, width: W, height: H } }
const near = (a, b, d) => rgb(a).every((v, k) => Math.abs(v - b[k]) <= d)

test('a wire has the colour of its coat, not of the black plug it ends in', () => {
  const frame = picture((x, y) => (Math.abs(y - 40) > 3 ? [240, 236, 220] : x < 40 ? [20, 20, 22] : [230, 180, 20])), line = Array.from({ length: 24 }, (_, k) => [k * 4 + 2, 40])
  assert.ok(near(tintAlong(frame, line, 45), [230, 180, 20], 4)); assert.equal(tintAlong(frame, line, 400), null)
})

test('a clear lamp has the colour of its glass, also with a bright spot on it', () => {
  const frame = picture((x, y) => { const d = Math.hypot(x - 60, y - 40); return d > 18 ? [240, 236, 220] : d < 6 ? [255, 250, 248] : [40, 190, 90] })
  assert.ok(near(tintOfLamp(frame, { at: [60, 40], size: 18 }), [40, 190, 90], 6)); assert.equal(tintOfLamp(frame, { at: [-500, 40], size: 18 }), null)
})

const PARTS = [{ id: 'in', type: 'wire', ends: ['pin:13', 'a1'] }, { id: 'out', type: 'wire', ends: ['b1', 'pin:GND'] }, { id: 'lamp', type: 'led', ends: ['c1', 'c2'] }]

test('each part gets its own colour; a wire that lies below another one is read where it is alone', () => {
  const frame = picture((x, y) => (x < 60 ? [200, 30, 30] : y < 40 ? [30, 30, 200] : [200, 30, 30])), way = to => Array.from({ length: 30 }, (_, k) => [k * 4, k < 15 ? 40 : 40 + (k - 15) * to])
  const tints = tintsOf(frame, { lineOf: part => way(part.id === 'in' ? 2 : -2), lamp: null }, PARTS, 4); assert.ok(near(tints.in, [200, 30, 30], 2)); assert.ok(near(tints.out, [30, 30, 200], 2))
})

test('a lamp shines in its own colour, a clear one white', () => {
  const [r, g, b] = glowOf('#2f8f4e'); assert.ok(g > 200 && g > 1.6 * r && g > 1.6 * b, `${[r, g, b]}`); const red = glowOf('#c02a22'); assert.ok(red[0] > 240 && red[1] < 110 && red[2] < 110, `${red}`)
  const clear = glowOf('#b9bcc0'); assert.ok(Math.min(...clear) > 200, `${clear}`); assert.deepEqual(glowOf(null), glowOf(undefined))
})

test('a lamp that was not found has no colour: it is pale, not red', () => {
  const frame = picture(() => [240, 20, 20]), led = { id: 'lamp', type: 'led', ends: ['d15', 'd16'] }, pale = tintsOf(frame, { lineOf: () => null, lamp: null }, [led], 20).lamp, c = [1, 3, 5].map(k => parseInt(pale.slice(k, k + 2), 16)); assert.ok(Math.max(...c) - Math.min(...c) < 30 && Math.min(...c) > 150, pale); assert.equal(tintsOf(frame, null, [led], 20).lamp, pale)
})

test('where nothing could be followed in the photo, no colour is made up and nothing breaks', () => {
  const frame = picture(() => [240, 236, 220]); for (const ways of [null, undefined, {}]) assert.ok(Object.entries(tintsOf(frame, ways, PARTS, 4)).every(([id, c]) => id === 'lamp' || !c)); assert.deepEqual(tintsOf(frame, null, [], 4), {})
})
