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

test('a wire and a resistor leg side by side in one strip: each keeps to itself', () => {
  const wire = [[6, 2], [6.6, 0.4], [7.4, -2.5], [8, -6]], leg = [[6, 3], [9, 5], [13, 8], [17, 10.4], [17.4, 9]], head = [14, 3]
  const f = follower(cutWith([{ r: 0.14, color: [176, 172, 160], points: leg }, { r: 0.42, color: [214, 180, 130], points: [[12.4, 7.6], [14.4, 8.9]] }, { r: 0.75, color: [32, 30, 34], points: [[6, 2], [6.6, -0.6]] }, { r: 0.75, color: [36, 34, 38], points: [[7.6, 1.6], [8.1, -1]] }, { r: 0.75, color: [36, 34, 38], points: [[5.2, 0.9], [5.6, -1]] }, { r: 0.3, color: [226, 50, 96], points: wire.slice(1) }, { r: 0.12, color: [170, 168, 160], points: [[12, 4], head, [14, 7]] }, { r: 0.9, color: [226, 30, 30], points: [head, [15, 2.4]] }]), W, H, lens)
  const ways = f.trace([{ id: 'w', type: 'wire', ends: ['pin:13', 'h7'] }, { id: 'r', type: 'resistor', ends: ['g7', 'c18'] }, { id: 'l', type: 'led', ends: ['f13', 'e15'] }]), w = ways.lineOf({ id: 'w' }, 'h7'), r = ways.lineOf({ id: 'r' }, 'g7')
  assert.ok(off(w, wire) < 0.6, `wire ${off(w, wire).toFixed(2)}`); assert.ok(r, 'the resistor is found'); assert.ok(off(r, leg) < 0.6, `resistor ${off(r, leg).toFixed(2)}`)
})

test('a resistor whose legs cannot be seen is not drawn along a wire that runs beside it', () => {
  const wire = [[20, 14.8], [13, 11], [4, 6.2], [0, 4]], f = follower(cutWith([{ r: 0.45, color: [34, 33, 36], points: wire }, { r: 0.42, color: [90, 160, 205], points: [[6.4, 8.3], [6.2, 9.8]] }]), W, H, lens)
  const ways = f.trace([{ id: 'w', type: 'wire', ends: ['pin:GND', 'B-16'] }, { id: 'r', type: 'resistor', ends: ['c11', 'a14'] }]); assert.equal(ways.lineOf({ id: 'r' }, 'c11'), null)
})

test('a wire that loops back is followed all the way to the edge', () => {
  const wire = [[20, 9], [12, 8], [8, 5], [8, 2], [12, 0], [20, -1], [31, -2.5]], f = follower(cutWith([{ r: 0.3, color: [200, 60, 50], points: wire }]), W, H, lens), line = f.trace([{ id: 'w', type: 'wire', ends: ['pin:13', 'c21'] }]).lineOf({ id: 'w' }, 'c21')
  assert.ok(off(line, wire) < 0.6, off(line, wire).toFixed(2)); const end = lens.at(29, -2.2); assert.ok(Math.hypot(line.at(-1)[0] - end[0], line.at(-1)[1] - end[1]) < 2.5 * 24, `ends at ${line.at(-1).map(Math.round)}, the edge is at ${end.map(Math.round)}`)
})

test('a shadow between its hole and the edge is not taken for the wire', () => {
  const railed = makeLens({ H: view({ pitch: 24 }), columns: 30, boardId: 'half', rails: { top: { near: 2.8, phase: 0, gap: 1, jump: 0, slant: 0, stretch: 0, plus: 'near', sign: 'seen', score: 0.9 }, bottom: null }, width: W, height: H }), from = railed.place('T-12'), wire = [from, [from[0] + 2, from[1] + 2], [from[0] + 8, from[1] + 4], [from[0] + 20, from[1] + 3]]
  const line = follower(cutWith([{ r: 0.34, color: [70, 70, 74], points: [from, [from[0] - 0.4, from[1] - 3]] }, { r: 0.28, color: RED, points: wire }]), W, H, railed).lineOf({ type: 'wire' }, 'T-12', 'pin:13'); assert.ok(reaches(line, wire[2]) < 0.6)
})

// As the cut-out is beside the board: nothing is cut out there, but the picture goes on.
function onTable(shapes, table) {
  const cut = cutWith(shapes); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const q = (y * W + x) * 4; if (!cut[q + 3]) cut.set([...table, 0], q); if (x > lens.at(30, 5)[0]) cut[q + 3] = 60 } return cut
}
// A jumper wire: a black housing over the hole, then the wire in its own colour.
const BLACK = [24, 24, 28], RED = [200, 30, 40], jumper = (color, housing, rest) => [{ r: 0.42, color: BLACK, points: housing }, { r: 0.28, color, points: [housing.at(-1), ...rest] }]
const reaches = (line, [u, v]) => { const [x, y] = lens.at(u, v); return Math.min(...line.map(p => Math.hypot(p[0] - x, p[1] - y))) / 24 }

test('a red wire in a black housing keeps to its own colour where a black wire stands right beside it', () => {
  const red = [[10, 9], [10.4, 5], [7, 0], [4, -7]], dark = [[11, 9], [11.2, 5], [15, 0], [19, -7]], f = follower(cutWith([...jumper(BLACK, dark.slice(0, 2), dark.slice(2)), ...jumper(RED, red.slice(0, 2), red.slice(2))]), W, H, lens)
  const pin = { id: 'in', type: 'wire', ends: ['pin:13', 'c11'] }, gnd = { id: 'out', type: 'wire', ends: ['c12', 'pin:GND'] }, { lineOf } = f.trace([pin, gnd]); assert.ok(off(lineOf(pin, 'c11', 'pin:13'), red) < 0.6, off(lineOf(pin, 'c11', 'pin:13'), red).toFixed(2)); assert.ok(off(lineOf(gnd, 'c12', 'pin:GND'), dark) < 0.6)
})

test('two wires are never led along one: the one that is lost beside it ends there, the other goes on', () => {
  // Of the first wire only the housing can be seen: the wire itself has the colour of the board.
  const stub = [[10, 9], [10.6, 5]], dark = [[12, 9], [11.8, 5], [15, 0], [19, -7]], f = follower(cutWith([...jumper(BLACK, dark.slice(0, 2), dark.slice(2)), { r: 0.42, color: BLACK, points: stub }]), W, H, lens)
  const pin = { id: 'in', type: 'wire', ends: ['pin:13', 'c11'] }, gnd = { id: 'out', type: 'wire', ends: ['c13', 'pin:GND'] }, { lineOf } = f.trace([pin, gnd]), a = lineOf(pin, 'c11', 'pin:13'), b = lineOf(gnd, 'c13', 'pin:GND'); assert.ok(off(b, dark) < 0.6 && reaches(b, [15, 0]) < 0.5, 'the black wire is followed'); assert.ok(!a || reaches(a, [15, 0]) > 2, 'the other one not along it')
})

test('where two wires cross at a flat angle, each goes on along its own colour, though the other one is easier to follow', () => {
  const red = [[4, 9], [8, 6.4], [14, 4.2], [20, 3.6], [31, 1]], dark = [[6, 1], [12, 3.4], [20, 4.6], [31, 8.5]]
  for (const [thin, thick] of [[red, dark], [dark, red]]) {
    const f = follower(cutWith([{ r: 0.2, color: thin === red ? RED : BLACK, points: thin }, { r: 0.4, color: thick === red ? RED : BLACK, points: thick }]), W, H, lens)
    for (const [hole, way] of [['c5', red], ['i7', dark]]) { const far = off(f.lineOf({ type: 'wire' }, hole, 'pin:13'), way); assert.ok(far < 0.6, `${hole}, ${thin === way ? 'the thin one' : 'the thick one'}: ${far.toFixed(2)}`) }
  }
})

test('a wire that is lost in the middle of the board ends there, instead of going on along another one', () => {
  const red = [[4, 9], [8, 6], [14, 4]], dark = [[14.5, 4], [20, 2], [24, -1]], f = follower(cutWith([...jumper(RED, red.slice(0, 2), red.slice(2)), { r: 0.28, color: BLACK, points: dark }]), W, H, lens)
  const line = f.lineOf({ type: 'wire' }, 'c5', 'pin:13'); assert.ok(reaches(line, [13, 4.3]) < 0.7, 'as far as it can be seen'); assert.ok(reaches(line, [18, 2.7]) > 1.5, 'and no further')
})

test('a wire that is black further up than a housing is long is a black wire, also where a red one runs along it', () => {
  const dark = [[4, 9], [10, 6], [14, 5], [20, 5.8], [24, 12]], red = [[11, 4.9], [14, 4.5], [20, 5.2], [24.8, 12]], f = follower(cutWith([{ r: 0.2, color: BLACK, points: dark }, { r: 0.4, color: RED, points: red }]), W, H, lens), far = off(f.lineOf({ type: 'wire' }, 'c5', 'pin:GND'), dark); assert.ok(far < 0.5, far.toFixed(2))
})

test('a wire that leaves the board right beside its hole is followed too', () => {
  const railed = makeLens({ H: view({ pitch: 24 }), columns: 30, boardId: 'half', rails: { top: { near: 2.8, phase: 0, gap: 1, jump: 0, slant: 0, stretch: 0, plus: 'near', sign: 'seen', score: 0.9 }, bottom: null }, width: W, height: H }), from = railed.place('T-12'), way = [from, [from[0] + 0.4, from[1] - 1], [from[0] + 2, from[1] - 3.2]]
  const line = follower(cutWith([{ r: 0.28, color: RED, points: way }]), W, H, railed).lineOf({ type: 'wire' }, 'T-12', 'pin:13'); assert.ok(line, 'it is found'); assert.ok(off(line, way) < 0.6)
})

test('beside the board a wire is followed by its colour, and not along a table that looks the same', () => {
  const wire = [[24, 9], [27, 7], [30, 6], [32, 4.4], [33.6, 4]], shape = [{ r: 0.3, color: [200, 60, 50], points: wire }], trace = table => follower(onTable(shape, table), W, H, lens).trace([{ id: 'w', type: 'wire', ends: ['pin:13', 'c25'] }]).lineOf({ id: 'w' }, 'c25')
  const line = trace([206, 204, 198]); assert.ok(off(line, wire) < 0.5, off(line, wire).toFixed(2)); const end = lens.at(33, 4.1); assert.ok(Math.hypot(line.at(-1)[0] - end[0], line.at(-1)[1] - end[1]) < 1.2 * 24, `ends at ${line.at(-1).map(Math.round)}, seen until ${end.map(Math.round)}`)
  const lost = trace([200, 60, 50]), edge = lens.at(30, 6); assert.ok(Math.hypot(lost.at(-1)[0] - edge[0], lost.at(-1)[1] - edge[1]) < 2 * 24, `goes on to ${lost.at(-1).map(Math.round)}`)
})

test('two wires that run side by side over the edge of the board and cross beside it do not end in one place', () => {
  const a = { id: 'in', type: 'wire', ends: ['pin:13', 'c17'] }, b = { id: 'out', type: 'wire', ends: ['i11', 'pin:GND'] }
  // ours: how thick the orange one is, other: the red one, gap: between their middles, over: where they cross, both: each can be followed to its own end.
  for (const [ours, other, gap, over, top, both] of [[0.3, 0.3, 0.1, 30.5, 0, true], [0.3, 0.3, 0.1, 31.5, 1, true], [0.3, 0.5, 0.1, 31.5, 1, false], [0.5, 0.3, 0.1, 31.5, 0, false]]) {
    const orange = [[16, 9], [19, 6.6], [25, 4.9 + gap / 2], [over - 1, 4.3 + gap / 2], [over + 0.5, 3.6], [34.2, 1]], red = [[10, 2], [17, 3.3], [25, 4.5 - gap / 2], [over - 1, 4.3 - gap / 2], [over + 0.5, 4.9], [34.2, 7.4]], shapes = [{ r: ours, color: [205, 112, 44], points: orange }, { r: other, color: [122, 36, 46], points: red }]
    const { lineOf } = follower(onTable(top ? shapes : shapes.reverse(), [206, 204, 198]), W, H, lens).trace([a, b]), p = lineOf(a, 'c17', 'pin:13'), q = lineOf(b, 'i11', 'pin:GND'), name = `${ours} beside ${other}, crossing at ${over}`
    assert.ok(Math.hypot(p.at(-1)[0] - q.at(-1)[0], p.at(-1)[1] - q.at(-1)[1]) > 24, `${name}: both in one place`); if (both) { assert.ok(reaches([p.at(-1)], orange.at(-1)) < 1.5, `${name}: the orange one`); assert.ok(reaches([q.at(-1)], red.at(-1)) < 1.5, `${name}: the red one`) }
  }
})

test('the line through a resistor runs through the middle of its body', () => {
  const way = [[9, 9], [10.2, 12.1], [14.4, 12.1], [15.4, 9]], f = follower(cutWith([{ r: 0.13, color: [170, 168, 160], points: way }, { r: 0.6, color: [214, 180, 130], points: [[10.8, 12.6], [13.8, 12.6]] }]), W, H, lens), line = f.trace([{ id: 'r', type: 'resistor', ends: ['c10', 'c16'] }]).lineOf({ id: 'r' }, 'c10')
  for (const u of [11.6, 12.3, 13]) { const [x] = lens.at(u, 12.6), near = line.reduce((a, b) => (Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a)); assert.ok(Math.abs(near[1] - lens.at(u, 12.6)[1]) < 0.22 * 24, `${u}: ${((near[1] - lens.at(u, 12.6)[1]) / 24).toFixed(2)}`) }
})

test('with nothing to follow it says so', () => { const f = follower(cutWith([]), W, H, lens); assert.equal(f.lineOf({ type: 'resistor' }, 'c10', 'c15'), null); assert.equal(f.lamp(['d16', 'd17']), null); assert.equal(f.lineOf({ type: 'wire' }, 'c10', 'pin:GND'), null) })
