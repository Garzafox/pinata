// PROTOTYPE — the landmarks' two queues, one for the whole page. Every Landmark used to build its near version on its own
// (ten builds within 1.4 s of the first frame on a desktop, frame gaps of 683, 383 and 333 ms) and, on a phone, bake its
// impostor on its own: 14 bakes in flight at once, each with a 4× multisampled scratch target of its own, so the GPU's
// 536 MB settled became 786-883 MB at the peak (the review's figures; measured here, 524 → 854-873 MB), in a WebContent
// process whose limit is 1.5 GB. Now:
//
//   builds  one near build per idle slice (requestIdleCallback with a timeout; Safari has none, so one per frame, after
//           the paint), the job whose priority() is lowest at that moment first (the camera's distance to the nearest
//           site, so what the camera is heading for comes first). A job at −Infinity (Horno 3 on a desktop, a dev
//           `force`) doesn't wait for a slice: it runs at once on a timer, as a build always did, since idle time can be
//           starved while the CompileGate's passes run and the park's first view is waiting for it.
//   bakes   one at a time, whatever the job's priority: the next starts when the previous settles. A job that hasn't
//           settled within BAKE_TIMEOUT is abandoned (its `abandoned()` turns true, so it stops at its next step) and the
//           lane moves on, so a bake whose context was lost can't hold the others up; `resetBakes()` abandons the running
//           one at once (the context came back: its scratch target and atlases belong to the old one).
//
// The queues are plain functions of an injected scheduler (`createQueues`), so queue.test.ts runs them under Node; the
// page's own are made from the browser's. No imports, for the same reason.

export interface Scheduler {
  /** the next idle slice: `fn` once, in idle time (or after the next frame where the browser has no idle callbacks) */
  idle: (fn: () => void) => void
  /** as soon as possible, off the current call */
  soon: (fn: () => void) => void
  /** after `ms`; returns the cancel */
  later: (ms: number, fn: () => void) => () => void
}

export interface BuildJob {
  /** lower first, asked again at every dequeue; −Infinity: now, outside the slices */
  priority: () => number
  run: () => void
  /** false once its owner is gone: the job is dropped unrun */
  alive: () => boolean
}

export interface BakeJob<T> {
  priority: () => number
  /** `ctx.abandoned()` turns true once the lane gave up on this job (its timeout, a reset): it should stop */
  run: (ctx: { abandoned: () => boolean }) => Promise<T>
  alive: () => boolean
}

export interface QueueOptions {
  /** ms a bake may take before the lane moves on without it */
  bakeTimeout?: number
  /** true while the page can't run frames (a hidden tab: no requestAnimationFrame, so no bake step): the timeout waits */
  paused?: () => boolean
  /** reported when a job throws or is abandoned */
  warn?: (msg: string) => void
}

/** the longest a bake may take, ms. Alone one takes about 0.6 s on this desktop and up to 6 s with all 14 sharing the GPU;
 *  a real phone needs 25-35 s for all 14, one after another. 60 s is well past any one bake there, and still frees the lane
 *  from a lost context within a minute */
export const BAKE_TIMEOUT = 60000

export function createQueues(sched: Scheduler, opts: QueueOptions = {}) {
  const timeout = opts.bakeTimeout ?? BAKE_TIMEOUT
  const warn = opts.warn ?? (() => {})
  // who wants to know when `busy()` may have changed (the loading line after a context restore)
  const watchers = new Set<() => void>()
  const changed = () => {
    for (const fn of [...watchers]) fn()
  }

  // ── builds
  const builds: BuildJob[] = []
  let sliceAsked = false
  const slice = () => {
    sliceAsked = false
    let best = -1
    let bestP = Infinity
    for (let i = builds.length - 1; i >= 0; i--) if (!builds[i]!.alive()) builds.splice(i, 1)
    for (let i = 0; i < builds.length; i++) {
      const p = builds[i]!.priority()
      if (best < 0 || p < bestP) ((best = i), (bestP = p))
    }
    if (best >= 0) {
      const [job] = builds.splice(best, 1)
      try {
        job!.run()
      } catch (e) {
        warn(`a build threw: ${(e as Error).message}`)
      }
    }
    if (builds.length) ask()
    changed()
  }
  const ask = () => {
    if (sliceAsked) return
    sliceAsked = true
    sched.idle(slice)
  }
  const queueBuild = (job: BuildJob) => {
    if (job.priority() === -Infinity) {
      sched.soon(() => {
        if (!job.alive()) return
        try {
          job.run()
        } catch (e) {
          warn(`a build threw: ${(e as Error).message}`)
        }
      })
      return
    }
    builds.push(job)
    ask()
    changed()
  }

  // ── bakes
  interface Running {
    abandoned: boolean
    cancel: () => void
  }
  const bakes: { job: BakeJob<unknown>; done: (v: unknown) => void; fail: (e: unknown) => void }[] = []
  let running: Running | null = null
  const pump = () => {
    pumpNext()
    changed()
  }
  const pumpNext = () => {
    if (running) return
    for (let i = bakes.length - 1; i >= 0; i--) {
      if (bakes[i]!.job.alive()) continue
      // (dead: its owner is waiting for a result that will not come)
      bakes.splice(i, 1)[0]!.done(null)
    }
    if (!bakes.length) return
    let best = 0
    let bestP = bakes[0]!.job.priority()
    for (let i = 1; i < bakes.length; i++) {
      const p = bakes[i]!.job.priority()
      if (p < bestP) ((best = i), (bestP = p))
    }
    const { job, done, fail } = bakes.splice(best, 1)[0]!
    const me: Running = { abandoned: false, cancel: () => {} }
    running = me
    const leave = () => {
      me.cancel()
      if (running === me) {
        running = null
        pump()
      }
    }
    const arm = () => {
      me.cancel = sched.later(timeout, () => {
        if (me.abandoned || running !== me) return
        if (opts.paused?.()) return arm()
        me.abandoned = true
        warn(`a bake took over ${timeout / 1000} s: abandoned`)
        leave()
      })
    }
    arm()
    let p: Promise<unknown>
    try {
      p = job.run({ abandoned: () => me.abandoned })
    } catch (e) {
      p = Promise.reject(e)
    }
    p.then(
      (v) => {
        done(v)
        leave()
      },
      (e) => {
        fail(e)
        leave()
      },
    )
  }
  /** resolves with the job's result, or null when the job was dead by its turn */
  const queueBake = <T>(job: BakeJob<T>) =>
    new Promise<T | null>((resolve, reject) => {
      bakes.push({ job: job as BakeJob<unknown>, done: resolve as (v: unknown) => void, fail: reject })
      pump()
    })
  /** abandons the running bake and starts the next; nothing is requeued (the jobs waiting stay, and their owners' `alive`
   *  says whether they still mean it) */
  const resetBakes = () => {
    const me = running
    if (!me) return
    me.abandoned = true
    me.cancel()
    running = null
    pump()
  }

  /** true while a near build or a bake is waiting or running: what a context restore leaves to redo */
  const busy = () => builds.length > 0 || bakes.length > 0 || running !== null
  /** `fn` whenever busy() may have changed; returns the way to stop */
  const subscribe = (fn: () => void) => {
    watchers.add(fn)
    return () => void watchers.delete(fn)
  }

  return { queueBuild, queueBake, resetBakes, busy, subscribe, pending: () => ({ builds: builds.length, bakes: bakes.length, baking: running !== null }) }
}

// ── the page's own

const IDLE_TIMEOUT = 250

const browser: Scheduler = {
  idle: (fn) => {
    const w = window as Window & { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }
    if (w.requestIdleCallback) w.requestIdleCallback(fn, { timeout: IDLE_TIMEOUT })
    // (Safari: a frame, then off its task)
    else requestAnimationFrame(() => setTimeout(fn, 0))
  },
  soon: (fn) => void setTimeout(fn, 0),
  later: (ms, fn) => {
    const id = setTimeout(fn, ms)
    return () => clearTimeout(id)
  },
}

const page = createQueues(browser, {
  paused: () => typeof document !== 'undefined' && document.hidden,
  warn: (msg) => console.warn(`[landmarks] ${msg}`),
})

export const { queueBuild, queueBake, resetBakes, busy, subscribe } = page
