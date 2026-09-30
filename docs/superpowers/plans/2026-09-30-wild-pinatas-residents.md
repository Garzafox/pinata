# Wild piñatas, part 2b-2: residents. Implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Piñatas come to live in the park's garden:
- **Sending and folding back:** a card from the deck can be sent to the plot, and a resident folds back into its card with E (empty hand) or from its panel.
- **A resident's day:** each one has garden wants, eats one of its foods from the garden each day, has a mood, sleeps at night, and leaves after two unhappy days. Rivals make each other unhappy. At most 8 live there.
- **Visitors:** the attract loop comes to the park with at most one visitor a day. A visitor that gets its wants moves in and gets its own Lotería card, with genes and a portrait.

**Architecture:**
- **One registry** (`fauna/pinatas.ts`) covers every kind with a card: the wild kinds plus the garden kinds (monarca, cerdo, ajolote, tortuga), with their Lotería numbers 58–61, names, base genes, what they eat, and framing. The deck, the portraits and the inventory read it.
- **A pure model** (`mundo/dwellers.ts`, `GardenLife`) keeps the residents and the day's visitor: settling, folding, rivals, mood, eating at each new day, leaving, the visitor's chance and stay, and the save.
  - Pure helpers: `gardenPantry` (the comedero, ripe crops, thrown food), `moveInCard`, and `sendAway` (a blank card back; a caught piñata wild again, trust 50).
- **The views, mostly shared:**
  - `jardin/wander.ts` is the jardín visitors' way of getting about, now shared; `visitors.tsx` runs on it.
  - `jardin/Dweller.tsx` draws one resident or visitor.
  - The garden facts count crops. `species.tsx` gains the conejo's and venado's wants, and `DWELLERS` covers every kind that can live in a garden.
- **The park:**
  - `faunaGame.tsx` runs the life: facts twice a second, the visitor's move-in, and the new day's eating and leaving before the day turns over. It saves the life inside the garden's save.
  - `GardenLife.tsx` draws the dwellers.
  - `Hands.tsx` gains the empty hand, "Soltar en el jardín" on a card, and a resident's details.
  - `Park.tsx` wires them in.

**Tech Stack:** TypeScript 7 (strict), React 19, @react-three/fiber 9, drei, three 0.186, Node 26's test runner, plain CSS modules.

**Spec:** [`docs/pinata-logic-and-behaviour.md`](../../pinata-logic-and-behaviour.md), part 2b: decisions 59, 60, 62–65, 67, 75–77, 79, 81, 83 and 85, and the paragraph "Filled in when writing it up" (Lotería numbers 58–61, rolled genes). Levels are part 2b-3: until then every garden kind may visit (`DawnCtx.unlocked` is left for it). Killing is part 3. It builds on part 2b-1 ([`2026-09-30-wild-pinatas-garden-crops.md`](2026-09-30-wild-pinatas-garden-crops.md)).

## Global Constraints

- **Plain CSS modules, never Tailwind.** Each `*.module.css` gets its `.d.ts` from `node scripts/css-types.mjs`. That script writes many other `.d.ts` files too; they're ignored, so stage only this plan's.
- **Pure modules** (everything in `mundo/` and in `fauna/` that isn't `*.tsx`):
  - They import their siblings **with the `.ts` extension** and bring types in with `import type`.
  - No `enum`, `namespace` or constructor parameter properties.
  - `.tsx` files import extensionless.
- **File headers** follow the repo: `// PROTOTYPE — …` with plain-prose comments and doc comments on exported names. No new dependencies.
- **Other sessions have uncommitted work in this worktree:** `parque/Park.tsx` (a fog switch), `parque/dayPanel.tsx`, `humano/HumanoStage.tsx`, `humano/humans.ts` and the `gente` files. Leave them alone.
  - Change `Park.tsx` only by the patch in Task 5, applied both to the working file and to a HEAD copy that you stage.
  - Stage by explicit path only. Never `git add -A` or `.`, and never `git stash`. Other sessions commit on this branch too.
- **Commit messages** say what was built and what was verified, in plain prose, and end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` (that model name, not another).
- **Checks:**
  - Type-check with `node_modules/.bin/tsc --noEmit -p tsconfig.json`. Only this plan's files must be clean.
  - Run the tests with `pnpm test:fauna`: **160 tests before this plan, 176 after it.**
- **Links for the user** are whole URLs, e.g. `http://localhost:3003/prototype/parque?fauna=1`.
- **Game time:** the garden clock is game hours (`DayClock.day × 24 + DayClock.hours`). A new day, when residents eat and are counted, is the moment the clock passes midnight: the same moment the park already turns the day over.
- **Dev handle:** `window.__game` (the fauna game, dev only, added in Task 5) is there for checking, like `__gardener` and `__cielo`.

## File structure

| File | Responsibility |
| --- | --- |
| `fauna/pinatas.ts` (new) | `PINATAS` (7 kinds), `PinataKey`, `GardenKind`, `Eats`, `isPinata`, `ATTRACTS` (level order), `rollPinata` |
| `fauna/deck.ts` (modified) | cards of any `PinataKey`; `LOTERIA` and names from the registry; `newCard` |
| `fauna/models.tsx` (modified) | `PinataModel`: any kind with a card |
| `parque/Portraits.tsx`, `parque/Hands.tsx` (modified) | framing and icons from the registry (Task 1); Hands' garden parts (Task 5) |
| `mundo/dwellers.ts` (new) | `GardenLife`, `Resident`, `Visit`, `Mood`, `rivals`, `feed`, `gardenPantry`, `moveInCard`, `sendAway`, `asleepAt`, the constants |
| `fauna/sim.ts` (modified) | `biteTagged`, `eatGround` |
| `mundo/garden.ts` (modified) | `GardenPlot.eatCrop`; `GardenSave.life` (kept raw) |
| `mundo/controls.ts`, `mundo/feeding.ts` (modified) | E folds a resident back with an empty hand |
| `jardin/facts.ts` (modified) | `Facts.crops`; the park's pots' bloom time and crops (cempasúchil blooms) |
| `jardin/species.tsx` (modified) | `Species.key: PinataKey`, `Model` with `sex`; the gallo's nopales count bare ones; conejo and venado; `DWELLERS` |
| `jardin/wander.ts` (new) | `Walker`, `wanderWorld`, `wander`: getting about a garden |
| `jardin/visitors.tsx` (modified) | the jardín's visitor on `wander`; `edgeOf` |
| `jardin/Dweller.tsx` (new) | a resident or visitor in the park: wandering, sleeping, its chip, presses kept off the scene |
| `parque/faunaGame.tsx` (replaced) | `life`, `facts`, `where`, `spawn`, `leaving` in the game; the new day's eating and leaving; the visitor moving in; saved |
| `parque/plot.tsx` (modified) | `NEAR_PLOT`, `atGarden` |
| `parque/GardenLife.tsx` (new) | `GardenDwellers`: the residents, the visitor, the one leaving |
| `parque/Hands.module.css` (+`.d.ts`) | `.wants` |
| `parque/Park.tsx` (patched) | the dwellers, a resident's details, `atGarden` |

---

### Task 1: Every piñata with a card

**Files:**
- Create: `src/pinata/prototype/fauna/pinatas.ts`, `src/pinata/prototype/fauna/pinatas.test.ts`
- Modify (whole file below): `src/pinata/prototype/fauna/deck.ts`, `src/pinata/prototype/fauna/deck.test.ts`, `src/pinata/prototype/fauna/models.tsx`, `src/pinata/prototype/parque/Portraits.tsx`
- Modify (three lines): `src/pinata/prototype/parque/Hands.tsx`

**Interfaces:**
- Produces:
  - `GardenKind = 'monarca' | 'cerdo' | 'ajolote' | 'tortuga'` and `PinataKey = KindKey | GardenKind`.
  - `PinataInfo { key, name, icon, type, number, names, sexes, base, eats, idle, scale, labelAt }` and `PINATAS: Record<PinataKey, PinataInfo>`. The wild entries are derived from `KINDS` and `DIETS`; the garden ones are new: 58 La Monarca, 59 El Cerdo / La Cerda, 60 El Ajolote, 61 La Tortuga.
  - `Eats = readonly FoodKey[] | 'nectar' | 'pond'`.
  - `isPinata(k)`.
  - `ATTRACTS = ['monarca', 'gallo', 'cerdo', 'tortuga', 'ajolote']`.
  - `rollPinata(key, rng) → { sex, genes }`.
  - `Card.kind: PinataKey`; `LOTERIA` and `cardName` over every kind; `newCard(id, kind, sex, genes, day, x, z)`; `makeCard` built on it. `normalizeDeck` keeps garden kinds' cards.
  - `PinataModel({ kind, sex, anim })`.

- [ ] **Step 1: Write the failing tests.** Create `fauna/pinatas.test.ts`:

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DIETS } from './diet.ts'
import { KINDS } from './kinds.ts'
import { ATTRACTS, PINATAS, isPinata, rollPinata } from './pinatas.ts'
import { rng } from './rng.ts'
import { BODY, TEMPERAMENT, VARIANCE } from './stats.ts'

test('the wild kinds are as the park has them, their food their diet by preference', () => {
  for (const k of ['conejo', 'gallo', 'venado'] as const) {
    assert.equal(PINATAS[k].base, KINDS[k].base)
    assert.deepEqual(PINATAS[k].eats, [DIETS[k].favourite, ...DIETS[k].likes])
    assert.equal(PINATAS[k].labelAt, KINDS[k].labelAt)
  }
})

test('every kind has every stat, and the garden attracts its kinds and the gallo, the ajolote last', () => {
  for (const p of Object.values(PINATAS)) {
    assert.ok(TEMPERAMENT.every((k) => p.base.temperament[k] >= 0 && p.base.temperament[k] <= 1), p.key)
    assert.ok(BODY.every((k) => p.base.body[k] > 0), p.key)
  }
  assert.deepEqual([...ATTRACTS].sort(), ['ajolote', 'cerdo', 'gallo', 'monarca', 'tortuga'])
  assert.equal(ATTRACTS.at(-1), 'ajolote')
  assert.equal(isPinata('tortuga'), true)
  assert.equal(isPinata('dragon'), false)
})

test('an attracted piñata is rolled round its kind, the same for the same seed', () => {
  const a = rollPinata('cerdo', rng(7))
  assert.deepEqual(rollPinata('cerdo', rng(7)), a)
  for (const k of BODY) {
    const ratio = a.genes.body[k] / PINATAS.cerdo.base.body[k]
    assert.ok(ratio >= 1 - VARIANCE - 1e-9 && ratio <= 1 + VARIANCE + 1e-9)
  }
  assert.ok(a.sex === 'macho' || a.sex === 'hembra')
})
```

and replace `fauna/deck.test.ts` with:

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
  assert.equal(new Set(Object.values(LOTERIA)).size, 7)
  assert.deepEqual([LOTERIA.monarca, LOTERIA.cerdo, LOTERIA.ajolote, LOTERIA.tortuga], [58, 59, 60, 61])
  assert.equal(cardName('cerdo', 'hembra'), 'La Cerda')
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

test('a saved card keeps its portrait, and anything that isn\'t an image is dropped', () => {
  const genes = KINDS.conejo.base
  const deck = normalizeDeck([
    { id: 1, kind: 'conejo', sex: 'hembra', genes, portrait: 'data:image/png;base64,AAAA' },
    { id: 2, kind: 'conejo', sex: 'hembra', genes, portrait: 'javascript:alert(1)' },
  ])
  assert.equal(deck[0]!.portrait, 'data:image/png;base64,AAAA')
  assert.equal(deck[1]!.portrait, undefined)
})

test("a garden kind's card is kept from a save, with its number and name", () => {
  const [c] = normalizeDeck([{ id: 9, kind: 'tortuga', sex: 'hembra', genes: KINDS.gallo.base, caught: { day: 3, x: 1, z: 1 } }])
  assert.equal(c!.number, 61)
  assert.equal(c!.name, 'La Tortuga')
})
```

- [ ] **Step 2: Run them and see them fail.** Run `pnpm test:fauna`. Expected: `ERR_MODULE_NOT_FOUND` for `./pinatas.ts`, and the deck's first test fails (3 numbers, not 7).

- [ ] **Step 3: Create `fauna/pinatas.ts`:**

```ts
// PROTOTYPE — every piñata the player can hold a Lotería card of (docs/pinata-logic-and-behaviour.md, decisions 60, 73
// and 76): the wild kinds caught in the park (kinds.ts: the conejo, the gallo, the venado) and the garden kinds that
// come to the garden and move in (the monarca, the cerdo, the ajolote, the tortuga; the gallo does both). For each: its
// name and icon, its type, its Lotería number (clear of the traditional deck's 1–54), its card's name by sex, the base
// genes an individual varies round, what it eats as a resident (foods by preference, the monarca's nectar, the pond
// dwellers' pond food), and how its model is framed (its idle clip, its size, how tall it stands). Pure data.
import type { FoodKey } from '../mundo/items.ts'
import { DIETS } from './diet.ts'
import { type Habitat, KINDS, type KindKey, type Sex } from './kinds.ts'
import type { Rng } from './rng.ts'
import { type Genes, vary } from './stats.ts'

/** the kinds only the garden attracts */
export type GardenKind = 'monarca' | 'cerdo' | 'ajolote' | 'tortuga'
export type PinataKey = KindKey | GardenKind

/** what a resident eats: foods by preference, nectar from blooms in the garden, or food the pond always has */
export type Eats = readonly FoodKey[] | 'nectar' | 'pond'

export interface PinataInfo {
  key: PinataKey
  name: string
  icon: string
  type: Habitat
  number: number
  names: Record<Sex, string>
  sexes: readonly Sex[]
  base: Genes
  eats: Eats
  /** its model's idle clip, its size in the park (1: as built), and how tall it stands (m, for labels and portraits) */
  idle: string
  scale: number
  labelAt: number
}

const wild = (k: KindKey, number: number, names: Record<Sex, string>): PinataInfo => {
  const kind = KINDS[k]
  return { key: k, name: kind.name, icon: kind.icon, type: kind.type, number, names, sexes: kind.sexes, base: kind.base, eats: [DIETS[k].favourite, ...DIETS[k].likes], idle: kind.clips.idle, scale: kind.scale, labelAt: kind.labelAt }
}

const both = (name: string): Record<Sex, string> => ({ macho: name, hembra: name })

export const PINATAS: Record<PinataKey, PinataInfo> = {
  conejo: wild('conejo', 55, { macho: 'El Conejo', hembra: 'La Coneja' }),
  gallo: wild('gallo', 56, { macho: 'El Gallo', hembra: 'La Gallina' }),
  venado: wild('venado', 57, { macho: 'El Venado', hembra: 'La Cierva' }),
  monarca: {
    key: 'monarca',
    name: 'Monarca',
    icon: '🦋',
    type: 'cielo',
    number: 58,
    names: both('La Monarca'),
    sexes: ['macho', 'hembra'],
    base: { temperament: { boldness: 0.3, curiosity: 0.7, aggression: 0.05, sociability: 0.6, vigilance: 0.5, appetite: 0.5 }, body: { health: 8, speed: 3, strength: 0.3, toughness: 0.3 } },
    eats: 'nectar',
    idle: 'perch',
    scale: 1,
    labelAt: 1.2,
  },
  cerdo: {
    key: 'cerdo',
    name: 'Cerdo',
    icon: '🐖',
    type: 'pradera',
    number: 59,
    names: { macho: 'El Cerdo', hembra: 'La Cerda' },
    sexes: ['macho', 'hembra'],
    base: { temperament: { boldness: 0.6, curiosity: 0.5, aggression: 0.3, sociability: 0.6, vigilance: 0.3, appetite: 0.95 }, body: { health: 45, speed: 3.2, strength: 1.3, toughness: 1.3 } },
    eats: ['maiz', 'zanahoria'],
    idle: 'idle',
    scale: 1,
    labelAt: 1.25,
  },
  ajolote: {
    key: 'ajolote',
    name: 'Ajolote',
    icon: '🦎',
    type: 'agua',
    number: 60,
    names: both('El Ajolote'),
    sexes: ['macho', 'hembra'],
    base: { temperament: { boldness: 0.4, curiosity: 0.6, aggression: 0.1, sociability: 0.5, vigilance: 0.4, appetite: 0.6 }, body: { health: 18, speed: 1.5, strength: 0.6, toughness: 0.8 } },
    eats: 'pond',
    idle: 'idle',
    scale: 1,
    labelAt: 0.8,
  },
  tortuga: {
    key: 'tortuga',
    name: 'Tortuga',
    icon: '🐢',
    type: 'agua',
    number: 61,
    names: both('La Tortuga'),
    sexes: ['macho', 'hembra'],
    base: { temperament: { boldness: 0.2, curiosity: 0.3, aggression: 0.05, sociability: 0.3, vigilance: 0.7, appetite: 0.5 }, body: { health: 40, speed: 0.8, strength: 0.8, toughness: 1.8 } },
    eats: 'pond',
    idle: 'idle',
    scale: 1,
    labelAt: 1,
  },
}

export const isPinata = (k: unknown): k is PinataKey => typeof k === 'string' && k in PINATAS

/** the garden kinds in the order levels unlock them (decision 73: the ajolote last, as it needs a monarca living there) */
export const ATTRACTS: readonly PinataKey[] = ['monarca', 'gallo', 'cerdo', 'tortuga', 'ajolote']

/** an attracted piñata's sex and genes, rolled from its kind as a wild one's are (decided when writing 2b up) */
export function rollPinata(key: PinataKey, r: Rng): { sex: Sex; genes: Genes } {
  const info = PINATAS[key]
  return { sex: info.sexes[Math.floor(r() * info.sexes.length)]!, genes: vary(info.base, r) }
}
```

- [ ] **Step 4: Replace `fauna/deck.ts`:**

```ts
// PROTOTYPE — the Lotería deck (docs/pinata-logic-and-behaviour.md, decisions 11, 37, 50 and 60): a caught piñata, or
// one that moved into the garden, becomes a card with its kind's number (clear of the traditional deck's 1–54), its
// name in Spanish by sex, and that individual's genes and where and when it was caught (or moved in). Catching takes a
// blank card from the bag.
import { type Bag, takeItem } from '../mundo/items.ts'
import type { Sex } from './kinds.ts'
import { PINATAS, type PinataKey, isPinata } from './pinatas.ts'
import type { Caught, FaunaSim } from './sim.ts'
import { BODY, type Genes, TEMPERAMENT } from './stats.ts'

export interface Card {
  id: number
  kind: PinataKey
  sex: Sex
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

/** a card for piñata `id` of `kind`, caught (or moved in) on `day` at (x, z) */
export function newCard(id: number, kind: PinataKey, sex: Sex, genes: Genes, day: number, x: number, z: number): Card {
  return { id, kind, sex, genes, number: LOTERIA[kind], name: cardName(kind, sex), caught: { day, x, z } }
}

export const makeCard = (c: Caught, day: number): Card => newCard(c.id, c.kind, c.sex, c.genes, day, c.x, c.z)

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
    out.push({ id: c.id, kind, sex: c.sex, genes, number: LOTERIA[kind], name: cardName(kind, c.sex), caught, ...(portrait ? { portrait } : {}) })
  }
  return out
}
```

- [ ] **Step 5: Replace `fauna/models.tsx`:**

```tsx
// PROTOTYPE — each piñata's model, drawn as the jardín's visitors draw theirs (jardin/species.tsx): the stage's piñata
// component at the origin with the simplified mesh, its clip driven through `anim`. WildModel the park's wild kinds,
// PinataModel any kind with a card (the garden kinds too).
import type { AnimControls } from '../paper/AnimPanel'
import { AjolotePinata } from '../ajolote/AjoloteStage'
import { CerdoPinata } from '../cerdo/CerdoStage'
import { ConejoPinata } from '../conejo/ConejoStage'
import { GalloPinata } from '../gallo/GalloStage'
import { MonarcaPinata } from '../monarca/MonarcaStage'
import { TortugaPinata } from '../tortuga/TortugaStage'
import { VenadoPinata } from '../venado/VenadoStage'
import type { KindKey, Sex } from './kinds.ts'
import type { PinataKey } from './pinatas.ts'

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

export function PinataModel({ kind, sex, anim }: { kind: PinataKey; sex: Sex; anim: AnimControls }) {
  switch (kind) {
    case 'monarca':
      return <MonarcaPinata at={O} yaw={0} cam={EYE} anim={anim} flaps mesh="simple" />
    case 'cerdo':
      return <CerdoPinata at={O} yaw={0} cam={EYE} anim={anim} flaps mesh="simple" />
    case 'ajolote':
      return <AjolotePinata at={O} yaw={0} cam={EYE} anim={anim} flaps mesh="simple" />
    case 'tortuga':
      return <TortugaPinata at={O} yaw={0} cam={EYE} anim={anim} flaps mesh="simple" />
    default:
      return <WildModel kind={kind} sex={sex} anim={anim} />
  }
}
```

- [ ] **Step 6: Replace `parque/Portraits.tsx`** (it frames and poses every kind from the registry):

```tsx
// PROTOTYPE — each caught piñata's portrait for its Lotería card (docs/pinata-logic-and-behaviour.md, decision 50),
// rendered from its own model: one card at a time, the model posed in a small scene of its own (a portal, lit like a
// studio, three-quarter view), rendered into a render target once it has loaded, read back without stalling the GPU and
// kept on the card as an image (saved with the deck). Cards that already have one are left alone.
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { Card } from '../fauna/deck'
import { PinataModel } from '../fauna/models'
import { PINATAS } from '../fauna/pinatas'
import type { AnimControls } from '../paper/AnimPanel'

/** the portrait's size (px): a Lotería card's proportions */
export const PORTRAIT = { w: 192, h: 256 }
/** frames the model must have been in the scene before it's photographed (its baked parts arrive a frame or two late) */
const SETTLE = 6

export function Portraits({ deck }: { deck: Card[] }) {
  const [card, setCard] = useState<Card | null>(null)
  // the next card without a portrait, checked twice a second
  useEffect(() => {
    const id = setInterval(() => setCard((c) => c ?? deck.find((d) => !d.portrait) ?? null), 500)
    return () => clearInterval(id)
  }, [deck])
  return card ? <Sitting key={card.id} card={card} onDone={() => setCard(null)} /> : null
}

function Sitting({ card, onDone }: { card: Card; onDone: () => void }) {
  const gl = useThree((s) => s.gl)
  const kind = PINATAS[card.kind]
  const { scene, camera, target } = useMemo(() => {
    const scene = new THREE.Scene()
    scene.add(new THREE.HemisphereLight('#ffffff', '#e8dcc8', 1.1))
    const sun = new THREE.DirectionalLight('#fff4e0', 2.2)
    sun.position.set(2, 3, 2)
    scene.add(sun)
    const camera = new THREE.PerspectiveCamera(28, PORTRAIT.w / PORTRAIT.h, 0.05, 50)
    const h = kind.labelAt * kind.scale
    // three-quarter, a little above: the piñatas face +x
    camera.position.set(h * 2.3, h * 0.75, h * 1.7)
    camera.lookAt(0, h * 0.45, 0)
    camera.updateMatrixWorld()
    const target = new THREE.WebGLRenderTarget(PORTRAIT.w, PORTRAIT.h, { colorSpace: THREE.SRGBColorSpace })
    return { scene, camera, target }
  }, [kind])
  useEffect(() => () => target.dispose(), [target])
  const anim = useMemo<AnimControls>(() => ({ playing: false, speed: 0, time: 0, clip: kind.idle, values: {}, stats: { triangles: 0, calls: 0 }, wire: false }), [kind])
  const frames = useRef(0)
  const taken = useRef(false)
  useFrame(() => {
    if (taken.current) return
    let meshes = 0
    scene.traverse((o) => void ((o as THREE.Mesh).isMesh && meshes++))
    if (!meshes || ++frames.current < SETTLE) return
    taken.current = true
    const was = gl.getRenderTarget()
    const clear = gl.getClearAlpha()
    gl.setClearAlpha(0)
    gl.setRenderTarget(target)
    gl.clear()
    gl.render(scene, camera)
    gl.setRenderTarget(was)
    gl.setClearAlpha(clear)
    const px = new Uint8Array(PORTRAIT.w * PORTRAIT.h * 4)
    void gl
      .readRenderTargetPixelsAsync(target, 0, 0, PORTRAIT.w, PORTRAIT.h, px)
      .then(() => {
        // the read-back's first row is the bottom: flip it into a canvas
        const c = document.createElement('canvas')
        c.width = PORTRAIT.w
        c.height = PORTRAIT.h
        const img = c.getContext('2d')!.createImageData(PORTRAIT.w, PORTRAIT.h)
        const row = PORTRAIT.w * 4
        for (let y = 0; y < PORTRAIT.h; y++) img.data.set(px.subarray((PORTRAIT.h - 1 - y) * row, (PORTRAIT.h - y) * row), y * row)
        c.getContext('2d')!.putImageData(img, 0, 0)
        card.portrait = c.toDataURL('image/png')
      })
      .catch((e) => console.warn('portrait failed', e))
      .finally(onDone)
  })
  return createPortal(<PinataModel kind={card.kind} sex={card.sex} anim={anim} />, scene)
}
```

- [ ] **Step 7: `parque/Hands.tsx`.** Change:
  - `import { KINDS } from '../fauna/kinds'` to `import { PINATAS } from '../fauna/pinatas'`;
  - `KINDS[card.kind].icon` to `PINATAS[card.kind].icon`;
  - `KINDS[card.kind].type` to `PINATAS[card.kind].type`.

- [ ] **Step 8: Run the checks.** `pnpm test:fauna` should give `ℹ pass 164`, `ℹ fail 0`. `node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep -E "fauna/|mundo/|parque/|jardin/"` should print nothing.

- [ ] **Step 9: Commit**

```bash
git add src/pinata/prototype/fauna/pinatas.ts src/pinata/prototype/fauna/pinatas.test.ts src/pinata/prototype/fauna/deck.ts src/pinata/prototype/fauna/deck.test.ts src/pinata/prototype/fauna/models.tsx src/pinata/prototype/parque/Portraits.tsx src/pinata/prototype/parque/Hands.tsx
git commit -m "Fauna: every piñata with a Lotería card in one registry — the wild conejo, gallo and venado and the garden's monarca (58), cerdo (59), ajolote (60) and tortuga (61), with names by sex, base genes, what each eats in the garden and how its model is framed; an attracted piñata's sex and genes rolled round its kind; the deck, the portraits and the inventory read it

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: The garden's life

**Files:**
- Create: `src/pinata/prototype/mundo/dwellers.ts`, `src/pinata/prototype/mundo/dwellers.test.ts`
- Modify (whole file below): `src/pinata/prototype/mundo/garden.ts`, `src/pinata/prototype/mundo/garden.test.ts`
- Modify (insertion): `src/pinata/prototype/fauna/sim.ts`

**Interfaces:**
- Consumes: `PINATAS`, `ATTRACTS`, `isPinata`, `rollPinata` and `newCard` (Task 1).
- Produces:
  - **Constants:** `CAP` 8, `LEAVE_DAYS` 2, `VISIT_CHANCE` 0.5, `ARRIVES` 9, `VISIT_HOURS` 12, `NIGHT { from: 20, to: 6 }`, `TRUST_LEFT` 50.
  - **Types:** `Resident { id, kind, sex, unhappy, fed }`, `Visit { kind, at, until }`, `Mood = 'feliz' | 'bien' | 'triste'`.
  - **Functions:**
    - `rivals(a, b)`;
    - `Pantry { take, blooms, pond }`, `feed(kind, pantry)`, `gardenPantry({ sim, plot, now, inPlot, blooms, pond })`;
    - `moveInCard(kind, id, rng, day, at)`, `sendAway(r, { deck, bag, remember })`;
    - `asleepAt(hours)`.
  - **Dawn:** `DawnCtx { pantry, met, notices, unlocked? }` and `DawnResult { left, warned, visit }`.
  - **`GardenLife`:**
    - fields `residents`, `visit`, `day`, and `room`;
    - methods `has`, `settle`, `fold`, `rival`, `mood`, `daysLeft`, `dawn`, `visiting`, `tick` (returns `'moveIn' | 'leave' | null`), `moveIn`, `toJSON` and `load`.
  - `FaunaSim.biteTagged(tag)`, `FaunaSim.eatGround(food, where)`, `GardenPlot.eatCrop(food, now)`, and `GardenSave.life?: unknown`.

- [ ] **Step 1: Write the failing tests.** Create `mundo/dwellers.test.ts`:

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
  assert.deepEqual([a.left.length, a.warned.map((x) => x.id)], [0, [1]])
  assert.equal(g.mood(r, false), 'triste')
  assert.equal(g.daysLeft(r), LEAVE_DAYS - 1)
  // a happy dawn clears it
  g.dawn(2, ctx())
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

and replace `mundo/garden.test.ts` with:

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
  const saved = { ...g.toJSON(), h: new Float32Array(SMALL).fill(0.5), wall: new Float32Array(SMALL), life: { residents: [{ id: 3 }] } }
  const back = normalizeGarden(structuredClone(saved), SMALL, ['comedero', 'maceta'])!
  const h = plot()
  h.load(back)
  assert.deepEqual(h.pieces, g.pieces)
  assert.deepEqual(h.crops, g.crops)
  assert.equal(h.free(1, 2), false)
  assert.equal(h.cropAt(6, 7)?.kind, 'cempasuchil')
  assert.ok(h.nextId > Math.max(...g.pieces.map((p) => p.id), ...g.crops.map((c) => c.id)))
  assert.equal(back.h[0], 0.5)
  assert.deepEqual(back.life, { residents: [{ id: 3 }] })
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

- [ ] **Step 2: Run them and see them fail.** Run `pnpm test:fauna`. Expected: `ERR_MODULE_NOT_FOUND` for `./dwellers.ts`, and the garden's save test fails (no `life`).

- [ ] **Step 3: `fauna/sim.ts`.** Right before the doc comment `  /** takes the food with \`tag\` off the ground; how many bites it had (0 if none) */`, insert (with a blank line after it):

```ts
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
```

- [ ] **Step 4: Replace `mundo/garden.ts`** (it adds `eatCrop` and `life` to the save):

```ts
// PROTOTYPE — the garden's plot as the game keeps it (docs/pinata-logic-and-behaviour.md, decisions 55–57, 68–70): the
// pieces placed on its 1 m tiles (one a tile), the crops sown there (one a tile, walked among, not into), and what's
// free to place or sow on. Shared by the jardín sandbox and the park (decision 61): each page keeps the ground's
// heights (../jardin/terrain.ts) and says which tiles are dry; this keeps the rest, tells listeners when it changes
// (a new `pieces` / `crops` array each time, for React), and reads and writes the save's `'garden'` part. Pure.
import { CROPS, CROP_KINDS, type Crop, type CropKey, harvestOf, ripe } from './crops.ts'
import type { FoodKey } from './items.ts'
import { PLOT, type Placed, onPlot, tileOf } from '../jardin/grid.ts'
import type { PropKey } from '../jardin/props.ts'

/** the save's garden: the ground (the page's heightfield: its heights and wall paint), the pieces, the crops, and the
 * piñatas living there and visiting (dwellers.ts' GardenLife, kept raw here: it reads its own) */
export interface GardenSave {
  h: Float32Array
  wall: Float32Array
  pieces: Placed[]
  crops: Crop[]
  nextId: number
  life?: unknown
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

  /** a resident eats a ripe crop that gives `food`: it leaves the ground, and nothing comes of it (false: none ripe) */
  eatCrop(food: FoodKey, now: number): boolean {
    const c = this.crops.find((q) => CROPS[q.kind].food === food && ripe(q, now))
    if (!c) return false
    this.sown.delete(c.tz * PLOT + c.tx)
    this.crops = this.crops.filter((q) => q !== c)
    this.changed()
    return true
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
  return { h, wall, pieces, crops, nextId: int(r.nextId) && r.nextId > 0 ? r.nextId : 1, life: r.life }
}
```

- [ ] **Step 5: Create `mundo/dwellers.ts`:**

```ts
// PROTOTYPE — the piñatas that live in the garden, and the one that visits (docs/pinata-logic-and-behaviour.md, decisions
// 59, 60, 62–65, 67, 75–77, 81 and 83). A resident is a card sent to the garden (or a visitor that moved in): at most
// CAP live there, more than one of a kind allowed. Each dawn it eats one of its foods from the garden (the comedero's
// maíz, a ripe crop, food thrown down; nectar while something blooms; pond food while there's water), and it's unhappy
// if that failed, if the garden lacks one of its wants, or if a rival lives there; unhappy LEAVE_DAYS dawns running, it
// leaves. At most one visitor comes a day: each garden kind that notices the garden, and doesn't live there, has a
// chance, and the first to take it arrives at ARRIVES and stays VISIT_HOURS; given all its wants meanwhile, it moves in.
// Times are game hours (DayClock.day × 24 + its hours). A resident that leaves goes back to being wild if it was caught
// (remembered in its old area, trust halved to TRUST_LEFT) and its card turns back into a blank one. Pure: the page says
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
   * is chosen (none while one is still here) */
  dawn(day: number, ctx: DawnCtx): DawnResult {
    const none: DawnResult = { left: [], warned: [], visit: null }
    if (day <= this.day) return none
    this.day = day
    for (const r of this.residents) r.fed = feed(r.kind, ctx.pantry)
    for (const r of this.residents) r.unhappy = ctx.met(r) && r.fed && !this.rival(r) ? 0 : r.unhappy + 1
    const left = this.residents.filter((r) => r.unhappy >= LEAVE_DAYS)
    this.residents = this.residents.filter((r) => r.unhappy < LEAVE_DAYS)
    const warned = this.residents.filter((r) => r.unhappy === LEAVE_DAYS - 1)
    if (!this.visit) {
      const kind = ATTRACTS.find((k, i) => (ctx.unlocked?.(k) ?? true) && ctx.notices(k) && !this.residents.some((r) => r.kind === k) && hash2(day, i + 1) < VISIT_CHANCE)
      if (kind) this.visit = { kind, at: day * 24 + ARRIVES, until: day * 24 + ARRIVES + VISIT_HOURS }
    }
    return { left, warned, visit: this.visit }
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

- [ ] **Step 6: Run the checks.** `pnpm test:fauna` should give `ℹ pass 174`, `ℹ fail 0`, and the tsc grep should print nothing.

- [ ] **Step 7: Commit**

```bash
git add src/pinata/prototype/mundo/dwellers.ts src/pinata/prototype/mundo/dwellers.test.ts src/pinata/prototype/mundo/garden.ts src/pinata/prototype/mundo/garden.test.ts src/pinata/prototype/fauna/sim.ts
git commit -m "Mundo: the garden's life — up to 8 piñatas living there (cards sent in, folded back), each eating one of its foods each new day (the comedero's maíz a bite at a time, a ripe crop, food thrown into the plot; nectar while something blooms; pond food while there's water), unhappy without its food, its wants or with a rival (two roosters, two bucks, a cerdo and a conejo), leaving after two unhappy days (a blank card back, a caught one wild again at trust 50); one visitor a day at most, arriving at 9 for 12 hours and moving in given its wants, with its own card; all saved with the garden

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: E folds a resident back into its card

**Files:**
- Modify (whole file below): `src/pinata/prototype/mundo/controls.ts`, `src/pinata/prototype/mundo/controls.test.ts`, `src/pinata/prototype/mundo/feeding.ts`, `src/pinata/prototype/mundo/feeding.test.ts`

**Interfaces:**
- Produces:
  - `REACH.fold` (1.5), `ReachCtx.residents?`, and `Action { kind: 'fold'; id }`. In `chooseE`, fold comes right after catch, and only with an empty hand.
  - `FeedingGame.residents?: { near, fold } | null`. E plays the pick clip and folds at the grab, saying "Back in the deck".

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

test('with nothing in hand, E folds the nearest piñata living in the garden back into its card', () => {
  const c = ctx({ residents: [{ id: 8, x: 1.2, z: 0 }, { id: 9, x: 0.6, z: 0 }], pickups: [{ id: 'p', x: 0.2, z: 0 }] })
  assert.deepEqual(chooseE(c), { kind: 'fold', id: 9 })
  assert.deepEqual(chooseE({ ...c, hand: 'maiz' }), { kind: 'pick', id: 'p' })
  assert.deepEqual(chooseE({ ...c, residents: [{ id: 8, x: REACH.fold + 0.5, z: 0 }] }), { kind: 'pick', id: 'p' })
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

test('E with nothing in hand by a resident plays the pick and folds it back into its card at the grab', () => {
  const folded: number[] = []
  const { f } = game({ residents: { near: () => [{ id: 12, x: 1, z: 0 }], fold: (id) => folded.push(id) } })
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
```

- [ ] **Step 2: Run them and see them fail.** Run `pnpm test:fauna`. Expected: the two new tests fail.

- [ ] **Step 3: Replace `mundo/controls.ts`:**

```ts
// PROTOTYPE — what the gardener's buttons do (docs/pinata-logic-and-behaviour.md, decisions 33, 42, 43, 49, 54, 62 and
// 69), as pure choices the page acts on: E does the most useful thing within reach (throw a blank card at a tame
// piñata, fold a piñata living in the garden back into its card with an empty hand, sow the seeds in hand on the free
// tile ahead, pick up what's lying there, harvest a ripe crop, take the comedero's maíz, or shake a tree that bears
// food); Q cycles what's in the hand through what the bag holds. R (hold out) and G (throw) need no choosing.
import { type Bag, ITEMS, type ItemKey, isSeed } from './items.ts'

/** how near things must be for E (m) */
export const REACH = { pick: 1.5, harvest: 1.5, comedero: 1.5, shake: 2, catch: 3, fold: 1.5 }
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
  /** the piñatas living in the garden, by their card's id */
  residents?: readonly (Near & { id: number })[]
}

export type Action =
  | { kind: 'catch'; id: number }
  | { kind: 'fold'; id: number }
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
 * a resident folded back into its card (with nothing in hand), the seeds sown on the free tile ahead (with seeds in
 * hand), then the nearest pickup, the nearest ripe crop that gives food, the comedero's maíz, a cempasúchil in bloom
 * (last: harvesting it takes the flower), the nearest food tree */
export function chooseE(c: ReachCtx): Action | null {
  if (c.hand === 'carta') {
    const w = nearest(c.at, c.tame, REACH.catch)
    if (w) return { kind: 'catch', id: w.id }
  }
  if (c.hand === null) {
    const r = nearest(c.at, c.residents ?? [], REACH.fold)
    if (r) return { kind: 'fold', id: r.id }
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
// throws a blank card at a tame piñata, folds a piñata living in the garden back into its card (with nothing in hand),
// sows the seeds in hand on the garden's free tile ahead, picks up what lies there, harvests a ripe crop, takes the
// comedero's maíz, or shakes a food tree; G throws the food in hand ahead; R,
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
  /** the piñatas living in the garden and where they are, and folding one back into its card (none: nothing to fold) */
  residents?: { near: () => readonly { id: number; x: number; z: number }[]; fold: (id: number) => void } | null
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
        this.game.residents!.fold(a.id)
        this.say('Back in the deck')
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

- [ ] **Step 5: Run the checks.** `pnpm test:fauna` should give `ℹ pass 176`, and the tsc grep should print nothing.

- [ ] **Step 6: Commit**

```bash
git add src/pinata/prototype/mundo/controls.ts src/pinata/prototype/mundo/controls.test.ts src/pinata/prototype/mundo/feeding.ts src/pinata/prototype/mundo/feeding.test.ts
git commit -m "Hands: with nothing in hand, E by a piñata living in the garden folds it back into its card at the pick's grab

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Garden piñatas that get about

**Files:**
- Create: `src/pinata/prototype/jardin/wander.ts`, `src/pinata/prototype/jardin/Dweller.tsx`
- Modify (whole file below): `src/pinata/prototype/jardin/facts.ts`, `src/pinata/prototype/jardin/species.tsx`, `src/pinata/prototype/jardin/visitors.tsx`

**Interfaces:**
- Consumes: `PinataKey` and `PINATAS` (Task 1); `WildModel` (`fauna/models.tsx`); `Mood` (Task 2); `Crop`, `CropKey`, `CROP_KINDS` and `growth` (`mundo/crops.ts`).
- Produces:
  - **facts.ts:** `readGarden(field, pieces, now, burro, residents, opts?: { grow?, crops? })`. `Facts.crops` counts what's sown, and a cempasúchil crop in bloom counts as a bloom, with a flower spot.
  - **species.tsx:**
    - `Species.key: PinataKey`, and `Species.Model({ anim, sex? })`.
    - The gallo's nopal want counts `nopal` and `nopalLiso`.
    - New `DWELLERS: Record<PinataKey, Species>`, adding the conejo (zanahorias sown ≥ 2, dug ≥ 1 m², a tree or nopal) and the venado (2 trees, flat ≥ 6 m², pond ≥ 1 m²). Nothing attracts either of them.
  - **wander.ts:** `Walker`, `newWalker`, `WanderWorld`, `wanderWorld(species, field, blocked, facts, off?)`, and `wander(m, dt, world, straight?) → { clip, y, arrived }`.
  - **visitors.tsx:** the jardín's `Visitor` runs on `wander`, with unchanged behaviour. It exports `edgeOf(species, groundY)`.
  - **Dweller.tsx:** `Dweller({ id, kind, sex, role, from?, leaving?, asleep?, mood?, facts, field, blocked, ground, gardener, selected?, where, onSelect, onGone? })`.

- [ ] **Step 1: Replace `jardin/facts.ts`:**

```ts
// PROTOTYPE — what the garden is like, read off the ground and the pieces twice a second, for the piñatas to judge it by:
// how much pond there is and how deep, the sandy bank round it, mud (dug soil by the water), cantera faced near the
// water, level open ground, what's placed where and whether a tree stands by the water, where the burro is and who
// already lives here, and (the park's garden) what's sown and what of it blooms. Along with the measures, a handful of
// spots in each kind of place (a patch of mud, the shallows, the sand…) for a piñata to head for.
import * as THREE from 'three'
import { CROP_KINDS, type Crop, type CropKey, growth } from '../mundo/crops'
import { FLOWERS, GROW_S, type Placed, growthOf, tileCentre } from './pieces'
import { POT_TOP, type PropKey, TREE_ROOST } from './props'
import { type Heightfield, PLOT, RES, SPAN, WATER, inPlot } from './terrain'

const N = SPAN / RES
const V = N + 1
const HALF = SPAN / 2
const CELL = RES * RES

export interface Facts {
  count: Record<PropKey, number>
  /** crops sown, of each kind (any growth) */
  crops: Record<CropKey, number>
  /** cempasúchil in full bloom: the pots, and the park's crops */
  blooms: number
  /** m² under water, and under deep water (0.6 m below the water line and more) */
  pond: number
  deep: number
  /** m² of sandy bank (just above the water), of mud (dug soil within a metre and a half of the water) and of all dug soil */
  sand: number
  mud: number
  dug: number
  /** m² of cantera-faced wall within 3 m of the water */
  canteraByWater: number
  /** m² of level, open ground (no piece on it, above the water) */
  flat: number
  /** trees standing within 3 m of the water */
  treesByWater: number
  /** metres from the burro to the nearest water (Infinity with no pond) */
  burroToWater: number
  /** who lives in the garden */
  residents: Set<string>
  /** places to head for: flower tops, tree roosts, beside each feeder / nopal / tree, the water, the deep, sand, mud */
  spots: Record<'flower' | 'roost' | 'feeder' | 'nopal' | 'treeBase' | 'water' | 'deep' | 'sand' | 'mud' | 'open', THREE.Vector3[]>
}

/** up to `n` of a list, spread through it (so the spots don't all bunch in one corner of the pond) */
const sample = <T,>(list: T[], n: number) => (list.length <= n ? list : Array.from({ length: n }, (_, k) => list[Math.floor((k + Math.random()) * (list.length / n))]!))

/**
 * The garden's facts at `now` (the page's garden clock). The park passes its pots' bloom time (`grow`, on its clock) and
 * its crops; the jardín has neither.
 */
export function readGarden(
  field: Heightfield,
  pieces: readonly Placed[],
  now: number,
  burro: { x: number; z: number },
  residents: Set<string>,
  opts: { grow?: number; crops?: readonly Crop[] } = {},
): Facts {
  const h = field.h
  const water = new Uint8Array(V * V)
  const cells: Record<'water' | 'deep' | 'sand' | 'mud' | 'open', THREE.Vector3[]> = { water: [], deep: [], sand: [], mud: [], open: [] }
  let pond = 0
  let deep = 0
  let sand = 0
  let dug = 0
  let flat = 0
  const occupied = new Set(pieces.map((p) => `${p.tx},${p.tz}`))
  const x = (i: number) => i * RES - HALF
  // the water, and the distance (in cells) from every vertex to it: a breadth-first sweep out from the water
  const dist = new Int16Array(V * V).fill(32767)
  const queue: number[] = []
  for (let v = 0; v < V * V; v++) {
    const i = v % V
    const j = (v - i) / V
    if (inPlot(x(i), x(j)) && h[v]! < WATER - 0.02) {
      water[v] = 1
      dist[v] = 0
      queue.push(v)
    }
  }
  for (let q = 0; q < queue.length; q++) {
    const v = queue[q]!
    const i = v % V
    for (const n of [i > 0 ? v - 1 : -1, i < N ? v + 1 : -1, v - V, v + V]) {
      if (n < 0 || n >= V * V || dist[n]! <= dist[v]! + 1) continue
      dist[n] = dist[v]! + 1
      queue.push(n)
    }
  }
  const near = (v: number, m: number) => dist[v]! * RES <= m
  let mud = 0
  let canteraByWater = 0
  for (let j = 1; j < N; j++)
    for (let i = 1; i < N; i++) {
      const v = j * V + i
      const wx = x(i)
      const wz = x(j)
      if (!inPlot(wx, wz)) continue
      const y = h[v]!
      const p = new THREE.Vector3(wx, y, wz)
      if (water[v]) {
        pond += CELL
        cells.water.push(p)
        if (y < WATER - 0.6) {
          deep += CELL
          cells.deep.push(p)
        }
        continue
      }
      const d = Math.max(0, field.h0[v]! - y)
      if (d > 0.05) dug += CELL
      if (y < WATER + 0.16) {
        sand += CELL
        cells.sand.push(p)
      } else if (d > 0.05 && near(v, 1.5)) {
        mud += CELL
        cells.mud.push(p)
      }
      const gx = (h[v + 1]! - h[v - 1]!) / (2 * RES)
      const gz = (h[v + V]! - h[v - V]!) / (2 * RES)
      const slope = Math.hypot(gx, gz)
      if (slope > 0.7 && field.wall[v]! > 0.5 && near(v, 3)) canteraByWater += CELL
      const tile = `${Math.floor(wx + PLOT / 2)},${Math.floor(wz + PLOT / 2)}`
      if (slope < 0.15 && !occupied.has(tile)) {
        flat += CELL
        if (i % 4 === 0 && j % 4 === 0) cells.open.push(p)
      }
    }

  const count: Record<PropKey, number> = { maceta: 0, arbol: 0, nopal: 0, nopalLiso: 0, comedero: 0 }
  const spots: Facts['spots'] = { flower: [], roost: [], feeder: [], nopal: [], treeBase: [], water: [], deep: [], sand: [], mud: [], open: [] }
  let blooms = 0
  let treesByWater = 0
  for (const p of pieces) {
    count[p.key]++
    const cx = tileCentre(p.tx)
    const cz = tileCentre(p.tz)
    const y = field.at(cx, cz)
    const a = (-p.rot * Math.PI) / 2
    // the tile in front of a piece, where something would stand to use it
    const beside = (r: number) => new THREE.Vector3(cx, 0, cz + r)
    if (p.key === 'maceta' && growthOf(p, now, opts.grow ?? GROW_S) >= 1) {
      blooms++
      spots.flower.push(new THREE.Vector3(cx, y + POT_TOP + FLOWERS[0]![2] + 0.1, cz))
    }
    if (p.key === 'arbol') {
      const [rx, ry, rz] = TREE_ROOST
      spots.roost.push(new THREE.Vector3(cx + rx * Math.cos(a) + rz * Math.sin(a), y + ry, cz - rx * Math.sin(a) + rz * Math.cos(a)))
      spots.treeBase.push(beside(0.9))
      const v = Math.round((cz + HALF) / RES) * V + Math.round((cx + HALF) / RES)
      if (near(v, 3)) treesByWater++
    }
    if (p.key === 'comedero') spots.feeder.push(beside(0.95))
    if (p.key === 'nopal' || p.key === 'nopalLiso') spots.nopal.push(beside(0.8))
  }
  const crops = Object.fromEntries(CROP_KINDS.map((k) => [k, 0])) as Record<CropKey, number>
  for (const c of opts.crops ?? []) {
    crops[c.kind]++
    if (c.kind !== 'cempasuchil' || growth(c, now) < 1) continue
    blooms++
    const cx = tileCentre(c.tx)
    const cz = tileCentre(c.tz)
    spots.flower.push(new THREE.Vector3(cx, field.at(cx, cz) + FLOWERS[0]![2] + 0.12, cz))
  }
  spots.water = sample(cells.water, 24)
  spots.deep = sample(cells.deep, 16)
  spots.sand = sample(cells.sand, 20)
  spots.mud = sample(cells.mud, 16)
  spots.open = sample(cells.open, 24)

  let burroToWater = Infinity
  for (const w of cells.water) burroToWater = Math.min(burroToWater, Math.hypot(w.x - burro.x, w.z - burro.z))

  return { count, crops, blooms, pond, deep, sand, mud, dug, canteraByWater, flat, treesByWater, burroToWater, residents, spots }
}
```

- [ ] **Step 2: Replace `jardin/species.tsx`:**

```tsx
// PROTOTYPE — the piñatas the garden can attract, as data for the one visitor (visitors.tsx) to play: its model and
// clips, how it gets about (flying, walking, or walking and swimming), what makes it notice the garden, what it wants
// before it'll move in (each read off the garden's facts, facts.ts), and where it likes to be once it's there.
// Chained: the ajolote only comes to a garden the monarca already lives in. The wild kinds that come to live in the
// park's garden as cards (the conejo, the venado) have their wants and places too (DWELLERS), though nothing attracts them.
import type { ReactNode } from 'react'
import type { Sex } from '../fauna/kinds'
import { WildModel } from '../fauna/models'
import type { PinataKey } from '../fauna/pinatas'
import type { AnimControls } from '../paper/AnimPanel'
import { AjolotePinata } from '../ajolote/AjoloteStage'
import { CerdoPinata } from '../cerdo/CerdoStage'
import { GalloPinata } from '../gallo/GalloStage'
import { MonarcaPinata } from '../monarca/MonarcaStage'
import { TortugaPinata } from '../tortuga/TortugaStage'
import type { Facts } from './facts'

export type Move = 'fly' | 'walk' | 'swim'

export interface Want {
  icon: string
  label: string
  have: (f: Facts) => number
  need: number
  /** shown after the numbers (m²); none for a yes/no want */
  unit?: string
}

export interface Species {
  key: PinataKey
  name: string
  icon: string
  Model: (p: { anim: AnimControls; sex?: Sex }) => ReactNode
  clips: { move: string; idle: string; swim?: string }
  /** fly: straight through the air to perches; walk: on the ground, never into water; swim: on the ground and in water */
  move: Move
  /** m/s */
  speed: number
  /** how high over it its chip floats (m) */
  chipAt: number
  notices: (f: Facts) => boolean
  /** what makes it notice, for the panel while it's away */
  lure: string
  wants: Want[]
  /** where it likes to be (a kind of spot, how often it picks it, the clip it plays there) */
  haunts: { at: keyof Facts['spots']; weight: number; clip?: string }[]
}

const O: [number, number, number] = [0, 0, 0]
const EYE: [number, number, number] = [6, 5, 9]
const yes = (b: boolean) => (b ? 1 : 0)

export const SPECIES: Species[] = [
  {
    key: 'monarca',
    name: 'Monarca',
    icon: '🦋',
    Model: ({ anim }) => <MonarcaPinata at={O} yaw={0} cam={EYE} anim={anim} flaps mesh="simple" />,
    clips: { move: 'flutter', idle: 'perch' },
    move: 'fly',
    speed: 1.8,
    chipAt: 1.2,
    notices: (f) => f.blooms > 0,
    lure: 'a cempasúchil in bloom',
    wants: [
      { icon: '🌼', label: 'cempasúchil en flor', have: (f) => f.blooms, need: 3 },
      { icon: '💧', label: 'agua para beber', have: (f) => f.pond, need: 1, unit: 'm²' },
      { icon: '🌳', label: 'un árbol para dormir', have: (f) => f.count.arbol, need: 1 },
    ],
    haunts: [
      { at: 'flower', weight: 3 },
      { at: 'roost', weight: 1 },
    ],
  },
  {
    key: 'gallo',
    name: 'Gallo',
    icon: '🐓',
    Model: ({ anim }) => <GalloPinata at={O} yaw={0} cam={EYE} anim={anim} flaps mesh="simple" />,
    clips: { move: 'walk', idle: 'idle' },
    move: 'walk',
    speed: 0.8,
    chipAt: 1.35,
    notices: (f) => f.count.comedero > 0,
    lure: 'a comedero',
    wants: [
      { icon: '🌾', label: 'un comedero', have: (f) => f.count.comedero, need: 1 },
      { icon: '🌳', label: 'un árbol para dormir', have: (f) => f.count.arbol, need: 1 },
      { icon: '🌵', label: 'nopales', have: (f) => f.count.nopal + f.count.nopalLiso, need: 2 },
    ],
    haunts: [
      { at: 'feeder', weight: 3, clip: 'eat' },
      { at: 'treeBase', weight: 1, clip: 'crow' },
      { at: 'nopal', weight: 1 },
      { at: 'open', weight: 1 },
    ],
  },
  {
    key: 'cerdo',
    name: 'Cerdo',
    icon: '🐖',
    Model: ({ anim }) => <CerdoPinata at={O} yaw={0} cam={EYE} anim={anim} flaps mesh="simple" />,
    clips: { move: 'walk', idle: 'idle' },
    move: 'walk',
    speed: 0.6,
    chipAt: 1.25,
    notices: (f) => f.dug >= 1,
    lure: 'dug soil',
    wants: [
      { icon: '🟤', label: 'lodo: tierra excavada junto al agua', have: (f) => f.mud, need: 1, unit: 'm²' },
      { icon: '🌾', label: 'un comedero', have: (f) => f.count.comedero, need: 1 },
      { icon: '🟩', label: 'terreno plano y libre', have: (f) => f.flat, need: 4, unit: 'm²' },
    ],
    haunts: [
      { at: 'mud', weight: 3 },
      { at: 'feeder', weight: 2, clip: 'eat' },
      { at: 'open', weight: 1 },
    ],
  },
  {
    key: 'ajolote',
    name: 'Ajolote',
    icon: '🦎',
    Model: ({ anim }) => <AjolotePinata at={O} yaw={0} cam={EYE} anim={anim} flaps mesh="simple" />,
    clips: { move: 'walk', idle: 'idle', swim: 'swim' },
    move: 'swim',
    speed: 0.5,
    chipAt: 0.8,
    notices: (f) => f.pond >= 1,
    lure: 'a pond',
    wants: [
      { icon: '🌊', label: 'un estanque hondo (0.6 m bajo el agua)', have: (f) => f.deep, need: 1, unit: 'm²' },
      { icon: '🌳', label: 'un árbol junto al agua', have: (f) => f.treesByWater, need: 1 },
      { icon: '🦋', label: 'que viva aquí una monarca', have: (f) => yes(f.residents.has('monarca')), need: 1 },
    ],
    haunts: [
      { at: 'deep', weight: 3 },
      { at: 'water', weight: 2 },
      { at: 'sand', weight: 1 },
    ],
  },
  {
    key: 'tortuga',
    name: 'Tortuga',
    icon: '🐢',
    Model: ({ anim }) => <TortugaPinata at={O} yaw={0} cam={EYE} anim={anim} flaps mesh="simple" />,
    clips: { move: 'walk', idle: 'idle', swim: 'walk' },
    move: 'swim',
    speed: 0.35,
    chipAt: 1.0,
    notices: (f) => f.sand >= 0.5,
    lure: 'a sandy bank',
    wants: [
      { icon: '🏖️', label: 'orilla de arena', have: (f) => f.sand, need: 1, unit: 'm²' },
      { icon: '🪨', label: 'cantera junto al agua', have: (f) => f.canteraByWater, need: 0.5, unit: 'm²' },
      { icon: '🤫', label: 'tranquilidad: el burro lejos del agua (4 m)', have: (f) => yes(f.burroToWater >= 4), need: 1 },
    ],
    haunts: [
      { at: 'sand', weight: 3, clip: 'hide' },
      { at: 'water', weight: 1 },
    ],
  },
]

/** the wild kinds that live in the park's garden when their card is sent there (decision 63); nothing attracts them */
const WILD_DWELLERS: Species[] = [
  {
    key: 'conejo',
    name: 'Conejo',
    icon: '🐇',
    Model: ({ anim, sex }) => <WildModel kind="conejo" sex={sex ?? 'hembra'} anim={anim} />,
    clips: { move: 'walk', idle: 'idle' },
    move: 'walk',
    speed: 0.9,
    chipAt: 0.9,
    notices: () => false,
    lure: '',
    wants: [
      { icon: '🥕', label: 'zanahorias sembradas', have: (f) => f.crops.zanahoria, need: 2 },
      { icon: '🕳️', label: 'tierra excavada para su madriguera', have: (f) => f.dug, need: 1, unit: 'm²' },
      { icon: '🌵', label: 'dónde esconderse: un árbol o un nopal', have: (f) => f.count.arbol + f.count.nopal + f.count.nopalLiso, need: 1 },
    ],
    haunts: [
      { at: 'open', weight: 3, clip: 'eat' },
      { at: 'nopal', weight: 1 },
      { at: 'treeBase', weight: 1 },
    ],
  },
  {
    key: 'venado',
    name: 'Venado',
    icon: '🦌',
    Model: ({ anim, sex }) => <WildModel kind="venado" sex={sex ?? 'hembra'} anim={anim} />,
    clips: { move: 'walk', idle: 'idle' },
    move: 'walk',
    speed: 0.8,
    chipAt: 1.8,
    notices: () => false,
    lure: '',
    wants: [
      { icon: '🌳', label: 'dos árboles', have: (f) => f.count.arbol, need: 2 },
      { icon: '🟩', label: 'terreno plano y libre', have: (f) => f.flat, need: 6, unit: 'm²' },
      { icon: '💧', label: 'agua para beber', have: (f) => f.pond, need: 1, unit: 'm²' },
    ],
    haunts: [
      { at: 'treeBase', weight: 2 },
      { at: 'open', weight: 2, clip: 'eat' },
      { at: 'water', weight: 1 },
    ],
  },
]

/** every kind that can live in a garden, by key: the garden kinds and the wild ones */
export const DWELLERS = Object.fromEntries([...SPECIES, ...WILD_DWELLERS].map((sp) => [sp.key, sp])) as Record<PinataKey, Species>

export const met = (w: Want, f: Facts) => w.have(f) >= w.need
export const allMet = (s: Species, f: Facts) => s.wants.every((w) => met(w, f))
```

- [ ] **Step 3: Create `jardin/wander.ts`:**

```ts
// PROTOTYPE — how a garden piñata gets about (the jardín's visitors, the park's residents and visitors): it picks one of
// the places it likes, by weight among the kinds of place the garden has; flies straight there, or walks the ground
// (never into water, stepping round pieces), or walks and swims; stands there a while playing its clip; then picks
// again. One frame at a time, on a state the caller keeps.
import * as THREE from 'three'
import type { Facts } from './facts'
import type { Species } from './species'
import { type Heightfield, SPAN, WATER, hills, inPlot } from './terrain'

const HALF = SPAN / 2

export interface Walker {
  pos: THREE.Vector3
  target: THREE.Vector3 | null
  /** the clip to play once there */
  clip: string | null
  /** seconds still to stand where it is */
  wait: number
  yaw: number
  t: number
}

export const newWalker = (): Walker => ({ pos: new THREE.Vector3(0, -50, 0), target: null, clip: null, wait: 0, yaw: 0, t: 0 })

export interface WanderWorld {
  species: Species
  /** the ground under a point (a swimmer floats at the surface) */
  groundY: (x: number, z: number) => number
  passable: (x: number, z: number) => boolean
  water: (x: number, z: number) => boolean
  /** somewhere it likes, or null if the garden has none of its places */
  haunt: () => { p: THREE.Vector3; clip?: string } | null
}

/**
 * Its world in a garden: the shaped plot's ground (and, off the plot, `off`: the park's ground, or the jardín's hills),
 * its water, the pieces in its way (`blocked`), and its places read off the garden's facts.
 */
export function wanderWorld(species: Species, field: Heightfield, blocked: (x: number, z: number) => boolean, facts: React.RefObject<Facts | null>, off: (x: number, z: number) => number = hills): WanderWorld {
  const water = (x: number, z: number) => inPlot(x, z) && field.at(x, z) < WATER - 0.02
  return {
    species,
    water,
    groundY: (x, z) => {
      if (species.move === 'swim' && water(x, z)) return WATER - 0.1
      return Math.abs(x) < HALF && Math.abs(z) < HALF ? field.at(x, z) : off(x, z)
    },
    passable: (x, z) => {
      if (species.move === 'fly') return true
      if (species.move === 'walk' && water(x, z)) return false
      return !blocked(x, z)
    },
    haunt: () => {
      const f = facts.current
      if (!f) return null
      const open = species.haunts.filter((h) => f.spots[h.at].length)
      const total = open.reduce((a, h) => a + h.weight, 0)
      let r = Math.random() * total
      for (const h of open) {
        r -= h.weight
        if (r > 0) continue
        const list = f.spots[h.at]
        const p = list[Math.floor(Math.random() * list.length)]!.clone()
        // a little scatter, so two visits don't stand on the same spot
        if (species.move !== 'fly') p.add(new THREE.Vector3((Math.random() - 0.5) * 0.5, 0, (Math.random() - 0.5) * 0.5))
        return { p, clip: h.clip }
      }
      return null
    },
  }
}

/**
 * One frame of going about. `straight`: head for the target without stepping round what's in the way (leaving, over
 * the hills). Returns the clip to play, the height to show it at (a flier bobs as it flies), and whether it has just
 * reached its target (then, unless `straight`, it stands there a few seconds).
 */
export function wander(m: Walker, dt: number, w: WanderWorld, straight = false): { clip: string; y: number; arrived: boolean } {
  const sp = w.species
  m.t += dt
  let clip = sp.clips.idle
  let arrived = false
  if (m.wait > 0) {
    // at a spot: its clip there, or standing about
    m.wait -= dt
    clip = m.clip ?? sp.clips.idle
    if (m.wait <= 0) {
      const next = w.haunt()
      m.target = next?.p ?? null
      m.clip = next?.clip ?? null
    }
  } else if (m.target) {
    const inWater = sp.move === 'swim' && w.water(m.pos.x, m.pos.z)
    clip = inWater && sp.clips.swim ? sp.clips.swim : sp.clips.move
    const dx = m.target.x - m.pos.x
    const dz = m.target.z - m.pos.z
    const dy = sp.move === 'fly' ? m.target.y - m.pos.y : 0
    const dist = Math.hypot(dx, dy, dz)
    if (dist < 0.2) {
      arrived = true
      if (!straight) m.wait = 3 + Math.random() * 5
    } else {
      // turn toward the target (it faces +x at rest), stepping round what's in the way
      const want = Math.atan2(-dz, dx)
      let heading = want
      const step = Math.min(dist, sp.speed * dt)
      if (sp.move !== 'fly' && !straight) {
        heading = NaN
        for (const off of [0, 0.7, -0.7, 1.4, -1.4]) {
          const a = want + off
          if (w.passable(m.pos.x + Math.cos(a) * 0.4, m.pos.z - Math.sin(a) * 0.4)) {
            heading = a
            break
          }
        }
      }
      if (Number.isNaN(heading)) m.wait = 0.5 // boxed in: stop, then choose again
      else {
        let turn = heading - m.yaw
        turn = Math.atan2(Math.sin(turn), Math.cos(turn))
        m.yaw += turn * Math.min(1, dt * 4)
        m.pos.x += Math.cos(heading) * step * (dist > 0 ? Math.hypot(dx, dz) / dist : 1)
        m.pos.z -= Math.sin(heading) * step * (dist > 0 ? Math.hypot(dx, dz) / dist : 1)
        if (sp.move === 'fly') m.pos.y += (dy / dist) * step
      }
    }
  } else {
    m.target = w.haunt()?.p ?? null
    if (!m.target) m.wait = 2
  }
  const y = sp.move === 'fly' ? m.pos.y + (m.wait > 0 ? 0 : Math.sin(m.t * 5) * 0.08) : w.groundY(m.pos.x, m.pos.z)
  if (sp.move !== 'fly') m.pos.y += (y - m.pos.y) * Math.min(1, dt * 8)
  return { clip, y: sp.move === 'fly' ? y : m.pos.y, arrived }
}
```

- [ ] **Step 4: Replace `jardin/visitors.tsx`:**

```tsx
// PROTOTYPE — a piñata that notices the garden, visits, and moves in if it gets what it wants; any species (species.tsx)
// plays it.
//   away       not here; it comes once the garden has what it notices (and it hasn't just left)
//   visiting   comes in (flying down, or walking in over the hills), goes round the places it likes, a small chip of
//              its wants over it; given them all it moves in, else after a while it leaves, to try again later
//   leaving    heading back out
//   resident   lives here: goes round its places for good
// It gets about as every garden piñata does (wander.ts): flying straight to its spots, walking the ground (never into
// water, stepping round pieces), or walking and swimming. The chip is a row of icons, a few dozen pixels wide at any distance; tapping it (or the piñata) asks for its details,
// which the page shows in its panel rather than over the garden.
import { useMemo, useRef, useState } from 'react'
import { type ThreeEvent, useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import type { AnimControls } from '../paper/AnimPanel'
import type { Facts } from './facts'
import type { GardenerState } from './gardener'
import { type Species, allMet, met } from './species'
import { type Heightfield, SPAN } from './terrain'
import { newWalker, wander, wanderWorld } from './wander'
import s from './Jardin.module.css'

export type Phase = 'away' | 'visiting' | 'leaving' | 'resident'

const VISIT_S = 45
const RETRY_S = 20

/** where a visitor comes in from and leaves to: down from the sky, or over the ground just outside the plot */
export function edgeOf(species: Species, groundY: (x: number, z: number) => number) {
  const a = Math.random() * Math.PI * 2
  const r = species.move === 'fly' ? 24 : SPAN / 2 + 2.5
  const x = Math.cos(a) * r
  const z = Math.sin(a) * r
  return new THREE.Vector3(x, species.move === 'fly' ? 7 : groundY(x, z), z)
}

export function Visitor({
  species,
  facts,
  field,
  blocked,
  phase,
  onPhase,
  onMoveIn,
  onSelect,
  gardener,
}: {
  species: Species
  facts: React.RefObject<Facts | null>
  field: Heightfield
  /** a tile a walker can't cross (a piece stands there) */
  blocked: (x: number, z: number) => boolean
  phase: Phase
  onPhase: (p: Phase) => void
  onMoveIn: (at: THREE.Vector3) => void
  onSelect: () => void
  /** exploring: the gardener, so walking up to a piñata that lives here shows who it is */
  gardener?: GardenerState | null
}) {
  const [near, setNear] = useState(false)
  const group = useRef<THREE.Group>(null)
  const anim = useMemo<AnimControls>(() => ({ playing: true, speed: 1, time: Math.random() * 5, clip: species.clips.idle, values: {}, stats: { triangles: 0, calls: 0 }, wire: false }), [species])
  const st = useRef({ ...newWalker(), phase: 'away' as Phase, visitLeft: 0, cooldown: 1 + Math.random() * 3 })
  const world = useMemo(() => wanderWorld(species, field, blocked, facts), [species, field, blocked, facts])
  const haunt = world.haunt
  /** where it comes in from and leaves to: down from the sky, or over the hills outside the plot */
  const edge = () => edgeOf(species, world.groundY)
  const set = (p: Phase) => {
    st.current.phase = p
    onPhase(p)
  }

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1)
    const g = group.current
    const m = st.current
    const f = facts.current
    if (!g || !f) return

    if (m.phase === 'away') {
      g.visible = false
      m.cooldown -= dt
      if (m.cooldown <= 0 && species.notices(f)) {
        m.pos.copy(edge())
        m.target = haunt()?.p ?? null
        m.visitLeft = VISIT_S
        m.wait = 0
        set('visiting')
      }
      return
    }
    g.visible = true

    if (m.phase === 'visiting') {
      if (allMet(species, f)) {
        onMoveIn(m.pos.clone())
        set('resident')
      } else if ((m.visitLeft -= dt) <= 0) {
        m.target = edge()
        m.wait = 0
        set('leaving')
      }
    }

    const w = wander(m, dt, world, m.phase === 'leaving')
    if (w.arrived && m.phase === 'leaving') {
      m.cooldown = RETRY_S
      set('away')
      return
    }
    anim.clip = w.clip
    g.position.set(m.pos.x, w.y, m.pos.z)
    g.rotation.y = m.yaw
    const close = !!gardener && Math.hypot(gardener.pos.x - m.pos.x, gardener.pos.z - m.pos.z) < 3
    if (close !== near) setNear(close)
  })

  const f = facts.current
  const pick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    onSelect()
  }
  return (
    <group ref={group} visible={false} onClick={pick}>
      <species.Model anim={anim} />
      {phase === 'resident' && near && (
        <Html position={[0, species.chipAt, 0]} center zIndexRange={[5, 0]}>
          <button type="button" className={s.chip2} onClick={onSelect}>
            {species.icon} {species.name} ♥
          </button>
        </Html>
      )}
      {phase === 'visiting' && f && (
        <Html position={[0, species.chipAt, 0]} center zIndexRange={[5, 0]}>
          <button type="button" className={s.chip2} onClick={onSelect} aria-label={`${species.name}: what it wants`}>
            {species.wants.map((w) => (
              <span key={w.label} className={s.want} data-met={met(w, f)}>
                {w.icon}
              </span>
            ))}
          </button>
        </Html>
      )}
    </group>
  )
}
```

- [ ] **Step 5: Create `jardin/Dweller.tsx`.** Its chip button takes its presses natively. R3F listens on the canvas's parent, which a click inside `<Html>` bubbles up to, so without this the park's ground would take a tap on the chip as a tap to walk there. The scratch run found this bug and this code fixes it.

```tsx
// PROTOTYPE — a piñata living in the park's garden, or visiting it (docs/pinata-logic-and-behaviour.md, decisions 62,
// 75, 79 and 83). A resident appears where it was sent from (the gardener's feet) and goes about its places (wander.ts);
// asleep, it goes to a spot of its own and stays there until morning. A visitor comes in over the plot's edge, goes
// about the same way, and when `leaving` heads back out and says it's gone. Over it, a small chip: a resident's mood
// (and, near it or selected, the wants it lacks), a visitor's wants. It tells the page where it is (`where`), for E.
import { useEffect, useMemo, useRef, useState } from 'react'
import { type ThreeEvent, useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import type { Sex } from '../fauna/kinds'
import { PINATAS, type PinataKey } from '../fauna/pinatas'
import type { Mood } from '../mundo/dwellers'
import type { AnimControls } from '../paper/AnimPanel'
import type { Facts } from './facts'
import type { GardenerState } from './gardener'
import { DWELLERS, type Want, met } from './species'
import type { Heightfield } from './terrain'
import { edgeOf } from './visitors'
import { newWalker, wander, wanderWorld } from './wander'
import s from './Jardin.module.css'

/** how near the gardener must be to see a resident's missing wants (m) */
const NEAR = 3
const FACE: Record<Mood, string> = { feliz: '😊', bien: '🙂', triste: '😢' }

/**
 * A button over the canvas whose presses stay off the scene: R3F listens on the canvas's parent, which a click inside
 * <Html> bubbles up to, so the ground behind would take it as a tap to walk there. The press is stopped at the button
 * (natively, before it bubbles) and handled there. A callback ref, as <Html> mounts its button in a root of its own,
 * after this component's effects have run.
 */
function useChipPress(onPress: () => void) {
  const press = useRef(onPress)
  press.current = onPress
  return useMemo(() => {
    const stop = (e: Event) => e.stopPropagation()
    const click = (e: Event) => {
      e.stopPropagation()
      press.current()
    }
    let el: HTMLButtonElement | null = null
    return (next: HTMLButtonElement | null) => {
      el?.removeEventListener('pointerdown', stop)
      el?.removeEventListener('pointerup', stop)
      el?.removeEventListener('click', click)
      el = next
      el?.addEventListener('pointerdown', stop)
      el?.addEventListener('pointerup', stop)
      el?.addEventListener('click', click)
    }
  }, [])
}

export function Dweller({
  id,
  kind,
  sex,
  role,
  from,
  leaving = false,
  asleep = false,
  mood = 'feliz',
  facts,
  field,
  blocked,
  ground,
  gardener,
  selected = false,
  where,
  onSelect,
  onGone,
}: {
  id: number
  kind: PinataKey
  sex: Sex
  role: 'resident' | 'visitor'
  /** where it appears (a visitor with none comes in over the edge; a resident with none, in the plot's middle) */
  from?: THREE.Vector3
  /** a visitor heading out */
  leaving?: boolean
  asleep?: boolean
  mood?: Mood
  facts: React.RefObject<Facts | null>
  field: Heightfield
  blocked: (x: number, z: number) => boolean
  /** the ground off the plot (the park's) */
  ground: (x: number, z: number) => number
  gardener: GardenerState
  selected?: boolean
  /** where each is, by id, kept up to date for the page */
  where: Map<number, THREE.Vector3>
  onSelect: () => void
  onGone?: () => void
}) {
  const species = DWELLERS[kind]
  const info = PINATAS[kind]
  const group = useRef<THREE.Group>(null)
  const anim = useMemo<AnimControls>(() => ({ playing: true, speed: 1, time: Math.random() * 5, clip: species.clips.idle, values: {}, stats: { triangles: 0, calls: 0 }, wire: false }), [species])
  const world = useMemo(() => wanderWorld(species, field, blocked, facts, ground), [species, field, blocked, facts, ground])
  const m = useMemo(() => {
    const w = newWalker()
    w.pos.copy(from ?? (role === 'visitor' ? edgeOf(species, world.groundY) : new THREE.Vector3()))
    return w
    // where it starts is decided once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const home = useRef<THREE.Vector3 | null>(null)
  const out = useRef<THREE.Vector3 | null>(null)
  const [near, setNear] = useState(false)
  useEffect(() => () => void where.delete(id), [where, id])

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1)
    const g = group.current
    if (!g) return
    if (leaving) {
      // back out the way it came
      if (!out.current) {
        out.current = edgeOf(species, world.groundY)
        m.target = out.current
        m.wait = 0
      }
    } else if (asleep) {
      // to its spot for the night, and still there till morning
      if (!home.current) {
        home.current = world.haunt()?.p ?? m.pos.clone()
        m.target = home.current
        m.wait = 0
      }
    } else if (home.current) {
      home.current = null
      m.wait = 0
      m.target = null
    }
    const w = wander(m, dt, world, leaving)
    if (w.arrived && leaving) return onGone?.()
    if (w.arrived && asleep) m.wait = Infinity
    anim.clip = w.clip
    g.position.set(m.pos.x, w.y, m.pos.z)
    g.rotation.y = m.yaw
    where.set(id, m.pos)
    const close = Math.hypot(gardener.pos.x - m.pos.x, gardener.pos.z - m.pos.z) < NEAR
    if (close !== near) setNear(close)
  })

  const chip = useChipPress(onSelect)
  const f = facts.current
  const lacking: Want[] = f ? species.wants.filter((w) => !met(w, f)) : []
  const pick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    onSelect()
  }
  return (
    <group ref={group} onClick={pick}>
      <group scale={info.scale}>
        <species.Model anim={anim} sex={sex} />
      </group>
      <Html position={[0, species.chipAt * info.scale, 0]} center zIndexRange={[5, 0]}>
        <button ref={chip} type="button" className={s.chip2} aria-label={`${info.name}: ${role === 'visitor' ? 'what it wants' : 'how it is'}`}>
          {role === 'visitor' ? (
            f &&
            species.wants.map((w) => (
              <span key={w.label} className={s.want} data-met={met(w, f)}>
                {w.icon}
              </span>
            ))
          ) : (
            <>
              <span>{asleep ? '💤' : FACE[mood]}</span>
              {(near || selected) &&
                lacking.map((w) => (
                  <span key={w.label} className={s.want} data-met={false}>
                    {w.icon}
                  </span>
                ))}
            </>
          )}
        </button>
      </Html>
    </group>
  )
}
```

- [ ] **Step 6: Run the checks.** The tsc grep should print nothing, and `pnpm test:fauna` should give `ℹ pass 176`.

- [ ] **Step 7: See the jardín's visitors as before.** Open `http://localhost:3003/prototype/jardin`, in the Browser pane or headless (Playwright-core Chrome on the GPU, following `scripts/parque/shots.mjs`, from a temp script in your scratch directory). B to edit. Place a comedero (4), a tree (2) and a nopal (3), then wait: a gallo walks in over the plot's edge, goes about its places, and the panel shows it "de visita" with its wants. No console errors apart from the dev server's own.

- [ ] **Step 8: Commit.** Replace `<what the jardín check showed>` in the message with a few words on what you saw.

```bash
git add src/pinata/prototype/jardin/wander.ts src/pinata/prototype/jardin/Dweller.tsx src/pinata/prototype/jardin/facts.ts src/pinata/prototype/jardin/species.tsx src/pinata/prototype/jardin/visitors.tsx
git commit -m "Jardín: garden piñatas get about one way (wander.ts), the jardín's visitors and the park's residents alike; the facts count what's sown and the park's cempasúchil crops in bloom; the conejo and the venado have garden wants; a Dweller draws a resident (asleep at night, its mood over it) or a visitor (its wants) in the park, its chip's presses kept off the scene; <what the jardín check showed>

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Residents and visitors in the park

**Files:**
- Create: `src/pinata/prototype/parque/GardenLife.tsx`
- Modify (whole file below): `src/pinata/prototype/parque/faunaGame.tsx`, `src/pinata/prototype/parque/Hands.tsx`, `src/pinata/prototype/parque/Hands.module.css`
- Modify (lines): `src/pinata/prototype/parque/plot.tsx`
- Patch: `src/pinata/prototype/parque/Park.tsx`, applied both to the working file and to a HEAD copy that you stage
- Modify: `docs/pinata-logic-and-behaviour.md`, `docs/game-vision.md`

**Interfaces:**
- Consumes: everything above.
- Produces:
  - `FaunaGame` gains `life`, `facts`, `where`, `spawn` and `leaving`. There's also `VISITOR` (-1), `readParkGarden(game, pp, now)` and `window.__game` (dev).
  - `NEAR_PLOT` and `atGarden(x, z)` move to `plot.tsx`, and Park uses them.
  - `GardenDwellers({ game, pp, gardener, clock, ground, selected, onSelect })`.
  - `Hands({ game, resident, onResident })`.

What changes in the game:
- **Twice a second:** the garden's facts are read, and the visitor may move in. It gets a card with rolled genes, its portrait comes from the `Portraits` queue, and the chip says "¡La Cerda se mudó a tu jardín!".
- **At a new day, before the day turns over:** the residents eat (`gardenPantry`) and are counted. Those who leave are sent away and the chip says so; a warning comes a day earlier. The day's visitor is chosen.
- **Saving:** the life is saved with the garden.
- **The inventory:**
  - the bag gets "✋ Nada (manos libres)";
  - a card gets "Soltar en el jardín": at the garden, with room, and not already there; the piñata steps out at the gardener's feet;
  - tapping a resident's chip shows its details: its mood, its wants ✓/○ (with "ate this morning" and "no rival"), the days left while it's unhappy, its genes, and "Guardar en baraja".

- [ ] **Step 1: `parque/plot.tsx`.** After `export const POT_GROW_H = 24`, add:

```ts
/** how near the plot's edge the gardener must be to edit it or send a card to it (m) */
export const NEAR_PLOT = 5
/** whether the gardener is at the garden (on the plot or within NEAR_PLOT of it) */
export const atGarden = (x: number, z: number) => Math.max(Math.abs(x), Math.abs(z)) < PLOT / 2 + NEAR_PLOT
```

- [ ] **Step 2: Replace `parque/faunaGame.tsx`:**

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
// be on its way, and the comedero is refilled.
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
  /** a visitor on its way out (its time up, or no room for it), until it's gone over the edge */
  leaving: { kind: PinataKey } | null
}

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
      const where = new Map<number, THREE.Vector3>()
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
        residents: {
          near: () => life.residents.flatMap((r) => {
            const p = where.get(r.id)
            return p ? [{ id: r.id, x: p.x, z: p.z }] : []
          }),
          fold: (id) => void life.fold(id),
        },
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
      const made: FaunaGame = { sim, partida, pickups, saver, store, feeding, caught, life, facts: { current: null }, where, spawn: new Map(), leaving: null }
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
      const moving = v ? life.tick(now, allMet(DWELLERS[v.kind], f)) : null
      if (v && moving === 'moveIn') {
        const at = game.where.get(VISITOR) ?? new THREE.Vector3()
        const card = moveInCard(v.kind, sim.population.nextId++, rng(now * 7919), clock.day, at)
        if (life.moveIn(card)) {
          partida.deck.push(card)
          game.spawn.set(card.id, at.clone())
          feeding.say(`¡${card.name} se mudó a tu jardín!`)
        } else {
          game.leaving = { kind: v.kind }
          feeding.say(`${PINATAS[v.kind].name}: no room in the garden`)
        }
      } else if (v && moving === 'leave') game.leaving = { kind: v.kind }
    }
    if (clock.day > partida.day) {
      const f = facts.current ?? readParkGarden(game, pp, now)
      const r = life.dawn(clock.day, {
        pantry: gardenPantry({ sim, plot: pp.plot, now, inPlot, blooms: f.blooms, pond: f.pond }),
        met: (x) => allMet(DWELLERS[x.kind], f),
        notices: (k) => DWELLERS[k].notices(f),
      })
      for (const x of r.left) sendAway(x, { deck: partida.deck, bag: partida.bag, remember: (m) => sim.population.memory.set(m.id, m) })
      if (r.left.length) feeding.say(`${r.left.map((x) => PINATAS[x.kind].name).join(', ')} left the garden`)
      else if (r.warned.length) feeding.say(`${r.warned.map((x) => PINATAS[x.kind].name).join(', ')} will leave tomorrow unless it gets what it wants`)
      partida.newDay(clock.day, pickups, sim)
      fillComedero(sim, feeding.game.comedero, COMEDERO)
    }
    feeding.tick(Math.min(dt, 0.1))
    partida.save(saver, { hours: clock.hours, pickups, sim, garden: { ...gardenSave(pp), life: life.toJSON() } })
    void saver.tick(Math.min(dt, 0.1))?.catch((e) => console.warn('save failed', e))
  })
  return null
}
```

- [ ] **Step 3: Create `parque/GardenLife.tsx`:**

```tsx
// PROTOTYPE — the piñatas living in the park's garden, and its visitor, drawn (docs/pinata-logic-and-behaviour.md,
// decisions 62, 75, 79 and 83): a Dweller (../jardin/Dweller.tsx) for each resident (asleep from dusk to morning, its
// mood over it), one for the visitor while it's here (its wants over it), and one for a visitor on its way out. Redrawn
// four times a second, as the game's life changes.
import { useEffect, useState } from 'react'
import type { DayClock } from '../cielo/clock'
import { Dweller } from '../jardin/Dweller'
import type { GardenerState } from '../jardin/gardener'
import { DWELLERS, allMet } from '../jardin/species'
import { asleepAt } from '../mundo/dwellers'
import { type FaunaGame, VISITOR } from './faunaGame'
import type { ParkPlot } from './plot'

export function GardenDwellers({
  game,
  pp,
  gardener,
  clock,
  ground,
  selected,
  onSelect,
}: {
  game: FaunaGame
  pp: ParkPlot
  gardener: GardenerState
  clock: DayClock
  ground: (x: number, z: number) => number
  selected: number | null
  onSelect: (id: number) => void
}) {
  const [, redraw] = useState(0)
  useEffect(() => {
    const id = setInterval(() => redraw((n) => n + 1), 250)
    return () => clearInterval(id)
  }, [])
  const { life, facts, where, spawn } = game
  const f = facts.current
  const now = clock.day * 24 + clock.hours
  const asleep = asleepAt(clock.hours)
  const v = life.visit
  const common = { facts, field: pp.field, blocked: pp.plot.blocked, ground, gardener, where }
  return (
    <group userData={{ perf: 'piñatas' }}>
      {life.residents.map((r) => (
        <Dweller
          key={r.id}
          id={r.id}
          kind={r.kind}
          sex={r.sex}
          role="resident"
          from={spawn.get(r.id) ?? where.get(r.id)}
          asleep={asleep}
          mood={life.mood(r, f ? allMet(DWELLERS[r.kind], f) : true)}
          selected={selected === r.id}
          onSelect={() => onSelect(r.id)}
          {...common}
        />
      ))}
      {v && life.visiting(now) && <Dweller key={`v${v.at}`} id={VISITOR} kind={v.kind} sex="hembra" role="visitor" onSelect={() => undefined} {...common} />}
      {game.leaving && (
        <Dweller
          key="leaving"
          id={VISITOR}
          kind={game.leaving.kind}
          sex="hembra"
          role="visitor"
          from={where.get(VISITOR)}
          leaving
          onSelect={() => undefined}
          onGone={() => void (game.leaving = null)}
          {...common}
        />
      )}
    </group>
  )
}
```

- [ ] **Step 4: Replace `parque/Hands.tsx`:**

```tsx
// PROTOTYPE — the gardener's hands on screen (docs/pinata-logic-and-behaviour.md, decisions 34, 42, 43 and 50): the chip
// at the bottom showing what's in the hand (tap it for the inventory, swipe it or press Q for the next thing in the
// bag), the E / R / G buttons beside it on a phone (E: the useful thing within reach, R held: hold the food out, G:
// throw it), the keys on a keyboard (and I for the inventory), a line for what just happened, and the inventory: the
// bag (and an empty hand), and the deck of Lotería cards with each piñata's portrait and details, where a card can be
// sent to live in the garden (at the garden, with room). And a resident's details when one is picked (decision 79): how
// it is, what it wants and lacks, the days left if it's unhappy, its genes, and folding it back into its card. Reads
// the game four times a second.
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { PINATAS } from '../fauna/pinatas'
import { DWELLERS, allMet, met } from '../jardin/species'
import { CAP, type Mood } from '../mundo/dwellers'
import type { Card } from '../fauna/deck'
import { TEMPERAMENT } from '../fauna/stats'
import { ITEMS, ITEM_INFO, type ItemKey } from '../mundo/items'
import type { FaunaGame } from './faunaGame'
import { atGarden } from './plot'
import s from './Hands.module.css'

/** how far a swipe on the chip must go to cycle (px), and how long a message stays (s) */
const SWIPE = 30
const SAID_S = 2.5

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
          <b>{card.name}</b> · {PINATAS[card.kind].type} · caught on day {card.caught.day}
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

and append this to `parque/Hands.module.css`:

```css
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
```

  Then run `node scripts/css-types.mjs`. Stage only `parque/Hands.module.css.d.ts`, which gains `readonly "wants": string`.

- [ ] **Step 5: Patch `parque/Park.tsx`.** Save this as `park.patch` in your scratch directory:

```diff
--- a/src/pinata/prototype/parque/Park.tsx
+++ b/src/pinata/prototype/parque/Park.tsx
@@ -9,7 +9,8 @@
 // (../edificios/Landmark.tsx), lit at night; round each one a zone (../edificios/zone.ts) hands the gardener to Rapier's
 // walker (stairs, rides, rails, Space jumps), whose physics loads only once the gardener first comes near.
 // The garden at the park's origin (plot.tsx): with the game on (?fauna=1) it's the save's, and B near it edits it with
-// the jardín's tools (the camera over the plot, the hands' keys off); its pots and crops grow on the game's days.
+// the jardín's tools (the camera over the plot, the hands' keys off); its pots and crops grow on the game's days, and
+// the piñatas living there (and the day's visitor) go about it (GardenLife.tsx); tapping one shows its details.
 import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
 import { Canvas, useFrame, useThree } from '@react-three/fiber'
 import { OrbitControls } from '@react-three/drei'
@@ -43,11 +44,12 @@
 import { Edge } from './edge'
 import { CardFlights } from './CardFlight'
 import { FaunaGameLoop, useFaunaGame } from './faunaGame'
+import { GardenDwellers } from './GardenLife'
 import { FlyCam } from './fly'
 import { Hands } from './Hands'
 import { ParkGrass } from './parkGrass'
 import { PickupsView } from './PickupsView'
-import { PARK_TOOLS, PlotView, useParkPlot } from './plot'
+import { PARK_TOOLS, PlotView, atGarden, useParkPlot } from './plot'
 import { Portraits } from './Portraits'
 import { type ParkGround as ParkGroundMaterial, type ParkGroundUniforms, parkGroundMaterial } from './groundMaterial'
 import { BEACH, type GroundMap } from './groundMap'
@@ -179,6 +181,8 @@
     [height, ground, zones, trunks],
   )
   const [picked, setPicked] = useState<number | null>(null)
+  // the piñata living in the garden whose details are open
+  const [resident, setResident] = useState<number | null>(null)
   const [labels, setLabels] = useState(true)
   const bare = (x: number, z: number, chance: number) =>
     !ground.contains(x, z) ||
@@ -228,7 +232,7 @@
   const toggleEdit = () => {
     if (!game || bench) return
     if (edit) return setEdit(false)
-    if (Math.max(Math.abs(gardener.pos.x), Math.abs(gardener.pos.z)) < PLOT / 2 + NEAR_PLOT) {
+    if (atGarden(gardener.pos.x, gardener.pos.z)) {
       setFly(false)
       // a tap's goal from before would set off again on leaving the garden
       gardener.goal = null
@@ -283,6 +287,7 @@
         </group>
         {game && <Fauna sim={game.sim} gardener={gardener} ground={groundAt} walkable={(x, z) => world.walkable(x, z) && !pp.plot.blocked(x, z) && !(inPlot(x, z) && pp.field.at(x, z) < WATER + 0.04)} selected={picked} onSelect={setPicked} labels={labels} />}
         {game && <FaunaGameLoop game={game} clock={clock} pp={pp} />}
+        {game && <GardenDwellers game={game} pp={pp} gardener={gardener} clock={clock} ground={height} selected={resident} onSelect={setResident} />}
         {game && <PickupsView game={game} gardener={gardener} ground={groundAt} />}
         {game && <CardFlights game={game} gardener={gardener} />}
         {game && <Portraits deck={game.partida.deck} />}
@@ -313,7 +318,7 @@
       </div>
       {!bench && <DayPanel clock={clock} speed={pace} onSpeed={setPace} />}
       <PerfPanel perf={perf} />
-      {game && !bench && !edit && <Hands game={game} />}
+      {game && !bench && !edit && <Hands game={game} resident={resident} onResident={setResident} />}
       {game && !bench && (
         <div className={js.bar} role="toolbar" aria-label="Garden">
           <button type="button" className={js.slot} data-mode onClick={toggleEdit}>
@@ -330,9 +335,6 @@
   )
 }
 
-/** how near the plot's edge the gardener must be for B to edit it (m) */
-const NEAR_PLOT = 5
-
 /** the garden's clock kept up with the day's: game hours since the first day */
 function GardenClock({ clock, out }: { clock: { day: number; hours: number }; out: React.RefObject<number> }) {
   useFrame(() => void (out.current = clock.day * 24 + clock.hours))
```

  Apply it to the working file with `patch -p1 < <scratch>/park.patch`. It applies cleanly beside the other session's fog lines.

- [ ] **Step 6: Run the checks.** The tsc grep for `fauna/|mundo/|parque/|jardin/` should print nothing, and `pnpm test:fauna` should give `ℹ pass 176`.

- [ ] **Step 7: See it in the park.** Open `http://localhost:3003/prototype/parque?fauna=1`, in the Browser pane or headless. There are dev handles: `__game`, `__gardener` and `__cielo`. To pass a day, use `__cielo.set(23.99)`, then after a moment `__cielo.set(0.5)`, or the panel's Next day. Check each of these:
  - **A visitor:** pass days until `__game.life.visit` is set, then `__cielo.set(10)`. It walks in over the plot's edge with its wants over it. Given its wants (the preset has what the monarca and the gallo want; the cerdo needs dug soil by the water), it moves in: its card joins the deck with a portrait, and the chip says so.
  - **A resident:** it goes about the plot with 😊 over it. Tapping the chip opens its details: mood, wants ✓, genes. The gardener doesn't walk off (`__gardener.goal` stays null). "Guardar en baraja" folds it back.
  - **Sending and folding:** bag → Baraja → its card → "Soltar en el jardín" (at the garden) makes it step out at the gardener's feet. Away from the garden, the button says to walk there. "✋ Nada", then E next to it, folds it back.
  - **Leaving:** take away something it wants (remove the comedero for a gallo or cerdo) and pass two days. The chip says it left, its card has gone from the deck, and a blank card is back in the bag. A caught gallo is in `__game.sim.population.memory` with trust 50.
  - **Sleeping:** `__cielo.set(21)`. The residents go to a spot and show 💤; at `__cielo.set(8)` they're about again.
  - **The save:** reload after 4 s, and the residents come back.
  - **Phone:** at 375×812, the details panel fits.
  - **Performance:** with 3 or more residents in view, note fps, triangles and draw calls (P). `?bench=1` still finishes.
  - **Console:** no errors apart from the dev server's own.

  Take screenshots: a visitor with its wants, a resident's details, and the deck with a moved-in card.

- [ ] **Step 8: The docs.**
  - In `docs/pinata-logic-and-behaviour.md`, after the 2b-1 "Seen in the browser" paragraph, add two paragraphs:
    - **Built (part 2b-2):** the registry of every piñata with a card (58–61), the garden's life (residents, eating, mood, rivals, leaving, the visitor a day), E and the deck to fold and send, a resident's details, the shared way of getting about, and this plan's path.
    - **Seen in the browser:** what Step 7 showed, with its perf numbers.
  - In `docs/game-vision.md` §4, set step 2's status to `prototyping (§5): the garden in the park, edited, saved and grown; piñatas living in it (sent from the deck, or visitors that move in, one a day), with wants, mood and food — parts 2b-1 and 2b-2 of [pinata-logic-and-behaviour.md](pinata-logic-and-behaviour.md); next: levels and raiders (part 2b-3), then growing the garden`.

- [ ] **Step 9: Commit.** Stage `Park.tsx` from a HEAD copy with only the patch applied (`<scratch>` is your scratch directory, where `park.patch` is), and replace `<what Step 7 showed, and the perf numbers>` in the message:

```bash
F=src/pinata/prototype/parque/Park.tsx
T=$(mktemp -d)
mkdir -p "$T/$(dirname $F)"
git show HEAD:$F > "$T/$F"
(cd "$T" && patch -p1 < <scratch>/park.patch)
git update-index --cacheinfo 100644,$(git hash-object -w "$T/$F"),$F
git diff --cached -- $F | grep -ci fog
git add src/pinata/prototype/parque/faunaGame.tsx src/pinata/prototype/parque/GardenLife.tsx src/pinata/prototype/parque/Hands.tsx src/pinata/prototype/parque/Hands.module.css src/pinata/prototype/parque/Hands.module.css.d.ts src/pinata/prototype/parque/plot.tsx docs/pinata-logic-and-behaviour.md docs/game-vision.md
git commit -m "Parque: piñatas living in the garden — a card sent there from the deck steps out at the gardener's feet, E with an empty hand or its panel folds it back, each goes about the plot with its mood over it and sleeps at night, eats from the garden each new day and leaves after two unhappy days (its card back blank); one visitor a day comes in over the edge and, given its wants, moves in with its own card and portrait; a resident's details (mood, wants, food, rivals, days left, genes); <what Step 7 showed, and the perf numbers>

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

  The fog count must print `0`: the staged `Park.tsx` diff holds only the patch's lines.

- [ ] **Step 10: Hand it to the user** with `http://localhost:3003/prototype/parque?fauna=1`. Ask them:
  - whether a visitor a day feels right;
  - whether the moods read at a glance;
  - whether residents leaving after two days is too harsh.

  Record the answers in the doc.

---

## After this

- **2b-3, levels and raiders:**
  - the gardener's experience and levels;
  - `DawnCtx.unlocked` gating the garden kinds in `ATTRACTS` order;
  - wild levels with scaled stats and slower trust;
  - raiders coming for ripe crops.
- **Part 3, fighting:** residents killed in the plot, and a companion fainting.
- **Found while building this and left for later:**
  - The jardín's visitor chips have the same click-through as the park's had: a tap on a chip there also walks the gardener in explore mode. `Dweller`'s `useChipPress` could serve both.
  - A resident loaded from the save appears in the middle of the plot rather than where it was.
  - The visitor's model is always the hembra.
