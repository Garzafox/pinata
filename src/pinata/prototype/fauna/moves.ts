// PROTOTYPE — the piñatas' moves (docs/pinata-logic-and-behaviour.md, decisions 21, 22, 23, 26 and 108): a shared
// library, each move a wind-up you can read, a strike when it lands (once, or a few times for a flurry), and a recovery
// that leaves an opening. A confronting piñata of a kind with moves starts one when the gardener comes within its range;
// a landing meets the gardener if they're within its reach and in front of it, and takes its power in hearts times the
// attacker's strength. In the first version only the gallo fights back, with his stand-ins (decision 108): the peck
// flurry is his eat clip played quick, the spur kick his flap with a leap at you. Pure data and geometry.
import type { Point } from './body.ts'
import type { KindKey } from './kinds.ts'

export type MoveKey = 'peck' | 'spur'
export type MovePhase = 'wind' | 'strike' | 'recover'

export interface Move {
  key: MoveKey
  /** in a few words, for the panel */
  name: string
  /** s: the wind-up you can read, the strike (its hits land through it), the recovery when it's open */
  wind: number
  strike: number
  recover: number
  /** hearts a landing takes, times the attacker's strength */
  power: number
  /** how many times it lands in its strike */
  hits: number
  /** how far from the piñata it reaches (m), and how wide either side of where it faces (rad) */
  reach: number
  arc: number
  /** m it springs at the gardener through its strike (the spur kick's leap) */
  leap: number
  /** m a landing knocks the gardener back */
  knock: number
  /** it starts this move with the gardener this far off (m, from–to) */
  range: [number, number]
  /** s before it starts another */
  cooldown: number
  /** its clip in each phase, and the clip's speed */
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

/** each kind's moves, tried in order (none: it doesn't fight back yet) */
export const KIND_MOVES: Partial<Record<KindKey, readonly MoveKey[]>> = { gallo: ['peck', 'spur'] }

/** a move under way: which, s into it, and how many of its hits have landed (or missed) */
export interface Doing {
  key: MoveKey
  t: number
  landed: number
}

export const moveDur = (m: Move) => m.wind + m.strike + m.recover

/** the phase at `t` s into the move (null once it's over) */
export function phaseOf(m: Move, t: number): MovePhase | null {
  if (t < m.wind) return 'wind'
  if (t < m.wind + m.strike) return 'strike'
  return t < moveDur(m) ? 'recover' : null
}

/** when its `i`-th hit lands (s into the move) */
export const landsAt = (m: Move, i: number) => m.wind + (m.strike * (i + 0.5)) / m.hits

/** the move a piñata of `kind` starts with the gardener `dist` m off: the first whose range holds it, or none */
export function pickMove(kind: KindKey, dist: number): MoveKey | null {
  for (const k of KIND_MOVES[kind] ?? []) {
    const [lo, hi] = MOVES[k].range
    if (dist >= lo && dist <= hi) return k
  }
  return null
}

/** whether a landing from a piñata at `from`, facing `yaw` (heading = atan2(−dz, dx)), meets a gardener at `g` whose
 * body is `r` m round: within reach of it and in front */
export function lands(m: Move, from: Point & { yaw: number }, g: Point, r: number): boolean {
  const dx = g.x - from.x
  const dz = g.z - from.z
  const d = Math.hypot(dx, dz)
  if (d > m.reach + r) return false
  if (d < 1e-6) return true
  const off = Math.atan2(-dz, dx) - from.yaw
  return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) <= m.arc + Math.atan2(r, d)
}
