// PROTOTYPE — the park's trees as the garden's own trees up close and impostors (impostors.ts) everywhere else: the
// full tree (arboles/variants A, or C with ?trees=C) for the nearest ones in view, out to a band FULL_MAX m from the
// camera (drawn back when a dense grove would put more than FULL_CAP trees inside it), and past it one camera-facing
// card per tree showing the tree from the camera's angle, lit as the paper is, out to the fog. Across the band (BAND m
// wide) each tree is drawn both ways on complementary halves of a screen door, the full tree's share falling as the
// impostor's rises with the distance, so the hand-over has no pop, no hole and no double.
// The full trees are judged a few times a second (sooner when the camera turns or moves): the nearest in a slightly
// widened view (and those out of it whose shadows fall into it), the ones within the sun's
// shadow patch casting (the shadow map redrawn only when those change). The impostors are all drawn, one instanced
// quad per tree (their matrices written once), each with a state: hidden (a full tree, well inside the band), sharing
// the band, or whole. Built after the first paint: the garden trees, then their atlases, a pass a frame.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { HEIGHT, KINDS } from '../arboles/types'
import type { ParkData } from './data/types'
import type { Height } from './height'
import { BAND, type Impostors, TUNE, TUNE2, bakeImpostors, impostorMaterial, impostorQuad, withBand } from './impostors'
import type { TreeSet, TreeStyle } from './treeLevels'
import { type Placed, placeTrees } from './treePlace'

/** the band's near edge (m from the camera to a tree's foot) when nothing crowds it, and the least it's drawn back to */
const FULL_MAX = 60
const FULL_MIN = 28
/** the band's width (m) */
const WIDTH = 8
/** at most this many full trees */
const FULL_CAP = 24
/** how far past the band a tree is kept full, and inside it one keeps its impostor, against the camera moving between
 * judgements (m) */
const SLACK = 6
/** out of view, a tree this close is kept full anyway (a quick turn) */
const BEHIND = 6
/** full trees this close to the sun's target (in plan) cast shadows */
const CAST = 42
/** how fast the band's edge follows (m/s): in quickly, out slowly */
const IN_RATE = 25
const OUT_RATE = 6
/** the view the trees are culled to: this much wider than the camera's (degrees), so a quick turn shows no gap */
const WIDEN = 10

interface Full {
  meshes: THREE.InstancedMesh[]
  matrix: THREE.InstancedBufferAttribute
  color: THREE.InstancedBufferAttribute
  drawn: Int32Array
}

interface Rig {
  /** [kind][0 casting, 1 not] */
  full: Full[][]
  imp: { mesh: THREE.InstancedMesh; state: THREE.InstancedBufferAttribute }[]
  all: THREE.InstancedMesh[]
  placed: Placed
  /** each tree's slot among its kind's impostors */
  slot: Int32Array
  /** each tree's foot */
  foot: Float32Array
  dist: Float32Array
  isFull: Uint8Array
  /** the state each tree's impostor was last written with (0 hidden, 1 sharing, 2 whole) */
  state: Uint8Array
  /** where the band's edge is headed */
  edge: number
  /** dev: `only` 'full' draws every tree it can full (the band far out), 'impostors' none; `tree` ≥ 0 draws that tree
   * alone */
  debug: { only: 'full' | 'impostors' | null; tree: number }
}

function rig(set: TreeSet<Impostors>, park: ParkData, height: Height, coverage: boolean): Rig {
  const n = park.trees.length / 4
  const placed = placeTrees(park, height, set.kinds)
  const per = KINDS.map(() => 0)
  const slot = new Int32Array(n)
  for (let t = 0; t < n; t++) slot[t] = per[placed.kind[t]!]!++
  const full = set.kinds.map((kl, k) =>
    [0, 1].map((cast): Full => {
      const cap = Math.max(1, Math.min(per[k]!, FULL_CAP))
      const matrix = new THREE.InstancedBufferAttribute(new Float32Array(cap * 16), 16)
      matrix.setUsage(THREE.DynamicDrawUsage)
      const color = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3)
      color.setUsage(THREE.DynamicDrawUsage)
      const meshes = kl.levels[0].map((m) => {
        const im = new THREE.InstancedMesh(m.geometry, m.material, cap)
        im.instanceMatrix = matrix
        im.instanceColor = color
        im.count = 0
        im.visible = false
        im.frustumCulled = false
        im.castShadow = cast === 0
        return im
      })
      return { meshes, matrix, color, drawn: new Int32Array(0) }
    }),
  )
  const quad = impostorQuad()
  const imp = set.baked!.kinds.map((b, k) => {
    const count = Math.max(1, per[k]!)
    const matrix = new THREE.InstancedBufferAttribute(new Float32Array(count * 16), 16)
    const color = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3)
    const state = new THREE.InstancedBufferAttribute(new Float32Array(count).fill(2), 1)
    state.setUsage(THREE.DynamicDrawUsage)
    for (let t = 0; t < n; t++) {
      if (placed.kind[t] !== k) continue
      matrix.array.set(placed.mats.subarray(t * 16, t * 16 + 16), slot[t]! * 16)
      color.array.set(placed.tints.subarray(t * 3, t * 3 + 3), slot[t]! * 3)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', quad.attributes.position!)
    g.setAttribute('normal', quad.attributes.normal!)
    g.setIndex(quad.index)
    g.setAttribute('state', state)
    const mesh = new THREE.InstancedMesh(g, impostorMaterial(b, coverage), count)
    mesh.instanceMatrix = matrix
    mesh.instanceColor = color
    mesh.count = per[k]!
    mesh.visible = per[k]! > 0
    mesh.frustumCulled = false
    mesh.userData.impostor = true
    return { mesh, state }
  })
  const foot = new Float32Array(n * 3)
  for (let t = 0; t < n; t++) foot.set(placed.mats.subarray(t * 16 + 12, t * 16 + 15), t * 3)
  return {
    full,
    imp,
    all: [...full.flat().flatMap((f) => f.meshes), ...imp.map((i) => i.mesh)],
    placed,
    slot,
    foot,
    dist: new Float32Array(n),
    isFull: new Uint8Array(n),
    state: new Uint8Array(n).fill(2),
    edge: FULL_MAX,
    debug: { only: null, tree: -1 },
  }
}

/** the park's typical tree of each kind over the garden's (the median height over HEIGHT), and how many it has */
function scales(park: ParkData) {
  return KINDS.map((kind, k) => {
    const hs: number[] = []
    for (let t = 0; t < park.trees.length; t += 4) if (park.trees[t + 2] === k) hs.push(park.trees[t + 3]!)
    hs.sort((a, b) => a - b)
    return { scale: (hs[hs.length >> 1] ?? HEIGHT[kind]) / HEIGHT[kind], count: hs.length }
  })
}

export function ImpostorTrees({ park, height, style }: { park: ParkData; height: Height; style: TreeStyle }) {
  const gl = useThree((st) => st.gl)
  const camera = useThree((st) => st.camera)
  const scene = useThree((st) => st.scene)
  const [set, setSet] = useState<TreeSet<Impostors> | null>(null)
  useEffect(() => {
    let alive = true
    let built: TreeSet<Impostors> | null = null
    const s = scales(park)
    // after the first paint: two frames, then the chosen style's four kinds, one per task, then their atlases
    const raf = requestAnimationFrame(() =>
      requestAnimationFrame(
        () =>
          void import('./treeLevels')
            .then((m) =>
              m.buildTreeSet(style, HEIGHT, () => alive, {
                levels: false,
                wrap: withBand,
                bake: (trees) => bakeImpostors(gl, trees.map((t, k) => ({ ...t, ...s[k]! })), () => alive),
              }),
            )
            .then((st) => {
              if (!st) return
              if (!alive) return st.dispose()
              built = st
              setSet(st)
              if (import.meta.env.DEV) {
                const b = st.baked!
                console.info(
                  `park trees ${style} (impostors): built + baked in ${st.ms.join(' + ')} ms; atlases ${b.kinds.map((k) => `${k.kind} ${k.frame.join('×')} px`).join(', ')}, ${(b.bytes / 2 ** 20).toFixed(1)} MB, bake stalls ${b.stalls.join('/')} ms; full triangles ${st.kinds.map((k) => `${k.kind} ${k.triangles[0]}`).join(', ')}`,
                )
              }
            }),
      ),
    )
    return () => {
      alive = false
      cancelAnimationFrame(raf)
      built?.dispose()
      setSet(null)
    }
  }, [style, gl, park])
  const coverage = useMemo(() => !!gl.getContextAttributes()?.antialias, [gl])
  const r = useMemo(() => (set ? rig(set, park, height, coverage) : null), [set, park, height, coverage])
  useEffect(
    () => () => {
      r?.all.forEach((m) => m.dispose())
      r?.imp.forEach((i) => (i.mesh.geometry.dispose(), (i.mesh.material as THREE.Material).dispose()))
    },
    [r],
  )
  useEffect(() => {
    if (import.meta.env.DEV && r) Object.assign(window, { __trees: { set, rig: r, band: BAND, tune: TUNE, tune2: TUNE2 } })
  }, [set, r])
  const group = useRef<THREE.Group>(null)
  // every shader compiled up front, off the frame
  useEffect(() => {
    const g = group.current
    if (!r || !g) return
    let live = true
    r.all.forEach((m) => (m.visible = true))
    gl.compileAsync(g, camera, scene)
      .catch(() => {})
      .finally(() => live && r.all.forEach((m) => (m.visible = m.count > 0)))
    return () => void (live = false)
  }, [r, gl, camera, scene])
  const judge = useRef({ at: new THREE.Vector3(Infinity, 0, 0), dir: new THREE.Vector3(), since: 1, rig: null as Rig | null, sun: null as THREE.DirectionalLight | null, looked: 1 })
  const tmp = useMemo(
    () => ({
      wide: new THREE.PerspectiveCamera(),
      frustum: new THREE.Frustum(),
      m: new THREE.Matrix4(),
      dir: new THREE.Vector3(),
      sphere: new THREE.Sphere(),
      toSun: new THREE.Vector3(),
      cands: [] as { t: number; d: number }[],
      lists: KINDS.map(() => [[], []] as number[][]),
    }),
    [],
  )
  useFrame((_, dt) => {
    if (!r) return
    const j = judge.current
    j.since += dt
    j.looked += dt
    if (j.looked > 1) {
      j.looked = 0
      j.sun = null
      scene.traverse((o) => {
        if (!j.sun && o instanceof THREE.DirectionalLight && o.castShadow) j.sun = o
      })
    }
    camera.getWorldDirection(tmp.dir)
    const moved = j.at.distanceTo(camera.position) > 2 || j.dir.dot(tmp.dir) < Math.cos((4 * Math.PI) / 180)
    if (j.rig !== r || j.since >= 0.25 || (moved && j.since > 0.05)) {
      j.since = 0
      j.at.copy(camera.position)
      j.dir.copy(tmp.dir)
      j.rig = r
      if (judgeTrees(r, j.sun)) gl.shadowMap.needsUpdate = true
    }
    // the band's edge: in quickly (a grove ahead), out slowly
    const b = BAND.value
    const to = r.debug.only === 'full' ? 1e5 : r.edge
    b.x = to > 1e4 || b.x > 1e4 ? to : b.x + Math.max(-IN_RATE * dt, Math.min(OUT_RATE * dt, to - b.x))
    b.y = WIDTH
  })

  /** the full trees and every impostor's state; true if the casting trees changed */
  function judgeTrees(r: Rig, sun: THREE.DirectionalLight | null) {
    const cam = camera as THREE.PerspectiveCamera
    const w = tmp.wide
    w.fov = Math.min(170, (cam.fov ?? 45) + WIDEN)
    w.aspect = cam.aspect ?? 1
    w.near = 0.1
    w.far = cam.far ?? 4000
    w.updateProjectionMatrix()
    tmp.frustum.setFromProjectionMatrix(tmp.m.multiplyMatrices(w.projectionMatrix, camera.matrixWorldInverse))
    const { spheres, kind, n } = r.placed
    const { foot, dist, isFull, state, slot } = r
    const px = camera.position.x
    const py = camera.position.y
    const pz = camera.position.z
    const band = BAND.value.x
    const cands = tmp.cands
    cands.length = 0
    const only = r.debug.only
    const reachMax = (only === 'full' ? 1e5 : Math.max(FULL_MAX, band)) + WIDTH + SLACK
    // out of view, a tree still counts if it casts (near the sun's target) and its shadow falls into view: its middle's
    // shadow on the ground, found along the sun's direction
    const sx = sun ? sun.target.position.x : px
    const sz = sun ? sun.target.position.z : pz
    const toSun = tmp.toSun
    if (sun) toSun.subVectors(sun.position, sun.target.position).normalize()
    else toSun.set(0, 1, 0)
    for (let t = 0; t < n; t++) {
      const d = Math.hypot(foot[t * 3]! - px, foot[t * 3 + 1]! - py, foot[t * 3 + 2]! - pz)
      dist[t] = d
      if (only === 'impostors' || d >= reachMax || (r.debug.tree >= 0 && t !== r.debug.tree)) continue
      if (d > BEHIND) {
        tmp.sphere.center.set(spheres[t * 4]!, spheres[t * 4 + 1]!, spheres[t * 4 + 2]!)
        tmp.sphere.radius = spheres[t * 4 + 3]!
        if (!tmp.frustum.intersectsSphere(tmp.sphere)) {
          if (Math.hypot(foot[t * 3]! - sx, foot[t * 3 + 2]! - sz) >= CAST) continue
          const up = (spheres[t * 4 + 1]! - foot[t * 3 + 1]!) / Math.max(0.2, toSun.y)
          tmp.sphere.center.set(spheres[t * 4]! - toSun.x * up, foot[t * 3 + 1]!, spheres[t * 4 + 2]! - toSun.z * up)
          if (!tmp.frustum.intersectsSphere(tmp.sphere)) continue
        }
      }
      // the ones already full keep their place against newcomers by a few metres
      cands.push({ t, d: d - (isFull[t] ? SLACK / 2 : 0) })
    }
    cands.sort((a, b) => a.d - b.d)
    // the band's edge the cap allows
    r.edge = cands.length > FULL_CAP ? Math.min(FULL_MAX, Math.max(FULL_MIN, cands[FULL_CAP - 1]!.d - WIDTH - SLACK)) : FULL_MAX
    const reach = (only === 'full' ? 1e5 : Math.max(r.edge, band)) + WIDTH + SLACK
    isFull.fill(0)
    for (const l of tmp.lists) for (const x of l) x.length = 0
    let count = 0
    for (const { t } of cands) {
      if (count >= FULL_CAP || dist[t]! >= reach) break
      isFull[t] = 1
      count++
      const cast = Math.hypot(foot[t * 3]! - sx, foot[t * 3 + 2]! - sz) < CAST ? 0 : 1
      tmp.lists[kind[t]!]![cast]!.push(t)
    }
    // the impostors: hidden well inside the band, sharing it, or whole (not full: out past it, or over the cap)
    const touched = new Set<number>()
    for (let t = 0; t < n; t++) {
      const s = r.debug.tree >= 0 && t !== r.debug.tree ? 0 : isFull[t] ? (dist[t]! < band - SLACK ? 0 : 1) : 2
      if (s === state[t]) continue
      state[t] = s
      ;(r.imp[kind[t]!]!.state.array as Float32Array)[slot[t]!] = s
      touched.add(kind[t]!)
    }
    for (const k of touched) {
      const a = r.imp[k]!.state
      a.clearUpdateRanges()
      a.needsUpdate = true
    }
    let castChanged = false
    r.full.forEach((fs, k) =>
      fs.forEach((f, cast) => {
        const list = tmp.lists[k]![cast]!
        const was = f.drawn
        if (was.length === list.length && list.every((t, i) => was[i] === t)) return
        f.drawn = Int32Array.from(list)
        const ma = f.matrix.array as Float32Array
        const ca = f.color.array as Float32Array
        list.forEach((t, i) => {
          ma.set(r.placed.mats.subarray(t * 16, t * 16 + 16), i * 16)
          ca.set(r.placed.tints.subarray(t * 3, t * 3 + 3), i * 3)
        })
        for (const a of [f.matrix, f.color]) {
          a.clearUpdateRanges()
          a.addUpdateRange(0, list.length * a.itemSize)
          a.needsUpdate = true
        }
        for (const m of f.meshes) {
          m.count = list.length
          m.visible = list.length > 0
        }
        if (cast === 0) castChanged = true
      }),
    )
    return castChanged
  }

  if (!r) return null
  return (
    <group ref={group} userData={{ perf: 'trees' }}>
      {r.all.map((m) => (
        <primitive key={m.uuid} object={m} raycast={() => null} />
      ))}
    </group>
  )
}
