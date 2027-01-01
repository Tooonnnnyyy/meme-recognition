// Everything that is worked out from a photo before a person is asked anything.
import { decodeModel, readCells } from '../vision/reader.js'
import { sheetFeatures } from '../vision/sheets.js'
import { busyPart, findInPhoto, foundBy } from './read.js'
import { asPrinted, resized } from './rows.js'
import { oddsOf } from './second.js'
import { readPrint } from '../vision/print.js'
import weights from '../vision/reader-model.json' with { type: 'json' }
import digits from '../vision/print-model.json' with { type: 'json' }

// frames: the same photo at two or three sizes, largest use first. tell() gets plain data only.
// given: where the board is, when a person has shown it; then nothing is looked for.
export function readPhoto(frames, tell, given = null) {
  const [frame] = frames; let found = given ? foundBy(given, true) : findInPhoto(k => frames[k], { sizes: frames.map((_, k) => k) }); if (!found) { tell({ found: null }); return }
  if (!given) { const first = numbered(found, frame); found = first.found; const { place, ...seen } = found.seen; tell({ found: { seen, sure: found.sure }, named: first.named }) }
  const cut = found.cut(frame); tell({ cut, busy: busyPart(cut, found.lens, found.seen) }, [cut.buffer])
  const model = decodeModel(weights); tell({ odds: oddsOf(frame, found, c => readCells(model, sheetFeatures(c), c.width, c.height)) })
}

// How the rows are numbered on the board itself: from here on every hole goes by that name.
// On a longer grid more numbers may come into view, so a second look can pay.
export function numbered(found, frame) {
  const model = decodeModel(digits), read = f => readPrint(model, frame, f.lens, f.boardId); let names = read(found), now = names ? asPrinted(found, names) : found; const fit = resized(now, frame, Boolean(names))
  if (!names && fit !== now) { names = read(fit); now = names ? asPrinted(fit, names) : fit } else now = fit
  return { found: now, named: Boolean(names) }
}
