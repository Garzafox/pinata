// Focused experiments after the soak, in the park with ?fauna=1:
//  1. allocation sampling (HeapProfiler sampling, garbage included) over --alloc s of steady play near the garden:
//     bytes allocated by function, to attribute the GC rate;
//  2. a catch loop: --catches piñatas dazed and caught with a card (E with the card in hand), each catch's card
//     flying and its portrait rendered; after each batch, retained counts (SkinnedMesh, R3F portal subscriptions via
//     Raycaster objects), heap after GC, the save's deck bytes and the time IndexedDB puts take (their structured clone);
//  3. a despawn churn: the gardener teleported back and forth --churn times between two far spots so the wild
//     piñatas despawn and respawn; retained SkinnedMesh / heap per spawned piñata.
// usage (from the repo root; Chrome through the shoot slot): node scripts/pinata/slot.mjs shoot node docs/perf-review-2026-10-15/gap-session-soak/exp.mjs [--base http://localhost:3003] [--out dir] [--alloc 20] [--catches 24] [--churn 12]
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`)
  return i > 0 ? process.argv[i + 1] : d
}
// outside the repo: the script lives in docs/
const OUT = arg('out', path.join(os.tmpdir(), 'pinata-exp'))
const BASE = arg('base', 'http://localhost:3003')
const ALLOC = Number(arg('alloc', 20))
const CATCHES = Number(arg('catches', 24))
const CHURN = Number(arg('churn', 12))
fs.mkdirSync(OUT, { recursive: true })
const require = createRequire(path.join(process.cwd(), 'package.json'))
const { chromium } = require('playwright-core')
const t0 = Date.now()
const log = (...a) => {
  const l = `[${((Date.now() - t0) / 60000).toFixed(2)}] ${a.join(' ')}`
  console.log(l)
  fs.appendFileSync(path.join(OUT, 'exp.log'), l + '\n')
}
fs.writeFileSync(path.join(OUT, 'exp.log'), '')
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
await context.addInitScript({ path: path.join(here, 'inpage.js') })
// IndexedDB puts timed (the synchronous part is the structured clone of the value)
await context.addInitScript(() => {
  const put = IDBObjectStore.prototype.put
  window.__idb = { n: 0, ms: 0, max: 0, byKey: {} }
  IDBObjectStore.prototype.put = function (v, k) {
    const t = performance.now()
    const r = put.call(this, v, k)
    const d = performance.now() - t
    const s = window.__idb
    s.n++
    s.ms += d
    s.max = Math.max(s.max, d)
    s.byKey[k] = (s.byKey[k] ?? 0) + d
    return r
  }
})
const page = await context.newPage()
page.on('pageerror', (e) => log('pageerror:', e.message.slice(0, 200)))
const cdp = await context.newCDPSession(page)
await cdp.send('Runtime.enable')
await cdp.send('HeapProfiler.enable')
await page.goto(`${BASE}/prototype/parque?fauna=1&speed=4`)
await page.waitForFunction(() => window.__park && window.__gardener && window.__jardin && window.__game, null, { timeout: 240000 })
await page.waitForTimeout(8000)
await page.keyboard.press('p')
await page.evaluate(() => {
  const s = document.querySelector('[aria-label="Controls"]')
  if (s) s.parentElement.click()
  window.__game.partida.bag.carta = 999
})
const sleep = (ms) => page.waitForTimeout(ms)
const countOf = async (expr) => {
  const id = (await cdp.send('Runtime.evaluate', { expression: expr, objectGroup: 'x' })).result.objectId
  if (!id) return null
  const { objects } = await cdp.send('Runtime.queryObjects', { prototypeObjectId: id, objectGroup: 'x' })
  const r = await cdp.send('Runtime.callFunctionOn', { objectId: objects.objectId, functionDeclaration: 'function(){return this.length}', returnByValue: true })
  await cdp.send('Runtime.releaseObjectGroup', { objectGroup: 'x' })
  return r.result.value
}
const protoOf = (cls) => `(() => { let m; window.__jardin.scene.traverse(o => { if (!m && o.constructor.name === '${cls}') m = o }); let p = m && Object.getPrototypeOf(m); while (p && p.constructor.name !== '${cls}') p = Object.getPrototypeOf(p); return p })()`
let skinnedProto = null
let raycasterProto = `(() => { let p = Object.getPrototypeOf(window.__jardin.raycaster); while (p && p.constructor.name !== 'Raycaster') p = Object.getPrototypeOf(p); return p })()`
const retained = async (tag) => {
  await cdp.send('HeapProfiler.collectGarbage')
  const h = await cdp.send('Runtime.getHeapUsage')
  const st = await page.evaluate(() => ({
    spawned: window.__game.sim.population.nextId,
    wilds: window.__game.sim.wilds.length,
    deck: window.__game.partida.deck.length,
    portraits: window.__game.partida.deck.filter((c) => c.portrait).length,
    portraitKB: window.__game.partida.deck.reduce((a, c) => a + (c.portrait?.length ?? 0), 0) / 1024,
    idb: { ...window.__idb, byKey: undefined, deckMs: window.__idb.byKey.deck ?? 0 },
    ledger: window.__soak.ledger(),
    three: { geometries: window.__jardin.gl.info.memory.geometries, textures: window.__jardin.gl.info.memory.textures, programs: window.__jardin.gl.info.programs.length },
  }))
  const skinned = skinnedProto ? await countOf(skinnedProto) : null
  const raycasters = await countOf(raycasterProto)
  const r = { tag, t: (Date.now() - t0) / 60000, heapMB: h.usedSize / 2 ** 20, skinned, raycasters, ...st }
  fs.appendFileSync(path.join(OUT, 'retained.jsonl'), JSON.stringify(r) + '\n')
  log(`${tag}: heap ${r.heapMB.toFixed(1)} MB, SkinnedMesh ${skinned}, Raycaster ${raycasters}, spawned ${st.spawned}, wilds ${st.wilds}, deck ${st.deck} (${st.portraits} portraits, ${st.portraitKB.toFixed(0)} KB), idb puts ${st.idb.n} ${st.idb.ms.toFixed(0)} ms (max ${st.idb.max.toFixed(1)}, deck ${st.idb.deckMs.toFixed(0)}), gl tex ${st.ledger.textures} buf ${st.ledger.buffers} progs ${st.ledger.programs}`)
  return r
}
fs.writeFileSync(path.join(OUT, 'retained.jsonl'), '')
skinnedProto = protoOf('SkinnedMesh')
await retained('start')

// 1. allocation sampling, standing near the garden with the piñatas about (and walking a little)
await cdp.send('HeapProfiler.startSampling', { samplingInterval: 8192, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true })
const a0 = Date.now()
await page.evaluate(() => window.__gardener.pos.set(30, window.__groundMap.heightAt(30, 30), 30))
for (let i = 0; Date.now() - a0 < ALLOC * 1000; i++) {
  await page.keyboard.down(i % 2 ? 'a' : 'd')
  await sleep(1500)
  await page.keyboard.up(i % 2 ? 'a' : 'd')
  await sleep(500)
}
const { profile } = await cdp.send('HeapProfiler.stopSampling')
const by = new Map()
let total = 0
const walk = (n) => {
  const f = n.callFrame
  const url = (f.url || '').replace(/^.*\/src\//, 'src/').replace(/^.*node_modules\/(\.vite\/deps\/)?/, 'nm/').replace(/\?.*$/, '')
  const k = `${f.functionName || '(anon)'} ${url}:${f.lineNumber + 1}`
  by.set(k, (by.get(k) ?? 0) + n.selfSize)
  total += n.selfSize
  for (const c of n.children) walk(c)
}
walk(profile.head)
const secs = (Date.now() - a0) / 1000
const top = [...by].sort((a, b) => b[1] - a[1]).slice(0, 45)
fs.writeFileSync(path.join(OUT, 'alloc.json'), JSON.stringify({ seconds: secs, totalMB: total / 2 ** 20, top: top.map(([k, b]) => [k, +(b / 2 ** 20).toFixed(2)]) }, null, 1))
log(`allocation: ${(total / 2 ** 20 / secs).toFixed(1)} MB/s over ${secs.toFixed(0)} s; top: ${top.slice(0, 8).map(([k, b]) => `${k} ${(b / 2 ** 20 / secs).toFixed(2)} MB/s`).join(' · ')}`)
// the same with the game's per-frame save switched off (the Saver's put made a no-op), to isolate it
await cdp.send('HeapProfiler.startSampling', { samplingInterval: 8192, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true })
await page.evaluate(() => {
  const s = window.__game.saver
  s.__put = s.put
  s.put = () => {}
})
const b0 = Date.now()
for (let i = 0; Date.now() - b0 < ALLOC * 1000; i++) {
  await page.keyboard.down(i % 2 ? 'a' : 'd')
  await sleep(1500)
  await page.keyboard.up(i % 2 ? 'a' : 'd')
  await sleep(500)
}
const p2 = (await cdp.send('HeapProfiler.stopSampling')).profile
await page.evaluate(() => {
  const s = window.__game.saver
  s.put = s.__put
})
let total2 = 0
const walk2 = (n) => {
  total2 += n.selfSize
  for (const c of n.children) walk2(c)
}
walk2(p2.head)
const secs2 = (Date.now() - b0) / 1000
log(`allocation without the per-frame save: ${(total2 / 2 ** 20 / secs2).toFixed(1)} MB/s over ${secs2.toFixed(0)} s`)
fs.writeFileSync(path.join(OUT, 'alloc-nosave.json'), JSON.stringify({ seconds: secs2, totalMB: total2 / 2 ** 20 }))

// 1b. buffer and texture uploads by owner: every attribute's version read twice, 10 s apart, while walking
await page.evaluate(() => {
  const tagOf = (o) => {
    for (let p = o; p; p = p.parent) if (p.userData && p.userData.perf) return p.userData.perf
    return 'other'
  }
  window.__upl = () => {
    const m = new Map()
    window.__jardin.scene.traverse((o) => {
      const t = `${tagOf(o)}${o.isInstancedMesh ? ' (instanced)' : ''}${o.isSkinnedMesh ? ' (skinned)' : ''}`
      const g = o.geometry
      if (g && g.attributes) {
        for (const k in g.attributes) {
          const a = g.attributes[k]
          if (a && a.array) m.set(a, { v: a.version, b: a.array.byteLength, t: `${t} ${k}` })
        }
        if (g.index) m.set(g.index, { v: g.index.version, b: g.index.array.byteLength, t: `${t} index` })
      }
      if (o.isInstancedMesh) {
        m.set(o.instanceMatrix, { v: o.instanceMatrix.version, b: o.instanceMatrix.array.byteLength, t: `${t} instanceMatrix` })
        if (o.instanceColor) m.set(o.instanceColor, { v: o.instanceColor.version, b: o.instanceColor.array.byteLength, t: `${t} instanceColor` })
      }
      if (o.isSkinnedMesh && o.skeleton && o.skeleton.boneTexture) {
        const tx = o.skeleton.boneTexture
        m.set(tx, { v: tx.version, b: tx.image.data.byteLength, t: `${t} boneTexture` })
      }
      const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []
      for (const mt of mats)
        for (const k in mt) {
          const tx = mt[k]
          if (tx && tx.isTexture && tx.image && tx.image.data) m.set(tx, { v: tx.version, b: tx.image.data.byteLength, t: `${t} ${k}` })
        }
    })
    return m
  }
  window.__upl0 = window.__upl()
})
const u0 = Date.now()
for (let i = 0; Date.now() - u0 < 10000; i++) {
  await page.keyboard.down(i % 2 ? 'a' : 'd')
  await sleep(1500)
  await page.keyboard.up(i % 2 ? 'a' : 'd')
  await sleep(300)
}
const upl = await page.evaluate((secs) => {
  const a = window.__upl0
  const b = window.__upl()
  const by = {}
  for (const [k, r] of b) {
    const o = a.get(k)
    if (!o) continue
    const d = r.v - o.v
    if (d <= 0) continue
    const e = (by[r.t] ??= { MBs: 0, perS: 0 })
    e.MBs += (d * r.b) / 2 ** 20 / secs
    e.perS += d / secs
  }
  return Object.fromEntries(Object.entries(by).sort((x, y) => y[1].MBs - x[1].MBs).slice(0, 25).map(([k, v]) => [k, { MBs: +v.MBs.toFixed(3), perS: +v.perS.toFixed(1) }]))
}, (Date.now() - u0) / 1000)
fs.writeFileSync(path.join(OUT, 'uploads.json'), JSON.stringify(upl, null, 1))
log(`uploads by owner (MB/s): ${Object.entries(upl).slice(0, 8).map(([k, v]) => `${k} ${v.MBs}`).join(' · ')}`)
const ledgerWin = await page.evaluate(() => window.__soak.take())
log(`gl window: ${JSON.stringify(ledgerWin.gl)}`)

// 2. the catch loop
let caught = 0
for (let k = 0; k < CATCHES * 3 && caught < CATCHES; k++) {
  const w = await page.evaluate(() => {
    const g = window.__gardener.pos
    return window.__game.sim.wilds.map((w) => ({ id: w.id, x: w.x, z: w.z, d: Math.hypot(w.x - g.x, w.z - g.z) })).sort((a, b) => a.d - b.d)[0] ?? null
  })
  if (!w) {
    await page.evaluate(() => window.__gardener.pos.set(window.__gardener.pos.x + 40, 0, window.__gardener.pos.z))
    await sleep(3000)
    continue
  }
  const r = await page.evaluate((id) => {
    const game = window.__game
    const g = window.__gardener
    const wild = game.sim.wilds.find((x) => x.id === id)
    g.pos.set(wild.x + 1, window.__groundMap.heightAt(wild.x + 1, wild.z), wild.z)
    g.goal = null
    for (let i = 0; i < 14; i++) {
      const v = game.sim.wilds.find((x) => x.id === id)
      if (!v || v.dazed > 0) break
      game.fight.bat.hit.clear()
      const s = game.fight.strike({ kind: 'wild', id })
      if (s) game.fx.push({ ...s, y: g.pos.y + 0.6, t: performance.now() / 1000 })
    }
    const v = game.sim.wilds.find((x) => x.id === id)
    if (!v || !(v.dazed > 0)) return 'not dazed'
    g.pos.set(v.x + 1, window.__groundMap.heightAt(v.x + 1, v.z), v.z)
    game.feeding.hand = 'carta'
    game.feeding.pressE()
    return 'pressed'
  }, w.id)
  await sleep(2200)
  const deck = await page.evaluate(() => window.__game.partida.deck.length)
  if (deck > caught) caught = deck
  if (r === 'pressed' && caught % 6 === 0 && caught > 0) await retained(`after ${caught} catches`)
}
// portraits finish (one card every ~0.5 s)
await sleep(8000)
await page.keyboard.press('i')
await sleep(2500)
await page.keyboard.press('i')
await retained(`catch loop done (${caught})`)

// 3. despawn churn: back and forth between two spots 300 m apart (the ring drops everything past 110 m)
for (let i = 0; i < CHURN; i++) {
  await page.evaluate((i) => {
    const m = window.__groundMap
    const zones = Object.values(window.__zones).map((q) => q.zone)
    const [tx, tz] = i % 2 ? [40, 40] : [-60, 330]
    for (let r = 0; r < 120; r += 4)
      for (let a = 0; a < 6.28; a += 0.5) {
        const x = tx + Math.cos(a) * r
        const z = tz + Math.sin(a) * r
        if (!m.contains(x, z) || !m.walkable(x, z) || zones.some((q) => q.dist(x, z) < q.radius + 4)) continue
        window.__gardener.pos.set(x, m.heightAt(x, z), z)
        window.__gardener.goal = null
        return
      }
  }, i)
  await sleep(9000)
  if (i % 4 === 3) await retained(`churn ${i + 1}`)
}
await retained('end')
await browser.close()
