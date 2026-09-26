// PROTOTYPE — rounds 3–7 of the garden builder: round 2's mosaic ground redrawn in pointed-oval pieces (Flecos or
// Briznas on the flat; walls of soil, or cantera where the player paints them: leafGround.ts), with paper grass, shadows, hills out to the horizon and a performance
// panel. A 20 × 20 m plot in the park's hills. Sculpt it like clay (hold the button: a soft round brush raises, digs,
// flattens or smooths), place four papercraft pieces on its 1 m grid, and the first attract loop runs: plant cempasúchil, it
// grows, a monarca notices, visits, says what it wants (3 in bloom, a pond, a tree) and, given them, moves in.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, type ThreeEvent, useFrame, useThree } from '@react-three/fiber'
import { AdaptiveDpr, Line, OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { DebugHandle, Hint, Horizon, Lights, Shadowed, Wanderer, useHotkeys } from './common'
import { buildCards, crepeMaterial, pompomCards } from './crepe'
import { Grass } from './grass'
import { type FlatKey, type GroundLook, PATTERNS, groundLook, leafMaterial } from './leafGround'
import { BenchDriver, type BenchRow } from './bench'
import { PerfPanel, PerfProbe, usePerf } from './perf'
import { POT_TOP, type PropKey, TREE_ROOST, prop } from './props'
import { skirtGeometry } from './skirt'
import { type Brush, Heightfield, PLOT, WATER, inPlot } from './terrain'
import { Confetti, Monarca, type Perch, type Phase, WANTED, type Wants, useConfetti, wantsMet } from './visitor'
import s from './Jardin.module.css'

const HALF = PLOT / 2
const GROW_S = 40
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

interface Placed {
  id: number
  key: PropKey
  tx: number
  tz: number
  rot: number
  /** game time it went in (the cempasúchil grows from then) */
  at: number
}
const tileCentre = (t: number) => t - HALF + 0.5

// ── the cempasúchil: five stems that sprout, bud and burst into crepe pompoms ───────────────────────────────────────

const FLOWERS: [number, number, number][] = [
  [0, 0, 0.44],
  [0.14, 0.08, 0.36],
  [-0.13, 0.1, 0.34],
  [0.07, -0.15, 0.32],
  [-0.09, -0.12, 0.38],
]
const flowerParts = (() => {
  let cache: { pompom: THREE.BufferGeometry; leaf: THREE.BufferGeometry; crepe: THREE.Material; stem: THREE.BufferGeometry; stemMat: THREE.Material; bud: THREE.BufferGeometry } | null = null
  return () => {
    if (cache) return cache
    const pompom = buildCards(pompomCards(0.1, 80, ['#ffa31a', '#ffb733', '#ff8a00', '#ffc94a'], 2)).geometry
    const leaf = buildCards(
      [0, 2.1, 4.2].map((a) => ({
        p: [0, 0, 0] as [number, number, number],
        up: [Math.cos(a), 0, Math.sin(a)] as [number, number, number],
        dir: [0, 1, 0] as [number, number, number],
        lift: 0.6,
        len: 0.16,
        wid: 0.07,
        color: new THREE.Color('#3f9a45'),
      })),
    ).geometry
    const stem = new THREE.CylinderGeometry(0.012, 0.016, 1, 5).translate(0, 0.5, 0)
    cache = {
      pompom,
      leaf,
      crepe: crepeMaterial().material,
      stem,
      stemMat: new THREE.MeshStandardMaterial({ color: '#3a8a3c', roughness: 1 }),
      bud: new THREE.IcosahedronGeometry(0.045, 1),
    }
    return cache
  }
})()

const growthOf = (p: Placed, now: number) => THREE.MathUtils.clamp((now - p.at) / GROW_S, 0, 1)

function Flowers({ placed, clock }: { placed: Placed; clock: React.RefObject<number> }) {
  const f = flowerParts()
  const stems = useRef<(THREE.Object3D | null)[]>([])
  const buds = useRef<(THREE.Object3D | null)[]>([])
  const heads = useRef<(THREE.Object3D | null)[]>([])
  const leaves = useRef<(THREE.Object3D | null)[]>([])
  useFrame(() => {
    const g = growthOf(placed, clock.current)
    FLOWERS.forEach(([, , h], i) => {
      const stemH = h * THREE.MathUtils.smoothstep(g, 0.05, 0.6)
      stems.current[i]?.scale.set(1, Math.max(stemH, 0.001), 1)
      leaves.current[i]?.scale.setScalar(THREE.MathUtils.smoothstep(g, 0, 0.3) * 1.2)
      const bud = buds.current[i]
      if (bud) {
        bud.position.y = stemH
        bud.scale.setScalar(g > 0.3 && g < 0.8 ? THREE.MathUtils.smoothstep(g, 0.3, 0.55) : 0.001)
      }
      const head = heads.current[i]
      if (head) {
        head.position.y = stemH + 0.04
        head.scale.setScalar(Math.max(0.001, THREE.MathUtils.smoothstep(g, 0.62, 1)))
      }
    })
  })
  return (
    <group position={[0, POT_TOP - 0.01, 0]}>
      {FLOWERS.map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh ref={(o) => void (stems.current[i] = o)} geometry={f.stem} material={f.stemMat} />
          <mesh ref={(o) => void (leaves.current[i] = o)} geometry={f.leaf} material={f.crepe} />
          <mesh ref={(o) => void (buds.current[i] = o)} geometry={f.bud} material={f.stemMat} />
          <mesh ref={(o) => void (heads.current[i] = o)} geometry={f.pompom} material={f.crepe} rotation-y={i} />
        </group>
      ))}
    </group>
  )
}

function Piece({ placed, y, clock, onRemove, removing }: { placed: Placed; y: number; clock: React.RefObject<number>; onRemove: () => void; removing: boolean }) {
  const built = prop(placed.key)
  return (
    <group
      position={[tileCentre(placed.tx), y, tileCentre(placed.tz)]}
      rotation-y={(-placed.rot * Math.PI) / 2}
      onClick={(e) => {
        e.stopPropagation()
        if (e.delta <= 4 && removing) onRemove()
      }}
      onContextMenu={(e) => {
        e.stopPropagation()
        onRemove()
      }}
    >
      {built.meshes.map((m, i) => (
        <mesh key={i} geometry={m.geometry} material={m.material} />
      ))}
      {placed.key === 'maceta' && <Flowers placed={placed} clock={clock} />}
    </group>
  )
}

// ── the page ───────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The camera's controls, made for phones: while a drag or pinch is actually moving the camera, the scene stops
 * raycasting every finger movement against the ground (and re-rendering the page each time the tile under it changes),
 * and the canvas drops its resolution (`regress`, with <AdaptiveDpr>), sharpening again as soon as it stops. A tap that
 * doesn't move the camera still reaches the scene, so tap-to-place works.
 */
function Camera({ controls }: { controls: React.RefObject<{ enabled: boolean } | null> }) {
  const setEvents = useThree((st) => st.setEvents)
  const dragging = useRef(false)
  const muted = useRef(false)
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
      regress
      onStart={() => void (dragging.current = true)}
      onChange={() => {
        if (dragging.current && !muted.current) {
          muted.current = true
          setEvents({ enabled: false })
        }
      }}
      onEnd={() => {
        dragging.current = false
        if (muted.current) {
          muted.current = false
          setEvents({ enabled: true })
        }
      }}
    />
  )
}

/** Sculpts under the held brush every frame and draws the brush's ring. */
function Sculptor({ field, brush, ring }: { field: Heightfield; brush: React.RefObject<{ on: boolean; kind: Brush | null; x: number; z: number; show: boolean }>; ring: React.RefObject<THREE.Mesh | null> }) {
  useFrame((_, raw) => {
    const b = brush.current
    if (b.on && b.kind) {
      field.sculpt(b.kind, b.x, b.z, BRUSH_R, Math.min(raw, 0.05))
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
  useEffect(() => leaf.set(look), [leaf, look])
  const perf = usePerf()

  const [toolIdx, setToolIdx] = useState(0)
  const [rot, setRot] = useState(0)
  const [pieces, setPieces] = useState<Placed[]>([])
  const [hover, setHover] = useState<[number, number] | null>(null)
  const [version, setVersion] = useState(0)
  const [speed, setSpeed] = useState(1)
  const [phase, setPhase] = useState<Phase>('away')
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
  const walkers = useMemo(() => [0, 1, 2, 3].map(() => new THREE.Vector4()), [])
  const confetti = useConfetti()
  const tool = TOOLS[toolIdx]!.tool
  brush.current.kind = tool.kind === 'brush' ? tool.brush : null

  // build the pieces ahead of the first click (the tree takes a moment)
  useEffect(() => {
    const keys: PropKey[] = ['maceta', 'arbol', 'nopal', 'comedero']
    const ids = keys.map((k, i) => setTimeout(() => prop(k), 300 + i * 150))
    return () => ids.forEach(clearTimeout)
  }, [])
  // the HUD's numbers (growth, the pond) refresh twice a second
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 500)
    return () => clearInterval(id)
  }, [])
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
    const i = TOOLS.findIndex((t) => t.key === k)
    if (i >= 0) setToolIdx(i)
    if (k === 'r') setRot((r) => (r + 1) % 4)
  })

  const wants: Wants = {
    blooms: pieces.filter((p) => p.key === 'maceta' && growthOf(p, clock.current) >= 1).length,
    water: field.pondArea(),
    trees: pieces.filter((p) => p.key === 'arbol').length,
  }

  const perches = (): Perch[] => {
    const now = clock.current
    const out: Perch[] = []
    for (const p of piecesRef.current) {
      const x = tileCentre(p.tx)
      const z = tileCentre(p.tz)
      const y = field.at(x, z)
      if (p.key === 'maceta' && growthOf(p, now) >= 1) out.push({ p: new THREE.Vector3(x, y + POT_TOP + FLOWERS[0]![2] + 0.1, z), kind: 'flower' })
      if (p.key === 'arbol') {
        const a = (-p.rot * Math.PI) / 2
        const [rx, ry, rz] = TREE_ROOST
        out.push({ p: new THREE.Vector3(x + rx * Math.cos(a) + rz * Math.sin(a), y + ry, z - rx * Math.sin(a) + rz * Math.cos(a)), kind: 'tree' })
      }
    }
    return out
  }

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
    away: 'no ha llegado — planta cempasúchil y deja que florezca',
    visiting: 'de visita: ¿le das lo que quiere?',
    leaving: 'se va… volverá',
    resident: 'vive en tu jardín ♥',
  }
  const growing = pieces.filter((p) => p.key === 'maceta').map((p) => growthOf(p, clock.current))

  return (
    <div className={s.page} onContextMenu={(e) => e.preventDefault()}>
      <Canvas flat shadows dpr={[1, 2]} performance={{ min: 0.5, debounce: 250 }} camera={{ position: [15, 11, 21], fov: 40, near: 0.1, far: 1500 }}>
        <Lights shadows={shadows} />
        <Horizon />
        <Clock clock={clock} speed={speedRef} />
        {/* the land round the shaped ground, out to the horizon, in the same leaves */}
        <mesh geometry={skirt} material={leaf.material} receiveShadow raycast={() => null} userData={{ perf: 'ground' }} />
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
            // a finger has no hover: only a mouse gets the tile ghost (and its re-render)
            if (e.pointerType === 'touch') return
            const t = tileOf(e)
            if (!hover || hover[0] !== t[0] || hover[1] !== t[1]) setHover(t)
          }}
          onPointerOut={() => {
            brush.current.show = false
            walkers[2]!.w = 0
            setHover(null)
          }}
          onPointerDown={(e) => {
            if (e.button !== 0 || tool.kind !== 'brush' || !inPlot(e.point.x, e.point.z)) return
            brush.current.on = true
            if (controls.current) controls.current.enabled = false
          }}
          onClick={(e) => {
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
        <Shadowed tag="pieces" receive>
          {pieces.map((p) => (
            <Piece key={p.id} placed={p} y={field.at(tileCentre(p.tx), tileCentre(p.tz)) - 0.03} clock={clock} removing={tool.kind === 'remove'} onRemove={() => remove(p)} />
          ))}
        </Shadowed>
        {hover && tool.kind === 'piece' && (
          <mesh position={[tileCentre(hover[0]), field.at(tileCentre(hover[0]), tileCentre(hover[1])) + 0.04, tileCentre(hover[1])]} rotation-x={-Math.PI / 2} raycast={() => null}>
            <planeGeometry args={[0.96, 0.96]} />
            <meshBasicMaterial color={ghostOk ? '#fff6e0' : '#ff5a5a'} transparent opacity={0.45} depthWrite={false} />
          </mesh>
        )}
        <mesh ref={ring} rotation-x={-Math.PI / 2} raycast={() => null} visible={false}>
          <ringGeometry args={[BRUSH_R - 0.08, BRUSH_R, 48]} />
          <meshBasicMaterial color="#fff6e0" transparent opacity={0.8} depthWrite={false} />
        </mesh>
        <Sculptor field={field} brush={brush} ring={ring} />
        <Shadowed tag="piñatas">
          <Wanderer start={[3, 4]} ground={ground} pick={pick} track={walkers[0]!} />
          <Monarca
          perches={perches}
          wants={wants}
          phase={phase}
          onPhase={setPhase}
          onMoveIn={(at) => {
            confetti.burst(at)
            setToast('¡La monarca se mudó a tu jardín!')
            setTimeout(() => setToast(null), 4000)
          }}
          track={walkers[1]!}
          />
        </Shadowed>
        <Confetti c={confetti} />
        <Camera controls={controls} />
        <AdaptiveDpr />
        <PerfProbe perf={perf} />
        {bench && (
          <BenchDriver
            ready={benchReady}
            flat={PATTERNS[flat].name}
            apply={(p) => {
              setShadows(p.shadows)
              setGrass(p.grass)
            }}
            onDone={bench.onDone}
            out={benchOut}
          />
        )}
        <DebugHandle />
      </Canvas>
      {bench && <p ref={benchOut} className={s.benchPill} />}
      <div className={s.bar} role="toolbar" aria-label="Pieces and tools" hidden={!!bench}>
        {TOOLS.map((t, i) => (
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
          {tool.kind === 'brush'
            ? tool.brush === 'cantera' || tool.brush === 'tierra'
              ? `Hold and drag over slopes to face them with ${tool.brush} · drag off the plot: orbit`
              : 'Hold and drag on the plot to sculpt · drag off it: orbit'
            : tool.kind === 'piece'
              ? `Click a tile: place ${TOOLS[toolIdx]!.label} · R: turn · right-click a piece: remove`
              : 'Click a piece to remove it'}
          {'\nDrag: orbit · scroll: zoom'}
        </Hint>
        <p className={s.stats}>
          {`Monarca: ${phaseLabel[phase]}\n` +
            `  ${wants.blooms >= WANTED.blooms ? '✓' : '○'} ${Math.min(wants.blooms, WANTED.blooms)}/${WANTED.blooms} en flor` +
            `${growing.length ? ` (${growing.map((g) => (g >= 1 ? '✿' : `${Math.round(g * 100)}%`)).join(' ')})` : ''}\n` +
            `  ${wants.water >= WANTED.water ? '✓' : '○'} agua ${wants.water.toFixed(1)}/${WANTED.water} m² · ${wants.trees >= WANTED.trees ? '✓' : '○'} árbol ${wants.trees}/${WANTED.trees}` +
            `${wantsMet(wants) && phase === 'away' ? '\n  all set: it comes with the next bloom' : ''}`}
        </p>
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
        </details>
          </>
        )}
      </section>
      <PerfPanel perf={perf} />
    </div>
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
