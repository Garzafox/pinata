// PROTOTYPE tooling — checks for Parque Fundidora (docs/superpowers/plans/2026-09-26-fundidora-park.md): unit tests of
// the pure modules, then checks of the generated data against the research. Loads the TypeScript through Vite, as
// scripts/vestidor/check.mjs does, and asserts with node:assert.
// usage: node scripts/parque/check.mjs
import assert from 'node:assert/strict'
import fs from 'node:fs'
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
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a.toFixed(2)} vs ${b} (± ${tol})`)

try {
  // ── geo.ts ──────────────────────────────────────────────────────────────────────────────────────────────────────
  const G = await load('/src/pinata/prototype/parque/geo.ts')
  await check('geo: a thousandth of a degree north is ~110.8 m, and north is −z', () => {
    const p = G.projector({ lat: 25.676, lon: -100.283 })
    const [x, z] = p(25.677, -100.283)
    near(x, 0, 1e-6, 'x')
    near(z, -110.78, 0.05, 'z')
    near(p(25.676, -100.282)[0], 100.39, 0.05, 'east')
  })
  await check('geo: unprojector undoes projector', () => {
    const o = { lat: 25.676, lon: -100.283 }
    const ll = G.unprojector(o)(...G.projector(o)(25.6801, -100.2799))
    near(ll.lat, 25.6801, 1e-9, 'lat')
    near(ll.lon, -100.2799, 1e-9, 'lon')
  })
  const square = [[0, 0], [10, 0], [10, 10], [0, 10]]
  await check('geo: area, centroid, inside, bbox of a square', () => {
    near(G.area(square), 100, 1e-9, 'area')
    assert.deepEqual(G.centroid(square), [5, 5])
    assert.ok(G.inside([5, 5], square) && !G.inside([11, 5], square))
    assert.deepEqual(G.bbox(square), { x0: 0, z0: 0, x1: 10, z1: 10 })
  })
  await check('geo: simplify drops a point on the line, keeps a corner', () => {
    assert.deepEqual(G.simplify([[0, 0], [5, 0.01], [10, 0], [10, 10]], 0.5), [[0, 0], [10, 0], [10, 10]])
  })
  await check('geo: clipHalfPlane keeps x ≥ 4 of the square (60 m²), clipRect to a smaller box', () => {
    near(G.area(G.clipHalfPlane(square, [1, 0], 4)), 60, 1e-9, 'half')
    near(G.area(G.clipRect(square, { x0: 2, z0: 2, x1: 6, z1: 5 })), 12, 1e-9, 'rect')
  })
  await check('geo: clipLine keeps the run inside', () => {
    const line = Array.from({ length: 21 }, (_, i) => [i - 5, 5])
    const runs = G.clipLine(line, (p) => G.inside(p, square))
    assert.equal(runs.length, 1)
    near(runs[0][0][0], 0, 1, 'start')
    near(runs[0].at(-1)[0], 10, 1, 'end')
  })
  await check('geo: joinRings joins two halves of a square, either way round', () => {
    const rings = G.joinRings([[[0, 0], [10, 0], [10, 10]], [[0, 0], [0, 10], [10, 10]]])
    assert.equal(rings.length, 1)
    near(G.area(rings[0]), 100, 1e-9, 'area')
  })
  await check('geo: poisson keeps its distance, only where accepted, the same each time', () => {
    const rect = { x0: 0, z0: 0, x1: 100, z1: 100 }
    const run = () => G.poisson(rect, 5, (p) => p[0] < 50, G.rng(3))
    const pts = run()
    assert.ok(pts.length > 40, `${pts.length} points`)
    assert.ok(pts.every((p) => p[0] < 50))
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) assert.ok(Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]) >= 5 - 1e-9)
    assert.deepEqual(run(), pts)
  })
  await check('geo: SegmentIndex and RingIndex answer near and inside', () => {
    const s = new G.SegmentIndex()
    s.addLine([[0, 0], [100, 0]], 2)
    assert.ok(s.near([50, 1.5]) && !s.near([50, 3]))
    const r = new G.RingIndex()
    r.add(square)
    assert.ok(r.hit([5, 5]) && !r.hit([15, 5]))
  })
  // ── frame.ts ────────────────────────────────────────────────────────────────────────────────────────────────────
  const F = await load('/scripts/parque/frame.ts')
  const osm = JSON.parse(fs.readFileSync('docs/reference/places/fundidora/osm.json', 'utf8'))
  const frame = F.horno3Frame(osm)
  await check('frame: Horno 3 is where the research puts it, the fence is ~108 ha', () => {
    near(frame.origin.lat, 25.67637, 0.0001, 'lat')
    near(frame.origin.lon, -100.28281, 0.0001, 'lon')
    near(G.area(F.fenceRing(osm, frame.project)) / 1e4, 108, 5, 'fence ha')
  })
  // ── cover.ts ────────────────────────────────────────────────────────────────────────────────────────────────────
  const C = await load('/scripts/parque/cover.ts')
  await check('cover: the meadow falls in Esri tile 58047, 111711 at zoom 18', () => {
    const [x, y] = C.lonLatToPixel(25.6813, -100.2845)
    assert.deepEqual([Math.floor(x / 256), Math.floor(y / 256)], [58047, 111711])
  })
  await check('cover: tan grass is dry, green is lawn, dark green is canopy, white and grey are paved', () => {
    assert.equal(C.classify(176, 160, 120), C.COVER.dry)
    assert.equal(C.classify(110, 140, 80), C.COVER.lawn)
    assert.equal(C.classify(40, 60, 35), C.COVER.canopy)
    assert.equal(C.classify(225, 222, 215), C.COVER.paved)
    assert.equal(C.classify(120, 120, 118), C.COVER.paved)
  })
  await check('cover: the majority filter drops a speck and keeps a block', () => {
    const w = 7
    const g = new Uint8Array(w * w)
    g[3 * w + 3] = 2 // a lone speck
    for (let j = 0; j < 3; j++) for (let i = 4; i < 7; i++) g[j * w + i] = 1 // a 3 × 3 block
    const m = C.majority(g, w, w)
    assert.equal(m[3 * w + 3], 0)
    assert.equal(m[1 * w + 5], 1)
  })
  // ── the traced cover ────────────────────────────────────────────────────────────────────────────────────────────
  const { PNG } = (await import('pngjs')).default
  const readCover = (png, rect) => {
    const img = PNG.sync.read(fs.readFileSync(png))
    const cell = 2
    const cls = (x, z) => {
      const i = Math.floor((x - rect.x0) / cell)
      const j = Math.floor((z - rect.z0) / cell)
      if (i < 0 || j < 0 || i >= img.width || j >= img.height) return -1
      return Math.round(img.data[(j * img.width + i) * 4] / C.COVER_STEP)
    }
    // the share of cells within r of (x, z) whose class is in `classes`
    const share = (classes, x, z, r) => {
      let n = 0
      let hit = 0
      for (let dz = -r; dz <= r; dz += 2)
        for (let dx = -r; dx <= r; dx += 2) {
          if (dx * dx + dz * dz > r * r) continue
          n++
          if (classes.includes(cls(x + dx, z + dz))) hit++
        }
      return hit / n
    }
    // the share of cells whose centre falls inside any of `rings`, pooled (not averaged per ring), whose class is in `classes`
    const pooled = (rings, classes) => {
      let n = 0
      let hit = 0
      for (const ring of rings) {
        const b = G.bbox(ring)
        const i0 = Math.floor((b.x0 - rect.x0) / cell)
        const i1 = Math.ceil((b.x1 - rect.x0) / cell)
        const j0 = Math.floor((b.z0 - rect.z0) / cell)
        const j1 = Math.ceil((b.z1 - rect.z0) / cell)
        for (let j = j0; j <= j1; j++)
          for (let i = i0; i <= i1; i++) {
            const x = rect.x0 + (i + 0.5) * cell
            const z = rect.z0 + (j + 0.5) * cell
            if (!G.inside([x, z], ring)) continue
            n++
            if (classes.includes(cls(x, z))) hit++
          }
      }
      return hit / n
    }
    return { img, cls, share, pooled }
  }
  if (fs.existsSync('src/pinata/prototype/parque/data/cover-traced.json')) {
    const meta = JSON.parse(fs.readFileSync('src/pinata/prototype/parque/data/cover-traced.json', 'utf8'))
    const traced = readCover('src/pinata/prototype/parque/data/cover-traced.png', meta.rect)
    // research offsets are (e, n); in the H3 frame x = e, z = −n
    await check('traced cover: the south woodland is canopy', () => {
      const s = traced.share([C.COVER.canopy], -190, 175, 30)
      assert.ok(s > 0.4, `canopy ${s.toFixed(2)}`)
    })
    await check('traced cover: parking lot E6 is paved', () => {
      const s = traced.share([C.COVER.paved], 306, -251, 40)
      assert.ok(s > 0.5, `paved ${s.toFixed(2)}`)
    })
    await check('traced cover: the NW meadow is open grass', () => {
      const s = traced.share([C.COVER.lawn, C.COVER.dry], -160, -550, 40)
      assert.ok(s > 0.5, `grass ${s.toFixed(2)}`)
    })
    // ground truth from OSM: closed ways tagged as parking or as garden/grass/flowerbed, pooled over every cell whose
    // centre falls inside one of them (not one spot check each — a guard against overfitting to the 3 spots above)
    const fence = F.fenceRing(osm, frame.project)
    const wayRing = (id) => F.openRing(F.way(osm, id).geometry.map((g) => frame.project(g.lat, g.lon)))
    const insideFence = (ring) => G.inside(G.centroid(ring), fence)
    const PARKING_WAYS = [143126292, 175305233, 307782059, 431291261, 866930212, 1121947591] // amenity=parking
    const GREEN_WAYS = [633422554, 718973976, 1105421705, 1262980989, 1516624776] // landuse=grass, leisure=garden, landuse=flowerbed
    const parkingRings = PARKING_WAYS.map(wayRing).filter(insideFence)
    const greenRings = GREEN_WAYS.map(wayRing).filter(insideFence)
    await check('traced cover: OSM parking lots (pooled) read mostly paved', () => {
      const s = traced.pooled(parkingRings, [C.COVER.paved])
      assert.ok(s > 0.5, `paved ${s.toFixed(2)}`)
    })
    await check('traced cover: OSM gardens, grass and flowerbeds (pooled) read mostly not paved', () => {
      const s = traced.pooled(greenRings, [C.COVER.lawn, C.COVER.dry, C.COVER.canopy])
      assert.ok(s > 0.6, `not paved ${s.toFixed(2)}`)
    })
  }
} finally {
  await server.close()
}
if (failed) {
  console.log(`\n${failed} failed`)
  process.exit(1)
}
console.log('\nall passed')
