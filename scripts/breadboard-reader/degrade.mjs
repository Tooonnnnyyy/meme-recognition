import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
const rng = seed => { let s = (seed * 2654435761) >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
// Decode all frames of one scene, then add what a webcam adds: lens bend and sensor noise.
export function loadScene(prefix) {
  const truth = JSON.parse(fs.readFileSync(prefix + '.json')); const { width: w, height: h, k1, noise } = truth; const n = truth.xy.length
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', `${prefix}-%02d.jpg`, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 2 ** 31 - 1 }); const R = rng(truth.seed + 5)
  const table = new Float32Array(65536); for (let i = 0; i < 65536; i += 2) { const r = Math.sqrt(-2 * Math.log(1 - R())), a = 6.283 * R(); table[i] = r * Math.cos(a); table[i + 1] = r * Math.sin(a) }
  const cx = w / 2, cy = h / 2, R2 = cx * cx + cy * cy; const bend = (x, y) => { const dx = x - cx, dy = y - cy, s = 1 + k1 * (dx * dx + dy * dy) / R2; return [cx + dx * s, cy + dy * s] }; const unbend = (x, y) => { let a = x, b = y; for (let k = 0; k < 4; k++) { const [p, q] = bend(a, b); a += x - p; b += y - q } return [a, b] }
  return { truth, frames: Array.from({ length: n }, (_, f) => {
    const src = new Uint8ClampedArray(raw.buffer, raw.byteOffset + f * w * h * 4, w * h * 4); let data = src; let xy = truth.xy[f]
    if (k1) { const S = 16, nx = w / S + 1, ny = h / S + 1, gx = new Float32Array(nx * ny), gy = new Float32Array(nx * ny); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const [a, b] = unbend(i * S, j * S); gx[j * nx + i] = a; gy[j * nx + i] = b } data = new Uint8ClampedArray(w * h * 4)
      for (let y = 0; y < h; y++) { const j = Math.min(ny - 2, (y / S) | 0), fy = y / S - j; for (let x = 0; x < w; x++) { const i = Math.min(nx - 2, (x / S) | 0), fx = x / S - i, k = j * nx + i; const px = (gx[k] * (1 - fx) + gx[k + 1] * fx) * (1 - fy) + (gx[k + nx] * (1 - fx) + gx[k + nx + 1] * fx) * fy, py = (gy[k] * (1 - fx) + gy[k + 1] * fx) * (1 - fy) + (gy[k + nx] * (1 - fx) + gy[k + nx + 1] * fx) * fy; const ix = Math.max(0, Math.min(w - 2, px | 0)), iy = Math.max(0, Math.min(h - 2, py | 0)), ax = Math.max(0, Math.min(1, px - ix)), ay = Math.max(0, Math.min(1, py - iy)); const p = (iy * w + ix) * 4, q = (y * w + x) * 4; for (let c = 0; c < 3; c++) data[q + c] = (src[p + c] * (1 - ax) + src[p + 4 + c] * ax) * (1 - ay) + (src[p + w * 4 + c] * (1 - ax) + src[p + w * 4 + 4 + c] * ax) * ay; data[q + 3] = 255 } } xy = xy.map(([x, y]) => bend(x, y)) }
    // Phone cameras sharpen: a light halo round every dark hole.
    const crisp = truth.seed % 3 === 0 ? 0.35 + (truth.seed % 7) * 0.12 : 0; if (crisp) { const o = new Uint8ClampedArray(data), W4 = w * 4; for (let y = 1; y < h - 1; y++) for (let q = (y * w + 1) * 4, e = ((y + 1) * w - 1) * 4; q < e; q++) { if ((q & 3) === 3) continue; data[q] = o[q] + crisp * (o[q] * 4 - o[q - 4] - o[q + 4] - o[q - W4] - o[q + W4]) * 0.5 } }
    let t = (R() * 65536) | 0; for (let q = 0; q < data.length; q += 4) { const s = noise * (0.5 + 0.5 * data[q + 1] / 255); const common = table[t = (t + 1) & 65535] * 0.7; data[q] += s * (common + table[(t * 7) & 65535] * 0.6); data[q + 1] += s * (common + table[(t * 13 + 5) & 65535] * 0.45); data[q + 2] += s * (common + table[(t * 29 + 11) & 65535] * 0.75) }
    return { data, width: w, height: h, xy, hidden: new Set(truth.hidden?.[f] || []) }
  }) }
}
