// Finds the way of a wire, a resistor or a lamp in the photo, from the cut-out of
// everything that lies on the board: the cheapest way from leg to leg that stays on
// the part, and in the middle of it.
import { LAST_V } from '../core/board.js'

const FINE = 7                       // cells from one hole to the next
const isPin = end => !end || end.startsWith('pin:')

export function follower(cut, w, h, lens) {
  const pitch = lens.pitch(lens.columns / 2, LAST_V / 2), cell = Math.max(1, pitch / FINE), W = Math.floor(w / cell), Hh = Math.floor(h / cell), solid = new Float32Array(W * Hh), vivid = new Float32Array(W * Hh), tint = new Float32Array(W * Hh * 3)
  for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) {
    let a = 0, n = 0, c = 0; const sum = [0, 0, 0]
    for (let y = Math.floor(j * cell); y < (j + 1) * cell && y < h; y += 2) for (let x = Math.floor(i * cell); x < (i + 1) * cell && x < w; x += 2) { const q = (y * w + x) * 4; n++; a += cut[q + 3]; for (let t = 0; t < 3; t++) sum[t] += cut[q + t]; c += Math.max(cut[q], cut[q + 1], cut[q + 2]) - Math.min(cut[q], cut[q + 1], cut[q + 2]) }
    solid[j * W + i] = a / n / 255; vivid[j * W + i] = c / n / 255; for (let t = 0; t < 3; t++) tint[(j * W + i) * 3 + t] = sum[t] / n / 255
  }
  // Only what lies on the board counts; beside it the cut-out knows nothing.
  const inside = new Uint8Array(W * Hh), [over, under] = ['top', 'bottom'].map(side => lens.edge(side) - 0.2), net = [[-1, -over], [lens.columns, -over], [lens.columns, LAST_V + under], [-1, LAST_V + under]].map(p => lens.at(...p))
  for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) { const x = (i + 0.5) * cell, y = (j + 0.5) * cell; let s = false; for (let k = 0, m = 3; k < 4; m = k++) if ((net[k][1] > y) !== (net[m][1] > y) && x < (net[m][0] - net[k][0]) * (y - net[k][1]) / (net[m][1] - net[k][1]) + net[k][0]) s = !s; inside[j * W + i] = s ? 1 : 0 }
  const on = solid.map((s, k) => (inside[k] ? s : 0)), depth = deep(on, W, Hh)
  const cellOf = ([x, y]) => [Math.max(0, Math.min(W - 1, Math.floor(x / cell))), Math.max(0, Math.min(Hh - 1, Math.floor(y / cell)))], spotOf = k => [(k % W + 0.5) * cell, (Math.floor(k / W) + 0.5) * cell]
  // Anything thicker than two wires side by side is not a wire: a hand, a probe, a chip.
  // The head of a lamp may be thicker, above all one that stands close to the camera.
  const thicker = (limit, rim = 0) => { const out = new Uint8Array(W * Hh); for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) { if (depth[j * W + i] <= FINE * limit) continue; const r = depth[j * W + i] + rim; for (let b = Math.ceil(-r); b <= r; b++) for (let a = Math.ceil(-r); a <= r; a++) if (a * a + b * b <= r * r && i + a >= 0 && j + b >= 0 && i + a < W && j + b < Hh) out[(j + b) * W + i + a] = 1 } return out }
  const bulk = { led: thicker(2.1), resistor: thicker(1.15), wire: thicker(2) }, stout = thicker(0.3, 1)
  let taken = new Uint8Array(W * Hh)   // where another part was found to lie; 2: there, but right at a hole of this one
  // A way over bare board is dear, one across another part less so: parts do cross. The
  // legs of a resistor are thin, only its short body is not: thick places cost more.
  const price = (k, type) => { const part = bulk[type][k] ? 0 : Math.min(1, on[k] / 0.5), thick = type === 'resistor' && stout[k]; return (thick ? 9 : 1 + 4 / (1 + depth[k])) * (taken[k] === 1 ? (thick ? 3 : 1.8) : 1) + 42 * (1 - part) ** 2 }

  // Cheapest ways from one place to everywhere within reach.
  function spread(from, reach, type) {
    const [i0, j0] = cellOf(from), cost = new Float64Array(W * Hh).fill(Infinity), back = new Int32Array(W * Hh).fill(-1), heap = new Heap(), start = j0 * W + i0; cost[start] = 0; heap.push(start, 0)
    while (heap.size) {
      const [k, c] = heap.pop(); if (c > cost[k]) continue; const i = k % W, j = Math.floor(k / W)
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const p = i + a, q = j + b, n = q * W + p; if ((!a && !b) || p < 0 || q < 0 || p >= W || q >= Hh || Math.hypot(p - i0, q - j0) > reach) continue; const next = c + price(n, type) * Math.hypot(a, b); if (next < cost[n]) { cost[n] = next; back[n] = k; heap.push(n, next) } }
    }
    return { cost, way: to => trail(back, to) }
  }
  const trail = (back, to) => { const out = []; for (let k = to; k >= 0; k = back[k]) out.push(k); return out.reverse() }
  const held = way => way.filter(k => on[k] > 0.45).length / way.length
  const soft = (points, ends) => { let p = points; for (let n = 0; n < 3; n++) p = p.map((_, k) => { const a = p[Math.max(0, k - 2)], b = p[k], c = p[Math.min(p.length - 1, k + 2)]; return [(a[0] + 2 * b[0] + c[0]) / 4, (a[1] + 2 * b[1] + c[1]) / 4] }); return [...(ends[0] ? [ends[0]] : []), ...p.filter((_, k) => k % 2 === 0), ...(ends[1] ? [ends[1]] : [])] }

  // The head: the thickest colourful place that hangs on both legs.
  function lamp(ends) {
    const [a, b] = ends.map(e => lens.hole(e)), from = spread([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], 9 * FINE, 'led'); let best = -1, most = 0
    for (let k = 0; k < on.length; k++) { if (!Number.isFinite(from.cost[k]) || on[k] < 0.5 || depth[k] < FINE * 0.45 || bulk.led[k]) continue; const score = Math.min(depth[k], FINE * 1.9) / FINE * (0.35 + vivid[k]) - 0.0025 * from.cost[k]; if (score > most) { most = score; best = k } }
    if (best < 0 || held(from.way(best)) < 0.5) return null
    // The middle of the head, not just its thickest cell.
    const [ci, cj] = [best % W, Math.floor(best / W)], r = Math.ceil(FINE * 0.8); let sx = 0, sy = 0, n = 0
    for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) { const k = j * W + i; if (i < 0 || j < 0 || i >= W || j >= Hh || on[k] < 0.5 || vivid[k] < vivid[best] * 0.6) continue; sx += i; sy += j; n++ }
    return { at: n ? [(sx / n + 0.5) * cell, (sy / n + 0.5) * cell] : spotOf(best), size: Math.min(FINE * 1.8, Math.max(FINE * 0.7, depth[best])) * cell }
  }

  function between(a, b, reach, type) { const s = spread(a, reach, type), [i, j] = cellOf(b), k = j * W + i; return Number.isFinite(s.cost[k]) ? s.way(k) : [] }

  // A resistor has a body: the way has to lead through something thicker than a leg.
  function throughBody(a, b, reach) {
    const s = spread(a, reach, 'resistor'), e = spread(b, reach, 'resistor'); let best = -1, least = Infinity
    for (let k = 0; k < on.length; k++) { if (on[k] < 0.5 || taken[k] || bulk.resistor[k] || depth[k] < FINE * 0.32) continue; const c = s.cost[k] + e.cost[k] - 80 * Math.min(0.5, depth[k] / FINE); if (c < least) { least = c; best = k } }
    return best < 0 ? [] : centred([...s.way(best), ...e.way(best).reverse()])
  }
  // The cheapest way hugs the edge of a thick place. The line belongs in its middle.
  function centred(way) {
    return way.map((k, n) => {
      const a = way[Math.max(0, n - 4)], b = way[Math.min(way.length - 1, n + 4)], dx = b % W - a % W, dy = Math.floor(b / W) - Math.floor(a / W), l = Math.hypot(dx, dy); if (!l || !stout[k]) return k; let best = k, most = depth[k]
      for (const side of [-1, 1]) for (let o = 1; o <= FINE * 0.9; o++) { const i = Math.round(k % W - dy / l * o * side), j = Math.round(Math.floor(k / W) + dx / l * o * side), q = j * W + i; if (i < 0 || j < 0 || i >= W || j >= Hh || on[q] < 0.5 || taken[q]) break; if (depth[q] > most + 0.01) { most = depth[q]; best = q } }
      return best
    })
  }

  // How a cell looks, with light and shade counting for little.
  const look = k => { const r = tint[k * 3], g = tint[k * 3 + 1], b = tint[k * 3 + 2], m = (r + g + b) / 3; return [(r - g) / (m + 0.15), (g - b) / (m + 0.15), 0.35 * Math.log(m + 0.05)] }
  const apart = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]), middle = all => [0, 1, 2].map(t => all.map(l => l[t]).sort((a, b) => a - b)[all.length >> 1])
  const HOUSING = FINE * 7, black = l => Math.abs(l[0]) + Math.abs(l[1]) < 0.3 && l[2] < -0.33

  // A wire to the Arduino: all ways along what lies on the board, from its hole on. What a
  // wire does not do is counted apart as odd: cross bare board, turn on the spot, look different
  // from itself (own, once that is known; the black housing at its beginning may), run along
  // another part, be as thick as a hand or as thin as dust.
  function roam(from, own) {
    const [i0, j0] = cellOf(from), size = W * Hh, cost = new Float64Array(size).fill(Infinity), back = new Int32Array(size).fill(-1), odd = new Float32Array(size), long = new Float32Array(size), hx = new Float32Array(size), hy = new Float32Array(size), looks = [], heap = new Heap(), start = j0 * W + i0; cost[start] = 0; heap.push(start, 0)
    while (heap.size) {
      const [k, c] = heap.pop(); if (c > cost[k]) continue; const i = k % W, j = Math.floor(k / W), sure = Math.hypot(hx[k], hy[k])
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const p = i + a, q = j + b, n = q * W + p; if ((!a && !b) || p < 0 || q < 0 || p >= W || q >= Hh || !inside[n]) continue
        const step = Math.hypot(a, b), ax = a / step, ay = b / step, turn = long[k] > FINE ? Math.max(0, 0.8 - (hx[k] * ax + hy[k] * ay) / (sure || 1)) : 0
        const bare = (1 - Math.min(1, on[n] / 0.5)) ** 2, there = own && (looks[n] ||= look(n)), other = !own || (long[k] < HOUSING && black(there)) ? 0 : Math.max(0, apart(there, own) - 0.45)
        const strange = odd[k] + (42 * bare + 14 * other + 36 * turn + (bulk.wire[n] ? 5 : 0) + (taken[n] === 1 ? 3 : 0) + (depth[n] < FINE * 0.25 ? 1.5 : 0)) * step; if (strange > 700) continue
        const next = c + (1 + 4 / (1 + depth[n])) * step + strange - odd[k]; if (next >= cost[n]) continue
        cost[n] = next; back[n] = k; odd[n] = strange; long[n] = long[k] + step; hx[n] = hx[k] * 0.85 + ax * 0.15; hy[n] = hy[k] * 0.85 + ay * 0.15; heap.push(n, next)
      }
    }
    return { cost, back, odd, long, hx, hy }
  }

  // The look of a wire, from its first bit. Over the hole there often is a black housing: then
  // it is the look of what comes after the place where that bit changes most clearly. What is
  // black further up than a housing is long is a black wire.
  function ownLook(way) {
    const all = way.map(look), start = Math.round(FINE * 1.5), last = Math.min(all.length - FINE * 2, FINE * 12); if (all.length <= start) return null; let at = 0, most = 0, pair = null
    for (let p = start + FINE; p <= last; p++) {
      const one = all.slice(start, p), two = all.slice(p, p + FINE * 4), a = middle(one), b = middle(two); if (apart(a, b) < 0.3) continue
      const fits = one.filter(l => apart(l, a) < apart(l, b)).length / one.length + two.filter(l => apart(l, b) < apart(l, a)).length / two.length; if (fits > most) { most = fits; at = p; pair = [a, b] }
    }
    return !pair ? middle(all.slice(start, FINE * 8)) : at < HOUSING && black(pair[0]) ? pair[1] : pair[0]
  }

  // A wire has one colour from end to end, only its housing is black. Light and shade do not
  // count as another colour, crossing something does for that short bit: the share of the way
  // that looks different.
  function motley(way) {
    const all = way.slice(Math.round(FINE * 1.5)).map(look), later = all.filter((l, k) => k > FINE * 8 || !black(l)); if (!later.length) return 0
    const usual = middle(later); return later.reduce((sum, l) => sum + Math.min(1.5, Math.max(0, apart(l, usual) - 0.45)), 0) / all.length
  }

  // It is followed twice: first to learn from its beginning how it looks, then along that look.
  // So it does not change over to another wire that it touches or crosses.
  function outwards(from) {
    const first = leave(from, roam(from)), own = first && ownLook(first.way), found = own ? leave(from, roam(from, own)) : first
    if (!found?.out) return found && { way: found.way, odd: found.odd, own }
    // Beside the board by its own look too, and by that of its last bit where the light is another one there, or where that goes on further the same way.
    const mine = own ? onward(found.way, own) : [], late = onward(found.way), end = mine.at(-1), met = mine.length && late.some(k => Math.hypot(k % W - end % W, Math.floor(k / W) - Math.floor(end / W)) < FINE * 0.3)
    return { way: [...found.way, ...(mine.length < FINE * 2 || (met && late.length > mine.length) ? late : mine)], odd: found.odd, own }
  }

  // To where it leaves the board, and of several such places to the one that is least odd for
  // a wire. If it gets lost before, as far as it can be seen.
  function leave(from, s) {
    const [i0, j0] = cellOf(from), passed = new Uint8Array(W * Hh); for (const k of s.back) if (k >= 0) passed[k] = 1
    const off = (i, j) => i < 0 || j < 0 || i >= W || j >= Hh || !inside[j * W + i], ends = []; let best = -1, most = 0, out = null, least = 420
    for (let k = 0; k < on.length; k++) {
      if (!Number.isFinite(s.cost[k]) || on[k] < 0.5 || depth[k] < FINE * 0.14) continue; const i = k % W, j = Math.floor(k / W); const far = Math.hypot(i - i0, j - j0) > 3 * FINE; if (Math.hypot(i - i0, j - j0) < FINE * 0.4) continue
      if (!passed[k]) { const r = FINE * 0.6 / (Math.hypot(s.hx[k], s.hy[k]) || 1); if (off(Math.round(i + s.hx[k] * r), Math.round(j + s.hy[k] * r))) ends.push({ k, far, sum: s.odd[k] + s.long[k] * 0.05 }) }
      const gain = s.long[k] * 3.3 - s.cost[k] * 0.72; if (far && !bulk.resistor[k] && gain > most) { most = gain; best = k }
    }
    // Right beside its hole it leaves the board only when there is no other way at all.
    for (const { k, sum } of ends.filter(e => e.far || best < 0).sort((a, b) => a.sum - b.sum)) { if (sum >= least) break; const way = trail(s.back, k), all = sum + 150 * motley(way); if (all < least) { least = all; out = way } }
    const way = out || (best < 0 ? [] : trail(s.back, best)); return !way.length || held(way) <= 0.8 ? null : { way, out, odd: out ? least : 420 + s.odd[best] }
  }

  // Beside the board nothing is cut out. There a wire is followed by its look, for as long as
  // that is narrow enough to be a wire: on a table of the same colour it is lost at once.
  function onward(way, own = null) {
    const tail = way.slice(-2 * FINE), end = tail.at(-1), start = tail[0], usual = own || middle(tail.map(look)), thick = tail.map(k => depth[k]).sort((a, b) => a - b)[tail.length >> 1], R = Math.ceil(thick * 1.5 + 3), out = []
    let x = end % W, y = Math.floor(end / W), hx = x - start % W, hy = y - Math.floor(start / W), miss = 0, n = Math.hypot(hx, hy) || 1; hx /= n; hy /= n
    const same = (i, j) => { const p = Math.round(i), q = Math.round(j); if (p < 0 || q < 0 || p >= W || q >= Hh) return null; return apart(look(q * W + p), usual) < 0.45 }
    while (out.length < 14 * FINE) {
      const at = o => same(x + hx - hy * o, y + hy + hx * o); if (at(0) === null) break; let from = null
      for (let d = 0; d <= R / 2 && from === null; d++) from = at(d) ? d : at(-d) ? -d : null
      let a = from, b = from; if (from !== null) { while (a > -2 * R && at(a - 1)) a--; while (b < 2 * R && at(b + 1)) b++ }
      const seen = from !== null && b - a < 2 * R; miss = seen ? 0 : miss + 1; if (miss > FINE * 0.7) { out.splice(-miss + 1); break }
      const o = seen ? (a + b) / 2 * 0.5 : 0, tx = hx - hy * o, ty = hy + hx * o; x += hx - hy * o * 0.6; y += hy + hx * o * 0.6; n = Math.hypot(tx, ty); hx = hx * 0.86 + tx / n * 0.14; hy = hy * 0.86 + ty / n * 0.14; n = Math.hypot(hx, hy); hx /= n; hy /= n
      const k = Math.round(y) * W + Math.round(x); if (Math.round(x) < 0 || Math.round(y) < 0 || Math.round(x) >= W || Math.round(y) >= Hh) break; out.push(k)
    }
    return out
  }

  // The cells of a way and what beside it has the same colour, but never the last bit of
  // another leg before it goes into its hole.
  const alike = (k, n) => Math.abs(tint[k * 3] - tint[n * 3]) + Math.abs(tint[k * 3 + 1] - tint[n * 3 + 1]) + Math.abs(tint[k * 3 + 2] - tint[n * 3 + 2]) < 0.7
  const claim = (way, spare) => { for (const k of way) { const i = k % W, j = Math.floor(k / W), r = Math.ceil(Math.max(FINE * 0.3, Math.min(FINE * 1.1, depth[k] + 1.5))); for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const p = i + a, q = j + b, n = q * W + p; if (p < 0 || q < 0 || p >= W || q >= Hh || a * a + b * b > r * r || !(alike(k, n) || stout[n])) continue; if (!spare.some(([x, y]) => Math.hypot(p - x, q - y) < FINE * 0.45)) taken[n] = 1; else if (!taken[n]) taken[n] = 2 } } }

  function bent(line, to) {
    if (isPin(to)) return line; const end = lens.hole(to), old = line.at(-1), from = line.slice(0, -1).filter(p => Math.hypot(p[0] - old[0], p[1] - old[1]) > pitch * 1.3); return [...(from.length ? from : [line[0]]), end]
  }

  // A wire to the Arduino from its hole on, and how odd that way is for a wire.
  function wire(hole) { const found = outwards(hole); return found && { ...found, out: soft(found.way.map(spotOf), [hole, null]) } }
  // Were two wires led along one? Then they lie on each other for some holes and look alike, or they end in one place: from where on.
  // And do they cross before their housings end?
  function against({ out: p, own }, { out: q, own: other }) {
    let run = 0, most = 0, at = p.length; p.forEach(([x, y], k) => { run = q.some(([s, t]) => Math.hypot(x - s, y - t) < pitch * 0.3) ? run + 1 : 0; if (run > most) { most = run; at = k + 1 - run } })
    const side = ([x, y], [a, b], [c, d]) => Math.sign((c - a) * (y - b) - (d - b) * (x - a)), [f, g] = [p, q].map(l => l.slice(0, FINE * 2.5)), crossed = f.some((a, i) => i && g.some((b, j) => j && side(f[i - 1], g[j - 1], b) * side(a, g[j - 1], b) < 0 && side(g[j - 1], f[i - 1], a) * side(b, f[i - 1], a) < 0))
    const [[x, y], [s, t]] = [p.at(-1), q.at(-1)], joined = Math.hypot(x - s, y - t) < pitch * 0.3; return { same: joined || (most * 2 > FINE * 3 && (!own || !other || apart(own, other) < 0.25)), at, crossed }
  }

  const self = {
    lamp,
    // All parts at once. Wires first, then the parts with two known ends, which keep off
    // them; then the wires once more, now that it is known what is not a wire.
    trace(parts) {
      const lines = new Map(), holes = parts.flatMap(p => p.ends.filter(e => !isPin(e)).map(e => ({ id: p.id, at: cellOf(lens.hole(e)) }))), wires = parts.filter(p => p.type === 'wire'), rest = parts.filter(p => p.type !== 'wire')
      const avoid = list => { taken = new Uint8Array(W * Hh); for (const l of list) if (l) claim(l.line.map(q => { const [i, j] = cellOf(q); return j * W + i }), holes.filter(h => h.id !== l.id).map(h => h.at)) }, known = list => list.map(p => lines.get(p.id))
      // l.out is a wire from its hole on, l.line any part from its first end to its second.
      const whole = (p, l) => l && { ...l, id: p.id, ends: p.ends, line: l.out && isPin(p.ends[0]) ? [...l.out].reverse() : l.out || l.line }, wayOf = p => whole(p, wire(lens.hole(p.ends.find(e => !isPin(e)))))
      for (const [list, off] of [[wires, []], [rest, wires], [wires, rest]]) for (const p of list) { avoid(known(off)); const line = p.type !== 'wire' && self.lineOf(p, ...p.ends), l = p.type === 'wire' ? wayOf(p) : whole(p, line && { line }); if (l || !lines.has(p.id)) lines.set(p.id, l || null) }
      // The two wires are never one and the same, and two housings side by side do not change places. Where it
      // came out so, one of them or both have to look for another way, and the least odd pair is kept.
      const [a, b] = wires, one = a && lines.get(a.id), two = b && lines.get(b.id), how = one && two && against(one, two)
      if (how && (how.same || how.crossed)) {
        const anew = (w, off) => { avoid([...known(rest), off]); return wayOf(w) }, pairs = [[one, two], [anew(a, two), two], [one, anew(b, one)], [anew(a, one), anew(b, two)]].map(([p, q]) => { const h = p && q && against(p, q); return h && !h.same && { p, q, odd: p.odd + q.odd + (h.crossed ? 200 : 0) } }).filter(Boolean).sort((p, q) => p.odd - q.odd), best = pairs[0]
        // Is there none, the one that came there the odder way ends where they meet, and both if neither did.
        const upTo = (w, l, other) => { if (l.odd < other.odd - 20) return l; const out = l.out.slice(0, against(l, other).at); return out.length > FINE / 2 ? whole(w, { ...l, out }) : null }
        lines.set(a.id, best ? best.p : upTo(a, one, two)); lines.set(b.id, best ? best.q : upTo(b, two, one))
      }
      taken = new Uint8Array(W * Hh)
      // Also for a part with one leg somewhere else than in the photo: the same way, with a new last bit.
      return { lineOf: (part, from, to = null) => {
        const l = lines.get(part.id); if (!l) return null; if (l.ends[0] === from) return to && l.ends[1] !== to ? bent(l.line, to) : l.line
        const back = [...l.line].reverse(); if (l.ends[1] === from) return to && l.ends[0] !== to ? bent(back, to) : back
        return l.ends[1] === to ? [...bent(back, from)].reverse() : l.ends[0] === to ? [...bent(l.line, from)].reverse() : null
      } }
    },
    lineOf(part, from, to) {
      if (isPin(from) || isPin(to)) { const line = wire(lens.hole(isPin(from) ? to : from))?.out ?? null; return line && isPin(from) ? line.reverse() : line }
      const a = lens.hole(from), b = lens.hole(to), reach = Math.max(11 * FINE, Math.hypot(a[0] - b[0], a[1] - b[1]) / cell * 1.6); let way
      if (part.type === 'led') { const head = lamp([from, to]); if (!head) return null; way = [...between(a, head.at, reach, 'led'), ...between(b, head.at, reach, 'led').reverse()] } else way = throughBody(a, b, reach)
      // A way that is mostly another part's is not seen, only guessed.
      return way.length > 3 && held(way) > 0.6 && way.filter(k => on[k] > 0.45 && !taken[k]).length > way.length * 0.4 ? soft(way.map(spotOf), [a, b]) : null
    },
  }
  return self
}

// How many cells deep inside a part: steps to the nearest cell that is not part of it.
function deep(on, W, H) {
  const d = new Float32Array(W * H), at = (i, j) => (i < 0 || j < 0 || i >= W || j >= H ? 0 : d[j * W + i])
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i; d[k] = on[k] > 0.45 ? Math.min(at(i - 1, j) + 1, at(i, j - 1) + 1, at(i - 1, j - 1) + 1.414, at(i + 1, j - 1) + 1.414) : 0 }
  for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) { const k = j * W + i; if (d[k]) d[k] = Math.min(d[k], at(i + 1, j) + 1, at(i, j + 1) + 1, at(i + 1, j + 1) + 1.414, at(i - 1, j + 1) + 1.414) }
  return d
}

class Heap {
  constructor() { this.k = []; this.c = [] }
  get size() { return this.k.length }
  push(k, c) { let i = this.k.length; this.k.push(k); this.c.push(c); while (i) { const p = (i - 1) >> 1; if (this.c[p] <= c) break; this.k[i] = this.k[p]; this.c[i] = this.c[p]; i = p } this.k[i] = k; this.c[i] = c }
  pop() { const k0 = this.k[0], c0 = this.c[0], k = this.k.pop(), c = this.c.pop(), n = this.k.length; if (n) { let i = 0; for (;;) { let m = 2 * i + 1; if (m >= n) break; if (m + 1 < n && this.c[m + 1] < this.c[m]) m++; if (this.c[m] >= c) break; this.k[i] = this.k[m]; this.c[i] = this.c[m]; i = m } this.k[i] = k; this.c[i] = c } return [k0, c0] }
}
