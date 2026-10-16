// PROTOTYPE — the park's trees, two ways: ?lod=impostors (the default) the full garden trees up close and impostors past
// them (impostorTrees.tsx), or ?lod=meshes, kept to compare, the four mesh levels below.
// The mesh levels: the garden's own trees (arboles/variants A, or C with ?trees=C), each park tree drawn at
// one of four levels made from them (treeLevels.ts): near (the garden tree itself, casting shadows) for the few nearest
// within ~32 m, mid (cut to ~10%) for the nearest 50 in view out to ~130 m, far (a paper skirt per clump) to ~300 m, haze
// (three small skirts) beyond — every tree in a chunk at the far chunk level is haze without its level being judged, and
// deep in the haze they thin out. Each is scaled to its height from the garden tree's, turned, squashed or stretched a
// little and tinted a little, so neighbours aren't clones. One InstancedMesh per kind, level and mesh, the meshes of a
// kind and level sharing one instance buffer; judged a few times a second (sooner when the camera turns or moves), with a
// few metres' hysteresis at each line, the trees outside a slightly widened view left out (except the near ones, whose
// shadows can fall into it), and only the buffers whose trees changed rewritten. A tree changing between near, mid and
// far dissolves from one to the other over FADE seconds (a screen-door fade, treeLevels.ts withFade) instead of popping.
// The trees are built after the first paint, the chosen style's module imported only then; until they're ready the park
// has none.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { HEIGHT, KINDS } from '../arboles/types'
import type { ParkData } from './data/types'
import type { Height } from './height'
import { ImpostorTrees } from './impostorTrees'
import type { Levels } from './levels'
import { catchNoche } from './night/material'
import type { KindLevels, TreeSet, TreeStyle } from './treeLevels'
import { placeTrees } from './treePlace'

/** the lines between the levels (m from the camera to the tree's middle), and how far past each a tree keeps its level */
const LINES = [32, 130, 300]
const HYST = [3, 6, 12]
/** at most this many trees drawn near (the nearest), the rest of those within the line drawn mid; and at most MID_MAX
 * mid (the nearest in view), the rest far — a dense grove would otherwise draw a hundred or more */
const NEAR_MAX = 6
const MID_MAX = 50
/** instance buffers per kind: room for those levels' trees and the ones fading out of them; far and haze never need
 * all of a kind's trees at once */
const CAP = [NEAR_MAX + 4, MID_MAX + 12, 3500, Infinity]
/** seconds a tree takes to dissolve from one level into the next */
const FADE = 0.4
/** the view the trees are culled to: this much wider than the camera's (degrees), so a quick turn shows no gap */
const WIDEN = 10
/** past this distance (deep in the haze) the trees thin out, down to THIN_KEEP of them by THIN_TO */
const THIN_FROM = 450
const THIN_TO = 1100
const THIN_KEEP = 0.45
const NONE = 255

interface Buffer {
  meshes: THREE.InstancedMesh[]
  matrix: THREE.InstancedBufferAttribute
  color: THREE.InstancedBufferAttribute
  fade: THREE.InstancedBufferAttribute
  /** the trees drawn in it, in order */
  drawn: Int32Array
}

interface Rig {
  /** [kind][level] */
  buffers: Buffer[][]
  all: THREE.InstancedMesh[]
  mats: Float32Array
  tints: Float32Array
  /** bounding sphere per tree, xyz and radius */
  spheres: Float32Array
  keys: string[]
  kind: Uint8Array
  /** the level each tree was judged at (for the hysteresis) */
  level: Uint8Array
  /** the level each tree is drawn at, NONE when it isn't (out of view, thinned) */
  shown: Uint8Array
  /** a tree mid-swap: the level it's leaving and when it started */
  leaving: Uint8Array
  since: Float32Array
  swapping: Set<number>
  /** each tree's slot in each level's buffer (level · n + tree), −1 when it has none */
  slot: Int32Array
  /** each tree's lot, for thinning the far haze */
  lot: Float32Array
  /** dev: `only` ≥ 0 draws that one tree alone, at `level` (0–3) */
  debug: { only: number; level: number }
}

function rig(set: TreeSet, park: ParkData, height: Height): Rig {
  const n = park.trees.length / 4
  const per = KINDS.map((_, k) => {
    let c = 0
    for (let t = 0; t < n; t++) if (park.trees[t * 4 + 2] === k) c++
    return c
  })
  const buffers = set.kinds.map((kl, k) =>
    kl.levels.map((ms, l): Buffer => {
      const cap = Math.max(1, Math.min(per[k]!, CAP[l]!))
      const matrix = new THREE.InstancedBufferAttribute(new Float32Array(cap * 16), 16)
      matrix.setUsage(THREE.DynamicDrawUsage)
      // eager, not lazy on the first setColorAt, and one per buffer (never shared across levels)
      const color = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3)
      color.setUsage(THREE.DynamicDrawUsage)
      const fade = new THREE.InstancedBufferAttribute(new Float32Array(cap).fill(1), 1)
      fade.setUsage(THREE.DynamicDrawUsage)
      const meshes = ms.map((m) => {
        m.geometry.setAttribute('fade', fade)
        const im = new THREE.InstancedMesh(m.geometry, m.material, cap)
        im.instanceMatrix = matrix
        im.instanceColor = color
        im.count = 0
        im.visible = false
        im.frustumCulled = false
        im.castShadow = l === 0
        return im
      })
      return { meshes, matrix, color, fade, drawn: new Int32Array(0) }
    }),
  )
  const { mats, tints, spheres, keys, kind, lot } = placeTrees(park, height, set.kinds)
  return {
    buffers,
    all: buffers.flat().flatMap((b) => b.meshes),
    mats,
    tints,
    spheres,
    keys,
    kind,
    level: new Uint8Array(n).fill(NONE),
    shown: new Uint8Array(n).fill(NONE),
    leaving: new Uint8Array(n).fill(NONE),
    since: new Float32Array(n),
    swapping: new Set(),
    slot: new Int32Array(n * 4).fill(-1),
    lot,
    debug: { only: -1, level: 0 },
  }
}

/** the level for a distance; `prev` keeps its level for its line's hysteresis past either side */
function levelFor(d: number, prev: number) {
  const l = d < LINES[0]! ? 0 : d < LINES[1]! ? 1 : d < LINES[2]! ? 2 : 3
  if (prev === NONE || prev === l) return l
  if (prev < l && d < LINES[prev]! + HYST[prev]!) return prev
  if (prev > l && d > LINES[l]! - HYST[l]!) return prev
  return l
}

export type TreeLod = 'impostors' | 'meshes'

/** ?lod=impostors (the default): the full trees and impostors (impostorTrees.tsx); ?lod=meshes: the four mesh levels
 * (which don't hand out their kinds, so ?lod=meshes shows no string-light bulbs) */
export function Trees({
  park,
  levels,
  height,
  style,
  lod = 'impostors',
  onCasters,
  onKinds,
}: {
  park: ParkData
  levels: Levels
  height: Height
  style: TreeStyle
  lod?: TreeLod
  /** the trees casting real shadows (their indices), whenever they change: the ground's painted shadows give way to
   * theirs (groundMap.ts setCasters) */
  onCasters?: (trees: number[]) => void
  /** the built full trees, once (impostors only): the string lights' bulbs are sampled on them */
  onKinds?: (kinds: KindLevels[]) => void
}) {
  return lod === 'meshes' ? (
    <MeshTrees park={park} levels={levels} height={height} style={style} onCasters={onCasters} />
  ) : (
    <ImpostorTrees park={park} height={height} style={style} onCasters={onCasters} onKinds={onKinds} />
  )
}

function MeshTrees({ park, levels, height, style, onCasters }: { park: ParkData; levels: Levels; height: Height; style: TreeStyle; onCasters?: (trees: number[]) => void }) {
  const casters = useRef(onCasters)
  casters.current = onCasters
  const [set, setSet] = useState<TreeSet | null>(null)
  useEffect(() => {
    let alive = true
    let built: TreeSet | null = null
    // after the first paint: two frames, then the chosen style's module and its four kinds, one per task
    const raf = requestAnimationFrame(() =>
      requestAnimationFrame(
        () =>
          void import('./treeLevels')
            .then((m) => m.buildTreeSet(style, HEIGHT, () => alive))
            .then((s) => {
              if (!s) return
              if (!alive) return s.dispose()
              built = s
              setSet(s)
              if (import.meta.env.DEV)
                console.info(`park trees ${style}: built in ${s.ms.join(' + ')} ms; triangles per tree near/mid/far/haze`, s.kinds.map((k) => `${k.kind} ${k.triangles.join('/')}`).join(', '))
            }),
      ),
    )
    return () => {
      alive = false
      cancelAnimationFrame(raf)
      built?.dispose()
      setSet(null)
    }
  }, [style])
  const r = useMemo(() => (set ? rig(set, park, height) : null), [set, park, height])
  useEffect(() => () => r?.all.forEach((m) => m.dispose()), [r])
  useEffect(() => {
    if (import.meta.env.DEV && r) Object.assign(window, { __trees: { set, rig: r } })
  }, [set, r])
  const gl = useThree((st) => st.gl)
  const camera = useThree((st) => st.camera)
  const scene = useThree((st) => st.scene)
  const group = useRef<THREE.Group>(null)
  // every level's shaders compiled up front, off the frame, rather than on the first frame a level shows (a hitch)
  useEffect(() => {
    const g = group.current
    if (!r || !g) return
    let live = true
    r.all.forEach((m) => (m.visible = true))
    catchNoche(g, scene)
    gl.compileAsync(g, camera, scene)
      .catch(() => {})
      .finally(() => live && r.all.forEach((m) => (m.visible = m.count > 0)))
    return () => void (live = false)
  }, [r, gl, camera, scene])
  const judge = useRef({ at: new THREE.Vector3(Infinity, 0, 0), dir: new THREE.Vector3(), since: 1, version: -1, rig: null as Rig | null, clock: 0 })
  const tmp = useMemo(
    () => ({
      wide: new THREE.PerspectiveCamera(),
      frustum: new THREE.Frustum(),
      m: new THREE.Matrix4(),
      dir: new THREE.Vector3(),
      sphere: new THREE.Sphere(),
      near: [] as { t: number; d: number }[],
      mid: [] as { t: number; d: number }[],
      lists: KINDS.map(() => [0, 1, 2, 3].map(() => [] as number[])),
      shown: new Uint8Array(0),
    }),
    [],
  )
  useFrame((_, dt) => {
    if (!r) return
    const j = judge.current
    j.since += dt
    j.clock += dt
    camera.getWorldDirection(tmp.dir)
    const moved = j.at.distanceTo(camera.position) > 2 || j.dir.dot(tmp.dir) < Math.cos((4 * Math.PI) / 180)
    const fresh = j.rig !== r || j.version !== levels.version
    if (fresh || j.since >= 0.25 || (moved && j.since > 0.05)) {
      j.since = 0
      j.at.copy(camera.position)
      j.dir.copy(tmp.dir)
      j.version = levels.version
      j.rig = r
      if (judgeTrees(r, j.clock)) {
        gl.shadowMap.needsUpdate = true
        // the near trees (all of them casting)
        casters.current?.(r.buffers.flatMap((kl) => Array.from(kl[0]!.drawn)))
      }
    }
    if (r.swapping.size) fadeTrees(r, j)
  })

  /** every tree's level, the lists per kind and level, and the buffers that changed; true if the near trees changed */
  function judgeTrees(r: Rig, now: number) {
    // the view, widened
    const cam = camera as THREE.PerspectiveCamera
    const w = tmp.wide
    w.fov = Math.min(170, (cam.fov ?? 45) + WIDEN)
    w.aspect = cam.aspect ?? 1
    w.near = 0.1
    w.far = cam.far ?? 4000
    w.updateProjectionMatrix()
    tmp.frustum.setFromProjectionMatrix(tmp.m.multiplyMatrices(w.projectionMatrix, camera.matrixWorldInverse))
    const { spheres, level, kind, keys } = r
    const n = level.length
    const px = camera.position.x
    const py = camera.position.y
    const pz = camera.position.z
    tmp.near.length = 0
    tmp.mid.length = 0
    for (const ls of tmp.lists) for (const l of ls) l.length = 0
    const seen = (t: number) => {
      tmp.sphere.center.set(spheres[t * 4]!, spheres[t * 4 + 1]!, spheres[t * 4 + 2]!)
      tmp.sphere.radius = spheres[t * 4 + 3]!
      return tmp.frustum.intersectsSphere(tmp.sphere)
    }
    const dist = (t: number) => Math.hypot(spheres[t * 4]! - px, spheres[t * 4 + 1]! - py, spheres[t * 4 + 2]! - pz)
    for (let t = 0; t < n; t++) {
      if (r.debug.only >= 0) {
        if (t === r.debug.only) tmp.lists[kind[t]!]![r.debug.level]!.push(t)
        continue
      }
      const key = keys[t]!
      const chunk = key === '0,0' ? 0 : (levels.of.get(key) ?? 2)
      let l: number
      if (chunk === 2) {
        l = 3
        level[t] = 3
        // deep in the haze, fewer: a tree's lot against how far it is
        const d = dist(t)
        if (d > THIN_FROM && r.lot[t]! > 1 - (1 - THIN_KEEP) * Math.min(1, (d - THIN_FROM) / (THIN_TO - THIN_FROM))) continue
      } else {
        const d = dist(t)
        l = levelFor(d, level[t]!)
        level[t] = l
        // the ones already near (or mid) keep their place against newcomers by a few metres
        if (l === 0) {
          tmp.near.push({ t, d: d - (r.shown[t] === 0 ? HYST[0]! : 0) })
          continue
        }
        if (l === 1) {
          if (seen(t)) tmp.mid.push({ t, d: d - (r.shown[t] === 1 ? HYST[1]! : 0) })
          continue
        }
      }
      if (seen(t)) tmp.lists[kind[t]!]![l]!.push(t)
    }
    tmp.near.sort((a, b) => a.d - b.d)
    tmp.near.forEach(({ t, d }, i) => {
      if (i < NEAR_MAX) tmp.lists[kind[t]!]![0]!.push(t)
      else {
        level[t] = 1
        if (seen(t)) tmp.mid.push({ t, d })
      }
    })
    tmp.mid.sort((a, b) => a.d - b.d)
    tmp.mid.forEach(({ t }, i) => tmp.lists[kind[t]!]![i < MID_MAX ? 1 : 2]!.push(t))
    // what each tree is drawn at now; a tree that was drawn at another of near, mid and far starts dissolving from it
    if (tmp.shown.length !== n) tmp.shown = new Uint8Array(n)
    const shown = tmp.shown.fill(NONE)
    tmp.lists.forEach((ls) => ls.forEach((list, l) => list.forEach((t) => (shown[t] = l))))
    for (let t = 0; t < n; t++) {
      const was = r.shown[t]!
      const is = shown[t]!
      if (is !== was) {
        if (was !== NONE && is !== NONE && was < 3 && is < 3 && r.debug.only < 0) {
          r.leaving[t] = was
          r.since[t] = now
          r.swapping.add(t)
        } else if (r.swapping.has(t)) {
          r.swapping.delete(t)
          r.leaving[t] = NONE
        }
      }
      r.shown[t] = is
    }
    // the ones still dissolving are drawn at the level they're leaving too
    for (const t of r.swapping) {
      if (r.shown[t] === NONE || now - r.since[t]! >= FADE) {
        r.swapping.delete(t)
        r.leaving[t] = NONE
      } else tmp.lists[kind[t]!]![r.leaving[t]!]!.push(t)
    }
    let nearChanged = false
    r.buffers.forEach((bs, k) =>
      bs.forEach((b, l) => {
        const list = tmp.lists[k]![l]!
        // a full buffer: the rest go a level further out
        const cap = b.matrix.count
        if (list.length > cap) {
          if (l < 3) tmp.lists[k]![l + 1]!.push(...list.slice(cap))
          list.length = cap
        }
        const was = b.drawn
        if (was.length === list.length && list.every((t, i) => was[i] === t)) return
        b.drawn = Int32Array.from(list)
        const ma = b.matrix.array as Float32Array
        const ca = b.color.array as Float32Array
        const fa = b.fade.array as Float32Array
        list.forEach((t, i) => {
          ma.set(r.mats.subarray(t * 16, t * 16 + 16), i * 16)
          ca.set(r.tints.subarray(t * 3, t * 3 + 3), i * 3)
          fa[i] = 1
          r.slot[l * n + t] = i
        })
        for (const a of [b.matrix, b.color, b.fade]) {
          a.clearUpdateRanges()
          a.addUpdateRange(0, list.length * a.itemSize)
          a.needsUpdate = true
        }
        for (const m of b.meshes) {
          m.count = list.length
          m.visible = list.length > 0
        }
        if (l === 0) nearChanged = true
      }),
    )
    return nearChanged
  }

  /** the dissolving trees' fades, each frame: coming in at the level they're shown at, going out of the one they left */
  function fadeTrees(r: Rig, j: { clock: number; since: number }) {
    const n = r.level.length
    const touched = new Set<THREE.InstancedBufferAttribute>()
    let done = false
    for (const t of r.swapping) {
      const p = Math.min(1, (j.clock - r.since[t]!) / FADE)
      if (p >= 1) done = true
      const put = (l: number, v: number) => {
        const b = r.buffers[r.kind[t]!]![l]!
        const i = r.slot[l * n + t]!
        if (i < 0 || b.drawn[i] !== t) return
        ;(b.fade.array as Float32Array)[i] = v
        touched.add(b.fade)
      }
      put(r.shown[t]!, p >= 1 ? 1 : p)
      put(r.leaving[t]!, p >= 1 ? 3 : 2 + p)
    }
    for (const a of touched) {
      a.clearUpdateRanges()
      a.needsUpdate = true
    }
    // one finished: judge again now, so it leaves the level it left
    if (done) j.since = 1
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
