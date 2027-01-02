import test from 'node:test'
import assert from 'node:assert/strict'
import { codecOf, standing, takeApart } from '../src/breadboard/photo/heic.js'

const join = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length } return out }
const num = (size, value) => Uint8Array.from({ length: size }, (_, k) => Math.floor(value / 256 ** (size - 1 - k)) % 256), text = s => Uint8Array.from(s, c => c.charCodeAt(0))
const box = (type, ...body) => { const b = join(...body); return join(num(4, b.length + 8), text(type), b) }, full = (type, version, ...body) => box(type, num(1, version), num(3, 0), ...body)
// Main Still Picture, level 3, as phones write it.
const HVCC = Uint8Array.from([1, 3, 0x70, 0, 0, 0, 0xb0, 0, 0, 0, 0, 0, 90, 0xf0, 0, 0xfc, 0xfd, 0xf8, 0xf8, 0, 0, 0x0f, 0])

// A file as a phone writes it: a grid of tiles, a small preview and notes about the shot, in any order.
function phoneFile({ columns = 3, rows = 2, size = [1400, 900], tile = [512, 512], turn = 0, mirror = null, version = 1, wide = false, single = false, brand = 'heic', kind = 'hvc1', nclx = null } = {}) {
  const tiles = Array.from({ length: single ? 1 : columns * rows }, (_, k) => join(num(4, 20 + k), Uint8Array.from({ length: 20 + k }, (_, n) => (k * 31 + n) % 256)))
  const grid = single ? 7 : 90, notes = 91, preview = 92, ids = single ? [grid] : tiles.map((_, k) => 10 + k), other = text('Exif of no interest'), little = Uint8Array.from([9, 9, 9, 9, 9])
  const info = (id, type) => full('infe', 2, num(2, id), num(2, 0), text(type), num(1, 0))
  const entries = [info(notes, 'Exif'), info(preview, 'hvc1'), ...ids.map(id => info(id, kind)), ...(single ? [] : [info(grid, 'grid')])]
  const ispe = ([w, h]) => full('ispe', 0, num(4, w), num(4, h)), props = [box('hvcC', HVCC), ispe(tile), ispe(size), box('irot', num(1, turn)), box('imir', num(1, mirror ?? 0)), ispe([320, 240]), box('colr', text('nclx'), num(2, 1), num(2, 13), num(2, 6), num(1, 128))]
  const of = (id, list) => join(num(2, id), num(1, list.length), Uint8Array.from(list)), own = [...(turn ? [0x84] : []), ...(mirror === null ? [] : [0x85]), ...(nclx ? [7] : [])]
  const ties = [...(single ? [] : ids.map(id => of(id, [0x81, 2]))), of(grid, single ? [0x81, 3, ...own] : [3, ...own]), of(preview, [0x81, 6])]
  const meta = at => {
    const place = wide ? 8 : 4, item = (id, method, from, length) => join(num(version === 2 ? 4 : 2, id), version ? num(2, method) : num(0, 0), num(2, 0), num(2, 1), num(place, from), num(4, length)); let from = at
    const locs = [[notes, other], [preview, little], ...ids.map((id, k) => [id, tiles[k]])].map(([id, data]) => { const line = item(id, 0, from, data.length); from += data.length; return line }); if (!single) locs.push(version ? item(grid, 1, 0, 8) : item(grid, 0, from, 8))
    return full('meta', 0, full('hdlr', 0, num(4, 0), text('pict'), num(13, 0)), full('pitm', 0, num(2, grid)), full('iinf', 0, num(2, entries.length), ...entries),
      full('iref', 0, box('cdsc', num(2, notes), num(2, 1), num(2, grid)), box('thmb', num(2, preview), num(2, 1), num(2, grid)), ...(single ? [] : [box('dimg', num(2, grid), num(2, ids.length), ...ids.map(id => num(2, id)))])),
      box('iprp', box('ipco', ...props), full('ipma', 0, num(4, ties.length), ...ties)), box('idat', layout),
      full('iloc', version, num(1, place * 16 + 4), num(1, 0), num(version === 2 ? 4 : 2, locs.length), ...locs))
  }
  const layout = join(num(1, 0), num(1, 0), num(1, rows - 1), num(1, columns - 1), num(2, size[0]), num(2, size[1])), head = box('ftyp', text(brand), num(4, 0), text('mif1'), text(brand)), start = head.length + meta(0).length + 8
  return { file: join(head, meta(start), box('mdat', other, little, ...tiles, layout)), tiles }
}
const same = (a, b) => Buffer.from(a).equals(Buffer.from(b))

test('a photo from a phone comes apart into its tiles, row by row, with its size and its turn', () => {
  for (const how of [{}, { version: 0 }, { version: 2 }, { wide: true }, { turn: 3 }, { columns: 8, rows: 6, size: [4032, 3024] }]) {
    const { file, tiles } = phoneFile(how), { columns = 3, rows = 2, size = [1400, 900], turn = 0 } = how, got = takeApart(file), what = JSON.stringify(how)
    assert.deepEqual([got.width, got.height, got.columns, got.rows, got.tile], [...size, columns, rows, [512, 512]], what); assert.deepEqual(got.turns, turn ? [['turn', turn]] : [], what)
    assert.equal(got.tiles.length, tiles.length, what); got.tiles.forEach((t, k) => assert.ok(same(t, tiles[k]), `${what}: tile ${k}`)); assert.ok(same(got.description, HVCC), what)
  }
})

test('a file with one picture and no tiles works too; the preview in it is not taken for the photo', () => {
  const { file, tiles } = phoneFile({ single: true, size: [800, 600], mirror: 1, nclx: true }), got = takeApart(file)
  assert.deepEqual([got.width, got.height, got.columns, got.rows, got.tile], [800, 600, 1, 1, [800, 600]]); assert.ok(same(got.tiles[0], tiles[0])); assert.deepEqual(got.turns, [['mirror', 1]])
  assert.deepEqual(got.colour, { primaries: 'bt709', transfer: 'iec61966-2-1', matrix: 'smpte170m', fullRange: true }); assert.equal(takeApart(phoneFile().file).colour, null)
})

test('the decoder is asked for by its proper name', () => {
  assert.equal(codecOf(HVCC), 'hvc1.3.E.L90.B0'); assert.equal(codecOf(Uint8Array.from([1, 0x21, 0x60, 0, 0, 0, 0x90, 0, 0, 0, 0, 1, 153])), 'hvc1.1.6.H153.90.0.0.0.0.1')
})

test('whatever is not such a photo, or only half of one, is refused', () => {
  const { file } = phoneFile()
  for (const [what, bytes] of Object.entries({ jpeg: Uint8Array.from([255, 216, 255, 224, 0, 16, 74, 70, 73, 70, 0, 1]), nothing: new Uint8Array(0), 'another kind of picture': phoneFile({ brand: 'avif', kind: 'av01' }).file, film: join(box('ftyp', text('isom'), num(4, 0)), box('moov', num(4, 0))) })) assert.throws(() => takeApart(bytes), what)
  for (let cut = 1; cut < file.length; cut += 7) assert.throws(() => takeApart(file.slice(0, cut)), `cut off after ${cut} bytes`)
  // Any byte may be wrong: that must end, and soon.
  const t0 = Date.now(); for (let k = 0; k < file.length; k += 3) { const bad = file.slice(); bad[k] ^= 0xff; try { takeApart(bad) } catch { /* refused */ } } assert.ok(Date.now() - t0 < 2000)
})

test('a file that names endless pieces of no length is refused at once', () => {
  const items = join(...Array.from({ length: 400 }, (_, k) => join(num(2, k), num(4, 0), num(2, 65535)))), file = join(box('ftyp', text('heic'), num(4, 0)), full('meta', 0, full('pitm', 0, num(2, 1)), full('iinf', 0, num(2, 0)), box('iprp'), full('iloc', 1, num(2, 0), num(2, 400), items)))
  const t0 = Date.now(); assert.throws(() => takeApart(file)); assert.ok(Date.now() - t0 < 200, `${Date.now() - t0} ms`)
})

test('a photo taken with the phone upright stands upright', () => {
  const at = ({ matrix: [a, b, c, d, e, f] }, x, y) => [a * x + c * y + e, b * x + d * y + f]
  const flat = standing(400, 300, []); assert.deepEqual([flat.width, flat.height, at(flat, 0, 0), at(flat, 400, 300)], [400, 300, [0, 0], [400, 300]])
  // 3 quarter turns against the clock are one with it: the top left corner comes to the top right.
  const up = standing(400, 300, [['turn', 3]]); assert.deepEqual([up.width, up.height, at(up, 0, 0), at(up, 400, 0), at(up, 0, 300)], [300, 400, [300, 0], [300, 400], [0, 0]])
  const down = standing(400, 300, [['turn', 2]]); assert.deepEqual([down.width, down.height, at(down, 0, 0)], [400, 300, [400, 300]]); const left = standing(400, 300, [['turn', 1]]); assert.deepEqual([left.width, left.height, at(left, 0, 0)], [300, 400, [0, 400]])
  assert.deepEqual(at(standing(400, 300, [['mirror', 1]]), 0, 0), [400, 0]); assert.deepEqual(at(standing(400, 300, [['mirror', 0]]), 0, 0), [0, 300]); assert.deepEqual(at(standing(400, 300, [['turn', 3], ['mirror', 1]]), 0, 0), [0, 0])
})
