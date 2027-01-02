// Two places to look at the board from: where the phone was, and close by from the side.
import * as THREE from 'three'
import { eyeOf } from './eye.js'
import { poseFromHomography } from '../vision/homography.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), NEAR = 1, FAR = 600, MID = 5.5

// The camera that took the photo, set so that the scene lies in the window exactly where the
// photo does. fit: { scale, x, y }, how the photo lies in a window of w x h.
export function photoCamera(H, columns, [width, height], { scale, x, y }, [w, h], focal) {
  const P = eyeOf(H, columns, width, height, focal), { r1, r2, r3, camera: [u, v, d] } = poseFromHomography(H, width, height, focal), n = Math.hypot(P[8], P[9], P[10])
  const world = new THREE.Matrix4().makeBasis(V(r1[0], -r3[0], r2[0]), V(-r1[1], r3[1], -r2[1]), V(-r1[2], r3[2], -r2[2])).setPosition(u - (columns - 1) / 2, -d, v - MID)
  const row = (a, i, b) => [0, 1, 2, 3].map(k => (a * P[i * 4 + k] + b * P[8 + k]) / n), deep = (FAR + NEAR) / (FAR - NEAR), z = row(0, 0, deep); z[3] -= 2 * FAR * NEAR / (FAR - NEAR)
  const seen = new THREE.Matrix4().set(...row(2 * scale / w, 0, 2 * x / w - 1), ...row(-2 * scale / h, 1, 1 - 2 * y / h), ...z, ...row(0, 0, 1))
  const position = V(), quaternion = new THREE.Quaternion(); world.decompose(position, quaternion, V())
  return { position, quaternion, projection: seen.multiply(new THREE.Matrix4().compose(position, quaternion, V(1, 1, 1))) }
}

// How the whole photo lies in the window when `fit` says it of a piece that was cut from it.
export const framed = (fit, { x, y, scale } = { x: 0, y: 0, scale: 1 }) => ({ scale: fit.scale * scale, x: fit.x - x * scale * fit.scale, y: fit.y - y * scale * fit.scale })

// Where a place of the photo lies in the scene, when it is known how high above the board.
export function onLevel(P, [px, py], y) {
  const a = P[0] - px * P[8], b = P[2] - px * P[10], c = P[4] - py * P[8], d = P[6] - py * P[10], e = -((P[1] - px * P[9]) * y + P[3] - px * P[11]), f = -((P[5] - py * P[9]) * y + P[7] - py * P[11]), q = a * d - b * c
  return V((e * d - b * f) / q, y, (a * f - e * c) / q)
}

// Low and close, from the long side the phone was on, and a little from one end: there the
// strips stand side by side, and a leg is seen going down into one of them. high: how far
// above the board things stand that must be seen whole.
const LOW = 62 * Math.PI / 180, ASIDE = 30 * Math.PI / 180, DOWN = 3.4
export function sideCamera(holes, from, { fov, aspect, high = 3.4 }) {
  const box = new THREE.Box3().setFromPoints(holes), target = box.getCenter(V()).setY((high - DOWN) / 2 - 0.4), x = Math.sign(from.x - target.x) || 1, z = Math.sign(from.z - target.z) || 1
  const view = V(x * Math.sin(ASIDE) * Math.sin(LOW), Math.cos(LOW), z * Math.cos(ASIDE) * Math.sin(LOW)), across = V(0, 1, 0).cross(view).normalize(), up = view.clone().cross(across), tan = Math.tan(fov * Math.PI / 360); let far = 16
  for (const a of [box.min.x - 2.2, box.max.x + 2.2]) for (const b of [-DOWN, high]) for (const c of [box.min.z - 1.4, box.max.z + 1.4]) { const q = V(a, b, c).sub(target), d = q.dot(view); far = Math.max(far, d + Math.abs(q.dot(across)) / (tan * aspect * 0.94), d + Math.abs(q.dot(up)) / (tan * 0.94)) }
  return { target, position: target.clone().addScaledVector(view, far) }
}

// What must be seen, and as much of the rest beside it as fits into `most` rows.
export function gathered(must, rest, most = 13) {
  const out = [...must], xs = () => out.map(p => p.x), wide = p => Math.max(p.x, ...xs()) - Math.min(p.x, ...xs()), least = Math.max(most, Math.max(...xs()) - Math.min(...xs()))
  for (const p of rest) if (!out.some(q => q.distanceTo(p) < 0.01) && wide(p) <= least) out.push(p)
  return out
}
