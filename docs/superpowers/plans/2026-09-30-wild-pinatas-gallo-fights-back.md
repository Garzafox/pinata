# Wild piñatas, part 3, Gallo 1b: him fighting back. Implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The gallo fights back, and the gardener can be hurt.
- **His moves:** a gallo that confronts you starts a move when you're in range: a peck flurry up close, or a spur kick from further off with a leap at you. Each has a wind-up you can read (a red "!" over him), a strike, and a recovery that leaves you an opening.
- **Getting hit:** a move that lands takes its power from your hearts, knocks you back and makes you stagger. You drop a food you were holding.
- **Your defences:**
  - You have 3 hearts, growing with your level, and they come back by the hour out of a fight.
  - Space (or 🌀) dodges: a dash, with a moment when nothing lands.
  - C (or 😋) eats the food in your hand for hearts.
- **Fainting:** at no hearts you faint. The stack in your hand is left where you fell, the screen fades, and you wake at the garden an hour later with every heart.
- **On a phone:** a joystick walks you.
- **Picking a look:** the dodge, the hit taken, fainting and eating come in looks A, B and C, picked with `?golpe=` like the bat's.

**Architecture:**
- **Pure (tested with `node --test`):**
  - `mundo/guard.ts`: the hearts, the dodge's timings, healing.
  - `fauna/moves.ts`: the moves library and its geometry. The sim (`FaunaSim.startMove`, `doMove`, `onStrike`, `down`) runs it for confronting piñatas.
  - `mundo/fight.ts` gains `guard`, `struck`, `faint`, `fainting` and `wake`.
  - Additions elsewhere:
    - **Pickups:** dropped stacks.
    - **Hands:** `Feeding.eat` (C).
    - **Save:** `Partida.hearts`.
- **The clips:** `humano/pose.ts` gains the dodge, stagger, faint and eat clips in three looks, as keyed one-shots.
- **The park:**
  - `jardin/gardener.tsx` gets a joystick and shoves (a dash, a knockback).
  - `faunaGame.tsx` wires the strikes, the dodge, eating, healing by the hour and waking.
  - `Fauna.tsx` gets the moves' clips and the "!".
  - `Hands.tsx` gets the hearts, the keys, the phone's joystick and thumb buttons, and the faint's fade.
  - Park.tsx is not touched.

**Tech Stack:** TypeScript 7 (strict), React 19, @react-three/fiber 9, drei, three 0.186, Node 26's test runner, plain CSS modules.

**Spec:** [`docs/pinata-logic-and-behaviour.md`](../../pinata-logic-and-behaviour.md), part 3, decisions 90, 97, 100, 106, 108, 116 and 117, and part 1's decisions 18 and 21–26. It builds on Gallo 1a ([`2026-09-30-wild-pinatas-gallo-bat.md`](2026-09-30-wild-pinatas-gallo-bat.md)).

**Choices made while planning** (for the user to change):
1. **Only the gallo fights back.** The conejo and the venado still confront you and stand there until their own slices (decision 86).
2. **His moves:**
   - The peck flurry is three pecks of ½ heart. Because nothing lands for 0.6 s after a hit (decision 106), one peck of each flurry lands.
   - The spur kick leaps 1.4 m and knocks you back 1.5 m for 1 heart.
   - A move's damage is its power × the gallo's strength, so a higher-level gallo hits harder.
3. **Hitting him mid-move:** a hit during his wind-up, or a smash at any time, breaks off his move.
4. **A red paper "!"** bounces over a piñata winding up a move, so his stand-in clips' wind-ups read.
5. **Dropped things:**
   - A hit drops one of the food you hold at your feet, where a piñata may eat it.
   - Fainting leaves the whole stack you held (never the bat) where you fell; E picks it up.
   - Stacks lie there until the next day, and are saved.
6. **Healing:** maíz gives 1 heart, zanahoria ½, tuna ½, and the park's other foods ¼. Cempasúchil can't be eaten yet, because its harvest is seeds, not something you hold.
7. **The dodge** dashes the way you face.
8. **The looks:** the dodge, stagger, faint and eat clips follow `?golpe=`, one letter for all the gardener's fight clips.
9. **On a phone, taps don't walk any more** (decision 97). The joystick, bottom left above the day panel, does. 🌀 (dodge) and 😋 (eat) sit above 💥 on the right.
10. **Fainting** fades the screen, and you wake where a new game starts, in the garden at (0, 6).
11. **Your hearts are saved** with the game.

## Global Constraints

- **Plain CSS modules, never Tailwind.** Each `*.module.css` gets its `.d.ts` from `node scripts/css-types.mjs`. That script writes many other `.d.ts` files too; they're ignored, so stage only this plan's (`parque/Hands.module.css.d.ts`, which is tracked).
- **Pure modules** (everything in `mundo/` and in `fauna/` that isn't `*.tsx`) import their siblings **with the `.ts` extension** and bring types in with `import type`. No `enum`, `namespace` or constructor parameter properties. `.tsx` files import extensionless.
- **File headers** follow the repo: `// PROTOTYPE — …` with plain-prose comments and doc comments on exported names. No new dependencies.
- **Other sessions have uncommitted work in this worktree:** `parque/Park.tsx`, `parque/dayPanel.tsx`, `parque/load.ts`, `humano/HumanoStage.tsx`, `humano/humans.ts`, `mariachi/`, `paper/bakers.ts`, the `gente` files, some docs and routes. This plan touches none of them.
  - Stage by explicit path only. Never `git add -A` or `.`, and never `git stash`.
  - Other sessions commit on this branch too.
- **Commit messages** say what was built and what was verified, in plain prose, and end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` (that model name, not another).
- **Checks:**
  - Type-check with `node_modules/.bin/tsc --noEmit -p tsconfig.json`; only this plan's files must be clean, so grep its output for `fauna/|mundo/|parque/|jardin/|humano/|vestidor/`.
  - Test with `pnpm test:fauna`: **237 tests before this plan, 255 after** (242 after Task 1, 248 after Task 2, 255 after Task 3).
  - Run the clip checks with `node scripts/humano/check.mjs` (all `ok`).
- **The code below was run** in a scratch copy at the plan's base, task by task in this order, with those counts and a clean type-check after each. The park was then checked headless, including frame times equal to the base's (16.7 ms median at 1280×800).
- **Edits are exact.** Each "find" block below occurs exactly once in the file as it stands when that edit is applied, top to bottom in the order given. Apply them with an exact-string replace.
- **Links for the user** are whole URLs, e.g. `http://localhost:3003/prototype/parque?fauna=1`.
- **Browser checks** never use `localhost`, so the user's own save isn't touched.
  - Use `http://127.0.0.1:3003/…`, or `http://[::1]:3003/…` if the server listens only on IPv6.
  - The Browser pane stops animating while it's hidden, so check headless (Playwright-core Chrome on the GPU, the `scripts/parque/shots.mjs` pattern) unless the pane is showing.
  - The dev handles are `__game`, `__gardener`, `__cielo` and `__jardin` (`camera`, `controls`).

## File structure

| File | Task | Responsibility |
| --- | --- | --- |
| `mundo/guard.ts` (new) | 1 | `HEARTS`, `DODGE`, `SAFE_AFTER`, `REGEN_AFTER`, `HEAL`, `heartsFor`, `Hurt`, `Guard`, `BodyClip` |
| `mundo/partida.ts` | 1 | `Partida.hearts`, saved in the meta |
| `fauna/moves.ts` (new) | 2 | `MOVES` (peck, spur), `KIND_MOVES`, `Doing`, `moveDur`, `phaseOf`, `landsAt`, `pickMove`, `lands` |
| `fauna/wild.ts`, `fauna/sim.ts` | 2 | `Wild.move/moveIn`; `Strike`, `FaunaSim.onStrike`, `down`, `startMove`, `doMove`; hits break moves off |
| `mundo/fight.ts`, `mundo/pickups.ts`, `mundo/feeding.ts` | 3 | `Fight.guard/struck/faint/fainting/wake`, `FAINT_FOR`; dropped stacks (`Pickup.n`, `drop`); `Feeding.eat` (C), `HandTimings.eat`, `heal`, `eatClip`, `ActClip` with `BodyClip` |
| `humano/pose.ts`, `scripts/humano/check.mjs` | 4 | `DASH`, `STAGGER`, `FAINT`, `EAT`; `dodgeA…eatC`; their checks |
| `jardin/gardener.tsx` | 5 | `GardenerState.stick` (joystick), `push` (shoves), `STICK_RUN` |
| `parque/faunaGame.tsx`, `parque/FightView.tsx` | 5 | strikes, the dodge, eating, healing by the hour, waking at `WAKE`; no tap-to-walk on phones |
| `fauna/Fauna.tsx` | 5 | the moves' clips, the wind-up "!" |
| `parque/Hands.tsx`(+css) | 5 | the hearts, Space and C, the joystick and 🌀 😋, the faint's fade |

---

### Task 1: The gardener's hearts

**Files:**
- Create: `src/pinata/prototype/mundo/guard.ts`, `src/pinata/prototype/mundo/guard.test.ts`
- Modify: `src/pinata/prototype/mundo/partida.ts`, `src/pinata/prototype/mundo/partida.test.ts`

**Interfaces:**
- Produces:
  - **Numbers:** `HEARTS = { start: 3, perLevels: 2, max: 8 }`, `DODGE = { dist: 3, dur: 0.25, safe: 0.3, cooldown: 0.8 }`, `SAFE_AFTER = 0.6`, `REGEN_AFTER = 10`, and `HEAL: Record<FoodKey, number>`.
  - **Functions and types:** `heartsFor(level)`, `type Hurt = 'safe' | 'hurt' | 'faint'`, and `type BodyClip` (`dodge|stagger|faint|eat` + a look).
  - **`class Guard(max, hearts?)`:**
    - fields `hearts`, `max`, `safe`, `cool`, `since`, `regen`;
    - `setMax(max)`, `dodge() → boolean`, `hurt(power) → Hurt`, `eat(food) → hearts back`, `revive()`, `tick(dt, hours = 0)`.
  - **The save:** `Partida.hearts: number | null` (null means full), saved as `meta.hearts`.

- [ ] **Step 1: Write the failing tests.** Create `mundo/guard.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DODGE, Guard, HEAL, REGEN_AFTER, SAFE_AFTER, heartsFor } from './guard.ts'

test('3 hearts at level 1, one more every 2 levels, at most 8', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 9, 11, 30].map(heartsFor), [3, 3, 4, 4, 5, 7, 8, 8])
})

test('a hit takes its power in hearts, then nothing lands for a moment; at no hearts the gardener faints', () => {
  const g = new Guard(3)
  assert.equal(g.hurt(0.5), 'hurt')
  assert.equal(g.hearts, 2.5)
  assert.equal(g.hurt(0.5), 'safe')
  g.tick(SAFE_AFTER + 0.01)
  assert.equal(g.hurt(2), 'hurt')
  g.tick(SAFE_AFTER + 0.01)
  assert.equal(g.hurt(1), 'faint')
  assert.equal(g.hearts, 0)
  g.revive()
  assert.equal(g.hearts, 3)
})

test('a dodge keeps hits off for a moment and needs its cooldown', () => {
  const g = new Guard(3)
  assert.equal(g.dodge(), true)
  assert.equal(g.hurt(1), 'safe')
  assert.equal(g.dodge(), false)
  g.tick(DODGE.safe + 0.01)
  assert.equal(g.hurt(1), 'hurt')
  g.tick(DODGE.cooldown)
  assert.equal(g.dodge(), true)
})

test('food from the hand heals, never past full; out of a fight a heart comes back each game hour', () => {
  const g = new Guard(4, 1)
  assert.equal(g.eat('maiz'), HEAL.maiz)
  assert.equal(g.eat('zanahoria'), 0.5)
  assert.equal(g.hearts, 2.5)
  g.hurt(0.5)
  g.tick(1, 3)
  assert.equal(g.hearts, 2, 'too soon after a hit')
  g.tick(REGEN_AFTER, 0.6)
  g.tick(0.1, 0.6)
  assert.equal(g.hearts, 3)
  g.tick(0.1, 5)
  assert.equal(g.hearts, 4)
  assert.equal(new Guard(4, 3.5).eat('maiz'), 0.5)
})

test('a new level grows the hearts', () => {
  const g = new Guard(3, 2)
  g.setMax(4)
  assert.deepEqual([g.max, g.hearts], [4, 3])
  g.setMax(3)
  assert.deepEqual([g.max, g.hearts], [3, 3])
})
```

`mundo/partida.test.ts` (the hearts round-trip; an older save has none):

Edit 1 of 3 — find:

```ts
  p.progress.xp = 235
  p.candy = 17
  const sim = new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 1, brain: utilityBrain, perception: allRound, areas: p.areas })
  const w = sim.population.add(KINDS.conejo, { x: 30, z: 0 })
```

replace with:

```ts
  p.progress.xp = 235
  p.candy = 17
  p.hearts = 2.5
  const sim = new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 1, brain: utilityBrain, perception: allRound, areas: p.areas })
  const w = sim.population.add(KINDS.conejo, { x: 30, z: 0 })
```

Edit 2 of 3 — find:

```ts
  assert.equal(q.progress.level, 2)
  assert.equal(q.candy, 17)
  assert.equal(q.bag.bate, 1)
  assert.equal(q.areas.get('conejo', 5, 5), 40)
```

replace with:

```ts
  assert.equal(q.progress.level, 2)
  assert.equal(q.candy, 17)
  assert.equal(q.hearts, 2.5)
  assert.equal(q.bag.bate, 1)
  assert.equal(q.areas.get('conejo', 5, 5), 40)
```

Edit 3 of 3 — find:

```ts
  assert.equal(p.bag.maiz, 4)
  assert.equal(p.candy, 0)
  assert.deepEqual(p.remembered.map((m) => m.hp), [undefined, 12])
})
```

replace with:

```ts
  assert.equal(p.bag.maiz, 4)
  assert.equal(p.candy, 0)
  assert.equal(p.hearts, null)
  assert.deepEqual(p.remembered.map((m) => m.hp), [undefined, 12])
})
```

- [ ] **Step 2: Run them and see them fail.** Run `pnpm test:fauna`. Expected: `ERR_MODULE_NOT_FOUND` for `./guard.ts`, and the partida tests failing on `hearts`.

- [ ] **Step 3: Create `mundo/guard.ts`:**

```ts
// PROTOTYPE — the gardener's hearts (docs/pinata-logic-and-behaviour.md, decisions 18, 22, 90, 100 and 106): HEARTS.start
// at level 1 and one more every HEARTS.perLevels levels, up to HEARTS.max. A piñata's hit takes its move's power in
// hearts; for SAFE_AFTER s after a hit nothing else lands (a peck flurry can't chain), and a dodge is DODGE.safe s when
// nothing lands, ready again DODGE.cooldown s after. At no hearts the gardener faints. Out of a fight (REGEN_AFTER s since
// the last hit) a heart comes back each game hour, and eating food from the hand heals at once (HEAL). Pure.
import type { Golpe } from './bat.ts'
import type { FoodKey } from './items.ts'

/** the gardener's clips for dodging, being hit, fainting and eating, in the look the bat's uses (`?golpe=`) */
export type BodyClip = `${'dodge' | 'stagger' | 'faint' | 'eat'}${Golpe}`

/** hearts at level 1, one more every `perLevels` levels, at most `max` */
export const HEARTS = { start: 3, perLevels: 2, max: 8 }
/** the dodge: a dash of `dist` m over `dur` s, nothing landing for `safe` s, ready again after `cooldown` s */
export const DODGE = { dist: 3, dur: 0.25, safe: 0.3, cooldown: 0.8 }
/** s after a hit when nothing else lands */
export const SAFE_AFTER = 0.6
/** s since the last hit before hearts come back with the hours */
export const REGEN_AFTER = 10
/** hearts a food eaten from the hand gives back: the garden's crops most (decision 100), the park's a little */
export const HEAL: Record<FoodKey, number> = { zanahoria: 0.5, maiz: 1, tuna: 0.5, trebol: 0.25, bellota: 0.25, semillas: 0.25 }

/** the most hearts at a level */
export const heartsFor = (level: number) => Math.min(HEARTS.max, HEARTS.start + Math.floor((Math.max(1, level) - 1) / HEARTS.perLevels))

/** what a hit did: nothing (it was dodged, or came too soon after the last), hurt, or left no hearts */
export type Hurt = 'safe' | 'hurt' | 'faint'

export class Guard {
  hearts: number
  max: number
  /** s left when nothing lands */
  safe = 0
  /** s until the dodge is ready */
  cool = 0
  /** s since the last hit */
  since = Infinity
  /** game hours gathered toward the next heart back */
  regen = 0

  constructor(max: number, hearts = max) {
    this.max = max
    this.hearts = Math.max(0, Math.min(max, hearts))
  }

  /** a new level's most hearts: the hearts grow with it */
  setMax(max: number) {
    if (max > this.max) this.hearts += max - this.max
    this.max = max
    this.hearts = Math.min(this.hearts, max)
  }

  /** a dodge, if it's ready: nothing lands for DODGE.safe s */
  dodge(): boolean {
    if (this.cool > 0) return false
    this.safe = Math.max(this.safe, DODGE.safe)
    this.cool = DODGE.cooldown
    return true
  }

  /** a hit of `power` hearts */
  hurt(power: number): Hurt {
    if (this.safe > 0 || this.hearts <= 0) return 'safe'
    this.hearts = Math.max(0, this.hearts - power)
    this.since = 0
    this.regen = 0
    this.safe = SAFE_AFTER
    return this.hearts <= 1e-9 ? 'faint' : 'hurt'
  }

  /** `food` eaten from the hand: the hearts it gives back (0 when they're full) */
  eat(food: FoodKey): number {
    const got = Math.min(HEAL[food], this.max - this.hearts)
    this.hearts += got
    return got
  }

  /** woken at the garden: all hearts back */
  revive() {
    this.hearts = this.max
    this.safe = 0
    this.regen = 0
  }

  /** `dt` real s and `hours` game hours went by */
  tick(dt: number, hours = 0) {
    this.safe = Math.max(0, this.safe - dt)
    this.cool = Math.max(0, this.cool - dt)
    this.since += dt
    if (this.hearts >= this.max || this.since < REGEN_AFTER) return void (this.regen = 0)
    this.regen += hours
    while (this.regen >= 1 && this.hearts < this.max) {
      this.regen -= 1
      this.hearts = Math.min(this.max, this.hearts + 1)
    }
  }
}
```

- [ ] **Step 4: Edit `mundo/partida.ts`:**

Edit 1 of 6 — find:

```ts
// of caught piñatas, what each area thinks of them, the remembered piñatas, the day, today's pickups and the garden
// (decision 56: kept raw here, checked and laid down by the page, which knows its ground) — loaded from the Store when
// the park opens and handed to the Saver as they change; the gardener's experience and candy ride in the meta. A new day
// fades the areas, puts the pickups back, clears the food left on the ground and makes the remembered piñatas whole.
import { type Card, normalizeDeck, normalizeGenes } from '../fauna/deck.ts'
```

replace with:

```ts
// of caught piñatas, what each area thinks of them, the remembered piñatas, the day, today's pickups and the garden
// (decision 56: kept raw here, checked and laid down by the page, which knows its ground) — loaded from the Store when
// the park opens and handed to the Saver as they change; the gardener's experience, candy and hearts ride in the meta. A new day
// fades the areas, puts the pickups back, clears the food left on the ground and makes the remembered piñatas whole.
import { type Card, normalizeDeck, normalizeGenes } from '../fauna/deck.ts'
```

Edit 2 of 6 — find:

```ts
  /** the gardener's candy (from bursts, decision 99) */
  candy?: number
}

```

replace with:

```ts
  /** the gardener's candy (from bursts, decision 99) */
  candy?: number
  /** the gardener's hearts (decision 100; absent: full) */
  hearts?: number
}

```

Edit 3 of 6 — find:

```ts
  /** the gardener's candy */
  candy = 0

  /** reads the save; a missing or older one leaves a new game */
```

replace with:

```ts
  /** the gardener's candy */
  candy = 0
  /** the gardener's hearts as saved (null: full; the page keeps them within its level's most) */
  hearts: number | null = null

  /** reads the save; a missing or older one leaves a new game */
```

Edit 4 of 6 — find:

```ts
    this.progress.xp = num(meta.xp) ? Math.max(0, Math.floor(meta.xp)) : 0
    this.candy = num(meta.candy) ? Math.max(0, Math.floor(meta.candy)) : 0
    this.bag = normalizeBag(await store.get('bag'))
    this.deck = normalizeDeck(await store.get('deck'))
```

replace with:

```ts
    this.progress.xp = num(meta.xp) ? Math.max(0, Math.floor(meta.xp)) : 0
    this.candy = num(meta.candy) ? Math.max(0, Math.floor(meta.candy)) : 0
    this.hearts = num(meta.hearts) && meta.hearts > 0 ? meta.hearts : null
    this.bag = normalizeBag(await store.get('bag'))
    this.deck = normalizeDeck(await store.get('deck'))
```

Edit 5 of 6 — find:

```ts
  /** hands every part to the saver (written with its next batch) */
  save(saver: Saver, now: { hours: number; pickups: Pickups; sim: FaunaSim | null; garden?: GardenSave }) {
    saver.put('meta', { version: SAVE_VERSION, day: this.day, hours: now.hours, nextId: Math.max(this.nextId, now.sim?.population.nextId ?? 1), xp: this.progress.xp, candy: this.candy } satisfies Meta)
    saver.put('bag', this.bag)
    saver.put('deck', this.deck)
```

replace with:

```ts
  /** hands every part to the saver (written with its next batch) */
  save(saver: Saver, now: { hours: number; pickups: Pickups; sim: FaunaSim | null; garden?: GardenSave }) {
    saver.put('meta', { version: SAVE_VERSION, day: this.day, hours: now.hours, nextId: Math.max(this.nextId, now.sim?.population.nextId ?? 1), xp: this.progress.xp, candy: this.candy, ...(this.hearts === null ? {} : { hearts: this.hearts }) } satisfies Meta)
    saver.put('bag', this.bag)
    saver.put('deck', this.deck)
```

Edit 6 of 6 — find:

```ts
    this.progress.xp = 0
    this.candy = 0
  }
}
```

replace with:

```ts
    this.progress.xp = 0
    this.candy = 0
    this.hearts = null
  }
}
```

- [ ] **Step 5: Run the checks.** `pnpm test:fauna` should give `ℹ pass 242`, `ℹ fail 0`. The tsc grep should print nothing.

- [ ] **Step 6: Commit**

```bash
git add src/pinata/prototype/mundo/guard.ts src/pinata/prototype/mundo/guard.test.ts src/pinata/prototype/mundo/partida.ts src/pinata/prototype/mundo/partida.test.ts
git commit -m "Mundo: the gardener's hearts — 3 at level 1 and one more every 2 levels up to 8, a hit taking its power in hearts with 0.6 s after it when nothing else lands, a dodge (a 3 m dash over 0.25 s) keeping hits off for 0.3 s and ready again after 0.8 s, no hearts a faint, food from the hand healing at once (maíz 1, zanahoria and tuna ½, the park's other foods ¼) and out of a fight a heart back each game hour, a new level growing the hearts, and the hearts saved with the game (242 tests, tsc clean)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: The gallo's moves

**Files:**
- Create: `src/pinata/prototype/fauna/moves.ts`, `src/pinata/prototype/fauna/moves.test.ts`
- Modify: `src/pinata/prototype/fauna/wild.ts`, `src/pinata/prototype/fauna/sim.ts`

**Interfaces:**
- Produces:
  - **The library (`moves.ts`):**
    - `MoveKey = 'peck' | 'spur'`, `MovePhase`, `Move`, and `MOVES`.
    - `KIND_MOVES = { gallo: ['peck', 'spur'] }`.
    - `Doing { key, t, landed }`.
    - `moveDur(m)`, `phaseOf(m, t)`, `landsAt(m, i)` and `pickMove(kind, dist)`.
    - `lands(m, from & { yaw }, g, r)`.
  - **Wild piñatas:** `Wild.move: Doing | null` and `Wild.moveIn` (cooldown s).
  - **The sim:**
    - `Strike { id, kind, move, power, knock, from }`.
    - `FaunaSim.onStrike(s)`, set by the page, and `FaunaSim.down`.
    - `startMove(w)` and `doMove(w, dt)`.
    - A hit in a move's wind-up, or a smash, breaks the move off, and a daze clears it.

- [ ] **Step 1: Write the failing tests.** Create `fauna/moves.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Brain } from './brain.ts'
import { WOOD } from './hurt.ts'
import { KINDS } from './kinds.ts'
import { MOVES, lands, landsAt, moveDur, phaseOf, pickMove } from './moves.ts'
import type { Ground } from './population.ts'
import { allRound } from './senses.ts'
import { FaunaSim, type Strike } from './sim.ts'

const meadow: Ground = { walkable: () => true, habitat: () => 'pradera' }
/** a brain that always confronts */
const angry: Brain = { key: 'utility', decide: () => ({ intent: 'confront', scores: null, reason: 'test' }) }

function fight(kind: 'gallo' | 'conejo' = 'gallo', x = 1) {
  const sim = new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 1, brain: angry, perception: allRound })
  const strikes: Strike[] = []
  sim.onStrike = (s) => void strikes.push(s)
  const w = sim.population.add(KINDS[kind], { x, z: 0 })
  w.fresh = false
  return { sim, w, strikes, run: (s: number) => { for (let t = 0; t < s; t += 1 / 60) sim.tick(1 / 60, 0, 0) } }
}

test('the gallo pecks close and spur-kicks from further; a kind without moves has none', () => {
  assert.equal(pickMove('gallo', 0.8), 'peck')
  assert.equal(pickMove('gallo', 2), 'spur')
  assert.equal(pickMove('gallo', 4), null)
  assert.equal(pickMove('conejo', 0.8), null)
  const m = MOVES.peck
  assert.deepEqual([phaseOf(m, 0.1), phaseOf(m, m.wind + 0.1), phaseOf(m, m.wind + m.strike + 0.1), phaseOf(m, moveDur(m))], ['wind', 'strike', 'recover', null])
  assert.ok(landsAt(m, 0) > m.wind && landsAt(m, 2) < m.wind + m.strike)
})

test('a landing meets the gardener within its reach and in front, not behind or out of reach', () => {
  const at = { x: 0, z: 0, yaw: 0 }
  assert.equal(lands(MOVES.peck, at, { x: 0.9, z: 0 }, 0.3), true)
  assert.equal(lands(MOVES.peck, at, { x: -0.9, z: 0 }, 0.3), false)
  assert.equal(lands(MOVES.peck, at, { x: 2, z: 0 }, 0.3), false)
  assert.equal(lands(MOVES.peck, at, { x: 0.5, z: -0.5 }, 0.3), true)
})

test('a confronting gallo beside the gardener winds up, pecks three times, recovers, then waits before the next', () => {
  const { w, strikes, run } = fight()
  run(0.25)
  assert.equal(w.move?.key, 'peck')
  assert.equal(strikes.length, 0, 'nothing lands in the wind-up')
  run(MOVES.peck.wind + MOVES.peck.strike)
  assert.equal(strikes.length, 3)
  assert.ok(Math.abs(strikes[0]!.power - 0.5 * w.genes.body.strength) < 1e-9)
  run(MOVES.peck.recover)
  assert.equal(w.move, null)
  assert.ok(w.moveIn > 0)
})

test('the spur kick leaps at the gardener and knocks them back', () => {
  const { w, strikes, run } = fight('gallo', 2)
  run(0.1)
  assert.equal(w.move?.key, 'spur')
  run(moveDur(MOVES.spur))
  assert.ok(w.x < 2 - 0.5, `it leapt (${w.x.toFixed(2)})`)
  assert.equal(strikes.length, 1)
  assert.equal(strikes[0]!.knock, MOVES.spur.knock)
})

test('a hit in its wind-up breaks the move off, as a smash does at any time; none starts while the gardener is down', () => {
  const { sim, w, strikes, run } = fight()
  run(0.1)
  assert.equal(w.move?.key, 'peck')
  sim.hit(w.id, WOOD / 10, { from: { x: 0, z: 0 } })
  assert.equal(w.move, null)
  assert.ok(w.moveIn > 0)
  const b = fight()
  b.sim.down = true
  b.run(2)
  assert.equal(b.w.move, null)
  assert.equal(b.strikes.length, 0)
  assert.equal(strikes.length, 0)
})

test('a conejo, with no moves, confronts and never strikes', () => {
  const { w, strikes, run } = fight('conejo')
  run(3)
  assert.equal(w.move, null)
  assert.equal(strikes.length, 0)
})
```

- [ ] **Step 2: Run them and see them fail.** `pnpm test:fauna`: `ERR_MODULE_NOT_FOUND` for `./moves.ts`.

- [ ] **Step 3: Create `fauna/moves.ts`:**

```ts
// PROTOTYPE — the piñatas' moves (docs/pinata-logic-and-behaviour.md, decisions 21, 22, 23, 26 and 108): a shared
// library, each move a wind-up you can read, a strike when it lands (once, or a few times for a flurry), and a recovery
// that leaves an opening. A confronting piñata of a kind with moves starts one when the gardener comes within its range;
// a landing meets the gardener if they're within its reach and in front of it, and takes its power in hearts times the
// attacker's strength. In the first version only the gallo fights back, with his stand-ins (decision 108): the peck
// flurry is his eat clip played quick, the spur kick his flap with a leap at you. Pure data and geometry.
import type { Point } from './body.ts'
import type { KindKey } from './kinds.ts'

export type MoveKey = 'peck' | 'spur'
export type MovePhase = 'wind' | 'strike' | 'recover'

export interface Move {
  key: MoveKey
  /** in a few words, for the panel */
  name: string
  /** s: the wind-up you can read, the strike (its hits land through it), the recovery when it's open */
  wind: number
  strike: number
  recover: number
  /** hearts a landing takes, times the attacker's strength */
  power: number
  /** how many times it lands in its strike */
  hits: number
  /** how far from the piñata it reaches (m), and how wide either side of where it faces (rad) */
  reach: number
  arc: number
  /** m it springs at the gardener through its strike (the spur kick's leap) */
  leap: number
  /** m a landing knocks the gardener back */
  knock: number
  /** it starts this move with the gardener this far off (m, from–to) */
  range: [number, number]
  /** s before it starts another */
  cooldown: number
  /** its clip in each phase, and the clip's speed */
  clips: Record<MovePhase, { clip: string; speed: number }>
}

export const MOVES: Record<MoveKey, Move> = {
  peck: {
    key: 'peck',
    name: 'peck flurry',
    wind: 0.45,
    strike: 0.6,
    recover: 0.6,
    power: 0.5,
    hits: 3,
    reach: 1.0,
    arc: 0.9,
    leap: 0,
    knock: 0.3,
    range: [0, 1.2],
    cooldown: 1.2,
    clips: { wind: { clip: 'eat', speed: 0.25 }, strike: { clip: 'eat', speed: 2.5 }, recover: { clip: 'idle', speed: 1 } },
  },
  spur: {
    key: 'spur',
    name: 'spur kick',
    wind: 0.6,
    strike: 0.25,
    recover: 0.8,
    power: 1,
    hits: 1,
    reach: 1.1,
    arc: 0.8,
    leap: 1.4,
    knock: 1.5,
    range: [1.2, 2.6],
    cooldown: 2,
    clips: { wind: { clip: 'flap', speed: 0.6 }, strike: { clip: 'flap', speed: 2.2 }, recover: { clip: 'idle', speed: 1 } },
  },
}

/** each kind's moves, tried in order (none: it doesn't fight back yet) */
export const KIND_MOVES: Partial<Record<KindKey, readonly MoveKey[]>> = { gallo: ['peck', 'spur'] }

/** a move under way: which, s into it, and how many of its hits have landed (or missed) */
export interface Doing {
  key: MoveKey
  t: number
  landed: number
}

export const moveDur = (m: Move) => m.wind + m.strike + m.recover

/** the phase at `t` s into the move (null once it's over) */
export function phaseOf(m: Move, t: number): MovePhase | null {
  if (t < m.wind) return 'wind'
  if (t < m.wind + m.strike) return 'strike'
  return t < moveDur(m) ? 'recover' : null
}

/** when its `i`-th hit lands (s into the move) */
export const landsAt = (m: Move, i: number) => m.wind + (m.strike * (i + 0.5)) / m.hits

/** the move a piñata of `kind` starts with the gardener `dist` m off: the first whose range holds it, or none */
export function pickMove(kind: KindKey, dist: number): MoveKey | null {
  for (const k of KIND_MOVES[kind] ?? []) {
    const [lo, hi] = MOVES[k].range
    if (dist >= lo && dist <= hi) return k
  }
  return null
}

/** whether a landing from a piñata at `from`, facing `yaw` (heading = atan2(−dz, dx)), meets a gardener at `g` whose
 * body is `r` m round: within reach of it and in front */
export function lands(m: Move, from: Point & { yaw: number }, g: Point, r: number): boolean {
  const dx = g.x - from.x
  const dz = g.z - from.z
  const d = Math.hypot(dx, dz)
  if (d > m.reach + r) return false
  if (d < 1e-6) return true
  const off = Math.atan2(-dz, dx) - from.yaw
  return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) <= m.arc + Math.atan2(r, d)
}
```

- [ ] **Step 4: Edit `fauna/wild.ts`:**

Edit 1 of 3 — find:

```ts
// of its changes of mind that the debug panel shows. It thinks a few times a second (THINK), not every frame. Its level
// (decision 74) grows its body a tenth a level, baked into its genes when it appears. Hit (hurt.ts), it can be staggered,
// held still a moment by the hit-stop, and dazed.
import type { Mover, Point } from './body.ts'
import type { Brain, Decision, Intent } from './brain.ts'
import type { Kind, KindKey, Sex } from './kinds.ts'
import type { Rng } from './rng.ts'
import { bodyScale } from '../mundo/levels.ts'
```

replace with:

```ts
// of its changes of mind that the debug panel shows. It thinks a few times a second (THINK), not every frame. Its level
// (decision 74) grows its body a tenth a level, baked into its genes when it appears. Hit (hurt.ts), it can be staggered,
// held still a moment by the hit-stop, and dazed. A kind that fights back has a move under way, or one cooling down
// (moves.ts).
import type { Mover, Point } from './body.ts'
import type { Brain, Decision, Intent } from './brain.ts'
import type { Kind, KindKey, Sex } from './kinds.ts'
import type { Doing } from './moves.ts'
import type { Rng } from './rng.ts'
import { bodyScale } from '../mundo/levels.ts'
```

Edit 2 of 3 — find:

```ts
  stagger: number
  frozen: number
  /** where its group appeared */
  home: Point
```

replace with:

```ts
  stagger: number
  frozen: number
  /** the move it's making at the gardener (moves.ts), and s before it may start another */
  move: Doing | null
  moveIn: number
  /** where its group appeared */
  home: Point
```

Edit 3 of 3 — find:

```ts
    stagger: 0,
    frozen: 0,
    home,
    x: at.x,
```

replace with:

```ts
    stagger: 0,
    frozen: 0,
    move: null,
    moveIn: 0,
    home,
    x: at.x,
```

`fauna/sim.ts`:

Edit 1 of 9 — find:

```ts
// knocks it back and staggers it, at its daze line it's dazed (a card catches it, `catch`), and at zero it bursts. A
// dazed one that wakes uncaught flees, trusting the gardener not at all, and its area hears of it. Hurt, it heals over
// a game day (`heal`). Fauna.tsx draws it; the page hands it the gardener's bag through `spend`.
import { Areas } from '../mundo/areas.ts'
import { type Soft, separate } from '../mundo/collide.ts'
```

replace with:

```ts
// knocks it back and staggers it, at its daze line it's dazed (a card catches it, `catch`), and at zero it bursts. A
// dazed one that wakes uncaught flees, trusting the gardener not at all, and its area hears of it. Hurt, it heals over
// a game day (`heal`). A confronting piñata of a kind that fights back starts a move when the gardener comes in range
// (moves.ts): it winds up facing them, strikes (the spur kick leaping at them), and each landing that meets them is
// handed to the page (`onStrike`) to take from their hearts; a hit in its wind-up, or a smash, breaks it off, and none
// starts while the gardener is down. Fauna.tsx draws it; the page hands it the gardener's bag through `spend`.
import { Areas } from '../mundo/areas.ts'
import { type Soft, separate } from '../mundo/collide.ts'
```

Edit 2 of 9 — find:

```ts
import { clamp01 } from './stats.ts'
import { BURST, HITBOX, HIT_STOP, KNOCK, STAGGER, WAKE_AREA, damageOf, thinChance } from './hurt.ts'
import { HIT, SCARE, TAME, WITNESS, biteTrust, clampTrust, handTrust } from './trust.ts'
import { THINK, type Wild, selfOf, think } from './wild.ts'
```

replace with:

```ts
import { clamp01 } from './stats.ts'
import { BURST, HITBOX, HIT_STOP, KNOCK, STAGGER, WAKE_AREA, damageOf, thinChance } from './hurt.ts'
import { MOVES, type MoveKey, lands, landsAt, moveDur, phaseOf, pickMove } from './moves.ts'
import { HIT, SCARE, TAME, WITNESS, biteTrust, clampTrust, handTrust } from './trust.ts'
import { THINK, type Wild, selfOf, think } from './wild.ts'
```

Edit 3 of 9 — find:

```ts
}

/** how far off a ripe crop left out in the garden draws the wild piñatas that eat it (m; decision 82) */
export const RAID_RANGE = 60
```

replace with:

```ts
}

/** a piñata's move landing on the gardener: its power in hearts (times its strength), how far it knocks them back, and
 * where from */
export interface Strike {
  id: number
  kind: KindKey
  move: MoveKey
  power: number
  knock: number
  from: Point
}

/** how far off a ripe crop left out in the garden draws the wild piñatas that eat it (m; decision 82) */
export const RAID_RANGE = 60
```

Edit 4 of 9 — find:

```ts
  /** a piñata just became tame, by a bite (the page gives experience for it) */
  onTame: (w: Wild) => void = () => {}
  /** takes one food from the gardener's bag for a bite from the hand; false if there's none left (the page sets it) */
  spend: (food: FoodKey) => boolean = () => true
```

replace with:

```ts
  /** a piñata just became tame, by a bite (the page gives experience for it) */
  onTame: (w: Wild) => void = () => {}
  /** a piñata's move landed on the gardener (the page takes it from their hearts) */
  onStrike: (s: Strike) => void = () => {}
  /** the gardener is down (fainted): no move starts, none lands */
  down = false
  /** takes one food from the gardener's bag for a bite from the hand; false if there's none left (the page sets it) */
  spend: (food: FoodKey) => boolean = () => true
```

Edit 5 of 9 — find:

```ts
      w.sinceHurt += dt
      w.biteIn -= dt
      // held still by a hit's hit-stop; dazed where it stands until it wakes; staggered by a smash
      if (w.frozen > 0) {
```

replace with:

```ts
      w.sinceHurt += dt
      w.biteIn -= dt
      w.moveIn -= dt
      // held still by a hit's hit-stop; dazed where it stands until it wakes; staggered by a smash
      if (w.frozen > 0) {
```

Edit 6 of 9 — find:

```ts
        w.stagger -= dt
        w.state = 'alert'
        continue
      }
```

replace with:

```ts
        w.stagger -= dt
        w.state = 'alert'
        continue
      }
      if (w.move) {
        this.doMove(w, dt)
        continue
      }
```

Edit 7 of 9 — find:

```ts
        continue
      }
      stepBody(w, this.orderFor(w, kind), this.ground, dt, this.r)
      this.feed(w)
    }
    this.bump(dt)
  }

```

replace with:

```ts
        continue
      }
      if (this.startMove(w)) continue
      stepBody(w, this.orderFor(w, kind), this.ground, dt, this.r)
      this.feed(w)
    }
    this.bump(dt)
  }

  /** a confronting piñata (not tame) starts a move if the gardener is in one of its kind's ranges and it's ready; whether
   * it did */
  startMove(w: Wild): boolean {
    if (this.down || w.intent !== 'confront' || w.trust >= TAME || w.moveIn > 0) return false
    const g = this.gardener
    const key = pickMove(w.kind, Math.hypot(g.x - w.x, g.z - w.z))
    if (!key) return false
    w.move = { key, t: 0, landed: 0 }
    w.state = 'alert'
    w.yaw = Math.atan2(-(g.z - w.z), g.x - w.x)
    return true
  }

  /** a move goes on: facing the gardener while it winds up, leaping at them through the strike (stopping short of
   * them), each hit landing at its moment if they're in reach and in front; over, it cools down */
  doMove(w: Wild, dt: number) {
    const d = w.move!
    const m = MOVES[d.key]
    const g = this.gardener
    d.t += dt
    w.state = 'alert'
    const phase = phaseOf(m, d.t)
    if (phase === 'wind') w.yaw = Math.atan2(-(g.z - w.z), g.x - w.x)
    if (phase === 'strike' && m.leap > 0) {
      const step = (m.leap / m.strike) * dt
      const x = w.x + Math.cos(w.yaw) * step
      const z = w.z - Math.sin(w.yaw) * step
      if (Math.hypot(g.x - x, g.z - z) > GARDENER.r + KINDS[w.kind].radius && this.ground.walkable(x, z)) {
        w.x = x
        w.z = z
      }
    }
    while (d.landed < m.hits && d.t >= landsAt(m, d.landed)) {
      d.landed++
      if (!this.down && lands(m, w, g, GARDENER.r)) this.onStrike({ id: w.id, kind: w.kind, move: m.key, power: m.power * w.genes.body.strength, knock: m.knock, from: { x: w.x, z: w.z } })
    }
    if (d.t >= moveDur(m)) {
      w.move = null
      w.moveIn = m.cooldown
    }
  }

```

Edit 8 of 9 — find:

```ts
    w.nextThink = this.now
    this.scared(w, HIT)
    const res = (k: HitResult['kind']): HitResult => ({ kind: k, id: w.id, wild: w.kind, level: w.level, x: w.x, z: w.z })
    if (w.hp <= 0) {
```

replace with:

```ts
    w.nextThink = this.now
    this.scared(w, HIT)
    // a hit in its wind-up, or a smash, breaks off the move it was making
    if (w.move && (o.smash || phaseOf(MOVES[w.move.key], w.move.t) === 'wind')) {
      w.moveIn = MOVES[w.move.key].cooldown
      w.move = null
    }
    const res = (k: HitResult['kind']): HitResult => ({ kind: k, id: w.id, wild: w.kind, level: w.level, x: w.x, z: w.z })
    if (w.hp <= 0) {
```

Edit 9 of 9 — find:

```ts
      w.dazed = kind.catching.dazeSeconds
      w.state = 'dazed'
      return res('dazed')
    }
```

replace with:

```ts
      w.dazed = kind.catching.dazeSeconds
      w.state = 'dazed'
      w.move = null
      return res('dazed')
    }
```

- [ ] **Step 5: Run the checks.** `pnpm test:fauna` should give `ℹ pass 248`, and the tsc grep should print nothing.

- [ ] **Step 6: Commit**

```bash
git add src/pinata/prototype/fauna/moves.ts src/pinata/prototype/fauna/moves.test.ts src/pinata/prototype/fauna/wild.ts src/pinata/prototype/fauna/sim.ts
git commit -m "Fauna: the gallo fights back — a library of moves, each a wind-up you can read, a strike and a recovery; the gallo's peck flurry (three pecks of ½ heart up close, his eat clip played quick) and spur kick (a leap at you from 1.2–2.6 m, 1 heart and a 1.5 m knockback, his flap); a confronting gallo starts one when you're in range, faces you through its wind-up, and each landing that meets you (in reach and in front) is handed to the page with its power times his strength; a hit in its wind-up, or a smash, breaks it off, a daze clears it, and none starts while you're down (248 tests, tsc clean)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Being hit, fainting, eating

**Files:**
- Modify: `src/pinata/prototype/mundo/fight.ts`, `mundo/fight.test.ts`, `mundo/pickups.ts`, `mundo/pickups.test.ts`, `mundo/feeding.ts`, `mundo/feeding.test.ts`

**Interfaces:**
- Consumes: `Guard`, `heartsFor`, `Hurt` and `BodyClip` (Task 1); `Strike` and `FaunaSim.down` (Task 2).
- Produces:
  - **Fainting:** `FAINT_FOR = 2.6`.
  - **The fight:**
    - `FightGame` gains optional `hand()`, `letGo()` and `pickups`.
    - `Fight.guard`, built from the level's hearts and the save's.
    - `Fight.down: number | null`.
    - `struck(strike) → { what: Hurt, knock }`, `faint()`, `fainting(dt) → boolean` and `wake()`.
    - `tick(dt, x, z, hours = 0)` also ticks the hearts.
  - **Pickups:** `Pickup.n?`, `Pickups.dropped` and `drop(item, n, x, z)`. Dropped stacks are saved for the day.
  - **The hands:**
    - `HandTimings.eat?`, `FeedingGame.heal?` and `eatClip?`.
    - `ActClip` includes `BodyClip`.
    - `Feeding.eat()` (C), and E picks up a stack whole.

- [ ] **Step 1: Write the failing tests.** Edit `mundo/fight.test.ts`:

Edit 1 of 2 — find:

```ts
import { swingDur } from './bat.ts'
import { FOLD_HITS, GardenLife } from './dwellers.ts'
import { Fight, type FightGame } from './fight.ts'
import { newCard } from '../fauna/deck.ts'
import { Partida } from './partida.ts'
```

replace with:

```ts
import { swingDur } from './bat.ts'
import { FOLD_HITS, GardenLife } from './dwellers.ts'
import { FAINT_FOR, Fight, type FightGame } from './fight.ts'
import { DODGE, SAFE_AFTER } from './guard.ts'
import { addItem, type ItemKey } from './items.ts'
import { Pickups } from './pickups.ts'
import type { Strike } from '../fauna/sim.ts'
import { newCard } from '../fauna/deck.ts'
import { Partida } from './partida.ts'
```

Edit 2 of 2 — find:

```ts
  assert.equal(fight.stop, 0)
})
```

replace with:

```ts
  assert.equal(fight.stop, 0)
})

/** a gallo's peck (or a spur kick) from just in front of the gardener at (0, 0) */
const peck = (power = 0.5, knock = 0.3): Strike => ({ id: 1, kind: 'gallo', move: 'peck', power, knock, from: { x: 1, z: 0 } })

function hands(start: ItemKey | null) {
  const pickups = new Pickups({ trees: [], bounds: { x0: 0, z0: 0, x1: 1, z1: 1 }, lawn: () => false, open: () => false }, 0)
  const held = { now: start as ItemKey | null }
  const t = setup({ hand: () => held.now, letGo: () => void (held.now = t.partida.bag[held.now!] > 0 ? held.now : null), pickups })
  return { ...t, held, pickups }
}

test('a landing takes its power from the hearts and knocks the gardener away from it; the food held drops at their feet', () => {
  const { fight, partida, sim, held, said } = hands('maiz')
  addItem(partida.bag, 'maiz', 2)
  const hearts = fight.guard.hearts
  const r = fight.struck(peck(0.5, 0.3))
  assert.equal(r.what, 'hurt')
  assert.equal(fight.guard.hearts, hearts - 0.5)
  assert.deepEqual(r.knock, { x: -0.3, z: 0 })
  assert.equal(partida.bag.maiz, 1)
  assert.equal(sim.groundFood.length, 1)
  assert.equal(held.now, 'maiz')
  assert.match(said.at(-1)!, /Gallo: −0.5 ♥/)
  // too soon after it, and in a dodge, nothing lands
  assert.equal(fight.struck(peck()).what, 'safe')
  fight.tick(SAFE_AFTER + 0.01, 50, 50)
  fight.guard.dodge()
  assert.equal(fight.struck(peck()).what, 'safe')
  fight.tick(DODGE.safe + 0.01, 50, 50)
  assert.equal(fight.struck(peck()).what, 'hurt')
})

test('at no hearts the gardener faints: the stack in hand (never the bat) left where they fell, no moves meanwhile, and they wake with every heart', () => {
  const { fight, partida, sim, held, pickups } = hands('tuna')
  addItem(partida.bag, 'tuna', 4)
  fight.guard.hearts = 0.5
  assert.equal(fight.struck(peck(1)).what, 'faint')
  assert.equal(fight.down, 0)
  assert.equal(sim.down, true)
  assert.equal(partida.bag.tuna, 0)
  assert.equal(held.now, null)
  const lying = pickups.near(0, 0, 1)
  assert.deepEqual(lying.map((p) => [p.item, p.n]), [['tuna', 4]])
  assert.equal(fight.struck(peck()).what, 'safe')
  assert.equal(fight.fainting(FAINT_FOR - 0.1), false)
  assert.equal(fight.fainting(0.2), true)
  fight.wake()
  assert.equal(fight.down, null)
  assert.equal(sim.down, false)
  assert.equal(fight.guard.hearts, fight.guard.max)
  const bat = hands('bate')
  bat.fight.guard.hearts = 0.5
  bat.fight.struck(peck(1))
  assert.equal(bat.partida.bag.bate, 1)
  assert.equal(bat.pickups.near(0, 0, 1).length, 0)
})

test('the hearts come back with the game hours out of a fight, not while the gardener is down', () => {
  const { fight } = setup()
  fight.guard.hearts = 1
  fight.tick(20, 50, 50, 2)
  assert.equal(fight.guard.hearts, 3)
  fight.guard.hearts = 1
  fight.down = 0
  fight.tick(20, 50, 50, 2)
  assert.equal(fight.guard.hearts, 1)
})

test('the hearts start from the save, within the level’s most', () => {
  const partida = new Partida()
  partida.hearts = 1.5
  const sim = new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 1, brain: utilityBrain, perception: allRound })
  const f = new Fight({ sim, partida, life: new GardenLife(), at: () => ({ x: 0, z: 0 }), where: () => null, shoo: () => {}, walkable: () => true, say: () => {}, xp: () => {}, r: rng(1) })
  assert.deepEqual([f.guard.hearts, f.guard.max], [1.5, 3])
})
```

`mundo/pickups.test.ts`:

Edit 1 of 1 — find:

```ts
  assert.equal(pouches(at(Math.ceil(far / AREA) * AREA)).length, 2)
})
```

replace with:

```ts
  assert.equal(pouches(at(Math.ceil(far / AREA) * AREA)).length, 2)
})

test('a dropped stack lies where it fell until the next day, and a same-day save keeps it', () => {
  const a = new Pickups(world, 3)
  const d = a.drop('maiz', 5, 60, 120)
  assert.deepEqual(a.near(60, 120, 1).map((p) => [p.id, p.n]), [[d.id, 5]])
  const b = new Pickups(world, 3)
  b.restore(JSON.parse(JSON.stringify(a.toJSON())))
  assert.deepEqual(b.near(60, 120, 1).map((p) => [p.item, p.n]), [['maiz', 5]])
  assert.equal(b.take(d.id), 'maiz')
  assert.equal(b.near(60, 120, 1).length, 0)
  a.newDay(4)
  assert.equal(a.near(60, 120, 1).length, 0)
})
```

`mundo/feeding.test.ts`:

Edit 1 of 1 — find:

```ts
  assert.equal(partida.deck.length, 1)
})
```

replace with:

```ts
  assert.equal(partida.deck.length, 1)
})

test('C eats the food in hand at the bite, hearts back; not with full hearts, nor without a food', () => {
  const healed: string[] = []
  const heart = { n: 2, max: 3 }
  const { f, partida } = game({
    timings: { ...TIMINGS, eat: { bite: 0.45, end: 0.9 } },
    eatClip: 'eatA',
    heal: { full: () => heart.n >= heart.max, eat: (food) => (healed.push(food), (heart.n += 1), 1) },
  })
  addItem(partida.bag, 'maiz', 2)
  f.choose('carta')
  f.eat()
  assert.equal(f.said, 'Hold a food to eat')
  f.choose('maiz')
  f.eat()
  assert.equal(f.game.gardener.act?.clip, 'eatA')
  run(f, 0.4)
  assert.equal(partida.bag.maiz, 2)
  run(f, 0.1)
  assert.equal(partida.bag.maiz, 1)
  assert.deepEqual(healed, ['maiz'])
  assert.match(f.said, /\+1 ♥/)
  run(f, 1)
  f.eat()
  assert.equal(f.said, 'Your hearts are full')
})

test('E picks up a dropped stack whole', () => {
  const { f, partida, pickups } = game()
  pickups.take('tuna:0')
  pickups.drop('zanahoria', 4, 0.5, 0)
  f.pressE()
  run(f, 1)
  assert.equal(partida.bag.zanahoria, 4)
  assert.match(f.said, /Picked up 4 zanahoria/)
})
```

- [ ] **Step 2: Run them and see them fail.** `pnpm test:fauna`: the new fight, pickups and feeding tests fail (`struck`, `drop` and `eat` aren't functions; `FAINT_FOR` is undefined).

- [ ] **Step 3: Edit `mundo/pickups.ts`:**

Edit 1 of 8 — find:

```ts
// open ground, and a second pouch in the far areas (level RICH and up: seeds are likelier where the piñatas are harder);
// and any extra spots the page adds (the plot's nopales' tunas, up on their pads). What's taken stays
// taken until dawn. Shaking a food tree drops up to SHAKE more, once a day. Pure data: the view draws `near(...)`.
import { AREA, areaOf } from './areas.ts'
import { type ItemKey, SEEDS } from './items.ts'
import { areaLevel } from './levels.ts'

```

replace with:

```ts
// open ground, and a second pouch in the far areas (level RICH and up: seeds are likelier where the piñatas are harder);
// and any extra spots the page adds (the plot's nopales' tunas, up on their pads). What's taken stays
// taken until dawn. Shaking a food tree drops up to SHAKE more, once a day. A stack the gardener drops fainting
// (decision 100) lies where they fell until the next day. Pure data: the view draws `near(...)`.
import { AREA, areaOf } from './areas.ts'
import { ITEMS, type ItemKey, SEEDS } from './items.ts'
import { areaLevel } from './levels.ts'

```

Edit 2 of 8 — find:

```ts
  /** the tree it fell from, if any */
  tree?: number
}

```

replace with:

```ts
  /** the tree it fell from, if any */
  tree?: number
  /** how many lie there (a stack the gardener dropped fainting; absent: one) */
  n?: number
}

```

Edit 3 of 8 — find:

```ts
  taken = new Set<string>()
  shaken = new Set<number>()
  day = -1

```

replace with:

```ts
  taken = new Set<string>()
  shaken = new Set<number>()
  /** the stacks the gardener dropped today (they lie until the next day) */
  dropped: Pickup[] = []
  day = -1

```

Edit 4 of 8 — find:

```ts
    this.shaken.clear()
    this.today = []
    const { bounds } = this.world
    for (let ax = Math.floor(bounds.x0 / AREA); ax * AREA < bounds.x1; ax++)
```

replace with:

```ts
    this.shaken.clear()
    this.today = []
    this.dropped = []
    const { bounds } = this.world
    for (let ax = Math.floor(bounds.x0 / AREA); ax * AREA < bounds.x1; ax++)
```

Edit 5 of 8 — find:

```ts
    for (let i = i0 - r; i <= i0 + r; i++) for (let j = j0 - r; j <= j0 + r; j++) for (const p of this.cells.get(`${i},${j}`) ?? []) if (fits(p)) out.push(p)
    for (const p of this.today) if (fits(p)) out.push(p)
    return out
  }

```

replace with:

```ts
    for (let i = i0 - r; i <= i0 + r; i++) for (let j = j0 - r; j <= j0 + r; j++) for (const p of this.cells.get(`${i},${j}`) ?? []) if (fits(p)) out.push(p)
    for (const p of this.today) if (fits(p)) out.push(p)
    for (const p of this.dropped) if (fits(p)) out.push(p)
    return out
  }

  /** `n` of `item` dropped at (x, z) (the gardener fainting with them in hand): lying there until the next day */
  drop(item: ItemKey, n: number, x: number, z: number): Pickup {
    const p: Pickup = { id: `d${this.day}:${this.dropped.length}`, item, n, x, z }
    this.dropped.push(p)
    return p
  }

```

Edit 6 of 8 — find:

```ts
  take(id: string): ItemKey | null {
    if (this.taken.has(id)) return null
    const p = this.today.find((q) => q.id === id) ?? [...this.cells.values()].flat().find((q) => q.id === id)
    if (!p) return null
    this.taken.add(id)
```

replace with:

```ts
  take(id: string): ItemKey | null {
    if (this.taken.has(id)) return null
    const p = this.today.find((q) => q.id === id) ?? this.dropped.find((q) => q.id === id) ?? [...this.cells.values()].flat().find((q) => q.id === id)
    if (!p) return null
    this.taken.add(id)
```

Edit 7 of 8 — find:

```ts

  toJSON() {
    return { day: this.day, taken: [...this.taken], shaken: [...this.shaken] }
  }

```

replace with:

```ts

  toJSON() {
    return { day: this.day, taken: [...this.taken], shaken: [...this.shaken], dropped: this.dropped.map((p) => ({ ...p })) }
  }

```

Edit 8 of 8 — find:

```ts
  restore(raw: unknown) {
    if (!raw || typeof raw !== 'object') return
    const r = raw as { day?: unknown; taken?: unknown; shaken?: unknown }
    if (r.day !== this.day) return
    if (Array.isArray(r.shaken)) for (const t of r.shaken) if (typeof t === 'number') this.shake(t)
    if (Array.isArray(r.taken)) for (const id of r.taken) if (typeof id === 'string') this.taken.add(id)
  }
```

replace with:

```ts
  restore(raw: unknown) {
    if (!raw || typeof raw !== 'object') return
    const r = raw as { day?: unknown; taken?: unknown; shaken?: unknown; dropped?: unknown }
    if (r.day !== this.day) return
    if (Array.isArray(r.shaken)) for (const t of r.shaken) if (typeof t === 'number') this.shake(t)
    const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
    if (Array.isArray(r.dropped))
      for (const d of r.dropped as Partial<Pickup>[])
        if (d && typeof d.id === 'string' && typeof d.item === 'string' && (ITEMS as readonly string[]).includes(d.item) && num(d.x) && num(d.z) && num(d.n) && d.n >= 1)
          this.dropped.push({ id: d.id, item: d.item as ItemKey, n: Math.floor(d.n), x: d.x, z: d.z })
    if (Array.isArray(r.taken)) for (const id of r.taken) if (typeof id === 'string') this.taken.add(id)
  }
```

`mundo/feeding.ts`:

Edit 1 of 8 — find:

```ts
// comedero's maíz, or shakes a food tree; G throws the food in hand ahead; R, held, holds it out (a blank card in hand:
// R throws it straight ahead, decision 109, and it catches the first piñata it meets if that one is tame or dazed, or is
// spent); Q cycles what's in the hand, and X swaps straight to the bat and back (decision 87). Each plays its hand clip on the gardener (GardenerState.act) and takes effect at its moment in the clip — the
// grab, the release, the planting, the shake's end — with the things flying meanwhile (motion.ts): picked-up food and a
// harvest hopping to the hand, thrown food arcing out, shaken fruit falling from the crown (hidden where it will lie until
```

replace with:

```ts
// comedero's maíz, or shakes a food tree; G throws the food in hand ahead; R, held, holds it out (a blank card in hand:
// R throws it straight ahead, decision 109, and it catches the first piñata it meets if that one is tame or dazed, or is
// spent); C eats the food in hand for hearts (decision 100); Q cycles what's in the hand, and X swaps straight to the
// bat and back (decision 87). Each plays its hand clip on the gardener (GardenerState.act) and takes effect at its moment in the clip — the
// grab, the release, the planting, the shake's end — with the things flying meanwhile (motion.ts): picked-up food and a
// harvest hopping to the hand, thrown food arcing out, shaken fruit falling from the crown (hidden where it will lie until
```

Edit 2 of 8 — find:

```ts
import type { FaunaSim } from '../fauna/sim.ts'
import type { FightClip } from './bat.ts'
import { THROW_DIST, SOW_AHEAD, chooseE, cycleHand, handOf } from './controls.ts'
import { CROPS, CROP_OF, ripe } from './crops.ts'
import type { GardenPlot } from './garden.ts'
import { ITEM_INFO, type ItemKey, STACK, addItem, isFood, isSeed, takeItem } from './items.ts'
import type { XpWhy } from './levels.ts'
import { tileCentre, tileOf } from '../jardin/grid.ts'
```

replace with:

```ts
import type { FaunaSim } from '../fauna/sim.ts'
import type { FightClip } from './bat.ts'
import type { BodyClip } from './guard.ts'
import { THROW_DIST, SOW_AHEAD, chooseE, cycleHand, handOf } from './controls.ts'
import { CROPS, CROP_OF, ripe } from './crops.ts'
import type { GardenPlot } from './garden.ts'
import { type FoodKey, ITEM_INFO, type ItemKey, STACK, addItem, isFood, isSeed, takeItem } from './items.ts'
import type { XpWhy } from './levels.ts'
import { tileCentre, tileOf } from '../jardin/grid.ts'
```

Edit 3 of 8 — find:

```ts
import { type Pickups, TREE_FOOD, TREE_KINDS } from './pickups.ts'

/** the hand clips' moments (s), from ../humano/pose.ts PICK, THROW, SHAKE and SOW */
export interface HandTimings {
  pick: { grab: number; end: number }
```

replace with:

```ts
import { type Pickups, TREE_FOOD, TREE_KINDS } from './pickups.ts'

/** the hand clips' moments (s), from ../humano/pose.ts PICK, THROW, SHAKE, SOW and EAT */
export interface HandTimings {
  pick: { grab: number; end: number }
```

Edit 4 of 8 — find:

```ts
  shake: { dur: number }
  sow: { plant: number; end: number }
}

/** the clips a hand action plays (the bat's are ./bat.ts'): picking up, throwing, shaking, holding out, sowing, swinging */
export type ActClip = 'pick' | 'throw' | 'shake' | 'offer' | 'sow' | FightClip

/** the gardener as the hands see it (jardin/gardener.tsx GardenerState) */
```

replace with:

```ts
  shake: { dur: number }
  sow: { plant: number; end: number }
  eat?: { bite: number; end: number }
}

/** the clips a hand action plays (the bat's are ./bat.ts'): picking up, throwing, shaking, holding out, sowing, swinging */
export type ActClip = 'pick' | 'throw' | 'shake' | 'offer' | 'sow' | FightClip | BodyClip

/** the gardener as the hands see it (jardin/gardener.tsx GardenerState) */
```

Edit 5 of 8 — find:

```ts
  /** experience earned by the hands: a harvest, a catch (levels.ts) */
  xp?: (why: XpWhy) => void
  /** a piñata was caught: its new card */
  onCatch?: (card: Card, at: P3) => void
```

replace with:

```ts
  /** experience earned by the hands: a harvest, a catch (levels.ts) */
  xp?: (why: XpWhy) => void
  /** the gardener's hearts, for eating (C): whether they're full, and a food eaten (the hearts it gave back) */
  heal?: { full: () => boolean; eat: (food: FoodKey) => number } | null
  /** the eating clip (in the gardener's look) */
  eatClip?: BodyClip
  /** a piñata was caught: its new card */
  onCatch?: (card: Card, at: P3) => void
```

Edit 6 of 8 — find:

```ts
  }

  act(clip: 'pick' | 'throw' | 'shake' | 'sow', dur: number, at: number, run: () => void) {
    this.offering = false
    this.sync()
```

replace with:

```ts
  }

  act(clip: Exclude<ActClip, 'offer'>, dur: number, at: number, run: () => void) {
    this.offering = false
    this.sync()
```

Edit 7 of 8 — find:

```ts
        const item = pickups.take(p.id)
        if (!item) return
        addItem(partida.bag, item)
        this.say(`Picked up ${ITEM_INFO[item].name.toLowerCase()}`)
        const from = { x: p.x, y: this.game.ground(p.x, p.z) + (p.y ?? 0), z: p.z }
        this.fly(item, hop(from, this.handAt()))
```

replace with:

```ts
        const item = pickups.take(p.id)
        if (!item) return
        const n = addItem(partida.bag, item, p.n ?? 1)
        this.say(`Picked up ${n > 1 ? `${n} ` : ''}${ITEM_INFO[item].name.toLowerCase()}`)
        const from = { x: p.x, y: this.game.ground(p.x, p.z) + (p.y ?? 0), z: p.z }
        this.fly(item, hop(from, this.handAt()))
```

Edit 8 of 8 — find:

```ts
  }

  /** X: straight to the bat, or back to what was held before */
  swapBat(): void {
```

replace with:

```ts
  }

  /** C: eats the food in hand (decision 100), the hearts back at the bite; not with the hearts full */
  eat(): void {
    if (this.busy) return
    const { partida, timings, heal } = this.game
    const hand = this.hand
    if (!heal || !timings.eat) return
    if (!hand || !isFood(hand) || partida.bag[hand] < 1) return this.say('Hold a food to eat')
    if (heal.full()) return this.say('Your hearts are full')
    this.act(this.game.eatClip ?? 'pick', timings.eat.end, timings.eat.bite, () => {
      if (!takeItem(partida.bag, hand)) return
      const got = heal.eat(hand)
      this.say(`Ate ${ITEM_INFO[hand].name.toLowerCase()}: +${got} ♥`)
      this.hand = handOf(partida.bag, hand)
      this.sync()
    })
  }

  /** X: straight to the bat, or back to what was held before */
  swapBat(): void {
```

`mundo/fight.ts`:

Edit 1 of 4 — find:

```ts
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
```

replace with:

```ts
// earned); a resident is beaten (an unhappy day, its boldness down; the third in a day folds it into its card to rest
// until tomorrow); the day's visitor flees the garden. Every hit starts a hit-stop. Walking over candy picks it up.
// And the gardener's side of being hit (decisions 18, 90, 100 and 106; ./guard.ts): a piñata's move that lands takes
// its power from their hearts unless a dodge keeps it off, knocks them back and drops the food they hold at their feet;
// at no hearts they faint, the stack in their hand (never the bat) left where they fell, and FAINT_FOR s later the page
// carries them to the garden an hour on and they wake with every heart. Pure: the page finds what the bat meets
// (./bat.ts sweptHits), moves the gardener and draws the rest.
import { PINATAS, type PinataKey } from '../fauna/pinatas.ts'
import { HIT_STOP, candyOf } from '../fauna/hurt.ts'
import type { Rng } from '../fauna/rng.ts'
import type { FaunaSim, Strike } from '../fauna/sim.ts'
import { Bat } from './bat.ts'
import { Candies } from './candies.ts'
import { type GardenLife, beaten } from './dwellers.ts'
import { Guard, type Hurt, heartsFor } from './guard.ts'
import { type ItemKey, isFood, takeItem } from './items.ts'
import type { XpWhy } from './levels.ts'
import type { Partida } from './partida.ts'
import type { Pickups } from './pickups.ts'

/** s a faint lasts before the gardener wakes at the garden */
export const FAINT_FOR = 2.6

/** hearts as the chip says them: whole, or with a half or a quarter */
const hearts = (n: number) => `${Math.round(n * 100) / 100}`

/** what the bat met: a wild piñata, a resident (by its card's id), or the day's visitor */
```

Edit 2 of 4 — find:

```ts
  xp: (why: XpWhy) => void
  r: Rng
}

```

replace with:

```ts
  xp: (why: XpWhy) => void
  r: Rng
  /** what's in the gardener's hand, and letting the hands catch up when the bag changed under them */
  hand?: () => ItemKey | null
  letGo?: () => void
  /** where a fainting gardener's stack is left */
  pickups?: Pickups
}

```

Edit 3 of 4 — find:

```ts
  /** s left of the hit-stop (the swing's clock stands still meanwhile) */
  stop = 0

  constructor(game: FightGame) {
    this.game = game
  }

```

replace with:

```ts
  /** s left of the hit-stop (the swing's clock stands still meanwhile) */
  stop = 0
  /** the gardener's hearts, their level's most (and the save's hearts, if any) */
  readonly guard: Guard
  /** s since the gardener fainted (null: they're up) */
  down: number | null = null

  constructor(game: FightGame) {
    this.game = game
    this.guard = new Guard(heartsFor(game.partida.progress.level), game.partida.hearts ?? undefined)
  }

  /** a piñata's move met the gardener (fauna/sim.ts onStrike): what it did to them, and the knock to give them (null:
   * none). A dodge, or a hit just before, keeps it off; hurt, the food they hold drops at their feet; at no hearts they
   * faint */
  struck(s: Strike): { what: Hurt; knock: { x: number; z: number } | null } {
    if (this.down !== null) return { what: 'safe', knock: null }
    const what = this.guard.hurt(s.power)
    if (what === 'safe') return { what, knock: null }
    const g = this.game.at()
    const d = Math.hypot(g.x - s.from.x, g.z - s.from.z)
    const u = d > 1e-6 ? { x: (g.x - s.from.x) / d, z: (g.z - s.from.z) / d } : { x: 1, z: 0 }
    const knock = { x: u.x * s.knock, z: u.z * s.knock }
    if (what === 'faint') {
      this.faint()
      return { what, knock }
    }
    // the food in hand drops at their feet, where a piñata may eat it (decision 18)
    const { partida, sim } = this.game
    const hand = this.game.hand?.()
    if (hand && isFood(hand) && takeItem(partida.bag, hand)) {
      sim.place(hand, g.x + u.x * 0.4, g.z + u.z * 0.4, 1)
      this.game.letGo?.()
    }
    this.game.say(`${PINATAS[s.kind].name}: −${hearts(s.power)} ♥`)
    return { what, knock }
  }

  /** no hearts left: the gardener faints where they stand, the stack in their hand (never the bat) dropped there to lie
   * until the next day, and no piñata starts a move on them meanwhile */
  faint() {
    const { partida, sim, pickups } = this.game
    this.down = 0
    sim.down = true
    this.bat.cancel()
    const hand = this.game.hand?.()
    const g = this.game.at()
    if (hand && hand !== 'bate' && partida.bag[hand] > 0 && pickups) {
      pickups.drop(hand, partida.bag[hand], g.x, g.z)
      partida.bag[hand] = 0
      this.game.letGo?.()
    }
    this.game.say('You fainted…')
  }

  /** once a frame while the gardener is down: whether it's time to wake them (the page carries them to the garden an
   * hour on, then calls wake) */
  fainting(dt: number): boolean {
    if (this.down === null) return false
    this.down += dt
    return this.down >= FAINT_FOR
  }

  /** woken at the garden: every heart back, the piñatas free to fight again */
  wake() {
    this.down = null
    this.game.sim.down = false
    this.guard.revive()
    this.game.say('You woke up in your garden, an hour later')
  }

```

Edit 4 of 4 — find:

```ts
  }

  /** once a frame: the hit-stop runs out, the bat's clock moves on (not during the hit-stop), and the gardener at (x, z)
   * picks up the candy in reach (how many: added to the gardener's candy) */
  tick(dt: number, x: number, z: number): number {
    if (this.stop > 0) this.stop = Math.max(0, this.stop - dt)
    else this.bat.tick(dt)
    const n = this.candies.pickUp(x, z, this.game.sim.now)
    if (n) {
```

replace with:

```ts
  }

  /** once a frame: the hit-stop runs out, the bat's clock moves on (not during the hit-stop), the hearts' clock with the
   * `hours` (game hours) gone by, and the gardener at (x, z) picks up the candy in reach (how many: added to the
   * gardener's candy) */
  tick(dt: number, x: number, z: number, hours = 0): number {
    this.guard.tick(dt, this.down === null ? hours : 0)
    if (this.stop > 0) this.stop = Math.max(0, this.stop - dt)
    else this.bat.tick(dt)
    if (this.down !== null) return 0
    const n = this.candies.pickUp(x, z, this.game.sim.now)
    if (n) {
```

- [ ] **Step 4: Run the checks.** `pnpm test:fauna` should give `ℹ pass 255`, and the tsc grep should print nothing.

- [ ] **Step 5: Commit**

```bash
git add src/pinata/prototype/mundo/fight.ts src/pinata/prototype/mundo/fight.test.ts src/pinata/prototype/mundo/pickups.ts src/pinata/prototype/mundo/pickups.test.ts src/pinata/prototype/mundo/feeding.ts src/pinata/prototype/mundo/feeding.test.ts
git commit -m "Mundo: being hit, fainting and eating — a piñata's move that lands takes its power from the gardener's hearts unless a dodge or a hit just before keeps it off, knocks them away from it and drops a food they hold at their feet; at no hearts they faint, the stack in their hand (never the bat) left where they fell to lie until the next day (E picks it up whole), no move starting on them meanwhile, and 2.6 s later they wake with every heart; C eats the food in hand for hearts at the bite, not with the hearts full; the hearts come back with the game hours out of a fight (255 tests, tsc clean)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: The gardener's fight clips, in three looks

**Files:**
- Modify: `src/pinata/prototype/humano/pose.ts`, `scripts/humano/check.mjs`

**Interfaces:**
- Consumes: `BodyClip` (Task 1), and `Golpe` and `GOLPES` (`mundo/bat.ts`, Gallo 1a).
- Produces:
  - `DASH = { end: 0.4 }`, `STAGGER = { end: 0.45 }`, `FAINT = { down: 1.2 }` and `EAT = { bite: 0.45, end: 0.9 }`.
  - `CLIPS.dodgeA` … `CLIPS.eatC`, twelve clips, and `dodgePose`, `staggerPose`, `faintPose` and `eatPose(g)`.
  - `HumanoClip` excludes `BodyClip`.

- [ ] **Step 1: Write the failing checks.** Edit `scripts/humano/check.mjs`:

Edit 1 of 2 — find:

```js
// PROTOTYPE tooling — Node checks for the humans' clips (humano/pose.ts): the gardener's hand clips (pick, throw,
// shake, offer, sow) and bat clips (charge, swing, smash, in three looks) start and end where they should, never bend a
// knee backwards, loop without a jump, and hold no NaN; and every swing meets a piñata standing in front of it.
// Loads the TypeScript through Vite, as scripts/vestidor/check.mjs does. usage: node scripts/humano/check.mjs
import assert from 'node:assert/strict'
```

replace with:

```js
// PROTOTYPE tooling — Node checks for the humans' clips (humano/pose.ts): the gardener's hand clips (pick, throw,
// shake, offer, sow), bat clips (charge, swing, smash, in three looks) and fight clips (dodge, stagger, faint, eat, in
// three looks) start and end where they should, never bend a knee backwards, loop without a jump, and hold no NaN; every
// swing meets a piñata standing in front of it, and fainting ends lying down.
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
  const BODY_CLIPS = ['dodge', 'stagger', 'faint', 'eat'].flatMap((c) => B.GOLPES.map((g) => c + g))
  // the same pose, but for whole turns of an angle (the roll ends a full turn round)
  const turn = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < 1e-3
  const sameTurned = (p, q) => Object.keys({ ...p.rot, ...q.rot }).every((n) => [0, 1, 2].every((j) => turn((p.rot[n] ?? [0, 0, 0])[j], (q.rot[n] ?? [0, 0, 0])[j]))) && near(p.lift[1], q.lift[1], 1e-4)
  await check('the dodge, stagger, faint and eat clips are registered, three looks of each', () => {
    for (const k of BODY_CLIPS) assert.equal(typeof P.CLIPS[k], 'function', k)
  })
  await check('no knee bends backwards and nothing is NaN, all through every dodge, stagger, faint and eat clip', () => {
    for (const k of BODY_CLIPS)
      for (let t = 0; t <= 2; t += 0.01) {
        const p = P.CLIPS[k](t, A)
        assert.ok(finite(p), `${k} at ${t}`)
        for (const n of ['shinR', 'shinL']) assert.ok((p.rot[n]?.[2] ?? 0) <= 1e-9, `${k} ${n} at ${t}`)
      }
  })
  await check('the dodge, a hit taken and eating start and end standing (the roll a full turn round), and hold it', () => {
    for (const [c, T] of [['dodge', P.DASH], ['stagger', P.STAGGER], ['eat', P.EAT]])
      for (const g of B.GOLPES) {
        const clip = P.CLIPS[c + g]
        assert.ok(sameTurned(clip(0, A), standing), `${c}${g} at 0`)
        assert.ok(sameTurned(clip(T.end, A), standing), `${c}${g} at its end`)
        assert.ok(same(clip(T.end, A), clip(T.end + 3, A)), `${c}${g} held`)
      }
  })
  await check('the dodge goes low or off the ground; fainting ends lying down, and stays there', () => {
    for (const g of B.GOLPES) {
      const dodge = P.CLIPS['dodge' + g]
      const lows = [0.1, 0.2, 0.3].map((t) => dodge(t, A).lift[1])
      assert.ok(lows.some((y) => Math.abs(y) > 0.1), `dodge${g} ${lows}`)
      const faint = P.CLIPS['faint' + g]
      assert.ok(faint(P.FAINT.down, A).lift[1] < -0.5, `faint${g} lies down`)
      assert.ok(same(faint(P.FAINT.down, A), faint(P.FAINT.down + 10, A)), `faint${g} held`)
    }
  })
  await check('eating brings the right hand up to the mouth by the bite', () => {
    for (const g of B.GOLPES) assert.ok(P.CLIPS['eat' + g](P.EAT.bite, A).rot.upperarmR[2] > 0.6, g)
  })
} finally {
  await server.close()
```

- [ ] **Step 2: Run it and see it fail.** `node scripts/humano/check.mjs`: `FAIL the dodge, stagger, faint and eat clips are registered, three looks of each`, and the other new checks fail too.

- [ ] **Step 3: Edit `humano/pose.ts`:**

Edit 1 of 3 — find:

```ts
import type { V3 } from '../paper/sdf'
import { CHARGE, type FightClip, type Golpe, SWING, swingDur } from '../mundo/bat'
import { BONES, handFrame } from './body'

```

replace with:

```ts
import type { V3 } from '../paper/sdf'
import { CHARGE, type FightClip, type Golpe, SWING, swingDur } from '../mundo/bat'
import type { BodyClip } from '../mundo/guard'
import { BONES, handFrame } from './body'

```

Edit 2 of 3 — find:

```ts
}

const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
```

replace with:

```ts
}

// ── in a fight: the dodge, a hit taken, fainting, eating ─────────────────────────────────────────────────────────
// The gardener's body in a fight (docs/pinata-logic-and-behaviour.md, decision 116), in the bat's three looks: the dodge
// (A a low dash, B a hop, C a forward roll), a hit taken (A snapped back, B doubled over, C twisted away), fainting (A
// falling back, B crumpling forward, C spun round onto a side, each ending lying down and held) and eating from the
// hand (A a bite, B tossed in with the head back, C nibbled in both hands). One-shots on these timelines (s):
/** the dodge, over by `end` (the dash itself moves the gardener, ../mundo/guard.ts DODGE) */
export const DASH = { end: 0.4 } as const
/** a hit taken, over by `end` */
export const STAGGER = { end: 0.45 } as const
/** fainting: lying down by `down`, and held */
export const FAINT = { down: 1.2 } as const
/** eating: the bite at `bite` (the food is eaten then), standing again by `end` */
export const EAT = { bite: 0.45, end: 0.9 } as const

/** a key with the knees bent `b` and the hips pitched `lean` (squat), on top of `rot` */
const bent = (at: number, rot: Record<string, Euler3>, b: number, lean: number, apart: number, curl: number): JumpKey => {
  const r = { ...rot }
  return { at, rot: r, curl, y: squat(r, b, lean, apart) }
}
const flat = (at: number, rot: Record<string, Euler3>, curl: number, y: number): JumpKey => ({ at, rot, curl, y })
const ease3 = [easeInOut, easeInOut, easeInOut]
const easeOut = (x: number) => 1 - (1 - x) * (1 - x)
/** lying down: the hips' drop from standing (the pelvis's pivot is 0.8 m up; the body lies about 0.12 m thick) */
const LIE = -0.68

const DODGE_KEYS: Record<Golpe, JumpKey[]> = {
  // a low dash: down and forward, the arms swept back, and up again
  A: [
    STAND,
    bent(0.07, { spine: [0, 0, -0.35], chest: [0, 0, -0.2], neck: [0, 0, 0.25], head: [0, 0, 0.3], upperarmR: [0.3, 0, -0.9], upperarmL: [-0.3, 0, -0.9], forearmR: [0, 0, 0.3], forearmL: [0, 0, 0.3] }, 0.65, 0.45, 0.06, 0.5),
    bent(0.25, { spine: [0, 0, -0.4], chest: [0, 0, -0.25], neck: [0, 0, 0.3], head: [0, 0, 0.35], upperarmR: [0.3, 0, -1.1], upperarmL: [-0.3, 0, -1.1], forearmR: [0, 0, 0.25], forearmL: [0, 0, 0.25] }, 0.8, 0.55, 0.06, 0.5),
    { ...STAND, at: DASH.end },
  ],
  // a hop: the jump's crouch, its tuck held high, its squash, and up
  B: [STAND, { ...CROUCH, at: 0.06 }, { ...TUCK, at: 0.18, y: 0.18 }, { ...SQUASH, at: 0.32 }, { ...STAND, at: DASH.end }],
  // a forward roll: tucked tight, turning over once about the hips, and up out of it
  C: (() => {
    const tuck = (at: number, turn: number, y: number): JumpKey =>
      flat(at, { pelvis: [0, 0, turn], spine: [0, 0, -0.4], chest: [0, 0, -0.3], neck: [0, 0, -0.2], head: [0, 0, -0.3], thighR: [-0.1, 0, 2.0], thighL: [0.1, 0, 2.0], shinR: [0, 0, -2.3], shinL: [0, 0, -2.3], footR: [0, 0, 0.3], footL: [0, 0, 0.3], upperarmR: [0.3, 0, 1.0], upperarmL: [-0.3, 0, 1.0], forearmR: [0, 0, 1.2], forearmL: [0, 0, 1.2] }, 0.8, y)
    return [
      STAND,
      bent(0.07, { spine: [0, 0, -0.3], head: [0, 0, -0.2], upperarmR: [0.2, 0, 1.2], upperarmL: [-0.2, 0, 1.2] }, 0.6, 0.5, 0.05, 0.5),
      tuck(0.15, -1.9, -0.42),
      tuck(0.25, -3.4, -0.4),
      tuck(0.33, -5.0, -0.45),
      { ...STAND, at: DASH.end, rot: { ...STAND.rot, pelvis: [0, 0, -Math.PI * 2] } },
    ]
  })(),
}
const DODGE_EASE: Record<Golpe, ((x: number) => number)[]> = {
  A: [easeOut, easeInOut, easeInOut],
  B: [easeInOut, easeOut, easeInOut, easeInOut],
  C: [easeInOut, (x) => x, (x) => x, (x) => x, easeOut],
}

const STAGGER_KEYS: Record<Golpe, JumpKey[]> = {
  // snapped back: the head and chest thrown back, the arms flung out, the knees giving a little
  A: [
    STAND,
    bent(0.08, { spine: [0, 0, 0.3], chest: [0, 0, 0.2], neck: [0, 0, 0.2], head: [0, 0, 0.35], upperarmR: [-0.9, 0, 0.4], upperarmL: [0.9, 0, 0.4], forearmR: [0, 0, 0.5], forearmL: [0, 0, 0.5] }, 0.15, -0.1, 0.08, 0.1),
    { ...STAND, at: STAGGER.end },
  ],
  // doubled over: folded forward round the middle, the hands to the belly
  B: [
    STAND,
    bent(0.1, { spine: [0, 0, -0.55], chest: [0, 0, -0.35], neck: [0, 0, 0.1], head: [0, 0, 0.2], upperarmR: [0.25, 0, 0.7], upperarmL: [-0.25, 0, 0.7], forearmR: [0, 0, 1.6], forearmL: [0, 0, 1.6] }, 0.3, 0.3, 0.06, 0.7),
    { ...STAND, at: STAGGER.end },
  ],
  // twisted away: the body turned from the hit, the arms flung out wide
  C: [
    STAND,
    (() => {
      const k = bent(0.12, { spine: [0, 0.5, 0.1], chest: [0, 0.4, 0.1], head: [0, 0.3, 0.2], upperarmR: [-1.2, 0, 0.2], upperarmL: [1.0, 0, -0.3], forearmR: [0, 0, 0.4], forearmL: [0, 0, 0.4] }, 0.2, 0, 0.08, 0.1)
      k.rot.pelvis = [0, 0.4, 0]
      return k
    })(),
    { ...STAND, at: STAGGER.end },
  ],
}

const FAINT_KEYS: Record<Golpe, JumpKey[]> = {
  // falling back: the knees buckle, it sits back, and lies on its back, arms out
  A: [
    STAND,
    bent(0.3, { spine: [0, 0, 0.15], head: [0, 0, 0.3], upperarmR: [0, 0, 0.1], upperarmL: [0, 0, 0.1] }, 0.5, -0.1, 0.1, 0.3),
    flat(0.7, { pelvis: [0, 0, 0.7], spine: [0, 0, 0.1], head: [0, 0, 0.2], thighR: [-0.1, 0, 0.8], thighL: [0.1, 0, 0.8], shinR: [0, 0, -1.0], shinL: [0, 0, -1.0], upperarmR: [-0.4, 0, -0.3], upperarmL: [0.4, 0, -0.3] }, 0.3, -0.5),
    flat(FAINT.down, { pelvis: [0, 0, 1.5], spine: [0, 0, 0.05], head: [0, 0, -0.2], thighR: [-0.12, 0, 0.05], thighL: [0.12, 0, 0.05], shinR: [0, 0, -0.1], shinL: [0, 0, -0.1], upperarmR: [-1.0, 0, 0.3], upperarmL: [1.0, 0, 0.3], forearmR: [0, 0, 0.2], forearmL: [0, 0, 0.2] }, 0.4, LIE),
  ],
  // crumpling forward: down onto the knees, then face down, the arms out ahead
  B: [
    STAND,
    bent(0.35, { spine: [0, 0, -0.2], head: [0, 0, -0.2], upperarmR: [0.1, 0, 0.2], upperarmL: [-0.1, 0, 0.2] }, 1.1, 0.2, 0.1, 0.3),
    flat(0.75, { pelvis: [0, 0, -0.9], spine: [0, 0, -0.2], head: [0, 0, 0.2], thighR: [0, 0, 1.4], thighL: [0, 0, 1.4], shinR: [0, 0, -2.2], shinL: [0, 0, -2.2], upperarmR: [0.2, 0, 1.2], upperarmL: [-0.2, 0, 1.2] }, 0.3, -0.5),
    flat(FAINT.down, { pelvis: [0, 0, -1.5], spine: [0, 0, -0.05], head: [0, 0, 0.25], thighR: [-0.1, 0, 0], thighL: [0.1, 0, 0], shinR: [0, 0, -0.1], shinL: [0, 0, -0.1], upperarmR: [0.3, 0, 2.6], upperarmL: [-0.3, 0, 2.6] }, 0.4, LIE),
  ],
  // spun round onto a side: a twist, a tilt, and lying on the right side, the knees drawn up
  C: [
    STAND,
    (() => {
      const k = bent(0.3, { spine: [0, 0.8, 0], chest: [0, 0.4, 0], head: [0, 0.3, 0], upperarmR: [-0.8, 0, 0.3], upperarmL: [0.8, 0, 0.3] }, 0.3, 0, 0.08, 0.3)
      k.rot.pelvis = [0, 0.4, 0]
      return k
    })(),
    flat(0.7, { pelvis: [0.6, 0.6, 0], spine: [0, 0.3, 0], head: [0.2, 0, 0], thighR: [0, 0, 0.5], thighL: [0, 0, 0.3], shinR: [0, 0, -0.7], shinL: [0, 0, -0.4], upperarmR: [-0.6, 0, 0.6], upperarmL: [0.6, 0, 0.3] }, 0.3, -0.35),
    flat(FAINT.down, { pelvis: [1.45, 0.4, 0], spine: [0, 0.1, 0], head: [0.3, 0, 0], thighR: [0, 0, 0.6], thighL: [0, 0, 0.3], shinR: [0, 0, -0.9], shinL: [0, 0, -0.5], upperarmR: [-0.4, 0, 1.2], upperarmL: [0.4, 0, 0.6], forearmR: [0, 0, 0.3], forearmL: [0, 0, 0.3] }, 0.4, -0.62),
  ],
}

/** the right hand at the mouth, the elbow fully bent */
const TO_MOUTH: Record<string, Euler3> = { upperarmR: [0.45, 0, 0.75], forearmR: [0, 0, 2.2], handR: [0, 0, -0.2] }
const EAT_KEYS: Record<Golpe, JumpKey[]> = {
  // a bite: the hand to the mouth, the head down to it at the bite, a chew, and down again
  A: [
    STAND,
    flat(0.25, { ...TO_MOUTH, head: [0, 0, -0.05] }, 0.7, 0),
    flat(EAT.bite, { ...TO_MOUTH, head: [0, 0, -0.15], neck: [0, 0, -0.05] }, 0.7, 0),
    flat(0.6, { ...TO_MOUTH, forearmR: [0, 0, 1.6], head: [0, 0, 0] }, 0.6, 0),
    { ...STAND, at: EAT.end },
  ],
  // tossed in: the hand up over the face, the head back, the food dropped in at the bite
  B: [
    STAND,
    flat(0.3, { upperarmR: [0.3, 0, 2.4], forearmR: [0, 0, 0.8], head: [0, 0, 0.45], neck: [0, 0, 0.2] }, 0.6, 0),
    flat(EAT.bite, { upperarmR: [0.3, 0, 2.2], forearmR: [0, 0, 1.2], head: [0, 0, 0.5], neck: [0, 0, 0.2] }, 0.1, 0),
    flat(0.65, { upperarmR: [0.2, 0, 0.6], forearmR: [0, 0, 0.6], head: [0, 0, -0.1] }, 0.3, 0),
    { ...STAND, at: EAT.end },
  ],
  // nibbled: both hands at the mouth, the head bobbing at it
  C: (() => {
    const both = (at: number, head: number): JumpKey => flat(at, { ...TO_MOUTH, upperarmL: [-0.45, 0, 0.75], forearmL: [0, 0, 2.2], handL: [0, 0, -0.2], head: [0, 0, head] }, 0.7, 0)
    return [STAND, both(0.25, 0), both(0.35, -0.12), both(EAT.bite, 0), both(0.55, -0.12), both(0.65, 0), { ...STAND, at: EAT.end }]
  })(),
}
const easeAll = (keys: JumpKey[]) => keys.slice(1).map(() => easeInOut)

/** Dodging, in a look (DASH's timeline, played once). */
export const dodgePose = (g: Golpe) => (t: number, a: Amounts) => keyed(DODGE_KEYS[g], DODGE_EASE[g], t, a)
/** A hit taken (STAGGER's timeline, played once). */
export const staggerPose = (g: Golpe) => (t: number, a: Amounts) => keyed(STAGGER_KEYS[g], easeAll(STAGGER_KEYS[g]), t, a)
/** Fainting: down by FAINT.down, and lying there. */
export const faintPose = (g: Golpe) => (t: number, a: Amounts) => keyed(FAINT_KEYS[g], ease3, t, a)
/** Eating from the hand (EAT's timeline, played once). */
export const eatPose = (g: Golpe) => (t: number, a: Amounts) => keyed(EAT_KEYS[g], easeAll(EAT_KEYS[g]), t, a)

const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
```

Edit 3 of 3 — find:

```ts
  smashB: smashPose('B'),
  smashC: smashPose('C'),
} as const
/** the clips the stages' ?clip= offers; the jump and the gardener's hand and bat clips play wherever CLIPS is looked up
 * (Dressed), driven by a walker */
export type HumanoClip = Exclude<keyof typeof CLIPS, 'jump' | 'pick' | 'throw' | 'shake' | 'offer' | 'sow' | FightClip>

const eul = new THREE.Euler()
```

replace with:

```ts
  smashB: smashPose('B'),
  smashC: smashPose('C'),
  dodgeA: dodgePose('A'),
  dodgeB: dodgePose('B'),
  dodgeC: dodgePose('C'),
  staggerA: staggerPose('A'),
  staggerB: staggerPose('B'),
  staggerC: staggerPose('C'),
  faintA: faintPose('A'),
  faintB: faintPose('B'),
  faintC: faintPose('C'),
  eatA: eatPose('A'),
  eatB: eatPose('B'),
  eatC: eatPose('C'),
} as const
/** the clips the stages' ?clip= offers; the jump and the gardener's hand and bat clips play wherever CLIPS is looked up
 * (Dressed), driven by a walker */
export type HumanoClip = Exclude<keyof typeof CLIPS, 'jump' | 'pick' | 'throw' | 'shake' | 'offer' | 'sow' | FightClip | BodyClip>

const eul = new THREE.Euler()
```

- [ ] **Step 4: Run the checks.** `node scripts/humano/check.mjs` ends `all ok`, `pnpm test:fauna` gives `ℹ pass 255`, and the tsc grep prints nothing.

- [ ] **Step 5: Commit**

```bash
git add src/pinata/prototype/humano/pose.ts scripts/humano/check.mjs
git commit -m "Humano: the gardener's fight clips in three looks — the dodge (A a low dash, B a hop, C a forward roll), a hit taken (A snapped back, B doubled over, C twisted away), fainting (A falling back, B crumpling forward, C spun onto a side, each ending lying down and held) and eating from the hand (A a bite, B tossed in with the head back, C nibbled in both hands); checked: no NaN, no knee bent backwards, the dodge, the hit and eating start and end standing (the roll a full turn round), the dodge goes low or off the ground, fainting ends lying down and stays, eating brings the hand to the mouth by the bite (humano check all ok, 255 tests)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Him fighting back, in the park

**Files:**
- Modify:
  - `src/pinata/prototype/jardin/gardener.tsx`, `parque/faunaGame.tsx`, `parque/FightView.tsx`
  - `fauna/Fauna.tsx`
  - `parque/Hands.tsx`, `parque/Hands.module.css` (+ its `.d.ts`)
  - `docs/pinata-logic-and-behaviour.md`, `docs/game-vision.md`

**Interfaces:**
- Consumes: everything above.
- Produces:
  - `GardenerState.stick` and `push`, and `STICK_RUN = 0.9`.
  - `FaunaGame.dodge()`, and `WAKE = { x: 0, z: 6 }`.
  - Park.tsx is not touched.

- [ ] **Step 1: Edit `jardin/gardener.tsx`** (the joystick walks; shoves carry):

Edit 1 of 4 — find:

```tsx
// in GardenerState.hold is carried in the right hand (the rig's handR bone). While something carries the gardener (the
// ride above) the action's clock still runs, so a one-shot still clears, but its clip doesn't show; the held item still
// follows the hand. While GardenerState.noTap is set (the park's bat in hand: a click swings it) a tap's goal is dropped.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
```

replace with:

```tsx
// in GardenerState.hold is carried in the right hand (the rig's handR bone). While something carries the gardener (the
// ride above) the action's clock still runs, so a one-shot still clears, but its clip doesn't show; the held item still
// follows the hand. While GardenerState.noTap is set (the park's bat in hand: a click swings it; a phone, which walks by
// its joystick) a tap's goal is dropped. A joystick's push (GardenerState.stick) walks it as the keys do; a shove the page
// gives it (GardenerState.push: a dodge's dash, a hit's knockback) carries it over its time, sliding along what's in
// the way, while it doesn't walk.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
```

Edit 2 of 4 — find:

```tsx
  /** what's in the right hand (placed in the hand bone's frame by the page); null or absent: nothing */
  hold?: THREE.Object3D | null
  /** taps don't walk it (the page's clicks do something else: swing the bat) */
  noTap?: boolean
}
export const newGardener = (): GardenerState => ({ pos: new THREE.Vector3(0, 0, 6), goal: null, yaw: Math.PI / 2 })

```

replace with:

```tsx
  /** what's in the right hand (placed in the hand bone's frame by the page); null or absent: nothing */
  hold?: THREE.Object3D | null
  /** taps don't walk it (the page's clicks do something else: swing the bat; a phone walks by its joystick) */
  noTap?: boolean
  /** a joystick's push (a phone's): x to the right, y forward, each −1…1, walking relative to the camera as the keys do
   *  (pushed past STICK_RUN of the way, it runs) */
  stick?: { x: number; y: number } | null
  /** a shove (a dodge's dash, a hit's knockback): `x`, `z` m in all, over `dur` s; `t` its clock */
  push?: { x: number; z: number; t: number; dur: number } | null
}

/** how far the joystick must be pushed for a run */
export const STICK_RUN = 0.9
export const newGardener = (): GardenerState => ({ pos: new THREE.Vector3(0, 0, 6), goal: null, yaw: Math.PI / 2 })

```

Edit 3 of 4 — find:

```tsx
      return
    }
    // keys walk relative to where the camera looks; a tap's goal otherwise (not during a hand action: it stands; nor
    // while taps are the page's)
    if (s.act || s.noTap) s.goal = null
    let mx = 0
    let mz = 0
    if (active && !s.act) {
      const f = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0)
      const r = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0)
      if (f || r) {
        camera.getWorldDirection(fwd)
```

replace with:

```tsx
      return
    }
    // a shove carries it over its time, sliding along what's in the way
    const p = s.push
    if (p) {
      const share = Math.min(dt, p.dur - p.t) / p.dur
      const nx = s.pos.x + p.x * share
      const nz = s.pos.z + p.z * share
      if (passable(nx, nz)) s.pos.set(nx, s.pos.y, nz)
      else if (passable(nx, s.pos.z)) s.pos.x = nx
      else if (passable(s.pos.x, nz)) s.pos.z = nz
      if ((p.t += dt) >= p.dur) s.push = null
    }
    // keys (or the joystick) walk relative to where the camera looks; a tap's goal otherwise (not during a hand action:
    // it stands; nor while taps are the page's; nor while shoved)
    if (s.act || s.noTap || p) s.goal = null
    let mx = 0
    let mz = 0
    const stick = s.stick
    if (active && !s.act && !p) {
      const f = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0) + (stick?.y ?? 0)
      const r = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0) + (stick?.x ?? 0)
      if (f || r) {
        camera.getWorldDirection(fwd)
```

Edit 4 of 4 — find:

```tsx
    const flying = a?.phase === 'air'
    if (len > 1e-4) {
      const pace = (k.has('shift') ? RUN : WALK) * speed
      const want = Math.atan2(-mz, mx)
      let turn = want - s.yaw
```

replace with:

```tsx
    const flying = a?.phase === 'air'
    if (len > 1e-4) {
      const pace = (k.has('shift') || (!!stick && Math.hypot(stick.x, stick.y) > STICK_RUN) ? RUN : WALK) * speed
      const want = Math.atan2(-mz, mx)
      let turn = want - s.yaw
```

- [ ] **Step 2: Edit `parque/faunaGame.tsx`** (strikes, the dodge, eating, the hearts' hours and level, waking):

Edit 1 of 8 — find:

```tsx
// for the wild piñatas that eat it (../mundo/raid.ts). The bat (../mundo/fight.ts, part 3): swung by FightView, its
// strikes and the candy they spill drawn by FightFx; hurt piñatas heal over a game day; a timid resident wants cover.
import { useEffect, useRef, useState } from 'react'
import type { Struck } from '../mundo/fight'
```

replace with:

```tsx
// for the wild piñatas that eat it (../mundo/raid.ts). The bat (../mundo/fight.ts, part 3): swung by FightView, its
// strikes and the candy they spill drawn by FightFx; hurt piñatas heal over a game day; a timid resident wants cover.
// The gallo fights back (../fauna/moves.ts): a move that lands takes the gardener's hearts (../mundo/guard.ts), knocks
// them back and staggers them; Space (or 🌀) dodges; C eats the food in hand; the hearts grow with the level and come
// back by the hour; at none the gardener faints, and wakes at the garden an hour later with every heart.
import { useEffect, useRef, useState } from 'react'
import type { Struck } from '../mundo/fight'
```

Edit 2 of 8 — find:

```tsx
import { rng } from '../fauna/rng'
import { FaunaSim } from '../fauna/sim'
import { PICK, SHAKE, SOW, THROW } from '../humano/pose'
import { type Facts, readGarden } from '../jardin/facts'
import type { GardenerState, World as GardenerWorld } from '../jardin/gardener'
```

replace with:

```tsx
import { rng } from '../fauna/rng'
import { FaunaSim } from '../fauna/sim'
import { DASH, EAT, PICK, SHAKE, SOW, STAGGER, THROW } from '../humano/pose'
import { type Facts, readGarden } from '../jardin/facts'
import type { GardenerState, World as GardenerWorld } from '../jardin/gardener'
```

Edit 3 of 8 — find:

```tsx
import { GOLPES, type Golpe } from '../mundo/bat'
import { Fight } from '../mundo/fight'
import { type XpWhy, unlocked, wildLevel } from '../mundo/levels'
import { RAIDERS, Raids } from '../mundo/raid'
```

replace with:

```tsx
import { GOLPES, type Golpe } from '../mundo/bat'
import { Fight } from '../mundo/fight'
import { DODGE, heartsFor } from '../mundo/guard'
import { type XpWhy, unlocked, wildLevel } from '../mundo/levels'
import { RAIDERS, Raids } from '../mundo/raid'
```

Edit 4 of 8 — find:

```tsx
  /** the swing button down (true) or up (false): with the bat in hand, charging, then swinging */
  swing: (on: boolean) => void
}

/** a timid resident's extra want: cover, a tree or a nopal in the garden (decision 103) */
```

replace with:

```tsx
  /** the swing button down (true) or up (false): with the bat in hand, charging, then swinging */
  swing: (on: boolean) => void
  /** Space (or 🌀): a dodge's dash the way the gardener faces, if it's ready */
  dodge: () => void
}

/** where a fainted gardener wakes: the garden, where a new game starts */
export const WAKE = { x: 0, z: 6 }

/** a timid resident's extra want: cover, a tree or a nopal in the garden (decision 103) */
```

Edit 5 of 8 — find:

```tsx
      }
      sim.onTame = () => xp('tame')
      const feeding = new Feeding({
        sim,
```

replace with:

```tsx
      }
      sim.onTame = () => xp('tame')
      const golpe = GOLPES.find((g) => g === new URLSearchParams(location.search).get('golpe')?.toUpperCase()) ?? 'A'
      const feeding = new Feeding({
        sim,
```

Edit 6 of 8 — find:

```tsx
        ground: (x, z) => (inField(x, z) ? pp.field.at(x, z) : world.ground(x, z)),
        comedero: comederoOf(pp),
        timings: { pick: PICK, throw: THROW, shake: SHAKE, sow: SOW },
        garden: { plot: pp.plot, now: () => gardenClock.current },
        residents: {
```

replace with:

```tsx
        ground: (x, z) => (inField(x, z) ? pp.field.at(x, z) : world.ground(x, z)),
        comedero: comederoOf(pp),
        timings: { pick: PICK, throw: THROW, shake: SHAKE, sow: SOW, eat: EAT },
        eatClip: `eat${golpe}`,
        heal: { full: () => fight.guard.hearts >= fight.guard.max, eat: (food) => fight.guard.eat(food) },
        garden: { plot: pp.plot, now: () => gardenClock.current },
        residents: {
```

Edit 7 of 8 — find:

```tsx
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

replace with:

```tsx
        xp,
        r: rng(partida.day * 101 + 7),
        hand: () => feeding.hand,
        letGo: () => feeding.sync(),
        pickups,
      })
      const swing = (on: boolean) => {
        if (!on) return void fight.bat.release()
        if (feeding.hand === 'bate' && !feeding.busy) fight.bat.press()
      }
      // whatever the hands were doing is broken off (a dodge, a hit taken)
      const interrupt = () => {
        feeding.pending = null
        fight.bat.cancel()
      }
      // a piñata's move landed: off the hearts, knocked back and staggered, or down in a faint
      sim.onStrike = (s) => {
        const r = fight.struck(s)
        if (r.what === 'safe') return
        interrupt()
        if (r.knock) gardener.push = { ...r.knock, t: 0, dur: 0.2 }
        gardener.act = r.what === 'faint' ? { clip: `faint${golpe}`, t: 0, dur: null } : { clip: `stagger${golpe}`, t: 0, dur: STAGGER.end }
      }
      const dodge = () => {
        if (fight.down !== null || gardener.ride || !fight.guard.dodge()) return
        interrupt()
        gardener.push = { x: Math.cos(gardener.yaw) * DODGE.dist, z: -Math.sin(gardener.yaw) * DODGE.dist, t: 0, dur: DODGE.dur }
        gardener.act = { clip: `dodge${golpe}`, t: 0, dur: DASH.end }
      }
      const made: FaunaGame = { sim, partida, pickups, saver, store, feeding, caught, life, facts: { current: null }, where, spawn: new Map(), leaving: null, raids: new Raids(), xp, gardener, fight, golpe, fx: [], swing, dodge }
      // a handle for checking the game from the console (dev only)
      if (import.meta.env.DEV) Object.assign(window, { __game: made })
```

Edit 8 of 8 — find:

```tsx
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

replace with:

```tsx
  const hour = useRef<number | null>(null)
  useFrame((_, dt) => {
    const { partida, pickups, sim, saver, feeding, life, facts, fight, gardener } = game
    const now = clock.day * 24 + clock.hours
    // hurt piñatas heal over a game day (decision 118), and the gardener's hearts come back by the hour out of a fight
    const hours = hour.current !== null && now > hour.current ? now - hour.current : 0
    if (hours > 0) sim.heal(hours / 24)
    if (fight.down === null) fight.guard.tick(0, hours)
    hour.current = now
    // the hearts grow with the level; fainted long enough, the gardener wakes at the garden an hour later
    fight.guard.setMax(heartsFor(partida.progress.level))
    if (fight.fainting(Math.min(dt, 0.1))) {
      gardener.pos.set(WAKE.x, feeding.game.ground(WAKE.x, WAKE.z), WAKE.z)
      gardener.act = undefined
      gardener.push = null
      gardener.goal = null
      const h = clock.hours + 1
      if (h >= 24) clock.day += 1
      clock.set(h % 24)
      fight.wake()
    }
    partida.hearts = fight.guard.hearts < fight.guard.max ? fight.guard.hearts : null
    since.current += dt
    if (since.current > 0.5 || !facts.current) {
```

`parque/FightView.tsx` (taps never walk on a phone):

Edit 1 of 2 — find:

```tsx
// PROTOTYPE — the gardener's bat in the park (docs/pinata-logic-and-behaviour.md, part 3: decisions 87, 88, 95, 96,
// 104 and 107). With the bat in hand the left mouse button swings it (held CHARGE s: a smash) instead of walking — a
// tap's goal is dropped (not on a phone, where tapping is the only way to walk) and the camera orbits with the right button — and the hands' swing button does the same on a
// phone (FaunaGame.swing). Each frame the bat's clip plays on the gardener, in the look ?golpe=A|B|C picks, and during
// its strike the bat, where the hand holds it, is swept against every wild piñata's, resident's and the visitor's
// body (../fauna/hurt.ts HITBOX): what it meets is struck (../mundo/fight.ts) and shown (FightFx.tsx).
```

replace with:

```tsx
// PROTOTYPE — the gardener's bat in the park (docs/pinata-logic-and-behaviour.md, part 3: decisions 87, 88, 95, 96,
// 104 and 107). With the bat in hand the left mouse button swings it (held CHARGE s: a smash) instead of walking — a
// tap's goal is dropped and the camera orbits with the right button — and the hands' swing button does the same on a
// phone (FaunaGame.swing). On a phone taps never walk: the joystick does (decision 97). Each frame the bat's clip plays on the gardener, in the look ?golpe=A|B|C picks, and during
// its strike the bat, where the hand holds it, is swept against every wild piñata's, resident's and the visitor's
// body (../fauna/hurt.ts HITBOX): what it meets is struck (../mundo/fight.ts) and shown (FightFx.tsx).
```

Edit 2 of 2 — find:

```tsx
    const bat = fight.bat
    const held = feeding.hand === 'bate'
    gardener.noTap = held && !touch
    // the camera's buttons follow the bat, and the controls when they come or change (only remembered once they exist)
    if (controls && (held !== s.held || controls !== s.controls)) {
```

replace with:

```tsx
    const bat = fight.bat
    const held = feeding.hand === 'bate'
    gardener.noTap = held || touch
    // the camera's buttons follow the bat, and the controls when they come or change (only remembered once they exist)
    if (controls && (held !== s.held || controls !== s.controls)) {
```

- [ ] **Step 3: Edit `fauna/Fauna.tsx`** (the moves' clips, the wind-up "!"):

Edit 1 of 5 — find:

```tsx
// debug panel (FaunaPanel.tsx); a label over each shows its level and what it's doing, and under it a heart meter of
// its trust while you hold food near it or it's selected (decision 53), and a health bar while it's in a fight, marked
// at its daze line (decision 117). Hit, it squashes and holds still for the hit-stop; dazed, stars circle its head.
// The pickups and the food on the ground are ../parque/PickupsView.tsx's.
import { useMemo, useRef, useState } from 'react'
```

replace with:

```tsx
// debug panel (FaunaPanel.tsx); a label over each shows its level and what it's doing, and under it a heart meter of
// its trust while you hold food near it or it's selected (decision 53), and a health bar while it's in a fight, marked
// at its daze line (decision 117). Hit, it squashes and holds still for the hit-stop; dazed, stars circle its head;
// winding up a move at the gardener, a red "!" bounces over it, and each phase of the move plays its clip.
// The pickups and the food on the ground are ../parque/PickupsView.tsx's.
import { useMemo, useRef, useState } from 'react'
```

Edit 2 of 5 — find:

```tsx
import { KINDS } from './kinds.ts'
import { WildModel } from './models'
import type { FaunaSim } from './sim.ts'
import { TAME } from './trust.ts'
```

replace with:

```tsx
import { KINDS } from './kinds.ts'
import { WildModel } from './models'
import { MOVES, phaseOf } from './moves.ts'
import type { FaunaSim } from './sim.ts'
import { TAME } from './trust.ts'
```

Edit 3 of 5 — find:

```tsx
const STAR = starShape(0.07)
const STAR_PAPER = new THREE.MeshStandardMaterial({ color: '#f2c94c', emissive: '#6b4f00', side: THREE.DoubleSide, roughness: 0.8 })

/** three stars circling over a dazed piñata's head */
```

replace with:

```tsx
const STAR = starShape(0.07)
const STAR_PAPER = new THREE.MeshStandardMaterial({ color: '#f2c94c', emissive: '#6b4f00', side: THREE.DoubleSide, roughness: 0.8 })

/** a red paper "!" over a piñata winding up a move at the gardener: the wind-up you can read (decision 21) */
const BANG = (() => {
  const stroke = new THREE.BoxGeometry(0.05, 0.2, 0.02)
  stroke.translate(0, 0.16, 0)
  const dot = new THREE.BoxGeometry(0.05, 0.05, 0.02)
  return { stroke, dot, paper: new THREE.MeshStandardMaterial({ color: '#e5484d', emissive: '#5a0d10', side: THREE.DoubleSide, roughness: 0.8 }) }
})()

function Bang({ wild, at }: { wild: Wild; at: number }) {
  const g = useRef<THREE.Group>(null)
  useFrame(({ camera, clock }) => {
    const b = g.current
    if (!b) return
    const m = wild.move
    b.visible = !!m && phaseOf(MOVES[m.key], m.t) === 'wind'
    if (!b.visible) return
    // facing the camera, and bouncing
    b.quaternion.copy(camera.quaternion)
    b.position.y = at + Math.abs(Math.sin(clock.elapsedTime * 12)) * 0.06
  })
  return (
    <group ref={g} position={[0, at, 0]} visible={false}>
      <mesh geometry={BANG.stroke} material={BANG.paper} />
      <mesh geometry={BANG.dot} material={BANG.paper} />
    </group>
  )
}

/** three stars circling over a dazed piñata's head */
```

Edit 4 of 5 — find:

```tsx
    // hit: squashed and still for the hit-stop
    body.current?.scale.set(wild.frozen > 0 ? 1.1 : 1, wild.frozen > 0 ? 0.88 : 1, wild.frozen > 0 ? 1.1 : 1)
    anim.clip = kind.clips[wild.state]
    anim.speed = wild.frozen > 0 ? 0 : wild.state === 'run' ? kind.runClipSpeed : 1
    // a tame one says so
    const text = wild.dazed > 0 ? `Nv ${wild.level} · 💫 dazed` : `Nv ${wild.level} · ${INTENT_ICON[wild.intent]} ${wild.intent}${wild.trust >= TAME ? ' · 💞 tame' : ''}`
```

replace with:

```tsx
    // hit: squashed and still for the hit-stop
    body.current?.scale.set(wild.frozen > 0 ? 1.1 : 1, wild.frozen > 0 ? 0.88 : 1, wild.frozen > 0 ? 1.1 : 1)
    // a move's clip for its phase (the gallo's stand-ins, decision 108); its body state's clip otherwise
    const m = wild.move && MOVES[wild.move.key]
    const phase = m && wild.move ? phaseOf(m, wild.move.t) : null
    const clip = m && phase ? m.clips[phase] : null
    anim.clip = clip ? clip.clip : kind.clips[wild.state]
    anim.speed = wild.frozen > 0 ? 0 : clip ? clip.speed : wild.state === 'run' ? kind.runClipSpeed : 1
    // a tame one says so
    const text = wild.dazed > 0 ? `Nv ${wild.level} · 💫 dazed` : `Nv ${wild.level} · ${INTENT_ICON[wild.intent]} ${wild.intent}${wild.trust >= TAME ? ' · 💞 tame' : ''}`
```

Edit 5 of 5 — find:

```tsx
      </group>
      <Stars wild={wild} at={kind.labelAt * 0.8} />
      <Html position={[0, kind.labelAt, 0]} center style={{ pointerEvents: 'none' }} zIndexRange={[5, 0]}>
        <span className={s.stack}>
```

replace with:

```tsx
      </group>
      <Stars wild={wild} at={kind.labelAt * 0.8} />
      <Bang wild={wild} at={kind.labelAt * 0.85} />
      <Html position={[0, kind.labelAt, 0]} center style={{ pointerEvents: 'none' }} zIndexRange={[5, 0]}>
        <span className={s.stack}>
```

- [ ] **Step 4: Edit `parque/Hands.tsx`** (the hearts, Space and C, the joystick and thumb buttons, the faint's fade):

Edit 1 of 7 — find:

```tsx
// and back, and on a phone the swing button swings it (held: a smash; on a desktop the mouse does); the candy by the
// level; a card resting after a beating can't go back to the garden until tomorrow, and a timid resident wants cover.
// Reads the game four times a second.
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { PINATAS } from '../fauna/pinatas'
import { DWELLERS, met } from '../jardin/species'
```

replace with:

```tsx
// and back, and on a phone the swing button swings it (held: a smash; on a desktop the mouse does); the candy by the
// level; a card resting after a beating can't go back to the garden until tomorrow, and a timid resident wants cover.
// The gardener's hearts in a row over the level, their numbers beside (decisions 22 and 117); Space dodges and C eats
// the food in hand (🌀 and 😋 on a touch screen); on a touch screen a joystick walks (decision 97); fainting, the screen
// fades. Reads the game four times a second.
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { FAINT } from '../humano/pose'
import { PINATAS } from '../fauna/pinatas'
import { DWELLERS, met } from '../jardin/species'
```

Edit 2 of 7 — find:

```tsx
import type { Card } from '../fauna/deck'
import { TEMPERAMENT } from '../fauna/stats'
import { ITEMS, ITEM_INFO, type ItemKey } from '../mundo/items'
import { type FaunaGame, hasCover, residentMet } from './faunaGame'
import { atGarden } from './plot'
```

replace with:

```tsx
import type { Card } from '../fauna/deck'
import { TEMPERAMENT } from '../fauna/stats'
import { ITEMS, ITEM_INFO, type ItemKey, isFood } from '../mundo/items'
import { type FaunaGame, hasCover, residentMet } from './faunaGame'
import { atGarden } from './plot'
```

Edit 3 of 7 — find:

```tsx
      </span>
      <span title="Candy">🍬 {candy}</span>
    </div>
  )
```

replace with:

```tsx
      </span>
      <span title="Candy">🍬 {candy}</span>
    </div>
  )
}

/** the gardener's hearts (decisions 22 and 117): each filled as far as it's whole, the numbers beside them */
function Hearts({ hearts, max }: { hearts: number; max: number }) {
  return (
    <div className={s.heartRow} title={`${hearts}/${max} hearts`}>
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={s.heart}>
          <span style={{ width: `${Math.max(0, Math.min(1, hearts - i)) * 100}%` }} />
        </span>
      ))}
      <small>
        {Math.round(hearts * 100) / 100}/{max}
      </small>
    </div>
  )
}

/** how far the joystick's knob goes from its centre (px) */
const STICK_R = 44

/** a phone's joystick (decision 97): pushed, it walks the gardener (GardenerState.stick), relative to the camera; let
 * go, it stops */
function Stick({ game }: { game: FaunaGame }) {
  const knob = useRef<HTMLSpanElement>(null)
  const held = useRef<{ x: number; y: number; id: number } | null>(null)
  useEffect(() => () => void (game.gardener.stick = null), [game])
  const move = (e: React.PointerEvent) => {
    const b = held.current
    if (!b || e.pointerId !== b.id) return
    let dx = e.clientX - b.x
    let dy = e.clientY - b.y
    const d = Math.hypot(dx, dy)
    if (d > STICK_R) {
      dx *= STICK_R / d
      dy *= STICK_R / d
    }
    game.gardener.stick = { x: dx / STICK_R, y: -dy / STICK_R }
    if (knob.current) knob.current.style.transform = `translate(${dx}px, ${dy}px)`
  }
  const end = (e: React.PointerEvent) => {
    if (held.current?.id !== e.pointerId) return
    held.current = null
    game.gardener.stick = null
    if (knob.current) knob.current.style.transform = ''
  }
  return (
    <div
      className={s.stick}
      aria-label="Walk"
      onPointerDown={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        held.current = { x: r.left + r.width / 2, y: r.top + r.height / 2, id: e.pointerId }
        e.currentTarget.setPointerCapture(e.pointerId)
        move(e)
      }}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <span ref={knob} />
    </div>
  )
```

Edit 4 of 7 — find:

```tsx
      if (typing() || e.repeat) return
      const k = e.key.toLowerCase()
      if (k === 'e') f.pressE()
      else if (k === 'g') f.pressG()
      else if (k === 'q') f.cycle()
      else if (k === 'r') f.holdR(true)
      else if (k === 'x') f.swapBat()
      else if (k === 'i') setOpen((o) => !o)
      else return
```

replace with:

```tsx
      if (typing() || e.repeat) return
      const k = e.key.toLowerCase()
      if (e.code === 'Space') {
        // not the focused button's click
        e.preventDefault()
        game.dodge()
      } else if (k === 'e') f.pressE()
      else if (k === 'g') f.pressG()
      else if (k === 'q') f.cycle()
      else if (k === 'r') f.holdR(true)
      else if (k === 'x') f.swapBat()
      else if (k === 'c') f.eat()
      else if (k === 'i') setOpen((o) => !o)
      else return
```

Edit 5 of 7 — find:

```tsx
      f.holdR(false)
    }
  }, [f])
  const swipe = useRef<number | null>(null)
  // whether the gesture on the chip was a swipe (then the click that follows it doesn't open the bag)
```

replace with:

```tsx
      f.holdR(false)
    }
  }, [f, game])
  const swipe = useRef<number | null>(null)
  // whether the gesture on the chip was a swipe (then the click that follows it doesn't open the bag)
```

Edit 6 of 7 — find:

```tsx
      <div className={s.hands}>
        {said && <p className={s.said}>{said}</p>}
        <Level xp={game.partida.progress.xp} candy={game.partida.candy} />
        <div className={s.row}>
```

replace with:

```tsx
      <div className={s.hands}>
        {said && <p className={s.said}>{said}</p>}
        <Hearts hearts={game.fight.guard.hearts} max={game.fight.guard.max} />
        <Level xp={game.partida.progress.xp} candy={game.partida.candy} />
        <div className={s.row}>
```

Edit 7 of 7 — find:

```tsx
        </button>
      )}
      {open && <Inventory game={game} onClose={() => setOpen(false)} />}
      {resident !== null && game.life.has(resident) && <ResidentDetails game={game} id={resident} onClose={() => onResident(null)} />}
```

replace with:

```tsx
        </button>
      )}
      {/* on a touch screen: the joystick, the dodge, and eating the food in hand */}
      <Stick game={game} />
      <button type="button" className={s.thumb} data-at="dodge" onPointerDown={() => game.dodge()} aria-label="Space: dodge">
        🌀
      </button>
      {hand && isFood(hand) && (
        <button type="button" className={s.thumb} data-at="eat" onClick={() => f.eat()} aria-label="C: eat it">
          😋
        </button>
      )}
      {/* fainted: the screen fades while the gardener lies there */}
      <div className={s.faint} data-on={game.fight.down !== null && game.fight.down > FAINT.down ? '' : undefined} />
      {open && <Inventory game={game} onClose={() => setOpen(false)} />}
      {resident !== null && game.life.has(resident) && <ResidentDetails game={game} id={resident} onClose={() => onResident(null)} />}
```

`parque/Hands.module.css`:

Edit 1 of 1 — find:

```css
  transform: scale(0.94);
}
```

replace with:

```css
  transform: scale(0.94);
}

/* the gardener's hearts over the level bar: a dim heart each, filled red as far as it's whole, the numbers beside */
.heartRow {
  display: flex;
  gap: 2px;
  align-items: center;
  color: #f4efe8;
  font: 700 11px system-ui, sans-serif;
  text-shadow: 0 1px 2px rgb(0 0 0 / 0.6);
}

.heart {
  position: relative;
  width: 16px;
  height: 16px;
  font-size: 16px;
  line-height: 16px;
}

.heart::before {
  content: '♥';
  color: rgb(20 16 14 / 0.45);
}

.heart > span {
  position: absolute;
  inset: 0 auto 0 0;
  overflow: hidden;
}

.heart > span::before {
  content: '♥';
  color: #e5484d;
}

.heartRow small {
  margin-left: 4px;
  font: inherit;
  opacity: 0.85;
}

/* a phone's joystick, bottom left above the day panel: a ring and a knob the thumb drags; not shown with a mouse */
.stick {
  position: fixed;
  left: 18px;
  bottom: 200px;
  z-index: 13;
  display: none;
  width: 110px;
  height: 110px;
  border: 2px solid rgb(255 248 238 / 0.7);
  border-radius: 50%;
  background: rgb(255 248 238 / 0.25);
  touch-action: none;
}

.stick > span {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 46px;
  height: 46px;
  margin: -23px 0 0 -23px;
  border-radius: 50%;
  background: rgb(255 248 238 / 0.94);
  box-shadow: 0 2px 8px rgb(0 0 0 / 0.3);
  pointer-events: none;
}

/* the right thumb's buttons above the swing: the dodge, and eating the food in hand; not shown with a mouse */
.thumb {
  position: fixed;
  right: 20px;
  z-index: 13;
  display: none;
  width: 56px;
  height: 56px;
  border: 0;
  border-radius: 999px;
  background: rgb(255 248 238 / 0.94);
  box-shadow: 0 2px 8px rgb(0 0 0 / 0.3);
  font-size: 24px;
  touch-action: none;
  user-select: none;
}

.thumb[data-at='dodge'] {
  bottom: 276px;
}

.thumb[data-at='eat'] {
  bottom: 344px;
}

@media (pointer: coarse) {
  .stick,
  .thumb {
    display: block;
  }
}

/* fainted: the screen fades dark while the gardener lies there, and back when they wake */
.faint {
  position: fixed;
  inset: 0;
  z-index: 30;
  background: #120d0b;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.8s;
}

.faint[data-on] {
  opacity: 0.85;
}
```

Then run `node scripts/css-types.mjs`. `parque/Hands.module.css.d.ts` gains `faint`, `heart`, `heartRow`, `stick` and `thumb`.

- [ ] **Step 5: Run the checks.** The tsc grep prints nothing, `pnpm test:fauna` gives `ℹ pass 255`, and `node scripts/humano/check.mjs` ends `all ok`.

- [ ] **Step 6: See it in the park, headless** (unless the Browser pane is showing), at `http://127.0.0.1:3003/prototype/parque?fauna=1`, or `http://[::1]:3003/…`. Check each of these:
  - **Being pecked:** wait for a gallo (`__game.sim.wilds`), swap to the bat (`__game.feeding.swapBat()`), and keep the gardener about 1 m from it.
    - It starts a peck flurry: its `move` is `peck`, and a "!" bounces over it in the wind-up.
    - A peck lands: the gardener staggers (`act` `staggerA`) and loses about ½ heart (the hearts row shows it).
    - With the mob of gallos about, the hearts run out within some seconds. The chip says "You fainted…", the gardener lies on the ground, and the screen fades.
  - **Fainting:**
    - Holding a stack of maíz when fainting leaves it where she fell (`__game.pickups.dropped`).
    - About 2.6 s later she wakes at (0, 6) with full hearts, an hour later on the clock, and the chip says so.
  - **The dodge:** next to a gallo in its wind-up, Space dashes (`dodgeA`) and the peck doesn't land. Repeat several times.
  - **Eating:** with maíz in hand and a heart down, C plays `eatA` and gives +1 ♥. With full hearts it says so.
  - **A phone (375×812, touch):**
    - The joystick (bottom left) walks the gardener: dragging it up moves her and sets `__gardener.stick`.
    - A tap on the ground no longer walks.
    - 🌀 dodges; 😋 shows with food in hand.
    - The hearts row fits over the level bar.
  - **The other looks:** `?golpe=B` and `?golpe=C` play the other dodge, stagger, faint and eat looks.
  - **Performance:** frame times by a herd, with the bat in hand, match the base's (about 16.7 ms median, headless at 1280×800). `?bench=1` still finishes.
  - **Console:** no errors.

  Take screenshots of:
  - a gallo winding up with its "!";
  - the gardener staggered;
  - fainted and lying down;
  - the phone's joystick and buttons.

- [ ] **Step 7: The docs.**
  - In `docs/pinata-logic-and-behaviour.md`, after the "Seen in the browser" paragraph of part 3, Gallo 1a, add two paragraphs.
    - **Built (part 3, Gallo 1b):** what this plan built, and this plan's path (`superpowers/plans/2026-09-30-wild-pinatas-gallo-fights-back.md`). Cover:
      - the gallo's moves and the "!";
      - the hearts, the dodge, being hit, eating, and fainting and waking;
      - the joystick and the thumb buttons;
      - the three looks.

      Also list the eleven "Choices made while planning" from this plan's header.
    - **Seen in the browser:** what Step 6 showed.
  - In `docs/game-vision.md` §4, step 3's "next" becomes: `the bat (Gallo 1a) and the gallo fighting back (Gallo 1b: his moves, hearts, the dodge, fainting); next: the gallo's own clips, his crow for help and fights in the garden (Gallo 2)`.

- [ ] **Step 8: Commit.** Replace `<what Step 6 showed>` with what you saw.

```bash
git add src/pinata/prototype/jardin/gardener.tsx src/pinata/prototype/parque/faunaGame.tsx src/pinata/prototype/parque/FightView.tsx src/pinata/prototype/fauna/Fauna.tsx src/pinata/prototype/parque/Hands.tsx src/pinata/prototype/parque/Hands.module.css src/pinata/prototype/parque/Hands.module.css.d.ts docs/pinata-logic-and-behaviour.md docs/game-vision.md
git commit -m "Parque: the gallo fights back — a confronting gallo pecks and spur-kicks with a red '!' over its wind-up, a landing staggering the gardener, knocking her back and taking her hearts (a row over the level, growing with it and coming back by the hour), Space or 🌀 dodging, C or 😋 eating the food in hand, and at no hearts a faint (the stack in hand left where she fell, the screen fading) and waking at the garden an hour later; on a phone a joystick walks her and taps don't; the dodge, stagger, faint and eat clips in the look ?golpe= picks; <what Step 6 showed>

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 9: Hand it to the user** with `http://localhost:3003/prototype/parque?fauna=1` (and `…&golpe=B`, `…&golpe=C`). Ask them:
  - which looks they keep, for the bat and for these;
  - whether a gallo is too hard or too soft (a mob fainted the gardener in about 10 s in the check);
  - whether the wind-up reads in time to dodge;
  - whether the joystick feels right on a phone.

  Record the answers in the doc.

---

## After this

- **Gallo 2:**
  - his picked clips (hit, dazed, peck flurry, spur kick, a real run);
  - the crow for help;
  - rivals and raiders fought in the plot, where a beaten resident folds (decision 94).
- **Gallo 3:** the papelería and its bats.
- **Open:**
  - a cempasúchil to eat (a flower item);
  - the venado's and the conejo's fight slices.
