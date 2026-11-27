import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type Scheduler, createQueues } from './queue.ts'

/** a scheduler the test drives by hand: idle slices and timers run when it says */
function fake() {
  let idle: (() => void)[] = []
  let soon: (() => void)[] = []
  const timers = new Map<number, { at: number; fn: () => void }>()
  let now = 0
  let id = 0
  const sched: Scheduler = {
    idle: (fn) => void idle.push(fn),
    soon: (fn) => void soon.push(fn),
    later: (ms, fn) => {
      const k = ++id
      timers.set(k, { at: now + ms, fn })
      return () => void timers.delete(k)
    },
  }
  return {
    sched,
    /** one idle slice: the callbacks asked for so far (not the ones they ask for) */
    slice: () => {
      const run = idle
      idle = []
      for (const f of run) f()
      return run.length
    },
    flushSoon: () => {
      const run = soon
      soon = []
      for (const f of run) f()
      return run.length
    },
    advance: (ms: number) => {
      now += ms
      for (const [k, t] of [...timers]) {
        if (t.at <= now) {
          timers.delete(k)
          t.fn()
        }
      }
    },
    timers: () => timers.size,
  }
}
const tick = () => new Promise<void>((r) => setImmediate(r))
const job = (log: string[], name: string, priority: number | (() => number), alive: () => boolean = () => true) => ({
  priority: typeof priority === 'number' ? () => priority : priority,
  alive,
  run: () => void log.push(name),
})

test('builds: one job per idle slice, the lowest priority first', () => {
  const f = fake()
  const q = createQueues(f.sched)
  const log: string[] = []
  q.queueBuild(job(log, 'far', 300))
  q.queueBuild(job(log, 'near', 20))
  q.queueBuild(job(log, 'mid', 90))
  assert.deepEqual(log, [])
  f.slice()
  assert.deepEqual(log, ['near'])
  f.slice()
  assert.deepEqual(log, ['near', 'mid'])
  f.slice()
  assert.deepEqual(log, ['near', 'mid', 'far'])
  assert.equal(f.slice(), 0, 'nothing is asked for once the queue is empty')
})

test('builds: the priority is asked again at each dequeue (the camera moved)', () => {
  const f = fake()
  const q = createQueues(f.sched)
  const log: string[] = []
  const camera = { x: 0 }
  q.queueBuild(job(log, 'west', () => Math.abs(camera.x + 100)))
  q.queueBuild(job(log, 'east', () => Math.abs(camera.x - 100)))
  camera.x = 90
  f.slice()
  assert.deepEqual(log, ['east'])
  camera.x = -90
  q.queueBuild(job(log, 'last', 1000))
  f.slice()
  assert.deepEqual(log, ['east', 'west'])
})

test('builds: a dead job is skipped and never runs', () => {
  const f = fake()
  const q = createQueues(f.sched)
  const log: string[] = []
  let gone = false
  q.queueBuild(job(log, 'unmounted', 1, () => !gone))
  q.queueBuild(job(log, 'live', 50))
  gone = true
  f.slice()
  assert.deepEqual(log, ['live'], 'the nearer job was dead: the slice ran the next one')
  assert.equal(f.slice(), 0)
})

test('builds: a job at −Infinity runs at once on a timer, outside the idle slices', () => {
  const f = fake()
  const q = createQueues(f.sched)
  const log: string[] = []
  q.queueBuild(job(log, 'ordinary', 5))
  q.queueBuild(job(log, 'horno3', -Infinity))
  assert.deepEqual(log, [])
  assert.equal(f.flushSoon(), 1)
  assert.deepEqual(log, ['horno3'])
  f.slice()
  assert.deepEqual(log, ['horno3', 'ordinary'])
})

test('builds: a job that throws does not stop the slices', () => {
  const warned: string[] = []
  const f = fake()
  const q = createQueues(f.sched, { warn: (m) => warned.push(m) })
  const log: string[] = []
  q.queueBuild({ priority: () => 1, alive: () => true, run: () => void assert.fail('boom') })
  q.queueBuild(job(log, 'after', 2))
  f.slice()
  f.slice()
  assert.deepEqual(log, ['after'])
  assert.equal(warned.length, 1)
})

test('bakes: one at a time, the next starts when the previous settles, whatever the priority', async () => {
  const f = fake()
  const q = createQueues(f.sched)
  const started: string[] = []
  const finish: Record<string, (v: string) => void> = {}
  const bake = (name: string, priority: number) =>
    q.queueBake({
      priority: () => priority,
      alive: () => true,
      run: () => {
        started.push(name)
        return new Promise<string>((r) => (finish[name] = r))
      },
    })
  const a = bake('a', 50)
  const b = bake('b', 10)
  const c = bake('c', 30)
  assert.deepEqual(started, ['a'], 'a was alone when it was queued; b and c wait')
  finish.a!('A')
  assert.equal(await a, 'A')
  await tick()
  assert.deepEqual(started, ['a', 'b'], 'then the nearest of those waiting')
  assert.deepEqual(q.pending(), { builds: 0, bakes: 1, baking: true })
  finish.b!('B')
  assert.equal(await b, 'B')
  await tick()
  finish.c!('C')
  assert.equal(await c, 'C')
  assert.deepEqual(started, ['a', 'b', 'c'])
  assert.deepEqual(q.pending(), { builds: 0, bakes: 0, baking: false })
  assert.equal(f.timers(), 0, 'every job cancelled its timeout')
})

test('bakes: a failed job passes its error on and the lane goes on', async () => {
  const f = fake()
  const q = createQueues(f.sched)
  const bad = q.queueBake({ priority: () => 1, alive: () => true, run: () => Promise.reject(new Error('lost')) })
  const good = q.queueBake({ priority: () => 2, alive: () => true, run: () => Promise.resolve('ok') })
  await assert.rejects(bad, /lost/)
  assert.equal(await good, 'ok')
})

test('bakes: a job that is dead by its turn resolves null without running', async () => {
  const f = fake()
  const q = createQueues(f.sched)
  let release: (v: string) => void = () => {}
  const first = q.queueBake({ priority: () => 1, alive: () => true, run: () => new Promise<string>((r) => (release = r)) })
  let ran = false
  let alive = true
  const second = q.queueBake({ priority: () => 2, alive: () => alive, run: () => ((ran = true), Promise.resolve('x')) })
  alive = false
  release('done')
  assert.equal(await first, 'done')
  assert.equal(await second, null)
  assert.equal(ran, false)
})

test('bakes: a hung job is abandoned at the timeout, and the lane moves on', async () => {
  const warned: string[] = []
  const f = fake()
  const q = createQueues(f.sched, { bakeTimeout: 1000, warn: (m) => warned.push(m) })
  let abandoned = () => false
  q.queueBake({
    priority: () => 1,
    alive: () => true,
    run: (ctx) => ((abandoned = ctx.abandoned), new Promise<string>(() => {})),
  })
  const next = q.queueBake({ priority: () => 2, alive: () => true, run: () => Promise.resolve('next') })
  f.advance(999)
  assert.equal(abandoned(), false)
  assert.equal(q.pending().bakes, 1)
  f.advance(1)
  assert.equal(abandoned(), true, 'the hung job is told to stop')
  assert.equal(await next, 'next')
  assert.equal(warned.length, 1)
})

test('bakes: the timeout waits while the page is paused (a hidden tab draws no frames)', async () => {
  const f = fake()
  let hidden = true
  const q = createQueues(f.sched, { bakeTimeout: 1000, paused: () => hidden })
  let abandoned = () => false
  let release: (v: string) => void = () => {}
  const p = q.queueBake({ priority: () => 1, alive: () => true, run: (ctx) => ((abandoned = ctx.abandoned), new Promise<string>((r) => (release = r))) })
  f.advance(1000)
  f.advance(1000)
  assert.equal(abandoned(), false, 'still running after two timeouts: the tab was hidden')
  hidden = false
  f.advance(1000)
  assert.equal(abandoned(), true, 'visible again: the clock ran out')
  release('late')
  assert.equal(await p, 'late', 'a bake that does settle late still hands its result to its owner')
})

test('bakes: resetBakes abandons the running job at once, requeues nothing, and starts the next', async () => {
  const f = fake()
  const q = createQueues(f.sched)
  const started: string[] = []
  let abandoned = () => false
  q.queueBake({
    priority: () => 1,
    alive: () => true,
    run: (ctx) => (started.push('old'), (abandoned = ctx.abandoned), new Promise<string>(() => {})),
  })
  const next = q.queueBake({ priority: () => 2, alive: () => true, run: () => (started.push('next'), Promise.resolve('n')) })
  assert.deepEqual(started, ['old'])
  q.resetBakes()
  assert.equal(abandoned(), true)
  assert.equal(await next, 'n')
  assert.deepEqual(started, ['old', 'next'], 'the abandoned job is not run again')
  assert.equal(f.timers(), 0)
  q.resetBakes() // (nothing running: no-op)
})

test('busy: true while a build or a bake waits or runs, and subscribers hear each change', async () => {
  const f = fake()
  const q = createQueues(f.sched)
  const seen: boolean[] = []
  const off = q.subscribe(() => seen.push(q.busy()))
  assert.equal(q.busy(), false)
  q.queueBuild(job([], 'b', 10))
  assert.equal(q.busy(), true, 'a build is waiting')
  f.slice()
  assert.equal(q.busy(), false)
  let release: (v: string) => void = () => {}
  const p = q.queueBake({ priority: () => 1, alive: () => true, run: () => new Promise<string>((r) => (release = r)) })
  assert.equal(q.busy(), true, 'a bake is running')
  release('x')
  await p
  assert.equal(q.busy(), false)
  assert.equal(seen.at(-1), false, 'the last news is that it went quiet')
  assert.ok(seen.includes(true))
  off()
  const n = seen.length
  q.queueBuild(job([], 'c', 10))
  assert.equal(seen.length, n, 'no news after unsubscribing')
})

test('busy: a reset with nothing waiting leaves it quiet', () => {
  const f = fake()
  const q = createQueues(f.sched)
  q.queueBake({ priority: () => 1, alive: () => true, run: () => new Promise<string>(() => {}) })
  assert.equal(q.busy(), true)
  q.resetBakes()
  assert.equal(q.busy(), false)
})
