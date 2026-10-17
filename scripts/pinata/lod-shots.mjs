// PROTOTYPE tooling — the park piñatas' three levels side by side (fauna/lod.ts), for the user's sign-off: every kind at
// 10 / 15 / 30 / 45 m with each level forced (rows = distance, columns = level), a walk-away strip with the levels left to
// distance (the camera recedes 10 → 50 m in 1 m steps, so a pop at a switch shows), and a phone set (393×852 at 3×, touch)
// at 15 / 30 m. Needs a dev server (`pnpm exec vite dev --port N`); the first load after an edit bakes the models on the
// server (PINATA_BAKE_WAIT, ms, default 600000). Run it unwrapped: it takes its own shoot slot.
//
//   node scripts/pinata/lod-shots.mjs <base-url> <out-dir> [--kinds=conejo,gallo,...] [--dists=10,15,30,45] [--only=desk,walk,phone]
//
// Only the conejo, gallo and venado are wild (the venado's doe and buck both). The monarca, cerdo, ajolote and tortuga live
// in a saved garden; a dev-only door in parque/GardenLife.tsx (`?dwellers=monarca,cerdo,ajolote,tortuga`) lets them live in
// the garden without one, and the kinds are looked up through `window.__pinataLod.list()`. The world is frozen
// (`__jardin.setFrameloop('never')`, then `advance(t)` with t = the clock's time: delta 0, nothing moves), the camera put at
// the distance 1.6 m up and aimed at the piñata, from the side that nothing stands on (a ray from it to the piñata). Output:
//   <out>/shots/<kind>-d<m>-L<level>.png      the actual-size crops (320×240 css px at 2×)
//   <out>/shots/<kind>-d<m>-L<level>-x3.png   the 30 and 45 m crops (100×75 css px), ×3 nearest-neighbour
//   <out>/sheets/lod-<kind>.png, lod-<kind>-x3.png, walk-<kind>.png, phone-<kind>.png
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
        return { ...l, sex: w?.sex ?? null, id: w?.id ?? null }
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
    freeze() {
      // (the game's day runs while the world does: noon, as ?time=12 would give without the game)
      const t = document.querySelector('input[type=range]')
      if (t) {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(t, '12')
        t.dispatchEvent(new Event('input', { bubbles: true }))
      }
      J.setFrameloop('never')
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
  for (let i = 0; i < 40; i++) {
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
    if (i === 10 || i === 39) console.log(kind, 'camera', await page.evaluate(() => window.__jardin.camera.position.toArray().map(Math.round)), 'drawn', JSON.stringify(await page.evaluate(() => window.__shots.list().map((l) => [l.kind, l.sex, l.pos.map(Math.round)]))), 'looking for', where.map(Math.round))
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

/** a helper page that counts the pixels that differ between two screenshots (a piñata shown and hidden) */
let counter = null
async function differ(a, b) {
  counter ??= await browser.newPage()
  return counter.evaluate(
    async ([a, b]) => {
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
      const [x, y] = [await px(a), await px(b)]
      let n = 0
      for (let i = 0; i < x.length; i += 4) if (Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2]) > 40) n++
      return n
    },
    [a.toString('base64'), b.toString('base64')],
  )
}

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
      await page.evaluate(({ t, d, b }) => (window.__shots.aim(t.pos, t.yaw, d, b), window.__shots.force(0)), { t, d, b: bearing })
      await page.evaluate((k) => window.__shots.solo(k), kind)
      await settle(page)
      const shown = await page.screenshot({ clip })
      await page.evaluate(() => window.__shots.solo('none'))
      await settle(page)
      row.push(await differ(shown, await page.screenshot({ clip })))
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

/** a settled frame: a few frames at delta 0, so every hook has seen the new camera and the new level */
const settle = (page) => page.evaluate(() => window.__shots.step(5))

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
    await page.evaluate(() => window.__shots.freeze())
    const t = (await where(page, kind, found.pos)) ?? found
    const list = []
    const big = []
    const bearing = await bestBearing(page, t, kind, DISTS)
    for (const d of DISTS) {
      await page.evaluate(({ t, d, b }) => window.__shots.aim(t.pos, t.yaw, d, b), { t, d, b: bearing })
      for (const level of [0, 1, 2]) {
        await page.evaluate((l) => window.__shots.force(l), level)
        await settle(page)
        const got = await page.evaluate((n) => window.__pinataLod.list().find((l) => Math.hypot(l.pos[0] - n[0], l.pos[2] - n[2]) < 0.5), t.pos)
        if (!got || got.level !== level) console.log(`${name} ${d} m L${level}: drawn at level ${got?.level ?? 'not at all'}`)
        const file = `${root}/shots/${name}-d${d}-L${level}.png`
        await page.screenshot({ path: file, clip: { x: 640 - 160, y: 400 - 120, width: 320, height: 240 } })
        list.push(file)
        if (d >= 30) {
          const x3 = `${root}/shots/${name}-d${d}-L${level}-x3.png`
          await page.screenshot({ path: x3 + '.src.png', clip: { x: 640 - 50, y: 400 - 38, width: 100, height: 75 } })
          big.push([x3 + '.src.png', x3])
        }
      }
    }
    await page.evaluate(() => (window.__shots.force(null), window.__shots.thaw()))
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
    sheet(`${root}/sheets/lod-${name}.png`, 3, 640, list)
    if (x3.get(name)?.length) sheet(`${root}/sheets/lod-${name}-x3.png`, 3, 600, x3.get(name))
  }
}

/** the walk-away strip: the camera recedes 10 → 50 m in 1 m steps, the levels left to distance (force null) */
async function walk(page) {
  const targets = KINDS.flatMap((k) => (k === 'venado' ? [{ kind: k, sex: 'macho' }] : [{ kind: k, sex: null }]))
  for (const { kind, sex } of targets) {
    const t0 = await find(page, false, kind, sex)
    if (!t0) {
      console.log(`${kind}: not found for the walk (skipped)`)
      continue
    }
    await page.evaluate(() => (window.__shots.freeze(), window.__shots.force(null)))
    const files = []
    const levels = []
    const bearing = await bestBearing(page, (await where(page, kind, t0.pos)) ?? t0, kind, [20, 40])
    for (let d = 10; d <= 50; d++) {
      // (0.4 s of frames at 0.1 s: the flaps' fade runs its course and the piñata moves a step; it's found again each time)
      await page.evaluate(() => window.__shots.step(4, 0.1))
      const t = (await where(page, kind, t0.pos)) ?? t0
      await page.evaluate(({ t, d, b }) => window.__shots.aim(t.pos, t.yaw, d, b), { t, d, b: bearing })
      await settle(page)
      const got = await where(page, kind, t.pos)
      levels.push(got ? `${d}:${got.level}` : `${d}:-`)
      const file = `${root}/shots/walk-${kind}-${String(d).padStart(2, '0')}.png`
      await page.screenshot({ path: file, clip: { x: 640 - 90, y: 400 - 68, width: 180, height: 135 } })
      files.push(file)
    }
    console.log(`walk ${kind}: ${levels.join(' ')}`)
    await page.evaluate(() => window.__shots.thaw())
    sheet(`${root}/sheets/walk-${kind}.png`, 8, 360, files)
  }
}

/** 15 and 30 m on the phone: the follow camera is set after the gardener is put behind it */
async function phoneSet(page) {
  const targets = KINDS.flatMap((k) => (k === 'venado' ? [{ kind: k, sex: 'macho' }] : [{ kind: k, sex: null }]))
  for (const { kind, sex } of targets) {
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
      await page.evaluate(() => window.__shots.freeze())
      for (const level of [0, 1, 2]) {
        await page.evaluate((l) => window.__shots.force(l), level)
        await settle(page)
        await page.evaluate(({ t, d, b }) => (window.__shots.aim(t.pos, t.yaw, d, b), window.__shots.render()), { t: now, d, b: bearing })
        const file = `${root}/shots/phone-${kind}-d${d}-L${level}.png`
        await page.screenshot({ path: file, clip: { x: 196 - 100, y: 426 - 75, width: 200, height: 150 } })
        files.push(file)
      }
    }
    await page.evaluate(() => (window.__shots.force(null), window.__shots.thaw()))
    sheet(`${root}/sheets/phone-${kind}.png`, 3, 600, files)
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
