// Loads the park on the phone path, waits for the landmark impostors, forces them on, flies up, screenshots,
// loses and restores the WebGL context (WEBGL_lose_context), screenshots again.
import { chromium } from '/Users/gerardogalan/Code/portfolio-pinata/node_modules/playwright-core/index.mjs'
const DIR = '/private/tmp/claude-501/-Users-gerardogalan-Code-portfolio-pinata/0776939c-8923-40c1-847d-430a0bd478f5/scratchpad/gap-webkit-iphone-ledger'
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] })
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
const page = await context.newPage()
const logs = []
page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning' || /context/i.test(m.text())) && logs.push(`${m.type()}: ${m.text().slice(0, 300)}`))
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`))
await page.goto('http://localhost:3003/prototype/parque?time=12')
const t0 = Date.now()
for (;;) {
  const n = await page.evaluate(() => Object.values(window.__landmarks ?? {}).filter((l) => l.state().impostor).length).catch(() => 0)
  if (n >= 14 || Date.now() - t0 > 200000) break
  await page.waitForTimeout(2000)
}
await page.waitForTimeout(4000)
// fly up and look over the park from the gardener's spot
await page.keyboard.press('f')
await page.waitForTimeout(500)
const pose = async () =>
  page.evaluate(() => {
    const st = window.__jardin
    for (const l of Object.values(window.__landmarks)) l.show('impostor')
    st.camera.position.set(-150, 260, -350)
    st.controls?.target?.set(150, 0, 150)
    st.camera.lookAt(150, 0, 150)
    st.controls?.update?.()
  })
await pose()
await page.waitForTimeout(1500)
await pose()
await page.screenshot({ path: `${DIR}/ctx-before.png` })
const info = await page.evaluate(async () => {
  const gl = window.__jardin.gl
  const ctx = gl.getContext()
  const ext = ctx.getExtension('WEBGL_lose_context')
  ext.loseContext()
  await new Promise((r) => setTimeout(r, 1500))
  ext.restoreContext()
  await new Promise((r) => setTimeout(r, 4000))
  return { lost: ctx.isContextLost(), programs: gl.info.programs?.length }
})
await pose()
await page.waitForTimeout(1500)
await pose()
await page.screenshot({ path: `${DIR}/ctx-after.png` })
console.log(JSON.stringify({ info, logs: logs.slice(0, 30) }, null, 1))
await browser.close()
