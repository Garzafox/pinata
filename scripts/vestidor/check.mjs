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
  const { BONES, Kit } = await load('/src/pinata/prototype/humano/body.ts')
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
  await check('skin: boots cover the leg (no leg skin below their top)', () => {
    const f = B.buildVestidor({ skin: { sleeve: null, legsFrom: 0.515, legsTo: 0.365 } })
    let lo = Infinity
    let inBand = 0
    for (const p of f.pieces) {
      const pos = p.geo.attributes.position
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i)
        lo = Math.min(lo, y)
        // arms and neck skin sit well above 0.6: only leg vertices land between the boot's top and the hem
        if (y > 0.335 && y < 0.545) inBand++
      }
    }
    // the skin runs on 0.03 inside the boot (Kit's COVERED), and no further down
    assert.ok(lo > 0.365 - 0.03 - 0.01, `leg skin reaches down to ${lo.toFixed(3)}`)
    assert.ok(inBand > 0, 'no bare leg between the boot and the hem')
  })
  await check('skin: shorts above the knee leave a bare thigh down to the knee', () => {
    const f = B.buildVestidor({ skin: { sleeve: null, legsFrom: 0.515, legsTo: 0.365 } })
    let thigh = 0
    // the band between the shin's round top (the knee, 0.42, + its radius 0.043) and the shorts' hem: only bare thigh
    // lands here (the hands hang well above it)
    for (const p of f.pieces) {
      const pos = p.geo.attributes.position
      for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 0.47 && pos.getY(i) < 0.51) thigh++
    }
    assert.ok(thigh > 0, 'no bare thigh under the shorts')
  })
  await check('bakers: vestidor is registered', async () => {
    const { bakers } = await load('/src/pinata/prototype/paper/bakers.ts')
    assert.equal(typeof bakers.vestidor.build, 'function')
  })
  await check('bones: a part with bones of its own emits them, its pieces skinned to them after BONES', async () => {
    const { meshOf } = await load('/src/pinata/prototype/humano/body.ts')
    const { ellipsoid } = await load('/src/pinata/prototype/paper/sdf.ts')
    const def = {
      key: 'test.flag',
      slot: 'extra',
      name: 'Bandera',
      from: 'test',
      colors: ['#000000', '#000000', '#000000'],
      tints: 1,
      bones: [{ def: { name: 'flag', parent: 'chest', pivot: [-0.1, 1.2, 0] }, move: () => [0, 0, 0] }],
      build(K) {
        K.rigid('flag', meshOf([ellipsoid('flag', [-0.15, 1.1, 0], [0.02, 0.1, 0.1], 0)], { h: 0.01 }), 'flag')
      },
    }
    const f = B.buildPart(def)
    assert.deepEqual(f.extraBones.map((b) => b.name), ['flag'])
    const idx = f.pieces.find((p) => p.key === 'flag').geo.attributes.skinIndex.array
    assert.ok([...idx].some((i) => i === BONES.length), 'nothing skinned to the part’s own bone')
    assert.ok(skinned(f))
  })
  await check('motion: axisAngle turns about the axis given, walkPhase follows the walk clip', async () => {
    const M = await load('/src/pinata/prototype/vestidor/motion.ts')
    const e = M.axisAngle([0, 0, 1], 0.5)
    assert.ok(Math.abs(e[0]) < 1e-9 && Math.abs(e[1]) < 1e-9 && Math.abs(e[2] - 0.5) < 1e-9, `got ${e}`)
    const x = M.axisAngle([1, 0, 0], -0.3)
    assert.ok(Math.abs(x[0] + 0.3) < 1e-9 && Math.abs(x[1]) < 1e-9 && Math.abs(x[2]) < 1e-9, `got ${x}`)
    // walkPose (../humano/pose.ts) swings through one stride in 1/0.9 s
    assert.ok(Math.abs(M.walkPhase(1 / 0.9) - 2 * Math.PI) < 1e-9)
    assert.deepEqual(M.REST, [0, 0, 0])
  })
  const { PARTS } = await load('/src/pinata/prototype/vestidor/parts/index.ts')
  const pieceKeys = (f) => [...new Set(f.pieces.map((p) => p.key))].sort()
  const EXPECT = {
    'pinatero.estrella': { slot: 'mask', keys: ['cone', 'olla', 'streamer'], fringes: ['chin', 'collar'] },
    'pinatero.camisa': { slot: 'top', keys: ['shirt', 'sleeve'] },
    'pinatero.pantalon': { slot: 'bottom', keys: ['pants'] },
    'pinatero.mandil': { slot: 'extra', keys: ['apron', 'ferrule', 'strings', 'tools'] },
    'pinatero.huaraches': { slot: 'shoes', keys: ['sole'] },
    'curandera.sol': { slot: 'mask', keys: ['hair', 'mask', 'moon', 'ribbon'] },
    'curandera.blusa': { slot: 'top', keys: ['blouse', 'sleeve'] },
    'curandera.enredo': { slot: 'bottom', keys: ['faja', 'skirt'], fringes: ['fajaEnds'] },
    'curandera.rebozo': { slot: 'extra', keys: ['rebozo'], fringes: ['rebozoEnds'] },
    'luchador.mascara': { slot: 'mask', keys: ['crest', 'face', 'mask'] },
    'luchador.camiseta': { slot: 'top', keys: ['sleeve', 'tee'] },
    'luchador.short': { slot: 'bottom', keys: ['shorts'] },
    'luchador.botas': { slot: 'shoes', keys: ['boot'] },
    'luchador.capa': { slot: 'extra', keys: ['cape', 'tie'] },
    'calavera.calavera': { slot: 'mask', keys: ['eye', 'flower', 'foil', 'hair', 'icingPink', 'icingTurq', 'leaf', 'mask', 'ribbon'], fringes: ['petals'] },
    'calavera.vestido': { slot: 'dress', keys: ['bodice', 'collar', 'sash', 'skirt', 'sleeve'] },
    'calavera.zapatos': { slot: 'shoes', keys: ['shoe'] },
    'alebrijero.alebrije': { slot: 'mask', keys: ['eye', 'fang', 'fin', 'horn', 'mask', 'rim', 'topper'] },
    'alebrijero.camisa': { slot: 'top', keys: ['shirt', 'sleeve'] },
    'alebrijero.pantalon': { slot: 'bottom', keys: ['pants'] },
    'viejito.viejito': { slot: 'mask', keys: ['brow', 'eye', 'hat', 'mask', 'ribbon', 'tooth'], fringes: ['hair'] },
    'viejito.calzon': { slot: 'bottom', keys: ['pants'] },
    'viejito.sarape': { slot: 'extra', keys: ['sarape'], fringes: ['sarapeEnds'] },
  }
  // every meshed geometry the parts build, with the box meshOf sampled for it (body.ts keeps it in userData.box): the
  // within check below reads these rather than meshing the parts a second time
  const meshed = []
  let building = ''
  const push = Kit.prototype.push
  Kit.prototype.push = function (key, geo) {
    if (geo.userData.box) meshed.push({ part: building, key, geo })
    return push.call(this, key, geo)
  }
  for (const [key, want] of Object.entries(EXPECT)) {
    await check(`part ${key}: builds its pieces, skinned`, () => {
      assert.equal(PARTS[key]?.slot, want.slot)
      building = key
      const f = B.buildVestidor({ part: key })
      assert.deepEqual(pieceKeys(f), want.keys)
      if (want.fringes) assert.deepEqual(f.fringes.map((x) => x.key).sort(), want.fringes)
      assert.ok(skinned(f))
    })
  }
  await check('within: the smaller sphere bounds the result and nothing is clipped', async () => {
    Kit.prototype.push = push
    const { within, rbox, meshBox } = await load('/src/pinata/prototype/humano/body.ts')
    const { ellipsoid } = await load('/src/pinata/prototype/paper/sdf.ts')
    // (a) the result lies inside both, so it takes the smaller sphere whichever side it is on, and the field is the same
    const big = ellipsoid('big', [0, 1, 0], [0.5, 0.9, 0.4], 0)
    const small = rbox('small', [0.1, 1, 0], [0.05, 0.05, 0.05], 0.01, 0)
    for (const [a, b, want] of [[big, small, small], [small, big, small]]) {
      const w = within(a, b)
      assert.equal(w.br, want.br)
      assert.deepEqual(w.bc, want.bc)
      assert.equal(w.name, a.name)
      for (const p of [[0.1, 1, 0], [0.12, 1.03, 0.01], [0.3, 1, 0], [0, 0.4, 0.1]]) assert.equal(w.dist(...p), Math.max(a.dist(...p), b.dist(...p)))
    }
    // (b) a region's sphere that doesn't hold what's inside it clips the cloth at the box: no vertex of any piece the
    // parts meshed lies within one cell of the faces of the box it was sampled over (a healthy mesh keeps 3 cells off)
    assert.ok(meshed.length > 0, 'the check saw no meshed piece')
    const clipped = []
    let checked = 0
    for (const { part, key, geo } of meshed) {
      const { lo, hi, h } = geo.userData.box
      const pos = geo.attributes.position
      let margin = Infinity
      for (let i = 0; i < pos.count; i++)
        for (let k = 0; k < 3; k++) margin = Math.min(margin, pos.array[i * 3 + k] - lo[k], hi[k] - pos.array[i * 3 + k])
      // a vertex a cell or more outside its box (a clipped mesh's edge cells reach half a cell out): the piece was moved
      // after it was meshed (a placed fang), so the box isn't its own now
      if (margin < -h) continue
      checked++
      if (margin < h) clipped.push(`${part} ${key} (${(margin / h).toFixed(2)} cells from the box)`)
    }
    assert.deepEqual(clipped, [])
    assert.ok(checked > meshed.length / 2, `only ${checked} of ${meshed.length} pieces still sit in their box`)
    // and meshOf's box follows it: the small region's own, not the ellipsoid's
    const box = meshBox([within(big, small)], 0.01)
    assert.ok(box.hi[0] - box.lo[0] < 0.3, `box ${(box.hi[0] - box.lo[0]).toFixed(2)} m wide`)
  })
  for (const [key, piece] of [['pinatero.camisa', 'shirt'], ['luchador.camiseta', 'tee'], ['alebrijero.camisa', 'shirt']])
    await check(`part ${key}: tucked in (nothing below the top hem)`, async () => {
      const { TOP_HEM_Y } = C
      const f = B.buildVestidor({ part: key })
      const pos = f.pieces.find((p) => p.key === piece).geo.attributes.position
      let lo = Infinity
      for (let i = 0; i < pos.count; i++) lo = Math.min(lo, pos.getY(i))
      assert.ok(lo >= TOP_HEM_Y - 0.03, `${piece} reaches down to ${lo.toFixed(3)}`)
    })
  // layering: extras (an apron, a rebozo) are grown from C.extraUnder(); every top and bottom must lie inside it where
  // an extra hangs in front (else a waistband or the faja pokes through the apron), and every extra's front outside it
  const FRONT = (x, y, z) => x > 0 && y > 0.53 && y < 1.14 && Math.abs(z) < 0.16
  /** the part's vertices in front where extras hang; `facing` keeps only those facing forward and ahead of the torso's
   *  inside (not side or back faces, nor cut faces buried in the body) */
  const vertices = function* (key, pieceKeys, facing = false) {
    for (const p of B.buildVestidor({ part: key }).pieces) {
      if (!pieceKeys.includes(p.key)) continue
      const pos = p.geo.attributes.position
      const nrm = p.geo.attributes.normal
      for (let i = 0; i < pos.count; i++) {
        const v = [pos.getX(i), pos.getY(i), pos.getZ(i)]
        if (FRONT(...v) && (!facing || (nrm.getX(i) > 0.3 && v[0] > 0.06))) yield v
      }
    }
  }
  const CLOTH = { 'pinatero.camisa': ['shirt'], 'pinatero.pantalon': ['pants'], 'curandera.blusa': ['blouse'], 'curandera.enredo': ['skirt', 'faja'], 'luchador.camiseta': ['tee'], 'luchador.short': ['shorts'], 'calavera.vestido': ['bodice', 'skirt', 'sash'], 'alebrijero.camisa': ['shirt'], 'alebrijero.pantalon': ['pants'], 'viejito.calzon': ['pants'] }
  for (const [key, pieces] of Object.entries(CLOTH))
    await check(`layers: ${key} lies inside what extras grow from`, () => {
      const under = C.extraUnder()
      let w = -Infinity
      for (const v of vertices(key, pieces)) w = Math.max(w, under.dist(...v))
      assert.ok(w <= 0, `pokes ${(w * 1000).toFixed(1)} mm out through an extra`)
    })
  for (const [key, pieces] of Object.entries({ 'pinatero.mandil': ['apron', 'strings'], 'curandera.rebozo': ['rebozo'], 'viejito.sarape': ['sarape'] }))
    await check(`layers: ${key}'s front sits outside what extras grow from`, () => {
      // seen from the front: the front-most forward-facing vertex in each 1 cm cell (its cut faces sink into the body
      // on purpose)
      const under = C.extraUnder()
      const front = new Map()
      const cellOf = (y, z) => `${y},${z}`
      for (const v of vertices(key, pieces, true)) {
        const cell = cellOf(Math.round(v[1] * 100), Math.round(v[2] * 100))
        if (!(front.get(cell)?.[0] >= v[0])) front.set(cell, v)
      }
      // inside the outline only (all eight neighbours there: where a strap leaves the bib, a cell with a free corner holds
      // whichever vertex the grid left on its slope): a rim's bevel runs down through the cloth's own thickness
      let w = -Infinity
      for (const v of front.values()) {
        const [y, z] = [Math.round(v[1] * 100), Math.round(v[2] * 100)]
        if ([[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]].every(([a, b]) => front.has(cellOf(y + a, z + b)))) w = Math.max(w, -under.dist(...v))
      }
      assert.ok(w <= 0.002, `sinks ${(w * 1000).toFixed(1)} mm under it`)
    })
  // clearing: a bottom or dress that carries pieces outside the shared outline, at the side or the back where the
  // layering checks above don't look (the faja's knot and tails at the hip, the sash's bow and tails at the back),
  // declares them (PartDef.clear), and an extra worn over it is built to go over them too (its Fit, build.ts's `over`).
  // The piece that carries them is checked whole: its band lies inside what extras grow from already, so every vertex
  // outside it is the knot's, the bow's or a tail's, and the check doesn't lean on the declaration it's testing.
  const CLEARS = { 'curandera.enredo': 'faja', 'calavera.vestido': 'sash' }
  await check('clear: the enredo and the dress declare what an extra must also go over, and nothing else does', () => {
    assert.deepEqual(Object.values(PARTS).filter((p) => p.clear).map((p) => p.key).sort(), Object.keys(CLEARS).sort())
  })
  for (const [key, piece] of Object.entries(CLEARS))
    await check(`clear: ${key}'s ${piece} (its knot or bow and tails) lies inside what an extra worn over it grows from`, () => {
      const under = C.fitOver(PARTS[key].clear).under(0)
      const pos = B.buildVestidor({ part: key }).pieces.find((p) => p.key === piece).geo.attributes.position
      let w = -Infinity
      let at
      for (let i = 0; i < pos.count; i++) {
        const v = [pos.getX(i), pos.getY(i), pos.getZ(i)]
        const d = under.dist(...v)
        if (d > w) (w = d), (at = v)
      }
      assert.ok(w <= 0, `stands ${(w * 1000).toFixed(1)} mm out at ${at.map((x) => x.toFixed(3))}`)
    })
  const { fieldOf, gradient } = await load('/src/pinata/prototype/paper/sdf.ts')
  for (const extra of Object.values(PARTS).filter((p) => p.slot === 'extra').map((p) => p.key))
    for (const lower of Object.keys(CLEARS))
      await check(`clear: ${extra} worn over ${lower} goes over its knot or bow, all round`, () => {
        // the extra's outer surface must lie outside the lower's clear parts as they're worn, all round. Its outer
        // surface: the vertices whose normal faces away from the body, along the outward normal of what the extra is
        // fitted over (within ~25°). That leaves out the faces that run from its outer surface down into the body (a
        // band's edges, a cut hem): a knot tied beside a band's edge goes under it through that face, which is how a
        // solid band draws something under it (the faja band itself goes under the sarape so)
        const clear = fieldOf(PARTS[lower].clear(0))
        const under = fieldOf([C.fitOver(PARTS[lower].clear).under(0)])
        let w = Infinity
        let at
        for (const p of B.buildVestidor({ part: extra, over: lower }).pieces) {
          const pos = p.geo.attributes.position
          const nrm = p.geo.attributes.normal
          for (let i = 0; i < pos.count; i++) {
            const v = [pos.getX(i), pos.getY(i), pos.getZ(i)]
            const d = clear(...v)
            if (d >= w) continue
            const g = gradient(under, ...v)
            if (nrm.getX(i) * g[0] + nrm.getY(i) * g[1] + nrm.getZ(i) * g[2] >= 0.9) (w = d), (at = v)
          }
        }
        assert.ok(w >= -0.002, `${(-w * 1000).toFixed(1)} mm of it pokes through at ${at.map((x) => x.toFixed(3))}`)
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
  await check('look pinatero.mandil: the pocket tools carry their colour and roughness per vertex, through a program the night patch also takes', async () => {
    const THREE = await import('three')
    const tools = B.buildVestidor({ part: 'pinatero.mandil' }).pieces.find((p) => p.key === 'tools').geo
    const { color, roughnessAt } = tools.attributes
    assert.ok(color && roughnessAt, 'the merged piece lost an attribute')
    assert.equal(color.count, roughnessAt.count)
    // the brush's wood comes first: its colour as the material would have made it (linear), and each tool's roughness
    const wood = new THREE.Color('#9a6a3c')
    assert.ok([wood.r, wood.g, wood.b].every((c, i) => Math.abs(c - color.array[i]) < 1e-6), 'the wood is not the material colour')
    assert.deepEqual([...new Set(roughnessAt.array)].map((r) => r.toFixed(1)).sort(), ['0.4', '0.6', '0.8'])
    const { mats } = LOOKS['pinatero.mandil'].paint(null, colorUniforms(PARTS['pinatero.mandil'].colors))
    const { withNoche } = await load('/src/pinata/prototype/parque/night/material.ts')
    const m = withNoche(mats.tools)
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }
    m.onBeforeCompile(shader, null)
    assert.match(shader.vertexShader, /vRough = roughnessAt/)
    assert.match(shader.fragmentShader, /roughnessFactor \*= vRough/)
    assert.ok('uNocheMap' in shader.uniforms, 'the night patch did not take')
    assert.equal(m.customProgramCacheKey(), 'vestidor-tools-noche')
  })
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
  await check('part curandera.sol: four named colours (clay, its paint, turquoise, ribbon)', () => {
    const sol = PARTS['curandera.sol']
    assert.equal(sol.tints, 4)
    assert.equal(sol.colors.length, 4)
    assert.deepEqual(sol.labels, ['barro', 'pintura', 'turquesa', 'listón'])
  })
  await check('outfit: a saved colour list of the wrong length for its part is dropped (the part wears its own)', () => {
    const o = O.normalize({ ...O.DEFAULT_OUTFIT, mask: 'curandera.sol', colors: { 'curandera.sol': ['#e8488a', '#33c7bd', '#1a120e'] } })
    assert.deepEqual(O.colorsOf(o, 'curandera.sol'), PARTS['curandera.sol'].colors)
  })
  await check('outfit: skin follows the top and the bottom', () => {
    const a = O.skinRequest({ ...O.DEFAULT_OUTFIT, top: 'pinatero.camisa', bottom: 'pinatero.pantalon' })
    assert.deepEqual(a, { sleeve: -0.12, legsFrom: 0.2, legsTo: null })
    const b = O.skinRequest({ ...O.DEFAULT_OUTFIT, top: 'curandera.blusa', bottom: 'curandera.enredo' })
    assert.deepEqual(b, { sleeve: 0.12, legsFrom: 0.34, legsTo: null })
  })
  await check('outfit: random outfits are always valid', () => {
    let seed = 1
    const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
    for (let i = 0; i < 50; i++) {
      const o = O.randomOutfit(rand)
      assert.deepEqual(O.normalize(o), o)
    }
  })
  await check('outfit: an extra is asked for fitted over a lower that declares what to clear, else shared', () => {
    const o = { ...O.DEFAULT_OUTFIT, extra: 'viejito.sarape' }
    assert.deepEqual(O.partRequest(o, 'viejito.sarape'), { part: 'viejito.sarape' })
    const enredo = { ...o, top: 'curandera.blusa', bottom: 'curandera.enredo' }
    assert.deepEqual(O.partRequest(enredo, 'viejito.sarape'), { part: 'viejito.sarape', over: 'curandera.enredo' })
    // only the extra: the bottom itself and the top are the same bake whatever is worn
    assert.deepEqual(O.partRequest(enredo, 'curandera.enredo'), { part: 'curandera.enredo' })
    assert.deepEqual(O.partRequest(enredo, 'curandera.blusa'), { part: 'curandera.blusa' })
    const dress = O.normalize({ ...o, dress: 'calavera.vestido' })
    assert.deepEqual(O.partRequest(dress, 'viejito.sarape'), { part: 'viejito.sarape', over: 'calavera.vestido' })
  })
  await check('outfit: load without storage gives the default', () => {
    assert.deepEqual(O.loadOutfit(), O.DEFAULT_OUTFIT)
  })
  await check('outfit: no shoes (descalzo) is allowed, and bare feet are skin', () => {
    const o = O.normalize({ ...O.DEFAULT_OUTFIT, shoes: null })
    assert.equal(o.shoes, null)
    assert.ok(!O.worn(o).includes(null))
    assert.equal(O.skinRequest(o).legsTo, null)
  })
  await check('part luchador.capa: rides a cape bone of its own, and moves back as the gardener walks', () => {
    const f = B.buildVestidor({ part: 'luchador.capa' })
    assert.deepEqual(f.extraBones.map((b) => b.name), ['cape'])
    const idx = f.pieces.find((p) => p.key === 'cape').geo.attributes.skinIndex.array
    assert.ok([...idx].includes(BONES.length))
    const move = PARTS['luchador.capa'].bones[0].move
    for (let t = 0; t < 2; t += 0.1) assert.ok(move(t, 'walk', 1)[2] < 0, 'the cape swung forward')
  })
  await check('outfit: the luchador boots cover the leg to their top', () => {
    const o = O.normalize({ ...O.DEFAULT_OUTFIT, bottom: 'luchador.short', shoes: 'luchador.botas' })
    assert.deepEqual(O.skinRequest(o), { sleeve: -0.12, legsFrom: 0.515, legsTo: 0.365 })
  })
  await check('part calavera.vestido: a dress, its skirt and sash on a skirt bone of their own', () => {
    const def = PARTS['calavera.vestido']
    assert.equal(def.slot, 'dress')
    const f = B.buildVestidor({ part: 'calavera.vestido' })
    assert.deepEqual(f.extraBones.map((b) => b.name), ['skirt'])
    for (const k of ['skirt', 'sash']) assert.ok([...f.pieces.find((p) => p.key === k).geo.attributes.skinIndex.array].includes(BONES.length), `${k} not on the skirt bone`)
    const o = O.normalize({ ...O.DEFAULT_OUTFIT, dress: 'calavera.vestido' })
    assert.equal(o.top, null)
    assert.deepEqual(O.skinRequest(o), { sleeve: 0.82, legsFrom: 0.108, legsTo: null })
  })
  await check('part viejito.viejito: six ribbon bones on the head, each ribbon on its own', () => {
    const f = B.buildVestidor({ part: 'viejito.viejito' })
    assert.equal(f.extraBones.length, 6)
    assert.ok(f.extraBones.every((b) => b.parent === 'head'))
    const idx = new Set(f.pieces.find((p) => p.key === 'ribbon').geo.attributes.skinIndex.array)
    for (let k = 0; k < 6; k++) assert.ok(idx.has(BONES.length + k), `nothing on ribbon${k}`)
  })
} finally {
  await server.close()
}
if (failed) process.exit(1)
