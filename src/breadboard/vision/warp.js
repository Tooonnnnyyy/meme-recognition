// Real lenses bend straight lines a little. After the flat-board fit, the spots
// that were found still sit up to a third of a hole away near the corners. A smooth
// cubic correction, learnt from those spots, puts every hole back in its centre.
import { apply, invert, solve } from './homography.js'

const terms = (u, v) => [1, u, v, u * u, u * v, v * v, u * u * u, u * u * v, u * v * v, v * v * v]

export function fitWarp(H, columns, spots) {
  const inverse = invert(H); if (!inverse) return null
  const nu = u => (u - (columns - 1) / 2) / (columns / 2), nv = v => (v - 5.5) / 8
  let rows = spots.map(([u, v, x, y]) => { const [a, b] = apply(inverse, x, y); return { t: terms(nu(u), nv(v)), du: a - u, dv: b - v } }).filter(r => Math.hypot(r.du, r.dv) < 0.34)
  let cu = null, cv = null
  for (let round = 0; round < 3 && rows.length > 60; round++) {
    const N = Array.from({ length: 10 }, (_, i) => Array.from({ length: 10 }, (_, j) => (i === j ? 0.02 * rows.length * (i < 1 ? 0.02 : 1) * 0.1 : 0)))
    const a = new Array(10).fill(0), b = new Array(10).fill(0)
    for (const r of rows) for (let i = 0; i < 10; i++) { a[i] += r.t[i] * r.du; b[i] += r.t[i] * r.dv; for (let j = 0; j < 10; j++) N[i][j] += r.t[i] * r.t[j] }
    cu = solve(N.map(r => [...r]), [...a]); cv = solve(N.map(r => [...r]), [...b])
    if (!cu || !cv) return null
    const error = r => Math.hypot(r.du - dot(cu, r.t), r.dv - dot(cv, r.t))
    const e = rows.map(error).sort((x, y) => x - y)[Math.floor(rows.length * 0.8)]
    rows = rows.filter(r => error(r) <= Math.max(0.05, e * 2))
  }
  if (!cu) return null
  return warpOf({ cu, cv, columns })
}

// The correction as a function; `data` holds the plain numbers it can be rebuilt from.
export function warpOf(data) {
  if (!data) return (u, v) => [u, v]
  const { cu, cv, columns } = data, limit = d => Math.max(-0.45, Math.min(0.45, d))
  return Object.assign((u, v) => { const t = terms((u - (columns - 1) / 2) / (columns / 2), (v - 5.5) / 8); return [u + limit(dot(cu, t)), v + limit(dot(cv, t))] }, { data })
}

const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s }
