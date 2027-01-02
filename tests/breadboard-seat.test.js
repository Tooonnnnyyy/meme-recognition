import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as seats from '../src/breadboard/photo/seat.js'
import { foundBy } from '../src/breadboard/photo/read.js'
import { MODULES, pinsOf, startsOf } from '../src/breadboard/core/modules.js'
import { BOARDS, ROW_V } from '../src/breadboard/core/board.js'
import { drawBoard, lookAt } from './helpers/draw-board.js'
import { coverAt, moduleOver } from './helpers/draw-module.js'

const { clearIn, freeSeen, leadTo, moduleIn, moduleOn, pinUnder, seatOf, seatBetween, showsSocket, turnedSeat } = seats
const size = { width: 1200, height: 760 }
function scene(seat, look = {}, more = {}) {
  const view = { boardId: 'half', pitch: 27, ...size, ...look }, H = lookAt(view), { columns } = BOARDS[view.boardId]
  // rest: what was cut off the other sides of the photo. The board then is not where the camera looked at.
  const [w, h] = more.rest || [0, 0], paper = { width: size.width + w, height: size.height + h }
  const frame = drawBoard({ boardId: view.boardId, ...paper, H, covered: seat ? moduleOver(view, seat, more) : undefined }), found = foundBy({ H, columns, boardId: view.boardId, rails: null, ...paper, warp: null }, true)
  // A finger on the socket: somewhere near the edge of the module, a bit off.
  const tap = seat && found.lens.at(seat.u - seat.dir * (MODULES[seat.kind].usb + 0.4), seat.v + MODULES[seat.kind].gap / 2 + 0.6, -2)
  return { frame, found, tap }
}
const same = (got, seat, text) => { assert.ok(got, `${text}: nothing found`); assert.deepEqual({ kind: got.kind, u: got.u, v: got.v, dir: got.dir }, seat, text) }

test('one tap on the socket, and the module is found on the very holes it stands in', () => {
  for (const seat of [{ kind: 'pico', u: 0, v: 2, dir: 1 }, { kind: 'pico', u: 4, v: 2, dir: 1 }, { kind: 'pico', u: 29, v: 2, dir: -1 }, { kind: 'pico', u: 23, v: 3, dir: -1 }, { kind: 'xiao', u: 0, v: 3, dir: 1 }, { kind: 'xiao', u: 12, v: 2, dir: -1 }, { kind: 'nano', u: 1, v: 2, dir: 1 }]) {
    const { frame, found, tap } = scene(seat); same(seatOf(frame, found, seat.kind, tap), seat, JSON.stringify(seat))
  }
})

test('a tap anywhere on the half with the socket, or on its cable, will do', () => {
  const out = []; for (const seat of [{ kind: 'pico', u: 4, v: 2, dir: 1 }, { kind: 'pico', u: 27, v: 2, dir: -1 }, { kind: 'xiao', u: 12, v: 3, dir: 1 }, { kind: 'nano', u: 6, v: 2, dir: 1 }]) for (const look of [{}, { slant: 40, side: 90, pitch: 25 }]) {
    const { frame, found } = scene(seat, look, { cable: true }), { gap } = MODULES[seat.kind], half = (MODULES[seat.kind].left.length - 1) / 2, at = ([along, across]) => seatOf(frame, found, seat.kind, found.lens.at(seat.u + seat.dir * along, seat.v + gap / 2 + across, -1.5)), best = at([0, 0])
    assert.ok(best?.dir === seat.dir && best.v === seat.v && startsOf(best, found.columns).some(s => s.u === seat.u))
    for (const spot of [[-4.5, 0], [half * 0.5, 0], [half * 0.5, -gap / 2], [half * 0.85, 1.5]]) { const got = at(spot); if (!got || got.dir !== best.dir || Math.hypot(got.spot.p - best.spot.p, got.spot.q - best.spot.q) > 0.15) out.push(`${JSON.stringify(seat)} ${look.slant || 0} at ${spot}: ${got ? `${got.spot.p},${got.spot.q},${got.dir}` : 'nothing'}`) }
  }
  assert.deepEqual(out, [])
})

test('the photo shows by the holes beyond its ends which way round a module lies', () => {
  const pico = { kind: 'pico', u: 5, v: 2, dir: 1 }, first = { kind: 'xiao', u: 0, v: 3, dir: 1 }, last = { kind: 'nano', u: 29, v: 2, dir: -1 }, shows = (seat, more) => { const { frame, found } = scene(seat, { slant: 25, side: 90 }, more); return [0, 1].map(end => { const { gap, left } = MODULES[seat.kind], got = seatOf(frame, found, seat.kind, found.lens.at(seat.u + seat.dir * end * (left.length - 1), seat.v + gap / 2, -1.5)); assert.equal(got.dir, end ? -seat.dir : seat.dir); return showsSocket(frame, found, got) }) }
  // A cable lies over the holes beyond the socket; at the end of the board there are none.
  assert.deepEqual(shows(pico, { cable: true }), [true, false]); assert.deepEqual(shows(first), [true, false]); assert.deepEqual(shows(last), [true, false])
  // No cable, and holes on both sides: the photo does not tell, and then it must not seem so.
  assert.deepEqual(shows(pico), [false, false])
})

test('a module is found although nobody has touched it: which one it is, and where its socket is', () => {
  const out = []; for (const [seat, look] of [[{ kind: 'pico', u: 4, v: 2, dir: 1 }, {}], [{ kind: 'pico', u: 29, v: 2, dir: -1 }, { slant: 30, side: 60 }], [{ kind: 'pico', u: 40, v: 3, dir: 1 }, { boardId: 'full', pitch: 17 }], [{ kind: 'nano', u: 0, v: 2, dir: 1 }, { slant: 25, side: 200 }], [{ kind: 'nano', u: 20, v: 3, dir: -1 }, {}], [{ kind: 'xiao', u: 0, v: 3, dir: 1 }, { slant: 35, side: 300 }], [{ kind: 'xiao', u: 21, v: 2, dir: -1 }, { pitch: 22 }]]) {
    const { frame, found } = scene(seat, look, { cable: true }), got = moduleIn(frame, found), at = got && seatOf(frame, found, got.kind, got.at)
    if (got?.kind !== seat.kind || at?.dir !== seat.dir || at.v !== seat.v || !startsOf(at, found.columns).some(s => s.u === seat.u)) out.push(`${JSON.stringify(seat)} ${JSON.stringify(look)}: ${JSON.stringify(got)} ${JSON.stringify(at)}`)
  }
  assert.deepEqual(out, [])
})

test('a board without one of these modules has none', () => {
  // Nothing at all, a chip, a plain card over the middle, and a longer board with pins of its own.
  for (const covered of [undefined, (u, v) => (u > 5.6 && u < 13.4 && v > 3.7 && v < 7.3 ? [24, 24, 26] : null), (u, v) => (u > 3 && u < 21 && v > 1.4 && v < 9.8 ? [30, 90, 60] : null)]) {
    const view = { boardId: 'half', pitch: 27, ...size }, H = lookAt(view), frame = drawBoard({ boardId: 'half', ...size, H, covered }), found = foundBy({ H, columns: 30, boardId: 'half', rails: null, ...size, warp: null }, true); assert.equal(moduleIn(frame, found), null)
  }
})

test('a module that was touched at the wrong end is turned round where it lies', () => {
  for (const seat of [{ kind: 'pico', u: 5, v: 2, dir: 1 }, { kind: 'xiao', u: 12, v: 3, dir: -1 }, { kind: 'nano', u: 15, v: 2, dir: -1 }]) {
    const { frame, found } = scene(seat, { slant: 20, side: 60, pitch: 26 }, { cable: true }), { gap, left } = MODULES[seat.kind], wrong = seatOf(frame, found, seat.kind, found.lens.at(seat.u + seat.dir * (left.length - 1), seat.v + gap / 2, -1.5)); assert.equal(wrong.dir, -seat.dir)
    const right = turnedSeat(frame, found, wrong); same(right, seat, seat.kind); same(turnedSeat(frame, found, right), { kind: wrong.kind, u: wrong.u, v: wrong.v, dir: wrong.dir }, `${seat.kind}, and back again`)
  }
})

// How far the names stand beside the pins they belong to, in holes, at most (a ring reaches 0.34); and whether the right row
// is asked about.
function besides(seat, look, more) {
  const { frame, found, tap } = scene(seat, look, more), got = seatOf(frame, found, seat.kind, tap); if (!got) return [Infinity, false]
  const n = pinsOf(seat).length / 2, at = pinsOf(seat).map(({ name, hole }, i) => [name, found.lens.at(...coverAt(look, hole.slice(1) - 1, ROW_V[hole[0]], (more.high ?? 1.5) + (more.rise || 0) * (i % n) / (n - 1)))]), plan = moduleOn(found.lens, got)
  return [Math.max(...plan.pins.map(({ name, at: [x, y], hole }, i) => { const [p, q] = at[i][1]; assert.equal(at[i][0], name); return Math.hypot(x - p, y - q) / found.lens.pitch(hole.slice(1) - 1, 5.5) })), startsOf(got, found.columns).some(s => s.u === seat.u) && got.dir === seat.dir]
}

test('the names stand on the pins also where part of the photo was cut off, and the camera is not where it seems', () => {
  const pico = { kind: 'pico', u: 3, v: 2, dir: 1 }, xiao = { kind: 'xiao', u: 12, v: 3, dir: -1 }, out = []
  for (const seat of [pico, xiao]) for (const [look, rest] of [[{ slant: 30, side: 0 }, [0, 0]], [{ slant: 30, side: 0 }, [700, 0]], [{ slant: 30, side: 0 }, [0, 600]], [{ slant: 30, side: 180 }, [0, 600]], [{ slant: 35, side: 90 }, [700, 300]], [{ slant: 35, side: 270, turn: 10 }, [700, 300]], [{ slant: 20, side: 45, away: 28 }, [500, 400]]]) {
    const [far, asked] = besides(seat, { pitch: 25, ...look }, { high: 1.7, rest }); if (!(far < 0.3) || !asked) out.push(`${seat.kind} ${JSON.stringify(look)} ${rest}: ${far.toFixed(2)} holes${asked ? '' : ', and the right row is not asked about'}`)
  }
  assert.deepEqual(out, [])
})

test('also from far to the side, where the module is seen several rows beside its holes', () => {
  for (const seat of [{ kind: 'pico', u: 5, v: 2, dir: 1 }, { kind: 'xiao', u: 15, v: 3, dir: -1 }]) for (const side of [0, 90, 180, 270]) { const [far, asked] = besides(seat, { pitch: 30, slant: 62, side }, { high: 2.4 }); assert.ok(far < 0.34 && asked, `${seat.kind} from ${side}: ${far.toFixed(2)} holes beside${asked ? '' : ', wrong rows'}`) }
})

test('a module that is pushed in less at one end than at the other', () => {
  const out = []; for (const seat of [{ kind: 'pico', u: 3, v: 2, dir: 1 }, { kind: 'pico', u: 26, v: 2, dir: -1 }]) for (const rise of [-0.9, 1.3]) for (const side of [90, 270]) { const [far, asked] = besides(seat, { pitch: 25, slant: 35, side }, { high: 2, rise }); if (!(far < 0.25) || !asked) out.push(`${seat.dir} ${rise} from ${side}: ${far.toFixed(2)} holes beside${asked ? '' : ', wrong rows'}`) }
  assert.deepEqual(out, [])
})

test('what stands beside the ends of a module is not taken for two more pins, and the names do not slide along', () => {
  // Brown solder and something white one pin beyond either end: the comb fits there too, a little too long or half a pin on.
  const seat = { kind: 'pico', u: 24, v: 2, dir: -1 }, white = [240, 240, 236], legs = [-1, 20].flatMap(k => [0, 7].map(c => [[seat.u - k, seat.v + c], white])), [far, asked] = besides(seat, { slant: 12, side: 30 }, { metal: [120, 90, 60], legs })
  assert.ok(far < 0.25 && asked, `${far.toFixed(2)} holes beside${asked ? '' : ', wrong rows'}`)
})

test('the open holes beside a module are not taken for its pins', () => {
  // A dark module whose solder hardly shows: the dark holes that run along its sides, as far apart as its pins, show much more.
  for (const seat of [{ kind: 'nano', u: 0, v: 2, dir: 1 }, { kind: 'xiao', u: 3, v: 2, dir: 1 }]) for (const side of [0, 180]) { const [far, asked] = besides(seat, { pitch: 25, slant: 15, side }, { high: 2.2, paint: [44, 40, 66], metal: [58, 52, 78] }); assert.ok(far < 0.3 && asked, `${seat.kind} from ${side}: ${far.toFixed(2)} holes beside`) }
})

test('seen from the side a module hides other holes than its own, and its own are found all the same', () => {
  for (const seat of [{ kind: 'pico', u: 3, v: 2, dir: 1 }, { kind: 'xiao', u: 12, v: 3, dir: -1 }]) for (const side of [0, 90, 180, 270]) {
    const { frame, found, tap } = scene(seat, { slant: 35, side, turn: 12, pitch: 25 }); same(seatOf(frame, found, seat.kind, tap), seat, `${seat.kind} from ${side}`)
  }
})

test('a module that is not pressed in all the way stands higher, and still in the same holes', () => {
  const seat = { kind: 'pico', u: 5, v: 2, dir: 1 }; for (const high of [1.3, 1.6, 2.4]) { const { frame, found, tap } = scene(seat, { slant: 25, side: 20 }, { high }); same(seatOf(frame, found, 'pico', tap), seat, `${high} holes high`) }
})

test('where no module stands none is found, whatever was tapped', () => {
  const { frame, found } = scene(null); for (const kind of ['pico', 'xiao', 'nano']) for (const u of [0, 8, 20, 29]) assert.equal(seatOf(frame, found, kind, found.lens.at(u, 5.5, -2)), null, `${kind} at ${u}`)
  // Nor beside the board.
  assert.equal(seatOf(frame, found, 'pico', [5, 5]), null)
})

test('a module that lies beyond the end of the board stands in no holes, and nothing is claimed about it', () => {
  for (const seat of [{ kind: 'xiao', u: 36, v: 2, dir: 1 }, { kind: 'xiao', u: -7, v: 2, dir: -1 }]) { const { frame, found, tap } = scene(seat, { pitch: 22 }); assert.equal(seatOf(frame, found, 'xiao', tap), null) }
})

// Somebody touches the corner pin beside the socket and the last one on the same side, a good bit off; from: 0 for the left
// side, 1 for the right one, seen with the socket up. What comes out: how far the names then stand beside their pins.
function touched(seat, look, { from = 0, slip = [[0.3, -0.25], [-0.25, 0.3]], ...more } = {}) {
  const { frame, found } = scene(seat, look, more), all = pinsOf(seat), n = all.length / 2, top = ({ hole }) => coverAt({ boardId: 'half', ...look }, hole.slice(1) - 1, ROW_V[hole[0]], more.high ?? 1.5), taps = [0, n - 1].map((k, i) => { const [u, v] = top(all[from * n + k]); return found.lens.at(u + slip[i][0], v + slip[i][1]) })
  const got = seatBetween(frame, found, seat.kind, taps); if (!got) return { got }
  const plan = moduleOn(found.lens, got); return { got, asked: startsOf(got, found.columns).some(s => s.u === seat.u) && got.dir === seat.dir && Math.abs(got.v - seat.v) < 2, far: Math.max(...plan.pins.map(({ name, at: [x, y] }, i) => { const [p, q] = found.lens.at(...top(all[i])); assert.equal(all[i].name, name); return Math.hypot(x - p, y - q) / found.lens.pitch(all[i].hole.slice(1) - 1, 5.5) })) }
}

test('where the picture does not tell, two taps on the corner pins put the names there', () => {
  // A white module on a white board, with hardly any solder to be seen: one tap on the socket finds nothing that can be trusted.
  const pale = { paint: [226, 226, 222], metal: [214, 214, 210] }
  for (const seat of [{ kind: 'pico', u: 4, v: 2, dir: 1 }, { kind: 'pico', u: 24, v: 2, dir: -1 }, { kind: 'xiao', u: 9, v: 2, dir: 1 }]) for (const look of [{}, { slant: 30, side: 90, pitch: 26 }]) {
    const { got, far, asked } = touched(seat, look, pale); assert.ok(got && far < 0.5 && asked, `${seat.kind} ${seat.dir}: ${got ? `${far.toFixed(2)} holes beside${asked ? '' : ', wrong rows'}` : 'nothing'}`)
  }
})

test('the taps may be a little off: the names still stand on the pins, whichever side was touched', () => {
  for (const seat of [{ kind: 'pico', u: 4, v: 2, dir: 1 }, { kind: 'nano', u: 20, v: 2, dir: -1 }, { kind: 'xiao', u: 9, v: 3, dir: 1 }]) for (const from of [0, 1]) { const { got, far, asked } = touched(seat, { slant: 20, side: 30, pitch: 26 }, { from }); assert.ok(got && far < 0.25 && asked, `${seat.kind} side ${from}: ${got ? `${far.toFixed(2)} holes beside${asked ? '' : ', wrong rows'}` : 'nothing'}`) }
})

test('whoever taps the pin before the last one, or the second instead of the first, gets the names on the right pins all the same', () => {
  const look = { slant: 20, side: 30, pitch: 26 }
  for (const seat of [{ kind: 'pico', u: 4, v: 2, dir: 1 }, { kind: 'nano', u: 20, v: 2, dir: -1 }, { kind: 'xiao', u: 9, v: 3, dir: 1 }]) for (const [what, slip] of [['last', [[0.2, -0.2], [-1.1 * seat.dir, 0.2]]], ['first', [[1.1 * seat.dir, 0.2], [0.1, -0.2]]]]) {
    const { got, far, asked } = touched(seat, look, { slip }); assert.ok(got && far < 0.25 && asked, `${seat.kind}, ${what} pin missed by one: ${got ? `${far.toFixed(2)} holes beside${asked ? '' : ', wrong rows'}` : 'nothing'}`)
  }
})

test('two taps that cannot be the corners of this module are not believed', () => {
  const seat = { kind: 'pico', u: 4, v: 2, dir: 1 }, xiao = { kind: 'xiao', u: 9, v: 3, dir: 1 }
  assert.equal(touched(seat, {}, { slip: [[0, 0], [-6, 0]] }).got, null); assert.equal(touched(xiao, {}, { slip: [[0, 0], [0, 4]] }).got, null); assert.equal(touched(xiao, {}, { slip: [[0, 0], [-6, 0]] }).got, null)
})

test('wires that run across a module do not move it', () => {
  const seat = { kind: 'xiao', u: 6, v: 2, dir: 1 }, run = Array.from({ length: 30 }, (_, k) => [5.5 + k * 0.28, 0.5 + k * 0.36]).map(p => [p, [200, 44, 40]]), { frame, found, tap } = scene(seat, { slant: 20, side: 340 }, { legs: run }); same(seatOf(frame, found, 'xiao', tap), seat, 'under a red wire')
})

// Is a point inside a shape given by its corners?
const inside = (shape, [x, y]) => { let s = false; for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) if ((shape[i][1] > y) !== (shape[j][1] > y) && x < (shape[j][0] - shape[i][0]) * (y - shape[i][1]) / (shape[j][1] - shape[i][1]) + shape[i][0]) s = !s; return s }

test('the names stand on the module, each beside its own pin and never upside down', () => {
  for (const turn of [0, 50, 90, 140, 180, 230, 270, 320]) for (const seat of [{ kind: 'pico', u: 3, v: 2, dir: 1, high: 1.5 }, { kind: 'xiao', u: 20, v: 3, dir: -1, high: 1.9 }]) {
    const { found: { lens } } = scene(null, { slant: 30, side: 40, turn, pitch: 24 }), { outline, pins } = moduleOn(lens, seat), n = MODULES[seat.kind].left.length; assert.equal(pins.length, 2 * n)
    for (const p of pins) {
      const text = `${p.name} at ${p.hole}, turned by ${turn}`, u = +p.hole.slice(1) - 1, v = p.side === 'top' ? seat.v : seat.v + MODULES[seat.kind].gap, spot = lens.at(u, v, -seat.high)
      assert.ok(Math.hypot(p.at[0] - spot[0], p.at[1] - spot[1]) < 1e-6, text); assert.ok(inside(outline, p.at), text)
      // Two hole distances further in the name still lies on the module, and on its own half.
      const tip = [0, 1].map(k => p.at[k] + p.way[k] * p.pitch * 2); assert.ok(inside(outline, tip), text); const middle = lens.at(u, seat.v + MODULES[seat.kind].gap / 2, -seat.high); assert.ok(Math.hypot(p.at[0] - tip[0], p.at[1] - tip[1]) < Math.hypot(p.at[0] - middle[0], p.at[1] - middle[1]), text)
      assert.ok(Math.abs(Math.abs(Math.cos(p.turn) * p.way[0] + Math.sin(p.turn) * p.way[1]) - 1) < 1e-6, `${text}: along its row`)
    }
    // Read from left to right, and from below where the rows run up and down; rows fan out, but all are read the same way.
    const turns = pins.map(p => p.turn), mean = turns.reduce((a, b) => a + b, 0) / turns.length; assert.ok(Math.cos(mean) > -0.1 && mean < 1.5, `${turn}: ${mean}`); for (const a of turns) assert.ok(Math.abs(a - mean) < 0.6, `${turn}: ${a} among ${mean}`)
  }
})

test('a touch on the module means the pin whose name is there, not the hole that lies underneath', () => {
  const seat = { kind: 'pico', u: 3, v: 2, dir: 1, high: 1.9 }, { found: { lens } } = scene(null, { slant: 45, side: 90, pitch: 24 }), plan = moduleOn(lens, seat)
  for (const p of plan.pins) for (const far of [0, 1, 2.4]) assert.equal(pinUnder(plan, [0, 1].map(k => p.at[k] + p.way[k] * p.pitch * far)), p.hole, `${p.name}, ${far} in`)
  // Beside it nothing of the module is touched.
  for (const [u, v] of [[10, -0.9], [28, 5], [3, 11.6]]) assert.equal(pinUnder(plan, lens.at(u, v)), null)
})

test('a plug is drawn where the socket is: whoever has touched the other end sees it there', () => {
  // A module looks much the same from both ends, so a wrong tap would turn every name around.
  for (const seat of [{ kind: 'pico', u: 3, v: 2, dir: 1, high: 1.5 }, { kind: 'pico', u: 22, v: 2, dir: -1, high: 1.5 }, { kind: 'xiao', u: 9, v: 3, dir: 1, high: 1.9 }]) for (const turn of [0, 90, 200]) {
    const { found: { lens } } = scene(null, { slant: 20, side: 30, pitch: 24, turn }), { plug, pins, outline } = moduleOn(lens, seat), n = pins.length / 2, far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), mid = [0, 1].map(k => plug.shape.reduce((s, p) => s + p[k], 0) / plug.shape.length)
    // It begins at that end of the module and lies beyond it, in the middle between the two sides.
    assert.equal(plug.shape.filter(p => inside(outline, p)).length, 0); assert.ok(!inside(outline, mid) && inside(plug.shape, plug.at)); for (const first of [pins[0], pins[n]]) for (const last of [pins[n - 1], pins[2 * n - 1]]) assert.ok(far(mid, first.at) < far(mid, last.at))
    assert.ok(Math.abs(far(mid, pins[0].at) - far(mid, pins[n].at)) < pins[0].pitch * 0.5)
    // Its name fits into it and is not upside down. size: how high the letters may be.
    const [c, d] = [Math.cos(plug.turn), Math.sin(plug.turn)]; for (const way of [1, -1]) assert.ok(inside(plug.shape, [plug.at[0] + way * c * plug.size * 1.1, plug.at[1] + way * d * plug.size * 1.1]), `${seat.kind} ${turn}`); assert.ok(plug.size > pins[0].pitch * 1.1); assert.ok(c > -0.1)
  }
})

test('the free holes of a pin are shown where the camera sees them, the one next to the module first', () => {
  const seat = { kind: 'xiao', u: 9, v: 3, dir: 1, high: 1.9 }, above = scene(null, { slant: 0 }).found.lens, low = scene(null, { slant: 36, side: 0 }).found.lens
  assert.deepEqual(freeSeen(above, moduleOn(above, seat), 'j12'), ['h12', 'i12', 'j12']); assert.deepEqual(freeSeen(above, moduleOn(above, seat), 'c12'), ['b12', 'a12'])
  // Seen from the side of a, the module hides the holes right behind it; nobody can find a ring there.
  const behind = freeSeen(low, moduleOn(low, seat), 'j12'); assert.ok(!behind.includes('h12') && behind.at(-1) === 'j12', behind.join()); assert.deepEqual(freeSeen(low, moduleOn(low, seat), 'c12'), ['b12', 'a12'])
  // Where it hides them all, or none is free, something has to stand for the pin all the same.
  const wide = { ...seat, v: 1 }; assert.deepEqual(freeSeen(low, moduleOn(low, wide), 'i12'), ['j12']); assert.deepEqual(freeSeen(above, moduleOn(above, { kind: 'pico', u: 0, v: 4, dir: 1, high: 1.5 }), 'a4'), ['a4'])
})

test('a hole that holds something is not offered', () => {
  const seat = { kind: 'xiao', u: 9, v: 3, dir: 1, high: 1.9 }, { found: { lens } } = scene(null, { slant: 0 }), plan = moduleOn(lens, seat), open = (...taken) => hole => !taken.includes(hole)
  assert.deepEqual(freeSeen(lens, plan, 'j12', open('i12')), ['h12', 'j12']); assert.deepEqual(freeSeen(lens, plan, 'j12', open()), ['h12', 'i12', 'j12']); assert.deepEqual(freeSeen(lens, plan, 'j12', open('h12', 'i12', 'j12')), [])
})

test('a hole counts as covered where a part lies over it, and not for a shadow', () => {
  const seat = { kind: 'xiao', u: 9, v: 3, dir: 1 }, view = { boardId: 'half', pitch: 27, ...size }, H = lookAt(view), module = moduleOver(view, seat), near = (u, v, [a, b], r) => Math.hypot(u - a, v - b) < r
  // A red wire goes into j12 and lies over i13; beside the far end of the module everything is darker.
  const wire = (u, v) => near(u, v, [11, 0], 0.5) || (u > 11 && u < 13 && Math.abs(v - u + 11) < 0.4), frame = drawBoard({ boardId: 'half', ...size, H, covered: (u, v) => (wire(u, v) ? [200, 44, 40] : module(u, v)) })
  for (let y = 0; y < size.height; y++) for (let x = 0; x < size.width; x++) { const k = (y * size.width + x) * 4; if (x > 640) for (let c = 0; c < 3; c++) frame.data[k + c] *= 0.72 }
  const found = foundBy({ H, columns: 30, boardId: 'half', rails: null, ...size, warp: null }, true), clear = clearIn(frame, found.cut(frame), found); assert.deepEqual(['j12', 'i13', 'i12', 'j11', 'j13', 'a12', 'b15', 'j16', 'a16'].filter(h => !clear(h)), ['j12', 'i13'])
})

test('a line leads from the pin to its holes, for the module stands above the board and they are seen further on', () => {
  const seat = { kind: 'pico', u: 4, v: 2, dir: 1, high: 2 }, { found: { lens } } = scene(null, { slant: 45, side: 90, pitch: 26 }), plan = moduleOn(lens, seat), pin = plan.pins.find(p => p.name === 'GP15'), lead = leadTo(lens, plan, 'a24'); assert.equal(pin.hole, 'c24')
  // Whichever hole of its strip was touched: from where the pin is seen, over the next hole, to the last one.
  assert.deepEqual(lead.from, pin.at); assert.deepEqual(lead.holes, ['b24', 'a24']); assert.deepEqual(leadTo(lens, plan, 'c24'), lead); assert.ok(Math.hypot(lead.from[0] - lens.hole('c24')[0], lead.from[1] - lens.hole('c24')[1]) > 0.7 * lens.pitch(23, 9))
  // away: the way on over the board, off the module; the names of the holes stand there.
  for (const [hole, last, before] of [['a24', 'a24', 'b24'], ['j24', 'j24', 'i24']]) { const [[x, y], [p, q]] = [last, before].map(h => lens.hole(h)), { away } = leadTo(lens, plan, hole); assert.ok((away[0] * (x - p) + away[1] * (y - q)) / Math.hypot(x - p, y - q) > 0.995, hole) }
  // Where every hole is taken, they are shown all the same; a strip without a pin has no line.
  assert.equal(lead.unclear, false); assert.equal(leadTo(lens, plan, 'a24', h => h === 'a24').unclear, false)
  const none = leadTo(lens, plan, 'a24', () => false); assert.deepEqual(none.holes, ['b24', 'a24']); assert.equal(none.unclear, true); assert.equal(leadTo(lens, plan, 'a29'), null)
})

test('a module whose row was put right stays on its picture, and its pins lead to the other holes', () => {
  const seat = { kind: 'pico', u: 4, v: 2, dir: 1, high: 1.6, spot: { p: 4.3, q: 1.8, s: 1.03, w: 1.03, dir: 1 } }, { lens } = scene(null).found, seen = moduleOn(lens, seat), right = moduleOn(lens, { ...seat, u: 5 })
  assert.deepEqual(right.outline, seen.outline); assert.deepEqual(right.plug, seen.plug); assert.deepEqual(right.pins.map(p => [p.name, p.at]), seen.pins.map(p => [p.name, p.at]))
  assert.deepEqual([seen, right].map(plan => plan.pins.find(p => p.name === 'GP15').hole), ['c24', 'c25']); assert.deepEqual([seen, right].map(plan => freeSeen(lens, plan, pinUnder(plan, seen.pins.find(p => p.name === 'GP15').at))), [['b24', 'a24'], ['b25', 'a25']])
})

test('a long module is known by its two rows of pins, also where wires hide its sides and cover some of them', () => {
  // Wires in the colour of the module run along both its sides, and a plug stands on a corner pin at either end.
  const seat = { kind: 'pico', u: 4, v: 2, dir: 1 }, WIRE = [30, 104, 70], PLUG = [34, 34, 38], along = Array.from({ length: 50 }, (_, k) => 3.4 + k * 0.45), legs = [...along.flatMap(u => [[[u, 1], WIRE], [[u, 10], WIRE]]), [[4.1, 2.1], PLUG], [[22.8, 8.8], PLUG]]
  const { frame, found } = scene(seat, {}, { cable: true, legs }), got = moduleIn(frame, found); assert.equal(got?.kind, 'pico'); same(seatOf(frame, found, 'pico', got.at), seat, 'on the very holes')
})

test('a few plugs beyond one end are no cable: then the page does not claim to know where the socket is', () => {
  const seat = { kind: 'nano', u: 6, v: 2, dir: 1 }, PLUG = [34, 34, 38], { frame, found } = scene(seat, {}, { legs: [22, 23, 24].flatMap(u => [4, 5, 6, 7].map(v => [[u, v], PLUG])) }), at = end => found.lens.at(seat.u + end * 14, seat.v + 3, -1.5)
  for (const end of [0, 1]) { const got = seatOf(frame, found, 'nano', at(end)); assert.equal(got.dir, end ? -1 : 1); assert.equal(showsSocket(frame, found, got), false, end ? 'the other end' : 'the right end') }
})
