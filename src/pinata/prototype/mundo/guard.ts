// PROTOTYPE — the gardener's hearts (docs/pinata-logic-and-behaviour.md, decisions 18, 22, 90, 100 and 106): HEARTS.start
// at level 1 and one more every HEARTS.perLevels levels, up to HEARTS.max. A piñata's hit takes its move's power in
// hearts; for SAFE_AFTER s after a hit nothing else lands (a peck flurry can't chain), and a dodge is DODGE.safe s when
// nothing lands, ready again DODGE.cooldown s after. At no hearts the gardener faints. Out of a fight (REGEN_AFTER s since
// the last hit) a heart comes back each game hour, and eating food from the hand heals at once (HEAL). Pure.
import type { Golpe } from './bat.ts'
import type { FoodKey, ItemKey } from './items.ts'

/** the gardener's clips for dodging, being hit, fainting and eating, in the look the bat's uses (`?golpe=`) */
export type BodyClip = `${'dodge' | 'stagger' | 'faint' | 'eat'}${Golpe}`

/** hearts at level 1, one more every `perLevels` levels, at most `max` */
export const HEARTS = { start: 3, perLevels: 2, max: 8 }
/** the dodge: a dash of `dist` m over `dur` s, nothing landing for `safe` s, ready again after `cooldown` s */
export const DODGE = { dist: 3, dur: 0.25, safe: 0.3, cooldown: 0.8 }
/** s after a hit when nothing else lands */
export const SAFE_AFTER = 0.6
/** s since the last hit before hearts come back with the hours */
export const REGEN_AFTER = 10
/** hearts a food eaten from the hand gives back: the garden's crops most (decision 100), the park's a little */
export const HEAL: Record<FoodKey, number> = { zanahoria: 0.5, maiz: 1, tuna: 0.5, trebol: 0.25, bellota: 0.25, semillas: 0.25 }

/** piñatas attack on a touch screen. It stays false until the phone controls are built */
export const TOUCH_FIGHT = false

/** whether piñatas start moves, on a screen with a coarse pointer or not */
export const attacksOn = (coarse: boolean, touchFight = TOUCH_FIGHT) => !coarse || touchFight

/** what Space does: with the bat in the hand it dodges, else it jumps */
export const spaceDoes = (hand: ItemKey | null): 'dodge' | 'jump' => (hand === 'bate' ? 'dodge' : 'jump')

/** the most hearts at a level */
export const heartsFor = (level: number) => Math.min(HEARTS.max, HEARTS.start + Math.floor((Math.max(1, level) - 1) / HEARTS.perLevels))

/** what a hit did: nothing (it was dodged, or came too soon after the last), hurt, or left no hearts */
export type Hurt = 'safe' | 'hurt' | 'faint'

/** a shove of the gardener (a dodge's dash, a hit's knockback): `x`, `z` m in total over `dur` s, `t` s gone */
export interface Shove {
  x: number
  z: number
  dur: number
  t: number
}

/** how far (m) the shove carries the gardener in the next `dt` s, and its clock moved on; null once it's over */
export function shoveStep(shove: Shove | null | undefined, dt: number): { x: number; z: number } | null {
  if (!shove || shove.t >= shove.dur) return null
  const k = Math.min(dt, shove.dur - shove.t) / shove.dur
  shove.t += dt
  return { x: shove.x * k, z: shove.z * k }
}

export class Guard {
  hearts: number
  max: number
  /** s left when nothing lands */
  safe = 0
  /** s until the dodge is ready */
  cool = 0
  /** s since the last hit */
  since = Infinity
  /** game hours gathered toward the next heart back */
  regen = 0

  constructor(max: number, hearts = max) {
    this.max = max
    this.hearts = Math.max(0, Math.min(max, hearts))
  }

  /** a new level's most hearts: the hearts grow with it */
  setMax(max: number) {
    if (max > this.max) this.hearts += max - this.max
    this.max = max
    this.hearts = Math.min(this.hearts, max)
  }

  /** a dodge, if it's ready: nothing lands for DODGE.safe s */
  dodge(): boolean {
    if (this.cool > 0) return false
    this.safe = Math.max(this.safe, DODGE.safe)
    this.cool = DODGE.cooldown
    return true
  }

  /** a hit of `power` hearts */
  hurt(power: number): Hurt {
    if (this.safe > 0 || this.hearts <= 0) return 'safe'
    this.hearts = Math.max(0, this.hearts - power)
    this.since = 0
    this.regen = 0
    this.safe = SAFE_AFTER
    return this.hearts <= 1e-9 ? 'faint' : 'hurt'
  }

  /** `food` eaten from the hand: the hearts it gives back (0 when they're full) */
  eat(food: FoodKey): number {
    const got = Math.min(HEAL[food], this.max - this.hearts)
    this.hearts += got
    return got
  }

  /** woken at the garden: all hearts back */
  revive() {
    this.hearts = this.max
    this.safe = 0
    this.regen = 0
  }

  /** `dt` real s and `hours` game hours went by */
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
