import test from 'node:test'
import assert from 'node:assert/strict'
import { translator } from '../src/i18n/index.js'
import * as words from '../src/breadboard/words.js'

const { askHint, askTitle, assumed, alsoCalled, bareName, begun, eitherOf, fromTo, holeName, holeTag, lengthOf, lookSays, mustBeLong, phrases, placeName, stopsSay, takenBy, together, whyWrong } = words

test('sentences follow each other with a space in English and without one in Chinese', () => {
  assert.equal(together({ lang: 'en' }, 'One.', false, 'Two.'), 'One. Two.'); assert.equal(together({ lang: 'zh' }, '一。', null, '二。'), '一。二。'); assert.equal(together({ lang: 'en' }, 'One.', undefined), 'One.')
})

const en = translator('en'), zh = translator('zh'), found = { boardId: 'full', columns: 63 }

test('a hole goes by what is printed on the board; a rail by its colour and its side', () => {
  assert.equal(holeName(en, found, 'f27'), 'f27'); assert.equal(holeName(en, found, 'B-12'), 'the blue rail beside column\u00a0a'); assert.equal(holeName(zh, found, 'T+3'), 'j\u00a0旁边红线那排孔'); assert.equal(holeTag(zh, found, 'T+3'), '红排'); assert.equal(holeTag(en, found, 'c4'), 'c4')
  const lying = { ...found, print: { by: -2, flipped: true, side: null } }; assert.equal(holeName(en, lying, 'a12'), 'j10'); assert.equal(holeName(en, lying, 'B-12'), 'the blue rail beside column\u00a0j'); assert.equal(holeName(en, null, 'c4'), 'c4')
})

test('where the printed lines beside a rail tell nothing, it goes by its place and not by a guessed colour', () => {
  const plain = { ...found, seen: { rails: { top: { plus: 'near', sign: 'guessed' }, bottom: { plus: 'far', sign: 'seen' } } } }, lying = { ...plain, print: { by: 0, flipped: true, side: null } }
  assert.equal(holeName(en, plain, 'T+3'), 'the inner row of holes beside column\u00a0j'); assert.equal(holeName(zh, plain, 'T-3'), 'j\u00a0旁边靠外的那排孔'); assert.equal(holeTag(en, plain, 'T+3'), 'inner'); assert.equal(holeTag(zh, plain, 'T-3'), '外排')
  assert.equal(holeName(en, plain, 'B+3'), 'the red rail beside column\u00a0a'); assert.equal(holeName(en, lying, 'T-3'), 'the outer row of holes beside column\u00a0a'); assert.equal(holeName(en, lying, 'B+3'), 'the red rail beside column\u00a0j')
  assert.equal(fromTo(zh, 'shift', plain, { end: 'ground', from: 'T-3', to: 'a16' }, true), '把接 GND 的线从 j\u00a0旁边靠外的那排孔挪到 a16。'); assert.equal(assumed(en, plain, { end: 'ground', hole: 'T-3' }, true), 'You could not see the GND wire, so I assume it is in the outer row of holes beside column\u00a0j.')
  const fix = { reason: 'other-rail', from: 'T-3', to: 'T+5' }; assert.equal(whyWrong(en, fix, [], plain), 'These two places are not joined under the plastic.'); assert.equal(whyWrong(en, { ...fix, from: 'B-3', to: 'B+5' }, [], plain), 'The red line and the blue line are two separate rails.')
})

test('a row that lies before the printed 0 has no number of its own, so its holes go by the one beside them', () => {
  const zero = { ...found, print: { by: -2, flipped: false, side: null } }; assert.equal(holeName(en, zero, 'a2'), 'a0'); assert.equal(holeName(en, zero, 'a1'), 'the hole before a0'); assert.equal(holeName(zh, zero, 'f1'), 'f0 前面那个孔')
  assert.equal(holeTag(en, zero, 'a1'), 'before a0'); assert.equal(holeTag(zh, zero, 'a1'), 'a0 前'); assert.equal(fromTo(en, 'shift', zero, { end: 'short', from: 'a1', to: 'a3' }, true), 'Move the short leg of the LED from the hole before a0 to a1.')
  assert.equal(fromTo(zh, 'shift', zero, { end: 'short', from: 'a3', to: 'a1' }, true), '把灯的短脚从 a1 挪到 a0 前面那个孔。')
})

test('what to move where reads well in both languages, also between two rails', () => {
  assert.equal(fromTo(zh, 'shift', found, { end: 'short', from: 'c14', to: 'c15' }, true), '把灯的短脚从 c14 挪到 c15。'); assert.equal(fromTo(zh, 'shift', found, { end: 'ground', from: 'T-3', to: 'B-3' }, true), '把接 GND 的线从 j\u00a0旁边蓝线那排孔挪到 a\u00a0旁边蓝线那排孔。')
  assert.equal(fromTo(en, 'shift', found, { end: 'short', from: 'c14', to: 'c15' }, false), 'Move this leg of the LED from c14 to c15.')
  // Two rails side by side: where they are is said once.
  const beside = { end: 'ground', from: 'B-3', to: 'B+3' }; assert.equal(fromTo(en, 'shift', found, beside, true), 'Move the GND wire from the blue rail to the red rail beside column\u00a0a.'); assert.equal(fromTo(zh, 'shift', found, beside, true), '把接 GND 的线从蓝线那排孔挪到 a\u00a0旁边红线那排孔。')
  const plain = { ...found, seen: { rails: { top: null, bottom: { sign: 'guessed', plus: 'near' } } } }; assert.equal(fromTo(en, 'did', plain, beside, true), 'move the GND wire from the outer row of holes to the inner row of holes beside column\u00a0a')
})

test('a move along a rail that is cut in the middle says which piece is meant', () => {
  const cut = { boardId: 'split', columns: 63 }, move = { end: 'ground', from: 'T-30', to: 'T-25' }
  assert.equal(fromTo(zh, 'shift', cut, move, true), '把接 GND 的线挪到 j\u00a0旁边蓝线那排孔的另外半段。'); assert.equal(fromTo(en, 'shift', cut, move, true), 'Move the GND wire to the other half of the blue rail beside column\u00a0j.')
})

test('the length of a heading counts Chinese characters as twice as wide as Latin ones', () => {
  assert.equal(lengthOf('把电阻的脚'), 5); assert.equal(lengthOf('Move'), 2); assert.equal(lengthOf('从 f27'), 3)
})

test('sentences about a place on a rail have their spaces in the right spots', () => {
  assert.equal(assumed(zh, found, { end: 'ground', hole: 'B-12' }, true), '您看不见接 GND 的线，这里先假设它插在 a\u00a0旁边蓝线那排孔里。'); assert.equal(assumed(zh, found, { end: 'long', hole: 'f27' }, true), '您看不见灯的长脚，这里先假设它插在 f27 这一排。')
  assert.match(mustBeLong(zh, found, 'B-12'), /^插在 a\u00a0旁边蓝线那排孔的，必须是灯的长脚。/); assert.match(mustBeLong(zh, found, 'f27'), /^插在 f27 的，/); assert.match(mustBeLong(en, found, 'f27'), /^The leg in f27 has to be the long one\./)
  assert.equal(takenBy(zh, found, { hole: 'B-12', by: 'short' }, true), 'a\u00a0旁边蓝线那排孔刚刚标成了灯的短脚，所以这只脚要重新标。'); assert.match(takenBy(en, found, { hole: 'f27', by: 'long' }, true), /^f27 is now marked as the long leg/)
})

test('the practice page names a rail as the other page does, not by our own number for it', () => {
  const at = hole => ({ key: 'stops.at', hole }); assert.equal(stopsSay(zh, at('B-5')), '电流走到 a\u00a0旁边蓝线那排孔就断了。'); assert.equal(stopsSay(en, at('T+12')), 'The current gets to the red rail beside column\u00a0j and stops.')
  assert.equal(stopsSay(zh, at('a12')), '电流走到 a12 就断了。'); assert.equal(stopsSay(zh, { key: 'stops.start', pin: '13' }), '13 号引脚通电了，可是没有线插在上面。')
})

test('pins read well inside a sentence in both languages', () => {
  const wire = [{ id: 'w', type: 'wire', ends: ['pin:GND', 'a12'] }], fix = { part: 'w', reason: 'wrong-pin', from: 'pin:GND', to: 'pin:13' }
  assert.equal(whyWrong(zh, fix, wire), '代码控制的是 13 号引脚，这根线插在 GND 引脚。'); assert.equal(whyWrong(en, fix, wire), 'The code switches pin 13. This wire sits in GND.'); assert.equal(zh('breadboard.works.round', { start: placeName(zh, 'pin:13') }), '电流从 13 号引脚出发，穿过每个零件，回到 GND。')
})

test('a line that begins with a hole keeps its small letter, every other English one begins with a large one', () => {
  const zero = { ...found, print: { by: -2, flipped: false, side: null } }
  assert.equal(eitherOf(en, found, 'f26', 'f27'), 'f26 or f27?'); assert.equal(eitherOf(en, zero, 'a1', 'a2'), 'The hole before a0 or a0?'); assert.equal(eitherOf(en, found, 'T+3', 'T-3'), 'The red rail beside column\u00a0j or the blue rail beside column\u00a0j?'); assert.equal(eitherOf(zh, zero, 'a1', 'a2'), 'a0 前面那个孔还是 a0？')
  assert.equal(begun(en, holeName(en, found, 'B-3')), 'The blue rail beside column\u00a0a')
  assert.match(takenBy(en, found, { hole: 'B-12', by: 'short' }, true), /^The blue rail beside column\u00a0a is now marked as /); assert.match(takenBy(en, found, { hole: 'f27', by: 'long' }, true), /^f27 is now marked as /)
  const side = (from, to, seen) => whyWrong(en, { part: 'x', reason: 'next-column', from, to }, [], seen); assert.match(side('a1', 'a2', zero), /^The hole before a0 and a0 are neighbours/); assert.match(side('f27', 'f26', found), /^f27 and f26 are neighbours/)
})

test('the name of a rail cannot be taken for a wire, and its letter never stands alone at the end of a line', () => {
  for (const id of ['T+3', 'T-3', 'B+3', 'B-3']) { assert.match(holeName(zh, found, id), /^[ja]\u00a0旁边[红蓝]线那排孔$/); assert.doesNotMatch(holeTag(zh, found, id), /线/); assert.match(holeName(en, found, id), /column\u00a0[ja]$/) }
})

test('where the sentence above has just said which rail it is, a button does not say it again', () => {
  assert.equal(bareName(en, found, 'B-12'), 'the blue rail'); assert.equal(bareName(zh, found, 'T+1'), '红线那排孔'); assert.equal(bareName(en, found, 'f27'), 'f27'); assert.equal(bareName(en, { ...found, seen: { rails: { top: { sign: 'guessed', plus: 'near' } } } }, 'T+3'), 'the inner row of holes')
})

test('who says that the leg is not in that hole is asked for the right one, not offered the same again', () => {
  const ask = (t, more) => askHint(t, found, { end: 'resistor-2', ...more }, true)
  assert.equal(ask(en, { denied: true }), 'Click the hole where it really is.'); assert.equal(ask(en, { denied: true, finger: true }), 'Tap the hole where it really is.'); assert.equal(ask(zh, { denied: true }), '请点它真正插的那个孔。')
  assert.equal(askTitle(en, { end: 'resistor-2', denied: true }, true), 'So where is the resistor leg?'); assert.equal(askTitle(zh, { end: 'ground', denied: true }, true), '那接 GND 的线插在哪个孔？'); assert.equal(askTitle(en, { end: 'resistor-2' }, true), en('breadboard.end.resistor-2')); assert.equal(askTitle(en, { end: 'short' }, false), en('breadboard.end.any-short'))
  // What matters more goes first, and without any of it the hint of the question stands there.
  assert.equal(ask(en, { denied: true, missed: true }), en('breadboard.missed')); assert.equal(ask(en, { denied: true, finger: true, aimed: { hole: 'f27' } }), en('breadboard.sure.hint')); assert.match(ask(en, { denied: true, robbed: { hole: 'f27', by: 'long' } }), /^f27 is now marked/); assert.equal(ask(en, {}), en('breadboard.end.resistor-2.hint'))
  assert.equal(askHint(en, found, { end: 'signal' }, true), `${en('breadboard.end.signal.hint')} ${en('breadboard.end.point')}`); assert.equal(askHint(en, found, { end: 'signal', finger: true }, true), en('breadboard.end.signal.hint')); assert.equal(askHint(en, found, { end: 'long' }, false), en('breadboard.end.any-long.hint'))
})

test('a leg that nobody could see: its row has a frame round it, a rail is called by its name', () => {
  const row = lookSays(en, found, 'c15'), rail = lookSays(en, found, 'B+9'), half = lookSays(en, { boardId: 'split', columns: 63 }, 'B+9')
  assert.match(row.detail, /^The other legs are right\. .*dashed yellow frame\.$/); assert.match(rail.detail, /has to be in the red rail beside column\u00a0a\. Any hole along it will do\.$/); assert.doesNotMatch(rail.detail, /frame/); assert.match(half.detail, /half with the yellow ring/)
  assert.match(lookSays(en, found, 'c15', true).detail, /^After that the other legs are right\./)
  assert.equal(lookSays(zh, found, 'c15').yes, '就在黄框里'); assert.equal(lookSays(zh, found, 'B+9').detail, '其他几只脚都插对了。看不见的这只脚，要插在 a\u00a0旁边红线那排孔里，哪个孔都行。'); assert.doesNotMatch(lookSays(zh, found, 'B+9').yes, /框/)
})

test('a board with two sets of numbers has two names for every hole, and whoever is to move a leg is told both', () => {
  const twice = { ...found, print: { by: -2, flipped: true, side: 'top', sum: 60 } }; assert.equal(holeName(en, twice, 'a12'), 'j10')
  assert.equal(alsoCalled(en, twice, ['a12', 'a13']), 'Read from the board\'s other end: a50 and a49.'); assert.equal(alsoCalled(zh, twice, ['a12', 'a13']), '从板子另一头看，是 a50 和 a49。')
  // A rail has no number.
  assert.equal(alsoCalled(en, twice, ['B-3', 'e12']), 'Read from the board\'s other end: e50.'); assert.equal(alsoCalled(zh, twice, [undefined, 'e12']), '从板子另一头看，是 e50。'); assert.ok(!alsoCalled(en, twice, ['B-3', 'T+4']))
  // With one set there is nothing to say.
  for (const one of [found, { ...found, print: { by: -2, flipped: false, side: null } }]) assert.ok(!alsoCalled(en, one, ['a12', 'a13']))
})

test('a Chinese headline breaks between words, never before a full stop and never inside USB 口', () => {
  const zhTexts = ['点一下最靠近 USB\u00a0口的角上那只引脚。', '再点同一侧的最后一只脚。', '去看一眼接 GND 的线。', '接 GP15 的线，插 a20 或 b20。', 'USB\u00a0口是在这一头吗？', '把电阻的脚从 h23 挪到 f24。']
  for (const text of zhTexts) {
    const all = phrases(text), plain = s => s.replaceAll('\u00a0', ' '); assert.equal(plain(all.join('')), plain(text)); assert.ok(all.length > 2, all.join('|')); assert.ok(!all.join('').includes(' '), 'a browser may end a line at a space')
    for (const part of all) { assert.ok(!/^[。，、？！：；）”的了吗呢吧着]/.test(part), `${part} begins a line in ${all.join('|')}`); assert.ok(!/USB\u00a0?$/.test(part), all.join('|')); assert.ok(!/[（“]$/.test(part)) }
  }
  assert.ok(phrases('再点同一侧的最后一只脚。').includes('最后')); assert.deepEqual(phrases('Move the resistor leg.'), ['Move the resistor leg.'])
})
