// PROTOTYPE — a stress test: many piñatas on one screen, each walking on its own clock, with a live readout of what a
// frame costs, and switches that take one suspect away at a time:
//   surface  paper (the tile shader) · plain (one flat material for everything) · wire (edges only)
//   mesh     simple (the thinned bodies) · full (the mesher's whole grid)
//   flaps    the paper flaps and cards on or off
//   anim     the walk cycles on or off (off = no skinning updates, no pose maths)
//   dpr      the canvas's pixels per CSS pixel (1 or 2): the per-pixel cost
// The frame time readout: the interval between frames (capped by the display: 60 or 120 Hz), the CPU time spent on
// the frame (animation, skinning, issuing draw calls), and the GPU time to draw it (EXT_disjoint_timer_query_webgl2;
// not every browser exposes it). The budget at 60 Hz is 16.7 ms.
import { type RefObject, useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import type { AnimControls } from '../paper/AnimPanel'
import { advance } from '../paper/AnimPanel'
import type { V3 } from '../paper/sdf'
import { AjolotePinata } from '../ajolote/AjoloteStage'
import { BurroPinata, FOX_OUTLINE } from '../burro/BurroStage'
import { ColibriPinata } from '../colibri/ColibriStage'
import { FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import s from './Stress.module.css'

export const SPECIES = ['fox', 'burro', 'colibri', 'ajolote'] as const
export type Species = (typeof SPECIES)[number]
export const COUNTS = [1, 4, 9, 16, 25, 36, 50, 75, 100] as const
export type Surface = 'paper' | 'plain' | 'wire'

export interface StressSettings {
  n: number
  species: Species[]
  surface: Surface
  mesh: 'simple' | 'full'
  flaps: boolean
  anim: boolean
  dpr: 1 | 2
}

/** each species' walking clip, and how far apart the grid spaces them */
const CLIP: Record<Species, string> = { fox: 'walk', burro: 'walk', colibri: 'hover', ajolote: 'walk' }
const SPACING = 2.2

/** A small deterministic random sequence (so every load lays the grid out the same). */
function seeded(seed: number) {
  let t = seed >>> 0
  return () => {
    t = (t + 0x6d2b79f5) >>> 0
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

interface Spot {
  key: string
  species: Species
  at: V3
  yaw: number
  anim: AnimControls
}

/** The grid: `n` spots in a square, species taken in turn (shifted a step each row, so they mix), each turned a
 * little and started at its own time. */
function layout(n: number, species: Species[]): Spot[] {
  const side = Math.ceil(Math.sqrt(n))
  const rand = seeded(7)
  return Array.from({ length: n }, (_, i) => {
    const col = i % side
    const row = Math.floor(i / side)
    const sp = species[(col + row) % species.length]!
    const at: V3 = [(col - (side - 1) / 2) * SPACING, 0, (row - (side - 1) / 2) * SPACING]
    const anim: AnimControls = { playing: true, speed: 1, time: rand() * 6, clip: CLIP[sp], values: {}, stats: { triangles: 0, calls: 0 }, wire: false }
    return { key: `${i}-${sp}`, species: sp, at, yaw: (rand() - 0.5) * 1.2, anim }
  })
}

/** Where the camera sits to take in a grid of `n`: above and in front, a little to the side. */
function cameraFor(n: number): { cam: V3; target: V3 } {
  const w = (Math.ceil(Math.sqrt(n)) - 1) * SPACING + 1.6
  return { cam: [w * 0.45, w * 0.8 + 1.2, w * 1.55 + 2.8], target: [0, 0.2, 0] }
}

// ── measuring ───────────────────────────────────────────────────────────────
export interface FrameStats {
  /** rolling samples (ms) */
  interval: number[]
  cpu: number[]
  gpu: number[]
  triangles: number
  calls: number
  gpuTimer: boolean
}

const WINDOW = 120
const push = (a: number[], v: number) => {
  a.push(v)
  if (a.length > WINDOW) a.shift()
}

/** Marks the start of the frame's CPU work: runs before every other frame callback. */
function FrameStart({ start }: { start: RefObject<number> }) {
  useFrame(() => void (start.current = performance.now()), -1000)
  return null
}

/**
 * Draws the frame (a positive priority takes the render over from the canvas) with the chosen surface, and records
 * its CPU time, GPU time (when the browser has timer queries) and the renderer's counts.
 */
function Meter({ stats, start, surface }: { stats: RefObject<FrameStats>; start: RefObject<number>; surface: Surface }) {
  const gl = useThree((st) => st.gl)
  const ctx = gl.getContext() as WebGL2RenderingContext
  const timer = useMemo(() => ctx.getExtension('EXT_disjoint_timer_query_webgl2') as { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null, [ctx])
  const pending = useRef<WebGLQuery[]>([])
  const last = useRef(0)
  const mats = useMemo(() => {
    const edges = new THREE.MeshBasicMaterial({ color: '#fff', side: THREE.DoubleSide, wireframe: true, transparent: true, opacity: 0.6 })
    edges.forceSinglePass = true
    edges.onBeforeCompile = (sh) => void (sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', ''))
    edges.customProgramCacheKey = () => 'stress-wire'
    return {
      plain: new THREE.MeshLambertMaterial({ color: '#e7a3b8', side: THREE.DoubleSide }),
      fill: new THREE.MeshBasicMaterial({ color: '#000', side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
      edges,
      black: new THREE.Color('#000'),
    }
  }, [])
  useEffect(() => () => void [mats.plain, mats.fill, mats.edges].forEach((m) => m.dispose()), [mats])
  useEffect(() => {
    stats.current!.gpuTimer = !!timer
  }, [stats, timer])

  useFrame(({ scene, camera }) => {
    const st = stats.current!
    const now = performance.now()
    if (last.current) push(st.interval, now - last.current)
    last.current = now
    // the GPU time of an earlier frame, once its query has an answer
    if (timer) {
      while (pending.current.length) {
        const q = pending.current[0]!
        if (!ctx.getQueryParameter(q, ctx.QUERY_RESULT_AVAILABLE)) break
        pending.current.shift()
        if (!ctx.getParameter(timer.GPU_DISJOINT_EXT)) push(st.gpu, ctx.getQueryParameter(q, ctx.QUERY_RESULT) / 1e6)
        ctx.deleteQuery(q)
      }
    }
    const q = timer && pending.current.length < 8 ? ctx.createQuery() : null
    if (q) ctx.beginQuery(timer!.TIME_ELAPSED_EXT, q)
    gl.info.autoReset = false
    gl.info.reset()
    if (surface === 'wire') {
      const bg = scene.background
      scene.background = mats.black
      scene.overrideMaterial = mats.fill
      gl.render(scene, camera)
      // a colour background would clear the frame on the second pass
      scene.background = null
      scene.overrideMaterial = mats.edges
      const autoClear = gl.autoClear
      gl.autoClear = false
      gl.render(scene, camera)
      gl.autoClear = autoClear
      scene.background = bg
      scene.overrideMaterial = null
      st.triangles = gl.info.render.lines / 3
      st.calls = gl.info.render.calls / 2
    } else {
      scene.overrideMaterial = surface === 'plain' ? mats.plain : null
      gl.render(scene, camera)
      scene.overrideMaterial = null
      st.triangles = gl.info.render.triangles
      st.calls = gl.info.render.calls
    }
    if (q) {
      ctx.endQuery(timer!.TIME_ELAPSED_EXT)
      pending.current.push(q)
    }
    push(st.cpu, performance.now() - start.current!)
  }, 1)
  return null
}

/** The foxes' clocks: unlike the others, the fox model doesn't advance its own. */
function FoxClocks({ spots }: { spots: Spot[] }) {
  useFrame((_, dt) => {
    for (const sp of spots) if (sp.species === 'fox') advance(sp.anim, dt)
  })
  return null
}

function Pinata({ spot, cam, flaps, mesh }: { spot: Spot; cam: V3; flaps: boolean; mesh: 'simple' | 'full' }) {
  const { species, at, yaw, anim } = spot
  // the fox model sits at its own origin, facing +x: placed and turned by a group, its eyes told where the camera is
  // in its own space
  const foxCfg = useMemo(() => {
    const c = Math.cos(yaw)
    const sn = Math.sin(yaw)
    const d: V3 = [cam[0] - at[0], cam[1] - at[1], cam[2] - at[2]]
    const local: V3 = [c * d[0] - sn * d[2], d[1], sn * d[0] + c * d[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam: local }, 'relief', undefined)
  }, [at, yaw, cam])
  switch (species) {
    case 'burro':
      return <BurroPinata at={at} yaw={yaw} cam={cam} anim={anim} flaps={flaps} mesh={mesh} />
    case 'colibri':
      return <ColibriPinata at={at} yaw={yaw} cam={cam} anim={anim} flaps={flaps} mesh={mesh} />
    case 'ajolote':
      return <AjolotePinata at={at} yaw={yaw} cam={cam} anim={anim} flaps={flaps} mesh={mesh} />
    case 'fox':
      return (
        <group position={at} rotation-y={yaw}>
          <Fox view="threequarter" cfg={foxCfg} outline={FOX_OUTLINE} paper="relief" flaps={flaps} anim={anim} clip="walk" mesh={mesh} />
        </group>
      )
  }
}

// ── the page ────────────────────────────────────────────────────────────────
const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN)
const p95 = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length * 0.95)]! : NaN)
const ms = (v: number) => (Number.isFinite(v) ? `${v.toFixed(1)} ms` : 'n/a')

export function StressStage({ settings, onChange }: { settings: StressSettings; onChange: (next: Partial<StressSettings>) => void }) {
  const { n, species, surface, mesh, flaps, anim, dpr } = settings
  const spots = useMemo(() => layout(n, species), [n, species])
  const { cam, target } = useMemo(() => cameraFor(n), [n])
  useEffect(() => {
    for (const sp of spots) sp.anim.playing = anim
  }, [spots, anim])
  const stats = useRef<FrameStats>({ interval: [], cpu: [], gpu: [], triangles: 0, calls: 0, gpuTimer: false })
  const start = useRef(0)
  const out = useRef<HTMLOutputElement>(null)

  // the readout, four times a second; its numbers also go on data attributes for scripted runs
  useEffect(() => {
    const id = setInterval(() => {
      const st = stats.current
      const el = out.current
      if (!el) return
      const iv = avg(st.interval)
      const values = {
        fps: 1000 / iv,
        interval: iv,
        intervalP95: p95(st.interval),
        cpu: avg(st.cpu),
        cpuP95: p95(st.cpu),
        gpu: avg(st.gpu),
        gpuP95: p95(st.gpu),
        triangles: st.triangles,
        calls: st.calls,
      }
      for (const [k, v] of Object.entries(values)) el.dataset[k] = Number.isFinite(v) ? v.toFixed(2) : ''
      el.textContent = [
        `${Number.isFinite(values.fps) ? values.fps.toFixed(0) : '–'} fps · frame ${ms(values.interval)} (p95 ${ms(values.intervalP95)})`,
        `CPU ${ms(values.cpu)} (p95 ${ms(values.cpuP95)}) · GPU ${st.gpuTimer ? `${ms(values.gpu)} (p95 ${ms(values.gpuP95)})` : 'n/a in this browser'}`,
        `${Math.round(st.triangles).toLocaleString('en-US')} triangles · ${Math.round(st.calls)} draw calls`,
      ].join('\n')
    }, 250)
    return () => clearInterval(id)
  }, [])

  const toggleSpecies = (sp: Species) => {
    const next = species.includes(sp) ? species.filter((x) => x !== sp) : SPECIES.filter((x) => x === sp || species.includes(x))
    if (next.length) onChange({ species: next })
  }

  return (
    <div className={s.page}>
      <Canvas flat dpr={dpr} gl={{ alpha: false, powerPreference: 'high-performance' }} camera={{ position: cam, fov: 35, near: 0.05, far: 100 }}>
        <color attach="background" args={['#f4efe8']} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cam[0] + 2, cam[1] + 4, cam[2] + 1]} intensity={2.1} />
        {spots.map((sp) => (
          <Pinata key={`${sp.key}-${mesh}-${flaps}`} spot={sp} cam={cam} flaps={flaps} mesh={mesh} />
        ))}
        <FoxClocks spots={spots} />
        <OrbitControls target={target} enableDamping />
        <FrameStart start={start} />
        <Meter stats={stats} start={start} surface={surface} />
      </Canvas>
      <section className={s.panel} aria-label="Stress test settings">
        <output ref={out} className={s.readout} aria-live="off" />
        <Choice label="Piñatas" value={n} options={COUNTS.map((c) => [c, String(c)] as const)} onPick={(v) => onChange({ n: v })} />
        <div className={s.row}>
          <span className={s.label}>Species</span>
          <div className={s.options}>
            {SPECIES.map((sp) => (
              <button key={sp} type="button" className={s.option} aria-pressed={species.includes(sp)} onClick={() => toggleSpecies(sp)}>
                {sp}
              </button>
            ))}
          </div>
        </div>
        <Choice
          label="Surface"
          value={surface}
          options={[
            ['paper', 'paper'],
            ['plain', 'plain'],
            ['wire', 'wire'],
          ]}
          onPick={(v) => onChange({ surface: v })}
        />
        <Choice
          label="Mesh"
          value={mesh}
          options={[
            ['simple', 'simple'],
            ['full', 'full'],
          ]}
          onPick={(v) => onChange({ mesh: v })}
        />
        <Choice
          label="Flaps"
          value={flaps}
          options={[
            [true, 'on'],
            [false, 'off'],
          ]}
          onPick={(v) => onChange({ flaps: v })}
        />
        <Choice
          label="Animation"
          value={anim}
          options={[
            [true, 'on'],
            [false, 'off'],
          ]}
          onPick={(v) => onChange({ anim: v })}
        />
        <Choice
          label="Pixel ratio"
          value={dpr}
          options={[
            [1, '1×'],
            [2, '2×'],
          ]}
          onPick={(v) => onChange({ dpr: v })}
        />
      </section>
    </div>
  )
}

function Choice<T extends string | number | boolean>({ label, value, options, onPick }: { label: string; value: T; options: readonly (readonly [T, string])[]; onPick: (v: T) => void }) {
  return (
    <div className={s.row}>
      <span className={s.label}>{label}</span>
      <div className={s.options}>
        {options.map(([v, text]) => (
          <button key={String(v)} type="button" className={s.option} aria-pressed={v === value} onClick={() => onPick(v)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  )
}
