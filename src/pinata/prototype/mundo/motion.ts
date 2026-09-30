// PROTOTYPE — small things moving through the air (docs/pinata-logic-and-behaviour.md, decisions 33 and 43): fruit
// shaken down from a crown falls to where it will lie and bounces once; a pickup hops up into the gardener's hand; a
// throw arcs from the hand to where it lands. Pure: each is a start, an end and a clock, and `at(t)` says where it is.
export interface P3 {
  x: number
  y: number
  z: number
}

/** gravity for falling fruit (m/s²), and how much of its speed a bounce keeps */
export const G = 9.8
export const BOUNCE = 0.3
/** how long a hop into the hand and a throw's flight take (s), and how high their arcs rise (m) */
export const HOP = { dur: 0.42, rise: 0.7 }
export const TOSS = { dur: 0.55, rise: 1.2 }

export interface Fall {
  kind: 'fall'
  from: P3
  /** where it comes to rest (y: the ground there) */
  to: P3
  t: number
}

export interface Arc {
  kind: 'arc'
  from: P3
  to: P3
  t: number
  dur: number
  rise: number
}

export type Flight = Fall | Arc

/** a fall from `from` straight down onto `to`: the drop's time, then one bounce */
export function fallTimes(from: P3, to: P3) {
  const h = Math.max(0, from.y - to.y)
  const drop = Math.sqrt((2 * h) / G)
  const up = Math.sqrt(2 * G * h) * BOUNCE
  return { drop, bounce: (2 * up) / G, up }
}

export const fall = (from: P3, to: P3): Fall => ({ kind: 'fall', from, to, t: 0 })
export const hop = (from: P3, to: P3): Arc => ({ kind: 'arc', from, to, t: 0, dur: HOP.dur, rise: HOP.rise })
export const toss = (from: P3, to: P3): Arc => ({ kind: 'arc', from, to, t: 0, dur: TOSS.dur, rise: TOSS.rise })

/** how long the flight takes (s) */
export function duration(f: Flight): number {
  if (f.kind === 'arc') return f.dur
  const { drop, bounce } = fallTimes(f.from, f.to)
  return drop + bounce
}

/** where the flight is at its clock `t` (clamped to its end) */
export function at(f: Flight, t = f.t): P3 {
  if (f.kind === 'arc') {
    const k = Math.min(1, Math.max(0, t / f.dur))
    return {
      x: f.from.x + (f.to.x - f.from.x) * k,
      y: f.from.y + (f.to.y - f.from.y) * k + Math.sin(k * Math.PI) * f.rise,
      z: f.from.z + (f.to.z - f.from.z) * k,
    }
  }
  const { drop, bounce, up } = fallTimes(f.from, f.to)
  const k = Math.min(1, drop > 0 ? t / drop : 1)
  // falling, it drifts from under the crown to where it will lie
  const x = f.from.x + (f.to.x - f.from.x) * k
  const z = f.from.z + (f.to.z - f.from.z) * k
  if (t <= drop) return { x, y: f.from.y - 0.5 * G * t * t, z }
  const b = Math.min(t - drop, bounce)
  return { x, y: f.to.y + up * b - 0.5 * G * b * b, z }
}

/** moves the flight's clock on by `dt`; whether it has ended */
export function step(f: Flight, dt: number): boolean {
  f.t += dt
  return f.t >= duration(f)
}
