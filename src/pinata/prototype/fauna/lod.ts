// PROTOTYPE — a park piñata in three levels by distance (docs/pinata-logic-and-behaviour.md): its body drawn out to 60 m
// with the full "simple" mesh (16-35k triangles, tiles 1-2 px wide past ~25 m) was most of what a herd cost. The bakes carry
// two lighter index levels into the body's OWN vertices (paper/lods.ts, `userData.lods`), so a level is drawn by swapping a
// mesh's geometry for one that shares its attributes and has another index: no second set of buffers, no second skeleton
// binding. Each level is chosen from the size of its error on screen, never from distance alone:
//   mid   only past MID_FROM m (the user hates a swap seen close, docs/pinata-flora.md) and where the level's error is
//         MID_PX px or less
//   far   only once the tiles have finished fading to their average (paper/tileFade.ts: the tile is K_PX[0] px high or
//         less) and where its error is FAR_PX px or less
// and flips back at BACK of the distance it was chosen at, so a piñata standing at a switch doesn't swap each frame. The
// things that can't swap geometry fade instead: the outline flaps (the fringe) shrink away over FLAPS_SECS once the far
// level is past FLAPS_FROM m (the cards, the 'surface' flaps, are the piñata's markings and stay), and the eyes' glints
// fade out over GLINT m. The pixels per metre come from the canvas's LARGEST pixel ratio, not its live one: the park drops
// its resolution while the camera is dragged, and that must not swap anyone's level.
import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { LodGroup } from '../paper/lods'
import type { Hideable } from '../paper/hidden'
import { K_PX, fadeTiles, tileHeightOf } from '../paper/tileFade'
import type { PinataKey } from './pinatas'

/** m from the camera before which a piñata is always at full detail */
const MID_FROM = 16
/** px a level's error may be on screen: the mid level's, the far level's */
const MID_PX = 1
const FAR_PX = 1.5
/** a level is given up again at this share of the distance it was chosen at */
const BACK = 0.9
/** m from which a far piñata's outline flaps are faded away, and the s it takes */
const FLAPS_FROM = 35
const FLAPS_SECS = 0.3
/** m over which the eyes' glints fade out */
const GLINT = [30, 35] as const
/** frames with nothing new under the model before it counts as complete, s between looks for late parts until WATCH ms
 * from mount, and s between looks after (the same cadence as usePrecompile) */
const SETTLE = 6
const LATE = 0.25
const WATCH = 10000
const SLOW = 2

/** a mesh with lighter index levels, and the geometry it was built with */
interface Part {
  mesh: THREE.Mesh
  src: THREE.BufferGeometry
}

/** one piñata's level, for the dev door */
interface Live {
  kind: PinataKey
  level: number
  /** m from the camera, -1 while it isn't being drawn at a level (hidden) */
  dist: number
  pos: THREE.Vector3
  /** the model's turn about y (rad) */
  yaw: number
}

/** the index-only geometries of each source geometry; the stages draw one body through several meshes (body, shells, wire) */
const levels = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry[]>()

/**
 * A source's lighter geometries: its own attribute objects (so no buffer is made twice), another index, and the groups of
 * that level (`lodGroups`: a level's runs can't reuse the source's, their start and count point into ITS index). They are
 * freed with the source and not before, or three would delete the buffers they share: baked models are freed once no view
 * holds them (paper/bake.ts), which dispatches the source's 'dispose', and only then are these told.
 */
function levelsOf(src: THREE.BufferGeometry): THREE.BufferGeometry[] {
  let set = levels.get(src)
  if (set) return set
  const lods = src.userData.lods as (Uint16Array | Uint32Array)[]
  const groups = src.userData.lodGroups as LodGroup[][] | undefined
  const made = (set = lods.map((index, i) => {
    const g = new THREE.BufferGeometry()
    g.attributes = src.attributes
    g.setIndex(new THREE.BufferAttribute(index, 1))
    for (const r of groups?.[i] ?? []) g.addGroup(r.start, r.count, r.materialIndex)
    g.boundingSphere = src.boundingSphere?.clone() ?? null
    g.boundingBox = src.boundingBox?.clone() ?? null
    // (nobody else frees a level: its owner is the source)
    g.dispose = () => {}
    return g
  }))
  levels.set(src, set)
  const free = () => {
    src.removeEventListener('dispose', free)
    levels.delete(src)
    made.forEach((g) => THREE.BufferGeometry.prototype.dispose.call(g))
  }
  src.addEventListener('dispose', free)
  return set
}

const live = new Set<Live>()

/** dev only: `window.__pinataLod.force` = 0, 1 or 2 pins every piñata's level (the fades snap instead of easing), null lets
 * distance decide; `solo` = a kind hides every other kind's model (one in front of another spoils a shot); `list()` says
 * where each is, for the shot script (scripts/pinata/lod-shots.mjs) */
const door = {
  force: null as 0 | 1 | 2 | null,
  solo: null as PinataKey | null,
  list: () => [...live].filter((l) => l.dist >= 0).map((l) => ({ kind: l.kind, level: l.level, dist: l.dist, pos: l.pos.toArray(), yaw: l.yaw })),
}
if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as { __pinataLod: typeof door }).__pinataLod = door

const materialsOf = (o: THREE.Mesh): THREE.Material[] => (Array.isArray(o.material) ? o.material : [o.material])
const camPos = new THREE.Vector3()
const from = new THREE.Vector3()

/**
 * Draws the piñata under `ref` at the level its distance calls for (see above). Call it BEFORE usePrecompile: the hook
 * patches the tile materials as they arrive (their program changes with the fade, which has to be in before the first
 * compile or each kind compiles twice), and same-priority frames run in the order they were subscribed in. `anim.hidden`
 * (paper/hidden.ts) skips the choice; the scan for what the model is made of goes on while it settles, like precompile's.
 */
export function usePinataLod(ref: React.RefObject<THREE.Object3D | null>, kind: PinataKey, anim: Hideable): void {
  const st = useRef({
    parts: [] as Part[],
    tiles: [] as THREE.Material[],
    glints: [] as { value: number }[],
    flaps: [] as THREE.InstancedMesh[],
    seen: new WeakSet<object>(),
    level: 0,
    applied: -1,
    flapsOff: false,
    fade: 1,
    quiet: 0,
    mountedAt: -1,
    checked: 0,
    live: { kind, level: 0, dist: -1, pos: new THREE.Vector3(), yaw: 0 } as Live,
  })
  useEffect(() => {
    const l = st.current.live
    live.add(l)
    return () => void live.delete(l)
  }, [])
  useFrame(({ camera, size, viewport }, dt) => {
    const s = st.current
    const group = ref.current
    if (!group) return
    if (import.meta.env.DEV) group.visible = door.solo === null || door.solo === kind
    const now = performance.now()
    if (s.mountedAt < 0) s.mountedAt = now
    // what the model is made of, as it arrives
    const settled = s.quiet >= SETTLE
    if (!settled || now - s.checked >= (now - s.mountedAt > WATCH ? SLOW : LATE) * 1000) {
      s.checked = now
      let fresh = false
      group.traverse((o) => {
        if (!(o as THREE.Mesh).isMesh) return
        const mesh = o as THREE.Mesh
        if (mesh.userData.flapFade && mesh.userData.flapMode === 'outline' && !s.seen.has(mesh)) {
          s.seen.add(mesh)
          s.flaps.push(mesh as THREE.InstancedMesh)
          fresh = true
        }
        if (mesh.geometry.userData.lods && !s.seen.has(mesh)) {
          s.seen.add(mesh)
          s.parts.push({ mesh, src: mesh.geometry })
          s.applied = -1
          fresh = true
        }
        for (const m of materialsOf(mesh)) {
          if (s.seen.has(m)) continue
          s.seen.add(m)
          fresh = true
          if (fadeTiles(m).userData.tileFade) s.tiles.push(m)
          if (m.userData.glint) s.glints.push(m.userData.glint as { value: number })
        }
      })
      // (parts that left the model, a rig rebuilt in dev, are let go)
      if (fresh) s.quiet = 0
      else if (s.quiet < SETTLE) s.quiet++
      if (s.parts.some((p) => !p.mesh.parent)) {
        s.parts = s.parts.filter((p) => p.mesh.parent)
        s.flaps = s.flaps.filter((f) => f.parent)
      }
    }
    if (anim.hidden || !(camera as THREE.PerspectiveCamera).isPerspectiveCamera || !s.parts.length) return void (s.live.dist = -1)
    const cam = camera as THREE.PerspectiveCamera
    const e = group.matrixWorld.elements
    from.set(e[12]!, e[13]!, e[14]!)
    const dist = cam.getWorldPosition(camPos).distanceTo(from)
    // px per m at 1 m, at the canvas's largest pixel ratio (viewport.initialDpr: the Canvas's `dpr` clamp)
    const px = (size.height * viewport.initialDpr) / 2 / Math.tan((cam.fov * Math.PI) / 360)
    const scale = s.parts[0]!.mesh.matrixWorld.getMaxScaleOnAxis()
    let level = door.force
    if (level === null) {
      const err = (i: number) => Math.max(...s.parts.map((p) => (p.src.userData.lodErrors as number[])[i] ?? 0)) * scale * px
      const tile = Math.max(0, ...s.tiles.map((m) => tileHeightOf(m) ?? 0)) * scale * px
      const mid = Math.max(MID_FROM, err(0) / MID_PX)
      const far = Math.max(mid, err(1) / FAR_PX, tile / K_PX[0])
      level = dist >= far * (s.level >= 2 ? BACK : 1) ? 2 : dist >= mid * (s.level >= 1 ? BACK : 1) ? 1 : 0
    }
    s.level = level
    if (s.applied !== level) {
      s.applied = level
      for (const p of s.parts) p.mesh.geometry = level === 0 ? p.src : levelsOf(p.src)[level - 1]!
    }
    const l = s.live
    l.level = level
    l.dist = dist
    l.pos.copy(from)
    l.yaw = Math.atan2(-e[2]!, e[0]!)
    // the glints fade out with distance, the outline flaps shrink away once the piñata is far (and are hidden: a draw less)
    const glint = 1 - THREE.MathUtils.smoothstep(dist, GLINT[0], GLINT[1])
    for (const g of s.glints) g.value = glint
    s.flapsOff = door.force !== null ? level === 2 : level === 2 && dist >= FLAPS_FROM * (s.flapsOff ? BACK : 1)
    const target = s.flapsOff ? 0 : 1
    const was = s.fade
    s.fade = door.force !== null ? target : was + Math.sign(target - was) * Math.min(Math.abs(target - was), Math.min(dt, 0.1) / FLAPS_SECS)
    for (const f of s.flaps) {
      ;(f.userData.flapFade as { value: number }).value = s.fade
      f.visible = s.fade > 0
    }
  })
}
