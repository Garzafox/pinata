// PROTOTYPE tooling — warms the dev server's bake cache with everything the Vestidor can ask for, so no click waits on a
// bake: every part as shared by every outfit ({part}), every extra fitted over each skirt or dress that declares what to
// clear ({part, over}: the mandil over the enredo alone bakes for ~40 s), and every skin variant an outfit can reach (each
// top × bottom, and each dress, × each pair of shoes or barefoot). A bake is cached on disk per arguments and per the
// sources its builder runs (scripts/pinata-bake-plugin.ts), so an edit to a part, the body or the kit makes them cold
// again: run this after one. Loads the vestidor modules through Vite, as ./check.mjs does, and asks for each request
// exactly as the page does (../../src/pinata/prototype/paper/bake.ts: the same args JSON, so the same cache entry), but
// at prefetch priority, so a page someone is browsing meanwhile has its own bakes built first.
// usage (the dev server running on :3003, or PINATA_URL):
//   node scripts/vestidor/warm.mjs              3 at a time
//   node scripts/vestidor/warm.mjs --width 2
// Exits 1 if any request failed.
import { createServer } from 'vite'

const BASE = process.env.PINATA_URL ?? 'http://localhost:3003'
const wi = process.argv.indexOf('--width')
const WIDTH = wi > 0 ? Math.max(1, Number(process.argv[wi + 1]) || 3) : 3
/** slower than this, a request was baked rather than read from the cache */
const COLD_MS = 500

const server = await createServer({ configFile: false, logLevel: 'warn', appType: 'custom', server: { middlewareMode: true, hmr: false } })
let reqs
try {
  const { PARTS } = await server.ssrLoadModule('/src/pinata/prototype/vestidor/parts/index.ts')
  const O = await server.ssrLoadModule('/src/pinata/prototype/vestidor/outfit.ts')
  const inSlot = (slot) => Object.values(PARTS).filter((p) => p.slot === slot).map((p) => p.key)
  const found = new Map()
  const add = (req) => found.set(JSON.stringify([req]), req)
  for (const key of Object.keys(PARTS)) add({ part: key })
  // each extra over each lower that declares `clear`, as partRequest asks for it (its key order is the cache key's)
  const clearing = Object.values(PARTS).filter((p) => p.clear)
  for (const extra of inSlot('extra'))
    for (const lower of clearing) {
      const o = O.normalize({ ...O.DEFAULT_OUTFIT, extra, ...(lower.slot === 'dress' ? { dress: lower.key } : { bottom: lower.key }) })
      const req = O.partRequest(o, extra)
      if (!req.over) throw new Error(`${extra} over ${lower.key} isn't asked for fitted`)
      add(req)
    }
  // the skin: every outfit's upper and lower (a top and a bottom, or a dress for both) with every pair of shoes or none
  const lowers = [...inSlot('top').flatMap((top) => inSlot('bottom').map((bottom) => ({ top, bottom, dress: null }))), ...inSlot('dress').map((dress) => ({ top: null, bottom: null, dress }))]
  for (const l of lowers)
    for (const shoes of [...inSlot('shoes'), null]) {
      const { sleeve, legsFrom, legsTo } = O.skinRequest(O.normalize({ ...O.DEFAULT_OUTFIT, ...l, shoes }))
      // in Dressed's Skin's order
      add({ skin: { sleeve, legsFrom, legsTo } })
    }
  reqs = [...found.keys()]
} finally {
  await server.close()
}

const label = (argsJson) => {
  const [r] = JSON.parse(argsJson)
  return 'skin' in r ? `skin ${JSON.stringify(r.skin)}` : r.over ? `${r.part} over ${r.over}` : r.part
}
console.log(`[warm] ${reqs.length} requests to ${BASE}, ${WIDTH} at a time`)
const t0 = Date.now()
const done = []
let next = 0
async function worker() {
  while (next < reqs.length) {
    const argsJson = reqs[next++]
    const url = `${BASE}/__pinata/bake?name=vestidor&args=${encodeURIComponent(argsJson)}&prio=prefetch`
    const t = Date.now()
    let error = null
    try {
      const r = await fetch(url)
      await r.arrayBuffer()
      if (!r.ok) error = `HTTP ${r.status}`
    } catch (e) {
      error = e.message
    }
    const ms = Date.now() - t
    done.push({ argsJson, ms, error })
    const tag = error ? `FAIL ${error}` : ms > COLD_MS ? 'baked' : 'cached'
    console.log(`${String(done.length).padStart(3)}/${reqs.length} ${tag.padEnd(6)} ${String(ms).padStart(6)} ms  ${label(argsJson)}`)
  }
}
await Promise.all(Array.from({ length: WIDTH }, worker))
const failed = done.filter((d) => d.error)
const baked = done.filter((d) => !d.error && d.ms > COLD_MS)
const slowest = [...done].sort((a, b) => b.ms - a.ms)[0]
console.log(
  `[warm] ${done.length} requests in ${((Date.now() - t0) / 1000).toFixed(1)} s: ${baked.length} baked (cold), ${done.length - baked.length - failed.length} cached, ${failed.length} failed` +
    (slowest ? `; slowest ${label(slowest.argsJson)} ${(slowest.ms / 1000).toFixed(1)} s` : ''),
)
for (const f of failed) console.log(`[warm] FAIL ${label(f.argsJson)}: ${f.error}`)
if (failed.length) process.exit(1)
