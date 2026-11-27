# Park Night Lighting Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Light Parque Fundidora at night (lamps along every path, warm markers at the water, string-lit trees at the Santa Lucía arrival, uplit trees at landmarks), and make every tree crown read against the night sky.

**Architecture:** One list of lights is made at load from `park.json` and drives three things: a world-fixed light map painted once on the CPU and added after three's lights in every `MeshStandardMaterial` (one patch, `withNoche`, put on by a scene catcher); six real `PointLight`s near the gardener on desktop, whose share of the painted light is subtracted so nothing pops; and instanced lamp posts, halos and bulb sprites. Trees also get a cool moon rim. A variant round for the string lights runs on `/prototype/arboles` before anything goes into the park.

**Tech Stack:** TypeScript, React Three Fiber, three.js 0.186 (`onBeforeCompile` shader patches), node's built-in test runner (`node --test`, native type stripping), Playwright scripts in `scripts/parque/`.

**Spec:** `docs/superpowers/specs/2026-10-11-park-night-lighting-design.md`. Read it, including its closing section "Revisions made while planning", which this plan follows.

## Global Constraints

- All new code lives in `src/pinata/prototype/parque/night/`. Every file starts with a `// PROTOTYPE —` header comment in the house style: one paragraph saying what it is and why.
- Files tested by node (`noche.ts`, `lights.ts`, `pool.ts`, `material.ts`, `bulbs.ts`) import relative modules **with the `.ts` extension**, and nothing that touches `import.meta.env` at module top level. React files (`.tsx`) are not node-tested.
- Test files go in `src/pinata/prototype/parque/` named `night*.test.ts`, so the existing `pnpm test:fauna` glob (`parque/*.test.ts`) runs them. Don't edit `package.json` (another session has uncommitted edits in it).
- Lights: path lamps every **24 m**, alternating sides, **0.8 m** outside the path's edge, globe at **4.5 m**, pool radius **9 m**, colour **`#e8f0ff`**. Edge markers every **6 m**, **0.5 m** high, radius **2.5 m**, **`#ffcf8a`**. String trees: within **90 m** of **(−310, 670)**, at most **40**, **`#ffd9a0`**. Uplights **`#fff1d6`**, 3 trees per forecourt.
- The cascade: `on = 0.25 + 0.2 × min(1, distance from (−310, 670) / 2000)`; a light is fully on at `on + 0.04`.
- Real pool: **6** `PointLight`s, desktop only (`isPhone()` from `../jardin/quality`), within **30 m** of the gardener, fading over **0.5 s**.
- Budget: at most **+1 ms** a frame on desktop in the fly-over and the walk at 22:00. The phone keeps its fps.
- Other sessions have uncommitted edits in `Park.tsx`, `impostorTrees.tsx`, `trees.tsx` and `package.json`. Commit only your own hunks: `git diff <file> > /tmp/x.patch`, edit the patch down to your hunks, then `git apply --cached /tmp/x.patch`. Never `git add` those whole files, and never `git stash`.
- Every commit message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Links shown to the user are full URLs: `http://localhost:3003/prototype/...`. The dev server already running on 3003 serves this worktree.

## Review Focus

1. **A material that appears after load at night** (a piñata walking in, a landmark that finishes loading) gets the night light within 0.5 s and doesn't stay dark. *Pinned in Task 3:* `catchAll` patches nested children and material arrays.
2. **Another session changes a shader** so the `lights_fragment_end` anchor is gone. The material must draw as before (no compile error), with a dev warning. *Pinned in Task 3:* `nocheFragment` returns `null`, and `withNoche` leaves the source alone.
3. **Two different materials with no custom program key** must not end up sharing one compiled program after patching. *Pinned in Task 3:* their keys differ.
4. **On a phone (no pool), and by day (`uNight` 0),** the painted light must be exactly what the map holds, and zero at noon. *Pinned in Tasks 1 and 7:* a hand-over with all weights 0 equals the painted value, and `nocheGate(0, on)` is 0.
5. **Looking past the map's edge** (the city ring, the mountains) reads no light, not a smear of the edge lamps. *Pinned in Task 1:* the outermost texels stay 0. The GLSL also returns 0 outside the rectangle.

---

## File Structure

| File | Responsibility |
|---|---|
| `parque/night/noche.ts` (create) | `ParkLight` type, constants, the maths shared with the shaders (`pool`, `pointIntensity`, `nocheOn`, `nocheGate`, `disc`), the CPU painter `paintLights`, `sampleLights`, `handedWhite` |
| `parque/night/lights.ts` (create) | `placeLights(input)`: the deterministic light list from park data |
| `parque/night/pool.ts` (create) | the real pool's pure slot logic: `nearestLamps`, `assignSlots`, `stepSlot` |
| `parque/night/material.ts` (create) | `NOCHE` uniforms, `NOCHE_GLSL`, `nocheFragment`, `withNoche`, `catchAll`, `setNocheMap`, `setNocheHeight`, `clearNoche` |
| `parque/night/bulbs.ts` (create) | `BULB_LOOKS`, `sampleBulbs`, `mergeBulbs`, `bulbPoints` |
| `parque/night/NocheFrame.tsx` (create) | per frame: the moon direction; twice a second: `catchAll` over the scene |
| `parque/night/StageNight.tsx` (create) | the arboles stage's bulbs and its own light map |
| `parque/night/useBulbScale.ts` (create) | keeps a bulb `Points` material's pixel scale in step with the canvas |
| `parque/night/useParkNight.ts` (create) | `useParkLights` (placement in the park) and `useParkLightMap` (texture + uniforms) |
| `parque/night/Lamps.tsx` (create) | posts, globes, markers, caps (near, instanced) and halos (all, `Points`) |
| `parque/night/LightPool.tsx` (create) | the 6 real lights and the `uNochePool` hand-over |
| `parque/night/StringBulbs.tsx` (create) | the picked bulbs on the park's string trees |
| `parque/nightNoche.test.ts`, `nightLights.test.ts`, `nightPool.test.ts`, `nightMaterial.test.ts`, `nightBulbs.test.ts` (create) | node tests |
| `parque/Park.tsx` (modify) | mount `NocheFrame`, `Lamps`, `LightPool`, `StringBulbs`; lamp posts as obstacles; light map; bench time |
| `parque/trees.tsx`, `parque/impostorTrees.tsx` (modify) | an `onKinds` callback carrying the built tree kinds out to `StringBulbs` |
| `arboles/Arboles.tsx`, `routes/prototype.arboles.tsx` (modify) | `?time=`, `?lights=A\|B\|C`, `?night=photo\|storybook` on the stage |

The commands below run from the repo root (`/Users/gerardogalan/Code/portfolio-pinata`).

---

### Task 1: The shared maths and the light-map painter

**Files:**
- Create: `src/pinata/prototype/parque/night/noche.ts`
- Test: `src/pinata/prototype/parque/nightNoche.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces (exact):
  ```ts
  type ParkLightKind = 'path' | 'edge' | 'string' | 'up'
  interface ParkLight { kind: ParkLightKind; x: number; z: number; y: number; h: number; radius: number; color: number; on: number; tree?: number }
  const LAMP_H = 4.5, LAMP_R = 9, EDGE_H = 0.5, EDGE_R = 2.5, MAP_MAX = 2, POOL = 6
  const CASCADE: { x: -310; z: 670; start: 0.25; span: 0.2; reach: 2000 }
  const STRENGTH: { path: number; edge: number; up: number; string: number }
  const COLOR: { path: number; edge: number; string: number; up: number }       // photo look
  const COLOR_STORY: { path: number }                                            // storybook path white
  function smoothstep(a: number, b: number, x: number): number
  function nocheOn(x: number, z: number): number
  function nocheGate(night: number, on: number): number
  function pool(d: number, h: number, radius: number): number
  function pointIntensity(k: number, h: number, radius: number): number
  function pointDistance(h: number, radius: number): number
  function disc(d: number, r: number): number
  interface LightGrid { x0: number; z0: number; cell: number; w: number; h: number }
  function paintLights(lights: readonly ParkLight[], g: LightGrid): Uint8Array   // RGBA: R path, G edge, B up, A string
  function sampleLights(bytes: Uint8Array, g: LightGrid, x: number, z: number, ch: number): number
  interface Pooled { x: number; z: number; radius: number; weight: number }
  function handedWhite(painted: number, x: number, z: number, pooled: readonly Pooled[]): number
  ```

- [ ] **Step 1: Write the failing tests**

`src/pinata/prototype/parque/nightNoche.test.ts`:
```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CASCADE, LAMP_H, LAMP_R, MAP_MAX, type ParkLight, handedWhite, nocheGate, nocheOn, paintLights, pointDistance, pointIntensity, pool, sampleLights } from './night/noche.ts'

const lamp = (x: number, z: number): ParkLight => ({ kind: 'path', x, z, y: 0, h: LAMP_H, radius: LAMP_R, color: 0xffffff, on: 0.25 })
const grid = { x0: 0, z0: 0, cell: 2, w: 40, h: 40 }

test('pool: 1 under the lamp, 0 at its edge, falling in between', () => {
  assert.ok(Math.abs(pool(0, LAMP_H, LAMP_R) - 1) < 1e-9)
  assert.equal(pool(LAMP_R, LAMP_H, LAMP_R), 0)
  let last = 1
  for (let d = 0.5; d < LAMP_R; d += 0.5) {
    const v = pool(d, LAMP_H, LAMP_R)
    assert.ok(v < last && v >= 0, `pool(${d}) = ${v}`)
    last = v
  }
})

test("pointIntensity: three's point light on level ground matches k × pool", () => {
  const k = 0.9
  const I = pointIntensity(k, LAMP_H, LAMP_R)
  const R = pointDistance(LAMP_H, LAMP_R)
  for (const d of [0, 1, 3, 6, 8.5]) {
    const r3 = Math.hypot(d, LAMP_H)
    const win = Math.min(1, Math.max(0, 1 - (r3 / R) ** 4)) ** 2
    // three: irradiance = dotNL × colour × intensity × window / r², Lambert = albedo / π
    const real = ((1 / Math.PI) * I * (LAMP_H / r3) * win) / (r3 * r3)
    assert.ok(Math.abs(real - k * pool(d, LAMP_H, LAMP_R)) < 1e-9, `d=${d}: ${real} vs ${k * pool(d, LAMP_H, LAMP_R)}`)
  }
})

test('nocheOn: on first at the Santa Lucía arrival, last 2 km out; off by day', () => {
  assert.equal(nocheOn(CASCADE.x, CASCADE.z), 0.25)
  assert.ok(Math.abs(nocheOn(CASCADE.x + 5000, CASCADE.z) - 0.45) < 1e-9)
  assert.equal(nocheGate(0, 0.25), 0)
  assert.equal(nocheGate(1, 0.45), 1)
})

test('paintLights: a lamp at a texel centre reads its full pool there, in R only', () => {
  const bytes = paintLights([lamp(21, 21)], grid)
  assert.ok(Math.abs(sampleLights(bytes, grid, 21, 21, 0) - 1) <= MAP_MAX / 255)
  for (const ch of [1, 2, 3]) assert.equal(sampleLights(bytes, grid, 21, 21, ch), 0)
})

test('paintLights: the outermost texels stay dark (nothing smears past the map)', () => {
  const bytes = paintLights([lamp(1, 1), lamp(79, 79)], grid)
  for (let i = 0; i < grid.w; i++)
    for (const j of [0, grid.h - 1]) {
      assert.equal(bytes[(j * grid.w + i) * 4], 0)
      assert.equal(bytes[(i * grid.w + j) * 4], 0)
    }
})

// the hand-over is exact up to the map's byte quantisation (handedWhite isn't clamped: see its comment)
test('handedWhite: painted + real stays the painted alone', () => {
  const lamps = [lamp(21, 21), lamp(31, 21)]
  const bytes = paintLights(lamps, grid)
  for (const [x, z] of [[21, 21], [22, 21.5], [24, 21], [27, 23], [26, 21]] as const) {
    const painted = sampleLights(bytes, grid, x, z, 0)
    const real = pool(Math.hypot(x - 21, z - 21), LAMP_H, LAMP_R)
    const after = handedWhite(painted, x, z, [{ x: 21, z: 21, radius: LAMP_R, weight: 1 }])
    assert.ok(Math.abs(after + real - painted) <= 1e-9, `(${x}, ${z}): ${after} + ${real} vs ${painted}`)
  }
})

test('handedWhite: with no weights (a phone, or nothing pooled) it is the painted value', () => {
  assert.equal(handedWhite(0.7, 3, 4, []), 0.7)
  assert.equal(handedWhite(0.7, 3, 4, [{ x: 3, z: 4, radius: LAMP_R, weight: 0 }]), 0.7)
})
```

- [ ] **Step 2: Run them and see them fail**

Run: `node --test src/pinata/prototype/parque/nightNoche.test.ts`
Expected: FAIL, `Cannot find module '.../night/noche.ts'`.

- [ ] **Step 3: Write `noche.ts`**

```ts
// PROTOTYPE — the park's night light (docs/superpowers/specs/2026-10-11-park-night-lighting-design.md): what a light is,
// and the maths that the CPU painter (paintLights, here), the shaders (./material.ts NOCHE_GLSL, line for line) and the
// tests share: a light's pool on level ground (three's own point-light falloff, so a real light can stand in for its
// painted pool exactly), the dusk cascade (the park lights up from the Santa Lucía arrival outward), and the hand-over
// from painted to real. No imports, so node's tests load it as it is.

export type ParkLightKind = 'path' | 'edge' | 'string' | 'up'

export interface ParkLight {
  kind: ParkLightKind
  x: number
  z: number
  /** the ground's height at its foot (m) */
  y: number
  /** the light's height over that ground (m): the globe, the marker's cap, the crown's middle, the spot */
  h: number
  /** how far it reaches over the ground (m, level) */
  radius: number
  color: number
  /** the uNight it switches on at (nocheOn) */
  on: number
  /** the tree it lights (string, up): its index in park.trees / 4 */
  tree?: number
}

/** a path lamp's globe over the ground, and its pool's reach (m) */
export const LAMP_H = 4.5
export const LAMP_R = 9
/** an edge marker's cap, and its pool (m) */
export const EDGE_H = 0.5
export const EDGE_R = 2.5
/** the light map's full scale: a byte of 255 is this much light */
export const MAP_MAX = 2
/** the real lights near the gardener (desktop) */
export const POOL = 6
/** the cascade: uNight `start` at the Santa Lucía arrival, start + span `reach` m out */
export const CASCADE = { x: -310, z: 670, start: 0.25, span: 0.2, reach: 2000 } as const
/** each kind's strength: 1 lights paper its own colour, at the light's full pool */
export const STRENGTH = { path: 0.9, edge: 0.6, up: 1.1, string: 0.35 }
/** the colours in the photo look (LED white, warm markers and bulbs) and the storybook's softer white */
export const COLOR = { path: 0xe8f0ff, edge: 0xffcf8a, string: 0xffd9a0, up: 0xfff1d6 }
export const COLOR_STORY = { path: 0xfff0d8 }

export const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export const nocheOn = (x: number, z: number) => CASCADE.start + CASCADE.span * Math.min(1, Math.hypot(x - CASCADE.x, z - CASCADE.z) / CASCADE.reach)

/** how far on a light is (0–1) as the night deepens past its `on` */
export const nocheGate = (night: number, on: number) => smoothstep(on, on + 0.04, night)

/** a light h m up: its light on level ground d m off (level), out to `radius`: three's point light (decay 2, cut off
 * where the pool ends, in 3D) times the cosine onto the ground, scaled to 1 right under it */
export function pool(d: number, h: number, radius: number) {
  const r3 = Math.max(Math.hypot(d, h), 1e-3)
  const R = Math.hypot(radius, h)
  const x = Math.min(1, Math.max(0, 1 - (r3 / R) ** 4))
  const x0 = 1 - (h / R) ** 4
  return (((x * x * (h / r3)) / (r3 * r3)) * h * h) / (x0 * x0)
}

/** the PointLight intensity (decay 2, distance pointDistance) whose diffuse light on level ground is k × pool: three's
 * Lambert is albedo / π × intensity × window / d² × the cosine */
export function pointIntensity(k: number, h: number, radius: number) {
  const R = Math.hypot(radius, h)
  const x0 = 1 - (h / R) ** 4
  return (Math.PI * k * h * h) / (x0 * x0)
}
export const pointDistance = (h: number, radius: number) => Math.hypot(radius, h)

/** a soft disc: 1 inside 30% of r, 0 past r (the uplights' spots, the string trees' glow) */
export const disc = (d: number, r: number) => 1 - smoothstep(0.3 * r, r, d)

export interface LightGrid {
  x0: number
  z0: number
  cell: number
  w: number
  h: number
}

const CHANNEL: Record<ParkLightKind, number> = { path: 0, edge: 1, up: 2, string: 3 }

/** every light into RGBA bytes over the grid (R the path lamps' pools, G the edge markers', B the uplights' spots, A the
 * string trees' glow; MAP_MAX is 255), the outermost texels left at 0 so a sample past the map reads no light */
export function paintLights(lights: readonly ParkLight[], g: LightGrid): Uint8Array {
  const acc = new Float32Array(g.w * g.h * 4)
  for (const l of lights) {
    const ch = CHANNEL[l.kind]
    const i0 = Math.max(1, Math.floor((l.x - l.radius - g.x0) / g.cell))
    const i1 = Math.min(g.w - 2, Math.ceil((l.x + l.radius - g.x0) / g.cell))
    const j0 = Math.max(1, Math.floor((l.z - l.radius - g.z0) / g.cell))
    const j1 = Math.min(g.h - 2, Math.ceil((l.z + l.radius - g.z0) / g.cell))
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const d = Math.hypot(g.x0 + (i + 0.5) * g.cell - l.x, g.z0 + (j + 0.5) * g.cell - l.z)
        if (d > l.radius) continue
        acc[(j * g.w + i) * 4 + ch]! += ch <= 1 ? pool(d, l.h, l.radius) : disc(d, l.radius)
      }
  }
  const out = new Uint8Array(acc.length)
  for (let k = 0; k < acc.length; k++) out[k] = Math.round(Math.min(1, acc[k]! / MAP_MAX) * 255)
  return out
}

/** a channel at (x, z), bilinear between texel centres as the GPU samples it (outside the grid: 0) */
export function sampleLights(bytes: Uint8Array, g: LightGrid, x: number, z: number, ch: number) {
  const u = (x - g.x0) / g.cell - 0.5
  const v = (z - g.z0) / g.cell - 0.5
  const i = Math.floor(u)
  const j = Math.floor(v)
  const fu = u - i
  const fv = v - j
  const at = (a: number, b: number) => (a < 0 || b < 0 || a >= g.w || b >= g.h ? 0 : (bytes[(b * g.w + a) * 4 + ch]! / 255) * MAP_MAX)
  return (at(i, j) * (1 - fu) + at(i + 1, j) * fu) * (1 - fv) + (at(i, j + 1) * (1 - fu) + at(i + 1, j + 1) * fu) * fv
}

export interface Pooled {
  x: number
  z: number
  radius: number
  weight: number
}

/** the white light the shaders take at (x, z): the map's path pools less each pooled lamp's own (by its weight), so
 * painted + real stays what the painted alone was. Not clamped: near a lamp's foot the 2 m map's bilinear sample falls
 * short of the analytic pool (by up to ~0.1), so this goes a little negative there, and the real light makes it back
 * exactly (the shaders clamp only their total) */
export function handedWhite(painted: number, x: number, z: number, pooled: readonly Pooled[]) {
  let w = painted
  for (const p of pooled) if (p.weight > 0) w -= p.weight * pool(Math.hypot(x - p.x, z - p.z), LAMP_H, p.radius)
  return w
}
```

- [ ] **Step 4: Run the tests and see them pass**

Run: `node --test src/pinata/prototype/parque/nightNoche.test.ts`
Expected: PASS, 7 tests.

- [ ] **Step 5: Commit**

```bash
git add src/pinata/prototype/parque/night/noche.ts src/pinata/prototype/parque/nightNoche.test.ts
git commit -m "Park night: the light maths (pool, cascade, hand-over) and the light-map painter

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Placing the lights

**Files:**
- Create: `src/pinata/prototype/parque/night/lights.ts`
- Test: `src/pinata/prototype/parque/nightLights.test.ts`

**Interfaces:**
- Consumes: `ParkLight`, `COLOR`, `LAMP_H`, `LAMP_R`, `EDGE_H`, `EDGE_R`, `nocheOn` from `./noche.ts`; `inside`, `segDist`, `XZ` from `../geo.ts`; `ParkPath`, `ParkWater` types from `../data/types.ts`.
- Produces (exact):
  ```ts
  interface PlaceInput {
    paths: readonly ParkPath[]; water: readonly ParkWater[]; trees: readonly number[]
    ground: (x: number, z: number) => number
    blocked: (x: number, z: number) => boolean
    forecourts: readonly { x: number; z: number; radius: number }[]
  }
  function placeLights(i: PlaceInput): ParkLight[]
  const SPACING = 24, MIN_GAP = 10, CLUSTER = { x: -310, z: 670, radius: 90, near: 8, max: 40 }
  ```

- [ ] **Step 1: Write the failing tests**

`src/pinata/prototype/parque/nightLights.test.ts`:
```ts
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import type { ParkData, ParkPath, ParkWater } from './data/types.ts'
import { inside, segDist } from './geo.ts'
import { CLUSTER, MIN_GAP, type PlaceInput, placeLights } from './night/lights.ts'

const base = (o: Partial<PlaceInput>): PlaceInput => ({ paths: [], water: [], trees: [], ground: () => 0, blocked: () => false, forecourts: [], ...o })
const path = (line: [number, number][], width = 4, kind = 'footway'): ParkPath => ({ line, width, kind, surface: null })
const pond = (x0: number, z0: number, s: number, name: string | null = null): ParkWater => ({ ring: [[x0, z0], [x0 + s, z0], [x0 + s, z0 + s], [x0, z0 + s]], holes: [], name })
const of = (ls: ReturnType<typeof placeLights>, kind: string) => ls.filter((l) => l.kind === kind)

test('a lamp every 24 m along a path, alternating sides, 0.8 m off its edge', () => {
  const ls = of(placeLights(base({ paths: [path([[0, 0], [100, 0]])] })), 'path')
  assert.deepEqual(ls.map((l) => Math.round(l.x)), [12, 36, 60, 84])
  assert.deepEqual(ls.map((l) => Math.sign(l.z)), [1, -1, 1, -1])
  for (const l of ls) assert.ok(Math.abs(Math.abs(l.z) - 2.8) < 1e-9)
})

test('no lamp in water, on blocked ground, or by a trunk', () => {
  const ls = of(
    placeLights(base({ paths: [path([[0, 0], [100, 0]])], water: [pond(30, -10, 12)], blocked: (x) => x > 70, trees: [12, 3.5, 0, 6] })),
    'path',
  )
  assert.deepEqual(ls.map((l) => Math.round(l.x)), [60])
})

test(`lamps keep ${MIN_GAP} m apart where paths run side by side`, () => {
  const ls = of(placeLights(base({ paths: [path([[0, 0], [100, 0]]), path([[0, 6], [100, 6]])] })), 'path')
  for (const a of ls) for (const b of ls) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= MIN_GAP)
})

test('a lamp never stands on any path', () => {
  const paths = [path([[0, 0], [100, 0]]), path([[36, -50], [36, 50]])]
  const ls = of(placeLights(base({ paths })), 'path')
  for (const l of ls) for (const p of paths) for (let k = 1; k < p.line.length; k++) assert.ok(segDist([l.x, l.z], p.line[k - 1]!, p.line[k]!) - p.width / 2 >= 0.3, `lamp at ${l.x}, ${l.z}`)
})

test('steps get a lamp at the top and the bottom only', () => {
  const ls = of(placeLights(base({ paths: [path([[0, 0], [0, 30]], 3, 'steps')] })), 'path')
  assert.equal(ls.length, 2)
  assert.deepEqual(ls.map((l) => Math.round(l.z)).sort((a, b) => a - b), [0, 30])
})

test('edge markers ring the canal, outside the water, 6 m apart', () => {
  const canal = pond(0, 0, 60, 'Canal Santa Lucía')
  const ls = of(placeLights(base({ water: [canal] })), 'edge')
  assert.equal(ls.length, 40)
  for (const l of ls) assert.ok(!inside([l.x, l.z], canal.ring))
})

test('lake markers only where a path runs by', () => {
  const ls = of(placeLights(base({ water: [pond(0, 0, 60, 'Lago Aceración')], paths: [path([[0, -3], [60, -3]], 2)] })), 'edge')
  assert.equal(ls.length, 10)
  for (const l of ls) assert.ok(l.z < 0)
})

test('string trees: only by the canal arrival, nearest first, at most 40', () => {
  const trees: number[] = []
  for (let k = 0; k < 50; k++) trees.push(-350 + k * 2, 674, 1, 6)
  trees.push(0, 0, 1, 6)
  const ls = of(placeLights(base({ trees, paths: [path([[-400, 670], [-220, 670]])] })), 'string')
  assert.equal(ls.length, CLUSTER.max)
  for (const l of ls) assert.ok(l.tree! < 50)
  const d = ls.map((l) => Math.hypot(l.x - CLUSTER.x, l.z - CLUSTER.z))
  assert.deepEqual(d, [...d].sort((a, b) => a - b))
})

test('uplights: the 3 nearest trees round each forecourt', () => {
  const trees = [12, 0, 1, 6, 14, 0, 1, 6, 16, 0, 1, 6, 18, 0, 1, 6, 100, 0, 1, 6]
  const ls = of(placeLights(base({ trees, forecourts: [{ x: 0, z: 0, radius: 10 }] })), 'up')
  assert.deepEqual(ls.map((l) => l.tree), [0, 1, 2])
})

test('the same park gives the same lights', () => {
  const i = base({ paths: [path([[0, 0], [300, 40]]), path([[10, -40], [80, 90]])], water: [pond(100, 10, 30, 'Canal Santa Lucía')] })
  assert.deepEqual(placeLights(i), placeLights(i))
})

test('the real park: about the real lamp count, a small string cluster, none in water', () => {
  const park = JSON.parse(readFileSync(new URL('./data/park.json', import.meta.url), 'utf8')) as ParkData
  const wet = (x: number, z: number) => park.water.some((w) => inside([x, z], w.ring))
  const ls = placeLights({ paths: park.paths, water: park.water, trees: park.trees, ground: () => 0, blocked: (x, z) => !inside([x, z], park.walk), forecourts: [] })
  const lamps = of(ls, 'path')
  // (inside the walkable ring only: ~800 at 24 m; the real park's ~1,500 also light roads and lots outside it)
  assert.ok(lamps.length >= 700 && lamps.length <= 1700, `${lamps.length} path lamps`)
  assert.ok(of(ls, 'edge').length >= 100, `${of(ls, 'edge').length} edge markers`)
  const strings = of(ls, 'string').length
  assert.ok(strings >= 10 && strings <= 40, `${strings} string trees`)
  for (const l of lamps) assert.ok(!wet(l.x, l.z))
})
```

- [ ] **Step 2: Run them and see them fail**

Run: `node --test src/pinata/prototype/parque/nightLights.test.ts`
Expected: FAIL, `Cannot find module '.../night/lights.ts'`.

- [ ] **Step 3: Write `lights.ts`**

```ts
// PROTOTYPE — the park's night lights, placed once at load from park.json (./noche.ts says what a light is): a white LED
// lamp every SPACING m along the paths, alternating sides (the real park has ~1,500); warm markers along Canal Santa
// Lucía, the Crisol basin and the lake where a path runs by; the string-lit trees at the canal's arrival (photos #8 and
// #9, docs/reference/places/fundidora/images/night); and the trees nearest each landmark forecourt, uplit. Nothing in
// water, on blocked ground (a landmark, the garden plot, off the walkable park), on a path or against a trunk.
// Deterministic and pure (node's tests load it).
import type { ParkPath, ParkWater } from '../data/types.ts'
import { inside, segDist } from '../geo.ts'
import type { XZ } from '../geo.ts'
import { COLOR, EDGE_H, EDGE_R, LAMP_H, LAMP_R, type ParkLight, nocheOn } from './noche.ts'

export interface PlaceInput {
  paths: readonly ParkPath[]
  water: readonly ParkWater[]
  /** x, z, kind, height a tree (park.trees) */
  trees: readonly number[]
  ground: (x: number, z: number) => number
  /** where nothing may stand: a landmark, the garden plot, off the walkable park */
  blocked: (x: number, z: number) => boolean
  /** the landmarks' forecourts, whose nearest trees are uplit */
  forecourts: readonly { x: number; z: number; radius: number }[]
}

export const SPACING = 24
export const MIN_GAP = 10
const SIDE_GAP = 0.8
const OFF_PATH = 0.3
const TRUNK_CLEAR = 1.2
const LAMP_KINDS: ReadonlySet<string> = new Set(['footway', 'pedestrian', 'service', 'steps'])
const EDGE_SPACING = 6
const EDGE_OUT = 0.6
/** the string-lit trees: within `radius` of the canal's arrival, `near` m from a path or its water, at most `max` */
export const CLUSTER = { x: -310, z: 670, radius: 90, near: 8, max: 40 }
/** the Crisol basin: the unnamed water near photo #9's spot */
const CRISOL = { x: -342, z: 673, reach: 120 }
const LAKE = 'Lago Aceración'
const CANAL = 'Canal Santa Lucía'
const LAKE_PATH = 4
const UP_PER = 3
const UP_REACH = 25

/** points in buckets of `cell` m: is any within r (≤ cell) of p */
class Near {
  private readonly cells = new Map<number, XZ[]>()
  constructor(private readonly cell: number) {}
  private key(i: number, j: number) {
    return i * 100003 + j
  }
  add(p: XZ) {
    const k = this.key(Math.floor(p[0] / this.cell), Math.floor(p[1] / this.cell))
    const list = this.cells.get(k)
    if (list) list.push(p)
    else this.cells.set(k, [p])
  }
  any(p: XZ, r: number) {
    const i0 = Math.floor(p[0] / this.cell)
    const j0 = Math.floor(p[1] / this.cell)
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) for (const q of this.cells.get(this.key(i, j)) ?? []) if (Math.hypot(q[0] - p[0], q[1] - p[1]) < r) return true
    return false
  }
}

/** every path's segments in buckets: how far p is from the nearest path's edge (< 0: on one) */
class Segs {
  private readonly list: { a: XZ; b: XZ; half: number }[] = []
  private readonly cells = new Map<number, number[]>()
  constructor(paths: readonly ParkPath[], private readonly cell = 16) {
    for (const p of paths)
      for (let k = 1; k < p.line.length; k++) {
        const s = { a: p.line[k - 1]!, b: p.line[k]!, half: p.width / 2 }
        const n = this.list.push(s) - 1
        const i0 = Math.floor((Math.min(s.a[0], s.b[0]) - s.half) / cell)
        const i1 = Math.floor((Math.max(s.a[0], s.b[0]) + s.half) / cell)
        const j0 = Math.floor((Math.min(s.a[1], s.b[1]) - s.half) / cell)
        const j1 = Math.floor((Math.max(s.a[1], s.b[1]) + s.half) / cell)
        for (let i = i0; i <= i1; i++)
          for (let j = j0; j <= j1; j++) {
            const key = i * 100003 + j
            const at = this.cells.get(key)
            if (at) at.push(n)
            else this.cells.set(key, [n])
          }
      }
  }
  edge(p: XZ, reach: number) {
    let best = Infinity
    const i0 = Math.floor((p[0] - reach) / this.cell)
    const i1 = Math.floor((p[0] + reach) / this.cell)
    const j0 = Math.floor((p[1] - reach) / this.cell)
    const j1 = Math.floor((p[1] + reach) / this.cell)
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++)
        for (const n of this.cells.get(i * 100003 + j) ?? []) {
          const s = this.list[n]!
          best = Math.min(best, segDist(p, s.a, s.b) - s.half)
        }
    return best
  }
}

const ringDist = (p: XZ, ring: readonly XZ[]) => {
  let d = Infinity
  for (let k = 0; k < ring.length; k++) d = Math.min(d, segDist(p, ring[k]!, ring[(k + 1) % ring.length]!))
  return d
}

const isCrisol = (w: ParkWater) => w.name === null && w.ring.some(([x, z]) => Math.hypot(x - CRISOL.x, z - CRISOL.z) < CRISOL.reach)

export function placeLights(i: PlaceInput): ParkLight[] {
  const trunks = new Near(4)
  for (let t = 0; t < i.trees.length / 4; t++) trunks.add([i.trees[t * 4]!, i.trees[t * 4 + 1]!])
  const wet = (x: number, z: number) => i.water.some((w) => inside([x, z], w.ring) && !w.holes.some((h) => inside([x, z], h)))
  const segs = new Segs(i.paths)
  const strings = stringTrees(i, segs)
  const taken = new Set(strings.map((l) => l.tree!))
  return [...pathLamps(i, trunks, wet, segs), ...edgeMarkers(i, trunks, wet, segs), ...strings, ...upTrees(i, taken)]
}

function pathLamps(i: PlaceInput, trunks: Near, wet: (x: number, z: number) => boolean, segs: Segs): ParkLight[] {
  const out: ParkLight[] = []
  const near = new Near(MIN_GAP)
  const put = (p: XZ) => {
    if (i.blocked(p[0], p[1]) || wet(p[0], p[1]) || trunks.any(p, TRUNK_CLEAR) || near.any(p, MIN_GAP) || segs.edge(p, 4) < OFF_PATH) return
    near.add(p)
    out.push({ kind: 'path', x: p[0], z: p[1], y: i.ground(p[0], p[1]), h: LAMP_H, radius: LAMP_R, color: COLOR.path, on: nocheOn(p[0], p[1]) })
  }
  // p + t along a→b, `off` to its left (side 1) or right (−1)
  const at = (a: XZ, b: XZ, t: number, off: number): XZ => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const ux = (b[0] - a[0]) / len
    const uz = (b[1] - a[1]) / len
    return [a[0] + ux * t - uz * off, a[1] + uz * t + ux * off]
  }
  for (const path of i.paths) {
    if (!LAMP_KINDS.has(path.kind) || path.line.length < 2) continue
    const off = path.width / 2 + SIDE_GAP
    const line = path.line
    if (path.kind === 'steps') {
      put(at(line[0]!, line[1]!, 0, off))
      const n = line.length
      put(at(line[n - 2]!, line[n - 1]!, Math.hypot(line[n - 1]![0] - line[n - 2]![0], line[n - 1]![1] - line[n - 2]![1]), off))
      continue
    }
    let side = 1
    let next = SPACING / 2
    let run = 0
    for (let k = 1; k < line.length; k++) {
      const a = line[k - 1]!
      const b = line[k]!
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      while (len && next <= run + len) {
        put(at(a, b, next - run, off * side))
        side = -side
        next += SPACING
      }
      run += len
    }
  }
  return out
}

function edgeMarkers(i: PlaceInput, trunks: Near, wet: (x: number, z: number) => boolean, segs: Segs): ParkLight[] {
  const out: ParkLight[] = []
  for (const w of i.water) {
    if (w.name !== CANAL && w.name !== LAKE && !isCrisol(w)) continue
    const ring = w.ring
    let next = EDGE_SPACING / 2
    let run = 0
    for (let k = 0; k < ring.length; k++) {
      const a = ring[k]!
      const b = ring[(k + 1) % ring.length]!
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      const ux = len ? (b[0] - a[0]) / len : 0
      const uz = len ? (b[1] - a[1]) / len : 0
      while (len && next <= run + len) {
        const t = next - run
        next += EDGE_SPACING
        const q: XZ = [a[0] + ux * t, a[1] + uz * t]
        // outward: whichever side is dry
        let p: XZ = [q[0] - uz * EDGE_OUT, q[1] + ux * EDGE_OUT]
        if (wet(p[0], p[1])) p = [q[0] + uz * EDGE_OUT, q[1] - ux * EDGE_OUT]
        if (wet(p[0], p[1]) || i.blocked(p[0], p[1]) || trunks.any(p, TRUNK_CLEAR) || segs.edge(p, 4) < OFF_PATH) continue
        if (w.name === LAKE && segs.edge(p, LAKE_PATH + 4) > LAKE_PATH) continue
        out.push({ kind: 'edge', x: p[0], z: p[1], y: i.ground(p[0], p[1]), h: EDGE_H, radius: EDGE_R, color: COLOR.edge, on: nocheOn(p[0], p[1]) })
      }
      run += len
    }
  }
  return out
}

function stringTrees(i: PlaceInput, segs: Segs): ParkLight[] {
  const shores = i.water.filter((w) => w.name === CANAL || isCrisol(w))
  const found: { t: number; d: number }[] = []
  for (let t = 0; t < i.trees.length / 4; t++) {
    const p: XZ = [i.trees[t * 4]!, i.trees[t * 4 + 1]!]
    const d = Math.hypot(p[0] - CLUSTER.x, p[1] - CLUSTER.z)
    if (d > CLUSTER.radius) continue
    if (segs.edge(p, CLUSTER.near + 4) <= CLUSTER.near || shores.some((w) => ringDist(p, w.ring) <= CLUSTER.near)) found.push({ t, d })
  }
  found.sort((a, b) => a.d - b.d || a.t - b.t)
  return found.slice(0, CLUSTER.max).map(({ t }) => {
    const x = i.trees[t * 4]!
    const z = i.trees[t * 4 + 1]!
    const h = i.trees[t * 4 + 3]!
    return { kind: 'string', x, z, y: i.ground(x, z), h: h * 0.6, radius: Math.max(2, h * 0.45), color: COLOR.string, on: nocheOn(x, z), tree: t }
  })
}

function upTrees(i: PlaceInput, taken: Set<number>): ParkLight[] {
  const out: ParkLight[] = []
  for (const f of i.forecourts) {
    const near: { t: number; d: number }[] = []
    for (let t = 0; t < i.trees.length / 4; t++) {
      if (taken.has(t)) continue
      const d = Math.hypot(i.trees[t * 4]! - f.x, i.trees[t * 4 + 1]! - f.z)
      if (d < f.radius + UP_REACH) near.push({ t, d })
    }
    near.sort((a, b) => a.d - b.d || a.t - b.t)
    for (const { t } of near.slice(0, UP_PER)) {
      taken.add(t)
      const x = i.trees[t * 4]!
      const z = i.trees[t * 4 + 1]!
      out.push({ kind: 'up', x, z, y: i.ground(x, z), h: 0.3, radius: 2, color: COLOR.up, on: nocheOn(x, z), tree: t })
    }
  }
  return out
}
```

- [ ] **Step 4: Run the tests and see them pass**

Run: `node --test src/pinata/prototype/parque/nightLights.test.ts`
Expected: PASS, 11 tests. If the real-park test is out of range (lamps, edge markers or string trees), print the counts and the reasons candidates were rejected (blocked / wet / trunk / gap / on a path). Then stop and report them: spacing and the ranges come from the real park (~1,500 lamps, photos #8 and #9), so changing them is the user's call.

- [ ] **Step 5: Commit**

```bash
git add src/pinata/prototype/parque/night/lights.ts src/pinata/prototype/parque/nightLights.test.ts
git commit -m "Park night: place the lamps, edge markers, string-lit and uplit trees from park.json

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: The night patch on every standard material

**Files:**
- Create: `src/pinata/prototype/parque/night/material.ts`
- Create: `src/pinata/prototype/parque/night/NocheFrame.tsx`
- Test: `src/pinata/prototype/parque/nightMaterial.test.ts`

**Interfaces:**
- Consumes: `CASCADE`, `COLOR`, `COLOR_STORY`, `LAMP_H`, `MAP_MAX`, `POOL`, `STRENGTH` from `./noche.ts`; `CIELO` from `../../cielo/uniforms.ts`.
- Produces (exact):
  ```ts
  const NOCHE: { uniforms: { uNocheMap; uNocheRect: {value: Vector4}; uNocheHeight; uNocheHRect: {value: Vector4}; uNocheMoon: {value: Vector3}; uNochePool: {value: Vector4[]}; uNocheK: {value: Vector4} } }
  function setNocheMap(texture: THREE.Texture, rect: { x0: number; z0: number; w: number; h: number }): void
  function setNocheHeight(texture: THREE.Texture, rect: { x0: number; z0: number; w: number; h: number }): void
  function clearNoche(): void
  function nocheFragment(src: string, rim: boolean): string | null
  function withNoche<M extends THREE.Material>(m: M): M      // flags: userData.noche (done), userData.nocheSkip (never), userData.nocheRim (moon rim)
  function catchAll(o: THREE.Object3D, trees: boolean, found: { light: THREE.DirectionalLight | null }): void
  function NocheFrame(): null                                // in NocheFrame.tsx
  ```

- [ ] **Step 1: Write the failing tests**

`src/pinata/prototype/parque/nightMaterial.test.ts`:
```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { catchAll, nocheFragment, withNoche } from './night/material.ts'

const src = 'uniform float uNight;\nvoid main() {\n#include <lights_fragment_end>\n}'

test('nocheFragment: adds the light after three lights, declaring only what is missing', () => {
  const f = nocheFragment(src, false)!
  assert.equal(f.match(/uniform float uNight;/g)!.length, 1)
  assert.equal(f.match(/uniform float uLook;/g)!.length, 1)
  assert.ok(f.indexOf('nocheLight(') > f.indexOf('#include <lights_fragment_end>'))
  assert.ok(!f.includes('#define NOCHE_RIM'))
  assert.ok(nocheFragment(src, true)!.includes('#define NOCHE_RIM'))
})

test("nocheFragment: fits three's own standard shader", () => {
  assert.ok(nocheFragment(THREE.ShaderLib.standard.fragmentShader, true))
})

test('nocheFragment: a shader without the anchor is left alone (null)', () => {
  assert.equal(nocheFragment('void main() { gl_FragColor = vec4(1.0); }', false), null)
})

test('withNoche: once only, never on a skipped material, and two different materials keep different programs', () => {
  const a = new THREE.MeshStandardMaterial()
  a.onBeforeCompile = (s) => void (s.fragmentShader += '// a')
  const b = new THREE.MeshStandardMaterial()
  b.onBeforeCompile = (s) => void (s.fragmentShader += '// b')
  withNoche(a)
  const once = a.onBeforeCompile
  withNoche(a)
  assert.equal(a.onBeforeCompile, once)
  withNoche(b)
  assert.notEqual(a.customProgramCacheKey(), b.customProgramCacheKey())
  const s = new THREE.MeshStandardMaterial()
  s.userData.nocheSkip = true
  const before = s.onBeforeCompile
  withNoche(s)
  assert.equal(s.onBeforeCompile, before)
})

test('withNoche: a shader that lost its anchor compiles as it was', () => {
  const m = withNoche(new THREE.MeshStandardMaterial())
  const shader = { fragmentShader: 'void main() {}', vertexShader: 'void main() {}', uniforms: {} } as unknown as THREE.WebGLProgramParametersWithUniforms
  m.onBeforeCompile(shader, {} as THREE.WebGLRenderer)
  assert.equal(shader.fragmentShader, 'void main() {}')
})

test('catchAll: patches nested meshes and material arrays, the rim only under trees, and finds the key light', () => {
  const scene = new THREE.Scene()
  const trees = new THREE.Group()
  trees.userData.perf = 'trees'
  const leaf = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial())
  trees.add(new THREE.Group().add(leaf))
  const two = new THREE.Mesh(new THREE.BufferGeometry(), [new THREE.MeshStandardMaterial(), new THREE.MeshBasicMaterial()])
  const sun = new THREE.DirectionalLight()
  sun.castShadow = true
  scene.add(trees, two, sun)
  const found = { light: null as THREE.DirectionalLight | null }
  catchAll(scene, false, found)
  const [std, basic] = two.material as THREE.Material[]
  assert.ok((leaf.material as THREE.Material).userData.noche && (leaf.material as THREE.Material).userData.nocheRim)
  assert.ok(std!.userData.noche && !std!.userData.nocheRim)
  assert.ok(!basic!.userData.noche)
  assert.equal(found.light, sun)
})
```

- [ ] **Step 2: Run them and see them fail**

Run: `node --test src/pinata/prototype/parque/nightMaterial.test.ts`
Expected: FAIL, `Cannot find module '.../night/material.ts'`.

- [ ] **Step 3: Write `material.ts`**

```ts
// PROTOTYPE — the park's night light on any MeshStandardMaterial (spec: docs/superpowers/specs/
// 2026-10-11-park-night-lighting-design.md): NOCHE, a module-level uniform object (like ../../cielo/uniforms.ts CIELO),
// and withNoche(material), which adds after three's lights the painted light (the light map, ./noche.ts paintLights)
// less the real pool's share (./LightPool.tsx), and, on a material flagged userData.nocheRim (the trees), a cool moon
// rim. The world position and normal come from three's own viewMatrix and vViewPosition, so it's right for any camera
// (the portraits' too). A shader without three's lights_fragment_end is left as it is. catchAll walks a scene and puts
// the patch on every standard material it hasn't seen (./NocheFrame.tsx runs it twice a second).
import * as THREE from 'three'
import { CIELO } from '../../cielo/uniforms.ts'
import { CASCADE, COLOR, COLOR_STORY, LAMP_H, MAP_MAX, POOL, STRENGTH } from './noche.ts'

const tex = (data: Uint8Array | Float32Array, format: THREE.PixelFormat, type: THREE.TextureDataType) => {
  const t = new THREE.DataTexture(data, 1, 1, format, type)
  t.needsUpdate = true
  return t
}
const BLANK = tex(new Uint8Array(4), THREE.RGBAFormat, THREE.UnsignedByteType)
const FLAT = tex(new Float32Array(1), THREE.RedFormat, THREE.FloatType)

export const NOCHE = {
  uniforms: {
    uNocheMap: { value: BLANK as THREE.Texture },
    uNocheRect: { value: new THREE.Vector4(0, 0, 1, 1) },
    uNocheHeight: { value: FLAT as THREE.Texture },
    uNocheHRect: { value: new THREE.Vector4(-1e5, -1e5, 2e5, 2e5) },
    /** toward the key light (the moon at night), world */
    uNocheMoon: { value: new THREE.Vector3(0, 1, 0) },
    /** the real pool: x, z, radius, weight (./LightPool.tsx) */
    uNochePool: { value: Array.from({ length: POOL }, () => new THREE.Vector4()) },
    /** each channel's strength: path, edge, up, string */
    uNocheK: { value: new THREE.Vector4(STRENGTH.path, STRENGTH.edge, STRENGTH.up, STRENGTH.string) },
  },
}

type Rect = { x0: number; z0: number; w: number; h: number }
export function setNocheMap(texture: THREE.Texture, r: Rect) {
  NOCHE.uniforms.uNocheMap.value = texture
  NOCHE.uniforms.uNocheRect.value.set(r.x0, r.z0, r.w, r.h)
}
export function setNocheHeight(texture: THREE.Texture, r: Rect) {
  NOCHE.uniforms.uNocheHeight.value = texture
  NOCHE.uniforms.uNocheHRect.value.set(r.x0, r.z0, r.w, r.h)
}
export function clearNoche() {
  setNocheMap(BLANK, { x0: 0, z0: 0, w: 1, h: 1 })
  setNocheHeight(FLAT, { x0: -1e5, z0: -1e5, w: 2e5, h: 2e5 })
  for (const p of NOCHE.uniforms.uNochePool.value) p.set(0, 0, 0, 0)
  NOCHE.uniforms.uNocheK.value.set(STRENGTH.path, STRENGTH.edge, STRENGTH.up, STRENGTH.string)
}

/** a colour as GLSL, in three's working (linear) space, as THREE.Color holds it */
const vec3 = (hex: number, k = 1) => {
  const c = new THREE.Color(hex)
  return `vec3(${(c.r * k).toFixed(4)}, ${(c.g * k).toFixed(4)}, ${(c.b * k).toFixed(4)})`
}
const f = (x: number) => x.toFixed(4)

/** ./noche.ts in GLSL, line for line: nocheOn, pool; then nocheLight(world position, world normal) → radiance */
const NOCHE_GLSL = /* glsl */ `
uniform sampler2D uNocheMap;
uniform vec4 uNocheRect;
uniform sampler2D uNocheHeight;
uniform vec4 uNocheHRect;
uniform vec3 uNocheMoon;
uniform vec4 uNochePool[${POOL}];
uniform vec4 uNocheK;
float nocheOn(vec2 xz) { return ${f(CASCADE.start)} + ${f(CASCADE.span)} * min(1.0, distance(xz, vec2(${f(CASCADE.x)}, ${f(CASCADE.z)})) / ${f(CASCADE.reach)}); }
float nochePool(float d, float h, float r) {
  float r3 = max(length(vec2(d, h)), 1e-3);
  float R = length(vec2(r, h));
  float x = clamp(1.0 - pow(r3 / R, 4.0), 0.0, 1.0);
  float x0 = 1.0 - pow(h / R, 4.0);
  return x * x * (h / r3) / (r3 * r3) * h * h / (x0 * x0);
}
vec3 nocheLight(vec3 w, vec3 n) {
  vec2 uv = (w.xz - uNocheRect.xy) / uNocheRect.zw;
  if (uNight <= 0.0 || uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec3(0.0);
  vec4 m = texture2D(uNocheMap, uv) * ${f(MAP_MAX)};
  float white = m.r;
  for (int i = 0; i < ${POOL}; i++) {
    vec4 p = uNochePool[i];
    if (p.w > 0.0) white -= p.w * nochePool(distance(w.xz, p.xy), ${f(LAMP_H)}, p.z);
  }
  float y = max(0.0, w.y - textureLod(uNocheHeight, (w.xz - uNocheHRect.xy) / uNocheHRect.zw, 0.0).r);
  float low = clamp(1.0 - y / ${f(2 * LAMP_H)}, 0.25, 1.0);
  float down = clamp(0.5 - 0.5 * n.y, 0.0, 1.0);
  float upFade = clamp(1.0 - y / 12.0, 0.0, 1.0);
  float on = nocheOn(w.xz);
  float gate = smoothstep(on, on + 0.04, uNight);
  vec3 cool = mix(${vec3(COLOR.path)}, ${vec3(COLOR_STORY.path)}, uLook);
  vec3 light = white * low * uNocheK.x * cool
    + m.g * low * uNocheK.y * ${vec3(COLOR.edge)}
    + m.b * down * upFade * uNocheK.z * ${vec3(COLOR.up)}
    + m.a * uNocheK.w * ${vec3(COLOR.string)};
  // (white can dip below 0 by a lamp's foot while its real light is pooled: ./noche.ts handedWhite; only the total is clamped)
  return max(light, vec3(0.0)) * gate * mix(1.0, 0.75, uLook);
}
`

const ANCHOR = '#include <lights_fragment_end>'
const APPLY = /* glsl */ `
{
  mat3 nocheR = transpose(mat3(viewMatrix));
  vec3 nocheW = nocheR * (-vViewPosition - viewMatrix[3].xyz);
  vec3 nocheN = normalize(nocheR * normal);
  reflectedLight.directDiffuse += diffuseColor.rgb * nocheLight(nocheW, nocheN);
  #ifdef NOCHE_RIM
    float nocheFres = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.0);
    float nocheBack = 0.4 + 0.6 * max(0.0, dot(nocheN, uNocheMoon));
    reflectedLight.directDiffuse += mix(diffuseColor.rgb, vec3(1.0), 0.5) * uNight * nocheFres * nocheBack * mix(${vec3(0x9fb4ff, 0.35)}, ${vec3(0xc8d4ff, 0.22)}, uLook);
  #endif
}
`

/** the fragment shader with the night light added after three's lights (and the rim, if asked), or null if it has no
 * lights_fragment_end to add it after; declares uNight / uLook only where the shader doesn't already */
export function nocheFragment(src: string, rim: boolean): string | null {
  if (!src.includes(ANCHOR) || !src.includes('void main()')) return null
  const decl = ['uNight', 'uLook']
    .filter((u) => !new RegExp(`uniform\\s+float\\s+${u}\\b`).test(src))
    .map((u) => `uniform float ${u};`)
    .join('\n')
  return src.replace('void main()', `${rim ? '#define NOCHE_RIM\n' : ''}${decl}\n${NOCHE_GLSL}\nvoid main()`).replace(ANCHOR, `${ANCHOR}\n${APPLY}`)
}

/** the night patch on a standard material (see above); idempotent; never on one flagged userData.nocheSkip */
export function withNoche<M extends THREE.Material>(m: M): M {
  if (m.userData.noche || m.userData.nocheSkip) return m
  m.userData.noche = true
  const rim = !!m.userData.nocheRim
  // a material with no key of its own is keyed by its onBeforeCompile's text: keep the original's, or every patched
  // material would share our wrapper's text and so one program
  const plain = m.customProgramCacheKey === THREE.Material.prototype.customProgramCacheKey
  const prior = plain ? m.onBeforeCompile.toString() : null
  const key = m.customProgramCacheKey.bind(m)
  const base = m.onBeforeCompile.bind(m)
  m.onBeforeCompile = (shader, renderer) => {
    base(shader, renderer)
    if (!shader.fragmentShader) return
    const out = nocheFragment(shader.fragmentShader, rim)
    if (!out) {
      if (import.meta.env?.DEV) console.warn(`withNoche: no ${ANCHOR} in ${m.type} "${m.name}"; drawn without the night light`)
      return
    }
    Object.assign(shader.uniforms, NOCHE.uniforms, { uNight: CIELO.uniforms.uNight, uLook: CIELO.uniforms.uLook })
    shader.fragmentShader = out
  }
  m.customProgramCacheKey = () => `${prior ?? key()}-noche${rim ? '-rim' : ''}`
  m.needsUpdate = true
  return m
}

/** walks o: the night patch on every standard material not yet seen (with the rim under a `perf: 'trees'` group), and
 * the first shadow-casting directional light into `found` */
export function catchAll(o: THREE.Object3D, trees: boolean, found: { light: THREE.DirectionalLight | null }) {
  const inTrees = trees || o.userData.perf === 'trees'
  if (!found.light && (o as THREE.DirectionalLight).isDirectionalLight && o.castShadow) found.light = o as THREE.DirectionalLight
  const mat = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined
  if (mat)
    for (const m of Array.isArray(mat) ? mat : [mat])
      if ((m as THREE.MeshStandardMaterial).isMeshStandardMaterial && !m.userData.noche) {
        if (inTrees) m.userData.nocheRim = true
        withNoche(m)
      }
  for (const c of o.children) catchAll(c, inTrees, found)
}
```

Note `import.meta.env?.DEV`: node has no `import.meta.env`, and the optional chain keeps the test from throwing.

- [ ] **Step 4: Run the tests and see them pass**

Run: `node --test src/pinata/prototype/parque/nightMaterial.test.ts`
Expected: PASS, 6 tests.

- [ ] **Step 5: Write `NocheFrame.tsx`**

```tsx
// PROTOTYPE — keeps the park's night light (./material.ts) on whatever is drawn: twice a second it walks the scene and
// puts the patch on every standard material it hasn't seen (a piñata that just arrived, a landmark that just loaded),
// the trees' with the moon rim; and every frame it points the rim at the key light (the scene's shadow-casting
// directional light: the sun by day, the moon by night, as ../sun.tsx finds it).
import { useFrame, useThree } from '@react-three/fiber'
import { useRef } from 'react'
import type * as THREE from 'three'
import { NOCHE, catchAll } from './material'

export function NocheFrame() {
  const scene = useThree((st) => st.scene)
  const st = useRef({ t: 1, found: { light: null as THREE.DirectionalLight | null } })
  useFrame((_, dt) => {
    const s = st.current
    s.t += dt
    if (s.t > 0.5) {
      s.t = 0
      s.found.light = null
      catchAll(scene, false, s.found)
    }
    const l = s.found.light
    if (l) NOCHE.uniforms.uNocheMoon.value.subVectors(l.position, l.target.position).normalize()
  })
  return null
}
```

- [ ] **Step 6: Typecheck**

Run: `pnpm exec tsc --noEmit -p . 2>&1 | grep -E "parque/night|nightMaterial" ; echo done`
Expected: only `done`, with no errors in the new files. Run it bare, without `timeout`, which isn't installed on this Mac.

- [ ] **Step 7: Commit**

```bash
git add src/pinata/prototype/parque/night/material.ts src/pinata/prototype/parque/night/NocheFrame.tsx src/pinata/prototype/parque/nightMaterial.test.ts
git commit -m "Park night: the night-light patch for standard materials, and the scene catcher

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: The moon rim in the park

**Files:**
- Modify: `src/pinata/prototype/parque/Park.tsx` (the `<Canvas>` in `Scene`, near `<ParkSun …/>`, around line 326)

**Interfaces:**
- Consumes: `NocheFrame` from `./night/NocheFrame`.
- Produces: nothing new; every standard material in the park is patched, trees with the rim.

- [ ] **Step 1: Take the noon baseline first**

Before mounting anything, open `http://localhost:3003/prototype/parque?bench=1` in the browser pane, let it finish, and read its results table with `get_page_text`. Save fps, p95 ms, triangles and draw calls for each phase in `$TMPDIR/park-night-baseline.txt`. Task 10 compares against these numbers.

- [ ] **Step 2: Mount the frame**

In `Park.tsx` add `import { NocheFrame } from './night/NocheFrame'` beside the other `./` imports. In `Scene`'s `<Canvas>`, right after `<ParkSun uniforms={leaf.uniforms} map={ground} />`, add:
```tsx
        <NocheFrame />
```

- [ ] **Step 3: Check it in the browser at night, both looks**

Open `http://localhost:3003/prototype/parque?time=22` with `preview_start` (`{url}`) and wait for "Cargando el parque…" to finish (~40 s). Then:
- `read_console_messages` with `onlyErrors: true`: no shader compile errors and no `withNoche:` warnings. If there's a warning, the named material's shader lost the anchor. Report it; don't patch other sessions' files.
- Press `F` (fly) and `p` (hide perf), drag up a little, screenshot. Crowns should show a cool edge against the sky, not black blobs.
- Press `N` (storybook), screenshot.
- Open `http://localhost:3003/prototype/parque?time=12`, fly, screenshot. Noon must look the same as before the change (the rim is × `uNight`).

- [ ] **Step 4: Commit (your hunk only)**

```bash
git diff src/pinata/prototype/parque/Park.tsx > /tmp/park-night-4.patch
# edit /tmp/park-night-4.patch down to the NocheFrame import and the <NocheFrame /> line
git apply --cached /tmp/park-night-4.patch
git commit -m "Park night: moon rim on every tree crown

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: The string-lights round on the arboles stage

**Files:**
- Create: `src/pinata/prototype/parque/night/bulbs.ts`
- Create: `src/pinata/prototype/parque/night/useBulbScale.ts`
- Create: `src/pinata/prototype/parque/night/StageNight.tsx`
- Modify: `src/routes/prototype.arboles.tsx` (`validateSearch`, the component call)
- Modify: `src/pinata/prototype/arboles/Arboles.tsx` (props, lights, `to()`, HUD)
- Test: `src/pinata/prototype/parque/nightBulbs.test.ts`

**Interfaces:**
- Consumes: `isTiled` from `../treePaper.ts`; `CIELO` from `../../cielo/uniforms.ts`; `paintLights`, `COLOR`, `nocheOn`, `ParkLight` from `./noche.ts`; `NOCHE`, `setNocheMap`, `clearNoche` from `./material`; `NocheFrame`.
- Produces (exact):
  ```ts
  type BulbKey = 'A' | 'B' | 'C'
  interface BulbLook { name: string; blurb: string; perM2: number; size: number; colors: number[]; sprite: 'bulb' | 'lantern'; glow: number }
  const BULB_LOOKS: Record<BulbKey, BulbLook>
  interface Bulbs { positions: Float32Array; colors: Float32Array; count: number }
  function sampleBulbs(meshes: readonly { geometry: THREE.BufferGeometry; material: THREE.Material }[], look: BulbLook, seed: number): Bulbs
  function mergeBulbs(parts: readonly Bulbs[]): Bulbs
  function bulbPoints(b: Bulbs, look: BulbLook, on: Float32Array): THREE.Points   // material: ShaderMaterial with uniforms uSize, uScale
  function useBulbScale(points: THREE.Points | null): void
  function StageNight(props: { trees: { kind: TreeKind; built: TreeBuilt }[]; spots: Record<TreeKind, [number, number]>; look: BulbKey }): JSX.Element
  ```

- [ ] **Step 1: Write the failing tests**

`src/pinata/prototype/parque/nightBulbs.test.ts`:
```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { BULB_LOOKS, mergeBulbs, sampleBulbs } from './night/bulbs.ts'

const crown = () => ({ geometry: new THREE.SphereGeometry(3, 48, 24).translate(0, 5, 0), material: new THREE.MeshStandardMaterial() })
const trunk = () => {
  const material = new THREE.MeshStandardMaterial()
  material.customProgramCacheKey = () => 'paper-tiles-trunk'
  return { geometry: new THREE.CylinderGeometry(0.3, 0.3, 2, 8).translate(0, 1, 0), material }
}

test('sampleBulbs: on the crown surface only, never on the tile-mosaic wood', () => {
  const b = sampleBulbs([trunk(), crown()], BULB_LOOKS.A, 1)
  for (let i = 0; i < b.count; i++) {
    const p = new THREE.Vector3().fromArray(b.positions, i * 3)
    assert.ok(Math.abs(p.distanceTo(new THREE.Vector3(0, 5, 0)) - 3) < 0.1, `bulb ${i} at ${p.toArray()}`)
  }
})

test('sampleBulbs: about perM2 bulbs a square metre of crown', () => {
  const b = sampleBulbs([crown()], BULB_LOOKS.B, 1)
  const want = 4 * Math.PI * 9 * BULB_LOOKS.B.perM2
  assert.ok(Math.abs(b.count - want) / want < 0.05, `${b.count} vs ${want}`)
})

test('sampleBulbs: the same seed, the same bulbs; another seed, others', () => {
  const a = sampleBulbs([crown()], BULB_LOOKS.C, 3)
  assert.deepEqual(a.positions, sampleBulbs([crown()], BULB_LOOKS.C, 3).positions)
  assert.notDeepEqual(a.positions, sampleBulbs([crown()], BULB_LOOKS.C, 4).positions)
})

test('mergeBulbs: keeps every bulb in order', () => {
  const a = sampleBulbs([crown()], BULB_LOOKS.C, 1)
  const b = sampleBulbs([crown()], BULB_LOOKS.C, 2)
  const m = mergeBulbs([a, b])
  assert.equal(m.count, a.count + b.count)
  assert.deepEqual(Array.from(m.positions.slice(a.count * 3, a.count * 3 + 3)), Array.from(b.positions.slice(0, 3)))
})
```

- [ ] **Step 2: Run them and see them fail**

Run: `node --test src/pinata/prototype/parque/nightBulbs.test.ts`
Expected: FAIL, `Cannot find module '.../night/bulbs.ts'`.

- [ ] **Step 3: Write `bulbs.ts`**

```ts
// PROTOTYPE — string lights in a tree's crown (the Santa Lucía arrival's trees, photos #8 and #9 in
// docs/reference/places/fundidora/images/night): bulbs scattered over the crown's outer surface (not the tile-mosaic
// wood), area-weighted, seeded, drawn as one Points layer of screen-sized sprites (depth-tested, so the crepe and the
// impostors hide the ones behind them), each switching on with the cascade (its `on`). Three looks for the round on
// /prototype/arboles?time=22&lights=A|B|C; the pick becomes the park's.
import * as THREE from 'three'
import { CIELO } from '../../cielo/uniforms.ts'
import { isTiled } from '../treePaper.ts'

export type BulbKey = 'A' | 'B' | 'C'
export interface BulbLook {
  name: string
  blurb: string
  /** bulbs a square metre of the crown's outer surface */
  perM2: number
  /** a bulb's size (m) */
  size: number
  colors: number[]
  sprite: 'bulb' | 'lantern'
  /** the crown's own warm glow (the light map's A channel strength) */
  glow: number
}

export const BULB_LOOKS: Record<BulbKey, BulbLook> = {
  A: { name: 'Foquitos', blurb: 'warm-white bulbs all through the crown, like the Santa Lucía plaza (photos #8, #9)', perM2: 2.5, size: 0.09, colors: [0xffd9a0, 0xffe6bf, 0xffc98a], sprite: 'bulb', glow: 0.35 },
  B: { name: 'Farolitos', blurb: 'fewer, larger folded paper lanterns in the piñata palette', perM2: 0.6, size: 0.22, colors: [0xff5fa2, 0xffc23d, 0x3ec7c2, 0xff7a3d, 0x9b6bff], sprite: 'lantern', glow: 0.25 },
  C: { name: 'Copa encendida', blurb: 'fewer, bigger bulbs, and the crepe glowing warm from inside', perM2: 0.9, size: 0.14, colors: [0xffd29a], sprite: 'bulb', glow: 0.9 },
}

const MAX_PER_TREE = 600
/** a triangle counts as the crown's outside when its middle is this far out (0–1 of the crown's half-size) */
const OUTER = 0.65

export interface Bulbs {
  positions: Float32Array
  colors: Float32Array
  count: number
}

const lcg = (seed: number) => {
  let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
}

export function sampleBulbs(meshes: readonly { geometry: THREE.BufferGeometry; material: THREE.Material }[], look: BulbLook, seed: number): Bulbs {
  const tris: number[] = []
  const box = new THREE.Box3()
  for (const m of meshes) {
    if (isTiled(m.material)) continue
    const g = m.geometry
    const pos = g.attributes.position as THREE.BufferAttribute
    const idx = g.index
    const n = idx ? idx.count : pos.count
    for (let k = 0; k < n; k++) {
      const v = idx ? idx.getX(k) : k
      tris.push(pos.getX(v), pos.getY(v), pos.getZ(v))
    }
    g.computeBoundingBox()
    box.union(g.boundingBox!)
  }
  const c = box.getCenter(new THREE.Vector3())
  const half = box.getSize(new THREE.Vector3()).multiplyScalar(0.5).max(new THREE.Vector3(1e-3, 1e-3, 1e-3))
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const d = new THREE.Vector3()
  const T = tris.length / 9
  const cum = new Float64Array(T)
  let total = 0
  for (let t = 0; t < T; t++) {
    a.fromArray(tris, t * 9)
    b.fromArray(tris, t * 9 + 3)
    d.fromArray(tris, t * 9 + 6)
    const mid = a.clone().add(b).add(d).divideScalar(3).sub(c).divide(half)
    const area = b.clone().sub(a).cross(d.clone().sub(a)).length() / 2
    if (mid.length() >= OUTER) total += area
    cum[t] = total
  }
  const count = Math.min(MAX_PER_TREE, Math.round(total * look.perM2))
  const rand = lcg(seed)
  const positions = new Float32Array(count * 3)
  const colors = new Float32Array(count * 3)
  const col = new THREE.Color()
  for (let i = 0; i < count; i++) {
    const r = rand() * total
    let lo = 0
    let hi = T - 1
    while (lo < hi) {
      const m = (lo + hi) >> 1
      if (cum[m]! < r) lo = m + 1
      else hi = m
    }
    a.fromArray(tris, lo * 9)
    b.fromArray(tris, lo * 9 + 3)
    d.fromArray(tris, lo * 9 + 6)
    const s = Math.sqrt(rand())
    const u = rand()
    const p = a.multiplyScalar(1 - s).add(b.multiplyScalar(s * (1 - u))).add(d.multiplyScalar(s * u))
    p.toArray(positions, i * 3)
    col.set(look.colors[Math.floor(rand() * look.colors.length)]!).toArray(colors, i * 3)
  }
  return { positions, colors, count }
}

export function mergeBulbs(parts: readonly Bulbs[]): Bulbs {
  const count = parts.reduce((n, p) => n + p.count, 0)
  const positions = new Float32Array(count * 3)
  const colors = new Float32Array(count * 3)
  let at = 0
  for (const p of parts) {
    positions.set(p.positions.subarray(0, p.count * 3), at * 3)
    colors.set(p.colors.subarray(0, p.count * 3), at * 3)
    at += p.count
  }
  return { positions, colors, count }
}

const VERTEX = /* glsl */ `
uniform float uSize;
uniform float uScale;
uniform float uNight;
attribute float aOn;
varying vec3 vBulb;
varying float vLit;
#include <fog_pars_vertex>
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  vLit = smoothstep(aOn, aOn + 0.04, uNight);
  vBulb = color;
  gl_PointSize = clamp(uSize * uScale / -mvPosition.z, 1.5, 48.0) * step(0.001, vLit);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`
const FRAGMENT = /* glsl */ `
varying vec3 vBulb;
varying float vLit;
#include <fog_pars_fragment>
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  #ifdef LANTERN
    // a folded paper lantern: a barrel, its pleats, dark caps top and bottom
    if (abs(q.x) > 0.62 - 0.18 * q.y * q.y || abs(q.y) > 0.82) discard;
    float pleat = 0.75 + 0.25 * smoothstep(0.0, 0.25, abs(fract(q.x * 2.5) - 0.5));
    vec3 c = mix(vBulb * pleat * 1.6, vec3(0.06), step(0.7, abs(q.y)));
  #else
    float r = length(q);
    if (r > 1.0) discard;
    vec3 c = vBulb * mix(2.4, 1.0, smoothstep(0.0, 1.0, r));
  #endif
  gl_FragColor = vec4(c * vLit, 1.0);
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`

/** the bulbs as one Points layer; `on` a bulb (its light's cascade point); uScale is kept by useBulbScale */
export function bulbPoints(b: Bulbs, look: BulbLook, on: Float32Array): THREE.Points {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(b.positions.subarray(0, b.count * 3), 3))
  g.setAttribute('color', new THREE.BufferAttribute(b.colors.subarray(0, b.count * 3), 3))
  g.setAttribute('aOn', new THREE.BufferAttribute(on, 1))
  g.computeBoundingSphere()
  const m = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uSize: { value: look.size }, uScale: { value: 800 } }]),
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    vertexColors: true,
    fog: true,
    defines: look.sprite === 'lantern' ? { LANTERN: '' } : {},
  })
  // the sky's own (merge clones, so after it)
  m.uniforms.uNight = CIELO.uniforms.uNight
  const p = new THREE.Points(g, m)
  p.raycast = () => {}
  p.userData.perf = 'night'
  return p
}
```

- [ ] **Step 4: Run the tests and see them pass**

Run: `node --test src/pinata/prototype/parque/nightBulbs.test.ts`
Expected: PASS, 4 tests.

- [ ] **Step 5: Write `useBulbScale.ts` and `StageNight.tsx`**

`src/pinata/prototype/parque/night/useBulbScale.ts`:
```ts
// PROTOTYPE — a bulb layer's (./bulbs.ts) pixels per metre at 1 m: the canvas's height in device pixels over the
// camera's view height at 1 m, so a bulb's size stays in metres as the canvas or the field of view changes.
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'

export function useBulbScale(points: THREE.Points | null) {
  const gl = useThree((st) => st.gl)
  useFrame(({ camera }) => {
    if (!points) return
    const fov = (camera as THREE.PerspectiveCamera).fov ?? 45
    const m = points.material as THREE.ShaderMaterial
    m.uniforms.uScale!.value = gl.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2))
  })
}
```

`src/pinata/prototype/parque/night/StageNight.tsx`:
```tsx
// PROTOTYPE — the arboles stage at night (/prototype/arboles?time=22&lights=A|B|C): each tree's bulbs in the chosen look
// (./bulbs.ts), and the stage's own light map (./noche.ts paintLights over a 40 × 30 m grid) with each tree's crown
// glow (A) and an uplight at its foot (B), so a look is judged with the moon rim and the uplight, as the park will draw it.
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { HEIGHT, type TreeBuilt, type TreeKind } from '../../arboles/types'
import { BULB_LOOKS, type BulbKey, bulbPoints, mergeBulbs, sampleBulbs } from './bulbs'
import { NOCHE, clearNoche, setNocheMap } from './material'
import { COLOR, type ParkLight, nocheOn, paintLights } from './noche'
import { useBulbScale } from './useBulbScale'

export function StageNight({ trees, spots, look }: { trees: { kind: TreeKind; built: TreeBuilt }[]; spots: Record<TreeKind, [number, number]>; look: BulbKey }) {
  const L = BULB_LOOKS[look]
  const points = useMemo(() => {
    const parts = trees.map((t, k) => {
      const b = sampleBulbs(t.built.meshes, L, 7 + k)
      const [x, z] = spots[t.kind]
      for (let i = 0; i < b.count; i++) {
        b.positions[i * 3]! += x
        b.positions[i * 3 + 2]! += z
      }
      return b
    })
    const all = mergeBulbs(parts)
    const on = new Float32Array(all.count)
    for (let i = 0; i < all.count; i++) on[i] = nocheOn(all.positions[i * 3]!, all.positions[i * 3 + 2]!)
    return bulbPoints(all, L, on)
  }, [trees, spots, L])
  useEffect(() => () => (points.geometry.dispose(), (points.material as THREE.Material).dispose()), [points])
  useEffect(() => {
    const grid = { x0: -20, z0: -15, cell: 0.5, w: 80, h: 60 }
    const lights: ParkLight[] = trees.flatMap((t): ParkLight[] => {
      const [x, z] = spots[t.kind]
      const H = HEIGHT[t.kind]
      return [
        { kind: 'string', x, z, y: 0, h: H * 0.6, radius: Math.max(2, H * 0.45), color: COLOR.string, on: nocheOn(x, z) },
        { kind: 'up', x, z, y: 0, h: 0.3, radius: 2, color: COLOR.up, on: nocheOn(x, z) },
      ]
    })
    const tex = new THREE.DataTexture(paintLights(lights, grid), grid.w, grid.h)
    tex.magFilter = tex.minFilter = THREE.LinearFilter
    tex.needsUpdate = true
    setNocheMap(tex, { x0: grid.x0, z0: grid.z0, w: grid.w * grid.cell, h: grid.h * grid.cell })
    NOCHE.uniforms.uNocheK.value.w = L.glow
    return () => {
      clearNoche()
      tex.dispose()
    }
  }, [trees, spots, L])
  useBulbScale(points)
  return <primitive object={points} />
}
```

- [ ] **Step 6: Wire the stage's search parameters**

In `src/routes/prototype.arboles.tsx`, extend `validateSearch`'s object with:
```ts
time: z.coerce.number().min(0).max(24).optional().catch(undefined),
lights: z.enum(['A', 'B', 'C']).optional().catch(undefined),
night: z.enum(['photo', 'storybook']).optional().catch(undefined),
```
Pass them through:
```tsx
const { variant, pieces, action, time, lights, night } = Route.useSearch()
return <Arboles variant={variant} pieces={pieces} action={action} time={time} lights={lights} night={night} />
```
Add to the file's header comment: `· ?time=22 the stage at that hour (Cielo's sky) · ?lights=A|B|C the night string-light looks · ?night=storybook`.

In `src/pinata/prototype/arboles/Arboles.tsx`:
- imports:
  ```ts
  import { Cielo } from '../cielo/Cielo'
  import { useDayClock } from '../cielo/clock'
  import type { NightLook } from '../cielo/uniforms'
  import { BULB_LOOKS, type BulbKey } from '../parque/night/bulbs'
  import { NocheFrame } from '../parque/night/NocheFrame'
  import { StageNight } from '../parque/night/StageNight'
  ```
- a module constant: `const STAGE = { pos: new THREE.Vector3(0, 0, 0) }`. Import `* as THREE from 'three'` if the file doesn't already.
- the signature: `export function Arboles({ variant, pieces = false, action = 'alive', time, lights, night }: { variant: VariantKey; pieces?: boolean; action?: Action; time?: number; lights?: BulbKey; night?: NightLook })`, and inside, `const clock = useDayClock(time ?? 12)`.
- `to` keeps the night parameters: `search: { variant: v, action: a, pieces, time, lights, night }`.
- in the `<Canvas>`, replace `<Lights shadows />` with
  ```tsx
  {time === undefined ? <Lights shadows /> : <Cielo follow={STAGE} time={clock} look={night ?? 'photo'} />}
  <NocheFrame />
  {lights && loaded && <StageNight trees={loaded.trees} spots={SPOT} look={lights} />}
  ```
- in the HUD under the blurb `<p>`:
  ```tsx
  {lights && <p>Night lights {lights} · {BULB_LOOKS[lights].name}: {BULB_LOOKS[lights].blurb}</p>}
  ```

- [ ] **Step 7: Typecheck and look at the three looks**

Run: `pnpm exec tsc --noEmit -p . 2>&1 | grep -E "parque/night|arboles" ; echo done`. Expected: only `done`.

With the browser pane, open each of these, wait for the four trees, and screenshot. Check the console for errors each time.
- `http://localhost:3003/prototype/arboles?variant=A&time=22&lights=A`
- `http://localhost:3003/prototype/arboles?variant=A&time=22&lights=B`
- `http://localhost:3003/prototype/arboles?variant=A&time=22&lights=C`
- `http://localhost:3003/prototype/arboles?variant=A&time=22&lights=A&night=storybook`

Each should show bulbs in all four crowns, a warm glow on the crepe and the ground under them, warm uplit trunks, and a moon rim on the crowns. If the bulbs don't show, check that `uNight` is > 0.32 at 22:00 (`window.__cielo.hours`), and that the `Points` is in the scene (`read_page` won't show it; use `javascript_tool` on the canvas's `__r3f`).

- [ ] **Step 8: Commit (your hunks only in the route and `Arboles.tsx`, if either has other edits)**

```bash
git add src/pinata/prototype/parque/night/bulbs.ts src/pinata/prototype/parque/night/useBulbScale.ts src/pinata/prototype/parque/night/StageNight.tsx src/pinata/prototype/parque/nightBulbs.test.ts
git diff --stat src/routes/prototype.arboles.tsx src/pinata/prototype/arboles/Arboles.tsx   # both clean before this task? then git add them; else patch hunks
git add src/routes/prototype.arboles.tsx src/pinata/prototype/arboles/Arboles.tsx
git commit -m "Arboles at night: three string-light looks (?time=22&lights=A|B|C) with the stage's own light map

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 9: STOP. The user picks.**

Send the user the four full links from Step 7 and the screenshots: one line a look, plus the storybook link. Wait for their pick. When they answer:
- Record it in memory (`pinata-park-night-status.md`: the pick and any notes).
- "Go with X" means delete the other looks: keep only the picked entry in `BULB_LOOKS`, rename the record to `BULB_LOOK: BulbLook` (one constant), and remove `BulbKey`. Make the stage's `?lights=` a boolean (`lights=1`: `z.coerce.boolean()` in the route, `lights?: boolean` in `Arboles`). Then drop `StageNight`'s `look` prop and use `BULB_LOOK` in it, and show `BULB_LOOK.name` in the HUD line. Salvage any element the user liked from the others into it first. Rerun `nightBulbs.test.ts` with its `BULB_LOOKS.X` references changed to `BULB_LOOK`. Commit: `Arboles at night: go with <name>`.
- If the user asks for changes instead, iterate here; Task 9 needs the final look.

---

### Task 6: Lamps in the park

**Files:**
- Create: `src/pinata/prototype/parque/night/useParkNight.ts`
- Create: `src/pinata/prototype/parque/night/Lamps.tsx`
- Modify: `src/pinata/prototype/parque/Park.tsx` (in `Scene`: the lights before the zones memo; lamp circles in the zones' obstacles and in `trunks`; mount `<Lamps>`)

**Interfaces:**
- Consumes: `placeLights` (Task 2); `ParkLight`, `LAMP_H`, `EDGE_H`, `COLOR` (Task 1); `CIELO`.
- Produces:
  ```ts
  function useParkLights(o: { park: ParkData; ground: GroundMap; height: Height; landmarks: readonly ParkLandmark[] }): ParkLight[]
  function lampCircles(lights: readonly ParkLight[]): Circle[]           // { x, z, r }
  function Lamps(props: { lights: readonly ParkLight[] }): JSX.Element
  ```

- [ ] **Step 1: Write `useParkNight.ts` (placement part)**

```ts
// PROTOTYPE — the park's night lights in the park (./lights.ts placeLights, fed the park's own ground, landmarks and
// garden plot), the lamps as solid circles for the walkers, and (useParkLightMap) the light map painted from them and
// handed to every material (./material.ts).
import { useMemo } from 'react'
import { inPlot } from '../../jardin/terrain'
import type { Circle } from '../../mundo/collide'
import type { ParkData } from '../data/types'
import type { GroundMap } from '../groundMap'
import type { Height } from '../height'
import type { ParkLandmark } from '../load'
import { placeLights } from './lights'
import type { ParkLight } from './noche'

/** the landmarks whose forecourt trees are uplit */
const UPLIT = new Set(['horno3', 'naveLewis'])

export function useParkLights({ park, ground, height, landmarks }: { park: ParkData; ground: GroundMap; height: Height; landmarks: readonly ParkLandmark[] }): ParkLight[] {
  return useMemo(() => {
    const t0 = performance.now()
    const lights = placeLights({
      paths: park.paths,
      water: park.water,
      trees: park.trees,
      ground: height,
      blocked: (x, z) => !ground.walkable(x, z) || inPlot(x, z) || landmarks.some((l) => l.covers(x, z)),
      forecourts: landmarks.filter((l) => UPLIT.has(l.id)).flatMap((l) => l.zones.map((zn) => ({ x: zn.centre[0], z: zn.centre[1], radius: zn.radius }))),
    })
    if (import.meta.env.DEV) {
      const n = (k: string) => lights.filter((l) => l.kind === k).length
      console.info(`park night: ${n('path')} lamps, ${n('edge')} edge markers, ${n('string')} string trees, ${n('up')} uplit, placed in ${Math.round(performance.now() - t0)} ms`)
    }
    return lights
  }, [park, ground, height, landmarks])
}

/** the lamps' posts as solid circles (a path lamp's post, an edge marker's) */
export const lampCircles = (lights: readonly ParkLight[]): Circle[] =>
  lights.filter((l) => l.kind === 'path' || l.kind === 'edge').map((l) => ({ x: l.x, z: l.z, r: l.kind === 'path' ? 0.12 : 0.1 }))
```

- [ ] **Step 2: Write `Lamps.tsx`**

```tsx
// PROTOTYPE — the park's lamps (./lights.ts `path` and `edge`): within NEAR m of the camera, a slim dark-steel post with a
// matte white globe (a path lamp) or a short post with a warm cap (an edge marker), four InstancedMeshes refilled as the
// camera moves REFILL m; everywhere, a halo a light (one Points draw, a few px, into the fog), so the paths sparkle from
// the sky. The globes and caps light with the cascade (each its `on`), flickering as they come on.
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { CIELO } from '../../cielo/uniforms'
import { COLOR, EDGE_H, LAMP_H, type ParkLight } from './noche'

const NEAR = 250
const REFILL = 20

/** a globe or cap: its emissive × its light's cascade, with a flicker while it comes on */
function glowMaterial(color: number) {
  const m = new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.9, emissive: color })
  m.userData.nocheSkip = true
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = CIELO.uniforms.uNight
    shader.uniforms.uClock = CIELO.uniforms.uClock
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float aOn;\nvarying float vOn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOn = aOn;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNight;\nuniform float uClock;\nvarying float vOn;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float lampG = smoothstep(vOn, vOn + 0.04, uNight);
        float lampF = lampG < 0.999 ? step(0.35, fract(sin(dot(vec2(vOn * 97.0, floor(uClock * 15.0)), vec2(12.9898, 78.233))) * 43758.5453)) : 1.0;
        totalEmissiveRadiance *= 1.6 * lampG * lampF;`,
      )
  }
  m.customProgramCacheKey = () => 'parque-night-glow'
  return m
}

const HALO_V = /* glsl */ `
uniform float uNight;
attribute float aOn;
varying vec3 vHalo;
varying float vLit;
#include <fog_pars_vertex>
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  vLit = smoothstep(aOn, aOn + 0.04, uNight);
  vHalo = color;
  gl_PointSize = mix(5.0, 2.0, smoothstep(50.0, 1500.0, -mvPosition.z)) * step(0.001, vLit);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`
const HALO_F = /* glsl */ `
varying vec3 vHalo;
varying float vLit;
#include <fog_pars_fragment>
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float a = exp(-4.0 * dot(q, q)) * vLit;
  gl_FragColor = vec4(vHalo * 1.5 * a, a);
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`

function buildLamps(lights: readonly ParkLight[]) {
  const path = lights.filter((l) => l.kind === 'path')
  const edge = lights.filter((l) => l.kind === 'edge')
  const steel = new THREE.MeshStandardMaterial({ color: '#2e2b29', roughness: 0.6, metalness: 0.2 })
  const sets = [
    { list: path, geo: new THREE.CylinderGeometry(0.06, 0.09, LAMP_H, 6).translate(0, LAMP_H / 2, 0), mat: steel },
    { list: path, geo: new THREE.SphereGeometry(0.28, 8, 6).translate(0, LAMP_H + 0.1, 0), mat: glowMaterial(COLOR.path) },
    { list: edge, geo: new THREE.CylinderGeometry(0.06, 0.07, EDGE_H, 6).translate(0, EDGE_H / 2, 0), mat: steel },
    { list: edge, geo: new THREE.SphereGeometry(0.1, 6, 4).translate(0, EDGE_H + 0.05, 0), mat: glowMaterial(COLOR.edge) },
  ].map((s) => {
    const cap = Math.max(1, s.list.length)
    const on = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1)
    s.geo.setAttribute('aOn', on)
    const mesh = new THREE.InstancedMesh(s.geo, s.mat, cap)
    mesh.count = 0
    mesh.frustumCulled = false
    mesh.castShadow = s.mat === steel
    mesh.raycast = () => {}
    return { ...s, mesh, on }
  })
  // the halos: every light, all the time
  const all = [...path, ...edge]
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(all.flatMap((l) => [l.x, l.y + (l.kind === 'path' ? LAMP_H + 0.1 : EDGE_H + 0.05), l.z]), 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(all.flatMap((l) => new THREE.Color(l.color).toArray()), 3))
  g.setAttribute('aOn', new THREE.Float32BufferAttribute(all.map((l) => l.on), 1))
  g.computeBoundingSphere()
  const hm = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog]), vertexShader: HALO_V, fragmentShader: HALO_F, vertexColors: true, fog: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
  hm.uniforms.uNight = CIELO.uniforms.uNight
  const halos = new THREE.Points(g, hm)
  halos.raycast = () => {}
  const group = new THREE.Group()
  group.userData.perf = 'night'
  group.add(halos, ...sets.map((s) => s.mesh))
  const m = new THREE.Matrix4()
  return {
    group,
    refill(x: number, z: number) {
      for (const s of sets) {
        let k = 0
        for (const l of s.list) {
          if (Math.hypot(l.x - x, l.z - z) > NEAR) continue
          s.mesh.setMatrixAt(k, m.makeTranslation(l.x, l.y, l.z))
          s.on.setX(k, l.on)
          k++
        }
        s.mesh.count = k
        s.mesh.instanceMatrix.needsUpdate = true
        s.on.needsUpdate = true
      }
    },
    dispose() {
      for (const s of sets) (s.geo.dispose(), s.mat.dispose(), s.mesh.dispose())
      g.dispose()
      hm.dispose()
    },
  }
}

export function Lamps({ lights }: { lights: readonly ParkLight[] }) {
  const camera = useThree((st) => st.camera)
  const built = useMemo(() => buildLamps(lights), [lights])
  useEffect(() => () => built.dispose(), [built])
  const at = useRef(new THREE.Vector3(Infinity, 0, 0))
  useFrame(() => {
    if (camera.position.distanceTo(at.current) < REFILL) return
    at.current.copy(camera.position)
    built.refill(camera.position.x, camera.position.z)
  })
  return <primitive object={built.group} />
}
```

- [ ] **Step 3: Wire it into `Park.tsx`'s `Scene`**

1. Imports:
   ```ts
   import { Trunks } from '../mundo/collide'
   import { Lamps } from './night/Lamps'
   import { lampCircles, useParkLights } from './night/useParkNight'
   ```
   Also import `trunkCircles` from `./trunks` if it isn't already.
2. Before the zones `useMemo` (the one that starts `const circles = trunkCircles(park)`, around line 176), and after `height`, `ground` and `landmarks` are defined, add the following. If one of them is only defined after the zones memo, move the zones memo down rather than the other way round.
   ```ts
   // the night's lights (./night): lamps along the paths, markers at the water, string-lit and uplit trees
   const night = useParkLights({ park, ground, height, landmarks })
   const lamps = useMemo(() => lampCircles(night), [night])
   ```
3. In that zones memo, change `const circles = trunkCircles(park)` to `const circles = [...trunkCircles(park), ...lamps]`, and add `lamps` to its dependency list.
4. Replace `const trunks = useMemo(() => trunksOf(park), [park])` with
   ```ts
   const trunks = useMemo(() => new Trunks([...trunkCircles(park), ...lamps]), [park, lamps])
   ```
   Remove the `trunksOf` import if nothing else uses it.
5. In the `<Canvas>`, after `<NocheFrame />`: `<Lamps lights={night} />`.

- [ ] **Step 4: Check it in the browser**

Open `http://localhost:3003/prototype/parque?time=22`, wait for the load, then:
- `read_console_messages` with pattern `park night:` should show about 900–1,700 lamps, 100+ edge markers, 10–40 string trees and 6 uplit, placed in under 300 ms. If edge markers are 0, `ground.walkable` rejects points 0.6 m from the shore: raise `EDGE_OUT` in `lights.ts` to 1.2 m, rerun `nightLights.test.ts`, and say so in the commit message.
- Walk a path (W): posts and globes along it, globes glowing, no post on the path itself, and the gardener stops against a post rather than walking through it.
- Fly (F): halos dot every path, fading into the fog. Screenshot.
- `?time=12`: no halos, globes unlit.
- Run the walk test: `node scripts/parque/walk.mjs http://localhost:3003`. It must still pass.

- [ ] **Step 5: Commit (your hunks only in `Park.tsx`)**

```bash
git add src/pinata/prototype/parque/night/useParkNight.ts src/pinata/prototype/parque/night/Lamps.tsx
git diff src/pinata/prototype/parque/Park.tsx > /tmp/park-night-6.patch   # cut down to this task's hunks
git apply --cached /tmp/park-night-6.patch
git commit -m "Park night: ~1,300 path lamps and the water's edge markers, with halos from afar; posts are solid

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: The light map in the park

**Files:**
- Modify: `src/pinata/prototype/parque/night/useParkNight.ts` (add `useParkLightMap`)
- Modify: `src/pinata/prototype/parque/Park.tsx` (call it in `Scene`)

**Interfaces:**
- Consumes: `paintLights` (Task 1); `setNocheMap`, `setNocheHeight`, `clearNoche` (Task 3); `GroundMap.textures.height` and `GroundMap.hgrid` (existing: `groundMaterial.ts` reads both).
- Produces: `function useParkLightMap(lights: readonly ParkLight[], rect: Rect, ground: GroundMap): void`

- [ ] **Step 1: Add the hook**

Append to `useParkNight.ts`. Add `useEffect` to the `react` import, plus `import * as THREE from 'three'`, `import type { Rect } from '../geo'`, `import { clearNoche, setNocheHeight, setNocheMap } from './material'` and `import { paintLights } from './noche'`.
```ts
/** the light map: every light painted at 2 m a texel over the ground map's rectangle (RGBA8, no mips), and the ground's
 * height texture for "how high over the ground" (both handed to every material through NOCHE) */
export function useParkLightMap(lights: readonly ParkLight[], rect: Rect, ground: GroundMap) {
  useEffect(() => {
    const cell = 2
    const grid = { x0: rect.x0, z0: rect.z0, cell, w: Math.ceil((rect.x1 - rect.x0) / cell), h: Math.ceil((rect.z1 - rect.z0) / cell) }
    const t0 = performance.now()
    const tex = new THREE.DataTexture(paintLights(lights, grid), grid.w, grid.h, THREE.RGBAFormat, THREE.UnsignedByteType)
    tex.magFilter = tex.minFilter = THREE.LinearFilter
    tex.generateMipmaps = false
    tex.needsUpdate = true
    setNocheMap(tex, { x0: grid.x0, z0: grid.z0, w: grid.w * cell, h: grid.h * cell })
    const g = ground.hgrid
    setNocheHeight(ground.textures.height, { x0: g.x0, z0: g.z0, w: g.w * g.cell, h: g.h * g.cell })
    if (import.meta.env.DEV) console.info(`park night: light map ${grid.w}×${grid.h} painted in ${Math.round(performance.now() - t0)} ms`)
    return () => {
      clearNoche()
      tex.dispose()
    }
  }, [lights, rect, ground])
}
```
If `ground.textures` or `ground.hgrid` isn't public in `groundMap.ts`, read how `groundMaterial.ts` reaches them (around line 480: `map.textures`, `map.hgrid`) and use the same access. Don't change `groundMap.ts`.

- [ ] **Step 2: Call it in `Scene`**

Right after `const night = useParkLights(…)`:
```ts
useParkLightMap(night, park.map, ground)
```

- [ ] **Step 3: Check it in the browser**

At `http://localhost:3003/prototype/parque?time=22`:
- The console shows `park night: light map …` in under 150 ms.
- Walk a path: white pools on the path and lawn under each lamp. The gardener and a piñata (`&fauna=1`) are lit as they pass under. Trees by a lamp are lit low on the trunk and faintly in the crown.
- Fly to the Santa Lucía arrival (about 300 m W and 670 m S of the plot; the `Where` line shows metres from Horno 3): warm markers along the canal's edges.
- `T` (dusk) from 18:00: pools switch on from the canal arrival outward over the dusk, not all at once.
- `?time=12`: identical to before. Compare a screenshot with Task 4's noon screenshot.
- `N`: storybook is softer and warmer.
- `read_console_messages`: no errors.

Screenshot the walk at a lamp and the fly-over.

- [ ] **Step 4: Commit (your hunks only in `Park.tsx`)**

```bash
git add src/pinata/prototype/parque/night/useParkNight.ts
git diff src/pinata/prototype/parque/Park.tsx > /tmp/park-night-7.patch   # cut down to this task's hunk
git apply --cached /tmp/park-night-7.patch
git commit -m "Park night: the light map: lamp pools, warm edges and the cascade on the ground, grass, trees and piñatas

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: The real light pool (desktop)

**Files:**
- Create: `src/pinata/prototype/parque/night/pool.ts`
- Create: `src/pinata/prototype/parque/night/LightPool.tsx`
- Modify: `src/pinata/prototype/parque/Park.tsx` (mount, desktop only)
- Test: `src/pinata/prototype/parque/nightPool.test.ts`

**Interfaces:**
- Consumes: `NOCHE` (Task 3); `pointIntensity`, `pointDistance`, `nocheGate`, `STRENGTH`, `COLOR`, `COLOR_STORY`, `LAMP_H`, `LAMP_R`, `POOL` (Task 1).
- Produces:
  ```ts
  function nearestLamps(lamps: readonly { x: number; z: number }[], x: number, z: number, reach: number, n: number): number[]
  interface Slot { lamp: number; want: number; weight: number }
  function assignSlots(slots: Slot[], near: readonly number[]): void
  function stepSlot(s: Slot, dt: number, fade: number): void
  function LightPool(props: { lights: readonly ParkLight[]; focus: { pos: THREE.Vector3 } }): JSX.Element
  ```

- [ ] **Step 1: Write the failing tests**

`src/pinata/prototype/parque/nightPool.test.ts`:
```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type Slot, assignSlots, nearestLamps, stepSlot } from './night/pool.ts'

const fresh = (n = 3): Slot[] => Array.from({ length: n }, () => ({ lamp: -1, want: -1, weight: 0 }))

test('nearestLamps: within reach, nearest first, at most n', () => {
  const lamps = [{ x: 10, z: 0 }, { x: 2, z: 0 }, { x: 50, z: 0 }, { x: 5, z: 0 }]
  assert.deepEqual(nearestLamps(lamps, 0, 0, 30, 2), [1, 3])
})

test('a lamp joining fades in over the fade time', () => {
  const s = fresh(1)
  assignSlots(s, [7])
  stepSlot(s[0]!, 0.1, 0.5)
  assert.equal(s[0]!.lamp, 7)
  for (let k = 0; k < 4; k++) stepSlot(s[0]!, 0.1, 0.5)
  assert.ok(s[0]!.weight > 0.75 && s[0]!.weight <= 1)
})

test('a lamp leaving fades out before its slot takes another', () => {
  const s = fresh(1)
  assignSlots(s, [7])
  for (let k = 0; k < 10; k++) stepSlot(s[0]!, 0.1, 0.5)
  assignSlots(s, [9])
  stepSlot(s[0]!, 0.1, 0.5)
  assert.equal(s[0]!.lamp, 7)
  for (let k = 0; k < 10; k++) stepSlot(s[0]!, 0.1, 0.5)
  assert.equal(s[0]!.lamp, 9)
})

test('a lamp still near keeps its slot; weights never jump', () => {
  const s = fresh(3)
  assignSlots(s, [1, 2])
  for (let k = 0; k < 10; k++) for (const x of s) stepSlot(x, 0.1, 0.5)
  const was = s.map((x) => x.lamp)
  assignSlots(s, [2, 1, 3])
  assert.deepEqual(s.map((x) => x.lamp).slice(0, 2), was.slice(0, 2))
  for (let k = 0; k < 20; k++)
    for (const x of s) {
      const w = x.weight
      stepSlot(x, 0.05, 0.5)
      assert.ok(Math.abs(x.weight - w) <= 0.05 / 0.5 + 1e-9)
    }
})
```

- [ ] **Step 2: Run them and see them fail**

Run: `node --test src/pinata/prototype/parque/nightPool.test.ts`
Expected: FAIL, `Cannot find module '.../night/pool.ts'`.

- [ ] **Step 3: Write `pool.ts`**

```ts
// PROTOTYPE — the real light pool's slots (./LightPool.tsx), pure: which lamps are nearest, and each slot's lamp and
// weight. A lamp still near keeps its slot; a new one takes a free slot; a slot changes lamp only once its light has
// faded to nothing, so no light ever jumps (the shaders take each weight off that lamp's painted pool, ./material.ts).
export interface Slot {
  /** the lamp it lights now (−1: none) */
  lamp: number
  /** the lamp it should light (−1: none) */
  want: number
  weight: number
}

export function nearestLamps(lamps: readonly { x: number; z: number }[], x: number, z: number, reach: number, n: number): number[] {
  const near: { k: number; d: number }[] = []
  for (let k = 0; k < lamps.length; k++) {
    const d = Math.hypot(lamps[k]!.x - x, lamps[k]!.z - z)
    if (d < reach) near.push({ k, d })
  }
  near.sort((a, b) => a.d - b.d || a.k - b.k)
  return near.slice(0, n).map((p) => p.k)
}

export function assignSlots(slots: Slot[], near: readonly number[]) {
  for (const s of slots) s.want = near.includes(s.lamp) ? s.lamp : -1
  for (const l of near) {
    if (slots.some((s) => s.want === l)) continue
    const free = slots.find((s) => s.want === -1 && (s.lamp === -1 || !near.includes(s.lamp)))
    if (free) free.want = l
  }
}

export function stepSlot(s: Slot, dt: number, fade: number) {
  const target = s.lamp >= 0 && s.want === s.lamp ? 1 : 0
  s.weight = target > s.weight ? Math.min(1, s.weight + dt / fade) : Math.max(0, s.weight - dt / fade)
  if (s.weight === 0 && s.want !== s.lamp) s.lamp = s.want
}
```

- [ ] **Step 4: Run the tests and see them pass**

Run: `node --test src/pinata/prototype/parque/nightPool.test.ts`
Expected: PASS, 4 tests.

- [ ] **Step 5: Write `LightPool.tsx`**

```tsx
// PROTOTYPE — the real light pool (desktop): POOL PointLights, always mounted (so the shaders' light count never changes
// and nothing recompiles), given to the path lamps nearest the gardener within REACH m (./pool.ts). A lamp joining
// fades its light in over FADE s, one leaving fades out; NOCHE.uNochePool tells the shaders each pooled lamp's weight,
// and they take exactly that share of its painted pool away (./noche.ts pool and pointIntensity are three's own
// falloff), so painted + real stays the same and nothing pops.
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { CIELO } from '../../cielo/uniforms'
import { NOCHE } from './material'
import { COLOR, COLOR_STORY, LAMP_H, LAMP_R, POOL, type ParkLight, STRENGTH, nocheGate, pointDistance, pointIntensity } from './noche'
import { type Slot, assignSlots, nearestLamps, stepSlot } from './pool'

const REACH = 30
const FADE = 0.5
const PICK = 0.2

export function LightPool({ lights, focus }: { lights: readonly ParkLight[]; focus: { pos: THREE.Vector3 } }) {
  const lamps = useMemo(() => lights.filter((l) => l.kind === 'path'), [lights])
  const refs = useRef<(THREE.PointLight | null)[]>([])
  const slots = useRef<Slot[]>(Array.from({ length: POOL }, () => ({ lamp: -1, want: -1, weight: 0 })))
  const t = useRef(PICK)
  const cool = useMemo(() => new THREE.Color(COLOR.path), [])
  const story = useMemo(() => new THREE.Color(COLOR_STORY.path), [])
  useFrame((_, dt) => {
    const night = CIELO.uniforms.uNight.value
    const look = CIELO.uniforms.uLook.value
    t.current += dt
    if (t.current >= PICK) {
      t.current = 0
      assignSlots(slots.current, night > 0 ? nearestLamps(lamps, focus.pos.x, focus.pos.z, REACH, POOL) : [])
    }
    for (let i = 0; i < POOL; i++) {
      const s = slots.current[i]!
      stepSlot(s, Math.min(dt, 0.1), FADE)
      const L = refs.current[i]
      const u = NOCHE.uniforms.uNochePool.value[i]!
      if (!L) continue
      if (s.lamp < 0 || s.weight === 0) {
        L.intensity = 0
        u.w = 0
        continue
      }
      const l = lamps[s.lamp]!
      const k = STRENGTH.path * nocheGate(night, l.on) * (1 - 0.25 * look)
      L.position.set(l.x, l.y + l.h, l.z)
      L.intensity = pointIntensity(k, l.h, l.radius) * s.weight
      L.color.copy(cool).lerp(story, look)
      u.set(l.x, l.z, l.radius, s.weight)
    }
  })
  return (
    <group userData={{ perf: 'night' }}>
      {Array.from({ length: POOL }, (_, i) => (
        <pointLight key={i} ref={(r) => void (refs.current[i] = r)} intensity={0} distance={pointDistance(LAMP_H, LAMP_R)} decay={2} castShadow={false} />
      ))}
    </group>
  )
}
```

- [ ] **Step 6: Mount it in `Scene`, desktop only**

In `Park.tsx`: `import { LightPool } from './night/LightPool'` and `import { isPhone } from '../jardin/quality'` (if not imported already). After `<Lamps lights={night} />`:
```tsx
        {!isPhone() && <LightPool lights={night} focus={gardener} />}
```

- [ ] **Step 7: Check the hand-over in motion**

- At `http://localhost:3003/prototype/parque?time=22`, walk along a lit path for 30 s at pace 1 and then at 4× (pace slider). Under each lamp the gardener's clothes and the crepe show real direction (lit from above). The pool on the ground must not brighten or dim as each lamp joins or leaves. Compare with `window.__parkNight = { pool: false }` (add the toggle first, below).
- Add the dev toggle: in `LightPool`'s `useFrame`, at the top: `if (import.meta.env.DEV && (window as { __parkNight?: { pool?: boolean } }).__parkNight?.pool === false) { for (const L of refs.current) if (L) L.intensity = 0; for (const u of NOCHE.uniforms.uNochePool.value) u.w = 0; return }`.
- Motion run: `OUT=$TMPDIR/night-motion node scripts/parque/motion.mjs http://localhost:3003 --time=22 --views=canal --motions=drift,orbit`. Look at the contact sheets for pools popping between frames.
- Phone check: `resize_window` preset `mobile`, reload. There's no pool, and the painted pools still show. Reset with preset `desktop`.

- [ ] **Step 8: Commit (your hunks only in `Park.tsx`)**

```bash
git add src/pinata/prototype/parque/night/pool.ts src/pinata/prototype/parque/night/LightPool.tsx src/pinata/prototype/parque/nightPool.test.ts
git diff src/pinata/prototype/parque/Park.tsx > /tmp/park-night-8.patch   # cut down to this task's hunks
git apply --cached /tmp/park-night-8.patch
git commit -m "Park night: six real lights near the gardener (desktop), handed over from the painted pools without a pop

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: String-lit trees in the park

**Files:**
- Create: `src/pinata/prototype/parque/night/StringBulbs.tsx`
- Modify: `src/pinata/prototype/parque/impostorTrees.tsx` (an `onKinds` prop, called where `setSet(st)` is, around line 238)
- Modify: `src/pinata/prototype/parque/trees.tsx` (`Trees` passes `onKinds` to `ImpostorTrees`)
- Modify: `src/pinata/prototype/parque/Park.tsx` (`World` takes and passes `onKinds`; `Scene` keeps the kinds and mounts `<StringBulbs>`)

**Interfaces:**
- Consumes: `BULB_LOOK`, `sampleBulbs`, `mergeBulbs`, `bulbPoints` (Task 5, after the pick: the single picked look); `useBulbScale`; `placeTrees` from `../treePlace`; `KindLevels` from `../treeLevels`; `ParkLight` (Task 1).
- Produces: `function StringBulbs(props: { lights: readonly ParkLight[]; park: ParkData; height: Height; kinds: KindLevels[] | null }): JSX.Element | null`

- [ ] **Step 1: Carry the built kinds out**

In `impostorTrees.tsx`, add `onKinds?: (kinds: KindLevels[]) => void` to `ImpostorTrees`'s props, keep it in a ref like `casters`, and right after `setSet(st)` add `kindsRef.current?.(st.kinds)`. In `trees.tsx` `Trees`, add the same optional prop and pass it to `<ImpostorTrees … onKinds={onKinds} />`. `MeshTrees` doesn't get it, so `?lod=meshes` shows no bulbs. Add a line saying so to the `Trees` doc comment. In `Park.tsx`, add `onKinds` to `World`'s props and pass it to `<Trees>`. In `Scene`, add `const [kinds, setKinds] = useState<KindLevels[] | null>(null)` and pass `onKinds={setKinds}` to `<World>`.

- [ ] **Step 2: Write `StringBulbs.tsx`**

```tsx
// PROTOTYPE — the picked string lights (./bulbs.ts BULB_LOOK) on the park's string-lit trees (./lights.ts: the trees at
// the Santa Lucía arrival): each tree's bulbs sampled on its own kind's full garden tree (seeded by the tree, so no two
// match), carried to where the tree stands (treePlace.ts, the same matrix the full trees and impostors use), all in one
// Points layer drawn at every distance, depth-tested against full trees and impostors alike. Their crowns' warm glow is
// the light map's A channel (./useParkNight.ts).
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { ParkData } from '../data/types'
import type { Height } from '../height'
import type { KindLevels } from '../treeLevels'
import { placeTrees } from '../treePlace'
import { BULB_LOOK, type Bulbs, bulbPoints, mergeBulbs, sampleBulbs } from './bulbs'
import { NOCHE } from './material'
import type { ParkLight } from './noche'
import { useBulbScale } from './useBulbScale'

export function StringBulbs({ lights, park, height, kinds }: { lights: readonly ParkLight[]; park: ParkData; height: Height; kinds: KindLevels[] | null }) {
  const points = useMemo(() => {
    const strings = lights.filter((l) => l.kind === 'string' && l.tree !== undefined)
    if (!kinds || !strings.length) return null
    const placed = placeTrees(park, height, kinds)
    const parts: Bulbs[] = []
    const on: number[] = []
    const m = new THREE.Matrix4()
    const v = new THREE.Vector3()
    for (const l of strings) {
      const t = l.tree!
      const b = sampleBulbs(kinds[placed.kind[t]!]!.levels[0], BULB_LOOK, 101 + t)
      m.fromArray(placed.mats, t * 16)
      for (let i = 0; i < b.count; i++) {
        v.fromArray(b.positions, i * 3).applyMatrix4(m).toArray(b.positions, i * 3)
        on.push(l.on)
      }
      parts.push(b)
    }
    return bulbPoints(mergeBulbs(parts), BULB_LOOK, Float32Array.from(on))
  }, [lights, park, height, kinds])
  useEffect(() => {
    NOCHE.uniforms.uNocheK.value.w = BULB_LOOK.glow
    return () => void (points && (points.geometry.dispose(), (points.material as THREE.Material).dispose()))
  }, [points])
  useBulbScale(points)
  return points ? <primitive object={points} /> : null
}
```

- [ ] **Step 3: Mount it**

In `Scene`'s `<Canvas>`, after `<Lamps …/>`: `<StringBulbs lights={night} park={park} height={height} kinds={kinds} />`.

- [ ] **Step 4: Check it against the photos**

At `http://localhost:3003/prototype/parque?time=22`, fly to the canal's arrival (−310, 670), then:
- From the plaza steps (photo #8's spot, (−286, 668)), looking NE toward the trees, screenshot.
- From the basin (photo #9's spot, (−342, 673)), looking across the water, screenshot.
- From 400 m up, screenshot. The cluster should read as one warm glow, the bulbs as sparkle.
- Walk in: bulbs sit on the crowns at the hand-over from impostor to full tree, without jumping. Only ~20–40 trees have bulbs.
- The uplit trees at Horno 3's and Nave Lewis's forecourts: warm trunks, crown undersides lit.

Put each screenshot beside its photo for the user (`docs/reference/places/fundidora/images/night/commons-noche-8.jpg`, `-9.jpg`).

- [ ] **Step 5: Commit (your hunks only in the three shared files)**

```bash
git add src/pinata/prototype/parque/night/StringBulbs.tsx
for f in impostorTrees trees Park; do git diff src/pinata/prototype/parque/$f.tsx > /tmp/park-night-9-$f.patch; done
# cut each patch down to this task's hunks, then:
for f in impostorTrees trees Park; do git apply --cached /tmp/park-night-9-$f.patch; done
git commit -m "Park night: string-lit trees at the Santa Lucía arrival, in the picked look

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: Perf, the bench at night, and the user's review

**Files:**
- Modify: `src/pinata/prototype/parque/Park.tsx` (line ~133: `time={bench ? 12 : time}`)
- Modify: `docs/superpowers/specs/2026-10-11-park-night-lighting-design.md` (the results)

- [ ] **Step 1: Let the bench run at night**

In `Park.tsx` change `time={bench ? 12 : time}` to `time={time}`. The route's default is still 12, so `?bench=1` alone still runs at noon. Update the comment above it (`?bench=1 always runs at noon`) to `?bench=1 runs at noon unless ?time= says otherwise`.

- [ ] **Step 2: Measure before and after**

In the browser pane, run `http://localhost:3003/prototype/parque?bench=1` (noon) and `http://localhost:3003/prototype/parque?bench=1&time=22` (night), and read each results table with `get_page_text`. Compare both with the baseline Task 4 saved in `$TMPDIR/park-night-baseline.txt`. Record fps, p95 ms, triangles and draw calls for walk and fly-over, noon and night, in a small table. **Pass:** night ≤ baseline + 1 ms p95 on desktop, and noon ≤ baseline + 0.3 ms (at noon the patch returns early). If it fails, find the cost with the perf panel (P): its `night` row has the lamps, halos, bulbs and pool. Turn off `__parkNight = { pool: false }` to see the pool's share. Report the numbers to the user before cutting anything.

- [ ] **Step 3: Run every test and the typecheck**

```bash
pnpm test:fauna
pnpm exec tsc --noEmit -p .
node scripts/parque/walk.mjs http://localhost:3003
```
Expected: all tests pass (the 5 new files among them), no type errors in files this plan touched, and the walk passes.

- [ ] **Step 4: Write the results into the spec and commit**

Append a `## Results (date)` section to the spec: the bench table, the light counts from the console, the picked bulb look, and anything left open (water reflections, §7). Commit the spec and your `Park.tsx` hunk:
```bash
git add docs/superpowers/specs/2026-10-11-park-night-lighting-design.md
git diff src/pinata/prototype/parque/Park.tsx > /tmp/park-night-10.patch   # cut down to the bench line
git apply --cached /tmp/park-night-10.patch
git commit -m "Park night: bench at night, results

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 5: Send the user the review**

Send them:
- the side-by-sides (photo | render) at #1, #8 and #9 in both looks
- the walk and fly-over screenshots
- the bench table
- full links: `http://localhost:3003/prototype/parque?time=22`, the same with `&fauna=1`, and the dusk run (open at `?time=18` and press T)

Update `pinata-park-night-status.md` in memory with what shipped and what's open.
