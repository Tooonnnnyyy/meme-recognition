// Everything that is worked out from a photo before a person is asked anything.
import { decodeModel, readCells } from '../vision/reader.js'
import { sheetFeatures } from '../vision/sheets.js'
import { busyPart, edged, findInPhoto, foundBy } from './read.js'
import { alike, asPrinted, between, endsRight, offRail, resized } from './rows.js'
import { moduleIn } from './seat.js'
import { oddsOf } from './second.js'
import { readPrint } from '../vision/print.js'
import weights from '../vision/reader-model.json' with { type: 'json' }
import digits from '../vision/print-model.json' with { type: 'json' }

// frames: the same photo at two or three sizes, largest use first. Step by step, each ends with what it found out: plain
// data, and what of it can be handed over instead of copied.
// given: where the board is, when a person has shown it; then nothing is looked for.
export function* reading(frames, given = null) {
  const [frame] = frames; let found = given ? foundBy(given, true) : findInPhoto(k => frames[k], { sizes: frames.map((_, k) => k) }); if (!found) { yield [{ found: null }]; return }
  if (!given) { const first = numbered(found, frame); found = edged(first.found, frame); const { place, ...seen } = found.seen; yield [{ found: { seen, sure: found.sure }, named: first.named }] }
  const cut = found.cut(frame); yield [{ cut, busy: busyPart(cut, found.lens, found.seen) }, [cut.buffer]]
  const model = decodeModel(weights); yield [{ odds: oddsOf(frame, found, c => readCells(model, sheetFeatures(c), c.width, c.height)) }]
  yield [{ module: moduleIn(frame, found) }]
}
export const readPhoto = (frames, tell, given = null) => { for (const step of reading(frames, given)) tell(...step) }

// How the rows are numbered on the board itself: from here on every hole goes by that name.
// On a longer grid more numbers may come into view, so a second look can pay.
export function numbered(looked, frame) {
  const found = offRail(looked, frame)
  const model = decodeModel(digits), read = f => { const names = readPrint(model, frame, f.lens, f.boardId); return names && asPrinted(f, names, frame) }
  const first = read(found), fit = resized(first || found, frame, Boolean(first)), right = first ? fit : fit !== found && read(fit), last = right || fit
  // Two looks that begin at different rows agree after all when both find the same numbers at the same holes.
  const sure = last.sure || Boolean(right && found.others?.some(o => { const other = read(offRail(o, frame)); return other && [first, right].some(r => r && alike(r, other, frame)) }))
  return { found: { ...last, sure: sure && endsRight(last, frame) && !between(last, frame) }, named: Boolean(right) }
}
