// PROTOTYPE — the gardener's bat (docs/pinata-logic-and-behaviour.md, decisions 87, 88, 95, 104 and 120): a hand item,
// started with; pressed and let go it's a tap swing, held CHARGE s first it's a smash of SMASH times the power. Each swing
// has a wind-up, a strike when it can hit, and a recovery; a piñata is hit at most once a swing. Pressed during a swing,
// the press is remembered: let go meanwhile, the next tap follows as the swing ends; still held, it charges then, the
// time held already counted. Whether the bat meets a
// body is the page's to find, from where the bat is in the hand each frame, with `sweptHits` against a sphere (the
// bat's path between two frames, so a fast swing can't pass through). Pure.
import { WOOD } from '../fauna/hurt.ts'

/** each swing's timeline (s): the wind-up, the strike (when it can hit), the recovery */
export const SWING = {
  tap: { wind: 0.15, strike: 0.1, recover: 0.35 },
  smash: { wind: 0.08, strike: 0.12, recover: 0.7 },
} as const
export type SwingKind = keyof typeof SWING
/** held this long (s), the swing is a smash, and a smash is this many times a tap */
export const CHARGE = 0.6
export const SMASH = 2
/** the bat's thickness for hitting (m): generous (the barrel itself is under 4 cm), so a swing that passes close to a
 * piñata counts */
export const BAT_R = 0.2

/** the gardener's swing clips come in three looks to pick from (decision 107; `?golpe=A|B|C` in the park): held back
 * while charging, the tap swing, the smash */
export type Golpe = 'A' | 'B' | 'C'
export const GOLPES: readonly Golpe[] = ['A', 'B', 'C']
export type FightClip = `${'charge' | 'swing' | 'smash'}${Golpe}`

/** a swing's whole length (s) */
export const swingDur = (k: SwingKind) => SWING[k].wind + SWING[k].strike + SWING[k].recover

export class Bat {
  /** at rest, charging (the button held), or swinging */
  phase: 'rest' | 'charge' | 'swing' = 'rest'
  kind: SwingKind = 'tap'
  /** s into the charge or the swing */
  t = 0
  /** what this swing has hit already, by the page's keys */
  readonly hit = new Set<string>()
  /** pressed during a swing: s held so far, and whether it's been let go */
  private next: { t: number; up: boolean } | null = null

  /** the button goes down: charging starts, or during a swing it's remembered for when the swing ends (false while
   * charging already) */
  press(): boolean {
    if (this.phase === 'swing') {
      this.next = { t: 0, up: false }
      return true
    }
    if (this.phase !== 'rest') return false
    this.phase = 'charge'
    this.t = 0
    return true
  }

  /** the button comes up: a tap, or a smash if it was held CHARGE s; null if it wasn't charging (a press remembered
   * during a swing: let go, its swing follows the one under way) */
  release(): SwingKind | null {
    if (this.phase === 'swing' && this.next) this.next.up = true
    if (this.phase !== 'charge') return null
    this.kind = this.t >= CHARGE ? 'smash' : 'tap'
    this.phase = 'swing'
    this.t = 0
    this.hit.clear()
    return this.kind
  }

  /** dropped without a swing (the bat put away mid-charge), and a remembered press forgotten */
  cancel() {
    this.phase = 'rest'
    this.t = 0
    this.next = null
  }

  get charged() {
    return this.phase === 'charge' && this.t >= CHARGE
  }

  /** in the strike: the bat can hit */
  get striking() {
    if (this.phase !== 'swing') return false
    const s = SWING[this.kind]
    return this.t >= s.wind && this.t < s.wind + s.strike
  }

  /** this swing's power, from the bat's own (the wooden one's by default) */
  power(bat = WOOD) {
    return this.kind === 'smash' ? bat * SMASH : bat
  }

  tick(dt: number) {
    if (this.phase === 'rest') return
    this.t += dt
    if (this.next && !this.next.up) this.next.t += dt
    if (this.phase === 'swing' && this.t >= swingDur(this.kind)) {
      this.phase = 'rest'
      this.t = 0
      // the press remembered: charging from it, and let go already, its swing at once
      const n = this.next
      this.next = null
      if (n) {
        this.phase = 'charge'
        this.t = n.t
        if (n.up) this.release()
      }
    }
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
