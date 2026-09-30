# Wild piñatas, part 1: the brain and the debug panel. Implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Conejos, gallos and venados roam the north-west meadow of `/prototype/parque`. Each one senses the gardener,
decides by its stats whether to flee, confront, watch, approach, graze or wander, and moves and animates accordingly. A
debug panel shows its genes, senses, scores and every change of mind, and switches between a utility brain and a state
machine live.

**Architecture:** A pure simulation in `src/pinata/prototype/fauna/`, with no three.js or React in it, so `node --test`
runs it:

- stats and kinds;
- a `Perception` strategy (what it notices);
- a `Brain` strategy (utility scoring, or a state machine) that returns an `Intent`;
- a small body state machine that turns the intent into movement and a clip;
- herd alarms;
- a population that appears in a ring around the gardener;
- `FaunaSim`, which ties them together.

The R3F view (`Fauna.tsx`) ticks the sim in `useFrame` and draws each piñata with its kind's existing model. The DOM
panel (`FaunaPanel.tsx`) reads the sim four times a second. The park turns it all on with `?fauna=1`.

**Tech Stack:** TypeScript 7 (strict, `noUncheckedIndexedAccess`), React 19, @react-three/fiber 9, drei, three 0.186,
TanStack Router, Node 26's built-in test runner (`node --test` runs `.ts` directly by stripping types), plain CSS
modules.

**Spec:** [`docs/pinata-logic-and-behaviour.md`](../../pinata-logic-and-behaviour.md) (decisions 1–30). This plan covers
decisions 1, 2, 3, 6 (the genes only), 7, 8 (only the witnesses' alarm; trust is plan 2), 13, 14, 15 (no catching yet),
23 (territories, with no damage) and 27 (the type labels). The roadmap at the end places the rest.

## Global Constraints

- **Plain CSS modules, never Tailwind.** Every `*.module.css` has a generated `.d.ts` (`node scripts/css-types.mjs`
  writes it). Stage only this work's `.d.ts`.
- **Pure modules** (everything in `fauna/` except `*.tsx`) import their siblings **with the `.ts` extension**, and types
  with `import type` or `type` specifiers, because Node runs them with type stripping. For the same reason: no `enum`, no
  `namespace`, and no constructor parameter properties. `.tsx` files import extensionless, as the rest of the repo does.
- **File headers** follow the repo: `// PROTOTYPE — <what it is>`, with comments in plain prose and doc comments on
  exported fields.
- **Phones:** at most **12** wild piñatas on a phone and **15** on a desktop (spec decision 13: 10–15).
- **The perf panel stays on (P).** Record triangles and draw calls with the piñatas out. The park's budget (fundidora
  spec §3) is ≤ ~300k triangles, ≤ ~120 draw calls and ≥ 45 fps walking on an iPhone 14 Pro.
- **Other sessions have uncommitted work in this worktree** (`parque/Park.tsx`, `parque/dayPanel.tsx`,
  `routeTree.gen.ts`, the `gente` files…). Stage only this plan's files and hunks. Never `git add -A`, and never bare
  `git stash`.
- **Commit messages** say what was built and what was verified, in plain prose, and end with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Links for the user** are whole URLs, e.g. `http://localhost:3003/prototype/parque?fauna=1`, never bare `?params`.
- **Type-check** with `node_modules/.bin/tsc --noEmit -p tsconfig.json`. Only errors in this plan's files count, since
  other sessions may have some of their own.

## File structure

All new files are in `src/pinata/prototype/fauna/`, and each test sits beside its module.

| File | Responsibility |
| --- | --- |
| `rng.ts` | seeded random (mulberry32), `spread`, `between` |
| `stats.ts` | the temperament and body stat lists, `Genes`, `Catching`, `vary` (±15% per individual) |
| `kinds.ts` | `Kind`, `Habitat` (an open string type), `KINDS`: conejo, gallo, venado |
| `senses.ts` | `Senses`, `Gardener`, `Self`, the `Perception` strategy, `allRound` |
| `brain.ts` | `Intent`, `Decision`, the `Brain` strategy, `threatOf` (shared by every brain) |
| `utility.ts` | `score`, `utilityBrain` (commit bonus and dwell) |
| `fsm.ts` | `fsmBrain` (fixed rules, for comparing by feel) |
| `brains.ts` | `BRAINS`, keyed for the panel and `?brain=` |
| `body.ts` | the body state machine: `stepBody` moves and sets `state` from an `Order` |
| `herd.ts` | alarms: `raise`, `heed`, `prune` |
| `wild.ts` | `Wild` (one piñata), `newWild`, `selfOf`, `think` (with the transition log) |
| `population.ts` | `Population`: appearing in the ring by habitat, going when far |
| `sim.ts` | `FaunaSim`: the whole thing, one `tick` per frame |
| `models.tsx` | `WildModel`: the kind's existing piñata component |
| `Fauna.tsx` | the R3F view and `INTENT_ICON` |
| `FaunaPanel.tsx`, `Fauna.module.css` | the debug panel and labels |

**Modified:** `package.json` (a `test:fauna` script), `venado/VenadoStage.tsx` (a `VenadoPinata` export, like
`ConejoPinata`), `parque/Park.tsx` and `routes/prototype.parque.tsx` (`?fauna=1`, `?brain=`),
`docs/pinata-logic-and-behaviour.md` and `docs/game-vision.md` (status).

---

### Task 1: Seeded random and stats

**Files:**
- Create: `src/pinata/prototype/fauna/rng.ts`, `src/pinata/prototype/fauna/stats.ts`
- Test: `src/pinata/prototype/fauna/rng.test.ts`, `src/pinata/prototype/fauna/stats.test.ts`
- Modify: `package.json` (scripts)

**Interfaces:**
- Produces: `type Rng = () => number`, `rng(seed: number): Rng`, `spread(r, share): number`, `between(r, lo, hi): number`;
  `TEMPERAMENT`, `TemperamentKey`, `Temperament`, `BODY`, `BodyKey`, `Body`, `Genes`, `Catching`, `VARIANCE = 0.15`,
  `clamp01(x)`, `vary(base: Genes, r: Rng, variance?): Genes`.

- [ ] **Step 1: Add the test script.** In `package.json` `"scripts"`, after `"test:phoneLAN"`, add:

```json
    "test:fauna": "node --test \"src/pinata/prototype/fauna/*.test.ts\"",
```

- [ ] **Step 2: Write the failing tests**

`src/pinata/prototype/fauna/rng.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { between, rng, spread } from './rng.ts'

test('the same seed gives the same numbers', () => {
  const a = rng(7)
  const b = rng(7)
  for (let i = 0; i < 5; i++) assert.equal(a(), b())
})

test('numbers stay in [0, 1), spreads and whole numbers in their ranges', () => {
  const r = rng(1)
  for (let i = 0; i < 1000; i++) {
    const x = r()
    assert.ok(x >= 0 && x < 1)
    const f = spread(r, 0.15)
    assert.ok(f >= 0.85 && f <= 1.15)
    const n = between(r, 2, 4)
    assert.ok(Number.isInteger(n) && n >= 2 && n <= 4)
  }
})
```

`src/pinata/prototype/fauna/stats.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { rng } from './rng.ts'
import { BODY, type Genes, TEMPERAMENT, vary } from './stats.ts'

const base: Genes = {
  temperament: { boldness: 0.5, curiosity: 0.95, aggression: 0.1, sociability: 0.5, vigilance: 0.5, appetite: 0.5 },
  body: { health: 20, speed: 5, strength: 1, toughness: 1 },
}

test('each stat varies within ±15% of its kind', () => {
  const r = rng(3)
  for (let i = 0; i < 200; i++) {
    const g = vary(base, r)
    for (const k of TEMPERAMENT) {
      const lo = base.temperament[k] * 0.85
      const hi = Math.min(1, base.temperament[k] * 1.15)
      assert.ok(g.temperament[k] >= lo - 1e-9 && g.temperament[k] <= hi + 1e-9, `${k} ${g.temperament[k]}`)
    }
    for (const k of BODY) assert.ok(Math.abs(g.body[k] / base.body[k] - 1) <= 0.15 + 1e-9, k)
  }
})

test('temperament never passes 1', () => {
  const r = rng(4)
  for (let i = 0; i < 200; i++) assert.ok(vary(base, r).temperament.curiosity <= 1)
})

test('the same seed makes the same individual', () => {
  assert.deepEqual(vary(base, rng(9)), vary(base, rng(9)))
})
```

- [ ] **Step 3: Run them and see them fail**

Run: `pnpm test:fauna`
Expected: FAIL, `ERR_MODULE_NOT_FOUND` for `./rng.ts` and `./stats.ts`.

- [ ] **Step 4: Write `rng.ts`**

```ts
// PROTOTYPE — a seeded random source (mulberry32), so a park's piñatas and a test's runs come out the same every time.
export type Rng = () => number

export function rng(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** a factor 1 ± up to `share` (0.15: 0.85–1.15) */
export const spread = (r: Rng, share: number) => 1 + (r() * 2 - 1) * share

/** a whole number in [lo, hi] */
export const between = (r: Rng, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1))
```

- [ ] **Step 5: Write `stats.ts`**

```ts
// PROTOTYPE — a piñata's stats (docs/pinata-logic-and-behaviour.md, decisions 2, 3 and 15): temperament decides how it
// acts on the map, body how it fights. Every kind has a value for every stat (kinds.ts); each individual varies ±% round
// its kind, and those values are its genes, which breeding will pass on later (decision 6).
import { type Rng, spread } from './rng.ts'

export const TEMPERAMENT = ['boldness', 'curiosity', 'aggression', 'sociability', 'vigilance', 'appetite'] as const
export type TemperamentKey = (typeof TEMPERAMENT)[number]
/** each 0–1 */
export type Temperament = Record<TemperamentKey, number>

export const BODY = ['health', 'speed', 'strength', 'toughness'] as const
export type BodyKey = (typeof BODY)[number]
/** health in hit points, speed its running pace (m/s), strength and toughness factors round 1 */
export type Body = Record<BodyKey, number>

export interface Genes {
  temperament: Temperament
  body: Body
}

/** the two catching values, tuned by hand per kind (decision 15) */
export interface Catching {
  /** the share of its health at or under which it's dazed (0–1) */
  dazeAt: number
  /** how long the daze lasts (s) */
  dazeSeconds: number
}

/** how far an individual strays from its kind: ±15% */
export const VARIANCE = 0.15

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x))

/** an individual's genes: its kind's values, each times 1 ± `variance`; temperament stays within 0–1 */
export function vary(base: Genes, r: Rng, variance = VARIANCE): Genes {
  const temperament = {} as Temperament
  for (const k of TEMPERAMENT) temperament[k] = clamp01(base.temperament[k] * spread(r, variance))
  const body = {} as Body
  for (const k of BODY) body[k] = base.body[k] * spread(r, variance)
  return { temperament, body }
}
```

- [ ] **Step 6: Run the tests and see them pass**

Run: `pnpm test:fauna`
Expected: `ℹ pass 5`, `ℹ fail 0`.

- [ ] **Step 7: Commit**

```bash
git add package.json src/pinata/prototype/fauna/rng.ts src/pinata/prototype/fauna/rng.test.ts src/pinata/prototype/fauna/stats.ts src/pinata/prototype/fauna/stats.test.ts
git commit -m "Fauna: seeded random and a piñata's stats (temperament and body, ±15% per individual as its genes); pnpm test:fauna

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: The kinds and what a piñata notices

**Files:**
- Create: `src/pinata/prototype/fauna/kinds.ts`, `src/pinata/prototype/fauna/senses.ts`
- Test: `src/pinata/prototype/fauna/senses.test.ts`

**Interfaces:**
- Consumes: `Catching`, `Genes`, `Temperament`, `clamp01` (Task 1).
- Produces: `KindKey = 'conejo' | 'gallo' | 'venado'`, `Sex = 'macho' | 'hembra'`, `Habitat` (an open string type),
  `Clips { idle, walk, run, eat, alert }`, `Kind` (fields: key, name, icon, type, habitats, base, bySex?, sexes,
  catching, territory, group, walkShare, clips, runClipSpeed, scale, labelAt), `KINDS: Record<KindKey, Kind>`;
  `Held = 'nothing' | 'food' | 'bat'`, `Gardener { x, z, vx, vz, held }`,
  `Senses { dist, closing, range, noticed, held, panic, sinceHurt, intruding, health }`,
  `Self { x, z, genes, noticed, panic, sinceHurt, home, territory, hp }`,
  `Perception { key; sense(self, g): Senses }`, `allRound`, `RUN = 4.2`, `KEEP = 1.6`.

The stat values are first guesses, meant for tuning in the panel. The gardener's run speed is 4.2 m/s
(`jardin/gardener.tsx` `RUN`). The conejo (5.2) and the venado (6.2) outrun them, and the gallo (3.4) doesn't. Clip
names are the ones the stages define: the conejo's `hop`, the venado's `bound`; the gallo has no run clip, so it plays
`walk` 2.2× faster.

- [ ] **Step 1: Write the failing test** `src/pinata/prototype/fauna/senses.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { KINDS } from './kinds.ts'
import { type Gardener, type Self, allRound } from './senses.ts'

const self = (over: Partial<Self> = {}): Self => ({
  x: 10,
  z: 0,
  genes: KINDS.conejo.base,
  noticed: false,
  panic: 0,
  sinceHurt: Infinity,
  home: { x: 10, z: 0 },
  territory: 0,
  hp: KINDS.conejo.base.body.health,
  ...over,
})
const still: Gardener = { x: 0, z: 0, vx: 0, vz: 0, held: 'nothing' }

test('running toward it is closing and louder than standing still', () => {
  const standing = allRound.sense(self(), still)
  const running = allRound.sense(self(), { ...still, vx: 4.2 })
  assert.equal(standing.closing, 0)
  assert.ok(Math.abs(running.closing - 4.2) < 1e-9)
  assert.ok(running.range > standing.range)
})

test('a more vigilant piñata notices from further', () => {
  const g = KINDS.conejo.base
  const dull = allRound.sense(self({ genes: { ...g, temperament: { ...g.temperament, vigilance: 0.1 } } }), still)
  const sharp = allRound.sense(self({ genes: { ...g, temperament: { ...g.temperament, vigilance: 0.9 } } }), still)
  assert.ok(sharp.range > dull.range)
})

test('once noticed, the gardener stays noticed a little past the range', () => {
  const s0 = allRound.sense(self(), still)
  const at = s0.range * 1.3
  assert.equal(allRound.sense(self({ x: at }), still).noticed, false)
  assert.equal(allRound.sense(self({ x: at, noticed: true }), still).noticed, true)
})

test('intruding only inside the territory it defends', () => {
  assert.equal(allRound.sense(self({ territory: 7, home: { x: 3, z: 0 } }), still).intruding, true)
  assert.equal(allRound.sense(self({ territory: 7, home: { x: 30, z: 0 } }), still).intruding, false)
  assert.equal(allRound.sense(self({ territory: 0, home: { x: 0, z: 0 } }), still).intruding, false)
})
```

- [ ] **Step 2: Run it and see it fail**

Run: `pnpm test:fauna`
Expected: FAIL, `ERR_MODULE_NOT_FOUND` for `./kinds.ts`.

- [ ] **Step 3: Write `kinds.ts`**

```ts
// PROTOTYPE — the kinds of wild piñata in the first version (docs/pinata-logic-and-behaviour.md, decision 14): the
// conejo, the gallo and the venado. Every kind has a value for every stat (stats.ts), its catching values, the
// territory it defends, where it appears, its clips and its type. Values are first guesses, to tune in the debug panel.
import type { Catching, Genes, Temperament } from './stats.ts'

export type KindKey = 'conejo' | 'gallo' | 'venado'
export type Sex = 'macho' | 'hembra'

/** a type is a habitat (decision 27); the list stays open, so any string is one, the known ones named */
export type Habitat = 'agua' | 'bosque' | 'pradera' | 'cielo' | 'piedra' | (string & {})

/** the model's clip for each of the body's states (body.ts) */
export interface Clips {
  idle: string
  walk: string
  run: string
  eat: string
  alert: string
}

export interface Kind {
  key: KindKey
  name: string
  icon: string
  /** its type: where it lives */
  type: Habitat
  /** where it appears, by weight */
  habitats: Partial<Record<Habitat, number>>
  base: Genes
  /** added to the base temperament by sex (the buck is bolder than the doe) */
  bySex?: Partial<Record<Sex, Partial<Temperament>>>
  /** the sexes it comes in (the model differs only for the venado) */
  sexes: Sex[]
  catching: Catching
  /** the radius it defends round where its group appeared (m; 0: none) */
  territory: number
  /** how many appear together */
  group: [number, number]
  /** its walking pace as a share of its running speed (body.speed) */
  walkShare: number
  clips: Clips
  /** the clip's speed at a run (above 1 when its run clip is its walk, played faster) */
  runClipSpeed: number
  /** the model's size in the park (1: as built) */
  scale: number
  /** how high over it the debug label floats (m) */
  labelAt: number
}

export const KINDS: Record<KindKey, Kind> = {
  conejo: {
    key: 'conejo',
    name: 'Conejo',
    icon: '🐇',
    type: 'pradera',
    habitats: { pradera: 2, bosque: 1 },
    base: {
      temperament: { boldness: 0.15, curiosity: 0.35, aggression: 0.1, sociability: 0.8, vigilance: 0.85, appetite: 0.7 },
      body: { health: 20, speed: 5.2, strength: 0.5, toughness: 0.6 },
    },
    sexes: ['macho', 'hembra'],
    catching: { dazeAt: 0.3, dazeSeconds: 4 },
    territory: 0,
    group: [2, 4],
    walkShare: 0.2,
    clips: { idle: 'idle', walk: 'walk', run: 'hop', eat: 'eat', alert: 'idle' },
    runClipSpeed: 1,
    scale: 1,
    labelAt: 0.9,
  },
  gallo: {
    key: 'gallo',
    name: 'Gallo',
    icon: '🐓',
    type: 'pradera',
    habitats: { pradera: 1 },
    base: {
      temperament: { boldness: 0.8, curiosity: 0.4, aggression: 0.75, sociability: 0.5, vigilance: 0.5, appetite: 0.6 },
      body: { health: 30, speed: 3.4, strength: 1, toughness: 1 },
    },
    sexes: ['macho'],
    catching: { dazeAt: 0.25, dazeSeconds: 2.5 },
    territory: 7,
    group: [1, 3],
    walkShare: 0.3,
    clips: { idle: 'idle', walk: 'walk', run: 'walk', eat: 'eat', alert: 'idle' },
    runClipSpeed: 2.2,
    scale: 1,
    labelAt: 1.4,
  },
  venado: {
    key: 'venado',
    name: 'Venado',
    icon: '🦌',
    type: 'bosque',
    habitats: { bosque: 2, pradera: 1 },
    base: {
      temperament: { boldness: 0.35, curiosity: 0.75, aggression: 0.3, sociability: 0.6, vigilance: 0.7, appetite: 0.55 },
      body: { health: 45, speed: 6.2, strength: 1.4, toughness: 1.2 },
    },
    bySex: { macho: { boldness: 0.2, aggression: 0.3 } },
    sexes: ['macho', 'hembra'],
    catching: { dazeAt: 0.3, dazeSeconds: 3 },
    territory: 0,
    group: [1, 3],
    walkShare: 0.22,
    clips: { idle: 'idle', walk: 'walk', run: 'bound', eat: 'eat', alert: 'idle' },
    runClipSpeed: 1,
    scale: 1,
    labelAt: 1.8,
  },
}
```

- [ ] **Step 4: Write `senses.ts`**

```ts
// PROTOTYPE — what a piñata notices (docs/pinata-logic-and-behaviour.md, decision 7): how far the gardener is, how fast
// they're coming, what they hold, and its own kind panicking. Perception is a strategy (the Perception interface), so a
// sight cone or sneaking can replace the all-round sense later without touching the brains.
import type { Genes } from './stats.ts'
import { clamp01 } from './stats.ts'

export type Held = 'nothing' | 'food' | 'bat'

/** the gardener as the piñatas see them */
export interface Gardener {
  x: number
  z: number
  /** velocity (m/s) */
  vx: number
  vz: number
  held: Held
}

/** what one piñata perceives this moment */
export interface Senses {
  /** m to the gardener */
  dist: number
  /** m/s the gardener closes on it (below 0: going away) */
  closing: number
  /** how far it notices the gardener from right now (m): its vigilance, and louder when the gardener runs */
  range: number
  noticed: boolean
  held: Held
  /** alarm from others nearby (0–1, herd.ts) */
  panic: number
  /** s since the gardener last hurt it (Infinity: never) */
  sinceHurt: number
  /** the gardener stands in the territory it defends */
  intruding: boolean
  /** its health as a share of its full health (0–1) */
  health: number
}

/** the piñata's side of perceiving */
export interface Self {
  x: number
  z: number
  genes: Genes
  /** whether it had noticed the gardener at its last look (it keeps them noticed a little further) */
  noticed: boolean
  panic: number
  sinceHurt: number
  home: { x: number; z: number }
  territory: number
  hp: number
}

export interface Perception {
  readonly key: string
  sense(self: Self, g: Gardener): Senses
}

/** the gardener's running pace (m/s, the jardín's gardener.tsx RUN): running is as loud as it gets */
export const RUN = 4.2
/** once noticed, the gardener stays noticed out to this many times the range */
export const KEEP = 1.6

/** notices all round, at a range set by its vigilance (8–30 m), 55% of that when the gardener stands still */
export const allRound: Perception = {
  key: 'all-round',
  sense(self, g) {
    const dx = self.x - g.x
    const dz = self.z - g.z
    const dist = Math.hypot(dx, dz)
    const closing = dist > 1e-6 ? (g.vx * dx + g.vz * dz) / dist : 0
    const loud = clamp01(Math.hypot(g.vx, g.vz) / RUN)
    const range = (8 + 22 * self.genes.temperament.vigilance) * (0.55 + 0.45 * loud)
    const noticed = dist < range || (self.noticed && dist < range * KEEP)
    const intruding = self.territory > 0 && Math.hypot(g.x - self.home.x, g.z - self.home.z) < self.territory
    return {
      dist,
      closing,
      range,
      noticed,
      held: g.held,
      panic: self.panic,
      sinceHurt: self.sinceHurt,
      intruding,
      health: clamp01(self.hp / self.genes.body.health),
    }
  },
}
```

- [ ] **Step 5: Run the tests and see them pass**

Run: `pnpm test:fauna`
Expected: `ℹ pass 9`, `ℹ fail 0`.

- [ ] **Step 6: Commit**

```bash
git add src/pinata/prototype/fauna/kinds.ts src/pinata/prototype/fauna/senses.ts src/pinata/prototype/fauna/senses.test.ts
git commit -m "Fauna: the conejo, gallo and venado as data (every stat, catching values, territory, habitats, clips, type), and the all-round sense behind the Perception strategy

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: The brains

**Files:**
- Create: `src/pinata/prototype/fauna/brain.ts`, `src/pinata/prototype/fauna/utility.ts`,
  `src/pinata/prototype/fauna/fsm.ts`, `src/pinata/prototype/fauna/brains.ts`
- Test: `src/pinata/prototype/fauna/brains.test.ts`

**Interfaces:**
- Consumes: `Senses`, `Gardener`, `Self`, `allRound` (Task 2); `Temperament`, `clamp01` (Task 1); `KINDS` (Task 2).
- Produces: `INTENTS`, `Intent = 'wander' | 'graze' | 'watch' | 'approach' | 'flee' | 'confront'`,
  `Scores = Record<Intent, number>`, `Decision { intent; scores: Scores | null; reason }`,
  `BrainInput { senses; temperament; current; inFor }`, `BrainKey = 'utility' | 'fsm'`,
  `Brain { key; decide(input): Decision }`, `threatOf(s: Senses): number`;
  `score(s, t): Scores`, `COMMIT = 0.08`, `DWELL = 1.5`, `utilityBrain`; `fsmBrain`;
  `BRAINS: Record<BrainKey, Brain>`.

The same scenario tests run on both brains: the user compares them by feel, but both must at least get the obvious
cases right.

- [ ] **Step 1: Write the failing test** `src/pinata/prototype/fauna/brains.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type Brain, type BrainInput, threatOf } from './brain.ts'
import { fsmBrain } from './fsm.ts'
import { KINDS, type KindKey } from './kinds.ts'
import { type Gardener, type Self, allRound } from './senses.ts'
import { DWELL, utilityBrain } from './utility.ts'

/** a kind's base piñata at (x, 0), home where it stands, seen by the all-round sense */
function input(kind: KindKey, x: number, g: Partial<Gardener>, over: Partial<BrainInput> = {}): BrainInput {
  const k = KINDS[kind]
  const self: Self = { x, z: 0, genes: k.base, noticed: false, panic: 0, sinceHurt: Infinity, home: { x, z: 0 }, territory: k.territory, hp: k.base.body.health }
  const senses = allRound.sense(self, { x: 0, z: 0, vx: 0, vz: 0, held: 'nothing', ...g })
  return { senses, temperament: k.base.temperament, current: 'graze', inFor: 10, ...over }
}

for (const brain of [utilityBrain, fsmBrain] as Brain[]) {
  test(`${brain.key}: a conejo flees the gardener running at it`, () => {
    assert.equal(brain.decide(input('conejo', 6, { vx: 4.2 })).intent, 'flee')
  })
  test(`${brain.key}: a gallo confronts the gardener standing in its territory`, () => {
    assert.equal(brain.decide(input('gallo', 3, {})).intent, 'confront')
  })
  test(`${brain.key}: a venado watches the gardener standing 12 m off`, () => {
    assert.equal(brain.decide(input('venado', 12, {})).intent, 'watch')
  })
  test(`${brain.key}: a conejo comes to food held out by a gardener standing still`, () => {
    assert.equal(brain.decide(input('conejo', 5, { held: 'food' })).intent, 'approach')
  })
  test(`${brain.key}: nobody near, it grazes or wanders`, () => {
    assert.ok(['graze', 'wander'].includes(brain.decide(input('venado', 200, {})).intent))
  })
}

test('threat grows as the gardener comes faster', () => {
  const slow = threatOf(input('conejo', 8, { vx: 1 }).senses)
  const fast = threatOf(input('conejo', 8, { vx: 4.2 }).senses)
  assert.ok(fast > slow)
})

test('utility: a calmer intent waits out the dwell, fleeing does not', () => {
  const calm = input('venado', 200, {}, { current: 'watch', inFor: DWELL / 2 })
  assert.equal(utilityBrain.decide(calm).intent, 'watch')
  const scared = input('conejo', 6, { vx: 4.2 }, { current: 'graze', inFor: 0 })
  assert.equal(utilityBrain.decide(scared).intent, 'flee')
})

test('utility: every decision carries its scores and a reason', () => {
  const d = utilityBrain.decide(input('conejo', 6, { vx: 4.2 }))
  assert.ok(d.scores && d.scores.flee > d.scores.graze)
  assert.ok(d.reason.length > 0)
})
```

- [ ] **Step 2: Run it and see it fail**

Run: `pnpm test:fauna`
Expected: FAIL, `ERR_MODULE_NOT_FOUND` for `./brain.ts`.

- [ ] **Step 3: Write `brain.ts`**

```ts
// PROTOTYPE — what a piñata wants to do, and the one interface every way of deciding it sits behind (the strategy
// pattern; docs/pinata-logic-and-behaviour.md, decision 1). Utility scoring (utility.ts) is the default; a plain state
// machine (fsm.ts) runs on the same senses and the same body, switched live from the debug panel, so the two can be
// compared by feel. A behaviour tree would be one more Brain.
import type { Senses } from './senses.ts'
import type { Temperament } from './stats.ts'
import { clamp01 } from './stats.ts'

export const INTENTS = ['wander', 'graze', 'watch', 'approach', 'flee', 'confront'] as const
export type Intent = (typeof INTENTS)[number]
export type Scores = Record<Intent, number>

export interface Decision {
  intent: Intent
  /** each intent's score, for the panel (null for brains that don't score) */
  scores: Scores | null
  /** why, in a few words, for the panel's log */
  reason: string
}

export interface BrainInput {
  senses: Senses
  temperament: Temperament
  /** what it's doing now */
  current: Intent
  /** s it has been doing it */
  inFor: number
}

export type BrainKey = 'utility' | 'fsm'

export interface Brain {
  readonly key: BrainKey
  decide(input: BrainInput): Decision
}

/** how threatening the moment feels (0–1), shared by every brain: the gardener near and coming at it, a bat in their
 *  hand, a recent hit, and its herd's alarm */
export function threatOf(s: Senses): number {
  const near = s.noticed ? clamp01(1 - s.dist / s.range) : 0
  const coming = clamp01(s.closing / 3)
  const hurt = s.sinceHurt < 10 ? 1 - s.sinceHurt / 10 : 0
  const bat = s.held === 'bat' ? 0.25 * near : 0
  return clamp01(near * (0.35 + 0.65 * coming) + bat + hurt + s.panic * 0.8)
}
```

- [ ] **Step 4: Write `utility.ts`**

```ts
// PROTOTYPE — the utility brain: every intent scored from the piñata's temperament and senses, the best one wins. The
// current intent gets a small bonus and is held for a moment (so it doesn't flicker between two close scores), except
// that fleeing and confronting may interrupt anything.
import { type Brain, type Intent, INTENTS, type Scores, threatOf } from './brain.ts'
import type { Senses } from './senses.ts'
import type { Temperament } from './stats.ts'
import { clamp01 } from './stats.ts'

/** the current intent's bonus */
export const COMMIT = 0.08
/** s an intent is held before a calmer one may replace it */
export const DWELL = 1.5
const URGENT: readonly Intent[] = ['flee', 'confront']

export function score(s: Senses, t: Temperament): Scores {
  const threat = threatOf(s)
  const calm = 1 - threat
  const near = s.noticed ? clamp01(1 - s.dist / s.range) : 0
  const food = s.held === 'food' ? near : 0
  return {
    flee: threat * (1 - t.boldness) * (0.7 + 0.3 * (1 - s.health)) + s.panic * t.sociability * 0.5,
    confront: (threat * t.aggression * t.boldness + (s.intruding ? 0.6 * t.aggression : 0)) * s.health,
    watch: s.noticed ? (0.25 + 0.35 * t.vigilance) * calm : 0,
    approach: (food * t.appetite * 1.2 + (s.noticed ? 0.45 * t.curiosity : 0)) * (1 - threat * (1 - t.boldness)),
    graze: 0.3 * t.appetite * calm * (s.noticed ? 0.6 : 1),
    wander: 0.2 * calm,
  }
}

function reasonFor(i: Intent, s: Senses, t: Temperament): string {
  const threat = threatOf(s).toFixed(2)
  switch (i) {
    case 'flee':
      return s.panic > 0.3 && !s.noticed ? `its herd panicked (${s.panic.toFixed(2)})` : `threat ${threat}, boldness ${t.boldness.toFixed(2)}`
    case 'confront':
      return s.intruding ? 'you are in its territory' : `threat ${threat}, aggression ${t.aggression.toFixed(2)}`
    case 'approach':
      return s.held === 'food' ? `food in your hand, appetite ${t.appetite.toFixed(2)}` : `curious (${t.curiosity.toFixed(2)})`
    case 'watch':
      return `noticed you at ${s.dist.toFixed(0)} m`
    case 'graze':
      return 'calm and hungry'
    case 'wander':
      return 'nothing going on'
  }
}

export const utilityBrain: Brain = {
  key: 'utility',
  decide({ senses, temperament, current, inFor }) {
    const scores = score(senses, temperament)
    const judged = (i: Intent) => scores[i] + (i === current ? COMMIT : 0)
    let best: Intent = current
    for (const i of INTENTS) if (judged(i) > judged(best)) best = i
    if (best !== current && inFor < DWELL && !URGENT.includes(best)) best = current
    return { intent: best, scores, reason: reasonFor(best, senses, temperament) }
  },
}
```

- [ ] **Step 5: Write `fsm.ts`**

```ts
// PROTOTYPE — the state-machine brain, for comparing by feel with the utility brain (decision 1): fixed rules in a fixed
// order, thresholds set by the temperament, and a little hysteresis so a fleeing piñata keeps running until it's safe.
import { type Brain, type Decision, type Intent, threatOf } from './brain.ts'

const say = (intent: Intent, reason: string): Decision => ({ intent, scores: null, reason })

export const fsmBrain: Brain = {
  key: 'fsm',
  decide({ senses: s, temperament: t, current, inFor }) {
    const threat = threatOf(s)
    if (s.intruding && t.aggression > 0.5 && s.health > 0.4) return say('confront', 'rule: territory')
    if (threat > 0.2 + 0.6 * t.boldness) {
      return t.aggression > 0.6 && s.health > 0.5 ? say('confront', 'rule: threatened and aggressive') : say('flee', 'rule: threatened')
    }
    if (current === 'flee' && threat > 0.1) return say('flee', 'rule: still wary')
    if (s.noticed && s.held === 'food' && t.appetite > 0.4) return say('approach', 'rule: food')
    if (s.noticed) return say('watch', 'rule: noticed')
    if ((current === 'graze' || current === 'wander') && inFor < 6) return say(current, 'rule: keep going')
    return current === 'graze' ? say('wander', 'rule: time to move') : say('graze', 'rule: time to eat')
  },
}
```

- [ ] **Step 6: Write `brains.ts`**

```ts
// PROTOTYPE — every brain by its key, for the debug panel's switch and the park's ?brain=.
import type { Brain, BrainKey } from './brain.ts'
import { fsmBrain } from './fsm.ts'
import { utilityBrain } from './utility.ts'

export const BRAINS: Record<BrainKey, Brain> = { utility: utilityBrain, fsm: fsmBrain }
```

- [ ] **Step 7: Run the tests and see them pass**

Run: `pnpm test:fauna`
Expected: `ℹ pass 22`, `ℹ fail 0`.

- [ ] **Step 8: Commit**

```bash
git add src/pinata/prototype/fauna/brain.ts src/pinata/prototype/fauna/utility.ts src/pinata/prototype/fauna/fsm.ts src/pinata/prototype/fauna/brains.ts src/pinata/prototype/fauna/brains.test.ts
git commit -m "Fauna: the Brain strategy — utility scoring (a commit bonus, a 1.5 s dwell that fleeing and confronting may break) and a plain state machine to compare by feel, both passing the same scenarios (a conejo flees a running gardener, a gallo confronts one in its territory, a venado watches from 12 m, a conejo comes to food)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: The body

**Files:**
- Create: `src/pinata/prototype/fauna/body.ts`
- Test: `src/pinata/prototype/fauna/body.test.ts`

**Interfaces:**
- Consumes: `Intent` (Task 3), `Rng`, `rng` (Task 1).
- Produces: `BodyState = 'idle' | 'walk' | 'run' | 'eat' | 'alert'`, `MoveWorld { walkable(x, z) }`, `Point { x, z }`,
  `Mover { x, z, yaw, state, goal, pause }`, `Order { intent, from, home, walk, run, keep, safe }`, `ROAM = 10`,
  `stepBody(m, o, w, dt, r): void`.

The body's states are exactly the keys of `Clips` (Task 2), so the view plays `kind.clips[wild.state]`. It faces +x at
yaw 0 and turns toward its heading `atan2(-dz, dx)`, as `jardin/visitors.tsx` does. It never ends a step on ground that
isn't walkable.

- [ ] **Step 1: Write the failing test** `src/pinata/prototype/fauna/body.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type Mover, type MoveWorld, type Order, stepBody } from './body.ts'
import { rng } from './rng.ts'

const open: MoveWorld = { walkable: () => true }
const mover = (x: number, z = 0): Mover => ({ x, z, yaw: 0, state: 'idle', goal: null, pause: 0 })
const order = (over: Partial<Order>): Order => ({ intent: 'wander', from: { x: 0, z: 0 }, home: { x: 0, z: 0 }, walk: 1.5, run: 5, keep: 1.2, safe: 30, ...over })
const run = (m: Mover, o: Order, w: MoveWorld, s: number, check?: (m: Mover) => void) => {
  const r = rng(1)
  for (let t = 0; t < s; t += 1 / 60) {
    stepBody(m, o, w, 1 / 60, r)
    check?.(m)
  }
}

test('fleeing runs away from the threat', () => {
  const m = mover(3)
  run(m, order({ intent: 'flee' }), open, 1)
  assert.ok(m.x > 7.5, `x ${m.x}`)
  assert.equal(m.state, 'run')
})

test('fleeing never steps off walkable ground, and slides along a wall', () => {
  const wall: MoveWorld = { walkable: (x) => x < 5 }
  const m = mover(4)
  run(m, order({ intent: 'flee' }), wall, 2, (p) => assert.ok(wall.walkable(p.x, p.z), `off the ground at ${p.x}`))
  assert.ok(Math.hypot(m.x, m.z) > 6, `only got ${Math.hypot(m.x, m.z)} m away`)
})

test('once safe it stops and looks back', () => {
  const m = mover(31)
  run(m, order({ intent: 'flee' }), open, 0.2)
  assert.equal(m.state, 'alert')
  assert.ok(Math.abs(m.x - 31) < 1e-9)
})

test('approaching stops at its keeping distance', () => {
  const m = mover(10)
  run(m, order({ intent: 'approach' }), open, 10)
  assert.ok(Math.abs(Math.hypot(m.x, m.z) - 1.2) < 0.2, `at ${Math.hypot(m.x, m.z)} m`)
  assert.equal(m.state, 'alert')
})

test('grazing stays put, eating', () => {
  const m = mover(4)
  run(m, order({ intent: 'graze' }), open, 2)
  assert.equal(m.x, 4)
  assert.equal(m.state, 'eat')
})

test('wandering stays near home', () => {
  const m = mover(0)
  run(m, order({ intent: 'wander' }), open, 60, (p) => assert.ok(Math.hypot(p.x, p.z) <= 10.5))
})
```

- [ ] **Step 2: Run it and see it fail**

Run: `pnpm test:fauna`
Expected: FAIL, `ERR_MODULE_NOT_FOUND` for `./body.ts`.

- [ ] **Step 3: Write `body.ts`**

```ts
// PROTOTYPE — the body's small state machine under the brain (docs/pinata-logic-and-behaviour.md, decision 1): the
// brain says what it wants (an Intent), the body turns that into a state (which clip plays) and moves it over the
// walkable ground, stepping round what's in the way. It faces +x at yaw 0 and turns toward where it goes, as the jardín's
// visitors do (heading = atan2(-dz, dx)).
import type { Intent } from './brain.ts'
import type { Rng } from './rng.ts'

export type BodyState = 'idle' | 'walk' | 'run' | 'eat' | 'alert'

export interface MoveWorld {
  walkable(x: number, z: number): boolean
}

export interface Point {
  x: number
  z: number
}

/** the moving part of a piñata */
export interface Mover {
  x: number
  z: number
  yaw: number
  state: BodyState
  /** where it's walking to while it wanders (null: pick one) */
  goal: Point | null
  /** s left standing about before it wanders on */
  pause: number
}

export interface Order {
  intent: Intent
  /** what it reacts to: the gardener, or the alarm it heard */
  from: Point
  /** where its group appeared: it wanders round there */
  home: Point
  /** m/s */
  walk: number
  run: number
  /** how far it stops from what it approaches or confronts (m) */
  keep: number
  /** how far from `from` it runs before it stops to look back (m) */
  safe: number
}

/** how far round home it wanders (m) */
export const ROAM = 10
/** the headings it tries, in order, when the straight way is blocked (rad off the wanted heading) */
const TRIES = [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, 2.4, -2.4]
/** how far ahead it checks the ground (m) */
const PROBE = 0.6

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

function turnTo(m: Mover, heading: number, dt: number) {
  m.yaw += wrap(heading - m.yaw) * Math.min(1, dt * 6)
}

/** one step toward (tx, tz) at `speed`, round obstacles; false when boxed in or already there */
function stepToward(m: Mover, tx: number, tz: number, speed: number, dt: number, w: MoveWorld): boolean {
  const dx = tx - m.x
  const dz = tz - m.z
  const dist = Math.hypot(dx, dz)
  if (dist < 1e-3) return false
  const want = Math.atan2(-dz, dx)
  const step = Math.min(dist, speed * dt)
  for (const off of TRIES) {
    const a = want + off
    const cx = Math.cos(a)
    const sz = -Math.sin(a)
    const nx = m.x + cx * step
    const nz = m.z + sz * step
    if (!w.walkable(m.x + cx * PROBE, m.z + sz * PROBE) || !w.walkable(nx, nz)) continue
    m.x = nx
    m.z = nz
    turnTo(m, a, dt)
    return true
  }
  return false
}

function face(m: Mover, p: Point, dt: number) {
  turnTo(m, Math.atan2(-(p.z - m.z), p.x - m.x), dt)
}

/** a walkable spot round home to wander to, or null after a few tries */
function pickGoal(home: Point, w: MoveWorld, r: Rng): Point | null {
  for (let i = 0; i < 8; i++) {
    const a = r() * Math.PI * 2
    const d = r() * ROAM
    const p = { x: home.x + Math.cos(a) * d, z: home.z + Math.sin(a) * d }
    if (w.walkable(p.x, p.z)) return p
  }
  return null
}

export function stepBody(m: Mover, o: Order, w: MoveWorld, dt: number, r: Rng) {
  const toFrom = Math.hypot(o.from.x - m.x, o.from.z - m.z)
  switch (o.intent) {
    case 'flee': {
      if (toFrom >= o.safe) {
        m.state = 'alert'
        face(m, o.from, dt)
        return
      }
      // away from the threat, a few metres ahead each step
      const ux = toFrom > 1e-3 ? (m.x - o.from.x) / toFrom : 1
      const uz = toFrom > 1e-3 ? (m.z - o.from.z) / toFrom : 0
      m.state = stepToward(m, m.x + ux * 4, m.z + uz * 4, o.run, dt, w) ? 'run' : 'alert'
      return
    }
    case 'confront':
    case 'approach': {
      if (toFrom <= o.keep) {
        m.state = 'alert'
        face(m, o.from, dt)
        return
      }
      const speed = o.intent === 'confront' ? o.run : o.walk
      const moved = stepToward(m, o.from.x, o.from.z, Math.min(speed, (toFrom - o.keep) / Math.max(dt, 1e-3)), dt, w)
      m.state = moved ? (o.intent === 'confront' ? 'run' : 'walk') : 'alert'
      return
    }
    case 'watch':
      m.state = 'alert'
      face(m, o.from, dt)
      return
    case 'graze':
      m.state = 'eat'
      return
    case 'wander': {
      if (m.pause > 0) {
        m.pause -= dt
        m.state = 'idle'
        return
      }
      if (!m.goal) m.goal = pickGoal(o.home, w, r)
      const g = m.goal
      if (!g || Math.hypot(g.x - m.x, g.z - m.z) < 0.3 || !stepToward(m, g.x, g.z, o.walk, dt, w)) {
        m.goal = null
        m.pause = 2 + r() * 4
        m.state = 'idle'
        return
      }
      m.state = 'walk'
      return
    }
  }
}
```

- [ ] **Step 4: Run the tests and see them pass**

Run: `pnpm test:fauna`
Expected: `ℹ pass 28`, `ℹ fail 0`.

- [ ] **Step 5: Commit**

```bash
git add src/pinata/prototype/fauna/body.ts src/pinata/prototype/fauna/body.test.ts
git commit -m "Fauna: the body's state machine under the brain — flee (away until safe, then look back), confront and approach (stop at a keeping distance), watch, graze, wander round home — stepping round what isn't walkable and never onto it

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Herd alarms

**Files:**
- Create: `src/pinata/prototype/fauna/herd.ts`
- Test: `src/pinata/prototype/fauna/herd.test.ts`

**Interfaces:**
- Consumes: `KindKey`, `KINDS` (Task 2), `Genes` (Task 1).
- Produces: `Alarm { x, z, kind, at, reach }`, `FRESH = 1.5`, `DECAY = 0.25`, `Listener { x, z, kind, genes, panic }`,
  `raise(w, now): Alarm`, `heed(l, alarms, now, dt): { panic; from: Point | null }`, `prune(alarms, now): Alarm[]`.

Only witnesses hear the news (spec decision 8). The alarm's reach comes from the fleeing piñata's sociability. Its own
kind hears it by their sociability, and other kinds by half their vigilance (decision 15).

- [ ] **Step 1: Write the failing test** `src/pinata/prototype/fauna/herd.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FRESH, heed, prune, raise } from './herd.ts'
import { KINDS } from './kinds.ts'

const conejo = (x: number, panic = 0) => ({ x, z: 0, kind: 'conejo' as const, genes: KINDS.conejo.base, panic })
const venado = (x: number) => ({ x, z: 0, kind: 'venado' as const, genes: KINDS.venado.base, panic: 0 })

test('its own kind nearby panics, far away does not', () => {
  const a = raise(conejo(0), 0)
  assert.ok(heed(conejo(3), [a], 0.1, 0.1).panic > 0.5)
  assert.equal(heed(conejo(a.reach + 1), [a], 0.1, 0.1).panic, 0)
})

test('another kind hears it less, by half its vigilance', () => {
  const a = raise(conejo(0), 0)
  const own = heed(conejo(3), [a], 0.1, 0.1).panic
  const other = heed(venado(3), [a], 0.1, 0.1).panic
  assert.ok(other > 0 && other < own)
})

test('panic fades, and stale alarms are neither heard nor kept', () => {
  assert.ok(heed(conejo(3, 0.5), [], 1, 1).panic < 0.5)
  const a = raise(conejo(0), 0)
  assert.equal(heed(conejo(3), [a], FRESH + 1, 0.1).panic, 0)
  assert.equal(prune([a], FRESH + 1).length, 0)
})

test('it knows where the alarm came from', () => {
  const a = raise(conejo(2), 0)
  assert.deepEqual(heed(conejo(4), [a], 0.1, 0.1).from, { x: 2, z: 0 })
})
```

- [ ] **Step 2: Run it and see it fail**

Run: `pnpm test:fauna`
Expected: FAIL, `ERR_MODULE_NOT_FOUND` for `./herd.ts`.

- [ ] **Step 3: Write `herd.ts`**

```ts
// PROTOTYPE — news travels only through witnesses (docs/pinata-logic-and-behaviour.md, decisions 7, 8 and 15): a piñata
// that starts to flee raises an alarm; others of its kind within earshot (set by the fleeing one's sociability) panic by
// their own sociability, other kinds by half their vigilance. Panic fades, and alarms are only heard while fresh.
import type { KindKey } from './kinds.ts'
import type { Genes } from './stats.ts'

export interface Alarm {
  x: number
  z: number
  kind: KindKey
  /** when it was raised (s) */
  at: number
  /** how far it's heard (m) */
  reach: number
}

/** a fresh alarm is heard for this long (s) */
export const FRESH = 1.5
/** panic lost per second */
export const DECAY = 0.25

export interface Listener {
  x: number
  z: number
  kind: KindKey
  genes: Genes
  panic: number
}

export function raise(w: { x: number; z: number; kind: KindKey; genes: Genes }, now: number): Alarm {
  return { x: w.x, z: w.z, kind: w.kind, at: now, reach: 6 + 20 * w.genes.temperament.sociability }
}

/** its panic after `dt`, and where the loudest alarm it heard came from (null: none heard) */
export function heed(l: Listener, alarms: readonly Alarm[], now: number, dt: number): { panic: number; from: { x: number; z: number } | null } {
  let panic = Math.max(0, l.panic - DECAY * dt)
  let from: { x: number; z: number } | null = null
  let loudest = 0
  for (const a of alarms) {
    if (now - a.at > FRESH) continue
    const d = Math.hypot(a.x - l.x, a.z - l.z)
    if (d >= a.reach) continue
    const ear = a.kind === l.kind ? l.genes.temperament.sociability : l.genes.temperament.vigilance * 0.5
    const heard = ear * (1 - d / a.reach)
    if (heard > loudest) {
      loudest = heard
      from = { x: a.x, z: a.z }
    }
    panic = Math.max(panic, heard)
  }
  return { panic, from }
}

export const prune = (alarms: readonly Alarm[], now: number) => alarms.filter((a) => now - a.at <= FRESH)
```

- [ ] **Step 4: Run the tests and see them pass**

Run: `pnpm test:fauna`
Expected: `ℹ pass 32`, `ℹ fail 0`.

- [ ] **Step 5: Commit**

```bash
git add src/pinata/prototype/fauna/herd.ts src/pinata/prototype/fauna/herd.test.ts
git commit -m "Fauna: herd alarms — a piñata that starts to flee raises one, heard within reach by its own kind (by sociability) and others (by half their vigilance); panic fades

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: A wild piñata, the population and the simulation

**Files:**
- Create: `src/pinata/prototype/fauna/wild.ts`, `src/pinata/prototype/fauna/population.ts`,
  `src/pinata/prototype/fauna/sim.ts`
- Test: `src/pinata/prototype/fauna/sim.test.ts`

**Interfaces:**
- Consumes: everything above.
- Produces: `Transition { t, from, to, reason }`, `Wild` (a `Mover` plus id, kind, sex, genes, hp, home, intent, since,
  decision, senses, noticed, panic, scare, sinceHurt, nextThink, log), `LOG = 30`, `THINK = 0.2`,
  `newWild(id, kind, at, home, r)`, `selfOf(w, territory): Self`, `think(w, senses, brain, now): boolean`;
  `Ground extends MoveWorld { habitat(x, z): Habitat | null }`, `PopulationOptions`, `RING = { near: 25, far: 70,
  gone: 110 }`, `class Population { wilds; add(kind, at, home?); update(cx, cz, g): boolean }`;
  `SimOptions { ground, kinds, cap, seed, brain, perception }`, `SPAWN_EVERY = 0.5`,
  `KEEP = { confront: 1.1, food: 1.2, look: 3 }`,
  `class FaunaSim { wilds; brain; perception; held; gardener; version; now; tick(dt, gx, gz); startle(id); setBrain(b);
  orderFor(w, kind) }`.

`FaunaSim.version` increases whenever piñatas appear or go, and the view redraws its list only then. A piñata thinks
every `THINK` s, not every frame. Its body steps every frame.

- [ ] **Step 1: Write the failing test** `src/pinata/prototype/fauna/sim.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fsmBrain } from './fsm.ts'
import { KINDS } from './kinds.ts'
import type { Ground } from './population.ts'
import { allRound } from './senses.ts'
import { FaunaSim } from './sim.ts'
import { utilityBrain } from './utility.ts'

const meadow: Ground = { walkable: () => true, habitat: () => 'pradera' }
const DT = 1 / 60
const sim = (cap: number) => new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap, seed: 5, brain: utilityBrain, perception: allRound })
/** runs `s` seconds with the gardener at `at(t)` */
const run = (f: FaunaSim, s: number, at: (t: number) => [number, number] = () => [0, 0]) => {
  for (let t = 0; t < s; t += DT) f.tick(DT, ...at(t))
}

test('piñatas appear round the gardener, never more than the cap', () => {
  const f = sim(6)
  run(f, 8)
  assert.ok(f.wilds.length > 0 && f.wilds.length <= 6, `${f.wilds.length}`)
  assert.ok(f.version > 0)
})

test('they go once the gardener is far away', () => {
  const f = sim(6)
  run(f, 5)
  const first = f.wilds.map((w) => w.id)
  run(f, 0.6, () => [2000, 0])
  assert.ok(f.wilds.every((w) => !first.includes(w.id)))
})

test('a conejo flees the gardener running at it, and logs why', () => {
  const f = sim(0)
  const w = f.population.add(KINDS.conejo, { x: 8, z: 0 })
  run(f, 1.5, (t) => [4.2 * t, 0])
  assert.equal(w.intent, 'flee')
  assert.ok(w.x - 4.2 * 1.5 > 3, `gap ${w.x - 6.3}`)
  const last = w.log.at(-1)
  assert.equal(last?.to, 'flee')
  assert.ok(last && last.reason.length > 0)
})

test('a startled conejo sets its herd fleeing though they never saw the gardener', () => {
  const f = sim(0)
  const a = f.population.add(KINDS.conejo, { x: 100, z: 0 })
  const b = f.population.add(KINDS.conejo, { x: 104, z: 0 })
  run(f, 0.3)
  f.startle(a.id)
  run(f, 0.6)
  assert.equal(a.intent, 'flee')
  assert.equal(b.noticed, false)
  assert.equal(b.intent, 'flee')
})

test('a gallo runs at the gardener standing in its territory and stops close', () => {
  const f = sim(0)
  const w = f.population.add(KINDS.gallo, { x: 0, z: 0 })
  run(f, 2, () => [4, 0])
  assert.equal(w.intent, 'confront')
  assert.ok(Math.abs(Math.hypot(w.x - 4, w.z) - 1.1) < 0.2, `at ${Math.hypot(w.x - 4, w.z)} m`)
})

test('switching the brain takes effect at the next thought', () => {
  const f = sim(0)
  const w = f.population.add(KINDS.venado, { x: 12, z: 0 })
  run(f, 0.5)
  assert.ok(w.decision?.scores)
  f.setBrain(fsmBrain)
  run(f, 0.05)
  assert.equal(w.decision?.scores, null)
})
```

- [ ] **Step 2: Run it and see it fail**

Run: `pnpm test:fauna`
Expected: FAIL, `ERR_MODULE_NOT_FOUND` for `./sim.ts`.

- [ ] **Step 3: Write `wild.ts`**

```ts
// PROTOTYPE — one wild piñata: its kind, sex and genes, its body (a Mover), what it's doing and why, and the log of its
// changes of mind that the debug panel shows. It thinks a few times a second (THINK), not every frame.
import type { Mover, Point } from './body.ts'
import type { Brain, Decision, Intent } from './brain.ts'
import type { Kind, KindKey, Sex } from './kinds.ts'
import type { Rng } from './rng.ts'
import type { Self, Senses } from './senses.ts'
import { type Genes, TEMPERAMENT, clamp01, vary } from './stats.ts'

export interface Transition {
  /** when (s since the park's piñatas started) */
  t: number
  from: Intent
  to: Intent
  reason: string
}

export interface Wild extends Mover {
  id: number
  kind: KindKey
  sex: Sex
  genes: Genes
  hp: number
  /** where its group appeared */
  home: Point
  intent: Intent
  /** s in the current intent */
  since: number
  decision: Decision | null
  senses: Senses | null
  noticed: boolean
  panic: number
  /** where the loudest alarm it heard came from */
  scare: Point | null
  sinceHurt: number
  /** when it next thinks (s) */
  nextThink: number
  log: Transition[]
}

/** transitions kept per piñata */
export const LOG = 30
/** s between thoughts */
export const THINK = 0.2

export function newWild(id: number, kind: Kind, at: Point, home: Point, r: Rng): Wild {
  const sex = kind.sexes[Math.floor(r() * kind.sexes.length)] ?? 'macho'
  const shift = kind.bySex?.[sex] ?? {}
  const temperament = { ...kind.base.temperament }
  for (const k of TEMPERAMENT) temperament[k] = clamp01(temperament[k] + (shift[k] ?? 0))
  const genes = vary({ temperament, body: kind.base.body }, r)
  return {
    id,
    kind: kind.key,
    sex,
    genes,
    hp: genes.body.health,
    home,
    x: at.x,
    z: at.z,
    yaw: r() * Math.PI * 2,
    state: 'idle',
    goal: null,
    pause: r() * 3,
    intent: 'wander',
    since: 0,
    decision: null,
    senses: null,
    noticed: false,
    panic: 0,
    scare: null,
    sinceHurt: Infinity,
    nextThink: r() * THINK,
    log: [],
  }
}

export const selfOf = (w: Wild, territory: number): Self => ({
  x: w.x,
  z: w.z,
  genes: w.genes,
  noticed: w.noticed,
  panic: w.panic,
  sinceHurt: w.sinceHurt,
  home: w.home,
  territory,
  hp: w.hp,
})

/** asks the brain; on a change of mind logs it and resets the body's errand; whether it changed */
export function think(w: Wild, senses: Senses, brain: Brain, now: number): boolean {
  w.senses = senses
  w.noticed = senses.noticed
  const d = brain.decide({ senses, temperament: w.genes.temperament, current: w.intent, inFor: w.since })
  w.decision = d
  if (d.intent === w.intent) return false
  w.log.push({ t: now, from: w.intent, to: d.intent, reason: d.reason })
  if (w.log.length > LOG) w.log.shift()
  w.intent = d.intent
  w.since = 0
  w.goal = null
  w.pause = 0
  return true
}
```

- [ ] **Step 4: Write `population.ts`**

```ts
// PROTOTYPE — piñatas appear in a ring round the gardener, by each kind's habitats, and go once far behind
// (docs/pinata-logic-and-behaviour.md, decision 13). At most `cap` at once: 10–15 near you on a phone.
import type { MoveWorld, Point } from './body.ts'
import type { Habitat, Kind } from './kinds.ts'
import { type Rng, between } from './rng.ts'
import { type Wild, newWild } from './wild.ts'

export interface Ground extends MoveWorld {
  /** the habitat at a point, or null where nothing lives (paths, plazas) */
  habitat(x: number, z: number): Habitat | null
}

export interface PopulationOptions {
  kinds: Kind[]
  cap: number
  /** the ring they appear in (m from the gardener) */
  near: number
  far: number
  /** past this they go (m) */
  gone: number
}

export const RING = { near: 25, far: 70, gone: 110 }

function pickKind(kinds: Kind[], h: Habitat, r: Rng): Kind | null {
  const total = kinds.reduce((a, k) => a + (k.habitats[h] ?? 0), 0)
  if (total <= 0) return null
  let x = r() * total
  for (const k of kinds) {
    x -= k.habitats[h] ?? 0
    if (x < 0) return k
  }
  return null
}

export class Population {
  readonly wilds: Wild[] = []
  readonly opts: PopulationOptions
  readonly r: Rng
  nextId = 1

  constructor(opts: PopulationOptions, r: Rng) {
    this.opts = opts
    this.r = r
  }

  add(kind: Kind, at: Point, home: Point = at): Wild {
    const w = newWild(this.nextId++, kind, at, home, this.r)
    this.wilds.push(w)
    return w
  }

  /** drops the ones too far off, then tries once to place a group in the ring round (cx, cz); whether anything changed */
  update(cx: number, cz: number, g: Ground): boolean {
    const { cap, near, far, gone, kinds } = this.opts
    let changed = false
    for (let i = this.wilds.length - 1; i >= 0; i--) {
      const w = this.wilds[i]!
      if (Math.hypot(w.x - cx, w.z - cz) > gone) {
        this.wilds.splice(i, 1)
        changed = true
      }
    }
    const room = cap - this.wilds.length
    if (room <= 0) return changed
    const a = this.r() * Math.PI * 2
    const d = near + this.r() * (far - near)
    const spot = { x: cx + Math.cos(a) * d, z: cz + Math.sin(a) * d }
    if (!g.walkable(spot.x, spot.z)) return changed
    const h = g.habitat(spot.x, spot.z)
    const kind = h === null ? null : pickKind(kinds, h, this.r)
    if (!kind) return changed
    const n = Math.min(room, between(this.r, kind.group[0], kind.group[1]))
    for (let i = 0; i < n; i++) {
      for (let tries = 0; tries < 6; tries++) {
        const p = { x: spot.x + (this.r() * 2 - 1) * 3, z: spot.z + (this.r() * 2 - 1) * 3 }
        if (!g.walkable(p.x, p.z)) continue
        this.add(kind, p, spot)
        changed = true
        break
      }
    }
    return changed
  }
}
```

- [ ] **Step 5: Write `sim.ts`**

```ts
// PROTOTYPE — the park's wild piñatas as one simulation, with no three.js or React in it (so node --test runs it): each
// frame the gardener's position comes in, piñatas appear and go round them, alarms spread, each piñata senses and thinks
// a few times a second (its Perception and Brain, both swappable), and its body moves every frame. Fauna.tsx draws it.
import { type Order, stepBody } from './body.ts'
import type { Brain } from './brain.ts'
import { type Alarm, heed, prune, raise } from './herd.ts'
import { KINDS, type Kind } from './kinds.ts'
import { type Ground, Population, RING } from './population.ts'
import { type Rng, rng } from './rng.ts'
import type { Gardener, Held, Perception } from './senses.ts'
import { THINK, type Wild, selfOf, think } from './wild.ts'

export interface SimOptions {
  ground: Ground
  kinds: Kind[]
  cap: number
  seed: number
  brain: Brain
  perception: Perception
}

/** s between tries at placing a group */
export const SPAWN_EVERY = 0.5
/** how close it stops to the gardener: confronting, to food held out, and otherwise (m) */
export const KEEP = { confront: 1.1, food: 1.2, look: 3 }

export class FaunaSim {
  readonly population: Population
  readonly ground: Ground
  readonly r: Rng
  brain: Brain
  perception: Perception
  alarms: Alarm[] = []
  /** s since it started */
  now = 0
  /** what the gardener holds (set from the debug panel until feeding and fighting exist) */
  held: Held = 'nothing'
  readonly gardener: Gardener = { x: 0, z: 0, vx: 0, vz: 0, held: 'nothing' }
  /** bumps whenever piñatas appear or go, so the view knows to redraw its list */
  version = 0
  last: { x: number; z: number } | null = null
  sinceSpawn = SPAWN_EVERY

  constructor(o: SimOptions) {
    this.ground = o.ground
    this.r = rng(o.seed)
    this.brain = o.brain
    this.perception = o.perception
    this.population = new Population({ kinds: o.kinds, cap: o.cap, ...RING }, this.r)
  }

  get wilds(): readonly Wild[] {
    return this.population.wilds
  }

  tick(dt: number, gx: number, gz: number) {
    if (dt <= 0) return
    this.now += dt
    const g = this.gardener
    if (this.last) {
      // the gardener's velocity, smoothed over a few frames
      const k = Math.min(1, dt * 8)
      g.vx += ((gx - this.last.x) / dt - g.vx) * k
      g.vz += ((gz - this.last.z) / dt - g.vz) * k
    }
    this.last = { x: gx, z: gz }
    g.x = gx
    g.z = gz
    g.held = this.held
    if ((this.sinceSpawn += dt) >= SPAWN_EVERY) {
      this.sinceSpawn = 0
      if (this.population.update(gx, gz, this.ground)) this.version++
    }
    this.alarms = prune(this.alarms, this.now)
    for (const w of this.population.wilds) {
      const kind = KINDS[w.kind]
      w.since += dt
      w.sinceHurt += dt
      const heard = heed(w, this.alarms, this.now, dt)
      w.panic = heard.panic
      if (heard.from) w.scare = heard.from
      if (this.now >= w.nextThink) {
        w.nextThink = this.now + THINK
        const senses = this.perception.sense(selfOf(w, kind.territory), g)
        if (think(w, senses, this.brain, this.now) && w.intent === 'flee') this.alarms.push(raise(w, this.now))
      }
      stepBody(w, this.orderFor(w, kind), this.ground, dt, this.r)
    }
  }

  orderFor(w: Wild, kind: Kind): Order {
    const g = this.gardener
    // it reacts to the gardener once it has noticed them or been hurt; to the alarm's source otherwise
    const from = w.noticed || w.sinceHurt < 10 || !w.scare ? { x: g.x, z: g.z } : w.scare
    const run = w.genes.body.speed
    const keep = w.intent === 'confront' ? KEEP.confront : this.held === 'food' ? KEEP.food : KEEP.look
    return { intent: w.intent, from, home: w.home, walk: run * kind.walkShare, run, keep, safe: (w.senses?.range ?? 20) * 1.3 }
  }

  /** as if the gardener had just hit it (the panel's button, until fighting exists): it thinks at once */
  startle(id: number) {
    const w = this.population.wilds.find((x) => x.id === id)
    if (!w) return
    w.sinceHurt = 0
    w.nextThink = this.now
  }

  /** a different brain for every piñata, from their next thought (straight away) */
  setBrain(b: Brain) {
    this.brain = b
    for (const w of this.population.wilds) w.nextThink = this.now
  }
}
```

- [ ] **Step 6: Run the tests and see them pass**

Run: `pnpm test:fauna`
Expected: `ℹ pass 38`, `ℹ fail 0`.

- [ ] **Step 7: Type-check the pure modules**

Run: `node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep fauna/`
Expected: no output.

- [ ] **Step 8: Commit**

```bash
git add src/pinata/prototype/fauna/wild.ts src/pinata/prototype/fauna/population.ts src/pinata/prototype/fauna/sim.ts src/pinata/prototype/fauna/sim.test.ts
git commit -m "Fauna: the simulation — piñatas appear in a ring round the gardener by habitat (capped) and go when far, think five times a second through the swappable Perception and Brain, log each change of mind with its reason, spread alarms, and move every frame; tested headless: a conejo outruns a charging gardener, a startled conejo's herd flees unseen, a gallo meets an intruder at 1.1 m, the brain switches live

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: The models

**Files:**
- Modify: `src/pinata/prototype/venado/VenadoStage.tsx` (add `VenadoPinata` just above
  `/** the fox keeps its own (the colibrí's) silhouette flaps */`)
- Create: `src/pinata/prototype/fauna/models.tsx`

**Interfaces:**
- Consumes: `ConejoPinata` (`conejo/ConejoStage.tsx`), `GalloPinata` (`gallo/GalloStage.tsx`), `AnimControls`
  (`paper/AnimPanel`), `KindKey`, `Sex` (Task 2).
- Produces: `VenadoPinata({ sex, at, yaw, cam, anim, flaps, mesh })`; `WildModel({ kind, sex, anim })`.

The conejo and the gallo already export a scene-piece component, the one `jardin/species.tsx` uses. The venado has only
its stage, so this task adds the same kind of component. Every name it uses (`ViewConfig`, `VIEWS`, `PAPER`, `RELIEF`,
`FOX_STRIPS`, `VenadoBody`, `VenadoSex`, `VenadoMesh`, `V3`, `AnimControls`, `useMemo`) is already in scope in
`VenadoStage.tsx`. `VenadoSex` is `'hembra' | 'macho'` (`venado/venado.ts`), the same as `Sex`.

- [ ] **Step 1: Add `VenadoPinata` to `VenadoStage.tsx`**, right above the `FOX_OUTLINE` comment:

```tsx
/** the venado as a piece of a bigger scene (the park's wild piñatas): no page, no panel, its clip driven by `anim` */
export function VenadoPinata({ sex, at, yaw, cam, anim, flaps, mesh }: { sex: VenadoSex; at: V3; yaw: number; cam: V3; anim: AnimControls; flaps: boolean; mesh: VenadoMesh }) {
  const cfg = useMemo<ViewConfig>(() => ({ ...VIEWS.threequarter, cam, venado: { pos: at, yaw }, headYaw: 0 }), [at, yaw, cam])
  const tileLook = useMemo(() => ({ ...PAPER, ...RELIEF }), [])
  return <VenadoBody cfg={cfg} sex={sex} freeze={false} paper="relief" flaps={flaps} mesh={mesh} wire={false} look={FOX_STRIPS} tileLook={tileLook} anim={anim} />
}
```

- [ ] **Step 2: Write `models.tsx`**

```tsx
// PROTOTYPE — each wild kind's model, drawn as the jardín's visitors draw theirs (jardin/species.tsx): the stage's piñata
// component at the origin with the simplified mesh, its clip driven through `anim`.
import type { AnimControls } from '../paper/AnimPanel'
import { ConejoPinata } from '../conejo/ConejoStage'
import { GalloPinata } from '../gallo/GalloStage'
import { VenadoPinata } from '../venado/VenadoStage'
import type { KindKey, Sex } from './kinds.ts'

const O: [number, number, number] = [0, 0, 0]
const EYE: [number, number, number] = [6, 5, 9]

export function WildModel({ kind, sex, anim }: { kind: KindKey; sex: Sex; anim: AnimControls }) {
  switch (kind) {
    case 'conejo':
      return <ConejoPinata at={O} yaw={0} cam={EYE} anim={anim} flaps mesh="simple" />
    case 'gallo':
      return <GalloPinata at={O} yaw={0} cam={EYE} anim={anim} flaps mesh="simple" />
    case 'venado':
      return <VenadoPinata sex={sex} at={O} yaw={0} cam={EYE} anim={anim} flaps mesh="simple" />
  }
}
```

- [ ] **Step 3: Type-check**

Run: `node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep -E "fauna/|VenadoStage"`
Expected: no output.

- [ ] **Step 4: Commit**

```bash
git add src/pinata/prototype/venado/VenadoStage.tsx src/pinata/prototype/fauna/models.tsx
git commit -m "Fauna: each wild kind's model (the stages' piñata components, simplified mesh); the venado gains VenadoPinata, the scene piece the conejo and gallo already have

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: The view and the debug panel

**Files:**
- Create: `src/pinata/prototype/fauna/Fauna.tsx`, `src/pinata/prototype/fauna/FaunaPanel.tsx`,
  `src/pinata/prototype/fauna/Fauna.module.css`, and its generated `Fauna.module.css.d.ts`

**Interfaces:**
- Consumes: `FaunaSim` (Task 6), `WildModel` (Task 7), `KINDS` (Task 2), `INTENTS`, `BrainKey`, `Intent` (Task 3),
  `BRAINS` (Task 3), `Held` (Task 2), `TEMPERAMENT`, `BODY` (Task 1), `Wild` (Task 6).
- Produces: `INTENT_ICON: Record<Intent, string>`,
  `Fauna({ sim, gardener: { pos: THREE.Vector3 }, ground: (x, z) => number, selected: number | null, onSelect: (id) => void, labels: boolean })`,
  `FaunaPanel({ sim, selected, onSelect: (id | null) => void, labels, onLabels })`.

Each view positions itself from its `Wild` in its own `useFrame`, so React re-renders only when the population changes
(`sim.version`). The panel sits top right, where nothing else is: the park's hud is top left, the day panel bottom left
and the perf panel bottom right.

- [ ] **Step 1: Write `Fauna.tsx`**

```tsx
// PROTOTYPE — the park's wild piñatas drawn (docs/pinata-logic-and-behaviour.md): the simulation (sim.ts) runs in
// useFrame on the gardener's position; each piñata is its kind's model (models.tsx) set on the ground where its body
// is, playing its body state's clip. Tapping one selects it for the debug panel (FaunaPanel.tsx); a label over each
// shows what it's doing.
import { useMemo, useRef, useState } from 'react'
import { type ThreeEvent, useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import type * as THREE from 'three'
import type { AnimControls } from '../paper/AnimPanel'
import type { Intent } from './brain.ts'
import { KINDS } from './kinds.ts'
import { WildModel } from './models'
import type { FaunaSim } from './sim.ts'
import type { Wild } from './wild.ts'
import s from './Fauna.module.css'

export const INTENT_ICON: Record<Intent, string> = { wander: '🚶', graze: '🌿', watch: '👀', approach: '💗', flee: '💨', confront: '💢' }

export function Fauna({
  sim,
  gardener,
  ground,
  selected,
  onSelect,
  labels,
}: {
  sim: FaunaSim
  gardener: { pos: THREE.Vector3 }
  /** the ground's height where a piñata stands */
  ground: (x: number, z: number) => number
  selected: number | null
  onSelect: (id: number) => void
  labels: boolean
}) {
  const [, setVersion] = useState(0)
  useFrame((_, raw) => {
    const v = sim.version
    sim.tick(Math.min(raw, 0.1), gardener.pos.x, gardener.pos.z)
    if (sim.version !== v) setVersion(sim.version)
  })
  return (
    <group userData={{ perf: 'piñatas' }}>
      {sim.wilds.map((w) => (
        <WildView key={w.id} wild={w} ground={ground} selected={w.id === selected} onSelect={onSelect} label={labels} />
      ))}
    </group>
  )
}

function WildView({ wild, ground, selected, onSelect, label }: { wild: Wild; ground: (x: number, z: number) => number; selected: boolean; onSelect: (id: number) => void; label: boolean }) {
  const kind = KINDS[wild.kind]
  const group = useRef<THREE.Group>(null)
  const tag = useRef<HTMLSpanElement>(null)
  const anim = useMemo<AnimControls>(() => ({ playing: true, speed: 1, time: Math.random() * 5, clip: kind.clips.idle, values: {}, stats: { triangles: 0, calls: 0 }, wire: false }), [kind])
  useFrame(() => {
    const g = group.current
    if (!g) return
    g.position.set(wild.x, ground(wild.x, wild.z), wild.z)
    g.rotation.y = wild.yaw
    anim.clip = kind.clips[wild.state]
    anim.speed = wild.state === 'run' ? kind.runClipSpeed : 1
    if (tag.current) tag.current.textContent = `${INTENT_ICON[wild.intent]} ${wild.intent}`
  })
  const pick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    onSelect(wild.id)
  }
  return (
    <group ref={group} onClick={pick}>
      <group scale={kind.scale}>
        <WildModel kind={wild.kind} sex={wild.sex} anim={anim} />
      </group>
      {(label || selected) && (
        <Html position={[0, kind.labelAt, 0]} center zIndexRange={[5, 0]}>
          <span ref={tag} className={selected ? s.tagOn : s.tag} />
        </Html>
      )}
    </group>
  )
}
```

- [ ] **Step 2: Write `FaunaPanel.tsx`**

```tsx
// PROTOTYPE — the wild piñatas' debug panel, top right (docs/pinata-logic-and-behaviour.md, decision 1): the brain in use
// (switched live), what the gardener holds (until feeding and fighting exist), the piñatas near you, and for the one
// selected (tap it, or pick it here) its genes, what it senses, each intent's score, and the log of its changes of mind
// with the reason for each. Redrawn four times a second from the simulation.
import { useEffect, useState } from 'react'
import { type BrainKey, INTENTS } from './brain.ts'
import { BRAINS } from './brains.ts'
import { INTENT_ICON } from './Fauna'
import { KINDS } from './kinds.ts'
import type { Held } from './senses.ts'
import type { FaunaSim } from './sim.ts'
import { BODY, TEMPERAMENT } from './stats.ts'
import type { Wild } from './wild.ts'
import s from './Fauna.module.css'

const HELD: Held[] = ['nothing', 'food', 'bat']

export function FaunaPanel({ sim, selected, onSelect, labels, onLabels }: { sim: FaunaSim; selected: number | null; onSelect: (id: number | null) => void; labels: boolean; onLabels: (on: boolean) => void }) {
  const [, redraw] = useState(0)
  useEffect(() => {
    const id = setInterval(() => redraw((n) => n + 1), 250)
    return () => clearInterval(id)
  }, [])
  const [open, setOpen] = useState(true)
  const g = sim.gardener
  const w = sim.wilds.find((x) => x.id === selected) ?? null
  return (
    <aside className={s.panel}>
      <header className={s.head}>
        <strong>Piñatas · {sim.wilds.length}</strong>
        <button type="button" onClick={() => setOpen((o) => !o)} aria-label={open ? 'Collapse' : 'Expand'}>
          {open ? '–' : '+'}
        </button>
      </header>
      {open && (
        <>
          <div className={s.controls}>
            <label>
              Brain{' '}
              <select value={sim.brain.key} onChange={(e) => sim.setBrain(BRAINS[e.target.value as BrainKey])}>
                {Object.keys(BRAINS).map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label>
              Holding{' '}
              <select value={sim.held} onChange={(e) => (sim.held = e.target.value as Held)}>
                {HELD.map((h) => (
                  <option key={h}>{h}</option>
                ))}
              </select>
            </label>
            <label>
              <input type="checkbox" checked={labels} onChange={(e) => onLabels(e.target.checked)} /> Labels
            </label>
          </div>
          <ul className={s.list}>
            {sim.wilds.map((x) => (
              <li key={x.id}>
                <button type="button" className={x.id === selected ? s.on : undefined} onClick={() => onSelect(x.id === selected ? null : x.id)}>
                  {KINDS[x.kind].icon} #{x.id} {INTENT_ICON[x.intent]} {x.intent} · {Math.hypot(x.x - g.x, x.z - g.z).toFixed(0)} m
                </button>
              </li>
            ))}
          </ul>
          {w && <Details w={w} sim={sim} />}
        </>
      )}
    </aside>
  )
}

function Bar({ label, value, max = 1, best = false }: { label: string; value: number; max?: number; best?: boolean }) {
  return (
    <div className={best ? s.barBest : s.bar}>
      <span>{label}</span>
      <meter min={0} max={max} value={value} />
      <span>{value.toFixed(2)}</span>
    </div>
  )
}

function Details({ w, sim }: { w: Wild; sim: FaunaSim }) {
  const kind = KINDS[w.kind]
  const sn = w.senses
  const scores = w.decision?.scores ?? null
  const top = scores ? Math.max(1, ...INTENTS.map((i) => scores[i])) : 1
  return (
    <section className={s.details}>
      <h3>
        {kind.icon} {kind.name} #{w.id} · {w.sex} · {kind.type}
      </h3>
      <p>
        {INTENT_ICON[w.intent]} <b>{w.intent}</b> for {w.since.toFixed(1)} s · body {w.state} · {w.decision?.reason}
      </p>
      <button type="button" onClick={() => sim.startle(w.id)}>
        Startle (as if hit)
      </button>
      <h4>Temperament</h4>
      {TEMPERAMENT.map((k) => (
        <Bar key={k} label={k} value={w.genes.temperament[k]} />
      ))}
      <h4>Body</h4>
      <p className={s.mono}>{BODY.map((k) => `${k} ${w.genes.body[k].toFixed(1)}`).join(' · ')}</p>
      <h4>Senses</h4>
      {sn && (
        <p className={s.mono}>
          dist {sn.dist.toFixed(1)} m · closing {sn.closing.toFixed(1)} m/s · range {sn.range.toFixed(1)} m · {sn.noticed ? 'noticed' : 'unaware'} · panic {sn.panic.toFixed(2)}
          {sn.intruding ? ' · in its territory' : ''}
        </p>
      )}
      <h4>{scores ? 'Scores' : `No scores (${sim.brain.key} brain)`}</h4>
      {scores && INTENTS.map((i) => <Bar key={i} label={`${INTENT_ICON[i]} ${i}`} value={scores[i]} max={top} best={i === w.intent} />)}
      <h4>Changes of mind</h4>
      <ol className={s.log}>
        {w.log
          .slice()
          .reverse()
          .map((t) => (
            <li key={`${t.t}-${t.to}`}>
              {t.t.toFixed(1)} s · {t.from} → <b>{t.to}</b> · {t.reason}
            </li>
          ))}
      </ol>
    </section>
  )
}
```

- [ ] **Step 3: Write `Fauna.module.css`**

```css
/* PROTOTYPE — the wild piñatas' debug panel, top right (the perf panel is bottom right), and their labels. */
.panel {
  position: fixed;
  top: 12px;
  right: 12px;
  z-index: 11;
  display: grid;
  gap: 6px;
  width: min(320px, calc(100vw - 24px));
  max-height: calc(100vh - 230px);
  overflow: auto;
  padding: 9px 11px;
  border-radius: 10px;
  background: rgb(20 16 14 / 0.86);
  backdrop-filter: blur(6px);
  color: #f4efe8;
  font: 500 11px/1.35 ui-monospace, monospace;
}

.head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font: 600 12px system-ui, sans-serif;
}

.head button {
  border: 0;
  background: none;
  color: inherit;
  font-size: 16px;
  cursor: pointer;
}

.controls {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.controls select {
  font: inherit;
}

.list {
  display: grid;
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.list button {
  width: 100%;
  padding: 2px 4px;
  border: 0;
  border-radius: 4px;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.list button:hover,
.on {
  background: rgb(255 255 255 / 0.12) !important;
}

.details {
  display: grid;
  gap: 3px;
  padding-top: 6px;
  border-top: 1px solid rgb(255 255 255 / 0.15);
}

.details h3,
.details h4 {
  margin: 4px 0 0;
  font: 600 12px system-ui, sans-serif;
}

.details h4 {
  font-size: 11px;
  opacity: 0.7;
}

.details p {
  margin: 0;
}

.details button {
  justify-self: start;
  font: inherit;
}

.bar,
.barBest {
  display: grid;
  grid-template-columns: 96px 1fr 34px;
  align-items: center;
  gap: 6px;
}

.barBest {
  color: #ffd27a;
  font-weight: 700;
}

.bar meter,
.barBest meter {
  width: 100%;
}

.mono {
  font-family: ui-monospace, monospace;
}

.log {
  display: grid;
  gap: 2px;
  margin: 0;
  padding-left: 16px;
}

.tag,
.tagOn {
  padding: 1px 6px;
  border-radius: 8px;
  background: rgb(20 16 14 / 0.7);
  color: #f4efe8;
  font: 600 11px system-ui, sans-serif;
  white-space: nowrap;
  pointer-events: none;
}

.tagOn {
  background: #ffd27a;
  color: #20160e;
}
```

- [ ] **Step 4: Generate the class types, then type-check**

Run: `node scripts/css-types.mjs && node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep fauna/`
Expected: no output. `git status --short` shows the new `Fauna.module.css.d.ts`. If other `.d.ts` files changed,
they belong to other sessions: leave them unstaged.

- [ ] **Step 5: Commit**

```bash
git add src/pinata/prototype/fauna/Fauna.tsx src/pinata/prototype/fauna/FaunaPanel.tsx src/pinata/prototype/fauna/Fauna.module.css src/pinata/prototype/fauna/Fauna.module.css.d.ts
git commit -m "Fauna: the wild piñatas drawn (the sim ticked in useFrame, each model on the ground at its body, playing its state's clip, a label of what it's doing) and the debug panel (brain switch, what the gardener holds, the piñatas near, and the selected one's genes, senses, scores and changes of mind; startle as if hit)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: In the park, verified, and the docs

**Files:**
- Modify: `src/routes/prototype.parque.tsx` (search params, header comment)
- Modify: `src/pinata/prototype/parque/Park.tsx` (imports, props, the sim, the view, the panel)
- Modify: `docs/pinata-logic-and-behaviour.md`, `docs/game-vision.md`

**Interfaces:**
- Consumes: `FaunaSim`, `Fauna`, `FaunaPanel`, `BRAINS`, `BrainKey`, `KINDS`, `Habitat`, `allRound`; from the park:
  `world` (the gardener's `World`: `walkable` includes the landmark zones), `plot` (`usePresetPlot()`: `blocked`,
  `field.at`), `ground` (the `GroundMap`: `contains`, `sample(0 paving | 1 dry | 2 tree shade | 3 water, x, z)`),
  `groundAt`, `inField`, `inPlot`, `WATER`, `isPhone`, `gardener`, `bench`.

- [ ] **Step 1: The route.** In `src/routes/prototype.parque.tsx`, add to `validateSearch`'s object, after `look`:

```ts
    fauna: flag,
    brain: z.enum(['utility', 'fsm']).catch('utility'),
```

Pass them through in `Parque()`:

```tsx
  const { flat, map, bench, trees, lod, time, speed, look, fauna, brain } = Route.useSearch()
  return <Park flat={flat ?? (isPhone() ? 'C' : 'B')} map={map} bench={bench} trees={trees} lod={lod} time={time} speed={speed} look={look} fauna={fauna} brain={brain} />
```

Add to the header comment's list of params, after the `?look=` entry: `· ?fauna=1 the wild piñatas (conejos, gallos,
venados) and their debug panel · ?brain=fsm their state-machine brain instead of utility scoring`.

- [ ] **Step 2: Park's imports.** In `src/pinata/prototype/parque/Park.tsx`, with the other `../` imports:

```ts
import type { BrainKey } from '../fauna/brain'
import { BRAINS } from '../fauna/brains'
import { Fauna } from '../fauna/Fauna'
import { FaunaPanel } from '../fauna/FaunaPanel'
import { type Habitat, KINDS } from '../fauna/kinds'
import { allRound } from '../fauna/senses'
import { FaunaSim } from '../fauna/sim'
```

- [ ] **Step 3: Park's props.** Add `fauna = false,` and `brain = 'utility',` to `Park`'s destructured props after
  `look = 'A',`, and to its props type after `look?: LookKey`:

```ts
  /** the wild piñatas and their debug panel */
  fauna?: boolean
  /** how they decide */
  brain?: BrainKey
```

- [ ] **Step 4: The sim.** In `Park`, right after the `world` `useMemo` (the one that builds `GardenerWorld`), add:

```tsx
  // the wild piñatas: they walk where the gardener walks, off the plot's pieces and out of its pond, and appear by habitat
  // (water, woods under the tree shade, meadow elsewhere; nothing on paths or in the plot)
  const sim = useMemo(() => {
    if (!fauna) return null
    const habitat = (x: number, z: number): Habitat | null => {
      if (!ground.contains(x, z) || inField(x, z)) return null
      if (ground.sample(3, x, z) > 0.5) return 'agua'
      if (ground.sample(0, x, z) > 0.5) return null
      return ground.sample(2, x, z) > 0.5 ? 'bosque' : 'pradera'
    }
    const walkable = (x: number, z: number) => world.walkable(x, z) && !plot.blocked(x, z) && !(inPlot(x, z) && plot.field.at(x, z) < WATER + 0.05)
    return new FaunaSim({ ground: { walkable, habitat }, kinds: Object.values(KINDS), cap: isPhone() ? 12 : 15, seed: 1, brain: BRAINS[brain], perception: allRound })
  }, [fauna, brain, ground, world, plot])
  const [picked, setPicked] = useState<number | null>(null)
  const [labels, setLabels] = useState(true)
```

(`inField` is defined a few lines above as a plain function of constants. It isn't a dependency.)

- [ ] **Step 5: The view.** Inside `<Canvas>`, right after the `<group userData={{ perf: 'piñatas' }}>` that holds the
  `<Gardener>`:

```tsx
        {sim && <Fauna sim={sim} gardener={gardener} ground={groundAt} selected={picked} onSelect={setPicked} labels={labels} />}
```

- [ ] **Step 6: The panel.** After `<PerfPanel perf={perf} />`:

```tsx
      {sim && !bench && <FaunaPanel sim={sim} selected={picked} onSelect={setPicked} labels={labels} onLabels={setLabels} />}
```

- [ ] **Step 7: Type-check**

Run: `node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep -E "fauna/|parque/Park.tsx|prototype.parque"`
Expected: no output.

- [ ] **Step 8: See it run.** Start the dev server with `preview_start` `{ name: "dev" }` (port 3003, from
  `.claude/launch.json`). If another session's server already holds 3003, add a configuration on a free port (3005)
  to `.claude/launch.json` and start that. Open `http://localhost:3003/prototype/parque?fauna=1` (or the port you
  started). Then check:
  - `read_console_messages` with `onlyErrors`: none from `fauna/`.
  - Within ~10 s, the panel lists piñatas and they stand on the meadow's ground: not floating, not sunk, not in the
    pond, not on the paths. Check the venado especially, since it has never been placed in a world. If a kind's size
    looks wrong next to the 1.7 m gardener, set its `scale` in `kinds.ts` and note it.
  - WASD toward a group of conejos with shift held: their labels turn to 💨 flee, the others in the group follow, and
    they bound away. Select one: the log shows `→ flee` with a reason.
  - Walk into a gallo's patch: 💢 confront, and it runs to stop about 1 m from you.
  - Stand still 12 m from a venado: 👀 watch.
  - Holding food (in the panel), stand still near conejos: 💗 approach, and they stop about 1.2 m away.
  - Brain → `fsm`: the scores give way to "No scores (fsm brain)", and they still react.
  - Perf panel (P): write down fps, triangles and draw calls with 15 piñatas in view and without (`?fauna=0`). If the
    piñatas push the park past the budget (~300k triangles, ~120 calls), say so in the commit and bring plan 4's
    level-of-detail work forward.
  - `resize_window` `{ preset: "mobile" }` and reload: the panel fits within the screen's width, then
    `{ preset: "desktop" }`.
  - Take a screenshot with a selected piñata's panel open.

- [ ] **Step 9: The docs.** In `docs/pinata-logic-and-behaviour.md`, add at the end of §2, after decision 30:

```markdown
**Built (part 1):** the brain, senses, body, herd alarms and population, with the debug panel, on
`/prototype/parque?fauna=1` (`?brain=fsm` for the state machine); code in `src/pinata/prototype/fauna/`, tests with
`pnpm test:fauna`. Plan: `superpowers/plans/2026-09-29-wild-pinatas-brain.md`.
```

In `docs/game-vision.md` §4's table, change step 4's status cell from `not started` to
`prototyping: wild conejos, gallos and venados that sense and decide ([pinata-logic-and-behaviour.md](pinata-logic-and-behaviour.md)); next: feeding and the card catch`.

- [ ] **Step 10: Commit.** Only this task's hunks. `Park.tsx` has another session's uncommitted changes, so stage
  it from HEAD plus only this task's edits:

```bash
F=src/pinata/prototype/parque/Park.tsx
SCRATCH=$(mktemp -d)
git show HEAD:$F > "$SCRATCH/Park.tsx"
```

Apply Steps 2–6 to `$SCRATCH/Park.tsx` with the same edits. Then:

```bash
git update-index --cacheinfo 100644,$(git hash-object -w "$SCRATCH/Park.tsx"),$F
git diff --cached -- $F
```

The staged diff must show only the fauna lines. Then:

```bash
git add src/routes/prototype.parque.tsx docs/pinata-logic-and-behaviour.md docs/game-vision.md
git commit -m "Parque: wild piñatas (?fauna=1) — conejos, gallos and venados in the meadow round the plot, sensing and deciding, with the debug panel (?brain=fsm); <what was seen in Step 8, and the perf numbers with and without them>

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

If `src/routes/prototype.parque.tsx` also has changes from another session by then, stage it the same way.

- [ ] **Step 11: Hand it to the user** with the full links, and ask how it feels (who flees too early or too late, and
  whether utility or fsm feels better):
  - `http://localhost:3003/prototype/parque?fauna=1`
  - `http://localhost:3003/prototype/parque?fauna=1&brain=fsm`

  Record the verdict in `docs/pinata-logic-and-behaviour.md` and, if they pick a brain, make it the default.

---

## Roadmap: the rest of the first version

Each gets its own plan when it starts, built on this one's interfaces.

1. **This plan:** the brain, senses, body, herd alarms, population and debug panel.
2. **Feeding, trust and the card catch** (decisions 8, 10, 12, 16, 20, 11): food from the garden and the park, each
   kind's favourites, holding food out versus throwing it, trust per individual (saved) and news per kind and area,
   the catch threshold, and a Lotería card in a limited supply that seals the catch. `Held` becomes the real item in
   hand. `Senses` gains the individual's trust, and `score` gains a term for it. The individuals you've dealt with are remembered
   and come back (decision 13): `Population` keeps them when they go and puts them back near their home.
3. **Fighting** (decisions 9, 18, 21–26, 29): the piñata bat, the dodge, hearts, the move library with wind-up, hit
   and recovery (the gallo's peck flurry and spur kick, the buck's charge, the doe's foreleg strike, the conejo's back
   kick), dazed and burst, candy, fainting home, and the gallo crowing for help. `confront` then ends in a move instead
   of stopping at 1.1 m. Territories become objects kept per area of the park (decision 30), in place of this plan's
   `home` plus the kind's radius.
4. **The new clips and cheaper piñatas** (decisions 17, 26): run, attack, hit reaction, dazed and burst for the
   three kinds with the `pinata-animal` skill, one kind at a time; bones posed less often at a distance, and simpler
   meshes. This moves earlier if Task 9's perf numbers call for it. They did (before culling, gardener included: 634k triangles on a desktop, 462k on a phone), so culling came first (60 m and the frustum); re-measure before its level-of-detail half.
5. **The papelería stall and candy** (decision 19): the `pinata-building` and `pinata-human` skills.
