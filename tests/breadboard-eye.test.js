import test from 'node:test'
import assert from 'node:assert/strict'
import { eyeOf } from '../src/breadboard/scene/eye.js'
import { apply } from '../src/breadboard/vision/homography.js'

// A made-up camera looking at a half-size board: turned, tilted, 40 holes away.
const W = 1280, HH = 720, F = 1000, C = 30
function setup(tilt, turn) {
  const [a, b, c, d] = [Math.cos(tilt), Math.sin(tilt), Math.cos(turn), Math.sin(turn)]
  const R = [[d * 0 + c, -d * a, d * b], [d, c * a, -c * b], [0, b, a]], t = [-C / 2 * c + 5.5 * d * a, -C / 2 * d - 5.5 * c * a, 46 - 5.5 * b]
  const see = (u, v, deep) => { const q = [0, 1, 2].map(k => R[k][0] * u + R[k][1] * v + R[k][2] * deep + t[k]); return [F * q[0] / q[2] + W / 2, F * q[1] / q[2] + HH / 2] }
  const col = k => [F * R[0][k] + W / 2 * R[2][k], F * R[1][k] + HH / 2 * R[2][k], R[2][k]], o = [F * t[0] + W / 2 * t[2], F * t[1] + HH / 2 * t[2], t[2]]
  const [p, q] = [col(0), col(1)], H = [p[0], q[0], o[0], p[1], q[1], o[1], p[2], q[2], o[2]].map(v => v / o[2])
  return { H, see }
}
const through = (P, x, y, z) => { const r = k => P[k * 4] * x + P[k * 4 + 1] * y + P[k * 4 + 2] * z + P[k * 4 + 3]; return [r(0) / r(2), r(1) / r(2)] }
const scene = (u, v, deep) => [u - (C - 1) / 2, -deep, v - 5.5]

test('the surface of the board lands exactly on the picture', () => {
  for (const [tilt, turn] of [[0.5, 0.2], [0, 0], [-0.4, 2.8]]) {
    const { H } = setup(tilt, turn), P = eyeOf(H, C, W, HH)
    for (const [u, v] of [[0, 0], [29, 11], [12, 4]]) { const [x, y] = through(P, ...scene(u, v, 0)), [a, b] = apply(H, u, v); assert.ok(Math.hypot(x - a, y - b) < 1e-6) }
  }
})

test('what lies inside the board or stands on it shifts as it does for a real camera', () => {
  for (const [tilt, turn] of [[0.5, 0.2], [0.7, -0.5], [-0.6, 2.8]]) {
    const { H, see } = setup(tilt, turn), P = eyeOf(H, C, W, HH, F)
    for (const deep of [3, -6]) for (const [u, v] of [[2, 1], [27, 10]]) { const [x, y] = through(P, ...scene(u, v, deep)), [a, b] = see(u, v, deep); assert.ok(Math.hypot(x - a, y - b) < 0.5, `${deep}: ${Math.hypot(x - a, y - b)}`) }
  }
})
