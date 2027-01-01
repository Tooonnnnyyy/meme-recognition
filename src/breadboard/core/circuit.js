// What the electricity does on a breadboard: which clips are joined, which lamps
// light, how much current flows where. Direct current only, one moment at a time.
import { solve } from '../vision/homography.js'
import { getBoard } from './board.js'

const WIRE_OHMS = 0.05
const PIN_OHMS = 30                 // an Arduino Uno output pin sags about this much
const SUPPLY_OHMS = 0.2
const LEAK = 1e-9                   // keeps loose islands solvable
const FORWARD_VOLTS = { red: 1.9, orange: 2, yellow: 2, green: 2.2, blue: 3, white: 3 }
const LAMP_OHMS = 12
export const SAFE_MILLIAMPS = 30

// The metal clip (or Arduino pin) an end is plugged into; null when it hangs in the air.
export function clipOf(board, end) {
  if (!end) return null
  if (end.startsWith('pin:')) return end
  return board.byId.get(end)?.net ?? null
}

// Parts as simple two-ended links between clips.
function linksOf(board, parts, pressed) {
  const links = []
  for (const part of parts) {
    const clips = part.ends.map(end => clipOf(board, end))
    if (part.type === 'button') {
      // Legs facing each other across the channel are one piece of metal.
      const [a, b, c, d] = clips
      if (a && b) links.push({ part: null, kind: 'wire', a, b, ohms: WIRE_OHMS })
      if (c && d) links.push({ part: null, kind: 'wire', a: c, b: d, ohms: WIRE_OHMS })
      if (pressed.includes(part.id) && (a || b) && (c || d)) links.push({ part, kind: 'wire', a: a || b, b: c || d, ohms: WIRE_OHMS })
      continue
    }
    const [a, b] = clips
    if (!a || !b || a === b) continue
    if (part.type === 'wire') links.push({ part, kind: 'wire', a, b, ohms: WIRE_OHMS })
    else if (part.type === 'resistor') links.push({ part, kind: 'resistor', a, b, ohms: part.ohms || 220 })
    else if (part.type === 'led') {
      const volts = FORWARD_VOLTS[part.color] ?? 2
      links.push({ part, kind: 'led', a, b, volts, sign: 1 })
      // A camera cannot tell the long leg from the short one: let it light either way.
      if (part.directionKnown === false) links.push({ part, kind: 'led', a: b, b: a, volts, sign: -1 })
    }
  }
  return links
}

// Groups of clips joined by nothing but metal.
function joinClips(links) {
  const parent = new Map()
  const find = x => { if (!parent.has(x)) parent.set(x, x); while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x) } return x }
  for (const link of links) if (link.kind === 'wire') parent.set(find(link.a), find(link.b))
  return find
}

export function simulate({ boardId = 'half', parts, high = [], pressed = [] }) {
  const board = getBoard(boardId)
  const links = linksOf(board, parts, pressed)
  const group = joinClips(links)
  const sources = [{ node: 'pin:5V', ohms: SUPPLY_OHMS }, ...high.map(pin => ({ node: `pin:${pin}`, ohms: PIN_OHMS }))]
  const shortFrom = sources.filter(s => group(s.node) === group('pin:GND')).map(s => s.node.slice(4))

  const index = new Map()
  const add = node => { if (node !== 'pin:GND' && !index.has(node)) index.set(node, index.size) }
  sources.forEach(s => add(s.node)); links.forEach(l => { add(l.a); add(l.b) })
  const n = index.size
  const lampLinks = links.filter(l => l.kind === 'led')
  const on = new Set()
  let volts = new Array(n).fill(0)
  const at = node => (node === 'pin:GND' ? 0 : volts[index.get(node)])

  for (let round = 0; round < 4 * lampLinks.length + 2; round++) {
    const G = Array.from({ length: n }, (_, i) => { const row = new Array(n).fill(0); row[i] = LEAK; return row })
    const I = new Array(n).fill(0)
    const join = (a, b, g) => {
      const i = index.get(a), j = index.get(b)
      if (i !== undefined) G[i][i] += g
      if (j !== undefined) G[j][j] += g
      if (i !== undefined && j !== undefined) { G[i][j] -= g; G[j][i] -= g }
    }
    for (const s of sources) { const i = index.get(s.node); G[i][i] += 1 / s.ohms; I[i] += 5 / s.ohms }
    for (const link of links) {
      if (link.kind !== 'led') { join(link.a, link.b, 1 / link.ohms); continue }
      if (!on.has(link)) continue
      join(link.a, link.b, 1 / LAMP_OHMS)
      const push = link.volts / LAMP_OHMS
      if (link.a !== 'pin:GND') I[index.get(link.a)] += push
      if (link.b !== 'pin:GND') I[index.get(link.b)] -= push
    }
    volts = solve(G, I) || volts
    // Switch the one lamp that disagrees most with its assumed state.
    let worst = null, by = 1e-6
    for (const link of lampLinks) {
      const spare = at(link.a) - at(link.b) - link.volts
      const wrong = on.has(link) ? -spare : spare
      if (wrong > by) { by = wrong; worst = link }
    }
    if (!worst) break
    if (on.has(worst)) on.delete(worst); else on.add(worst)
  }

  const currents = {}, lamps = {}
  for (const part of parts) { currents[part.id] = 0; if (part.type === 'led') lamps[part.id] = { state: 'dark', milliamps: 0 } }
  for (const link of links) {
    if (!link.part) continue
    const drop = at(link.a) - at(link.b)
    const amps = link.kind === 'led' ? (on.has(link) ? (drop - link.volts) / LAMP_OHMS : 0) : drop / link.ohms
    const milliamps = Math.abs(amps) < 1e-6 ? 0 : amps * 1000
    if (link.kind !== 'led') { currents[link.part.id] = milliamps; continue }
    if (!milliamps) continue
    currents[link.part.id] = milliamps * link.sign
    lamps[link.part.id] = { milliamps, state: milliamps > SAFE_MILLIAMPS ? 'overloaded' : milliamps >= 1 ? 'lit' : milliamps > 0.05 ? 'dim' : 'dark' }
  }
  const bypassed = parts.filter(p => p.type !== 'button' && p.ends[0] && p.ends[1] && clipOf(board, p.ends[0]) === clipOf(board, p.ends[1])).map(p => p.id)
  const clips = Object.fromEntries([...index.keys(), 'pin:GND'].map(node => [node, { volts: at(node), group: group(node) }]))
  return { lamps, currents, clips, bypassed, short: shortFrom.length > 0, shortFrom }
}
