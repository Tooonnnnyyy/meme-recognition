import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { framed, gathered, onLevel, photoCamera, sideCamera } from '../src/breadboard/scene/camera.js'
import { eyeOf, pieceOf } from '../src/breadboard/scene/eye.js'
import { hang } from '../src/breadboard/scene/lead.js'

// A made-up phone above a half-size board: turned, tilted, 46 holes away.
const W = 1280, HH = 720, F = 1000, C = 30, CSS = [900, 560], FIT = { scale: 1.7, x: -420, y: -160 }
function photo(tilt, turn) {
  const [a, b, c, d] = [Math.cos(tilt), Math.sin(tilt), Math.cos(turn), Math.sin(turn)], R = [[c, -d * a, d * b], [d, c * a, -c * b], [0, b, a]], t = [-C / 2 * c + 5.5 * d * a, -C / 2 * d - 5.5 * c * a, 46 - 5.5 * b]
  const col = k => [F * R[0][k] + W / 2 * R[2][k], F * R[1][k] + HH / 2 * R[2][k], R[2][k]], o = [F * t[0] + W / 2 * t[2], F * t[1] + HH / 2 * t[2], t[2]], [p, q] = [col(0), col(1)]
  const at = [0, 1, 2].map(k => -(R[0][k] * t[0] + R[1][k] * t[1] + R[2][k] * t[2]))
  return { H: [p[0], q[0], o[0], p[1], q[1], o[1], p[2], q[2], o[2]].map(v => v / o[2]), stood: new THREE.Vector3(at[0] - (C - 1) / 2, -at[2], at[1] - 5.5) }
}
const VIEWS = [[0.5, 0.2], [0.02, 0], [-0.4, 2.8], [0.9, -1.2]]
const through = (P, p) => { const r = k => P[k * 4] * p.x + P[k * 4 + 1] * p.y + P[k * 4 + 2] * p.z + P[k * 4 + 3]; return [r(0) / r(2), r(1) / r(2)] }
const shown = ({ position, quaternion, projection }, p) => { const q = p.clone().applyMatrix4(new THREE.Matrix4().compose(position, quaternion, new THREE.Vector3(1, 1, 1)).invert()).applyMatrix4(projection); return [(q.x + 1) / 2 * CSS[0], (1 - q.y) / 2 * CSS[1], q.z] }

test('the 3D scene begins exactly where the photo lies in the window', () => {
  for (const [tilt, turn] of VIEWS) {
    const { H } = photo(tilt, turn), P = eyeOf(H, C, W, HH, F), camera = photoCamera(H, C, [W, HH], FIT, CSS, F)
    for (const p of [[0, 0, 0], [-14.5, 0, 5.5], [11, -3, -4], [6, 4, 2]].map(q => new THREE.Vector3(...q))) {
      const [a, b] = through(P, p), [x, y, z] = shown(camera, p); assert.ok(Math.hypot(x - (a * FIT.scale + FIT.x), y - (b * FIT.scale + FIT.y)) < 0.01, `${tilt} ${turn}: ${x} ${y}`); assert.ok(z > -1 && z < 1, 'between the near and the far end of what is drawn')
    }
  }
})

test('the camera stands where the phone was, and sees higher things in front of lower ones', () => {
  for (const [tilt, turn] of VIEWS) {
    const { H, stood } = photo(tilt, turn), camera = photoCamera(H, C, [W, HH], FIT, CSS, F); assert.ok(camera.position.distanceTo(stood) < 0.01, `${camera.position.toArray()} instead of ${stood.toArray()}`)
    const near = camera.position.clone().lerp(new THREE.Vector3(0, 0, 0), 0.9), far = camera.position.clone().lerp(new THREE.Vector3(0, 0, 0), 1.05); assert.ok(shown(camera, near)[2] < shown(camera, far)[2])
  }
})

test('a place in the photo is found again at a given height above the board', () => {
  const { H } = photo(0.5, 0.2), P = eyeOf(H, C, W, HH, F)
  for (const p of [[3, 0, 1], [-9, 4, -6]].map(q => new THREE.Vector3(...q))) { const q = onLevel(P, through(P, p), p.y); assert.ok(q.distanceTo(p) < 1e-6, q.toArray().join()) }
})

test('from the side: low, close, on the side the phone was on, with every hole in question in the window', () => {
  const holes = [new THREE.Vector3(11, 0, -2), new THREE.Vector3(12, 0, -2)]
  for (const from of [new THREE.Vector3(3, 40, 12), new THREE.Vector3(-20, 30, -25)]) for (const aspect of [0.9, 2.4]) {
    const { position, target } = sideCamera(holes, from, { fov: 28, aspect }), away = position.clone().sub(target), up = Math.acos(away.y / away.length()) * 180 / Math.PI
    assert.ok(up > 50 && up < 72, `${up} degrees from straight above`); assert.equal(Math.sign(away.z), Math.sign(from.z - target.z))
    const camera = new THREE.PerspectiveCamera(28, aspect, 1, 600); camera.position.copy(position); camera.lookAt(target); camera.updateMatrixWorld()
    for (const h of holes) { const q = h.clone().project(camera); assert.ok(Math.abs(q.x) < 0.5 && Math.abs(q.y) < 0.6, `${q.x} ${q.y}`) }
  }
})

test('a lamp stands high: its head is in the window too', () => {
  const holes = [new THREE.Vector3(11, 0, -5.5), new THREE.Vector3(12, 0, 5.5)], from = new THREE.Vector3(3, 40, 12)
  for (const aspect of [0.8, 1.2, 2.4, 3.1]) {
    const { position, target } = sideCamera(holes, from, { fov: 28, aspect, high: 6.6 }), camera = new THREE.PerspectiveCamera(28, aspect, 1, 600); camera.position.copy(position); camera.lookAt(target); camera.updateMatrixWorld()
    for (const h of holes) for (const y of [-3, 6.6]) { const q = h.clone().setY(y).project(camera); assert.ok(Math.abs(q.x) < 0.95 && Math.abs(q.y) < 0.95, `${aspect}: ${q.x} ${q.y}`) }
  }
})

test('the rest of the circuit comes into the picture as far as that does not make it small', () => {
  const at = (...x) => x.map(v => new THREE.Vector3(v, 0, 0)), xs = list => list.map(p => p.x)
  assert.deepEqual(xs(gathered(at(5, 6), at(5, 6, 9, 2, 16), 12)), [5, 6, 9, 2]); assert.deepEqual(xs(gathered(at(5, 30), at(5, 30, 31, 12), 12)), [5, 30, 12])
  assert.deepEqual(xs(gathered(at(5, 6), at(40, 7), 12)), [5, 6, 7])
})

test('a piece cut from the photo and enlarged lies in the window exactly as well', () => {
  const { H } = photo(0.5, 0.2), crop = { x: 210, y: 90, scale: 2.4 }, whole = eyeOf(H, C, W, HH, F), piece = pieceOf(whole, crop), camera = photoCamera(H, C, [W, HH], framed(FIT, crop), CSS, F)
  for (const p of [[3, 0, 1], [-9, 4, -6]].map(q => new THREE.Vector3(...q))) {
    const [x, y] = through(whole, p), [a, b] = through(piece, p); assert.ok(Math.hypot((x - 210) * 2.4 - a, (y - 90) * 2.4 - b) < 1e-6)
    const [u, v] = shown(camera, p); assert.ok(Math.hypot(u - (a * FIT.scale + FIT.x), v - (b * FIT.scale + FIT.y)) < 0.01)
  }
  assert.deepEqual(framed(FIT), FIT); assert.deepEqual(pieceOf(whole), whole)
})

// The board of these photos as a box, and a wire laid out in the scene, as the phone sees it.
const BOX = new THREE.Box3(new THREE.Vector3(-16, -3.35, -10.5), new THREE.Vector3(16, 0, 10.5)), P3 = (...q) => new THREE.Vector3(...q)
function wired(tilt, turn, way) {
  const { H, stood } = photo(tilt, turn), P = eyeOf(H, C, W, HH, F), line = []; for (let k = 0; k + 1 < way.length; k++) for (let t = 0; t < 1; t += 0.05) line.push(through(P, way[k].clone().lerp(way[k + 1], t))); line.push(through(P, way.at(-1)))
  const [a, b] = [through(P, P3(0, 0, 0)), through(P, P3(1, 0, 0))]; return { P, line, at: { phone: stood, box: BOX, pitch: Math.hypot(a[0] - b[0], a[1] - b[1]) } }
}
const WAYS = { 'over the far long side': [P3(2, 0, -3), P3(3, 0.5, -8), P3(4, -3.35, -17), P3(8, -3.35, -22)], 'over the near long side': [P3(2, 0, 3), P3(1, 0.5, 9), P3(0, 0.5, 11.5), P3(-1, -3.35, 17), P3(-3, -3.35, 21)], 'over the end': [P3(10, 0, 2), P3(15, 0.5, 1), P3(21, -3.35, 2), P3(26, -3.35, 1)] }

test('a wire stays where the photo shows it, above the board, and comes down to the table beside it', () => {
  for (const [name, way] of Object.entries(WAYS)) for (const [tilt, turn] of VIEWS) {
    const { P, line, at } = wired(tilt, turn, way), { points, edge, landed } = hang(P, line, way[0], at), said = `${name}, ${tilt} ${turn}`; assert.ok(points[0].equals(way[0])); assert.ok(edge > 0 && landed > edge && landed < line.length, said)
    for (const p of points) { const [x, y] = through(P, p); assert.ok(Math.min(...line.map(q => Math.hypot(q[0] - x, q[1] - y))) < 0.6, `${said}: off its way`); assert.ok(p.y >= 0 || !BOX.containsPoint(p), `${said}: through the board at ${p.toArray().map(v => v.toFixed(1))}`) }
    assert.ok(Math.max(...points.map(p => p.y)) > 1.2, `${said}: runs above the board`); assert.ok(Math.abs(points.at(-1).y - (BOX.min.y + 0.24)) < 0.05, `${said}: ends at ${points.at(-1).y.toFixed(2)}`)
    for (let k = 1; k < points.length; k++) assert.ok(points[k].distanceTo(points[k - 1]) < 4, `${said}: a jump of ${points[k].distanceTo(points[k - 1]).toFixed(1)}`)
  }
})

test('a wire that leaves the board, comes back over it and leaves it again goes down only after the last time', () => {
  const way = [P3(12, 0, 2), P3(17.5, 1.5, 3), P3(18, 1.5, 6), P3(13, 2, 8), P3(10, 1, 11.5), P3(8, -3.35, 17), P3(6, -3.35, 22)]
  for (const [tilt, turn] of VIEWS) { const { P, line, at } = wired(tilt, turn, way), { points, edge } = hang(P, line, way[0], at); assert.ok(edge > 45, `${tilt} ${turn}: ${edge}`); for (const p of points) assert.ok(p.y >= 0 || !BOX.containsPoint(p), `${tilt} ${turn}: through the board at ${p.toArray().map(v => v.toFixed(1))}`) }
})

test('a wire that is lost on the board ends in the air, not on the board', () => {
  const { P, line, at } = wired(0.5, 0.2, [P3(-8, 0, 2), P3(-2, 0, 0), P3(4, 0, -2)]), { points, edge } = hang(P, line, P3(-8, 0, 2), at); assert.equal(edge, -1); assert.ok(points.at(-1).y > 3, points.at(-1).y.toFixed(2))
})
