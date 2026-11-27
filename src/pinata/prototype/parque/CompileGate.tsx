// PROTOTYPE — keeps a loading line up over the canvas until the scene's programs are compiled, so the first visible
// frame isn't a multi-second freeze (park 2.6 s warm / 4.5 s cold / 10.8 s on a phone, jardín 4.5 s): inside a
// <Canvas>, it takes over the render (a positive-priority useFrame makes R3F skip its own gl.render, while every other
// useFrame keeps running — the landmark builds, the fauna, the moon; frameloop='never' would stop them), puts the line
// over the page, and meanwhile: the shadow map type goes from PCFSoft to PCF first (three makes that same swap on its
// first shadow render, and it changes every shadow-receiving program's key, so compiling before it compiles twice),
// then passes of the night patch on everything the scene holds (the per-render catch doesn't run while nothing is
// drawn; new arrivals need it before they compile) and gl.compileAsync(scene, camera) (the main programs, off the main
// thread where the browser has KHR_parallel_shader_compile), repeated until a pass adds no programs — what mounts while
// one pass waits (landmark near versions, the gardener, piñatas) is picked up by the next. Then one warm frame, shadow
// map included, for the shadow and depth programs compileAsync doesn't cover — still behind the line. After 10 s for
// all the passes (a lost context waits it out) the warm frame takes whatever is left synchronously. Then the line goes
// and R3F draws again. What mounts later (trees, near versions, piñatas) is compiled by its own precompile, not here.
// A WebGL context that is lost and comes back (an app switch on a phone) makes three compile every program again: the
// park mounts the gate again, keyed by the GL epoch (./epoch.ts), with `again` for its words, and it goes the same way,
// as soon as a pass finds no new program or after the same deadline; the bakes that follow (the landmarks' impostors,
// 25-35 s on a phone) are not behind it: <RebakeLine> says so for that restore's rebuilds alone, on top of a park that
// keeps drawing.
// The line is made by the gate only once R3F has measured the canvas and mounted its children, a few frames after the
// page's own line, and the bare page shows in between; a page that can render <CompileLine> beside its <Canvas> has the
// line up in the same commit that mounts the canvas, and the gate leaves it to that (the jardín does; the park's Scene
// adds <CompileLine what="el parque" /> as the first child of its .page once its Park.tsx edits land).
// `gating()` is for the benches, which must not time the gate's empty frames.
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react'
import * as THREE from 'three'
import { busy, subscribe } from '../edificios/queue'
import { catchNoche } from './night/material'
import g from './CompileGate.module.css'

const DEADLINE = 10000
let open = 0
/** the <CompileLine>s showing, and how many gates have finished (a line hides when one finishes after it mounted) */
let lines = 0
let finished = 0
const listeners = new Set<() => void>()

/** true while any gate is mounted and not done */
export const gating = () => open > 0

const watchFinished = (fn: () => void) => {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}

/** The loading line as plain DOM, for a page to render beside its <Canvas>: unlike the gate's own, it doesn't wait for R3F to mount the canvas's children. It goes when a gate finishes. */
export function CompileLine({ what }: { what: string }) {
  const [mountedAt] = useState(() => finished)
  const gates = useSyncExternalStore(watchFinished, () => finished, () => 0)
  return gates > mountedAt ? null : <Line what={what} />
}

/** the showing line: it counts itself in `lines` and ticks its seconds only while it is on screen */
function Line({ what }: { what: string }) {
  const [seconds, setSeconds] = useState(0)
  useLayoutEffect(() => {
    lines++
    return () => void lines--
  }, [])
  useEffect(() => {
    const id = setInterval(() => setSeconds((n) => n + 1), 1000)
    return () => clearInterval(id)
  }, [])
  return (
    <p className={g.gate}>
      Cargando {what}… compilando · {seconds} s
    </p>
  )
}

export function CompileGate({ what, again, onDone }: { what: string; /** after a lost context: the words say it's coming back, not loading */ again?: boolean; onDone?: () => void }) {
  const [done, setDone] = useState(false)
  if (done) return null
  return (
    <Gate
      what={what}
      again={again}
      onDone={() => {
        setDone(true)
        finished++
        listeners.forEach((fn) => fn())
        onDone?.()
      }}
    />
  )
}

function Gate({ what, again, onDone }: { what: string; again?: boolean; onDone: () => void }) {
  const gl = useThree((st) => st.gl)
  const scene = useThree((st) => st.scene)
  const camera = useThree((st) => st.camera)
  // R3F skips its own render while any subscriber has a positive priority; the rest of the frame loop runs as usual
  useFrame(() => {}, 1)
  useLayoutEffect(() => {
    open++
    return () => {
      open--
    }
  }, [])
  // the line, there before the first paint
  useLayoutEffect(() => {
    const host = gl.domElement.parentElement
    if (!host || lines > 0) return
    const p = document.createElement('p')
    p.className = g.gate
    const t0 = performance.now()
    const say = () => (p.textContent = `${again ? 'Recuperando' : 'Cargando'} ${what}… compilando · ${Math.round((performance.now() - t0) / 1000)} s`)
    say()
    host.appendChild(p)
    const tick = setInterval(say, 1000)
    return () => {
      clearInterval(tick)
      p.remove()
    }
  }, [gl, what, again])
  useEffect(() => {
    // (StrictMode runs this twice in dev: only the live run finishes)
    let live = true
    let deadline = 0
    const log = { started: performance.now(), compiled: 0, warmMs: 0, done: 0, timedOut: false, passes: 0 }
    if (import.meta.env.DEV) (window as { __compileGate?: typeof log }).__compileGate = log
    const raf = requestAnimationFrame(async () => {
      // three 0.186 swaps PCFSoft for PCF on its first shadow render (the warm frame), which changes the key of every
      // shadow-receiving program: done first, the programs compileAsync builds are the ones the frame draws
      if (gl.shadowMap.type === THREE.PCFSoftShadowMap) gl.shadowMap.type = THREE.PCFShadowMap
      const late = new Promise<'late'>((res) => (deadline = window.setTimeout(() => res('late'), DEADLINE)))
      for (;;) {
        // the night patch stands in for the per-render catch, which doesn't run while nothing is drawn (it does nothing in the jardín)
        catchNoche(scene, scene)
        const n = gl.info.programs?.length ?? 0
        const r = await Promise.race([gl.compileAsync(scene, camera).then(() => 'ok' as const, () => 'ok' as const), late])
        if (!live) return
        log.passes++
        log.timedOut = r === 'late'
        // stop on the deadline, or when a pass found nothing new to compile
        if (log.timedOut || (gl.info.programs?.length ?? 0) === n) break
      }
      clearTimeout(deadline)
      log.compiled = performance.now()
      // the warm frame: the shadow and depth programs compileAsync leaves out, compiled behind the line (on a timeout, the leftovers too)
      gl.shadowMap.needsUpdate = true
      gl.setRenderTarget(null)
      gl.render(scene, camera)
      log.warmMs = performance.now() - log.compiled
      log.done = performance.now()
      onDone()
    })
    return () => {
      live = false
      cancelAnimationFrame(raf)
      clearTimeout(deadline)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, scene, camera])
  return null
}

/** how long the queue must stay quiet before the line goes (ms): a near build hands over to its bake a frame later */
const QUIET = 1500

/** After a lost context that came back (mount it from the epoch's bump on, keyed by it, so a later restore arms it
 *  again): while the landmarks' queue (the near builds and impostor bakes of ../edificios/queue.ts) has work, a small
 *  line at the foot of the page, as DOM like the gate's, and no more than that: the park keeps drawing, with the far
 *  versions standing in, for the 25-35 s a phone's bakes take. The words tick their seconds while it shows. It is for
 *  this restore's rebuilds only: once the queue has been quiet for QUIET (from the mount on, so a desktop with nothing
 *  to rebuild never shows it) it goes for good, and the near builds of a player walking up to a landmark don't bring it
 *  back. */
export function RebakeLine({ what }: { what: string }) {
  const gl = useThree((st) => st.gl)
  useEffect(() => {
    const host = gl.domElement.parentElement
    if (!host) return
    let p: HTMLParagraphElement | null = null
    let tick = 0
    let quiet = 0
    let over = false
    let off = () => {}
    const hide = () => {
      clearInterval(tick)
      p?.remove()
      p = null
      quiet = 0
    }
    // (the queue stayed quiet: this restore's work is done, whatever it queues from now on is ordinary)
    const finish = () => {
      over = true
      hide()
      off()
    }
    const sync = () => {
      if (over) return
      if (busy()) {
        clearTimeout(quiet)
        quiet = 0
        if (p) return
        const line = (p = document.createElement('p'))
        line.className = g.rebake
        line.setAttribute('role', 'status')
        const t0 = performance.now()
        const say = () => (line.textContent = `Rehaciendo ${what}… ${Math.round((performance.now() - t0) / 1000)} s`)
        say()
        host.appendChild(line)
        tick = window.setInterval(say, 1000)
      } else if (!quiet) quiet = window.setTimeout(finish, QUIET)
    }
    off = subscribe(sync)
    sync()
    return () => {
      over = true
      off()
      clearTimeout(quiet)
      hide()
    }
  }, [gl, what])
  return null
}
