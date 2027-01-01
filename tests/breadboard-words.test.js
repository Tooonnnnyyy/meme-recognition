import test from 'node:test'
import assert from 'node:assert/strict'
import { together } from '../src/breadboard/words.js'

test('sentences follow each other with a space in English and without one in Chinese', () => {
  assert.equal(together({ lang: 'en' }, 'One.', false, 'Two.'), 'One. Two.'); assert.equal(together({ lang: 'zh' }, '一。', null, '二。'), '一。二。'); assert.equal(together({ lang: 'en' }, 'One.', undefined), 'One.')
})
