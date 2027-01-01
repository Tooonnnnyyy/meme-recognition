// Everything that is worked out from a photo before a person is asked anything.
import { decodeModel, readCells } from '../vision/reader.js'
import { sheetFeatures } from '../vision/sheets.js'
import { busyPart, findInPhoto, foundBy } from './read.js'
import { oddsOf } from './second.js'
import weights from '../vision/reader-model.json'

// frames: the same photo at two or three sizes, largest use first. tell() gets plain data only.
// given: where the board is, when a person has shown it; then nothing is looked for.
export function readPhoto(frames, tell, given = null) {
  const found = given ? foundBy(given, true) : findInPhoto(k => frames[k], { sizes: frames.map((_, k) => k) }); if (!found) { tell({ found: null }); return }
  const { place, ...seen } = found.seen; if (!given) tell({ found: { seen, sure: found.sure } })
  const cut = found.cut(frames[0]); tell({ cut, busy: busyPart(cut, found.lens, found.seen) }, [cut.buffer])
  const model = decodeModel(weights); tell({ odds: oddsOf(frames[0], found, c => readCells(model, sheetFeatures(c), c.width, c.height)) })
}
