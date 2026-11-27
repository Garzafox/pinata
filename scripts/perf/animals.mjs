// PROTOTYPE tooling — the animal gate (docs/perf-review-2026-10-15.md, "Animal gate in the builder loop"): each
// animal page's triangles and draw calls, counted from the GL calls and held against the budget the pinata-animal
// skill sets (step 9, Geometry budget: ~25k triangles, ~15 draw calls), which scripts/perf/baseline.json carries
// as budgets.animal.
// The counts are what the animation panel's <SceneStats> shows (everything drawn: the piñata, its eyes and flaps, the
// shadow pass), read from scripts/perf/glcount.js instead of the panel, so a frozen route (no panel) counts too.
//
// usage: node scripts/perf/animals.mjs <route> [<query> ...] [--json]
//        node scripts/perf/animals.mjs --all [--json]
//   <query>  extra search params of one page, e.g. variant=B or variant=B&palette=C; no query is one page as it is
//   --all    every animal route in AnimPanel.tsx's PINATAS list (read, never imported), entry by entry; the entries
//            marked `human: true` are skipped (the people have their own skill and budget)
//   --json   the results as JSON on stdout (the table goes to stderr)
// e.g. node scripts/perf/animals.mjs /prototype/conejo variant=A variant=B variant=C
//
// OK at or under the budget; WARN over it; FAIL above budget × (1 + over): 27.5k triangles, 16.5 calls (so 17 and up),
// or on any page error (exit 1). A page waits for its /__pinata/bake requests as shoot.mjs does (a bake that is never
// requested or still pending at the timeout is an error), then counts the median of 15 identical frames, 3.5 s at most.
// Needs the dev server on :3003 (`pnpm animales`, or PINATA_URL). It takes a shoot slot of its own and runs at low
// priority, so it is not wrapped in `slot.mjs shoot`.
import { chromium } from 'playwright-core'
import { readFileSync } from 'node:fs'
import { setPriority } from 'node:os'
import { fileURLToPath } from 'node:url'
import { acquire } from '../pinata/slot.mjs'

const BASE = process.env.PINATA_URL ?? 'http://localhost:3003'
/** how long a bake may take, from the page load (ms), as in shoot.mjs */
const BAKE_WAIT = Number(process.env.PINATA_BAKE_WAIT ?? 180000)
const PAGES = Number(process.env.PINATA_SHOOT_PAGES ?? 4)
const GLCOUNT = fileURLToPath(new URL('./glcount.js', import.meta.url))
const PANEL = fileURLToPath(new URL('../../src/pinata/prototype/paper/AnimPanel.tsx', import.meta.url))
const baseline = JSON.parse(readFileSync(new URL('./baseline.json', import.meta.url), 'utf8'))
const { triangles: TRI, calls: CALLS, over: OVER } = baseline.budgets.animal

const args = process.argv.slice(2)
const json = args.includes('--json')
const all = args.includes('--all')
const [route, ...queries] = args.filter((a) => !a.startsWith('--'))
if (all ? !!route : !route) {
  console.error(
    'usage: node scripts/perf/animals.mjs <route> [<query> ...] [--json]\n' +
      '       node scripts/perf/animals.mjs --all [--json]',
  )
  process.exit(2)
}

/** PINATAS' entries, each `{ … to: '/prototype/<x>' … }` object; the people are skipped, not gated */
function pinatas() {
  const src = readFileSync(PANEL, 'utf8')
  const start = src.indexOf('export const PINATAS')
  const list = src.slice(start, src.indexOf('] as const', start))
  const routes = []
  const skipped = []
  for (const entry of list.match(/\{[^{}]*\bto: '[^']+'[^{}]*\}/g) ?? []) {
    const to = entry.match(/\bto: '([^']+)'/)[1]
    ;(/\bhuman: true\b/.test(entry) ? skipped : routes).push(to)
  }
  return { routes, skipped }
}

const pages = []
if (all) {
  const { routes, skipped } = pinatas()
  if (!routes.length) {
    console.error(`no animal routes parsed from ${PANEL}`)
    process.exit(2)
  }
  for (const r of routes) pages.push({ route: r, query: '' })
  const humans = skipped.map((s) => s.replace('/prototype/', '')).join(', ')
  console.error(`${routes.length} animal routes; skipped (human): ${humans}`)
} else for (const q of queries.length ? queries : ['']) pages.push({ route, query: q })

await acquire('shoot')
setPriority(10)

// macOS: the installed Chrome on Metal. Elsewhere: as shoot.mjs does
const browser = await chromium.launch(
  process.platform === 'darwin'
    ? { channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] }
    : {
        executablePath: process.env.PINATA_CHROME ?? '/opt/pw-browsers/chromium',
        args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
      },
)

/** One page: its baked model has arrived and its GL counts have held still for 15 frames (or 3.5 s ran out). */
async function count({ route, query }) {
  const p = await browser.newPage({ viewport: { width: 1280, height: 960 } })
  const errors = []
  p.on('pageerror', (e) => errors.push('pageerror ' + e.message))
  p.on('console', (m) => m.type() === 'error' && errors.push('console ' + m.text().slice(0, 200)))
  let pending = 0
  let seen = 0
  p.on('request', (r) => r.url().includes('__pinata/bake') && (pending++, seen++))
  p.on('requestfinished', (r) => r.url().includes('__pinata/bake') && pending--)
  // a recheck after a hot update that got its 304 comes through as failed (net::ERR_ABORTED): not an error
  p.on('requestfailed', (r) => r.url().includes('__pinata/bake') && (pending--, r.headers()['if-none-match'] || errors.push('bake failed')))
  try {
    await p.addInitScript({ path: GLCOUNT })
    const res = await p.goto(`${BASE}${route}?view=side&freeze=1${query ? '&' + query : ''}`)
    // a route that isn't there fails now, not after the bake timeout
    if (res && !res.ok()) throw new Error(`${route}: HTTP ${res.status()}`)
    const t0 = Date.now()
    while ((seen === 0 || pending > 0) && Date.now() - t0 < BAKE_WAIT) await p.waitForTimeout(200)
    if (seen === 0) errors.push(`no bake requested in ${BAKE_WAIT / 1000} s`)
    else if (pending > 0) errors.push(`bake still pending after ${BAKE_WAIT / 1000} s`)
    // the model mounts within a few frames of its bake: the counts change until it has, and the window starts here
    await p.evaluate(() => window.__glcount.mark())
    const settled = await p
      .waitForFunction(() => window.__glcount.stable(15), null, { timeout: 3500, polling: 'raf' })
      .then(
        () => true,
        () => false,
      )
    const { triangles, calls } = await p.evaluate(() => window.__glcount.median(15))
    if (!triangles) errors.push('nothing drawn')
    const failing = errors.length || triangles > TRI * (1 + OVER) || calls > CALLS * (1 + OVER)
    const verdict = failing ? 'fail' : triangles > TRI || calls > CALLS ? 'warn' : 'ok'
    return { route, query, triangles, calls, verdict, settled, ...(errors.length ? { errors } : {}) }
  } catch (e) {
    const errs = [...errors, String(e.message ?? e).slice(0, 200)]
    return { route, query, triangles: 0, calls: 0, verdict: 'fail', errors: errs }
  } finally {
    await p.close()
  }
}

// at most PAGES open at once (each is a WebGL context)
const t0 = Date.now()
const queue = [...pages]
const results = []
await Promise.all(
  Array.from({ length: Math.min(PAGES, queue.length) }, async () => {
    for (let next; (next = queue.shift()); ) results.push(await count(next))
  }),
)
await browser.close()

const order = new Map(pages.map((p, i) => [p.route + '?' + p.query, i]))
results.sort((a, b) => order.get(a.route + '?' + a.query) - order.get(b.route + '?' + b.query))
const w = Math.max(...results.map((r) => r.route.length))
const wq = Math.max(5, ...results.map((r) => r.query.length))
const rows = results.map((r) => {
  const counts = `${String(r.triangles).padStart(7)} tri  ${String(r.calls).padStart(3)} calls`
  const unsettled = r.settled === false ? '  (not settled in 3.5 s)' : ''
  const errs = r.errors ? '  ' + r.errors.join('; ') : ''
  return `${r.route.padEnd(w)}  ${r.query.padEnd(wq)}  ${counts}  ${r.verdict.toUpperCase()}${unsettled}${errs}`
})
const tally = (v) => results.filter((r) => r.verdict === v).length
const secs = ((Date.now() - t0) / 1000).toFixed(1)
const limits = `fails above ${Math.round(TRI * (1 + OVER))} / ${CALLS * (1 + OVER)}`
const summary =
  `${results.length} pages in ${secs} s: ${tally('ok')} ok, ${tally('warn')} warn, ${tally('fail')} FAIL ` +
  `(budget ${TRI} triangles / ${CALLS} calls, ${limits})`
// the table is the output, or on stderr when stdout carries the JSON
;(json ? console.error : console.log)([`${'route'.padEnd(w)}  ${'query'.padEnd(wq)}`, ...rows, summary].join('\n'))
if (json) console.log(JSON.stringify(results, null, 2))
if (tally('fail')) process.exit(1)
