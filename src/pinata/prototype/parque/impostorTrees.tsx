// PROTOTYPE — the park's trees as the garden's own trees up close and impostors (impostors.ts) everywhere else: the
// full tree (arboles/variants A, or C with ?trees=C) for the nearest ones in view, within FULL_MAX m of the camera (at
// most FULL_CAP of them, the nearest), and past them one camera-facing card per tree showing the tree from the camera's
// angle, lit as the paper is, out to the fog. Each tree is one or the other: it comes in full inside FULL_MAX and goes
// back to its impostor past FULL_MAX + HYST (and against the cap, the full ones keep their place by HYST too), and when
// it changes it cross-fades from one to the other over FADE s (impostors.ts withSwap: alpha-to-coverage on a
// multisampled canvas, complementary screen doors without), then stands solid, so no tree sits half-drawn. A tree
// changing out of the camera's view (a quick turn) changes at once.
// The full trees are judged a few times a second (sooner when the camera turns or moves): the nearest in a slightly
// widened view (and those out of it whose shadows fall into it). They cast no shadow themselves: every tree standing in
// the sun's shadow patch casts its real shadow through a shadow-only copy (SHADOW_LAYER, seen in the shadow pass only),
// whatever it's drawn as, so a tree's shadow doesn't swap between real and painted as the camera turns or walks; the
// casting set changes only when the patch moves (the sun steps on with the gardener), and the shadow map is redrawn then.
// The impostors are all drawn, one instanced quad per tree (their matrices written once), each with its share of a swap
// (`fade`: hidden while its tree is full). Built after the first paint: the garden trees, then their atlases, a pass a
// frame.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { HEIGHT, KINDS } from '../arboles/types'
import type { ParkData } from './data/types'
import type { Height } from './height'
import { type Impostors, bakeImpostors, impostorMaterial, impostorQuad, withSwap } from './impostors'
import { catchNoche } from './night/material'
import type { KindLevels, TreeSet, TreeStyle } from './treeLevels'
import { nearShare, withNear } from './treeNear'
import { type Placed, girthOf, placeTrees } from './treePlace'

/** a tree comes in full inside this (m from the camera to its foot) and goes back to its impostor past FULL_MAX + HYST;
 * against the cap the full ones keep their place by HYST too */
const FULL_MAX = 60
const HYST = 6
/** at most this many full trees (the nearest), besides those fading out */
const FULL_CAP = 24
/** room in each full buffer for the ones fading out */
const ROOM = 12
/** seconds a swap takes */
const FADE = 0.3
/** out of view, a tree this close is kept full anyway (a quick turn) */
const BEHIND = 6
/** the layer the trees' shadow-only copies are on: seen in the shadow pass, not in the view */
export const SHADOW_LAYER = 12
/** at most this many trees cast real shadows (the nearest the sun's target, in its shadow patch) */
const SHADOW_CAP = 96
/** the view the trees are culled to: this much wider than the camera's (degrees), so a quick turn shows no gap */
const WIDEN = 10

interface Full {
  meshes: THREE.InstancedMesh[]
  matrix: THREE.InstancedBufferAttribute
  color: THREE.InstancedBufferAttribute
  fade: THREE.InstancedBufferAttribute
  drawn: Int32Array
}

/** a kind's shadow-only copies: the trees in the sun's shadow patch */
interface Shadow {
  meshes: THREE.InstancedMesh[]
  matrix: THREE.InstancedBufferAttribute
  drawn: Int32Array
}

interface Rig {
  /** per kind */
  full: Full[]
  shadow: Shadow[]
  /** the trees casting real shadows (all kinds) */
  casting: number[]
  imp: { mesh: THREE.InstancedMesh; fade: THREE.InstancedBufferAttribute }[]
  all: THREE.InstancedMesh[]
  /** the wrapper geometries the full buffers draw (each its own `fade`, the attributes shared), and the impostors' quad */
  geometries: THREE.BufferGeometry[]
  quad: THREE.BufferGeometry
  placed: Placed
  /** each tree's slot among its kind's impostors */
  slot: Int32Array
  /** each tree's foot */
  foot: Float32Array
  dist: Float32Array
  /** each tree's side: full (1) or impostor (0) */
  isFull: Uint8Array
  /** the trees mid-swap, and when each started */
  swapping: Set<number>
  since: Float32Array
  /** each full tree's slot in its kind's buffer (−1: not in it) */
  fslot: Int32Array
  /** the value each impostor's `fade` was last written with */
  impFade: Float32Array
  /** each tree's share for the camera (treeNear.ts): 1 whole, less as the camera comes into it */
  near: Float32Array
  /** dev: `only` 'full' draws every tree it can full (no distance limit), 'impostors' none; `tree` ≥ 0 draws that tree
   * alone; `pin` holds a tree full or impostor; `freeze` (0–1) holds every swap at that point */
  debug: { only: 'full' | 'impostors' | null; tree: number; pin: { tree: number; full: boolean } | null; freeze: number | null }
}

/** a geometry drawing another's attributes (shared), with its own `fade` */
function withFade(src: THREE.BufferGeometry, fade: THREE.InstancedBufferAttribute) {
  const g = new THREE.BufferGeometry()
  for (const [name, a] of Object.entries(src.attributes)) g.setAttribute(name, a)
  g.setIndex(src.index)
  for (const gr of src.groups) g.addGroup(gr.start, gr.count, gr.materialIndex)
  g.setAttribute('fade', fade)
  return g
}

function rig(set: TreeSet<Impostors>, park: ParkData, height: Height, coverage: boolean): Rig {
  const n = park.trees.length / 4
  const placed = placeTrees(park, height, set.kinds)
  const per = KINDS.map(() => 0)
  const slot = new Int32Array(n)
  for (let t = 0; t < n; t++) slot[t] = per[placed.kind[t]!]!++
  const geometries: THREE.BufferGeometry[] = []
  const full = set.kinds.map((kl, k): Full => {
    const cap = Math.max(1, Math.min(per[k]!, FULL_CAP + ROOM))
    const matrix = new THREE.InstancedBufferAttribute(new Float32Array(cap * 16), 16)
    matrix.setUsage(THREE.DynamicDrawUsage)
    const color = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3)
    color.setUsage(THREE.DynamicDrawUsage)
    const fade = new THREE.InstancedBufferAttribute(new Float32Array(cap).fill(1), 1)
    fade.setUsage(THREE.DynamicDrawUsage)
    const meshes = kl.levels[0].map((m) => {
      const g = withFade(m.geometry, fade)
      geometries.push(g)
      const im = new THREE.InstancedMesh(g, withSwap(m.material, coverage), cap)
      im.instanceMatrix = matrix
      im.instanceColor = color
      im.count = 0
      im.visible = false
      im.frustumCulled = false
      return im
    })
    return { meshes, matrix, color, fade, drawn: new Int32Array(0) }
  })
  // the shadow-only copies: the garden tree's own geometry and material, on SHADOW_LAYER
  const shadow = set.kinds.map((kl, k): Shadow => {
    const cap = Math.max(1, Math.min(per[k]!, SHADOW_CAP))
    const matrix = new THREE.InstancedBufferAttribute(new Float32Array(cap * 16), 16)
    matrix.setUsage(THREE.DynamicDrawUsage)
    const meshes = kl.levels[0].map((m) => {
      const im = new THREE.InstancedMesh(m.geometry, m.material, cap)
      im.instanceMatrix = matrix
      im.count = 0
      im.visible = false
      im.frustumCulled = false
      im.castShadow = true
      im.layers.set(SHADOW_LAYER)
      return im
    })
    return { meshes, matrix, drawn: new Int32Array(0) }
  })
  const quad = impostorQuad()
  const imp = set.baked!.kinds.map((b, k) => {
    const count = Math.max(1, per[k]!)
    const matrix = new THREE.InstancedBufferAttribute(new Float32Array(count * 16), 16)
    const color = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3)
    const fade = new THREE.InstancedBufferAttribute(new Float32Array(count).fill(1), 1)
    fade.setUsage(THREE.DynamicDrawUsage)
    for (let t = 0; t < n; t++) {
      if (placed.kind[t] !== k) continue
      matrix.array.set(placed.mats.subarray(t * 16, t * 16 + 16), slot[t]! * 16)
      color.array.set(placed.tints.subarray(t * 3, t * 3 + 3), slot[t]! * 3)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', quad.attributes.position!)
    g.setAttribute('normal', quad.attributes.normal!)
    g.setIndex(quad.index)
    g.setAttribute('fade', fade)
    const mesh = new THREE.InstancedMesh(g, impostorMaterial(b, coverage), count)
    mesh.instanceMatrix = matrix
    mesh.instanceColor = color
    mesh.count = per[k]!
    mesh.visible = per[k]! > 0
    mesh.frustumCulled = false
    mesh.userData.impostor = true
    return { mesh, fade }
  })
  const foot = new Float32Array(n * 3)
  for (let t = 0; t < n; t++) foot.set(placed.mats.subarray(t * 16 + 12, t * 16 + 15), t * 3)
  return {
    full,
    shadow,
    casting: [],
    imp,
    all: [...full.flatMap((f) => f.meshes), ...shadow.flatMap((f) => f.meshes), ...imp.map((i) => i.mesh)],
    geometries,
    quad,
    placed,
    slot,
    foot,
    dist: new Float32Array(n),
    isFull: new Uint8Array(n),
    swapping: new Set(),
    since: new Float32Array(n),
      fslot: new Int32Array(n).fill(-1),
    impFade: new Float32Array(n).fill(1),
    near: new Float32Array(n).fill(1),
    debug: { only: null, tree: -1, pin: null, freeze: null },
  }
}

/** the park's typical tree of each kind over the garden's (the median height over HEIGHT, and its girth), and how many
 * it has */
function scales(park: ParkData) {
  return KINDS.map((kind, k) => {
    const hs: number[] = []
    for (let t = 0; t < park.trees.length; t += 4) if (park.trees[t + 2] === k) hs.push(park.trees[t + 3]!)
    hs.sort((a, b) => a - b)
    const scale = (hs[hs.length >> 1] ?? HEIGHT[kind]) / HEIGHT[kind]
    return { scale, girth: girthOf(kind, scale), count: hs.length }
  })
}

export function ImpostorTrees({ park, height, style, onCasters, onKinds }: { park: ParkData; height: Height; style: TreeStyle; onCasters?: (trees: number[]) => void; onKinds?: (kinds: KindLevels[]) => void }) {
  // (the trees casting real shadows, to the ground's painted shadows: groundMap.ts setCasters)
  const casters = useRef(onCasters)
  casters.current = onCasters
  // (the built full trees, for the string lights' bulbs: night/StringBulbs.tsx)
  const kindsRef = useRef(onKinds)
  kindsRef.current = onKinds
  const gl = useThree((st) => st.gl)
  const camera = useThree((st) => st.camera)
  const scene = useThree((st) => st.scene)
  const coverage = useMemo(() => !!gl.getContextAttributes()?.antialias, [gl])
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
                // the materials as they are: the swap's patch goes on with the buffers (rig), which know the canvas
                wrap: (m) => m,
                bake: (trees) => bakeImpostors(gl, trees.map((t, k) => ({ ...t, ...s[k]! })), () => alive),
              }),
            )
            .then((st) => {
              if (!st) return
              if (!alive) return st.dispose()
              built = st
              setSet(st)
              kindsRef.current?.(st.kinds)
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
  const r = useMemo(() => (set ? rig(set, park, height, coverage) : null), [set, park, height, coverage])
  useEffect(
    () => () => {
      if (!r) return
      r.all.forEach((m) => m.dispose())
      r.imp.forEach((i) => (i.mesh.material as THREE.Material).dispose())
      // the wrappers (the full trees' and the impostors'): only their own `fade`; the attributes they share (the
      // trees' own, disposed with the set, and the one quad) are let go first, so their buffers stay for the others
      for (const g of [...r.geometries, ...r.imp.map((i) => i.mesh.geometry)]) {
        for (const name of Object.keys(g.attributes)) if (name !== 'fade') g.deleteAttribute(name)
        g.setIndex(null)
        g.dispose()
      }
      r.quad.dispose()
    },
    [r],
  )
  useEffect(() => {
    if (import.meta.env.DEV && r) Object.assign(window, { __trees: { set, rig: r } })
  }, [set, r])
  // the shadow-only copies drawn into the shadow map: three's shadow pass tests a caster's layers against the view's
  // camera (not the light's), so the view's camera sees SHADOW_LAYER during that pass only, after the frame's draw list
  // was made without it
  useEffect(() => {
    const sm = gl.shadowMap
    const render = sm.render
    sm.render = (lights, sc, cam) => {
      const had = cam.layers.isEnabled(SHADOW_LAYER)
      cam.layers.enable(SHADOW_LAYER)
      try {
        render.call(sm, lights, sc, cam)
      } finally {
        if (!had) cam.layers.disable(SHADOW_LAYER)
      }
    }
    return () => void (sm.render = render)
  }, [gl])
  const group = useRef<THREE.Group>(null)
  // every shader compiled up front, off the frame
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
  const judge = useRef({ at: new THREE.Vector3(Infinity, 0, 0), dir: new THREE.Vector3(), since: 1, rig: null as Rig | null, sun: null as THREE.DirectionalLight | null, looked: 1, clock: 0 })
  /** the sun's patch the casting trees were picked for */
  const cast = useRef({ rig: null as Rig | null, target: new THREE.Vector3(Infinity, 0, 0), toSun: new THREE.Vector3(), half: 0, tree: -1 })
  const tmp = useMemo(
    () => ({
      wide: new THREE.PerspectiveCamera(),
      frustum: new THREE.Frustum(),
      view: new THREE.Frustum(),
      m: new THREE.Matrix4(),
      dir: new THREE.Vector3(),
      sphere: new THREE.Sphere(),
      toSun: new THREE.Vector3(),
      ax: new THREE.Vector3(),
      ay: new THREE.Vector3(),
      cands: [] as { t: number; d: number }[],
      want: new Uint8Array(0),
      shown: [] as number[],
      lists: KINDS.map(() => [] as number[]),
      touched: new Set<THREE.InstancedBufferAttribute>(),
      done: [] as number[],
    }),
    [],
  )
  useFrame((_, dt) => {
    if (!r) return
    const j = judge.current
    j.since += dt
    j.looked += dt
    j.clock += dt
    if (j.looked > 1) {
      j.looked = 0
      j.sun = null
      scene.traverse((o) => {
        if (!j.sun && o instanceof THREE.DirectionalLight && o.castShadow) j.sun = o
      })
    }
    if (castTrees(r, j.sun)) {
      // the casting trees changed: the shadow map wants redrawing, and the ground's painted shadows the new list
      gl.shadowMap.needsUpdate = true
      casters.current?.(r.casting)
    }
    camera.getWorldDirection(tmp.dir)
    const moved = j.at.distanceTo(camera.position) > 2 || j.dir.dot(tmp.dir) < Math.cos((4 * Math.PI) / 180)
    if (j.rig !== r || j.since >= 0.25 || (moved && j.since > 0.05)) {
      const first = j.rig !== r
      j.since = 0
      j.at.copy(camera.position)
      j.dir.copy(tmp.dir)
      j.rig = r
      judgeTrees(r, j.clock, first)
    }
    if (r.swapping.size && fadeTrees(r, j.clock)) drawTrees(r, j.clock)
    nearTrees(r, j.clock)
  })

  /** each frame: the full trees the camera is in or close to thin out (treeNear.ts), so it never looks out from inside a
   *  crown */
  function nearTrees(r: Rig, now: number) {
    const { spheres } = r.placed
    const { x: px, y: py, z: pz } = camera.position
    const touched = tmp.touched
    touched.clear()
    for (const f of r.full) {
      const fa = f.fade.array as Float32Array
      for (let i = 0; i < f.drawn.length; i++) {
        const t = f.drawn[i]!
        const d = Math.hypot(spheres[t * 4]! - px, spheres[t * 4 + 1]! - py, spheres[t * 4 + 2]! - pz)
        const near = nearShare(d, spheres[t * 4 + 3]!)
        if (near === r.near[t]) continue
        r.near[t] = near
        fa[i] = withNear(r.swapping.has(t) ? (r.isFull[t] ? 0 : 2) + progress(r, t, now) : 1, near)
        touched.add(f.fade)
      }
    }
    for (const a of touched) {
      a.clearUpdateRanges()
      a.needsUpdate = true
    }
  }

  /** the trees casting real shadows, when the sun's patch has moved (it steps on with the gardener) or turned: every tree
   * whose crown is in the patch (in the light's frame, as the shadow map is drawn), the nearest its target first, at most
   * SHADOW_CAP; true if they changed */
  function castTrees(r: Rig, sun: THREE.DirectionalLight | null) {
    const c = cast.current
    const toSun = tmp.toSun
    if (sun) toSun.subVectors(sun.position, sun.target.position).normalize()
    const sc = sun?.shadow.camera
    const half = sc ? (sc.right - sc.left) / 2 : 0
    const tree = r.debug.tree
    if (c.rig === r && c.tree === tree && c.half === half && (!sun || (c.target.equals(sun.target.position) && c.toSun.dot(toSun) > Math.cos((0.5 * Math.PI) / 180)))) return false
    c.rig = r
    c.tree = tree
    c.half = half
    if (sun) {
      c.target.copy(sun.target.position)
      c.toSun.copy(toSun)
    }
    const { spheres, n, kind } = r.placed
    const cands = tmp.cands
    cands.length = 0
    if (sun) {
      // the shadow camera's axes across the light (three's lookAt, up +y), so the patch is a square in them
      const ax = tmp.ax.crossVectors(THREE.Object3D.DEFAULT_UP, toSun).normalize()
      const ay = tmp.ay.crossVectors(toSun, ax)
      const { x: tx, y: ty, z: tz } = sun.target.position
      for (let t = 0; t < n; t++) {
        if (tree >= 0 && t !== tree) continue
        const dx = spheres[t * 4]! - tx
        const dy = spheres[t * 4 + 1]! - ty
        const dz = spheres[t * 4 + 2]! - tz
        const rad = spheres[t * 4 + 3]!
        if (Math.abs(dx * ax.x + dy * ax.y + dz * ax.z) > half + rad || Math.abs(dx * ay.x + dy * ay.y + dz * ay.z) > half + rad) continue
        cands.push({ t, d: Math.hypot(dx, dz) })
      }
    }
    cands.sort((a, b) => a.d - b.d)
    if (cands.length > SHADOW_CAP) cands.length = SHADOW_CAP
    const lists = tmp.lists
    for (const l of lists) l.length = 0
    for (const { t } of cands) lists[kind[t]!]!.push(t)
    let changed = false
    r.shadow.forEach((f, k) => {
      const list = lists[k]!
      if (list.length > f.matrix.count) list.length = f.matrix.count
      const was = f.drawn
      if (was.length === list.length && list.every((t, i) => was[i] === t)) return
      changed = true
      f.drawn = Int32Array.from(list)
      const ma = f.matrix.array as Float32Array
      list.forEach((t, i) => ma.set(r.placed.mats.subarray(t * 16, t * 16 + 16), i * 16))
      f.matrix.clearUpdateRanges()
      f.matrix.addUpdateRange(0, list.length * 16)
      f.matrix.needsUpdate = true
      for (const m of f.meshes) {
        m.count = list.length
        m.visible = list.length > 0
      }
    })
    if (changed) r.casting = r.shadow.flatMap((f) => Array.from(f.drawn))
    return changed
  }

  /** how far a tree's swap has gone (0–1) */
  const progress = (r: Rig, t: number, now: number) => r.debug.freeze ?? Math.min(1, (now - r.since[t]!) / FADE)

  /** which trees are full, and the swaps that starts; then drawTrees */
  function judgeTrees(r: Rig, now: number, first: boolean) {
    const cam = camera as THREE.PerspectiveCamera
    const w = tmp.wide
    w.fov = Math.min(170, (cam.fov ?? 45) + WIDEN)
    w.aspect = cam.aspect ?? 1
    w.near = 0.1
    w.far = cam.far ?? 4000
    w.updateProjectionMatrix()
    tmp.frustum.setFromProjectionMatrix(tmp.m.multiplyMatrices(w.projectionMatrix, camera.matrixWorldInverse))
    tmp.view.setFromProjectionMatrix(tmp.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const { spheres, n } = r.placed
    const { foot, dist, isFull } = r
    const px = camera.position.x
    const py = camera.position.y
    const pz = camera.position.z
    const cands = tmp.cands
    cands.length = 0
    const { only, tree, pin } = r.debug
    const reach = only === 'full' ? Infinity : FULL_MAX + HYST
    for (let t = 0; t < n; t++) {
      const d = Math.hypot(foot[t * 3]! - px, foot[t * 3 + 1]! - py, foot[t * 3 + 2]! - pz)
      dist[t] = d
      if (only === 'impostors' || d >= reach || (tree >= 0 && t !== tree)) continue
      if (d > BEHIND) {
        tmp.sphere.center.set(spheres[t * 4]!, spheres[t * 4 + 1]!, spheres[t * 4 + 2]!)
        tmp.sphere.radius = spheres[t * 4 + 3]!
        // (out of view, its shadow is still drawn: castTrees)
        if (!tmp.frustum.intersectsSphere(tmp.sphere)) continue
      }
      // the ones already full keep their place by HYST, against the distance and against newcomers
      cands.push({ t, d: d - (isFull[t] ? HYST : 0) })
    }
    cands.sort((a, b) => a.d - b.d)
    if (tmp.want.length !== n) tmp.want = new Uint8Array(n)
    const want = tmp.want.fill(0)
    let count = 0
    for (const { t, d } of cands) {
      if (count >= FULL_CAP || (only !== 'full' && d >= FULL_MAX)) break
      want[t] = 1
      count++
    }
    if (pin) want[pin.tree] = pin.full ? 1 : 0
    // the changes: a swap each, faded where it's seen, at once where it isn't (or on the first judgement)
    for (let t = 0; t < n; t++) {
      if (want[t] === isFull[t]) continue
      isFull[t] = want[t]!
      if (r.swapping.has(t)) {
        // turned back mid-swap: back the way it came, from where it had got to
        r.since[t] = now - (1 - progress(r, t, now)) * FADE
        continue
      }
      tmp.sphere.center.set(spheres[t * 4]!, spheres[t * 4 + 1]!, spheres[t * 4 + 2]!)
      tmp.sphere.radius = spheres[t * 4 + 3]!
      if (first || (!tmp.view.intersectsSphere(tmp.sphere) && r.debug.freeze === null)) continue
      r.since[t] = now
      r.swapping.add(t)
    }
    drawTrees(r, now)
  }

  /** the full buffers (the full trees, then those fading out) and every impostor's share */
  function drawTrees(r: Rig, now: number) {
    const { kind, n } = r.placed
    const { isFull, swapping, debug } = r
    for (const l of tmp.lists) l.length = 0
    const shown = tmp.shown
    shown.length = 0
    for (let t = 0; t < n; t++) if (isFull[t]) shown.push(t)
    for (const t of swapping) if (!isFull[t]) shown.push(t)
    for (const t of shown) tmp.lists[kind[t]!]!.push(t)
    r.full.forEach((f, k) => {
      const list = tmp.lists[k]!
      // a full buffer: the last (those fading out) go at once
      if (list.length > f.matrix.count) list.length = f.matrix.count
      const was = f.drawn
      if (was.length === list.length && list.every((t, i) => was[i] === t)) return
      for (const t of was) r.fslot[t] = -1
      f.drawn = Int32Array.from(list)
      const ma = f.matrix.array as Float32Array
      const ca = f.color.array as Float32Array
      const fa = f.fade.array as Float32Array
      list.forEach((t, i) => {
        ma.set(r.placed.mats.subarray(t * 16, t * 16 + 16), i * 16)
        ca.set(r.placed.tints.subarray(t * 3, t * 3 + 3), i * 3)
        fa[i] = withNear(swapping.has(t) ? (isFull[t] ? 0 : 2) + progress(r, t, now) : 1, r.near[t]!)
        r.fslot[t] = i
      })
      for (const a of [f.matrix, f.color, f.fade]) {
        a.clearUpdateRanges()
        a.addUpdateRange(0, list.length * a.itemSize)
        a.needsUpdate = true
      }
      for (const m of f.meshes) {
        m.count = list.length
        m.visible = list.length > 0
      }
    })
    // the impostors: hidden while full, sharing a swap, or whole
    const touched = tmp.touched
    touched.clear()
    for (let t = 0; t < n; t++) {
      const v = debug.tree >= 0 && t !== debug.tree ? 0 : swapping.has(t) ? (isFull[t] ? 2 : 0) + progress(r, t, now) : isFull[t] ? 0 : 1
      if (v === r.impFade[t]) continue
      r.impFade[t] = v
      const i = r.imp[kind[t]!]!
      ;(i.fade.array as Float32Array)[r.slot[t]!] = v
      touched.add(i.fade)
    }
    for (const a of touched) {
      a.clearUpdateRanges()
      a.needsUpdate = true
    }
  }

  /** the swaps' shares, each frame; true if one finished (its tree's buffers then want redrawing) */
  function fadeTrees(r: Rig, now: number) {
    const { kind } = r.placed
    const touched = tmp.touched
    touched.clear()
    const done = tmp.done
    done.length = 0
    for (const t of r.swapping) {
      const p = progress(r, t, now)
      const full = r.isFull[t]!
      if (p >= 1 && r.debug.freeze === null) done.push(t)
      const at = r.fslot[t]!
      if (at >= 0) {
        const f = r.full[kind[t]!]!
        if (f.drawn[at] === t) {
          ;(f.fade.array as Float32Array)[at] = withNear((full ? 0 : 2) + p, r.near[t]!)
          touched.add(f.fade)
        }
      }
      const v = (full ? 2 : 0) + p
      r.impFade[t] = v
      const i = r.imp[kind[t]!]!
      ;(i.fade.array as Float32Array)[r.slot[t]!] = v
      touched.add(i.fade)
    }
    for (const a of touched) {
      a.clearUpdateRanges()
      a.needsUpdate = true
    }
    for (const t of done) r.swapping.delete(t)
    return done.length > 0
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
