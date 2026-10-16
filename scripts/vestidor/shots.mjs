// PROTOTYPE tooling — Vestidor screenshots (docs/superpowers/plans/2026-09-26-vestidor-character-builder.md).
// Needs the dev server on :3003. usage:
//   node scripts/vestidor/shots.mjs <out-dir> default            the default outfit
//   node scripts/vestidor/shots.mjs <out-dir> combos             every mask × (top × bottom, or dress) × extra (shoes fixed)
//   node scripts/vestidor/shots.mjs <out-dir> originals          the Piñatero, the Curandera, the Luchador, the Calavera, the
//                                                                Alebrijero, the Viejito: the gente page and their outfit
//                                                                here, side by side, for before/after
//   node scripts/vestidor/shots.mjs <out-dir> walking            the parts with bones (the Luchador's cape, the Calavera's
//                                                                skirt and sash bow, the Viejito's hat ribbons and sarape),
//                                                                walking, three frames apart, plus the sash bow from the
//                                                                back with a second extra over the dress
//   node scripts/vestidor/shots.mjs <out-dir> sample             40 outfits from a seeded random over the new stock
//   node scripts/vestidor/shots.mjs <out-dir> cost                the default outfit and the heaviest one: the perf
//                                                                panel's triangles and draw calls
// Exits 1 on any page error or console error.
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { setPriority } from 'node:os'
import { acquire } from '../pinata/slot.mjs'

const BASE = process.env.PINATA_URL ?? 'http://localhost:3003'
const [out, mode = 'default'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
// one of a few machine-wide shoot slots (pinata/slot.mjs), at low priority (Chrome inherits it): parallel builders
// queue here instead of opening ten browsers at once
await acquire('shoot')
setPriority(10)
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] })
let errors = 0

const b64 = (o) => encodeURIComponent(Buffer.from(JSON.stringify(o)).toString('base64'))
const outfitUrl = (o) => `${BASE}/prototype/vestidor?shot=1&o=${b64(o)}`
const walkUrl = (o) => `${BASE}/prototype/vestidor?shot=1&walk=1&o=${b64(o)}`
// no ?shot=1: the interactive page, controls and perf toggle included (for the cost mode)
const liveUrl = (o) => (o ? `${BASE}/prototype/vestidor?o=${b64(o)}` : `${BASE}/prototype/vestidor`)

/** a page open on `url`, wired to fail the run on any page or console error */
async function openPage(url, label) {
  const p = await browser.newPage({ viewport: { width: 700, height: 900 } })
  p.on('pageerror', (e) => (errors++, console.log(label, 'pageerror', e.message)))
  p.on('console', (m) => m.type() === 'error' && (errors++, console.log(label, 'console', m.text().slice(0, 300))))
  await p.goto(url)
  // every part is fetched from the bake endpoint; the first time each is built (seconds), then it's cached
  await p.waitForLoadState('networkidle', { timeout: 180000 })
  // the outfit gate: Dressed swaps the whole outfit only once every part and the skin variant it needs have loaded
  await p.waitForTimeout(1500)
  return p
}
async function shoot(url, file) {
  const p = await openPage(url, file)
  await p.screenshot({ path: `${out}/${file}.png` })
  await p.close()
  console.log('shot', file)
}

/** three screenshots 0.25 s apart, so a cape, a swaying skirt or a bow's motion between frames is visible */
async function walkShots(url, key, { back = false } = {}) {
  const p = await openPage(url, key)
  if (back) {
    await orbitToBack(p)
    await p.waitForTimeout(300) // lets the controls' own frame catch up before the first shot
  }
  for (let i = 0; i < 3; i++) {
    await p.screenshot({ path: `${out}/${key}-walk-${i}.png` })
    if (i < 2) await p.waitForTimeout(250)
  }
  await p.close()
  console.log('shot', key, 'walk x3', back ? '(back)' : '')
}

/** drags the always-live OrbitControls half the canvas height sideways: by the controls' own formula (2π · Δx /
 *  clientHeight) that's a half turn round the target, putting the camera behind the figure */
async function orbitToBack(p) {
  const box = await p.locator('canvas').boundingBox()
  const cx = box.x + box.width / 2
  const cy = box.y + box.height / 2
  await p.mouse.move(cx, cy)
  await p.mouse.down()
  for (let i = 1; i <= 10; i++) await p.mouse.move(cx - (box.height / 2) * (i / 10), cy, { steps: 1 })
  await p.mouse.up()
}

const PARTS = {
  mask: ['pinatero.estrella', 'curandera.sol', 'luchador.mascara', 'calavera.calavera', 'alebrijero.alebrije', 'viejito.viejito'],
  top: ['pinatero.camisa', 'curandera.blusa', 'luchador.camiseta', 'alebrijero.camisa'],
  bottom: ['pinatero.pantalon', 'curandera.enredo', 'luchador.short', 'alebrijero.pantalon', 'viejito.calzon'],
  dress: ['calavera.vestido'],
  shoes: ['pinatero.huaraches', 'luchador.botas', 'calavera.zapatos'],
  extra: ['pinatero.mandil', 'curandera.rebozo', 'luchador.capa', 'viejito.sarape', null],
}
const base = { dress: null, shoes: 'pinatero.huaraches', colors: {}, body: 'average' }

if (mode === 'default') await shoot(`${BASE}/prototype/vestidor?shot=1`, 'default')
if (mode === 'combos')
  for (const mask of PARTS.mask)
    for (const top of PARTS.top)
      for (const bottom of PARTS.bottom)
        for (const extra of PARTS.extra) {
          const name = [mask, top, bottom, extra ?? 'none'].map((k) => k.split('.').pop()).join('-')
          await shoot(outfitUrl({ ...base, mask, top, bottom, extra }), name)
        }
if (mode === 'combos')
  for (const mask of PARTS.mask)
    for (const dress of PARTS.dress)
      for (const extra of PARTS.extra) {
        const name = [mask, dress, extra ?? 'none'].map((k) => k.split('.').pop()).join('-')
        await shoot(outfitUrl({ ...base, mask, top: null, bottom: null, dress, extra }), name)
      }
if (mode === 'barefoot') await shoot(outfitUrl({ ...base, mask: 'pinatero.estrella', top: 'pinatero.camisa', bottom: 'pinatero.pantalon', extra: null, shoes: null }), 'barefoot')
if (mode === 'originals') {
  await shoot(`${BASE}/prototype/gente?variant=pinatero&view=threequarter&freeze=1`, 'pinatero-before')
  await shoot(outfitUrl({ ...base, mask: 'pinatero.estrella', top: 'pinatero.camisa', bottom: 'pinatero.pantalon', extra: 'pinatero.mandil' }), 'pinatero-after')
  await shoot(`${BASE}/prototype/gente?variant=curandera&view=threequarter&freeze=1`, 'curandera-before')
  await shoot(outfitUrl({ ...base, mask: 'curandera.sol', top: 'curandera.blusa', bottom: 'curandera.enredo', extra: 'curandera.rebozo' }), 'curandera-after')
  await shoot(`${BASE}/prototype/gente?variant=luchador&view=threequarter&freeze=1`, 'luchador-before')
  await shoot(outfitUrl({ ...base, mask: 'luchador.mascara', top: 'luchador.camiseta', bottom: 'luchador.short', extra: 'luchador.capa', shoes: 'luchador.botas' }), 'luchador-after')
  await shoot(`${BASE}/prototype/gente?variant=calavera&view=threequarter&freeze=1`, 'calavera-before')
  await shoot(outfitUrl({ ...base, mask: 'calavera.calavera', top: null, bottom: null, dress: 'calavera.vestido', extra: null, shoes: 'calavera.zapatos' }), 'calavera-after')
  await shoot(`${BASE}/prototype/gente?variant=alebrijero&view=threequarter&freeze=1`, 'alebrijero-before')
  await shoot(outfitUrl({ ...base, mask: 'alebrijero.alebrije', top: 'alebrijero.camisa', bottom: 'alebrijero.pantalon', extra: null }), 'alebrijero-after')
  // his loose manta shirt stays out: the Curandera's white blouse stands in for it
  await shoot(`${BASE}/prototype/gente?variant=viejito&view=threequarter&freeze=1`, 'viejito-before')
  await shoot(outfitUrl({ ...base, mask: 'viejito.viejito', top: 'curandera.blusa', bottom: 'viejito.calzon', extra: 'viejito.sarape' }), 'viejito-after')
}
if (mode === 'walking') {
  await walkShots(walkUrl({ ...base, mask: 'luchador.mascara', top: 'luchador.camiseta', bottom: 'luchador.short', shoes: 'luchador.botas', extra: 'luchador.capa' }), 'luchador.capa')
  await walkShots(walkUrl({ ...base, mask: 'calavera.calavera', top: null, bottom: null, dress: 'calavera.vestido', shoes: 'calavera.zapatos', extra: null }), 'calavera.vestido')
  await walkShots(walkUrl({ ...base, mask: 'viejito.viejito', top: 'curandera.blusa', bottom: 'viejito.calzon', extra: 'viejito.sarape' }), 'viejito.viejito')
  // the sash bow's own known deferred question: does it ever poke through an extra worn over the dress while it sways?
  // seen from the back, with each of the two extras that clear it (the cape's shoulders are wide, the sarape hangs low)
  await walkShots(walkUrl({ ...base, mask: 'calavera.calavera', top: null, bottom: null, dress: 'calavera.vestido', shoes: 'calavera.zapatos', extra: 'luchador.capa' }), 'calavera.vestido-capa-back', { back: true })
  await walkShots(walkUrl({ ...base, mask: 'calavera.calavera', top: null, bottom: null, dress: 'calavera.vestido', shoes: 'calavera.zapatos', extra: 'viejito.sarape' }), 'calavera.vestido-sarape-back', { back: true })
}
if (mode === 'sample') {
  // a small, fast LCG (numerical recipes' constants): deterministic, so the sample is the same run to run
  let seed = 20260926
  const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)
  const pick = (list) => list[Math.floor(rand() * list.length)]
  const extras = PARTS.extra.filter((e) => e !== null)
  for (let i = 0; i < 40; i++) {
    const dress = rand() < 0.3 ? pick(PARTS.dress) : null
    const mask = pick(PARTS.mask)
    const top = dress ? null : pick(PARTS.top)
    const bottom = dress ? null : pick(PARTS.bottom)
    const shoes = rand() < 0.15 ? null : pick(PARTS.shoes)
    const extra = rand() < 0.25 ? null : pick(extras)
    const o = { ...base, mask, top, bottom, dress, shoes, extra }
    const parts = [mask, top, bottom, dress, shoes ?? 'descalzo', extra ?? 'sin-encima'].filter(Boolean).map((k) => k.split('.').pop())
    await shoot(outfitUrl(o), `sample-${String(i).padStart(2, '0')}-${parts.join('-')}`)
  }
}
if (mode === 'cost') {
  async function cost(o, label) {
    const p = await openPage(liveUrl(o), label)
    await p.keyboard.press('p')
    await p.waitForTimeout(2000)
    const lines = (await p.locator('[aria-label="Performance"]').innerText()).split('\n').map((l) => l.trim()).filter(Boolean)
    const after = (want) => lines[lines.indexOf(want) + 1]
    console.log('cost', label, '— triangles:', after('triangles'), '· draw calls:', after('draw calls'))
    await p.close()
  }
  await cost(null, 'default')
  // about the most pieces an outfit can wear: the Calavera's skull (nine keys and a fringe, the most of any mask), her
  // dress (five), the boots, and the mandil (six keys, the most of any extra) fitted over the dress
  await cost({ ...base, mask: 'calavera.calavera', top: null, bottom: null, dress: 'calavera.vestido', shoes: 'luchador.botas', extra: 'pinatero.mandil' }, 'heaviest')
}
await browser.close()
if (errors) process.exit(1)
