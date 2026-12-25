// PROTOTYPE — a piñata's breath for the run (docs/pinata-logic-and-behaviour.md, decision 121): running from the
// gardener spends it, and with none left the piñata is tired, and flees slowly until it has rested.

/** a tired piñata's flight, as a share of its running speed */
export const TIRED_PACE = 0.35
/** s out of danger that fill an empty breath */
export const REST = 8
/** the share of its breath each level above 1 adds */
export const BREATH_PER_LEVEL = 0.04
/** how fast the gardener must come at it to count as a chase (m/s, as the piñatas hear it) */
export const CHASE_CLOSING = 0.5
/** a hit keeps a running piñata chased for this long (s) */
export const CHASE_HURT = 10

export interface Breather {
  /** 0 (spent) to 1 */
  breath: number
  tired: boolean
}

export interface Effort {
  fleeing: boolean
  running: boolean
  /** from the gardener (not only from a herd's alarm) */
  fromGardener: boolean
  closing: number
  sinceHurt: number
  outOfReach: boolean
}

/** s of running a full breath lasts at `level` */
export const breathTime = (kindBreath: number, level: number) => kindBreath * (1 + BREATH_PER_LEVEL * (level - 1))

export function breathe(w: Breather, e: Effort, lasts: number, dt: number) {
  const chased = e.fleeing && e.running && e.fromGardener && (e.closing > CHASE_CLOSING || e.sinceHurt < CHASE_HURT)
  if (chased) {
    w.breath = Math.max(0, w.breath - dt / lasts)
    if (w.breath === 0) w.tired = true
  } else if (!e.fleeing || (!e.running && e.outOfReach)) {
    w.breath = Math.min(1, w.breath + dt / REST)
    if (w.breath === 1) w.tired = false
  }
}
