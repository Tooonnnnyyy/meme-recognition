// Puts the X-ray of a photo on a canvas, bottom to top: photo, film, metal, current
// inside the metal, the parts cut out of the photo, current in the wires, light, rings.
import { clipsBetween, filmOf, fitPicture, metalOf, piece, pointAt, zoomPicture } from './film.js'
import { midOf, within } from './frame.js'
import { layNames } from './label.js'
import { halfPlane } from './lens.js'
import { glowOf } from './tint.js'
import { getBoard } from '../core/board.js'
import { clipOf } from '../core/circuit.js'

const SWEEP = 1150, WAIT = 250, GLIDE = 620, SPEED = 1.75, GAP = 52, DRIFT = 0.16         // ms, ms, ms, picture pixels per ms, between beads, bead speed
const AMBER = '255,194,61', RED = '#ff5a4d', GREEN = '#58d08a', CREAM = '#ffdf95'
const TONES = { wrong: RED, right: GREEN, ask: `rgb(${AMBER})` }
const ease = t => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2), canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h })
const trail = (c, points) => { points.forEach(([x, y], k) => (k ? c.lineTo(x, y) : c.moveTo(x, y))) }

// The film with every piece of metal under it, drawn once per picture.
function develop(picture, lens, boardId, [w, h]) {
  const film = canvasOf(w, h), c = film.getContext('2d', { willReadFrequently: true }), from = [], pitch = lens.pitch(...middleOf(lens, [w, h]))
  c.drawImage(picture, 0, 0, w, h); const image = c.getImageData(0, 0, w, h); image.data.set(filmOf(image.data, w, h, pitch * 0.3)); c.putImageData(image, 0, 0)
  for (let u = 0; u < lens.columns; u++) if (sees(lens, u, [w, h])) from.push(u)
  c.lineJoin = 'round'; c.beginPath()
  for (const h of getBoard(boardId).holes) { const p = lens.place(h.id); if (!from.includes(Math.round(p[0])) || !lens.there(h.id)) continue; trail(c, [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => lens.at(p[0] + a * 0.2, p[1] + b * 0.2))); c.closePath() }
  c.lineWidth = pitch * 0.028; c.strokeStyle = 'rgba(190,226,250,.3)'; c.stroke()
  for (const id of clipsBetween(boardId, from[0] ?? 0, from.at(-1) ?? 0, lens.there)) {
    const m = metalOf(lens, boardId, id)
    c.beginPath(); trail(c, m.outline); c.closePath(); c.fillStyle = 'rgba(150,200,236,.15)'; c.fill(); c.lineWidth = pitch * 0.032; c.strokeStyle = 'rgba(186,224,250,.55)'; c.stroke()
    c.beginPath(); m.springs.forEach(s => trail(c, s)); c.lineWidth = pitch * 0.045; c.strokeStyle = 'rgba(206,234,252,.42)'; c.stroke()
  }
  return film
}
const sees = (lens, u, [w, h]) => [-3, 0, 5.5, 11, 14].some(v => { if (lens.away(u, v) <= 0) return false; const [x, y] = lens.at(u, v); return x > -40 && y > -40 && x < w + 40 && y < h + 40 })
function middleOf(lens, [w, h]) { let best = [lens.columns / 2, 5.5], d = Infinity; for (let u = 0; u < lens.columns; u++) { const [x, y] = lens.at(u, 5.5), e = Math.hypot(x - w / 2, y - h / 2); if (e < d) { d = e; best = [u, 5.5] } } return best }

export class PhotoView {
  // whole: rather leave a margin beside the picture than cut off a piece of `keep`.
  constructor(canvas, { lens, boardId, size, keep, whole = false, calm = false, onSettled, onFit }) {
    Object.assign(this, { canvas, lens, boardId, size, keep, whole, calm, onSettled, onFit, ctx: canvas.getContext('2d'), fit: { scale: 1, x: 0, y: 0 }, films: new WeakMap(), began: null, story: null, wait: 0 })
    this.tick = this.tick.bind(this); this.seen = true; if (lens) this.setLens(lens, boardId)
  }

  // Before the board was found there is no lens, and only the picture is shown.
  setLens(lens, boardId) {
    Object.assign(this, { lens, boardId, still: null }); this.films = new WeakMap(); this.pitch = lens.pitch(...middleOf(lens, this.size))
    const us = []; for (let u = -6; u <= lens.columns + 5; u += 0.5) if (sees(lens, u, this.size)) us.push(u)
    const ends = [us[0] - 1, us.at(-1) + 1]; this.sweepFrom = lens.away(ends[0], 5.5) < lens.away(ends[1], 5.5) ? ends : [...ends].reverse()
  }

  // `cut` holds the parts alone, on a transparent ground. Both in picture pixels.
  // `sharp` is a larger copy of the picture for when it is shown enlarged.
  setPicture(picture, cut, sharp = null) { this.sharp = sharp; this.still = null; const old = this.picture && { picture: this.picture, cut: this.cut, film: this.films.get(this.picture) }; this.picture = picture; this.cut = cut; if (old && old.picture !== picture && !this.calm) this.fade = { ...old, at: performance.now() }; this.kick() }
  film(picture = this.picture) { if (!this.films.has(picture)) this.films.set(picture, develop(picture, this.lens, this.boardId, this.size)); return this.films.get(picture) }
  // The whole photo under X-ray, without current, rings and names.
  negative() { const sheet = canvasOf(...this.size), c = sheet.getContext('2d'); for (const layer of [this.film(), this.cut]) if (layer) c.drawImage(layer, 0, 0, ...this.size); return sheet }
  setStory(story, { from = 0 } = {}) { this.still = null; this.story = story; this.settled = false; if (this.began !== null) this.started = performance.now() - from / SPEED - (this.calm ? 1e6 : 0); this.kick() }

  // Without a story: the hole whose metal glows under the X-ray, or null.
  touch(hole) { const net = hole && clipOf(getBoard(this.boardId), hole); this.touched = hole; if (net === this.glows) return; this.glows = net; this.kick() }

  // plan: what moduleOn gives, or null. Its names are written on top of the module, as if they were printed there.
  setModule(plan) { this.module = plan; this.kick() }

  play(now = performance.now()) { this.still = null; this.film(); this.began = now - (this.calm ? 1e6 : 0); this.started = this.began + SWEEP + WAIT; this.settled = false; this.kick() }
  rest() { this.still = null; this.began = null; this.kick() }

  // When only the height changes, as the bar of a phone's browser comes and goes or the paper
  // below needs another line, whoever moved in on something stays there.
  resize(width, height, dpr = Math.min(2, window.devicePixelRatio || 1)) {
    const stays = this.css?.[0] === width && this.zoomed()
    this.still = null; this.css = [width, height]; this.canvas.width = Math.round(width * dpr); this.canvas.height = Math.round(height * dpr); this.dpr = dpr
    this.glide = null; this.fit = stays ? zoomPicture(this.fit, this.size, this.css, 1, [0, 0]) : fitPicture(this.size, this.keep, width, height, this.whole); this.draw(performance.now()); this.onFit?.(); this.kick()
  }
  // Moves in on a part of the picture.
  approach(keep) { this.keep = keep; if (!this.css) return; this.still = null; this.glide = { from: this.fit, to: fitPicture(this.size, keep, ...this.css, this.whole), at: performance.now() - (this.calm ? 1e6 : 0) }; this.kick() }
  // Ends the way there at once. Returns how many pixels of the window the picture under p still had to go.
  arrive(p) {
    if (!this.glide) return 0
    const was = this.back(p); this.fit = this.glide.to; this.glide = null; this.draw(performance.now()); this.onFit?.(); const { x, y } = this.spot(was); return Math.hypot(x - p[0], y - p[1])
  }
  // Back to the part it shows by itself; has somebody moved in on it?
  home() { if (this.css && this.zoomed()) this.approach(this.keep) }
  zoomed() { return this.fit.scale > fitPicture(this.size, this.keep, ...this.css, this.whole).scale * 1.05 }
  // Closer or further round a point of the window, and along with two fingers.
  zoom(by, [x, y], [dx, dy] = [0, 0]) { this.still = this.glide = null; this.fit = zoomPicture(this.fit, this.size, this.css, by, [x, y], [dx, dy]); this.draw(performance.now()); this.onFit?.(); this.kick() }
  back([x, y]) { return [(x - this.fit.x) / this.fit.scale, (y - this.fit.y) / this.fit.scale] }
  spot([x, y]) { return { x: x * this.fit.scale + this.fit.x, y: y * this.fit.scale + this.fit.y } }
  watch(on) { this.seen = on; if (on) this.kick() }
  kick() { if (!this.frame && !this.gone) this.frame = requestAnimationFrame(this.tick) }
  tick(now) { this.frame = 0; if (this.gone || !this.css) return; const moving = this.draw(now); if (moving && this.seen && !document.hidden) this.kick() }
  dispose() { this.gone = true; cancelAnimationFrame(this.frame) }

  // Returns whether something will look different in the next frame.
  draw(now) {
    if (!this.picture) return false
    if (this.glide) { const { from, to, at } = this.glide, k = ease(Math.min(1, (now - at) / GLIDE)), mix = n => from[n] + (to[n] - from[n]) * k; this.fit = { scale: mix('scale'), x: mix('x'), y: mix('y') }; if (now - at >= GLIDE) this.glide = null; this.onFit?.() }
    const { ctx: c, fit: f, dpr: d, story, size: [w, h], pitch } = this
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.canvas.width, this.canvas.height); c.setTransform(d * f.scale, 0, 0, d * f.scale, d * f.x, d * f.y); c.lineJoin = c.lineCap = 'round'
    const over = this.began !== null && story ? (now - this.started) * SPEED - story.path.total : -1
    if (over > 1300 && !this.fade && !this.glide && !this.calm) { if (!this.still) this.keep_(now); if (this.still !== 'making') { c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(this.still, 0, 0); c.setTransform(d * f.scale, 0, 0, d * f.scale, d * f.x, d * f.y); const goes = story.lit || story.round; if (goes) this.onPhoto(() => this.beads(story, story.path.total, 1, now)); if (story.lit) this.light(story, 1, now); this.names(story, 1); return goes } }
    const age = this.fade ? (now - this.fade.at) / 320 : 1, old = age < 1 ? this.fade : null; if (age >= 1) this.fade = null
    const both = (now_, before) => { if (old && before) { c.drawImage(before, 0, 0, w, h); c.globalAlpha = age; c.drawImage(now_, 0, 0, w, h); c.globalAlpha = 1 } else c.drawImage(now_, 0, 0, w, h) }
    both(this.sharp && f.scale * d > 1 ? this.sharp : this.picture, old?.picture)
    const t = this.began === null ? 0 : Math.min(1, Math.max(0, (now - this.began) / SWEEP)), head = this.began === null || !story ? -1 : (now - this.started) * SPEED, end = story ? story.path.total : 0
    const stuck = story && !story.lit && head >= end, lampAt = story?.way.find(s => s.part === story.lampPart), on = story?.lit && lampAt && head > (lampAt.from + lampAt.to) / 2
    if (t > 0) {
      c.save(); const u = this.sweepFrom[0] + (this.sweepFrom[1] - this.sweepFrom[0]) * ease(t)
      if (t < 1) { const side = halfPlane(this.lens, u, w, h), low = this.sweepFrom[0] < this.sweepFrom[1]; c.beginPath(); if (!low) c.rect(0, 0, w, h); if (side.length) { trail(c, side); c.closePath() } c.clip('evenodd') }
      both(this.film(), old?.film)
      if (this.touched && !story) this.onPhoto(() => this.clip(this.touched))
      if (story && head >= 0) this.onPhoto(() => { this.metal(story, head, stuck); this.current(story, head, stuck, now, true) })
      if (this.cut) both(this.cut, old?.cut)
      c.restore()
      if (t < 1) this.sweepLine(u); else if (this.module && !story) this.print(this.module)
    }
    if (story && head >= 0) this.onPhoto(() => this.current(story, head, stuck, now, false))
    if (on && this.still !== 'making') this.light(story, Math.min(1, (head - (lampAt.from + lampAt.to) / 2) / (SPEED * 240)), now)
    if (stuck || on) this.rings(story, Math.min(1, (head - (on ? lampAt.to : end)) / (SPEED * 260)))
    if (story && head >= 0 && (story.lit ? on : stuck) && this.still !== 'making') this.names(story, Math.min(1, (head - (story.lit ? lampAt.to : end)) / (SPEED * 260) + (story.lit ? 1 : 0)))
    if (story && !this.settled && head >= (story.lit ? (lampAt?.to ?? end) : end)) { this.settled = true; queueMicrotask(() => this.onSettled?.(story)) }
    return Boolean(this.glide) || Boolean(!this.calm && (old || (this.began !== null && (t < 1 || (story && (head < end || story.lit || story.round || head < end + 1200))))))
  }

  // A copy of the finished picture without what keeps moving, and without the names above that.
  keep_(now) {
    this.still = 'making'; this.draw(now); const copy = canvasOf(this.canvas.width, this.canvas.height); copy.getContext('2d').drawImage(this.canvas, 0, 0); this.still = copy
  }

  // A ring on every pin, to hold against the solder in the photo, and its name beside it, towards the middle; and a plug
  // where the USB socket should be, unless nobody knows at which end. end: that is being asked about, so there are no names yet.
  print({ outline, plate, pins, plug, asks, end }) {
    const { ctx: c, fit: { scale } } = this, shape = points => { c.beginPath(); trail(c, points); c.closePath() }, glows = pin => this.touched && clipOf(getBoard(this.boardId), pin.hole) === this.glows
    c.save(); c.lineJoin = 'round'; c.textBaseline = 'middle'; shape(outline); c.lineWidth = 2 / scale; c.strokeStyle = CREAM; c.stroke()
    const write = (text, [x, y], turn, align, size, weight, color, wide) => { c.save(); c.translate(x, y); c.rotate(turn); c.textAlign = align; c.font = `${weight} ${size.toFixed(1)}px "Atkinson Hyperlegible Next Variable", sans-serif`; c.fillStyle = color; c.fillText(text, 0, size * 0.05, wide); c.restore() }
    if (plug) { shape(plug.shape); c.fillStyle = 'rgba(9,24,40,.72)'; c.fill(); c.lineWidth = (end ? 3.5 : 2) / scale; c.strokeStyle = end ? `rgb(${AMBER})` : CREAM; c.stroke() }
    const part = plug && midOf(plug.shape, this.size); if (part?.share > 0.3) write('USB', part.at, plug.turn, 'center', Math.max(11 / scale, Math.min(plug.size * Math.min(1, part.share * 1.6), 30 / scale)), 760, end ? `rgb(${AMBER})` : '#fff')
    if (end) { c.lineWidth = 6 / scale; c.strokeStyle = `rgb(${AMBER})`; c.beginPath(); trail(c, [outline[0], outline[3]]); c.stroke() } else { shape(plate); c.fillStyle = 'rgba(9,24,40,.8)'; c.fill() }
    for (const pin of end ? [] : pins) {
      const { at: [x, y], way, pitch, room, turn, name, hole } = pin, on = asks ? hole === asks : glows(pin), size = Math.min(room * 0.72, 22 / scale), back = Math.cos(turn) * way[0] + Math.sin(turn) * way[1] < 0
      c.lineWidth = (on ? 3 : 1.6) / scale; c.strokeStyle = on ? `rgb(${AMBER})` : CREAM; c.beginPath(); c.arc(x, y, room * 0.34, 0, 7); c.stroke()
      write(name, [x + way[0] * pitch * 0.62, y + way[1] * pitch * 0.62], turn, back ? 'right' : 'left', size, on ? 800 : 640, on ? `rgb(${AMBER})` : CREAM, pitch * 2.2)
    }
    c.restore()
  }

  // Nothing is known of the board where the photo ends.
  onPhoto(draw) { const { ctx: c } = this; c.save(); c.beginPath(); c.rect(0, 0, ...this.size); c.clip(); draw(); c.restore() }

  sweepLine(u) {
    const { ctx: c, lens, fit } = this, a = lens.at(u, -4), b = lens.at(u, 15), far = (p, q) => [p[0] + (p[0] - q[0]) * 2, p[1] + (p[1] - q[1]) * 2]
    c.save(); c.shadowColor = '#bfe6ff'; c.shadowBlur = 26 * this.dpr * fit.scale; c.strokeStyle = '#f2fbff'; c.lineWidth = 2.5 / fit.scale; c.beginPath(); trail(c, [far(a, b), far(b, a)]); c.stroke(); c.restore()
  }

  // Strips glow from the moment the current gets to them.
  metal(story, head, stuck) {
    for (const s of story.way) {
      if (!s.under || head < s.from) continue
      const dead = story.short || (stuck && !story.ask && !story.round && !s.goal && !s.plain && s === story.way.at(-1)); this.clip(s.hole, dead, Math.min(1, (head - s.from) / (SPEED * 160)))
    }
  }
  clip(hole, dead = false, a = 1) {
    const { ctx: c, pitch } = this, m = metalOf(this.lens, this.boardId, hole)
    c.save(); c.globalAlpha = a; c.shadowColor = dead ? RED : `rgba(${AMBER},.9)`; c.shadowBlur = 20 * this.dpr * this.fit.scale
    c.beginPath(); trail(c, m.outline); c.closePath(); c.fillStyle = dead ? 'rgba(255,90,77,.5)' : `rgba(${AMBER},.5)`; c.fill(); c.shadowBlur = 0
    c.lineWidth = pitch * 0.05; c.strokeStyle = dead ? '#ffb1a9' : '#ffe3a0'; c.stroke(); c.beginPath(); m.springs.forEach(p => trail(c, p)); c.lineWidth = pitch * 0.05; c.strokeStyle = dead ? 'rgba(255,214,208,.8)' : 'rgba(255,240,205,.85)'; c.stroke(); c.restore()
  }

  // An open circuit carries nothing: once the way ends, the beads stop and fade.
  current(story, head, stuck, now, under) {
    const { ctx: c, fit, path = story.path } = this, fade = stuck && !story.round ? Math.max(0, 1 - (head - path.total) / (SPEED * 700)) : 1, width = Math.max(3.2 / fit.scale, this.pitch * 0.085)
    for (const s of story.way) {
      if (Boolean(s.under) !== under || head <= s.from) continue
      const line = piece(path, s.from, Math.min(s.to, head)); if (!line.length) continue
      c.save(); if (s.behind) { c.beginPath(); c.rect(0, 0, ...this.size); trail(c, s.behind); c.closePath(); c.clip('evenodd') }
      c.globalAlpha = under ? 0.55 : 0.4 + 0.45 * fade; c.strokeStyle = story.short ? RED : `rgb(${AMBER})`; c.lineWidth = width; if (!under) { c.shadowColor = `rgba(${AMBER},.9)`; c.shadowBlur = 9 * this.dpr * fit.scale }
      if (s.guess) { c.setLineDash([this.pitch * 0.28, this.pitch * 0.24]); c.globalAlpha *= 0.75; c.shadowBlur = 0 }
      c.beginPath(); trail(c, line); c.stroke(); c.restore()
    }
    if (fade > 0 && this.still !== 'making') this.beads(story, head, fade, now, under)
  }

  beads(story, head, fade, now, under = null) {
    const { ctx: c, path = story.path } = this, r = Math.max(3.2 / this.fit.scale, this.pitch * 0.085) * 0.62
    c.fillStyle = `rgba(255,250,228,${fade})`; c.beginPath()
    for (let s = (this.calm ? 0 : now * DRIFT) % GAP; s < Math.min(head, path.total); s += GAP) {
      const on = story.way.find(q => s >= q.from && s < q.to); if (!on || (under !== null && Boolean(on.under) !== under)) continue
      const at = pointAt(path, s); if (on.behind && within(on.behind, at)) continue
      c.moveTo(at[0] + r, at[1]); c.arc(at[0], at[1], r, 0, 7)
    }
    c.fill()
  }

  // In the colour of its glass, and only where its head was seen.
  light({ lamp }, a, now) {
    if (!lamp) return
    const { ctx: c } = this, [x, y] = lamp.at, r = lamp.size, k = a * (this.calm ? 1 : 0.96 + 0.04 * Math.sin(now / 90)), tint = glowOf(lamp.tint), shine = (white, alpha) => `rgba(${tint.map(v => Math.round(v + (255 - v) * white))},${alpha})`
    c.save(); c.globalCompositeOperation = 'lighter'
    for (const [size, stops] of [[r * 4.6, [[0, shine(0, 0.62 * k)], [0.35, shine(0, 0.26 * k)], [1, shine(0, 0)]]], [r * 1.25, [[0, shine(0.76, 0.95 * k)], [0.4, shine(0.3, 0.6 * k)], [1, shine(0, 0)]]]]) {
      const g = c.createRadialGradient(x, y, 0, x, y, size); stops.forEach(s => g.addColorStop(...s)); c.fillStyle = g; c.beginPath(); c.arc(x, y, size, 0, 7); c.fill()
    }
    c.restore()
  }

  // The leg to move, where it belongs and the strip that waits there; yellow where nobody could see.
  rings({ rings }, a) {
    if (a <= 0) return
    const { ctx: c, lens, pitch, fit } = this, thick = Math.max(3 / fit.scale, pitch * 0.07), dash = [pitch * 0.2, pitch * 0.16]
    for (const { hole, tone, strip, plain } of rings) {
      const color = TONES[tone], [x, y] = lens.hole(hole), wrong = tone === 'wrong'
      c.save(); c.globalAlpha = a; c.strokeStyle = color
      if (strip) this.onPhoto(() => { c.strokeStyle = plain ? CREAM : color; c.lineWidth = thick * 0.7; c.setLineDash(dash); c.beginPath(); trail(c, metalOf(lens, this.boardId, hole).outline); c.closePath(); c.stroke() })
      c.lineWidth = thick; c.setLineDash(wrong ? [] : dash); c.shadowColor = 'rgba(4,12,22,.9)'; c.shadowBlur = 6 * this.dpr; c.beginPath(); c.arc(x, y, pitch * (wrong ? 0.52 + 0.5 * (1 - a) ** 2 : 0.46), 0, 7); c.stroke(); c.restore()
    }
  }

  // Names of the places the text talks about, on dark plates. While the picture moves in they
  // already stand where they will fit at its end.
  names(story, a) {
    if (!story.names?.length || a <= 0) return
    const { ctx: c, lens, pitch, css: [width, height] } = this, { scale, x, y } = this.glide?.to || this.fit, size = Math.max(15 / scale, pitch * 0.66), high = size * 1.34, wide = text => c.measureText(text).width + size * 0.5
    c.save(); c.globalAlpha = a; c.font = `740 ${size.toFixed(1)}px "Atkinson Hyperlegible Next Variable", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'
    const rings = story.rings.map(({ hole }) => { const [p, q] = lens.hole(hole); return { x: p, y: q, r: pitch * 0.56 } }), edge = 3 / scale
    for (const { text, tone, plain, at: [p, q] } of layNames(story.names.map(n => ({ ...n, spots: n.spots || [n.at] })), { wide, high, rings, inside: [edge - x / scale, edge - y / scale, (width - x) / scale - edge, (height - y) / scale - edge] })) {
      const w = wide(text); c.fillStyle = 'rgba(9,24,40,.84)'; c.beginPath(); c.roundRect(p - w / 2, q - high / 2, w, high, size * 0.16); c.fill()
      c.fillStyle = plain ? CREAM : tone === 'wrong' ? '#ff9a90' : tone === 'right' ? '#6fe0a0' : CREAM; c.fillText(text, p, q + size * 0.05)
    }
    c.restore()
  }
}
