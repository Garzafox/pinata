import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { type ClockLike, Every, HzTracker, Idler, MAX_STEP, divisor, enterManual, estimateHz, freeWorld, holdWorld, leaveManual, manualTime, pacing, plan, slowDivisor } from './pace.ts'

test('the vsync divisor keeps a fast screen at about 60 and leaves the rest alone', () => {
  const table: [number, number][] = [[30, 1], [50, 1], [60, 1], [72, 1], [75, 1], [90, 1], [100, 1], [114, 2], [119.6, 2], [120, 2], [144, 2], [165, 2], [180, 3], [240, 4]]
  for (const [hz, n] of table) assert.equal(divisor(hz), n, `${hz} Hz`)
})

test('the idle rate is hz / round(hz / 30): 30 at 60, 25 at 75, 30 at 120, 28.8 at 144', () => {
  const rate = (hz: number) => hz / slowDivisor(hz)
  assert.equal(rate(60), 30)
  assert.equal(rate(75), 25)
  assert.equal(rate(120), 30)
  assert.equal(rate(144), 28.8)
  assert.equal(slowDivisor(30), 1)
  assert.equal(slowDivisor(24), 1)
})

test('the refresh rate comes from the quick vsyncs, and snaps to the usual rates', () => {
  const at = (hz: number, busy = 0) => Array.from({ length: 60 }, (_, i) => 1000 / hz + (i % 3 === 0 ? busy : 0) + ((i % 5) - 2) * 0.05)
  assert.equal(estimateHz(at(60)), 60)
  assert.equal(estimateHz(at(75)), 75)
  assert.equal(estimateHz(at(120)), 120)
  assert.equal(estimateHz(at(144)), 144)
  // a third of the frames running long (a 75 Hz screen drawn at 50 fps in places) doesn't make it a 50 Hz one
  assert.equal(estimateHz(at(75, 7)), 75)
  assert.equal(estimateHz([]), 60)
})

/** feeds the tracker `seconds` of vsyncs at `hz`; every `long`-th interval (if given) is `longMs` instead. Returns the time the hz first read `expect`, in ms */
function run(tracker: HzTracker, hz: number, seconds: number, long = 0, longMs = 0, expect = 0) {
  let t = 0
  let at = -1
  for (let i = 0; t < seconds * 1000; i++) {
    const ms = long && i % long === 0 ? longMs : 1000 / hz
    t += ms
    tracker.push(ms)
    if (expect && at < 0 && tracker.hz === expect) at = t
  }
  return at
}

test('the tracker keeps measuring: a window moved from a 120 Hz panel to a 75 Hz monitor reads 75 within about 2 s', () => {
  const tracker = new HzTracker()
  assert.equal(tracker.hz, 0)
  run(tracker, 120, 3)
  assert.equal(tracker.hz, 120)
  // every phase of the one-second count against the switch
  for (const lead of [0, 0.2, 0.4, 0.6, 0.8]) {
    const t = new HzTracker()
    run(t, 120, 3 + lead)
    assert.equal(t.hz, 120)
    const at = run(t, 75, 4, 0, 0, 75)
    assert.ok(at > 0 && at < 2800, `read 75 after ${at} ms (lead ${lead})`)
  }
})

test('one busy second inside a 75 Hz run does not change the rate', () => {
  const tracker = new HzTracker()
  run(tracker, 75, 3)
  assert.equal(tracker.hz, 75)
  // a second of 2-vsync intervals (a landmark build), then steady again
  run(tracker, 37.5, 1)
  assert.equal(tracker.hz, 75)
  run(tracker, 75, 3)
  assert.equal(tracker.hz, 75)
})

test('a 120 Hz run with a third of its frames long stays 120, and a janky first second is corrected later', () => {
  const tracker = new HzTracker()
  run(tracker, 120, 5, 3, 25)
  assert.equal(tracker.hz, 120)
  // the first second all long (compiles and builds) reads 38 Hz at first; steady vsyncs bring the 75 back
  const late = new HzTracker()
  run(late, 37.5, 1.2)
  assert.equal(late.hz, 38)
  const at = run(late, 75, 4, 0, 0, 75)
  assert.ok(at > 0 && at < 2800, `read 75 after ${at} ms`)
})

test('the plan: nothing changes at 60 and 75 Hz while active, a fast screen is capped, idle and unfocused go to 30', () => {
  assert.deepEqual(plan(60, false, false), { mode: 'full', n: 1 })
  assert.deepEqual(plan(75, false, false), { mode: 'full', n: 1 })
  assert.deepEqual(plan(120, false, false), { mode: 'capped', n: 2 })
  assert.deepEqual(plan(144, false, false), { mode: 'capped', n: 2 })
  assert.deepEqual(plan(60, true, false), { mode: 'idle', n: 2 })
  assert.deepEqual(plan(75, true, false), { mode: 'idle', n: 3 })
  assert.deepEqual(plan(120, true, false), { mode: 'idle', n: 4 })
  assert.deepEqual(plan(144, true, false), { mode: 'idle', n: 5 })
  assert.deepEqual(plan(75, false, true), { mode: 'unfocused', n: 3 })
  assert.deepEqual(plan(120, true, true), { mode: 'unfocused', n: 4 })
  // a screen too slow to halve stays as it is
  assert.deepEqual(plan(30, true, true), { mode: 'full', n: 1 })
})

test('every n-th vsync is drawn, counted and not timed', () => {
  const every = new Every()
  const drawn = (n: number, vsyncs: number) => Array.from({ length: vsyncs }, () => every.tick(n)).filter(Boolean).length
  assert.equal(drawn(1, 60), 60)
  assert.equal(drawn(2, 60), 30)
  assert.equal(drawn(3, 75), 25)
  assert.equal(drawn(4, 120), 30)
  every.reset()
  assert.deepEqual([every.tick(3), every.tick(3), every.tick(3), every.tick(3)], [false, false, true, false])
})

test('idle after 1.5 s of nothing; input or camera motion wakes it at once; a live clock or the bench keeps it awake', () => {
  const idler = new Idler(0)
  assert.equal(idler.idle(0, false), false)
  assert.equal(idler.idle(1499, false), false)
  assert.equal(idler.idle(1500, false), true)
  assert.equal(idler.idle(60000, false), true)
  // input
  idler.wake(61000)
  assert.equal(idler.idle(61000, false), false)
  assert.equal(idler.idle(62499, false), false)
  assert.equal(idler.idle(62500, false), true)
  // a clock that runs (or a tween) never lets it be idle, and the 1.5 s count only starts when it stops
  assert.equal(idler.idle(100000, true), false)
  assert.equal(idler.idle(200000, true), false)
  assert.equal(idler.idle(201499, false), false)
  assert.equal(idler.idle(201500, false), true)
})

/** THREE.Clock's getDelta and stop, with the time handed in, and R3F's update() around it (events-*.esm.js) */
class FakeClock implements ClockLike {
  elapsedTime = 0
  oldTime = 0
  running = true
  autoStart = true
  now: number
  constructor(now: number) {
    this.now = now
    this.oldTime = now
  }
  getDelta() {
    let diff = 0
    if (this.autoStart && !this.running) {
      this.running = true
      this.oldTime = this.now
      this.elapsedTime = 0
      return 0
    }
    if (this.running) {
      diff = (this.now - this.oldTime) / 1000
      this.oldTime = this.now
      this.elapsedTime += diff
    }
    return diff
  }
  stop() {
    this.getDelta()
    this.running = false
    this.autoStart = false
  }
}

test('across idle, wake, idle, wake every delta is in (0, 0.2) and the elapsed time never goes back', () => {
  const clock = new FakeClock(5000)
  let frameloop: 'always' | 'never' = 'always'
  const frames: { delta: number; elapsed: number }[] = []
  /** R3F's update(timestamp): the clock's delta, or in 'never' the timestamp written over the clock */
  const update = (timestamp?: number) => {
    let delta = clock.getDelta()
    if (frameloop === 'never' && typeof timestamp === 'number') {
      delta = timestamp - clock.elapsedTime
      clock.oldTime = clock.elapsedTime
      clock.elapsedTime = timestamp
    }
    frames.push({ delta, elapsed: clock.elapsedTime })
  }
  const vsync = 1000 / 75
  let lastDrawn = clock.now
  let manual = false
  const every = new Every()
  // the pacer's loop: 'phases' are [vsyncs, manual with n]
  const phases: [number, number][] = [[40, 1], [120, 3], [30, 1], [90, 3], [5, 1], [60, 5], [20, 1]]
  update() // the clock's first frame
  for (const [count, n] of phases) {
    for (let i = 0; i < count; i++) {
      clock.now += vsync
      if (n > 1 && !manual) {
        enterManual(clock)
        frameloop = 'never'
        lastDrawn = clock.now
        every.reset()
        manual = true
      } else if (n === 1 && manual) {
        frameloop = 'always'
        leaveManual(clock, lastDrawn)
        manual = false
      }
      if (manual) {
        if (every.tick(n)) {
          update(manualTime(clock.elapsedTime, clock.now, lastDrawn))
          lastDrawn = clock.now
        }
      } else update()
    }
  }
  assert.ok(frames.length > 100)
  let prev = 0
  for (const f of frames.slice(1)) {
    assert.ok(f.delta > 0 && f.delta < 0.2, `delta ${f.delta}`)
    assert.ok(f.elapsed > prev, `elapsed ${f.elapsed} after ${prev}`)
    prev = f.elapsed
  }
  // manual frames are n vsyncs apart: no gap, no overlap
  const total = frames.reduce((a, f) => a + f.delta, 0)
  const wall = (clock.now - 5000) / 1000
  assert.ok(Math.abs(total - wall) < 0.2, `time lost or made: ${total} s of deltas in ${wall} s`)
})

test('a wake inside a manual frame (the camera moved) counts its interval once', () => {
  const clock = new FakeClock(5000)
  const frames: { delta: number; elapsed: number }[] = []
  let frameloop: 'always' | 'never' = 'always'
  /** R3F's update(timestamp): the clock's delta or the timestamp written over it, then the useFrames, which may leave manual */
  const update = (timestamp?: number, inFrame?: () => void) => {
    let delta = clock.getDelta()
    if (frameloop === 'never' && typeof timestamp === 'number') {
      delta = timestamp - clock.elapsedTime
      clock.oldTime = clock.elapsedTime
      clock.elapsedTime = timestamp
    }
    frames.push({ delta, elapsed: clock.elapsedTime })
    inFrame?.()
  }
  const vsync = 1000 / 60
  let lastDrawn = clock.now
  update()
  enterManual(clock)
  frameloop = 'never'
  lastDrawn = clock.now
  const every = new Every()
  for (let i = 1; i <= 8; i++) {
    clock.now += vsync
    if (!every.tick(2)) continue
    // pacer.tsx: lastDrawn is this frame's before advance(), so a leave() inside it starts the clock from here
    const t = manualTime(clock.elapsedTime, clock.now, lastDrawn)
    lastDrawn = clock.now
    update(t, i === 8 ? () => {
      frameloop = 'always'
      leaveManual(clock, lastDrawn)
    } : undefined)
  }
  for (let i = 0; i < 6; i++) {
    clock.now += vsync
    update()
  }
  // the first frame after the leave (frames[4] is the one that left) is one vsync long, not the idle interval and a vsync
  const first = frames[5]!
  assert.ok(Math.abs(first.delta - vsync / 1000) < 1e-6, `first delta ${first.delta}`)
  for (const f of frames.slice(1)) assert.ok(f.delta > 0 && f.delta < 0.2, `delta ${f.delta}`)
  const total = frames.reduce((a, f) => a + f.delta, 0)
  const wall = (clock.now - 5000) / 1000
  assert.ok(Math.abs(total - wall) < 1e-6, `${total} s of deltas in ${wall} s`)
})

test('a tab coming back from the background reports at most MAX_STEP', () => {
  assert.equal(manualTime(10, 60000, 1000), 10 + MAX_STEP)
  assert.ok(manualTime(10, 1000, 1000) > 10)
})

test('a held world gets no time, and runs on from the same moment with no jump', (t) => {
  let now = 1000
  t.mock.method(performance, 'now', () => now)
  const clock = new THREE.Clock()
  clock.getDelta()
  now += 2000
  clock.getDelta()
  const before = clock.elapsedTime

  holdWorld(clock)
  assert.equal(pacing.heldByMenu, true)
  now += 10_000
  assert.equal(clock.getDelta(), 0)
  assert.equal(clock.elapsedTime, before)

  freeWorld(clock, now)
  assert.equal(pacing.heldByMenu, false)
  now += 16
  assert.ok(Math.abs(clock.getDelta() - 0.016) < 1e-9)
  assert.ok(Math.abs(clock.elapsedTime - before - 0.016) < 1e-9)
})
