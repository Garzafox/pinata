// PROTOTYPE — the gardener's legs in the park (../parque): a pace over the jardín's (the park is big), and a sprint that
// tires it. Shift (or the 🏃 button's latch on a touch screen) sprints at SPRINT times the walk, spending stamina: a full
// bar lasts DRAIN seconds. After BREATH seconds without sprinting it comes back, faster standing than walking. Run dry,
// it's winded: it walks at WINDED times its pace and can't sprint again until RECOVER of the bar is back. The gardener
// (../jardin/gardener.tsx) steps it on open ground, a landmark zone's walker (../edificios/walk/walker.ts) inside one.
// In water (./swim.ts) the paces and the fast swim's stamina are the water's.
import { SWIM_DRAIN, SWIM_PACE, SWIM_SPRINT, SWIM_TIRED, WADE_PACE, type Water } from './swim.ts'

/** the gardener's pace in the park over the jardín's (the park is big) */
export const PARK_PACE = 2
/** the sprint's pace over the walk (the jardín's run: 4.2 m/s over 2.2) */
export const SPRINT = 1.9
/** winded, its pace over the walk */
export const WINDED = 0.7
/** seconds a full bar of sprinting lasts */
export const DRAIN = 6
/** seconds after a sprint before the bar starts coming back (none when winded: it's already stopped) */
export const BREATH = 0.8
/** seconds an empty bar takes to fill, standing and walking */
const REFILL_STAND = 3.5
const REFILL_WALK = 6
/** the bar winded legs need back to sprint again */
export const RECOVER = 0.5

export class Legs {
  /** its pace over the walk at 1× (the speed slider's multiple on top) */
  readonly pace: number
  /** 0 (spent) to 1 */
  stamina = 1
  winded = false
  /** the touch screen's sprint button, toggled on */
  latch = false
  water: Water = 'dry'
  /** seconds since it last sprinted */
  private rested = Infinity

  constructor(pace = 1) {
    this.pace = pace
  }

  /** whether it sprints, moving or not and Shift held or not */
  sprinting(moving: boolean, sprint: boolean): boolean {
    return moving && (sprint || this.latch) && !this.winded && this.water !== 'wade'
  }

  /** one frame: whether it's moving and Shift is held, and its pace over the walk at 1× (walking, sprinting or winded),
   *  spending or regaining stamina */
  step(dt: number, moving: boolean, sprint: boolean): number {
    const sprinting = this.sprinting(moving, sprint)
    if (sprinting) {
      this.stamina = Math.max(0, this.stamina - dt / (this.water === 'swim' ? SWIM_DRAIN : DRAIN))
      this.rested = 0
      if (this.stamina === 0) this.winded = true
    } else {
      this.rested += dt
      if (this.winded || this.rested >= BREATH) this.stamina = Math.min(1, this.stamina + dt / (moving ? REFILL_WALK : REFILL_STAND))
      if (this.winded && this.stamina >= RECOVER) this.winded = false
    }
    if (this.water === 'wade') return this.pace * WADE_PACE
    if (this.water === 'swim') return this.pace * SWIM_PACE * (sprinting ? SWIM_SPRINT : this.winded ? SWIM_TIRED : 1)
    return this.pace * (sprinting ? SPRINT : this.winded ? WINDED : 1)
  }
}
