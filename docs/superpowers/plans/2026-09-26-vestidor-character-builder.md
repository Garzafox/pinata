# Vestidor (character builder) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Players dress their own gardener by mixing and matching a mask, garments, colours and a body shape, and that gardener is who walks the jardín.

**Architecture:** A new wardrobe (`src/pinata/prototype/vestidor/`) of *parts*, each a node-safe builder on the shared human body kit (`humano/body.ts`) plus a browser paint whose colours are three uniforms. A fit contract (`contract.ts`) fixes the layers, the waist and the hems so any combination fits. Each part and each skin variant is baked once by the existing bake pipeline (a new `vestidor` baker); the browser loads the chosen ones and draws them on one skeleton (`Dressed.tsx`). The Vestidor screen edits an `Outfit` kept in localStorage, which the jardín's gardener wears.

**Tech Stack:** TypeScript, React 19, React Three Fiber 9, three 0.186, TanStack Router (file routes), Vite 8 (dev server bake endpoint), Playwright (`playwright-core`, system Chrome) for headless checks. Plain CSS modules (no Tailwind).

**Spec:** [`docs/superpowers/specs/2026-09-26-character-builder-design.md`](../specs/2026-09-26-character-builder-design.md)

**Scope of this plan:** spec build-order steps 1, 2, 3 and 5, with the first stock ported from the **Piñatero** and the **Curandera**. Step 4 (the rest of the first stock: the Calavera's skull and dress, the Luchador's helmet, cape and boots) gets its own plan once this one has proven the porting pattern; the part format already allows a dress slot and extra bones (the cape).

## Global Constraints

- Everything lives on branch `prototype/pinata-animals`; files are prototype code and start with a `// PROTOTYPE —` comment in the style of their neighbours (see `src/pinata/prototype/jardin/*.ts`).
- Plain CSS modules only; after adding or editing a `*.module.css`, run `node scripts/css-types.mjs` so its `.d.ts` is regenerated (typecheck reads it).
- Builders must stay Node-safe (no DOM, no `window`): they run in the dev server's bake worker.
- The body kit's conventions: facing +x, y up, feet on y = 0, about 1.75 to the crown; s = +1 is the figure's right (+z).
- Colours are `'#rrggbb'` strings; in GLSL they're sRGB `vec3` (the paint returns sRGB, raised to 2.2 by `paintMaterial`).
- Masks are rigid on the `head` bone. No held props and no moving mask parts in v1 (spec §2).
- The existing `gente` characters must keep working unchanged (their route `/prototype/gente` still renders each of them).
- Typecheck: `npx tsc --noEmit` must report nothing new (errors in `src/pinata/prototype/cascabel/` belong to another session; ignore them).
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Other sessions work in this worktree: stage only the files each task lists (never `git add -A`).

## How to run the checks

The dev server is usually already running on port 3003 (`pnpm jardin` starts it if not). Node checks load TypeScript through Vite, the way `scripts/pinata/bake-static.mjs` does, with `node:assert`:

```bash
node scripts/vestidor/check.mjs
```

Headless browser checks use `playwright-core` with the system Chrome, as `scripts/pinata/shoot.mjs` does.

## File structure

| File | Responsibility |
| --- | --- |
| `src/pinata/prototype/vestidor/contract.ts` | The fit contract: slots, colours, layer thicknesses, waist, hems, the bottom envelope; the `Fragment` and `PartDef` types |
| `src/pinata/prototype/vestidor/skin.ts` | Bare skin for a given sleeve and hem, and the neck |
| `src/pinata/prototype/vestidor/parts/pinatero.ts` | The Piñatero's parts (builders): star mask, striped shirt, indigo trousers, apron, huaraches |
| `src/pinata/prototype/vestidor/parts/curandera.ts` | The Curandera's parts (builders): sun mask (with braids), blouse, enredo with faja, rebozo |
| `src/pinata/prototype/vestidor/parts/index.ts` | `PARTS`: every part's definition, by key |
| `src/pinata/prototype/vestidor/build.ts` | `buildVestidor(req)`: builds a skin variant or a part into a `Fragment` (the baker) |
| `src/pinata/prototype/vestidor/paint/*.ts` | Each part's paint, with `uPrimary` / `uSecondary` / `uAccent` |
| `src/pinata/prototype/vestidor/paint/index.ts` | `LOOKS`: every part's paint, by key |
| `src/pinata/prototype/vestidor/outfit.ts` | `Outfit`, defaults, normalising, random outfits, body presets, load/save |
| `src/pinata/prototype/vestidor/Dressed.tsx` | Draws an `Outfit` on one skeleton, posed and animated |
| `src/pinata/prototype/vestidor/VestidorStage.tsx` + `Vestidor.module.css` | The builder screen |
| `src/routes/prototype.vestidor.tsx` | The route |
| `src/pinata/prototype/paper/bakers.ts` | Modify: register the `vestidor` baker |
| `src/pinata/prototype/gente/gente.ts` | Modify: export `mergedByKey` |
| `src/pinata/prototype/gente/GenteStage.tsx` | Modify: export `useRoomEnv` and `shadowTexture` |
| `src/pinata/prototype/jardin/gardener.tsx`, `Garden.tsx` | Modify: the gardener wears the saved outfit; a Vestidor button |
| `scripts/vestidor/check.mjs` | Node checks (grows task by task) |
| `scripts/vestidor/shots.mjs` | Headless screenshots: every combination, and before/after against the original characters |
| `scripts/vestidor/warm.mjs` | Warms the dev server's bake cache with every request the Vestidor can make (added after the plan) |

---

### Task 1: The fit contract, the part format and the check harness

**Files:**
- Create: `src/pinata/prototype/vestidor/contract.ts`
- Create: `scripts/vestidor/check.mjs`

**Interfaces:**
- Produces:
  - `type Slot = 'mask' | 'top' | 'bottom' | 'dress' | 'shoes' | 'extra'`
  - `type Colors = [string, string, string]` (primary, secondary, accent)
  - `interface Fragment { pieces: Piece[]; fringes: Fringe[]; extraBones: BoneDef[] }`
  - `interface PartDef { key: string; slot: Slot; name: string; from: string; colors: Colors; sleeve?: number | null; legsFrom?: number; stride?: number; build(K: Kit): void }`
  - constants `TOP_G_MAX`, `TOP_HEM_Y`, `WAIST_Y`, `WAIST_G`, `EXTRA_G`, and `waistband(): Part[]`, `bottomEnvelope(g: number): Part`, `torsoUnion(g: number): Part`

- [ ] **Step 1: Write the failing check**

Create `scripts/vestidor/check.mjs`:

```js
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
} finally {
  await server.close()
}
if (failed) process.exit(1)
```

- [ ] **Step 2: Run it to see it fail**

Run: `node scripts/vestidor/check.mjs`
Expected: an error loading `/src/pinata/prototype/vestidor/contract.ts` (the file doesn't exist).

- [ ] **Step 3: Write the contract**

Create `src/pinata/prototype/vestidor/contract.ts`:

```ts
// PROTOTYPE — the Vestidor's fit contract (docs/superpowers/specs/2026-09-26-character-builder-design.md): what every
// wardrobe part agrees on so that any mask, top or dress, bottom, shoes and extra layer can be worn together on the one
// body kit (../humano/body.ts). Tops are tucked in: a top ends at TOP_HEM_Y and is grown no thicker than TOP_G_MAX; a
// bottom's waistband rises to WAIST_Y over it, grown WAIST_G. Extras (an apron, a rebozo) grow from the torso at
// EXTRA_G and, below the waist, from `bottomEnvelope`, the widest bottom's outline, so they clear trousers and a long
// skirt alike. A top declares its sleeve (where bare arms start), a bottom where bare legs start and its stride.
import { type Part, ellipsoid, squashed, tube } from '../paper/sdf'
import { type BoneDef, type Fringe, type Kit, type Piece, BELLY, CHEST, cut, shoulders, unionOf } from '../humano/body'

export type Slot = 'mask' | 'top' | 'bottom' | 'dress' | 'shoes' | 'extra'
export const SLOTS: Slot[] = ['mask', 'top', 'bottom', 'dress', 'shoes', 'extra']

/** primary, secondary, accent: '#rrggbb' */
export type Colors = [string, string, string]

/** tops are grown from the torso no thicker than this */
export const TOP_G_MAX = 0.02
/** a top's hem: it tucks in under the bottom's waistband */
export const TOP_HEM_Y = 0.9
/** a bottom's waistband: up to here, grown this far from the belly (over any top) */
export const WAIST_Y = 0.935
export const WAIST_G = 0.032
/** extras grow from the torso this far (over any top) */
export const EXTRA_G = 0.03

/** a bottom's waistband over a tucked-in top: the belly grown WAIST_G, from its foot up to WAIST_Y */
export const waistband = (): Part[] => [cut(cut(BELLY(WAIST_G), [0, WAIST_Y, 0], [0, 1, 0]), [0, 0.79, 0], [0, -1, 0])]

/** the widest bottom's outline (the long enredo skirt's), grown g: extras hanging below the waist grow from it */
export const bottomEnvelope = (g: number): Part =>
  squashed(tube('envelope', [[0, 0.99, 0], [0, 0.8, 0], [0, 0.45, 0], [0, 0.09, 0]], [0.176 + g, 0.2 + g, 0.222 + g, 0.252 + g], 0), [0, 0.55, 0], [1, 0, 0], 0.9)

/** the torso a top covers (chest, belly, shoulders), grown g, as one part (to grow extras from) */
export const torsoUnion = (g: number): Part => unionOf('torso', [CHEST(g), BELLY(g), ...shoulders(g)])

/** a baked part or skin: its skinned pieces, its fringes, and bones of its own after BONES (a cape's) */
export interface Fragment {
  pieces: Piece[]
  fringes: Fringe[]
  extraBones: BoneDef[]
}

/** a wardrobe part: how it's built (Node-safe; its paint is in ./paint) and what it declares to the contract */
export interface PartDef {
  /** unique, '<from>.<name>' */
  key: string
  slot: Slot
  /** shown on the Vestidor */
  name: string
  /** the character it was ported from */
  from: string
  /** its default colours */
  colors: Colors
  /** tops and dresses: where bare arms start (Kit.bareArms' `sleeve`), null for sleeveless */
  sleeve?: number | null
  /** bottoms and dresses: where bare legs start (Kit.bareLegs' `hem`) */
  legsFrom?: number
  /** bottoms and dresses: stride in the walk (a long skirt ~0.66) */
  stride?: number
  /** add its pieces to K (all rigid on 'head' for a mask) */
  build(K: Kit): void
}

/** a head-sized ellipsoid, for checks that a mask sits on the head */
export const HEAD_REGION = ellipsoid('headRegion', [0.03, 1.55, 0], [0.4, 0.55, 0.4], 0)
```

- [ ] **Step 4: Run the check to see it pass**

Run: `node scripts/vestidor/check.mjs`
Expected: two `ok` lines, exit code 0.

- [ ] **Step 5: Typecheck and commit**

```bash
npx tsc --noEmit 2>&1 | grep -v cascabel
git add src/pinata/prototype/vestidor/contract.ts scripts/vestidor/check.mjs
git commit -m "$(printf 'Vestidor: the fit contract and the part format, with a Node check harness\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>')"
```
Expected: typecheck prints nothing.

---

### Task 2: Skin variants and the `vestidor` baker

**Files:**
- Create: `src/pinata/prototype/vestidor/skin.ts`
- Create: `src/pinata/prototype/vestidor/build.ts`
- Create: `src/pinata/prototype/vestidor/parts/index.ts` (empty registry for now)
- Modify: `src/pinata/prototype/gente/gente.ts` (export `mergedByKey`)
- Modify: `src/pinata/prototype/paper/bakers.ts` (register `vestidor`)
- Test: `scripts/vestidor/check.mjs`

**Interfaces:**
- Consumes: `Fragment`, `PartDef` (Task 1)
- Produces:
  - `buildSkin(sleeve: number | null, legsFrom: number): Fragment`
  - `type VestidorRequest = { skin: { sleeve: number | null; legsFrom: number } } | { part: string }`
  - `buildVestidor(req: VestidorRequest): Fragment`
  - `PARTS: Record<string, PartDef>`
  - baker name `'vestidor'` for `useBaked('vestidor', req)`

- [ ] **Step 1: Add the failing checks**

In `scripts/vestidor/check.mjs`, before the `} finally {` line, add:

```js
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
```

- [ ] **Step 2: Run to see them fail**

Run: `node scripts/vestidor/check.mjs`
Expected: an error loading `/src/pinata/prototype/vestidor/build.ts`.

- [ ] **Step 3: Export `mergedByKey`**

In `src/pinata/prototype/gente/gente.ts`, change `function mergedByKey(pieces: Piece[]): Piece[] {` to `export function mergedByKey(pieces: Piece[]): Piece[] {`.

- [ ] **Step 4: Write the skin**

Create `src/pinata/prototype/vestidor/skin.ts`:

```ts
// PROTOTYPE — the Vestidor's bare skin: only what the clothes leave showing, cut to the top's sleeve and the bottom's hem
// (skin under cloth pushes through at a bend, see Kit.bareArms / bareLegs), and the neck. One bake per sleeve-and-hem
// pair, shared by every outfit that wears them.
import { Kit } from '../humano/body'
import type { Fragment } from './contract'

export function buildSkin(sleeve: number | null, legsFrom: number): Fragment {
  const K = new Kit()
  K.bareArms(sleeve ?? undefined)
  K.bareLegs(legsFrom)
  K.neck()
  return { pieces: K.pieces, fringes: K.fringes, extraBones: [] }
}
```

- [ ] **Step 5: Write the registry and the baker**

Create `src/pinata/prototype/vestidor/parts/index.ts`:

```ts
// PROTOTYPE — every wardrobe part, by key (see ../contract.ts). Node-safe: the bake worker loads it.
import type { PartDef } from '../contract'

const LIST: PartDef[] = []

export const PARTS: Record<string, PartDef> = Object.fromEntries(LIST.map((p) => [p.key, p]))
```

Create `src/pinata/prototype/vestidor/build.ts`:

```ts
// PROTOTYPE — the Vestidor's baker (registered as 'vestidor' in ../paper/bakers.ts): builds one skin variant or one part
// into a Fragment, its pieces merged by key (one mesh per material). Node-safe.
import { Kit } from '../humano/body'
import { mergedByKey } from '../gente/gente'
import type { Fragment } from './contract'
import { PARTS } from './parts'
import { buildSkin } from './skin'

export type VestidorRequest = { skin: { sleeve: number | null; legsFrom: number } } | { part: string }

export function buildVestidor(req: VestidorRequest): Fragment {
  if ('skin' in req) {
    const f = buildSkin(req.skin.sleeve, req.skin.legsFrom)
    return { ...f, pieces: mergedByKey(f.pieces) }
  }
  const def = PARTS[req.part]
  if (!def) throw new Error(`vestidor: no part ${req.part}`)
  const K = new Kit()
  def.build(K)
  return { pieces: mergedByKey(K.pieces), fringes: K.fringes, extraBones: [] }
}
```

In `src/pinata/prototype/paper/bakers.ts`, add the import after the `buildXexook` import:

```ts
import { buildVestidor } from '../vestidor/build'
```

and add this entry after the `cascabel:` line inside `bakers`:

```ts
  vestidor: { build: buildVestidor } satisfies Baker<Parameters<typeof buildVestidor>, ReturnType<typeof buildVestidor>>,
```

- [ ] **Step 6: Run the checks to see them pass**

Run: `node scripts/vestidor/check.mjs`
Expected: all `ok`, exit 0. (The skin builds take a few seconds each.)

- [ ] **Step 7: Typecheck and commit**

```bash
npx tsc --noEmit 2>&1 | grep -v cascabel
git add src/pinata/prototype/vestidor/skin.ts src/pinata/prototype/vestidor/build.ts src/pinata/prototype/vestidor/parts/index.ts src/pinata/prototype/gente/gente.ts src/pinata/prototype/paper/bakers.ts scripts/vestidor/check.mjs
git commit -m "$(printf 'Vestidor: skin cut to sleeve and hem, and the vestidor baker\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>')"
```

---

### Task 3: The Piñatero's parts (builders)

**Files:**
- Create: `src/pinata/prototype/vestidor/parts/pinatero.ts`
- Modify: `src/pinata/prototype/vestidor/parts/index.ts`
- Test: `scripts/vestidor/check.mjs`

**Interfaces:**
- Consumes: `PartDef`, `TOP_G_MAX`, `EXTRA_G`, `waistband`, `bottomEnvelope`, `torsoUnion` (Task 1); `PARTS` (Task 2)
- Produces: parts `pinatero.estrella` (mask), `pinatero.camisa` (top, sleeve −0.12), `pinatero.pantalon` (bottom, legsFrom 0.2, stride 1), `pinatero.mandil` (extra), `pinatero.huaraches` (shoes). Piece keys per part:
  - estrella: `olla`, `cone`, `streamer`; fringes `collar`, `chin`
  - camisa: `shirt`, `sleeve`
  - pantalon: `pants`
  - mandil: `apron`, `strings`, `wood`, `ferrule`, `bristle`, `scissors`
  - huaraches: `sole`

The code is the Piñatero's own (`src/pinata/prototype/gente/pinatero/pinatero.ts`), split by garment and adapted to the contract. The constants and helpers the mask needs (`OLLA`, `OLLA_R`, `MASK_DROP`, `CONES`, `CONE_START`, `CONE_R0`, `CONE_TIP`, `across`, `ribbons`) are imported from that file, not copied, so the two stay in step. The adaptations: the shirt is grown at `TOP_G_MAX` and cut at `TOP_HEM_Y` (tucked); the trousers gain the contract's waistband; the apron's bib grows from `torsoUnion(EXTRA_G)`, and its skirt and ties from `bottomEnvelope` so they clear a long skirt.

- [ ] **Step 1: Add the failing checks**

In `scripts/vestidor/check.mjs`, before `} finally {`, add:

```js
  const { PARTS } = await load('/src/pinata/prototype/vestidor/parts/index.ts')
  const pieceKeys = (f) => [...new Set(f.pieces.map((p) => p.key))].sort()
  const EXPECT = {
    'pinatero.estrella': { slot: 'mask', keys: ['cone', 'olla', 'streamer'], fringes: ['chin', 'collar'] },
    'pinatero.camisa': { slot: 'top', keys: ['shirt', 'sleeve'] },
    'pinatero.pantalon': { slot: 'bottom', keys: ['pants'] },
    'pinatero.mandil': { slot: 'extra', keys: ['apron', 'bristle', 'ferrule', 'scissors', 'strings', 'wood'] },
    'pinatero.huaraches': { slot: 'shoes', keys: ['sole'] },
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
    assert.ok(lo >= TOP_HEM_Y - 0.01, `shirt reaches down to ${lo.toFixed(3)}`)
  })
```

- [ ] **Step 2: Run to see them fail**

Run: `node scripts/vestidor/check.mjs`
Expected: `FAIL part pinatero.estrella …` (and the rest), with `PARTS[key]` undefined.

- [ ] **Step 3: Export what the mask needs from the Piñatero**

In `src/pinata/prototype/gente/pinatero/pinatero.ts`:
- change `function across(d: V3): [V3, V3] {` to `export function across(d: V3): [V3, V3] {`
- change `interface Ribbon {` to `export interface Ribbon {`
- change `function ribbons(list: Ribbon[]): THREE.BufferGeometry {` to `export function ribbons(list: Ribbon[]): THREE.BufferGeometry {`
- change `function placed(geo: THREE.BufferGeometry, at: V3, dir: V3): THREE.BufferGeometry {` to `export function placed(geo: THREE.BufferGeometry, at: V3, dir: V3): THREE.BufferGeometry {`

Nothing else in that file changes; `/prototype/gente?variant=pinatero` must render as before.

- [ ] **Step 4: Write the parts**

Create `src/pinata/prototype/vestidor/parts/pinatero.ts`:

```ts
// PROTOTYPE — the Piñatero's wardrobe parts, ported from ../../gente/pinatero/pinatero.ts (his builder, split by garment
// and fitted to ../contract.ts): the seven-point star mask, the striped shirt (tucked in, sleeves rolled above the
// elbow), indigo trousers rolled at the shin, the canvas apron with its pocket tools and ties, huaraches. His palo is
// left out (no props in v1). Node-safe.
import * as THREE from 'three'
import { type Flap, seeded } from '../../paper/flaps'
import { type Part, type V3, ellipsoid, fieldOf, hitSurface, squashed, tube } from '../../paper/sdf'
import {
  type Kit,
  CHEST,
  BELLY,
  HIPS,
  NO_INFO,
  SIDES,
  TORSO,
  add,
  both,
  cross,
  cut,
  fieldWith,
  grown,
  hex,
  joints,
  legSkin,
  meshOf,
  neckHole,
  norm,
  rbox,
  ringY,
  shoulders,
  side,
  sleeve,
  sleeveEnd,
  unionOf,
  within,
} from '../../humano/body'
import { simplifyMesh } from '../../paper/simplify'
import { CONES, CONE_R0, CONE_START, CONE_TIP, MASK_DROP, OLLA, OLLA_R, type Ribbon, across, placed, ribbons } from '../../gente/pinatero/pinatero'
import { EXTRA_G, type PartDef, TOP_G_MAX, TOP_HEM_Y, bottomEnvelope, torsoUnion, waistband } from '../contract'

/** thins the meshed pieces `build` adds, as the Piñatero's builder does (its `lean`) */
function lean(K: Kit, error: number, build: () => void) {
  const from = K.pieces.length
  build()
  for (const p of K.pieces.slice(from)) {
    if (!p.geo.index || p.geo.attributes.uv) continue
    const out = simplifyMesh(p.geo, { error, weights: { normal: 2 } })
    p.geo.dispose()
    p.geo = out
  }
}

const coneR = (c: (typeof CONES)[number], d: number) => CONE_R0 + ((CONE_TIP - CONE_R0) * (d - CONE_START)) / (c.len - CONE_START)
const conePart = (c: (typeof CONES)[number]): Part => tube('cone', [add(OLLA, c.dir, CONE_START), add(OLLA, c.dir, c.len)], [CONE_R0, CONE_TIP], 0)

/** the star piñata worn as the head: the olla in gold foil, seven tissue cones, their fringe collars, tassels, a chin ruff */
function estrella(K: Kit) {
  const olla: Part[] = [ellipsoid('olla', OLLA, [OLLA_R, OLLA_R * 0.98, OLLA_R], 0), ellipsoid('nose', [OLLA[0] + OLLA_R - 0.004, 1.478 - MASK_DROP, 0], [0.02, 0.018, 0.024], 0.02)]
  K.rigid('olla', meshOf(olla, { h: 0.005 }))
  const rand = seeded(31)
  const collar: Flap[] = []
  const tassels: Ribbon[] = []
  CONES.forEach((c, i) => {
    lean(K, 0.005, () => K.rigid('cone', meshOf([conePart(c)], { h: 0.005 })))
    const field = fieldOf([conePart(c)])
    const [u, v] = across(c.dir)
    const rows: [number, string][] = [
      [OLLA_R + 0.058, c.color],
      [OLLA_R + 0.024, c.fringe],
    ]
    for (const [d, color] of rows) {
      const r = coneR(c, d)
      const n = Math.round((2 * Math.PI * r) / 0.0105)
      const col = hex(color)
      for (let k = 0; k < n; k++) {
        const a = (k / n) * 2 * Math.PI + rand() * 0.1
        const out = norm(add([Math.cos(a) * u[0], Math.cos(a) * u[1], Math.cos(a) * u[2]], v, Math.sin(a)))
        const axisPt = add(OLLA, c.dir, d)
        const hit = hitSurface(field, add(axisPt, out, 0.2), [-out[0], -out[1], -out[2]], 0.3)
        const shade = 0.88 + rand() * 0.22
        collar.push({ p: add(hit.p, hit.n, 0.002), n: hit.n, dir: [-c.dir[0], -c.dir[1], -c.dir[2]], lift: 0.32 + rand() * 0.3, color: [col[0] * shade, col[1] * shade, col[2] * shade], scale: 0.85 + rand() * 0.3 })
      }
    }
    const tip = add(OLLA, c.dir, c.len + 0.004)
    const palette = [c.fringe, c.color, '#fff4d8', c.fringe]
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * 2 * Math.PI + i * 0.9 + rand() * 0.4
      const h: V3 = [Math.cos(a), 0, Math.sin(a)]
      const spread = 0.03 + 0.07 * Math.max(0, c.dir[1])
      const L = 0.2 + rand() * 0.08 - 0.05 * Math.max(0, -c.dir[1] + 0.2)
      const pts: V3[] = [
        tip,
        add(add(tip, h, spread * 0.55), [0, -0.02, 0]),
        add(add(tip, h, spread), [0, -L * 0.4, 0]),
        add(add(tip, h, spread * 1.05 + 0.01 * Math.sin(a * 3)), [0, -L * 0.72, 0]),
        add(add(tip, h, spread * 0.95), [0, -L, 0]),
      ]
      tassels.push({ pts, width: 0.017, color: hex(palette[k]!), twist: (rand() - 0.5) * 3, across: norm(cross(h, [0, 1, 0])) })
    }
  })
  K.rigid('streamer', ribbons(tassels))
  K.fringe('collar', 'head', { width: 0.011, length: 0.042, curl: 0.12, silhouette: null }, collar)
  const chin: Flap[] = []
  const ollaField = fieldOf(olla)
  ;([
    [1.395, '#ff2f8e'],
    [1.365, '#17bfc8'],
  ] as const).forEach(([y, color], tier) => {
    const yy = y - MASK_DROP
    const r = Math.sqrt(Math.max(0, OLLA_R * OLLA_R - (yy - OLLA[1]) ** 2))
    const n = Math.round((2 * Math.PI * r) / 0.0095)
    const col = hex(color)
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 2 * Math.PI + tier * 0.2
      const d: V3 = [Math.cos(a), 0, Math.sin(a)]
      const hit = hitSurface(ollaField, [OLLA[0] + d[0] * 0.4, yy, d[2] * 0.4], [-d[0], 0, -d[2]], 0.5)
      const shade = 0.88 + rand() * 0.22
      chin.push({ p: add(hit.p, hit.n, 0.002), n: hit.n, dir: [0, -1, 0], lift: 1.05 + tier * 0.2 + rand() * 0.25, color: [col[0] * shade, col[1] * shade, col[2] * shade], scale: 0.9 + rand() * 0.2 })
    }
  })
  K.fringe('chin', 'head', { width: 0.013, length: 0.048, curl: 0.18, silhouette: null }, chin)
}

/** the striped shirt, tucked in: bold stripes, a rolled crew collar, sleeves rolled above the elbow */
export const CAMISA_SLEEVE = -0.12
function camisa(K: Kit) {
  const G = TOP_G_MAX
  const shirt: Part[] = [CHEST(G), cut(BELLY(G), [0, TOP_HEM_Y, 0], [0, -1, 0]), ...shoulders(G), ringY('collar', [0.012, 1.236, 0], 0.058, 0.016, 0.012, 0.95)]
  lean(K, 0.007, () => K.cloth('shirt', meshOf(shirt, { h: 0.0085, holes: [neckHole(1.27, 0.062)] }), TORSO))
  for (const s of SIDES) {
    const { at, dir } = sleeveEnd(s, CAMISA_SLEEVE)
    const roll = tube('roll', [add(at, dir, -0.032), add(at, dir, 0.004)], [0.064, 0.062], 0.008)
    lean(K, 0.005, () => K.cloth('sleeve', meshOf([sleeve(s, CAMISA_SLEEVE, [0.061, 0.056, 0.055]), roll], { h: 0.006 }), side(s, 'upperarm', 'forearm')))
  }
}

/** indigo trousers in one piece, rolled at mid-shin, with the contract's waistband over the tucked-in top */
export const PANTALON_LEGS_FROM = 0.2
function pantalon(K: Kit) {
  const trousers: Part[] = [HIPS(0.018), ...waistband()]
  for (const s of SIDES) {
    const j = joints(s)
    trousers.push(cut(tube('leg', [j.hip, j.knee, [0.002, 0.2, s * 0.1]], [0.08, 0.064, 0.066], 0.02), [0, 0.2, 0], [0, -1, 0]))
    trousers.push(ringY('cuff', [0.002, 0.212, s * 0.1], 0.064, 0.016, 0.012))
  }
  lean(K, 0.007, () => K.cloth('pants', meshOf(trousers, { h: 0.0085 }), ['pelvis', 'spine', ...both('thigh', 'shin')]))
}

/** the canvas apron: a bib with a pocket (a paste brush and scissors in it) and a neck strap, a skirt in front, the ties */
function mandil(K: Kit) {
  const U = torsoUnion(EXTRA_G)
  const bib = within(U, {
    name: 'bib',
    k: 0,
    bc: [0.1, 1.0, 0],
    br: 0.25,
    dist: (x, y, z) => Math.max(y - 1.135, 0.875 - y, Math.abs(z) - (0.088 + (1.135 - y) * 0.12), 0.04 - x),
    info: NO_INFO,
  })
  const pocket = within(torsoUnion(EXTRA_G + 0.006), rbox('pocket', [0.2, 1.0, -0.035], [0.1, 0.04, 0.038], 0.008, 0))
  const strapPath = (s: number): V3[] => [
    [0.11, 1.12, s * 0.085],
    [0.07, 1.2, s * 0.08],
    [0.02, 1.26, s * 0.072],
    [-0.04, 1.27, s * 0.055],
    [-0.07, 1.26, s * 0.02],
    [-0.072, 1.26, 0],
  ]
  const straps = SIDES.map((s) => within(torsoUnion(EXTRA_G + 0.002), tube('strap', strapPath(s), [0.017, 0.017, 0.017, 0.017, 0.017, 0.017], 0)))
  lean(K, 0.005, () => K.cloth('apron', meshOf([bib, pocket, ...straps], { h: 0.0056 }), ['chest', 'spine', 'neck']))
  // the skirt: a shell in front, grown from the widest bottom's outline so it clears trousers and a long skirt alike
  const skirtShell = (g: number) => cut(cut(bottomEnvelope(0.014 + g), [0, 0.53, 0], [0, -1, 0]), [0, 0.894, 0], [0, 1, 0])
  const front: Part = { name: 'front', k: 0, bc: [0.1, 0.7, 0], br: 0.4, dist: (x, _y, z) => Math.max(0.01 - x, Math.abs(z) - 0.15), info: NO_INFO }
  lean(K, 0.006, () => K.cloth('apron', meshOf([within(skirtShell(0), front)], { h: 0.0065, holes: [skirtShell(-0.013)], holeK: 0.002 }), ['pelvis', 'spine', ...both('thigh')], 0.08))
  // the ties: a band round the waist, a bow and two tails at the back
  const waist = unionOf('waist', [grown(BELLY(EXTRA_G), 0.004), within(grown(skirtShell(0), 0.005), front)])
  const ties: Part[] = [within(waist, rbox('tieband', [0, 0.886, 0], [0.4, 0.014, 0.4], 0.004, 0))]
  const knot: V3 = [-0.16, 0.886, 0]
  ties.push(ellipsoid('knot', knot, [0.014, 0.017, 0.018], 0.01))
  for (const s of SIDES) {
    ties.push(squashed(tube('loop', [add(knot, [0, 0, s * 0.01]), add(knot, [-0.012, 0.03, s * 0.045]), add(knot, [-0.006, 0.004, s * 0.07]), add(knot, [0, -0.012, s * 0.03])], [0.01, 0.014, 0.012, 0.01], 0.01), add(knot, [0, 0, s * 0.04]), [1, 0, 0], 0.45))
    ties.push(squashed(tube('tail', [add(knot, [0, -0.01, s * 0.006]), add(knot, [-0.012, -0.07, s * 0.022]), add(knot, [-0.018, -0.14, s * 0.03])], [0.011, 0.012, 0.011], 0.008), add(knot, [-0.01, -0.07, s * 0.02]), [1, 0, 0], 0.4))
  }
  lean(K, 0.005, () => K.cloth('strings', meshOf(ties, { h: 0.0068 }), ['pelvis', 'spine']))
  // in the pocket: a paste brush (bristles up) and scissors (the handles show)
  const pf = fieldWith([pocket])
  const pTop = hitSurface(pf, [0.4, 1.035, -0.05], [-1, 0, 0]).p
  const brushAt: V3 = add(pTop, [-0.014, -0.045, 0.012])
  const brushDir = norm([0.12, 1, 0.1])
  K.rigid('wood', placed(new THREE.CylinderGeometry(0.008, 0.009, 0.08, 12), brushAt, brushDir), 'chest')
  K.rigid('ferrule', placed(new THREE.CylinderGeometry(0.014, 0.0095, 0.026, 16), add(brushAt, brushDir, 0.05), brushDir), 'chest')
  K.rigid('bristle', meshOf([squashed(ellipsoid('bristle', add(brushAt, brushDir, 0.078), [0.016, 0.03, 0.016], 0, [[1, 0, 0], brushDir, [0, 0, 1]]), add(brushAt, brushDir, 0.078), [1, 0, 0], 0.55)], { h: 0.0025 }), 'chest')
  const scissorsAt: V3 = add(pTop, [-0.016, 0.004, -0.028])
  for (const k of [-1, 1]) {
    const ring = new THREE.TorusGeometry(0.015, 0.0042, 5, 14)
    ring.rotateY(Math.PI / 2)
    ring.rotateX(k * 0.35)
    ring.translate(...add(scissorsAt, [0, 0.016, k * 0.015]))
    K.rigid('scissors', ring, 'chest')
  }
}

/** huaraches: a leather sole, woven straps on the foot's own surface */
export function huaraches(K: Kit) {
  for (const s of SIDES) {
    const z = s * 0.1
    const foot = unionOf('foot', legSkin(s))
    const band = (name: string, c: V3, half: V3) => within(grown(foot, 0.0038), rbox(name, c, half, 0.002, 0))
    const sandal: Part[] = [
      ellipsoid('sole', [0.05, 0.006, z + s * 0.002], [0.13, 0.009, 0.064], 0),
      band('toeStrap', [0.092, 0.05, z], [0.007, 0.045, 0.08]),
      band('instepStrap', [0.042, 0.04, z], [0.007, 0.036, 0.08]),
      band('ankleStrap', [0, 0.078, z], [0.08, 0.006, 0.08]),
    ]
    lean(K, 0.0045, () => K.cloth('sole', meshOf(sandal, { h: 0.0052 }), side(s, 'foot', 'toes')))
  }
}

export const PINATERO: PartDef[] = [
  { key: 'pinatero.estrella', slot: 'mask', name: 'Estrella', from: 'Piñatero', colors: ['#f9c242', '#ff7384', '#33180f'], build: estrella },
  { key: 'pinatero.camisa', slot: 'top', name: 'Camisa de rayas', from: 'Piñatero', colors: ['#db4233', '#f5ebd6', '#29336b'], sleeve: CAMISA_SLEEVE, build: camisa },
  { key: 'pinatero.pantalon', slot: 'bottom', name: 'Pantalón índigo', from: 'Piñatero', colors: ['#303d6b', '#5c70a3', '#303d6b'], legsFrom: PANTALON_LEGS_FROM, stride: 1, build: pantalon },
  { key: 'pinatero.mandil', slot: 'extra', name: 'Mandil', from: 'Piñatero', colors: ['#dbcca8', '#9e3329', '#ff408f'], build: mandil },
  { key: 'pinatero.huaraches', slot: 'shoes', name: 'Huaraches', from: 'Piñatero', colors: ['#7a4a26', '#7a4a26', '#7a4a26'], build: huaraches },
]
```

In `src/pinata/prototype/vestidor/parts/index.ts`, replace `const LIST: PartDef[] = []` with:

```ts
import { PINATERO } from './pinatero'

const LIST: PartDef[] = [...PINATERO]
```

(put the import with the other import at the top).

- [ ] **Step 5: Run the checks to see them pass**

Run: `node scripts/vestidor/check.mjs`
Expected: every check `ok`. If `part pinatero.camisa: tucked in` fails, the BELLY cut's plane normal is flipped: `cut(part, at, n)` keeps the side *behind* the plane with outward normal n, so `[0, -1, 0]` at `TOP_HEM_Y` keeps what's above it.

- [ ] **Step 6: Typecheck and commit**

```bash
npx tsc --noEmit 2>&1 | grep -v cascabel
git add src/pinata/prototype/vestidor/parts/pinatero.ts src/pinata/prototype/vestidor/parts/index.ts src/pinata/prototype/gente/pinatero/pinatero.ts scripts/vestidor/check.mjs
git commit -m "$(printf "Vestidor: the Piñatero's parts (star mask, shirt, trousers, apron, huaraches)\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>")"
```

---

### Task 4: The Curandera's parts (builders)

**Files:**
- Create: `src/pinata/prototype/vestidor/parts/curandera.ts`
- Modify: `src/pinata/prototype/vestidor/parts/index.ts`
- Modify: `src/pinata/prototype/gente/curandera/curandera.ts` (export `mask` as `curanderaMask`, `hair` as `curanderaHair`)
- Test: `scripts/vestidor/check.mjs`

**Interfaces:**
- Consumes: `PartDef`, `TOP_G_MAX`, `TOP_HEM_Y`, `EXTRA_G`, `bottomEnvelope`, `waistband`, `torsoUnion` (Task 1); `PARTS` (Task 2)
- Produces: parts `curandera.sol` (mask: the sun mask, its moon, and the braids, which ride the head and neck), `curandera.blusa` (top, sleeve 0.12), `curandera.enredo` (bottom: the skirt and the faja, legsFrom 0.34, stride 0.66), `curandera.rebozo` (extra). Piece keys:
  - sol: `mask`, `moon`, `hair`, `ribbon`
  - blusa: `blouse`, `sleeve`
  - enredo: `skirt`, `faja`; fringe `fajaEnds`
  - rebozo: `rebozo`; fringe `rebozoEnds`

The mask and hair are exported from the Curandera's own file and called, not copied. The blouse, enredo and rebozo are adapted from her `clothes(K)` (lines 188–247 of `gente/curandera/curandera.ts`). The changes: the blouse is grown at `TOP_G_MAX` and cut at `TOP_HEM_Y`, so it's tucked in as before; the enredo gains the contract's waistband, so it covers any top's hem. The rebozo grows from `torsoUnion(EXTRA_G)` and, below the waist, from `bottomEnvelope`, instead of from her own sash and skirt, so it hangs over trousers too. Her huaraches are the Piñatero's (the same sandal): no second shoes part.

- [ ] **Step 1: Add the failing checks**

In `scripts/vestidor/check.mjs`, extend `EXPECT` (declared in Task 3) by adding these entries to its object literal:

```js
    'curandera.sol': { slot: 'mask', keys: ['hair', 'mask', 'moon', 'ribbon'] },
    'curandera.blusa': { slot: 'top', keys: ['blouse', 'sleeve'] },
    'curandera.enredo': { slot: 'bottom', keys: ['faja', 'skirt'], fringes: ['fajaEnds'] },
    'curandera.rebozo': { slot: 'extra', keys: ['rebozo'], fringes: ['rebozoEnds'] },
```

- [ ] **Step 2: Run to see them fail**

Run: `node scripts/vestidor/check.mjs`
Expected: `FAIL part curandera.sol …` and the other three.

- [ ] **Step 3: Export the Curandera's mask and hair**

In `src/pinata/prototype/gente/curandera/curandera.ts`, change `function mask(K: Kit) {` to `export function mask(K: Kit) {` and `function hair(K: Kit) {` to `export function hair(K: Kit) {`. Her `buildCurandera` keeps calling them unchanged.

- [ ] **Step 4: Write the parts**

Create `src/pinata/prototype/vestidor/parts/curandera.ts`:

```ts
// PROTOTYPE — the Curandera's wardrobe parts, ported from ../../gente/curandera/curandera.ts and fitted to
// ../contract.ts: the barro negro sun mask with its moon and her two braids; the white blouse with the embroidered
// neckline and elbow sleeves (tucked in); the indigo enredo to the ankles with the red faja knotted at the hip; the rose
// rebozo, crossing on the chest, its fringed ends hanging over whatever bottom is worn. Her herbs and sahumerio are left
// out (no props in v1). Node-safe.
import { type Part, type V3, ellipsoid, squashed, tube } from '../../paper/sdf'
import { type Kit, BELLY, CHEST, NO_INFO, SIDES, TORSO, add, cross, cut, grown, hangingFringe, hex, meshOf, neckHole, norm, shoulders, unionOf, within } from '../../humano/body'
import { SLEEVE_UNTIL, hair, mask } from '../../gente/curandera/curandera'
import { EXTRA_G, type PartDef, TOP_G_MAX, TOP_HEM_Y, bottomEnvelope, waistband } from '../contract'

function sol(K: Kit) {
  mask(K)
  hair(K)
}

function blusa(K: Kit) {
  const G = TOP_G_MAX
  const body = [CHEST(G), BELLY(G), ...shoulders(G)].map((p) => cut(p, [0, TOP_HEM_Y, 0], [0, -1, 0]))
  K.cloth('blouse', meshOf(body, { h: 0.0085, holes: [neckHole(1.27, 0.068)] }), TORSO)
  K.sleeves('sleeve', SLEEVE_UNTIL, [0.062, 0.056, 0.066])
}

export const ENREDO_LEGS_FROM = 0.34
function enredo(K: Kit) {
  const sq = (part: Part) => squashed(part, [0, 0.55, 0], [1, 0, 0], 0.9)
  const outer = sq(tube('skirt', [[0, 0.99, 0], [0, 0.8, 0], [0, 0.45, 0], [0, 0.09, 0]], [0.176, 0.2, 0.222, 0.252], 0))
  const skirt = cut(cut(outer, [0, 0.985, 0], [0, 1, 0]), [0, 0.095, 0], [0, -1, 0])
  const inside = sq(tube('inside', [[0, 1.3, 0], [0, 0.99, 0], [0, 0.8, 0], [0, 0.45, 0], [0, 0.09, 0], [0, -0.2, 0]], [0.163, 0.163, 0.187, 0.209, 0.239, 0.26], 0))
  K.cloth('skirt', meshOf([skirt, ...waistband()], { h: 0.008, holes: [inside], holeK: 0.004 }), ['pelvis', 'spine'])
  // the faja: a red woven sash clear of the skirt's waist, knotted at the right hip, two tails hanging
  const sash = cut(cut(squashed(tube('faja', [[0.005, 1.0, 0], [0.005, 0.85, 0]], [0.203, 0.214], 0), [0.005, 0.92, 0], [1, 0, 0], 0.87), [0, 0.99, 0], [0, 1, 0]), [0, 0.875, 0], [0, -1, 0])
  const faja: Part[] = [sash]
  const fa = 1.05
  const knot: V3 = [0.005 + 0.19 * Math.cos(fa), 0.93, 0.218 * Math.sin(fa)]
  const out = norm([Math.cos(fa), 0, Math.sin(fa)])
  faja.push(ellipsoid('knot', add(knot, out, 0.012), [0.026, 0.032, 0.03], 0.012, [out, [0, 1, 0], norm(cross(out, [0, 1, 0]))]))
  for (const w of [1, -1]) {
    const t0 = add(knot, out, 0.016)
    const along: V3 = norm([-out[2], 0, out[0]])
    const pts: V3[] = [add(t0, along, w * 0.012), add(add(add(t0, out, 0.018), along, w * 0.03), [0, -0.1, 0]), add(add(add(t0, out, 0.026), along, w * 0.036), [0, -0.21 + w * 0.03, 0])]
    faja.push(squashed(tube('tail', pts, [0.024, 0.022, 0.021], 0.012), pts[1]!, out, 0.3))
  }
  const fajaGeo = K.cloth('faja', meshOf(faja, { h: 0.0055 }), ['pelvis', 'spine'])
  K.fringe('fajaEnds', 'pelvis', { width: 0.007, length: 0.05, curl: 0.05, silhouette: null }, hangingFringe(fajaGeo, 11000, (p) => (p[1] < knot[1] - 0.17 && p[1] > knot[1] - 0.26 && p[2] > 0.12 ? hex('#b3262a') : null), 0.05, 9))
}

/** a rebozo band's line across the front, per side (the shoulder it starts on), in (y, z) */
const BAND = (s: number) => ({ a: [1.31, s * 0.165] as [number, number], b: [0.935, -s * 0.1] as [number, number] })
const segDist = (y: number, z: number, a: [number, number], b: [number, number]) => {
  const [dy, dz] = [b[0] - a[0], b[1] - a[1]]
  const t = Math.max(0, Math.min(1, ((y - a[0]) * dy + (z - a[1]) * dz) / (dy * dy + dz * dz)))
  return Math.hypot(y - a[0] - dy * t, z - a[1] - dz * t)
}
function rebozo(K: Kit) {
  const region: Part = {
    name: 'rebozo',
    k: 0,
    bc: [0, 1.1, 0],
    br: 0.5,
    dist(x, y, z) {
      const mantle = Math.max(1.01 + 1.6 * z * z - y, x - 0.02, Math.abs(z) - 0.215)
      let bands = Infinity
      for (const s of SIDES) {
        const { a, b } = BAND(s)
        bands = Math.min(bands, Math.max(segDist(y, z, a, b) - 0.05, -0.03 - x))
        const ze = b[1] * (1 + 0.4 * (b[0] - y))
        bands = Math.min(bands, Math.max(Math.abs(z - ze) - 0.05 - 0.02 * (b[0] - y), y - b[0], 0.665 - y, 0.05 - x))
      }
      return Math.min(mantle, bands)
    },
    info: NO_INFO,
  }
  // over the top at the chest, over the widest bottom's outline below the waist
  const under = unionOf('reb', [CHEST(EXTRA_G), BELLY(EXTRA_G), ...shoulders(EXTRA_G), grown(bottomEnvelope(0), 0.03)])
  const reb: Part = { ...within(under, region), bc: [0.0, 1.0, 0], br: 0.43 }
  const rebGeo = K.cloth('rebozo', meshOf([reb], { h: 0.007, holes: [neckHole(1.275, 0.084)], holeK: 0.01 }), TORSO)
  K.fringe('rebozoEnds', 'pelvis', { width: 0.006, length: 0.075, curl: 0.06, silhouette: null }, hangingFringe(rebGeo, 18000, (p, n) => (p[1] < 0.69 && p[0] > 0.12 && n[0] > 0.45 ? hex('#c42a74') : null), 0.06, 13))
}

export const CURANDERA: PartDef[] = [
  { key: 'curandera.sol', slot: 'mask', name: 'Sol de barro', from: 'Curandera', colors: ['#1d1a1c', '#2fb5ad', '#1a120e'], build: sol },
  { key: 'curandera.blusa', slot: 'top', name: 'Blusa bordada', from: 'Curandera', colors: ['#f7f5ed', '#b81a24', '#b81a24'], sleeve: SLEEVE_UNTIL, build: blusa },
  { key: 'curandera.enredo', slot: 'bottom', name: 'Enredo y faja', from: 'Curandera', colors: ['#212b61', '#b81f24', '#f7c740'], legsFrom: ENREDO_LEGS_FROM, stride: 0.66, build: enredo },
  { key: 'curandera.rebozo', slot: 'extra', name: 'Rebozo', from: 'Curandera', colors: ['#c72970', '#f7a8cc', '#6b0f38'], build: rebozo },
]
```

In `src/pinata/prototype/vestidor/parts/index.ts`, import `CURANDERA` from `'./curandera'` and make the list `const LIST: PartDef[] = [...PINATERO, ...CURANDERA]`.

- [ ] **Step 5: Run the checks to see them pass**

Run: `node scripts/vestidor/check.mjs`
Expected: every check `ok`.

- [ ] **Step 6: Typecheck and commit**

```bash
npx tsc --noEmit 2>&1 | grep -v cascabel
git add src/pinata/prototype/vestidor/parts/curandera.ts src/pinata/prototype/vestidor/parts/index.ts src/pinata/prototype/gente/curandera/curandera.ts scripts/vestidor/check.mjs
git commit -m "$(printf "Vestidor: the Curandera's parts (sun mask with braids, blouse, enredo and faja, rebozo)\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>")"
```

---

### Task 5: Paints with colour settings

**Files:**
- Create: `src/pinata/prototype/vestidor/paint/colors.ts`
- Create: `src/pinata/prototype/vestidor/paint/pinatero.ts`
- Create: `src/pinata/prototype/vestidor/paint/curandera.ts`
- Create: `src/pinata/prototype/vestidor/paint/index.ts`
- Modify: `src/pinata/prototype/gente/pinatero/paint.ts` (export its specs)
- Modify: `src/pinata/prototype/gente/curandera/paint.ts` (export its specs)
- Test: `scripts/vestidor/check.mjs`

**Interfaces:**
- Consumes: part keys and piece keys (Tasks 3–4)
- Produces:
  - `interface ColorUniforms { uPrimary: { value: THREE.Vector3 }; uSecondary: { value: THREE.Vector3 }; uAccent: { value: THREE.Vector3 } }`
  - `colorUniforms(c: Colors): ColorUniforms`, `setColors(u: ColorUniforms, c: Colors): void`
  - `interface PartLook { paint(env: THREE.Texture | null, colors: ColorUniforms): { mats: Materials; eyes: PaintedEyes | null } }`
  - `LOOKS: Record<string, PartLook>` (same keys as `PARTS`)
  - `skinMaterial(): THREE.Material`

Each part's paint reuses its character's `PaintSpec` GLSL, with the literal colours that become settings swapped for uniforms. A spec is cloned with `withColors(spec, replacements, colors)`, which string-replaces exact GLSL literals and declares the three uniforms. So the GLSL stays in one place, the character's own paint file, and the characters still draw as before.

- [ ] **Step 1: Add the failing checks**

In `scripts/vestidor/check.mjs`, before `} finally {`, add:

```js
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
```

- [ ] **Step 2: Run to see them fail**

Run: `node scripts/vestidor/check.mjs`
Expected: an error loading `/src/pinata/prototype/vestidor/paint/index.ts`.

- [ ] **Step 3: Export the characters' specs**

In `src/pinata/prototype/gente/pinatero/paint.ts`, add `export` before each of `const OLLA_SPEC`, `const CONE:`, `const SHIRT:`, `const SLEEVE:`, `const PANTS:`, `const APRON:`, `const STRINGS:`.

In `src/pinata/prototype/gente/curandera/paint.ts`, add `export` before each of `const MASK:`, `const MOON:`, `const BLOUSE:`, `const SLEEVE:`, `const SKIRT:`, `const FAJA:`, `const REBOZO:`, `const HAIR:`.

- [ ] **Step 4: Write the colour plumbing**

Create `src/pinata/prototype/vestidor/paint/colors.ts`:

```ts
// PROTOTYPE — the Vestidor's colours: each part's primary, secondary and accent as vec3 uniforms (sRGB, as the paint
// GLSL works in), and `withColors`, which makes a part's paint from its character's PaintSpec by swapping chosen GLSL
// colour literals for those uniforms.
import * as THREE from 'three'
import type { PaintSpec } from '../../humano/paint'
import type { Colors } from '../contract'

export interface ColorUniforms {
  uPrimary: { value: THREE.Vector3 }
  uSecondary: { value: THREE.Vector3 }
  uAccent: { value: THREE.Vector3 }
}

const srgb = (hex: string, out: THREE.Vector3) => out.set(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255)

export function colorUniforms(c: Colors): ColorUniforms {
  return { uPrimary: { value: srgb(c[0], new THREE.Vector3()) }, uSecondary: { value: srgb(c[1], new THREE.Vector3()) }, uAccent: { value: srgb(c[2], new THREE.Vector3()) } }
}

export function setColors(u: ColorUniforms, c: Colors) {
  srgb(c[0], u.uPrimary.value)
  srgb(c[1], u.uSecondary.value)
  srgb(c[2], u.uAccent.value)
}

/** literals asked to be replaced that weren't in their spec (the checks read this) */
export const REPLACED = { misses: [] as string[] }

/**
 * `spec` with each GLSL literal in `swap` replaced by its uniform ('uPrimary', 'uSecondary', 'uAccent'), and those
 * uniforms declared and bound to `u`. A literal that isn't found is recorded in REPLACED.misses.
 */
export function withColors(name: string, spec: PaintSpec, swap: [string, keyof ColorUniforms][], u: ColorUniforms): PaintSpec {
  let paint = spec.paint
  for (const [lit, uni] of swap) {
    if (!paint.includes(lit)) REPLACED.misses.push(`${name}: ${lit}`)
    paint = paint.split(lit).join(uni)
  }
  return {
    ...spec,
    paint: `uniform vec3 uPrimary;\nuniform vec3 uSecondary;\nuniform vec3 uAccent;\n${paint}`,
    uniforms: { ...(spec.uniforms ?? {}), ...u },
  }
}
```

- [ ] **Step 5: Write the parts' paints**

Create `src/pinata/prototype/vestidor/paint/pinatero.ts`:

```ts
// PROTOTYPE — paint for the Piñatero's parts (../parts/pinatero.ts): his own specs (../../gente/pinatero/paint.ts) with
// their main colours as settings.
import * as THREE from 'three'
import { type Materials, type PaintedEyes, paintMaterial, plainMaterial } from '../../humano/paint'
import { APRON, CONE, OLLA_SPEC, PANTS, SHIRT, SLEEVE, STRINGS } from '../../gente/pinatero/paint'
import { type ColorUniforms, withColors } from './colors'
import type { PartLook } from './index'

const plainFrom = (u: ColorUniforms, which: keyof ColorUniforms, roughness: number) => {
  const m = plainMaterial('#ffffff', roughness)
  const v = u[which].value
  // plain materials take the colour directly (converted from sRGB), kept in step by the page (see Dressed)
  m.userData.colorFrom = which
  m.color.setRGB(v.x, v.y, v.z, THREE.SRGBColorSpace)
  return m
}

export const PINATERO_LOOKS: Record<string, PartLook> = {
  'pinatero.estrella': {
    paint(env, u) {
      const eyes: PaintedEyes = { look: new THREE.Vector2(), blink: { value: 0 } }
      const olla = withColors('estrella', { ...OLLA_SPEC, uniforms: { uLook: { value: eyes.look }, uBlink: eyes.blink } }, [
        ['vec3(0.98, 0.76, 0.26)', 'uPrimary'],
        ['vec3(1.0, 0.45, 0.52)', 'uSecondary'],
        ['vec3(0.2, 0.11, 0.06)', 'uAccent'],
      ], u)
      const mats: Materials = {
        olla: paintMaterial(olla, env),
        cone: paintMaterial(CONE, env),
        streamer: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, side: THREE.DoubleSide }),
      }
      return { mats, eyes }
    },
  },
  'pinatero.camisa': {
    paint(env, u) {
      const swap: [string, keyof ColorUniforms][] = [
        ['vec3(0.86, 0.26, 0.2)', 'uPrimary'],
        ['vec3(0.96, 0.92, 0.84)', 'uSecondary'],
        ['vec3(0.16, 0.2, 0.42)', 'uAccent'],
        ['vec3(0.8, 0.22, 0.17)', 'uPrimary'],
      ]
      return { mats: { shirt: paintMaterial(withColors('camisa', SHIRT, swap, u), env), sleeve: paintMaterial(withColors('camisa sleeve', SLEEVE, swap, u), env) }, eyes: null }
    },
  },
  'pinatero.pantalon': {
    paint(env, u) {
      const spec = withColors('pantalon', PANTS, [
        ['vec3(0.19, 0.24, 0.42)', 'uPrimary'],
        ['vec3(0.36, 0.44, 0.64)', 'uSecondary'],
      ], u)
      return { mats: { pants: paintMaterial(spec, env) }, eyes: null }
    },
  },
  'pinatero.mandil': {
    paint(env, u) {
      const apron = withColors('mandil', APRON, [
        ['vec3(0.86, 0.8, 0.66)', 'uPrimary'],
        ['vec3(0.62, 0.2, 0.16)', 'uSecondary'],
        ['vec3(1.0, 0.25, 0.56)', 'uAccent'],
      ], u)
      return {
        mats: {
          apron: paintMaterial(apron, env),
          strings: paintMaterial(withColors('mandil strings', STRINGS, [['vec3(0.74, 0.3, 0.2)', 'uSecondary']], u), env),
          wood: plainMaterial('#9a6a3c', 0.6),
          ferrule: plainMaterial('#c9c9c4', 0.3, 0.9, env, 1),
          bristle: plainMaterial('#efe6cf', 0.8),
          scissors: plainMaterial('#ff7a14', 0.4),
        },
        eyes: null,
      }
    },
  },
  'pinatero.huaraches': {
    paint(_env, u) {
      return { mats: { sole: plainFrom(u, 'uPrimary', 0.7) }, eyes: null }
    },
  },
}
```

Create `src/pinata/prototype/vestidor/paint/curandera.ts`:

```ts
// PROTOTYPE — paint for the Curandera's parts (../parts/curandera.ts): her own specs (../../gente/curandera/paint.ts)
// with their main colours as settings. The mask's clay stays barro negro (its incisions and sheen are the mask); its
// turquoise inlay is the setting.
import * as THREE from 'three'
import { type PaintedEyes, paintMaterial, plainMaterial } from '../../humano/paint'
import { BLOUSE, FAJA, HAIR, MASK, MOON, REBOZO, SKIRT, SLEEVE } from '../../gente/curandera/paint'
import { type ColorUniforms, withColors } from './colors'
import type { PartLook } from './index'

const RED = 'vec3(0.72, 0.1, 0.14)'

export const CURANDERA_LOOKS: Record<string, PartLook> = {
  'curandera.sol': {
    paint(env, u) {
      const eyes: PaintedEyes = { look: new THREE.Vector2(), blink: { value: 0 } }
      const mask = { ...MASK, uniforms: { uLook: { value: eyes.look }, uBlink: eyes.blink } }
      return {
        mats: {
          mask: paintMaterial(mask, env),
          moon: paintMaterial(MOON, env),
          hair: paintMaterial(HAIR, env),
          ribbon: plainMaterial('#c0282e', 0.55),
        },
        eyes,
      }
    },
  },
  'curandera.blusa': {
    paint(env, u) {
      const swap: [string, keyof ColorUniforms][] = [
        ['vec3(0.97, 0.96, 0.93)', 'uPrimary'],
        [RED, 'uSecondary'],
      ]
      return { mats: { blouse: paintMaterial(withColors('blusa', BLOUSE, swap, u), env), sleeve: paintMaterial(withColors('blusa sleeve', SLEEVE, swap, u), env) }, eyes: null }
    },
  },
  'curandera.enredo': {
    paint(env, u) {
      return {
        mats: {
          skirt: paintMaterial(withColors('enredo', SKIRT, [['vec3(0.13, 0.17, 0.38)', 'uPrimary']], u), env),
          faja: paintMaterial(withColors('faja', FAJA, [['vec3(0.72, 0.12, 0.14)', 'uSecondary'], ['vec3(0.97, 0.78, 0.25)', 'uAccent']], u), env),
        },
        eyes: null,
      }
    },
  },
  'curandera.rebozo': {
    paint(env, u) {
      return {
        mats: {
          rebozo: paintMaterial(withColors('rebozo', REBOZO, [
            ['vec3(0.78, 0.16, 0.44)', 'uPrimary'],
            ['vec3(0.97, 0.66, 0.8)', 'uSecondary'],
            ['vec3(0.42, 0.06, 0.22)', 'uAccent'],
          ], u), env),
        },
        eyes: null,
      }
    },
  },
}
```

Note: the Curandera's mask spec needs no swap, and `u` goes unused there, which is intentional: the barro negro stays black. The accent colour (turquoise inlay) is a setting only if the literal is found; its GLSL is in her `CLAY` block, so leave it as is for v1.

Create `src/pinata/prototype/vestidor/paint/index.ts`:

```ts
// PROTOTYPE — every wardrobe part's paint, by part key (see ../parts/index.ts), and the skin's material.
import type * as THREE from 'three'
import { type Materials, type PaintedEyes, plainMaterial } from '../../humano/paint'
import type { ColorUniforms } from './colors'
import { CURANDERA_LOOKS } from './curandera'
import { PINATERO_LOOKS } from './pinatero'

export interface PartLook {
  paint(env: THREE.Texture | null, colors: ColorUniforms): { mats: Materials; eyes: PaintedEyes | null }
}

export const LOOKS: Record<string, PartLook> = { ...PINATERO_LOOKS, ...CURANDERA_LOOKS }

export const skinMaterial = () => plainMaterial('#a06a45', 0.62)
```

- [ ] **Step 6: Run the checks to see them pass**

Run: `node scripts/vestidor/check.mjs`
Expected: every check `ok`, including `paint: every replaced literal is really in its spec`. If that one lists misses, open the named spec, copy the literal exactly as written (spacing and decimals), and fix the swap table.

- [ ] **Step 7: Typecheck and commit**

```bash
npx tsc --noEmit 2>&1 | grep -v cascabel
git add src/pinata/prototype/vestidor/paint src/pinata/prototype/gente/pinatero/paint.ts src/pinata/prototype/gente/curandera/paint.ts scripts/vestidor/check.mjs
git commit -m "$(printf "Vestidor: each part's paint, its main colours as settings\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>")"
```

---

### Task 6: The outfit

**Files:**
- Create: `src/pinata/prototype/vestidor/outfit.ts`
- Test: `scripts/vestidor/check.mjs`

**Interfaces:**
- Consumes: `PARTS`, `Colors`, `Slot` (Tasks 1–4)
- Produces:
  - `type BodyKey = 'average' | 'tall' | 'round' | 'kid'`
  - `BODIES: Record<BodyKey, { name: string; size: [number, number, number]; head: number }>`
  - `interface Outfit { mask: string; top: string | null; bottom: string | null; dress: string | null; shoes: string; extra: string | null; colors: Record<string, Colors>; body: BodyKey }`
  - `DEFAULT_OUTFIT: Outfit`, `normalize(o: unknown): Outfit`, `worn(o: Outfit): string[]` (the part keys, in draw order), `colorsOf(o: Outfit, key: string): Colors`, `skinRequest(o: Outfit): { sleeve: number | null; legsFrom: number }`, `strideOf(o: Outfit): number`, `randomOutfit(rand?: () => number): Outfit`, `loadOutfit(): Outfit`, `saveOutfit(o: Outfit): void`, `STORE_KEY`

- [ ] **Step 1: Add the failing checks**

In `scripts/vestidor/check.mjs`, before `} finally {`, add:

```js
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
```

- [ ] **Step 2: Run to see them fail**

Run: `node scripts/vestidor/check.mjs`
Expected: an error loading `/src/pinata/prototype/vestidor/outfit.ts`.

- [ ] **Step 3: Write the outfit**

Create `src/pinata/prototype/vestidor/outfit.ts`:

```ts
// PROTOTYPE — the gardener's outfit: which part in each slot, each part's colours, the body shape; kept in the browser
// (localStorage) until the game saves properly. A dress fills the top and bottom slots; everything read back is
// normalised, so a stale or hand-edited value can't break the page.
import type { Colors, Slot } from './contract'
import { PARTS } from './parts'

export type BodyKey = 'average' | 'tall' | 'round' | 'kid'
/** sizes as ../gente's Motion.size ([depth, height, width]); `head` scales the mask (a child's is relatively bigger) */
export const BODIES: Record<BodyKey, { name: string; size: [number, number, number]; head: number }> = {
  average: { name: 'Mediano', size: [1, 1, 1], head: 1 },
  tall: { name: 'Alto', size: [0.9, 1.12, 0.9], head: 1 },
  round: { name: 'Redondo', size: [1.1, 0.8, 1.12], head: 1 },
  kid: { name: 'Niño', size: [0.64, 0.64, 0.66], head: 1.35 },
}

export interface Outfit {
  mask: string
  top: string | null
  bottom: string | null
  dress: string | null
  shoes: string
  extra: string | null
  /** per part key; a part without an entry wears its own colours */
  colors: Record<string, Colors>
  body: BodyKey
}

export const DEFAULT_OUTFIT: Outfit = {
  mask: 'pinatero.estrella',
  top: 'pinatero.camisa',
  bottom: 'pinatero.pantalon',
  dress: null,
  shoes: 'pinatero.huaraches',
  extra: 'pinatero.mandil',
  colors: {},
  body: 'average',
}

export const STORE_KEY = 'jardin:gardener:v1'

export const partsIn = (slot: Slot) => Object.values(PARTS).filter((p) => p.slot === slot)
const is = (key: unknown, slot: Slot) => typeof key === 'string' && PARTS[key]?.slot === slot
const hex = /^#[0-9a-f]{6}$/i

export function normalize(v: unknown): Outfit {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<Record<keyof Outfit, unknown>>
  const d = DEFAULT_OUTFIT
  const dress = is(o.dress, 'dress') ? (o.dress as string) : null
  const colors: Record<string, Colors> = {}
  if (o.colors && typeof o.colors === 'object')
    for (const [k, c] of Object.entries(o.colors as Record<string, unknown>))
      if (PARTS[k] && Array.isArray(c) && c.length === 3 && c.every((x) => typeof x === 'string' && hex.test(x))) colors[k] = c as Colors
  return {
    mask: is(o.mask, 'mask') ? (o.mask as string) : d.mask,
    top: dress ? null : is(o.top, 'top') ? (o.top as string) : d.top,
    bottom: dress ? null : is(o.bottom, 'bottom') ? (o.bottom as string) : d.bottom,
    dress,
    shoes: is(o.shoes, 'shoes') ? (o.shoes as string) : d.shoes,
    extra: o.extra === null ? null : is(o.extra, 'extra') ? (o.extra as string) : d.extra,
    colors,
    body: typeof o.body === 'string' && o.body in BODIES ? (o.body as BodyKey) : d.body,
  }
}

/** the part keys worn, innermost first (the order they're drawn in) */
export const worn = (o: Outfit): string[] => [o.bottom, o.dress, o.top, o.shoes, o.extra, o.mask].filter((k): k is string => !!k)

export const colorsOf = (o: Outfit, key: string): Colors => o.colors[key] ?? PARTS[key]!.colors

export function skinRequest(o: Outfit): { sleeve: number | null; legsFrom: number } {
  const upper = PARTS[o.dress ?? o.top ?? '']
  const lower = PARTS[o.dress ?? o.bottom ?? '']
  return { sleeve: upper ? (upper.sleeve ?? null) : null, legsFrom: lower?.legsFrom ?? 0.75 }
}

export const strideOf = (o: Outfit) => PARTS[o.dress ?? o.bottom ?? '']?.stride ?? 1

export function randomOutfit(rand: () => number = Math.random): Outfit {
  const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)]!
  const dresses = partsIn('dress')
  const dress = dresses.length && rand() < 0.3 ? pick(dresses).key : null
  const bodies = Object.keys(BODIES) as BodyKey[]
  return normalize({
    mask: pick(partsIn('mask')).key,
    top: dress ? null : pick(partsIn('top')).key,
    bottom: dress ? null : pick(partsIn('bottom')).key,
    dress,
    shoes: pick(partsIn('shoes')).key,
    extra: rand() < 0.25 ? null : pick(partsIn('extra')).key,
    colors: {},
    body: pick(bodies),
  })
}

export function loadOutfit(): Outfit {
  try {
    const raw = globalThis.localStorage?.getItem(STORE_KEY)
    return raw ? normalize(JSON.parse(raw)) : DEFAULT_OUTFIT
  } catch {
    return DEFAULT_OUTFIT
  }
}

export function saveOutfit(o: Outfit) {
  try {
    globalThis.localStorage?.setItem(STORE_KEY, JSON.stringify(o))
  } catch {
    // private mode or storage blocked: the outfit lasts until the page closes
  }
}
```

- [ ] **Step 4: Run the checks to see them pass**

Run: `node scripts/vestidor/check.mjs`
Expected: every check `ok`.

- [ ] **Step 5: Typecheck and commit**

```bash
npx tsc --noEmit 2>&1 | grep -v cascabel
git add src/pinata/prototype/vestidor/outfit.ts scripts/vestidor/check.mjs
git commit -m "$(printf "Vestidor: the outfit (slots, colours, body shape), normalised and kept in the browser\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>")"
```

---

### Task 7: Drawing an outfit (`Dressed`) and the route

**Files:**
- Modify: `src/pinata/prototype/gente/GenteStage.tsx` (export `useRoomEnv`, `shadowTexture`)
- Create: `src/pinata/prototype/vestidor/Dressed.tsx`
- Create: `src/pinata/prototype/vestidor/VestidorStage.tsx` (a first, bare stage; the controls come in Task 8)
- Create: `src/pinata/prototype/vestidor/Vestidor.module.css`
- Create: `src/routes/prototype.vestidor.tsx`
- Create: `scripts/vestidor/shots.mjs`

**Interfaces:**
- Consumes: `useBaked('vestidor', req)`, `LOOKS`, `skinMaterial`, `colorUniforms`, `setColors`, `Outfit`, `worn`, `colorsOf`, `skinRequest`, `strideOf`, `BODIES`
- Produces:
  - `<Dressed outfit={Outfit} anim={AnimControls} freeze?={boolean} />`: renders the figure at its own origin, facing +x, feet on y = 0
  - route `/prototype/vestidor`, search params `?shot=1` (hides the UI for screenshots) and `?o=<base64 JSON outfit>` (open that outfit)

- [ ] **Step 1: Export the room lights and the ground shadow from GenteStage**

In `src/pinata/prototype/gente/GenteStage.tsx`, change `function shadowTexture() {` to `export function shadowTexture() {` and `function useRoomEnv() {` to `export function useRoomEnv() {`.

- [ ] **Step 2: Write `Dressed`**

Create `src/pinata/prototype/vestidor/Dressed.tsx`:

```tsx
// PROTOTYPE — an outfit, drawn: the skin for its sleeve and hem, then each part it wears (fetched baked, see
// ../paper/bake.ts), all skinned to one skeleton built here from BONES; each part painted with its colours (uniforms,
// so recolouring needs no rebuild); posed each frame from the shared clips (../humano/pose.ts) with the bottom's
// stride; the painted eyes of the mask, if it has them, glancing and blinking; scaled to the body shape (a child's mask
// relatively bigger). Until every piece has arrived it shows nothing.
import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { type AnimControls, advance } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { riggedFlaps } from '../paper/flaps'
import { BONES, handFrame } from '../humano/body'
import { CLIPS, FROZEN, type HumanoClip, applyPose, eyesAt } from '../humano/pose'
import type { PaintedEyes } from '../humano/paint'
import { useRoomEnv } from '../gente/GenteStage'
import type { Fragment } from './contract'
import { BODIES, type Outfit, colorsOf, skinRequest, strideOf, worn } from './outfit'
import { type ColorUniforms, colorUniforms, setColors } from './paint/colors'
import { LOOKS, skinMaterial } from './paint'

const CURL = { R: handFrame(1).curl, L: handFrame(-1).curl }

/** the bones, at rest, under one group, and the skeleton binding them */
function rig() {
  const g = new THREE.Group()
  const byName = new Map(BONES.map((b, i) => [b.name, i]))
  const bones = BONES.map((b) => Object.assign(new THREE.Bone(), { name: b.name }))
  const rest = BONES.map((b) => {
    const pp = b.parent ? BONES[byName.get(b.parent)!]!.pivot : [0, 0, 0]
    return new THREE.Vector3(b.pivot[0] - pp[0]!, b.pivot[1] - pp[1]!, b.pivot[2] - pp[2]!)
  })
  BONES.forEach((b, i) => {
    bones[i]!.position.copy(rest[i]!)
    if (b.parent) bones[byName.get(b.parent)!]!.add(bones[i]!)
  })
  g.add(bones[0]!)
  g.updateMatrixWorld(true)
  return { g, bones, rest, byName, skeleton: new THREE.Skeleton(bones) }
}

/** one fragment's meshes and fringes, bound to the rig */
function attach(r: ReturnType<typeof rig>, frag: Fragment, mats: Record<string, THREE.Material>) {
  const objects: THREE.Object3D[] = []
  for (const p of frag.pieces) {
    const m = new THREE.SkinnedMesh(p.geo, mats[p.key] ?? new THREE.MeshNormalMaterial())
    m.bind(r.skeleton, new THREE.Matrix4())
    m.frustumCulled = false
    objects.push(m)
  }
  const flaps = riggedFlaps(
    frag.fringes.map((f) => {
      const i = r.byName.get(f.bone)!
      const at = new THREE.Group()
      const pv = BONES[i]!.pivot
      at.position.set(-pv[0], -pv[1], -pv[2])
      r.bones[i]!.add(at)
      objects.push(at)
      return { flaps: f.flaps, look: f.look, parent: at }
    }),
  )
  objects.push(...flaps)
  for (const o of objects) if (!(o.parent instanceof THREE.Bone)) r.g.add(o)
  return () => {
    for (const o of objects) o.removeFromParent()
    for (const f of flaps) {
      f.geometry.dispose()
      ;(f.material as THREE.Material).dispose()
    }
  }
}

/** one worn part: fetched, painted with its colours, attached to the rig while mounted */
function Part({ r, partKey, colors, eyes }: { r: ReturnType<typeof rig>; partKey: string; colors: ColorUniforms; eyes: { current: PaintedEyes | null } }) {
  const frag = useBaked('vestidor', { part: partKey })
  const env = useRoomEnv()
  const painted = useMemo(() => LOOKS[partKey]!.paint(env, colors), [partKey, env, colors])
  useEffect(() => {
    if (!frag) return
    if (painted.eyes) eyes.current = painted.eyes
    const detach = attach(r, frag, painted.mats)
    return () => {
      detach()
      if (eyes.current === painted.eyes) eyes.current = null
    }
  }, [r, frag, painted, eyes])
  useEffect(() => () => Object.values(painted.mats).forEach((m) => m.dispose()), [painted])
  return null
}

function Skin({ r, sleeve, legsFrom }: { r: ReturnType<typeof rig>; sleeve: number | null; legsFrom: number }) {
  const frag = useBaked('vestidor', { skin: { sleeve, legsFrom } })
  const mat = useMemo(skinMaterial, [])
  useEffect(() => (frag ? attach(r, frag, { skin: mat }) : undefined), [r, frag, mat])
  useEffect(() => () => mat.dispose(), [mat])
  return null
}

export function Dressed({ outfit, anim, freeze = false }: { outfit: Outfit; anim: AnimControls; freeze?: boolean }) {
  const r = useMemo(rig, [])
  const eyes = useMemo(() => ({ current: null as PaintedEyes | null }), [])
  // one set of colour uniforms per part, kept for the page's life, updated in place when the colours change
  const uniforms = useMemo(() => new Map<string, ColorUniforms>(), [])
  const parts = worn(outfit)
  for (const k of parts) {
    const c = colorsOf(outfit, k)
    const u = uniforms.get(k)
    if (u) setColors(u, c)
    else uniforms.set(k, colorUniforms(c))
  }
  const skin = skinRequest(outfit)
  const body = BODIES[outfit.body]
  useEffect(() => void r.g.scale.set(...body.size), [r, body])
  const head = r.byName.get('head')!
  useFrame((_, dt) => {
    advance(anim, dt)
    const clip = (anim.clip in CLIPS ? anim.clip : 'idle') as HumanoClip
    const a = { arms: 1, legs: strideOf(outfit), body: 1, head: 1, hands: 1, rate: 1 }
    applyPose(r.bones, BONES.map((b) => b.name), r.rest, freeze ? FROZEN : CLIPS[clip](anim.time, a), CURL)
    r.bones[head]!.scale.setScalar(body.head)
    const e = eyes.current
    if (e) {
      const at = freeze ? { look: [0, 0], blink: 0 } : eyesAt(anim.time, 1)
      e.look.set(at.look[0]!, at.look[1]!)
      e.blink.value = at.blink
    }
  })
  return (
    <>
      <primitive object={r.g} />
      <Skin r={r} sleeve={skin.sleeve} legsFrom={skin.legsFrom} />
      {parts.map((k) => (
        <Part key={k} r={r} partKey={k} colors={uniforms.get(k)!} eyes={eyes} />
      ))}
    </>
  )
}
```

Note on plain materials (the huaraches' sole): `plainFrom` in Task 5 sets the colour once. To keep it in step with recolouring, in `Part`, after `const painted = …`, add:

```tsx
  useFrame(() => {
    for (const m of Object.values(painted.mats))
      if (m instanceof THREE.MeshStandardMaterial && m.userData.colorFrom) {
        const v = colors[m.userData.colorFrom as keyof ColorUniforms].value
        m.color.setRGB(v.x, v.y, v.z, THREE.SRGBColorSpace)
      }
  })
```

- [ ] **Step 3: Write the bare stage, the CSS and the route**

Create `src/pinata/prototype/vestidor/Vestidor.module.css`:

```css
/* PROTOTYPE — the Vestidor: the gardener on a plinth, the wardrobe in a panel beside it (under it on a phone). */
.page {
  position: fixed;
  inset: 0;
  display: grid;
  grid-template-columns: 1fr minmax(280px, 360px);
  background: #f6d9c4;
}

.stage {
  position: relative;
  min-height: 0;
}

.panel {
  overflow-y: auto;
  padding: 14px 14px 20px;
  background: rgb(255 255 255 / 0.9);
  color: #2b1d16;
  font: 500 13px/1.35 system-ui, sans-serif;
}

@media (max-width: 700px), (orientation: portrait) {
  .page {
    grid-template-columns: 1fr;
    grid-template-rows: 55vh 1fr;
  }
}
```

Create `src/pinata/prototype/vestidor/VestidorStage.tsx`:

```tsx
// PROTOTYPE — the Vestidor (docs/superpowers/specs/2026-09-26-character-builder-design.md): the gardener, dressed in
// the outfit being made, on a slowly turning plinth. This first version only shows it; the wardrobe controls come next.
import { useMemo } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import type { AnimControls } from '../paper/AnimPanel'
import { Dressed } from './Dressed'
import type { Outfit } from './outfit'
import s from './Vestidor.module.css'

export function VestidorStage({ outfit, shot }: { outfit: Outfit; shot: boolean }) {
  const anim = useMemo<AnimControls>(() => ({ playing: true, speed: 1, time: 0, clip: 'idle', values: {}, stats: { triangles: 0, calls: 0 }, wire: false }), [])
  return (
    <div className={s.page} style={shot ? { gridTemplateColumns: '1fr', gridTemplateRows: '1fr' } : undefined}>
      <div className={s.stage}>
        <Canvas flat dpr={[1, 2]} camera={{ position: [3.2, 1.5, 1.6], fov: 30, near: 0.05, far: 50 }}>
          <color attach="background" args={['#f6d9c4']} />
          <ambientLight intensity={0.6} />
          <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
          <directionalLight position={[4, 6, 3]} intensity={2.1} />
          <Dressed outfit={outfit} anim={anim} freeze={shot} />
          <OrbitControls target={[0, 0.95, 0]} enablePan={false} minDistance={1.2} maxDistance={6} />
        </Canvas>
      </div>
      {!shot && <aside className={s.panel} aria-label="Vestidor" />}
    </div>
  )
}
```

Create `src/routes/prototype.vestidor.tsx`:

```tsx
// PROTOTYPE — throwaway; lives on the prototype/pinata-animals branch only.
// The Vestidor: make your gardener (docs/superpowers/specs/2026-09-26-character-builder-design.md).
// ?shot=1 hides the controls and holds a still pose (screenshots) · ?o=<base64 JSON outfit> opens that outfit.
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { VestidorStage } from '~/pinata/prototype/vestidor/VestidorStage'
import { loadOutfit, normalize } from '~/pinata/prototype/vestidor/outfit'

export const Route = createFileRoute('/prototype/vestidor')({
  validateSearch: z.object({ shot: z.coerce.boolean().catch(false), o: z.string().optional().catch(undefined) }),
  head: () => ({ meta: [{ title: 'Vestidor — prototype' }] }),
  ssr: false,
  component: Vestidor,
})

function Vestidor() {
  const { shot, o } = Route.useSearch()
  const outfit = o ? normalize(JSON.parse(atob(o))) : loadOutfit()
  return <VestidorStage outfit={outfit} shot={shot} />
}
```

- [ ] **Step 4: Write the screenshot script**

Create `scripts/vestidor/shots.mjs`:

```js
// PROTOTYPE tooling — Vestidor screenshots (docs/superpowers/plans/2026-09-26-vestidor-character-builder.md).
// Needs the dev server on :3003. usage:
//   node scripts/vestidor/shots.mjs <out-dir> default            the default outfit
//   node scripts/vestidor/shots.mjs <out-dir> combos             every mask × top × bottom × extra (shoes fixed)
//   node scripts/vestidor/shots.mjs <out-dir> originals          the Piñatero and the Curandera: the gente page and
//                                                                their outfit here, side by side, for before/after
// Exits 1 on any page error or console error.
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'

const BASE = process.env.PINATA_URL ?? 'http://localhost:3003'
const [out, mode = 'default'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] })
let errors = 0

const outfitUrl = (o) => `${BASE}/prototype/vestidor?shot=1&o=${encodeURIComponent(Buffer.from(JSON.stringify(o)).toString('base64'))}`
async function shoot(url, file) {
  const p = await browser.newPage({ viewport: { width: 700, height: 900 } })
  p.on('pageerror', (e) => (errors++, console.log(file, 'pageerror', e.message)))
  p.on('console', (m) => m.type() === 'error' && (errors++, console.log(file, 'console', m.text().slice(0, 300))))
  await p.goto(url)
  // every part is fetched from the bake endpoint; the first time each is built (seconds), then it's cached
  await p.waitForLoadState('networkidle', { timeout: 180000 })
  await p.waitForTimeout(1500)
  await p.screenshot({ path: `${out}/${file}.png` })
  await p.close()
  console.log('shot', file)
}

const PARTS = {
  mask: ['pinatero.estrella', 'curandera.sol'],
  top: ['pinatero.camisa', 'curandera.blusa'],
  bottom: ['pinatero.pantalon', 'curandera.enredo'],
  extra: ['pinatero.mandil', 'curandera.rebozo', null],
}
const base = { dress: null, shoes: 'pinatero.huaraches', colors: {}, body: 'average' }

if (mode === 'default') await shoot(`${BASE}/prototype/vestidor?shot=1`, 'default')
if (mode === 'combos')
  for (const mask of PARTS.mask)
    for (const top of PARTS.top)
      for (const bottom of PARTS.bottom)
        for (const extra of PARTS.extra) {
          const name = [mask, top, bottom, extra ?? 'none'].map((k) => k.split('.').pop()).join('-')
          await shoot(outfitUrl({ ...base, mask, top, bottom, extra }), name)
        }
if (mode === 'originals') {
  await shoot(`${BASE}/prototype/gente?variant=pinatero&view=threequarter&freeze=1`, 'pinatero-before')
  await shoot(outfitUrl({ ...base, mask: 'pinatero.estrella', top: 'pinatero.camisa', bottom: 'pinatero.pantalon', extra: 'pinatero.mandil' }), 'pinatero-after')
  await shoot(`${BASE}/prototype/gente?variant=curandera&view=threequarter&freeze=1`, 'curandera-before')
  await shoot(outfitUrl({ ...base, mask: 'curandera.sol', top: 'curandera.blusa', bottom: 'curandera.enredo', extra: 'curandera.rebozo' }), 'curandera-after')
}
await browser.close()
if (errors) process.exit(1)
```

- [ ] **Step 5: Typecheck, then shoot the default outfit**

Run:

```bash
node scripts/css-types.mjs
npx tsc --noEmit 2>&1 | grep -v cascabel
node scripts/vestidor/shots.mjs "$TMPDIR/vestidor" default
```

Expected: typecheck prints nothing; the shot script prints `shot default` and exits 0. Open `$TMPDIR/vestidor/default.png`: the Piñatero's outfit (star mask, striped shirt tucked into indigo trousers, the apron, huaraches) on bare arms and shins, standing still. If the figure is missing, the page logged why (a console error fails the script).

- [ ] **Step 6: Before/after against the originals**

Run: `node scripts/vestidor/shots.mjs "$TMPDIR/vestidor" originals`
Expected: four shots, exit 0. Compare each `-before` with its `-after`. The known, intended differences are:
- no stick or herbs in the hands
- the shirt is tucked in, under a waistband
- the Curandera's rebozo ends hang a little further out
- the apron's skirt flares a little more

Anything else that differs, such as a missing piece, skin showing through or a wrong colour, is a bug: fix it before committing.

- [ ] **Step 7: Commit**

```bash
git add src/pinata/prototype/gente/GenteStage.tsx src/pinata/prototype/vestidor/Dressed.tsx src/pinata/prototype/vestidor/VestidorStage.tsx src/pinata/prototype/vestidor/Vestidor.module.css src/pinata/prototype/vestidor/Vestidor.module.css.d.ts src/routes/prototype.vestidor.tsx src/routeTree.gen.ts scripts/vestidor/shots.mjs
git commit -m "$(printf 'Vestidor: an outfit drawn on one skeleton from baked parts, and the /prototype/vestidor route\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>')"
```

(`src/routeTree.gen.ts` is regenerated by the dev server when the route file appears; if `git diff src/routeTree.gen.ts` shows changes from other sessions' routes too, commit it anyway: it's generated from the files on disk.)

---

### Task 8: The Vestidor's controls

**Files:**
- Modify: `src/pinata/prototype/vestidor/VestidorStage.tsx`
- Modify: `src/pinata/prototype/vestidor/Vestidor.module.css`
- Modify: `src/routes/prototype.vestidor.tsx`

**Interfaces:**
- Consumes: `Outfit`, `partsIn`, `normalize`, `randomOutfit`, `saveOutfit`, `colorsOf`, `BODIES`, `PARTS`; `PerfProbe`, `PerfPanel`, `usePerf` from `../jardin/perf`
- Produces: `VestidorStage({ initial, shot, onDone })` where `onDone?: () => void` returns to the jardín

- [ ] **Step 1: Write the controls**

Replace `src/pinata/prototype/vestidor/VestidorStage.tsx` with:

```tsx
// PROTOTYPE — the Vestidor (docs/superpowers/specs/2026-09-26-character-builder-design.md): the gardener, dressed in
// the outfit being made, turning on a plinth; beside it (under it on a phone) one row per slot with ◀ ▶, three colour
// chips per part from a Saner palette, the body shapes, Idle / Walk, Sorpréndeme (a random outfit), and the perf panel
// (P). Every change is saved, and the jardín's gardener wears it.
import { useMemo, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import type { AnimControls } from '../paper/AnimPanel'
import { PerfPanel, PerfProbe, usePerf } from '../jardin/perf'
import type { Colors, Slot } from './contract'
import { Dressed } from './Dressed'
import { BODIES, type BodyKey, type Outfit, colorsOf, normalize, partsIn, randomOutfit, saveOutfit } from './outfit'
import { PARTS } from './parts'
import s from './Vestidor.module.css'

/** a Saner-style palette: saturated pinks and magentas, vermilion, purple, jaguar yellow, turquoise, and the grounds */
const PALETTE = ['#e8488a', '#c72970', '#e8452c', '#f28c1b', '#f5c22b', '#8e5bd6', '#22b3b0', '#2fb5ad', '#212b61', '#303d6b', '#43c03c', '#f5ebd6', '#f7f5ed', '#7a4a26', '#1d1a1c', '#dbcca8']
const SLOT_ROWS: { slot: Slot; label: string; optional: boolean }[] = [
  { slot: 'mask', label: 'Máscara', optional: false },
  { slot: 'top', label: 'Arriba', optional: false },
  { slot: 'bottom', label: 'Abajo', optional: false },
  { slot: 'dress', label: 'Vestido', optional: true },
  { slot: 'shoes', label: 'Zapatos', optional: false },
  { slot: 'extra', label: 'Encima', optional: true },
]

/** turns the figure slowly while nobody's dragging */
function Plinth({ children, spin }: { children: React.ReactNode; spin: boolean }) {
  const g = useMemo(() => new THREE.Group(), [])
  useFrame((_, dt) => void (spin && (g.rotation.y += dt * 0.35)))
  return <primitive object={g}>{children}</primitive>
}

export function VestidorStage({ initial, shot, onDone }: { initial: Outfit; shot: boolean; onDone?: () => void }) {
  const [outfit, setOutfitState] = useState(initial)
  const [clip, setClip] = useState<'idle' | 'walk'>('idle')
  const [spin, setSpin] = useState(!shot)
  const perf = usePerf()
  const anim = useMemo<AnimControls>(() => ({ playing: true, speed: 1, time: 0, clip: 'idle', values: {}, stats: { triangles: 0, calls: 0 }, wire: false }), [])
  anim.clip = clip
  const setOutfit = (o: Outfit) => {
    const n = normalize(o)
    setOutfitState(n)
    saveOutfit(n)
  }
  const step = (slot: Slot, optional: boolean, d: number) => {
    const list: (string | null)[] = [...(optional ? [null] : []), ...partsIn(slot).map((p) => p.key)]
    const current = outfit[slot]
    const next = list[(list.indexOf(current) + d + list.length) % list.length] ?? null
    // a dress takes the top and bottom slots; choosing a top or bottom takes the dress off
    if (slot === 'dress') setOutfit({ ...outfit, dress: next, top: next ? null : (outfit.top ?? partsIn('top')[0]!.key), bottom: next ? null : (outfit.bottom ?? partsIn('bottom')[0]!.key) })
    else setOutfit({ ...outfit, [slot]: next, ...(slot === 'top' || slot === 'bottom' ? { dress: null } : {}) })
  }
  const recolor = (key: string, i: 0 | 1 | 2, c: string) => {
    const now = [...colorsOf(outfit, key)] as Colors
    now[i] = c
    setOutfit({ ...outfit, colors: { ...outfit.colors, [key]: now } })
  }

  return (
    <div className={s.page} data-shot={shot}>
      <div className={s.stage} onPointerDown={() => setSpin(false)}>
        <Canvas flat dpr={[1, 2]} camera={{ position: [3.2, 1.5, 1.6], fov: 30, near: 0.05, far: 50 }}>
          <color attach="background" args={['#f6d9c4']} />
          <ambientLight intensity={0.6} />
          <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
          <directionalLight position={[4, 6, 3]} intensity={2.1} />
          <Plinth spin={spin}>
            <Dressed outfit={outfit} anim={anim} freeze={shot} />
          </Plinth>
          <mesh rotation-x={-Math.PI / 2} position={[0, -0.01, 0]}>
            <circleGeometry args={[0.6, 48]} />
            <meshStandardMaterial color="#e8c3a8" roughness={1} />
          </mesh>
          <OrbitControls target={[0, 0.95, 0]} enablePan={false} minDistance={1.2} maxDistance={6} />
          <PerfProbe perf={perf} />
        </Canvas>
      </div>
      {!shot && (
        <aside className={s.panel} aria-label="Vestidor">
          <header className={s.head}>
            <strong>Vestidor</strong>
            {onDone && (
              <button type="button" className={s.done} onClick={onDone}>
                Al jardín →
              </button>
            )}
          </header>
          {SLOT_ROWS.map(({ slot, label, optional }) => {
            const key = outfit[slot]
            if (!partsIn(slot).length) return null
            const part = key ? PARTS[key] : null
            return (
              <section key={slot} className={s.slot}>
                <div className={s.row}>
                  <span className={s.label}>{label}</span>
                  <button type="button" aria-label={`${label}: anterior`} onClick={() => step(slot, optional, -1)}>
                    ◀
                  </button>
                  <span className={s.name}>{part ? part.name : '—'}</span>
                  <button type="button" aria-label={`${label}: siguiente`} onClick={() => step(slot, optional, 1)}>
                    ▶
                  </button>
                </div>
                {part && (
                  <div className={s.colors}>
                    {([0, 1, 2] as const).map((i) => (
                      <div key={i} className={s.swatches} role="radiogroup" aria-label={`${part.name}: color ${i + 1}`}>
                        {PALETTE.map((c) => (
                          <button key={c} type="button" role="radio" aria-checked={colorsOf(outfit, part.key)[i] === c} className={s.swatch} style={{ background: c }} onClick={() => recolor(part.key, i, c)} />
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )
          })}
          <section className={s.slot}>
            <span className={s.label}>Cuerpo</span>
            <div className={s.chips}>
              {(Object.keys(BODIES) as BodyKey[]).map((b) => (
                <button key={b} type="button" aria-pressed={outfit.body === b} onClick={() => setOutfit({ ...outfit, body: b })}>
                  {BODIES[b].name}
                </button>
              ))}
            </div>
          </section>
          <div className={s.chips}>
            <button type="button" aria-pressed={clip === 'idle'} onClick={() => setClip('idle')}>
              Quieto
            </button>
            <button type="button" aria-pressed={clip === 'walk'} onClick={() => setClip('walk')}>
              Caminando
            </button>
            <button type="button" className={s.random} onClick={() => setOutfit(randomOutfit())}>
              ✨ Sorpréndeme
            </button>
          </div>
        </aside>
      )}
      {!shot && <PerfPanel perf={perf} />}
    </div>
  )
}
```

Append to `src/pinata/prototype/vestidor/Vestidor.module.css`:

```css
.page[data-shot='true'] {
  grid-template-columns: 1fr;
  grid-template-rows: 1fr;
}

.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
  font-size: 16px;
}

.done,
.random {
  padding: 6px 12px;
  border: 0;
  border-radius: 999px;
  background: #e8488a;
  color: #fff;
  font: 700 13px system-ui, sans-serif;
  cursor: pointer;
}

.slot {
  display: grid;
  gap: 6px;
  padding: 8px 0;
  border-bottom: 1px solid rgb(43 29 22 / 0.12);
}

.row {
  display: grid;
  grid-template-columns: 70px 32px 1fr 32px;
  align-items: center;
  gap: 6px;
}

.row button {
  height: 32px;
  border: 0;
  border-radius: 50%;
  background: #2b1d16;
  color: #fff;
  cursor: pointer;
}

.label {
  font-weight: 700;
}

.name {
  text-align: center;
}

.colors {
  display: grid;
  gap: 4px;
}

.swatches {
  display: flex;
  flex-wrap: wrap;
  gap: 3px;
}

.swatch {
  width: 18px;
  height: 18px;
  border: 2px solid transparent;
  border-radius: 50%;
  cursor: pointer;
}

.swatch[aria-checked='true'] {
  border-color: #2b1d16;
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding-top: 8px;
}

.chips button[aria-pressed] {
  padding: 5px 10px;
  border: 1px solid rgb(43 29 22 / 0.25);
  border-radius: 999px;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.chips button[aria-pressed='true'] {
  border-color: #2b1d16;
  background: #2b1d16;
  color: #fff;
}
```

In `src/routes/prototype.vestidor.tsx`, replace the `Vestidor` component with:

```tsx
function Vestidor() {
  const { shot, o } = Route.useSearch()
  const navigate = useNavigate()
  const outfit = o ? normalize(JSON.parse(atob(o))) : loadOutfit()
  return <VestidorStage initial={outfit} shot={shot} onDone={() => navigate({ to: '/prototype/jardin' })} />
}
```

and change the router import to `import { createFileRoute, useNavigate } from '@tanstack/react-router'`.

- [ ] **Step 2: Typecheck**

Run:

```bash
node scripts/css-types.mjs
npx tsc --noEmit 2>&1 | grep -v cascabel
```

Expected: nothing printed.

- [ ] **Step 3: Check it in a browser**

Open `http://localhost:3003/prototype/vestidor` (the Browser pane, or headless Chrome if the pane is hidden). Check each of these works:

1. ◀ ▶ on Máscara swaps the star for the sun.
2. ▶ on Abajo swaps the trousers for the enredo, and the bare shins shorten to below the skirt.
3. A colour chip under Arriba recolours the shirt's stripes at once, with no reload.
4. Niño shrinks the figure and enlarges its mask.
5. Caminando walks it in place.
6. Sorpréndeme changes the outfit.
7. After a reload, the last outfit is still there.
8. In a 375×812 viewport, the controls sit under the model.

- [ ] **Step 4: Every combination**

Run: `node scripts/vestidor/shots.mjs "$TMPDIR/vestidor" combos`
Expected: 24 shots, exit 0. Look through them for skin or a lower layer poking through, a gap at the waist, and a rebozo or apron sunk into a skirt. Fix any clash in the contract's constants or the part (not with per-combination special cases), then rerun the checks (`node scripts/vestidor/check.mjs`) and these shots.

- [ ] **Step 5: Commit**

```bash
git add src/pinata/prototype/vestidor/VestidorStage.tsx src/pinata/prototype/vestidor/Vestidor.module.css src/pinata/prototype/vestidor/Vestidor.module.css.d.ts src/routes/prototype.vestidor.tsx
git commit -m "$(printf 'Vestidor: the wardrobe controls (slots, colours, body shape, Sorpréndeme), saved in the browser\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>')"
```

---

### Task 9: The jardín's gardener wears your outfit

**Files:**
- Modify: `src/pinata/prototype/jardin/gardener.tsx`
- Modify: `src/pinata/prototype/jardin/Garden.tsx`
- Modify: `docs/game-vision.md`

**Interfaces:**
- Consumes: `Dressed`, `loadOutfit` (Tasks 6–7)
- Produces: the jardín draws the saved outfit; a **Vestidor** button (toolbar, explore mode) goes to `/prototype/vestidor`

- [ ] **Step 1: Dress the gardener**

In `src/pinata/prototype/jardin/gardener.tsx`:
- replace the imports `import { GenteBody } from '../gente/GenteStage'` and `import type { GenteVariant } from '../gente/gente'` with:

```ts
import { Dressed } from '../vestidor/Dressed'
import { loadOutfit } from '../vestidor/outfit'
```

- remove the `variant = 'pinatero',` parameter and its `variant?: GenteVariant` type line from `Gardener`'s props
- add, at the top of `Gardener`'s body: `const outfit = useMemo(loadOutfit, [])`
- replace `<GenteBody variant={variant} anim={anim} freeze={false} />` with `<Dressed outfit={outfit} anim={anim} />`
- in the file's header comment, replace `One of the gente studies (the Piñatero, the garden's host) until there's a character builder.` with `Dressed in the outfit made in the Vestidor (../vestidor), kept in the browser.`

- [ ] **Step 2: Add the Vestidor button**

In `src/pinata/prototype/jardin/Garden.tsx`:
- add `import { useNavigate } from '@tanstack/react-router'` with the other imports
- inside `Garden`, after `const explore = mode === 'explore'`, add `const navigate = useNavigate()`
- in the toolbar (`<div className={s.bar} role="toolbar" …>`), right after the mode button's closing `</button>`, add:

```tsx
        {explore && (
          <button type="button" className={s.slot} onClick={() => navigate({ to: '/prototype/vestidor' })}>
            <span className={s.swatch}>🎭</span>
            Vestidor
            <span className={s.key}>V</span>
          </button>
        )}
```

- in `useHotkeys`, after the `if (k === 'b' …)` line, add: `if (k === 'v' && explore && !bench) navigate({ to: '/prototype/vestidor' })`

- [ ] **Step 3: Typecheck and check in a browser**

Run: `npx tsc --noEmit 2>&1 | grep -v cascabel`
Expected: nothing printed.

Then walk through the round trip:
1. Open `http://localhost:3003/prototype/vestidor` and pick a distinctive outfit: the sun mask, the blouse, the enredo, the rebozo, kid body.
2. Press **Al jardín →**. The gardener in explore mode wears that outfit and walks with the enredo's shorter stride.
3. Press **V**, and the Vestidor opens.

- [ ] **Step 4: Update the vision doc**

In `docs/game-vision.md`, replace the paragraph starting `**The player is both** (decided after round 7):` with:

```markdown
**The player is both** (decided after round 7): a Viva Piñata-style **cursor** in garden edit mode, and a **gardener**
character when exploring or walking round the farm. The gardener is made in the **Vestidor** (`/prototype/vestidor`):
a mask, a top or a dress, a bottom, shoes and an extra layer, each recoloured, on one of four body shapes, mixed and
matched from parts ported from the `gente` characters (the Piñatero's and the Curandera's so far). The outfit is kept
in the browser until the game saves properly.
```

- [ ] **Step 5: Commit**

```bash
git add src/pinata/prototype/jardin/gardener.tsx src/pinata/prototype/jardin/Garden.tsx docs/game-vision.md
git commit -m "$(printf "Jardín: the gardener wears the outfit made in the Vestidor (V)\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>")"
```

---

## Follow-up plan (not in this one)

The rest of the first stock (spec §2, build-order step 4): the Calavera's sugar-skull mask and printed dress (the first `dress`), and the Luchador's helmet, cape (the first part with an extra bone, the cape's) and boots (the first shoes that cover the shin: skin legs start at the boot top). Write it after Task 9, from what porting the Piñatero and the Curandera taught.
