// Looks at the 3D scene through the camera that took the picture, so that things
// drawn inside the board stay inside the board when it is tilted in a hand.
import { poseFromHomography } from '../vision/homography.js'

const MID = 5.5

// 3 x 4, row by row: scene point (x, y, z, 1) -> picture position times depth.
export function eyeOf(H, columns, width, height, focal) {
  const { f, r3 } = poseFromHomography(H, width, height, focal), cx = width / 2, cy = height / 2, half = (columns - 1) / 2
  const size = k => Math.hypot((H[k] - cx * H[k + 6]) / f, (H[k + 3] - cy * H[k + 6]) / f, H[k + 6])
  const n = (size(0) + size(1)) / 2 * Math.sign(H[8]), down = [(f * r3[0] + cx * r3[2]) * n, (f * r3[1] + cy * r3[2]) * n, r3[2] * n]
  return [0, 1, 2].flatMap(r => { const a = H[r * 3], b = H[r * 3 + 1], c = H[r * 3 + 2]; return [a, -down[r], b, a * half + b * MID + c] })
}

// The same for a piece cut from the picture and enlarged, as `crop` of a lens says.
export const pieceOf = (P, { x, y, scale } = { x: 0, y: 0, scale: 1 }) => P.map((v, k) => (k < 8 ? (v - (k < 4 ? x : y) * P[8 + k % 4]) * scale : v))
