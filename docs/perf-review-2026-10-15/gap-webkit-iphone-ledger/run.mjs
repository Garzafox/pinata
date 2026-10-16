// usage: node run.mjs <name> [--cfg '{"syncCompile":true}'] [--latency 30] [--fauna] [--nocheck] [--route] [--desktop] [--maxwait 180] [--bodies]
import { chromium } from '/Users/gerardogalan/Code/portfolio-pinata/node_modules/playwright-core/index.mjs'
import { readFileSync, writeFileSync } from 'node:fs'

const DIR = '/private/tmp/claude-501/-Users-gerardogalan-Code-portfolio-pinata/0776939c-8923-40c1-847d-430a0bd478f5/scratchpad/gap-webkit-iphone-ledger'
const args = process.argv.slice(2)
const name = args[0]
const opt = (k, d) => {
  const i = args.indexOf(k)
  return i < 0 ? d : args[i + 1]
}
const has = (k) => args.includes(k)
const cfg = JSON.parse(opt('--cfg', '{}'))
const latency = Number(opt('--latency', '0'))
const maxwait = Number(opt('--maxwait', '180')) * 1000
const fauna = has('--fauna')
const nocheck = has('--nocheck')
const route = has('--route') || nocheck
const desktop = has('--desktop')
const bodies = has('--bodies')
const ffonly = has('--ffonly')
const BASE = 'http://localhost:3003'
const url = `${BASE}/prototype/parque${fauna ? '?fauna=1' : ''}`

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--enable-precise-memory-info', '--js-flags=--expose-gc'] })
const context = await browser.newContext(
  desktop
    ? { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 }
    : {
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
      },
)
await context.addInitScript({ content: `window.__cfg = ${JSON.stringify(cfg)};` })
await context.addInitScript({ path: `${DIR}/hook.js` })
let rewrote = 0
if (route)
  await context.route(/\/node_modules\/\.vite\/.*\.js/, async (r) => {
    const res = await r.fetch()
    let body = await res.text()
    if (nocheck && body.includes('checkShaderErrors: true')) {
      body = body.replace('checkShaderErrors: true', 'checkShaderErrors: false')
      rewrote++
    }
    await r.fulfill({ response: res, body })
  })
const page = await context.newPage()
const cdp = await context.newCDPSession(page)
await cdp.send('Network.enable', { maxTotalBufferSize: 400e6, maxResourceBufferSize: 30e6 })
await cdp.send('Performance.enable')
if (latency) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency, downloadThroughput: 12.5e6, uploadThroughput: 6e6 })
const reqs = new Map()
cdp.on('Network.requestWillBeSent', (e) => reqs.set(e.requestId, { url: e.request.url, t0: e.timestamp, type: e.type, initiator: e.initiator?.url ?? e.initiator?.stack?.callFrames?.[0]?.url ?? e.initiator?.type }))
cdp.on('Network.responseReceived', (e) => {
  const r = reqs.get(e.requestId)
  if (r) Object.assign(r, { status: e.response.status, mime: e.response.mimeType, proto: e.response.protocol, type: e.type })
})
cdp.on('Network.loadingFinished', (e) => {
  const r = reqs.get(e.requestId)
  if (r) Object.assign(r, { t1: e.timestamp, bytes: e.encodedDataLength, done: true })
})
const logs = []
page.on('console', (m) => {
  const t = m.text()
  if (t.startsWith('[landmark') || t.includes('impostor') || m.type() === 'error' || m.type() === 'warning') logs.push(`${m.type()}: ${t.slice(0, 400)}`)
})
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`))

const heapTl = []
let polling = true
;(async () => {
  while (polling) {
    try {
      const h = await cdp.send('Runtime.getHeapUsage')
      const t = await page.evaluate(() => performance.now())
      heapTl.push([Math.round(t), Math.round(h.usedSize / 2 ** 20), Math.round(h.backingStorageSize / 2 ** 20)])
    } catch {}
    await new Promise((r) => setTimeout(r, 1000))
  }
})()
const tStart = Date.now()
await page.goto(url, { waitUntil: 'commit' })
const navT = await page.evaluate(() => performance.timeOrigin)
// loading steps until the canvas
const steps = []
let last = ''
let firstFrame = null
while (Date.now() - tStart < maxwait) {
  const s = await page.evaluate(() => ({ text: (document.body?.innerText ?? '').slice(0, 90).replace(/\s+/g, ' ').replace(/ · \d+ s/, ''), ff: window.__ledger?.firstFrame ?? null, t: performance.now() })).catch(() => null)
  if (s) {
    if (s.text !== last) steps.push([Math.round(s.t), s.text])
    last = s.text
    if (s.ff !== null) {
      firstFrame = s.ff
      break
    }
  }
  await page.waitForTimeout(150)
}
// settle: GL total stable (±1 %) for 12 s, at least 35 s after the first frame
let stableSince = Date.now()
let lastTotal = 0
const t1 = Date.now()
while (Date.now() - tStart < maxwait) {
  await page.waitForTimeout(1000)
  const tot = await page.evaluate(() => {
    let t = 0
    for (const m of [window.__ledger.tex, window.__ledger.rb, window.__ledger.buf]) for (const r of m.values()) t += r.bytes
    return t
  })
  if (Math.abs(tot - lastTotal) > lastTotal * 0.01) stableSince = Date.now()
  lastTotal = tot
  if (Date.now() - t1 > 35000 && Date.now() - stableSince > 12000) break
  if (ffonly && Date.now() - t1 > Number(opt('--after', '8')) * 1000) break
}
const settledAt = Date.now() - tStart

polling = false
// heap and GC
await cdp.send('HeapProfiler.enable')
await cdp.send('HeapProfiler.collectGarbage')
await page.waitForTimeout(500)
const heap = await cdp.send('Runtime.getHeapUsage').catch((e) => ({ error: e.message }))
const perfMetrics = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]))

const summary = await page.evaluate(() => {
  const L = window.__ledger
  const MB = (b) => Math.round((b / 2 ** 20) * 10) / 10
  const st = window.__jardin
  const out = { pointerCoarse: matchMedia('(pointer: coarse)').matches, dpr: devicePixelRatio, canvas: null, rendererInfo: null }
  const texTag = new Map()
  const rbTag = new Map()
  const geo = {}
  const seen = new Set()
  if (st) {
    const gl = st.gl
    const c = gl.domElement
    out.canvas = [c.width, c.height]
    out.ctxAttrs = gl.getContextAttributes()
    out.rendererInfo = { programs: gl.info.programs?.length, geometries: gl.info.memory.geometries, textures: gl.info.memory.textures, calls: gl.info.render.calls, triangles: gl.info.render.triangles }
    const ctx = gl.getContext()
    out.caps = { maxSamples: ctx.getParameter(ctx.MAX_SAMPLES), maxTex: ctx.getParameter(ctx.MAX_TEXTURE_SIZE), max3d: ctx.getParameter(ctx.MAX_3D_TEXTURE_SIZE), exts: ctx.getSupportedExtensions() }
    const props = gl.properties
    const mark = (map, h, tag) => {
      if (!h) return
      if (!map.has(h)) map.set(h, new Set())
      map.get(h).add(tag)
    }
    const addTex = (tex, tag) => {
      if (!tex || !tex.isTexture) return
      const p = props.get(tex)
      mark(texTag, p?.__webglTexture, tag)
    }
    const addRT = (rt, tag) => {
      if (!rt) return
      const p = props.get(rt)
      for (const k of ['__webglDepthbuffer', '__webglColorRenderbuffer', '__webglDepthRenderbuffer'])
        for (const x of [].concat(p?.[k] ?? [])) if (x instanceof WebGLRenderbuffer) mark(rbTag, x, tag)
      for (const t of rt.textures ?? [rt.texture]) addTex(t, tag)
      if (rt.depthTexture) addTex(rt.depthTexture, tag)
    }
    const tagOf = (o) => {
      for (let p = o; p; p = p.parent) if (p.userData?.perf) return p.userData.perf
      // top-level child under the scene
      let p = o
      while (p.parent && p.parent !== st.scene) p = p.parent
      return 'untagged:' + (p.name || p.type)
    }
    const scanUniforms = (u, tag) => {
      if (!u) return
      for (const k in u) {
        const v = u[k]?.value
        if (!v) continue
        if (v.isTexture) addTex(v, tag)
        else if (Array.isArray(v)) v.forEach((x) => x?.isTexture && addTex(x, tag))
      }
    }
    st.scene.traverse((o) => {
      const tag = tagOf(o)
      if (o.isLight && o.shadow?.map) addRT(o.shadow.map, 'shadow maps')
      if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return
      const g = o.geometry
      const r = (geo[tag] ??= { meshes: 0, visible: 0, cpu: 0, tris: 0 })
      r.meshes++
      let vis = true
      for (let p = o; p; p = p.parent) if (!p.visible) vis = false
      if (vis) r.visible++
      if (g) {
        const arrs = []
        for (const a of Object.values(g.attributes)) arrs.push(a.isInterleavedBufferAttribute ? a.data.array : a.array)
        if (g.index) arrs.push(g.index.array)
        for (const ms of Object.values(g.morphAttributes ?? {})) for (const a of ms) arrs.push(a.array)
        if (o.isInstancedMesh) {
          arrs.push(o.instanceMatrix.array)
          if (o.instanceColor) arrs.push(o.instanceColor.array)
        }
        for (const a of arrs)
          if (a && !seen.has(a)) {
            seen.add(a)
            r.cpu += a.byteLength
          }
        if (vis) {
          const n = g.index ? g.index.count : (g.attributes.position?.count ?? 0)
          r.tris += Math.floor(Math.min(n, g.drawRange.count) / 3) * (o.isInstancedMesh ? o.count : 1)
        }
      }
      for (const m of [].concat(o.material ?? [])) {
        for (const v of Object.values(m)) if (v?.isTexture) addTex(v, tag)
        scanUniforms(m.uniforms, tag)
        scanUniforms(props.get(m)?.uniforms, tag)
      }
    })
    // landmark impostors referenced from the dev handle
    for (const [k, l] of Object.entries(window.__landmarks ?? {})) {
      const b = l.baked
      if (!b) continue
      for (const v of Object.values(b)) {
        if (v?.isWebGLRenderTarget) addRT(v, 'landmark')
        if (Array.isArray(v)) v.forEach((x) => x?.isWebGLRenderTarget && addRT(x, 'landmark'))
        if (v?.isTexture) addTex(v, 'landmark')
      }
    }
    out.landmarks = Object.fromEntries(Object.entries(window.__landmarks ?? {}).map(([k, l]) => {
      const s = l.state()
      return [k, { near: s.near, nearTris: s.nearTriangles, farTris: s.farTriangles, imp: s.impostor ? { mb: s.impostor.mb, size: s.impostor.size, ms: s.impostor.ms } : null, interior: s.interior?.built ?? null, d: s.d }]
    }))
  }
  // texture bytes by tag (first tag if shared) and unattributed by origin
  const byTag = {}
  const byOrigin = {}
  const add = (o, k, b, n = 1) => {
    o[k] ??= { mb: 0, n: 0 }
    o[k].mb += b
    o[k].n += n
  }
  const big = []
  for (const [h, r] of L.tex) {
    const tags = texTag.get(h)
    const tag = tags ? [...tags][0] : null
    if (tag) add(byTag, 'tex:' + tag, r.bytes)
    else add(byOrigin, 'tex:' + r.origin, r.bytes)
    big.push({ bytes: r.bytes, w: r.w, h: r.h, d: r.d, ifmt: '0x' + (r.ifmt || 0).toString(16), mips: r.mips, tag: tags ? [...tags].join('|') : null, origin: r.origin })
  }
  for (const [h, r] of L.rb) {
    const tags = rbTag.get(h)
    const tag = tags ? [...tags][0] : null
    if (tag) add(byTag, 'rb:' + tag, r.bytes)
    else add(byOrigin, 'rb:' + r.origin, r.bytes)
    big.push({ bytes: r.bytes, w: r.w, h: r.h, samples: r.samples, ifmt: '0x' + r.ifmt.toString(16), kind: 'rb', tag, origin: r.origin })
  }
  for (const r of L.buf.values()) add(byOrigin, 'buf:' + r.origin, r.bytes)
  big.sort((a, b) => b.bytes - a.bytes)
  const fin = (o) => Object.fromEntries(Object.entries(o).sort((a, b) => b[1].mb - a[1].mb).map(([k, v]) => [k, { mb: MB(v.mb), n: v.n }]))
  let tex = 0, rb = 0, buf = 0
  for (const r of L.tex.values()) tex += r.bytes
  for (const r of L.rb.values()) rb += r.bytes
  for (const r of L.buf.values()) buf += r.bytes
  // canvases still alive
  const canv = {}
  let canvAlive = 0, canvBytes = 0
  for (const c of L.canvases) {
    const el = c.ref.deref()
    if (!el) continue
    canvAlive++
    const b = el.width * el.height * 4
    canvBytes += b
    add(canv, c.origin, b)
  }
  let bmp = 0
  for (const b of L.bitmaps) {
    const x = b.ref.deref()
    if (x && x.width) bmp += x.width * x.height * 4
  }
  const frames = L.frames
  const tail = frames.slice(-120).map((f) => f[2]).sort((a, b) => a - b)
  const med = tail[Math.floor(tail.length / 2)] || 0
  const complete = frames.find((f) => f[2] >= med * 0.9 && f[2] > 0)
  const ff = L.firstFrame
  const lt = L.longtasks
  const win = (a, b) => lt.filter((x) => x[0] >= a && x[0] < b)
  const sum = (a) => a.reduce((s, x) => s + x[1], 0)
  const tbt = (a) => a.reduce((s, x) => s + Math.max(0, x[1] - 50), 0)
  const fps = (a, b) => {
    const fr = frames.filter((f) => f[0] >= a && f[0] < b)
    if (fr.length < 2) return null
    const dts = fr.slice(1).map((f, i) => f[0] - fr[i][0]).sort((x, y) => x - y)
    return { n: fr.length, avg: Math.round((fr.at(-1)[0] - fr[0][0]) / (fr.length - 1)), p95: dts[Math.floor(dts.length * 0.95)], worst: dts.at(-1) }
  }
  const nowT = performance.now()
  const sync = Object.fromEntries(Object.entries(L.sync).sort((a, b) => b[1].ms - a[1].ms).slice(0, 12).map(([k, v]) => [k, { n: v.n, ms: Math.round(v.ms), max: Math.round(v.max * 10) / 10 }]))
  const fcp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? null
  return {
    ...out,
    totals: { texMB: MB(tex), rbMB: MB(rb), bufMB: MB(buf), allMB: MB(tex + rb + buf), peakMB: MB(L.peak), peakAt: Math.round(L.peakAt) },
    byTag: fin(byTag),
    byOrigin: fin(byOrigin),
    geo: Object.fromEntries(Object.entries(geo).sort((a, b) => b[1].cpu - a[1].cpu).map(([k, v]) => [k, { ...v, cpuMB: MB(v.cpu) }])),
    big: big.slice(0, 45).map((b) => ({ ...b, mb: MB(b.bytes) })),
    canvases: { made: L.canvases.length, alive: canvAlive, mb: MB(canvBytes), byOrigin: fin(canv) },
    bitmapsMB: MB(bmp),
    timing: {
      fcp: fcp && Math.round(fcp),
      firstScreenDraw: L.firstScreenDraw && Math.round(L.firstScreenDraw),
      firstFrame: ff && Math.round(ff),
      complete: complete && complete[0],
      now: Math.round(nowT),
      links: L.linkCount,
      serialLinkMs: Math.round(L.links.reduce((s, x) => s + x.ms, 0)),
      serialLinkMax: Math.round(Math.max(0, ...L.links.map((x) => x.ms))),
      longBeforeFF: { n: win(0, ff ?? 1e9).length, ms: sum(win(0, ff ?? 1e9)), tbt: tbt(win(0, ff ?? 1e9)) },
      long0to30: { n: win(ff, ff + 30000).length, ms: sum(win(ff, ff + 30000)), tbt: tbt(win(ff, ff + 30000)), max: Math.max(0, ...win(ff, ff + 30000).map((x) => x[1])) },
      longAll: { n: lt.length, ms: sum(lt), tbt: tbt(lt), max: Math.max(0, ...lt.map((x) => x[1])) },
      fpsFirst10: fps(ff, ff + 10000),
      fpsLast10: fps(nowT - 10000, nowT),
      worstFrames: frames.slice(1).map((f, i) => [f[0], f[0] - frames[i][0]]).sort((a, b) => b[1] - a[1]).slice(0, 12),
    },
    sync,
    loaf: L.loaf.sort((a, b) => b.d - a.d).slice(0, 15),
    timeline: L.timeline.filter((_, i) => i % 2 === 0).map((x) => [x.t, MB(x.tex + x.rb + x.buf), MB(x.cv), MB(x.heap)]),
    canvasPeakMB: MB(L.canvasPeak || 0),
    canvasPeakAt: Math.round(L.canvasPeakAt || 0),
    canvasMadeMB: MB(L.canvasMade || 0),
  }
})

// network
const all = [...reqs.values()]
const scripts = all.filter((r) => r.type === 'Script')
const net = {
  requests: all.length,
  done: all.filter((r) => r.done).length,
  scripts: scripts.length,
  scriptMB: Math.round((scripts.reduce((s, r) => s + (r.bytes ?? 0), 0) / 2 ** 20) * 10) / 10,
  allMB: Math.round((all.reduce((s, r) => s + (r.bytes ?? 0), 0) / 2 ** 20) * 10) / 10,
  protos: [...new Set(all.map((r) => r.proto))],
  byType: Object.fromEntries(Object.entries(Object.groupBy(all, (r) => r.type ?? '?')).map(([k, v]) => [k, { n: v.length, mb: Math.round((v.reduce((s, r) => s + (r.bytes ?? 0), 0) / 2 ** 20) * 10) / 10 }])),
  lastScriptDone: Math.round((Math.max(...scripts.map((r) => r.t1 ?? 0)) - Math.min(...all.map((r) => r.t0))) * 1000),
  biggest: all.filter((r) => r.bytes).sort((a, b) => b.bytes - a.bytes).slice(0, 12).map((r) => [r.url.replace(BASE, '').slice(0, 110), Math.round(r.bytes / 1024) + ' KB']),
}
// module bodies: inline source maps, non-Latin-1, import graph
let mod = null
if (bodies) {
  let total = 0, maps = 0, wide = 0, wideBytes = 0, got = 0
  const graph = new Map()
  for (const [id, r] of reqs) {
    if (r.type !== 'Script' || !r.done) continue
    const b = await cdp.send('Network.getResponseBody', { requestId: id }).catch(() => null)
    if (!b) continue
    got++
    const text = b.base64Encoded ? Buffer.from(b.body, 'base64').toString('utf8') : b.body
    total += Buffer.byteLength(text)
    const m = text.match(/\/\/# sourceMappingURL=data:[^\n]*/)
    if (m) maps += m[0].length
    if (/[^\u0000-ÿ]/.test(text)) {
      wide++
      wideBytes += text.length * 2
    }
    const deps = []
    const re = /(?:^|[\n;])\s*(?:import|export)\s*(?:[\w*{}\s,$]*?\s*from\s*)?["']([^"']+)["']/g
    for (let x; (x = re.exec(text)); ) deps.push(['s', x[1]])
    const dre = /import\(\s*["']([^"']+)["']\s*\)/g
    for (let x; (x = dre.exec(text)); ) deps.push(['d', x[1]])
    const strip = (u) => u.replace(/[?&](v|t)=[^&]*/g, '').replace(/\?$/, '')
    graph.set(strip(r.url), deps.map(([k, d]) => [k, strip(new URL(d, r.url).href)]))
  }
  // BFS depth from the roots (scripts no other script imports)
  const imported = new Set([...graph.values()].flat().map((x) => x[1]))
  const roots = [...graph.keys()].filter((k) => !imported.has(k))
  const depthOf = (useDyn) => {
    const dist = new Map(roots.map((r) => [r, 0]))
    const q = [...roots]
    while (q.length) {
      const u = q.shift()
      for (const [k, v] of graph.get(u) ?? []) {
        if (k === 'd' && !useDyn) continue
        if (!dist.has(v) && graph.has(v)) {
          dist.set(v, dist.get(u) + 1)
          q.push(v)
        }
      }
    }
    let max = 0, far = ''
    for (const [k, d] of dist) if (d > max) (max = d), (far = k)
    return { depth: max, reached: dist.size, deepest: far.replace(BASE, '') }
  }
  mod = { modules: got, totalMB: Math.round((total / 2 ** 20) * 10) / 10, inlineMapMB: Math.round((maps / 2 ** 20) * 10) / 10, nonLatin1Modules: wide, asUtf16MB: Math.round((wideBytes / 2 ** 20) * 10) / 10, roots: roots.map((r) => r.replace(BASE, '')).slice(0, 8), staticDepth: depthOf(false), withDynamic: depthOf(true) }
}

// combined timeline: GPU + live canvases + JS heap used + ArrayBuffer backing (nearest heap sample)
const combined = summary.timeline.map(([t, gpu, cv]) => {
  const h = heapTl.reduce((best, x) => (Math.abs(x[0] - t) < Math.abs(best[0] - t) ? x : best), heapTl[0] ?? [0, 0, 0])
  return [t, gpu, cv, h[1], h[2], Math.round(gpu + cv + h[1] + h[2])]
})
const peakCombined = combined.reduce((a, b) => (b[5] > a[5] ? b : a), [0, 0, 0, 0, 0, 0])
const result = { combined, peakCombined, heapTl, name, cfg, latency, fauna, nocheck, rewrote, desktop, url, settledAt, steps, heap, perfMetrics: { JSHeapUsedSize: perfMetrics.JSHeapUsedSize, JSHeapTotalSize: perfMetrics.JSHeapTotalSize, Nodes: perfMetrics.Nodes, Documents: perfMetrics.Documents, ScriptDuration: perfMetrics.ScriptDuration, TaskDuration: perfMetrics.TaskDuration }, summary, net, mod, logs: logs.slice(0, 80) }
writeFileSync(`${DIR}/${name}.json`, JSON.stringify(result, null, 1))
console.log(JSON.stringify({ peakCombined, canvasPeakMB: summary.canvasPeakMB, canvasMadeMB: summary.canvasMadeMB, name, firstFrame: summary.timing.firstFrame, complete: summary.timing.complete, totals: summary.totals, net: { requests: net.requests, scripts: net.scripts, scriptMB: net.scriptMB }, long: summary.timing.long0to30, heap }, null, 0))
await browser.close()
