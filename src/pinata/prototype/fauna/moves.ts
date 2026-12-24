// PROTOTYPE — the piñatas' moves (docs/pinata-logic-and-behaviour.md, decisions 21, 22, 23, 26 and 108).
// All kinds share this library. Each move has a wind-up, a strike with one or more hits, and a recovery.
// A piñata that confronts the gardener starts a move when the gardener is in the range of that move.
// A hit lands if the gardener is in reach and in front of the piñata. The damage in hearts is power × strength.
// Only the gallo has moves now. The peck flurry uses his eat clip, and the spur kick uses his flap clip.
// This file contains only data and geometry.
import type { Point } from './body.ts'
import type { KindKey } from './kinds.ts'

export type MoveKey = 'peck' | 'spur'
export type MovePhase = 'wind' | 'strike' | 'recover'

export interface Move {
  key: MoveKey
  /** a short name for display */
  name: string
  /** the duration of each phase (s) */
  wind: number
  strike: number
  recover: number
  /** the hearts that one hit takes, before the strength of the attacker multiplies them */
  power: number
  /** the number of hits in the strike */
  hits: number
  /** the reach from the piñata (m), and the angle to each side of its heading (rad) */
  reach: number
  arc: number
  /** the distance the piñata leaps during the strike (m) */
  leap: number
  /** the distance a hit pushes the gardener back (m) */
  knock: number
  /** the minimum and maximum distance to the gardener at the start of the move (m) */
  range: [number, number]
  /** the time before the next move can start (s) */
  cooldown: number
  /** the clip and the clip speed for each phase */
  clips: Record<MovePhase, { clip: string; speed: number }>
}

export const MOVES: Record<MoveKey, Move> = {
  peck: {
    key: 'peck',
    name: 'peck flurry',
    wind: 0.45,
    strike: 0.6,
    recover: 0.6,
    power: 0.5,
    hits: 3,
    reach: 1.0,
    arc: 0.9,
    leap: 0,
    knock: 0.3,
    range: [0, 1.2],
    cooldown: 1.2,
    clips: { wind: { clip: 'eat', speed: 0.25 }, strike: { clip: 'eat', speed: 2.5 }, recover: { clip: 'idle', speed: 1 } },
  },
  spur: {
    key: 'spur',
    name: 'spur kick',
    wind: 0.6,
    strike: 0.25,
    recover: 0.8,
    power: 1,
    hits: 1,
    reach: 1.1,
    arc: 0.8,
    leap: 1.4,
    knock: 1.5,
    range: [1.2, 2.6],
    cooldown: 2,
    clips: { wind: { clip: 'flap', speed: 0.6 }, strike: { clip: 'flap', speed: 2.2 }, recover: { clip: 'idle', speed: 1 } },
  },
}

/** the moves of each kind, in order of priority. A kind that is not here does not attack */
export const KIND_MOVES: Partial<Record<KindKey, readonly MoveKey[]>> = { gallo: ['peck', 'spur'] }

/** a move in progress: its key, its elapsed time `t` (s), and `landed`, the number of hits done (a miss counts) */
export interface Doing {
  key: MoveKey
  t: number
  landed: number
}

export const moveDur = (m: Move) => m.wind + m.strike + m.recover

/** the phase at `t` s from the start of the move, or null after its end */
export function phaseOf(m: Move, t: number): MovePhase | null {
  if (t < m.wind) return 'wind'
  if (t < m.wind + m.strike) return 'strike'
  return t < moveDur(m) ? 'recover' : null
}

/** the time of hit `i` (from 0), in s from the start of the move */
export const landsAt = (m: Move, i: number) => m.wind + (m.strike * (i + 0.5)) / m.hits

/** the first move of `kind` whose range includes `dist` (m), or null */
export function pickMove(kind: KindKey, dist: number): MoveKey | null {
  for (const k of KIND_MOVES[kind] ?? []) {
    const [lo, hi] = MOVES[k].range
    if (dist >= lo && dist <= hi) return k
  }
  return null
}

/** whether a hit from a piñata at `from` lands on a gardener at `g` with a body radius of `r` m. The heading is
 * `yaw` = atan2(−dz, dx) */
export function lands(m: Move, from: Point & { yaw: number }, g: Point, r: number): boolean {
  const dx = g.x - from.x
  const dz = g.z - from.z
  const d = Math.hypot(dx, dz)
  if (d > m.reach + r) return false
  if (d < 1e-6) return true
  const off = Math.atan2(-dz, dx) - from.yaw
  return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) <= m.arc + Math.atan2(r, d)
}
