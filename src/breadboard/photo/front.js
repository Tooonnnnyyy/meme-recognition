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
  // What has to stay in view, in pixels of the picture.
  keep: { x: 130, y: 250, w: 1240, h: 670 },
}

export function frontStory(lens, front, moved) {
  const d = diagnose(lesson('first-light'), lessonParts(FRONT.parts(moved)), { boardId: front.boardId }), groove = hole => lens.at(lens.place(hole)[0], 5.42, 0.3), row = (hole, tone) => ({ text: hole.slice(1), tone, at: groove(hole) })
  const lineOf = (part, from) => { const points = front.lines[part.id === 'resistor' && moved ? 'moved' : LINES[part.id]], first = { in: 'pin:13', resistor: 'e26', lamp: 'j26', out: 'f25' }[LINES[part.id]]; return from === first ? points : [...points].reverse() }
  return storyOn(lens, front.boardId, d, { lineOf, lamp: front.lamp, names: moved ? [row('f26', 'right'), row('f27', 'wrong')] : [row('f26')], behind: { 'wire-2': front.behind?.out } })
}
