// PROTOTYPE tooling — pre-bakes the piñata models into static files for a production build (see
// src/pinata/prototype/paper/bake.ts). The dev server bakes on request; a build has no server, so every model a page
// can ask for is built here ahead of time.
//
// usage: node scripts/pinata/bake-static.mjs collect   (needs the dev server on :3003, or set PINATA_URL)
//          opens every /prototype/<animal> page in each of its views and records the models they request, with
//          their exact arguments, in scripts/pinata/bakes.json (commit it: it is the list the bake step builds)
//        node scripts/pinata/bake-static.mjs bake
//          builds every model in bakes.json in Node and writes public/pinata/<name>-<hash>.bin (+ .gz and .br for
//          servers that serve precompressed files: nginx.conf's gzip_static), named by src/pinata/prototype/paper/bakeKey.ts; then `pnpm build`
//          copies them into the site.
// Re-run `collect` after changing what a page passes to useBaked (a new view, new eye scale…), and `bake` after
// changing a model.
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { brotliCompressSync, constants, gzipSync } from 'node:zlib'

const ROOT = new URL('../..', import.meta.url).pathname
const MANIFEST = join(ROOT, 'scripts/pinata/bakes.json')
const OUT = join(ROOT, 'public/pinata')
const BASE = process.env.PINATA_URL ?? 'http://localhost:3003'

const mode = process.argv[2]
if (mode === 'collect') await collect()
else if (mode === 'bake') await bake()
else {
  console.error('usage: node scripts/pinata/bake-static.mjs collect | bake')
  process.exit(2)
}

/** Each piñata page's views, read from its route's `view: z.enum([...])` (or the array constant it names). */
function pages() {
  const routes = join(ROOT, 'src/routes')
  const arrays = sourceConstants(join(ROOT, 'src/pinata'))
  return readdirSync(routes)
    .filter((f) => /^prototype\.[\w-]+\.tsx$/.test(f))
    .map((f) => {
      const src = readFileSync(join(routes, f), 'utf8')
      const m = src.match(/view:\s*z\.enum\(\s*(\[[^\]]*\]|\w+)/)
      const list = !m ? null : m[1].startsWith('[') ? m[1] : arrays.get(m[1])
      const views = list ? [...list.matchAll(/'([\w-]+)'/g)].map((v) => v[1]) : [null]
      return { path: `/${f.replace(/\.tsx$/, '').replace('.', '/')}`, views }
    })
}

/** `export const NAME = [...]` array literals anywhere under `dir`, by name. */
function sourceConstants(dir) {
  const out = new Map()
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name)
      if (e.isDirectory()) walk(p)
      else if (/\.tsx?$/.test(e.name)) for (const m of readFileSync(p, 'utf8').matchAll(/const (\w+) = (\[[^\]]*\])/g)) out.set(m[1], m[2])
    }
  }
  walk(dir)
  return out
}

async function collect() {
  const { chromium } = await import('playwright-core')
  const { acquire } = await import('./slot.mjs')
  const { setPriority } = await import('node:os')
  // one of a few machine-wide shoot slots (slot.mjs), at low priority (Chrome inherits it); `bake` is Node-only
  await acquire('shoot')
  setPriority(10)
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] })
  /** key → { name, args, from: [page?view] } */
  const found = new Map()
  let failed = 0
  for (const { path, views } of pages()) {
    for (const view of views) {
      const url = `${BASE}${path}${view ? `?view=${view}` : ''}`
      const p = await browser.newPage({ viewport: { width: 1280, height: 960 } })
      let pending = 0
      p.on('request', (r) => {
        if (!r.url().includes('/__pinata/bake')) return
        pending++
        const q = new URL(r.url()).searchParams
        const name = q.get('name')
        const args = q.get('args')
        const key = `${name}:${args}`
        if (!found.has(key)) found.set(key, { name, args, from: [] })
        found.get(key).from.push(`${path}${view ? `?view=${view}` : ''}`)
      })
      p.on('requestfinished', (r) => r.url().includes('/__pinata/bake') && pending--)
      // a recheck after a hot update that got its 304 comes through as failed (net::ERR_ABORTED): not an error
      p.on('requestfailed', (r) => {
        if (!r.url().includes('/__pinata/bake')) return
        pending--
        if (r.headers()['if-none-match']) return
        failed++
        console.log('failed', r.url().slice(0, 120))
      })
      await p.goto(url)
      // a page asks for its models as soon as it mounts; the first bake after an edit takes seconds on the server
      const t0 = Date.now()
      await p.waitForTimeout(2500)
      while (pending > 0 && Date.now() - t0 < 180000) await p.waitForTimeout(250)
      await p.close()
      console.log(`${url} → ${found.size} models so far`)
    }
  }
  await browser.close()
  const list = [...found.values()].sort((a, b) => a.name.localeCompare(b.name) || a.args.localeCompare(b.args))
  writeFileSync(MANIFEST, JSON.stringify(list, null, 2) + '\n')
  console.log(`${list.length} models → ${MANIFEST}${failed ? ` (${failed} requests failed)` : ''}`)
  if (failed) process.exit(1)
}

async function bake() {
  const list = JSON.parse(readFileSync(MANIFEST, 'utf8'))
  const { createServer } = await import('vite')
  // the builders are TypeScript: load them through Vite, as the dev server's bake endpoint does
  const server = await createServer({ root: ROOT, configFile: false, logLevel: 'warn', appType: 'custom', server: { middlewareMode: true, hmr: false } })
  try {
    const { bakers } = await server.ssrLoadModule('/src/pinata/prototype/paper/bakers.ts')
    const { serialize } = await server.ssrLoadModule('/src/pinata/prototype/paper/bake.ts')
    const { bakedFile } = await server.ssrLoadModule('/src/pinata/prototype/paper/bakeKey.ts')
    rmSync(OUT, { recursive: true, force: true })
    let total = 0
    let totalBr = 0
    const skipped = []
    for (const { name, args } of list) {
      const baker = bakers[name]
      // a model another branch or session hasn't landed yet: its page falls back to building in the browser
      if (!baker) {
        skipped.push(name)
        continue
      }
      const t0 = performance.now()
      const built = baker.build(...JSON.parse(args))
      const bin = serialize(baker.pack ? baker.pack(built) : built)
      const file = join(ROOT, 'public', bakedFile(name, args))
      mkdirSync(OUT, { recursive: true })
      writeFileSync(file, bin)
      const gz = gzipSync(bin, { level: 9 })
      const br = brotliCompressSync(bin, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: bin.length } })
      writeFileSync(`${file}.gz`, gz)
      writeFileSync(`${file}.br`, br)
      total += bin.length
      totalBr += br.length
      const mb = (n) => (n / 1e6).toFixed(2)
      console.log(`${bakedFile(name, args)}  ${Math.round(performance.now() - t0)} ms  ${mb(bin.length)} MB (gzip ${mb(gz.length)}, br ${mb(br.length)})`)
    }
    console.log(`${list.length - skipped.length} models, ${(total / 1e6).toFixed(1)} MB (brotli ${(totalBr / 1e6).toFixed(1)} MB) → public/pinata/`)
    if (skipped.length) console.warn(`skipped, no such model in paper/bakers.ts: ${skipped.join(', ')}`)
  } finally {
    await server.close()
  }
}
