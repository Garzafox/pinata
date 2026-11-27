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
