// PROTOTYPE — editing a garden plot, shared by the jardín sandbox and the park (docs/pinata-logic-and-behaviour.md,
// decisions 61 and 70): the tools (four pieces on 1–4, the brushes — E raise, Q dig, F flatten, G smooth, T tierra,
// C cantera — X remove, R turn), the sculpting under a held brush (Sculptor), the tile ghost and the brush's ring, and
// the plot's ground and pieces' pointer handlers: a click places the chosen piece on a free tile, a held button
// sculpts, a click with X (or a right-click) takes a piece away. The pieces are the page's GardenPlot
// (../mundo/garden.ts); the ground is its Heightfield.
import { useEffect, useMemo, useRef, useState } from 'react'
import { type ThreeEvent, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { GardenPlot } from '../mundo/garden'
import { type Placed, tileCentre, tileOf } from './grid'
import type { PropKey } from './props'
import { type Brush, type Heightfield, inPlot } from './terrain'
import s from './Jardin.module.css'

export const BRUSH_R = 1.4

export type Tool = { kind: 'piece'; key: PropKey } | { kind: 'brush'; brush: Brush } | { kind: 'remove' }
export interface ToolDef {
  key: string
  label: string
  color: string
  tool: Tool
}

/** the editing tools, with the nopal the page places (the park's is bare: its tunas are pickups) */
export function editTools(nopal: 'nopal' | 'nopalLiso' = 'nopal'): ToolDef[] {
  return [
    { key: '1', label: 'Cempasúchil', color: '#f28c1b', tool: { kind: 'piece', key: 'maceta' } },
    { key: '2', label: 'Árbol', color: '#3f9a45', tool: { kind: 'piece', key: 'arbol' } },
    { key: '3', label: 'Nopal', color: '#63ab4b', tool: { kind: 'piece', key: nopal } },
    { key: '4', label: 'Comedero', color: '#a8733f', tool: { kind: 'piece', key: 'comedero' } },
    { key: 'e', label: 'Elevar', color: '#a3cf6a', tool: { kind: 'brush', brush: 'raise' } },
    { key: 'q', label: 'Excavar', color: '#3aa0d8', tool: { kind: 'brush', brush: 'dig' } },
    { key: 'f', label: 'Aplanar', color: '#dcb97c', tool: { kind: 'brush', brush: 'flatten' } },
    { key: 'g', label: 'Suavizar', color: '#c9a2b4', tool: { kind: 'brush', brush: 'smooth' } },
    { key: 't', label: 'Tierra', color: '#7b5636', tool: { kind: 'brush', brush: 'tierra' } },
    { key: 'c', label: 'Cantera', color: '#d9b98f', tool: { kind: 'brush', brush: 'cantera' } },
    { key: 'x', label: 'Quitar', color: '#d9412b', tool: { kind: 'remove' } },
  ]
}

/** where a ray from the camera meets the ground: stepped along until it's below the ground, then narrowed down (no
 * triangles tested, unlike a raycast against the mesh) */
export function groundHit(field: Heightfield, ray: THREE.Ray): THREE.Vector3 | null {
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

export interface BrushState {
  on: boolean
  kind: Brush | null
  x: number
  z: number
  show: boolean
}

/**
 * Sculpts under the held brush every frame and draws the brush's ring. During a stroke the scene's own pointer events
 * are off (no raycast of the ground's triangles, or of every piece's, per finger movement): the brush follows the
 * pointer by `groundHit` instead. The heights change every frame; the mesh is sent to the GPU at most 30 times a
 * second (see Heightfield.flush), and once more when the stroke ends.
 */
export function Sculptor({
  field,
  brush,
  ring,
  sim,
}: {
  field: Heightfield
  brush: React.RefObject<BrushState>
  ring: React.RefObject<THREE.Mesh | null>
  /** the benchmark's sculpting phase: a brush held and circled, raising then digging */
  sim?: React.RefObject<boolean>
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
  // editing ended mid-stroke (the park unmounts this): the scene's pointer events go back on, and the last heights are sent
  useEffect(
    () => () => {
      if (stroking.current) setEvents({ enabled: true })
      if (field.pending) field.flush()
    },
    [field, setEvents],
  )
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05)
    const b = brush.current
    const simming = !!sim?.current
    const on = simming || (b.on && !!b.kind)
    if (on !== stroking.current) {
      stroking.current = on
      setEvents({ enabled: !on })
    }
    if (simming) {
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

export interface PlotEditor {
  tools: ToolDef[]
  toolIdx: number
  setToolIdx: (i: number) => void
  tool: Tool
  rot: number
  /** the tile under a mouse (not a finger), for the ghost */
  hover: [number, number] | null
  brush: React.RefObject<BrushState>
  ring: React.RefObject<THREE.Mesh | null>
  /** a key pressed while editing: a tool's key picks it, R turns the piece */
  key: (k: string) => void
  /** for the plot's ground mesh while editing */
  onPointerMove: (e: ThreeEvent<PointerEvent>) => void
  onPointerOut: () => void
  onPointerDown: (e: ThreeEvent<PointerEvent>) => void
  onClick: (e: ThreeEvent<MouseEvent>) => void
  /** for the pieces: a tap on one with X (or a right-click) takes it away */
  onPiece: (p: Placed, e: ThreeEvent<MouseEvent>) => void
}

/**
 * The editing of a plot: the chosen tool and turn, the brush, and the handlers for its ground and pieces. `active`
 * says whether editing is on (off, the brush is dropped and nothing is placed); `now` is the page's garden clock for
 * a new piece's `at`; `onStroke` hears when a sculpting stroke ends (the jardín redraws its chalk outline).
 */
export function usePlotEditor(o: {
  field: Heightfield
  plot: GardenPlot
  tools: ToolDef[]
  active: boolean
  controls: React.RefObject<{ enabled: boolean } | null>
  now: () => number
  onStroke?: () => void
}): PlotEditor {
  const { field, plot, tools, active, controls, now } = o
  const [toolIdx, setToolIdx] = useState(0)
  const [rot, setRot] = useState(0)
  const [hover, setHover] = useState<[number, number] | null>(null)
  const brush = useRef<BrushState>({ on: false, kind: null, x: 0, z: 0, show: false })
  const ring = useRef<THREE.Mesh>(null)
  const onStroke = useRef(o.onStroke)
  onStroke.current = o.onStroke
  const tool = tools[toolIdx]!.tool
  brush.current.kind = active && tool.kind === 'brush' ? tool.brush : null
  // let go of the brush anywhere
  useEffect(() => {
    const up = () => {
      if (!brush.current.on) return
      brush.current.on = false
      if (controls.current) controls.current.enabled = true
      onStroke.current?.()
    }
    addEventListener('pointerup', up)
    return () => removeEventListener('pointerup', up)
  }, [controls])
  useEffect(() => {
    if (active) return
    // editing ended mid-stroke (B with the button held): the controls come back and the stroke ends
    if (brush.current.on) {
      brush.current.on = false
      if (controls.current) controls.current.enabled = true
      onStroke.current?.()
    }
    brush.current.show = false
    setHover(null)
  }, [active])
  const tileAt = (e: ThreeEvent<PointerEvent | MouseEvent>): [number, number] => [tileOf(e.point.x), tileOf(e.point.z)]
  return {
    tools,
    toolIdx,
    setToolIdx,
    tool,
    rot,
    hover,
    brush,
    ring,
    key: (k) => {
      if (!active) return
      const i = tools.findIndex((t) => t.key === k)
      if (i >= 0) setToolIdx(i)
      if (k === 'r') setRot((r) => (r + 1) % 4)
    },
    onPointerMove: (e) => {
      brush.current.x = e.point.x
      brush.current.z = e.point.z
      brush.current.show = inPlot(e.point.x, e.point.z)
      // a finger has no hover: only a mouse gets the tile ghost (and its re-render); not editing, none
      if (e.pointerType === 'touch' || !active) return
      const t = tileAt(e)
      if (!hover || hover[0] !== t[0] || hover[1] !== t[1]) setHover(t)
    },
    onPointerOut: () => {
      brush.current.show = false
      setHover(null)
    },
    onPointerDown: (e) => {
      if (!active || e.button !== 0 || tool.kind !== 'brush' || !inPlot(e.point.x, e.point.z)) return
      brush.current.on = true
      if (controls.current) controls.current.enabled = false
    },
    onClick: (e) => {
      if (!active || e.delta > 4 || tool.kind !== 'piece') return
      const [tx, tz] = tileAt(e)
      plot.place(tool.key, tx, tz, rot, now())
    },
    onPiece: (p, e) => {
      // a tap on a piece is for the piece, not the ground behind it
      e.stopPropagation()
      if (active && (e.nativeEvent.type === 'contextmenu' || (tool.kind === 'remove' && e.delta <= 4))) plot.remove(p.id)
    },
  }
}

/** the tile ghost under the mouse (a piece tool) and the brush's ring, and the sculpting itself */
export function EditMarks({ ed, field, plot, active, sim }: { ed: PlotEditor; field: Heightfield; plot: GardenPlot; active: boolean; sim?: React.RefObject<boolean> }) {
  const h = ed.hover
  const ok = h && ed.tool.kind === 'piece' ? plot.free(h[0], h[1]) : false
  return (
    <>
      {h && active && ed.tool.kind === 'piece' && (
        <mesh position={[tileCentre(h[0]), field.at(tileCentre(h[0]), tileCentre(h[1])) + 0.04, tileCentre(h[1])]} rotation-x={-Math.PI / 2} raycast={() => null}>
          <planeGeometry args={[0.96, 0.96]} />
          <meshBasicMaterial color={ok ? '#fff6e0' : '#ff5a5a'} transparent opacity={0.45} depthWrite={false} />
        </mesh>
      )}
      <mesh ref={ed.ring} rotation-x={-Math.PI / 2} raycast={() => null} visible={false}>
        <ringGeometry args={[BRUSH_R - 0.08, BRUSH_R, 48]} />
        <meshBasicMaterial color="#fff6e0" transparent opacity={0.8} depthWrite={false} />
      </mesh>
      <Sculptor field={field} brush={ed.brush} ring={ed.ring} sim={sim} />
    </>
  )
}

/** the tools as the toolbar's buttons (inside the page's own bar) */
export function ToolButtons({ ed }: { ed: PlotEditor }) {
  return (
    <>
      {ed.tools.map((t, i) => (
        <button key={t.key} type="button" className={s.slot} aria-pressed={i === ed.toolIdx} onClick={() => ed.setToolIdx(i)}>
          <span className={s.swatch} style={{ background: t.color }} />
          {t.label}
          <span className={s.key}>{t.key.toUpperCase()}</span>
        </button>
      ))}
    </>
  )
}

/** a GardenPlot's pieces and crops as React state: the page re-renders when they change */
export function usePlotState(plot: GardenPlot) {
  const [state, setState] = useState(() => ({ pieces: plot.pieces, crops: plot.crops }))
  useEffect(() => {
    const read = () => setState({ pieces: plot.pieces, crops: plot.crops })
    read()
    return plot.on(read)
  }, [plot])
  return state
}
