// From "what might be in each hole" to "these parts are on the board".
// One hole alone is easy to misread. A lamp has two legs close together, a button
// has four in a fixed pattern, and a lesson has a known number of each part. Looking
// for the set of parts that explains all holes at once removes most misreadings.
import { getBoard } from './board.js'

const CLASS = { jumper: 1, flat: 2, resistor: 3, led: 4, button: 5, other: 6 }
const SMALL = 0.004
const KINDS = ['button', 'led', 'resistor']
// What it costs to claim a part: little if the lesson asks for it, a lot if it does not.
const ASKED = { button: 1, led: 0.6, resistor: 0.6, wire: 0.3, other: 2.6 }
const UNASKED = { button: 9, led: 6, resistor: 6, wire: 3, other: 2.6 }
const FREE = { button: 4, led: 3.5, resistor: 3.5, wire: 2.2, other: 2.6 }

const odds = (p, c) => Math.log((p[c] + SMALL) / (p[0] + SMALL))

// How unusual is it for a real part to span these two holes?
function stretch(type, a, b) {
  const d = Math.hypot(a.u - b.u, a.v - b.v)
  if (type === 'led') return d > 4.6 ? Infinity : (a.v === b.v ? [0, 0, 0.5, 1.6, 3, 5][Math.round(d)] : 1.2 + Math.max(0, d - 2) * 0.5)
  return d > 16 || d < 0.9 ? Infinity : d < 2.5 ? 1.8 : Math.abs(d - 4.5) * 0.12 + Math.max(0, d - 8) * 0.4
}

function candidates(type, holes, board) {
  const c = CLASS[type], out = []
  if (type === 'button') {
    for (let k = 1; k <= board.columns - 2; k++) {
      const ends = [`f${k}`, `e${k}`, `f${k + 2}`, `e${k + 2}`], seen = ends.map(id => holes.get(id))
      if (seen.filter(Boolean).length < 3) continue
      out.push({ type, ends, score: seen.reduce((s, h) => s + (h ? odds(h.p, c) : -1.5), 0) })
    }
  } else {
    const list = [...holes.values()].filter(h => odds(h.p, c) > -2.5)
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const far = stretch(type, list[i].hole, list[j].hole); if (far === Infinity) continue
      out.push({ type, ends: [list[i].hole.id, list[j].hole.id], score: odds(list[i].p, c) + odds(list[j].p, c) - far })
    }
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 36)
}

// Returns the best few readings of the board, best first: [{ parts, score }].
export function assemble(evidence, { boardId = 'half', want = null, keep = 6, beam = 48 } = {}) {
  const board = getBoard(boardId)
  const count = {}
  for (const p of want || []) { if (p.type === 'wire') count.wire = (count.wire || 0) + p.ends.filter(e => board.byId.has(e)).length; else count[p.type] = (count[p.type] || 0) + 1 }
  const price = (type, nth) => (!want ? FREE[type] : nth < (count[type] || 0) ? ASKED[type] : UNASKED[type])
  const holes = new Map()
  const loudness = p => Math.max(...p.slice(1).map((_, k) => odds(p, k + 1)))
  const loud = [...evidence].filter(([id]) => board.byId.has(id)).map(([id, p]) => ({ hole: board.byId.get(id), p: Array.from(p), loud: 0 }))
  for (const h of loud) h.loud = loudness(h.p)
  for (const h of loud.filter(h => h.loud > -2.5).sort((a, b) => b.loud - a.loud).slice(0, 70)) holes.set(h.hole.id, h)

  let states = [{ parts: [], used: new Set(), score: 0 }]
  for (const type of KINDS) {
    const list = candidates(type, holes, board), most = (count[type] || 0) + (want ? 1 : 8)
    let open = states.map(s => ({ ...s, next: 0, n: 0 })), done = [...states]
    for (let round = 0; round < most && open.length; round++) {
      const grown = []
      for (const s of open) for (let k = s.next; k < list.length; k++) {
        const part = list[k], gain = part.score - price(type, s.n)
        if (gain <= 0 || part.ends.some(e => s.used.has(e))) continue
        grown.push({ parts: [...s.parts, part], used: new Set([...s.used, ...part.ends]), score: s.score + gain, next: k + 1, n: s.n + 1 })
      }
      open = grown.sort((a, b) => b.score - a.score).slice(0, beam)
      done.push(...open)
    }
    states = done.sort((a, b) => b.score - a.score).slice(0, beam)
  }
  // Wires show up as single ends; parts this page does not know are kept as "other".
  for (const s of states) {
    const rest = [...holes.values()].filter(h => !s.used.has(h.hole.id)).map(h => ({ h, wire: Math.max(odds(h.p, 1), odds(h.p, 2)), other: odds(h.p, 6) })).sort((a, b) => b.wire - a.wire)
    let n = 0
    for (const { h, wire, other } of rest) {
      const asWire = wire - price('wire', n), asOther = other - ASKED.other
      if (Math.max(asWire, asOther) <= 0) continue
      const type = asWire >= asOther ? 'wire' : 'other'
      if (type === 'wire') n++
      s.parts = [...s.parts, { type, ends: [h.hole.id] }]; s.score += Math.max(asWire, asOther)
    }
  }
  const names = new Set()
  return states.sort((a, b) => b.score - a.score).map(s => ({ score: s.score, parts: name(s.parts, board) })).filter(r => { const key = r.parts.map(p => p.type + p.ends.join()).sort().join(';'); return !names.has(key) && names.add(key) }).slice(0, keep)
}

// Names run from left to right, so they stay the same while the board moves.
function name(parts, board) {
  const where = p => Math.min(...p.ends.map(e => board.byId.get(e).u * 20 + board.byId.get(e).v)), n = {}
  return parts.map(p => ({ type: p.type, ends: [...p.ends], at: where(p) })).sort((a, b) => a.at - b.at)
    .map(({ at, ...p }) => ({ id: `${p.type}-${n[p.type] = (n[p.type] || 0) + 1}`, ...p }))
}

// Places where another reading is almost as good: a person should have a look there.
export function doubts(readings, margin = 1.4) {
  const [best, ...others] = readings, out = new Map()
  if (!best) return []
  const key = p => p.type + [...p.ends].sort().join()
  for (const other of others) {
    if (best.score - other.score > margin) continue
    const mine = best.parts.filter(p => !other.parts.some(q => key(q) === key(p))), theirs = other.parts.filter(p => !best.parts.some(q => key(q) === key(p)))
    for (const p of mine) {
      const q = theirs.find(x => x.type === p.type && (x.ends.length === 1 || x.ends.some(e => p.ends.includes(e)))); if (!q) continue
      const from = p.ends.filter(e => !q.ends.includes(e)), to = q.ends.filter(e => !p.ends.includes(e))
      if (from.length !== 1 || to.length !== 1) continue
      const id = `${p.id}:${from[0]}`; if (!out.has(id)) out.set(id, { part: p.id, type: p.type, hole: from[0], options: [from[0]] })
      if (!out.get(id).options.includes(to[0])) out.get(id).options.push(to[0])
    }
  }
  return [...out.values()]
}
