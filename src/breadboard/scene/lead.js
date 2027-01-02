// How a wire to the Arduino runs in the scene. Its way is known from the photo, its height is not:
// so every point stays on the line the phone saw it on. It rises from its hole, runs above the
// board, and comes down to the table as soon as the board is passed.
import * as THREE from 'three'
import { onLevel } from './camera.js'

const HIGH = 4, RISE = 7, OVER = 1.4, THICK = 0.24    // holes: over the board, from which distance on, over its edge, half a wire
const smooth = t => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k) }

// line: its places in the picture, from the hole on. box: the board. pitch: pixels from hole to
// hole. edge, landed: from which place on it is past the board, and lies on the table; or -1.
export function hang(P, line, hole, { phone, box, pitch }) {
  const low = box.min.y + THICK, wide = box.clone().expandByVector(new THREE.Vector3(0.3, 0, 0.3)), ray = new THREE.Ray(phone.clone()), hit = new THREE.Vector3()
  const past = p => { const at = onLevel(P, p, box.min.y), far = at.distanceTo(phone); ray.direction.copy(at).sub(phone).normalize(); return !ray.intersectBox(wide, hit) || hit.distanceTo(phone) > far - 0.01 }
  const s = [0]; for (let k = 1; k < line.length; k++) s.push(s[k - 1] + Math.hypot(line[k][0] - line[k - 1][0], line[k][1] - line[k - 1][1]) / pitch)
  let edge = line.length; while (edge > 1 && past(line[edge - 1])) edge--
  const end = s.at(-1); if (edge >= line.length || end - s[edge] < 1.5) edge = -1
  const down = edge < 0 ? 0 : Math.min(7, (end - s[edge]) * 0.8), rise = k => HIGH * Math.sin(Math.min(1, s[k] / RISE) * Math.PI / 2), height = k => (edge < 0 ? rise(k) : Math.min(rise(k), OVER + (HIGH - OVER) * smooth((s[edge] - s[k]) / RISE)))
  const points = [hole.clone()]; line.forEach((p, k) => { if (s[k] > 1) points.push(onLevel(P, p, edge < 0 || k < edge ? height(k) : low + (height(edge) - low) * (1 - smooth((s[k] - s[edge]) / down)))) })
  return { points, edge, landed: edge < 0 ? -1 : s.findIndex(v => v >= s[edge] + down) }
}
