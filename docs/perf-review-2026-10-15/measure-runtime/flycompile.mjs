// Which programs compile on first use while walking/flying, the stall per render, and the custom key tails.
import { createRequire } from 'node:module'
import fs from 'node:fs'
const require = createRequire('/Users/gerardogalan/Code/portfolio-pinata/package.json')
const { chromium } = require('playwright-core')
const [name, target] = process.argv.slice(2)
const phone = process.argv.includes('--phone')
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await (await browser.newContext(phone ? { viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 })).newPage()
if (process.argv.includes('--cold')) await page.addInitScript(`window.__coldNonce = ${Date.now() % 1e9}`)
await page.addInitScript(() => {
  const cold = window.__coldNonce
  const P = WebGL2RenderingContext.prototype
  if (cold) {
    const ss = P.shaderSource
    P.shaderSource = function (sh, src) {
      if (src.includes('void main() {')) {
        const frag = this.getShaderParameter(sh, this.SHADER_TYPE) === this.FRAGMENT_SHADER
        src = src.replace('void main() {', `uniform float uNonce${cold};\nvoid main() {\n  if (uNonce${cold} > 1e30) { ${frag ? 'discard;' : 'gl_Position = vec4(0.0); return;'} }`)
      }
      return ss.call(this, sh, src)
    }
  }
  window.__sh = 0
  for (const k of ['getProgramParameter', 'getProgramInfoLog', 'getShaderInfoLog', 'getShaderParameter']) {
    const f = P[k]
    P[k] = function () { const t = performance.now(); const r = f.apply(this, arguments); window.__sh += performance.now() - t; return r }
  }
})
await page.goto('http://localhost:3005' + target, { waitUntil: 'commit' })
await page.waitForFunction(() => window.__jardin && window.__gardener, null, { timeout: 240000, polling: 200 })
await page.waitForTimeout(30000)
await page.evaluate(() => {
  const r = window.__jardin.gl
  const known = new Set(r.info.programs.map((p) => p.id))
  const L = (window.__fc = [])
  const orig = r.render
  r.render = function (s, c) {
    const t0 = performance.now(), s0 = window.__sh
    try { return orig.call(this, s, c) } finally {
      const fresh = r.info.programs.filter((p) => !known.has(p.id))
      if (fresh.length) {
        for (const p of fresh) known.add(p.id)
        L.push({ at: Math.round(t0), ms: Math.round(performance.now() - t0), sh: Math.round(window.__sh - s0), keys: fresh.map((p) => p.cacheKey.split(',').slice(-1)[0].slice(-110)) })
      }
    }
  }
})
// walk 15 s, then fly 15 s
await page.evaluate(() => {
  const g = window.__gardener, p = window.__park
  const lewis = p.buildings.find((b) => b.hero === 'naveLewis')
  const cx = lewis.ring.reduce((a, q) => a + q[0], 0) / lewis.ring.length, cz = lewis.ring.reduce((a, q) => a + q[1], 0) / lewis.ring.length
  const d = Math.hypot(cx - g.pos.x, cz - g.pos.z)
  g.goal = g.pos.clone().set(g.pos.x + ((cx - g.pos.x) / d) * 400, g.pos.y, g.pos.z + ((cz - g.pos.z) / d) * 400)
})
await page.waitForTimeout(15000)
const walk = await page.evaluate(() => window.__fc.splice(0))
await page.keyboard.press('f')
await page.waitForTimeout(1500)
await page.keyboard.down('w')
await page.waitForTimeout(15000)
await page.keyboard.up('w')
const fly = await page.evaluate(() => window.__fc.splice(0))
const sum = (a) => a.reduce((s, x) => s + x.ms, 0)
console.log(`[${name}] walk: ${walk.length} stalls ${sum(walk)} ms; fly: ${fly.length} stalls ${sum(fly)} ms`)
for (const [k, a] of [['walk', walk], ['fly', fly]]) for (const c of a.sort((x, y) => y.ms - x.ms).slice(0, 6)) console.log(' ', k, c.ms, 'ms sh', c.sh, 'n', c.keys.length, [...new Set(c.keys)].join(' ; ').slice(0, 600))
fs.writeFileSync(`/private/tmp/claude-501/-Users-gerardogalan-Code-portfolio-pinata/0776939c-8923-40c1-847d-430a0bd478f5/scratchpad/measure-runtime/out/flycompile-${name}.json`, JSON.stringify({ walk, fly }, null, 1))
await browser.close()
