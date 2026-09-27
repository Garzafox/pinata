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
  const B = await load('/src/pinata/prototype/vestidor/build.ts')
  const { BONES } = await load('/src/pinata/prototype/humano/body.ts')
  const skinned = (frag) =>
    frag.pieces.every((p) => {
      const idx = p.geo.attributes.skinIndex?.array
      return idx && idx.every((i) => i < BONES.length + frag.extraBones.length)
    })
  await check('skin: short sleeves and calf hems build, skinned to the body', () => {
    const f = B.buildVestidor({ skin: { sleeve: -0.12, legsFrom: 0.2 } })
    assert.deepEqual([...new Set(f.pieces.map((p) => p.key))], ['skin'])
    assert.ok(skinned(f))
  })
  await check('skin: longer sleeves leave less bare arm', () => {
    const tris = (f) => f.pieces.reduce((n, p) => n + p.geo.index.count / 3, 0)
    const short = B.buildVestidor({ skin: { sleeve: -0.12, legsFrom: 0.34 } })
    const elbow = B.buildVestidor({ skin: { sleeve: 0.12, legsFrom: 0.34 } })
    assert.ok(tris(elbow) < tris(short))
  })
  await check('bakers: vestidor is registered', async () => {
    const { bakers } = await load('/src/pinata/prototype/paper/bakers.ts')
    assert.equal(typeof bakers.vestidor.build, 'function')
  })
  const { PARTS } = await load('/src/pinata/prototype/vestidor/parts/index.ts')
  const pieceKeys = (f) => [...new Set(f.pieces.map((p) => p.key))].sort()
  const EXPECT = {
    'pinatero.estrella': { slot: 'mask', keys: ['cone', 'olla', 'streamer'], fringes: ['chin', 'collar'] },
    'pinatero.camisa': { slot: 'top', keys: ['shirt', 'sleeve'] },
    'pinatero.pantalon': { slot: 'bottom', keys: ['pants'] },
    'pinatero.mandil': { slot: 'extra', keys: ['apron', 'bristle', 'ferrule', 'scissors', 'strings', 'wood'] },
    'pinatero.huaraches': { slot: 'shoes', keys: ['sole'] },
    'curandera.sol': { slot: 'mask', keys: ['hair', 'mask', 'moon', 'ribbon'] },
    'curandera.blusa': { slot: 'top', keys: ['blouse', 'sleeve'] },
    'curandera.enredo': { slot: 'bottom', keys: ['faja', 'skirt'], fringes: ['fajaEnds'] },
    'curandera.rebozo': { slot: 'extra', keys: ['rebozo'], fringes: ['rebozoEnds'] },
  }
  for (const [key, want] of Object.entries(EXPECT)) {
    await check(`part ${key}: builds its pieces, skinned`, () => {
      assert.equal(PARTS[key]?.slot, want.slot)
      const f = B.buildVestidor({ part: key })
      assert.deepEqual(pieceKeys(f), want.keys)
      if (want.fringes) assert.deepEqual(f.fringes.map((x) => x.key).sort(), want.fringes)
      assert.ok(skinned(f))
    })
  }
  await check('part pinatero.camisa: tucked in (nothing below the top hem)', async () => {
    const { TOP_HEM_Y } = C
    const f = B.buildVestidor({ part: 'pinatero.camisa' })
    const shirt = f.pieces.find((p) => p.key === 'shirt').geo.attributes.position
    let lo = Infinity
    for (let i = 0; i < shirt.count; i++) lo = Math.min(lo, shirt.getY(i))
    assert.ok(lo >= TOP_HEM_Y - 0.03, `shirt reaches down to ${lo.toFixed(3)}`)
  })
  const { LOOKS } = await load('/src/pinata/prototype/vestidor/paint/index.ts')
  const { colorUniforms } = await load('/src/pinata/prototype/vestidor/paint/colors.ts')
  for (const key of Object.keys(PARTS)) {
    await check(`look ${key}: a material for every piece, colour uniforms in its shaders`, () => {
      const look = LOOKS[key]
      assert.ok(look, 'no look')
      const f = B.buildVestidor({ part: key })
      const { mats } = look.paint(null, colorUniforms(PARTS[key].colors))
      for (const k of pieceKeys(f)) assert.ok(mats[k], `no material for piece ${k}`)
    })
  }
  await check('paint: every replaced literal is really in its spec (no silent no-op)', async () => {
    const { REPLACED } = await load('/src/pinata/prototype/vestidor/paint/colors.ts')
    // withColors records a miss here instead of throwing, so this reports them all
    assert.deepEqual(REPLACED.misses, [])
  })
  await check('paint: every part swaps in exactly as many colours as it declares (PartDef.tints), not fewer', async () => {
    const { SWAPPED } = await load('/src/pinata/prototype/vestidor/paint/colors.ts')
    for (const [key, def] of Object.entries(PARTS)) {
      const look = LOOKS[key]
      const before = SWAPPED.length
      look.paint(null, colorUniforms(def.colors))
      const used = new Set(SWAPPED.slice(before).map((x) => x.uniform))
      assert.equal(used.size, def.tints, `${key}: tints=${def.tints} but swapped ${used.size} (${[...used].join(', ') || 'none'})`)
    }
  })
  const O = await load('/src/pinata/prototype/vestidor/outfit.ts')
  await check('outfit: the default wears one part per slot it fills, all real parts', () => {
    const o = O.DEFAULT_OUTFIT
    for (const k of O.worn(o)) assert.ok(PARTS[k], `no part ${k}`)
    assert.equal(o.dress, null)
  })
  await check('outfit: normalize fixes unknown parts and a dress with a top', () => {
    const o = O.normalize({ ...O.DEFAULT_OUTFIT, mask: 'nope', dress: 'pinatero.camisa' })
    assert.equal(o.mask, O.DEFAULT_OUTFIT.mask)
    // a top in the dress slot isn't a dress: dropped
    assert.equal(o.dress, null)
    assert.ok(o.top)
  })
  await check('outfit: normalize accepts junk', () => {
    assert.deepEqual(O.normalize(null), O.DEFAULT_OUTFIT)
    assert.deepEqual(O.normalize('x'), O.DEFAULT_OUTFIT)
  })
  await check('outfit: decodeOutfit falls back on bad base64 or bad JSON, never throws (?o= from the URL)', () => {
    assert.deepEqual(O.decodeOutfit('%%bad'), O.loadOutfit())
    assert.deepEqual(O.decodeOutfit(btoa('{oops')), O.loadOutfit())
    // a well-formed outfit still round-trips
    assert.deepEqual(O.decodeOutfit(btoa(JSON.stringify(O.DEFAULT_OUTFIT))), O.DEFAULT_OUTFIT)
  })
  await check('outfit: skin follows the top and the bottom', () => {
    const a = O.skinRequest({ ...O.DEFAULT_OUTFIT, top: 'pinatero.camisa', bottom: 'pinatero.pantalon' })
    assert.deepEqual(a, { sleeve: -0.12, legsFrom: 0.2 })
    const b = O.skinRequest({ ...O.DEFAULT_OUTFIT, top: 'curandera.blusa', bottom: 'curandera.enredo' })
    assert.deepEqual(b, { sleeve: 0.12, legsFrom: 0.34 })
  })
  await check('outfit: random outfits are always valid', () => {
    let seed = 1
    const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
    for (let i = 0; i < 50; i++) {
      const o = O.randomOutfit(rand)
      assert.deepEqual(O.normalize(o), o)
    }
  })
  await check('outfit: load without storage gives the default', () => {
    assert.deepEqual(O.loadOutfit(), O.DEFAULT_OUTFIT)
  })
} finally {
  await server.close()
}
if (failed) process.exit(1)
