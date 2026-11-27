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
