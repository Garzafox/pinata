// PROTOTYPE — the placed pieces, instanced: each kind of piece (and each part of it) is one draw for every copy placed,
// and the cempasúchil's flowers, across every pot, are four (stems, leaves, buds, pompoms). Round 2 drew each piece as
// its own meshes and each pot's five flowers as four meshes apiece: a busy garden came to ~210 draw calls with shadows,
// too many for a phone. Tapping a piece still finds it (by its instance), so it can be removed.
import { useEffect, useMemo, useRef } from 'react'
import { type ThreeEvent, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { buildCards, crepeMaterial, pompomCards } from './crepe'
import { POT_TOP, type PropKey, prop } from './props'
import { type Heightfield, PLOT } from './terrain'

export const GROW_S = 40
/** how many of one kind of piece the garden can hold (a 20 × 20 plot of 1 m tiles) */
const CAP = PLOT * PLOT

export interface Placed {
  id: number
  key: PropKey
  tx: number
  tz: number
  rot: number
  /** game time it went in (the cempasúchil grows from then) */
  at: number
}
export const tileCentre = (t: number) => t - PLOT / 2 + 0.5
export const growthOf = (p: Placed, now: number) => THREE.MathUtils.clamp((now - p.at) / GROW_S, 0, 1)
/** a placed piece's ground height (a little sunk in, so it sits in the paper rather than on it) */
const baseY = (field: Heightfield, p: Placed) => field.at(tileCentre(p.tx), tileCentre(p.tz)) - 0.03

/** a piece's place and turn */
export function pieceMatrix(field: Heightfield, p: Placed, out: THREE.Matrix4) {
  return out.compose(
    new THREE.Vector3(tileCentre(p.tx), baseY(field, p), tileCentre(p.tz)),
    new THREE.Quaternion().setFromAxisAngle(UP, (-p.rot * Math.PI) / 2),
    ONE,
  )
}
const UP = new THREE.Vector3(0, 1, 0)
const ONE = new THREE.Vector3(1, 1, 1)

/** An instanced mesh for the pieces: casts and takes shadows, never culled as a whole (its copies span the plot). */
function instanced(geometry: THREE.BufferGeometry, material: THREE.Material, count: number) {
  const m = new THREE.InstancedMesh(geometry, material, count)
  m.castShadow = true
  m.receiveShadow = true
  m.frustumCulled = false
  m.count = 0
  return m
}

/** Every copy of one kind of piece: one instanced mesh per part of it. */
function Kind({ kind, list, field, onPick }: { kind: PropKey; list: Placed[]; field: Heightfield; onPick: (p: Placed, e: ThreeEvent<MouseEvent>) => void }) {
  const meshes = useMemo(() => prop(kind).meshes.map((m) => instanced(m.geometry, m.material, CAP)), [kind])
  const seen = useRef({ list: null as Placed[] | null, version: -1 })
  const mat = useMemo(() => new THREE.Matrix4(), [])
  useFrame(() => {
    if (seen.current.list === list && seen.current.version === field.version) return
    seen.current = { list, version: field.version }
    list.forEach((p, i) => {
      pieceMatrix(field, p, mat)
      for (const m of meshes) m.setMatrixAt(i, mat)
    })
    for (const m of meshes) {
      m.count = list.length
      m.instanceMatrix.needsUpdate = true
    }
  })
  useEffect(() => () => meshes.forEach((m) => m.dispose()), [meshes])
  const pick = (e: ThreeEvent<MouseEvent>) => {
    const p = e.instanceId === undefined ? undefined : list[e.instanceId]
    if (p) onPick(p, e)
  }
  return (
    <>
      {meshes.map((m, i) => (
        <primitive key={i} object={m} onClick={pick} onContextMenu={pick} />
      ))}
    </>
  )
}

// ── the cempasúchil: five stems per pot that sprout, bud and burst into crepe pompoms ──────────────────────────────

export const FLOWERS: [number, number, number][] = [
  [0, 0, 0.44],
  [0.14, 0.08, 0.36],
  [-0.13, 0.1, 0.34],
  [0.07, -0.15, 0.32],
  [-0.09, -0.12, 0.38],
]

function flowerMeshes() {
  const crepe = crepeMaterial().material
  const stemMat = new THREE.MeshStandardMaterial({ color: '#3a8a3c', roughness: 1 })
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
  const n = CAP * FLOWERS.length
  return {
    stems: instanced(new THREE.CylinderGeometry(0.012, 0.016, 1, 5).translate(0, 0.5, 0), stemMat, n),
    leaves: instanced(leaf, crepe, n),
    buds: instanced(new THREE.IcosahedronGeometry(0.045, 1), stemMat, n),
    heads: instanced(buildCards(pompomCards(0.1, 80, ['#ffa31a', '#ffb733', '#ff8a00', '#ffc94a'], 2)).geometry, crepe, n),
  }
}

/** Every pot's flowers, grown to where their pot's clock says: four instanced meshes for the lot. */
function Flowers({ pots, field, clock }: { pots: Placed[]; field: Heightfield; clock: React.RefObject<number> }) {
  const f = useMemo(flowerMeshes, [])
  const seen = useRef({ pots: null as Placed[] | null, version: -1 })
  const pot = useMemo(() => new THREE.Matrix4(), [])
  const local = useMemo(() => new THREE.Matrix4(), [])
  const out = useMemo(() => new THREE.Matrix4(), [])
  const q = useMemo(() => new THREE.Quaternion(), [])
  const v = useMemo(() => new THREE.Vector3(), [])
  const s = useMemo(() => new THREE.Vector3(), [])
  useFrame(() => {
    const now = clock.current
    const growing = pots.some((p) => growthOf(p, now) < 1)
    // grown flowers on still ground don't move: only recompute when something does
    if (!growing && seen.current.pots === pots && seen.current.version === field.version) return
    seen.current = { pots, version: field.version }
    let k = 0
    const put = (mesh: THREE.InstancedMesh, x: number, y: number, z: number, turn: number, sx: number, sy: number, sz: number) => {
      local.compose(v.set(x, y, z), q.setFromAxisAngle(UP, turn), s.set(sx, sy, sz))
      mesh.setMatrixAt(k, out.multiplyMatrices(pot, local))
    }
    for (const p of pots) {
      pieceMatrix(field, p, pot)
      const g = growthOf(p, now)
      FLOWERS.forEach(([x, z, h], i) => {
        const y0 = POT_TOP - 0.01
        const stemH = h * THREE.MathUtils.smoothstep(g, 0.05, 0.6)
        const leafS = THREE.MathUtils.smoothstep(g, 0, 0.3) * 1.2 || 0.001
        const budS = g > 0.3 && g < 0.8 ? THREE.MathUtils.smoothstep(g, 0.3, 0.55) : 0.001
        const headS = Math.max(0.001, THREE.MathUtils.smoothstep(g, 0.62, 1))
        put(f.stems, x, y0, z, 0, 1, Math.max(stemH, 0.001), 1)
        put(f.leaves, x, y0, z, 0, leafS, leafS, leafS)
        put(f.buds, x, y0 + stemH, z, 0, budS, budS, budS)
        put(f.heads, x, y0 + stemH + 0.04, z, i, headS, headS, headS)
        k++
      })
    }
    for (const m of Object.values(f)) {
      m.count = k
      m.instanceMatrix.needsUpdate = true
    }
  })
  return (
    <>
      {Object.values(f).map((m, i) => (
        <primitive key={i} object={m} raycast={() => null} />
      ))}
    </>
  )
}

const KINDS: PropKey[] = ['maceta', 'arbol', 'nopal', 'nopalLiso', 'comedero']

/** All the placed pieces, each kind instanced, and the pots' flowers. */
export function Pieces({ pieces, field, clock, onPick }: { pieces: Placed[]; field: Heightfield; clock: React.RefObject<number>; onPick: (p: Placed, e: ThreeEvent<MouseEvent>) => void }) {
  const byKind = useMemo(() => Object.fromEntries(KINDS.map((k) => [k, pieces.filter((p) => p.key === k)])) as Record<PropKey, Placed[]>, [pieces])
  return (
    <group userData={{ perf: 'pieces' }}>
      {KINDS.map((k) => byKind[k].length > 0 && <Kind key={k} kind={k} list={byKind[k]} field={field} onPick={onPick} />)}
      {byKind.maceta.length > 0 && <Flowers pots={byKind.maceta} field={field} clock={clock} />}
    </group>
  )
}
