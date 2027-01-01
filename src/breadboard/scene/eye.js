// Looks at the 3D scene through the camera that took the picture, so that things
// drawn inside the board stay inside the board when it is tilted in a hand.
import { poseFromHomography } from '../vision/homography.js'

const MID = 5.5
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

// 3 x 4, row by row: scene point (x, y, z, 1) -> picture position times depth.
export function eyeOf(H, columns, width, height, focal) {
  const { f, r3 } = poseFromHomography(H, width, height, focal), cx = width / 2, cy = height / 2, half = (columns - 1) / 2
  const size = k => Math.hypot((H[k] - cx * H[k + 6]) / f, (H[k + 3] - cy * H[k + 6]) / f, H[k + 6])
  const n = (size(0) + size(1)) / 2 * Math.sign(H[8]), down = [(f * r3[0] + cx * r3[2]) * n, (f * r3[1] + cy * r3[2]) * n, r3[2] * n]
  return [0, 1, 2].flatMap(r => { const a = H[r * 3], b = H[r * 3 + 1], c = H[r * 3 + 2]; return [a, -down[r], b, a * half + b * MID + c] })
}

// World to view for lighting and depth, column by column as three.js wants it.
export function viewOf(H, columns, width, height, focal) {
  const { r1, r3, t } = poseFromHomography(H, width, height, focal), half = (columns - 1) / 2, z = cross(r3, r1), up = r3.map(v => -v)
  const o = [0, 1, 2].map(k => t[k] + r1[k] * half + z[k] * MID)
  return [r1, up, z, o].flatMap((c, k) => [c[0], -c[1], -c[2], k === 3 ? 1 : 0])
}

function inverseRigid(M) {
  const R = [[M[0], M[1], M[2]], [M[4], M[5], M[6]], [M[8], M[9], M[10]]], t = [M[12], M[13], M[14]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  return [R[0][0], R[1][0], R[2][0], 0, R[0][1], R[1][1], R[2][1], 0, R[0][2], R[1][2], R[2][2], 0, -dot(R[0], t), -dot(R[1], t), -dot(R[2], t), 1]
}

// The projection that makes view and picture agree. `rect` says where the picture
// lies on the canvas: left, top and canvas pixels per picture pixel.
export function clipMatrix(P, view, rect, width, height) {
  const depth = P.slice(8), middle = Math.abs(depth[3]), near = middle * 0.15, far = middle * 4, a = (far + near) / (far - near), b = -2 * far * near / (far - near)
  const rows = [
    P.slice(0, 4).map((v, k) => 2 / width * (v * rect.scale + rect.x * depth[k]) - depth[k]),
    P.slice(4, 8).map((v, k) => depth[k] - 2 / height * (v * rect.scale + rect.y * depth[k])),
    depth.map((v, k) => a * v + (k === 3 ? b : 0)), depth]
  const back = inverseRigid(view), out = new Array(16).fill(0)
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) out[c * 4 + r] += rows[r][k] * back[c * 4 + k]
  return out
}
