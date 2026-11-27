// PROTOTYPE — a benchmark that runs itself, for testing the garden on a phone (?bench=1). The page builds a busy garden,
// orbits the camera round it and steps through the settings that cost the most (shadows, grass, sculpting), timing every frame;
// the route runs it once per flat pattern and ends on a results table to copy. Nothing to tap while it runs.
import { useEffect, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import s from './Perf.module.css'
import { useDrawLedger } from './ledger'

export interface BenchPhase {
  name: string
  shadows: boolean
  grass: number
  /** hold a brush the whole phase, raising then digging, round and round (what a finger does) */
  sculpt?: boolean
}
export const BENCH_PHASES: BenchPhase[] = [
  { name: 'full', shadows: true, grass: 0.7 },
  { name: 'no shadows', shadows: false, grass: 0.7 },
  { name: 'no grass', shadows: true, grass: 0 },
  { name: 'sculpting', shadows: true, grass: 0.7, sculpt: true },
]
/** seconds to let a phase settle (shaders compile, models arrive) before timing it, and to time it */
const WARM_S = 1.5
const MEASURE_S = 7
/** seconds before the first phase, for the piñata models to arrive from the dev server */
const SETTLE_S = 4
/** one turn of the orbit */
const ORBIT_S = 10

export interface BenchRow {
  flat: string
  phase: string
  fps: number
  msAvg: number
  /** the 95th-percentile frame: how bad the bad frames are, without one hiccup deciding it */
  ms95: number
  msWorst: number
  triangles: number
  calls: number
  /** the drawing buffer, device pixels */
  pixels: string
}

/**
 * Inside the Canvas: orbits the camera and, once `ready`, runs the phases in turn (`apply` switches each one on),
 * writing its progress into `out` and handing the rows to `onDone`.
 */
export function BenchDriver({
  ready,
  flat,
  apply,
  onDone,
  out,
}: {
  ready: boolean
  flat: string
  apply: (p: BenchPhase) => void
  onDone: (rows: BenchRow[]) => void
  out: React.RefObject<HTMLElement | null>
}) {
  const camera = useThree((st) => st.camera)
  const controls = useThree((st) => st.controls) as unknown as { target: { set: (x: number, y: number, z: number) => void }; update: () => void } | null
  const gl = useThree((st) => st.gl)
  // (the renderer's own counters hold only the last render() of a frame, and the ledger turns their auto-reset off)
  const ledger = useDrawLedger()
  const run = useRef({ t: 0, angle: 0, phase: -1, phaseT: 0, frames: [] as number[], rows: [] as BenchRow[], last: performance.now(), done: false, tris: 0, calls: 0 })
  useFrame((_, dt) => {
    const r = run.current
    const now = performance.now()
    const ms = now - r.last
    r.last = now
    // the orbit, always
    r.angle += (Math.min(dt, 0.1) * Math.PI * 2) / ORBIT_S
    camera.position.set(Math.cos(r.angle) * 17, 8.5, Math.sin(r.angle) * 17)
    controls?.target.set(0, 0.4, 0)
    controls?.update()
    if (!ready || r.done) return
    r.t += Math.min(dt, 0.1)
    if (r.phase < 0) {
      if (out.current) out.current.textContent = `${flat} · settling ${Math.ceil(SETTLE_S - r.t)} s`
      if (r.t < SETTLE_S) return
      r.phase = 0
      r.phaseT = 0
      apply(BENCH_PHASES[0]!)
      return
    }
    const p = BENCH_PHASES[r.phase]!
    r.phaseT += Math.min(dt, 0.1)
    if (r.phaseT > WARM_S) {
      r.frames.push(ms)
      r.tris = Math.max(r.tris, ledger.last?.triangles ?? 0)
      r.calls = Math.max(r.calls, ledger.last?.calls ?? 0)
    }
    if (out.current) out.current.textContent = `${flat} · ${p.name} · ${r.phase + 1}/${BENCH_PHASES.length} · ${Math.max(0, Math.ceil(WARM_S + MEASURE_S - r.phaseT))} s`
    if (r.phaseT < WARM_S + MEASURE_S) return
    const f = [...r.frames].sort((a, b) => a - b)
    const avg = f.reduce((a, b) => a + b, 0) / Math.max(1, f.length)
    const size = gl.getDrawingBufferSize(new THREE.Vector2())
    r.rows.push({
      flat,
      phase: p.name,
      fps: 1000 / avg,
      msAvg: avg,
      ms95: f[Math.floor(f.length * 0.95)] ?? 0,
      msWorst: f[f.length - 1] ?? 0,
      triangles: r.tris,
      calls: r.calls,
      pixels: `${size.x}×${size.y}`,
    })
    r.frames = []
    r.tris = 0
    r.calls = 0
    r.phase++
    r.phaseT = 0
    if (r.phase >= BENCH_PHASES.length) {
      r.done = true
      onDone(r.rows)
    } else apply(BENCH_PHASES[r.phase]!)
  })
  return null
}

const fmt = (n: number, d = 0) => n.toFixed(d)

/** The results, as a table and as text to copy (the clipboard API needs https, so the text is selectable too). */
export function BenchResults({ rows, onAgain }: { rows: BenchRow[]; onAgain: () => void }) {
  const env = `${navigator.userAgent.match(/\(([^)]+)\)/)?.[1] ?? navigator.userAgent} · screen ${screen.width}×${screen.height} @${devicePixelRatio}x · canvas ${rows[0]?.pixels ?? '?'}`
  const text = [
    env,
    'flat · phase · fps · avg ms · p95 ms · worst ms · triangles · calls',
    ...rows.map((r) => `${r.flat} · ${r.phase} · ${fmt(r.fps)} · ${fmt(r.msAvg, 1)} · ${fmt(r.ms95, 1)} · ${fmt(r.msWorst, 1)} · ${r.triangles} · ${r.calls}`),
  ].join('\n')
  const area = useRef<HTMLTextAreaElement>(null)
  const [copied, setCopied] = useState(false)
  useEffect(() => void area.current?.select(), [])
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      area.current?.select()
      document.execCommand('copy')
    }
    setCopied(true)
  }
  return (
    <section className={s.results} aria-label="Benchmark results">
      <strong>Benchmark results</strong>
      <p className={s.note}>{env}</p>
      <table>
        <thead>
          <tr>
            <th scope="col">ground · setting</th>
            <th scope="col">fps</th>
            <th scope="col">p95 ms</th>
            <th scope="col">worst</th>
            <th scope="col">tris</th>
            <th scope="col">calls</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={`${r.flat}-${r.phase}`}>
              <th scope="row">
                {r.flat} · {r.phase}
              </th>
              <td data-bad={r.fps < 50}>{fmt(r.fps)}</td>
              <td>{fmt(r.ms95, 1)}</td>
              <td>{fmt(r.msWorst, 0)}</td>
              <td>{(r.triangles / 1000).toFixed(0)}k</td>
              <td>{r.calls}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <textarea ref={area} readOnly value={text} rows={6} />
      <div className={s.actions}>
        <button type="button" onClick={copy}>
          {copied ? 'Copied' : 'Copy results'}
        </button>
        <button type="button" onClick={onAgain}>
          Run again
        </button>
      </div>
    </section>
  )
}
