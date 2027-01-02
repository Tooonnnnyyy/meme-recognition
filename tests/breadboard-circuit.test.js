import test from 'node:test'
import assert from 'node:assert/strict'
import { simulate } from '../src/breadboard/core/circuit.js'

const wire = (id, a, b) => ({ id, type: 'wire', ends: [a, b] })
const resistor = (id, a, b, ohms = 220) => ({ id, type: 'resistor', ends: [a, b], ohms })
const led = (id, plus, minus, color = 'red') => ({ id, type: 'led', ends: [plus, minus], color })
const blink = [wire('signal', 'pin:13', 'a5'), resistor('r', 'c5', 'c10'), led('led', 'e10', 'e11'), wire('ground', 'a11', 'pin:GND')]
const run = (parts, state = { high: ['13'] }) => simulate({ boardId: 'half', parts, ...state })

test('a lamp with a 220 ohm resistor on a high pin is lit at a safe current', () => {
  const { lamps } = run(blink)
  assert.equal(lamps.led.state, 'lit')
  assert.ok(lamps.led.milliamps > 8 && lamps.led.milliamps < 16, `${lamps.led.milliamps} mA`)
})

test('the lamp is dark while the pin is low', () => {
  assert.equal(run(blink, { high: [] }).lamps.led.state, 'dark')
})

test('a lamp plugged in backwards stays dark', () => {
  const parts = blink.map(p => (p.id === 'led' ? led('led', 'e11', 'e10') : p))
  assert.equal(run(parts).lamps.led.state, 'dark')
})

test('holes of one column are joined only within the same half of the board', () => {
  const sameHalf = [...blink.slice(0, 2), led('led', 'e10', 'e11'), wire('ground', 'b11', 'pin:GND')]
  const acrossChannel = [...blink.slice(0, 2), led('led', 'e10', 'e11'), wire('ground', 'f11', 'pin:GND')]
  assert.equal(run(sameHalf).lamps.led.state, 'lit')
  assert.equal(run(acrossChannel).lamps.led.state, 'dark')
})

test('both legs in one column means the current walks past the lamp', () => {
  const parts = [wire('signal', 'pin:13', 'a5'), resistor('r', 'c5', 'c10'), led('led', 'd10', 'e10'), wire('ground', 'a10', 'pin:GND')]
  const result = run(parts)
  assert.equal(result.lamps.led.state, 'dark')
  assert.deepEqual(result.bypassed, ['led'])
})

test('a lamp without a resistor is reported as overloaded', () => {
  const parts = [wire('signal', 'pin:5V', 'a10'), led('led', 'e10', 'e11'), wire('ground', 'a11', 'pin:GND')]
  assert.equal(run(parts, { high: [] }).lamps.led.state, 'overloaded')
})

test('5V joined straight to ground is a short circuit', () => {
  const parts = [wire('power', 'pin:5V', 'a3'), wire('ground', 'b3', 'pin:GND')]
  assert.equal(run(parts, { high: [] }).short, true)
  assert.equal(run(blink).short, false)
})

test('the long rails carry ground along the whole half-size board', () => {
  const parts = [wire('signal', 'pin:13', 'a5'), led('led', 'e5', 'e6'), resistor('r', 'a6', 'B-4'), wire('ground', 'B-25', 'pin:GND')]
  assert.equal(run(parts).lamps.led.state, 'lit')
})

test('a push button joins its two columns only while it is pressed', () => {
  const parts = [wire('power', 'pin:5V', 'a10'), { id: 'button', type: 'button', ends: ['f10', 'e10', 'f12', 'e12'] }, resistor('r', 'a12', 'a17'), led('led', 'c17', 'c18'), wire('ground', 'a18', 'pin:GND')]
  assert.equal(run(parts, { high: [], pressed: [] }).lamps.led.state, 'dark')
  assert.equal(run(parts, { high: [], pressed: ['button'] }).lamps.led.state, 'lit')
})

test('current is reported for every part so that the picture can show the flow', () => {
  const { currents } = run(blink)
  for (const id of ['signal', 'r', 'led', 'ground']) assert.ok(Math.abs(Math.abs(currents[id]) - currents.led) < 0.05, `${id} ${currents[id]}`)
  assert.ok(currents.signal > 0, 'flows from the first end to the second')
})

test('a part with an end in the air does nothing and breaks nothing', () => {
  const { lamps } = run([...blink, wire('loose', 'a20', null), led('spare', 'j1', null)])
  assert.equal(lamps.led.state, 'lit')
  assert.equal(lamps.spare.state, 'dark')
})

test('a lamp whose direction is unknown lights either way and says which leg is the long one', () => {
  for (const ends of [['e10', 'e11'], ['e11', 'e10']]) {
    const parts = blink.map(p => (p.id === 'led' ? { ...led('led', ...ends), directionKnown: false } : p))
    const { lamps, currents } = run(parts)
    assert.equal(lamps.led.state, 'lit')
    assert.equal(ends[currents.led > 0 ? 0 : 1], 'e10')
  }
})
