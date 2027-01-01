// Runs the small trained network that says what is plugged into each hole.
// Plain JavaScript on purpose: no graphics card, no download, works in a worker.

const bytesOf = text => {
  if (typeof Buffer !== 'undefined') return new Int8Array(Buffer.from(text, 'base64'))
  const raw = atob(text), out = new Int8Array(raw.length)
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i) << 24 >> 24
  return out
}

export function decodeModel(json) {
  return {
    classes: json.classes,
    layers: json.layers.map(l => {
      const whole = bytesOf(l.weights), per = whole.length / l.outputs, weights = new Float32Array(whole.length)
      for (let o = 0; o < l.outputs; o++) for (let k = 0; k < per; k++) weights[o * per + k] = whole[o * per + k] * l.scale[o]
      return { size: l.size, stride: l.stride, inputs: l.inputs, outputs: l.outputs, weights, bias: Float32Array.from(l.bias) }
    }),
  }
}

// One layer. The picture around a point is copied into one short list first, so
// that every output only has to walk along two lists.
function run(layer, x, w, h, last) {
  const { size, stride, inputs, outputs, weights, bias } = layer
  const pad = size >> 1, W = Math.floor((w + 2 * pad - size) / stride) + 1, H = Math.floor((h + 2 * pad - size) / stride) + 1
  const out = new Float32Array(W * H * outputs), per = size * size * inputs, patch = new Float32Array(per), line = size * inputs
  for (let j = 0, q = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x0 = i * stride - pad, y0 = j * stride - pad
    if (x0 >= 0 && y0 >= 0 && x0 + size <= w && y0 + size <= h) {
      for (let b = 0, k = 0; b < size; b++) for (let p = ((y0 + b) * w + x0) * inputs, end = p + line; p < end;) patch[k++] = x[p++]
    } else {
      patch.fill(0)
      for (let b = 0; b < size; b++) for (let a = 0; a < size; a++) {
        const px = x0 + a, py = y0 + b
        if (px < 0 || py < 0 || px >= w || py >= h) continue
        for (let c = 0; c < inputs; c++) patch[(b * size + a) * inputs + c] = x[(py * w + px) * inputs + c]
      }
    }
    for (let o = 0, k = 0; o < outputs; o++, q++) {
      let s = bias[o]
      for (let p = 0; p < per; p++) s += patch[p] * weights[k++]
      out[q] = last || s > 0 ? s : 0
    }
  }
  return { x: out, w: W, h: H }
}

// The bare numbers of the last layer: one list per cell, before anything is made of them.
export function runModel(model, x, w, h) {
  let now = { x, w, h }
  model.layers.forEach((layer, k) => { now = run(layer, now.x, now.w, now.h, k === model.layers.length - 1) })
  return now
}

// features: height x width x 4. Returns one list of class shares per 16 x 16 cell.
export function readCells(model, features, width, height) {
  const n = model.classes.length, { x } = runModel(model, features, width, height)
  for (let i = 0; i < x.length; i += n) {
    let top = -Infinity, sum = 0
    for (let c = 0; c < n; c++) top = Math.max(top, x[i + c])
    for (let c = 0; c < n; c++) sum += x[i + c] = Math.exp(x[i + c] - top)
    for (let c = 0; c < n; c++) x[i + c] /= sum
  }
  return x
}
