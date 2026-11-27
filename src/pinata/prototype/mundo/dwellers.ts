// PROTOTYPE — the piñatas that live in the garden, and the one that visits (docs/pinata-logic-and-behaviour.md, decisions
// 59, 60, 62–65, 67, 75–77, 81 and 83). A resident is a card sent to the garden (or a visitor that moved in): at most
// CAP live there, more than one of a kind allowed. Each dawn it eats one of its foods from the garden (the comedero's
// maíz, a ripe crop, food thrown down; nectar while something blooms; pond food while there's water), and it's unhappy
// if that failed, if the garden lacks one of its wants, or if a rival lives there; unhappy LEAVE_DAYS dawns running, it
// leaves. At most one visitor comes a day: each garden kind that notices the garden, and doesn't live there, has a
// chance, and the first to take it arrives at ARRIVES and stays VISIT_HOURS; given all its wants meanwhile, it moves in.
// Times are game hours (DayClock.day × 24 + its hours). A resident that leaves goes back to being wild if it was caught
// (remembered in its old area, at trust TRUST_LEFT) and its card turns back into a blank one. The gardener's bat hits
// residents too (decisions 102, 103 and 113): each hit is a beating, the first in a day an unhappy day on the spot and each its boldness down for
// good, and the FOLD_HITS-th in a day folds it back into its card to rest until the next day. A timid resident (boldness
// under TIMID) wants cover in the garden as well. Pure: the page says what's wanted and met, and provides the food.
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
  /** the gardener's hits on it today (a new dawn clears them) */
  hits: number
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
  if (card!.kind in KINDS) o.remember({ id: card!.id, kind: card!.kind as keyof typeof KINDS, sex: card!.sex, level: card!.level, genes: card!.genes, trust: TRUST_LEFT, tamed: true, home: { x: card!.caught.x, z: card!.caught.z } })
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
    this.residents.push({ id: card.id, kind: card.kind, sex: card.sex, unhappy: 0, fed: true, hits: 0 })
    return true
  }

  /** a resident folded back into its card (or leaving): it no longer lives there */
  fold(id: number): Resident | null {
    const r = this.residents.find((x) => x.id === id) ?? null
    if (r) this.residents = this.residents.filter((x) => x !== r)
    return r
  }

  /** the gardener's bat hit resident `id`: the first hit in a day counts an unhappy day on the spot, and the
   * FOLD_HITS-th hit today folds it back into its card (`folded`); null if it doesn't live here (the page lowers its card's boldness, `beaten`) */
  beat(id: number): { resident: Resident; folded: boolean } | null {
    const r = this.residents.find((x) => x.id === id)
    if (!r) return null
    if (r.hits === 0) r.unhappy++
    r.hits++
    const folded = r.hits >= FOLD_HITS
    if (folded) this.fold(id)
    return { resident: r, folded }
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
   * is chosen (none while one is still here; one whose time ran out, unseen, is gone); a beating yesterday sticks */
  dawn(day: number, ctx: DawnCtx): DawnResult {
    const none: DawnResult = { left: [], warned: [], happy: [], visit: null }
    if (day <= this.day) return none
    this.day = day
    for (const r of this.residents) {
      r.fed = feed(r.kind, ctx.pantry)
    }
    for (const r of this.residents) {
      if (ctx.met(r) && r.fed && !this.rival(r)) {
        // garden is happy: clear unhappy only if not beaten today
        if (r.hits === 0) r.unhappy = 0
      } else {
        // garden not happy: increment unhappy
        r.unhappy = r.unhappy + 1
      }
      r.hits = 0
    }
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
      const whole = (v: unknown) => (num(v) ? Math.max(0, Math.floor(v)) : 0)
      this.residents.push({ id: x.id, kind: x.kind, sex: x.sex, unhappy: whole(x.unhappy), fed: x.fed !== false, hits: whole(x.hits) })
    }
    const v = r.visit as Partial<Visit> | null | undefined
    this.visit = v && isPinata(v.kind) && num(v.at) && num(v.until) ? { kind: v.kind, at: v.at, until: v.until } : null
    this.day = num(r.day) ? Math.floor(r.day) : -1
  }
}
