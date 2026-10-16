// PROTOTYPE tooling — fixed views of the park for before/after (docs/superpowers/plans/2026-09-29-park-far-ground.md):
// third (third person on a path by a grove, the gardener stood there, so the real shadows are in view), near (on the round plaza's ring by Lago Aceración's west end), shore (the lake up close, just off its south
// shore), edge (the gardener's eye on the bank of that shore, looking out over the water's edge), fly (a grazing look
// over the lake), top (straight down from 240 m, east up, over the lake's west end and the round plaza west of it: the
// user's own view) and road (the avenue north of the lake, from 25 m up), at each ?time, for a ?look; prints the ground
// map's bytes, the far swatches' atlas and their total, the renderer's memory, and the ground's and edge's triangles
// (the perf panel's rows). For the ground in motion, motion.mjs.
// usage: OUT=dir node scripts/parque/shots.mjs [http://localhost:3003] [--look=A] [--times=12,18.5] [--aa=0]
//        [--views=third,near,shore,edge,fly,top,road]
import os from 'node:os'
import path from 'node:path'
import fs from 'node:fs'
import { chromium } from 'playwright-core'
import { acquire } from '../pinata/slot.mjs'

const base = process.argv.find((a) => a.startsWith('http')) ?? 'http://localhost:3003'
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d
const look = arg('look', '')
const times = arg('times', '12,18.5').split(',').map(Number)
const aa = arg('aa', '')
const only = arg('views', '').split(',').filter(Boolean)
const out = process.env.OUT ?? path.join(os.tmpdir(), 'parque-shots')
fs.mkdirSync(out, { recursive: true })
// one of a few machine-wide shoot slots (pinata/slot.mjs), at low priority (Chrome inherits it): parallel builders
// queue here instead of opening ten browsers at once
await acquire('shoot')
os.setPriority(10)
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
page.on('console', (m) => m.type() === 'error' && console.log('console:', m.text().slice(0, 2000)))
page.on('pageerror', (e) => console.log('pageerror:', e.message.slice(0, 2000)))
for (const t of times) {
  const q = new URLSearchParams({ time: String(t) })
  if (look) q.set('look', look)
  if (aa) q.set('aa', aa)
  await page.goto(`${base}/prototype/parque?${q}`)
  await page.waitForFunction(() => window.__park && window.__gardener && window.__jardin, null, { timeout: 120000 })
  await page.waitForTimeout(9000)
  await page.keyboard.press('p') // fold the perf panel so it doesn't cover the view
  await page.keyboard.press('f')
  await page.waitForTimeout(1200)
  const views = await page.evaluate(() => {
    const p = window.__park
    const lake = p.water.filter((w) => w.name === 'Lago Aceración').sort((a, b) => b.ring.length - a.ring.length)[0].ring
    const [lx, lz] = lake.reduce((s, q) => [s[0] + q[0] / lake.length, s[1] + q[1] / lake.length], [0, 0])
    // the lake runs east–west; its islands sit at the west end, and the round plaza (a ring of footway with spokes) just
    // west of that
    const tip = lake.reduce((a, q) => (q[0] < a[0] ? q : a))
    const mean = (r) => r.reduce((s, q) => [s[0] + q[0] / r.length, s[1] + q[1] / r.length], [0, 0])
    const rings = p.paths.filter((q) => q.line.length > 8 && Math.hypot(q.line[0][0] - q.line.at(-1)[0], q.line[0][1] - q.line.at(-1)[1]) < 3)
    const ring = rings.map((q) => ({ q, c: mean(q.line) })).sort((a, b) => Math.hypot(a.c[0] - tip[0], a.c[1] - tip[1]) - Math.hypot(b.c[0] - tip[0], b.c[1] - tip[1]))[0]
    // near: 2.4 m over the ring's southernmost point, looking north-east along it, over the plaza toward the
    // islands
    const south = ring.q.line.reduce((a, q) => (q[1] > a[1] ? q : a))
    const y = window.__groundMap?.heightAt(south[0], south[1]) ?? 0
    // road: the park's north avenue (Calzada Madero) from 25 m up, 60 m south of its vertex nearest the lake
    const madero = p.roads.filter((r) => r.name === 'Calzada Francisco I. Madero').flatMap((r) => r.line)
    const av = madero.reduce((a, q) => (Math.hypot(q[0] - lx, q[1] - lz) < Math.hypot(a[0] - lx, a[1] - lz) ? q : a))
    // shore: the water up close, 3 m over it: over the southernmost open water (15 m or more from any shore or island),
    // looking north across the lake
    const lakeW = p.water.find((w) => w.ring === lake)
    const inRing = (r, x, z) => {
      let c = false
      for (let i = 0, j = r.length - 1; i < r.length; j = i++)
        if (r[i][1] > z !== r[j][1] > z && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c
      return c
    }
    const edgeD = (r, x, z) => {
      let d = Infinity
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const [ax, az] = r[j], [bx, bz] = r[i]
        const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1)))
        d = Math.min(d, Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az)))
      }
      return d
    }
    let sc = [lx, lz]
    for (let z = Math.max(...lake.map((q) => q[1])); z > lz; z -= 2) {
      const xs = lake.map((q) => q[0])
      const hit = []
      for (let x = Math.min(...xs); x < Math.max(...xs); x += 2)
        if (inRing(lake, x, z) && !lakeW.holes.some((h) => inRing(h, x, z)) && Math.min(edgeD(lake, x, z), ...lakeW.holes.map((h) => edgeD(h, x, z))) >= 15) hit.push(x)
      if (hit.length) {
        sc = [hit[hit.length >> 1], z]
        break
      }
    }
    const sy = window.__groundMap?.heightAt(sc[0], sc[1]) ?? 0
    // edge: the gardener's eye on the bank (4 m back from the lake's south shore, below the open water's middle),
    // looking out over the water's edge
    let ez = sc[1]
    while (window.__groundMap && window.__groundMap.shore(sc[0], ez) < 4) ez += 0.5
    const ey = window.__groundMap?.heightAt(sc[0], ez) ?? 0
    // third: third person on a path in a clearing among trees (the path vertex with the most trees within 40 m, at most
    // two within 12 m and none within 12 m of the camera),
    // the gardener stood there (the sun's shadow patch follows it), the camera 18 m behind (south) and 16 m up, looking
    // north past it, so the hand-over from the real shadows to the painted ones (20–30 m out) is in view
    const T = p.trees
    let best = null
    for (const q of p.paths) {
      if (q.width < 2) continue
      for (const [x, z] of q.line) {
        let n = 0
        let close = 0
        let clear = true
        for (let t = 0; t < T.length; t += 4) {
          const d = Math.hypot(T[t] - x, T[t + 1] - z)
          if (Math.hypot(T[t] - x + 5, T[t + 1] - z - 18) < 12) clear = false
          if (d < 12) close++
          if (d < 40) n++
        }
        if (close > 2) clear = false
        if (clear && (!best || n > best.n)) best = { n, x, z }
      }
    }
    const gy = window.__groundMap?.heightAt(best.x, best.z) ?? 0
    return [
      { name: 'third', cam: [best.x - 5, gy + 16, best.z + 18], target: [best.x, gy, best.z - 8], gardener: [best.x, gy, best.z] },
      { name: 'near', cam: [south[0], y + 2.4, south[1]], target: [south[0] + 14, y, south[1] - 12] },
      { name: 'shore', cam: [sc[0], sy + 3, sc[1]], target: [sc[0], sy - 1, sc[1] - 30] },
      { name: 'edge', cam: [sc[0] - 3, ey + 1.6, ez], target: [sc[0] + 6, ey - 0.6, ez - 14] },
      { name: 'fly', cam: [lx - 80, 40, lz - 80], target: [lx, 0, lz] },
      // the user's own view: straight down, east up (the lake's west end top, the round plaza below it), ~200 × 320 m
      { name: 'top', cam: [tip[0] - 20.1, 240, tip[1] - 10], target: [tip[0] - 20, 0, tip[1] - 10] },
      { name: 'road', cam: [av[0], 25, av[1] + 60], target: [av[0], 0, av[1]] },
    ]
  })
  for (const v of views) {
    if (only.length && !only.includes(v.name)) continue
    await page.evaluate((v) => {
      const { camera, controls } = window.__jardin
      // (a view that stands the gardener somewhere: the sun's shadow patch goes with it)
      if (v.gardener) window.__gardener.pos.set(...v.gardener)
      // the near view looks along the ground, lower than the orbit's usual limit
      controls.maxPolarAngle = v.name === 'near' || v.name === 'shore' || v.name === 'edge' ? 1.56 : 1.45
      camera.position.set(...v.cam)
      controls.target.set(...v.target)
      controls.update()
    }, v)
    // the near trees stream in round the camera (and, where the gardener's been stood somewhere, the casting trees and
    // the shadow map with them)
    await page.waitForTimeout(v.gardener ? 8000 : 4000)
    const file = path.join(out, `${v.name}-${look || 'default'}-${String(t).replace('.', '_')}.png`)
    await page.screenshot({ path: file })
    console.log('shot', file)
  }
  const mem = await page.evaluate(() => {
    const { gl, scene } = window.__jardin
    // triangles by the perf tag of each visible mesh's nearest tagged ancestor, as the perf panel counts them
    const rows = {}
    scene.traverseVisible((o) => {
      if (!o.isMesh) return
      let tag = 'other'
      for (let p = o; p; p = p.parent)
        if (p.userData.perf) {
          tag = p.userData.perf
          break
        }
      const g = o.geometry
      const n = g.index ? g.index.count : (g.attributes.position?.count ?? 0)
      const tris = Math.floor(Math.min(n, g.drawRange.count) / 3) * (o.isInstancedMesh ? o.count : 1)
      rows[tag] = (rows[tag] ?? 0) + tris
    })
    // the far swatches' atlas: its layers and mips on the GPU, and its JS copy if still held
    const at = window.__swatches?.image
    const swatches = at ? { gpu: Math.round((at.width * at.height * at.depth * 4 * 4) / 3), js: at.data?.length ?? 0 } : null
    const map = window.__groundMap?.bytes ?? null
    const total = map && swatches ? map.gpu + map.cpu + swatches.gpu + swatches.js : null
    return { map, swatches, total, gl: gl.info.memory, triangles: { ground: rows.ground ?? 0, edge: rows.edge ?? 0, water: rows.water ?? 0 } }
  })
  console.log('memory', JSON.stringify(mem))
}
await browser.close()
