import fs from 'node:fs'
import { createRequire } from 'node:module'
import { build } from 'esbuild'
// Renders made-up breadboards with known answers.
// node render.mjs outDir firstSeed count viewsPerBoard random pages
const { chromium } = createRequire(import.meta.url)('playwright')       // may also come from NODE_PATH
const [out, first, count, views, mode = 'random', pages = '3', board = ''] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true }); const W = 1280, H = 720
const js = (await build({ entryPoints: [new URL('./scene.js', import.meta.url).pathname], bundle: true, write: false, format: 'iife', nodePaths: [new URL('../../node_modules', import.meta.url).pathname] })).outputFiles[0].text
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); let next = +first; const end = +first + +count
await Promise.all(Array.from({ length: +pages }, async () => {
  const p = await b.newPage({ viewport: { width: W, height: H } }); p.on('pageerror', e => console.log('ERR', e.message)); await p.setContent('<body style="margin:0"></body>'); await p.addScriptTag({ content: js }); await p.evaluate(([w, h]) => window.__setup(w, h), [W, H])
  while (next < end) { const s = next++; try { const r = await p.evaluate(([s, v, m, o]) => window.__make(s, v, m, o), [s, +views, mode, board ? { board } : {}]); const n = `${out}/s${String(s).padStart(5, '0')}`; r.frames.forEach((f, i) => fs.writeFileSync(`${n}-${String(i).padStart(2, '0')}.jpg`, Buffer.from(f.jpg.split(',')[1], 'base64'))); fs.writeFileSync(`${n}.json`, JSON.stringify({ ...r.truth, width: W, height: H, xy: r.frames.map(f => f.xy), hidden: r.frames.map(f => f.hidden) })) } catch (e) { console.log('seed', s, String(e.message).slice(0, 200)) } }
})); await b.close()
