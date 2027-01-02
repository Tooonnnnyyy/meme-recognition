import test from 'node:test'
import assert from 'node:assert/strict'
import { lessonParts } from '../src/breadboard/core/lesson-parts.js'
import { lesson } from '../src/breadboard/core/lessons.js'
import { diagnose } from '../src/breadboard/core/diagnose.js'

const one = lesson('first-light')

test('what a person confirmed is checked as it is', () => {
  const said = { resistor: { ends: ['e26', 'f27'] }, lamp: { ends: ['j26', 'j25'], long: 'j26' }, wires: [{ hole: 'a26', pin: '13' }, { hole: 'f25', pin: 'GND' }] }
  const bad = diagnose(one, lessonParts(said), { boardId: 'full' }); assert.equal(bad.works, false); assert.equal(bad.fix.kind, 'move')
  const after = diagnose(one, lessonParts({ ...said, resistor: { ends: ['e26', 'f26'] } }), { boardId: 'full' }); assert.equal(after.works, true)
  const turned = diagnose(one, lessonParts({ ...said, resistor: { ends: ['e26', 'f26'] }, lamp: { ends: ['j26', 'j25'], long: 'j25' } }), { boardId: 'full' }); assert.equal(turned.works, false); assert.equal(turned.fix.kind, 'turn')
  const unknown = diagnose(one, lessonParts({ ...said, resistor: { ends: ['e26', 'f26'] }, lamp: { ends: ['j26', 'j25'], long: null } }), { boardId: 'full' }); assert.equal(unknown.works, true)
})
