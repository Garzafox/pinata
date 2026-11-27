// scratch: one cold-ish load of the park in headless Chrome against the running dev server (read-only: GETs only),
// recording the load's console timings, long tasks, frame gaps, time spent blocked in shader links, and the renderer's
// counts at the end. usage: node browser-load.mjs [desktop|phone] [seconds after load]
const { acquire } = await import('/Users/gerardogalan/Code/portfolio-pinata/scripts/pinata/slot.mjs')
const { chromium } = await import('/Users/gerardogalan/Code/portfolio-pinata/node_modules/playwright-core/index.mjs')
const mode = process.argv[2] ?? 'desktop'
const settle = Number(process.argv[3] ?? 25)
await acquire('shoot')
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc'] })
const ctx = await browser.newContext(
  mode === 'phone' ? { viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 800 } },
)
const page = await ctx.newPage()
await page.addInitScript(() => {
  const w = window
  w.__lt = []
  w.__gaps = []
  w.__links = []
  w.__canvases = []
  const gc = HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext = function (...a) {
    if (!this.__tracked && (a[0] === '2d')) { this.__tracked = 1; w.__canvases.push([new WeakRef(this), (new Error().stack || '').split('\n').slice(2, 5).map((l) => l.trim().replace(/^at /, '').replace(/https?:\/\/localhost:\d+\//, '').replace(/\?[^:)]*/, '')).join(' < ')]) }
    return gc.apply(this, a)
  }
  try {
    new PerformanceObserver((l) => l.getEntries().forEach((e) => w.__lt.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ type: 'longtask', buffered: true })
  } catch {}
  let last = 0
  const tick = (t) => {
    if (last && t - last > 50) w.__gaps.push([Math.round(last), Math.round(t - last)])
    last = t
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
  // time blocked waiting on a program's link (three asks LINK_STATUS on first use unless compileAsync made it ready)
  for (const C of [w.WebGL2RenderingContext, w.WebGLRenderingContext]) {
    if (!C) continue
    const gp = C.prototype.getProgramParameter
    C.prototype.getProgramParameter = function (p, pname) {
      if (pname !== 0x8b82) return gp.call(this, p, pname)
      const t0 = performance.now()
      const r = gp.call(this, p, pname)
      const ms = performance.now() - t0
      w.__links.push([Math.round(t0), +ms.toFixed(1)])
      return r
    }
  }
})
const t0 = Date.now()
const logs = []
const all = []
page.on('console', (m) => {
  const s = m.text()
  all.push(`${String(Date.now() - t0).padStart(6)} ${s.slice(0, 400)}`)
  if (/\[parque\]|park trees|park night|\[landmark|swatch|interior|error|failed/i.test(s)) logs.push(`${String(Date.now() - t0).padStart(6)} ${s.slice(0, 260)}`)
})
await page.goto('http://localhost:3003/prototype/parque', { waitUntil: 'domcontentloaded', timeout: 120000 })
const tNav = Date.now() - t0
await page.waitForFunction(() => window.__park && window.__jardin, null, { timeout: 180000, polling: 200 })
const tScene = await page.evaluate(() => Math.round(performance.now()))
const tFirst = await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(Math.round(performance.now()))))))
await page.waitForTimeout(settle * 1000)
const canv = await page.evaluate(async () => {
  window.gc?.(); await new Promise((r) => setTimeout(r, 300)); window.gc?.()
  const alive = window.__canvases.map(([r, st]) => [r.deref(), st]).filter(([c]) => c && c.width * c.height > 0)
  const by = new Map()
  for (const [c, st] of alive) { const k = st.split(' < ')[0]; const e = by.get(k) ?? { n: 0, px: 0, sizes: [] }; e.n++; e.px += c.width * c.height; if (e.sizes.length < 4) e.sizes.push(c.width + 'x' + c.height); by.set(k, e) }
  return { created: window.__canvases.length, alive: alive.length, mb: +(alive.reduce((a, [c]) => a + c.width * c.height * 4, 0) / 1e6).toFixed(1), by: [...by].sort((a, b) => b[1].px - a[1].px).slice(0, 12).map(([k, e]) => `${(e.px * 4 / 1e6).toFixed(1)} MB ${e.n}× ${e.sizes.join(',')} ${k}`) }
})
const out = await page.evaluate(() => {
  const st = window.__jardin
  const gl = st.gl
  const progs = gl.info.programs ?? []
  const mem = performance.memory
  // textures reachable from the scene's materials and the ground's own, by size
  const seen = new Set()
  const tex = []
  const add = (t, where) => {
    if (!t || seen.has(t) || !t.isTexture) return
    seen.add(t)
    const img = t.image ?? {}
    const w = img.width ?? t.source?.data?.width ?? 0
    const h = img.height ?? t.source?.data?.height ?? 0
    const d = img.depth ?? 1
    tex.push({ where, name: t.name || t.constructor.name, w, h, d, type: t.type, format: t.format, mips: t.generateMipmaps || t.mipmaps?.length > 0 })
  }
  st.scene.traverse((o) => {
    const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []
    let tag = ''
    for (let p = o; p; p = p.parent) if (p.userData?.perf) { tag = p.userData.perf; break }
    let lm = ''
    for (let p = o; p; p = p.parent) if (p.position && p.parent === st.scene && p.userData?.perf === 'landmark') { lm = p.position.toArray().map((v) => Math.round(v)).join(','); break }
    for (const m of ms) {
      for (const k of Object.keys(m)) if (m[k]?.isTexture) add(m[k], tag + (lm ? '@' + lm : '') + ' ' + m.type + '.' + k)
      const u = m.uniforms ?? m.userData?.shader?.uniforms
      if (u) for (const k of Object.keys(u)) { const v = u[k]?.value; if (v?.isTexture) add(v, m.type + '.u.' + k); if (Array.isArray(v)) v.forEach((x) => x?.isTexture && add(x, m.type + '.u.' + k)) }
    }
  })
  return {
    programs: progs.length,
    calls: gl.info.render.calls,
    triangles: gl.info.render.triangles,
    textures: gl.info.memory.textures,
    geometries: gl.info.memory.geometries,
    heapMB: mem ? +(mem.usedJSHeapSize / 1e6).toFixed(0) : null,
    totalHeapMB: mem ? +(mem.totalJSHeapSize / 1e6).toFixed(0) : null,
    swatch: window.__swatchLog ?? null,
    lt: window.__lt,
    gaps: window.__gaps,
    links: window.__links,
    tex: tex.filter((t) => t.w * t.h * t.d >= 256 * 256).sort((a, b) => b.w * b.h * b.d - a.w * a.h * a.d).slice(0, 30),
  }
})
;(await import("node:fs")).writeFileSync(new URL(`./console-${mode}.txt`, import.meta.url), all.join('\n'))
console.log(`two frames after mount at t=${tFirst}`)
console.log(`mode ${mode}; domcontentloaded ${tNav} ms (node clock); scene mounted at page t=${tScene} ms`)
console.log(logs.filter((l) => /load:|park trees|interior|near:|failed|error|swatch|impostor:/i.test(l)).join('\n'))
const sum = (a) => a.reduce((s, x) => s + x, 0)
console.log(`long tasks: ${out.lt.length}, total ${sum(out.lt.map((x) => x[1]))} ms; >200 ms: ${out.lt.filter((x) => x[1] > 200).map((x) => `${x[1]}@${x[0]}`).join(', ')}`)
console.log(`frame gaps >50 ms after scene mount: ${out.gaps.filter((g) => g[0] >= tScene - 100).map((g) => `${g[1]}@${g[0]}`).join(', ')}`)
const links = out.links
console.log(`program links waited on: ${links.length}, total ${sum(links.map((x) => x[1])).toFixed(0)} ms, worst ${Math.max(0, ...links.map((x) => x[1]))} ms; >20 ms: ${links.filter((x) => x[1] > 20).map((x) => `${x[1]}@${x[0]}`).join(', ')}`)
console.log(`2d canvases: ${canv.created} created, ${canv.alive} alive after gc, ${canv.mb} MB of backing store`)
for (const l of canv.by) console.log('  ' + l)
console.log('swatch bake log', JSON.stringify(out.swatch))
console.log(`programs ${out.programs}, calls ${out.calls}, triangles ${out.triangles}, textures ${out.textures}, geometries ${out.geometries}, JS heap ${out.heapMB}/${out.totalHeapMB} MB`)
for (const t of out.tex) console.log(`  tex ${t.where.padEnd(40)} ${t.name.padEnd(18)} ${t.w}x${t.h}${t.d > 1 ? 'x' + t.d : ''} type ${t.type} fmt ${t.format} mips ${t.mips}`)
await browser.close()
