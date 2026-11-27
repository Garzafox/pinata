// scratch: in /prototype/parque, how many draw calls the garden plot's instanced meshes cost when the plot is off-screen.
// Read-only: moves the gardener (dev handle) and hides meshes in the page only.
import { chromium } from '/Users/gerardogalan/Code/portfolio-pinata/node_modules/playwright-core/index.mjs'
import { acquire } from '/Users/gerardogalan/Code/portfolio-pinata/scripts/pinata/slot.mjs'
await acquire('shoot')
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })
const route = process.argv[2] ?? '/prototype/parque'
await page.goto(`http://127.0.0.1:3003${route}`)
await page.waitForTimeout(45000)
const frameCalls = () =>
  page.evaluate(
    () =>
      new Promise((res) => {
        const gl = window.__jardin.gl
        const out = []
        const tick = () => {
          out.push([gl.info.render.calls, gl.info.render.triangles])
          if (out.length < 30) requestAnimationFrame(tick)
          else res(out.slice(5))
        }
        requestAnimationFrame(tick)
      }),
  )
const avg = (a) => [Math.round(a.reduce((s, x) => s + x[0], 0) / a.length), Math.round(a.reduce((s, x) => s + x[1], 0) / a.length)]
const info = await page.evaluate(() => {
  const st = window.__jardin
  const list = []
  st.scene.traverse((o) => {
    if (!o.isInstancedMesh) return
    let tag = ''
    for (let p = o; p; p = p.parent) if (p.userData?.perf) { tag = p.userData.perf; break }
    if (tag !== 'pieces') return
    list.push({ count: o.count, cap: o.instanceMatrix.count, culled: o.frustumCulled, cast: o.castShadow })
  })
  return { gardener: [window.__gardener.pos.x, window.__gardener.pos.z], horno: window.__park.horno3, list }
})
console.log('plot meshes', JSON.stringify(info))
const near = avg(await frameCalls())
// walk the gardener (and so the camera) to Horno 3, facing on toward it: the plot is behind
await page.evaluate(() => {
  const g = window.__gardener
  const [hx, hz] = window.__park.horno3
  const d = Math.hypot(hx, hz)
  g.pos.set(hx * (1 - 60 / d), g.pos.y, hz * (1 - 60 / d))
  g.goal = null
})
await page.waitForTimeout(8000)
const awayOn = avg(await frameCalls())
await page.evaluate(() => {
  window.__hidden = []
  window.__jardin.scene.traverse((o) => {
    if (!o.isInstancedMesh) return
    for (let p = o; p; p = p.parent) if (p.userData?.perf === 'pieces') { if (o.visible) { o.visible = false; window.__hidden.push(o) } break }
  })
})
const awayOff = avg(await frameCalls())
const inView = await page.evaluate(() => {
  const st = window.__jardin
  const THREE_Frustum = st.camera.constructor // not used
  const m = st.camera.projectionMatrix.clone().multiply(st.camera.matrixWorldInverse)
  // the plot's sphere: centre (0, 1.5, 0), radius 16 — in clip space test its centre only, for a rough answer
  const v = { x: 0, y: 1.5, z: 0 }
  const e = m.elements
  const w = e[3] * v.x + e[7] * v.y + e[11] * v.z + e[15]
  return { camera: st.camera.position.toArray().map(Math.round), plotCentreClipW: w }
})
console.log('near plot: calls/tris', near, '| away, plot meshes on:', awayOn, '| away, plot meshes hidden:', awayOff, JSON.stringify(inView))
await browser.close()
