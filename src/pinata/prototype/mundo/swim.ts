// PROTOTYPE — the gardener in the park's water. The water is painted flat on the ground (../parque/groundMaterial.ts),
// so there is no bed: depth is the distance into the water from the shore, and the body sinks through the ground, which
// hides what is under the water line.
import { WATER } from '../jardin/terrain.ts'

export type Water = 'dry' | 'wade' | 'swim'

/** m into the water where the feet leave the bottom */
export const SWIM_AT = 1.5
/** m into the water where a swimmer stands again: less than SWIM_AT, so a walk along that line does not flicker */
export const SWIM_BACK = 1.2
/** feet this far over the water (m) are on a deck or a bridge */
export const ABOVE = 0.2
/** paces over the walk (the wade and the swim), and over the swim (with Shift, and with no stamina) */
export const WADE_PACE = 0.7
export const SWIM_PACE = 0.5
export const SWIM_SPRINT = 1.6
export const SWIM_TIRED = 0.6
/** seconds a full stamina bar of fast swimming lasts */
export const SWIM_DRAIN = 5
/** how far the body of the average size goes under the water (m): at SWIM_AT wading, swimming and floating */
export const WADE_SINK = 0.45
export const SWIM_SINK = 0.82
export const FLOAT_SINK = 1.02

/** the gardener's water `into` m from the shore with its feet at `feet` (world y), after `was` */
export function waterAt(into: number, feet: number, was: Water): Water {
  if (into <= 0 || feet > WATER + ABOVE) return 'dry'
  return into >= (was === 'swim' ? SWIM_BACK : SWIM_AT) ? 'swim' : 'wade'
}

export function sinkAt(level: Water, into: number, moving: boolean): number {
  if (level === 'swim') return moving ? SWIM_SINK : FLOAT_SINK
  return level === 'wade' ? WADE_SINK * Math.min(1, into / SWIM_AT) : 0
}
