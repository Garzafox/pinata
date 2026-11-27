// Screenshots of a building on the edificios stage (/prototype/edificios), for the building skill (docs/pinata-buildings.md).
// Needs the dev server (pnpm exec vite dev --port 3003) and system Chrome.
//
//   node scripts/edificios/shot.mjs views   <b> <variant> <outPrefix> [query]
//        → <outPrefix>-close/-mid/-far/-drone.png (the stage's views 1–4); prints the HUD and page errors
//   node scripts/edificios/shot.mjs cam     <b> <variant> <out.png> cx cy cz tx ty tz [fov] [query]
//        → one shot from a camera placed at (cx, cy, cz) looking at (tx, ty, tz)
//   node scripts/edificios/shot.mjs flicker <b> <variant> <outPrefix> cx cy cz tx ty tz [fov] [query]
//        → 3 frames nudged a little each, cropped to the middle: they must match (anything that changes is z-fighting)
// query: extra search params, e.g. '&t=22&look=photo' for night.
import { chromium } from 'playwright-core'
import { setPriority } from 'node:os'
import { acquire } from '../pinata/slot.mjs'

const [mode, b, variant, out, ...rest] = process.argv.slice(2)
if (!['views', 'cam', 'flicker'].includes(mode) || !out) {
  console.log('usage: shot.mjs views|cam|flicker <building> <variant> <out> [camera…] [query]')
  process.exit(1)
}
const nums = rest.filter((a) => !a.startsWith('&')).map(Number)
const query = rest.find((a) => a.startsWith('&')) ?? ''

// one of a few machine-wide shoot slots (pinata/slot.mjs), at low priority (Chrome inherits it): parallel builders
// queue here instead of opening ten browsers at once
await acquire('shoot')
setPriority(10)
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
page.on('console', (m) => m.type() === 'error' && console.log('console:', m.text().slice(0, 300)))
page.on('pageerror', (e) => console.log('pageerror:', e.message.slice(0, 300)))
await page.goto(`http://localhost:3003/prototype/edificios?b=${b}&variant=${variant}${query}`)
await page.waitForTimeout(10000)

/** places the camera (window.__jardin holds the R3F state) */
const place = (cam, target, fov) =>
  page.evaluate(
    ([cam, target, fov]) => {
      const s = window.__jardin.getState ? window.__jardin.getState() : window.__jardin
      if (fov) {
        s.camera.fov = fov
        s.camera.updateProjectionMatrix()
      }
      s.camera.position.set(...cam)
      s.controls.target.set(...target)
      s.controls.update()
    },
    [cam, target, fov],
  )

if (mode === 'views') {
  for (const [k, name] of [['1', 'close'], ['2', 'mid'], ['3', 'far'], ['4', 'drone']]) {
    await page.keyboard.press(k)
    await page.waitForTimeout(1500)
    await page.screenshot({ path: `${out}-${name}.png` })
  }
  console.log(await page.evaluate(() => document.querySelector('[class*="hud"]')?.innerText))
} else {
  const [cx, cy, cz, tx, ty, tz, fov = 0] = nums
  if (mode === 'cam') {
    await place([cx, cy, cz], [tx, ty, tz], fov)
    await page.waitForTimeout(1500)
    await page.screenshot({ path: out })
  } else {
    for (let k = 0; k < 3; k++) {
      await place([cx + k * 0.7, cy + k * 0.3, cz], [tx, ty, tz], fov || 5)
      await page.waitForTimeout(1200)
      await page.screenshot({ path: `${out}-${k}.png`, clip: { x: 340, y: 150, width: 600, height: 500 } })
    }
  }
}
await browser.close()
