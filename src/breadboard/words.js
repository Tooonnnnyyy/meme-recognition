// Turns parts, places and repairs into words.
import { getBoard, kindOf } from './core/board.js'
import { clipOf } from './core/circuit.js'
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
  const [a, b] = holes.map(h => h && printedToo(found, h)).filter(Boolean).map(p => inRow(t, p, 'hole.before')); return Boolean(a) && tidy(t(`breadboard.twice.${b ? 'two' : 'one'}`, { a, b }))
}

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
// Every line begins with a large letter, unless it begins with a hole: that stays as it is printed.
export const begun = (t, text) => (t.lang === 'zh' || /^[a-j]-?\d/.test(text) ? text : text[0].toUpperCase() + text.slice(1))
export const eitherOf = (t, found, a, b) => begun(t, tidy(t('breadboard.doubt.title', { a: holeName(t, found, a), b: holeName(t, found, b) })))
