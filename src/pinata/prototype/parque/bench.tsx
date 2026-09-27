// PROTOTYPE — ?bench=1 on the park, for phones: it runs by itself and ends on results to copy.
//   (warm-up)      the camera already circling as in meadow, unmeasured: at least 3 s, until no frame in the last
//                  1 s ran over 100 ms, capped at 20 s — so the meadow row isn't stuck with the page's cold-load
//                  shader-compile stall
//   meadow         8 s at the garden, the camera circling the gardener
//   to Nave Lewis  the gardener carried at a run from the garden to the north side of Nave Lewis
//   to the lake    from there to Lago Aceración's west shore
//   fly-over       14 s circling the whole park from 200 m up
// Each phase records fps, the 95th-percentile frame time, and average triangles and draw calls.
import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type { GardenerState } from '../jardin/gardener'
import type { ParkData } from './data/types'
import { centroid } from './geo'
import type { OrbitLike } from './Park'
import s from './Park.module.css'

export interface ParkBenchRow {
  phase: string
  fps: number
  p95: number
  p99: number
  worst: number
  triangles: number
  calls: number
}
const PHASES = ['meadow', 'to Nave Lewis', 'to the lake', 'fly-over'] as const
const RUN = 4.2

export function ParkBench({
  park,
  gardener,
  controls,
  setFly,
  onDone,
}: {
  park: ParkData
  gardener: GardenerState
  controls: React.RefObject<OrbitLike | null>
  setFly: (f: boolean) => void
  onDone: (rows: ParkBenchRow[]) => void
}) {
  const gl = useThree((st) => st.gl)
  const camera = useThree((st) => st.camera)
  const route = useMemo(() => {
    const lewis = centroid(park.buildings.find((b) => b.hero === 'naveLewis')!.ring)
    const lakes = park.water.filter((w) => w.name === 'Lago Aceración')
    const lake = centroid(lakes.reduce((a, b) => (a.ring.length > b.ring.length ? a : b)).ring)
    return { start: [0, 6] as const, lewis: [lewis[0], lewis[1] - 60] as const, lake: [lake[0] - 200, lake[1]] as const }
  }, [park])
  const st = useRef({
    phase: 0,
    t: 0,
    frames: [] as number[],
    tris: 0,
    calls: 0,
    rows: [] as ParkBenchRow[],
    done: false,
    warm: { t: 0, recent: [] as { ms: number; at: number }[], done: false },
  })
  useFrame((_, raw) => {
    const b = st.current
    if (b.done) return
    if (!b.warm.done) {
      // the same camera circling as the meadow phase, unmeasured, so the meadow row doesn't inherit the page's
      // cold-load / shader-compile stall
      b.warm.t += raw
      b.warm.recent = [...b.warm.recent, { ms: raw * 1000, at: b.warm.t }].filter((f) => b.warm.t - f.at <= 1)
      const p = gardener.pos
      camera.position.set(p.x + Math.cos(b.warm.t * 0.6) * 8, p.y + 4, p.z + Math.sin(b.warm.t * 0.6) * 8)
      const c = controls.current
      c?.target.set(p.x, p.y + 1.1, p.z)
      c?.update()
      const stable = b.warm.recent.every((f) => f.ms <= 100)
      if ((b.warm.t >= 3 && stable) || b.warm.t >= 20) b.warm.done = true
      return
    }
    b.t += raw
    if (b.t > 0.5) {
      b.frames.push(raw * 1000)
      b.tris += gl.info.render.triangles
      b.calls += gl.info.render.calls
    }
    const phase = PHASES[b.phase]!
    const c = controls.current
    let over = false
    if (phase === 'meadow') {
      const p = gardener.pos
      camera.position.set(p.x + Math.cos(b.t * 0.6) * 8, p.y + 4, p.z + Math.sin(b.t * 0.6) * 8)
      c?.target.set(p.x, p.y + 1.1, p.z)
      c?.update()
      over = b.t > 8
    } else if (phase === 'fly-over') {
      const cx = (park.map.x0 + park.map.x1) / 2
      const cz = (park.map.z0 + park.map.z1) / 2
      camera.position.set(cx + Math.cos(b.t * 0.4) * 450, 200, cz + Math.sin(b.t * 0.4) * 450)
      c?.target.set(cx, 0, cz)
      c?.update()
      over = b.t > 14
    } else {
      const [a, z] = phase === 'to Nave Lewis' ? [route.start, route.lewis] : [route.lewis, route.lake]
      const d = Math.hypot(z[0] - a[0], z[1] - a[1])
      const k = Math.min(1, (b.t * RUN) / d)
      gardener.pos.set(a[0] + (z[0] - a[0]) * k, gardener.pos.y, a[1] + (z[1] - a[1]) * k)
      gardener.yaw = Math.atan2(-(z[1] - a[1]), z[0] - a[0])
      over = k >= 1
    }
    if (!over) return
    const n = Math.max(1, b.frames.length)
    const sorted = b.frames.slice().sort((x, y) => x - y)
    b.rows.push({
      phase,
      fps: Math.round((1000 * n) / Math.max(1, b.frames.reduce((x, y) => x + y, 0))),
      p95: Math.round(sorted[Math.floor(n * 0.95)] ?? 0),
      p99: Math.round(sorted[Math.floor(n * 0.99)] ?? 0),
      worst: Math.round(sorted.at(-1) ?? 0),
      triangles: Math.round(b.tris / n),
      calls: Math.round(b.calls / n),
    })
    Object.assign(b, { t: 0, frames: [], tris: 0, calls: 0 })
    b.phase++
    if (b.phase === PHASES.length) {
      b.done = true
      onDone(b.rows)
    } else if (PHASES[b.phase] === 'fly-over') setFly(true)
  })
  return null
}

export function ParkBenchResults({ rows }: { rows: ParkBenchRow[] }) {
  const table = [
    'phase           fps   p95 ms   p99 ms   worst ms   triangles   draw calls',
    ...rows.map(
      (r) =>
        `${r.phase.padEnd(15)} ${String(r.fps).padStart(3)}   ${String(r.p95).padStart(6)}   ${String(r.p99).padStart(6)}   ${String(r.worst).padStart(8)}   ${r.triangles.toLocaleString('en-US').padStart(9)}   ${String(r.calls).padStart(10)}`,
    ),
    '',
    `${navigator.userAgent}`,
    `${window.innerWidth}×${window.innerHeight} @ ${devicePixelRatio}×`,
  ].join('\n')
  return (
    <pre className={s.bench} data-bench-done>
      {table}
    </pre>
  )
}
