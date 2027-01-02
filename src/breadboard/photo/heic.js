// iPhone photos. Chrome on a Mac has the decoder for them but does not open the file. So the file
// is taken apart here, and its tiles go to that decoder as if they were the pictures of a film.
// Written after ISO/IEC 23008-12 (HEIF) and 14496-15; only what phones put into their photos.

const wrong = what => { throw new Error(`Not a photo from a phone: ${what}`) }
const PRIMARIES = { 1: 'bt709', 9: 'bt2020', 12: 'smpte432' }, TRANSFERS = { 1: 'bt709', 13: 'iec61966-2-1' }, MATRICES = { 1: 'bt709', 5: 'bt470bg', 6: 'smpte170m', 9: 'bt2020-ncl' }

// Reads numbers one after the other, never past the end.
function reader(bytes, at = 0, end = bytes.length) {
  const take = n => { if (n < 0 || at + n > end) wrong('it is cut off'); at += n; return bytes.subarray(at - n, at) }
  const num = n => take(n).reduce((sum, b) => sum * 256 + b, 0), text = n => String.fromCharCode(...take(n))
  // The boxes from here to the end, each with a reader for its inside. full: with a version and flags in front.
  const boxes = () => { const out = []; while (at < end) { const from = at; let size = num(4); const type = text(4); if (size === 1) size = num(8); if (size === 0) size = end - from; if (size < at - from) wrong('a box without an end'); out.push({ type, in: reader(bytes, at, from + size <= end ? from + size : wrong('it is cut off')) }); at = from + size } return out }
  return { take, num, text, boxes, rest: () => take(end - at), full: () => ({ version: num(1), flags: num(3) }), get left() { return end - at } }
}

export function takeApart(bytes) {
  const top = reader(bytes), first = top.num(4); if (top.text(4) !== 'ftyp' || first < 16) wrong('another kind of file')
  const meta = reader(bytes).boxes().find(b => b.type === 'meta')?.in || wrong('no picture in it'); meta.full()
  const parts = Object.fromEntries(meta.boxes().map(b => [b.type, b.in])), need = type => parts[type] || wrong(`no ${type}`)
  const main = need('pitm').full().version ? need('pitm').num(4) : need('pitm').num(2)

  const kinds = new Map(), list = need('iinf'); list.num(list.full().version ? 4 : 2)
  for (const { type, in: r } of list.boxes()) if (type === 'infe') { const { version } = r.full(); if (version < 2) wrong('an old list'); const id = r.num(version === 2 ? 2 : 4); r.num(2); kinds.set(id, r.text(4)) }

  // What is said about each picture in the file: its size, its decoder, its turn.
  const own = new Map(); let known = []
  for (const { type, in: r } of need('iprp').boxes()) {
    if (type === 'ipco') known = r.boxes()
    if (type === 'ipma') { const { version, flags } = r.full(); for (let n = r.num(4); n > 0; n--) { const id = r.num(version ? 4 : 2), mine = []; for (let k = r.num(1); k > 0; k--) mine.push(flags & 1 ? r.num(2) & 0x7fff : r.num(1) & 0x7f); own.set(id, mine) } }
  }
  const about = id => {
    const out = { turns: [] }
    for (const k of own.get(id) || []) {
      const p = known[k - 1]; if (!p) continue
      const r = reader(p.bytes ||= p.in.rest().slice())
      if (p.type === 'ispe') { r.full(); out.size = [r.num(4), r.num(4)] }
      if (p.type === 'hvcC') out.description = p.bytes
      if (p.type === 'irot') { const n = r.num(1) & 3; if (n) out.turns.push(['turn', n]) }
      if (p.type === 'imir') out.turns.push(['mirror', r.num(1) & 1])
      if (p.type === 'colr' && r.text(4) === 'nclx') { const [a, b, c] = [r.num(2), r.num(2), r.num(2)], colour = { primaries: PRIMARIES[a], transfer: TRANSFERS[b], matrix: MATRICES[c], fullRange: r.num(1) > 127 }; if (colour.primaries && colour.transfer && colour.matrix) out.colour = colour }
    }
    return out
  }

  const places = new Map(), loc = need('iloc'), { version } = loc.full(), sizes = loc.num(2), [o, l, b, x] = [sizes >> 12, sizes >> 8 & 15, sizes >> 4 & 15, version ? sizes & 15 : 0]; if (!o && !l) wrong('pieces without a place')
  for (let n = loc.num(version === 2 ? 4 : 2); n > 0; n--) {
    const id = loc.num(version === 2 ? 4 : 2), inside = version ? loc.num(2) & 15 : 0; loc.num(2); const base = loc.num(b), pieces = []
    for (let k = loc.num(2); k > 0; k--) { loc.num(x); pieces.push([base + loc.num(o), loc.num(l)]) } places.set(id, { inside, pieces })
  }
  const box = parts.idat?.rest(), data = id => {
    const { inside, pieces } = places.get(id) || wrong('a picture without a place'); if (inside > 1) wrong('a picture made of others'); const from = (inside ? box : bytes) || wrong('no idat')
    const all = pieces.map(([at, length]) => reader(from, at).take(length)); if (all.length === 1) return all[0]
    const out = new Uint8Array(all.reduce((n, a) => n + a.length, 0)); all.reduce((at, a) => { out.set(a, at); return at + a.length }, 0); return out
  }

  const whole = about(main); let tiles = [main], columns = 1, rows = 1, [width, height] = whole.size || [0, 0]
  if (kinds.get(main) === 'grid') {
    const r = reader(data(main)); r.num(1); const size = r.num(1) & 1 ? 4 : 2; rows = r.num(1) + 1; columns = r.num(1) + 1; width = r.num(size); height = r.num(size)
    const refs = need('iref'), wide = refs.full().version ? 4 : 2; tiles = []
    for (const { type, in: q } of refs.boxes()) if (type === 'dimg' && q.num(wide) === main) for (let n = q.num(2); n > 0; n--) tiles.push(q.num(wide))
  }
  const one = tiles.length ? about(tiles[0]) : wrong('no tiles'), tile = one.size
  if (tiles.length !== columns * rows || tiles.some(id => kinds.get(id) !== 'hvc1') || !one.description || !tile) wrong('another kind of picture')
  if (!(width > 0 && height > 0 && width <= columns * tile[0] && height <= rows * tile[1]) || columns * tile[0] * rows * tile[1] > 2e8) wrong('sizes that do not fit')
  return { width, height, columns, rows, tile, turns: whole.turns, colour: whole.colour || one.colour || null, description: one.description, tiles: tiles.map(data) }
}

// The name of the decoder, from its own description: "hvc1.3.E.L90.B0".
export function codecOf(d) {
  const flags = ((d[2] << 24 | d[3] << 16 | d[4] << 8 | d[5]) >>> 0).toString(2).padStart(32, '0'), more = [...d.subarray(6, 12)]; while (more.length && !more.at(-1)) more.pop()
  return ['hvc1', `${['', 'A', 'B', 'C'][d[1] >> 6]}${d[1] & 31}`, parseInt([...flags].reverse().join(''), 2).toString(16).toUpperCase(), `${d[1] & 32 ? 'H' : 'L'}${d[12]}`, ...more.map(b => b.toString(16).toUpperCase())].join('.')
}

// How the photo is laid on a canvas so that it stands upright: the canvas size and its transform.
export function standing(width, height, turns) {
  let w = width, h = height, m = [1, 0, 0, 1, 0, 0]; const then = ([a, b, c, d, e, f]) => { const [p, q, r, s, t, u] = m; m = [a * p + c * q, b * p + d * q, a * r + c * s, b * r + d * s, a * t + c * u + e, b * t + d * u + f] }
  for (const [what, n] of turns) {
    if (what === 'mirror') then(n ? [-1, 0, 0, 1, w, 0] : [1, 0, 0, -1, 0, h])
    else for (let k = 0; k < n; k++) { then([0, -1, 1, 0, 0, w]); [w, h] = [h, w] }          // a quarter against the clock
  }
  return { width: w, height: h, matrix: m.map(x => x + 0) }
}

// The photo as a canvas, at half its size where it is very large. Throws where the browser has no decoder for it.
export async function openHeic(file) {
  const photo = takeApart(new Uint8Array(await file.arrayBuffer())), { tile, description, colour } = photo, codec = codecOf(description)
  const config = { codec, codedWidth: tile[0], codedHeight: tile[1], description, ...(colour && { colorSpace: colour }) }; let trouble = new Error('No decoder for photos from a phone')
  // Any decoder for films of this kind can read a still picture. Some say no to its name, and some say yes and then fail.
  for (const way of [config, { ...config, codec: codec.replace(/^hvc1\.3\./, 'hvc1.1.') }]) {
    try { if ((await VideoDecoder.isConfigSupported(way)).supported) return await developed(photo, way) } catch (error) { trouble = error }
  }
  throw trouble
}

async function developed({ width, height, columns, tile, tiles, turns }, way) {
  const small = width * height > 2.5e7 ? 0.5 : 1, { width: w, height: h, matrix } = standing(width * small, height * small, turns), canvas = Object.assign(document.createElement('canvas'), { width: Math.round(w), height: Math.round(h) })
  const c = canvas.getContext('2d'), [tw, th] = tile.map(x => x * small); c.imageSmoothingQuality = 'high'; c.setTransform(...matrix); let done = 0
  await new Promise((ready, fail) => {
    const decoder = new VideoDecoder({ error: fail, output: frame => { const k = frame.timestamp; c.drawImage(frame, k % columns * tw, Math.floor(k / columns) * th, tw, th); frame.close(); done++ } })
    decoder.configure(way); tiles.forEach((data, k) => decoder.decode(new EncodedVideoChunk({ type: 'key', timestamp: k, data }))); decoder.flush().then(() => { decoder.close(); ready() }, fail)
  })
  if (done < tiles.length) throw new Error('Some tiles are missing'); return canvas
}
