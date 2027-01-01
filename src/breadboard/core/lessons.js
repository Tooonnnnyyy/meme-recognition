// Beginner circuits from a first Arduino workshop. `parts` is one good way to build
// each circuit; any other placement that behaves the same is just as right.
// `checks` says what must happen: with these pins high and these buttons pressed,
// exactly these lamps are lit.
const wire = (id, color, a, b) => ({ id, type: 'wire', color, ends: [a, b] })
const resistor = (id, a, b) => ({ id, type: 'resistor', ohms: 220, ends: [a, b] })
const lamp = (id, color, longLeg, shortLeg) => ({ id, type: 'led', color, ends: [longLeg, shortLeg] })

export const LESSONS = [
  {
    id: 'first-light',
    parts: [
      wire('signal', 'yellow', 'pin:13', 'a5'),
      resistor('resistor', 'c5', 'c10'),
      lamp('lamp', 'red', 'e10', 'e11'),
      wire('ground', 'black', 'a11', 'pin:GND'),
    ],
    checks: [{ high: ['13'], lit: ['lamp'] }, { high: [], lit: [] }],
  },
  {
    id: 'traffic-light',
    parts: [
      wire('ground', 'black', 'pin:GND', 'B-25'),
      wire('red-signal', 'red', 'pin:13', 'a4'),
      lamp('red-lamp', 'red', 'd4', 'd5'),
      resistor('red-resistor', 'b5', 'B-5'),
      wire('yellow-signal', 'yellow', 'pin:12', 'a12'),
      lamp('yellow-lamp', 'yellow', 'd12', 'd13'),
      resistor('yellow-resistor', 'b13', 'B-12'),
      wire('green-signal', 'green', 'pin:11', 'a20'),
      lamp('green-lamp', 'green', 'd20', 'd21'),
      resistor('green-resistor', 'b21', 'B-18'),
    ],
    checks: [
      { high: ['13'], lit: ['red-lamp'] },
      { high: ['12'], lit: ['yellow-lamp'] },
      { high: ['11'], lit: ['green-lamp'] },
    ],
  },
  {
    id: 'button',
    parts: [
      wire('power', 'red', 'pin:5V', 'B+1'),
      wire('ground', 'black', 'pin:GND', 'B-2'),
      { id: 'button', type: 'button', ends: ['f10', 'e10', 'f12', 'e12'] },
      wire('feed', 'orange', 'B+8', 'a10'),
      resistor('resistor', 'c12', 'c17'),
      lamp('lamp', 'blue', 'e17', 'e18'),
      wire('back', 'black', 'a18', 'B-16'),
    ],
    checks: [{ high: [], pressed: ['button'], lit: ['lamp'] }, { high: [], pressed: [], lit: [] }],
  },
]

export const lesson = id => LESSONS.find(l => l.id === id)
