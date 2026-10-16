// PROTOTYPE — the placed pieces, instanced: each kind of piece (and each part of it) is one draw for every copy placed,
// and the cempasúchil's flowers, across every pot, are four (stems, leaves, buds, pompoms). Round 2 drew each piece as
// its own meshes and each pot's five flowers as four meshes apiece: a busy garden came to ~210 draw calls with shadows,
// too many for a phone. Tapping a piece still finds it (by its instance), so it can be removed.
import { useEffect, useMemo, useRef } from 'react'
import { type ThreeEvent, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { buildCards, crepeMaterial, pompomCards } from './crepe'
import { POT_TOP, type PropKey, prop } from './props'
import { PLOT, type Placed, tileCentre } from './grid'
import type { Heightfield } from './terrain'

export { type Placed, tileCentre }

/** how long a pot of cempasúchil takes to bloom, on the jardín's clock (s); a page on another clock passes its own */
export const GROW_S = 40
/** how many of one kind of piece the garden can hold (a 20 × 20 plot of 1 m tiles) */
const CAP = PLOT * PLOT

/** how far a pot has grown (0–1) at `now`, blooming `grow` after it went in (both on the page's garden clock) */
export const growthOf = (p: Placed, now: number, grow = GROW_S) => THREE.MathUtils.clamp((now - p.at) / grow, 0, 1)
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

/**
 * Holds everything the plot can show, in its own frame (the plot is centred on the origin): every tile corner at the
 * highest the ground can be sculpted to (2.2 m; the Heightfield's bound is 2.3 m), a turned árbol (about 3 m tall,
 * reaching 1.2 m from its trunk at any turn) on the corner tile (about 15.1 m from the sphere's centre, the farthest of
 * anything on the plot), and the maíz (1.6 m). Fixed rather than measured, so instances moving never recompute it; set
 * on each mesh, so the park culls the plot as one object, in the shadow passes too.
 */
export const PLOT_BOUND = new THREE.Sphere(new THREE.Vector3(0, 1.5, 0), 16)

/** An instanced mesh for the pieces: casts and takes shadows, culled as a whole by the plot's bound (its copies span the plot). */
function instanced(geometry: THREE.BufferGeometry, material: THREE.Material, count: number) {
  const m = new THREE.InstancedMesh(geometry, material, count)
  m.castShadow = true
  m.receiveShadow = true
  m.boundingSphere = PLOT_BOUND.clone()
  m.count = 0
  return m
}

/** Sends the GPU the instances in use (`m.count` of them), not the whole buffer, and nothing at all while there are none
 * (the CAP-slot buffer is sent whole when the mesh is first drawn, and later flushes follow the count). */
export function flushInstances(m: THREE.InstancedMesh) {
  if (m.count === 0) return
  const a = m.instanceMatrix
  a.clearUpdateRanges()
  a.addUpdateRange(0, m.count * 16)
  a.needsUpdate = true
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
      flushInstances(m)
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

/** the cempasúchil's flower parts, instanced for `plants` plants of five flowers (the pots here, the park's crops) */
export function flowerMeshes(plants = CAP) {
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
  const n = plants * FLOWERS.length
  return {
    stems: instanced(new THREE.CylinderGeometry(0.012, 0.016, 1, 5).translate(0, 0.5, 0), stemMat, n),
    leaves: instanced(leaf, crepe, n),
    buds: instanced(new THREE.IcosahedronGeometry(0.045, 1), stemMat, n),
    heads: instanced(buildCards(pompomCards(0.1, 80, ['#ffa31a', '#ffb733', '#ff8a00', '#ffc94a'], 2)).geometry, crepe, n),
  }
}

export type FlowerMeshes = ReturnType<typeof flowerMeshes>

/** frees the flower meshes' GPU side: their geometries, their instance buffers, and the two materials (shared by the parts) once each */
export function disposeFlowerMeshes(f: FlowerMeshes) {
  const materials = new Set<THREE.Material>()
  for (const m of Object.values(f)) {
    m.geometry.dispose()
    materials.add(m.material as THREE.Material)
    m.dispose()
  }
  materials.forEach((m) => m.dispose())
}

const flowerTmp = { local: new THREE.Matrix4(), out: new THREE.Matrix4(), q: new THREE.Quaternion(), v: new THREE.Vector3(), s: new THREE.Vector3() }

/** the scale a flower part has while it isn't there yet (a placeholder: a part still at it isn't put at all) */
const HIDDEN = 0.001

/** how many instances each flower mesh holds so far: a part that isn't showing yet takes no slot, so the counts differ */
export interface FlowerCounts {
  stems: number
  leaves: number
  buds: number
  heads: number
}
export const newFlowerCounts = (): FlowerCounts => ({ stems: 0, leaves: 0, buds: 0, heads: 0 })

/** one plant's five flowers, grown to `g` (0–1), standing at height `y0` in `base`'s frame, into each mesh after its
 * `n` instances so far (counted on, and returned) */
export function putFlowers(f: FlowerMeshes, base: THREE.Matrix4, g: number, y0: number, n: FlowerCounts) {
  const { local, out, q, v, s } = flowerTmp
  const put = (mesh: THREE.InstancedMesh, at: number, x: number, y: number, z: number, turn: number, sx: number, sy: number, sz: number) => {
    local.compose(v.set(x, y, z), q.setFromAxisAngle(UP, turn), s.set(sx, sy, sz))
    mesh.setMatrixAt(at, out.multiplyMatrices(base, local))
  }
  FLOWERS.forEach(([x, z, h], i) => {
    const stemH = h * THREE.MathUtils.smoothstep(g, 0.05, 0.6)
    const leafS = THREE.MathUtils.smoothstep(g, 0, 0.3) * 1.2 || HIDDEN
    const budS = g > 0.3 && g < 0.8 ? THREE.MathUtils.smoothstep(g, 0.3, 0.55) : HIDDEN
    const headS = Math.max(HIDDEN, THREE.MathUtils.smoothstep(g, 0.62, 1))
    // (the stem is always put: below g 0.05 it is a flat green disc, drawn)
    put(f.stems, n.stems++, x, y0, z, 0, 1, Math.max(stemH, HIDDEN), 1)
    if (leafS !== HIDDEN) put(f.leaves, n.leaves++, x, y0, z, 0, leafS, leafS, leafS)
    if (budS !== HIDDEN) put(f.buds, n.buds++, x, y0 + stemH, z, 0, budS, budS, budS)
    if (headS !== HIDDEN) put(f.heads, n.heads++, x, y0 + stemH + 0.04, z, i, headS, headS, headS)
  })
  return n
}

/** gives each flower mesh its own count and sends the instances in use */
export function flushFlowers(f: FlowerMeshes, n: FlowerCounts) {
  for (const part of Object.keys(f) as (keyof FlowerMeshes)[]) {
    f[part].count = n[part]
    flushInstances(f[part])
  }
}

/** Every pot's flowers, grown to where their pot's clock says: four instanced meshes for the lot. While pots grow it
 * recomputes at most once per `every` seconds (0: every frame), and at once when the pots or the ground change. */
function Flowers({ f, pots, field, clock, grow, every }: { f: FlowerMeshes; pots: Placed[]; field: Heightfield; clock: React.RefObject<number>; grow: number; every: number }) {
  const seen = useRef({ pots: null as Placed[] | null, version: -1, growing: false, t: 0 })
  const pot = useMemo(() => new THREE.Matrix4(), [])
  useFrame((_, dt) => {
    const now = clock.current
    const growing = pots.some((p) => growthOf(p, now, grow) < 1)
    // grown flowers on still ground don't move: only recompute when something does (once more after the last grows,
    // even if the clock jumped past its bloom); growing ones no oftener than `every`, for a clock too slow to show it
    const l = seen.current
    l.t += dt
    const changed = l.pots !== pots || l.version !== field.version
    if (!changed && (growing ? l.t < every : !l.growing)) return
    seen.current = { pots, version: field.version, growing, t: 0 }
    const n = newFlowerCounts()
    for (const p of pots) putFlowers(f, pieceMatrix(field, p, pot), growthOf(p, now, grow), POT_TOP - 0.01, n)
    flushFlowers(f, n)
    // with no pots a mesh isn't drawn at all (three still sets its program up at count 0, compiling it); with pots it
    // stays, even while it has nothing to show yet, so it never hides and compiles later
    for (const m of Object.values(f)) m.visible = pots.length > 0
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

/** All the placed pieces, each kind instanced, and the pots' flowers (blooming `grow` after they went in, on `clock`). */
export function Pieces({
  pieces,
  field,
  clock,
  grow = GROW_S,
  every = 0,
  onPick,
}: {
  pieces: readonly Placed[]
  field: Heightfield
  clock: React.RefObject<number>
  grow?: number
  /** growing pots' flowers are recomputed at most this often (s); 0: every frame, for a clock fast enough to show it */
  every?: number
  onPick: (p: Placed, e: ThreeEvent<MouseEvent>) => void
}) {
  const byKind = useMemo(() => Object.fromEntries(KINDS.map((k) => [k, pieces.filter((p) => p.key === k)])) as Record<PropKey, Placed[]>, [pieces])
  // built once: they outlive the last pot going out, so replanting doesn't build (and leak) another set; hidden until
  // there are pots, so a garden without any compiles nothing for them
  const flowers = useMemo(() => {
    const f = flowerMeshes()
    for (const m of Object.values(f)) m.visible = false
    return f
  }, [])
  useEffect(() => () => disposeFlowerMeshes(flowers), [flowers])
  return (
    <group userData={{ perf: 'pieces' }}>
      {KINDS.map((k) => byKind[k].length > 0 && <Kind key={k} kind={k} list={byKind[k]} field={field} onPick={onPick} />)}
      <Flowers f={flowers} pots={byKind.maceta} field={field} clock={clock} grow={grow} every={every} />
    </group>
  )
}
