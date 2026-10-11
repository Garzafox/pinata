// PROTOTYPE — el tucán on a plain stage (?view=side|threequarter|front|withfox|low|face, ?clip=walk|idle|eat|flap|fence,
// ?freeze=1, ?at=<s>: with freeze, the clip held at that time), with the animation panel.
// ?variant=CC (default) | AC | BC — the three kept variants (every shape in the alebrije colours; each baked on its own,
// also picked in the panel's Variant menu, which swaps the model in place).
// Same paper, lights and eye as the loro and the fox so they read as one world; `withfox` stands it next to the fox.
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
import { type AnimControls, type AnimSpec, type AnimVariants, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import {
  BARE_REGIONS,
  BODY_BONE,
  BONE_PARENT,
  BONES,
  EAT,
  EAT_PICK,
  EAT_SLIDE,
  FROZEN,
  HEAD_BONE,
  JAW_BONE,
  MESH_SIMPLIFY,
  REGIONS,
  TUCAN_COLORS,
  TUCAN_INK,
  TUCAN_PAPER,
  type Tucan,
  type TucanAmount,
  type TucanPose,
  type TucanVariant,
  type WingRig,
  applyPose,
  billGrip,
  blinkAt,
  bonePivots,
  eatPose,
  eyeScaleOf,
  fencePose,
  flapPose,
  idlePose,
  walkPose,
  wingRig,
} from './tucan'
import s from './Tucan.module.css'

export type TucanView = 'side' | 'threequarter' | 'front' | 'withfox' | 'low' | 'face'

interface ViewConfig {
  bg: string | null
  cam: V3
  target: V3
  fov: number
  /** where the tucán stands (world) and its heading (rad about y; 0 = bill toward +x) */
  bird: { pos: V3; yaw: number }
  fox: V3 | null
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

/** the eye's size on A's head (the shapes scale it: B's toy eyes are bigger) */
const EYE_SCALE = 0.36

const hex = (c: [number, number, number]) => `rgb(${c[0]},${c[1]},${c[2]})`

/**
 * The toucan's eye: a slim rim in the eye ring's colour (the bare face skin is inked round it on the head), an iris
 * filling most of the eye, an upper lid in the face skin's colour tucked up out of sight at rest that comes down to
 * blink. Merged, half the segments, front halves only.
 */
const eyeStyle = (scale: number, ring: string, skin: string, iris: string): EyeStyle => ({
  scale,
  mound: false,
  iris: 0.82,
  rim: 'pink',
  gaze: 'forward',
  rimColors: ['#26222c', ring],
  rimTube: 0.0034,
  rimRadius: 0.062,
  innerTube: 0,
  irisColor: iris,
  ball: skin,
  pupil: 0.5,
  pupilLift: 0.01,
  lid: { color: skin, cover: 0.12, depth: 1 },
  slide: 0.6,
  converge: 0.2,
  detail: 0.5,
  front: true,
})
/** the upper lid's turn over the eye (rad): at rest (turned up out of sight), and shut */
const LID_TURN = { open: -0.45, shut: 1.4 }

/** Square, tile-sized paper flaps at the silhouette only, sparse (see FLAP_KEEP in ./tucan.ts). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.12,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this (the eyes sit on the head's sides behind
 * the bill's root, so the far one still peeks past it a little way round from head-on) */
const EYE_HIDE = -0.25

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }

/** the views (bg null: the colours' own background) */
const VIEWS: Record<TucanView, ViewConfig> = {
  // side and front: headroom over the head for the flap clip's raised wings
  side: { bg: null, cam: [-0.02, 0.5, 3.0], target: [-0.02, 0.42, 0], fov: 30, bird: AT_ORIGIN, fox: null, headYaw: 0 },
  threequarter: { bg: null, cam: [1.55, 0.85, -1.7], target: [-0.02, 0.33, 0], fov: 30, bird: AT_ORIGIN, fox: null, headYaw: -0.15 },
  front: { bg: null, cam: [2.8, 0.6, 0], target: [0, 0.44, 0], fov: 30, bird: AT_ORIGIN, fox: null, headYaw: 0 },
  low: { bg: null, cam: [1.7, 0.25, 1.7], target: [0.1, 0.36, 0], fov: 30, bird: AT_ORIGIN, fox: null, headYaw: 0 },
  // the head close, from the front-left and a little below: the bill, the eye in its skin, the open mouth
  face: { bg: null, cam: [1.2, 0.62, 1.1], target: [0.17, 0.5, 0], fov: 30, bird: AT_ORIGIN, fox: null, headYaw: 0 },
  // the loro's withfox framing, so the birds read at the same scale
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

/** The paper fruit (a ripe palm fruit, a capulín): a round lump in two reds with a dark crown and a green leaf, one draw
 * call. Centred on its middle. */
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
  const R = 0.026
  const body = new THREE.IcosahedronGeometry(R, 1)
  body.scale(1, 0.92, 1)
  parts.push(coloured(body.toNonIndexed(), (y) => (y > R * 0.3 ? '#e8402a' : y > -R * 0.4 ? '#d42c2a' : '#b81e28')))
  const crown = new THREE.ConeGeometry(0.007, 0.011, 5)
  crown.translate(0, R * 0.95, 0)
  parts.push(coloured(crown.toNonIndexed(), () => '#5a3a1e'))
  const leaf = new THREE.SphereGeometry(1, 6, 3)
  leaf.scale(0.02, 0.003, 0.009)
  leaf.rotateZ(0.5)
  leaf.translate(0.012, R * 1.05, 0)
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

function tucanSkin(bird: Tucan, paper: PaperMode, strips: StripLook, tiles: TileLook, eyeScale: number) {
  const colors = TUCAN_PAPER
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
  const { material, texture } = tileMaterial(bird.tiles, tiles, colors, { bare: BARE, ink: TUCAN_INK, bias: true, shade: true })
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
const TUCAN_ANIM: AnimSpec = {
  pinata: 'tucan',
  clips: [
    { key: 'walk', label: 'Walk (two-footed hops)' },
    { key: 'idle', label: 'Idle' },
    { key: 'eat', label: 'Eat (a fruit tossed down)' },
    { key: 'flap', label: 'Flap wings' },
    { key: 'fence', label: 'Bill fencing' },
  ],
  duration: 6.6,
  channels: [
    { key: 'legs', label: 'Legs', value: 1, only: ['walk'] },
    { key: 'head', label: 'Head & bill', value: 1 },
    { key: 'wings', label: 'Wings', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'bob', label: 'Body', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

type ClipFn = (t: number, headYaw: number, a: TucanAmount | undefined, v: TucanVariant) => TucanPose
const CLIPS: Record<string, ClipFn> = {
  walk: walkPose,
  idle: idlePose,
  eat: eatPose,
  flap: flapPose,
  fence: fencePose,
}

export type TucanMesh = 'simple' | 'full'

interface BodyProps {
  cfg: ViewConfig
  variant: TucanVariant
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

function TucanBody({ mesh, ...props }: BodyProps & { mesh: TucanMesh }) {
  const bird = useBaked('tucan', props.variant, EYE_SCALE, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return bird ? <TucanModel {...props} bird={bird} /> : null
}

function TucanModel({ cfg, variant, freeze, at, bird, paper, flaps, look, tileLook, anim }: BodyProps & { bird: Tucan }) {
  const eyeScale = EYE_SCALE * eyeScaleOf(variant)
  const pivots = useMemo(() => bonePivots(variant), [variant])
  const EYE = useMemo(() => {
    const c = TUCAN_COLORS
    return eyeStyle(eyeScale, hex(c.eyeRing), hex(c.face), c.iris)
  }, [eyeScale])
  const rig = useMemo(() => {
    const skin = tucanSkin(bird, paper, look, tileLook, eyeScale)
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
    // the fruit: on the ground under the bill's tip where it picks it (the eat clip's pose at the pick, put on the
    // rig once), then held in the bill's tip, then slid down the gape and swallowed
    const fruit = paperFruit()
    group.add(fruit.mesh)
    const grip = billGrip(variant)
    const tip = new THREE.Vector3(...grip.tip)
    const floorTip = new THREE.Vector3(...grip.floorTip)
    const floorMouth = new THREE.Vector3(...grip.floorMouth)
    applyPose(bones, eatPose(EAT_PICK, 0, undefined, variant), variant)
    group.updateMatrixWorld(true)
    const ground = tip.clone().applyMatrix4(attach[HEAD_BONE]!.matrixWorld)
    ground.y = fruit.radius * 0.92
    const dispose = () => {
      skin.dispose()
      fruit.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, wings, headAttach: attach[HEAD_BONE]!, jawAttach: attach[JAW_BONE]!, fruit: fruit.mesh, tip, floorTip, floorMouth, ground, dispose }
  }, [bird, variant, paper, flaps, look, tileLook, pivots, eyeScale])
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
    const amount: TucanAmount = { legs: v.legs ?? 1, head: v.head ?? 1, wings: v.wings ?? 1, tail: v.tail ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? anim.clip : 'walk'
    const fn = CLIPS[clip]!
    const time = freeze ? (at ?? 0) : anim.time
    const still = freeze && at === undefined
    const pose: TucanPose = still ? { ...FROZEN, headYaw: cfg.headYaw } : freeze ? fn(time, cfg.headYaw, undefined, variant) : fn(time, cfg.headYaw, amount, variant)
    applyPose(rig.bones, pose, variant)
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
    // the fruit, only while it eats: on the ground until the bill picks it, then in the bill's tip, then sliding down
    // the gape into the throat, then gone until the loop comes round
    const rate = freeze ? 1 : amount.rate
    const u = (((time * rate) % EAT) + EAT) % EAT
    const eating = clip === 'eat' && !still && u < EAT_SLIDE[1]
    rig.fruit.visible = eating
    if (eating) {
      if (u < EAT_PICK) rig.fruit.position.copy(rig.ground)
      else if (u < EAT_SLIDE[0]) {
        rig.group.worldToLocal(rig.fruit.position.copy(rig.tip).applyMatrix4(rig.headAttach.matrixWorld))
        rig.fruit.scale.setScalar(1)
      } else {
        // rolling down the lower mandible's floor into the throat
        const k = Math.min(1, (u - EAT_SLIDE[0]) / (EAT_SLIDE[1] - EAT_SLIDE[0]))
        rig.fruit.position.copy(rig.floorTip).lerp(rig.floorMouth, k * k).applyMatrix4(rig.jawAttach.matrixWorld)
        rig.group.worldToLocal(rig.fruit.position)
        rig.fruit.scale.setScalar(1 - 0.35 * k)
      }
      if (u < EAT_PICK) rig.fruit.scale.setScalar(1)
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
      <mesh ref={shadow} position={[-0.02, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[1.2, 0.7]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

/** The three kept variants (the user's picks: every shape in the alebrije colours): the panel's names. */
export const TUCAN_VARIANTS: { key: TucanVariant; label: string }[] = [
  { key: 'CC', label: 'Toco de fiesta (CC)' },
  { key: 'AC', label: 'Pico canoa, alebrije (AC)' },
  { key: 'BC', label: 'Tucancito, alebrije (BC)' },
]

export function TucanStage({
  view,
  variant,
  onVariant,
  freeze,
  paper,
  flaps,
  mesh = 'simple',
  knobs,
  clip,
  at,
}: {
  view: TucanView
  /** the kept variant: a shape (A real keel-billed, B toy, C fiesta toco) in the alebrije colours */
  variant: TucanVariant
  /** a variant picked in the panel (the route puts it in ?variant=) */
  onVariant: (v: TucanVariant) => void
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: TucanMesh
  knobs?: string
  /** the animation to start with (walk | idle | eat | flap | fence) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the standing pose */
  at?: number
}) {
  const cfg = VIEWS[view]
  const bg = cfg.bg ?? TUCAN_COLORS.bg
  const variants = useMemo<AnimVariants>(
    () => ({ options: TUCAN_VARIANTS, value: variant, onChange: (k) => onVariant(k as TucanVariant) }),
    [variant, onVariant],
  )
  const { controls: anim, panel } = useAnimControls(TUCAN_ANIM, { hidden: freeze, clip, variants })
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
        <TucanBody cfg={cfg} variant={variant} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} look={look} tileLook={tileLook} anim={anim} />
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
