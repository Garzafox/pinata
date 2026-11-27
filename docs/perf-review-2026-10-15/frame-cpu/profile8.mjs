// scratch: shadow-map redraws a second in the park with the game's clock running (?fauna=1) vs a still clock (no fauna),
// and the draw calls / CPU of a frame with the shadow pass against one without
import { chromium } from '/Users/gerardogalan/Code/portfolio-pinata/node_modules/playwright-core/index.mjs'
import { acquire } from '/Users/gerardogalan/Code/portfolio-pinata/scripts/pinata/slot.mjs'

await acquire('shoot')
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
for (const q of ['fauna=1', 'fauna=0']) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  await page.goto(`http://localhost:3003/prototype/parque?${q}`)
  await page.waitForFunction(() => window.__park && window.__gardener && window.__jardin, null, { timeout: 240000 })
  await page.waitForTimeout(15000)
  const r = await page.evaluate(async () => {
    const gl = window.__jardin.gl
    const sm = gl.shadowMap
    // wrap the shadow pass (in this page only) to time it and count its calls
    const render = sm.render
    const st = { passes: 0, ms: 0, calls: 0 }
    sm.render = function (...a) {
      const drew = sm.enabled && (sm.autoUpdate || sm.needsUpdate)
      const before = gl.info.render.calls
      const t = performance.now()
      render.apply(this, a)
      if (!drew) return
      st.ms += performance.now() - t
      st.calls += gl.info.render.calls - before
      st.passes++
    }
    let frames = 0
    const t0 = performance.now()
    await new Promise((res) => {
      const f = () => {
        frames++
        if (performance.now() - t0 < 5000) requestAnimationFrame(f)
        else res()
      }
      requestAnimationFrame(f)
    })
    sm.render = render
    return { frames, seconds: 5, passesPerSec: +(st.passes / 5).toFixed(1), msPerPass: +(st.ms / Math.max(1, st.passes)).toFixed(3), callsPerPass: +(st.calls / Math.max(1, st.passes)).toFixed(1), framesCalls: gl.info.render.calls, autoUpdate: sm.autoUpdate }
  })
  console.log(q, JSON.stringify(r))
  await page.close()
}
await browser.close()
