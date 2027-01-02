// Finds a place for the names beside the holes they belong to.
const COVERS = 100, OUTSIDE = 60, RING = 10
const over = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]
const hits = ({ x, y, r }, b) => Math.hypot(x - Math.max(b[0], Math.min(b[2], x)), y - Math.max(b[1], Math.min(b[3], y))) < r

// labels: [{ text, spots: [[x, y], …], from }], the best spot first. Each gets the first one
// where it covers no other name and no ring and stays inside the window; if there is none, the
// least bad one. from: the hole it names; a spot too close to its ring moves straight away from
// it, as far as it has to. wide(text), high: how large a name is drawn.
export function layNames(labels, { wide, high, rings = [], inside = null }) {
  const taken = []
  return labels.map(label => {
    const w = wide(label.text) / 2, h = high / 2, box = ([x, y]) => [x - w, y - h, x + w, y + h], own = label.from && rings.find(({ x, y }) => Math.hypot(x - label.from[0], y - label.from[1]) < 1)
    const clear = ([x, y]) => { if (!own) return [x, y]; const l = Math.hypot(x - own.x, y - own.y) || 1, a = (x - own.x) / l, b = (y - own.y) / l, step = high / 20; let at = [x, y]; for (let far = l; hits({ ...own, r: own.r + step }, box(at)) && far < l + 40 * high; far += step) at = [own.x + a * far, own.y + b * far]; return at }
    const cost = spot => { const b = box(spot), out = inside && (b[0] < inside[0] || b[1] < inside[1] || inside[2] < b[2] || inside[3] < b[3]); return taken.filter(t => over(t, b)).length * COVERS + (out ? OUTSIDE : 0) + rings.filter(r => hits(r, b)).length * RING }
    const at = label.spots.map(clear).reduce((best, spot) => (cost(spot) < cost(best) ? spot : best)); taken.push(box(at)); return { ...label, at }
  })
}
