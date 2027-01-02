import React, { useEffect, useRef, useState } from 'react'
import { Layer, glassHoles, magnify, stepFrom } from './photo/pointer.js'
import { nearestHole } from './photo/read.js'
import { PhotoView } from './photo/view.js'

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }, GLASS = 200, NONE = [], same = id => id
const LINGER = 1150, GLIDE = 660                       // ms: the board is seen whole first, then the photo moves in
const HOLD = 230, SLIP = 9                             // ms, pixels: a finger that stays wants the magnifier, one that moves off wants to move the photo
const TWICE = 500, NEAR = 8                            // ms, pixels: a second press so soon and so close belongs to the first
const AWAY = 12                                        // pixels: a mouse that moved on so far wants the magnifier again
const REACH = { mouse: 0.75, touch: 1 }                // holes
const OWN = 'a, button, .lifted'                       // what lies on the photo and looks after itself

// The middle of the magnifier: above a finger, to the right of a mouse, always inside the photo.
function glassAt(x, y, finger, [w, h]) {
  const half = GLASS / 2, low = half + 8, inside = (p, size) => Math.max(low, Math.min(size - low, p))
  if (!finger) { const right = x + half + 46; return [inside(w - low < right ? x - half - 46 : right, w), inside(y - half - 20, h)] }
  // No room above the finger: beside it.
  return y < GLASS + 60 ? [inside(w / 2 < x ? x - half - 60 : x + half + 60, w), inside(y - half - 54, h)] : [inside(x, w), inside(y - half - 54, h)]
}

// A photo with a magnifier. aim: 'hole' (touches snap to holes), 'point' or null.
// A mouse shows what it is over before it clicks, so a click counts at once. A finger covers
// its hole: it only chooses one (onAim), and a button confirms it. aimed: what was chosen.
// onMiss: where it pointed there is no hole. Nothing is marked while the photo moves by itself.
// marks: [{ end, hole, text }]. every: a dot in every hole, to see whether they fit.
// keep: the part of the photo to show; linger: the first time, show all of it for a moment.
// turn: changes with every question; the photo then goes back to `keep`, unless stay.
export function PhotoStage({ shot, found, cut, keep, linger = false, children, marks = NONE, dots = NONE, notes = NONE, every = false, ruler = false, aim, aimed = null, turn = 0, stay = false, nameOf = same, label, story, hold = null, onHole, onPoint, onAim, onMiss, onThere, onSettled }) {
  const box = useRef(null), canvas = useRef(null), over = useRef(null), glass = useRef(null), name = useRef(null), view = useRef(null), layer = useRef(null), now = useRef({}), came = useRef(false), mouse = useRef(null), spent = useRef(null), [spoken, setSpoken] = useState('')
  now.current = { shot, found, aim, aimed, nameOf, onHole, onPoint, onAim, onMiss, onThere, onSettled }

  useEffect(() => {
    const { width, height } = shot.picture, v = view.current = new PhotoView(canvas.current, { lens: null, size: [width, height], keep: { x: 0, y: 0, w: width, h: height }, whole: true, calm: calm(), onSettled: s => now.current.onSettled?.(s), onFit: () => { l.draw(); if (mouse.current && v.glide && now.current.aim && !rests(mouse.current)) show(...mouse.current) } }), l = layer.current = new Layer(over.current, v)
    v.setPicture(shot.picture, null, shot.big); if (hold) hold.current = v
    const size = new ResizeObserver(() => { const r = box.current?.getBoundingClientRect(); if (r?.width) { v.resize(r.width, r.height); l.resize() } }), wake = () => v.kick()
    size.observe(box.current); document.addEventListener('visibilitychange', wake); document.fonts?.ready.then(() => l.draw())
    return () => { size.disconnect(); document.removeEventListener('visibilitychange', wake); v.dispose(); l.dispose() }
  }, [shot])
  useEffect(() => { if (!found) return; const fresh = !layer.current.found; view.current.setLens(found.lens, found.boardId); layer.current.set({ found, wave: fresh && !calm() ? performance.now() : 0 }) }, [found])
  useEffect(() => { if (cut) view.current.setPicture(shot.picture, cut, shot.big) }, [cut])
  useEffect(() => {
    if (!keep) return undefined
    const move = () => { came.current = true; view.current.approach(keep) }, late = calm() || came.current || !linger ? 0 : LINGER, go = late ? setTimeout(move, late) : move(), done = setTimeout(() => now.current.onThere?.(), late + (calm() ? 0 : GLIDE)); return () => { clearTimeout(go); clearTimeout(done) }
  }, [keep])
  useEffect(() => { if (!stay) view.current.home() }, [turn])
  useEffect(() => { layer.current.set({ marks, dots, notes, every, ruler, nameOf }) }, [marks, dots, notes, every, ruler, nameOf])
  useEffect(() => { const v = view.current; if (!story) { v.rest(); v.setStory(null); return } const on = v.began !== null; v.setStory(story); if (!on) v.play() }, [story])
  useEffect(() => { if (!aimed) hide() }, [aim, aimed])

  // After a click the mouse often stays where it is, and the next leg is close by: the magnifier would cover it.
  const rests = ([x, y]) => Boolean(spent.current) && Math.hypot(x - spent.current.p[0], y - spent.current.p[1]) < AWAY
  const hide = () => { glass.current.classList.remove('on'); name.current.textContent = ''; layer.current?.set({ hover: null }) }
  // Shows what is under the finger, enlarged, beside or above it.
  const show = (x, y, touch) => {
    const { found, aim, shot, nameOf } = now.current, v = view.current, at = v.back([x, y]), hole = aim === 'hole' ? nearestHole(found.lens, found.boardId, at, touch === true ? REACH.touch : REACH.mouse)?.id : null
    if (!aim || (aim === 'hole' && !hole)) { hide(); return null }
    const holes = glassHoles(hole ? found.lens.pitch(...found.lens.place(hole)) * v.fit.scale : 0, GLASS, touch === true); name.current.textContent = hole ? nameOf(hole) : ''
    if (holes) {
      magnify(glass.current.querySelector('canvas'), { big: shot.big, ratio: shot.big.width / shot.picture.width, found, middle: touch === 'keys' ? found.lens.hole(hole) : at, hole, holes })
      const [gx, gy] = glassAt(x, y, touch === true, v.css); glass.current.style.transform = `translate(${Math.round(gx - GLASS / 2)}px, ${Math.round(gy - GLASS / 2)}px)`
    }
    glass.current.classList.toggle('on', Boolean(holes)); layer.current.set({ hover: hole, named: !holes }); return { hole, at }
  }

  useEffect(() => {
    const el = box.current, down = new Map(); let doing = null, pinch = null, start = null, last = null, timer = 0
    const spot = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
    const two = () => { const [a, b] = [...down.values()]; return { far: Math.hypot(a[0] - b[0], a[1] - b[1]), mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] } }
    // The photo moves under the magnifier: what was chosen keeps its ring, and its name beside it.
    const cover = () => { glass.current.classList.remove('on'); if (now.current.aimed?.hole) layer.current.set({ hover: now.current.aimed.hole, named: true }); else hide() }
    const mark = (got, p) => { if (!got) { now.current.onMiss(); return } spent.current = { p, at: performance.now() }; if (got.hole) now.current.onHole(got.hole); else now.current.onPoint(got.at) }
    const press = e => {
      if (e.button || e.target.closest(OWN)) return
      const p = spot(e), was = spent.current; if (was && performance.now() - was.at < TWICE && Math.hypot(p[0] - was.p[0], p[1] - was.p[1]) < NEAR) return
      clearTimeout(timer); down.set(e.pointerId, p); el.setPointerCapture?.(e.pointerId)
      if (down.size > 1) { doing = 'pinch'; pinch = two(); cover(); return }
      start = p; last = null
      // What was aimed at is moving away: the photo gets where it was going, and the next press counts.
      if (view.current.arrive(p) > NEAR || !now.current.aim) { doing = 'pan'; return }
      if (e.pointerType === 'mouse') { doing = 'click'; show(...p); return }
      doing = 'wait'; timer = setTimeout(() => { doing = 'aim'; last = show(...(down.get(e.pointerId) || p), true) }, HOLD)
    }
    const move = e => {
      const p = spot(e), was = down.get(e.pointerId); if (was) down.set(e.pointerId, p); if (e.pointerType === 'mouse') mouse.current = p
      if (doing === 'pinch') { if (down.size < 2) return; const next = two(); view.current.zoom(next.far / pinch.far, next.mid, [next.mid[0] - pinch.mid[0], next.mid[1] - pinch.mid[1]]); pinch = next; return }
      const far = was ? Math.hypot(p[0] - start[0], p[1] - start[1]) : 0
      if (doing === 'wait' && far > SLIP) { clearTimeout(timer); doing = view.current.zoomed() ? 'pan' : 'aim'; if (doing === 'pan') cover() }
      if (doing === 'click' && far > 6) { doing = 'pan'; hide() }
      if (doing === 'pan') { if (was) view.current.zoom(1, p, [p[0] - was[0], p[1] - was[1]]); return }
      if (doing === 'aim') last = show(...p, true); else if (now.current.aim && e.pointerType === 'mouse' && !rests(p)) { spent.current = null; show(...p) }
    }
    const lift = e => {
      if (!down.delete(e.pointerId)) return; clearTimeout(timer); if (doing === 'pinch') { if (!down.size) doing = null; return }
      const p = spot(e), was = doing; doing = null
      if (was === 'click') { mark(show(...p), p); hide() } else if (was === 'wait' || was === 'aim') { const got = was === 'aim' ? last : show(...p, true); now.current.onAim(got); if (!got) hide() }
    }
    const drop = e => { clearTimeout(timer); down.delete(e.pointerId); if (!down.size) doing = null; cover() }, leave = e => { if (e.pointerType !== 'mouse') return; mouse.current = null; if (!down.size) cover() }
    const wheel = e => { if (e.target.closest(OWN)) return; e.preventDefault(); if (now.current.aimed) cover(); view.current.zoom(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.006), spot(e)) }
    const list = { pointerdown: press, pointermove: move, pointerup: lift, pointercancel: drop, pointerleave: leave }
    for (const [type, fn] of Object.entries(list)) el.addEventListener(type, fn); el.addEventListener('wheel', wheel, { passive: false })
    return () => { clearTimeout(timer); for (const [type, fn] of Object.entries(list)) el.removeEventListener(type, fn); el.removeEventListener('wheel', wheel) }
  }, [])

  // From hole to hole with the arrow keys, as they lie on the screen; + and - zoom.
  const keys = e => {
    const { found, aim, nameOf, onHole } = now.current, l = layer.current; if (aim !== 'hole') return
    if (e.key === 'Enter' && l.hover) { e.preventDefault(); onHole(l.hover); return }
    const v = view.current, [w, h] = v.css, by = { '+': 1.3, '=': 1.3, '-': 1 / 1.3 }[e.key], spot = id => { const p = v.spot(found.lens.hole(id)); return [p.x, p.y] }
    if (by) { v.zoom(by, l.hover ? spot(l.hover) : [w / 2, h / 2]); if (l.hover) show(...spot(l.hover), 'keys'); return }
    const way = ARROWS[e.key]; if (!way) return; e.preventDefault()
    const { lens, boardId } = found, to = l.hover ? stepFrom(lens, boardId, l.hover, way) : nearestHole(lens, boardId, v.back([v.css[0] / 2, v.css[1] / 2]), 40)?.id; if (!to) return
    const [x, y] = spot(to); if (x < 30 || y < 30 || w - 30 < x || h - 30 < y) v.zoom(1, [x, y], [w / 2 - x, h / 2 - y])
    show(...spot(to), 'keys'); setSpoken(nameOf(to))
  }

  return <div className={`photo ${aim ? 'aim' : ''}`} ref={box} tabIndex={aim === 'hole' ? 0 : -1} role="application" aria-label={label} onKeyDown={keys}>
    <canvas ref={canvas} aria-hidden="true" /><canvas ref={over} aria-hidden="true" />
    <div className="glass" ref={glass} aria-hidden="true"><canvas /><b ref={name} /></div>
    <output className="only-read">{spoken}</output>
    {children}
  </div>
}
