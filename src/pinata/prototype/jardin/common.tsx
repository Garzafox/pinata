// PROTOTYPE — the garden's shared bits: the park on the horizon, sky and light, a burro that wanders the plot (so the
// garden is judged next to a real piñata), shadow casting, hotkeys and a dev handle on the scene.
import { type ReactNode, useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { AnimControls } from '../paper/AnimPanel'
import { BurroPinata } from '../burro/BurroStage'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { type Heightfield, PLOT, WATER, hills } from './terrain'

export const SKY = '#f6d9c4'

/** a copy of `geo` moved by `m`, every vertex coloured `color` (so parts of different colours can share one draw) */
function baked(geo: THREE.BufferGeometry, color: string, m: THREE.Matrix4) {
  const g = geo.clone().applyMatrix4(m)
  const c = new THREE.Color(color)
  const n = g.attributes.position!.count
  const rgb = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) c.toArray(rgb, i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(rgb, 3))
  return g
}
const place = (x: number, y: number, z: number, sx = 1, sy = 1, rz = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, rz)), new THREE.Vector3(sx, sy, 1))

/**
 * The Cerro de la Silla to the east-southeast (its saddle between two horns) and Horno 3 as a far silhouette. Each is
 * one draw: the parts' transforms and colours are baked into one geometry (nothing here moves, and idle frames drew
 * five meshes for it).
 */
export function Horizon({ distance = 420, horno = true }: { distance?: number; horno?: boolean }) {
  const parts = useMemo(() => {
    const s = new THREE.Shape()
    const pts: [number, number][] = [
      [-1, 0], [-0.8, 0.12], [-0.62, 0.3], [-0.5, 0.52], [-0.42, 0.62], [-0.36, 0.5], [-0.22, 0.4], [-0.05, 0.36],
      [0.1, 0.42], [0.22, 0.6], [0.3, 0.78], [0.36, 0.66], [0.5, 0.46], [0.7, 0.26], [0.86, 0.12], [1, 0],
    ]
    s.moveTo(pts[0]![0], pts[0]![1])
    for (const [x, y] of pts.slice(1)) s.lineTo(x, y)
    const shape = new THREE.ShapeGeometry(s)
    const k = distance / 420
    // east-southeast: the camera starts looking roughly that way
    const silla = mergeGeometries([
      baked(shape, '#b98aa6', place(distance * 0.2, -4, -distance, 380 * k, 190 * k)),
      baked(shape, '#c9a2b4', place(-distance * 0.7, -4, -distance * 1.05, 300 * k, 70 * k)),
    ])!
    shape.dispose()
    let silueta: THREE.BufferGeometry | null = null
    if (horno) {
      const x = -70
      const y = hills(-70, -110) - 3
      const z = -110
      const chimney = new THREE.CylinderGeometry(5, 6.5, 40, 12)
      const stack = new THREE.CylinderGeometry(1.2, 1.4, 44, 8)
      const beam = new THREE.BoxGeometry(2, 36, 2)
      silueta = mergeGeometries([
        baked(chimney, '#6b5a5a', place(x, y + 20, z)),
        baked(stack, '#5a4a4a', place(x + 9, y + 22, z + 3)),
        baked(beam, '#7a6060', place(x - 8, y + 15, z - 2, 1, 1, 0.9)),
      ])
      for (const g of [chimney, stack, beam]) g.dispose()
    }
    return { silla, silueta }
  }, [distance, horno])
  useEffect(() => () => void (parts.silla.dispose(), parts.silueta?.dispose()), [parts])
  return (
    <group userData={{ perf: 'horizon' }}>
      <mesh geometry={parts.silla}>
        <meshBasicMaterial vertexColors fog={false} />
      </mesh>
      {parts.silueta && (
        <mesh geometry={parts.silueta}>
          <meshLambertMaterial vertexColors />
        </mesh>
      )}
    </group>
  )
}

/**
 * The jardín's water: a plane over the plot at the water line. Where no ground reaches it (`field.wet()`) it would only
 * be depth-tested away behind the ground, so it isn't drawn at all; but not before it has been drawn once, so the
 * program it needs is already compiled the moment a pond is dug.
 */
export function Water({ field }: { field: Heightfield }) {
  const mesh = useRef<THREE.Mesh>(null)
  const drawn = useRef(false)
  useFrame(() => {
    if (mesh.current) mesh.current.visible = !drawn.current || field.wet()
  })
  return (
    <mesh
      ref={mesh}
      rotation-x={-Math.PI / 2}
      position={[0, WATER, 0]}
      raycast={() => null}
      receiveShadow
      onAfterRender={() => void (drawn.current = true)}
      userData={{ perf: 'water' }}
    >
      <planeGeometry args={[PLOT, PLOT]} />
      <meshStandardMaterial color="#3aa0d8" transparent opacity={0.82} roughness={0.35} />
    </mesh>
  )
}

/** Sky, haze and light. The sun sits fairly low (long shadows give the garden its depth); with `shadows` it casts
 * them over the plot and the ground around it. */
export function Lights({ shadows = false, follow }: { shadows?: boolean; follow?: { pos: THREE.Vector3 } | null }) {
  // exploring, the sun (and the patch its shadows cover) goes with the gardener
  const sun = useRef<THREE.DirectionalLight>(null)
  useFrame(() => {
    const l = sun.current
    const f = follow?.pos
    if (!l) return
    const x = f ? Math.round(f.x / 4) * 4 : 0
    const z = f ? Math.round(f.z / 4) * 4 : 0
    l.position.set(x + 22, 26, z + 14)
    l.target.position.set(x, 0, z)
    l.target.updateMatrixWorld()
  })
  return (
    <>
      <color attach="background" args={[SKY]} />
      <fog attach="fog" args={[SKY, 45, 240]} />
      <ambientLight intensity={0.38} />
      <hemisphereLight args={['#ffffff', '#ffc8a8', 0.6]} />
      <directionalLight
        ref={sun}
        position={[22, 26, 14]}
        intensity={2.3}
        castShadow={shadows}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-24}
        shadow-camera-right={24}
        shadow-camera-top={24}
        shadow-camera-bottom={-24}
        shadow-camera-near={1}
        shadow-camera-far={90}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
    </>
  )
}

/**
 * Everything drawn under it casts (and with `receive`, takes) shadows. Piñata models arrive a moment after mounting
 * (fetched from the dev server's bakes), so it looks again once a second rather than only once.
 */
export function Shadowed({ children, receive = false, tag }: { children: ReactNode; receive?: boolean; tag: string }) {
  const group = useRef<THREE.Group>(null)
  const since = useRef(1)
  useFrame((_, dt) => {
    since.current += dt
    if (since.current < 1 || !group.current) return
    since.current = 0
    group.current.traverse((o) => {
      if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh)) {
        o.castShadow = true
        o.receiveShadow = receive
      }
    })
  })
  return (
    <group ref={group} userData={{ perf: tag }}>
      {children}
    </group>
  )
}

/**
 * A burro that ambles about. `ground(x, z)` gives the height to stand at, or null where it can't go (water, a wall, a
 * piece in the way); `pick()` gives the next place it wants to go. It walks on its own clip in place while its group
 * slides and turns, so the building style is judged next to a real piñata at its real size (about 1.6 m).
 */
export function Wanderer({
  start,
  ground,
  pick,
  speed = 0.7,
  track,
}: {
  start: [number, number]
  ground: (x: number, z: number) => number | null
  pick: () => [number, number]
  speed?: number
  /** written every frame with where it is (x, z, radius, strength), for the crepe lawn to part around it */
  track?: THREE.Vector4
}) {
  const group = useRef<THREE.Group>(null)
  const anim = useMemo<AnimControls>(() => ({ playing: true, speed: 1, time: 0, clip: 'walk', values: {}, stats: { triangles: 0, calls: 0 }, wire: false }), [])
  const st = useRef({ x: start[0], z: start[1], y: 0, yaw: 0, goal: start, wait: 1 })
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1)
    const s = st.current
    const g = group.current
    if (!g) return
    if (s.wait > 0) {
      s.wait -= dt
      anim.clip = 'idle'
      if (s.wait <= 0) s.goal = pick()
    } else {
      anim.clip = 'walk'
      const dx = s.goal[0] - s.x
      const dz = s.goal[1] - s.z
      const d = Math.hypot(dx, dz)
      if (d < 0.2) s.wait = 1.5 + Math.random() * 3
      else {
        // it faces +x at rest: yaw turns it toward the goal
        const want = Math.atan2(-dz, dx)
        let turn = want - s.yaw
        turn = Math.atan2(Math.sin(turn), Math.cos(turn))
        s.yaw += turn * Math.min(1, dt * 3)
        const step = Math.min(d, speed * dt) * Math.max(0, Math.cos(turn))
        const nx = s.x + Math.cos(s.yaw) * step
        const nz = s.z - Math.sin(s.yaw) * step
        const ny = ground(nx, nz)
        if (ny === null) s.wait = 0.5 // blocked: stop and choose again
        else {
          s.x = nx
          s.z = nz
        }
      }
    }
    const y = ground(s.x, s.z)
    if (y !== null) s.y += (y - s.y) * Math.min(1, dt * 10)
    g.position.set(s.x, s.y, s.z)
    g.rotation.y = s.yaw
    track?.set(s.x, s.z, 0.9, 1)
  })
  return (
    <group ref={group}>
      <BurroPinata at={ORIGIN} yaw={0} cam={EYE} anim={anim} flaps mesh="simple" />
    </group>
  )
}
const ORIGIN: [number, number, number] = [0, 0, 0]
const EYE: [number, number, number] = [6, 4, 8]

/** dev only: the scene's camera and controls on `window.__jardin`, for pointing the camera from the console */
export function DebugHandle() {
  const st = useThree()
  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { __jardin: unknown }).__jardin = st
  }, [st])
  return null
}

/** Copies the renderer's last-frame counts (and anything else the variant wants shown) into a HUD element twice a second. */
export function Counts({ out, extra }: { out: React.RefObject<HTMLElement | null>; extra?: () => string }) {
  const gl = useThree((s) => s.gl)
  const since = useRef(0)
  useFrame((_, dt) => {
    since.current += dt
    if (since.current < 0.5 || !out.current) return
    since.current = 0
    const r = gl.info.render
    out.current.textContent = `${r.triangles.toLocaleString('en-US')} triangles · ${r.calls} draw calls · ${Math.round(1 / Math.max(dt, 1e-3))} fps${extra ? `\n${extra()}` : ''}`
  })
  return null
}

/** number keys pick a hotbar slot (1–9, then 0 for the tenth) */
export function useHotkeys(onKey: (key: string) => void) {
  const cb = useRef(onKey)
  cb.current = onKey
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return
      // B toggles editing: held down, its key repeat would toggle it on and off
      if (e.repeat && e.key.toLowerCase() === 'b') return
      cb.current(e.key.toLowerCase())
    }
    addEventListener('keydown', h)
    return () => removeEventListener('keydown', h)
  }, [])
}

export function Hint({ children }: { children: ReactNode }) {
  return <p style={{ margin: 0, opacity: 0.7, whiteSpace: 'pre-line' }}>{children}</p>
}
