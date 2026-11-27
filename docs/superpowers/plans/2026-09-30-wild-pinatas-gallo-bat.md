# Wild piñatas, part 3, Gallo 1a: the bat. Implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The gardener fights with the bat, and the gallo is the first to feel it.
- **The bat:** a hand item you start with. X swaps to it and back. A click swings it, and held 0.6 s first it's a smash. A swing only hits what the bat's hitbox actually meets.
- **Getting hurt:** a hit piñata squashes, holds still for a hit-stop and throws paper scraps, and a health bar shows under its label. At its kind's daze line it's dazed, with stars circling its head. A card catches it then: thrown with R (a miss is spent) or pressed with E up close.
- **Bursting:** past the line it bursts, spraying paper and confetti and spilling candy you walk over to pick up. Those of its kind that see it trust you far less, and bursting many thins a kind out of an area.
- **Hitting your own:** the bat hits your residents too. Each hit is a beating, and the third in a day folds the resident into its card to rest until tomorrow.
- **Picking a look:** the bat's clips come in three looks, picked with `?golpe=A|B|C`.
- **What's next:** the gallo fighting back (hearts, the dodge, fainting, eating to heal, the joystick) is Gallo 1b, the next plan.

**Architecture:**
- **Pure (tested with `node --test`):**
  - `fauna/hurt.ts`: damage, the daze line, bursting, candy, thinning, hitboxes. The sim applies it with `FaunaSim.hit`, `heal`, `cardAlong` and `catch` (which now takes dazed piñatas too).
  - `mundo/bat.ts`: the swing's timeline and the swept hit test.
  - `mundo/candies.ts`: candy on the ground.
  - `mundo/fight.ts`: what a strike does to a wild piñata, a resident or the visitor.
  - Additions elsewhere:
    - **Hands:** `Feeding` gets the bat swap, the card throw and fought catches.
    - **Save:** `Partida` keeps candy and hurt remembered piñatas.
    - **Garden life:** `GardenLife.beat`.
    - **Deck:** a card resting after a beating.
- **The clips:** `humano/pose.ts`'s chop becomes a general two-handed swing (`toolPose`), which the bat's charge, swing and smash use, in three looks.
- **The park:**
  - `FightView` turns clicks into swings, plays the clip, and sweeps the bat's line from its place in the hand against every body.
  - `FightFx` draws scraps, bursts and candy.
  - `Fauna.tsx` gets the health bar, the stars and the squash.
  - `Hands.tsx` gets the candy count, the swap and the phone swing button.

**Tech Stack:** TypeScript 7 (strict), React 19, @react-three/fiber 9, drei, three 0.186, Node 26's test runner, plain CSS modules.

**Spec:** [`docs/pinata-logic-and-behaviour.md`](../../pinata-logic-and-behaviour.md), part 3, decisions 86–120, and part 1's decisions 9, 18, 21–26 and 29. It builds on part 2b-3 ([`2026-09-30-wild-pinatas-levels-raiders.md`](2026-09-30-wild-pinatas-levels-raiders.md)).

**Choices made while planning** (for the user to change):
1. **Gallo 1 is two plans.** This one is 1a, you against him. 1b brings him fighting back: his stand-in moves with their wind-ups (decision 108), hearts, the dodge, being hit, eating to heal, fainting, and the phone's joystick (decisions 90, 97, 100 and 106).
2. **The bat's looks are picked in the park,** with `?golpe=A|B|C`, not on `/prototype/humano`, because `humano/HumanoStage.tsx` has another session's uncommitted work.
   - A is an overhand diagonal down to the ground in front, B a low sweep from the right, C a backhand rising to the right.
   - Their smashes are an overhead slam, a spinning sweep, and a jump and slam.
   - 1b brings the dodge, stagger, faint and eat looks.
3. **The venado's toughness goes from 1.2 to 0.95,** so decision 112's ladder holds: a doe in 6 taps, and the buck, with his 30% more, in 9.
4. **The controls:**
   - X is the quick swap to the bat.
   - On a touch screen, 🏏 swaps and a big 💥 button swings (held: a smash).
   - Tap-to-walk stays on phones until 1b's joystick.
5. **Hitting the day's visitor sends it off:** it turns round and walks out, its visit over.
6. **A timid resident's extra want is cover:** a tree or a nopal in the garden (decision 103).
7. **What you see:**
   - Burst candy lies about for 90 s.
   - A hit shows a squash, the hit-stop and paper scraps, with no colour flash.
   - A dazed piñata has three paper stars circling its head and "💫 dazed" on its label.
8. **Candy is counted beside the level bar** (the hearts join it in 1b).

## Global Constraints

- **Plain CSS modules, never Tailwind.** Each `*.module.css` gets its `.d.ts` from `node scripts/css-types.mjs`. That script writes many other `.d.ts` files too; they're ignored, so stage only this plan's (`fauna/Fauna.module.css.d.ts` and `parque/Hands.module.css.d.ts`, which are tracked).
- **Pure modules** (everything in `mundo/` and in `fauna/` that isn't `*.tsx`) import their siblings **with the `.ts` extension** and bring types in with `import type`. No `enum`, `namespace` or constructor parameter properties. `.tsx` files import extensionless.
- **File headers** follow the repo: `// PROTOTYPE — …` with plain-prose comments and doc comments on exported names. No new dependencies.
- **Other sessions have uncommitted work in this worktree:** `parque/Park.tsx` (a fog switch), `parque/dayPanel.tsx`, `parque/load.ts`, `humano/HumanoStage.tsx`, `humano/humans.ts`, the `gente` files and some docs. This plan touches none of them.
  - Stage by explicit path only. Never `git add -A` or `.`, and never `git stash`.
  - Other sessions commit on this branch too.
- **Commit messages** say what was built and what was verified, in plain prose, and end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` (that model name, not another).
- **Checks:**
  - Type-check with `node_modules/.bin/tsc --noEmit -p tsconfig.json`; only this plan's files must be clean, so grep its output for `fauna/|mundo/|parque/|jardin/|humano/|vestidor/`.
  - Test with `pnpm test:fauna`: **202 tests before this plan, 233 after** (213 after Task 1, 221 after Task 2, 233 after Task 3).
  - Run the clip checks with `node scripts/humano/check.mjs` (Vite-loaded; all `ok`).
- **The code below was run** in a scratch copy of this worktree at the plan's base, task by task in this order, with those counts and a clean type-check after each. The park was then checked in the browser.
- **Edits are exact.** Each "find" block below occurs exactly once in the file as it stands when that edit is applied, top to bottom in the order given. Apply them with an exact-string replace, and don't reformat the surroundings.
- **Links for the user** are whole URLs, e.g. `http://localhost:3003/prototype/parque?fauna=1`.
- **Browser checks** run on `http://127.0.0.1:3003/…`, not `localhost`, so the user's own localhost save isn't touched. The dev handles are `__game`, `__gardener`, `__cielo` and `__jardin` (the R3F state: `camera`, `controls`).

## File structure

| File | Task | Responsibility |
| --- | --- | --- |
| `fauna/hurt.ts` (new) | 1 | `WOOD`, `damageOf`, `hitsToDaze`, `BURST`, `WAKE_AREA`, `KNOCK`, `STAGGER`, `HIT_STOP`, `CANDY`, `candyOf`, `THIN`, `thinChance`, `HITBOX` |
| `fauna/kinds.ts`, `body.ts`, `wild.ts`, `population.ts`, `sim.ts` | 1 | the dazed state and clip, the buck's body, `Wild.dazed/stagger/frozen`, `Remembered.hp`, thinning and `healMemory`, `FaunaSim.hit/knock/wake/heal/cardAlong/catchable/catch(reach)` |
| `mundo/bat.ts` (new) | 2 | `SWING`, `CHARGE`, `SMASH`, `BAT_R`, `Golpe`, `GOLPES`, `FightClip`, `swingDur`, `Bat`, `segDist2`, `sweptHits` |
| `mundo/items.ts`, `parque/foodPieces.ts` | 2 | the `bate` item (started with) and its paper piece, `BAT_TIP` |
| `fauna/deck.ts`, `mundo/controls.ts`, `mundo/feeding.ts` | 2 | `Card.rest`, `tryCatch(…, reach)` with `fought`; E catches the catchable; `ActClip`, X's `swapBat`, R's `throwCard`, `caught` |
| `mundo/candies.ts` (new) | 3 | `Candies`, `CANDY_LIFE`, `PICK_R`, `SPILL_R` |
| `mundo/partida.ts`, `mundo/dwellers.ts` | 3 | `Partida.candy`, hurt remembered piñatas, whole again at dawn; `GardenLife.beat`, `Resident.hits`, `FOLD_HITS`, `BEATEN`, `TIMID`, `beaten`, `timid` |
| `mundo/fight.ts` (new) | 3 | `Fight` (the bat, the candy, `strike`, `tick`), `Target`, `Struck`, `FightGame` |
| `humano/pose.ts`, `scripts/humano/check.mjs` | 4 | `toolPose`; the bat's clips `chargeA…smashC`; `batLine`; their checks |
| `jardin/gardener.tsx`, `parque/PickupsView.tsx` | 5 | `GardenerState.noTap` and the `ActClip` type; the bat seated in the fist |
| `parque/FightView.tsx`, `parque/FightFx.tsx` (new) | 5 | swings from clicks and the button, the hit sweep; scraps, bursts and candy drawn |
| `parque/faunaGame.tsx`, `fauna/Fauna.tsx`(+css), `parque/Hands.tsx`(+css) | 5 | the fight wired in, healing by the hour, timid residents; the health bar, stars and squash; the candy, X, 🏏 and 💥, resting cards |

---

### Task 1: Piñatas get hurt

**Files:**
- Create: `src/pinata/prototype/fauna/hurt.ts`, `src/pinata/prototype/fauna/hurt.test.ts`
- Modify: `src/pinata/prototype/fauna/kinds.ts`, `fauna/body.ts`, `fauna/wild.ts`, `fauna/population.ts`, `fauna/sim.ts`, `fauna/levels.test.ts`

**Interfaces:**
- Produces:
  - **Hurt rules (`hurt.ts`):**
    - `WOOD = 5.625`, and `damageOf(power, toughness) = power / toughness`.
    - `hitsToDaze(body, dazeAt, power)`.
    - `BURST = { seen: 60, area: 30 }`, `WAKE_AREA = 20`, `KNOCK = 1.2`, `STAGGER = 0.5`, `HIT_STOP = 0.06`.
    - `CANDY = { conejo: 3, gallo: 5, venado: 8 }`, and `candyOf(kind, level, rng)`: the base × level, ±20%, at least 1.
    - `THIN = { from: -40, to: -100 }` and `thinChance(rep)`.
    - `HITBOX: Record<PinataKey, { r, y }>`.
  - **Kinds and bodies:**
    - `Kind.clips.dazed`, and `Kind.bodyBySex` (the venado buck: `{ health: 1.3, toughness: 1.3 }`).
    - `BodyState` gains `'dazed'`.
    - `Wild.dazed`, `Wild.stagger` and `Wild.frozen` (s left of each).
    - `Remembered.hp?`: kept by `rememberOf` and restored by `revive`.
  - **Population:** `PopulationOptions.thin?(kind, x, z)`, and `Population.healMemory()`.
  - **The sim:**
    - `HitResult { kind: 'hit' | 'dazed' | 'burst'; id; wild; level; x; z }`.
    - `FaunaSim.hit(id, power, { smash?, from }) → HitResult | null`.
    - `knock(w, from, dist)`, `wake(w)` and `heal(share)`.
    - `cardAlong(from, dir, range) → Wild | null`.
    - `catchable(w)`: tame or dazed.
    - `catch(id, reach = CATCH_REACH)`: its `Caught` has `fought`, true when it was dazed.

- [ ] **Step 1: Write the failing tests.** Create `fauna/hurt.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Areas } from '../mundo/areas.ts'
import { BURST, CANDY, HIT_STOP, THIN, WAKE_AREA, WOOD, candyOf, hitsToDaze, thinChance } from './hurt.ts'
import { KINDS } from './kinds.ts'
import { type Ground, Population, RING } from './population.ts'
import { rng } from './rng.ts'
import { allRound } from './senses.ts'
import { FaunaSim } from './sim.ts'
import { TAME } from './trust.ts'
import { utilityBrain } from './utility.ts'
import { newWild, rememberOf, revive } from './wild.ts'

const meadow: Ground = { walkable: () => true, habitat: () => 'pradera' }
const sim = (areas = new Areas()) => new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 1, brain: utilityBrain, perception: allRound, areas })
const G = { x: 0, z: 0 }

test('the wooden bat dazes a level-1 conejo in 2 taps, a gallo in 4, a doe in 6 and a buck in 9', () => {
  const v = KINDS.venado
  const buck = { ...v.base.body, health: v.base.body.health * 1.3, toughness: v.base.body.toughness * 1.3 }
  assert.equal(hitsToDaze(KINDS.conejo.base.body, KINDS.conejo.catching.dazeAt, WOOD), 2)
  assert.equal(hitsToDaze(KINDS.gallo.base.body, KINDS.gallo.catching.dazeAt, WOOD), 4)
  assert.equal(hitsToDaze(v.base.body, v.catching.dazeAt, WOOD), 6)
  assert.equal(hitsToDaze(buck, v.catching.dazeAt, WOOD), 9)
  // a smash is about two taps
  assert.equal(hitsToDaze(KINDS.gallo.base.body, KINDS.gallo.catching.dazeAt, WOOD * 2), 2)
})

test('a buck is born sturdier than a doe (30% more health and toughness)', () => {
  const r = () => 0.5
  const buck = newWild(1, { ...KINDS.venado, sexes: ['macho'] }, G, G, r)
  const doe = newWild(2, { ...KINDS.venado, sexes: ['hembra'] }, G, G, r)
  assert.ok(Math.abs(buck.genes.body.health / doe.genes.body.health - 1.3) < 1e-9)
  assert.ok(Math.abs(buck.genes.body.toughness / doe.genes.body.toughness - 1.3) < 1e-9)
  assert.equal(buck.genes.body.speed, doe.genes.body.speed)
})

test('hits hurt it and cost trust, a hit-stop holds it, and at its daze line it is dazed and stands still', () => {
  const s = sim()
  const w = s.population.add(KINDS.gallo, { x: 1, z: 0 })
  w.fresh = false
  w.trust = 80
  const full = w.hp
  const first = s.hit(w.id, WOOD, { from: G })!
  assert.equal(first.kind, 'hit')
  assert.ok(w.hp < full)
  assert.equal(w.trust, 50)
  assert.equal(w.frozen, HIT_STOP)
  let last = first
  for (let i = 0; i < 10 && last.kind === 'hit'; i++) last = s.hit(w.id, WOOD, { from: G })!
  assert.equal(last.kind, 'dazed')
  assert.ok(w.hp <= w.genes.body.health * KINDS.gallo.catching.dazeAt)
  const at = { x: w.x, z: w.z }
  for (let i = 0; i < 10; i++) s.tick(0.1, 20, 20)
  assert.equal(w.state, 'dazed')
  assert.deepEqual({ x: w.x, z: w.z }, at)
})

test('a dazed piñata that wakes uncaught trusts the gardener not at all, and its area hears of it', () => {
  const areas = new Areas()
  const s = sim(areas)
  const w = s.population.add(KINDS.conejo, { x: 2, z: 0 })
  w.fresh = false
  while (s.hit(w.id, WOOD, { from: G })!.kind !== 'dazed');
  const before = areas.get('conejo', 2, 0)
  for (let t = 0; t < KINDS.conejo.catching.dazeSeconds + 0.5; t += 0.1) s.tick(0.1, 0, 0)
  assert.equal(w.dazed, 0)
  assert.equal(w.trust, 0)
  assert.ok(Math.abs(areas.get('conejo', 2, 0) - (before - WAKE_AREA)) < 1e-9)
  assert.notEqual(w.state, 'dazed')
})

test('at zero it bursts: gone, never remembered, and those that saw it and its area think far worse of you', () => {
  const areas = new Areas()
  const s = sim(areas)
  const w = s.population.add(KINDS.gallo, { x: 1, z: 0 })
  const seer = s.population.add(KINDS.gallo, { x: 3, z: 0 })
  for (const x of [w, seer]) {
    x.fresh = false
    x.trust = 90
    x.senses = { ...allRound.sense({ x: x.x, z: x.z, genes: x.genes, noticed: false, panic: 0, sinceHurt: Infinity, home: x.home, territory: 0, hp: x.hp, trust: x.trust }, s.gardener) }
  }
  w.touched = true
  s.population.memory.set(w.id, rememberOf(w))
  let r = s.hit(w.id, WOOD, { from: G })!
  while (r.kind !== 'burst') r = s.hit(w.id, WOOD, { from: G })!
  assert.equal(r.wild, 'gallo')
  assert.ok(!s.wilds.includes(w))
  assert.ok(!s.population.memory.has(w.id))
  assert.equal(s.hit(w.id, WOOD, { from: G }), null)
  // the seer saw every hit (a quarter each) and the burst
  assert.ok(seer.trust <= 90 - BURST.seen)
  assert.ok(areas.get('gallo', 0, 0) <= -BURST.area)
})

test('a smash knocks it back and staggers it', () => {
  const s = sim()
  const w = s.population.add(KINDS.venado, { x: 1, z: 0 })
  w.fresh = false
  s.hit(w.id, WOOD * 2, { smash: true, from: G })
  assert.ok(w.x > 2)
  assert.ok(w.stagger > 0)
})

test('a card catches a dazed piñata (a fought catch) or a tame one, within reach', () => {
  const s = sim()
  const d = s.population.add(KINDS.conejo, { x: 2, z: 0 })
  const t = s.population.add(KINDS.conejo, { x: 0, z: 2 })
  const n = s.population.add(KINDS.conejo, { x: -2, z: 0 })
  for (const w of [d, t, n]) w.fresh = false
  t.trust = TAME
  while (s.hit(d.id, WOOD, { from: G })!.kind !== 'dazed');
  assert.equal(s.catch(n.id), null)
  assert.equal(s.catch(d.id, 1), null)
  assert.equal(s.catch(d.id)?.fought, true)
  assert.equal(s.catch(t.id)?.fought, false)
})

test('a hurt piñata heals over a game day, is remembered hurt, and is whole again at the next dawn', () => {
  const s = sim()
  const w = s.population.add(KINDS.gallo, { x: 1, z: 0 })
  w.fresh = false
  s.hit(w.id, WOOD, { from: G })
  const hurt = w.hp
  s.heal(0.05)
  assert.ok(Math.abs(w.hp - (hurt + w.genes.body.health * 0.05)) < 1e-9)
  s.heal(2)
  assert.equal(w.hp, w.genes.body.health)
  w.hp = 10
  const m = rememberOf(w)
  assert.equal(m.hp, 10)
  assert.equal(revive(m, KINDS.gallo, rng(1)).hp, 10)
  assert.equal(rememberOf(revive({ ...m, hp: undefined }, KINDS.gallo, rng(1))).hp, undefined)
  const p = new Population({ kinds: [KINDS.gallo], cap: 1, ...RING }, rng(1))
  p.memory.set(m.id, m)
  p.healMemory()
  assert.equal(p.memory.get(m.id)!.hp, undefined)
})

test('burst candy is the kind’s base times its level, give or take a fifth', () => {
  for (let i = 0; i < 50; i++) {
    const r = rng(i)
    const c = candyOf('gallo', 3, r)
    assert.ok(c >= Math.round(CANDY.gallo * 3 * 0.8) && c <= Math.round(CANDY.gallo * 3 * 1.2), `${c}`)
  }
  assert.equal(candyOf('conejo', 1, () => 0), 2)
})

test('bursting many thins a kind out of an area', () => {
  assert.equal(thinChance(0), 0)
  assert.equal(thinChance(THIN.from), 0)
  assert.equal(thinChance(THIN.to), 1)
  assert.ok(Math.abs(thinChance((THIN.from + THIN.to) / 2) - 0.5) < 1e-9)
  const empty = new Population({ kinds: [KINDS.conejo], cap: 50, ...RING, thin: () => 1 }, rng(4))
  const full = new Population({ kinds: [KINDS.conejo], cap: 50, ...RING, thin: () => 0 }, rng(4))
  for (let i = 0; i < 40; i++) {
    empty.update(0, 0, meadow)
    full.update(0, 0, meadow)
  }
  assert.equal(empty.wilds.length, 0)
  assert.ok(full.wilds.length > 10)
})

test('a thrown card meets the nearest piñata on its line, within its range', () => {
  const s = sim()
  const a = s.population.add(KINDS.gallo, { x: 3, z: 0.2 })
  const b = s.population.add(KINDS.gallo, { x: 5, z: 0 })
  s.population.add(KINDS.gallo, { x: 2, z: 2 })
  assert.equal(s.cardAlong(G, { x: 1, z: 0 }, 8), a)
  assert.equal(s.cardAlong(G, { x: 1, z: 0 }, 2.5), null)
  assert.equal(s.cardAlong(G, { x: -1, z: 0 }, 8), null)
  a.x = 3
  a.z = 1
  assert.equal(s.cardAlong(G, { x: 1, z: 0 }, 8), b)
})
```

`Caught` gains `fought`, so the card test in `fauna/levels.test.ts` names it:

Edit 1 of 1 — find:

```ts

test('a caught piñata keeps its level on its card; a card from before levels is level 1', () => {
  const card = makeCard({ id: 3, kind: 'venado', sex: 'hembra', level: 5, genes: KINDS.venado.base, x: 0, z: 0 }, 2)
  assert.equal(card.level, 5)
  const [a, b] = normalizeDeck([card, { ...card, id: 4, level: undefined }])
```

replace with:

```ts

test('a caught piñata keeps its level on its card; a card from before levels is level 1', () => {
  const card = makeCard({ id: 3, kind: 'venado', sex: 'hembra', level: 5, genes: KINDS.venado.base, x: 0, z: 0, fought: false }, 2)
  assert.equal(card.level, 5)
  const [a, b] = normalizeDeck([card, { ...card, id: 4, level: undefined }])
```

- [ ] **Step 2: Run them and see them fail.** Run `pnpm test:fauna`. Expected: `ERR_MODULE_NOT_FOUND` for `./hurt.ts`.

- [ ] **Step 3: Create `fauna/hurt.ts`:**

```ts
// PROTOTYPE — how a piñata is hurt (docs/pinata-logic-and-behaviour.md, decisions 9, 99, 101, 104, 112, 114 and 118): a
// hit takes the bat's power over its toughness from its health; at its kind's daze line it's dazed (a card catches it
// then), and at zero it bursts into candy — its kind's base times its level, give or take a little — and is gone. A burst
// seen costs the others of its kind BURST.seen trust and its area BURST.area of its news, and an area whose news for a
// kind has sunk past THIN.from sees fewer of that kind appear. Each piñata's body is a sphere the bat must meet (HITBOX).
// Pure numbers and rules; sim.ts applies them.
import type { KindKey } from './kinds.ts'
import type { PinataKey } from './pinatas.ts'
import type { Rng } from './rng.ts'
import type { Body } from './stats.ts'

/** the wooden bat's power (the papelería's bats, decision 111, multiply it) */
export const WOOD = 5.625

/** the damage of a hit: the bat's power over the piñata's toughness */
export const damageOf = (power: number, toughness: number) => power / Math.max(0.05, toughness)

/** how many hits of `power` daze a piñata with this body (its health down to its kind's daze line) */
export const hitsToDaze = (body: Body, dazeAt: number, power: number) => Math.ceil((body.health * (1 - dazeAt)) / damageOf(power, body.toughness) - 1e-9)

/** what a burst costs: the trust of those of its kind that see it, and its area's news for its kind */
export const BURST = { seen: 60, area: 30 }
/** what a dazed piñata that wakes uncaught tells its area of the gardener (its news for its kind drops by this) */
export const WAKE_AREA = 20
/** a smash's knockback (m) and the stagger it leaves (s), and the hit-stop on every hit (s) */
export const KNOCK = 1.2
export const STAGGER = 0.5
export const HIT_STOP = 0.06

/** candy from a burst, by kind (times its level) */
export const CANDY: Record<KindKey, number> = { conejo: 3, gallo: 5, venado: 8 }

/** the candy a burst spills: the kind's base × its level, ±20%, at least 1 */
export function candyOf(kind: KindKey, level: number, r: Rng): number {
  return Math.max(1, Math.round(CANDY[kind] * level * (0.8 + r() * 0.4)))
}

/** an area's news for a kind below `from` starts thinning that kind out there, until none appear at `to` */
export const THIN = { from: -40, to: -100 }

/** the chance a group of a kind isn't placed where its area's news is `rep` (0 above THIN.from, 1 at THIN.to) */
export function thinChance(rep: number): number {
  return Math.min(1, Math.max(0, (THIN.from - rep) / (THIN.from - THIN.to)))
}

/** each piñata's body as the bat meets it: a sphere of radius `r` whose centre is `y` over where it stands (m) */
export const HITBOX: Record<PinataKey, { r: number; y: number }> = {
  conejo: { r: 0.3, y: 0.25 },
  gallo: { r: 0.35, y: 0.5 },
  venado: { r: 0.55, y: 0.95 },
  monarca: { r: 0.3, y: 0.9 },
  cerdo: { r: 0.45, y: 0.4 },
  ajolote: { r: 0.3, y: 0.15 },
  tortuga: { r: 0.45, y: 0.3 },
}
```

- [ ] **Step 4: Edit `fauna/kinds.ts`** (the dazed clip, the buck's body, the venado's toughness):

Edit 1 of 7 — find:

```ts
// conejo, the gallo and the venado. Every kind has a value for every stat (stats.ts), its catching values, the
// territory it defends, where it appears, its clips and its type. Values are first guesses, to tune in the debug panel.
import type { Catching, Genes, Temperament } from './stats.ts'

export type KindKey = 'conejo' | 'gallo' | 'venado'
```

replace with:

```ts
// conejo, the gallo and the venado. Every kind has a value for every stat (stats.ts), its catching values, the
// territory it defends, where it appears, its clips and its type. Values are first guesses, to tune in the debug panel.
import type { Body, Catching, Genes, Temperament } from './stats.ts'

export type KindKey = 'conejo' | 'gallo' | 'venado'
```

Edit 2 of 7 — find:

```ts
  eat: string
  alert: string
}

```

replace with:

```ts
  eat: string
  alert: string
  /** dazed (decision 108: its idle until its own dazed clip is picked, with stars over it) */
  dazed: string
}

```

Edit 3 of 7 — find:

```ts
  /** added to the base temperament by sex (the buck is bolder than the doe) */
  bySex?: Partial<Record<Sex, Partial<Temperament>>>
  /** the sexes it comes in (the model differs only for the venado) */
  sexes: Sex[]
```

replace with:

```ts
  /** added to the base temperament by sex (the buck is bolder than the doe) */
  bySex?: Partial<Record<Sex, Partial<Temperament>>>
  /** its base body times these by sex (the buck is sturdier than the doe, decision 112) */
  bodyBySex?: Partial<Record<Sex, Partial<Body>>>
  /** the sexes it comes in (the model differs only for the venado) */
  sexes: Sex[]
```

Edit 4 of 7 — find:

```ts
    group: [2, 4],
    walkShare: 0.2,
    clips: { idle: 'idle', walk: 'walk', run: 'hop', eat: 'eat', alert: 'idle' },
    runClipSpeed: 1,
    scale: 1,
```

replace with:

```ts
    group: [2, 4],
    walkShare: 0.2,
    clips: { idle: 'idle', walk: 'walk', run: 'hop', eat: 'eat', alert: 'idle', dazed: 'idle' },
    runClipSpeed: 1,
    scale: 1,
```

Edit 5 of 7 — find:

```ts
    group: [1, 3],
    walkShare: 0.3,
    clips: { idle: 'idle', walk: 'walk', run: 'walk', eat: 'eat', alert: 'idle' },
    runClipSpeed: 2.2,
    scale: 1,
```

replace with:

```ts
    group: [1, 3],
    walkShare: 0.3,
    clips: { idle: 'idle', walk: 'walk', run: 'walk', eat: 'eat', alert: 'idle', dazed: 'idle' },
    runClipSpeed: 2.2,
    scale: 1,
```

Edit 6 of 7 — find:

```ts
    base: {
      temperament: { boldness: 0.35, curiosity: 0.75, aggression: 0.3, sociability: 0.6, vigilance: 0.7, appetite: 0.55 },
      body: { health: 45, speed: 6.2, strength: 1.4, toughness: 1.2 },
    },
    bySex: { macho: { boldness: 0.2, aggression: 0.3 } },
    sexes: ['macho', 'hembra'],
    catching: { dazeAt: 0.3, dazeSeconds: 3 },
```

replace with:

```ts
    base: {
      temperament: { boldness: 0.35, curiosity: 0.75, aggression: 0.3, sociability: 0.6, vigilance: 0.7, appetite: 0.55 },
      body: { health: 45, speed: 6.2, strength: 1.4, toughness: 0.95 },
    },
    bySex: { macho: { boldness: 0.2, aggression: 0.3 } },
    bodyBySex: { macho: { health: 1.3, toughness: 1.3 } },
    sexes: ['macho', 'hembra'],
    catching: { dazeAt: 0.3, dazeSeconds: 3 },
```

Edit 7 of 7 — find:

```ts
    group: [1, 3],
    walkShare: 0.22,
    clips: { idle: 'idle', walk: 'walk', run: 'bound', eat: 'eat', alert: 'idle' },
    runClipSpeed: 1,
    scale: 1,
```

replace with:

```ts
    group: [1, 3],
    walkShare: 0.22,
    clips: { idle: 'idle', walk: 'walk', run: 'bound', eat: 'eat', alert: 'idle', dazed: 'idle' },
    runClipSpeed: 1,
    scale: 1,
```

`fauna/body.ts`:

Edit 1 of 1 — find:

```ts
import type { Rng } from './rng.ts'

export type BodyState = 'idle' | 'walk' | 'run' | 'eat' | 'alert'

export interface MoveWorld {
```

replace with:

```ts
import type { Rng } from './rng.ts'

export type BodyState = 'idle' | 'walk' | 'run' | 'eat' | 'alert' | 'dazed'

export interface MoveWorld {
```

`fauna/wild.ts` (dazed, staggered and frozen; remembered hurt; the buck's body at birth):

Edit 1 of 7 — find:

```ts
// PROTOTYPE — one wild piñata: its kind, sex, level and genes, its body (a Mover), what it's doing and why, and the log
// of its changes of mind that the debug panel shows. It thinks a few times a second (THINK), not every frame. Its level
// (decision 74) grows its body a tenth a level, baked into its genes when it appears.
import type { Mover, Point } from './body.ts'
import type { Brain, Decision, Intent } from './brain.ts'
```

replace with:

```ts
// PROTOTYPE — one wild piñata: its kind, sex, level and genes, its body (a Mover), what it's doing and why, and the log
// of its changes of mind that the debug panel shows. It thinks a few times a second (THINK), not every frame. Its level
// (decision 74) grows its body a tenth a level, baked into its genes when it appears. Hit (hurt.ts), it can be staggered,
// held still a moment by the hit-stop, and dazed.
import type { Mover, Point } from './body.ts'
import type { Brain, Decision, Intent } from './brain.ts'
```

Edit 2 of 7 — find:

```ts
  level: number
  genes: Genes
  hp: number
  /** where its group appeared */
  home: Point
```

replace with:

```ts
  level: number
  genes: Genes
  /** its health now (hurt.ts; it heals over a game day) */
  hp: number
  /** s left dazed (0: not): it stands still, and a card catches it */
  dazed: number
  /** s left staggered by a smash (it doesn't move), and held still by a hit's hit-stop */
  stagger: number
  frozen: number
  /** where its group appeared */
  home: Point
```

Edit 3 of 7 — find:

```ts
  /** it has turned tame before (a save from before this has none: false) */
  tamed?: boolean
  home: Point
}

export const rememberOf = (w: Wild): Remembered => ({ id: w.id, kind: w.kind, sex: w.sex, level: w.level, genes: w.genes, trust: w.trust, tamed: w.tamed, home: w.home })

/** a remembered piñata back at its home: the same individual, trust and all */
```

replace with:

```ts
  /** it has turned tame before (a save from before this has none: false) */
  tamed?: boolean
  /** its health when it went, if hurt (none: full; it's whole again at the next dawn, decision 118) */
  hp?: number
  home: Point
}

export const rememberOf = (w: Wild): Remembered => ({
  id: w.id,
  kind: w.kind,
  sex: w.sex,
  level: w.level,
  genes: w.genes,
  trust: w.trust,
  tamed: w.tamed,
  ...(w.hp < w.genes.body.health ? { hp: w.hp } : {}),
  home: w.home,
})

/** a remembered piñata back at its home: the same individual, trust and all */
```

Edit 4 of 7 — find:

```ts
  w.level = m.level ?? 1
  w.genes = m.genes
  w.hp = m.genes.body.health
  w.trust = m.trust
  w.tamed = m.tamed ?? false
```

replace with:

```ts
  w.level = m.level ?? 1
  w.genes = m.genes
  w.hp = Math.min(m.genes.body.health, m.hp ?? m.genes.body.health)
  w.trust = m.trust
  w.tamed = m.tamed ?? false
```

Edit 5 of 7 — find:

```ts
}

/** a new wild piñata of `kind` at `level`: its sex and genes rolled, its body grown by its level */
export function newWild(id: number, kind: Kind, at: Point, home: Point, r: Rng, level = 1): Wild {
  const sex = kind.sexes[Math.floor(r() * kind.sexes.length)] ?? 'macho'
```

replace with:

```ts
}

/** a new wild piñata of `kind` at `level`: its sex and genes rolled, its body its sex's and grown by its level */
export function newWild(id: number, kind: Kind, at: Point, home: Point, r: Rng, level = 1): Wild {
  const sex = kind.sexes[Math.floor(r() * kind.sexes.length)] ?? 'macho'
```

Edit 6 of 7 — find:

```ts
  const temperament = { ...kind.base.temperament }
  for (const k of TEMPERAMENT) temperament[k] = clamp01(temperament[k] + (shift[k] ?? 0))
  const genes = vary({ temperament, body: kind.base.body }, r)
  for (const k of Object.keys(genes.body) as (keyof Genes['body'])[]) genes.body[k] *= bodyScale(level)
  return {
```

replace with:

```ts
  const temperament = { ...kind.base.temperament }
  for (const k of TEMPERAMENT) temperament[k] = clamp01(temperament[k] + (shift[k] ?? 0))
  const body = { ...kind.base.body }
  for (const [k, f] of Object.entries(kind.bodyBySex?.[sex] ?? {}) as [keyof Genes['body'], number][]) body[k] *= f
  const genes = vary({ temperament, body }, r)
  for (const k of Object.keys(genes.body) as (keyof Genes['body'])[]) genes.body[k] *= bodyScale(level)
  return {
```

Edit 7 of 7 — find:

```ts
    genes,
    hp: genes.body.health,
    home,
    x: at.x,
```

replace with:

```ts
    genes,
    hp: genes.body.health,
    dazed: 0,
    stagger: 0,
    frozen: 0,
    home,
    x: at.x,
```

`fauna/population.ts` (thinning, and the remembered made whole):

Edit 1 of 4 — find:

```ts
// (docs/pinata-logic-and-behaviour.md, decision 13). At most `cap` at once: 10–15 near you on a phone.
import type { MoveWorld, Point } from './body.ts'
import type { Habitat, Kind } from './kinds.ts'
import { type Rng, between } from './rng.ts'
import { type Remembered, type Wild, newWild, rememberOf, revive } from './wild.ts'
```

replace with:

```ts
// (docs/pinata-logic-and-behaviour.md, decision 13). At most `cap` at once: 10–15 near you on a phone.
import type { MoveWorld, Point } from './body.ts'
import type { Habitat, Kind, KindKey } from './kinds.ts'
import { type Rng, between } from './rng.ts'
import { type Remembered, type Wild, newWild, rememberOf, revive } from './wild.ts'
```

Edit 2 of 4 — find:

```ts
  /** the level of a piñata appearing with its home here (none: 1) */
  levelAt?: (home: Point, r: Rng) => number
}

```

replace with:

```ts
  /** the level of a piñata appearing with its home here (none: 1) */
  levelAt?: (home: Point, r: Rng) => number
  /** the chance a group of this kind isn't placed here (bursting thins a kind out of an area, decision 114; none: 0) */
  thin?: (kind: KindKey, x: number, z: number) => number
}

```

Edit 3 of 4 — find:

```ts
  }

  /** remembered piñatas from a save; new ones get ids past theirs */
  restoreMemory(list: readonly Remembered[]) {
```

replace with:

```ts
  }

  /** a new day: the remembered piñatas are whole again (decision 118) */
  healMemory() {
    for (const m of this.memory.values()) delete m.hp
  }

  /** remembered piñatas from a save; new ones get ids past theirs */
  restoreMemory(list: readonly Remembered[]) {
```

Edit 4 of 4 — find:

```ts
    const kind = h === null ? null : pickKind(kinds, h, this.r)
    if (!kind) return changed
    const n = Math.min(room, between(this.r, kind.group[0], kind.group[1]))
    for (let i = 0; i < n; i++) {
```

replace with:

```ts
    const kind = h === null ? null : pickKind(kinds, h, this.r)
    if (!kind) return changed
    const thin = this.opts.thin?.(kind.key, spot.x, spot.z) ?? 0
    if (thin > 0 && this.r() < thin) return changed
    const n = Math.min(room, between(this.r, kind.group[0], kind.group[1]))
    for (let i = 0; i < n; i++) {
```

`fauna/sim.ts` (hits, the daze and its waking, bursting, healing, the card's line, catching the dazed):

Edit 1 of 7 — find:

```ts
// alarms spread, each piñata senses and thinks a few times a second (its Perception and Brain, both swappable; a tame
// one just follows), eats what it's offered or finds on the ground, and its body moves every frame, bodies easing
// apart where they bump. Fauna.tsx draws it; the page hands it the gardener's bag through `spend`.
import { Areas } from '../mundo/areas.ts'
import { type Soft, separate } from '../mundo/collide.ts'
```

replace with:

```ts
// alarms spread, each piñata senses and thinks a few times a second (its Perception and Brain, both swappable; a tame
// one just follows), eats what it's offered or finds on the ground, and its body moves every frame, bodies easing
// apart where they bump. The gardener's bat hurts it (`hit`, by hurt.ts' rules): a hit-stop holds it a moment, a smash
// knocks it back and staggers it, at its daze line it's dazed (a card catches it, `catch`), and at zero it bursts. A
// dazed one that wakes uncaught flees, trusting the gardener not at all, and its area hears of it. Hurt, it heals over
// a game day (`heal`). Fauna.tsx draws it; the page hands it the gardener's bag through `spend`.
import { Areas } from '../mundo/areas.ts'
import { type Soft, separate } from '../mundo/collide.ts'
```

Edit 2 of 7 — find:

```ts
import type { Genes } from './stats.ts'
import { clamp01 } from './stats.ts'
import { HIT, SCARE, TAME, WITNESS, biteTrust, clampTrust, handTrust } from './trust.ts'
import { THINK, type Wild, selfOf, think } from './wild.ts'
```

replace with:

```ts
import type { Genes } from './stats.ts'
import { clamp01 } from './stats.ts'
import { BURST, HITBOX, HIT_STOP, KNOCK, STAGGER, WAKE_AREA, damageOf, thinChance } from './hurt.ts'
import { HIT, SCARE, TAME, WITNESS, biteTrust, clampTrust, handTrust } from './trust.ts'
import { THINK, type Wild, selfOf, think } from './wild.ts'
```

Edit 3 of 7 — find:

```ts
  level: number
  genes: Genes
  x: number
  z: number
```

replace with:

```ts
  level: number
  genes: Genes
  x: number
  z: number
  /** it was dazed in a fight when the card caught it (a win, decision 101) */
  fought: boolean
}

/** what a hit did: hurt it, dazed it, or burst it (gone: the page spills its candy where it stood) */
export interface HitResult {
  kind: 'hit' | 'dazed' | 'burst'
  id: number
  wild: KindKey
  level: number
  x: number
  z: number
```

Edit 4 of 7 — find:

```ts
    this.perception = o.perception
    this.areas = o.areas ?? new Areas()
    this.population = new Population({ kinds: o.kinds, cap: o.cap, ...RING, levelAt: o.levelAt }, this.r)
  }

```

replace with:

```ts
    this.perception = o.perception
    this.areas = o.areas ?? new Areas()
    const thin = (k: KindKey, x: number, z: number) => thinChance(this.areas.get(k, x, z))
    this.population = new Population({ kinds: o.kinds, cap: o.cap, ...RING, levelAt: o.levelAt, thin }, this.r)
  }

```

Edit 5 of 7 — find:

```ts
      w.sinceHurt += dt
      w.biteIn -= dt
      const heard = heed(w, this.alarms, this.now, dt)
      w.panic = heard.panic
```

replace with:

```ts
      w.sinceHurt += dt
      w.biteIn -= dt
      // held still by a hit's hit-stop; dazed where it stands until it wakes; staggered by a smash
      if (w.frozen > 0) {
        w.frozen -= dt
        continue
      }
      if (w.dazed > 0) {
        w.state = 'dazed'
        if ((w.dazed -= dt) <= 0) this.wake(w)
        continue
      }
      if (w.stagger > 0) {
        w.stagger -= dt
        w.state = 'alert'
        continue
      }
      const heard = heed(w, this.alarms, this.now, dt)
      w.panic = heard.panic
```

Edit 6 of 7 — find:

```ts
  }

  /** as if the gardener had just hit it (the panel's button, until fighting exists): it thinks at once */
  startle(id: number) {
    const w = this.population.wilds.find((x) => x.id === id)
```

replace with:

```ts
  }

  /**
   * The gardener's bat meets piñata `id` with `power` (a smash knocks it back from `from` and staggers it): its health
   * drops by the damage (hurt.ts), and it's charged a hit's trust, seen by its kind. Crossing its kind's daze line it's
   * dazed; at zero it bursts: gone, never remembered, and those of its kind that saw it, and its area, think far worse
   * of the gardener. Null if it isn't there (or already burst).
   */
  hit(id: number, power: number, o: { smash?: boolean; from: Point }): HitResult | null {
    const w = this.population.wilds.find((x) => x.id === id)
    if (!w || w.hp <= 0) return null
    const kind = KINDS[w.kind]
    const line = w.genes.body.health * kind.catching.dazeAt
    const was = w.hp
    w.hp = Math.max(0, w.hp - damageOf(power, w.genes.body.toughness))
    w.frozen = HIT_STOP
    w.sinceHurt = 0
    w.nextThink = this.now
    this.scared(w, HIT)
    const res = (k: HitResult['kind']): HitResult => ({ kind: k, id: w.id, wild: w.kind, level: w.level, x: w.x, z: w.z })
    if (w.hp <= 0) {
      this.population.wilds.splice(this.population.wilds.indexOf(w), 1)
      this.population.memory.delete(w.id)
      this.version++
      this.witness(w, -BURST.seen)
      this.areas.add(w.kind, w.home.x, w.home.z, -BURST.area)
      return res('burst')
    }
    if (o.smash) {
      this.knock(w, o.from, KNOCK)
      w.stagger = STAGGER
    }
    if (was > line && w.hp <= line) {
      w.dazed = kind.catching.dazeSeconds
      w.state = 'dazed'
      return res('dazed')
    }
    return res('hit')
  }

  /** shoved `dist` m straight away from `from`, as far as the ground lets it (checked every 0.2 m) */
  knock(w: Wild, from: Point, dist: number) {
    const d = Math.hypot(w.x - from.x, w.z - from.z)
    const ux = d > 1e-6 ? (w.x - from.x) / d : 1
    const uz = d > 1e-6 ? (w.z - from.z) / d : 0
    for (let s = 0.2; s <= dist + 1e-9; s += 0.2) {
      const x = w.x + ux * 0.2
      const z = w.z + uz * 0.2
      if (!this.ground.walkable(x, z)) break
      w.x = x
      w.z = z
    }
  }

  /** a dazed piñata comes to, uncaught: it trusts the gardener not at all, flees, and its area hears of it */
  wake(w: Wild) {
    w.dazed = 0
    w.trust = 0
    w.sinceHurt = 0
    w.nextThink = this.now
    w.touched = true
    this.areas.add(w.kind, w.home.x, w.home.z, -WAKE_AREA)
    this.alarms.push(raise(w, this.now))
  }

  /** `share` of a game day has passed: each hurt piñata heals that share of its health */
  heal(share: number) {
    for (const w of this.population.wilds) if (w.hp > 0) w.hp = Math.min(w.genes.body.health, w.hp + w.genes.body.health * share)
  }

  /** as if the gardener had just hit it (the panel's button): it thinks at once */
  startle(id: number) {
    const w = this.population.wilds.find((x) => x.id === id)
```

Edit 7 of 7 — find:

```ts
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

```

replace with:

```ts
  }

  /** the first piñata a card thrown from `from` along `dir` (a unit vector) meets within `range` m: the nearest whose
   * body (HITBOX, seen from above) the card's line passes through; null if it meets none */
  cardAlong(from: Point, dir: Point, range: number): Wild | null {
    let best: Wild | null = null
    let near = range
    for (const w of this.population.wilds) {
      const dx = w.x - from.x
      const dz = w.z - from.z
      const along = dx * dir.x + dz * dir.z
      if (along < 0 || along > near) continue
      const off = Math.abs(dx * dir.z - dz * dir.x)
      if (off > HITBOX[w.kind].r) continue
      near = along
      best = w
    }
    return best
  }

  /** whether a card catches it now: tame, or dazed in a fight */
  catchable(w: Wild) {
    return w.trust >= TAME || w.dazed > 0
  }

  /** a card meets piñata `id` within `reach` of the gardener (E: CATCH_REACH; a thrown card: however far it flew): it's
   * caught (gone from the park) and returned for its card; null if it isn't tame or dazed, or is too far */
  catch(id: number, reach = CATCH_REACH): Caught | null {
    const w = this.population.wilds.find((x) => x.id === id)
    const g = this.gardener
    if (!w || !this.catchable(w) || Math.hypot(g.x - w.x, g.z - w.z) > reach) return null
    this.population.wilds.splice(this.population.wilds.indexOf(w), 1)
    this.version++
    return { id: w.id, kind: w.kind, sex: w.sex, level: w.level, genes: w.genes, x: w.x, z: w.z, fought: w.dazed > 0 }
  }

```

- [ ] **Step 5: Run the checks.** `pnpm test:fauna` should give `ℹ pass 213`, `ℹ fail 0`. `node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep -E "fauna/|mundo/|parque/|jardin/|humano/|vestidor/"` should print nothing.

- [ ] **Step 6: Commit**

```bash
git add src/pinata/prototype/fauna/hurt.ts src/pinata/prototype/fauna/hurt.test.ts src/pinata/prototype/fauna/kinds.ts src/pinata/prototype/fauna/body.ts src/pinata/prototype/fauna/wild.ts src/pinata/prototype/fauna/population.ts src/pinata/prototype/fauna/sim.ts src/pinata/prototype/fauna/levels.test.ts
git commit -m "Fauna: piñatas get hurt — a hit takes the bat's power over a piñata's toughness from its health, dazed at its kind's daze line (it stands still, and a card catches it, thrown from afar along its line or pressed up close) and burst at zero (gone for good, never remembered, and those of its kind that saw it and its area think far worse of you, so bursting many thins a kind out of an area); a smash knocks it back and staggers it, every hit holds it a moment, a dazed one that wakes uncaught flees trusting you not at all and its area hears of it, the hurt heal over a game day and are remembered hurt until the next dawn, the buck is 30% sturdier than the doe (the venado's toughness 0.95, so a doe dazes in 6 taps of the wooden bat and a buck in 9, a gallo in 4, a conejo in 2), and each piñata's body is a sphere the bat must meet (213 tests, tsc clean)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: The bat and the hands

**Files:**
- Create: `src/pinata/prototype/mundo/bat.ts`, `src/pinata/prototype/mundo/bat.test.ts`
- Modify: `src/pinata/prototype/mundo/items.ts`, `parque/foodPieces.ts`, `fauna/deck.ts`, `fauna/deck.test.ts`, `mundo/controls.ts`, `mundo/controls.test.ts`, `mundo/feeding.ts`, `mundo/feeding.test.ts`

**Interfaces:**
- Consumes (Task 1): `WOOD`, `sim.catchable(w)`, `sim.catch(id, reach)` with `fought`, `sim.cardAlong(from, dir, range)`.
- Produces:
  - **The bat (`bat.ts`):**
    - `SWING = { tap: { wind: 0.15, strike: 0.1, recover: 0.35 }, smash: { wind: 0.08, strike: 0.12, recover: 0.7 } }`.
    - `CHARGE = 0.6`, `SMASH = 2`, `BAT_R = 0.06`.
    - `Golpe = 'A' | 'B' | 'C'`, `GOLPES`, and `FightClip` (`charge|swing|smash` + a look).
    - `swingDur(kind)`.
    - `class Bat`: `phase` (`rest|charge|swing`), `kind`, `t`, `hit: Set<string>`, `press()`, `release() → 'tap' | 'smash' | null`, `cancel()`, `charged`, `striking`, `power(bat = WOOD)`, `tick(dt)`.
    - `V3`, `segDist2(p, a, b)` and `sweptHits(a0, b0, a1, b1, c, r, steps = 4)`.
  - **The bat item:**
    - `ItemKey` gains `'bate'`, first in `ITEMS`; a new bag (and an older save's) holds 1.
    - `foodPiece('bate')`, with `BAT_TIP = 0.74`: the bat's origin is the right fist's grip, and the handle runs up +y.
  - **The deck:** `Card.rest?` (a game day), and `tryCatch(sim, bag, deck, id, day, reach?)` returns `{ ok: true, card, fought }`.
  - **E's choices:** `ReachCtx.catchable` (it was `tame`).
  - **The hands:**
    - `ActClip`, the hand clips plus `FightClip`, and `Hands.act.clip: ActClip`.
    - `CARD_RANGE = 8`, `CARD_SPEED = 14`.
    - `Feeding.before`, `caught(card, fought, at)`, `throwCard()` (R with a card in hand) and `swapBat()` (X).
    - The sim's hand is `'bat'` while the bat is held.

- [ ] **Step 1: Write the failing tests.** Create `mundo/bat.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { WOOD } from '../fauna/hurt.ts'
import { BAT_R, Bat, CHARGE, SMASH, SWING, segDist2, sweptHits, swingDur } from './bat.ts'

/** runs the bat `s` seconds in 1/60 s steps, noting when it could hit */
function run(b: Bat, s: number) {
  const striking: number[] = []
  for (let t = 0; t < s; t += 1 / 60) {
    b.tick(1 / 60)
    if (b.striking) striking.push(b.t)
  }
  return striking
}

test('pressed and let go at once it is a tap: a wind-up, a strike when it can hit, a recovery, then rest', () => {
  const b = new Bat()
  assert.equal(b.press(), true)
  assert.equal(b.press(), false)
  run(b, 0.1)
  assert.equal(b.release(), 'tap')
  assert.equal(b.power(), WOOD)
  const hits = run(b, swingDur('tap') + 0.05)
  assert.ok(hits.length > 0)
  assert.ok(Math.min(...hits) >= SWING.tap.wind - 1e-9)
  assert.ok(Math.max(...hits) < SWING.tap.wind + SWING.tap.strike)
  assert.equal(b.phase, 'rest')
  assert.equal(b.release(), null)
})

test('held CHARGE seconds it is a smash, twice the power, with a longer recovery', () => {
  const b = new Bat()
  b.press()
  run(b, CHARGE - 0.05)
  assert.equal(b.charged, false)
  run(b, 0.1)
  assert.equal(b.charged, true)
  assert.equal(b.release(), 'smash')
  assert.equal(b.power(), WOOD * SMASH)
  assert.ok(swingDur('smash') > swingDur('tap'))
  run(b, swingDur('smash') - 0.05)
  assert.equal(b.phase, 'swing')
  run(b, 0.1)
  assert.equal(b.phase, 'rest')
})

test('a new swing forgets what the last one hit; a cancelled charge swings nothing', () => {
  const b = new Bat()
  b.press()
  b.release()
  b.hit.add('w:1')
  run(b, 1)
  b.press()
  b.release()
  assert.equal(b.hit.size, 0)
  run(b, 1)
  b.press()
  b.cancel()
  assert.equal(b.phase, 'rest')
})

test('the bat meets a body it passes through between two frames, its own thickness counted', () => {
  const c = { x: 1, y: 0.5, z: 0 }
  assert.equal(segDist2(c, { x: 1, y: 0, z: 0 }, { x: 1, y: 1, z: 0 }), 0)
  assert.ok(Math.abs(segDist2(c, { x: 0, y: 0, z: 0 }, { x: 0, y: 2, z: 0 }) - 1) < 1e-9)
  // swept from behind it (z −1) to past it (z +1): the frames either side miss, the path meets it
  const a0 = { x: 0.5, y: 0.5, z: -1 }
  const b0 = { x: 1.5, y: 0.5, z: -1 }
  const a1 = { x: 0.5, y: 0.5, z: 1 }
  const b1 = { x: 1.5, y: 0.5, z: 1 }
  assert.ok(segDist2(c, a0, b0) > 0.3 ** 2 && segDist2(c, a1, b1) > 0.3 ** 2)
  assert.equal(sweptHits(a0, b0, a1, b1, c, 0.3), true)
  // too high over it
  const up = (p: typeof c) => ({ ...p, y: p.y + 0.3 + BAT_R + 0.05 + 0.3 })
  assert.equal(sweptHits(up(a0), up(b0), up(a1), up(b1), c, 0.3), false)
})
```

`fauna/deck.test.ts` (a resting card is kept from a save):

Edit 1 of 1 — find:

```ts
  assert.equal(c!.name, 'La Tortuga')
})
```

replace with:

```ts
  assert.equal(c!.name, 'La Tortuga')
})

test('a card resting after a beating keeps its day of rest from a save', () => {
  const genes = KINDS.gallo.base
  const [c, d] = normalizeDeck([
    { id: 1, kind: 'gallo', sex: 'macho', genes, caught: { day: 0, x: 0, z: 0 }, rest: 4 },
    { id: 2, kind: 'gallo', sex: 'macho', genes, caught: { day: 0, x: 0, z: 0 }, rest: 'soon' },
  ])
  assert.equal(c!.rest, 4)
  assert.equal(d!.rest, undefined)
})
```

`mundo/controls.test.ts` (the bat comes first in the bag, and E's list is the catchable):

Edit 1 of 2 — find:

```ts
import { SEEDS, addItem, newBag } from './items.ts'

const ctx = (over: Partial<ReachCtx>): ReachCtx => ({ at: { x: 0, z: 0 }, hand: null, pickups: [], tame: [], trees: [], comedero: null, ...over })

test('nothing in reach does nothing', () => {
```

replace with:

```ts
import { SEEDS, addItem, newBag } from './items.ts'

const ctx = (over: Partial<ReachCtx>): ReachCtx => ({ at: { x: 0, z: 0 }, hand: null, pickups: [], catchable: [], trees: [], comedero: null, ...over })

test('nothing in reach does nothing', () => {
```

Edit 2 of 2 — find:

```ts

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
```

replace with:

```ts

test('with a blank card in hand, E throws it at a tame piñata in reach before anything else', () => {
  const c = ctx({ hand: 'carta', catchable: [{ id: 4, x: 2.5, z: 0 }], pickups: [{ id: 'p', x: 0.2, z: 0 }] })
  assert.deepEqual(chooseE(c), { kind: 'catch', id: 4 })
  assert.deepEqual(chooseE({ ...c, hand: 'maiz' }), { kind: 'pick', id: 'p' })
  assert.deepEqual(chooseE({ ...c, catchable: [{ id: 4, x: REACH.catch + 1, z: 0 }] }), { kind: 'pick', id: 'p' })
})

test('Q cycles through what the bag holds, round to the start', () => {
  const bag = newBag()
  assert.equal(cycleHand(bag, null), 'bate')
  bag.bate = 0
  for (const k of SEEDS) bag[k] = 0
  addItem(bag, 'maiz', 2)
```

`mundo/feeding.test.ts`. R with a card now throws it, so the R test holds out a seed pouch. The bat comes first when cycling. New tests cover the swap, E on a dazed piñata, and R's throw:

Edit 1 of 3 — find:

```ts
test('R holds out nothing that is not a food, and an emptied stack stops the offer', () => {
  const { f, partida, sim } = game()
  f.choose('carta')
  f.holdR(true)
  assert.equal(sim.offering, false)
```

replace with:

```ts
test('R holds out nothing that is not a food, and an emptied stack stops the offer', () => {
  const { f, partida, sim } = game()
  f.choose('semillaMaiz')
  f.holdR(true)
  assert.equal(sim.offering, false)
```

Edit 2 of 3 — find:

```ts
  for (const k of SEEDS) partida.bag[k] = 0
  addItem(partida.bag, 'trebol', 1)
  f.cycle()
  assert.equal(f.hand, 'trebol')
```

replace with:

```ts
  for (const k of SEEDS) partida.bag[k] = 0
  addItem(partida.bag, 'trebol', 1)
  f.cycle()
  assert.equal(f.hand, 'bate')
  f.cycle()
  assert.equal(f.hand, 'trebol')
```

Edit 3 of 3 — find:

```ts
  assert.equal(f.said, 'It went off')
})
```

replace with:

```ts
  assert.equal(f.said, 'It went off')
})

test('X swaps straight to the bat and back to what was held; the piñatas see the bat', () => {
  const { f, sim } = game()
  f.choose('carta')
  f.swapBat()
  assert.equal(f.hand, 'bate')
  assert.equal(sim.hand, 'bat')
  f.swapBat()
  assert.equal(f.hand, 'carta')
  assert.equal(sim.hand, null)
})

test('E with a card by a dazed piñata catches it: a catch and a win', () => {
  const earned: string[] = []
  const { f, partida, sim } = game({ xp: (w) => void earned.push(w) })
  const w = sim.population.add(KINDS.gallo, { x: 2, z: 0 })
  run(f, 0.1)
  w.dazed = 2
  f.game.pickups.take('tuna:0')
  f.choose('carta')
  f.pressE()
  run(f, TIMINGS.throw.release + 0.05)
  assert.equal(partida.deck.length, 1)
  assert.deepEqual(earned, ['catch', 'fightWin'])
})

test('R throws a card straight ahead: it catches the dazed piñata on its line, and a miss spends it', () => {
  const { f, partida, sim } = game()
  const w = sim.population.add(KINDS.gallo, { x: 6, z: 0 })
  run(f, 0.1)
  w.dazed = 5
  f.choose('carta')
  f.holdR(true)
  assert.equal(f.game.gardener.act?.clip, 'throw')
  run(f, TIMINGS.throw.release + 0.05)
  assert.equal(partida.deck.length, 1)
  assert.equal(partida.bag.carta, 4)
  assert.ok(f.flights.some((x) => x.item === 'carta'))
  run(f, 1)
  // nothing on its line now: the card flies and is spent
  f.holdR(true)
  run(f, TIMINGS.throw.release + 0.05)
  assert.equal(partida.bag.carta, 3)
  assert.equal(partida.deck.length, 1)
  assert.match(f.said, /spent/)
  run(f, 1)
  // a piñata on its line that is neither tame nor dazed shrugs it off: spent too
  sim.population.add(KINDS.gallo, { x: 4, z: 0 })
  run(f, 0.05)
  f.holdR(true)
  run(f, TIMINGS.throw.release + 0.05)
  assert.equal(partida.bag.carta, 2)
  assert.equal(partida.deck.length, 1)
})
```

- [ ] **Step 2: Run them and see them fail.** Run `pnpm test:fauna`. Expected: `ERR_MODULE_NOT_FOUND` for `./bat.ts`, and failures in the controls, deck and feeding tests.

- [ ] **Step 3: Create `mundo/bat.ts`:**

```ts
// PROTOTYPE — the gardener's bat (docs/pinata-logic-and-behaviour.md, decisions 87, 88, 95, 104 and 120): a hand item,
// started with; pressed and let go it's a tap swing, held CHARGE s first it's a smash of SMASH times the power. Each swing
// has a wind-up, a strike when it can hit, and a recovery; a piñata is hit at most once a swing. Whether the bat meets a
// body is the page's to find, from where the bat is in the hand each frame, with `sweptHits` against a sphere (the
// bat's path between two frames, so a fast swing can't pass through). Pure.
import { WOOD } from '../fauna/hurt.ts'

/** each swing's timeline (s): the wind-up, the strike (when it can hit), the recovery */
export const SWING = {
  tap: { wind: 0.15, strike: 0.1, recover: 0.35 },
  smash: { wind: 0.08, strike: 0.12, recover: 0.7 },
} as const
export type SwingKind = keyof typeof SWING
/** held this long (s), the swing is a smash, and a smash is this many times a tap */
export const CHARGE = 0.6
export const SMASH = 2
/** the bat's thickness for hitting (m) */
export const BAT_R = 0.06

/** the gardener's swing clips come in three looks to pick from (decision 107; `?golpe=A|B|C` in the park): held back
 * while charging, the tap swing, the smash */
export type Golpe = 'A' | 'B' | 'C'
export const GOLPES: readonly Golpe[] = ['A', 'B', 'C']
export type FightClip = `${'charge' | 'swing' | 'smash'}${Golpe}`

/** a swing's whole length (s) */
export const swingDur = (k: SwingKind) => SWING[k].wind + SWING[k].strike + SWING[k].recover

export class Bat {
  /** at rest, charging (the button held), or swinging */
  phase: 'rest' | 'charge' | 'swing' = 'rest'
  kind: SwingKind = 'tap'
  /** s into the charge or the swing */
  t = 0
  /** what this swing has hit already, by the page's keys */
  readonly hit = new Set<string>()

  /** the button goes down: charging starts (false while it's busy) */
  press(): boolean {
    if (this.phase !== 'rest') return false
    this.phase = 'charge'
    this.t = 0
    return true
  }

  /** the button comes up: a tap, or a smash if it was held CHARGE s; null if it wasn't charging */
  release(): SwingKind | null {
    if (this.phase !== 'charge') return null
    this.kind = this.t >= CHARGE ? 'smash' : 'tap'
    this.phase = 'swing'
    this.t = 0
    this.hit.clear()
    return this.kind
  }

  /** dropped without a swing (the bat put away mid-charge) */
  cancel() {
    this.phase = 'rest'
    this.t = 0
  }

  get charged() {
    return this.phase === 'charge' && this.t >= CHARGE
  }

  /** in the strike: the bat can hit */
  get striking() {
    if (this.phase !== 'swing') return false
    const s = SWING[this.kind]
    return this.t >= s.wind && this.t < s.wind + s.strike
  }

  /** this swing's power, from the bat's own (the wooden one's by default) */
  power(bat = WOOD) {
    return this.kind === 'smash' ? bat * SMASH : bat
  }

  tick(dt: number) {
    if (this.phase === 'rest') return
    this.t += dt
    if (this.phase === 'swing' && this.t >= swingDur(this.kind)) {
      this.phase = 'rest'
      this.t = 0
    }
  }
}

export interface V3 {
  x: number
  y: number
  z: number
}

/** the squared distance from `p` to the segment a–b */
export function segDist2(p: V3, a: V3, b: V3): number {
  const abx = b.x - a.x
  const aby = b.y - a.y
  const abz = b.z - a.z
  const len = abx * abx + aby * aby + abz * abz
  const k = len > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / len)) : 0
  const dx = a.x + abx * k - p.x
  const dy = a.y + aby * k - p.y
  const dz = a.z + abz * k - p.z
  return dx * dx + dy * dy + dz * dz
}

const lerp = (a: V3, b: V3, k: number): V3 => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k })

/** whether the bat, moving from segment a0–b0 to a1–b1 over a frame, meets a sphere at `c` of radius `r` (the bat's
 * own thickness included): checked at `steps` + 1 places along the way */
export function sweptHits(a0: V3, b0: V3, a1: V3, b1: V3, c: V3, r: number, steps = 4): boolean {
  const rr = (r + BAT_R) ** 2
  for (let i = 0; i <= steps; i++) {
    const k = i / steps
    if (segDist2(c, lerp(a0, a1, k), lerp(b0, b1, k)) <= rr) return true
  }
  return false
}
```

- [ ] **Step 4: Edit `mundo/items.ts`** (the bat, started with):

Edit 1 of 4 — find:

```ts
// PROTOTYPE — what the gardener can carry (docs/pinata-logic-and-behaviour.md, decisions 32, 34, 36, 58 and 78): the
// foods gathered in the park and grown in the garden, the seeds sown there, and the blank Lotería cards that seal a
// catch. The bag holds up to STACK of each; a new game starts with STARTING_CARDS blank cards and STARTING_SEEDS.
export const FOODS = ['trebol', 'zanahoria', 'maiz', 'semillas', 'bellota', 'tuna'] as const
export type FoodKey = (typeof FOODS)[number]
```

replace with:

```ts
// PROTOTYPE — what the gardener can carry (docs/pinata-logic-and-behaviour.md, decisions 32, 34, 36, 58 and 78): the
// foods gathered in the park and grown in the garden, the seeds sown there, the blank Lotería cards that seal a
// catch, and the bat (decisions 87 and 120). The bag holds up to STACK of each; a new game starts with the wooden bat,
// STARTING_CARDS blank cards and STARTING_SEEDS (and a save from before the bat gets one, as a bag read from a save
// starts new).
export const FOODS = ['trebol', 'zanahoria', 'maiz', 'semillas', 'bellota', 'tuna'] as const
export type FoodKey = (typeof FOODS)[number]
```

Edit 2 of 4 — find:

```ts
export const SEEDS = ['semillaZanahoria', 'semillaMaiz', 'semillaCempasuchil'] as const
export type SeedKey = (typeof SEEDS)[number]
export type ItemKey = FoodKey | SeedKey | 'carta'
export const ITEMS: readonly ItemKey[] = [...FOODS, ...SEEDS, 'carta']

export interface ItemInfo {
```

replace with:

```ts
export const SEEDS = ['semillaZanahoria', 'semillaMaiz', 'semillaCempasuchil'] as const
export type SeedKey = (typeof SEEDS)[number]
export type ItemKey = 'bate' | FoodKey | SeedKey | 'carta'
export const ITEMS: readonly ItemKey[] = ['bate', ...FOODS, ...SEEDS, 'carta']

export interface ItemInfo {
```

Edit 3 of 4 — find:

```ts

export const ITEM_INFO: Record<ItemKey, ItemInfo> = {
  trebol: { name: 'Trébol', icon: '🍀' },
  zanahoria: { name: 'Zanahoria', icon: '🥕' },
```

replace with:

```ts

export const ITEM_INFO: Record<ItemKey, ItemInfo> = {
  bate: { name: 'Bate', icon: '🏏' },
  trebol: { name: 'Trébol', icon: '🍀' },
  zanahoria: { name: 'Zanahoria', icon: '🥕' },
```

Edit 4 of 4 — find:

```ts
  const bag = {} as Bag
  for (const k of ITEMS) bag[k] = 0
  bag.carta = STARTING_CARDS
  for (const k of SEEDS) bag[k] = STARTING_SEEDS[k]
```

replace with:

```ts
  const bag = {} as Bag
  for (const k of ITEMS) bag[k] = 0
  bag.bate = 1
  bag.carta = STARTING_CARDS
  for (const k of SEEDS) bag[k] = STARTING_SEEDS[k]
```

`parque/foodPieces.ts` (the paper bat):

Edit 1 of 4 — find:

```ts
// instanced, lying on the ground (base at y = 0): the encino's bellota and the palo verde's pod from the park's own
// trees (../arboles/pieces/fruit.ts); a tuna, a sprig of trébol, an ear of maíz and a zanahoria in the same tile-mosaic
// paper; a blank Lotería card; and a paper pouch of seeds for each crop, its picture on the front. Built once each, on
// first use, and shown at SCALE of their built size.
import * as THREE from 'three'
import { cell, paperPiece } from '../arboles/pieces/kit'
```

replace with:

```ts
// instanced, lying on the ground (base at y = 0): the encino's bellota and the palo verde's pod from the park's own
// trees (../arboles/pieces/fruit.ts); a tuna, a sprig of trébol, an ear of maíz and a zanahoria in the same tile-mosaic
// paper; a blank Lotería card; a paper pouch of seeds for each crop, its picture on the front; and the gardener's wooden
// bat. Built once each, on first use, and shown at SCALE of their built size.
import * as THREE from 'three'
import { cell, paperPiece } from '../arboles/pieces/kit'
```

Edit 2 of 4 — find:

```ts
 *  the bellota and pod (built at ×3 of life already) stay a little under the trees' falling fruit */
export const SCALE: Record<ItemKey, number> = {
  bellota: 1.8,
  semillas: 2,
```

replace with:

```ts
 *  the bellota and pod (built at ×3 of life already) stay a little under the trees' falling fruit */
export const SCALE: Record<ItemKey, number> = {
  bate: 1,
  bellota: 1.8,
  semillas: 2,
```

Edit 3 of 4 — find:

```ts
}

const fromTree = (kind: 'encino' | 'paloVerde'): FoodPiece => {
  const m = fruit(kind).meshes[0]!
```

replace with:

```ts
}

/** the wooden bat (decision 87): a knob at the butt, a slim handle wrapped in red paper where the fists hold it,
 *  swelling to the barrel, a band of pink paper near its end. Its origin is the right fist's grip, the handle running up
 *  +y, so it sits in the hand as the axe does (../arboles/axe.ts AXE_GRIP); BAT_TIP is how far up the barrel ends. */
export const BAT_TIP = 0.74
function bate(): FoodPiece {
  const knob = ellipsoid('wrap', [0, -0.13, 0], [0.026, 0.014, 0.026], 0.006)
  const body = tube('wood', [[0, -0.13, 0], [0, 0.2, 0], [0, BAT_TIP - 0.03, 0]], [0.016, 0.019, 0.037], 0.012)
  const end = ellipsoid('wood', [0, BAT_TIP - 0.03, 0], [0.037, 0.03, 0.037], 0.01)
  const m = paperPiece([knob, body, end], {
    min: [-0.06, -0.17, -0.06],
    max: [0.06, BAT_TIP + 0.03, 0.06],
    h: 0.005,
    budget: 420,
    colors: { wood: '#d9a86a', grain: '#b98449', wrap: '#d7263d', wrap2: '#a81830', band: '#ff6fa8' },
    vox: 0.004,
    tile: [0.012, 0.016],
    regionOf: (p) => {
      if (p[1] < 0.08) return Math.floor((p[1] + Math.atan2(p[2], p[0]) * 0.01) / 0.012) % 2 ? 'wrap' : 'wrap2'
      if (p[1] > 0.52 && p[1] < 0.57) return 'band'
      return cell(Math.floor(p[0] / 0.01), Math.floor(p[1] / 0.05), Math.floor(p[2] / 0.01)) < 0.3 ? 'grain' : 'wood'
    },
  })
  return { geometry: m.geometry, material: m.material }
}

const fromTree = (kind: 'encino' | 'paloVerde'): FoodPiece => {
  const m = fruit(kind).meshes[0]!
```

Edit 4 of 4 — find:

```ts

const BUILD: Record<ItemKey, () => FoodPiece> = {
  bellota: () => fromTree('encino'),
  semillas: () => fromTree('paloVerde'),
```

replace with:

```ts

const BUILD: Record<ItemKey, () => FoodPiece> = {
  bate,
  bellota: () => fromTree('encino'),
  semillas: () => fromTree('paloVerde'),
```

`fauna/deck.ts` (a resting card; catching from a throw's reach; fought catches):

Edit 1 of 4 — find:

```ts
// one that moved into the garden, becomes a card with its kind's number (clear of the traditional deck's 1–54), its
// name in Spanish by sex, and that individual's level, genes and where and when it was caught (or moved in). Catching
// takes a blank card from the bag.
import { type Bag, takeItem } from '../mundo/items.ts'
import type { Sex } from './kinds.ts'
```

replace with:

```ts
// one that moved into the garden, becomes a card with its kind's number (clear of the traditional deck's 1–54), its
// name in Spanish by sex, and that individual's level, genes and where and when it was caught (or moved in). Catching
// takes a blank card from the bag. A resident beaten out of the garden rests in its card until the next day (decision 94).
import { type Bag, takeItem } from '../mundo/items.ts'
import type { Sex } from './kinds.ts'
```

Edit 2 of 4 — find:

```ts
  /** its portrait for the card (an image data URL, rendered from its own model when it was caught) */
  portrait?: string
}

```

replace with:

```ts
  /** its portrait for the card (an image data URL, rendered from its own model when it was caught) */
  portrait?: string
  /** beaten out of the garden, it rests until this game day: it can't be sent back to the garden before then */
  rest?: number
}

```

Edit 3 of 4 — find:

```ts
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

```

replace with:

```ts
export const makeCard = (c: Caught, day: number): Card => newCard(c.id, c.kind, c.sex, c.genes, day, c.x, c.z, c.level)

export type CatchResult = { ok: true; card: Card; fought: boolean } | { ok: false; why: 'no-card' | 'not-ready' }

/** a blank card meets piñata `id`: caught if it's tame or dazed and within `reach` (E's by default) and the bag has a
 * card; `fought`: it was dazed in a fight */
export function tryCatch(sim: FaunaSim, bag: Bag, deck: Card[], id: number, day: number, reach?: number): CatchResult {
  if (bag.carta < 1) return { ok: false, why: 'no-card' }
  const caught = sim.catch(id, reach)
  if (!caught) return { ok: false, why: 'not-ready' }
  takeItem(bag, 'carta')
  const card = makeCard(caught, day)
  deck.push(card)
  return { ok: true, card, fought: caught.fought }
}

```

Edit 4 of 4 — find:

```ts
    const kind = c.kind as PinataKey
    const level = num(c.level) && c.level >= 1 ? Math.floor(c.level) : 1
    out.push({ id: c.id, kind, sex: c.sex, level, genes, number: LOTERIA[kind], name: cardName(kind, c.sex), caught, ...(portrait ? { portrait } : {}) })
  }
  return out
```

replace with:

```ts
    const kind = c.kind as PinataKey
    const level = num(c.level) && c.level >= 1 ? Math.floor(c.level) : 1
    const rest = num(c.rest) ? { rest: Math.floor(c.rest) } : {}
    out.push({ id: c.id, kind, sex: c.sex, level, genes, number: LOTERIA[kind], name: cardName(kind, c.sex), caught, ...(portrait ? { portrait } : {}), ...rest })
  }
  return out
```

`mundo/controls.ts`:

Edit 1 of 4 — find:

```ts
// PROTOTYPE — what the gardener's buttons do (docs/pinata-logic-and-behaviour.md, decisions 33, 42, 43, 49, 54, 62 and
// 69), as pure choices the page acts on: E does the most useful thing within reach (throw a blank card at a tame
// piñata, sow the seeds in hand on the free tile ahead, pick up what's lying there, harvest a ripe crop, take the
// comedero's maíz, fold a piñata living in the garden back into its card with an empty hand, or shake a tree that bears
// food); Q cycles what's in the hand through what the bag holds. R (hold out) and G (throw) need no choosing.
```

replace with:

```ts
// PROTOTYPE — what the gardener's buttons do (docs/pinata-logic-and-behaviour.md, decisions 33, 42, 43, 49, 54, 62 and
// 69), as pure choices the page acts on: E does the most useful thing within reach (throw a blank card at a tame or
// dazed piñata, sow the seeds in hand on the free tile ahead, pick up what's lying there, harvest a ripe crop, take the
// comedero's maíz, fold a piñata living in the garden back into its card with an empty hand, or shake a tree that bears
// food); Q cycles what's in the hand through what the bag holds. R (hold out) and G (throw) need no choosing.
```

Edit 2 of 4 — find:

```ts
  /** pickups still lying about, with their ids */
  pickups: readonly (Near & { id: string })[]
  /** tame piñatas, with their ids */
  tame: readonly (Near & { id: number })[]
  /** the trees that bear food, with their index */
  trees: readonly (Near & { t: number })[]
```

replace with:

```ts
  /** pickups still lying about, with their ids */
  pickups: readonly (Near & { id: string })[]
  /** the piñatas a card catches now (tame, or dazed in a fight), with their ids */
  catchable: readonly (Near & { id: number })[]
  /** the trees that bear food, with their index */
  trees: readonly (Near & { t: number })[]
```

Edit 3 of 4 — find:

```ts
}

/** what E does here, or null for nothing in reach: a card thrown at a tame piñata first (with a blank card in hand),
 * the seeds sown on the free tile ahead (with seeds in hand), then the nearest pickup, the nearest ripe crop that gives
 * food, the comedero's maíz, a resident folded back into its card (with nothing in hand), a cempasúchil in bloom
```

replace with:

```ts
}

/** what E does here, or null for nothing in reach: a card thrown at a tame or dazed piñata first (with a blank card in hand),
 * the seeds sown on the free tile ahead (with seeds in hand), then the nearest pickup, the nearest ripe crop that gives
 * food, the comedero's maíz, a resident folded back into its card (with nothing in hand), a cempasúchil in bloom
```

Edit 4 of 4 — find:

```ts
export function chooseE(c: ReachCtx): Action | null {
  if (c.hand === 'carta') {
    const w = nearest(c.at, c.tame, REACH.catch)
    if (w) return { kind: 'catch', id: w.id }
  }
```

replace with:

```ts
export function chooseE(c: ReachCtx): Action | null {
  if (c.hand === 'carta') {
    const w = nearest(c.at, c.catchable, REACH.catch)
    if (w) return { kind: 'catch', id: w.id }
  }
```

`mundo/feeding.ts` (the bat's swap, R's card throw, the catch's experience):

Edit 1 of 11 — find:

```ts
// throws a blank card at a tame piñata, folds a piñata living in the garden back into its card (with nothing in hand),
// sows the seeds in hand on the garden's free tile ahead, picks up what lies there, harvests a ripe crop, takes the
// comedero's maíz, or shakes a food tree; G throws the food in hand ahead; R, held, holds it out; Q cycles what's in
// the hand. Each plays its hand clip on the gardener (GardenerState.act) and takes effect at its moment in the clip — the
// grab, the release, the planting, the shake's end — with the things flying meanwhile (motion.ts): picked-up food and a
// harvest hopping to the hand, thrown food arcing out, shaken fruit falling from the crown (hidden where it will lie until
```

replace with:

```ts
// throws a blank card at a tame piñata, folds a piñata living in the garden back into its card (with nothing in hand),
// sows the seeds in hand on the garden's free tile ahead, picks up what lies there, harvests a ripe crop, takes the
// comedero's maíz, or shakes a food tree; G throws the food in hand ahead; R, held, holds it out (a blank card in hand:
// R throws it straight ahead, decision 109, and it catches the first piñata it meets if that one is tame or dazed, or is
// spent); Q cycles what's in the hand, and X swaps straight to the bat and back (decision 87). Each plays its hand clip on the gardener (GardenerState.act) and takes effect at its moment in the clip — the
// grab, the release, the planting, the shake's end — with the things flying meanwhile (motion.ts): picked-up food and a
// harvest hopping to the hand, thrown food arcing out, shaken fruit falling from the crown (hidden where it will lie until
```

Edit 2 of 11 — find:

```ts
import { type Card, tryCatch } from '../fauna/deck.ts'
import type { FaunaSim } from '../fauna/sim.ts'
import { TAME } from '../fauna/trust.ts'
import { THROW_DIST, SOW_AHEAD, chooseE, cycleHand, handOf } from './controls.ts'
import { CROPS, CROP_OF, ripe } from './crops.ts'
```

replace with:

```ts
import { type Card, tryCatch } from '../fauna/deck.ts'
import type { FaunaSim } from '../fauna/sim.ts'
import type { FightClip } from './bat.ts'
import { THROW_DIST, SOW_AHEAD, chooseE, cycleHand, handOf } from './controls.ts'
import { CROPS, CROP_OF, ripe } from './crops.ts'
```

Edit 3 of 11 — find:

```ts
import type { XpWhy } from './levels.ts'
import { tileCentre, tileOf } from '../jardin/grid.ts'
import { type Flight, type P3, fall, hop, step, toss } from './motion.ts'
import type { Partida } from './partida.ts'
import { type Pickups, TREE_FOOD, TREE_KINDS } from './pickups.ts'
```

replace with:

```ts
import type { XpWhy } from './levels.ts'
import { tileCentre, tileOf } from '../jardin/grid.ts'
import { type Arc, type Flight, type P3, fall, hop, step, toss } from './motion.ts'
import type { Partida } from './partida.ts'
import { type Pickups, TREE_FOOD, TREE_KINDS } from './pickups.ts'
```

Edit 4 of 11 — find:

```ts
}

/** the gardener as the hands see it (jardin/gardener.tsx GardenerState) */
export interface Hands {
  pos: P3
  yaw: number
  act?: { clip: 'pick' | 'throw' | 'shake' | 'offer' | 'sow'; t: number; dur: number | null }
}

```

replace with:

```ts
}

/** the clips a hand action plays (the bat's are ./bat.ts'): picking up, throwing, shaking, holding out, sowing, swinging */
export type ActClip = 'pick' | 'throw' | 'shake' | 'offer' | 'sow' | FightClip

/** the gardener as the hands see it (jardin/gardener.tsx GardenerState) */
export interface Hands {
  pos: P3
  yaw: number
  act?: { clip: ActClip; t: number; dur: number | null }
}

```

Edit 5 of 11 — find:

```ts
export const HAND_Y = 1
export const CROWN = 0.75
/** messages said within this many ms of each other are one chip, joined with JOIN */
const JOIN_MS = 50
```

replace with:

```ts
export const HAND_Y = 1
export const CROWN = 0.75
/** how far a thrown card flies (m), and how fast (m/s) */
export const CARD_RANGE = 8
export const CARD_SPEED = 14
/** messages said within this many ms of each other are one chip, joined with JOIN */
const JOIN_MS = 50
```

Edit 6 of 11 — find:

```ts
  readonly game: FeedingGame
  hand: ItemKey | null = null
  offering = false
  flights: InFlight[] = []
```

replace with:

```ts
  readonly game: FeedingGame
  hand: ItemKey | null = null
  /** what was held before X swapped to the bat (X swaps back to it) */
  before: ItemKey | null = null
  offering = false
  flights: InFlight[] = []
```

Edit 7 of 11 — find:

```ts
      hand: this.hand,
      pickups: pickups.near(at.x, at.z, 2).filter((p) => !this.hidden.has(p.id)),
      tame: sim.wilds.filter((w) => w.trust >= TAME).map((w) => ({ id: w.id, x: w.x, z: w.z })),
      trees,
      comedero: comedero ? { ...comedero, left: partida.comedero.left } : null,
```

replace with:

```ts
      hand: this.hand,
      pickups: pickups.near(at.x, at.z, 2).filter((p) => !this.hidden.has(p.id)),
      catchable: sim.wilds.filter((w) => sim.catchable(w)).map((w) => ({ id: w.id, x: w.x, z: w.z })),
      trees,
      comedero: comedero ? { ...comedero, left: partida.comedero.left } : null,
```

Edit 8 of 11 — find:

```ts
      this.act('throw', timings.throw.end, timings.throw.release, () => {
        const r = tryCatch(sim, partida.bag, partida.deck, a.id, partida.day)
        if (r.ok) {
          this.say(`Caught: ${r.card.name}`)
          this.game.xp?.('catch')
          this.game.onCatch?.(r.card, { x: w.x, y: this.game.ground(w.x, w.z), z: w.z })
        } else this.say(r.why === 'no-card' ? 'No blank card' : 'It slipped away')
        this.hand = handOf(partida.bag, this.hand)
        this.sync()
```

replace with:

```ts
      this.act('throw', timings.throw.end, timings.throw.release, () => {
        const r = tryCatch(sim, partida.bag, partida.deck, a.id, partida.day)
        if (r.ok) this.caught(r.card, r.fought, w)
        else this.say(r.why === 'no-card' ? 'No blank card' : 'It slipped away')
        this.hand = handOf(partida.bag, this.hand)
        this.sync()
```

Edit 9 of 11 — find:

```ts
  }

  /** G: throws the food in hand ahead */
  pressG(): void {
```

replace with:

```ts
  }

  /** a card caught a piñata: said, the experience (a catch, and a win if it was dazed in a fight: decision 101), and its
   * card flies to the deck */
  caught(card: Card, fought: boolean, at: { x: number; z: number }) {
    this.say(`Caught: ${card.name}`)
    this.game.xp?.('catch')
    if (fought) this.game.xp?.('fightWin')
    this.game.onCatch?.(card, { x: at.x, y: this.game.ground(at.x, at.z), z: at.z })
  }

  /** R with a blank card in hand: it's thrown straight ahead, flying up to CARD_RANGE; the first piñata on its line is
   * caught if it's tame or dazed, and otherwise the card is spent (decision 119) */
  throwCard(): void {
    if (this.busy) return
    const { sim, partida, gardener: g, timings } = this.game
    if (partida.bag.carta < 1) {
      this.say('No blank card')
      return
    }
    this.act('throw', timings.throw.end, timings.throw.release, () => {
      const dir = { x: Math.cos(g.yaw), z: -Math.sin(g.yaw) }
      const w = sim.cardAlong({ x: g.pos.x, z: g.pos.z }, dir, CARD_RANGE)
      const far = w ? Math.hypot(w.x - g.pos.x, w.z - g.pos.z) : CARD_RANGE
      const to = { x: g.pos.x + dir.x * far, z: g.pos.z + dir.z * far }
      const from = this.handAt()
      const flight: Arc = { kind: 'arc', from, to: { x: to.x, y: this.game.ground(to.x, to.z) + (w ? 0.5 : 0), z: to.z }, t: 0, dur: Math.max(0.15, far / CARD_SPEED), rise: 0.25 }
      const r = w && sim.catchable(w) ? tryCatch(sim, partida.bag, partida.deck, w.id, partida.day, far + 1) : null
      if (r?.ok) {
        this.fly('carta', flight)
        this.caught(r.card, r.fought, w!)
      } else {
        takeItem(partida.bag, 'carta')
        this.fly('carta', { ...flight, to: { ...flight.to, y: this.game.ground(to.x, to.z) } })
        this.say(w ? 'It shrugged the card off: the card is spent' : 'Missed: the card is spent')
      }
      this.hand = handOf(partida.bag, this.hand)
      this.sync()
    })
  }

  /** X: straight to the bat, or back to what was held before */
  swapBat(): void {
    if (this.busy) return
    if (this.hand === 'bate') this.hand = this.before && this.game.partida.bag[this.before] > 0 ? this.before : null
    else {
      this.before = this.hand
      this.hand = 'bate'
    }
    this.sync()
  }

  /** G: throws the food in hand ahead */
  pressG(): void {
```

Edit 10 of 11 — find:

```ts
  }

  /** R held (true) or let go (false): holding the food in hand out */
  holdR(on: boolean): void {
    const g = this.game.gardener
    this.rHeld = on
    if (!on) {
```

replace with:

```ts
  }

  /** R held (true) or let go (false): holding the food in hand out; with a blank card in hand, pressing R throws it */
  holdR(on: boolean): void {
    const g = this.game.gardener
    if (on && this.hand === 'carta') return this.throwCard()
    this.rHeld = on
    if (!on) {
```

Edit 11 of 11 — find:

```ts
  }

  /** the simulation holds what the hand does: food held out, or nothing */
  sync() {
    const { sim, partida } = this.game
    this.hand = handOf(partida.bag, this.hand)
    if (this.offering && !(this.hand && isFood(this.hand))) this.holdR(false)
    sim.hand = this.hand && isFood(this.hand) ? this.hand : null
    sim.offering = this.offering
  }
```

replace with:

```ts
  }

  /** the simulation holds what the hand does: food held out, the bat, or nothing */
  sync() {
    const { sim, partida } = this.game
    this.hand = handOf(partida.bag, this.hand)
    if (this.offering && !(this.hand && isFood(this.hand))) this.holdR(false)
    sim.hand = this.hand && isFood(this.hand) ? this.hand : this.hand === 'bate' ? 'bat' : null
    sim.offering = this.offering
  }
```

- [ ] **Step 5: Run the checks.** `pnpm test:fauna` should give `ℹ pass 221`, and the tsc grep should print nothing.

- [ ] **Step 6: Commit**

```bash
git add src/pinata/prototype/mundo/bat.ts src/pinata/prototype/mundo/bat.test.ts src/pinata/prototype/mundo/items.ts src/pinata/prototype/parque/foodPieces.ts src/pinata/prototype/fauna/deck.ts src/pinata/prototype/fauna/deck.test.ts src/pinata/prototype/mundo/controls.ts src/pinata/prototype/mundo/controls.test.ts src/pinata/prototype/mundo/feeding.ts src/pinata/prototype/mundo/feeding.test.ts
git commit -m "Mundo: the bat and the hands — the wooden bat, a hand item every game starts with (an older save gets one) drawn in paper with a red grip, pressed and let go a tap swing and held 0.6 s a smash of twice the power, each with a wind-up, a strike when it can hit and a recovery, a piñata hit once a swing, and the bat's path between two frames swept against a body so a fast swing can't pass through; X swaps straight to the bat and back, the piñatas see it held; a blank card in hand is thrown with R straight ahead up to 8 m, catching the first piñata on its line if it's tame or dazed and spent otherwise; E catches a dazed piñata as it does a tame one, and a fought catch earns the win's experience too; a card beaten out of the garden rests until a given day (221 tests, tsc clean)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Candy, beatings, and what a strike does

**Files:**
- Create: `src/pinata/prototype/mundo/candies.ts`, `mundo/candies.test.ts`, `mundo/fight.ts`, `mundo/fight.test.ts`
- Modify: `src/pinata/prototype/mundo/partida.ts`, `mundo/partida.test.ts`, `mundo/dwellers.ts`, `mundo/dwellers.test.ts`

**Interfaces:**
- Consumes: `FaunaSim.hit` and `HitResult`, `candyOf`, `HIT_STOP` and `Population.healMemory` (Task 1); `Bat` (Task 2).
- Produces:
  - **Candy (`candies.ts`):** `CANDY_LIFE = 90`, `PICK_R = 0.7`, `SPILL_R = 1.6`, and `class Candies { list; spill(x, z, n, now, rng, walkable); pickUp(x, z, now) → number }`.
  - **The save:** `Partida.candy` (in the meta). A remembered piñata's `hp` is kept, and `newDay` heals the remembered.
  - **Residents:**
    - `Resident.hits` (today's), and `GardenLife.beat(id) → { resident, folded } | null`.
    - `FOLD_HITS = 3`, `BEATEN = 0.1`, `TIMID = 0.3`, `beaten(card)` and `timid(card)`.
  - **Strikes (`fight.ts`):**
    - `Target = { kind: 'wild'; id } | { kind: 'resident'; id } | { kind: 'visitor' }`.
    - `Struck { what: 'hit' | 'dazed' | 'burst' | 'beaten' | 'folded' | 'fled'; kind; x; z }`.
    - `FightGame { sim, partida, life, at(), where(id | null), shoo(), walkable, say, xp, r }`.
    - `class Fight { bat; candies; stop; strike(target) → Struck | null; tick(dt, x, z) → candy picked }`.

- [ ] **Step 1: Write the failing tests.** Create `mundo/candies.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { rng } from '../fauna/rng.ts'
import { CANDY_LIFE, Candies, PICK_R, SPILL_R } from './candies.ts'

test('a burst scatters its candy round where it burst, on walkable ground', () => {
  const c = new Candies()
  c.spill(10, 5, 8, 0, rng(1), () => true)
  assert.equal(c.list.length, 8)
  for (const k of c.list) assert.ok(Math.hypot(k.x - 10, k.z - 5) <= SPILL_R + 1e-9)
  const walled = new Candies()
  walled.spill(0, 0, 3, 0, rng(2), (x) => x < -100)
  assert.deepEqual(walled.list.map((k) => [k.x, k.z]), [[0, 0], [0, 0], [0, 0]])
})

test('walking over candy picks it up; what is left goes after CANDY_LIFE seconds', () => {
  const c = new Candies()
  c.spill(0, 0, 5, 0, rng(3), () => true)
  const near = c.list.filter((k) => Math.hypot(k.x - 1, k.z) <= PICK_R).length
  assert.equal(c.pickUp(1, 0, 10), near)
  assert.equal(c.list.length, 5 - near)
  assert.equal(c.pickUp(50, 50, CANDY_LIFE + 1), 0)
  assert.equal(c.list.length, 0)
})
```

`mundo/fight.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { WOOD } from '../fauna/hurt.ts'
import { KINDS } from '../fauna/kinds.ts'
import type { Ground } from '../fauna/population.ts'
import { rng } from '../fauna/rng.ts'
import { allRound } from '../fauna/senses.ts'
import { FaunaSim } from '../fauna/sim.ts'
import { utilityBrain } from '../fauna/utility.ts'
import { swingDur } from './bat.ts'
import { FOLD_HITS, GardenLife } from './dwellers.ts'
import { Fight, type FightGame } from './fight.ts'
import { newCard } from '../fauna/deck.ts'
import { Partida } from './partida.ts'

const meadow: Ground = { walkable: () => true, habitat: () => null }

function setup(over: Partial<FightGame> = {}) {
  const partida = new Partida()
  const sim = new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 1, brain: utilityBrain, perception: allRound, areas: partida.areas })
  const life = new GardenLife()
  const said: string[] = []
  const earned: string[] = []
  let shooed = 0
  const game: FightGame = {
    sim,
    partida,
    life,
    at: () => ({ x: 0, z: 0 }),
    where: () => ({ x: 1, z: 1 }),
    shoo: () => void shooed++,
    walkable: () => true,
    say: (t) => void said.push(t),
    xp: (w) => void earned.push(w),
    r: rng(5),
    ...over,
  }
  return { fight: new Fight(game), sim, partida, life, said, earned, shooed: () => shooed }
}

/** a whole tap swing, striking `t` once in it */
function swingAt(f: Fight, t: Parameters<Fight['strike']>[0]) {
  f.bat.press()
  f.bat.release()
  const r = f.strike(t)
  for (let s = 0; s < swingDur('tap') + 0.2; s += 1 / 60) f.tick(1 / 60, 50, 50)
  return r
}

test('a swing strikes a piñata once, starting a hit-stop that holds the swing a moment', () => {
  const { fight, sim } = setup()
  const w = sim.population.add(KINDS.gallo, { x: 1, z: 0 })
  w.fresh = false
  fight.bat.press()
  fight.bat.release()
  assert.equal(fight.strike({ kind: 'wild', id: w.id })?.what, 'hit')
  assert.equal(fight.strike({ kind: 'wild', id: w.id }), null)
  assert.ok(fight.stop > 0)
  fight.tick(0.02, 50, 50)
  assert.equal(fight.bat.t, 0)
  fight.tick(0.1, 50, 50)
  fight.tick(0.1, 50, 50)
  assert.ok(fight.bat.t > 0)
})

test('burst: its candy spills where it stood, the win is earned, and walking over the candy picks it up', () => {
  const { fight, sim, partida, earned, said } = setup()
  const w = sim.population.add(KINDS.conejo, { x: 3, z: 0 })
  w.fresh = false
  let r = swingAt(fight, { kind: 'wild', id: w.id })
  while (r?.what !== 'burst') r = swingAt(fight, { kind: 'wild', id: w.id })
  assert.deepEqual(earned, ['fightWin'])
  const n = fight.candies.list.length
  assert.ok(n >= 2)
  assert.match(said.join(' | '), /reventó/)
  let got = 0
  for (const c of [...fight.candies.list]) got += fight.tick(0.01, c.x, c.z)
  assert.equal(got, n)
  assert.equal(partida.candy, n)
})

test('a dazing hit says a card catches it now', () => {
  const { fight, sim, said } = setup()
  const w = sim.population.add(KINDS.gallo, { x: 1, z: 0 })
  w.fresh = false
  let r = swingAt(fight, { kind: 'wild', id: w.id })
  while (r?.what === 'hit') r = swingAt(fight, { kind: 'wild', id: w.id })
  assert.equal(r?.what, 'dazed')
  assert.match(said.at(-1)!, /dazed/)
})

test("hitting a resident beats it, and the third in a day folds it into its card to rest until tomorrow", () => {
  const { fight, partida, life } = setup()
  partida.day = 4
  const card = newCard(7, 'cerdo', 'hembra', structuredClone(KINDS.gallo.base), 4, 0, 0)
  const bold = card.genes.temperament.boldness
  partida.deck.push(card)
  life.settle(card)
  const hits = Array.from({ length: FOLD_HITS }, () => swingAt(fight, { kind: 'resident', id: 7 })?.what)
  assert.deepEqual(hits, [...Array(FOLD_HITS - 1).fill('beaten'), 'folded'])
  assert.equal(life.has(7), false)
  assert.equal(card.rest, 5)
  assert.ok(card.genes.temperament.boldness < bold)
})

test('hitting the visitor sends it off', () => {
  const { fight, life, shooed } = setup()
  life.visit = { kind: 'monarca', at: 0, until: 24 }
  assert.equal(swingAt(fight, { kind: 'visitor' })?.what, 'fled')
  assert.equal(shooed(), 1)
})

test('the wooden bat taps at WOOD, a smash at twice it', () => {
  const { fight } = setup()
  fight.bat.press()
  fight.bat.release()
  assert.equal(fight.bat.power(), WOOD)
})
```

`mundo/partida.test.ts` (candy and the bat round-trip; the remembered keep their hurt and are whole at the next dawn; an older save):

Edit 1 of 5 — find:

```ts
  p.day = 3
  p.progress.xp = 235
  const sim = new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 1, brain: utilityBrain, perception: allRound, areas: p.areas })
  const w = sim.population.add(KINDS.conejo, { x: 30, z: 0 })
```

replace with:

```ts
  p.day = 3
  p.progress.xp = 235
  p.candy = 17
  const sim = new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 1, brain: utilityBrain, perception: allRound, areas: p.areas })
  const w = sim.population.add(KINDS.conejo, { x: 30, z: 0 })
```

Edit 2 of 5 — find:

```ts
  w.trust = 22
  w.level = 3
  const pk = pickups(3)
  pk.shake(0)
```

replace with:

```ts
  w.trust = 22
  w.level = 3
  w.hp = w.genes.body.health / 2
  const pk = pickups(3)
  pk.shake(0)
```

Edit 3 of 5 — find:

```ts
  assert.equal(q.progress.xp, 235)
  assert.equal(q.progress.level, 2)
  assert.equal(q.areas.get('conejo', 5, 5), 40)
  assert.equal(q.remembered.length, 1)
  assert.equal(q.remembered[0]!.trust, 22)
  assert.equal(q.remembered[0]!.level, 3)
  const again = pickups(3)
  again.restore(q.pickups)
```

replace with:

```ts
  assert.equal(q.progress.xp, 235)
  assert.equal(q.progress.level, 2)
  assert.equal(q.candy, 17)
  assert.equal(q.bag.bate, 1)
  assert.equal(q.areas.get('conejo', 5, 5), 40)
  assert.equal(q.remembered.length, 1)
  assert.equal(q.remembered[0]!.trust, 22)
  assert.equal(q.remembered[0]!.level, 3)
  assert.equal(q.remembered[0]!.hp, w.genes.body.health / 2)
  const again = pickups(3)
  again.restore(q.pickups)
```

Edit 4 of 5 — find:

```ts
  const sim = new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 1, brain: utilityBrain, perception: allRound, areas: p.areas })
  sim.throwFood('maiz', 0, 0)
  p.newDay(2, pk, sim)
  assert.equal(p.day, 2)
  assert.ok(Math.abs(p.areas.get('gallo', 1, 1) - 50 * 0.8 * 0.8) < 1e-9)
```

replace with:

```ts
  const sim = new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 1, brain: utilityBrain, perception: allRound, areas: p.areas })
  sim.throwFood('maiz', 0, 0)
  const hurt = sim.population.add(KINDS.gallo, { x: 1, z: 1 })
  hurt.touched = true
  hurt.hp = 3
  sim.population.remember(hurt)
  p.newDay(2, pk, sim)
  assert.equal(sim.population.memory.get(hurt.id)!.hp, undefined)
  assert.equal(p.day, 2)
  assert.ok(Math.abs(p.areas.get('gallo', 1, 1) - 50 * 0.8 * 0.8) < 1e-9)
```

Edit 5 of 5 — find:

```ts
  assert.deepEqual([a!.tamed, b!.tamed], [true, false])
})
```

replace with:

```ts
  assert.deepEqual([a!.tamed, b!.tamed], [true, false])
})

test('a save from before the bat and candy gets the wooden bat and no candy; a remembered piñata hurt past its health is whole', async () => {
  const store = memoryStore()
  store.data.set('meta', { version: SAVE_VERSION, day: 1, hours: 9 })
  store.data.set('bag', { carta: 2, maiz: 4 })
  const genes = KINDS.gallo.base
  store.data.set('remembered', [{ id: 3, kind: 'gallo', sex: 'macho', genes, trust: 10, hp: 99, home: { x: 0, z: 0 } }, { id: 4, kind: 'gallo', sex: 'macho', genes, trust: 10, hp: 12, home: { x: 0, z: 0 } }])
  const p = new Partida()
  await p.load(store)
  assert.equal(p.bag.bate, 1)
  assert.equal(p.bag.maiz, 4)
  assert.equal(p.candy, 0)
  assert.deepEqual(p.remembered.map((m) => m.hp), [undefined, 12])
})
```

`mundo/dwellers.test.ts` (beatings, boldness, today's hits saved):

Edit 1 of 3 — find:

```ts
import { utilityBrain } from '../fauna/utility.ts'
import type { Remembered } from '../fauna/wild.ts'
import { ARRIVES, CAP, type DawnCtx, GardenLife, LEAVE_DAYS, type Pantry, TRUST_LEFT, VISIT_HOURS, asleepAt, feed, gardenPantry, moveInCard, rivals, sendAway } from './dwellers.ts'
import { GardenPlot } from './garden.ts'
import { type FoodKey, newBag } from './items.ts'
```

replace with:

```ts
import { utilityBrain } from '../fauna/utility.ts'
import type { Remembered } from '../fauna/wild.ts'
import { ARRIVES, BEATEN, CAP, type DawnCtx, FOLD_HITS, GardenLife, LEAVE_DAYS, type Pantry, TIMID, TRUST_LEFT, VISIT_HOURS, asleepAt, beaten, feed, gardenPantry, moveInCard, rivals, sendAway, timid } from './dwellers.ts'
import { GardenPlot } from './garden.ts'
import { type FoodKey, newBag } from './items.ts'
```

Edit 2 of 3 — find:

```ts
  const cards = bag.carta
  const remembered: Remembered[] = []
  sendAway({ id: 40, kind: 'monarca', sex: card.sex, unhappy: 2, fed: false }, { deck, bag, remember: (m) => remembered.push(m) })
  assert.deepEqual(deck.map((c) => c.id), [41])
  assert.equal(bag.carta, cards + 1)
  assert.equal(remembered.length, 0)
  sendAway({ id: 41, kind: 'gallo', sex: gallo.sex, unhappy: 2, fed: false }, { deck, bag, remember: (m) => remembered.push(m) })
  assert.deepEqual(remembered, [{ id: 41, kind: 'gallo', sex: gallo.sex, level: 1, genes: gallo.genes, trust: TRUST_LEFT, tamed: true, home: { x: 300, z: -20 } }])
  assert.equal(asleepAt(21), true)
```

replace with:

```ts
  const cards = bag.carta
  const remembered: Remembered[] = []
  sendAway({ id: 40, kind: 'monarca', sex: card.sex, unhappy: 2, fed: false, hits: 0 }, { deck, bag, remember: (m) => remembered.push(m) })
  assert.deepEqual(deck.map((c) => c.id), [41])
  assert.equal(bag.carta, cards + 1)
  assert.equal(remembered.length, 0)
  sendAway({ id: 41, kind: 'gallo', sex: gallo.sex, unhappy: 2, fed: false, hits: 0 }, { deck, bag, remember: (m) => remembered.push(m) })
  assert.deepEqual(remembered, [{ id: 41, kind: 'gallo', sex: gallo.sex, level: 1, genes: gallo.genes, trust: TRUST_LEFT, tamed: true, home: { x: 300, z: -20 } }])
  assert.equal(asleepAt(21), true)
```

Edit 3 of 3 — find:

```ts
  const gallo = { ...moveInCard('gallo', 41, rng(4), 5, { x: 300, z: -20 }), level: 5 }
  const remembered: Remembered[] = []
  sendAway({ id: 41, kind: 'gallo', sex: gallo.sex, unhappy: 2, fed: false }, { deck: [gallo], bag: newBag(), remember: (m) => remembered.push(m) })
  assert.equal(remembered[0]?.level, 5)
  assert.equal(remembered[0]?.tamed, true)
})
```

replace with:

```ts
  const gallo = { ...moveInCard('gallo', 41, rng(4), 5, { x: 300, z: -20 }), level: 5 }
  const remembered: Remembered[] = []
  sendAway({ id: 41, kind: 'gallo', sex: gallo.sex, unhappy: 2, fed: false, hits: 0 }, { deck: [gallo], bag: newBag(), remember: (m) => remembered.push(m) })
  assert.equal(remembered[0]?.level, 5)
  assert.equal(remembered[0]?.tamed, true)
})

test('each hit of the bat on a resident is an unhappy day on the spot, and the third in a day folds it', () => {
  const life = new GardenLife()
  life.settle(card(1))
  assert.equal(life.beat(9), null)
  assert.deepEqual([life.beat(1)!.folded, life.residents[0]!.unhappy], [false, 1])
  life.dawn(1, ctx())
  assert.equal(life.residents[0]!.hits, 0)
  for (let i = 1; i < FOLD_HITS; i++) assert.equal(life.beat(1)!.folded, false)
  assert.equal(life.beat(1)!.folded, true)
  assert.equal(life.has(1), false)
  assert.equal(new GardenLife().toJSON().residents.length, 0)
})

test("a beating lowers a resident's boldness for good; under TIMID it's timid", () => {
  const c = { genes: { temperament: { boldness: TIMID + BEATEN / 2 } } }
  assert.equal(timid(c), false)
  beaten(c)
  assert.ok(Math.abs(c.genes.temperament.boldness - (TIMID - BEATEN / 2)) < 1e-9)
  assert.equal(timid(c), true)
  for (let i = 0; i < 10; i++) beaten(c)
  assert.equal(c.genes.temperament.boldness, 0)
})

test("today's hits are saved with the residents", () => {
  const life = new GardenLife()
  life.settle(card(1))
  life.beat(1)
  const again = new GardenLife()
  again.load(JSON.parse(JSON.stringify(life.toJSON())))
  assert.equal(again.residents[0]!.hits, 1)
})
```

- [ ] **Step 2: Run them and see them fail.** Run `pnpm test:fauna`. Expected: `ERR_MODULE_NOT_FOUND` for `./candies.ts` and `./fight.ts`, and failures in the partida and dwellers tests.

- [ ] **Step 3: Create `mundo/candies.ts`:**

```ts
// PROTOTYPE — candy spilled by a burst piñata (docs/pinata-logic-and-behaviour.md, decisions 99 and 114): scattered on
// the ground round where it burst, picked up by walking over it, gone after CANDY_LIFE s. The count goes to the
// gardener's candy (Partida). Pure: the page passes the time (s) and where the gardener is.
import type { Rng } from '../fauna/rng.ts'

/** how long a candy lies about (s), how near the gardener picks it up, and how far a burst scatters it (m) */
export const CANDY_LIFE = 90
export const PICK_R = 0.7
export const SPILL_R = 1.6

export interface Candy {
  id: number
  x: number
  z: number
  /** when it goes (s) */
  until: number
  /** which of the papers it's wrapped in (0–3) */
  paper: number
}

export class Candies {
  list: Candy[] = []
  next = 1

  /** `n` candies scattered round (x, z), each where the ground is walkable (or at the centre) */
  spill(x: number, z: number, n: number, now: number, r: Rng, walkable: (x: number, z: number) => boolean) {
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2
      const d = 0.3 + r() * (SPILL_R - 0.3)
      const px = x + Math.cos(a) * d
      const pz = z + Math.sin(a) * d
      const ok = walkable(px, pz)
      this.list.push({ id: this.next++, x: ok ? px : x, z: ok ? pz : z, until: now + CANDY_LIFE, paper: Math.floor(r() * 4) })
    }
  }

  /** the gardener at (x, z): the candies in reach are picked up (how many), and those past their time are gone */
  pickUp(x: number, z: number, now: number): number {
    this.list = this.list.filter((c) => c.until > now)
    const left = this.list.filter((c) => Math.hypot(c.x - x, c.z - z) > PICK_R)
    const got = this.list.length - left.length
    this.list = left
    return got
  }
}
```

- [ ] **Step 4: Edit `mundo/partida.ts`:**

Edit 1 of 9 — find:

```ts
// of caught piñatas, what each area thinks of them, the remembered piñatas, the day, today's pickups and the garden
// (decision 56: kept raw here, checked and laid down by the page, which knows its ground) — loaded from the Store when
// the park opens and handed to the Saver as they change; the gardener's experience rides in the meta. A new day fades
// the areas, puts the pickups back and clears the food left on the ground.
import { type Card, normalizeDeck, normalizeGenes } from '../fauna/deck.ts'
import { KINDS } from '../fauna/kinds.ts'
```

replace with:

```ts
// of caught piñatas, what each area thinks of them, the remembered piñatas, the day, today's pickups and the garden
// (decision 56: kept raw here, checked and laid down by the page, which knows its ground) — loaded from the Store when
// the park opens and handed to the Saver as they change; the gardener's experience and candy ride in the meta. A new day
// fades the areas, puts the pickups back, clears the food left on the ground and makes the remembered piñatas whole.
import { type Card, normalizeDeck, normalizeGenes } from '../fauna/deck.ts'
import { KINDS } from '../fauna/kinds.ts'
```

Edit 2 of 9 — find:

```ts
  /** the gardener's experience (levels.ts) */
  xp?: number
}

```

replace with:

```ts
  /** the gardener's experience (levels.ts) */
  xp?: number
  /** the gardener's candy (from bursts, decision 99) */
  candy?: number
}

```

Edit 3 of 9 — find:

```ts
    const genes = normalizeGenes(m.genes)
    const level = num(m.level) && m.level >= 1 ? Math.floor(m.level) : 1
    if (genes) out.push({ id: m.id, kind: m.kind, sex: m.sex, level, genes, trust: Math.max(0, Math.min(100, m.trust)), tamed: m.tamed === true, home: { x: m.home.x, z: m.home.z } })
  }
  return out
```

replace with:

```ts
    const genes = normalizeGenes(m.genes)
    const level = num(m.level) && m.level >= 1 ? Math.floor(m.level) : 1
    // hurt when it went: kept while it's some health and less than all of it
    const hp = genes && num(m.hp) && m.hp > 0 && m.hp < genes.body.health ? { hp: m.hp } : {}
    if (genes) out.push({ id: m.id, kind: m.kind, sex: m.sex, level, genes, trust: Math.max(0, Math.min(100, m.trust)), tamed: m.tamed === true, ...hp, home: { x: m.home.x, z: m.home.z } })
  }
  return out
```

Edit 4 of 9 — find:

```ts
  /** the gardener's experience and level */
  readonly progress = new Progress()

  /** reads the save; a missing or older one leaves a new game */
```

replace with:

```ts
  /** the gardener's experience and level */
  readonly progress = new Progress()
  /** the gardener's candy */
  candy = 0

  /** reads the save; a missing or older one leaves a new game */
```

Edit 5 of 9 — find:

```ts
    this.hours = num(meta.hours) ? ((meta.hours % 24) + 24) % 24 : START_HOURS
    this.progress.xp = num(meta.xp) ? Math.max(0, Math.floor(meta.xp)) : 0
    this.bag = normalizeBag(await store.get('bag'))
    this.deck = normalizeDeck(await store.get('deck'))
```

replace with:

```ts
    this.hours = num(meta.hours) ? ((meta.hours % 24) + 24) % 24 : START_HOURS
    this.progress.xp = num(meta.xp) ? Math.max(0, Math.floor(meta.xp)) : 0
    this.candy = num(meta.candy) ? Math.max(0, Math.floor(meta.candy)) : 0
    this.bag = normalizeBag(await store.get('bag'))
    this.deck = normalizeDeck(await store.get('deck'))
```

Edit 6 of 9 — find:

```ts
  /** hands every part to the saver (written with its next batch) */
  save(saver: Saver, now: { hours: number; pickups: Pickups; sim: FaunaSim | null; garden?: GardenSave }) {
    saver.put('meta', { version: SAVE_VERSION, day: this.day, hours: now.hours, nextId: Math.max(this.nextId, now.sim?.population.nextId ?? 1), xp: this.progress.xp } satisfies Meta)
    saver.put('bag', this.bag)
    saver.put('deck', this.deck)
```

replace with:

```ts
  /** hands every part to the saver (written with its next batch) */
  save(saver: Saver, now: { hours: number; pickups: Pickups; sim: FaunaSim | null; garden?: GardenSave }) {
    saver.put('meta', { version: SAVE_VERSION, day: this.day, hours: now.hours, nextId: Math.max(this.nextId, now.sim?.population.nextId ?? 1), xp: this.progress.xp, candy: this.candy } satisfies Meta)
    saver.put('bag', this.bag)
    saver.put('deck', this.deck)
```

Edit 7 of 9 — find:

```ts
  }

  /** the clock passed into `day`: areas fade by the days gone, pickups come back, food on the ground goes */
  newDay(day: number, pickups: Pickups, sim: FaunaSim | null) {
    if (day <= this.day) return
```

replace with:

```ts
  }

  /** the clock passed into `day`: areas fade by the days gone, pickups come back, food on the ground goes, and the
   * remembered piñatas are whole again */
  newDay(day: number, pickups: Pickups, sim: FaunaSim | null) {
    if (day <= this.day) return
```

Edit 8 of 9 — find:

```ts
    pickups.newDay(day)
    sim?.clearGround()
  }

```

replace with:

```ts
    pickups.newDay(day)
    sim?.clearGround()
    sim?.population.healMemory()
  }

```

Edit 9 of 9 — find:

```ts
    this.garden = null
    this.progress.xp = 0
  }
}
```

replace with:

```ts
    this.garden = null
    this.progress.xp = 0
    this.candy = 0
  }
}
```

`mundo/dwellers.ts`:

Edit 1 of 7 — find:

```ts
// chance, and the first to take it arrives at ARRIVES and stays VISIT_HOURS; given all its wants meanwhile, it moves in.
// Times are game hours (DayClock.day × 24 + its hours). A resident that leaves goes back to being wild if it was caught
// (remembered in its old area, at trust TRUST_LEFT) and its card turns back into a blank one. Pure: the page says
// what's wanted and met, and provides the food.
import { type Card, newCard } from '../fauna/deck.ts'
import { KINDS, type Sex } from '../fauna/kinds.ts'
```

replace with:

```ts
// chance, and the first to take it arrives at ARRIVES and stays VISIT_HOURS; given all its wants meanwhile, it moves in.
// Times are game hours (DayClock.day × 24 + its hours). A resident that leaves goes back to being wild if it was caught
// (remembered in its old area, at trust TRUST_LEFT) and its card turns back into a blank one. The gardener's bat hits
// residents too (decisions 102, 103 and 113): each hit is a beating, an unhappy day on the spot and its boldness down for
// good, and the FOLD_HITS-th in a day folds it back into its card to rest until the next day. A timid resident (boldness
// under TIMID) wants cover in the garden as well. Pure: the page says what's wanted and met, and provides the food.
import { type Card, newCard } from '../fauna/deck.ts'
import { KINDS, type Sex } from '../fauna/kinds.ts'
```

Edit 2 of 7 — find:

```ts
/** the trust a caught piñata has when it leaves the garden and goes wild again (decision 64) */
export const TRUST_LEFT = 50

/** whether the residents are asleep at this hour of the day */
```

replace with:

```ts
/** the trust a caught piñata has when it leaves the garden and goes wild again (decision 64) */
export const TRUST_LEFT = 50
/** the gardener's hits in a day that fold a resident, the boldness each takes away, and the boldness below which a
 * resident is timid (and wants cover: a tree or a nopal in the garden) */
export const FOLD_HITS = 3
export const BEATEN = 0.1
export const TIMID = 0.3

/** whether a resident's card makes it timid */
export const timid = (card: { genes: { temperament: { boldness: number } } }) => card.genes.temperament.boldness < TIMID

/** a beating lowers its boldness for good (its card's genes) */
export function beaten(card: { genes: { temperament: { boldness: number } } }) {
  const t = card.genes.temperament
  t.boldness = Math.max(0, t.boldness - BEATEN)
}

/** whether the residents are asleep at this hour of the day */
```

Edit 3 of 7 — find:

```ts
  /** whether it ate at the last dawn (a new resident starts fed) */
  fed: boolean
}

```

replace with:

```ts
  /** whether it ate at the last dawn (a new resident starts fed) */
  fed: boolean
  /** the gardener's hits on it today (a new dawn clears them) */
  hits: number
}

```

Edit 4 of 7 — find:

```ts
  settle(card: { id: number; kind: PinataKey; sex: Sex }) {
    if (this.has(card.id) || !this.room) return false
    this.residents.push({ id: card.id, kind: card.kind, sex: card.sex, unhappy: 0, fed: true })
    return true
  }
```

replace with:

```ts
  settle(card: { id: number; kind: PinataKey; sex: Sex }) {
    if (this.has(card.id) || !this.room) return false
    this.residents.push({ id: card.id, kind: card.kind, sex: card.sex, unhappy: 0, fed: true, hits: 0 })
    return true
  }
```

Edit 5 of 7 — find:

```ts
    if (r) this.residents = this.residents.filter((x) => x !== r)
    return r
  }

```

replace with:

```ts
    if (r) this.residents = this.residents.filter((x) => x !== r)
    return r
  }

  /** the gardener's bat hit resident `id`: an unhappy day on the spot, and the FOLD_HITS-th hit today folds it back
   * into its card (`folded`); null if it doesn't live here (the page lowers its card's boldness, `beaten`) */
  beat(id: number): { resident: Resident; folded: boolean } | null {
    const r = this.residents.find((x) => x.id === id)
    if (!r) return null
    r.unhappy++
    r.hits++
    const folded = r.hits >= FOLD_HITS
    if (folded) this.fold(id)
    return { resident: r, folded }
  }

```

Edit 6 of 7 — find:

```ts
    if (day <= this.day) return none
    this.day = day
    for (const r of this.residents) r.fed = feed(r.kind, ctx.pantry)
    for (const r of this.residents) r.unhappy = ctx.met(r) && r.fed && !this.rival(r) ? 0 : r.unhappy + 1
    const happy = this.residents.filter((r) => r.unhappy === 0)
```

replace with:

```ts
    if (day <= this.day) return none
    this.day = day
    for (const r of this.residents) {
      r.fed = feed(r.kind, ctx.pantry)
      r.hits = 0
    }
    for (const r of this.residents) r.unhappy = ctx.met(r) && r.fed && !this.rival(r) ? 0 : r.unhappy + 1
    const happy = this.residents.filter((r) => r.unhappy === 0)
```

Edit 7 of 7 — find:

```ts
    for (const x of Array.isArray(r.residents) ? r.residents : []) {
      if (!x || !num(x.id) || !isPinata(x.kind) || (x.sex !== 'macho' && x.sex !== 'hembra') || this.has(x.id) || !this.room) continue
      this.residents.push({ id: x.id, kind: x.kind, sex: x.sex, unhappy: num(x.unhappy) ? Math.max(0, Math.floor(x.unhappy)) : 0, fed: x.fed !== false })
    }
    const v = r.visit as Partial<Visit> | null | undefined
```

replace with:

```ts
    for (const x of Array.isArray(r.residents) ? r.residents : []) {
      if (!x || !num(x.id) || !isPinata(x.kind) || (x.sex !== 'macho' && x.sex !== 'hembra') || this.has(x.id) || !this.room) continue
      const whole = (v: unknown) => (num(v) ? Math.max(0, Math.floor(v)) : 0)
      this.residents.push({ id: x.id, kind: x.kind, sex: x.sex, unhappy: whole(x.unhappy), fed: x.fed !== false, hits: whole(x.hits) })
    }
    const v = r.visit as Partial<Visit> | null | undefined
```

- [ ] **Step 5: Create `mundo/fight.ts`:**

```ts
// PROTOTYPE — the gardener's side of a fight (docs/pinata-logic-and-behaviour.md, part 3: decisions 89, 94, 99, 102,
// 103, 110, 113 and 114): the bat, the candy lying about, and what a swing does to what it meets. A wild piñata is hurt
// (fauna/sim.ts `hit`: dazed at its line, burst at zero, its candy spilled where it stood and the win's experience
// earned); a resident is beaten (an unhappy day, its boldness down; the third in a day folds it into its card to rest
// until tomorrow); the day's visitor flees the garden. Every hit starts a hit-stop. Walking over candy picks it up.
// Pure: the page finds what the bat meets (./bat.ts sweptHits) and draws the rest.
import { PINATAS, type PinataKey } from '../fauna/pinatas.ts'
import { HIT_STOP, candyOf } from '../fauna/hurt.ts'
import type { Rng } from '../fauna/rng.ts'
import type { FaunaSim } from '../fauna/sim.ts'
import { Bat } from './bat.ts'
import { Candies } from './candies.ts'
import { type GardenLife, beaten } from './dwellers.ts'
import type { XpWhy } from './levels.ts'
import type { Partida } from './partida.ts'

/** what the bat met: a wild piñata, a resident (by its card's id), or the day's visitor */
export type Target = { kind: 'wild'; id: number } | { kind: 'resident'; id: number } | { kind: 'visitor' }

/** what a strike did, for the page to show: where, to which kind */
export interface Struck {
  what: 'hit' | 'dazed' | 'burst' | 'beaten' | 'folded' | 'fled'
  kind: PinataKey
  x: number
  z: number
}

export interface FightGame {
  sim: FaunaSim
  partida: Partida
  life: GardenLife
  /** where the gardener stands (a smash knocks away from there) */
  at: () => { x: number; z: number }
  /** where a resident or the visitor is (by card id; the visitor as null), if it's drawn */
  where: (id: number | null) => { x: number; z: number } | null
  /** the visitor was hit: it leaves the garden */
  shoo: () => void
  walkable: (x: number, z: number) => boolean
  say: (text: string) => void
  xp: (why: XpWhy) => void
  r: Rng
}

export class Fight {
  readonly game: FightGame
  readonly bat = new Bat()
  readonly candies = new Candies()
  /** s left of the hit-stop (the swing's clock stands still meanwhile) */
  stop = 0

  constructor(game: FightGame) {
    this.game = game
  }

  /** the bat meets `t` (once a swing: the page keeps to bat.hit); what it did, or null if it's gone */
  strike(t: Target): Struck | null {
    const g = this.game
    const key = t.kind === 'visitor' ? 'v' : `${t.kind[0]}:${t.id}`
    if (this.bat.hit.has(key)) return null
    this.bat.hit.add(key)
    this.stop = HIT_STOP
    if (t.kind === 'wild') {
      const r = g.sim.hit(t.id, this.bat.power(), { smash: this.bat.kind === 'smash', from: g.at() })
      if (!r) return null
      const name = PINATAS[r.wild].name
      if (r.kind === 'burst') {
        const n = candyOf(r.wild, r.level, g.r)
        this.candies.spill(r.x, r.z, n, g.sim.now, g.r, g.walkable)
        g.say(`¡${name} reventó! ${n} dulces`)
        g.xp('fightWin')
      } else if (r.kind === 'dazed') g.say(`${name} is dazed: a card catches it now (R throws one, E up close)`)
      return { what: r.kind, kind: r.wild, x: r.x, z: r.z }
    }
    if (t.kind === 'visitor') {
      const v = g.life.visit
      const at = g.where(null)
      if (!v || !at) return null
      g.shoo()
      g.say(`${PINATAS[v.kind].name} fled the garden`)
      return { what: 'fled', kind: v.kind, ...at }
    }
    const at = g.where(t.id)
    const b = g.life.beat(t.id)
    if (!b || !at) return null
    const card = g.partida.deck.find((c) => c.id === t.id)
    if (card) beaten(card)
    const name = card?.name ?? PINATAS[b.resident.kind].name
    if (b.folded) {
      if (card) card.rest = g.partida.day + 1
      g.say(`${name} folded back into its card: it rests until tomorrow`)
    } else g.say(`${name} is hurt`)
    return { what: b.folded ? 'folded' : 'beaten', kind: b.resident.kind, ...at }
  }

  /** once a frame: the hit-stop runs out, the bat's clock moves on (not during the hit-stop), and the gardener at (x, z)
   * picks up the candy in reach (how many: added to the gardener's candy) */
  tick(dt: number, x: number, z: number): number {
    if (this.stop > 0) this.stop = Math.max(0, this.stop - dt)
    else this.bat.tick(dt)
    const n = this.candies.pickUp(x, z, this.game.sim.now)
    if (n) {
      this.game.partida.candy += n
      this.game.say(`+${n} dulce${n === 1 ? '' : 's'}`)
    }
    return n
  }
}
```

- [ ] **Step 6: Run the checks.** `pnpm test:fauna` should give `ℹ pass 233`, and the tsc grep should print nothing.

- [ ] **Step 7: Commit**

```bash
git add src/pinata/prototype/mundo/candies.ts src/pinata/prototype/mundo/candies.test.ts src/pinata/prototype/mundo/fight.ts src/pinata/prototype/mundo/fight.test.ts src/pinata/prototype/mundo/partida.ts src/pinata/prototype/mundo/partida.test.ts src/pinata/prototype/mundo/dwellers.ts src/pinata/prototype/mundo/dwellers.test.ts
git commit -m "Mundo: candy, beatings and what a strike does — a burst piñata's candy scattered round where it burst, picked up by walking over it and gone after 90 s, counted and saved; a strike on a wild piñata hurts, dazes or bursts it (its candy spilled and the win's experience earned), on a resident is a beating (an unhappy day on the spot and its boldness down for good, the third in a day folding it into its card to rest until tomorrow, and a timid one wanting cover), and on the day's visitor sends it off; every hit a hit-stop; a remembered piñata keeps its hurt until the next dawn (233 tests, tsc clean)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: The bat's clips, in three looks

**Files:**
- Modify: `src/pinata/prototype/humano/pose.ts`, `scripts/humano/check.mjs`

**Interfaces:**
- Consumes (Task 2): `SWING`, `CHARGE`, `swingDur`, `Golpe`, `FightClip` and `GOLPES` from `../mundo/bat`. Also `HITBOX` (Task 1), in the check.
- Produces:
  - `CLIPS.chargeA` … `CLIPS.smashC`, nine clips: `charge`, `swing` and `smash` in looks A, B and C.
  - `chargePose(g)`, `swingPose(g)` and `smashPose(g)`.
  - `batLine(clip, t) → { grip, dir }`, in the figure's frame.
  - `HumanoClip` excludes the bat clips.
  - The chop is unchanged: `chopPose` is now `toolPose` over the chop's keys and arc.

- [ ] **Step 1: Write the failing checks.** Edit `scripts/humano/check.mjs`:

Edit 1 of 2 — find:

```js
// PROTOTYPE tooling — Node checks for the humans' clips (humano/pose.ts): the gardener's hand clips (pick, throw,
// shake, offer, sow) start and end where they should, never bend a knee backwards, loop without a jump, and hold no NaN.
// Loads the TypeScript through Vite, as scripts/vestidor/check.mjs does. usage: node scripts/humano/check.mjs
import assert from 'node:assert/strict'
```

replace with:

```js
// PROTOTYPE tooling — Node checks for the humans' clips (humano/pose.ts): the gardener's hand clips (pick, throw,
// shake, offer, sow) and bat clips (charge, swing, smash, in three looks) start and end where they should, never bend a
// knee backwards, loop without a jump, and hold no NaN; and every swing meets a piñata standing in front of it.
// Loads the TypeScript through Vite, as scripts/vestidor/check.mjs does. usage: node scripts/humano/check.mjs
import assert from 'node:assert/strict'
```

Edit 2 of 2 — find:

```js
      }
  })
} finally {
  await server.close()
```

replace with:

```js
      }
  })
  const B = await server.ssrLoadModule('/src/pinata/prototype/mundo/bat.ts')
  const H = await server.ssrLoadModule('/src/pinata/prototype/fauna/hurt.ts')
  const BAT_CLIPS = ['charge', 'swing', 'smash'].flatMap((c) => B.GOLPES.map((g) => c + g))
  await check('the bat clips are registered, three looks of each', () => {
    for (const k of BAT_CLIPS) assert.equal(typeof P.CLIPS[k], 'function', k)
  })
  await check('no knee bends backwards and nothing is NaN, all through every bat clip', () => {
    for (const k of BAT_CLIPS)
      for (let t = 0; t <= 1.5; t += 0.01) {
        const p = P.CLIPS[k](t, A)
        assert.ok(finite(p), `${k} at ${t}`)
        for (const n of ['shinR', 'shinL']) assert.ok((p.rot[n]?.[2] ?? 0) <= 1e-9, `${k} ${n} at ${t}`)
      }
  })
  await check('charging draws the bat back, higher still once charged, and holds', () => {
    for (const g of B.GOLPES) {
      const y = (t) => P.batLine('charge' + g, t).grip.y
      assert.ok(y(0.25) > y(0) + 0.1, g)
      assert.ok(y(B.CHARGE + 0.1) > y(0.25), g)
      assert.ok(same(P.CLIPS['charge' + g](B.CHARGE + 0.1, A), P.CLIPS['charge' + g](5, A)), g)
    }
  })
  await check('each swing and smash ends ready, the bat held up in front, and holds it', () => {
    for (const [clip, kind] of [['swing', 'tap'], ['smash', 'smash']])
      for (const g of B.GOLPES) {
        const end = B.swingDur(kind)
        assert.ok(same(P.CLIPS[clip + g](end, A), P.CLIPS[clip + g](9, A)), clip + g)
        const { grip, dir } = P.batLine(clip + g, end)
        assert.ok(dir.y > 0.1 && grip.x > 0.1, `${clip}${g} ends with the bat at ${dir.toArray().map((v) => v.toFixed(2))}`)
      }
  })
  await check('in its strike every swing and smash meets a conejo, a gallo and a venado standing in front', () => {
    const at = { conejo: 1.0, gallo: 1.0, venado: 1.2 }
    const dist = (c, a, b) => {
      const ab = b.clone().sub(a)
      const k = Math.max(0, Math.min(1, c.clone().sub(a).dot(ab) / ab.lengthSq()))
      return a.clone().addScaledVector(ab, k).distanceTo(c)
    }
    for (const [clip, s] of [['swing', B.SWING.tap], ['smash', B.SWING.smash]])
      for (const g of B.GOLPES)
        for (const kind of ['conejo', 'gallo', 'venado']) {
          const box = H.HITBOX[kind]
          let near = Infinity
          for (let t = s.wind; t <= s.wind + s.strike; t += 0.005) {
            const { grip, dir } = P.batLine(clip + g, t)
            const c = grip.clone().set(at[kind], box.y, 0)
            near = Math.min(near, dist(c, grip, grip.clone().addScaledVector(dir, 0.74)))
          }
          assert.ok(near <= box.r + B.BAT_R, `${clip}${g} misses a ${kind} by ${(near - box.r - B.BAT_R).toFixed(2)} m`)
        }
  })
} finally {
  await server.close()
```

- [ ] **Step 2: Run it and see it fail.** `node scripts/humano/check.mjs` should say `FAIL the bat clips are registered, three looks of each`, and the other new checks fail too.

- [ ] **Step 3: Save the chop's poses, to prove it unchanged.** Put this in your scratch directory as `chopsnap.mjs`, and run it from the repo root with `node <scratch>/chopsnap.mjs <scratch>/chop.json save`:

```js
import { createServer } from 'vite'
import { readFileSync, writeFileSync } from 'node:fs'
const server = await createServer({ configFile: false, logLevel: 'warn', appType: 'custom', server: { middlewareMode: true, hmr: false } })
const P = await server.ssrLoadModule('/src/pinata/prototype/humano/pose.ts')
const A = { arms: 1, legs: 1, body: 1, head: 1, hands: 1, rate: 1 }
const out = []
for (let t = 0; t < 1; t += 0.037) out.push(P.CLIPS.chop(t, A))
if (process.argv[3] === 'save') writeFileSync(process.argv[2], JSON.stringify(out))
else {
  const was = JSON.parse(readFileSync(process.argv[2], 'utf8'))
  let max = 0
  was.forEach((p, i) => {
    for (const n of Object.keys(p.rot)) for (let j = 0; j < 3; j++) max = Math.max(max, Math.abs(p.rot[n][j] - out[i].rot[n][j]))
    for (let j = 0; j < 3; j++) max = Math.max(max, Math.abs(p.lift[j] - out[i].lift[j]))
  })
  console.log('max diff', max)
}
await server.close()
```

If Node can't find `vite` from the scratch directory, copy the script under the repo's `scripts/` for the run, and delete it afterwards. Don't commit it.

- [ ] **Step 4: Edit `humano/pose.ts`.** These edits generalise the chop into `toolPose`, then add the bat's section and its clips:

Edit 1 of 8 — find:

```ts
import * as THREE from 'three'
import type { V3 } from '../paper/sdf'
import { BONES, handFrame } from './body'

```

replace with:

```ts
import * as THREE from 'three'
import type { V3 } from '../paper/sdf'
import { CHARGE, type FightClip, type Golpe, SWING, swingDur } from '../mundo/bat'
import { BONES, handFrame } from './body'

```

Edit 2 of 8 — find:

```ts
const TILT = 0.7

interface ChopKey {
  at: number
  /** the axe's angle along its arc (rad): 0 pointing at the trunk, growing up and back over the right shoulder */
```

replace with:

```ts
const TILT = 0.7

/** a key of a two-handed swing (the chop's, the bat's): when, the tool's angle along the swing's arc, the fist, the body */
interface ToolKey {
  at: number
  /** the axe's angle along its arc (rad): 0 pointing at the trunk, growing up and back over the right shoulder */
```

Edit 3 of 8 — find:

```ts
  /** the lower (left) fist's turn about the handle, from the right one's (rad): it rolls over through the swing */
  roll: number
}
// ready → wind-up (slow, eased) → strike (fast, accelerating into the trunk) → recoil (a bounce off it) → settle
const CHOP_KEYS: ChopKey[] = [
  { at: 0, arc: 1.0, grip: [0.3, 0.98, 0.1], turn: 0, lean: 0, bend: 0.12, shift: [0, 0], roll: -1.0 },
  { at: 0.45, arc: 2.1, grip: [0.28, 1.38, 0.19], turn: -0.75, lean: 0.25, bend: 0.06, shift: [-0.035, 0.025], roll: 0.2 },
```

replace with:

```ts
  /** the lower (left) fist's turn about the handle, from the right one's (rad): it rolls over through the swing */
  roll: number
  /** the hips risen off the ground (m): a jump */
  hop?: number
}

/** a two-handed swing: its keys (`at` in s, or in a loop's phase) and the eases between them, and its arc's plane: `a`
 *  where the tool points at arc 0, `b` the way it rises from there (made square to `a`) */
interface ToolSwing {
  keys: ToolKey[]
  ease: ((x: number) => number)[]
  a: THREE.Vector3
  b: THREE.Vector3
}

/** an arc's plane from two directions in the turned body's frame: `a` as given, `b` made square to it */
function arcPlane(a: V3, b: V3): { a: THREE.Vector3; b: THREE.Vector3 } {
  const A = new THREE.Vector3(...a).normalize()
  const B = new THREE.Vector3(...b)
  B.addScaledVector(A, -B.dot(A)).normalize()
  return { a: A, b: B }
}
// ready → wind-up (slow, eased) → strike (fast, accelerating into the trunk) → recoil (a bounce off it) → settle
const CHOP_KEYS: ToolKey[] = [
  { at: 0, arc: 1.0, grip: [0.3, 0.98, 0.1], turn: 0, lean: 0, bend: 0.12, shift: [0, 0], roll: -1.0 },
  { at: 0.45, arc: 2.1, grip: [0.28, 1.38, 0.19], turn: -0.75, lean: 0.25, bend: 0.06, shift: [-0.035, 0.025], roll: 0.2 },
```

Edit 4 of 8 — find:

```ts
 * for it each frame. */
export function chopPose(t: number, a: Amounts): Pose {
  const ph = ((((t * a.rate) / CHOP_PERIOD) % 1) + 1) % 1
  let i = 0
  while (i < CHOP_KEYS.length - 2 && ph >= CHOP_KEYS[i + 1]!.at) i++
  const k0 = CHOP_KEYS[i]!
  const k1 = CHOP_KEYS[i + 1]!
  const e = CHOP_EASE[i]!((ph - k0.at) / (k1.at - k0.at))
  const ready = CHOP_KEYS[0]!
  // a channel at this time, scaled toward the ready pose by its amount
  const at = (f: (k: ChopKey) => number, amt: number) => {
    const r = f(ready)
    return r + (f(k0) + (f(k1) - f(k0)) * e - r) * amt
```

replace with:

```ts
 * for it each frame. */
export function chopPose(t: number, a: Amounts): Pose {
  return toolPose(CHOP, ((((t * a.rate) / CHOP_PERIOD) % 1) + 1) % 1, a)
}
const CHOP: ToolSwing = { keys: CHOP_KEYS, ease: CHOP_EASE, a: ARC_A, b: ARC_B }

/** A two-handed swing at `ph` (its keys' time): the body turns, leans and bends through the keys on planted feet (or
 *  rises off them, `hop`), and both fists reach each frame for one handle held along the swing's arc, the left GAP down
 *  it (see chopPose). Keys at or past the last hold it. */
function toolPose(sw: ToolSwing, ph: number, a: Amounts, out?: { grip: THREE.Vector3; dir: THREE.Vector3 }): Pose {
  const K = sw.keys
  let i = 0
  while (i < K.length - 2 && ph >= K[i + 1]!.at) i++
  const k0 = K[i]!
  const k1 = K[i + 1]!
  const e = sw.ease[i]!(Math.min(1, Math.max(0, (ph - k0.at) / (k1.at - k0.at))))
  const ready = K[0]!
  // a channel at this time, scaled toward the ready pose by its amount
  const at = (f: (k: ToolKey) => number, amt: number) => {
    const r = f(ready)
    return r + (f(k0) + (f(k1) - f(k0)) * e - r) * amt
```

Edit 5 of 8 — find:

```ts
    rot[`foot${n}`] = [-splay, 0, bend - pitch]
  }
  lift.y = -L * (2 - Math.cos(STANCE + bend) - Math.cos(STANCE - bend)) - 0.004

  // where the chest is, and how it's turned
```

replace with:

```ts
    rot[`foot${n}`] = [-splay, 0, bend - pitch]
  }
  lift.y = -L * (2 - Math.cos(STANCE + bend) - Math.cos(STANCE - bend)) - 0.004 + at((k) => k.hop ?? 0, a.legs)

  // where the chest is, and how it's turned
```

Edit 6 of 8 — find:

```ts
  yaw.setFromAxisAngle(cv[2]!.set(0, 1, 0), turn)
  const grip = cv[3]!.set(at((k) => k.grip[0], a.arms), at((k) => k.grip[1], a.arms), at((k) => k.grip[2], a.arms)).applyQuaternion(yaw).add(lift)
  const dir = cv[4]!.copy(ARC_A).multiplyScalar(Math.cos(arc)).addScaledVector(ARC_B, Math.sin(arc)).applyQuaternion(yaw)
  const blade = cv[5]!.copy(ARC_A).multiplyScalar(Math.sin(arc)).addScaledVector(ARC_B, -Math.cos(arc)).applyQuaternion(yaw)
  for (const arm of ARM) {
    // the axe's frame in the fist onto (blade, handle, ∓ blade × handle); the left fist GAP along it, rolled
```

replace with:

```ts
  yaw.setFromAxisAngle(cv[2]!.set(0, 1, 0), turn)
  const grip = cv[3]!.set(at((k) => k.grip[0], a.arms), at((k) => k.grip[1], a.arms), at((k) => k.grip[2], a.arms)).applyQuaternion(yaw).add(lift)
  const dir = cv[4]!.copy(sw.a).multiplyScalar(Math.cos(arc)).addScaledVector(sw.b, Math.sin(arc)).applyQuaternion(yaw)
  const blade = cv[5]!.copy(sw.a).multiplyScalar(Math.sin(arc)).addScaledVector(sw.b, -Math.cos(arc)).applyQuaternion(yaw)
  if (out) {
    out.grip.copy(grip)
    out.dir.copy(dir)
  }
  for (const arm of ARM) {
    // the axe's frame in the fist onto (blade, handle, ∓ blade × handle); the left fist GAP along it, rolled
```

Edit 7 of 8 — find:

```ts
  const fist = 0.85 * a.hands
  return { rot, curl: { R: fist, L: fist }, lift: [lift.x, lift.y, lift.z] }
}

```

replace with:

```ts
  const fist = 0.85 * a.hands
  return { rot, curl: { R: fist, L: fist }, lift: [lift.x, lift.y, lift.z] }
}

// ── the bat ──────────────────────────────────────────────────────────────────────────────────────────────────────
// The gardener's bat (../mundo/bat.ts), held two-handed like the axe, in three looks to pick from (decision 107,
// `?golpe=A|B|C` in the park): A an overhand diagonal down to the ground in front, B a low sweep from the right, knees
// bent, C a backhand from low on the left rising to the right. Each has a charge (held back, rising higher once
// charged), a tap swing and a smash on SWING's timelines: the bat is back at the wind-up's end, meets what's in front
// mid-strike, and follows through by the strike's end. The smashes: A an overhead slam, B a spinning sweep, C a jump
// and slam. Every swing starts from the charge's early pose and ends at READY: the fists in front, the bat as near
// UP (up and forward) as its arc's plane lets it point.
const READY: ToolKey = { at: 0, arc: 1.2, grip: [0.3, 1.0, 0.1], turn: 0, lean: 0, bend: 0.12, shift: [0, 0], roll: -1 }
const UP = new THREE.Vector3(0.55, 0.8, 0.15).normalize()
/** READY on a plane: the arc pointing the bat nearest UP */
const readyOn = (pl: { a: THREE.Vector3; b: THREE.Vector3 }, at = 0): ToolKey => ({ ...READY, at, arc: Math.atan2(UP.dot(pl.b), UP.dot(pl.a)) })
const k = (at: number, arc: number, grip: V3, turn: number, lean: number, bend: number, hop = 0): ToolKey => ({ at, arc, grip, turn, lean, bend, shift: [0, 0], roll: -1, hop })
const TAP = SWING.tap
const SMASH_T = SWING.smash
/** the tap's moments: back at the wind-up's end, meeting mid-strike, followed through at the strike's end */
const T_BACK = TAP.wind
const T_HIT = TAP.wind + TAP.strike / 2
const T_THRU = TAP.wind + TAP.strike
const S_BACK = SMASH_T.wind
const S_HIT = SMASH_T.wind + SMASH_T.strike / 2
const S_THRU = SMASH_T.wind + SMASH_T.strike
/** the charge: from READY to held back by CHARGE_BACK, then a little higher once it's charged */
const CHARGE_BACK = 0.25
const swingEase = [easeInOut, (x: number) => x * x * x, (x: number) => 1 - (1 - x) * (1 - x), easeInOut]
const smashEase = [easeInOut, (x: number) => x * x * x, (x: number) => 1 - (1 - x) * (1 - x), easeInOut, easeInOut]

interface BatLook {
  /** the tap's and the smash's arcs, and their keys between the start and READY */
  tap: { a: V3; b: V3; start: ToolKey; back: ToolKey; hit: ToolKey; thru: ToolKey }
  smash: { a: V3; b: V3; back: ToolKey; up: ToolKey; hit: ToolKey; thru: ToolKey }
}

const LOOKS: Record<Golpe, BatLook> = {
  A: {
    tap: {
      a: [0.8, -0.6, 0],
      b: [0.15, 0.7, 0.7],
      start: k(0, 1.6, [0.26, 1.15, 0.16], -0.35, 0.1, 0.12),
      back: k(T_BACK, 2.3, [0.22, 1.42, 0.22], -0.8, 0.25, 0.08),
      hit: k(T_HIT, 0.1, [0.4, 0.95, 0.02], 0.3, -0.35, 0.4),
      thru: k(T_THRU, -0.6, [0.42, 0.82, -0.12], 0.55, -0.45, 0.5),
    },
    smash: {
      a: [0.6, -0.8, 0],
      b: [0.8, 0.6, 0],
      back: k(0, 2.7, [0.05, 1.55, 0.05], -0.1, 0.3, 0.1),
      up: k(S_BACK, 2.9, [0.0, 1.62, 0.05], -0.1, 0.35, 0.08),
      hit: k(S_HIT, 0.3, [0.42, 1.0, 0], 0.05, -0.4, 0.45),
      thru: k(S_THRU, -0.15, [0.45, 0.75, 0], 0.05, -0.55, 0.65),
    },
  },
  B: {
    tap: {
      a: [0.8, -0.5, 0.2],
      b: [0.1, 0.35, 0.93],
      start: k(0, 1.3, [0.3, 1.05, 0.2], -0.3, 0.05, 0.2),
      back: k(T_BACK, 1.9, [0.18, 1.1, 0.3], -1.0, 0.05, 0.3),
      hit: k(T_HIT, 0, [0.42, 0.88, 0], 0.1, -0.3, 0.45),
      thru: k(T_THRU, -1.3, [0.35, 0.78, -0.2], 0.8, -0.2, 0.45),
    },
    smash: {
      a: [0.85, -0.5, 0],
      b: [0, 0.3, 0.95],
      back: k(0, 2.2, [0.1, 1.25, 0.3], -1.3, 0.1, 0.25),
      up: k(S_BACK, 2.4, [0.08, 1.3, 0.32], -1.5, 0.1, 0.28),
      hit: k(S_HIT, 0, [0.45, 0.88, 0], 0.2, -0.25, 0.45),
      thru: k(S_THRU, -1.6, [0.3, 1.0, -0.3], 1.2, -0.1, 0.35),
    },
  },
  C: {
    tap: {
      a: [0.85, -0.45, 0],
      b: [0.1, -0.35, -0.93],
      start: k(0, 1.4, [0.25, 0.95, -0.08], 0.3, 0.05, 0.2),
      back: k(T_BACK, 2.0, [0.2, 0.9, -0.15], 0.6, 0.1, 0.3),
      hit: k(T_HIT, 0, [0.4, 0.92, 0.05], -0.1, -0.1, 0.28),
      thru: k(T_THRU, -1.4, [0.3, 1.3, 0.25], -0.7, 0.1, 0.1),
    },
    smash: {
      a: [0.6, -0.8, 0],
      b: [0.8, 0.6, 0],
      back: k(0, 2.6, [0.1, 1.35, 0.05], -0.1, 0.2, 0.45),
      up: k(S_BACK, 2.9, [0.0, 1.65, 0.05], -0.1, 0.3, 0.05, 0.18),
      hit: k(S_HIT, 0.4, [0.4, 1.05, 0], 0.05, -0.35, 0.3, 0.1),
      thru: k(S_THRU, -0.2, [0.45, 0.8, 0], 0.05, -0.55, 0.7),
    },
  },
}

/** a look's three swings, built once */
const BAT = Object.fromEntries(
  (Object.keys(LOOKS) as Golpe[]).map((g) => {
    const L = LOOKS[g]
    const tap = arcPlane(L.tap.a, L.tap.b)
    const sm = arcPlane(L.smash.a, L.smash.b)
    const back = L.smash.back
    const higher: ToolKey = { ...L.smash.up, at: CHARGE + 0.1 }
    const charge: ToolSwing = { ...sm, keys: [readyOn(sm), { ...back, at: CHARGE_BACK }, { ...back, at: CHARGE }, higher], ease: [easeInOut, easeInOut, easeInOut] }
    const swing: ToolSwing = { ...tap, keys: [L.tap.start, L.tap.back, L.tap.hit, L.tap.thru, readyOn(tap, swingDur('tap'))], ease: swingEase }
    const smash: ToolSwing = { ...sm, keys: [{ ...higher, at: 0 }, L.smash.up, L.smash.hit, L.smash.thru, { ...L.smash.thru, at: S_THRU + 0.25, arc: L.smash.thru.arc + 0.2 }, readyOn(sm, swingDur('smash'))], ease: smashEase }
    return [g, { charge, swing, smash }]
  }),
) as Record<Golpe, { charge: ToolSwing; swing: ToolSwing; smash: ToolSwing }>

const oneShot = (sw: ToolSwing) => (t: number, a: Amounts) => toolPose(sw, Math.max(0, t * a.rate), a)

/** Held back ready to swing the bat (the button held): up from READY by CHARGE_BACK, a little higher once charged. */
export const chargePose = (g: Golpe) => oneShot(BAT[g].charge)
/** A tap swing of the bat (SWING.tap's timeline, played once). */
export const swingPose = (g: Golpe) => oneShot(BAT[g].swing)
/** A smash (SWING.smash's timeline, played once). */
export const smashPose = (g: Golpe) => oneShot(BAT[g].smash)

/** where the bat is at `t` into a bat clip, in the figure's frame (x forward, y up from the soles, z right): the right
 *  fist's grip and the handle's direction (for checking the swings reach what's in front) */
export function batLine(clip: FightClip, t: number): { grip: THREE.Vector3; dir: THREE.Vector3 } {
  const g = clip.slice(-1) as Golpe
  const sw = clip.startsWith('charge') ? BAT[g].charge : clip.startsWith('swing') ? BAT[g].swing : BAT[g].smash
  const out = { grip: new THREE.Vector3(), dir: new THREE.Vector3() }
  toolPose(sw, t, { arms: 1, legs: 1, body: 1, head: 1, hands: 1, rate: 1 }, out)
  return out
}

```

Edit 8 of 8 — find:

```ts
  offer: offerPose,
  sow: sowPose,
} as const
/** the clips the stages' ?clip= offers; the jump and the gardener's hand clips play wherever CLIPS is looked up
 * (Dressed), driven by a walker */
export type HumanoClip = Exclude<keyof typeof CLIPS, 'jump' | 'pick' | 'throw' | 'shake' | 'offer' | 'sow'>

const eul = new THREE.Euler()
```

replace with:

```ts
  offer: offerPose,
  sow: sowPose,
  chargeA: chargePose('A'),
  chargeB: chargePose('B'),
  chargeC: chargePose('C'),
  swingA: swingPose('A'),
  swingB: swingPose('B'),
  swingC: swingPose('C'),
  smashA: smashPose('A'),
  smashB: smashPose('B'),
  smashC: smashPose('C'),
} as const
/** the clips the stages' ?clip= offers; the jump and the gardener's hand and bat clips play wherever CLIPS is looked up
 * (Dressed), driven by a walker */
export type HumanoClip = Exclude<keyof typeof CLIPS, 'jump' | 'pick' | 'throw' | 'shake' | 'offer' | 'sow' | FightClip>

const eul = new THREE.Euler()
```

- [ ] **Step 5: Run the checks.**
  - `node scripts/humano/check.mjs` ends `all ok`.
  - `node <scratch>/chopsnap.mjs <scratch>/chop.json` prints `max diff 0`.
  - `pnpm test:fauna` gives `ℹ pass 233`.
  - The tsc grep prints nothing.

- [ ] **Step 6: Commit**

```bash
git add src/pinata/prototype/humano/pose.ts scripts/humano/check.mjs
git commit -m "Humano: the bat's clips in three looks — the chop made a general two-handed swing (its own poses unchanged to the last digit), and the bat swung on it: held back while charging (higher once charged), a tap swing and a smash on the bat's timelines, in look A (an overhand diagonal down to the ground in front; an overhead slam), B (a low sweep from the right; a spinning sweep) and C (a backhand rising to the right; a jump and slam), each ending ready; checked: no NaN, no knee bent backwards, every swing and smash meets a conejo, a gallo and a venado standing in front during its strike (humano check all ok, 233 tests, tsc clean)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: The bat in the park

**Files:**
- Create: `src/pinata/prototype/parque/FightView.tsx`, `src/pinata/prototype/parque/FightFx.tsx`
- Modify: `src/pinata/prototype/jardin/gardener.tsx`, `parque/PickupsView.tsx`, `parque/faunaGame.tsx`, `fauna/Fauna.tsx`, `fauna/Fauna.module.css` (+ its `.d.ts`), `parque/Hands.tsx`, `parque/Hands.module.css` (+ its `.d.ts`), `docs/pinata-logic-and-behaviour.md`, `docs/game-vision.md`

**Interfaces:**
- Consumes: everything above.
- Produces:
  - `GardenerState.noTap` and `GardenerState.act.clip: ActClip`.
  - `FaunaGame` gains `gardener`, `fight`, `golpe`, `fx` and `swing(on)`, plus `hasCover(facts)` and `residentMet(game, resident, facts)`.
  - `FaunaGameLoop` renders `<FightView>` and `<FightFx>`.
  - `Park.tsx` is not touched: everything mounts through `FaunaGameLoop` and `Hands`.

- [ ] **Step 1: Edit `jardin/gardener.tsx`** (taps dropped while the bat is held; the act's clip type):

Edit 1 of 3 — find:

```tsx
// in GardenerState.hold is carried in the right hand (the rig's handR bone). While something carries the gardener (the
// ride above) the action's clock still runs, so a one-shot still clears, but its clip doesn't show; the held item still
// follows the hand.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { AnimControls } from '../paper/AnimPanel'
import { JUMP } from '../humano/pose'
import { Dressed } from '../vestidor/Dressed'
```

replace with:

```tsx
// in GardenerState.hold is carried in the right hand (the rig's handR bone). While something carries the gardener (the
// ride above) the action's clock still runs, so a one-shot still clears, but its clip doesn't show; the held item still
// follows the hand. While GardenerState.noTap is set (the park's bat in hand: a click swings it) a tap's goal is dropped.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { AnimControls } from '../paper/AnimPanel'
import type { ActClip } from '../mundo/feeding'
import { JUMP } from '../humano/pose'
import { Dressed } from '../vestidor/Dressed'
```

Edit 2 of 3 — find:

```tsx
  /** a hand action under way: it stands still and plays `clip` on the action's clock `t` (s); a one-shot ends at `dur`
   *  and is cleared then, a held one (`dur: null`: holding food out) lasts until the page clears it */
  act?: { clip: 'pick' | 'throw' | 'shake' | 'offer' | 'sow'; t: number; dur: number | null }
  /** what's in the right hand (placed in the hand bone's frame by the page); null or absent: nothing */
  hold?: THREE.Object3D | null
}
export const newGardener = (): GardenerState => ({ pos: new THREE.Vector3(0, 0, 6), goal: null, yaw: Math.PI / 2 })
```

replace with:

```tsx
  /** a hand action under way: it stands still and plays `clip` on the action's clock `t` (s); a one-shot ends at `dur`
   *  and is cleared then, a held one (`dur: null`: holding food out) lasts until the page clears it */
  act?: { clip: ActClip; t: number; dur: number | null }
  /** what's in the right hand (placed in the hand bone's frame by the page); null or absent: nothing */
  hold?: THREE.Object3D | null
  /** taps don't walk it (the page's clicks do something else: swing the bat) */
  noTap?: boolean
}
export const newGardener = (): GardenerState => ({ pos: new THREE.Vector3(0, 0, 6), goal: null, yaw: Math.PI / 2 })
```

Edit 3 of 3 — find:

```tsx
      return
    }
    // keys walk relative to where the camera looks; a tap's goal otherwise (not during a hand action: it stands)
    if (s.act) s.goal = null
    let mx = 0
    let mz = 0
```

replace with:

```tsx
      return
    }
    // keys walk relative to where the camera looks; a tap's goal otherwise (not during a hand action: it stands; nor
    // while taps are the page's)
    if (s.act || s.noTap) s.goal = null
    let mx = 0
    let mz = 0
```

`parque/PickupsView.tsx` (the bat seated in the fist, as the axe is):

Edit 1 of 2 — find:

```tsx
// pickups near the gardener, the food on the ground, and everything in flight (shaken fruit falling, a picked-up food
// hopping to the hand, a throw arcing out), each item kind one instanced mesh of its piece (foodPieces.ts), turned by a
// hash of its id so no two lie alike. And whatever is in the gardener's hand, carried by the hand bone.
import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { GardenerState } from '../jardin/gardener'
import { ITEMS, type ItemKey } from '../mundo/items'
```

replace with:

```tsx
// pickups near the gardener, the food on the ground, and everything in flight (shaken fruit falling, a picked-up food
// hopping to the hand, a throw arcing out), each item kind one instanced mesh of its piece (foodPieces.ts), turned by a
// hash of its id so no two lie alike. And whatever is in the gardener's hand, carried by the hand bone (the bat seated
// in the fist as the axe is, ../arboles/axe.ts AXE_GRIP).
import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { AXE_GRIP } from '../arboles/axe'
import type { GardenerState } from '../jardin/gardener'
import { ITEMS, type ItemKey } from '../mundo/items'
```

Edit 2 of 2 — find:

```tsx
    const p = foodPiece(item)
    const mesh = new THREE.Mesh(p.geometry, p.material)
    mesh.position.copy(IN_HAND.position)
    mesh.scale.setScalar(SCALE[item] * IN_HAND.scale)
    held.mesh = mesh
    gardener.hold = mesh
```

replace with:

```tsx
    const p = foodPiece(item)
    const mesh = new THREE.Mesh(p.geometry, p.material)
    if (item === 'bate') {
      mesh.position.set(...AXE_GRIP.position)
      mesh.rotation.set(...AXE_GRIP.rotation)
    } else {
      mesh.position.copy(IN_HAND.position)
      mesh.scale.setScalar(SCALE[item] * IN_HAND.scale)
    }
    held.mesh = mesh
    gardener.hold = mesh
```

- [ ] **Step 2: Create `parque/FightView.tsx`:**

```tsx
// PROTOTYPE — the gardener's bat in the park (docs/pinata-logic-and-behaviour.md, part 3: decisions 87, 88, 95, 96,
// 104 and 107). With the bat in hand the left mouse button swings it (held CHARGE s: a smash) instead of walking — a
// tap's goal is dropped and the camera orbits with the right button — and the hands' swing button does the same on a
// phone (FaunaGame.swing). Each frame the bat's clip plays on the gardener, in the look ?golpe=A|B|C picks, and during
// its strike the bat, where the hand holds it, is swept against every wild piñata's, resident's and the visitor's
// body (../fauna/hurt.ts HITBOX): what it meets is struck (../mundo/fight.ts) and shown (FightFx.tsx).
import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { HITBOX } from '../fauna/hurt'
import { KINDS } from '../fauna/kinds'
import { type FightClip, sweptHits, swingDur } from '../mundo/bat'
import type { Target } from '../mundo/fight'
import { type FaunaGame, VISITOR } from './faunaGame'
import { BAT_TIP } from './foodPieces'

/** the bat's hitting length, up the handle from the grip (m): from above the fists to the end of the barrel */
const FROM = 0.15

const isFight = (clip: string): clip is FightClip => /^(charge|swing|smash)[ABC]$/.test(clip)

type Orbit = { mouseButtons: { LEFT?: THREE.MOUSE | null; MIDDLE?: THREE.MOUSE | null; RIGHT?: THREE.MOUSE | null } }

export function FightView({ game }: { game: FaunaGame }) {
  const gl = useThree((s) => s.gl)
  const controls = useThree((s) => s.controls) as unknown as Orbit | null
  // the left button swings while the bat is in hand (not a drag that started off the canvas)
  useEffect(() => {
    const el = gl.domElement
    const down = (e: PointerEvent) => void (e.button === 0 && e.pointerType === 'mouse' && game.swing(true))
    const up = (e: PointerEvent) => void (e.button === 0 && e.pointerType === 'mouse' && game.swing(false))
    el.addEventListener('pointerdown', down)
    addEventListener('pointerup', up)
    return () => {
      el.removeEventListener('pointerdown', down)
      removeEventListener('pointerup', up)
    }
  }, [gl, game])
  // the camera's buttons: the left orbits without the bat, the right with it
  useEffect(
    () => () => {
      if (controls) controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }
      game.gardener.noTap = false
    },
    [controls, game],
  )
  const s = useMemo(() => ({ a0: new THREE.Vector3(), b0: new THREE.Vector3(), a1: new THREE.Vector3(), b1: new THREE.Vector3(), c: new THREE.Vector3(), was: false, held: false }), [])

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1)
    const { fight, feeding, gardener, sim, life, where, golpe } = game
    const bat = fight.bat
    const held = feeding.hand === 'bate'
    gardener.noTap = held
    if (controls && held !== s.held) controls.mouseButtons = held ? { LEFT: null, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE } : { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }
    s.held = held
    // the bat put away mid-swing: no swing
    if (!held && bat.phase !== 'rest') bat.cancel()
    fight.tick(dt, gardener.pos.x, gardener.pos.z)
    // its clip, on the bat's own clock
    if (bat.phase === 'charge') gardener.act = { clip: `charge${golpe}`, t: bat.t, dur: null }
    else if (bat.phase === 'swing') gardener.act = { clip: `${bat.kind === 'tap' ? 'swing' : 'smash'}${golpe}`, t: bat.t, dur: swingDur(bat.kind) }
    else if (gardener.act && isFight(gardener.act.clip)) gardener.act = undefined
    // the strike: the bat's hitting length now, and where it was last frame (the path between is what hits)
    const hold = gardener.hold
    if (!bat.striking || !hold || !held) {
      s.was = false
      return
    }
    hold.updateWorldMatrix(true, false)
    hold.localToWorld(s.a1.set(0, FROM, 0))
    hold.localToWorld(s.b1.set(0, BAT_TIP, 0))
    if (!s.was) {
      s.a0.copy(s.a1)
      s.b0.copy(s.b1)
    }
    const ground = feeding.game.ground
    const hit = (t: Target, x: number, z: number, box: { r: number; y: number }, scale = 1) => {
      s.c.set(x, ground(x, z) + box.y * scale, z)
      if (!sweptHits(s.a0, s.b0, s.a1, s.b1, s.c, box.r * scale)) return
      const r = fight.strike(t)
      if (r) game.fx.push({ ...r, y: s.c.y, t: sim.now })
    }
    for (const w of [...sim.wilds]) hit({ kind: 'wild', id: w.id }, w.x, w.z, HITBOX[w.kind], KINDS[w.kind].scale)
    for (const r of [...life.residents]) {
      const p = where.get(r.id)
      if (p) hit({ kind: 'resident', id: r.id }, p.x, p.z, HITBOX[r.kind])
    }
    const v = life.visit
    const p = where.get(VISITOR)
    if (v && p) hit({ kind: 'visitor' }, p.x, p.z, HITBOX[v.kind])
    s.a0.copy(s.a1)
    s.b0.copy(s.b1)
    s.was = true
  })
  return null
}
```

- [ ] **Step 3: Create `parque/FightFx.tsx`:**

```tsx
// PROTOTYPE — what a fight looks like (docs/pinata-logic-and-behaviour.md, decisions 91, 99 and 105): each strike the
// bat lands throws paper scraps in the piñata's colours and a puff of confetti from where it met; a burst is the shared
// burst for every kind, the paper body breaking into a spray of its scraps with a cloud of confetti; and the candy it
// spilled lies about in twisted paper wrappers, bobbing, until it's picked up or gone. One pool of paper bits (an
// instanced square each, coloured per instance) and one instanced candy, fed by the game's `fx` queue and its candies.
import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { PinataKey } from '../fauna/pinatas'
import type { FaunaGame } from './faunaGame'

/** each kind's paper, for its scraps */
const PAPER: Record<PinataKey, string[]> = {
  conejo: ['#f4efe8', '#f2b8c6', '#b9b2a8', '#ffffff'],
  gallo: ['#d7263d', '#ff9a14', '#f2c94c', '#2f7a3a'],
  venado: ['#a86a3c', '#e8cfa2', '#6b4226', '#f4efe8'],
  monarca: ['#ff8a1e', '#1d1a18', '#f4efe8', '#ffb347'],
  cerdo: ['#f5a9b8', '#e8849a', '#ffd1dc', '#c86b7e'],
  ajolote: ['#ffb3c7', '#ff85a8', '#f4efe8', '#d95f86'],
  tortuga: ['#5f9a3a', '#3f7a2c', '#c9a36b', '#8fbf5a'],
}
/** fiesta confetti */
const CONFETTI = ['#ff6fa8', '#2bb5e5', '#f2c94c', '#7bd65c', '#b86bff', '#ff9a14']
/** candy wrappers (Candy.paper) */
const WRAPPERS = ['#ff4f8b', '#2bb5e5', '#f2c94c', '#7bd65c']

/** a candy's size, from its built one */
const CANDY_SIZE = new THREE.Vector3(1.4, 1.4, 1.4)
/** the most bits at once, and gravity on them (m/s²) */
const BITS = 480
const G = 7

interface Bit {
  p: THREE.Vector3
  v: THREE.Vector3
  spin: THREE.Vector3
  rot: THREE.Euler
  life: number
  max: number
  size: number
}

/** a wrapped candy: a round sweet, its wrapper twisted into a bow either side */
function candyGeometry(): THREE.BufferGeometry {
  const sweet = new THREE.SphereGeometry(0.05, 10, 8)
  sweet.scale(1.3, 0.9, 0.9)
  const ends = [-1, 1].map((s) => {
    const c = new THREE.ConeGeometry(0.045, 0.06, 6)
    c.rotateZ((s * Math.PI) / 2)
    c.translate(s * 0.095, 0, 0)
    return c
  })
  const g = mergeGeometries([sweet.toNonIndexed(), ...ends.map((e) => e.toNonIndexed())])!
  g.translate(0, 0.05, 0)
  return g
}

export function FightFx({ game }: { game: FaunaGame }) {
  const bits = useMemo(() => {
    const geo = new THREE.PlaneGeometry(1, 1)
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9 }), BITS)
    mesh.frustumCulled = false
    mesh.count = 0
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(BITS * 3), 3)
    return mesh
  }, [])
  const candies = useMemo(() => {
    const mesh = new THREE.InstancedMesh(candyGeometry(), new THREE.MeshStandardMaterial({ roughness: 0.55 }), 256)
    mesh.frustumCulled = false
    mesh.count = 0
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(256 * 3), 3)
    return mesh
  }, [])
  useEffect(
    () => () => {
      for (const m of [bits, candies]) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
        m.dispose()
      }
    },
    [bits, candies],
  )
  const s = useMemo(() => ({ live: [] as (Bit & { color: THREE.Color })[], m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), sc: new THREE.Vector3(), c: new THREE.Color(), t: 0 }), [])

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1)
    s.t += dt
    // new strikes: scraps and confetti from where the bat met (a burst: many more, flung wider)
    for (const f of game.fx.splice(0)) {
      const burst = f.what === 'burst'
      const n = burst ? 90 : f.what === 'fled' ? 6 : 16
      for (let i = 0; i < n && s.live.length < BITS; i++) {
        const confetti = i % 3 === 0
        const colors = confetti ? CONFETTI : PAPER[f.kind]
        const a = Math.random() * Math.PI * 2
        const out = (burst ? 2.5 : 1.2) * (0.4 + Math.random())
        s.live.push({
          p: new THREE.Vector3(f.x + (Math.random() - 0.5) * 0.3, f.y + (Math.random() - 0.3) * (burst ? 0.5 : 0.2), f.z + (Math.random() - 0.5) * 0.3),
          v: new THREE.Vector3(Math.cos(a) * out, (burst ? 3 : 1.8) * (0.5 + Math.random()), Math.sin(a) * out),
          spin: new THREE.Vector3(Math.random() * 12 - 6, Math.random() * 12 - 6, Math.random() * 12 - 6),
          rot: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6),
          life: 0,
          max: (burst ? 1.4 : 0.7) + Math.random() * 0.4,
          size: confetti ? 0.03 + Math.random() * 0.02 : (burst ? 0.07 : 0.05) + Math.random() * 0.05,
          color: new THREE.Color(colors[Math.floor(Math.random() * colors.length)]!),
        })
      }
    }
    const ground = game.feeding.game.ground
    s.live = s.live.filter((b) => (b.life += dt) < b.max)
    s.live.forEach((b, i) => {
      b.v.y -= G * dt
      // paper flutters: it's slowed by the air, the more so falling
      b.v.multiplyScalar(1 - Math.min(0.9, dt * (b.v.y < 0 ? 2.5 : 0.8)))
      b.p.addScaledVector(b.v, dt)
      const floor = ground(b.p.x, b.p.z) + 0.01
      if (b.p.y < floor) {
        b.p.y = floor
        b.v.set(0, 0, 0)
      } else b.rot.set(b.rot.x + b.spin.x * dt, b.rot.y + b.spin.y * dt, b.rot.z + b.spin.z * dt)
      // shrinking away over its last third
      const k = Math.min(1, (b.max - b.life) / (b.max / 3))
      s.m.compose(b.p, s.q.setFromEuler(b.rot), s.sc.setScalar(b.size * k))
      bits.setMatrixAt(i, s.m)
      bits.setColorAt(i, b.color)
    })
    bits.count = s.live.length
    bits.instanceMatrix.needsUpdate = true
    if (bits.instanceColor) bits.instanceColor.needsUpdate = true
    // the candy lying about: bobbing and turning, each in its wrapper
    const list = game.fight.candies.list
    const n = Math.min(list.length, 256)
    for (let i = 0; i < n; i++) {
      const c = list[i]!
      const y = ground(c.x, c.z) + 0.03 + Math.sin(s.t * 3 + c.id) * 0.025
      s.m.compose(s.p.set(c.x, y, c.z), s.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, s.t * 1.5 + c.id), CANDY_SIZE)
      candies.setMatrixAt(i, s.m)
      candies.setColorAt(i, s.c.set(WRAPPERS[c.paper % WRAPPERS.length]!))
    }
    candies.count = n
    candies.instanceMatrix.needsUpdate = true
    if (candies.instanceColor) candies.instanceColor.needsUpdate = true
  })
  return (
    <group userData={{ perf: 'fight' }}>
      <primitive object={bits} />
      <primitive object={candies} />
    </group>
  )
}
```

- [ ] **Step 4: Edit `parque/faunaGame.tsx`** (the fight, the swing button's handler, healing by the hour, timid residents):

Edit 1 of 8 — find:

```tsx
// taming, catching, a visitor moving in and each happy resident's day, and each level lets one more garden kind come;
// a wild piñata's level comes from how far from the garden it lives and the gardener's level. By day a ripe crop lies out
// for the wild piñatas that eat it (../mundo/raid.ts).
import { useEffect, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
```

replace with:

```tsx
// taming, catching, a visitor moving in and each happy resident's day, and each level lets one more garden kind come;
// a wild piñata's level comes from how far from the garden it lives and the gardener's level. By day a ripe crop lies out
// for the wild piñatas that eat it (../mundo/raid.ts). The bat (../mundo/fight.ts, part 3): swung by FightView, its
// strikes and the candy they spill drawn by FightFx; hurt piñatas heal over a game day; a timid resident wants cover.
import { useEffect, useRef, useState } from 'react'
import type { Struck } from '../mundo/fight'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
```

Edit 2 of 8 — find:

```tsx
import { isPhone } from '../jardin/quality'
import { PLOT, WATER, inPlot } from '../jardin/terrain'
import { GardenLife, gardenPantry, moveInCard, sendAway } from '../mundo/dwellers'
import { type XpWhy, unlocked, wildLevel } from '../mundo/levels'
import { RAIDERS, Raids } from '../mundo/raid'
```

replace with:

```tsx
import { isPhone } from '../jardin/quality'
import { PLOT, WATER, inPlot } from '../jardin/terrain'
import { GardenLife, gardenPantry, moveInCard, sendAway, timid } from '../mundo/dwellers'
import { GOLPES, type Golpe } from '../mundo/bat'
import { Fight } from '../mundo/fight'
import { type XpWhy, unlocked, wildLevel } from '../mundo/levels'
import { RAIDERS, Raids } from '../mundo/raid'
```

Edit 3 of 8 — find:

```tsx
import { Saver, type Store, browserStore } from '../mundo/store'
import type { ParkData } from './data/types'
import type { GroundMap } from './groundMap'
import { POT_GROW_H, type ParkPlot, comederoOf, gardenSave, restoreGarden, tunasOf } from './plot'
```

replace with:

```tsx
import { Saver, type Store, browserStore } from '../mundo/store'
import type { ParkData } from './data/types'
import { FightFx } from './FightFx'
import { FightView } from './FightView'
import type { GroundMap } from './groundMap'
import { POT_GROW_H, type ParkPlot, comederoOf, gardenSave, restoreGarden, tunasOf } from './plot'
```

Edit 4 of 8 — find:

```tsx
  /** earns experience for a deed (said on the chip when a level is reached) */
  xp: (why: XpWhy, times?: number) => void
}

```

replace with:

```tsx
  /** earns experience for a deed (said on the chip when a level is reached) */
  xp: (why: XpWhy, times?: number) => void
  /** the gardener (FightView swings its bat and reads the bat in its hand) */
  gardener: GardenerState
  /** the bat, the candy lying about, and what a strike does */
  fight: Fight
  /** the bat's look (?golpe=A|B|C) */
  golpe: Golpe
  /** strikes landed, waiting for FightFx to show them (where the bat met, and when) */
  fx: (Struck & { y: number; t: number })[]
  /** the swing button down (true) or up (false): with the bat in hand, charging, then swinging */
  swing: (on: boolean) => void
}

/** a timid resident's extra want: cover, a tree or a nopal in the garden (decision 103) */
export const hasCover = (f: Facts) => f.count.arbol + f.count.nopal + f.count.nopalLiso > 0
/** whether a resident has everything it wants: its kind's wants, and cover if its card is timid */
export const residentMet = (game: Pick<FaunaGame, 'partida'>, r: { id: number; kind: PinataKey }, f: Facts) => {
  const card = game.partida.deck.find((c) => c.id === r.id)
  return allMet(DWELLERS[r.kind], f) && (!card || !timid(card) || hasCover(f))
}

```

Edit 5 of 8 — find:

```tsx
        clock.run()
      }
      const made: FaunaGame = { sim, partida, pickups, saver, store, feeding, caught, life, facts: { current: null }, where, spawn: new Map(), leaving: null, raids: new Raids(), xp }
      // a handle for checking the game from the console (dev only)
      if (import.meta.env.DEV) Object.assign(window, { __game: made })
```

replace with:

```tsx
        clock.run()
      }
      const fight = new Fight({
        sim,
        partida,
        life,
        at: () => gardener.pos,
        where: (id) => where.get(id ?? VISITOR) ?? null,
        // hit, the visitor turns round and walks out from where it stands
        shoo: () => {
          const v = life.visit
          if (!v) return
          made.leaving = { kind: v.kind, at: v.at }
          life.visit = null
        },
        walkable,
        say: (text) => feeding.say(text),
        xp,
        r: rng(partida.day * 101 + 7),
      })
      const golpe = GOLPES.find((g) => g === new URLSearchParams(location.search).get('golpe')?.toUpperCase()) ?? 'A'
      const swing = (on: boolean) => {
        if (!on) return void fight.bat.release()
        if (feeding.hand === 'bate' && !feeding.busy) fight.bat.press()
      }
      const made: FaunaGame = { sim, partida, pickups, saver, store, feeding, caught, life, facts: { current: null }, where, spawn: new Map(), leaving: null, raids: new Raids(), xp, gardener, fight, golpe, fx: [], swing }
      // a handle for checking the game from the console (dev only)
      if (import.meta.env.DEV) Object.assign(window, { __game: made })
```

Edit 6 of 8 — find:

```tsx
export function FaunaGameLoop({ game, clock, pp }: { game: FaunaGame; clock: DayClock; pp: ParkPlot }) {
  const since = useRef(1)
  useFrame((_, dt) => {
    const { partida, pickups, sim, saver, feeding, life, facts } = game
    const now = clock.day * 24 + clock.hours
    since.current += dt
    if (since.current > 0.5 || !facts.current) {
```

replace with:

```tsx
export function FaunaGameLoop({ game, clock, pp }: { game: FaunaGame; clock: DayClock; pp: ParkPlot }) {
  const since = useRef(1)
  const hour = useRef<number | null>(null)
  useFrame((_, dt) => {
    const { partida, pickups, sim, saver, feeding, life, facts } = game
    const now = clock.day * 24 + clock.hours
    // hurt piñatas heal over a game day (decision 118)
    if (hour.current !== null && now > hour.current) sim.heal((now - hour.current) / 24)
    hour.current = now
    since.current += dt
    if (since.current > 0.5 || !facts.current) {
```

Edit 7 of 8 — find:

```tsx
      const r = life.dawn(clock.day, {
        pantry: gardenPantry({ sim, plot: pp.plot, now, inPlot, blooms: f.blooms, pond: f.pond }),
        met: (x) => allMet(DWELLERS[x.kind], f),
        notices: (k) => DWELLERS[k].notices(f),
        unlocked: (k) => unlocked(partida.progress.level).includes(k),
```

replace with:

```tsx
      const r = life.dawn(clock.day, {
        pantry: gardenPantry({ sim, plot: pp.plot, now, inPlot, blooms: f.blooms, pond: f.pond }),
        met: (x) => residentMet(game, x, f),
        notices: (k) => DWELLERS[k].notices(f),
        unlocked: (k) => unlocked(partida.progress.level).includes(k),
```

Edit 8 of 8 — find:

```tsx
    void saver.tick(Math.min(dt, 0.1))?.catch((e) => console.warn('save failed', e))
  })
  return null
}
```

replace with:

```tsx
    void saver.tick(Math.min(dt, 0.1))?.catch((e) => console.warn('save failed', e))
  })
  return (
    <>
      <FightView game={game} />
      <FightFx game={game} />
    </>
  )
}
```

- [ ] **Step 5: Edit `fauna/Fauna.tsx`** (the health bar, the stars, the squash):

Edit 1 of 6 — find:

```tsx
// model (models.tsx) set on the ground where its body is, playing its body state's clip. Tapping one selects it for the
// debug panel (FaunaPanel.tsx); a label over each shows its level and what it's doing, and under it a heart meter of
// its trust while you hold food near it or it's selected (decision 53). The pickups and the food on the ground are
// ../parque/PickupsView.tsx's.
import { useMemo, useRef, useState } from 'react'
import { type ThreeEvent, useFrame } from '@react-three/fiber'
```

replace with:

```tsx
// model (models.tsx) set on the ground where its body is, playing its body state's clip. Tapping one selects it for the
// debug panel (FaunaPanel.tsx); a label over each shows its level and what it's doing, and under it a heart meter of
// its trust while you hold food near it or it's selected (decision 53), and a health bar while it's in a fight, marked
// at its daze line (decision 117). Hit, it squashes and holds still for the hit-stop; dazed, stars circle its head.
// The pickups and the food on the ground are ../parque/PickupsView.tsx's.
import { useMemo, useRef, useState } from 'react'
import { type ThreeEvent, useFrame } from '@react-three/fiber'
```

Edit 2 of 6 — find:

```tsx
/** within this many metres of the gardener, holding food shows a piñata's heart meter */
const HEARTS_NEAR = 12

export const INTENT_ICON: Record<Intent, string> = { wander: '🚶', graze: '🌿', watch: '👀', approach: '💗', flee: '💨', confront: '💢' }
```

replace with:

```tsx
/** within this many metres of the gardener, holding food shows a piñata's heart meter */
const HEARTS_NEAR = 12
/** s since it was last hurt that it still counts as in a fight (its health bar shows) */
const IN_FIGHT = 10

/** a five-pointed paper star, flat, for a dazed piñata's halo */
function starShape(r: number) {
  const s = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2
    const d = i % 2 ? r * 0.45 : r
    if (i) s.lineTo(Math.cos(a) * d, Math.sin(a) * d)
    else s.moveTo(Math.cos(a) * d, Math.sin(a) * d)
  }
  return new THREE.ShapeGeometry(s)
}
const STAR = starShape(0.07)
const STAR_PAPER = new THREE.MeshStandardMaterial({ color: '#f2c94c', emissive: '#6b4f00', side: THREE.DoubleSide, roughness: 0.8 })

/** three stars circling over a dazed piñata's head */
function Stars({ wild, at }: { wild: Wild; at: number }) {
  const g = useRef<THREE.Group>(null)
  useFrame((st) => {
    const s = g.current
    if (!s) return
    s.visible = wild.dazed > 0
    if (s.visible) s.rotation.y = st.clock.elapsedTime * 3
  })
  return (
    <group ref={g} position={[0, at, 0]} visible={false}>
      {[0, 1, 2].map((i) => (
        <mesh key={i} geometry={STAR} material={STAR_PAPER} position={[Math.cos((i * Math.PI * 2) / 3) * 0.28, Math.sin(i * 2) * 0.04, Math.sin((i * Math.PI * 2) / 3) * 0.28]} />
      ))}
    </group>
  )
}

export const INTENT_ICON: Record<Intent, string> = { wander: '🚶', graze: '🌿', watch: '👀', approach: '💗', flee: '💨', confront: '💢' }
```

Edit 3 of 6 — find:

```tsx
  const hearts = useRef<HTMLSpanElement>(null)
  const fill = useRef<HTMLSpanElement>(null)
  const shown = useRef('')
  const anim = useMemo<AnimControls>(() => ({ playing: true, speed: 1, time: Math.random() * 5, clip: kind.clips.idle, values: {}, stats: { triangles: 0, calls: 0 }, wire: false }), [kind])
```

replace with:

```tsx
  const hearts = useRef<HTMLSpanElement>(null)
  const fill = useRef<HTMLSpanElement>(null)
  const life = useRef<HTMLSpanElement>(null)
  const lifeFill = useRef<HTMLSpanElement>(null)
  const body = useRef<THREE.Group>(null)
  const shown = useRef('')
  const anim = useMemo<AnimControls>(() => ({ playing: true, speed: 1, time: Math.random() * 5, clip: kind.clips.idle, values: {}, stats: { triangles: 0, calls: 0 }, wire: false }), [kind])
```

Edit 4 of 6 — find:

```tsx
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
```

replace with:

```tsx
    if (hearts.current) hearts.current.style.display = seen && wild.trust > 0 && (selected || holding) ? '' : 'none'
    if (fill.current) fill.current.style.width = `${Math.min(100, wild.trust)}%`
    // in a fight: its health, red once under the daze line
    const health = wild.hp / wild.genes.body.health
    if (life.current) {
      life.current.style.display = seen && (wild.sinceHurt < IN_FIGHT || wild.dazed > 0) ? '' : 'none'
      life.current.toggleAttribute('data-low', health <= kind.catching.dazeAt)
    }
    if (lifeFill.current) lifeFill.current.style.width = `${Math.max(0, Math.min(100, health * 100))}%`
    if (!seen) return
    g.rotation.y = wild.yaw
    // hit: squashed and still for the hit-stop
    body.current?.scale.set(wild.frozen > 0 ? 1.1 : 1, wild.frozen > 0 ? 0.88 : 1, wild.frozen > 0 ? 1.1 : 1)
    anim.clip = kind.clips[wild.state]
    anim.speed = wild.frozen > 0 ? 0 : wild.state === 'run' ? kind.runClipSpeed : 1
    // a tame one says so
    const text = wild.dazed > 0 ? `Nv ${wild.level} · 💫 dazed` : `Nv ${wild.level} · ${INTENT_ICON[wild.intent]} ${wild.intent}${wild.trust >= TAME ? ' · 💞 tame' : ''}`
    if (tag.current && (text !== shown.current || !tag.current.textContent)) {
      shown.current = text
```

Edit 5 of 6 — find:

```tsx
  return (
    <group ref={group} onClick={pick}>
      <group scale={kind.scale}>
        <WildModel kind={wild.kind} sex={wild.sex} anim={anim} />
      </group>
      <Html position={[0, kind.labelAt, 0]} center style={{ pointerEvents: 'none' }} zIndexRange={[5, 0]}>
        <span className={s.stack}>
```

replace with:

```tsx
  return (
    <group ref={group} onClick={pick}>
      <group ref={body}>
        <group scale={kind.scale}>
          <WildModel kind={wild.kind} sex={wild.sex} anim={anim} />
        </group>
      </group>
      <Stars wild={wild} at={kind.labelAt * kind.scale * 0.8} />
      <Html position={[0, kind.labelAt, 0]} center style={{ pointerEvents: 'none' }} zIndexRange={[5, 0]}>
        <span className={s.stack}>
```

Edit 6 of 6 — find:

```tsx
            <span ref={fill} />
          </span>
        </span>
      </Html>
```

replace with:

```tsx
            <span ref={fill} />
          </span>
          <span ref={life} className={s.life} style={{ display: 'none' }}>
            <span ref={lifeFill} />
            <span className={s.dazeMark} style={{ left: `${kind.catching.dazeAt * 100}%` }} />
          </span>
        </span>
      </Html>
```

`fauna/Fauna.module.css`:

Edit 1 of 1 — find:

```css
  background: #f06292;
}
```

replace with:

```css
  background: #f06292;
}

/* in a fight: a health bar, green down to the kind's daze line (the thin mark), red under it */
.life {
  position: relative;
  width: 56px;
  height: 6px;
  border-radius: 3px;
  background: rgb(20 16 14 / 0.6);
  overflow: hidden;
}

.life > span:first-child {
  display: block;
  height: 100%;
  background: #7bd65c;
}

.life[data-low] > span:first-child {
  background: #e5484d;
}

.dazeMark {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 2px;
  background: #f4efe8;
}
```

- [ ] **Step 6: Edit `parque/Hands.tsx`** (the candy, X, 🏏 and 💥, resting cards, the timid resident's cover):

Edit 1 of 10 — find:

```tsx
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
```

replace with:

```tsx
// Lotería cards with each piñata's portrait and details, where a card can be sent to live in the garden (at the garden,
// with room). And a resident's details when one is picked (decision 79): how it is, what it wants and lacks, the days
// left if it's unhappy, its genes, and folding it back into its card. The bat (part 3): X (or 🏏 on a phone) swaps to it
// and back, and on a phone the swing button swings it (held: a smash; on a desktop the mouse does); the candy by the
// level; a card resting after a beating can't go back to the garden until tomorrow, and a timid resident wants cover.
// Reads the game four times a second.
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { PINATAS } from '../fauna/pinatas'
import { DWELLERS, met } from '../jardin/species'
import { CAP, type Mood, timid } from '../mundo/dwellers'
import { levelOf } from '../mundo/levels'
import type { Card } from '../fauna/deck'
import { TEMPERAMENT } from '../fauna/stats'
import { ITEMS, ITEM_INFO, type ItemKey } from '../mundo/items'
import { type FaunaGame, hasCover, residentMet } from './faunaGame'
import { atGarden } from './plot'
import s from './Hands.module.css'
```

Edit 2 of 10 — find:

```tsx
const SAID_S = 2.5

/** the gardener's level and a thin bar of the way to the next (decision 84) */
function Level({ xp }: { xp: number }) {
  const { level, into, need } = levelOf(xp)
  return (
```

replace with:

```tsx
const SAID_S = 2.5

/** the gardener's level and a thin bar of the way to the next (decision 84), and their candy */
function Level({ xp, candy }: { xp: number; candy: number }) {
  const { level, into, need } = levelOf(xp)
  return (
```

Edit 3 of 10 — find:

```tsx
        <span style={{ width: `${(100 * into) / need}%` }} />
      </span>
    </div>
  )
```

replace with:

```tsx
        <span style={{ width: `${(100 * into) / need}%` }} />
      </span>
      <span title="Candy">🍬 {candy}</span>
    </div>
  )
```

Edit 4 of 10 — find:

```tsx
      else if (k === 'q') f.cycle()
      else if (k === 'r') f.holdR(true)
      else if (k === 'i') setOpen((o) => !o)
      else return
```

replace with:

```tsx
      else if (k === 'q') f.cycle()
      else if (k === 'r') f.holdR(true)
      else if (k === 'x') f.swapBat()
      else if (k === 'i') setOpen((o) => !o)
      else return
```

Edit 5 of 10 — find:

```tsx
      <div className={s.hands}>
        {said && <p className={s.said}>{said}</p>}
        <Level xp={game.partida.progress.xp} />
        <div className={s.row}>
          <button type="button" className={s.act} onClick={() => f.pressE()} aria-label="E: pick up, shake, catch">
```

replace with:

```tsx
      <div className={s.hands}>
        {said && <p className={s.said}>{said}</p>}
        <Level xp={game.partida.progress.xp} candy={game.partida.candy} />
        <div className={s.row}>
          <button type="button" className={s.act} onClick={() => f.pressE()} aria-label="E: pick up, shake, catch">
```

Edit 6 of 10 — find:

```tsx
            G
          </button>
        </div>
      </div>
      {open && <Inventory game={game} onClose={() => setOpen(false)} />}
      {resident !== null && game.life.has(resident) && <ResidentDetails game={game} id={resident} onClose={() => onResident(null)} />}
```

replace with:

```tsx
            G
          </button>
          <button type="button" className={s.act} onClick={() => f.swapBat()} aria-label="X: the bat, or back to what you held" title="X: the bat">
            🏏
          </button>
        </div>
      </div>
      {/* on a touch screen, the bat's swing (outside the hands' row: a fixed button of its own) */}
      {hand === 'bate' && (
        <button
          type="button"
          className={s.swing}
          onPointerDown={() => game.swing(true)}
          onPointerUp={() => game.swing(false)}
          onPointerLeave={() => game.swing(false)}
          onPointerCancel={() => game.swing(false)}
          aria-label="Swing the bat (hold for a smash)"
        >
          💥
        </button>
      )}
      {open && <Inventory game={game} onClose={() => setOpen(false)} />}
      {resident !== null && game.life.has(resident) && <ResidentDetails game={game} id={resident} onClose={() => onResident(null)} />}
```

Edit 7 of 10 — find:

```tsx
  const here = life.has(card.id)
  const near = atGarden(g.x, g.z)
  // it steps out of its card at the gardener's feet
  const send = () => {
```

replace with:

```tsx
  const here = life.has(card.id)
  const near = atGarden(g.x, g.z)
  // beaten out of the garden: it rests until tomorrow
  const resting = (card.rest ?? 0) > game.partida.day
  // it steps out of its card at the gardener's feet
  const send = () => {
```

Edit 8 of 10 — find:

```tsx
        </p>
        <Genes card={card} />
        <button type="button" disabled={here || !near || !life.room} onClick={send}>
          {here ? 'In the garden' : !life.room ? `The garden is full (${CAP})` : !near ? 'Walk to your garden to send it there' : 'Soltar en el jardín'}
        </button>
        <button type="button" onClick={onBack}>
```

replace with:

```tsx
        </p>
        <Genes card={card} />
        <button type="button" disabled={here || resting || !near || !life.room} onClick={send}>
          {here ? 'In the garden' : resting ? 'Resting until tomorrow' : !life.room ? `The garden is full (${CAP})` : !near ? 'Walk to your garden to send it there' : 'Soltar en el jardín'}
        </button>
        <button type="button" onClick={onBack}>
```

Edit 9 of 10 — find:

```tsx
  const f = game.facts.current
  const sp = DWELLERS[r.kind]
  const layout = f ? allMet(sp, f) : true
  const mood = life.mood(r, layout)
  const fold = () => {
```

replace with:

```tsx
  const f = game.facts.current
  const sp = DWELLERS[r.kind]
  const layout = f ? residentMet(game, r, f) : true
  const shy = !!card && timid(card)
  const mood = life.mood(r, layout)
  const fold = () => {
```

Edit 10 of 10 — find:

```tsx
                  </li>
                ))}
              <li data-met={r.fed}>{r.fed ? '✓' : '○'} 🍽️ ate this morning</li>
              <li data-met={!life.rival(r)}>{life.rival(r) ? '○' : '✓'} 🤝 no rival living here</li>
```

replace with:

```tsx
                  </li>
                ))}
              {f && shy && (
                <li data-met={hasCover(f)}>
                  {hasCover(f) ? '✓' : '○'} 🌳 cover: a tree or a nopal (it's timid)
                </li>
              )}
              <li data-met={r.fed}>{r.fed ? '✓' : '○'} 🍽️ ate this morning</li>
              <li data-met={!life.rival(r)}>{life.rival(r) ? '○' : '✓'} 🤝 no rival living here</li>
```

`parque/Hands.module.css`:

Edit 1 of 1 — find:

```css
  align-self: center;
}
```

replace with:

```css
  align-self: center;
}

/* the bat's swing on a touch screen (held for a smash; a mouse swings it on the page): the right thumb's big target,
   above the row at the right edge; not shown with a mouse */
.swing {
  position: fixed;
  right: 16px;
  bottom: 200px;
  z-index: 13;
  display: none;
  width: 64px;
  height: 64px;
  height: 52px;
  border: 0;
  border-radius: 999px;
  background: #d7263d;
  box-shadow: 0 2px 8px rgb(0 0 0 / 0.3);
  color: #fff;
  font-size: 26px;
  cursor: pointer;
  touch-action: none;
  user-select: none;
}

@media (pointer: coarse) {
  .swing {
    display: block;
  }
}

/* a narrow phone: the chip gives up width so the row (E, the chip, R, G, the bat) fits */
@media (max-width: 420px) {
  .chip {
    min-width: 120px;
  }
}

.swing:active {
  transform: scale(0.94);
}
```

Then run `node scripts/css-types.mjs`. `fauna/Fauna.module.css.d.ts` gains `life` and `dazeMark`, and `parque/Hands.module.css.d.ts` gains `swing`.

- [ ] **Step 7: Run the checks.**
  - The tsc grep prints nothing.
  - `pnpm test:fauna` gives `ℹ pass 233`.
  - `node scripts/humano/check.mjs` ends `all ok`.

- [ ] **Step 8: See it in the park.** Open `http://127.0.0.1:3003/prototype/parque?fauna=1` in the Browser pane, or headless (Playwright-core Chrome on the GPU, following the `scripts/parque/shots.mjs` pattern, from a temp script in your scratch directory).
  - **Moving things about:** you may move the gardener with `__gardener.pos.set(…)` and set `__gardener.yaw`. `__game.swing(true/false)` presses and lets go of the swing.
  - **Freezing a pose:** to look at one, set `__game.fight.bat.phase = 'swing'`, its `kind` and `t`, and then `__game.fight.stop = 1e9` (the hit-stop holds it). Set `stop` back to 0 and call `bat.cancel()` after.
  - **Framing the camera:** `__jardin.camera.position.set(…)`, `__jardin.controls.target.set(…)`, then `__jardin.controls.update()`.

  Check each of these:
  - **The bat in hand:**
    - X puts it in hand: the chip reads "Bate ×1" and `__game.sim.hand` is `'bat'`.
    - A left click on the canvas plays `chargeA` then `swingA`, and doesn't walk the gardener (`__gardener.goal` stays null).
    - Held 0.6 s, the click is a smash. A right drag orbits.
  - **Hitting a gallo:** stand 0.9 m from one, facing it (yaw π with it on the −x side), and swing.
    - Its health drops, and a green health bar shows under its label.
    - It squashes, and scraps fly.
    - After about 4 taps it's dazed: its label reads "💫 dazed", three stars circle its head, and the chip says it's dazed.
  - **Carding it:** a card thrown with R from about 4 m catches the dazed one: "Caught: El Gallo", +40 experience, and the card is in the deck at its level. A throw with nothing on its line says the card is spent.
  - **Bursting one:** keep hitting another gallo past its daze line.
    - Paper scraps and confetti burst from it, and the chip says "¡Gallo reventó! N dulces".
    - Candy lies about. Walking over it counts it up by the level bar ("🍬 N") and says "+N dulces".
  - **Hitting a resident:** send a card to the garden, then hit the resident.
    - Two hits say it's hurt, and the third folds it: "…folded back into its card: it rests until tomorrow".
    - The card's button says "Resting until tomorrow", and its boldness is lower.
  - **The other looks:** `?golpe=B` and `?golpe=C` swing the other looks.
  - **A phone (375×812):** the row (E, the chip, R, G, 🏏) fits, and 💥 sits above it on the right. Tapping 💥 swings.
  - **Performance:** `?bench=1` still finishes.
  - **Console:** no errors apart from the dev server's own.

  Take screenshots of:
  - the gardener mid-swing, for each look;
  - a dazed gallo with its stars;
  - a burst;
  - the candy.

- [ ] **Step 9: The docs.**
  - In `docs/pinata-logic-and-behaviour.md`, after decision 120, before `## 3. Later: alebrijes the player breeds`, add two paragraphs.
    - **Built (part 3, Gallo 1a):** what this plan built, and this plan's path (`superpowers/plans/2026-09-30-wild-pinatas-gallo-bat.md`). Cover:
      - the bat as a hand item with X and 🏏;
      - the click's tap and smash, and the swings by hitbox;
      - the three looks (`?golpe=`);
      - the daze with its stars, the card thrown or pressed, and the burst with its candy;
      - the reputation and the thinning;
      - the health bar and the hit-stop;
      - hitting residents and the visitor;
      - healing by the hour;
      - the timid resident's cover.

      Also list the eight "Choices made while planning" from this plan's header.
    - **Seen in the browser:** what Step 8 showed.
  - In `docs/game-vision.md` §4, step 3's "next" becomes: `the bat (part 3, Gallo 1a: dazing, carding and bursting the gallo); next: the gallo fighting back (Gallo 1b: hearts, the dodge, fainting)`.

- [ ] **Step 10: Commit.** Replace `<what Step 8 showed>` with what you saw.

```bash
git add src/pinata/prototype/jardin/gardener.tsx src/pinata/prototype/parque/PickupsView.tsx src/pinata/prototype/parque/FightView.tsx src/pinata/prototype/parque/FightFx.tsx src/pinata/prototype/parque/faunaGame.tsx src/pinata/prototype/fauna/Fauna.tsx src/pinata/prototype/fauna/Fauna.module.css src/pinata/prototype/fauna/Fauna.module.css.d.ts src/pinata/prototype/parque/Hands.tsx src/pinata/prototype/parque/Hands.module.css src/pinata/prototype/parque/Hands.module.css.d.ts docs/pinata-logic-and-behaviour.md docs/game-vision.md
git commit -m "Parque: the bat — X or 🏏 takes it in hand, a click swings it (held 0.6 s a smash; taps don't walk the gardener meanwhile, the right button orbits) and 💥 on a touch screen, in the look ?golpe=A|B|C picks; each swing's strike sweeps the bat, where the hand holds it, against every piñata's, resident's and the visitor's body; a hit piñata squashes and holds still a moment, throws paper scraps and shows a health bar marked at its daze line, dazed it has stars circling its head, burst it sprays its paper and confetti and spills candy counted by the level bar; hurt piñatas heal by the hour; a timid resident wants cover; <what Step 8 showed>

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 11: Hand it to the user** with `http://localhost:3003/prototype/parque?fauna=1` (and `…&golpe=B`, `…&golpe=C`). Ask them:
  - which look of the bat they keep (A, B or C), and whether any swing needs changing;
  - whether a fight's length feels right (a gallo in about 4 taps);
  - whether bursting feels like a piñata bursting.

  Record the answers in the doc.

---

## After this

- **Gallo 1b, him fighting back.**
  - His stand-in moves: the peck flurry and the spur kick, with wind-ups you can read and recoveries.
  - Your hearts: 3, growing with levels, and healed by C eating a crop.
  - The dodge (Space, and a button), being hit (knockback, dropping what you hold), and fainting at the garden an hour later.
  - The phone's joystick.
  - The dodge, stagger, faint and eat clips, picked from looks A, B and C.
- **Gallo 2:** his picked clips, the crow for help, and rivals and raiders fought in the plot.
- **Gallo 3:** the papelería and its bats.
- **Open questions from 2b-2** that are still open:
  - folding and re-sending a resident resets its unhappy days;
  - a new resident counts as fed;
  - Q doesn't cycle to the empty hand;
  - leavers vanish instead of walking out.
