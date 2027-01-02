// The two photos on the first screen: one real picture, and a copy in which one leg of
// the resistor sits one hole further. What happens in each is worked out by the same
// engine that checks a visitor's board, not written down here.
import { diagnose } from '../core/diagnose.js'
import { lessonParts } from '../core/lesson-parts.js'
import { lesson } from '../core/lessons.js'
import { storyOn } from './story.js'

const LINES = { 'wire-1': 'in', 'wire-2': 'out', lamp: 'lamp', resistor: 'resistor' }
export const FRONT = {
  parts: moved => ({ resistor: { ends: ['e26', moved ? 'f27' : 'f26'] }, lamp: { ends: ['j26', 'j25'], long: 'j26' }, wires: [{ hole: 'a26', pin: '13' }, { hole: 'f25', pin: 'GND' }] }),
  // What has to stay in view, in pixels of the picture: the legs, and a free row below them. In
  // a narrow window the lamp on the right counts more than the wire on the left.
  keep: { x: 150, y: 266, w: 1250, h: 715, hold: 'right' },
}

export const rowOnly = hole => hole.slice(1)
export const frontAnswer = (front, moved) => diagnose(lesson('first-light'), lessonParts(FRONT.parts(moved)), { boardId: front.boardId })
// Where the wires, the resistor and the lamp run in the picture.
export const frontWays = (front, moved) => ({ lamp: front.lamp, lineOf: (part, from) => { const points = front.lines[part.id === 'resistor' && moved ? 'moved' : LINES[part.id]], first = { in: 'pin:13', resistor: 'e26', lamp: 'j26', out: 'f25' }[LINES[part.id]]; return from === first ? points : [...points].reverse() } })

export function frontStory(lens, front, moved) {
  return storyOn(lens, front.boardId, frontAnswer(front, moved), { ...frontWays(front, moved), nameOf: rowOnly, names: moved ? null : [{ text: rowOnly('f26'), at: lens.at(lens.place('f26')[0], 5.42, 0.3) }], behind: { 'wire-2': front.behind?.out } })
}
