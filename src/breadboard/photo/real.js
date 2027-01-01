// The finder looks for a pattern of dark spots, and windows, perforated boards or plain
// noise can hold one too. A breadboard has many holes in view, darker than the plastic
// beside them, and none along the groove in the middle.
const MANY = 100, MOST = 0.5, CLEAR = 0.35, DARK = 4          // holes; shares of them; grey levels
const STRIPS = [0, 1, 2, 3, 4, 7, 8, 9, 10, 11], GROOVE = [5, 6]

export function looksReal({ data, width, height }, lens) {
  const grey = ([x, y]) => {
    const i = Math.round(x), j = Math.round(y); if (!(i > 0 && j > 0 && i < width - 1 && j < height - 1)) return null; let sum = 0
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const q = ((j + b) * width + i + a) * 4; sum += data[q] * 0.3 + data[q + 1] * 0.59 + data[q + 2] * 0.11 }
    return sum / 9
  }
  // How many places in these rows are in view, and how many of them are dark between light neighbours.
  const count = rows => {
    let seen = 0, dark = 0
    for (let u = 0; u < lens.columns; u++) for (const v of rows) { const [a, b, c] = [u - 0.5, u, u + 0.5].map(x => grey(lens.at(x, v))); if (a === null || b === null || c === null) continue; seen++; if ((a + c) / 2 - b > DARK) dark++ }
    return { seen, share: seen ? dark / seen : 0 }
  }
  const holes = count(STRIPS), groove = count(GROOVE)
  return holes.seen >= MANY && holes.share >= MOST && groove.share <= holes.share - CLEAR
}
