// PROTOTYPE tooling — Parque Fundidora in headless Chrome: walks the gardener (W held for 2 s must move it), walks it into
// Nave Lewis (it must never end up inside) and into Lago Aceración (it must never set foot in the water), then flies (F) and screenshots fixed viewpoints: the meadow toward Horno 3, the
// lake, gate A3 from inside, and high over the park. With --bench it first runs ?bench=1 and prints its results.
// usage: node scripts/parque/walk.mjs [http://localhost:3003] [--bench]   (screenshots → $OUT, default the OS temp folder)
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { chromium } from 'playwright-core'
import { acquire } from '../pinata/slot.mjs'

const base = process.argv.find((a) => a.startsWith('http')) ?? 'http://localhost:3003'
const out = process.env.OUT ?? path.join(os.tmpdir(), 'parque-shots')
fs.mkdirSync(out, { recursive: true })
// one of a few machine-wide shoot slots (pinata/slot.mjs), at low priority (Chrome inherits it): parallel builders
// queue here instead of opening ten browsers at once
await acquire('shoot')
os.setPriority(10)
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
page.on('console', (m) => m.type() === 'error' && console.log('console:', m.text()))
let failed = false

if (process.argv.includes('--bench')) {
  await page.goto(`${base}/prototype/parque?bench=1`)
  await page.waitForSelector('[data-bench-done]', { timeout: 300000 })
  console.log(await page.textContent('[data-bench-done]'))
}

await page.goto(`${base}/prototype/parque`)
await page.waitForFunction(() => window.__park && window.__gardener && window.__jardin, null, { timeout: 120000 })
await page.waitForTimeout(8000)
await page.keyboard.press('p') // fold the perf panel so it doesn't cover the view
const pos = () => page.evaluate(() => window.__gardener.pos.toArray())
const a = await pos()
await page.keyboard.down('w')
await page.waitForTimeout(2000)
await page.keyboard.up('w')
const b = await pos()
const walked = Math.hypot(b[0] - a[0], b[2] - a[2])
console.log(`walked ${walked.toFixed(1)} m with W held 2 s`)
if (walked < 2) {
  console.log('FAIL: the gardener did not walk')
  failed = true
}
await page.screenshot({ path: path.join(out, 'walking.png') })

// into a wall: stand the gardener 10 m north of Nave Lewis's northernmost point, send it at the building's middle for
// 8 s, and it must end up outside the footprint (it slides along the wall or stops, never walks through)
const wall = await page.evaluate(async () => {
  const p = window.__park
  const g = window.__gardener
  const lewis = p.buildings.find((x) => x.hero === 'naveLewis').ring
  const inside = (x, z) => {
    let k = false
    for (let i = 0, j = lewis.length - 1; i < lewis.length; j = i++) {
      const [xi, zi] = lewis[i]
      const [xj, zj] = lewis[j]
      if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) k = !k
    }
    return k
  }
  const c = lewis.reduce((s, q) => [s[0] + q[0] / lewis.length, s[1] + q[1] / lewis.length], [0, 0])
  const north = lewis.reduce((a, q) => (q[1] < a[1] ? q : a))
  g.pos.set(north[0], 0, north[1] - 10)
  g.goal = g.pos.clone().set(c[0], 0, c[1])
  await new Promise((r) => setTimeout(r, 8000))
  return { at: [g.pos.x, g.pos.z], inside: inside(g.pos.x, g.pos.z) }
})
console.log(`sent into Nave Lewis: ended at ${wall.at.map((v) => v.toFixed(1)).join(', ')}, ${wall.inside ? 'INSIDE' : 'outside'} the footprint`)
if (wall.inside) {
  console.log('FAIL: the gardener walked into Nave Lewis')
  failed = true
}

// into the lake: stand the gardener 6 m off Lago Aceración's shore, south of its middle, send it at the middle for 8 s,
// and it must never set foot in the water (the shore map's distance under it stays ≥ 0 all the way)
const lakeWalk = await page.evaluate(async () => {
  const p = window.__park
  const m = window.__groundMap
  const g = window.__gardener
  const lake = p.water.filter((w) => w.name === 'Lago Aceración').sort((a, b) => b.ring.length - a.ring.length)[0].ring
  const [lx, lz] = lake.reduce((s, q) => [s[0] + q[0] / lake.length, s[1] + q[1] / lake.length], [0, 0])
  let z = lz
  while (m.shore(lx, z) < 6) z += 1
  g.pos.set(lx, m.heightAt(lx, z), z)
  g.goal = g.pos.clone().set(lx, 0, lz)
  let wettest = Infinity
  for (let t = 0; t < 80; t++) {
    await new Promise((r) => setTimeout(r, 100))
    wettest = Math.min(wettest, m.shore(g.pos.x, g.pos.z))
  }
  return { at: [g.pos.x, g.pos.z], wettest }
})
console.log(`sent into the lake: ended at ${lakeWalk.at.map((v) => v.toFixed(1)).join(', ')}, never nearer the water than ${lakeWalk.wettest.toFixed(2)} m`)
if (lakeWalk.wettest < 0) {
  console.log('FAIL: the gardener walked into the water')
  failed = true
}

await page.keyboard.press('f')
await page.waitForTimeout(1500)
const views = await page.evaluate(() => {
  const p = window.__park
  const mean = (r) => r.reduce((s, q) => [s[0] + q[0] / r.length, s[1] + q[1] / r.length], [0, 0])
  const [hx, hz] = p.horno3
  const d = Math.hypot(hx, hz)
  const lake = mean(p.water.filter((w) => w.name === 'Lago Aceración').sort((a, b) => b.ring.length - a.ring.length)[0].ring)
  const gate = p.points.find((q) => q.kind === 'gate' && q.name === 'A3').at
  const cx = (p.map.x0 + p.map.x1) / 2
  const cz = (p.map.z0 + p.map.z1) / 2
  return [
    { name: 'meadow-to-horno3', cam: [(-hx / d) * 10, 3, (-hz / d) * 10], target: [hx, 30, hz] },
    { name: 'lake', cam: [lake[0] - 80, 40, lake[1] - 80], target: [lake[0], 0, lake[1]] },
    { name: 'gate-a3', cam: [gate[0], 8, gate[1] + 30], target: [gate[0], 1, gate[1]] },
    { name: 'high', cam: [cx, 700, cz + 500], target: [cx, 0, cz] },
  ]
})
for (const v of views) {
  await page.evaluate((v) => {
    const { camera, controls } = window.__jardin
    camera.position.set(...v.cam)
    controls.target.set(...v.target)
    controls.update()
  }, v)
  await page.waitForTimeout(2500)
  await page.screenshot({ path: path.join(out, `${v.name}.png`) })
  console.log('shot', path.join(out, `${v.name}.png`))
}
await browser.close()
if (failed) process.exit(1)
