// PROTOTYPE — the game being played (docs/pinata-logic-and-behaviour.md, decisions 36–45): the gardener's bag, the deck
// of caught piñatas, what each area thinks of them, the remembered piñatas, the day, today's pickups and the garden
// (decision 56: kept raw here, checked and laid down by the page, which knows its ground) — loaded from the Store when
// the park opens and handed to the Saver as they change. The meta also holds the experience, the candy and the hearts
// of the gardener. A new day fades the areas, puts the pickups back, clears the food left on
// the ground and makes the remembered piñatas whole.
import { type Card, normalizeDeck, normalizeGenes } from '../fauna/deck.ts'
import { KINDS } from '../fauna/kinds.ts'
import type { FaunaSim } from '../fauna/sim.ts'
import { rememberOf, type Remembered } from '../fauna/wild.ts'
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
  /** the gardener's candy (from bursts, decision 99) */
  candy?: number
  /** the hearts of the gardener (decision 100). If absent, they are full */
  hearts?: number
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
    // hurt when it went: kept while it's some health and less than all of it
    const hp = genes && num(m.hp) && m.hp > 0 && m.hp < genes.body.health ? { hp: m.hp } : {}
    if (genes) out.push({ id: m.id, kind: m.kind, sex: m.sex, level, genes, trust: Math.max(0, Math.min(100, m.trust)), tamed: m.tamed === true, ...hp, home: { x: m.home.x, z: m.home.z } })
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
  /** the gardener's candy */
  candy = 0
  /** the saved hearts of the gardener, or null if they are full */
  hearts: number | null = null

  /** reads the save; a missing or older one leaves a new game */
  async load(store: Store) {
    const meta = (await store.get('meta')) as Partial<Meta> | undefined
    if (!meta || meta.version !== SAVE_VERSION) return
    this.day = num(meta.day) ? Math.max(0, Math.floor(meta.day)) : 0
    this.hours = num(meta.hours) ? ((meta.hours % 24) + 24) % 24 : START_HOURS
    this.progress.xp = num(meta.xp) ? Math.max(0, Math.floor(meta.xp)) : 0
    this.candy = num(meta.candy) ? Math.max(0, Math.floor(meta.candy)) : 0
    this.hearts = num(meta.hearts) && meta.hearts > 0 ? meta.hearts : null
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
    saver.put('meta', { version: SAVE_VERSION, day: this.day, hours: now.hours, nextId: Math.max(this.nextId, now.sim?.population.nextId ?? 1), xp: this.progress.xp, candy: this.candy, ...(this.hearts === null ? {} : { hearts: this.hearts }) } satisfies Meta)
    saver.put('bag', this.bag)
    saver.put('deck', this.deck)
    saver.put('areas', this.areas.toJSON())
    saver.put('pickups', now.pickups.toJSON())
    saver.put('comedero', { ...this.comedero })
    if (now.garden) saver.put('garden', now.garden)
    if (now.sim) {
      // the ones in sight are remembered as they are now, with those already out of sight
      const seen = now.sim.wilds.filter((w) => w.touched).map(rememberOf)
      saver.put('remembered', [...now.sim.population.memory.values(), ...seen])
    }
  }

  /** the clock passed into `day`: areas fade by the days gone, pickups come back, food on the ground goes, and the
   * remembered piñatas are whole again */
  newDay(day: number, pickups: Pickups, sim: FaunaSim | null) {
    if (day <= this.day) return
    this.areas.fadeDay(day - this.day)
    this.day = day
    this.comedero = { day, left: COMEDERO }
    pickups.newDay(day)
    sim?.clearGround()
    sim?.population.healMemory()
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
    this.candy = 0
    this.hearts = null
  }
}
