// Which holes does a module stand in? Its size is known, and somebody has tapped its USB socket: that tells about where
// it is and which way it lies. Its outline is tried on every place where the tap is on the half with the socket, and then
// pushed about in the picture until it fits. The right one has an edge on each of its four sides, a spot of solder where every pin comes through, and
// no open hole inside.
import { ROW_V } from '../core/board.js'
import { MODULES, freeBeside, pinsOf, pinsOn, seatsOn } from '../core/modules.js'
import { within } from './frame.js'
import { openIn } from './rows.js'

// The top of a module is above the board: pressed in all the way about 1.5 holes, and up to twice as much otherwise.
// SLOPE: when one end stands higher than the other, that end is seen further on, by up to so many holes, and the length is
// enlarged by another amount than the width. PLUG: half the width of a USB socket, in holes, with something to spare.
// SOLDER: how different from the module a joint is at least, in steps of colour; less counts for less.
// CABLE, ASIDE: how far beyond the first pin a tap may lie, and how far from the middle there; on the module, anywhere.
const HEIGHTS = [1, 1.6, 2.2, 3], USUAL = 2, SLOPE = 0.8, PLUG = 2, CABLE = 6, ASIDE = 3, BESIDE = 0.22, LEAST = 0.25, SOLDER = 40, NEXT = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]], STARTS = 12, LAST = 3, FAR = 8, LINES = Object.values(ROW_V)

// The place on the surface that is seen at this spot of the picture; or on the top of what stands so high above it.
function under(lens, [x, y], [u, v], high = 0) {
  for (let k = 0; k < 4; k++) { const o = lens.at(u, v, -high), a = lens.at(u + 1, v, -high), b = lens.at(u, v + 1, -high), m = [a[0] - o[0], b[0] - o[0], a[1] - o[1], b[1] - o[1]], d = m[0] * m[3] - m[1] * m[2], e = x - o[0], f = y - o[1]; u += (e * m[3] - f * m[1]) / d; v += (f * m[0] - e * m[2]) / d }
  return [u, v]
}
// What lies flat above the board looks like something on it, moved and a little larger. So a spot says all about where a
// module is in the picture, whatever the camera was: its first pin is seen over column p and line q, and its pins are s
// holes apart along the board and w holes for each hole across it. This is the spot for a seat at a height, as far as the
// camera's place is known.
function spotOf(lens, { kind, u, v, dir, high }) {
  const n = pinsOn(kind) - 1, { gap } = MODULES[kind], [p, q] = under(lens, lens.at(u, v, -high), [u, v]), [a, b] = under(lens, lens.at(u + dir * n, v + gap, -high), [u + dir * n, v + gap])
  const s = Math.hypot(a - p, b - q) / Math.hypot(n, gap); return { p, q, s, w: s, dir }
}

// How much the picture looks like a module at a spot (score), and at how many of its pins there is solder (pins, as a share).
function judgeOf(frame, found, kind) {
  const { lens, columns } = found, { gap, side, usb, end } = MODULES[kind], n = pinsOn(kind), { data, width, height } = frame, isOpen = openIn(frame, found), holes = new Map()
  const colour = (u, v) => {
    const [x, y] = lens.at(u, v).map(Math.round); if (!(x > 0 && y > 0 && x < width - 1 && y < height - 1)) return null
    const sum = [0, 0, 0]; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const k = ((y + j) * width + x + i) * 4; for (let c = 0; c < 3; c++) sum[c] += data[k + c] } return sum.map(s => s / 9)
  }
  const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), mean = list => { const seen = list.filter(x => x !== null); return seen.length * 2 > list.length ? seen.reduce((s, x) => s + x, 0) / seen.length : 0 }
  // Open, closed, or null outside the photo.
  const open = (u, v) => { const key = u * 16 + v; if (!holes.has(key)) { const [x, y] = lens.at(u, v), r = lens.pitch(u, v) / 2; holes.set(key, x < r || y < r || x > width - r || y > height - r ? null : isOpen(u, v)) } return holes.get(key) }
  // The plastic of the board, as it looks between open holes. bare: 1 where a place looks like that, 0 where it does not.
  const plastic = (() => { const list = []; for (let u = 0; u < columns - 1; u++) for (const v of LINES) if (open(u, v) && open(u + 1, v)) { const c = colour(u + 0.5, v); if (c) list.push(c) } return [0, 1, 2].map(k => list.map(c => c[k]).sort((a, b) => a - b)[list.length >> 1] ?? 999) })()
  const bare = c => Math.max(0, Math.min(1, 1.5 - apart(c, plastic) / 50))
  return ({ p, q, s, w, dir }) => {
    const from = -usb, to = n - 1 + end, low = -side, far = gap + side, at = (along, across) => colour(p + dir * along * s, q + across * w)
    // The places on the surface that the module hides from the camera, and a strip around them.
    const [a0, a1] = [p + dir * from * s, p + dir * to * s].sort((a, b) => a - b), b0 = q + low * w, b1 = q + far * w; let inside = 0, hidden = 0, around = 0, seen = 0
    for (let u = Math.max(0, Math.ceil(a0 - 2)); u <= Math.min(columns - 1, a1 + 2); u++) for (const v of LINES) { const d = Math.max(a0 - u, u - a1, b0 - v, v - b1), o = Math.abs(d) > 0.35 && d < 2 ? open(u, v) : null; if (o === null) continue; if (d < 0) { inside++; hidden += !o } else { around++; seen += o } }
    // Where too many holes are open below it nothing else can help, and there are a great many such places.
    const covers = (inside ? hidden / inside : 0) ** 3; if (covers < LEAST) return { score: covers / 10, pins: 0 }
    // One side of the outline: does the picture change from just inside to just outside, and is it the module that is inside?
    const edge = (count, line, out) => mean(Array.from({ length: count }, (_, k) => { const [a, c] = line((k + 0.5) / count), x = at(a + out[0] * BESIDE, c + out[1] * BESIDE), y = at(a - out[0] * BESIDE, c - out[1] * BESIDE); return x && y && Math.min(1, apart(x, y) / 90) * (1 - bare(y)) }))
    const long = (edge(3 * n, t => [from + (to - from) * t, low], [0, -1]) + edge(3 * n, t => [from + (to - from) * t, far], [0, 1])) / 2
    // At one end only what lies beside the socket: its plug goes on beyond, and its metal ends where the module does not.
    const aside = t => (t < 0.5 ? low + (gap / 2 - PLUG - low) * 2 * t : far - (far - gap / 2 - PLUG) * (2 * t - 1)), ends = (edge(22, t => [from, aside(t)], [-1, 0]) + edge(21, t => [to, low + (far - low) * t], [1, 0])) / 2
    // Solder at a pin looks different from the module half a pin further, on both sides, and at every pin in about the same
    // way: with the rings between the pins it would be just the other way round. An open hole looks so from the board.
    const comb = across => {
      const row = Array.from({ length: 2 * n + 5 }, (_, i) => at(i / 2 - 1.5, across)), all = Array.from({ length: n + 2 }, (_, k) => { const [y, x, z] = row.slice(2 * k); return x && y && z ? { from: [y, z].map(o => x.map((v, c) => v - o[c])), on: 1 - Math.max(bare(y), bare(z)) } : null })
      const usual = all.slice(1, n + 1).reduce((sum, x) => (x ? sum.map((v, c) => v + x.from[0][c] + x.from[1][c]) : sum), [0, 0, 0]), l = Math.hypot(...usual) || 1
      return all.map(x => x && Math.max(0, Math.min(1, Math.min(...x.from.map(d => d.reduce((sum, v, c) => sum + v * usual[c], 0))) / l / SOLDER)) * x.on)
    }
    const combs = [comb(0), comb(gap)], both = k => mean(combs.map(c => c[k + 1])), pins = mean(Array.from({ length: n }, (_, k) => both(k))), tips = Math.min(both(0), both(n - 1)), more = Math.max(both(-1), both(n))      // more: one pin beyond an end there is none
    return { score: (long + ends) / 2 * covers * (0.8 + 0.2 * (around ? seen / around : 0)) * (0.1 + 0.6 * pins + 0.3 * tips) * (1 - 0.2 * more), pins }
  }
}

const rater = (frame, found, kind) => {
  const judge = judgeOf(frame, found, kind), fair = ({ s, w }) => s > 0.97 && s < 1.2 && w > 0.97 && w < 1.2 && Math.abs(s - w) * (pinsOn(kind) - 1) < SLOPE
  return spot => ({ ...spot, ...(fair(spot) ? judge(spot) : { score: -1, pins: 0 }) })
}
// From the best places, each a good step from the others, to where nothing fits better. The last ones with more freedom.
const better = (a, b) => b.score - a.score
function bestOf(seats, lens, rated, n) {
  const tried = []
  for (const start of seats.flatMap(seat => HEIGHTS.map(high => rated(spotOf(lens, { ...seat, high })))).sort(better)) { if (tried.length === STARTS) break; if (!tried.some(t => t.dir === start.dir && Math.hypot(t.p - start.p, t.q - start.q) < 0.4)) tried.push(start) }
  const [spot] = tried.map(start => climbed(start, rated, STEPS)).sort(better).slice(0, LAST).map(start => settled(start, rated, n - 1)).sort(better); if (!(spot?.score > LEAST)) return null
  // One pin looks like the next, so one pin further along, or with one end a pin off, a module often fits nearly as well.
  const [other] = NEXT.map(([a, b]) => climbed(rated({ ...spot, p: spot.p + spot.dir * a * spot.s, s: spot.s * (1 + b / (n - 1)) }), rated, SKEW)).sort(better); return other.score > spot.score + 0.05 ? settled(other, rated, n - 1) : spot
}
export function seatOf(frame, found, kind, tap) {
  const { lens, columns } = found, { gap } = MODULES[kind], n = pinsOn(kind), [x, y] = [0, 1].reduce(at => under(lens, tap, at, USUAL), [columns / 2, 5.5])
  const near = s => { const along = (x - s.u) * s.dir, across = Math.abs(y - s.v - gap / 2); return along > -CABLE && along <= (n - 1) / 2 && across < (along < -1.5 ? ASIDE : gap / 2 + 1.5) }
  const spot = bestOf(seatsOn(kind, columns).filter(near), lens, rater(frame, found, kind), n); return spot && standing(found, kind, spot)
}
// The same without a tap: is there a module on the board, which one, and where in the photo is its socket? Every place is
// tried for each of them. A short one also fits inside a long one, so the longest counts that fits nearly as well as the best
// (NEARLY). CLEAR: less than that and somebody had better say where it is; but solder at most places (MANY) of two long rows
// (LONG) is no chance, even where wires hide the edges between them.
const NEARLY = 0.75, CLEAR = 0.45, LONG = 15, MANY = 0.68
export function moduleIn(frame, found) {
  const { lens, columns } = found, seats = Object.keys(MODULES).sort((a, b) => pinsOn(b) - pinsOn(a)).map(kind => { const spot = bestOf(seatsOn(kind, columns), lens, rater(frame, found, kind), pinsOn(kind)); return spot && standing(found, kind, spot) }).filter(Boolean)
  const most = Math.max(...seats.map(s => s.score)), seat = seats.find(s => s.score > most * NEARLY); if (!seat || !(seat.score > CLEAR || (pinsOn(seat.kind) >= LONG && seat.pins > MANY))) return null
  const turned = showsSocket(frame, found, seat) ? null : turnedSeat(frame, found, seat), { kind, spot: { p, q, w } } = turned && showsSocket(frame, found, turned) ? turned : seat; return { kind, at: lens.at(p, q + MODULES[kind].gap / 2 * w) }
}
// The same module the other way round: it lies where it lay, and its socket is at the other end.
export function turnedSeat(frame, found, { kind, spot }) {
  const n = pinsOn(kind) - 1, rated = rater(frame, found, kind); return standing(found, kind, settled(rated({ ...spot, p: spot.p + spot.dir * n * spot.s, dir: -spot.dir }), rated, n))
}
// Does the photo show that its socket is at this end? Beyond it lies the cable, or the board ends there, and hardly a hole
// is open beside the gutter (SPARE); beyond the other end more of them are. A module looks much the same from both ends, and
// a finger that missed the socket would turn all the names round: where the photo does not show it, or shows something that
// may as well be a few plugs, somebody has to say so.
const BEYOND = 4, SPARE = 1
export function showsSocket(frame, found, { kind, spot: { p, q, s, w, dir } }) {
  const { lens, columns } = found, { gap, usb, end } = MODULES[kind], isOpen = openIn(frame, found), lines = LINES.filter(v => Math.abs(v - q - gap / 2 * w) < 2.2)
  const open = (edge, way) => { const from = p + dir * edge * s, first = way > 0 ? Math.ceil(from + 0.5) : Math.floor(from - 0.5); let sum = 0
    for (let k = 0; k < BEYOND; k++) for (const v of lines) { const u = first + way * k, [x, y] = lens.at(u, v), r = lens.pitch(u, v) / 2; if (u >= 0 && u < columns && x > r && y > r && x < frame.width - r && y < frame.height - r && isOpen(u, v)) sum++ } return sum }
  const here = open(-usb, -dir); return here <= SPARE && here < open(pinsOn(kind) - 1 + end, dir)
}
const standing = ({ lens, columns }, kind, spot) => { const row = rowOf(lens, kind, columns, spot); return row && { kind, dir: spot.dir, u: row.u, v: row.v, high: row.high, score: spot.score, pins: spot.pins, spot } }

// Somebody has touched the corner pin beside the socket, and then the last pin of the same side: the module lies between
// them, whatever the picture looks like. Which side that is shows by itself; where it does not, it is where it was before.
// MISSED: how many pins lie before the first tap and behind the last one. Twenty pins in a row are easily miscounted, so the
// picture may say that it was not the corner; but it has to say so clearly (CLEARLY), for mostly it was.
const SLIP = 0.45, PULL = 0.6, TRUST = 0.1, APART = [0.85, 1.25], MISSED = [[0, 0], [0, 1], [1, 0], [0, 2]], CLEARLY = 0.08
export function seatBetween(frame, found, kind, taps, before) {
  const { lens, columns } = found, { gap } = MODULES[kind], last = pinsOn(kind) - 1, judge = judgeOf(frame, found, kind), [one, two] = taps.map(tap => under(lens, tap, under(lens, tap, [columns / 2, 5.5]))), dir = Math.sign(two[0] - one[0]), line = (one[1] + two[1]) / 2
  if (Math.abs(two[1] - one[1]) > 1.5) return null
  // What the picture shows of it, and where it shows little, whether a module could be seen there at all.
  const worth = t => { const row = rowOf(lens, kind, columns, t); return row ? judge(t).score - 0.02 * (row.far + Math.abs(t.q - (before?.spot?.q ?? t.q))) : -1 }
  const wide = spotOf(lens, { kind, u: one[0], v: line, dir, high: USUAL }).w, fits = MISSED.flatMap(([a, b]) => {
    const n = last - a - b, s = Math.abs(two[0] - one[0]) / n; return !(s > APART[0] && s < APART[1]) ? [] : [0, gap].map(across => {
      // Near the taps, and the nearer the better: how far off the first pin, the last one, the line between them, and the width.
      // Along the board the joints tell more than a finger does, so there a small miss costs less. TRUST: where the picture
      // shows less of the module than this, the taps count for more than the picture.
      const off = t => [(t.p + dir * a * t.s - one[0]) / SLIP, (t.p + dir * (a + n) * t.s - two[0]) / SLIP, (t.q + across * t.w - line) / SLIP, (t.w - wide) / 0.05].map(d => d * d), rated = t => { const far = off(t); return { ...t, score: Math.max(...far) < 1 ? (judge(t).score + TRUST) * far.reduce((k, d, i) => k * (1 - PULL * (i < 2 ? d * d : d)), 1) : -1 } }
      const fit = settled(rated({ p: one[0] - dir * a * s, q: line - across * wide, s, w: wide, dir }), rated, last); return { fit, worth: worth(fit) - (a + b ? CLEARLY : 0) }
    })
  })
  const best = fits.reduce((x, y) => (y.worth > x.worth ? y : x), fits[0]); return best ? standing(found, kind, best.fit) : null
}

// Steps in p, q, s and w. The first ones keep the shape, the others do not.
const STEPS = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 1], [1, 0, 1, 1], [1, 0, -1, -1]].flatMap(d => [d, d.map(x => -x)]), SKEW = [...STEPS, ...[[0, 0, 1, 0], [1, 0, 1, 0], [1, 0, -1, 0], [0, 0, 0, 1], [0, 1, 0, -1]].flatMap(d => [d, d.map(x => -x)])]
function climbed(spot, rated, steps) {
  for (let step = 0.3; step > 0.04;) {
    const next = steps.map(([a, b, c, d]) => ({ ...spot, p: spot.p + a * step, q: spot.q + b * step, s: spot.s + c * step * 0.05, w: spot.w + d * step * 0.05 })).map(rated).reduce((a, b) => (b.score > a.score ? b : a), spot)
    if (next.score > spot.score) spot = next; else step /= 2
  }
  return spot
}
function settled(spot, rated, pins) {
  spot = climbed(spot, rated, SKEW)
  // Each end, and the whole of it sideways, may fit as well a little further on: the middle of that is the best guess.
  for (const [a, b, c] of [[1, 0, -1], [0, 0, 1], [0, 1, 0]]) {
    const moved = by => ({ ...spot, p: spot.p + a * by, q: spot.q + b * by, s: spot.s + c * by * spot.dir / pins }), reach = by => { let k = 0; while (k < 8 && rated(moved(by * (k + 1))).score > spot.score * 0.96) k++; return k * by }
    spot = { ...moved((reach(0.06) + reach(-0.06)) / 2), score: spot.score }
  }
  return spot
}

// The holes below it: where would a module have to stand, and how high, to be seen there?
function rowOf(lens, kind, columns, spot) {
  const n = pinsOn(kind) - 1, { gap } = MODULES[kind]; let best = null
  for (const seat of seatsOn(kind, columns)) {
    if (seat.dir !== spot.dir || Math.abs(seat.u - spot.p) > FAR || Math.abs(seat.v - spot.q) > FAR) continue
    for (let high = 1; high < 3.05; high += 0.2) {
      const t = spotOf(lens, { ...seat, high }), far = [[0, 0], [n, 0], [0, gap], [n, gap]].reduce((sum, [a, b]) => sum + (t.p - spot.p + spot.dir * a * (t.s - spot.s)) ** 2 + (t.q - spot.q + b * (t.w - spot.w)) ** 2, 0) / 4 + (0.4 * (high - USUAL)) ** 2
      if (!best || far < best.far) best = { u: seat.u, v: seat.v, high, far }
    }
  }
  return best && { ...best, far: Math.sqrt(best.far) }
}

// What is drawn on a module once its place is known: its outline, and the name of every pin on top of it, as if it were
// printed there. at: where the pin comes through; way: from there along its row towards the middle; pitch: one hole
// that way, room: from one row to the next, both in pixels of the photo; turn: of the name, so that it can be read.
// plate: the ground for the names; it leaves the pins free, to see whether the rings sit on them. plug: the outline of a
// plug where its USB socket should be, and the place for its name. Apart from the socket a module looks much the same from
// both ends, and whoever touched the wrong one can see it there.
const PLUG_FROM = 0.2, PLUG_TO = 3.7, PLUG_HALF = 1.9
export function moduleOn(lens, seat) {
  const { gap, side, usb, end } = MODULES[seat.kind], n = pinsOn(seat.kind), { p, q, s, w } = seat.spot || spotOf(lens, seat), at = (along, across) => lens.at(p + seat.dir * along * s, q + across * w), minus = (a, b) => [a[0] - b[0], a[1] - b[1]]
  const upright = ([x, y]) => { const a = Math.atan2(y, x); return a > 1.48 ? a - Math.PI : a <= 1.48 - Math.PI ? a + Math.PI : a }, read = upright(minus(at((n - 1) / 2, gap), at((n - 1) / 2, 0)))
  // The name of the plug is written along or across it, whichever is nearer to the way people read.
  const beyond = -usb - (PLUG_FROM + PLUG_TO) / 2, [long, wide] = [[1, 0], [0, 1]].map(([a, b]) => minus(at(beyond + a, gap / 2 + b), at(beyond, gap / 2))), [line, high] = Math.abs(long[1] / Math.hypot(...long)) < Math.abs(wide[1] / Math.hypot(...wide)) ? [long, wide] : [wide, long]
  return {
    seat, outline: [[-usb, -side], [n - 1 + end, -side], [n - 1 + end, gap + side], [-usb, gap + side]].map(p => at(...p)), plate: [[-0.5, 0.42], [n - 0.5, 0.42], [n - 0.5, gap - 0.42], [-0.5, gap - 0.42]].map(p => at(...p)),
    plug: { shape: [[PLUG_FROM, -1], [PLUG_TO, -1], [PLUG_TO, 1], [PLUG_FROM, 1]].map(([a, b]) => at(-usb - a, gap / 2 + b * PLUG_HALF)), at: at(beyond, gap / 2), turn: upright(line), size: Math.min(1.5 * Math.hypot(...line), 2 * Math.hypot(...high)) },
    pins: pinsOf(seat).map((pin, i) => {
      const top = pin.side === 'top', k = i % n, across = top ? 0 : gap, here = at(k, across), to = minus(at(k, across + (top ? 1 : -1)), here), pitch = Math.hypot(...to), way = to.map(d => d / pitch), next = minus(at(k + 1, across), here), angle = Math.atan2(way[1], way[0])
      return { ...pin, at: here, way, pitch, room: Math.abs(way[0] * next[1] - way[1] * next[0]), turn: read + Math.atan2(Math.sin(angle - read), Math.cos(angle - read)) - (Math.cos(angle - read) < 0 ? Math.PI * Math.sign(Math.sin(angle - read) || 1) : 0) }
    }),
  }
}

// The hole of the pin whose name was touched, or null beside the module. What lies underneath is hidden, and seen from the
// side it is another row.
export function pinUnder({ seat, outline, pins }, [x, y]) {
  if (!within(outline, [x, y])) return null
  const half = MODULES[seat.kind].gap / 2, far = ({ at, way, pitch }) => { const dx = x - at[0], dy = y - at[1], t = Math.max(0, Math.min(half * pitch, dx * way[0] + dy * way[1])); return Math.hypot(dx - way[0] * t, dy - way[1] * t) }
  return pins.reduce((best, p) => (far(p) < far(best) ? p : best)).hole
}

// The free holes that lead to the pin of this hole, from the module outwards: those that the camera sees, or all of them
// when it sees none. Where none is free, the hole itself. clear: holes that something covers in the photo are left out.
export function freeSeen(lens, { seat, outline }, hole, clear = () => true) {
  const free = freeBeside(seat, hole); if (!free.length) return [hole]; if (hole[0] < 'f') free.reverse()
  const seen = free.filter(h => !within(outline, lens.hole(h))); return (seen.length ? seen : free).filter(clear)
}

// Whether nothing lies over a hole in the photo, a plug for instance. cut: the photo in which only the parts are solid. Next
// to a module its shadow is easily taken for a part; where the hole itself can be made out, nothing covers it.
export function clearIn(frame, cut, found) {
  const { lens } = found, { width, height } = frame, isOpen = openIn(frame, found), known = new Map()
  const look = hole => {
    const [x, y] = lens.hole(hole), r = lens.pitch(...lens.place(hole)) * 0.3; let solid = 0, all = 0
    for (let b = Math.ceil(y - r); b <= y + r; b++) for (let a = Math.ceil(x - r); a <= x + r; a++) if (a >= 0 && b >= 0 && a < width && b < height && Math.hypot(a - x, b - y) <= r) { all++; if (cut[(b * width + a) * 4 + 3] > 150) solid++ }
    return solid < 0.6 * all || isOpen(...lens.place(hole))
  }
  return hole => { if (!known.has(hole)) known.set(hole, look(hole)); return known.get(hole) }
}

// The module stands above the board, so a camera that looks from the side sees the holes of a pin some way off, often
// beside a neighbour. Only a line can tell which ones belong to it: from where the pin is seen, over the free holes, away
// from the module. Where all of them are covered, it leads there all the same (unclear). Null where there is no pin.
export function leadTo(lens, plan, hole, clear) {
  const pin = plan.pins.find(p => p.hole.slice(1) === hole.slice(1) && (p.hole[0] < 'f') === (hole[0] < 'f')); if (!pin) return null
  const open = freeSeen(lens, plan, hole, clear), holes = open.length ? open : freeSeen(lens, plan, hole), [u, v] = lens.place(holes.at(-1)), [x, y] = lens.at(u, v), [p, q] = lens.at(u, v + (pin.side === 'top' ? -1 : 1)), far = Math.hypot(p - x, q - y)
  return { from: pin.at, holes, unclear: !open.length, away: [(p - x) / far, (q - y) / far] }
}
