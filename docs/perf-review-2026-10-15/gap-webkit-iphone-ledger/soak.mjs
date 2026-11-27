// Near-version build/drop cycles on a far landmark (salon, ~1.5 km off): does GPU/canvas memory come back each cycle?
import { chromium } from '/Users/gerardogalan/Code/portfolio-pinata/node_modules/playwright-core/index.mjs'
const DIR = '/private/tmp/claude-501/-Users-gerardogalan-Code-portfolio-pinata/0776939c-8923-40c1-847d-430a0bd478f5/scratchpad/gap-webkit-iphone-ledger'
const KEY = process.argv[2] ?? 'salon'
const CYCLES = Number(process.argv[3] ?? 5)
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--js-flags=--expose-gc'] })
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true })
await context.addInitScript({ content: 'window.__cfg = {};' })
await context.addInitScript({ path: `${DIR}/hook.js` })
const page = await context.newPage()
const cdp = await context.newCDPSession(page)
await page.goto('http://localhost:3003/prototype/parque')
const t0 = Date.now()
for (;;) {
  const n = await page.evaluate(() => Object.values(window.__landmarks ?? {}).filter((l) => l.state().impostor).length).catch(() => 0)
  if (n >= 14 || Date.now() - t0 > 200000) break
  await page.waitForTimeout(2000)
}
await page.waitForTimeout(6000)
const measure = async (label) => {
  await cdp.send('HeapProfiler.collectGarbage')
  await page.waitForTimeout(800)
  await cdp.send('HeapProfiler.collectGarbage')
  await page.waitForTimeout(400)
  return page.evaluate(
    ([label, key]) => {
      const L = window.__ledger
      let tex = 0, rb = 0, buf = 0, cv = 0, ncv = 0
      for (const r of L.tex.values()) tex += r.bytes
      for (const r of L.rb.values()) rb += r.bytes
      for (const r of L.buf.values()) buf += r.bytes
      for (const c of L.canvases) {
        const el = c.ref.deref()
        if (el) (cv += el.width * el.height * 4), ncv++
      }
      const gl = window.__jardin.gl
      const MB = (b) => Math.round((b / 2 ** 20) * 10) / 10
      const st = window.__landmarks[key].state()
      return { label, near: st.near, d: st.d, texMB: MB(tex), rbMB: MB(rb), bufMB: MB(buf), nTex: L.tex.size, canvasMB: MB(cv), canvases: ncv, threeTextures: gl.info.memory.textures, threeGeometries: gl.info.memory.geometries }
    },
    [label, KEY],
  )
}
const rows = [await measure('settled')]
for (let i = 1; i <= CYCLES; i++) {
  await page.evaluate((k) => window.__landmarks[k].show('near'), KEY)
  for (let w = 0; w < 30; w++) {
    await page.waitForTimeout(500)
    if (await page.evaluate((k) => window.__landmarks[k].state().near && window.__landmarks[k].state().f > 0.99, KEY)) break
  }
  await page.waitForTimeout(1500)
  rows.push(await measure(`cycle ${i}: near shown`))
  await page.evaluate((k) => window.__landmarks[k].show(null), KEY)
  for (let w = 0; w < 30; w++) {
    await page.waitForTimeout(500)
    if (!(await page.evaluate((k) => window.__landmarks[k].state().near, KEY))) break
  }
  await page.waitForTimeout(1500)
  rows.push(await measure(`cycle ${i}: near dropped`))
}
console.table(rows)
await browser.close()
