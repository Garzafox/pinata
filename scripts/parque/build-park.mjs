// PROTOTYPE tooling — builds Parque Fundidora's data for the game from OpenStreetMap (docs/reference/places/fundidora/
// osm.json and edge.json) and the traced satellite cover (cover-traced.png): the paths, plazas, water, buildings,
// chimneys, gates, avenues and trees, clipped, projected to metres and simplified, then picks the plot (the nearest
// clear spot to the meadow's centroid), applies the hand edits (scripts/parque/edits.ts) to the cover, scatters the
// trees, and writes everything in metres from the plot's centre: src/pinata/prototype/parque/data/park.json and cover.png.
// Offline and repeatable. usage: node scripts/parque/build-park.mjs
import fs from 'node:fs'
import pngjs from 'pngjs'
import { createServer } from 'vite'

const { PNG } = pngjs
const DATA = 'src/pinata/prototype/parque/data'
const PATH_WIDTH = { footway: 3, path: 2.5, cycleway: 3, steps: 3, pedestrian: 5, service: 7, track: 3, living_street: 6, residential: 7, unclassified: 7 }
const ROAD_WIDTH = { trunk: 20, trunk_link: 8, primary: 16, primary_link: 8, secondary: 12, secondary_link: 7, tertiary: 10, tertiary_link: 6 }

const server = await createServer({ configFile: false, logLevel: 'warn', appType: 'custom', server: { middlewareMode: true, hmr: false } })
const load = (p) => server.ssrLoadModule(p)
try {
  const G = await load('/src/pinata/prototype/parque/geo.ts')
  const F = await load('/scripts/parque/frame.ts')
  const S = await load('/scripts/parque/site.ts')
  const C = await load('/scripts/parque/cover.ts')
  const H = await load('/scripts/parque/heights.ts')
  const { EDITS } = await load('/scripts/parque/edits.ts')
  const { TREE_KINDS } = await load('/src/pinata/prototype/parque/data/types.ts')
  const osm = JSON.parse(fs.readFileSync('docs/reference/places/fundidora/osm.json', 'utf8'))
  const edge = JSON.parse(fs.readFileSync('docs/reference/places/fundidora/edge.json', 'utf8'))
  const frame = F.horno3Frame(osm)
  const P = (g) => frame.project(g.lat, g.lon)
  const line = (el) => el.geometry.map(P)
  const closed = (el) => el.geometry?.length > 3 && el.geometry[0].lat === el.geometry.at(-1).lat && el.geometry[0].lon === el.geometry.at(-1).lon

  // ── outlines (H3 frame: x east, z south of Horno 3) ──
  const fence = F.fenceRing(osm, frame.project)
  const walk = G.clipHalfPlane(fence, [1, 0], S.TAIL_CUT_E)
  const oriente = F.openRing(line(F.way(edge, S.ORIENTE_WAY)))
  const map = F.mapRect(fence)
  const traced = JSON.parse(fs.readFileSync(`${DATA}/cover-traced.json`, 'utf8'))
  if (JSON.stringify(traced.rect) !== JSON.stringify(map)) throw new Error('cover-traced.json is for another rectangle: re-run trace-cover.mjs')
  const bounds = { x0: map.x0 - S.RING, z0: map.z0 - S.RING, x1: map.x1 + S.RING, z1: map.z1 + S.RING }
  const inFence = (p) => G.inside(p, fence)
  const inBounds = (p) => p[0] >= bounds.x0 && p[0] <= bounds.x1 && p[1] >= bounds.z0 && p[1] <= bounds.z1

  // ── paths, plazas, avenues ──
  const paths = []
  const areas = []
  const roads = []
  const seenRoad = new Set()
  for (const el of osm.elements) {
    if (el.type !== 'way' || !el.tags || !el.geometry) continue
    const t = el.tags
    if ((t.highway === 'pedestrian' && t.area === 'yes') || (t.amenity === 'parking' && closed(el))) {
      const ring = F.openRing(line(el))
      if (inFence(G.centroid(ring))) areas.push({ ring: G.simplify(ring, 0.5), kind: t.amenity === 'parking' ? 'parking' : 'plaza' })
    } else if (PATH_WIDTH[t.highway]) {
      for (const run of G.clipLine(line(el), inFence)) paths.push({ line: G.simplify(run, 0.5), width: PATH_WIDTH[t.highway], kind: t.highway, surface: t.surface ?? null })
    }
  }
  for (const el of [...osm.elements, ...edge.elements]) {
    if (el.type !== 'way' || !el.geometry || !ROAD_WIDTH[el.tags?.highway] || seenRoad.has(el.id)) continue
    seenRoad.add(el.id)
    for (const run of G.clipLine(line(el), inBounds)) roads.push({ line: G.simplify(run, 1), width: ROAD_WIDTH[el.tags.highway], name: el.tags.name ?? null })
  }

  // ── water ──
  const water = []
  const addWater = (outers, inners, name) => {
    for (const o of outers) {
      const ring = G.clipRect(o, bounds)
      if (ring.length < 3 || G.area(ring) < 20) continue
      water.push({ ring: G.simplify([...ring, ring[0]], 0.3).slice(0, -1), holes: inners.filter((h) => G.inside(h[0], ring)), name })
    }
  }
  for (const el of osm.elements) {
    if (el.tags?.natural !== 'water') continue
    if (el.type === 'way' && closed(el)) addWater([F.openRing(line(el))], [], el.tags.name ?? null)
    if (el.type === 'relation') {
      const part = (role) => G.joinRings(el.members.filter((m) => m.role === role && m.geometry).map((m) => m.geometry.map(P)))
      addWater(part('outer'), part('inner'), el.tags.name ?? null)
    }
  }

  // ── buildings ──
  const buildings = []
  const seenBuilding = new Set()
  for (const el of [...osm.elements, ...edge.elements]) {
    if (el.type !== 'way' || !el.tags?.building || !closed(el) || seenBuilding.has(el.id)) continue
    seenBuilding.add(el.id)
    const ring = F.openRing(line(el))
    const c = G.centroid(ring)
    if (!inBounds(c)) continue
    const city = !inFence(c)
    const a = G.area(ring)
    const hero = H.HEROES[el.id] ?? null
    buildings.push({
      id: el.id,
      name: el.tags.name ?? null,
      ring: G.simplify([...ring, ring[0]], 0.3).slice(0, -1),
      height: H.HEIGHTS[el.id] ?? H.heightOf(el.tags, a, city, el.id),
      kind: hero ? 'hero' : el.tags.building === 'roof' ? 'canopy' : 'extruded',
      hero,
      city,
    })
  }

  // ── points: chimneys, gates, fountains ──
  const points = []
  for (const el of osm.elements) {
    const t = el.tags ?? {}
    if (el.type === 'node' && t.man_made === 'chimney') points.push({ kind: 'chimney', at: frame.project(el.lat, el.lon), name: t.name ?? null, height: H.CHIMNEY_HEIGHT })
    if (el.type === 'node' && t.amenity === 'fountain') points.push({ kind: 'fountain', at: frame.project(el.lat, el.lon), name: t.name ?? null, height: 0 })
    const gate = /^Acceso (\d+)/.exec(t.name ?? '')
    if (gate && !points.some((p) => p.kind === 'gate' && p.name === `A${gate[1]}`)) {
      const at = el.type === 'node' ? frame.project(el.lat, el.lon) : G.centroid(F.openRing(line(el)))
      points.push({ kind: 'gate', at, name: `A${gate[1]}`, height: 0 })
    }
  }
  for (const c of H.EXTRA_CHIMNEYS) points.push({ kind: 'chimney', at: [c.e, -c.n], name: c.name, height: H.CHIMNEY_HEIGHT })

  // ── indexes for "is anything here" ──
  const segs = new G.SegmentIndex()
  for (const p of [...paths, ...roads]) segs.addLine(p.line, p.width / 2)
  const solid = new G.RingIndex()
  for (const r of [...buildings.filter((b) => !b.city), ...water, ...areas]) solid.add(r.ring)

  // ── the cover, and picking the plot ──
  const img = PNG.sync.read(fs.readFileSync(`${DATA}/cover-traced.png`))
  const cw = img.width
  const ch = img.height
  const cover = new Uint8Array(cw * ch)
  for (let k = 0; k < cover.length; k++) cover[k] = Math.round(img.data[k * 4] / C.COVER_STEP)
  const cellOf = (p) => [Math.floor((p[0] - map.x0) / S.COVER_CELL), Math.floor((p[1] - map.z0) / S.COVER_CELL)]
  const coverAt = (p) => {
    const [i, j] = cellOf(p)
    return i < 0 || j < 0 || i >= cw || j >= ch ? -1 : cover[j * cw + i]
  }
  const clearAt = (c) => {
    let grass = 0
    let n = 0
    for (let z = -13; z <= 13; z += 1)
      for (let x = -13; x <= 13; x += 1) {
        const p = [c[0] + x, c[1] + z]
        if (!G.inside(p, walk) || segs.near(p) || solid.hit(p)) return false
        n++
        const k = coverAt(p)
        if (k === C.COVER.lawn || k === C.COVER.dry) grass++
      }
    return grass / n > 0.6
  }
  const seed = [S.PLOT_SEED.e, -S.PLOT_SEED.n]
  let plot = null
  for (let r = 0; r <= 120 && !plot; r += 4)
    for (let a = 0; a < Math.max(1, Math.round((2 * Math.PI * r) / 4)) && !plot; a++) {
      const t = (a / Math.max(1, Math.round((2 * Math.PI * r) / 4))) * Math.PI * 2
      const c = [Math.round(seed[0] + Math.cos(t) * r), Math.round(seed[1] + Math.sin(t) * r)]
      if (clearAt(c)) plot = c
    }
  if (!plot) throw new Error('no clear 26 m square within 120 m of the meadow seed: move PLOT_SEED in site.ts')

  // ── the edits (authored in the plot frame) ──
  const toH3 = (p) => [p[0] + plot[0], p[1] + plot[1]]
  const inShape = (e, p) => ('circle' in e ? Math.hypot(p[0] - toH3(e.circle.at)[0], p[1] - toH3(e.circle.at)[1]) <= e.circle.r : G.inside(p, e.polygon.map(toH3)))
  for (const e of EDITS) {
    for (let j = 0; j < ch; j++)
      for (let i = 0; i < cw; i++) {
        const p = [map.x0 + (i + 0.5) * S.COVER_CELL, map.z0 + (j + 0.5) * S.COVER_CELL]
        const k = j * cw + i
        if (e.op === 'sightline') {
          const to = e.to === 'horno3' ? [0, 0] : toH3(e.to)
          if (cover[k] === C.COVER.canopy && G.segDist(p, toH3(e.from), to) < e.width / 2) cover[k] = C.COVER.lawn
        } else if (inShape(e, p)) {
          if (e.op === 'lawn') cover[k] = C.COVER.lawn
          else if (e.op === 'grove') cover[k] = C.COVER.canopy
          else if (cover[k] === C.COVER.canopy) cover[k] = C.COVER.lawn
        }
      }
  }

  // ── trees ──
  const rand = G.rng(20260926)
  const density = (p) => {
    let n = 0
    let c = 0
    for (let dj = -2; dj <= 2; dj++)
      for (let di = -2; di <= 2; di++) {
        n++
        if (coverAt([p[0] + di * S.COVER_CELL, p[1] + dj * S.COVER_CELL]) === C.COVER.canopy) c++
      }
    return c / n
  }
  const waterEdges = new G.SegmentIndex()
  for (const w of water) for (let i = 0; i < w.ring.length; i++) waterEdges.add(w.ring[i], w.ring[(i + 1) % w.ring.length], 15)
  const treePad = new G.SegmentIndex()
  for (const p of [...paths, ...roads]) treePad.addLine(p.line, p.width / 2 + 1.5)
  const plotClear = (p) => Math.max(Math.abs(p[0] - plot[0]), Math.abs(p[1] - plot[1])) > 16
  const spots = G.poisson(
    map,
    5.5,
    (p) => inFence(p) && plotClear(p) && coverAt(p) === C.COVER.canopy && !treePad.near(p) && !solid.hit(p) && rand() < 0.1 + 0.9 * density(p),
    rand,
  )
  const trees = []
  for (const p of spots) {
    const d = density(p)
    const kind = waterEdges.near(p) ? 'sabino' : d < 0.45 ? 'paloVerde' : rand() < 0.65 ? 'encino' : 'anacahuita'
    const [lo, hi] = { sabino: [14, 20], encino: [9, 14], anacahuita: [5, 8], paloVerde: [5, 8] }[kind]
    trees.push(p[0], p[1], TREE_KINDS.indexOf(kind), lo + rand() * (hi - lo))
  }

  // ── into the plot frame, and out ──
  const sx = (p) => [p[0] - plot[0], p[1] - plot[1]]
  const sr = (r) => ({ x0: r.x0 - plot[0], z0: r.z0 - plot[1], x1: r.x1 - plot[0], z1: r.z1 - plot[1] })
  const ll = frame.unproject(plot[0], plot[1])
  for (let t = 0; t < trees.length; t += 4) {
    trees[t] -= plot[0]
    trees[t + 1] -= plot[1]
  }
  const park = {
    origin: { lat: ll.lat, lon: ll.lon, e: plot[0], n: -plot[1] },
    horno3: sx([0, 0]),
    map: { ...sr(map), cover: S.COVER_CELL },
    bounds: sr(bounds),
    fence: fence.map(sx),
    walk: walk.map(sx),
    oriente: oriente.map(sx),
    paths: paths.map((p) => ({ ...p, line: p.line.map(sx) })),
    areas: areas.map((a) => ({ ...a, ring: a.ring.map(sx) })),
    water: water.map((w) => ({ ...w, ring: w.ring.map(sx), holes: w.holes.map((h) => h.map(sx)) })),
    buildings: buildings.map((b) => ({ ...b, ring: b.ring.map(sx) })),
    points: points.map((p) => ({ ...p, at: sx(p.at) })),
    roads: roads.map((r) => ({ ...r, line: r.line.map(sx) })),
    trees,
  }
  const json = JSON.stringify(park, (k, v) => (typeof v === 'number' && k !== 'lat' && k !== 'lon' ? Math.round(v * 10) / 10 : v))
  fs.writeFileSync(`${DATA}/park.json`, json)
  const rgba = Buffer.alloc(cw * ch * 4)
  for (let k = 0; k < cover.length; k++) {
    rgba[k * 4] = rgba[k * 4 + 1] = rgba[k * 4 + 2] = cover[k] * C.COVER_STEP
    rgba[k * 4 + 3] = 255
  }
  fs.writeFileSync(`${DATA}/cover.png`, PNG.sync.write({ width: cw, height: ch, data: rgba }, { colorType: 0 }))
  console.log(
    `plot at ${plot[0]} E, ${-plot[1]} N of Horno 3 · ${paths.length} paths · ${areas.length} areas · ${roads.length} roads · ${water.length} water · ` +
      `${buildings.length} buildings (${buildings.filter((b) => b.city).length} city) · ${points.length} points · ${trees.length / 4} trees · ${(json.length / 1024).toFixed(0)} KB`,
  )
} finally {
  await server.close()
}
