// Which part of the photo belongs to a question or an answer, as a box in picture pixels.
import { boardOutline } from './parts.js'

// The part with these holes, so many holes wide around them, and with `also` in it.
export function around(lens, holes, far, also = null) {
  const r = far * lens.pitch(...lens.place(holes[0])), at = holes.map(h => lens.hole(h)), xs = at.flatMap(([x]) => [x - r, x + r]), ys = at.flatMap(([, y]) => [y - r, y + r]); if (also) { xs.push(also.x, also.x + also.w); ys.push(also.y, also.y + also.h) }
  const x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

// All of the board, as far as it is in the photo.
export function aroundBoard(lens, [width, height]) {
  const at = boardOutline(lens), xs = at.map(p => p[0]), ys = at.map(p => p[1]), x = Math.max(0, Math.min(...xs)), y = Math.max(0, Math.min(...ys)); return { x, y, w: Math.min(width, Math.max(...xs)) - x, h: Math.min(height, Math.max(...ys)) - y }
}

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
