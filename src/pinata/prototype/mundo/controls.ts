// PROTOTYPE — what the gardener's buttons do (docs/pinata-logic-and-behaviour.md, decisions 33, 42, 43, 49 and 54),
// as pure choices the page acts on: E does the most useful thing within reach (throw a blank card at a tame piñata,
// pick up what's lying there, take the comedero's maíz, or shake a tree that bears food); Q cycles what's in the hand
// through what the bag holds. R (hold out) and G (throw) need no choosing.
import { type Bag, ITEMS, type ItemKey } from './items.ts'

/** how near things must be for E (m) */
export const REACH = { pick: 1.5, comedero: 1.5, shake: 2, catch: 3 }
/** how far ahead a throw lands (m) */
export const THROW_DIST = 4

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
}

export type Action =
  | { kind: 'catch'; id: number }
  | { kind: 'pick'; id: string }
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
 * then the nearest pickup, the comedero's maíz, the nearest food tree to shake */
export function chooseE(c: ReachCtx): Action | null {
  if (c.hand === 'carta') {
    const w = nearest(c.at, c.tame, REACH.catch)
    if (w) return { kind: 'catch', id: w.id }
  }
  const p = nearest(c.at, c.pickups, REACH.pick)
  if (p) return { kind: 'pick', id: p.id }
  if (c.comedero && c.comedero.left > 0 && dist(c.at, c.comedero) <= REACH.comedero) return { kind: 'comedero' }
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
