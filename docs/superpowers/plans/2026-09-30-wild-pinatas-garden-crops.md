# Wild piñatas, part 2b-1: the plot and crops. Implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The garden comes into the park, editable and kept in the save, and food gets grown in it:
- **Editing:** the jardín's editing (sculpting, placing pieces, removing them) works on the park's plot. B switches into it near the plot, with the camera over the plot and the hands' keys off.
- **Saving:** the plot is saved under the save's `'garden'` part, and Reset gives the preset back.
- **Crops:** zanahoria, maíz and cempasúchil are sown by hand (E with seeds in the hand, a new kneel-and-sow clip). They grow over game days and are harvested by hand (E next to a ripe one), giving their food and seeds back.
- **Seeds:** a new game starts with 5 zanahoria, 5 maíz and 3 cempasúchil seeds, and a pouch of seeds lies in each area of the park every day.

**Architecture:**
- **Pure** (tested with `node --test`):
  - `mundo/crops.ts`: the crops' data and growth.
  - `mundo/garden.ts`: `GardenPlot`, the plot's pieces and crops, what's free, and the save. Both pages share it.
  - Additions to `mundo/items.ts` (seeds), `mundo/pickups.ts` (seed pouches, swappable extra spots), `mundo/partida.ts` (the `'garden'` key) and `jardin/terrain.ts` (`restore`).
  - E learns to sow and harvest (`mundo/controls.ts`, `mundo/feeding.ts`).
- **The jardín's editing moves into `jardin/editor.tsx`,** shared by the sandbox and the park: the tools, the sculpting, the tile ghost, the handlers. `jardin/Garden.tsx` moves onto it and `GardenPlot`.
- **Drawing:** `jardin/crops.tsx` draws the crops, reusing the pots' flowers from `pieces.tsx`.
- **The park:**
  - `parque/plot.tsx` becomes the editable garden: the preset, then the save laid over it.
  - `parque/faunaGame.tsx` loads it, saves it, and keeps the tunas and the comedero following it.
  - `parque/Park.tsx` wires in edit mode and the garden clock (game hours).

**Tech Stack:** TypeScript 7 (strict), React 19, @react-three/fiber 9, drei, three 0.186, the repo's crepe cards (`jardin/crepe.ts`), Node 26's test runner, Vite `ssrLoadModule` for the clip checks, plain CSS modules.

**Spec:** [`docs/pinata-logic-and-behaviour.md`](../../pinata-logic-and-behaviour.md), part 2b: decisions 55–58, 61, 68–70, 72, 78 and 85. It builds on part 2a-2 ([`2026-09-30-wild-pinatas-hands.md`](2026-09-30-wild-pinatas-hands.md)).

## Global Constraints

- **Plain CSS modules, never Tailwind.** No new CSS in this plan: the park's garden bar reuses `jardin/Jardin.module.css`'s `.bar`, `.slot`, `.swatch` and `.key`.
- **Pure modules** (everything in `mundo/`, plus `jardin/grid.ts`):
  - They import their siblings **with the `.ts` extension**, and bring types in with `import type`.
  - No `enum`, `namespace` or constructor parameter properties.
  - `jardin/terrain.ts` is loaded by a Node test, so it imports `./grid.ts` with the extension too.
  - `.tsx` files import extensionless.
  - `humano/pose.ts` keeps its extensionless imports and is checked with `scripts/humano/check.mjs`, which loads it through Vite.
- **File headers** follow the repo: `// PROTOTYPE — …` with plain-prose comments and doc comments on exported names. No new dependencies.
- **Other sessions have uncommitted work in this worktree:** `parque/Park.tsx` (a fog switch), `parque/dayPanel.tsx`, `humano/HumanoStage.tsx`, `humano/humans.ts` and the `gente` files. Leave them alone.
  - Change `Park.tsx` only by the patch in Task 7, applied both to the working file and to a HEAD copy that you stage.
  - Stage by explicit path only. Never `git add -A` or `.`, and never `git stash`. Other sessions commit on this branch too.
- **Commit messages** say what was built and what was verified, in plain prose, and end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` (that model name, not another).
- **Checks:**
  - Type-check with `node_modules/.bin/tsc --noEmit -p tsconfig.json`. Only this plan's files must be clean.
  - Run the tests with `pnpm test:fauna`: **140 tests before this plan, 157 after it.**
  - Check the clips with `node scripts/humano/check.mjs`.
- **Links for the user** are whole URLs, e.g. `http://localhost:3003/prototype/parque?fauna=1`.
- **The garden only runs with the game on** (`?fauna=1`). Without it, the park shows the preset plot, which can't be edited, as today.
- **The garden clock is game hours:** `DayClock.day × 24 + DayClock.hours`. The crops' `at`, the pots' `at` and the pots' bloom time (`POT_GROW_H` = 24) in the park all use it. The jardín sandbox keeps its own seconds clock and `GROW_S` = 40.

## File structure

| File | Responsibility |
| --- | --- |
| `mundo/items.ts` (modified) | `SEEDS`, `SeedKey`, `STARTING_SEEDS`, `isSeed`; `isFood` by the food list; a new bag starts with the seeds |
| `mundo/crops.ts` (new) | `CROPS` (zanahoria, maíz, cempasúchil), `CROP_OF`, `Crop`, `growth`, `ripe`, `harvestOf` |
| `parque/foodPieces.ts` (modified) | a paper pouch of seeds for each seed item |
| `jardin/grid.ts` (new) | `PLOT`, `Placed`, `tileCentre`, `tileOf`, `onPlot`: the plot's grid, pure |
| `jardin/terrain.ts` (modified) | `PLOT` from grid.ts; `CELLS`; `Heightfield.restore(h, wall)` |
| `jardin/pieces.tsx` (modified, twice) | Task 2: `Placed` / `tileCentre` from grid.ts. Task 5: `growthOf(p, now, grow)`, `Pieces`' `grow` prop and read-only list, `flowerMeshes` / `putFlowers` shared, redrawn once after growth ends |
| `mundo/garden.ts` (new) | `GardenPlot` (place, remove, sow, harvest, free, blocked, listeners, save), `normalizeGarden` |
| `mundo/partida.ts` (modified) | the `'garden'` key: loaded raw, saved when given, cleared by reset |
| `mundo/pickups.ts` (modified) | a pouch of seeds an area a day; `setExtra` to swap the extra spots |
| `mundo/controls.ts`, `mundo/feeding.ts` (modified) | E sows (seeds in hand, the free tile ahead) and harvests (a ripe crop), at their moment in the clip |
| `humano/pose.ts`, `scripts/humano/check.mjs` (modified) | the `sow` clip (`SOW`) and its checks |
| `jardin/gardener.tsx` (modified) | `'sow'` among the hand actions |
| `jardin/editor.tsx` (new) | the editing tools, `Sculptor`, `groundHit`, `usePlotEditor`, `EditMarks`, `ToolButtons`, `usePlotState` |
| `jardin/Garden.tsx` (replaced) | the sandbox on the shared editor and `GardenPlot` |
| `jardin/facts.ts` (modified) | `readGarden` takes a read-only list |
| `jardin/crops.tsx` (new) | the crops drawn, instanced, grown by the garden clock |
| `parque/plot.tsx` (replaced) | `useParkPlot` (the preset), `restoreGarden`, `gardenSave`, `tunasOf`, `comederoOf`, `PlotView`, `PARK_TOOLS` |
| `parque/faunaGame.tsx` (replaced) | the garden loaded and saved; the tunas and the comedero following it; sowing and harvesting given the garden |
| `parque/parkGrass.tsx` (modified) | tufts laid again when the garden changes |
| `parque/Park.tsx` (patched) | the garden clock, edit mode (B, the bar, the camera, the keys), `PlotView`, the shadows redrawn with the garden |

---

### Task 1: Seeds and crops

**Files:**
- Modify (whole file below): `src/pinata/prototype/mundo/items.ts`, `src/pinata/prototype/mundo/items.test.ts`, `src/pinata/prototype/parque/foodPieces.ts`
- Create: `src/pinata/prototype/mundo/crops.ts`, `src/pinata/prototype/mundo/crops.test.ts`
- Modify (two lines each): `src/pinata/prototype/mundo/controls.test.ts`, `src/pinata/prototype/mundo/feeding.test.ts`

**Interfaces:**
- Produces:
  - `SEEDS = ['semillaZanahoria', 'semillaMaiz', 'semillaCempasuchil']`, `SeedKey`, `ItemKey = FoodKey | SeedKey | 'carta'`, `ITEMS` (foods, then seeds, then carta).
  - `STARTING_SEEDS` (5 / 5 / 3), `isSeed(k)`. `isFood(k)` is now true only for `FOODS`.
  - `newBag()` includes the starting seeds. So does `normalizeBag` of an older save, because it starts from a new bag.
  - `CROP_KINDS`, `CropKey`, `CROPS[k] = { name, days, food, yield, seed }`, `CROP_OF[seed]`.
  - `Crop { id, kind, tx, tz, at }`, `growth(c, now)`, `ripe(c, now)`, `harvestOf(c) → { food, n, seed, seeds }`.
  - `SCALE` and the pieces for the three seed items (a pouch).

Two tests from 2a cycled a bag that now also holds seeds, so each gets its seeds emptied first.

- [ ] **Step 1: Write the failing tests.** Replace `mundo/items.test.ts` with:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SEEDS, STACK, STARTING_CARDS, STARTING_SEEDS, addItem, isFood, isSeed, newBag, normalizeBag, takeItem } from './items.ts'

test('a new bag is empty but for the starting cards and seeds', () => {
  const bag = newBag()
  assert.equal(bag.carta, STARTING_CARDS)
  assert.equal(bag.bellota, 0)
  assert.deepEqual([bag.semillaZanahoria, bag.semillaMaiz, bag.semillaCempasuchil], [5, 5, 3])
})

test('adding stops at the stack, and says how many went in', () => {
  const bag = newBag()
  assert.equal(addItem(bag, 'bellota', 15), 15)
  assert.equal(addItem(bag, 'bellota', 10), STACK - 15)
  assert.equal(bag.bellota, STACK)
  assert.equal(addItem(bag, 'bellota'), 0)
})

test('taking needs enough in the bag', () => {
  const bag = newBag()
  addItem(bag, 'maiz', 2)
  assert.equal(takeItem(bag, 'maiz', 3), false)
  assert.equal(bag.maiz, 2)
  assert.equal(takeItem(bag, 'maiz', 2), true)
  assert.equal(bag.maiz, 0)
})

test('a saved bag is cleaned: unknown items dropped, counts kept whole and in range', () => {
  const bag = normalizeBag({ bellota: 7.8, maiz: -3, tuna: 99, piedra: 4, carta: 'x' })
  assert.equal(bag.bellota, 7)
  assert.equal(bag.maiz, 0)
  assert.equal(bag.tuna, STACK)
  assert.equal(bag.carta, STARTING_CARDS)
  assert.equal((bag as Record<string, number>).piedra, undefined)
  assert.deepEqual(normalizeBag(null), newBag())
})

test('seeds are not food, and a save from before the garden gets the starting seeds', () => {
  for (const k of SEEDS) {
    assert.equal(isSeed(k), true)
    assert.equal(isFood(k), false)
  }
  assert.equal(isFood('semillas'), true)
  assert.equal(isSeed('semillas'), false)
  assert.equal(isFood('carta'), false)
  const bag = normalizeBag({ bellota: 2, carta: 1 })
  for (const k of SEEDS) assert.equal(bag[k], STARTING_SEEDS[k])
  assert.equal(normalizeBag({ semillaMaiz: 0 }).semillaMaiz, 0)
})
```

and create `mundo/crops.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CROPS, CROP_OF, type Crop, growth, harvestOf, ripe } from './crops.ts'

const crop = (kind: Crop['kind'], at = 10, id = 1): Crop => ({ id, kind, tx: 3, tz: 4, at })

test('a crop grows over its game days, and is ripe at the end', () => {
  const z = crop('zanahoria')
  assert.equal(growth(z, 10), 0)
  assert.equal(growth(z, 10 + 24), 0.5)
  assert.equal(ripe(z, 10 + 47), false)
  assert.equal(ripe(z, 10 + 48), true)
  assert.equal(growth(z, 1000), 1)
  assert.equal(growth(z, 0), 0)
  assert.equal(ripe(crop('maiz'), 10 + 71), false)
  assert.equal(ripe(crop('maiz'), 10 + 72), true)
  assert.equal(ripe(crop('cempasuchil'), 10 + 24), true)
})

test('a harvest gives the food and one or two seeds back, the same every time for the same crop', () => {
  const h = harvestOf(crop('zanahoria'))
  assert.deepEqual([h.food, h.n, h.seed], ['zanahoria', 3, 'semillaZanahoria'])
  assert.ok(h.seeds === 1 || h.seeds === 2)
  assert.deepEqual(harvestOf(crop('zanahoria')), h)
  const counts = new Set(Array.from({ length: 40 }, (_, i) => harvestOf(crop('maiz', i, i + 1)).seeds))
  assert.deepEqual([...counts].sort(), [1, 2])
  assert.equal(harvestOf(crop('maiz')).n, 4)
})

test('the cempasúchil gives only seeds, and each seed grows its own crop', () => {
  const h = harvestOf(crop('cempasuchil'))
  assert.equal(h.food, null)
  assert.equal(h.n, 0)
  for (const [seed, kind] of Object.entries(CROP_OF)) assert.equal(CROPS[kind].seed, seed)
})
```

- [ ] **Step 2: Run them and see them fail.** Run `pnpm test:fauna`. Expected: `crops.test.ts` fails with `ERR_MODULE_NOT_FOUND` for `./crops.ts`, and `items.test.ts` fails with a missing export (`SEEDS`).

- [ ] **Step 3: Replace `mundo/items.ts`:**

```ts
// PROTOTYPE — what the gardener can carry (docs/pinata-logic-and-behaviour.md, decisions 32, 34, 36, 58 and 78): the
// foods gathered in the park and grown in the garden, the seeds sown there, and the blank Lotería cards that seal a
// catch. The bag holds up to STACK of each; a new game starts with STARTING_CARDS blank cards and STARTING_SEEDS.
export const FOODS = ['trebol', 'zanahoria', 'maiz', 'semillas', 'bellota', 'tuna'] as const
export type FoodKey = (typeof FOODS)[number]
/** seeds for the garden's crops (crops.ts); `semillas` above is the palo verde's pods, a food */
export const SEEDS = ['semillaZanahoria', 'semillaMaiz', 'semillaCempasuchil'] as const
export type SeedKey = (typeof SEEDS)[number]
export type ItemKey = FoodKey | SeedKey | 'carta'
export const ITEMS: readonly ItemKey[] = [...FOODS, ...SEEDS, 'carta']

export interface ItemInfo {
  name: string
  icon: string
}

export const ITEM_INFO: Record<ItemKey, ItemInfo> = {
  trebol: { name: 'Trébol', icon: '🍀' },
  zanahoria: { name: 'Zanahoria', icon: '🥕' },
  maiz: { name: 'Maíz', icon: '🌽' },
  semillas: { name: 'Semillas de palo verde', icon: '🫘' },
  bellota: { name: 'Bellota', icon: '🌰' },
  tuna: { name: 'Tuna', icon: '🍐' },
  semillaZanahoria: { name: 'Semillas de zanahoria', icon: '🌱' },
  semillaMaiz: { name: 'Semillas de maíz', icon: '🌾' },
  semillaCempasuchil: { name: 'Semillas de cempasúchil', icon: '🌼' },
  carta: { name: 'Carta en blanco', icon: '🃏' },
}

/** the most of one item the bag holds */
export const STACK = 20
/** blank cards a new game starts with */
export const STARTING_CARDS = 5
/** seeds a new game starts with (and an older save without seeds gets, since a bag read from a save starts new) */
export const STARTING_SEEDS: Record<SeedKey, number> = { semillaZanahoria: 5, semillaMaiz: 5, semillaCempasuchil: 3 }

export type Bag = Record<ItemKey, number>

export const isFood = (k: ItemKey): k is FoodKey => (FOODS as readonly string[]).includes(k)
export const isSeed = (k: ItemKey): k is SeedKey => (SEEDS as readonly string[]).includes(k)

export function newBag(): Bag {
  const bag = {} as Bag
  for (const k of ITEMS) bag[k] = 0
  bag.carta = STARTING_CARDS
  for (const k of SEEDS) bag[k] = STARTING_SEEDS[k]
  return bag
}

/** puts up to `n` in the bag, as many as fit under STACK; how many went in */
export function addItem(bag: Bag, k: ItemKey, n = 1): number {
  const room = Math.max(0, STACK - bag[k])
  const put = Math.min(room, Math.max(0, Math.floor(n)))
  bag[k] += put
  return put
}

/** takes `n` out if the bag has that many; whether it did */
export function takeItem(bag: Bag, k: ItemKey, n = 1): boolean {
  if (bag[k] < n) return false
  bag[k] -= n
  return true
}

/** a bag read from a save: unknown items dropped, counts made whole and kept within 0…STACK */
export function normalizeBag(raw: unknown): Bag {
  const bag = newBag()
  if (!raw || typeof raw !== 'object') return bag
  const r = raw as Record<string, unknown>
  for (const k of ITEMS) {
    const v = r[k]
    if (typeof v === 'number' && Number.isFinite(v)) bag[k] = Math.min(STACK, Math.max(0, Math.floor(v)))
  }
  return bag
}
```

- [ ] **Step 4: Create `mundo/crops.ts`:**

```ts
// PROTOTYPE — the garden's crops (docs/pinata-logic-and-behaviour.md, decisions 57, 58 and 68): zanahoria, maíz and
// cempasúchil, sown from seeds on a free tile of the plot, grown over game days (no watering yet), and harvested by
// hand once ripe: the food, and one or two seeds back. The cempasúchil gives no food; it blooms and stays in bloom (for
// the piñatas that want flowers), and harvesting it takes the flower for its seeds. Times are in game hours (the park's
// day: DayClock.day × 24 + its hours). Pure data and sums; the garden (garden.ts) keeps the crops, the page draws them.
import { hash2 } from './pickups.ts'
import type { FoodKey, SeedKey } from './items.ts'

export const CROP_KINDS = ['zanahoria', 'maiz', 'cempasuchil'] as const
export type CropKey = (typeof CROP_KINDS)[number]

export interface CropInfo {
  name: string
  /** game days from sowing to ripe (or in bloom) */
  days: number
  /** what a harvest gives, and how many (null: nothing to eat) */
  food: FoodKey | null
  yield: number
  /** the seed it's sown from, and gives back */
  seed: SeedKey
}

/** tuned in the panel later; the numbers are decision 68's */
export const CROPS: Record<CropKey, CropInfo> = {
  zanahoria: { name: 'Zanahoria', days: 2, food: 'zanahoria', yield: 3, seed: 'semillaZanahoria' },
  maiz: { name: 'Maíz', days: 3, food: 'maiz', yield: 4, seed: 'semillaMaiz' },
  cempasuchil: { name: 'Cempasúchil', days: 1, food: null, yield: 0, seed: 'semillaCempasuchil' },
}

/** the crop each seed grows */
export const CROP_OF: Record<SeedKey, CropKey> = { semillaZanahoria: 'zanahoria', semillaMaiz: 'maiz', semillaCempasuchil: 'cempasuchil' }

/** a crop in the ground: which, on which tile, and when it was sown (game hours) */
export interface Crop {
  id: number
  kind: CropKey
  tx: number
  tz: number
  at: number
}

/** how far it has grown (0–1) at `now` (game hours) */
export const growth = (c: Crop, now: number) => Math.min(1, Math.max(0, (now - c.at) / (CROPS[c.kind].days * 24)))
/** ready to harvest (the cempasúchil: in bloom) */
export const ripe = (c: Crop, now: number) => growth(c, now) >= 1

/** what harvesting it gives: its food, and one or two of its seed (fixed per crop, so a harvest can't be re-rolled) */
export function harvestOf(c: Crop): { food: FoodKey | null; n: number; seed: SeedKey; seeds: number } {
  const info = CROPS[c.kind]
  return { food: info.food, n: info.yield, seed: info.seed, seeds: 1 + Math.floor(hash2(c.id, c.at) * 2) }
}
```

- [ ] **Step 5: Keep two older tests to what they test.** The new bag holds seeds, so a cycle through it passes them too.
  - In `mundo/controls.test.ts`, change the import `import { addItem, newBag } from './items.ts'` to `import { SEEDS, addItem, newBag } from './items.ts'`. In the test `'Q cycles through what the bag holds, round to the start'`, add `  for (const k of SEEDS) bag[k] = 0` right after `  const bag = newBag()`.
  - In `mundo/feeding.test.ts`, change `import { addItem } from './items.ts'` to `import { SEEDS, addItem } from './items.ts'`. In the test `'Q cycles through what the bag holds; nothing within reach says so'`, add `  for (const k of SEEDS) partida.bag[k] = 0` right after `  f.game.pickups.take('tuna:0')`.

- [ ] **Step 6: Replace `parque/foodPieces.ts`** (its `Record<ItemKey, …>` maps need the seeds; each seed is a paper pouch):

```ts
// PROTOTYPE — the things the gardener gathers, carries and throws, as small papercraft pieces (docs/
// pinata-logic-and-behaviour.md, decisions 32, 33 and 36), each a geometry and a material to draw by the dozen
// instanced, lying on the ground (base at y = 0): the encino's bellota and the palo verde's pod from the park's own
// trees (../arboles/pieces/fruit.ts); a tuna, a sprig of trébol, an ear of maíz and a zanahoria in the same tile-mosaic
// paper; a blank Lotería card; and a paper pouch of seeds for each crop, its picture on the front. Built once each, on
// first use, and shown at SCALE of their built size.
import * as THREE from 'three'
import { cell, paperPiece } from '../arboles/pieces/kit'
import { fruit } from '../arboles/pieces/fruit'
import type { ItemKey } from '../mundo/items'
import { type Part, type V3, ellipsoid, tube } from '../paper/sdf'

export interface FoodPiece {
  geometry: THREE.BufferGeometry
  material: THREE.Material
}

/** each piece's size in the park, as a factor of its built size: a pickup reads from where the gardener stands, and
 *  the bellota and pod (built at ×3 of life already) stay a little under the trees' falling fruit */
export const SCALE: Record<ItemKey, number> = {
  bellota: 1.8,
  semillas: 2,
  tuna: 2.2,
  trebol: 2.4,
  maiz: 1.8,
  zanahoria: 1.8,
  semillaZanahoria: 1.3,
  semillaMaiz: 1.3,
  semillaCempasuchil: 1.3,
  carta: 1,
}

// a small SDF piece in the tile paper, at life size in metres (the ×SCALE comes when it's drawn)
function paper(parts: Part[], box: number, colors: Record<string, string>, regionOf: (p: V3) => string): FoodPiece {
  const m = paperPiece(parts, { min: [-box, -box, -box], max: [box, box, box], h: box / 28, budget: 300, colors, regionOf, vox: box / 40, tile: [box / 8, box / 10], ground: true })
  return { geometry: m.geometry, material: m.material }
}

/** a prickly pear lying on its side: an egg of magenta paper, darker at the areoles, a flat scar at the stalk end */
function tuna(): FoodPiece {
  const body = ellipsoid('skin', [0, 0.03, 0], [0.045, 0.03, 0.03], 0)
  const scar = ellipsoid('scar', [-0.043, 0.03, 0], [0.008, 0.016, 0.016], 0.004)
  return paper([body, scar], 0.06, { skin: '#d6246e', skin2: '#b81d5e', dot: '#f2c94c', scar: '#6b8f3a' }, (p) => {
    if (p[0] < -0.038) return 'scar'
    const c = cell(Math.floor(p[0] / 0.012), Math.floor(p[1] / 0.012), Math.floor(p[2] / 0.012))
    return c < 0.08 ? 'dot' : c < 0.5 ? 'skin' : 'skin2'
  })
}

/** a sprig of trébol: three round leaves on a short stalk, lying flat */
function trebol(): FoodPiece {
  const leaves: Part[] = [0, 1, 2].map((i) => {
    const a = (i / 3) * Math.PI * 2 + 0.3
    return ellipsoid('leaf', [Math.cos(a) * 0.012, 0.006, Math.sin(a) * 0.012], [0.011, 0.003, 0.011], 0.002)
  })
  const stalk = tube('stalk', [[0, 0.004, 0], [-0.03, 0.003, 0.004]], [0.0022, 0.0018], 0.001)
  return paper([...leaves, stalk], 0.04, { leaf: '#4f9a3a', leaf2: '#6db34a', mark: '#c8e6a0', stalk: '#3f7a2c' }, (p) => {
    if (Math.hypot(p[0], p[2]) > 0.022) return 'stalk'
    const r = Math.hypot(p[0], p[2])
    if (r > 0.009 && r < 0.013) return 'mark'
    return cell(Math.floor(p[0] / 0.004), 0, Math.floor(p[2] / 0.004)) < 0.5 ? 'leaf' : 'leaf2'
  })
}

/** an ear of maíz lying down: rows of yellow kernels, the green husk pulled back at one end */
function maiz(): FoodPiece {
  const ear = ellipsoid('kernel', [0.01, 0.022, 0], [0.06, 0.022, 0.022], 0)
  const husk = ellipsoid('husk', [-0.055, 0.022, 0], [0.03, 0.026, 0.026], 0.006)
  return paper([ear, husk], 0.09, { kernel: '#f2c94c', kernel2: '#e8b13a', husk: '#7aa84a', husk2: '#5f8f35' }, (p) => {
    if (p[0] < -0.035) return cell(Math.floor(p[0] / 0.01), Math.floor(p[1] / 0.006), Math.floor(p[2] / 0.006)) < 0.5 ? 'husk' : 'husk2'
    const a = Math.atan2(p[2], p[1] - 0.022)
    return (Math.floor(p[0] / 0.008) + Math.floor((a / Math.PI) * 8)) % 2 ? 'kernel' : 'kernel2'
  })
}

/** a zanahoria: an orange taper with a tuft of green leaves */
function zanahoria(): FoodPiece {
  const root = tube('root', [[0.05, 0.015, 0], [-0.04, 0.015, 0]], [0.004, 0.016], 0.003)
  const top = tube('top', [[-0.04, 0.015, 0], [-0.075, 0.03, 0.01]], [0.006, 0.002], 0.004)
  return paper([root, top], 0.09, { root: '#e8742a', root2: '#d86420', ring: '#b84f18', top: '#5f9a3a' }, (p) => {
    if (p[0] < -0.042) return 'top'
    const c = Math.floor(p[0] / 0.012)
    return c % 3 === 0 ? 'ring' : c % 2 ? 'root' : 'root2'
  })
}

/** a blank Lotería card lying face up: cream paper in a red frame (drawn once to a canvas) */
function carta(): FoodPiece {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 96
  const g = c.getContext('2d')!
  g.fillStyle = '#b8322a'
  g.fillRect(0, 0, 64, 96)
  g.fillStyle = '#f6ecd8'
  g.fillRect(5, 5, 54, 86)
  g.strokeStyle = '#b8322a'
  g.lineWidth = 2
  g.strokeRect(10, 10, 44, 76)
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  const geometry = new THREE.BoxGeometry(0.12, 0.004, 0.18)
  geometry.translate(0, 0.002, 0)
  return { geometry, material: new THREE.MeshStandardMaterial({ map, roughness: 0.9 }) }
}

/** a pouch of seeds lying face up: kraft paper, a folded-over top, the crop drawn in a circle on the front (drawn once
 *  to a canvas): `plant` the leaves, `crop` what it grows */
function sobre(plant: string, crop: string): FoodPiece {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 80
  const g = c.getContext('2d')!
  g.fillStyle = '#c9a36b'
  g.fillRect(0, 0, 64, 80)
  g.fillStyle = '#a8844f'
  g.fillRect(0, 0, 64, 14)
  g.fillStyle = '#f3e6c8'
  g.beginPath()
  g.arc(32, 46, 20, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = plant
  g.fillRect(29, 30, 6, 14)
  g.fillStyle = crop
  g.beginPath()
  g.arc(32, 50, 9, 0, Math.PI * 2)
  g.fill()
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  const geometry = new THREE.BoxGeometry(0.1, 0.008, 0.125)
  geometry.translate(0, 0.004, 0)
  return { geometry, material: new THREE.MeshStandardMaterial({ map, roughness: 0.95 }) }
}

const fromTree = (kind: 'encino' | 'paloVerde'): FoodPiece => {
  const m = fruit(kind).meshes[0]!
  return { geometry: m.geometry, material: m.material }
}

const BUILD: Record<ItemKey, () => FoodPiece> = {
  bellota: () => fromTree('encino'),
  semillas: () => fromTree('paloVerde'),
  tuna,
  trebol,
  maiz,
  zanahoria,
  semillaZanahoria: () => sobre('#5f9a3a', '#e8742a'),
  semillaMaiz: () => sobre('#6a9f3e', '#f2c94c'),
  semillaCempasuchil: () => sobre('#3f8a3c', '#ff9a14'),
  carta,
}

const built = new Map<ItemKey, FoodPiece>()

/** the piece for an item, built on first use */
export function foodPiece(k: ItemKey): FoodPiece {
  let p = built.get(k)
  if (!p) built.set(k, (p = BUILD[k]()))
  return p
}
```

- [ ] **Step 7: Run the checks.** `pnpm test:fauna` should give `ℹ pass 144`, `ℹ fail 0`. `node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep -E "mundo/|parque/|fauna/"` should print nothing.

- [ ] **Step 8: Commit**

```bash
git add src/pinata/prototype/mundo/items.ts src/pinata/prototype/mundo/items.test.ts src/pinata/prototype/mundo/crops.ts src/pinata/prototype/mundo/crops.test.ts src/pinata/prototype/mundo/controls.test.ts src/pinata/prototype/mundo/feeding.test.ts src/pinata/prototype/parque/foodPieces.ts
git commit -m "Mundo: seeds and crops — three seeds in the bag (5 zanahoria, 5 maíz, 3 cempasúchil to start, and an older save gets them too), zanahoria growing in 2 game days to 3 zanahorias, maíz in 3 to 4, cempasúchil blooming in 1 and staying so, each harvest giving one or two seeds back (fixed per crop); a paper pouch for each seed in the park

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: The garden's model, and its ground in the save

**Files:**
- Create: `src/pinata/prototype/jardin/grid.ts`, `src/pinata/prototype/mundo/garden.ts`, `src/pinata/prototype/mundo/garden.test.ts`
- Modify (whole file below): `src/pinata/prototype/jardin/terrain.ts`, `src/pinata/prototype/mundo/partida.ts`, `src/pinata/prototype/mundo/partida.test.ts`
- Modify (its imports): `src/pinata/prototype/jardin/pieces.tsx`

**Interfaces:**
- Consumes: `Crop`, `CropKey`, `CROP_KINDS`, `harvestOf` and `ripe` (Task 1).
- Produces:
  - `jardin/grid.ts`: `PLOT` (20), `Placed { id, key: PropKey, tx, tz, rot, at }`, `tileCentre(t)`, `tileOf(w)`, `onPlot(tx, tz)`. `terrain.ts` re-exports `PLOT`, and `pieces.tsx` re-exports `Placed` and `tileCentre`, so their importers are unchanged.
  - `CELLS` (the Heightfield's vertex count, 89²) and `Heightfield.restore(h, wall) → boolean`.
  - `GardenPlot`:
    - constructed as `new GardenPlot({ dry })`;
    - read-only `pieces` and `crops`, plus `nextId` and `version`;
    - methods `free`, `pieceAt`, `cropAt`, `blocked` (an arrow property, safe to pass around), `place`, `remove`, `sow`, `harvest`, `clear`, `toJSON`, `load`, `on`.
  - `GardenSave { h, wall, pieces, crops, nextId }` and `normalizeGarden(raw, cells, keys) → GardenSave | null`.
  - `KEYS` gains `'garden'`. `Partida.garden` is the raw saved value, or null. `save(saver, { …, garden? })` writes it when given, and `reset` clears it.

- [ ] **Step 1: Write the failing tests.** Create `mundo/garden.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { GardenPlot, normalizeGarden } from './garden.ts'
import { PLOT, tileCentre } from '../jardin/grid.ts'
import { CELLS, Heightfield } from '../jardin/terrain.ts'

// tile (4, 4) is under water
const plot = () => new GardenPlot({ dry: (tx, tz) => !(tx === 4 && tz === 4) })
/** a tiny ground for the save tests */
const SMALL = 9

test('pieces go on free, dry tiles of the plot, one a tile, and block walking there', () => {
  const g = plot()
  const p = g.place('arbol', 2, 3, 5, 0)!
  assert.equal(p.rot, 1)
  assert.equal(g.place('maceta', 2, 3, 0, 0), null)
  assert.equal(g.place('maceta', 4, 4, 0, 0), null)
  assert.equal(g.place('maceta', -1, 0, 0, 0), null)
  assert.equal(g.place('maceta', PLOT, 0, 0, 0), null)
  assert.equal(g.pieceAt(2, 3), p)
  assert.equal(g.blocked(tileCentre(2), tileCentre(3)), true)
  assert.equal(g.blocked(tileCentre(3), tileCentre(3)), false)
  assert.equal(g.remove(p.id), true)
  assert.equal(g.remove(p.id), false)
  assert.equal(g.free(2, 3), true)
})

test('crops take a tile too, are walked among, and are harvested only when ripe', () => {
  const g = plot()
  const c = g.sow('zanahoria', 5, 5, 10)!
  assert.equal(g.sow('maiz', 5, 5, 10), null)
  assert.equal(g.place('arbol', 5, 5, 0, 0), null)
  assert.equal(g.cropAt(5, 5), c)
  assert.equal(g.blocked(tileCentre(5), tileCentre(5)), false)
  assert.equal(g.harvest(c.id, 10 + 47), null)
  const h = g.harvest(c.id, 10 + 48)!
  assert.equal(h.food, 'zanahoria')
  assert.equal(g.cropAt(5, 5), null)
  assert.equal(g.free(5, 5), true)
  assert.equal(g.harvest(c.id, 1000), null)
})

test('every change is told, with new arrays, and ids never repeat', () => {
  const g = plot()
  let told = 0
  const off = g.on(() => told++)
  const before = g.pieces
  const a = g.place('maceta', 1, 1, 0, 0)!
  assert.notEqual(g.pieces, before)
  const b = g.sow('maiz', 2, 1, 0)!
  g.remove(a.id)
  const c = g.place('nopal', 1, 1, 0, 0)!
  assert.equal(told, 4)
  assert.equal(new Set([a.id, b.id, c.id]).size, 3)
  off()
  g.remove(c.id)
  assert.equal(told, 4)
})

test('a garden saved and loaded comes back as it was', () => {
  const g = plot()
  g.place('comedero', 1, 2, 3, 0)
  g.sow('cempasuchil', 6, 7, 30)
  const saved = { ...g.toJSON(), h: new Float32Array(SMALL).fill(0.5), wall: new Float32Array(SMALL) }
  const back = normalizeGarden(structuredClone(saved), SMALL, ['comedero', 'maceta'])!
  const h = plot()
  h.load(back)
  assert.deepEqual(h.pieces, g.pieces)
  assert.deepEqual(h.crops, g.crops)
  assert.equal(h.free(1, 2), false)
  assert.equal(h.cropAt(6, 7)?.kind, 'cempasuchil')
  assert.ok(h.nextId > Math.max(...g.pieces.map((p) => p.id), ...g.crops.map((c) => c.id)))
  assert.equal(back.h[0], 0.5)
})

test('a saved garden is cleaned: odd pieces and crops dropped, a bad ground refused', () => {
  const ground = { h: Array(SMALL).fill(0), wall: Array(SMALL).fill(0) }
  const g = normalizeGarden(
    {
      ...ground,
      pieces: [
        { id: 1, key: 'arbol', tx: 0, tz: 0, rot: 7, at: 0 },
        { id: 2, key: 'castillo', tx: 1, tz: 0, rot: 0, at: 0 },
        { id: 3, key: 'maceta', tx: 0, tz: 0, rot: 0, at: 0 },
        { id: 1, key: 'maceta', tx: 2, tz: 0, rot: 0, at: 0 },
        { id: 4, key: 'maceta', tx: PLOT, tz: 0, rot: 0, at: 0 },
      ],
      crops: [
        { id: 5, kind: 'maiz', tx: 3, tz: 3, at: 2 },
        { id: 6, kind: 'fresa', tx: 4, tz: 3, at: 2 },
        { id: 7, kind: 'maiz', tx: 0, tz: 0, at: 2 },
      ],
      nextId: 'x',
    },
    SMALL,
    ['arbol', 'maceta'],
  )!
  assert.deepEqual(g.pieces.map((p) => [p.id, p.rot]), [[1, 3]])
  assert.deepEqual(g.crops.map((c) => c.id), [5])
  assert.equal(g.nextId, 1)
  assert.ok(g.h instanceof Float32Array)
  assert.equal(normalizeGarden({ ...ground, h: [1, 2] }, SMALL, ['arbol']), null)
  assert.equal(normalizeGarden(null, SMALL, ['arbol']), null)
})

test("the ground's heights and wall paint come back from a save, a wrong-sized one refused", () => {
  const a = new Heightfield()
  a.sculpt('dig', 4, 3, 1.7, 0.5)
  a.sculpt('cantera', -3, -3, 1.3, 0.5)
  a.flush()
  const b = new Heightfield()
  const v = b.version
  assert.equal(b.restore(structuredClone(a.h), structuredClone(a.wall)), true)
  assert.ok(b.version > v)
  assert.equal(b.at(4, 3), a.at(4, 3))
  assert.ok(b.at(4, 3) < -0.1)
  assert.ok(b.dugAt(4, 3) > 0.1)
  assert.deepEqual(b.wall, a.wall)
  assert.equal(b.restore(new Float32Array(3), new Float32Array(CELLS)), false)
  assert.equal(CELLS, a.h.length)
})
```

and replace `mundo/partida.test.ts` with:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { KINDS } from '../fauna/kinds.ts'
import type { Ground } from '../fauna/population.ts'
import { allRound } from '../fauna/senses.ts'
import { FaunaSim } from '../fauna/sim.ts'
import { utilityBrain } from '../fauna/utility.ts'
import { AREA } from './areas.ts'
import { addItem, newBag } from './items.ts'
import { COMEDERO, KEYS, Partida, SAVE_VERSION, START_HOURS } from './partida.ts'
import { Pickups } from './pickups.ts'
import { Saver, memoryStore } from './store.ts'

const meadow: Ground = { walkable: () => true, habitat: () => null }
const pickups = (day = 0) => new Pickups({ trees: [10, 10, 1, 6], bounds: { x0: 0, z0: 0, x1: AREA, z1: AREA }, lawn: () => false, open: () => true }, day)

test('a new game: starting bag, empty deck, day 0 in the morning', async () => {
  const p = new Partida()
  await p.load(memoryStore())
  assert.deepEqual(p.bag, newBag())
  assert.deepEqual(p.deck, [])
  assert.equal(p.day, 0)
  assert.equal(p.hours, START_HOURS)
})

test('everything saved comes back', async () => {
  const store = memoryStore()
  const p = new Partida()
  addItem(p.bag, 'bellota', 3)
  p.areas.add('conejo', 5, 5, 40)
  p.day = 3
  const sim = new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 1, brain: utilityBrain, perception: allRound, areas: p.areas })
  const w = sim.population.add(KINDS.conejo, { x: 30, z: 0 })
  sim.tick(1 / 60, 0, 0)
  w.touched = true
  w.trust = 22
  const pk = pickups(3)
  pk.shake(0)
  const saver = new Saver(store)
  const garden = { h: new Float32Array(4).fill(0.25), wall: new Float32Array(4), pieces: [{ id: 1, key: 'arbol' as const, tx: 2, tz: 3, rot: 0, at: 0 }], crops: [], nextId: 2 }
  p.save(saver, { hours: 14.5, pickups: pk, sim, garden })
  await saver.flush()
  assert.deepEqual([...store.data.keys()].sort(), [...KEYS].sort())
  const q = new Partida()
  await q.load(store)
  assert.equal(q.bag.bellota, 3)
  assert.equal(q.day, 3)
  assert.equal(q.hours, 14.5)
  assert.equal(q.areas.get('conejo', 5, 5), 40)
  assert.equal(q.remembered.length, 1)
  assert.equal(q.remembered[0]!.trust, 22)
  const again = pickups(3)
  again.restore(q.pickups)
  assert.deepEqual(again.shake(0), [])
  assert.deepEqual(q.garden, garden)
})

test('an older save starts a new game', async () => {
  const store = memoryStore()
  await store.set('meta', { version: SAVE_VERSION - 1, day: 9, hours: 3 })
  await store.set('bag', { bellota: 9 })
  const p = new Partida()
  await p.load(store)
  assert.equal(p.day, 0)
  assert.equal(p.bag.bellota, 0)
})

test('a new day fades the areas, puts the pickups back and clears the food on the ground', () => {
  const p = new Partida()
  p.areas.add('gallo', 1, 1, 50)
  const pk = pickups(0)
  const f = pk.near(10, 10, 5)[0]
  if (f) pk.take(f.id)
  const sim = new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 1, brain: utilityBrain, perception: allRound, areas: p.areas })
  sim.throwFood('maiz', 0, 0)
  p.newDay(2, pk, sim)
  assert.equal(p.day, 2)
  assert.ok(Math.abs(p.areas.get('gallo', 1, 1) - 50 * 0.8 * 0.8) < 1e-9)
  assert.equal(pk.day, 2)
  if (f) assert.ok(pk.near(10, 10, 5).some((q) => q.id === f.id))
  assert.equal(sim.groundFood.length, 0)
  p.newDay(1, pk, sim)
  assert.equal(p.day, 2)
})

test('reset empties the save and starts again', async () => {
  const store = memoryStore()
  const p = new Partida()
  addItem(p.bag, 'tuna', 2)
  p.garden = { nextId: 9 }
  await store.set('bag', p.bag)
  await p.reset(store)
  assert.equal(store.data.size, 0)
  assert.deepEqual(p.bag, newBag())
  assert.equal(p.garden, null)
})

test('ids never repeat across saves: the next id is past every card and remembered piñata', async () => {
  const store = memoryStore()
  const p = new Partida()
  const sim = new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 1, brain: utilityBrain, perception: allRound, areas: p.areas })
  sim.population.nextId = 12
  p.deck.push({ id: 20, kind: 'gallo', sex: 'macho', genes: KINDS.gallo.base, number: 56, name: 'El Gallo', caught: { day: 0, x: 0, z: 0 } })
  const saver = new Saver(store)
  p.save(saver, { hours: 9, pickups: pickups(), sim })
  await saver.flush()
  const q = new Partida()
  await q.load(store)
  assert.equal(q.nextId, 21)
})

test('the comedero is full each dawn, and a same-day save keeps what was taken', async () => {
  const store = memoryStore()
  const p = new Partida()
  assert.equal(p.comedero.left, COMEDERO)
  p.comedero.left = 1
  p.day = 2
  p.comedero.day = 2
  const saver = new Saver(store)
  p.save(saver, { hours: 10, pickups: pickups(2), sim: null })
  await saver.flush()
  const q = new Partida()
  await q.load(store)
  assert.equal(q.comedero.left, 1)
  q.newDay(3, pickups(2), null)
  assert.deepEqual(q.comedero, { day: 3, left: COMEDERO })
})
```

- [ ] **Step 2: Run them and see them fail.** Run `pnpm test:fauna`. Expected: `ERR_MODULE_NOT_FOUND` for `./garden.ts`, and the partida test fails on its store keys (no `garden`).

- [ ] **Step 3: Create `jardin/grid.ts`:**

```ts
// PROTOTYPE — the garden's plot as a grid, with nothing to draw: its size, its 1 m tiles, and a placed piece. Pure (no
// three.js), so the garden's model (../mundo/garden.ts) and its tests can use it; terrain.ts and pieces.tsx re-export it.
import type { PropKey } from './props.ts'

/** the plot you may shape and build on: PLOT × PLOT metres of 1 m tiles, centred on the world's origin */
export const PLOT = 20

/** a piece placed on the plot */
export interface Placed {
  id: number
  key: PropKey
  tx: number
  tz: number
  rot: number
  /** when it went in, on the page's garden clock (the cempasúchil grows from then) */
  at: number
}

/** a tile's centre in world metres (the same for x and z) */
export const tileCentre = (t: number) => t - PLOT / 2 + 0.5
/** the tile a world coordinate falls in (may be off the plot) */
export const tileOf = (w: number) => Math.floor(w + PLOT / 2)
/** whether a tile is on the plot */
export const onPlot = (tx: number, tz: number) => tx >= 0 && tz >= 0 && tx < PLOT && tz < PLOT
```

- [ ] **Step 4: Replace `jardin/terrain.ts`** (`PLOT` now comes from `./grid.ts`, and `CELLS` and `restore` are added):

```ts
// PROTOTYPE — the garden's ground as a heightfield you sculpt like clay: a round brush with a soft falloff raises,
// digs, flattens or smooths it, a little every frame the button is held. A quarter-metre grid over the 20 m plot and a
// metre round it (the land beyond is skirt.ts), smooth-shaded so mounds and pond banks read as soft paper-mâché rather
// than steps. Each vertex also carries how far it's been dug below where it began (`dug`), so dug ground can show soil,
// and what its walls are faced with (`wall`: 0 soil, the default, 1 cantera), painted with the Tierra / Cantera brushes.
import * as THREE from 'three'
import { PLOT } from './grid.ts'

export { PLOT }
export const SPAN = 22
export const RES = 0.25
export const WATER = -0.3
const N = SPAN / RES // cells a side
const V = N + 1 // vertices a side
const HALF = SPAN / 2
/** how many heights (and wall paints) a Heightfield holds: what a saved garden's ground must match */
export const CELLS = V * V

export type Brush = 'raise' | 'dig' | 'flatten' | 'smooth' | 'cantera' | 'tierra'

const hash = (x: number, z: number) => {
  const h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453
  return h - Math.floor(h)
}
/** smooth value noise, for the lawn's gentle roll and the painted ground's blotches */
export function noise(x: number, z: number) {
  const ix = Math.floor(x)
  const iz = Math.floor(z)
  const fx = x - ix
  const fz = z - iz
  const ux = fx * fx * (3 - 2 * fx)
  const uz = fz * fz * (3 - 2 * fz)
  return (hash(ix, iz) * (1 - ux) + hash(ix + 1, iz) * ux) * (1 - uz) + (hash(ix, iz + 1) * (1 - ux) + hash(ix + 1, iz + 1) * ux) * uz
}

/**
 * The park's ground outside the plot (0 inside it): low hills just past its edge, rising to broad rises far off, so the
 * plot sits in a landscape. Shared by the shaped ground and the land around it (see skirt.ts), which meet on it
 * exactly. Never below 0, so no hollow outside the plot dips under the water line.
 */
export function hills(x: number, z: number) {
  const d = Math.max(Math.abs(x), Math.abs(z)) - PLOT / 2
  const k = THREE.MathUtils.smoothstep(d, 0, 2.5)
  const r = Math.hypot(x, z)
  const near = noise(x * 0.18, z * 0.18) * 1.3 + noise(x * 0.5 + 9, z * 0.5) * 0.25
  const far = THREE.MathUtils.smoothstep(r, 22, 140) * (noise(x * 0.022 + 5, z * 0.022) * 14 + noise(x * 0.07 + 3, z * 0.07) * 3)
  return k * (near + far)
}

/** the hills' normal at a point (central differences) */
export function hillNormal(x: number, z: number, e = 0.25) {
  return new THREE.Vector3(hills(x - e, z) - hills(x + e, z), 2 * e, hills(x, z - e) - hills(x, z + e)).normalize()
}

/** is a world point inside the plot you may shape and build on */
export const inPlot = (x: number, z: number) => Math.abs(x) < PLOT / 2 && Math.abs(z) < PLOT / 2

export class Heightfield {
  h = new Float32Array(V * V)
  /** the heights it began with (dug = how far below these it's gone) */
  h0 = new Float32Array(V * V)
  geometry = new THREE.BufferGeometry()
  /** bumped each time changes reach the mesh (see flush), so decorations know to follow */
  version = 0
  /** the vertex rows and columns sculpted since the last flush (not yet in the mesh) */
  private dirty: { i0: number; i1: number; j0: number; j1: number } | null = null
  /** the world rectangle changed since `takeChanged` was last asked (for the grass to re-seat just that) */
  private changed: { x0: number; x1: number; z0: number; z1: number } | null = null
  /** whether the last changes painted the walls (their attribute needs uploading too) */
  private painted = false
  /** what each vertex's walls are faced with: 0 soil (tierra), 1 stone (cantera) */
  wall = new Float32Array(V * V)

  constructor() {
    // inside the plot it starts flat, easing into the park's hills over a couple of metres beyond its edge
    for (let j = 0; j < V; j++)
      for (let i = 0; i < V; i++) {
        const x = i * RES - HALF
        const z = j * RES - HALF
        this.h[j * V + i] = hills(x, z)
      }
    const pos = new Float32Array(V * V * 3)
    const idx: number[] = []
    for (let j = 0; j < V; j++)
      for (let i = 0; i < V; i++) {
        const v = j * V + i
        pos[v * 3] = i * RES - HALF
        pos[v * 3 + 2] = j * RES - HALF
        if (i < N && j < N) idx.push(v, v + V, v + 1, v + 1, v + V, v + V + 1)
      }
    this.geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    this.geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(V * V * 3), 3))
    this.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(V * V * 3).fill(1), 3))
    this.geometry.setAttribute('dug', new THREE.BufferAttribute(new Float32Array(V * V), 1))
    this.geometry.setAttribute('wall', new THREE.BufferAttribute(this.wall, 1))
    this.geometry.setIndex(idx)
    this.h0.set(this.h)
    this.dirty = { i0: 0, i1: N, j0: 0, j1: N }
    this.painted = true
    this.flush()
    // bounds that hold anything the brushes can make, set once rather than measured every stroke
    this.geometry.boundingBox = new THREE.Box3(new THREE.Vector3(-HALF, -1.3, -HALF), new THREE.Vector3(HALF, 2.3, HALF))
    this.geometry.boundingSphere = this.geometry.boundingBox.getBoundingSphere(new THREE.Sphere())
  }

  /** the ground's height at a world point (bilinear) */
  at(x: number, z: number) {
    const fi = THREE.MathUtils.clamp((x + HALF) / RES, 0, N - 1e-4)
    const fj = THREE.MathUtils.clamp((z + HALF) / RES, 0, N - 1e-4)
    const i = Math.floor(fi)
    const j = Math.floor(fj)
    const u = fi - i
    const w = fj - j
    const a = this.h[j * V + i]!
    const b = this.h[j * V + i + 1]!
    const c = this.h[(j + 1) * V + i]!
    const d = this.h[(j + 1) * V + i + 1]!
    return (a * (1 - u) + b * u) * (1 - w) + (c * (1 - u) + d * u) * w
  }

  /** one frame of the brush at (x, z): radius r, `dt` seconds of it. Changes the heights (so `at` answers at once);
   * the mesh catches up on the next `flush`. */
  sculpt(kind: Brush, x: number, z: number, r: number, dt: number) {
    if (kind === 'cantera' || kind === 'tierra') this.painted = true
    const i0 = Math.max(0, Math.floor((x - r + HALF) / RES))
    const i1 = Math.min(N, Math.ceil((x + r + HALF) / RES))
    const j0 = Math.max(0, Math.floor((z - r + HALF) / RES))
    const j1 = Math.min(N, Math.ceil((z + r + HALF) / RES))
    const old = kind === 'smooth' ? this.h.slice() : this.h
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const wx = i * RES - HALF
        const wz = j * RES - HALF
        if (!inPlot(wx, wz)) continue
        const d = Math.hypot(wx - x, wz - z)
        if (d >= r) continue
        // a soft dome: full strength in the middle, nothing at the rim
        const f = 1 - THREE.MathUtils.smoothstep(d, 0, r)
        const v = j * V + i
        // the surface brushes paint what the walls are faced with, and leave the shape alone
        if (kind === 'cantera' || kind === 'tierra') {
          const to = kind === 'cantera' ? 1 : 0
          this.wall[v] = this.wall[v]! + (to - this.wall[v]!) * Math.min(1, 6 * f * dt)
          continue
        }
        const cur = this.h[v]!
        let next = cur
        if (kind === 'raise') next = cur + 1.1 * f * dt
        else if (kind === 'dig') next = cur - 1.1 * f * dt
        else if (kind === 'flatten') next = cur + (0 - cur) * Math.min(1, 4 * f * dt)
        else {
          const avg = (old[v - 1]! + old[v + 1]! + old[v - V]! + old[v + V]!) / 4
          next = cur + (avg - cur) * Math.min(1, 8 * f * dt)
        }
        this.h[v] = THREE.MathUtils.clamp(next, -1.2, 2.2)
      }
    const d = this.dirty
    this.dirty = d ? { i0: Math.min(d.i0, i0), i1: Math.max(d.i1, i1), j0: Math.min(d.j0, j0), j1: Math.max(d.j1, j1) } : { i0, i1, j0, j1 }
  }

  /** lays saved ground down in place of this (heights and wall paint, `CELLS` of each) and sends all of it to the
   * mesh; false (and nothing changed) if they aren't the right length */
  restore(h: ArrayLike<number>, wall: ArrayLike<number>) {
    if (h.length !== CELLS || wall.length !== CELLS) return false
    this.h.set(h)
    this.wall.set(wall)
    this.dirty = { i0: 0, i1: N, j0: 0, j1: N }
    this.painted = true
    this.flush()
    return true
  }

  /** whether there are sculpted changes the mesh hasn't caught up with */
  get pending() {
    return this.dirty !== null
  }

  /**
   * Bring the mesh up to date with what's been sculpted: only the rows touched (and a vertex round them, whose normals
   * lean on them), and only those rows sent to the GPU. On a phone, rewriting a whole buffer the GPU may still be
   * drawing from every frame can make the page wait on the GPU; this sends a patch, at most as often as it's called.
   */
  flush() {
    const d = this.dirty
    if (!d) return
    this.dirty = null
    const i0 = Math.max(0, d.i0 - 1)
    const i1 = Math.min(N, d.i1 + 1)
    const j0 = Math.max(0, d.j0 - 1)
    const j1 = Math.min(N, d.j1 + 1)
    const pos = this.geometry.attributes.position as THREE.BufferAttribute
    const dug = this.geometry.attributes.dug as THREE.BufferAttribute
    const nor = this.geometry.attributes.normal as THREE.BufferAttribute
    const hAt = (i: number, j: number) => this.h[Math.min(N, Math.max(0, j)) * V + Math.min(N, Math.max(0, i))]!
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const v = j * V + i
        pos.setY(v, this.h[v]!)
        dug.setX(v, Math.max(0, this.h0[v]! - this.h[v]!))
        if (i === 0 || j === 0 || i === N || j === N) {
          // the outer ring's normals from the hills themselves, as the land beyond works out its own, so the seam doesn't show
          const n = hillNormal(i * RES - HALF, j * RES - HALF)
          nor.setXYZ(v, n.x, n.y, n.z)
        } else {
          const nx = hAt(i - 1, j) - hAt(i + 1, j)
          const nz = hAt(i, j - 1) - hAt(i, j + 1)
          const l = Math.hypot(nx, 2 * RES, nz)
          nor.setXYZ(v, nx / l, (2 * RES) / l, nz / l)
        }
      }
    const start = j0 * V
    const count = (j1 - j0 + 1) * V
    const send = (a: THREE.BufferAttribute) => {
      a.clearUpdateRanges()
      a.addUpdateRange(start * a.itemSize, count * a.itemSize)
      a.needsUpdate = true
    }
    send(pos)
    send(dug)
    send(nor)
    if (this.painted) send(this.geometry.attributes.wall as THREE.BufferAttribute)
    this.painted = false
    const x0 = i0 * RES - HALF
    const x1 = i1 * RES - HALF
    const z0 = j0 * RES - HALF
    const z1 = j1 * RES - HALF
    const c = this.changed
    this.changed = c ? { x0: Math.min(c.x0, x0), x1: Math.max(c.x1, x1), z0: Math.min(c.z0, z0), z1: Math.max(c.z1, z1) } : { x0, x1, z0, z1 }
    this.version++
  }

  /** the world rectangle changed since this was last asked (null: nothing), for re-seating what stands on it */
  takeChanged() {
    const c = this.changed
    this.changed = null
    return c
  }

  /** how far below its starting height the ground at a world point has been dug */
  dugAt(x: number, z: number) {
    const i = Math.round(THREE.MathUtils.clamp((x + HALF) / RES, 0, N))
    const j = Math.round(THREE.MathUtils.clamp((z + HALF) / RES, 0, N))
    return Math.max(0, this.h0[j * V + i]! - this.h[j * V + i]!)
  }

  /** colour every vertex from its position and normal (for grounds that paint the mesh) */
  paint(color: (x: number, y: number, z: number, up: number, out: THREE.Color) => void) {
    const pos = this.geometry.attributes.position as THREE.BufferAttribute
    const nor = this.geometry.attributes.normal as THREE.BufferAttribute
    const col = this.geometry.attributes.color as THREE.BufferAttribute
    const c = new THREE.Color()
    for (let v = 0; v < V * V; v++) {
      color(pos.getX(v), pos.getY(v), pos.getZ(v), nor.getY(v), c)
      col.setXYZ(v, c.r, c.g, c.b)
    }
    col.needsUpdate = true
  }

  /** square metres of the plot under water */
  pondArea() {
    let n = 0
    for (let j = 0; j < V; j++)
      for (let i = 0; i < V; i++) if (inPlot(i * RES - HALF, j * RES - HALF) && this.h[j * V + i]! < WATER - 0.02) n++
    return n * RES * RES
  }
}
```

- [ ] **Step 5: Update the imports in `jardin/pieces.tsx`.** Replace:

```tsx
import { type Heightfield, PLOT } from './terrain'

export const GROW_S = 40
/** how many of one kind of piece the garden can hold (a 20 × 20 plot of 1 m tiles) */
const CAP = PLOT * PLOT

export interface Placed {
  id: number
  key: PropKey
  tx: number
  tz: number
  rot: number
  /** game time it went in (the cempasúchil grows from then) */
  at: number
}
export const tileCentre = (t: number) => t - PLOT / 2 + 0.5
```

with:

```tsx
import { PLOT, type Placed, tileCentre } from './grid'
import type { Heightfield } from './terrain'

export { type Placed, tileCentre }

export const GROW_S = 40
/** how many of one kind of piece the garden can hold (a 20 × 20 plot of 1 m tiles) */
const CAP = PLOT * PLOT

```

- [ ] **Step 6: Create `mundo/garden.ts`:**

```ts
// PROTOTYPE — the garden's plot as the game keeps it (docs/pinata-logic-and-behaviour.md, decisions 55–57, 68–70): the
// pieces placed on its 1 m tiles (one a tile), the crops sown there (one a tile, walked among, not into), and what's
// free to place or sow on. Shared by the jardín sandbox and the park (decision 61): each page keeps the ground's
// heights (../jardin/terrain.ts) and says which tiles are dry; this keeps the rest, tells listeners when it changes
// (a new `pieces` / `crops` array each time, for React), and reads and writes the save's `'garden'` part. Pure.
import { CROP_KINDS, type Crop, type CropKey, harvestOf, ripe } from './crops.ts'
import { PLOT, type Placed, onPlot, tileOf } from '../jardin/grid.ts'
import type { PropKey } from '../jardin/props.ts'

/** the save's garden: the ground (the page's heightfield: its heights and wall paint), the pieces, the crops */
export interface GardenSave {
  h: Float32Array
  wall: Float32Array
  pieces: Placed[]
  crops: Crop[]
  nextId: number
}

export interface GardenOptions {
  /** whether a tile's ground is above the water (the page's heightfield) */
  dry: (tx: number, tz: number) => boolean
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const int = (v: unknown): v is number => num(v) && Number.isInteger(v)

export class GardenPlot {
  pieces: readonly Placed[] = []
  crops: readonly Crop[] = []
  nextId = 1
  /** bumped on every change */
  version = 0
  private readonly dry: GardenOptions['dry']
  /** each tile's piece id (-1: none) and crop */
  private readonly occ = new Int32Array(PLOT * PLOT).fill(-1)
  private readonly sown = new Map<number, Crop>()
  private readonly listeners = new Set<() => void>()

  constructor(o: GardenOptions) {
    this.dry = o.dry
  }

  /** whether a tile can take a piece or a seed: on the plot, dry, nothing placed or sown on it */
  free(tx: number, tz: number) {
    return onPlot(tx, tz) && this.occ[tz * PLOT + tx] === -1 && !this.sown.has(tz * PLOT + tx) && this.dry(tx, tz)
  }

  /** the piece on a tile, if any */
  pieceAt(tx: number, tz: number): Placed | null {
    if (!onPlot(tx, tz)) return null
    const id = this.occ[tz * PLOT + tx]!
    return id === -1 ? null : (this.pieces.find((p) => p.id === id) ?? null)
  }

  /** the crop on a tile, if any */
  cropAt(tx: number, tz: number): Crop | null {
    return onPlot(tx, tz) ? (this.sown.get(tz * PLOT + tx) ?? null) : null
  }

  /** whether a world point is inside a placed piece's tile (the gardener and the piñatas walk round pieces, among crops) */
  blocked = (x: number, z: number) => {
    const tx = tileOf(x)
    const tz = tileOf(z)
    return onPlot(tx, tz) && this.occ[tz * PLOT + tx] !== -1
  }

  place(key: PropKey, tx: number, tz: number, rot: number, at: number): Placed | null {
    if (!this.free(tx, tz)) return null
    const p: Placed = { id: this.nextId++, key, tx, tz, rot: ((rot % 4) + 4) % 4, at }
    this.occ[tz * PLOT + tx] = p.id
    this.pieces = [...this.pieces, p]
    this.changed()
    return p
  }

  remove(id: number): boolean {
    const p = this.pieces.find((q) => q.id === id)
    if (!p) return false
    this.occ[p.tz * PLOT + p.tx] = -1
    this.pieces = this.pieces.filter((q) => q.id !== id)
    this.changed()
    return true
  }

  sow(kind: CropKey, tx: number, tz: number, at: number): Crop | null {
    if (!this.free(tx, tz)) return null
    const c: Crop = { id: this.nextId++, kind, tx, tz, at }
    this.sown.set(tz * PLOT + tx, c)
    this.crops = [...this.crops, c]
    this.changed()
    return c
  }

  /** harvests a ripe crop: it leaves the ground, and what it gives is returned (null: not there, or not ripe) */
  harvest(id: number, now: number) {
    const c = this.crops.find((q) => q.id === id)
    if (!c || !ripe(c, now)) return null
    this.sown.delete(c.tz * PLOT + c.tx)
    this.crops = this.crops.filter((q) => q.id !== id)
    this.changed()
    return harvestOf(c)
  }

  /** everything cleared (before a preset or a save is laid down) */
  clear() {
    this.occ.fill(-1)
    this.sown.clear()
    this.pieces = []
    this.crops = []
    this.nextId = 1
    this.changed()
  }

  /** the save's pieces and crops (the page adds the ground's heights: see GardenSave) */
  toJSON(): Omit<GardenSave, 'h' | 'wall'> {
    return { pieces: [...this.pieces], crops: [...this.crops], nextId: this.nextId }
  }

  /** lays down a save's pieces and crops (already checked by normalizeGarden) in place of what's there */
  load(save: Pick<GardenSave, 'pieces' | 'crops' | 'nextId'>) {
    this.occ.fill(-1)
    this.sown.clear()
    for (const p of save.pieces) this.occ[p.tz * PLOT + p.tx] = p.id
    for (const c of save.crops) this.sown.set(c.tz * PLOT + c.tx, c)
    this.pieces = [...save.pieces]
    this.crops = [...save.crops]
    this.nextId = Math.max(save.nextId, 1 + Math.max(0, ...save.pieces.map((p) => p.id), ...save.crops.map((c) => c.id)))
    this.changed()
  }

  on(fn: () => void) {
    this.listeners.add(fn)
    return () => void this.listeners.delete(fn)
  }

  private changed() {
    this.version++
    for (const fn of this.listeners) fn()
  }
}

/**
 * A garden read from a save, or null if it can't be used (then the page lays the preset down): the ground's arrays
 * must be `cells` long, pieces must be of a known kind on free tiles of the plot (one a tile), crops likewise, ids
 * whole and unique. What's odd is dropped rather than failing the whole garden.
 */
export function normalizeGarden(raw: unknown, cells: number, keys: readonly PropKey[]): GardenSave | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const arr = (v: unknown) => (v instanceof Float32Array && v.length === cells ? v : Array.isArray(v) && v.length === cells && v.every(num) ? Float32Array.from(v) : null)
  const h = arr(r.h)
  const wall = arr(r.wall)
  if (!h || !wall) return null
  const taken = new Set<number>()
  const ids = new Set<number>()
  const fits = (id: unknown, tx: unknown, tz: unknown) => int(id) && id > 0 && !ids.has(id) && int(tx) && int(tz) && onPlot(tx, tz) && !taken.has(tz * PLOT + tx)
  const pieces: Placed[] = []
  for (const p of Array.isArray(r.pieces) ? r.pieces : []) {
    if (!p || typeof p !== 'object' || !keys.includes(p.key) || !fits(p.id, p.tx, p.tz) || !int(p.rot) || !num(p.at)) continue
    taken.add(p.tz * PLOT + p.tx)
    ids.add(p.id)
    pieces.push({ id: p.id, key: p.key, tx: p.tx, tz: p.tz, rot: ((p.rot % 4) + 4) % 4, at: p.at })
  }
  const crops: Crop[] = []
  for (const c of Array.isArray(r.crops) ? r.crops : []) {
    if (!c || typeof c !== 'object' || !(CROP_KINDS as readonly string[]).includes(c.kind) || !fits(c.id, c.tx, c.tz) || !num(c.at)) continue
    taken.add(c.tz * PLOT + c.tx)
    ids.add(c.id)
    crops.push({ id: c.id, kind: c.kind, tx: c.tx, tz: c.tz, at: c.at })
  }
  return { h, wall, pieces, crops, nextId: int(r.nextId) && r.nextId > 0 ? r.nextId : 1 }
}
```

- [ ] **Step 7: Replace `mundo/partida.ts`:**

```ts
// PROTOTYPE — the game being played (docs/pinata-logic-and-behaviour.md, decisions 36–45): the gardener's bag, the deck
// of caught piñatas, what each area thinks of them, the remembered piñatas, the day, today's pickups and the garden
// (decision 56: kept raw here, checked and laid down by the page, which knows its ground) — loaded from the Store when
// the park opens and handed to the Saver as they change. A new day fades the areas, puts the pickups back and clears
// the food left on the ground.
import { type Card, normalizeDeck, normalizeGenes } from '../fauna/deck.ts'
import { KINDS } from '../fauna/kinds.ts'
import type { FaunaSim } from '../fauna/sim.ts'
import type { Remembered } from '../fauna/wild.ts'
import type { GardenSave } from './garden.ts'
import { Areas } from './areas.ts'
import { type Bag, newBag, normalizeBag } from './items.ts'
import type { Pickups } from './pickups.ts'
import type { Saver, Store } from './store.ts'

/** bumped when the save's shape changes; an older save starts a new game */
export const SAVE_VERSION = 1
export const KEYS = ['meta', 'bag', 'deck', 'areas', 'pickups', 'remembered', 'comedero', 'garden'] as const

/** the maíz the comedero holds each dawn (bites: a gallo's peck is one, the gardener takes the rest with E) */
export const COMEDERO = 3

/** the comedero today: the day it was filled, and the bites left */
export interface Comedero {
  day: number
  left: number
}

export interface Meta {
  version: number
  day: number
  hours: number
  /** the next piñata id: past every one dealt with, caught or remembered, so ids never repeat across saves */
  nextId?: number
}

/** the hour a new game starts at */
export const START_HOURS = 8

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

export function normalizeRemembered(raw: unknown): Remembered[] {
  if (!Array.isArray(raw)) return []
  const out: Remembered[] = []
  for (const m of raw) {
    if (!m || typeof m !== 'object' || !(m.kind in KINDS) || (m.sex !== 'macho' && m.sex !== 'hembra') || !num(m.id) || !num(m.trust)) continue
    if (!m.home || !num(m.home.x) || !num(m.home.z)) continue
    const genes = normalizeGenes(m.genes)
    if (genes) out.push({ id: m.id, kind: m.kind, sex: m.sex, genes, trust: Math.max(0, Math.min(100, m.trust)), home: { x: m.home.x, z: m.home.z } })
  }
  return out
}

export class Partida {
  bag: Bag = newBag()
  deck: Card[] = []
  readonly areas = new Areas()
  day = 0
  hours = START_HOURS
  /** loaded for the simulation's population to take */
  remembered: Remembered[] = []
  /** loaded for the pickups to take (today's taken and shaken) */
  pickups: unknown = null
  /** the comedero's maíz today */
  comedero: Comedero = { day: 0, left: COMEDERO }
  /** the next piñata id for the simulation's population (see Meta.nextId) */
  nextId = 1
  /** the garden as saved, for the page to check and lay down (normalizeGarden); null: none yet, the preset goes down */
  garden: unknown = null

  /** reads the save; a missing or older one leaves a new game */
  async load(store: Store) {
    const meta = (await store.get('meta')) as Partial<Meta> | undefined
    if (!meta || meta.version !== SAVE_VERSION) return
    this.day = num(meta.day) ? Math.max(0, Math.floor(meta.day)) : 0
    this.hours = num(meta.hours) ? ((meta.hours % 24) + 24) % 24 : START_HOURS
    this.bag = normalizeBag(await store.get('bag'))
    this.deck = normalizeDeck(await store.get('deck'))
    this.areas.load(await store.get('areas'))
    this.remembered = normalizeRemembered(await store.get('remembered'))
    this.pickups = (await store.get('pickups')) ?? null
    const c = (await store.get('comedero')) as Partial<Comedero> | undefined
    // a comedero from an earlier day is full again
    this.comedero = c && c.day === this.day && num(c.left) ? { day: this.day, left: Math.max(0, Math.min(COMEDERO, Math.floor(c.left))) } : { day: this.day, left: COMEDERO }
    this.garden = (await store.get('garden')) ?? null
    const past = Math.max(0, ...this.deck.map((c) => c.id), ...this.remembered.map((m) => m.id))
    this.nextId = Math.max(num(meta.nextId) ? Math.floor(meta.nextId) : 1, past + 1)
  }

  /** hands every part to the saver (written with its next batch) */
  save(saver: Saver, now: { hours: number; pickups: Pickups; sim: FaunaSim | null; garden?: GardenSave }) {
    saver.put('meta', { version: SAVE_VERSION, day: this.day, hours: now.hours, nextId: Math.max(this.nextId, now.sim?.population.nextId ?? 1) } satisfies Meta)
    saver.put('bag', this.bag)
    saver.put('deck', this.deck)
    saver.put('areas', this.areas.toJSON())
    saver.put('pickups', now.pickups.toJSON())
    saver.put('comedero', { ...this.comedero })
    if (now.garden) saver.put('garden', now.garden)
    if (now.sim) {
      // the ones in sight are remembered as they are now, with those already out of sight
      const seen = now.sim.wilds.filter((w) => w.touched).map((w) => ({ id: w.id, kind: w.kind, sex: w.sex, genes: w.genes, trust: w.trust, home: w.home }))
      saver.put('remembered', [...now.sim.population.memory.values(), ...seen])
    }
  }

  /** the clock passed into `day`: areas fade by the days gone, pickups come back, food on the ground goes */
  newDay(day: number, pickups: Pickups, sim: FaunaSim | null) {
    if (day <= this.day) return
    this.areas.fadeDay(day - this.day)
    this.day = day
    this.comedero = { day, left: COMEDERO }
    pickups.newDay(day)
    sim?.clearGround()
  }

  /** a new game: the save emptied and everything back to the start */
  async reset(store: Store) {
    await store.clear()
    this.bag = newBag()
    this.deck = []
    this.areas.load(null)
    this.day = 0
    this.hours = START_HOURS
    this.remembered = []
    this.pickups = null
    this.comedero = { day: 0, left: COMEDERO }
    this.nextId = 1
    this.garden = null
  }
}
```

- [ ] **Step 8: Run the checks.** `pnpm test:fauna` should give `ℹ pass 150`, `ℹ fail 0`. `node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep -E "jardin/|mundo/|parque/|fauna/"` should print nothing.

- [ ] **Step 9: Commit**

```bash
git add src/pinata/prototype/jardin/grid.ts src/pinata/prototype/jardin/terrain.ts src/pinata/prototype/jardin/pieces.tsx src/pinata/prototype/mundo/garden.ts src/pinata/prototype/mundo/garden.test.ts src/pinata/prototype/mundo/partida.ts src/pinata/prototype/mundo/partida.test.ts
git commit -m "Garden model: the plot's pieces and crops (one a tile, pieces walked round and crops among, harvested only when ripe, every change told with new arrays, ids never repeated), shared by the jardín and the park; the ground's heights and wall paint put back from a save; the save gains its garden (checked on the way in: odd pieces and crops dropped, a wrong-sized ground refused), cleared by Reset

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Seed pouches in the park, and extra spots that move

**Files:**
- Modify (whole file below): `src/pinata/prototype/mundo/pickups.ts`, `src/pinata/prototype/mundo/pickups.test.ts`

**Interfaces:**
- Consumes: `SEEDS` (Task 1).
- Produces:
  - At dawn, a pouch of seeds (`p<area>:<day>`, one of the three seeds by a hash) goes on each area's open ground, away from its card. The card's spot is exactly as before.
  - `Pickups.setExtra(list)` swaps the extra spots (the nopales' tunas as nopales are placed and removed). What's taken stays taken.

- [ ] **Step 1: Write the failing tests.** Replace `mundo/pickups.test.ts` with:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AREA } from './areas.ts'
import { SEEDS } from './items.ts'
import { type PickupWorld, Pickups, SHAKE } from './pickups.ts'

// an encino, a sabino, a palo verde and 60 more encinos far off, over a 2 × 2 area square of lawn
const trees = [10, 10, 1, 6, 30, 10, 0, 9, 50, 10, 3, 5]
for (let i = 0; i < 60; i++) trees.push(20 + i * 3, 200, 1, 6)
const world: PickupWorld = { trees, bounds: { x0: 0, z0: 0, x1: 2 * AREA, z1: 2 * AREA }, lawn: (x, z) => z > 100 && z < 150, open: (_x, z) => z > 100 }
const all = (p: Pickups) => p.near(AREA, AREA, 400)

test('fruit lies only under the trees that bear food, the same way every time', () => {
  const a = new Pickups(world)
  const b = new Pickups(world)
  const fruit = all(a).filter((p) => p.tree !== undefined)
  assert.ok(fruit.length > 20)
  assert.ok(fruit.every((p) => p.tree !== 1))
  assert.ok(fruit.every((p) => (p.tree === 2 ? p.item === 'semillas' : p.item === 'bellota')))
  assert.deepEqual(all(a).map((p) => p.id), all(b).map((p) => p.id))
  assert.ok(fruit.every((p) => Math.hypot(p.x - trees[p.tree! * 4]!, p.z - trees[p.tree! * 4 + 1]!) <= 2.4 + 1e-9))
})

test('trébol grows only on the lawn', () => {
  const clover = all(new Pickups(world)).filter((p) => p.item === 'trebol')
  assert.ok(clover.length > 0)
  assert.ok(clover.every((p) => world.lawn(p.x, p.z)))
})

test('one card an area a day, on open ground, different spots on different days', () => {
  const p = new Pickups(world, 3)
  const cards = all(p).filter((q) => q.item === 'carta')
  assert.ok(cards.length >= 1 && cards.length <= 4)
  assert.ok(cards.every((c) => world.open(c.x, c.z)))
  const areas = new Set(cards.map((c) => `${Math.floor(c.x / AREA)},${Math.floor(c.z / AREA)}`))
  assert.equal(areas.size, cards.length)
  p.newDay(4)
  const next = all(p).filter((q) => q.item === 'carta')
  assert.notDeepEqual(next.map((c) => [c.x, c.z]), cards.map((c) => [c.x, c.z]))
})

test('a pickup is taken once, and back at dawn', () => {
  const p = new Pickups(world)
  const first = all(p)[0]!
  assert.equal(p.take(first.id), first.item)
  assert.equal(p.take(first.id), null)
  assert.ok(!all(p).some((q) => q.id === first.id))
  p.newDay(1)
  assert.ok(all(p).some((q) => q.id === first.id))
  assert.equal(p.take('nothing'), null)
})

test('a food tree shakes once a day, a tree bearing nothing never', () => {
  const p = new Pickups(world)
  const drops = p.shake(0)
  assert.ok(drops.length >= 1 && drops.length <= SHAKE)
  assert.ok(drops.every((d) => d.item === 'bellota'))
  assert.deepEqual(p.shake(0), [])
  assert.deepEqual(p.shake(1), [])
  assert.ok(p.near(10, 10, 3).some((q) => q.id === drops[0]!.id))
  p.newDay(1)
  assert.ok(p.shake(0).length >= 1)
})

test("today's taking and shaking survive a save on the same day only", () => {
  const p = new Pickups(world, 2)
  const f = all(p).find((q) => q.tree !== undefined)!
  p.take(f.id)
  p.shake(f.tree!)
  const saved = JSON.parse(JSON.stringify(p))
  const same = new Pickups(world, 2)
  same.restore(saved)
  assert.equal(same.take(f.id), null)
  assert.deepEqual(same.shake(f.tree!), [])
  const later = new Pickups(world, 3)
  later.restore(saved)
  assert.equal(later.take(f.id), f.item)
})

test('extra spots (the nopal\'s tunas) hang where they are put, are taken once, and are back at dawn', () => {
  const p = new Pickups({ ...world, extra: [{ id: 'tuna:0', item: 'tuna', x: 3, y: 1.1, z: 4 }] }, 0)
  const t = p.near(3, 4, 1).find((q) => q.id === 'tuna:0')
  assert.ok(t && t.y === 1.1 && t.item === 'tuna')
  assert.equal(p.take('tuna:0'), 'tuna')
  assert.ok(!p.near(3, 4, 1).some((q) => q.id === 'tuna:0'))
  p.newDay(1)
  assert.ok(p.near(3, 4, 1).some((q) => q.id === 'tuna:0'))
})

test('a pouch of seeds an area a day on open ground, apart from the card, any of the three seeds', () => {
  const p = new Pickups(world, 3)
  const pouches = all(p).filter((q) => q.id.startsWith('p'))
  assert.ok(pouches.length >= 1 && pouches.length <= 4)
  assert.ok(pouches.every((q) => (SEEDS as readonly string[]).includes(q.item) && world.open(q.x, q.z)))
  const cards = all(p).filter((q) => q.item === 'carta')
  assert.ok(pouches.every((q) => cards.every((c) => c.x !== q.x || c.z !== q.z)))
  const kinds = new Set<string>()
  for (let d = 0; d < 30; d++) {
    p.newDay(d)
    for (const q of all(p)) if (q.id.startsWith('p')) kinds.add(q.item)
  }
  assert.equal(kinds.size, SEEDS.length)
})

test('the extra spots can be swapped (a nopal placed or taken away), and what was taken stays taken', () => {
  const p = new Pickups({ ...world, extra: [{ id: 'tuna:1:0', item: 'tuna', x: 3, z: 4 }] }, 0)
  p.take('tuna:1:0')
  p.setExtra([{ id: 'tuna:1:0', item: 'tuna', x: 3, z: 4 }, { id: 'tuna:2:0', item: 'tuna', x: 30, z: 4 }])
  assert.ok(!p.near(3, 4, 1).some((q) => q.id === 'tuna:1:0'))
  assert.ok(p.near(30, 4, 1).some((q) => q.id === 'tuna:2:0'))
  p.setExtra([])
  assert.ok(!p.near(30, 4, 1).some((q) => q.id === 'tuna:2:0'))
  assert.equal(p.take('tuna:2:0'), null)
})
```

- [ ] **Step 2: Run them and see them fail.** Run `pnpm test:fauna`. Expected: 2 failures (no pouches, and `setExtra` is not a function).

- [ ] **Step 3: Replace `mundo/pickups.ts`:**

```ts
// PROTOTYPE — what lies about the park to pick up (docs/pinata-logic-and-behaviour.md, decisions 33, 36 and 46): 0–3
// fruit under each tree that bears food (bellotas under the encinos, the palo verde's seed pods), placed the same way
// every time; trébol in patches on the open lawns; one blank card and one pouch of seeds (decision 78) an area a day on
// open ground; and any extra spots the page adds (the plot's nopales' tunas, up on their pads). What's taken stays
// taken until dawn. Shaking a food tree drops up to SHAKE more, once a day. Pure data: the view draws `near(...)`.
import { AREA, areaOf } from './areas.ts'
import { type ItemKey, SEEDS } from './items.ts'

/** the park's tree kinds, in ParkData.trees' order (parque/data/types.ts TREE_KINDS) */
export const TREE_KINDS = ['sabino', 'encino', 'anacahuita', 'paloVerde'] as const

/** what each tree kind drops (none: it bears nothing a piñata here eats) */
export const TREE_FOOD: Record<(typeof TREE_KINDS)[number], ItemKey | null> = {
  sabino: null,
  encino: 'bellota',
  anacahuita: null,
  paloVerde: 'semillas',
}

export interface Pickup {
  id: string
  item: ItemKey
  x: number
  z: number
  /** how high it hangs (m above the ground; absent: on the ground) */
  y?: number
  /** the tree it fell from, if any */
  tree?: number
}

/** the most fruit a shake drops */
export const SHAKE = 3
/** the lawn is scanned every LAWN m for trébol patches, a patch at PATCH_CHANCE of the lawn points */
export const LAWN = 8
export const PATCH_CHANCE = 0.12
/** the pickups' grid square (m), for `near` */
const CELL = 16

export const hash2 = (a: number, b: number) => {
  const h = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453
  return h - Math.floor(h)
}

export interface PickupWorld {
  /** four numbers a tree: x, z, kind (an index into TREE_KINDS), height (m) — ParkData.trees */
  trees: readonly number[]
  /** the rectangle to scan for lawns and cards */
  bounds: { x0: number; z0: number; x1: number; z1: number }
  /** open lawn, where trébol grows */
  lawn: (x: number, z: number) => boolean
  /** open, walkable ground, where a card may lie */
  open: (x: number, z: number) => boolean
  /** spots that are always there, back each dawn like the rest (the nopales' tunas) */
  extra?: readonly Pickup[]
}

/** a spot in area (ax, az) on its open ground for today, the same all day (`salt` keeps the card's and the pouch's
 * apart); null if eight tries find none */
function spotIn(world: PickupWorld, ax: number, az: number, day: number, salt: number) {
  const { bounds, open } = world
  for (let tries = 0; tries < 8; tries++) {
    const x = (ax + hash2(ax * 31 + day + salt, az + tries)) * AREA
    const z = (az + hash2(az * 17 + tries + salt, ax + day)) * AREA
    if (x < bounds.x0 || x >= bounds.x1 || z < bounds.z0 || z >= bounds.z1 || !open(x, z)) continue
    return { x, z }
  }
  return null
}

export class Pickups {
  readonly world: PickupWorld
  /** the ones that are always there (tree fruit, trébol, the extra spots), by grid square */
  readonly cells = new Map<string, Pickup[]>()
  /** the extra spots now placed (setExtra swaps them) */
  private extra: readonly Pickup[] = []
  /** today's: the cards and the shaken fruit */
  today: Pickup[] = []
  taken = new Set<string>()
  shaken = new Set<number>()
  day = -1

  constructor(world: PickupWorld, day = 0) {
    this.world = world
    const { trees, bounds, lawn } = world
    for (let t = 0; t < trees.length / 4; t++) {
      const food = TREE_FOOD[TREE_KINDS[trees[t * 4 + 2]!] ?? 'sabino']
      if (!food) continue
      const n = Math.floor(hash2(t, 1) * 4)
      for (let i = 0; i < n; i++) this.place({ id: `t${t}:${i}`, item: food, tree: t, ...this.round(t, i, 0.8, 2.4) })
    }
    for (let x = bounds.x0; x < bounds.x1; x += LAWN)
      for (let z = bounds.z0; z < bounds.z1; z += LAWN) {
        if (hash2(x, z) >= PATCH_CHANCE || !lawn(x, z)) continue
        const n = 2 + Math.floor(hash2(z, x) * 3)
        for (let i = 0; i < n; i++) {
          const a = hash2(x + i, z) * Math.PI * 2
          const d = 0.4 + hash2(x, z + i) * 1.4
          const p = { x: x + Math.cos(a) * d, z: z + Math.sin(a) * d }
          if (lawn(p.x, p.z)) this.place({ id: `l${x},${z}:${i}`, item: 'trebol', ...p })
        }
      }
    this.setExtra(world.extra ?? [])
    this.newDay(day)
  }

  /** a spot `lo`–`hi` m round tree `t`, the same every time for the same `i` and `salt` */
  round(t: number, i: number, lo: number, hi: number, salt = 0) {
    const tx = this.world.trees[t * 4]!
    const tz = this.world.trees[t * 4 + 1]!
    const a = hash2(t + salt, i + 2) * Math.PI * 2
    const d = lo + hash2(t + i + salt, 3) * (hi - lo)
    return { x: tx + Math.cos(a) * d, z: tz + Math.sin(a) * d }
  }

  place(p: Pickup) {
    const k = `${Math.floor(p.x / CELL)},${Math.floor(p.z / CELL)}`
    const list = this.cells.get(k)
    if (list) list.push(p)
    else this.cells.set(k, [p])
  }

  /** the page's extra spots changed (a nopal placed or taken away): the new ones in place of the old, what's taken
   * of them still taken */
  setExtra(list: readonly Pickup[]) {
    for (const p of this.extra) {
      const k = `${Math.floor(p.x / CELL)},${Math.floor(p.z / CELL)}`
      const cell = this.cells.get(k)
      if (cell) this.cells.set(k, cell.filter((q) => q !== p))
    }
    this.extra = list
    for (const p of list) this.place(p)
  }

  /** dawn: everything back, a card and a pouch of seeds an area on its open ground, the trees shakeable again */
  newDay(day: number) {
    if (day === this.day) return
    this.day = day
    this.taken.clear()
    this.shaken.clear()
    this.today = []
    const { bounds } = this.world
    for (let ax = Math.floor(bounds.x0 / AREA); ax * AREA < bounds.x1; ax++)
      for (let az = Math.floor(bounds.z0 / AREA); az * AREA < bounds.z1; az++) {
        const card = spotIn(this.world, ax, az, day, 0)
        if (card) this.today.push({ id: `c${areaOf(card.x, card.z)}:${day}`, item: 'carta', ...card })
        const pouch = spotIn(this.world, ax, az, day, 97)
        if (pouch) this.today.push({ id: `p${areaOf(pouch.x, pouch.z)}:${day}`, item: SEEDS[Math.floor(hash2(ax + day, az - day) * SEEDS.length)]!, ...pouch })
      }
  }

  /** the pickups still lying within `reach` m of (x, z) */
  near(x: number, z: number, reach: number): Pickup[] {
    const out: Pickup[] = []
    const r = Math.ceil(reach / CELL)
    const i0 = Math.floor(x / CELL)
    const j0 = Math.floor(z / CELL)
    const fits = (p: Pickup) => !this.taken.has(p.id) && Math.hypot(p.x - x, p.z - z) <= reach
    for (let i = i0 - r; i <= i0 + r; i++) for (let j = j0 - r; j <= j0 + r; j++) for (const p of this.cells.get(`${i},${j}`) ?? []) if (fits(p)) out.push(p)
    for (const p of this.today) if (fits(p)) out.push(p)
    return out
  }

  /** picks one up: its item, or null if it's gone or never was */
  take(id: string): ItemKey | null {
    if (this.taken.has(id)) return null
    const p = this.today.find((q) => q.id === id) ?? [...this.cells.values()].flat().find((q) => q.id === id)
    if (!p) return null
    this.taken.add(id)
    return p.item
  }

  /** shakes tree `t`: up to SHAKE of its fruit drop round it, once a day (none from a tree that bears no food) */
  shake(t: number): Pickup[] {
    const food = TREE_FOOD[TREE_KINDS[this.world.trees[t * 4 + 2]!] ?? 'sabino']
    if (!food || this.shaken.has(t)) return []
    this.shaken.add(t)
    const n = 1 + Math.floor(hash2(t, this.day + 5) * SHAKE)
    const drops: Pickup[] = []
    for (let i = 0; i < n; i++) drops.push({ id: `s${t}:${this.day}:${i}`, item: food, tree: t, ...this.round(t, i, 0.6, 2, this.day + 7) })
    this.today.push(...drops)
    return drops
  }

  toJSON() {
    return { day: this.day, taken: [...this.taken], shaken: [...this.shaken] }
  }

  /** today's state from a save: what was taken and shaken, if it's the same day (a new day starts fresh) */
  restore(raw: unknown) {
    if (!raw || typeof raw !== 'object') return
    const r = raw as { day?: unknown; taken?: unknown; shaken?: unknown }
    if (r.day !== this.day) return
    if (Array.isArray(r.shaken)) for (const t of r.shaken) if (typeof t === 'number') this.shake(t)
    if (Array.isArray(r.taken)) for (const id of r.taken) if (typeof id === 'string') this.taken.add(id)
  }
}
```

- [ ] **Step 4: Run the checks.** `pnpm test:fauna` should give `ℹ pass 152`, `ℹ fail 0`, and the `tsc` grep above should print nothing.

- [ ] **Step 5: Commit**

```bash
git add src/pinata/prototype/mundo/pickups.ts src/pinata/prototype/mundo/pickups.test.ts
git commit -m "Pickups: a pouch of seeds an area a day on open ground, apart from the card (whose spot is unchanged), any of the three seeds; the page's extra spots can be swapped as the garden changes, what was taken staying taken

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Sowing and harvesting by hand

**Files:**
- Modify (whole file below): `src/pinata/prototype/mundo/controls.ts`, `src/pinata/prototype/mundo/controls.test.ts`, `src/pinata/prototype/mundo/feeding.ts`, `src/pinata/prototype/mundo/feeding.test.ts`, `scripts/humano/check.mjs`
- Modify (insertions): `src/pinata/prototype/humano/pose.ts`
- Modify (lines): `src/pinata/prototype/jardin/gardener.tsx`, `src/pinata/prototype/parque/faunaGame.tsx`

**Interfaces:**
- Consumes: `isSeed` and `ITEM_INFO` (Task 1); `CROPS`, `CROP_OF` and `ripe` (Task 1); `GardenPlot` (Task 2); `tileCentre` and `tileOf` (Task 2).
- Produces:
  - **controls.ts:** `REACH.harvest` (1.5) and `SOW_AHEAD` (0.9). `ReachCtx` gains `crops?` and `sow?`, and `Action` gains `sow` and `harvest`. `chooseE`'s order is:
    1. catch;
    2. sow (with seeds in the hand and a free tile ahead);
    3. pick;
    4. a ripe food crop;
    5. the comedero;
    6. a cempasúchil in bloom;
    7. shake.
  - **feeding.ts:** `HandTimings.sow { plant, end }`; `Hands.act` includes `'sow'`; `FeedingGame.garden?: { plot, now } | null`. E sows at `plant`, spending the seed only if it goes in. E harvests at the pick's `grab`: the food and seeds go into the bag, and the food hops to the hand.
  - **pose.ts:** `SOW = { kneel: 0.4, plant: 0.75, end: 1.25 }` and `sowPose`, registered as `CLIPS.sow` and hidden from `HumanoClip`.
  - **gardener.tsx:** `GardenerState.act.clip` accepts `'sow'`.

- [ ] **Step 1: Write the failing tests.** Replace `mundo/controls.test.ts` with:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { REACH, type ReachCtx, chooseE, cycleHand, handOf } from './controls.ts'
import { SEEDS, addItem, newBag } from './items.ts'

const ctx = (over: Partial<ReachCtx>): ReachCtx => ({ at: { x: 0, z: 0 }, hand: null, pickups: [], tame: [], trees: [], comedero: null, ...over })

test('nothing in reach does nothing', () => {
  assert.equal(chooseE(ctx({ pickups: [{ id: 'a', x: 5, z: 0 }], trees: [{ t: 1, x: 3, z: 0 }] })), null)
})

test('E picks up the nearest pickup in reach', () => {
  const a = chooseE(ctx({ pickups: [{ id: 'far', x: 1.4, z: 0 }, { id: 'near', x: 0.5, z: 0 }] }))
  assert.deepEqual(a, { kind: 'pick', id: 'near' })
})

test('a pickup comes before the comedero, the comedero before a tree', () => {
  const tree = { t: 7, x: 1, z: 0 }
  const comedero = { x: 1, z: 0, left: 3 }
  assert.deepEqual(chooseE(ctx({ pickups: [{ id: 'p', x: 1, z: 0 }], comedero, trees: [tree] })), { kind: 'pick', id: 'p' })
  assert.deepEqual(chooseE(ctx({ comedero, trees: [tree] })), { kind: 'comedero' })
  assert.deepEqual(chooseE(ctx({ comedero: { ...comedero, left: 0 }, trees: [tree] })), { kind: 'shake', tree: 7 })
})

test('with a blank card in hand, E throws it at a tame piñata in reach before anything else', () => {
  const c = ctx({ hand: 'carta', tame: [{ id: 4, x: 2.5, z: 0 }], pickups: [{ id: 'p', x: 0.2, z: 0 }] })
  assert.deepEqual(chooseE(c), { kind: 'catch', id: 4 })
  assert.deepEqual(chooseE({ ...c, hand: 'maiz' }), { kind: 'pick', id: 'p' })
  assert.deepEqual(chooseE({ ...c, tame: [{ id: 4, x: REACH.catch + 1, z: 0 }] }), { kind: 'pick', id: 'p' })
})

test('Q cycles through what the bag holds, round to the start', () => {
  const bag = newBag()
  for (const k of SEEDS) bag[k] = 0
  addItem(bag, 'maiz', 2)
  addItem(bag, 'bellota', 1)
  assert.equal(cycleHand(bag, null), 'maiz')
  assert.equal(cycleHand(bag, 'maiz'), 'bellota')
  assert.equal(cycleHand(bag, 'bellota'), 'carta')
  assert.equal(cycleHand(bag, 'carta'), 'maiz')
  bag.carta = 0
  bag.maiz = 0
  bag.bellota = 0
  assert.equal(cycleHand(bag, 'maiz'), null)
})

test('an emptied stack leaves the hand empty', () => {
  const bag = newBag()
  assert.equal(handOf(bag, 'tuna'), null)
  assert.equal(handOf(bag, 'carta'), 'carta')
  assert.equal(handOf(bag, null), null)
})

test('with seeds in hand, E sows the free tile ahead before picking anything up', () => {
  const c = ctx({ hand: 'semillaMaiz', sow: { tx: 3, tz: 4, x: 0.9, z: 0 }, pickups: [{ id: 'p', x: 0.2, z: 0 }] })
  assert.deepEqual(chooseE(c), { kind: 'sow', tx: 3, tz: 4 })
  assert.deepEqual(chooseE({ ...c, hand: 'maiz' }), { kind: 'pick', id: 'p' })
  assert.deepEqual(chooseE({ ...c, sow: null }), { kind: 'pick', id: 'p' })
})

test('a ripe crop that gives food comes after pickups and before the comedero; a flower in bloom after the comedero', () => {
  const comedero = { x: 1, z: 0, left: 3 }
  const carrot = { id: 5, x: 1.2, z: 0, food: true }
  const flower = { id: 6, x: 0.4, z: 0, food: false }
  assert.deepEqual(chooseE(ctx({ pickups: [{ id: 'p', x: 1, z: 0 }], crops: [carrot], comedero })), { kind: 'pick', id: 'p' })
  assert.deepEqual(chooseE(ctx({ crops: [flower, carrot], comedero })), { kind: 'harvest', id: 5 })
  assert.deepEqual(chooseE(ctx({ crops: [flower], comedero })), { kind: 'comedero' })
  assert.deepEqual(chooseE(ctx({ crops: [flower], comedero: { ...comedero, left: 0 } })), { kind: 'harvest', id: 6 })
  assert.equal(chooseE(ctx({ crops: [{ ...carrot, x: REACH.harvest + 0.5 }] })), null)
})
```

and `mundo/feeding.test.ts` with:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { KINDS } from '../fauna/kinds.ts'
import type { Ground } from '../fauna/population.ts'
import { allRound } from '../fauna/senses.ts'
import { FaunaSim } from '../fauna/sim.ts'
import { TAME } from '../fauna/trust.ts'
import { utilityBrain } from '../fauna/utility.ts'
import { AREA } from './areas.ts'
import { GardenPlot } from './garden.ts'
import { Feeding, type FeedingGame, type HandTimings } from './feeding.ts'
import { SEEDS, addItem } from './items.ts'
import { COMEDERO, Partida } from './partida.ts'
import { Pickups } from './pickups.ts'

const TIMINGS: HandTimings = { pick: { grab: 0.48, end: 0.95 }, throw: { release: 0.46, end: 0.9 }, shake: { dur: 0.9 }, sow: { plant: 0.75, end: 1.25 } }
const meadow: Ground = { walkable: () => true, habitat: () => null }
// an encino at (3, 0), 6 m tall
const trees = [3, 0, 1, 6]

function game(over: Partial<FeedingGame> = {}) {
  const partida = new Partida()
  const sim = new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 1, brain: utilityBrain, perception: allRound, areas: partida.areas })
  const pickups = new Pickups({ trees, bounds: { x0: -AREA, z0: -AREA, x1: AREA, z1: AREA }, lawn: () => false, open: () => false, extra: [{ id: 'tuna:0', item: 'tuna', x: 1, y: 1.1, z: 0 }] }, 0)
  const g: FeedingGame = { sim, pickups, partida, gardener: { pos: { x: 0, y: 0, z: 0 }, yaw: 0 }, ground: () => 0, comedero: null, timings: TIMINGS, ...over }
  return { f: new Feeding(g), g, sim, pickups, partida }
}
/** runs `s` seconds of the hands (and the gardener's action clock, as the Gardener would) */
function run(f: Feeding, s: number) {
  const g = f.game.gardener
  for (let t = 0; t < s; t += 1 / 60) {
    f.tick(1 / 60)
    if (g.act) {
      g.act.t += 1 / 60
      if (g.act.dur !== null && g.act.t >= g.act.dur) g.act = undefined
    }
    f.game.sim.tick(1 / 60, g.pos.x, g.pos.z)
  }
}

test('E by a pickup bends down for it; it is in the bag at the grab, and hops to the hand', () => {
  const { f, partida } = game()
  f.pressE()
  assert.equal(f.game.gardener.act?.clip, 'pick')
  run(f, TIMINGS.pick.grab - 0.05)
  assert.equal(partida.bag.tuna, 0)
  run(f, 0.1)
  assert.equal(partida.bag.tuna, 1)
  assert.equal(f.flights.length, 1)
  run(f, 1)
  assert.equal(f.flights.length, 0)
  assert.equal(f.game.gardener.act, undefined)
})

test('E by a food tree with nothing lying near shakes it: the fruit falls, hidden where it lies until it lands', () => {
  const { f, pickups } = game()
  pickups.take('tuna:0')
  for (const p of pickups.near(3, 0, 3)) pickups.take(p.id)
  f.game.gardener.pos.x = 1.5
  f.pressE()
  assert.equal(f.game.gardener.act?.clip, 'shake')
  run(f, TIMINGS.shake.dur + 0.02)
  assert.ok(f.hidden.size >= 1)
  assert.equal(f.flights.length, f.hidden.size)
  run(f, 3)
  assert.equal(f.hidden.size, 0)
  assert.ok(pickups.near(3, 0, 3).length >= 1)
})

test('G throws the food in hand ahead at the release; it lands where the simulation put it', () => {
  const { f, partida, sim } = game()
  addItem(partida.bag, 'maiz', 2)
  f.choose('maiz')
  f.pressG()
  assert.equal(f.game.gardener.act?.clip, 'throw')
  run(f, TIMINGS.throw.release + 0.02)
  assert.equal(partida.bag.maiz, 1)
  assert.equal(sim.groundFood.length, 1)
  assert.ok(Math.abs(sim.groundFood[0]!.x - 4) < 1e-9)
  assert.equal(f.hiddenFood.size, 1)
  run(f, 1)
  assert.equal(f.hiddenFood.size, 0)
})

test('G with no food in hand does nothing but say so', () => {
  const { f } = game()
  f.pressG()
  assert.equal(f.game.gardener.act, undefined)
  assert.ok(f.said.length > 0)
})

test('R held holds the food out (the simulation offers it), and letting go stops', () => {
  const { f, partida, sim } = game()
  addItem(partida.bag, 'bellota', 1)
  f.choose('bellota')
  f.holdR(true)
  assert.equal(f.game.gardener.act?.clip, 'offer')
  assert.equal(sim.offering, true)
  assert.equal(sim.hand, 'bellota')
  f.holdR(false)
  assert.equal(f.game.gardener.act, undefined)
  assert.equal(sim.offering, false)
})

test('R holds out nothing that is not a food, and an emptied stack stops the offer', () => {
  const { f, partida, sim } = game()
  f.choose('carta')
  f.holdR(true)
  assert.equal(sim.offering, false)
  addItem(partida.bag, 'bellota', 1)
  f.choose('bellota')
  f.holdR(true)
  partida.bag.bellota = 0
  run(f, 0.05)
  assert.equal(f.hand, null)
  assert.equal(sim.offering, false)
  assert.equal(f.game.gardener.act, undefined)
})

test('E with a blank card in hand throws it at a tame piñata: caught at the release, its card handed on', () => {
  let caught = ''
  const { f, partida, sim } = game({ onCatch: (c) => void (caught = c.name) })
  const w = sim.population.add(KINDS.venado, { x: 2, z: 0 })
  run(f, 0.1)
  w.trust = TAME
  f.game.pickups.take('tuna:0')
  f.choose('carta')
  f.pressE()
  assert.equal(f.game.gardener.act?.clip, 'throw')
  run(f, TIMINGS.throw.release + 0.05)
  assert.equal(partida.deck.length, 1)
  assert.equal(partida.bag.carta, 4)
  assert.ok(caught === 'El Venado' || caught === 'La Cierva')
})

test('E at the comedero takes its maíz; the gallos peck it down meanwhile', () => {
  const { f, partida, sim } = game({ comedero: { x: 1, z: 0 } })
  f.game.pickups.take('tuna:0')
  sim.place('maiz', 1, 0, COMEDERO, 'comedero')
  run(f, 0.05)
  assert.equal(partida.comedero.left, COMEDERO)
  f.pressE()
  run(f, TIMINGS.pick.grab + 0.05)
  assert.equal(partida.bag.maiz, COMEDERO)
  assert.equal(partida.comedero.left, 0)
  assert.equal(sim.tagged('comedero'), null)
})

test('Q cycles through what the bag holds; nothing within reach says so', () => {
  const { f, partida } = game()
  f.game.pickups.take('tuna:0')
  for (const k of SEEDS) partida.bag[k] = 0
  addItem(partida.bag, 'trebol', 1)
  f.cycle()
  assert.equal(f.hand, 'trebol')
  f.cycle()
  assert.equal(f.hand, 'carta')
  f.game.gardener.pos.x = 50
  f.pressE()
  assert.equal(f.said, 'Nothing within reach')
})

test('saying the same words twice is two messages: the counter goes up each time', () => {
  const { f } = game()
  f.game.gardener.pos.x = 50
  const n = f.saidN
  f.pressE()
  f.pressE()
  assert.equal(f.said, 'Nothing within reach')
  assert.equal(f.saidN, n + 2)
})

test('R held, then E or G, lowers the offer while the one-shot plays and re-raises it when done', () => {
  const { f, partida, sim } = game()
  addItem(partida.bag, 'bellota', 2)
  f.choose('bellota')
  f.holdR(true)
  assert.equal(f.offering, true)
  assert.equal(sim.offering, true)
  f.pressG()
  assert.equal(f.offering, false)
  assert.equal(sim.offering, false)
  assert.equal(f.game.gardener.act?.clip, 'throw')
  run(f, TIMINGS.throw.end + 0.05)
  assert.equal(f.offering, true)
  assert.equal(sim.offering, true)
  assert.equal(f.game.gardener.act?.clip, 'offer')
  f.holdR(false)
  assert.equal(f.offering, false)
  assert.equal(sim.offering, false)
})

/** a garden on dry ground, its clock at `clock.now` game hours */
function withGarden() {
  const clock = { now: 8 }
  const plot = new GardenPlot({ dry: () => true })
  const t = game({ garden: { plot, now: () => clock.now } })
  t.f.game.pickups.take('tuna:0')
  return { ...t, plot, clock }
}

test('E with seeds in hand kneels and sows the tile ahead at the planting, spending one seed', () => {
  const { f, partida, plot } = withGarden()
  f.choose('semillaZanahoria')
  f.pressE()
  assert.equal(f.game.gardener.act?.clip, 'sow')
  run(f, TIMINGS.sow.plant - 0.05)
  assert.equal(plot.crops.length, 0)
  run(f, 0.1)
  assert.deepEqual(plot.crops.map((c) => [c.kind, c.tx, c.tz, c.at]), [['zanahoria', 10, 10, 8]])
  assert.equal(partida.bag.semillaZanahoria, 4)
  assert.equal(f.said, 'Sowed zanahoria')
  run(f, TIMINGS.sow.end)
  // the tile ahead is taken now: E picks up nothing and sows nothing
  f.pressE()
  assert.equal(f.said, 'Nothing within reach')
  assert.equal(partida.bag.semillaZanahoria, 4)
})

test('E by a ripe crop harvests it at the grab: its food and seeds in the bag, the tile free again', () => {
  const { f, partida, plot, clock } = withGarden()
  const c = plot.sow('maiz', 11, 10, 8)!
  f.game.gardener.pos.x = 0.5
  f.pressE()
  assert.equal(f.said, 'Nothing within reach')
  clock.now = 8 + 72
  const before = partida.bag.semillaMaiz
  f.pressE()
  assert.equal(f.game.gardener.act?.clip, 'pick')
  run(f, TIMINGS.pick.grab + 0.05)
  assert.equal(partida.bag.maiz, 4)
  assert.ok(partida.bag.semillaMaiz - before >= 1)
  assert.equal(plot.cropAt(c.tx, c.tz), null)
  assert.ok(f.flights.some((x) => x.item === 'maiz'))
})

test('a cempasúchil in bloom gives only its seeds, and without a garden E never sows', () => {
  const { f, partida, plot, clock } = withGarden()
  plot.sow('cempasuchil', 11, 10, 8)
  f.game.gardener.pos.x = 0.5
  clock.now = 8 + 24
  const before = partida.bag.semillaCempasuchil
  f.pressE()
  run(f, TIMINGS.pick.grab + 0.05)
  assert.ok(partida.bag.semillaCempasuchil > before)
  assert.equal(plot.crops.length, 0)
  const plain = game()
  plain.f.game.pickups.take('tuna:0')
  plain.f.choose('semillaMaiz')
  plain.f.pressE()
  assert.equal(plain.f.said, 'Nothing within reach')
})
```

- [ ] **Step 2: Run them and see them fail.** Run `pnpm test:fauna`. Expected: the five new tests fail (two in controls, three in feeding: there are no `sow` or `harvest` choices yet, and the hands have no garden). The older tests still pass.

- [ ] **Step 3: Replace `mundo/controls.ts`:**

```ts
// PROTOTYPE — what the gardener's buttons do (docs/pinata-logic-and-behaviour.md, decisions 33, 42, 43, 49, 54 and 69),
// as pure choices the page acts on: E does the most useful thing within reach (throw a blank card at a tame piñata,
// sow the seeds in hand on the free tile ahead, pick up what's lying there, harvest a ripe crop, take the comedero's
// maíz, or shake a tree that bears food); Q cycles what's in the hand through what the bag holds. R (hold out) and G
// (throw) need no choosing.
import { type Bag, ITEMS, type ItemKey, isSeed } from './items.ts'

/** how near things must be for E (m) */
export const REACH = { pick: 1.5, harvest: 1.5, comedero: 1.5, shake: 2, catch: 3 }
/** how far ahead a throw lands (m) */
export const THROW_DIST = 4
/** how far ahead of the gardener seeds go in (m): the tile under that point */
export const SOW_AHEAD = 0.9

export interface Near {
  x: number
  z: number
}

export interface ReachCtx {
  /** the gardener */
  at: Near
  hand: ItemKey | null
  /** pickups still lying about, with their ids */
  pickups: readonly (Near & { id: string })[]
  /** tame piñatas, with their ids */
  tame: readonly (Near & { id: number })[]
  /** the trees that bear food, with their index */
  trees: readonly (Near & { t: number })[]
  /** the plot's comedero, and whether it has maíz left today */
  comedero: (Near & { left: number }) | null
  /** the garden's ripe crops, with their ids (`food`: it gives food; the cempasúchil gives only seeds) */
  crops?: readonly (Near & { id: number; food: boolean })[]
  /** the free tile of the plot ahead of the gardener, if there is one */
  sow?: (Near & { tx: number; tz: number }) | null
}

export type Action =
  | { kind: 'catch'; id: number }
  | { kind: 'sow'; tx: number; tz: number }
  | { kind: 'pick'; id: string }
  | { kind: 'harvest'; id: number }
  | { kind: 'comedero' }
  | { kind: 'shake'; tree: number }

const dist = (a: Near, b: Near) => Math.hypot(a.x - b.x, a.z - b.z)

function nearest<T extends Near>(from: Near, list: readonly T[], reach: number): T | null {
  let best: T | null = null
  let d = reach
  for (const o of list) {
    const e = dist(from, o)
    if (e <= d) {
      d = e
      best = o
    }
  }
  return best
}

/** what E does here, or null for nothing in reach: a card thrown at a tame piñata first (with a blank card in hand),
 * the seeds sown on the free tile ahead (with seeds in hand), then the nearest pickup, the nearest ripe crop that gives
 * food, the comedero's maíz, a cempasúchil in bloom (last: harvesting it takes the flower), the nearest food tree */
export function chooseE(c: ReachCtx): Action | null {
  if (c.hand === 'carta') {
    const w = nearest(c.at, c.tame, REACH.catch)
    if (w) return { kind: 'catch', id: w.id }
  }
  if (c.sow && c.hand && isSeed(c.hand)) return { kind: 'sow', tx: c.sow.tx, tz: c.sow.tz }
  const p = nearest(c.at, c.pickups, REACH.pick)
  if (p) return { kind: 'pick', id: p.id }
  const crops = c.crops ?? []
  const food = nearest(c.at, crops.filter((k) => k.food), REACH.harvest)
  if (food) return { kind: 'harvest', id: food.id }
  if (c.comedero && c.comedero.left > 0 && dist(c.at, c.comedero) <= REACH.comedero) return { kind: 'comedero' }
  const flower = nearest(c.at, crops, REACH.harvest)
  if (flower) return { kind: 'harvest', id: flower.id }
  const t = nearest(c.at, c.trees, REACH.shake)
  if (t) return { kind: 'shake', tree: t.t }
  return null
}

/** the next thing to hold (Q, or a swipe on the chip): through what the bag holds, in the bag's order, round to the
 * start; null when it holds nothing */
export function cycleHand(bag: Bag, current: ItemKey | null): ItemKey | null {
  const held = ITEMS.filter((k) => bag[k] > 0)
  if (!held.length) return null
  const i = current ? held.indexOf(current) : -1
  return held[(i + 1) % held.length]!
}

/** what the hand holds, kept to what the bag still has (an emptied stack leaves the hand empty) */
export const handOf = (bag: Bag, hand: ItemKey | null): ItemKey | null => (hand && bag[hand] > 0 ? hand : null)
```

- [ ] **Step 4: Replace `mundo/feeding.ts`:**

```ts
// PROTOTYPE — the gardener's hands in the park (docs/pinata-logic-and-behaviour.md, decisions 33, 42, 43, 49, 54 and 69):
// what's in the hand, and what the buttons do with it. E does the most useful thing within reach (controls.ts' chooseE):
// throws a blank card at a tame piñata, sows the seeds in hand on the garden's free tile ahead, picks up what lies
// there, harvests a ripe crop, takes the comedero's maíz, or shakes a food tree; G throws the food in hand ahead; R,
// held, holds it out; Q cycles what's in the hand. Each plays its hand clip on the gardener (GardenerState.act) and takes
// effect at its moment in the clip — the grab, the release, the planting, the shake's end — with the things flying
// meanwhile (motion.ts): picked-up food and a harvest hopping to the hand, thrown food arcing out, shaken fruit falling
// from the crown (hidden where it will lie until it lands). Pure: the page passes the timings, the gardener, the ground
// and the garden in, and draws `flights` and what's `hidden`.
import { type Card, tryCatch } from '../fauna/deck.ts'
import type { FaunaSim } from '../fauna/sim.ts'
import { TAME } from '../fauna/trust.ts'
import { THROW_DIST, SOW_AHEAD, chooseE, cycleHand, handOf } from './controls.ts'
import { CROPS, CROP_OF, ripe } from './crops.ts'
import type { GardenPlot } from './garden.ts'
import { ITEM_INFO, type ItemKey, STACK, addItem, isFood, isSeed, takeItem } from './items.ts'
import { tileCentre, tileOf } from '../jardin/grid.ts'
import { type Flight, type P3, fall, hop, step, toss } from './motion.ts'
import type { Partida } from './partida.ts'
import { type Pickups, TREE_FOOD, TREE_KINDS } from './pickups.ts'

/** the hand clips' moments (s), from ../humano/pose.ts PICK, THROW, SHAKE and SOW */
export interface HandTimings {
  pick: { grab: number; end: number }
  throw: { release: number; end: number }
  shake: { dur: number }
  sow: { plant: number; end: number }
}

/** the gardener as the hands see it (jardin/gardener.tsx GardenerState) */
export interface Hands {
  pos: P3
  yaw: number
  act?: { clip: 'pick' | 'throw' | 'shake' | 'offer' | 'sow'; t: number; dur: number | null }
}

export interface FeedingGame {
  sim: FaunaSim
  pickups: Pickups
  partida: Partida
  gardener: Hands
  ground: (x: number, z: number) => number
  /** the plot's comedero, if the plot has one */
  comedero: { x: number; z: number } | null
  timings: HandTimings
  /** the garden to sow and harvest in, and the time on its clock (game hours); none: no sowing or harvesting */
  garden?: { plot: GardenPlot; now: () => number } | null
  /** a piñata was caught: its new card */
  onCatch?: (card: Card, at: P3) => void
}

/** the hand's height when it holds something (m above the feet), and how high shaken fruit starts (share of the tree) */
export const HAND_Y = 1
export const CROWN = 0.75

/** a thing in the air: what it is, its flight, what happens when it lands */
export interface InFlight {
  id: string
  item: ItemKey
  flight: Flight
  land?: () => void
}

export class Feeding {
  readonly game: FeedingGame
  hand: ItemKey | null = null
  offering = false
  flights: InFlight[] = []
  /** pickups still falling (not drawn lying yet), and thrown food still in the air (not drawn on the ground yet) */
  hidden = new Set<string>()
  hiddenFood = new Set<number>()
  /** what the last button did, in a few words, for the chip */
  said = ''
  /** how many things have been said: bumped on every say, so the same words twice in a row are two messages */
  saidN = 0
  /** the effect waiting for its moment in the clip under way */
  pending: { left: number; run: () => void } | null = null
  nextFlight = 1
  /** whether R is physically held down */
  private rHeld = false

  constructor(game: FeedingGame) {
    this.game = game
  }

  get busy() {
    return !!this.game.gardener.act && this.game.gardener.act.clip !== 'offer'
  }

  /** the next thing in the bag to hold (Q) */
  cycle() {
    this.hand = cycleHand(this.game.partida.bag, this.hand)
    this.sync()
  }

  /** hold this (the inventory) */
  choose(k: ItemKey | null) {
    this.hand = k
    this.sync()
  }

  /** turns the gardener to face (x, z) */
  face(x: number, z: number) {
    const g = this.game.gardener
    g.yaw = Math.atan2(-(z - g.pos.z), x - g.pos.x)
  }

  act(clip: 'pick' | 'throw' | 'shake' | 'sow', dur: number, at: number, run: () => void) {
    this.offering = false
    this.sync()
    this.game.gardener.act = { clip, t: 0, dur }
    this.pending = { left: at, run }
  }

  /** says `text` on the chip (each call is a new message, even when the words are the same as last time) */
  say(text: string) {
    this.said = text
    this.saidN++
  }

  /** E: the most useful thing within reach */
  pressE(): void {
    if (this.busy) return
    const { sim, pickups, partida, gardener: g, comedero, timings } = this.game
    const at = { x: g.pos.x, z: g.pos.z }
    const trees: { x: number; z: number; t: number }[] = []
    const T = pickups.world.trees
    for (let t = 0; t < T.length / 4; t++) {
      if (!TREE_FOOD[TREE_KINDS[T[t * 4 + 2]!] ?? 'sabino']) continue
      const x = T[t * 4]!
      const z = T[t * 4 + 1]!
      if (Math.abs(x - at.x) < 3 && Math.abs(z - at.z) < 3) trees.push({ x, z, t })
    }
    const garden = this.game.garden
    const now = garden?.now() ?? 0
    // the garden's ripe crops near, and the free tile ahead if seeds are in hand
    const crops = (garden?.plot.crops ?? [])
      .filter((c) => ripe(c, now) && Math.abs(tileCentre(c.tx) - at.x) < 3 && Math.abs(tileCentre(c.tz) - at.z) < 3)
      .map((c) => ({ id: c.id, x: tileCentre(c.tx), z: tileCentre(c.tz), food: CROPS[c.kind].food !== null }))
    const ahead = { tx: tileOf(at.x + Math.cos(g.yaw) * SOW_AHEAD), tz: tileOf(at.z - Math.sin(g.yaw) * SOW_AHEAD) }
    const sow = garden && this.hand && isSeed(this.hand) && garden.plot.free(ahead.tx, ahead.tz) ? { ...ahead, x: tileCentre(ahead.tx), z: tileCentre(ahead.tz) } : null
    const a = chooseE({
      at,
      hand: this.hand,
      pickups: pickups.near(at.x, at.z, 2).filter((p) => !this.hidden.has(p.id)),
      tame: sim.wilds.filter((w) => w.trust >= TAME).map((w) => ({ id: w.id, x: w.x, z: w.z })),
      trees,
      comedero: comedero ? { ...comedero, left: partida.comedero.left } : null,
      crops,
      sow,
    })
    if (!a) {
      this.say('Nothing within reach')
      return
    }
    if (a.kind === 'catch') {
      const w = sim.wilds.find((x) => x.id === a.id)!
      this.face(w.x, w.z)
      this.act('throw', timings.throw.end, timings.throw.release, () => {
        const r = tryCatch(sim, partida.bag, partida.deck, a.id, partida.day)
        if (r.ok) {
          this.say(`Caught: ${r.card.name}`)
          this.game.onCatch?.(r.card, { x: w.x, y: this.game.ground(w.x, w.z), z: w.z })
        } else this.say(r.why === 'no-card' ? 'No blank card' : 'It slipped away')
        this.hand = handOf(partida.bag, this.hand)
        this.sync()
      })
    } else if (a.kind === 'sow') {
      const seed = this.hand
      if (!garden || !seed || !isSeed(seed)) return
      this.face(tileCentre(a.tx), tileCentre(a.tz))
      this.act('sow', timings.sow.end, timings.sow.plant, () => {
        // the seed is spent only if it goes in (the tile may have been taken meanwhile)
        if (!takeItem(partida.bag, seed)) return this.say('No seeds left')
        const c = garden.plot.sow(CROP_OF[seed], a.tx, a.tz, garden.now())
        if (!c) {
          addItem(partida.bag, seed)
          this.say('Something is there already')
        } else this.say(`Sowed ${CROPS[c.kind].name.toLowerCase()}`)
        this.hand = handOf(partida.bag, seed)
        this.sync()
      })
    } else if (a.kind === 'harvest') {
      const c = garden!.plot.crops.find((q) => q.id === a.id)!
      const x = tileCentre(c.tx)
      const z = tileCentre(c.tz)
      this.face(x, z)
      this.act('pick', timings.pick.end, timings.pick.grab, () => {
        const h = garden!.plot.harvest(a.id, garden!.now())
        if (!h) return this.say('Not ripe yet')
        const got = h.food ? addItem(partida.bag, h.food, h.n) : 0
        const seeds = addItem(partida.bag, h.seed, h.seeds)
        const full = got < h.n || seeds < h.seeds ? ' (the bag is full)' : ''
        this.say(h.food ? `Harvested ${got} ${h.food}, ${seeds} ${ITEM_INFO[h.seed].name.toLowerCase()}${full}` : `${seeds} ${ITEM_INFO[h.seed].name.toLowerCase()}${full}`)
        this.fly(h.food ?? h.seed, hop({ x, y: this.game.ground(x, z), z }, this.handAt()))
      })
    } else if (a.kind === 'pick') {
      const p = pickups.near(at.x, at.z, 2).find((q) => q.id === a.id)!
      if (partida.bag[p.item] >= STACK) {
        this.say('The bag is full of those')
        return
      }
      this.face(p.x, p.z)
      this.act('pick', timings.pick.end, timings.pick.grab, () => {
        const item = pickups.take(p.id)
        if (!item) return
        addItem(partida.bag, item)
        this.say(`Picked up ${item}`)
        const from = { x: p.x, y: this.game.ground(p.x, p.z) + (p.y ?? 0), z: p.z }
        this.fly(item, hop(from, this.handAt()))
      })
    } else if (a.kind === 'comedero') {
      this.face(comedero!.x, comedero!.z)
      this.act('pick', timings.pick.end, timings.pick.grab, () => {
        const n = sim.takeTagged('comedero')
        partida.comedero.left = 0
        addItem(partida.bag, 'maiz', n)
        this.say(n ? `Took ${n} maíz` : 'The comedero is empty')
      })
    } else {
      const t = a.tree
      this.face(T[t * 4]!, T[t * 4 + 1]!)
      this.act('shake', timings.shake.dur, timings.shake.dur, () => {
        const drops = pickups.shake(t)
        this.say(drops.length ? `Shook down ${drops.length}` : 'Already shaken today')
        const crown = { x: T[t * 4]!, y: this.game.ground(T[t * 4]!, T[t * 4 + 1]!) + T[t * 4 + 3]! * CROWN, z: T[t * 4 + 1]! }
        for (const d of drops) {
          this.hidden.add(d.id)
          this.fly(d.item, fall(crown, { x: d.x, y: this.game.ground(d.x, d.z), z: d.z }), () => this.hidden.delete(d.id))
        }
      })
    }
  }

  /** G: throws the food in hand ahead */
  pressG(): void {
    if (this.busy) return
    const { sim, partida, gardener: g, timings } = this.game
    const hand = this.hand
    if (!hand || !isFood(hand) || partida.bag[hand] < 1) {
      this.say('Hold a food to throw')
      return
    }
    this.act('throw', timings.throw.end, timings.throw.release, () => {
      const to = { x: g.pos.x + Math.cos(g.yaw) * THROW_DIST, z: g.pos.z - Math.sin(g.yaw) * THROW_DIST }
      const id = sim.throwFood(hand, to.x, to.z)
      if (id === null) {
        this.say('Nowhere for it to land')
        return
      }
      takeItem(partida.bag, hand)
      this.say(`Threw ${hand}`)
      const f = sim.groundFood.find((x) => x.id === id)!
      this.hiddenFood.add(id)
      this.fly(hand, toss(this.handAt(), { x: f.x, y: this.game.ground(f.x, f.z), z: f.z }), () => this.hiddenFood.delete(id))
      this.hand = handOf(partida.bag, hand)
      this.sync()
    })
  }

  /** R held (true) or let go (false): holding the food in hand out */
  holdR(on: boolean): void {
    const g = this.game.gardener
    this.rHeld = on
    if (!on) {
      this.offering = false
      if (g.act?.clip === 'offer') g.act = undefined
    } else if (on && !!this.hand && isFood(this.hand) && !this.busy) {
      this.offering = true
      if (g.act?.clip !== 'offer') g.act = { clip: 'offer', t: 0, dur: null }
    }
    this.sync()
  }

  /** where the hand is, near enough, for things flying to and from it */
  handAt(): P3 {
    const g = this.game.gardener
    return { x: g.pos.x + Math.cos(g.yaw) * 0.25, y: g.pos.y + HAND_Y, z: g.pos.z - Math.sin(g.yaw) * 0.25 }
  }

  fly(item: ItemKey, flight: Flight, land?: () => void) {
    this.flights.push({ id: `f${this.nextFlight++}`, item, flight, land })
  }

  /** the simulation holds what the hand does: food held out, or nothing */
  sync() {
    const { sim, partida } = this.game
    this.hand = handOf(partida.bag, this.hand)
    if (this.offering && !(this.hand && isFood(this.hand))) this.holdR(false)
    sim.hand = this.hand && isFood(this.hand) ? this.hand : null
    sim.offering = this.offering
  }

  /** once a frame: the effect waiting for its moment, the flights, the hand kept to what the bag has */
  tick(dt: number) {
    if (this.pending && (this.pending.left -= dt) <= 0) {
      const run = this.pending.run
      this.pending = null
      run()
    }
    this.flights = this.flights.filter((f) => {
      if (!step(f.flight, dt)) return true
      f.land?.()
      return false
    })
    // the comedero's maíz as the gallos have left it
    const c = this.game.sim.tagged('comedero')
    this.game.partida.comedero.left = c ? c.bites : 0
    // re-raise the offer when the one-shot ends and R is still held
    if (this.rHeld && !this.busy && !!this.hand && isFood(this.hand) && !this.offering) {
      this.offering = true
      this.game.gardener.act = { clip: 'offer', t: 0, dur: null }
    }
    this.sync()
  }
}
```

- [ ] **Step 5: Run the tests.** `pnpm test:fauna` should give `ℹ pass 157`, `ℹ fail 0`.

- [ ] **Step 6: Write the clip checks.** Replace `scripts/humano/check.mjs` with the following, then run `node scripts/humano/check.mjs`. Expected: `FAIL the hand clips are registered` (there's no `sow` yet), and more failures.

```js
// PROTOTYPE tooling — Node checks for the humans' clips (humano/pose.ts): the gardener's hand clips (pick, throw,
// shake, offer, sow) start and end where they should, never bend a knee backwards, loop without a jump, and hold no NaN.
// Loads the TypeScript through Vite, as scripts/vestidor/check.mjs does. usage: node scripts/humano/check.mjs
import assert from 'node:assert/strict'
import { createServer } from 'vite'

const server = await createServer({ configFile: false, logLevel: 'warn', appType: 'custom', server: { middlewareMode: true, hmr: false } })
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
  const P = await server.ssrLoadModule('/src/pinata/prototype/humano/pose.ts')
  const A = { arms: 1, legs: 1, body: 1, head: 1, hands: 1, rate: 1 }
  const finite = (pose) => Object.values(pose.rot).every((r) => r.every(Number.isFinite)) && pose.lift.every(Number.isFinite) && Number.isFinite(pose.curl.R)
  const near = (a, b, e = 1e-6) => Math.abs(a - b) < e
  const same = (p, q) => Object.keys({ ...p.rot, ...q.rot }).every((n) => [0, 1, 2].every((j) => near((p.rot[n] ?? [0, 0, 0])[j], (q.rot[n] ?? [0, 0, 0])[j], 1e-3))) && near(p.lift[1], q.lift[1], 1e-4)
  const standing = P.CLIPS.jump(0, A)

  await check('the hand clips are registered', () => {
    for (const k of ['pick', 'throw', 'shake', 'offer', 'sow']) assert.equal(typeof P.CLIPS[k], 'function', k)
  })
  await check('pick, throw and sow start and end standing, and hold their last pose past the end', () => {
    for (const [k, T] of [['pick', P.PICK], ['throw', P.THROW], ['sow', P.SOW]]) {
      assert.ok(same(P.CLIPS[k](0, A), standing), `${k} at 0`)
      assert.ok(same(P.CLIPS[k](T.end, A), P.CLIPS[k](T.end + 5, A)), `${k} held`)
      assert.ok(Math.abs(P.CLIPS[k](T.end, A).lift[1]) < 1e-9, `${k} ends upright`)
    }
  })
  await check('pick bends down (the hips drop) and closes the hand at the grab', () => {
    const down = P.CLIPS.pick(P.PICK.reach, A)
    assert.ok(down.lift[1] < -0.08, `drop ${down.lift[1]}`)
    assert.ok(P.CLIPS.pick(P.PICK.grab, A).curl.R > 0.7)
    assert.ok(down.curl.R < 0.2)
  })
  await check('throw swings the right arm back, then past forward, the hand open at release', () => {
    assert.ok(P.CLIPS.throw(P.THROW.wind, A).rot.upperarmR[2] < -0.5)
    const let_ = P.CLIPS.throw(P.THROW.release, A)
    assert.ok(let_.rot.upperarmR[2] > 1)
    assert.ok(let_.curl.R < 0.1)
  })
  await check('shake loops seamlessly and pushes both arms forward', () => {
    const a = P.CLIPS.shake(0, A)
    const b = P.CLIPS.shake(P.SHAKE.dur, A)
    assert.ok(same(a, b))
    assert.ok(a.rot.upperarmR[2] > 1.1 && a.rot.upperarmL[2] > 1.1)
  })
  await check('sow kneels lower than a pick-up with the seeds in a fist, and opens the hand at the plant', () => {
    const down = P.CLIPS.sow(P.SOW.kneel, A)
    assert.ok(down.lift[1] < P.CLIPS.pick(P.PICK.reach, A).lift[1], `drop ${down.lift[1]}`)
    assert.ok(down.curl.R > 0.7)
    assert.ok(P.CLIPS.sow(P.SOW.plant, A).curl.R < 0.1)
    assert.ok(P.SOW.kneel < P.SOW.plant && P.SOW.plant < P.SOW.end)
  })
  await check('offer holds the right arm out forward', () => {
    for (const t of [0, 1.3, 7]) assert.ok(P.CLIPS.offer(t, A).rot.upperarmR[2] > 1)
  })
  await check('no knee bends backwards and nothing is NaN, all through every hand clip', () => {
    for (const k of ['pick', 'throw', 'shake', 'offer', 'sow'])
      for (let t = 0; t <= 2; t += 0.01) {
        const p = P.CLIPS[k](t, A)
        assert.ok(finite(p), `${k} at ${t}`)
        for (const n of ['shinR', 'shinL']) assert.ok((p.rot[n]?.[2] ?? 0) <= 1e-9, `${k} ${n} at ${t}`)
      }
  })
} finally {
  await server.close()
}
if (failed) {
  console.log(`${failed} failed`)
  process.exit(1)
}
console.log('all ok')
```

- [ ] **Step 7: Add the sow clip to `humano/pose.ts`.**
  1. Right after the line `export const SHAKE = { dur: 0.9, shoves: 3 } as const`, insert:

```ts
/** Sowing's timeline (s): down on bent knees by `kneel` with the seeds in the closed right hand, the hand pressed into
 * the soil and opened at `plant` (the seeds go in there), and up again by `end`. Played once. */
export const SOW = { kneel: 0.4, plant: 0.75, end: 1.25 } as const
```

  2. Right before the line `// the throw: weight back, the right arm swung behind; then forward and up past the hip, the hand opening; a follow-through`, insert (with a blank line after it):

```ts
// sowing: lower than a pick-up, knees wide, the back bowed and the head down to the tile, the right hand low and forward
// in a fist; then pressed a little further in and opened; held there a moment before standing
const SOW_DOWN: JumpKey = (() => {
  const rot: Record<string, Euler3> = {
    spine: [0, 0, -0.5],
    chest: [0, 0, -0.3],
    neck: [0, 0, 0.15],
    head: [0, 0, 0.3],
    upperarmR: [0.15, 0, 0.75],
    forearmR: [0, 0, 0.45],
    handR: [0, 0, -0.1],
    upperarmL: [-0.45, 0, 0.35],
    forearmL: [0, 0, 0.7],
  }
  return { at: SOW.kneel, rot, curl: 0.8, y: squat(rot, 1.1, 0.4, 0.2) }
})()
const SOW_PRESS: JumpKey = { ...SOW_DOWN, at: SOW.plant, rot: { ...SOW_DOWN.rot, upperarmR: [0.15, 0, 0.95], forearmR: [0, 0, 0.3] }, curl: 0.05 }
const SOW_KEYS: JumpKey[] = [STAND, SOW_DOWN, SOW_PRESS, { ...SOW_PRESS, at: SOW.plant + 0.15 }, { ...STAND, at: SOW.end }]
const SOW_EASE = [easeInOut, easeInOut, easeInOut, easeInOut]

/** Kneeling to sow on the tile ahead: down with the seeds in the right fist, pressed in and let go, up again (SOW's
 * timeline, played once). */
export function sowPose(t: number, a: Amounts): Pose {
  return keyed(SOW_KEYS, SOW_EASE, t, a)
}
```

  3. In `export const CLIPS = { … }`, add `  sow: sowPose,` after `  offer: offerPose,`.
  4. Change the `HumanoClip` line to `export type HumanoClip = Exclude<keyof typeof CLIPS, 'jump' | 'pick' | 'throw' | 'shake' | 'offer' | 'sow'>`.

- [ ] **Step 8: Let the gardener play it, and give the park its timing.**
  - In `jardin/gardener.tsx`:
    - change `act?: { clip: 'pick' | 'throw' | 'shake' | 'offer'; t: number; dur: number | null }` to `act?: { clip: 'pick' | 'throw' | 'shake' | 'offer' | 'sow'; t: number; dur: number | null }`;
    - in the header comment, change `(pick, throw, shake, offer)` to `(pick, throw, shake, offer, sow)`.
  - In `parque/faunaGame.tsx`:
    - change `import { PICK, SHAKE, THROW } from '../humano/pose'` to `import { PICK, SHAKE, SOW, THROW } from '../humano/pose'`;
    - change `timings: { pick: PICK, throw: THROW, shake: SHAKE },` to `timings: { pick: PICK, throw: THROW, shake: SHAKE, sow: SOW },`.

- [ ] **Step 9: Run the checks.**
  - `node scripts/humano/check.mjs`: eight `ok` lines and `all ok`.
  - `pnpm test:fauna`: `ℹ pass 157`.
  - `node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep -E "jardin/|mundo/|parque/|humano/pose"`: no output.

- [ ] **Step 10: Commit**

```bash
git add src/pinata/prototype/mundo/controls.ts src/pinata/prototype/mundo/controls.test.ts src/pinata/prototype/mundo/feeding.ts src/pinata/prototype/mundo/feeding.test.ts scripts/humano/check.mjs src/pinata/prototype/humano/pose.ts src/pinata/prototype/jardin/gardener.tsx src/pinata/prototype/parque/faunaGame.tsx
git commit -m "Hands: E with seeds in hand kneels and sows the garden's free tile ahead (the seed spent only if it goes in), E by a ripe crop harvests it at the grab (its food and one or two seeds in the bag, the food hopping to the hand; a cempasúchil in bloom only after the comedero, as it takes the flower); the kneel-and-sow clip, checked through Vite (lower than a pick-up, the fist opening at the planting, ends standing)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: The jardín's editing, shared

**Files:**
- Create: `src/pinata/prototype/jardin/editor.tsx`
- Modify (whole file below): `src/pinata/prototype/jardin/Garden.tsx`, `src/pinata/prototype/jardin/pieces.tsx`
- Modify (one line): `src/pinata/prototype/jardin/facts.ts`

**Interfaces:**
- Consumes: `GardenPlot` (Task 2); `tileCentre` and `tileOf` (Task 2).
- Produces (`jardin/editor.tsx`):
  - `BRUSH_R`, `Tool`, `ToolDef` and `editTools(nopal)`: the eleven tools, and the park passes `'nopalLiso'`.
  - `groundHit` and `Sculptor`, moved here unchanged apart from `sim` becoming optional.
  - `BrushState`, `PlotEditor` and `usePlotEditor({ field, plot, tools, active, controls, now, onStroke? })`, which returns the tool state, `key(k)`, the ground handlers and `onPiece`.
  - `EditMarks({ ed, field, plot, active, sim? })`, `ToolButtons({ ed })`, and `usePlotState(plot) → { pieces, crops }`.
- Produces (`jardin/pieces.tsx`):
  - `growthOf(p, now, grow = GROW_S)`.
  - `Pieces` gains `grow?` and takes a `readonly Placed[]`.
  - `flowerMeshes(plants)`, `FlowerMeshes` and `putFlowers(f, base, g, y0, k) → next slot`.
  - A pot is drawn once more after it stops growing, so a jump of the clock shows it in bloom.

`Garden.tsx` keeps every behaviour: tools on 1–4, E Q F G T C X and R; the ghost, the ring, the chalk outline redrawn after a stroke; the benchmark's preset garden and its sculpting phase; the visitors. The pieces now live in a `GardenPlot`, which checks that a tile is dry the same way as before (`WATER + 0.08`).

- [ ] **Step 1: Create `jardin/editor.tsx`:**

```tsx
// PROTOTYPE — editing a garden plot, shared by the jardín sandbox and the park (docs/pinata-logic-and-behaviour.md,
// decisions 61 and 70): the tools (four pieces on 1–4, the brushes — E raise, Q dig, F flatten, G smooth, T tierra,
// C cantera — X remove, R turn), the sculpting under a held brush (Sculptor), the tile ghost and the brush's ring, and
// the plot's ground and pieces' pointer handlers: a click places the chosen piece on a free tile, a held button
// sculpts, a click with X (or a right-click) takes a piece away. The pieces are the page's GardenPlot
// (../mundo/garden.ts); the ground is its Heightfield.
import { useEffect, useMemo, useRef, useState } from 'react'
import { type ThreeEvent, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { GardenPlot } from '../mundo/garden'
import { type Placed, tileCentre, tileOf } from './grid'
import type { PropKey } from './props'
import { type Brush, type Heightfield, inPlot } from './terrain'
import s from './Jardin.module.css'

export const BRUSH_R = 1.4

export type Tool = { kind: 'piece'; key: PropKey } | { kind: 'brush'; brush: Brush } | { kind: 'remove' }
export interface ToolDef {
  key: string
  label: string
  color: string
  tool: Tool
}

/** the editing tools, with the nopal the page places (the park's is bare: its tunas are pickups) */
export function editTools(nopal: 'nopal' | 'nopalLiso' = 'nopal'): ToolDef[] {
  return [
    { key: '1', label: 'Cempasúchil', color: '#f28c1b', tool: { kind: 'piece', key: 'maceta' } },
    { key: '2', label: 'Árbol', color: '#3f9a45', tool: { kind: 'piece', key: 'arbol' } },
    { key: '3', label: 'Nopal', color: '#63ab4b', tool: { kind: 'piece', key: nopal } },
    { key: '4', label: 'Comedero', color: '#a8733f', tool: { kind: 'piece', key: 'comedero' } },
    { key: 'e', label: 'Elevar', color: '#a3cf6a', tool: { kind: 'brush', brush: 'raise' } },
    { key: 'q', label: 'Excavar', color: '#3aa0d8', tool: { kind: 'brush', brush: 'dig' } },
    { key: 'f', label: 'Aplanar', color: '#dcb97c', tool: { kind: 'brush', brush: 'flatten' } },
    { key: 'g', label: 'Suavizar', color: '#c9a2b4', tool: { kind: 'brush', brush: 'smooth' } },
    { key: 't', label: 'Tierra', color: '#7b5636', tool: { kind: 'brush', brush: 'tierra' } },
    { key: 'c', label: 'Cantera', color: '#d9b98f', tool: { kind: 'brush', brush: 'cantera' } },
    { key: 'x', label: 'Quitar', color: '#d9412b', tool: { kind: 'remove' } },
  ]
}

/** where a ray from the camera meets the ground: stepped along until it's below the ground, then narrowed down (no
 * triangles tested, unlike a raycast against the mesh) */
export function groundHit(field: Heightfield, ray: THREE.Ray): THREE.Vector3 | null {
  const p = new THREE.Vector3()
  const below = (t: number) => {
    ray.at(t, p)
    return p.y <= field.at(p.x, p.z)
  }
  let prev = 0
  for (let t = 0.5; t < 150; t += 0.5) {
    if (!below(t)) {
      prev = t
      continue
    }
    let lo = prev
    let hi = t
    for (let k = 0; k < 10; k++) {
      const mid = (lo + hi) / 2
      if (below(mid)) hi = mid
      else lo = mid
    }
    ray.at(hi, p)
    return p
  }
  return null
}

export interface BrushState {
  on: boolean
  kind: Brush | null
  x: number
  z: number
  show: boolean
}

/**
 * Sculpts under the held brush every frame and draws the brush's ring. During a stroke the scene's own pointer events
 * are off (no raycast of the ground's triangles, or of every piece's, per finger movement): the brush follows the
 * pointer by `groundHit` instead. The heights change every frame; the mesh is sent to the GPU at most 30 times a
 * second (see Heightfield.flush), and once more when the stroke ends.
 */
export function Sculptor({
  field,
  brush,
  ring,
  sim,
}: {
  field: Heightfield
  brush: React.RefObject<BrushState>
  ring: React.RefObject<THREE.Mesh | null>
  /** the benchmark's sculpting phase: a brush held and circled, raising then digging */
  sim?: React.RefObject<boolean>
}) {
  const camera = useThree((st) => st.camera)
  const setEvents = useThree((st) => st.setEvents)
  const canvas = useThree((st) => st.gl.domElement)
  const simT = useRef(0)
  const sinceFlush = useRef(0)
  const stroking = useRef(false)
  const pointer = useRef<{ x: number; y: number } | null>(null)
  const ray = useMemo(() => new THREE.Raycaster(), [])
  const ndc = useMemo(() => new THREE.Vector2(), [])
  useEffect(() => {
    const move = (e: PointerEvent) => void (pointer.current = { x: e.clientX, y: e.clientY })
    addEventListener('pointermove', move)
    addEventListener('pointerdown', move)
    return () => {
      removeEventListener('pointermove', move)
      removeEventListener('pointerdown', move)
    }
  }, [])
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05)
    const b = brush.current
    const simming = !!sim?.current
    const on = simming || (b.on && !!b.kind)
    if (on !== stroking.current) {
      stroking.current = on
      setEvents({ enabled: !on })
    }
    if (simming) {
      // where a finger circling the middle of the screen would be
      simT.current += dt
      const t = simT.current
      ndc.set(Math.cos(t) * 0.25, -0.15 + Math.sin(t) * 0.12)
      ray.setFromCamera(ndc, camera)
      const hit = groundHit(field, ray.ray)
      if (hit && inPlot(hit.x, hit.z)) field.sculpt(t % 2.4 < 1.2 ? 'raise' : 'dig', hit.x, hit.z, BRUSH_R, dt)
    } else if (on && b.kind) {
      const pt = pointer.current
      if (pt) {
        const r = canvas.getBoundingClientRect()
        ndc.set(((pt.x - r.left) / r.width) * 2 - 1, -((pt.y - r.top) / r.height) * 2 + 1)
        ray.setFromCamera(ndc, camera)
        const hit = groundHit(field, ray.ray)
        if (hit) {
          b.x = hit.x
          b.z = hit.z
          b.show = inPlot(hit.x, hit.z)
        }
      }
      field.sculpt(b.kind, b.x, b.z, BRUSH_R, dt)
    }
    sinceFlush.current += raw
    if (field.pending && (sinceFlush.current >= 1 / 30 || !on)) {
      field.flush()
      sinceFlush.current = 0
    }
    const r = ring.current
    if (r) {
      r.visible = b.show && !!b.kind
      r.position.set(b.x, field.at(b.x, b.z) + 0.06, b.z)
    }
  })
  return null
}

export interface PlotEditor {
  tools: ToolDef[]
  toolIdx: number
  setToolIdx: (i: number) => void
  tool: Tool
  rot: number
  /** the tile under a mouse (not a finger), for the ghost */
  hover: [number, number] | null
  brush: React.RefObject<BrushState>
  ring: React.RefObject<THREE.Mesh | null>
  /** a key pressed while editing: a tool's key picks it, R turns the piece */
  key: (k: string) => void
  /** for the plot's ground mesh while editing */
  onPointerMove: (e: ThreeEvent<PointerEvent>) => void
  onPointerOut: () => void
  onPointerDown: (e: ThreeEvent<PointerEvent>) => void
  onClick: (e: ThreeEvent<MouseEvent>) => void
  /** for the pieces: a tap on one with X (or a right-click) takes it away */
  onPiece: (p: Placed, e: ThreeEvent<MouseEvent>) => void
}

/**
 * The editing of a plot: the chosen tool and turn, the brush, and the handlers for its ground and pieces. `active`
 * says whether editing is on (off, the brush is dropped and nothing is placed); `now` is the page's garden clock for
 * a new piece's `at`; `onStroke` hears when a sculpting stroke ends (the jardín redraws its chalk outline).
 */
export function usePlotEditor(o: {
  field: Heightfield
  plot: GardenPlot
  tools: ToolDef[]
  active: boolean
  controls: React.RefObject<{ enabled: boolean } | null>
  now: () => number
  onStroke?: () => void
}): PlotEditor {
  const { field, plot, tools, active, controls, now } = o
  const [toolIdx, setToolIdx] = useState(0)
  const [rot, setRot] = useState(0)
  const [hover, setHover] = useState<[number, number] | null>(null)
  const brush = useRef<BrushState>({ on: false, kind: null, x: 0, z: 0, show: false })
  const ring = useRef<THREE.Mesh>(null)
  const onStroke = useRef(o.onStroke)
  onStroke.current = o.onStroke
  const tool = tools[toolIdx]!.tool
  brush.current.kind = active && tool.kind === 'brush' ? tool.brush : null
  // let go of the brush anywhere
  useEffect(() => {
    const up = () => {
      if (!brush.current.on) return
      brush.current.on = false
      if (controls.current) controls.current.enabled = true
      onStroke.current?.()
    }
    addEventListener('pointerup', up)
    return () => removeEventListener('pointerup', up)
  }, [controls])
  useEffect(() => {
    if (active) return
    brush.current.on = false
    brush.current.show = false
    setHover(null)
  }, [active])
  const tileAt = (e: ThreeEvent<PointerEvent | MouseEvent>): [number, number] => [tileOf(e.point.x), tileOf(e.point.z)]
  return {
    tools,
    toolIdx,
    setToolIdx,
    tool,
    rot,
    hover,
    brush,
    ring,
    key: (k) => {
      if (!active) return
      const i = tools.findIndex((t) => t.key === k)
      if (i >= 0) setToolIdx(i)
      if (k === 'r') setRot((r) => (r + 1) % 4)
    },
    onPointerMove: (e) => {
      brush.current.x = e.point.x
      brush.current.z = e.point.z
      brush.current.show = inPlot(e.point.x, e.point.z)
      // a finger has no hover: only a mouse gets the tile ghost (and its re-render); not editing, none
      if (e.pointerType === 'touch' || !active) return
      const t = tileAt(e)
      if (!hover || hover[0] !== t[0] || hover[1] !== t[1]) setHover(t)
    },
    onPointerOut: () => {
      brush.current.show = false
      setHover(null)
    },
    onPointerDown: (e) => {
      if (!active || e.button !== 0 || tool.kind !== 'brush' || !inPlot(e.point.x, e.point.z)) return
      brush.current.on = true
      if (controls.current) controls.current.enabled = false
    },
    onClick: (e) => {
      if (!active || e.delta > 4 || tool.kind !== 'piece') return
      const [tx, tz] = tileAt(e)
      plot.place(tool.key, tx, tz, rot, now())
    },
    onPiece: (p, e) => {
      // a tap on a piece is for the piece, not the ground behind it
      e.stopPropagation()
      if (active && (e.nativeEvent.type === 'contextmenu' || (tool.kind === 'remove' && e.delta <= 4))) plot.remove(p.id)
    },
  }
}

/** the tile ghost under the mouse (a piece tool) and the brush's ring, and the sculpting itself */
export function EditMarks({ ed, field, plot, active, sim }: { ed: PlotEditor; field: Heightfield; plot: GardenPlot; active: boolean; sim?: React.RefObject<boolean> }) {
  const h = ed.hover
  const ok = h && ed.tool.kind === 'piece' ? plot.free(h[0], h[1]) : false
  return (
    <>
      {h && active && ed.tool.kind === 'piece' && (
        <mesh position={[tileCentre(h[0]), field.at(tileCentre(h[0]), tileCentre(h[1])) + 0.04, tileCentre(h[1])]} rotation-x={-Math.PI / 2} raycast={() => null}>
          <planeGeometry args={[0.96, 0.96]} />
          <meshBasicMaterial color={ok ? '#fff6e0' : '#ff5a5a'} transparent opacity={0.45} depthWrite={false} />
        </mesh>
      )}
      <mesh ref={ed.ring} rotation-x={-Math.PI / 2} raycast={() => null} visible={false}>
        <ringGeometry args={[BRUSH_R - 0.08, BRUSH_R, 48]} />
        <meshBasicMaterial color="#fff6e0" transparent opacity={0.8} depthWrite={false} />
      </mesh>
      <Sculptor field={field} brush={ed.brush} ring={ed.ring} sim={sim} />
    </>
  )
}

/** the tools as the toolbar's buttons (inside the page's own bar) */
export function ToolButtons({ ed }: { ed: PlotEditor }) {
  return (
    <>
      {ed.tools.map((t, i) => (
        <button key={t.key} type="button" className={s.slot} aria-pressed={i === ed.toolIdx} onClick={() => ed.setToolIdx(i)}>
          <span className={s.swatch} style={{ background: t.color }} />
          {t.label}
          <span className={s.key}>{t.key.toUpperCase()}</span>
        </button>
      ))}
    </>
  )
}

/** a GardenPlot's pieces and crops as React state: the page re-renders when they change */
export function usePlotState(plot: GardenPlot) {
  const [state, setState] = useState(() => ({ pieces: plot.pieces, crops: plot.crops }))
  useEffect(() => {
    const read = () => setState({ pieces: plot.pieces, crops: plot.crops })
    read()
    return plot.on(read)
  }, [plot])
  return state
}
```

- [ ] **Step 2: Replace `jardin/pieces.tsx`:**

```tsx
// PROTOTYPE — the placed pieces, instanced: each kind of piece (and each part of it) is one draw for every copy placed,
// and the cempasúchil's flowers, across every pot, are four (stems, leaves, buds, pompoms). Round 2 drew each piece as
// its own meshes and each pot's five flowers as four meshes apiece: a busy garden came to ~210 draw calls with shadows,
// too many for a phone. Tapping a piece still finds it (by its instance), so it can be removed.
import { useEffect, useMemo, useRef } from 'react'
import { type ThreeEvent, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { buildCards, crepeMaterial, pompomCards } from './crepe'
import { POT_TOP, type PropKey, prop } from './props'
import { PLOT, type Placed, tileCentre } from './grid'
import type { Heightfield } from './terrain'

export { type Placed, tileCentre }

/** how long a pot of cempasúchil takes to bloom, on the jardín's clock (s); a page on another clock passes its own */
export const GROW_S = 40
/** how many of one kind of piece the garden can hold (a 20 × 20 plot of 1 m tiles) */
const CAP = PLOT * PLOT

/** how far a pot has grown (0–1) at `now`, blooming `grow` after it went in (both on the page's garden clock) */
export const growthOf = (p: Placed, now: number, grow = GROW_S) => THREE.MathUtils.clamp((now - p.at) / grow, 0, 1)
/** a placed piece's ground height (a little sunk in, so it sits in the paper rather than on it) */
const baseY = (field: Heightfield, p: Placed) => field.at(tileCentre(p.tx), tileCentre(p.tz)) - 0.03

/** a piece's place and turn */
export function pieceMatrix(field: Heightfield, p: Placed, out: THREE.Matrix4) {
  return out.compose(
    new THREE.Vector3(tileCentre(p.tx), baseY(field, p), tileCentre(p.tz)),
    new THREE.Quaternion().setFromAxisAngle(UP, (-p.rot * Math.PI) / 2),
    ONE,
  )
}
const UP = new THREE.Vector3(0, 1, 0)
const ONE = new THREE.Vector3(1, 1, 1)

/** An instanced mesh for the pieces: casts and takes shadows, never culled as a whole (its copies span the plot). */
function instanced(geometry: THREE.BufferGeometry, material: THREE.Material, count: number) {
  const m = new THREE.InstancedMesh(geometry, material, count)
  m.castShadow = true
  m.receiveShadow = true
  m.frustumCulled = false
  m.count = 0
  return m
}

/** Every copy of one kind of piece: one instanced mesh per part of it. */
function Kind({ kind, list, field, onPick }: { kind: PropKey; list: Placed[]; field: Heightfield; onPick: (p: Placed, e: ThreeEvent<MouseEvent>) => void }) {
  const meshes = useMemo(() => prop(kind).meshes.map((m) => instanced(m.geometry, m.material, CAP)), [kind])
  const seen = useRef({ list: null as Placed[] | null, version: -1 })
  const mat = useMemo(() => new THREE.Matrix4(), [])
  useFrame(() => {
    if (seen.current.list === list && seen.current.version === field.version) return
    seen.current = { list, version: field.version }
    list.forEach((p, i) => {
      pieceMatrix(field, p, mat)
      for (const m of meshes) m.setMatrixAt(i, mat)
    })
    for (const m of meshes) {
      m.count = list.length
      m.instanceMatrix.needsUpdate = true
    }
  })
  useEffect(() => () => meshes.forEach((m) => m.dispose()), [meshes])
  const pick = (e: ThreeEvent<MouseEvent>) => {
    const p = e.instanceId === undefined ? undefined : list[e.instanceId]
    if (p) onPick(p, e)
  }
  return (
    <>
      {meshes.map((m, i) => (
        <primitive key={i} object={m} onClick={pick} onContextMenu={pick} />
      ))}
    </>
  )
}

// ── the cempasúchil: five stems per pot that sprout, bud and burst into crepe pompoms ──────────────────────────────

export const FLOWERS: [number, number, number][] = [
  [0, 0, 0.44],
  [0.14, 0.08, 0.36],
  [-0.13, 0.1, 0.34],
  [0.07, -0.15, 0.32],
  [-0.09, -0.12, 0.38],
]

/** the cempasúchil's flower parts, instanced for `plants` plants of five flowers (the pots here, the park's crops) */
export function flowerMeshes(plants = CAP) {
  const crepe = crepeMaterial().material
  const stemMat = new THREE.MeshStandardMaterial({ color: '#3a8a3c', roughness: 1 })
  const leaf = buildCards(
    [0, 2.1, 4.2].map((a) => ({
      p: [0, 0, 0] as [number, number, number],
      up: [Math.cos(a), 0, Math.sin(a)] as [number, number, number],
      dir: [0, 1, 0] as [number, number, number],
      lift: 0.6,
      len: 0.16,
      wid: 0.07,
      color: new THREE.Color('#3f9a45'),
    })),
  ).geometry
  const n = plants * FLOWERS.length
  return {
    stems: instanced(new THREE.CylinderGeometry(0.012, 0.016, 1, 5).translate(0, 0.5, 0), stemMat, n),
    leaves: instanced(leaf, crepe, n),
    buds: instanced(new THREE.IcosahedronGeometry(0.045, 1), stemMat, n),
    heads: instanced(buildCards(pompomCards(0.1, 80, ['#ffa31a', '#ffb733', '#ff8a00', '#ffc94a'], 2)).geometry, crepe, n),
  }
}

export type FlowerMeshes = ReturnType<typeof flowerMeshes>

const flowerTmp = { local: new THREE.Matrix4(), out: new THREE.Matrix4(), q: new THREE.Quaternion(), v: new THREE.Vector3(), s: new THREE.Vector3() }

/** one plant's five flowers, grown to `g` (0–1), standing at height `y0` in `base`'s frame, into the meshes from slot
 * `k` on; the next free slot */
export function putFlowers(f: FlowerMeshes, base: THREE.Matrix4, g: number, y0: number, k: number) {
  const { local, out, q, v, s } = flowerTmp
  const put = (mesh: THREE.InstancedMesh, x: number, y: number, z: number, turn: number, sx: number, sy: number, sz: number) => {
    local.compose(v.set(x, y, z), q.setFromAxisAngle(UP, turn), s.set(sx, sy, sz))
    mesh.setMatrixAt(k, out.multiplyMatrices(base, local))
  }
  FLOWERS.forEach(([x, z, h], i) => {
    const stemH = h * THREE.MathUtils.smoothstep(g, 0.05, 0.6)
    const leafS = THREE.MathUtils.smoothstep(g, 0, 0.3) * 1.2 || 0.001
    const budS = g > 0.3 && g < 0.8 ? THREE.MathUtils.smoothstep(g, 0.3, 0.55) : 0.001
    const headS = Math.max(0.001, THREE.MathUtils.smoothstep(g, 0.62, 1))
    put(f.stems, x, y0, z, 0, 1, Math.max(stemH, 0.001), 1)
    put(f.leaves, x, y0, z, 0, leafS, leafS, leafS)
    put(f.buds, x, y0 + stemH, z, 0, budS, budS, budS)
    put(f.heads, x, y0 + stemH + 0.04, z, i, headS, headS, headS)
    k++
  })
  return k
}

/** Every pot's flowers, grown to where their pot's clock says: four instanced meshes for the lot. */
function Flowers({ pots, field, clock, grow }: { pots: Placed[]; field: Heightfield; clock: React.RefObject<number>; grow: number }) {
  const f = useMemo(() => flowerMeshes(), [])
  const seen = useRef({ pots: null as Placed[] | null, version: -1, growing: false })
  const pot = useMemo(() => new THREE.Matrix4(), [])
  useFrame(() => {
    const now = clock.current
    const growing = pots.some((p) => growthOf(p, now, grow) < 1)
    // grown flowers on still ground don't move: only recompute when something does (once more after the last grows,
    // even if the clock jumped past its bloom)
    const l = seen.current
    if (!growing && !l.growing && l.pots === pots && l.version === field.version) return
    seen.current = { pots, version: field.version, growing }
    let k = 0
    for (const p of pots) k = putFlowers(f, pieceMatrix(field, p, pot), growthOf(p, now, grow), POT_TOP - 0.01, k)
    for (const m of Object.values(f)) {
      m.count = k
      m.instanceMatrix.needsUpdate = true
    }
  })
  return (
    <>
      {Object.values(f).map((m, i) => (
        <primitive key={i} object={m} raycast={() => null} />
      ))}
    </>
  )
}

const KINDS: PropKey[] = ['maceta', 'arbol', 'nopal', 'nopalLiso', 'comedero']

/** All the placed pieces, each kind instanced, and the pots' flowers (blooming `grow` after they went in, on `clock`). */
export function Pieces({
  pieces,
  field,
  clock,
  grow = GROW_S,
  onPick,
}: {
  pieces: readonly Placed[]
  field: Heightfield
  clock: React.RefObject<number>
  grow?: number
  onPick: (p: Placed, e: ThreeEvent<MouseEvent>) => void
}) {
  const byKind = useMemo(() => Object.fromEntries(KINDS.map((k) => [k, pieces.filter((p) => p.key === k)])) as Record<PropKey, Placed[]>, [pieces])
  return (
    <group userData={{ perf: 'pieces' }}>
      {KINDS.map((k) => byKind[k].length > 0 && <Kind key={k} kind={k} list={byKind[k]} field={field} onPick={onPick} />)}
      {byKind.maceta.length > 0 && <Flowers pots={byKind.maceta} field={field} clock={clock} grow={grow} />}
    </group>
  )
}
```

- [ ] **Step 3: Replace `jardin/Garden.tsx`:**

```tsx
// PROTOTYPE — rounds 3–7 of the garden builder: round 2's mosaic ground redrawn in pointed-oval pieces (Flecos or
// Briznas on the flat; walls of soil, or cantera where the player paints them: leafGround.ts), with paper grass, shadows, hills out to the horizon and a performance
// panel. A 20 × 20 m plot in the park's hills. Sculpt it like clay (hold the button: a soft round brush raises, digs,
// flattens or smooths), place four papercraft pieces on its 1 m grid, and the first attract loop runs: plant cempasúchil, it
// grows, a monarca notices, visits, says what it wants (3 in bloom, a pond, a tree) and, given them, moves in.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, type ThreeEvent, useFrame, useThree } from '@react-three/fiber'
import { Line, OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { DebugHandle, Hint, Horizon, Lights, Wanderer, useHotkeys } from './common'
import { Follow, Gardener, newGardener } from './gardener'
import { Grass } from './grass'
import { type FlatKey, type GroundLook, PATTERNS, groundLook, leafMaterial } from './leafGround'
import { BenchDriver, type BenchRow } from './bench'
import { PerfPanel, PerfProbe, usePerf } from './perf'
import { BlobShadows, type Quality, Resolution, ShadowMap, defaultQuality, isPhone } from './quality'
import { EditMarks, ToolButtons, editTools, usePlotEditor, usePlotState } from './editor'
import { GROW_S, Pieces, growthOf, tileCentre } from './pieces'
import { type PropKey, prop } from './props'
import { skirtGeometry } from './skirt'
import { Heightfield, PLOT, WATER } from './terrain'
import { GardenPlot } from '../mundo/garden'
import { Confetti, useConfetti } from './confetti'
import { type Facts, readGarden } from './facts'
import { SPECIES, met } from './species'
import { type Outfit, loadOutfit } from '../vestidor/outfit'
import { VestidorStage } from '../vestidor/VestidorStage'
import { type Phase, Visitor } from './visitors'
import s from './Jardin.module.css'

const HALF = PLOT / 2
const TOOLS = editTools()

// ── the page ───────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The camera's controls, made for phones: while a drag or pinch is actually moving the camera, the scene stops
 * raycasting every finger movement against the ground (and re-rendering the page each time the tile under it changes),
 * and the canvas drops its resolution (with <Resolution>), sharpening again as soon as it stops. Only a camera the
 * player is moving (a drag, a pinch, and its easing out) drops it: the camera following the gardener changes every
 * frame, and with OrbitControls' own `regress` a walk kept the garden blurred the whole way. A tap that doesn't move the
 * camera still reaches the scene, so tap-to-place works.
 */
function Camera({ controls }: { controls: React.RefObject<{ enabled: boolean } | null> }) {
  const setEvents = useThree((st) => st.setEvents)
  const regress = useThree((st) => st.performance.regress)
  const dragging = useRef(false)
  const muted = useRef(false)
  /** when the player last let go (the camera eases on a little after) */
  const released = useRef(-Infinity)
  return (
    <OrbitControls
      ref={controls as never}
      makeDefault
      target={[0, 0, 0]}
      maxPolarAngle={1.42}
      minDistance={4}
      maxDistance={60}
      enableDamping
      dampingFactor={0.15}
      onStart={() => void (dragging.current = true)}
      onChange={() => {
        if (dragging.current || performance.now() - released.current < 400) regress()
        if (dragging.current && !muted.current) {
          muted.current = true
          setEvents({ enabled: false })
        }
      }}
      onEnd={() => {
        dragging.current = false
        released.current = performance.now()
        if (muted.current) {
          muted.current = false
          setEvents({ enabled: true })
        }
      }}
    />
  )
}

/**
 * Antialiasing (smoothing the edges of shapes) costs a phone a lot of pixel work, and the paper look hides jagged edges
 * well: off on phones, on elsewhere. ?aa=1 or ?aa=0 overrides, to compare (the canvas only takes it when it's made).
 */
function smoothEdges() {
  const aa = new URLSearchParams(location.search).get('aa')
  return aa === '1' ? true : aa === '0' ? false : !isPhone()
}

export function Garden({ flat, onFlat, bench }: { flat: FlatKey; onFlat: (f: FlatKey) => void; bench?: { onDone: (rows: BenchRow[]) => void } }) {
  const field = useMemo(() => new Heightfield(), [])
  const leaf = useMemo(() => leafMaterial(flat), [flat])
  const skirt = useMemo(skirtGeometry, [])
  const [look, setLook] = useState<GroundLook>(() => groundLook(flat))
  const [grass, setGrass] = useState(0.7)
  const [shadows, setShadows] = useState(true)
  const [quality, setQuality] = useState<Quality>(defaultQuality)
  useEffect(() => leaf.set(look), [leaf, look])
  const perf = usePerf()

  // the pieces on the plot (the garden's model, shared with the park): a tile is free if it's dry
  const plot = useMemo(() => new GardenPlot({ dry: (tx, tz) => field.at(tileCentre(tx), tileCentre(tz)) > WATER + 0.08 }), [field])
  const { pieces } = usePlotState(plot)
  const [version, setVersion] = useState(0)
  const [speed, setSpeed] = useState(1)
  // every piñata's standing, which one's details the panel shows, and what the garden is like (read twice a second)
  const [phases, setPhases] = useState<Record<string, Phase>>(() => Object.fromEntries(SPECIES.map((sp) => [sp.key, 'away'])))
  const [selected, setSelected] = useState<string | null>(null)
  // exploring (you're the gardener) or editing the garden (you're the cursor); B switches
  const [mode, setMode] = useState<'explore' | 'edit'>(() => (bench ? 'edit' : 'explore'))
  const explore = mode === 'explore'
  const gardener = useMemo(newGardener, [])
  // the gardener's outfit, made in the Vestidor: held here (not read by Gardener itself) so closing the Vestidor
  // overlay can re-dress it immediately
  const [outfit, setOutfit] = useState<Outfit>(loadOutfit)
  const [vestidorOpen, setVestidorOpen] = useState(false)
  const walkTo = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 4) return
    gardener.goal = e.point.clone()
  }
  const facts = useRef<Facts | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [, setTick] = useState(0)
  // on a phone the panel starts folded, so the garden isn't hidden behind it
  const [panelOpen, setPanelOpen] = useState(() => typeof window === 'undefined' || (window.innerWidth > 700 && window.innerHeight > 520))
  // Safari's own pinch-to-zoom the page, which fights the camera's pinch: off here
  useEffect(() => {
    const stop = (e: Event) => e.preventDefault()
    const kinds = ['gesturestart', 'gesturechange', 'gestureend'] as const
    for (const k of kinds) document.addEventListener(k, stop, { passive: false })
    return () => kinds.forEach((k) => document.removeEventListener(k, stop))
  }, [])
  const [benchReady, setBenchReady] = useState(false)
  const benchOut = useRef<HTMLParagraphElement>(null)
  const clock = useRef(0)
  // the benchmark's garden: a mound with a cantera face, a pond, cempasúchil already in bloom, a tree, a nopal, feeders
  useEffect(() => {
    if (!bench) return
    for (let i = 0; i < 40; i++) field.sculpt('raise', -4, -3, 1.6, 0.05)
    for (let i = 0; i < 30; i++) field.sculpt('cantera', -3, -3, 1.3, 0.05)
    for (let i = 0; i < 26; i++) field.sculpt('dig', 4, 3, 1.7, 0.05)
    const layout: [PropKey, number, number][] = [
      ['maceta', 1, -5], ['maceta', 2, -5], ['maceta', 1, -4], ['maceta', -1, 1], ['arbol', -6, 4], ['arbol', 6, -6],
      ['nopal', -2, 5], ['comedero', 6, -1], ['comedero', 0, 6],
    ]
    layout.forEach(([key, x, z], i) => plot.place(key, x + PLOT / 2, z + PLOT / 2, i + 1, clock.current - GROW_S))
    setVersion((v) => v + 1)
    setBenchReady(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const speedRef = useRef(speed)
  speedRef.current = speed
  const piecesRef = useRef(pieces)
  piecesRef.current = pieces
  const controls = useRef<{ enabled: boolean } | null>(null)
  const benchSculpt = useRef(false)
  const walkers = useMemo(() => [0, 1, 2, 3].map(() => new THREE.Vector4()), [])
  const confetti = useConfetti()
  // editing: the tools, the brush, the handlers for the ground and the pieces (the chalk outline redrawn after a stroke)
  const ed = usePlotEditor({ field, plot, tools: TOOLS, active: !explore, controls, now: () => clock.current, onStroke: () => setVersion((v) => v + 1) })
  const tool = ed.tool

  // build the pieces ahead of the first click (the tree takes a moment)
  useEffect(() => {
    const keys: PropKey[] = ['maceta', 'arbol', 'nopal', 'comedero']
    const ids = keys.map((k, i) => setTimeout(() => prop(k), 300 + i * 150))
    return () => ids.forEach(clearTimeout)
  }, [])
  // the garden's facts and the HUD's numbers (growth, the pond, the wants) refresh twice a second
  const phasesRef = useRef(phases)
  phasesRef.current = phases
  useEffect(() => {
    const read = () => {
      const residents = new Set(Object.entries(phasesRef.current).filter(([, p]) => p === 'resident').map(([k]) => k))
      facts.current = readGarden(field, piecesRef.current, clock.current, { x: walkers[0]!.x, z: walkers[0]!.y }, residents)
      setTick((t) => t + 1)
    }
    read()
    const id = setInterval(read, 500)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [field])

  useHotkeys((k) => {
    // the Vestidor overlay is a full-screen layer of its own; its buttons handle input, not the jardín's hotkeys
    if (vestidorOpen) return
    if (k === 'b' && !bench) setMode((m) => (m === 'explore' ? 'edit' : 'explore'))
    if (k === 'v' && explore && !bench) setVestidorOpen(true)
    ed.key(k)
  })

  const ground = (x: number, z: number) => {
    if (Math.abs(x) > 15 || Math.abs(z) > 15) return null
    if (plot.blocked(x, z)) return null
    const y = field.at(x, z)
    return y < WATER + 0.06 ? null : y
  }
  const pick = (): [number, number] => {
    const feeders = piecesRef.current.filter((p) => p.key === 'comedero')
    if (feeders.length && Math.random() < 0.5) {
      const p = feeders[Math.floor(Math.random() * feeders.length)]!
      return [tileCentre(p.tx), tileCentre(p.tz) + 1.1]
    }
    return [(Math.random() - 0.5) * PLOT * 0.9, (Math.random() - 0.5) * PLOT * 0.9]
  }

  // the plot's chalk outline, laid on the ground (again after each stroke)
  const outline = useMemo(() => {
    const pts: [number, number, number][] = []
    const edge = (x0: number, z0: number, x1: number, z1: number) => {
      for (let t = 0; t <= 1; t += 0.025) {
        const x = x0 + (x1 - x0) * t
        const z = z0 + (z1 - z0) * t
        pts.push([x, field.at(x, z) + 0.04, z])
      }
    }
    edge(-HALF, -HALF, HALF, -HALF)
    edge(HALF, -HALF, HALF, HALF)
    edge(HALF, HALF, -HALF, HALF)
    edge(-HALF, HALF, -HALF, -HALF)
    return pts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [field, version])

  const phaseLabel: Record<Phase, string> = {
    away: 'no ha llegado',
    visiting: 'de visita',
    leaving: 'se va… volverá',
    resident: 'vive aquí ♥',
  }
  const f = facts.current
  const growing = pieces.filter((p) => p.key === 'maceta').map((p) => growthOf(p, clock.current))

  return (
    <>
    <div className={s.page} onContextMenu={(e) => e.preventDefault()}>
      <Canvas
        flat
        shadows
        frameloop={vestidorOpen ? 'never' : 'always'}
        gl={{ antialias: smoothEdges() }}
        dpr={[1, quality.dpr]}
        performance={{ min: 0.5, debounce: 250 }}
        camera={{ position: [15, 11, 21], fov: 40, near: 0.1, far: 1500 }}
      >
        <Lights shadows={shadows} follow={explore ? gardener : null} />
        <Horizon />
        <Clock clock={clock} speed={speedRef} />
        {/* the land round the shaped ground, out to the horizon, in the same leaves */}
        <mesh
          geometry={skirt}
          material={leaf.material}
          receiveShadow
          // exploring, the land beyond the plot can be walked to as well
          raycast={explore ? THREE.Mesh.prototype.raycast : () => null}
          onClick={(e) => explore && walkTo(e)}
          userData={{ perf: 'ground' }}
        />
        <mesh
          geometry={field.geometry}
          material={leaf.material}
          receiveShadow
          userData={{ perf: 'ground' }}
          onPointerMove={(e) => {
            walkers[2]!.set(e.point.x, e.point.z, 0.45, 0.8)
            ed.onPointerMove(e)
          }}
          onPointerOut={() => {
            walkers[2]!.w = 0
            ed.onPointerOut()
          }}
          onPointerDown={ed.onPointerDown}
          onClick={(e) => (explore ? walkTo(e) : ed.onClick(e))}
        />
        <mesh rotation-x={-Math.PI / 2} position={[0, WATER, 0]} raycast={() => null} receiveShadow userData={{ perf: 'water' }}>
          <planeGeometry args={[PLOT, PLOT]} />
          <meshStandardMaterial color="#3aa0d8" transparent opacity={0.82} roughness={0.35} />
        </mesh>
        <Grass field={field} density={grass} />
        <Line points={outline} color="#fff6e0" lineWidth={2} transparent opacity={0.55} userData={{ perf: 'fx' }} />
        <Pieces
          pieces={pieces}
          field={field}
          clock={clock}
          onPick={ed.onPiece}
        />
        <EditMarks ed={ed} field={field} plot={plot} active={!explore} sim={benchSculpt} />
        {/* the piñatas and the gardener cast blob shadows (BlobShadows), not shadow-map ones: they move all the time */}
        <group userData={{ perf: 'piñatas' }}>
          <Wanderer start={[3, 4]} ground={ground} pick={pick} track={walkers[0]!} />
          <Gardener state={gardener} field={field} blocked={plot.blocked} active={explore} outfit={outfit} />
          {SPECIES.map((sp) => (
            <Visitor
              key={sp.key}
              species={sp}
              facts={facts}
              field={field}
              blocked={plot.blocked}
              gardener={explore ? gardener : null}
              phase={phases[sp.key] ?? 'away'}
              onPhase={(p) => setPhases((ps) => ({ ...ps, [sp.key]: p }))}
              onMoveIn={(at) => {
                confetti.burst(at)
                setToast(`¡${sp.name} se mudó a tu jardín!`)
                setTimeout(() => setToast(null), 4000)
              }}
              onSelect={() => {
                setSelected(sp.key)
                setPanelOpen(true)
              }}
            />
          ))}
        </group>
        <Confetti c={confetti} />
        <Camera controls={controls} />
        <Follow state={gardener} explore={explore} controls={controls as never} />
        <Resolution max={quality.dpr} />
        <ShadowMap
          enabled={shadows}
          stamp={() => [piecesRef.current, field.version]}
          live={() => piecesRef.current.some((p) => p.key === 'maceta' && growthOf(p, clock.current) < 1)}
        />
        <BlobShadows field={field} />
        <PerfProbe perf={perf} />
        {bench && (
          <BenchDriver
            ready={benchReady}
            flat={PATTERNS[flat].name}
            apply={(p) => {
              setShadows(p.shadows)
              setGrass(p.grass)
              benchSculpt.current = !!p.sculpt
            }}
            onDone={bench.onDone}
            out={benchOut}
          />
        )}
        <DebugHandle />
      </Canvas>
      {bench && <p ref={benchOut} className={s.benchPill} />}
      <div className={s.bar} role="toolbar" aria-label="Pieces and tools" hidden={!!bench}>
        <button type="button" className={s.slot} data-mode onClick={() => setMode(explore ? 'edit' : 'explore')}>
          <span className={s.swatch}>{explore ? '✎' : '🚶'}</span>
          {explore ? 'Editar jardín' : 'Explorar'}
          <span className={s.key}>B</span>
        </button>
        {explore && (
          <button type="button" className={s.slot} onClick={() => setVestidorOpen(true)}>
            <span className={s.swatch}>🎭</span>
            Vestidor
            <span className={s.key}>V</span>
          </button>
        )}
        {!explore && <ToolButtons ed={ed} />}
      </div>
      {toast && <p className={s.toast}>{toast}</p>}
      <section className={s.panel} aria-label="Garden state" hidden={!!bench} data-open={panelOpen}>
        <button type="button" className={s.title} aria-expanded={panelOpen} onClick={() => setPanelOpen((o) => !o)}>
          {panelOpen ? '▾' : '▸'} Jardín · {PATTERNS[flat].name}
          {panelOpen && ' — walls of tierra, or cantera where you paint it (C); soil where dug'}
        </button>
        {panelOpen && (
          <>
        <Hint>
          {explore
            ? 'Tap the ground to walk there (WASD too, shift runs) · walk up to a piñata to see who it is · B: edit the garden'
            : tool.kind === 'brush'
            ? tool.brush === 'cantera' || tool.brush === 'tierra'
              ? `Hold and drag over slopes to face them with ${tool.brush} · drag off the plot: orbit`
              : 'Hold and drag on the plot to sculpt · drag off it: orbit'
            : tool.kind === 'piece'
              ? `Click a tile: place ${TOOLS[ed.toolIdx]!.label} · R: turn · right-click a piece: remove`
              : 'Click a piece to remove it'}
          {'\nDrag: orbit · scroll: zoom'}
        </Hint>
        <div aria-label="Piñatas">
          {SPECIES.map((sp) => {
            const ph = phases[sp.key] ?? 'away'
            const open = selected === sp.key || ph === 'visiting'
            return (
              <button key={sp.key} type="button" className={s.species} aria-pressed={selected === sp.key} onClick={() => setSelected((k) => (k === sp.key ? null : sp.key))}>
                <span>
                  {sp.icon} <strong>{sp.name}</strong> · {phaseLabel[ph]}
                  {ph === 'away' && ` (comes for ${sp.lure})`}
                </span>
                {open &&
                  f &&
                  sp.wants.map((w) => (
                    <span key={w.label} data-met={met(w, f)}>
                      {met(w, f) ? '✓' : '○'} {w.icon} {w.label}
                      {w.unit ? ` ${w.have(f).toFixed(1)}/${w.need} ${w.unit}` : w.need > 1 ? ` ${Math.min(w.have(f), w.need)}/${w.need}` : ''}
                    </span>
                  ))}
              </button>
            )
          })}
          {pieces.some((p) => p.key === 'maceta') && (
            <p className={s.stats}>{`cempasúchil: ${pieces.filter((p) => p.key === 'maceta').map((p) => (growthOf(p, clock.current) >= 1 ? '✿' : `${Math.round(growthOf(p, clock.current) * 100)}%`)).join(' ')}`}</p>
          )}
        </div>
        <div className={s.row}>
          Tiempo
          {[1, 4, 10].map((k) => (
            <button key={k} type="button" className={s.chip} aria-pressed={speed === k} onClick={() => setSpeed(k)}>
              ×{k}
            </button>
          ))}
        </div>
        <details className={s.knobs} open>
          <summary>Look</summary>
          <div className={s.row}>
            Flat
            {(['C', 'B'] as const).map((f) => (
              <button key={f} type="button" className={s.chip} aria-pressed={flat === f} onClick={() => onFlat(f)}>
                {PATTERNS[f].name}
              </button>
            ))}
          </div>
          <Knob label="Flat size" value={look.flat.size} min={0.12} max={0.5} step={0.01} unit=" m" onChange={(v) => setLook((l) => ({ ...l, flat: { ...l.flat, size: v } }))} />
          <Knob label="Flat point" value={look.flat.shape} min={0.2} max={1.6} step={0.05} onChange={(v) => setLook((l) => ({ ...l, flat: { ...l.flat, shape: v } }))} />
          <Knob label="Relief" value={look.flat.relief} min={0} max={2} step={0.05} onChange={(v) => setLook((l) => ({ ...l, flat: { ...l.flat, relief: v } }))} />
          <Knob label="Wall at" value={look.slope} min={0.02} max={0.5} step={0.01} onChange={(v) => setLook((l) => ({ ...l, slope: v }))} />
          <Knob label="Stone" value={look.stone} min={0.12} max={0.8} step={0.01} unit=" m" onChange={(v) => setLook((l) => ({ ...l, stone: v }))} />
          <Knob label="Grass" value={grass} min={0} max={1} step={0.05} onChange={setGrass} />
          <label className={s.row}>
            <input type="checkbox" checked={shadows} onChange={(e) => setShadows(e.target.checked)} /> Shadows
          </label>
          <div className={s.row}>
            Pixels
            {[1, 1.5, 2].map((d) => (
              <button key={d} type="button" className={s.chip} aria-pressed={quality.dpr === d} onClick={() => setQuality((q) => ({ ...q, dpr: d }))}>
                {d}×
              </button>
            ))}
          </div>
        </details>
          </>
        )}
      </section>
      <PerfPanel perf={perf} />
    </div>
    {/* the Vestidor as a full-screen overlay: Garden (and its canvas, frozen above) stays mounted underneath, so
        nothing placed or sculpted is lost while you change outfits */}
    {vestidorOpen && (
      <div style={{ position: 'fixed', inset: 0, zIndex: 1000 }}>
        <VestidorStage
          initial={outfit}
          shot={false}
          onDone={() => {
            setOutfit(loadOutfit())
            setVestidorOpen(false)
          }}
        />
      </div>
    )}
    </>
  )
}

function Knob({ label, value, min, max, step, unit = '', onChange }: { label: string; value: number; min: number; max: number; step: number; unit?: string; onChange: (v: number) => void }) {
  return (
    <label className={s.knob}>
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <output>
        {value.toFixed(2)}
        {unit}
      </output>
    </label>
  )
}

/** the garden's clock: game seconds, sped up by the panel's Tiempo */
function Clock({ clock, speed }: { clock: React.RefObject<number>; speed: React.RefObject<number> }) {
  useFrame((_, dt) => void (clock.current += Math.min(dt, 0.1) * speed.current))
  return null
}
```

- [ ] **Step 4: `jardin/facts.ts`.** Change `export function readGarden(field: Heightfield, pieces: Placed[], now` to `export function readGarden(field: Heightfield, pieces: readonly Placed[], now` (the rest of the line is unchanged).

- [ ] **Step 5: Run the checks.** `node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep -E "jardin/|mundo/|parque/"` should print nothing, and `pnpm test:fauna` should give `ℹ pass 157`.

- [ ] **Step 6: See the jardín work as before.** The dev server on port 3003 runs this worktree. Open `http://localhost:3003/prototype/jardin`, preferably in the Browser pane. If it isn't usable to you, use a headless Playwright-core Chrome following `scripts/parque/shots.mjs`, from a temporary script in your scratch directory that you don't commit. Check:
  - B enters editing, and the bar shows the tools.
  - 2 then a click places a tree, and 1 then a click places a pot that grows.
  - E held and dragged on the plot raises the ground under the ring.
  - X then a click takes a piece away, and a right-click does too.
  - B again walks the gardener.
  - `http://localhost:3003/prototype/jardin?bench=1` still runs its phases.
  - No console errors.

- [ ] **Step 7: Commit.** Replace `<what the jardín check showed>` with what Step 6 showed, in a few words.

```bash
git add src/pinata/prototype/jardin/editor.tsx src/pinata/prototype/jardin/Garden.tsx src/pinata/prototype/jardin/pieces.tsx src/pinata/prototype/jardin/facts.ts
git commit -m "Jardín: its editing shared (editor.tsx: the tools, sculpting under a held brush, the tile ghost and ring, the ground's and pieces' handlers) and its pieces kept by the garden model, so the park can use the same; the pots' flowers drawable anywhere (the park's crops will) and on any clock; <what the jardín check showed>

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: The crops drawn

**Files:**
- Create: `src/pinata/prototype/jardin/crops.tsx`

**Interfaces:**
- Consumes: `Crop` and `growth` (Task 1); `flowerMeshes` and `putFlowers` (Task 5); `buildCards` and `crepeMaterial` (`jardin/crepe.ts`); `PLOT` and `tileCentre` (Task 2).
- Produces: `Crops({ crops, field, clock })`, where `clock` is the garden clock in game hours. What it draws:
  - every sown tile gets a soil mound;
  - the zanahoria is a crepe tuft, with an orange shoulder once ripe;
  - the maíz is a stalk up to 1.6 m with three pairs of arching leaves and an ear from 70% grown;
  - the cempasúchil is the pots' five flowers, growing from the ground.

  Each part is one instanced mesh for the plot. It's redrawn when the crops or the ground change, and every second while anything is or was growing.

- [ ] **Step 1: Create `jardin/crops.tsx`:**

```tsx
// PROTOTYPE — the garden's crops, drawn (docs/pinata-logic-and-behaviour.md, decisions 57 and 68): each sown tile a
// little mound of soil, and on it the crop as far as it has grown on the page's garden clock (game hours) — the
// zanahoria a tuft of crepe leaves whose orange shoulder shows when it's ripe, the maíz a stalk rising to 1.6 m with
// arching leaves and an ear at the end, the cempasúchil the pots' five flowers (pieces.tsx) growing straight out of the
// ground. Every part is one instanced mesh for the whole plot; recomputed when the crops or the ground change, and
// once a second while anything is still growing.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { type Crop, growth } from '../mundo/crops'
import { buildCards, crepeMaterial } from './crepe'
import { PLOT, tileCentre } from './grid'
import { flowerMeshes, putFlowers } from './pieces'
import type { Heightfield } from './terrain'

/** the most crops of one kind drawn (a tile each) */
const CAP = PLOT * PLOT
/** the maíz's full height (m) */
const MAIZ_H = 1.6
const smooth = THREE.MathUtils.smoothstep

function instanced(geometry: THREE.BufferGeometry, material: THREE.Material, cast = false) {
  const m = new THREE.InstancedMesh(geometry, material, CAP)
  m.castShadow = cast
  m.receiveShadow = true
  m.frustumCulled = false
  m.count = 0
  return m
}

/** leaves as crepe cards round a root, fanned out and lifted: `n` of them, `len` long, in a few greens */
function tuft(n: number, len: number, wid: number, lift: number, at = 0) {
  const greens = ['#4f9a3a', '#5fae45', '#3f8a33'].map((c) => new THREE.Color(c))
  return buildCards(
    Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2 + i * 0.4
      return { p: [0, at, 0] as [number, number, number], up: [0, 1, 0] as [number, number, number], dir: [Math.cos(a), 0, Math.sin(a)] as [number, number, number], lift, len, wid, color: greens[i % 3]! }
    }),
  ).geometry
}

function cropMeshes() {
  const crepe = crepeMaterial().material
  const soil = new THREE.MeshStandardMaterial({ color: '#7b5636', roughness: 1, flatShading: true })
  const stalkMat = new THREE.MeshStandardMaterial({ color: '#6a9f3e', roughness: 1, flatShading: true })
  // the maíz's leaves: pairs arching out at three heights up a 1 m stalk (scaled with it)
  const maizLeaves = buildCards(
    [0.3, 0.55, 0.8].flatMap((h, j) =>
      [0, Math.PI].map((b) => {
        const a = b + j * 1.1
        return { p: [0, h, 0] as [number, number, number], up: [0, 1, 0] as [number, number, number], dir: [Math.cos(a), 0, Math.sin(a)] as [number, number, number], lift: 0.55, len: 0.45, wid: 0.07, color: new THREE.Color(j % 2 ? '#5fae45' : '#4f9a3a') }
      }),
    ),
  ).geometry
  return {
    mounds: instanced(new THREE.CylinderGeometry(0.3, 0.38, 0.06, 10).translate(0, 0.02, 0), soil),
    carrotTops: instanced(tuft(7, 0.24, 0.05, 1.15), crepe),
    carrots: instanced(new THREE.ConeGeometry(0.04, 0.1, 8).rotateX(Math.PI).translate(0, 0.02, 0), new THREE.MeshStandardMaterial({ color: '#e8742a', roughness: 0.9, flatShading: true })),
    stalks: instanced(new THREE.CylinderGeometry(0.018, 0.028, 1, 6).translate(0, 0.5, 0), stalkMat, true),
    maizLeaves: instanced(maizLeaves, crepe, true),
    ears: instanced(new THREE.SphereGeometry(1, 8, 6).scale(0.035, 0.09, 0.035), new THREE.MeshStandardMaterial({ color: '#f2c94c', roughness: 0.9, flatShading: true })),
    flowers: flowerMeshes(CAP),
  }
}

/** The garden's crops, grown to where `clock` (game hours) says. */
export function Crops({ crops, field, clock }: { crops: readonly Crop[]; field: Heightfield; clock: React.RefObject<number> }) {
  const m = useMemo(cropMeshes, [])
  useEffect(() => () => {
    for (const x of [m.mounds, m.carrotTops, m.carrots, m.stalks, m.maizLeaves, m.ears, ...Object.values(m.flowers)]) x.dispose()
  }, [m])
  const seen = useRef({ crops: null as readonly Crop[] | null, version: -1, t: 0, growing: false })
  const tmp = useMemo(() => ({ base: new THREE.Matrix4(), loc: new THREE.Matrix4(), mat: new THREE.Matrix4(), q: new THREE.Quaternion(), v: new THREE.Vector3(), s: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), tilt: new THREE.Vector3(0, 0, 1) }), [])
  useFrame((_, dt) => {
    const now = clock.current
    const l = seen.current
    l.t += dt
    const growing = crops.some((c) => growth(c, now) < 1)
    // redrawn when the crops or the ground change, and once a second while anything was or is growing (so a crop
    // that ripened, even by a jump of the clock, is drawn ripe)
    if (l.crops === crops && l.version === field.version && !((growing || l.growing) && l.t > 1)) return
    seen.current = { crops, version: field.version, t: 0, growing }
    const { base, loc, mat, q, v, s, up, tilt } = tmp
    const n = { mounds: 0, carrotTops: 0, carrots: 0, stalks: 0, maizLeaves: 0, ears: 0 }
    const put = (k: keyof typeof n, y: number, sxz: number, sy: number) => {
      mat.multiplyMatrices(base, loc.compose(v.set(0, y, 0), q.identity(), s.set(sxz, sy, sxz)))
      m[k].setMatrixAt(n[k]++, mat)
    }
    let flowers = 0
    for (const c of crops) {
      const x = tileCentre(c.tx)
      const z = tileCentre(c.tz)
      // each crop turned its own way (by its id), on the ground where it stands
      base.compose(v.set(x, field.at(x, z) - 0.02, z), q.setFromAxisAngle(up, (c.id * 2.399) % (Math.PI * 2)), s.set(1, 1, 1))
      const g = growth(c, now)
      put('mounds', 0, 1, 1)
      if (c.kind === 'zanahoria') {
        const t = 0.15 + 0.85 * smooth(g, 0, 0.8)
        put('carrotTops', 0.04, t, t)
        const r = smooth(g, 0.75, 1)
        if (r > 0) put('carrots', 0.04, r, r)
      } else if (c.kind === 'maiz') {
        const h = MAIZ_H * (0.08 + 0.92 * smooth(g, 0, 0.9))
        put('stalks', 0.03, 1, h)
        put('maizLeaves', 0.03, h / MAIZ_H + 0.2, h)
        const e = smooth(g, 0.7, 1)
        if (e > 0) {
          mat.multiplyMatrices(base, loc.compose(v.set(0.05, 0.03 + h * 0.62, 0), q.setFromAxisAngle(tilt, -0.4), s.setScalar(e)))
          m.ears.setMatrixAt(n.ears++, mat)
        }
      } else flowers = putFlowers(m.flowers, base, g, 0.03, flowers)
    }
    for (const k of Object.keys(n) as (keyof typeof n)[]) {
      m[k].count = n[k]
      m[k].instanceMatrix.needsUpdate = true
    }
    for (const f of Object.values(m.flowers)) {
      f.count = flowers
      f.instanceMatrix.needsUpdate = true
    }
  })
  return (
    <group userData={{ perf: 'pieces' }}>
      {[m.mounds, m.carrotTops, m.carrots, m.stalks, m.maizLeaves, m.ears, ...Object.values(m.flowers)].map((x, i) => (
        <primitive key={i} object={x} raycast={() => null} />
      ))}
    </group>
  )
}
```

- [ ] **Step 2: Type-check.** `node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep -E "jardin/"` should print nothing. Nothing draws the crops until Task 7, which checks them in the park.

- [ ] **Step 3: Commit**

```bash
git add src/pinata/prototype/jardin/crops.tsx
git commit -m "Jardín crops drawn: a mound of soil each, the zanahoria a crepe tuft that shows its orange shoulder when ripe, the maíz a stalk to 1.6 m with arching leaves and an ear, the cempasúchil the pots' flowers from the ground; instanced a part at a time, grown by the garden clock and redrawn once a second while growing

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: The garden in the park

**Files:**
- Modify (whole file below): `src/pinata/prototype/parque/plot.tsx`, `src/pinata/prototype/parque/faunaGame.tsx`
- Modify (lines): `src/pinata/prototype/parque/parkGrass.tsx`
- Patch: `src/pinata/prototype/parque/Park.tsx`, applied both to the working file and to a HEAD copy that you stage
- Modify: `docs/pinata-logic-and-behaviour.md`, `docs/game-vision.md`

**Interfaces:**
- Consumes: everything above.
- Produces:
  - `parque/plot.tsx`:
    - `PARK_PIECES`, `PARK_TOOLS`, `POT_GROW_H` (24), `ParkPlot { field, plot }`;
    - `useParkPlot()` (the preset);
    - `restoreGarden(pp, raw) → boolean`, `gardenSave(pp)`, `tunasOf(pp)`, `comederoOf(pp)`;
    - `PlotView({ pp, material, clock, onTap, edit })`.
  - `useFaunaGame` takes `pp` and `gardenClock` in place of `plot`, and `FaunaGameLoop` takes `pp` in place of `comedero`.
  - `ParkGrass` takes `version?`.

What the game does with the garden:
- **On load:** the save's garden is laid over the preset. A new game, or a save from before 2b, keeps the preset.
- **Following edits:** the tunas follow the nopales (`setExtra`). The comedero's maíz follows its comedero, and what's left of it is kept.
- **Every frame:** the garden is handed to the saver.
- **The hands:** sowing and harvesting use the garden clock.

What `Park.tsx` gains:
- `GardenClock`, which keeps `gardenClock` at game hours.
- `edit` state, and a `toggleEdit` for B and the bar's button. B only works with the game on, within 5 m of the plot (otherwise it says "Walk to your garden to edit it"), and it stops flying.
- While editing:
  - the keys are the tools' (T and F don't reach dusk/dawn or flying);
  - the gardener doesn't walk;
  - `Follow` shows the plot;
  - the hands are hidden, and a tap doesn't walk.
- The garden bar, top centre with the game on: "✎ Editar jardín (B)" when walking, and the tools when editing.
- The shadow map redraws when the garden changes, and every game hour.
- The grass is laid again when the garden changes, with none on sown tiles.

- [ ] **Step 1: Replace `parque/plot.tsx`:**

```tsx
// PROTOTYPE — the garden in the park (docs/pinata-logic-and-behaviour.md, decisions 55–57, 69 and 70): the jardín's
// sculptable heightfield and its plot of pieces and crops (../mundo/garden.ts), in the park's ground paper with the
// jardín's water plane. It starts as the preset — a pond dug in it, three cempasúchil in bloom, a tree, a bare nopal
// and a comedero — and, with the game on (?fauna=1), the save's garden is laid over it once loaded. The nopales are
// bare: their tunas hang on them as pickups (`tunasOf`, back each dawn), and the first comedero's maíz is the wild
// piñatas' game's (`comederoOf`). Editing it (B near the plot) is the jardín's editor (../jardin/editor.tsx); the
// pieces' pots and the crops grow on the garden clock the page passes in (game hours).
import { useMemo } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { Crops } from '../jardin/crops'
import { EditMarks, type PlotEditor, type ToolDef, editTools, usePlotState } from '../jardin/editor'
import { tileCentre } from '../jardin/grid'
import { Pieces, pieceMatrix } from '../jardin/pieces'
import { NOPAL_TUNAS, type PropKey } from '../jardin/props'
import { CELLS, Heightfield, PLOT, WATER } from '../jardin/terrain'
import { GardenPlot, type GardenSave, normalizeGarden } from '../mundo/garden'
import type { Pickup } from '../mundo/pickups'

/** the pieces the park's plot takes (its nopal is bare), and its editing tools */
export const PARK_PIECES: readonly PropKey[] = ['maceta', 'arbol', 'nopalLiso', 'comedero']
export const PARK_TOOLS: ToolDef[] = editTools('nopalLiso')
/** a pot of cempasúchil blooms in a game day (the garden clock is in game hours) */
export const POT_GROW_H = 24

const PRESET: [PropKey, number, number][] = [
  ['maceta', 1, -5],
  ['maceta', 2, -5],
  ['maceta', 1, -4],
  ['arbol', -6, 4],
  ['nopalLiso', -2, 5],
  ['comedero', -3, 2],
]

export interface ParkPlot {
  field: Heightfield
  plot: GardenPlot
}

/** the park's garden, laid down as the preset (the save, once loaded, goes over it: restoreGarden) */
export function useParkPlot(): ParkPlot {
  return useMemo(() => {
    const field = new Heightfield()
    const plot = new GardenPlot({ dry: (tx, tz) => field.at(tileCentre(tx), tileCentre(tz)) > WATER + 0.08 })
    for (let i = 0; i < 26; i++) field.sculpt('dig', 4, 3, 1.7, 0.05)
    field.flush()
    // already in bloom: planted a day before the game's first hour
    PRESET.forEach(([key, x, z], i) => plot.place(key, x + PLOT / 2, z + PLOT / 2, i, -POT_GROW_H))
    return { field, plot }
  }, [])
}

/** lays a saved garden over the preset; false (the preset stays) if there's none or it can't be used */
export function restoreGarden(pp: ParkPlot, raw: unknown) {
  const save = normalizeGarden(raw, CELLS, PARK_PIECES)
  if (!save || !pp.field.restore(save.h, save.wall)) return false
  pp.plot.load(save)
  return true
}

/** the garden as the save keeps it */
export const gardenSave = (pp: ParkPlot): GardenSave => ({ ...pp.plot.toJSON(), h: pp.field.h, wall: pp.field.wall })

/** the tunas on every bare nopal's pads, in the park's frame (ids by the nopal, so what's taken stays taken) */
export function tunasOf(pp: ParkPlot): Pickup[] {
  const m = new THREE.Matrix4()
  const v = new THREE.Vector3()
  return pp.plot.pieces
    .filter((p) => p.key === 'nopalLiso')
    .flatMap((p) => {
      pieceMatrix(pp.field, p, m)
      return NOPAL_TUNAS.map((c, i) => {
        v.set(...c).applyMatrix4(m)
        return { id: `tuna:${p.id}:${i}`, item: 'tuna' as const, x: v.x, y: v.y - pp.field.at(v.x, v.z), z: v.z }
      })
    })
}

/** the first comedero's middle, where its maíz lies (null: the plot has none) */
export function comederoOf(pp: ParkPlot): { x: number; z: number } | null {
  const feeder = pp.plot.pieces.find((p) => p.key === 'comedero')
  if (!feeder) return null
  const v = new THREE.Vector3().applyMatrix4(pieceMatrix(pp.field, feeder, new THREE.Matrix4()))
  return { x: v.x, z: v.z }
}

/** The plot drawn: its ground (tapped to walk, or edited), the water, the pieces and the crops. */
export function PlotView({
  pp,
  material,
  clock,
  onTap,
  edit,
}: {
  pp: ParkPlot
  material: THREE.Material
  /** the garden clock (game hours), for the pots and crops */
  clock: React.RefObject<number>
  onTap: (p: THREE.Vector3) => void
  /** the editor while editing (null: walking) */
  edit: PlotEditor | null
}) {
  const { pieces, crops } = usePlotState(pp.plot)
  return (
    <group>
      <mesh
        geometry={pp.field.geometry}
        material={material}
        receiveShadow
        userData={{ perf: 'ground' }}
        onPointerMove={edit?.onPointerMove}
        onPointerOut={edit?.onPointerOut}
        onPointerDown={edit?.onPointerDown}
        onClick={(e: ThreeEvent<MouseEvent>) => (edit ? edit.onClick(e) : e.delta <= 4 && onTap(e.point.clone()))}
      />
      <mesh rotation-x={-Math.PI / 2} position={[0, WATER, 0]} raycast={() => null} receiveShadow userData={{ perf: 'water' }}>
        <planeGeometry args={[PLOT, PLOT]} />
        <meshStandardMaterial color="#3aa0d8" transparent opacity={0.82} roughness={0.35} />
      </mesh>
      <Pieces pieces={pieces} field={pp.field} clock={clock} grow={POT_GROW_H} onPick={(p, e) => (edit ? edit.onPiece(p, e) : e.stopPropagation())} />
      <Crops crops={crops} field={pp.field} clock={clock} />
      {edit && <EditMarks ed={edit} field={pp.field} plot={pp.plot} active />}
    </group>
  )
}
```

- [ ] **Step 2: Replace `parque/faunaGame.tsx`:**

```tsx
// PROTOTYPE — the wild piñatas' game in the park (?fauna=1; docs/pinata-logic-and-behaviour.md, part 2): the save loaded
// from IndexedDB before the piñatas appear, the simulation (sim.ts) built on the park's ground with the save's areas and
// remembered piñatas, the garden laid down from the save (or left as the preset), the pickups lying about the park (and
// the nopales' tunas), the comedero's maíz, the day clock running, and the gardener's hands (../mundo/feeding.ts), which
// sow and harvest in the garden. The tunas and the comedero follow the garden as it's edited. <FaunaGameLoop> moves the
// hands on, hands the game (the garden with it) to the Saver every frame (written every few seconds) and starts a new
// day when the clock passes midnight, refilling the comedero.
import { useEffect, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import type { DayClock } from '../cielo/clock'
import type { Card } from '../fauna/deck'
import { type BrainKey } from '../fauna/brain'
import { BRAINS } from '../fauna/brains'
import { type Habitat, KINDS } from '../fauna/kinds'
import { allRound } from '../fauna/senses'
import { FaunaSim } from '../fauna/sim'
import { PICK, SHAKE, SOW, THROW } from '../humano/pose'
import type { GardenerState, World as GardenerWorld } from '../jardin/gardener'
import { isPhone } from '../jardin/quality'
import { PLOT, WATER, inPlot } from '../jardin/terrain'
import { Feeding } from '../mundo/feeding'
import { takeItem } from '../mundo/items'
import type { P3 } from '../mundo/motion'
import { COMEDERO, Partida } from '../mundo/partida'
import { Pickups } from '../mundo/pickups'
import { Saver, type Store, browserStore } from '../mundo/store'
import type { ParkData } from './data/types'
import type { GroundMap } from './groundMap'
import { type ParkPlot, comederoOf, gardenSave, restoreGarden, tunasOf } from './plot'

/** the save's IndexedDB database */
export const SAVE_DB = 'pinata-partida'

export interface FaunaGame {
  sim: FaunaSim
  partida: Partida
  pickups: Pickups
  saver: Saver
  store: Store
  /** the gardener's hands: what's held, the buttons, the things flying */
  feeding: Feeding
  /** piñatas just caught, waiting for their card to fly (CardFlight takes them) */
  caught: { card: Card; at: P3 }[]
}

/** the comedero's maíz on the ground, where the gallos find it (the game takes it back off the ground with E) */
const fillComedero = (sim: FaunaSim, at: { x: number; z: number } | null, bites: number) => {
  sim.takeTagged('comedero')
  if (at && bites > 0) sim.place('maiz', at.x, at.z, bites, 'comedero')
}

const inField = (x: number, z: number) => Math.abs(x) < PLOT / 2 + 1 && Math.abs(z) < PLOT / 2 + 1

/** loads the save and builds the game once `enabled`; null until then (and when off) */
export function useFaunaGame(o: {
  enabled: boolean
  brain: BrainKey
  park: ParkData
  ground: GroundMap
  world: GardenerWorld
  pp: ParkPlot
  clock: DayClock
  /** the garden clock (game hours), for sowing and harvesting */
  gardenClock: React.RefObject<number>
  bench: boolean
  gardener: GardenerState
}): FaunaGame | null {
  const { enabled, brain, park, ground, world, pp, clock, gardenClock, bench, gardener } = o
  const [game, setGame] = useState<FaunaGame | null>(null)
  useEffect(() => {
    if (!enabled) return
    let alive = true
    const store = browserStore(SAVE_DB)
    const saver = new Saver(store)
    const partida = new Partida()
    // water, woods under the tree shade, meadow elsewhere; nothing on paths or in the plot
    const habitat = (x: number, z: number): Habitat | null => {
      if (!ground.contains(x, z) || inField(x, z)) return null
      if (ground.sample(3, x, z) > 0.5) return 'agua'
      if (ground.sample(0, x, z) > 0.5) return null
      return ground.sample(2, x, z) > 0.5 ? 'bosque' : 'pradera'
    }
    // they walk where the gardener walks (trunks included), off the plot's pieces and out of its pond
    const walkable = (x: number, z: number) => world.walkable(x, z) && !pp.plot.blocked(x, z) && !(inPlot(x, z) && pp.field.at(x, z) < WATER + 0.05)
    let off = () => {}
    void partida.load(store).then(() => {
      if (!alive) return
      restoreGarden(pp, partida.garden)
      const sim = new FaunaSim({ ground: { walkable, habitat }, kinds: Object.values(KINDS), cap: isPhone() ? 12 : 15, seed: 1, brain: BRAINS[brain], perception: allRound, areas: partida.areas })
      sim.population.restoreMemory(partida.remembered)
      sim.population.nextId = Math.max(sim.population.nextId, partida.nextId)
      sim.spend = (food) => takeItem(partida.bag, food)
      const pickups = new Pickups(
        {
          trees: park.trees,
          bounds: park.map,
          lawn: (x, z) => habitat(x, z) === 'pradera' && walkable(x, z),
          open: (x, z) => walkable(x, z) && !inField(x, z) && ground.sample(0, x, z) < 0.5 && ground.sample(3, x, z) < 0.5,
          extra: tunasOf(pp),
        },
        partida.day,
      )
      pickups.restore(partida.pickups)
      fillComedero(sim, comederoOf(pp), partida.comedero.left)
      const caught: FaunaGame['caught'] = []
      const feeding = new Feeding({
        sim,
        pickups,
        partida,
        gardener,
        // the plot's ground where it is, the park's elsewhere
        ground: (x, z) => (inField(x, z) ? pp.field.at(x, z) : world.ground(x, z)),
        comedero: comederoOf(pp),
        timings: { pick: PICK, throw: THROW, shake: SHAKE, sow: SOW },
        garden: { plot: pp.plot, now: () => gardenClock.current },
        onCatch: (card, at) => caught.push({ card, at }),
      })
      // an edited garden: the tunas follow the nopales, and the comedero's maíz (what's left of it) its comedero
      off = pp.plot.on(() => {
        pickups.setExtra(tunasOf(pp))
        const at = comederoOf(pp)
        const was = feeding.game.comedero
        if (at?.x === was?.x && at?.z === was?.z) return
        feeding.game.comedero = at
        fillComedero(sim, at, partida.comedero.left)
      })
      // the benchmark runs at noon
      if (!bench) {
        clock.set(partida.hours)
        clock.day = partida.day
        clock.run()
      }
      setGame({ sim, partida, pickups, saver, store, feeding, caught })
    }).catch((e) => console.error('the wild piñatas failed to load', e))
    const flush = () => void saver.flush().catch((e) => console.warn('save failed', e))
    addEventListener('pagehide', flush)
    return () => {
      alive = false
      removeEventListener('pagehide', flush)
      off()
      clock.run(0)
      flush()
      setGame(null)
    }
  }, [enabled, brain, park, ground, world, pp, clock, gardenClock, bench, gardener])
  return game
}

/** every frame: the hands moved on, the game (and the garden) handed to the saver, and a new day (the comedero
 * refilled) when the clock has passed midnight */
export function FaunaGameLoop({ game, clock, pp }: { game: FaunaGame; clock: DayClock; pp: ParkPlot }) {
  useFrame((_, dt) => {
    const { partida, pickups, sim, saver, feeding } = game
    if (clock.day > partida.day) {
      partida.newDay(clock.day, pickups, sim)
      fillComedero(sim, feeding.game.comedero, COMEDERO)
    }
    feeding.tick(Math.min(dt, 0.1))
    partida.save(saver, { hours: clock.hours, pickups, sim, garden: gardenSave(pp) })
    void saver.tick(Math.min(dt, 0.1))?.catch((e) => console.warn('save failed', e))
  })
  return null
}
```

- [ ] **Step 3: `parque/parkGrass.tsx`.**
  1. In the header comment, replace `// Each cell's tuft is fixed by the cell (a hash), so as the window moves with the gardener (every 6 m) tufts stay put.` with:

```tsx
// Each cell's tuft is fixed by the cell (a hash), so as the window moves with the gardener (every 6 m) tufts stay put;
// they're laid again when `version` changes (the garden edited: dug, sown, built on).
```

  2. Add `  version,` after `  bare,` in `ParkGrass`'s parameter list.
  3. After the `bare` prop's type (`  bare: (x: number, z: number, chance: number) => boolean`), add:

```tsx
  /** changes when the ground or what stands on it does (the garden edited): the tufts are laid again */
  version?: () => number
```

  4. Change `    const key = \`${cx},${cz}\`` to `    const key = \`${cx},${cz},${version?.() ?? 0}\``.

- [ ] **Step 4: Patch `parque/Park.tsx`.** Save this patch as `park.patch` in your scratch directory:

```diff
--- a/src/pinata/prototype/parque/Park.tsx
+++ b/src/pinata/prototype/parque/Park.tsx
@@ -8,6 +8,8 @@
 // The finished landmarks (Horno 3) stand on their heroes' footprints (load.ts), near and far versions swapped by distance
 // (../edificios/Landmark.tsx), lit at night; round each one a zone (../edificios/zone.ts) hands the gardener to Rapier's
 // walker (stairs, rides, rails, Space jumps), whose physics loads only once the gardener first comes near.
+// The garden at the park's origin (plot.tsx): with the game on (?fauna=1) it's the save's, and B near it edits it with
+// the jardín's tools (the camera over the plot, the hands' keys off); its pots and crops grow on the game's days.
 import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
 import { Canvas, useFrame, useThree } from '@react-three/fiber'
 import { OrbitControls } from '@react-three/drei'
@@ -23,10 +25,13 @@
 import { Fauna } from '../fauna/Fauna'
 import { FaunaPanel } from '../fauna/FaunaPanel'
 import { DebugHandle, useHotkeys } from '../jardin/common'
+import { ToolButtons, usePlotEditor } from '../jardin/editor'
+import js from '../jardin/Jardin.module.css'
 import { Follow, Gardener, newGardener, type World as GardenerWorld } from '../jardin/gardener'
 import type { FlatKey } from '../jardin/leafGround'
 import { PerfPanel, PerfProbe, usePerf } from '../jardin/perf'
 import { BlobShadows, ShadowMap, Resolution, defaultQuality, isPhone } from '../jardin/quality'
+import { tileOf } from '../jardin/grid'
 import { PLOT, WATER, inPlot } from '../jardin/terrain'
 import { type Outfit, loadOutfit } from '../vestidor/outfit'
 import { ParkBench, ParkBenchResults, type ParkBenchRow } from './bench'
@@ -42,7 +47,7 @@
 import { Hands } from './Hands'
 import { ParkGrass } from './parkGrass'
 import { PickupsView } from './PickupsView'
-import { PresetPlot, usePresetPlot } from './plot'
+import { PARK_TOOLS, PlotView, useParkPlot } from './plot'
 import { Portraits } from './Portraits'
 import { type ParkGround as ParkGroundMaterial, type ParkGroundUniforms, parkGroundMaterial } from './groundMaterial'
 import { BEACH, type GroundMap } from './groundMap'
@@ -71,6 +76,7 @@
 const ZoneWalk = lazy(() => import('../edificios/walk/ZoneWalk'))
 
 export interface OrbitLike {
+  enabled: boolean
   target: THREE.Vector3
   update: () => void
   minDistance: number
@@ -163,9 +169,9 @@
   const leaf = useMemo(() => parkGroundMaterial(flat, ground, looks[groundLook]), [flat, ground, groundLook])
   useEffect(() => () => leaf.dispose(), [leaf])
   const chunks = useMemo(() => chunksOver(park.bounds), [park])
-  const plot = usePresetPlot()
+  const pp = useParkPlot()
   const inField = (x: number, z: number) => Math.abs(x) < PLOT / 2 + 1 && Math.abs(z) < PLOT / 2 + 1
-  const groundAt = (x: number, z: number) => (inField(x, z) ? plot.field.at(x, z) : height(x, z))
+  const groundAt = (x: number, z: number) => (inField(x, z) ? pp.field.at(x, z) : height(x, z))
   // (a landmark's zone is a wall until its walker is ready; the trees' trunks are solid)
   const trunks = useMemo(() => trunksOf(park), [park])
   const world = useMemo<GardenerWorld>(
@@ -179,8 +185,8 @@
     ground.sample(0, x, z) > 0.4 ||
     ground.shore(x, z) < BEACH ||
     (ground.sample(2, x, z) > 0.6 && chance < 0.6) ||
-    (inPlot(x, z) && (plot.field.at(x, z) < WATER + 0.05 || plot.field.dugAt(x, z) > 0.04)) ||
-    plot.blocked(x, z) ||
+    (inPlot(x, z) && (pp.field.at(x, z) < WATER + 0.05 || pp.field.dugAt(x, z) > 0.04 || !!pp.plot.cropAt(tileOf(x), tileOf(z)))) ||
+    pp.plot.blocked(x, z) ||
     landmarks.some((l) => l.covers(x, z))
   const gardener = useMemo(() => {
     const g = newGardener()
@@ -190,8 +196,12 @@
   }, [park])
   const [outfit] = useState<Outfit>(loadOutfit)
   const clock = useDayClock(time)
-  // the wild piñatas' game (?fauna=1): the save, the simulation, the pickups, the running day
-  const game = useFaunaGame({ enabled: fauna, brain, park, ground, world, plot, clock, bench, gardener })
+  // the garden's clock: game hours since the first day (the pots and crops grow on it)
+  const gardenClock = useRef(time)
+  // the wild piñatas' game (?fauna=1): the save, the simulation, the pickups, the garden, the running day
+  const game = useFaunaGame({ enabled: fauna, brain, park, ground, world, pp, clock, gardenClock, bench, gardener })
+  // editing the garden (B near it, with the game on)
+  const [edit, setEdit] = useState(false)
   const [pace, setPace] = useState(speed)
   const [look, setLook] = useState<NightLook>('photo')
   // each zone's state (woken: its physics loads; the walker has the gardener), and each landmark's rig (its cabins glow)
@@ -205,18 +215,31 @@
   const placed = useMemo(() => landmarks.flatMap((l) => (l.hero ? [l.hero] : [])), [landmarks])
   const [prompt, setPrompt] = useState('')
   const onPrompt = useCallback((t: string) => setPrompt(t), [])
+  const [fly, setFly] = useState(false)
+  const [rows, setRows] = useState<ParkBenchRow[] | null>(null)
+  const controls = useRef<OrbitLike | null>(null)
+  const ed = usePlotEditor({ field: pp.field, plot: pp.plot, tools: PARK_TOOLS, active: edit, controls, now: () => gardenClock.current })
+  const toggleEdit = () => {
+    if (!game || bench) return
+    if (edit) return setEdit(false)
+    if (Math.max(Math.abs(gardener.pos.x), Math.abs(gardener.pos.z)) < PLOT / 2 + NEAR_PLOT) {
+      setFly(false)
+      setEdit(true)
+    } else game.feeding.say('Walk to your garden to edit it')
+  }
   useHotkeys((k) => {
+    if (k === 'b') return toggleEdit()
+    // editing, the keys are the tools'
+    if (edit) return ed.key(k)
     if (k === 't') void (clock.hours >= 6 && clock.hours < 17.5 ? clock.dusk() : clock.dawn())
     if (k === 'n') setLook((l) => (l === 'photo' ? 'storybook' : 'photo'))
+    if (k === 'f') setFly((f) => !f)
   })
-  const [fly, setFly] = useState(false)
-  const [rows, setRows] = useState<ParkBenchRow[] | null>(null)
-  useHotkeys((k) => k === 'f' && setFly((f) => !f))
   // a tap sends the gardener off, but not while flying (it would set off on landing, for a place tapped from the air)
-  const onTap = (p: THREE.Vector3) => void (fly || (gardener.goal = p))
+  // or editing
+  const onTap = (p: THREE.Vector3) => void (fly || edit || (gardener.goal = p))
   const perf = usePerf()
   const quality = useMemo(defaultQuality, [])
-  const controls = useRef<OrbitLike | null>(null)
   const where = useRef<HTMLParagraphElement>(null)
   useEffect(() => {
     if (import.meta.env.DEV) Object.assign(window, { __park: park, __gardener: gardener, __groundMap: ground })
@@ -244,23 +267,25 @@
         <ParkSun uniforms={leaf.uniforms} map={ground} />
         <BuildingShadows />
         <NearPlane park={park} landmarks={landmarks} />
-        <PresetPlot plot={plot} material={leaf.ground} onTap={onTap} />
-        <ParkGrass focus={gardener.pos} groundAt={groundAt} bare={bare} />
+        <GardenClock clock={clock} out={gardenClock} />
+        <PlotView pp={pp} material={leaf.ground} clock={gardenClock} onTap={onTap} edit={edit ? ed : null} />
+        <ParkGrass focus={gardener.pos} groundAt={groundAt} bare={bare} version={() => pp.field.version + pp.plot.version * 1e6} />
         <group userData={{ perf: 'piñatas' }}>
-          <Gardener state={gardener} field={plot.field} blocked={plot.blocked} active={!fly && !bench} outfit={outfit} world={world} speed={pace} />
+          <Gardener state={gardener} field={pp.field} blocked={pp.plot.blocked} active={!fly && !bench && !edit} outfit={outfit} world={world} speed={pace} />
         </group>
-        {game && <Fauna sim={game.sim} gardener={gardener} ground={groundAt} walkable={(x, z) => world.walkable(x, z) && !plot.blocked(x, z) && !(inPlot(x, z) && plot.field.at(x, z) < WATER + 0.04)} selected={picked} onSelect={setPicked} labels={labels} />}
-        {game && <FaunaGameLoop game={game} clock={clock} comedero={plot.spots.comedero} />}
+        {game && <Fauna sim={game.sim} gardener={gardener} ground={groundAt} walkable={(x, z) => world.walkable(x, z) && !pp.plot.blocked(x, z) && !(inPlot(x, z) && pp.field.at(x, z) < WATER + 0.04)} selected={picked} onSelect={setPicked} labels={labels} />}
+        {game && <FaunaGameLoop game={game} clock={clock} pp={pp} />}
         {game && <PickupsView game={game} gardener={gardener} ground={groundAt} />}
         {game && <CardFlights game={game} gardener={gardener} />}
         {game && <Portraits deck={game.partida.deck} />}
         <OrbitControls ref={controls as never} makeDefault target={[0, 1, 0]} maxPolarAngle={1.45} enableDamping dampingFactor={0.15} />
-        {fly ? <FlyCam controls={controls} gardener={gardener} /> : <Follow state={gardener} explore controls={controls as never} />}
+        {fly ? <FlyCam controls={controls} gardener={gardener} /> : <Follow state={gardener} explore={!edit} controls={controls as never} />}
         {bench && !rows && <ParkBench park={park} gardener={gardener} controls={controls} setFly={setFly} onDone={setRows} />}
         <Where gardener={gardener} park={park} out={where} />
         <Resolution max={quality.dpr} />
-        <ShadowMap enabled stamp={() => []} live={() => false} />
-        <BlobShadows field={plot.field} ground={groundAt} />
+        {/* redrawn when the garden changes, and each game hour while its plants grow */}
+        <ShadowMap enabled stamp={() => [pp.plot.version, pp.field.version, Math.floor(gardenClock.current)]} live={() => false} />
+        <BlobShadows field={pp.field} ground={groundAt} />
         <PerfProbe perf={perf} />
         <DebugHandle />
       </Canvas>
@@ -280,13 +305,32 @@
       </div>
       {!bench && <DayPanel clock={clock} speed={pace} onSpeed={setPace} />}
       <PerfPanel perf={perf} />
-      {game && !bench && <Hands game={game} />}
+      {game && !bench && !edit && <Hands game={game} />}
+      {game && !bench && (
+        <div className={js.bar} role="toolbar" aria-label="Garden">
+          <button type="button" className={js.slot} data-mode onClick={toggleEdit}>
+            <span className={js.swatch}>{edit ? '🚶' : '✎'}</span>
+            {edit ? 'Explorar' : 'Editar jardín'}
+            <span className={js.key}>B</span>
+          </button>
+          {edit && <ToolButtons ed={ed} />}
+        </div>
+      )}
       {game && !bench && <FaunaPanel sim={game.sim} game={{ partida: game.partida, store: game.store, saver: game.saver, clock }} selected={picked} onSelect={setPicked} labels={labels} onLabels={setLabels} />}
       {rows && <ParkBenchResults rows={rows} />}
     </div>
   )
 }
 
+/** how near the plot's edge the gardener must be for B to edit it (m) */
+const NEAR_PLOT = 5
+
+/** the garden's clock kept up with the day's: game hours since the first day */
+function GardenClock({ clock, out }: { clock: { day: number; hours: number }; out: React.RefObject<number> }) {
+  useFrame(() => void (out.current = clock.day * 24 + clock.hours))
+  return null
+}
+
 /** the ground's far swatches, photographed from the chosen look after the first paint (swatches.ts), a surface a frame */
 function SwatchBake({ leaf }: { leaf: ParkGroundMaterial }) {
   const gl = useThree((st) => st.gl)
```

  Apply it to the working file with `patch -p1 < <scratch>/park.patch`. It applies cleanly beside the other session's fog lines.

- [ ] **Step 5: Run the checks.**
  - `node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep -E "jardin/|mundo/|parque/|fauna/|humano/pose"`: no output.
  - `pnpm test:fauna`: `ℹ pass 157`.
  - `node scripts/humano/check.mjs`: `all ok`.

- [ ] **Step 6: See it in the park.** Open `http://localhost:3003/prototype/parque?fauna=1`, in the Browser pane or headless as in Task 5. There are dev handles: `window.__gardener` (move it or turn it with `pos` and `yaw`) and `window.__cielo` (the clock: `set(h)`). Check each of these:
  - **Starting state:** the preset plot is there, and the bag lists 5 zanahoria, 5 maíz and 3 cempasúchil seeds.
  - **Edit mode:** B near the plot shows the tools across the top and the camera over the plot, and hides the hands. B far away (move the gardener 40 m off) says "Walk to your garden to edit it".
  - **Editing:**
    - a tree placed with 2 then a click casts its shadow;
    - Q held and dragged digs soil;
    - a nopal placed with 3 has tunas that E picks later;
    - moving the comedero (X, then 4) moves its maíz;
    - T and F don't run dusk or fly while editing.
  - **Sowing:** B back to walking. Choose zanahoria seeds (Q or the bag) and press E facing a free tile: the gardener kneels and sows, a mound appears, the message says "Sowed zanahoria", and the seed count drops.
  - **All three crops:** sow maíz and cempasúchil beside it. Press Next day three times, then `__cielo.set(13)`. The cempasúchil blooms, the maíz is tall with an ear, and the zanahoria shows its orange shoulder.
  - **Harvesting:** E next to each harvests it. The bag gains 3 zanahorias with seeds, and 4 maíz with seeds. The cempasúchil gives only seeds, and only once the comedero's maíz is gone or out of reach.
  - **The save:** reload after 4 s. The tree, the dug soil, the moved pieces and the crops all come back. Reset save then gives the preset.
  - **Seed pouches:** walk 60 m out onto open lawn. A seed pouch lies somewhere in the area, and E picks it.
  - **Phone:** resize to `mobile`. The garden bar's button enters editing, the tools scroll, and tapping a tile places a piece. Set it back to `desktop` afterwards.
  - **Benchmark:** `?bench=1` still finishes. Note fps, triangles and draw calls from the perf panel (P) with the plot in view.
  - No console errors other than the dev server's own.

  Take screenshots: editing, the three crops ripe, and a harvest.

- [ ] **Step 7: The docs.**
  - In `docs/pinata-logic-and-behaviour.md`, after decision 85's paragraph and the "Filled in when writing it up" paragraph, add two paragraphs:
    - **Built (part 2b-1):** the jardín's editing in the park's plot (B near it, the tools across the top, the camera over the plot); the garden in the save, with Reset giving the preset; zanahoria, maíz and cempasúchil sown and harvested by hand with the kneel-and-sow clip; seeds to start and a pouch an area a day; the jardín sandbox on the same code; and this plan's path.
    - **Seen in the browser:** what Step 6 showed, with its perf numbers.
  - In `docs/game-vision.md` §4, set step 2's status to `prototyping (§5): five piñatas; the garden in the park, edited, saved and grown (sown and harvested by hand) — part 2b-1 of [pinata-logic-and-behaviour.md](pinata-logic-and-behaviour.md); next: piñatas living in the plot and the attract loop in the park (part 2b-2), then growing the garden`.

- [ ] **Step 8: Commit.** Stage `Park.tsx` from a HEAD copy with only the patch applied (`<scratch>` is your scratch directory, where `park.patch` is), and replace `<what Step 6 showed, and the perf numbers>` in the message:

```bash
F=src/pinata/prototype/parque/Park.tsx
T=$(mktemp -d)
mkdir -p "$T/$(dirname $F)"
git show HEAD:$F > "$T/$F"
(cd "$T" && patch -p1 < <scratch>/park.patch)
git update-index --cacheinfo 100644,$(git hash-object -w "$T/$F"),$F
git diff --cached -- $F | head -20
git add src/pinata/prototype/parque/plot.tsx src/pinata/prototype/parque/faunaGame.tsx src/pinata/prototype/parque/parkGrass.tsx docs/pinata-logic-and-behaviour.md docs/game-vision.md
git commit -m "Parque: the garden in the park — B near the plot edits it with the jardín's tools (the camera over the plot, the hands' keys off), the garden kept in the save and put back on reload (Reset: the preset), the tunas following the nopales and the maíz its comedero, zanahoria, maíz and cempasúchil sown and harvested by hand, grass laid again as it changes, shadows redrawn with it; <what Step 6 showed, and the perf numbers>

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

  The staged `Park.tsx` diff must show only the patch's lines, and none of the fog lines.

- [ ] **Step 9: Hand it to the user** with `http://localhost:3003/prototype/parque?fauna=1`. Ask:
  - whether the crops read well at their size;
  - whether a day or two is the right time to grow;
  - whether edit mode feels right in the park.

  Record the answers in the doc.

---

## After this

- **2b-2, residents:**
  - cards sent to the garden and folded back;
  - wants, mood, eating, sleeping and leaving;
  - rivals as mood, and at most 8 residents;
  - the panel and chip;
  - the attract loop in the park, with its visitor a day.
- **2b-3, levels and raiders.**
- **Found while building this and left for later:**
  - on an 800-px-wide window the park's garden bar overlaps the top-left HUD;
  - harvesting with seeds in the hand facing an occupied tile picks up nearby pickups first;
  - the crops' sizes and colours are first guesses, to tune by eye.
