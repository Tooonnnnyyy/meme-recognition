import test from 'node:test'
import assert from 'node:assert/strict'
import { follower } from '../src/breadboard/photo/follow.js'
import { makeLens } from '../src/breadboard/photo/lens.js'
import { view } from './helpers/draw-board.js'

const W = 960, H = 540, lens = makeLens({ H: view({ pitch: 24 }), columns: 30, boardId: 'half', rails: null, width: W, height: H })
// A cut-out with parts painted as thick lines through points given in board units.
function cutWith(shapes) {
  const cut = new Uint8ClampedArray(W * H * 4), px = shapes.map(s => ({ r: s.r * 24, color: s.color || [90, 90, 90], points: s.points.map(([u, v]) => lens.at(u, v)) }))
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (const s of px) for (let k = 0; k + 1 < s.points.length; k++) {
    const [a, b] = [s.points[k], s.points[k + 1]], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)))
    if (Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy) <= s.r) cut.set([...s.color, 255], (y * W + x) * 4)
  }
  return cut
}
const off = (line, points) => Math.max(...line.map(([x, y]) => Math.min(...points.slice(0, -1).map((a, k) => { const [ax, ay] = lens.at(...a), [bx, by] = lens.at(...points[k + 1]), dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - ax - t * dx, y - ay - t * dy) })))) / 24

test('the line follows a bent resistor instead of cutting the corner', () => {
  const way = [[9, 9], [9, 12.5], [14, 12.5], [14, 9]], f = follower(cutWith([{ r: 0.14, points: way }, { r: 0.45, points: [[10.5, 12.5], [12.5, 12.5]] }]), W, H, lens)
  const line = f.lineOf({ type: 'resistor' }, 'c10', 'c15'); assert.ok(off(line, way) < 0.4, off(line, way).toFixed(2))
  const [a, b] = [lens.hole('c10'), lens.hole('c15')]; assert.ok(Math.hypot(line[0][0] - a[0], line[0][1] - a[1]) < 1); assert.ok(Math.hypot(line.at(-1)[0] - b[0], line.at(-1)[1] - b[1]) < 1)
})

test('the light is put on the head of the lamp, also when it leans over', () => {
  const head = [18.5, 4.5], f = follower(cutWith([{ r: 0.12, points: [[15, 8], head] }, { r: 0.12, points: [[16, 8], head] }, { r: 0.95, color: [200, 30, 30], points: [head, [head[0] + 0.4, head[1] - 0.4]] }]), W, H, lens)
  const { at, size } = f.lamp(['d16', 'd17']), want = lens.at(...head); assert.ok(Math.hypot(at[0] - want[0], at[1] - want[1]) < 0.7 * 24, `${at} ${want}`); assert.ok(size > 0.6 * 24 && size < 1.6 * 24)
  const line = f.lineOf({ type: 'led' }, 'd16', 'd17'); assert.ok(line.some(([x, y]) => Math.hypot(x - want[0], y - want[1]) < 0.8 * 24), 'the current goes through the head')
})

test('a wire is followed along its housing until it leaves the board', () => {
  const way = [[9, 9], [11, 13.5], [12, 17]], f = follower(cutWith([{ r: 0.5, points: way }]), W, H, lens), line = f.lineOf({ type: 'wire' }, 'c10', 'pin:GND')
  assert.ok(off(line, way) < 0.45, off(line, way).toFixed(2)); const far = line.at(-1), from = lens.hole('c10'); assert.ok(Math.hypot(far[0] - from[0], far[1] - from[1]) > 4 * 24, 'goes some way'); const back = f.lineOf({ type: 'wire' }, 'pin:13', 'c10'); assert.ok(Math.hypot(back.at(-1)[0] - from[0], back.at(-1)[1] - from[1]) < 1)
})

test('a resistor does not borrow the way of a wire that lies close to its leg', () => {
  const leg = [[9, 9], [9, 13], [13.6, 13], [14, 9]], wire = [[13, 8.6], [12.6, 13.2], [12, 17]], f = follower(cutWith([{ r: 0.13, color: [170, 170, 170], points: leg }, { r: 0.45, color: [60, 140, 190], points: [[10.4, 13], [12, 13]] }, { r: 0.5, color: [40, 40, 42], points: wire }]), W, H, lens)
  const ways = f.trace([{ id: 'resistor', type: 'resistor', ends: ['c10', 'c15'] }, { id: 'wire-2', type: 'wire', ends: ['pin:GND', 'c14'] }]), line = ways.lineOf({ id: 'resistor' }, 'c10', 'c15')
  assert.ok(off(line, leg) < 0.5, off(line, leg).toFixed(2)); assert.ok(off(ways.lineOf({ id: 'wire-2' }, 'c14', 'pin:GND'), wire) < 0.5); const back = ways.lineOf({ id: 'resistor' }, 'c15', 'c10'); assert.deepEqual(back[0], line.at(-1))
})

test('a wire is followed past something thick that touches it', () => {
  const wire = [[9, 9], [10.5, 14], [11, 18]], probe = [[9, 9], [7, 12]], f = follower(cutWith([{ r: 0.5, points: wire }, { r: 0.2, points: probe }, { r: 2.2, points: [[6, 14], [4, 18]] }]), W, H, lens), line = f.lineOf({ type: 'wire' }, 'c10', 'pin:GND'); assert.ok(off(line, wire) < 0.5, off(line, wire).toFixed(2))
})

test('two wires may cross, and a wire may cross a resistor', () => {
  const a = [[9, 9], [15, 15.2]], b = [[15, 9], [9, 15.2]], leg = [[13, 10], [13, 13.6], [20, 13.6], [20, 10]], f = follower(cutWith([{ r: 0.3, color: [200, 60, 50], points: a }, { r: 0.3, color: [40, 60, 180], points: b }, { r: 0.13, color: [170, 170, 170], points: leg }, { r: 0.45, color: [200, 180, 140], points: [[15.5, 13.6], [17.5, 13.6]] }]), W, H, lens)
  const ways = f.trace([{ id: 'w1', type: 'wire', ends: ['pin:13', 'c10'] }, { id: 'w2', type: 'wire', ends: ['pin:GND', 'c16'] }, { id: 'r', type: 'resistor', ends: ['b14', 'b21'] }]), far = (id, hole) => { const l = ways.lineOf({ id }, hole); return Math.hypot(l.at(-1)[0] - l[0][0], l.at(-1)[1] - l[0][1]) / 24 }
  assert.ok(off(ways.lineOf({ id: 'w1' }, 'c10'), a) < 0.6); assert.ok(off(ways.lineOf({ id: 'w2' }, 'c16'), b) < 0.6); assert.ok(far('w1', 'c10') > 6.5 && far('w2', 'c16') > 6.5, `${far('w1', 'c10')} ${far('w2', 'c16')}`); assert.ok(off(ways.lineOf({ id: 'r' }, 'b14'), leg) < 0.6)
})

test('the head of a lamp close to the camera is large, and still found', () => {
  const head = [17, 3], f = follower(cutWith([{ r: 0.12, points: [[15, 8], head] }, { r: 0.12, points: [[16, 8], head] }, { r: 1.6, color: [210, 40, 30], points: [head, [18, 1.6]] }]), W, H, lens), { at } = f.lamp(['d16', 'd17']), want = lens.at(17.5, 2.3)
  assert.ok(Math.hypot(at[0] - want[0], at[1] - want[1]) < 1.1 * 24, `${at} ${want}`)
})

test('a leg that is moved keeps its way, and only its last bit goes to the new hole', () => {
  const way = [[9, 9], [9, 12.5], [14, 12.5], [14, 9]], f = follower(cutWith([{ r: 0.14, points: way }, { r: 0.45, points: [[10.5, 12.5], [12.5, 12.5]] }]), W, H, lens), was = [{ id: 'resistor', type: 'resistor', ends: ['c10', 'c15'] }, { id: 'lamp', type: 'led', ends: ['d16', 'd17'] }], ways = f.trace(was)
  const line = ways.lineOf({ id: 'resistor', ends: ['c10', 'c16'] }, 'c10', 'c16'), end = lens.hole('c16'); assert.ok(Math.hypot(line.at(-1)[0] - end[0], line.at(-1)[1] - end[1]) < 1); assert.ok(off(line.slice(0, -3), way) < 0.5)
  const back = ways.lineOf({ id: 'resistor', ends: ['c10', 'c16'] }, 'c16', 'c10'); assert.deepEqual(back.at(-1), line[0]); assert.equal(ways.lineOf({ id: 'lamp', ends: ['d17', 'd16'] }, 'd17', 'd16'), null)
})

test('with nothing to follow it says so', () => { const f = follower(cutWith([]), W, H, lens); assert.equal(f.lineOf({ type: 'resistor' }, 'c10', 'c15'), null); assert.equal(f.lamp(['d16', 'd17']), null); assert.equal(f.lineOf({ type: 'wire' }, 'c10', 'pin:GND'), null) })
