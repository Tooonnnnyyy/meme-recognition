// Wires, resistors, lamps, buttons and the Arduino. Every part knows the line that
// the current takes through it, from any of its legs to any other.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { UNO } from './layout.js'

const V = (x, y, z) => new THREE.Vector3(x, y, z)
export const WIRE_COLORS = { red: '#cf2f2a', black: '#33373c', yellow: '#e9b412', green: '#2c9a52', blue: '#2a66c9', orange: '#e2701c', white: '#e8e8e4', brown: '#7b4a2a', violet: '#7a48b4', grey: '#8d9296' }
export const LAMP_COLORS = { red: '#ff3b30', yellow: '#ffc21a', green: '#27d26a', blue: '#3b82ff', white: '#f4f6ff', orange: '#ff8a1f' }
const DEEP = -1.7                    // how far a leg goes down into its clip

const plastic = (color, rough = 0.5) => new THREE.MeshStandardMaterial({ color, roughness: rough })
const steel = () => new THREE.MeshStandardMaterial({ color: '#c8c6bf', metalness: 0.85, roughness: 0.32 })
const tube = (points, radius, material, steps = 48, smooth = 0.5) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, false, 'catmullrom', smooth), steps, radius, 10), material)
const shade = mesh => { mesh.castShadow = true; mesh.receiveShadow = true; return mesh }
const line = points => new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.4)
const sample = (curve, n = 40) => curve.getPoints(n)

function wire(part, [a, b]) {
  const g = new THREE.Group(), coat = plastic(WIRE_COLORS[part.color] || '#5b6670', 0.42), cap = plastic('#1b1d20', 0.55), d = Math.hypot(a.x - b.x, a.z - b.z)
  const grip = 2.5, rise = Math.min(7.5, 2.4 + d * 0.24), bow = (part.lane || 0) * 0.9
  for (const e of [a, b]) {
    const pin = shade(new THREE.Mesh(new THREE.BoxGeometry(0.25, 2.1, 0.25), steel())); pin.position.set(e.x, e.y - 0.75, e.z)
    const body = shade(new THREE.Mesh(new RoundedBoxGeometry(0.84, grip, 0.84, 2, 0.08), cap)); body.position.set(e.x, e.y + 0.12 + grip / 2, e.z); g.add(pin, body)
  }
  const up = e => V(e.x, e.y + grip, e.z), away = V(b.x - a.x, 0, b.z - a.z).normalize(), across = V(-away.z, 0, away.x)
  const top = [0.28, 0.5, 0.72].map((t, k) => V(a.x + (b.x - a.x) * t, Math.max(a.y, b.y) + grip + rise * [0.86, 1, 0.86][k], a.z + (b.z - a.z) * t).addScaledVector(across, bow * [0.8, 1, 0.8][k]))
  const run = [up(a), up(a).add(V(0, 1.2, 0)), ...top, up(b).add(V(0, 1.2, 0)), up(b)]
  g.add(shade(tube(run, 0.24, coat, 90)))
  return { group: g, path: (i, j) => { const p = sample(line([V(a.x, a.y + DEEP, a.z), ...run, V(b.x, b.y + DEEP, b.z)]), 90); return i < j ? p : p.reverse() } }
}

// A wire to somewhere outside the picture: it goes into one hole and its other end is open.
export function makeLead(points, color, first) {
  const g = new THREE.Group(), [hole] = points, run = [V(hole.x, hole.y - 0.1, hole.z), ...points.slice(1)], far = run.reduce((s, p, k) => s + (k ? p.distanceTo(run[k - 1]) : 0), 0), fine = Math.max(90, Math.round(far * 3)), pin = shade(new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.9, 0.25), steel())); pin.position.set(hole.x, hole.y - 0.9, hole.z)
  // Nobody knows how it goes on, so its last bit fades away.
  const way = new THREE.CatmullRomCurve3(run, false, 'catmullrom', 0.5), END = Math.min(2.5, far / 4), at = (a, b, n) => Array.from({ length: n + 1 }, (_, k) => way.getPointAt(a + (b - a) * k / n)), cut = 1 - END / far, steps = 12, round = 11, pale = plastic(color, 0.42), end = tube(at(cut, 1, steps), 0.24, pale, steps)
  const fade = new Float32Array((steps + 1) * round * 4).fill(1); for (let k = 0; k < fade.length / 4; k++) fade[k * 4 + 3] = 1 - Math.floor(k / round) / steps; end.geometry.setAttribute('color', new THREE.BufferAttribute(fade, 4)); Object.assign(pale, { vertexColors: true, transparent: true, depthWrite: false }); end.renderOrder = -1
  g.add(pin, shade(tube(at(0, cut, fine), 0.24, plastic(color, 0.42), fine)), end); const all = sample(line([V(hole.x, hole.y + DEEP, hole.z), ...run]), fine)
  return { group: g, path: (i, j) => ((i < j) === first ? all : [...all].reverse()) }
}

const BANDS = { 220: ['#b3221c', '#b3221c', '#6b3a1c', '#c9a13b'], 330: ['#dd6a1e', '#dd6a1e', '#6b3a1c', '#c9a13b'], 1000: ['#6b3a1c', '#17181a', '#b3221c', '#c9a13b'], 10000: ['#6b3a1c', '#17181a', '#dd6a1e', '#c9a13b'] }
function resistor(part, [a, b]) {
  const g = new THREE.Group(), d = Math.hypot(a.x - b.x, a.z - b.z), flat = d >= 2.9, y = flat ? 0.72 : 2.6, dir = V(b.x - a.x, 0, b.z - a.z).normalize(), half = 1.25
  const middle = V((a.x + b.x) / 2, y, (a.z + b.z) / 2)
  const p = flat ? middle.clone().addScaledVector(dir, -half) : V(a.x, y - half, a.z), q = flat ? middle.clone().addScaledVector(dir, half) : V(a.x, y + half, a.z)
  const leg = (from, to) => (flat ? [V(from.x, DEEP, from.z), V(from.x, y - 0.35, from.z), V(from.x, y, from.z).addScaledVector(dir, from === a ? 0.3 : -0.3), to] : null)
  const legs = flat ? [leg(a, p), leg(b, q)] : [[V(a.x, DEEP, a.z), p], [V(b.x, DEEP, b.z), V(b.x, y + half + 0.1, b.z), V((a.x + b.x) / 2, y + half + 0.7, (a.z + b.z) / 2), q]]
  for (const l of legs) g.add(shade(tube(l, 0.11, steel(), 24, 0.2)))
  const shape = [[0, -half], [0.3, -half], [0.44, -half + 0.12], [0.46, -half + 0.45], [0.38, -half + 0.62], [0.38, half - 0.62], [0.46, half - 0.45], [0.44, half - 0.12], [0.3, half], [0, half]].map(([r, h]) => new THREE.Vector2(r, h))
  const body = new THREE.Group(); body.add(shade(new THREE.Mesh(new THREE.LatheGeometry(shape, 24), plastic(part.tint || '#d8bd8d', 0.6))))
  ;(BANDS[part.ohms] || BANDS[220]).forEach((color, k) => { const at = [-0.82, -0.36, 0.02, 0.84][k], r = Math.abs(at) > 0.6 ? 0.468 : 0.39, m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.17, 24, 1, true), plastic(color, 0.45)); m.position.y = at; body.add(m) })
  body.position.copy(p).add(q).multiplyScalar(0.5); body.quaternion.setFromUnitVectors(V(0, 1, 0), q.clone().sub(p).normalize()); g.add(body)
  const run = sample(line([...legs[0], ...[...legs[1]].reverse()]), 50)
  return { group: g, path: (i, j) => (i < j ? run : [...run].reverse()) }
}

const glowMap = (() => { let t = null; return () => { if (t) return t; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), q = g.createRadialGradient(64, 64, 2, 64, 64, 64); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.22, 'rgba(255,255,255,.55)'); q.addColorStop(0.55, 'rgba(255,255,255,.13)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); return (t = new THREE.CanvasTexture(c)) } })()

// ends = [long leg (plus), short leg (minus)]
function led(part, [a, b]) {
  const g = new THREE.Group(), color = new THREE.Color(part.tint || LAMP_COLORS[part.color] || LAMP_COLORS.red), y = 2.7, m = V((a.x + b.x) / 2, y, (a.z + b.z) / 2), dir = V(b.x - a.x, 0, b.z - a.z).normalize()
  const foot = s => m.clone().addScaledVector(dir, s * 0.5), legs = [[V(a.x, DEEP, a.z), V(a.x, 0.9, a.z), foot(-1)], [V(b.x, DEEP, b.z), V(b.x, 0.9, b.z), foot(1)]]
  for (const l of legs) g.add(shade(tube(l, 0.1, steel(), 20, 0.3)))
  const lens = new THREE.MeshPhysicalMaterial({ color, transparent: true, opacity: 0.8, roughness: 0.18, clearcoat: 0.6, emissive: color, emissiveIntensity: 0 })
  const dome = new THREE.LatheGeometry([[0, 0], [1.16, 0], [1.16, 0.4], [0.98, 0.42], [0.98, 2.3], ...Array.from({ length: 9 }, (_, k) => { const t = (k + 1) / 9 * Math.PI / 2; return [0.98 * Math.cos(t), 2.3 + 0.98 * Math.sin(t)] })].map(([r, h]) => new THREE.Vector2(Math.max(0, r), h)), 36)
  const bulb = shade(new THREE.Mesh(dome, lens)); bulb.position.copy(m); g.add(bulb)
  // Inside: a big cup on the short leg, a thin post on the long one.
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.18, 0.9, 12), steel()); cup.position.copy(m).addScaledVector(dir, 0.34).add(V(0, 1.2, 0)); const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.1, 0.16), steel()); post.position.copy(m).addScaledVector(dir, -0.36).add(V(0, 1.1, 0)); g.add(cup, post)
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap(), color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); halo.position.copy(m).add(V(0, 1.7, 0)); halo.scale.setScalar(15); g.add(halo)
  const lamp = new THREE.PointLight(color, 0, 26, 1.6); lamp.position.copy(m).add(V(0, 2.2, 0)); g.add(lamp)
  const run = sample(line([...legs[0], m.clone().add(V(0, 1.5, 0)), ...[...legs[1]].reverse()]), 50)
  return { group: g, path: (i, j) => (i < j ? run : [...run].reverse()), light: (k, glare = 1) => { lens.emissiveIntensity = 0.06 + k * (0.7 + 1.5 * glare); lens.opacity = 0.8 + 0.2 * k; halo.material.opacity = 0.85 * k; lamp.intensity = 150 * k * glare } }
}

function button(part, e) {
  const g = new THREE.Group(), c = e.reduce((s, p) => s.add(V(p.x / 4, 0, p.z / 4)), V(0, 0, 0))
  const base = shade(new THREE.Mesh(new RoundedBoxGeometry(2.36, 1.1, 2.36, 2, 0.08), plastic('#1d1f22', 0.6))); base.position.copy(c).setY(0.62)
  const plate = shade(new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.1, 2.3), steel())); plate.position.copy(c).setY(1.2)
  const cap = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.69, 0.69, 0.72, 28), plastic('#2b2d31', 0.45))); cap.position.copy(c).setY(1.58); g.add(base, plate, cap)
  for (const p of e) g.add(tube([V(p.x, DEEP, p.z), V(p.x, 0.2, p.z), V(p.x, 0.62, p.z + Math.sign(c.z - p.z) * 0.34)], 0.1, steel(), 14, 0.2))
  return { group: g, path: (i, j) => sample(line([V(e[i].x, DEEP, e[i].z), V(e[i].x, 0.5, e[i].z), V(c.x, 0.9, c.z), V(e[j].x, 0.5, e[j].z), V(e[j].x, DEEP, e[j].z)]), 36), press: on => { cap.position.y = on ? 1.34 : 1.58 } }
}

const MAKE = { wire, resistor, led, button }
// ends: positions of the legs in the same order as part.ends. Returns null for unknown parts.
export const makePart = (part, ends) => (MAKE[part.type] && ends.every(Boolean) ? MAKE[part.type](part, ends) : null)

// A simple Arduino UNO: enough to know which pin is which.
export function makeUno(left, back) {
  const g = new THREE.Group(), MM = 1 / 2.54, X = mm => left + mm * MM, Z = mm => back + UNO.depth - mm * MM, top = UNO.headerTop, board = top - 8.5 * MM
  const outline = new THREE.Shape([[0, 0], [66.04, 0], [66.04, 2.54], [68.58, 5.08], [68.58, 37.85], [66.04, 40.39], [66.04, 51.82], [64.52, 53.34], [0, 53.34]].map(([x, y]) => new THREE.Vector2(x * MM, y * MM)))
  const pcb = new THREE.ExtrudeGeometry(outline, { depth: 1.6 * MM, bevelEnabled: false }); pcb.rotateX(-Math.PI / 2); pcb.translate(left, board - 1.6 * MM, back + UNO.depth)
  g.add(shade(new THREE.Mesh(pcb, plastic('#0c6f7a', 0.42))))
  const c = document.createElement('canvas'), s = 40; c.width = Math.round(UNO.width * s); c.height = Math.round(UNO.depth * s); const q = c.getContext('2d'); q.fillStyle = '#eef6f5'; q.textAlign = 'center'; q.textBaseline = 'middle'
  const text = (t, x, y, size, turn = 0) => { q.save(); q.translate(x * MM * s, c.height - y * MM * s); q.rotate(turn); q.font = `700 ${size * s}px "Atkinson Hyperlegible Next Variable", Arial, sans-serif`; q.fillText(t, 0, 0); q.restore() }
  for (const [name, [x, y]] of Object.entries(UNO.pins)) text(name.replace(/GND\d/, 'GND'), x, y > 25 ? 45.6 : 7.9, name.length > 2 ? 0.66 : 0.84, -Math.PI / 2)
  text('UNO', 44, 28, 2.5); text('DIGITAL', 50, 41.4, 0.72); text('POWER', 39, 12, 0.72); text('ANALOG IN', 57, 12, 0.72)
  const print = new THREE.CanvasTexture(c); print.colorSpace = THREE.SRGBColorSpace; print.anisotropy = 8
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(UNO.width, UNO.depth).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: print, transparent: true, roughness: 0.5 })); sheet.position.set(left + UNO.width / 2, board + 0.012, back + UNO.depth / 2); sheet.receiveShadow = true; g.add(sheet)
  const block = (x0, x1, y0, y1, h, m, r = 0.06) => { const b = shade(new THREE.Mesh(new RoundedBoxGeometry((x1 - x0) * MM, h * MM, (y1 - y0) * MM, 2, r), m)); b.position.set(X((x0 + x1) / 2), board + h * MM / 2, Z((y0 + y1) / 2)); g.add(b); return b }
  const black = plastic('#17191c', 0.5), hole = new THREE.MeshBasicMaterial({ color: '#050607' })
  for (const [x0, x1, y] of [[17.5, 42.9, 50.8], [44.4, 64.8, 50.8], [26.7, 47, 2.54], [49.5, 64.8, 2.54]]) block(x0, x1, y - 1.27, y + 1.27, 8.5, black, 0.03)
  for (const [x, y] of Object.values(UNO.pins)) { const h = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42).rotateX(-Math.PI / 2), hole); h.position.set(X(x), top + 0.01, Z(y)); g.add(h) }
  block(-6.35, 9.53, 32.38, 43.81, 10.9, steel(), 0.05); block(-1.9, 11.43, 3.18, 12.07, 10.8, black, 0.1); block(24, 59.5, 14.6, 22.6, 4.2, black, 0.04); block(18, 25, 27, 34, 1.4, black, 0.03)
  const on = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.2, 0.3), new THREE.MeshBasicMaterial({ color: '#7dff9b' })); on.position.set(X(62), board + 0.12, Z(36.5)); g.add(on)
  return g
}
