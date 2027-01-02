// Turns parts, places and repairs into words.
import { getBoard, kindOf } from './core/board.js'
import { clipOf } from './core/circuit.js'
import { codeOf, firstPin, freeBeside, pinAt, pinsOf, startsOf, useOf } from './core/modules.js'
import { printed, printedToo } from './photo/names.js'

export function partName(t, part) {
  if (!part) return ''
  if (part.type === 'wire') return part.color ? t('breadboard.part.wire', { color: t(`breadboard.color.${part.color}`) }) : t('breadboard.part.plainWire')
  if (part.type === 'led') return part.color ? t('breadboard.part.led', { color: t(`breadboard.color.${part.color}`) }) : t('breadboard.part.plainLed')
  return t(`breadboard.part.${part.type}`)
}

// Sentences one after the other; Chinese full stops take no space.
export const together = (t, ...said) => said.filter(Boolean).join(t.lang === 'zh' ? '' : ' ')
// A space belongs between Chinese and "c14", not between two Chinese words.
const tidy = text => text.replace(/([\u4e00-\u9fff]) (?=[\u4e00-\u9fff])/g, '$1')

// A hole as it is printed on the board in the photo. Nothing is printed on rails but lines, and some have none;
// boards that begin with a 0 have one more row before it.
const inRow = (t, { row, number }, key) => (number < 0 ? t(`breadboard.${key}`, { hole: `${row}0` }) : `${row}${number}`)
export function holeName(t, found, id) { const p = printed(found || { boardId: 'full', columns: 63 }, id); return p.rail ? t(`breadboard.rail.${p.place ? `${p.place}.${p.rail[0]}` : p.rail}`) : inRow(t, p, 'hole.before') }
// The same, short, for a place beside it.
export function holeTag(t, found, id) { const p = printed(found || { boardId: 'full', columns: 63 }, id); return p.rail ? t(`breadboard.rail.short.${p.place || p.rail[1]}`) : inRow(t, p, 'hole.short') }

// Some boards have two sets of numbers, one for each way to hold them. Whoever reads the other set finds another hole by
// the same name, so these holes are given their other names as well.
export function alsoCalled(t, found, holes) {
  const all = holes.map(h => h && printedToo(found, h)).filter(Boolean).map(p => inRow(t, p, 'hole.before')); return Boolean(all.length) && tidy(t('breadboard.twice', { holes: listed(t, all, 'and') }))
}
// "a4, b4 and c4", or with another last word between them.
const listed = (t, all, last) => (all.length < 2 ? all.join() : t(`breadboard.list.${last}`, { some: all.slice(0, -1).join(t('breadboard.list.comma')), last: all.at(-1) }))

// A rail without its side, where that has just been said.
export function bareName(t, found, id) { const p = printed(found, id); return p.rail ? t(`breadboard.rail.bare.${p.place || p.rail[1]}`) : holeName(t, found, id) }

// Short, as printed beside a hole: "a12", "13", "GND".
export const placeTag = (t, id) => (id?.startsWith('pin:') ? id.slice(4) : id && holeTag(t, null, id))

export function placeName(t, id, found = null) {
  if (!id?.startsWith('pin:')) return id && holeName(t, found, id)
  const pin = id.slice(4); return /^\d+$/.test(pin) ? t('breadboard.place.pin', { pin }) : t('breadboard.place.power', { pin })
}

// Where the current stops, on the practice board.
export const stopsSay = (t, { key, hole, pin }) => tidy(t(`breadboard.${key}`, { hole: placeName(t, hole), pin }))

// One of the six legs. When nobody can tell the legs of the lamp apart, neither is called long.
export const legName = (t, end, legsKnown) => t(`breadboard.what.${legsKnown || !['long', 'short'].includes(end) ? end : 'leg'}`)
export const legTag = (t, end, legsKnown) => t(`breadboard.tag.${legsKnown || !['long', 'short'].includes(end) ? end : 'leg'}`)

// "Move the resistor leg from c14 to c15." Both halves of a rail that is cut go by one name.
// Of two rails side by side only the second says where they are.
export function fromTo(t, key, found, { end, from, to }, legsKnown) {
  const [p, q] = [from, to].map(h => printed(found, h)), b = holeName(t, found, to), beside = p.rail && q.rail && p.rail[0] === q.rail[0] && holeName(t, found, from) !== b, a = beside ? bareName(t, found, from) : holeName(t, found, from); return tidy(t(`breadboard.${key}.${a === b ? 'half' : 'move'}`, { what: legName(t, end, legsKnown), from: a, to: b }))
}

// Nobody could tell the legs of the lamp apart: which hole the long one belongs in.
export const mustBeLong = (t, found, hole) => tidy(t('breadboard.fine.long', { hole: holeName(t, found, hole) }))
// A leg lost its hole to another one.
export const takenBy = (t, found, { hole, by }, legsKnown) => begun(t, tidy(t('breadboard.robbed', { hole: holeName(t, found, hole), what: legName(t, by, legsKnown) })))

// What stands under one of the six questions. denied: the leg is not in the hole that was marked, so nothing is offered but to choose.
export function askHint(t, found, { end, finger, aimed, missed, robbed, denied }, legsKnown) {
  if (finger && aimed) return t('breadboard.sure.hint')
  if (missed) return t('breadboard.missed')
  if (robbed) return takenBy(t, found, robbed, legsKnown)
  if (denied) return t(`breadboard.denied.${finger ? 'tap' : 'point'}`)
  return together(t, t(`breadboard.end.${askKey(end, legsKnown)}.hint`), !finger && !aimed && end === 'signal' && t('breadboard.end.point'))
}
const askKey = (end, legsKnown) => ((end === 'long' || end === 'short') && !legsKnown ? `any-${end}` : end)
export const askTitle = (t, { end, denied }, legsKnown) => (denied ? tidy(t('breadboard.denied.title', { what: legName(t, end, legsKnown) })) : t(`breadboard.end.${askKey(end, legsKnown)}`))

// Where a leg that nobody could see has to be: in the row with the frame round it, or anywhere along a rail.
export function lookSays(t, found, hole, after = false) {
  const kind = !printed(found, hole).rail ? 'row' : kindOf(found.boardId).splitRails ? 'half' : 'rail'
  return { detail: together(t, t(`breadboard.look.${after ? 'after' : 'right'}`), t(`breadboard.look.${kind}`, { rail: holeName(t, found, hole) })), yes: t(`breadboard.look.yes.${kind === 'row' ? 'row' : 'rail'}`) }
}

// The pieces of a Chinese headline between which a line may end: whole words, a full stop or 的 never at the beginning of a
// line, and no space inside a piece where it could end. Left alone, a browser ends it at any character or at none.
const WHOLE = ['引脚', '电阻', '面包板', '短脚', '长脚', '这一头', '照片', 'USB\u00a0口'], TAIL = /[。，、？！：；）”的了吗呢吧着\u00a0 ]/, OPEN = /[（“\u00a0 ]/
export function phrases(text) {
  if (!Intl.Segmenter || !/[\u4e00-\u9fff]/.test(text)) return [text]
  const at = new Set([...new Intl.Segmenter('zh', { granularity: 'word' }).segment(text)].map(s => s.index))
  for (const w of WHOLE) for (let i = text.indexOf(w); i >= 0; i = text.indexOf(w, i + 1)) { at.add(i); for (let k = 1; k < w.length; k++) at.delete(i + k) }
  const cuts = [...at].filter(i => i > 0 && !TAIL.test(text[i]) && !OPEN.test(text[i - 1])).sort((a, b) => a - b); return [0, ...cuts].map((i, k) => text.slice(i, cuts[k]).replaceAll(' ', '\u00a0'))
}

// How wide a line of text runs, in characters as wide as they are high.
export const lengthOf = text => [...text].reduce((sum, c) => sum + (c > '\u2e7f' ? 1 : 0.5), 0)

// A leg that was not seen, and where the answer takes it to be.
export function assumed(t, found, { end, hole }, legsKnown) {
  const rail = Boolean(printed(found, hole).rail); return tidy(t('breadboard.assume', { what: legName(t, end, legsKnown), place: t(rail ? 'breadboard.in.rail' : 'breadboard.in.row', { hole: holeName(t, found, hole), rail: holeName(t, found, hole) }) }))
}

export function whyWrong(t, fix, parts, found = null) {
  const part = parts.find(p => p.id === fix.part), plain = fix.reason === 'other-rail' && found && printed(found, fix.from)?.place
  return begun(t, tidy(t(`breadboard.why.${plain ? 'elsewhere' : fix.reason}`, { part: partName(t, part), from: placeName(t, fix.from, found), to: placeName(t, fix.to, found) })))
}

// What is joined to a hole under the plastic: its strip of five, or the whole rail. Nobody can see on
// a photo whether the rails of a long board are cut, so there it says what to look for.
export function insideSays(t, found, hole) {
  const board = getBoard(found.boardId), { kind } = board.byId.get(hole), say = (key, names) => t(`breadboard.inside.${key}`, names)
  if (kind === 'rail') { const { splitRails, columns } = kindOf(found.boardId); return { title: begun(t, tidy(say(splitRails ? 'rail.half' : 'rail', { rail: holeName(t, found, hole) }))), hint: say(columns > 50 && !splitRails ? 'rail.long' : 'rail.hint') } }
  const net = clipOf(board, hole), places = board.holes.filter(h => h.net === net).map(h => printed(found, h.id)).sort((a, b) => (a.row < b.row ? -1 : 1)), [a, b] = [places[0], places.at(-1)].map(p => `${p.row}${p.number}`)
  return { title: a.includes('-') ? say('strip.plain') : say('strip', { a, b }), hint: say('strip.hint') }
}
// A module stands on the board: what the pin in the strip of this hole is called, which holes lead to it, and what it is
// for. holes: those of them that the photo shows; unclear: it does not show that one of them is free. Null where there is no pin.
export function pinSays(t, found, seat, hole, { holes: seen = freeBeside(seat, hole), unclear = false } = {}) {
  const pin = pinAt(seat, hole); if (!pin) return null
  const say = (key, names) => t(`breadboard.pins.${key}`, names), use = useOf(seat.kind, pin), free = freeBeside(seat, hole), named = h => holeName(t, found, h), holes = (use.empty || !free.length ? free : [...seen]).sort((a, b) => (named(a) < named(b) ? -1 : 1)), names = last => listed(t, holes.map(named), last)
  const title = holes.length ? say(use.empty ? 'empty' : 'use', { pin, holes: names(use.empty ? 'and' : 'or') }) : say('full', { pin })
  return { title, hint: together(t, say(`is.${use.key}`, { pin, n: codeOf(seat.kind, pin), ...use }), !use.empty && holes.length > 0 && unclear && say('unclear'), alsoCalled(t, found, holes)) }
}
// A module looks much the same from both ends. Where the photo does not show which one the socket is at, that is asked.
export const beginSays = t => Object.fromEntries(['title', 'hint', 'yes', 'no'].map(k => [k, t(`breadboard.pins.end.${k}`)]))
// Where it stands: asked first, for the photo can be one row off, and then said with the last pin of the same side.
// Where a row has two numbers, whoever asks gives both: beside the pin itself may stand the one or the other.
const rowOf = (found, { hole }) => printed(found, hole).number, row = (t, n, form) => t(`breadboard.pins.${form}${n < 0 ? '.before' : ''}`, { n })
export const startsBy = (found, seat) => startsOf(seat, found.columns).sort((a, b) => rowOf(found, firstPin(a)) - rowOf(found, firstPin(b)))
export const rowSays = (t, found, seat) => { const pin = firstPin(seat), other = printedToo(found, pin.hole), name = row(t, rowOf(found, pin), 'choose'); return other ? t('breadboard.pins.choose.both', { row: name, n: other.number }) : name }
// bare: nothing is printed beside the rows, so there is nothing to read there.
export const startSays = (t, found, seat, bare = false) => { const pin = firstPin(seat), say = key => t(`breadboard.pins.start.${key}`); return { title: t('breadboard.pins.start', { first: pin.name }), hint: together(t, t(`breadboard.pins.start.${bare ? 'bare' : 'hint'}`, { a: row(t, rowOf(found, pin), 'row') }), Boolean(found.print?.side) && say('both')) } }
// To put the names on the pins by hand: the corner pin beside the socket, then the last one of that side.
export const cornerSays = (t, { kind, taps }, { finger, missed }) => ({ title: t(`breadboard.pins.${taps.length ? 'last' : 'first'}.${finger ? 'tap' : 'click'}`), hint: t(`breadboard.pins.${taps.length ? 'last' : missed ? 'refused' : 'first'}.hint`, { n: pinsOf({ kind, u: 0, v: 0, dir: 1 }).length / 2 }) })
export const seatSays = (t, found, seat) => { const first = firstPin(seat), last = pinsOf(seat).filter(p => p.side === first.side).at(-1); return t('breadboard.pins.at', { first: first.name, last: last.name, a: row(t, rowOf(found, first), 'row'), b: row(t, rowOf(found, last), 'row') }) }
// Every line begins with a large letter, unless it begins with a hole: that stays as it is printed.
export const begun = (t, text) => (t.lang === 'zh' || /^[a-j]-?\d/.test(text) ? text : text[0].toUpperCase() + text.slice(1))
export const eitherOf = (t, found, a, b) => begun(t, tidy(t('breadboard.doubt.title', { a: holeName(t, found, a), b: holeName(t, found, b) })))
