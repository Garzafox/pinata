# Parque Fundidora (the real park, walkable) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A new route, `/prototype/parque`, where the gardener walks from a preset garden in the north-west meadow across the real Parque Fundidora at 1:1 scale. The park is laid out from OpenStreetMap and a satellite cover trace, with placeholder buildings and trees, and is measured to run within a phone's budget.

**Architecture:** Node scripts build the park once into committed data files:
- `park.json`: paths, water, buildings, trees and outlines, in metres from the plot's centre
- `cover.png`: lawn, dry grass, canopy or paving, every 2 m

The page loads both and turns them into a 1 m ground-map texture plus a walkable grid. It draws the ground in 64 m chunks at three levels of detail around the camera, with the jardín's ground paper extended to show paving, dry grass and shade. The jardín's heightfield, pieces, gardener, camera and perf panel are reused through a few small backwards-compatible hooks.

**Tech Stack:** React 19, React Three Fiber 9, drei, three 0.186, TanStack Router file routes, Vite 8. The Node scripts use `pngjs` and `jpeg-js` (new dev dependencies). Checks use `node:assert` with Vite's `ssrLoadModule`, as in `scripts/vestidor/check.mjs`. Headless runs use `playwright-core` with system Chrome.

**Spec:** [`docs/superpowers/specs/2026-09-26-fundidora-park-design.md`](../specs/2026-09-26-fundidora-park-design.md). Read it first.

**Scope of this plan:** build steps 1–2 of the spec's §4 (the data, then walking the flat park with placeholder buildings and trees), plus the phone benchmark. Steps 3–7 are look rounds decided by the user's picks, run with `mattpocock-skills:prototype` one at a time after this plan. Each gets its own short plan when it starts.

## Global Constraints

- **Code style:**
  - Every new file starts with a `// PROTOTYPE —` comment (`// PROTOTYPE tooling —` for scripts), written in the local style: plain sentences saying what the file is and why.
  - Imports between prototype modules are **relative** (`../jardin/terrain`). The check harness runs Vite with no config, so the `~` alias doesn't resolve there. The route file is the only place that uses `~/`.
  - Plain CSS modules, no Tailwind. After adding or changing a `.module.css`, run `node scripts/css-types.mjs`.
  - TypeScript is strict, with `noUncheckedIndexedAccess`: index reads need `!` or a guard.
- **Space:**
  - Real scale, in metres. North is −z, east is +x.
  - The world origin is the plot's centre. The data's "H3 frame" is metres east (x) and south (z) of Horno 3's footprint centroid, which is the research's frame with `n` negated.
- **Phone budget**, on an iPhone 14 Pro in the park view: ≤ ~300k triangles, ≤ ~120 draw calls, ≥ 45 fps while walking. The perf panel is always on the page (P toggles it).
- **Don't edit** `src/pinata/prototype/jardin/Garden.tsx` or `leafGround.ts`. The only jardín edits allowed are the four hooks in Task 5, each backwards-compatible.
- **Shared worktree:**
  - Other sessions commit to this branch in this directory. Stage only your own files and hunks, and never `git add -A`, `git add .`, stash or restore.
  - If a file mixes in someone else's uncommitted hunks, commit yours without touching the working tree: `git show HEAD:<file> > tmp`, apply your change to `tmp`, then `git update-index --cacheinfo 100644,$(git hash-object -w tmp),<file>`.
  - `src/routeTree.gen.ts` has a recipe of its own in Task 4.
- **Commits:** every commit message ends with a blank line and `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Type check:** `npx tsc --noEmit` may show errors in other sessions' files, for example `src/pinata/prototype/cascabel/`. Only errors in files this plan touches count.
- **Dev server:** usually already running on port 3003. If not, start it with `pnpm jardin` (it opens `/prototype/jardin`; navigate to `/prototype/parque`). TanStack Router regenerates `src/routeTree.gen.ts` when a route file appears.
- **Attributions** go in `docs/credits.md` only, not on the page.

## File Structure

**Created:**

| File | Responsibility |
| --- | --- |
| `src/pinata/prototype/parque/geo.ts` | Pure 2D geometry: projection, areas, centroids, point in polygon, clipping, simplifying, joining OSM ways, Poisson-disc sampling, segment and ring indexes. Shared by the scripts and the page. |
| `src/pinata/prototype/parque/data/types.ts` | The `ParkData` shape of `park.json`, and the tree kinds. |
| `src/pinata/prototype/parque/data/park.json` | Generated: the park, in the plot frame. |
| `src/pinata/prototype/parque/data/cover.png` | Generated: cover classes (lawn, dry, canopy, paved) every 2 m, with the hand edits applied. |
| `src/pinata/prototype/parque/data/cover-traced.png` + `.json` | Generated: the raw satellite trace, and its rectangle in the H3 frame. |
| `src/pinata/prototype/parque/load.ts` | The page's loader: fetches `park.json` and `cover.png`, builds the `GroundMap`. |
| `src/pinata/prototype/parque/groundMap.ts` | `GroundMap`: the 1 m RGBA ground map (paving, dry, canopy, water) plus the walkable grid. The pure class, and a browser rasteriser. |
| `src/pinata/prototype/parque/height.ts` | The park's ground height: the jardín's hills at the plot's edge, a gentle roll beyond, and the lake basins. Its normal. |
| `src/pinata/prototype/parque/chunks.ts` | The chunk grid, levels of detail with hysteresis, and chunk ground geometry (near and mid with skirts; far as one index-filtered mesh). |
| `src/pinata/prototype/parque/collar.ts` | The origin chunk: square loops from the plot's heightfield edge out to the chunk border. |
| `src/pinata/prototype/parque/levels.ts` | `useLevels`: every chunk's level from the camera, four times a second. |
| `src/pinata/prototype/parque/groundMaterial.ts` | The jardín's ground paper, extended with the ground map (paving, dry grass, shade, the city beyond). |
| `src/pinata/prototype/parque/ground.tsx` | `ParkGround`: the collar plus the near, mid and far ground meshes. |
| `src/pinata/prototype/parque/skyline.tsx` | The mountains at their real bearings. |
| `src/pinata/prototype/parque/lights.tsx` | `ParkLights`: sky, the park's fog, and a sun that follows the gardener. |
| `src/pinata/prototype/parque/water.tsx` | The lake, the fountains and the canal as water surfaces. |
| `src/pinata/prototype/parque/buildings.tsx` | Placeholder prisms (park, heroes, city), gate canopies, chimneys. |
| `src/pinata/prototype/parque/trees.tsx` | Placeholder cone trees, instanced per level. |
| `src/pinata/prototype/parque/edge.tsx` | The park fence, Zona Oriente's restoration fence, the avenues. |
| `src/pinata/prototype/parque/plot.tsx` | The preset garden: a heightfield with a pond, pieces, a water plane. |
| `src/pinata/prototype/parque/parkGrass.tsx` | Grass tufts in a window round the gardener, anywhere in the park. |
| `src/pinata/prototype/parque/fly.tsx` | The F key's fly-over camera. |
| `src/pinata/prototype/parque/bench.tsx` | `?bench=1`: a timed meadow, walk and fly-over, ending on results to copy. |
| `src/pinata/prototype/parque/DebugMap.tsx` | `?map=1`: the data top-down on a 2D canvas. |
| `src/pinata/prototype/parque/Park.tsx` | The page: loading, the debug map or the 3D scene, the HUD. |
| `src/pinata/prototype/parque/Park.module.css` (+ generated `.d.ts`) | The page's styles. |
| `src/routes/prototype.parque.tsx` | The route. |
| `scripts/parque/site.ts` | Constants: OSM ids, the plot's seed spot, the tail cut, margins, cells. |
| `scripts/parque/frame.ts` | The H3 frame from `osm.json`, the fence ring, the map rectangle. |
| `scripts/parque/cover.ts` | Tile maths, colour classification, the majority filter. |
| `scripts/parque/heights.ts` | Heights by OSM id, heroes, extra chimneys, the default height rule. |
| `scripts/parque/edits.ts` | The hand-edited layer over the cover. |
| `scripts/parque/trace-cover.mjs` | Satellite to `cover-traced.png`. |
| `scripts/parque/build-park.mjs` | OSM plus the cover to `park.json` and `cover.png`. |
| `scripts/parque/check.mjs` | All checks: unit tests of the pure modules, and data checks. |
| `scripts/parque/walk.mjs` | Headless: the bench, a walk check, screenshots from fixed viewpoints. |
| `docs/reference/places/fundidora/edge.json` | The saved Overpass pull around the park. |
| `docs/credits.md` | Every source to credit in the game. |

**Modified:**

| File | Change |
| --- | --- |
| `package.json`, `pnpm-lock.yaml` | Dev dependencies `pngjs` and `jpeg-js`. |
| `docs/reference/places/fundidora/README.md` | §1.2: the edge query next to the first. |
| `src/pinata/prototype/jardin/skirt.ts` | Export `loopGeometry(loops, height, normal)`. `skirtGeometry()` is unchanged. |
| `src/pinata/prototype/jardin/grass.tsx` | `export` on `tuftGeometry`. |
| `src/pinata/prototype/jardin/gardener.tsx` | Optional `world` prop: ground height and walkability beyond the plot. |
| `src/pinata/prototype/jardin/quality.tsx` | `BlobShadows`: optional `ground` prop. |
| `src/routeTree.gen.ts` | Generated; only the parque hunks are staged. |
| `docs/game-vision.md` | §4 step 1 status, §2's park paragraph. |
| `docs/superpowers/specs/2026-09-26-fundidora-park-design.md` | The deviations listed at the end of this plan (already applied with the plan's commit). |

---

### Task 1: Shared geometry, the site frame and the edge data

**Files:**
- Create: `src/pinata/prototype/parque/geo.ts`, `scripts/parque/site.ts`, `scripts/parque/frame.ts`, `scripts/parque/check.mjs`, `docs/reference/places/fundidora/edge.json`
- Modify: `package.json` / `pnpm-lock.yaml` (dev dependencies), `docs/reference/places/fundidora/README.md` §1.2

**Interfaces:**
- Produces:
  - **`geo.ts`:**
    - `type XZ = [number, number]`, `type Ring = XZ[]` (open: last ≠ first), `interface Rect { x0: number; z0: number; x1: number; z1: number }`
    - projection: `metresPerDegree(lat)`, `projector(origin): (lat, lon) => XZ`, `unprojector(origin): (x, z) => { lat, lon }`
    - rings: `area(ring)`, `centroid(ring): XZ`, `inside(p, ring)`, `bbox(points): Rect`
    - lines: `segDist(p, a, b)`, `simplify(line, tol)`, `clipHalfPlane(ring, n: XZ, c)`, `clipRect(ring, r)`, `clipLine(line, keep: (p) => boolean): XZ[][]`, `joinRings(parts: XZ[][]): Ring[]`
    - sampling: `rng(seed): () => number`, `poisson(rect, r, accept, rand, tries?): XZ[]`
    - indexes: `class SegmentIndex { add(a, b, pad); addLine(line, pad); near(p) }`, `class RingIndex { add(ring); hit(p) }`
  - **`site.ts`:** `FENCE_WAY`, `HORNO3_WAY`, `ORIENTE_WAY`, `PLOT_SEED`, `TAIL_CUT_E`, `MAP_MARGIN`, `COVER_CELL`, `RING`
  - **`frame.ts`:**
    - `type Osm`, `way(osm, id)`, `openRing(points)`
    - `horno3Frame(osm): { origin, project, unproject }`
    - `fenceRing(osm, project): Ring`, `mapRect(fence): Rect`

- [ ] **Step 1: Add the PNG and JPEG libraries**

Run: `pnpm add -D pngjs jpeg-js`
Expected: both appear in `package.json` `devDependencies`. Run `git diff package.json` and check that nothing else changed.

- [ ] **Step 2: Save the edge data and record its query**

The query below was checked on 2026-09-26: it returned 842 elements, 578 buildings and 259 roads, including Arena Monterrey (way 476715983), Cintermex (way 30987005) and Parque Fiesta Aventuras (way 30988074). `overpass-api.de` and `overpass.private.coffee` were failing that day; the mail.ru mirror worked.

```bash
cat > /tmp/edge.overpassql <<'EOF'
[out:json][timeout:120][bbox:25.6689,-100.3013,25.6854,-100.2743];
(
  way[building];
  way[highway~"^(trunk|primary|secondary|tertiary|trunk_link|primary_link|secondary_link)$"];
  way(30988074);
  way[leisure=stadium];
  nwr[name~"Arena Monterrey|Cintermex|CINTERMEX"];
);
out body geom;
EOF
curl -s -m 150 --data-urlencode data@/tmp/edge.overpassql https://maps.mail.ru/osm/tools/overpass/api/interpreter -o docs/reference/places/fundidora/edge.json
node -e 'const d=require("./docs/reference/places/fundidora/edge.json");console.log(d.elements.length, d.elements.some(e=>e.id===476715983), d.elements.some(e=>e.id===30988074))'
```

Expected: about 840 elements, then `true true`. If the mirror fails, try `https://overpass-api.de/api/interpreter`, then `https://overpass.private.coffee/api/interpreter`.

Then add this to `docs/reference/places/fundidora/README.md` at the end of §1.2, after the "Caveat" bullet list and before `#### Feature counts`:

````markdown
- **The edge pull** (`edge.json`, 2026-09-26, via the maps.mail.ru mirror): what lies round the park, for the game's city ring. It covers the buildings and the avenues in a box about 300 m past the park's bounding box, the former Plaza Sésamo (way 30988074), Arena Monterrey (way 476715983) and Cintermex (way 30987005).

```overpassql
[out:json][timeout:120][bbox:25.6689,-100.3013,25.6854,-100.2743];
(
  way[building];
  way[highway~"^(trunk|primary|secondary|tertiary|trunk_link|primary_link|secondary_link)$"];
  way(30988074);
  way[leisure=stadium];
  nwr[name~"Arena Monterrey|Cintermex|CINTERMEX"];
);
out body geom;
```
````

- [ ] **Step 3: Write the check harness with the failing geometry tests**

Create `scripts/parque/check.mjs`:

```js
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
} finally {
  await server.close()
}
if (failed) {
  console.log(`\n${failed} failed`)
  process.exit(1)
}
console.log('\nall passed')
```

Later tasks add their checks **inside the `try` block, before `} finally {`**, as a new `// ── name ──` section.

- [ ] **Step 4: Run the checks to see them fail**

Run: `node scripts/parque/check.mjs`
Expected: it fails while loading `/src/pinata/prototype/parque/geo.ts`, because the file doesn't exist yet.

- [ ] **Step 5: Write `geo.ts`**

Create `src/pinata/prototype/parque/geo.ts`:

```ts
// PROTOTYPE — plain 2D geometry for Parque Fundidora's data, shared by the scripts that build it (scripts/parque) and
// the page. Points are [x, z] in metres: x east, z south (north is −z, as in the scene). Rings are open (the last point
// isn't the first again). No imports, so the scripts can load it through Vite without the app's config.

export type XZ = [number, number]
export type Ring = XZ[]
export interface Rect {
  x0: number
  z0: number
  x1: number
  z1: number
}

/** metres per degree of latitude and of longitude at a latitude (WGS84) */
export function metresPerDegree(lat: number) {
  const p = (lat * Math.PI) / 180
  return {
    lat: 111132.92 - 559.82 * Math.cos(2 * p) + 1.175 * Math.cos(4 * p),
    lon: 111412.84 * Math.cos(p) - 93.5 * Math.cos(3 * p),
  }
}

/** lat/lon → metres from `origin` (a flat projection: centimetres off over the park's 2 km) */
export function projector(origin: { lat: number; lon: number }) {
  const k = metresPerDegree(origin.lat)
  return (lat: number, lon: number): XZ => [(lon - origin.lon) * k.lon, -(lat - origin.lat) * k.lat]
}

/** metres from `origin` → lat/lon (the projector's inverse) */
export function unprojector(origin: { lat: number; lon: number }) {
  const k = metresPerDegree(origin.lat)
  return (x: number, z: number) => ({ lat: origin.lat - z / k.lat, lon: origin.lon + x / k.lon })
}

export function area(ring: Ring) {
  let s = 0
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) s += ring[j]![0] * ring[i]![1] - ring[i]![0] * ring[j]![1]
  return Math.abs(s) / 2
}

export function centroid(ring: Ring): XZ {
  let a = 0
  let cx = 0
  let cz = 0
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x0, z0] = ring[j]!
    const [x1, z1] = ring[i]!
    const f = x0 * z1 - x1 * z0
    a += f
    cx += (x0 + x1) * f
    cz += (z0 + z1) * f
  }
  if (Math.abs(a) < 1e-9) {
    const n = ring.length || 1
    return [ring.reduce((s, p) => s + p[0], 0) / n, ring.reduce((s, p) => s + p[1], 0) / n]
  }
  return [cx / (3 * a), cz / (3 * a)]
}

/** is p inside the ring (even–odd) */
export function inside(p: XZ, ring: Ring) {
  const [x, z] = p
  let c = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i]!
    const [xj, zj] = ring[j]!
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c
  }
  return c
}

export function bbox(points: XZ[]): Rect {
  const r = { x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity }
  for (const [x, z] of points) {
    r.x0 = Math.min(r.x0, x)
    r.z0 = Math.min(r.z0, z)
    r.x1 = Math.max(r.x1, x)
    r.z1 = Math.max(r.z1, z)
  }
  return r
}

/** distance from p to the segment a–b */
export function segDist(p: XZ, a: XZ, b: XZ) {
  const dx = b[0] - a[0]
  const dz = b[1] - a[1]
  const l2 = dx * dx + dz * dz
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2)) : 0
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz)
}

/** Douglas–Peucker: the fewest points that keep the line within `tol` of where it was */
export function simplify(line: XZ[], tol: number): XZ[] {
  if (line.length < 3) return line.slice()
  let worst = 0
  let at = 0
  for (let i = 1; i < line.length - 1; i++) {
    const d = segDist(line[i]!, line[0]!, line[line.length - 1]!)
    if (d > worst) {
      worst = d
      at = i
    }
  }
  if (worst <= tol) return [line[0]!, line[line.length - 1]!]
  return [...simplify(line.slice(0, at + 1), tol).slice(0, -1), ...simplify(line.slice(at), tol)]
}

/** the part of a polygon where n·p ≥ c (Sutherland–Hodgman against one line) */
export function clipHalfPlane(ring: Ring, n: XZ, c: number): Ring {
  const out: Ring = []
  const d = (p: XZ) => p[0] * n[0] + p[1] * n[1] - c
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const b = ring[(i + 1) % ring.length]!
    const da = d(a)
    const db = d(b)
    if (da >= 0) out.push(a)
    if (da >= 0 !== db >= 0) {
      const t = da / (da - db)
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
    }
  }
  return out
}

export function clipRect(ring: Ring, r: Rect): Ring {
  let out = clipHalfPlane(ring, [1, 0], r.x0)
  out = clipHalfPlane(out, [-1, 0], -r.x1)
  out = clipHalfPlane(out, [0, 1], r.z0)
  return clipHalfPlane(out, [0, -1], -r.z1)
}

/** the runs of a line that `keep` (judged at each segment's middle; OSM lines are noded densely enough for that) */
export function clipLine(line: XZ[], keep: (p: XZ) => boolean): XZ[][] {
  const runs: XZ[][] = []
  let run: XZ[] | null = null
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i]!
    const b = line[i + 1]!
    if (keep([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])) {
      if (!run) {
        run = [a]
        runs.push(run)
      }
      run.push(b)
    } else run = null
  }
  return runs
}

/** OSM multipolygon members (open ways) joined end to end into closed rings; what never closes is dropped */
export function joinRings(parts: XZ[][]): Ring[] {
  const eq = (a: XZ, b: XZ) => Math.abs(a[0] - b[0]) < 0.01 && Math.abs(a[1] - b[1]) < 0.01
  const left = parts.map((p) => p.slice())
  const rings: Ring[] = []
  while (left.length) {
    let cur = left.shift()!
    let grown = true
    while (!eq(cur[0]!, cur[cur.length - 1]!) && grown) {
      grown = false
      for (let i = 0; i < left.length; i++) {
        const p = left[i]!
        const end = cur[cur.length - 1]!
        if (eq(end, p[0]!)) cur = cur.concat(p.slice(1))
        else if (eq(end, p[p.length - 1]!)) cur = cur.concat(p.slice(0, -1).reverse())
        else continue
        left.splice(i, 1)
        grown = true
        break
      }
    }
    if (cur.length > 3 && eq(cur[0]!, cur[cur.length - 1]!)) rings.push(cur.slice(0, -1))
  }
  return rings
}

/** a seeded random in [0, 1) (the jardín's generator) */
export function rng(seed: number) {
  let s = seed % 2147483647
  if (s <= 0) s += 2147483646
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
}

/**
 * Poisson-disc points (Bridson): no two closer than r, each one `accept`ed. Seeded from a lattice every 4r so separate
 * groves each get started; deterministic for a given `rand`.
 */
export function poisson(rect: Rect, r: number, accept: (p: XZ) => boolean, rand: () => number, tries = 20): XZ[] {
  const cell = r / Math.SQRT2
  const gw = Math.ceil((rect.x1 - rect.x0) / cell)
  const gh = Math.ceil((rect.z1 - rect.z0) / cell)
  const grid = new Int32Array(gw * gh).fill(-1)
  const pts: XZ[] = []
  const active: number[] = []
  const gi = (p: XZ) => [Math.floor((p[0] - rect.x0) / cell), Math.floor((p[1] - rect.z0) / cell)] as const
  const fits = (p: XZ) => {
    if (p[0] < rect.x0 || p[1] < rect.z0 || p[0] >= rect.x1 || p[1] >= rect.z1) return false
    const [i, j] = gi(p)
    for (let dj = -2; dj <= 2; dj++)
      for (let di = -2; di <= 2; di++) {
        const a = i + di
        const b = j + dj
        if (a < 0 || b < 0 || a >= gw || b >= gh) continue
        const k = grid[b * gw + a]!
        if (k >= 0 && Math.hypot(pts[k]![0] - p[0], pts[k]![1] - p[1]) < r) return false
      }
    return true
  }
  const add = (p: XZ) => {
    pts.push(p)
    active.push(pts.length - 1)
    const [i, j] = gi(p)
    grid[j * gw + i] = pts.length - 1
  }
  for (let z = rect.z0 + r / 2; z < rect.z1; z += r * 4)
    for (let x = rect.x0 + r / 2; x < rect.x1; x += r * 4) {
      const p: XZ = [x + (rand() - 0.5) * r, z + (rand() - 0.5) * r]
      if (fits(p) && accept(p)) add(p)
    }
  while (active.length) {
    const k = Math.floor(rand() * active.length)
    const c = pts[active[k]!]!
    let placed = false
    for (let t = 0; t < tries; t++) {
      const a = rand() * Math.PI * 2
      const d = r * (1 + rand())
      const p: XZ = [c[0] + Math.cos(a) * d, c[1] + Math.sin(a) * d]
      if (fits(p) && accept(p)) {
        add(p)
        placed = true
        break
      }
    }
    if (!placed) active.splice(k, 1)
  }
  return pts
}

/** segments bucketed by a grid, for "is this point within a path's half-width" over thousands of segments */
export class SegmentIndex {
  private cells = new Map<string, { a: XZ; b: XZ; pad: number }[]>()
  constructor(private cell = 16) {}
  add(a: XZ, b: XZ, pad: number) {
    const s = { a, b, pad }
    const i0 = Math.floor((Math.min(a[0], b[0]) - pad) / this.cell)
    const i1 = Math.floor((Math.max(a[0], b[0]) + pad) / this.cell)
    const j0 = Math.floor((Math.min(a[1], b[1]) - pad) / this.cell)
    const j1 = Math.floor((Math.max(a[1], b[1]) + pad) / this.cell)
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const k = `${i},${j}`
        const list = this.cells.get(k)
        if (list) list.push(s)
        else this.cells.set(k, [s])
      }
  }
  addLine(line: XZ[], pad: number) {
    for (let i = 0; i < line.length - 1; i++) this.add(line[i]!, line[i + 1]!, pad)
  }
  /** is p within any segment's pad */
  near(p: XZ) {
    const list = this.cells.get(`${Math.floor(p[0] / this.cell)},${Math.floor(p[1] / this.cell)}`)
    return !!list && list.some((s) => segDist(p, s.a, s.b) < s.pad)
  }
}

/** polygons bucketed by their bounding boxes, for "is this point inside any building / pond" */
export class RingIndex {
  private cells = new Map<string, Ring[]>()
  constructor(private cell = 32) {}
  add(ring: Ring) {
    const b = bbox(ring)
    for (let j = Math.floor(b.z0 / this.cell); j <= Math.floor(b.z1 / this.cell); j++)
      for (let i = Math.floor(b.x0 / this.cell); i <= Math.floor(b.x1 / this.cell); i++) {
        const k = `${i},${j}`
        const list = this.cells.get(k)
        if (list) list.push(ring)
        else this.cells.set(k, [ring])
      }
  }
  hit(p: XZ) {
    const list = this.cells.get(`${Math.floor(p[0] / this.cell)},${Math.floor(p[1] / this.cell)}`)
    return !!list && list.some((r) => inside(p, r))
  }
}
```

- [ ] **Step 6: Run the checks to see them pass**

Run: `node scripts/parque/check.mjs`
Expected: every `geo:` line prints `ok`, and the run ends with `all passed`.

- [ ] **Step 7: Write the site constants and the frame**

Create `scripts/parque/site.ts`:

```ts
// PROTOTYPE tooling — where Parque Fundidora sits in the game's world (docs/superpowers/specs/2026-09-26-fundidora-park-design.md).
// Offsets are the research's: metres east (e) and north (n) of Horno 3's footprint centroid
// (docs/reference/places/fundidora/README.md).

/** the park polygon (leisure=park), Horno 3's footprint, and the former Plaza Sésamo (Zona Oriente, kept free) */
export const FENCE_WAY = 30987006
export const HORNO3_WAY = 532336753
export const ORIENTE_WAY = 30988074
/** where to start looking for the plot: the NW meadow's centroid (research §3 #2); build-park picks the nearest clear spot */
export const PLOT_SEED = { e: -160, n: 550 }
/** the main body is the park east of this (m east of Horno 3); west of it is the Santa Lucía tail, seen but not walked */
export const TAIL_CUT_E = -520
/** how far past the fence's bounding box the ground map (and the satellite cover) reach (m) */
export const MAP_MARGIN = 60
/** the cover's cell (m); the ground map's is 1 m */
export const COVER_CELL = 2
/** how far past the ground map the city ring reaches (m) */
export const RING = 400
```

Create `scripts/parque/frame.ts`:

```ts
// PROTOTYPE tooling — the frame every park offset is in: metres east (x) and south (z) of Horno 3's footprint centroid,
// worked out from osm.json, and the rectangle the ground map and the satellite cover span.
import { type Rect, type Ring, type XZ, bbox, centroid, projector, unprojector } from '../../src/pinata/prototype/parque/geo'
import { COVER_CELL, FENCE_WAY, HORNO3_WAY, MAP_MARGIN } from './site'

export interface LatLon {
  lat: number
  lon: number
}
export interface El {
  type: 'node' | 'way' | 'relation'
  id: number
  tags?: Record<string, string>
  lat?: number
  lon?: number
  geometry?: LatLon[]
  members?: { type: string; ref: number; role: string; geometry?: LatLon[] }[]
}
export interface Osm {
  elements: El[]
}

/** the research's figure for Horno 3's centroid, only used to find the exact one */
const ROUGH_HORNO3 = { lat: 25.67637, lon: -100.28281 }

export function way(osm: Osm, id: number): El & { geometry: LatLon[] } {
  const w = osm.elements.find((e) => e.type === 'way' && e.id === id)
  if (!w?.geometry) throw new Error(`way ${id} is missing from the OSM data`)
  return w as El & { geometry: LatLon[] }
}

/** a closed OSM ring (last point = first) made open */
export function openRing(points: XZ[]): Ring {
  const a = points[0]
  const b = points[points.length - 1]
  return a && b && a[0] === b[0] && a[1] === b[1] ? points.slice(0, -1) : points
}

export function horno3Frame(osm: Osm) {
  const rough = projector(ROUGH_HORNO3)
  const footprint = openRing(way(osm, HORNO3_WAY).geometry.map((g) => rough(g.lat, g.lon)))
  const [cx, cz] = centroid(footprint)
  const origin = unprojector(ROUGH_HORNO3)(cx, cz)
  return { origin, project: projector(origin), unproject: unprojector(origin) }
}

export function fenceRing(osm: Osm, project: (lat: number, lon: number) => XZ): Ring {
  return openRing(way(osm, FENCE_WAY).geometry.map((g) => project(g.lat, g.lon)))
}

/** the fence's bounding box and a margin, snapped out to whole cover cells */
export function mapRect(fence: Ring): Rect {
  const b = bbox(fence)
  const snap = (v: number, up: boolean) => (up ? Math.ceil(v / COVER_CELL) : Math.floor(v / COVER_CELL)) * COVER_CELL
  return { x0: snap(b.x0 - MAP_MARGIN, false), z0: snap(b.z0 - MAP_MARGIN, false), x1: snap(b.x1 + MAP_MARGIN, true), z1: snap(b.z1 + MAP_MARGIN, true) }
}
```

- [ ] **Step 8: Add a frame check, run it**

Add to `check.mjs`, in a new section before `} finally {`:

```js
  // ── frame.ts ────────────────────────────────────────────────────────────────────────────────────────────────────
  const F = await load('/scripts/parque/frame.ts')
  const osm = JSON.parse(fs.readFileSync('docs/reference/places/fundidora/osm.json', 'utf8'))
  const frame = F.horno3Frame(osm)
  await check('frame: Horno 3 is where the research puts it, the fence is ~108 ha', () => {
    near(frame.origin.lat, 25.67637, 0.0001, 'lat')
    near(frame.origin.lon, -100.28281, 0.0001, 'lon')
    near(G.area(F.fenceRing(osm, frame.project)) / 1e4, 108, 5, 'fence ha')
  })
```

Run: `node scripts/parque/check.mjs`
Expected: all passed.

- [ ] **Step 9: Commit**

```bash
git add package.json pnpm-lock.yaml src/pinata/prototype/parque/geo.ts scripts/parque/site.ts scripts/parque/frame.ts scripts/parque/check.mjs docs/reference/places/fundidora/edge.json docs/reference/places/fundidora/README.md
git diff --cached --stat
git commit -m "Parque: shared 2D geometry, the Horno 3 frame, and the OSM pull round the park

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Before committing, check in the `--stat` that only these files are staged. If `package.json` or `pnpm-lock.yaml` held someone else's changes, stage only your hunks with the Global Constraints recipe.

---

### Task 2: The satellite cover trace

**Files:**
- Create: `scripts/parque/cover.ts`, `scripts/parque/trace-cover.mjs`, and the generated `src/pinata/prototype/parque/data/cover-traced.png` and `cover-traced.json`
- Modify: `scripts/parque/check.mjs`

**Interfaces:**
- Consumes: `horno3Frame`, `fenceRing`, `mapRect` (Task 1); `COVER_CELL` from `site.ts`.
- Produces:
  - **`cover.ts`:** `COVER = { lawn: 0, dry: 1, canopy: 2, paved: 3 }`, `COVER_STEP = 60` (grey value = class × 60 in the PNGs), `Z = 18`, `lonLatToPixel(lat, lon, z?): [number, number]`, `classify(r, g, b): number`, `majority(grid, w, h): Uint8Array`
  - **`cover-traced.json`:** `{ rect: Rect /* H3 frame */, cell: 2, w, h, source, traced }`. `cover-traced.png` is grey, `w × h`, with value = class × 60.

- [ ] **Step 1: Write the failing tests for classification and tile maths**

Add to `check.mjs` (a new section):

```js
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
```

Run: `node scripts/parque/check.mjs`
Expected: fails loading `/scripts/parque/cover.ts`.

- [ ] **Step 2: Write `cover.ts`**

```ts
// PROTOTYPE tooling — reading the satellite: which Esri tile pixel a point falls on, what a pixel's colour says the
// ground is (lawn, dry grass, tree canopy, or paved: roofs, paths, plazas, bare ground), and a majority filter that
// tidies the result. Water isn't read from the colours: it comes from OpenStreetMap.

export const COVER = { lawn: 0, dry: 1, canopy: 2, paved: 3 } as const
/** a class's grey value in the cover PNGs */
export const COVER_STEP = 60
/** the imagery's zoom: ~0.54 m a pixel at Monterrey's latitude */
export const Z = 18

/** lat/lon → global pixel coordinates at zoom z (Web Mercator, 256 px tiles) */
export function lonLatToPixel(lat: number, lon: number, z = Z): [number, number] {
  const n = 256 * 2 ** z
  const r = (lat * Math.PI) / 180
  return [((lon + 180) / 360) * n, ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n]
}

/** a pixel's class from its colour (thresholds read off the meadow's tile: tan grass, green patches, dark trees, white paths) */
export function classify(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const v = max / 255
  const s = max ? (max - min) / max : 0
  if (s < 0.14 || v > 0.82) return COVER.paved
  if (g >= r && g > b) return v < 0.4 ? COVER.canopy : COVER.lawn
  if (r > b + 10) return v < 0.3 ? COVER.canopy : COVER.dry
  return COVER.paved
}

/** each cell takes the commonest class of the 3 × 3 round it (ties keep their own) */
export function majority(grid: Uint8Array, w: number, h: number): Uint8Array {
  const out = new Uint8Array(grid.length)
  const count = new Int32Array(4)
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      count.fill(0)
      for (let dj = -1; dj <= 1; dj++)
        for (let di = -1; di <= 1; di++) {
          const a = Math.min(w - 1, Math.max(0, i + di))
          const b = Math.min(h - 1, Math.max(0, j + dj))
          count[grid[b * w + a]!]!++
        }
      const own = grid[j * w + i]!
      let best = own
      for (let c = 0; c < 4; c++) if (count[c]! > count[best]!) best = c
      out[j * w + i] = best
    }
  return out
}
```

Run: `node scripts/parque/check.mjs`
Expected: the `cover:` checks pass.

- [ ] **Step 3: Write the trace script**

Create `scripts/parque/trace-cover.mjs`:

```js
// PROTOTYPE tooling — traces what covers the ground in Parque Fundidora from Esri World Imagery: every 2 m cell over the
// park's bounding box (and a margin) classed as lawn, dry grass, canopy or paved (scripts/parque/cover.ts), tidied with a
// majority filter, and written as src/pinata/prototype/parque/data/cover-traced.png (grey: class × 60) with its rectangle
// in cover-traced.json. The tiles are downloaded once into $PARQUE_TILES (default: the OS temp folder) and never
// committed; only the classification is kept. Run it once; build-park.mjs does the rest offline.
// usage: node scripts/parque/trace-cover.mjs
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import jpeg from 'jpeg-js'
import pngjs from 'pngjs'
import { createServer } from 'vite'

const { PNG } = pngjs
const OUT = 'src/pinata/prototype/parque/data'
const server = await createServer({ configFile: false, logLevel: 'warn', appType: 'custom', server: { middlewareMode: true, hmr: false } })
const load = (p) => server.ssrLoadModule(p)
try {
  const F = await load('/scripts/parque/frame.ts')
  const C = await load('/scripts/parque/cover.ts')
  const S = await load('/scripts/parque/site.ts')
  const osm = JSON.parse(fs.readFileSync('docs/reference/places/fundidora/osm.json', 'utf8'))
  const frame = F.horno3Frame(osm)
  const rect = F.mapRect(F.fenceRing(osm, frame.project))
  const cell = S.COVER_CELL
  const w = Math.round((rect.x1 - rect.x0) / cell)
  const h = Math.round((rect.z1 - rect.z0) / cell)

  // the tiles under the rectangle
  const pix = (x, z) => {
    const ll = frame.unproject(x, z)
    return C.lonLatToPixel(ll.lat, ll.lon)
  }
  const [ax, ay] = pix(rect.x0, rect.z0)
  const [bx, by] = pix(rect.x1, rect.z1)
  const tx0 = Math.floor(Math.min(ax, bx) / 256) - 1
  const tx1 = Math.floor(Math.max(ax, bx) / 256) + 1
  const ty0 = Math.floor(Math.min(ay, by) / 256) - 1
  const ty1 = Math.floor(Math.max(ay, by) / 256) + 1
  const dir = process.env.PARQUE_TILES ?? path.join(os.tmpdir(), 'parque-tiles')
  fs.mkdirSync(dir, { recursive: true })
  const tiles = new Map()
  const get = async (tx, ty) => {
    const file = path.join(dir, `${C.Z}-${tx}-${ty}.jpg`)
    if (!fs.existsSync(file)) {
      const url = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${C.Z}/${ty}/${tx}`
      const res = await fetch(url, { headers: { 'User-Agent': 'portfolio-pinata prototype (one-off ground cover trace)' } })
      if (!res.ok) throw new Error(`tile ${tx},${ty}: HTTP ${res.status}`)
      fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()))
    }
    tiles.set(`${tx},${ty}`, jpeg.decode(fs.readFileSync(file), { useTArray: true }))
  }
  const jobs = []
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) jobs.push([tx, ty])
  console.log(`${jobs.length} tiles → ${dir}`)
  for (let i = 0; i < jobs.length; i += 6) await Promise.all(jobs.slice(i, i + 6).map(([tx, ty]) => get(tx, ty)))

  const rgb = (gx, gy) => {
    const t = tiles.get(`${Math.floor(gx / 256)},${Math.floor(gy / 256)}`)
    const k = ((Math.floor(gy) % 256) * 256 + (Math.floor(gx) % 256)) * 4
    return [t.data[k], t.data[k + 1], t.data[k + 2]]
  }
  const grid = new Uint8Array(w * h)
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const [gx, gy] = pix(rect.x0 + (i + 0.5) * cell, rect.z0 + (j + 0.5) * cell)
      // the cell's ~3 × 3 imagery pixels, averaged
      let r = 0
      let g = 0
      let b = 0
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const c = rgb(gx + dx, gy + dy)
          r += c[0]
          g += c[1]
          b += c[2]
        }
      grid[j * w + i] = C.classify(r / 9, g / 9, b / 9)
    }
  const clean = C.majority(C.majority(grid, w, h), w, h)

  const rgba = Buffer.alloc(w * h * 4)
  for (let k = 0; k < w * h; k++) {
    const v = clean[k] * C.COVER_STEP
    rgba[k * 4] = rgba[k * 4 + 1] = rgba[k * 4 + 2] = v
    rgba[k * 4 + 3] = 255
  }
  fs.mkdirSync(OUT, { recursive: true })
  fs.writeFileSync(path.join(OUT, 'cover-traced.png'), PNG.sync.write({ width: w, height: h, data: rgba }, { colorType: 0 }))
  fs.writeFileSync(path.join(OUT, 'cover-traced.json'), `${JSON.stringify({ rect, cell, w, h, source: `Esri World Imagery, zoom ${C.Z}`, traced: new Date().toISOString().slice(0, 10) }, null, 2)}\n`)
  const share = [0, 0, 0, 0]
  for (const c of clean) share[c]++
  console.log(`cover ${w} × ${h}: lawn ${(share[0] / clean.length * 100).toFixed(0)}% · dry ${(share[1] / clean.length * 100).toFixed(0)}% · canopy ${(share[2] / clean.length * 100).toFixed(0)}% · paved ${(share[3] / clean.length * 100).toFixed(0)}%`)
} finally {
  await server.close()
}
```

- [ ] **Step 4: Run it**

Run: `node scripts/parque/trace-cover.mjs`
Expected: about 170–250 tiles, then a line like `cover 1115 × 670: lawn …% · dry …% · canopy …% · paved …%`. Every class should be above 5%. Open `src/pinata/prototype/parque/data/cover-traced.png` with the Read tool and check it shows the park's shape: dark (lawn) meadows, the woods, and light paved lots.

- [ ] **Step 5: Add the calibration checks and run them**

Add to `check.mjs`. This helper reads a cover PNG and its rectangle; the data checks in Task 3 reuse it.

```js
  // ── the traced cover ────────────────────────────────────────────────────────────────────────────────────────────
  const { PNG } = (await import('pngjs')).default
  const readCover = (png, rect) => {
    const img = PNG.sync.read(fs.readFileSync(png))
    const cls = (x, z) => {
      const i = Math.floor((x - rect.x0) / 2)
      const j = Math.floor((z - rect.z0) / 2)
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
    return { img, cls, share }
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
  }
```

Run: `node scripts/parque/check.mjs`
Expected: all passed. If one fails, adjust **only** the `classify` thresholds in `cover.ts`: raise the canopy `v` cut if the woodland reads as lawn, or lower the paved saturation cut if E6 reads as dry. Keep the five `classify` unit tests passing, then re-run the trace (the tiles are cached) and the checks.

- [ ] **Step 6: Commit**

```bash
git add scripts/parque/cover.ts scripts/parque/trace-cover.mjs scripts/parque/check.mjs src/pinata/prototype/parque/data/cover-traced.png src/pinata/prototype/parque/data/cover-traced.json
git commit -m "Parque: the ground cover traced from satellite (lawn, dry grass, canopy, paved every 2 m)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Building the park's data

**Files:**
- Create: `src/pinata/prototype/parque/data/types.ts`, `scripts/parque/heights.ts`, `scripts/parque/edits.ts`, `scripts/parque/build-park.mjs`, `docs/credits.md`, and the generated `src/pinata/prototype/parque/data/park.json` and `cover.png`
- Modify: `scripts/parque/check.mjs`

**Interfaces:**
- Consumes: everything in `geo.ts`, `frame.ts`, `site.ts`, `cover.ts`; `cover-traced.png` and `.json`.
- Produces:
  - **`types.ts`:** `TreeKind`, `TREE_KINDS`, `HeroKey`, `ParkPath`, `ParkArea`, `ParkWater`, `ParkBuilding`, `ParkPoint`, `ParkRoad`, `ParkData` (below)
  - **`park.json`:** a `ParkData`, every coordinate in the **plot frame** (origin = the plot's centre)
  - **`cover.png`:** the traced cover with the edits applied; same size and cell as the traced one, and its rectangle is `ParkData.map`

- [ ] **Step 1: Write the data types**

Create `src/pinata/prototype/parque/data/types.ts`:

```ts
// PROTOTYPE — the shape of park.json, written by scripts/parque/build-park.mjs. Every coordinate is in metres from the
// plot's centre (x east, z south); lengths in metres.
import type { Rect, Ring, XZ } from '../geo'

export type TreeKind = 'sabino' | 'encino' | 'anacahuita' | 'paloVerde'
/** the order of the kinds in ParkData.trees */
export const TREE_KINDS: TreeKind[] = ['sabino', 'encino', 'anacahuita', 'paloVerde']
export type HeroKey = 'horno3' | 'naveLewis' | 'arena'

export interface ParkPath {
  line: XZ[]
  width: number
  /** OSM's highway value (footway, service, steps…) */
  kind: string
  /** OSM's surface, when it has one */
  surface: string | null
}
/** a paved area: a pedestrian plaza or a parking lot */
export interface ParkArea {
  ring: Ring
  kind: 'plaza' | 'parking'
}
export interface ParkWater {
  ring: Ring
  holes: Ring[]
  name: string | null
}
export interface ParkBuilding {
  id: number
  name: string | null
  ring: Ring
  height: number
  kind: 'extruded' | 'canopy' | 'hero'
  hero: HeroKey | null
  /** outside the park's fence: the city ring */
  city: boolean
}
export interface ParkPoint {
  kind: 'chimney' | 'gate' | 'fountain'
  at: XZ
  name: string | null
  height: number
}
/** an avenue, drawn as a flat strip */
export interface ParkRoad {
  line: XZ[]
  width: number
  name: string | null
}
export interface ParkData {
  /** the plot's centre: its lat/lon, and metres east / north of Horno 3 */
  origin: { lat: number; lon: number; e: number; n: number }
  /** Horno 3's footprint centroid */
  horno3: XZ
  /** the ground map's rectangle, which cover.png spans at `cover` m a cell */
  map: Rect & { cover: number }
  /** everything drawn: the map and the city ring round it */
  bounds: Rect
  /** the park's fence (its whole OSM polygon), the walkable main body, Zona Oriente */
  fence: Ring
  walk: Ring
  oriente: Ring
  paths: ParkPath[]
  areas: ParkArea[]
  water: ParkWater[]
  buildings: ParkBuilding[]
  points: ParkPoint[]
  roads: ParkRoad[]
  /** four numbers a tree: x, z, kind (an index into TREE_KINDS), height (m) */
  trees: number[]
}
```

- [ ] **Step 2: Write the heights table and the edits**

Create `scripts/parque/heights.ts`:

```ts
// PROTOTYPE tooling — how tall the park's buildings are. OpenStreetMap has almost no heights here, so: the research's
// figures and good guesses by OSM id, then the tags, then a rule by footprint (docs/reference/places/fundidora/README.md §2).
import type { HeroKey } from '../../src/pinata/prototype/parque/data/types'

export const HEIGHTS: Record<number, number> = {
  532336753: 70, // Horno 3: about 70 m (research §2.1)
  345533998: 18, // Nave Lewis, a rolling-mill shed (a guess)
  175305228: 26, // Auditorio Citibanamex (a guess)
  345533997: 10, // Centro de las Artes I
  345533996: 10, // Centro de las Artes II
  431291259: 9, // Casa Rosa, two storeys
  431291257: 9, // Archivo Histórico
  431291264: 14, // Auditorio Carlos Prieto, an industrial shed
  695977672: 8, // Escuela Adolfo Prieto, two levels
  339254027: 12, // Salón de la Fama
  115482417: 28, // Holiday Inn, eight storeys
  476715983: 32, // Arena Monterrey (a guess)
  30987005: 18, // Cintermex (a guess)
}

/** the landmarks that get their own papercraft models in the look rounds */
export const HEROES: Record<number, HeroKey> = { 532336753: 'horno3', 345533998: 'naveLewis', 476715983: 'arena' }

/** OSM maps 6 chimneys, without heights; the official map has a 7th, the Babcock & Wilcox boilers' (research §2.1) */
export const CHIMNEY_HEIGHT = 45
export const EXTRA_CHIMNEYS: { e: number; n: number; name: string }[] = [{ e: 250, n: 30, name: 'Calderas Babcock & Wilcox' }]

/** everything else: its tags, then a low paper city outside the fence, then by footprint inside it */
export function heightOf(tags: Record<string, string>, area: number, city: boolean, seed: number): number {
  if (tags.height) return parseFloat(tags.height)
  if (tags['building:levels']) return parseFloat(tags['building:levels']) * 3.5
  if (tags.building === 'roof') return 4
  if (city) return 6 + (seed % 7) * 1.5
  return area < 300 ? 4 : area < 2000 ? 8 : 12
}
```

Create `scripts/parque/edits.ts`:

```ts
// PROTOTYPE tooling — the hand-edited layer over the satellite cover, applied in order by build-park.mjs before the trees
// are scattered. Coordinates are metres from the plot's centre (x east, z south).
//   clear      trees out (canopy → lawn), everything else kept
//   lawn       everything → lawn (no dry grass, no trees, no paving)
//   grove      → canopy (trees will grow there)
//   sightline  a corridor cleared of trees, from a point to another (or to Horno 3)
import type { Ring, XZ } from '../../src/pinata/prototype/parque/geo'

export type Shape = { circle: { at: XZ; r: number } } | { polygon: Ring }
export type Edit = ({ op: 'clear' | 'lawn' | 'grove' } & Shape) | { op: 'sightline'; from: XZ; to: XZ | 'horno3'; width: number }

export const EDITS: Edit[] = [
  // the garden and the lawn round it: green, no trees
  { op: 'lawn', circle: { at: [0, 0], r: 22 } },
  // from the garden, Horno 3 across the park
  { op: 'sightline', from: [0, 0], to: 'horno3', width: 16 },
]
```

- [ ] **Step 3: Write the failing data checks**

Add to `check.mjs`:

```js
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
    await check('park: Nave Lewis is where the research puts it (−217, +367 from Horno 3)', () => {
      const b = park.buildings.find((x) => x.hero === 'naveLewis')
      const [x, z] = G.centroid(b.ring)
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
      near(g.at[0], ex, 15, 'x')
      near(g.at[1], ez, 15, 'z')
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
  }
```

Run: `node scripts/parque/check.mjs`
Expected: `FAIL park.json exists…`, with the hint to run `build-park.mjs`.

- [ ] **Step 4: Write the build script**

Create `scripts/parque/build-park.mjs`:

```js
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
```

- [ ] **Step 5: Run the build, then the checks**

Run: `node scripts/parque/build-park.mjs`
Expected: one summary line. The plot should be within about 120 m of −160 E, 550 N, with about 250 paths, 500+ city buildings, 7 chimneys among the points, thousands of trees, and less than 500 KB.

Run: `node scripts/parque/check.mjs`
Expected: all passed. How to fix the likely failures:
- **Walk area outside 75–95 ha:** move `TAIL_CUT_E` in `site.ts` by 20–40 m.
- **Tree count out of range:** change the Poisson radius (5.5).
- **Only 6 chimneys:** OSM's six should all be nodes, so check the `man_made=chimney` filter.
- **Lake off by more than 10 m:** its members didn't join; print `el.members.map(m => m.role)` for relation 1346285.

Fix the cause, never the check.

- [ ] **Step 6: Write the credits**

Create `docs/credits.md`:

```markdown
# Credits

Sources the piñata game uses, to show on its credits screen when it ships. Keep this list up to date as sources are
added.

## Maps and imagery

- **Map data © OpenStreetMap contributors**, available under the Open Database License (ODbL):
  <https://www.openstreetmap.org/copyright>. Parque Fundidora's paths, water, buildings, fence and the streets round it
  (`docs/reference/places/fundidora/osm.json`, `edge.json`) are derived from it.
- **Imagery: Esri World Imagery** (Esri, Maxar, Earthstar Geographics, and the GIS User Community). The park's ground
  cover (lawn, dry grass, tree canopy, paving) was traced from it (`src/pinata/prototype/parque/data/cover-traced.png`);
  the imagery itself isn't shipped.
- **Parque Fundidora's official illustrated map** (parquefundidora.org/mapa), used as a reference for positions and names.

## Nature

- **iNaturalist** observations for Parque Fundidora (places 114412 and 117768): the park's species lists (trees, birds,
  butterflies) that the game's flora and ambient life are chosen from.
```

- [ ] **Step 7: Commit**

```bash
git add src/pinata/prototype/parque/data/types.ts src/pinata/prototype/parque/data/park.json src/pinata/prototype/parque/data/cover.png scripts/parque/heights.ts scripts/parque/edits.ts scripts/parque/build-park.mjs scripts/parque/check.mjs docs/credits.md
git commit -m "Parque: the park's data (paths, water, buildings, chimneys, gates, avenues, trees) and the plot in the NW meadow

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: The route, the loader and the debug map (`?map=1`)

**Files:**
- Create: `src/routes/prototype.parque.tsx`, `src/pinata/prototype/parque/load.ts`, `src/pinata/prototype/parque/groundMap.ts` (the pure class only; the rasteriser comes in Task 6), `src/pinata/prototype/parque/DebugMap.tsx`, `src/pinata/prototype/parque/Park.tsx`, `src/pinata/prototype/parque/Park.module.css` (+ `.d.ts`)
- Modify: `src/routeTree.gen.ts` (generated; stage only its parque hunks)

**Interfaces:**
- Consumes: `ParkData` (Task 3), `park.json`, `cover.png`.
- Produces:
  - **`load.ts`:** `interface Loaded { park: ParkData; cover: HTMLImageElement }`, `useLoaded(): Loaded | null`
  - **`Park.tsx`:** `Park({ flat, map, bench }: { flat: FlatKey; map: boolean; bench: boolean })`
  - **`DebugMap.tsx`:** `DebugMap({ park, cover })`
  - **`groundMap.ts`:** `class GroundMap` (pure): `new GroundMap(rect: Rect, cell: number, w: number, h: number, rgba: Uint8Array, walk: Uint8Array)`, with `sample(ch: 0 | 1 | 2 | 3, x, z): number` (0–1, bilinear, 0 outside), `walkable(x, z): boolean`, `contains(x, z): boolean`, and `texture` (a lazily made `THREE.DataTexture`). Channels: 0 paving, 1 dry grass, 2 canopy, 3 water.

- [ ] **Step 1: Write the failing GroundMap tests**

Add to `check.mjs`:

```js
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
```

Run: `node scripts/parque/check.mjs`
Expected: fails loading `groundMap.ts`.

- [ ] **Step 2: Write the GroundMap class**

Create `src/pinata/prototype/parque/groundMap.ts`:

```ts
// PROTOTYPE — the park's ground map: one RGBA texel a metre over the park and a margin (ParkData.map), saying how much of
// each place is paving (R), dry grass (G), tree canopy (B) and water (A), and a walkable grid beside it (the main body,
// less buildings, water and avenues). The ground's shader reads the texture (groundMaterial.ts); the ground's height
// (height.ts), the grass and the gardener read `sample` and `walkable`. Built in the browser by `buildGroundMap` (below).
import * as THREE from 'three'
import type { Rect } from './geo'

export class GroundMap {
  private tex: THREE.DataTexture | null = null
  constructor(
    readonly rect: Rect,
    readonly cell: number,
    readonly w: number,
    readonly h: number,
    readonly rgba: Uint8Array,
    readonly walk: Uint8Array,
  ) {}

  contains(x: number, z: number) {
    return x >= this.rect.x0 && z >= this.rect.z0 && x < this.rect.x0 + this.w * this.cell && z < this.rect.z0 + this.h * this.cell
  }

  /** a channel at a world point, 0–1, bilinear between cell centres; 0 outside the map */
  sample(ch: 0 | 1 | 2 | 3, x: number, z: number) {
    if (!this.contains(x, z)) return 0
    const fx = Math.min(this.w - 1, Math.max(0, (x - this.rect.x0) / this.cell - 0.5))
    const fz = Math.min(this.h - 1, Math.max(0, (z - this.rect.z0) / this.cell - 0.5))
    const i = Math.floor(fx)
    const j = Math.floor(fz)
    const u = fx - i
    const v = fz - j
    const i1 = Math.min(i + 1, this.w - 1)
    const j1 = Math.min(j + 1, this.h - 1)
    const at = (a: number, b: number) => this.rgba[(b * this.w + a) * 4 + ch]! / 255
    return (at(i, j) * (1 - u) + at(i1, j) * u) * (1 - v) + (at(i, j1) * (1 - u) + at(i1, j1) * u) * v
  }

  walkable(x: number, z: number) {
    if (!this.contains(x, z)) return false
    const i = Math.floor((x - this.rect.x0) / this.cell)
    const j = Math.floor((z - this.rect.z0) / this.cell)
    return this.walk[j * this.w + i]! > 127
  }

  /** the map as a texture for the ground's shader (linear, mipmapped: far ground stays calm) */
  get texture() {
    if (!this.tex) {
      const t = new THREE.DataTexture(this.rgba, this.w, this.h, THREE.RGBAFormat)
      t.magFilter = THREE.LinearFilter
      t.minFilter = THREE.LinearMipmapLinearFilter
      t.generateMipmaps = true
      t.needsUpdate = true
      this.tex = t
    }
    return this.tex
  }
}
```

Run: `node scripts/parque/check.mjs`
Expected: all passed.

- [ ] **Step 3: Write the loader**

Create `src/pinata/prototype/parque/load.ts`:

```ts
// PROTOTYPE — loads Parque Fundidora's data for the page: park.json and the cover image (both built by
// scripts/parque/build-park.mjs), fetched rather than bundled so the page's script stays small.
import { useEffect, useState } from 'react'
import coverUrl from './data/cover.png'
import parkUrl from './data/park.json?url'
import type { ParkData } from './data/types'

export interface Loaded {
  park: ParkData
  cover: HTMLImageElement
}

export function useLoaded(): Loaded | null {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  useEffect(() => {
    let live = true
    const cover = new Image()
    cover.src = coverUrl
    Promise.all([fetch(parkUrl).then((r) => r.json() as Promise<ParkData>), cover.decode()]).then(([park]) => {
      if (live) setLoaded({ park, cover })
    })
    return () => void (live = false)
  }, [])
  return loaded
}
```

- [ ] **Step 4: Write the styles**

Create `src/pinata/prototype/parque/Park.module.css`:

```css
/* PROTOTYPE — Parque Fundidora: a full-window canvas, a small card top left, and the debug map as a scrolling sheet. */
.page {
  position: fixed;
  inset: 0;
  background: #f6d9c4;
  touch-action: none;
  font: 13px/1.4 system-ui, sans-serif;
  color: #2b1d16;
}

.hud {
  position: fixed;
  top: 12px;
  left: 12px;
  z-index: 10;
  display: grid;
  gap: 4px;
  max-width: min(360px, calc(100vw - 24px));
  padding: 8px 10px;
  border-radius: 10px;
  background: rgb(255 248 238 / 0.88);
  backdrop-filter: blur(6px);
}

.hud strong {
  font-size: 14px;
}

.hint {
  margin: 0;
  opacity: 0.75;
}

.where {
  margin: 0;
  font-variant-numeric: tabular-nums;
  opacity: 0.75;
}

.loading {
  position: fixed;
  inset: 0;
  display: grid;
  place-items: center;
  margin: 0;
}

.map {
  position: fixed;
  inset: 0;
  overflow: auto;
  background: #efe6d8;
  touch-action: auto;
}

.map canvas {
  display: block;
}

.legend {
  position: fixed;
  right: 12px;
  bottom: 12px;
  display: grid;
  gap: 2px;
  padding: 8px 10px;
  border-radius: 10px;
  background: rgb(255 248 238 / 0.92);
}

.legend span::before {
  content: '';
  display: inline-block;
  width: 10px;
  height: 10px;
  margin-right: 6px;
  border-radius: 2px;
  background: var(--c);
  vertical-align: -1px;
}

.zoom {
  display: flex;
  gap: 4px;
}

.bench {
  position: fixed;
  right: 12px;
  top: 12px;
  z-index: 10;
  max-width: calc(100vw - 24px);
  max-height: calc(100vh - 24px);
  overflow: auto;
  margin: 0;
  padding: 10px;
  border-radius: 10px;
  background: rgb(255 248 238 / 0.95);
  white-space: pre;
  font: 12px/1.4 ui-monospace, monospace;
}
```

Run: `node scripts/css-types.mjs`
Expected: `src/pinata/prototype/parque/Park.module.css.d.ts` exists and lists `bench, hint, hud, legend, loading, map, page, where, zoom`. `git status` may show other regenerated `.d.ts` files. Their content should be unchanged; don't stage them.

- [ ] **Step 5: Write the debug map**

Create `src/pinata/prototype/parque/DebugMap.tsx`:

```tsx
// PROTOTYPE — the park's data seen from above (?map=1), to check it against the satellite view and to choose the plot:
// the cover (lawn, dry grass, canopy, paved), water, plazas and parking, paths, avenues, buildings (heroes in red, the
// city in grey), trees, the fence, the walkable main body (dashed), Zona Oriente, chimneys and gates, and the plot. The
// pointer's position reads out in the plot's frame and in the research's (metres east / north of Horno 3).
import { useEffect, useRef, useState } from 'react'
import type { ParkData } from './data/types'
import type { Ring } from './geo'
import s from './Park.module.css'

const COVER_COLORS = ['#8fc46a', '#d8c48c', '#2f6b3a', '#b9b4ad']
const TREE_COLORS = ['#1f4d2a', '#3f8a3f', '#6fb35a', '#b5c94a']

export function DebugMap({ park, cover }: { park: ParkData; cover: HTMLImageElement }) {
  const [scale, setScale] = useState(0.5)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [at, setAt] = useState('')
  useEffect(() => {
    const c = canvas.current
    if (!c) return
    const b = park.bounds
    c.width = Math.round((b.x1 - b.x0) * scale)
    c.height = Math.round((b.z1 - b.z0) * scale)
    const g = c.getContext('2d')!
    g.fillStyle = '#e4ddd2'
    g.fillRect(0, 0, c.width, c.height)
    g.setTransform(scale, 0, 0, scale, -b.x0 * scale, -b.z0 * scale)
    // the cover, recoloured by class
    const small = document.createElement('canvas')
    small.width = cover.width
    small.height = cover.height
    const sg = small.getContext('2d')!
    sg.drawImage(cover, 0, 0)
    const px = sg.getImageData(0, 0, small.width, small.height)
    for (let k = 0; k < px.data.length; k += 4) {
      const hex = COVER_COLORS[Math.round(px.data[k]! / 60)] ?? '#000000'
      px.data[k] = parseInt(hex.slice(1, 3), 16)
      px.data[k + 1] = parseInt(hex.slice(3, 5), 16)
      px.data[k + 2] = parseInt(hex.slice(5, 7), 16)
    }
    sg.putImageData(px, 0, 0)
    g.imageSmoothingEnabled = false
    g.drawImage(small, park.map.x0, park.map.z0, park.map.x1 - park.map.x0, park.map.z1 - park.map.z0)
    const ring = (r: Ring) => {
      g.moveTo(r[0]![0], r[0]![1])
      for (const p of r.slice(1)) g.lineTo(p[0], p[1])
      g.closePath()
    }
    const fill = (rings: Ring[], color: string) => {
      g.fillStyle = color
      g.beginPath()
      for (const r of rings) ring(r)
      g.fill('evenodd')
    }
    const stroke = (lines: { line: [number, number][]; width: number }[], color: string) => {
      g.strokeStyle = color
      g.lineCap = g.lineJoin = 'round'
      for (const l of lines) {
        g.lineWidth = l.width
        g.beginPath()
        g.moveTo(l.line[0]![0], l.line[0]![1])
        for (const p of l.line.slice(1)) g.lineTo(p[0], p[1])
        g.stroke()
      }
    }
    fill(park.areas.map((a) => a.ring), '#cfc8bd')
    stroke(park.roads, '#6b6663')
    stroke(park.paths, '#f7f2ea')
    for (const w of park.water) fill([w.ring, ...w.holes], '#3aa0d8')
    for (const b of park.buildings) fill([b.ring], b.hero ? '#b5574b' : b.city ? '#a9a39b' : b.kind === 'canopy' ? '#e0b060' : '#8a6a4f')
    for (let t = 0; t < park.trees.length; t += 4) {
      g.fillStyle = TREE_COLORS[park.trees[t + 2]!]!
      g.beginPath()
      g.arc(park.trees[t]!, park.trees[t + 1]!, park.trees[t + 3]! * 0.3, 0, Math.PI * 2)
      g.fill()
    }
    g.lineWidth = 2 / scale
    g.strokeStyle = '#2b1d16'
    g.beginPath()
    ring(park.fence)
    g.stroke()
    g.setLineDash([8 / scale, 6 / scale])
    g.strokeStyle = '#d9412b'
    g.beginPath()
    ring(park.walk)
    g.stroke()
    g.setLineDash([])
    g.strokeStyle = '#4f8a4b'
    g.beginPath()
    ring(park.oriente)
    g.stroke()
    g.font = `${12 / scale}px system-ui`
    for (const p of park.points) {
      g.fillStyle = p.kind === 'chimney' ? '#7a2e24' : p.kind === 'gate' ? '#2b1d16' : '#1d6fa0'
      g.beginPath()
      g.arc(p.at[0], p.at[1], 3 / scale, 0, Math.PI * 2)
      g.fill()
      if (p.kind === 'gate' && p.name) g.fillText(p.name, p.at[0] + 4 / scale, p.at[1])
    }
    g.strokeStyle = '#f5c22b'
    g.lineWidth = 3 / scale
    g.strokeRect(-10, -10, 20, 20)
  }, [park, cover, scale])
  // start centred on the plot
  const sheet = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = sheet.current
    if (!el) return
    el.scrollLeft = -park.bounds.x0 * scale - el.clientWidth / 2
    el.scrollTop = -park.bounds.z0 * scale - el.clientHeight / 2
  }, [park, scale])
  return (
    <div className={s.map} ref={sheet}>
      <canvas
        ref={canvas}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          const x = park.bounds.x0 + (e.clientX - r.left) / scale
          const z = park.bounds.z0 + (e.clientY - r.top) / scale
          setAt(`plot frame x ${x.toFixed(0)}, z ${z.toFixed(0)} · from Horno 3: ${(x + park.origin.e).toFixed(0)} E, ${(park.origin.n - z).toFixed(0)} N`)
        }}
      />
      <div className={s.legend}>
        <strong>Parque Fundidora · data</strong>
        <span style={{ '--c': COVER_COLORS[0] } as React.CSSProperties}>lawn</span>
        <span style={{ '--c': COVER_COLORS[1] } as React.CSSProperties}>dry grass</span>
        <span style={{ '--c': COVER_COLORS[2] } as React.CSSProperties}>canopy</span>
        <span style={{ '--c': COVER_COLORS[3] } as React.CSSProperties}>paved (satellite)</span>
        <span style={{ '--c': '#f5c22b' } as React.CSSProperties}>the plot (20 m)</span>
        <span style={{ '--c': '#d9412b' } as React.CSSProperties}>walkable main body</span>
        <span style={{ '--c': '#b5574b' } as React.CSSProperties}>hero landmarks</span>
        <span>{at || 'point at the map'}</span>
        <span className={s.zoom}>
          {[0.25, 0.5, 1, 2].map((k) => (
            <button key={k} type="button" aria-pressed={scale === k} onClick={() => setScale(k)}>
              {k * 100}%
            </button>
          ))}
        </span>
      </div>
    </div>
  )
}
```

- [ ] **Step 6: Write the page shell and the route**

Create `src/pinata/prototype/parque/Park.tsx`:

```tsx
// PROTOTYPE — Parque Fundidora, the real park at real scale (docs/superpowers/specs/2026-09-26-fundidora-park-design.md).
// Loads the park's data, then shows it top-down (?map=1) or as the world the gardener walks.
import type { FlatKey } from '../jardin/leafGround'
import { DebugMap } from './DebugMap'
import { useLoaded } from './load'
import s from './Park.module.css'

export function Park({ map }: { flat: FlatKey; map: boolean; bench: boolean }) {
  const loaded = useLoaded()
  if (!loaded) return <p className={s.loading}>Cargando el parque…</p>
  if (map) return <DebugMap park={loaded.park} cover={loaded.cover} />
  return <p className={s.loading}>The park in 3D arrives in the next task: open ?map=1 for its data.</p>
}
```

Create `src/routes/prototype.parque.tsx`:

```tsx
// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// Parque Fundidora: the gardener walks out of the garden into the real park at real scale, laid out from OpenStreetMap
// and the satellite (docs/superpowers/specs/2026-09-26-fundidora-park-design.md).
// ?map=1 the park's data from above · ?flat=B (Briznas) or C (Flecos): the lawn's paper, by default Briznas on a desktop
// and Flecos on a phone, as in the jardín · ?bench=1 a timed meadow, walk and fly-over for phones.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { isPhone } from '~/pinata/prototype/jardin/quality'
import { Park } from '~/pinata/prototype/parque/Park'

const flag = z
  .union([z.boolean(), z.number(), z.string()])
  .transform((v) => v === true || v === 1 || v === '1' || v === 'true')
  .catch(false)

export const Route = createFileRoute('/prototype/parque')({
  // no default for `flat` here: this also runs on the server, which can't tell a phone
  validateSearch: z.object({ flat: z.enum(['B', 'C']).optional().catch(undefined), map: flag, bench: flag }),
  head: () => ({ meta: [{ title: 'Parque Fundidora — prototype' }] }),
  ssr: false,
  component: Parque,
})

function Parque() {
  const { flat, map, bench } = Route.useSearch()
  return <Park flat={flat ?? (isPhone() ? 'C' : 'B')} map={map} bench={bench} />
}
```

- [ ] **Step 7: Check that it type-checks and renders**

With the dev server running on 3003 (start `pnpm jardin` in the background if needed), wait about 2 s for the route tree to regenerate, then run:

Run: `npx tsc --noEmit 2>&1 | grep -E "parque|prototype\.parque" || echo "no parque errors"`
Expected: `no parque errors`.

Then take a headless screenshot. Save this to the scratchpad as `shot-map.mjs` and run `node shot-map.mjs`:

```js
import { chromium } from 'playwright-core'
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
page.on('console', (m) => m.type() === 'error' && console.log('console:', m.text()))
await page.goto('http://localhost:3003/prototype/parque?map=1')
await page.waitForSelector('canvas', { timeout: 60000 })
await page.waitForTimeout(1500)
await page.screenshot({ path: process.argv[2] ?? 'parque-map.png' })
await browser.close()
```

Read the screenshot. It should show the plot's yellow square on open grass, the meadow's winding path nearby, Nave Lewis to the south, and the lake to the south-east.

- [ ] **Step 8: Commit, staging only the parque part of the route tree**

```bash
git add src/routes/prototype.parque.tsx src/pinata/prototype/parque/load.ts src/pinata/prototype/parque/groundMap.ts src/pinata/prototype/parque/DebugMap.tsx src/pinata/prototype/parque/Park.tsx src/pinata/prototype/parque/Park.module.css src/pinata/prototype/parque/Park.module.css.d.ts scripts/parque/check.mjs
git diff -U0 src/routeTree.gen.ts > /tmp/rt.patch
node -e '
const fs = require("fs")
const t = fs.readFileSync("/tmp/rt.patch", "utf8")
const [head, ...hunks] = t.split(/\n(?=@@ )/)
fs.writeFileSync("/tmp/rt-parque.patch", [head, ...hunks.filter((h) => /parque/i.test(h))].join("\n") + "\n")'
git apply --cached --unidiff-zero /tmp/rt-parque.patch
git diff --cached src/routeTree.gen.ts | grep '^[+-]' | grep -v '^+++\|^---' | grep -vi parque || echo "only parque lines staged"
git commit -m "Parque: the /prototype/parque route, the data loader, and the park from above (?map=1)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

The check before the commit must print `only parque lines staged`. If it prints other routes' lines, a hunk mixed ours with someone else's. In that case, unstage (`git restore --staged src/routeTree.gen.ts`), then build the staged version by hand: take `git show HEAD:src/routeTree.gen.ts`, add the parque lines exactly as the working copy has them (an import, a route constant, and entries in each interface, union and children object, following `PrototypeJardinRoute`), and stage it with `git update-index --cacheinfo`.

**Controller checkpoint (not a subagent step):** send the user the map screenshot, and ask whether the plot's spot is right before the 3D work. If they want it moved, set `PLOT_SEED` in `site.ts` to the spot they point at (the map's readout gives "from Horno 3" figures), re-run `build-park.mjs` and `check.mjs`, and amend the data in a new commit.

---

### Task 5: The jardín hooks (backwards-compatible)

**Controller step first (not a subagent):** these four files belong to other sessions.
1. Run `git log -1 --format='%h %s' -- <file>` for each file, and `git status --short src/pinata/prototype/jardin`.
2. Find the sessions with `ListAgents`: the Vestidor/garden session owns `gardener.tsx`; the phone-performance session owns `quality.tsx`, `grass.tsx` and `skirt.ts`.
3. `SendMessage` each one: "Parque needs four small, backwards-compatible hooks in jardín: `skirt.ts` exports `loopGeometry`; `grass.tsx` exports `tuftGeometry`; `Gardener` gets an optional `world` prop; `BlobShadows` gets an optional `ground` prop. The jardín's behaviour is unchanged. OK to commit these now, and do you have uncommitted work in those files?"
4. Wait for their answers. If a file has someone else's uncommitted hunks, commit ours with the index-only recipe.

**Files:**
- Modify: `src/pinata/prototype/jardin/skirt.ts`, `src/pinata/prototype/jardin/grass.tsx:13`, `src/pinata/prototype/jardin/gardener.tsx` (the props and the two lines that use them), `src/pinata/prototype/jardin/quality.tsx` (`BlobShadows`)

**Interfaces:**
- Produces:
  - **`skirt.ts`:** `loopGeometry(loops: [number, number][], height: (x: number, z: number) => number, normal: (x: number, z: number) => THREE.Vector3): THREE.BufferGeometry`
  - **`grass.tsx`:** `tuftGeometry(blades?: number, height?: number)` is exported
  - **`gardener.tsx`:** `export interface World { ground: (x: number, z: number) => number; walkable: (x: number, z: number) => boolean }`, and a `world?: World` prop on `Gardener`
  - **`quality.tsx`:** `BlobShadows({ field, tag, ground }: { field; tag?; ground?: (x: number, z: number) => number })`

- [ ] **Step 1: Write the failing hook test**

Add to `check.mjs`:

```js
  // ── the jardín hooks ────────────────────────────────────────────────────────────────────────────────────────────
  await check('jardín: loopGeometry with the hills is the skirt, vertex for vertex', async () => {
    const K = await load('/src/pinata/prototype/jardin/skirt.ts')
    const T = await load('/src/pinata/prototype/jardin/terrain.ts')
    const a = K.skirtGeometry().attributes.position.array
    const b = K.loopGeometry([[11, 0.25], [11.5, 0.5], [12.5, 0.5]], T.hills, T.hillNormal).attributes.position.array
    assert.deepEqual(Array.from(b), Array.from(a.slice(0, b.length)))
  })
```

Run: `node scripts/parque/check.mjs`
Expected: `FAIL jardín: loopGeometry…` (`loopGeometry` is not a function).

- [ ] **Step 2: `skirt.ts`, take the loops and the land as arguments**

In `src/pinata/prototype/jardin/skirt.ts`, replace `export function skirtGeometry() {` and its first line with:

```ts
/** the land round the shaped ground: the jardín's loops over its hills */
export function skirtGeometry() {
  return loopGeometry(LOOPS, hills, hillNormal)
}

/**
 * Square loops of vertices round the origin, each at its own half-width and spacing, stitched loop to loop, standing on
 * `height` with `normal`'s normals. The first loop at SPAN / 2 and 0.25 m meets the heightfield's edge vertex for vertex.
 * (The park, ../parque, builds its own collar with this.)
 */
export function loopGeometry(loops: [number, number][], height: (x: number, z: number) => number, normal: (x: number, z: number) => THREE.Vector3) {
  const pos: number[] = []
  const nor: number[] = []
  const idx: number[] = []
  const rings = loops.map(([d, s]) => {
```

The rest of the old body is the same with three substitutions:
- `hills(x, z)` becomes `height(x, z)`
- `hillNormal(x, z)` becomes `normal(x, z)`
- the old `const loops = LOOPS.map(...)` result is now named `rings`, so rename `loops[l]`, `loops[l + 1]` and `loops.length` in the stitching loop to `rings[l]`, `rings[l + 1]` and `rings.length`

The function returns `g` as before.

Run: `node scripts/parque/check.mjs`
Expected: the `jardín: loopGeometry` check passes.

- [ ] **Step 3: `grass.tsx`, export the tuft**

In `src/pinata/prototype/jardin/grass.tsx`, change `function tuftGeometry(blades = 7, height = 0.34) {` to `export function tuftGeometry(blades = 7, height = 0.34) {`.

- [ ] **Step 4: `gardener.tsx`, the world beyond the plot**

In `src/pinata/prototype/jardin/gardener.tsx`, after the `newGardener` line, add:

```ts
/** the world past the plot, when the page has one (the park, ../parque): its ground's height, and where you may walk.
 * Without it, the jardín's hills, 60 m out. */
export interface World {
  ground: (x: number, z: number) => number
  walkable: (x: number, z: number) => boolean
}
```

Add `world,` to `Gardener`'s destructured props, and `/** the park round the plot (see World) */ world?: World` to its props type. Then replace the two lines:

```ts
  const groundY = (x: number, z: number) => (Math.abs(x) < HALF && Math.abs(z) < HALF ? field.at(x, z) : hills(x, z))
  const passable = (x: number, z: number) => Math.hypot(x, z) < REACH && !(inPlot(x, z) && field.at(x, z) < WATER + 0.04) && !blocked(x, z)
```

with:

```ts
  const groundY = (x: number, z: number) => (Math.abs(x) < HALF && Math.abs(z) < HALF ? field.at(x, z) : world ? world.ground(x, z) : hills(x, z))
  const passable = (x: number, z: number) =>
    (world ? world.walkable(x, z) : Math.hypot(x, z) < REACH) && !(inPlot(x, z) && field.at(x, z) < WATER + 0.04) && !blocked(x, z)
```

In the file's top comment, change "and to the park round the plot (60 m out)" to "and to the park round the plot (60 m out, or wherever the page's `world` allows)".

- [ ] **Step 5: `quality.tsx`, the ground under the blob shadows**

In `BlobShadows`, change the signature to:

```ts
export function BlobShadows({ field, tag = 'piñatas', ground: groundAt }: { field: Heightfield; tag?: string; ground?: (x: number, z: number) => number }) {
```

and the line that works out `ground` to:

```ts
      const ground = Math.abs(v.x) < HALF && Math.abs(v.z) < HALF ? field.at(v.x, v.z) : groundAt ? groundAt(v.x, v.z) : hills(v.x, v.z)
```

Add to its doc comment: "`ground` gives the height beyond the plot where the page has its own land (the park); the jardín's hills otherwise."

- [ ] **Step 6: Check that the jardín is unchanged**

Run: `node scripts/parque/check.mjs && npx tsc --noEmit 2>&1 | grep -E "jardin|parque" || echo "no jardín/parque errors"`
Expected: all passed, then `no jardín/parque errors`.

Open `http://localhost:3003/prototype/jardin` headlessly (adapt `shot-map.mjs`: go to `/prototype/jardin`, wait 6 s, then screenshot). The garden, hills, gardener and grass should render as before, with no console errors.

- [ ] **Step 7: Commit (index-only if others have hunks in these files)**

```bash
git diff --stat src/pinata/prototype/jardin
git add src/pinata/prototype/jardin/skirt.ts src/pinata/prototype/jardin/grass.tsx src/pinata/prototype/jardin/gardener.tsx src/pinata/prototype/jardin/quality.tsx scripts/parque/check.mjs
git commit -m "Jardín: hooks for the park (loopGeometry, tuftGeometry, the gardener's world, the blob shadows' ground); the jardín is unchanged

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: The ground to the horizon (chunks, levels, the ground paper, the sky and mountains)

**Files:**
- Create: `src/pinata/prototype/parque/height.ts`, `chunks.ts`, `collar.ts`, `levels.ts`, `groundMaterial.ts`, `ground.tsx`, `skyline.tsx`, `lights.tsx`
- Modify: `src/pinata/prototype/parque/groundMap.ts` (add `buildGroundMap`), `src/pinata/prototype/parque/load.ts` (build the ground map), `src/pinata/prototype/parque/Park.tsx` (the 3D scene), `scripts/parque/check.mjs`

**Interfaces:**
- Consumes: `GroundMap` (Task 4); `loopGeometry` (Task 5); `hills`, `noise`, `PLOT`, `SPAN`, `WATER` from `../jardin/terrain`; `leafMaterial`, `FlatKey` from `../jardin/leafGround`; `SKY` from `../jardin/common`; `PerfPanel`, `PerfProbe`, `usePerf` from `../jardin/perf`; `Resolution`, `defaultQuality`, `isPhone` from `../jardin/quality`.
- Produces:
  - **`height.ts`:** `type Height = (x: number, z: number) => number`, `gentle(x, z)`, `heightFn(water: Height): Height`, `type Normal = (x: number, z: number, out: THREE.Vector3, e?: number) => THREE.Vector3`, `normalFn(height): Normal`
  - **`chunks.ts`:**
    - grid: `CHUNK = 64`, `type Level = 0 | 1 | 2`, `LEVELS`, `interface Chunk { i; j; key; x0; z0; x1; z1 }`, `chunksOver(rect): Chunk[]` (excludes the origin chunk `'0,0'`), `chunkKey(x, z)`, `distToChunk(c, x, z)`, `levelFor(d, prev?)`
    - geometry: `chunkGeometry(c, level: 0 | 1, height): BufferGeometry`, `farGround(chunks, height): { geometry; show(keep: (c: Chunk) => boolean) }`
  - **`collar.ts`:** `collarGeometry(height, normal): BufferGeometry`
  - **`levels.ts`:** `interface Levels { of: Map<string, Level>; version: number }`, `useLevels(chunks): Levels`
  - **`groundMaterial.ts`:** `parkGroundMaterial(flat, map): { material: THREE.MeshStandardMaterial; set }`
  - **`ground.tsx`:** `ParkGround({ chunks, levels, height, normal, material, onTap })`
  - **`skyline.tsx`:** `Skyline()`
  - **`lights.tsx`:** `ParkLights({ follow, shadows })`
  - **`load.ts`:** `Loaded` gains `ground: GroundMap`
  - **`groundMap.ts`:** `buildGroundMap(park, cover): GroundMap`

- [ ] **Step 1: Write the failing tests for height, chunks and collar**

Add to `check.mjs`:

```js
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
```

Run: `node scripts/parque/check.mjs`
Expected: fails loading `height.ts`.

- [ ] **Step 2: Write `height.ts`**

```ts
// PROTOTYPE — the park's ground height. At the plot's edge it's exactly the jardín's hills (so the plot's heightfield,
// the collar and the grass meet it without a seam); within 20 m past the edge it eases into a gentle roll (Fundidora is a
// flat river terrace: never more than ~0.65 m, never below 0); and where the ground map says water, it sinks into a
// basin 1.4 m deep, well under the water line, with a sandy shore where it crosses it (the jardín's paper does that).
import * as THREE from 'three'
import { PLOT, hills, noise } from '../jardin/terrain'

export type Height = (x: number, z: number) => number
export type Normal = (x: number, z: number, out: THREE.Vector3, e?: number) => THREE.Vector3

const BASIN = 1.4

export const gentle = (x: number, z: number) => noise(x * 0.02 + 11, z * 0.02) * 0.5 + noise(x * 0.07, z * 0.07 + 4) * 0.15

/** `water(x, z)`: 0–1, how much of a place is water (the ground map's alpha) */
export function heightFn(water: Height): Height {
  return (x, z) => {
    const past = Math.max(Math.abs(x), Math.abs(z)) - PLOT / 2
    const k = THREE.MathUtils.smoothstep(past, 4, 20)
    const base = k < 1 ? hills(x, z) * (1 - k) + gentle(x, z) * k : gentle(x, z)
    return base - THREE.MathUtils.smoothstep(water(x, z), 0.15, 0.7) * BASIN
  }
}

/** the height's normal (central differences over e) */
export function normalFn(height: Height): Normal {
  return (x, z, out, e = 0.5) => out.set(height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)).normalize()
}
```

- [ ] **Step 3: Write `chunks.ts`**

```ts
// PROTOTYPE — the park's ground cut into 64 m chunks, each drawn at one of three levels by its distance from the camera:
// near (a 2 m grid, < 90 m), mid (8 m, < 300 m), far (32 m). Near and mid chunks hang a 1.5 m skirt from their edges so
// the seams between levels never open to the sky; the far ones are all one mesh, whose index is refilled with just the
// chunks at the far level. The origin chunk isn't here: it's the collar round the plot (collar.ts). Chunk (i, j) spans
// x from i·64 − 32 to i·64 + 32, and z likewise, so the plot sits in the middle of chunk (0, 0).
import * as THREE from 'three'
import type { Rect } from './geo'
import type { Height } from './height'

export const CHUNK = 64
export type Level = 0 | 1 | 2
export const LEVELS = [
  { name: 'near', step: 2, until: 90 },
  { name: 'mid', step: 8, until: 300 },
  { name: 'far', step: 32, until: Infinity },
] as const
/** metres a chunk keeps its level past the line, so it doesn't flicker between two */
const HYST = 8
const SKIRT = 1.5

export interface Chunk {
  i: number
  j: number
  key: string
  x0: number
  z0: number
  x1: number
  z1: number
}

export const chunkKey = (x: number, z: number) => `${Math.round(x / CHUNK)},${Math.round(z / CHUNK)}`

/** every chunk that touches the rectangle, except the origin's */
export function chunksOver(r: Rect): Chunk[] {
  const out: Chunk[] = []
  for (let j = Math.round(r.z0 / CHUNK); j <= Math.round(r.z1 / CHUNK); j++)
    for (let i = Math.round(r.x0 / CHUNK); i <= Math.round(r.x1 / CHUNK); i++) {
      if (i === 0 && j === 0) continue
      out.push({ i, j, key: `${i},${j}`, x0: i * CHUNK - CHUNK / 2, z0: j * CHUNK - CHUNK / 2, x1: i * CHUNK + CHUNK / 2, z1: j * CHUNK + CHUNK / 2 })
    }
  return out
}

export function distToChunk(c: Chunk, x: number, z: number) {
  return Math.hypot(Math.max(c.x0 - x, 0, x - c.x1), Math.max(c.z0 - z, 0, z - c.z1))
}

/** the level for a distance; `prev` holds its level for HYST metres past either line */
export function levelFor(d: number, prev?: Level): Level {
  const l: Level = d < LEVELS[0].until ? 0 : d < LEVELS[1].until ? 1 : 2
  if (prev === undefined || prev === l) return l
  if (prev < l && d < LEVELS[prev].until + HYST) return prev
  if (prev > l && d > LEVELS[l].until - HYST) return prev
  return l
}

function finish(pos: number[], nor: number[], idx: number[]) {
  const g = new THREE.BufferGeometry()
  const n = pos.length / 3
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  // the jardín's ground paper reads these: nothing out here is dug or faced with stone
  g.setAttribute('dug', new THREE.Float32BufferAttribute(new Float32Array(n), 1))
  g.setAttribute('wall', new THREE.Float32BufferAttribute(new Float32Array(n), 1))
  g.setIndex(idx)
  g.computeBoundingSphere()
  return g
}

/** a near or mid chunk: its grid on the height (normals from the grid, with an apron a step round it), and its skirt */
export function chunkGeometry(c: Chunk, level: 0 | 1, height: Height) {
  const s = LEVELS[level].step
  const n = CHUNK / s
  const V = n + 1
  const A = V + 2
  const H = new Float32Array(A * A)
  for (let j = 0; j < A; j++) for (let i = 0; i < A; i++) H[j * A + i] = height(c.x0 + (i - 1) * s, c.z0 + (j - 1) * s)
  const pos: number[] = []
  const nor: number[] = []
  const idx: number[] = []
  for (let j = 0; j < V; j++)
    for (let i = 0; i < V; i++) {
      const a = (j + 1) * A + (i + 1)
      pos.push(c.x0 + i * s, H[a]!, c.z0 + j * s)
      const nx = H[a - 1]! - H[a + 1]!
      const nz = H[a - A]! - H[a + A]!
      const l = Math.hypot(nx, 2 * s, nz)
      nor.push(nx / l, (2 * s) / l, nz / l)
    }
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const v = j * V + i
      idx.push(v, v + V, v + 1, v + 1, v + V, v + V + 1)
    }
  // the skirt: the edge's vertices again, lower, clockwise from above, walled facing out
  const border: number[] = []
  for (let i = 0; i < n; i++) border.push(i)
  for (let j = 0; j < n; j++) border.push(j * V + n)
  for (let i = n; i > 0; i--) border.push(n * V + i)
  for (let j = n; j > 0; j--) border.push(j * V)
  const base = pos.length / 3
  for (const v of border) {
    pos.push(pos[v * 3]!, pos[v * 3 + 1]! - SKIRT, pos[v * 3 + 2]!)
    nor.push(nor[v * 3]!, nor[v * 3 + 1]!, nor[v * 3 + 2]!)
  }
  const m = border.length
  for (let k = 0; k < m; k++) {
    const a = border[k]!
    const b = border[(k + 1) % m]!
    const a2 = base + k
    const b2 = base + ((k + 1) % m)
    idx.push(a, b, a2, b, b2, a2)
  }
  return finish(pos, nor, idx)
}

/** every chunk at the far level as one mesh (normals straight up: it's flat and in the haze), shown by refilling its index */
export function farGround(chunks: Chunk[], height: Height) {
  const s = LEVELS[2].step
  const n = CHUNK / s
  const V = n + 1
  const pos: number[] = []
  const nor: number[] = []
  for (const c of chunks)
    for (let j = 0; j < V; j++)
      for (let i = 0; i < V; i++) {
        const x = c.x0 + i * s
        const z = c.z0 + j * s
        pos.push(x, height(x, z), z)
        nor.push(0, 1, 0)
      }
  const template: number[] = []
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const v = j * V + i
      template.push(v, v + V, v + 1, v + 1, v + V, v + V + 1)
    }
  const index = new Uint32Array(chunks.length * template.length)
  const geometry = finish(pos, nor, [])
  const attr = new THREE.BufferAttribute(index, 1)
  geometry.setIndex(attr)
  geometry.setDrawRange(0, 0)
  const show = (keep: (c: Chunk) => boolean) => {
    let m = 0
    chunks.forEach((c, k) => {
      if (!keep(c)) return
      for (const t of template) index[m++] = k * V * V + t
    })
    geometry.setDrawRange(0, m)
    attr.needsUpdate = true
  }
  return { geometry, show }
}
```

- [ ] **Step 4: Write `collar.ts`**

```ts
// PROTOTYPE — the origin chunk: square loops from the plot's heightfield edge (11 m, a vertex every 0.25 m, exactly its
// edge) out to the chunk's border (32 m, every 2 m, the near chunks' grid), getting sparser as they go, like the
// jardín's skirt (../jardin/skirt.ts). The plot's heightfield fills the hole in the middle.
import * as THREE from 'three'
import { loopGeometry } from '../jardin/skirt'
import { SPAN } from '../jardin/terrain'
import { CHUNK } from './chunks'
import type { Height, Normal } from './height'

const LOOPS: [number, number][] = [
  [SPAN / 2, 0.25],
  [SPAN / 2 + 0.5, 0.5],
  [SPAN / 2 + 1.5, 0.5],
  [13, 1],
  [15, 1],
  [18, 2],
  [22, 2],
  [26, 2],
  [CHUNK / 2, 2],
]

export function collarGeometry(height: Height, normal: Normal) {
  const v = new THREE.Vector3()
  // e = 0.25, as the heightfield's own edge normals are worked out (hillNormal), so the seam shades the same
  return loopGeometry(LOOPS, height, (x, z) => normal(x, z, v, 0.25).clone())
}
```

Run: `node scripts/parque/check.mjs`
Expected: the height, chunks and collar checks pass.

- [ ] **Step 5: Write `buildGroundMap` and wire it into the loader**

Append to `src/pinata/prototype/parque/groundMap.ts` (add `import type { ParkData } from './data/types'` and `import type { Ring } from './geo'` at the top; change `import type { Rect } from './geo'` to `import type { Rect, Ring } from './geo'`):

```ts
/**
 * The ground map from the park's data, drawn with a 2D canvas a layer at a time (paths as strokes of their width,
 * plazas, parking and water as fills, the cover's classes scaled up smooth) and packed into one RGBA array, so edges are
 * soft and the shader can fray them. One canvas is reused, so memory peaks at one layer.
 */
export function buildGroundMap(park: ParkData, cover: HTMLImageElement): GroundMap {
  const cell = 1
  const r = park.map
  const w = Math.round((r.x1 - r.x0) / cell)
  const h = Math.round((r.z1 - r.z0) / cell)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d', { willReadFrequently: true })!
  const ring = (pts: Ring) => {
    g.moveTo(pts[0]![0], pts[0]![1])
    for (const p of pts.slice(1)) g.lineTo(p[0], p[1])
    g.closePath()
  }
  /** draw one layer white on black in world metres; its red channel */
  const layer = (draw: () => void) => {
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.fillStyle = '#000'
    g.fillRect(0, 0, w, h)
    g.setTransform(1 / cell, 0, 0, 1 / cell, -r.x0 / cell, -r.z0 / cell)
    g.fillStyle = g.strokeStyle = '#fff'
    g.lineCap = g.lineJoin = 'round'
    draw()
    const d = g.getImageData(0, 0, w, h).data
    const out = new Uint8Array(w * h)
    for (let k = 0; k < out.length; k++) out[k] = d[k * 4]!
    return out
  }
  const paving = layer(() => {
    for (const p of park.paths) {
      g.lineWidth = p.width
      g.beginPath()
      g.moveTo(p.line[0]![0], p.line[0]![1])
      for (const q of p.line.slice(1)) g.lineTo(q[0], q[1])
      g.stroke()
    }
    g.beginPath()
    for (const a of park.areas) ring(a.ring)
    g.fill()
  })
  const waterRings = () => {
    g.beginPath()
    for (const wt of park.water) {
      ring(wt.ring)
      for (const hole of wt.holes) ring(hole)
    }
    g.fill('evenodd')
  }
  const water = layer(waterRings)
  // the cover's classes, each as a mask scaled up from its 2 m cells with smoothing
  const small = document.createElement('canvas')
  small.width = cover.width
  small.height = cover.height
  const sg = small.getContext('2d', { willReadFrequently: true })!
  sg.drawImage(cover, 0, 0)
  const classes = sg.getImageData(0, 0, cover.width, cover.height).data
  const coverMask = (code: number) =>
    layer(() => {
      const img = sg.createImageData(cover.width, cover.height)
      for (let k = 0; k < img.data.length; k += 4) {
        const on = Math.round(classes[k]! / 60) === code ? 255 : 0
        img.data[k] = img.data[k + 1] = img.data[k + 2] = on
        img.data[k + 3] = 255
      }
      sg.putImageData(img, 0, 0)
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.imageSmoothingEnabled = true
      g.drawImage(small, 0, 0, w, h)
    })
  const dry = coverMask(1)
  const canopy = coverMask(2)
  const walk = layer(() => {
    g.beginPath()
    ring(park.walk)
    g.fill()
    g.fillStyle = g.strokeStyle = '#000'
    g.beginPath()
    for (const b of park.buildings) if (!b.city) ring(b.ring)
    g.fill()
    waterRings()
    for (const road of park.roads) {
      g.lineWidth = road.width
      g.beginPath()
      g.moveTo(road.line[0]![0], road.line[0]![1])
      for (const q of road.line.slice(1)) g.lineTo(q[0], q[1])
      g.stroke()
    }
  })
  const rgba = new Uint8Array(w * h * 4)
  for (let k = 0; k < w * h; k++) {
    rgba[k * 4] = paving[k]!
    rgba[k * 4 + 1] = dry[k]!
    rgba[k * 4 + 2] = canopy[k]!
    rgba[k * 4 + 3] = water[k]!
  }
  canvas.width = canvas.height = 0
  return new GroundMap(r, cell, w, h, rgba, walk)
}
```

(`waterRings` sets its own fill colour through `layer`'s white; in the walk layer it's called after the fill colour becomes black, so the water is cut out.)

In `load.ts`: add `import { GroundMap, buildGroundMap } from './groundMap'`, add `ground: GroundMap` to `Loaded`, and in the `.then` use `setLoaded({ park, cover, ground: buildGroundMap(park, cover) })`.

- [ ] **Step 6: Write the ground's paper**

Create `src/pinata/prototype/parque/groundMaterial.ts`:

```ts
// PROTOTYPE — the park's ground paper: the jardín's own (../jardin/leafGround.ts, Briznas or Flecos on the flat, soil on
// walls and where dug, sand at the water), with the ground map laid over it per pixel: dry grass takes straw colours,
// the ground under trees darkens and shows soil between the leaves, paving becomes cut stones (a placeholder until the
// paving look round), with ragged paper edges from noise; outside the map, the city's ground is plain grey card. The far
// colour (what everything fades to with distance) follows the map too, so paths still read from afar.
import * as THREE from 'three'
import { type FlatKey, leafMaterial } from '../jardin/leafGround'
import type { GroundMap } from './groundMap'

const SURFACES = `
  {
    vec2 muv = (P - uMapRect.xy) / uMapRect.zw;
    float jit = (lnoise(P * 1.3) - 0.5) * 0.35;
    if (muv.x < 0.0 || muv.y < 0.0 || muv.x > 1.0 || muv.y > 1.0) {
      leafCol = vec3(0.78, 0.75, 0.72) * (0.92 + 0.08 * lnoise(P * 0.2));
      leafN = N;
      far = leafCol;
    } else {
      vec4 gm = texture2D(uGroundMap, muv);
      vec3 straw = vec3(1.35, 1.1, 0.6);
      leafCol = mix(leafCol, leafCol * straw, smoothstep(0.3, 0.7, gm.g + jit));
      far = mix(far, far * straw, gm.g);
      float shade = smoothstep(0.35, 0.8, gm.b + jit);
      leafCol = mix(leafCol, mix(leafCol * 0.7, soilAt(P, 0.0), 0.45), shade);
      far = mix(far, far * 0.75, gm.b);
      if (gm.r + jit * 0.6 > 0.5) {
        vec2 b;
        leafCol = stoneAt(P, 0.55, b) * vec3(0.95, 0.93, 0.9);
        leafN = normalize(N + vec3(b.x, 0.0, b.y) * 0.4 * (1.0 - fade));
      }
      far = mix(far, vec3(0.78, 0.7, 0.6), smoothstep(0.35, 0.65, gm.r));
    }
  }
`

export function parkGroundMaterial(flat: FlatKey, map: GroundMap) {
  const leaf = leafMaterial(flat)
  const m = leaf.material
  const base = m.onBeforeCompile
  m.onBeforeCompile = (shader, renderer) => {
    base.call(m, shader, renderer)
    shader.uniforms.uGroundMap = { value: map.texture }
    shader.uniforms.uMapRect = { value: new THREE.Vector4(map.rect.x0, map.rect.z0, map.w * map.cell, map.h * map.cell) }
    shader.fragmentShader = shader.fragmentShader
      .replace('uniform vec3 uPal[8];', 'uniform vec3 uPal[8];\nuniform sampler2D uGroundMap;\nuniform vec4 uMapRect;')
      .replace('diffuseColor.rgb = mix(leafCol, far, fade);', `${SURFACES}\ndiffuseColor.rgb = mix(leafCol, far, fade);`)
  }
  m.customProgramCacheKey = () => `parque-ground-${flat}`
  return leaf
}
```

- [ ] **Step 7: Write the levels hook and the ground component**

Create `src/pinata/prototype/parque/levels.ts`:

```ts
// PROTOTYPE — every chunk's level of detail from where the camera is, judged four times a second (with chunks.ts's
// hysteresis); `version` bumps whenever any chunk changes level, and the ground and the trees rebuild then.
import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { type Chunk, type Level, distToChunk, levelFor } from './chunks'

export interface Levels {
  of: Map<string, Level>
  version: number
}

export function useLevels(chunks: Chunk[]): Levels {
  const camera = useThree((st) => st.camera)
  const levels = useMemo<Levels>(() => ({ of: new Map(), version: 0 }), [])
  const since = useRef(1)
  useFrame((_, dt) => {
    since.current += dt
    if (since.current < 0.25) return
    since.current = 0
    let changed = false
    for (const c of chunks) {
      const prev = levels.of.get(c.key)
      const l = levelFor(distToChunk(c, camera.position.x, camera.position.z), prev)
      if (l !== prev) {
        levels.of.set(c.key, l)
        changed = true
      }
    }
    if (changed) levels.version++
  })
  return levels
}
```

Create `src/pinata/prototype/parque/ground.tsx`:

```tsx
// PROTOTYPE — the park's ground: the collar round the plot, the near and the mid chunks each merged into one mesh
// (rebuilt when levels change, from chunk geometries kept in a cache), and the far chunks as one mesh whose index is
// refilled. Four draw calls however far the park reaches. A tap on the near ground walks the gardener there.
import { useEffect, useMemo, useRef } from 'react'
import { type ThreeEvent, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { type Chunk, chunkGeometry, farGround } from './chunks'
import { collarGeometry } from './collar'
import type { Height, Normal } from './height'
import type { Levels } from './levels'

/** chunk geometries kept for re-merging (a near chunk is ~65 KB) */
const CACHE = 400

export function ParkGround({
  chunks,
  levels,
  height,
  normal,
  material,
  onTap,
}: {
  chunks: Chunk[]
  levels: Levels
  height: Height
  normal: Normal
  material: THREE.Material
  onTap: (p: THREE.Vector3) => void
}) {
  const collar = useMemo(() => collarGeometry(height, normal), [height, normal])
  const far = useMemo(() => farGround(chunks, height), [chunks, height])
  const cache = useMemo(() => new Map<string, THREE.BufferGeometry>(), [height])
  const near = useRef<THREE.Mesh>(null)
  const mid = useRef<THREE.Mesh>(null)
  const seen = useRef(-1)
  useEffect(() => () => cache.forEach((g) => g.dispose()), [cache])
  useFrame(() => {
    if (seen.current === levels.version) return
    seen.current = levels.version
    const sets: Chunk[][] = [[], [], []]
    for (const c of chunks) sets[levels.of.get(c.key) ?? 2]!.push(c)
    const merged = (level: 0 | 1) => {
      const geos = sets[level]!.map((c) => {
        const k = `${c.key}:${level}`
        let g = cache.get(k)
        if (g) cache.delete(k)
        else g = chunkGeometry(c, level, height)
        cache.set(k, g) // most recently used last
        return g
      })
      while (cache.size > CACHE) {
        const [k, g] = cache.entries().next().value!
        g.dispose()
        cache.delete(k)
      }
      return geos.length ? mergeGeometries(geos) : null
    }
    for (const [ref, level] of [
      [near, 0],
      [mid, 1],
    ] as const) {
      const m = ref.current
      if (!m) continue
      const g = merged(level)
      m.geometry.dispose()
      m.geometry = g ?? new THREE.BufferGeometry()
      m.visible = !!g
    }
    const farSet = new Set(sets[2]!.map((c) => c.key))
    far.show((c) => farSet.has(c.key))
  })
  const tap = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta <= 4) onTap(e.point.clone())
  }
  return (
    <group userData={{ perf: 'ground' }}>
      <mesh geometry={collar} material={material} receiveShadow onClick={tap} />
      <mesh ref={near} material={material} receiveShadow onClick={tap} />
      <mesh ref={mid} material={material} receiveShadow onClick={tap} />
      <mesh geometry={far.geometry} material={material} raycast={() => null} />
    </group>
  )
}
```

- [ ] **Step 8: Write the sky, the sun and the mountains**

Create `src/pinata/prototype/parque/lights.tsx`:

```tsx
// PROTOTYPE — the park's sky and light: the jardín's (../jardin/common.tsx Lights), with haze that reaches much further
// (the park is 2 km across), and the sun, with the patch its shadows cover (~60 m), going with the gardener.
import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { SKY } from '../jardin/common'

export function ParkLights({ follow, shadows = true }: { follow: { pos: THREE.Vector3 }; shadows?: boolean }) {
  const sun = useRef<THREE.DirectionalLight>(null)
  useFrame(() => {
    const l = sun.current
    if (!l) return
    const x = Math.round(follow.pos.x / 4) * 4
    const z = Math.round(follow.pos.z / 4) * 4
    l.position.set(x + 30, 36, z + 19)
    l.target.position.set(x, 0, z)
    l.target.updateMatrixWorld()
  })
  return (
    <>
      <color attach="background" args={[SKY]} />
      <fog attach="fog" args={[SKY, 160, 1300]} />
      <ambientLight intensity={0.38} />
      <hemisphereLight args={['#ffffff', '#ffc8a8', 0.6]} />
      <directionalLight
        ref={sun}
        intensity={2.3}
        castShadow={shadows}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-30}
        shadow-camera-right={30}
        shadow-camera-top={30}
        shadow-camera-bottom={-30}
        shadow-camera-near={1}
        shadow-camera-far={120}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
    </>
  )
}
```

Create `src/pinata/prototype/parque/skyline.tsx`:

```tsx
// PROTOTYPE — the mountains round Monterrey at their real bearings from the park, each as tall as it looks from there
// (the angle its rise over the city subtends at its distance; research §4.2): the Cerro de la Silla to the SE, the
// Sierra Madre wall to the SSW–SW with the low Cerro de la Campana before it, the jagged Mitras to the W, and the Topo
// Chico to the NNW. Paper bands on a circle 2.5 km round the camera that goes with it, so they never come closer.
import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'

const D = 2500
const SADDLE: [number, number][] = [
  [-1, 0], [-0.8, 0.12], [-0.62, 0.3], [-0.5, 0.52], [-0.42, 0.62], [-0.36, 0.5], [-0.22, 0.4], [-0.05, 0.36],
  [0.1, 0.42], [0.22, 0.6], [0.3, 0.78], [0.36, 0.66], [0.5, 0.46], [0.7, 0.26], [0.86, 0.12], [1, 0],
]
const JAGGED: [number, number][] = [
  [-1, 0], [-0.85, 0.35], [-0.7, 0.55], [-0.6, 0.5], [-0.45, 0.8], [-0.3, 0.65], [-0.15, 0.9], [0, 1], [0.15, 0.75],
  [0.3, 0.85], [0.45, 0.6], [0.6, 0.7], [0.75, 0.45], [0.9, 0.25], [1, 0],
]
const MITRES: [number, number][] = [
  [-1, 0], [-0.8, 0.5], [-0.7, 0.9], [-0.6, 0.55], [-0.45, 1], [-0.3, 0.6], [-0.15, 0.85], [0, 0.5], [0.2, 0.75],
  [0.35, 0.45], [0.5, 0.65], [0.7, 0.3], [1, 0],
]
const DOME: [number, number][] = [[-1, 0], [-0.6, 0.5], [-0.3, 0.85], [0, 1], [0.3, 0.85], [0.6, 0.5], [1, 0]]

/** bearings in degrees clockwise from north; rise = the peak's height over the city (m) and its distance (m) */
const RANGES = [
  { name: 'Sierra Madre', from: 196, to: 244, rise: [1680, 11500], profile: JAGGED, color: '#c9a2b4', r: D },
  { name: 'Cerro de la Campana', from: 197, to: 209, rise: [300, 4700], profile: DOME, color: '#b393a6', r: D - 150 },
  { name: 'Cerro de la Silla', from: 125, to: 165, rise: [1280, 7000], profile: SADDLE, color: '#b98aa6', r: D },
  { name: 'Las Mitras', from: 268, to: 300, rise: [1520, 14500], profile: MITRES, color: '#cfb0c0', r: D },
  { name: 'Topo Chico', from: 322, to: 337, rise: [635, 12500], profile: DOME, color: '#d4b8c6', r: D },
] as const

function band(from: number, to: number, rise: readonly [number, number], profile: readonly (readonly [number, number])[], r: number) {
  const top = r * (rise[0] / rise[1])
  const pos: number[] = []
  const idx: number[] = []
  profile.forEach(([u, v], k) => {
    const b = THREE.MathUtils.degToRad(from + ((u + 1) / 2) * (to - from))
    const x = Math.sin(b) * r
    const z = -Math.cos(b) * r
    pos.push(x, -60, z, x, v * top, z)
    if (k > 0) {
      const a = (k - 1) * 2
      idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3)
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  return g
}

export function Skyline() {
  const camera = useThree((st) => st.camera)
  const group = useRef<THREE.Group>(null)
  const bands = useMemo(() => RANGES.map((m) => ({ ...m, geometry: band(m.from, m.to, m.rise, m.profile, m.r) })), [])
  useFrame(() => group.current?.position.set(camera.position.x, 0, camera.position.z))
  return (
    <group ref={group} userData={{ perf: 'horizon' }}>
      {bands.map((b) => (
        <mesh key={b.name} geometry={b.geometry} raycast={() => null}>
          <meshBasicMaterial color={b.color} fog={false} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  )
}
```

- [ ] **Step 9: The scene, first version (ground, sky, orbit camera, perf)**

Replace `src/pinata/prototype/parque/Park.tsx` with:

```tsx
// PROTOTYPE — Parque Fundidora, the real park at real scale (docs/superpowers/specs/2026-09-26-fundidora-park-design.md).
// Loads the park's data, then shows it top-down (?map=1) or as the world the gardener walks: the ground in chunks at
// three levels of detail, the sky and the mountains at their real bearings, and the perf panel (P).
import { useMemo, useRef } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { DebugHandle } from '../jardin/common'
import type { FlatKey } from '../jardin/leafGround'
import { PerfPanel, PerfProbe, usePerf } from '../jardin/perf'
import { Resolution, defaultQuality, isPhone } from '../jardin/quality'
import { chunksOver } from './chunks'
import { DebugMap } from './DebugMap'
import { ParkGround } from './ground'
import { parkGroundMaterial } from './groundMaterial'
import { heightFn, normalFn } from './height'
import { useLevels } from './levels'
import { ParkLights } from './lights'
import { type Loaded, useLoaded } from './load'
import { Skyline } from './skyline'
import s from './Park.module.css'

export interface OrbitLike {
  target: THREE.Vector3
  update: () => void
  minDistance: number
  maxDistance: number
}

/** antialiasing off on phones (pixels are what they run out of first), on elsewhere; ?aa=1 / ?aa=0 overrides */
function smoothEdges() {
  const aa = new URLSearchParams(location.search).get('aa')
  return aa === '1' ? true : aa === '0' ? false : !isPhone()
}

export function Park({ flat, map, bench }: { flat: FlatKey; map: boolean; bench: boolean }) {
  const loaded = useLoaded()
  if (!loaded) return <p className={s.loading}>Cargando el parque…</p>
  if (map) return <DebugMap park={loaded.park} cover={loaded.cover} />
  return <Scene loaded={loaded} flat={flat} bench={bench} />
}

function Scene({ loaded, flat }: { loaded: Loaded; flat: FlatKey; bench: boolean }) {
  const { park, ground } = loaded
  const height = useMemo(() => heightFn((x, z) => ground.sample(3, x, z)), [ground])
  const normal = useMemo(() => normalFn(height), [height])
  const leaf = useMemo(() => parkGroundMaterial(flat, ground), [flat, ground])
  const chunks = useMemo(() => chunksOver(park.bounds), [park])
  const perf = usePerf()
  const quality = useMemo(defaultQuality, [])
  const controls = useRef<OrbitLike | null>(null)
  const focus = useMemo(() => ({ pos: new THREE.Vector3() }), [])
  return (
    <div className={s.page} onContextMenu={(e) => e.preventDefault()}>
      <Canvas flat shadows gl={{ antialias: smoothEdges() }} dpr={[1, quality.dpr]} camera={{ position: [-30, 25, -40], fov: 45, near: 0.1, far: 4000 }}>
        <ParkLights follow={focus} />
        <Skyline />
        <Ground chunks={chunks} height={height} normal={normal} material={leaf.material} />
        <OrbitControls ref={controls as never} makeDefault target={[0, 1, 0]} maxPolarAngle={1.45} maxDistance={1500} enableDamping dampingFactor={0.15} />
        <Resolution max={quality.dpr} />
        <PerfProbe perf={perf} />
        <DebugHandle />
      </Canvas>
      <div className={s.hud}>
        <strong>Parque Fundidora · escala real</strong>
        <p className={s.hint}>Drag: orbit · scroll: zoom · P: perf</p>
      </div>
      <PerfPanel perf={perf} />
    </div>
  )
}

function Ground(props: Omit<React.ComponentProps<typeof ParkGround>, 'levels' | 'onTap'>) {
  const levels = useLevels(props.chunks)
  return <ParkGround {...props} levels={levels} onTap={() => {}} />
}
```

(The `Ground` wrapper exists because `useLevels` must run inside the Canvas. Task 8 lifts levels into the scene when the trees need them too.)

- [ ] **Step 10: Type-check, then a headless look**

Run: `npx tsc --noEmit 2>&1 | grep -E "parque" || echo "no parque errors"`
Expected: `no parque errors`.

Screenshot `http://localhost:3003/prototype/parque` headlessly: adapt `shot-map.mjs` to wait 12 s, since the ground shader takes a while to compile the first time. Read the image. You should see:
- the lawn paper under the camera, with pale paving strokes where paths cross
- the ground running to the haze
- the mountains on the horizon
- the perf panel

Also check the console for errors. Then zoom out with the camera, either by `page.mouse.wheel(0, 3000)` or by setting `window.__jardin.camera.position.set(0, 600, 400)` followed by `window.__jardin.controls.update()`, take a second screenshot, and check there are no holes or cracks between chunks and the park's paths are visible.

- [ ] **Step 11: Commit**

```bash
git add src/pinata/prototype/parque/height.ts src/pinata/prototype/parque/chunks.ts src/pinata/prototype/parque/collar.ts src/pinata/prototype/parque/levels.ts src/pinata/prototype/parque/groundMaterial.ts src/pinata/prototype/parque/ground.tsx src/pinata/prototype/parque/skyline.tsx src/pinata/prototype/parque/lights.tsx src/pinata/prototype/parque/groundMap.ts src/pinata/prototype/parque/load.ts src/pinata/prototype/parque/Park.tsx scripts/parque/check.mjs
git commit -m "Parque: the ground to the horizon (64 m chunks at three levels, the ground map in the jardín's paper, the mountains at their real bearings)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: What stands in the park (water, placeholder buildings and trees, fences, avenues)

**Files:**
- Create: `src/pinata/prototype/parque/shapes.ts`, `water.tsx`, `buildings.tsx`, `trees.tsx`, `edge.tsx`
- Modify: `src/pinata/prototype/parque/Park.tsx` (lift `useLevels` into a `World` component and add the four), `scripts/parque/check.mjs`

**Interfaces:**
- Consumes: `ParkData`, `TREE_KINDS` (Task 3); `Height` (Task 6); `Levels`, `CHUNK`, `chunkKey` (Task 6); `WATER` from `../jardin/terrain`.
- Produces:
  - **`shapes.ts`** (pure, so the check harness can load it; it can't load `.tsx`): `ribbon(line, closed, height, top): BufferGeometry`, `strip(line, width, height): BufferGeometry`, `prism(ring, h, y): BufferGeometry`
  - **`water.tsx`:** `ParkWater({ park })`
  - **`buildings.tsx`:** `Buildings({ park, height })`
  - **`trees.tsx`:** `Trees({ park, levels, height })`
  - **`edge.tsx`:** `Edge({ park, height })`

- [ ] **Step 1: Write the failing geometry tests**

Add to `check.mjs`:

```js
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
  await check('shapes: a prism stands on its footprint, as tall as asked, from y', () => {
    const g = E.prism([[0, 0], [10, 0], [10, 5], [0, 5]], 12, -0.5)
    g.computeBoundingBox()
    const b = g.boundingBox
    near(b.min.y, -0.5, 1e-6, 'base')
    near(b.max.y, 11.5, 1e-6, 'top')
    near(b.min.z, 0, 1e-6, 'z0')
    near(b.max.z, 5, 1e-6, 'z1')
  })
```

Run: `node scripts/parque/check.mjs`
Expected: fails loading `shapes.ts`.

- [ ] **Step 2: Write `shapes.ts`, then run the checks**

```ts
// PROTOTYPE — the park's simple shapes, built from its data: vertical paper strips along a line (fences), flat strips
// (avenues), and prisms raised from footprints (the placeholder buildings). Pure geometry, no React.
import * as THREE from 'three'
import type { Ring, XZ } from './geo'
import type { Height } from './height'

/** a vertical paper strip along a line, from a little under the ground to `top` above it */
export function ribbon(line: XZ[], closed: boolean, height: Height, top: number) {
  const pts = closed ? [...line, line[0]!] : line
  const pos: number[] = []
  const idx: number[] = []
  pts.forEach(([x, z], k) => {
    const y = height(x, z)
    pos.push(x, y - 0.3, z, x, y + top, z)
    if (k > 0) {
      const a = (k - 1) * 2
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** a flat strip `width` wide along a line, just over the ground */
export function strip(line: XZ[], width: number, height: Height) {
  const pos: number[] = []
  const idx: number[] = []
  line.forEach(([x, z], k) => {
    const a = line[Math.max(0, k - 1)]!
    const b = line[Math.min(line.length - 1, k + 1)]!
    const dx = b[0] - a[0]
    const dz = b[1] - a[1]
    const l = Math.hypot(dx, dz) || 1
    const nx = (-dz / l) * (width / 2)
    const nz = (dx / l) * (width / 2)
    pos.push(x + nx, height(x + nx, z + nz) + 0.06, z + nz, x - nx, height(x - nx, z - nz) + 0.06, z - nz)
    if (k > 0) {
      const v = (k - 1) * 2
      idx.push(v, v + 1, v + 2, v + 2, v + 1, v + 3)
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  g.setIndex(idx)
  return g
}

/** a footprint raised from y by h (the shape is drawn in x, −z, extruded up +z, then stood up) */
export function prism(ring: Ring, h: number, y: number) {
  const shape = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z)))
  const g = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false })
  g.rotateX(-Math.PI / 2)
  g.translate(0, y, 0)
  g.clearGroups()
  g.deleteAttribute('uv')
  return g
}
```

Run: `node scripts/parque/check.mjs`
Expected: the `shapes:` checks pass.

- [ ] **Step 3: Write `edge.tsx`**

```tsx
// PROTOTYPE — the park's edges: its fence (a paper strip along the whole OSM polygon, 1.8 m), Zona Oriente behind a
// green restoration fence (2.4 m; kept free for later), and the avenues round and through it as flat grey paper strips.
// The walkable main body stops at the tail cut too, where there's no fence yet (the look rounds can add a hedge).
import { useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { ParkData } from './data/types'
import type { Height } from './height'
import { ribbon, strip } from './shapes'

export function Edge({ park, height }: { park: ParkData; height: Height }) {
  const { fence, oriente, roads } = useMemo(
    () => ({
      fence: ribbon(park.fence, true, height, 1.8),
      oriente: ribbon(park.oriente, true, height, 2.4),
      roads: mergeGeometries(park.roads.filter((r) => r.line.length > 1).map((r) => strip(r.line, r.width, height))),
    }),
    [park, height],
  )
  return (
    <group userData={{ perf: 'edge' }}>
      <mesh geometry={fence} raycast={() => null}>
        <meshLambertMaterial color="#7d6b5d" side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={oriente} raycast={() => null}>
        <meshLambertMaterial color="#4f8a4b" side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={roads} raycast={() => null} receiveShadow>
        <meshLambertMaterial color="#6b6663" polygonOffset polygonOffsetFactor={-2} />
      </mesh>
    </group>
  )
}
```

- [ ] **Step 4: Write `buildings.tsx`**

```tsx
// PROTOTYPE — the park's buildings as plain paper prisms from their real footprints and heights (placeholders: their
// looks come in the look rounds): the park's own in card brown (one mesh), the four heroes in brick red (one mesh; Horno
// 3, Nave Lewis, Arena Monterrey), the city round the park in pale grey (one mesh), the gate canopies as thin roofs, and
// the seven chimneys as instanced cylinders.
import { useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { ParkData } from './data/types'
import type { Ring } from './geo'
import type { Height } from './height'
import { prism } from './shapes'

export function Buildings({ park, height }: { park: ParkData; height: Height }) {
  const { own, heroes, city, chimneys } = useMemo(() => {
    const base = (r: Ring) => Math.min(...r.map(([x, z]) => height(x, z))) - 0.5
    const merge = (gs: THREE.BufferGeometry[]) => (gs.length ? mergeGeometries(gs) : new THREE.BufferGeometry())
    const own = merge(
      park.buildings
        .filter((b) => !b.city && !b.hero)
        .map((b) => (b.kind === 'canopy' ? prism(b.ring, 0.5, base(b.ring) + 0.5 + 3.4) : prism(b.ring, b.height + 0.5, base(b.ring)))),
    )
    const heroes = merge(park.buildings.filter((b) => b.hero).map((b) => prism(b.ring, b.height + 0.5, base(b.ring))))
    const city = merge(park.buildings.filter((b) => b.city && !b.hero).map((b) => prism(b.ring, b.height + 0.5, base(b.ring))))
    const stacks = park.points.filter((p) => p.kind === 'chimney')
    const chimneys = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1.5, 1, 14).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: '#8a4f43' }), stacks.length)
    const m = new THREE.Matrix4()
    stacks.forEach((p, k) => {
      m.compose(new THREE.Vector3(p.at[0], height(p.at[0], p.at[1]) - 0.3, p.at[1]), new THREE.Quaternion(), new THREE.Vector3(1, p.height, 1))
      chimneys.setMatrixAt(k, m)
    })
    chimneys.castShadow = true
    return { own, heroes, city, chimneys }
  }, [park, height])
  return (
    <group userData={{ perf: 'buildings' }}>
      <mesh geometry={own} castShadow receiveShadow raycast={() => null}>
        <meshLambertMaterial color="#d8b48a" />
      </mesh>
      <mesh geometry={heroes} castShadow receiveShadow raycast={() => null}>
        <meshLambertMaterial color="#b5574b" />
      </mesh>
      <mesh geometry={city} raycast={() => null}>
        <meshLambertMaterial color="#cfc6bb" />
      </mesh>
      <primitive object={chimneys} raycast={() => null} />
    </group>
  )
}
```

- [ ] **Step 5: Write `water.tsx`**

```tsx
// PROTOTYPE — the park's water surfaces at the jardín's water line (Lago Aceración with its two islands, the fountains,
// the canal and the pond by Expedición Amazonia), one mesh; the ground sinks into basins under them (height.ts).
import { useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { WATER } from '../jardin/terrain'
import type { ParkData } from './data/types'

export function ParkWater({ park }: { park: ParkData }) {
  const geometry = useMemo(() => {
    const gs = park.water.map((w) => {
      const shape = new THREE.Shape(w.ring.map(([x, z]) => new THREE.Vector2(x, -z)))
      shape.holes = w.holes.map((h) => new THREE.Path(h.map(([x, z]) => new THREE.Vector2(x, -z))))
      const g = new THREE.ShapeGeometry(shape)
      g.rotateX(-Math.PI / 2)
      g.deleteAttribute('uv')
      return g
    })
    const g = gs.length ? mergeGeometries(gs) : new THREE.BufferGeometry()
    g.translate(0, WATER, 0)
    return g
  }, [park])
  return (
    <mesh geometry={geometry} receiveShadow raycast={() => null} userData={{ perf: 'water' }}>
      <meshStandardMaterial color="#3aa0d8" transparent opacity={0.82} roughness={0.35} />
    </mesh>
  )
}
```

(`rotateX(−π/2)` maps shape (x, y) to (x, 0, −y); the shape was drawn in (x, −z), so it lands at (x, 0, z).)

- [ ] **Step 6: Write `trees.tsx`**

```tsx
// PROTOTYPE — the park's trees as placeholder paper cones (the tree look round replaces them), each kind in its colour
// and proportions: sabinos tall and narrow by the water, encinos broad, anacahuitas and palo verdes small. Instanced per
// level of detail (near: 12-sided cones with trunks, casting shadows; mid: 6-sided; far: 4-sided), rebuilt when chunk
// levels change.
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { chunkKey } from './chunks'
import type { ParkData } from './data/types'
import type { Height } from './height'
import type { Levels } from './levels'

/** by TREE_KINDS index: sabino, encino, anacahuita, palo verde */
const COLORS = ['#2f6b3a', '#3f8a3f', '#5aa04a', '#9ab84a'].map((c) => new THREE.Color(c))
const WIDTH = [0.8, 1, 0.8, 1.1]
const RADIAL = [12, 6, 4]

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, count: number) {
  const m = new THREE.InstancedMesh(geometry, material, Math.max(1, count))
  m.count = 0
  m.frustumCulled = false
  return m
}

export function Trees({ park, levels, height }: { park: ParkData; levels: Levels; height: Height }) {
  const n = park.trees.length / 4
  const { crowns, trunks, base } = useMemo(() => {
    const paper = new THREE.MeshLambertMaterial({ color: '#ffffff' })
    const crowns = RADIAL.map((r) => mesh(new THREE.ConeGeometry(0.45, 0.8, r).translate(0, 0.6, 0), paper, n))
    crowns[0]!.castShadow = true
    const trunks = mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.3, 6).translate(0, 0.15, 0), new THREE.MeshLambertMaterial({ color: '#7a5230' }), n)
    trunks.castShadow = true
    const base = new Float32Array(n)
    for (let t = 0; t < n; t++) base[t] = height(park.trees[t * 4]!, park.trees[t * 4 + 1]!) - 0.2
    return { crowns, trunks, base }
  }, [park, height, n])
  const seen = useRef(-1)
  const m4 = useMemo(() => new THREE.Matrix4(), [])
  const v = useMemo(() => new THREE.Vector3(), [])
  const q = useMemo(() => new THREE.Quaternion(), [])
  const sc = useMemo(() => new THREE.Vector3(), [])
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), [])
  useFrame(() => {
    if (seen.current === levels.version) return
    seen.current = levels.version
    const counts = [0, 0, 0]
    for (let t = 0; t < n; t++) {
      const x = park.trees[t * 4]!
      const z = park.trees[t * 4 + 1]!
      const kind = park.trees[t * 4 + 2]!
      const h = park.trees[t * 4 + 3]!
      const key = chunkKey(x, z)
      const level = key === '0,0' ? 0 : (levels.of.get(key) ?? 2)
      const w = WIDTH[kind]!
      m4.compose(v.set(x, base[t]!, z), q.setFromAxisAngle(up, (t * 2.399) % 6.283), sc.set(h * w, h, h * w))
      const c = crowns[level]!
      c.setMatrixAt(counts[level]!, m4)
      c.setColorAt(counts[level]!, COLORS[kind]!)
      if (level === 0) trunks.setMatrixAt(counts[0]!, m4)
      counts[level]!++
    }
    crowns.forEach((c, l) => {
      c.count = counts[l]!
      c.instanceMatrix.needsUpdate = true
      if (c.instanceColor) c.instanceColor.needsUpdate = true
    })
    trunks.count = counts[0]!
    trunks.instanceMatrix.needsUpdate = true
  })
  return (
    <group userData={{ perf: 'trees' }}>
      {crowns.map((c, k) => (
        <primitive key={k} object={c} raycast={() => null} />
      ))}
      <primitive object={trunks} raycast={() => null} />
    </group>
  )
}
```

- [ ] **Step 7: Put them in the scene**

In `Park.tsx`:
1. Add the imports for `ParkWater`, `Buildings`, `Trees` and `Edge`.
2. Replace the `Ground` wrapper and its use with a `World` component (inside the Canvas) that calls `useLevels` once:

```tsx
function World({ park, chunks, height, normal, material, onTap }: { park: ParkData; chunks: Chunk[]; height: Height; normal: Normal; material: THREE.Material; onTap: (p: THREE.Vector3) => void }) {
  const levels = useLevels(chunks)
  return (
    <>
      <ParkGround chunks={chunks} levels={levels} height={height} normal={normal} material={material} onTap={onTap} />
      <ParkWater park={park} />
      <Buildings park={park} height={height} />
      <Trees park={park} levels={levels} height={height} />
      <Edge park={park} height={height} />
    </>
  )
}
```

3. In `Scene`, render `<World park={park} chunks={chunks} height={height} normal={normal} material={leaf.material} onTap={() => {}} />` where `<Ground … />` was.

Add the type imports: `ParkData` from `./data/types`, `Chunk` from `./chunks`, `Height` and `Normal` from `./height`.

Run: `node scripts/parque/check.mjs && npx tsc --noEmit 2>&1 | grep parque || echo "no parque errors"`
Expected: all passed, then `no parque errors`.

- [ ] **Step 8: A headless look from four places**

Adapt `shot-map.mjs` into a scratchpad script. It opens `/prototype/parque`, waits 12 s, then for each view sets the camera through `window.__jardin` (`camera.position.set(...)`, `controls.target.set(...)`, `controls.update()`), waits 2 s and screenshots. Get the positions from `park.json` (read it with `fs` in the script):

| View | Target | Camera |
| --- | --- | --- |
| **Meadow** | `(horno3.x, 30, horno3.z)` | `(0, 3, 0)` minus 10 m along the direction to Horno 3 |
| **Lake** | the lake's ring mean | `target + (−80, 40, −80)` |
| **Gate A3** | the gate | `gate + (0, 8, 30)` |
| **High** | the map's centre | `centre + (0, 700, 500)` |

Read each image and check:
- **Meadow:** Horno 3 (a tall red prism) with chimneys near it, cone trees, fence strips, mountains.
- **Lake:** water in a sandy basin, with islands.
- **Gate A3:** the fence with avenues behind it.
- **High:** the whole park's shape against the city.

Note the triangles and draw calls from the perf panel in each shot.

- [ ] **Step 9: Commit**

```bash
git add src/pinata/prototype/parque/shapes.ts src/pinata/prototype/parque/water.tsx src/pinata/prototype/parque/buildings.tsx src/pinata/prototype/parque/trees.tsx src/pinata/prototype/parque/edge.tsx src/pinata/prototype/parque/Park.tsx scripts/parque/check.mjs
git commit -m "Parque: water, placeholder buildings and trees at three levels, the fence, Zona Oriente's fence, the avenues

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Walking the park (the plot, the gardener, grass, shadows, the fly key)

**Files:**
- Create: `src/pinata/prototype/parque/plot.tsx`, `parkGrass.tsx`, `fly.tsx`, `scripts/parque/walk.mjs`
- Modify: `src/pinata/prototype/parque/Park.tsx`

**Interfaces:**
- Consumes:
  - from the jardín (Task 5 hooks included):
    - `Gardener`, `Follow`, `newGardener`, `World` from `../jardin/gardener`
    - `Heightfield`, `PLOT`, `WATER`, `inPlot` from `../jardin/terrain`
    - `Pieces`, `GROW_S`, `Placed` from `../jardin/pieces`
    - `PropKey` from `../jardin/props`
    - `tuftGeometry` from `../jardin/grass`
    - `BlobShadows`, `ShadowMap` from `../jardin/quality`
    - `useHotkeys` from `../jardin/common`
  - `GroundMap` (Tasks 4 and 6)
- Produces:
  - **`plot.tsx`:** `usePresetPlot(): { field: Heightfield; pieces: Placed[]; blocked: (x, z) => boolean }`, `PresetPlot({ plot, material, onTap })`
  - **`parkGrass.tsx`:** `ParkGrass({ focus, groundAt, bare })`
  - **`fly.tsx`:** `FlyCam({ controls })`
  - the page exposes `window.__park` (the `ParkData`) and `window.__gardener` (the `GardenerState`) in dev
  - **`walk.mjs`:** CLI `node scripts/parque/walk.mjs [base]`

- [ ] **Step 1: Write the preset plot**

Create `src/pinata/prototype/parque/plot.tsx`:

```tsx
// PROTOTYPE — the garden in the park, fixed for now (editing it stays on /prototype/jardin until the two pages merge):
// the jardín's sculptable heightfield with a pond dug in it, three cempasúchil in bloom, a tree and a nopal, on the
// jardín's 1 m grid, in the park's ground paper, with the jardín's water plane.
import { useMemo, useRef } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { GROW_S, Pieces, type Placed } from '../jardin/pieces'
import type { PropKey } from '../jardin/props'
import { Heightfield, PLOT, WATER } from '../jardin/terrain'

export function usePresetPlot() {
  return useMemo(() => {
    const field = new Heightfield()
    for (let i = 0; i < 26; i++) field.sculpt('dig', 4, 3, 1.7, 0.05)
    field.flush()
    const layout: [PropKey, number, number][] = [
      ['maceta', 1, -5],
      ['maceta', 2, -5],
      ['maceta', 1, -4],
      ['arbol', -6, 4],
      ['nopal', -2, 5],
    ]
    const occ = new Int32Array(PLOT * PLOT).fill(-1)
    const pieces: Placed[] = layout.map(([key, x, z], k) => {
      const tx = x + PLOT / 2
      const tz = z + PLOT / 2
      occ[tz * PLOT + tx] = k + 1
      return { id: k + 1, key, tx, tz, rot: k % 4, at: -GROW_S }
    })
    const blocked = (x: number, z: number) => {
      const tx = Math.floor(x + PLOT / 2)
      const tz = Math.floor(z + PLOT / 2)
      return tx >= 0 && tz >= 0 && tx < PLOT && tz < PLOT && occ[tz * PLOT + tx] !== -1
    }
    return { field, pieces, blocked }
  }, [])
}

export function PresetPlot({ plot, material, onTap }: { plot: ReturnType<typeof usePresetPlot>; material: THREE.Material; onTap: (p: THREE.Vector3) => void }) {
  const clock = useRef(0)
  return (
    <group>
      <mesh
        geometry={plot.field.geometry}
        material={material}
        receiveShadow
        userData={{ perf: 'ground' }}
        onClick={(e: ThreeEvent<MouseEvent>) => e.delta <= 4 && onTap(e.point.clone())}
      />
      <mesh rotation-x={-Math.PI / 2} position={[0, WATER, 0]} raycast={() => null} receiveShadow userData={{ perf: 'water' }}>
        <planeGeometry args={[PLOT, PLOT]} />
        <meshStandardMaterial color="#3aa0d8" transparent opacity={0.82} roughness={0.35} />
      </mesh>
      <Pieces pieces={plot.pieces} field={plot.field} clock={clock} onPick={(_, e) => e.stopPropagation()} />
    </group>
  )
}
```

- [ ] **Step 2: Write the park's grass**

Create `src/pinata/prototype/parque/parkGrass.tsx`:

```tsx
// PROTOTYPE — grass tufts (the jardín's seven-blade paper tuft) in a 36 m window round the gardener, one per 1.6 m cell
// wherever the ground is grass: none on paving, water, the city, the plot's pond or dug soil, and fewer under trees.
// Each cell's tuft is fixed by the cell (a hash), so as the window moves with the gardener (every 6 m) tufts stay put.
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { tuftGeometry } from '../jardin/grass'

const CELL = 1.6
const REACH = 36
const SIDE = Math.ceil((REACH * 2) / CELL)
const hash = (x: number, z: number) => {
  const h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453
  return h - Math.floor(h)
}

export function ParkGrass({
  focus,
  groundAt,
  bare,
}: {
  focus: THREE.Vector3
  groundAt: (x: number, z: number) => number
  /** no tuft here (a hash in 0–1 is passed, to thin tufts out by chance) */
  bare: (x: number, z: number, chance: number) => boolean
}) {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(tuftGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1 }), SIDE * SIDE)
    m.receiveShadow = true
    m.frustumCulled = false
    m.count = 0
    return m
  }, [])
  const at = useRef<string>('')
  const m4 = useMemo(() => new THREE.Matrix4(), [])
  const v = useMemo(() => new THREE.Vector3(), [])
  const q = useMemo(() => new THREE.Quaternion(), [])
  const s = useMemo(() => new THREE.Vector3(), [])
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), [])
  useFrame(() => {
    const cx = Math.round(focus.x / 6) * 6
    const cz = Math.round(focus.z / 6) * 6
    const key = `${cx},${cz}`
    if (key === at.current) return
    at.current = key
    let n = 0
    const i0 = Math.floor((cx - REACH) / CELL)
    const j0 = Math.floor((cz - REACH) / CELL)
    for (let j = 0; j < SIDE; j++)
      for (let i = 0; i < SIDE; i++) {
        const gi = i0 + i
        const gj = j0 + j
        const h1 = hash(gi, gj)
        const h2 = hash(gi + 7.1, gj - 3.3)
        const x = (gi + h1) * CELL
        const z = (gj + h2) * CELL
        if (Math.hypot(x - cx, z - cz) > REACH || bare(x, z, h2)) continue
        m4.compose(v.set(x, groundAt(x, z) - 0.01, z), q.setFromAxisAngle(up, h1 * 6.283), s.setScalar(0.8 + h2 * 0.8))
        mesh.setMatrixAt(n++, m4)
      }
    mesh.count = n
    mesh.instanceMatrix.needsUpdate = true
  })
  return <primitive object={mesh} raycast={() => null} userData={{ perf: 'grass' }} />
}
```

- [ ] **Step 3: Write the fly key's camera**

Create `src/pinata/prototype/parque/fly.tsx`:

```tsx
// PROTOTYPE — F flies over the park (a debug view for checking the whole map): the camera lifts to ~180 m, WASD or the
// arrows glide it and its target over the park at 100 m/s (shift 300), the orbit reaches out to 1.5 km. The gardener
// waits where it was; F again glides the camera back down behind it.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { OrbitLike } from './Park'

export function FlyCam({ controls }: { controls: React.RefObject<OrbitLike | null> }) {
  const camera = useThree((st) => st.camera)
  const keys = useRef(new Set<string>())
  useEffect(() => {
    const down = (e: KeyboardEvent) => void keys.current.add(e.key.toLowerCase())
    const up = (e: KeyboardEvent) => void keys.current.delete(e.key.toLowerCase())
    addEventListener('keydown', down)
    addEventListener('keyup', up)
    const c = controls.current
    if (c) {
      c.minDistance = 20
      c.maxDistance = 1500
      camera.position.set(c.target.x - 80, 180, c.target.z - 120)
      c.update()
    }
    return () => {
      removeEventListener('keydown', down)
      removeEventListener('keyup', up)
    }
  }, [controls, camera])
  const fwd = useMemo(() => new THREE.Vector3(), [])
  const step = useMemo(() => new THREE.Vector3(), [])
  useFrame((_, raw) => {
    const c = controls.current
    if (!c) return
    const k = keys.current
    const f = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0)
    const r = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0)
    if (!f && !r) return
    camera.getWorldDirection(fwd)
    fwd.y = 0
    fwd.normalize()
    const speed = (k.has('shift') ? 300 : 100) * Math.min(raw, 0.1)
    step.set(fwd.x * f - fwd.z * r, 0, fwd.z * f + fwd.x * r).multiplyScalar(speed)
    camera.position.add(step)
    c.target.add(step)
    c.update()
  })
  return null
}
```

- [ ] **Step 4: The scene, walking**

Replace `Scene` in `Park.tsx` with the walking version. Keep `Park`, `smoothEdges`, `OrbitLike` and `World`. Add the imports: `useEffect`, `useState`, `useFrame` from R3F, `Follow`, `Gardener`, `newGardener` and `type World as GardenerWorld` from `../jardin/gardener`, `useHotkeys` from `../jardin/common`, `BlobShadows` and `ShadowMap` from `../jardin/quality`, `PLOT`, `WATER` and `inPlot` from `../jardin/terrain`, and `FlyCam`, `ParkGrass`, `PresetPlot` and `usePresetPlot` from the new files.

```tsx
function Scene({ loaded, flat, bench }: { loaded: Loaded; flat: FlatKey; bench: boolean }) {
  const { park, ground } = loaded
  const height = useMemo(() => heightFn((x, z) => ground.sample(3, x, z)), [ground])
  const normal = useMemo(() => normalFn(height), [height])
  const leaf = useMemo(() => parkGroundMaterial(flat, ground), [flat, ground])
  const chunks = useMemo(() => chunksOver(park.bounds), [park])
  const plot = usePresetPlot()
  const inField = (x: number, z: number) => Math.abs(x) < PLOT / 2 + 1 && Math.abs(z) < PLOT / 2 + 1
  const groundAt = (x: number, z: number) => (inField(x, z) ? plot.field.at(x, z) : height(x, z))
  const world = useMemo<GardenerWorld>(() => ({ ground: height, walkable: (x, z) => ground.walkable(x, z) }), [height, ground])
  const bare = (x: number, z: number, chance: number) =>
    !ground.contains(x, z) ||
    ground.sample(0, x, z) > 0.4 ||
    ground.sample(3, x, z) > 0.1 ||
    (ground.sample(2, x, z) > 0.6 && chance < 0.6) ||
    (inPlot(x, z) && (plot.field.at(x, z) < WATER + 0.05 || plot.field.dugAt(x, z) > 0.04)) ||
    plot.blocked(x, z)
  const gardener = useMemo(() => {
    const g = newGardener()
    // facing Horno 3 across the park (it faces +x at yaw 0)
    g.yaw = Math.atan2(-park.horno3[1], park.horno3[0])
    return g
  }, [park])
  const [fly, setFly] = useState(false)
  useHotkeys((k) => k === 'f' && setFly((f) => !f))
  const perf = usePerf()
  const quality = useMemo(defaultQuality, [])
  const controls = useRef<OrbitLike | null>(null)
  const where = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { __park: park, __gardener: gardener })
  }, [park, gardener])
  return (
    <div className={s.page} onContextMenu={(e) => e.preventDefault()}>
      <Canvas flat shadows gl={{ antialias: smoothEdges() }} dpr={[1, quality.dpr]} performance={{ min: 0.5, debounce: 250 }} camera={{ position: [-6, 5, -2], fov: 45, near: 0.1, far: 4000 }}>
        <ParkLights follow={gardener} />
        <Skyline />
        <World park={park} chunks={chunks} height={height} normal={normal} material={leaf.material} onTap={(p) => void (gardener.goal = p)} />
        <PresetPlot plot={plot} material={leaf.material} onTap={(p) => void (gardener.goal = p)} />
        <ParkGrass focus={gardener.pos} groundAt={groundAt} bare={bare} />
        <group userData={{ perf: 'piñatas' }}>
          <Gardener state={gardener} field={plot.field} blocked={plot.blocked} active={!fly} world={world} />
        </group>
        <OrbitControls ref={controls as never} makeDefault target={[0, 1, 0]} maxPolarAngle={1.45} enableDamping dampingFactor={0.15} />
        {fly ? <FlyCam controls={controls} /> : <Follow state={gardener} explore controls={controls as never} />}
        <Where gardener={gardener} park={park} out={where} />
        <Resolution max={quality.dpr} />
        <ShadowMap enabled stamp={() => []} live={() => false} />
        <BlobShadows field={plot.field} ground={groundAt} />
        <PerfProbe perf={perf} />
        <DebugHandle />
      </Canvas>
      <div className={s.hud}>
        <strong>Parque Fundidora · escala real</strong>
        <p className={s.hint}>{fly ? 'Flying: WASD glides (shift: faster) · drag: orbit · F: back to the gardener' : 'Tap the ground or WASD to walk (shift runs) · F: fly over the park · P: perf'}</p>
        <p className={s.where} ref={where} />
      </div>
      <PerfPanel perf={perf} />
    </div>
  )
}

/** where the gardener is, in metres from Horno 3 (the research's frame), twice a second */
function Where({ gardener, park, out }: { gardener: { pos: THREE.Vector3 }; park: ParkData; out: React.RefObject<HTMLParagraphElement | null> }) {
  const since = useRef(0)
  useFrame((_, dt) => {
    since.current += dt
    if (since.current < 0.5 || !out.current) return
    since.current = 0
    const e = gardener.pos.x - park.horno3[0]
    const n = park.horno3[1] - gardener.pos.z
    out.current.textContent = `${Math.abs(e).toFixed(0)} m ${e >= 0 ? 'E' : 'W'} · ${Math.abs(n).toFixed(0)} m ${n >= 0 ? 'N' : 'S'} of Horno 3`
  })
  return null
}
```

`bench` is unused until Task 9.

- [ ] **Step 5: Type-check**

Run: `node scripts/parque/check.mjs && npx tsc --noEmit 2>&1 | grep parque || echo "no parque errors"`
Expected: all passed, then `no parque errors`.

- [ ] **Step 6: Write the headless walk script**

Create `scripts/parque/walk.mjs`:

```js
// PROTOTYPE tooling — Parque Fundidora in headless Chrome: walks the gardener (W held for 2 s must move it), walks it into
// Nave Lewis (it must never end up inside), then flies (F) and screenshots fixed viewpoints: the meadow toward Horno 3, the
// lake, gate A3 from inside, and high over the park. With --bench it first runs ?bench=1 and prints its results.
// usage: node scripts/parque/walk.mjs [http://localhost:3003] [--bench]   (screenshots → $OUT, default the OS temp folder)
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { chromium } from 'playwright-core'

const base = process.argv.find((a) => a.startsWith('http')) ?? 'http://localhost:3003'
const out = process.env.OUT ?? path.join(os.tmpdir(), 'parque-shots')
fs.mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
page.on('console', (m) => m.type() === 'error' && console.log('console:', m.text()))
let failed = false

if (process.argv.includes('--bench')) {
  await page.goto(`${base}/prototype/parque?bench=1`)
  await page.waitForSelector('[data-bench-done]', { timeout: 300000 })
  console.log(await page.textContent('[data-bench-done]'))
}

await page.goto(`${base}/prototype/parque`)
await page.waitForFunction(() => window.__park && window.__gardener && window.__jardin, null, { timeout: 120000 })
await page.waitForTimeout(8000)
await page.keyboard.press('p') // fold the perf panel so it doesn't cover the view
const pos = () => page.evaluate(() => window.__gardener.pos.toArray())
const a = await pos()
await page.keyboard.down('w')
await page.waitForTimeout(2000)
await page.keyboard.up('w')
const b = await pos()
const walked = Math.hypot(b[0] - a[0], b[2] - a[2])
console.log(`walked ${walked.toFixed(1)} m with W held 2 s`)
if (walked < 2) {
  console.log('FAIL: the gardener did not walk')
  failed = true
}
await page.screenshot({ path: path.join(out, 'walking.png') })

// into a wall: stand the gardener 10 m north of Nave Lewis's northernmost point, send it at the building's middle for
// 8 s, and it must end up outside the footprint (it slides along the wall or stops, never walks through)
const wall = await page.evaluate(async () => {
  const p = window.__park
  const g = window.__gardener
  const lewis = p.buildings.find((x) => x.hero === 'naveLewis').ring
  const inside = (x, z) => {
    let k = false
    for (let i = 0, j = lewis.length - 1; i < lewis.length; j = i++) {
      const [xi, zi] = lewis[i]
      const [xj, zj] = lewis[j]
      if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) k = !k
    }
    return k
  }
  const c = lewis.reduce((s, q) => [s[0] + q[0] / lewis.length, s[1] + q[1] / lewis.length], [0, 0])
  const north = lewis.reduce((a, q) => (q[1] < a[1] ? q : a))
  g.pos.set(north[0], 0, north[1] - 10)
  g.goal = g.pos.clone().set(c[0], 0, c[1])
  await new Promise((r) => setTimeout(r, 8000))
  return { at: [g.pos.x, g.pos.z], inside: inside(g.pos.x, g.pos.z) }
})
console.log(`sent into Nave Lewis: ended at ${wall.at.map((v) => v.toFixed(1)).join(', ')}, ${wall.inside ? 'INSIDE' : 'outside'} the footprint`)
if (wall.inside) {
  console.log('FAIL: the gardener walked into Nave Lewis')
  failed = true
}

await page.keyboard.press('f')
await page.waitForTimeout(1500)
const views = await page.evaluate(() => {
  const p = window.__park
  const mean = (r) => r.reduce((s, q) => [s[0] + q[0] / r.length, s[1] + q[1] / r.length], [0, 0])
  const [hx, hz] = p.horno3
  const d = Math.hypot(hx, hz)
  const lake = mean(p.water.filter((w) => w.name === 'Lago Aceración').sort((a, b) => b.ring.length - a.ring.length)[0].ring)
  const gate = p.points.find((q) => q.kind === 'gate' && q.name === 'A3').at
  const cx = (p.map.x0 + p.map.x1) / 2
  const cz = (p.map.z0 + p.map.z1) / 2
  return [
    { name: 'meadow-to-horno3', cam: [(-hx / d) * 10, 3, (-hz / d) * 10], target: [hx, 30, hz] },
    { name: 'lake', cam: [lake[0] - 80, 40, lake[1] - 80], target: [lake[0], 0, lake[1]] },
    { name: 'gate-a3', cam: [gate[0], 8, gate[1] + 30], target: [gate[0], 1, gate[1]] },
    { name: 'high', cam: [cx, 700, cz + 500], target: [cx, 0, cz] },
  ]
})
for (const v of views) {
  await page.evaluate((v) => {
    const { camera, controls } = window.__jardin
    camera.position.set(...v.cam)
    controls.target.set(...v.target)
    controls.update()
  }, v)
  await page.waitForTimeout(2500)
  await page.screenshot({ path: path.join(out, `${v.name}.png`) })
  console.log('shot', path.join(out, `${v.name}.png`))
}
await browser.close()
if (failed) process.exit(1)
```

- [ ] **Step 7: Run it, and read the screenshots**

Run: `node scripts/parque/walk.mjs`
Expected: `walked` at least 3 m, the gardener outside Nave Lewis's footprint after being sent at it, and five screenshots. Read `walking.png`: the gardener in its outfit on the garden, pond and flowers, tufts round it, and the meadow running off to Horno 3 in the haze. Read the other four as in Task 7 Step 8.

- [ ] **Step 8: Commit**

```bash
git add src/pinata/prototype/parque/plot.tsx src/pinata/prototype/parque/parkGrass.tsx src/pinata/prototype/parque/fly.tsx src/pinata/prototype/parque/Park.tsx scripts/parque/walk.mjs
git commit -m "Parque: walk the park from the garden (the preset plot, the gardener within the fence, grass round it, shadows, F to fly over)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: The phone benchmark, the numbers, and the docs

**Files:**
- Create: `src/pinata/prototype/parque/bench.tsx`
- Modify: `src/pinata/prototype/parque/Park.tsx`, `docs/game-vision.md` (§2's park paragraph, §4 step 1 row)

**Interfaces:**
- Consumes: `ParkData`, `GardenerState` from `../jardin/gardener`, `OrbitLike`.
- Produces:
  - **`bench.tsx`:** `interface ParkBenchRow { phase: string; fps: number; p95: number; triangles: number; calls: number }`, `ParkBench({ park, gardener, controls, setFly, onDone })`, `ParkBenchResults({ rows })` (renders `<pre data-bench-done>`)

- [ ] **Step 1: Write the benchmark**

Create `src/pinata/prototype/parque/bench.tsx`:

```tsx
// PROTOTYPE — ?bench=1 on the park, for phones: it runs by itself and ends on results to copy.
//   meadow         8 s at the garden, the camera circling the gardener
//   to Nave Lewis  the gardener carried at a run from the garden to the north side of Nave Lewis
//   to the lake    from there to Lago Aceración's west shore
//   fly-over       14 s circling the whole park from 200 m up
// Each phase records fps, the 95th-percentile frame time, and average triangles and draw calls.
import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type { GardenerState } from '../jardin/gardener'
import type { ParkData } from './data/types'
import { centroid } from './geo'
import type { OrbitLike } from './Park'
import s from './Park.module.css'

export interface ParkBenchRow {
  phase: string
  fps: number
  p95: number
  triangles: number
  calls: number
}
const PHASES = ['meadow', 'to Nave Lewis', 'to the lake', 'fly-over'] as const
const RUN = 4.2

export function ParkBench({
  park,
  gardener,
  controls,
  setFly,
  onDone,
}: {
  park: ParkData
  gardener: GardenerState
  controls: React.RefObject<OrbitLike | null>
  setFly: (f: boolean) => void
  onDone: (rows: ParkBenchRow[]) => void
}) {
  const gl = useThree((st) => st.gl)
  const camera = useThree((st) => st.camera)
  const route = useMemo(() => {
    const lewis = centroid(park.buildings.find((b) => b.hero === 'naveLewis')!.ring)
    const lakes = park.water.filter((w) => w.name === 'Lago Aceración')
    const lake = centroid(lakes.reduce((a, b) => (a.ring.length > b.ring.length ? a : b)).ring)
    return { start: [0, 6] as const, lewis: [lewis[0], lewis[1] - 60] as const, lake: [lake[0] - 200, lake[1]] as const }
  }, [park])
  const st = useRef({ phase: 0, t: 0, frames: [] as number[], tris: 0, calls: 0, rows: [] as ParkBenchRow[], done: false })
  useFrame((_, raw) => {
    const b = st.current
    if (b.done) return
    b.t += raw
    if (b.t > 0.5) {
      b.frames.push(raw * 1000)
      b.tris += gl.info.render.triangles
      b.calls += gl.info.render.calls
    }
    const phase = PHASES[b.phase]!
    const c = controls.current
    let over = false
    if (phase === 'meadow') {
      const p = gardener.pos
      camera.position.set(p.x + Math.cos(b.t * 0.6) * 8, p.y + 4, p.z + Math.sin(b.t * 0.6) * 8)
      c?.target.set(p.x, p.y + 1.1, p.z)
      c?.update()
      over = b.t > 8
    } else if (phase === 'fly-over') {
      const cx = (park.map.x0 + park.map.x1) / 2
      const cz = (park.map.z0 + park.map.z1) / 2
      camera.position.set(cx + Math.cos(b.t * 0.4) * 450, 200, cz + Math.sin(b.t * 0.4) * 450)
      c?.target.set(cx, 0, cz)
      c?.update()
      over = b.t > 14
    } else {
      const [a, z] = phase === 'to Nave Lewis' ? [route.start, route.lewis] : [route.lewis, route.lake]
      const d = Math.hypot(z[0] - a[0], z[1] - a[1])
      const k = Math.min(1, (b.t * RUN) / d)
      gardener.pos.set(a[0] + (z[0] - a[0]) * k, gardener.pos.y, a[1] + (z[1] - a[1]) * k)
      gardener.yaw = Math.atan2(-(z[1] - a[1]), z[0] - a[0])
      over = k >= 1
    }
    if (!over) return
    const n = Math.max(1, b.frames.length)
    const sorted = b.frames.slice().sort((x, y) => x - y)
    b.rows.push({
      phase,
      fps: Math.round((1000 * n) / Math.max(1, b.frames.reduce((x, y) => x + y, 0))),
      p95: Math.round(sorted[Math.floor(n * 0.95)] ?? 0),
      triangles: Math.round(b.tris / n),
      calls: Math.round(b.calls / n),
    })
    Object.assign(b, { t: 0, frames: [], tris: 0, calls: 0 })
    b.phase++
    if (b.phase === PHASES.length) {
      b.done = true
      onDone(b.rows)
    } else if (PHASES[b.phase] === 'fly-over') setFly(true)
  })
  return null
}

export function ParkBenchResults({ rows }: { rows: ParkBenchRow[] }) {
  const table = [
    'phase           fps   p95 ms   triangles   draw calls',
    ...rows.map((r) => `${r.phase.padEnd(15)} ${String(r.fps).padStart(3)}   ${String(r.p95).padStart(6)}   ${r.triangles.toLocaleString('en-US').padStart(9)}   ${String(r.calls).padStart(10)}`),
    '',
    `${navigator.userAgent}`,
    `${window.innerWidth}×${window.innerHeight} @ ${devicePixelRatio}×`,
  ].join('\n')
  return (
    <pre className={s.bench} data-bench-done>
      {table}
    </pre>
  )
}
```

- [ ] **Step 2: Wire it into the scene**

In `Park.tsx`'s `Scene`:
1. Add `const [rows, setRows] = useState<ParkBenchRow[] | null>(null)`.
2. Inside the Canvas, add `{bench && !rows && <ParkBench park={park} gardener={gardener} controls={controls} setFly={setFly} onDone={setRows} />}`.
3. After the HUD, add `{rows && <ParkBenchResults rows={rows} />}`.
4. During the bench, the Gardener must not take input, so pass `active={!fly && !bench}`.
5. Import `ParkBench`, `ParkBenchResults` and `type ParkBenchRow` from `./bench`.

Run: `npx tsc --noEmit 2>&1 | grep parque || echo "no parque errors"`
Expected: `no parque errors`.

- [ ] **Step 3: Run the bench headlessly**

Run: `node scripts/parque/walk.mjs --bench`
Expected: the results table (4 phases) prints, then the walk checks and screenshots pass as in Task 8. Record the table.

On a desktop, triangles should be under ~300k and draw calls under ~120 in the three walking phases. If they're over:
- **Triangles:** lower the far trees' count first (for example, skip far trees beyond 700 m in `trees.tsx`).
- **Draw calls:** look for per-object meshes that should be merged or instanced. The perf panel's breakdown names the tag.

Fix the cause, re-run, and record both results in the commit message.

- [ ] **Step 4: Update the vision doc**

In `docs/game-vision.md`:
1. **§4, row 1.** Replace the Status cell of step 1 with: `the real park walkable at 1:1 (/prototype/parque: the NW meadow plot, OSM paths, water, buildings, satellite trees, placeholders for looks); next: the look rounds, then riding the caballo`.
2. **§2.** Replace the paragraph that begins "The garden prototype already puts the Cerro de la Silla on the horizon" with:

```markdown
The park is laid out at real scale on `/prototype/parque` (spec: `superpowers/specs/2026-09-26-fundidora-park-design.md`):
the home plot is in the north-west meadow (Zona Oriente is kept free for later plans), the whole main body is walkable,
the paths, water, buildings, chimneys and gates come from OpenStreetMap, the trees and lawns from a satellite trace with a
hand-edited layer, and the city and mountains stand round it at their real bearings. Buildings and trees are
placeholders until the look rounds; Horno 3, the chimneys, Nave Lewis and Arena Monterrey get papercraft models of their
own. Sources to credit are listed in [`credits.md`](credits.md).
```

- [ ] **Step 5: Commit**

```bash
git add src/pinata/prototype/parque/bench.tsx src/pinata/prototype/parque/Park.tsx docs/game-vision.md
git commit -m "Parque: ?bench=1 (meadow, walks, fly-over) and the vision doc

Headless desktop bench: <paste the table>

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Replace `<paste the table>` with the actual table from Step 3.

**Controller checkpoint (not a subagent step):** send the user the screenshots and the table. Ask them to run the bench on their iPhone: start `pnpm test:phoneLAN`, open `/prototype/parque?bench=1` on the phone, and paste back the results. That opens the first look round (trees) with `mattpocock-skills:prototype`.

---

## Spec deviations (applied to the spec with this plan's commit)

1. **The hand edits** live in `scripts/parque/edits.ts` and are applied at build time. `build-park.mjs` writes the edited `cover.png`; the raw trace is kept as `cover-traced.png`.
2. **The cover spans the whole park polygon's bounding box** plus 60 m (the tail too), at 2 m. That's about 1115 × 670 px, not about 600 × 420.
3. **`park.json`'s budget** is about 500 KB, not about 300 KB: the trees alone are about 150–200 KB.
4. **The plot's exact spot** is picked by `build-park.mjs`: the nearest clear 26 m square to the meadow's centroid. The debug map is for checking it, and `PLOT_SEED` for overriding it.
5. **The walkable main body** is the fence polygon east of `TAIL_CUT_E` (520 m west of Horno 3).
6. **Grass on this route** is a park-wide window of tufts round the gardener (`parkGrass.tsx`) instead of the jardín's `Grass`, whose tufts only follow the jardín's hills.
7. **Outside the ground map** (the city ring), the ground is plain grey card.
8. **Buildings are one merged mesh at every distance**, not per chunk.
9. **Far trees are individual 4-sided instances**, not clumps per chunk.
10. **The heroes have no far version yet.**
11. **The fence runs continuously across the gates.**
12. **Tree meshes aren't frustum-culled.**
13. **The look rounds should hold far trees to about 15 triangles or fewer each**, or make them per-chunk clumps.

## Self-review notes

- **Spec coverage:**

| Spec section | Where |
| --- | --- |
| §1 route and space | Tasks 4 and 8 |
| §1 main body and fences | Tasks 3 and 7 |
| §1 ground | Tasks 6 and 7 |
| §1 buildings | Task 7 (heights in Task 3) |
| §1 edge and mountains | Tasks 6 and 7 |
| §1 plot | Task 8 |
| §1 gardener and fly key | Task 8 |
| §2.1 build-park | Task 3 |
| §2.2 trace-cover | Task 2 |
| §2.3 edits and trees | Task 3 |
| §2.4 checks and credits | Tasks 1–3 |
| §3 chunks and levels | Task 6 |
| §3 ground in one pass | Task 6 |
| §3 draw calls | Tasks 6 and 7 |
| §3 shadows | Tasks 6 and 8 |
| §3 budget and bench | Task 9 |
| §3 walking | Tasks 5 and 8 |
| §4 steps 1–2 | Tasks 1–9 |
| §4 look rounds (steps 3–7) | Out of this plan's scope (see Scope) |
| §4 testing | `check.mjs`, `walk.mjs`, the bench |
| §4 working alongside | Global Constraints, and the Task 5 controller step |

- **Types used across tasks:**
  - `ParkData`, `TREE_KINDS`, `HeroKey` (Task 3)
  - `GroundMap.sample`, `walkable`, `contains`, `texture` (Task 4)
  - `buildGroundMap` (Task 6)
  - `Height`, `Normal`, `heightFn`, `normalFn`; `Chunk`, `Level`, `chunksOver`, `chunkKey`, `levelFor`, `chunkGeometry(c, level, height)`, `farGround(chunks, height)`; `Levels`, `useLevels` (Task 6)
  - `OrbitLike` (Park.tsx, Task 6)
  - `World` (gardener, Task 5); `loopGeometry`, `tuftGeometry` (Task 5)
