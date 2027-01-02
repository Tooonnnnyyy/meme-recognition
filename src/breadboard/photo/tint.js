// What colour a part has in the photo, as CSS understands it.
const hex = c => `#${c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}`
const middle = list => list.sort((a, b) => a - b)[list.length >> 1], vivid = c => Math.max(...c) - Math.min(...c)
const pixel = ({ data, width, height }, [x, y]) => { const i = Math.round(x), j = Math.round(y); return i < 0 || j < 0 || i >= width || j >= height ? null : [...data.subarray((j * width + i) * 4, (j * width + i) * 4 + 3)] }

// Along a line, from `skip` pixels on: what is plugged in may have a housing of another colour.
// Places for which `covered` says yes show something else.
export function tintAlong(frame, line, skip = 0, covered = () => false) {
  const seen = []; let s = 0
  line.forEach((p, k) => { if (k) s += Math.hypot(p[0] - line[k - 1][0], p[1] - line[k - 1][1]); if (s >= skip && !covered(p)) { const c = pixel(frame, p); if (c) seen.push(c) } })
  return seen.length < 3 ? null : hex([0, 1, 2].map(k => middle(seen.map(c => c[k]))))
}

// The head of a lamp: glass shows the table and the sky as well, so only its most colourful parts count.
export function tintOfLamp(frame, { at: [x, y], size }) {
  const seen = []; for (let j = -size; j <= size; j += Math.max(1, size / 12)) for (let i = -size; i <= size; i += Math.max(1, size / 12)) if (i * i + j * j < size * size) { const c = pixel(frame, [x + i, y + j]); if (c) seen.push(c) }
  if (seen.length < 9) return null
  const best = seen.sort((a, b) => vivid(b) - vivid(a)).slice(0, Math.ceil(seen.length / 4)); return hex([0, 1, 2].map(k => middle(best.map(c => c[k]))))
}
