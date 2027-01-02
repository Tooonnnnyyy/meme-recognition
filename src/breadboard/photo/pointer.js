// What lies on top of a photo while a person marks where the legs go in: the strip
// under the finger, the marks made so far, a ruler, and the magnifier.
import { LAST_V, getBoard, kindOf } from '../core/board.js'
import { clipOf } from '../core/circuit.js'
import { rowAt } from './names.js'
import { nearestHole } from './read.js'

const AMBER = '#ffc23d', DARK = 'rgba(9,24,40,.86)', FACE = '"Atkinson Hyperlegible Next Variable", "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif'
const WAVE = 900, SHOWN = 5.4                          // ms; holes across the magnifier

// The holes that share one piece of metal with this one.
export const stripOf = (boardId, hole) => { const board = getBoard(boardId), net = clipOf(board, hole); return board.holes.filter(h => h.net === net).map(h => h.id) }
export const inView = ([x, y], [w, h]) => x >= 0 && y >= 0 && x <= w && y <= h
// The hole at this place of the photo. Beside the photo there is none, even where the board would go on. looking: by
// somebody who only looks inside; then there is none either where a rail was snapped off. Who marks a leg may know better.
export const touched = ({ lens, boardId }, size, at, reach, looking = false) => { const hole = inView(at, size) ? nearestHole(lens, boardId, at, reach)?.id : null; return hole && !(looking && lens.gone(hole)) ? hole : null }
// The holes that the photo shows, of a board that may reach beyond it.
export const holesOn = ({ lens, boardId }, size) => getBoard(boardId).holes.map(x => x.id).filter(lens.there).filter(id => inView(lens.hole(id), size))
// Its outline as the two ends of a thick line; a rail is drawn hole by hole instead.
const endsOf = holes => [holes[0], holes.at(-1)]

// The next hole in a direction of the screen. Over the groove it has to look further. open: whether a hole can be gone to.
export function stepFrom(lens, boardId, hole, [x, y], open = () => true) {
  const [a, b] = lens.hole(hole), step = lens.pitch(...lens.place(hole))
  for (let far = 1; far < 5; far += 0.5) { const to = nearestHole(lens, boardId, [a + x * far * step, b + y * far * step], 0.9)?.id; if (to && to !== hole) return open(to) ? to : hole }
  return hole
}

// A point of the photo, moved with an arrow key.
export const moved = (at, way, far, size) => at.map((p, k) => Math.max(1, Math.min(size[k] - 1, p + way[k] * far)))

// Where our own row numbers go: outside the board beside their row; where that is out of
// the window or the photo, at its edge, still on their row. rowOf: where a side has a number
// printed. photo: its size; a row that lies outside it gets no number.
export function rulerSpots(lens, { columns, top, bottom, photo = null, rowOf = (_, n) => (n <= columns ? n - 1 : null) }, spot, [w, h]) {
  const out = [], inside = p => p.x > 16 && p.y > 14 && p.x < w - 16 && p.y < h - 14, there = (u, v) => !photo || inView(lens.at(u, v), photo), taken = u => there(u, 0) || there(u, LAST_V)
  for (let n = 10; n <= 60; n += 10) for (const [edge, way] of [[bottom, 1], [top, -1]]) {
    const u = rowOf(way > 0 ? 'bottom' : 'top', n); if (u === null || !taken(u)) continue
    const a = spot(lens.at(u, edge)), b = spot(lens.at(u, edge + way)), l = Math.hypot(b.x - a.x, b.y - a.y) || 1, along = far => ({ x: a.x + (b.x - a.x) / l * far, y: a.y + (b.y - a.y) / l * far })
    if (there(u, edge) && inside(along(22))) { out.push({ n, ...along(22), tick: [a, along(9)] }); continue }
    for (let v = edge; (v - LAST_V / 2) * way > 0; v -= way * 0.2) { const p = spot(lens.at(u, v)); if (there(u, v) && inside(p)) { out.push({ n, ...p, tick: null }); break } }
  }
  return out
}

// How many holes the magnifier shows, so that they are always larger than on the photo.
// A mouse does not cover what it points at: once the photo is that close, it needs none.
export function glassHoles(pitch, px, finger) { return !finger && pitch >= px / SHOWN ? null : Math.min(SHOWN, px / (pitch * 1.25)) }

const meet = ([a, b, w], [p, q, l]) => a < p + l && p < a + w && b < q + 26 && q < b + 26

export class Layer {
  constructor(canvas, view) { Object.assign(this, { canvas, view, ctx: canvas.getContext('2d'), marks: [], notes: [], hover: null, point: null, named: false, nameOf: id => id, dots: [], every: false, ruler: false, inside: false, found: null, wave: 0 }) }
  set(patch) { Object.assign(this, patch); this.draw() }
  resize() { const { css, dpr } = this.view; if (!css) return; this.canvas.width = Math.round(css[0] * dpr); this.canvas.height = Math.round(css[1] * dpr); this.draw() }
  dispose() { this.gone = true; cancelAnimationFrame(this.frame) }

  draw(now = performance.now()) {
    const { ctx: c, view, found } = this; if (!view.css || this.gone) return
    // Chrome now and then leaves old rings on a layer that is cleared and then stays empty.
    const waves = now - this.wave < WAVE + 500; this.canvas.style.visibility = this.dots.length || this.point || this.notes.length || (found && (this.every || this.ruler || this.hover || this.marks.length || waves)) ? 'visible' : 'hidden'
    c.setTransform(view.dpr, 0, 0, view.dpr, 0, 0); c.clearRect(0, 0, ...view.css); c.lineCap = c.lineJoin = 'round'
    for (const p of this.point ? [...this.dots, this.point] : this.dots) this.ring(view.spot(p), 11, AMBER)
    this.taken = []; for (const n of this.notes) this.note(n)
    if (!found) return
    const { lens, boardId } = found, at = id => view.spot(lens.hole(id)), size = id => lens.pitch(...lens.place(id)) * view.fit.scale
    if (this.every) for (const [color, more] of [['rgba(6,16,28,.75)', 1.4], [AMBER, 0]]) { c.fillStyle = color; for (const id of holesOn(found, view.size)) { const p = at(id); c.beginPath(); c.arc(p.x, p.y, Math.min(Math.max(1.6, size(id) * 0.15) + more, size(id) * (more ? 0.34 : 0.24)), 0, 7); c.fill() } }
    if (waves) { this.ripple(now, at, size); cancelAnimationFrame(this.frame); this.frame = requestAnimationFrame(t => this.draw(t)) }
    if (this.ruler && kindOf(boardId).railGroups) this.numbers(lens)
    if (this.hover && !this.inside) this.strip(stripOf(boardId, this.hover), at, size(this.hover))
    const rings = this.marks.map(({ hole, text, tight }) => ({ hole, text, ...at(hole), r: Math.max(7, size(hole) * (tight ? 0.36 : 0.5)) }))
    for (const m of rings) this.ring(m, m.r, AMBER)
    // The next leg often goes into the very next row, so a name must not hide that.
    for (const m of rings) if (m.text && !(this.inside && m.hole === this.hover)) { const [u, v] = lens.place(m.hole), beside = [-1, 1].map(d => view.spot(lens.at(u + d, v))); this.tag(m.text, m, m.r, [...rings.filter(o => o !== m).map(o => ({ ...o, much: 10 })), ...beside.map(b => ({ ...b, r: m.r * 0.6, much: 4 }))]) }
    if (this.hover) { const r = Math.max(7, size(this.hover) * 0.5); this.ring(at(this.hover), r, AMBER); const name = this.named && this.nameOf(this.hover); if (name) this.tag(name, at(this.hover), r) }
  }

  ripple(now, at, size) {
    const { ctx: c, found: { lens, boardId } } = this, t = (now - this.wave) / WAVE, { columns } = kindOf(boardId)
    for (const h of getBoard(boardId).holes) { if (!lens.there(h.id)) continue; const s = t * 1.25 - (lens.place(h.id)[0] / columns) * 0.75, a = Math.max(0, Math.min(1, s * 5)) * Math.max(0, Math.min(1, (1.5 - t) * 2.2)); if (a <= 0) continue; const p = at(h.id); c.globalAlpha = a * 0.9; c.fillStyle = AMBER; c.beginPath(); c.arc(p.x, p.y, size(h.id) * (0.16 + 0.16 * Math.max(0, 1 - Math.abs(s - 0.15) * 4)), 0, 7); c.fill() }
    c.globalAlpha = 1
  }

  strip(holes, at, size) {
    const { ctx: c } = this; c.save(); c.strokeStyle = 'rgba(255,194,61,.34)'; c.lineWidth = size * 0.86
    const [a, b] = endsOf(holes).map(at); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); c.restore()
  }

  ring({ x, y }, r, color) {
    const { ctx: c } = this; c.lineWidth = 5.5; c.strokeStyle = 'rgba(6,16,28,.75)'; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); c.lineWidth = 2.6; c.strokeStyle = color; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke()
  }

  // Beside the ring: to its right unless that is out of view or covers something in the way.
  tag(text, { x, y }, r, inWay = []) {
    const { ctx: c, view: { css: [W, H] }, taken = [] } = this; c.font = `640 14px ${FACE}`; c.textBaseline = 'middle'
    const w = c.measureText(text).width + 14, far = r + 8, spots = [[x + far, y - 13], [x - far - w, y - 13], [x - w / 2, y - far - 24], [x - w / 2, y + far - 2]]
    const cost = ([a, b]) => (a < 4 || b < 4 || a + w > W - 4 || b + 26 > H - 4 ? 100 : 0) + inWay.reduce((s, o) => s + (o.x > a - o.r && o.x < a + w + o.r && o.y > b - o.r && o.y < b + 26 + o.r ? o.much : 0), 0) + taken.reduce((s, t) => s + (meet(t, [a, b, w]) ? 10 : 0), 0)
    this.plate(text, [...spots.reduce((best, s) => (cost(s) < cost(best) ? s : best)), w])
  }

  plate(text, [x, y, w]) {
    const { ctx: c } = this; this.taken = [...(this.taken || []), [x, y, w]]
    c.fillStyle = DARK; c.beginPath(); c.roundRect(x, y, w, 26, 3); c.fill(); c.fillStyle = '#fff'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(text, x + 7, y + 14)
  }

  // A few words on top of something in the photo, at the first of its places that is free.
  note({ spots, text }) {
    const { ctx: c, taken, view: { css: [W, H] } } = this; c.font = `640 14px ${FACE}`; const w = c.measureText(text).width + 14
    const box = spots.map(p => this.view.spot(p)).map(({ x, y }) => [x - w / 2, y - 13, w]).find(([a, b]) => a > 4 && b > 4 && a + w < W - 4 && b + 26 < H - 4 && !taken.some(t => meet(t, [a, b, w]))); if (box) this.plate(text, box)
  }

  // Our own row numbers, to hold against the printed ones.
  numbers(lens) {
    const { ctx: c, view, found } = this, { columns } = found, out = side => lens.edge(side) + 0.1
    c.font = `720 15px ${FACE}`; c.textAlign = 'center'; c.textBaseline = 'middle'
    for (const { n, x, y, tick } of rulerSpots(lens, { columns, top: -out('top'), bottom: LAST_V + out('bottom'), photo: view.size, rowOf: (side, n) => rowAt(found, side, n) }, p => view.spot(p), view.css)) {
      if (tick) { c.lineWidth = 2; c.strokeStyle = AMBER; c.beginPath(); tick.forEach((p, k) => (k ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); c.stroke() }
      c.fillStyle = DARK; c.beginPath(); c.roundRect(x - 15, y - 12, 30, 24, 3); c.fill(); c.fillStyle = AMBER; c.fillText(n, x, y + 1)
    }
  }
}

// An enlarged piece of the photo, from the sharpest copy there is. `middle` is in
// picture pixels; `ratio` is how much larger the sharp copy is.
export function magnify(canvas, { big, ratio, found, middle, hole, px = 200, holes = SHOWN, tone = AMBER }) {
  const dpr = Math.min(2, window.devicePixelRatio || 1), c = canvas.getContext('2d'); if (canvas.width !== px * dpr) canvas.width = canvas.height = px * dpr
  const pitch = found ? found.lens.pitch(...found.lens.place(hole || 'e10') || [9, 7]) : 26, scale = px / holes / pitch, k = scale / ratio
  c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = '#0c1a2b'; c.fillRect(0, 0, px, px); c.imageSmoothingQuality = 'high'
  c.drawImage(big, px / 2 - middle[0] * scale, px / 2 - middle[1] * scale, big.width * k, big.height * k)
  if (!found || !hole) { c.strokeStyle = tone; c.lineWidth = 2; c.beginPath(); c.moveTo(px / 2 - 12, px / 2); c.lineTo(px / 2 + 12, px / 2); c.moveTo(px / 2, px / 2 - 12); c.lineTo(px / 2, px / 2 + 12); c.stroke(); return }
  const spot = id => { const [x, y] = found.lens.hole(id); return [px / 2 + (x - middle[0]) * scale, px / 2 + (y - middle[1]) * scale] }, [x, y] = spot(hole)
  c.lineCap = 'round'; for (const id of stripOf(found.boardId, hole)) { const [a, b] = spot(id); c.strokeStyle = 'rgba(255,194,61,.55)'; c.lineWidth = 1.5; c.beginPath(); c.arc(a, b, px / holes * 0.34, 0, 7); c.stroke() }
  c.strokeStyle = 'rgba(6,16,28,.8)'; c.lineWidth = 6; c.beginPath(); c.arc(x, y, px / holes * 0.5, 0, 7); c.stroke(); c.strokeStyle = tone; c.lineWidth = 3; c.stroke()
}
