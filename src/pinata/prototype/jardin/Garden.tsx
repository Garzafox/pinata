// PROTOTYPE — rounds 3–7 of the garden builder: round 2's mosaic ground redrawn in pointed-oval pieces (Flecos or
// Briznas on the flat; walls of soil, or cantera where the player paints them: leafGround.ts), with paper grass, shadows, hills out to the horizon and a performance
// panel. A 20 × 20 m plot in the park's hills. Sculpt it like clay (hold the button: a soft round brush raises, digs,
// flattens or smooths), place four papercraft pieces on its 1 m grid, and the first attract loop runs: plant cempasúchil, it
// grows, a monarca notices, visits, says what it wants (3 in bloom, a pond, a tree) and, given them, moves in.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, type ThreeEvent, useFrame, useThree } from '@react-three/fiber'
import { Line, OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { DebugHandle, Hint, Horizon, Lights, Wanderer, useHotkeys } from './common'
import { Follow, Gardener, newGardener } from './gardener'
import { Grass } from './grass'
import { type FlatKey, type GroundLook, PATTERNS, groundLook, leafMaterial } from './leafGround'
import { BenchDriver, type BenchRow } from './bench'
import { CompileGate, CompileLine } from '../parque/CompileGate'
import { PerfPanel, PerfProbe, usePerf } from './perf'
import { BlobShadows, type Quality, Resolution, ShadowMap, defaultQuality, isPhone } from './quality'
import { EditMarks, ToolButtons, editTools, usePlotEditor, usePlotState } from './editor'
import { GROW_S, Pieces, growthOf, tileCentre } from './pieces'
import { type PropKey, prop } from './props'
import { skirtGeometry } from './skirt'
import { Heightfield, PLOT, WATER } from './terrain'
import { GardenPlot } from '../mundo/garden'
import { Confetti, useConfetti } from './confetti'
import { type Facts, readGarden } from './facts'
import { SPECIES, met } from './species'
import { type Outfit, loadOutfit } from '../vestidor/outfit'
import { VestidorStage } from '../vestidor/VestidorStage'
import { type Phase, Visitor } from './visitors'
import s from './Jardin.module.css'

const HALF = PLOT / 2
const TOOLS = editTools()

// ── the page ───────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The camera's controls, made for phones: while a drag or pinch is actually moving the camera, the scene stops
 * raycasting every finger movement against the ground (and re-rendering the page each time the tile under it changes),
 * and the canvas drops its resolution (with <Resolution>), sharpening again as soon as it stops. Only a camera the
 * player is moving (a drag, a pinch, and its easing out) drops it: the camera following the gardener changes every
 * frame, and with OrbitControls' own `regress` a walk kept the garden blurred the whole way. A tap that doesn't move the
 * camera still reaches the scene, so tap-to-place works.
 */
function Camera({ controls }: { controls: React.RefObject<{ enabled: boolean } | null> }) {
  const setEvents = useThree((st) => st.setEvents)
  const regress = useThree((st) => st.performance.regress)
  const dragging = useRef(false)
  const muted = useRef(false)
  /** when the player last let go (the camera eases on a little after) */
  const released = useRef(-Infinity)
  return (
    <OrbitControls
      ref={controls as never}
      makeDefault
      target={[0, 0, 0]}
      maxPolarAngle={1.42}
      minDistance={4}
      maxDistance={60}
      enableDamping
      dampingFactor={0.15}
      onStart={() => void (dragging.current = true)}
      onChange={() => {
        if (dragging.current || performance.now() - released.current < 400) regress()
        if (dragging.current && !muted.current) {
          muted.current = true
          setEvents({ enabled: false })
        }
      }}
      onEnd={() => {
        dragging.current = false
        released.current = performance.now()
        if (muted.current) {
          muted.current = false
          setEvents({ enabled: true })
        }
      }}
    />
  )
}

/**
 * Antialiasing (smoothing the edges of shapes) costs a phone a lot of pixel work, and the paper look hides jagged edges
 * well: off on phones, on elsewhere. ?aa=1 or ?aa=0 overrides, to compare (the canvas only takes it when it's made).
 */
function smoothEdges() {
  const aa = new URLSearchParams(location.search).get('aa')
  return aa === '1' ? true : aa === '0' ? false : !isPhone()
}

export function Garden({ flat, onFlat, bench }: { flat: FlatKey; onFlat: (f: FlatKey) => void; bench?: { onDone: (rows: BenchRow[]) => void } }) {
  const field = useMemo(() => new Heightfield(), [])
  const leaf = useMemo(() => leafMaterial(flat), [flat])
  const skirt = useMemo(skirtGeometry, [])
  const [look, setLook] = useState<GroundLook>(() => groundLook(flat))
  const [grass, setGrass] = useState(0.7)
  const [shadows, setShadows] = useState(true)
  const [quality, setQuality] = useState<Quality>(defaultQuality)
  useEffect(() => leaf.set(look), [leaf, look])
  const perf = usePerf()

  // the pieces on the plot (the garden's model, shared with the park): a tile is free if it's dry
  const plot = useMemo(() => new GardenPlot({ dry: (tx, tz) => field.at(tileCentre(tx), tileCentre(tz)) > WATER + 0.08 }), [field])
  const { pieces } = usePlotState(plot)
  const [version, setVersion] = useState(0)
  const [speed, setSpeed] = useState(1)
  // every piñata's standing, which one's details the panel shows, and what the garden is like (read twice a second)
  const [phases, setPhases] = useState<Record<string, Phase>>(() => Object.fromEntries(SPECIES.map((sp) => [sp.key, 'away'])))
  const [selected, setSelected] = useState<string | null>(null)
  // exploring (you're the gardener) or editing the garden (you're the cursor); B switches
  const [mode, setMode] = useState<'explore' | 'edit'>(() => (bench ? 'edit' : 'explore'))
  const explore = mode === 'explore'
  const gardener = useMemo(newGardener, [])
  // the gardener's outfit, made in the Vestidor: held here (not read by Gardener itself) so closing the Vestidor
  // overlay can re-dress it immediately
  const [outfit, setOutfit] = useState<Outfit>(loadOutfit)
  const [vestidorOpen, setVestidorOpen] = useState(false)
  const walkTo = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 4) return
    gardener.goal = e.point.clone()
  }
  const facts = useRef<Facts | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [, setTick] = useState(0)
  // on a phone the panel starts folded, so the garden isn't hidden behind it
  const [panelOpen, setPanelOpen] = useState(() => typeof window === 'undefined' || (window.innerWidth > 700 && window.innerHeight > 520))
  // Safari's own pinch-to-zoom the page, which fights the camera's pinch: off here
  useEffect(() => {
    const stop = (e: Event) => e.preventDefault()
    const kinds = ['gesturestart', 'gesturechange', 'gestureend'] as const
    for (const k of kinds) document.addEventListener(k, stop, { passive: false })
    return () => kinds.forEach((k) => document.removeEventListener(k, stop))
  }, [])
  const [benchReady, setBenchReady] = useState(false)
  // the first frame's programs compiled behind the loading line (CompileGate); the bench starts after it
  const [compiled, setCompiled] = useState(false)
  const benchOut = useRef<HTMLParagraphElement>(null)
  const clock = useRef(0)
  // the benchmark's garden: a mound with a cantera face, a pond, cempasúchil already in bloom, a tree, a nopal, feeders
  useEffect(() => {
    if (!bench) return
    for (let i = 0; i < 40; i++) field.sculpt('raise', -4, -3, 1.6, 0.05)
    for (let i = 0; i < 30; i++) field.sculpt('cantera', -3, -3, 1.3, 0.05)
    for (let i = 0; i < 26; i++) field.sculpt('dig', 4, 3, 1.7, 0.05)
    const layout: [PropKey, number, number][] = [
      ['maceta', 1, -5], ['maceta', 2, -5], ['maceta', 1, -4], ['maceta', -1, 1], ['arbol', -6, 4], ['arbol', 6, -6],
      ['nopal', -2, 5], ['comedero', 6, -1], ['comedero', 0, 6],
    ]
    layout.forEach(([key, x, z], i) => plot.place(key, x + PLOT / 2, z + PLOT / 2, i + 1, clock.current - GROW_S))
    setVersion((v) => v + 1)
    setBenchReady(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const speedRef = useRef(speed)
  speedRef.current = speed
  const piecesRef = useRef(pieces)
  piecesRef.current = pieces
  const controls = useRef<{ enabled: boolean } | null>(null)
  const benchSculpt = useRef(false)
  const walkers = useMemo(() => [0, 1, 2, 3].map(() => new THREE.Vector4()), [])
  const confetti = useConfetti()
  // editing: the tools, the brush, the handlers for the ground and the pieces (the chalk outline redrawn after a stroke)
  const ed = usePlotEditor({ field, plot, tools: TOOLS, active: !explore, controls, now: () => clock.current, onStroke: () => setVersion((v) => v + 1) })
  const tool = ed.tool

  // build the pieces ahead of the first click (the tree takes a moment)
  useEffect(() => {
    const keys: PropKey[] = ['maceta', 'arbol', 'nopal', 'comedero']
    const ids = keys.map((k, i) => setTimeout(() => prop(k), 300 + i * 150))
    return () => ids.forEach(clearTimeout)
  }, [])
  // the garden's facts and the HUD's numbers (growth, the pond, the wants) refresh twice a second
  const phasesRef = useRef(phases)
  phasesRef.current = phases
  useEffect(() => {
    const read = () => {
      const residents = new Set(Object.entries(phasesRef.current).filter(([, p]) => p === 'resident').map(([k]) => k))
      facts.current = readGarden(field, piecesRef.current, clock.current, { x: walkers[0]!.x, z: walkers[0]!.y }, residents)
      setTick((t) => t + 1)
    }
    read()
    const id = setInterval(read, 500)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [field])

  useHotkeys((k) => {
    // the Vestidor overlay is a full-screen layer of its own; its buttons handle input, not the jardín's hotkeys
    if (vestidorOpen) return
    if (k === 'b' && !bench) setMode((m) => (m === 'explore' ? 'edit' : 'explore'))
    if (k === 'v' && explore && !bench) setVestidorOpen(true)
    ed.key(k)
  })

  const ground = (x: number, z: number) => {
    if (Math.abs(x) > 15 || Math.abs(z) > 15) return null
    if (plot.blocked(x, z)) return null
    const y = field.at(x, z)
    return y < WATER + 0.06 ? null : y
  }
  const pick = (): [number, number] => {
    const feeders = piecesRef.current.filter((p) => p.key === 'comedero')
    if (feeders.length && Math.random() < 0.5) {
      const p = feeders[Math.floor(Math.random() * feeders.length)]!
      return [tileCentre(p.tx), tileCentre(p.tz) + 1.1]
    }
    return [(Math.random() - 0.5) * PLOT * 0.9, (Math.random() - 0.5) * PLOT * 0.9]
  }

  // the plot's chalk outline, laid on the ground (again after each stroke)
  const outline = useMemo(() => {
    const pts: [number, number, number][] = []
    const edge = (x0: number, z0: number, x1: number, z1: number) => {
      for (let t = 0; t <= 1; t += 0.025) {
        const x = x0 + (x1 - x0) * t
        const z = z0 + (z1 - z0) * t
        pts.push([x, field.at(x, z) + 0.04, z])
      }
    }
    edge(-HALF, -HALF, HALF, -HALF)
    edge(HALF, -HALF, HALF, HALF)
    edge(HALF, HALF, -HALF, HALF)
    edge(-HALF, HALF, -HALF, -HALF)
    return pts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [field, version])

  const phaseLabel: Record<Phase, string> = {
    away: 'no ha llegado',
    visiting: 'de visita',
    leaving: 'se va… volverá',
    resident: 'vive aquí ♥',
  }
  const f = facts.current
  const growing = pieces.filter((p) => p.key === 'maceta').map((p) => growthOf(p, clock.current))

  return (
    <>
    <div className={s.page} onContextMenu={(e) => e.preventDefault()}>
      <CompileLine what="el jardín" />
      <Canvas
        flat
        shadows="percentage"
        frameloop={vestidorOpen ? 'never' : 'always'}
        gl={{ antialias: smoothEdges() }}
        dpr={[1, quality.dpr]}
        performance={{ min: 0.5, debounce: 250 }}
        camera={{ position: [15, 11, 21], fov: 40, near: 0.1, far: 1500 }}
      >
        <Lights shadows={shadows} follow={explore ? gardener : null} />
        <Horizon />
        <Clock clock={clock} speed={speedRef} />
        {/* the land round the shaped ground, out to the horizon, in the same leaves */}
        <mesh
          geometry={skirt}
          material={leaf.material}
          receiveShadow
          // exploring, the land beyond the plot can be walked to as well
          raycast={explore ? THREE.Mesh.prototype.raycast : () => null}
          onClick={(e) => explore && walkTo(e)}
          userData={{ perf: 'ground' }}
        />
        <mesh
          geometry={field.geometry}
          material={leaf.material}
          receiveShadow
          userData={{ perf: 'ground' }}
          onPointerMove={(e) => {
            walkers[2]!.set(e.point.x, e.point.z, 0.45, 0.8)
            ed.onPointerMove(e)
          }}
          onPointerOut={() => {
            walkers[2]!.w = 0
            ed.onPointerOut()
          }}
          onPointerDown={ed.onPointerDown}
          onClick={(e) => (explore ? walkTo(e) : ed.onClick(e))}
        />
        <mesh rotation-x={-Math.PI / 2} position={[0, WATER, 0]} raycast={() => null} receiveShadow userData={{ perf: 'water' }}>
          <planeGeometry args={[PLOT, PLOT]} />
          <meshStandardMaterial color="#3aa0d8" transparent opacity={0.82} roughness={0.35} />
        </mesh>
        <Grass field={field} density={grass} />
        <Line points={outline} color="#fff6e0" lineWidth={2} transparent opacity={0.55} userData={{ perf: 'fx' }} />
        <Pieces
          pieces={pieces}
          field={field}
          clock={clock}
          onPick={ed.onPiece}
        />
        <EditMarks ed={ed} field={field} plot={plot} active={!explore} sim={benchSculpt} />
        {/* the piñatas and the gardener cast blob shadows (BlobShadows), not shadow-map ones: they move all the time */}
        <group userData={{ perf: 'piñatas' }}>
          <Wanderer start={[3, 4]} ground={ground} pick={pick} track={walkers[0]!} />
          <Gardener state={gardener} field={field} blocked={plot.blocked} active={explore} outfit={outfit} />
          {SPECIES.map((sp) => (
            <Visitor
              key={sp.key}
              species={sp}
              facts={facts}
              field={field}
              blocked={plot.blocked}
              gardener={explore ? gardener : null}
              phase={phases[sp.key] ?? 'away'}
              onPhase={(p) => setPhases((ps) => ({ ...ps, [sp.key]: p }))}
              onMoveIn={(at) => {
                confetti.burst(at)
                setToast(`¡${sp.name} se mudó a tu jardín!`)
                setTimeout(() => setToast(null), 4000)
              }}
              onSelect={() => {
                setSelected(sp.key)
                setPanelOpen(true)
              }}
            />
          ))}
        </group>
        <Confetti c={confetti} />
        <Camera controls={controls} />
        <Follow state={gardener} explore={explore} controls={controls as never} />
        <Resolution max={quality.dpr} />
        <CompileGate what="el jardín" onDone={() => setCompiled(true)} />
        <ShadowMap
          enabled={shadows}
          stamp={() => [piecesRef.current, field.version]}
          live={() => piecesRef.current.some((p) => p.key === 'maceta' && growthOf(p, clock.current) < 1)}
        />
        <BlobShadows field={field} />
        <PerfProbe perf={perf} />
        {bench && (
          <BenchDriver
            ready={benchReady && compiled}
            flat={PATTERNS[flat].name}
            apply={(p) => {
              setShadows(p.shadows)
              setGrass(p.grass)
              benchSculpt.current = !!p.sculpt
            }}
            onDone={bench.onDone}
            out={benchOut}
          />
        )}
        <DebugHandle />
      </Canvas>
      {bench && <p ref={benchOut} className={s.benchPill} />}
      <div className={s.bar} role="toolbar" aria-label="Pieces and tools" hidden={!!bench}>
        <button type="button" className={s.slot} data-mode onClick={() => setMode(explore ? 'edit' : 'explore')}>
          <span className={s.swatch}>{explore ? '✎' : '🚶'}</span>
          {explore ? 'Editar jardín' : 'Explorar'}
          <span className={s.key}>B</span>
        </button>
        {explore && (
          <button type="button" className={s.slot} onClick={() => setVestidorOpen(true)}>
            <span className={s.swatch}>🎭</span>
            Vestidor
            <span className={s.key}>V</span>
          </button>
        )}
        {!explore && <ToolButtons ed={ed} />}
      </div>
      {toast && <p className={s.toast}>{toast}</p>}
      <section className={s.panel} aria-label="Garden state" hidden={!!bench} data-open={panelOpen}>
        <button type="button" className={s.title} aria-expanded={panelOpen} onClick={() => setPanelOpen((o) => !o)}>
          {panelOpen ? '▾' : '▸'} Jardín · {PATTERNS[flat].name}
          {panelOpen && ' — walls of tierra, or cantera where you paint it (C); soil where dug'}
        </button>
        {panelOpen && (
          <>
        <Hint>
          {explore
            ? 'Tap the ground to walk there (WASD too, shift runs) · walk up to a piñata to see who it is · B: edit the garden'
            : tool.kind === 'brush'
            ? tool.brush === 'cantera' || tool.brush === 'tierra'
              ? `Hold and drag over slopes to face them with ${tool.brush} · drag off the plot: orbit`
              : 'Hold and drag on the plot to sculpt · drag off it: orbit'
            : tool.kind === 'piece'
              ? `Click a tile: place ${TOOLS[ed.toolIdx]!.label} · R: turn · right-click a piece: remove`
              : 'Click a piece to remove it'}
          {'\nDrag: orbit · scroll: zoom'}
        </Hint>
        <div aria-label="Piñatas">
          {SPECIES.map((sp) => {
            const ph = phases[sp.key] ?? 'away'
            const open = selected === sp.key || ph === 'visiting'
            return (
              <button key={sp.key} type="button" className={s.species} aria-pressed={selected === sp.key} onClick={() => setSelected((k) => (k === sp.key ? null : sp.key))}>
                <span>
                  {sp.icon} <strong>{sp.name}</strong> · {phaseLabel[ph]}
                  {ph === 'away' && ` (comes for ${sp.lure})`}
                </span>
                {open &&
                  f &&
                  sp.wants.map((w) => (
                    <span key={w.label} data-met={met(w, f)}>
                      {met(w, f) ? '✓' : '○'} {w.icon} {w.label}
                      {w.unit ? ` ${w.have(f).toFixed(1)}/${w.need} ${w.unit}` : w.need > 1 ? ` ${Math.min(w.have(f), w.need)}/${w.need}` : ''}
                    </span>
                  ))}
              </button>
            )
          })}
          {pieces.some((p) => p.key === 'maceta') && (
            <p className={s.stats}>{`cempasúchil: ${pieces.filter((p) => p.key === 'maceta').map((p) => (growthOf(p, clock.current) >= 1 ? '✿' : `${Math.round(growthOf(p, clock.current) * 100)}%`)).join(' ')}`}</p>
          )}
        </div>
        <div className={s.row}>
          Tiempo
          {[1, 4, 10].map((k) => (
            <button key={k} type="button" className={s.chip} aria-pressed={speed === k} onClick={() => setSpeed(k)}>
              ×{k}
            </button>
          ))}
        </div>
        <details className={s.knobs} open>
          <summary>Look</summary>
          <div className={s.row}>
            Flat
            {(['C', 'B'] as const).map((f) => (
              <button key={f} type="button" className={s.chip} aria-pressed={flat === f} onClick={() => onFlat(f)}>
                {PATTERNS[f].name}
              </button>
            ))}
          </div>
          <Knob label="Flat size" value={look.flat.size} min={0.12} max={0.5} step={0.01} unit=" m" onChange={(v) => setLook((l) => ({ ...l, flat: { ...l.flat, size: v } }))} />
          <Knob label="Flat point" value={look.flat.shape} min={0.2} max={1.6} step={0.05} onChange={(v) => setLook((l) => ({ ...l, flat: { ...l.flat, shape: v } }))} />
          <Knob label="Relief" value={look.flat.relief} min={0} max={2} step={0.05} onChange={(v) => setLook((l) => ({ ...l, flat: { ...l.flat, relief: v } }))} />
          <Knob label="Wall at" value={look.slope} min={0.02} max={0.5} step={0.01} onChange={(v) => setLook((l) => ({ ...l, slope: v }))} />
          <Knob label="Stone" value={look.stone} min={0.12} max={0.8} step={0.01} unit=" m" onChange={(v) => setLook((l) => ({ ...l, stone: v }))} />
          <Knob label="Grass" value={grass} min={0} max={1} step={0.05} onChange={setGrass} />
          <label className={s.row}>
            <input type="checkbox" checked={shadows} onChange={(e) => setShadows(e.target.checked)} /> Shadows
          </label>
          <div className={s.row}>
            Pixels
            {[1, 1.5, 2].map((d) => (
              <button key={d} type="button" className={s.chip} aria-pressed={quality.dpr === d} onClick={() => setQuality((q) => ({ ...q, dpr: d }))}>
                {d}×
              </button>
            ))}
          </div>
        </details>
          </>
        )}
      </section>
      <PerfPanel perf={perf} />
    </div>
    {/* the Vestidor as a full-screen overlay: Garden (and its canvas, frozen above) stays mounted underneath, so
        nothing placed or sculpted is lost while you change outfits */}
    {vestidorOpen && (
      <div style={{ position: 'fixed', inset: 0, zIndex: 1000 }}>
        <VestidorStage
          initial={outfit}
          shot={false}
          onDone={() => {
            setOutfit(loadOutfit())
            setVestidorOpen(false)
          }}
        />
      </div>
    )}
    </>
  )
}

function Knob({ label, value, min, max, step, unit = '', onChange }: { label: string; value: number; min: number; max: number; step: number; unit?: string; onChange: (v: number) => void }) {
  return (
    <label className={s.knob}>
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <output>
        {value.toFixed(2)}
        {unit}
      </output>
    </label>
  )
}

/** the garden's clock: game seconds, sped up by the panel's Tiempo */
function Clock({ clock, speed }: { clock: React.RefObject<number>; speed: React.RefObject<number> }) {
  useFrame((_, dt) => void (clock.current += Math.min(dt, 0.1) * speed.current))
  return null
}
