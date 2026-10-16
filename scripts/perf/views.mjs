// PROTOTYPE tooling — the layer-2 view gate (docs/perf-review-2026-10-15.md, "Perf budget gate"): the park at fixed
// views in three profiles, counted at the WebGL call level (scripts/perf/glcount.js: draw calls and triangles per
// rendered frame, live GL objects, an estimate of their bytes), held against scripts/perf/baseline.json. Where the Node
// gate (landmarks.mjs) models the landmarks, this one renders: trees, ground, shadow and sun-shade passes, night
// lighting and the phone path are all in the numbers. About 1 minute warm.
//
//   node scripts/perf/views.mjs [base=http://localhost:3003] [--tree <path>] [--strict] [--baseline <file>]
//        [--profiles=desk-noon,desk-night,phone-noon] [--views=meadow,horno3,…] [--runs=1] [--json] [--update]
//        [--ab=<baseA>,<baseB> [--rounds=3]]
//
//   base        the dev server to measure (it must serve the tree below)
//   --tree      the checkout that server serves (default: this script's), for the provenance check
//   --strict    a regression FAILs even where the baseline isn't valid for the served tree (see "The baseline" below)
//   --baseline  reads the budgets and the baseline from another file (tests, replays)
//   --json      the measurements on stdout; the table and the rest go to stderr
//   --update    records every profile and view as baseline.json's `views`, with `tolerances.views` (from --runs: use 3)
//               and `provenance.views`; everything else is kept (no --profiles or --views; exit 2 if the server doesn't
//               serve --tree or the tree has uncommitted files outside scripts/, docs/ and .claude/). After a change
//               the user accepted: commit the change first (a WIP commit will do), then --runs=3 --update on that
//               worktree's own server, then commit baseline.json on top, so the baseline names a commit
//   --ab        solo timing, see below
//
// Profiles, one Chrome each, in parallel (Chrome args as shoot.mjs, plus --ignore-gpu-blocklist): desk-noon (1280×800
// at 2×, ?time=12), desk-night (the same, ?time=22) and phone-noon (393×852 at 3×, touch, ?time=12: the phone path, a
// follow camera that can't be placed, so the gardener is put at the view and the camera set round it). With fewer
// shoot slots than profiles (PINATA_SHOOT_SLOTS) the profiles run in waves of the slots held. Views are defined in
// park terms, so desktop and phone share them: meadow (the garden, looking at Horno 3), naveLewis (60 m
// north of it), lake (200 m west of Lago Aceración), grove (the trees at z 693), cluster (10, 510: the densest
// trees) and horno3 (150, 470: 80 m north of it), plus the fly-over on desktop. The cluster and Horno 3 are the
// worst spots the bench never reaches (it stops at z 120).
//
// A view is measured once the landmarks have stopped changing (the busy flags: `window.__landmarks[k].state()`'s f,
// want, near, impostor and interior.built, never d or swap, which move every frame; no interior still building near
// a door) and the GL counts have held still for 15 frames (6 s at most: shadow redraws and sun-shade passes can
// prevent it, and the view is then marked `unsettled`). Then 3 s of frames give the median and the peak of calls and
// triangles, the live programs and textures, and the MB of GL objects.
//
// FAIL (exit 1), whatever tree is served:
//   - a view whose camera ended more than 0.5 m from where it was put (the page moved it: a control limit, a follow
//     camera), so its counts are of another view
//   - a phone-noon median over budgets.park['phone-noon'] (300k triangles or 120 calls), unless baseline.json
//     `accepted` waives it for that view; desktop has no cap until the user says so (budgets.park.desktop is null,
//     and the over-cap views are listed as info)
//   - a night view with more draw calls than the same view at noon plus the `night-calls` allowance (6), or the
//     allowance of that view's own `night-calls-<view>` entry in baseline.json `accepted`, where it has one (an entry
//     with a `pending` field is a waiver awaiting the user's word, not an allowance: every run prints it as info)
// FAIL, or WARN when the baseline isn't valid for the served tree (--strict: FAIL):
//   - a median above the recorded one plus its tolerance (calls, triangles), on any profile and view; `accepted`
//     entries waive caps only, never this
//   - the MB of GL objects above the recorded plus its tolerance (memory is gated like counts)
// WARN: a view the baseline doesn't have (--update records it), an unsettled view, a landmark that never went quiet
// (or was still changing after the load).
// Frame, GPU and CPU ms are printed and never fail: on the shared machine the mean frame time spread 98% between
// identical runs (docs/perf-review-2026-10-15.md), so timing is compared only in --ab.
//
// The baseline: the numbers depend on the whole of src, and the dev servers of the shared checkout
// (:3000/:3003/:3004) carry other sessions' uncommitted edits. A regression FAILs when the baseline was recorded clean
// (provenance.views.dirty 0), its commit is an ancestor of the served tree's HEAD (or the src trees are identical:
// nothing in src moved), the server really serves --tree (Vite's fs.allow lets it read Park.tsx under /@fs<tree> only
// if its root is that tree; then Park.tsx, the tree's dirty src files and the src files changed since the baseline's
// commit, up to 40, are fetched with ?raw and compared with the tree's) and nothing outside scripts/, docs/ and
// .claude/ is uncommitted there. Otherwise it is
// a WARN that says why, so the shared checkout, whose edits are not yours, gates nothing. To gate a change: commit it
// in your worktree (a WIP commit will do) and run against that worktree's own server (`pnpm exec vite dev --port <p>
// --strictPort`, with --tree <worktree>), which sees the commits since the baseline in the header. --strict FAILs in
// every case. Re-record with --update after a change the user accepted.
//
// --ab=<A>,<B>: timing, which only means something when nothing else runs. It takes every shoot slot, adds
// --disable-gpu-vsync --disable-frame-rate-limit to Chrome, and alternates a page on A and a page on B over the first
// profile's views (--views, default meadow,horno3), --rounds times, 4 s each (the other page frozen meanwhile):
// frame ms from requestAnimationFrame, and GPU and CPU ms from `window.__perf.stats()` where the page has it. Medians
// and spreads per side. It never gates; it exits 1 only if a page errors. Both bases should serve the same checkout
// but for the change under test (git worktrees, two ports).
//
// It takes its own shoot slots (one per profile, as many as the pool has; --ab all of them), so run it directly, or under
// `slot.mjs --count=3 shoot` / `--solo`. A plain `slot.mjs shoot node scripts/perf/views.mjs` holds one slot for three
// Chromes: it exits 2 at once, as slot.mjs does for any run that wants more than its parent holds.
//
// The bench stays the only source of frame rates (?bench=1); this counts draws and memory, not frames.
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { setPriority } from 'node:os'
import { relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { acquire } from '../pinata/slot.mjs'

const T0 = Date.now()
const argv = process.argv.slice(2)
const flag = (name) => argv.includes(name)
/** `--name <value>` */
const option = (name) => {
  const i = argv.indexOf(name)
  return i < 0 ? null : argv[i + 1]
}
/** `--name=value` */
const equals = (name, d) => argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? d
/** the base URL is the one bare argument; `--tree` and `--baseline` take the next one as their value */
const BARE = argv.filter((a, i) => !a.startsWith('--') && !['--tree', '--baseline'].includes(argv[i - 1]))
for (const a of argv) {
  const known = ['--tree', '--strict', '--baseline', '--json', '--update'].includes(a) || ['profiles', 'views', 'runs', 'ab', 'rounds'].some((k) => a.startsWith(`--${k}=`))
  if (a.startsWith('--') && !known) (console.error(`unknown option ${a}`), process.exit(2))
}
if (BARE.length > 1 || (BARE[0] && !/^https?:\/\//.test(BARE[0]))) (console.error(`expected one base URL, got ${BARE.join(' ')}`), process.exit(2))
const repo = resolve(import.meta.dirname, '../..')
const base = BARE[0] ?? 'http://localhost:3003'
const tree = resolve(option('--tree') ?? repo)
const baselinePath = resolve(option('--baseline') ?? `${repo}/scripts/perf/baseline.json`)
const strict = flag('--strict')
const json = flag('--json')
const update = flag('--update')
const runs = Math.max(1, Number(equals('runs', 1)))
const ab = equals('ab', '')
const rounds = Math.max(1, Number(equals('rounds', 3)))
const out = json ? console.error : console.log

/** the profiles: one Chrome page each (a phone is the follow camera, touch, 3×) */
const PROFILES = {
  'desk-noon': { time: 12, viewport: { width: 1280, height: 800 }, scale: 2, phone: false },
  'desk-night': { time: 22, viewport: { width: 1280, height: 800 }, scale: 2, phone: false },
  'phone-noon': { time: 12, viewport: { width: 393, height: 852 }, scale: 3, phone: true },
}
const wantedProfiles = equals('profiles', Object.keys(PROFILES).join(',')).split(',').filter(Boolean)
for (const p of wantedProfiles) if (!PROFILES[p]) (console.error(`unknown profile ${p} (${Object.keys(PROFILES).join(', ')})`), process.exit(2))

/**
 * The views, in park terms. `at` is where the gardener stands (an [x, z] or a named place the page resolves) and
 * `look` what it faces; the camera is `back` m behind `at` along that line and `height` m up, aimed `aim` m over
 * `look`'s ground (on desktop the aim is lowered to MIN_PITCH, see place()). `stand` puts the gardener elsewhere (the fly-over leaves it in the garden), `desk` is for desktop
 * only. The order is the order measured: the fly-over last, as in the bench, since the near versions the other views
 * build stay built.
 */
const VIEWS = [
  { name: 'meadow', at: 'garden', look: 'horno3', height: 3, back: 10, aim: 20 },
  { name: 'naveLewis', at: 'lewisNorth', look: 'lewis', height: 4, back: 12, aim: 10 },
  { name: 'lake', at: 'lakeWest', look: 'lake', height: 8, back: 12, aim: 0 },
  { name: 'grove', at: [-8.7, 693.5], look: 'mapCentre', height: 4, back: 10, aim: 10 },
  { name: 'cluster', at: [10, 510], look: 'horno3', height: 4, back: 10, aim: 10 },
  { name: 'horno3', at: [150, 470], look: 'horno3', height: 4, back: 10, aim: 20 },
  { name: 'flyOver', at: 'flyOut', look: 'mapCentre', height: 200, back: 0, aim: 0, stand: 'garden', desk: true },
]
const wantedViews = equals('views', '').split(',').filter(Boolean)
for (const v of wantedViews) if (!VIEWS.some((x) => x.name === v)) (console.error(`unknown view ${v} (${VIEWS.map((x) => x.name).join(', ')})`), process.exit(2))
if (update && (wantedViews.length || wantedProfiles.length !== Object.keys(PROFILES).length)) (console.error('--update records every profile and view: drop --profiles and --views'), process.exit(2))
if (update && ab) (console.error('--update and --ab do not combine: --ab never records'), process.exit(2))
const viewsOf = (profile) => VIEWS.filter((v) => (!v.desk || !PROFILES[profile].phone) && (!wantedViews.length || wantedViews.includes(v.name)))

/**
 * Park.tsx's OrbitControls stop at a polar angle of 1.45, 0.12 rad short of horizontal: a camera a few m up, aimed at a
 * target hundreds of m away, is nearer to horizontal than that, and controls.update() lifts it (keeping the radius: the
 * meadow ended 90 m up). The desktop target is lowered along the look line until the camera looks down this much
 * (rad), polar 1.41, and a camera that still ends up elsewhere FAILs its view.
 */
const MIN_PITCH = 0.16
/** how far (m) the camera may end from where a view put it */
const MISPLACED = 0.5
/** the shoot pool's size, as slot.mjs reads it: profiles beyond it run in waves */
const SHOOT_SLOTS = Math.max(1, Number(process.env.PINATA_SHOOT_SLOTS ?? 3))

const GLCOUNT = fileURLToPath(new URL('./glcount.js', import.meta.url))
/** Landmark.tsx INTERIOR_NEAR and LOD.PREFETCH (m): within these a landmark's interior or near version is being built */
const INTERIOR_NEAR = 100
const PREFETCH = 420
/** the landmarks' busy flags must hold this long (ms) before a view is measured, and the stable-count window (s) */
const QUIET = 1500
const STABLE_WAIT = 6000
const SAMPLE_MS = 3000
const LOAD_WAIT = 120000
const median = (a) => (a.length ? a.slice().sort((x, y) => x - y)[a.length >> 1] : null)
const spread = (a) => (a.length ? Math.max(...a) - Math.min(...a) : 0)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// ---- Chrome: macOS runs the installed Chrome on Metal; elsewhere PINATA_CHROME or Playwright's Chromium on SwiftShader
const launch = (extra = []) =>
  chromium.launch(
    process.platform === 'darwin'
      ? { channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', ...extra] }
      : {
          executablePath: process.env.PINATA_CHROME ?? '/opt/pw-browsers/chromium',
          args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...extra],
        },
  )

/** a page of the profile, loaded to the park and its landmarks quiet; desktop is in the fly camera, the panel folded */
async function open(browser, profile, root, log) {
  const prof = PROFILES[profile]
  const ctx = await browser.newContext({
    viewport: prof.viewport,
    deviceScaleFactor: prof.scale,
    ...(prof.phone ? { isMobile: true, hasTouch: true } : {}),
  })
  await ctx.addInitScript({ path: GLCOUNT })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)))
  page.on('console', (m) => m.type() === 'error' && log.console++)
  await page.goto(`${root}/prototype/parque?time=${prof.time}`)
  await page.waitForFunction(() => window.__park && window.__gardener && window.__jardin && window.__groundMap, null, { timeout: 240000 })
  if (prof.phone && !(await page.evaluate(() => matchMedia('(pointer: coarse)').matches))) errors.push('the phone profile is not on the touch path (no coarse pointer)')
  const quiet = await landmarksQuiet(page, LOAD_WAIT, true)
  if (!quiet) log.warns.push(`${profile}: the landmarks were still changing after ${LOAD_WAIT / 1000} s of loading`)
  await page.keyboard.press('p') // fold the perf panel so it doesn't cover the view
  if (!prof.phone) {
    await page.keyboard.press('f') // the fly camera: the one that can be placed
    await sleep(1200)
  }
  return { ctx, page, errors }
}

/**
 * Waits for the landmarks to stop changing. Each one's key is {f, want, near, impostor (baked or not), interior built}
 * (d and swap move every frame and are never compared). While loading, a landmark with its impostor is done; the others
 * must hold their key for 5 s. At a view, they must hold for QUIET ms with f = want everywhere and no near version or
 * interior being built within reach. True if it went quiet.
 */
async function landmarksQuiet(page, wait, loading) {
  const t0 = Date.now()
  const changed = new Map()
  let last = ''
  let lastAt = Date.now()
  while (Date.now() - t0 < wait) {
    const snap = await page.evaluate(
      ({ INTERIOR_NEAR, PREFETCH }) => {
        const keys = {}
        let busy = false
        for (const [k, v] of Object.entries(window.__landmarks ?? {})) {
          const s = v.state()
          keys[k] = [s.f, s.want, s.near, s.impostor !== null, s.interior ? s.interior.built : null].join(',')
          if (s.f !== s.want) busy = true
          if (s.interior && !s.interior.built && s.interior.door < INTERIOR_NEAR) busy = true
          if (!s.near && s.d < PREFETCH) busy = true
        }
        return { keys, busy, impostors: Object.fromEntries(Object.entries(window.__landmarks ?? {}).map(([k, v]) => [k, v.state().impostor !== null])) }
      },
      { INTERIOR_NEAR, PREFETCH },
    )
    const now = Date.now()
    for (const [k, key] of Object.entries(snap.keys)) if (changed.get(k)?.key !== key) changed.set(k, { key, at: now })
    if (loading) {
      if (changed.size && [...changed].every(([k, c]) => snap.impostors[k] || now - c.at >= 5000)) return true
    } else {
      const all = JSON.stringify(snap.keys)
      if (all !== last) ((last = all), (lastAt = now))
      if (!snap.busy && now - lastAt >= QUIET) return true
    }
    await sleep(250)
  }
  return false
}

/** puts the gardener and the camera at a view (see VIEWS) */
async function place(page, profile, v) {
  const phone = PROFILES[profile].phone
  await page.evaluate(
    ({ v, phone, MIN_PITCH }) => {
      const p = window.__park
      const g = window.__gardener
      const m = window.__groundMap
      const { camera, controls } = window.__jardin
      const mean = (r) => r.reduce((s, q) => [s[0] + q[0] / r.length, s[1] + q[1] / r.length], [0, 0])
      const lewis = mean(p.buildings.find((b) => b.hero === 'naveLewis').ring)
      const lake = mean(p.water.filter((w) => w.name === 'Lago Aceración').sort((a, b) => b.ring.length - a.ring.length)[0].ring)
      const centre = [(p.map.x0 + p.map.x1) / 2, (p.map.z0 + p.map.z1) / 2]
      const named = {
        garden: [0, 6],
        horno3: p.horno3,
        lewis,
        lewisNorth: [lewis[0], lewis[1] - 60],
        lake,
        lakeWest: [lake[0] - 200, lake[1]],
        mapCentre: centre,
        flyOut: [centre[0] + 450, centre[1]],
      }
      const at = typeof v.at === 'string' ? named[v.at] : v.at
      const look = typeof v.look === 'string' ? named[v.look] : v.look
      const stand = v.stand ? named[v.stand] : at
      const dx = look[0] - at[0]
      const dz = look[1] - at[1]
      const n = Math.hypot(dx, dz) || 1
      g.pos.set(stand[0], m.heightAt(stand[0], stand[1]), stand[1])
      g.goal = null
      // (facing `look`, as the bench does)
      g.yaw = Math.atan2(-dz, dx)
      const y = m.heightAt(at[0], at[1])
      const target = [look[0], m.heightAt(look[0], look[1]) + v.aim, look[1]]
      const place = () => {
        if (phone) {
          // the follow camera orbits the gardener (2.5–18 m): behind it along the line, as Follow starts it
          camera.position.set(g.pos.x - (dx / n) * 6.5, g.pos.y + 4, g.pos.z - (dz / n) * 6.5)
          controls.target.set(g.pos.x, g.pos.y + 1.1, g.pos.z)
        } else {
          camera.position.set(at[0] - (dx / n) * v.back, y + v.height, at[1] - (dz / n) * v.back)
          // (the target only gives the camera its direction: lowered along the line until it looks down MIN_PITCH, so
          // the orbit limit has nothing to lift; views that look down more, the fly-over, keep their target)
          const dh = Math.hypot(target[0] - camera.position.x, target[2] - camera.position.z) || 1
          if (Math.atan2(camera.position.y - target[1], dh) < MIN_PITCH) target[1] = camera.position.y - dh * Math.tan(MIN_PITCH)
          controls.target.set(...target)
        }
        // (where the view put the camera: measure() reads it back to catch anything that moves it)
        window.__viewWant = camera.position.toArray()
        controls.update()
      }
      // (Follow carries the camera along with a teleport on the next frame: the phone's camera is set after it)
      if (phone) requestAnimationFrame(() => requestAnimationFrame(place))
      else place()
    },
    { v, phone, MIN_PITCH },
  )
  if (phone) await sleep(400)
}

/** how far (m) the camera is from where place() put it */
const cameraOff = (page) =>
  page.evaluate(() => {
    const w = window.__viewWant
    const c = window.__jardin.camera.position
    return w ? Math.hypot(c.x - w[0], c.y - w[1], c.z - w[2]) : Infinity
  })

/** 3 s of frames: the calls and triangles of each (median and peak), the GL objects alive, their MB, frame ms, GPU and CPU ms */
function sample(page, ms) {
  return page.evaluate(async (ms) => {
    const G = window.__glcount
    const seen = new Set([G.frames.at(-1)])
    const got = []
    const dts = []
    let prev = 0
    await new Promise((done) => {
      const t0 = performance.now()
      const tick = (t) => {
        if (prev) dts.push(t - prev)
        prev = t
        // (the counter closes a frame before this callback runs: the last one in its list is the one just ended)
        const f = G.frames.at(-1)
        if (f && !seen.has(f)) (seen.add(f), got.push(f))
        performance.now() - t0 >= ms ? done() : requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    })
    const med = (a) => (a.length ? a.slice().sort((x, y) => x - y)[a.length >> 1] : 0)
    const calls = got.map((f) => f.calls)
    const tris = got.map((f) => f.triangles)
    const stats = window.__perf?.stats()
    return {
      frames: got.length,
      calls: med(calls),
      callsMax: Math.max(0, ...calls),
      triangles: med(tris),
      trianglesMax: Math.max(0, ...tris),
      programs: G.live.programs,
      textures: G.live.textures,
      mb: (G.bytes.textures + G.bytes.buffers + G.bytes.renderbuffers) / 2 ** 20,
      frameMs: med(dts),
      gpuMs: stats?.gpuMs ?? null,
      cpuMs: stats?.cpuMs ?? null,
      perf: !!window.__perf,
    }
  }, ms)
}

/** one view of an opened page: placed, quiet, counts stable (or marked unsettled), sampled */
async function measure(page, profile, v, ms, log) {
  await place(page, profile, v)
  const off0 = await cameraOff(page)
  if (!(await landmarksQuiet(page, 30000, false))) log.warns.push(`${profile} ${v.name}: the landmarks never went quiet in 30 s`)
  await page.evaluate(() => window.__glcount.mark())
  const settled = await page.waitForFunction(() => window.__glcount.stable(15), null, { timeout: STABLE_WAIT, polling: 'raf' }).then(
    () => true,
    () => false,
  )
  const got = await sample(page, ms)
  // (read back after the placing and after the sample: the phone's follow camera and the controls both move cameras)
  const off = Math.max(off0, await cameraOff(page))
  return { ...got, settled, misplaced: off > MISPLACED ? off : null }
}

// ---- the baseline and the served tree
// (core.quotePath off: piñata/… paths come back as they are, not as octal escapes)
const git = (...args) => execFileSync('git', ['-C', tree, '-c', 'core.quotePath=false', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
const gitOk = (...args) => {
  try {
    git(...args)
    return true
  } catch {
    return false
  }
}
/**
 * The served tree: its commit, its src tree (what the numbers depend on: a commit that changes only scripts, docs or
 * the baseline doesn't change them) and the files changed outside scripts/, docs/ and .claude/ (src/routeTree.gen.ts,
 * which every dev server rewrites, is not one).
 */
function provenanceOf() {
  try {
    const self = relative(tree, baselinePath)
    // (-z: one NUL-ended `XY path` per file, a rename's old path in an entry of its own)
    const entries = git('status', '--porcelain', '-z').split('\0')
    const files = entries
      .filter((e, i) => e && !/^[RC]/.test(entries[i - 1] ?? ''))
      .map((e) => e.slice(3))
      .filter((f) => f !== self && f !== 'src/routeTree.gen.ts' && !/^(scripts|docs|\.claude)\//.test(f))
    return { commit: git('rev-parse', 'HEAD').trim(), src: git('rev-parse', 'HEAD:src').trim(), dirty: files.length, files }
  } catch {
    return { commit: null, src: null, dirty: null, files: [] }
  }
}

/** the body of `path` with ?raw, as bytes, or null (Vite transforms only modules under ?raw; json, images and text come back as they are) */
async function fetchRaw(path) {
  try {
    const r = await fetch(`${base}${path}?raw`, { signal: AbortSignal.timeout(30000) })
    return r.ok ? Buffer.from(await r.arrayBuffer()) : null
  } catch {
    return null
  }
}

/** whether the ?raw body `got` is the file `mine`: a module Vite wrapped as `export default <JSON string>` holds the file's text, the rest is its bytes */
function sameRaw(got, mine) {
  if (!got) return false
  const prefix = 'export default '
  const text = got.toString('utf8').trim()
  if (text.startsWith(prefix) && !mine.toString('utf8').startsWith(prefix)) {
    try {
      return JSON.parse(text.slice(prefix.length).replace(/;$/, '')) === mine.toString('utf8')
    } catch {
      return false
    }
  }
  return got.equals(mine)
}

/**
 * Why the server at `base` doesn't serve `tree`, or null if it does. Vite's fs.allow answers /@fs<tree>/… only when
 * its root is that tree (200 for a worktree's own server, 403 for the shared :3003 asked for the worktree's path), so
 * that comes first. Then Park.tsx, the tree's dirty src files and the src files changed since the baseline's commit
 * (up to 40 in all), fetched with ?raw, must equal the tree's: the first that differs is the reason.
 */
async function differsFromTree() {
  const park = 'src/pinata/prototype/parque/Park.tsx'
  const root = await fetch(`${base}/@fs${encodeURI(tree)}/${park}?raw`, { signal: AbortSignal.timeout(30000) }).then((r) => r.status, () => 0)
  if (root !== 200) return `the server's root is not ${tree}: /@fs answered ${root || 'nothing'}`
  const prov = baseline.provenance?.views
  let since = []
  try {
    if (prov?.commit && gitOk('merge-base', '--is-ancestor', prov.commit, 'HEAD')) since = git('diff', '--name-only', prov.commit, 'HEAD', '--', 'src').split('\n')
  } catch {}
  const files = [park, ...served.files.filter((f) => f.startsWith('src/')), ...since.filter((f) => f && f !== 'src/routeTree.gen.ts')].filter((f, i, all) => all.indexOf(f) === i).slice(0, 40)
  for (const f of files) {
    let mine
    try {
      mine = readFileSync(resolve(tree, f))
    } catch {
      continue // deleted, or a directory of untracked files
    }
    if (!sameRaw(await fetchRaw(`/${encodeURI(f)}`), mine)) return `${f} differs`
  }
  return null
}

const baseline = JSON.parse(readFileSync(baselinePath, 'utf8'))
const served = provenanceOf()
/** why the server at `base` doesn't serve `tree`, once checked (runGate) */
let differs = null
const profilesLine = wantedProfiles.map((p) => `${p} ${PROFILES[p].viewport.width}×${PROFILES[p].viewport.height}@${PROFILES[p].scale}×`).join(', ')


/** exits 2 if nothing answers at `root` (any HTTP status will do) */
async function reachable(root) {
  try {
    await fetch(root, { signal: AbortSignal.timeout(10000), redirect: 'manual' })
  } catch {
    console.error(`nothing answers at ${root}`)
    process.exit(2)
  }
}

async function runGate() {
  const logs = Object.fromEntries(wantedProfiles.map((p) => [p, { console: 0, warns: [], errors: [] }]))
  // (before any slot is taken: three Chromes waiting 240 s on a server that isn't there help nobody)
  await reachable(base)
  // (the baseline would name a commit that isn't the one measured)
  if (update && served.dirty !== 0) (console.error(`--update needs a clean tree (${served.dirty ?? 'unknown number of'} uncommitted files outside scripts/, docs/ and .claude/${served.files.length ? `: ${served.files.slice(0, 3).join(', ')}` : ''}): commit your change first (a WIP commit will do), then --update and commit baseline.json on top`), process.exit(2))
  differs = await differsFromTree()
  if (differs) {
    console.error(`the server at ${base} does not serve ${tree} (${differs})`)
    if (update) process.exit(2)
  }
  // one shoot slot per Chrome, as many as the pool has (the rest of the profiles run in waves); nothing else of ours
  // runs while they are held
  const width = Math.min(wantedProfiles.length, SHOOT_SLOTS)
  const release = await acquire('shoot', { count: width })
  setPriority(10)
  const browsers = await Promise.all(Array.from({ length: width }, () => launch()))
  const chrome = browsers[0].version()
  const byRun = [] // [run][profile][view] = sample
  try {
    for (let r = 0; r < runs; r++) {
      out(`run ${r + 1}/${runs}: ${profilesLine} …`)
      const result = []
      for (let w = 0; w < wantedProfiles.length; w += width) {
        result.push(
          ...(await Promise.all(
            wantedProfiles.slice(w, w + width).map(async (profile, i) => {
              const log = logs[profile]
              const { ctx, page, errors } = await open(browsers[i], profile, base, log)
              const sampled = {}
              for (const v of viewsOf(profile)) sampled[v.name] = await measure(page, profile, v, SAMPLE_MS, log)
              log.errors.push(...errors)
              await ctx.close()
              return [profile, sampled]
            }),
          )),
        )
      }
      byRun.push(Object.fromEntries(result))
    }
  } finally {
    await Promise.all(browsers.map((b) => b.close()))
    release()
  }

  // the runs folded: the median of each count, how far the runs spread, unsettled if any run was
  const measures = {}
  for (const profile of wantedProfiles) {
    measures[profile] = {}
    for (const v of viewsOf(profile)) {
      const all = byRun.map((run) => run[profile][v.name])
      const of = (k) => all.map((s) => s[k])
      measures[profile][v.name] = {
        calls: median(of('calls')),
        callsMax: Math.max(...of('callsMax')),
        triangles: median(of('triangles')),
        trianglesMax: Math.max(...of('trianglesMax')),
        programs: median(of('programs')),
        textures: median(of('textures')),
        mb: median(of('mb')),
        frameMs: median(of('frameMs')),
        gpuMs: median(of('gpuMs').filter((x) => x !== null)),
        cpuMs: median(of('cpuMs').filter((x) => x !== null)),
        settled: all.every((s) => s.settled),
        misplaced: all.some((s) => s.misplaced !== null) ? Math.max(...all.map((s) => s.misplaced ?? 0)) : null,
        spread: { calls: spread(of('calls')), triangles: spread(of('triangles')), mb: spread(of('mb')) },
      }
    }
  }
  const verdict = check(measures, logs)
  report(measures, verdict, logs, chrome)
  if (json) console.log(JSON.stringify(measures, null, 2))
  if (update) record(measures, chrome, verdict)
  out(`${((Date.now() - T0) / 1000).toFixed(0)} s`)
  process.exit(verdict.fails.length || Object.values(logs).some((l) => l.errors.length) ? 1 : 0)
}

// ---- rules
const kfmt = (n) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n))
const TOL = { calls: 2, triangles: 0.02, mb: 0.05 }

/** the accepted entry (baseline.json) that waives the caps for this profile and view, if any */
const accepted = (profile, view) =>
  (baseline.accepted ?? []).find((a) => a.gate === 'views' && a.view === view && (a.profile === profile || a.profiles?.includes(profile)) && !a.allow)

function check(measures, logs) {
  const fails = []
  const warns = []
  const info = []
  const missing = []
  const B = baseline.views ?? {}
  const prov = baseline.provenance?.views
  // valid for this tree: recorded clean, at this tree's ancestor (or at the same src), and the server serves the tree.
  // Trusted (a regression FAILs) once the tree itself has nothing uncommitted outside the baseline's own files.
  const ancestor = !!prov?.commit && gitOk('merge-base', '--is-ancestor', prov.commit, 'HEAD')
  const related = !!prov && !!served.src && (served.src === prov.src || ancestor)
  const since = ancestor ? Number(git('rev-list', '--count', `${prov.commit}..HEAD`)) : null
  const valid = !!prov && prov.dirty === 0 && related && !differs
  const trusted = valid && served.dirty === 0
  const why = !prov
    ? 'the baseline has no views provenance yet'
    : differs
      ? `the server at ${base} does not serve ${tree}`
      : prov.dirty !== 0
        ? `the baseline was recorded with ${prov.dirty} uncommitted files, so it belongs to no commit`
        : !related
          ? `the baseline's commit ${prov.commit?.slice(0, 7)} is not an ancestor of this tree's ${served.commit?.slice(0, 7)}, and their src trees differ`
          : `this tree has ${served.dirty} uncommitted file${served.dirty === 1 ? '' : 's'} outside scripts/, docs/ and .claude/ (${served.files.slice(0, 3).join(', ')}${served.dirty > 3 ? ', …' : ''}): commit your change in your worktree (a WIP commit) or pass --strict to gate it`
  /** a regression: a failure where the baseline holds for this tree, a warning where it doesn't (unless --strict) */
  const regress = (msg) => (trusted || strict ? fails : warns).push(trusted || strict ? msg : `${msg} (${why})`)
  const park = baseline.budgets?.park ?? {}

  for (const profile of wantedProfiles) {
    const cap = PROFILES[profile].phone ? park['phone-noon'] : park.desktop
    for (const [view, m] of Object.entries(measures[profile])) {
      const at = `${profile} ${view}`
      if (m.misplaced !== null) fails.push(`${at}: the camera ended ${m.misplaced === Infinity ? 'somewhere unknown' : `${m.misplaced.toFixed(1)} m`} from where the view put it (the controls or the follow camera moved it), so the counts are of another view`)
      if (cap && (m.triangles > cap.triangles || m.calls > cap.calls)) {
        const ok = accepted(profile, view)
        if (ok) info.push(`${at}: ${kfmt(m.triangles)} triangles / ${m.calls} calls over the ${kfmt(cap.triangles)} / ${cap.calls} cap; accepted: ${ok.why}`)
        else fails.push(`${at}: ${kfmt(m.triangles)} triangles / ${m.calls} calls, over the ${profile} cap of ${kfmt(cap.triangles)} / ${cap.calls}`)
      } else if (!cap && !PROFILES[profile].phone) {
        const doc = park['phone-noon']
        const over = [m.triangles > (doc?.triangles ?? Infinity) && `${kfmt(m.triangles)} triangles over ${kfmt(doc.triangles)}`, m.calls > (doc?.calls ?? Infinity) && `${m.calls} calls over ${doc.calls}`].filter(Boolean)
        const ok = over.length && accepted(profile, view)
        if (over.length) info.push(`${at}: ${over.join(', ')}, the doc's desktop caps; not enforced (budgets.park.desktop is null)${ok ? `; accepted: ${ok.why}` : ''}`)
      }
      if (!m.settled) warns.push(`${at}: unsettled (the GL counts did not hold for 15 frames in ${STABLE_WAIT / 1000} s; the median is of 3 s of frames)`)
      const b = B[profile]?.[view]
      if (!b) {
        missing.push(at)
        continue
      }
      const t = { ...TOL, ...(baseline.tolerances?.views?.[profile]?.[view] ?? {}) }
      const triTol = t.triangles >= 1 ? t.triangles : Math.ceil(b.triangles * t.triangles)
      if (m.calls > b.calls + t.calls) regress(`${at}: ${m.calls} calls, the baseline has ${b.calls} (tolerance ${t.calls})`)
      if (m.triangles > b.triangles + triTol) regress(`${at}: ${kfmt(m.triangles)} triangles, the baseline has ${kfmt(b.triangles)} (tolerance ${kfmt(triTol)})`)
      if (m.mb > b.mb * (1 + t.mb)) regress(`${at}: ${m.mb.toFixed(0)} MB of GL objects, the baseline has ${b.mb.toFixed(0)} (tolerance ${(t.mb * 100).toFixed(0)}%)`)
    }
  }

  if (missing.length && !update) warns.push(`${missing.length} not in the baseline's views yet (${missing.slice(0, 4).join(', ')}${missing.length > 4 ? ', …' : ''}): run with --update to record them`)

  // night lighting C costs a few lamps' draws, not a second scene
  if (measures['desk-night'] && measures['desk-noon']) {
    // (an entry with a `view` is that view's own allowance, the one without is everyone else's)
    const nights = (baseline.accepted ?? []).filter((a) => a.gate === 'views' && a.profile === 'desk-night' && a.allow)
    for (const [view, m] of Object.entries(measures['desk-night'])) {
      const night = nights.find((a) => a.view === view) ?? nights.find((a) => !a.view)
      const allow = night?.allow.calls ?? 0
      const noon = measures['desk-noon'][view]
      if (noon && night?.pending && night.view === view && m.calls - noon.calls > (nights.find((a) => !a.view)?.allow.calls ?? 0)) info.push(`desk-night ${view}: +${m.calls - noon.calls} calls over noon, allowed by ${night.id}, pending the user's word`)
      if (noon && m.calls - noon.calls > allow) fails.push(`desk-night ${view}: ${m.calls} calls, ${m.calls - noon.calls} more than noon's ${noon.calls} (allowed ${allow}${night ? `: ${night.why}` : ''})`)
    }
  } else if (wantedProfiles.includes('desk-night') !== wantedProfiles.includes('desk-noon')) info.push('the night allowance compares desk-night with desk-noon: run both')

  for (const profile of wantedProfiles) {
    warns.push(...logs[profile].warns)
    for (const e of logs[profile].errors) fails.push(`${profile}: page error: ${e}`)
  }
  return { fails, warns, info, valid, trusted, since, why }
}

function report(measures, verdict, logs, chrome) {
  const B = baseline.views ?? {}
  const prov = baseline.provenance?.views
  out(`\nserved by ${base}: ${served.commit?.slice(0, 7) ?? '?'} (src ${served.src?.slice(0, 7) ?? '?'}, ${served.dirty ?? '?'} dirty) in ${tree}`)
  out(
    `baseline:  ${prov ? `${prov.commit?.slice(0, 7)} (src ${prov.src?.slice(0, 7)}, ${prov.dirty} dirty) recorded on ${prov.base}${typeof verdict.since === 'number' ? `, ${verdict.since} commit${verdict.since === 1 ? '' : 's'} before this tree's HEAD` : ''}` : 'no views provenance'}${prov ? (verdict.trusted ? ' — holds for this tree' : verdict.valid ? ' — valid, but this tree is dirty' : ' — not valid for this tree') : ''}`,
  )
  out(`Chrome ${chrome}, ${runs} run${runs > 1 ? 's' : ''}; timing is advisory`)
  // (the near versions and interiors a view builds stay built, so a view's numbers depend on the ones measured before it)
  if (wantedViews.length) out('a subset: the baseline is of the whole set in order, so views after a skipped one can differ from it')
  out('')
  const pad = (s, n) => String(s).padStart(n)
  for (const profile of wantedProfiles) {
    out(`${profile}   (${PROFILES[profile].viewport.width}×${PROFILES[profile].viewport.height} @${PROFILES[profile].scale}×, ?time=${PROFILES[profile].time})`)
    out(`  ${'view'.padEnd(10)} ${pad('calls', 5)} ${pad('peak', 5)} ${pad('triangles', 9)} ${pad('peak', 8)} ${pad('MB', 5)} ${pad('prog', 4)} ${pad('tex', 4)} ${pad('gpu ms', 6)} ${pad('frame ms', 8)}  vs baseline`)
    for (const [view, m] of Object.entries(measures[profile])) {
      const b = B[profile]?.[view]
      const d = b ? `${m.calls - b.calls >= 0 ? '+' : ''}${m.calls - b.calls} calls, ${m.triangles - b.triangles >= 0 ? '+' : ''}${kfmt(m.triangles - b.triangles)}` : 'new'
      out(
        `  ${view.padEnd(10)} ${pad(m.calls, 5)} ${pad(m.callsMax, 5)} ${pad(kfmt(m.triangles), 9)} ${pad(kfmt(m.trianglesMax), 8)} ${pad(m.mb.toFixed(0), 5)} ${pad(m.programs, 4)} ${pad(m.textures, 4)} ${pad(m.gpuMs === null ? '—' : m.gpuMs.toFixed(1), 6)} ${pad(m.frameMs === null ? '—' : m.frameMs.toFixed(1), 8)}  ${d}${m.settled ? '' : '  UNSETTLED'}`,
      )
    }
  }
  for (const p of wantedProfiles) {
    if (logs[p].console) out(`${p}: ${logs[p].console} console errors`)
  }
  for (const i of verdict.info) out(`info: ${i}`)
  for (const w of verdict.warns) out(`WARN: ${w}`)
  for (const f of verdict.fails) out(`FAIL: ${f}`)
  out(verdict.fails.length ? `\nFAIL (${verdict.fails.length})` : `\nPASS${verdict.warns.length ? ` (${verdict.warns.length} warnings)` : ''}`)
}

/** writes the measures as baseline.json's `views`, `tolerances.views` and `provenance.views`; the rest of the file is kept */
function record(measures, chrome, verdict) {
  const misplaced = Object.entries(measures).flatMap(([p, vs]) => Object.entries(vs).filter(([, m]) => m.misplaced !== null).map(([v]) => `${p} ${v}`))
  if (misplaced.length) (console.error(`not recording: ${misplaced.join(', ')} ended away from where they were put`), process.exit(2))
  for (const [profile, vs] of Object.entries(measures))
    for (const [view, m] of Object.entries(vs)) if (!m.settled) out(`WARN: ${profile} ${view} is recorded unsettled (the GL counts never held for 15 frames, so its tolerance comes from frames that kept changing)`)
  const views = {}
  const tolerances = {}
  for (const [profile, vs] of Object.entries(measures)) {
    views[profile] = {}
    tolerances[profile] = {}
    for (const [view, m] of Object.entries(vs)) {
      views[profile][view] = { calls: m.calls, triangles: m.triangles, mb: +m.mb.toFixed(1), settled: m.settled }
      // noise-derived: how far the runs spread, never under 2 calls, 2% of the triangles, 5% of the MB
      tolerances[profile][view] = {
        calls: Math.max(m.spread.calls, TOL.calls),
        triangles: Math.max(m.spread.triangles, Math.ceil(m.triangles * TOL.triangles)),
        mb: +Math.max(m.spread.mb / (m.mb || 1), TOL.mb).toFixed(3),
      }
    }
  }
  baseline.views = views
  baseline.tolerances = { ...baseline.tolerances, views: tolerances }
  baseline.provenance = {
    ...baseline.provenance,
    views: {
      commit: served.commit,
      src: served.src,
      dirty: served.dirty,
      base,
      runs,
      chrome,
      viewports: Object.fromEntries(Object.entries(PROFILES).map(([p, x]) => [p, `${x.viewport.width}×${x.viewport.height}@${x.scale}x`])),
      date: new Date().toISOString().slice(0, 10),
    },
  }
  writeFileSync(baselinePath, JSON.stringify(baseline, null, 2) + '\n')
  const shown = relative(repo, baselinePath)
  out(`recorded in ${shown.startsWith('..') ? baselinePath : shown}${verdict.fails.length ? ' (with the FAILs above: it is a record of what was measured)' : ''}`)
}

// ---- --ab
async function runAB() {
  const [A, Bs] = ab.split(',')
  if (!A || !Bs) (console.error('--ab=<baseA>,<baseB>'), process.exit(2))
  await reachable(A)
  await reachable(Bs)
  const profile = wantedProfiles[0]
  const names = wantedViews.length ? wantedViews : ['meadow', 'horno3']
  const views = viewsOf(profile).filter((v) => names.includes(v.name))
  const release = await acquire('shoot', { all: true })
  setPriority(10)
  // (no vsync and no frame cap: the frame time is what the work costs, not the display's 16.7 ms)
  const browser = await launch(['--disable-gpu-vsync', '--disable-frame-rate-limit'])
  const log = { console: 0, warns: [], errors: [] }
  const errors = []
  try {
    const sides = []
    for (const [name, root] of [['A', A], ['B', Bs]]) {
      const o = await open(browser, profile, root, log)
      const cdp = await o.ctx.newCDPSession(o.page)
      sides.push({ name, root, ...o, cdp })
    }
    // the page not being sampled is frozen, so it takes no GPU time from the other
    const freeze = (s, on) => s.cdp.send('Page.setWebLifecycleState', { state: on ? 'frozen' : 'active' }).catch(() => {})
    for (const s of sides) await freeze(s, true)
    const got = Object.fromEntries(sides.map((s) => [s.name, Object.fromEntries(views.map((v) => [v.name, []]))]))
    for (let r = 0; r < rounds; r++) {
      // (alternating which side goes first, so a warming machine doesn't favour one)
      for (const s of r % 2 ? [...sides].reverse() : sides) {
        await freeze(s, false)
        await s.page.bringToFront()
        for (const v of views) {
          const m = await measure(s.page, profile, v, 4000, log)
          if (m.misplaced !== null) errors.push(`${s.name} ${v.name}: the camera ended ${m.misplaced.toFixed(1)} m from where the view put it`)
          got[s.name][v.name].push(m)
        }
        await freeze(s, true)
      }
    }
    for (const s of sides) errors.push(...s.errors)
    out(`\n${profile}, ${rounds} rounds of 4 s per view and side, one page frozen while the other runs; A ${A}, B ${Bs}`)
    const havePerf = sides.every((s) => got[s.name][views[0].name].every((x) => x.perf))
    if (!havePerf) out('window.__perf is missing on a page: frame ms only (no GPU or CPU ms)')
    const cell = (xs, k) => {
      const v = xs.map((x) => x[k]).filter((x) => x !== null)
      return v.length ? `${median(v).toFixed(2)} ±${(spread(v) / 2).toFixed(2)}` : '—'
    }
    out(`  ${'view'.padEnd(10)} ${'side'.padEnd(4)} ${'frame ms'.padStart(14)} ${'gpu ms'.padStart(14)} ${'cpu ms'.padStart(14)} ${'calls'.padStart(6)} ${'triangles'.padStart(9)}`)
    for (const v of views)
      for (const s of sides) {
        const xs = got[s.name][v.name]
        out(`  ${v.name.padEnd(10)} ${s.name.padEnd(4)} ${cell(xs, 'frameMs').padStart(14)} ${cell(xs, 'gpuMs').padStart(14)} ${cell(xs, 'cpuMs').padStart(14)} ${String(median(xs.map((x) => x.calls))).padStart(6)} ${kfmt(median(xs.map((x) => x.triangles))).padStart(9)}`)
      }
    out('(median ± half the spread over the rounds; timing is never a gate)')
    for (const w of log.warns) out(`WARN: ${w}`)
    for (const e of errors) out(`page error: ${e}`)
  } finally {
    await browser.close()
    release()
  }
  out(`${((Date.now() - T0) / 1000).toFixed(0)} s`)
  process.exit(errors.length ? 1 : 0)
}

if (ab) await runAB()
else await runGate()
