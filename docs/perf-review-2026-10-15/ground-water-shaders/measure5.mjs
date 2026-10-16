// Read-only GPU timing of the park's ground and sky against the already-running dev server (:3003). Nothing in the repo
// is touched: every variant is a monkeypatch inside the page. Run through the shoot slot:
//   node scripts/pinata/slot.mjs shoot node <this file>
import { writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const require = createRequire('/Users/gerardogalan/Code/portfolio-pinata/package.json')
const { chromium } = require('playwright-core')

const OUT = '/private/tmp/claude-501/-Users-gerardogalan-Code-portfolio-pinata/0776939c-8923-40c1-847d-430a0bd478f5/scratchpad/ground-water-shaders'
const FLAT = process.env.FLAT ?? 'B'
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const PHONE = process.env.PHONE === '1'
const page = await browser.newPage(PHONE ? { viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 })
page.on('console', (m) => m.type() === 'error' && console.log('console:', m.text().slice(0, 300)))
page.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 300)))
await page.goto(`http://localhost:3003/prototype/parque${PHONE ? '' : `?flat=${FLAT}`}`)
await page.waitForFunction(() => window.__park && window.__gardener && window.__jardin && window.__parkGround, null, { timeout: 300000 })
await page.waitForTimeout(8000)

const res = await page.evaluate(async () => {
  const st = window.__jardin
  const gl = st.gl
  const ctx = gl.getContext()
  const scene = st.scene
  const camera = st.camera
  const leaf = window.__parkGround
  const out = { log: [] }
  const ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2')
  out.timer = !!ext
  out.canvas = [ctx.drawingBufferWidth, ctx.drawingBufferHeight]
  out.attrs = ctx.getContextAttributes()
  out.renderer = ctx.getParameter(ctx.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? ctx.RENDERER)
  {
    const ts = []
    await new Promise((res) => {
      const f = (t) => (ts.push(t), ts.length < 120 ? requestAnimationFrame(f) : res())
      requestAnimationFrame(f)
    })
    const d = ts.slice(1).map((t, i) => t - ts[i]).sort((a, b) => a - b)
    out.rafMs = { p50: +d[d.length >> 1].toFixed(1), p90: +d[Math.floor(d.length * 0.9)].toFixed(1) }
  }
  st.setFrameloop('never')
  await new Promise((r) => setTimeout(r, 300))

  const tagOf = (o) => {
    for (let p = o; p; p = p.parent) if (p.userData?.perf) return p.userData.perf
    return '?'
  }
  const groundMats = new Set([leaf.ground, leaf.terrain])
  const groundMeshes = []
  scene.traverse((o) => o.isMesh && groundMats.has(o.material) && groundMeshes.push(o))
  out.groundMeshes = groundMeshes.map((m) => `${m.type}:${m.userData.perf}:${m.geometry.attributes.position.count}`)
  const dome = []
  scene.traverse((o) => o.isMesh && o.renderOrder === -1000 && dome.push(o))
  const pool = []
  scene.traverse((o) => o.isPointLight && pool.push(o))
  out.pointLights = pool.length

  const finish = () => {
    const px = new Uint8Array(4)
    ctx.readPixels(0, 0, 1, 1, ctx.RGBA, ctx.UNSIGNED_BYTE, px)
  }
  async function sample(n) {
    // n frames: wall clock (synced) and the timer queries' min
    finish()
    const qs = []
    const t0 = performance.now()
    for (let i = 0; i < n; i++) {
      let q = null
      if (ext) {
        q = ctx.createQuery()
        ctx.beginQuery(ext.TIME_ELAPSED_EXT, q)
      }
      gl.render(scene, camera)
      if (ext) {
        ctx.endQuery(ext.TIME_ELAPSED_EXT)
        qs.push(q)
      }
    }
    finish()
    const wall = (performance.now() - t0) / n
    const ms = []
    for (const q of qs) {
      for (let k = 0; k < 200 && !ctx.getQueryParameter(q, ctx.QUERY_RESULT_AVAILABLE); k++) await new Promise((r) => setTimeout(r, 2))
      if (!ctx.getParameter(ext.GPU_DISJOINT_EXT)) ms.push(ctx.getQueryParameter(q, ctx.QUERY_RESULT) / 1e6)
      ctx.deleteQuery(q)
    }
    ms.sort((a, b) => a - b)
    return { wall, gpu: ms.length ? ms[Math.floor(ms.length * 0.25)] : NaN }
  }
  async function time() {
    for (let i = 0; i < 6; i++) gl.render(scene, camera)
    finish()
    let wall = Infinity
    let gpu = Infinity
    for (let r = 0; r < 3; r++) {
      const s = await sample(8)
      wall = Math.min(wall, s.wall)
      gpu = Math.min(gpu, s.gpu)
      await new Promise((res) => setTimeout(res, 20))
    }
    return [+wall.toFixed(2), +gpu.toFixed(2)]
  }
  const recompile = (m, tag, edit) => {
    const ob = m.onBeforeCompile
    const ok = m.customProgramCacheKey
    m.onBeforeCompile = (s, r) => {
      ob.call(m, s, r)
      s.fragmentShader = edit(s.fragmentShader)
    }
    const k = ok.call(m)
    m.customProgramCacheKey = () => `${k}|${tag}`
    m.needsUpdate = true
    return () => {
      m.onBeforeCompile = ob
      m.customProgramCacheKey = ok
      m.needsUpdate = true
    }
  }

  // the render list's order: where the ground falls among the opaque items
  gl.render(scene, camera)
  const list = gl.renderLists.get(scene, 0)
  const order = list.opaque.map((it) => ({ tag: tagOf(it.object), ground: groundMats.has(it.material), ro: it.renderOrder, mid: it.material.id }))
  const gi = order.findIndex((o) => o.ground)
  out.opaqueCount = order.length
  out.groundFirstIndex = gi
  out.beforeGround = {}
  for (const o of order.slice(0, gi)) out.beforeGround[o.tag] = (out.beforeGround[o.tag] ?? 0) + 1
  out.afterGround = {}
  for (const o of order.slice(gi)) if (!o.ground) out.afterGround[o.tag] = (out.afterGround[o.tag] ?? 0) + 1
  out.transparentCount = list.transparent.length

  // the ground's fragment shader as compiled
  const progs = gl.info.programs
  out.programs = progs.length
  const terr = progs.find((p) => p.cacheKey.includes('parque-ground-terrain'))
  if (terr) {
    const sh = ctx.getAttachedShaders(terr.program)
    for (const s of sh) if (ctx.getShaderParameter(s, ctx.SHADER_TYPE) === ctx.FRAGMENT_SHADER) out.groundFrag = ctx.getShaderSource(s)
  }
  out.programKeys = progs.map((p) => p.cacheKey.replace(/\n/g, ' ').slice(0, 400) + ' ||| ' + p.cacheKey.slice(-90).replace(/\n/g, ' '))

  // views: A the walk camera as the page left it; B 150 m over Lago Aceración looking straight down; C 40 m up looking
  // ahead 15° down
  const g = window.__gardener
  const save = { p: camera.position.clone(), q: camera.quaternion.clone() }
  const lake = window.__park.water.filter((w) => w.name === 'Lago Aceración').sort((a, b) => b.ring.length - a.ring.length)[0].ring
  const [lx, lz] = lake.reduce((s, q) => [s[0] + q[0] / lake.length, s[1] + q[1] / lake.length], [0, 0])
  const views = {
    walk: () => {
      camera.position.copy(save.p)
      camera.quaternion.copy(save.q)
    },
    fly: () => {
      camera.position.set(lx, 150, lz)
      camera.lookAt(lx, 0, lz - 0.01)
    },
    mid: () => {
      camera.position.set(g.pos.x, 40, g.pos.z)
      camera.lookAt(g.pos.x + 100 * Math.cos(g.yaw), 40 - 100 * Math.tan((15 * Math.PI) / 180), g.pos.z - 100 * Math.sin(g.yaw))
    },
  }
  out.walkCam = { p: save.p.toArray().map((v) => +v.toFixed(1)), g: g.pos.toArray().map((v) => +v.toFixed(1)) }
  const set = (v) => {
    views[v]()
    camera.updateMatrixWorld()
  }
  const T = {}
  const run = async (name, fn, undo, vs = Object.keys(views)) => {
    for (const v of (window.__onlyViews?.[name] ?? vs)) {
      set(v)
      const d = []
      const bs = []
      fn?.()
      await time()
      undo?.()
      for (let r = 0; r < 8; r++) {
        const x0 = await time()
        fn?.()
        const x1 = await time()
        undo?.()
        d.push(x1[0] - x0[0])
        bs.push(x0[0])
      }
      d.sort((p, q) => p - q)
      bs.sort((p, q) => p - q)
      T[`${v}:${name}`] = { base: bs[4], dMed: +d[4].toFixed(2), dIQR: [+d[2].toFixed(2), +d[6].toFixed(2)] }
    }
  }


  const ground2 = [leaf.ground, leaf.terrain]
  const patchVar = (tag, edit) => {
    let undo = []
    return [() => (undo = ground2.map((m) => recompile(m, tag, edit))), () => undo.forEach((f) => f())]
  }
  const need = (f, a) => {
    if (!f.includes(a)) throw new Error('anchor ' + a)
    return f
  }
  const fadeSkip = (f) => need(f, 'Tile T = patternFlat(P);').replace('Tile T = patternFlat(P);', 'Tile T = noTile(); if (fade < 1.0) T = patternFlat(P);')
  const fadeSkip2 = (f) => {
    f = fadeSkip(f)
    for (const [a, b] of [
      ['leafCol = mix(leafCol, parkShaded(leafCol, P), shadeK);', 'if (fade < 1.0) leafCol = mix(leafCol, parkShaded(leafCol, P), shadeK);'],
      ['if (pave > 0.0) {', 'if (pave > 0.0 && fade < 1.0) {'],
      ['if (road > 0.0) {', 'if (road > 0.0 && fade < 1.0) {'],
    ])
      f = need(f, a).replace(a, b)
    return f
  }
  const anchor = 'vec2 centre = (floor(id) + vec2(h, h2)) * cs;'
  const reorder = (f) => need(f, anchor).replace(anchor, `${anchor}\n if (h <= best || length(P - centre) >= cs * (0.7 + h2 * 0.3) + cs * 0.17 * (0.8 + h * 0.4)) continue;`)
  const noDiscard = (f) => need(f, 'parkHoleIn(3, uHole3)) discard;').replace('parkHoleIn(3, uHole3)) discard;', 'parkHoleIn(3, uHole3)) {}')
  const u = leaf.uniforms
  const paint = u.uPaint.value
  const edge = u.uEdgeSun.value
  out.uniformsNow = { paint, edge, swatchOn: u.uSwatchOn.value, night: u.uNight.value }
  const parents = pool.map((l) => l.parent)
  const flat = out.groundFrag.includes('float best = -1.0;') ? 'B' : 'C'
  const noPattern = (f) => need(f, 'Tile T = patternFlat(P);').replace('Tile T = patternFlat(P);', 'Tile T = noTile();')
  const noNoche = (f) => need(f, 'reflectedLight.directDiffuse = max(reflectedLight.directDiffuse + diffuseColor.rgb * nocheLight(nocheW, nocheN), vec3(0.0));').replace('reflectedLight.directDiffuse = max(reflectedLight.directDiffuse + diffuseColor.rgb * nocheLight(nocheW, nocheN), vec3(0.0));', '').replace('reflectedLight.directDiffuse += mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114))), 0.45) * nocheString(nocheW);', '')
  const flowA = 'vec2 c0 = floor(P / cs);'
  const flowB = 'float a = lnoise(centre * 0.12) * 6.2832 + (h - 0.5) * 0.8;'
  const flowCache = (f) => {
    f = need(need(f, flowA), flowB)
    f = f.replace(flowA, `${flowA}\n vec2 flI = floor(P * 0.12); float fl00 = lh(flI); float fl10 = lh(flI + vec2(1, 0)); float fl01 = lh(flI + vec2(0, 1)); float fl11 = lh(flI + vec2(1, 1));`)
    return f.replace(flowB, `vec2 flQ = centre * 0.12; vec2 flJ = floor(flQ); float flN;
      if (flJ == flI) { vec2 flF = flQ - flJ; vec2 flU = flF * flF * (3.0 - 2.0 * flF); flN = mix(mix(fl00, fl10, flU.x), mix(fl01, fl11, flU.x), flU.y); } else flN = lnoise(flQ);
      float a = flN * 6.2832 + (h - 0.5) * 0.8;`)
  }
  const bestFirst = (f) => need(f, anchor).replace(anchor, `${anchor}\n if (h <= best) continue;`)
  const poolGate = (f) => {
    const i = f.indexOf('getPointLightInfo( pointLight, geometryPosition, directLight );')
    if (i < 0) throw new Error('anchor pool')
    const j = f.indexOf('RE_Direct(', i)
    return f.slice(0, j) + 'if ( directLight.visible ) ' + f.slice(j)
  }
  const V = flat === 'B' ? [
    ['flowCache', ...patchVar('flowCache', flowCache)],
    ['flow+best', ...patchVar('flow+best', (f) => bestFirst(flowCache(f)))],
    ['flow+reorder', ...patchVar('flow+reorder', (f) => reorder(flowCache(f)))],
    ['poolGate', ...patchVar('poolGate', poolGate)],
    ['noPool', () => pool.forEach((l) => l.parent?.remove(l)), () => pool.forEach((l, i) => parents[i].add(l))],
  ] : [
    ['noGround', () => groundMeshes.forEach((m) => (m.visible = false)), () => groundMeshes.forEach((m) => (m.visible = true))],
    ['noPattern', ...patchVar('noPattern', noPattern)],
    ['fadeSkip2', ...patchVar('fadeSkip2', fadeSkip2)],
    ['groundLast', () => groundMeshes.forEach((m) => (m.renderOrder = 10)), () => groundMeshes.forEach((m) => (m.renderOrder = 0))],
    ['noDiscard', ...patchVar('noDiscard', noDiscard)],
    ['noPaint', () => (u.uPaint.value = 0), () => (u.uPaint.value = paint)],
  ]
  for (const [name, fn, undo] of V) await run(name, fn, undo)
  out.T = T
  out.programsAfter = gl.info.programs.length
  views.walk()
  camera.updateMatrixWorld()
  st.setFrameloop('always')
  return out
})

for (const v of ['walk', 'fly', 'mid']) {
  await page.evaluate((v) => {
    const st = window.__jardin
    st.setFrameloop('never')
    const camera = st.camera
    const g = window.__gardener
    window.__save ??= { p: camera.position.clone(), q: camera.quaternion.clone() }
    const lake = window.__park.water.filter((w) => w.name === 'Lago Aceración').sort((a, b) => b.ring.length - a.ring.length)[0].ring
    const [lx, lz] = lake.reduce((s, q) => [s[0] + q[0] / lake.length, s[1] + q[1] / lake.length], [0, 0])
    if (v === 'walk') {
      camera.position.copy(window.__save.p)
      camera.quaternion.copy(window.__save.q)
    } else if (v === 'fly') {
      camera.position.set(lx, 150, lz)
      camera.lookAt(lx, 0, lz - 0.01)
    } else {
      camera.position.set(g.pos.x, 40, g.pos.z)
      camera.lookAt(g.pos.x + 100 * Math.cos(g.yaw), 40 - 100 * Math.tan((15 * Math.PI) / 180), g.pos.z - 100 * Math.sin(g.yaw))
    }
    camera.updateMatrixWorld()
    st.gl.render(st.scene, camera)
  }, v)
  await page.screenshot({ path: `${OUT}/view-${PHONE ? 'phone' : FLAT}-${v}.png` })
}
writeFileSync(`${OUT}/ground-frag-${FLAT}.glsl`, res.groundFrag ?? '')
delete res.groundFrag
const keys = res.programKeys
delete res.programKeys
writeFileSync(`${OUT}/programs-full-${PHONE ? 'phone' : FLAT}.txt`, keys.join('\n'))
writeFileSync(`${OUT}/result-${PHONE ? 'phone' : FLAT}-${Date.now()}.json`, JSON.stringify(res, null, 1))
const w = (k) => `${k.padEnd(18)} base ${res.T[k].base.toFixed(2)}  dMed ${res.T[k].dMed}  IQR ${res.T[k].dIQR.join('..')}`
console.log(JSON.stringify({ ...res, T: undefined }, null, 0))
for (const k of Object.keys(res.T)) console.log(w(k))
await browser.close()
