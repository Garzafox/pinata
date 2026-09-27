// PROTOTYPE tooling — Vestidor screenshots (docs/superpowers/plans/2026-09-26-vestidor-character-builder.md).
// Needs the dev server on :3003. usage:
//   node scripts/vestidor/shots.mjs <out-dir> default            the default outfit
//   node scripts/vestidor/shots.mjs <out-dir> combos             every mask × (top × bottom, or dress) × extra (shoes fixed)
//   node scripts/vestidor/shots.mjs <out-dir> originals          the Piñatero, the Curandera, the Luchador, the Calavera, the
//                                                                Alebrijero, the Viejito: the gente page and their outfit
//                                                                here, side by side, for before/after
// Exits 1 on any page error or console error.
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'

const BASE = process.env.PINATA_URL ?? 'http://localhost:3003'
const [out, mode = 'default'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] })
let errors = 0

const outfitUrl = (o) => `${BASE}/prototype/vestidor?shot=1&o=${encodeURIComponent(Buffer.from(JSON.stringify(o)).toString('base64'))}`
async function shoot(url, file) {
  const p = await browser.newPage({ viewport: { width: 700, height: 900 } })
  p.on('pageerror', (e) => (errors++, console.log(file, 'pageerror', e.message)))
  p.on('console', (m) => m.type() === 'error' && (errors++, console.log(file, 'console', m.text().slice(0, 300))))
  await p.goto(url)
  // every part is fetched from the bake endpoint; the first time each is built (seconds), then it's cached
  await p.waitForLoadState('networkidle', { timeout: 180000 })
  await p.waitForTimeout(1500)
  await p.screenshot({ path: `${out}/${file}.png` })
  await p.close()
  console.log('shot', file)
}

const PARTS = {
  mask: ['pinatero.estrella', 'curandera.sol', 'luchador.mascara', 'calavera.calavera', 'alebrijero.alebrije', 'viejito.viejito'],
  top: ['pinatero.camisa', 'curandera.blusa', 'luchador.camiseta', 'alebrijero.camisa'],
  bottom: ['pinatero.pantalon', 'curandera.enredo', 'luchador.short', 'alebrijero.pantalon', 'viejito.calzon'],
  dress: ['calavera.vestido'],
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
await browser.close()
if (errors) process.exit(1)
