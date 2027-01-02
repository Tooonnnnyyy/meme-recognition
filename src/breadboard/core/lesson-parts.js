// What a person marked on a photo of a one-lamp lesson, in the form the diagnosis works with.
const pinOf = pin => (pin ? `pin:${pin}` : null)

// The six legs, in the order the current meets them, and the part and end each one is.
export const ENDS = ['signal', 'resistor-1', 'resistor-2', 'long', 'short', 'ground']
export const PLACE = { signal: ['wire-1', 1], 'resistor-1': ['resistor', 0], 'resistor-2': ['resistor', 1], long: ['lamp', 0], short: ['lamp', 1], ground: ['wire-2', 1] }

// said.lamp.long: the hole of the long leg, or null when nobody can tell.
export function lessonParts({ resistor, lamp, wires }) {
  const [a, b] = lamp.ends, long = lamp.long ?? a
  return [
    ...wires.map((w, k) => ({ id: `wire-${k + 1}`, type: 'wire', ends: [pinOf(w.pin), w.hole] })),
    { id: 'resistor', type: 'resistor', ohms: 220, ends: [...resistor.ends] },
    { id: 'lamp', type: 'led', color: null, ends: long === a ? [a, b] : [b, a], ...(lamp.long ? {} : { directionKnown: false }) },
  ]
}

// A hole per leg, as the parts of the circuit.
export const partsOf = (marks, legsKnown = true) => lessonParts({ resistor: { ends: [marks['resistor-1'], marks['resistor-2']] }, lamp: { ends: [marks.long, marks.short], long: legsKnown ? marks.long : null }, wires: [{ hole: marks.signal, pin: '13' }, { hole: marks.ground, pin: 'GND' }] })
