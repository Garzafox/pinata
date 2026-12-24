// PROTOTYPE — the gardener's bat (docs/pinata-logic-and-behaviour.md, decisions 87, 88, 95, 104 and 120): a hand item,
// started with; a press swings it at once. A swing has a wind-up, a strike when it can hit, and a recovery, which a move
// input may cut short; the gardener steps forward through the wind-up and the strike, and a piñata is hit at most once a
// swing. One press during a swing is remembered, and its swing follows. Whether the bat meets a body is the page's to
// find, from where the bat is in the hand each frame, with `sweptHits` against a sphere (the bat's path between two
// frames, so a fast swing can't pass through). Pure.

/** a swing's timeline (s): the wind-up, the strike (when it can hit), the recovery */
export const SWING = { wind: 0.15, strike: 0.1, recover: 0.35 } as const
export const SWING_DUR = SWING.wind + SWING.strike + SWING.recover
/** the step into a swing: how far (m), over how long (s), and how near it brings the gardener to what's in front (m) */
export const STEP = { dist: 1, dur: SWING.wind + SWING.strike, keep: 0.7 } as const
/** the bat's thickness for hitting (m): generous (the barrel itself is under 4 cm), so a swing that passes close to a
 * piñata counts */
export const BAT_R = 0.2

/** the gardener's swing clips come in three looks to pick from (decision 107; `?golpe=A|B|C` in the park) */
export type Golpe = 'A' | 'B' | 'C'
export const GOLPES: readonly Golpe[] = ['A', 'B', 'C']
export type FightClip = `swing${Golpe}`

export class Bat {
  phase: 'rest' | 'swing' = 'rest'
  /** s into the swing */
  t = 0
  /** what this swing has hit already, by the page's keys */
  readonly hit = new Set<string>()
  private queued = false
  /** m of this swing's step taken already */
  private stepped = 0

  press() {
    if (this.phase === 'swing') this.queued = true
    else this.start()
  }

  cancel() {
    this.phase = 'rest'
    this.t = 0
    this.queued = false
  }

  /** ends the swing early, if it's in its recovery */
  finish(): boolean {
    if (!this.recovering) return false
    this.end()
    return true
  }

  /** in the strike: the bat can hit */
  get striking() {
    return this.phase === 'swing' && this.t >= SWING.wind && this.t < SWING.wind + SWING.strike
  }

  get recovering() {
    return this.phase === 'swing' && this.t >= SWING.wind + SWING.strike
  }

  /** how much further (m) the step has come since the last call */
  advance(): number {
    if (this.phase !== 'swing') return 0
    const to = STEP.dist * Math.min(1, this.t / STEP.dur)
    const d = to - this.stepped
    this.stepped = to
    return d
  }

  tick(dt: number) {
    if (this.phase === 'rest') return
    this.t += dt
    if (this.t >= SWING_DUR) this.end()
  }

  private start() {
    this.phase = 'swing'
    this.t = 0
    this.stepped = 0
    this.hit.clear()
  }

  private end() {
    const again = this.queued
    this.cancel()
    if (again) this.start()
  }
}

export interface V3 {
  x: number
  y: number
  z: number
}

/** the squared distance from `p` to the segment a–b */
export function segDist2(p: V3, a: V3, b: V3): number {
  const abx = b.x - a.x
  const aby = b.y - a.y
  const abz = b.z - a.z
  const len = abx * abx + aby * aby + abz * abz
  const k = len > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / len)) : 0
  const dx = a.x + abx * k - p.x
  const dy = a.y + aby * k - p.y
  const dz = a.z + abz * k - p.z
  return dx * dx + dy * dy + dz * dz
}

const lerp = (a: V3, b: V3, k: number): V3 => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k })

/** whether the bat, moving from segment a0–b0 to a1–b1 over a frame, meets a sphere at `c` of radius `r` (the bat's
 * own thickness included): checked at `steps` + 1 places along the way */
export function sweptHits(a0: V3, b0: V3, a1: V3, b1: V3, c: V3, r: number, steps = 4): boolean {
  const rr = (r + BAT_R) ** 2
  for (let i = 0; i <= steps; i++) {
    const k = i / steps
    if (segDist2(c, lerp(a0, a1, k), lerp(b0, b1, k)) <= rr) return true
  }
  return false
}

/** how far of a `step` (m) from `from`, facing `yaw`, is left before it comes within STEP.keep of a body ahead */
export function stepRoom(step: number, from: { x: number; z: number }, yaw: number, bodies: Iterable<{ x: number; z: number }>): number {
  const fx = Math.cos(yaw)
  const fz = -Math.sin(yaw)
  let room = step
  for (const b of bodies) {
    const ahead = (b.x - from.x) * fx + (b.z - from.z) * fz
    const side = Math.abs((b.z - from.z) * fx - (b.x - from.x) * fz)
    if (ahead > 0 && side < STEP.keep) room = Math.min(room, Math.max(0, ahead - STEP.keep))
  }
  return room
}
