// What a person marked on a photo of a one-lamp lesson, in the form the diagnosis works with.
const pinOf = pin => (pin ? `pin:${pin}` : null)

// said.lamp.long: the hole of the long leg, or null when nobody can tell.
export function lessonParts({ resistor, lamp, wires }) {
  const [a, b] = lamp.ends, long = lamp.long ?? a
  return [
    ...wires.map((w, k) => ({ id: `wire-${k + 1}`, type: 'wire', ends: [pinOf(w.pin), w.hole] })),
    { id: 'resistor', type: 'resistor', ohms: 220, ends: [...resistor.ends] },
    { id: 'lamp', type: 'led', color: null, ends: long === a ? [a, b] : [b, a], ...(lamp.long ? {} : { directionKnown: false }) },
  ]
}
