// Walks the gardener through a building's interior on the edificios stage (?inside=1), for the building skill's
// interiors (src/pinata/prototype/edificios/interior). Needs the dev server (pnpm exec vite dev --port 3003) and Chrome.
//
//   node scripts/edificios/inside.mjs <b> <out.png> [&query] [step…]
//     &query: extra search params, e.g. '&speed=8' for 8× sprints, '&shell=1', '&t=21'
//     step: <key>:<ms> holds a key (w:2500, shift+w:1500, a:400), <key> taps it (e uses a spot, space jumps),
//           wait:<ms>, shot:<file.png> a screenshot mid-walk, tp:x,y,z teleports the gardener (window.__walk)
//   → walks from the interior's spawn (G first), prints the HUD's prompt and the gardener's position after every step
//     and the page's errors, and saves <out.png> at the end. A hot reload (another session's edit) turns walk mode off:
//     the step says so, and G is pressed again
import { chromium } from 'playwright-core'
import { setPriority } from 'node:os'
import { acquire } from '../pinata/slot.mjs'

const [b, out, ...rest] = process.argv.slice(2)
const query = rest.find((a) => a.startsWith('&')) ?? ''
const steps = rest.filter((a) => !a.startsWith('&'))
if (!b || !out) {
  console.log('usage: inside.mjs <building> <out.png> [w:2500 d:400 e shot:x.png …]')
  process.exit(1)
}
// one of a few machine-wide shoot slots (pinata/slot.mjs), at low priority (Chrome inherits it): parallel builders
// queue here instead of opening ten browsers at once
await acquire('shoot')
setPriority(10)
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
page.on('pageerror', (e) => console.log('pageerror:', e.message.slice(0, 300)))
page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning' || m.text().includes('[edificios walk]')) && console.log(`console.${m.type()}:`, m.text().slice(0, 300)))
await page.goto(`http://localhost:3003/prototype/edificios?b=${b}&inside=1${query}`)
await page.waitForTimeout(10000)
await page.keyboard.press('g')
await page.waitForTimeout(800)
const prompt = () => page.evaluate(() => document.querySelector('[class*="prompt"]')?.textContent ?? '')
const where = () => page.evaluate(() => window.__walk?.info?.().pos?.join(', ') ?? '?')
const walking = () => page.evaluate(() => [...document.querySelectorAll('button')].some((b) => b.textContent?.trim() === 'Walk' && b.getAttribute('aria-pressed') === 'true'))
for (const step of steps) {
  const [k, v] = step.split(':')
  if (!(await walking())) {
    console.log('(walk mode was off: a reload? G again)')
    await page.waitForTimeout(3000)
    await page.keyboard.press('g')
    await page.waitForTimeout(800)
  }
  if (k === 'wait') await page.waitForTimeout(Number(v))
  else if (k === 'tp') await page.evaluate((p) => window.__walk?.teleport(p[0], p[2], p[1]), v.split(',').map(Number))
  else if (k === 'shot') await page.screenshot({ path: v })
  else if (v) {
    const keys = k.split('+').map((x) => (x === 'shift' ? 'Shift' : x === 'space' ? ' ' : x))
    for (const x of keys) await page.keyboard.down(x)
    await page.waitForTimeout(Number(v))
    for (const x of keys.reverse()) await page.keyboard.up(x)
  } else await page.keyboard.press(k === 'space' ? 'Space' : k)
  await page.waitForTimeout(250)
  console.log(`${step} → at ${await where()} · prompt: ${await prompt()}`)
}
await page.screenshot({ path: out })
await browser.close()
