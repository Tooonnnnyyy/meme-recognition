import test from 'node:test'
import assert from 'node:assert/strict'
import { FAULTS, builtWrong, newFault } from '../src/breadboard/core/faults.js'
import { lesson } from '../src/breadboard/core/lessons.js'
import { applyFix, diagnose } from '../src/breadboard/core/diagnose.js'
import { simulate } from '../src/breadboard/core/circuit.js'

test('every fault breaks its circuit, and following the advice repairs it', () => {
  assert.ok(FAULTS.length >= 10)
  for (const f of FAULTS) {
    let parts = builtWrong(f), seen = diagnose(lesson(f.lesson), parts)
    assert.equal(seen.works, false, f.id); assert.equal(seen.fix.reason, f.reason, `${f.id}: ${JSON.stringify(seen.fix)}`)
    for (let k = 0; k < 3 && !seen.works; k++) { parts = applyFix(parts, seen.fix); seen = diagnose(lesson(f.lesson), parts) }
    assert.equal(seen.works, true, `${f.id} stays broken`)
  }
})

test('a fault moves real parts by the length of their real legs', () => {
  for (const f of FAULTS) assert.deepEqual(new Set(builtWrong(f).flatMap(p => p.ends)).size, builtWrong(f).flatMap(p => p.ends).length, `${f.id}: two legs in one hole`)
})

test('the faults differ, and no fault damages a real lamp', () => {
  assert.equal(new Set(FAULTS.map(f => f.id)).size, FAULTS.length)
  for (const f of FAULTS) for (const c of lesson(f.lesson).checks) {
    const r = simulate({ parts: builtWrong(f), high: c.high || [], pressed: c.pressed || [] })
    assert.equal(r.short, false, f.id); for (const l of Object.values(r.lamps)) assert.notEqual(l.state, 'overloaded', f.id)
  }
})

test('endless faults come from a number, are broken, and can be repaired', () => {
  const seen = new Set()
  for (let n = 1; n <= 60; n++) {
    const f = newFault(n); assert.deepEqual(newFault(n), f); seen.add(JSON.stringify([f.lesson, f.change]))
    let parts = builtWrong(f), d = diagnose(lesson(f.lesson), parts); assert.equal(d.works, false, JSON.stringify(f))
    for (let k = 0; k < 4 && !d.works && d.fix; k++) { parts = applyFix(parts, d.fix); d = diagnose(lesson(f.lesson), parts) }
    assert.equal(d.works, true, JSON.stringify(f))
  }
  assert.ok(seen.size > 40, `${seen.size} different ones`)
})
