import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { filmOf, fitPicture, measure, metalOf, piece } from '../src/breadboard/photo/film.js'
import { makeLens } from '../src/breadboard/photo/lens.js'
import { FRONT, frontStory } from '../src/breadboard/photo/front.js'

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
  const diff = Object.keys(FRONT.parts(false)).filter(k => JSON.stringify(FRONT.parts(false)[k]) !== JSON.stringify(FRONT.parts(true)[k])); assert.equal(diff.length, 1)
})

test('every traced wire ends in the hole it is said to be in', () => {
  const ends = { in: [null, 'a26'], resistor: ['e26', 'f26'], moved: ['e26', 'f27'], lamp: ['j26', 'j25'], out: ['f25', null] }
  for (const [name, holes] of Object.entries(ends)) holes.forEach((id, k) => { if (!id) return; const [x, y] = front.lines[name].at(k ? -1 : 0), [a, b] = lens.hole(id), p = front.boardId === 'full' ? lens.pitch(25, 5) : 0; assert.ok(Math.hypot(x - a, y - b) < p * 0.5, `${name} ${id} is ${(Math.hypot(x - a, y - b) / p).toFixed(2)} holes away`) })
})
