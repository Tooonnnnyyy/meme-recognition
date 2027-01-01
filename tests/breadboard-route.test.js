import test from 'node:test'
import assert from 'node:assert/strict'
import { pageOf } from '../src/breadboard/route.js'

test('a plain name after # opens a page, and links from before still work', () => {
  for (const [hash, page] of [['', 'front'], ['#', 'front'], ['#/', 'front'], ['#check', 'check'], ['#/check', 'check'], ['#practice', 'practice'], ['#/practice', 'practice'], ['#something', 'front']]) assert.equal(pageOf(hash), page, hash)
})
