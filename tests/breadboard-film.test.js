import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { filmOf, fitPicture, measure, metalOf, piece, zoomPicture } from '../src/breadboard/photo/film.js'
import { makeLens } from '../src/breadboard/photo/lens.js'
import { FRONT, frontStory } from '../src/breadboard/photo/front.js'
import { PhotoView } from '../src/breadboard/photo/view.js'

const front = JSON.parse(readFileSync(new URL('../src/breadboard/photo/front/front.json', import.meta.url))), lens = makeLens(front)
const inside = (p, [x, y]) => { let s = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) s = !s; return s }

test('on film plain plastic is dark and the rims of the holes stand out', () => {
  const w = 60, h = 40, data = new Uint8ClampedArray(w * h * 4).fill(255); for (let y = 15; y < 25; y++) for (let x = 25; x < 35; x++) data.set([40, 40, 40, 255], (y * w + x) * 4)
  const film = filmOf(data, w, h, 6), light = (x, y) => film[(y * w + x) * 4 + 1]
  assert.equal(film.length, data.length); assert.ok(light(5, 5) < 90, `plastic ${light(5, 5)}`); assert.ok(light(23, 20) > light(5, 5) + 15, `rim ${light(23, 20)}`); assert.equal(film[3], 255)
})

test('the metal lies under its own five holes and not under the next row', () => {
  for (const [id, mine, others] of [['f26', ['f26', 'h26', 'j26'], ['f27', 'j25', 'e26']], ['c30', ['a30', 'e30'], ['a31', 'f30']]]) {
    const { outline } = metalOf(lens, front.boardId, id)
    for (const hole of mine) assert.ok(inside(outline, lens.hole(hole, 0.45)), `${id} holds ${hole}`)
    for (const hole of others) assert.ok(!inside(outline, lens.hole(hole, 0.45)), `${id} leaves out ${hole}`)
  }
  assert.ok(metalOf(lens, front.boardId, 'T+4').outline.length > 20, 'a power rail is one long piece')
})

test('a piece of a path has the length asked for and starts where the last one stopped', () => {
  const path = measure([[0, 0], [30, 0], [30, 40]]); assert.equal(path.total, 70)
  const a = piece(path, 0, 40), b = piece(path, 40, 200); assert.deepEqual(a.at(-1), [30, 10]); assert.deepEqual(b[0], [30, 10]); assert.deepEqual(b.at(-1), [30, 40]); assert.deepEqual(piece(path, 10, 10).length, 0)
})

test('the part that matters always stays in view, whatever the shape of the window', () => {
  const size = [1575, 1237], keep = { x: 150, y: 262, w: 1209, h: 647 }
  for (const [w, h] of [[720, 650], [390, 290], [960, 850], [390, 420], [1400, 500]]) {
    const f = fitPicture(size, keep, w, h); assert.ok(f.x <= 0.01 && f.y <= 0.01 && f.x + size[0] * f.scale >= w - 0.01 && f.y + size[1] * f.scale >= h - 0.01, `no empty edge at ${w}x${h}`)
    if (w / h > 1 && w / h < 2.2) assert.ok(keep.x * f.scale + f.x >= -1 && (keep.x + keep.w) * f.scale + f.x <= w + 1 && keep.y * f.scale + f.y >= -1 && (keep.y + keep.h) * f.scale + f.y <= h + 1, `parts in view at ${w}x${h}`)
  }
})

test('one hole decides which lamp lights up in the two front photos', () => {
  const good = frontStory(lens, front, false), bad = frontStory(lens, front, true)
  assert.equal(good.lit, true); assert.equal(bad.lit, false); assert.equal(bad.stopsAt, 'f27'); assert.deepEqual(bad.fix, { from: 'f27', to: 'f26' })
  const a = FRONT.parts(false), b = FRONT.parts(true), diff = Object.keys(a).filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k])); assert.deepEqual(diff, ['resistor'])
})

test('every traced wire ends in the hole it is said to be in', () => {
  const ends = { in: [null, 'a26'], resistor: ['e26', 'f26'], moved: ['e26', 'f27'], lamp: ['j26', 'j25'], out: ['f25', null] }
  for (const [name, holes] of Object.entries(ends)) holes.forEach((id, k) => { if (!id) return; const [x, y] = front.lines[name].at(k ? -1 : 0), [a, b] = lens.hole(id), p = front.boardId === 'full' ? lens.pitch(25, 5) : 0; assert.ok(Math.hypot(x - a, y - b) < p * 0.5, `${name} ${id} is ${(Math.hypot(x - a, y - b) / p).toFixed(2)} holes away`) })
})

test('a picture that must be seen whole may leave a margin, and stays in the middle', () => {
  const tall = fitPicture([1600, 1200], { x: 100, y: 100, w: 1400, h: 1000 }, 390, 540, true); assert.ok(Math.abs(tall.scale - 390 / 1400) < 1e-9); assert.ok(Math.abs(tall.y - (540 - 1200 * tall.scale) / 2) < 1e-9)
  const [left, right] = [100, 1500].map(x => x * tall.scale + tall.x); assert.ok(left >= -1e-9 && right <= 390 + 1e-9)
})

test('zooming keeps the point under the finger, and never loses the picture', () => {
  const size = [1600, 1200], room = [800, 600], start = fitPicture(size, { x: 0, y: 0, w: 1600, h: 1200 }, ...room, true), near = zoomPicture(start, size, room, 2, [200, 150]), at = f => [(200 - f.x) / f.scale, (150 - f.y) / f.scale]
  at(start).forEach((v, k) => assert.ok(Math.abs(v - at(near)[k]) < 1e-6)); assert.equal(near.scale, 1)
  const far = zoomPicture(near, size, room, 0.01, [0, 0]); assert.ok(far.scale >= 0.5 - 1e-9); const pulled = zoomPicture(near, size, room, 1, [0, 0], [9999, 9999]); assert.ok(pulled.x <= 400 && pulled.y <= 300)
  assert.ok(zoomPicture(near, size, room, 1000, [0, 0]).scale <= 6)
})

test('a press ends the glide at once and says how far the photo under it still had to go', () => {
  globalThis.requestAnimationFrame ??= () => 0
  const size = [1600, 1200], all = { x: 0, y: 0, w: 1600, h: 1200 }, part = { x: 200, y: 300, w: 400, h: 300 }, v = new PhotoView({ getContext: () => null }, { lens: null, size, keep: all, whole: true }); v.css = [800, 600]; v.fit = fitPicture(size, all, 800, 600, true)
  v.approach(part); assert.ok(v.arrive([100, 100]) > 100, 'another piece of the photo lies there now'); assert.deepEqual(v.fit, fitPicture(size, part, 800, 600, true)); assert.equal(v.arrive([100, 100]), 0, 'it stands still')
  v.approach(part); assert.equal(v.arrive([100, 100]), 0, 'it had nowhere to go, so the press counts')
})
