import React, { useEffect, useRef, useState } from 'react'
import { provenBy } from './core/board.js'
import { fontReady, pinTags } from './StageView.jsx'
import { printed } from './photo/names.js'
import { tintAlong, tintOfLamp } from './photo/tint.js'
import { Lifted } from './scene/lift.js'

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches, SOFT = 220, SEEN = 1300       // ms; the first as in the styles

// The parts in the colours they have in the photo.
function tintsOf(frame, { lineOf, lamp } = {}, parts, pitch) {
  const out = {}, wires = new Map(parts.filter(p => p.type === 'wire').map(p => { const hole = p.ends.find(e => !e.startsWith('pin:')); return [p, lineOf?.(p, hole, p.ends.find(e => e !== hole))] }))
  for (const p of parts) {
    if (p.type === 'led') { out[p.id] = lamp && tintOfLamp(frame, lamp); continue }
    const hole = p.ends.find(e => !e.startsWith('pin:')), line = lineOf?.(p, hole, p.ends.find(e => e !== hole)); if (!line) continue
    // Where two wires lie on each other, only one of them is seen.
    const third = Math.floor(line.length / 3), shared = q => [...wires].some(([o, l]) => o !== p && l?.some(r => Math.hypot(r[0] - q[0], r[1] - q[1]) < pitch * 0.6))
    out[p.id] = p.type === 'wire' ? [6, 3, 0].map(n => tintAlong(frame, line, pitch * n, shared)).find(Boolean) || tintAlong(frame, line, pitch * 3) : tintAlong(frame, line.slice(third, line.length - third))
  }
  return out
}

// The answer as a thing: the photo stands up, and can be turned. `photo` shows it flat;
// up: false sends it back there. holes: what the answer is about. ends, legs: [place, name],
// of the two wires that leave the picture and of a lamp that has to be turned round.
export default function Lift({ photo, frameOf, found, parts, view, fix, holes, ways, ends, legs, nameOf, up, label, onTold, onGone, onFailed }) {
  const canvas = useRef(null), tags = useRef(null), stage = useRef(null), call = useRef({}), [ready, setReady] = useState(false), [gone, setGone] = useState(false), first = useRef(parts)
  call.current = { nameOf, fix, ends, legs, onTold, onGone, onFailed }

  useEffect(() => {
    let over = false, made = null, watch = null
    fontReady().then(() => {
      if (over) return
      const called = id => { const p = printed(found, id); return p?.row ? p : null }, box = canvas.current.parentElement
      const size = () => { const r = box.getBoundingClientRect(); if (r.width) made.resize(r.width, r.height) }
      const onFrame = s => { const { nameOf, fix, ends, legs } = call.current; pinTags(nameOf, s, tags.current, s.flight ? null : fix); pinMore(s, tags.current, ends, legs) }
      try { made = stage.current = canvas.current.stage = new Lifted(canvas.current, { found, called, rails: provenBy(found.seen.rails, parts.flatMap(p => p.ends)), picture: photo.current.negative(), calm: calm(), onFrame }) } catch { call.current.onFailed(); return }
      watch = new ResizeObserver(size); watch.observe(box); size(); made.lie(photo.current.glide?.to ?? photo.current.fit); setReady(true)
    })
    return () => { over = true; watch?.disconnect(); made?.dispose(); stage.current = null }
  }, [])

  useEffect(() => {
    if (!ready) return undefined
    const s = stage.current; s.wayOf = (...a) => ways?.lineOf?.(...a) ?? null; s.tints = tintsOf(frameOf(), ways, parts, found.lens.pitch(...found.lens.place('e5'))); s.head = ways?.lamp ?? null
    s.setParts(parts); s.setState({ ...view, fix })
    // What was moved is seen at once here, so nobody has to wait for the photo below to get that far.
    if (first.current === parts) return undefined
    first.current = parts; const seen = setTimeout(() => call.current.onTold(), calm() ? 0 : SEEN); return () => clearTimeout(seen)
  }, [ready, parts, view, fix, ways])
  // First it lies over the photo and looks the same, then it moves.
  useEffect(() => {
    if (!ready) return undefined
    const { glide, fit } = photo.current, fly = () => stage.current?.fly(up, { fit: glide?.to ?? fit, holes }, () => { if (!up) setGone(true) }), late = up && !calm() ? setTimeout(fly, SOFT) : fly(); return () => clearTimeout(late)
  }, [ready, up])
  useEffect(() => { if (!gone) return undefined; const end = setTimeout(() => call.current.onGone(), calm() ? 0 : SOFT); return () => clearTimeout(end) }, [gone])

  return <div className={`lifted ${ready && !gone ? 'on' : ''}`}>
    <canvas ref={canvas} role="img" aria-label={label} />
    <div className="tags" ref={tags} aria-hidden="true"><span className="tag wrong" /><span className="tag right" /><span className="tag over" />{[0, 1, 2, 3].map(k => <span key={k} className="tag end" />)}</div>
  </div>
}

// Where the two wires go, and which leg of the lamp is which.
function pinMore(stage, box, ends, legs) {
  if (!box) return
  const still = stage.up && !stage.flight, put = (el, text, at, way) => { if (el.textContent !== text) el.textContent = text; el.classList.toggle('on', Boolean(at)); if (at) el.style.transform = `translate(${Math.round(at.x)}px, ${Math.round(at.y)}px) translate(${way})` }
  const at = (legs || []).map(([hole]) => stage.project(hole, 1.2)), first = at[0]?.x <= at[1]?.x ? 0 : 1, sizeOf = el => [el.offsetWidth, el.offsetHeight]
  ;[0, 1].forEach(k => put(box.children[5 + k], legs?.[k]?.[1] ?? '', still && at[k]?.seen ? at[k] : null, k === first ? 'calc(-100% - 12px), -50%' : '12px, -50%'))
  if (!still) { ends.forEach(([, text], k) => put(box.children[3 + k], text, null)); return }
  // The two ends have their names last, where there is room: not over the names of holes and
  // legs, not over each other, and not under the button in the corner.
  const taken = [...box.children].slice(0, 3).filter(el => el.classList.contains('on')).map(el => el.box); taken.push([stage.width - 110, stage.height - 70, stage.width, stage.height])
  ;[0, 1].forEach(k => { const el = box.children[5 + k], [w, h] = sizeOf(el); if (el.classList.contains('on')) { const x = at[k].x + (k === first ? -w - 12 : 12); taken.push([x, at[k].y - h / 2, x + w, at[k].y + h / 2]) } })
  ends.forEach(([pin, text], k) => {
    const el = box.children[3 + k]; if (el.textContent !== text) el.textContent = text; const [w, h] = sizeOf(el), frame = (x, y) => [x - w / 2, y - 1.4 * h, x + w / 2, y - 0.4 * h], clear = (x, y) => { const [a, b, c, d] = frame(x, y); return taken.every(t => c + 4 < t[0] || a - 4 > t[2] || d + 4 < t[1] || b - 4 > t[3]) }
    const spot = stage.endInView(pin, [w / 2 + 8, 52], clear); put(el, text, spot, '-50%, -140%'); if (spot) taken.push(frame(spot.x, spot.y))
  })
}
