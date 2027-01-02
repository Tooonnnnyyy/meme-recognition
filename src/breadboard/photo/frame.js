// Which part of the photo belongs to a question or an answer, as a box in picture pixels.
import { boardOutline } from './parts.js'
import { freeBeside, pinsOf } from '../core/modules.js'

// The part with these holes, so many holes wide around them, and with `also` in it.
export function around(lens, holes, far, also = null) {
  const r = far * lens.pitch(...lens.place(holes[0])), at = holes.map(h => lens.hole(h)), xs = at.flatMap(([x]) => [x - r, x + r]), ys = at.flatMap(([, y]) => [y - r, y + r]); if (also) { xs.push(also.x, also.x + also.w); ys.push(also.y, also.y + also.h) }
  const x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

// All of the board, as far as it is in the photo.
export function aroundBoard(lens, [width, height]) {
  const at = boardOutline(lens), xs = at.map(p => p[0]), ys = at.map(p => p[1]), x = Math.max(0, Math.min(...xs)), y = Math.max(0, Math.min(...ys)); return { x, y, w: Math.min(width, Math.max(...xs)) - x, h: Math.min(height, Math.max(...ys)) - y }
}

// The same part with so many pixels more on every side, as far as the photo goes.
export function wider({ x, y, w, h }, by, [width, height]) { const a = Math.max(0, x - by), b = Math.max(0, y - by); return { x: a, y: b, w: Math.min(width, x + w + by) - a, h: Math.min(height, y + h + by) - b } }

const WIDE = 30                      // holes; a wider piece shows them too small on a phone

// Every leg that was marked, and the parts around them as far as they are known (`busy`).
export function aroundLegs(lens, marks, busy) {
  const known = Object.values(marks).filter(Boolean); if (!known.length) return busy || null
  const all = around(lens, known, 2.2, busy); return all.w > WIDE * lens.pitch(...lens.place(known[0])) ? around(lens, known, 3.4) : all
}

// What the advice is about: a leg and the hole it belongs in, both legs of a lamp to turn,
// or the strip to look into. Null when it points at nothing.
export function aroundAdvice(lens, v, marks) {
  const at = v?.step === 'turn' ? [marks.long, marks.short] : v?.step === 'move' ? [v.from, v.to] : v?.kind === 'look' ? [v.hole] : [], holes = at.filter(Boolean)
  return holes.length ? around(lens, holes, 5) : null
}

// A module, the plug in its socket, and the holes beside its first and last pins, with room for a ring.
export function aroundModule(lens, { seat, outline, plug }) {
  const all = pinsOf(seat), n = all.length / 2, holes = [0, n - 1, n, 2 * n - 1].flatMap(k => [all[k].hole, ...freeBeside(seat, all[k].hole)]), at = [...outline, ...plug.shape], xs = at.map(p => p[0]), ys = at.map(p => p[1]), x = Math.min(...xs), y = Math.min(...ys)
  return around(lens, holes, 1.1, { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y })
}

// The middle of what the photo shows of an outline, and how large a share of it that is; null where it shows nothing.
export function midOf(shape, size) {
  const area = s => Math.abs(s.reduce((sum, [x, y], i) => { const [p, q] = s[(i + 1) % s.length]; return sum + x * q - p * y }, 0)) / 2
  const cut = [[0, 1, 0], [0, -1, size[0]], [1, 1, 0], [1, -1, size[1]]].reduce((s, [k, sign, edge]) => s.flatMap((a, i) => { const b = s[(i + 1) % s.length], [p, q] = [a, b].map(c => edge + sign * c[k]), on = [a]; if (p < 0) on.pop(); if (p < 0 !== q < 0) on.push([0, 1].map(j => a[j] + (b[j] - a[j]) * p / (p - q))); return on }), shape)
  return cut.length > 2 && area(cut) ? { at: [0, 1].map(k => (Math.min(...cut.map(p => p[k])) + Math.max(...cut.map(p => p[k]))) / 2), share: area(cut) / area(shape) } : null
}

// Is a point inside an outline?
export const within = (shape, [x, y]) => { let s = false; for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) { const [a, b] = shape[i], [p, q] = shape[j]; if ((b > y) !== (q > y) && x < (p - a) * (y - b) / (q - b) + a) s = !s } return s }
