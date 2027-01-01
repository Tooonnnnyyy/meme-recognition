import React, { useEffect, useMemo, useRef, useState } from 'react'
import { BOARDS } from './core/board.js'
import { ENDS, moved, verdictOf } from './core/checkup.js'
import { follower } from './photo/follow.js'
import { openPhoto, readInBackground } from './photo/open.js'
import { magnify } from './photo/pointer.js'
import { byHand, nearestHole, renumber } from './photo/read.js'
import { doubts, rename } from './photo/second.js'
import { storyFor } from './photo/story.js'
import { Credit } from './Credit.jsx'
import { PhotoStage } from './PhotoStage.jsx'
import { together, whyWrong } from './words.js'
import sampleUrl from './photo/front/sample.webp'
import { useT } from '../i18n/react.jsx'

const TEST = 'void setup() {\n  pinMode(13, OUTPUT);\n  digitalWrite(13, HIGH);\n}\nvoid loop() {}\n'
const CORNERS = ['a1', 'j1', 'jEnd', 'aEnd']
const canvasFrom = (data, { width, height }) => { const c = Object.assign(document.createElement('canvas'), { width, height }); c.getContext('2d').putImageData(new ImageData(data, width, height), 0, 0); return c }

// Check my own board: one photo, six taps, one answer.
export function Check({ head }) {
  const [shot, setShot] = useState(null), [trouble, setTrouble] = useState(null), turn = useRef(0)
  const open = source => { const mine = ++turn.current; setTrouble(null); openPhoto(source).then(s => { if (mine === turn.current) setShot({ ...s, id: mine, sample: source === sampleUrl }) }, () => { if (mine === turn.current) { setShot(null); setTrouble('file') } }) }
  const again = useRef(null), pick = () => again.current.click()
  // A photo can be dropped or pasted anywhere on the page.
  useEffect(() => {
    const image = list => [...(list || [])].find(f => f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name || ''))
    const drop = e => { e.preventDefault(); document.body.classList.remove('dropping'); const f = image(e.dataTransfer?.files); if (f) open(f) }, over = e => { e.preventDefault(); document.body.classList.toggle('dropping', e.type === 'dragover') }, paste = e => { const f = image(e.clipboardData?.files); if (f) open(f) }
    addEventListener('drop', drop); addEventListener('dragover', over); addEventListener('dragleave', over); addEventListener('paste', paste)
    return () => { removeEventListener('drop', drop); removeEventListener('dragover', over); removeEventListener('dragleave', over); removeEventListener('paste', paste); document.body.classList.remove('dropping') }
  }, [])
  return <div className="front check">
    {shot ? <Board key={shot.id} shot={shot} head={head} onNew={pick} /> : <Start head={head} trouble={trouble} onPick={pick} onSample={() => open(sampleUrl)} />}
    <input ref={again} className="only-read" type="file" accept="image/*" tabIndex={-1} aria-hidden="true" onChange={e => { const [f] = e.target.files; e.target.value = ''; if (f) open(f) }} />
  </div>
}

function Start({ head, trouble, onPick, onSample }) {
  const t = useT(), finger = window.matchMedia('(pointer: coarse)').matches
  return <>
    <div className="sample"><img src={sampleUrl} alt="" /><i /><i /><i /><i /><Credit of="start" /></div>
    <section className="note">
      <div className="say" aria-live="polite">
        <h1>{t(trouble ? 'breadboard.file.title' : 'breadboard.start.title')}</h1>
        <p>{t(trouble ? 'breadboard.file.hint' : 'breadboard.start.hint')}</p>
        <p><small>{together(t, t('breadboard.start.stay'), !finger && t('breadboard.start.drop'))}</small></p>
      </div>
      <div className="actions"><button className="main" onClick={onPick}>{t(finger ? 'breadboard.start.shoot' : 'breadboard.start.pick')}</button><button onClick={onSample}>{t('breadboard.start.sample')}</button></div>
      <footer>{head}</footer>
    </section>
  </>
}

function Board({ shot, head, onNew }) {
  const t = useT(), [found, setFound] = useState(undefined), [cut, setCut] = useState(null), [busy, setBusy] = useState(null)
  const [marks, setMarks] = useState({}), [at, setAt] = useState(0), [legsKnown, setLegsKnown] = useState(true), [tried, setTried] = useState(null), [told, setTold] = useState(false), [dark, setDark] = useState(false)
  const [job, setJob] = useState('mark'), [taps, setTaps] = useState([]), [board, setBoard] = useState('half'), [off, setOff] = useState(false), [fits, setFits] = useState(false)
  const [odds, setOdds] = useState(null), [agreed, setAgreed] = useState(NOTHING), [given, setGiven] = useState(null), done = useRef(false); done.current = ENDS.length <= at
  useEffect(() => readInBackground(shot.frames, news => { if ('found' in news) setFound(news.found); if (news.cut) { const { width, height } = shot.frames[0]; setCut({ data: news.cut, width, height, canvas: canvasFrom(news.cut, { width, height }) }); setBusy(news.busy) } if (news.odds && !done.current) setOdds(news.odds) }, given), [shot, given])

  // Everything is marked: does the reader see the legs in the same holes?
  const doubt = useMemo(() => (odds && ENDS.length <= at ? doubts(marks, odds, found.boardId, agreed)[0] : undefined), [odds, at, marks, found, agreed])
  const wide = job === 'corners' || job === 'off' || (Boolean(found) && !found.sure && !fits)
  const near = useMemo(() => {
    if (wide) return { x: 0, y: 0, w: shot.picture.width, h: shot.picture.height }
    if (!doubt) return null
    const { lens } = found, [[x, y], [p, q]] = [doubt.hole, doubt.other].map(h => lens.hole(h)), r = 3.6 * lens.pitch(...lens.place(doubt.hole)); return { x: (x + p) / 2 - r, y: (y + q) / 2 - r, w: 2 * r, h: 2 * r }
  }, [doubt, found, wide, shot])
  const end = ENDS[at], unsure = Boolean(found) && !found.sure && !fits, ready = Boolean(found) && ENDS.length <= at && job === 'mark' && !doubt, now = tried || marks
  const verdict = useMemo(() => (ready ? verdictOf(now, { boardId: found.boardId, legsKnown }) : null), [ready, now, found, legsKnown])
  // The current runs along the real parts where they can be made out in the photo. They are
  // looked for once, as they were marked; after a move only the last bit changes.
  const ways = useMemo(() => {
    const v = ready && cut ? verdictOf(marks, { boardId: found.boardId, legsKnown }) : null; if (!v?.d) return null
    const f = follower(cut.data, cut.width, cut.height, found.lens); return { lineOf: f.trace(v.d.parts).lineOf, lamp: f.lamp(v.d.parts.find(p => p.type === 'led').ends) }
  }, [ready, cut, found, marks, legsKnown])
  const story = useMemo(() => (!verdict || verdict.kind === 'blind' || verdict.kind === 'lost' ? null : storyFor(found.lens, found.boardId, verdict, ways || {})), [verdict, ways])
  const go = k => { setTold(false); setDark(false); setTried(null); setAt(k) }
  const put = (hole, held) => {
    if (job === 'ten') { setTaps([hole]); setJob('twenty'); return }
    if (job === 'twenty') { const right = renumber(found, taps[0], hole); if (!right) { setOff(true); setJob('ten'); return } resume(renameAll(right)); return }
    const which = doubt?.end || held || end, rest = Object.fromEntries(Object.entries(marks).filter(([e, h]) => h !== hole || e === which)); setMarks({ ...rest, [which]: hole })
    if (doubt) { setAgreed(new Set([...agreed, `${which}:${hole}`])); return }
    if (!held) { const next = ENDS.findIndex((e, k) => at < k && rest[e] === undefined); go(next < 0 ? ENDS.length : next) }
  }
  // New row numbers: the marks stay where they are and get new names.
  const renameAll = right => {
    const name = h => h && (nearestHole(right.lens, right.boardId, found.lens.hole(h))?.id ?? null)
    const all = Object.fromEntries(Object.entries(marks).map(([e, h]) => [e, name(h)])); setMarks(all); setAgreed(new Set([...agreed].map(s => { const [e, h] = s.split(':'); return `${e}:${name(h)}` }))); if (odds) setOdds(rename(odds, found, right)); setFound(right); return all
  }
  // A new grid: whatever was marked or read on the old one is void.
  const corner = p => {
    const all = [...taps, p]; if (all.length < 4) { setTaps(all); return }
    const hand = byHand(shot.frames[0], Object.fromEntries(CORNERS.map((c, k) => [c, all[k]])), board), { place, ...seen } = hand.seen
    setTaps([]); setMarks({}); setAgreed(NOTHING); setOdds(null); setCut(null); setBusy(null); setFound(hand); setGiven(seen); setJob('mark'); go(0)
  }
  // Back to where the person was: the next leg, or the answer when all are marked.
  const resume = all => { setJob('mark'); const k = ENDS.findIndex(e => all[e] === undefined); go(k < 0 ? ENDS.length : k) }
  const list = useMemo(() => (doubt ? [doubt.hole, doubt.other].map(hole => ({ hole, text: hole, tight: true })) : story || !found ? [] : Object.entries(marks).filter(([, h]) => h).map(([e, hole]) => ({ end: e, hole, text: t(`breadboard.tag.${legsKnown || !['long', 'short'].includes(e) ? e : 'leg'}`) }))), [marks, doubt, story, found, legsKnown, t]), dots = job === 'corners' ? taps : NONE
  const look = found && (job === 'off' || (job === 'mark' && unsure)), aim = job === 'corners' ? 'point' : found && !look && !story && (at < ENDS.length || job !== 'mark' || doubt) ? 'hole' : null

  const shared = { t, onNew }, hide = () => { setMarks({ ...marks, [end]: null }); go(at + 1) }
  const wrong = () => { setTold(false); setTried(null); setDark(false); setAt(k => Math.min(k, ENDS.length - 1)); setJob('off') }, start = what => { setTaps([]); setOff(false); setJob(what) }
  const panel = () => {
    if (job === 'corners') { return <Corners {...shared} k={taps.length} board={board} onBoard={setBoard} /> }
    if (found === undefined) { return <Title title={t('breadboard.reading')} /> }
    if (found === null) { return <None {...shared} onHand={() => start('corners')} /> }
    if (job === 'off') { return <Off {...shared} rows={Boolean(BOARDS[found.boardId].railGroups)} onStart={start} onBack={() => resume(marks)} /> }
    if (job !== 'mark') { return <Numbers t={t} job={job} off={off} onBack={() => resume(marks)} /> }
    if (unsure) { return <Fits t={t} onYes={() => setFits(true)} onNo={() => setJob('off')} /> }
    if (end) { return <Ask t={t} end={end} at={at} legsKnown={legsKnown} onHidden={hide} onBack={() => go(at - 1)} onUnsure={() => setLegsKnown(v => !v)} /> }
    if (doubt) { return <Doubt t={t} doubt={doubt} onPick={hole => put(hole)} /> }
    if (!told && story) { return <Title title={t('breadboard.watch')} /> }
    return <Answer {...shared} v={verdict} shot={shot} found={found} tried={Boolean(tried)} legsKnown={legsKnown} dark={dark} onDark={() => setDark(true)} onTry={() => { setTold(false); setTried(moved(now, verdict)) }} onMarks={e => go(Math.max(0, ENDS.indexOf(e ?? 'signal')))} />
  }
  return <>
    <PhotoStage shot={shot} found={found || null} cut={cut?.canvas} busy={busy} near={near} marks={list} dots={dots} every={Boolean(look)} ruler={Boolean(found) && !story} aim={aim} label={t('breadboard.stage.photo')} story={story} onHole={put} onPoint={corner} onSettled={() => setTold(true)}>{shot.sample && <Credit of="start" />}</PhotoStage>
    <section className="note">
      {panel()}
      <footer>{head}{found && job === 'mark' && !unsure && <Trail t={t} marks={now} at={doubt ? ENDS.indexOf(doubt.end) : ready ? -1 : at} legsKnown={legsKnown} onGo={go} onOff={wrong} />}</footer>
    </section>
  </>
}
const NONE = [], NOTHING = new Set()

const Title = ({ title, children }) => <div className="say" aria-live="polite"><h1>{title}</h1>{children}</div>

function None({ t, onNew, onHand }) { return <><Title title={t('breadboard.none.title')}><p>{t('breadboard.none.hint')}</p></Title><div className="actions"><button className="main" onClick={onNew}>{t('breadboard.again')}</button><button onClick={onHand}>{t('breadboard.none.hand')}</button></div></> }

function Corners({ t, k, board, onBoard, onNew }) {
  const last = BOARDS[board].columns
  return <><Title title={t('breadboard.corner.ask', { hole: ['a1', 'j1', `j${last}`, `a${last}`][k] })}><p>{t('breadboard.corner.hint')}</p></Title>
    <div className="actions sizes" role="group" aria-label={t('breadboard.corner.rows')}>{Object.entries(BOARDS).map(([id, b]) => <button key={id} aria-pressed={board === id} onClick={() => onBoard(id)}>{t('breadboard.corner.size', { rows: b.columns })}</button>)}<button onClick={onNew}>{t('breadboard.again')}</button></div></>
}

// The finder is not certain: the person looks before marking anything.
function Fits({ t, onYes, onNo }) { return <><Title title={t('breadboard.fit.title')}><p>{t('breadboard.fit.hint')}</p></Title><div className="actions"><button className="main" onClick={onYes}>{t('breadboard.fit.yes')}</button><button onClick={onNo}>{t('breadboard.fit.no')}</button></div></> }

function Off({ t, rows, onStart, onNew, onBack }) {
  return <><Title title={t('breadboard.off.title')}><p>{t('breadboard.off.hint')}</p></Title>
    <div className="actions sizes">{rows && <button onClick={() => onStart('ten')}>{t('breadboard.off.rows')}</button>}<button onClick={() => onStart('corners')}>{t('breadboard.off.holes')}</button><button onClick={onNew}>{t('breadboard.again')}</button><button onClick={onBack}>{t('breadboard.back')}</button></div></>
}

function Numbers({ t, job, off, onBack }) { return <><Title title={t(`breadboard.number.${job}`)}><p>{t(off ? 'breadboard.number.off' : 'breadboard.number.hint')}</p></Title><div className="actions"><button onClick={onBack}>{t('breadboard.cancel')}</button></div></> }

function Ask({ t, end, at, legsKnown, onHidden, onBack, onUnsure }) {
  const lamp = end === 'long' || end === 'short', key = lamp && !legsKnown ? `any-${end}` : end
  return <><Title title={t(`breadboard.end.${key}`)}><p>{t(`breadboard.end.${key}.hint`)}</p></Title>
    <div className="actions"><button onClick={onHidden}>{t('breadboard.hidden')}</button>{end === 'long' && <button aria-pressed={!legsKnown} onClick={onUnsure}>{t('breadboard.unsure')}</button>}{at > 0 && <button className="back" onClick={onBack}>{t('breadboard.back')}</button>}</div></>
}

// The reader and the person see one leg in different holes. Both are shown; the person decides.
function Doubt({ t, doubt: { hole, other }, onPick }) {
  const both = [hole, other].sort((a, b) => a.slice(1) - b.slice(1)), [a, b] = both
  return <><Title title={t('breadboard.doubt.title', { a, b })}><p>{t('breadboard.doubt.detail', { hole, other })}</p></Title><div className="actions">{both.map(h => <button key={h} onClick={() => onPick(h)}>{h}</button>)}</div></>
}

// Which legs are done, in the order the current meets them. Any of them can be done again.
function Trail({ t, marks, at, legsKnown, onGo, onOff }) {
  return <div className="trail"><ol>{ENDS.map((e, k) => <li key={e} className={k === at ? 'now' : marks[e] ? 'done' : marks[e] === null ? 'hidden' : ''}><button disabled={marks[e] === undefined && k !== at} aria-current={k === at ? 'step' : undefined} onClick={() => onGo(k)}><span>{t(`breadboard.tag.${legsKnown || !['long', 'short'].includes(e) ? e : 'leg'}`)}</span><b>{marks[e] || (marks[e] === null ? '?' : '')}</b></button></li>)}</ol>
    <button className="plain" onClick={onOff}>{t('breadboard.off.link')}</button></div>
}

// The hole itself, enlarged: whoever is told to move a leg can see why first.
function Proof({ shot, found, hole, tone, label }) {
  const canvas = useRef(null)
  useEffect(() => { magnify(canvas.current, { big: shot.big, ratio: shot.big.width / shot.picture.width, found, middle: found.lens.hole(hole), hole, px: 148, holes: 4.6, tone }) }, [shot, found, hole, tone])
  return <canvas className="proof" ref={canvas} role="img" aria-label={label} />
}

function Answer({ t, v, shot, found, tried, legsKnown, dark, onDark, onTry, onMarks, onNew }) {
  const what = e => t(`breadboard.what.${legsKnown || !['long', 'short'].includes(e) ? e : 'leg'}`), photo = <button onClick={onNew}>{t('breadboard.again')}</button>, [copied, setCopied] = useState(false)
  const copy = () => navigator.clipboard?.writeText(TEST).then(() => setCopied(true), () => {})
  if (v.kind === 'works' && dark) {
    return <><Title title={t('breadboard.dark.title')}><ol className="tries">{['push', 'code', 'lamp'].map(k => <li key={k}>{t(`breadboard.dark.${k}`)}</li>)}</ol></Title><div className="actions"><button className="main" onClick={copy}>{t(copied ? 'breadboard.dark.copied' : 'breadboard.dark.copy')}</button>{photo}</div></>
  }
  if (v.kind === 'works') {
    return <><Title title={t(tried ? 'breadboard.tried.title' : 'breadboard.fine.title')}><p>{together(t, t(tried ? 'breadboard.tried.detail' : 'breadboard.fine.detail'), v.longLeg && t('breadboard.fine.long', { hole: v.longLeg }))}</p></Title><div className="actions">{tried ? <button className="main" onClick={onNew}>{t('breadboard.again')}</button> : <><button className="main" onClick={onDark}>{t('breadboard.fine.dark')}</button>{photo}</>}</div></>
  }
  if (v.kind === 'move' || v.kind === 'turn') {
    const turn = v.kind === 'turn', hole = turn ? v.d.parts.find(p => p.type === 'led').ends[0] : v.from
    return <><Title title={turn ? t('breadboard.turned.title') : t('breadboard.shift.title', { what: what(v.end), from: v.from, to: v.to })}><p>{together(t, whyWrong(t, v.d.fix, v.d.parts), v.left > 0 && t('breadboard.shift.left', { count: v.left }))}</p></Title>
      <Proof shot={shot} found={found} hole={hole} tone="#ff5a4d" label={t('breadboard.proof', { hole })} />
      <div className="actions"><button className="main" onClick={onTry}>{t(turn ? 'breadboard.turned.try' : 'breadboard.shift.try')}</button><button onClick={() => onMarks(turn ? 'long' : v.end)}>{t('breadboard.proof.no', { hole })}</button></div></>
  }
  if (v.kind === 'look') { return <><Title title={t('breadboard.look.title', { what: what(v.end) })}><p>{t('breadboard.look.detail')}</p></Title><Proof shot={shot} found={found} hole={v.hole} tone="#ffc23d" label={t('breadboard.proof', { hole: v.hole })} /><div className="actions"><button className="main" onClick={() => onMarks(v.end)}>{t('breadboard.look.mark')}</button>{photo}</div></> }
  const key = v.kind === 'short' ? 'shorted' : v.kind
  return <><Title title={t(`breadboard.${key}.title`)}><p>{t(`breadboard.${key}.detail`)}</p></Title><div className="actions"><button className="main" onClick={onNew}>{t('breadboard.again')}</button><button onClick={() => onMarks()}>{t('breadboard.marks')}</button></div></>
}
