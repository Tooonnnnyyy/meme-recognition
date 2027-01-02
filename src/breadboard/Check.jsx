import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { cutOf, guessedAt } from './core/board.js'
import { ENDS, alarmOf, asMarked, moved, railInDoubt, turned, verdictOf } from './core/checkup.js'
import { backFrom, firstPin, pinAt, pinsOf } from './core/modules.js'
import { follower } from './photo/follow.js'
import { around, aroundAdvice, aroundBoard, aroundLegs, aroundModule, wider } from './photo/frame.js'
import { solidInside } from './photo/inside.js'
import { openPhoto, readInBackground } from './photo/open.js'
import { legsOf, withLegs } from './photo/parts.js'
import { byHand, nearestHole, provenIn } from './photo/read.js'
import { byTwoTaps, holeToAsk, otherToAsk, rowsToTap } from './photo/rows.js'
import { clearIn, leadTo, moduleOn, pinUnder, seatBetween, seatOf, showsSocket, turnedSeat } from './photo/seat.js'
import { doubts, rename } from './photo/second.js'
import { solidOf } from './photo/solid.js'
import { storyFor } from './photo/story.js'
import { tintOfLamp } from './photo/tint.js'
import { Credit } from './Credit.jsx'
import { Answer, Ask, Corners, Doubt, Fits, Gap, Inside, Name, None, Numbers, Off, Pins, Rows, Title, Trail, Trouble } from './panels.jsx'
import { PhotoStage } from './PhotoStage.jsx'
import { Turnable } from './Turnable.jsx'
import { holeName, holeTag, legTag, together } from './words.js'
import sampleUrl from './photo/front/sample.webp'
import { useT } from '../i18n/react.jsx'

const CORNERS = ['a1', 'j1', 'jEnd', 'aEnd'], NONE = [], NOTHING = new Set(), nameless = () => ''
// Two white wires on the sample look the same. Good places to say which is which, away
// from where they cross, as shares of the picture.
const WIRES = { in: [[0.3775, 0.43], [0.376, 0.46], [0.3775, 0.4]], out: [[0.452, 0.37], [0.436, 0.345], [0.4664, 0.4]] }
const canvasFrom = (data, { width, height }) => { const c = Object.assign(document.createElement('canvas'), { width, height }); c.getContext('2d').putImageData(new ImageData(data, width, height), 0, 0); return c }
const touch = () => window.matchMedia('(pointer: coarse)').matches

// Check my own board: one photo, six taps, one answer. shown: false while another page is open;
// the photo and the marks wait here until the person comes back.
export function Check({ head, shown = true }) {
  const [shot, setShot] = useState(null), [trouble, setTrouble] = useState(null), [slow, setSlow] = useState(false), turn = useRef(0)
  // slow: a large original from a phone takes a moment to open.
  const open = source => {
    const mine = ++turn.current, last = () => mine === turn.current, timer = setTimeout(() => { if (last()) setSlow(true) }, 400); setTrouble(null)
    openPhoto(source).then(s => { if (last()) setShot({ ...s, id: mine, sample: source === sampleUrl }) }, () => { if (last()) setTrouble('file') }).finally(() => { clearTimeout(timer); if (last()) setSlow(false) })
  }
  const again = useRef(null), pick = () => again.current.click()
  // A photo can be dropped or pasted anywhere on the page, and Escape goes back, from the 3D view first.
  useEffect(() => {
    if (!shown) return undefined
    const image = list => [...(list || [])].find(f => f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name || ''))
    const drop = e => { e.preventDefault(); document.body.classList.remove('dropping'); const f = image(e.dataTransfer?.files); if (f) open(f) }, over = e => { e.preventDefault(); document.body.classList.toggle('dropping', e.type === 'dragover') }, paste = e => { const f = image(e.clipboardData?.files); if (f) open(f) }, key = e => { if (e.key === 'Escape') (document.querySelector('.check .turn.up') || document.querySelector('.check .back'))?.click() }
    addEventListener('keydown', key); addEventListener('drop', drop); addEventListener('dragover', over); addEventListener('dragleave', over); addEventListener('paste', paste)
    return () => { removeEventListener('keydown', key); removeEventListener('drop', drop); removeEventListener('dragover', over); removeEventListener('dragleave', over); removeEventListener('paste', paste); document.body.classList.remove('dropping') }
  }, [shown])
  return <div className="front check">
    {shot ? <Board key={shot.id} shot={shot} head={head} onNew={pick} trouble={trouble} onCalm={() => setTrouble(null)} /> : <Start head={head} trouble={trouble} slow={slow} onPick={pick} onSample={() => open(sampleUrl)} />}
    <input ref={again} className="only-read" type="file" accept="image/*" tabIndex={-1} aria-hidden="true" onChange={e => { const [f] = e.target.files; e.target.value = ''; if (f) open(f) }} />
  </div>
}

function Start({ head, trouble, slow, onPick, onSample }) {
  const t = useT(), finger = touch()
  return <>
    <div className="sample"><img src={sampleUrl} alt="" /><Credit of="start" /></div>
    <section className="note">
      <div className="say" aria-live="polite">
        <h1>{t(trouble ? 'breadboard.file.title' : slow ? 'breadboard.file.opening' : finger ? 'breadboard.start.title' : 'breadboard.start.choose')}</h1>
        <p>{t(trouble ? 'breadboard.file.hint' : 'breadboard.start.hint')}</p>
        <p><small>{together(t, t('breadboard.start.stay'), !finger && t('breadboard.start.drop'))}</small></p>
      </div>
      <div className="actions"><button className="main" onClick={onPick}>{t(finger ? 'breadboard.start.shoot' : 'breadboard.start.pick')}</button><button onClick={onSample}>{t('breadboard.start.sample')}</button></div>
      <footer>{head}</footer>
    </section>
  </>
}

// From a photo to an answer. In this order: where are the holes, how are the rows numbered,
// where does each of the six legs go in, and then what is wrong.
// trouble: the next photo would not open; this one stays.
function Board({ shot, head, onNew, trouble, onCalm }) {
  const t = useT(), finger = touch()
  // seen: undefined while looking, null when there is no board. busy: where things are plugged in,
  // undefined until that is known and null when nobody will know.
  const [seen, setFound] = useState(undefined), [cut, setCut] = useState(null), [busy, setBusy] = useState(undefined), [there, setThere] = useState(false)
  const [fits, setFits] = useState(false), [rows, setRows] = useState(null), [halves, setHalves] = useState(null)                                              // rows: 'known', 'ask', or 'bare' where nothing is printed; halves: are the rails cut in the middle?
  const [marks, setMarks] = useState({}), [at, setAt] = useState(0), [legsKnown, setLegsKnown] = useState(true), [robbed, setRobbed] = useState(null), [denied, setDenied] = useState(false), [aimed, setAimed] = useState(null)
  const [odds, setOdds] = useState(null), [agreed, setAgreed] = useState(NOTHING)
  const [steps, setSteps] = useState(NONE), [told, setTold] = useState(false), [dark, setDark] = useState(false), [unplugged, setUnplugged] = useState(false)
  const [job, setJob] = useState('mark'), [taps, setTaps] = useState(NONE), [board, setBoard] = useState('half'), [pair, setPair] = useState(0), [off, setOff] = useState(false), [given, setGiven] = useState(null), [missed, setMissed] = useState(false), [broken, setBroken] = useState(false)
  // Under X-ray, whose pins to name: {} while asking which module it is, { kind } until somebody has touched its socket, then also
  // shown, where the photo shows it, and seat once somebody has said which row that is. end: while asking which end the socket
  // is at. taps: while somebody marks two corner pins, because something was off or nothing was found at the socket.
  // spied: the module that the page has found by itself, { kind, at }, at: its socket in the photo, whatever the rows are called.
  const [pins, setPins] = useState(null), [spied, setSpied] = useState(null)
  const full = ENDS.length <= at, late = useRef(false), grid = useRef({}), refused = useRef(0); late.current = full; grid.current.now = seen
  useEffect(() => readInBackground(shot.frames, news => {
    if (news.broken) setBroken(true)
    if ('found' in news) { grid.current = { first: news.found, now: news.found }; setFound(news.found); setRows(news.named ? 'known' : 'ask') }
    if (news.failed) setBusy(b => b ?? null)
    if (news.cut) { const { width, height } = shot.frames[0]; setCut({ data: news.cut, width, height, canvas: canvasFrom(news.cut, { width, height }) }); setBusy(news.busy) }
    if (news.module) setSpied(news.module)
    // By now the person may have numbered the rows anew.
    if (news.odds && !late.current) { const { first, now } = grid.current; setOdds(first === now ? news.odds : rename(news.odds, first, now)) }
  }, given), [shot, given])
  if (broken) throw new Error('a part of the program did not arrive')

  // A rail that parts hide is there once a leg was marked in it. proof: a hole on each side for which that holds.
  const proof = seen ? [...new Set(Object.values(marks).filter(h => h && guessedAt(seen.seen.rails, h)).map(h => `${h[0]}+1`))].join() : ''
  const found = useMemo(() => { const now = proof ? provenIn(seen, proof.split(',')) : seen; return now && halves ? { ...now, boardId: cutOf(now.boardId) } : now }, [seen, proof, halves]), nameOf = useCallback(id => holeTag(t, found, id), [t, found])
  const unsure = Boolean(found) && !found.sure && !fits, numbers = Boolean(found) && !unsure && rows === 'ask', settled = Boolean(found) && busy !== undefined && (there || !busy)
  const marking = job === 'mark' && settled && !unsure && !numbers, end = marking ? ENDS[at] : undefined
  // Everything is marked: does the reader see the legs in the same holes?
  const doubt = useMemo(() => (odds && marking && full ? doubts(marks, odds, found.boardId, agreed)[0] : undefined), [odds, marking, full, marks, found, agreed])
  const rail = marking && full && !doubt && halves === null ? railInDoubt(marks, found.boardId, { legsKnown }) : null
  const ready = marking && full && !doubt && !rail, now = useMemo(() => steps.reduce(moved, marks), [steps, marks])
  const verdict = useMemo(() => (ready ? verdictOf(now, { boardId: found.boardId, legsKnown, before: marks }) : null), [ready, now, marks, found, legsKnown])
  // The current runs along the real parts where they can be made out in the photo. They are
  // looked for once, as they were marked; after a move only the last bit changes. That takes
  // a slow phone two seconds: the last mark has to be on the screen before it starts.
  const [ways, setWays] = useState(null)
  useEffect(() => {
    setWays(null); const v = ready && cut ? verdictOf(marks, { boardId: found.boardId, legsKnown }) : null; if (!v?.d) return undefined
    const timer = setTimeout(() => {
      try {
        const f = follower(cut.data, cut.width, cut.height, found.lens), { parts } = v.d, { lineOf } = f.trace(parts), head = f.lamp(parts.find(p => p.type === 'led').ends)
        setWays({ lineOf, lamp: head && { ...head, tint: tintOfLamp(shot.frames[0], head) }, cut: canvasFrom(withLegs(cut, legsOf(parts, lineOf, found.lens)), cut) })
      } catch { setWays({}) }
    }, 60)
    return () => clearTimeout(timer)
  }, [ready, cut, found, marks, legsKnown])
  const waits = Boolean(verdict?.d && cut && !ways), story = useMemo(() => (verdict?.d && !waits ? storyFor(found.lens, found.boardId, verdict, { ...ways, nameOf, moves: steps }) : null), [verdict, waits, ways, nameOf, steps])

  // The same answer as a thing that can be turned. The names of pins stand in the photo only, so with them there is no 3D.
  const inside = job === 'inside', photo = useRef(null), within = useMemo(() => (inside && !pins ? solidInside(found, aimed?.hole, busy) : null), [inside, pins, found, aimed, busy]), solid = useMemo(() => (!verdict?.d || verdict.kind === 'look' || (alarmOf(verdict) && !unplugged) ? null : solidOf(verdict, found.boardId)), [verdict, unplugged, found])

  // The pins of a module on the board. Before its row is known the names are there already, but lead nowhere.
  const shown = inside ? pins?.shown : null, seat = inside ? pins?.seat : null, corners = inside ? pins?.taps : null, guess = Boolean(inside && pins?.guess === 'open'), ending = Boolean(inside && pins?.end) && !guess, names = useMemo(() => (shown && !corners ? { ...moduleOn(found.lens, seat || shown), asks: seat || ending || guess ? null : firstPin(shown).hole, end: ending, ...(guess && pins.end && { plug: null }) } : null), [shown, seat, corners, ending, guess, pins, found])
  // The free hole that is meant when somebody touches one of their names, and the line from that pin to all of its holes.
  // clear: whether nothing covers a hole in the photo, once the parts are cut out of it.
  const clear = useMemo(() => (seat && cut ? clearIn(shot.frames[0], cut.data, found) : undefined), [Boolean(seat), cut, found, shot]), above = useMemo(() => (seat && names ? at => { const pin = pinUnder(names, at); return pin && leadTo(found.lens, names, pin, clear).holes[0] } : null), [names, seat, found, clear])
  const lead = useMemo(() => { const line = seat && names && aimed?.hole && pinAt(seat, aimed.hole) ? leadTo(found.lens, names, aimed.hole, clear) : null; return line && { ...line, outline: names.outline, text: line.holes.map(nameOf).sort().join(' ') } }, [names, seat, aimed, found, clear, nameOf]), tapping = Boolean(inside && pins) && (!seat || Boolean(corners))

  // What the photo shows, and how much of it: all of it for questions about the board, two
  // holes for a question about those. The answer first shows the whole way of the current, and
  // then what there is to do, from close by; what may burn is said before that.
  const wide = (job !== 'mark' && !inside) || unsure || numbers, points = told && (unplugged || !alarmOf(verdict))
  const whole = useMemo(() => ({ x: 0, y: 0, w: shot.picture.width, h: shot.picture.height }), [shot])
  const keep = useMemo(() => {
    if (found && (job === 'off' || (unsure && job === 'mark'))) return aroundBoard(found.lens, [whole.w, whole.h])
    if (wide) return whole
    if (shown && !corners) return aroundModule(found.lens, moduleOn(found.lens, shown))
    if (shown) return around(found.lens, pinsOf(shown).map(p => p.hole), 5)
    if (inside && pins) return wider(busy || aroundBoard(found.lens, [whole.w, whole.h]), 5 * found.lens.pitch(found.columns / 2, 5.5), [whole.w, whole.h])        // the socket may lie beside the board
    if (doubt || rail) return around(found.lens, doubt ? [doubt.hole, doubt.other] : [`${rail}25`, `${rail}26`], doubt ? 3.1 : 5.5)
    return ready ? (points && aroundAdvice(found.lens, verdict, now)) || aroundLegs(found.lens, marks, busy) : busy || null
  }, [doubt, rail, ready, found, wide, whole, busy, marks, points, verdict, now, job, unsure, inside, pins, shown, Boolean(corners)])
  // The holes to hold against the print: one to compare, or two to name.
  const asked = useMemo(() => { const [frame] = shot.frames, one = found && (numbers || job === 'name') ? holeToAsk(found, shot.picture, frame) : null; return one ? [one, otherToAsk(found, shot.picture, one, frame)] : NONE }, [numbers, job === 'name', found, shot]), ask = asked[job === 'name' ? taps.length : 0]
  const dots = useMemo(() => (job === 'corners' ? (aimed ? [...taps, aimed.at] : taps) : corners || (ask && (job === 'mark' || job === 'name') ? [found.lens.hole(ask)] : NONE)), [job, aimed, taps, corners, ask, found])
  const list = useMemo(() => {
    if (doubt) return [doubt.hole, doubt.other].map(hole => ({ hole, text: holeName(t, found, hole), tight: true }))
    if (inside) return aimed?.hole && !lead ? [{ hole: aimed.hole, text: nameOf(aimed.hole) }] : NONE
    return marking && !story ? Object.entries(marks).filter(([e, h]) => h && !(denied && e === end)).map(([e, hole]) => ({ end: e, hole, text: finger ? '' : legTag(t, e, legsKnown) })) : NONE
  }, [marking, marks, denied, end, doubt, inside, lead, aimed, story, found, nameOf, legsKnown, finger, t])
  const notes = useMemo(() => (shot.sample && end ? ['in', 'out'].map(k => ({ text: t(`breadboard.sample.${k}`), spots: WIRES[k].map(([x, y]) => [x * shot.picture.width, y * shot.picture.height]) })) : NONE), [shot, end, t])
  const aim = job === 'corners' ? 'point' : tapping ? (corners || (pins.kind && !shown) ? 'point' : null) : job === 'ten' || job === 'twenty' || inside || end || doubt ? 'hole' : null

  // To one of the six questions. A leg that is marked already keeps its hole until another one is chosen; not: it is not in that hole, so it is not offered again.
  const go = (k, all = marks, not = false) => { const hole = not ? null : all[ENDS[k]]; setMissed(false); setTold(false); setDark(false); setSteps(NONE); setRobbed(null); setDenied(not); setAimed(hole ? { hole, at: found.lens.hole(hole) } : null); setAt(k) }
  // On to the next leg that is not marked yet, or to the answer.
  const next = (all, from = at) => { const open = (e, k) => all[e] === undefined && k > from, later = ENDS.findIndex(open), any = ENDS.findIndex(e => all[e] === undefined); go(later >= 0 ? later : any >= 0 ? any : ENDS.length, all) }
  const resume = all => { setJob('mark'); next(all, -1) }, start = what => { if (what === 'corners' && seen) setBoard(seen.boardId === 'full64' ? 'full' : seen.boardId); setPair(0); setTaps(NONE); setOff(false); setMissed(false); setAimed(null); setJob(what) }
  const put = hole => {
    if (inside) { setAimed({ hole, at: found.lens.hole(hole), held: Boolean(seat) }); return }        // held: the line stays while the mouse goes along it
    setAimed(null); setMissed(false)
    if (job === 'ten') { setOff(false); setTaps([hole]); setJob('twenty'); return }
    if (job === 'twenty') {
      const right = byTwoTaps(seen, shot.frames[0], taps[0], hole, pairs[pair]); if (right) { setRows('known'); resume(renameAll(right)); return }
      // Refused once: a slip. Twice: then it is the grid that lies beside the holes, and no number would help.
      refused.current++; if (refused.current < 2) { setOff(true); setJob('ten') } else { start('corners'); setOff('grid') } return
    }
    // Two legs never share a hole: the one that was there before is asked for again.
    const which = doubt?.end || end, loser = ENDS.find(e => e !== which && marks[e] === hole), { [loser]: _, ...rest } = marks, all = { ...rest, [which]: hole }; setMarks(all)
    if (doubt) setAgreed(new Set([...agreed, `${which}:${hole}`])); if (loser) { go(ENDS.indexOf(loser), all); setRobbed({ hole, by: which }) } else if (!doubt) next(all)
  }
  // Somebody has touched the socket of a module: that tells where it stands. Or the two corner pins of one side.
  const module = next => { setAimed(null); setMissed(false); setPins(next) }, placed = (kind, at) => ({ kind, shown: at, end: !showsSocket(shot.frames[0], found, at) })
  const naming = () => { const at = spied && seatOf(shot.frames[0], found, spied.kind, spied.at); start('inside'); module(at ? { ...placed(spied.kind, at), guess: 'open' } : {}) }
  const socket = p => {
    const { kind } = pins, [frame] = shot.frames, [one] = corners || NONE; if (corners && !one) { module({ ...pins, taps: [p] }); return }
    if (one && Math.hypot(p[0] - one[0], p[1] - one[1]) < 2 * found.lens.pitch(found.columns / 2, 5.5)) { setAimed(null); return }     // the same pin twice
    const at = one ? seatBetween(frame, found, kind, [one, p], shown) : seatOf(frame, found, kind, p); module(at ? placed(kind, at) : one ? { ...pins, taps: [] } : pins); setMissed(!at)
  }
  const turnRound = () => { const { kind, guess } = pins, at = turnedSeat(shot.frames[0], found, shown); module(at ? { kind, shown: at, guess } : { kind, shown, guess, taps: [] }) }
  // New row numbers: the marks stay where they are and get new names.
  const renameAll = right => {
    const name = h => h && (nearestHole(right.lens, right.boardId, seen.lens.hole(h))?.id ?? null)
    const all = Object.fromEntries(Object.entries(marks).map(([e, h]) => [e, name(h)])); setMarks(all); setAgreed(new Set([...agreed].map(s => { const [e, h] = s.split(':'); return `${e}:${name(h)}` }))); if (odds) setOdds(rename(odds, seen, right)); setFound(right); return all
  }
  // A new grid: whatever was marked or read on the old one is void.
  const corner = p => {
    const { width, height } = shot.picture; setAimed(null); setMissed(false); if (taps.some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < Math.hypot(width, height) * 0.02)) return     // the same corner twice
    const all = [...taps, p]; setOff(false); if (all.length < 4) { setTaps(all); return }
    const hand = byHand(shot.frames[0], Object.fromEntries(CORNERS.map((c, k) => [c, all[k]])), board); setTaps(NONE); if (!hand) { setOff(true); return }
    const { place, ...plain } = hand.seen; grid.current.first = hand
    setMarks({}); setAgreed(NOTHING); setOdds(null); setCut(null); setBusy(undefined); setHalves(null); setFits(false); setRows('known'); setFound(hand); setGiven(plain); setSpied(null); setJob('mark'); go(0, {})
  }
  const cornerBack = () => { setAimed(null); setOff(false); setMissed(false); if (taps.length) setTaps(taps.slice(0, -1)); else if (found) resume(marks); else setJob('mark') }
  // Two holes to tap by their numbers; when the photo shows none of them, two holes to name.
  const pairs = useMemo(() => (found ? rowsToTap(found, shot.picture) : NONE), [found, shot]), count = (k = 0) => { if (!k) refused.current = 0; start(k < pairs.length ? 'ten' : 'name'); setPair(k) }
  const named = (row, number) => {
    if (!taps.length) { setOff(false); setTaps([{ row, number }]); return }
    const [one] = taps, right = byTwoTaps(seen, shot.frames[0], ...asked, [one.number, number], one.row); if (!right) { setTaps(NONE); setOff(true); return } setRows('known'); resume(renameAll(right))
  }
  const sure = () => (aimed.hole ? put(aimed.hole) : corner(aimed.at)), hide = () => { const all = { ...marks, [end]: null }; setMarks(all); next(all) }
  const isThere = (e, hole) => { setTold(false); setMarks({ ...marks, [e]: hole }); setAgreed(new Set([...agreed, `${e}:${hole}`])) }
  const shared = { t, shot, found, finger, aimed, missed, onSure: sure, onNew }, said = asMarked(verdict, steps)

  const panel = () => {
    if (trouble) { return <Trouble t={t} onNew={onNew} onBack={onCalm} /> }
    if (job === 'corners') { return <Corners {...shared} k={taps.length} off={off} board={board} onBoard={setBoard} onBack={cornerBack} /> }
    if (found === undefined) { return <Title title={t('breadboard.reading')} /> }
    if (found === null) { return <None {...shared} onHand={() => start('corners')} /> }
    if (inside && pins && (tapping || !aimed?.hole)) { return <Pins {...shared} pins={pins} bare={rows === 'bare'} onPins={module} onTurn={turnRound} onNo={() => { setSpied(null); module({}) }} onBack={() => module(backFrom(pins))} /> }
    if (inside) { return <Inside {...shared} hole={aimed?.hole} seat={seat} lead={lead} onPins={naming} onBack={() => { if (seat) setAimed(null); else { setJob('mark'); go(at) } }} /> }
    if (job === 'off') { return <Off {...shared} onRows={() => count()} onHoles={() => start('corners')} onBack={() => resume(marks)} /> }
    if (job === 'name') { return <Name key={ask} {...shared} hole={ask} line={taps[0]?.row} off={off} onName={named} onBack={() => resume(marks)} /> }
    if (job !== 'mark') { return <Numbers {...shared} number={pairs[pair][job === 'ten' ? 0 : 1]} job={job} off={off} onOther={() => count(pair + 1)} onBack={() => resume(marks)} /> }
    if (unsure) { return <Fits t={t} onYes={() => setFits(true)} onNo={() => start('off')} /> }
    if (numbers) { return <Rows {...shared} hole={ask} onYes={() => setRows('known')} onNo={() => count()} onBare={() => setRows('bare')} /> }
    if (!settled) { return <Title title={t('breadboard.seeing')} /> }
    if (end) { return <Ask {...shared} end={end} at={at} legsKnown={legsKnown} robbed={robbed} denied={denied} full={!denied && ENDS.every(e => marks[e] !== undefined)} onHidden={hide} onBack={() => go(denied ? ENDS.length : at - 1)} onUnsure={() => setLegsKnown(v => !v)} onDone={() => go(ENDS.length)} /> }
    if (doubt) { return <Doubt {...shared} doubt={doubt} onPick={put} /> }
    if (rail) { return <Gap t={t} rail={holeName(t, found, `${rail}1`)} onCut={() => setHalves(true)} onWhole={() => setHalves(false)} /> }
    if (waits || (!told && story)) { return <Title title={t('breadboard.watch')} /> }
    const move = ({ step, end: e, from, to }) => { setTold(false); setSteps([...steps, { step, end: e, from, to }]) }
    return <Answer {...shared} v={said} steps={steps} legsKnown={legsKnown} dark={dark} unplugged={unplugged} onDark={() => setDark(true)} onUnplugged={() => setUnplugged(true)} onThere={isThere} onTry={() => move(verdict)} onAgain={() => { setTold(false); setSteps(NONE) }} onMarks={(e, not) => go(Math.max(0, ENDS.indexOf(e ?? 'signal')), marks, not)} />
  }
  return <>
    <PhotoStage shot={shot} found={found || null} cut={ways?.cut || cut?.canvas} keep={keep} linger={!wide} marks={list} dots={dots} notes={notes} every={Boolean(found) && (job === 'off' || (unsure && job === 'mark'))} ruler={Boolean(found) && job !== 'corners' && job !== 'name' && !(numbers && job === 'mark') && !story && (rows === 'bare' && shown && !seat ? 'first' : true)} inside={inside} module={names} over={above} lead={lead} aim={aim} aimed={aimed} turn={[job, at, taps.length, Boolean(shown), Boolean(seat), Boolean(corners)].join()} stay={end === 'short'} nameOf={job === 'ten' || job === 'twenty' ? nameless : nameOf} label={t('breadboard.stage.photo')} story={story} onHole={put} onPoint={inside ? socket : corner} onAim={a => { if (tapping && a) { socket(a.at); return } setAimed(a); setMissed(!a) }} onMiss={() => { setMissed(true); if (inside) setAimed(null) }} onTap={() => { if (shown && !seat) setMissed(true) }} onThere={() => setThere(true)} onSettled={() => setTold(true)} hold={photo}>
      {shot.sample && <Credit of="start" />}
      {end && <div className="peeks">{spied && <button type="button" className="peek" onClick={naming}>{t('breadboard.pins.open')}</button>}<button type="button" className="peek" aria-label={t('breadboard.inside.label')} onClick={() => start('inside')}>{t('breadboard.inside.open')}</button></div>}
      <Turnable t={t} photo={photo} frameOf={() => shot.frames[0]} found={found} solid={inside ? within : solid} flat={inside ? cut?.canvas : null} ways={ways} nameOf={nameOf} legOf={leg => legTag(t, leg, legsKnown)} ready={inside || Boolean(told && story)} onTold={() => setTold(true)} onTouch={inside ? put : null} />
    </PhotoStage>
    <section className="note">
      {panel()}
      <footer>{head}{marking && <Trail t={t} found={found} marks={denied ? { ...marks, [end]: undefined } : said?.kind === 'look' && turned(steps) ? moved(now, { step: 'turn' }) : now} at={doubt ? ENDS.indexOf(doubt.end) : full ? -1 : at} legsKnown={legsKnown} onGo={go} onOff={() => { go(at); start('off') }} />}</footer>
    </section>
  </>
}
