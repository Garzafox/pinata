// PROTOTYPE — el loro on a plain stage (?view=side|threequarter|front|withfox|low, ?clip=walk|idle|eat|flap|dance,
// ?freeze=1, ?at=<s>: with freeze, the clip held at that time), with the animation panel.
// Same paper, lights and eye as the gallina and the fox so they read as one world; `withfox` stands it next to the fox.
// ?paper=relief (default) | tiles | strips; ?flaps=1|0; ?knobs=…; ?mesh=simple (default) | full.
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type OutlineFlapSettings, riggedFlaps } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { type AnimControls, type AnimSpec, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import {
  BARE_REGIONS,
  BODY_BONE,
  BONE_PARENT,
  BONES,
  COLORS,
  EAT,
  EAT_GRAB,
  FOOT_BONES,
  FROZEN,
  HEAD_BONE,
  type Loro,
  type LoroAmount,
  type LoroPose,
  MESH_SIMPLIFY,
  REGIONS,
  type WingRig,
  applyPose,
  blinkAt,
  bonePivots,
  dancePose,
  eatPose,
  flapPose,
  gripAt,
  idlePose,
  loroInk,
  loroPaper,
  walkPose,
  wingRig,
} from './loro'
import s from './Loro.module.css'

export type LoroView = 'side' | 'threequarter' | 'front' | 'withfox' | 'low' | 'face'

interface ViewConfig {
  bg: string | null
  cam: V3
  target: V3
  fov: number
  /** where the loro stands (world) and its heading (rad about y; 0 = bill toward +x) */
  bird: { pos: V3; yaw: number }
  fox: V3 | null
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

/** the eye's size on A's head (the shapes scale it: B's toy eyes are bigger) */
const EYE_SCALE = 0.46

/**
 * The amazon's eye: a slim pale rim (the bare eye ring is inked round it on the head), an orange-amber iris filling
 * most of the eye, with an upper lid in the ring's colour tucked up out of sight at rest that comes down to blink.
 * Merged, half the segments, front halves only.
 */
const eyeStyle = (scale: number, ring: string): EyeStyle => ({
  scale,
  mound: false,
  iris: 0.84,
  rim: 'pink',
  gaze: 'forward',
  rimColors: ['#b8ae9c', ring],
  rimTube: 0.0034,
  rimRadius: 0.062,
  innerTube: 0,
  irisColor: '#f09a1c',
  // the eyeball round the iris in the bare ring's colour: the eye reads as an orange disc set in the pale ring
  ball: ring,
  pupil: 0.46,
  pupilLift: 0.012,
  lid: { color: ring, cover: 0.12, depth: 1 },
  slide: 0.6,
  converge: 0.2,
  detail: 0.5,
  front: true,
})
/** the upper lid's turn over the eye (rad): at rest (turned up out of sight), and shut */
const LID_TURN = { open: -0.45, shut: 1.4 }

/** Square, tile-sized paper flaps at the silhouette only, sparse (see FLAP_KEEP in ./loro.ts). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.12,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this (the eyes sit on the head's sides, so the
 * far one still peeks past the bill a little way round from head-on) */
const EYE_HIDE = -0.25

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }

/** the views (bg null: the colours' own background) */
const VIEWS: Record<LoroView, ViewConfig> = {
  // side and front: headroom over the head for the flap clip's raised wings (their tips reach ~1.2 m up)
  side: { bg: null, cam: [-0.06, 0.56, 2.9], target: [-0.06, 0.52, 0], fov: 30, bird: AT_ORIGIN, fox: null, headYaw: 0 },
  threequarter: { bg: null, cam: [1.5, 0.88, -1.65], target: [-0.03, 0.37, 0], fov: 30, bird: AT_ORIGIN, fox: null, headYaw: -0.15 },
  front: { bg: null, cam: [2.8, 0.66, 0], target: [0, 0.5, 0], fov: 30, bird: AT_ORIGIN, fox: null, headYaw: 0 },
  low: { bg: null, cam: [1.7, 0.3, 1.7], target: [0.12, 0.4, 0], fov: 30, bird: AT_ORIGIN, fox: null, headYaw: 0 },
  // the head close, from the front-left and a little below: the bill, the eye in its ring, the open mouth
  face: { bg: null, cam: [0.78, 0.52, 0.72], target: [0.14, 0.6, 0], fov: 30, bird: AT_ORIGIN, fox: null, headYaw: 0 },
  // the gallina's withfox framing, so the birds read at the same scale
  withfox: {
    bg: '#8ec9f0',
    cam: [2.1, 2.1, -4.5],
    target: [-0.62, 0.66, -0.95],
    fov: 39,
    bird: { pos: [0.35, 0, -0.55], yaw: 0 },
    fox: [-1.35, 0, -1.3],
    headYaw: -0.2,
  },
}

function shadowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'rgba(0,0,0,1)')
  grad.addColorStop(0.5, 'rgba(0,0,0,0.5)')
  grad.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** The paper fruit (an orange wild fig, an anacua berry): a round lump in two oranges with a dark crown and a green
 * leaf, one draw call. Centred on its middle. */
function paperFruit() {
  const parts: THREE.BufferGeometry[] = []
  const c = new THREE.Color()
  const coloured = (g: THREE.BufferGeometry, color: (y: number) => string) => {
    const pos = g.attributes.position as THREE.BufferAttribute
    const col = new Float32Array(pos.count * 3)
    for (let v = 0; v < pos.count; v++) {
      c.set(color(pos.getY(v)))
      col.set([c.r, c.g, c.b], v * 3)
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    g.deleteAttribute('uv')
    return g
  }
  const R = 0.03
  const body = new THREE.IcosahedronGeometry(R, 1)
  body.scale(1, 0.92, 1)
  parts.push(coloured(body.toNonIndexed(), (y) => (y > R * 0.3 ? '#f7a21e' : y > -R * 0.4 ? '#f08a1a' : '#e2701a')))
  const crown = new THREE.ConeGeometry(0.008, 0.012, 5)
  crown.translate(0, R * 0.95, 0)
  parts.push(coloured(crown.toNonIndexed(), () => '#5a3a1e'))
  const leaf = new THREE.SphereGeometry(1, 6, 3)
  leaf.scale(0.022, 0.003, 0.01)
  leaf.rotateZ(0.5)
  leaf.translate(0.014, R * 1.05, 0)
  parts.push(coloured(leaf.toNonIndexed(), () => '#3c9a3e'))
  const geo = mergeGeometries(parts)!
  geo.computeVertexNormals()
  for (const p of parts) p.dispose()
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true }))
  return {
    mesh,
    radius: R,
    dispose: () => {
      geo.dispose()
      ;(mesh.material as THREE.Material).dispose()
    },
  }
}

function loroSkin(bird: Loro, paper: PaperMode, strips: StripLook, tiles: TileLook, eyeScale: number) {
  const colors = loroPaper()
  const wings = tileMaterial(bird.wings.tiles, tiles, colors)
  if (paper === 'strips') {
    const keepOff = bird.eyes.map((e) => ({ p: e.p, r: 0.085 * eyeScale }))
    const p = stripPaper(bird.tiles, strips, colors, { keepOff, bare: BARE })
    return {
      material: p.base as THREE.Material,
      shells: p.shells as THREE.Material[],
      wings: wings.material as THREE.Material,
      dispose: () => {
        p.dispose()
        wings.material.dispose()
        wings.texture.dispose()
      },
    }
  }
  const { material, texture } = tileMaterial(bird.tiles, tiles, colors, { bare: BARE, ink: loroInk(), bias: true, shade: true })
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    wings: wings.material as THREE.Material,
    dispose: () => {
      material.dispose()
      texture.dispose()
      wings.material.dispose()
      wings.texture.dispose()
    },
  }
}

/** The animation panel: which clip, and how much of each motion. */
const LORO_ANIM: AnimSpec = {
  pinata: 'loro',
  clips: [
    { key: 'walk', label: 'Walk (waddle)' },
    { key: 'idle', label: 'Idle' },
    { key: 'eat', label: 'Eat (fruit in its foot)' },
    { key: 'flap', label: 'Flap wings' },
    { key: 'dance', label: 'Squawking dance' },
  ],
  duration: 7.2,
  channels: [
    { key: 'legs', label: 'Legs', value: 1, only: ['walk', 'eat', 'dance'] },
    { key: 'head', label: 'Head & neck', value: 1 },
    { key: 'wings', label: 'Wings', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'bob', label: 'Body', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

type ClipFn = (t: number, headYaw: number, a: LoroAmount | undefined) => LoroPose
const CLIPS: Record<string, ClipFn> = {
  walk: walkPose,
  idle: idlePose,
  eat: eatPose,
  flap: flapPose,
  dance: dancePose,
}

export type LoroMesh = 'simple' | 'full'

interface BodyProps {
  cfg: ViewConfig
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

function LoroBody({ mesh, ...props }: BodyProps & { mesh: LoroMesh }) {
  const bird = useBaked('loro', EYE_SCALE, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return bird ? <LoroModel {...props} bird={bird} /> : null
}

function LoroModel({ cfg, freeze, at, bird, paper, flaps, look, tileLook, anim }: BodyProps & { bird: Loro }) {
  const eyeScale = EYE_SCALE
  const pivots = useMemo(() => bonePivots(), [])
  const EYE = useMemo(() => {
    const [r, g, b] = COLORS.ring
    return eyeStyle(eyeScale, `rgb(${r},${g},${b})`)
  }, [eyeScale])
  const rig = useMemo(() => {
    const skin = loroSkin(bird, paper, look, tileLook, eyeScale)
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = pivots[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : pivots[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(bird.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(bird.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const pv = pivots[i]!
      g.position.set(-pv[0], -pv[1], -pv[2])
      bone.add(g)
      return g
    })
    // the wings: each an arm hinged on the body (its folded rest pose undone, so it turns in its own open frame) and a
    // hand hinged on the arm's wrist (see wingRig); the hand's tip flaps ride the hand
    const W = bird.wings
    const f = W.fold
    const unfold = new THREE.Quaternion(...W.foldQ).invert()
    const handAt: THREE.Group[] = []
    const wings = ([0, 1] as const).map((side) => {
      const m = side ? -1 : 1
      const arm = new THREE.Group()
      const undo = new THREE.Group()
      undo.quaternion.set(unfold.x * m, unfold.y * m, unfold.z, unfold.w)
      const armMesh = new THREE.Mesh(W.pieces[side * 2], skin.wings)
      armMesh.position.set(-f[0], -f[1], -f[2] * m)
      undo.add(armMesh)
      const hand = new THREE.Group()
      const handMesh = new THREE.Mesh(W.pieces[side * 2 + 1], skin.wings)
      handMesh.position.set(0, 0, -W.arm * m)
      const tipAt = new THREE.Group()
      tipAt.position.copy(handMesh.position)
      hand.add(handMesh, tipAt)
      handAt.push(tipAt)
      arm.add(undo, hand)
      attach[BODY_BONE]!.add(arm)
      const w: WingRig = { armPos: new THREE.Vector3(), armQ: new THREE.Quaternion(), handPos: new THREE.Vector3(), handQ: new THREE.Quaternion() }
      return { side, arm, hand, at: w }
    })
    const flapMeshes = flaps
      ? riggedFlaps([
          ...bones.map((_, i) => ({ flaps: bird.flaps[i]!, look: OUTLINE.look, parent: attach[i]! })),
          { flaps: W.flaps[0], look: OUTLINE.look, parent: handAt[0]! },
          { flaps: W.flaps[1], look: OUTLINE.look, parent: handAt[1]! },
        ])
      : []
    const group = new THREE.Group()
    group.add(body, ...shells, ...flapMeshes)
    // the fruit: on the ground where the left foot grips it (the eat clip's pose at the grab, put on the rig once),
    // then carried in that foot
    const fruit = paperFruit()
    group.add(fruit.mesh)
    applyPose(bones, eatPose(EAT_GRAB, 0, undefined))
    group.updateMatrixWorld(true)
    const grip = new THREE.Vector3(...gripAt())
    const ground = grip.clone().applyMatrix4(attach[FOOT_BONES[0]]!.matrixWorld)
    ground.y = fruit.radius * 0.92
    const dispose = () => {
      skin.dispose()
      fruit.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, wings, headAttach: attach[HEAD_BONE]!, foot: attach[FOOT_BONES[0]]!, fruit: fruit.mesh, grip, ground, dispose }
  }, [bird, paper, flaps, look, tileLook, pivots, eyeScale])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => bird.body.dispose(), [bird])

  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.bird.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.bird.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // An eye turned well away from the camera is behind the head; hide it (and its lid with it), every frame against the
  // live camera, so orbiting and head turns never leave an eye missing.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const tmp = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    bird.eyes.forEach((e, i) => {
      const g = eyeGroups.current[i]
      if (!g) return
      rig.headAttach.getWorldQuaternion(tmp.q)
      tmp.n.set(...e.n).applyQuaternion(tmp.q)
      tmp.p.set(...e.p).applyMatrix4(rig.headAttach.matrixWorld)
      tmp.to.copy(camera.position).sub(tmp.p).normalize()
      g.visible = tmp.to.dot(tmp.n) > EYE_HIDE
    })
  }
  const updateLids = (shut: number) => {
    for (const lid of lidGroups.current) if (lid) lid.rotation.x = LID_TURN.open + (LID_TURN.shut - LID_TURN.open) * shut
  }

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount: LoroAmount = { legs: v.legs ?? 1, head: v.head ?? 1, wings: v.wings ?? 1, tail: v.tail ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? anim.clip : 'walk'
    const fn = CLIPS[clip]!
    const time = freeze ? (at ?? 0) : anim.time
    const still = freeze && at === undefined
    const pose: LoroPose = still ? { ...FROZEN, headYaw: cfg.headYaw } : freeze ? fn(time, cfg.headYaw, undefined) : fn(time, cfg.headYaw, amount)
    applyPose(rig.bones, pose)
    for (const w of rig.wings) {
      wingRig(pose, w.side, bird.wings, w.at)
      w.arm.position.copy(w.at.armPos)
      w.arm.quaternion.copy(w.at.armQ)
      w.hand.position.copy(w.at.handPos)
      w.hand.quaternion.copy(w.at.handQ)
    }
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    updateLids(still ? 0 : blinkAt(time))
    // the fruit, only while it eats: on the ground until the foot grips it, then in the foot
    const eating = clip === 'eat' && !still
    rig.fruit.visible = eating
    if (eating) {
      const rate = freeze ? 1 : amount.rate
      const u = (((time * rate) % EAT) + EAT) % EAT
      if (u < EAT_GRAB) rig.fruit.position.copy(rig.ground)
      else rig.group.worldToLocal(rig.fruit.position.copy(rig.grip).applyMatrix4(rig.foot.matrixWorld))
    }
    if (shadow.current) {
      const k = 1 - pose.bob * 2 - pose.hop
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.bird.pos} rotation-y={cfg.bird.yaw}>
      <primitive object={rig.group} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload) would
          otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          bird.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={EYE} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[-0.04, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[1.1, 0.7]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

export function LoroStage({
  view,
  freeze,
  paper,
  flaps,
  mesh = 'simple',
  knobs,
  clip,
  at,
}: {
  view: LoroView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: LoroMesh
  knobs?: string
  /** the animation to start with (walk | idle | eat | flap | dance) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the standing pose */
  at?: number
}) {
  const cfg = VIEWS[view]
  const bg = cfg.bg ?? COLORS.bg
  const { controls: anim, panel } = useAnimControls(LORO_ANIM, { hidden: freeze, clip })
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  const foxCfg = useMemo(() => {
    const p = cfg.fox ?? [0, 0, 0]
    const cam: [number, number, number] = [cfg.cam[0] - p[0], cfg.cam[1] - p[1], cfg.cam[2] - p[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam }, paper, knobs)
  }, [cfg, paper, knobs])
  const showFlaps = flaps ?? (paper !== 'strips' || look.flaps)
  return (
    <div className={s.page} style={{ background: bg }}>
      <Canvas key={`${view}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <LoroBody cfg={cfg} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} look={look} tileLook={tileLook} anim={anim} />
        {cfg.fox && (
          <group position={cfg.fox}>
            <Fox view="threequarter" cfg={foxCfg} outline={FOX_OUTLINE} paper={paper} flaps={showFlaps} />
          </group>
        )}
        <OrbitControls target={cfg.target} enableDamping />
        <SceneStats controls={anim} />
      </Canvas>
      {panel}
    </div>
  )
}
