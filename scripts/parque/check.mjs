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
  // a tiny map: 2 × 1 texels of 2 m from x = 0; dry grass 0 then 255; no paths, no avenues, no shore in range
  const tiny = () => {
    const rect = { x0: 0, z0: 0, x1: 4, z1: 2 }
    const g = { x0: 0, z0: 0, cell: 2, w: 2, h: 1 }
    const lines = new Uint8Array([255, 0, 255, 0, 255, 0, 255, 0])
    const areas = new Uint8Array([255, 255, 0, 0, 255, 255, 255, 0])
    const hgrid = { x0: 0, z0: 0, cell: 2, w: 2, h: 1 }
    return new M.GroundMap(rect, g, lines, areas, hgrid, new Uint16Array(2), { x0: 0, z0: 0, cell: 1, w: 4, h: 2 }, new Uint8Array([0b00000011]))
  }
  await check('groundMap: bilinear between texels, 0 outside, walkable by bit', () => {
    const m = tiny()
    near(m.sample(1, 1, 1), 0, 1e-6, 'centre of texel 0')
    near(m.sample(1, 2, 1), 0.5, 1e-6, 'between')
    near(m.sample(1, 3, 1), 1, 1e-6, 'centre of texel 1')
    assert.equal(m.sample(1, 9, 1), 0)
    assert.ok(m.walkable(0.5, 0.5) && m.walkable(1.5, 0.5) && !m.walkable(2.5, 0.5) && !m.walkable(-3, 0))
    assert.ok(m.contains(1, 0.5) && !m.contains(5, 0.5))
  })
  // ── groundMaterial.ts ───────────────────────────────────────────────────────────────────────────────────────────
  const GM = await load('/src/pinata/prototype/parque/groundMaterial.ts')
  const LA = await load('/src/pinata/prototype/parque/looks/a.ts')
  await check("groundMaterial: onBeforeCompile puts the maps' decoding and the look into leafGround's shader, and throws on a lost anchor", () => {
    const map = tiny()
    const park = GM.parkGroundMaterial('B', map, LA.A)
    // a shader object shaped like the one three's WebGLProgram builds, without needing a renderer or a GL context
    const shader = () => ({ uniforms: { ...THREE.ShaderLib.standard.uniforms }, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader })
    const sh = shader()
    park.ground.onBeforeCompile(sh, {})
    const f = sh.fragmentShader
    for (const s of ['uniform sampler2D uLines', 'vec3 lookPath(', 'vec3 lookRoad(', 'parkFade = fade;', 'parkStrip(s.pathC'])
      assert.ok(f.includes(s), s)
    // the look's functions sit before main() and after leafGround's helpers; the surfaces just before the fade mix
    assert.ok(f.indexOf('vec3 stoneAt(') < f.indexOf('vec3 lookPath(') && f.indexOf('vec3 lookPath(') < f.indexOf('void main() {'))
    assert.ok(f.indexOf('ParkSurf s = parkSurf(P);') < f.indexOf('diffuseColor.rgb = mix(leafCol, far, fade);'))
    assert.ok(!/\bfade\b/.test(f.slice(f.indexOf('vec3 lookPath('), f.indexOf('void main() {'))), "the look reads parkFade, not main()'s fade")
    assert.ok(sh.uniforms.uLines.value === map.textures.lines && sh.uniforms.uAreas.value === map.textures.areas)
    // the water is the ground's: the look's lookWater before main(), painted by the shore map, glinting, reflecting
    // the sky; leafGround's sand by height only in the garden's plot
    for (const s of ['vec3 lookWater(', 'parkWet = parkCover(s.water, wWater);', 'roughnessFactor = mix(roughnessFactor, 0.18, parkWet);', 'gl_FragColor.rgb = mix(gl_FragColor.rgb, sky, k * parkWet);', 'if (parkJardin(vWPos.xz) && vWPos.y < uWater + 0.16)', 'if (parkJardin(vWPos.xz) && vWPos.y < uWater + 0.02)'])
      assert.ok(f.includes(s), s)
    assert.ok(f.indexOf('vec3 lookWater(') < f.indexOf('void main() {') && f.indexOf('parkWet = parkCover') < f.indexOf('#include <roughnessmap_fragment>'))
    assert.ok(!/if \(vWPos\.y < uWater/.test(f), "no height-based sand outside the plot")
    assert.ok(sh.uniforms.uClock && sh.uniforms.uNight && sh.uniforms.uShade)
    const bad = shader()
    bad.fragmentShader = bad.fragmentShader.replace('void main() {', 'void  main() {')
    assert.throws(() => park.ground.onBeforeCompile(bad, {}), /anchor/)
    // the far swatches: sampled past the band once on; the bake is the same shader, its albedo out, under PARK_BAKE
    assert.ok(f.includes('uniform sampler2DArray uSwatches') && f.includes('textureGrad(uSwatches'))
    assert.ok(park.bake !== park.ground && 'PARK_BAKE' in park.bake.defines && !('PARK_BAKE' in (park.ground.defines ?? {})))
    const bk = shader()
    park.bake.onBeforeCompile(bk, {})
    assert.ok(bk.fragmentShader.includes('#ifdef PARK_BAKE\ngl_FragColor = vec4(diffuseColor.rgb, 1.0);'))
    assert.ok(park.bake.customProgramCacheKey() !== park.ground.customProgramCacheKey())
    // the painted shadows and the paper edges: the march before main(), its footprint taken before the first branch;
    // three's lights' loop taken in with the key light's direct light shaded by the darker of the real and the painted
    for (const s of ['float parkTreeShadow(vec3 W)', 'float parkEdgeField(vec2 Q, bool shore)', 'float treeAA = fwidth(treeOcc);', 'parkReal = ( directLight.visible && receiveShadow ) ? getShadow(', 'parkKey( directLight, directionalLight.direction, parkReal );', 'l.color *= min(vec3(real), mix(PARK_SHADE, vec3(1.0), parkSun));', 'diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.5 + 0.03, parkRim);'])
      assert.ok(f.includes(s), s)
    assert.ok(f.indexOf('float parkTreeShadow(') < f.indexOf('void main() {') && f.indexOf('float treeAA = fwidth(treeOcc);') < f.indexOf('if (!s.inMap)'))
    assert.ok(!f.includes('#include <lights_fragment_begin>') && !f.includes('directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap'), "the directional lights' shadow is the key light's")
    assert.ok(f.indexOf('parkKey( directLight') > f.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'), 'in the directional block')
    assert.ok(sh.uniforms.uCrowns.value === map.textures.crowns && sh.uniforms.uCasters.value === map.textures.casters && sh.uniforms.uSunShadow)
    // the key light's shadow matrix is copied as the ground is drawn (after the shadow pass), not in a useFrame
    const light = new THREE.DirectionalLight()
    light.shadow.matrix.makeTranslation(1, 2, 3)
    park.uniforms.uSunLight.value = light
    park.ground.onBeforeRender()
    assert.ok(park.uniforms.uSunShadow.value.equals(light.shadow.matrix) && park.terrain.onBeforeRender === park.ground.onBeforeRender, 'the shadow matrix copied before the draw')
    park.setSwatches(new THREE.DataArrayTexture(new Uint8Array(4 * 6), 1, 1, 6))
    assert.equal(park.uniforms.uSwatchOn.value, 1)
    park.setSwatches(null)
    assert.equal(park.uniforms.uSwatchOn.value, 0)
    park.dispose()
    map.dispose()
  })
  await check('swatches: seamless wraps, the left edge continues the right, the top the bottom', async () => {
    const Sw = await load('/src/pinata/prototype/parque/swatches.ts')
    const size = 8
    const margin = 4
    const n = size + margin
    const src = new Uint8Array(n * n * 4)
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) src.set([i * 20, j * 20, 0, 255], (j * n + i) * 4)
    const out = Sw.seamless(src, size, margin)
    assert.equal(out.length, size * size * 4)
    // column 0 is the source's column `size` (what follows column size − 1 when tiled): no jump across the wrap
    for (let j = margin; j < size; j++) assert.equal(out[(j * size + 0) * 4], size * 20)
    for (let i = margin; i < size; i++) assert.equal(out[(0 * size + i) * 4 + 1], size * 20)
  })
  await check('edge: the avenues past the map rectangle are the pieces of their lines outside it', async () => {
    const E = await load('/src/pinata/prototype/parque/edge.tsx')
    const r = { x0: 0, z0: 0, x1: 10, z1: 10 }
    assert.deepEqual(E.outside([[-5, 5], [15, 5]], r), [[[-5, 5], [0, 5]], [[10, 5], [15, 5]]])
    assert.deepEqual(E.outside([[-5, 5], [-5, 20], [5, 20], [5, 5], [5, -5]], r), [[[-5, 5], [-5, 20], [5, 20], [5, 10]], [[5, 0], [5, -5]]])
    assert.deepEqual(E.outside([[2, 2], [8, 8]], r), [])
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
  // (no shore anywhere: the shore distance is always far)
  const dry = Hh.heightFn(() => Infinity)
  await check('height: the hills at the plot, a gentle roll far off, the water flat at the water line, a bank easing up from it', () => {
    near(dry(11, 3), T.hills(11, 3), 1e-9, 'at the edge')
    near(dry(-13.5, 13), T.hills(-13.5, 13), 1e-9, 'just beyond')
    for (const [x, z] of [[200, 0], [-300, 450], [600, -100]]) {
      const y = dry(x, z)
      assert.ok(y >= 0 && y < 0.7, `${y} at ${x},${z}`)
    }
    // in the water (the shore distance < 0) and at its edge, the ground is the water's surface
    for (const d of [-12, -3, -0.2, 0]) assert.equal(Hh.heightFn(() => d)(300, 300), T.WATER, `at ${d} m`)
    // out of it, the bank rises from the water line to the roll over BANK metres, never down, never below the water
    let last = T.WATER
    for (let d = 0.05; d <= Hh.BANK + 0.5; d += 0.05) {
      const y = Hh.heightFn(() => d)(300, 300)
      assert.ok(y >= last - 1e-12 && y <= dry(300, 300) + 1e-12, `${y} at ${d} m`)
      last = y
    }
    near(Hh.heightFn(() => Hh.BANK)(300, 300), dry(300, 300), 1e-9, 'the roll at the bank\'s top')
    assert.ok(Hh.BANK >= 1 && Hh.BANK <= 2, `the bank eases over ${Hh.BANK} m`)
  })
  await check('height: a pad past its ease leaves the ground as it was, a near one flattens it', () => {
    const pad = { x0: 100, z0: 100, x1: 120, z1: 120, y: 5, ease: 18 }
    const padded = Hh.heightFn(() => Infinity, [pad])
    // past the rectangle grown by the ease (in x, in z; and its corner, in the box but past the ease): exactly the pad-less ground
    for (const [x, z] of [[300, 300], [138.01, 110], [81.99, 110], [110, 138.01], [110, 81.99], [138, 138]]) assert.equal(padded(x, z), dry(x, z), `${x},${z}`)
    // on it the ground is the pad's height; on its ease, between the pad and the ground
    near(padded(110, 110), 5, 1e-4, 'on the pad')
    const y = padded(130, 110)
    assert.ok(Math.abs(y - dry(130, 110)) > 1e-3, `${y} vs ${dry(130, 110)} on the ease`)
    assert.ok(y >= Math.min(5, dry(130, 110)) - 1e-9 && y <= Math.max(5, dry(130, 110)) + 1e-9, `${y} between the pad and the ground`)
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
  // ── cdlod.ts ────────────────────────────────────────────────────────────────────────────────────────────────────
  const Cd = await load('/src/pinata/prototype/parque/cdlod.ts')
  const Fd = await load('/src/pinata/prototype/parque/fields.ts')
  const Gm = await load('/src/pinata/prototype/parque/groundMap.ts')
  const park0 = JSON.parse(fs.readFileSync('src/pinata/prototype/parque/data/park.json', 'utf8'))
  const all = () => true
  // the real park's ground map, built once (the cdlod checks read its height range, the height checks its triangles)
  const coverPng = PNG.sync.read(fs.readFileSync('src/pinata/prototype/parque/data/cover.png'))
  const coverClasses = new Uint8Array(coverPng.width * coverPng.height)
  for (let k = 0; k < coverClasses.length; k++) coverClasses[k] = Math.round(coverPng.data[k * 4] / 60)
  const realT0 = performance.now()
  const real = Gm.buildGroundMap(park0, { w: coverPng.width, h: coverPng.height, classes: coverClasses }, [])
  const realMs = performance.now() - realT0
  const realSpan = Cd.heightRange(real.heights)
  await check('cdlod: the root covers the drawn area, and the origin chunk is a union of leaves', () => {
    const b = park0.bounds
    assert.ok(Cd.ROOT.x0 <= b.x0 && Cd.ROOT.z0 <= b.z0 && Cd.ROOT.x0 + Cd.ROOT.size >= b.x1 && Cd.ROOT.z0 + Cd.ROOT.size >= b.z1)
    assert.equal((-Cd.HOLE - Cd.ROOT.x0) % Cd.LEAF, 0)
    assert.equal((-Cd.HOLE - Cd.ROOT.z0) % Cd.LEAF, 0)
  })
  await check('cdlod: nodes tile the drawn area without overlap, skip the origin chunk, finest near the camera', () => {
    const nodes = Cd.select({ x: 300, y: 2, z: 400 }, park0.bounds, all, [])
    for (const n of nodes) assert.ok(!(n.x0 >= -Cd.HOLE && n.x0 + n.size <= Cd.HOLE && n.z0 >= -Cd.HOLE && n.z0 + n.size <= Cd.HOLE), 'a node in the hole')
    const near = nodes.find((n) => 300 >= n.x0 && 300 < n.x0 + n.size && 400 >= n.z0 && 400 < n.z0 + n.size)
    assert.equal(near.size, Cd.LEAF)
    // every point of the bounds (outside the hole) is in exactly one node
    for (let k = 0; k < 300; k++) {
      const x = park0.bounds.x0 + ((k * 131) % (park0.bounds.x1 - park0.bounds.x0))
      const z = park0.bounds.z0 + ((k * 71) % (park0.bounds.z1 - park0.bounds.z0))
      if (Math.max(Math.abs(x), Math.abs(z)) < Cd.HOLE) continue
      assert.equal(nodes.filter((n) => x >= n.x0 && x < n.x0 + n.size && z >= n.z0 && z < n.z0 + n.size).length, 1, `${x},${z}`)
    }
    // round the origin chunk, the 12 rim leaves, from anywhere
    for (const cam of [{ x: 300, y: 2, z: 400 }, { x: 0, y: 2, z: 0 }, { x: -300, y: 700, z: 900 }]) {
      const rim = Cd.select(cam, park0.bounds, all, []).filter(Cd.rimmed)
      assert.equal(rim.length, 12, JSON.stringify(cam))
      assert.ok(rim.every((n) => n.size === Cd.LEAF))
    }
  })
  // the page's camera (45° tall, 4 km deep) at many places, heights, headings and pitches, at an aspect: the frustum's
  // boxes span the real map's heights (a metre over, the rim's skirt below), as the page's do
  const viewsAt = (aspect) => {
    const cam = new THREE.PerspectiveCamera(45, aspect, 0.1, 4000)
    cam.rotation.order = 'YXZ'
    const box = new THREE.Box3()
    const lo = realSpan.min - 1 - Cd.SKIRT
    const hi = realSpan.max + 1
    const out = []
    for (let x = -1800; x <= 1100; x += 150)
      for (let z = -550; z <= 1500; z += 150)
        for (const y of [1.7, 4, 40, 240, 700])
          for (let a = 0; a < 12; a++)
            for (const pitch of [0.1, -0.05, -0.4, -1.2, -Math.PI / 2 + 0.01]) {
              cam.position.set(x, y, z)
              cam.rotation.set(pitch, (a / 12) * Math.PI * 2, 0)
              cam.updateMatrixWorld()
              const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
              const visible = (n) => fr.intersectsBox(box.set(new THREE.Vector3(n.x0, lo, n.z0), new THREE.Vector3(n.x0 + n.size, hi, n.z0 + n.size)))
              out.push({ cam: { x, y, z }, yaw: a * 30, pitch, visible })
            }
    return out
  }
  // 16:9, 21:9, a 3440 × 1440 ultrawide, a phone upright
  const ASPECTS = [
    ['16:9', 16 / 9],
    ['21:9', 21 / 9],
    ['2.39:1', 3440 / 1440],
    ['phone 9:19.5', 9 / 19.5],
  ]
  await check('cdlod: the triangle budget holds in every view at every aspect (ground, rim skirt and collar: 45k or fewer)', async () => {
    const Co = await load('/src/pinata/prototype/parque/collar.ts')
    const collar = Co.collarGeometry(dry, Hh.normalFn(dry)).index.count / 3
    console.log(`     frustum heights ${realSpan.min.toFixed(2)} to ${realSpan.max.toFixed(2)} m (the real map's)`)
    const over = []
    for (const [name, aspect] of ASPECTS) {
      const views = viewsAt(aspect)
      const scale = Cd.rangeScale(aspect)
      let worst = 0
      let at = null
      for (const v of views) {
        const nodes = Cd.select(v.cam, park0.bounds, v.visible, [], scale)
        const tris = (nodes.length * Cd.GRID_INDEX + nodes.filter(Cd.rimmed).length * Cd.SKIRT_INDEX) / 3 + collar
        if (tris > worst) [worst, at] = [tris, v]
      }
      console.log(`     ${name} (ranges × ${scale.toFixed(3)}): worst ${worst} triangles over ${views.length} views, at ${JSON.stringify(at.cam)} heading ${at.yaw}° pitch ${at.pitch.toFixed(2)}`)
      if (worst > 45000) over.push(`${name}: ${worst} at ${JSON.stringify(at.cam)}`)
    }
    assert.deepEqual(over, [])
  })
  // every vertex of a node, slid as the shader slides it: [original x, z, slid x, z, the grid's spacing there]
  const slid = (n, cam, scale = 1) => {
    const out = []
    const c = n.size / Cd.PATCH
    const q = { x: 0, z: 0, c: 0 }
    for (let j = 0; j <= Cd.PATCH; j++)
      for (let i = 0; i <= Cd.PATCH; i++) {
        Cd.morph(n.x0 + i * c, n.z0 + j * c, n.level, cam, q, scale)
        out.push([n.x0 + i * c, n.z0 + j * c, q.x, q.z, q.c])
      }
    return out
  }
  // the same set of places (and spacings, which sink the ground by the water: the same height too), within tol
  const samePlaces = (a, b, tol, what) => {
    for (const [p, q, from] of [[a, b, 'a'], [b, a, 'b']])
      for (const u of p) assert.ok(q.some((w) => Math.abs(u[0] - w[0]) <= tol && Math.abs(u[1] - w[1]) <= tol && Math.abs(u[2] - w[2]) <= tol * 10), `${what}: ${from}'s (${u[0].toFixed(3)}, ${u[1].toFixed(3)}, spacing ${u[2].toFixed(3)}) has no match`)
  }
  const flyCams = [{ x: 300, y: 2, z: 400 }, { x: -600, y: 40, z: 500 }, { x: -1000, y: 1.7, z: 300 }, { x: 0, y: 3, z: 40 }, { x: 70, y: 1.7, z: -20 }, { x: -300, y: 700, z: 900 }]
  // the ranges at 16:9 and narrower, and at the widest aspects swept (21:9, 2.39:1)
  const SCALES = [1, Cd.rangeScale(21 / 9), Cd.rangeScale(3440 / 1440)]
  await check('cdlod: levels meet exactly — along every shared edge both sides slide to the same places (no cracks), at every range scale', () => {
    let edges = 0
    for (const scale of SCALES)
    for (const cam of flyCams) {
      const nodes = Cd.select(cam, park0.bounds, all, [], scale)
      const verts = nodes.map((n) => slid(n, cam, scale))
      for (let a = 0; a < nodes.length; a++)
        for (let b = 0; b < nodes.length; b++) {
          const A = nodes[a]
          const B = nodes[b]
          if (Cd.rimmed(A) || Cd.rimmed(B)) continue
          // B east of A (x) or north of A (z): the shared stretch of the line between them
          for (const [ax, bx] of [['x0', 'z0'], ['z0', 'x0']]) {
            if (A[ax] + A.size !== B[ax]) continue
            const lo = Math.max(A[bx], B[bx])
            const hi = Math.min(A[bx] + A.size, B[bx] + B.size)
            if (hi <= lo) continue
            const k = ax === 'x0' ? 0 : 1
            const on = (vs) => vs.filter((v) => v[k] === A[ax] + A.size && v[1 - k] >= lo && v[1 - k] <= hi).map((v) => [v[2], v[3], v[4]])
            samePlaces(on(verts[a]), on(verts[b]), 1e-6, `×${scale.toFixed(3)} ${JSON.stringify(cam)} ${JSON.stringify(A)} | ${JSON.stringify(B)}`)
            edges++
          }
        }
    }
    console.log(`     ${edges} shared edges over ${SCALES.length} range scales`)
    assert.ok(edges > 500 * SCALES.length, `${edges} edges`)
  })
  await check('cdlod: nothing pops — when a node splits or merges, its new vertices slide onto the old ones, at every range scale', () => {
    const key = (ns) => ns.map((n) => `${n.x0},${n.z0},${n.size}`).sort().join(' ')
    // a walk across the park at eye height, a low flight, and a descent from high over the lake
    const paths = [
      [{ x: 200, y: 1.7, z: 380 }, { x: 520, y: 1.7, z: 470 }],
      [{ x: -900, y: 40, z: 700 }, { x: -500, y: 40, z: 500 }],
      [{ x: -200, y: 600, z: 400 }, { x: -200, y: 5, z: 420 }],
    ]
    let events = 0
    const per = []
    for (const scale of SCALES)
    for (const [p0, p1] of paths) {
      const at = (t) => ({ x: p0.x + (p1.x - p0.x) * t, y: p0.y + (p1.y - p0.y) * t, z: p0.z + (p1.z - p0.z) * t })
      const sel = (t) => Cd.select(at(t), park0.bounds, all, [], scale)
      const steps = 400
      for (let s = 0; s < steps; s++) {
        let t0 = s / steps
        let t1 = (s + 1) / steps
        if (key(sel(t0)) === key(sel(t1))) continue
        const k0 = key(sel(t0))
        for (let it = 0; it < 40; it++) {
          const tm = (t0 + t1) / 2
          if (key(sel(tm)) === k0) t0 = tm
          else t1 = tm
        }
        const [before, after] = [sel(t0), sel(t1)]
        const kb = new Set(before.map((n) => `${n.x0},${n.z0},${n.size}`))
        const ka = new Set(after.map((n) => `${n.x0},${n.z0},${n.size}`))
        const gone = before.filter((n) => !ka.has(`${n.x0},${n.z0},${n.size}`))
        const come = after.filter((n) => !kb.has(`${n.x0},${n.z0},${n.size}`))
        // compare over the squares that changed
        const inside = (v, ns) => ns.some((n) => v[0] >= n.x0 && v[0] <= n.x0 + n.size && v[1] >= n.z0 && v[1] <= n.z0 + n.size)
        const places = (ns, t, over) => ns.flatMap((n) => slid(n, at(t), scale)).filter((v) => inside(v, over)).map((v) => [v[2], v[3], v[4]])
        samePlaces(places(gone, t0, come), places(come, t1, gone), 1e-3, `×${scale.toFixed(3)} split at ${JSON.stringify(at(t1))}`)
        events++
      }
      per.push(events)
    }
    console.log(`     ${events} splits and merges (${SCALES.map((sc, k) => `×${sc.toFixed(3)}: ${per[k * 3 + 2] - (per[k * 3 - 1] ?? 0)}`).join(', ')})`)
    assert.ok(events > 10 * SCALES.length, `${events} splits and merges`)
  })
  await check('cdlod: a node\'s vertices stay in its square and out of the origin chunk; the rim\'s edge on it is the collar\'s', () => {
    for (const scale of SCALES)
    for (const cam of flyCams)
      for (const n of Cd.select(cam, park0.bounds, all, [], scale)) {
        for (const [px, pz, x, z] of slid(n, cam, scale)) {
          assert.ok(x >= n.x0 - 1e-9 && x <= n.x0 + n.size + 1e-9 && z >= n.z0 - 1e-9 && z <= n.z0 + n.size + 1e-9, `${JSON.stringify(n)} ${x},${z}`)
          assert.ok(Math.max(Math.abs(x), Math.abs(z)) >= Cd.HOLE - 1e-9, `in the hole: ${x},${z}`)
          // on the collar's square, a vertex stays put, and those are every 2 m (the collar's outer loop)
          if (Math.abs(Math.max(Math.abs(px), Math.abs(pz)) - Cd.HOLE) < 1e-9) {
            assert.deepEqual([x, z], [px, pz])
            assert.equal(((px % 2) + 2) % 2, 0)
            assert.equal(((pz % 2) + 2) % 2, 0)
          }
        }
      }
  })
  await check('cdlod: the patch faces up, its skirt faces out; the height range reads the halfs', () => {
    const g = Cd.patchGeometry()
    const p = g.attributes.position
    const idx = g.index.array
    assert.equal(idx.length, Cd.GRID_INDEX + Cd.SKIRT_INDEX)
    const v = (k) => new THREE.Vector3(p.getX(k), -p.getY(k), p.getZ(k)) // the skirt row lowered
    const mid = new THREE.Vector3(Cd.PATCH / 2, 0, Cd.PATCH / 2)
    for (let t = 0; t < idx.length; t += 3) {
      const [a, b, c] = [v(idx[t]), v(idx[t + 1]), v(idx[t + 2])]
      const n = b.clone().sub(a).cross(c.clone().sub(a))
      if (t < Cd.GRID_INDEX) assert.ok(n.y > 0, `grid triangle ${t / 3} faces down`)
      else {
        const out = a.clone().add(b).add(c).divideScalar(3).sub(mid).setY(0)
        assert.ok(n.dot(out) > 0, `skirt triangle ${t / 3} faces in`)
      }
    }
    const h = Uint16Array.from([0.4, -1.3, 0.65, 0, -0.2].map(THREE.DataUtils.toHalfFloat))
    const r = Cd.heightRange(h)
    near(r.min, -1.3, 1e-3, 'min')
    near(r.max, 0.65, 1e-3, 'max')
  })
  await check('cdlod: ray-march finds the ground under a ray', () => {
    const flat = (x, z) => 0.5 + 0.01 * x
    const p = Cd.rayMarch(new THREE.Vector3(0, 20, 0), new THREE.Vector3(1, -1, 0).normalize(), flat, 500)
    near(p.y, flat(p.x, p.z), 0.01, 'on the ground')
    assert.equal(Cd.rayMarch(new THREE.Vector3(0, 20, 0), new THREE.Vector3(0, 1, 0), flat, 500), null)
  })
  // ── the drawn height and the CPU's ────────────────────────────────────────────────────────────────────────────────
  // what the vertex shader reads at a place: the R16F texture, linearly filtered (between texel centres, clamped)
  const texels = Float32Array.from(real.heights, (h) => THREE.DataUtils.fromHalfFloat(h))
  const gpuHeight = (x, z) => Fd.bilinear(real.hgrid, texels, 1, 0, x, z)
  const shoreOf = (x, z) => Fd.decodeSigned(Fd.bilinear(real.grid, real.areas, 4, 1, x, z), Fd.AREA_RANGE)
  await check('height: the height map\'s texel centres are the finest terrain\'s vertices, over everything drawn', () => {
    const g = real.hgrid
    const c = Cd.LEAF / Cd.PATCH
    assert.equal(g.cell, c)
    assert.equal((((g.x0 + c / 2 - Cd.ROOT.x0) % c) + c) % c, 0, 'x on the lattice')
    assert.equal((((g.z0 + c / 2 - Cd.ROOT.z0) % c) + c) % c, 0, 'z on the lattice')
    const b = park0.bounds
    assert.ok(g.x0 + c / 2 <= b.x0 && g.z0 + c / 2 <= b.z0 && g.x0 + (g.w - 0.5) * c >= b.x1 && g.z0 + (g.h - 0.5) * c >= b.z1, 'the centres span the bounds')
  })
  // the finest terrain as drawn: a level-0 node's patch (cdlod.ts' index), its vertices slid as the shader slides them
  // and lifted to what the texture reads there, each triangle linear; heightAt at points inside each, shores and all
  const drawnVsCpu = (nodes, cam, scale, keep) => {
    const idx = Cd.patchGeometry().index.array
    let worst = 0
    let where = null
    let tris = 0
    let samples = 0
    for (const n of nodes) {
      if (n.level !== 0) continue
      const vs = slid(n, cam, scale).map(([px, pz, x, z]) => [x, z, gpuHeight(x, z), x === px && z === pz])
      for (let t = 0; t < Cd.GRID_INDEX; t += 3) {
        const [a, b, c] = [vs[idx[t]], vs[idx[t + 1]], vs[idx[t + 2]]]
        // the finest level where it is drawn so: its vertices not slid toward a coarser grid
        if (!a[3] || !b[3] || !c[3]) continue
        if (!keep((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3)) continue
        tris++
        for (const [wa, wb] of [[1 / 3, 1 / 3], [0.5, 0.5], [0.5, 0], [0, 0.5], [0.1, 0.1], [0.8, 0.1], [0.1, 0.8], [0.02, 0.97]]) {
          const wc = 1 - wa - wb
          const x = a[0] * wa + b[0] * wb + c[0] * wc
          const z = a[1] * wa + b[1] * wb + c[1] * wc
          const e = Math.abs(a[2] * wa + b[2] * wb + c[2] * wc - real.heightAt(x, z))
          samples++
          if (e > worst) [worst, where] = [e, [x, z]]
        }
      }
    }
    return { worst, where, tris, samples }
  }
  await check('height: at the finest level, heightAt is the drawn ground (the patch\'s own triangles), shores included, within 2 cm', () => {
    // cameras on every shore (each water body's ring and islands, a vertex in 40), at eye height, at 16:9 and 21:9
    const cams = []
    for (const w of park0.water)
      for (const r of [w.ring, ...w.holes]) for (let k = 0; k < r.length; k += 40) cams.push({ x: r[k][0], y: 1.7, z: r[k][1] })
    let worst = 0
    let where = null
    let tris = 0
    let samples = 0
    for (const scale of [1, Cd.rangeScale(21 / 9)])
      for (const cam of cams) {
        const r = drawnVsCpu(Cd.select(cam, park0.bounds, all, [], scale), cam, scale, (x, z) => Math.abs(shoreOf(x, z)) < 4)
        tris += r.tris
        samples += r.samples
        if (r.worst > worst) [worst, where] = [r.worst, r.where]
      }
    // and the trees near a shore (where the old bilinear read floated them), against the lattice's triangles
    let treesNear = 0
    let treeWorst = 0
    const c = Cd.LEAF / Cd.PATCH
    for (let t = 0; t < park0.trees.length; t += 4) {
      const x = park0.trees[t]
      const z = park0.trees[t + 1]
      if (Math.abs(shoreOf(x, z)) >= 4 || Math.max(Math.abs(x), Math.abs(z)) < 40) continue
      const i = Math.floor((x - Cd.ROOT.x0) / c)
      const j = Math.floor((z - Cd.ROOT.z0) / c)
      const node = { x0: Cd.ROOT.x0 + i * c, z0: Cd.ROOT.z0 + j * c }
      const u = (x - node.x0) / c
      const v = (z - node.z0) / c
      const H = (di, dj) => gpuHeight(node.x0 + di * c, node.z0 + dj * c)
      const drawn = u + v <= 1 ? H(0, 0) + (H(1, 0) - H(0, 0)) * u + (H(0, 1) - H(0, 0)) * v : H(1, 1) + (H(0, 1) - H(1, 1)) * (1 - u) + (H(1, 0) - H(1, 1)) * (1 - v)
      treesNear++
      treeWorst = Math.max(treeWorst, Math.abs(drawn - real.heightAt(x, z)))
    }
    console.log(`     ${cams.length} shore cameras: ${tris} level-0 triangles within 4 m of a shore, ${samples} points, worst ${(worst * 100).toFixed(4)} cm; ${treesNear} trees within 4 m of a shore, worst ${(treeWorst * 100).toFixed(4)} cm`)
    assert.ok(tris > 5000, `only ${tris} shore triangles`)
    assert.ok(worst < 0.02, `worst ${worst.toFixed(3)} m at ${where}`)
    assert.ok(treeWorst < 0.02, `a tree ${treeWorst.toFixed(3)} m off`)
  })
  await check("height: the water is flat at the water line (within 1 cm) wherever a triangle lies all in it, and the land by a shore never dips below it", () => {
    // a triangle's corners are within 2.83 m of a point in it, and each corner's texel is the mean over its 2 m cell:
    // 4.5 m in, nothing of the bank reaches
    let inside = 0
    let worstIn = 0
    let whereIn = null
    let bank = 0
    let lowBank = Infinity
    let whereBank = null
    let lifted = 0
    let wet = 0
    // (not within 5 m of the map's edge, where the canal runs out of it: past the edge is land, the city's)
    const b = real.rect
    for (let z = b.z0 + 5; z < b.z1 - 5; z += 1.7)
      for (let x = b.x0 + 5; x < b.x1 - 5; x += 1.7) {
        const d = shoreOf(x, z)
        if (d >= 2) continue
        const y = real.heightAt(x, z)
        if (d < 0) {
          wet++
          if (y > T.WATER + 0.01) lifted++
        }
        if (d < -4.5) {
          inside++
          if (Math.abs(y - T.WATER) > worstIn) [worstIn, whereIn] = [Math.abs(y - T.WATER), [x, z]]
        } else if (d >= 0) {
          bank++
          if (y < lowBank) [lowBank, whereBank] = [y, [x, z]]
        }
      }
    console.log(`     ${inside} points 4.5 m or more into the water, worst ${(worstIn * 100).toFixed(3)} cm off the water line; ${bank} on land within 2 m of a shore, lowest ${(lowBank - T.WATER).toFixed(4)} m over it; ${lifted} of ${wet} water points (by the shore) over it by 1 cm or more`)
    assert.ok(inside > 10000, `only ${inside} points in the water`)
    assert.ok(worstIn <= 0.01, `${worstIn.toFixed(4)} m off at ${whereIn} (${shoreOf(...whereIn).toFixed(2)} m in)`)
    assert.ok(bank > 2000, `only ${bank} bank points`)
    // (half floats round −0.3 to within 0.1 mm)
    assert.ok(lowBank >= T.WATER - 1e-3, `${lowBank.toFixed(4)} at ${whereBank}`)
  })
  await check('height: the finest vertices stand where they were drawn before the grid moved (a bilinear read between centres a metre over)', () => {
    const exact = Hh.heightFn((x, z) => real.shore(x, z))
    const og = Fd.gridOver(park0.bounds, 2)
    const old = Float32Array.from(Fd.heightGrid(og, exact), (h) => THREE.DataUtils.fromHalfFloat(h))
    let worst = 0
    let n = 0
    for (let k = 0; k < 20000; k++) {
      const x = Cd.ROOT.x0 + 2 * Math.round((park0.bounds.x0 + 4 + ((k * 7919) % (park0.bounds.x1 - park0.bounds.x0 - 8)) - Cd.ROOT.x0) / 2)
      const z = Cd.ROOT.z0 + 2 * Math.round((park0.bounds.z0 + 4 + ((k * 104729) % (park0.bounds.z1 - park0.bounds.z0 - 8)) - Cd.ROOT.z0) / 2)
      n++
      worst = Math.max(worst, Math.abs(gpuHeight(x, z) - Fd.bilinear(og, old, 1, 0, x, z)))
    }
    // half floats under 2 m hold ~1 mm
    assert.ok(worst < 0.003, `${worst} m over ${n} vertices`)
  })
  await check('height: the collar\'s outer loop is where the rim\'s vertices are drawn (every 2 m round the origin chunk)', async () => {
    const Co = await load('/src/pinata/prototype/parque/collar.ts')
    const h = Hh.parkHeight(real, Hh.heightFn((x, z) => real.shore(x, z)))
    const p = Co.collarGeometry(h, Hh.normalFn(h)).attributes.position
    let n = 0
    let worst = 0
    for (let v = 0; v < p.count; v++) {
      if (Math.abs(Math.max(Math.abs(p.getX(v)), Math.abs(p.getZ(v))) - Cd.HOLE) > 1e-6) continue
      n++
      worst = Math.max(worst, Math.abs(p.getY(v) - gpuHeight(p.getX(v), p.getZ(v))))
    }
    assert.equal(n, 32 * 4)
    // float32 positions of heights under 2 m
    assert.ok(worst < 1e-6, `${worst} m`)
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
  // ── fields.ts ───────────────────────────────────────────────────────────────────────────────────────────────────
  await check('fields: distance to a line and its half-width, exact between texels', () => {
    const g = Fd.gridOver({ x0: 0, z0: 0, x1: 40, z1: 40 }, 2)
    const f = Fd.lineField(g, [{ line: [[0, 20], [40, 20]], half: 1.5 }], 16)
    // texel (i, j) centres at (1 + 2i, 1 + 2j); row j = 9 is z = 19, 1 m off the line
    near(f.dist[9 * g.w + 5], 1, 1e-6, 'dist')
    near(f.half[9 * g.w + 5], 1.5, 1e-6, 'half')
    near(f.dist[0], 16, 1e-6, 'saturates at the range')
  })
  await check('fields: the nearest of two lines gives its own half-width', () => {
    const g = Fd.gridOver({ x0: 0, z0: 0, x1: 40, z1: 40 }, 2)
    const f = Fd.lineField(g, [{ line: [[0, 10], [40, 10]], half: 1 }, { line: [[0, 30], [40, 30]], half: 3 }], 16)
    near(f.half[4 * g.w + 5], 1, 1e-6, 'near the first') // z = 9
    near(f.half[15 * g.w + 5], 3, 1e-6, 'near the second') // z = 31
  })
  await check('fields: polygon SDF is negative inside, positive outside, holes are outside', () => {
    const g = Fd.gridOver({ x0: 0, z0: 0, x1: 40, z1: 40 }, 2)
    const outer = [[4, 4], [36, 4], [36, 36], [4, 36]]
    const hole = [[16, 16], [24, 16], [24, 24], [16, 24]]
    const d = Fd.polygonSdf(g, [outer, hole], 16)
    near(d[4 * g.w + 4], -5, 1e-6, 'inside, 5 m from the edge') // (9, 9)
    near(d[1 * g.w + 10], 1, 1e-6, 'outside, 1 m') // (21, 3)
    assert.ok(d[10 * g.w + 10] > 0, 'the hole is outside') // (21, 21)
  })
  await check("fields: polygonInside is polygonSdf's sign, cell for cell (holes outside, concave rings)", () => {
    // (cell centres off the rings' integer edges: on an edge the SDF is ±0 and its sign says nothing)
    const g = Fd.gridOver({ x0: 0.5, z0: 0.5, x1: 60.5, z1: 40.5 }, 2)
    const outer = [[4, 4], [36, 4], [36, 36], [4, 36]]
    const hole = [[16, 16], [24, 16], [24, 24], [16, 24]]
    const channel = [[0, 15], [40, 15], [40, 5], [60, 5], [60, 35], [40, 35], [40, 25], [0, 25]]
    for (const [name, rings] of [['a square with a hole', [outer, hole]], ['a channel into a pool', [channel]]]) {
      const inside = Fd.polygonInside(g, rings)
      const sdf = Fd.polygonSdf(g, rings, 16)
      let ins = 0
      for (let k = 0; k < sdf.length; k++) {
        assert.equal(inside[k], sdf[k] < 0 ? 1 : 0, `${name}: cell ${k % g.w},${Math.floor(k / g.w)}`)
        ins += inside[k]
      }
      assert.ok(ins > 0 && ins < sdf.length, `${name}: ${ins} of ${sdf.length} cells inside`)
    }
    const sq = Fd.polygonInside(g, [outer, hole])
    assert.equal(sq[4 * g.w + 4], 1, 'inside') // (9.5, 9.5)
    assert.equal(sq[10 * g.w + 10], 0, 'the hole is outside') // (21.5, 21.5)
    assert.equal(sq[1 * g.w + 10], 0, 'outside') // (21.5, 3.5)
  })
  await check("fields: a channel's middle depth reaches every texel across it, and the shore's land beside it", () => {
    const g = Fd.gridOver({ x0: 0, z0: 0, x1: 60, z1: 40 }, 2)
    // a channel 10 m wide (z 15–25) opening into a pool 30 m wide (x 40–60 … z 5–35)
    const ring = [[0, 15], [40, 15], [40, 5], [60, 5], [60, 35], [40, 35], [40, 25], [0, 25]]
    const sdf = Fd.polygonSdf(g, [ring], 16)
    const deep = Fd.ridgeDepth(g, [ring], sdf, 16)
    const at = (x, z) => deep[Math.floor(z / 2) * g.w + Math.floor(x / 2)]
    for (const z of [15.5, 17, 19, 21, 23, 24.5]) near(at(15, z), 5, 0.3, `across the channel at z ${z}`)
    near(at(15, 13), 5, 0.3, 'the land by the channel')
    // (the pool's middle is a little off its centre, away from the channel's mouth: 10.4 m from every edge)
    near(at(50, 20), 10.4, 0.3, "the pool's middle")
    assert.equal(at(15, 5), 0, 'land far from the water')
  })
  await check('fields: byte encodings round-trip within a step', () => {
    for (const v of [0, 1.5, 7.9, 16]) near(Fd.decodeUnsigned(Fd.encodeUnsigned(v, 16), 16), v, 16 / 255, `u ${v}`)
    for (const v of [-16, -3, 0, 2.2, 16]) near(Fd.decodeSigned(Fd.encodeSigned(v, 16), 16), v, 16 / 127, `s ${v}`)
    assert.equal(Fd.encodeSigned(0, 16), 128)
  })
  await check('fields: the half-float height grid samples back within 1 cm, linear on the patch\'s triangles between centres', () => {
    const g = Fd.gridOver({ x0: -20, z0: -20, x1: 20, z1: 20 }, 2)
    const fn = (x, z) => 0.3 + 0.01 * x - 0.02 * z
    const at = Fd.halfGrid(g, Fd.heightGrid(g, fn))
    for (const [x, z] of [[0, 0], [3.3, -7.1], [12.5, 9]]) near(at(x, z), fn(x, z), 0.01, `${x},${z}`)
    // a saddle (not linear): exact at the centres, and on each triangle the plane through its corners, split along the
    // diagonal from (i + 1, j) to (i, j + 1) as cdlod.ts' patch is
    const L = Fd.gridOnLattice({ x0: -3, z0: -3, x1: 3, z1: 3 }, 2, 0, 0)
    assert.deepEqual([L.x0, L.z0, L.w, L.h], [-5, -5, 5, 5])
    const saddle = (x, z) => 0.05 * x * z
    const s = Fd.halfGrid(L, Fd.heightGrid(L, saddle))
    near(s(2, 2), saddle(2, 2), 1e-3, 'a centre')
    // in the cell (0, 0)–(2, 2): corners 0, 0, 0 and 0.2 at (2, 2); the lower triangle is flat, the upper rises
    near(s(0.5, 0.5), 0, 1e-6, 'lower triangle')
    near(s(1, 1), 0, 1e-6, 'on the diagonal')
    near(s(1.5, 1.5), 0.2 * 0.5, 1e-3, 'upper triangle')
    near(s(2, 1), 0.1, 1e-3, 'on the edge')
    // boxed: each texel the mean of the function at its four corners (a linear one: its value at the centre)
    const bx = Fd.heightGridBoxed(L, saddle)
    const dec = THREE.DataUtils.fromHalfFloat
    near(dec(bx[3 * L.w + 3]), (saddle(1, 1) + saddle(3, 1) + saddle(1, 3) + saddle(3, 3)) / 4, 1e-3, 'boxed saddle')
    const lin = Fd.heightGridBoxed(L, fn)
    near(dec(lin[1 * L.w + 4]), fn(4, -2), 1e-3, 'boxed plane')
  })
  await check('fields: packed bits read back', () => {
    const bits = Fd.packBits((i, j) => (i + j) % 3 === 0, 13, 7)
    for (let j = 0; j < 7; j++) for (let i = 0; i < 13; i++) assert.equal(Fd.bitAt(bits, 13, i, j), (i + j) % 3 === 0)
  })
  await check('ground map: the real park, placement and memory', async () => {
    const Hh2 = await load('/src/pinata/prototype/parque/height.ts')
    const Sw = await load('/src/pinata/prototype/parque/swatches.ts')
    const park = park0
    const m = real
    const ms = realMs
    const mem = process.memoryUsage()
    // a path vertex is paving, the lake's middle is water, a point 30 m out in the city is neither
    const p = park.paths.find((q) => q.width >= 3 && q.line.length > 2).line[1]
    assert.ok(m.sample(0, p[0], p[1]) > 0.9, `paving on a path: ${m.sample(0, p[0], p[1])}`)
    const lake = park.water.find((w) => w.name === 'Lago Aceración').ring
    const [lx, lz] = lake.reduce((s, q) => [s[0] + q[0] / lake.length, s[1] + q[1] / lake.length], [0, 0])
    assert.ok(m.sample(3, lx, lz) > 0.9, 'water in the lake')
    near(m.heightAt(lx, lz), T.WATER, 0.01, "the lake's surface")
    // the map's height agrees with the exact height function within 2 cm in the open, 4 m or more from any shore
    // (a 2 m map across a bank can't follow the exact function there; what's drawn and what the CPU reads agree
    // everywhere, shores included: the 'height:' checks above)
    const exact = Hh2.heightFn((x, z) => m.shore(x, z))
    const shoreDist = (x, z) => Math.abs(Fd.decodeSigned(Fd.bilinear(m.grid, m.areas, 4, 1, x, z), Fd.AREA_RANGE))
    let worst = 0
    let n = 0
    for (let k = 0; k < 400; k++) {
      const x = park.map.x0 + ((k * 97) % 2000) + 50
      const z = park.map.z0 + ((k * 61) % 1200) + 50
      if (!m.contains(x, z) || shoreDist(x, z) < 4 || Math.abs(x) < 40) continue
      n++
      worst = Math.max(worst, Math.abs(m.heightAt(x, z) - exact(x, z)))
    }
    assert.ok(n > 100, `only ${n} height samples in the open`)
    assert.ok(worst < 0.02, `worst ${worst.toFixed(3)} m over ${n} points`)
    const b = m.bytes
    const sw = Sw.SWATCH_BYTES
    const total = b.gpu + b.cpu + sw.gpu + sw.cpu
    console.log(`     ground map: built in ${ms.toFixed(0)} ms; ${((b.gpu + b.cpu) / 1e6).toFixed(1)} MB (gpu ${(b.gpu / 1e6).toFixed(1)}, cpu ${(b.cpu / 1e6).toFixed(1)}) + swatch atlas ${((sw.gpu + sw.cpu) / 1e6).toFixed(1)} MB (gpu, mips too; js ${sw.cpu}) = ${(total / 1e6).toFixed(1)} MB; heap ${(mem.heapUsed / 1e6).toFixed(0)} MB, rss ${(mem.rss / 1e6).toFixed(0)} MB; grid ${m.grid.w}x${m.grid.h}, heights ${m.hgrid.w}x${m.hgrid.h}`)
    assert.ok(total < 24e6, `${(total / 1e6).toFixed(1)} MB`)
    // the walk grid: a path is walkable, the lake is not
    assert.ok(m.walkable(p[0], p[1]) && !m.walkable(lx, lz))
    // tree shade is under the placed trees' crowns, not the satellite canopy: under trees yes, on the lake's
    // (treeless) islands no
    const Geo = await load('/src/pinata/prototype/parque/geo.ts')
    let under = 0
    const nT = park.trees.length / 4
    for (let t = 0; t < nT; t += 97) under += m.sample(2, park.trees[t * 4], park.trees[t * 4 + 1]) > 0.5 ? 1 : 0
    const tried = Math.ceil(nT / 97)
    assert.ok(under >= tried * 0.98, `shade > 0.5 under ${under} of ${tried} placed trees`)
    const holes = park.water.find((w) => w.name === 'Lago Aceración' && w.holes.length)?.holes ?? []
    assert.ok(holes.length >= 2, `${holes.length} islands`)
    for (const h of holes) {
      const [ix, iz] = Geo.centroid(h)
      assert.ok(Geo.inside([ix, iz], h), 'the island centroid is on the island')
      const trees = Array.from({ length: nT }, (_, t) => [park.trees[t * 4], park.trees[t * 4 + 1]]).filter(([x, z]) => Geo.inside([x, z], h)).length
      assert.ok(m.sample(2, ix, iz) < 0.1, `shade ${m.sample(2, ix, iz).toFixed(2)} on an island with ${trees} trees`)
    }
  })
  await check('ground map: a tree taken away takes its shade and its crown with it, and puts them back exactly', () => {
    const m = real
    const T = park0.trees
    const n = T.length / 4
    // a tree standing alone (none within 9 m), and the nearest other one
    let t = -1
    let other = -1
    for (let u = 0; u < n && t < 0; u += 7) {
      let best = Infinity
      let bu = -1
      for (let v = 0; v < n; v++) {
        if (v === u) continue
        const d = Math.hypot(T[v * 4] - T[u * 4], T[v * 4 + 1] - T[u * 4 + 1])
        if (d < best) [best, bu] = [d, v]
      }
      if (best >= 9 && best < 20) [t, other] = [u, bu]
    }
    assert.ok(t >= 0, 'a lone tree')
    const [x, z] = [T[t * 4], T[t * 4 + 1]]
    const [ox, oz] = [T[other * 4], T[other * 4 + 1]]
    const areas0 = m.areas.slice()
    const shade0 = m.sample(2, x, z)
    const crown0 = m.crownAt(x, z)
    const otherShade = m.sample(2, ox, oz)
    const otherCrown = m.crownAt(ox, oz)
    assert.ok(shade0 > 0.5 && crown0.cover > 0.9 && crown0.height > 3, `under it before: shade ${shade0.toFixed(2)}, crown ${JSON.stringify(crown0)}`)
    m.setTree(t, false)
    const shade1 = m.sample(2, x, z)
    const crown1 = m.crownAt(x, z)
    assert.ok(shade1 < 0.1, `shade ${shade1.toFixed(2)} where it stood`)
    assert.ok(crown1.cover === 0 && crown1.height === 0, `crown ${JSON.stringify(crown1)} where it stood`)
    // the patch uploaded is empty at its foot, and it covers its crown
    const p = m.lastPatch
    const g = m.crowns.grid
    const [i, j] = [Math.floor((x - g.x0) / g.cell), Math.floor((z - g.z0) / g.cell)]
    assert.ok(i >= p.i0 && j >= p.j0 && i < p.i0 + p.w && j < p.j0 + p.h, 'the patch holds its foot')
    const k = (j - p.j0) * p.w + (i - p.i0)
    assert.ok(p.out[k * 2] === 0 && p.out[k * 2 + 1] === 0, 'the patch is empty at its foot')
    // its neighbour keeps its own
    near(m.sample(2, ox, oz), otherShade, 1e-6, "the neighbour's shade")
    assert.deepEqual(m.crownAt(ox, oz), otherCrown, "the neighbour's crown")
    // only the shade's texels round it changed
    let changed = 0
    for (let q = 3; q < areas0.length; q += 4) if (areas0[q] !== m.areas[q]) changed++
    assert.ok(changed > 0 && changed < 400, `${changed} shade texels changed`)
    m.setTree(t, true)
    near(m.sample(2, x, z), shade0, 1e-6, 'the shade back')
    assert.deepEqual(m.crownAt(x, z), crown0, 'the crown back')
    assert.ok(m.areas.every((v, q) => v === areas0[q]), 'the areas map as it was, byte for byte')
    // the patch put back is the whole map's own bytes there
    const all = m.crowns.all()
    const b = m.lastPatch
    for (let r = 0; r < b.h; r++)
      for (let c = 0; c < b.w; c++)
        for (let ch = 0; ch < 2; ch++) assert.equal(b.out[(r * b.w + c) * 2 + ch], all[((b.j0 + r) * g.w + b.i0 + c) * 2 + ch], `patch texel ${c},${r}`)
    // a lost WebGL context that comes back: the crown map is made again, as it stands, and let go again once uploaded
    const tx = m.textures.crowns
    tx.image.data = null
    const v0 = tx.version
    m.restoreCrowns()
    assert.ok(tx.version > v0 && tx.image.data.every((v, q) => v === all[q]) && typeof tx.onUpdate === 'function', 'the crown map remade on restore')
    console.log(`     tree ${t} (${x.toFixed(0)}, ${z.toFixed(0)}): shade ${shade0.toFixed(2)} → ${shade1.toFixed(2)} → back; crown ${crown0.cover.toFixed(2)} / ${crown0.height.toFixed(1)} m → 0 → back; ${changed} shade texels, a ${b.w}×${b.h} crown patch`)
  })
  await check("ground map: the casters' mask is under the casting trees' crowns, round the sun's patch, and nowhere else", () => {
    const m = real
    const T = park0.trees
    const t = 100
    const [x, z] = [T[t * 4], T[t * 4 + 1]]
    m.moveCasters(x + 10, z)
    m.setCasters([t])
    assert.ok(m.flushCasters() && !m.flushCasters(), 'drawn once')
    const k = m.casters
    const at = (px, pz) => k.data[Math.floor((pz - k.z0) / m.castGrid.cell) * m.castGrid.n + Math.floor((px - k.x0) / m.castGrid.cell)]
    assert.equal(at(x, z), 255, 'under the caster')
    let any = 0
    for (let v = 0; v < k.data.length; v++) if (k.data[v]) any++
    const r = Gm.crownOf(T, t).r + 1.5
    assert.ok(any > 0 && any * m.castGrid.cell ** 2 < Math.PI * (r + 1) ** 2, `${any} texels`)
    m.setCasters([])
    m.flushCasters()
    assert.ok(k.data.every((v) => v === 0), 'none once it stops casting')
  })
} finally {
  await server.close()
}
if (failed) {
  console.log(`\n${failed} failed`)
  process.exit(1)
}
console.log('\nall passed')
