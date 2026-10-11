// PROTOTYPE — la paloma on a plain stage (?view=side|threequarter|front|withfox|low, ?clip=walk|idle|eat|flap|coo,
// ?freeze=1, ?at=<s>: with freeze, the clip held at that time), with the animation panel. ?variant=AB|BB|CB — the three
// kept variants (round 1's three shapes in B's colours, each baked on its own; also picked in the panel, which swaps
// the model in place).
// Same paper, lights and eye as the gallina and the fox so they read as one world; `withfox` stands her next to the fox.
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
  FROZEN,
  HEAD_BONE,
  MESH_SIMPLIFY,
  PALETTE,
  type Paloma,
  type PalomaAmount,
  type PalomaPose,
  type PalomaVariant,
  REGIONS,
  type WingRig,
  applyPose,
  beakTip,
  blinkAt,
  bonePivots,
  cooPose,
  eatPose,
  flapPose,
  idlePose,
  palomaInk,
  palomaPaper,
  walkPose,
  wingRig,
} from './paloma'
import s from './Paloma.module.css'

export type PalomaView = 'side' | 'threequarter' | 'front' | 'withfox' | 'low'

interface ViewConfig {
  bg: string | null
  cam: V3
  target: V3
  fov: number
  /** where the paloma stands (world) and her heading (rad about y; 0 = bill toward +x) */
  bird: { pos: V3; yaw: number }
  fox: V3 | null
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

/** the eye's size on each shape's head: BB, the toy, bigger */
const EYE_SCALE: Record<PalomaVariant, number> = { AB: 0.3, BB: 0.42, CB: 0.3 }

/** The three kept variants (the user's picks): the panel's names. */
export const PALOMA_VARIANTS: { key: PalomaVariant; label: string }[] = [
  { key: 'AB', label: 'Real (AB)' },
  { key: 'BB', label: 'Juguete (BB)' },
  { key: 'CB', label: 'Fiesta (CB)' },
]

/**
 * A pigeon's eye: a slim grey-pink cere ring hugging the eyeball, an orange-red iris round a small black pupil, an
 * upper lid in the head's slate tucked up out of sight at rest that comes down to blink. Merged, half the segments,
 * front halves only.
 */
const eyeStyle = (scale: number, lid: string): EyeStyle => ({
  scale,
  mound: false,
  iris: 0.72,
  rim: 'pink',
  gaze: 'forward',
  rimColors: ['#7d6a72', '#d8b9c0'],
  rimTube: 0.004,
  rimRadius: 0.062,
  innerTube: 0,
  irisColor: '#e8582a',
  pupil: 0.4,
  pupilLift: 0.013,
  lid: { color: lid, cover: 0.12, depth: 1 },
  slide: 0.5,
  converge: 0.15,
  detail: 0.5,
  front: true,
})
/** the upper lid's turn over the eye (rad): at rest (turned up out of sight), and shut */
const LID_TURN = { open: -0.45, shut: 1.4 }

/** Square, tile-sized paper flaps at the silhouette only, sparse (see bodyFlaps in ./paloma.ts). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.12,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.028, length: 0.032, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this (the eyes sit high on the head's sides,
 * so the far one still shows over the crown from three-quarter and above) */
const EYE_HIDE = -0.3

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }

/** the views (bg null: the page's background) */
const VIEWS: Record<PalomaView, ViewConfig> = {
  side: { bg: null, cam: [-0.06, 0.36, 2.45], target: [-0.06, 0.3, 0], fov: 30, bird: AT_ORIGIN, fox: null, headYaw: 0 },
  threequarter: { bg: null, cam: [1.5, 0.9, -1.68], target: [-0.04, 0.29, 0], fov: 30, bird: AT_ORIGIN, fox: null, headYaw: -0.15 },
  front: { bg: null, cam: [2.4, 0.58, 0], target: [0, 0.31, 0], fov: 30, bird: AT_ORIGIN, fox: null, headYaw: 0 },
  low: { bg: null, cam: [1.3, 0.2, 1.3], target: [0.1, 0.22, 0], fov: 30, bird: AT_ORIGIN, fox: null, headYaw: 0 },
  // the gallina's withfox framing, so the farm birds read at the same scale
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

/** A scatter of paper seed round (x, z) on the ground: small flattened rounded lumps in yellows, creams and browns,
 * one draw call. */
function seedScatter(x: number, z: number) {
  const colors = ['#f2c230', '#e9b24a', '#f6e2a0', '#b9824a', '#f3e6c0']
  let seed = 7
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  const parts: THREE.BufferGeometry[] = []
  const c = new THREE.Color()
  for (let i = 0; i < 24; i++) {
    const g = new THREE.SphereGeometry(1, 6, 4)
    const r = 0.0075 + rand() * 0.004
    g.scale(r * (1.3 + rand() * 0.4), r * 0.6, r)
    g.rotateY(rand() * Math.PI)
    const a = rand() * Math.PI * 2
    const d = Math.sqrt(rand()) * 0.09
    g.translate(x + Math.cos(a) * d * 1.1, r * 0.5, z + Math.sin(a) * d)
    c.set(colors[i % colors.length]!)
    const col = new Float32Array(g.attributes.position!.count * 3)
    for (let v = 0; v < col.length; v += 3) col.set([c.r, c.g, c.b], v)
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    g.deleteAttribute('uv')
    parts.push(g)
  }
  const geo = mergeGeometries(parts)!
  for (const p of parts) p.dispose()
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }))
  return {
    mesh,
    dispose: () => {
      geo.dispose()
      ;(mesh.material as THREE.Material).dispose()
    },
  }
}

function palomaSkin(bird: Paloma, paper: PaperMode, strips: StripLook, tiles: TileLook, eyeScale: number) {
  const colors = palomaPaper()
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
  const { material, texture } = tileMaterial(bird.tiles, tiles, colors, { bare: BARE, ink: palomaInk(), bias: true, shade: true, line: true })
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
const PALOMA_ANIM: AnimSpec = {
  pinata: 'paloma',
  clips: [
    { key: 'walk', label: 'Walk (head-bob)' },
    { key: 'idle', label: 'Idle (preen, ruffle)' },
    { key: 'eat', label: 'Peck seed (eat)' },
    { key: 'flap', label: 'Flap wings' },
    { key: 'coo', label: 'Courtship coo' },
  ],
  duration: 7.2,
  channels: [
    { key: 'legs', label: 'Legs', value: 1, only: ['walk', 'coo'] },
    { key: 'head', label: 'Head & neck', value: 1 },
    { key: 'wings', label: 'Wings', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'bob', label: 'Body', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

type ClipFn = (t: number, headYaw: number, a: PalomaAmount | undefined, v: PalomaVariant) => PalomaPose
const CLIPS: Record<string, ClipFn> = {
  walk: walkPose,
  idle: (t, y, a) => idlePose(t, y, a),
  eat: eatPose,
  flap: (t, y, a) => flapPose(t, y, a),
  coo: (t, y, a) => cooPose(t, y, a),
}

export type PalomaMesh = 'simple' | 'full'

interface BodyProps {
  cfg: ViewConfig
  variant: PalomaVariant
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

function PalomaBody({ mesh, ...props }: BodyProps & { mesh: PalomaMesh }) {
  const bird = useBaked('paloma', props.variant, EYE_SCALE[props.variant], OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  // (a variant picked in the panel: the last model stays up, posed as its own shape, until the new one has baked)
  const last = useRef<{ bird: Paloma; variant: PalomaVariant } | null>(null)
  if (bird) last.current = { bird, variant: props.variant }
  const shown = last.current
  return shown ? <PalomaModel {...props} variant={shown.variant} bird={shown.bird} /> : null
}

function PalomaModel({ cfg, variant, freeze, at, bird, paper, flaps, look, tileLook, anim }: BodyProps & { bird: Paloma }) {
  const eyeScale = EYE_SCALE[variant]
  const pivots = useMemo(() => bonePivots(variant), [variant])
  const EYE = useMemo(() => {
    const [r, g, b] = PALETTE.colors.head
    return eyeStyle(eyeScale, `rgb(${r},${g},${b})`)
  }, [eyeScale])
  const rig = useMemo(() => {
    const skin = palomaSkin(bird, paper, look, tileLook, eyeScale)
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
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: bird.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    // the wings: each an arm hinged on the body (its folded rest pose undone, so it turns in its own open frame) and a
    // hand hinged on the arm's wrist (see wingRig)
    const f = bird.wings.fold
    const unfold = new THREE.Quaternion(...bird.wings.foldQ).invert()
    const wings = ([0, 1] as const).map((side) => {
      const m = side ? -1 : 1
      const arm = new THREE.Group()
      const undo = new THREE.Group()
      undo.quaternion.set(unfold.x * m, unfold.y * m, unfold.z, unfold.w)
      const armMesh = new THREE.Mesh(bird.wings.pieces[side * 2], skin.wings)
      armMesh.position.set(-f[0], -f[1], -f[2] * m)
      undo.add(armMesh)
      const hand = new THREE.Group()
      const handMesh = new THREE.Mesh(bird.wings.pieces[side * 2 + 1], skin.wings)
      handMesh.position.set(0, 0, -bird.wings.arm * m)
      hand.add(handMesh)
      arm.add(undo, hand)
      attach[BODY_BONE]!.add(arm)
      const w: WingRig = { armPos: new THREE.Vector3(), armQ: new THREE.Quaternion(), handPos: new THREE.Vector3(), handQ: new THREE.Quaternion() }
      return { side, arm, hand, at: w }
    })
    const group = new THREE.Group()
    group.add(body, ...shells, ...flapMeshes)
    // where the bill meets the ground at the bottom of a peck (the peck's pose put on the rig once): the seed goes there
    applyPose(bones, eatPose(0.74, 0, undefined, variant), variant)
    group.updateMatrixWorld(true)
    const tip = new THREE.Vector3(...beakTip(variant)).applyMatrix4(attach[HEAD_BONE]!.matrixWorld)
    const seed = seedScatter(tip.x + 0.005, 0)
    const dispose = () => {
      skin.dispose()
      seed.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, wings, headAttach: attach[HEAD_BONE]!, seed: seed.mesh, dispose }
  }, [bird, paper, flaps, look, tileLook, pivots, variant, eyeScale])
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
      g.visible = w.to.dot(w.n) > EYE_HIDE
    })
  }
  const updateLids = (shut: number) => {
    for (const lid of lidGroups.current) if (lid) lid.rotation.x = LID_TURN.open + (LID_TURN.shut - LID_TURN.open) * shut
  }

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount: PalomaAmount = { legs: v.legs ?? 1, head: v.head ?? 1, wings: v.wings ?? 1, tail: v.tail ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? anim.clip : 'walk'
    const fn = CLIPS[clip]!
    const time = freeze ? (at ?? 0) : anim.time
    const pose: PalomaPose = freeze ? (at === undefined ? { ...FROZEN, headYaw: cfg.headYaw } : fn(at, cfg.headYaw, undefined, variant)) : fn(anim.time, cfg.headYaw, amount, variant)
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
    updateLids(freeze && at === undefined ? 0 : blinkAt(time))
    // the seed, only while she pecks (not under the frozen standing pose)
    rig.seed.visible = clip === 'eat' && !(freeze && at === undefined)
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
      <primitive object={rig.seed} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, a new variant) would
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
      <mesh ref={shadow} position={[-0.06, 0.002, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[0.95, 0.55]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

export function PalomaStage({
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
  cam,
  target,
}: {
  view: PalomaView
  variant: PalomaVariant
  /** a variant picked in the panel (the route puts it in ?variant=) */
  onVariant: (v: PalomaVariant) => void
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: PalomaMesh
  knobs?: string
  /** the animation to start with (walk | idle | eat | flap | coo) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the standing pose */
  at?: number
  /** a camera and its target overriding the view's (close-ups of an open mouth or wing from any angle) */
  cam?: V3
  target?: V3
}) {
  const cfg = useMemo(() => ({ ...VIEWS[view], ...(cam ? { cam } : {}), ...(target ? { target } : {}) }), [view, cam, target])
  const bg = cfg.bg ?? PALETTE.bg
  const variants = useMemo<AnimVariants>(
    () => ({ options: PALOMA_VARIANTS, value: variant, onChange: (k) => onVariant(k as PalomaVariant) }),
    [variant, onVariant],
  )
  const { controls: anim, panel } = useAnimControls(PALOMA_ANIM, { hidden: freeze, clip, variants })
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
      {/* (no variant in the key: picking one swaps the model inside the running canvas) */}
      <Canvas key={`${view}-${paper}-${knobs}-${cfg.cam.join()}-${cfg.target.join()}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <PalomaBody cfg={cfg} variant={variant} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} look={look} tileLook={tileLook} anim={anim} />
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
