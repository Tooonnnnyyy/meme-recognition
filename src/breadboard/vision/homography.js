// Plane-to-image homography: fitting, applying, inverting, and camera pose.
// A homography is a row-major array of 9 numbers.

// Solve A x = b for a small dense system (Gaussian elimination, partial pivoting).
export function solve(A, b) {
  const n = b.length
  const M = A.map((row, i) => [...row, b[i]])
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r
    if (Math.abs(M[p][c]) < 1e-12) return null
    ;[M[c], M[p]] = [M[p], M[c]]
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c]
      if (f) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]
    }
  }
  const x = new Array(n).fill(0)
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n]
    for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k]
    x[r] = s / M[r][r]
  }
  return x
}

export const multiply = (A, B) => [0, 1, 2].flatMap(r => [0, 1, 2].map(c => A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c]))

export function invert(H) {
  const [a, b, c, d, e, f, g, h, i] = H
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g
  const det = a * A + b * B + c * C
  if (Math.abs(det) < 1e-14) return null
  return [A, -(b * i - c * h), b * f - c * e, B, a * i - c * g, -(a * f - c * d), C, -(a * h - b * g), a * e - b * d].map(x => x / det)
}

export function apply(H, x, y) {
  const w = H[6] * x + H[7] * y + H[8]
  return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w]
}

function normaliser(points) {
  let mx = 0, my = 0
  for (const [x, y] of points) { mx += x; my += y }
  mx /= points.length; my /= points.length
  let d = 0
  for (const [x, y] of points) d += Math.hypot(x - mx, y - my)
  const s = Math.SQRT2 / ((d / points.length) || 1)
  return [s, 0, -s * mx, 0, s, -s * my, 0, 0, 1]
}

// Least-squares homography from src to dst. Points are [x, y] pairs; weights optional.
export function fitHomography(src, dst, weights = null) {
  if (src.length < 4) return null
  const Ts = normaliser(src), Td = normaliser(dst)
  const N = Array.from({ length: 8 }, () => new Array(8).fill(0))
  const t = new Array(8).fill(0)
  const add = (row, rhs, w) => {
    for (let i = 0; i < 8; i++) {
      if (!row[i]) continue
      t[i] += w * row[i] * rhs
      for (let j = 0; j < 8; j++) N[i][j] += w * row[i] * row[j]
    }
  }
  for (let k = 0; k < src.length; k++) {
    const [x, y] = apply(Ts, src[k][0], src[k][1])
    const [X, Y] = apply(Td, dst[k][0], dst[k][1])
    const w = weights ? weights[k] : 1
    add([x, y, 1, 0, 0, 0, -X * x, -X * y], X, w)
    add([0, 0, 0, x, y, 1, -Y * x, -Y * y], Y, w)
  }
  const h = solve(N, t)
  if (!h) return null
  const H = multiply(multiply(invert(Td), [...h, 1]), Ts)
  return H.map(v => v / H[8])
}

// Camera pose from a board-to-image homography, assuming square pixels and the
// optical centre in the middle of the frame. Returns the focal length used, the
// rotation columns and the camera position in board units.
export function poseFromHomography(H, width, height, focal) {
  const cx = width / 2, cy = height / 2
  const shifted = multiply([1, 0, -cx, 0, 1, -cy, 0, 0, 1], H)
  const f = focal || estimateFocal(shifted, width)
  const K = [1 / f, 0, 0, 0, 1 / f, 0, 0, 0, 1]
  const B = multiply(K, shifted)
  let n = (Math.hypot(B[0], B[3], B[6]) + Math.hypot(B[1], B[4], B[7])) / 2
  if (B[8] < 0) n = -n
  const r1 = [B[0] / n, B[3] / n, B[6] / n], r2 = [B[1] / n, B[4] / n, B[7] / n], t = [B[2] / n, B[5] / n, B[8] / n]
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  const unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l) }
  const a1 = unit(r1); const a3 = unit(cross(a1, r2)); const a2 = cross(a3, a1)
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const camera = [-dot(a1, t), -dot(a2, t), -dot(a3, t)]
  return { f, r1: a1, r2: a2, r3: a3, t, camera }
}

// Focal length from one view of a plane, when the tilt is strong enough to tell.
export function estimateFocal(shifted, width) {
  const [h1, h2] = [[shifted[0], shifted[3], shifted[6]], [shifted[1], shifted[4], shifted[7]]]
  const fallback = width * 1.0
  const d1 = h1[2] * h2[2]
  const d2 = h1[2] ** 2 - h2[2] ** 2
  const cands = []
  if (Math.abs(d1) > 1e-10) cands.push(-(h1[0] * h2[0] + h1[1] * h2[1]) / d1)
  if (Math.abs(d2) > 1e-10) cands.push((h2[0] ** 2 + h2[1] ** 2 - h1[0] ** 2 - h1[1] ** 2) / d2)
  const good = cands.filter(f2 => f2 > (0.55 * width) ** 2 && f2 < (2.2 * width) ** 2).map(Math.sqrt)
  return good.length ? good.reduce((a, b) => a + b, 0) / good.length : fallback
}

// How far the two lattice axes are from "square": 0 for a real square grid seen
// by a normal camera, about 1 when one axis runs along a diagonal.
export function axisSkew(H, w, h, focal = w * 0.8) {
  const cx = w / 2, cy = h / 2
  const a = [(H[0] - cx * H[6]) / focal, (H[3] - cy * H[6]) / focal, H[6]]
  const b = [(H[1] - cx * H[7]) / focal, (H[4] - cy * H[7]) / focal, H[7]]
  const la = Math.hypot(...a), lb = Math.hypot(...b)
  return Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (la * lb) + Math.abs(Math.log(la / lb))
}
