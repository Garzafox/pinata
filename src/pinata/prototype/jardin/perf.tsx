// PROTOTYPE — a performance panel for the garden (P toggles it). What the renderer drew last frame, split by pass (the
// frame's own camera, the shadow map, the buildings' sun-shade map; ledger.ts books every draw where it happens), how
// long the frame took (fps, average and worst frame time over the last two seconds, GPU and CPU ms where the browser
// can time them), shader-compile stalls, the bytes sitting in GPU memory and in canvases against the phone's ~1.5 GB,
// and a breakdown by what's drawn: every draw counts toward the nearest ancestor tagged `userData.perf` (ground, grass,
// pieces, piñatas…), in the pass it was drawn in. The shadow map's rows are per second (a redraw's triangles × the
// redraws a second), since it isn't redrawn every frame.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import s from './Perf.module.css'
import { type PerfApi, type Totals, perfApi, useDrawLedger } from './ledger'
import { isPhone, shadowStats } from './quality'
import { pacing, setUnfocused } from '../parque/pace'

export type PerfTag = 'ground' | 'grass' | 'water' | 'pieces' | 'piñatas' | 'fauna' | 'fx' | 'horizon'

export interface PerfRow extends Totals {
  tag: string
}
export interface PerfStats {
  fps: number
  msAvg: number
  msWorst: number
  /** the last frame's, every pass (what the renderer itself counted) */
  triangles: number
  calls: number
  /** the frame's own camera by tag, the heaviest first (the lightest folded into one row) */
  main: PerfRow[]
  mainTotal: Totals
  /** the shadow map's last redraw by tag; null while it hasn't been drawn */
  shadow: { rows: PerfRow[]; total: Totals; perSecond: number } | null
  /** the buildings' sun-shade map's last pass and how often it runs; null while it hasn't been drawn */
  sunShade: (Totals & { perSecond: number }) | null
  /** anything drawn by another camera */
  other: Totals
  /** ms a frame takes on the GPU (null without a timer: Safari, phones) and in the R3F loop */
  gpuMs: number | null
  cpuMs: number
  /** ms spent waiting on shader compiles, and shaders made, in the last 2 s */
  stallMs: number
  newPrograms: number
  geometries: number
  textures: number
  programs: number
  /** bytes of geometry, textures and render targets on the GPU, of the canvases, of the JS heap; null before the first sample.
   * The heap is in the memory total only where the browser reports it (Chrome), and the panel names it there. */
  gpuBytes: number | null
  /** of the GPU bytes, the landmarks' impostor atlases (baked on phones; 0 where there are none) */
  impostorBytes: number
  canvasBytes: number | null
  heapBytes: number | null
  sampleMs: number
  /** the canvas's pixel ratio */
  dpr: number
}

/** the shared record the probe writes and the panel reads; `open` is the panel saying whether it is showing */
export interface PerfRef {
  current: PerfStats | null
  open?: boolean
}
export function usePerf(): PerfRef {
  return useMemo(() => ({ current: null, open: false }), [])
}

/** at most `cap` rows by triangles; the rest are folded into one */
function topRows(map: Map<string, Totals>, cap = 8): PerfRow[] {
  const rows = [...map.entries()].map(([tag, t]) => ({ tag, ...t })).sort((a, b) => b.triangles - a.triangles)
  if (rows.length <= cap) return rows
  const rest = rows.slice(cap - 1)
  return [
    ...rows.slice(0, cap - 1),
    { tag: `${rest.length} more`, calls: rest.reduce((n, r) => n + r.calls, 0), triangles: rest.reduce((n, r) => n + r.triangles, 0) },
  ]
}

/** Put inside the Canvas: times the frames and, twice a second, reads the ledger. */
export function PerfProbe({ perf }: { perf: PerfRef }) {
  const gl = useThree((st) => st.gl)
  const ledger = useDrawLedger()
  const frames = useRef<number[]>([])
  const last = useRef(performance.now())
  const since = useRef(0)
  const redraws = useRef(shadowStats.redraws)
  const mode = useRef(pacing.mode)
  // the bytes sample walks the scene, so it waits for the panel to be showing
  useEffect(() => {
    ledger.wantSample = () => perf.open !== false
    return () => void (ledger.wantSample = () => true)
  }, [ledger, perf])
  // the scripts' door, bound to the first probe that mounts (a second canvas doesn't take it over)
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as { __perf?: PerfApi }
    if (w.__perf) return
    const api = perfApi(ledger)
    w.__perf = api
    return () => {
      if (w.__perf === api) delete w.__perf
    }
  }, [ledger])
  useFrame(() => {
    const now = performance.now()
    const ms = now - last.current
    last.current = now
    const f = frames.current
    // the frame pacer changed the rate (parque/pacer.tsx): the window starts again, so the fps is the new rate's, not a blend
    if (pacing.mode !== mode.current) {
      mode.current = pacing.mode
      f.length = 0
      since.current = 0
      return
    }
    f.push(ms)
    if (f.length > 120) f.shift()
    since.current += ms
    if (since.current < 500) return
    const frame = ledger.last
    if (!frame) return
    const secs = since.current / 1000
    since.current = 0
    const avg = f.reduce((a, b) => a + b, 0) / f.length
    const drawnBefore = redraws.current
    redraws.current = shadowStats.redraws
    const st = ledger.stats()
    perf.current = {
      fps: 1000 / avg,
      msAvg: avg,
      msWorst: Math.max(...f),
      triangles: frame.triangles,
      calls: frame.calls,
      main: topRows(frame.byPass.main),
      mainTotal: frame.passes.main,
      // (the garden's ShadowMap counts its redraws; a scene without one lets three redraw every frame, which the ledger sees)
      shadow: ledger.shadow && {
        rows: topRows(ledger.shadow.byPass.shadow),
        total: ledger.shadow.passes.shadow,
        perSecond: shadowStats.redraws > 0 ? (shadowStats.redraws - drawnBefore) / secs : ledger.shadowRate(),
      },
      sunShade: ledger.sunShade ? { ...ledger.sunShade.passes['sun-shade'], perSecond: st.sunShadeRate } : null,
      other: frame.passes.other,
      gpuMs: st.gpuMs,
      cpuMs: st.cpuMs,
      stallMs: st.stallMs,
      newPrograms: st.newPrograms,
      geometries: gl.info.memory.geometries,
      textures: gl.info.memory.textures,
      programs: gl.info.programs?.length ?? 0,
      gpuBytes: st.sampled ? st.bytes.geometry + st.bytes.textures + st.bytes.targets : null,
      impostorBytes: st.bytes.byTag.impostors ?? 0,
      canvasBytes: st.sampled ? st.canvases.bytes : null,
      heapBytes: st.heap,
      sampleMs: st.sampleMs,
      dpr: gl.getPixelRatio(),
    }
  })
  return null
}

const fmt = (n: number) => Math.round(n).toLocaleString('en-US')
const fmtK = (n: number) => (n < 500 ? '0' : `${fmt(n / 1000)}k`)
const MB = 2 ** 20
const fmtMb = (b: number) => fmt(b / MB)
const ms = (n: number | null) => (n === null ? '—' : `${n.toFixed(1)} ms`)

/** The panel itself (outside the Canvas), bottom right. `startOpen` (default true): the jardín wants it open; the
 * Vestidor, whose wardrobe panel it would cover, starts it closed. */
export function PerfPanel({ perf, startOpen = true }: { perf: PerfRef; startOpen?: boolean }) {
  const [open, setOpen] = useState(startOpen)
  const [, setTick] = useState(0)
  useEffect(() => {
    perf.open = open
  }, [perf, open])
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
  const phone = isPhone()
  // (a cap or the idle rate is the reason for a low fps, so it is named and judged against its own target: 25 · idle is fine, 40 · capped is red)
  const paced = pacing.mounted && pacing.mode !== 'full'
  const used = p && p.gpuBytes !== null ? p.gpuBytes + (p.canvasBytes ?? 0) + (p.heapBytes ?? 0) : null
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
            <dd data-bad={paced ? p.fps < pacing.fps * 0.85 : p.fps < 50}>
              {fmt(p.fps)}
              {paced && ` · ${pacing.mode}`}
            </dd>
            <dt>frame</dt>
            <dd>
              {p.msAvg.toFixed(1)} ms · worst {p.msWorst.toFixed(1)}
            </dd>
            <dt>gpu · cpu</dt>
            <dd>
              {ms(p.gpuMs)} · {ms(p.cpuMs)}
            </dd>
            <dt>triangles</dt>
            <dd data-bad={p.triangles > 500_000}>{fmt(p.triangles)}</dd>
            <dt>draw calls</dt>
            <dd data-bad={p.calls > 200}>{fmt(p.calls)}</dd>
            {phone && p.shadow && (
              <>
                <dt>shadow map</dt>
                <dd>
                  {p.shadow.perSecond.toFixed(0)} redraws/s · {fmtK(p.shadow.total.triangles)} tris/redraw
                </dd>
              </>
            )}
            {(p.sunShade || p.other.calls > 0) && (
              <>
                <dt>sun-shade</dt>
                <dd>
                  {p.sunShade ? `${fmt(p.sunShade.calls)} calls · ${fmtK(p.sunShade.triangles)} tris · ${p.sunShade.perSecond.toFixed(1)}/s` : 'none yet'}
                  {phone && p.other.calls > 0 && ` · other ${fmt(p.other.calls)} calls`}
                </dd>
              </>
            )}
            {!phone && p.other.calls > 0 && (
              <>
                <dt>other</dt>
                <dd>
                  {fmt(p.other.calls)} calls · {fmtK(p.other.triangles)} tris
                </dd>
              </>
            )}
            <dt>compiles</dt>
            <dd data-bad={p.stallMs > 50}>
              {fmt(p.stallMs)} ms stalled · {fmt(p.newPrograms)} new shaders, last 2 s
            </dd>
            <dt>pixel ratio</dt>
            <dd>{p.dpr.toFixed(2)}×</dd>
            <dt>memory</dt>
            <dd>
              {p.gpuBytes === null ? (
                'measuring…'
              ) : (
                <>
                  GPU ≈ {fmtMb(p.gpuBytes)} MB{p.impostorBytes > 0 && ` (impostors ${fmtMb(p.impostorBytes)})`} · canvases {fmtMb(p.canvasBytes ?? 0)} MB
                  <br />≈ {fmtMb(used ?? 0)} of ~1,500 MB
                  {p.heapBytes !== null && ` (JS heap ${fmtMb(p.heapBytes)})`}
                </>
              )}
              <br />
              {p.geometries} geometries · {p.textures} textures · {p.programs} shaders
              {/* (the sample's own cost is left off a phone's narrow column, where it takes the line the JS heap needs) */}
              {p.gpuBytes !== null && !phone && ` · sample ${p.sampleMs.toFixed(1)} ms`}
            </dd>
          </dl>
          <table>
            <thead>
              <tr>
                <th scope="col">main pass</th>
                <th scope="col">calls</th>
                <th scope="col">triangles</th>
                <th scope="col">share</th>
              </tr>
            </thead>
            <tbody>
              {p.main.map((r) => (
                <tr key={r.tag}>
                  <th scope="row">{r.tag}</th>
                  <td>{fmt(r.calls)}</td>
                  <td>{fmt(r.triangles)}</td>
                  <td>{p.mainTotal.triangles ? Math.round((r.triangles / p.mainTotal.triangles) * 100) : 0}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!phone && p.shadow && (
            <table>
              <thead>
                <tr>
                  <th scope="colgroup" colSpan={4}>
                    shadow map · {p.shadow.perSecond.toFixed(0)} redraws/s · triangles
                  </th>
                </tr>
                <tr>
                  <th scope="col">what</th>
                  <th scope="col">calls</th>
                  <th scope="col">/s</th>
                  <th scope="col">/redraw</th>
                </tr>
              </thead>
              <tbody>
                {p.shadow.rows.map((r) => (
                  <tr key={r.tag}>
                    <th scope="row">{r.tag} (shadow)</th>
                    <td>{fmt(r.calls)}</td>
                    <td>{fmtK(r.triangles * p.shadow!.perSecond)}</td>
                    <td>{fmtK(r.triangles)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className={s.note}>Rows: draws booked in the pass they were drawn in. Budget for an iPhone 14 Pro: ~500k–1M triangles.</p>
          {/* (the park's pacer only: the jardín and the vestidor draw every vsync) */}
          {pacing.mounted && (
            <label className={s.note}>
              <input
                type="checkbox"
                checked={pacing.unfocused}
                onChange={(e) => {
                  setUnfocused(e.target.checked)
                  setTick((t) => t + 1)
                }}
              />{' '}
              ~30 fps when unfocused
            </label>
          )}
        </>
      ) : (
        <p className={s.note}>measuring…</p>
      )}
    </section>
  )
}
