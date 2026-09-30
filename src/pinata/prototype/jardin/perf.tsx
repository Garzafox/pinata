// PROTOTYPE — a performance panel for the garden (P toggles it). What the renderer did last frame, shadow pass included
// (triangles, draw calls), how the frames are coming (fps, average and worst frame time over the last two seconds), what
// sits in GPU memory, and a breakdown by what's drawn: every mesh counts toward the nearest ancestor tagged
// `userData.perf` (ground, grass, pieces, piñatas…), with its triangles once per instance. The breakdown is geometry
// per pass, so with shadows on the renderer's totals run higher than its sum (the casters are drawn twice).
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import s from './Perf.module.css'
import { shadowStats } from './quality'

export type PerfTag = 'ground' | 'grass' | 'water' | 'pieces' | 'piñatas' | 'fauna' | 'fx' | 'horizon'

interface Row {
  meshes: number
  triangles: number
}
export interface PerfStats {
  fps: number
  msAvg: number
  msWorst: number
  triangles: number
  calls: number
  geometries: number
  textures: number
  programs: number
  /** the canvas's pixel ratio right now (it drops while the camera moves) */
  dpr: number
  /** shadow-map redraws a second */
  shadows: number
  rows: Map<string, Row>
}

/** the shared record the probe writes and the panel reads */
export function usePerf() {
  return useMemo(() => ({ current: null as PerfStats | null }), [])
}

const trianglesOf = (m: THREE.Mesh) => {
  const g = m.geometry as THREE.BufferGeometry
  const n = g.index ? g.index.count : (g.attributes.position?.count ?? 0)
  const tris = Math.floor(Math.min(n, g.drawRange.count) / 3)
  return m instanceof THREE.InstancedMesh ? tris * m.count : tris
}

/** Put inside the Canvas: times the frames and, twice a second, takes the counts. */
export function PerfProbe({ perf }: { perf: { current: PerfStats | null } }) {
  const gl = useThree((st) => st.gl)
  const scene = useThree((st) => st.scene)
  const frames = useRef<number[]>([])
  const last = useRef(performance.now())
  const since = useRef(0)
  const redraws = useRef(0)
  useFrame(() => {
    const now = performance.now()
    const ms = now - last.current
    last.current = now
    const f = frames.current
    f.push(ms)
    if (f.length > 120) f.shift()
    since.current += ms
    if (since.current < 500) return
    since.current = 0
    const rows = new Map<string, Row>()
    scene.traverseVisible((o) => {
      if (!(o instanceof THREE.Mesh)) return
      let tag = 'other'
      for (let p: THREE.Object3D | null = o; p; p = p.parent)
        if (p.userData.perf) {
          tag = p.userData.perf as string
          break
        }
      const r = rows.get(tag) ?? { meshes: 0, triangles: 0 }
      r.meshes++
      r.triangles += trianglesOf(o)
      rows.set(tag, r)
    })
    const avg = f.reduce((a, b) => a + b, 0) / f.length
    const drawnBefore = redraws.current
    redraws.current = shadowStats.redraws
    perf.current = {
      fps: 1000 / avg,
      msAvg: avg,
      msWorst: Math.max(...f),
      triangles: gl.info.render.triangles,
      calls: gl.info.render.calls,
      geometries: gl.info.memory.geometries,
      textures: gl.info.memory.textures,
      programs: gl.info.programs?.length ?? 0,
      dpr: gl.getPixelRatio(),
      shadows: (shadowStats.redraws - drawnBefore) / 0.5,
      rows,
    }
  })
  return null
}

const fmt = (n: number) => Math.round(n).toLocaleString('en-US')

/** The panel itself (outside the Canvas), bottom right. `startOpen` (default true): the jardín wants it open; the
 * Vestidor, whose wardrobe panel it would cover, starts it closed. */
export function PerfPanel({ perf, startOpen = true }: { perf: { current: PerfStats | null }; startOpen?: boolean }) {
  const [open, setOpen] = useState(startOpen)
  const [, setTick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 500)
    const key = (e: KeyboardEvent) => void (e.key.toLowerCase() === 'p' && setOpen((o) => !o))
    addEventListener('keydown', key)
    return () => {
      clearInterval(id)
      removeEventListener('keydown', key)
    }
  }, [])
  const p = perf.current
  if (!open)
    return (
      <button type="button" className={s.toggle} onClick={() => setOpen(true)}>
        Perf (P)
      </button>
    )
  const rows = p ? [...p.rows.entries()].sort((a, b) => b[1].triangles - a[1].triangles) : []
  const sum = rows.reduce((acc, [, r]) => acc + r.triangles, 0)
  return (
    <section className={s.perf} aria-label="Performance">
      <header>
        <strong>Rendimiento</strong>
        <button type="button" onClick={() => setOpen(false)} aria-label="Hide (P)">
          ×
        </button>
      </header>
      {p ? (
        <>
          <dl>
            <dt>fps</dt>
            <dd data-bad={p.fps < 50}>{fmt(p.fps)}</dd>
            <dt>frame</dt>
            <dd>
              {p.msAvg.toFixed(1)} ms · worst {p.msWorst.toFixed(1)}
            </dd>
            <dt>triangles</dt>
            <dd data-bad={p.triangles > 500_000}>{fmt(p.triangles)}</dd>
            <dt>draw calls</dt>
            <dd data-bad={p.calls > 200}>{fmt(p.calls)}</dd>
            <dt>shadow map</dt>
            <dd>{p.shadows.toFixed(0)} redraws/s</dd>
            <dt>pixel ratio</dt>
            <dd>{p.dpr.toFixed(2)}× (drops while the camera moves)</dd>
            <dt>memory</dt>
            <dd>
              {p.geometries} geometries · {p.textures} textures · {p.programs} shaders
            </dd>
          </dl>
          <table>
            <thead>
              <tr>
                <th scope="col">what</th>
                <th scope="col">meshes</th>
                <th scope="col">triangles</th>
                <th scope="col">share</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([tag, r]) => (
                <tr key={tag}>
                  <th scope="row">{tag}</th>
                  <td>{fmt(r.meshes)}</td>
                  <td>{fmt(r.triangles)}</td>
                  <td>{sum ? Math.round((r.triangles / sum) * 100) : 0}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className={s.note}>Totals are the renderer's (shadow pass included); rows are geometry drawn once. Budget for an iPhone 14 Pro: ~500k–1M triangles.</p>
        </>
      ) : (
        <p className={s.note}>measuring…</p>
      )}
    </section>
  )
}
