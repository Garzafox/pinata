# Wild piñatas, part 2a-1: the feeding core. Implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Wild piñatas can be fed, won over and caught in the park, all through the debug panel for now:
- food you gather under the trees and on the lawns, and blank cards you find;
- trust that grows bite by bite, from your hand or from the ground;
- witnesses and areas that remember what you did;
- a tame piñata that follows you, and a Lotería card that catches it into your deck.

Around that: solid tree trunks, soft bumping between bodies, a day that runs on its own, and a save in IndexedDB.

**Architecture:** New pure modules, with no three.js or React, so `node --test` runs them.
- `src/pinata/prototype/mundo/`: the bag, the store and batched saver, collisions, areas, pickups, and the saved game (`Partida`).
- `src/pinata/prototype/fauna/`: diets, trust rules, remembered piñatas, feeding, tame and catch in `FaunaSim`, and the deck.
- The day clock (`cielo/clock.ts`) gains a running mode and a day count.
- The park glue: `parque/trunks.ts` and `parque/faunaGame.tsx`, which loads the save before the piñatas appear, runs the clock, and saves every few seconds.
- The debug panel gains the stand-ins for part 2a-2's real controls (hand, hold out, throw, pick up, shake, catch, next day, reset).

**Tech Stack:** TypeScript 7 (strict, `noUncheckedIndexedAccess`), React 19, @react-three/fiber 9, drei, three 0.186, IndexedDB, Node 26's test runner (`node --test` runs `.ts` directly), plain CSS modules.

**Spec:** [`docs/pinata-logic-and-behaviour.md`](../../pinata-logic-and-behaviour.md), part 2, decisions 31–54 (with 1–30 for the piñatas themselves). Part 2a-2 (the gardener's clips and controls, the chip, the inventory and deck screens, pickups drawn in paper, the card fold, portraits, the comedero and tunas) is its own plan, written once this one has landed.

## Global Constraints

- **Plain CSS modules, never Tailwind.** Each `*.module.css` has a generated `.d.ts` (`node scripts/css-types.mjs`); stage only this plan's.
- **Pure modules import siblings with the `.ts` extension.** These are everything in `mundo/` and `fauna/` except `*.tsx`, plus `cielo/clock.ts`. Types come in through `import type` or `type` specifiers. No `enum`, no `namespace`, no constructor parameter properties, because Node runs these files by type stripping. `.tsx` files import extensionless, like the rest of the repo.
- **File headers** follow the repo: `// PROTOTYPE — <what it is>`, with plain-prose comments and doc comments on exported fields.
- **No new dependencies.** IndexedDB goes through our own small wrapper (decision 39).
- **Other sessions have uncommitted work in this worktree.** Today that's `parque/Park.tsx`, `parque/dayPanel.tsx`, `parque/load.ts` and the `gente` files. Stage only this plan's files and hunks, by explicit path. Never `git add -A` or `.`, and never a bare `git stash`. Other sessions also commit on this branch between tasks.
- **Commit messages** say what was built and what was verified, in plain prose, and end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Type-check** with `node_modules/.bin/tsc --noEmit -p tsconfig.json`; only this plan's files must be clean. **Test** with `pnpm test:fauna`. After Task 1 it runs the `fauna`, `mundo` and `cielo` tests.
- **Links for the user** are whole URLs, e.g. `http://localhost:3003/prototype/parque?fauna=1`.

## File structure

| File | Responsibility |
| --- | --- |
| `mundo/items.ts` | foods and blank cards, the bag (`STACK` 20, 5 starting cards) |
| `mundo/store.ts` | `Store` (IndexedDB wrapper, memory), `Saver` (batched writes every 3 s) |
| `cielo/clock.ts` (modified) | `rate`, `day`, `run()`: a 24-minute game day that counts days at midnight |
| `mundo/collide.ts` | `Trunks` (solid circles in a grid), `separate` (soft bodies eased apart by mass) |
| `mundo/areas.ts` | 128 m areas, a reputation per kind (±100) that fades 20% a day |
| `mundo/pickups.ts` | tree fruit, trébol patches, a card an area a day, taking, shaking, today's state |
| `fauna/kinds.ts` (modified) | each kind's body `radius` and `mass` |
| `fauna/diet.ts` | each kind's favourite and liked foods, `appeal` |
| `fauna/trust.ts` | `biteTrust`, `handTrust`, `SCARE`, `HIT`, `WITNESS`, `TAME` |
| `fauna/senses.ts`, `brain.ts`, `utility.ts`, `fsm.ts` (modified) | trust calms the gardener's threat; food on the ground draws them |
| `fauna/wild.ts`, `population.ts` (modified) | trust fields; remembered piñatas (`Remembered`, `revive`, memory of 60) |
| `fauna/sim.ts` (replaced) | feeding (hand and ground), witnesses, scares, tame, catch, bumping |
| `fauna/deck.ts` | Lotería cards (55 El Conejo, 56 El Gallo, 57 El Venado), `tryCatch` |
| `mundo/partida.ts` | the saved game: load, save, a new day, reset |
| `parque/trunks.ts` | the park's trees as `Trunks` |
| `parque/faunaGame.tsx` | `useFaunaGame` (load, build, run the clock), `FaunaGameLoop` (save, new day) |
| `fauna/Fauna.tsx`, `FaunaPanel.tsx`, `Fauna.module.css` (modified) | gardener shoved, trust in labels, markers; the panel's feeding controls |
| `parque/Park.tsx` (modified) | solid trunks for the gardener; the game in place of the bare simulation |

---

### Task 1: The bag, and tests across the new folders

**Files:**
- Modify: `package.json` (the `test:fauna` script)
- Create: `src/pinata/prototype/mundo/items.ts`
- Test: `src/pinata/prototype/mundo/items.test.ts`

**Interfaces:**
- Produces: `FOODS`, `FoodKey` (`'trebol' | 'zanahoria' | 'maiz' | 'semillas' | 'bellota' | 'tuna'`), `ItemKey` (`FoodKey | 'carta'`), `ITEMS`, `ItemInfo`, `ITEM_INFO`, `STACK = 20`, `STARTING_CARDS = 5`, `Bag`, `isFood(k)`, `newBag()`, `addItem(bag, k, n?) → number`, `takeItem(bag, k, n?) → boolean`, `normalizeBag(raw) → Bag`.

- [ ] **Step 1: Widen the test script** in `package.json` to:

```json
    "test:fauna": "node --test \"src/pinata/prototype/fauna/*.test.ts\" \"src/pinata/prototype/mundo/*.test.ts\" \"src/pinata/prototype/cielo/*.test.ts\"",
```

- [ ] **Step 2: Write the failing test** `src/pinata/prototype/mundo/items.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { STACK, STARTING_CARDS, addItem, newBag, normalizeBag, takeItem } from './items.ts'

test('a new bag is empty but for the starting cards', () => {
  const bag = newBag()
  assert.equal(bag.carta, STARTING_CARDS)
  assert.equal(bag.bellota, 0)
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
```

- [ ] **Step 3: Run it and see it fail.** Run: `pnpm test:fauna`. Expected: FAIL, `ERR_MODULE_NOT_FOUND` for `./items.ts`.

- [ ] **Step 4: Write `src/pinata/prototype/mundo/items.ts`**

```ts
// PROTOTYPE — what the gardener can carry (docs/pinata-logic-and-behaviour.md, decisions 32, 34 and 36): the foods
// gathered in the park and grown in the garden, and the blank Lotería cards that seal a catch. The bag holds up to
// STACK of each; a new game starts with STARTING_CARDS blank cards.
export const FOODS = ['trebol', 'zanahoria', 'maiz', 'semillas', 'bellota', 'tuna'] as const
export type FoodKey = (typeof FOODS)[number]
export type ItemKey = FoodKey | 'carta'
export const ITEMS: readonly ItemKey[] = [...FOODS, 'carta']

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
  carta: { name: 'Carta en blanco', icon: '🃏' },
}

/** the most of one item the bag holds */
export const STACK = 20
/** blank cards a new game starts with */
export const STARTING_CARDS = 5

export type Bag = Record<ItemKey, number>

export const isFood = (k: ItemKey): k is FoodKey => k !== 'carta'

export function newBag(): Bag {
  const bag = {} as Bag
  for (const k of ITEMS) bag[k] = 0
  bag.carta = STARTING_CARDS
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

- [ ] **Step 5: Run the tests and see them pass.** Run: `pnpm test:fauna`. Expected: `ℹ pass 46`, `ℹ fail 0`.

- [ ] **Step 6: Commit**

```bash
git add package.json src/pinata/prototype/mundo/items.ts src/pinata/prototype/mundo/items.test.ts
git commit -m "Mundo: the gardener's bag (the foods and blank Lotería cards, 20 of each at most, 5 cards to start); pnpm test:fauna runs the mundo and cielo tests too

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: The store and the saver

**Files:**
- Create: `src/pinata/prototype/mundo/store.ts`
- Test: `src/pinata/prototype/mundo/store.test.ts`

**Interfaces:**
- Produces: `Store { get(key): Promise<unknown>; set(key, value): Promise<void>; clear(): Promise<void> }`, `memoryStore(): Store & { data: Map }`, `idbStore(name)`, `browserStore(name)` (IndexedDB, or memory where it's missing), `EVERY = 3`, `class Saver { put(key, value); tick(dt): Promise<void> | null; flush(): Promise<void>; pending; since }`.

`idbStore` can't run under Node, so it's checked in the browser in Task 12. The tests use `memoryStore`, which keeps structured clones just as IndexedDB does.

- [ ] **Step 1: Write the failing test** `src/pinata/prototype/mundo/store.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Saver, memoryStore } from './store.ts'

test('the memory store keeps copies, not the objects handed to it', async () => {
  const s = memoryStore()
  const v = { n: 1 }
  await s.set('a', v)
  v.n = 2
  assert.deepEqual(await s.get('a'), { n: 1 })
  await s.clear()
  assert.equal(await s.get('a'), undefined)
})

test('the saver writes nothing until its interval, then the latest of each part', async () => {
  const s = memoryStore()
  const saver = new Saver(s, 3)
  saver.put('bag', { bellota: 1 })
  saver.put('bag', { bellota: 2 })
  saver.put('day', 4)
  assert.equal(saver.tick(1), null)
  assert.equal(s.data.size, 0)
  await saver.tick(2.5)
  assert.deepEqual(await s.get('bag'), { bellota: 2 })
  assert.equal(await s.get('day'), 4)
  assert.equal(saver.pending.size, 0)
})

test('with nothing pending the interval writes nothing', () => {
  const saver = new Saver(memoryStore(), 3)
  assert.equal(saver.tick(10), null)
})

test('flush writes at once', async () => {
  const s = memoryStore()
  const saver = new Saver(s, 3)
  saver.put('deck', [])
  await saver.flush()
  assert.deepEqual(await s.get('deck'), [])
})
```

- [ ] **Step 2: Run it and see it fail.** `pnpm test:fauna`. Expected: FAIL, `ERR_MODULE_NOT_FOUND` for `./store.ts`.

- [ ] **Step 3: Write `src/pinata/prototype/mundo/store.ts`**

```ts
// PROTOTYPE — where the game is saved (docs/pinata-logic-and-behaviour.md, decision 39): a key-value Store, IndexedDB
// in the browser (asynchronous, roomy, holds plain objects as they are) through a small wrapper of our own, or kept in
// memory (tests, and browsers where IndexedDB is refused). The Saver batches writes: parts of the save are handed to it
// as they change and written together every EVERY seconds, not on every change.
export interface Store {
  get(key: string): Promise<unknown>
  set(key: string, value: unknown): Promise<void>
  clear(): Promise<void>
}

export function memoryStore(): Store & { data: Map<string, unknown> } {
  const data = new Map<string, unknown>()
  return {
    data,
    get: async (key) => structuredClone(data.get(key)),
    set: async (key, value) => void data.set(key, structuredClone(value)),
    clear: async () => data.clear(),
  }
}

const OBJECTS = 'save'

const done = <T>(req: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })

/** an IndexedDB database of one object store, opened once on first use */
export function idbStore(name: string): Store {
  let db: Promise<IDBDatabase> | null = null
  const open = () => {
    db ??= new Promise((resolve, reject) => {
      const req = indexedDB.open(name, 1)
      req.onupgradeneeded = () => req.result.createObjectStore(OBJECTS)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    return db
  }
  const objects = async (mode: IDBTransactionMode) => (await open()).transaction(OBJECTS, mode).objectStore(OBJECTS)
  return {
    get: async (key) => done((await objects('readonly')).get(key)),
    set: async (key, value) => void (await done((await objects('readwrite')).put(value, key))),
    clear: async () => void (await done((await objects('readwrite')).clear())),
  }
}

/** IndexedDB where the browser allows it, memory otherwise */
export function browserStore(name: string): Store {
  return typeof indexedDB === 'undefined' ? memoryStore() : idbStore(name)
}

/** s between batched writes */
export const EVERY = 3

export class Saver {
  readonly store: Store
  readonly every: number
  pending = new Map<string, unknown>()
  since = 0

  constructor(store: Store, every = EVERY) {
    this.store = store
    this.every = every
  }

  /** a part of the save changed: it's written with the next batch (the latest value wins) */
  put(key: string, value: unknown) {
    this.pending.set(key, value)
  }

  /** once a frame: writes the batch when EVERY seconds have passed since the last */
  tick(dt: number): Promise<void> | null {
    this.since += dt
    if (this.since < this.every || !this.pending.size) return null
    return this.flush()
  }

  /** writes everything pending now */
  async flush(): Promise<void> {
    this.since = 0
    const batch = [...this.pending]
    this.pending.clear()
    await Promise.all(batch.map(([k, v]) => this.store.set(k, v)))
  }
}
```

- [ ] **Step 4: Run the tests and see them pass.** `pnpm test:fauna`. Expected: `ℹ pass 50`, `ℹ fail 0`.

- [ ] **Step 5: Commit**

```bash
git add src/pinata/prototype/mundo/store.ts src/pinata/prototype/mundo/store.test.ts
git commit -m "Mundo: where the game is saved — a Store (IndexedDB through a small wrapper of our own, or memory) and a Saver that batches writes every 3 s, the latest of each part winning

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: A day that runs on its own

**Files:**
- Modify: `src/pinata/prototype/cielo/clock.ts` (header comment, `DAY_SECONDS`, `rate`, `day`, `run()`, `update()`)
- Test: `src/pinata/prototype/cielo/clock.test.ts`

**Interfaces:**
- Produces: `DAY_SECONDS = 1440`; `DayClock.rate` (game hours per real second, 0 by default so other pages don't change), `DayClock.day`, `new DayClock(hours?, day?)`, `DayClock.run(seconds = DAY_SECONDS)` (0 stops it). `update(dt)` advances a running transition as before, or, with none running, the running clock, adding a day each time it passes midnight.

`clock.ts` imports React only for `useDayClock`. Node loads it fine: this was checked, and `useDayClock` is never called in the tests.

- [ ] **Step 1: Write the failing test** `src/pinata/prototype/cielo/clock.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DAY_SECONDS, DayClock } from './clock.ts'

test('a clock without a rate stands still', () => {
  const c = new DayClock(10)
  c.update(100)
  assert.equal(c.hours, 10)
})

test('a running clock takes DAY_SECONDS for a game day, and counts it at midnight', () => {
  const c = new DayClock(23, 4)
  c.run()
  c.update(DAY_SECONDS / 24 / 2)
  assert.ok(Math.abs(c.hours - 23.5) < 1e-9)
  assert.equal(c.day, 4)
  c.update(DAY_SECONDS / 24)
  assert.ok(Math.abs(c.hours - 0.5) < 1e-9)
  assert.equal(c.day, 5)
})

test('a transition moves the hours by itself; the running clock waits for it', () => {
  const c = new DayClock(17.5)
  c.run()
  c.dusk(12)
  c.update(12)
  assert.ok(Math.abs(c.hours - 21.5) < 1e-9)
  c.update(DAY_SECONDS / 24)
  assert.ok(Math.abs(c.hours - 22.5) < 1e-9)
})

test('setting the hour keeps the day, and run(0) stops it', () => {
  const c = new DayClock(8, 2)
  c.run()
  c.set(3)
  assert.equal(c.day, 2)
  c.run(0)
  c.update(1000)
  assert.equal(c.hours, 3)
})
```

- [ ] **Step 2: Run it and see it fail.** `pnpm test:fauna`. Expected: FAIL: `DAY_SECONDS` is not exported, and `run` is not a function.

- [ ] **Step 3: Make `clock.ts` this** (the whole file; only the header's last sentence, `DAY_SECONDS`, `rate`, `day`, the constructor, `run` and `update`'s first branch are new):

```ts
// PROTOTYPE — the game's time of day: a mutable clock (hours 0–24) that Cielo reads every frame and advances, so a
// transition animates without re-rendering React. `dusk()` runs 17:30 → 21:30 in ~12 s (the sun sets through golden
// hour and dusk to blue hour and night, and the landmarks' lights cascade on as it gets dark); `dawn()` runs
// 4:30 → 8:30. Anything can listen (`on`) to redraw a slider or a label. With a `rate` it also runs on its own between
// transitions (the park: a game day in DAY_SECONDS real seconds), counting the days as it passes midnight.
import { useEffect, useMemo } from 'react'

/** real seconds in a game day when the clock runs (docs/pinata-logic-and-behaviour.md, decision 41: 24 minutes) */
export const DAY_SECONDS = 24 * 60

export class DayClock {
  hours: number
  /** game hours that pass per real second when no transition is running (0: it stands still until set or tweened) */
  rate = 0
  /** whole game days passed: one each time the running clock crosses midnight */
  day: number
  private from = 0
  private to = 0
  private dur = 0
  private t = 0
  private listeners = new Set<(c: DayClock) => void>()

  constructor(hours = 12, day = 0) {
    this.hours = hours
    this.day = day
  }

  /** runs the clock at a game day every `seconds` real seconds (0 stops it) */
  run(seconds = DAY_SECONDS) {
    this.rate = seconds > 0 ? 24 / seconds : 0
  }

  /** true while a transition is running */
  get animating() {
    return this.dur > 0
  }

  /** jumps to an hour (stops any transition) */
  set(hours: number) {
    this.dur = 0
    this.hours = ((hours % 24) + 24) % 24
    this.emit()
  }

  /** eases from one hour to another over `seconds` (forward through midnight if `to` < `from`) */
  tween(from: number, to: number, seconds: number) {
    this.from = from
    this.to = to < from ? to + 24 : to
    this.dur = Math.max(0.01, seconds)
    this.t = 0
    this.hours = from
    this.emit()
  }

  /** the sun sets: 17:30 → 21:30 */
  dusk(seconds = 12) {
    this.tween(17.5, 21.5, seconds)
  }

  /** the sun rises: 4:30 → 8:30 */
  dawn(seconds = 12) {
    this.tween(4.5, 8.5, seconds)
  }

  /** advances a running transition, or the running clock (Cielo calls it once a frame) */
  update(dt: number) {
    if (!this.dur) {
      if (!this.rate || dt <= 0) return
      const h = this.hours + this.rate * dt
      this.day += Math.floor(h / 24)
      this.hours = h % 24
      this.emit()
      return
    }
    this.t = Math.min(this.dur, this.t + dt)
    const u = this.t / this.dur
    // gentle in and out, a touch slower through the colourful middle
    const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2
    this.hours = (this.from + (this.to - this.from) * e) % 24
    if (this.t >= this.dur) this.dur = 0
    this.emit()
  }

  on(fn: (c: DayClock) => void) {
    this.listeners.add(fn)
    return () => void this.listeners.delete(fn)
  }

  private emit() {
    for (const fn of this.listeners) fn(this)
  }
}

/** a stable DayClock for a page (starts at `initial` hours); pass it to <Cielo time={clock} /> */
export function useDayClock(initial = 12) {
  const clock = useMemo(() => new DayClock(initial), [])
  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { __cielo?: DayClock }).__cielo = clock
  }, [clock])
  return clock
}
```

- [ ] **Step 4: Run the tests and see them pass.** `pnpm test:fauna`. Expected: `ℹ pass 54`, `ℹ fail 0`. Also run `node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep cielo/`. Expected: no output. Other pages construct `DayClock` with one argument, which still works.

- [ ] **Step 5: Commit**

```bash
git add src/pinata/prototype/cielo/clock.ts src/pinata/prototype/cielo/clock.test.ts
git commit -m "Cielo: the day clock can run on its own (run(): a game day in 24 real minutes) and counts the days at midnight; transitions still take over while they run, and a clock that isn't run stands still as before

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Solid trunks and soft bodies

**Files:**
- Create: `src/pinata/prototype/mundo/collide.ts`
- Test: `src/pinata/prototype/mundo/collide.test.ts`

**Interfaces:**
- Produces: `Circle { x, z, r }`, `CELL = 4`, `class Trunks { constructor(circles, cell?); near(x, z, reach): Circle[]; blocked(x, z, r): boolean }`, `Soft { x, z, r, mass }`, `EASE = 8`, `separate(bodies, walkable, dt)`. `separate` mutates the bodies: each overlapping pair is eased apart by `EASE × dt` of the overlap, split by mass. If one of the pair would land on unwalkable ground, the other takes the whole push.

- [ ] **Step 1: Write the failing test** `src/pinata/prototype/mundo/collide.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type Soft, Trunks, separate } from './collide.ts'

test('a trunk blocks a body touching it, from any side and across grid squares', () => {
  const t = new Trunks([{ x: 3.9, z: 0, r: 0.4 }])
  assert.equal(t.blocked(4.5, 0, 0.3), true)
  assert.equal(t.blocked(3.3, 0.2, 0.3), true)
  assert.equal(t.blocked(5, 0, 0.3), false)
  assert.equal(t.blocked(3.9, 1, 0.3), false)
})

test('near lists only the trunks within reach', () => {
  const t = new Trunks([
    { x: 0, z: 0, r: 0.3 },
    { x: 2, z: 0, r: 0.3 },
    { x: 20, z: 0, r: 0.3 },
  ])
  assert.equal(t.near(1, 0, 1).length, 2)
})

const open = () => true
const run = (bodies: Soft[], walk: (x: number, z: number) => boolean, s: number) => {
  for (let t = 0; t < s; t += 1 / 60) separate(bodies, walk, 1 / 60)
}

test('two equal bodies overlapping are eased apart evenly', () => {
  const a: Soft = { x: 0, z: 0, r: 0.5, mass: 1 }
  const b: Soft = { x: 0.6, z: 0, r: 0.5, mass: 1 }
  separate([a, b], open, 1 / 60)
  assert.ok(a.x < 0 && b.x > 0.6)
  assert.ok(Math.abs(-a.x - (b.x - 0.6)) < 1e-9)
  run([a, b], open, 2)
  assert.ok(b.x - a.x > 0.99)
})

test('the heavier moves less', () => {
  const big: Soft = { x: 0, z: 0, r: 0.6, mass: 4 }
  const small: Soft = { x: 0.8, z: 0, r: 0.3, mass: 1 }
  run([big, small], open, 2)
  assert.ok(-big.x < small.x - 0.8)
})

test('a body against a wall stays on walkable ground and its partner takes the push', () => {
  const wall = (x: number, _z: number) => x < 1
  const a: Soft = { x: 0.9, z: 0, r: 0.5, mass: 1 }
  const b: Soft = { x: 0.5, z: 0, r: 0.5, mass: 1 }
  run([a, b], wall, 2)
  assert.ok(wall(a.x, a.z) && wall(b.x, b.z))
  assert.ok(a.x - b.x > 0.95, `${a.x - b.x}`)
})

test('bodies on the same spot are pushed apart all the same', () => {
  const a: Soft = { x: 1, z: 1, r: 0.3, mass: 1 }
  const b: Soft = { x: 1, z: 1, r: 0.3, mass: 1 }
  run([a, b], open, 1)
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0.5)
})
```

- [ ] **Step 2: Run it and see it fail.** `pnpm test:fauna`. Expected: FAIL, `ERR_MODULE_NOT_FOUND` for `./collide.ts`.

- [ ] **Step 3: Write `src/pinata/prototype/mundo/collide.ts`**

```ts
// PROTOTYPE — bumping into things (docs/pinata-logic-and-behaviour.md, decisions 47 and 48): trunks are solid circles,
// kept in a grid of CELL-metre squares so a test looks only at the few round a point; bodies (the gardener, the
// piñatas) are soft: overlapping ones are eased apart a little each frame, the heavier moving less, and never onto
// ground that isn't walkable.
export interface Circle {
  x: number
  z: number
  r: number
}

/** the trunks' grid square (m): bigger than any trunk, so a test needs only the squares next to its own */
export const CELL = 4

const key = (i: number, j: number) => `${i},${j}`

export class Trunks {
  readonly cells = new Map<string, Circle[]>()
  readonly cell: number

  constructor(circles: readonly Circle[], cell = CELL) {
    this.cell = cell
    for (const c of circles) {
      const k = key(Math.floor(c.x / cell), Math.floor(c.z / cell))
      const list = this.cells.get(k)
      if (list) list.push(c)
      else this.cells.set(k, [c])
    }
  }

  /** the trunks within `reach` m of (x, z) (reach no more than a cell) */
  near(x: number, z: number, reach: number): Circle[] {
    const i0 = Math.floor(x / this.cell)
    const j0 = Math.floor(z / this.cell)
    const out: Circle[] = []
    for (let i = i0 - 1; i <= i0 + 1; i++)
      for (let j = j0 - 1; j <= j0 + 1; j++)
        for (const c of this.cells.get(key(i, j)) ?? []) if (Math.hypot(c.x - x, c.z - z) < c.r + reach) out.push(c)
    return out
  }

  /** whether a body of radius `r` at (x, z) overlaps a trunk */
  blocked(x: number, z: number, r: number): boolean {
    return this.near(x, z, r).length > 0
  }
}

/** a soft body: where it is, its radius (m) and its mass (the heavier is pushed less) */
export interface Soft {
  x: number
  z: number
  r: number
  mass: number
}

/** how much of an overlap is eased away per second (a soft shove, not a snap) */
export const EASE = 8

/** eases every overlapping pair apart by EASE × dt of the overlap, split by mass; a move onto unwalkable ground is
 * refused (the body stays and its partner takes the push) */
export function separate(bodies: readonly Soft[], walkable: (x: number, z: number) => boolean, dt: number) {
  const k = Math.min(1, EASE * dt)
  for (let a = 0; a < bodies.length; a++) {
    for (let b = a + 1; b < bodies.length; b++) {
      const p = bodies[a]!
      const q = bodies[b]!
      let dx = q.x - p.x
      let dz = q.z - p.z
      let d = Math.hypot(dx, dz)
      const overlap = p.r + q.r - d
      if (overlap <= 0) continue
      if (d < 1e-6) {
        // exactly on top of each other: apart along x
        dx = 1
        dz = 0
        d = 1
      }
      const ux = dx / d
      const uz = dz / d
      const push = overlap * k
      const total = p.mass + q.mass
      const sp = push * (q.mass / total)
      const sq = push * (p.mass / total)
      const pOk = walkable(p.x - ux * sp, p.z - uz * sp)
      const qOk = walkable(q.x + ux * sq, q.z + uz * sq)
      if (pOk && qOk) {
        p.x -= ux * sp
        p.z -= uz * sp
        q.x += ux * sq
        q.z += uz * sq
      } else if (qOk || pOk) {
        // one is against something: the other takes the whole push, if it can
        const m = qOk ? q : p
        const s = qOk ? 1 : -1
        if (walkable(m.x + s * ux * push, m.z + s * uz * push)) {
          m.x += s * ux * push
          m.z += s * uz * push
        }
      }
    }
  }
}
```

- [ ] **Step 4: Run the tests and see them pass.** `pnpm test:fauna`. Expected: `ℹ pass 60`, `ℹ fail 0`.

- [ ] **Step 5: Commit**

```bash
git add src/pinata/prototype/mundo/collide.ts src/pinata/prototype/mundo/collide.test.ts
git commit -m "Mundo: bumping into things — trunks as solid circles in a 4 m grid, and soft bodies eased apart by mass, never onto unwalkable ground (the one against a wall stays, the other takes the push)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: What each area thinks of you

**Files:**
- Create: `src/pinata/prototype/mundo/areas.ts`
- Test: `src/pinata/prototype/mundo/areas.test.ts`

**Interfaces:**
- Produces: `AREA = 128`, `FADE = 0.2`, `areaOf(x, z) → string`, `Reputation`, `class Areas { rep; get(kind, x, z); add(kind, x, z, delta); fadeDay(days?); toJSON(); load(raw); static from(raw) }`.

- [ ] **Step 1: Write the failing test** `src/pinata/prototype/mundo/areas.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AREA, Areas, FADE, areaOf } from './areas.ts'

test('a point belongs to its AREA-metre square, negative sides included', () => {
  assert.equal(areaOf(0, 0), '0,0')
  assert.equal(areaOf(AREA - 0.01, 5), '0,0')
  assert.equal(areaOf(-1, -1), '-1,-1')
})

test('reputation is per kind and per area, and kept within ±100', () => {
  const a = new Areas()
  a.add('conejo', 10, 10, 30)
  a.add('conejo', 10, 10, 90)
  assert.equal(a.get('conejo', 20, 20), 100)
  assert.equal(a.get('gallo', 20, 20), 0)
  assert.equal(a.get('conejo', 200, 20), 0)
  a.add('gallo', 10, 10, -250)
  assert.equal(a.get('gallo', 10, 10), -100)
})

test('a day fades it toward 0, and tiny ones are dropped', () => {
  const a = new Areas()
  a.add('venado', 0, 0, 50)
  a.fadeDay()
  assert.ok(Math.abs(a.get('venado', 0, 0) - 50 * (1 - FADE)) < 1e-9)
  a.fadeDay(30)
  assert.equal(a.get('venado', 0, 0), 0)
  assert.equal(a.rep.size, 0)
})

test('it saves and loads, dropping what is malformed', () => {
  const a = new Areas()
  a.add('conejo', 0, 0, 20)
  const b = Areas.from(JSON.parse(JSON.stringify(a)))
  assert.equal(b.get('conejo', 0, 0), 20)
  const c = Areas.from({ 'x,y': { conejo: 5 }, '1,2': { gallo: 'a', venado: 400 } })
  assert.equal(c.rep.size, 1)
  assert.equal(c.get('venado', AREA + 1, 2 * AREA + 1), 100)
})
```

- [ ] **Step 2: Run it and see it fail.** `pnpm test:fauna`. Expected: FAIL, `ERR_MODULE_NOT_FOUND` for `./areas.ts`.

- [ ] **Step 3: Write `src/pinata/prototype/mundo/areas.ts`**

```ts
// PROTOTYPE — what each area of the park thinks of you (docs/pinata-logic-and-behaviour.md, decisions 16 and 45): the
// park in AREA-metre squares, each keeping a reputation per kind of piñata from −100 to +100 that only witnesses and
// gossip change. New piñatas appearing there start from half of it; each game day it fades FADE of the way back to 0.
export const AREA = 128
/** the share of a reputation lost each game day */
export const FADE = 0.2
/** below this a faded reputation is dropped */
const GONE = 0.5

export const areaOf = (x: number, z: number) => `${Math.floor(x / AREA)},${Math.floor(z / AREA)}`

/** an area's reputation per kind (kinds with none are absent) */
export type Reputation = Record<string, number>

export class Areas {
  readonly rep = new Map<string, Reputation>()

  get(kind: string, x: number, z: number): number {
    return this.rep.get(areaOf(x, z))?.[kind] ?? 0
  }

  /** moves a kind's reputation where (x, z) is by `delta`, kept within −100…100 */
  add(kind: string, x: number, z: number, delta: number) {
    const k = areaOf(x, z)
    const r = this.rep.get(k) ?? {}
    r[kind] = Math.max(-100, Math.min(100, (r[kind] ?? 0) + delta))
    this.rep.set(k, r)
  }

  /** a game day passed: every reputation fades toward 0 */
  fadeDay(days = 1) {
    const keep = (1 - FADE) ** days
    for (const [k, r] of this.rep) {
      for (const kind of Object.keys(r)) {
        const v = r[kind]! * keep
        if (Math.abs(v) < GONE) delete r[kind]
        else r[kind] = v
      }
      if (!Object.keys(r).length) this.rep.delete(k)
    }
  }

  toJSON(): Record<string, Reputation> {
    return Object.fromEntries(this.rep)
  }

  /** replaces what it holds with a save's, dropping what's malformed */
  load(raw: unknown) {
    this.rep.clear()
    if (!raw || typeof raw !== 'object') return
    for (const [k, r] of Object.entries(raw as Record<string, unknown>)) {
      if (!/^-?\d+,-?\d+$/.test(k) || !r || typeof r !== 'object') continue
      const clean: Reputation = {}
      for (const [kind, v] of Object.entries(r as Record<string, unknown>))
        if (typeof v === 'number' && Number.isFinite(v)) clean[kind] = Math.max(-100, Math.min(100, v))
      if (Object.keys(clean).length) this.rep.set(k, clean)
    }
  }

  static from(raw: unknown): Areas {
    const a = new Areas()
    a.load(raw)
    return a
  }
}
```

- [ ] **Step 4: Run the tests and see them pass.** `pnpm test:fauna`. Expected: `ℹ pass 64`, `ℹ fail 0`.

- [ ] **Step 5: Commit**

```bash
git add src/pinata/prototype/mundo/areas.ts src/pinata/prototype/mundo/areas.test.ts
git commit -m "Mundo: the park in 128 m areas, each with a reputation per kind of piñata (±100) that fades a fifth of the way to 0 each game day; saved and loaded, malformed parts dropped

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: What lies about to pick up

**Files:**
- Create: `src/pinata/prototype/mundo/pickups.ts`
- Test: `src/pinata/prototype/mundo/pickups.test.ts`

**Interfaces:**
- Consumes: `AREA`, `areaOf` (Task 5), `ItemKey` (Task 1).
- Produces: `TREE_KINDS`, `TREE_FOOD`, `Pickup { id, item, x, z, tree? }`, `SHAKE = 3`, `LAWN`, `PATCH_CHANCE`, `hash2`, `PickupWorld { trees, bounds, lawn, open }`, `class Pickups { world; today; taken; shaken; day; newDay(day); near(x, z, reach): Pickup[]; take(id): ItemKey | null; shake(t): Pickup[]; toJSON(); restore(raw) }`.

`trees` has the same layout as `ParkData.trees`: four numbers per tree (x, z, kind index into `TREE_KINDS`, height). `bounds` has the shape of `ParkData.map` (`{ x0, z0, x1, z1 }`).

- [ ] **Step 1: Write the failing test** `src/pinata/prototype/mundo/pickups.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AREA } from './areas.ts'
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
```

- [ ] **Step 2: Run it and see it fail.** `pnpm test:fauna`. Expected: FAIL, `ERR_MODULE_NOT_FOUND` for `./pickups.ts`.

- [ ] **Step 3: Write `src/pinata/prototype/mundo/pickups.ts`**

```ts
// PROTOTYPE — what lies about the park to pick up (docs/pinata-logic-and-behaviour.md, decisions 33, 36 and 46): 0–3
// fruit under each tree that bears food (bellotas under the encinos, the palo verde's seed pods), placed the same way
// every time; trébol in patches on the open lawns; one blank card an area a day on open ground. What's taken stays
// taken until dawn. Shaking a food tree drops up to SHAKE more, once a day. Pure data: the view draws `near(...)`.
import { AREA, areaOf } from './areas.ts'
import type { ItemKey } from './items.ts'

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
}

export class Pickups {
  readonly world: PickupWorld
  /** the ones that are always there (tree fruit, trébol), by grid square */
  readonly cells = new Map<string, Pickup[]>()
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

  /** dawn: everything back, one card an area on its open ground, the trees shakeable again */
  newDay(day: number) {
    if (day === this.day) return
    this.day = day
    this.taken.clear()
    this.shaken.clear()
    this.today = []
    const { bounds, open } = this.world
    for (let ax = Math.floor(bounds.x0 / AREA); ax * AREA < bounds.x1; ax++)
      for (let az = Math.floor(bounds.z0 / AREA); az * AREA < bounds.z1; az++)
        for (let tries = 0; tries < 8; tries++) {
          const x = (ax + hash2(ax * 31 + day, az + tries)) * AREA
          const z = (az + hash2(az * 17 + tries, ax + day)) * AREA
          if (x < bounds.x0 || x >= bounds.x1 || z < bounds.z0 || z >= bounds.z1 || !open(x, z)) continue
          this.today.push({ id: `c${areaOf(x, z)}:${day}`, item: 'carta', x, z })
          break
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

- [ ] **Step 4: Run the tests and see them pass.** `pnpm test:fauna`. Expected: `ℹ pass 70`, `ℹ fail 0`.

- [ ] **Step 5: Commit**

```bash
git add src/pinata/prototype/mundo/pickups.ts src/pinata/prototype/mundo/pickups.test.ts
git commit -m "Mundo: pickups — 0–3 bellotas or palo verde pods under each tree that bears them, placed the same way every time; trébol in patches on the lawns; a blank card an area a day on open ground; taken until dawn; a food tree shakes down up to 3 more once a day; today's state saved for the same day

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Diets, trust, and what trust changes in a piñata's mind

**Files:**
- Modify: `src/pinata/prototype/fauna/kinds.ts`, `senses.ts`, `brain.ts`, `utility.ts`, `fsm.ts`, `wild.ts` (whole files below)
- Create: `src/pinata/prototype/fauna/diet.ts`, `src/pinata/prototype/fauna/trust.ts`
- Test: `src/pinata/prototype/fauna/trust.test.ts`; modify `brains.test.ts` and `senses.test.ts` (whole files below)

**Interfaces:**
- Consumes: `FoodKey` (Task 1).
- Produces:
  - `Kind.radius`, `Kind.mass` (conejo 0.25 m / 1, gallo 0.3 / 1.5, venado 0.5 / 4).
  - `DIETS`, `appeal(kind, food | null) → 0 | 1 | 2`.
  - `TAME = 100`, `BASE`, `HAND = 2`, `SCARE = 5`, `HIT = 30`, `WITNESS = 0.25`, `biteTrust(kind, t, appeal, fromHand)`, `handTrust(t)`, `clampTrust(v)`.
  - `Senses.trust` (0–1), `Senses.ground` (0–1, which `allRound` sets to 0 and the simulation fills in).
  - `Self.trust` (0–100).
  - `threatOf` scales the gardener-near term by `1 − trust`.
  - The utility brain and the fsm approach food on the ground.
  - `Wild.trust`, `touched`, `eating`, `biteIn`, `fresh`.
  - `think(w, senses, brain: Pick<Brain, 'decide'>, now)`.

`Wild` gains its trust fields here so that `selfOf` can pass trust to the senses. The remembered-piñata parts of `wild.ts` come in Task 8, and the whole file below is its state after this task.

- [ ] **Step 1: Write the failing tests.** Create `src/pinata/prototype/fauna/trust.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { appeal } from './diet.ts'
import { KINDS } from './kinds.ts'
import { TAME, biteTrust, clampTrust, handTrust } from './trust.ts'

test('each kind has one favourite, some it likes, and ignores the rest', () => {
  assert.equal(appeal('venado', 'bellota'), 2)
  assert.equal(appeal('venado', 'tuna'), 1)
  assert.equal(appeal('venado', 'maiz'), 0)
  assert.equal(appeal('gallo', null), 0)
})

test('a favourite bite is worth twice a liked one, from the hand twice again', () => {
  const t = KINDS.conejo.base.temperament
  const liked = biteTrust('conejo', t, 1, false)
  assert.ok(Math.abs(biteTrust('conejo', t, 2, false) - 2 * liked) < 1e-9)
  assert.ok(Math.abs(biteTrust('conejo', t, 2, true) - 4 * liked) < 1e-9)
})

test('a hungrier piñata warms up faster', () => {
  const t = KINDS.gallo.base.temperament
  assert.ok(biteTrust('gallo', { ...t, appetite: 0.9 }, 1, false) > biteTrust('gallo', { ...t, appetite: 0.3 }, 1, false))
})

test('the timid conejo takes from the hand only near 50 trust, the bold gallo at once', () => {
  const c = handTrust(KINDS.conejo.base.temperament)
  assert.ok(c > 40 && c < 55, `${c}`)
  assert.equal(handTrust(KINDS.gallo.base.temperament), 0)
})

test('trust stays within 0…TAME', () => {
  assert.equal(clampTrust(-5), 0)
  assert.equal(clampTrust(130), TAME)
})

test('a timid conejo needs several visits, a curious venado one patient one', () => {
  // bites of its favourite to go from 0 to TAME: from the ground until handTrust, then from the hand
  const bites = (kind: 'conejo' | 'venado') => {
    const t = KINDS[kind].base.temperament
    let trust = 0
    let n = 0
    while (trust < TAME) {
      trust += biteTrust(kind, t, 2, trust >= handTrust(t))
      n++
    }
    return n
  }
  assert.ok(bites('conejo') > bites('venado'))
  assert.ok(bites('venado') <= 8)
})
```

Replace `src/pinata/prototype/fauna/senses.test.ts` with this (its `self()` helper gains `trust: 0`):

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
  trust: 0,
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

Replace `src/pinata/prototype/fauna/brains.test.ts` with this (its `Self` gains `trust: 0`, and three tests are added at the end):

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
  const self: Self = { x, z: 0, genes: k.base, noticed: false, panic: 0, sinceHurt: Infinity, home: { x, z: 0 }, territory: k.territory, hp: k.base.body.health, trust: 0 }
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

test('utility: left alone, a piñata tires of grazing and wanders, then of wandering and grazes', () => {
  const far = input('conejo', 200, {})
  assert.equal(utilityBrain.decide({ ...far, current: 'graze', inFor: 2 }).intent, 'graze')
  assert.equal(utilityBrain.decide({ ...far, current: 'graze', inFor: 20 }).intent, 'wander')
  assert.equal(utilityBrain.decide({ ...far, current: 'wander', inFor: 20 }).intent, 'graze')
})

test('trust calms the threat of a gardener walking up', () => {
  const wary = input('conejo', 6, { vx: 2.2 })
  const trusting = { ...wary, senses: { ...wary.senses, trust: 0.8 } }
  assert.ok(threatOf(trusting.senses) < threatOf(wary.senses))
  assert.equal(utilityBrain.decide(wary).intent, 'flee')
  assert.notEqual(utilityBrain.decide(trusting).intent, 'flee')
})

for (const brain of [utilityBrain, fsmBrain] as Brain[]) {
  test(`${brain.key}: food on the ground draws it though it never saw the gardener`, () => {
    const far = input('conejo', 200, {})
    assert.equal(brain.decide({ ...far, senses: { ...far.senses, ground: 0.7 } }).intent, 'approach')
  })
}
```

- [ ] **Step 2: Run them and see them fail.** `pnpm test:fauna`. Expected: FAIL, `ERR_MODULE_NOT_FOUND` for `./diet.ts`, and the new brain tests fail.

- [ ] **Step 3: Write `src/pinata/prototype/fauna/diet.ts`**

```ts
// PROTOTYPE — what each kind eats (docs/pinata-logic-and-behaviour.md, decision 32): one favourite (trust twice as
// fast), one or two it likes, and everything else it ignores.
import type { FoodKey } from '../mundo/items.ts'
import type { KindKey } from './kinds.ts'

export interface Diet {
  favourite: FoodKey
  likes: readonly FoodKey[]
}

export const DIETS: Record<KindKey, Diet> = {
  conejo: { favourite: 'trebol', likes: ['zanahoria'] },
  gallo: { favourite: 'maiz', likes: ['semillas'] },
  venado: { favourite: 'bellota', likes: ['tuna'] },
}

/** how much a kind wants a food: 2 its favourite, 1 one it likes, 0 one it ignores (or nothing) */
export function appeal(kind: KindKey, food: FoodKey | null): 0 | 1 | 2 {
  if (!food) return 0
  const d = DIETS[kind]
  return food === d.favourite ? 2 : d.likes.includes(food) ? 1 : 0
}
```

- [ ] **Step 4: Write `src/pinata/prototype/fauna/trust.ts`**

```ts
// PROTOTYPE — how trust is won and lost (docs/pinata-logic-and-behaviour.md, decisions 35, 49 and 52): each bite adds
// its kind's BASE, more for a hungrier piñata, twice for its favourite food, twice again from the hand; a timid piñata
// takes food from the hand only once its trust passes handTrust; scaring costs SCARE, a hit HIT; witnesses of its kind
// take WITNESS of what they saw. At TAME (100) it's tame, and a blank card catches it.
import type { KindKey } from './kinds.ts'
import type { Temperament } from './stats.ts'

export const TAME = 100
/** each kind's trust for a bite of a food it likes, from the ground, at middling appetite */
export const BASE: Record<KindKey, number> = { conejo: 4, gallo: 5, venado: 5 }
/** a bite from the hand is worth this many from the ground */
export const HAND = 2
/** trust lost when the gardener scares it into fleeing, and when they hit it */
export const SCARE = 5
export const HIT = 30
/** the share of a change a witness of the same kind takes */
export const WITNESS = 0.25

/** the trust one bite gives: `appeal` 1 (liked) or 2 (favourite) */
export function biteTrust(kind: KindKey, t: Temperament, appeal: 1 | 2, fromHand: boolean): number {
  return BASE[kind] * (0.5 + t.appetite) * appeal * (fromHand ? HAND : 1)
}

/** the trust it needs before it eats from the hand: none for the bold, about 50 for the timid */
export function handTrust(t: Temperament): number {
  return Math.max(0, Math.min(100, 60 * (1 - 1.5 * t.boldness)))
}

export const clampTrust = (v: number) => Math.max(0, Math.min(TAME, v))
```

- [ ] **Step 5: Replace `kinds.ts`.** Each kind gains `radius` and `mass`.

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
  /** its body's radius for bumping (m) and its mass (the heavier shoves the lighter aside) */
  radius: number
  mass: number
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
    radius: 0.25,
    mass: 1,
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
    radius: 0.3,
    mass: 1.5,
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
    radius: 0.5,
    mass: 4,
  },
}
```

- [ ] **Step 6: Replace `senses.ts`.** It gains `trust` and `ground` on `Senses`, and `trust` on `Self`.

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
  /** how much it trusts the gardener (0–1: its trust out of 100) */
  trust: number
  /** food it likes lying on the ground: 1 at its feet, 0 at its range or none (the simulation fills it in) */
  ground: number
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
  /** its trust in the gardener (0–100) */
  trust: number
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
      trust: clamp01(self.trust / 100),
      ground: 0,
    }
  },
}
```

- [ ] **Step 7: Replace `brain.ts`.** Trust calms the gardener's threat.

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

/** how threatening the moment feels (0–1), shared by every brain: the gardener near and coming at it (less the more
 *  it trusts them), a bat in their hand, a recent hit, and its herd's alarm */
export function threatOf(s: Senses): number {
  const near = s.noticed ? clamp01(1 - s.dist / s.range) : 0
  const coming = clamp01(s.closing / 3)
  const hurt = s.sinceHurt < 10 ? 1 - s.sinceHurt / 10 : 0
  const bat = s.held === 'bat' ? 0.25 * near : 0
  return clamp01(near * (0.35 + 0.65 * coming) * (1 - s.trust) + bat + hurt + s.panic * 0.8)
}
```

- [ ] **Step 8: Replace `utility.ts`.** Food on the ground draws it, and the reason says which food.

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
/** s a calm intent runs before it starts to bore, scaled per piñata by 1.5 − curiosity: curious ones tire sooner */
export const BORED = 5
/** s over which boredom grows to full */
export const BORED_OVER = 6
/** how much full boredom takes off the current calm intent's score */
export const BOREDOM = 0.2
const URGENT: readonly Intent[] = ['flee', 'confront']
const CALM: readonly Intent[] = ['graze', 'wander']

export function score(s: Senses, t: Temperament): Scores {
  const threat = threatOf(s)
  const calm = 1 - threat
  const near = s.noticed ? clamp01(1 - s.dist / s.range) : 0
  const food = Math.max(s.held === 'food' ? near : 0, s.ground)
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
    case 'approach': {
      const foodTerm = Math.max(s.held === 'food' && s.noticed ? clamp01(1 - s.dist / s.range) : 0, s.ground) * t.appetite * 1.2
      const curiosityTerm = s.noticed ? 0.45 * t.curiosity : 0
      if (foodTerm < curiosityTerm) return `curious (${t.curiosity.toFixed(2)})`
      return s.ground > (s.held === 'food' && s.noticed ? clamp01(1 - s.dist / s.range) : 0) ? `food on the ground, appetite ${t.appetite.toFixed(2)}` : `food in your hand, appetite ${t.appetite.toFixed(2)}`
    }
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
    const bored = CALM.includes(current) ? BOREDOM * clamp01((inFor - BORED * (1.5 - temperament.curiosity)) / BORED_OVER) : 0
    const judged = (i: Intent) => scores[i] + (i === current ? COMMIT - bored : 0)
    let best: Intent = current
    for (const i of INTENTS) if (judged(i) > judged(best)) best = i
    if (best !== current && inFor < DWELL && !URGENT.includes(best)) best = current
    return { intent: best, scores, reason: reasonFor(best, senses, temperament) }
  },
}
```

- [ ] **Step 9: Replace `fsm.ts`.** It gains a food-on-the-ground rule.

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
    if (s.ground > 0 && t.appetite > 0.4) return say('approach', 'rule: food on the ground')
    if (s.noticed && s.held === 'food' && t.appetite > 0.4) return say('approach', 'rule: food')
    if (s.noticed) return say('watch', 'rule: noticed')
    if ((current === 'graze' || current === 'wander') && inFor < 4 + 4 * (current === 'graze' ? t.appetite : t.curiosity)) return say(current, 'rule: keep going')
    return current === 'graze' ? say('wander', 'rule: time to move') : say('graze', 'rule: time to eat')
  },
}
```

- [ ] **Step 10: Replace `wild.ts`** with its state after this task. That is the file below **without** the `Remembered` interface, `rememberOf` and `revive` (those three come in Task 8). Every other line is as shown.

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
  genes: Genes
  trust: number
  home: Point
}

export const rememberOf = (w: Wild): Remembered => ({ id: w.id, kind: w.kind, sex: w.sex, genes: w.genes, trust: w.trust, home: w.home })

/** a remembered piñata back at its home: the same individual, trust and all */
export function revive(m: Remembered, kind: Kind, r: Rng): Wild {
  const w = newWild(m.id, kind, m.home, m.home, r)
  w.sex = m.sex
  w.genes = m.genes
  w.hp = m.genes.body.health
  w.trust = m.trust
  w.touched = true
  w.fresh = false
  return w
}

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

- [ ] **Step 11: Run the tests and see them pass.** `pnpm test:fauna`. Expected: `ℹ pass 79`, `ℹ fail 0`. Then run `node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep fauna/`. Expected: no output.

- [ ] **Step 12: Commit**

```bash
git add src/pinata/prototype/fauna/diet.ts src/pinata/prototype/fauna/trust.ts src/pinata/prototype/fauna/trust.test.ts src/pinata/prototype/fauna/kinds.ts src/pinata/prototype/fauna/senses.ts src/pinata/prototype/fauna/senses.test.ts src/pinata/prototype/fauna/brain.ts src/pinata/prototype/fauna/utility.ts src/pinata/prototype/fauna/fsm.ts src/pinata/prototype/fauna/brains.test.ts src/pinata/prototype/fauna/wild.ts
git commit -m "Fauna: each kind's foods (trébol, maíz, bellota as favourites) and the trust rules (a bite by appetite, ×2 favourite, ×2 from the hand; the timid take from the hand only near 50; scare 5, hit 30, witnesses a quarter; tame at 100); trust calms a piñata's fear of the gardener, and food on the ground draws it under both brains; kinds gain a body radius and mass

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Remembered piñatas

**Files:**
- Modify: `src/pinata/prototype/fauna/wild.ts` (add `Remembered`, `rememberOf`, `revive` above `newWild`), `src/pinata/prototype/fauna/population.ts` (whole file below)
- Test: `src/pinata/prototype/fauna/remember.test.ts`

**Interfaces:**
- Consumes: `Wild` with `touched` and `trust` (Task 7).
- Produces: `Remembered { id, kind, sex, genes, trust, home }`, `rememberOf(w)`, `revive(m, kind, r)`, `MEMORY = 60`, `Population.memory: Map<number, Remembered>`, `Population.remember(w)`, `Population.restoreMemory(list)`. `update` also puts back remembered piñatas whose home is in the ring, before any new group.

- [ ] **Step 1: Write the failing test** `src/pinata/prototype/fauna/remember.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { KINDS } from './kinds.ts'
import { MEMORY, Population, RING } from './population.ts'
import { rng } from './rng.ts'
import type { Ground } from './population.ts'

const meadow: Ground = { walkable: () => true, habitat: () => null }
const pop = () => new Population({ kinds: Object.values(KINDS), cap: 15, ...RING }, rng(2))

test('one the gardener dealt with is remembered when it goes; an untouched one is forgotten', () => {
  const p = pop()
  const fed = p.add(KINDS.conejo, { x: 40, z: 0 })
  fed.touched = true
  fed.trust = 35
  p.add(KINDS.gallo, { x: 40, z: 5 })
  p.update(500, 0, meadow)
  assert.equal(p.wilds.length, 0)
  assert.deepEqual([...p.memory.keys()], [fed.id])
})

test('back in its ring, it returns at its home as the same individual', () => {
  const p = pop()
  const fed = p.add(KINDS.venado, { x: 40, z: 0 }, { x: 40, z: 0 })
  fed.touched = true
  fed.trust = 60
  const genes = fed.genes
  p.update(500, 0, meadow)
  p.update(0, 0, meadow)
  const back = p.wilds.find((w) => w.id === fed.id)
  assert.ok(back)
  assert.equal(back.trust, 60)
  assert.equal(back.genes, genes)
  assert.equal(back.sex, fed.sex)
  assert.deepEqual([back.x, back.z], [40, 0])
  assert.equal(p.memory.size, 0)
})

test('it waits until its home is in the ring, not under the gardener’s feet', () => {
  const p = pop()
  const fed = p.add(KINDS.conejo, { x: 40, z: 0 }, { x: 40, z: 0 })
  fed.touched = true
  p.update(500, 0, meadow)
  p.update(40, 0, meadow)
  assert.equal(p.wilds.length, 0)
})

test('the oldest are forgotten past MEMORY, and a save brings them back with new ids past theirs', () => {
  const p = pop()
  for (let i = 0; i < MEMORY + 5; i++) {
    const w = p.add(KINDS.conejo, { x: 40, z: i })
    w.touched = true
    p.remember(w)
  }
  assert.equal(p.memory.size, MEMORY)
  assert.ok(!p.memory.has(1))
  const q = pop()
  q.restoreMemory([...p.memory.values()])
  assert.equal(q.memory.size, MEMORY)
  assert.ok(q.add(KINDS.gallo, { x: 0, z: 0 }).id > MEMORY + 5)
})
```

- [ ] **Step 2: Run it and see it fail.** `pnpm test:fauna`. Expected: FAIL, because `MEMORY` is not exported by `population.ts`.

- [ ] **Step 3: Make `wild.ts` the full file** shown in Task 7 Step 10, including `Remembered`, `rememberOf` and `revive`.

- [ ] **Step 4: Replace `population.ts`**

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
    const w = newWild(this.nextId++, kind, at, home, this.r)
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

- [ ] **Step 5: Run the tests and see them pass.** `pnpm test:fauna`. Expected: `ℹ pass 83`, `ℹ fail 0`.

- [ ] **Step 6: Commit**

```bash
git add src/pinata/prototype/fauna/wild.ts src/pinata/prototype/fauna/population.ts src/pinata/prototype/fauna/remember.test.ts
git commit -m "Fauna: piñatas the gardener has fed, scared or hit are remembered when they go (up to 60, oldest forgotten), and come back at their home as the same individual, trust and all, once it's in the ring again; a save's memory gives new ids past theirs

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: Feeding, trust, tame and catch in the simulation

**Files:**
- Modify: `src/pinata/prototype/fauna/sim.ts` (whole file below), `src/pinata/prototype/fauna/FaunaPanel.tsx` (the Holding select becomes a Hand select)
- Test: `src/pinata/prototype/fauna/feeding.test.ts`

**Interfaces:**
- Consumes: `Areas` (Task 5), `Soft` and `separate` (Task 4), `FoodKey` (Task 1), `appeal` (Task 7), the trust rules (Task 7), `Population` with memory (Task 8).
- Produces:
  - `SimOptions.areas?`, `HandItem = FoodKey | 'bat' | null`, `GroundFood { id, food, x, z }`, `Caught { id, kind, sex, genes, x, z }`.
  - `KEEP = { confront: 1.1, food: 1.2, tame: 2, look: 3 }`, `BITE_REACH = 1.5`, `EAT_REACH = 0.6`, `BITE_EVERY = 1.5`, `BITE = 1.2`, `CATCH_REACH = 3`, `GARDENER = { r: 0.3, mass: 3 }`.
  - `FaunaSim`: `hand`, `offering`, `groundFood`, `spend(food) → boolean`, `push { x, z }`, `areas`, `heldFor(kind)`, `groundFor(w, range)`, `feed(w)`, `ate(...)`, `scared(w, cost)`, `witness(w, delta)`, `bump(dt)`, `throwFood(food, x, z) → id`, `clearGround()`, `startle(id)` (now costs `HIT`), `catch(id) → Caught | null`, `setBrain(b)`.
- **Removed:** `FaunaSim.held`. The panel's select moves to `hand` in this task, so the build stays clean.

Behaviour to know:
- A newly placed piñata takes half its area's reputation as trust on its first tick (`fresh`). Tests therefore set `trust` **after** the first tick.
- A tame piñata (trust ≥ 100) is driven by a built-in follow mind instead of the brain: approach while it sees the gardener, wander otherwise, never flee.
- Witnesses are the piñatas of its kind that can see it (within their notice range) at that moment. Decision 52's "one
  that fled tells the others it meets later" is approximated: the fleeing piñata's alarm already spreads the panic,
  but the trust loss reaches only those who saw. Gossip passed on at a later meeting is left for later, and noted in the
  doc's open questions in Task 12.

- [ ] **Step 1: Write the failing test** `src/pinata/prototype/fauna/feeding.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Areas } from '../mundo/areas.ts'
import { KINDS } from './kinds.ts'
import type { Ground } from './population.ts'
import { allRound } from './senses.ts'
import { CATCH_REACH, FaunaSim, KEEP } from './sim.ts'
import { HIT, SCARE, TAME, biteTrust } from './trust.ts'
import { utilityBrain } from './utility.ts'

const meadow: Ground = { walkable: () => true, habitat: () => 'pradera' }
const DT = 1 / 60
const sim = (areas?: Areas) => new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 5, brain: utilityBrain, perception: allRound, areas })
const run = (f: FaunaSim, s: number, at: (t: number) => [number, number] = () => [0, 0]) => {
  for (let t = 0; t < s; t += DT) f.tick(DT, ...at(t))
}
const counting = (f: FaunaSim) => {
  const spent: string[] = []
  f.spend = (food) => (spent.push(food), true)
  return spent
}

test('a bold gallo eats maíz from the hand held out, one bite at a time', () => {
  const f = sim()
  const spent = counting(f)
  const w = f.population.add(KINDS.gallo, { x: 4, z: 0 })
  f.hand = 'maiz'
  f.offering = true
  run(f, 12)
  assert.ok(spent.length >= 2, `${spent.length} bites`)
  assert.ok(spent.every((s) => s === 'maiz'))
  assert.ok(w.trust > 0 && w.touched)
  assert.ok(Math.hypot(w.x, w.z) < 1.6)
})

test('held but not held out, it comes close and waits, and nothing is eaten', () => {
  const f = sim()
  const spent = counting(f)
  const w = f.population.add(KINDS.gallo, { x: 4, z: 0 })
  f.hand = 'maiz'
  run(f, 8)
  assert.equal(spent.length, 0)
  assert.equal(w.trust, 0)
})

test('a timid conejo keeps its distance from the hand until it trusts enough', () => {
  const f = sim()
  const spent = counting(f)
  const w = f.population.add(KINDS.conejo, { x: 6, z: 0 })
  f.hand = 'trebol'
  f.offering = true
  run(f, 10)
  assert.equal(spent.length, 0)
  assert.ok(Math.hypot(w.x, w.z) > KEEP.food + 0.5)
})

test('food it ignores draws nothing from the hand', () => {
  const f = sim()
  const spent = counting(f)
  f.population.add(KINDS.gallo, { x: 3, z: 0 })
  f.hand = 'bellota'
  f.offering = true
  run(f, 8)
  assert.equal(spent.length, 0)
})

test('an empty bag empties the hand', () => {
  const f = sim()
  f.spend = () => false
  const w = f.population.add(KINDS.gallo, { x: 3, z: 0 })
  f.hand = 'maiz'
  f.offering = true
  run(f, 8)
  assert.equal(f.hand, null)
  assert.equal(w.trust, 0)
})

test('thrown food is eaten whole by a piñata that wants it, even a timid one far from the gardener', () => {
  const f = sim()
  const w = f.population.add(KINDS.conejo, { x: 40, z: 0 })
  f.throwFood('trebol', 43, 0)
  f.throwFood('bellota', 41, 1)
  run(f, 10)
  assert.deepEqual(f.groundFood.map((g) => g.food), ['bellota'])
  const gain = biteTrust('conejo', w.genes.temperament, 2, false)
  assert.ok(Math.abs(w.trust - gain) < 1e-9, `${w.trust} vs ${gain}`)
  f.clearGround()
  assert.equal(f.groundFood.length, 0)
})

test('the others of its kind that see it fed take a share, and so does its area', () => {
  const areas = new Areas()
  const f = sim(areas)
  const a = f.population.add(KINDS.conejo, { x: 40, z: 0 })
  const b = f.population.add(KINDS.conejo, { x: 43, z: 2 })
  const gallo = f.population.add(KINDS.gallo, { x: 42, z: -2 })
  run(f, 0.5)
  f.throwFood('trebol', 40.5, 0)
  run(f, 3)
  assert.ok(a.trust > 0)
  assert.ok(b.trust > 0 && b.trust < a.trust)
  assert.equal(gallo.trust, 0)
  assert.ok(areas.get('conejo', 40, 0) > 0)
})

test('scaring costs trust, and a hit costs more', () => {
  const f = sim()
  const w = f.population.add(KINDS.conejo, { x: 8, z: 0 })
  run(f, 0.1)
  w.trust = 40
  run(f, 1.5, (t) => [4.2 * t, 0])
  assert.equal(w.intent, 'flee')
  assert.equal(w.trust, 40 - SCARE)
  f.startle(w.id)
  assert.equal(w.trust, 40 - SCARE - HIT)
})

test('a new piñata starts from half of what its area thinks of the gardener', () => {
  const areas = new Areas()
  areas.add('venado', 30, 30, 60)
  const f = sim(areas)
  const w = f.population.add(KINDS.venado, { x: 30, z: 30 })
  run(f, 0.05)
  assert.equal(w.trust, 30)
})

test('a tame piñata follows the gardener and never flees them', () => {
  const f = sim()
  const w = f.population.add(KINDS.conejo, { x: 8, z: 0 })
  run(f, 0.1)
  w.trust = TAME
  run(f, 5)
  assert.equal(w.intent, 'approach')
  assert.ok(Math.abs(Math.hypot(w.x, w.z) - KEEP.tame) < 0.3, `${Math.hypot(w.x, w.z)}`)
  run(f, 1, (t) => [4.2 * t, 0])
  assert.notEqual(w.intent, 'flee')
})

test('a card catches a tame piñata in reach, and nothing else', () => {
  const f = sim()
  const shy = f.population.add(KINDS.conejo, { x: 2, z: 0 })
  const far = f.population.add(KINDS.venado, { x: 20, z: 0 })
  run(f, 0.05)
  far.trust = TAME
  assert.equal(f.catch(shy.id), null)
  assert.equal(f.catch(far.id), null)
  shy.trust = TAME
  const v = f.version
  const caught = f.catch(shy.id)
  assert.ok(caught && caught.kind === 'conejo' && caught.id === shy.id)
  assert.ok(!f.wilds.includes(shy))
  assert.ok(f.version > v)
  assert.ok(CATCH_REACH >= 2)
})

test('piñatas on top of each other ease apart, and a venado shoves the gardener', () => {
  const f = sim()
  const a = f.population.add(KINDS.conejo, { x: 30, z: 0 })
  const b = f.population.add(KINDS.conejo, { x: 30, z: 0 })
  const v = f.population.add(KINDS.venado, { x: 0.2, z: 0 })
  f.tick(DT, 0, 0)
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0)
  assert.ok(f.push.x < 0, `${f.push.x}`)
  assert.ok(v.x > 0.2)
})
```

- [ ] **Step 2: Run it and see it fail.** `pnpm test:fauna`. Expected: FAIL: `hand`, `offering`, `throwFood` and `catch` don't exist.

- [ ] **Step 3: Replace `sim.ts`**

```ts
// PROTOTYPE — the park's wild piñatas as one simulation, with no three.js or React in it (so node --test runs it): each
// frame the gardener's position comes in, piñatas appear and go round them (the remembered ones back at their homes),
// alarms spread, each piñata senses and thinks a few times a second (its Perception and Brain, both swappable; a tame
// one just follows), eats what it's offered or finds on the ground, and its body moves every frame, bodies easing
// apart where they bump. Fauna.tsx draws it; the page hands it the gardener's bag through `spend`.
import { Areas } from '../mundo/areas.ts'
import { type Soft, separate } from '../mundo/collide.ts'
import type { FoodKey } from '../mundo/items.ts'
import { type Order, stepBody } from './body.ts'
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
}

/** what the gardener has in hand */
export type HandItem = FoodKey | 'bat' | null

/** a food thrown to the ground */
export interface GroundFood {
  id: number
  food: FoodKey
  x: number
  z: number
}

/** a caught piñata, for its card */
export interface Caught {
  id: number
  kind: KindKey
  sex: Sex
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
    this.population = new Population({ kinds: o.kinds, cap: o.cap, ...RING }, this.r)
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
          if (w.noticed) this.scared(w, SCARE)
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

  /** eats what's in reach: the food on the ground it's after, or a bite from the gardener's hand */
  feed(w: Wild) {
    if (w.intent !== 'approach') return
    const g = this.gardener
    const { food } = this.groundFor(w, 1e9)
    if (food && Math.hypot(food.x - w.x, food.z - w.z) < EAT_REACH) {
      this.groundFood = this.groundFood.filter((f) => f !== food)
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

  /** a bite eaten: its trust grows, and so does that of the others of its kind who saw, and its area's reputation */
  ate(w: Wild, food: FoodKey, fromHand: boolean) {
    const a = appeal(w.kind, food)
    if (!a) return
    const gain = biteTrust(w.kind, w.genes.temperament, a, fromHand)
    w.trust = clampTrust(w.trust + gain)
    w.touched = true
    w.eating = BITE
    this.witness(w, gain * WITNESS)
    this.areas.add(w.kind, w.home.x, w.home.z, gain)
  }

  /** the gardener frightened or hurt it: it loses `cost` trust, its kind round it see it, its area remembers */
  scared(w: Wild, cost: number) {
    w.trust = clampTrust(w.trust - cost)
    w.touched = true
    this.witness(w, -cost * WITNESS)
    this.areas.add(w.kind, w.home.x, w.home.z, -cost)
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
      if (food && pull >= hand) return order(food, 0.3)
      if (w.trust >= TAME) return order(g, KEEP.tame)
      const takes = this.heldFor(w.kind) === 'food' && w.trust >= handTrust(w.genes.temperament)
      return order(g, takes ? KEEP.food : KEEP.look)
    }
    // it reacts to the gardener once it has noticed them or been hurt; to the alarm's source otherwise
    const from = w.noticed || w.sinceHurt < 10 || !w.scare ? { x: g.x, z: g.z } : w.scare
    return order(from, w.intent === 'confront' ? KEEP.confront : KEEP.look)
  }

  /** a food thrown to (x, z); its id */
  throwFood(food: FoodKey, x: number, z: number): number {
    const id = this.nextFood++
    this.groundFood.push({ id, food, x, z })
    return id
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
    return { id: w.id, kind: w.kind, sex: w.sex, genes: w.genes, x: w.x, z: w.z }
  }

  /** a different brain for every piñata, from their next thought (straight away) */
  setBrain(b: Brain) {
    this.brain = b
    for (const w of this.population.wilds) w.nextThink = this.now
  }
}
```

- [ ] **Step 4: Keep the panel building.** In `src/pinata/prototype/fauna/FaunaPanel.tsx`:
  - Remove `import type { Held } from './senses.ts'` and the line `const HELD: Held[] = ['nothing', 'food', 'bat']`.
  - Change `import type { FaunaSim } from './sim.ts'` to `import type { FaunaSim, HandItem } from './sim.ts'`.
  - Add `import { FOODS } from '../mundo/items'` after the `react` import.
  - Replace the whole `<label>Holding …</label>` block with:

```tsx
            <label>
              Hand{' '}
              <select value={sim.hand ?? ''} onChange={(e) => { sim.hand = (e.target.value || null) as HandItem; redraw((n) => n + 1) }}>
                <option value="">nothing</option>
                {FOODS.map((f) => (
                  <option key={f}>{f}</option>
                ))}
                <option value="bat">bat</option>
              </select>
            </label>
            <label>
              <input type="checkbox" checked={sim.offering} onChange={(e) => { sim.offering = e.target.checked; redraw((n) => n + 1) }} /> Hold out
            </label>
```

(Task 12 replaces the panel whole; this only keeps it compiling in between.)

- [ ] **Step 5: Run the tests and type-check.** `pnpm test:fauna`. Expected: `ℹ pass 95`, `ℹ fail 0`. Then run `node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep fauna/`. Expected: no output.

- [ ] **Step 6: Commit**

```bash
git add src/pinata/prototype/fauna/sim.ts src/pinata/prototype/fauna/feeding.test.ts src/pinata/prototype/fauna/FaunaPanel.tsx
git commit -m "Fauna: feeding in the simulation — a bite every 1.5 s from the hand held out (the timid only past their hand trust), thrown food eaten whole wherever it lies, food a kind ignores draws nothing, an empty bag empties the hand; witnesses of its kind take a quarter, its area the same; scaring costs 5, a hit 30; a new piñata starts from half its area's reputation; tame at 100 it follows at 2 m and never flees; a card catches it within 3 m; bodies bump softly and a venado shoves the gardener

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: The Lotería deck

**Files:**
- Create: `src/pinata/prototype/fauna/deck.ts`
- Test: `src/pinata/prototype/fauna/deck.test.ts`

**Interfaces:**
- Consumes: `Bag`, `takeItem`, `newBag` (Task 1); `FaunaSim.catch`, `Caught` (Task 9).
- Produces: `Card { id, kind, sex, genes, number, name, caught { day, x, z } }`, `LOTERIA = { conejo: 55, gallo: 56, venado: 57 }`, `cardName(kind, sex)`, `makeCard(caught, day)`, `CatchResult`, `tryCatch(sim, bag, deck, id, day)`, `normalizeGenes(raw)`, `normalizeDeck(raw)`.

- [ ] **Step 1: Write the failing test** `src/pinata/prototype/fauna/deck.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { newBag } from '../mundo/items.ts'
import { type Card, LOTERIA, cardName, normalizeDeck, tryCatch } from './deck.ts'
import { KINDS } from './kinds.ts'
import type { Ground } from './population.ts'
import { allRound } from './senses.ts'
import { FaunaSim } from './sim.ts'
import { TAME } from './trust.ts'
import { utilityBrain } from './utility.ts'

const meadow: Ground = { walkable: () => true, habitat: () => null }
const sim = () => new FaunaSim({ ground: meadow, kinds: Object.values(KINDS), cap: 0, seed: 1, brain: utilityBrain, perception: allRound })

test('each kind has its Lotería number, clear of the traditional 1–54, and a name by sex', () => {
  assert.ok(Object.values(LOTERIA).every((n) => n > 54))
  assert.equal(new Set(Object.values(LOTERIA)).size, 3)
  assert.equal(cardName('venado', 'hembra'), 'La Cierva')
  assert.equal(cardName('conejo', 'macho'), 'El Conejo')
})

test('a tame piñata in reach becomes a card, taking a blank one from the bag', () => {
  const f = sim()
  const w = f.population.add(KINDS.venado, { x: 1, z: 0 })
  f.tick(1 / 60, 0, 0)
  w.trust = TAME
  const bag = newBag()
  const deck: Card[] = []
  const r = tryCatch(f, bag, deck, w.id, 7)
  assert.ok(r.ok)
  assert.equal(bag.carta, 4)
  assert.equal(deck.length, 1)
  assert.equal(deck[0]!.number, LOTERIA.venado)
  assert.equal(deck[0]!.caught.day, 7)
  assert.equal(deck[0]!.genes, w.genes)
})

test('no card, or a piñata not ready, catches nothing and spends nothing', () => {
  const f = sim()
  const w = f.population.add(KINDS.conejo, { x: 1, z: 0 })
  f.tick(1 / 60, 0, 0)
  const bag = newBag()
  const deck: Card[] = []
  assert.deepEqual(tryCatch(f, bag, deck, w.id, 0), { ok: false, why: 'not-ready' })
  assert.equal(bag.carta, 5)
  w.trust = TAME
  bag.carta = 0
  assert.deepEqual(tryCatch(f, bag, deck, w.id, 0), { ok: false, why: 'no-card' })
  assert.ok(f.wilds.includes(w))
})

test('a saved deck is cleaned: unknown kinds and broken genes dropped, numbers and names from the kind', () => {
  const genes = KINDS.gallo.base
  const deck = normalizeDeck([
    { id: 3, kind: 'gallo', sex: 'macho', genes, number: 1, name: 'x', caught: { day: 2, x: 1, z: 2 } },
    { id: 4, kind: 'dragon', sex: 'macho', genes },
    { id: 5, kind: 'gallo', sex: 'macho', genes: { temperament: {}, body: {} } },
  ])
  assert.equal(deck.length, 1)
  assert.equal(deck[0]!.number, LOTERIA.gallo)
  assert.equal(deck[0]!.name, 'El Gallo')
  assert.deepEqual(normalizeDeck('nope'), [])
})
```

- [ ] **Step 2: Run it and see it fail.** `pnpm test:fauna`. Expected: FAIL, `ERR_MODULE_NOT_FOUND` for `./deck.ts`.

- [ ] **Step 3: Write `src/pinata/prototype/fauna/deck.ts`**

```ts
// PROTOTYPE — the Lotería deck (docs/pinata-logic-and-behaviour.md, decisions 11, 37 and 50): a caught piñata becomes a
// card with its kind's number (clear of the traditional deck's 1–54), its name in Spanish by sex, and that individual's
// genes and where and when it was caught. Catching takes a blank card from the bag.
import { type Bag, takeItem } from '../mundo/items.ts'
import { KINDS, type KindKey, type Sex } from './kinds.ts'
import type { Caught, FaunaSim } from './sim.ts'
import { BODY, type Genes, TEMPERAMENT } from './stats.ts'

export interface Card {
  id: number
  kind: KindKey
  sex: Sex
  genes: Genes
  number: number
  name: string
  caught: { day: number; x: number; z: number }
}

/** each kind's Lotería number */
export const LOTERIA: Record<KindKey, number> = { conejo: 55, gallo: 56, venado: 57 }

const NAMES: Record<KindKey, Record<Sex, string>> = {
  conejo: { macho: 'El Conejo', hembra: 'La Coneja' },
  gallo: { macho: 'El Gallo', hembra: 'La Gallina' },
  venado: { macho: 'El Venado', hembra: 'La Cierva' },
}

export const cardName = (kind: KindKey, sex: Sex) => NAMES[kind][sex]

export function makeCard(c: Caught, day: number): Card {
  return { id: c.id, kind: c.kind, sex: c.sex, genes: c.genes, number: LOTERIA[c.kind], name: cardName(c.kind, c.sex), caught: { day, x: c.x, z: c.z } }
}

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
    if (!c || typeof c !== 'object' || !(c.kind in KINDS) || (c.sex !== 'macho' && c.sex !== 'hembra') || !num(c.id)) continue
    const genes = normalizeGenes(c.genes)
    if (!genes) continue
    const caught = c.caught && num(c.caught.day) && num(c.caught.x) && num(c.caught.z) ? { day: c.caught.day, x: c.caught.x, z: c.caught.z } : { day: 0, x: 0, z: 0 }
    out.push({ id: c.id, kind: c.kind, sex: c.sex, genes, number: LOTERIA[c.kind as KindKey], name: cardName(c.kind, c.sex), caught })
  }
  return out
}
```

- [ ] **Step 4: Run the tests and see them pass.** `pnpm test:fauna`. Expected: `ℹ pass 99`, `ℹ fail 0`.

- [ ] **Step 5: Commit**

```bash
git add src/pinata/prototype/fauna/deck.ts src/pinata/prototype/fauna/deck.test.ts
git commit -m "Fauna: the Lotería deck — a caught piñata becomes a card with its kind's number (55 El Conejo, 56 El Gallo, 57 El Venado, clear of the traditional 1–54), its name by sex (La Cierva, La Coneja…), its genes and where and when; catching spends a blank card only when it works; a saved deck is cleaned

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 11: The saved game

**Files:**
- Create: `src/pinata/prototype/mundo/partida.ts`
- Test: `src/pinata/prototype/mundo/partida.test.ts`

**Interfaces:**
- Consumes: everything above.
- Produces: `SAVE_VERSION = 1`, `KEYS` (`meta`, `bag`, `deck`, `areas`, `pickups`, `remembered`), `Meta { version, day, hours }`, `START_HOURS = 8`, `normalizeRemembered(raw)`, `class Partida { bag; deck; areas; day; hours; remembered; pickups; load(store); save(saver, { hours, pickups, sim }); newDay(day, pickups, sim); reset(store) }`.

- [ ] **Step 1: Write the failing test** `src/pinata/prototype/mundo/partida.test.ts`:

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
import { KEYS, Partida, SAVE_VERSION, START_HOURS } from './partida.ts'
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
  p.save(saver, { hours: 14.5, pickups: pk, sim })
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
  await store.set('bag', p.bag)
  await p.reset(store)
  assert.equal(store.data.size, 0)
  assert.deepEqual(p.bag, newBag())
})
```

- [ ] **Step 2: Run it and see it fail.** `pnpm test:fauna`. Expected: FAIL, `ERR_MODULE_NOT_FOUND` for `./partida.ts`.

- [ ] **Step 3: Write `src/pinata/prototype/mundo/partida.ts`**

```ts
// PROTOTYPE — the game being played (docs/pinata-logic-and-behaviour.md, decisions 36–45): the gardener's bag, the deck
// of caught piñatas, what each area thinks of them, the remembered piñatas, the day, and today's pickups — loaded from
// the Store when the park opens and handed to the Saver as they change. A new day fades the areas, puts the pickups
// back and clears the food left on the ground.
import { type Card, normalizeDeck, normalizeGenes } from '../fauna/deck.ts'
import { KINDS } from '../fauna/kinds.ts'
import type { FaunaSim } from '../fauna/sim.ts'
import type { Remembered } from '../fauna/wild.ts'
import { Areas } from './areas.ts'
import { type Bag, newBag, normalizeBag } from './items.ts'
import type { Pickups } from './pickups.ts'
import type { Saver, Store } from './store.ts'

/** bumped when the save's shape changes; an older save starts a new game */
export const SAVE_VERSION = 1
export const KEYS = ['meta', 'bag', 'deck', 'areas', 'pickups', 'remembered'] as const

export interface Meta {
  version: number
  day: number
  hours: number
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
  }

  /** hands every part to the saver (written with its next batch) */
  save(saver: Saver, now: { hours: number; pickups: Pickups; sim: FaunaSim | null }) {
    saver.put('meta', { version: SAVE_VERSION, day: this.day, hours: now.hours } satisfies Meta)
    saver.put('bag', this.bag)
    saver.put('deck', this.deck)
    saver.put('areas', this.areas.toJSON())
    saver.put('pickups', now.pickups.toJSON())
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
  }
}
```

- [ ] **Step 4: Run the tests and type-check.** `pnpm test:fauna`. Expected: `ℹ pass 104`, `ℹ fail 0`. Then run `node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep -E "mundo/|fauna/|cielo/"`. Expected: no output.

- [ ] **Step 5: Commit**

```bash
git add src/pinata/prototype/mundo/partida.ts src/pinata/prototype/mundo/partida.test.ts
git commit -m "Mundo: the saved game — the bag, the deck, the areas, the remembered piñatas, the day and today's pickups, loaded from the store (an older save starts anew) and handed to the saver; a new day fades the areas, puts the pickups back and clears the food on the ground; reset starts again

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 12: In the park

**Files:**
- Create: `src/pinata/prototype/parque/trunks.ts`, `src/pinata/prototype/parque/faunaGame.tsx`
- Modify (whole files below): `src/pinata/prototype/fauna/Fauna.tsx`, `src/pinata/prototype/fauna/FaunaPanel.tsx`, `src/pinata/prototype/fauna/Fauna.module.css` (and its generated `.d.ts`)
- Modify: `src/pinata/prototype/parque/Park.tsx` (the edits in Step 5)
- Modify: `docs/pinata-logic-and-behaviour.md`, `docs/game-vision.md`

**Interfaces:**
- Consumes: everything above. From the park:
  - `ParkData.trees` and `ParkData.map` (a `Rect`).
  - `GroundMap`: `contains`, and `sample(0 paving | 2 tree shade | 3 water)`.
  - The gardener's `World` and `GardenerState`, `usePresetPlot()`, `DayClock`.
  - `girthOf` (`parque/treePlace.ts`), `HEIGHT` (`arboles/types.ts`).
- Produces:
  - `TRUNK`, `GARDENER_R = 0.3`, `trunksOf(park)`.
  - `SAVE_DB = 'pinata-partida'`, `FaunaGame { sim, partida, pickups, saver, store }`, `useFaunaGame({ enabled, brain, park, ground, world, plot, clock })`, `FaunaGameLoop({ game, clock })`.
  - `Fauna` gains the props `walkable` and `pickups`.
  - `FaunaPanel` takes `game: PanelGame { partida, pickups, store, clock, gardener }`.

What this wires:
- **Trunks for everyone:** the gardener's `world.walkable` gains the trunks, so trees are solid for the gardener even with `?fauna` off (decision 47), and the piñatas walk on that same `world`.
- **Game start:** with `?fauna=1` the save loads first. Then the simulation is built with the save's areas and memory, the pickups are laid out, and the clock is set to the saved day and hour and started (a 24-minute day).
- **Every frame:** the game goes to the saver, which writes every 3 s and again when the page is hidden, and a new day begins when the clock passes midnight.
- **Stand-ins until part 2a-2's real controls:** the panel gains Hand, Hold out (R), Throw ahead (G), Pick up (E), Shake tree, Next day and Reset save, plus the bag and the deck, a trust bar and a Catch button on the selected piñata.
- **Markers:** labels show trust (♥) while you hold food, and 💞 when tame. The pickups and thrown food near you are marked with their icons until 2a-2 draws them in paper.

- [ ] **Step 1: Write `src/pinata/prototype/parque/trunks.ts`**

```ts
// PROTOTYPE — the park's trees as solid trunks (docs/pinata-logic-and-behaviour.md, decisions 47 and 48): a circle a
// tree at its trunk's foot, from its kind's trunk at the garden tree's size, widened as the tree is (treePlace.ts's
// girthOf). The gardener and the piñatas slide round them.
import { HEIGHT } from '../arboles/types'
import { type Circle, Trunks } from '../mundo/collide'
import { TREE_KINDS, type ParkData, type TreeKind } from './data/types'
import { girthOf } from './treePlace'

/** each kind's trunk radius at the garden tree's size (m): a touch inside the drawn bark, so you brush it */
export const TRUNK: Record<TreeKind, number> = { sabino: 0.45, encino: 0.3, anacahuita: 0.18, paloVerde: 0.15 }
/** the gardener's radius against a trunk (m) */
export const GARDENER_R = 0.3

export function trunksOf(park: ParkData): Trunks {
  const circles: Circle[] = []
  for (let t = 0; t < park.trees.length / 4; t++) {
    const kind = TREE_KINDS[park.trees[t * 4 + 2]!]
    if (!kind) continue
    const size = park.trees[t * 4 + 3]! / HEIGHT[kind]
    circles.push({ x: park.trees[t * 4]!, z: park.trees[t * 4 + 1]!, r: TRUNK[kind] * girthOf(kind, size) })
  }
  return new Trunks(circles)
}
```

- [ ] **Step 2: Write `src/pinata/prototype/parque/faunaGame.tsx`**

```tsx
// PROTOTYPE — the wild piñatas' game in the park (?fauna=1; docs/pinata-logic-and-behaviour.md, part 2): the save loaded
// from IndexedDB before the piñatas appear, the simulation (sim.ts) built on the park's ground with the save's areas and
// remembered piñatas, the pickups lying about the park, and the day clock running. <FaunaGameLoop> hands the game to the
// Saver every frame (written every few seconds) and starts a new day when the clock passes midnight.
import { useEffect, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import type { DayClock } from '../cielo/clock'
import { type BrainKey } from '../fauna/brain'
import { BRAINS } from '../fauna/brains'
import { type Habitat, KINDS } from '../fauna/kinds'
import { allRound } from '../fauna/senses'
import { FaunaSim } from '../fauna/sim'
import type { World as GardenerWorld } from '../jardin/gardener'
import { isPhone } from '../jardin/quality'
import { PLOT, WATER, inPlot } from '../jardin/terrain'
import { takeItem } from '../mundo/items'
import { Partida } from '../mundo/partida'
import { Pickups } from '../mundo/pickups'
import { Saver, type Store, browserStore } from '../mundo/store'
import type { ParkData } from './data/types'
import type { GroundMap } from './groundMap'
import type { usePresetPlot } from './plot'

/** the save's IndexedDB database */
export const SAVE_DB = 'pinata-partida'

export interface FaunaGame {
  sim: FaunaSim
  partida: Partida
  pickups: Pickups
  saver: Saver
  store: Store
}

const inField = (x: number, z: number) => Math.abs(x) < PLOT / 2 + 1 && Math.abs(z) < PLOT / 2 + 1

/** loads the save and builds the game once `enabled`; null until then (and when off) */
export function useFaunaGame(o: { enabled: boolean; brain: BrainKey; park: ParkData; ground: GroundMap; world: GardenerWorld; plot: ReturnType<typeof usePresetPlot>; clock: DayClock }): FaunaGame | null {
  const { enabled, brain, park, ground, world, plot, clock } = o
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
    const walkable = (x: number, z: number) => world.walkable(x, z) && !plot.blocked(x, z) && !(inPlot(x, z) && plot.field.at(x, z) < WATER + 0.05)
    void partida.load(store).then(() => {
      if (!alive) return
      const sim = new FaunaSim({ ground: { walkable, habitat }, kinds: Object.values(KINDS), cap: isPhone() ? 12 : 15, seed: 1, brain: BRAINS[brain], perception: allRound, areas: partida.areas })
      sim.population.restoreMemory(partida.remembered)
      sim.spend = (food) => takeItem(partida.bag, food)
      const pickups = new Pickups(
        { trees: park.trees, bounds: park.map, lawn: (x, z) => habitat(x, z) === 'pradera' && walkable(x, z), open: (x, z) => walkable(x, z) && !inField(x, z) && ground.sample(0, x, z) < 0.5 && ground.sample(3, x, z) < 0.5 },
        partida.day,
      )
      pickups.restore(partida.pickups)
      clock.set(partida.hours)
      clock.day = partida.day
      clock.run()
      setGame({ sim, partida, pickups, saver, store })
    })
    const flush = () => void saver.flush()
    addEventListener('pagehide', flush)
    return () => {
      alive = false
      removeEventListener('pagehide', flush)
      clock.run(0)
      flush()
      setGame(null)
    }
  }, [enabled, brain, park, ground, world, plot, clock])
  return game
}

/** every frame: the game handed to the saver, and a new day when the clock has passed midnight */
export function FaunaGameLoop({ game, clock }: { game: FaunaGame; clock: DayClock }) {
  useFrame((_, dt) => {
    const { partida, pickups, sim, saver } = game
    if (clock.day > partida.day) partida.newDay(clock.day, pickups, sim)
    partida.save(saver, { hours: clock.hours, pickups, sim })
    void saver.tick(Math.min(dt, 0.1))?.catch((e) => console.warn('save failed', e))
  })
  return null
}
```

- [ ] **Step 3: Replace `fauna/Fauna.tsx`**

```tsx
// PROTOTYPE — the park's wild piñatas drawn (docs/pinata-logic-and-behaviour.md): the simulation (sim.ts) runs in
// useFrame on the gardener's position, and the gardener is moved by what the piñatas shove; each piñata is its kind's
// model (models.tsx) set on the ground where its body is, playing its body state's clip. Tapping one selects it for the
// debug panel (FaunaPanel.tsx); a label over each shows what it's doing, and its trust while you hold food or it's
// selected. Food on the ground and the pickups near you are marked with their icons until they're drawn in paper.
import { useMemo, useRef, useState } from 'react'
import { type ThreeEvent, useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { ITEM_INFO, isFood } from '../mundo/items'
import type { Pickups } from '../mundo/pickups'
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

/** the pickups marked round the gardener: within MARK m, at most MARKS of them */
const MARK = 25
const MARKS = 40

export const INTENT_ICON: Record<Intent, string> = { wander: '🚶', graze: '🌿', watch: '👀', approach: '💗', flee: '💨', confront: '💢' }

export function Fauna({
  sim,
  gardener,
  ground,
  walkable,
  pickups,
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
  pickups: Pickups | null
  selected: number | null
  onSelect: (id: number) => void
  labels: boolean
}) {
  const [, setVersion] = useState(0)
  const [marks, setMarks] = useState<{ id: string; icon: string; x: number; z: number }[]>([])
  const since = useRef(0)
  useFrame((_, raw) => {
    const v = sim.version
    const dt = Math.min(raw, 0.1)
    sim.tick(dt, gardener.pos.x, gardener.pos.z)
    const p = gardener.pos
    if ((sim.push.x || sim.push.z) && walkable(p.x + sim.push.x, p.z + sim.push.z)) p.set(p.x + sim.push.x, p.y, p.z + sim.push.z)
    if (sim.version !== v) setVersion(sim.version)
    // the markers, four times a second
    if ((since.current += dt) < 0.25) return
    since.current = 0
    const lying = pickups ? pickups.near(p.x, p.z, MARK).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z)).slice(0, MARKS) : []
    const next = [...lying.map((q) => ({ id: q.id, icon: ITEM_INFO[q.item].icon, x: q.x, z: q.z })), ...sim.groundFood.map((f) => ({ id: `g${f.id}`, icon: ITEM_INFO[f.food].icon, x: f.x, z: f.z }))]
    setMarks((m) => (m.length === next.length && m.every((q, i) => q.id === next[i]!.id) ? m : next))
  })
  return (
    <group userData={{ perf: 'fauna' }}>
      {sim.wilds.map((w) => (
        <WildView key={w.id} wild={w} sim={sim} ground={ground} selected={w.id === selected} onSelect={onSelect} label={labels} />
      ))}
      {marks.map((m) => (
        <Html key={m.id} position={[m.x, ground(m.x, m.z) + 0.15, m.z]} center style={{ pointerEvents: 'none' }} zIndexRange={[4, 0]}>
          <span className={s.mark}>{m.icon}</span>
        </Html>
      ))}
    </group>
  )
}

function WildView({ wild, sim, ground, selected, onSelect, label }: { wild: Wild; sim: FaunaSim; ground: (x: number, z: number) => number; selected: boolean; onSelect: (id: number) => void; label: boolean }) {
  const kind = KINDS[wild.kind]
  const group = useRef<THREE.Group>(null)
  const tag = useRef<HTMLSpanElement>(null)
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
    if (tag.current) tag.current.style.display = seen ? '' : 'none'
    if (!seen) return
    g.rotation.y = wild.yaw
    anim.clip = kind.clips[wild.state]
    anim.speed = wild.state === 'run' ? kind.runClipSpeed : 1
    // its trust shows while you hold food or it's selected; a tame one says so
    const hand = sim.hand
    const trust = wild.trust >= TAME ? ' · 💞 tame' : (selected || (hand && hand !== 'bat' && isFood(hand))) && wild.trust > 0 ? ` · ♥ ${Math.round(wild.trust)}` : ''
    const text = `${INTENT_ICON[wild.intent]} ${wild.intent}${trust}`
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
      {(label || selected) && (
        <Html position={[0, kind.labelAt, 0]} center style={{ pointerEvents: 'none' }} zIndexRange={[5, 0]}>
          <span ref={tag} className={selected ? s.tagOn : s.tag} />
        </Html>
      )}
    </group>
  )
}
```

and `fauna/FaunaPanel.tsx`:

```tsx
// PROTOTYPE — the wild piñatas' debug panel, top right (docs/pinata-logic-and-behaviour.md, decision 1 and part 2): the
// brain in use (switched live); what the gardener holds, holding it out, throwing it, picking up and shaking a tree
// (stand-ins for the real controls to come); the bag, the deck and the day; the piñatas near you, and for the one
// selected its genes, trust, what it senses, each intent's score, and the log of its changes of mind. Redrawn four
// times a second from the simulation.
import { useEffect, useState } from 'react'
import type { DayClock } from '../cielo/clock'
import { FOODS, ITEMS, ITEM_INFO, addItem, takeItem } from '../mundo/items'
import type { Partida } from '../mundo/partida'
import { type Pickups, TREE_FOOD, TREE_KINDS } from '../mundo/pickups'
import type { Store } from '../mundo/store'
import { type BrainKey, INTENTS } from './brain.ts'
import { BRAINS } from './brains.ts'
import { tryCatch } from './deck.ts'
import { INTENT_ICON } from './Fauna'
import { KINDS } from './kinds.ts'
import type { FaunaSim, HandItem } from './sim.ts'
import { BODY, TEMPERAMENT } from './stats.ts'
import { TAME, handTrust } from './trust.ts'
import type { Wild } from './wild.ts'
import s from './Fauna.module.css'

/** how far ahead a throw lands, how far a pick-up reaches, how close a tree must be to shake (m) */
const THROW = 4
const PICK = 2
const SHAKE_REACH = 3

export interface PanelGame {
  partida: Partida
  pickups: Pickups
  store: Store
  clock: DayClock
  gardener: { pos: { x: number; z: number }; yaw: number }
}

const hhmm = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`

export function FaunaPanel({ sim, game, selected, onSelect, labels, onLabels }: { sim: FaunaSim; game: PanelGame; selected: number | null; onSelect: (id: number | null) => void; labels: boolean; onLabels: (on: boolean) => void }) {
  const [, redraw] = useState(0)
  const again = () => redraw((n) => n + 1)
  useEffect(() => {
    const id = setInterval(again, 250)
    return () => clearInterval(id)
  }, [])
  const [open, setOpen] = useState(true)
  const [said, say] = useState('')
  const { partida, pickups, clock, gardener } = game
  const bag = partida.bag
  const g = sim.gardener
  const w = sim.wilds.find((x) => x.id === selected) ?? null
  const hand = sim.hand

  const throwIt = () => {
    if (!hand || hand === 'bat') return say('Nothing to throw: hold a food')
    if (!takeItem(bag, hand)) return say(`No ${ITEM_INFO[hand].name} left`)
    sim.throwFood(hand, gardener.pos.x + Math.cos(gardener.yaw) * THROW, gardener.pos.z - Math.sin(gardener.yaw) * THROW)
    say(`Threw ${ITEM_INFO[hand].icon}`)
  }
  const pickUp = () => {
    const got: string[] = []
    for (const p of pickups.near(gardener.pos.x, gardener.pos.z, PICK)) {
      if (!addItem(bag, p.item)) continue
      pickups.take(p.id)
      got.push(ITEM_INFO[p.item].icon)
    }
    say(got.length ? `Picked up ${got.join(' ')}` : `Nothing within ${PICK} m`)
  }
  const shake = () => {
    const trees = pickups.world.trees
    let best = -1
    let bestD = SHAKE_REACH
    for (let t = 0; t < trees.length / 4; t++) {
      if (!TREE_FOOD[TREE_KINDS[trees[t * 4 + 2]!] ?? 'sabino']) continue
      const d = Math.hypot(trees[t * 4]! - gardener.pos.x, trees[t * 4 + 1]! - gardener.pos.z)
      if (d < bestD) {
        bestD = d
        best = t
      }
    }
    if (best < 0) return say(`No encino or palo verde within ${SHAKE_REACH} m`)
    const drops = pickups.shake(best)
    say(drops.length ? `Shook down ${drops.map((d) => ITEM_INFO[d.item].icon).join(' ')}` : 'Already shaken today')
  }
  const nextDay = () => {
    clock.set(6)
    clock.day += 1
  }
  const reset = async () => {
    await partida.reset(game.store)
    location.reload()
  }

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
              <select value={sim.brain.key} onChange={(e) => { sim.setBrain(BRAINS[e.target.value as BrainKey]); again() }}>
                {Object.keys(BRAINS).map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label>
              Hand{' '}
              <select value={hand ?? ''} onChange={(e) => { sim.hand = (e.target.value || null) as HandItem; again() }}>
                <option value="">nothing</option>
                {FOODS.map((f) => (
                  <option key={f} value={f}>
                    {ITEM_INFO[f].icon} {ITEM_INFO[f].name} ×{bag[f]}
                  </option>
                ))}
                <option value="bat">bat</option>
              </select>
            </label>
            <label>
              <input type="checkbox" checked={sim.offering} onChange={(e) => { sim.offering = e.target.checked; again() }} /> Hold out (R)
            </label>
            <label>
              <input type="checkbox" checked={labels} onChange={(e) => onLabels(e.target.checked)} /> Labels
            </label>
          </div>
          <div className={s.controls}>
            <button type="button" onClick={throwIt}>Throw ahead (G)</button>
            <button type="button" onClick={pickUp}>Pick up (E)</button>
            <button type="button" onClick={shake}>Shake tree</button>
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
          {said && <p className={s.mono}>{said}</p>}
          <ul className={s.list}>
            {sim.wilds.map((x) => (
              <li key={x.id}>
                <button type="button" className={x.id === selected ? s.on : undefined} onClick={() => onSelect(x.id === selected ? null : x.id)}>
                  {KINDS[x.kind].icon} #{x.id} {INTENT_ICON[x.intent]} {x.intent} · {Math.hypot(x.x - g.x, x.z - g.z).toFixed(0)} m{x.trust > 0 ? ` · ♥${Math.round(x.trust)}` : ''}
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
        {kind.icon} {kind.name} #{w.id} · {w.sex} · {kind.type}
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

- [ ] **Step 4: Add the marker style** at the end of `fauna/Fauna.module.css`:

```css
.mark {
  font-size: 16px;
  filter: drop-shadow(0 1px 1px rgb(0 0 0 / 0.5));
  pointer-events: none;
}
```

Then run `node scripts/css-types.mjs`. Stage only `fauna/Fauna.module.css.d.ts` from what it regenerates.

- [ ] **Step 5: Wire the park.** Make these edits in `src/pinata/prototype/parque/Park.tsx`, which also holds another session's uncommitted hunks; leave those alone.

  1. Remove the imports `import { BRAINS } from '../fauna/brains'`, `import { type Habitat, KINDS } from '../fauna/kinds'`, `import { allRound } from '../fauna/senses'` and `import { FaunaSim } from '../fauna/sim'`. Keep `import type { BrainKey } from '../fauna/brain'`.
  2. Add `import { FaunaGameLoop, useFaunaGame } from './faunaGame'` just before `import { FlyCam } from './fly'`, and `import { GARDENER_R, trunksOf } from './trunks'` just after `import { bakeSwatches, bakeLog } from './swatches'`.
  3. Replace the `world` memo (the line starting `const world = useMemo<GardenerWorld>(() => ({ ground: height, walkable: (x, z) => ground.walkable(x, z) && !zones.some(...)`, and its comment line above) with:

```tsx
  // (a landmark's zone is a wall until its walker is ready; the trees' trunks are solid)
  const trunks = useMemo(() => trunksOf(park), [park])
  const world = useMemo<GardenerWorld>(
    () => ({ ground: height, walkable: (x, z) => ground.walkable(x, z) && !zones.some((z0) => z0.blocks(x, z)) && !trunks.blocked(x, z, GARDENER_R) }),
    [height, ground, zones, trunks],
  )
```

  4. Delete the whole `sim` block. It starts at the comment `// the wild piñatas: they walk where the gardener walks, …` and ends at `}, [fauna, brain, ground, world, plot])`, just before `const [picked, setPicked] = …`. Keep `picked` and `labels`.
  5. Right after `const clock = useDayClock(time)` add:

```tsx
  // the wild piñatas' game (?fauna=1): the save, the simulation, the pickups, the running day
  const game = useFaunaGame({ enabled: fauna, brain, park, ground, world, plot, clock })
```

  6. Replace `{sim && <Fauna sim={sim} gardener={gardener} ground={groundAt} selected={picked} onSelect={setPicked} labels={labels} />}` with:

```tsx
        {game && <Fauna sim={game.sim} gardener={gardener} ground={groundAt} walkable={(x, z) => world.walkable(x, z) && !plot.blocked(x, z)} pickups={game.pickups} selected={picked} onSelect={setPicked} labels={labels} />}
        {game && <FaunaGameLoop game={game} clock={clock} />}
```

  7. Replace `{sim && !bench && <FaunaPanel sim={sim} selected={picked} onSelect={setPicked} labels={labels} onLabels={setLabels} />}` with:

```tsx
      {game && !bench && <FaunaPanel sim={game.sim} game={{ partida: game.partida, pickups: game.pickups, store: game.store, clock, gardener }} selected={picked} onSelect={setPicked} labels={labels} onLabels={setLabels} />}
```

- [ ] **Step 6: Type-check and test.** `node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep -E "fauna/|mundo/|cielo/|parque/(Park|trunks|faunaGame)"`. Expected: no output. `pnpm test:fauna`. Expected: `ℹ pass 104`, `ℹ fail 0`.

- [ ] **Step 7: See it in the park.** Start a dev server with `preview_start` (`dev`, port 3003, or `dev-3005` if another session holds 3003). **The Browser pane must be showing:** a hidden pane renders no frames. Open `http://localhost:3005/prototype/parque?fauna=1` and check each of these:
  - No errors from `fauna/`, `mundo/` or `parque/faunaGame` in the console.
  - The panel shows "Bag 🃏5 · deck 0" and "Day 0 · 08:00", and the clock advances about an hour a real minute.
  - Pickup icons lie under encinos and palo verdes, and 🍀 on the lawns.
  - Walk to one and press "Pick up (E)": the bag counts go up. "Shake tree" by an encino drops 🌰.
  - Walk into a tree trunk: the gardener slides round it.
  - Choose Hand = maíz and tick Hold out by a gallo: it comes to about 1.2 m, eats a bite every ~1.5 s, maíz goes down, and ♥ rises in its label and the panel's trust bar.
  - "Throw ahead (G)" with trébol near conejos: one runs to it and eats it.
  - Feed one until 💞 tame: it follows you at about 2 m. "Catch (🃏)" turns it into a card in the deck, and 🃏 goes down by 1.
  - Reload the page: the bag, the deck, the day and the piñatas you fed are still there, because the save loaded.
  - "Next day": the pickups come back.
  - "Reset save", then reload: back to a new game.
  - Run `http://localhost:3005/prototype/parque?bench=1` and check it still finishes, since trunks now block the walk, and that its fps is as before.
  - Press P to open the perf panel and write down triangles and draw calls with the markers showing.

  Take a screenshot with the panel open on a fed piñata.

- [ ] **Step 8: The docs.** In `docs/pinata-logic-and-behaviour.md`, add after decision 54:

```markdown
**Built (part 2a-1):** trust, feeding, pickups, the tame state and the card catch in the simulation, the save
(IndexedDB, `pinata-partida`), the running day and solid trunks, driven from the debug panel on
`/prototype/parque?fauna=1` until part 2a-2's controls; plan `superpowers/plans/2026-09-29-wild-pinatas-feeding-core.md`.
```

And under §4 "Open questions", add: `- **Gossip later:** a piñata that fled passing the news to others it meets
afterwards (decision 52); for now only those who saw it lose trust.`

In `docs/game-vision.md` §4, set step 4's status to `prototyping: wild conejos, gallos and venados that sense and decide, can be fed, tamed and caught into a Lotería deck ([pinata-logic-and-behaviour.md](pinata-logic-and-behaviour.md)); next: the gardener's feeding controls and the deck screen (part 2a-2)`.

- [ ] **Step 9: Commit.** `Park.tsx` has another session's uncommitted hunks, so stage it from a HEAD copy with only this task's edits:

```bash
F=src/pinata/prototype/parque/Park.tsx
T=$(mktemp -d)
git show HEAD:$F > "$T/Park.tsx"
```

Apply Step 5's seven edits to `$T/Park.tsx`. Then:

```bash
git update-index --cacheinfo 100644,$(git hash-object -w "$T/Park.tsx"),$F
git diff --cached -- $F
```

The staged diff must show only this task's lines. Then:

```bash
git add src/pinata/prototype/parque/trunks.ts src/pinata/prototype/parque/faunaGame.tsx src/pinata/prototype/fauna/Fauna.tsx src/pinata/prototype/fauna/FaunaPanel.tsx src/pinata/prototype/fauna/Fauna.module.css src/pinata/prototype/fauna/Fauna.module.css.d.ts docs/pinata-logic-and-behaviour.md docs/game-vision.md
git commit -m "Parque: feeding the wild piñatas (?fauna=1) — the save loads before they appear, the day runs (24 min) and counts, the trees' trunks are solid for the gardener and the piñatas, pickups and thrown food marked, and the panel feeds (hand, hold out, throw), gathers (pick up, shake), catches, and turns the day; <what Step 7 showed, and the bench and perf numbers>

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 10: Hand it to the user** with `http://localhost:3003/prototype/parque?fauna=1` (and `&brain=fsm`). Ask how feeding feels (how fast trust grows, how timid the conejos are), and whether the utility brain and the state machine now feel different. Record the verdict in the doc.

---

## Next: part 2a-2 (its own plan, after this one lands)

- **The gardener's new clips** (pick up, shake, offer, throw) with the `pinata-human` skill, the food in `handR`, and E, R and G on the keyboard with buttons on a phone.
- **The in-hand chip and the full inventory screen,** with a deck tab: Lotería cards showing each individual's portrait, and details on tap.
- **Pickups drawn** with the árboles fruit (instanced), and the falling, rolling and pick-up motion when you shake a tree.
- **The card-fold animation** when a piñata is caught.
- **The heart meter** under the label (decision 53).
- **The comedero** (maíz at dawn, gallos pecking at it) and the nopal's pickable tunas in the plot.
