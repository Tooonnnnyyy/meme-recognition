// The breadboard itself: ivory plastic, and the metal clips nobody ever sees.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ROWS, getBoard, guessedAt, kindOf } from '../core/board.js'
import { BOARD_HEIGHT, deskOf, spotOf } from './layout.js'

const INK = '#4b4f55', RED = '#d23a35', BLUE = '#2f62b8'
const S = 52                         // texture pixels per pitch

const shownOn = (boardId, rails) => getBoard(boardId).holes.filter(h => !guessedAt(rails, h.id))

// called: what a hole is called on the board, as { row, number }, where that differs.
function paint(boardId, rails, kind, called = null) {
  const { board } = deskOf(boardId, rails), w = board.half * 2, d = board.front - board.back
  const canvas = document.createElement('canvas'); canvas.width = Math.round(w * S); canvas.height = Math.round(d * S)
  const g = canvas.getContext('2d'), X = x => (x + board.half) * S, Y = z => (z - board.back) * S
  const film = kind === 'film', bump = kind === 'bump'
  if (!film) { g.fillStyle = bump ? 'rgb(128,128,255)' : '#f3f1e9'; g.fillRect(0, 0, canvas.width, canvas.height) }
  const square = (x, y, a, fill) => { g.fillStyle = fill; g.fillRect(x - a / 2, y - a / 2, a, a) }
  const side = (x, y, a, b, turn, fill) => { g.save(); g.translate(x, y); g.rotate(turn); g.fillStyle = fill; g.beginPath(); g.moveTo(-a / 2, -a / 2); g.lineTo(a / 2, -a / 2); g.lineTo(b / 2, -b / 2); g.lineTo(-b / 2, -b / 2); g.fill(); g.restore() }
  const at = id => spotOf(id, { boardId, rails })
  if (kindOf(boardId).railGroups && !bump) {
    const { columns } = kindOf(boardId), x0 = X(-(columns - 1) / 2 - 0.4), x1 = X((columns - 1) / 2 + 0.4)
    for (const id of ['T+', 'T-', 'B+', 'B-']) {
      if (guessedAt(rails, id)) continue
      const z = at(`${id}1`).z, other = at(`${id[0]}${id[1] === '+' ? '-' : '+'}1`).z, out = Math.sign(z - other), y = Y(z + out * 0.78)
      g.strokeStyle = film ? (id[1] === '+' ? 'rgba(255,150,140,.75)' : 'rgba(150,190,255,.75)') : id[1] === '+' ? RED : BLUE; g.lineWidth = S * 0.085
      g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke()
      g.lineWidth = S * 0.1; for (const x of [x0 - S * 0.62, x1 + S * 0.62]) { const a = S * 0.24; g.beginPath(); g.moveTo(x - a, Y(z)); g.lineTo(x + a, Y(z)); if (id[1] === '+') { g.moveTo(x, Y(z) - a); g.lineTo(x, Y(z) + a) } g.stroke() }
    }
    if (!film) { g.fillStyle = 'rgba(60,50,30,.28)'; for (const z of [at('j1').z - 1.5, at('a1').z + 1.5]) g.fillRect(0, Y(z), canvas.width, S * 0.05) }
  }
  if (!bump) {
    g.fillStyle = film ? 'rgba(196,226,255,.8)' : INK; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `600 ${S * 0.56}px "Atkinson Hyperlegible Next Variable", Arial, sans-serif`
    const last = kindOf(boardId).columns, name = id => called?.(id) || { row: id[0], number: +id.slice(1) }
    for (let c = 1; c <= last; c++) { const { number } = name(`a${c}`); if (number === 1 || number % 5 === 0) for (const [row, by] of [['j', -0.98], ['a', 0.98]]) { const p = at(`${row}${c}`); g.fillText(String(number), X(p.x), Y(p.z + by)) } }
    for (const r of ROWS) for (const [c, by] of [[1, -1.02], [last, 1.02]]) { const p = at(`${r}${c}`); g.fillText(name(`${r}${c}`).row, X(p.x + by), Y(p.z)) }
  }
  for (const h of shownOn(boardId, rails)) {
    const p = at(h.id), x = X(p.x), y = Y(p.z), a = S * 0.78, b = S * 0.4
    if (film) { g.strokeStyle = 'rgba(170,212,255,.5)'; g.lineWidth = S * 0.035; g.strokeRect(x - a * 0.4, y - a * 0.4, a * 0.8, a * 0.8); continue }
    if (bump) { side(x, y, a, b, 0, 'rgb(128,62,214)'); side(x, y, a, b, Math.PI, 'rgb(128,194,214)'); side(x, y, a, b, Math.PI / 2, 'rgb(62,128,214)'); side(x, y, a, b, -Math.PI / 2, 'rgb(194,128,214)'); continue }
    square(x, y, a, '#e2dfd4'); side(x, y, a, b, 0, '#bdb9ab'); side(x, y, a, b, Math.PI / 2, '#cfcbbd'); side(x, y, a, b, -Math.PI / 2, '#d6d3c7'); side(x, y, a, b, Math.PI, '#e9e7dd'); square(x, y, b, '#26241f')
  }
  const t = new THREE.CanvasTexture(canvas); t.anisotropy = 8; if (!bump) t.colorSpace = THREE.SRGBColorSpace
  return t
}

// One folded strip with five pairs of leaves that pinch whatever is pushed in.
function clipGeometry(pairs, pitch = 1) {
  const parts = [], length = (pairs - 1) * pitch + 1.44
  const box = (w, h, d, x, y, z) => { const b = new THREE.BoxGeometry(w, h, d); b.translate(x, y, z); parts.push(b) }
  box(0.84, 0.06, length, 0, -3.16, 0)
  for (const s of [-1, 1]) box(0.06, 0.5, length, s * 0.4, -2.93, 0)
  const leaf = (x0, y0, x1, y1, z) => { const len = Math.hypot(x1 - x0, y1 - y0), b = new THREE.BoxGeometry(0.06, len, 0.78); b.rotateZ(Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2); b.translate((x0 + x1) / 2, (y0 + y1) / 2, z); parts.push(b) }
  for (let k = 0; k < pairs; k++) { const z = (k - (pairs - 1) / 2) * pitch; for (const s of [-1, 1]) { leaf(s * 0.4, -2.7, s * 0.1, -1.02, z); leaf(s * 0.1, -1.02, s * 0.24, -0.66, z) } }
  return mergeGeometries(parts)
}
const STRIP = clipGeometry(5), ALONG = clipGeometry(5).rotateY(Math.PI / 2)
// Seen from above, a clip is one bar under five holes.
const SPINE = new THREE.BoxGeometry(0.16, 0.1, 4.7).translate(0, -0.72, 0), SPINE_ALONG = new THREE.BoxGeometry(5.9, 0.1, 0.16).translate(0, -0.72, 0)
const BAR = new THREE.BoxGeometry(0.56, 0.3, 5).translate(0, -0.8, 0), BAR_ALONG = new THREE.BoxGeometry(6.1, 0.3, 0.56).translate(0, -0.8, 0)
const SHARED = new Set([STRIP, ALONG, SPINE, SPINE_ALONG, BAR, BAR_ALONG])

// Where the clip of a net lies: one entry per five holes. A rail that the photo does not show is not made up.
function clipPlaces(boardId, rails) {
  const out = new Map(), groups = new Map()
  for (const h of shownOn(boardId, rails)) { const key = h.kind === 'rail' ? `${h.net}|${Math.floor((+h.id.slice(2) - 1) / 5)}` : h.net; if (!groups.has(key)) groups.set(key, { net: h.net, rail: h.kind === 'rail', ids: [] }); groups.get(key).ids.push(h.id) }
  for (const { net, rail, ids } of groups.values()) { const s = ids.map(id => spotOf(id, { boardId, rails })); if (!out.has(net)) out.set(net, []); out.get(net).push({ x: s.reduce((a, p) => a + p.x, 0) / s.length, z: s.reduce((a, p) => a + p.z, 0) / s.length, rail }) }
  return out
}

// glass: only what the X-ray shows, for a board whose plastic is in a photo.
export function makeBoard({ boardId = 'half', rails = null, glass: only = false, called = null }) {
  const group = new THREE.Group(), { board } = deskOf(boardId, rails), depth = board.front - board.back
  const keepRight = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0), keepLeft = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0)
  const solid = new THREE.Group(), glass = new THREE.Group(), metal = new THREE.Group(); group.add(solid, glass, metal)
  const groove = 0.44, blocks = [[board.back, -groove], [groove, board.front]]
  // Plastic, in front of the sweep line.
  const ivory = new THREE.MeshStandardMaterial({ color: '#efede4', roughness: 0.58, clippingPlanes: [keepRight] })
  const face = only ? ivory : new THREE.MeshStandardMaterial({ map: paint(boardId, rails, 'colour'), normalMap: paint(boardId, rails, 'bump'), normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.55, clippingPlanes: [keepRight] })
  // Plastic turned to glass, behind it.
  const pane = new THREE.MeshBasicMaterial({ color: '#7fc0ff', transparent: true, opacity: 0.07, depthWrite: false, clippingPlanes: [keepLeft], side: THREE.DoubleSide })
  const film = new THREE.MeshBasicMaterial({ map: paint(boardId, rails, 'film', called), transparent: true, depthWrite: false, clippingPlanes: [keepLeft] })
  const rim = new THREE.LineBasicMaterial({ color: '#a8d5ff', transparent: true, opacity: 0.55, clippingPlanes: [keepLeft] })
  for (const [z0, z1] of blocks) {
    const box = new THREE.BoxGeometry(board.half * 2, BOARD_HEIGHT, z1 - z0); box.translate(0, -BOARD_HEIGHT / 2, (z0 + z1) / 2)
    const top = new THREE.PlaneGeometry(board.half * 2, z1 - z0); top.rotateX(-Math.PI / 2); top.translate(0, 0.004, (z0 + z1) / 2)
    const uv = top.attributes.uv, pos = top.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / (board.half * 2) + 0.5, 1 - (pos.getZ(i) - board.back) / depth)
    const b = new THREE.Mesh(box, ivory), t = new THREE.Mesh(top, face); b.castShadow = b.receiveShadow = t.receiveShadow = true; solid.add(b, t)
    glass.add(new THREE.Mesh(box, pane), new THREE.Mesh(top, film), new THREE.LineSegments(new THREE.EdgesGeometry(box), rim))
  }
  const floor = new THREE.Mesh(new THREE.BoxGeometry(board.half * 2, BOARD_HEIGHT - 1.2, groove * 2), ivory); floor.position.y = -(BOARD_HEIGHT + 1.2) / 2; floor.receiveShadow = true; solid.add(floor)
  // Clips.
  const places = clipPlaces(boardId, rails), all = [...places.values()].flat(), strips = all.filter(p => !p.rail), along = all.filter(p => p.rail)
  const nickel = new THREE.MeshStandardMaterial({ color: '#8fa9bf', metalness: 0.8, roughness: 0.4, emissive: '#3c78ad', emissiveIntensity: 0.16, clippingPlanes: [keepLeft] }), spine = new THREE.MeshBasicMaterial({ color: '#9fcdf2', clippingPlanes: [keepLeft] })
  const place = new THREE.Matrix4(), put = (geometry, list, look = nickel) => { const m = new THREE.InstancedMesh(geometry, look, list.length); list.forEach((p, k) => m.setMatrixAt(k, place.makeTranslation(p.x, 0, p.z))); metal.add(m); return m }
  if (strips.length) { put(STRIP, strips); put(SPINE, strips, spine) } if (along.length) { put(ALONG, along); put(SPINE_ALONG, along, spine) }
  for (const [net, list] of places) if (net.startsWith('rail')) { const x = list.map(p => p.x), bar = new THREE.Mesh(new THREE.BoxGeometry(Math.max(...x) - Math.min(...x) + 5.4, 0.06, 0.84), nickel); bar.position.set((Math.max(...x) + Math.min(...x)) / 2, -3.16, list[0].z); metal.add(bar) }
  const line = new THREE.Mesh(new THREE.BoxGeometry(0.12, BOARD_HEIGHT + 0.5, depth + 1.2), new THREE.MeshBasicMaterial({ color: '#e6f4ff', transparent: true, opacity: 0.9 })); line.position.set(0, -BOARD_HEIGHT / 2 + 0.2, (board.front + board.back) / 2); group.add(line)

  const sweep = s => {
    const x = -board.half - 0.6 + s * (board.half * 2 + 1.2)
    keepRight.constant = -x; keepLeft.constant = x
    solid.visible = s < 1; glass.visible = metal.visible = s > 0; line.visible = s > 0 && s < 1; line.position.x = x
  }
  sweep(0)
  const glow = (net, color) => { const out = new THREE.Group(); for (const p of places.get(net) || []) { for (const [geometry, opacity] of [[p.rail ? BAR_ALONG : BAR, 0.95], [p.rail ? ALONG : STRIP, 0.5]]) { const m = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false })); m.position.set(p.x, 0, p.z); m.scale.set(1.04, 1, 1.01); m.renderOrder = 3; out.add(m) } } return out }
  const dispose = () => group.traverse(o => { if (o.geometry && !SHARED.has(o.geometry)) o.geometry.dispose(); for (const m of [o.material].flat().filter(Boolean)) { m.map?.dispose(); m.normalMap?.dispose(); m.dispose() } })
  return { group, sweep, glow, places, dispose, size: board }
}
