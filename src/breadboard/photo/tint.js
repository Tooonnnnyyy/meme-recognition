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

// The light of a lamp with this tint, as red, green and blue: coloured glass shines in its colour,
// clear glass white. Nobody knows: red, as most of them.
export function glowOf(tint) {
  if (!tint) return [255, 70, 48]
  const c = [1, 3, 5].map(k => parseInt(tint.slice(k, k + 2), 16)), low = Math.min(...c), much = vivid(c); if (much < 40) return [255, 246, 228]
  return c.map(v => Math.round(50 + 205 * (v - low) / much))
}

// The parts in the colours they have in the photo. ways: where they run in it, as far as that is known.
const PALE = '#dfe3e6'               // a lamp nobody found in the photo
export function tintsOf(frame, ways, parts, pitch) {
  const { lineOf, lamp } = ways || {}, out = {}, wires = new Map(parts.filter(p => p.type === 'wire').map(p => { const hole = p.ends.find(e => !e.startsWith('pin:')); return [p, lineOf?.(p, hole, p.ends.find(e => e !== hole))] }))
  for (const p of parts) {
    if (p.type === 'led') { out[p.id] = (lamp && tintOfLamp(frame, lamp)) || PALE; continue }
    const hole = p.ends.find(e => !e.startsWith('pin:')), line = lineOf?.(p, hole, p.ends.find(e => e !== hole)); if (!line) continue
    // Where two wires lie on each other, only one of them is seen.
    const third = Math.floor(line.length / 3), shared = q => [...wires].some(([o, l]) => o !== p && l?.some(r => Math.hypot(r[0] - q[0], r[1] - q[1]) < pitch * 0.6))
    out[p.id] = p.type === 'wire' ? [6, 3, 0].map(n => tintAlong(frame, line, pitch * n, shared)).find(Boolean) || tintAlong(frame, line, pitch * 3) : tintAlong(frame, line.slice(third, line.length - third))
  }
  return out
}
