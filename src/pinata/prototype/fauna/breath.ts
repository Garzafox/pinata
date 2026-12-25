
export const BREATH_PER_LEVEL = 0.04
export const CHASE_MIN_CLOSING_MPS = 0.5
export const CHASED_AFTER_HIT_SECONDS = 10
export const FOLLOW_REACH = 15
export const FOLLOW_MEMORY_SECONDS = 5

export interface Breather {
  breath: number
  tired: boolean
  unfollowed: number
}

export interface Effort {
  fleeing: boolean
  running: boolean
  fromGardener: boolean
  closing: number
  sinceHurt: number
  dist: number
}

export const breathSeconds = (levelOneSeconds: number, level: number) => levelOneSeconds * (1 + BREATH_PER_LEVEL * (level - 1))

export function breathe(w: Breather, e: Effort, lasts: number, rest: number, dt: number) {
  const chased = e.fleeing && e.running && e.fromGardener && (e.closing > CHASE_MIN_CLOSING_MPS || e.sinceHurt < CHASED_AFTER_HIT_SECONDS)
  const followed = chased || e.dist < FOLLOW_REACH || e.closing > CHASE_MIN_CLOSING_MPS
  w.unfollowed = followed ? 0 : w.unfollowed + dt
  if (chased) {
    w.breath = Math.max(0, w.breath - dt / lasts)
    if (w.breath === 0) w.tired = true
  } else if (w.unfollowed >= FOLLOW_MEMORY_SECONDS && !(e.fleeing && e.running)) {
    w.breath = Math.min(1, w.breath + dt / rest)
    if (w.breath === 1) w.tired = false
  }
}
