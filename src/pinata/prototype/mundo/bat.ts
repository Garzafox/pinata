// PROTOTYPE — the gardener's bat (docs/pinata-logic-and-behaviour.md, decisions 87, 88, 95, 104 and 120): a hand item,
// started with; a press swings it at once, but no sooner than SWING.again after the last swing began. A swing has a
// wind-up, a strike when it can hit, and a recovery, which a move input may cut short; the gardener steps forward through
// the wind-up and the strike (a sprint runs on instead), and a piñata is hit at most once a swing. One press that must
// wait is remembered, and its swing follows. Pure.

/** a swing's timeline (s): the wind-up, the strike (when it can hit), the recovery; and `again`, the shortest time from
 * one swing's start to the next */
export const SWING = { wind: 0.15, strike: 0.1, recover: 0.35, again: 0.4 } as const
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
  private stepped = 0
  private since = Infinity

  press() {
    if (this.ready) this.start()
    else this.queued = true
  }

  /** ends the swing and forgets a waiting press; the time to the next swing still runs */
  cancel() {
    this.rest()
    this.queued = false
  }

  dropQueuedPress() {
    this.queued = false
  }

  /** ends the swing early, if it's in its recovery; a waiting press stays */
  finish(): boolean {
    if (!this.recovering) return false
    this.rest()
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
    this.since += dt
    if (this.phase === 'swing') this.t += dt
    if (this.queued && this.ready) this.start()
    else if (this.t >= SWING_DUR) this.rest()
  }

  private get ready() {
    return this.since >= SWING.again - 1e-9
  }

  private start() {
    this.phase = 'swing'
    this.t = 0
    this.since = 0
    this.queued = false
    this.stepped = 0
    this.hit.clear()
  }

  private rest() {
    this.phase = 'rest'
    this.t = 0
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

/** the bat's hitting length, up the handle from the grip (m): from above the fists to the end of the barrel */
export const BAT_LENGTH = { from: 0.15, to: 0.74 } as const

/** the bat in a swing clip: the grip and the handle's direction, in the figure's frame (x forward, y up, z right) */
export interface BatLine {
  grip: V3
  dir: V3
}

export interface Stance {
  x: number
  y: number
  z: number
  yaw: number
  size: readonly [number, number, number]
}

/** takes the bat's place at two moments, each as the segment from `a` to `b` in the world */
export type Meet = (a0: V3, b0: V3, a1: V3, b1: V3) => void

function place(line: BatLine, at: Stance, s: number): V3 {
  const x = (line.grip.x + line.dir.x * s) * at.size[0]
  const z = (line.grip.z + line.dir.z * s) * at.size[2]
  const c = Math.cos(at.yaw)
  const n = Math.sin(at.yaw)
  return { x: at.x + x * c + z * n, y: at.y + (line.grip.y + line.dir.y * s) * at.size[1], z: at.z - x * n + z * c }
}

/** the most clip time between two places of the bat that the sweep joins (s) */
export const SWEEP_STEP = 0.01

export class BatSweep {
  private last: { t: number; at: Stance } | null = null

  reset() {
    this.last = null
  }

  /** once a frame: `meet` gets each step of the bat's path in the strike since the call before */
  frame(bat: Bat, at: Stance, line: (t: number) => BatLine, meet: Meet) {
    const from = this.last && this.last.t <= bat.t ? this.last : { t: 0, at }
    const to = { t: bat.t, at: { ...at } }
    this.last = to
    const end = SWING.wind + SWING.strike
    if (to.t < SWING.wind || (from.t >= end && to.t >= end)) return
    const clamp = (t: number) => Math.min(end, Math.max(SWING.wind, t))
    const t0 = clamp(from.t)
    const t1 = clamp(to.t)
    const steps = Math.max(1, Math.ceil((t1 - t0) / SWEEP_STEP - 1e-9))
    let was: [V3, V3] | null = null
    for (let i = 0; i <= steps; i++) {
      const t = t0 + ((t1 - t0) * i) / steps
      const k = to.t > from.t ? Math.max(0, Math.min(1, (t - from.t) / (to.t - from.t))) : i / steps
      const here = { ...to.at, x: from.at.x + (to.at.x - from.at.x) * k, y: from.at.y + (to.at.y - from.at.y) * k, z: from.at.z + (to.at.z - from.at.z) * k }
      const l = line(t)
      const now: [V3, V3] = [place(l, here, BAT_LENGTH.from), place(l, here, BAT_LENGTH.to)]
      if (was) meet(was[0], was[1], now[0], now[1])
      was = now
    }
  }
}

/** a frame of the bat after its tick: the sweep, then the step (returns how far, m), then a move input's end of the
 * recovery. Keep this order: a long frame passes from the strike to the recovery at once */
export function swingFrame(bat: Bat, sweep: BatSweep, at: Stance, line: (t: number) => BatLine, meet: Meet, wantMove: boolean): number {
  if (bat.phase === 'swing') sweep.frame(bat, at, line, meet)
  else sweep.reset()
  const step = bat.advance()
  if (wantMove) bat.finish()
  return step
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

/** the longest single move of a step, a run or a shove (m), so none passes through what stops a walk */
export const MAX_MOVE = 0.1

/** a swing during a sprint: moves `dist` m from `from` along the unit `dir` in short moves, stopping short of a body
 * ahead as the step does; `move` refuses what can't be walked into */
export function runSwing(dist: number, from: { x: number; z: number }, dir: { x: number; z: number }, bodies: Iterable<{ x: number; z: number }>, move: (dx: number, dz: number) => boolean): void {
  for (let left = stepRoom(dist, from, Math.atan2(-dir.z, dir.x), bodies); left > 1e-9; left -= MAX_MOVE) {
    const d = Math.min(left, MAX_MOVE)
    if (!move(dir.x * d, dir.z * d)) return
  }
}
