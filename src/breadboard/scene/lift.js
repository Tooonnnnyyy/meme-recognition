// The board of a photo as a thing that can be turned: the same holes, the same six legs, and
// the plastic is glass. It begins where the phone was, so that it grows out of the photo.
import * as THREE from 'three'
import { makeBoard } from './board.js'
import { framed, gathered, photoCamera, sideCamera } from './camera.js'
import { eyeOf, pieceOf } from './eye.js'
import { BOARD_HEIGHT } from './layout.js'
import { hang } from './lead.js'
import { makeLead } from './parts.js'
import { makeSkin } from './skin.js'
import { Stage, ease } from './stage.js'
import { LAST_V, getBoard, guessedAt } from '../core/board.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = 1.7, DOWN = 0.95, PLUG = 0.6          // seconds
const between = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k) }
const STILL = 6, REACH = 24        // pixels
const HIGH = 4, HOP = 4.5           // holes: how high a wire runs over the board, from where a part comes down

export class Lifted extends Stage {
  // picture: the photo under X-ray, or the piece of it that `crop` says. called: what a hole is
  // called on it. wayOf(part, from, to): where a part runs in the photo, or null.
  // rails: as seen in the photo, or known to be there because a leg is in one. flat: see makeSkin.
  // onTouch(hole): whoever only looks inside points at holes here too.
  constructor(canvas, { found, picture, flat = null, called, rails = found.seen.rails, onTouch = null, ...rest }) {
    super(canvas, rest); const { seen: { H, width, height, crop }, boardId, columns } = found
    Object.assign(this, { found, H, columns, size: [width, height], crop, P: pieceOf(eyeOf(H, columns, width, height), crop), boardId, rails, onTouch, wayOf: () => null, tints: {}, head: null, loose: {}, leads: {}, veils: {}, spots: [] })
    this.warm = new THREE.Group(); this.scene.add(this.warm); this.mat.removeFromParent(); this.renderer.shadowMap.enabled = false; this.bead = 0.5; this.glare = 0.1; this.setXray(true, true)
    this.board = makeBoard({ boardId, rails, glass: true, called }); this.desk.add(this.board.group); this.board.sweep(1)
    const { half, back, front } = this.board.size, box = new THREE.Box3(V(-half, -BOARD_HEIGHT, back), V(half, 0, front)), { position } = this.phone({ scale: 1, x: 0, y: 0 }, this.size)
    this.around = { phone: position, box, pitch: found.lens.pitch(...found.lens.place('e5')) }; this.skin = makeSkin(picture, this.P, position, box, flat); this.scene.add(...[this.skin.table, this.skin.board, this.skin.parts].filter(Boolean)); this.stand(0)
  }

  // Nothing here can be moved by hand, only turned. Whoever has not done that yet sees all of it
  // also when the window changes.
  listen() {
    const at = e => { const r = this.canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }; let down = null
    this.on = {
      pointerdown: e => { down = at(e) },
      pointermove: e => { if (this.onTouch && !e.buttons && e.pointerType === 'mouse') this.point(this.holeAt(...at(e))) },
      // A press that did not turn anything is meant for the hole under it.
      pointerup: e => { const [x, y] = at(e), hole = this.onTouch && down && Math.hypot(x - down[0], y - down[1]) < STILL ? this.holeAt(x, y) : null; down = null; if (hole) this.onTouch(hole) },
      pointerleave: () => this.point(null),
    }
    const c = this.canvas; c.addEventListener('pointerdown', this.on.pointerdown, { capture: true }); c.addEventListener('pointermove', this.on.pointermove); c.addEventListener('pointerup', this.on.pointerup); c.addEventListener('pointerleave', this.on.pointerleave)
    this.controls.addEventListener('start', () => { this.touched = true })
  }
  holeAt(x, y) {
    if (!this.up || this.flight) return null
    let best = null, d = REACH; for (const { id } of getBoard(this.boardId).holes) { const p = guessedAt(this.rails, id) ? null : this.project(id), far = p?.seen ? Math.hypot(p.x - x, p.y - y) : d; if (far < d) { d = far; best = id } } return best
  }
  point(hole) { if (!this.onTouch || hole === (this.hovered || null)) return; this.show(hole); this.warm.clear(); if (hole) this.warm.add(this.board.glow(getBoard(this.boardId).byId.get(hole).net, '#ffb938')) }
  frameDesk() { if (this.up && !this.flight && this.about) { this.side = this.beside(this.about, this.phone({ scale: 1, x: 0, y: 0 }, this.size).position); this.settle() } }

  spot(id) {
    if (this.loose?.[id]) return this.loose[id].clone()
    const p = id && this.found?.lens.place(id); return p ? V(p[0] - (this.columns - 1) / 2, 0, p[1] - LAST_V / 2) : null
  }

  // A wire to the Arduino runs as it does in the photo, as far as it can be seen there.
  make(part) {
    const tint = this.tints[part.id], far = part.ends.findIndex(e => e?.startsWith('pin:')); if (far < 0) return super.make(tint ? { ...part, tint } : part)
    const hole = part.ends[1 - far], at = this.spot(hole); if (!at) return null
    const line = this.wayOf(part, hole, part.ends[far]), way = line && hang(this.P, line, at, this.around), points = way?.points.length > 3 ? way.points : this.arc(at); this.loose[part.ends[far]] = points.at(-1); this.leads[part.ends[far]] = points
    // Where it hangs in the air its picture must not lie on the table as well.
    this.veils[part.id] = way?.edge > 0 ? [line.slice(way.edge, way.landed + 1), this.around.pitch * 0.75, true] : null
    return makeLead(points, tint || '#5b6670', far === 1)
  }
  // The last place of such a wire that lies well inside the window and is free, for its name.
  endInView(pin, [side, top], free = () => true) {
    for (const p of [...(this.leads[pin] || [])].slice(3).reverse()) { const q = p.clone().project(this.camera), x = (q.x + 1) / 2 * this.width, y = (1 - q.y) / 2 * this.height; if (q.z < 1 && x > side && x < this.width - side && y > top && y < this.height - 20 && free(x, y)) return { x, y } }
    return null
  }
  arc(at) { const way = at.z > 0 ? 1 : -1; return Array.from({ length: 13 }, (_, k) => { const t = k / 12; return V(at.x + way * 0.6 * t * t, HIGH * Math.sin(Math.min(1, t * 1.6) * Math.PI / 2), at.z + way * 7.5 * t) }) }

  // 0: a flat photo. 1: a board that stands on the table, with the parts on it. The wires run
  // where they run in the photo; of everything else it is only known where it goes in, so that
  // grows out of its holes while its picture fades.
  stand(k) {
    this.skin.board.show(1 - between(0.06, 0.6, k)); this.skin.table.show(1, 0.004 + 0.2 * k, k); const s = Math.max(0.001, between(0.08, 0.7, k))
    for (const p of this.parts) { const m = this.models.get(p.id); if (!m || p.ends.some(e => e.startsWith('pin:'))) continue; const [a, b] = p.ends.map(e => this.spot(e)), at = a.add(b).multiplyScalar(0.5); m.group.scale.setScalar(s); m.group.position.copy(at).multiplyScalar(1 - s) }
  }
  setParts(parts) {
    const was = new Map(this.parts.map(p => [p.id, p.ends.join()])), moved = this.up && !this.flight && !this.calm ? parts.filter(p => was.has(p.id) && was.get(p.id) !== p.ends.join()).map(p => p.id) : []
    super.setParts(parts); this.plug = null; this.skin?.veil([...Object.values(this.veils).filter(Boolean), ...(this.head ? [[[this.head.at], this.head.size * 1.7, false]] : [])]); for (const m of this.models.values()) m.group.position.y = 0
    if (this.skin) this.stand(this.flight ? this.flight.k : this.up ? 1 : 0); if (moved.length) { this.plug = { ids: moved, at: 0 }; for (const id of moved) if (this.models.has(id)) this.models.get(id).group.position.y = HOP }
  }
  // A part that was moved comes down into its new holes, and only then the current flows.
  setState(state) { if (!this.plug) { super.setState(state); return } this.plug.then = state; super.setState({}) }
  plugIn() {
    const { ids, then } = this.plug; this.plug.at ||= performance.now(); const t = Math.min(1, (performance.now() - this.plug.at) / 1000 / PLUG)
    for (const id of ids) { const m = this.models.get(id); if (m) m.group.position.y = HOP * (1 - t * t) } if (t === 1) { this.plug = null; if (then) super.setState(then) }
  }

  // Out of the photo and down to the side, or back. fit: how the photo lies in the window.
  phone(fit, css = [this.width, this.height]) { return photoCamera(this.H, this.columns, this.size, framed(fit, this.crop), css) }
  lie(fit) { const { position, quaternion, projection } = this.phone(fit); this.controls.enabled = false; this.still = { position, quaternion, projection }; this.aim(this.still, this.still, 0); this.stand(0) }
  fly(up, { fit, holes = [] }, done = () => {}) {
    this.still = null; const start = this.phone(fit), k = this.flight ? this.flight.k : this.up ? 1 : 0
    this.touched = false; if (up) { this.about = holes; this.side = this.beside(holes, start.position) }
    this.flight = { from: k ? this.pose() : start, to: up ? this.poseOf(this.side) : start, at: 0, k, began: k, up, done }; this.controls.enabled = false; this.up = up
  }
  // The holes the answer is about, the circuit round them, and the lamp up to its head.
  beside(holes, from) {
    const at = id => this.spot(id), plugged = this.parts.flatMap(p => p.ends).filter(e => !e.startsWith('pin:')), lamp = this.parts.find(p => p.type === 'led'), seen = gathered(holes.map(at).filter(Boolean), plugged.map(at).filter(Boolean)), head = lamp && lamp.ends.some(e => seen.some(p => p.distanceTo(at(e)) < 0.01))
    return sideCamera(seen, from, { fov: this.camera.fov, aspect: this.width / this.height, high: head ? 6.8 : 5 })
  }
  pose() { return { position: this.camera.position.clone(), quaternion: this.camera.quaternion.clone(), projection: this.camera.projectionMatrix.clone() } }
  poseOf({ position, target }) { const c = this.camera.clone(); c.position.copy(position); c.up.set(0, 1, 0); c.lookAt(target); c.updateProjectionMatrix(); return { position, quaternion: c.quaternion.clone(), projection: c.projectionMatrix.clone() } }

  aim(from, to, k) {
    const c = this.camera; c.position.lerpVectors(from.position, to.position, k); c.quaternion.slerpQuaternions(from.quaternion, to.quaternion, k)
    c.projectionMatrix.elements.forEach((_, i, all) => { all[i] = from.projection.elements[i] + (to.projection.elements[i] - from.projection.elements[i]) * k }); c.projectionMatrixInverse.copy(c.projectionMatrix).invert()
  }
  // A cut-out is only true from where the phone was. Seen from elsewhere it would be a smear, so it goes.
  flat() {
    const { parts } = this.skin, { target } = this.side || {}; if (!parts || !target) return
    parts.show(1 - between(0.1, 0.32, this.camera.position.clone().sub(target).angleTo(this.around.phone.clone().sub(target))))
  }
  steer(dt) { this.move(dt); this.flat() }
  move(dt) {
    if (this.plug) this.plugIn()
    const f = this.flight; if (this.still) { this.aim(this.still, this.still, 0); return } if (!f) { if (this.up) super.steer(dt); return }
    f.at ||= performance.now(); const t = this.calm ? 1 : Math.min(1, (performance.now() - f.at) / 1000 / (f.up ? UP : DOWN)), k = ease(t); f.k = f.began + ((f.up ? 1 : 0) - f.began) * k; this.aim(f.from, f.to, k); this.stand(f.k)
    if (t < 1) return
    this.flight = null; if (f.up) this.settle(); f.done()
  }
  settle() {
    const { target, position } = this.side, far = position.distanceTo(target); this.camera.position.copy(position); this.controls.target.copy(target)
    Object.assign(this.controls, { enabled: true, minDistance: far * 0.45, maxDistance: far * 3, maxPolarAngle: 1.45 }); this.controls.update()
  }
  // Whoever goes back and forth many times must not run out of 3D contexts.
  dispose() { this.skin.dispose(); super.dispose(); this.renderer.forceContextLoss() }
}
