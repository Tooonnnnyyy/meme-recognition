// The slow half of seeing: read the sheets, remember what earlier pictures said,
// put the parts together and compare them with the lesson.
import { assemble, doubts } from '../core/assemble.js'
import { diagnose } from '../core/diagnose.js'
import { Evidence, asParts, cellsOf } from './evidence.js'
import { readCells } from './reader.js'

const mirror = (x, w, h, across) => { const o = new Float32Array(x.length); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = (j * w + i) * 4, b = (across ? j * w + w - 1 - i : (h - 1 - j) * w + i) * 4; o[a] = x[b]; o[a + 1] = x[b + 1]; o[a + 2] = x[b + 2]; o[a + 3] = x[b + 3] } return o }

// careful: also look at the mirrored sheets and take the middle of the answers.
function readSheet(model, { x, width, height }, careful) {
  const n = model.classes.length, cols = width / 16, rows = height / 16, first = Float32Array.from(readCells(model, x, width, height), v => Math.log(v + 1e-6))
  if (careful) for (const across of [true, false]) {
    const p = readCells(model, mirror(x, width, height, across), width, height)
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = (j * cols + i) * n, b = (across ? j * cols + cols - 1 - i : (rows - 1 - j) * cols + i) * n; for (let c = 0; c < n; c++) first[a + c] += Math.log(p[b + c] + 1e-6) }
  }
  const k = careful ? 3 : 1, out = new Float32Array(first.length)
  for (let a = 0; a < out.length; a += n) { let top = -Infinity, sum = 0; for (let c = 0; c < n; c++) top = Math.max(top, first[a + c] / k); for (let c = 0; c < n; c++) sum += out[a + c] = Math.exp(first[a + c] / k - top); for (let c = 0; c < n; c++) out[a + c] /= sum }
  return out
}

export class Understander {
  constructor(model) { this.model = model; this.evidence = new Evidence(); this.generation = null }
  get looks() { return this.evidence.looks }
  clear() { this.evidence.clear() }

  take({ boardId, rails, generation, view, sheets }, { time = 0, careful = false } = {}) {
    if (generation !== this.generation) { this.evidence.clear(); this.generation = generation }
    this.boardId = boardId
    const n = this.model.classes.length, read = Object.fromEntries(Object.entries(sheets).map(([name, s]) => [name, readSheet(this.model, s, careful)])), shares = new Map()
    for (const { id, sheet, i, j } of cellsOf(boardId, rails)) {
      const s = sheets[sheet], k = j * s?.cols + i; if (!s || !s.seen[k]) continue
      shares.set(id, read[sheet].slice(k * n, k * n + n))
    }
    this.evidence.add(shares, { view, time })
  }

  answer(lesson) {
    const evidence = this.evidence.read(), readings = assemble(evidence, { boardId: this.boardId, want: lesson.parts }), best = readings[0] || { parts: [], score: 0 }, seen = asParts(best)
    return { ...diagnose(lesson, seen, { boardId: this.boardId }), seen: best.parts, doubts: doubts(readings), looks: this.looks, boardId: this.boardId }
  }
}
