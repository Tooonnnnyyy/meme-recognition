// A "sheet" is a flat, evenly lit picture of one block of holes, cut so that every
// hole sits in the middle of its own 16 x 16 cell. Everything that reads holes
// works on sheets, never on the camera picture.
export const PX = 16

// cols x rows cells; the centre of cell (0, 0) is at board position (u0, v0).
export const stripSheet = columns => ({ name: 'strip', u0: -1, v0: -1, cols: columns + 2, rows: 14 })
export const railSheet = (columns, phase, v) => ({ name: 'rail', u0: phase - 1, v0: v - 1, cols: columns + 2, rows: 4 })

// Cut a sheet out of an RGBA frame. `place(u, v)` corrects for the lens; optional.
export function cutSheet(frame, H, sheet, place = null) {
  const W = sheet.cols * PX, HH = sheet.rows * PX
  const { data, width: w, height: h } = frame
  const rgb = new Uint8ClampedArray(W * HH * 3)
  const seen = new Uint8Array(sheet.cols * sheet.rows).fill(1)
  // Exact positions on a coarse net (every half pitch), straight lines in between.
  const step = PX / 2, nx = W / step + 1, ny = HH / step + 1
  const netX = new Float32Array(nx * ny), netY = new Float32Array(nx * ny)
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    let u = sheet.u0 - 0.5 + i * 0.5, v = sheet.v0 - 0.5 + j * 0.5
    if (place) [u, v] = place(u, v)
    const z = H[6] * u + H[7] * v + H[8]
    netX[j * nx + i] = (H[0] * u + H[1] * v + H[2]) / z - 0.5; netY[j * nx + i] = (H[3] * u + H[4] * v + H[5]) / z - 0.5
  }
  for (let y = 0, q = 0; y < HH; y++) {
    const gy = (y + 0.5) / step, j = Math.min(ny - 2, gy | 0), fy = gy - j
    for (let x = 0; x < W; x++, q += 3) {
      const gx = (x + 0.5) / step, i = Math.min(nx - 2, gx | 0), fx = gx - i, k = j * nx + i
      const wa = (1 - fx) * (1 - fy), wb = fx * (1 - fy), wc = (1 - fx) * fy, wd = fx * fy
      const px = netX[k] * wa + netX[k + 1] * wb + netX[k + nx] * wc + netX[k + nx + 1] * wd
      const py = netY[k] * wa + netY[k + 1] * wb + netY[k + nx] * wc + netY[k + nx + 1] * wd
      const ix = Math.floor(px), iy = Math.floor(py)
      if (ix < 0 || iy < 0 || ix >= w - 1 || iy >= h - 1) { seen[((y / PX) | 0) * sheet.cols + ((x / PX) | 0)] = 0; continue }
      const ax = px - ix, ay = py - iy, a = (1 - ax) * (1 - ay), b = ax * (1 - ay), c = (1 - ax) * ay, d = ax * ay
      const p = (iy * w + ix) * 4, r = p + w * 4
      rgb[q] = data[p] * a + data[p + 4] * b + data[r] * c + data[r + 4] * d
      rgb[q + 1] = data[p + 1] * a + data[p + 5] * b + data[r + 1] * c + data[r + 5] * d
      rgb[q + 2] = data[p + 2] * a + data[p + 6] * b + data[r + 2] * c + data[r + 6] * d
    }
  }
  return { sheet, rgb, seen, width: W, height: HH }
}

const middle = (list, share = 0.5) => { list.sort((a, b) => a - b); return list[Math.min(list.length - 1, Math.floor(list.length * share))] }

// Four numbers per pixel, free of room light and board colour:
// brightness against the plastic, difference from a usual hole in this row, and two colour differences.
export function sheetFeatures({ sheet, rgb, width: W, height: HH }) {
  const { cols, rows } = sheet
  // Plastic level of each cell, then smoothed so that one black chip cannot darken it.
  const level = new Float32Array(cols * rows * 3)
  const list = []
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) for (let c = 0; c < 3; c++) {
    list.length = 0
    for (let y = 1; y < PX; y += 2) for (let x = 1; x < PX; x += 2) list.push(rgb[((j * PX + y) * W + i * PX + x) * 3 + c])
    level[(j * cols + i) * 3 + c] = middle(list, 0.75)
  }
  const smooth = new Float32Array(cols * rows * 3)
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) for (let c = 0; c < 3; c++) {
    list.length = 0
    for (let b = Math.max(0, j - 2); b <= Math.min(rows - 1, j + 2); b++) for (let a = Math.max(0, i - 3); a <= Math.min(cols - 1, i + 3); a++) list.push(level[(b * cols + a) * 3 + c])
    smooth[(j * cols + i) * 3 + c] = Math.max(6, middle(list, 0.6))
  }
  const out = new Float32Array(W * HH * 4)
  for (let y = 0; y < HH; y++) {
    const gy = Math.max(0, Math.min(rows - 1.001, (y + 0.5) / PX - 0.5)), j = gy | 0, fy = gy - j, j2 = Math.min(rows - 1, j + 1)
    for (let x = 0; x < W; x++) {
      const gx = Math.max(0, Math.min(cols - 1.001, (x + 0.5) / PX - 0.5)), i = gx | 0, fx = gx - i
      const q = y * W + x, a = (j * cols + i) * 3, b = (j2 * cols + i) * 3
      const at = c => (smooth[a + c] * (1 - fx) + smooth[a + 3 + c] * fx) * (1 - fy) + (smooth[b + c] * (1 - fx) + smooth[b + 3 + c] * fx) * fy
      const r = rgb[q * 3] / at(0), g = rgb[q * 3 + 1] / at(1), l = rgb[q * 3 + 2] / at(2)
      const light = r * 0.3 + g * 0.59 + l * 0.11
      out[q * 4] = Math.max(-1, Math.min(1, light - 1))
      out[q * 4 + 2] = Math.max(-1, Math.min(1, r - g)); out[q * 4 + 3] = Math.max(-1, Math.min(1, l - g))
    }
  }
  // The usual look of this row nearby: most holes on a beginner's board are empty.
  const reach = 6, every = 3, usual = new Float32Array(PX * PX)
  for (let j = 0; j < rows; j++) for (let start = 0; start < cols; start += every) {
    const centre = Math.min(cols - 1, start + 1), from = Math.max(0, Math.min(cols - 2 * reach - 1, centre - reach)), to = Math.min(cols - 1, from + 2 * reach)
    for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) {
      list.length = 0
      for (let i = from; i <= to; i++) list.push(out[((j * PX + y) * W + i * PX + x) * 4])
      usual[y * PX + x] = middle(list)
    }
    for (let i = start; i < Math.min(cols, start + every); i++) for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) { const q = ((j * PX + y) * W + i * PX + x) * 4; out[q + 1] = Math.max(-1, Math.min(1, out[q] - usual[y * PX + x])) }
  }
  return out
}
