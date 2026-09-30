# Wild piñatas, part 2b-3: levels and raiders. Implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The gardener gains levels, and the garden draws wild piñatas that come for its crops.
- **Experience:** the gardener earns it from harvesting, taming, catching, a visitor moving in, and each resident's happy day. Every level lets one more garden kind come to visit: first the monarca, then the gallo, the cerdo, the tortuga and the ajolote.
- **Wild levels:** each wild piñata gets a level from how far from the garden it lives and from the gardener's level, give or take 3. Each level makes its body stronger and taming it slower. Its level shows on its label, in the panel and on its card.
- **Raiders:** by day, a ripe zanahoria or maíz lies out for the wild conejos or gallos. One comes from up to 60 m to eat it, and while it's there you can feed, tame and catch it like any other.
- **Far areas:** the far areas of the park get a second pouch of seeds.

**Architecture:**
- **Pure (tested with `node --test`):**
  - `mundo/levels.ts`: experience, levels, unlocking, the wild level rule and its live tuning, and the body and trust scales.
  - `mundo/raid.ts`: `Raids.sync` lays one ripe crop out as food on the ground, tagged `raid`; the simulation's piñatas come for it the way they come for thrown food.
  - Additions elsewhere:
    - **Save:** `Partida` keeps `progress` (experience in the meta).
    - **Garden life:** `GardenLife.dawn` says who was happy.
    - **Hands:** `Feeding` reports harvests and catches.
    - **Piñatas:** wild piñatas, remembered ones and cards carry a level; the sim scales trust by level, tells when one turns tame, and smells a raided crop from `RAID_RANGE`.
    - **Pickups:** a second pouch in far areas.
- **The park (`faunaGame.tsx`):**
  - sets each wild piñata's level;
  - gives experience and says each new level;
  - gates the visitors by level;
  - runs the raids.
- **Screens:** the panel shows the levels and the rule's tuning; the labels show "Nv N"; the hands show the gardener's level with a thin bar; cards show their level.

**Tech Stack:** TypeScript 7 (strict), React 19, @react-three/fiber 9, drei, three 0.186, Node 26's test runner, plain CSS modules.

**Spec:** [`docs/pinata-logic-and-behaviour.md`](../../pinata-logic-and-behaviour.md), part 2b, decisions 66, 73, 74, 78 (seeds likelier far off), 80, 82, 84 and 85. Winning a fight's experience (15) is defined but only earned in part 3. It builds on part 2b-2 ([`2026-09-30-wild-pinatas-residents.md`](2026-09-30-wild-pinatas-residents.md)).

**Choices made while planning** (for the user to change):
- The level bar sits over the hands' chip rather than beside the day panel, because `parque/dayPanel.tsx` has another session's uncommitted work.
- "More pouches where the level is higher" is a second pouch in areas of level 3 and up (600 m or more from the garden).
- A wild piñata's level is baked into its genes when it appears: its body grows 10% a level, and the grown body is what a caught card keeps.
- An attracted piñata's card is level 1; the garden kinds' own levels are an open question in the doc.

## Global Constraints

- **Plain CSS modules, never Tailwind.** Each `*.module.css` gets its `.d.ts` from `node scripts/css-types.mjs`. That script writes many other `.d.ts` files too; they're ignored, so stage only this plan's.
- **Pure modules** (everything in `mundo/` and in `fauna/` that isn't `*.tsx`) import their siblings **with the `.ts` extension** and bring types in with `import type`. No `enum`, `namespace` or constructor parameter properties. `.tsx` files import extensionless.
- **File headers** follow the repo: `// PROTOTYPE — …` with plain-prose comments and doc comments on exported names. No new dependencies.
- **Other sessions have uncommitted work in this worktree:** `parque/Park.tsx` (a fog switch), `parque/dayPanel.tsx`, `humano/HumanoStage.tsx`, `humano/humans.ts` and the `gente` files. This plan touches none of them.
  - Stage by explicit path only. Never `git add -A` or `.`, and never `git stash`.
  - Other sessions commit on this branch too.
- **Commit messages** say what was built and what was verified, in plain prose, and end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` (that model name, not another).
- **Checks:**
  - Type-check with `node_modules/.bin/tsc --noEmit -p tsconfig.json`; only this plan's files must be clean.
  - Test with `pnpm test:fauna`: **179 tests before this plan, 195 after.**
- **Links for the user** are whole URLs, e.g. `http://localhost:3003/prototype/parque?fauna=1`.
- **Browser checks** run on `http://127.0.0.1:3003/…`, not `localhost`, so the user's own localhost save isn't touched. The dev handles are `__game`, `__gardener` and `__cielo`.

## File structure

| File | Responsibility |
| --- | --- |
| `mundo/levels.ts` (new) | `XP`, `XpWhy`, `toNext`, `levelOf`, `unlocked`, `WILD` (live tuning), `wildLevel`, `areaLevel`, `bodyScale`, `trustScale`, `Progress` |
| `mundo/partida.ts` (modified, twice) | Task 1: `progress`, with the experience in the meta. Task 2: remembered piñatas keep their level |
| `mundo/dwellers.ts` (modified) | `DawnResult.happy` |
| `mundo/feeding.ts` (modified) | `FeedingGame.xp`, called for a harvest and a catch |
| `fauna/wild.ts`, `fauna/population.ts` (modified) | `Wild.level` (its body grown by it); `Remembered.level`; `PopulationOptions.levelAt` |
| `fauna/sim.ts` (modified, twice) | Task 2: `SimOptions.levelAt`, `onTame`, trust scaled by level, `Caught.level`. Task 3: `RAID_RANGE` for raided crops |
| `fauna/deck.ts` (modified) | `Card.level` (1 when absent) |
| `mundo/raid.ts` (new) | `RAID_TAG`, `RAIDERS`, `RAID_HOURS`, `Raids.sync` |
| `mundo/pickups.ts` (modified) | `RICH`: a second pouch in far areas |
| `parque/faunaGame.tsx` (replaced) | levels in the sim, experience and new levels said, visitors gated, raids run |
| `fauna/FaunaPanel.tsx`, `fauna/Fauna.tsx` (replaced) | the gardener's level and the rule's tuning; "Nv N" on labels and in the list |
| `parque/Hands.tsx`, `Hands.module.css` (+`.d.ts`) (replaced) | the level bar over the chip, the level in the inventory, a card's level |
| `parque/PickupsView.tsx` (replaced) | tagged food (the comedero's, a raided crop's) is not drawn lying about |

---

### Task 1: Levels and experience

**Files:**
- Create: `src/pinata/prototype/mundo/levels.ts`, `src/pinata/prototype/mundo/levels.test.ts`
- Modify (whole file below): `src/pinata/prototype/mundo/partida.ts`, `mundo/partida.test.ts`, `mundo/dwellers.ts`, `mundo/dwellers.test.ts`, `mundo/feeding.ts`, `mundo/feeding.test.ts`

**Interfaces:**
- Produces:
  - `XP = { harvest: 5, tame: 10, happyDay: 5, catch: 25, moveIn: 40, fightWin: 15 }` and `XpWhy`.
  - `toNext(level) = 100 × level`, and `levelOf(xp) → { level, into, need }`.
  - `unlocked(level)`: the first `level` of `ATTRACTS`.
  - `WILD = { perDistance: 300, perGardener: 1, spread: 3 }`, which can be changed live.
  - `wildLevel(dist, gardener, rng)`, `areaLevel(dist)`, `bodyScale(level)` and `trustScale(level)`.
  - `Progress { xp; level; gain(why, times?) → { level, kind } | null }`.
  - `Partida.progress`: the save keeps `meta.xp`, and a reset clears it.
  - `DawnResult.happy`.
  - `FeedingGame.xp?(why)`, called on a successful harvest and catch.

- [ ] **Step 1: Write the failing tests.** Create `mundo/levels.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ATTRACTS } from '../fauna/pinatas.ts'
import { rng } from '../fauna/rng.ts'
import { Progress, WILD, XP, areaLevel, bodyScale, levelOf, toNext, trustScale, unlocked, wildLevel } from './levels.ts'

test('level n needs 100 × n more; a total of experience reads as a level and how far into it', () => {
  assert.deepEqual(levelOf(0), { level: 1, into: 0, need: 100 })
  assert.deepEqual(levelOf(99), { level: 1, into: 99, need: 100 })
  assert.deepEqual(levelOf(100), { level: 2, into: 0, need: 200 })
  assert.deepEqual(levelOf(350), { level: 3, into: 50, need: 300 })
  assert.equal(toNext(4), 400)
  assert.equal(levelOf(-5).level, 1)
})

test('each level lets one more garden kind come, in order, the monarca first and the ajolote last', () => {
  assert.deepEqual(unlocked(1), ['monarca'])
  assert.deepEqual(unlocked(3), ['monarca', 'gallo', 'cerdo'])
  assert.deepEqual(unlocked(9), ATTRACTS)
})

test('experience from deeds; reaching a level says which kind it lets come', () => {
  const p = new Progress()
  assert.equal(p.gain('harvest'), null)
  assert.equal(p.xp, XP.harvest)
  p.xp = 90
  assert.deepEqual(p.gain('tame'), { level: 2, kind: 'gallo' })
  assert.equal(p.gain('happyDay', 3), null)
  assert.equal(p.xp, 100 + 15)
})

test("a wild piñata's level: the gardener's, plus one each 300 m from the garden, give or take up to 3, at least 1", () => {
  const mid = () => 0.5
  assert.equal(wildLevel(0, 1, mid), 1)
  assert.equal(wildLevel(650, 1, mid), 3)
  assert.equal(wildLevel(650, 4, mid), 6)
  assert.equal(wildLevel(0, 1, () => 0), 1)
  assert.equal(wildLevel(1200, 1, () => 0.999), 5 + 3)
  const r = rng(5)
  for (let i = 0; i < 200; i++) {
    const l = wildLevel(900, 2, r)
    assert.ok(l >= 1 && Math.abs(l - 5) <= WILD.spread)
  }
  assert.equal(areaLevel(620), 3)
})

test('the tuning changes the rule live', () => {
  const was = { ...WILD }
  WILD.perDistance = 600
  WILD.perGardener = 2
  assert.equal(wildLevel(650, 5, () => 0.5), 1 + 2 + 1)
  Object.assign(WILD, was)
})

test("a level's body grows a tenth, and its trust per bite shrinks 8%, never under a fifth", () => {
  assert.equal(bodyScale(1), 1)
  assert.ok(Math.abs(bodyScale(4) - 1.3) < 1e-9)
  assert.equal(trustScale(1), 1)
  assert.ok(Math.abs(trustScale(3) - 0.84) < 1e-9)
  assert.equal(trustScale(40), 0.2)
})
```

and replace `mundo/partida.test.ts`, `mundo/dwellers.test.ts` and `mundo/feeding.test.ts` with:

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
  p.progress.xp = 235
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
  assert.equal(q.progress.xp, 235)
  assert.equal(q.progress.level, 2)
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
  p.progress.xp = 50
  await store.set('bag', p.bag)
  await p.reset(store)
  assert.equal(store.data.size, 0)
  assert.deepEqual(p.bag, newBag())
  assert.equal(p.garden, null)
  assert.equal(p.progress.xp, 0)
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

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { KINDS } from '../fauna/kinds.ts'
import { rng } from '../fauna/rng.ts'
import type { Ground } from '../fauna/population.ts'
import { allRound } from '../fauna/senses.ts'
import { FaunaSim } from '../fauna/sim.ts'
import { utilityBrain } from '../fauna/utility.ts'
import type { Remembered } from '../fauna/wild.ts'
import { ARRIVES, CAP, type DawnCtx, GardenLife, LEAVE_DAYS, type Pantry, TRUST_LEFT, VISIT_HOURS, asleepAt, feed, gardenPantry, moveInCard, rivals, sendAway } from './dwellers.ts'
import { GardenPlot } from './garden.ts'
import { type FoodKey, newBag } from './items.ts'

const card = (id: number, kind: 'gallo' | 'conejo' | 'cerdo' | 'venado' | 'monarca' | 'tortuga' = 'gallo', sex: 'macho' | 'hembra' = 'hembra') => ({ id, kind, sex })
/** a pantry holding these foods (each taken once), with blooms and a pond */
const pantry = (foods: FoodKey[] = [], blooms = 0, pond = 0): Pantry & { left: FoodKey[] } => {
  const left = [...foods]
  return { left, blooms, pond, take: (f) => (left.includes(f) ? (left.splice(left.indexOf(f), 1), true) : false) }
}
const ctx = (over: Partial<DawnCtx> = {}): DawnCtx => ({ pantry: pantry(['maiz', 'maiz', 'maiz', 'maiz', 'trebol', 'bellota']), met: () => true, notices: () => false, ...over })

test('cards settle in the garden up to CAP, once each, and fold back out', () => {
  const g = new GardenLife()
  for (let i = 1; i <= CAP; i++) assert.equal(g.settle(card(i)), true)
  assert.equal(g.settle(card(99)), false)
  assert.equal(g.settle(card(3)), false)
  assert.equal(g.fold(3)?.id, 3)
  assert.equal(g.fold(3), null)
  assert.equal(g.settle(card(99)), true)
})

test('rivals: two roosters, two bucks, a cerdo and a conejo; everyone else gets along', () => {
  assert.equal(rivals(card(1, 'gallo', 'macho'), card(2, 'gallo', 'macho')), true)
  assert.equal(rivals(card(1, 'gallo', 'macho'), card(2, 'gallo', 'hembra')), false)
  assert.equal(rivals(card(1, 'venado', 'macho'), card(2, 'venado', 'macho')), true)
  assert.equal(rivals(card(1, 'venado', 'hembra'), card(2, 'venado', 'hembra')), false)
  assert.equal(rivals(card(1, 'cerdo'), card(2, 'conejo')), true)
  assert.equal(rivals(card(1, 'conejo'), card(2, 'conejo', 'macho')), false)
  assert.equal(rivals(card(1, 'monarca'), card(2, 'tortuga')), false)
})

test('a resident eats its first food the garden has; the monarca nectar while something blooms; the pond dwellers while there is water', () => {
  const p = pantry(['zanahoria', 'maiz'])
  assert.equal(feed('conejo', p), true)
  assert.deepEqual(p.left, ['maiz'])
  assert.equal(feed('venado', p), false)
  assert.equal(feed('monarca', pantry([], 1)), true)
  assert.equal(feed('monarca', pantry(['maiz'])), false)
  assert.equal(feed('tortuga', pantry([], 0, 2)), true)
  assert.equal(feed('ajolote', pantry()), false)
})

test('happy with everything; fine on the first day without; unhappy, warned, then gone after LEAVE_DAYS dawns', () => {
  const g = new GardenLife()
  g.settle(card(1, 'gallo'))
  const r = g.residents[0]!
  assert.equal(g.mood(r, true), 'feliz')
  assert.equal(g.mood(r, false), 'bien')
  const a = g.dawn(1, ctx({ met: () => false }))
  assert.deepEqual([a.left.length, a.warned.map((x) => x.id), a.happy.length], [0, [1], 0])
  assert.equal(g.mood(r, false), 'triste')
  assert.equal(g.daysLeft(r), LEAVE_DAYS - 1)
  // a happy dawn clears it, and counts it happy
  assert.deepEqual(g.dawn(2, ctx()).happy.map((x) => x.id), [1])
  assert.equal(r.unhappy, 0)
  g.dawn(3, ctx({ met: () => false }))
  const b = g.dawn(4, ctx({ met: () => false }))
  assert.deepEqual(b.left.map((x) => x.id), [1])
  assert.equal(g.residents.length, 0)
  // the same dawn twice counts once
  assert.deepEqual(g.dawn(4, ctx()).left, [])
})

test('an unfed resident or a rival makes it unhappy', () => {
  const g = new GardenLife()
  g.settle(card(1, 'venado'))
  g.dawn(1, ctx({ pantry: pantry() }))
  assert.equal(g.residents[0]!.fed, false)
  assert.equal(g.residents[0]!.unhappy, 1)
  const h = new GardenLife()
  h.settle(card(1, 'cerdo'))
  h.settle(card(2, 'conejo'))
  h.dawn(1, ctx())
  assert.deepEqual(h.residents.map((r) => r.unhappy), [1, 1])
})

test('one visitor a day at most, of a kind that notices the garden and does not live there; it moves in given its wants, or leaves when its time is up', () => {
  const g = new GardenLife()
  assert.equal(g.dawn(1, ctx()).visit, null)
  let day = 1
  let v = null
  while (!v && day < 40) v = g.dawn(++day, ctx({ notices: (k) => k === 'cerdo' })).visit
  assert.equal(v?.kind, 'cerdo')
  assert.equal(v!.at, day * 24 + ARRIVES)
  assert.equal(g.visiting(v!.at - 1), false)
  assert.equal(g.tick(v!.at - 1, true), null)
  assert.equal(g.visiting(v!.at + 1), true)
  assert.equal(g.tick(v!.at + 1, false), null)
  assert.equal(g.tick(v!.at + 1, true), 'moveIn')
  assert.equal(g.moveIn(card(7, 'cerdo')), true)
  assert.equal(g.visit, null)
  // it lives here now, so it isn't a visitor again
  for (let d = day + 1; d < day + 40; d++) assert.equal(g.dawn(d, ctx({ notices: (k) => k === 'cerdo' })).visit, null)
  const h = new GardenLife()
  let w = null
  for (let d = 1; !w && d < 40; d++) w = h.dawn(d, ctx({ notices: () => true })).visit
  assert.ok(w)
  assert.equal(h.tick(w!.at + VISIT_HOURS, false), 'leave')
  assert.equal(h.visit, null)
})

test('a visit whose time ran out unseen (days skipped) is dropped at the next dawn, which may choose a new visitor', () => {
  const g = new GardenLife()
  g.visit = { kind: 'cerdo', at: 24 * 3 + ARRIVES, until: 24 * 3 + ARRIVES + VISIT_HOURS }
  // still within its day: it stays (and no second visitor)
  assert.equal(g.dawn(3, ctx({ notices: () => true })).visit?.kind, 'cerdo')
  assert.equal(g.visit?.at, 24 * 3 + ARRIVES)
  // two days on, it's long gone, and a dawn chooses afresh
  let v = null
  for (let d = 5; !v && d < 40; d++) v = g.dawn(d, ctx({ notices: () => true })).visit
  assert.ok(v)
  assert.ok(v!.at > 24 * 5)
  // a visit that ends at midnight exactly is dropped too
  const h = new GardenLife()
  h.visit = { kind: 'cerdo', at: 1, until: 24 * 4 }
  h.dawn(4, ctx())
  assert.equal(h.visit, null)
})

test('keepOnly drops the residents whose card is gone and says who', () => {
  const g = new GardenLife()
  for (const i of [1, 2, 3]) g.settle(card(i))
  assert.deepEqual(g.keepOnly(new Set([1, 3, 9])).map((r) => r.id), [2])
  assert.deepEqual(g.residents.map((r) => r.id), [1, 3])
  assert.deepEqual(g.keepOnly(new Set([1, 3])), [])
})

test('a kind not yet unlocked never visits', () => {
  const g = new GardenLife()
  for (let d = 1; d < 40; d++) assert.equal(g.dawn(d, ctx({ notices: () => true, unlocked: () => false })).visit, null)
})

test("the park's garden as a pantry: the comedero's maíz a bite at a time, a ripe crop, food thrown into the plot", () => {
  const meadow: Ground = { walkable: () => true, habitat: () => null }
  const sim = new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 1, brain: utilityBrain, perception: allRound })
  const plot = new GardenPlot({ dry: () => true })
  sim.place('maiz', 0, 0, 2, 'comedero')
  plot.sow('zanahoria', 3, 3, 0)
  sim.place('bellota', 1, 1, 1)
  sim.place('bellota', 50, 50, 1)
  const p = gardenPantry({ sim, plot, now: 48, inPlot: (x, z) => Math.abs(x) < 10 && Math.abs(z) < 10, blooms: 0, pond: 0 })
  assert.equal(p.take('maiz'), true)
  assert.equal(sim.tagged('comedero')?.bites, 1)
  assert.equal(p.take('maiz'), true)
  assert.equal(p.take('maiz'), false)
  assert.equal(p.take('zanahoria'), true)
  assert.equal(plot.crops.length, 0)
  assert.equal(p.take('bellota'), true)
  assert.equal(p.take('bellota'), false)
  assert.equal(sim.groundFood.length, 1)
})

test("the garden's life is saved and comes back; what's odd is dropped", () => {
  const g = new GardenLife()
  g.settle(card(1, 'gallo', 'macho'))
  g.settle(card(2, 'tortuga'))
  g.dawn(3, ctx({ met: (r) => r.id === 1 }))
  g.visit = { kind: 'monarca', at: 81, until: 93 }
  const h = new GardenLife()
  h.load(structuredClone(g.toJSON()))
  assert.deepEqual(h.toJSON(), g.toJSON())
  const k = new GardenLife()
  k.load({ residents: [{ id: 1, kind: 'dragon', sex: 'macho' }, { id: 2, kind: 'gallo', sex: 'x' }, { id: 3, kind: 'cerdo', sex: 'hembra', unhappy: 'x' }], visit: { kind: 'dragon', at: 1, until: 2 }, day: 'x' })
  assert.deepEqual(k.residents.map((r) => [r.id, r.unhappy]), [[3, 0]])
  assert.equal(k.visit, null)
  assert.equal(k.day, -1)
  k.load(null)
  assert.deepEqual(k.residents, [])
})

test('a visitor moving in gets a card of its kind with rolled genes; a resident sent away returns a blank card, and a caught one is wild again', () => {
  const card = moveInCard('monarca', 40, rng(3), 5, { x: 1, z: 2 })
  assert.deepEqual([card.id, card.kind, card.number, card.name, card.caught], [40, 'monarca', 58, 'La Monarca', { day: 5, x: 1, z: 2 }])
  const gallo = moveInCard('gallo', 41, rng(4), 5, { x: 300, z: -20 })
  const deck = [card, gallo]
  const bag = newBag()
  const cards = bag.carta
  const remembered: Remembered[] = []
  sendAway({ id: 40, kind: 'monarca', sex: card.sex, unhappy: 2, fed: false }, { deck, bag, remember: (m) => remembered.push(m) })
  assert.deepEqual(deck.map((c) => c.id), [41])
  assert.equal(bag.carta, cards + 1)
  assert.equal(remembered.length, 0)
  sendAway({ id: 41, kind: 'gallo', sex: gallo.sex, unhappy: 2, fed: false }, { deck, bag, remember: (m) => remembered.push(m) })
  assert.deepEqual(remembered, [{ id: 41, kind: 'gallo', sex: gallo.sex, genes: gallo.genes, trust: TRUST_LEFT, home: { x: 300, z: -20 } }])
  assert.equal(asleepAt(21), true)
  assert.equal(asleepAt(5.5), true)
  assert.equal(asleepAt(12), false)
})
```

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
import { SEEDS, STACK, addItem } from './items.ts'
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

test('E with a blank card in hand throws it at a tame piñata: caught at the release, its card handed on, experience earned', () => {
  let caught = ''
  const earned: string[] = []
  const { f, partida, sim } = game({ onCatch: (c) => void (caught = c.name), xp: (w) => void earned.push(w) })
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
  assert.deepEqual(earned, ['catch'])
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

test('a comedero taken off the plot keeps what maíz was left in it for when it is placed again', () => {
  const { f, partida, sim } = game({ comedero: { x: 1, z: 0 } })
  f.game.pickups.take('tuna:0')
  sim.place('maiz', 1, 0, COMEDERO, 'comedero')
  run(f, 0.05)
  sim.tagged('comedero')!.bites = 3
  run(f, 0.05)
  assert.equal(partida.comedero.left, 3)
  // as the page does when the piece is removed: the plot has none, and its maíz comes off the ground
  f.game.comedero = null
  sim.takeTagged('comedero')
  run(f, 0.2)
  assert.equal(partida.comedero.left, 3)
})

test('a pickup says its name, not its key', () => {
  const { f } = game()
  f.pressE()
  run(f, TIMINGS.pick.grab + 0.05)
  assert.equal(f.said, 'Picked up tuna')
})

test('a full stack of what a crop gives leaves the crop in the ground: nothing is harvested, nothing flies', () => {
  const { f, partida, plot, clock } = withGarden()
  const c = plot.sow('maiz', 11, 10, 8)!
  f.game.gardener.pos.x = 0.5
  clock.now = 8 + 72
  partida.bag.maiz = STACK
  f.pressE()
  assert.equal(f.said, 'The bag is full of those')
  assert.equal(f.game.gardener.act, undefined)
  assert.ok(plot.cropAt(c.tx, c.tz))
  // with room for one, only that one goes in and only it flies
  partida.bag.maiz = STACK - 1
  f.pressE()
  run(f, TIMINGS.pick.grab + 0.05)
  assert.equal(partida.bag.maiz, STACK)
  assert.match(f.said, /^Harvested 1 maíz, /)
  assert.deepEqual(f.flights.map((x) => x.item), ['maiz'])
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

test('E by a ripe crop harvests it at the grab: its food and seeds in the bag, the tile free again, experience earned', () => {
  const { f, partida, plot, clock } = withGarden()
  const earned: string[] = []
  f.game.xp = (w) => void earned.push(w)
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
  assert.deepEqual(earned, ['harvest'])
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

test('E with nothing in hand by a resident plays the pick and folds it back into its card at the grab', () => {
  const folded: number[] = []
  const { f } = game({ residents: { near: () => [{ id: 12, x: 1, z: 0 }], fold: (id) => { folded.push(id); return true } } })
  f.game.pickups.take('tuna:0')
  f.choose(null)
  f.pressE()
  assert.equal(f.game.gardener.act?.clip, 'pick')
  run(f, TIMINGS.pick.grab - 0.05)
  assert.deepEqual(folded, [])
  run(f, 0.1)
  assert.deepEqual(folded, [12])
  assert.equal(f.said, 'Back in the deck')
})

test('if a resident goes off while E is folding, the message is different', () => {
  let called = false
  const { f } = game({ residents: { near: () => [{ id: 15, x: 1, z: 0 }], fold: (id) => { called = true; return false } } })
  f.game.pickups.take('tuna:0')
  f.choose(null)
  f.pressE()
  run(f, TIMINGS.pick.grab + 0.05)
  assert.equal(called, true)
  assert.equal(f.said, 'It went off')
})
```

- [ ] **Step 2: Run them and see them fail.** Run `pnpm test:fauna`. Expected: `ERR_MODULE_NOT_FOUND` for `./levels.ts`, and failures in the partida (no `progress`), dwellers (no `happy`) and feeding (no `xp`) tests.

- [ ] **Step 3: Create `mundo/levels.ts`:**

```ts
// PROTOTYPE — the gardener's level and the wild piñatas' (docs/pinata-logic-and-behaviour.md, decisions 66, 73, 74, 80
// and 84). Experience comes from harvesting, taming, a resident's wants met for a day, catching, a visitor moving in,
// and (part 3) winning a fight; level n needs 100 × n more to reach n + 1. Each level lets one more garden kind be
// attracted, in ATTRACTS' order. A wild piñata's level comes from how far from the garden it lives and the gardener's
// level, give or take a few; each level adds a tenth to its body and takes 8% off the trust a bite gives. The tuning
// (WILD) is changed live from the panel. Pure.
import { ATTRACTS, type PinataKey } from '../fauna/pinatas.ts'
import type { Rng } from '../fauna/rng.ts'

/** experience for each deed (decision 84) */
export const XP = { harvest: 5, tame: 10, happyDay: 5, catch: 25, moveIn: 40, fightWin: 15 } as const
export type XpWhy = keyof typeof XP

/** the experience to go from level n to n + 1 */
export const toNext = (level: number) => 100 * level

/** a total of experience as a level, how far into it, and how much the level needs */
export function levelOf(xp: number): { level: number; into: number; need: number } {
  let level = 1
  let left = Math.max(0, Math.floor(xp))
  while (left >= toNext(level)) left -= toNext(level++)
  return { level, into: left, need: toNext(level) }
}

/** the garden kinds that may be attracted at a level: one more each level (decision 73) */
export const unlocked = (level: number): readonly PinataKey[] => ATTRACTS.slice(0, Math.max(0, level))

/** the wild level rule's tuning (decision 80): metres per level of distance, gardener levels per wild level, and the
 * random give or take */
export const WILD = { perDistance: 300, perGardener: 1, spread: 3 }

/** a wild piñata's level `dist` m from the garden, with the gardener at `gardener`: at least 1 */
export function wildLevel(dist: number, gardener: number, r: Rng): number {
  const base = 1 + Math.floor((gardener - 1) / WILD.perGardener) + Math.floor(dist / WILD.perDistance)
  return Math.max(1, base + Math.round((r() * 2 - 1) * WILD.spread))
}

/** the level of the ground `dist` m from the garden, without the gardener's level or chance (for what lies about) */
export const areaLevel = (dist: number) => 1 + Math.floor(dist / WILD.perDistance)

/** a level's body stats as a factor of level 1's (+10% a level), and its trust per bite (−8% a level, at least a fifth) */
export const bodyScale = (level: number) => 1 + 0.1 * (level - 1)
export const trustScale = (level: number) => Math.max(0.2, 1 - 0.08 * (level - 1))

/** the gardener's experience: gaining it says when a level is reached and which kind it lets come */
export class Progress {
  xp = 0

  get level() {
    return levelOf(this.xp).level
  }

  /** adds a deed's experience; the new level and the kind it unlocks, if a level was reached */
  gain(why: XpWhy, times = 1): { level: number; kind: PinataKey | null } | null {
    const before = this.level
    this.xp += XP[why] * times
    const after = this.level
    if (after === before) return null
    return { level: after, kind: unlocked(after)[after - 1] ?? null }
  }
}
```

- [ ] **Step 4: Replace `mundo/partida.ts`, `mundo/dwellers.ts` and `mundo/feeding.ts`:**

```ts
// PROTOTYPE — the game being played (docs/pinata-logic-and-behaviour.md, decisions 36–45): the gardener's bag, the deck
// of caught piñatas, what each area thinks of them, the remembered piñatas, the day, today's pickups and the garden
// (decision 56: kept raw here, checked and laid down by the page, which knows its ground) — loaded from the Store when
// the park opens and handed to the Saver as they change; the gardener's experience rides in the meta. A new day fades
// the areas, puts the pickups back and clears the food left on the ground.
import { type Card, normalizeDeck, normalizeGenes } from '../fauna/deck.ts'
import { KINDS } from '../fauna/kinds.ts'
import type { FaunaSim } from '../fauna/sim.ts'
import type { Remembered } from '../fauna/wild.ts'
import type { GardenSave } from './garden.ts'
import { Progress } from './levels.ts'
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
  /** the gardener's experience (levels.ts) */
  xp?: number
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
  /** the gardener's experience and level */
  readonly progress = new Progress()

  /** reads the save; a missing or older one leaves a new game */
  async load(store: Store) {
    const meta = (await store.get('meta')) as Partial<Meta> | undefined
    if (!meta || meta.version !== SAVE_VERSION) return
    this.day = num(meta.day) ? Math.max(0, Math.floor(meta.day)) : 0
    this.hours = num(meta.hours) ? ((meta.hours % 24) + 24) % 24 : START_HOURS
    this.progress.xp = num(meta.xp) ? Math.max(0, Math.floor(meta.xp)) : 0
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
    saver.put('meta', { version: SAVE_VERSION, day: this.day, hours: now.hours, nextId: Math.max(this.nextId, now.sim?.population.nextId ?? 1), xp: this.progress.xp } satisfies Meta)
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
    this.progress.xp = 0
  }
}
```

```ts
// PROTOTYPE — the piñatas that live in the garden, and the one that visits (docs/pinata-logic-and-behaviour.md, decisions
// 59, 60, 62–65, 67, 75–77, 81 and 83). A resident is a card sent to the garden (or a visitor that moved in): at most
// CAP live there, more than one of a kind allowed. Each dawn it eats one of its foods from the garden (the comedero's
// maíz, a ripe crop, food thrown down; nectar while something blooms; pond food while there's water), and it's unhappy
// if that failed, if the garden lacks one of its wants, or if a rival lives there; unhappy LEAVE_DAYS dawns running, it
// leaves. At most one visitor comes a day: each garden kind that notices the garden, and doesn't live there, has a
// chance, and the first to take it arrives at ARRIVES and stays VISIT_HOURS; given all its wants meanwhile, it moves in.
// Times are game hours (DayClock.day × 24 + its hours). A resident that leaves goes back to being wild if it was caught
// (remembered in its old area, at trust TRUST_LEFT) and its card turns back into a blank one. Pure: the page says
// what's wanted and met, and provides the food.
import { type Card, newCard } from '../fauna/deck.ts'
import { KINDS, type Sex } from '../fauna/kinds.ts'
import { ATTRACTS, PINATAS, type PinataKey, isPinata, rollPinata } from '../fauna/pinatas.ts'
import type { Rng } from '../fauna/rng.ts'
import type { FaunaSim } from '../fauna/sim.ts'
import type { Remembered } from '../fauna/wild.ts'
import type { GardenPlot } from './garden.ts'
import { type Bag, type FoodKey, addItem } from './items.ts'
import { hash2 } from './pickups.ts'

/** the most piñatas living in the garden (decision 77) */
export const CAP = 8
/** dawns unhappy in a row before a resident leaves (decision 64) */
export const LEAVE_DAYS = 2
/** a visitor's chance each day, per kind that notices the garden; when it comes, and how long it stays (decision 75) */
export const VISIT_CHANCE = 0.5
export const ARRIVES = 9
export const VISIT_HOURS = 12
/** the hours the residents sleep (decision 83) */
export const NIGHT = { from: 20, to: 6 }
/** the trust a caught piñata has when it leaves the garden and goes wild again (decision 64) */
export const TRUST_LEFT = 50

/** whether the residents are asleep at this hour of the day */
export const asleepAt = (hours: number) => hours >= NIGHT.from || hours < NIGHT.to

export interface Resident {
  /** its card's id */
  id: number
  kind: PinataKey
  sex: Sex
  /** dawns in a row it's been unhappy */
  unhappy: number
  /** whether it ate at the last dawn (a new resident starts fed) */
  fed: boolean
}

export interface Visit {
  kind: PinataKey
  /** when it arrives and leaves (game hours) */
  at: number
  until: number
}

export type Mood = 'feliz' | 'bien' | 'triste'

/** two piñatas that can't live together (decision 81): two roosters, two bucks, a cerdo and a conejo */
export function rivals(a: Pick<Resident, 'kind' | 'sex'>, b: Pick<Resident, 'kind' | 'sex'>) {
  if (a.kind === b.kind) return (a.kind === 'gallo' || a.kind === 'venado') && a.sex === 'macho' && b.sex === 'macho'
  return (a.kind === 'cerdo' && b.kind === 'conejo') || (a.kind === 'conejo' && b.kind === 'cerdo')
}

/** where a resident's food comes from */
export interface Pantry {
  /** takes one of this food from the garden, if there is one */
  take: (food: FoodKey) => boolean
  /** cempasúchil in bloom (for nectar), and m² of pond (for pond food) */
  blooms: number
  pond: number
}

/** a resident's food for the day: the first of its foods the garden has (taken), or nectar, or pond food */
export function feed(kind: PinataKey, pantry: Pantry): boolean {
  const eats = PINATAS[kind].eats
  if (eats === 'nectar') return pantry.blooms > 0
  if (eats === 'pond') return pantry.pond > 0
  return eats.some((f) => pantry.take(f))
}

/** the park's garden as a pantry: the comedero's maíz a bite at a time, a ripe crop of that food, food thrown into the
 * plot (`inPlot`) */
export function gardenPantry(o: { sim: FaunaSim; plot: GardenPlot; now: number; inPlot: (x: number, z: number) => boolean; blooms: number; pond: number }): Pantry {
  return {
    take: (food) => (food === 'maiz' && o.sim.biteTagged('comedero')) || o.plot.eatCrop(food, o.now) || o.sim.eatGround(food, o.inPlot),
    blooms: o.blooms,
    pond: o.pond,
  }
}

/** a visitor moving in: its card, with its sex and genes rolled from its kind (`id` the next piñata id) */
export function moveInCard(kind: PinataKey, id: number, r: Rng, day: number, at: { x: number; z: number }): Card {
  const { sex, genes } = rollPinata(kind, r)
  return newCard(id, kind, sex, genes, day, at.x, at.z)
}

/**
 * A resident leaves the garden (unhappy too long): its card leaves the deck and a blank card comes back to the bag,
 * and a wild kind is wild again, remembered at the spot it was caught with trust TRUST_LEFT (`remember`).
 */
export function sendAway(r: Resident, o: { deck: Card[]; bag: Bag; remember: (m: Remembered) => void }) {
  const i = o.deck.findIndex((c) => c.id === r.id)
  if (i < 0) return
  const [card] = o.deck.splice(i, 1)
  addItem(o.bag, 'carta')
  if (card!.kind in KINDS) o.remember({ id: card!.id, kind: card!.kind as keyof typeof KINDS, sex: card!.sex, genes: card!.genes, trust: TRUST_LEFT, home: { x: card!.caught.x, z: card!.caught.z } })
}

export interface DawnCtx {
  pantry: Pantry
  /** whether the garden has everything this resident wants (its layout: pieces, water, ground…) */
  met: (r: Resident) => boolean
  /** whether a garden kind notices the garden (what draws it: a bloom, a comedero, dug soil…) */
  notices: (kind: PinataKey) => boolean
  /** whether a kind may be attracted yet (levels, from part 2b-3; all may until then) */
  unlocked?: (kind: PinataKey) => boolean
}

export interface DawnResult {
  /** those that left, and those that will leave at the next dawn unless things change */
  left: Resident[]
  warned: Resident[]
  /** those that had everything they wanted (experience for each, decision 84) */
  happy: Resident[]
  /** today's visitor, if one is coming */
  visit: Visit | null
}

export class GardenLife {
  residents: Resident[] = []
  visit: Visit | null = null
  /** the last dawn counted */
  day = -1

  has(id: number) {
    return this.residents.some((r) => r.id === id)
  }

  get room() {
    return this.residents.length < CAP
  }

  /** a card sent to the garden: it lives there now (false if it already does, or there's no room) */
  settle(card: { id: number; kind: PinataKey; sex: Sex }) {
    if (this.has(card.id) || !this.room) return false
    this.residents.push({ id: card.id, kind: card.kind, sex: card.sex, unhappy: 0, fed: true })
    return true
  }

  /** a resident folded back into its card (or leaving): it no longer lives there */
  fold(id: number): Resident | null {
    const r = this.residents.find((x) => x.id === id) ?? null
    if (r) this.residents = this.residents.filter((x) => x !== r)
    return r
  }

  /** only the residents whose card is in `ids` live here (a save whose deck lost a card): those dropped */
  keepOnly(ids: ReadonlySet<number>): Resident[] {
    const gone = this.residents.filter((r) => !ids.has(r.id))
    if (gone.length) this.residents = this.residents.filter((r) => ids.has(r.id))
    return gone
  }

  /** whether a rival of this resident lives in the garden */
  rival(r: Resident) {
    return this.residents.some((o) => o !== r && rivals(r, o))
  }

  /** its mood now, given whether the garden has what it wants: happy with nothing missing; fine on its first day
   * without; unhappy once a dawn has passed without */
  mood(r: Resident, met: boolean): Mood {
    if (met && r.fed && !this.rival(r)) return 'feliz'
    return r.unhappy >= 1 ? 'triste' : 'bien'
  }

  /** dawns left before it leaves, while unhappy */
  daysLeft(r: Resident) {
    return LEAVE_DAYS - r.unhappy
  }

  /** a new day: each resident eats and is counted happy or not, those unhappy too long leave, and the day's visitor
   * is chosen (none while one is still here; one whose time ran out, unseen, is gone) */
  dawn(day: number, ctx: DawnCtx): DawnResult {
    const none: DawnResult = { left: [], warned: [], happy: [], visit: null }
    if (day <= this.day) return none
    this.day = day
    for (const r of this.residents) r.fed = feed(r.kind, ctx.pantry)
    for (const r of this.residents) r.unhappy = ctx.met(r) && r.fed && !this.rival(r) ? 0 : r.unhappy + 1
    const happy = this.residents.filter((r) => r.unhappy === 0)
    const left = this.residents.filter((r) => r.unhappy >= LEAVE_DAYS)
    this.residents = this.residents.filter((r) => r.unhappy < LEAVE_DAYS)
    const warned = this.residents.filter((r) => r.unhappy === LEAVE_DAYS - 1)
    if (this.visit && this.visit.until <= day * 24) this.visit = null
    if (!this.visit) {
      const kind = ATTRACTS.find((k, i) => (ctx.unlocked?.(k) ?? true) && ctx.notices(k) && !this.residents.some((r) => r.kind === k) && hash2(day, i + 1) < VISIT_CHANCE)
      if (kind) this.visit = { kind, at: day * 24 + ARRIVES, until: day * 24 + ARRIVES + VISIT_HOURS }
    }
    return { left, warned, happy, visit: this.visit }
  }

  /** whether the visitor is in the garden now */
  visiting(now: number) {
    return !!this.visit && now >= this.visit.at && now < this.visit.until
  }

  /** the visitor's hour: 'moveIn' when it's here and has all it wants (the page makes its card and calls moveIn),
   * 'leave' when its time is up (it's gone), otherwise nothing */
  tick(now: number, allMet: boolean): 'moveIn' | 'leave' | null {
    const v = this.visit
    if (!v || now < v.at) return null
    if (now >= v.until) {
      this.visit = null
      return 'leave'
    }
    return allMet ? 'moveIn' : null
  }

  /** the visitor moves in as this card (false, and it leaves, if there's no room) */
  moveIn(card: { id: number; kind: PinataKey; sex: Sex }) {
    this.visit = null
    return this.settle(card)
  }

  toJSON() {
    return { residents: this.residents.map((r) => ({ ...r })), visit: this.visit && { ...this.visit }, day: this.day }
  }

  /** the garden's life from a save; what's odd is dropped */
  load(raw: unknown) {
    const r = (raw ?? {}) as { residents?: unknown; visit?: unknown; day?: unknown }
    const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
    this.residents = []
    for (const x of Array.isArray(r.residents) ? r.residents : []) {
      if (!x || !num(x.id) || !isPinata(x.kind) || (x.sex !== 'macho' && x.sex !== 'hembra') || this.has(x.id) || !this.room) continue
      this.residents.push({ id: x.id, kind: x.kind, sex: x.sex, unhappy: num(x.unhappy) ? Math.max(0, Math.floor(x.unhappy)) : 0, fed: x.fed !== false })
    }
    const v = r.visit as Partial<Visit> | null | undefined
    this.visit = v && isPinata(v.kind) && num(v.at) && num(v.until) ? { kind: v.kind, at: v.at, until: v.until } : null
    this.day = num(r.day) ? Math.floor(r.day) : -1
  }
}
```

```ts
// PROTOTYPE — the gardener's hands in the park (docs/pinata-logic-and-behaviour.md, decisions 33, 42, 43, 49, 54 and 69):
// what's in the hand, and what the buttons do with it. E does the most useful thing within reach (controls.ts' chooseE):
// throws a blank card at a tame piñata, folds a piñata living in the garden back into its card (with nothing in hand),
// sows the seeds in hand on the garden's free tile ahead, picks up what lies there, harvests a ripe crop, takes the
// comedero's maíz, or shakes a food tree; G throws the food in hand ahead; R, held, holds it out; Q cycles what's in
// the hand. Each plays its hand clip on the gardener (GardenerState.act) and takes effect at its moment in the clip — the
// grab, the release, the planting, the shake's end — with the things flying meanwhile (motion.ts): picked-up food and a
// harvest hopping to the hand, thrown food arcing out, shaken fruit falling from the crown (hidden where it will lie until
// it lands). Pure: the page passes the timings, the gardener, the ground and the garden in, and draws `flights` and what's
// `hidden`.
import { type Card, tryCatch } from '../fauna/deck.ts'
import type { FaunaSim } from '../fauna/sim.ts'
import { TAME } from '../fauna/trust.ts'
import { THROW_DIST, SOW_AHEAD, chooseE, cycleHand, handOf } from './controls.ts'
import { CROPS, CROP_OF, ripe } from './crops.ts'
import type { GardenPlot } from './garden.ts'
import { ITEM_INFO, type ItemKey, STACK, addItem, isFood, isSeed, takeItem } from './items.ts'
import type { XpWhy } from './levels.ts'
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
  /** the piñatas living in the garden and where they are, and folding one back into its card (returns true if folded, false if it went off; none: nothing to fold) */
  residents?: { near: () => readonly { id: number; x: number; z: number }[]; fold: (id: number) => boolean } | null
  /** experience earned by the hands: a harvest, a catch (levels.ts) */
  xp?: (why: XpWhy) => void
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
      residents: this.game.residents?.near() ?? [],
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
          this.game.xp?.('catch')
          this.say(`Caught: ${r.card.name}`)
          this.game.onCatch?.(r.card, { x: w.x, y: this.game.ground(w.x, w.z), z: w.z })
        } else this.say(r.why === 'no-card' ? 'No blank card' : 'It slipped away')
        this.hand = handOf(partida.bag, this.hand)
        this.sync()
      })
    } else if (a.kind === 'fold') {
      const r = this.game.residents!.near().find((x) => x.id === a.id)!
      this.face(r.x, r.z)
      this.act('pick', timings.pick.end, timings.pick.grab, () => {
        const folded = this.game.residents!.fold(a.id)
        this.say(folded ? 'Back in the deck' : 'It went off')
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
      // a full stack of what it gives would lose the crop's yield: the crop stays for later
      if (partida.bag[CROPS[c.kind].food ?? CROPS[c.kind].seed] >= STACK) {
        this.say('The bag is full of those')
        return
      }
      const x = tileCentre(c.tx)
      const z = tileCentre(c.tz)
      this.face(x, z)
      this.act('pick', timings.pick.end, timings.pick.grab, () => {
        const h = garden!.plot.harvest(a.id, garden!.now())
        if (!h) return this.say('Not ripe yet')
        this.game.xp?.('harvest')
        const got = h.food ? addItem(partida.bag, h.food, h.n) : 0
        const seeds = addItem(partida.bag, h.seed, h.seeds)
        const full = got < h.n || seeds < h.seeds ? ' (the bag is full)' : ''
        const seedName = ITEM_INFO[h.seed].name.toLowerCase()
        this.say(h.food ? `Harvested ${got} ${ITEM_INFO[h.food].name.toLowerCase()}, ${seeds} ${seedName}${full}` : `${seeds} ${seedName}${full}`)
        // only what went into the bag flies to the hand
        const went = h.food && got > 0 ? h.food : seeds > 0 ? h.seed : null
        if (went) this.fly(went, hop({ x, y: this.game.ground(x, z), z }, this.handAt()))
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
        this.say(`Picked up ${ITEM_INFO[item].name.toLowerCase()}`)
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
    // the comedero's maíz as the gallos have left it; with the comedero taken off the plot, what is left is kept for when
    // it is placed again
    if (this.game.comedero) {
      const c = this.game.sim.tagged('comedero')
      this.game.partida.comedero.left = c ? c.bites : 0
    }
    // re-raise the offer when the one-shot ends and R is still held
    if (this.rHeld && !this.busy && !!this.hand && isFood(this.hand) && !this.offering) {
      this.offering = true
      this.game.gardener.act = { clip: 'offer', t: 0, dur: null }
    }
    this.sync()
  }
}
```

- [ ] **Step 5: Run the checks.** `pnpm test:fauna` should give `ℹ pass 185`, `ℹ fail 0`. `node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep -E "fauna/|mundo/|parque/|jardin/"` should print nothing.

- [ ] **Step 6: Commit**

```bash
git add src/pinata/prototype/mundo/levels.ts src/pinata/prototype/mundo/levels.test.ts src/pinata/prototype/mundo/partida.ts src/pinata/prototype/mundo/partida.test.ts src/pinata/prototype/mundo/dwellers.ts src/pinata/prototype/mundo/dwellers.test.ts src/pinata/prototype/mundo/feeding.ts src/pinata/prototype/mundo/feeding.test.ts
git commit -m "Mundo: the gardener's levels — experience from harvesting (5), taming (10), a resident's happy day (5), catching (25) and a visitor moving in (40), level n needing 100 × n; each level lets one more garden kind come (the monarca, the gallo, the cerdo, the tortuga, the ajolote); the wild level rule (the gardener's level, one more each 300 m from the garden, give or take 3; tuned live) with bodies 10% stronger and trust 8% slower a level; the experience saved; the hands report harvests and catches, and the new day who was happy

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Wild piñatas with levels

**Files:**
- Create: `src/pinata/prototype/fauna/levels.test.ts`
- Modify (whole file below): `src/pinata/prototype/fauna/wild.ts`, `fauna/population.ts`, `fauna/sim.ts`, `fauna/deck.ts`, `mundo/partida.ts`, `mundo/partida.test.ts`

**Interfaces:**
- Consumes: `bodyScale` and `trustScale` (Task 1).
- Produces:
  - `Wild.level`: `newWild(…, r, level = 1)` grows its body by `bodyScale`.
  - `Remembered.level?`: kept by `rememberOf`, restored by `revive` (1 when absent), and kept by `normalizeRemembered`.
  - `PopulationOptions.levelAt?(home, r)` and `SimOptions.levelAt?`.
  - `FaunaSim.onTame(w)`: called once, when a bite takes it to `TAME`.
  - A bite's trust is multiplied by `trustScale(level)`.
  - `Caught.level`, `Card.level` (`newCard(…, level = 1)`, and `normalizeDeck` defaults to 1).

- [ ] **Step 1: Write the failing tests.** Create `fauna/levels.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { TAME } from './trust.ts'
import { makeCard, normalizeDeck } from './deck.ts'
import { KINDS } from './kinds.ts'
import { type Ground, Population, RING } from './population.ts'
import { rng } from './rng.ts'
import { allRound } from './senses.ts'
import { FaunaSim } from './sim.ts'
import { utilityBrain } from './utility.ts'
import { newWild, rememberOf, revive } from './wild.ts'

const meadow: Ground = { walkable: () => true, habitat: () => 'pradera' }

test("a piñata appears at the level of its home, its body grown a tenth a level", () => {
  const p = new Population({ kinds: [KINDS.conejo], cap: 1, ...RING, levelAt: (home) => (home.x > 100 ? 4 : 1) }, rng(3))
  const near = p.add(KINDS.conejo, { x: 0, z: 0 })
  const far = p.add(KINDS.conejo, { x: 200, z: 0 })
  assert.deepEqual([near.level, far.level], [1, 4])
  const a = newWild(1, KINDS.conejo, { x: 0, z: 0 }, { x: 0, z: 0 }, rng(9))
  const b = newWild(1, KINDS.conejo, { x: 0, z: 0 }, { x: 0, z: 0 }, rng(9), 4)
  assert.ok(Math.abs(b.genes.body.health / a.genes.body.health - 1.3) < 1e-9)
  assert.equal(b.hp, b.genes.body.health)
  assert.deepEqual(b.genes.temperament, a.genes.temperament)
})

test('a remembered piñata comes back at its level', () => {
  const w = newWild(7, KINDS.gallo, { x: 0, z: 0 }, { x: 5, z: 5 }, rng(2), 3)
  w.touched = true
  const m = rememberOf(w)
  assert.equal(m.level, 3)
  assert.equal(revive(m, KINDS.gallo, rng(1)).level, 3)
  assert.equal(revive({ ...m, level: undefined }, KINDS.gallo, rng(1)).level, 1)
})

test('a higher level gives less trust a bite, and turning tame is told once', () => {
  const sim = new FaunaSim({ ground: meadow, kinds: [KINDS.conejo], cap: 0, seed: 1, brain: utilityBrain, perception: allRound })
  const tamed: number[] = []
  sim.onTame = (w) => void tamed.push(w.id)
  const low = sim.population.add(KINDS.conejo, { x: 0, z: 0 })
  const high = sim.population.add(KINDS.conejo, { x: 0, z: 0 })
  high.level = 4
  high.genes = low.genes
  sim.ate(low, 'trebol', false)
  sim.ate(high, 'trebol', false)
  assert.ok(Math.abs(high.trust / low.trust - 0.76) < 0.02, `${high.trust} / ${low.trust}`)
  low.trust = TAME - 0.5
  sim.ate(low, 'trebol', false)
  sim.ate(low, 'trebol', false)
  assert.deepEqual(tamed, [low.id])
})

test('a caught piñata keeps its level on its card; a card from before levels is level 1', () => {
  const card = makeCard({ id: 3, kind: 'venado', sex: 'hembra', level: 5, genes: KINDS.venado.base, x: 0, z: 0 }, 2)
  assert.equal(card.level, 5)
  const [a, b] = normalizeDeck([card, { ...card, id: 4, level: undefined }])
  assert.deepEqual([a!.level, b!.level], [5, 1])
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
import { COMEDERO, KEYS, Partida, SAVE_VERSION, START_HOURS, normalizeRemembered } from './partida.ts'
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
  p.progress.xp = 235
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
  assert.equal(q.progress.xp, 235)
  assert.equal(q.progress.level, 2)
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
  p.progress.xp = 50
  await store.set('bag', p.bag)
  await p.reset(store)
  assert.equal(store.data.size, 0)
  assert.deepEqual(p.bag, newBag())
  assert.equal(p.garden, null)
  assert.equal(p.progress.xp, 0)
})

test('ids never repeat across saves: the next id is past every card and remembered piñata', async () => {
  const store = memoryStore()
  const p = new Partida()
  const sim = new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 1, brain: utilityBrain, perception: allRound, areas: p.areas })
  sim.population.nextId = 12
  p.deck.push({ id: 20, kind: 'gallo', sex: 'macho', level: 1, genes: KINDS.gallo.base, number: 56, name: 'El Gallo', caught: { day: 0, x: 0, z: 0 } })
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

test("a remembered piñata keeps its level; one saved before levels is level 1", () => {
  const genes = KINDS.gallo.base
  const [a, b] = normalizeRemembered([
    { id: 1, kind: 'gallo', sex: 'macho', level: 4, genes, trust: 30, home: { x: 1, z: 2 } },
    { id: 2, kind: 'gallo', sex: 'macho', genes, trust: 30, home: { x: 1, z: 2 } },
  ])
  assert.deepEqual([a!.level, b!.level], [4, 1])
})
```

- [ ] **Step 2: Run them and see them fail.** Run `pnpm test:fauna`. Expected: the new tests fail (`level` undefined, and no `onTame`).

- [ ] **Step 3: Replace `fauna/wild.ts`, `fauna/population.ts`, `fauna/sim.ts`, `fauna/deck.ts` and `mundo/partida.ts`:**

```ts
// PROTOTYPE — one wild piñata: its kind, sex, level and genes, its body (a Mover), what it's doing and why, and the log
// of its changes of mind that the debug panel shows. It thinks a few times a second (THINK), not every frame. Its level
// (decision 74) grows its body a tenth a level, baked into its genes when it appears.
import type { Mover, Point } from './body.ts'
import type { Brain, Decision, Intent } from './brain.ts'
import type { Kind, KindKey, Sex } from './kinds.ts'
import type { Rng } from './rng.ts'
import { bodyScale } from '../mundo/levels.ts'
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
  /** its level (1 and up): harder to tame and to fight the higher it is */
  level: number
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
  /** its trust in the gardener (0–100; 100 is tame, and catchable) */
  trust: number
  /** fed, scared or hit by the gardener: remembered when it goes (decision 44) */
  touched: boolean
  /** s left of the bite it's eating (it stands still, playing its eat clip) */
  eating: number
  /** s until it may take another bite from the hand */
  biteIn: number
  /** just placed: its starting trust comes from its area's reputation on the next tick */
  fresh: boolean
}

/** transitions kept per piñata */
export const LOG = 30
/** s between thoughts */
export const THINK = 0.2

/** what's kept of a piñata the gardener has dealt with, once it's out of sight (decision 44) */
export interface Remembered {
  id: number
  kind: KindKey
  sex: Sex
  /** its level (a save from before levels has none: 1) */
  level?: number
  genes: Genes
  trust: number
  home: Point
}

export const rememberOf = (w: Wild): Remembered => ({ id: w.id, kind: w.kind, sex: w.sex, level: w.level, genes: w.genes, trust: w.trust, home: w.home })

/** a remembered piñata back at its home: the same individual, trust and all */
export function revive(m: Remembered, kind: Kind, r: Rng): Wild {
  const w = newWild(m.id, kind, m.home, m.home, r)
  w.sex = m.sex
  w.level = m.level ?? 1
  w.genes = m.genes
  w.hp = m.genes.body.health
  w.trust = m.trust
  w.touched = true
  w.fresh = false
  return w
}

/** a new wild piñata of `kind` at `level`: its sex and genes rolled, its body grown by its level */
export function newWild(id: number, kind: Kind, at: Point, home: Point, r: Rng, level = 1): Wild {
  const sex = kind.sexes[Math.floor(r() * kind.sexes.length)] ?? 'macho'
  const shift = kind.bySex?.[sex] ?? {}
  const temperament = { ...kind.base.temperament }
  for (const k of TEMPERAMENT) temperament[k] = clamp01(temperament[k] + (shift[k] ?? 0))
  const genes = vary({ temperament, body: kind.base.body }, r)
  for (const k of Object.keys(genes.body) as (keyof Genes['body'])[]) genes.body[k] *= bodyScale(level)
  return {
    id,
    kind: kind.key,
    sex,
    level,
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
    trust: 0,
    touched: false,
    eating: 0,
    biteIn: 0,
    fresh: true,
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
  trust: w.trust,
})

/** asks the brain; on a change of mind logs it and resets the body's errand; whether it changed */
export function think(w: Wild, senses: Senses, brain: Pick<Brain, 'decide'>, now: number): boolean {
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

```ts
// PROTOTYPE — piñatas appear in a ring round the gardener, by each kind's habitats, and go once far behind
// (docs/pinata-logic-and-behaviour.md, decision 13). At most `cap` at once: 10–15 near you on a phone.
import type { MoveWorld, Point } from './body.ts'
import type { Habitat, Kind } from './kinds.ts'
import { type Rng, between } from './rng.ts'
import { type Remembered, type Wild, newWild, rememberOf, revive } from './wild.ts'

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
  /** the level of a piñata appearing with its home here (none: 1) */
  levelAt?: (home: Point, r: Rng) => number
}

export const RING = { near: 25, far: 70, gone: 110 }
/** the most piñatas remembered (the oldest forgotten first) */
export const MEMORY = 60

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
  /** the ones the gardener has dealt with that went out of sight, by id, oldest first */
  readonly memory = new Map<number, Remembered>()
  readonly opts: PopulationOptions
  readonly r: Rng
  nextId = 1

  constructor(opts: PopulationOptions, r: Rng) {
    this.opts = opts
    this.r = r
  }

  add(kind: Kind, at: Point, home: Point = at): Wild {
    const w = newWild(this.nextId++, kind, at, home, this.r, this.opts.levelAt?.(home, this.r) ?? 1)
    this.wilds.push(w)
    return w
  }

  /** keeps a piñata that's going, if the gardener has dealt with it */
  remember(w: Wild) {
    if (!w.touched) return
    this.memory.delete(w.id)
    this.memory.set(w.id, rememberOf(w))
    while (this.memory.size > MEMORY) this.memory.delete(this.memory.keys().next().value!)
  }

  /** remembered piñatas from a save; new ones get ids past theirs */
  restoreMemory(list: readonly Remembered[]) {
    for (const m of list) {
      this.memory.set(m.id, m)
      this.nextId = Math.max(this.nextId, m.id + 1)
    }
  }

  /** drops the ones too far off (remembering those dealt with), puts remembered ones whose home is in the ring back,
   * then tries once to place a new group there; whether anything changed */
  update(cx: number, cz: number, g: Ground): boolean {
    const { cap, near, far, gone, kinds } = this.opts
    let changed = false
    for (let i = this.wilds.length - 1; i >= 0; i--) {
      const w = this.wilds[i]!
      if (Math.hypot(w.x - cx, w.z - cz) > gone) {
        this.remember(w)
        this.wilds.splice(i, 1)
        changed = true
      }
    }
    for (const m of [...this.memory.values()]) {
      if (this.wilds.length >= cap) break
      const d = Math.hypot(m.home.x - cx, m.home.z - cz)
      const kind = kinds.find((k) => k.key === m.kind)
      if (d < near || d > far || !kind || !g.walkable(m.home.x, m.home.z)) continue
      this.memory.delete(m.id)
      this.wilds.push(revive(m, kind, this.r))
      changed = true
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

```ts
// PROTOTYPE — the park's wild piñatas as one simulation, with no three.js or React in it (so node --test runs it): each
// frame the gardener's position comes in, piñatas appear and go round them (the remembered ones back at their homes),
// alarms spread, each piñata senses and thinks a few times a second (its Perception and Brain, both swappable; a tame
// one just follows), eats what it's offered or finds on the ground, and its body moves every frame, bodies easing
// apart where they bump. Fauna.tsx draws it; the page hands it the gardener's bag through `spend`.
import { Areas } from '../mundo/areas.ts'
import { type Soft, separate } from '../mundo/collide.ts'
import type { FoodKey } from '../mundo/items.ts'
import { trustScale } from '../mundo/levels.ts'
import { type Order, type Point, stepBody } from './body.ts'
import type { Brain, Decision } from './brain.ts'
import { appeal } from './diet.ts'
import { type Alarm, heed, prune, raise } from './herd.ts'
import { KINDS, type Kind, type KindKey, type Sex } from './kinds.ts'
import { type Ground, Population, RING } from './population.ts'
import { type Rng, rng } from './rng.ts'
import type { Gardener, Held, Perception, Senses } from './senses.ts'
import type { Genes } from './stats.ts'
import { clamp01 } from './stats.ts'
import { HIT, SCARE, TAME, WITNESS, biteTrust, clampTrust, handTrust } from './trust.ts'
import { THINK, type Wild, selfOf, think } from './wild.ts'

export interface SimOptions {
  ground: Ground
  kinds: Kind[]
  cap: number
  seed: number
  brain: Brain
  perception: Perception
  /** what each area thinks of the gardener (kept by the page, saved with the game) */
  areas?: Areas
  /** the level of a piñata appearing with its home at a point (decision 80; none: 1) */
  levelAt?: (home: Point, r: Rng) => number
}

/** what the gardener has in hand */
export type HandItem = FoodKey | 'bat' | null

/** a food on the ground: thrown there, or the comedero's grain */
export interface GroundFood {
  id: number
  food: FoodKey
  x: number
  z: number
  /** bites left: a thrown food is one, eaten whole; the comedero holds several */
  bites: number
  /** what it is, for the page to find it again ('comedero') */
  tag?: string
}

/** a caught piñata, for its card */
export interface Caught {
  id: number
  kind: KindKey
  sex: Sex
  level: number
  genes: Genes
  x: number
  z: number
}

/** s between tries at placing a group */
export const SPAWN_EVERY = 0.5
/** how close it stops to the gardener: confronting, to food it'll take from the hand, tame, and otherwise (m) */
export const KEEP = { confront: 1.1, food: 1.2, tame: 2, look: 3 }
/** how close it must be to take a bite from the hand, and to eat a food on the ground (m) */
export const BITE_REACH = 1.5
export const EAT_REACH = 0.6
/** s between bites from the hand, and how long a bite takes */
export const BITE_EVERY = 1.5
export const BITE = 1.2
/** how close the gardener must be to throw a card at a tame piñata (m) */
export const CATCH_REACH = 3
/** the gardener's body, for bumping */
export const GARDENER = { r: 0.3, mass: 3 }

/** a tame piñata's mind: it follows the gardener while it can see them, and never flees them */
const tameBrain: Pick<Brain, 'decide'> = {
  decide: ({ senses }): Decision =>
    senses.noticed ? { intent: 'approach', scores: null, reason: 'tame: follows you' } : { intent: 'wander', scores: null, reason: 'tame: lost sight of you' },
}

export class FaunaSim {
  readonly population: Population
  readonly ground: Ground
  readonly r: Rng
  readonly areas: Areas
  brain: Brain
  perception: Perception
  alarms: Alarm[] = []
  /** s since it started */
  now = 0
  /** what the gardener holds; `offering` while they hold it out (R) */
  hand: HandItem = null
  offering = false
  /** food thrown to the ground, still uneaten */
  groundFood: GroundFood[] = []
  nextFood = 1
  /** a piñata just became tame, by a bite (the page gives experience for it) */
  onTame: (w: Wild) => void = () => {}
  /** takes one food from the gardener's bag for a bite from the hand; false if there's none left (the page sets it) */
  spend: (food: FoodKey) => boolean = () => true
  readonly gardener: Gardener = { x: 0, z: 0, vx: 0, vz: 0, held: 'nothing' }
  /** how far the piñatas shoved the gardener this frame (the page moves them by it) */
  readonly push = { x: 0, z: 0 }
  /** bumps whenever piñatas appear or go, so the view knows to redraw its list */
  version = 0
  last: { x: number; z: number } | null = null
  sinceSpawn = SPAWN_EVERY

  constructor(o: SimOptions) {
    this.ground = o.ground
    this.r = rng(o.seed)
    this.brain = o.brain
    this.perception = o.perception
    this.areas = o.areas ?? new Areas()
    this.population = new Population({ kinds: o.kinds, cap: o.cap, ...RING, levelAt: o.levelAt }, this.r)
  }

  get wilds(): readonly Wild[] {
    return this.population.wilds
  }

  /** what the piñata makes of the gardener's hand: food only if it's a food this kind eats */
  heldFor(kind: KindKey): Held {
    if (this.hand === 'bat') return 'bat'
    return this.hand && appeal(kind, this.hand) > 0 ? 'food' : 'nothing'
  }

  /** the food on the ground it wants most: nearest within its range, and how strongly it draws it (0–1) */
  groundFor(w: Wild, range: number): { food: GroundFood | null; pull: number } {
    let best: GroundFood | null = null
    let pull = 0
    for (const f of this.groundFood) {
      if (!appeal(w.kind, f.food)) continue
      const p = clamp01(1 - Math.hypot(f.x - w.x, f.z - w.z) / range)
      if (p > pull) {
        pull = p
        best = f
      }
    }
    return { food: best, pull }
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
    if ((this.sinceSpawn += dt) >= SPAWN_EVERY) {
      this.sinceSpawn = 0
      if (this.population.update(gx, gz, this.ground)) this.version++
    }
    this.alarms = prune(this.alarms, this.now)
    for (const w of this.population.wilds) {
      const kind = KINDS[w.kind]
      if (w.fresh) {
        // a new piñata starts from half of what its area thinks of the gardener
        w.trust = clampTrust(this.areas.get(w.kind, w.home.x, w.home.z) * 0.5)
        w.fresh = false
      }
      w.since += dt
      w.sinceHurt += dt
      w.biteIn -= dt
      const heard = heed(w, this.alarms, this.now, dt)
      w.panic = heard.panic
      if (heard.from) w.scare = heard.from
      if (this.now >= w.nextThink) {
        w.nextThink = this.now + THINK
        g.held = this.heldFor(w.kind)
        const senses: Senses = this.perception.sense(selfOf(w, kind.territory), g)
        senses.ground = this.groundFor(w, senses.range).pull
        const brain = w.trust >= TAME ? tameBrain : this.brain
        if (think(w, senses, brain, this.now) && w.intent === 'flee') {
          // fleeing the gardener it has noticed costs trust, unless a hit (already charged) set it off
          if (w.noticed && w.sinceHurt >= 10) this.scared(w, SCARE)
          this.alarms.push(raise(w, this.now))
        }
      }
      if (w.eating > 0) {
        w.eating -= dt
        w.state = 'eat'
        continue
      }
      stepBody(w, this.orderFor(w, kind), this.ground, dt, this.r)
      this.feed(w)
    }
    this.bump(dt)
  }

  /** eats what's in reach: the food on the ground it's after, or a bite from the gardener's hand (a tame piñata eats nothing: it follows) */
  feed(w: Wild) {
    if (w.intent !== 'approach' || w.trust >= TAME) return
    const g = this.gardener
    const { food } = this.groundFor(w, 1e9)
    if (food && Math.hypot(food.x - w.x, food.z - w.z) < EAT_REACH) {
      // a bite of it: gone with its last one
      if (--food.bites <= 0) this.groundFood = this.groundFood.filter((f) => f !== food)
      this.ate(w, food.food, false)
      return
    }
    const hand = this.hand
    if (!this.offering || !hand || hand === 'bat' || !appeal(w.kind, hand) || w.biteIn > 0) return
    if (w.trust < handTrust(w.genes.temperament) || Math.hypot(g.x - w.x, g.z - w.z) > BITE_REACH) return
    if (!this.spend(hand)) {
      this.hand = null
      return
    }
    w.biteIn = BITE_EVERY
    this.ate(w, hand, true)
  }

  /** a bite eaten: its trust grows (less the higher its level), and so does that of the others of its kind who saw, and its area's reputation, by the witnesses' share */
  ate(w: Wild, food: FoodKey, fromHand: boolean) {
    const a = appeal(w.kind, food)
    if (!a) return
    const gain = biteTrust(w.kind, w.genes.temperament, a, fromHand) * trustScale(w.level)
    const was = w.trust
    w.trust = clampTrust(w.trust + gain)
    if (was < TAME && w.trust >= TAME) this.onTame(w)
    w.touched = true
    w.eating = BITE
    this.witness(w, gain * WITNESS)
    this.areas.add(w.kind, w.home.x, w.home.z, gain * WITNESS)
  }

  /** the gardener frightened or hurt it: it loses `cost` trust, its kind round it see it, its area remembers by the witnesses' share */
  scared(w: Wild, cost: number) {
    w.trust = clampTrust(w.trust - cost)
    w.touched = true
    this.witness(w, -cost * WITNESS)
    this.areas.add(w.kind, w.home.x, w.home.z, -cost * WITNESS)
  }

  /** the others of its kind that can see it take `delta` */
  witness(w: Wild, delta: number) {
    for (const o of this.population.wilds) {
      if (o === w || o.kind !== w.kind) continue
      const sees = o.senses?.range ?? 0
      if (Math.hypot(o.x - w.x, o.z - w.z) < sees) o.trust = clampTrust(o.trust + delta)
    }
  }

  /** the gardener and the piñatas ease apart where they overlap; the gardener's share of it is left in `push` */
  bump(dt: number) {
    const g = this.gardener
    const me: Soft = { x: g.x, z: g.z, ...GARDENER }
    const bodies: (Soft & { w?: Wild })[] = [me]
    for (const w of this.population.wilds) bodies.push({ x: w.x, z: w.z, r: KINDS[w.kind].radius, mass: KINDS[w.kind].mass, w })
    separate(bodies, (x, z) => this.ground.walkable(x, z), dt)
    for (const b of bodies) {
      if (!b.w) continue
      b.w.x = b.x
      b.w.z = b.z
    }
    this.push.x = me.x - g.x
    this.push.z = me.z - g.z
  }

  orderFor(w: Wild, kind: Kind): Order {
    const g = this.gardener
    const run = w.genes.body.speed
    const order = (from: { x: number; z: number }, keep: number): Order => ({
      intent: w.intent,
      from,
      home: w.home,
      walk: run * kind.walkShare,
      run,
      keep,
      safe: (w.senses?.range ?? 20) * 1.3,
    })
    if (w.intent === 'approach') {
      // after the food on the ground if that draws it more than the gardener's hand
      const { food, pull } = this.groundFor(w, w.senses?.range ?? 20)
      const hand = this.heldFor(w.kind) === 'food' && w.noticed ? clamp01(1 - Math.hypot(g.x - w.x, g.z - w.z) / (w.senses?.range ?? 20)) : 0
      if (food && pull >= hand && w.trust < TAME) return order(food, 0.3)
      if (w.trust >= TAME) return { ...order(g, KEEP.tame), hurry: Math.hypot(g.x - w.x, g.z - w.z) > KEEP.tame + 1.5 }
      const takes = this.heldFor(w.kind) === 'food' && w.trust >= handTrust(w.genes.temperament)
      return order(g, takes ? KEEP.food : KEEP.look)
    }
    // it reacts to the gardener once it has noticed them or been hurt; to the alarm's source otherwise
    const from = w.noticed || w.sinceHurt < 10 || !w.scare ? { x: g.x, z: g.z } : w.scare
    return order(from, w.intent === 'confront' ? KEEP.confront : KEEP.look)
  }

  /** a food thrown toward (x, z): it lands at the last walkable point on the way from the gardener (checked every 0.25 m), or nowhere (null) if there's none */
  throwFood(food: FoodKey, x: number, z: number): number | null {
    const g = this.gardener
    const dist = Math.hypot(g.x - x, g.z - z)
    const steps = Math.ceil(dist / 0.25)
    for (let i = 0; i <= steps; i++) {
      const k = steps ? i / steps : 1
      const px = x + (g.x - x) * k
      const pz = z + (g.z - z) * k
      if (!this.ground.walkable(px, pz)) continue
      const id = this.nextFood++
      this.groundFood.push({ id, food, x: px, z: pz, bites: 1 })
      return id
    }
    return null
  }

  /** food set down at (x, z) with `bites` bites and a `tag` (the comedero's grain); its id */
  place(food: FoodKey, x: number, z: number, bites: number, tag?: string): number {
    const id = this.nextFood++
    this.groundFood.push({ id, food, x, z, bites, tag })
    return id
  }

  /** the food with `tag` still on the ground (none: null) */
  tagged(tag: string): GroundFood | null {
    return this.groundFood.find((f) => f.tag === tag) ?? null
  }

  /** one bite off the food with `tag` (gone with its last); false if there's none */
  biteTagged(tag: string): boolean {
    const f = this.tagged(tag)
    if (!f) return false
    if (--f.bites <= 0) this.groundFood = this.groundFood.filter((g) => g !== f)
    return true
  }

  /** eats one untagged `food` lying where `where` says (a resident's food thrown into the garden); false if none */
  eatGround(food: FoodKey, where: (x: number, z: number) => boolean): boolean {
    const f = this.groundFood.find((g) => g.food === food && !g.tag && where(g.x, g.z))
    if (!f) return false
    if (--f.bites <= 0) this.groundFood = this.groundFood.filter((g) => g !== f)
    return true
  }

  /** takes the food with `tag` off the ground; how many bites it had (0 if none) */
  takeTagged(tag: string): number {
    const f = this.tagged(tag)
    if (!f) return 0
    this.groundFood = this.groundFood.filter((g) => g !== f)
    return f.bites
  }

  /** the day's end: uneaten food on the ground is gone */
  clearGround() {
    this.groundFood = []
  }

  /** as if the gardener had just hit it (the panel's button, until fighting exists): it thinks at once */
  startle(id: number) {
    const w = this.population.wilds.find((x) => x.id === id)
    if (!w) return
    w.sinceHurt = 0
    w.nextThink = this.now
    this.scared(w, HIT)
  }

  /** throws a card at a tame piñata in reach: it's caught (gone from the park) and returned for its card; null if
   * it isn't tame or is too far */
  catch(id: number): Caught | null {
    const w = this.population.wilds.find((x) => x.id === id)
    const g = this.gardener
    if (!w || w.trust < TAME || Math.hypot(g.x - w.x, g.z - w.z) > CATCH_REACH) return null
    this.population.wilds.splice(this.population.wilds.indexOf(w), 1)
    this.version++
    return { id: w.id, kind: w.kind, sex: w.sex, level: w.level, genes: w.genes, x: w.x, z: w.z }
  }

  /** a different brain for every piñata, from their next thought (straight away) */
  setBrain(b: Brain) {
    this.brain = b
    for (const w of this.population.wilds) w.nextThink = this.now
  }
}
```

```ts
// PROTOTYPE — the Lotería deck (docs/pinata-logic-and-behaviour.md, decisions 11, 37, 50 and 60): a caught piñata, or
// one that moved into the garden, becomes a card with its kind's number (clear of the traditional deck's 1–54), its
// name in Spanish by sex, and that individual's level, genes and where and when it was caught (or moved in). Catching
// takes a blank card from the bag.
import { type Bag, takeItem } from '../mundo/items.ts'
import type { Sex } from './kinds.ts'
import { PINATAS, type PinataKey, isPinata } from './pinatas.ts'
import type { Caught, FaunaSim } from './sim.ts'
import { BODY, type Genes, TEMPERAMENT } from './stats.ts'

export interface Card {
  id: number
  kind: PinataKey
  sex: Sex
  /** its level when caught (decision 74; a moved-in piñata, and a card from before levels, is 1) */
  level: number
  genes: Genes
  number: number
  name: string
  caught: { day: number; x: number; z: number }
  /** its portrait for the card (an image data URL, rendered from its own model when it was caught) */
  portrait?: string
}

/** each kind's Lotería number */
export const LOTERIA = Object.fromEntries(Object.values(PINATAS).map((p) => [p.key, p.number])) as Record<PinataKey, number>

export const cardName = (kind: PinataKey, sex: Sex) => PINATAS[kind].names[sex]

/** a card for piñata `id` of `kind`, caught (or moved in) on `day` at (x, z), at `level` */
export function newCard(id: number, kind: PinataKey, sex: Sex, genes: Genes, day: number, x: number, z: number, level = 1): Card {
  return { id, kind, sex, level, genes, number: LOTERIA[kind], name: cardName(kind, sex), caught: { day, x, z } }
}

export const makeCard = (c: Caught, day: number): Card => newCard(c.id, c.kind, c.sex, c.genes, day, c.x, c.z, c.level)

export type CatchResult = { ok: true; card: Card } | { ok: false; why: 'no-card' | 'not-ready' }

/** throws a blank card at piñata `id`: caught if it's tame and in reach and the bag has a card */
export function tryCatch(sim: FaunaSim, bag: Bag, deck: Card[], id: number, day: number): CatchResult {
  if (bag.carta < 1) return { ok: false, why: 'no-card' }
  const caught = sim.catch(id)
  if (!caught) return { ok: false, why: 'not-ready' }
  takeItem(bag, 'carta')
  const card = makeCard(caught, day)
  deck.push(card)
  return { ok: true, card }
}

const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v)

/** genes read from a save, or null if any stat is missing */
export function normalizeGenes(raw: unknown): Genes | null {
  const g = raw as { temperament?: Record<string, unknown>; body?: Record<string, unknown> } | null
  if (!g?.temperament || !g.body) return null
  if (!TEMPERAMENT.every((k) => num(g.temperament![k])) || !BODY.every((k) => num(g.body![k]))) return null
  return { temperament: { ...(g.temperament as Genes['temperament']) }, body: { ...(g.body as Genes['body']) } }
}

/** a deck read from a save: cards of unknown kinds or with broken genes dropped */
export function normalizeDeck(raw: unknown): Card[] {
  if (!Array.isArray(raw)) return []
  const out: Card[] = []
  for (const c of raw) {
    if (!c || typeof c !== 'object' || !isPinata(c.kind) || (c.sex !== 'macho' && c.sex !== 'hembra') || !num(c.id)) continue
    const genes = normalizeGenes(c.genes)
    if (!genes) continue
    const caught = c.caught && num(c.caught.day) && num(c.caught.x) && num(c.caught.z) ? { day: c.caught.day, x: c.caught.x, z: c.caught.z } : { day: 0, x: 0, z: 0 }
    const portrait = typeof c.portrait === 'string' && c.portrait.startsWith('data:image/') ? c.portrait : undefined
    const kind = c.kind as PinataKey
    const level = num(c.level) && c.level >= 1 ? Math.floor(c.level) : 1
    out.push({ id: c.id, kind, sex: c.sex, level, genes, number: LOTERIA[kind], name: cardName(kind, c.sex), caught, ...(portrait ? { portrait } : {}) })
  }
  return out
}
```

```ts
// PROTOTYPE — the game being played (docs/pinata-logic-and-behaviour.md, decisions 36–45): the gardener's bag, the deck
// of caught piñatas, what each area thinks of them, the remembered piñatas, the day, today's pickups and the garden
// (decision 56: kept raw here, checked and laid down by the page, which knows its ground) — loaded from the Store when
// the park opens and handed to the Saver as they change; the gardener's experience rides in the meta. A new day fades
// the areas, puts the pickups back and clears the food left on the ground.
import { type Card, normalizeDeck, normalizeGenes } from '../fauna/deck.ts'
import { KINDS } from '../fauna/kinds.ts'
import type { FaunaSim } from '../fauna/sim.ts'
import type { Remembered } from '../fauna/wild.ts'
import type { GardenSave } from './garden.ts'
import { Progress } from './levels.ts'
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
  /** the gardener's experience (levels.ts) */
  xp?: number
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
    const level = num(m.level) && m.level >= 1 ? Math.floor(m.level) : 1
    if (genes) out.push({ id: m.id, kind: m.kind, sex: m.sex, level, genes, trust: Math.max(0, Math.min(100, m.trust)), home: { x: m.home.x, z: m.home.z } })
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
  /** the gardener's experience and level */
  readonly progress = new Progress()

  /** reads the save; a missing or older one leaves a new game */
  async load(store: Store) {
    const meta = (await store.get('meta')) as Partial<Meta> | undefined
    if (!meta || meta.version !== SAVE_VERSION) return
    this.day = num(meta.day) ? Math.max(0, Math.floor(meta.day)) : 0
    this.hours = num(meta.hours) ? ((meta.hours % 24) + 24) % 24 : START_HOURS
    this.progress.xp = num(meta.xp) ? Math.max(0, Math.floor(meta.xp)) : 0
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
    saver.put('meta', { version: SAVE_VERSION, day: this.day, hours: now.hours, nextId: Math.max(this.nextId, now.sim?.population.nextId ?? 1), xp: this.progress.xp } satisfies Meta)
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
    this.progress.xp = 0
  }
}
```

- [ ] **Step 4: Run the checks.** `pnpm test:fauna` should give `ℹ pass 190`, and the tsc grep should print nothing.

- [ ] **Step 5: Commit**

```bash
git add src/pinata/prototype/fauna/levels.test.ts src/pinata/prototype/fauna/wild.ts src/pinata/prototype/fauna/population.ts src/pinata/prototype/fauna/sim.ts src/pinata/prototype/fauna/deck.ts src/pinata/prototype/mundo/partida.ts src/pinata/prototype/mundo/partida.test.ts
git commit -m "Fauna: wild piñatas with levels — each appears at the level of its home (the page's rule), its body grown a tenth a level, a bite's trust 8% less a level; turning tame is told once (for the gardener's experience); remembered piñatas and caught cards keep their level (1 from before levels)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Raiders, and seeds far off

**Files:**
- Create: `src/pinata/prototype/mundo/raid.ts`, `src/pinata/prototype/mundo/raid.test.ts`
- Modify (whole file below): `src/pinata/prototype/fauna/sim.ts`, `mundo/pickups.ts`, `mundo/pickups.test.ts`

**Interfaces:**
- Consumes: `areaLevel` and `WILD` (Task 1); `FaunaSim.place`, `tagged`, `takeTagged` and `groundFood`; `GardenPlot.crops` and `harvest`; `ripe`.
- Produces:
  - `RAID_TAG = 'raid'`, `RAIDERS = { zanahoria: 'conejo', maiz: 'gallo' }`, `RAID_HOURS = { from: 7, to: 19 }`.
  - `Raids.sync(sim, plot, now, hours) → Crop | null`. It returns the crop a wild piñata ate, which is gone from the garden by then.
  - `RAID_RANGE = 60`: `groundFor` smells a raided crop from that far.
  - `RICH = 3`: an area at that level or above has a second pouch (`p<area>:<day>:2`).

- [ ] **Step 1: Write the failing tests.** Create `mundo/raid.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { KINDS } from '../fauna/kinds.ts'
import type { Ground } from '../fauna/population.ts'
import { allRound } from '../fauna/senses.ts'
import { FaunaSim, RAID_RANGE } from '../fauna/sim.ts'
import { utilityBrain } from '../fauna/utility.ts'
import { GardenPlot } from './garden.ts'
import { RAID_TAG, Raids } from './raid.ts'
import { tileCentre } from '../jardin/grid.ts'

const meadow: Ground = { walkable: () => true, habitat: () => null }
const setup = () => {
  const sim = new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 1, brain: utilityBrain, perception: allRound })
  const plot = new GardenPlot({ dry: () => true })
  return { sim, plot, raids: new Raids() }
}
/** 2 game days after 8:00 on day 0: a zanahoria sown at 8 is ripe */
const NOW = 8 + 48
const NOON = 12

test('by day, one ripe crop a wild kind eats lies out as food where it grows; the cempasúchil never does', () => {
  const { sim, plot, raids } = setup()
  plot.sow('cempasuchil', 2, 2, 0)
  const z = plot.sow('zanahoria', 4, 4, 8)!
  plot.sow('maiz', 6, 6, 8)
  assert.equal(raids.sync(sim, plot, 8 + 10, NOON), null)
  assert.equal(sim.groundFood.length, 0)
  raids.sync(sim, plot, NOW, NOON)
  const f = sim.tagged(RAID_TAG)!
  assert.deepEqual([f.food, f.x, f.z, f.bites], ['zanahoria', tileCentre(z.tx), tileCentre(z.tz), 1])
  raids.sync(sim, plot, NOW, NOON)
  assert.equal(sim.groundFood.length, 1)
})

test('eaten by a wild piñata, the crop is gone from the garden and said', () => {
  const { sim, plot, raids } = setup()
  const z = plot.sow('zanahoria', 4, 4, 8)!
  raids.sync(sim, plot, NOW, NOON)
  sim.groundFood = []
  const eaten = raids.sync(sim, plot, NOW, NOON)
  assert.equal(eaten?.id, z.id)
  assert.equal(plot.crops.length, 0)
})

test('taken by the gardener first, or at night, the food goes back', () => {
  const { sim, plot, raids } = setup()
  const z = plot.sow('zanahoria', 4, 4, 8)!
  raids.sync(sim, plot, NOW, NOON)
  assert.equal(raids.sync(sim, plot, NOW, 20), null)
  assert.equal(sim.tagged(RAID_TAG), null)
  raids.sync(sim, plot, NOW, NOON)
  plot.harvest(z.id, NOW)
  assert.equal(raids.sync(sim, plot, NOW, NOON), null)
  assert.equal(sim.groundFood.length, 0)
  assert.equal(raids.exposed, null)
})

test('a crop lying out draws a wild piñata that eats it from RAID_RANGE, farther than it sees', () => {
  const { sim, plot, raids } = setup()
  plot.sow('zanahoria', 10, 10, 8)
  raids.sync(sim, plot, NOW, NOON)
  const w = sim.population.add(KINDS.conejo, { x: 45, z: 0 })
  assert.ok(sim.groundFor(w, 20).pull > 0)
  w.x = RAID_RANGE + 5
  assert.equal(sim.groundFor(w, 20).pull, 0)
  // thrown food as far off isn't
  raids.sync(sim, plot, NOW, 22)
  sim.place('zanahoria', 45, 0, 1)
  w.x = 0
  assert.equal(sim.groundFor(w, 20).pull, 0)
})
```

and replace `mundo/pickups.test.ts` with:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AREA } from './areas.ts'
import { SEEDS } from './items.ts'
import { type PickupWorld, Pickups, RICH, SHAKE } from './pickups.ts'
import { WILD } from './levels.ts'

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

test('a far area (level RICH and up) has a second pouch of seeds; a near one has one', () => {
  const far = (RICH - 1) * WILD.perDistance + AREA
  const at = (x0: number) => new Pickups({ trees: [], bounds: { x0, z0: 0, x1: x0 + AREA, z1: AREA }, lawn: () => false, open: () => true }, 2)
  const pouches = (p: Pickups) => p.near(p.world.bounds.x0 + AREA / 2, AREA / 2, AREA).filter((q) => q.id.startsWith('p'))
  assert.equal(pouches(at(0)).length, 1)
  assert.equal(pouches(at(Math.ceil(far / AREA) * AREA)).length, 2)
})
```

- [ ] **Step 2: Run them and see them fail.** Run `pnpm test:fauna`. Expected: `ERR_MODULE_NOT_FOUND` for `./raid.ts`, and the far-area pouch test fails.

- [ ] **Step 3: Create `mundo/raid.ts`:**

```ts
// PROTOTYPE — wild piñatas come for the garden's ripe crops (docs/pinata-logic-and-behaviour.md, decision 82). By day,
// one ripe crop that a wild kind eats (a zanahoria for the conejos, maíz for the gallos) lies out as food on the ground
// where it grows, tagged RAID_TAG, so a wild piñata that eats it and smells it (within RAID_RANGE, fauna/sim.ts) comes
// for it the way it comes for thrown food — and, while it's there, can be fed, tamed and caught like any other. When
// it's eaten, the crop is gone from the garden; when the gardener or a resident takes the crop first, or night falls,
// the food goes too. One crop at a time. Pure: the page calls `sync` every frame and says what was eaten.
import type { KindKey } from '../fauna/kinds.ts'
import type { FaunaSim } from '../fauna/sim.ts'
import { CROPS, type Crop, type CropKey, ripe } from './crops.ts'
import type { GardenPlot } from './garden.ts'
import { tileCentre } from '../jardin/grid.ts'

/** the tag on a raided crop's food */
export const RAID_TAG = 'raid'
/** the crops wild piñatas come for, and who comes */
export const RAIDERS: Partial<Record<CropKey, KindKey>> = { zanahoria: 'conejo', maiz: 'gallo' }
/** the hours they come (by day) */
export const RAID_HOURS = { from: 7, to: 19 }

export class Raids {
  /** the crop lying out as food, and its food's id */
  exposed: { crop: number; food: number } | null = null

  /**
   * Once a frame at `now` (game hours; `hours` the hour of the day): lays out a ripe crop by day, takes it back when it's
   * gone or at night, and returns the crop a wild piñata ate (it's gone from the garden then), if one did.
   */
  sync(sim: FaunaSim, plot: GardenPlot, now: number, hours: number): Crop | null {
    const day = hours >= RAID_HOURS.from && hours < RAID_HOURS.to
    const e = this.exposed
    if (e) {
      const crop = plot.crops.find((c) => c.id === e.crop)
      const food = sim.groundFood.find((f) => f.id === e.food)
      if (!food) {
        // eaten: the crop goes with it (unless it had gone already)
        this.exposed = null
        if (crop && ripe(crop, now)) {
          plot.harvest(crop.id, now)
          return crop
        }
        return null
      }
      if (crop && ripe(crop, now) && day) return null
      // taken by the gardener or a resident, or night: the food goes back
      sim.takeTagged(RAID_TAG)
      this.exposed = null
    }
    if (!day) return null
    const next = plot.crops.find((c) => RAIDERS[c.kind] && ripe(c, now))
    const food = next && CROPS[next.kind].food
    if (!next || !food) return null
    this.exposed = { crop: next.id, food: sim.place(food, tileCentre(next.tx), tileCentre(next.tz), 1, RAID_TAG) }
    return null
  }
}
```

- [ ] **Step 4: Replace `fauna/sim.ts` and `mundo/pickups.ts`:**

```ts
// PROTOTYPE — the park's wild piñatas as one simulation, with no three.js or React in it (so node --test runs it): each
// frame the gardener's position comes in, piñatas appear and go round them (the remembered ones back at their homes),
// alarms spread, each piñata senses and thinks a few times a second (its Perception and Brain, both swappable; a tame
// one just follows), eats what it's offered or finds on the ground, and its body moves every frame, bodies easing
// apart where they bump. Fauna.tsx draws it; the page hands it the gardener's bag through `spend`.
import { Areas } from '../mundo/areas.ts'
import { type Soft, separate } from '../mundo/collide.ts'
import type { FoodKey } from '../mundo/items.ts'
import { trustScale } from '../mundo/levels.ts'
import { RAID_TAG } from '../mundo/raid.ts'
import { type Order, type Point, stepBody } from './body.ts'
import type { Brain, Decision } from './brain.ts'
import { appeal } from './diet.ts'
import { type Alarm, heed, prune, raise } from './herd.ts'
import { KINDS, type Kind, type KindKey, type Sex } from './kinds.ts'
import { type Ground, Population, RING } from './population.ts'
import { type Rng, rng } from './rng.ts'
import type { Gardener, Held, Perception, Senses } from './senses.ts'
import type { Genes } from './stats.ts'
import { clamp01 } from './stats.ts'
import { HIT, SCARE, TAME, WITNESS, biteTrust, clampTrust, handTrust } from './trust.ts'
import { THINK, type Wild, selfOf, think } from './wild.ts'

export interface SimOptions {
  ground: Ground
  kinds: Kind[]
  cap: number
  seed: number
  brain: Brain
  perception: Perception
  /** what each area thinks of the gardener (kept by the page, saved with the game) */
  areas?: Areas
  /** the level of a piñata appearing with its home at a point (decision 80; none: 1) */
  levelAt?: (home: Point, r: Rng) => number
}

/** what the gardener has in hand */
export type HandItem = FoodKey | 'bat' | null

/** a food on the ground: thrown there, or the comedero's grain */
export interface GroundFood {
  id: number
  food: FoodKey
  x: number
  z: number
  /** bites left: a thrown food is one, eaten whole; the comedero holds several */
  bites: number
  /** what it is, for the page to find it again ('comedero') */
  tag?: string
}

/** a caught piñata, for its card */
export interface Caught {
  id: number
  kind: KindKey
  sex: Sex
  level: number
  genes: Genes
  x: number
  z: number
}

/** how far off a ripe crop left out in the garden draws the wild piñatas that eat it (m; decision 82) */
export const RAID_RANGE = 60

/** s between tries at placing a group */
export const SPAWN_EVERY = 0.5
/** how close it stops to the gardener: confronting, to food it'll take from the hand, tame, and otherwise (m) */
export const KEEP = { confront: 1.1, food: 1.2, tame: 2, look: 3 }
/** how close it must be to take a bite from the hand, and to eat a food on the ground (m) */
export const BITE_REACH = 1.5
export const EAT_REACH = 0.6
/** s between bites from the hand, and how long a bite takes */
export const BITE_EVERY = 1.5
export const BITE = 1.2
/** how close the gardener must be to throw a card at a tame piñata (m) */
export const CATCH_REACH = 3
/** the gardener's body, for bumping */
export const GARDENER = { r: 0.3, mass: 3 }

/** a tame piñata's mind: it follows the gardener while it can see them, and never flees them */
const tameBrain: Pick<Brain, 'decide'> = {
  decide: ({ senses }): Decision =>
    senses.noticed ? { intent: 'approach', scores: null, reason: 'tame: follows you' } : { intent: 'wander', scores: null, reason: 'tame: lost sight of you' },
}

export class FaunaSim {
  readonly population: Population
  readonly ground: Ground
  readonly r: Rng
  readonly areas: Areas
  brain: Brain
  perception: Perception
  alarms: Alarm[] = []
  /** s since it started */
  now = 0
  /** what the gardener holds; `offering` while they hold it out (R) */
  hand: HandItem = null
  offering = false
  /** food thrown to the ground, still uneaten */
  groundFood: GroundFood[] = []
  nextFood = 1
  /** a piñata just became tame, by a bite (the page gives experience for it) */
  onTame: (w: Wild) => void = () => {}
  /** takes one food from the gardener's bag for a bite from the hand; false if there's none left (the page sets it) */
  spend: (food: FoodKey) => boolean = () => true
  readonly gardener: Gardener = { x: 0, z: 0, vx: 0, vz: 0, held: 'nothing' }
  /** how far the piñatas shoved the gardener this frame (the page moves them by it) */
  readonly push = { x: 0, z: 0 }
  /** bumps whenever piñatas appear or go, so the view knows to redraw its list */
  version = 0
  last: { x: number; z: number } | null = null
  sinceSpawn = SPAWN_EVERY

  constructor(o: SimOptions) {
    this.ground = o.ground
    this.r = rng(o.seed)
    this.brain = o.brain
    this.perception = o.perception
    this.areas = o.areas ?? new Areas()
    this.population = new Population({ kinds: o.kinds, cap: o.cap, ...RING, levelAt: o.levelAt }, this.r)
  }

  get wilds(): readonly Wild[] {
    return this.population.wilds
  }

  /** what the piñata makes of the gardener's hand: food only if it's a food this kind eats */
  heldFor(kind: KindKey): Held {
    if (this.hand === 'bat') return 'bat'
    return this.hand && appeal(kind, this.hand) > 0 ? 'food' : 'nothing'
  }

  /** the food on the ground it wants most: nearest within its range (a ripe crop in the garden from RAID_RANGE), and
   * how strongly it draws it (0–1) */
  groundFor(w: Wild, range: number): { food: GroundFood | null; pull: number } {
    let best: GroundFood | null = null
    let pull = 0
    for (const f of this.groundFood) {
      if (!appeal(w.kind, f.food)) continue
      const reach = f.tag === RAID_TAG ? Math.max(range, RAID_RANGE) : range
      const p = clamp01(1 - Math.hypot(f.x - w.x, f.z - w.z) / reach)
      if (p > pull) {
        pull = p
        best = f
      }
    }
    return { food: best, pull }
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
    if ((this.sinceSpawn += dt) >= SPAWN_EVERY) {
      this.sinceSpawn = 0
      if (this.population.update(gx, gz, this.ground)) this.version++
    }
    this.alarms = prune(this.alarms, this.now)
    for (const w of this.population.wilds) {
      const kind = KINDS[w.kind]
      if (w.fresh) {
        // a new piñata starts from half of what its area thinks of the gardener
        w.trust = clampTrust(this.areas.get(w.kind, w.home.x, w.home.z) * 0.5)
        w.fresh = false
      }
      w.since += dt
      w.sinceHurt += dt
      w.biteIn -= dt
      const heard = heed(w, this.alarms, this.now, dt)
      w.panic = heard.panic
      if (heard.from) w.scare = heard.from
      if (this.now >= w.nextThink) {
        w.nextThink = this.now + THINK
        g.held = this.heldFor(w.kind)
        const senses: Senses = this.perception.sense(selfOf(w, kind.territory), g)
        senses.ground = this.groundFor(w, senses.range).pull
        const brain = w.trust >= TAME ? tameBrain : this.brain
        if (think(w, senses, brain, this.now) && w.intent === 'flee') {
          // fleeing the gardener it has noticed costs trust, unless a hit (already charged) set it off
          if (w.noticed && w.sinceHurt >= 10) this.scared(w, SCARE)
          this.alarms.push(raise(w, this.now))
        }
      }
      if (w.eating > 0) {
        w.eating -= dt
        w.state = 'eat'
        continue
      }
      stepBody(w, this.orderFor(w, kind), this.ground, dt, this.r)
      this.feed(w)
    }
    this.bump(dt)
  }

  /** eats what's in reach: the food on the ground it's after, or a bite from the gardener's hand (a tame piñata eats nothing: it follows) */
  feed(w: Wild) {
    if (w.intent !== 'approach' || w.trust >= TAME) return
    const g = this.gardener
    const { food } = this.groundFor(w, 1e9)
    if (food && Math.hypot(food.x - w.x, food.z - w.z) < EAT_REACH) {
      // a bite of it: gone with its last one
      if (--food.bites <= 0) this.groundFood = this.groundFood.filter((f) => f !== food)
      this.ate(w, food.food, false)
      return
    }
    const hand = this.hand
    if (!this.offering || !hand || hand === 'bat' || !appeal(w.kind, hand) || w.biteIn > 0) return
    if (w.trust < handTrust(w.genes.temperament) || Math.hypot(g.x - w.x, g.z - w.z) > BITE_REACH) return
    if (!this.spend(hand)) {
      this.hand = null
      return
    }
    w.biteIn = BITE_EVERY
    this.ate(w, hand, true)
  }

  /** a bite eaten: its trust grows (less the higher its level), and so does that of the others of its kind who saw, and its area's reputation, by the witnesses' share */
  ate(w: Wild, food: FoodKey, fromHand: boolean) {
    const a = appeal(w.kind, food)
    if (!a) return
    const gain = biteTrust(w.kind, w.genes.temperament, a, fromHand) * trustScale(w.level)
    const was = w.trust
    w.trust = clampTrust(w.trust + gain)
    if (was < TAME && w.trust >= TAME) this.onTame(w)
    w.touched = true
    w.eating = BITE
    this.witness(w, gain * WITNESS)
    this.areas.add(w.kind, w.home.x, w.home.z, gain * WITNESS)
  }

  /** the gardener frightened or hurt it: it loses `cost` trust, its kind round it see it, its area remembers by the witnesses' share */
  scared(w: Wild, cost: number) {
    w.trust = clampTrust(w.trust - cost)
    w.touched = true
    this.witness(w, -cost * WITNESS)
    this.areas.add(w.kind, w.home.x, w.home.z, -cost * WITNESS)
  }

  /** the others of its kind that can see it take `delta` */
  witness(w: Wild, delta: number) {
    for (const o of this.population.wilds) {
      if (o === w || o.kind !== w.kind) continue
      const sees = o.senses?.range ?? 0
      if (Math.hypot(o.x - w.x, o.z - w.z) < sees) o.trust = clampTrust(o.trust + delta)
    }
  }

  /** the gardener and the piñatas ease apart where they overlap; the gardener's share of it is left in `push` */
  bump(dt: number) {
    const g = this.gardener
    const me: Soft = { x: g.x, z: g.z, ...GARDENER }
    const bodies: (Soft & { w?: Wild })[] = [me]
    for (const w of this.population.wilds) bodies.push({ x: w.x, z: w.z, r: KINDS[w.kind].radius, mass: KINDS[w.kind].mass, w })
    separate(bodies, (x, z) => this.ground.walkable(x, z), dt)
    for (const b of bodies) {
      if (!b.w) continue
      b.w.x = b.x
      b.w.z = b.z
    }
    this.push.x = me.x - g.x
    this.push.z = me.z - g.z
  }

  orderFor(w: Wild, kind: Kind): Order {
    const g = this.gardener
    const run = w.genes.body.speed
    const order = (from: { x: number; z: number }, keep: number): Order => ({
      intent: w.intent,
      from,
      home: w.home,
      walk: run * kind.walkShare,
      run,
      keep,
      safe: (w.senses?.range ?? 20) * 1.3,
    })
    if (w.intent === 'approach') {
      // after the food on the ground if that draws it more than the gardener's hand
      const { food, pull } = this.groundFor(w, w.senses?.range ?? 20)
      const hand = this.heldFor(w.kind) === 'food' && w.noticed ? clamp01(1 - Math.hypot(g.x - w.x, g.z - w.z) / (w.senses?.range ?? 20)) : 0
      if (food && pull >= hand && w.trust < TAME) return order(food, 0.3)
      if (w.trust >= TAME) return { ...order(g, KEEP.tame), hurry: Math.hypot(g.x - w.x, g.z - w.z) > KEEP.tame + 1.5 }
      const takes = this.heldFor(w.kind) === 'food' && w.trust >= handTrust(w.genes.temperament)
      return order(g, takes ? KEEP.food : KEEP.look)
    }
    // it reacts to the gardener once it has noticed them or been hurt; to the alarm's source otherwise
    const from = w.noticed || w.sinceHurt < 10 || !w.scare ? { x: g.x, z: g.z } : w.scare
    return order(from, w.intent === 'confront' ? KEEP.confront : KEEP.look)
  }

  /** a food thrown toward (x, z): it lands at the last walkable point on the way from the gardener (checked every 0.25 m), or nowhere (null) if there's none */
  throwFood(food: FoodKey, x: number, z: number): number | null {
    const g = this.gardener
    const dist = Math.hypot(g.x - x, g.z - z)
    const steps = Math.ceil(dist / 0.25)
    for (let i = 0; i <= steps; i++) {
      const k = steps ? i / steps : 1
      const px = x + (g.x - x) * k
      const pz = z + (g.z - z) * k
      if (!this.ground.walkable(px, pz)) continue
      const id = this.nextFood++
      this.groundFood.push({ id, food, x: px, z: pz, bites: 1 })
      return id
    }
    return null
  }

  /** food set down at (x, z) with `bites` bites and a `tag` (the comedero's grain); its id */
  place(food: FoodKey, x: number, z: number, bites: number, tag?: string): number {
    const id = this.nextFood++
    this.groundFood.push({ id, food, x, z, bites, tag })
    return id
  }

  /** the food with `tag` still on the ground (none: null) */
  tagged(tag: string): GroundFood | null {
    return this.groundFood.find((f) => f.tag === tag) ?? null
  }

  /** one bite off the food with `tag` (gone with its last); false if there's none */
  biteTagged(tag: string): boolean {
    const f = this.tagged(tag)
    if (!f) return false
    if (--f.bites <= 0) this.groundFood = this.groundFood.filter((g) => g !== f)
    return true
  }

  /** eats one untagged `food` lying where `where` says (a resident's food thrown into the garden); false if none */
  eatGround(food: FoodKey, where: (x: number, z: number) => boolean): boolean {
    const f = this.groundFood.find((g) => g.food === food && !g.tag && where(g.x, g.z))
    if (!f) return false
    if (--f.bites <= 0) this.groundFood = this.groundFood.filter((g) => g !== f)
    return true
  }

  /** takes the food with `tag` off the ground; how many bites it had (0 if none) */
  takeTagged(tag: string): number {
    const f = this.tagged(tag)
    if (!f) return 0
    this.groundFood = this.groundFood.filter((g) => g !== f)
    return f.bites
  }

  /** the day's end: uneaten food on the ground is gone */
  clearGround() {
    this.groundFood = []
  }

  /** as if the gardener had just hit it (the panel's button, until fighting exists): it thinks at once */
  startle(id: number) {
    const w = this.population.wilds.find((x) => x.id === id)
    if (!w) return
    w.sinceHurt = 0
    w.nextThink = this.now
    this.scared(w, HIT)
  }

  /** throws a card at a tame piñata in reach: it's caught (gone from the park) and returned for its card; null if
   * it isn't tame or is too far */
  catch(id: number): Caught | null {
    const w = this.population.wilds.find((x) => x.id === id)
    const g = this.gardener
    if (!w || w.trust < TAME || Math.hypot(g.x - w.x, g.z - w.z) > CATCH_REACH) return null
    this.population.wilds.splice(this.population.wilds.indexOf(w), 1)
    this.version++
    return { id: w.id, kind: w.kind, sex: w.sex, level: w.level, genes: w.genes, x: w.x, z: w.z }
  }

  /** a different brain for every piñata, from their next thought (straight away) */
  setBrain(b: Brain) {
    this.brain = b
    for (const w of this.population.wilds) w.nextThink = this.now
  }
}
```

```ts
// PROTOTYPE — what lies about the park to pick up (docs/pinata-logic-and-behaviour.md, decisions 33, 36 and 46): 0–3
// fruit under each tree that bears food (bellotas under the encinos, the palo verde's seed pods), placed the same way
// every time; trébol in patches on the open lawns; one blank card and one pouch of seeds (decision 78) an area a day on
// open ground, and a second pouch in the far areas (level RICH and up: seeds are likelier where the piñatas are harder); and any extra spots the page adds (the plot's nopales' tunas, up on their pads). What's taken stays
// taken until dawn. Shaking a food tree drops up to SHAKE more, once a day. Pure data: the view draws `near(...)`.
import { AREA, areaOf } from './areas.ts'
import { type ItemKey, SEEDS } from './items.ts'
import { areaLevel } from './levels.ts'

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
/** the area level (levels.ts, by its distance from the garden) from which an area has a second pouch of seeds */
export const RICH = 3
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
        if (areaLevel(Math.hypot((ax + 0.5) * AREA, (az + 0.5) * AREA)) < RICH) continue
        const more = spotIn(this.world, ax, az, day, 211)
        if (more) this.today.push({ id: `p${areaOf(more.x, more.z)}:${day}:2`, item: SEEDS[Math.floor(hash2(az + day, ax + 3) * SEEDS.length)]!, ...more })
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

- [ ] **Step 5: Run the checks.** `pnpm test:fauna` should give `ℹ pass 195`, and the tsc grep should print nothing.

- [ ] **Step 6: Commit**

```bash
git add src/pinata/prototype/mundo/raid.ts src/pinata/prototype/mundo/raid.test.ts src/pinata/prototype/fauna/sim.ts src/pinata/prototype/mundo/pickups.ts src/pinata/prototype/mundo/pickups.test.ts
git commit -m "Mundo: raiders — by day one ripe zanahoria or maíz in the garden lies out as food, smelled by the wild conejos or gallos from 60 m; eaten, the crop is gone and said; taken first, or at night, the food goes back; far areas (level 3 and up) have a second pouch of seeds

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Levels and raiders in the park

**Files:**
- Modify (whole file below): `src/pinata/prototype/parque/faunaGame.tsx`, `src/pinata/prototype/fauna/FaunaPanel.tsx`, `src/pinata/prototype/fauna/Fauna.tsx`, `src/pinata/prototype/parque/Hands.tsx`, `src/pinata/prototype/parque/Hands.module.css`, `src/pinata/prototype/parque/PickupsView.tsx`
- Regenerate: `src/pinata/prototype/parque/Hands.module.css.d.ts`
- Modify: `docs/pinata-logic-and-behaviour.md`, `docs/game-vision.md`

**Interfaces:**
- Consumes: everything above.
- Produces: `FaunaGame.raids` and `FaunaGame.xp(why, times?)`.

What the game does:
- **Wild levels:** each wild piñata's level comes from `wildLevel(its home's distance from the garden, the gardener's level)`.
- **Experience:** taming (`sim.onTame`), harvest and catch (`Feeding.xp`), a visitor moving in, and the happy residents at each new day.
- **New levels:** each one is said on the chip, for example "Nivel 3 — el cerdo puede visitar tu jardín".
- **Visitors:** only unlocked kinds visit (`DawnCtx.unlocked`).
- **Raids:** they run every frame, and a crop eaten is said: "¡Un conejo se come tus zanahorias!" or "¡Un gallo se come tu maíz!".
- **Pickups view:** tagged food (the comedero's, a raided crop's) isn't drawn lying about.

What the screens show:
- **The panel:** the gardener's level and experience, with the rule's three knobs under it. Each piñata's level is in the list and its details.
- **Labels:** "Nv N · …".
- **The hands:** "Nv N" with a thin bar over the chip, "Nivel N" in the inventory's tabs, and "Nv N" in a card's details.

- [ ] **Step 1: Replace `parque/faunaGame.tsx`:**

```tsx
// PROTOTYPE — the wild piñatas' game in the park (?fauna=1; docs/pinata-logic-and-behaviour.md, part 2): the save loaded
// from IndexedDB before the piñatas appear, the simulation (sim.ts) built on the park's ground with the save's areas and
// remembered piñatas, the garden laid down from the save (or left as the preset), the pickups lying about the park (and
// the nopales' tunas), the comedero's maíz, the day clock running, and the gardener's hands (../mundo/feeding.ts), which
// sow and harvest in the garden, and the piñatas living there (../mundo/dwellers.ts: residents, and the visitor a day).
// The tunas and the comedero follow the garden as it's edited. <FaunaGameLoop> moves the hands on, reads the garden's
// facts twice a second, lets the visitor move in once it has what it wants, hands the game (the garden and its life with
// it) to the Saver every frame (written every few seconds) and starts a new day when the clock passes midnight: the
// residents eat from what the garden holds and are counted happy or not (those unhappy too long leave), a visitor may
// be on its way, and the comedero is refilled. Levels (../mundo/levels.ts): the gardener earns experience by harvest,
// taming, catching, a visitor moving in and each happy resident's day, and each level lets one more garden kind come;
// a wild piñata's level comes from how far from the garden it lives and the gardener's level. By day a ripe crop lies out
// for the wild piñatas that eat it (../mundo/raid.ts).
import { useEffect, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { DayClock } from '../cielo/clock'
import type { Card } from '../fauna/deck'
import { type BrainKey } from '../fauna/brain'
import { BRAINS } from '../fauna/brains'
import { type Habitat, KINDS } from '../fauna/kinds'
import { allRound } from '../fauna/senses'
import { PINATAS, type PinataKey } from '../fauna/pinatas'
import { rng } from '../fauna/rng'
import { FaunaSim } from '../fauna/sim'
import { PICK, SHAKE, SOW, THROW } from '../humano/pose'
import { type Facts, readGarden } from '../jardin/facts'
import type { GardenerState, World as GardenerWorld } from '../jardin/gardener'
import { DWELLERS, allMet } from '../jardin/species'
import { isPhone } from '../jardin/quality'
import { PLOT, WATER, inPlot } from '../jardin/terrain'
import { GardenLife, gardenPantry, moveInCard, sendAway } from '../mundo/dwellers'
import { type XpWhy, unlocked, wildLevel } from '../mundo/levels'
import { RAIDERS, Raids } from '../mundo/raid'
import { Feeding } from '../mundo/feeding'
import { takeItem } from '../mundo/items'
import type { P3 } from '../mundo/motion'
import { COMEDERO, Partida } from '../mundo/partida'
import { Pickups } from '../mundo/pickups'
import { Saver, type Store, browserStore } from '../mundo/store'
import type { ParkData } from './data/types'
import type { GroundMap } from './groundMap'
import { POT_GROW_H, type ParkPlot, comederoOf, gardenSave, restoreGarden, tunasOf } from './plot'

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
  /** the piñatas living in the garden, and the day's visitor */
  life: GardenLife
  /** what the garden is like, read twice a second (null until first read) */
  facts: { current: Facts | null }
  /** where each piñata in the garden is (by its card's id; the visitor as VISITOR), kept by the views */
  where: Map<number, THREE.Vector3>
  /** where a card just sent to the garden steps out (the gardener's feet), by its id */
  spawn: Map<number, THREE.Vector3>
  /** the visitor on its way out (its time up, or no room for it; `at` names its visit), until it's gone over the edge */
  leaving: { kind: PinataKey; at: number } | null
  /** the ripe crop lying out for the wild piñatas */
  raids: Raids
  /** earns experience for a deed (said on the chip when a level is reached) */
  xp: (why: XpWhy, times?: number) => void
}

/** what's said when a wild piñata eats a crop */
const RAIDED: Partial<Record<string, string>> = { zanahoria: '¡Un conejo se come tus zanahorias!', maiz: '¡Un gallo se come tu maíz!' }

/** the visitor's id in `where` */
export const VISITOR = -1
/** the burro the jardín's tortuga wants far from the water; the park has none, so it's always far */
const NO_BURRO = { x: 1e6, z: 1e6 }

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
      const life = new GardenLife()
      life.load((partida.garden as { life?: unknown } | null)?.life)
      // a resident whose card isn't in the deck can't be folded back or sent away properly
      life.keepOnly(new Set(partida.deck.map((c) => c.id)))
      const where = new Map<number, THREE.Vector3>()
      // a wild piñata's level: by how far from the garden its home is, and the gardener's level (decision 80)
      const levelAt = (home: { x: number; z: number }, r: () => number) => wildLevel(Math.hypot(home.x, home.z), partida.progress.level, r)
      const sim = new FaunaSim({ ground: { walkable, habitat }, kinds: Object.values(KINDS), cap: isPhone() ? 12 : 15, seed: 1, brain: BRAINS[brain], perception: allRound, areas: partida.areas, levelAt })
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
      // experience: the level reached, and the garden kind it lets come, said on the chip
      let say: (text: string) => void = () => {}
      const xp = (why: XpWhy, times = 1) => {
        const up = partida.progress.gain(why, times)
        if (up) say(`Nivel ${up.level}${up.kind ? ` — ${PINATAS[up.kind].names.macho.toLowerCase()} puede visitar tu jardín` : ''}`)
      }
      sim.onTame = () => xp('tame')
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
        residents: {
          near: () => life.residents.flatMap((r) => {
            const p = where.get(r.id)
            return p ? [{ id: r.id, x: p.x, z: p.z }] : []
          }),
          fold: (id) => !!life.fold(id),
        },
        onCatch: (card, at) => caught.push({ card, at }),
        xp,
      })
      say = (text) => feeding.say(text)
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
      const made: FaunaGame = { sim, partida, pickups, saver, store, feeding, caught, life, facts: { current: null }, where, spawn: new Map(), leaving: null, raids: new Raids(), xp }
      // a handle for checking the game from the console (dev only)
      if (import.meta.env.DEV) Object.assign(window, { __game: made })
      setGame(made)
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

/** the garden's facts now (the park's pots bloom in a game day; its crops count; who lives there) */
export function readParkGarden(game: FaunaGame, pp: ParkPlot, now: number): Facts {
  return readGarden(pp.field, pp.plot.pieces, now, NO_BURRO, new Set(game.life.residents.map((r) => r.kind)), { grow: POT_GROW_H, crops: pp.plot.crops })
}

/**
 * Every frame: the hands moved on; twice a second the garden's facts read and the visitor given its chance to move in
 * (a new card, rolled for it); the game (and the garden and its life) handed to the saver; and when the clock has
 * passed midnight, a new day: the residents eat and are counted (the leavers' cards come back blank, the caught ones
 * wild again), the day's visitor chosen, then the day turned over (the comedero refilled). What happens is said on the
 * hands' chip.
 */
export function FaunaGameLoop({ game, clock, pp }: { game: FaunaGame; clock: DayClock; pp: ParkPlot }) {
  const since = useRef(1)
  useFrame((_, dt) => {
    const { partida, pickups, sim, saver, feeding, life, facts } = game
    const now = clock.day * 24 + clock.hours
    since.current += dt
    if (since.current > 0.5 || !facts.current) {
      since.current = 0
      const f = (facts.current = readParkGarden(game, pp, now))
      const v = life.visit
      // a leaver from an earlier visit that's still walking out when another visit has come: it's gone
      if (game.leaving && v && game.leaving.at !== v.at) game.leaving = null
      const moving = v ? life.tick(now, allMet(DWELLERS[v.kind], f)) : null
      if (v && moving === 'moveIn') {
        const at = game.where.get(VISITOR) ?? new THREE.Vector3()
        const card = moveInCard(v.kind, sim.population.nextId++, rng(now * 7919), clock.day, at)
        if (life.moveIn(card)) {
          partida.deck.push(card)
          game.spawn.set(card.id, at.clone())
          feeding.say(`¡${card.name} se mudó a tu jardín!`)
          game.xp('moveIn')
        } else {
          // on its way out if it was drawn; if not, it's just gone
          if (game.where.has(VISITOR)) game.leaving = { kind: v.kind, at: v.at }
          feeding.say(`${PINATAS[v.kind].name}: no room in the garden`)
        }
      } else if (v && moving === 'leave' && game.where.has(VISITOR)) game.leaving = { kind: v.kind, at: v.at }
    }
    if (clock.day > partida.day) {
      const f = facts.current ?? readParkGarden(game, pp, now)
      const r = life.dawn(clock.day, {
        pantry: gardenPantry({ sim, plot: pp.plot, now, inPlot, blooms: f.blooms, pond: f.pond }),
        met: (x) => allMet(DWELLERS[x.kind], f),
        notices: (k) => DWELLERS[k].notices(f),
        unlocked: (k) => unlocked(partida.progress.level).includes(k),
      })
      for (const x of r.left) sendAway(x, { deck: partida.deck, bag: partida.bag, remember: (m) => sim.population.memory.set(m.id, m) })
      const named = (list: { kind: PinataKey }[]) => list.map((x) => PINATAS[x.kind].name).join(', ')
      const said = [r.left.length && `${named(r.left)} left the garden`, r.warned.length && `${named(r.warned)} will leave tomorrow unless it gets what it wants`].filter(Boolean)
      if (said.length) feeding.say(said.join('; '))
      if (r.happy.length) game.xp('happyDay', r.happy.length)
      partida.newDay(clock.day, pickups, sim)
      fillComedero(sim, feeding.game.comedero, COMEDERO)
    }
    // by day, a ripe crop out for the wild piñatas; one eaten is said
    const eaten = game.raids.sync(sim, pp.plot, now, clock.hours)
    if (eaten && RAIDERS[eaten.kind]) feeding.say(RAIDED[eaten.kind] ?? '')
    feeding.tick(Math.min(dt, 0.1))
    partida.save(saver, { hours: clock.hours, pickups, sim, garden: { ...gardenSave(pp), life: life.toJSON() } })
    void saver.tick(Math.min(dt, 0.1))?.catch((e) => console.warn('save failed', e))
  })
  return null
}
```

- [ ] **Step 2: Replace `fauna/FaunaPanel.tsx` and `fauna/Fauna.tsx`:**

```tsx
// PROTOTYPE — the wild piñatas' debug panel, top right (docs/pinata-logic-and-behaviour.md, decision 1 and part 2): the
// brain in use (switched live); the bag, the deck and the day (with Next day and Reset save); the piñatas near you, and
// for the one selected its level, genes, trust, what it senses, each intent's score, the log of its changes of mind, and
// two shortcuts (startle it, catch it); the gardener's level and the wild level rule's tuning (decision 80), changed
// live. The hands themselves are ../parque/Hands.tsx's. Redrawn four times a second.
import { useEffect, useState } from 'react'
import type { DayClock } from '../cielo/clock'
import { ITEMS, ITEM_INFO } from '../mundo/items'
import { WILD, levelOf } from '../mundo/levels'
import type { Partida } from '../mundo/partida'
import type { Saver, Store } from '../mundo/store'
import { type BrainKey, INTENTS } from './brain.ts'
import { BRAINS } from './brains.ts'
import { tryCatch } from './deck.ts'
import { INTENT_ICON } from './Fauna'
import { KINDS } from './kinds.ts'
import type { FaunaSim } from './sim.ts'
import { BODY, TEMPERAMENT } from './stats.ts'
import { TAME, handTrust } from './trust.ts'
import type { Wild } from './wild.ts'
import s from './Fauna.module.css'

export interface PanelGame {
  partida: Partida
  store: Store
  saver: Saver
  clock: DayClock
}

const hhmm = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`

export function FaunaPanel({ sim, game, selected, onSelect, labels, onLabels }: { sim: FaunaSim; game: PanelGame; selected: number | null; onSelect: (id: number | null) => void; labels: boolean; onLabels: (on: boolean) => void }) {
  const [, redraw] = useState(0)
  const again = () => redraw((n) => n + 1)
  useEffect(() => {
    const id = setInterval(again, 250)
    return () => clearInterval(id)
  }, [])
  // folded on a phone, where it would sit over the park's garden bar (as the jardín's panel)
  const [open, setOpen] = useState(() => typeof window === 'undefined' || (window.innerWidth > 700 && window.innerHeight > 520))
  const [said, say] = useState('')
  const { partida, clock } = game
  const bag = partida.bag
  const g = sim.gardener
  const w = sim.wilds.find((x) => x.id === selected) ?? null
  const nextDay = () => {
    clock.set(6)
    clock.day += 1
  }
  const reset = async () => {
    // stop saving first, or the pending save (and the reload's last flush) would write the old game back
    game.saver.stop()
    await partida.reset(game.store)
    location.reload()
  }

  return (
    <aside className={open ? s.panel : `${s.panel} ${s.folded}`}>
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
              <select value={sim.brain.key} onChange={(e) => { sim.setBrain(BRAINS[e.target.value as BrainKey]); again() }}>
                {Object.keys(BRAINS).map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label>
              <input type="checkbox" checked={labels} onChange={(e) => onLabels(e.target.checked)} /> Labels
            </label>
          </div>
          <p className={s.mono}>
            Bag {ITEMS.filter((k) => bag[k] > 0).map((k) => `${ITEM_INFO[k].icon}${bag[k]}`).join(' ') || 'empty'} · deck {partida.deck.length}
            {partida.deck.length ? ` (${partida.deck.map((c) => c.name).join(', ')})` : ''}
          </p>
          <div className={s.controls}>
            <span className={s.mono}>
              Day {clock.day} · {hhmm(clock.hours)}
            </span>
            <button type="button" onClick={nextDay}>Next day</button>
            <button type="button" onClick={() => void reset()}>Reset save</button>
          </div>
          <details>
            <summary className={s.mono}>
              Nivel {partida.progress.level} · {levelOf(partida.progress.xp).into}/{levelOf(partida.progress.xp).need} xp
            </summary>
            <Knob label="m per wild level" value={WILD.perDistance} min={100} max={800} step={50} onChange={(v) => { WILD.perDistance = v; again() }} />
            <Knob label="your levels per wild level" value={WILD.perGardener} min={1} max={4} step={0.5} onChange={(v) => { WILD.perGardener = v; again() }} />
            <Knob label="give or take" value={WILD.spread} min={0} max={5} step={1} onChange={(v) => { WILD.spread = v; again() }} />
          </details>
          {said && <p className={s.mono}>{said}</p>}
          <ul className={s.list}>
            {sim.wilds.map((x) => (
              <li key={x.id}>
                <button type="button" className={x.id === selected ? s.on : undefined} onClick={() => onSelect(x.id === selected ? null : x.id)}>
                  {KINDS[x.kind].icon} #{x.id} Nv{x.level} {INTENT_ICON[x.intent]} {x.intent} · {Math.hypot(x.x - g.x, x.z - g.z).toFixed(0)} m{x.trust > 0 ? ` · ♥${Math.round(x.trust)}` : ''}
                </button>
              </li>
            ))}
          </ul>
          {w && <Details w={w} sim={sim} onCatch={() => {
            const r = tryCatch(sim, bag, partida.deck, w.id, partida.day)
            say(r.ok ? `Caught: ${r.card.name} (${r.card.number})` : r.why === 'no-card' ? 'No blank card in the bag' : `Not yet: it must be tame (${TAME}) and within reach`)
            if (r.ok) onSelect(null)
          }} />}
        </>
      )}
    </aside>
  )
}

/** a tuning slider: applies at once, to piñatas appearing from now on */
function Knob({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return (
    <label className={s.bar}>
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <span>{value}</span>
    </label>
  )
}

function Bar({ label, value, max = 1, best = false, digits = 2 }: { label: string; value: number; max?: number; best?: boolean; digits?: number }) {
  return (
    <div className={best ? s.barBest : s.bar}>
      <span>{label}</span>
      <meter min={0} max={max} value={value} />
      <span>{value.toFixed(digits)}</span>
    </div>
  )
}

function Details({ w, sim, onCatch }: { w: Wild; sim: FaunaSim; onCatch: () => void }) {
  const kind = KINDS[w.kind]
  const sn = w.senses
  const scores = w.decision?.scores ?? null
  const top = scores ? Math.max(1, ...INTENTS.map((i) => scores[i])) : 1
  return (
    <section className={s.details}>
      <h3>
        {kind.icon} {kind.name} #{w.id} · Nv {w.level} · {w.sex} · {kind.type}
      </h3>
      <p>
        {INTENT_ICON[w.intent]} <b>{w.intent}</b> for {w.since.toFixed(1)} s · body {w.state} · {w.decision?.reason}
      </p>
      <Bar label={w.trust >= TAME ? '💞 trust (tame)' : '♥ trust'} value={w.trust} max={TAME} digits={0} />
      <p className={s.mono}>takes from the hand at ♥ {Math.round(handTrust(w.genes.temperament))}</p>
      <div className={s.controls}>
        <button type="button" onClick={() => sim.startle(w.id)}>
          Startle (as if hit)
        </button>
        <button type="button" onClick={onCatch}>
          Catch (🃏)
        </button>
      </div>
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
          {sn.ground > 0 ? ` · food on the ground ${sn.ground.toFixed(2)}` : ''}
          {sn.intruding ? ' · in its territory' : ''}
        </p>
      )}
      <h4>{scores ? 'Scores' : `No scores (${sim.brain.key} brain${w.trust >= TAME ? ', tame' : ''})`}</h4>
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

```tsx
// PROTOTYPE — the park's wild piñatas drawn (docs/pinata-logic-and-behaviour.md): the simulation (sim.ts) runs in
// useFrame on the gardener's position, and the gardener is moved by what the piñatas shove; each piñata is its kind's
// model (models.tsx) set on the ground where its body is, playing its body state's clip. Tapping one selects it for the
// debug panel (FaunaPanel.tsx); a label over each shows its level and what it's doing, and under it a heart meter of
// its trust while you hold food near it or it's selected (decision 53). The pickups and the food on the ground are
// ../parque/PickupsView.tsx's.
import { useMemo, useRef, useState } from 'react'
import { type ThreeEvent, useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { isFood } from '../mundo/items'
import type { AnimControls } from '../paper/AnimPanel'
import type { Intent } from './brain.ts'
import { KINDS } from './kinds.ts'
import { WildModel } from './models'
import type { FaunaSim } from './sim.ts'
import { TAME } from './trust.ts'
import type { Wild } from './wild.ts'
import s from './Fauna.module.css'

/** m from the camera beyond which a wild piñata isn't drawn (its models switch off frustum culling, so they'd all draw) */
export const FAR = 60
const frustum = new THREE.Frustum()
const m4 = new THREE.Matrix4()
const ball = new THREE.Sphere()
const at = new THREE.Vector3()

/** within this many metres of the gardener, holding food shows a piñata's heart meter */
const HEARTS_NEAR = 12

export const INTENT_ICON: Record<Intent, string> = { wander: '🚶', graze: '🌿', watch: '👀', approach: '💗', flee: '💨', confront: '💢' }

export function Fauna({
  sim,
  gardener,
  ground,
  walkable,
  selected,
  onSelect,
  labels,
}: {
  sim: FaunaSim
  gardener: { pos: THREE.Vector3 }
  /** the ground's height where a piñata stands */
  ground: (x: number, z: number) => number
  /** where the gardener may be shoved to */
  walkable: (x: number, z: number) => boolean
  selected: number | null
  onSelect: (id: number) => void
  labels: boolean
}) {
  const [, setVersion] = useState(0)
  useFrame((_, raw) => {
    const v = sim.version
    const dt = Math.min(raw, 0.1)
    sim.tick(dt, gardener.pos.x, gardener.pos.z)
    const p = gardener.pos
    if ((sim.push.x || sim.push.z) && walkable(p.x + sim.push.x, p.z + sim.push.z)) p.set(p.x + sim.push.x, p.y, p.z + sim.push.z)
    if (sim.version !== v) setVersion(sim.version)
  })
  return (
    <group userData={{ perf: 'fauna' }}>
      {sim.wilds.map((w) => (
        <WildView key={w.id} wild={w} sim={sim} gardener={gardener} ground={ground} selected={w.id === selected} onSelect={onSelect} label={labels} />
      ))}
    </group>
  )
}

function WildView({ wild, sim, gardener, ground, selected, onSelect, label }: { wild: Wild; sim: FaunaSim; gardener: { pos: THREE.Vector3 }; ground: (x: number, z: number) => number; selected: boolean; onSelect: (id: number) => void; label: boolean }) {
  const kind = KINDS[wild.kind]
  const group = useRef<THREE.Group>(null)
  const tag = useRef<HTMLSpanElement>(null)
  const hearts = useRef<HTMLSpanElement>(null)
  const fill = useRef<HTMLSpanElement>(null)
  const shown = useRef('')
  const anim = useMemo<AnimControls>(() => ({ playing: true, speed: 1, time: Math.random() * 5, clip: kind.clips.idle, values: {}, stats: { triangles: 0, calls: 0 }, wire: false }), [kind])
  useFrame(({ camera }) => {
    const g = group.current
    if (!g) return
    g.position.set(wild.x, ground(wild.x, wild.z), wild.z)
    // off-screen or far: not drawn, label included (drei's Html doesn't follow its parent's visibility)
    frustum.setFromProjectionMatrix(m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    ball.set(at.set(wild.x, g.position.y + kind.labelAt / 2, wild.z), kind.labelAt)
    const seen = camera.position.distanceTo(g.position) <= FAR && frustum.intersectsSphere(ball)
    g.visible = seen
    if (tag.current) tag.current.style.display = seen && (label || selected) ? '' : 'none'
    // the heart meter: its trust, while you hold food near it or it's selected
    const hand = sim.hand
    const holding = !!hand && hand !== 'bat' && isFood(hand) && Math.hypot(gardener.pos.x - wild.x, gardener.pos.z - wild.z) < HEARTS_NEAR
    if (hearts.current) hearts.current.style.display = seen && wild.trust > 0 && (selected || holding) ? '' : 'none'
    if (fill.current) fill.current.style.width = `${Math.min(100, wild.trust)}%`
    if (!seen) return
    g.rotation.y = wild.yaw
    anim.clip = kind.clips[wild.state]
    anim.speed = wild.state === 'run' ? kind.runClipSpeed : 1
    // a tame one says so
    const text = `Nv ${wild.level} · ${INTENT_ICON[wild.intent]} ${wild.intent}${wild.trust >= TAME ? ' · 💞 tame' : ''}`
    if (tag.current && (text !== shown.current || !tag.current.textContent)) {
      shown.current = text
      tag.current.textContent = text
    }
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
      <Html position={[0, kind.labelAt, 0]} center style={{ pointerEvents: 'none' }} zIndexRange={[5, 0]}>
        <span className={s.stack}>
          <span ref={tag} className={selected ? s.tagOn : s.tag} />
          <span ref={hearts} className={s.hearts} style={{ display: 'none' }}>
            <span ref={fill} />
          </span>
        </span>
      </Html>
    </group>
  )
}
```

- [ ] **Step 3: Replace `parque/Hands.tsx` and `parque/Hands.module.css`,** then run `node scripts/css-types.mjs`. Stage only `parque/Hands.module.css.d.ts`, which gains `level`, `levelBar` and `levelTag`.

```tsx
// PROTOTYPE — the gardener's hands on screen (docs/pinata-logic-and-behaviour.md, decisions 34, 42, 43 and 50): the
// chip at the bottom showing what's in the hand (tap it for the inventory, swipe it or press Q for the next thing in
// the bag), the E / R / G buttons beside it on a phone (E: the useful thing within reach, R held: hold the food out, G:
// throw it), the keys on a keyboard (and I for the inventory), a line for what just happened, the gardener's level with
// a thin bar of the way to the next (decision 84), and the inventory: the bag (and an empty hand), and the deck of
// Lotería cards with each piñata's portrait and details, where a card can be sent to live in the garden (at the garden,
// with room). And a resident's details when one is picked (decision 79): how it is, what it wants and lacks, the days
// left if it's unhappy, its genes, and folding it back into its card. Reads the game four times a second.
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { PINATAS } from '../fauna/pinatas'
import { DWELLERS, allMet, met } from '../jardin/species'
import { CAP, type Mood } from '../mundo/dwellers'
import { levelOf } from '../mundo/levels'
import type { Card } from '../fauna/deck'
import { TEMPERAMENT } from '../fauna/stats'
import { ITEMS, ITEM_INFO, type ItemKey } from '../mundo/items'
import type { FaunaGame } from './faunaGame'
import { atGarden } from './plot'
import s from './Hands.module.css'

/** how far a swipe on the chip must go to cycle (px), and how long a message stays (s) */
const SWIPE = 30
const SAID_S = 2.5

/** the gardener's level and a thin bar of the way to the next (decision 84) */
function Level({ xp }: { xp: number }) {
  const { level, into, need } = levelOf(xp)
  return (
    <div className={s.level} title={`${into}/${need} xp to level ${level + 1}`}>
      <span>Nv {level}</span>
      <span className={s.levelBar}>
        <span style={{ width: `${(100 * into) / need}%` }} />
      </span>
    </div>
  )
}

const MOOD: Record<Mood, string> = { feliz: '😊 happy', bien: '🙂 fine', triste: '😢 unhappy' }

export function Hands({ game, resident, onResident }: { game: FaunaGame; resident: number | null; onResident: (id: number | null) => void }) {
  const [, redraw] = useState(0)
  const [open, setOpen] = useState(false)
  const [said, setSaid] = useState('')
  const f = game.feeding
  useEffect(() => {
    // a message shows for SAID_S seconds once: each say() bumps the game's counter (the same words twice are two messages)
    const m = { n: f.saidN, at: 0, on: false }
    const id = setInterval(() => {
      const now = performance.now()
      if (f.saidN !== m.n) {
        m.n = f.saidN
        m.at = now
        m.on = true
        setSaid(f.said)
      } else if (m.on && now - m.at > SAID_S * 1000) {
        m.on = false
        setSaid('')
      }
      redraw((n) => n + 1)
    }, 250)
    return () => clearInterval(id)
  }, [f])
  useEffect(() => {
    const typing = () => document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLSelectElement
    const down = (e: KeyboardEvent) => {
      if (typing() || e.repeat) return
      const k = e.key.toLowerCase()
      if (k === 'e') f.pressE()
      else if (k === 'g') f.pressG()
      else if (k === 'q') f.cycle()
      else if (k === 'r') f.holdR(true)
      else if (k === 'i') setOpen((o) => !o)
      else return
      redraw((n) => n + 1)
    }
    const up = (e: KeyboardEvent) => void (e.key.toLowerCase() === 'r' && f.holdR(false))
    // losing the window with R down never sends its keyup: let go of the offer, or the gardener stays frozen in the pose
    const release = () => f.holdR(false)
    const hide = () => void (document.hidden && f.holdR(false))
    addEventListener('keydown', down)
    addEventListener('keyup', up)
    addEventListener('blur', release)
    document.addEventListener('visibilitychange', hide)
    return () => {
      removeEventListener('keydown', down)
      removeEventListener('keyup', up)
      removeEventListener('blur', release)
      document.removeEventListener('visibilitychange', hide)
      f.holdR(false)
    }
  }, [f])
  const swipe = useRef<number | null>(null)
  // whether the gesture on the chip was a swipe (then the click that follows it doesn't open the bag)
  const swiped = useRef(false)
  const hand = f.hand
  const bag = game.partida.bag
  return (
    <>
      <div className={s.hands}>
        {said && <p className={s.said}>{said}</p>}
        <Level xp={game.partida.progress.xp} />
        <div className={s.row}>
          <button type="button" className={s.act} onClick={() => f.pressE()} aria-label="E: pick up, shake, catch">
            E
          </button>
          <button
            type="button"
            className={s.chip}
            onPointerDown={(e) => {
              swipe.current = e.clientX
              swiped.current = false
            }}
            onPointerUp={(e) => {
              const dx = swipe.current === null ? 0 : e.clientX - swipe.current
              swipe.current = null
              if (Math.abs(dx) > SWIPE) {
                swiped.current = true
                f.cycle()
              }
            }}
            // the bag opens on the click, not the pointer-up: on a touch screen the click is aimed at whatever is under
            // the finger once the bag is drawn, which would be its backdrop, and close it again
            onClick={() => (swiped.current ? (swiped.current = false) : setOpen(true))}
            aria-label="What's in the hand: tap for the bag, swipe for the next thing"
          >
            <span className={s.icon}>{hand ? ITEM_INFO[hand].icon : '✋'}</span>
            <span>{hand ? `${ITEM_INFO[hand].name} ×${bag[hand]}` : 'Nothing in hand'}</span>
          </button>
          <button type="button" className={s.act} onPointerDown={() => f.holdR(true)} onPointerUp={() => f.holdR(false)} onPointerLeave={() => f.holdR(false)} onPointerCancel={() => f.holdR(false)} aria-label="R: hold it out">
            R
          </button>
          <button type="button" className={s.act} onClick={() => f.pressG()} aria-label="G: throw it">
            G
          </button>
        </div>
      </div>
      {open && <Inventory game={game} onClose={() => setOpen(false)} />}
      {resident !== null && game.life.has(resident) && <ResidentDetails game={game} id={resident} onClose={() => onResident(null)} />}
    </>
  )
}

function Inventory({ game, onClose }: { game: FaunaGame; onClose: () => void }) {
  const [tab, setTab] = useState<'bolsa' | 'baraja'>('bolsa')
  const [card, setCard] = useState<Card | null>(null)
  const bag = game.partida.bag
  const deck = game.partida.deck
  const pick = (k: ItemKey | null) => {
    game.feeding.choose(k)
    onClose()
  }
  return (
    <div className={s.shade} onClick={onClose}>
      <section className={s.inventory} onClick={(e) => e.stopPropagation()} aria-label="Inventory">
        <header className={s.tabs}>
          <button type="button" aria-pressed={tab === 'bolsa'} onClick={() => setTab('bolsa')}>
            Bolsa
          </button>
          <button type="button" aria-pressed={tab === 'baraja'} onClick={() => setTab('baraja')}>
            Baraja · {deck.length}
          </button>
          <span className={s.levelTag}>Nivel {game.partida.progress.level}</span>
          <button type="button" className={s.close} onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>
        {tab === 'bolsa' ? (
          <div className={s.grid}>
            <button type="button" className={s.item} aria-pressed={game.feeding.hand === null} onClick={() => pick(null)}>
              <span className={s.icon}>✋</span>
              <span>Nada (manos libres)</span>
            </button>
            {ITEMS.map((k) => (
              <button key={k} type="button" className={s.item} disabled={!bag[k]} aria-pressed={game.feeding.hand === k} onClick={() => pick(k)}>
                <span className={s.icon}>{ITEM_INFO[k].icon}</span>
                <span>{ITEM_INFO[k].name}</span>
                <b>×{bag[k]}</b>
              </button>
            ))}
          </div>
        ) : card ? (
          <CardDetails game={game} card={card} onBack={() => setCard(null)} />
        ) : (
          <div className={s.deck}>
            {deck.length ? deck.map((c) => <LoteriaCard key={c.id} card={c} onClick={() => setCard(c)} />) : <p>No piñatas yet: feed one until it's tame, then throw a blank card at it (E).</p>}
          </div>
        )}
      </section>
    </div>
  )
}

/** a Lotería card: its number, the piñata's portrait, its name in a banner */
function LoteriaCard({ card, onClick }: { card: Card; onClick?: () => void }) {
  return (
    <button type="button" className={s.card} onClick={onClick}>
      <span className={s.number}>{card.number}</span>
      {card.portrait ? <img src={card.portrait} alt="" /> : <span className={s.noPortrait}>{PINATAS[card.kind].icon}</span>}
      <span className={s.name}>{card.name}</span>
    </button>
  )
}

function Genes({ card }: { card: Card }) {
  return (
    <>
      {TEMPERAMENT.map((k) => (
        <p key={k} className={s.gene}>
          <span>{k}</span>
          <meter min={0} max={1} value={card.genes.temperament[k]} />
        </p>
      ))}
    </>
  )
}

function CardDetails({ game, card, onBack }: { game: FaunaGame; card: Card; onBack: () => void }) {
  const { life, feeding } = game
  const g = feeding.game.gardener.pos
  const here = life.has(card.id)
  const near = atGarden(g.x, g.z)
  // it steps out of its card at the gardener's feet
  const send = () => {
    if (!life.settle(card)) return
    game.spawn.set(card.id, new THREE.Vector3(g.x, g.y, g.z))
    feeding.say(`${card.name} lives in the garden now`)
    onBack()
  }
  return (
    <div className={s.details}>
      <LoteriaCard card={card} />
      <div>
        <p>
          <b>{card.name}</b> · Nv {card.level} · {PINATAS[card.kind].type} · caught on day {card.caught.day}
        </p>
        <Genes card={card} />
        <button type="button" disabled={here || !near || !life.room} onClick={send}>
          {here ? 'In the garden' : !life.room ? `The garden is full (${CAP})` : !near ? 'Walk to your garden to send it there' : 'Soltar en el jardín'}
        </button>
        <button type="button" onClick={onBack}>
          Back to the deck
        </button>
      </div>
    </div>
  )
}

/** a resident's details: its card, how it is, what it wants (✓ had, ○ lacking; its food today; no rival), the days
 * left if it's unhappy, its genes, and folding it back into its card */
function ResidentDetails({ game, id, onClose }: { game: FaunaGame; id: number; onClose: () => void }) {
  const { life, partida } = game
  const r = life.residents.find((x) => x.id === id)!
  const card = partida.deck.find((c) => c.id === id)
  const f = game.facts.current
  const sp = DWELLERS[r.kind]
  const layout = f ? allMet(sp, f) : true
  const mood = life.mood(r, layout)
  const fold = () => {
    life.fold(id)
    game.feeding.say(`${card?.name ?? PINATAS[r.kind].name} is back in the deck`)
    onClose()
  }
  return (
    <div className={s.shade} onClick={onClose}>
      <section className={s.inventory} onClick={(e) => e.stopPropagation()} aria-label="A piñata in the garden">
        <header className={s.tabs}>
          <b>{card?.name ?? PINATAS[r.kind].name}</b>
          <button type="button" className={s.close} onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>
        <div className={s.details}>
          {card && <LoteriaCard card={card} />}
          <div>
            <p>
              {MOOD[mood]}
              {mood !== 'feliz' && ` · leaves in ${life.daysLeft(r)} day${life.daysLeft(r) === 1 ? '' : 's'} unless it gets what it wants`}
            </p>
            <ul className={s.wants}>
              {f &&
                sp.wants.map((w) => (
                  <li key={w.label} data-met={met(w, f)}>
                    {met(w, f) ? '✓' : '○'} {w.icon} {w.label}
                  </li>
                ))}
              <li data-met={r.fed}>{r.fed ? '✓' : '○'} 🍽️ ate this morning</li>
              <li data-met={!life.rival(r)}>{life.rival(r) ? '○' : '✓'} 🤝 no rival living here</li>
            </ul>
            {card && <Genes card={card} />}
            <button type="button" onClick={fold}>
              Guardar en baraja
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}
```

```css
/* PROTOTYPE — the gardener's hands on screen: the chip and the E / R / G buttons at the bottom middle (the day panel is
   bottom left, the perf panel bottom right), the message above them, and the inventory over a dimmed page. */
.hands {
  position: fixed;
  left: 50%;
  bottom: 14px;
  /* above the day panel (10), the piñatas' panel (11) and the perf panel (12) */
  z-index: 13;
  display: grid;
  justify-items: center;
  gap: 6px;
  transform: translateX(-50%);
  max-width: calc(100vw - 24px);
}

/* on a phone or a tablet the day panel reaches about 300 px in from the left and the row is 310-400 px wide, centred, so
   below 1024 px they would overlap: the hands sit above the panel (it is about 130 px high) */
@media (max-width: 1024px) {
  .hands {
    bottom: 140px;
  }
}

.row {
  display: flex;
  gap: 6px;
  align-items: center;
}

.said {
  margin: 0;
  padding: 3px 10px;
  border-radius: 10px;
  background: rgb(20 16 14 / 0.75);
  color: #f4efe8;
  font: 600 12px system-ui, sans-serif;
}

.chip,
.act {
  border: 0;
  border-radius: 999px;
  background: rgb(255 248 238 / 0.94);
  box-shadow: 0 2px 8px rgb(0 0 0 / 0.25);
  color: #2b2118;
  font: 600 13px system-ui, sans-serif;
  cursor: pointer;
  touch-action: none;
}

.chip {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 170px;
  padding: 8px 14px;
}

.act {
  width: 40px;
  height: 40px;
}

.icon {
  font-size: 20px;
}

.shade {
  position: fixed;
  inset: 0;
  z-index: 20;
  display: grid;
  place-items: center;
  background: rgb(20 16 14 / 0.45);
}

.inventory {
  display: grid;
  gap: 10px;
  width: min(560px, calc(100vw - 24px));
  max-height: calc(100vh - 48px);
  overflow: auto;
  padding: 14px;
  border-radius: 14px;
  background: #fbf4e8;
  color: #2b2118;
  font: 500 13px system-ui, sans-serif;
}

.tabs {
  display: flex;
  gap: 6px;
}

.tabs button {
  padding: 6px 12px;
  border: 1px solid #d9c8ad;
  border-radius: 999px;
  background: none;
  font: inherit;
  cursor: pointer;
}

.tabs button[aria-pressed='true'] {
  background: #b8322a;
  border-color: #b8322a;
  color: #fff;
}

.close {
  margin-left: auto;
  font-size: 18px !important;
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
  gap: 8px;
}

.item {
  display: grid;
  justify-items: center;
  gap: 2px;
  padding: 10px 6px;
  border: 1px solid #e3d4bb;
  border-radius: 10px;
  background: #fff;
  font: inherit;
  cursor: pointer;
}

.item[aria-pressed='true'] {
  border-color: #b8322a;
  box-shadow: 0 0 0 2px #b8322a;
}

.item:disabled {
  opacity: 0.4;
  cursor: default;
}

.deck {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
  gap: 10px;
}

.card {
  position: relative;
  display: grid;
  grid-template-rows: 1fr auto;
  aspect-ratio: 3 / 4;
  padding: 6px;
  border: 5px solid #b8322a;
  border-radius: 6px;
  background: #f6ecd8;
  font: inherit;
  cursor: pointer;
}

.card img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.number {
  position: absolute;
  top: 4px;
  left: 6px;
  font: 700 13px Georgia, serif;
}

.noPortrait {
  display: grid;
  place-items: center;
  font-size: 40px;
}

.name {
  padding: 2px 0;
  border-top: 1px solid #b8322a;
  font: 700 12px Georgia, serif;
  text-align: center;
}

.details {
  display: grid;
  grid-template-columns: 150px 1fr;
  gap: 14px;
  align-items: start;
}

.details p {
  margin: 0 0 6px;
}

.gene {
  display: grid;
  grid-template-columns: 90px 1fr;
  align-items: center;
  gap: 6px;
}

/* a resident's wants: ✓ had, ○ lacking */
.wants {
  margin: 0 0 8px;
  padding: 0;
  list-style: none;
  font-size: 13px;
}

.wants li[data-met='false'] {
  color: #b8322a;
}

/* the gardener's level: its number and a thin bar of the way to the next, over the chip */
.level {
  display: flex;
  gap: 6px;
  align-items: center;
  width: min(220px, 70vw);
  color: #f4efe8;
  font: 700 11px system-ui, sans-serif;
  text-shadow: 0 1px 2px rgb(0 0 0 / 0.6);
}

.levelBar {
  flex: 1;
  height: 5px;
  border-radius: 3px;
  background: rgb(20 16 14 / 0.55);
  overflow: hidden;
}

.levelBar > span {
  display: block;
  height: 100%;
  background: #f2c94c;
}

/* the level in the inventory's tabs */
.levelTag {
  margin-left: auto;
  font: 700 12px system-ui, sans-serif;
  align-self: center;
}
```

- [ ] **Step 4: Replace `parque/PickupsView.tsx`:**

```tsx
// PROTOTYPE — what lies about the park, drawn in paper (docs/pinata-logic-and-behaviour.md, decisions 33 and 46): the
// pickups near the gardener, the food on the ground, and everything in flight (shaken fruit falling, a picked-up food
// hopping to the hand, a throw arcing out), each item kind one instanced mesh of its piece (foodPieces.ts), turned by a
// hash of its id so no two lie alike. And whatever is in the gardener's hand, carried by the hand bone.
import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { GardenerState } from '../jardin/gardener'
import { ITEMS, type ItemKey } from '../mundo/items'
import { at } from '../mundo/motion'
import { SCALE, foodPiece } from './foodPieces'
import type { FaunaGame } from './faunaGame'

/** how far round the gardener pickups are drawn (m), and the most of one kind drawn at once */
export const SHOWN = 30
const CAP = 64
/** the held piece in the hand bone's frame: a little down the hand and out of the palm, a touch smaller */
const IN_HAND = { position: new THREE.Vector3(0.02, -0.07, 0.03), scale: 0.8 }

const turn = (id: string) => {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0
  return ((h >>> 0) % 628) / 100
}

export function PickupsView({ game, gardener, ground }: { game: FaunaGame; gardener: GardenerState; ground: (x: number, z: number) => number }) {
  const meshes = useMemo(
    () =>
      Object.fromEntries(
        ITEMS.map((k) => {
          const p = foodPiece(k)
          const m = new THREE.InstancedMesh(p.geometry, p.material, CAP)
          m.frustumCulled = false
          m.count = 0
          m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
          return [k, m]
        }),
      ) as Record<ItemKey, THREE.InstancedMesh>,
    [],
  )
  useEffect(() => () => Object.values(meshes).forEach((m) => m.dispose()), [meshes])
  const scratch = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0) }), [])

  useFrame(() => {
    const { pickups, sim, feeding } = game
    const counts = Object.fromEntries(ITEMS.map((k) => [k, 0])) as Record<ItemKey, number>
    const put = (item: ItemKey, id: string, x: number, y: number, z: number) => {
      const n = counts[item]
      if (n >= CAP) return
      const { m, q, p, s, up } = scratch
      m.compose(p.set(x, y, z), q.setFromAxisAngle(up, turn(id)), s.setScalar(SCALE[item]))
      meshes[item].setMatrixAt(n, m)
      counts[item] = n + 1
    }
    const g = gardener.pos
    for (const q of pickups.near(g.x, g.z, SHOWN)) if (!feeding.hidden.has(q.id)) put(q.item, q.id, q.x, ground(q.x, q.z) + (q.y ?? 0), q.z)
    // untagged food only: the comedero's maíz is in its trough, a raided crop still growing where it is
    for (const f of sim.groundFood) if (!feeding.hiddenFood.has(f.id) && !f.tag) put(f.food, `g${f.id}`, f.x, ground(f.x, f.z), f.z)
    for (const f of feeding.flights) {
      const w = at(f.flight)
      put(f.item, f.id, w.x, w.y, w.z)
    }
    for (const k of ITEMS) {
      meshes[k].count = counts[k]
      meshes[k].instanceMatrix.needsUpdate = true
    }
  })

  return (
    <group userData={{ perf: 'pieces' }}>
      {ITEMS.map((k) => (
        <primitive key={k} object={meshes[k]} />
      ))}
      <HeldItem game={game} gardener={gardener} />
    </group>
  )
}

/** the piece for what's in the hand, handed to the gardener to carry (GardenerState.hold) */
function HeldItem({ game, gardener }: { game: FaunaGame; gardener: GardenerState }) {
  const held = useMemo(() => ({ item: null as ItemKey | null, mesh: null as THREE.Mesh | null }), [])
  useFrame(() => {
    const item = game.feeding.hand
    if (item === held.item) return
    held.item = item
    if (!item) {
      held.mesh = null
      gardener.hold = null
      return
    }
    const p = foodPiece(item)
    const mesh = new THREE.Mesh(p.geometry, p.material)
    mesh.position.copy(IN_HAND.position)
    mesh.scale.setScalar(SCALE[item] * IN_HAND.scale)
    held.mesh = mesh
    gardener.hold = mesh
  })
  useEffect(
    () => () => {
      gardener.hold = null
    },
    [gardener],
  )
  return null
}
```

- [ ] **Step 5: Run the checks.** The tsc grep for `fauna/|mundo/|parque/|jardin/` should print nothing, and `pnpm test:fauna` should give `ℹ pass 195`.

- [ ] **Step 6: See it in the park.** Open `http://127.0.0.1:3003/prototype/parque?fauna=1` in the Browser pane, or headless (Playwright-core Chrome on the GPU, following the `scripts/parque/shots.mjs` pattern, from a temp script in your scratch directory). Check each of these:
  - **Levels:** labels read "Nv N". Near the garden, levels spread from 1 to 4; 600 m or more away, they are higher (walk there, or read `__game.sim.wilds`).
  - **The panel:** it shows "Nivel 1 · 0/100 xp", with the three knobs under it.
  - **The level bar:** "Nv 1" and its bar sit over the chip.
  - **Levelling up:** `__game.xp('moveIn')` three times says "Nivel 2 — el gallo puede visitar tu jardín", and the bar and panel follow.
  - **Visitors:** over a few days, only unlocked kinds visit (`__game.life.visit`).
  - **A raider:** at noon, sow a zanahoria that's already ripe (`__game.feeding.game.garden.plot.sow('zanahoria', 12, 2, now - 50)`, where `now = __cielo.day * 24 + __cielo.hours`). A wild conejo within about 60 m comes and eats it, the chip says "¡Un conejo se come tus zanahorias!", and the crop is gone. At night no crop lies out.
  - **A caught piñata:** its card shows "Nv N".
  - **Performance:** `?bench=1` still finishes.
  - **Console:** no errors apart from the dev server's own.

  Take screenshots: the labels with levels, the level-up message, and the raid message.

- [ ] **Step 7: The docs.**
  - In `docs/pinata-logic-and-behaviour.md`, after the 2b-2 paragraphs, add two paragraphs:
    - **Built (part 2b-3):** the gardener's levels and experience, the garden kinds unlocked one a level, the wild levels with their stronger bodies and slower trust, the rule's tuning in the panel, the raiders, the far areas' second pouch, and this plan's path. Also list the four "Choices made while planning" from this plan's header.
    - **Seen in the browser:** what Step 6 showed.
  - In `docs/game-vision.md` §4, set step 2's status to `prototyping (§5): the garden in the park, edited, saved and grown; piñatas living in it, sent from the deck or visitors that move in; the gardener's levels unlock the garden kinds, and wild piñatas raid ripe crops — part 2b of [pinata-logic-and-behaviour.md](pinata-logic-and-behaviour.md); next: growing the garden (expansion, objects, a house)`. Set step 3's "next" to `fighting (part 3)`.

- [ ] **Step 8: Commit.** Replace `<what Step 6 showed>` in the message with what you saw.

```bash
git add src/pinata/prototype/parque/faunaGame.tsx src/pinata/prototype/fauna/FaunaPanel.tsx src/pinata/prototype/fauna/Fauna.tsx src/pinata/prototype/parque/Hands.tsx src/pinata/prototype/parque/Hands.module.css src/pinata/prototype/parque/Hands.module.css.d.ts src/pinata/prototype/parque/PickupsView.tsx docs/pinata-logic-and-behaviour.md docs/game-vision.md
git commit -m "Parque: levels and raiders — wild piñatas at the level of where they live and the gardener's (Nv on their labels and cards), experience from harvests, taming, catches, move-ins and happy residents with each new level said and a garden kind unlocked, the level bar over the chip and the rule's tuning in the panel; by day a ripe crop out for the wild conejos and gallos, eaten and said; <what Step 6 showed>

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 9: Hand it to the user** with `http://localhost:3003/prototype/parque?fauna=1`. Ask them:
  - whether the wild levels feel right (near home they spread 1–4 with the ±3);
  - whether levelling feels quick enough;
  - whether raiders are a nuisance or a draw.

  Record the answers in the doc.

---

## After this

- **Part 3, fighting** (needs its grilling round): the bat, the dodge, hearts, moves, dazed and bursting, candy, fainting; residents killed in the plot; a win's 15 experience; the levelled bodies put to use.
- **Growing the garden** (step 2 of the game vision): expanding the plot, objects to place and where they come from, a house.
- **Open questions from 2b-2** that are still open:
  - folding and re-sending a resident resets its unhappy days;
  - a new resident counts as fed;
  - Q doesn't cycle to the empty hand;
  - leavers vanish instead of walking out.
