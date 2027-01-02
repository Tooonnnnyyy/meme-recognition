// From a file to pixels, and from pixels to a board. Nothing leaves the device.
import { imageFrom } from './image.js'
import { foundBy } from './read.js'

const SIZES = [1600, 1280, 2000], BIG = 3200           // longest side: for finding, and for the magnifier

// An <img> turns phone photos the right way up by itself. What it cannot open may be an original from an iPhone.
export async function openPhoto(source) {
  const url = typeof source === 'string' ? source : URL.createObjectURL(source); let image
  try { image = await imageFrom(url).catch(async error => { if (url === source) throw error; return (await import('./heic.js')).openHeic(source) }) } finally { if (url !== source) URL.revokeObjectURL(url) }
  const w = image.naturalWidth || image.width, h = image.naturalHeight || image.height, long = Math.max(w, h)
  const sheet = size => { const k = Math.min(1, size / long), canvas = Object.assign(document.createElement('canvas'), { width: Math.round(w * k), height: Math.round(h * k) }), c = canvas.getContext('2d', { willReadFrequently: size !== BIG }); c.imageSmoothingQuality = 'high'; c.drawImage(image, 0, 0, canvas.width, canvas.height); return canvas }
  const sizes = long > SIZES[1] ? SIZES.filter((s, k) => !k || s < long) : [long, long * 0.8], sheets = sizes.map(sheet)
  return { picture: sheets[0], big: sheet(BIG), frames: sheets.map(s => { const { data, width, height } = s.getContext('2d').getImageData(0, 0, s.width, s.height); return { data, width, height } }) }
}

// In a worker, so that the page stays awake; on the page itself where none can start, with a pause after each step.
// hear() gets what each step found out: { found, named }, { cut, busy }, { odds }, { module }.
// { failed }: a later step went wrong, and what is known by then still counts.
// { broken }: the program itself did not arrive.
export function readInBackground(frames, hear, given = null, load = () => import('./job.js')) {
  let worker = null, over = false, known = Boolean(given)
  const take = news => {
    if (over) return
    if (news.failed) { hear(known ? { failed: true } : { found: null }); return }
    if (news.found) { known = true; hear({ ...news, found: foundBy(news.found.seen, news.found.sure) }) } else hear(news)
  }
  const here = () => load().then(({ reading }) => {
    const steps = reading(frames, given), next = () => setTimeout(() => { if (over) return; try { const { value, done } = steps.next(); if (done) return; take(value[0]); next() } catch (error) { take({ failed: String(error) }) } }, 30)
    next()
  }, () => { if (!over) hear({ broken: true }) })
  try {
    worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }) => take(data); worker.onerror = e => { e.preventDefault?.(); worker.terminate(); worker = null; here() }
    worker.postMessage({ frames, given })
  } catch { here() }
  return () => { over = true; worker?.terminate() }
}
