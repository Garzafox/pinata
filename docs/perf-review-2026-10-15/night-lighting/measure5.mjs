// Read-only measurement of the park's night lighting costs in headless Chrome (Metal), against the running dev server.
// Nothing in the repo is touched: every toggle is a runtime change inside this throwaway page.
import fs from 'node:fs'
import { chromium } from '/Users/gerardogalan/Code/portfolio-pinata/node_modules/playwright-core/index.mjs'

const base = 'http://localhost:3003'
const OUT = '/private/tmp/claude-501/-Users-gerardogalan-Code-portfolio-pinata/0776939c-8923-40c1-847d-430a0bd478f5/scratchpad/night-lighting'
const dsf = Number(process.env.DSF ?? 2)
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'],
})
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: dsf })
page.on('console', (m) => (m.type() === 'error' || /park night/.test(m.text())) && console.log('console:', m.text().slice(0, 200)))
const log = []
const say = (...a) => {
  const s = a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')
  console.log(s)
  log.push(s)
}

async function install() {
  await page.evaluate(() => {
    const st = window.__jardin
    const gl = st.gl
    const ctx = gl.getContext()
    const ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2')
    const M = (window.__m = { ext: !!ext, gpu: [], cpu: [], dt: [], pending: [], shadow: 0, shadowFrames: [], frameShadow: false, last: performance.now() })
    const sm = gl.shadowMap
    const srender = sm.render.bind(sm)
    sm.render = function (l, s, c) {
      if (sm.enabled && (sm.autoUpdate || sm.needsUpdate)) {
        M.shadow++
        M.frameShadow = true
      }
      return srender(l, s, c)
    }
    const orig = gl.render.bind(gl)
    gl.render = function (scene, camera) {
      if (scene !== st.scene) return orig(scene, camera)
      const now = performance.now()
      M.dt.push(now - M.last)
      M.last = now
      M.frameShadow = false
      let q = null
      if (ext) {
        q = ctx.createQuery()
        ctx.beginQuery(ext.TIME_ELAPSED_EXT, q)
      }
      const t0 = performance.now()
      orig(scene, camera)
      M.cpu.push(performance.now() - t0)
      if (q) {
        ctx.endQuery(ext.TIME_ELAPSED_EXT)
        M.pending.push({ q, shadow: M.frameShadow })
      }
      const disjoint = ext && ctx.getParameter(ext.GPU_DISJOINT_EXT)
      while (M.pending.length && ctx.getQueryParameter(M.pending[0].q, ctx.QUERY_RESULT_AVAILABLE)) {
        const p = M.pending.shift()
        const ns = ctx.getQueryParameter(p.q, ctx.QUERY_RESULT)
        ctx.deleteQuery(p.q)
        if (!disjoint) {
          M.gpu.push(ns / 1e6)
          M.shadowFrames.push(p.shadow)
        }
      }
    }
  })
}

async function sample(label, ms = 4000) {
  await page.evaluate(() => {
    const M = window.__m
    M.gpu.length = 0
    M.cpu.length = 0
    M.dt.length = 0
    M.shadow = 0
    M.shadowFrames.length = 0
  })
  await page.waitForTimeout(ms)
  const r = await page.evaluate((ms) => {
    const M = window.__m
    const gl = window.__jardin.gl
    const med = (a) => {
      if (!a.length) return null
      const s = [...a].sort((x, y) => x - y)
      return +s[Math.floor(s.length / 2)].toFixed(3)
    }
    const mean = (a) => (a.length ? +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(3) : null)
    const gpuShadow = M.gpu.filter((_, i) => M.shadowFrames[i])
    const gpuPlain = M.gpu.filter((_, i) => !M.shadowFrames[i])
    return {
      frames: M.dt.length,
      fps: +(M.dt.length / (ms / 1000)).toFixed(1),
      gpuMed: med(M.gpu),
      gpuMean: mean(M.gpu),
      gpuPlainMed: med(gpuPlain),
      gpuShadowMed: med(gpuShadow),
      shadowFrames: gpuShadow.length,
      cpuMed: med(M.cpu),
      dtMed: med(M.dt),
      shadowsPerS: +(M.shadow / (ms / 1000)).toFixed(1),
      calls: gl.info.render.calls,
      tris: gl.info.render.triangles,
      programs: gl.info.programs.length,
      dpr: gl.getPixelRatio(),
    }
  }, ms)
  say(label, r)
  return r
}

const poolVisible = (on) =>
  page.evaluate((on) => {
    let n = 0
    window.__jardin.scene.traverse((o) => {
      if (o.isPointLight) {
        o.visible = on
        n++
      }
    })
    return n
  }, on)

const nightPoints = (on) =>
  page.evaluate((on) => {
    const out = []
    window.__jardin.scene.traverse((o) => {
      if (o.isPoints && (o.userData.perf === 'night' || o.parent?.userData.perf === 'night')) {
        o.visible = on
        out.push(o.geometry.attributes.position.count)
      }
    })
    return out
  }, on)

async function inventory(label) {
  const r = await page.evaluate(() => {
    const st = window.__jardin
    const scene = st.scene
    let objects = 0
    let meshes = 0
    const mats = new Set()
    scene.traverse((o) => {
      objects++
      if (o.isMesh || o.isPoints || o.isLine) meshes++
      const m = o.material
      if (m) for (const x of Array.isArray(m) ? m : [m]) mats.add(x)
    })
    const lit = [...mats].filter((x) => x.isMeshStandardMaterial || x.isMeshLambertMaterial || x.isMeshPhongMaterial)
    // the cost of one catchAll-style walk (no patching: everything is already patched) and of one key-light lookup
    const walk = (o) => {
      const m = o.material
      if (m) for (const x of Array.isArray(m) ? m : [m]) if ((x.isMeshStandardMaterial || x.isMeshLambertMaterial || x.isMeshPhongMaterial) && !x.userData.noche) void 0
      for (const c of o.children) walk(c)
    }
    const N = 20
    let t0 = performance.now()
    for (let k = 0; k < N; k++) walk(scene)
    const walkMs = (performance.now() - t0) / N
    t0 = performance.now()
    let found = null
    for (let k = 0; k < N; k++) {
      found = null
      scene.traverse((o) => {
        if (!found && o.isDirectionalLight && o.castShadow) found = o
      })
    }
    const lookMs = (performance.now() - t0) / N
    const progs = st.gl.info.programs
    const LIT = new Set(['MeshStandardMaterial', 'MeshLambertMaterial', 'MeshPhongMaterial', 'MeshPhysicalMaterial'])
    const litProgs = progs.filter((p) => LIT.has(p.name))
    const noche = litProgs.filter((p) => p.cacheKey.includes('-noche'))
    const plain = litProgs.filter((p) => !p.cacheKey.includes('-noche'))
    return {
      objects,
      drawables: meshes,
      materials: mats.size,
      litMaterials: lit.length,
      litPatched: lit.filter((x) => x.userData.noche).length,
      litSkip: lit.filter((x) => x.userData.nocheSkip).length,
      walkMs: +walkMs.toFixed(3),
      keyLightLookupMs: +lookMs.toFixed(3),
      programs: progs.length,
      litPrograms: litProgs.length,
      litProgramsNoche: noche.length,
      litProgramsPlain: plain.length,
      plainKeys: plain.map((p) => `${p.name}#${p.usedTimes}:${p.cacheKey.slice(-40)}`).slice(0, 40),
      pointLights: (() => {
        let n = 0
        scene.traverse((o) => o.isPointLight && n++)
        return n
      })(),
    }
  })
  say(label, r)
  return r
}

async function load(q) {
  await page.goto(`${base}/prototype/parque?${q}`)
  await page.waitForFunction(() => window.__jardin && window.__park && window.__gardener && window.__cielo, null, { timeout: 240000 })
  await page.waitForTimeout(25000)
  await page.keyboard.press('p')
  await install()
  await page.waitForTimeout(1500)
}


await load('time=22')
const r = await page.evaluate(() => {
  const st = window.__jardin
  const props = st.gl.properties
  const mats = new Set()
  st.scene.traverse((o) => {
    const m = o.material
    if (m) for (const x of Array.isArray(m) ? m : [m]) mats.add(x)
  })
  let both = 0, nocheOnly = 0, plainOnly = 0, none = 0
  const keysBoth = new Set(), keysNoche = new Set()
  const tags = {}
  for (const m of mats) {
    if (!(m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial)) continue
    const p = props.get(m).programs
    if (!p) { none++; continue }
    const ks = [...p.keys()]
    const n = ks.filter((k) => k.includes('-noche'))
    const pl = ks.filter((k) => !k.includes('-noche'))
    for (const k of pl) if (n.length) keysBoth.add(k)
    for (const k of n) keysNoche.add(k)
    if (n.length && pl.length) {
      both++
      const t = m.name || m.type
      tags[t] = (tags[t] ?? 0) + 1
    } else if (n.length) nocheOnly++
    else plainOnly++
  }
  // landmark vertex counts (a perf tag walk), for the fx night vertex fetches
  let landmarkVerts = 0
  st.scene.traverse((o) => {
    if (!o.isMesh || !o.visible) return
    let p = o, fx = false
    while (p) { if (p.userData?.perf && /build|landmark|edific|hero/i.test(p.userData.perf)) { fx = true; break } p = p.parent }
    if (fx) landmarkVerts += (o.geometry.attributes.position?.count ?? 0) * (o.isInstancedMesh ? o.count : 1)
  })
  const perfTags = {}
  st.scene.traverse((o) => { if (o.userData?.perf) perfTags[o.userData.perf] = (perfTags[o.userData.perf] ?? 0) + 1 })
  return { litMaterialsWithPlainAndNoche: both, nocheOnly, plainOnly, neverCompiled: none, distinctStalePlainPrograms: keysBoth.size, distinctNochePrograms: keysNoche.size, byName: tags, landmarkVerts, perfTags, programs: st.gl.info.programs.length }
})
say('programs per material', r)

fs.writeFileSync(`${OUT}/measure5-dsf${dsf}.log`, log.join('\n') + '\n')
await browser.close()
