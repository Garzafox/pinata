// scratch: do textures/geometries come back when a landmark's near version or interior is dropped? (near ↔ far cycles)
// and how many colliders the awake zones hold.
import { createRequire } from 'node:module'
const require = createRequire('/Users/gerardogalan/Code/portfolio-pinata/package.json')
const { chromium } = require('playwright-core')

const base = 'http://localhost:3003'
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-precise-memory-info'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
page.on('console', (m) => m.type() === 'error' && console.log('console:', m.text().slice(0, 200)))
await page.goto(`${base}/prototype/parque`)
await page.waitForFunction(() => window.__park && window.__gardener && window.__jardin, null, { timeout: 180000 })
await page.waitForTimeout(25000)

const counts = (tag) =>
  page.evaluate((tag) => {
    const gl = window.__jardin.gl
    const L = window.__landmarks
    const near = Object.entries(L).filter(([, v]) => v.state().near).map(([k]) => k)
    const inner = Object.entries(L).filter(([, v]) => v.state().interior?.built).map(([k]) => k)
    let colliders = 0
    let worlds = 0
    for (const z of Object.values(window.__zones ?? {})) {
      const w = z.zone.walker.world
      if (w) {
        worlds++
        colliders += w.colliders.len()
      }
    }
    return { tag, textures: gl.info.memory.textures, geometries: gl.info.memory.geometries, heapMB: +(performance.memory.usedJSHeapSize / 2 ** 20).toFixed(1), near: near.join(','), interiors: inner.join(','), worlds, colliders }
  }, tag)

const goto = (x, z) =>
  page.evaluate(
    ([x, z]) => {
      const g = window.__gardener
      g.pos.set(x, window.__groundMap.heightAt(x, z), z)
      g.goal = null
    },
    [x, z],
  )

const origin = (k) => page.evaluate((k) => window.__landmarks[k].state().origin, k)
const h3 = await origin('horno3')
const salon = await origin('salon')
const far = await page.evaluate(([a, b]) => {
  const B = window.__park.bounds
  let best = null
  for (let x = B.x0 + 100; x < B.x1 - 100; x += 50)
    for (let z = B.z0 + 100; z < B.z1 - 100; z += 50) {
      const d = Math.min(Math.hypot(x - a[0], z - a[2]), Math.hypot(x - b[0], z - b[2]))
      if (!best || d > best[2]) best = [x, z, d]
    }
  return best
}, [h3, salon])
console.log('far spot', JSON.stringify(far), 'horno3', JSON.stringify(h3), 'salon', JSON.stringify(salon))
console.log(JSON.stringify(await counts('start')))
for (let i = 0; i < 3; i++) {
  // by Horno 3 (its interior builds within 160 m of the camera) and Salón (its near version within 250 m)
  await goto(h3[0] - 60, h3[2] + 60)
  await page.waitForTimeout(9000)
  console.log(JSON.stringify(await counts(`cycle ${i}: by Horno 3`)))
  await goto(salon[0] + 80, salon[2] + 80)
  await page.waitForTimeout(9000)
  console.log(JSON.stringify(await counts(`cycle ${i}: by Salon`)))
  // far from both (> 760 m from Salón, > 400 m from Horno 3): the garden end of the park
  await goto(far[0], far[1])
  await page.waitForTimeout(9000)
  console.log(JSON.stringify(await counts(`cycle ${i}: far away`)))
}
await browser.close()
