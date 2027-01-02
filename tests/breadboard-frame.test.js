import test from 'node:test'
import assert from 'node:assert/strict'
import { aroundAdvice, aroundBoard, aroundLegs, aroundModule, midOf, wider } from '../src/breadboard/photo/frame.js'
import { verdictOf } from '../src/breadboard/core/checkup.js'
import { makeLens } from '../src/breadboard/photo/lens.js'
import { moduleOn } from '../src/breadboard/photo/seat.js'
import { fitPicture } from '../src/breadboard/photo/film.js'
import { view } from './helpers/draw-board.js'

const lens = makeLens({ H: view({ tilt: 0.3 }), columns: 30, boardId: 'half', rails: null, width: 960, height: 540 }), SIZE = [960, 540]
const holds = (box, hole) => { const [x, y] = lens.hole(hole); return x > box.x && y > box.y && x < box.x + box.w && y < box.y + box.h }
const right = { signal: 'a10', 'resistor-1': 'c10', 'resistor-2': 'c15', long: 'd15', short: 'd16', ground: 'a16' }, advice = marks => aroundAdvice(lens, verdictOf(marks), marks)

test('nothing was marked: it shows where things are plugged in, and if that is not known either it stays where it is', () => {
  const none = Object.fromEntries(Object.keys(right).map(e => [e, null])), busy = { x: 100, y: 100, w: 300, h: 200 }
  assert.equal(aroundLegs(lens, none, null), null); assert.equal(aroundLegs(lens, {}, undefined), null); assert.deepEqual(aroundLegs(lens, none, busy), busy)
})

test('the answer shows every leg that was marked, and the parts that stick out around them', () => {
  const busy = { x: 100, y: 60, w: 400, h: 300 }, box = aroundLegs(lens, { ...right, ground: null }, busy); for (const hole of Object.values(right).slice(0, 5)) assert.ok(holds(box, hole), hole)
  assert.ok(box.x <= busy.x && box.y <= busy.y && box.x + box.w >= busy.x + busy.w && box.y + box.h >= busy.y + busy.h)
})

test('whoever compares every hole sees the board as large as the window allows, and nothing beside the photo', () => {
  const box = aroundBoard(lens, SIZE); for (const hole of ['a1', 'j1', 'a30', 'j30']) assert.ok(holds(box, hole), hole); assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.w <= SIZE[0] && box.y + box.h <= SIZE[1])
  const far = makeLens({ H: [8, 0, 900, 0, 8, 700, 0, 0, 1], columns: 63, boardId: 'full', rails: null, width: 1600, height: 1200 }), small = aroundBoard(far, [1600, 1200]); assert.ok(small.w < 65 * 8 && small.h < 21 * 8, `${small.w} x ${small.h}`)
  const cut = makeLens({ H: [30, 0, -300, 0, 30, 100, 0, 0, 1], columns: 63, boardId: 'full', rails: null, width: 800, height: 600 }), part = aroundBoard(cut, [800, 600]); assert.deepEqual([part.x, part.x + part.w], [0, 800])
})

test('on a long board full of other things only the legs count', () => {
  const H = [20, 0, 40, 0, 20, 100, 0, 0, 1], long = makeLens({ H, columns: 63, boardId: 'full', rails: null, width: 1400, height: 500 }), box = aroundLegs(long, right, { x: 30, y: 60, w: 1300, h: 300 })
  assert.ok(box.w < 30 * 20, `${box.w / 20} holes wide`); for (const hole of Object.values(right)) { const [x, y] = long.hole(hole); assert.ok(x > box.x + 40 && x < box.x + box.w - 40 && y > box.y && y < box.y + box.h) }
})

test('an advice is shown from close by: the leg, the hole it belongs in, and a few holes around them', () => {
  const marks = { ...right, 'resistor-2': 'c14' }, v = verdictOf(marks), box = advice(marks); assert.equal(v.step, 'move'); assert.ok(holds(box, v.from) && holds(box, v.to))
  const [far, near] = [aroundLegs(lens, marks, { x: 150, y: 80, w: 560, h: 360 }), box].map(b => fitPicture(SIZE, b, 390, 298, true).scale); assert.ok(near > 1.6 * far, `${(near / far).toFixed(2)} times as large on a phone`)
  // However far it is to carry, both ends are in the picture.
  const wide = { ...right, signal: 'a29' }, w = verdictOf(wide), all = advice(wide); assert.ok(holds(all, w.from) && holds(all, w.to))
})

test('a lamp to turn shows both its legs, a leg nobody could see the strip to look into', () => {
  const back = advice({ ...right, long: 'd16', short: 'd15' }); assert.ok(holds(back, 'd15') && holds(back, 'd16')); const one = advice({ ...right, long: 'd16', short: null, ground: 'a15', 'resistor-2': 'c14' }); assert.ok(one)
  const hidden = { ...right, ground: null }, look = verdictOf(hidden); assert.equal(look.kind, 'look'); assert.ok(holds(advice(hidden), look.hole))
})

test('where there is nothing to point at, it goes nowhere', () => {
  assert.equal(aroundAdvice(lens, verdictOf(right), right), null); assert.equal(aroundAdvice(lens, null, right), null)
  const blind = { ...right, 'resistor-2': null, long: null }; assert.equal(aroundAdvice(lens, verdictOf(blind), blind), null)
})

test('whoever looks for a socket sees a little more than the parts, and nothing beside the photo', () => {
  assert.deepEqual(wider({ x: 200, y: 150, w: 300, h: 100 }, 80, SIZE), { x: 120, y: 70, w: 460, h: 260 }); assert.deepEqual(wider({ x: 20, y: 30, w: 900, h: 500 }, 80, SIZE), { x: 0, y: 0, w: 960, h: 540 })
})

test('a module is shown with its plug and the holes beside it, and nothing much around that', () => {
  for (const seat of [{ kind: 'pico', u: 4, v: 2, dir: 1 }, { kind: 'nano', u: 20, v: 2, dir: -1 }, { kind: 'xiao', u: 9, v: 3, dir: 1 }]) {
    const plan = moduleOn(lens, { ...seat, high: 2 }), box = aroundModule(lens, plan), pitch = lens.pitch(15, 5); for (const [x, y] of [...plan.outline, ...plan.plug.shape]) assert.ok(x >= box.x && y >= box.y && x <= box.x + box.w && y <= box.y + box.h, `${seat.kind} ${x},${y}`)
    const ends = [seat.u, seat.u + seat.dir * (plan.pins.length / 2 - 1)].map(u => u + 1); for (const hole of ends.flatMap(n => [`a${n}`, `j${n}`])) assert.ok(holds(box, hole), `${seat.kind} ${hole}`)
    assert.ok(box.w < (plan.pins.length / 2 + 8) * pitch * 1.1, `${seat.kind}: ${(box.w / pitch).toFixed(1)} holes wide`)
  }
})

test('the name of a plug that the photo cuts off stands on the part that can be seen', () => {
  const plug = [[-60, 100], [40, 100], [40, 180], [-60, 180]]; assert.deepEqual(midOf(plug, [400, 300]), { at: [20, 140], share: 0.4 }); assert.deepEqual(midOf([[100, 100], [200, 100], [200, 180], [100, 180]], [400, 300]), { at: [150, 140], share: 1 })
  assert.equal(midOf([[-60, 100], [-10, 100], [-10, 180], [-60, 180]], [400, 300]), null); const { at: [x, y] } = midOf([[100, -40], [200, -20], [200, 60], [100, 40]], [400, 300]); assert.ok(x > 100 && x < 200 && y > 0 && y < 60)
})
