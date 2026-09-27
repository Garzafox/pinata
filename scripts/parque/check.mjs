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
} finally {
  await server.close()
}
if (failed) {
  console.log(`\n${failed} failed`)
  process.exit(1)
}
console.log('\nall passed')
