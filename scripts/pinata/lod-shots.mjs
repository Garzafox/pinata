// PROTOTYPE tooling — the park piñatas' three levels side by side (fauna/lod.ts), for the user's sign-off: every kind at
// 10 / 15 / 30 / 45 m with 'today' (the piñata as it is drawn without the levels: level 0, the tiles whole, the glints and
// flaps as built) and each level forced (rows = distance, columns = today, L0, L1, L2), a walk-away strip with the levels
// left to distance, the switches of that strip as pairs, and a phone set (393×852 at 3×, touch) at 15 / 30 m. Needs a dev
// server (`pnpm exec vite dev --port N`); the first load after an edit bakes the models on the server (PINATA_BAKE_WAIT, ms,
// default 600000). Run it unwrapped: it takes its own shoot slot (or `node scripts/pinata/slot.mjs shoot node …`).
//
//   node scripts/pinata/lod-shots.mjs <base-url> <out-dir> [--kinds=conejo,gallo,...] [--dists=10,15,30,45] [--only=desk,walk,phone]
//
// Only the conejo, gallo and venado are wild (the venado's doe and buck both). The monarca, cerdo, ajolote and tortuga live
// in a saved garden; a dev-only door in parque/GardenLife.tsx (`?dwellers=monarca,cerdo,ajolote,tortuga`) lets them live in
// the garden without one, and the kinds are looked up through `window.__pinataLod.list()`. The world is frozen
// (`__jardin.setFrameloop('never')`, then `advance(t)` with t = the clock's time: delta 0, nothing moves), the camera put at
// the distance 1.6 m up and aimed at the piñata, from the bearing (of 8) where hiding the piñata changes the most pixels, i.e. the
// side that shows it most (a ray can't see the instanced plants; see bestBearing). Output:
//   <out>/shots/<kind>-d<m>-today.png          the piñata as it is today (no levels, tiles whole), same pose and camera
//   <out>/shots/<kind>-d<m>-L<level>.png       the actual-size crops (320×240 css px at 2×)
//   <out>/shots/<kind>-d<m>-{today,L<level>}-x3.png   the 30 and 45 m crops (100×75 css px), ×3 nearest-neighbour
//   <out>/sheets/lod-<kind>.png, lod-<kind>-x3.png, walk-<kind>.png, walk-<kind>-switch-<what>.png, phone-<kind>.png
// The walk follows ONE piñata (its id in `__pinataLod.list()`) with the world frozen, from the same bearing at the same aim
// point, 10 → 50 m in 1 m steps; each frame is named for the level it is drawn at ('-F0' once its outline flaps are
// gone). Each switch (0→1, 1→2, flaps off) is found to 1/64 m and shot as a pair 0.5 m before and after, with the
// piñata's own pixels that changed between them (counted against a shot of the same frame with it hidden: the grass moves
// with the camera), against a control pair 1 m apart inside a state, and the pop alone: the camera at the switch, the
// state before and after set by hand (`__pinataLod.force`, `.flaps`).
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { setPriority } from 'node:os'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { acquire } from './slot.mjs'

const [base, out, ...rest] = process.argv.slice(2)
if (!base || !out) (console.error('usage: node scripts/pinata/lod-shots.mjs <base-url> <out-dir> [--kinds=…] [--dists=…] [--only=desk,walk,phone]'), process.exit(2))
const opt = (name, d) => rest.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? d
const KINDS = opt('kinds', 'conejo,gallo,venado,monarca,cerdo,ajolote,tortuga').split(',')
const DISTS = opt('dists', '10,15,30,45').split(',').map(Number)
const ONLY = opt('only', 'desk,walk,phone').split(',')
const BAKE_WAIT = Number(process.env.PINATA_BAKE_WAIT ?? 600000)
const GARDEN = ['monarca', 'cerdo', 'ajolote', 'tortuga']
const SHEET = fileURLToPath(new URL('./sheet.mjs', import.meta.url))
const root = resolve(out)
mkdirSync(`${root}/shots`, { recursive: true })
mkdirSync(`${root}/sheets`, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

await acquire('shoot')
setPriority(10)
const browser = await chromium.launch(
  process.platform === 'darwin'
    ? { channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }
    : { executablePath: process.env.PINATA_CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
)
let errors = 0

/** the helpers the pages run (window.__shots): placing the camera, freezing and stepping the world */
function install() {
  const J = window.__jardin
  const wilds = () => window.__game?.sim.wilds ?? []
  const api = {
    /** every kind drawn now (the park's dev door), with the wild's sex where it is one */
    list() {
      return window.__pinataLod.list().map((l) => {
        const w = wilds().find((w) => w.kind === l.kind && Math.hypot(w.x - l.pos[0], w.z - l.pos[2]) < 1.5)
        return { ...l, sex: w?.sex ?? null, wid: w?.id ?? null }
      })
    },
    wilds: () => wilds().map((w) => ({ id: w.id, kind: w.kind, sex: w.sex, x: w.x, z: w.z })),
    ground: (x, z) => window.__groundMap.heightAt(x, z),
    /** the camera at `d` m from `p` (x, y, z) on `bearing` (rad from the piñata's side), 1.6 m up, aimed 0.7 m up the piñata */
    aim(p, yaw, d, bearing) {
      const c = J.controls
      // (the fly camera's orbit limits would lift or pull a camera this low and this near)
      Object.assign(c, { minPolarAngle: 0, maxPolarAngle: Math.PI, minDistance: 0, maxDistance: 1e5 })
      const a = -yaw + Math.PI / 2 + bearing
      const x = p[0] + Math.cos(a) * Math.sqrt(d * d - 1.6 * 1.6)
      const z = p[2] + Math.sin(a) * Math.sqrt(d * d - 1.6 * 1.6)
      J.camera.position.set(x, api.ground(x, z) + 1.6, z)
      c.target.set(p[0], p[1] + 0.7, p[2])
      c.update()
      J.camera.updateMatrixWorld()
    },
    /**
     * The world frozen at noon, as ?time=12 would give without the game (its day runs while the world does). The Time
     * slider is found by its label (the day panel's 'Time' row; the phone's panel is hidden, and the first range input
     * on the page is not always it), else the clock (`window.__cielo`) is set directly. One frame later the clock's hour
     * is read back: returns it, so the caller can log an error when it isn't about 12.
     */
    freeze() {
      const row = [...document.querySelectorAll('span')].find((e) => e.textContent?.trim() === 'Time')?.parentElement
      const t = row?.querySelector('input[type=range]')
      if (t) {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(t, '12')
        t.dispatchEvent(new Event('input', { bubbles: true }))
      }
      const clock = window.__cielo
      // (the slider's input event sets the clock; without a slider, or when the clock didn't take it, it is set here)
      if (clock && Math.abs(clock.hours - 12) > 0.01) clock.set(12)
      J.advance(J.clock.elapsedTime)
      J.setFrameloop('never')
      return clock ? { hours: clock.hours, slider: !!t } : null
    },
    /** the frame again with the camera where it was aimed (the phone's Follow moves it a little in every frame) */
    render() {
      J.camera.updateMatrixWorld()
      J.gl.render(J.scene, J.camera)
    },
    thaw() {
      J.setFrameloop('always')
    },
    /** `n` frames at the clock's own time (delta 0: nothing moves), or `n` steps of `dt` s */
    step(n, dt = 0) {
      for (let i = 0; i < n; i++) J.advance(J.clock.elapsedTime + dt)
    },
    force(level) {
      window.__pinataLod.force = level
    },
    /** the flaps' fade takes its target at once, the levels left to distance */
    snap(on) {
      window.__pinataLod.snap = on
    },
    /** the outline flaps pinned hidden (0) or shown (1), null: by level */
    flaps(v) {
      window.__pinataLod.flaps = v
    },
    /** the piñatas as they are drawn without the levels */
    today(on) {
      window.__pinataLod.today = on
    },
    /** one piñata of the hook, by its id */
    byId(id) {
      return window.__pinataLod.list().find((l) => l.id === id) ?? null
    },
    /** a kind put in the sim 12–25 m from the gardener when none lives (the phone's herds are small), unless one does */
    ensure(kind) {
      const sim = window.__game.sim
      if (sim.wilds.some((w) => w.kind === kind)) return 'present'
      const k = sim.population.opts.kinds.find((k) => k.key === kind)
      const g = window.__game.gardener.pos
      for (let i = 0; i < 400; i++) {
        const a = Math.random() * Math.PI * 2
        const d = 12 + Math.random() * 13
        const at = { x: g.x + Math.cos(a) * d, z: g.z + Math.sin(a) * d }
        if (!sim.ground.walkable(at.x, at.z)) continue
        sim.population.add(k, at)
        sim.version++
        return 'spawned'
      }
      return 'no walkable spot'
    },
    /** only this kind's models drawn (null: all) */
    solo(kind) {
      window.__pinataLod.solo = kind
    },
  }
  window.__shots = api
}

/** a page of the profile, loaded to the park with the garden kinds in it, and the models drawn */
async function open(phone) {
  const ctx = await browser.newContext(
    phone ? { viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 },
  )
  const page = await ctx.newPage()
  page.on('pageerror', (e) => (errors++, console.log('pageerror', e.message.slice(0, 300))))
  page.on('console', (m) => m.type() === 'error' && (errors++, console.log('console', m.text().slice(0, 300))))
  await page.goto(`${base}/prototype/parque?fauna=1&time=12&dwellers=${GARDEN.join(',')}`)
  await page.waitForFunction(() => window.__park && window.__jardin && window.__pinataLod && window.__game && window.__groundMap, null, { timeout: BAKE_WAIT })
  // (the herds spawn over a few seconds: until every wild kind has come, a sex of the venado too, or 90 s)
  await page
    .waitForFunction(
      () => {
        const w = window.__game.sim.wilds
        return ['conejo', 'gallo'].every((k) => w.some((x) => x.kind === k)) && ['macho', 'hembra'].every((s) => w.some((x) => x.kind === 'venado' && x.sex === s))
      },
      null,
      { timeout: 90000 },
    )
    .catch(() => console.log('not every wild kind has spawned after 90 s'))
  await page.evaluate(install)
  // (the controls card opens on a first visit)
  await page.keyboard.press('Escape')
  await page.evaluate(() => document.querySelector('button[aria-label="Close"]')?.click())
  if (phone) await page.evaluate(() => document.querySelector('button[aria-label="Hide (P)"]')?.click())
  else {
    await page.keyboard.press('p') // the perf panel folded
    await page.keyboard.press('f') // the fly camera
  }
  if (process.env.LOD_DEBUG) await page.screenshot({ path: `${root}/open-${phone ? 'phone' : 'desk'}.png` })
  await page.addStyleTag({ content: '[class*="stack"], [class*="chip"], [class*="tag"] { visibility: hidden !important }' })
  return page
}

/** puts the camera near where a kind lives and waits until it is drawn: its `list()` entry, or null */
async function find(page, phone, kind, sex) {
  const where = await page.evaluate(
    ({ kind, sex, garden }) => {
      const w = window.__shots.wilds().find((w) => w.kind === kind && (!sex || w.sex === sex))
      return w ? [w.x, window.__shots.ground(w.x, w.z), w.z] : garden ? [0, 0, 6] : null
    },
    { kind, sex, garden: GARDEN.includes(kind) },
  )
  if (!where) return (console.log('no start for', kind, sex, JSON.stringify(await page.evaluate(() => window.__shots.wilds()))), null)
  await page.evaluate(
    ({ w, kind, phone }) => {
      window.__shots.thaw()
      window.__shots.force(null)
      // (the garden's kinds live round the same pond: one in front of another would be the shot)
      window.__shots.solo(kind)
      if (phone) {
        // (the phone's follow camera can't be placed: the gardener goes there and it comes along)
        const g = window.__gardener
        const { camera, controls } = window.__jardin
        g.pos.set(w[0] + 8, window.__shots.ground(w[0] + 8, w[2]), w[2])
        g.goal = null
        g.yaw = Math.PI
        // (as scripts/perf/views.mjs does: Follow carries the camera along on the next frame, so it is set after)
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            camera.position.set(g.pos.x + 6.5, g.pos.y + 4, g.pos.z)
            controls.target.set(g.pos.x, g.pos.y + 1.1, g.pos.z)
            controls.update()
          }),
        )
      } else window.__shots.aim(w, 0, 14, 0)
    },
    { w: where, kind, phone },
  )
  // (a model that has to be loaded and compiled first takes its time: a kind spawned on the phone, up to a minute)
  const tries = phone ? 120 : 40
  for (let i = 0; i < tries; i++) {
    await sleep(500)
    const hit = await page.evaluate(
      ({ kind, sex, where }) => {
        const l = window.__shots.list().filter((l) => l.kind === kind && (!sex || l.sex === sex))
        l.sort((a, b) => Math.hypot(a.pos[0] - where[0], a.pos[2] - where[2]) - Math.hypot(b.pos[0] - where[0], b.pos[2] - where[2]))
        return l[0] ?? null
      },
      { kind, sex, where },
    )
    if (hit) return hit
    if (i === 10 || i === tries - 1) console.log(kind, 'camera', await page.evaluate(() => window.__jardin.camera.position.toArray().map(Math.round)), 'drawn', JSON.stringify(await page.evaluate(() => window.__shots.list().map((l) => [l.kind, l.sex, l.pos.map(Math.round)]))), 'looking for', where.map(Math.round))
  }
  return null
}

/** the nearest drawn `kind` to `at`, now (frozen or not) */
const where = (page, kind, at) =>
  page.evaluate(
    ({ kind, at }) => {
      const l = window.__shots.list().filter((l) => l.kind === kind)
      l.sort((a, b) => Math.hypot(a.pos[0] - at[0], a.pos[2] - at[2]) - Math.hypot(b.pos[0] - at[0], b.pos[2] - at[2]))
      return l[0] ?? null
    },
    { kind, at },
  )

/**
 * A helper page that counts the pixels that differ between two screenshots (a piñata shown and hidden). With `masks` (the
 * same two frames with the piñata hidden) only the piñata's own pixels count, those where either frame differs from its
 * hidden twin: the grass moves with the camera and would fill the count. Returns [changed, the piñata's pixels].
 */
let counter = null
async function differ(a, b, masks) {
  counter ??= await browser.newPage()
  return counter.evaluate(
    async ([a, b, ma, mb]) => {
      const px = async (u) => {
        const img = new Image()
        img.src = 'data:image/png;base64,' + u
        await img.decode()
        const c = document.createElement('canvas')
        c.width = img.width
        c.height = img.height
        const g = c.getContext('2d')
        g.drawImage(img, 0, 0)
        return g.getImageData(0, 0, c.width, c.height).data
      }
      const d = (x, y, i) => Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2]) > 40
      const [x, y] = [await px(a), await px(b)]
      const [hx, hy] = ma ? [await px(ma), await px(mb)] : [null, null]
      let n = 0
      let m = 0
      for (let i = 0; i < x.length; i += 4) {
        if (hx && !(d(x, hx, i) || d(y, hy, i))) continue
        m++
        if (d(x, y, i)) n++
      }
      return [n, m]
    },
    [a.toString('base64'), b.toString('base64'), masks?.[0]?.toString('base64') ?? null, masks?.[1]?.toString('base64') ?? null],
  )
}
const px = ([n, m]) => `${n} of ${m} px`

/**
 * The side to look at the piñata from: the garden's kinds stand among cacti, grass and the gardener, and a ray can't tell
 * what the instanced plants hide, so each side is tried at each distance with the piñata's kind shown and hidden
 * (`solo`), and the side where the most pixels change (the most of it in view) wins. Left as it was, level 0.
 */
const chosen = new Map()
async function bestBearing(page, t, kind, dists) {
  if (chosen.has(kind)) return chosen.get(kind)
  const clip = { x: 640 - 100, y: 400 - 75, width: 200, height: 150 }
  const seen = []
  for (let k = 0; k < 8; k++) {
    const bearing = (k * Math.PI) / 4
    const row = []
    for (const d of dists) {
      await page.evaluate(({ t, d, b }) => (window.__shots.aim(t.pos, t.yaw, d, b), window.__shots.force(0), window.__shots.today(false)), { t, d, b: bearing })
      await page.evaluate((k) => window.__shots.solo(k), kind)
      await settle(page)
      const shown = await page.screenshot({ clip })
      await page.evaluate(() => window.__shots.solo('none'))
      await settle(page)
      row.push((await differ(shown, await page.screenshot({ clip })))[0])
    }
    seen.push(row)
  }
  // (each distance counts the same: the share of the best side's pixels, or the near ones would decide)
  const score = seen.map((row) => row.reduce((n, v, i) => n + v / Math.max(1, ...seen.map((r) => r[i])), 0))
  const k = score.indexOf(Math.max(...score))
  const best = { bearing: (k * Math.PI) / 4, seen: seen[k].join('/') }
  await page.evaluate((k) => window.__shots.solo(k), kind)
  console.log(`${kind}: seen from ${Math.round((best.bearing * 180) / Math.PI)}° (${best.seen} px changed at ${dists.join('/')} m)`)
  chosen.set(kind, best.bearing)
  return best.bearing
}

/** the world frozen at noon (see __shots.freeze); an error when the game's clock is not about 12 afterwards */
async function freeze(page, what) {
  const got = await page.evaluate(() => window.__shots.freeze())
  if (!got || Math.abs(got.hours - 12) > 0.5) (errors++, console.log(`${what}: the clock is at ${got ? got.hours.toFixed(2) : 'unknown (no window.__cielo)'}, not noon`))
  return got
}

/** a settled frame: a few frames at delta 0, so every hook has seen the new camera and the new level */
const settle = (page) => page.evaluate(() => window.__shots.step(5))

/** the columns of a sheet: 'today', then the three levels */
const COLUMNS = ['today', 0, 1, 2]
const columnName = (c) => (c === 'today' ? 'today' : `L${c}`)
/** puts the pinatas as a column wants them: 'today' (no levels), or a level forced */
const setColumn = (page, c) => page.evaluate((c) => (c === 'today' ? window.__shots.today(true) : (window.__shots.today(false), window.__shots.force(c))), c)

async function desk(page) {
  const files = new Map()
  const zoomed = new Map()
  const targets = KINDS.flatMap((k) => (k === 'venado' ? [{ kind: k, sex: 'macho' }, { kind: k, sex: 'hembra' }] : [{ kind: k, sex: null }]))
  for (const { kind, sex } of targets) {
    const name = sex ? `${kind}-${sex}` : kind
    const found = await find(page, false, kind, sex)
    if (!found) {
      console.log(`${name}: not found in the park (skipped)`)
      continue
    }
    // (it has moved since it was found: frozen, it is where it stays)
    await freeze(page, `${name} desk`)
    const t = (await where(page, kind, found.pos)) ?? found
    const list = []
    const big = []
    const bearing = await bestBearing(page, t, kind, DISTS)
    for (const d of DISTS) {
      await page.evaluate(({ t, d, b }) => window.__shots.aim(t.pos, t.yaw, d, b), { t, d, b: bearing })
      for (const col of COLUMNS) {
        await setColumn(page, col)
        await settle(page)
        const got = await page.evaluate((id) => window.__shots.byId(id), t.id)
        const want = col === 'today' ? 0 : col
        if (!got || got.level !== want) console.log(`${name} ${d} m ${columnName(col)}: drawn at level ${got?.level ?? 'not at all'}`)
        const file = `${root}/shots/${name}-d${d}-${columnName(col)}.png`
        await page.screenshot({ path: file, clip: { x: 640 - 160, y: 400 - 120, width: 320, height: 240 } })
        list.push(file)
        if (d >= 30) {
          const x3 = `${root}/shots/${name}-d${d}-${columnName(col)}-x3.png`
          await page.screenshot({ path: x3 + '.src.png', clip: { x: 640 - 50, y: 400 - 38, width: 100, height: 75 } })
          big.push([x3 + '.src.png', x3])
        }
      }
    }
    await page.evaluate(() => (window.__shots.today(false), window.__shots.force(null), window.__shots.thaw()))
    files.set(name, list)
    zoomed.set(name, big)
  }
  // the ×3 crops, nearest-neighbour, drawn in the browser
  const up = await browser.newPage()
  await up.goto('about:blank')
  const x3 = new Map()
  for (const [name, pairs] of zoomed) {
    for (const [src, dst] of pairs) {
      const b64 = await up.evaluate(async (b) => {
        const img = new Image()
        img.src = 'data:image/png;base64,' + b
        await img.decode()
        const c = document.createElement('canvas')
        c.width = img.width * 3
        c.height = img.height * 3
        const g = c.getContext('2d')
        g.imageSmoothingEnabled = false
        g.drawImage(img, 0, 0, c.width, c.height)
        return c.toDataURL('image/png').split(',')[1]
      }, readFileSync(src).toString('base64'))
      writeFileSync(dst, Buffer.from(b64, 'base64'))
    }
    x3.set(name, pairs.map(([, dst]) => dst))
  }
  await up.close()
  for (const [name, list] of files) {
    sheet(`${root}/sheets/lod-${name}.png`, COLUMNS.length, 480, list)
    if (x3.get(name)?.length) sheet(`${root}/sheets/lod-${name}-x3.png`, COLUMNS.length, 480, x3.get(name))
  }
}

/** what is drawn of a piñata, as one word: its level, and 'F0' once its outline flaps are gone */
const stateOf = (l) => (l ? `L${l.level}${l.flaps > 0 ? '' : '-F0'}` : 'hidden')
const WALK_CLIP = { x: 640 - 90, y: 400 - 68, width: 180, height: 135 }

/**
 * The walk-away strip of ONE piñata: the world frozen (it neither turns nor walks, and no other piñata of the kind stands in
 * for it), the camera on the same bearing and aimed at the same point, 10 → 50 m in 1 m steps, the levels left to distance
 * and the flaps' fade snapped (a frozen world has no time to ease). Then each switch of the strip as a pair.
 */
async function walk(page) {
  const targets = KINDS.flatMap((k) => (k === 'venado' ? [{ kind: k, sex: 'macho' }] : [{ kind: k, sex: null }]))
  for (const { kind, sex } of targets) {
    const t0 = await find(page, false, kind, sex)
    if (!t0) {
      console.log(`${kind}: not found for the walk (skipped)`)
      continue
    }
    const id = t0.id
    await freeze(page, `${kind} walk`)
    await page.evaluate(() => window.__shots.today(false))
    const t = (await page.evaluate((id) => window.__shots.byId(id), id)) ?? t0
    const bearing = await bestBearing(page, t, kind, [20, 40])
    await page.evaluate(() => (window.__shots.force(null), window.__shots.snap(true)))
    const track = () => page.evaluate((id) => window.__shots.byId(id), id)
    const aimAt = (x) => page.evaluate(({ t, d, b }) => window.__shots.aim(t.pos, t.yaw, d, b), { t, d: x, b: bearing })
    /** the state at x m as the walk finds it, with no history: from 5 m closer first (the levels hold back for 0.9x) */
    const at = async (x) => {
      await aimAt(Math.max(4, x - 5))
      await settle(page)
      await aimAt(x)
      await settle(page)
      return track()
    }
    const files = []
    const states = []
    for (let d = 10; d <= 50; d++) {
      await aimAt(d)
      await settle(page)
      const got = await track()
      states.push(stateOf(got))
      const file = `${root}/shots/walk-${kind}-${String(d).padStart(2, '0')}m-${stateOf(got)}.png`
      await page.screenshot({ path: file, clip: WALK_CLIP })
      files.push(file)
    }
    console.log(`walk ${kind} (piñata ${id}): ${states.map((s, i) => `${10 + i}:${s}`).join(' ')}`)
    sheet(`${root}/sheets/walk-${kind}.png`, 8, 360, files)
    // the switches: where the state changes between two steps, found to 1/64 m, and shot 0.5 m either side. Each frame is
    // shot with the piñata and without (`solo`): its own pixels are what a count is of, the grass moves with the camera
    const hide = async () => {
      await page.evaluate(() => window.__shots.solo('none'))
      await settle(page)
      const png = await page.screenshot({ clip: WALK_CLIP })
      await page.evaluate((k) => window.__shots.solo(k), kind)
      await settle(page)
      return png
    }
    const shoot = async (x, tag) => {
      const got = await at(x)
      const file = `${root}/shots/walk-${kind}-sw-${tag}-${x.toFixed(2)}m-${stateOf(got)}.png`
      const png = await page.screenshot({ path: file, clip: WALK_CLIP })
      return { file, png, hidden: await hide(), state: stateOf(got) }
    }
    const pair = async (x, tag, dx) => {
      const [a, b] = [await shoot(x - dx, tag), await shoot(x + dx, tag)]
      return { a, b, n: await differ(a.png, b.png, [a.hidden, b.hidden]) }
    }
    for (let i = 1; i < states.length; i++) {
      if (states[i] === states[i - 1]) continue
      const [before, after] = [states[i - 1], states[i]]
      let [lo, hi] = [9 + i, 10 + i]
      let [pre, post] = [null, null]
      for (let k = 0; k < 6; k++) {
        const mid = (lo + hi) / 2
        const got = await at(mid)
        if (stateOf(got) === before) (lo = mid, (pre = got))
        else (hi = mid, (post = got))
      }
      const what = `${before}-to-${after}`.replace(/-F0/g, 'F0')
      const across = await pair(hi, what, 0.5)
      // the pop alone: the camera stays at the switch, the state is set by hand (the level forced, the flaps pinned)
      pre ??= await at(lo)
      post ??= await at(hi)
      await at(hi)
      const hand = async (l) => {
        await page.evaluate(({ level, flaps }) => (window.__shots.force(level), window.__shots.flaps(flaps)), { level: l.level, flaps: l.flaps > 0 ? 1 : 0 })
        await settle(page)
        const png = await page.screenshot({ clip: WALK_CLIP })
        return png
      }
      const pa = await hand(pre)
      const hid = await hide()
      const pb = await hand(post)
      const popped = await differ(pa, pb, [hid, hid])
      await page.evaluate(() => (window.__shots.force(null), window.__shots.flaps(null)))
      // a control: 1 m apart inside one state, well before the switch (the perspective alone)
      const c = Math.max(11, hi - 6)
      const control = await pair(c, `${what}-control`, 0.5)
      console.log(
        `walk ${kind} switch ${before} -> ${after} at ${hi.toFixed(2)} m: the pop alone (same camera) ${px(popped)} changed; across 1 m (${across.a.state} / ${across.b.state}) ${px(across.n)}; control, 1 m inside ${control.a.state} at ${c.toFixed(1)} m: ${px(control.n)}`,
      )
      sheet(`${root}/sheets/walk-${kind}-switch-${what}.png`, 2, 540, [across.a.file, across.b.file])
    }
    await page.evaluate(() => (window.__shots.snap(false), window.__shots.thaw()))
  }
}

/** 15 and 30 m on the phone: the follow camera is set after the gardener is put behind it */
async function phoneSet(page) {
  const targets = KINDS.map((k) => ({ kind: k, sex: null }))
  for (const { kind, sex } of targets) {
    // (the phone's herds are small: a kind that hasn't come is put in the sim, 12-25 m from the gardener)
    if (!GARDEN.includes(kind)) console.log(`phone ${kind}: ${await page.evaluate((k) => window.__shots.ensure(k), kind)}`)
    const t = await find(page, true, kind, sex)
    if (!t) {
      console.log(`${kind}: not found for the phone set (skipped)`)
      continue
    }
    const files = []
    const bearing = chosen.get(kind) ?? 0
    for (const d of [15, 30]) {
      await page.evaluate(() => window.__shots.thaw())
      // the gardener behind the camera, out of the shot; the camera set two frames later, once Follow has moved it
      await page.evaluate(
        ({ t, d, b }) => {
          const a = -t.yaw + Math.PI / 2 + b
          window.__gardener.pos.set(t.pos[0] + Math.cos(a) * (d + 3), window.__shots.ground(t.pos[0] + Math.cos(a) * (d + 3), t.pos[2] + Math.sin(a) * (d + 3)), t.pos[2] + Math.sin(a) * (d + 3))
          window.__gardener.goal = null
        },
        { t, d, b: bearing },
      )
      await sleep(600)
      const now = (await where(page, kind, t.pos)) ?? t
      await page.evaluate(({ t, d, b }) => window.__shots.aim(t.pos, t.yaw, d, b), { t: now, d, b: bearing })
      await freeze(page, `phone ${kind} ${d} m`)
      for (const col of COLUMNS) {
        await setColumn(page, col)
        await settle(page)
        await page.evaluate(({ t, d, b }) => (window.__shots.aim(t.pos, t.yaw, d, b), window.__shots.render()), { t: now, d, b: bearing })
        const file = `${root}/shots/phone-${kind}-d${d}-${columnName(col)}.png`
        await page.screenshot({ path: file, clip: { x: 196 - 100, y: 426 - 75, width: 200, height: 150 } })
        files.push(file)
      }
    }
    await page.evaluate(() => (window.__shots.today(false), window.__shots.force(null), window.__shots.thaw()))
    sheet(`${root}/sheets/phone-${kind}.png`, COLUMNS.length, 400, files)
  }
}

function sheet(file, cols, width, files) {
  execFileSync('node', [SHEET, file, String(cols), String(width), ...files], { stdio: 'inherit' })
}

try {
  if (ONLY.includes('desk')) {
    const p = await open(false)
    await desk(p)
    if (ONLY.includes('walk')) await walk(p)
    await p.context().close()
  } else if (ONLY.includes('walk')) {
    const p = await open(false)
    await walk(p)
    await p.context().close()
  }
  if (ONLY.includes('phone')) {
    const p = await open(true)
    await phoneSet(p)
    await p.context().close()
  }
} finally {
  await browser.close()
}
console.log(`sheets in ${root}/sheets (${errors} errors)`)
if (errors) process.exit(1)
