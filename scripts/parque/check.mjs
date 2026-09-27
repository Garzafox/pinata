// PROTOTYPE tooling — checks for Parque Fundidora (docs/superpowers/plans/2026-09-26-fundidora-park.md): unit tests of
// the pure modules, then checks of the generated data against the research. Loads the TypeScript through Vite, as
// scripts/vestidor/check.mjs does, and asserts with node:assert.
// usage: node scripts/parque/check.mjs
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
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
  // ── park.json ───────────────────────────────────────────────────────────────────────────────────────────────────
  const PARK = 'src/pinata/prototype/parque/data/park.json'
  await check('park.json exists and is under 500 KB', () => {
    assert.ok(fs.existsSync(PARK), 'run node scripts/parque/build-park.mjs')
    const kb = fs.statSync(PARK).size / 1024
    assert.ok(kb < 500, `${kb.toFixed(0)} KB`)
  })
  if (fs.existsSync(PARK)) {
    const park = JSON.parse(fs.readFileSync(PARK, 'utf8'))
    const h3 = park.horno3
    // a research offset (e, n) → the plot frame
    const at = (e, n) => [h3[0] + e, h3[1] - n]
    const big = (list) => list.reduce((a, b) => (G.area(b.ring) > G.area(a.ring) ? b : a))
    await check('park: Nave Lewis is where the research puts it, by vertex mean (−217, +367 from Horno 3)', () => {
      const b = park.buildings.find((x) => x.hero === 'naveLewis')
      const [x, z] = b.ring.reduce((a, p) => [a[0] + p[0], a[1] + p[1]], [0, 0]).map((v) => v / b.ring.length)
      const [ex, ez] = at(-217, 367)
      near(x, ex, 10, 'x')
      near(z, ez, 10, 'z')
    })
    await check('park: Lago Aceración (+220, +432) is ~2.03 ha', () => {
      const lake = big(park.water.filter((w) => w.name === 'Lago Aceración'))
      const [x, z] = G.centroid(lake.ring)
      const [ex, ez] = at(220, 432)
      near(x, ex, 10, 'x')
      near(z, ez, 10, 'z')
      const ha = (G.area(lake.ring) - lake.holes.reduce((s, h) => s + G.area(h), 0)) / 1e4
      near(ha, 2.03, 0.2, 'ha')
    })
    await check('park: gate A3 (−330, +610)', () => {
      const g = park.points.find((p) => p.kind === 'gate' && p.name === 'A3')
      const [ex, ez] = at(-330, 610)
      // the README's gate figures are rough (its own scale: "OSM good to ~5–20 m"), and a gate can be either a canopy way or a barrier node
      near(g.at[0], ex, 25, 'x')
      near(g.at[1], ez, 25, 'z')
    })
    await check('park: the fence is ~108 ha, the walkable main body 75–95 ha, Zona Oriente ~9.3 ha', () => {
      near(G.area(park.fence) / 1e4, 108, 5, 'fence')
      const walk = G.area(park.walk) / 1e4
      assert.ok(walk > 75 && walk < 95, `walk ${walk.toFixed(1)} ha`)
      near(G.area(park.oriente) / 1e4, 9.3, 1, 'oriente')
    })
    await check('park: the plot is clear (no path, road, building or water within its 26 m square) and walkable', () => {
      assert.ok(G.inside([0, 0], park.walk))
      for (let z = -13; z <= 13; z += 1)
        for (let x = -13; x <= 13; x += 1) {
          const p = [x, z]
          for (const r of [...park.paths, ...park.roads]) for (let i = 0; i < r.line.length - 1; i++) assert.ok(G.segDist(p, r.line[i], r.line[i + 1]) >= r.width / 2, `a path at ${p}`)
          for (const b of [...park.buildings, ...park.water, ...park.areas]) assert.ok(!G.inside(p, b.ring), `something at ${p}`)
        }
    })
    await check('park: 1,500–15,000 trees, none on the plot, four kinds', () => {
      const n = park.trees.length / 4
      assert.ok(n > 1500 && n < 15000, `${n} trees`)
      const kinds = new Set()
      for (let t = 0; t < n; t++) {
        assert.ok(Math.max(Math.abs(park.trees[t * 4]), Math.abs(park.trees[t * 4 + 1])) > 14, 'a tree on the plot')
        kinds.add(park.trees[t * 4 + 2])
      }
      assert.equal(kinds.size, 4)
    })
    await check('park: 7 chimneys, the heroes, the city ring', () => {
      assert.equal(park.points.filter((p) => p.kind === 'chimney').length, 7)
      assert.deepEqual(new Set(park.buildings.filter((b) => b.hero).map((b) => b.hero)), new Set(['horno3', 'naveLewis', 'arena']))
      assert.ok(park.buildings.filter((b) => b.city).length > 300)
    })
    await check('park: cover.png matches the map and the plot is lawn', () => {
      const cov = readCover('src/pinata/prototype/parque/data/cover.png', park.map)
      assert.equal(cov.img.width, Math.round((park.map.x1 - park.map.x0) / park.map.cover))
      const s = cov.share([C.COVER.lawn], 0, 0, 12)
      assert.ok(s > 0.95, `lawn ${s.toFixed(2)}`)
    })
    await check('park: the walk grid reaches Horno 3\'s edge, the lake shore and gate A3', () => {
      const CELL = 2
      const b = G.bbox(park.walk)
      const w = Math.ceil((b.x1 - b.x0) / CELL)
      const h = Math.ceil((b.z1 - b.z0) / CELL)
      const cellAt = (i, j) => [b.x0 + (i + 0.5) * CELL, b.z0 + (j + 0.5) * CELL]
      const roads = new G.SegmentIndex()
      for (const r of park.roads) roads.addLine(r.line, r.width / 2)
      const blockers = new G.RingIndex()
      for (const bld of park.buildings) if (!bld.city) blockers.add(bld.ring)
      for (const wt of park.water) blockers.add(wt.ring)
      const walkableCell = (i, j) => {
        if (i < 0 || j < 0 || i >= w || j >= h) return false
        const p = cellAt(i, j)
        return G.inside(p, park.walk) && !blockers.hit(p) && !roads.near(p)
      }
      // flood-fill from the gardener's start (0, 6): `seen` marks every cell visited once, `reached` the walkable ones
      const seen = new Uint8Array(w * h)
      const reached = new Uint8Array(w * h)
      const queue = []
      const visit = (i, j) => {
        if (i < 0 || j < 0 || i >= w || j >= h) return
        const k = j * w + i
        if (seen[k]) return
        seen[k] = 1
        if (!walkableCell(i, j)) return
        reached[k] = 1
        queue.push(k)
      }
      visit(Math.floor((0 - b.x0) / CELL), Math.floor((6 - b.z0) / CELL))
      for (let qi = 0; qi < queue.length; qi++) {
        const i = queue[qi] % w
        const j = Math.floor(queue[qi] / w)
        visit(i + 1, j)
        visit(i - 1, j)
        visit(i, j + 1)
        visit(i, j - 1)
      }
      const nearReached = (p, r) => {
        const pi = Math.floor((p[0] - b.x0) / CELL)
        const pj = Math.floor((p[1] - b.z0) / CELL)
        const cells = Math.ceil(r / CELL) + 1
        for (let dj = -cells; dj <= cells; dj++)
          for (let di = -cells; di <= cells; di++) {
            const i = pi + di
            const j = pj + dj
            if (i < 0 || j < 0 || i >= w || j >= h || !reached[j * w + i]) continue
            const [cx, cz] = cellAt(i, j)
            if (Math.hypot(cx - p[0], cz - p[1]) <= r) return true
          }
        return false
      }
      const closestOnRing = (ring, target) => {
        let best = null
        let bestD = Infinity
        for (let i = 0; i < ring.length; i++) {
          const a = ring[i]
          const c = ring[(i + 1) % ring.length]
          const abx = c[0] - a[0]
          const abz = c[1] - a[1]
          const len2 = abx * abx + abz * abz
          const t = len2 > 0 ? Math.max(0, Math.min(1, ((target[0] - a[0]) * abx + (target[1] - a[1]) * abz) / len2)) : 0
          const p = [a[0] + abx * t, a[1] + abz * t]
          const d = Math.hypot(target[0] - p[0], target[1] - p[1])
          if (d < bestD) {
            bestD = d
            best = p
          }
        }
        return best
      }
      const toward = (from, to, dist) => {
        const dx = to[0] - from[0]
        const dz = to[1] - from[1]
        const len = Math.hypot(dx, dz) || 1
        return [from[0] + (dx / len) * dist, from[1] + (dz / len) * dist]
      }
      const horno3 = park.buildings.find((bld) => bld.hero === 'horno3')
      const horno3Edge = toward(closestOnRing(horno3.ring, [0, 0]), [0, 0], 3)
      assert.ok(nearReached(horno3Edge, 6), `Horno 3's edge at ${horno3Edge} not within 6 m of a reached cell`)
      const lake = big(park.water.filter((wt) => wt.name === 'Lago Aceración'))
      const shore = closestOnRing(lake.ring, [0, 0])
      assert.ok(nearReached(shore, 6), `the lake's shore at ${shore} not within 6 m of a reached cell`)
      const gateA3 = park.points.find((p) => p.kind === 'gate' && p.name === 'A3')
      assert.ok(nearReached(gateA3.at, 6), `gate A3 at ${gateA3.at} not within 6 m of a reached cell`)
    })
    await check("park: no road segment's midpoint falls inside the walk ring", () => {
      for (const r of park.roads)
        for (let i = 0; i < r.line.length - 1; i++) {
          const a = r.line[i]
          const c = r.line[i + 1]
          const mid = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2]
          assert.ok(!G.inside(mid, park.walk), `a road midpoint at ${mid} is inside the walk ring`)
        }
    })
  }
  // ── groundMap.ts ────────────────────────────────────────────────────────────────────────────────────────────────
  const M = await load('/src/pinata/prototype/parque/groundMap.ts')
  await check('groundMap: bilinear between cells, 0 outside, walkable by cell', () => {
    // 2 × 1 cells of 1 m from x = 0: paving 0 then 255
    const rgba = new Uint8Array([0, 0, 0, 0, 255, 0, 0, 0])
    const m = new M.GroundMap({ x0: 0, z0: 0, x1: 2, z1: 1 }, 1, 2, 1, rgba, new Uint8Array([255, 0]))
    near(m.sample(0, 0.5, 0.5), 0, 1e-6, 'centre of cell 0')
    near(m.sample(0, 1.0, 0.5), 0.5, 1e-6, 'between')
    near(m.sample(0, 1.5, 0.5), 1, 1e-6, 'centre of cell 1')
    assert.equal(m.sample(0, 5, 0.5), 0)
    assert.ok(m.walkable(0.5, 0.5) && !m.walkable(1.5, 0.5) && !m.walkable(-3, 0))
    assert.ok(m.contains(1, 0.5) && !m.contains(3, 0.5))
  })
  // ── groundMaterial.ts ───────────────────────────────────────────────────────────────────────────────────────────
  const GM = await load('/src/pinata/prototype/parque/groundMaterial.ts')
  await check("groundMaterial: onBeforeCompile injects uGroundMap and the paving pattern into leafGround's shader", () => {
    const map = new M.GroundMap({ x0: 0, z0: 0, x1: 1, z1: 1 }, 1, 1, 1, new Uint8Array(4), new Uint8Array([255]))
    const leaf = GM.parkGroundMaterial('B', map)
    // a shader object shaped like the one three's WebGLProgram builds, without needing a renderer or a GL context
    const shader = { uniforms: { ...THREE.ShaderLib.standard.uniforms }, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }
    leaf.material.onBeforeCompile(shader, {})
    assert.ok(shader.fragmentShader.includes('uGroundMap'), 'the ground-map uniform')
    assert.ok(shader.fragmentShader.includes('stoneAt(P, 0.55'), 'the paving pattern')
  })
  // ── the jardín hooks ────────────────────────────────────────────────────────────────────────────────────────────
  await check('jardín: loopGeometry with the hills is the skirt, vertex for vertex', async () => {
    const K = await load('/src/pinata/prototype/jardin/skirt.ts')
    const T = await load('/src/pinata/prototype/jardin/terrain.ts')
    const a = K.skirtGeometry().attributes.position.array
    const b = K.loopGeometry([[11, 0.25], [11.5, 0.5], [12.5, 0.5]], T.hills, T.hillNormal).attributes.position.array
    assert.deepEqual(Array.from(b), Array.from(a.slice(0, b.length)))
  })
  // ── height, chunks, collar ──────────────────────────────────────────────────────────────────────────────────────
  const T = await load('/src/pinata/prototype/jardin/terrain.ts')
  const Hh = await load('/src/pinata/prototype/parque/height.ts')
  const K = await load('/src/pinata/prototype/parque/chunks.ts')
  const dry = Hh.heightFn(() => 0)
  await check('height: the hills at the plot, a gentle roll far off, the lake well under the water', () => {
    near(dry(11, 3), T.hills(11, 3), 1e-9, 'at the edge')
    near(dry(-13.5, 13), T.hills(-13.5, 13), 1e-9, 'just beyond')
    for (const [x, z] of [[200, 0], [-300, 450], [600, -100]]) {
      const y = dry(x, z)
      assert.ok(y >= 0 && y < 0.7, `${y} at ${x},${z}`)
    }
    assert.ok(Hh.heightFn(() => 1)(300, 300) < T.WATER - 0.4)
  })
  await check('chunks: levels by distance, and a few metres of hysteresis', () => {
    assert.equal(K.levelFor(89), 0)
    assert.equal(K.levelFor(92, 0), 0)
    assert.equal(K.levelFor(99, 0), 1)
    assert.equal(K.levelFor(85, 1), 1)
    assert.equal(K.levelFor(80, 1), 0)
    assert.equal(K.levelFor(500), 2)
    assert.equal(K.levelFor(295, 2), 2)
    assert.equal(K.levelFor(290, 2), 1)
  })
  await check('chunks: the grid covers the rectangle, without the origin chunk; distance 0 inside', () => {
    const cs = K.chunksOver({ x0: -100, z0: -100, x1: 100, z1: 100 })
    assert.ok(!cs.some((c) => c.key === '0,0'))
    assert.equal(cs.length, 5 * 5 - 1)
    const c = cs.find((c) => c.key === '1,0')
    assert.deepEqual([c.x0, c.x1, c.z0, c.z1], [32, 96, -32, 32])
    assert.equal(K.distToChunk(c, 50, 0), 0)
    near(K.distToChunk(c, 0, 0), 32, 1e-9, 'from the origin')
    assert.equal(K.chunkKey(40, -20), '1,0')
  })
  await check('chunks: a near chunk is a 2 m grid on the height, with a skirt', () => {
    const c = K.chunksOver({ x0: 30, z0: -30, x1: 90, z1: 30 }).find((c) => c.key === '1,0')
    const g = K.chunkGeometry(c, 0, dry)
    const pos = g.attributes.position
    assert.equal(pos.count, 33 * 33 + 128)
    near(pos.getY(0), dry(32, -32), 1e-6, 'corner')
    for (const a of ['normal', 'dug', 'wall']) assert.ok(g.attributes[a], a)
    assert.ok(g.attributes.normal.getY(40) > 0.9)
  })
  await check('chunks: the far ground shows only the chunks asked for', () => {
    const cs = K.chunksOver({ x0: -100, z0: -100, x1: 100, z1: 100 })
    const far = K.farGround(cs, dry)
    far.show((c) => c.key === '1,0' || c.key === '2,2')
    assert.equal(far.geometry.drawRange.count, 2 * 2 * 2 * 6)
  })
  await check('collar: its inner loop is the heightfield edge (the hills, every 0.25 m), its outer the chunk border', async () => {
    const Co = await load('/src/pinata/prototype/parque/collar.ts')
    const g = Co.collarGeometry(dry, Hh.normalFn(dry))
    const p = g.attributes.position
    let inner = 0
    let outer = 0
    for (let v = 0; v < p.count; v++) {
      const m = Math.max(Math.abs(p.getX(v)), Math.abs(p.getZ(v)))
      if (Math.abs(m - 11) < 1e-6) {
        inner++
        near(p.getY(v), T.hills(p.getX(v), p.getZ(v)), 1e-6, 'inner height')
      }
      if (Math.abs(m - 32) < 1e-6) outer++
    }
    assert.equal(inner, 88 * 4)
    assert.equal(outer, 32 * 4)
  })
  // ── shapes ──────────────────────────────────────────────────────────────────────────────────────────────────────
  const E = await load('/src/pinata/prototype/parque/shapes.ts')
  await check('shapes: a strip is as wide as asked, a ribbon as tall', () => {
    const flat = () => 0
    const s = E.strip([[0, 0], [10, 0]], 4, flat).attributes.position
    assert.equal(s.count, 4)
    near(Math.abs(s.getZ(0) - s.getZ(1)), 4, 1e-6, 'width')
    const r = E.ribbon([[0, 0], [10, 0], [10, 10]], true, flat, 1.8).attributes.position
    let top = -Infinity
    for (let v = 0; v < r.count; v++) top = Math.max(top, r.getY(v))
    near(top, 1.8, 1e-6, 'top')
  })
  await check("shapes: a strip's first triangle faces up, not down", () => {
    const flat = () => 0
    const g = E.strip([[0, 0], [10, 0]], 4, flat)
    const pos = g.attributes.position
    const idx = g.index
    const at = (i) => [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const [ax, ay, az] = at(idx.getX(0))
    const [bx, by, bz] = at(idx.getX(1))
    const [cx, cy, cz] = at(idx.getX(2))
    const ux = bx - ax
    const uy = by - ay
    const uz = bz - az
    const wx = cx - ax
    const wy = cy - ay
    const wz = cz - az
    // (u × w).y
    const ny = uz * wx - ux * wz
    assert.ok(ny > 0, `face normal y: ${ny} (the strip faces down)`)
  })
  await check('shapes: a prism stands on its footprint, as tall as asked, from y', () => {
    const g = E.prism([[0, 0], [10, 0], [10, 5], [0, 5]], 12, -0.5)
    g.computeBoundingBox()
    const b = g.boundingBox
    near(b.min.y, -0.5, 1e-6, 'base')
    near(b.max.y, 11.5, 1e-6, 'top')
    near(b.min.z, 0, 1e-6, 'z0')
    near(b.max.z, 5, 1e-6, 'z1')
  })
} finally {
  await server.close()
}
if (failed) {
  console.log(`\n${failed} failed`)
  process.exit(1)
}
console.log('\nall passed')
