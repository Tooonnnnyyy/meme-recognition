// What the strip of paper beside the photo says: one question, one answer, or one thing to do.
import React, { useEffect, useRef, useState } from 'react'
import { BOARDS } from './core/board.js'
import { ENDS, alarmOf } from './core/checkup.js'
import { lettersOf } from './photo/names.js'
import { magnify } from './photo/pointer.js'
import { assumed, begun, eitherOf, fromTo, holeName, holeTag, insideSays, legName, legTag, lengthOf, mustBeLong, takenBy, together, whyWrong } from './words.js'

const LONG = 21
const TEST = 'void setup() {\n  pinMode(13, OUTPUT);\n  digitalWrite(13, HIGH);\n}\nvoid loop() {}\n'

// The strip keeps its height, so a heading that needs two lines is set smaller.
export const Title = ({ title, children }) => <div className="say" aria-live="polite"><h1 className={lengthOf(title) < LONG ? undefined : 'long'}>{title}</h1>{children}</div>

export function None({ t, onNew, onHand }) { return <><Title title={t('breadboard.none.title')}><p>{t('breadboard.none.hint')}</p></Title><div className="actions"><button className="main" onClick={onNew}>{t('breadboard.again')}</button><button onClick={onHand}>{t('breadboard.none.hand')}</button></div></> }

// Another photo was chosen and would not open. The board that is here stays.
export function Trouble({ t, onNew, onBack }) { return <><Title title={t('breadboard.file.title')}><p>{t('breadboard.file.hint')}</p></Title><div className="actions"><button className="main" onClick={onBack}>{t('breadboard.file.back')}</button><button onClick={onNew}>{t('breadboard.start.pick')}</button></div></> }

// A finger covers what it points at. So it only chooses, and this button confirms.
function Sure({ t, found, aimed, onSure }) {
  const text = !aimed ? t('breadboard.sure.first') : aimed.hole && found ? t('breadboard.sure', { hole: holeName(t, found, aimed.hole) }) : t('breadboard.sure.point')
  return <button className="main sure" disabled={!aimed} onClick={onSure}>{text}</button>
}

export function Corners({ t, k, off, board, onBoard, onBack, finger, aimed, onSure }) {
  // Nobody can tell a board of 63 rows from one of 64 without counting, so the far corners go by their place.
  const hole = ['a1', 'j1'][k], line = k === 2 ? 'j' : 'a', far = 1 < k
  return <><Title title={far ? t('breadboard.corner.last', { line }) : t('breadboard.corner.ask', { hole })}><p>{t(`breadboard.corner.${off === 'grid' ? off : off ? 'off' : far ? 'far' : 'hint'}`, { hole })}</p></Title>
    <div className="actions ask" role="group" aria-label={t('breadboard.corner.rows')}>{(finger || aimed) && <Sure t={t} aimed={aimed} onSure={onSure} />}<span className="which">{t('breadboard.corner.rows')}</span>{Object.entries(BOARDS).map(([id, b]) => <button key={id} aria-pressed={board === id} onClick={() => onBoard(id)}>{t(id === 'full' ? 'breadboard.corner.long' : 'breadboard.corner.size', { rows: b.columns })}</button>)}<button onClick={onBack}>{t('breadboard.back')}</button></div></>
}

// The finder is not certain: the person compares holes and numbers before marking anything.
// Neither answer stands out: the page does not know.
export function Fits({ t, onYes, onNo }) { return <><Title title={t('breadboard.fit.title')}><p>{t('breadboard.fit.hint')}</p></Title><div className="actions"><button onClick={onYes}>{t('breadboard.fit.yes')}</button><button onClick={onNo}>{t('breadboard.fit.no')}</button></div></> }

// The holes are found, the print beside them could not be read: one hole tells the rows and the letters.
export function Rows({ t, shot, found, hole, onYes, onNo }) { return <><Title title={t('breadboard.rows.title', { hole })}><p>{t('breadboard.rows.hint')}</p></Title><Proof t={t} shot={shot} found={found} hole={hole} tone="#ffc23d" /><div className="actions ask"><button onClick={onYes}>{t('breadboard.rows.yes')}</button><button onClick={onNo}>{t('breadboard.rows.no')}</button><button onClick={onYes}>{t('breadboard.rows.none')}</button></div></> }

// Two legs in one rail, one in each half of a long board: is that one piece of metal or two?
export function Gap({ t, rail, onCut, onWhole }) { return <><Title title={t('breadboard.gap.title', { rail })}><p>{t('breadboard.gap.hint')}</p></Title><div className="actions"><button onClick={onCut}>{t('breadboard.gap.cut')}</button><button onClick={onWhole}>{t('breadboard.gap.whole')}</button></div></> }

export function Off({ t, onRows, onHoles, onNew, onBack }) {
  return <><Title title={t('breadboard.off.title')}><p>{t('breadboard.off.hint')}</p></Title>
    <div className="actions sizes"><button onClick={onRows}>{t('breadboard.off.rows')}</button><button onClick={onHoles}>{t('breadboard.off.holes')}</button><button onClick={onNew}>{t('breadboard.again')}</button><button onClick={onBack}>{t('breadboard.back')}</button></div></>
}

// The person taps the two holes with these names on the print; that settles rows and letters.
export function Numbers({ t, number, job, off, missed, finger, aimed, onSure, onOther, onBack }) {
  const hole = `a${number}`, hint = missed ? 'number.missed' : off ? 'number.off' : 'number.hint'
  return <><Title title={t(`breadboard.number.${job}`, { hole })}><p>{t(`breadboard.${hint}`, { hole })}</p></Title><div className="actions ask">{(finger || aimed) && <Sure t={t} aimed={aimed} onSure={onSure} />}<button onClick={onOther}>{t('breadboard.number.other')}</button><button onClick={onBack}>{t('breadboard.cancel')}</button></div></>
}

// None of the numbers asked for is in the photo: the person says what two holes in it are called. The letters run one
// way or the other, so there are two to choose from. line: the letter of the first hole, for the second one.
export function Name({ t, shot, found, hole, line, off, onName, onBack }) {
  const [row, setRow] = useState(line), [number, setNumber] = useState(''), say = t('breadboard.name.number')
  return <><Title title={t(line ? 'breadboard.name.second' : 'breadboard.name.title')}><p>{t(`breadboard.name.${off ? 'off' : line ? 'same' : 'hint'}`)}</p></Title><Proof t={t} shot={shot} found={found} hole={hole} tone="#ffc23d" />
    <div className="actions ask">{!line && lettersOf(hole).map(l => <button key={l} aria-pressed={row === l} onClick={() => setRow(l)}>{l}</button>)}
      <select aria-label={say} value={number} onChange={e => setNumber(e.target.value)}><option value="" disabled>{say}</option>{Array.from({ length: 65 }, (_, n) => <option key={n}>{n}</option>)}</select>
      <button className="main sure" disabled={!row || number === ''} onClick={() => onName(row, +number)}>{t('breadboard.name.next')}</button><button onClick={onBack}>{t('breadboard.cancel')}</button></div></>
}

// full: all six are marked, so there is an answer to go back to.
// robbed: this leg was marked before, in a hole that now belongs to another one.
export function Ask({ t, found, end, at, legsKnown, full, robbed, missed, finger, aimed, onSure, onHidden, onBack, onUnsure, onDone }) {
  const key = (end === 'long' || end === 'short') && !legsKnown ? `any-${end}` : end, touch = finger || aimed
  const hint = finger && aimed ? t('breadboard.sure.hint') : missed ? t('breadboard.missed') : robbed ? takenBy(t, found, robbed, legsKnown) : t(`breadboard.end.${key}.hint`)
  return <><Title title={t(`breadboard.end.${key}`)}><p>{together(t, hint, !touch && end === 'signal' && t('breadboard.end.point'))}</p></Title>
    <div className="actions ask">{touch && <Sure t={t} found={found} aimed={aimed} onSure={onSure} />}{full && !touch && <button className="main" onClick={onDone}>{t('breadboard.done')}</button>}
      <button onClick={onHidden}>{t('breadboard.hidden')}</button>{end === 'long' && <button aria-pressed={!legsKnown} onClick={onUnsure}>{t('breadboard.unsure')}</button>}{full && touch && <button onClick={onDone}>{t('breadboard.done')}</button>}{!full && at > 0 && <button onClick={onBack}>{t('breadboard.back')}</button>}</div></>
}

// Under X-ray, for any circuit: what is joined to the hole that was touched.
export function Inside({ t, found, hole, finger, onBack, onNew }) {
  const { title, hint } = hole ? insideSays(t, found, hole) : { title: t('breadboard.inside.title'), hint: t(`breadboard.inside.${finger ? 'tap' : 'point'}`) }
  return <><Title title={title}><p>{hint}</p></Title><div className="actions"><button onClick={onBack}>{t('breadboard.back')}</button><button onClick={onNew}>{t('breadboard.again')}</button></div></>
}

// The reader and the person see one leg in different holes. Both are shown; the person decides.
export function Doubt({ t, found, doubt: { hole, other }, aimed, onSure, onPick }) {
  const both = [hole, other].sort((a, b) => found.lens.place(a)[0] - found.lens.place(b)[0])
  return <><Title title={eitherOf(t, found, ...both)}><p>{t('breadboard.doubt.detail', { hole: holeName(t, found, hole), other: holeName(t, found, other) })}</p></Title><div className="actions ask">{aimed && <Sure t={t} found={found} aimed={aimed} onSure={onSure} />}{both.map(h => <button key={h} onClick={() => onPick(h)}>{begun(t, holeName(t, found, h))}</button>)}</div></>
}

// Which legs are done, in the order the current meets them. Any of them can be done again.
export function Trail({ t, found, marks, at, legsKnown, onGo, onOff }) {
  return <div className="trail"><ol>{ENDS.map((e, k) => <li key={e} className={k === at ? 'now' : marks[e] ? 'done' : marks[e] === null ? 'hidden' : ''}><button disabled={marks[e] === undefined && k !== at} aria-current={k === at ? 'step' : undefined} onClick={() => onGo(k)}><span>{legTag(t, e, legsKnown)}</span><b>{marks[e] ? holeTag(t, found, marks[e]) : marks[e] === null ? '?' : ''}</b></button></li>)}</ol>
    <button className="plain" onClick={onOff}>{t('breadboard.off.link')}</button></div>
}

// The hole itself, enlarged: whoever is told to move a leg can see why first.
function Proof({ t, shot, found, hole, tone }) {
  const canvas = useRef(null)
  useEffect(() => { magnify(canvas.current, { big: shot.big, ratio: shot.big.width / shot.picture.width, found, middle: found.lens.hole(hole), hole, px: 148, holes: 4.6, tone }) }, [shot, found, hole, tone])
  return <canvas className="proof" ref={canvas} role="img" aria-label={t('breadboard.proof', { hole: holeName(t, found, hole) })} />
}

// The one thing to say about the board. steps: what was moved on the screen so far.
// unplugged: the person has read that something may burn, and pulled the cable.
export function Answer({ t, v, shot, found, steps, legsKnown, dark, unplugged, onDark, onTry, onMarks, onThere, onUnplugged, onAgain, onNew }) {
  const photo = <button onClick={onNew}>{t('breadboard.again')}</button>, shared = { t, v, shot, found, legsKnown, photo, onMarks }
  const danger = !unplugged && alarmOf(v); if (danger) { return <Alarm {...shared} v={{ kind: danger }} onDone={onUnplugged} /> }
  if (v.kind === 'blind' || v.kind === 'lost') { return <><Title title={t(`breadboard.${v.kind}.title`)}><p>{t(`breadboard.${v.kind}.detail`)}</p></Title><div className="actions"><button className="main" onClick={onNew}>{t('breadboard.again')}</button><button onClick={() => onMarks()}>{t('breadboard.marks')}</button></div></> }
  if (v.kind === 'look') { return <Look {...shared} after={steps.length > 0} onThere={onThere} /> }
  if (v.kind !== 'works') { return <Step {...shared} onTry={onTry} /> }
  if (steps.length) { return <Done {...shared} steps={steps} onAgain={onAgain} onNew={onNew} /> }
  if (dark) { return <Dark t={t} photo={photo} /> }
  return <><Title title={t(v.longLeg ? 'breadboard.either.title' : 'breadboard.fine.title')}><p>{v.longLeg ? mustBeLong(t, found, v.longLeg) : t('breadboard.fine.detail')}</p></Title><div className="actions"><button className="main" onClick={onDark}>{t('breadboard.fine.dark')}</button>{photo}</div></>
}

function Alarm({ t, v, onDone, onMarks }) { return <><Title title={t('breadboard.alarm.title')}><p>{t(`breadboard.alarm.${v.kind}`)}</p></Title><div className="actions"><button className="main" onClick={onDone}>{t('breadboard.alarm.done')}</button><button onClick={() => onMarks()}>{t('breadboard.marks')}</button></div></> }

function Step({ t, v, shot, found, legsKnown, onTry, onMarks }) {
  const turn = v.step === 'turn', { end, hole } = v.shown, [guess] = v.assume
  const title = turn ? t('breadboard.turned.title') : fromTo(t, 'shift', found, v, legsKnown)
  return <><Title title={title}><p>{together(t, v.kind === v.step ? whyWrong(t, v.d.fix, v.d.parts, found) : t(`breadboard.why.${v.kind}`), guess ? assumed(t, found, guess, legsKnown) : v.left > 0 && t('breadboard.shift.left', { count: v.left }))}</p></Title>
    <Proof t={t} shot={shot} found={found} hole={hole} tone="#ff5a4d" />
    <div className="actions"><button className="main" onClick={onTry}>{t(turn ? 'breadboard.turned.try' : 'breadboard.shift.try')}</button><button onClick={() => onMarks(end)}>{t('breadboard.proof.no', { hole: holeName(t, found, hole) })}</button></div></>
}

function Look({ t, v, shot, found, legsKnown, after, photo, onThere, onMarks }) {
  return <><Title title={t('breadboard.look.title', { what: legName(t, v.end, legsKnown) })}><p>{t(after ? 'breadboard.look.after' : 'breadboard.look.detail')}</p></Title><Proof t={t} shot={shot} found={found} hole={v.hole} tone="#ffc23d" />
    <div className="actions ask"><button className="main" onClick={() => onThere(v.end, v.hole)}>{t('breadboard.look.yes')}</button><button onClick={() => onMarks(v.end)}>{t('breadboard.look.mark')}</button>{photo}</div></>
}

// It works on the screen: now the same on the real board.
function Done({ t, v, found, steps, legsKnown, onAgain, onNew }) {
  const say = s => (s.step === 'turn' ? t('breadboard.did.turn') : fromTo(t, 'did', found, s, legsKnown)), long = v.longLeg && mustBeLong(t, found, v.longLeg)
  return <>{steps.length === 1 ? <Title title={t('breadboard.tried.title')}><p>{together(t, t('breadboard.tried.one', { move: say(steps[0]) }), long)}</p></Title> : <Title title={t('breadboard.tried.many')}><ol className="tries">{steps.map((s, k) => <li key={k}>{say(s)}</li>)}{long && <li>{long}</li>}</ol></Title>}
    <div className="actions"><button className="main" onClick={onNew}>{t('breadboard.again')}</button><button onClick={onAgain}>{t('breadboard.tried.again')}</button></div></>
}

// Right on the photo and still dark: what no photo can show.
function Dark({ t, photo }) {
  const [copied, setCopied] = useState(false), copy = () => navigator.clipboard?.writeText(TEST).then(() => setCopied(true), () => {})
  return <><Title title={t('breadboard.dark.title')}><ol className="tries">{['push', 'pins', 'code', 'turn'].map(k => <li key={k}>{t(`breadboard.dark.${k}`)}</li>)}</ol></Title><div className="actions"><button className="main" onClick={copy}>{t(copied ? 'breadboard.dark.copied' : 'breadboard.dark.copy')}</button>{photo}</div></>
}
