// interleaved A/B (A B A B …) of DOM-over-canvas variants in the park: per segment, the GPU time actually executed by
// this Chrome's GPU process and by WindowServer (AGX user clients' accumulatedGPUTime), the CPU time of the GPU and
// renderer processes (SystemInfo.getProcessInfo), the rAF fps, and the CALayer delegation histogram.
// usage: node ab2.mjs --device desk|phone [--alpha-false] [--fauna] --pairs base/noblur:idle,base/noblur:walk [--cycles 6] [--secs 3]
import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
const require = createRequire('/Users/gerardogalan/Code/portfolio-pinata/package.json')
const { chromium } = require('playwright-core')
const HERE = new URL('.', import.meta.url).pathname
const arg = (k, d) => {
  const i = process.argv.indexOf(k)
  return i >= 0 ? process.argv[i + 1] : d
}
const device = arg('--device', 'desk')
const alphaFalse = process.argv.includes('--alpha-false')
const fauna = process.argv.includes('--fauna')
const CYCLES = Number(arg('--cycles', '6'))
const SECS = Number(arg('--secs', '3'))
const pairs = arg('--pairs', 'base/noblur:idle').split(',')
const tag = arg('--tag', `${device}${alphaFalse ? '-opaque' : ''}${fauna ? '-fauna' : ''}`)
fs.mkdirSync(HERE + 'out', { recursive: true })

const gpuTimes = () => JSON.parse(execFileSync('python3', ['-I', HERE + 'gputime.py'], { encoding: 'utf8' }))

const browser = await chromium.launch({
  channel: 'chrome',
  headless: false,
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--window-position=40,40'],
})
browser.on('disconnected', () => console.log('BROWSER DISCONNECTED'))
const ctx = await browser.newContext(device === 'phone' ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 })
if (alphaFalse)
  await ctx.addInitScript(() => {
    const orig = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, attrs) {
      if (type === 'webgl2' || type === 'webgl') attrs = { ...(attrs ?? {}), alpha: false }
      return orig.call(this, type, attrs)
    }
  })
await ctx.addInitScript(() => {
  window.__rec = { on: false, t: [] }
  const loop = (t) => {
    if (window.__rec.on) window.__rec.t.push(t)
    requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop)
})
const page = await ctx.newPage()
page.on('console', (m) => m.type() === 'error' && console.log('console:', m.text().slice(0, 160)))
await page.goto(`http://localhost:3003/prototype/parque${fauna ? '?fauna=true' : ''}`)
await page.waitForFunction(() => window.__park && window.__gardener && window.__jardin, null, { timeout: 180000 })
await page.waitForTimeout(12000)
const bcdp = await browser.newBrowserCDPSession()
const procs = async () => (await bcdp.send('SystemInfo.getProcessInfo')).processInfo
const pinfo = await procs()
const gpuPid = String(pinfo.find((p) => p.type === 'GPU')?.id)
const ws = Object.entries(gpuTimes()).find(([, v]) => v.name === 'WindowServer')?.[0]
console.log('gpu pid', gpuPid, 'windowserver', ws, JSON.stringify(pinfo.map((p) => [p.type, p.id])))
const env = await page.evaluate(() => {
  const c = document.querySelector('canvas')
  return { dpr: devicePixelRatio, coarse: matchMedia('(pointer: coarse)').matches, canvas: [c.width, c.height], alpha: c.getContext('webgl2')?.getContextAttributes().alpha }
})
console.log('ENV', JSON.stringify(env))
const hp = await ctx.newPage()
await page.bringToFront()
async function calayer() {
  await hp.goto('about:blank')
  await hp.goto('chrome://histograms/')
  await hp.waitForTimeout(600)
  const h = await bcdp.send('Browser.getHistograms', { query: 'Compositing.Renderer.CALayerResult', delta: true })
  await page.bringToFront()
  const x = h.histograms[0]
  return x ? Object.fromEntries(x.buckets.map((b) => [b.low, b.count])) : {}
}

const CSS = {
  noblur: '*{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}',
  opaquepanels: '*{backdrop-filter:none!important;-webkit-backdrop-filter:none!important} [class*=_hud_],[class*=_day_]{background:rgb(255 248 238 / 0.94)!important} [class*=_perf_],[class*=_panel_],[class*=_bar_]{background:rgb(20 16 14 / 0.93)!important} [class*=_tab_]{background:rgb(26 10 31 / 0.85)!important}',
  nohud: '[class*=_hud_],[class*=_day_],[class*=_perf_],[class*=_toggle_],[class*=_tab_],[class*=_drawer_],[class*=_stamina_],[class*=_panel_],[class*=_bar_],[class*=_hands_]{display:none!important}',
  noring: '[class*=_stamina_]{display:none!important}',
  ringnofx: '[class*=_stamina_]{filter:none!important;mask:none!important;-webkit-mask:none!important}',
  noblurringnofx: '*{backdrop-filter:none!important;-webkit-backdrop-filter:none!important} [class*=_stamina_]{filter:none!important;mask:none!important;-webkit-mask:none!important}',
  noblurringnoshadow: '*{backdrop-filter:none!important;-webkit-backdrop-filter:none!important} [class*=_stamina_]{filter:none!important}',
  noblurnoperf: '*{backdrop-filter:none!important;-webkit-backdrop-filter:none!important} [class*=_perf_]{display:none!important}',
  noperf: '[class*=_perf_]{display:none!important}',
  noblurshade: '*{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}',
}
async function setCss(name) {
  await page.evaluate((css) => {
    document.getElementById('__ab')?.remove()
    if (!css) return
    const s = document.createElement('style')
    s.id = '__ab'
    s.textContent = css
    document.head.append(s)
  }, CSS[name] ?? '')
}
async function ringSkip(on) {
  await page.evaluate((on) => {
    const el = document.querySelector('[class*=_stamina_]')
    if (!el) return
    if (!on) {
      delete el.style
      delete el.dataset
      return
    }
    const sink = new Proxy({}, { set: () => true, get: (t, k) => (k === 'setProperty' ? () => {} : undefined) })
    const dsink = new Proxy({}, { set: () => true })
    HTMLElement.prototype.__lookupGetter__('dataset').call(el).shown = 'false'
    Object.defineProperty(el, 'style', { configurable: true, get: () => sink })
    Object.defineProperty(el, 'dataset', { configurable: true, get: () => dsink })
  }, on)
}
async function setVariant(v, on) {
  if (v === 'base') return setCss('')
  if (CSS[v]) return setCss(on ? v : '')
  if (v === 'ringskip') return ringSkip(on)
  if (v === 'shade' || v === 'shadenoblur') {
    if (v === 'shadenoblur') await setCss(on ? 'noblur' : '')
    return page.keyboard.press('i')
  }
  if (v === 'navopen') return page.keyboard.press(on ? '`' : 'Escape')
}
const start = await page.evaluate(() => window.__gardener.pos.toArray())

async function segment(v, motion) {
  await setVariant(v, true)
  await page.evaluate((p) => {
    const g = window.__gardener
    g.pos.set(p[0], p[1], p[2])
    g.goal = null
  }, start)
  if (motion !== 'idle') {
    if (motion === 'sprint') await page.keyboard.down('Shift')
    await page.keyboard.down('w')
  }
  await page.waitForTimeout(1000)
  await calayer()
  const g0 = gpuTimes()
  const p0 = await procs()
  await page.evaluate(() => ((window.__rec.t = []), (window.__rec.on = true)))
  const t0 = Date.now()
  await page.waitForTimeout(SECS * 1000)
  const raf = await page.evaluate(() => {
    window.__rec.on = false
    const t = window.__rec.t
    return { n: t.length, fps: (t.length - 1) / ((t[t.length - 1] - t[0]) / 1000) }
  })
  const p1 = await procs()
  const g1 = gpuTimes()
  const dt = (Date.now() - t0) / 1000
  const ca = await calayer()
  if (motion !== 'idle') {
    await page.keyboard.up('w')
    if (motion === 'sprint') await page.keyboard.up('Shift')
  }
  await setVariant(v, false)
  const cpu = (type) => {
    const a = p0.filter((p) => p.type === type).reduce((s, p) => s + p.cpuTime, 0)
    const b = p1.filter((p) => p.type === type).reduce((s, p) => s + p.cpuTime, 0)
    return ((b - a) * 1000) / dt
  }
  return {
    fps: raf.fps,
    gpuMs: (g1[gpuPid].ns - g0[gpuPid].ns) / 1e6 / dt,
    wsMs: (g1[ws].ns - g0[ws].ns) / 1e6 / dt,
    cpuGpuProc: cpu('GPU'),
    cpuRenderer: cpu('renderer'),
    cpuBrowser: cpu('browser'),
    ca: `${ca[0] ?? 0}/${ca[19] ?? 0}${Object.keys(ca).filter((k) => k !== '0' && k !== '19').map((k) => ` ${k}:${ca[k]}`).join('')}`,
  }
}

const med = (a) => {
  const s = [...a].sort((x, y) => x - y)
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2
}
const all = []
for (const pr of pairs) {
  const [ab, motion] = pr.split(':')
  const [A, B] = ab.split('/')
  const rows = { A: [], B: [] }
  for (let i = 0; i < CYCLES; i++) {
    const order = i % 2 ? [['B', B], ['A', A]] : [['A', A], ['B', B]]
    for (const [k, v] of order) {
      const r = await segment(v, motion)
      rows[k].push(r)
      console.log(`  ${pr} ${k}=${v} #${i}: fps ${r.fps.toFixed(1)} gpu ${r.gpuMs.toFixed(1)} ms/s ws ${r.wsMs.toFixed(1)} ms/s cpu gpuproc ${r.cpuGpuProc.toFixed(0)} rend ${r.cpuRenderer.toFixed(0)} ms/s CA ${r.ca}`)
    }
  }
  const sum = {}
  for (const key of ['fps', 'gpuMs', 'wsMs', 'cpuGpuProc', 'cpuRenderer']) {
    const a = rows.A.map((r) => r[key])
    const b = rows.B.map((r) => r[key])
    const d = a.map((x, i) => x - b[i])
    sum[key] = { A: +med(a).toFixed(2), B: +med(b).toFixed(2), medDiff: +med(d).toFixed(2) }
  }
  // per frame: GPU ms per frame
  const pf = (r) => r.gpuMs / r.fps
  sum.gpuPerFrame = { A: +med(rows.A.map(pf)).toFixed(3), B: +med(rows.B.map(pf)).toFixed(3), medDiff: +med(rows.A.map((r, i) => pf(r) - pf(rows.B[i]))).toFixed(3) }
  const cpf = (r) => r.cpuGpuProc / r.fps
  sum.cpuGpuProcPerFrame = { A: +med(rows.A.map(cpf)).toFixed(3), B: +med(rows.B.map(cpf)).toFixed(3), medDiff: +med(rows.A.map((r, i) => cpf(r) - cpf(rows.B[i]))).toFixed(3) }
  const wpf = (r) => r.wsMs / r.fps
  sum.wsPerFrame = { A: +med(rows.A.map(wpf)).toFixed(3), B: +med(rows.B.map(wpf)).toFixed(3), medDiff: +med(rows.A.map((r, i) => wpf(r) - wpf(rows.B[i]))).toFixed(3) }
  console.log('SUMMARY', pr, JSON.stringify(sum))
  all.push({ pair: pr, sum, rows })
}
fs.writeFileSync(HERE + `out/ab2-${tag}-${Date.now()}.json`, JSON.stringify({ env, all }, null, 1))
await browser.close()
