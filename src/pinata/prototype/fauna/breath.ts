
export const TIRED_RUN_SHARE = 0.35
export const REFILL_SECONDS = 8
export const BREATH_PER_LEVEL = 0.04
export const CHASE_MIN_CLOSING_MPS = 0.5
export const CHASED_AFTER_HIT_SECONDS = 10

export interface Breather {
  breath: number
  tired: boolean
}

export interface Effort {
  fleeing: boolean
  running: boolean
  fromGardener: boolean
  closing: number
  sinceHurt: number
  outOfReach: boolean
}

export const breathSeconds = (levelOneSeconds: number, level: number) => levelOneSeconds * (1 + BREATH_PER_LEVEL * (level - 1))

export function breathe(w: Breather, e: Effort, lasts: number, dt: number) {
  const chased = e.fleeing && e.running && e.fromGardener && (e.closing > CHASE_MIN_CLOSING_MPS || e.sinceHurt < CHASED_AFTER_HIT_SECONDS)
  if (chased) {
    w.breath = Math.max(0, w.breath - dt / lasts)
    if (w.breath === 0) w.tired = true
  } else if (!e.fleeing || (!e.running && e.outOfReach)) {
    w.breath = Math.min(1, w.breath + dt / REFILL_SECONDS)
    if (w.breath === 1) w.tired = false
  }
}
