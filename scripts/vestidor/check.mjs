// PROTOTYPE tooling — Node checks for the Vestidor (docs/superpowers/plans/2026-09-26-vestidor-character-builder.md).
// Loads the TypeScript through Vite, as scripts/pinata/bake-static.mjs does, and asserts with node:assert.
// usage: node scripts/vestidor/check.mjs
import assert from 'node:assert/strict'
import { createServer } from 'vite'

const server = await createServer({ configFile: false, logLevel: 'warn', appType: 'custom', server: { middlewareMode: true, hmr: false } })
const load = (p) => server.ssrLoadModule(p)
let failed = 0
async function check(name, fn) {
  try {
    await fn()
    console.log('ok  ', name)
  } catch (e) {
    failed++
    console.log('FAIL', name, '\n    ', e.message)
  }
}

try {
  const C = await load('/src/pinata/prototype/vestidor/contract.ts')
  await check('contract: a top ends below the waistband, which ends above the top', () => {
    assert.ok(C.TOP_HEM_Y < C.WAIST_Y)
    assert.ok(C.WAIST_G > C.TOP_G_MAX)
    assert.ok(C.EXTRA_G > C.TOP_G_MAX)
  })
  await check('contract: the waistband and the envelopes are parts', () => {
    const band = C.waistband()
    assert.ok(band.length > 0 && band.every((p) => typeof p.dist === 'function'))
    // the envelope contains the body's hips: negative distance inside
    assert.ok(C.bottomEnvelope(0).dist(0, 0.7, 0) < 0)
    assert.ok(C.torsoUnion(0.02).dist(0, 1.05, 0) < 0)
  })
} finally {
  await server.close()
}
if (failed) process.exit(1)
