import React, { useEffect, useRef, useState } from 'react'
import { coveredBy, namesAbove } from './scene/layout.js'
import { Stage } from './scene/stage.js'
import { placeTag } from './words.js'
import { useT } from '../i18n/react.jsx'

// The canvas prints hole names and pin numbers, so its typeface has to be there first.
export const fontReady = () => Promise.race([document.fonts?.load('600 24px "Atkinson Hyperlegible Next Variable"') ?? Promise.resolve(), new Promise(done => setTimeout(done, 1500))]).catch(() => {})

export function StageView({ boardId = 'half', rails = null, parts, view, fix, xray, focus = null, sheet, onMove, onPick, onReady }) {
  const t = useT(), canvas = useRef(null), stage = useRef(null), tags = useRef(null), call = useRef({}), [ready, setReady] = useState(false), [failed, setFailed] = useState(false)
  call.current = { t, onMove, onPick, fix }

  useEffect(() => {
    let gone = false, made = null, watch = null
    fontReady().then(() => {
      if (gone) return
      try {
        made = stage.current = canvas.current.stage = new Stage(canvas.current, {
          calm: window.matchMedia('(prefers-reduced-motion: reduce)').matches, onMove: (...a) => call.current.onMove?.(...a), onPick: id => call.current.onPick?.(id),
          onFrame: s => pinTags(id => placeTag(call.current.t, id), s, tags.current, call.current.fix),
        })
      } catch { setFailed(true); return }
      const size = () => { const box = canvas.current.parentElement.getBoundingClientRect(); made.setInset(coveredBy(box, sheet?.current?.getBoundingClientRect())); made.resize(box.width, box.height) }
      watch = new ResizeObserver(size); watch.observe(canvas.current.parentElement); if (sheet?.current) watch.observe(sheet.current)
      size(); setReady(true); onReady?.(made)
    })
    return () => { gone = true; watch?.disconnect(); made?.dispose(); stage.current = null }
  }, [])

  useEffect(() => { if (!ready) return; const s = stage.current; s.setBoard(boardId, rails); s.setParts(parts); s.setState({ ...view, fix, nets: view.nets.map(n => ({ net: n.net, color: n.live ? undefined : '#ff5a4d' })) }) }, [ready, boardId, rails, parts, view, fix])
  useEffect(() => { if (ready) stage.current.setXray(xray, window.matchMedia('(prefers-reduced-motion: reduce)').matches) }, [ready, xray])
  useEffect(() => { if (ready && focus !== null) stage.current.lookAt(focus || null) }, [ready, focus])

  return <div className="stage">
    <canvas ref={canvas} role="img" aria-label={t('breadboard.stage.label')} />
    <div className="tags" ref={tags} aria-hidden="true"><span className="tag wrong" /><span className="tag right" /><span className="tag over" /></div>
    {failed && <p className="no-3d">{t('breadboard.stage.none')}</p>}
  </div>
}

const isRail = hole => /^[TB]/.test(hole || '')
// Hole names on the picture, kept beside their holes while the view turns.
export function pinTags(nameOf, stage, box, fix) {
  if (!box) return
  const [wrong, right, over] = box.children, a = fix?.from && stage.project(fix.from), b = fix?.to && stage.project(fix.to), leftToRight = a && b && b.x >= a.x
  const up = namesAbove(stage.parts || [], fix, id => stage.project(id))
  const put = (el, text, at, side) => { const on = Boolean(text && at?.seen); el.classList.toggle('on', on); if (!on) return; if (el.textContent !== text) el.textContent = text; el.style.transform = `translate(${Math.round(at.x)}px, ${Math.round(at.y)}px) translate(${side < 0 ? 'calc(-100% - 9px)' : side > 0 ? '9px' : '-50%'}, ${!side ? '18px' : up ? 'calc(-100% - 8px)' : '8px'})`; const w = el.offsetWidth, h = el.offsetHeight, x = at.x + (side < 0 ? -w - 9 : side > 0 ? 9 : -w / 2), y = at.y + (!side ? 18 : up ? -8 - h : 8); el.box = [x, y, x + w, y + h] }
  // A rail is called by the colour of its printed line, so its name is written in neither red nor green.
  wrong.classList.toggle('plain', isRail(fix?.from)); right.classList.toggle('plain', isRail(fix?.to))
  put(wrong, a && nameOf(fix.from), a, leftToRight ? -1 : 1); put(right, b && nameOf(fix.to), b, leftToRight ? 1 : -1)
  const h = stage.hovered; put(over, h && h !== fix?.from && h !== fix?.to ? nameOf(h) : '', h && stage.project(h), 0)
}
