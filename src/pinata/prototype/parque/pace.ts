// PROTOTYPE — the park's frame pacer, the logic with no React or R3F in it (pacer.tsx is its side, and this is tested in
// Node): which refresh rate the screen has, when the park counts as idle, how many vsyncs go by between two drawn frames,
// and the time the frame loop is told while R3F's own loop is stopped.
//
// The park draws every vsync by default, and nothing here changes that at 60 or 75 Hz while it is being used. It draws
// every n-th vsync (counted, never by an accumulated time, whose frames bunch up: p95 26.9 ms at 75 Hz) in three cases:
// - 'capped': a screen of 120 Hz or more is drawn at 60, n = divisor(hz);
// - 'idle': nothing has moved for 1.5 s (no input, no camera motion, no running clock or tween), about 30 fps;
// - 'unfocused': the window isn't focused and the perf panel's opt-in is on, about 30 fps.
// The rate that results is hz / n, which the perf panel shows with the mode ("25 · idle" at 75 Hz, not a red 25).

export type PaceMode = 'full' | 'capped' | 'idle' | 'unfocused'

/** what the perf panel reads (not React state: it samples twice a second); pacer.tsx writes it */
export const pacing = {
  /** the pacer is running in this page (not for ?bench=1, a webdriver, or a page without a park) */
  mounted: false,
  mode: 'full' as PaceMode,
  /** the rate the mode aims at (hz / n); the panel shows the measured one */
  fps: 0,
  /** the panel's opt-in: about 30 fps while the window isn't focused */
  unfocused: false,
  /** a menu is open: the world is held (pacer.tsx's WorldPause has the frame loop, the pacer stays off it) */
  held: false,
}

const UNFOCUSED_KEY = 'parque.pacer.unfocused'

export function loadUnfocused(): boolean {
  try {
    return globalThis.localStorage?.getItem(UNFOCUSED_KEY) === '1'
  } catch {
    return false
  }
}

export function setUnfocused(on: boolean) {
  pacing.unfocused = on
  try {
    globalThis.localStorage?.setItem(UNFOCUSED_KEY, on ? '1' : '0')
  } catch {
    // private mode or storage blocked: the choice lasts until the page closes
  }
}

/** vsyncs per drawn frame that keep a fast screen at about 60: 120 and 144 Hz → 2, 75 → 1 (the +0.1 lets 114 count as 120) */
export const divisor = (hz: number) => Math.max(1, Math.floor(hz / 60 + 0.1))

/** vsyncs per drawn frame for about 30 fps: 60 → 2, 75 → 3 (25 fps), 120 → 4, 144 → 5 (28.8) */
export const slowDivisor = (hz: number) => Math.max(1, Math.round(hz / 30))

const RATES = [24, 25, 30, 48, 50, 60, 72, 75, 90, 100, 120, 144, 165, 240]

/**
 * The screen's refresh rate from rAF intervals in ms. A busy frame only makes an interval longer, so this takes a low
 * quantile instead of the median (a 75 Hz screen drawn at 50 fps has a median of 20 ms), and snaps to the usual rates so
 * that 74.9 doesn't come out as 2.497 vsyncs per 30 fps frame.
 */
export function estimateHz(intervals: readonly number[]): number {
  const v = intervals.filter((x) => x > 0 && Number.isFinite(x)).sort((a, b) => a - b)
  if (!v.length) return 60
  const hz = Math.min(360, Math.max(24, 1000 / v[Math.floor((v.length - 1) * 0.25)]!))
  return RATES.find((r) => Math.abs(hz - r) / r < 0.04) ?? Math.round(hz)
}

const RING = 60

/**
 * Keeps the refresh rate up to date from the rAF intervals, which are vsync intervals in every mode (the pacer's own rAF
 * fires on every vsync, drawn or not). The ring is the last RING intervals; once a second of them has gone by the rate is
 * estimated again. The first estimate is adopted as it is, a change only when two in a row agree, so one busy second (a
 * landmark build, a compile) doesn't flip it, and a window dragged from a 120 Hz panel to a 75 Hz monitor follows in
 * about two seconds instead of staying capped at 37.5 fps.
 */
export class HzTracker {
  private readonly ring: number[] = []
  private head = 0
  private acc = 0
  private seen = 0
  private candidate = 0
  private current = 0
  /** the adopted rate; 0 until the first second of vsyncs has been measured */
  get hz() {
    return this.current
  }
  /** one rAF interval in ms; true when the adopted rate changed */
  push(ms: number): boolean {
    if (!(ms > 0) || !Number.isFinite(ms)) return false
    if (this.ring.length < RING) this.ring.push(ms)
    else {
      this.ring[this.head] = ms
      this.head = (this.head + 1) % RING
    }
    this.acc += ms
    this.seen++
    if (this.acc < 1000 || this.seen < RING / 3) return false
    this.acc = 0
    const hz = estimateHz(this.ring)
    if (!this.current) {
      this.current = hz
      return true
    }
    if (hz === this.current) {
      this.candidate = 0
      return false
    }
    if (hz !== this.candidate) {
      this.candidate = hz
      return false
    }
    this.current = hz
    this.candidate = 0
    return true
  }
}

/** idle once nothing has happened for `after` ms; a running clock or tween (or the bench) keeps it awake */
export class Idler {
  private last: number
  readonly after: number
  constructor(now: number, after = 1500) {
    this.last = now
    this.after = after
  }
  /** an input, or the camera moved */
  wake(now: number) {
    this.last = now
  }
  idle(now: number, busy: boolean) {
    if (busy) this.last = now
    return now - this.last >= this.after
  }
}

/** true on every n-th call: the vsync counter, nothing accumulates */
export class Every {
  private k = 0
  tick(n: number) {
    if (++this.k < n) return false
    this.k = 0
    return true
  }
  reset() {
    this.k = 0
  }
}

/** the mode and the vsyncs per drawn frame for the screen's rate (a screen too slow to halve stays 'full') */
export function plan(hz: number, idle: boolean, unfocused: boolean): { mode: PaceMode; n: number } {
  const slow = slowDivisor(hz)
  if (slow > 1 && (unfocused || idle)) return { mode: unfocused ? 'unfocused' : 'idle', n: slow }
  const d = divisor(hz)
  return d > 1 ? { mode: 'capped', n: d } : { mode: 'full', n: 1 }
}

/** the THREE.Clock R3F keeps, as far as the pacer touches it */
export interface ClockLike {
  elapsedTime: number
  oldTime: number
  running: boolean
  autoStart: boolean
  stop(): void
}

/** the longest step a manual frame reports, for a tab that comes back from the background */
export const MAX_STEP = 0.1

/**
 * While R3F's loop is stopped (frameloop 'never') it takes the time of each frame as an argument and writes it over the
 * clock's. This is that time, in seconds: the clock's own plus what has passed since the last drawn frame (ms).
 */
export const manualTime = (elapsed: number, now: number, lastDrawn: number) => elapsed + Math.min(MAX_STEP, Math.max(1e-3, (now - lastDrawn) / 1000))

/**
 * Entering manual frames. R3F's setFrameloop would zero the clock, so the clock is stopped instead: getDelta() then
 * returns 0 and touches nothing, and elapsedTime stays (a clock left running under 'never' gives every useFrame a huge
 * or negative delta on the next frame).
 */
export function enterManual(clock: ClockLike) {
  clock.stop()
}

/**
 * Leaving them. clock.start() would zero elapsedTime too, so the clock runs again from the last drawn frame (ms): the
 * first delta then covers the vsyncs skipped since.
 */
export function leaveManual(clock: ClockLike, lastDrawn: number) {
  clock.oldTime = lastDrawn
  clock.running = true
  clock.autoStart = true
}

/** frames a second behind an open menu. Each one has a delta of 0, so it draws and nothing moves */
export const HELD_FPS = 5

export function holdWorld(clock: ClockLike) {
  pacing.held = true
  enterManual(clock)
}

/** `now` (ms) is where the next delta counts from, so the time behind the menu is never counted */
export function freeWorld(clock: ClockLike, now: number) {
  pacing.held = false
  leaveManual(clock, now)
}
