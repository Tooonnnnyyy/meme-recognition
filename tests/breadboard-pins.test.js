import test from 'node:test'
import assert from 'node:assert/strict'
import { translator } from '../src/i18n/index.js'
import { MODULES, pinsOf } from '../src/breadboard/core/modules.js'
import { beginSays, pinSays, rowSays, seatSays, startSays } from '../src/breadboard/words.js'

const en = translator('en'), zh = translator('zh'), found = { boardId: 'half', columns: 30 }, twice = { ...found, print: { by: 0, flipped: true, side: 'top', sum: 31 } }, pico = { kind: 'pico', u: 0, v: 2, dir: 1 }, xiao = { kind: 'xiao', u: 7, v: 3, dir: 1 }, nano = { kind: 'nano', u: 1, v: 2, dir: 1 }

test('a pin is told by the holes beside the module that lead to it', () => {
  assert.equal(pinSays(en, found, pico, 'c4').title, 'For GP2, use a4 or b4.'); assert.equal(pinSays(zh, found, pico, 'a4').title, '接 GP2 的线，插 a4 或 b4。'); assert.equal(pinSays(en, found, xiao, 'j8').title, 'For 5V, use h8, i8 or j8.'); assert.equal(pinSays(zh, found, xiao, 'g8').title, '接 5V 的线，插 h8、i8 或 j8。')
  // By the numbers printed on this board, whatever they are.
  assert.equal(pinSays(en, { ...found, print: { by: -2, flipped: true, side: null } }, pico, 'c4').title, 'For GP2, use i2 or j2.')
  // At the very edge of the strip no hole is left beside it.
  assert.equal(pinSays(en, found, { ...pico, v: 4 }, 'a4').title, 'GP2 has no free hole beside the module.'); assert.equal(pinSays(en, found, { ...pico, v: 0 }, 'j4').title, '3V3_EN has no free hole beside the module.')
  // Holes with something in them are not offered. Where the photo shows none that is free, they all are: what covers them
  // there can be a shadow or a wire on its way to somewhere else, so somebody has to look.
  assert.equal(pinSays(en, found, xiao, 'j8', { holes: ['h8', 'j8'] }).title, 'For 5V, use h8 or j8.'); assert.equal(pinSays(en, found, pico, 'c4', { holes: ['a4'] }).title, 'For GP2, use a4.'); assert.equal(pinSays(zh, found, pico, 'c4', { holes: ['b4'] }).title, '接 GP2 的线，插 b4。')
  const unclear = { holes: ['b4', 'a4'], unclear: true }; assert.equal(pinSays(en, found, pico, 'c4', unclear).title, 'For GP2, use a4 or b4.'); assert.match(pinSays(en, found, pico, 'c4', unclear).hint, / Check on your board that it is free\.$/); assert.match(pinSays(zh, found, pico, 'c4', unclear).hint, /先看看那个孔是不是空着。$/); assert.doesNotMatch(pinSays(en, found, pico, 'c4').hint, /free/)
  assert.equal(pinSays(en, found, { ...pico, v: 4 }, 'a4', { holes: ['a4'] }).title, 'GP2 has no free hole beside the module.')
  // A strip without a pin has nothing to say here.
  assert.equal(pinSays(en, found, pico, 'a25'), null); assert.equal(pinSays(en, found, pico, 'T+4'), null)
})

test('what a pin is for, as its maker says', () => {
  const hint = (seat, name, t = en) => pinSays(t, found, seat, pinsOf(seat).find(p => p.name === name).hole).hint
  assert.match(hint(pico, 'GP15'), /^In your code it is 15\./); assert.equal(hint(pico, 'GND'), 'This is minus.'); assert.equal(hint(pico, '3V3'), 'This is plus, 3.3 volts.'); assert.match(hint(pico, 'VBUS'), /5 volts from the USB cable/); assert.match(hint(pico, 'RUN'), /restarts/); assert.match(hint(pico, 'GP26'), /is 26\. It can also measure/)
  // What is joined to these may bring 3.3 volts at most; a classic Nano works with 5.
  for (const [seat, name] of [[pico, 'GP15'], [pico, 'GP26'], [xiao, 'D1'], [xiao, 'D8']]) { assert.match(hint(seat, name), /3\.3 volts/); assert.match(hint(seat, name, zh), /3\.3 V/) } for (const t of [en, zh]) assert.ok(!hint(nano, 'D3', t).includes('3.3'))
  // A battery goes into the one or the other, but 9 volts only into the Nano.
  assert.match(hint(pico, 'VSYS'), /plus of a battery.*1\.8 to 5\.5 volts/); assert.match(hint(pico, 'VSYS', zh), /电池的正极.*1\.8 到 5\.5 V/); assert.match(hint(nano, 'VIN'), /plus of a battery.*7 to 12 volts/); assert.match(hint(nano, 'VIN', zh), /电池的正极.*7 到 12 V/)
  // Seeed: what is joined to D0, D8 or D9 of an ESP32-C3 while it starts can keep it from starting.
  for (const name of ['D0', 'D8', 'D9']) assert.match(hint(xiao, name), /ESP32-C3/); for (const name of ['D1', 'D5', 'D7', 'D10']) assert.ok(hint(xiao, name).startsWith(`In your code it is ${name}.`))
  assert.equal(hint(nano, 'D13'), 'In your code it is 13.'); assert.equal(hint(nano, 'A0'), 'In your code it is A0.'); for (const name of ['A6', 'A7']) assert.match(hint(nano, name), /only measure/); for (const name of ['TX1', 'RX0']) assert.match(hint(nano, name), /USB/)
})

test('a pin that is to stay empty is not offered in large letters', () => {
  // Joined to GND, 3V3_EN takes the power from the chip: nobody should find that out by chance.
  const say = (seat, name, t) => pinSays(t, found, seat, pinsOf(seat).find(p => p.name === name).hole), off = say(pico, '3V3_EN', en); assert.equal(off.title, 'Leave i4 and j4 empty.'); assert.match(off.hint, /3V3_EN/); assert.equal(say(pico, '3V3_EN', zh).title, 'i4 和 j4 先空着。')
  assert.equal(say(pico, 'ADC_VREF', en).title, 'Leave i6 and j6 empty.'); assert.equal(say(nano, 'AREF', en).title, 'Leave a4, b4 and c4 empty.'); for (const t of [en, zh]) { assert.match(say(pico, 'ADC_VREF', t).hint, /ADC_VREF/); assert.match(say(nano, 'AREF', t).hint, /AREF/) }
  // Also when something is in them already: then it is to be taken out.
  const taken = pinSays(en, found, pico, 'j4', { holes: ['j4'], unclear: true }); assert.equal(taken.title, 'Leave i4 and j4 empty.'); assert.doesNotMatch(taken.hint, /clearly/)
})

test('every pin of every module has its words in both languages, and they fit', () => {
  for (const t of [en, zh]) for (const seat of [pico, xiao, nano]) for (const { name, hole } of pinsOf(seat)) {
    const { title, hint } = pinSays(t, found, seat, hole); assert.ok(title.includes(name) || hint.includes(name), name); for (const text of [title, hint]) assert.ok(text && !text.includes('breadboard.') && !/[{}]/.test(text), `${t.lang} ${name}: ${text}`); assert.ok(hint.length < 120, hint)
  }
})

test('the first and the last pin tell where the module stands, so that it can be counted on the board', () => {
  assert.equal(seatSays(en, found, pico), 'GP0 is in row 1, GP15 in row 20.'); assert.equal(seatSays(zh, found, { ...pico, u: 29, dir: -1 }), 'GP0 在第 30 排，GP15 在第 11 排。'); assert.equal(seatSays(en, found, xiao), 'D0 is in row 8, D6 in row 14.')
  assert.deepEqual(Object.keys(MODULES), ['pico', 'xiao', 'nano'])
})

test('which pin is meant can be seen on the board itself, whatever the photo shows', () => {
  // The names on the photo can stand one pin off. Then the amber one is not the pin that is asked about.
  for (const seat of [pico, xiao, nano]) { assert.match(startSays(en, found, seat).hint, /With the USB socket up, it is the top left pin/); assert.match(startSays(zh, found, seat).hint, /USB 口朝上时，它是左上角那只脚/) }
})

test('the row that the photo shows is asked about and not claimed', () => {
  const { title, hint } = startSays(en, found, pico); assert.equal(title, 'Which row is GP0 in?'); assert.match(hint, /looks like row 1\b/); assert.match(hint, /can be one off/); assert.match(hint, /your board/); assert.match(startSays(zh, found, xiao).title, /D0 在第几排/); assert.match(startSays(zh, found, xiao).hint, /像第 8 排.*差一排/)
  assert.equal(rowSays(en, found, pico), 'Row 1'); assert.equal(rowSays(zh, found, { ...pico, u: 4 }), '第 5 排')
  // By the numbers printed beside that pin; some boards have a row before number 0.
  const late = { ...found, print: { by: -2, flipped: false, side: null } }; assert.equal(rowSays(en, late, { ...pico, u: 1 }), 'Row 0'); assert.equal(rowSays(en, late, pico), 'The row before 0'); assert.equal(rowSays(zh, late, pico), '0 前面那排'); assert.match(startSays(en, late, pico).hint, /looks like the row before 0/)
})

test('on a board with two sets of numbers either number of a row will do', () => {
  // Beside the pin stands the one or the other, depending on the side it is on.
  assert.equal(rowSays(en, twice, pico), 'Row 1 (30)'); assert.equal(rowSays(zh, twice, { ...pico, u: 4 }), '第 5 排（26）'); assert.match(startSays(en, twice, pico).hint, /looks like row 1\b.* In brackets: /); assert.match(startSays(zh, twice, pico).hint, /像第 1 排.*括号/); assert.doesNotMatch(startSays(en, found, pico).hint, /In brackets/)
  // And the holes have two names, in the same order.
  assert.match(pinSays(en, twice, pico, 'c4').hint, / Read from the board's other end: b27 and a27\.$/); assert.match(pinSays(zh, twice, xiao, 'j8').hint, /从板子另一头看，是 j23、i23 和 h23。$/); assert.match(pinSays(en, twice, pico, 'c4', { holes: ['a4'] }).hint, /other end: a27\.$/); assert.doesNotMatch(pinSays(en, found, pico, 'c4').hint, /other end/)
})

test('on a board without numbers the rows are counted from the end that the picture marks', () => {
  for (const t of [en, zh]) { const { hint } = startSays(t, found, pico, true); assert.match(hint, t === en ? / Count the rows from the end marked 1: it looks like/ : /从标着 1 的那头数排号。照片上看像/); assert.match(hint, t === en ? /looks like row 1\b/ : /像第 1 排/) }
})

test('where the photo does not show which end the socket is at, somebody has to say so', () => {
  // A module looks much the same from both ends, and the wrong one would put the 5 volts where GP15 is thought to be.
  for (const t of [en, zh]) { const { title, hint, yes, no } = beginSays(t); for (const text of [title, hint, yes, no]) assert.ok(text && !text.includes('breadboard.')); assert.match(title, /USB/); assert.ok(title.endsWith(t === en ? '?' : '？')) }
})
