// Walks the gardener into a landmark's interior in the park (/prototype/parque), for the building skill's interiors
// (src/pinata/prototype/edificios/interior, docs/pinata-buildings.md §3.9). Needs the dev server (pnpm exec vite dev
// --port 3003) and Chrome. Coordinates are the building's own frame (its info.ts ORIGIN; ground y 0), like the
// interior's parts.
//
//   node scripts/edificios/park-inside.mjs <b> <out.png> [&query] [step…]
//     step: spawn[:out]   stands the gardener at the interior's spawn (facing in, or out)
//           at:x,z[,yaw]  stands the gardener there (the park's ground or, in the zone, the walker's floor near y 0)
//           tp:x,y,z      the same at a height (inside the zone only: a deeper floor)
//           go:x,z[,ms]   walks the gardener to that point as a tap would (its goal), up to ms (default 8000)
//           <key>:<ms> holds keys (w:2000, shift+w:1500), <key> taps one (e uses a spot, space jumps),
//           wait:<ms>, shot:<file.png>, cam:cx,cy,cz,tx,ty,tz places the camera (building frame), in fly mode (F),
//           which the next walking step leaves
//   → after each step: the gardener (building frame), whether the zone's walker has it, whether the camera is in a
//     room (the exterior cut away), the interior's state, and the HUD's prompts; the page's errors
import { chromium } from 'playwright-core'
import { setPriority } from 'node:os'
import { acquire } from '../pinata/slot.mjs'

const [b, out, ...rest] = process.argv.slice(2)
if (!b || !out) {
  console.log('usage: park-inside.mjs <building> <out.png> [&query] [at:x,z w:2000 e shot:x.png …]')
  process.exit(1)
}
const query = rest.find((a) => a.startsWith('&')) ?? ''
const steps = rest.filter((a) => !a.startsWith('&'))
// one of a few machine-wide shoot slots (pinata/slot.mjs), at low priority (Chrome inherits it): parallel builders
// queue here instead of opening ten browsers at once
await acquire('shoot')
setPriority(10)
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
page.on('pageerror', (e) => console.log('pageerror:', e.message.slice(0, 300)))
page.on('console', (m) => (m.type() === 'error' || /\[landmark|\[zone|interior/.test(m.text())) && console.log(`console.${m.type()}:`, m.text().slice(0, 300)))
await page.goto(`http://localhost:3003/prototype/parque?${query.slice(1)}`)
await page.waitForFunction(() => window.__park && window.__gardener && window.__jardin && window.__landmarks, null, { timeout: 180000 })
await page.waitForTimeout(6000)
await page.keyboard.press('p')
// (the landmark's near version and its interior built before the first step)
await page
  .waitForFunction((b) => {
    const st = window.__landmarks[b]?.state()
    return st && st.near && (!st.interior || st.interior.built)
  }, b, { timeout: 60000 })
  .catch(() => console.log('(the landmark or its interior is not built yet: its near range is 250 m, the interior 160 m)'))
const origin = await page.evaluate((b) => window.__landmarks[b]?.state().origin, b)
if (!origin) {
  console.log(`no landmark ${b} in the park`)
  process.exit(1)
}
console.log(`${b} stands at ${origin.map((v) => v.toFixed(1)).join(', ')}`)
const report = () =>
  page.evaluate(
    ([b, o]) => {
      const g = window.__gardener.pos
      const z = window.__zones?.[b]?.zone ?? Object.values(window.__zones ?? {}).find((q) => q.zone.key === b)?.zone
      const st = window.__landmarks[b].state()
      const prompts = [...document.querySelectorAll('[class*="where"], [class*="prompt"]')].map((e) => e.textContent).filter(Boolean)
      return `at ${(g.x - o[0]).toFixed(2)}, ${(g.y - o[1]).toFixed(2)}, ${(g.z - o[2]).toFixed(2)} · walker ${z?.inside ? 'has it' : z?.ready ? 'ready' : 'not ready'} · camera in a room ${st.interior?.cameraInside ?? '-'} · interior ${st.interior?.built ? `${st.interior.triangles} tris` : 'not built'} · ${prompts.join(' | ')}`
    },
    [b, origin],
  )
let flying = false
for (const step of steps) {
  const [k, v] = step.split(':')
  if (k === 'wait') await page.waitForTimeout(Number(v))
  else if (k === 'shot') await page.screenshot({ path: v })
  else if (k === 'go') {
    if (flying) {
      await page.keyboard.press('f')
      flying = false
      await page.waitForTimeout(800)
    }
    const [x, z, ms = 8000] = v.split(',').map(Number)
    const t0 = Date.now()
    await page.evaluate(([o, x, z]) => void (window.__gardener.goal = window.__gardener.pos.clone().set(x + o[0], window.__gardener.pos.y, z + o[2])), [origin, x, z])
    while (Date.now() - t0 < ms) {
      await page.waitForTimeout(250)
      const d = await page.evaluate(([o, x, z]) => Math.hypot(window.__gardener.pos.x - o[0] - x, window.__gardener.pos.z - o[2] - z), [origin, x, z])
      if (d < 0.6) break
    }
  }
  else if (k === 'at' || k === 'tp' || k === 'spawn') {
    const sp = k === 'spawn' ? await page.evaluate((b) => window.__landmarks[b].state().interior?.spawn, b) : null
    const n = sp ? [...sp.at, sp.yaw + (v === 'out' ? Math.PI : 0)] : v.split(',').map(Number)
    const [x, y, z, yaw] = k === 'at' ? [n[0], 0, n[1], n[2]] : n
    await page.evaluate(
      ([b, o, x, y, z, yaw]) => {
        const g = window.__gardener
        const zone = window.__zones?.[b]?.zone ?? Object.values(window.__zones ?? {}).find((q) => q.zone.key === b)?.zone
        if (zone?.inside) {
          zone.walker.place(x, y, z)
          zone.local.pos.set(x, zone.walker.feet ?? y, z)
          if (yaw !== undefined) zone.walker.yaw = zone.local.yaw = yaw
        } else {
          g.pos.set(x + o[0], y + o[1], z + o[2])
          g.goal = null
        }
        if (yaw !== undefined) g.yaw = yaw
      },
      [b, origin, x, y, z, yaw],
    )
    await page.waitForTimeout(1500)
  } else if (k === 'cam') {
    const [cx, cy, cz, tx, ty, tz] = v.split(',').map(Number)
    if (!flying) {
      await page.keyboard.press('f')
      flying = true
      await page.waitForTimeout(800)
    }
    await page.evaluate(
      ([o, c, t]) => {
        const s = window.__jardin.getState ? window.__jardin.getState() : window.__jardin
        s.controls.minDistance = 0.1
        s.camera.position.set(c[0] + o[0], c[1] + o[1], c[2] + o[2])
        s.controls.target.set(t[0] + o[0], t[1] + o[1], t[2] + o[2])
        s.controls.update()
      },
      [origin, [cx, cy, cz], [tx, ty, tz]],
    )
    await page.waitForTimeout(1200)
  } else if (v) {
    if (flying) {
      await page.keyboard.press('f')
      flying = false
      await page.waitForTimeout(800)
    }
    const keys = k.split('+').map((x) => (x === 'shift' ? 'Shift' : x === 'space' ? ' ' : x))
    for (const x of keys) await page.keyboard.down(x)
    await page.waitForTimeout(Number(v))
    for (const x of keys.reverse()) await page.keyboard.up(x)
  } else await page.keyboard.press(k === 'space' ? 'Space' : k)
  await page.waitForTimeout(300)
  console.log(`${step} → ${await report()}`)
}
await page.screenshot({ path: out })
await browser.close()
