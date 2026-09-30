// PROTOTYPE — a piñata's stats (docs/pinata-logic-and-behaviour.md, decisions 2, 3 and 15): temperament decides how it
// acts on the map, body how it fights. Every kind has a value for every stat (kinds.ts); each individual varies ±% round
// its kind, and those values are its genes, which breeding will pass on later (decision 6).
import { type Rng, spread } from './rng.ts'

export const TEMPERAMENT = ['boldness', 'curiosity', 'aggression', 'sociability', 'vigilance', 'appetite'] as const
export type TemperamentKey = (typeof TEMPERAMENT)[number]
/** each 0–1 */
export type Temperament = Record<TemperamentKey, number>

export const BODY = ['health', 'speed', 'strength', 'toughness'] as const
export type BodyKey = (typeof BODY)[number]
/** health in hit points, speed its running pace (m/s), strength and toughness factors round 1 */
export type Body = Record<BodyKey, number>

export interface Genes {
  temperament: Temperament
  body: Body
}

/** the two catching values, tuned by hand per kind (decision 15) */
export interface Catching {
  /** the share of its health at or under which it's dazed (0–1) */
  dazeAt: number
  /** how long the daze lasts (s) */
  dazeSeconds: number
}

/** how far an individual strays from its kind: ±15% */
export const VARIANCE = 0.15

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x))

/** an individual's genes: its kind's values, each times 1 ± `variance`; temperament stays within 0–1 */
export function vary(base: Genes, r: Rng, variance = VARIANCE): Genes {
  const temperament = {} as Temperament
  for (const k of TEMPERAMENT) temperament[k] = clamp01(base.temperament[k] * spread(r, variance))
  const body = {} as Body
  for (const k of BODY) body[k] = base.body[k] * spread(r, variance)
  return { temperament, body }
}
