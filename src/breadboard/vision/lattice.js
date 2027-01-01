// Turn a cloud of dark spots into a breadboard: grow a square lattice from a
// local seed, fit a homography, then recognise the "five rows, gap, five rows"
// pattern that only a breadboard has.
import { apply, axisSkew, fitHomography, invert } from './homography.js'
import { darkBlobs, integral, integralSquares, toGray } from './holes.js'
import { BOARDS, LAST_V, ROW_V } from '../core/board.js'

class Grid {
  constructor(points, cell) {
    this.cell = cell; this.map = new Map(); this.points = points
    points.forEach((p, i) => { const k = this.key(p.x, p.y); if (!this.map.has(k)) this.map.set(k, []); this.map.get(k).push(i) })
  }
  key(x, y) { return Math.floor(x / this.cell) * 100003 + Math.floor(y / this.cell) }
  near(x, y, r) {
    const out = []; const c = this.cell
    for (let gx = Math.floor((x - r) / c); gx <= Math.floor((x + r) / c); gx++) for (let gy = Math.floor((y - r) / c); gy <= Math.floor((y + r) / c); gy++) {
      const cellPoints = this.map.get(gx * 100003 + gy); if (!cellPoints) continue
      for (const i of cellPoints) { const d = Math.hypot(this.points[i].x - x, this.points[i].y - y); if (d <= r) out.push([d, i]) }
    }
    return out.sort((a, b) => a[0] - b[0])
  }
  closest(x, y, r) { const n = this.near(x, y, r); return n.length ? n[0][1] : -1 }
}

// A seed is a spot with four neighbours forming a cross of two similar steps.
function findSeeds(points, grid, maxStep) {
  const seeds = []
  const stride = Math.max(1, Math.floor(points.length / 260))
  for (let i = 0; i < points.length; i += stride) {
    const p = points[i]
    const nb = grid.near(p.x, p.y, maxStep).slice(1, 9)
    let best = null
    for (let a = 0; a < nb.length && !best; a++) {
      const A = points[nb[a][1]]; const ux = A.x - p.x, uy = A.y - p.y; const lu = Math.hypot(ux, uy)
      if (lu < p.size * 1.35) continue
      if (grid.closest(p.x - ux, p.y - uy, lu * 0.2) < 0) continue
      for (let b = a + 1; b < nb.length; b++) {
        const B = points[nb[b][1]]; const vx = B.x - p.x, vy = B.y - p.y; const lv = Math.hypot(vx, vy)
        if (lv > lu * 1.9) break
        const cos = Math.abs((ux * vx + uy * vy) / (lu * lv))
        if (cos > 0.55) continue
        if (grid.closest(p.x - vx, p.y - vy, lv * 0.2) < 0) continue
        best = { i, u: [ux, uy], v: [vx, vy] }
        break
      }
    }
    if (best) seeds.push(best)
  }
  // Holes are darker than most other spots, so every second try starts at a dark one.
  const contrast = s => points[s.i].ink / points[s.i].area, dark = [...seeds].sort((a, b) => contrast(b) - contrast(a))
  return seeds.flatMap((s, k) => [dark[k], s])
}

function grow(points, grid, starts) {
  const nodes = new Map(); const used = new Set()
  const put = (i, j, idx, u, v) => { nodes.set(i * 4096 + j, { i, j, idx, u, v }); used.add(idx) }
  for (const s of starts) put(s.i, s.j, s.idx, s.u, s.v)
  const queue = starts.map(s => [s.i, s.j])
  const DIR = [[1, 0], [-1, 0], [0, 1], [0, -1]]
  for (let head = 0; head < queue.length; head++) {
    const [i, j] = queue[head]; const n = nodes.get(i * 4096 + j); const p = points[n.idx]
    for (const [di, dj] of DIR) {
      const key = (i + di) * 4096 + j + dj
      if (nodes.has(key) || Math.abs(i + di) > 90 || Math.abs(j + dj) > 90) continue
      const sx = di * n.u[0] + dj * n.v[0], sy = di * n.u[1] + dj * n.v[1]
      const idx = grid.closest(p.x + sx, p.y + sy, Math.hypot(sx, sy) * 0.24)
      if (idx < 0 || used.has(idx)) continue
      const q = points[idx]; const mx = q.x - p.x, my = q.y - p.y
      const mix = (old, sign) => [old[0] * 0.6 + sign * mx * 0.4, old[1] * 0.6 + sign * my * 0.4]
      put(i + di, j + dj, idx, di ? mix(n.u, di) : n.u, dj ? mix(n.v, dj) : n.v)
      queue.push([i + di, j + dj])
    }
  }
  return [...nodes.values()]
}

// Fit, drop outliers, pull in every spot that sits on the lattice, refit.
function refine(points, nodes) {
  let pairs = nodes.map(n => ({ i: n.i, j: n.j, idx: n.idx }))
  let H = null
  for (let round = 0; round < 6; round++) {
    H = fitHomography(pairs.map(p => [p.i, p.j]), pairs.map(p => [points[p.idx].x, points[p.idx].y]))
    if (!H) return null
    const inv = invert(H); if (!inv) return null
    const found = new Map()
    const tol = round < 2 ? 0.26 : 0.17
    points.forEach((q, idx) => {
      const w = inv[6] * q.x + inv[7] * q.y + inv[8]
      if (!Number.isFinite(w) || Math.abs(w) < 1e-9) return
      const [a, b] = apply(inv, q.x, q.y); const i = Math.round(a), j = Math.round(b)
      if (Math.abs(i) > 100 || Math.abs(j) > 100) return
      const e = Math.hypot(a - i, b - j); if (e > tol) return
      const key = i * 4096 + j; const old = found.get(key)
      if (!old || old.e > e) found.set(key, { i, j, idx, e })
    })
    // Keep only spots connected to the bulk, so table texture cannot drag the fit.
    pairs = [...found.values()].filter(p => {
      let n = 0
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) if ((di || dj) && found.has((p.i + di) * 4096 + p.j + dj)) n++
      return n >= 2
    })
    if (pairs.length < 24) return null
  }
  const err = pairs.reduce((s, p) => { const [x, y] = apply(H, p.i, p.j); return s + Math.hypot(x - points[p.idx].x, y - points[p.idx].y) }, 0) / pairs.length
  return { H, pairs, err }
}

// The same grid on better spots: start from every place already known and grow on, step
// by step, so that the steps can get longer towards the near end. All holes of a board
// hold about the same darkness for their size; grain, dust and letters hold less.
function regrow(points, { H, pairs }, cell) {
  const inverse = invert(H); if (!inverse) return null
  const near = []
  for (const p of points) { const [a, b] = apply(inverse, p.x, p.y); if (!(Math.abs(a) < 90 && Math.abs(b) < 90)) continue; const step = pitchAt(H, a, b); if (p.size < step * 0.95) near.push({ p, dark: p.ink / (step * step), on: Math.hypot(a - Math.round(a), b - Math.round(b)) < 0.2, key: Math.round(a) * 4096 + Math.round(b) }) }
  const known = new Set(pairs.map(p => p.i * 4096 + p.j)), sure = near.filter(n => n.on && known.has(n.key)).map(n => n.dark).sort((x, y) => x - y)
  if (sure.length < 24) return null
  const usual = sure[Math.floor(sure.length * 0.7)], holes = near.filter(n => n.dark > usual * 0.38 && n.dark < usual * 2.6).map(n => n.p)
  const grid = new Grid(holes, cell), used = new Set(), starts = []
  for (const { i, j } of pairs) {
    const [x, y] = apply(H, i, j), [ux, uy] = apply(H, i + 0.5, j), [lx, ly] = apply(H, i - 0.5, j), [vx, vy] = apply(H, i, j + 0.5), [mx, my] = apply(H, i, j - 0.5), idx = grid.closest(x, y, pitchAt(H, i, j) * 0.2)
    if (idx >= 0 && !used.has(idx)) { used.add(idx); starts.push({ i, j, idx, u: [ux - lx, uy - ly], v: [vx - mx, vy - my] }) }
  }
  if (starts.length < 24) return null
  const fit = refine(holes, grow(holes, grid, starts))
  return fit && { fit, points: holes }
}

// On a steep view the lattice may have grown along a diagonal of the board.
// A breadboard is a square grid, so pick the axes that a real camera would see square.
const SHEARS = [[1, 1, 0, 1], [1, -1, 0, 1], [1, 0, 1, 1], [1, 0, -1, 1]]
function straighten(fit, w, h) {
  let { H, pairs } = fit
  for (let round = 0; round < 4; round++) {
    let best = axisSkew(H, w, h) - 0.05, pick = null
    for (const [a, b, c, d] of SHEARS) { const s = axisSkew(mul(H, [a, b, 0, c, d, 0, 0, 0, 1]), w, h); if (s < best) { best = s; pick = [a, b, c, d] } }
    if (!pick) break
    const [a, b, c, d] = pick
    H = mul(H, [a, b, 0, c, d, 0, 0, 0, 1])
    pairs = pairs.map(p => ({ ...p, i: d * p.i - b * p.j, j: a * p.j - c * p.i }))   // determinant is 1
  }
  return { ...fit, H, pairs }
}

// Which lattice axis is "across the rows", and where is row j?
function matchPattern(fit) {
  let best = null
  const wanted = new Set(Object.values(ROW_V))
  for (const across of ['j', 'i']) {
    const along = across === 'j' ? 'i' : 'j'
    const count = new Map(); let lo = Infinity, hi = -Infinity
    for (const p of fit.pairs) { const r = p[across]; if (!count.has(r)) count.set(r, 0); count.set(r, count.get(r) + 1); lo = Math.min(lo, r); hi = Math.max(hi, r) }
    for (let off = lo - 6; off <= hi; off++) {
      let inside = 0, rowsHit = 0, gap = 0
      for (const r of wanted) { const c = count.get(off + r) || 0; inside += c; if (c >= 4) rowsHit++ }
      for (const r of [5, 6]) gap += count.get(off + r) || 0
      for (const r of [-1, 12]) gap += (count.get(off + r) || 0) * 0.8
      const score = inside - 3 * gap
      if (rowsHit >= 7 && (!best || score > best.score)) best = { across, along, off, score, inside, rowsHit }
    }
  }
  return best
}

const SWAP = [0, 1, 0, 1, 0, 0, 0, 0, 1]
const shift = (du, dv) => [1, 0, du, 0, 1, dv, 0, 0, 1]
const mul = (A, B) => [0, 1, 2].flatMap(r => [0, 1, 2].map(c => A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c]))

// Returns { H, columns, boardId, inliers, error } where H maps board (u, v) to pixels.
export function findBoard(frame, previous = null) {
  const { data, width: w, height: h } = frame
  const gray = toGray(data, w * h)
  const I = integral(gray, w, h), S = integralSquares(gray, w, h)
  const radii = previous ? [previous.radius] : [Math.round(w / 110), Math.round(w / 64), Math.round(w / 40)]
  let best = null
  for (const radius of radii) {
    const points = darkBlobs(gray, I, S, w, h, radius)
    if (points.length < 40) continue
    const grid = new Grid(points, Math.max(8, radius))
    const seeds = findSeeds(points, grid, radius * 4)
    let tried = 0
    const covered = new Set()
    for (const s of seeds) {
      if (covered.has(s.i)) continue
      if (++tried > 14) break
      const nodes = grow(points, grid, [{ i: 0, j: 0, idx: s.i, u: s.u, v: s.v }])
      nodes.forEach(n => covered.add(n.idx))
      if (nodes.length < 24) continue
      let fit = refine(points, nodes)
      if (!fit) continue
      fit = straighten(fit, w, h)
      const pattern = matchPattern(fit)
      if (!pattern) continue
      if (!best || pattern.score > best.pattern.score) best = { fit, pattern, radius, points, gray }
    }
    if (best && best.pattern.inside > 150) break
  }
  if (!best) return null
  // Seen steeply, holes at the near end are much bigger than at the far end. Look
  // again for spots of that size, so that the grid grows to the near end.
  for (let again = 0; again < 3; again++) {
    const near = Math.max(...best.fit.pairs.map(p => pitchAt(best.fit.H, p.i, p.j))) * 1.3, small = best.radius < near * 0.42
    if (again && !small) break
    const radius = small ? Math.round(near * 0.55) : best.radius, next = regrow(small ? darkBlobs(gray, I, S, w, h, radius) : best.points, best.fit, radius), pattern = next && matchPattern(next.fit)
    if (!pattern || pattern.inside < best.pattern.inside * 0.85) break
    best = { fit: next.fit, pattern, radius, points: next.points, gray }
  }
  const found = normalise(best, w, h)
  return found && polish(found, w, h, radius => darkBlobs(gray, I, S, w, h, radius))
}

// A grid laid out by a person, pulled onto the holes of the photo. Null where too few can be seen.
// along: the grid is right where it is but has to get longer, so it walks on from hole to hole.
export function settle({ data, width: w, height: h }, H, columns, along = false) {
  const gray = toGray(data, w * h), I = integral(gray, w, h), S = integralSquares(gray, w, h), spotsOf = radius => darkBlobs(gray, I, S, w, h, radius), start = { H, columns, radius: 0, points: [] }
  let walked = []
  if (along) { start.radius = Math.round(pitchAt(H, BOARDS.half.columns / 2, LAST_V / 2) * 0.5); start.points = spotsOf(start.radius); const way = followStrip(H, start.points); start.H = way.H; walked = way.known.filter(s => s.u >= 0 && s.u < columns).map(({ u, v, p }) => [u, v, p.x, p.y]) }
  const found = polish(start, w, h, spotsOf); return found.spots.length < 60 ? null : { ...found, gray, spots: walked.length > found.spots.length * 0.6 ? walked : found.spots }
}

// Now that the whole board is known, use every hole of it, the big near ones as well.
function polish(found, w, h, spotsOf) {
  const { columns } = found, ends = []
  for (let u = 0; u < columns; u += 3) for (const v of [0, LAST_V]) { const [x, y] = apply(found.H, u, v); if (x > 0 && y > 0 && x < w && y < h) ends.push(pitchAt(found.H, u, v)) }
  const near = Math.max(...ends)
  if (found.radius < near * 0.42) { found.radius = Math.round(near * 0.5); found.points = spotsOf(found.radius) }
  for (const reach of [0.4, 0.34, 0.28]) {
    const spots = matchSpots(found.H, columns, found.points, reach), H = spots.length > 40 && fitHomography(spots.map(s => [s[0], s[1]]), spots.map(s => [s[2], s[3]]))
    if (!H) break
    found.H = H
  }
  found.spots = matchSpots(found.H, columns, found.points)
  return found
}

// Pixels from one hole to the next around (u, v).
export function pitchAt(H, u, v) { const a = apply(H, u, v), b = apply(H, u + 0.5, v), c = apply(H, u, v + 0.5); return 2 * Math.sqrt(Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))) }

const N = 9                       // samples across one lattice position
const REACH = 0.9                 // size of the sampled square, in pitches
function samplePatch(gray, w, h, H, u, v, out) {
  let n = 0
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const a = u + ((x + 0.5) / N - 0.5) * REACH, b = v + ((y + 0.5) / N - 0.5) * REACH
    const z = H[6] * a + H[7] * b + H[8], px = (H[0] * a + H[1] * b + H[2]) / z - 0.5, py = (H[3] * a + H[4] * b + H[5]) / z - 0.5
    const ix = Math.floor(px), iy = Math.floor(py)
    if (ix < 0 || iy < 0 || ix >= w - 1 || iy >= h - 1) return null
    const fx = px - ix, fy = py - iy, q = iy * w + ix
    out[n++] = (gray[q] * (1 - fx) + gray[q + 1] * fx) * (1 - fy) + (gray[q + w] * (1 - fx) + gray[q + w + 1] * fx) * fy
  }
  let mean = 0; for (const g of out) mean += g; mean /= out.length
  let norm = 0; for (let i = 0; i < out.length; i++) { out[i] -= mean; norm += out[i] * out[i] }
  norm = Math.sqrt(norm)
  out.contrast = norm / (mean + 8)
  // Too little contrast to say anything about shape.
  if (norm < (1.2 + mean * 0.01) * N) return out.fill(0)
  for (let i = 0; i < out.length; i++) out[i] /= norm
  return out
}

// How much every lattice position looks like the holes of this very board, under
// this light and from this angle. `shape` is 1 for the same picture and 0 for nothing
// like it; `contrast` is how strongly it stands out. Null outside the frame.
// Holes look different at the near and the far end, so each is compared with the
// examples closest to it along the board.
export function makeLikeness(gray, w, h, H, examples) {
  const patches = examples.map(([u, v]) => ({ u, p: samplePatch(gray, w, h, H, u, v, new Float32Array(N * N)) })).filter(e => e.p).sort((a, b) => a.u - b.u), BAND = 6, memo = new Map()
  const templateAt = band => {
    if (memo.has(band)) return memo.get(band)
    const by = patches.map(e => ({ e, d: Math.abs(e.u - band * BAND) })).sort((a, b) => a.d - b.d), few = by.slice(0, Math.max(36, by.findLastIndex(q => q.d <= BAND) + 1)).map(q => q.e.p), t = new Float32Array(N * N)
    for (let i = 0; i < t.length; i++) { const c = few.map(p => p[i]).sort((a, b) => a - b); t[i] = c[c.length >> 1] || 0 }
    let mean = 0; for (const g of t) mean += g; mean /= t.length
    let norm = 0; for (let i = 0; i < t.length; i++) { t[i] -= mean; norm += t[i] ** 2 }
    norm = Math.sqrt(norm) || 1; for (let i = 0; i < t.length; i++) t[i] /= norm
    memo.set(band, t); return t
  }
  const buffer = new Float32Array(N * N)
  return (u, v) => {
    const p = samplePatch(gray, w, h, H, u, v, buffer); if (!p) return null
    const template = templateAt(Math.round(u / BAND)); let s = 0; for (let i = 0; i < p.length; i++) s += p[i] * template[i]
    return { shape: s, contrast: p.contrast }
  }
}

// By how many rows is the strip off? Printed numbers also make a row of dark spots, but
// they are fainter than holes, and the gap in the middle has none.
function rowSlip(likeness, columns) {
  const strip = Object.values(ROW_V), look = new Map(), at = v => { if (!look.has(v)) look.set(v, columns.map(c => likeness(c, v)).filter(Boolean)); return look.get(v) }
  const all = strip.flatMap(at).filter(s => s.shape > 0.6).map(s => s.contrast).sort((a, b) => a - b), usual = all[Math.floor(all.length * 0.6)] || 1
  const value = s => { const a = Math.max(-0.35, Math.min(1, (s.shape - 0.35) / 0.5)); return a <= 0 ? a : a * Math.exp(-((Math.min(0, Math.log((s.contrast + 1e-3) / usual)) / 0.5) ** 2)) }
  const row = v => { const l = at(v); return l.length > 3 ? l.reduce((a, s) => a + value(s), 0) / l.length : 0 }
  let slip = 0, best = -Infinity
  for (const d of [0, 1, -1, 2, -2, 3, -3]) { const s = strip.reduce((a, v) => a + row(v + d), 0) - 2 * (row(5 + d) + row(6 + d)) - row(-1 + d) - row(LAST_V + 1 + d); if (s > best + (d ? 0.4 : 0)) { best = s; slip = d } }
  return slip
}

// The power rails run along the whole board, so they show its length and its ends also
// where parts hide the strip. Returns how well a board placed at column o explains what
// lies beside the strip; small boards have no rails at all.
function railEvidence(likeness, from, to) {
  const memo = new Map(), sides = [-1, 1].map(sign => [2.5, 2.8, 3.1].map(near => ({ sign, near })))
  const at = (near, sign, half) => {                   // half: column in steps of 0.5
    const key = half * 64 + Math.round(near * 10) * (sign < 0 ? 100003 : 300007); if (memo.has(key)) return memo.get(key)
    let sum = 0, n = 0; for (const row of [near, near + 1]) { const s = likeness(half / 2, sign < 0 ? -row : LAST_V + row); if (s) { sum += Math.max(0, Math.min(1, (s.shape - 0.45) / 0.4)); n++ } }
    const value = n ? { sum, n } : null; memo.set(key, value); return value
  }
  return (o, board) => {
    let total = 0
    for (const side of sides) {
      const scores = []
      for (const { near, sign } of side) for (const d of board.railGroups ? [-1, 0, 1] : [0, 1]) {
        const start = 2 * (o + board.railStart) + d, end = start + 2 * (board.railGroups * 6 - 2); let score = 0
        for (let h = 2 * from + Math.abs(start % 2); h <= 2 * to; h += 2) {
          const s = at(near, sign, h); if (!s) continue
          const k = (h - start) / 2, inside = board.railGroups && k >= 0 && h <= end && k % 6 !== 5
          score += inside ? s.sum - 0.3 * s.n : -s.sum
        }
        scores.push(score)
      }
      // No rails in sight is no proof; rails beside a board that has none is.
      total += board.railGroups ? Math.max(0, ...scores) : Math.min(...scores)
    }
    return total
  }
}

// Breadboards come in a few lengths. Slide each known length along the strip and
// keep the placement that explains the picture: holes inside, no holes outside.
function placeColumns(likeness, lo, hi, boards = Object.values(BOARDS)) {
  const rows = Object.values(ROW_V)
  const cache = new Map()
  const looks = c => { if (!cache.has(c)) cache.set(c, rows.map(v => likeness(c, v))); return cache.get(c) }
  // What a hole of this board usually stands out by; light and distance change it a lot, but not fivefold.
  const sure = []; for (let c = lo; c <= hi; c++) for (const s of looks(c)) if (s && s.shape > 0.85) sure.push(s.contrast)
  const typical = sure.sort((a, b) => a - b)[Math.floor(sure.length * 0.6)] || 0
  const memo = new Map()
  // 10 = a full column of holes, below 0 = no holes, null = out of frame. Printed
  // letters can have the right shape but are much fainter or darker than the holes
  // beside them, so contrast is compared with the neighbouring columns.
  const evidence = c => {
    if (!memo.has(c)) {
      const own = looks(c).filter(Boolean)
      const around = []
      for (let k = c - 4; k <= c + 4; k++) if (k !== c) for (const s of looks(k)) if (s && s.shape > 0.85) around.push(s.contrast)
      const usual = Math.max(typical * 0.2, around.length > 5 ? around.sort((x, y) => x - y)[around.length >> 1] : 0)
      let n = 0
      for (const s of own) {
        const value = Math.max(-0.35, Math.min(1, (s.shape - 0.35) / 0.5))
        const odd = usual && value > 0 ? Math.abs(Math.log((s.contrast + 1e-3) / usual)) : 0
        n += value * Math.exp(-((odd / 0.5) ** 2))
      }
      memo.set(c, own.length >= 5 ? n * 10 / own.length : null)
    }
    return memo.get(c)
  }
  const outside = c => 1.6 * Math.max(0, evidence(c) || 0)
  // The matched spots may end early, or run on into a patterned table: find the full
  // columns themselves, so that the true ends are among the placements tried.
  while (lo > -140 && (evidence(lo - 1) || 0) > 5) lo--
  while (hi < 140 && (evidence(hi + 1) || 0) > 5) hi++
  let first = lo, last = hi
  while (first < last && (evidence(first) ?? 9) < 2) first++
  while (last > first && (evidence(last) ?? 9) < 2) last--
  const beside = railEvidence(likeness, lo - 66, hi + 66)
  let best = null
  for (const board of boards) {
    const length = board.columns
    const starts = [lo, hi - length + 1, first, last - length + 1]
    for (let o = Math.min(...starts) - 4; o <= Math.max(...starts) + 4; o++) {
      let score = 0, empty = 0, hidden = 0
      for (let c = o; c < o + length; c++) {
        const n = evidence(c)
        if (n === null) { hidden++; score -= 0.5; continue }
        // A column with no holes at all speaks against this placement.
        score += n < 2 ? n - 2 : n; if (n < 1) empty++
      }
      for (let k = 1; k <= 4; k++) score -= outside(o - k) + outside(o + length - 1 + k)
      for (let c = lo; c <= hi; c++) if (c < o - 4 || c > o + length + 3) score -= outside(c)
      score += beside(o, board)
      if (!best || score > best.score) best = { score, first: o, columns: length, boardId: board.id, empty, hidden }
    }
  }
  return best
}

// Follow the strip column by column, starting where the holes are seen best. Parts often
// cover a band across the middle and a lens bends the board a little, so the place of the
// next columns is judged from the columns just before them, not from one stiff grid.
function followStrip(H, points) {
  const rows = new Set(Object.values(ROW_V))
  const fit = list => list.length > 30 && fitHomography(list.map(s => [s.u, s.v]), list.map(s => [s.p.x, s.p.y]))
  const place = M => { const inverse = invert(M); return inverse ? points.map(p => { const [a, b] = apply(inverse, p.x, p.y); return { p, a, b } }) : [] }
  const take = (placed, lo, hi, reach, da = 0, db = 0) => {          // the nearest spot of every hole in these columns
    const best = new Map()
    for (const q of placed) { const a = q.a - da, b = q.b - db, u = Math.round(a), v = Math.round(b), e = Math.hypot(a - u, b - v); if (u < lo || u > hi || e > reach || !rows.has(v)) continue; const key = u * 64 + v, old = best.get(key); if (!old || e < old.e) best.set(key, { u, v, p: q.p, e }) }
    return [...best.values()]
  }
  const all = take(place(H), -140, 140, 0.15), count = new Map(), wide = 10; for (const s of all) count.set(s.u, (count.get(s.u) || 0) + 1)
  let start = 0, most = 0
  for (const u of count.keys()) { let n = 0; for (let k = 0; k < wide; k++) n += count.get(u + k) || 0; if (n > most) { most = n; start = u } }
  const known = all.filter(s => s.u >= start && s.u < start + wide)
  if (known.length < 40) return { H, known: all }
  for (const d of [1, -1]) {
    let edge = d * Math.max(...known.map(s => d * s.u)), gap = 0, placed = null
    while (gap < 23) {                // the longest modules cover some twenty rows
      if (!placed) { const near = known.filter(s => Math.abs(s.u - edge) < 14), M = fit([...known, ...near, ...near, ...near]); if (!M) break; placed = place(M) }
      const next = edge + d * (gap + 1)
      if (!gap) {
        const column = take(placed, next, next, 0.28)
        if (column.length >= 3) { known.push(...column); edge = next; placed = null } else gap = 1
        continue
      }
      // Beyond a covered band all columns may be off by the same part of a step.
      const lo = d > 0 ? next : next - 7, hi = lo + 7, ahead = placed.filter(q => q.a > lo - 0.5 && q.a < hi + 0.5 && q.b > -0.5 && q.b < LAST_V + 0.5)
      const middle = k => { let c = 0, s = 0; for (const q of ahead) { c += Math.cos(q[k] * 2 * Math.PI); s += Math.sin(q[k] * 2 * Math.PI) } return { by: Math.atan2(s, c) / (2 * Math.PI), sure: Math.hypot(c, s) / (ahead.length || 1) } }
      const a = middle('a'), b = middle('b'), found = ahead.length >= 24 && a.sure > 0.6 && b.sure > 0.6 ? take(placed, lo, hi, 0.25, a.by, b.by) : []
      if (found.length >= 24) { known.push(...found); edge = d * Math.max(...found.map(s => d * s.u)); gap = 0; placed = null } else gap++
    }
  }
  return { H: fit(known) || H, known }
}

function normalise({ fit, pattern, radius, points, gray }, w, h) {
  const { across, along } = pattern; let { off } = pattern
  const rows = new Set(Object.values(ROW_V))
  let H = fit.H
  if (across === 'i') H = mul(H, SWAP)           // now the first coordinate runs along the columns
  H = mul(H, shift(0, off))                      // row j at v=0
  let onStrip = fit.pairs.filter(p => rows.has(p[across] - off))
  if (onStrip.length < 40) return null
  const middle = onStrip.map(p => p[along]).sort((a, b) => a - b), sample = []
  for (let k = 0; k < 14; k++) sample.push(middle[Math.floor(middle.length * (k + 2) / 18)])
  const wrong = rowSlip(makeLikeness(gray, w, h, H, onStrip.map(p => [p[along], p[across] - off])), [...new Set(sample)])
  if (wrong) { off += wrong; H = mul(H, shift(0, wrong)); onStrip = fit.pairs.filter(p => rows.has(p[across] - off)); if (onStrip.length < 40) return null }
  const strip = followStrip(H, points); H = strip.H
  const columnsSeen = strip.known.map(s => s.u).sort((a, b) => a - b)
  const lo = columnsSeen[Math.floor(columnsSeen.length * 0.01)], hi = columnsSeen[Math.ceil(columnsSeen.length * 0.99) - 1]
  const likeness = makeLikeness(gray, w, h, H, strip.known.map(s => [s.u, s.v]))
  const placed = placeColumns(likeness, lo, hi)
  if (!placed || placed.empty > placed.columns * 0.6) return null
  const { first, columns, boardId, hidden } = placed
  H = mul(H, shift(first, 0))                    // column 1 at u=0
  // No mirror images: board (u right, v down) must turn the same way as pixels.
  const [x0, y0] = apply(H, 0, 0), [x1, y1] = apply(H, 1, 0), [x2, y2] = apply(H, 0, 1)
  if ((x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0) < 0) H = mul(H, [-1, 0, columns - 1, 0, 1, 0, 0, 0, 1])
  H = H.map(v => v / H[8])
  return { H, columns, boardId, hidden, inliers: fit.pairs.length, strip: onStrip.length, error: fit.err, radius, points, gray, spots: matchSpots(H, columns, points) }
}

// Every dark spot that sits on a strip hole, as [u, v, x, y].
export function matchSpots(H, columns, points, reach = 0.34) {
  const inverse = invert(H); if (!inverse) return []
  const rows = new Set(Object.values(ROW_V)), best = new Map()
  for (const p of points) {
    const [a, b] = apply(inverse, p.x, p.y), u = Math.round(a), v = Math.round(b)
    if (u < 0 || u >= columns || !rows.has(v)) continue
    const e = Math.hypot(a - u, b - v); if (e > reach) continue
    const key = u * 64 + v; const old = best.get(key)
    if (!old || e < old.e) best.set(key, { e, spot: [u, v, p.x, p.y] })
  }
  return [...best.values()].map(m => m.spot)
}

// How full of dark spots are the strip, the gap in its middle and the columns at and
// just beyond its ends? A sudden change between two frames means the grid slipped.
export function census(H, columns, points, w, h) {
  const inverse = invert(H), hit = new Set(), strip = Object.values(ROW_V), key = (u, v) => (u + 4) * 64 + v + 4
  for (const p of points) { const [a, b] = apply(inverse, p.x, p.y), u = Math.round(a), v = Math.round(b); if (u >= -1 && u <= columns && v >= 0 && v <= LAST_V && Math.hypot(a - u, b - v) < 0.3) hit.add(key(u, v)) }
  const share = (us, vs) => { let n = 0, on = 0; for (const u of us) for (const v of vs) { const [x, y] = apply(H, u, v); if (x < 2 || y < 2 || x > w - 3 || y > h - 3) continue; n++; if (hit.has(key(u, v))) on++ } return n > 3 ? on / n : null }
  const all = Array.from({ length: columns }, (_, u) => u)
  return { filled: share(all, strip), marks: [share(all, [5]), share(all, [6]), share([-1], strip), share([0], strip), share([columns - 1], strip), share([columns], strip)] }
}

// A grid looks the same one hole further on. After a jump, only the edges of the
// strip and the gap in the middle tell whether the numbers still fit: returns by how
// many columns and rows they are off.
export function gridSlip(gray, w, h, H, columns, boardId) {
  const rows = Object.values(ROW_V), examples = []
  for (let c = 3; c < columns - 3; c += 2) for (const v of rows) examples.push([c, v])
  const likeness = makeLikeness(gray, w, h, H, examples), columnsToTry = []; for (let c = 4; c < columns - 4; c += 2) columnsToTry.push(c)
  const dv = rowSlip(likeness, columnsToTry), along = dv ? (u, v) => likeness(u, v + dv) : likeness, placed = placeColumns(along, 0, columns - 1, [BOARDS[boardId]])
  return { du: placed && placed.hidden < columns * 0.4 ? placed.first : 0, dv }
}
export const shiftGrid = (H, du, dv) => { const R = mul(H, shift(du, dv)); return R.map(v => v / R[8]) }

// The board frame moved along the strip by whole columns.
export const slideColumns = (H, by) => { const R = mul(H, shift(by, 0)); return R.map(v => v / R[8]) }

// Spots for a board whose place in the last frame is known: much cheaper than searching.
export function spotsNear(frame, radius) {
  const { data, width: w, height: h } = frame, gray = toGray(data, w * h)
  return { gray, points: darkBlobs(gray, integral(gray, w, h), integralSquares(gray, w, h), w, h, radius) }
}

// The same board seen with row a on top is the same plane turned by 180 degrees.
export const turnAround = (H, columns) => { const R = mul(H, [-1, 0, columns - 1, 0, -1, LAST_V, 0, 0, 1]); return R.map(v => v / R[8]) }
