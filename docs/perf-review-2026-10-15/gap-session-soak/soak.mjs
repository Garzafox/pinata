// Long-session soak of the park (/prototype/parque?fauna=1): drives a repeatable loop (walk a circuit of landmarks
// through their zones, enter interiors, fly the whole park, fight / catch / feed wild piñatas, open the bag, a fast
// day/night clock) and samples every --every seconds: JS heap (live and after a forced GC), DOM counters and window /
// document listeners, three's renderer.info, a WebGL2 ledger (inpage.js: live GL objects and their bytes, program
// links and relinks, upload time), scene meshes, woken zones / Rapier worlds / wasm memory, landmark near versions and
// interiors, fauna and deck, the save's bytes, and the frame tails (p50/p95/p99, long tasks) of the window. Heap
// snapshots (aggregated by constructor while streaming) at --snap minutes, CDP traces (GC time) at --trace minutes.
//
// usage (from the repo root; Chrome through the shoot slot):
//   node scripts/pinata/slot.mjs shoot node <scratch>/soak.mjs [--minutes 40] [--every 30] [--out <dir>]
//        [--base http://localhost:3003] [--query '&speed=4'] [--snap 5,32] [--trace 4,20,38] [--interiors arena,horno3]
//        [--headed]
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { HeapAgg, diffAgg } from './heapagg.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`)
  return i > 0 ? process.argv[i + 1] : d
}
const MINUTES = Number(arg('minutes', 40))
const EVERY = Number(arg('every', 30))
const OUT = arg('out', path.join(here, 'out'))
const BASE = arg('base', 'http://localhost:3003')
const QUERY = arg('query', '&speed=4')
const SNAP = arg('snap', '5,32').split(',').filter(Boolean).map(Number)
const TRACE = arg('trace', '4,20,38').split(',').filter(Boolean).map(Number)
const INTERIORS = arg('interiors', 'arena,horno3').split(',')
const HEADED = process.argv.includes('--headed')
const SAVE_SNAP = arg('save-snap', '').split(',').filter(Boolean).map(Number)
// a phone: touch, a coarse pointer (the page's isPhone), an iPhone 14 Pro's screen
const PHONE = process.argv.includes('--phone')
fs.mkdirSync(OUT, { recursive: true })
const require = createRequire(path.join(process.cwd(), 'package.json'))
const { chromium } = require('playwright-core')

const t0 = Date.now()
const min = () => (Date.now() - t0) / 60000
const log = (...a) => {
  const line = `[${min().toFixed(2)}] ${a.join(' ')}`
  console.log(line)
  fs.appendFileSync(path.join(OUT, 'events.log'), line + '\n')
}
const samples = path.join(OUT, 'samples.jsonl')
fs.writeFileSync(samples, '')
fs.writeFileSync(path.join(OUT, 'events.log'), '')

const browser = await chromium.launch({ channel: 'chrome', headless: !HEADED, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-precise-memory-info'] })
const context = await browser.newContext(
  PHONE
    ? { viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' }
    : { viewport: { width: 1280, height: 800 } },
)
await context.addInitScript({ path: path.join(here, 'inpage.js') })
const page = await context.newPage()
let crashed = false
page.on('crash', () => ((crashed = true), log('PAGE CRASHED')))
page.on('pageerror', (e) => log('pageerror:', e.message.slice(0, 200)))
const consoleCounts = new Map()
page.on('console', (m) => {
  const t = m.text()
  const k = `${m.type()} ${t.slice(0, 60)}`
  consoleCounts.set(k, (consoleCounts.get(k) ?? 0) + 1)
  if (m.type() === 'error') log('console.error:', t.slice(0, 200))
  if (/\[landmark|\[zone\]|\[edificios walk/.test(t)) fs.appendFileSync(path.join(OUT, 'build.log'), `[${min().toFixed(2)}] ${t.slice(0, 260)}\n`)
})
const cdp = await context.newCDPSession(page)
await cdp.send('Runtime.enable')
await cdp.send('HeapProfiler.enable')

await page.goto(`${BASE}/prototype/parque?fauna=1${QUERY}`)
await page.waitForFunction(() => window.__park && window.__gardener && window.__jardin && window.__landmarks && window.__game, null, { timeout: 240000 })
log(`page ready (phone: ${await page.evaluate(() => matchMedia('(pointer: coarse)').matches)}, dpr ${await page.evaluate(() => devicePixelRatio)})`)
await page.waitForTimeout(6000)
await page.keyboard.press('p') // the perf panel folded (it opens by default)
// the controls sheet opens by itself the first time: closed
await page.keyboard.press('Escape').catch(() => {})
await page.evaluate(() => {
  const s = document.querySelector('[aria-label="Controls"]')
  if (s) s.parentElement.click()
})
// the R3F root store's mutations, by the keys that changed (each one runs every portal's subscription)
await page.evaluate(() => {
  const store = window.__jardin.scene.__r3f?.root
  window.__rootMut = { n: 0, keys: {}, ok: !!store }
  store?.subscribe((s, p) => {
    const m = window.__rootMut
    m.n++
    for (const k in s) if (s[k] !== p[k]) m.keys[k] = (m.keys[k] ?? 0) + 1
  })
})
// a game day every 4 minutes; cards and food in the bag
await page.evaluate(() => {
  window.__cielo.run(240)
  const bag = window.__game.partida.bag
  bag.carta = 999
  for (const k of Object.keys(bag)) if (k !== 'carta' && typeof bag[k] === 'number') bag[k] = Math.max(bag[k], 20)
})

// ── the sampler ──
const evalId = async (expr) => (await cdp.send('Runtime.evaluate', { expression: expr, objectGroup: 'soak' })).result.objectId
const countOf = async (protoExpr, reduce = 'function(){return this.length}') => {
  try {
    const id = await evalId(protoExpr)
    if (!id) return null
    const { objects } = await cdp.send('Runtime.queryObjects', { prototypeObjectId: id, objectGroup: 'soak' })
    const r = await cdp.send('Runtime.callFunctionOn', { objectId: objects.objectId, functionDeclaration: reduce, returnByValue: true })
    return r.result.value
  } catch (e) {
    return `err ${e.message.slice(0, 80)}`
  }
}
const listeners = async (expr) => {
  const id = await evalId(expr)
  const { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId: id })
  const by = {}
  for (const l of listeners) by[l.type] = (by[l.type] ?? 0) + 1
  return { total: listeners.length, by }
}
const PROTO = {
  geometry: `(() => { let g; window.__jardin.scene.traverse(o => { if (!g && o.isMesh) g = o.geometry }); let p = Object.getPrototypeOf(g); while (p && p.constructor.name !== 'BufferGeometry') p = Object.getPrototypeOf(p); return p })()`,
  material: `(() => { let g; window.__jardin.scene.traverse(o => { if (!g && o.isMesh) g = Array.isArray(o.material) ? o.material[0] : o.material }); let p = Object.getPrototypeOf(g); while (p && p.constructor.name !== 'Material') p = Object.getPrototypeOf(p); return p })()`,
  texture: `(() => { let t = window.__swatches; if (!t) window.__jardin.scene.traverse(o => { const m = o.material; if (!t && m && !Array.isArray(m) && m.map) t = m.map }); let p = t && Object.getPrototypeOf(t); while (p && p.constructor.name !== 'Texture') p = Object.getPrototypeOf(p); return p })()`,
  object3d: `(() => { let p = Object.getPrototypeOf(window.__jardin.scene); while (p && p.constructor.name !== 'Object3D') p = Object.getPrototypeOf(p); return p })()`,
  rapierWorld: `(() => { const z = Object.values(window.__zones || {}).map(q => q.zone.walker.world).find(Boolean); let p = z && Object.getPrototypeOf(z); while (p && p.constructor.name !== 'World') p = Object.getPrototypeOf(p); return p })()`,
  rapierCollider: `(() => { const z = Object.values(window.__zones || {}).map(q => q.zone.walker.body).find(Boolean); return z ? Object.getPrototypeOf(z) : null })()`,
}
const pageState = () =>
  page.evaluate(async () => {
    const st = window.__jardin
    const gl = st.gl
    let meshes = 0
    let objects = 0
    let visibleMeshes = 0
    const tags = {}
    st.scene.traverse((o) => {
      objects++
      if (o.isMesh) meshes++
    })
    st.scene.traverseVisible((o) => {
      if (!o.isMesh) return
      visibleMeshes++
      let tag = 'other'
      for (let p = o; p; p = p.parent)
        if (p.userData.perf) {
          tag = p.userData.perf
          break
        }
      tags[tag] = (tags[tag] ?? 0) + 1
    })
    const zones = Object.values(window.__zones ?? {}).map((q) => q.zone)
    const lms = Object.entries(window.__landmarks ?? {}).map(([k, l]) => [k, l.state()])
    const game = window.__game
    const deck = game?.partida.deck ?? []
    const portraitBytes = deck.reduce((a, c) => a + (c.portrait?.length ?? 0), 0)
    // the save, as written
    const idb = await new Promise((res) => {
      const r = indexedDB.open('pinata-partida')
      r.onerror = () => res(null)
      r.onsuccess = () => {
        const db = r.result
        if (!db.objectStoreNames.contains('save')) return res(null)
        const os = db.transaction('save').objectStore('save')
        const out = {}
        const c = os.openCursor()
        c.onsuccess = () => {
          const cur = c.result
          if (!cur) {
            db.close()
            return res(out)
          }
          try {
            out[cur.key] = JSON.stringify(cur.value, (k, v) => (ArrayBuffer.isView(v) ? Array.from(v) : v)).length
          } catch {
            out[cur.key] = -1
          }
          cur.continue()
        }
        c.onerror = () => res(out)
      }
    })
    const est = await navigator.storage.estimate().catch(() => null)
    const ready = zones.filter((z) => z.ready)
    const pm = performance.memory
    return {
      three: { geometries: gl.info.memory.geometries, textures: gl.info.memory.textures, programs: gl.info.programs?.length ?? 0, calls: gl.info.render.calls, triangles: gl.info.render.triangles },
      ledger: window.__soak.ledger(),
      bigTex: window.__soak.bigTextures(8),
      owners: window.__soak.texOwners(st),

      scene: { objects, meshes, visibleMeshes, tags },
      zones: { total: zones.length, woken: zones.filter((z) => z.wake).length, ready: ready.length, inside: zones.filter((z) => z.inside).map((z) => z.id), near: zones.filter((z) => z.near).length, walkerMs: +ready.reduce((a, z) => a + (z.inside ? 0 : z.walker.cost.mean), 0).toFixed(3), colliders: ready.reduce((a, z) => a + (z.walker.colliderCount ?? 0), 0) },
      landmarks: { near: lms.filter(([, s]) => s.near).map(([k]) => k), nearTris: lms.reduce((a, [, s]) => a + s.nearTriangles, 0), interiors: lms.filter(([, s]) => s.interior?.built).map(([k]) => k) },
      fauna: { spawned: game?.sim.population.nextId ?? 0, wilds: game?.sim.wilds.length ?? 0, memory: game?.sim.population.memory.size ?? 0, deck: deck.length, portraits: deck.filter((c) => c.portrait).length, portraitKB: portraitBytes / 1024, candies: game?.fight.candies.list.length ?? 0, day: game?.partida.day, hours: +window.__cielo.hours.toFixed(2) },
      save: { keys: idb, usageKB: est ? est.usage / 1024 : null },
      gardener: window.__gardener.pos.toArray().map((v) => Math.round(v)),
      jsHeap: pm ? { used: pm.usedJSHeapSize / 2 ** 20, total: pm.totalJSHeapSize / 2 ** 20 } : null,
      dpr: gl.getPixelRatio(),
      rootMut: window.__rootMut,
    }
  })

let sampleN = 0
let sampling = false
async function sample(tag = '') {
  if (sampling || crashed) return
  sampling = true
  try {
    await page.evaluate(() => window.__soak.setBusy(true))
    const win = await page.evaluate(() => window.__soak.take())
    const heapLive = await cdp.send('Runtime.getHeapUsage')
    const dom = await cdp.send('Memory.getDOMCounters')
    const state = await pageState()
    const lw = await listeners('window')
    const ld = await listeners('document')
    await cdp.send('HeapProfiler.collectGarbage')
    const heapGc = await cdp.send('Runtime.getHeapUsage')
    const canvasSites = await page.evaluate(() => window.__soak.canvasSites())
    const objs = {}
    if (sampleN % 2 === 0) {
      for (const [k, e] of Object.entries(PROTO)) objs[k] = await countOf(e)
      objs.functions = await countOf('Function.prototype')
      objs.canvases = await countOf('HTMLCanvasElement.prototype', 'function(){const h={};let px=0,dom=0;for(const c of this){const k=c.width+"x"+c.height;h[k]=(h[k]||0)+1;px+=c.width*c.height;if(c.isConnected)dom++}return {n:this.length,dom,MB:px*4/1048576,h}}')
      objs.offscreen = await countOf('(self.OffscreenCanvas ? OffscreenCanvas.prototype : null)', 'function(){let px=0;for(const c of this)px+=c.width*c.height;return {n:this.length,MB:px*4/1048576}}')
      objs.wasm = await countOf('WebAssembly.Memory.prototype', 'function(){let b=0;for(const m of this)b+=m.buffer.byteLength;return {n:this.length,MB:b/1048576}}')
      objs.images = await countOf('HTMLImageElement.prototype')
      await cdp.send('Runtime.releaseObjectGroup', { objectGroup: 'soak' })
    }
    await cdp.send('Runtime.releaseObjectGroup', { objectGroup: 'soak' })
    await page.evaluate(() => window.__soak.setBusy(false))
    const row = {
      n: sampleN++,
      t: +min().toFixed(3),
      tag,
      heap: { usedMB: heapLive.usedSize / 2 ** 20, totalMB: heapLive.totalSize / 2 ** 20, gcUsedMB: heapGc.usedSize / 2 ** 20, embedderMB: (heapGc.embedderHeapUsedSize ?? 0) / 2 ** 20, backingMB: (heapGc.backingStorageSize ?? 0) / 2 ** 20 },
      dom,
      listeners: { window: lw, document: ld },
      win,
      objs,
      canvasSites,
      ...state,
    }
    fs.appendFileSync(samples, JSON.stringify(row) + '\n')
    log(
      `sample ${row.n}: heap ${row.heap.usedMB.toFixed(0)}/${row.heap.gcUsedMB.toFixed(0)} MB (live/GC'd), gl tex ${state.ledger.textureMB.toFixed(0)} MB (${state.ledger.textures}), buf ${state.ledger.bufferMB.toFixed(0)} MB (${state.ledger.buffers}), progs ${state.ledger.programs}/${state.three.programs}, ` +
        `meshes ${state.scene.meshes}, zones ${state.zones.woken}/${state.zones.ready}, nodes ${dom.nodes}, lsn ${dom.jsEventListeners} (win ${lw.total}), p95 ${win.p95.toFixed(1)} p99 ${win.p99.toFixed(1)} ms, lt ${win.longtasks}, wilds ${state.fauna.wilds}, deck ${state.fauna.deck}, near [${state.landmarks.near}]`,
    )
  } catch (e) {
    log('sample failed:', e.message.slice(0, 200))
    await page.evaluate(() => window.__soak.setBusy(false)).catch(() => {})
  }
  sampling = false
}

async function snapshot(name) {
  log(`heap snapshot ${name}…`)
  await page.evaluate(() => window.__soak.setBusy(true))
  const agg = new HeapAgg()
  const raw = SAVE_SNAP.some((m) => name === `${m}min`) ? fs.openSync(path.join(OUT, `heap-${name}.heapsnapshot`), 'w') : null
  const on = ({ chunk }) => {
    agg.feed(chunk)
    if (raw !== null) fs.writeSync(raw, chunk)
  }
  cdp.on('HeapProfiler.addHeapSnapshotChunk', on)
  const ts = Date.now()
  await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false, captureNumericValue: false })
  cdp.off('HeapProfiler.addHeapSnapshotChunk', on)
  if (raw !== null) fs.closeSync(raw)
  await page.evaluate(() => window.__soak.setBusy(false))
  const r = agg.result()
  fs.writeFileSync(path.join(OUT, `heap-${name}.json`), JSON.stringify(r))
  log(`heap snapshot ${name}: ${r.nodes} nodes, ${r.totalMB.toFixed(0)} MB, ${((Date.now() - ts) / 1000).toFixed(0)} s`)
  return r
}

async function trace(name, seconds = 12) {
  log(`trace ${name}…`)
  await browser.startTracing(page, { categories: ['toplevel', 'devtools.timeline', 'v8', 'disabled-by-default-v8.gc', 'blink.user_timing'] })
  await page.waitForTimeout(seconds * 1000)
  const buf = await browser.stopTracing()
  const all = JSON.parse(buf.toString()).traceEvents ?? []
  // the page's main thread only (CrRendererMain of the renderer with the most events there)
  const mains = new Set(all.filter((e) => e.ph === 'M' && e.name === 'thread_name' && e.args?.name === 'CrRendererMain').map((e) => `${e.pid}:${e.tid}`))
  const per = new Map()
  for (const e of all) if (mains.has(`${e.pid}:${e.tid}`)) per.set(`${e.pid}:${e.tid}`, (per.get(`${e.pid}:${e.tid}`) ?? 0) + 1)
  const main = [...per].sort((a, b) => b[1] - a[1])[0]?.[0]
  const events = all.filter((e) => `${e.pid}:${e.tid}` === main)
  const gc = {}
  let tasks = 0
  let taskMs = 0
  let longest = 0
  for (const e of events) {
    if (e.ph !== 'X' && e.ph !== 'B') continue
    if (/GC|Scavenge|MarkCompact/i.test(e.name)) {
      const r = (gc[e.name] ??= { n: 0, ms: 0, max: 0 })
      r.n++
      r.ms += (e.dur ?? 0) / 1000
      r.max = Math.max(r.max, (e.dur ?? 0) / 1000)
    }
    if (e.name === 'RunTask' && e.dur) {
      tasks++
      taskMs += e.dur / 1000
      longest = Math.max(longest, e.dur / 1000)
    }
  }
  const top = Object.fromEntries(Object.entries(gc).sort((a, b) => b[1].ms - a[1].ms).slice(0, 14).map(([k, v]) => [k, { n: v.n, ms: +v.ms.toFixed(1), max: +v.max.toFixed(1) }]))
  const minors = events.filter((e) => e.name === 'MinorGC' && e.dur).map((e) => e.dur / 1000)
  const majors = events.filter((e) => e.name === 'MajorGC' && e.dur).map((e) => e.dur / 1000)
  const r = { name, t: +min().toFixed(2), seconds, gc: top, minor: { n: minors.length, ms: +minors.reduce((a, b) => a + b, 0).toFixed(1), over16: minors.filter((x) => x > 16).length }, major: { n: majors.length, ms: +majors.reduce((a, b) => a + b, 0).toFixed(1), max: +Math.max(0, ...majors).toFixed(1) }, tasks, taskMs: +taskMs.toFixed(0), longestTask: +longest.toFixed(1) }
  fs.appendFileSync(path.join(OUT, 'traces.jsonl'), JSON.stringify(r) + '\n')
  log(`trace ${name}: minor ${JSON.stringify(r.minor)} major ${JSON.stringify(r.major)} tasks ${tasks} ${r.taskMs} ms, longest ${r.longestTask}`)
}

// ── the driver ──
const sleep = (ms) => page.waitForTimeout(ms)
const info = await page.evaluate(() => {
  const zones = Object.values(window.__zones).map((q) => ({ id: q.zone.id, key: q.zone.key, centre: q.zone.centre, radius: q.zone.radius, origin: q.zone.origin }))
  const lms = Object.entries(window.__landmarks).map(([k, l]) => ({ key: k, origin: l.state().origin, interior: !!l.state().interior }))
  return { zones, lms, map: window.__park.map }
})
fs.writeFileSync(path.join(OUT, 'park.json'), JSON.stringify(info, null, 1))
log(`landmarks: ${info.lms.map((l) => `${l.key}${l.interior ? '*' : ''}@${l.origin.map((v) => Math.round(v)).join(',')}`).join(' ')}`)
// the circuit: nearest-neighbour from the garden through the landmarks with zones (one zone each: the first)
const byKey = new Map()
for (const z of info.zones) if (!byKey.has(z.key)) byKey.set(z.key, z)
const pool = [...byKey.values()]
const circuit = []
let at = [0, 0]
while (pool.length && circuit.length < 4) {
  pool.sort((a, b) => Math.hypot(a.centre[0] - at[0], a.centre[1] - at[1]) - Math.hypot(b.centre[0] - at[0], b.centre[1] - at[1]))
  const z = pool.shift()
  circuit.push(z)
  at = z.centre
}
for (const k of INTERIORS) if (!circuit.some((z) => z.key === k) && byKey.has(k)) circuit.push(byKey.get(k))
log(`circuit: ${circuit.map((z) => z.id).join(' → ')}`)

/** a walkable point `d` m from the zone's centre, outside every zone, toward `from` (turning till one is found) */
const approach = (z, d, from) =>
  page.evaluate(
    ([z, d, from]) => {
      const m = window.__groundMap
      const zones = Object.values(window.__zones).map((q) => q.zone)
      const a0 = Math.atan2(from[1] - z.centre[1], from[0] - z.centre[0])
      for (let k = 0; k < 24; k++) {
        const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.26
        for (const dd of [d, d * 1.3, d * 1.7]) {
          const x = z.centre[0] + Math.cos(a) * dd
          const y = z.centre[1] + Math.sin(a) * dd
          if (!m.contains(x, y) || !m.walkable(x, y)) continue
          if (zones.some((q) => q.dist(x, y) < q.radius + 4)) continue
          return [x, y]
        }
      }
      return null
    },
    [z, d, from],
  )
const place = (x, z) =>
  page.evaluate(
    ([x, z]) => {
      const g = window.__gardener
      const inside = Object.values(window.__zones).find((q) => q.zone.inside)?.zone
      if (inside) {
        // out of the walker's hands: placed outside its circle, it hands back on its next frame
        const [ox, oy, oz] = inside.origin
        inside.walker.place(x - ox, window.__groundMap.heightAt(x, z) - oy + 0.05, z - oz)
        return 'from-zone'
      }
      g.pos.set(x, window.__groundMap.heightAt(x, z), z)
      g.goal = null
      return 'ok'
    },
    [x, z],
  )
const goal = (x, z) => page.evaluate(([x, z]) => void (window.__gardener.goal = window.__gardener.pos.clone().set(x, window.__gardener.pos.y, z)), [x, z])
const hold = async (k, ms) => {
  await page.keyboard.down(k)
  await sleep(ms)
  await page.keyboard.up(k)
}
let flying = false
const fly = async (on) => {
  if (on !== flying) {
    await page.keyboard.press('f')
    flying = on
    await sleep(800)
  }
}

async function visit(z, prev, lap) {
  const p = await approach(z, z.radius + 45, prev)
  if (!p) return log(`no approach to ${z.id}`)
  await fly(false)
  for (let i = 0; i < 3; i++) {
    const r = await place(p[0], p[1])
    await sleep(1200)
    if (r === 'ok') break
  }
  await goal(z.centre[0], z.centre[1])
  await sleep(11000)
  if (INTERIORS.includes(z.key)) await interior(z)
  await fauna(lap)
}

async function interior(z) {
  // stood at the interior's spawn first (the camera follows: the interior builds within 160 m of it)
  await page.evaluate((zid) => {
    const q = window.__zones[zid].zone
    const st = window.__landmarks[q.key].state()
    const sp = st.interior?.spawn
    if (!sp || q.inside) return
    const o = st.origin
    window.__gardener.pos.set(sp.at[0] + o[0], sp.at[1] + o[1], sp.at[2] + o[2])
    window.__gardener.goal = null
  }, z.id)
  await sleep(1500)
  const ok = await page
    .waitForFunction((k) => window.__landmarks[k]?.state().interior?.built, z.key, { timeout: 25000 })
    .then(() => true)
    .catch(() => false)
  if (!ok) return log(`interior ${z.key} not built`)
  for (let i = 0; i < 2; i++) {
    await page.evaluate((zid) => {
      const q = window.__zones[zid].zone
      const st = window.__landmarks[q.key].state()
      const sp = st.interior.spawn
      const [x, y, zz] = sp.at
      const o = st.origin
      if (q.inside) {
        q.walker.place(x, y, zz)
        q.local.pos.set(x, q.walker.feet ?? y, zz)
        q.walker.yaw = q.local.yaw = sp.yaw
      } else {
        window.__gardener.pos.set(x + o[0], y + o[1], zz + o[2])
        window.__gardener.goal = null
      }
      window.__gardener.yaw = sp.yaw
    }, z.id)
    await sleep(1500)
  }
  await hold('w', 2500)
  await hold('d', 800)
  await hold('w', 1500)
  await sleep(2500)
  const inside = await page.evaluate((zid) => [window.__zones[zid].zone.inside, window.__landmarks[window.__zones[zid].zone.key].state().interior.cameraInside], z.id)
  log(`interior ${z.key}: walker ${inside[0] ? 'has it' : 'no'}, camera in a room ${inside[1]}`)
}

let strikes = 0
let catches = 0
let bursts = 0
async function fauna(lap) {
  const w = await page.evaluate(() => {
    const g = window.__gardener.pos
    const ws = window.__game.sim.wilds.map((w) => ({ id: w.id, x: w.x, z: w.z, d: Math.hypot(w.x - g.x, w.z - g.z) })).sort((a, b) => a.d - b.d)
    return ws[0] ?? null
  })
  // a few steps of food: next thing in hand, hold it out, throw
  await page.keyboard.press('q')
  await hold('r', 900)
  await page.keyboard.press('g')
  await sleep(600)
  if (!w || w.d > 70) return
  await place(w.x + 1.6, w.z + 0.4)
  await sleep(900)
  await page.keyboard.press('x')
  await sleep(500)
  await page.mouse.click(PHONE ? 196 : 640, PHONE ? 426 : 400)
  await sleep(700)
  const burst = lap % 2 === 1
  const r = await page.evaluate(
    ([id, burst]) => {
      const game = window.__game
      const out = []
      for (let k = 0; k < 14; k++) {
        const wild = game.sim.wilds.find((x) => x.id === id)
        if (!wild) break
        if (!burst && wild.dazed > 0) break
        game.fight.bat.hit.clear()
        const s = game.fight.strike({ kind: 'wild', id })
        if (!s) continue
        out.push(s.what)
        game.fx.push({ ...s, y: window.__gardener.pos.y + 0.6, t: performance.now() / 1000 })
        if (s.what === 'burst') break
      }
      return out
    },
    [w.id, burst],
  )
  strikes += r.length
  if (r.includes('burst')) bursts++
  await page.keyboard.press('x')
  await sleep(600)
  if (r.at(-1) === 'dazed') {
    const d = await page.evaluate((id) => window.__game.sim.wilds.find((x) => x.id === id), w.id)
    if (d) await place(d.x + 1, d.z)
    await page.evaluate(() => void (window.__game.feeding.hand = 'carta'))
    await sleep(400)
    await page.keyboard.press('e')
    await sleep(1800)
    log(`catch: ${await page.evaluate(() => window.__game.feeding.said)}`)
    const deck = await page.evaluate(() => window.__game.partida.deck.length)
    catches = deck
  }
}

async function flyOver() {
  await fly(true)
  const views = await page.evaluate(() => {
    const p = window.__park
    const cx = (p.map.x0 + p.map.x1) / 2
    const cz = (p.map.z0 + p.map.z1) / 2
    const v = [{ cam: [cx, 700, cz + 500], target: [cx, 0, cz] }]
    for (const [x, z] of [
      [p.map.x0 + 60, p.map.z0 + 60],
      [p.map.x1 - 60, p.map.z0 + 60],
      [p.map.x1 - 60, p.map.z1 - 60],
      [p.map.x0 + 60, p.map.z1 - 60],
    ])
      v.push({ cam: [x, 35, z], target: [cx, 10, cz] })
    for (const l of Object.values(window.__landmarks)) {
      const o = l.state().origin
      v.push({ cam: [o[0] + 110, 45, o[2] + 80], target: [o[0], 15, o[2]] })
    }
    return v
  })
  for (const v of views) {
    await page.evaluate((v) => {
      const s = window.__jardin
      s.camera.position.set(...v.cam)
      s.controls.target.set(...v.target)
      s.controls.update()
    }, v)
    await sleep(2200)
  }
  await fly(false)
}

async function bag() {
  await page.keyboard.press('i')
  await sleep(2500)
  await page.keyboard.press('i')
  await sleep(500)
}

// sampler, snapshots and traces on their own clock
const plan = [...SNAP.map((m) => ({ m, k: 'snap' })), ...TRACE.map((m) => ({ m, k: 'trace' }))].sort((a, b) => a.m - b.m)
const heaps = []
let stop = false
const side = (async () => {
  await sample('start')
  let next = EVERY
  while (!stop && !crashed) {
    await new Promise((r) => setTimeout(r, 1000))
    const s = (Date.now() - t0) / 1000
    if (plan.length && min() >= plan[0].m) {
      const job = plan.shift()
      if (job.k === 'snap') heaps.push(await snapshot(`${job.m}min`).catch((e) => log('snapshot failed', e.message)))
      else await trace(`${job.m}min`).catch((e) => log('trace failed', e.message))
    }
    if (s >= next) {
      next += EVERY
      await sample()
    }
  }
})()

let lap = 0
while (min() < MINUTES && !crashed) {
  log(`lap ${lap}`)
  let prev = [0, 0]
  for (const z of circuit) {
    if (min() >= MINUTES || crashed) break
    await visit(z, prev, lap).catch((e) => log(`visit ${z.id} failed: ${e.message.slice(0, 160)}`))
    prev = z.centre
  }
  if (min() >= MINUTES || crashed) break
  await flyOver().catch((e) => log(`fly failed: ${e.message.slice(0, 160)}`))
  await bag().catch(() => {})
  // the garden: back home a moment (its dwellers, the plot)
  await place(3, 3).catch(() => {})
  await sleep(4000)
  log(`lap ${lap} done: strikes ${strikes}, bursts ${bursts}, deck ${catches}`)
  lap++
}
stop = true
await side
if (!crashed) {
  await sample('end')
  const rel = await page.evaluate(() => window.__soak.relinks())
  fs.writeFileSync(path.join(OUT, 'relinks.json'), JSON.stringify(rel, null, 1))
}
if (heaps.filter(Boolean).length >= 2) {
  const [a, b] = heaps.filter(Boolean)
  fs.writeFileSync(path.join(OUT, 'heap-diff.json'), JSON.stringify(diffAgg(a, b), null, 1))
  log('heap diff written')
}
fs.writeFileSync(path.join(OUT, 'console-counts.json'), JSON.stringify(Object.fromEntries([...consoleCounts].sort((a, b) => b[1] - a[1]).slice(0, 80)), null, 1))
log(`done: ${lap} laps, strikes ${strikes}, bursts ${bursts}, deck ${catches}`)
await browser.close()
