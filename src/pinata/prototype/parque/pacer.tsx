// PROTOTYPE — the park's frame pacer (the rules and their numbers are in pace.ts): inside the Canvas, it lets R3F draw
// every vsync until the page is idle (nothing moved for 1.5 s), the window is unfocused with the panel's opt-in on, or
// the screen is 120 Hz or more, and then takes the frame loop over: frameloop 'never', and advance() on every n-th
// vsync from its own requestAnimationFrame. Input wakes it at once, from the event itself (so R3F's loop is back for
// the very next vsync); a moving camera wakes it from the frame that saw it move. Mounted by ParkSun once the
// CompileGate is done, so the warm-up frames and the first measure of the refresh rate aren't paced; never in
// ?bench=1, and not under a webdriver unless the dev door window.__pacer = { force: true } is set (the bench is never paced).
//
// R3F keeps one THREE.Clock for the useFrames' delta and elapsedTime. A clock left running under 'never' would give
// the next frame a delta of "now" and setFrameloop zeroes elapsedTime, so neither is used: see enterManual and
// leaveManual in pace.ts. advance() writes the timestamp it is given over the clock's elapsedTime and the delta is the
// difference, which is why the timestamp is the clock's elapsedTime plus the real time since the last drawn frame.
//
// WorldPause is the one pause of the park: all game time is a useFrame delta, so behind an open menu it takes the loop
// over and hands advance() the clock's own elapsedTime.
import { advance, useFrame, useThree } from '@react-three/fiber'
import { useCallback, useEffect, useRef } from 'react'
import type * as THREE from 'three'
import { skyClock } from '../cielo/Cielo'
import { Every, HELD_FPS, HzTracker, Idler, type PaceMode, enterManual, freeWorld, holdWorld, leaveManual, loadUnfocused, manualTime, pacing, plan } from './pace'

export { pacing } from './pace'

/** window.__pacer in dev: `force` lets the pacer run under a webdriver (a headless Chrome's rAF is 60 Hz), `state` is what it is doing */
interface PacerDoor {
  force?: boolean
  state?: { hz: number; n: number; mode: string }
}

/** a camera that moved less than this (summed over position, rotation and zoom) is standing still: the orbit's damping coast ends in dust */
const MOVED = 1e-5
const WAKE: (keyof WindowEventMap)[] = ['pointerdown', 'pointermove', 'pointerup', 'keydown', 'keyup', 'wheel', 'touchstart', 'touchmove', 'resize', 'focus']

export function WorldPause({ paused }: { paused: boolean }) {
  const get = useThree((st) => st.get)
  const set = useThree((st) => st.set)
  const size = useThree((st) => st.size)
  const dpr = useThree((st) => st.viewport.dpr)
  const draw = useCallback(() => {
    const st = get()
    if (pacing.held && !document.hidden) advance(st.clock.elapsedTime, true, st)
  }, [get])

  useEffect(() => {
    if (!paused) return
    const st = get()
    holdWorld(st.clock)
    st.internal.frames = 0
    set({ frameloop: 'never' })
    draw()
    const id = setInterval(draw, 1000 / HELD_FPS)
    document.addEventListener('visibilitychange', draw)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', draw)
      freeWorld(get().clock, performance.now())
      set({ frameloop: 'always' })
    }
  }, [paused, get, set, draw])

  // a new size or pixel ratio clears the canvas
  useEffect(draw, [size, dpr, draw])
  return null
}

export function Pacer() {
  const get = useThree((st) => st.get)
  const set = useThree((st) => st.set)
  const camera = useThree((st) => st.camera)
  // the loop's own state; effects and the frame subscriber share it
  const run = useRef<{ wake: (now: number) => void } | null>(null)
  const seen = useRef({ x: NaN, y: NaN, z: NaN, qx: 0, qy: 0, qz: 0, qw: 0, zoom: 0, fov: 0 })

  useEffect(() => {
    const dev = import.meta.env.DEV ? ((window as unknown as { __pacer?: PacerDoor }).__pacer ??= {}) : undefined
    const bench = /^(1|true)$/.test(new URLSearchParams(location.search).get('bench') ?? '')
    if (bench || (navigator.webdriver && !dev?.force)) return
    pacing.unfocused = loadUnfocused()
    pacing.mounted = true
    pacing.mode = 'full'

    const idler = new Idler(performance.now())
    const every = new Every()
    const tracker = new HzTracker()
    let hz = 0
    const manual = () => get().frameloop === 'never'
    let n = 1
    let lastDrawn = 0
    let lastTick = 0
    let shownMode: PaceMode | '' = ''
    let shownN = 0
    let shownHz = 0
    let raf = 0

    // every vsync evaluates, so this writes only when the mode, n or the rate changed
    const publish = (mode: PaceMode) => {
      if (mode === shownMode && n === shownN && hz === shownHz) return
      shownMode = mode
      shownN = n
      shownHz = hz
      pacing.mode = mode
      pacing.fps = hz / n
      if (dev) dev.state = { hz, n, mode }
    }
    const enter = () => {
      const st = get()
      enterManual(st.clock)
      // frames R3F's loop was still owed (an invalidate) would run with the loop's millisecond timestamp as the time
      st.internal.frames = 0
      set({ frameloop: 'never' })
      lastDrawn = performance.now()
      every.reset()
    }
    const leave = () => {
      if (pacing.held || !manual()) return
      // the clock first: set() itself restarts R3F's loop, through its store subscription, and its first frame reads the clock
      leaveManual(get().clock, lastDrawn)
      set({ frameloop: 'always' })
    }
    /** the mode for this vsync; enters or leaves the manual frames when it needs to */
    const evaluate = (now: number) => {
      if (!hz || pacing.held) return
      const p = plan(hz, idler.idle(now, skyClock.live), pacing.unfocused && !document.hasFocus())
      n = p.n
      if (p.n > 1 && !manual()) enter()
      else if (p.n === 1) leave()
      publish(p.mode)
    }
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      if (pacing.held) {
        lastTick = 0
        return
      }
      // the refresh rate, measured on every vsync of the session: a window moves between screens
      if (lastTick) tracker.push(now - lastTick)
      lastTick = now
      hz = tracker.hz
      if (!hz) return
      evaluate(now)
      if (manual() && every.tick(n)) {
        const st = get()
        const t = manualTime(st.clock.elapsedTime, now, lastDrawn)
        // before advance(): a camera that moves in this frame wakes the loop from inside it, and leave() needs this frame's time
        lastDrawn = now
        advance(t, true, st)
      }
    }
    raf = requestAnimationFrame(tick)

    const wake = (now: number) => {
      idler.wake(now)
      evaluate(now)
    }
    run.current = { wake }
    const onInput = () => wake(performance.now())
    for (const e of WAKE) window.addEventListener(e, onInput, { capture: true, passive: true })
    document.addEventListener('visibilitychange', onInput)
    return () => {
      cancelAnimationFrame(raf)
      for (const e of WAKE) window.removeEventListener(e, onInput, { capture: true })
      document.removeEventListener('visibilitychange', onInput)
      leave()
      run.current = null
      pacing.mounted = false
      pacing.mode = 'full'
      pacing.fps = 0
    }
  }, [get, set])

  // the camera moving wakes it (the fly camera, the gardener's follow, the orbit's coast); read once per drawn frame
  useFrame(() => {
    const k = seen.current
    const p = camera.position
    const q = camera.quaternion
    const { zoom, fov } = camera as THREE.PerspectiveCamera
    const d = Math.abs(p.x - k.x) + Math.abs(p.y - k.y) + Math.abs(p.z - k.z) + Math.abs(q.x - k.qx) + Math.abs(q.y - k.qy) + Math.abs(q.z - k.qz) + Math.abs(q.w - k.qw) + Math.abs(zoom - k.zoom) + Math.abs(fov - k.fov)
    if (!(d < MOVED)) run.current?.wake(performance.now())
    k.x = p.x
    k.y = p.y
    k.z = p.z
    k.qx = q.x
    k.qy = q.y
    k.qz = q.z
    k.qw = q.w
    k.zoom = zoom
    k.fov = fov
  })
  return null
}
