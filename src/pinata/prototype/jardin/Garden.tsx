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
import { PerfPanel, PerfProbe, usePerf } from './perf'
import { BlobShadows, type Quality, Resolution, ShadowMap, defaultQuality, isPhone } from './quality'
import { GROW_S, Pieces, type Placed, growthOf, tileCentre } from './pieces'
import { type PropKey, prop } from './props'
import { skirtGeometry } from './skirt'
import { type Brush, Heightfield, PLOT, WATER, inPlot } from './terrain'
import { Confetti, useConfetti } from './confetti'
import { type Facts, readGarden } from './facts'
import { SPECIES, met } from './species'
import { type Outfit, loadOutfit } from '../vestidor/outfit'
import { VestidorStage } from '../vestidor/VestidorStage'
import { type Phase, Visitor } from './visitors'
import s from './Jardin.module.css'

const HALF = PLOT / 2
const BRUSH_R = 1.4

type Tool = { kind: 'piece'; key: PropKey } | { kind: 'brush'; brush: Brush } | { kind: 'remove' }
const TOOLS: { key: string; label: string; color: string; tool: Tool }[] = [
  { key: '1', label: 'Cempasúchil', color: '#f28c1b', tool: { kind: 'piece', key: 'maceta' } },
  { key: '2', label: 'Árbol', color: '#3f9a45', tool: { kind: 'piece', key: 'arbol' } },
  { key: '3', label: 'Nopal', color: '#63ab4b', tool: { kind: 'piece', key: 'nopal' } },
  { key: '4', label: 'Comedero', color: '#a8733f', tool: { kind: 'piece', key: 'comedero' } },
  { key: 'e', label: 'Elevar', color: '#a3cf6a', tool: { kind: 'brush', brush: 'raise' } },
  { key: 'q', label: 'Excavar', color: '#3aa0d8', tool: { kind: 'brush', brush: 'dig' } },
  { key: 'f', label: 'Aplanar', color: '#dcb97c', tool: { kind: 'brush', brush: 'flatten' } },
  { key: 'g', label: 'Suavizar', color: '#c9a2b4', tool: { kind: 'brush', brush: 'smooth' } },
  { key: 't', label: 'Tierra', color: '#7b5636', tool: { kind: 'brush', brush: 'tierra' } },
  { key: 'c', label: 'Cantera', color: '#d9b98f', tool: { kind: 'brush', brush: 'cantera' } },
  { key: 'x', label: 'Quitar', color: '#d9412b', tool: { kind: 'remove' } },
]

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

/** where a ray from the camera meets the ground: stepped along until it's below the ground, then narrowed down (no
 * triangles tested, unlike a raycast against the mesh) */
function groundHit(field: Heightfield, ray: THREE.Ray): THREE.Vector3 | null {
  const p = new THREE.Vector3()
  const below = (t: number) => {
    ray.at(t, p)
    return p.y <= field.at(p.x, p.z)
  }
  let prev = 0
  for (let t = 0.5; t < 150; t += 0.5) {
    if (!below(t)) {
      prev = t
      continue
    }
    let lo = prev
    let hi = t
    for (let k = 0; k < 10; k++) {
      const mid = (lo + hi) / 2
      if (below(mid)) hi = mid
      else lo = mid
    }
    ray.at(hi, p)
    return p
  }
  return null
}

/**
 * Sculpts under the held brush every frame and draws the brush's ring. During a stroke the scene's own pointer events
 * are off (no raycast of the ground's triangles, or of every piece's, per finger movement): the brush follows the
 * pointer by `groundHit` instead. The heights change every frame; the mesh is sent to the GPU at most 30 times a
 * second (see Heightfield.flush), and once more when the stroke ends.
 */
function Sculptor({
  field,
  brush,
  ring,
  sim,
}: {
  field: Heightfield
  brush: React.RefObject<{ on: boolean; kind: Brush | null; x: number; z: number; show: boolean }>
  ring: React.RefObject<THREE.Mesh | null>
  /** the benchmark's sculpting phase: a brush held and circled, raising then digging */
  sim: React.RefObject<boolean>
}) {
  const camera = useThree((st) => st.camera)
  const setEvents = useThree((st) => st.setEvents)
  const canvas = useThree((st) => st.gl.domElement)
  const simT = useRef(0)
  const sinceFlush = useRef(0)
  const stroking = useRef(false)
  const pointer = useRef<{ x: number; y: number } | null>(null)
  const ray = useMemo(() => new THREE.Raycaster(), [])
  const ndc = useMemo(() => new THREE.Vector2(), [])
  useEffect(() => {
    const move = (e: PointerEvent) => void (pointer.current = { x: e.clientX, y: e.clientY })
    addEventListener('pointermove', move)
    addEventListener('pointerdown', move)
    return () => {
      removeEventListener('pointermove', move)
      removeEventListener('pointerdown', move)
    }
  }, [])
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05)
    const b = brush.current
    const on = sim.current || (b.on && !!b.kind)
    if (on !== stroking.current) {
      stroking.current = on
      setEvents({ enabled: !on })
    }
    if (sim.current) {
      // where a finger circling the middle of the screen would be
      simT.current += dt
      const t = simT.current
      ndc.set(Math.cos(t) * 0.25, -0.15 + Math.sin(t) * 0.12)
      ray.setFromCamera(ndc, camera)
      const hit = groundHit(field, ray.ray)
      if (hit && inPlot(hit.x, hit.z)) field.sculpt(t % 2.4 < 1.2 ? 'raise' : 'dig', hit.x, hit.z, BRUSH_R, dt)
    } else if (on && b.kind) {
      const pt = pointer.current
      if (pt) {
        const r = canvas.getBoundingClientRect()
        ndc.set(((pt.x - r.left) / r.width) * 2 - 1, -((pt.y - r.top) / r.height) * 2 + 1)
        ray.setFromCamera(ndc, camera)
        const hit = groundHit(field, ray.ray)
        if (hit) {
          b.x = hit.x
          b.z = hit.z
          b.show = inPlot(hit.x, hit.z)
        }
      }
      field.sculpt(b.kind, b.x, b.z, BRUSH_R, dt)
    }
    sinceFlush.current += raw
    if (field.pending && (sinceFlush.current >= 1 / 30 || !on)) {
      field.flush()
      sinceFlush.current = 0
    }
    const r = ring.current
    if (r) {
      r.visible = b.show && !!b.kind
      r.position.set(b.x, field.at(b.x, b.z) + 0.06, b.z)
    }
  })
  return null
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

  const [toolIdx, setToolIdx] = useState(0)
  const [rot, setRot] = useState(0)
  const [pieces, setPieces] = useState<Placed[]>([])
  const [hover, setHover] = useState<[number, number] | null>(null)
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
  const blockedTile = (x: number, z: number) => {
    const tx = Math.floor(x + HALF)
    const tz = Math.floor(z + HALF)
    return tx >= 0 && tz >= 0 && tx < PLOT && tz < PLOT && occ[tz * PLOT + tx] !== -1
  }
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
  const benchOut = useRef<HTMLParagraphElement>(null)
  const occ = useMemo(() => new Int32Array(PLOT * PLOT).fill(-1), [])
  const nextId = useRef(1)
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
    const placed = layout.map(([key, x, z]): Placed => {
      const tx = x + PLOT / 2
      const tz = z + PLOT / 2
      const id = nextId.current++
      occ[tz * PLOT + tx] = id
      return { id, key, tx, tz, rot: id % 4, at: clock.current - GROW_S }
    })
    setPieces(placed)
    setVersion((v) => v + 1)
    setBenchReady(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const speedRef = useRef(speed)
  speedRef.current = speed
  const piecesRef = useRef(pieces)
  piecesRef.current = pieces
  const controls = useRef<{ enabled: boolean } | null>(null)
  const brush = useRef({ on: false, kind: null as Brush | null, x: 0, z: 0, show: false })
  const ring = useRef<THREE.Mesh>(null)
  const benchSculpt = useRef(false)
  const walkers = useMemo(() => [0, 1, 2, 3].map(() => new THREE.Vector4()), [])
  const confetti = useConfetti()
  const tool = TOOLS[toolIdx]!.tool
  brush.current.kind = !explore && tool.kind === 'brush' ? tool.brush : null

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
  // let go of the brush anywhere
  useEffect(() => {
    const up = () => {
      if (!brush.current.on) return
      brush.current.on = false
      if (controls.current) controls.current.enabled = true
      setVersion((v) => v + 1)
    }
    addEventListener('pointerup', up)
    return () => removeEventListener('pointerup', up)
  }, [])

  useHotkeys((k) => {
    // the Vestidor overlay is a full-screen layer of its own; its buttons handle input, not the jardín's hotkeys
    if (vestidorOpen) return
    if (k === 'b' && !bench) setMode((m) => (m === 'explore' ? 'edit' : 'explore'))
    if (k === 'v' && explore && !bench) setVestidorOpen(true)
    if (explore) return
    const i = TOOLS.findIndex((t) => t.key === k)
    if (i >= 0) setToolIdx(i)
    if (k === 'r') setRot((r) => (r + 1) % 4)
  })

  const free = (tx: number, tz: number) =>
    tx >= 0 && tz >= 0 && tx < PLOT && tz < PLOT && occ[tz * PLOT + tx] === -1 && field.at(tileCentre(tx), tileCentre(tz)) > WATER + 0.08
  const remove = (p: Placed) => {
    occ[p.tz * PLOT + p.tx] = -1
    setPieces((ps) => ps.filter((q) => q.id !== p.id))
  }
  const tileOf = (e: ThreeEvent<PointerEvent | MouseEvent>): [number, number] => [Math.floor(e.point.x + HALF), Math.floor(e.point.z + HALF)]

  const ground = (x: number, z: number) => {
    if (Math.abs(x) > 15 || Math.abs(z) > 15) return null
    const tx = Math.floor(x + HALF)
    const tz = Math.floor(z + HALF)
    if (tx >= 0 && tz >= 0 && tx < PLOT && tz < PLOT && occ[tz * PLOT + tx] !== -1) return null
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

  const ghostOk = hover && tool.kind === 'piece' ? free(...hover) : false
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
      <Canvas
        flat
        shadows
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
            brush.current.x = e.point.x
            brush.current.z = e.point.z
            brush.current.show = inPlot(e.point.x, e.point.z)
            walkers[2]!.set(e.point.x, e.point.z, 0.45, 0.8)
            // a finger has no hover: only a mouse gets the tile ghost (and its re-render); exploring has none
            if (e.pointerType === 'touch' || explore) return
            const t = tileOf(e)
            if (!hover || hover[0] !== t[0] || hover[1] !== t[1]) setHover(t)
          }}
          onPointerOut={() => {
            brush.current.show = false
            walkers[2]!.w = 0
            setHover(null)
          }}
          onPointerDown={(e) => {
            if (explore || e.button !== 0 || tool.kind !== 'brush' || !inPlot(e.point.x, e.point.z)) return
            brush.current.on = true
            if (controls.current) controls.current.enabled = false
          }}
          onClick={(e) => {
            if (explore) return walkTo(e)
            if (e.delta > 4 || tool.kind !== 'piece') return
            const [tx, tz] = tileOf(e)
            if (!free(tx, tz)) return
            occ[tz * PLOT + tx] = nextId.current
            setPieces((ps) => [...ps, { id: nextId.current++, key: tool.key, tx, tz, rot, at: clock.current }])
          }}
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
          onPick={(p, e) => {
            // a tap on a piece is for the piece, not the ground behind it
            e.stopPropagation()
            if (e.nativeEvent.type === 'contextmenu' || (tool.kind === 'remove' && e.delta <= 4)) remove(p)
          }}
        />
        {hover && !explore && tool.kind === 'piece' && (
          <mesh position={[tileCentre(hover[0]), field.at(tileCentre(hover[0]), tileCentre(hover[1])) + 0.04, tileCentre(hover[1])]} rotation-x={-Math.PI / 2} raycast={() => null}>
            <planeGeometry args={[0.96, 0.96]} />
            <meshBasicMaterial color={ghostOk ? '#fff6e0' : '#ff5a5a'} transparent opacity={0.45} depthWrite={false} />
          </mesh>
        )}
        <mesh ref={ring} rotation-x={-Math.PI / 2} raycast={() => null} visible={false}>
          <ringGeometry args={[BRUSH_R - 0.08, BRUSH_R, 48]} />
          <meshBasicMaterial color="#fff6e0" transparent opacity={0.8} depthWrite={false} />
        </mesh>
        <Sculptor field={field} brush={brush} ring={ring} sim={benchSculpt} />
        {/* the piñatas and the gardener cast blob shadows (BlobShadows), not shadow-map ones: they move all the time */}
        <group userData={{ perf: 'piñatas' }}>
          <Wanderer start={[3, 4]} ground={ground} pick={pick} track={walkers[0]!} />
          <Gardener state={gardener} field={field} blocked={blockedTile} active={explore} outfit={outfit} />
          {SPECIES.map((sp) => (
            <Visitor
              key={sp.key}
              species={sp}
              facts={facts}
              field={field}
              blocked={blockedTile}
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
        <ShadowMap
          enabled={shadows}
          stamp={() => [piecesRef.current, field.version]}
          live={() => piecesRef.current.some((p) => p.key === 'maceta' && growthOf(p, clock.current) < 1)}
        />
        <BlobShadows field={field} />
        <PerfProbe perf={perf} />
        {bench && (
          <BenchDriver
            ready={benchReady}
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
        {!explore && TOOLS.map((t, i) => (
          <button key={t.key} type="button" className={s.slot} aria-pressed={i === toolIdx} onClick={() => setToolIdx(i)}>
            <span className={s.swatch} style={{ background: t.color }} />
            {t.label}
            <span className={s.key}>{t.key.toUpperCase()}</span>
          </button>
        ))}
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
              ? `Click a tile: place ${TOOLS[toolIdx]!.label} · R: turn · right-click a piece: remove`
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
