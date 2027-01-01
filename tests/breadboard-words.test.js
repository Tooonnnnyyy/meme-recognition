import test from 'node:test'
import assert from 'node:assert/strict'
import { translator } from '../src/i18n/index.js'
import { assumed, fromTo, holeName, holeTag, lengthOf, mustBeLong, takenBy, together } from '../src/breadboard/words.js'

test('sentences follow each other with a space in English and without one in Chinese', () => {
  assert.equal(together({ lang: 'en' }, 'One.', false, 'Two.'), 'One. Two.'); assert.equal(together({ lang: 'zh' }, '一。', null, '二。'), '一。二。'); assert.equal(together({ lang: 'en' }, 'One.', undefined), 'One.')
})

const en = translator('en'), zh = translator('zh'), found = { boardId: 'full', columns: 63 }

test('a hole goes by what is printed on the board; a rail by its colour and its side', () => {
  assert.equal(holeName(en, found, 'f27'), 'f27'); assert.equal(holeName(en, found, 'B-12'), 'the blue rail beside a'); assert.equal(holeName(zh, found, 'T+3'), 'j 旁边的红线'); assert.equal(holeTag(zh, found, 'T+3'), '红线'); assert.equal(holeTag(en, found, 'c4'), 'c4')
  const lying = { ...found, print: { by: -2, flipped: true, side: null } }; assert.equal(holeName(en, lying, 'a12'), 'j10'); assert.equal(holeName(en, lying, 'B-12'), 'the blue rail beside j'); assert.equal(holeName(en, null, 'c4'), 'c4')
})

test('what to move where reads well in both languages, also between two rails', () => {
  assert.equal(fromTo(zh, 'shift', found, { end: 'short', from: 'c14', to: 'c15' }, true), '把灯的短脚从 c14 挪到 c15。'); assert.equal(fromTo(zh, 'shift', found, { end: 'ground', from: 'T-3', to: 'B-3' }, true), '把回 GND 的线从 j 旁边的蓝线挪到 a 旁边的蓝线。')
  assert.equal(fromTo(en, 'shift', found, { end: 'short', from: 'c14', to: 'c15' }, false), 'Move this leg of the LED from c14 to c15.')
})

test('a move along a rail that is cut in the middle says which piece is meant', () => {
  const cut = { boardId: 'split', columns: 63 }, move = { end: 'ground', from: 'T-30', to: 'T-25' }
  assert.equal(fromTo(zh, 'shift', cut, move, true), '把回 GND 的线挪到 j 旁边的蓝线的另外半段。'); assert.equal(fromTo(en, 'shift', cut, move, true), 'Move the wire to GND to the other half of the blue rail beside j.')
})

test('the length of a heading counts Chinese characters as twice as wide as Latin ones', () => {
  assert.equal(lengthOf('把电阻的脚'), 5); assert.equal(lengthOf('Move'), 2); assert.equal(lengthOf('从 f27'), 3)
})

test('sentences about a place on a rail have their spaces in the right spots', () => {
  assert.equal(assumed(zh, found, { end: 'ground', hole: 'B-12' }, true), '回 GND 的线您没看见，这里先当它插在 a 旁边的蓝线上。'); assert.equal(assumed(zh, found, { end: 'long', hole: 'f27' }, true), '灯的长脚您没看见，这里先当它插在 f27 这一排。')
  assert.match(mustBeLong(zh, found, 'B-12'), /^插在 a 旁边的蓝线的，必须是灯的长脚。/); assert.match(mustBeLong(zh, found, 'f27'), /^插在 f27 的，/); assert.match(mustBeLong(en, found, 'f27'), /^The leg in f27 has to be the long one\./)
  assert.equal(takenBy(zh, found, { hole: 'B-12', by: 'short' }, true), 'a 旁边的蓝线刚刚标成了灯的短脚，所以这只脚要重新标。'); assert.match(takenBy(en, found, { hole: 'f27', by: 'long' }, true), /^f27 is now marked as the long leg/)
})
