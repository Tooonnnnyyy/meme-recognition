import test from 'node:test'
import assert from 'node:assert/strict'
import { BOARDS } from '../src/breadboard/core/board.js'
import { byHand, edged, foundBy, provenIn, renamed } from '../src/breadboard/photo/read.js'
import { resized } from '../src/breadboard/photo/rows.js'
import { deskOf, spotOf } from '../src/breadboard/scene/layout.js'
import { apply, invert } from '../src/breadboard/vision/homography.js'
import { spotsNear } from '../src/breadboard/vision/lattice.js'
import { findRails } from '../src/breadboard/vision/rails.js'
import { BoardTracker, holePlace, holeSpot } from '../src/breadboard/vision/tracker.js'
import { drawBoard, view } from './helpers/draw-board.js'

const settle = frame => { const tracker = new BoardTracker(); let seen = null; for (let k = 0; k < 3; k++) seen = tracker.update(frame); return seen }
const FULL = { boardId: 'full', width: 1400, height: 620, pitch: 19 }
// Where the holes of one rail were drawn: the one named `${side}${sign}${k + 1}` at [u, v].
const drawn = ({ boardId = 'half', near = 2.8, phase = BOARDS[boardId].railStart, rails = {}, redOutside = { top: false, bottom: true } }, side) => {
  const { columns, railGroups } = BOARDS[boardId], own = { near, phase, slant: 0, jump: 0, ...rails[side] }, out = []
  for (let k = 0; k < railGroups * 5; k++) for (const outer of [0, 1]) { const u = own.phase + k + Math.floor(k / 5) + (k >= railGroups * 2.5 ? own.jump : 0), d = own.near + outer + own.slant * (u / (columns - 1) - 0.5); out.push([`${side === 'top' ? 'T' : 'B'}${Boolean(outer) === redOutside[side] ? '+' : '-'}${k + 1}`, u, side === 'top' ? -d : 11 + d]) }
  return out
}
// How far beside its hole the worst rail dot stands, in holes.
const worst = (set, H, at) => { let most = [0]; for (const side of ['top', 'bottom']) if (set.rails?.[side] !== null) for (const [id, u, v] of drawn(set, side)) { const [x, y] = at(id), [a, b] = apply(H, u, v), [p, q] = apply(H, u + 1, v), e = Math.hypot(x - a, y - b) / Math.hypot(p - a, q - b); if (e > most[0]) most = [e, id] } return most }
const onHoles = (set, draw = {}) => { const H = view(set), seen = settle(drawBoard({ ...set, ...draw, H })); assert.ok(seen, JSON.stringify(set)); const [e, id] = worst(set, H, hole => holeSpot(seen, hole)); assert.ok(e < 0.3, `${JSON.stringify(set)}: ${id} is ${e.toFixed(2)} holes off`); return seen }

test('rails are found however far outside they stand, past printed numbers and wires', () => {
  const wires = (u, v) => Math.abs(v + 2 + (u - 9) * 0.4) < 0.35 || Math.abs(u - 21 - v * 0.1) < 0.4 && v > 9, numbers = { print: 90, printed: [-3, -2, 13, 14] }
  for (const near of [2.55, 3.4, 3.9, 4.5]) { onHoles({ near, pitch: 23 }); onHoles({ ...FULL, near, pitch: 18 }) }
  for (const near of [3.9, 4.5]) { onHoles({ near, pitch: 23, angle: 0.1 }, { ...numbers, covered: wires }); onHoles({ ...FULL, near, pitch: 18, tilt: 0.25 }, { ...numbers, covered: wires }) }
})

test('where a long rail is broken in the middle its second half goes on one hole further', () => {
  for (const near of [2.8, 4]) onHoles({ ...FULL, pitch: 18, near, rails: { top: { phase: 1.5, jump: 1 }, bottom: { phase: 1.5, jump: 1 } } })
})

test('a rail that is clipped on askew is followed to both of its ends', () => {
  for (const slant of [0.5, -0.5]) { onHoles({ pitch: 23, rails: { top: { near: 4.4, slant }, bottom: { near: 4.2 } } }); onHoles({ ...FULL, pitch: 18, rails: { bottom: { near: 3, slant } } }) }
})

test('pale holes that are missing among the dark spots: one row, or a whole rail', () => {
  for (const [set, keep] of [[{ near: 3.9 }, d => d < 4.4], [{ near: 3.2 }, d => d > 3.7], [{ rails: { top: { near: 3.9 }, bottom: { near: 4.1, phase: 0.6 } } }, (d, v) => v < 0], [{}, () => false]]) {
    const H = view({ pitch: 23 }), frame = drawBoard({ ...set, H }), { gray, points } = spotsNear(frame, 11), back = invert(H), left = points.filter(p => { const v = apply(back, p.x, p.y)[1], d = v < 0 ? -v : v - 11; return d < 2 || keep(d, v) }), rails = findRails({ gray, H, boardId: 'half', points: left }, 960, 540)
    for (const side of ['top', 'bottom']) { const { near = 2.8, phase = 0.5 } = { ...set, ...set.rails?.[side] }, r = rails[side]; assert.ok(r && Math.abs(r.near - near) < 0.12 && Math.abs(r.phase - phase) < 0.12, `${keep} ${side}: ${JSON.stringify(r)}`) }
  }
})

test('each of two printed lines is held against the other: black is minus as well, and the light may have a colour', () => {
  const [red, blue, black, worn] = [[214, 44, 50], [40, 92, 205], [34, 34, 36], [205, 140, 132]], faded = [[238, 222, 212], [226, 228, 224]]
  for (const redOutside of [{ top: false, bottom: true }, { top: true, bottom: false }, { top: true, bottom: true }]) for (const draw of [{ lines: [red, blue] }, { lines: [red, black] }, { lines: [worn, black] }, { lines: [red, blue], light: [0.45, 0.6, 1] }, { lines: [red, black], light: [1, 0.75, 0.5] }, { lines: faded }]) {
    const set = { redOutside, pitch: 23 }, H = view(set), seen = settle(drawBoard({ ...set, ...draw, H })), what = JSON.stringify({ redOutside, ...draw }), turned = Math.hypot(...holeSpot(seen, 'j1').map((x, k) => x - apply(H, 0, 0)[k])) > 30
    for (const side of ['top', 'bottom']) { const rail = seen.rails[turned ? { top: 'bottom', bottom: 'top' }[side] : side]; assert.equal(rail.plus, redOutside[side] ? 'far' : 'near', `${what} ${side}`); assert.equal(rail.sign, 'seen', `${what} ${side}`) }
  }
})

test('without a printed line the sign is a guess and says so', () => {
  const H = view({ pitch: 23 }), bare = settle(drawBoard({ H, lines: [null, null] })); assert.deepEqual([bare.rails.top.sign, bare.rails.bottom.sign], ['guessed', 'guessed'])
  // One rail is covered: it is taken to be like the other one, in its place and in the order of its lines.
  const set = { pitch: 23, near: 3.9, redOutside: { top: true, bottom: false } }, { rails: { top, bottom } } = settle(drawBoard({ ...set, H: view(set), covered: (u, v) => v < -1.6 }))
  const [hidden, other] = top.sign === 'guessed' ? [top, bottom] : [bottom, top]; assert.deepEqual([hidden.sign, other.sign], ['guessed', 'seen']); assert.notEqual(hidden.plus, other.plus); assert.ok(Math.abs(hidden.near - 3.9) < 0.15 && Math.abs(hidden.phase - 0.5) < 0.15, JSON.stringify(hidden))
})

test('a rail that was snapped off is told from one that parts hide: where there is no plastic, none is drawn', () => {
  const H = view({ pitch: 23 }), read = (draw, lost, fade = 0) => { const frame = drawBoard({ H, ...draw }); frame.data.forEach((c, k) => { if (k % 4 < 3) frame.data[k] = c * (1 - fade * ((k >> 2) % 960) / 960) }); const { rails, ...seen } = settle(frame); return edged(foundBy({ ...seen, width: 960, height: 540, rails: lost ? { ...rails, top: { ...rails.top, score: 0 } } : rails }, true), frame) }
  const gone = read({ rails: { top: null } }); assert.equal(gone.seen.rails.top.score, 0); assert.equal(gone.seen.rails.top.off, true); assert.ok(!gone.seen.rails.bottom.off); assert.equal(gone.sure, true)
  assert.equal(gone.lens.edge('top'), 1.5); assert.ok(gone.lens.edge('bottom') > 4); assert.equal(gone.lens.gone('T+3'), true); assert.deepEqual(['B+3', 'j5', 'a5'].map(gone.lens.gone), [false, false, false])
  const { back, front } = deskOf('half', gone.seen.rails).board; assert.ok(Math.abs(-back - 5.5 - 1.5) < 1e-9 && front - 5.5 > 4)
  // Parts over three places of five, and light that falls off to one end.
  const part = (u, v) => (v < -1.6 && Math.floor(u / 2) % 5 > 1 ? [30, 60, 160] : false); assert.ok(!read({ covered: part }, true).seen.rails.top.off); assert.ok(!read({}, true, 0.6).seen.rails.top.off)
  const close = view({ pitch: 23 }); close[5] -= 120; const frame = drawBoard({ H: close }), cutOff = foundBy({ ...settle(frame), width: 960, height: 540 }, true), { rails } = cutOff.seen; assert.ok(!edged(foundBy({ ...cutOff.seen, rails: { ...rails, top: { ...rails.top, score: 0 } } }, true), frame).seen.rails.top.off, 'outside the photo nobody knows')
})

test('a turned board has its rails where they were', () => {
  const H = view(FULL), rail = (near, phase, slant, jump) => ({ near, phase, slant, stretch: 0.3, gap: 1.1, jump, plus: 'near', sign: 'seen' }), found = foundBy({ H, columns: 63, boardId: 'full', rails: { top: rail(4, 1.5, 0.4, 1), bottom: rail(3, 2, -0.2, 0) }, width: 1400, height: 620, warp: null }, true), round = renamed(found, { turned: true, by: 0 })
  for (const [id, now] of [['T+1', 'B+50'], ['T-25', 'B-26'], ['T+26', 'B+25'], ['B+7', 'T+44'], ['B-50', 'T-1']]) { const [x, y] = found.lens.hole(id), [a, b] = round.lens.hole(now); assert.ok(Math.hypot(x - a, y - b) < 0.01, `${id} is ${now}: ${Math.hypot(x - a, y - b).toFixed(1)} px off`) }
  // What says nothing of this counts as straight, and the board on the desk always is.
  assert.deepEqual(holePlace('T+3', 'half', { top: { near: 2.5, phase: 0, plus: 'near' } }), [2, -2.5]); const [one, last] = ['T+1', 'T+50'].map(id => spotOf(id, found.seen)); assert.equal(one.z, last.z)
})

test('four corners tapped by hand: rails far outside are found too', () => {
  const set = { pitch: 23, near: 4.3, rails: { top: { near: 4.5, slant: -0.4 } } }, H = view(set), at = (u, v) => apply(H, u, v), hand = byHand(drawBoard({ ...set, H }), { a1: at(0.2, 11), j1: at(0, -0.2), jEnd: at(28.8, 0), aEnd: at(29, 11.2) }, 'half'), [e, id] = worst(set, H, hand.lens.hole); assert.ok(e < 0.3, `${id} is ${e.toFixed(2)} holes off`)
  assert.deepEqual([hand.seen.rails.top.sign, hand.seen.rails.bottom.sign], ['seen', 'seen'])
})

test('rows that are counted anew by six or more: the rails are looked for again', () => {
  const H = view(FULL), frame = drawBoard({ ...FULL, H, rails: { top: { phase: 1.5, jump: 1 }, bottom: { phase: 1.5, jump: 1 } } }), { place, ...seen } = settle(frame), found = foundBy({ ...seen, width: 1400, height: 620, warp: place.data ?? null }, true), off = r => ({ ...r, phase: r.phase - 12 })
  const right = resized(foundBy({ ...found.seen, rails: { top: off(found.seen.rails.top), bottom: off(found.seen.rails.bottom) } }, true), frame, true), [e, id] = worst({ ...FULL, rails: { top: { phase: 1.5, jump: 1 }, bottom: { phase: 1.5, jump: 1 } } }, H, right.lens.hole); assert.ok(e < 0.3, `${id} is ${e.toFixed(2)} holes off`)
})

test('a leg that was marked in a rail nobody could see proves it: from then on the photo shows its metal too', () => {
  const rail = score => ({ near: 2.8, phase: 0.5, gap: 1, jump: 0, slant: 0, stretch: 0, plus: 'near', sign: 'guessed', score }), found = { ...foundBy({ H: view({}), columns: 30, boardId: 'half', rails: { top: rail(0), bottom: rail(0.9) }, width: 960, height: 540, warp: null }, true), cut: 'kept' }
  assert.equal(found.lens.there('T+3'), false); const now = provenIn(found, ['a5', null, 'T-20', 'B+4']); assert.ok(now.lens.there('T+3') && now.lens.there('T-9')); assert.deepEqual([now.sure, now.boardId, now.lens.hole('c7')], [true, 'half', found.lens.hole('c7')]); assert.ok(now.cut)
  assert.equal(provenIn(found, ['a5', null, 'B+4']), found, 'nothing new'); assert.equal(provenIn({ ...found, seen: { ...found.seen, rails: null } }, ['T-20']).seen.rails, null)
})
