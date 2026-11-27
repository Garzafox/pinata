// PROTOTYPE — what the garden spends its frame on, tuned for phones (the Quality controls in the panel):
//   pixels    the canvas's pixel ratio, capped (1.5 by default on a phone: at phone size the difference hardly shows,
//             and the ground's pattern is worked out for every pixel), and lowered further while the camera moves
//   shadows   only the pieces (which stand still) cast into the shadow map, and it's redrawn only when something that
//             casts changes, or the sun moves; the piñatas and the gardener, who move all the time, cast no shadow-map
//             shadow (their group in Garden.tsx doesn't make them casters) and get soft blob shadows instead
// Phone screenshots: a floor of ~37–40 fps however few objects (the pixels), falling to 27–33 as the garden filled up.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { type Heightfield, SPAN, hills } from './terrain'

/** how the perf panel learns of a canvas (kept in canvases.ts, which Node can load) */
export { trackCanvas } from './canvases'

export interface Quality {
  /** the highest pixel ratio the canvas may use */
  dpr: number
}
export const isPhone = () => typeof window !== 'undefined' && matchMedia('(pointer: coarse)').matches
export const defaultQuality = (): Quality => ({ dpr: isPhone() ? 1.5 : 2 })

/** the bit of the camera controls (both pages' OrbitControls) that <Resolution> listens to */
type Moves = { addEventListener: (type: string, fn: () => void) => void; removeEventListener: (type: string, fn: () => void) => void }

/**
 * The canvas's pixel ratio: `max` (never above the screen's own), times R3F's performance factor, which drops while the
 * camera is dragged (and eases on for 400 ms after the player lets go) and comes back when it stops. Takes the place of
 * drei's <AdaptiveDpr>, which always returns to the ratio the canvas started with rather than to the cap chosen here.
 * Only a camera the player is moving drops it: the follow camera changes every frame of a walk, and OrbitControls' own
 * `regress` kept the page blurred the whole way (1b2cba5), so the controls' 'change' counts only during a drag.
 */
export function Resolution({ max }: { max: number }) {
  const setDpr = useThree((st) => st.setDpr)
  const current = useThree((st) => st.performance.current)
  const regress = useThree((st) => st.performance.regress)
  const controls = useThree((st) => st.controls) as unknown as Moves | null
  useEffect(() => setDpr(Math.min(max, window.devicePixelRatio) * current), [setDpr, max, current])
  useEffect(() => {
    if (!controls) return
    let dragging = false
    let released = -Infinity
    const start = () => void (dragging = true)
    const change = () => {
      if (dragging || performance.now() - released < 400) regress()
    }
    const end = () => {
      dragging = false
      released = performance.now()
    }
    controls.addEventListener('start', start)
    controls.addEventListener('change', change)
    controls.addEventListener('end', end)
    return () => {
      controls.removeEventListener('start', start)
      controls.removeEventListener('change', change)
      controls.removeEventListener('end', end)
    }
  }, [controls, regress])
  return null
}

/**
 * The shadow map, redrawn only when needed: when anything `stamp()` returns changes (pieces placed or removed, the
 * ground reshaped: read every frame, as the ground changes without a re-render), when the sun moves (it follows the
 * gardener while exploring), a few times a second while `live()` (flowers growing), and when shadows are switched on.
 */
/** how many times the shadow map has been redrawn (the perf panel shows it per second) */
export const shadowStats = { redraws: 0 }

export function ShadowMap({ enabled, stamp, live }: { enabled: boolean; stamp: () => unknown[]; live: () => boolean }) {
  const gl = useThree((st) => st.gl)
  const scene = useThree((st) => st.scene)
  const last = useRef({ stamp: [] as unknown[], sun: new THREE.Matrix4(), t: 0, dirty: true, light: null as THREE.DirectionalLight | null, looked: 1 })
  useEffect(() => {
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = true
    return () => void (gl.shadowMap.autoUpdate = true)
  }, [gl])
  useEffect(() => void (last.current.dirty = true), [enabled])
  useFrame((_, dt) => {
    const l = last.current
    l.t += dt
    // the sun, looked up once a second rather than every frame
    l.looked += dt
    if (l.looked > 1) {
      l.looked = 0
      l.light = null
      scene.traverse((o) => {
        if (!l.light && o instanceof THREE.DirectionalLight && o.castShadow) l.light = o
      })
    }
    const light = l.light
    if (light) {
      if (!l.sun.equals(light.matrixWorld)) {
        l.sun.copy(light.matrixWorld)
        l.dirty = true
      }
    }
    const now = stamp()
    if (now.length !== l.stamp.length || now.some((v, i) => v !== l.stamp[i])) {
      l.stamp = now
      l.dirty = true
    }
    if (l.t > 0.25 && live()) l.dirty = true
    // at most 20 redraws a second, however much changes
    if (!l.dirty || l.t < 0.05) return
    l.dirty = false
    l.t = 0
    gl.shadowMap.needsUpdate = true
    shadowStats.redraws++
  })
  return null
}

/** a soft round shadow's alpha, as an alphaMap reads it (its green channel): solid in the middle, clear at the rim */
function blobAlpha() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  g.fillStyle = '#000'
  g.fillRect(0, 0, 64, 64)
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, '#fff')
  grad.addColorStop(0.5, '#999')
  grad.addColorStop(1, '#000')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
}

const BLOBS = 32

/**
 * Blob shadows under everything in the scene tagged `userData.perf === tag` (the piñatas and the gardener): one soft
 * disc per direct child of that group (each is one walker, moved as a whole), sized to it, sitting on the ground under
 * it and fading as it rises (a monarca in flight casts a faint, small one). One instanced draw for all of them.
 * `ground` gives the height beyond the plot where the page has its own land (the park); the jardín's hills otherwise.
 */
export function BlobShadows({ field, tag = 'piñatas', ground: groundAt }: { field: Heightfield; tag?: string; ground?: (x: number, z: number) => number }) {
  const scene = useThree((st) => st.scene)
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ alphaMap: blobAlpha(), color: '#1d2a14', transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
      BLOBS,
    )
    m.frustumCulled = false
    m.renderOrder = 1
    m.userData.perf = 'fx'
    return m
  }, [])
  const sizes = useRef(new Map<THREE.Object3D, { r: number; at: number; empty: boolean }>())
  const found = useRef({ root: null as THREE.Object3D | null, looked: 1 })
  const box = useMemo(() => new THREE.Box3(), [])
  const v = useMemo(() => new THREE.Vector3(), [])
  const s = useMemo(() => new THREE.Vector3(), [])
  const q = useMemo(() => new THREE.Quaternion(), [])
  const m4 = useMemo(() => new THREE.Matrix4(), [])
  const clock = useRef(0)
  const HALF = SPAN / 2
  useFrame((_, dt) => {
    clock.current += dt
    // the tagged group, looked up once a second rather than every frame
    const f = found.current
    f.looked += dt
    if (f.looked > 1) {
      f.looked = 0
      f.root = null
      scene.traverse((o) => {
        if (!f.root && o.userData.perf === tag) f.root = o
      })
    }
    let n = 0
    for (const c of f.root?.children ?? []) {
      if (n >= BLOBS) break
      if (!c.visible) continue
      c.getWorldPosition(v)
      // its footprint, measured now and then (models arrive late, clips change the pose a little)
      let size = sizes.current.get(c)
      if (!size || clock.current - size.at > 2) {
        box.setFromObject(c)
        const empty = box.isEmpty()
        const w = empty ? 0 : Math.max(box.max.x - box.min.x, box.max.z - box.min.z)
        size = { r: THREE.MathUtils.clamp(w * 0.55, 0.25, 1.4), at: clock.current, empty }
        sizes.current.set(c, size)
      }
      // nothing drawn yet (its model still on its way): no shadow either
      if (size.empty) continue
      const ground = Math.abs(v.x) < HALF && Math.abs(v.z) < HALF ? field.at(v.x, v.z) : groundAt ? groundAt(v.x, v.z) : hills(v.x, v.z)
      const lift = Math.max(0, v.y - ground)
      const k = THREE.MathUtils.clamp(1 - lift / 3, 0.25, 1)
      m4.compose(v.set(v.x, ground + 0.03, v.z), q, s.setScalar(size.r * 2 * (0.6 + 0.4 * k)))
      mesh.setMatrixAt(n, m4)
      n++
    }
    mesh.count = n
    mesh.instanceMatrix.needsUpdate = true
  })
  return <primitive object={mesh} raycast={() => null} />
}
