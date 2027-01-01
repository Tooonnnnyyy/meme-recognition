import React, { useEffect, useRef, useState } from 'react'
import { Layer, glassHoles, magnify, stepFrom } from './photo/pointer.js'
import { nearestHole } from './photo/read.js'
import { PhotoView } from './photo/view.js'

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }, GLASS = 200

// The middle of the magnifier: above a finger, to the right of a mouse, always inside the photo.
function glassAt(x, y, finger, [w, h]) {
  const half = GLASS / 2, low = half + 8, inside = (p, size) => Math.max(low, Math.min(size - low, p))
  if (!finger) { const right = x + half + 46; return [inside(w - low < right ? x - half - 46 : right, w), inside(y - half - 20, h)] }
  // No room above the finger: beside it.
  return y < GLASS + 60 ? [inside(w / 2 < x ? x - half - 60 : x + half + 60, w), inside(y - half - 54, h)] : [inside(x, w), inside(y - half - 54, h)]
}

// A photo with a magnifier. aim: 'hole' (touches snap to holes), 'point' or null.
// marks: [{ end, hole, text, quiet }]; a touch on a marked hole picks that mark up again.
// every: a dot in every hole, to see whether they fit.
// busy: the box to show while nothing else is asked for; near: a box to look at more closely.
export function PhotoStage({ shot, found, cut, busy, near = null, children, marks = [], dots = [], every = false, ruler = false, aim, label, story, onHole, onPoint, onSettled }) {
  const box = useRef(null), canvas = useRef(null), over = useRef(null), glass = useRef(null), name = useRef(null), view = useRef(null), layer = useRef(null), now = useRef({}), came = useRef(false), [spoken, setSpoken] = useState('')
  now.current = { shot, found, marks, aim, onHole, onPoint, onSettled }

  useEffect(() => {
    const { width, height } = shot.picture, v = view.current = new PhotoView(canvas.current, { lens: null, size: [width, height], keep: { x: 0, y: 0, w: width, h: height }, whole: true, calm: calm(), onSettled: s => now.current.onSettled?.(s), onFit: () => l.draw() }), l = layer.current = new Layer(over.current, v)
    v.setPicture(shot.picture, null, shot.big)
    const size = new ResizeObserver(() => { const r = box.current.getBoundingClientRect(); v.resize(r.width, r.height); l.resize() }), wake = () => v.kick()
    size.observe(box.current); document.addEventListener('visibilitychange', wake); document.fonts?.ready.then(() => l.draw())
    return () => { size.disconnect(); document.removeEventListener('visibilitychange', wake); v.dispose(); l.dispose() }
  }, [shot])
  useEffect(() => { if (!found) return; const fresh = !layer.current.found; view.current.setLens(found.lens, found.boardId); layer.current.set({ found, wave: fresh && !calm() ? performance.now() : 0 }) }, [found])
  useEffect(() => { if (cut) view.current.setPicture(shot.picture, cut, shot.big) }, [cut])
  useEffect(() => {
    if (near) { came.current = true; view.current.approach(near); return undefined } if (!busy) return undefined
    const wait = setTimeout(() => { came.current = true; view.current.approach(busy) }, calm() || came.current ? 0 : 1150); return () => clearTimeout(wait)
  }, [busy, near])
  useEffect(() => { layer.current.set({ marks, dots, every, ruler }) }, [marks, dots, every, ruler])
  useEffect(() => { const v = view.current; if (!story) { v.rest(); v.setStory(null); return } const on = v.began !== null; v.setStory(story); if (!on) { if (busy) v.approach(busy); v.play() } }, [story])
  useEffect(() => hide(), [aim])

  const hide = () => { glass.current.classList.remove('on'); name.current.textContent = ''; layer.current?.set({ hover: null }) }
  // Shows what is under the finger, enlarged, beside or above it.
  const show = (x, y, touch) => {
    const { found, aim, shot, marks } = now.current, v = view.current, at = v.back([x, y]), hole = aim === 'hole' ? nearestHole(found.lens, found.boardId, at)?.id : null
    if (aim === 'hole' && !hole) { hide(); return null }
    const holes = glassHoles(hole ? found.lens.pitch(...found.lens.place(hole)) * v.fit.scale : 0, GLASS, touch === true); name.current.textContent = hole || ''
    if (holes) {
      magnify(glass.current.querySelector('canvas'), { big: shot.big, ratio: shot.big.width / shot.picture.width, found, middle: touch === 'keys' ? found.lens.hole(hole) : at, hole, holes })
      const [gx, gy] = glassAt(x, y, touch === true, v.css); glass.current.style.transform = `translate(${Math.round(gx - GLASS / 2)}px, ${Math.round(gy - GLASS / 2)}px)`
    }
    glass.current.classList.toggle('on', Boolean(holes)); layer.current.set({ hover: hole, named: !holes }); return { hole, at, held: marks.find(m => m.hole === hole)?.end }
  }

  useEffect(() => {
    const el = box.current, down = new Map(); let pinch = null, held = null, start = null, slid = false
    const spot = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
    const put = (x, y, touch) => { const { aim, onHole, onPoint } = now.current, got = show(x, y, touch); if (!got) return; if (aim === 'hole') onHole(got.hole, held); else onPoint(got.at) }
    const press = e => {
      if (e.button || e.target.closest('a')) return; const p = spot(e); down.set(e.pointerId, p); el.setPointerCapture?.(e.pointerId); start = p; slid = false
      if (down.size === 2) { hide(); held = null; const [a, b] = [...down.values()]; pinch = { far: Math.hypot(a[0] - b[0], a[1] - b[1]), mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; return }
      if (now.current.aim) held = show(...p, e.pointerType !== 'mouse')?.held ?? null
    }
    const move = e => {
      const p = spot(e), was = down.get(e.pointerId); if (was) down.set(e.pointerId, p)
      if (pinch && down.size === 2) { const [a, b] = [...down.values()], far = Math.hypot(a[0] - b[0], a[1] - b[1]), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; view.current.zoom(far / pinch.far, mid, [mid[0] - pinch.mid[0], mid[1] - pinch.mid[1]]); pinch = { far, mid }; return }
      if (pinch) return
      // A mouse drag that does not hold a mark moves the photo.
      if (was && e.pointerType === 'mouse' && !held) { if (slid || Math.hypot(p[0] - start[0], p[1] - start[1]) > 6) { slid = true; hide(); view.current.zoom(1, p, [p[0] - was[0], p[1] - was[1]]) } return }
      if (now.current.aim && (was || e.pointerType === 'mouse')) show(...p, e.pointerType !== 'mouse')
    }
    const lift = e => {
      const p = down.get(e.pointerId); down.delete(e.pointerId); if (pinch) { if (!down.size) pinch = null; return }
      if (p && !slid && now.current.aim) put(...spot(e), e.pointerType !== 'mouse'); held = null; if (e.pointerType !== 'mouse') hide()
    }
    const drop = e => { down.delete(e.pointerId); if (!down.size) pinch = null; held = null; hide() }, leave = e => { if (e.pointerType === 'mouse' && !down.size) hide() }
    const wheel = e => { e.preventDefault(); view.current.zoom(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.006), spot(e)) }
    const list = { pointerdown: press, pointermove: move, pointerup: lift, pointercancel: drop, pointerleave: leave }
    for (const [type, fn] of Object.entries(list)) el.addEventListener(type, fn); el.addEventListener('wheel', wheel, { passive: false })
    return () => { for (const [type, fn] of Object.entries(list)) el.removeEventListener(type, fn); el.removeEventListener('wheel', wheel) }
  }, [])

  // From hole to hole with the arrow keys, as they lie on the screen; + and - zoom.
  const keys = e => {
    const { found, aim, onHole } = now.current, l = layer.current; if (aim !== 'hole') return
    if (e.key === 'Enter' && l.hover) { e.preventDefault(); onHole(l.hover, null); return }
    const v = view.current, [w, h] = v.css, by = { '+': 1.3, '=': 1.3, '-': 1 / 1.3 }[e.key], spot = id => { const p = v.spot(found.lens.hole(id)); return [p.x, p.y] }
    if (by) { v.zoom(by, l.hover ? spot(l.hover) : [w / 2, h / 2]); if (l.hover) show(...spot(l.hover), 'keys'); return }
    const way = ARROWS[e.key]; if (!way) return; e.preventDefault()
    const { lens, boardId } = found, to = l.hover ? stepFrom(lens, boardId, l.hover, way) : nearestHole(lens, boardId, v.back([v.css[0] / 2, v.css[1] / 2]), 40)?.id; if (!to) return
    const [x, y] = spot(to); if (x < 30 || y < 30 || w - 30 < x || h - 30 < y) v.zoom(1, [x, y], [w / 2 - x, h / 2 - y])
    show(...spot(to), 'keys'); setSpoken(to)
  }

  return <div className={`photo ${aim ? 'aim' : ''}`} ref={box} tabIndex={aim === 'hole' ? 0 : -1} role="application" aria-label={label} onKeyDown={keys}>
    <canvas ref={canvas} aria-hidden="true" /><canvas ref={over} aria-hidden="true" />
    <div className="glass" ref={glass} aria-hidden="true"><canvas /><b ref={name} /></div>
    <output className="only-read">{spoken}</output>
    {children}
  </div>
}
