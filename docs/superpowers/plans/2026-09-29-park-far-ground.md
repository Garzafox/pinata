# Park far ground: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task by task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Parque Fundidora's ground, paths, avenues and water keep their character from far away, the way the impostor
trees do. The ground's memory drops from about 57 MB to 24 MB or less, and nothing is rebuilt as the camera moves.

**Architecture:**
- Three small maps (lines, areas, height) are built by pure functions (`fields.ts`) and wrapped by `GroundMap`, which
  keeps its API. The ground shader draws every edge from a distance, with `fwidth` anti-aliasing.
- Past the near band, the ground samples swatches baked from its own near shader.
- The water is an opaque shader driven by the shore distance and the sky.
- The ground mesh becomes one instanced CDLOD patch whose vertices read the height map. The plot and the collar stay CPU
  meshes.
- Three looks (`?look=A|B|C`) swap the path, avenue and water treatments.

**Tech stack:** React Three Fiber 9, three 0.186 (WebGL2, `onBeforeCompile` patches, `InstancedBufferGeometry`,
`DataArrayTexture`), TanStack Router with zod search params, Node checks through Vite `ssrLoadModule`
(`scripts/parque/check.mjs`), and Playwright shots (`scripts/parque/*.mjs`).

**Spec:** `docs/superpowers/specs/2026-09-29-park-far-ground-design.md`. Read it first.

## Global constraints

- **The worktree is shared with other sessions.**
  - Stage by explicit path only. Never `git add -A`, stash, restore or checkout.
  - When a file also holds another session's hunks, commit only yours: build the blob and use `git update-index --cacheinfo`.
  - A landmark session edits `parque/Park.tsx`, `load.ts`, `height.ts` and `buildings.tsx`. Keep their hunks and never
    revert them.
- **Don't edit** `jardin/`, `paper/`, `cielo/`, `edificios/`, `arboles/` or `vestidor/`, or `parque/skyline.tsx`.
  - Patch `leafMaterial` only through `onBeforeCompile`.
  - Anchors that are missing must throw, as `groundMaterial.ts` does today. Say so if an anchor is gone.
- **New files** start with a `// PROTOTYPE —` comment in the local voice. Use relative imports, and no Tailwind (plain
  CSS modules).
- **Commit trailer:** `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Budgets:**
  - Ground, water and maps (GPU plus retained JS): 24 MB or less.
  - Ground triangles: 45k or fewer in any view.
  - Phone: 300k triangles or fewer and 120 draw calls or fewer.
  - Desktop bench: 60 fps, p95 no worse than 18 ms.
  - Everything stands within 2 cm of the new ground.
- **Links to the user are full URLs** (`http://localhost:3003/prototype/parque?...`), never bare params.
- **Verify** after every task:
  - `node scripts/parque/check.mjs` passes
  - `npx tsc --noEmit 2>&1 | grep -E "parque|prototype.parque"` prints nothing
  - screenshots are looked at by the implementer before reporting
- **Dev server:** port 3003. Check with `curl -s localhost:3003 > /dev/null`, and only if it's down start `pnpm dev` in
  the background.
- **Scratch output** goes to `$OUT`, a folder in the session scratchpad
  `/private/tmp/claude-501/-Users-gerardogalan-Code-portfolio-pinata/10c6fee4-4087-46f8-83b6-8c579a1ba544/scratchpad/`.
- **Reference:** the user's top-down complaint shot, "ground, water, and roads look not so great compared to the trees",
  is `/private/tmp/claude-501/-Users-gerardogalan-Code-portfolio-pinata/10c6fee4-4087-46f8-83b6-8c579a1ba544/images/16.webp`.

## File map

| File | Responsibility |
|---|---|
| `parque/fields.ts` (new) | Pure builders: the distance to polylines with their half-widths, polygon SDFs, byte encodings, the half-float height grid, bilinear sampling, the walk bits |
| `parque/groundMap.ts` (rewrite) | `GroundMap`: the three maps as textures plus the CPU sampler (same API: `sample`, `walkable`, `contains`, `heightAt`), and `buildGroundMap` |
| `parque/load.ts` (small edit) | Pass the cover classes and the pads to `buildGroundMap` |
| `parque/height.ts` (small edit) | `parkHeight(map, exact)`: the map's height, or the exact function near the plot |
| `parque/groundMaterial.ts` (rewrite) | The park patch on `leafMaterial`: surfaces from the maps, look A, far swatches, and the terrain vertex path (`PARK_TERRAIN`) |
| `parque/looks/types.ts`, `parque/looks/a.ts` (new; `b.ts`, `c.ts` in Task 6) | A look's GLSL for paths, avenues and water |
| `parque/water.tsx` (rewrite) | The opaque water material |
| `parque/swatches.ts` (new) | The far-swatch bake: render, seamless, `DataArrayTexture` |
| `parque/cdlod.ts` (new) | Pure: node selection, patch geometry, ray-march |
| `parque/terrain.tsx` (new) | The CDLOD ground mesh (replaces `ground.tsx` in `Park.tsx`) |
| `parque/edge.tsx` (edit) | Drop the avenue strips |
| `parque/Park.tsx`, `src/routes/prototype.parque.tsx` (edit) | Wiring and `?look=` |
| `scripts/parque/check.mjs` (edit) | Unit checks for `fields.ts`, `cdlod.ts` and `swatches.seamless` |
| `scripts/parque/shots.mjs` (new) | Near, fly and top views at chosen times and looks; memory report |

`chunks.ts` and `levels.ts` stay, because the trees read `levels`. `ground.tsx` stays in the repo, unused after Task 5.

---

### Task 1: Pure fields and the new GroundMap

**Files:**
- Create: `src/pinata/prototype/parque/fields.ts`
- Rewrite: `src/pinata/prototype/parque/groundMap.ts`
- Modify: `src/pinata/prototype/parque/load.ts` (the `buildGroundMap` call only), `src/pinata/prototype/parque/height.ts` (add `parkHeight`), `src/pinata/prototype/parque/Park.tsx` (the `height` memo only)
- Test: `scripts/parque/check.mjs`

**Interfaces:**
- Produces, in `fields.ts`:

  ```ts
  export interface Grid { x0: number; z0: number; cell: number; w: number; h: number }
  export const gridOver: (r: Rect, cell: number) => Grid
  export const LINE_RANGE: number // 16
  export const AREA_RANGE: number // 16
  export function lineField(g: Grid, lines: { line: XZ[]; half: number }[], range: number): { dist: Float32Array; half: Float32Array }
  export function polygonSdf(g: Grid, rings: Ring[], range: number): Float32Array // < 0 inside (even-odd, so holes work)
  export function encodeUnsigned(v: number, max: number): number // → 0..255
  export function decodeUnsigned(b: number, max: number): number
  export function encodeSigned(v: number, range: number): number // 128 at 0
  export function decodeSigned(b: number, range: number): number
  export function bilinear(g: Grid, data: ArrayLike<number>, stride: number, ch: number, x: number, z: number): number
  export function heightGrid(g: Grid, height: (x: number, z: number) => number): Uint16Array // half floats
  export function halfGrid(g: Grid, halfs: Uint16Array): (x: number, z: number) => number // bilinear on the decoded halfs
  export function packBits(mask: (i: number, j: number) => boolean, w: number, h: number): Uint8Array
  export const bitAt: (bits: Uint8Array, w: number, i: number, j: number) => boolean
  ```

- Produces, in `groundMap.ts`:

  ```ts
  export class GroundMap {
    readonly rect: Rect                     // the map rectangle (as today: park.map)
    readonly lines: Uint8Array; readonly areas: Uint8Array; readonly grid: Grid     // 2 m, over rect
    readonly heights: Uint16Array; readonly hgrid: Grid                              // 2 m, over park.bounds
    contains(x, z): boolean
    sample(ch: 0 | 1 | 2 | 3, x, z): number   // 0 paving, 1 dry, 2 canopy, 3 water; 0–1, bilinear, 0 outside
    walkable(x, z): boolean
    heightAt(x, z): number                     // bilinear on the half floats, clamped at the bounds' edge
    get textures(): { lines: THREE.DataTexture; areas: THREE.DataTexture; height: THREE.DataTexture }
    get bytes(): { gpu: number; cpu: number }
    dispose(): void
  }
  export function buildGroundMap(park: ParkData, cover: { w: number; h: number; classes: Uint8Array }, pads: readonly Pad[]): GroundMap
  export function coverClasses(img: HTMLImageElement): { w: number; h: number; classes: Uint8Array } // browser only
  ```

- Produces, in `height.ts`:

  ```ts
  export function parkHeight(map: GroundMap, exact: Height): Height // exact within 31 m of the origin (the collar), else map.heightAt
  ```

- [ ] **Step 1: Write the failing checks.** Append a `fields` section to `scripts/parque/check.mjs`, before `} finally {`:

```js
  // ── fields.ts ───────────────────────────────────────────────────────────────────────────────────────────────────
  const Fd = await load('/src/pinata/prototype/parque/fields.ts')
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
  await check('fields: byte encodings round-trip within a step', () => {
    for (const v of [0, 1.5, 7.9, 16]) near(Fd.decodeUnsigned(Fd.encodeUnsigned(v, 16), 16), v, 16 / 255, `u ${v}`)
    for (const v of [-16, -3, 0, 2.2, 16]) near(Fd.decodeSigned(Fd.encodeSigned(v, 16), 16), v, 16 / 127, `s ${v}`)
    assert.equal(Fd.encodeSigned(0, 16), 128)
  })
  await check('fields: the half-float height grid samples back within 1 cm, bilinear between cells', () => {
    const g = Fd.gridOver({ x0: -20, z0: -20, x1: 20, z1: 20 }, 2)
    const fn = (x, z) => 0.3 + 0.01 * x - 0.02 * z
    const at = Fd.halfGrid(g, Fd.heightGrid(g, fn))
    for (const [x, z] of [[0, 0], [3.3, -7.1], [12.5, 9]]) near(at(x, z), fn(x, z), 0.01, `${x},${z}`)
  })
  await check('fields: packed bits read back', () => {
    const bits = Fd.packBits((i, j) => (i + j) % 3 === 0, 13, 7)
    for (let j = 0; j < 7; j++) for (let i = 0; i < 13; i++) assert.equal(Fd.bitAt(bits, 13, i, j), (i + j) % 3 === 0)
  })
  await check('ground map: the real park, placement and memory', async () => {
    const Gm = await load('/src/pinata/prototype/parque/groundMap.ts')
    const Hh2 = await load('/src/pinata/prototype/parque/height.ts')
    const park = JSON.parse(fs.readFileSync('src/pinata/prototype/parque/data/park.json', 'utf8'))
    const { PNG } = (await import('pngjs')).default
    const img = PNG.sync.read(fs.readFileSync('src/pinata/prototype/parque/data/cover.png'))
    const classes = new Uint8Array(img.width * img.height)
    for (let k = 0; k < classes.length; k++) classes[k] = img.data[k * 4]
    const m = Gm.buildGroundMap(park, { w: img.width, h: img.height, classes }, [])
    // a path vertex is paving, the lake's middle is water, a point 30 m out in the city is neither
    const p = park.paths.find((q) => q.width >= 3 && q.line.length > 2).line[1]
    assert.ok(m.sample(0, p[0], p[1]) > 0.9, `paving on a path: ${m.sample(0, p[0], p[1])}`)
    const lake = park.water.find((w) => w.name === 'Lago Aceración').ring
    const [lx, lz] = lake.reduce((s, q) => [s[0] + q[0] / lake.length, s[1] + q[1] / lake.length], [0, 0])
    assert.ok(m.sample(3, lx, lz) > 0.9, 'water in the lake')
    assert.ok(m.heightAt(lx, lz) < -1, 'the lake bed is sunk')
    // the map's height agrees with the exact height function within 2 cm away from the shores
    const exact = Hh2.heightFn((x, z) => m.sample(3, x, z))
    let worst = 0
    for (let k = 0; k < 400; k++) {
      const x = park.map.x0 + ((k * 97) % 2000) + 50
      const z = park.map.z0 + ((k * 61) % 1200) + 50
      if (m.sample(3, x, z) > 0 || Math.abs(x) < 40) continue
      worst = Math.max(worst, Math.abs(m.heightAt(x, z) - exact(x, z)))
    }
    assert.ok(worst < 0.02, `worst ${worst.toFixed(3)} m`)
    const b = m.bytes
    assert.ok(b.gpu + b.cpu < 24e6, `${((b.gpu + b.cpu) / 1e6).toFixed(1)} MB`)
    // the walk grid: a path is walkable, the lake is not
    assert.ok(m.walkable(p[0], p[1]) && !m.walkable(lx, lz))
  })
```

- [ ] **Step 2: Run the checks and see them fail.**

Run: `node scripts/parque/check.mjs 2>&1 | grep -E "fields|ground map"`
Expected: FAIL lines ("Failed to load url /src/pinata/prototype/parque/fields.ts").

- [ ] **Step 3: Write `fields.ts`.**

```ts
// PROTOTYPE — the park's ground as fields a shader can draw crisp from any distance (docs/superpowers/specs/
// 2026-09-29-park-far-ground-design.md): the distance to the nearest path or avenue centreline with that line's
// half-width (a line's edge is where they're equal: exact between texels, so a 3 m path survives 2 m texels), signed
// distances to polygons (plazas, water with its islands), byte encodings, the ground's height as half floats, and a
// walk grid a bit a cell. Pure: tested in Node (scripts/parque/check.mjs).
import * as THREE from 'three'
import type { Rect, Ring, XZ } from './geo'

export interface Grid {
  x0: number
  z0: number
  cell: number
  w: number
  h: number
}
export const gridOver = (r: Rect, cell: number): Grid => ({ x0: r.x0, z0: r.z0, cell, w: Math.ceil((r.x1 - r.x0) / cell), h: Math.ceil((r.z1 - r.z0) / cell) })

export const LINE_RANGE = 16
export const AREA_RANGE = 16

/** segments bucketed on a coarse grid (a bucket a `range` square), so each texel looks only at its 3 × 3 buckets */
class Buckets {
  readonly cells = new Map<number, number[]>()
  constructor(
    readonly g: Grid,
    readonly size: number,
    readonly segs: Float32Array, // x0 z0 x1 z1 per segment
  ) {
    const n = segs.length / 4
    for (let s = 0; s < n; s++) {
      const [ax, az, bx, bz] = [segs[s * 4]!, segs[s * 4 + 1]!, segs[s * 4 + 2]!, segs[s * 4 + 3]!]
      const i0 = Math.floor((Math.min(ax, bx) - g.x0) / size)
      const i1 = Math.floor((Math.max(ax, bx) - g.x0) / size)
      const j0 = Math.floor((Math.min(az, bz) - g.z0) / size)
      const j1 = Math.floor((Math.max(az, bz) - g.z0) / size)
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const k = j * 100000 + i
          let b = this.cells.get(k)
          if (!b) this.cells.set(k, (b = []))
          b.push(s)
        }
    }
  }
  /** calls `fn(segment)` for the segments in the buckets round (x, z) */
  near(x: number, z: number, fn: (s: number) => void) {
    const i = Math.floor((x - this.g.x0) / this.size)
    const j = Math.floor((z - this.g.z0) / this.size)
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        const b = this.cells.get((j + dj) * 100000 + i + di)
        if (b) for (const s of b) fn(s)
      }
  }
}

function segDist(segs: Float32Array, s: number, x: number, z: number) {
  const ax = segs[s * 4]!
  const az = segs[s * 4 + 1]!
  const dx = segs[s * 4 + 2]! - ax
  const dz = segs[s * 4 + 3]! - az
  const l2 = dx * dx + dz * dz
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0
  return Math.hypot(x - ax - t * dx, z - az - t * dz)
}

/** each texel's distance to the nearest line's centreline (≤ range) and that line's half-width */
export function lineField(g: Grid, lines: { line: XZ[]; half: number }[], range: number) {
  const segs: number[] = []
  const halfOf: number[] = []
  for (const l of lines)
    for (let k = 1; k < l.line.length; k++) {
      segs.push(l.line[k - 1]![0], l.line[k - 1]![1], l.line[k]![0], l.line[k]![1])
      halfOf.push(l.half)
    }
  const sa = new Float32Array(segs)
  const b = new Buckets(g, range, sa)
  const dist = new Float32Array(g.w * g.h).fill(range)
  const half = new Float32Array(g.w * g.h)
  for (let j = 0; j < g.h; j++)
    for (let i = 0; i < g.w; i++) {
      const x = g.x0 + (i + 0.5) * g.cell
      const z = g.z0 + (j + 0.5) * g.cell
      const k = j * g.w + i
      b.near(x, z, (s) => {
        // the nearest edge wins, so a wide line next to a narrow one keeps its own width
        const d = segDist(sa, s, x, z)
        if (d - halfOf[s]! < dist[k]! - half[k]!) {
          dist[k] = Math.min(d, range)
          half[k] = halfOf[s]!
        }
      })
    }
  return { dist, half }
}

/** signed distance (< 0 inside, even-odd over all rings, so holes and islands are outside), clamped to ± range */
export function polygonSdf(g: Grid, rings: Ring[], range: number) {
  const segs: number[] = []
  for (const r of rings) for (let k = 0; k < r.length; k++) segs.push(r[k]![0], r[k]![1], r[(k + 1) % r.length]![0], r[(k + 1) % r.length]![1])
  const sa = new Float32Array(segs)
  const b = new Buckets(g, range, sa)
  const out = new Float32Array(g.w * g.h)
  const n = sa.length / 4
  const xs: number[] = []
  for (let j = 0; j < g.h; j++) {
    const z = g.z0 + (j + 0.5) * g.cell
    // the row's crossings, for the inside test
    xs.length = 0
    for (let s = 0; s < n; s++) {
      const az = sa[s * 4 + 1]!
      const bz = sa[s * 4 + 3]!
      if (az > z !== bz > z) xs.push(sa[s * 4]! + ((z - az) / (bz - az)) * (sa[s * 4 + 2]! - sa[s * 4]!))
    }
    xs.sort((a, c) => a - c)
    let c = 0
    for (let i = 0; i < g.w; i++) {
      const x = g.x0 + (i + 0.5) * g.cell
      while (c < xs.length && xs[c]! < x) c++
      const inside = c % 2 === 1
      let d = range
      b.near(x, z, (s) => void (d = Math.min(d, segDist(sa, s, x, z))))
      out[j * g.w + i] = inside ? -d : d
    }
  }
  return out
}

export const encodeUnsigned = (v: number, max: number) => Math.round(Math.max(0, Math.min(1, v / max)) * 255)
export const decodeUnsigned = (b: number, max: number) => (b / 255) * max
export const encodeSigned = (v: number, range: number) => Math.round(128 + Math.max(-1, Math.min(1, v / range)) * 127)
export const decodeSigned = (b: number, range: number) => ((b - 128) / 127) * range

/** bilinear between texel centres, clamped at the edges; `stride` values a texel, channel `ch` */
export function bilinear(g: Grid, data: ArrayLike<number>, stride: number, ch: number, x: number, z: number) {
  const fx = Math.min(g.w - 1, Math.max(0, (x - g.x0) / g.cell - 0.5))
  const fz = Math.min(g.h - 1, Math.max(0, (z - g.z0) / g.cell - 0.5))
  const i = Math.floor(fx)
  const j = Math.floor(fz)
  const u = fx - i
  const v = fz - j
  const i1 = Math.min(i + 1, g.w - 1)
  const j1 = Math.min(j + 1, g.h - 1)
  const at = (a: number, c: number) => data[(c * g.w + a) * stride + ch]!
  return (at(i, j) * (1 - u) + at(i1, j) * u) * (1 - v) + (at(i, j1) * (1 - u) + at(i1, j1) * u) * v
}

/** the height at each texel centre, as half floats (what the GPU's R16F texture holds) */
export function heightGrid(g: Grid, height: (x: number, z: number) => number) {
  const out = new Uint16Array(g.w * g.h)
  for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) out[j * g.w + i] = THREE.DataUtils.toHalfFloat(height(g.x0 + (i + 0.5) * g.cell, g.z0 + (j + 0.5) * g.cell))
  return out
}

/** bilinear on a half-float grid, decoded once into a small lookup (the 65,536 halfs) */
let HALF: Float32Array | null = null
export function halfGrid(g: Grid, halfs: Uint16Array) {
  if (!HALF) {
    HALF = new Float32Array(65536)
    for (let k = 0; k < 65536; k++) HALF[k] = THREE.DataUtils.fromHalfFloat(k)
  }
  const lut = HALF
  const view = { length: halfs.length } as ArrayLike<number>
  const proxy = new Proxy(view, { get: (_, k) => (k === 'length' ? halfs.length : lut[halfs[Number(k)]!]) })
  return (x: number, z: number) => bilinear(g, proxy, 1, 0, x, z)
}

export function packBits(mask: (i: number, j: number) => boolean, w: number, h: number) {
  const out = new Uint8Array(Math.ceil((w * h) / 8))
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (mask(i, j)) out[(j * w + i) >> 3]! |= 1 << ((j * w + i) & 7)
  return out
}
export const bitAt = (bits: Uint8Array, w: number, i: number, j: number) => ((bits[(j * w + i) >> 3]! >> ((j * w + i) & 7)) & 1) === 1
```

  `halfGrid` uses a Proxy for brevity. If profiling shows `heightAt` is hot (the grass and trees call it thousands of
  times at load), replace it with an inlined bilinear that indexes `lut[halfs[...]]` directly. That's the same maths.

- [ ] **Step 4: Rewrite `groundMap.ts`.** It keeps the class name, the file name and the four `sample` channels.

```ts
// PROTOTYPE — the park's ground maps (docs/superpowers/specs/2026-09-29-park-far-ground-design.md §1), built from the
// park's data with the pure fields (fields.ts):
//   lines   RGBA8, 2 m over the map: the nearest path centreline's distance and half-width, the nearest avenue's
//   areas   RGBA8, 2 m over the map: signed distance to plazas and parking, to the shore; dry grass; tree shade
//   height  R16F, 2 m over everything drawn (the city ring too): the ground itself (the roll, the basins, the pads)
// and a walk grid a bit a metre. The ground's shader draws them (groundMaterial.ts); the CPU reads the same bytes
// (`sample`, `heightAt`, `walkable`), so what stands on the ground stands where the GPU draws it.
import * as THREE from 'three'
import type { ParkData } from './data/types'
import {
  AREA_RANGE,
  type Grid,
  LINE_RANGE,
  bilinear,
  bitAt,
  decodeSigned,
  decodeUnsigned,
  encodeSigned,
  encodeUnsigned,
  gridOver,
  halfGrid,
  heightGrid,
  lineField,
  packBits,
  polygonSdf,
} from './fields'
import { type Rect, inside } from './geo'
import { type Pad, heightFn } from './height'

const CELL = 2
/** max half-widths the bytes hold: paths, avenues (m) */
export const PATH_HALF = 8
export const ROAD_HALF = 16
/** coverage from a signed distance: 1 inside, 0 outside, over a metre */
const cover = (d: number) => Math.max(0, Math.min(1, 0.5 - d))

export interface CoverClasses {
  w: number
  h: number
  /** a class a 2 m cell: 0 lawn, 1 dry, 2 canopy, 3 paved (cover.png's red / 60) */
  classes: Uint8Array
}

export class GroundMap {
  private tex: { lines: THREE.DataTexture; areas: THREE.DataTexture; height: THREE.DataTexture } | null = null
  private readonly hAt: (x: number, z: number) => number
  constructor(
    readonly rect: Rect,
    readonly grid: Grid,
    readonly lines: Uint8Array,
    readonly areas: Uint8Array,
    readonly hgrid: Grid,
    readonly heights: Uint16Array,
    readonly walkGrid: Grid,
    readonly walk: Uint8Array,
  ) {
    this.hAt = halfGrid(hgrid, heights)
  }

  contains(x: number, z: number) {
    return x >= this.rect.x0 && z >= this.rect.z0 && x < this.rect.x1 && z < this.rect.z1
  }

  /** 0 paving (paths, avenues, plazas), 1 dry grass, 2 tree shade, 3 water: 0–1, bilinear; 0 outside the map */
  sample(ch: 0 | 1 | 2 | 3, x: number, z: number) {
    if (!this.contains(x, z)) return 0
    const g = this.grid
    if (ch === 1 || ch === 2) return bilinear(g, this.areas, 4, ch + 1, x, z) / 255
    if (ch === 3) return cover(decodeSigned(bilinear(g, this.areas, 4, 1, x, z), AREA_RANGE))
    const path = decodeUnsigned(bilinear(g, this.lines, 4, 0, x, z), LINE_RANGE) - decodeUnsigned(bilinear(g, this.lines, 4, 1, x, z), PATH_HALF)
    const road = decodeUnsigned(bilinear(g, this.lines, 4, 2, x, z), LINE_RANGE) - decodeUnsigned(bilinear(g, this.lines, 4, 3, x, z), ROAD_HALF)
    const area = decodeSigned(bilinear(g, this.areas, 4, 0, x, z), AREA_RANGE)
    return cover(Math.min(path, road, area))
  }

  walkable(x: number, z: number) {
    const g = this.walkGrid
    const i = Math.floor((x - g.x0) / g.cell)
    const j = Math.floor((z - g.z0) / g.cell)
    if (i < 0 || j < 0 || i >= g.w || j >= g.h) return false
    return bitAt(this.walk, g.w, i, j)
  }

  heightAt(x: number, z: number) {
    return this.hAt(x, z)
  }

  get textures() {
    if (!this.tex) {
      const rgba = (data: Uint8Array) => {
        const t = new THREE.DataTexture(data, this.grid.w, this.grid.h, THREE.RGBAFormat)
        t.magFilter = THREE.LinearFilter
        t.minFilter = THREE.LinearMipmapLinearFilter
        t.generateMipmaps = true
        t.needsUpdate = true
        return t
      }
      const height = new THREE.DataTexture(this.heights, this.hgrid.w, this.hgrid.h, THREE.RedFormat, THREE.HalfFloatType)
      height.magFilter = height.minFilter = THREE.LinearFilter
      height.generateMipmaps = false
      height.needsUpdate = true
      this.tex = { lines: rgba(this.lines), areas: rgba(this.areas), height }
    }
    return this.tex
  }

  get bytes() {
    const map = this.grid.w * this.grid.h * 4
    const h = this.hgrid.w * this.hgrid.h * 2
    return { gpu: map * 2 * (4 / 3) + h, cpu: map * 2 + h + this.walk.length }
  }

  dispose() {
    if (!this.tex) return
    for (const t of Object.values(this.tex)) t.dispose()
    this.tex = null
  }
}

/** cover.png's classes (browser: through a canvas) */
export function coverClasses(img: HTMLImageElement): CoverClasses {
  const c = document.createElement('canvas')
  c.width = img.width
  c.height = img.height
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.drawImage(img, 0, 0)
  const d = g.getImageData(0, 0, img.width, img.height).data
  const classes = new Uint8Array(img.width * img.height)
  for (let k = 0; k < classes.length; k++) classes[k] = Math.round(d[k * 4]! / 60)
  c.width = c.height = 0
  return { w: img.width, h: img.height, classes }
}

export function buildGroundMap(park: ParkData, cov: CoverClasses, pads: readonly Pad[]): GroundMap {
  const rect: Rect = { x0: park.map.x0, z0: park.map.z0, x1: park.map.x1, z1: park.map.z1 }
  const g = gridOver(rect, CELL)
  const paths = lineField(g, park.paths.filter((p) => p.line.length > 1).map((p) => ({ line: p.line, half: p.width / 2 })), LINE_RANGE)
  const roads = lineField(g, park.roads.filter((r) => r.line.length > 1).map((r) => ({ line: r.line, half: r.width / 2 })), LINE_RANGE)
  const areas = polygonSdf(g, park.areas.map((a) => a.ring), AREA_RANGE)
  const water = polygonSdf(g, park.water.flatMap((w) => [w.ring, ...w.holes]), AREA_RANGE)
  // the cover's 2 m classes, smoothed a cell (a 3 × 3 box), as dry and shade fractions
  const cls = (i: number, j: number, c: number) => {
    const ci = Math.min(cov.w - 1, Math.max(0, Math.floor((g.x0 + (i + 0.5) * CELL - park.map.x0) / park.map.cover)))
    const cj = Math.min(cov.h - 1, Math.max(0, Math.floor((g.z0 + (j + 0.5) * CELL - park.map.z0) / park.map.cover)))
    return cov.classes[cj * cov.w + ci] === c ? 1 : 0
  }
  const lines = new Uint8Array(g.w * g.h * 4)
  const area = new Uint8Array(g.w * g.h * 4)
  for (let j = 0; j < g.h; j++)
    for (let i = 0; i < g.w; i++) {
      const k = j * g.w + i
      lines[k * 4] = encodeUnsigned(paths.dist[k]!, LINE_RANGE)
      lines[k * 4 + 1] = encodeUnsigned(paths.half[k]!, PATH_HALF)
      lines[k * 4 + 2] = encodeUnsigned(roads.dist[k]!, LINE_RANGE)
      lines[k * 4 + 3] = encodeUnsigned(roads.half[k]!, ROAD_HALF)
      area[k * 4] = encodeSigned(areas[k]!, AREA_RANGE)
      area[k * 4 + 1] = encodeSigned(water[k]!, AREA_RANGE)
      let dry = 0
      let shade = 0
      for (let dj = -1; dj <= 1; dj++)
        for (let di = -1; di <= 1; di++) {
          dry += cls(i + di, j + dj, 1)
          shade += cls(i + di, j + dj, 2)
        }
      area[k * 4 + 2] = Math.round((dry / 9) * 255)
      area[k * 4 + 3] = Math.round((shade / 9) * 255)
    }
  // the height over everything drawn, from the exact function on these very bytes' water
  const waterAt = (x: number, z: number) =>
    x < rect.x0 || z < rect.z0 || x >= rect.x1 || z >= rect.z1 ? 0 : cover(decodeSigned(bilinear(g, area, 4, 1, x, z), AREA_RANGE))
  const hgrid = gridOver(park.bounds, CELL)
  const heights = heightGrid(hgrid, heightFn(waterAt, pads))
  // walkable: the walk ring, less buildings (not the city's), water and avenues, a bit a metre
  const wg = gridOver(rect, 1)
  const blocked = park.buildings.filter((b) => !b.city).map((b) => b.ring)
  const bbox = blocked.map((r) => r.reduce((s, q) => ({ x0: Math.min(s.x0, q[0]), z0: Math.min(s.z0, q[1]), x1: Math.max(s.x1, q[0]), z1: Math.max(s.z1, q[1]) }), { x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity }))
  const walk = packBits(
    (i, j) => {
      const x = wg.x0 + i + 0.5
      const z = wg.z0 + j + 0.5
      if (!inside([x, z], park.walk)) return false
      const d = decodeSigned(bilinear(g, area, 4, 1, x, z), AREA_RANGE)
      if (d < 0) return false
      const road = decodeUnsigned(bilinear(g, lines, 4, 2, x, z), LINE_RANGE) - decodeUnsigned(bilinear(g, lines, 4, 3, x, z), ROAD_HALF)
      if (road < 0) return false
      for (let b = 0; b < blocked.length; b++) {
        const bb = bbox[b]!
        if (x >= bb.x0 && x <= bb.x1 && z >= bb.z0 && z <= bb.z1 && inside([x, z], blocked[b]!)) return false
      }
      return true
    },
    wg.w,
    wg.h,
  )
  return new GroundMap(rect, g, lines, area, hgrid, heights, wg, walk)
}
```

  `inside` must exist in `geo.ts` (check.mjs already tests `G.inside`). The walk test runs `inside(park.walk)` on 3M
  cells. If that's slow (over about 1.5 s), switch to a per-row scanline, as `polygonSdf` does, with a
  `polygonSdf(wg, [park.walk], 2) < 0` pass. Measure it and record the time.

- [ ] **Step 5: Add `parkHeight` to `height.ts`.** Append only, and keep the landmark session's `Pad` and `padFor`:

```ts
/** the park's ground as drawn: the map's height (the GPU draws the same half floats), except within 31 m of the plot's
 * centre, where the jardín's hills ease out (the collar and the plot are CPU meshes on the exact function) */
export function parkHeight(map: { heightAt: Height }, exact: Height): Height {
  return (x, z) => (Math.max(Math.abs(x), Math.abs(z)) < 31 ? exact(x, z) : map.heightAt(x, z))
}
```

- [ ] **Step 6: Wire the loader and the page.**
  - In `load.ts`, replace `buildGroundMap(park, cover)` with
    `buildGroundMap(park, coverClasses(cover), landmarks.map((l) => l.pad))`, and import `coverClasses`.
    `landmarks` is built just before. Read the file and follow its variable names.
  - In `Park.tsx`, change only the `height` memo:
    `const height = useMemo(() => parkHeight(ground, heightFn((x, z) => ground.sample(3, x, z), landmarks.map((l) => l.pad))), [ground, landmarks])`,
    and import `parkHeight`.
  - `groundMaterial.ts` still reads `map.texture`. Until Task 2 rewrites it, keep it compiling with a temporary getter on
    `GroundMap`: `get texture() { return this.textures.areas }`, commented `/** until the park patch reads the new maps (Task 2) */`.
    The page will look wrong for one commit, which is acceptable because it's a prototype branch.

- [ ] **Step 7: Run the checks.**

Run: `node scripts/parque/check.mjs 2>&1 | tail -15`
Expected: every line is `ok`, including the seven new ones, then `all passed`. Record the `ground map` check's memory and
build time: add `console.time` round `buildGroundMap` in the check and report it. The target is under 2 s in Node.

- [ ] **Step 8: Typecheck, then commit** (only this task's hunks in `Park.tsx`, `load.ts` and `height.ts`).

```bash
npx tsc --noEmit 2>&1 | grep -E "parque|prototype.parque"
git add src/pinata/prototype/parque/fields.ts src/pinata/prototype/parque/groundMap.ts scripts/parque/check.mjs
# Park.tsx / load.ts / height.ts: if `git diff <file>` shows only your hunks, add them by path; otherwise build the blob
# (HEAD + your hunks) and `git update-index --cacheinfo 100644,<sha>,<path>`
git commit -m "Parque ground: the ground map as distance fields (paths and avenues as centreline distance + half-width, plaza and shore SDFs, dry and shade, 2 m) and a half-float height over the whole drawn area, read the same by the CPU; walk grid a bit a metre

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: The park patch reads the maps; look A with crisp edges; avenues move into the ground; shots script

**Files:**
- Create: `src/pinata/prototype/parque/looks/types.ts`, `src/pinata/prototype/parque/looks/a.ts`, `scripts/parque/shots.mjs`
- Rewrite: `src/pinata/prototype/parque/groundMaterial.ts`
- Modify: `src/pinata/prototype/parque/edge.tsx` (drop `roads`), `src/pinata/prototype/parque/groundMap.ts` (remove the temporary `texture` getter), `src/pinata/prototype/parque/Park.tsx` (pass `look`), `src/routes/prototype.parque.tsx` (`look` search param)

**Interfaces:**
- Consumes: `GroundMap.textures`, `.rect`, `.grid`, `.hgrid`; `PATH_HALF` and `ROAD_HALF` from `groundMap.ts`; `LINE_RANGE` and `AREA_RANGE` from `fields.ts`.
- Produces:

  ```ts
  // looks/types.ts
  export type LookKey = 'A' | 'B' | 'C'
  export const LOOKS: readonly LookKey[] = ['A', 'B', 'C']
  export interface Look {
    name: string
    /** GLSL, inside the ground's fragment shader after the leaf pattern (it may use lh, lnoise, soilAt, stoneAt, uPal, P,
     *  fade, and ParkSurf s): defines
     *    vec3 lookPath(vec2 P, float d, float px, inout vec3 n)   // d: signed distance to the path/plaza edge (< 0 inside)
     *    vec3 lookRoad(vec2 P, float d, float px, inout vec3 n)
     *  n is the surface normal (world), which it may tilt for relief near the camera */
    ground: string
    /** GLSL for the water's fragment (water.tsx): vec3 lookWater(vec2 P, float d, float px, float depth) — d: signed
     *  shore distance (< 0 in the water) */
    water: string
  }
  // groundMaterial.ts
  export interface ParkGround { ground: THREE.MeshStandardMaterial; uniforms: ParkGroundUniforms; dispose(): void }
  export function parkGroundMaterial(flat: FlatKey, map: GroundMap, look: Look): ParkGround
  ```

- [ ] **Step 1: Write `scripts/parque/shots.mjs`,** the before-and-after camera used by every later task. Run it once now,
  before changing anything, and keep the folder as `before`.

```js
// PROTOTYPE tooling — fixed views of the park for before/after (docs/superpowers/plans/2026-09-29-park-far-ground.md):
// near (third person on a path by Lago Aceración), fly (a grazing look over the lake) and top (straight down from ~170 m
// over the lake and the round plaza south of it, the user's own view), at each ?time, for a ?look; prints the ground
// map's bytes and the renderer's memory, and the perf panel's ground triangles.
// usage: OUT=dir node scripts/parque/shots.mjs [http://localhost:3003] [--look=A] [--times=12,18.5] [--aa=0]
import os from 'node:os'
import path from 'node:path'
import fs from 'node:fs'
import { chromium } from 'playwright'

const base = process.argv.find((a) => a.startsWith('http')) ?? 'http://localhost:3003'
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d
const look = arg('look', '')
const times = arg('times', '12,18.5').split(',').map(Number)
const aa = arg('aa', '')
const out = process.env.OUT ?? path.join(os.tmpdir(), 'parque-shots')
fs.mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
for (const t of times) {
  const q = new URLSearchParams({ time: String(t) })
  if (look) q.set('look', look)
  if (aa) q.set('aa', aa)
  await page.goto(`${base}/prototype/parque?${q}`)
  await page.waitForFunction(() => window.__park && window.__gardener && window.__jardin, null, { timeout: 120000 })
  await page.waitForTimeout(9000)
  await page.keyboard.press('f')
  await page.waitForTimeout(1200)
  const views = await page.evaluate(() => {
    const p = window.__park
    const lake = p.water.find((w) => w.name === 'Lago Aceración').ring
    const [lx, lz] = lake.reduce((s, q) => [s[0] + q[0] / lake.length, s[1] + q[1] / lake.length], [0, 0])
    // the path vertex nearest a point 70 m south of the lake's middle
    let best = null
    let bd = Infinity
    for (const path of p.paths) for (const v of path.line) {
      const d = Math.hypot(v[0] - lx, v[1] - (lz + 70))
      if (d < bd) (bd = d), (best = v)
    }
    return [
      { name: 'near', cam: [best[0], 2.4, best[1]], target: [lx, 0, lz] },
      { name: 'fly', cam: [lx - 80, 40, lz - 80], target: [lx, 0, lz] },
      { name: 'top', cam: [lx + 60, 170, lz + 150.1], target: [lx + 60, 0, lz + 150] },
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
    const file = path.join(out, `${v.name}-${look || 'default'}-${String(t).replace('.', '_')}.png`)
    await page.screenshot({ path: file })
    console.log('shot', file)
  }
  const mem = await page.evaluate(() => ({ map: window.__groundMap?.bytes ?? null, gl: window.__jardin.gl.info.memory }))
  console.log('memory', JSON.stringify(mem))
}
await browser.close()
```

  Expose `window.__groundMap = ground` in `Park.tsx`'s dev effect, next to `__park`.
  - Run: `OUT=$S/far-ground/before node scripts/parque/shots.mjs`, where `$S` is the scratchpad.
  - Expected: six PNGs and two `memory` lines.
  - The `top` view should resemble the user's reference shot. Adjust the offsets (`+60`, `+150`) until it frames the lake
    and the round plaza, and record the final numbers in the script.

- [ ] **Step 2: Write `looks/types.ts` (as in Interfaces) and `looks/a.ts`,** which is today's look, sharpened.

```ts
// PROTOTYPE — look A, "today's, sharpened" (docs/superpowers/specs/2026-09-29-park-far-ground-design.md §5): paths and
// plazas are the cantera stones they were, now with a crisp edge and a thin mortar line at it; avenues are grey card
// with a faint fibre; the water is blue with a pale shore band (water.tsx).
import type { Look } from './types'

export const A: Look = {
  name: 'Cantera, afilado',
  ground: /* glsl */ `
    vec3 lookPath(vec2 P, float d, float px, inout vec3 n) {
      vec2 b;
      vec3 c = stoneAt(P, 0.55, b) * vec3(0.95, 0.93, 0.9);
      n = normalize(n + vec3(b.x, 0.0, b.y) * 0.4 * (1.0 - fade));
      // a mortar line along the edge, a few cm, faded under a pixel
      float line = 1.0 - smoothstep(0.04, 0.04 + px, -d);
      return mix(c, vec3(0.42, 0.36, 0.3), line * smoothstep(0.08, 0.02, px));
    }
    vec3 lookRoad(vec2 P, float d, float px, inout vec3 n) {
      return vec3(0.42, 0.4, 0.39) * (0.94 + 0.08 * lnoise(P * 3.0) + 0.03 * lh(floor(P * 20.0)));
    }`,
  water: /* glsl */ `
    vec3 lookWater(vec2 P, float d, float px, float depth) {
      vec3 shallow = vec3(0.36, 0.72, 0.86);
      vec3 deep = vec3(0.1, 0.38, 0.62);
      vec3 c = mix(shallow, deep, smoothstep(0.0, 12.0, -d));
      float band = 1.0 - smoothstep(0.6, 0.6 + px, -d);
      return mix(c, vec3(0.9, 0.95, 0.96), band);
    }`,
}
```

- [ ] **Step 3: Rewrite `groundMaterial.ts`.** The surfaces come from the maps as edge distances, with `fwidth`
  anti-aliasing, and the look's functions draw them.

```ts
// PROTOTYPE — the park's ground paper: the jardín's own (../jardin/leafGround.ts: Briznas or Flecos on the flat, soil
// on walls and where dug, sand at the water), with the park's maps (groundMap.ts) laid over it per pixel. Every edge is
// a distance drawn crisp by the pixel's own footprint (fwidth), so paths, avenues, plazas and shores stay one clean line
// from the path to the sky: paths and plazas (the look's paving), avenues (the look's card), dry grass takes straw
// colours, the ground under trees darkens toward soil. Outside the map, the city's ground is plain grey card. The far
// colour (what everything fades to with distance) follows the same fields.
import * as THREE from 'three'
import { type FlatKey, leafMaterial } from '../jardin/leafGround'
import { AREA_RANGE, LINE_RANGE } from './fields'
import { type GroundMap, PATH_HALF, ROAD_HALF } from './groundMap'
import type { Look } from './looks/types'

export interface ParkGroundUniforms {
  uLines: { value: THREE.Texture }
  uAreas: { value: THREE.Texture }
  uHeight: { value: THREE.Texture }
  uMapRect: { value: THREE.Vector4 }
  uHRect: { value: THREE.Vector4 }
  [k: string]: { value: unknown }
}

const DECODE = /* glsl */ `
  uniform sampler2D uLines;
  uniform sampler2D uAreas;
  uniform vec4 uMapRect;
  struct ParkSurf { float path; float road; float area; float water; float dry; float shade; bool inMap; };
  // the fields at a world point: signed distances (m, < 0 inside) and the cover fractions
  ParkSurf parkSurf(vec2 P) {
    ParkSurf s;
    vec2 muv = (P - uMapRect.xy) / uMapRect.zw;
    s.inMap = muv.x >= 0.0 && muv.y >= 0.0 && muv.x <= 1.0 && muv.y <= 1.0;
    vec4 L = texture2D(uLines, muv);
    vec4 A = texture2D(uAreas, muv);
    s.path = L.r * ${LINE_RANGE.toFixed(1)} - L.g * ${PATH_HALF.toFixed(1)};
    s.road = L.b * ${LINE_RANGE.toFixed(1)} - L.a * ${ROAD_HALF.toFixed(1)};
    s.area = (A.r * 255.0 - 128.0) / 127.0 * ${AREA_RANGE.toFixed(1)};
    s.water = (A.g * 255.0 - 128.0) / 127.0 * ${AREA_RANGE.toFixed(1)};
    s.dry = A.b;
    s.shade = A.a;
    return s;
  }
  // 1 inside an edge at signed distance d, 0 outside, anti-aliased over the pixel's footprint px
  float parkCover(float d, float px) { return 1.0 - smoothstep(-0.5 * px, 0.5 * px, d); }
`

const SURFACES = /* glsl */ `
  {
    ParkSurf s = parkSurf(P);
    // the pixel's footprint on the ground (m); a little jitter so a paper edge isn't ruler-straight up close
    float px = max(length(vec2(dFdx(P.x), dFdy(P.x))), length(vec2(dFdx(P.y), dFdy(P.y)))) + 1e-4;
    float jit = (lnoise(P * 1.3) - 0.5) * 0.2 * (1.0 - fade);
    if (!s.inMap) {
      leafCol = vec3(0.78, 0.75, 0.72) * (0.92 + 0.08 * lnoise(P * 0.2));
      leafN = N;
      far = leafCol;
    } else {
      vec3 straw = vec3(1.35, 1.1, 0.6);
      float dryK = smoothstep(0.3, 0.7, s.dry + jit);
      leafCol = mix(leafCol, leafCol * straw, dryK);
      far = mix(far, far * straw, s.dry);
      float shadeK = smoothstep(0.35, 0.8, s.shade + jit);
      leafCol = mix(leafCol, mix(leafCol * 0.7, soilAt(P, 0.0), 0.45), shadeK);
      far = mix(far, far * 0.75, s.shade);
      // paving: paths and plazas, then avenues over them, each by its own edge
      float dPave = min(s.path, s.area) + jit;
      float pave = parkCover(dPave, px);
      float road = parkCover(s.road + jit, px);
      vec3 nP = leafN;
      vec3 nR = N;
      vec3 cP = lookPath(P, dPave, px, nP);
      vec3 cR = lookRoad(P, s.road, px, nR);
      leafCol = mix(leafCol, cP, pave);
      leafN = normalize(mix(leafN, nP, pave));
      leafCol = mix(leafCol, cR, road);
      leafN = normalize(mix(leafN, nR, road));
      // far: the same edges (crisp at any distance: the cover is by the pixel), in the paving's average colours
      far = mix(far, vec3(0.78, 0.7, 0.6), pave);
      far = mix(far, vec3(0.42, 0.4, 0.39), road);
    }
  }
`

export function parkGroundMaterial(flat: FlatKey, map: GroundMap, look: Look) {
  const leaf = leafMaterial(flat)
  const m = leaf.material
  const tex = map.textures
  const uniforms: ParkGroundUniforms = {
    uLines: { value: tex.lines },
    uAreas: { value: tex.areas },
    uHeight: { value: tex.height },
    uMapRect: { value: new THREE.Vector4(map.rect.x0, map.rect.z0, map.grid.w * map.grid.cell, map.grid.h * map.grid.cell) },
    uHRect: { value: new THREE.Vector4(map.hgrid.x0, map.hgrid.z0, map.hgrid.w * map.hgrid.cell, map.hgrid.h * map.hgrid.cell) },
  }
  const base = m.onBeforeCompile
  m.onBeforeCompile = (shader, renderer) => {
    base.call(m, shader, renderer)
    Object.assign(shader.uniforms, uniforms)
    shader.fragmentShader = patch(shader.fragmentShader, look)
  }
  m.customProgramCacheKey = () => `parque-ground-${flat}-${look.name}`
  return { ground: m, uniforms, dispose: () => m.dispose() }
}

/** leafGround.ts (another session's file) owns these anchors; if one is gone, fail loudly rather than lose the park */
function swap(src: string, anchor: string, by: string) {
  if (!src.includes(anchor)) throw new Error(`parkGroundMaterial: anchor ${JSON.stringify(anchor)} not found in leafGround's fragment shader`)
  return src.replace(anchor, by)
}

function patch(f: string, look: Look) {
  f = swap(f, 'uniform vec3 uPal[8];', `uniform vec3 uPal[8];\n${DECODE}`)
  // the look's functions need soilAt / stoneAt / lnoise, defined just before the pattern: put them after it
  f = swap(f, '#include <color_fragment>', `#include <color_fragment>`)
  f = swap(f, 'diffuseColor.rgb = mix(leafCol, far, fade);', `${SURFACES}\ndiffuseColor.rgb = mix(leafCol, far, fade);`)
  // the look's GLSL goes at file scope, after leafGround's helpers (which end with the flat pattern), before main()
  f = swap(f, 'void main() {', `${look.ground.replace(/\bfade\b/g, 'parkFade')}\nvoid main() {`)
  f = swap(f, 'float fade = smoothstep(uFade.x, uFade.y, distance(cameraPosition, vWPos));', 'float fade = smoothstep(uFade.x, uFade.y, distance(cameraPosition, vWPos));\nparkFade = fade;')
  f = swap(f, `${DECODE}`, `${DECODE}\nfloat parkFade = 0.0;`)
  return f
}
```

  `fade` is a local in `main()`, and the look's functions sit at file scope. The patch renames `fade` inside the look's
  GLSL to a file-scope `parkFade`, which `main()` sets. Check that the resulting shader compiles:
  - `read_console_messages` in the browser
  - or `renderer.debug.checkShaderErrors`, which is on in dev

  The order of the three `swap`s round `DECODE` matters. Test it, and simplify it if you find a cleaner anchor.

- [ ] **Step 4: Wire it up.**
  - `edge.tsx`: remove the `roads` geometry, mesh and dispose. Update the header comment: the avenues are drawn by the
    ground shader now.
  - The route: add `look: z.enum(['A', 'B', 'C']).catch('A')` to `validateSearch`, and pass it through `Park` to `Scene`.
    Then add a hint line in the HUD: `Ground look: A · ?look=B, ?look=C`, and in the report give full links to the user.
  - `Park.tsx`: `const LOOK_MODULES: Record<LookKey, () => Promise<Look>>`. Only A exists until Task 6, so import `A`
    statically for now and map every key to it:
    `const looks: Record<LookKey, Look> = { A, B: A, C: A }`, then
    `const leaf = useMemo(() => parkGroundMaterial(flat, ground, looks[look]), [flat, ground, look])`.
    Pass `leaf.ground` where `leaf.material` went, and dispose it in an effect on change.
  - `groundMap.ts`: delete the temporary `texture` getter.

- [ ] **Step 5: Verify.**
  - Run: `node scripts/parque/check.mjs`, then `npx tsc --noEmit 2>&1 | grep -E "parque|prototype.parque"`.
    Expected: all passed, and no output from tsc.
  - Run: `OUT=$S/far-ground/t2 node scripts/parque/shots.mjs`, then build a before/after sheet for each view with
    ffmpeg (`hstack`).
  - Expected, looking at each image:
    - path and plaza edges are crisp in `near`, `fly` and `top`
    - avenues are grey and crisp, with no strip meshes floating
    - no path is broken into beads, including the 3 m ones in `top`
    - the lawn, dry grass and shade are unchanged
  - Run `node scripts/parque/walk.mjs --bench` and record the table: triangles fall by the avenue strips, fps is unchanged.

- [ ] **Step 6: Commit.**

```bash
git add src/pinata/prototype/parque/looks/types.ts src/pinata/prototype/parque/looks/a.ts src/pinata/prototype/parque/groundMaterial.ts src/pinata/prototype/parque/edge.tsx src/pinata/prototype/parque/groundMap.ts scripts/parque/shots.mjs
# Park.tsx and the route: your hunks only (see Global constraints)
git commit -m "Parque ground: paths, plazas and avenues drawn from their distance fields with the pixel's own footprint, crisp from the path to the sky (look A: today's cantera and grey card, sharpened); the avenue strips go; ?look= (A for now); scripts/parque/shots.mjs for near, fly and top views

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: The water

**Files:**
- Rewrite: `src/pinata/prototype/parque/water.tsx`
- Modify: `src/pinata/prototype/parque/Park.tsx` (pass `ground`, `look` and `uniforms` to `ParkWater`)

**Interfaces:**
- Consumes: `ParkGround.uniforms` (`uAreas`, `uMapRect`) from Task 2, `Look.water`, and `CIELO.uniforms.uClock` from
  `../cielo/uniforms`.
- Produces: `export function ParkWater({ park, uniforms, look }: { park: ParkData; uniforms: ParkGroundUniforms; look: Look })`.

- [ ] **Step 1: Write the material.** It's a patched `MeshStandardMaterial`, opaque, so the scene's sun, moon, fog and
  shadows light it as they light everything else.

```tsx
// PROTOTYPE — the park's water (Lago Aceración with its two islands, the fountains, Canal Santa Lucía, the pond by
// Expedición Amazonia) at the jardín's water line, one mesh, opaque: the lake bed and the paths under it no longer show.
// Its colour comes from the shore distance (groundMap.ts's areas map, G): the look's shallows by the shore, deeper toward
// the middle, a pale band at the edge. Two layers of slow ripples tilt its normal, fading by the pixel's footprint into
// glints far off; at a grazing look it takes the sky's colour (Fresnel, the fog's colour at the horizon), so from afar
// it glows with the time of day (../cielo).
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CIELO } from '../cielo/uniforms'
import { WATER } from '../jardin/terrain'
import type { ParkData } from './data/types'
import { AREA_RANGE } from './fields'
import type { ParkGroundUniforms } from './groundMaterial'
import type { Look } from './looks/types'

function waterMaterial(uniforms: ParkGroundUniforms, look: Look) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.18, metalness: 0 })
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uAreas: uniforms.uAreas, uMapRect: uniforms.uMapRect, uClock: CIELO.uniforms.uClock })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    const need = (s: string, a: string) => {
      if (!s.includes(a)) throw new Error(`ParkWater: anchor ${a} not found`)
      return s
    }
    let f = need(shader.fragmentShader, '#include <common>')
    f = f.replace(
      '#include <common>',
      `#include <common>
      varying vec3 vWPos;
      uniform sampler2D uAreas;
      uniform vec4 uMapRect;
      uniform float uClock;
      float wh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float wn(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(wh(i), wh(i + vec2(1, 0)), u.x), mix(wh(i + vec2(0, 1)), wh(i + vec2(1, 1)), u.x), u.y); }
      ${look.water}`,
    )
    f = need(f, '#include <color_fragment>').replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      vec2 P = vWPos.xz;
      vec4 A = texture2D(uAreas, (P - uMapRect.xy) / uMapRect.zw);
      float shoreD = (A.g * 255.0 - 128.0) / 127.0 * ${AREA_RANGE.toFixed(1)};
      float px = max(length(vec2(dFdx(P.x), dFdy(P.x))), length(vec2(dFdx(P.y), dFdy(P.y)))) + 1e-4;
      diffuseColor.rgb = lookWater(P, shoreD, px, -shoreD);`,
    )
    // ripples: two slow layers, as a tilt; faded as they shrink under a few pixels (far: calm, with glints from roughness)
    f = need(f, '#include <normal_fragment_maps>').replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      {
        float t = uClock;
        vec2 q1 = P * 0.35 + vec2(t * 0.05, t * 0.03);
        vec2 q2 = P * 0.9 - vec2(t * 0.04, -t * 0.06);
        float e = 0.05;
        vec2 g1 = vec2(wn(q1 + vec2(e, 0.0)) - wn(q1 - vec2(e, 0.0)), wn(q1 + vec2(0.0, e)) - wn(q1 - vec2(0.0, e))) / (2.0 * e);
        vec2 g2 = vec2(wn(q2 + vec2(e, 0.0)) - wn(q2 - vec2(e, 0.0)), wn(q2 + vec2(0.0, e)) - wn(q2 - vec2(0.0, e))) / (2.0 * e);
        float k1 = smoothstep(0.6, 0.15, px * 0.35);
        float k2 = smoothstep(0.6, 0.15, px * 0.9);
        vec2 g = g1 * 0.06 * k1 + g2 * 0.03 * k2;
        normal = normalize((viewMatrix * vec4(normalize(vec3(-g.x, 1.0, -g.y)), 0.0)).xyz);
      }`,
    )
    // the sky at a grazing look: toward the fog's colour (the horizon's), by Fresnel
    f = need(f, '#include <fog_fragment>').replace(
      '#include <fog_fragment>',
      `{
        vec3 V = normalize(cameraPosition - vWPos);
        float fres = pow(1.0 - max(dot(V, vec3(0.0, 1.0, 0.0)), 0.0), 5.0);
        #ifdef USE_FOG
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, 0.15 + 0.75 * fres);
        #endif
      }
      #include <fog_fragment>`,
    )
    shader.fragmentShader = f
  }
  m.customProgramCacheKey = () => `parque-water-${look.name}`
  return m
}

export function ParkWater({ park, uniforms, look }: { park: ParkData; uniforms: ParkGroundUniforms; look: Look }) {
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
  const material = useMemo(() => waterMaterial(uniforms, look), [uniforms, look])
  useEffect(() => () => geometry.dispose(), [geometry])
  useEffect(() => () => material.dispose(), [material])
  return <mesh geometry={geometry} material={material} receiveShadow raycast={() => null} userData={{ perf: 'water' }} />
}
```

  In `Park.tsx`'s `World`, pass `uniforms={leaf.uniforms}` and `look={looks[look]}` to `ParkWater`. Thread `leaf` and
  `look` into `World` as props, as `material` is today.

- [ ] **Step 2: Verify.**
  - Run: check, tsc, then `OUT=$S/far-ground/t3 node scripts/parque/shots.mjs --times=12,18.5,23`.
  - Expected, looking at the images:
    - the lake is opaque: no green blobs and no path line through it
    - a pale shore band, and deeper blue in the middle
    - ripples near the camera in `near`, calm with glints in `fly` and `top`
    - gold-tinted at 18:30 in `fly`, dark blue at 23:00
    - islands stay land
  - Bench: water stays one or two calls, and fps is unchanged.

- [ ] **Step 3: Commit.**

```bash
git add src/pinata/prototype/parque/water.tsx
# Park.tsx: your hunks only
git commit -m "Parque water: opaque, coloured by the shore distance (shallows, deeper toward the middle, a pale band at the edge), slow ripples that calm into glints far off, the sky's colour at a grazing look (gold at golden hour, blue at night); the lake bed and paths no longer show through

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Far swatches, the impostor trick for the ground

**Files:**
- Create: `src/pinata/prototype/parque/swatches.ts`
- Modify: `src/pinata/prototype/parque/groundMaterial.ts` (bake mode, far from swatches), `src/pinata/prototype/parque/Park.tsx` (run the bake after first paint)
- Test: `scripts/parque/check.mjs` (`seamless`)

**Interfaces:**
- Consumes: `parkGroundMaterial` and `ParkGround.uniforms` from Task 2.
- Produces:

  ```ts
  // swatches.ts
  export const SURFACES = ['lawn', 'dry', 'shade', 'path', 'road', 'sand'] as const
  export type Surface = (typeof SURFACES)[number]
  export const SWATCH = 256 // px a side
  export const SWATCH_M = 12.8 // m a side (5 cm a pixel)
  export const MARGIN = 64 // px rendered past the swatch, for the seamless blend
  export function seamless(src: Uint8Array, size: number, margin: number): Uint8Array // RGBA, (size + margin)² → size²
  export function bakeSwatches(gl: THREE.WebGLRenderer, bakeMaterial: THREE.Material, setSurface: (k: number) => void, alive: () => boolean): Promise<THREE.DataArrayTexture | null>
  // groundMaterial.ts, added
  export interface ParkGround { ...; bake: THREE.MeshStandardMaterial; setSurface(k: number): void; setSwatches(t: THREE.DataArrayTexture | null): void }
  ```

- [ ] **Step 1: Write the failing check for `seamless`.**

```js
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
```

- [ ] **Step 2: Run it and see it fail** (`Failed to load url .../swatches.ts`).

- [ ] **Step 3: Write `swatches.ts`.**

```ts
// PROTOTYPE — the ground's far swatches (docs/superpowers/specs/2026-09-29-park-far-ground-design.md §2), the impostor
// trick for the ground: at load, the ground's own near shader (groundMaterial.ts in bake mode: albedo only, one surface
// forced) is rendered on a flat 16 m square into a small target, read back, made seamless (the square's margin blended
// into its opposite edges) and packed as the layers of one mipmapped array texture. Past the near band the ground
// samples these instead of fading to one averaged colour, so a lawn far off still reads as paper leaves, a path as
// stones, all the way to the fog.
import * as THREE from 'three'

export const SURFACES = ['lawn', 'dry', 'shade', 'path', 'road', 'sand'] as const
export type Surface = (typeof SURFACES)[number]
export const SWATCH = 256
export const SWATCH_M = 12.8
export const MARGIN = 64

/** RGBA (size + margin)² → size², tiling without a seam: each of the first `margin` columns (rows) fades from the
 * source's column past the edge (size + i) to its own, so column 0 continues column size − 1 */
export function seamless(src: Uint8Array, size: number, margin: number) {
  const n = size + margin
  const rows = new Uint8Array(size * n * 4)
  // horizontal: blend columns [0, margin) with [size, size + margin)
  for (let j = 0; j < n && j < n; j++)
    for (let i = 0; i < size; i++) {
      const t = i < margin ? i / margin : 1
      for (let c = 0; c < 4; c++) {
        const a = src[(j * n + i) * 4 + c]!
        const b = i < margin ? src[(j * n + i + size) * 4 + c]! : a
        if (j < n) rows[(j * size + i) * 4 + c] = Math.round(b * (1 - t) + a * t)
      }
    }
  const out = new Uint8Array(size * size * 4)
  for (let j = 0; j < size; j++) {
    const t = j < margin ? j / margin : 1
    for (let i = 0; i < size; i++)
      for (let c = 0; c < 4; c++) {
        const a = rows[(j * size + i) * 4 + c]!
        const b = j < margin ? rows[((j + size) * size + i) * 4 + c]! : a
        out[(j * size + i) * 4 + c] = Math.round(b * (1 - t) + a * t)
      }
  }
  return out
}

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()))

/** renders each surface (one a frame, so the page never stalls long), makes it seamless, packs the array texture */
export async function bakeSwatches(gl: THREE.WebGLRenderer, bake: THREE.Material, setSurface: (k: number) => void, alive: () => boolean) {
  const n = SWATCH + MARGIN
  const metres = (SWATCH_M * n) / SWATCH
  const target = new THREE.WebGLRenderTarget(n, n, { colorSpace: THREE.SRGBColorSpace, depthBuffer: false })
  const scene = new THREE.Scene()
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(metres, metres).rotateX(-Math.PI / 2), bake)
  // far from the park's own ground, so the maps say "lawn" (the forced surface decides anyway), at the origin's height
  quad.position.set(metres / 2 + 5000, 0, metres / 2 + 5000)
  const zero = new Float32Array(quad.geometry.attributes.position!.count)
  quad.geometry.setAttribute('dug', new THREE.BufferAttribute(zero, 1))
  quad.geometry.setAttribute('wall', new THREE.BufferAttribute(zero.slice(), 1))
  scene.add(quad)
  const cam = new THREE.OrthographicCamera(-metres / 2, metres / 2, metres / 2, -metres / 2, 0.1, 100)
  cam.position.set(quad.position.x, 50, quad.position.z)
  cam.up.set(0, 0, -1)
  cam.lookAt(quad.position)
  const data = new Uint8Array(SWATCH * SWATCH * 4 * SURFACES.length)
  const px = new Uint8Array(n * n * 4)
  const was = gl.getRenderTarget()
  try {
    for (let k = 0; k < SURFACES.length; k++) {
      await nextFrame()
      if (!alive()) return null
      setSurface(k)
      gl.setRenderTarget(target)
      gl.render(scene, cam)
      gl.readRenderTargetPixels(target, 0, 0, n, n, px)
      gl.setRenderTarget(was)
      data.set(seamless(px, SWATCH, MARGIN), k * SWATCH * SWATCH * 4)
    }
  } finally {
    gl.setRenderTarget(was)
    target.dispose()
    quad.geometry.dispose()
  }
  const tex = new THREE.DataArrayTexture(data, SWATCH, SWATCH, SURFACES.length)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.anisotropy = gl.capabilities.getMaxAnisotropy()
  tex.needsUpdate = true
  return tex
}
```

  The `seamless` check drives the loop bounds. The `j < n` guards are leftovers, so simplify them once the check passes.
  The ortho camera looking straight down with `up = (0, 0, −1)` puts world +x to the right and −z up. The swatch is then
  sampled with `uv = P / SWATCH_M`, flipped in v if the shot shows it mirrored; verify with an asymmetric test pattern.

- [ ] **Step 4: Bake mode and far sampling in `groundMaterial.ts`.**
  - **Bake mode.** A second material from the same `leafMaterial` and park patch, with `defines: { PARK_BAKE: '' }` and a
    distinct `customProgramCacheKey`, and a uniform `uSurface` (int as float, 0–5). Under `#ifdef PARK_BAKE`:
    - `SURFACES` skips the map and forces the surface's factors:
      - `lawn`: nothing
      - `dry`: `dryK = 1`
      - `shade`: `shadeK = 1`
      - `path`: `pave = 1`, with `dPave = -1` (inside, away from the edge)
      - `road`: `road = 1`, `s.road = -3`
      - `sand`: `leafCol` becomes the sand colour, `uPal[6] * (0.9 + T.h * 0.2)`, as leafGround's shore
    - `fade` is forced to 0, so the near look is photographed.
    - The output is the albedo: swap `'#include <opaque_fragment>'` for
      `#ifdef PARK_BAKE\n gl_FragColor = vec4(diffuseColor.rgb, 1.0);\n#else\n #include <opaque_fragment>\n#endif`,
      so no lights are needed. The colorspace chunk still runs after it.
  - **Far sampling.** A uniform `uSwatches` (`sampler2DArray`, starting as a 1×1×6 placeholder `DataArrayTexture` in the
    average colours) and `uSwatchOn` (0 until the bake lands, then 1). In `SURFACES`, when `uSwatchOn > 0.5`, replace
    each `far = ...` line with swatch samples mixed by the same factors:

```glsl
      vec2 suv = P / 12.8;
      // two scales, the second turned and offset, so the repeat never lines up
      vec2 suv2 = mat2(0.8, -0.6, 0.6, 0.8) * P / 31.0 + 0.37;
      #define SW(k) mix(texture(uSwatches, vec3(suv, k)).rgb, texture(uSwatches, vec3(suv2, k)).rgb, 0.35)
      vec3 fLawn = SW(0.0);
      vec3 fFar = mix(fLawn, SW(1.0), s.dry);
      fFar = mix(fFar, SW(2.0), s.shade);
      fFar = mix(fFar, SW(3.0), pave);
      fFar = mix(fFar, SW(4.0), road);
      // a slow macro tone (mowing-stripe-like on lawns), so a far lawn reads as a lawn, not a tile
      float macro = 0.93 + 0.07 * lnoise(P * 0.012) + 0.03 * sin(dot(P, vec2(0.06, 0.02)));
      far = uSwatchOn > 0.5 ? fFar * macro : far;
```

    - Sand at the shore: keep leafGround's own height test for near. For far, mix `SW(5.0)` where
      `s.water > -1.5 && s.water < 1.0`.
    - `ParkGround` gains `bake`, `setSurface(k)` (sets `uSurface`) and `setSwatches(t)` (sets `uSwatches` and `uSwatchOn`).
- [ ] **Step 5: Run the bake in `Park.tsx`.** After the first paint, which is how `trees.tsx` does it, run
  `bakeSwatches(gl, leaf.bake, leaf.setSurface, alive)` in an effect keyed on `leaf`, then call `leaf.setSwatches(tex)`.
  Dispose the texture on change or unmount, and dispose `leaf.bake` too.
- [ ] **Step 6: Verify.**
  - Run: check (`seamless` passes), tsc, then `OUT=$S/far-ground/t4 node scripts/parque/shots.mjs --times=12,18.5`.
  - Also dump the six swatches for review: in dev, `window.__swatches = tex`. Write a one-off `page.evaluate` that draws
    each layer to a canvas and saves it, as `$S/far-ground/swatches.png`.
  - Expected, looking:
    - `fly` and `top` show paper-leaf texture on lawns, straw on dry grass, soil-dark shade and stones on paths, to the fog
    - no visible tile repeat in `top` (the macro tone and two scales hide it)
    - no seam lines in the swatches, and no hand-over ring round the camera in `near` or `fly`
    - the bake's stalls, logged per frame, are each under 50 ms
  - `--aa=0` too: no shimmer from the swatches. The mips and anisotropy keep them calm, so compare two frames 0.5 s apart
    while the camera pans.
- [ ] **Step 7: Commit.** Stage `swatches.ts`, `groundMaterial.ts` and `check.mjs` by path, plus your `Park.tsx` hunks.
  Message: "Parque ground: far swatches — the near paper (leaves, straw, shade, stones, avenue card, sand) photographed at
  load into seamless tiles, drawn past the near band at two scales with a slow macro tone, so the far lawn and paths keep
  their look to the fog", with the trailer.

---

### Task 5: The ground as one reused grid (CDLOD)

**Files:**
- Create: `src/pinata/prototype/parque/cdlod.ts`, `src/pinata/prototype/parque/terrain.tsx`
- Modify: `src/pinata/prototype/parque/groundMaterial.ts` (the `PARK_TERRAIN` vertex path and the per-pixel normal), `src/pinata/prototype/parque/Park.tsx` (`<Terrain>` in place of `<ParkGround>`; the collar stays)
- Test: `scripts/parque/check.mjs`

**Interfaces:**
- Consumes: `GroundMap.textures.height`, `.hgrid`, `.heightAt`; `ParkGroundUniforms.uHeight` and `uHRect`.
- Produces:

  ```ts
  // cdlod.ts
  export const PATCH = 16 // quads a side
  export const LEAF = 32 // m, the finest node
  export const ROOT = { x0: -2048, z0: -1024, size: 4096 }
  export const RANGE: readonly number[] // RANGE[l]: a level-l node splits inside this distance; [90, 180, 360, 720, 1440, 2880, 5760]
  export const HOLE = 32 // the origin chunk's half-size: the collar's square, left to the CPU meshes
  export interface Node { x0: number; z0: number; size: number; level: number }
  export function select(cam: { x: number; y: number; z: number }, bounds: Rect, visible: (n: Node) => boolean, out: Node[]): Node[]
  export function patchGeometry(): THREE.BufferGeometry // PATCH² quads + a skirt ring, attributes: position (grid i, skirt 0/1, j), dug, wall
  export function rayMarch(o: THREE.Vector3, d: THREE.Vector3, height: (x: number, z: number) => number, max: number): THREE.Vector3 | null
  // terrain.tsx
  export function Terrain({ map, material, bounds, onTap }: { map: GroundMap; material: THREE.Material; bounds: Rect; onTap: (p: THREE.Vector3) => void })
  // groundMaterial.ts, added
  export interface ParkGround { ...; terrain: THREE.MeshStandardMaterial }
  ```

- [ ] **Step 1: Write the failing checks.**

```js
  // ── cdlod.ts ────────────────────────────────────────────────────────────────────────────────────────────────────
  const Cd = await load('/src/pinata/prototype/parque/cdlod.ts')
  const park0 = JSON.parse(fs.readFileSync('src/pinata/prototype/parque/data/park.json', 'utf8'))
  const all = () => true
  await check('cdlod: the root covers the drawn area, and the origin chunk is a union of leaves', () => {
    const b = park0.bounds
    assert.ok(Cd.ROOT.x0 <= b.x0 && Cd.ROOT.z0 <= b.z0 && Cd.ROOT.x0 + Cd.ROOT.size >= b.x1 && Cd.ROOT.z0 + Cd.ROOT.size >= b.z1)
    assert.equal((-Cd.HOLE - Cd.ROOT.x0) % Cd.LEAF, 0)
    assert.equal((-Cd.HOLE - Cd.ROOT.z0) % Cd.LEAF, 0)
  })
  await check('cdlod: nodes tile the drawn area without overlap, skip the origin chunk, finest near the camera', () => {
    const nodes = Cd.select({ x: 300, y: 2, z: 400 }, park0.bounds, all, [])
    let area = 0
    for (const n of nodes) {
      area += n.size * n.size
      assert.ok(!(n.x0 >= -Cd.HOLE && n.x0 + n.size <= Cd.HOLE && n.z0 >= -Cd.HOLE && n.z0 + n.size <= Cd.HOLE), 'a node in the hole')
    }
    const near = nodes.find((n) => 300 >= n.x0 && 300 < n.x0 + n.size && 400 >= n.z0 && 400 < n.z0 + n.size)
    assert.equal(near.size, Cd.LEAF)
    // every point of the bounds (outside the hole) is in exactly one node
    for (let k = 0; k < 300; k++) {
      const x = park0.bounds.x0 + ((k * 131) % (park0.bounds.x1 - park0.bounds.x0))
      const z = park0.bounds.z0 + ((k * 71) % (park0.bounds.z1 - park0.bounds.z0))
      if (Math.max(Math.abs(x), Math.abs(z)) < Cd.HOLE) continue
      assert.equal(nodes.filter((n) => x >= n.x0 && x < n.x0 + n.size && z >= n.z0 && z < n.z0 + n.size).length, 1, `${x},${z}`)
    }
    assert.ok(nodes.length < 90, `${nodes.length} nodes`)
  })
  await check('cdlod: the triangle budget holds from the ground, from the plot, and high up', () => {
    const g = Cd.patchGeometry()
    const per = g.index.count / 3
    for (const cam of [{ x: 0, y: 2, z: 0 }, { x: -600, y: 2, z: 500 }, { x: -300, y: 700, z: 900 }]) {
      const n = Cd.select(cam, park0.bounds, all, []).length
      assert.ok(n * per <= 45000, `${n} nodes × ${per} = ${n * per} at ${JSON.stringify(cam)}`)
    }
  })
  await check('cdlod: ray-march finds the ground under a ray', () => {
    const flat = (x, z) => 0.5 + 0.01 * x
    const p = Cd.rayMarch(new THREE.Vector3(0, 20, 0), new THREE.Vector3(1, -1, 0).normalize(), flat, 500)
    near(p.y, flat(p.x, p.z), 0.01, 'on the ground')
    assert.equal(Cd.rayMarch(new THREE.Vector3(0, 20, 0), new THREE.Vector3(0, 1, 0), flat, 500), null)
  })
```

- [ ] **Step 2: Run them and see them fail.**

- [ ] **Step 3: Write `cdlod.ts`.**

```ts
// PROTOTYPE — the park's ground as one small patch drawn many times (CDLOD, Strugar 2010): a quadtree over everything
// drawn picks nodes, finest round the camera, each a PATCH × PATCH grid scaled to its size; the vertex shader lifts each
// vertex to the height map and slides it toward its parent's grid as the node nears the end of its range, so levels
// meet without cracks or pops (a skirt hides the few places where levels jump by more than one: round the origin chunk,
// which the collar and the plot fill). Pure: tested in Node.
import * as THREE from 'three'
import type { Rect } from './geo'

export const PATCH = 16
export const LEAF = 32
export const ROOT = { x0: -2048, z0: -1024, size: 4096 }
export const RANGE = [90, 180, 360, 720, 1440, 2880, 5760] as const
export const HOLE = 32
const LEVELS = Math.log2(ROOT.size / LEAF) // 7

export interface Node {
  x0: number
  z0: number
  size: number
  level: number
}

const overlaps = (n: Node, r: Rect) => n.x0 < r.x1 && n.x0 + n.size > r.x0 && n.z0 < r.z1 && n.z0 + n.size > r.z0
const inHole = (n: Node) => n.x0 >= -HOLE && n.x0 + n.size <= HOLE && n.z0 >= -HOLE && n.z0 + n.size <= HOLE
const touchesHole = (n: Node) => n.x0 < HOLE && n.x0 + n.size > -HOLE && n.z0 < HOLE && n.z0 + n.size > -HOLE
function dist(n: Node, c: { x: number; y: number; z: number }) {
  const dx = Math.max(n.x0 - c.x, 0, c.x - n.x0 - n.size)
  const dz = Math.max(n.z0 - c.z, 0, c.z - n.z0 - n.size)
  return Math.hypot(dx, c.y, dz)
}

/** the nodes to draw this frame (leaves in the hole skipped), `visible` culls by the frustum */
export function select(cam: { x: number; y: number; z: number }, bounds: Rect, visible: (n: Node) => boolean, out: Node[]) {
  out.length = 0
  const visit = (n: Node) => {
    if (!overlaps(n, bounds) || inHole(n) || !visible(n)) return
    const split = n.level > 0 && (dist(n, cam) < RANGE[n.level - 1]! || touchesHole(n))
    if (!split) {
      out.push(n)
      return
    }
    const h = n.size / 2
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) visit({ x0: n.x0 + i * h, z0: n.z0 + j * h, size: h, level: n.level - 1 })
  }
  visit({ ...ROOT, level: LEVELS })
  return out
}

/** the patch: (PATCH + 1)² grid vertices at integer (i, j) in x and z, y = 0; then the border again with y = 1 (the
 * skirt, lowered in the shader); dug and wall zero (the jardín's ground paper reads them) */
export function patchGeometry() {
  const V = PATCH + 1
  const pos: number[] = []
  const idx: number[] = []
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) pos.push(i, 0, j)
  for (let j = 0; j < PATCH; j++)
    for (let i = 0; i < PATCH; i++) {
      const v = j * V + i
      idx.push(v, v + V, v + 1, v + 1, v + V, v + V + 1)
    }
  const border: number[] = []
  for (let i = 0; i < PATCH; i++) border.push(i)
  for (let j = 0; j < PATCH; j++) border.push(j * V + PATCH)
  for (let i = PATCH; i > 0; i--) border.push(PATCH * V + i)
  for (let j = PATCH; j > 0; j--) border.push(j * V)
  const base = pos.length / 3
  for (const v of border) pos.push(pos[v * 3]!, 1, pos[v * 3 + 2]!)
  const m = border.length
  for (let k = 0; k < m; k++) {
    const a = border[k]!
    const b = border[(k + 1) % m]!
    idx.push(a, b, base + k, b, base + ((k + 1) % m), base + k)
  }
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, k) => (k % 3 === 1 ? 1 : 0)), 3))
  const n = pos.length / 3
  g.setAttribute('dug', new THREE.Float32BufferAttribute(new Float32Array(n), 1))
  g.setAttribute('wall', new THREE.Float32BufferAttribute(new Float32Array(n), 1))
  g.setIndex(idx)
  return g
}

/** where a ray first meets the ground (2 m steps, then bisection), or null within `max` m */
export function rayMarch(o: THREE.Vector3, d: THREE.Vector3, height: (x: number, z: number) => number, max: number) {
  let prev = 0
  const at = (t: number) => o.y + d.y * t - height(o.x + d.x * t, o.z + d.z * t)
  if (at(0) < 0) return null
  for (let t = 2; t <= max; t += 2) {
    if (at(t) <= 0) {
      let a = prev
      let b = t
      for (let k = 0; k < 24; k++) {
        const m = (a + b) / 2
        if (at(m) > 0) a = m
        else b = m
      }
      return new THREE.Vector3(o.x + d.x * b, 0, o.z + d.z * b).setY(height(o.x + d.x * b, o.z + d.z * b))
    }
    prev = t
  }
  return null
}
```

  The skirt's triangle winding must face outward. Check it the way `check.mjs` checks the strip's winding (a cross
  product), and add that as a check if it's wrong on the first look.

- [ ] **Step 4: The terrain vertex path in `groundMaterial.ts`.**
  - **The material.** A third material, `terrain`, made the same way as `ground` (the same `leafMaterial` flat and the
    same park patch), plus `defines: { PARK_TERRAIN: '' }`, the uniforms `uHeight`, `uHRect` and `uRange` (`RANGE` as a
    float array), and a distinct `customProgramCacheKey`.
  - **The vertex shader.** In the `#ifdef PARK_TERRAIN` branch:

```glsl
// header (after #include <common>)
attribute vec4 aNode;            // x0, z0, size, level
uniform sampler2D uHeight;
uniform vec4 uHRect;
uniform float uRange[7];
float parkH(vec2 xz) { return textureLod(uHeight, (xz - uHRect.xy) / uHRect.zw, 0.0).r; }
// replaces #include <beginnormal_vertex>
float cell = aNode.z / ${PATCH.toFixed(1)};
vec2 grid = position.xz;
vec2 xz = aNode.xy + grid * cell;
float lv = aNode.w;
float far = lv < 6.5 ? uRange[int(lv)] : 1e9;
float near0 = far * 0.7;
float dCam = distance(cameraPosition, vec3(xz.x, parkH(xz), xz.y));
float morph = clamp((dCam - near0) / (far - near0), 0.0, 1.0);
vec2 odd = fract(grid * 0.5) * 2.0;
xz = aNode.xy + (grid - odd * morph) * cell;
float y = parkH(xz) - position.y * (0.4 + aNode.z * 0.01);
float e = max(cell, 2.0);
vec3 objectNormal = normalize(vec3(parkH(xz - vec2(e, 0.0)) - parkH(xz + vec2(e, 0.0)), 2.0 * e, parkH(xz - vec2(0.0, e)) - parkH(xz + vec2(0.0, e))));
vec3 parkPos = vec3(xz.x, y, xz.y);
// replaces #include <begin_vertex>
vec3 transformed = parkPos;
```

    Replace the `#include <beginnormal_vertex>` and `#include <begin_vertex>` includes only under `PARK_TERRAIN`: do the
    string swap only when building the terrain material. `leafGround`'s own `#include <begin_vertex>` replacement keeps
    the include text at its start, so swap that text and its lines stay after. The terrain mesh has an identity model
    matrix.
  - **The fragment shader.** Under `PARK_TERRAIN`, swap `vec3 N = vWN;` for a per-pixel normal from the height map, so
    far ground is shaded by its real shape:
    `vec3 N = normalize(vec3(parkH(P - vec2(2.0, 0.0)) - parkH(P + vec2(2.0, 0.0)), 4.0, parkH(P - vec2(0.0, 2.0)) - parkH(P + vec2(0.0, 2.0))));`,
    with `parkH` declared in the fragment header too (`texture2D`, no lod).

- [ ] **Step 5: Write `terrain.tsx`.**

```tsx
// PROTOTYPE — the park's ground as one patch drawn at every node the quadtree picks (cdlod.ts), each frame the camera
// has moved: one draw call, nothing rebuilt, the height from the map on the GPU (groundMaterial.ts, PARK_TERRAIN). The
// origin chunk is the collar's and the plot's. A tap marches the ray against the same height (the plot has its own).
import { useEffect, useMemo, useRef } from 'react'
import { type ThreeEvent, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { type Node, patchGeometry, rayMarch, select } from './cdlod'
import type { Rect } from './geo'
import type { GroundMap } from './groundMap'

const MAX_NODES = 160

export function Terrain({ map, material, bounds, onTap }: { map: GroundMap; material: THREE.Material; bounds: Rect; onTap: (p: THREE.Vector3) => void }) {
  const camera = useThree((st) => st.camera)
  const { mesh, attr } = useMemo(() => {
    const g = patchGeometry()
    const attr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_NODES * 4), 4)
    attr.setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('aNode', attr)
    g.instanceCount = 0
    const mesh = new THREE.Mesh(g, material)
    mesh.frustumCulled = false
    mesh.receiveShadow = true
    mesh.userData.perf = 'ground'
    const height = (x: number, z: number) => map.heightAt(x, z)
    mesh.raycast = (rc, hits) => {
      const p = rayMarch(rc.ray.origin, rc.ray.direction, height, 3000)
      if (p && Math.max(Math.abs(p.x), Math.abs(p.z)) >= 32) hits.push({ distance: rc.ray.origin.distanceTo(p), point: p, object: mesh } as THREE.Intersection)
    }
    return { mesh, attr }
  }, [map, material])
  useEffect(() => () => mesh.geometry.dispose(), [mesh])
  const nodes = useRef<Node[]>([])
  const last = useRef(new THREE.Vector3(Infinity, 0, 0))
  const lastQ = useRef(new THREE.Quaternion())
  const frustum = useMemo(() => new THREE.Frustum(), [])
  const box = useMemo(() => new THREE.Box3(), [])
  const pv = useMemo(() => new THREE.Matrix4(), [])
  useFrame(() => {
    if (last.current.distanceToSquared(camera.position) < 0.25 && lastQ.current.angleTo(camera.quaternion) < 0.01) return
    last.current.copy(camera.position)
    lastQ.current.copy(camera.quaternion)
    frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const visible = (n: Node) => frustum.intersectsBox(box.set(box.min.set(n.x0, -3, n.z0), box.max.set(n.x0 + n.size, 3, n.z0 + n.size)))
    const list = select(camera.position, bounds, visible, nodes.current)
    const a = attr.array as Float32Array
    const k = Math.min(list.length, MAX_NODES)
    for (let i = 0; i < k; i++) a.set([list[i]!.x0, list[i]!.z0, list[i]!.size, list[i]!.level], i * 4)
    attr.clearUpdateRanges()
    attr.addUpdateRange(0, k * 4)
    attr.needsUpdate = true
    ;(mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = k
  })
  const tap = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta <= 4) onTap(e.point.clone())
  }
  return <primitive object={mesh} onClick={tap} />
}
```

  The terrain's `-3` to `3` y bounds for culling must cover the park's heights. Use the map's real min and max, computed
  once from `heights`, with a metre of margin.

- [ ] **Step 6: Wire it in `Park.tsx`.**
  - `World` draws `<Terrain map={ground} material={leaf.terrain} bounds={park.bounds} onTap={onTap} />` instead of
    `<ParkGround>`.
  - The collar mesh stays. It's currently inside `ground.tsx`, so move the collar into a tiny `<Collar>` in `terrain.tsx`,
    with the same `collarGeometry(height, normal)`, the `ground` material and its tap.
  - Chunks and levels stay for the trees: `useLevels(chunks)` is still called in `World` and passed to `Trees`.

- [ ] **Step 7: Verify.**
  - Run: check (the four cdlod checks), tsc, shots (`near`, `fly`, `top`), then `node scripts/parque/walk.mjs --bench`.
  - Expected:
    - ground triangles 45k or fewer in the perf panel (the "ground" row) in all three views
    - no cracks or sky showing at level seams or round the collar, including with the camera low next to the plot and
      while flying
    - no popping: record a fly-over frame sequence, as the tree tasks did, and check that frames 0.25 s apart show no
      jump in the ground
    - the gardener, trees, grass and buildings stand on the ground; the walk test in `walk.mjs` passes
    - tapping the ground walks the gardener there
    - bench worst frames no worse than before; the level-change hitches are gone
  - Memory: the `shots.mjs` `memory` line. Report geometries and textures before and after, plus `__groundMap.bytes`.
- [ ] **Step 8: Commit.**
  - Stage by path: `cdlod.ts`, `terrain.tsx`, `groundMaterial.ts`, `check.mjs`, plus your `Park.tsx` hunks.
  - Message: "Parque ground: one 16 × 16 patch drawn at every quadtree node round the camera (CDLOD), lifted to the height
    map on the GPU with morphing between levels and per-pixel normals; one draw call, nothing rebuilt as the camera moves
    (the chunk cache and its hitches go); taps march against the height; ≤ 45k triangles", with the trailer.

---

### Task 6: Looks B and C, the variant round

**Files:**
- Create: `src/pinata/prototype/parque/looks/b.ts`, `src/pinata/prototype/parque/looks/c.ts`
- Modify: `src/pinata/prototype/parque/Park.tsx` (the `looks` record)

**Interfaces:**
- Consumes: the `Look` contract (`looks/types.ts`). The functions `lookPath`, `lookRoad` and `lookWater` have exactly the
  signatures given there. The GLSL helpers in scope in the ground shader are `lh`, `lnoise`, `soilAt`, `stoneAt`,
  `uPal`, `parkFade`, `P` and `px`. In the water shader they are `wh` and `wn`.
- Produces: `export const B: Look` and `export const C: Look`.

This task is two independent variants, so dispatch two parallel implementers, one per file. Neither edits `Park.tsx`; the
controller registers both afterwards. Each variant:

- **B, cut paper:**
  - Paths and plazas are pale card strips. The strip's edge is a thin darker kerb line (about 6–8 cm), with a soft shadow
    step on the lawn side (0.3–0.5 m, darkening the lawn, not the card).
  - A faint card fibre and, up close, a slight lift at the edge: tilt `n` within 10 cm of the edge.
  - Avenues are darker card with a dashed centre line (1.5 m dashes). The line needs the avenue's centreline distance:
    pass `d + half`, meaning the look gets `s.road` and the half-width. If that's needed, extend the contract with a
    `float half` argument in both A and B, and say so.
  - Water is layered paper bands: three to four flat tone steps by shore distance (1, 4 and 10 m), each step edged by a
    thin darker line, with drawn ripple lines (short dashes along the flow) that fade by `px`.
- **C, inked:**
  - Paths, plazas and avenues are kraft paper (warm brown, fibre noise), with a hand-inked outline: a dark line whose
    width wobbles along the edge (`lnoise` along the path) and fades by `px` into a slightly darker edge colour far off.
  - Avenues are the same kraft, darker, with an inked outline and no centre line.
  - Water is layered tissue: a translucent-looking blue made from two tones mottled by `wn` at two scales, with inked
    ripple lines (thin curved dark strokes, sparse) that fade by `px`.

Every edge anti-aliases by `px`, as A does. Nothing may flicker at a distance: check two frames 0.5 s apart while the
camera pans in `fly`.

- [ ] **Step 1: Implement one look** (per implementer), then register it locally for testing only. Edit a scratch copy
  of the `looks` record, not the committed one; the controller wires both.
- [ ] **Step 2: Verify.**
  - Run: `OUT=$S/far-ground/look-X node scripts/parque/shots.mjs --look=X --times=12,18.5` and `--aa=0`.
  - Check `near`, `fly` and `top` against A's:
    - the look reads from all three
    - edges are crisp
    - no shimmer
    - the far swatches follow it (they're baked from the chosen look)
- [ ] **Step 3: Controller.** Register both in `Park.tsx`
  (`const looks: Record<LookKey, Look> = { A, B, C }`), run tsc and check, and commit `b.ts`, `c.ts` and the `Park.tsx`
  hunk. Message: "Parque ground looks: B (cut paper, kerbs and paper water bands) and C (inked kraft and tissue water) on
  ?look=", with the trailer.
- [ ] **Step 4: Build the comparison.** Make one contact sheet per view (`near`, `fly`, `top`) × look (A, B, C) at 18:30,
  send it to the user, and give the full links:
  - http://localhost:3003/prototype/parque?look=A
  - http://localhost:3003/prototype/parque?look=B
  - http://localhost:3003/prototype/parque?look=C
  - http://localhost:3003/prototype/parque?look=B&time=18.5

  Their pick, or mix, becomes the default in a follow-up commit.

---

## Self-review

- **Spec coverage:**

  | Spec | Task |
  |---|---|
  | §1 maps | 1 |
  | §1 crisp edges | 2 |
  | §1 avenues move into the ground | 2 |
  | §2 far swatches | 4 |
  | §3 clipmap/CDLOD, the hole, taps, shadows, chunks kept for trees | 5 |
  | §4 water | 3 |
  | §5 looks | 2 (A), 6 (B, C) |
  | §6 budgets | Tasks 1, 5 (memory, triangles), every task's bench |
  | §6 placement | Task 1 check, Task 5 walk |
  | §6 time of day | Task 3 at 23:00, shots at 12 and 18.5 throughout |
  | §6 the top-down view | `shots.mjs` `top` |
  | Order | Tasks 1–6 follow the spec's order |

- **Deliberate deviations:**
  - The spec says rings; the plan uses CDLOD. It's the same idea (one reused patch, finest round the camera) with a
    simpler hole and morph.
  - The spec's per-cell swatch rotation is replaced by a turned second scale plus the macro tone, which avoids seams at
    cell borders.
- **Placeholder scan:** code steps carry code. Shader constants (ripple scales, band widths) are starting values to tune
  by eye against the shots, which the verify steps require.
- **Type consistency:**
  - `GroundMap` keeps `sample`, `walkable` and `contains`, and gains `heightAt`, `textures`, `bytes`, `grid` and `hgrid`
    (Task 1). Tasks 2–5 use exactly these names.
  - `ParkGround` grows `ground` (Task 2), then `bake`, `setSurface` and `setSwatches` (Task 4), then `terrain` (Task 5).
  - `Look` has `ground` and `water`. If B needs `half`, Task 6 extends A and B together.
