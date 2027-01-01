// The desk: cutting mat, Arduino, breadboard and parts, with an X-ray that sweeps
// across and lets the current be seen. The same scene can be laid over a camera
// picture, so that the real board in someone's hand turns to glass.
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { getBoard } from '../core/board.js'
import { makeBoard } from './board.js'
import { clipMatrix, eyeOf, viewOf } from './eye.js'
import { BOARD_HEIGHT, deskOf, spotOf, UNO } from './layout.js'
import { makePart, makeUno } from './parts.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const ease = t => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2)
const DEEP = -1.7, BEADS = 110, AMBER = '#ffb938', COLD = '#ff5a4d', GOOD = '#46d98a'
const LIT = { mat: new THREE.Color('#ffffff') }, DARK = { mat: new THREE.Color('#33567a') }

function matTexture() {
  const c = document.createElement('canvas'), n = 1024, g = c.getContext('2d'); c.width = c.height = n
  g.fillStyle = '#217065'; g.fillRect(0, 0, n, n)
  for (let k = 0; k < 2600; k++) { const a = Math.sin(k * 12.9898) * 43758.5453, b = Math.sin(k * 78.233) * 12345.678, x = (a - Math.floor(a)) * n, y = (b - Math.floor(b)) * n; g.fillStyle = k % 2 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.05)'; g.fillRect(x, y, 2, 2) }
  const cells = 5, step = n / cells
  for (let k = 0; k < cells * 2; k++) { const p = k * step / 2; g.fillStyle = k % 2 ? 'rgba(214,240,226,.13)' : 'rgba(224,246,234,.34)'; const w = k % 2 ? 2 : 3; g.fillRect(p, 0, w, n); g.fillRect(0, p, n, w) }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t
}

export class Stage {
  constructor(canvas, { onMove = () => {}, onPick = () => {}, onFrame = () => {}, calm = false } = {}) {
    Object.assign(this, { calm, canvas, onMove, onPick, onFrame, xray: 0, goal: 0, mode: 'desk', inset: { right: 0, bottom: 0 }, parts: [], models: new Map(), time: 0, slow: 0 })
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1; r.localClippingEnabled = true
    this.scene = new THREE.Scene(); const pm = new THREE.PMREMGenerator(r); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture; pm.dispose()
    this.camera = new THREE.PerspectiveCamera(28, 1, 1, 600)
    this.eye = new THREE.Camera(); this.eye.matrixAutoUpdate = false
    this.controls = new OrbitControls(this.camera, canvas); Object.assign(this.controls, { enablePan: false, enableDamping: true, dampingFactor: 0.08, minPolarAngle: 0.02, maxPolarAngle: 1.32, rotateSpeed: 0.7 })
    this.key = new THREE.DirectionalLight('#fff3df', 2.3); this.key.position.set(-26, 46, 10); this.key.castShadow = true; this.key.shadow.mapSize.set(2048, 2048); this.key.shadow.radius = 5; this.key.shadow.bias = -0.0006; this.key.shadow.normalBias = 0.04
    Object.assign(this.key.shadow.camera, { left: -48, right: 48, top: 40, bottom: -46, near: 5, far: 130 })
    this.scene.add(this.key, this.key.target)
    this.mat = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: matTexture(), roughness: 0.86 })); this.mat.material.map.repeat.set(400 / 39.4, 400 / 39.4); this.mat.position.y = -BOARD_HEIGHT - 0.02; this.mat.receiveShadow = true; this.scene.add(this.mat)
    this.desk = new THREE.Group(); this.held = new THREE.Group(); this.scene.add(this.desk, this.held)
    this.beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.34, 14, 10), new THREE.MeshBasicMaterial({ color: AMBER }), BEADS); this.beads.count = 0; this.beads.frustumCulled = false; this.scene.add(this.beads)
    this.marks = new THREE.Group(); this.hot = new THREE.Group(); this.scene.add(this.marks, this.hot)
    this.hover = this.ring('#ffffff', 0.62); this.hover.visible = false; this.scene.add(this.hover)
    this.listen()
    this.loop = this.loop.bind(this); this.running = true; this.handle = requestAnimationFrame(this.loop)
  }

  ring(color, radius, width = 0.13) { const m = new THREE.Mesh(new THREE.TorusGeometry(radius, width, 10, 36).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, depthTest: false })); m.renderOrder = 9; return m }

  // ---- what lies on the desk ----

  setBoard(boardId, rails = null) {
    const key = JSON.stringify([boardId, rails]); if (key === this.boardKey) return
    this.boardKey = key; this.boardId = boardId; this.rails = rails
    for (const b of [this.board, this.ghost]) { if (b) { b.group.removeFromParent(); b.dispose() } }
    this.board = makeBoard({ boardId, rails }); this.desk.add(this.board.group); this.board.sweep(ease(this.xray))
    this.ghost = makeBoard({ boardId, rails, plain: true }); this.held.add(this.ghost.group)
    this.uno?.removeFromParent(); const { uno } = deskOf(boardId, rails); this.uno = makeUno(uno.left, uno.back); this.desk.add(this.uno)
    this.spots = [...getBoard(boardId).holes.map(h => h.id), ...Object.keys(UNO.pins).map(p => `pin:${p}`)].map(id => ({ id, at: this.spot(id) }))
    this.models.forEach(m => m.group.removeFromParent()); this.models.clear(); this.setParts(this.parts); this.frameDesk()
  }
  spot(id) { const p = spotOf(id, this); return p && V(p.x, p.y, p.z) }

  setParts(parts) {
    this.parts = parts
    const alive = new Set()
    let lane = 0
    for (const p of parts) {
      const turn = p.type === 'wire' ? { ...p, lane: (lane++ % 3) - 1 } : p, key = JSON.stringify(turn); alive.add(p.id)
      const old = this.models.get(p.id); if (old?.key === key) continue
      if (old) this.drop(old)
      const model = makePart(turn, p.ends.map(e => this.spot(e))); if (!model) { this.models.delete(p.id); continue }
      this.desk.add(model.group); this.models.set(p.id, { ...model, key })
    }
    for (const [id, m] of this.models) if (!alive.has(id)) { this.drop(m); this.models.delete(id) }
  }
  drop(model) { model.group.removeFromParent(); model.group.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose() } }) }

  // lamps: { id: 0..1 }, pressed: [ids], flows: [{ legs: [{ part, from, to }], stopsAt }], fix: { from, to }, nets: [clips in use]
  setState({ lamps = {}, pressed = [], flows = [], fix = null, nets = [] }) {
    for (const p of this.parts) { const m = this.models.get(p.id); m?.light?.(lamps[p.id] || 0); m?.press?.(pressed.includes(p.id)) }
    this.flows = flows.map(f => this.track(f)).filter(f => f.length > 2)
    this.hot.clear(); for (const { net, color } of nets) this.hot.add(this.board.glow(net, color || AMBER))
    this.marks.clear(); this.fix = fix
    if (fix) {
      const a = this.spot(fix.from), b = this.spot(fix.to)
      if (a && b) {
        const wrong = this.ring(COLD, 0.5, 0.11), right = this.ring(GOOD, 0.5, 0.13); wrong.position.copy(a).setY(a.y + 0.08); right.position.copy(b).setY(b.y + 0.08); right.userData.beat = true
        // A see-through plug hops from the wrong hole to the right one, again and again.
        const plug = this.parts.find(p => p.ends.includes(fix.from))?.type === 'wire', look = new THREE.MeshBasicMaterial({ color: GOOD, depthTest: false, transparent: true, opacity: 0.8 }), ghost = new THREE.Group()
        const body = new THREE.Mesh(plug ? new THREE.BoxGeometry(0.84, 2.5, 0.84) : new THREE.CylinderGeometry(0.16, 0.16, 2.5, 12), look), pin = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.3, 0.24), look); body.position.y = 1.35; pin.position.y = -0.5; body.renderOrder = pin.renderOrder = 10
        ghost.add(body, pin); ghost.userData = { a, b, look }; this.marks.add(wrong, right, ghost)
      }
    }
  }
  // One line through every part and clip the current passes.
  track({ legs = [], stopsAt = null }) {
    const points = []
    for (const { part, from, to } of legs) {
      const p = this.parts.find(x => x.id === part), m = this.models.get(part); if (!p || !m) continue
      points.push(...m.path(p.ends.indexOf(from), p.ends.lastIndexOf(to)))
    }
    if (stopsAt && points.length) { const s = this.spot(stopsAt); if (s) points.push(s.setY(DEEP)) }
    const at = [0]; for (let i = 1; i < points.length; i++) at.push(at[i - 1] + points[i].distanceTo(points[i - 1]))
    return Object.assign(points, { at, total: at.at(-1), broken: Boolean(stopsAt) })
  }

  setXray(on, now = false) { this.goal = on ? 1 : 0; if (now) { this.xray = this.goal; this.mood() } }

  // ---- looking ----

  setInset(inset) { this.inset = { ...this.inset, ...inset }; this.resize(this.width, this.height, true) }
  resize(width, height, force = false) {
    if (!width || !height || (!force && width === this.width && height === this.height)) return
    this.width = width; this.height = height; this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.slow > 1 ? 1 : this.slow ? 1.5 : 2)); this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
    this.camera.setViewOffset(width, height, this.inset.right / 2, this.inset.bottom / 2, width, height); this.camera.updateProjectionMatrix(); if (!this.touched) this.frameDesk()
  }
  // Far enough back that the board and every pin in use fit beside the sheet.
  frameDesk() {
    if (!this.width || !this.board) return
    const { half, front, back } = this.board.size, pins = this.parts.flatMap(p => p.ends).filter(e => e?.startsWith('pin:')).map(e => this.spot(e)).filter(Boolean), low = Math.max(front + 6, ...pins.map(p => p.z + 3)), left = Math.min(-half, ...pins.map(p => p.x - 2))
    const must = [V(left, 0, low), V(half, 0, low), V(-half, 5, back), V(half, 5, back), V(-half, -BOARD_HEIGHT, front), V(half, -BOARD_HEIGHT, front)], tilt = 0.62, aim = V(0, 0, (low + back) / 2)
    const freeX = (this.width - this.inset.right) / this.width, freeY = (this.height - this.inset.bottom) / this.height, tan = Math.tan(this.camera.fov * Math.PI / 360), view = V(-0.03, Math.cos(tilt), Math.sin(tilt)).normalize(), right = V(0, 1, 0).cross(view).normalize(), up = view.clone().cross(right)
    let far = 20
    for (const p of must) { const q = p.clone().sub(aim), d = q.dot(view); far = Math.max(far, d + Math.abs(q.dot(right)) * 1.07 / (tan * this.camera.aspect * freeX), d + Math.abs(q.dot(up)) * 1.16 / (tan * freeY)) }
    this.controls.target.copy(aim); this.camera.position.copy(aim).addScaledVector(view, far); this.controls.minDistance = far * 0.3; this.controls.maxDistance = far * 1.5; this.controls.update()
  }
  // Glide towards one hole, or back to the whole desk.
  lookAt(id) {
    const p = id && this.spot(id), from = { at: this.controls.target.clone(), eye: this.camera.position.clone() }; let to
    if (p) { const away = this.camera.position.clone().sub(this.controls.target).normalize(), far = this.controls.minDistance * 2.15; to = { at: p.clone().setY(0.5), eye: p.clone().setY(0.5).addScaledVector(away, far) } } else { this.touched = false; this.frameDesk(); to = { at: this.controls.target.clone(), eye: this.camera.position.clone() }; this.controls.target.copy(from.at); this.camera.position.copy(from.eye) }
    this.glide = { from, to, t: 0 }; if (p) this.touched = true
  }
  // Show the scene through the camera that sees the real board.
  setPicture(seen, width, height, rect) {
    this.mode = 'picture'; const { columns, H } = seen, P = eyeOf(H, columns, width, height), view = viewOf(H, columns, width, height)
    this.eye.matrixWorldInverse.fromArray(view); this.eye.matrixWorld.copy(this.eye.matrixWorldInverse).invert(); this.eye.projectionMatrix.fromArray(clipMatrix(P, view, rect, this.width, this.height)); this.eye.projectionMatrixInverse.copy(this.eye.projectionMatrix).invert()
    this.eye.matrixWorldAutoUpdate = false; this.visible = true
  }
  setDesk() { this.mode = 'desk' }
  hideOverlay() { this.visible = false }

  project(id, lift = 0) {
    const p = this.spot(id); if (!p) return null
    p.y += lift; p.applyMatrix4(this.view.matrixWorldInverse).applyMatrix4(this.view.projectionMatrix)
    return { x: (p.x + 1) / 2 * this.width, y: (1 - p.y) / 2 * this.height, seen: p.z < 1 }
  }
  get view() { return this.mode === 'desk' ? this.camera : this.eye }

  // ---- moving a leg ----

  listen() {
    const c = this.canvas, where = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
    const grab = (x, y) => {
      let best = null
      for (const p of this.parts) if (this.models.has(p.id)) p.ends.forEach((id, end) => { for (const lift of [0.2, 1.6]) { const s = this.project(id, lift + (id.startsWith('pin:') ? 0.6 : 0)); if (!s) continue; const d = Math.hypot(s.x - x, s.y - y) + (p.type === 'wire' ? 0 : 1.5); if (d < 20 && (!best || d < best.d)) best = { d, part: p.id, end, id, type: p.type } } })
      return best
    }
    const nearest = (x, y, drag) => {
      const mine = this.parts.find(p => p.id === drag.part), used = new Set(this.parts.flatMap(p => (p.id === drag.part ? [] : p.ends))); if (!mine) return null
      const other = mine.ends.length === 2 ? this.spot(mine.ends[1 - drag.end]) : null, reach = { led: 4.7, resistor: 15, wire: 999 }[mine.type]; let best = null
      for (const s of this.spots) {
        if (used.has(s.id) || (mine.ends.includes(s.id) && s.id !== mine.ends[drag.end]) || (mine.type !== 'wire' && s.id.startsWith('pin:'))) continue
        if (other && Math.hypot(other.x - s.at.x, other.z - s.at.z) > reach) continue
        const q = this.project(s.id), d = q ? Math.hypot(q.x - x, q.y - y) : 1e9; if (!best || d < best.d) best = { d, id: s.id }
      }
      return best && best.d < 46 ? best.id : null
    }
    this.on = {
      pointerdown: e => { if (this.mode !== 'desk' || e.button) return; this.glide = null; const hit = grab(...where(e)); if (!hit || hit.type === 'button') { this.touched = true; if (hit) this.onPick(hit.part); return } e.stopImmediatePropagation(); e.preventDefault(); this.drag = hit; this.controls.enabled = false; c.setPointerCapture(e.pointerId); c.style.cursor = 'grabbing' },
      pointermove: e => {
        if (this.mode !== 'desk') return
        const [x, y] = where(e)
        if (!this.drag) { const hit = e.buttons ? null : grab(x, y); this.show(hit?.id); c.style.cursor = hit ? (hit.type === 'button' ? 'pointer' : 'grab') : ''; return }
        const id = nearest(x, y, this.drag); if (id && id !== this.drag.id) { this.drag.id = id; this.show(id); this.onMove(this.drag.part, this.drag.end, id, false) }
      },
      pointerup: () => { if (!this.drag) return; const { part, end, id } = this.drag; this.drag = null; this.controls.enabled = true; c.style.cursor = ''; this.show(null); this.onMove(part, end, id, true) },
    }
    c.addEventListener('pointerdown', this.on.pointerdown, { capture: true }); c.addEventListener('pointermove', this.on.pointermove); c.addEventListener('pointerup', this.on.pointerup); c.addEventListener('pointercancel', this.on.pointerup)
  }
  show(id) { const p = id && this.spot(id); this.hover.visible = Boolean(p); this.hovered = id || null; if (p) this.hover.position.copy(p).setY(p.y + 0.1) }

  // ---- every frame ----

  mood() {
    const k = ease(this.xray), s = this.scene; this.board?.sweep(k)
    this.key.intensity = 2.3 - 1.75 * k; s.environmentIntensity = 0.5 - 0.22 * k; this.mat.material.color.copy(LIT.mat).lerp(DARK.mat, k)
    this.ghost?.sweep(1)
  }
  loop(now) {
    if (!this.running) return
    this.handle = requestAnimationFrame(this.loop); if (document.hidden || !this.width) return
    const dt = Math.min(0.05, (now - (this.last || now)) / 1000); this.last = now; this.time += dt
    // A slow computer gets fewer pixels instead of a jerky picture.
    this.lag = (this.lag ?? dt) * 0.97 + dt * 0.03; if (this.time > 2.5 && this.lag > 0.03 && this.slow < 2) { this.slow++; this.time = 0; this.resize(this.width, this.height, true) }
    if (this.xray !== this.goal) { this.xray = this.goal > this.xray ? Math.min(1, this.xray + dt / 1.15) : Math.max(0, this.xray - dt / 0.7); this.mood() } else if (!this.settled) { this.mood(); this.settled = true }
    const picture = this.mode === 'picture'
    this.desk.visible = this.mat.visible = !picture; this.held.visible = picture && this.visible; this.scene.background = null
    this.hot.visible = picture ? this.visible : this.xray > 0.97; this.marks.visible = picture ? this.visible : Boolean(this.fix)
    for (const m of this.marks.children) {
      if (m.userData.beat) m.scale.setScalar(1 + 0.16 * Math.sin(this.time * 5))
      if (m.userData.look) { const { a, b, look } = m.userData, t = this.calm ? 1 : (this.time % 2.1) / 2.1, k = ease(Math.min(1, Math.max(0, (t - 0.12) / 0.45))); m.position.lerpVectors(a, b, k).setY(a.y + (b.y - a.y) * k + Math.sin(k * Math.PI) * (2.2 + a.distanceTo(b) * 0.18)); look.opacity = 0.8 * Math.min(1, t / 0.12, this.calm ? 1 : (1 - t) / 0.12) }
    }
    this.flow(picture ? this.visible : this.xray > 0.97)
    if (this.glide) { const g = this.glide; g.t = Math.min(1, g.t + dt / 0.9); const k = ease(g.t); this.controls.target.lerpVectors(g.from.at, g.to.at, k); this.camera.position.lerpVectors(g.from.eye, g.to.eye, k); if (g.t === 1) this.glide = null }
    if (!picture) { this.controls.update(); this.camera.updateMatrixWorld() }
    this.renderer.setClearColor(0x000000, 0)
    this.renderer.render(this.scene, this.view)
    this.onFrame(this)
  }
  flow(on) {
    const list = on ? this.flows || [] : []; let n = 0; const m = new THREE.Matrix4(), p = V(), one = V(1, 1, 1), q = new THREE.Quaternion()
    for (const f of list) {
      const gap = 2.1, shift = (this.time * 7.5) % gap
      for (let d = shift; d < f.total && n < BEADS; d += gap) {
        let i = 1; while (i < f.at.length - 1 && f.at[i] < d) i++
        p.lerpVectors(f[i - 1], f[i], (d - f.at[i - 1]) / (f.at[i] - f.at[i - 1] || 1))
        const end = f.broken ? Math.min(1, (f.total - d) / 2.5) : 1; m.compose(p, q, one.setScalar(0.35 + 0.65 * end)); this.beads.setMatrixAt(n++, m)
      }
    }
    this.beads.count = n; this.beads.instanceMatrix.needsUpdate = true
  }
  dispose() {
    this.running = false; cancelAnimationFrame(this.handle); const c = this.canvas
    c.removeEventListener('pointerdown', this.on.pointerdown, { capture: true }); c.removeEventListener('pointermove', this.on.pointermove); c.removeEventListener('pointerup', this.on.pointerup); c.removeEventListener('pointercancel', this.on.pointerup)
    this.controls.dispose(); this.board?.dispose(); this.ghost?.dispose(); this.renderer.dispose()
  }
}
