// PROTOTYPE — the piñata colibrí hovering on a plain stage (?view=side|threequarter|front|withfox, ?freeze=1).
// Same paper, lights and eye as the fox (../pretztail) so the two read as one world; `withfox` poses them together.
import { useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type FlapLook, type OutlineFlapSettings, flapMesh } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { tileMaterial, type TileLook } from '../paper/tileMaterial'
import { useBaked } from '../paper/bake'
import { bakers } from '../paper/bakers'
import { FOX_VIEWS, Fox } from '../pretztail/PretztailStage'
import {
  BIRD_PAPER,
  type BirdPose,
  FROZEN,
  NECK,
  SHOULDER,
  TAIL_PIVOT,
  type Bird,
  darting,
  headEuler,
  hoverPose,
  wingQuaternion,
} from './bird'
import s from './Colibri.module.css'

export type ColibriView = 'side' | 'threequarter' | 'front' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the bird hovers (world), its heading (rad about y; 0 = beak toward +x) and size */
  bird: { pos: V3; yaw: number; scale: number }
  /** ground height (world) for the soft shadow; null = open sky */
  ground: number | null
  /** tile size multiplier: the bird's paper next to the fox is cut to about the fox's tile size */
  tileScale: number
  /** the frozen pose's head turn for this camera */
  headYaw: number
  fox: boolean
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
const EYE: EyeStyle = {
  scale: 1.8,
  mound: false,
  iris: 0.64,
  rim: 'pink',
  gaze: 'camera',
  // a thin dark-teal outer ring (body hue, like the fox's red-on-red) around the pink inner ring
  rimColors: ['#0e5a4b', '#f59cc8'],
  rimTube: 0.0075,
  rimRadius: 0.069,
  irisColor: '#3a1c10',
  slide: 1.3,
  converge: 0.35,
}

/** Square, tile-sized paper flaps at the silhouette only (see ../paper/flaps.ts, outline mode). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  // 20–33° out from the outline
  lift: 0.46,
  liftJitter: 0.12,
  spinJitter: 0.25,
  // thin sheets seen at an angle, never flat-on squares
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}
/** flaps cut k× larger, and k² sparser, so they cover the same share of the surface */
const scaled = (o: OutlineFlapSettings, k: number): OutlineFlapSettings => ({
  ...o,
  density: o.density / (k * k),
  look: { ...o.look, width: o.look.width * k, length: o.look.length * k },
})
/** the paper tabs on the wings' trailing edges: about a tile wide and 1.5 tiles long */
const TAB_LOOK: FlapLook = { width: 0.05, length: 0.05, curl: 0.12, silhouette: null }

const BIRD_AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0, scale: 1 }

const VIEWS: Record<ColibriView, ViewConfig> = {
  side: {
    bg: '#ffffff',
    cam: [0.2, 0.25, 5.6],
    target: [0.2, 0.0, 0],
    fov: 30,
    bird: BIRD_AT_ORIGIN,
    ground: -0.78,
    tileScale: 1,
    headYaw: 0,
    fox: false,
  },
  threequarter: {
    bg: '#ffffff',
    cam: [2.4, 3.3, -4.55],
    target: [0.08, 0.1, 0],
    fov: 30,
    bird: BIRD_AT_ORIGIN,
    ground: -0.78,
    tileScale: 1,
    headYaw: -0.15,
    fox: false,
  },
  front: {
    bg: '#ffffff',
    cam: [4.6, 1.2, 0],
    target: [0, -0.02, 0],
    fov: 30,
    bird: BIRD_AT_ORIGIN,
    ground: -0.78,
    tileScale: 1,
    headYaw: 0,
    fox: false,
  },
  withfox: {
    bg: '#8ec9f0',
    cam: [3.6, 2.1, -3.4],
    target: [0.05, 0.95, 0],
    fov: 37,
    // in front of the fox's snout, body turned to the camera (wings spread), head turned toward the fox
    bird: { pos: [1.2, 1.18, 0.2], yaw: 1.1, scale: 0.44 },
    ground: null,
    tileScale: 1.15,
    headYaw: -0.38,
    fox: true,
  },
}

/** Soft round shadow texture (radial falloff). */
function shadowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'rgba(0,0,0,1)')
  grad.addColorStop(0.45, 'rgba(0,0,0,0.55)')
  grad.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** Waits for the baked model (built once on the dev server, see ../paper/bake.ts), then shows it. */
function Colibri({ cfg, freeze }: { cfg: ViewConfig; freeze: boolean }) {
  const bird = useBaked('colibri', bakers.colibri, EYE.scale, scaled(OUTLINE, cfg.tileScale))
  return bird ? <ColibriModel cfg={cfg} freeze={freeze} bird={bird} /> : null
}

function ColibriModel({ cfg, freeze, bird }: { cfg: ViewConfig; freeze: boolean; bird: Bird }) {
  const rig = useMemo(() => {
    const { material, texture } = tileMaterial(bird.tiles, PAPER, BIRD_PAPER(cfg.tileScale))
    const fs = cfg.tileScale
    const bodyLook = scaled(OUTLINE, fs).look
    // bones: root, head (at the neck), tail (at the rump)
    const root = new THREE.Bone()
    const head = new THREE.Bone()
    head.position.set(...NECK)
    const tail = new THREE.Bone()
    tail.position.set(...TAIL_PIVOT)
    root.add(head, tail)
    const body = new THREE.SkinnedMesh(bird.body, material)
    body.add(root)
    body.bind(new THREE.Skeleton([root, head, tail]))
    body.frustumCulled = false
    // things riding on a bone are placed in rest-pose coordinates under an offset group
    const attach = (bone: THREE.Object3D, pivot: V3) => {
      const g = new THREE.Group()
      g.position.set(-pivot[0], -pivot[1], -pivot[2])
      bone.add(g)
      return g
    }
    const headAttach = attach(head, NECK)
    const tailAttach = attach(tail, TAIL_PIVOT)
    const tabLook: FlapLook = { ...TAB_LOOK, width: TAB_LOOK.width * fs, length: TAB_LOOK.length * fs }
    const flapMeshes = bird.flaps.map((f) => flapMesh(f, bodyLook))
    root.add(flapMeshes[0]!)
    headAttach.add(flapMeshes[1]!)
    tailAttach.add(flapMeshes[2]!)
    const wings = ([1, -1] as const).map((side, i) => {
      const pivot = new THREE.Group()
      pivot.position.set(SHOULDER[0], SHOULDER[1], SHOULDER[2] * side)
      const mesh = new THREE.Mesh(bird.wings[i as 0 | 1], material)
      mesh.position.set(-SHOULDER[0], -SHOULDER[1], -SHOULDER[2] * side)
      const tabs = flapMesh(bird.tabs[i as 0 | 1], tabLook)
      flapMeshes.push(tabs)
      mesh.add(tabs)
      pivot.add(mesh)
      return { pivot, side }
    })
    const group = new THREE.Group()
    group.add(body, ...wings.map((w) => w.pivot))
    const dispose = () => {
      material.dispose()
      texture.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, head, tail, wings, headAttach, dispose }
  }, [bird, cfg])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(
    () => () => {
      bird.body.dispose()
      bird.wings.forEach((g) => g.dispose())
    },
    [bird],
  )

  // the camera in the bird's rest space, so the eyes can look at it
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.bird.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.bird.yaw),
      new THREE.Vector3().setScalar(cfg.bird.scale),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // An eye turned well away from the camera is behind the head; hide it so its rim can't poke through the outline.
  // Checked every frame against the live camera, so orbiting and head turns never leave an eye missing.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    bird.eyes.forEach((e, i) => {
      const g = eyeGroups.current[i]
      if (!g) return
      const w = eyeWorld
      rig.headAttach.getWorldQuaternion(w.q)
      w.n.set(...e.n).applyQuaternion(w.q)
      w.p.set(...e.p).applyMatrix4(rig.headAttach.matrixWorld)
      w.to.copy(camera.position).sub(w.p).normalize()
      g.visible = w.to.dot(w.n) > -0.25
    })
  }

  const head = useRef<[number, number]>([0, 0])
  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    updateEyes(state.camera)
    const t = state.clock.elapsedTime
    let pose: BirdPose
    if (freeze) pose = { ...FROZEN, headYaw: cfg.headYaw }
    else {
      // the head darts: snaps toward a new target and holds
      const [ty, tp] = darting(t)
      const k = 1 - Math.exp(-Math.min(dt, 0.1) * 16)
      head.current = [head.current[0] + (ty - head.current[0]) * k, head.current[1] + (tp - head.current[1]) * k]
      pose = { ...hoverPose(t), headYaw: head.current[0], headPitch: head.current[1] }
    }
    rig.group.position.y = pose.bob
    rig.group.rotation.z = pose.pitch
    rig.head.quaternion.setFromEuler(headEuler(pose))
    rig.tail.rotation.set(0, 0, pose.tail)
    for (const w of rig.wings) wingQuaternion(pose, w.side, w.pivot.quaternion)
    if (shadow.current) {
      // the shadow tightens and darkens a touch as the bird dips
      const k = 1 - pose.bob * 2
      shadow.current.scale.set(k, k, k)
      ;(shadow.current.material as THREE.MeshBasicMaterial).opacity = 0.2 / k
    }
  })

  const shadowTex = useMemo(() => (cfg.ground === null ? null : shadowTexture()), [cfg])
  useEffect(() => () => shadowTex?.dispose(), [shadowTex])

  return (
    <group position={cfg.bird.pos} rotation-y={cfg.bird.yaw} scale={cfg.bird.scale}>
      <primitive object={rig.group} />
      {createPortal(
        bird.eyes.map((e, i) => (
          <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
            <Eye e={e} cam={camLocal} style={EYE} />
          </group>
        )),
        rig.headAttach,
      )}
      {shadowTex && cfg.ground !== null && (
        <mesh ref={shadow} position={[0.02, cfg.ground, 0]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[1.5, 1.0]} />
          <meshBasicMaterial map={shadowTex} transparent opacity={0.2} depthWrite={false} color="#1b3b44" />
        </mesh>
      )}
    </group>
  )
}

// the fox in its three-quarter pose; its eyes look at this stage's camera
const FOX_WITH_BIRD = { ...FOX_VIEWS.threequarter, cam: VIEWS.withfox.cam }
/** the fox gets the same silhouette flaps as the bird, at the fox's own tile size, so the paper matches */
const FOX_OUTLINE = scaled(OUTLINE, 1)

export function ColibriStage({ view, freeze }: { view: ColibriView; freeze: boolean }) {
  const cfg = VIEWS[view]
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      <Canvas key={view} flat dpr={[1, 2]} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <Colibri cfg={cfg} freeze={freeze} />
        {cfg.fox && <Fox view="threequarter" cfg={FOX_WITH_BIRD} outline={FOX_OUTLINE} />}
        <OrbitControls target={cfg.target} enableDamping />
      </Canvas>
    </div>
  )
}
