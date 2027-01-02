import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { Stage } from '../src/breadboard/scene/stage.js'
import { makeBoard } from '../src/breadboard/scene/board.js'

// The stage without its picture: what it does with a hand on the desk.
function desk() {
  const heard = {}, moves = [], stage = Object.assign(Object.create(Stage.prototype), {
    canvas: { addEventListener: (k, f) => { heard[k] = f }, getBoundingClientRect: () => ({ left: 0, top: 0 }), setPointerCapture() {}, style: {} }, hover: new THREE.Object3D(), glide: null, time: 0, width: 1000, height: 600,
    parts: [{ id: 'ground', type: 'wire', ends: ['a12', 'pin:GND'] }], models: new Map([['ground', {}]]), controls: { enabled: true, target: new THREE.Vector3(0, 0, 8), minDistance: 10, update() {} }, camera: new THREE.PerspectiveCamera(), onPick() {}, onMove: (...m) => moves.push(m),
    spot: id => (id.startsWith('pin:') ? new THREE.Vector3(-30, 0, 0) : new THREE.Vector3(Number(id.slice(1)), 0, 0)), frameDesk() { this.framed = (this.framed || 0) + 1 },
    // Ten pixels from hole to hole, and where the camera has flown off to, a hole is somewhere else.
    project(id) { return { x: id.startsWith('pin:') ? 900 : Number(id.slice(1)) * 30 + (this.flown || 0), y: 300, seen: true } },
  }); stage.camera.position.set(0, 20, 10); stage.spots = ['a10', 'a11', 'a12', 'a13'].map(id => ({ id, at: stage.spot(id) })); stage.listen()
  const at = (x, more) => ({ clientX: x, clientY: 300, button: 0, buttons: 1, pointerId: 1, stopImmediatePropagation() {}, preventDefault() {}, ...more }); return { stage, heard, moves, at }
}

test('while a hand holds a leg the camera stays where it is, and flies when it lets go', () => {
  const { stage, heard, moves, at } = desk(); heard.pointerdown(at(360)); assert.ok(stage.drag); heard.pointermove(at(330)); assert.deepEqual(moves.at(-1), ['ground', 0, 'a11', false])
  // It lights up: the page wants to show the whole desk again. The leg is still in the hand.
  stage.lookAt(''); assert.equal(stage.glide, null, 'not yet'); stage.flown = stage.glide ? 30 : 0; heard.pointermove(at(331)); heard.pointerup(at(331)); assert.deepEqual(moves.at(-1), ['ground', 0, 'a11', true]); assert.ok(stage.glide, 'now')
  // Without anything to wait for it flies at once.
  stage.glide = null; stage.lookAt('a12'); assert.ok(stage.glide); stage.glide = null; heard.pointerdown(at(360)); heard.pointerup(at(360)); assert.equal(stage.glide, null, 'nobody asked for anything during this one')
})

test('a hand takes the leg in the red ring, also where the leg of another part stands right in front of it', () => {
  // The resistor is in c10, the LED in d10 behind it, and the camera looks down on them from the front: the top of the
  // resistor's leg covers the hole d10.
  const { stage, heard, at } = desk(), where = { c10: [300, 330], c5: [100, 330], d10: [300, 300], e10: [300, 270], a12: [360, 390], 'pin:GND': [900, 600] }; stage.project = (id, lift = 0) => ({ x: where[id][0], y: where[id][1] - lift * 20, seen: true })
  stage.parts = [{ id: 'resistor', type: 'resistor', ends: ['c5', 'c10'] }, { id: 'lamp', type: 'led', ends: ['d10', 'e10'] }]; stage.models = new Map([['resistor', {}], ['lamp', {}]])
  const take = (x, y) => { heard.pointerdown({ ...at(x), clientY: y }); const got = stage.drag && `${stage.drag.part} ${stage.drag.id}`; stage.drag = null; return got }
  stage.fix = { part: 'lamp', from: 'd10', to: 'd11' }; for (const [x, y] of [[300, 300], [300, 297], [306, 304], [294, 292]]) assert.equal(take(x, y), 'lamp d10', `${x}, ${y}`)
  // Farther away it is for any other leg, and without a ring the nearest one is taken.
  assert.equal(take(300, 330), 'resistor c10'); assert.equal(take(100, 325), 'resistor c5'); stage.fix = null; assert.equal(take(300, 297), 'lamp d10', 'its foot is nearer than the top of the one in front'); assert.equal(take(300, 326), 'resistor c10')
  // The plug of a wire is thick and hides the hole behind it. A ring is drawn on top of everything.
  where.b10 = [300, 360]; stage.parts.push({ id: 'signal', type: 'wire', ends: ['pin:GND', 'b10'] }); stage.models.set('signal', {}); assert.equal(take(300, 327), 'signal b10'); stage.fix = { part: 'resistor', from: 'c10', to: 'c11' }; assert.equal(take(300, 327), 'resistor c10')
})

test('the sheet may grow or shrink while a hand holds a leg: the picture makes room for it when the hand lets go', () => {
  // On a phone the sheet covers the lower part of the picture. As soon as the circuit works its text changes, and with it its height.
  globalThis.window ??= { devicePixelRatio: 1 }; const { stage, heard, at } = desk(); delete stage.project; Object.assign(stage, { inset: { right: 0, bottom: 300 }, touched: true, slow: 0, renderer: { setPixelRatio() {}, setSize() {} } }); stage.camera.lookAt(6, 0, 0); stage.resize(1000, 600, true)
  const place = () => { const { x, y } = stage.project('a11'); return [Math.round(x), Math.round(y)] }, before = place(), q = stage.project('a12', 0.2); heard.pointerdown({ ...at(q.x), clientY: q.y }); assert.ok(stage.drag)
  stage.setInset({ right: 0, bottom: 200 }); assert.deepEqual(place(), before, 'the holes stay under the finger'); stage.resize(1000, 600, true); assert.deepEqual(place(), before)
  heard.pointerup({ ...at(q.x), clientY: q.y }); assert.equal(place()[1] - before[1], 50); stage.setInset({ bottom: 300 }); assert.deepEqual(place(), before, 'and at once when nothing is held')
})

// A page that counts who listens to it.
function page() { const ears = []; return { ears, addEventListener: (k, f) => ears.push([k, f]), removeEventListener: (k, f) => { const n = ears.findIndex(e => e[0] === k && e[1] === f); if (n >= 0) ears.splice(n, 1) } } }

test('a closed 3D view leaves nobody listening on the page, also when its canvas is gone by then', () => {
  const root = page(), canvas = Object.assign(page(), { style: {}, clientHeight: 600, getRootNode: () => root }), stage = Object.assign(Object.create(Stage.prototype), { canvas, root, on: {}, handle: 0, scene: new THREE.Scene(), renderer: { dispose() {} } })
  stage.controls = new OrbitControls(new THREE.PerspectiveCamera(), canvas); assert.equal(root.ears.length, 1, 'the controls wait for the Ctrl key'); const before = globalThis.cancelAnimationFrame; globalThis.cancelAnimationFrame = () => {}
  try { canvas.getRootNode = () => canvas; stage.dispose() } finally { globalThis.cancelAnimationFrame = before }
  assert.deepEqual(root.ears, []); assert.deepEqual(canvas.ears, [])
})

test('what all boards share is given back as well when one is closed', () => {
  const pen = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => pen), set: (o, k, v) => { o[k] = v; return true } }), before = globalThis.document; globalThis.document = { createElement: () => ({ getContext: () => pen }) }
  try {
    const board = makeBoard({ boardId: 'half' }), shapes = new Set(), freed = new Set(), all = root => root.traverse(o => { if (o.geometry) shapes.add(o.geometry) }); all(board.group); all(board.glow('bottom:5', '#fff')); all(board.glow('rail:T+', '#fff')); assert.ok(shapes.size > 6)
    shapes.forEach(s => s.addEventListener('dispose', () => freed.add(s))); board.dispose(); assert.equal([...shapes].filter(s => !freed.has(s)).length, 0, 'a renderer holds on to every shape until it hears that it is gone')
  } finally { globalThis.document = before }
})

test('the halo of a lamp, one picture for all views, is given back when a view is closed', () => {
  const pen = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => pen), set: (o, k, v) => { o[k] = v; return true } }), before = [globalThis.document, globalThis.cancelAnimationFrame]; globalThis.document = { createElement: () => ({ getContext: () => pen }) }; globalThis.cancelAnimationFrame = () => {}
  try {
    const stage = Object.assign(Object.create(Stage.prototype), { canvas: page(), root: page(), on: {}, controls: { dispose() {} }, renderer: { dispose() {} }, scene: new THREE.Scene(), boardId: 'half' }), held = new Set()
    stage.scene.add(stage.make({ id: 'lamp', type: 'led', color: 'red', ends: ['f27', 'f25'] }).group); stage.scene.traverse(o => { for (const x of [o.geometry, o.material, o.material?.map]) if (x) { held.add(x); x.addEventListener('dispose', () => held.delete(x)) } })
    assert.ok([...held].some(x => x.isTexture)); stage.dispose(); assert.deepEqual([...held].map(x => x.type), [], 'a renderer holds on to each of them until it hears that it is gone')
  } finally { [globalThis.document, globalThis.cancelAnimationFrame] = before }
})

test('behind another page nothing is drawn', () => {
  const { stage } = desk(); let drawn = 0; const nothing = () => {}; Object.assign(stage, { running: true, board: {}, xray: 0, goal: 0, settled: true, marks: new THREE.Group(), hot: new THREE.Group(), flow: nothing, scene: {}, onFrame: nothing, renderer: { setClearColor: nothing, render: () => { drawn++ } } }); stage.loop = stage.loop.bind(stage)
  const before = [globalThis.requestAnimationFrame, globalThis.document]; globalThis.requestAnimationFrame = () => 1; globalThis.document = { hidden: false }
  try { stage.canvas.getClientRects = () => []; stage.loop(16); assert.equal(drawn, 0); stage.canvas.getClientRects = () => [{}]; stage.loop(32); assert.equal(drawn, 1); globalThis.document = { hidden: true }; stage.loop(48); assert.equal(drawn, 1) } finally { [globalThis.requestAnimationFrame, globalThis.document] = before }
})
