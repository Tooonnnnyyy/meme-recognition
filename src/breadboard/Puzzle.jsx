import React, { useEffect, useMemo, useRef, useState } from 'react'
import { applyFix, diagnose } from './core/diagnose.js'
import { FAULTS, builtWrong, newFault } from './core/faults.js'
import { lesson } from './core/lessons.js'
import { hintOf, played, question, show, storyOf, wayOf } from './core/show.js'
import { StageView } from './StageView.jsx'
import { partName, placeName, placeTag, stopsSay, whyWrong } from './words.js'
import { useT } from '../i18n/react.jsx'

const KEY = 'one-hole-off'
const load = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); return { next: Math.max(0, Math.floor(s.next) || 0), solved: Math.max(0, Math.floor(s.solved) || 0) } } catch { return { next: 0, solved: 0 } } }
const save = s => { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* storage blocked: play on without it */ } }
const faultAt = n => FAULTS[n] || newFault(n)
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

// The pins do what the lesson's code does: one state after the other.
function useProgram(checks, slow, stopped) {
  const [k, setK] = useState(0)
  useEffect(() => { setK(0) }, [checks])
  useEffect(() => {
    if (stopped || still()) return
    const wait = checks[k % checks.length].lit.length ? (slow ? 2800 : 1200) : 700, timer = setTimeout(() => setK((k + 1) % checks.length), wait)
    return () => clearTimeout(timer)
  }, [checks, k, slow, stopped])
  return checks[k % checks.length]
}

export function Puzzle({ head, onOwn }) {
  const t = useT(), sheet = useRef(null)
  const [saved, setSaved] = useState(load), [n, setN] = useState(saved.next), fault = useMemo(() => faultAt(n), [n]), plan = lesson(fault.lesson)
  const [parts, setParts] = useState(() => builtWrong(fault)), [xray, setXray] = useState(false), [told, setTold] = useState(false), [pressed, setPressed] = useState(false), [touched, setTouched] = useState(false)
  const d = useMemo(() => diagnose(plan, parts), [plan, parts]), first = useMemo(() => diagnose(plan, builtWrong(fault)), [plan, fault])
  const hasButton = parts.some(p => p.type === 'button'), frozen = (xray && !d.works) || (hasButton && touched)
  const turns = useMemo(() => played(plan), [plan]), check = useProgram(turns, xray, frozen)
  const state = xray && !d.works ? d.broken[0]?.state || d.story.state : hasButton && touched ? { high: [], pressed: pressed ? ['button'] : [] } : { high: check.high || [], pressed: check.pressed || [] }
  const view = useMemo(() => show({ parts, d, state }), [parts, d, state])

  const begin = (k, lit = false) => { setN(k); setParts(builtWrong(faultAt(k))); setXray(lit); setTold(false); setTouched(false); setFocus('') }
  const [focus, setFocus] = useState(null)
  useEffect(() => { if (!d.works || saved.next > n) return; const s = { next: n + 1, solved: saved.solved + 1 }; setSaved(s); save(s); setFocus('') }, [d.works])
  useEffect(() => { const key = e => { if (e.key.toLowerCase() === 'x' && !e.metaKey && !e.ctrlKey && !e.altKey && !/input|select|textarea/i.test(e.target.tagName)) setXray(v => !v) }; addEventListener('keydown', key); return () => removeEventListener('keydown', key) }, [])

  // On a phone the sheet scrolls: every new answer starts at its top.
  useEffect(() => { sheet.current.scrollTop = 0 }, [xray, told, d.works, n])

  const move = (id, end, to) => setParts(list => list.map(p => (p.id === id ? { ...p, ends: p.ends.map((e, k) => (k === end ? to : e)) } : p)))
  const press = id => { if (parts.find(p => p.id === id)?.type !== 'button') return; setTouched(true); setPressed(v => !v) }
  const tell = () => { setTold(true); if (d.fix) setFocus(d.fix.to || parts.find(p => p.id === d.fix.part)?.ends[0]) }
  const asked = question(plan, builtWrong(fault)), arrow = told && !d.works && d.fix?.kind === 'move' ? d.fix : null

  return <>
    <StageView sheet={sheet} parts={parts} view={view} fix={arrow} xray={xray} focus={focus} onMove={move} onPick={press} />
    {head}
    <section className="sheet" ref={sheet} aria-live="polite">
      <p className="sheet-head"><span>{t(`breadboard.lesson.${plan.id}`)}</span>{saved.solved > 0 && <span>{t('breadboard.count.solved', { count: saved.solved })}</span>}</p>
      <Say t={t} plan={plan} d={d} parts={parts} first={first} wrong={builtWrong(fault)} asked={asked} short={view.short} burn={view.burn} xray={xray} told={told} hasButton={hasButton} />
      <div className="actions">
        <Next t={t} d={d} xray={xray} told={told} onXray={() => setXray(true)} onTell={tell} onFix={() => setParts(applyFix(parts, d.fix))} onNext={() => begin(n + 1, xray)} />
        {xray && <button onClick={() => setXray(false)}>{t('breadboard.xray.off')}</button>}
        <button onClick={onOwn}>{t('breadboard.own')}</button>
      </div>
      {!d.works && !told && <p className="aside">{t('breadboard.ask.try')}</p>}
    </section>
  </>
}

function Say({ t, plan, d, parts, first, wrong, asked, short, burn, xray, told, hasButton }) {
  if (short || burn) { const key = short ? 'short' : 'burn'; return <><h1>{t(`breadboard.${key}.title`)}</h1><p>{t(`breadboard.${key}.detail`)}</p></> }
  if (d.works) { return <Solved t={t} d={d} parts={parts} first={first} wrong={wrong} hasButton={hasButton} xray={xray} /> }
  if (!xray) { return <><h1>{t(`breadboard.${asked.key}`, { color: asked.color && t(`breadboard.color.${asked.color}`) })}</h1><p>{t('breadboard.ask.hint')}</p></> }
  if (told && d.fix) { return <Answer t={t} d={d} parts={parts} /> }
  return <Stops t={t} plan={plan} d={d} parts={parts} />
}

// The one thing to do next.
function Next({ t, d, xray, told, onXray, onTell, onFix, onNext }) {
  const light = <button className={d.works ? '' : 'main'} onClick={onXray}>{t('breadboard.xray.on')}</button>
  if (d.works) { return <><button className="main" onClick={onNext}>{t('breadboard.next')}</button>{!xray && light}</> }
  if (!xray) { return light }
  if (!told) { return <button className="main" onClick={onTell}>{t('breadboard.move.show')}</button> }
  return d.fix ? <button className="main" onClick={onFix}>{t('breadboard.move.do')}</button> : null
}

function Way({ t, d, parts, fix }) {
  return <ol className="way">{wayOf(d, parts, fix).map(({ part, from, to, ok }, k) => <li key={k} className={ok ? 'ok' : 'bad'}><i className={`dot ${part.color || part.type}`} /><span>{partName(t, part)}</span><b>{placeTag(t, from)}</b><b>{placeTag(t, to)}</b></li>)}</ol>
}

function Stops({ t, plan, d, parts }) {
  const s = storyOf(d), hint = hintOf(plan, parts, d)
  return <><h1>{stopsSay(t, s)}</h1>{hint && <p>{t(`breadboard.${hint}`)}</p>}<Way t={t} d={d} parts={parts} /></>
}

// A rail is called by its colour, so its name is not written in red for wrong or green for right.
const onRail = id => (/^[TB][+-]/.test(id) ? 'rail' : '')

function Answer({ t, d, parts }) {
  const { fix } = d, part = parts.find(p => p.id === fix.part)
  return <><h1>{t(fix.kind === 'turn' ? 'breadboard.turn.title' : 'breadboard.move.title', { part: partName(t, part) })}</h1>
    {fix.kind === 'move' ? <p className="move"><del className={onRail(fix.from)}>{placeTag(t, fix.from)}</del><svg viewBox="0 0 48 24" aria-hidden="true"><path d="M2 12h40M33 3l10 9-10 9" /></svg><ins className={onRail(fix.to)}>{placeTag(t, fix.to)}</ins></p> : <p className="turned">{t('breadboard.turn.detail', { hole: part.ends[1] })}</p>}
    <p>{whyWrong(t, fix, parts)}</p><Way t={t} d={d} parts={parts} fix={fix} /></>
}

function Solved({ t, d, parts, first, wrong, hasButton, xray }) {
  const start = d.story.path[0]?.from
  return <><h1>{t(hasButton ? 'breadboard.works.button' : 'breadboard.works.title')}</h1>
    {first.fix && <p>{whyWrong(t, first.fix, wrong)}</p>}
    {xray && <><Way t={t} d={d} parts={parts} /><p className="aside">{t('breadboard.works.round', { start: placeName(t, start) })}</p></>}</>
}
