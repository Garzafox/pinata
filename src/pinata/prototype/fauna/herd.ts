// PROTOTYPE — news travels only through witnesses (docs/pinata-logic-and-behaviour.md, decisions 7, 8 and 15): a piñata
// that starts to flee raises an alarm, never heard by itself; others of its kind within earshot (set by the fleeing one's sociability) panic by
// their own sociability, other kinds by half their vigilance. Panic fades, and alarms are only heard while fresh.
import type { KindKey } from './kinds.ts'
import type { Genes } from './stats.ts'

export interface Alarm {
  /** the id of the piñata that raised it: it doesn't hear its own */
  by: number
  x: number
  z: number
  kind: KindKey
  /** when it was raised (s) */
  at: number
  /** how far it's heard (m) */
  reach: number
}

/** a fresh alarm is heard for this long (s) */
export const FRESH = 1.5
/** panic lost per second */
export const DECAY = 0.25

export interface Listener {
  id: number
  x: number
  z: number
  kind: KindKey
  genes: Genes
  panic: number
}

export function raise(w: { id: number; x: number; z: number; kind: KindKey; genes: Genes }, now: number): Alarm {
  return { by: w.id, x: w.x, z: w.z, kind: w.kind, at: now, reach: 6 + 20 * w.genes.temperament.sociability }
}

/** its panic after `dt`, and where the loudest alarm it heard came from (null: none heard) */
export function heed(l: Listener, alarms: readonly Alarm[], now: number, dt: number): { panic: number; from: { x: number; z: number } | null } {
  let panic = Math.max(0, l.panic - DECAY * dt)
  let from: { x: number; z: number } | null = null
  let loudest = 0
  for (const a of alarms) {
    if (a.by === l.id || now - a.at > FRESH) continue
    const d = Math.hypot(a.x - l.x, a.z - l.z)
    if (d >= a.reach) continue
    const ear = a.kind === l.kind ? l.genes.temperament.sociability : l.genes.temperament.vigilance * 0.5
    const heard = ear * (1 - d / a.reach)
    if (heard > loudest) {
      loudest = heard
      from = { x: a.x, z: a.z }
    }
    panic = Math.max(panic, heard)
  }
  return { panic, from }
}

export const prune = (alarms: readonly Alarm[], now: number) => alarms.filter((a) => now - a.at <= FRESH)
