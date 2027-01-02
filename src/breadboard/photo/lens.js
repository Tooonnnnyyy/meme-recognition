// Where anything on, above or under the surface of a board appears on a photo of it.
import { LAST_V, guessedAt, kindOf, snappedAt } from '../core/board.js'
import { eyeOf } from '../scene/eye.js'
import { holePlace } from '../vision/tracker.js'
import { warpOf } from '../vision/warp.js'

// seen: what the finder returned, plus the width and height of the whole picture. With
// `crop`, places come out in pixels of a piece cut from it: { x, y, scale }.
export function makeLens({ H, columns, boardId, rails, width, height, place, warp = null, crop = { x: 0, y: 0, scale: 1 } }) {
  const P = eyeOf(H, columns, width, height), bend = place || warpOf(warp), half = (columns - 1) / 2
  const at = (u, v, deep = 0) => {
    const [a, b] = bend(u, v), x = a - half, z = b - LAST_V / 2, r = k => P[k] * x - P[k + 1] * deep + P[k + 2] * z + P[k + 3], w = r(8)
    return [(r(0) / w - crop.x) * crop.scale, (r(4) / w - crop.y) * crop.scale]
  }
  const hole = (id, deep = 0) => { const p = holePlace(id, boardId, rails); return p && at(p[0], p[1], deep) }
  const pitch = (u, v) => { const o = at(u, v), a = at(u + 0.5, v), b = at(u, v + 0.5); return 2 * Math.sqrt(Math.abs((a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]))) }
  // How far a place is from the camera, for drawing far things first.
  const away = (u, v) => P[8] * (u - half) + P[10] * (v - LAST_V / 2) + P[11]
  // How far the plastic reaches beyond the outer rows of holes, rails included.
  const edge = side => (kindOf(boardId).railGroups && !rails?.[side]?.off ? (rails?.[side]?.near ?? 2.8) + 2 : 1.5)
  return { at, hole, pitch, away, columns, bend, edge, place: id => holePlace(id, boardId, rails), there: id => !guessedAt(rails, id), gone: id => snappedAt(rails, id) }
}

// The part of a w x h picture on the column-1 side of the line across column u.
export function halfPlane(lens, u, w, h) {
  const a = lens.at(u, 0), b = lens.at(u, LAST_V), c = lens.at(u - 0.5, LAST_V / 2), side = ([x, y]) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]), s = Math.sign(side(c)) || 1
  const box = [[0, 0], [w, 0], [w, h], [0, h]], out = []
  box.forEach((p, i) => { const q = box[(i + 1) % 4], d = s * side(p), e = s * side(q); if (d >= 0) out.push(p); if (d * e < 0) { const t = d / (d - e); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]) } })
  return out
}
