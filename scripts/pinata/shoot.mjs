// PROTOTYPE tooling — screenshots of a piñata animal route for the builder/verifier loop (docs/pinata-animals.md).
// Needs the dev server on :3003 (`pnpm animales`, or set PINATA_URL). Waits for the baked model (/__pinata/bake) and
// for the scene's GL counts to hold still for 15 frames (3.5 s at most); exits 1 on any page error, console error or
// failed bake, and on a bake that was never requested or is still pending after PINATA_BAKE_WAIT ms (default 180000).
// Every page prints its settled triangle and draw-call counts as a `[perf]` line.
//
// usage: node scripts/pinata/shoot.mjs <route> <out-prefix> <shot> [<shot> ...]
//   <shot> = <name>:<view>[+query]:full           the whole 1280×960 frame (frozen pose)      → <out-prefix>-<name>.png
//          | <name>:<view>[+query]:<x>,<y>,<w>,<h> a close-up clip (CSS px), captured at 3×      → <out-prefix>-<name>.png
//          | <name>:<view>[+query]:walk            4 frames of the live animation, side by side → <out-prefix>-<name>.png
//   [+query] extra search params, comma-separated: side+paper=tiles,knobs=relief:0.7
// e.g. node scripts/pinata/shoot.mjs /prototype/burro /tmp/burro/r1 side:side:full front:front:full \
//        face:threequarter:700,250,400,300 walk:side:walk
import { chromium } from 'playwright-core'
import { readFileSync, unlinkSync } from 'node:fs'
import { setPriority } from 'node:os'
import { fileURLToPath } from 'node:url'
import { acquire } from './slot.mjs'

const BASE = process.env.PINATA_URL ?? 'http://localhost:3003'
/** how long a bake may take, from the page load (ms): a first load after an edit rebuilds the model on the server */
const BAKE_WAIT = Number(process.env.PINATA_BAKE_WAIT ?? 180000)
/** the GL counter every page gets (scripts/perf/glcount.js), for the settle signal and the [perf] line */
const GLCOUNT = fileURLToPath(new URL('../perf/glcount.js', import.meta.url))
/** the walk strip's step between frames (ms): PINATA_WALK_MS, e.g. a quarter of a fast cycle */
const WALK_MS = Number(process.env.PINATA_WALK_MS ?? 260)
const [route, out, ...specs] = process.argv.slice(2)
if (!route || !out || !specs.length) {
  console.error('usage: node scripts/pinata/shoot.mjs <route> <out-prefix> <name>:<view>[+query]:full|x,y,w,h|walk ...')
  process.exit(2)
}

const shots = specs.map((s) => {
  const [name, viewq, how] = s.split(':')
  const [view, extra = ''] = viewq.split('+')
  const query = [`view=${view}`, ...(how === 'walk' ? [] : ['freeze=1']), ...(extra ? extra.split(',') : [])].join('&')
  const clip = how === 'full' || how === 'walk' ? null : (([x, y, width, height]) => ({ x, y, width, height }))(how.split(',').map(Number))
  return { name, query, walk: how === 'walk', clip }
})

// one of a few machine-wide shoot slots (slot.mjs), at low priority (Chrome inherits it): parallel builders queue here
// instead of opening ten browsers at once
await acquire('shoot')
setPriority(10)

// macOS: the installed Chrome on Metal. Elsewhere (a Linux container): PINATA_CHROME or Playwright's Chromium, WebGL
// through SwiftShader.
const browser = await chromium.launch(
  process.platform === 'darwin'
    ? { channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] }
    : {
        executablePath: process.env.PINATA_CHROME ?? '/opt/pw-browsers/chromium',
        args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
      },
)
let errors = 0

/**
 * A page at `query`, once its baked model has arrived and the scene's GL counts (draws, triangles, programs, textures,
 * buffers) have held still for 15 frames. A bake that was never requested, or is still pending after BAKE_WAIT, is an
 * error: the frame would be blank.
 */
async function open(query, scale) {
  const p = await browser.newPage({ viewport: { width: 1280, height: 960 }, deviceScaleFactor: scale })
  // the dev server builds a shot's bakes after a browsing page's and before prefetches (scripts/pinata-bake-plugin.ts).
  // On the bake requests only: on a cross-origin fetch the header would force a CORS preflight
  await p.route('**/__pinata/bake*', (r) => r.continue({ headers: { ...r.request().headers(), 'x-pinata-bake-priority': 'shoot' } }))
  p.on('pageerror', (e) => (errors++, console.log(query, 'pageerror', e.message)))
  p.on('console', (m) => m.type() === 'error' && (errors++, console.log(query, 'console', m.text().slice(0, 400))))
  let pending = 0
  let seen = 0
  p.on('request', (r) => r.url().includes('__pinata/bake') && (pending++, seen++))
  p.on('requestfinished', (r) => r.url().includes('__pinata/bake') && pending--)
  // a recheck after a hot update that got its 304 comes through as failed (net::ERR_ABORTED): not an error
  p.on('requestfailed', (r) => r.url().includes('__pinata/bake') && (pending--, r.headers()['if-none-match'] || errors++))
  await p.addInitScript({ path: GLCOUNT })
  await p.goto(`${BASE}${route}?${query}`)
  // the first load after an edit rebuilds the model on the server (seconds, up to ~20 s for a fine mesh)
  const t0 = Date.now()
  while ((seen === 0 || pending > 0) && Date.now() - t0 < BAKE_WAIT) await p.waitForTimeout(200)
  if (seen === 0) (errors++, console.log(query, `no bake requested in ${BAKE_WAIT / 1000} s`))
  else if (pending > 0) (errors++, console.log(query, `bake still pending after ${BAKE_WAIT / 1000} s`))
  // the model mounts within a few frames of its bake: the counts change until it has, and the window starts here
  await p.evaluate(() => window.__glcount.mark())
  const settled = await p.waitForFunction(() => window.__glcount.stable(15), null, { timeout: 3500, polling: 'raf' }).then(
    () => true,
    () => false,
  )
  if (!settled) console.log(query, 'not settled in 3.5 s (shooting anyway)')
  const { triangles, calls } = await p.evaluate(() => window.__glcount.median(15))
  console.log(`[perf] ${query}: ${triangles} triangles, ${calls} calls (GL counts, ${settled ? 'settled' : 'fallback'})`)
  return p
}

async function walkStrip(p, path) {
  const frames = []
  for (let i = 0; i < 4; i++) {
    const f = `${path}.f${i}.png`
    await p.screenshot({ path: f })
    frames.push(f)
    await p.waitForTimeout(WALK_MS)
  }
  const img = (f) => 'data:image/png;base64,' + readFileSync(f).toString('base64')
  const g = await browser.newPage({ viewport: { width: 4 * 404, height: 310 } })
  await g.setContent(`<body style="margin:0;display:flex;gap:4px;background:#ddd">${frames.map((f) => `<img src=${img(f)} style=width:400px>`).join('')}</body>`)
  await g.waitForTimeout(300)
  await g.screenshot({ path, fullPage: true })
  await g.close()
  frames.forEach((f) => unlinkSync(f))
}

// one page per distinct query, at most PAGES open at once (each is a WebGL context: a run with 25 queries opened all
// 25 together, hit Chrome's context limit and came back blank); clips at 3× device pixels, full frames at CSS size
const PAGES = Number(process.env.PINATA_SHOOT_PAGES ?? 4)
const queue = [...Map.groupBy(shots, (s) => s.query)]
await Promise.all(
  Array.from({ length: Math.min(PAGES, queue.length) }, async () => {
    for (let next; (next = queue.shift()); ) {
      const [query, list] = next
      const p = await open(query, list.some((s) => s.clip) ? 3 : 1)
      for (const s of list) {
        const path = `${out}-${s.name}.png`
        if (s.walk) await walkStrip(p, path)
        else await p.screenshot(s.clip ? { path, clip: s.clip } : { path, scale: 'css' })
      }
      await p.close()
    }
  }),
)
await browser.close()
console.log(`${shots.length} shots → ${out}-*.png (${errors} errors)`)
if (errors) process.exit(1)
