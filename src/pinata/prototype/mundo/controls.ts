// PROTOTYPE — what the gardener's buttons do (docs/pinata-logic-and-behaviour.md, decisions 33, 42, 43, 49, 54, 62, 69 and
// 122), as pure choices the page acts on: E does the most useful thing within reach (throw a blank card at a tame or
// dazed piñata, sow the seeds in hand on the free tile ahead, pick up what's lying there, harvest a ripe crop, take the
// comedero's maíz, fold a piñata living in the garden back into its card with an empty hand, or shake a tree that bears
// food); Q cycles what's in the hand through what the bag holds. R (hold out) and G (throw) need no choosing.
import { type Bag, ITEMS, type ItemKey, isSeed } from './items.ts'

/** how near things must be for E (m) */
export const REACH = { pick: 1.5, card: 2.5, harvest: 1.5, comedero: 1.5, shake: 2, catch: 3, fold: 1.5 }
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
  /** the blank cards in the bag */
  cards: number
  /** pickups still lying about, with their ids */
  pickups: readonly (Near & { id: string; item?: ItemKey })[]
  /** the piñatas a card catches now (tame, or dazed in a fight), with their ids */
  catchable: readonly (Near & { id: number })[]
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

/** what E does here, or null for nothing in reach: a card thrown at a tame or dazed piñata first (with a blank card in the bag),
 * the seeds sown on the free tile ahead (with seeds in hand), then the nearest pickup, the nearest ripe crop that gives
 * food, the comedero's maíz, a resident folded back into its card (with nothing in hand), a cempasúchil in bloom
 * (last: harvesting it takes the flower), the nearest food tree */
export function chooseE(c: ReachCtx): Action | null {
  if (c.cards > 0) {
    const w = nearest(c.at, c.catchable, REACH.catch)
    if (w) return { kind: 'catch', id: w.id }
  }
  if (c.sow && c.hand && isSeed(c.hand)) return { kind: 'sow', tx: c.sow.tx, tz: c.sow.tz }
  const p = nearest(c.at, c.pickups.filter((k) => k.item === 'carta' || dist(c.at, k) <= REACH.pick), REACH.card)
  if (p) return { kind: 'pick', id: p.id }
  const crops = c.crops ?? []
  const food = nearest(c.at, crops.filter((k) => k.food), REACH.harvest)
  if (food) return { kind: 'harvest', id: food.id }
  if (c.comedero && c.comedero.left > 0 && dist(c.at, c.comedero) <= REACH.comedero) return { kind: 'comedero' }
  if (c.hand === null) {
    const r = nearest(c.at, c.residents ?? [], REACH.fold)
    if (r) return { kind: 'fold', id: r.id }
  }
  const flower = nearest(c.at, crops, REACH.harvest)
  if (flower) return { kind: 'harvest', id: flower.id }
  const t = nearest(c.at, c.trees, REACH.shake)
  if (t) return { kind: 'shake', tree: t.t }
  return null
}

/** how far to each side of where the gardener faces R looks for a piñata to throw at (the cosine of 60°) */
export const AHEAD_COS = 0.5

/** the nearest of `list` within `range` m and ahead of a gardener at `at` facing `yaw` */
export function nearestAhead<T extends Near>(at: Near, yaw: number, list: readonly T[], range: number): T | null {
  const ahead = list.filter((o) => (o.x - at.x) * Math.cos(yaw) - (o.z - at.z) * Math.sin(yaw) >= dist(at, o) * AHEAD_COS)
  return nearest(at, ahead, range)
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
