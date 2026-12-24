// PROTOTYPE — the game's time of day: a mutable clock (hours 0–24) that Cielo reads every frame and advances, so a
// transition animates without re-rendering React. `dusk()` runs 17:30 → 21:30 in ~12 s (the sun sets through golden
// hour and dusk to blue hour and night, and the landmarks' lights cascade on as it gets dark); `dawn()` runs
// 4:30 → 8:30. Anything can listen (`on`) to redraw a slider or a label. With a `rate` it also runs on its own between
// transitions (the park: a game day in DAY_SECONDS real seconds), counting the days as it passes midnight.
import { useEffect, useMemo } from 'react'

/** real seconds in a game day when the clock runs (docs/pinata-logic-and-behaviour.md, decision 41: 24 minutes) */
export const DAY_SECONDS = 24 * 60

export class DayClock {
  hours: number
  /** game hours that pass per real second when no transition is running (0: it stands still until set or tweened) */
  rate = 0
  /** whole game days passed: one each time the running clock crosses midnight */
  day: number
  /** how many times `set` has jumped the hour (a tween or the running clock don't count): Cielo's shadow stepping follows a jump at once */
  jumps = 0
  private from = 0
  private to = 0
  private dur = 0
  private t = 0
  private listeners = new Set<(c: DayClock) => void>()

  constructor(hours = 12, day = 0) {
    this.hours = hours
    this.day = day
  }

  /** runs the clock at a game day every `seconds` real seconds (0 stops it) */
  run(seconds = DAY_SECONDS) {
    this.rate = seconds > 0 ? 24 / seconds : 0
  }

  /** true while a transition is running */
  get animating() {
    return this.dur > 0
  }

  /** jumps to an hour (stops any transition) */
  set(hours: number) {
    this.dur = 0
    this.hours = ((hours % 24) + 24) % 24
    this.jumps++
    this.emit()
  }

  /** jumps `hours` game hours ahead, and counts the days that pass */
  advance(hours: number) {
    const to = this.hours + hours
    this.day += Math.floor(to / 24)
    this.set(to)
  }

  /** eases from one hour to another over `seconds` (forward through midnight if `to` < `from`) */
  tween(from: number, to: number, seconds: number) {
    this.from = from
    this.to = to < from ? to + 24 : to
    this.dur = Math.max(0.01, seconds)
    this.t = 0
    this.hours = from
    this.emit()
  }

  /** the sun sets: 17:30 → 21:30 */
  dusk(seconds = 12) {
    this.tween(17.5, 21.5, seconds)
  }

  /** the sun rises: 4:30 → 8:30 (the next day, when it's called in the evening) */
  dawn(seconds = 12) {
    // from the evening, the night passes: it's the next day
    if (this.hours >= 12) this.day += 1
    this.tween(4.5, 8.5, seconds)
  }

  /** advances a running transition, or the running clock (Cielo calls it once a frame) */
  update(dt: number) {
    if (!this.dur) {
      if (!this.rate || dt <= 0) return
      const h = this.hours + this.rate * dt
      this.day += Math.floor(h / 24)
      this.hours = h % 24
      this.emit()
      return
    }
    this.t = Math.min(this.dur, this.t + dt)
    const u = this.t / this.dur
    // gentle in and out, a touch slower through the colourful middle
    const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2
    this.hours = (this.from + (this.to - this.from) * e) % 24
    if (this.t >= this.dur) this.dur = 0
    this.emit()
  }

  on(fn: (c: DayClock) => void) {
    this.listeners.add(fn)
    return () => void this.listeners.delete(fn)
  }

  private emit() {
    for (const fn of this.listeners) fn(this)
  }
}

/** a stable DayClock for a page (starts at `initial` hours); pass it to <Cielo time={clock} /> */
export function useDayClock(initial = 12) {
  const clock = useMemo(() => new DayClock(initial), [])
  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { __cielo?: DayClock }).__cielo = clock
  }, [clock])
  return clock
}
