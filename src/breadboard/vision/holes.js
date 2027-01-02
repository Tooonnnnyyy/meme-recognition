// Find small dark spots on a bright surface: candidate breadboard holes.

export function toGray(rgba, n, out = new Uint8ClampedArray(n)) {
  for (let i = 0, p = 0; i < n; i++, p += 4) out[i] = (rgba[p] * 77 + rgba[p + 1] * 150 + rgba[p + 2] * 29) >> 8
  return out
}

export function integral(gray, w, h, out = new Float64Array((w + 1) * (h + 1))) {
  for (let y = 0; y < h; y++) {
    let row = 0
    const a = y * (w + 1), b = (y + 1) * (w + 1)
    for (let x = 0; x < w; x++) { row += gray[y * w + x]; out[b + x + 1] = out[a + x + 1] + row }
  }
  return out
}

export function integralSquares(gray, w, h, out = new Float64Array((w + 1) * (h + 1))) {
  for (let y = 0; y < h; y++) {
    let row = 0
    const a = y * (w + 1), b = (y + 1) * (w + 1)
    for (let x = 0; x < w; x++) { const g = gray[y * w + x]; row += g * g; out[b + x + 1] = out[a + x + 1] + row }
  }
  return out
}

// Connected dark components. `radius` is half the window used for local statistics.
// The threshold follows local contrast, not brightness: holes can be near black on
// one board and pale cream on another, and a dim room halves everything.
export function darkBlobs(gray, I, S, w, h, radius, k = 0.8) {
  const W1 = w + 1
  const mask = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - radius), y1 = Math.min(h, y + radius + 1)
    const A = y0 * W1, B = y1 * W1
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - radius), x1 = Math.min(w, x + radius + 1)
      const n = (x1 - x0) * (y1 - y0)
      const mean = (I[B + x1] - I[A + x1] - I[B + x0] + I[A + x0]) / n
      if (mean < 22) continue
      const deviation = Math.sqrt(Math.max(0, (S[B + x1] - S[A + x1] - S[B + x0] + S[A + x0]) / n - mean * mean))
      // Flat plastic has only sensor noise: ask for a real step before calling it a hole.
      if (deviation < 1.6 + mean * 0.012) continue
      if (gray[y * w + x] < mean - k * deviation) mask[y * w + x] = 1
    }
  }
  const stack = new Int32Array(w * h)
  const blobs = []
  const maxSide = radius * 1.5, maxArea = radius * radius * 1.3
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] !== 1) continue
    let top = 0
    stack[top++] = i; mask[i] = 2
    let area = 0, sum = 0, sx = 0, sy = 0, sw = 0, mx = 0, my = 0, xx = 0, xy = 0, yy = 0, minX = w, maxX = 0, minY = h, maxY = 0
    while (top) {
      const q = stack[--top]; const y = (q / w) | 0, x = q - y * w
      area++; sum += gray[q]; mx += x; my += y; xx += x * x; xy += x * y; yy += y * y
      const d = 256 - gray[q]; sx += x * d; sy += y * d; sw += d
      if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y
      if (x > 0 && mask[q - 1] === 1) { mask[q - 1] = 2; stack[top++] = q - 1 }
      if (x < w - 1 && mask[q + 1] === 1) { mask[q + 1] = 2; stack[top++] = q + 1 }
      if (y > 0 && mask[q - w] === 1) { mask[q - w] = 2; stack[top++] = q - w }
      if (y < h - 1 && mask[q + w] === 1) { mask[q + w] = 2; stack[top++] = q + w }
    }
    const bw = maxX - minX + 1, bh = maxY - minY + 1
    if (area < 5 || area > maxArea || bw > maxSide || bh > maxSide) continue
    // A turned or slanted hole is still a filled square, only squeezed: so its shape is judged by how far its
    // pixels spread in every direction, which does not change with that, and not by the upright box around it.
    mx /= area; my /= area; const a = xx / area - mx * mx + 1 / 12, b = xy / area - mx * my, c = yy / area - my * my + 1 / 12, det = a * c - b * b, half = (a + c) / 2, flat = Math.sqrt(half * half - det)
    if (half + flat > 11 * (half - flat) || area < 0.7 * 12 * Math.sqrt(det)) continue
    const x = sx / sw, y = sy / sw
    const x0 = Math.max(0, (x | 0) - radius), x1 = Math.min(w, (x | 0) + radius + 1), y0 = Math.max(0, (y | 0) - radius), y1 = Math.min(h, (y | 0) + radius + 1)
    const mean = (I[y1 * W1 + x1] - I[y0 * W1 + x1] - I[y1 * W1 + x0] + I[y0 * W1 + x0]) / ((x1 - x0) * (y1 - y0))
    // `ink` is how much darkness the spot holds: printed letters hold far less than a hole.
    blobs.push({ x, y, area, spread: [a, b, c], ink: area * (1 - sum / area / mean) })
  }
  return blobs
}
