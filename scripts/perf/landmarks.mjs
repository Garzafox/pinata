// PROTOTYPE tooling — the layer-1 landmark gate (docs/perf-review-2026-10-15.md, "Perf budget gate"): every landmark's
// near version, far version and interior, built in Node, with their triangles and meshes held against the budgets and
// the recorded baseline in scripts/perf/baseline.json, plus a model of the worst spot in the park. No browser, no
// server: it bundles the real builders with esbuild (as edificios/walk.mjs does) and a canvas shim, in about 2 s.
//
//   node scripts/pinata/slot.mjs node node scripts/perf/landmarks.mjs [--json] [--update] [--root <checkout>] [--baseline <file>]
//
//   --json      only the deterministic numbers, on stdout (md5-identical from run to run); the table and the timings
//               go to stderr either way
//   --update    records what it measured as baseline.json's `landmarks` section and `provenance.landmarks` (the
//               commit, how many other files were dirty, the date, node and esbuild); everything else is kept. Run it
//               after a change the user accepted, and commit the file with the change
//   --root      reads src from another checkout, e.g. `git archive <sha> src | tar -x -C <dir>` (replaying a commit);
//               three comes from this repo through NODE_PATH, so there is one copy of it
//   --baseline  reads the budgets and the baseline from another file (tests, replays)
//   --unplaced  a landmark with neither an `at` nor a hero in park.json stays out of the worst spot instead of stopping
//               the run (replaying a tree that registers landmarks it doesn't place yet)
//
// FAIL (exit 1): a near version over 40k triangles (tier L) or 15k (tier N); a far version over 6k; an interior over
// 80k; a landmark with no tier in baseline.json; a count that differs from the recorded baseline (tolerances.landmarks:
// the builds are deterministic); more draws at the worst spot than the baseline's plus 2, on desktop or on a phone.
// WARN: an interior over 60k (unless baseline.json `accepted` covers it: Cintermex's real-scale stretch) or over 30
// meshes; anything the baseline doesn't have yet (--update records it).
//
// The worst spot is a model of Landmark.tsx's LOD, not a render: over the park's map on a 10 m grid, the landmark draws
// at a spot are, per landmark, its near meshes if it stands whole (desktop) or its nearest LOD point is within
// LOD.NEAR + LOD.HYST (its own `near` if the def has one), else the one far mesh (or impostor box), plus an interior's meshes
// within DOOR_NEAR of a door. A landmark spread over sites does it per site (Landmark.tsx, ./sites.ts): each near mesh
// is laid out by site, and draws one group for each stretch of neighbouring sites that are near, with the far mesh
// besides while any site is not.
// It is a regression detector against its own baseline, not an absolute draw count. Not counted: the fx lamps and
// gears, the paper map, the sun-shade passes, trees and ground; the bench stays the only source of frame times.
//
// No pre-commit hook: the shared checkout holds other sessions' half-written files, which a hook would measure. Run
// it before committing a change to a landmark, an interior or the kit. It takes no slot of its own (a nested slot under
// `slot.mjs node` could deadlock the pool), so run it as above.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const ESBUILD = '0.27.0'
const argv = process.argv.slice(2)
const flag = (name) => argv.includes(name)
const option = (name) => {
  const i = argv.indexOf(name)
  return i < 0 ? null : argv[i + 1]
}
const json = flag('--json')
const update = flag('--update')
const repo = resolve(import.meta.dirname, '../..')
const root = resolve(option('--root') ?? repo)
const baselinePath = resolve(option('--baseline') ?? join(repo, 'scripts/perf/baseline.json'))
const E = join(root, 'src/pinata/prototype/edificios')
const P = join(root, 'src/pinata/prototype/parque')
const out = (...a) => console.error(...a)

/** the spots measured besides the worst one: where the review saw the landmarks pile up (park x, z) */
const SPOTS = { cluster: [10, 510], horno3: [150, 470] }
/** Landmark.tsx DOOR_NEAR: an interior is drawn within this of one of its doors (m) */
const DOOR_NEAR = 40
/** the worst-spot search's grid over the park's map (m) */
const GRID = 10
/** parque/load.ts LOD_STEP: a footprint zone's LOD points are this far apart (m) */
const LOD_STEP = 40

// A canvas that draws nothing: the prints and signs the builders paint (kit/sign.ts, the paper maps) want a 2D context,
// and a plain stand-in keeps the build deterministic. Text measures 10 px a character.
const SHIM = /* ts */ `
const noop = () => {}
const state: Record<string, unknown> = {}
const gradient = () => ({ addColorStop: noop })
const ctx: any = new Proxy(state, {
  get(t, k) {
    if (k in t) return t[k as string]
    if (k === 'canvas') return canvas
    if (k === 'measureText') return (text: string) => ({ width: String(text).length * 10, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 })
    if (k === 'getImageData' || k === 'createImageData')
      return (a: any, b: any, w?: number, h?: number) => {
        const [iw, ih] = k === 'getImageData' ? [w!, h!] : typeof a === 'object' ? [a.width, a.height] : [a, b]
        return { width: iw, height: ih, data: new Uint8ClampedArray(iw * ih * 4) }
      }
    if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createConicGradient' || k === 'createPattern') return gradient
    return noop
  },
  set(t, k, v) {
    t[k as string] = v
    return true
  },
})
const canvas: any = { width: 300, height: 150, style: {}, getContext: () => ctx, toDataURL: () => '', addEventListener: noop }
;(globalThis as any).document = { createElement: () => canvas }
`

/** the interiors on disk, as blueprints.test.ts finds them (a template-literal import isn't bundled) */
const interiorKeys = existsSync(E)
  ? readdirSync(E, { withFileTypes: true })
      .filter((d) => d.isDirectory() && existsSync(join(E, d.name, 'interior/index.ts')))
      .map((d) => d.name)
      .sort()
  : []

const entry = /* ts */ `
import './shim'
import * as K from '${E}/kit/check'
import { buildFar } from '${E}/far'
import { LANDMARKS, LOD, footprintOf, lodRanges } from '${E}/landmarks'
import { layOutBySite, siteOfParts } from '${E}/sites'
import { centroid } from '${P}/geo'
${interiorKeys.map((k, i) => `import I${i} from '${E}/${k}/interior/index'`).join('\n')}

export { LOD, centroid }
const INTERIORS: Record<string, any> = { ${interiorKeys.map((k, i) => `${k}: I${i}`).join(', ')} }
// (the oldest trees have no withoutChecks: the check just runs)
const quiet: <T>(f: () => T) => T = (K as any).withoutChecks ?? ((f: () => any) => f())

export async function measure() {
  const buildings: Record<string, any> = {}
  const interiors: Record<string, any> = {}
  const timing: Record<string, number> = {}
  for (const [key, def] of Object.entries(LANDMARKS) as [string, any][]) {
    const t0 = performance.now()
    const [variant, parts, roles, color] = await Promise.all([def.variant(), def.parts(), def.roles(), def.farColor()])
    const near = quiet(() => variant.build())
    const far = buildFar(parts, { roles, color })
    timing[key] = Math.round(performance.now() - t0)
    // (its LOD points, as parque/load.ts lays them: each site's footprint-box middle; a footprint zone's centre and
    // cells every ${LOD_STEP} m over its footprint; else the centre)
    const points: [number, number][] = []
    if (def.sites) {
      for (const groups of def.sites) {
        const f = footprintOf(parts.filter((p: any) => groups.includes(p.group)), 0.5)
        points.push([(f.x0 + f.x1) / 2, (f.z0 + f.z1) / 2])
      }
    } else if (def.zone === 'footprint') {
      const f = footprintOf(parts, 0.5)
      points.push([0, 0])
      for (let x = Math.ceil(f.x0 / ${LOD_STEP}) * ${LOD_STEP}; x < f.x1; x += ${LOD_STEP})
        for (let z = Math.ceil(f.z0 / ${LOD_STEP}) * ${LOD_STEP}; z < f.z1; z += ${LOD_STEP}) if (f.covers(x, z)) points.push([x, z])
    } else points.push([0, 0])
    // (a landmark spread over sites: the triangles each near mesh has per site, in the order the real layout puts them)
    const siteTris = def.sites ? near.meshes.map((m: any) => layOutBySite(m.geometry, siteOfParts(parts, def.sites), def.sites.length).map((r: any) => (r ? r.count / 3 : 0))) : null
    buildings[key] = {
      near: { triangles: Math.round(near.triangles), meshes: near.meshes.length },
      range: lodRanges(def).near,
      siteTris,
      far: Math.round(far.triangles),
      at: def.at ?? null,
      whole: def.whole === true,
      impostor: def.impostor !== false,
      points,
    }
    for (const m of near.meshes) {
      m.geometry.dispose()
      m.material.dispose()
    }
    far.geometry.dispose()
  }
  for (const key of ${JSON.stringify(interiorKeys)}) {
    const t0 = performance.now()
    const it = INTERIORS[key]
    const built = quiet(() => it.build())
    timing[key + ' interior'] = Math.round(performance.now() - t0)
    interiors[key] = { triangles: Math.round(built.triangles), meshes: built.meshes.length, doors: (it.doors ?? []).map((d: any) => [d.at[0], d.at[2]]) }
    for (const m of built.meshes) {
      m.geometry.dispose()
      m.material.dispose()
    }
  }
  return { buildings, interiors, timing }
}
`

/** esbuild's bundle of the real builders, imported and run; its temp dir is gone on the way out */
async function measureBuilds() {
  const dir = mkdtempSync(join(tmpdir(), 'landmarks-gate-'))
  try {
    writeFileSync(join(dir, 'shim.ts'), SHIM)
    writeFileSync(join(dir, 'entry.ts'), entry)
    const t0 = performance.now()
    // (NODE_PATH, not an alias: three and its subpaths (BufferGeometryUtils) resolve from this repo's node_modules, one
    // copy of it, for the temp entry and for a --root tree that has no node_modules of its own)
    const nodePath = [join(repo, 'node_modules'), process.env.NODE_PATH].filter(Boolean).join(':')
    execFileSync('npx', ['--yes', `esbuild@${ESBUILD}`, join(dir, 'entry.ts'), '--bundle', '--platform=node', '--format=esm', `--outfile=${join(dir, 'bundle.mjs')}`, '--log-level=error', '--define:import.meta.env.DEV=false'], {
      stdio: ['ignore', 'inherit', 'inherit'],
      env: { ...process.env, NODE_PATH: nodePath },
    })
    const bundled = Math.round(performance.now() - t0)
    const mod = await import(pathToFileURL(join(dir, 'bundle.mjs')).href)
    const t1 = performance.now()
    const built = await mod.measure()
    return { mod, built, bundled, measured: Math.round(performance.now() - t1) }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })

async function main() {
  const { mod, built, bundled, measured } = await measureBuilds()
  const { LOD, centroid } = mod
  const park = JSON.parse(readFileSync(join(P, 'data/park.json'), 'utf8'))
  const baseline = JSON.parse(readFileSync(baselinePath, 'utf8'))
  const B = baseline.landmarks ?? {}

  // ── where each landmark stands: its hero's footprint centroid in the park, or its `at` (parque/load.ts PLACED) ─────
  const lands = []
  for (const [key, b] of Object.entries(built.buildings)) {
    let at = b.at
    if (!at) {
      const hero = park.buildings.find((x) => x.hero === key)
      if (!hero) {
        if (flag('--unplaced')) continue
        out(`landmarks: no building in park.json has hero "${key}", and its landmark has no \`at\`: parque/load.ts PLACED places the heroes; teach scripts/perf/landmarks.mjs where "${key}" stands`)
        process.exit(2)
      }
      at = centroid(hero.ring)
    }
    lands.push({ key, ...b, at, points: b.points.map(([x, z]) => [at[0] + x, at[1] + z]) })
  }
  const interiors = Object.entries(built.interiors).map(([key, i]) => {
    const l = lands.find((o) => o.key === key)
    return { key, meshes: i.meshes, doors: l ? i.doors.map(([x, z]) => [l.at[0] + x, l.at[1] + z]) : [] }
  })

  const k = (n) => n.toLocaleString('en-US')

  // ── the draws at a spot ──────────────────────────────────────────────────────────────────────────────────────────
  const drawsAt = (x, z, phone) => {
    const parts = []
    let total = 0
    for (const l of lands) {
      // (a phone bakes the impostor, so its near range is the impostor's; desktop never does)
      const range = (phone && l.impostor ? LOD.NEAR_IMPOSTOR : l.range) + LOD.HYST
      if (l.siteTris) {
        // (per site: the groups of each near mesh, one for every stretch of neighbouring near sites, and the far mesh while
        // a site is far; the last slot is for parts of no site, which are always drawn)
        const on = l.points.map(([px, pz]) => (px - x) ** 2 + (pz - z) ** 2 < range * range)
        const far = on.includes(false)
        let draws = far ? 1 : 0
        let triangles = far ? l.far : 0
        for (const tris of l.siteTris) {
          let open = false
          tris.forEach((t, k) => {
            if (!t) return
            const drawn = k >= on.length || on[k]
            if (drawn && !open) draws++
            if (drawn) triangles += t
            open = drawn
          })
        }
        total += draws
        parts.push({ key: l.key, draws, near: on.includes(true), sites: on.filter(Boolean).length, of: on.length, triangles })
        continue
      }
      let near = !phone && l.whole
      for (let i = 0; !near && i < l.points.length; i++) near = (l.points[i][0] - x) ** 2 + (l.points[i][1] - z) ** 2 < range * range
      const n = near ? l.near.meshes : 1
      total += n
      parts.push({ key: l.key, draws: n, near })
    }
    for (const d of interiors)
      if (d.doors.some(([dx, dz]) => Math.hypot(dx - x, dz - z) < DOOR_NEAR)) {
        total += d.meshes
        parts.push({ key: d.key + ' interior', draws: d.meshes, near: true })
      }
    return { draws: total, parts }
  }
  const describe = (r) =>
    [...r.parts.filter((p) => p.near).map((p) => (p.of ? `${p.key} ${p.draws} (${p.sites}/${p.of} sites near, ${k(Math.round(p.triangles))} triangles)` : `${p.key} ${p.draws}`)), `${r.parts.filter((p) => !p.near).length} far`].join(', ')
  const worst = {}
  const map = park.map
  for (const profile of ['desktop', 'phone']) {
    let best = null
    for (let x = map.x0; x <= map.x1; x += GRID)
      for (let z = map.z0; z <= map.z1; z += GRID) {
        const r = drawsAt(x, z, profile === 'phone')
        if (!best || r.draws > best.draws) best = { at: [x, z], draws: r.draws, parts: r.parts }
      }
    worst[profile] = { at: best.at, draws: best.draws, contributors: describe(best) }
  }
  const spots = {}
  for (const [name, at] of Object.entries(SPOTS)) {
    const d = drawsAt(at[0], at[1], false)
    const p = drawsAt(at[0], at[1], true)
    spots[name] = { at, desktop: d.draws, phone: p.draws, contributors: { desktop: describe(d), phone: describe(p) } }
  }

  const measures = {
    buildings: Object.fromEntries(lands.map((l) => [l.key, { near: l.near, far: l.far }])),
    interiors: Object.fromEntries(Object.entries(built.interiors).map(([key, i]) => [key, { triangles: i.triangles, meshes: i.meshes, doors: i.doors.length }])),
    worst,
    spots,
  }

  // ── the table ────────────────────────────────────────────────────────────────────────────────────────────────────
  for (const l of lands) {
    const i = measures.interiors[l.key]
    out(`  ${l.key.padEnd(10)} ${baseline.tiers?.[l.key] ?? '?'}  near ${k(l.near.triangles).padStart(7)} / ${String(l.near.meshes).padStart(2)} meshes   far ${k(l.far).padStart(6)}   ${i ? `interior ${k(i.triangles).padStart(7)} / ${String(i.meshes).padStart(2)} meshes, ${i.doors} doors` : ''}`)
  }
  for (const profile of ['desktop', 'phone']) out(`  worst spot, ${profile}: ${worst[profile].draws} draws at (${worst[profile].at.join(', ')}): ${worst[profile].contributors}`)
  for (const [name, s] of Object.entries(spots)) {
    const same = s.contributors.desktop === s.contributors.phone
    out(`  ${name} spot (${s.at.join(', ')}): desktop ${s.desktop} draws, phone ${s.phone}: ${s.contributors.desktop}${same ? '' : `; phone: ${s.contributors.phone}`}`)
  }
  const slow = Object.entries(built.timing).filter(([, ms]) => ms >= 250)
  out(`  bundle ${bundled} ms, builds ${measured} ms${slow.length ? ` (${slow.map(([key, ms]) => `${key} ${ms}`).join(', ')})` : ''}`)

  // ── the gate ─────────────────────────────────────────────────────────────────────────────────────────────────────
  const bud = baseline.budgets?.landmark ?? {}
  const tol = baseline.tolerances?.landmarks ?? { triangles: 0, meshes: 0 }
  const fails = []
  const warns = []
  const missing = []
  const differs = (what, now, was, allow) => {
    if (Math.abs(now - was) > allow) fails.push(`${what}: ${k(now)}, the baseline has ${k(was)} (tolerance ${allow}); re-record with --update if the change is accepted`)
  }
  for (const l of lands) {
    const tier = baseline.tiers?.[l.key]
    if (!tier) fails.push(`${l.key}: no tier in baseline.json (tiers): add L or N`)
    else if (bud.near?.[tier] && l.near.triangles > bud.near[tier]) fails.push(`${l.key}: near ${k(l.near.triangles)} triangles is over the tier ${tier} cap of ${k(bud.near[tier])}`)
    if (bud.far && l.far > bud.far) fails.push(`${l.key}: far ${k(l.far)} triangles is over the cap of ${k(bud.far)}`)
    const was = B.buildings?.[l.key]
    if (!was) missing.push(l.key)
    else {
      differs(`${l.key}: near triangles`, l.near.triangles, was.near.triangles, tol.triangles)
      differs(`${l.key}: near meshes`, l.near.meshes, was.near.meshes, tol.meshes)
      differs(`${l.key}: far triangles`, l.far, was.far, tol.triangles)
    }
  }
  for (const key of Object.keys(B.buildings ?? {})) if (!measures.buildings[key]) warns.push(`${key}: in the baseline but no longer a landmark; --update drops it`)
  for (const [key, i] of Object.entries(measures.interiors)) {
    if (bud.interior?.fail && i.triangles > bud.interior.fail) fails.push(`${key} interior: ${k(i.triangles)} triangles is over the cap of ${k(bud.interior.fail)}`)
    else if (bud.interior?.warn && i.triangles > bud.interior.warn) {
      // (an accepted entry waives the warning only: the cap and the baseline's regression rule stay)
      const ok = (baseline.accepted ?? []).find((a) => a.gate === 'landmarks' && a.key === key && a.metric === 'interior')
      if (ok) out(`  accepted: ${key} interior ${k(i.triangles)} triangles is over ${k(bud.interior.warn)}: ${ok.why}`)
      else warns.push(`${key} interior: ${k(i.triangles)} triangles is over the ${k(bud.interior.warn)} warning`)
    }
    if (bud.interiorMeshesWarn && i.meshes > bud.interiorMeshesWarn) warns.push(`${key} interior: ${i.meshes} meshes is over ${bud.interiorMeshesWarn} (docs/pinata-buildings.md §3.9)`)
    const was = B.interiors?.[key]
    if (!was) missing.push(`${key} interior`)
    else {
      differs(`${key} interior: triangles`, i.triangles, was.triangles, tol.triangles)
      differs(`${key} interior: meshes`, i.meshes, was.meshes, tol.meshes)
      differs(`${key} interior: doors`, i.doors, was.doors, 0)
    }
  }
  for (const key of Object.keys(B.interiors ?? {})) if (!measures.interiors[key]) warns.push(`${key} interior: in the baseline but gone; --update drops it`)
  const slack = bud.worstSpotDraws ?? 2
  const spotCheck = (what, now, was) => {
    if (was === undefined) missing.push(what)
    else if (now > was + slack) fails.push(`${what}: ${now} draws, over the baseline's ${was} + ${slack}`)
  }
  for (const profile of ['desktop', 'phone']) spotCheck(`worst spot, ${profile}`, worst[profile].draws, B.worst?.[profile]?.draws)
  for (const [name, s] of Object.entries(spots)) for (const profile of ['desktop', 'phone']) spotCheck(`${name} spot, ${profile}`, s[profile], B.spots?.[name]?.[profile])
  if (missing.length) warns.push(`${missing.length} not in the baseline yet (${missing.slice(0, 4).join(', ')}${missing.length > 4 ? ', …' : ''}): run with --update to record them`)
  for (const w of warns) out(`WARN ${w}`)
  for (const f of fails) out(`FAIL ${f}`)
  out(fails.length ? `${fails.length} FAIL, ${warns.length} WARN` : warns.length ? `ok, ${warns.length} WARN` : 'ok')

  if (json) console.log(JSON.stringify(measures, null, 2))
  if (update) record(baseline, measures)
  process.exitCode = fails.length ? 1 : 0
}

/** writes the measures as baseline.json's `landmarks` and `provenance.landmarks`; the rest of the file is kept */
function record(baseline, measures) {
  let commit = null
  let dirty = null
  try {
    commit = git('rev-parse', 'HEAD').trim()
    // (the baseline being written doesn't make the tree dirty)
    const self = relative(root, baselinePath)
    dirty = git('status', '--porcelain').split('\n').filter((l) => l && !l.endsWith(self)).length
  } catch {
    // (a git archive copy: no commit to name)
  }
  baseline.landmarks = {
    buildings: measures.buildings,
    interiors: measures.interiors,
    worst: Object.fromEntries(Object.entries(measures.worst).map(([profile, w]) => [profile, { at: w.at, draws: w.draws }])),
    spots: Object.fromEntries(Object.entries(measures.spots).map(([name, s]) => [name, { at: s.at, desktop: s.desktop, phone: s.phone }])),
  }
  baseline.provenance = { ...baseline.provenance, landmarks: { commit, dirty, date: new Date().toISOString().slice(0, 10), node: process.version, esbuild: ESBUILD } }
  writeFileSync(baselinePath, JSON.stringify(baseline, null, 2) + '\n')
  const shown = relative(repo, baselinePath)
  out(`recorded in ${shown.startsWith('..') ? baselinePath : shown}`)
}

main().catch((e) => {
  out(e.stack ?? e)
  process.exitCode = 2
})
