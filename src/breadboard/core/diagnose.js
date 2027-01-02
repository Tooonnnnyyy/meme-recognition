// Why does it not light? Follow the current from the pin until it stops, then look
// for the smallest move that lets it go on. Positions never matter, only which
// metal clips the legs share.
import { getBoard } from './board.js'
import { clipOf, simulate } from './circuit.js'

const LOST = 9                       // cost when no single path exists at all
export const far = (a, b) => (a && b ? Math.hypot(a.u - b.u, a.v - b.v) : 12)

// ---- what the lesson wants, in terms of the parts that are really there ----

function countTypes(parts) { const n = {}; for (const p of parts) n[p.type] = (n[p.type] || 0) + 1; return n }

function missingParts(lesson, parts) {
  const want = countTypes(lesson.parts), have = countTypes(parts)
  return Object.keys(want).filter(type => (have[type] || 0) < want[type]).map(type => ({ type, count: want[type] - (have[type] || 0) }))
}

// Which real lamp plays which part: by colour when colours tell, else from left to right.
function matchRoles(lesson, parts, board) {
  const roles = {}
  for (const type of ['led', 'button']) {
    const want = lesson.parts.filter(p => p.type === type), left = parts.filter(p => p.type === type)
    const order = p => board.byId.get(p.ends.find(e => board.byId.has(e)))?.u ?? 99
    for (const w of want) { const k = left.findIndex(p => p.id === w.id || (want.length > 1 && p.color === w.color)); if (k >= 0) roles[w.id] = left.splice(k, 1)[0].id }
    left.sort((a, b) => order(a) - order(b))
    for (const w of want) if (!roles[w.id] && left.length) roles[w.id] = left.shift().id
  }
  return roles
}

// The camera sees where wire ends go in. It does not see which two ends are one wire,
// nor where a wire that leaves the board arrives. Try every way to join them.
function* pairings(loose, pairs) {
  if (!pairs) { yield []; return }
  for (let i = 0; i < loose.length; i++) for (let j = i + 1; j < loose.length; j++) {
    for (const rest of pairings(loose.slice(i + 1).filter(p => p !== loose[j]), pairs - 1)) yield [[loose[i], loose[j]], ...rest]
  }
}

function* pinGuesses(lesson, seen) {
  const single = seen.filter(p => p.type === 'wire' && p.ends.filter(Boolean).length === 1)
  const taken = new Set(seen.flatMap(p => p.ends.filter(e => e?.startsWith('pin:'))))
  const wires = lesson.parts.filter(p => p.type === 'wire'), isPin = e => e.startsWith('pin:')
  const open = wires.flatMap(p => p.ends.filter(isPin).map(pin => ({ pin, color: p.color }))).filter(w => !taken.has(w.pin))
  const whole = seen.filter(p => p.type === 'wire' && p.ends.every(e => e && !isPin(e))).length
  const inside = Math.max(0, wires.filter(p => !p.ends.some(isPin)).length - whole)
  function* share(loose, k, left) {
    if (k === loose.length || !left.length) { yield []; return }
    for (const w of left) for (const rest of share(loose, k + 1, left.filter(x => x !== w))) yield [{ part: loose[k], ...w }, ...rest]
    if (loose.length - k > left.length) yield* share(loose, k + 1, left)
  }
  const most = Math.min(inside, single.length >> 1), least = single.length >= 2 * inside + open.length ? most : 0
  for (let n = most; n >= least; n--) for (const joined of pairings(single, n)) {
    const gone = new Set(joined.map(([, b]) => b.id)), partner = new Map(joined.map(([a, b]) => [a.id, b]))
    const parts = seen.filter(p => !gone.has(p.id)).map(p => (partner.has(p.id) ? { ...p, ends: [p.ends.find(Boolean), partner.get(p.id).ends.find(Boolean)] } : p))
    const mixed = joined.filter(([a, b]) => a.color && b.color && a.color !== b.color).length
    for (const guess of share(parts.filter(p => p.type === 'wire' && p.ends.filter(Boolean).length === 1), 0, open)) {
      const pins = new Map(guess.map(g => [g.part.id, g.pin]))
      const oddColours = mixed + guess.filter(g => g.part.color && g.part.color !== g.color).length
      yield { guess, joined, oddColours, parts: parts.map(p => (pins.has(p.id) ? { ...p, ends: p.ends.map(e => e || pins.get(p.id)) } : p)) }
    }
  }
}

// ---- how far the current gets ----

// Cheapest way from a live pin through one lamp and a resistor to ground. Walking
// through parts is free; crossing a gap costs 1 and stands for moving one leg.
function route(board, parts, lampId, state) {
  const links = []
  const clips = new Map()           // clip -> holes in use on it
  for (const part of parts) {
    const c = part.ends.map(e => clipOf(board, e))
    c.forEach((clip, k) => { if (clip) { if (!clips.has(clip)) clips.set(clip, []); clips.get(clip).push(board.byId.get(part.ends[k]) || null) } })
    if (part.type === 'button') {
      const [a, b, x, y] = c
      if (a && b) links.push({ part, a, b, ends: [0, 1] }); if (x && y) links.push({ part, a: x, b: y, ends: [2, 3] })
      if ((state.pressed || []).includes(part.id)) for (const i of [0, 1]) for (const j of [2, 3]) if (c[i] && c[j]) links.push({ part, a: c[i], b: c[j], ends: [i, j] })
    } else if (c[0] && c[1] && (part.type !== 'led' || part.id === lampId)) links.push({ part, a: c[0], b: c[1], ends: [0, 1], same: c[0] === c[1], oneWay: part.type === 'led' && part.directionKnown !== false })
  }
  const names = [...clips.keys()]
  const near = new Map()
  const gap = (a, b) => { const key = a + '|' + b; if (!near.has(key)) { let d = 99; for (const x of clips.get(a) || []) for (const y of clips.get(b) || []) d = Math.min(d, far(x, y)); near.set(key, d) } return near.get(key) }
  const key = (clip, lamp, res) => `${clip}/${+lamp}${+Boolean(res)}`
  const best = new Map(), queue = []
  const offer = (clip, lamp, res, cost, from, step) => { const k = key(clip, lamp, res); const old = best.get(k); if (old && old.cost <= cost + 1e-9) return; const node = { clip, lamp, res, cost, from, step }; best.set(k, node); queue.push(node) }
  for (const pin of ['5V', ...(state.high || [])]) if (clips.has(`pin:${pin}`)) offer(`pin:${pin}`, false, false, 0, null, null)
  while (queue.length) {
    let i = 0; for (let k = 1; k < queue.length; k++) if (queue[k].cost < queue[i].cost) i = k
    const node = queue.splice(i, 1)[0]
    if (best.get(key(node.clip, node.lamp, node.res)) !== node) continue
    if (node.clip === 'pin:GND') { if (node.lamp && node.res) return node; continue }
    for (const l of links) {
      const isLamp = l.part.type === 'led', isRes = l.part.type === 'resistor'
      if ((isLamp && node.lamp) || (isRes && node.res === l.part.id)) continue
      const after = [node.lamp || isLamp, node.res || (isRes && l.part.id)]
      const detour = isRes && node.res ? 0.4 : 0        // a second resistor is somebody else's path
      if (l.same) {                 // both legs in one clip: one of them has to go somewhere else
        if (l.a === node.clip && (isLamp || isRes)) for (const to of names) if (to !== node.clip && !to.startsWith('pin:')) offer(to, ...after, node.cost + 1 + 0.01 * gap(node.clip, to), node, { part: l.part, ends: [0, 1], gap: true, same: true })
        continue
      }
      if (l.a === node.clip) offer(l.b, ...after, node.cost + detour, node, { part: l.part, ends: l.ends })
      if (l.b === node.clip) offer(l.a, ...after, node.cost + detour + (l.oneWay ? 1 : 0), node, { part: l.part, ends: [l.ends[1], l.ends[0]], ...(l.oneWay && { gap: true, turned: true }) })  // a lamp the wrong way round is one repair
    }
    if (!node.clip.startsWith('pin:')) for (const to of names) if (to !== node.clip && !to.startsWith('pin:')) offer(to, node.lamp, node.res, node.cost + 1 + 0.01 * gap(node.clip, to), node, { gap: true })
  }
  return null
}

const steps = node => { const out = []; for (let n = node; n?.from; n = n.from) out.unshift({ ...n.step, fromClip: n.from.clip, toClip: n.clip }); return out }

// 0 = everything the lesson asks for happens; otherwise about the number of wrong legs.
function judge(lesson, roles, board, parts) {
  let cost = 0; const routes = []
  for (const check of lesson.checks) {
    const state = { high: check.high || [], pressed: (check.pressed || []).map(id => roles[id]).filter(Boolean) }
    const result = simulate({ boardId: board.id, parts, ...state })
    const wanted = new Set(check.lit.map(id => roles[id]))
    if (result.short) cost += 2
    for (const id of wanted) {
      if (!id) { cost += LOST; continue }
      const lampState = result.lamps[id].state
      if (lampState === 'lit') continue
      const path = route(board, parts, id, state)
      cost += path ? Math.max(0.5, path.cost) : LOST
      routes.push({ path, state, lamp: id })
    }
    for (const [id, l] of Object.entries(result.lamps)) if (!wanted.has(id) && l.state !== 'dark') cost += 1
  }
  return { cost, routes }
}

// Does everything happen that the lesson asks for? roles: from diagnose.
export const doesAll = (lesson, parts, roles, boardId = 'half') => judge(lesson, roles, getBoard(boardId), parts).cost === 0

// ---- the smallest repair ----

// A wire is easy to move; a lamp or resistor leg drags its other leg along.
export const STIFF = { wire: 0, resistor: 0.6, led: 0.9 }

const moveEnd = (parts, id, end, to) => parts.map(p => (p.id === id ? { ...p, ends: p.ends.map((e, k) => (k === end ? to : e)) } : p))

export function applyFix(parts, fix) {
  if (!fix) return parts
  if (fix.kind === 'turn') return parts.map(p => (p.id === fix.part ? { ...p, ends: [p.ends[1], p.ends[0]] } : p))
  return moveEnd(parts, fix.part, fix.end, fix.to)
}

function freeHole(board, clip, used, from) {
  let best = null, d = Infinity
  for (const h of board.holes) if (h.net === clip && !used.has(h.id)) { const e = far(h, from) + (from && h.row === from.row ? -0.3 : 0); if (e < d) { d = e; best = h } }
  return best
}

export function whyWrong(part, from, to, board) {
  if (part.type !== 'wire' && clipOf(board, part.ends[0]) === clipOf(board, part.ends[1])) return 'same-clip'
  if (from?.kind === 'rail' && to.kind === 'rail') return from.rail === to.rail ? 'rail-gap' : from.sign !== to.sign ? 'other-rail' : 'rail-sides'
  if (from?.kind === 'strip' && to.kind === 'strip') {
    const sameHalf = from.net.split(':')[0] === to.net.split(':')[0]
    if (!sameHalf && from.column === to.column) return 'other-half'
    if (sameHalf && Math.abs(from.column - to.column) === 1) return 'next-column'
  }
  return 'elsewhere'
}

// How many junctions differ from the drawn circuit. Two repairs may both make the
// lamp light; the one that ends up like the drawing is the one a teacher would name.
function unlikeDrawing(lesson, board, parts) {
  const junctions = list => {
    const at = new Map()
    for (const p of list) {
      const pin = p.ends.find(e => e?.startsWith('pin:')) || ''
      for (const clip of new Set(p.ends.map(e => clipOf(board, e)))) if (clip && !clip.startsWith('pin:')) { if (!at.has(clip)) at.set(clip, []); at.get(clip).push(p.type + pin) }
    }
    return [...at].map(([clip, l]) => (clip.startsWith('rail') ? 'rail ' : '') + l.sort().join('+'))
  }
  const left = junctions(lesson.parts)
  let odd = 0
  for (const j of junctions(parts)) { const k = left.indexOf(j); if (k >= 0) left.splice(k, 1); else odd++ }
  return odd + left.length
}

// Legs pulled far apart (or squeezed together) do not fit a real lamp or resistor.
export function strain(part, end, to, board) {
  const other = board.byId.get(part.ends[1 - end])
  if (!other || part.type === 'wire') return 0
  const span = far(other, to)
  return part.type === 'led' ? Math.max(0, span - 1.5) * 2 : Math.max(0, 3 - span) * 2 + Math.max(0, span - 8)
}

function findFix(lesson, roles, board, parts, now) {
  const used = new Set(parts.flatMap(p => p.ends.filter(Boolean)))
  const moves = []
  const consider = (part, end, clip) => {
    const from = board.byId.get(part.ends[end]); if (!from || from.net === clip || part.type === 'button') return
    const to = freeHole(board, clip, used, from); if (!to) return
    moves.push({ kind: 'move', part: part.id, end, from: from.id, to: to.id, distance: far(from, to) + STIFF[part.type] + strain(part, end, to, board), reason: whyWrong(part, from, to, board) })
  }
  // Where the current stops first. With several legs off, a person repairs them in the
  // order the current meets them, so a repair further on has to wait.
  const stop = steps(now.routes.find(r => r.path)?.path).find(s => s.gap), net = id => clipOf(board, id)
  const atStop = m => !stop || (m.kind === 'turn' ? parts.find(p => p.id === m.part).ends.some(e => net(e) === stop.fromClip) : [m.from, m.to].some(h => net(h) === stop.fromClip))
  const score = list => {
    let best = null
    for (const m of list) {
      const fixed = applyFix(parts, m), after = judge(lesson, roles, board, fixed).cost
      if (after > now.cost - 0.4) continue
      const rank = after * 100 + unlikeDrawing(lesson, board, fixed) * 4 + m.distance + (after > 0 && !atStop(m) ? 1e4 : 0)
      if (!best || rank < best.rank) best = { ...m, rank, after }
    }
    return best
  }
  for (const p of parts) if (p.type === 'led' && p.directionKnown !== false && p.ends[0] && p.ends[1]) moves.push({ kind: 'turn', part: p.id, reason: 'backwards', distance: 0.5 })
  const legs = parts.flatMap(part => part.ends.map((e, end) => ({ part, end, clip: clipOf(board, e) })))
  for (const { path } of now.routes) for (const s of steps(path)) if (s.gap) for (const leg of legs) { if (leg.clip === s.fromClip) consider(leg.part, leg.end, s.toClip); if (leg.clip === s.toClip) consider(leg.part, leg.end, s.fromClip) }
  let best = score(moves)
  if (!best || best.after > 0) {     // the path alone did not settle it: try every leg in every clip in use, and free columns beside it
    const pins = new Set(lesson.parts.flatMap(p => p.ends.filter(e => e.startsWith('pin:'))))
    for (const { part, end, clip } of legs) if (clip?.startsWith('pin:')) for (const pin of pins) if (pin !== clip) moves.push({ kind: 'move', part: part.id, end, from: clip, to: pin, distance: 1, reason: 'wrong-pin' })
    const clips = new Set(legs.map(l => l.clip).filter(c => c && !c.startsWith('pin:')))
    for (const name of ['T+', 'T-', 'B+', 'B-']) clips.add(`rail:${name}`)
    for (const { part, end, clip } of legs) {
      for (const c of clips) consider(part, end, c)
      const at = /^(top|bottom):(\d+)$/.exec(clip || ''); if (at) for (const by of [1, -1, 2, -2]) consider(part, end, `${at[1]}:${+at[2] + by}`)
    }
    best = score(moves)
  }
  // Two faults can hide each other, so that no single repair makes anything better. Then
  // take the one that brings the circuit closest to the drawing without doing harm.
  if (!best) {
    const odd = unlikeDrawing(lesson, board, parts), calm = now.cost + 1.1
    for (const m of moves) { const fixed = applyFix(parts, m), nearer = odd - unlikeDrawing(lesson, board, fixed), rank = m.distance - nearer * 100; if (nearer > 0 && (!best || rank < best.rank) && judge(lesson, roles, board, fixed).cost < calm) best = { ...m, rank, after: 0 } }
  }
  if (!best) return null
  const { rank, after, distance, ...fix } = best
  return fix
}

// The way the current takes through one lamp, as legs a person can touch.
// `stopsAt` is the last leg it reaches when it cannot get round.
export function trace(parts, lampId, state, boardId = 'half') {
  const path = lampId && route(getBoard(boardId), parts, lampId, { high: [], ...state })
  const legs = []; let stopsAt = null
  for (const s of steps(path)) {
    if (s.gap) { stopsAt = s.same ? s.part.ends[0] : legs.at(-1)?.to ?? s.fromClip; break }
    legs.push({ part: s.part.id, from: s.part.ends[s.ends[0]], to: s.part.ends[s.ends[1]] })
  }
  return { legs, stopsAt }
}

function tellStory(parts, now, lesson, roles, board) {
  const check = lesson.checks.find(c => c.lit.length), broken = now.routes.find(r => r.path) || null
  const state = broken?.state || { high: check?.high || [], pressed: (check?.pressed || []).map(x => roles[x]) }
  const { legs, stopsAt } = trace(parts, broken?.lamp || roles[check?.lit[0]], state, board.id)
  return { path: legs, stopsAt, state }
}

export function diagnose(lesson, seen, { boardId = 'half' } = {}) {
  const board = getBoard(boardId)
  const missing = missingParts(lesson, seen), roles = matchRoles(lesson, seen, board)
  // Equal readings: a wire inside the board is usually the short one.
  const reach = joined => joined.reduce((s, [a, b]) => s + far(board.byId.get(a.ends.find(Boolean)), board.byId.get(b.ends.find(Boolean))), 0)
  let pick = null
  for (const option of pinGuesses(lesson, seen)) {
    const now = judge(lesson, roles, board, option.parts), rank = now.cost + option.oddColours * 0.05 + unlikeDrawing(lesson, board, option.parts) * 0.01 + reach(option.joined) * 0.0001
    if (!pick || rank < pick.rank - 1e-9) pick = { ...option, now, rank }
  }
  let { parts, now } = pick
  const works = now.cost === 0
  const story = tellStory(parts, now, lesson, roles, board), broken = now.routes.map(({ lamp, state }) => ({ lamp, state }))
  // What the camera cannot see is said out loud, so that a person can look.
  const check = [...pick.joined.map(([a, b]) => ({ kind: 'pair', part: a.id, holes: [a.ends.find(Boolean), b.ends.find(Boolean)] })), ...pick.guess.map(g => ({ kind: 'pin', part: g.part.id, pin: g.pin.slice(4), hole: g.part.ends.find(Boolean) }))]
  const lit = lesson.checks.find(c => c.lit.length)
  for (const p of parts) if (p.type === 'led' && p.directionKnown === false) {
    const mine = lesson.checks.find(c => c.lit.some(id => roles[id] === p.id)) || lit
    const { currents } = simulate({ boardId, parts, high: mine.high || [], pressed: (mine.pressed || []).map(id => roles[id]) })
    if (currents[p.id]) check.push({ kind: 'long-leg', part: p.id, hole: p.ends[currents[p.id] > 0 ? 0 : 1] })
  }
  let fix = null, count = 0
  for (; now.cost > 0 && count < 5; count++) {
    const next = findFix(lesson, roles, board, parts, now); if (!next) break
    fix ||= next; parts = applyFix(parts, next); now = judge(lesson, roles, board, parts)
  }
  return { works, missing, fix, steps: works ? 0 : now.cost === 0 ? count : null, story, broken, check, parts: pick.parts, roles }
}
