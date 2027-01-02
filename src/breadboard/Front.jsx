import React, { useEffect, useMemo, useRef, useState } from 'react'
import { FRONT, frontAnswer, frontStory, frontWays, rowOnly } from './photo/front.js'
import { makeLens } from './photo/lens.js'
import { solidOf } from './photo/solid.js'
import { PhotoView } from './photo/view.js'
import data from './photo/front/front.json'
import photoUrl from './photo/front/photo.webp'
import photoMovedUrl from './photo/front/photo-moved.webp'
import partsUrl from './photo/front/parts.webp'
import partsMovedUrl from './photo/front/parts-moved.webp'
import { Credit } from './Credit.jsx'
import { Turnable } from './Turnable.jsx'
import { imageFrom } from './photo/image.js'
import { useT } from '../i18n/react.jsx'

const lens = makeLens(data), stories = { good: frontStory(lens, data, false), bad: frontStory(lens, data, true) }
const found = { seen: data, lens, boardId: data.boardId, columns: data.columns }, both = make => ({ good: make(false), bad: make(true) }), solids = both(moved => solidOf({ d: frontAnswer(data, moved) }, data.boardId)), ways = both(moved => frontWays(data, moved))
const FLAT = 200                     // pixels
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

// The second photo is the first one with a small piece replaced, so only one is loaded.
async function pictures() {
  const [photo, moved, parts, partsMoved] = await Promise.all([photoUrl, photoMovedUrl, partsUrl, partsMovedUrl].map(imageFrom)), [w, h] = data.size, [x, y, r, b] = data.box
  const sheet = (base, patch) => { const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h }), c = canvas.getContext('2d'); c.drawImage(base, 0, 0); if (patch) { c.clearRect(x, y, r - x, b - y); c.drawImage(patch, x, y) } return canvas }
  return { good: { picture: sheet(photo), cut: sheet(parts) }, bad: { picture: sheet(photo, moved), cut: sheet(parts, partsMoved) } }
}

function Print({ letter, side, kind, images, started, told, chosen, frameOf, onChoose, onSettled }) {
  const t = useT(), canvas = useRef(null), view = useRef(null), call = useRef(null), [, setSize] = useState(0), was = useRef(kind)
  call.current = onSettled
  useEffect(() => {
    const made = view.current = new PhotoView(canvas.current, { lens, boardId: data.boardId, size: data.size, keep: FRONT.keep, calm: calm(), onSettled: () => call.current() })
    // On a very flat piece of a small phone the legs are worth more than a picture that fills it.
    const size = new ResizeObserver(() => { const box = canvas.current.parentElement.getBoundingClientRect(); made.whole = box.height < FLAT; made.resize(box.width, box.height); setSize(n => n + 1) })
    const wake = () => made.kick(); size.observe(canvas.current.parentElement); document.addEventListener('visibilitychange', wake)
    return () => { size.disconnect(); document.removeEventListener('visibilitychange', wake); made.dispose() }
  }, [])
  useEffect(() => {
    if (!images) return
    const again = was.current !== kind; was.current = kind
    view.current.setPicture(images[kind].picture, images[kind].cut)
    // After the leg was moved the current only has to go on from there.
    view.current.setStory(stories[kind], { from: again ? stories.good.way.find(s => s.part === 'resistor').to - 260 : 0 })
    const later = setTimeout(() => view.current?.film(), 60); return () => clearTimeout(later)
  }, [images, kind])
  useEffect(() => { if (images && started) view.current.play(started) }, [images, started])
  // A label sits beside its wire, where the wire is `share` of the way down the picture.
  const pin = (el, line, share) => {
    const v = view.current; if (!el || !v?.css) return
    const spots = line.map(p => v.spot(p)).sort((a, b) => a.y - b.y), y = Math.max(26, v.css[1] * share), k = Math.max(1, spots.findIndex(p => p.y >= y)), a = spots[k - 1], b = spots[k], f = Math.min(1, Math.max(0, (y - a.y) / (b.y - a.y || 1))), x = a.x + (b.x - a.x) * f
    // In a narrow window a wire may be out of the picture, and then its label goes too.
    el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`; el.style.visibility = x > 0 && x < v.css[0] ? '' : 'hidden'
  }
  const { lines } = data
  return <div className={`print ${side} ${chosen ? 'chosen' : ''}`}>
    <canvas ref={canvas} aria-hidden="true" />
    <button type="button" className="pick" disabled={!images || Boolean(started)} onClick={onChoose} aria-label={t('breadboard.front.pick', { letter })} />
    <b className="letter">{letter}</b>
    <span className="wire-end in" ref={el => pin(el, lines.in, 0.22)}><i>{t('breadboard.front.from')}</i></span>
    <span className="wire-end out" ref={el => pin(el, lines.out, 0.09)}><i>{t('breadboard.front.back')}</i></span>
    <Turnable t={t} photo={view} frameOf={frameOf} found={found} solid={told ? solids[kind] : null} ways={ways[kind]} nameOf={rowOnly} ready={told} onTold={onSettled} />
  </div>
}

export function Front({ head, onOwn, onMore }) {
  const t = useT(), [images, setImages] = useState(null), [failed, setFailed] = useState(false)
  const order = useMemo(() => (Math.random() < 0.5 ? ['good', 'bad'] : ['bad', 'good']), []), letters = ['A', 'B'], good = letters[order.indexOf('good')], bad = letters[order.indexOf('bad')]
  const [pick, setPick] = useState(null), [started, setStarted] = useState(0), [settled, setSettled] = useState(0), [moved, setMoved] = useState(false), told = settled >= 2, done = moved && settled >= 3
  useEffect(() => { let gone = false; pictures().then(p => { if (!gone) setImages(p) }, () => setFailed(true)); return () => { gone = true } }, [])
  // Only for the colours of the parts in 3D, so it is read when somebody asks for that.
  const pixels = useRef(null), frameOf = () => { const p = images.good.picture; return (pixels.current ||= p.getContext('2d').getImageData(0, 0, p.width, p.height)) }
  const choose = letter => { setPick(letter); setStarted(performance.now()) }
  const title = done ? t('breadboard.front.fixed', { letter: bad }) : !told ? t('breadboard.front.question') : pick === good ? t('breadboard.front.right', { letter: good }) : t('breadboard.front.wrong', { letter: good })
  return <div className="front">
    <div className="pair">{order.map((kind, k) => <Print key={k} side={k ? 'second' : 'first'} letter={letters[k]} kind={moved ? 'good' : kind} images={images} started={started} told={told} frameOf={frameOf} chosen={pick === letters[k]} onChoose={() => choose(letters[k])} onSettled={() => setSettled(n => n + 1)} />)}</div>
    <section className="note">
      <div className="say" aria-live="polite">
        <h1>{title}</h1>
        {failed && <p>{t('breadboard.front.failed')}</p>}
        {!failed && !told && <p>{t('breadboard.front.hint')} <small>{t('breadboard.front.meter')}</small></p>}
        {told && <p>{t(done ? 'breadboard.front.rule' : 'breadboard.front.why', { letter: bad })}</p>}
      </div>
      <div className="actions">
        {told && !moved && <button className="main" onClick={() => setMoved(true)}>{t('breadboard.front.move')}</button>}
        <button className={moved ? 'main' : ''} onClick={onOwn}>{t('breadboard.own')}</button>
        {moved && <button onClick={onMore}>{t('breadboard.front.more')}</button>}
      </div>
      <footer>{head}<Credit of="front" /></footer>
    </section>
  </div>
}
