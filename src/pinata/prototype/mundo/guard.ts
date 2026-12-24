// PROTOTYPE — the gardener's hearts (docs/pinata-logic-and-behaviour.md, decisions 18, 22, 90, 100 and 106).
// The level sets the maximum hearts (HEARTS). A hit takes hearts, and then no hit lands for SAFE_AFTER s.
// A dodge prevents hits for DODGE.safe s. With no hearts, the gardener faints.
// REGEN_AFTER s after the last hit, one heart starts to come back each game hour. Food gives hearts back at once (HEAL).
// This file also contains the shove, the action of Space, and the switch for attacks on touch screens. Pure.
import type { Golpe } from './bat.ts'
import type { FoodKey, ItemKey } from './items.ts'

/** the dodge, hit, faint and eat clips, in the same look as the bat (`?golpe=`) */
export type BodyClip = `${'dodge' | 'stagger' | 'faint' | 'eat'}${Golpe}`

/** `start` hearts at level 1, one more each `perLevels` levels, and `max` at most */
export const HEARTS = { start: 3, perLevels: 2, max: 8 }
/** the dodge moves `dist` m in `dur` s. No hit lands for `safe` s. The next dodge is ready after `cooldown` s */
export const DODGE = { dist: 3, dur: 0.25, safe: 0.3, cooldown: 0.8 }
/** the time after a hit when no other hit lands (s) */
export const SAFE_AFTER = 0.6
/** the time after the last hit before hearts start to come back (s) */
export const REGEN_AFTER = 10
/** the hearts that each food gives back (decision 100) */
export const HEAL: Record<FoodKey, number> = { zanahoria: 0.5, maiz: 1, tuna: 0.5, trebol: 0.25, bellota: 0.25, semillas: 0.25 }

/** whether piñatas attack on a touch screen. The phone has no dodge control yet */
export const TOUCH_FIGHT = false

/** whether piñatas can start moves. `coarse` is true on a touch screen */
export const attacksOn = (coarse: boolean, touchFight = TOUCH_FIGHT) => !coarse || touchFight

/** the action of Space for the item in the hand */
export const spaceDoes = (hand: ItemKey | null): 'dodge' | 'jump' => (hand === 'bate' ? 'dodge' : 'jump')

/** the maximum hearts at a level */
export const heartsFor = (level: number) => Math.min(HEARTS.max, HEARTS.start + Math.floor((Math.max(1, level) - 1) / HEARTS.perLevels))

/** the result of a hit: `safe` takes no hearts, `hurt` takes some, and `faint` takes the last */
export type Hurt = 'safe' | 'hurt' | 'faint'

/** a movement of the gardener from a dodge or a hit: `x` and `z` in total (m), its duration `dur` and its elapsed time
 * `t` (s) */
export interface Shove {
  x: number
  z: number
  dur: number
  t: number
}

/** advances the shove by `dt` s and changes its `t`. Returns the movement for this step (m), or null after the end */
export function shoveStep(shove: Shove | null | undefined, dt: number): { x: number; z: number } | null {
  if (!shove || shove.t >= shove.dur) return null
  const k = Math.min(dt, shove.dur - shove.t) / shove.dur
  shove.t += dt
  return { x: shove.x * k, z: shove.z * k }
}

export class Guard {
  hearts: number
  max: number
  /** the time left when no hit lands (s) */
  safe = 0
  /** the time until the next dodge is ready (s) */
  cool = 0
  /** the time since the last hit (s) */
  since = Infinity
  /** the game hours counted for the next heart */
  regen = 0

  constructor(max: number, hearts = max) {
    this.max = max
    this.hearts = Math.max(0, Math.min(max, hearts))
  }

  /** sets the maximum. An increase also adds the same number of hearts */
  setMax(max: number) {
    if (max > this.max) this.hearts += max - this.max
    this.max = max
    this.hearts = Math.min(this.hearts, max)
  }

  /** starts a dodge. Returns false in the cooldown */
  dodge(): boolean {
    if (this.cool > 0) return false
    this.safe = Math.max(this.safe, DODGE.safe)
    this.cool = DODGE.cooldown
    return true
  }

  /** applies a hit of `power` hearts */
  hurt(power: number): Hurt {
    if (this.safe > 0 || this.hearts <= 0) return 'safe'
    this.hearts = Math.max(0, this.hearts - power)
    this.since = 0
    this.regen = 0
    this.safe = SAFE_AFTER
    return this.hearts <= 1e-9 ? 'faint' : 'hurt'
  }

  /** eats `food` and returns the hearts that it gives back (0 if the hearts are full) */
  eat(food: FoodKey): number {
    const got = Math.min(HEAL[food], this.max - this.hearts)
    this.hearts += got
    return got
  }

  revive() {
    this.hearts = this.max
    this.safe = 0
    this.regen = 0
  }

  /** advances the timers by `dt` real seconds, and the hearts by `hours` game hours */
  tick(dt: number, hours = 0) {
    this.safe = Math.max(0, this.safe - dt)
    this.cool = Math.max(0, this.cool - dt)
    this.since += dt
    if (this.hearts >= this.max || this.since < REGEN_AFTER) return void (this.regen = 0)
    this.regen += hours
    while (this.regen >= 1 && this.hearts < this.max) {
      this.regen -= 1
      this.hearts = Math.min(this.max, this.hearts + 1)
    }
  }
}
