// PROTOTYPE — el águila on a plain stage (?view=side|threequarter|front|withfox|low, ?clip=walk|idle|eat|flap|mantle,
// ?freeze=1, ?at=<s>: with freeze, the clip held at that time), with the animation panel. ?variant=AA|CC picks the kept
// variant (AA the golden eagle in its browns, CC the harpy in alebrije colours); each bakes on its own, and the panel's
// Variant menu picks it too, swapping the model in place.
// Same paper, lights and eye as the zopilote and the fox so they read as one world; `withfox` stands it next to the fox.
// ?paper=relief (default) | tiles | strips; ?flaps=1|0; ?knobs=…; ?mesh=simple (default) | full.
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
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
  FROZEN,
  HEAD_BONE,
  MESH_SIMPLIFY,
  PALETTES,
  REGIONS,
  HOLD,
  TORN_SHOWS,
  type WingRig,
  type Aguila,
  type AguilaAmount,
  type AguilaPose,
  type AguilaShape,
  type AguilaVariant,
  aguilaInk,
  aguilaPaper,
  applyPose,
  beakTip,
  blinkAt,
  bonePivots,
  eatPose,
  eyeSize,
  flapPose,
  idlePose,
  mantlePose,
  paletteOf,
  setShape,
  shapeOf,
  walkPose,
  wingArm,
  wingFoldQ,
  wingRig,
} from './aguila'
import s from './Aguila.module.css'

export type AguilaView = 'side' | 'threequarter' | 'front' | 'withfox' | 'low'

interface ViewConfig {
  bg: string | null
  cam: V3
  target: V3
  fov: number
  /** where the aguila stands (world) and its heading (rad about y; 0 = bill toward +x) */
  bird: { pos: V3; yaw: number }
  fox: V3 | null
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

/** the eye's size (a shape scales it: eyeSize) — small and cool under the brow, a predator's */
const EYE_SCALE = 0.3

/**
 * A small cool eye (a slim charcoal rim, an amber-brown iris filling it, a mid pupil), flush under the brow shelf, with
 * an upper lid in the face's colour that sits a little low at rest (cover 0.28: the stern, hooded look) and comes down
 * to blink; level, never cute. Merged, half the segments, front halves only.
 */
const eyeStyle = (scale: number, lid: string, iris: string, ball: string): EyeStyle => ({
  scale,
  mound: false,
  iris: 0.86,
  rim: 'pink',
  gaze: 'forward',
  rimColors: ['#2a2426', '#5a5254'],
  rimTube: 0.0034,
  rimRadius: 0.062,
  innerTube: 0,
  irisColor: iris,
  pupil: 0.42,
  pupilLift: 0.008,
  ball,
  lid: { color: lid, cover: 0.28, depth: 1 },
  slide: 0.5,
  converge: 0.2,
  detail: 0.5,
  front: true,
})
/** the upper lid's turn over the eye (rad): at rest (a little heavy), and shut */
const LID_TURN = { open: -0.3, shut: 1.4 }

/** Square, tile-sized paper flaps at the silhouette only, sparse (see FLAP_KEEP in ./aguila.ts). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.12,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this */
const EYE_HIDE = -0.2

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }

/** the views (bg null: the palette's background) */
const VIEWS: Record<AguilaView, ViewConfig> = {
  side: { bg: null, cam: [-0.04, 0.68, 4.7], target: [-0.04, 0.6, 0], fov: 30, bird: AT_ORIGIN, fox: null, headYaw: 0 },
  threequarter: { bg: null, cam: [2.95, 1.75, -3.2], target: [-0.02, 0.6, 0], fov: 30, bird: AT_ORIGIN, fox: null, headYaw: -0.15 },
  front: { bg: null, cam: [4.6, 1.05, 0], target: [0, 0.62, 0], fov: 30, bird: AT_ORIGIN, fox: null, headYaw: 0 },
  low: { bg: null, cam: [2.3, 0.35, 2.3], target: [0.2, 0.45, 0], fov: 30, bird: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#8ec9f0',
    cam: [2.1, 2.2, -4.6],
    target: [-0.62, 0.7, -0.95],
    fov: 39,
    bird: { pos: [0.45, 0, -0.5], yaw: 0 },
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

/** A crumpled sheet of tissue paper (w × h, a few creases, heaped up in the middle by `hump`), its two faces in two
 * colours: the scrap the águila holds under a foot and tears at, and the bit it tears off. Lies in x, z (y up). */
function paperScrap(w: number, h: number, seed: number, front: string, back: string, hump = 0) {
  const g = new THREE.PlaneGeometry(w, h, 8, 6)
  g.rotateX(-Math.PI / 2)
  const pos = g.attributes.position as THREE.BufferAttribute
  let r = seed
  const rand = () => ((r = (r * 16807) % 2147483647) - 1) / 2147483646
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    // creases and a corner curled up
    const curl = Math.max(0, x / w + z / h) ** 2 * 0.35 * Math.min(w, h)
    const heap = hump * Math.max(0, 1 - (2 * x / w) ** 2) * Math.max(0, 1 - (2 * z / h) ** 2)
    pos.setY(i, 0.004 + (rand() - 0.5) * 0.008 + curl + heap * (0.8 + 0.4 * rand()))
    pos.setX(i, x + (rand() - 0.5) * 0.006)
  }
  g.computeVertexNormals()
  const group = new THREE.Group()
  const a = new THREE.MeshStandardMaterial({ color: front, roughness: 0.9, side: THREE.FrontSide })
  const b = new THREE.MeshStandardMaterial({ color: back, roughness: 0.9, side: THREE.BackSide })
  group.add(new THREE.Mesh(g, a), new THREE.Mesh(g, b))
  return {
    group,
    dispose: () => {
      g.dispose()
      a.dispose()
      b.dispose()
    },
  }
}

function aguilaSkin(bird: Aguila, palette: AguilaShape, paper: PaperMode, strips: StripLook, tiles: TileLook, eyeScale: number) {
  const colors = aguilaPaper(palette)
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
  const { material, texture } = tileMaterial(bird.tiles, tiles, colors, { bare: BARE, ink: aguilaInk(palette), bias: true, shade: true, line: true })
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
const AGUILA_ANIM: AnimSpec = {
  pinata: 'aguila',
  clips: [
    { key: 'walk', label: 'Walk (deliberate stride)' },
    { key: 'idle', label: 'Idle (sharp looks, rouse)' },
    { key: 'eat', label: 'Tear a scrap (eat)' },
    { key: 'flap', label: 'Flap wings' },
    { key: 'mantle', label: 'Mantle and cry' },
  ],
  duration: 7.6,
  channels: [
    { key: 'legs', label: 'Legs', value: 1, only: ['walk', 'eat', 'mantle'] },
    { key: 'head', label: 'Head & neck', value: 1 },
    { key: 'wings', label: 'Wings', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'bob', label: 'Body', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

type ClipFn = (t: number, headYaw: number, a: AguilaAmount | undefined) => AguilaPose
const CLIPS: Record<string, ClipFn> = {
  walk: walkPose,
  idle: idlePose,
  eat: eatPose,
  flap: flapPose,
  mantle: mantlePose,
}

/** The panel's Variant menu. */
const VARIANT_OPTIONS: { key: AguilaVariant; label: string }[] = [
  { key: 'AA', label: 'AA · Águila real (golden eagle browns)' },
  { key: 'CC', label: 'CC · Arpía (alebrije harpy)' },
]

/** the scrap it tears at */
const SCRAP_COLOUR = '#7ccfe8'

export type AguilaMesh = 'simple' | 'full'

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

interface Pick {
  shape: AguilaShape
  palette: AguilaShape
}

function AguilaBody({ mesh, variant, ...props }: BodyProps & { variant: AguilaVariant; mesh: AguilaMesh }) {
  const baked = useBaked('aguila', variant, EYE_SCALE, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  // (a variant picked in the panel: the last model stays up until the new one has baked)
  const last = useRef<{ bird: Aguila; variant: AguilaVariant } | null>(null)
  if (baked && last.current?.bird !== baked) last.current = { bird: baked, variant }
  const shown = last.current
  return shown ? <AguilaModel {...props} bird={shown.bird} shape={shapeOf(shown.variant)} palette={paletteOf(shown.variant)} /> : null
}

function AguilaModel({ cfg, shape, palette, freeze, at, bird, paper, flaps, look, tileLook, anim }: BodyProps & Pick & { bird: Aguila }) {
  // the pose functions read the shape (one per page)
  setShape(shape)
  const eyeScale = EYE_SCALE
  const pivots = useMemo(() => bonePivots(shape), [shape])
  const EYE = useMemo(() => {
    const c = PALETTES[palette]
    const [r, g, b] = c.colors.face
    return eyeStyle(eyeScale * eyeSize(shape), `rgb(${Math.round(r * 0.9)},${Math.round(g * 0.9)},${Math.round(b * 0.9)})`, c.iris, c.ball)
  }, [eyeScale, shape, palette])
  const rig = useMemo(() => {
    setShape(shape)
    const skin = aguilaSkin(bird, palette, paper, look, tileLook, eyeScale)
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
    // hand hinged on the arm's wrist (see wingRig); each piece's trailing-edge flaps ride a group at its mesh's place
    const f = bird.wings.fold
    const unfold = wingFoldQ(shape).invert()
    const arm0 = wingArm(shape)
    const wingFlapSets: { flaps: Aguila['flaps'][number]; look: typeof OUTLINE.look; parent: THREE.Object3D }[] = []
    const wings = ([0, 1] as const).map((side) => {
      const m = side ? -1 : 1
      const arm = new THREE.Group()
      const undo = new THREE.Group()
      undo.quaternion.set(unfold.x * m, unfold.y * m, unfold.z, unfold.w)
      const armMesh = new THREE.Mesh(bird.wings.pieces[side * 2], skin.wings)
      armMesh.position.set(-f[0], -f[1], -f[2] * m)
      const armAt = new THREE.Group()
      armAt.position.copy(armMesh.position)
      undo.add(armMesh, armAt)
      const hand = new THREE.Group()
      const handMesh = new THREE.Mesh(bird.wings.pieces[side * 2 + 1], skin.wings)
      handMesh.position.set(0, 0, -arm0 * m)
      const handAt = new THREE.Group()
      handAt.position.copy(handMesh.position)
      hand.add(handMesh, handAt)
      arm.add(undo, hand)
      attach[BODY_BONE]!.add(arm)
      if (flaps) {
        wingFlapSets.push({ flaps: bird.wings.flaps[side * 2]!, look: OUTLINE.look, parent: armAt })
        wingFlapSets.push({ flaps: bird.wings.flaps[side * 2 + 1]!, look: OUTLINE.look, parent: handAt })
      }
      const w: WingRig = { armPos: new THREE.Vector3(), armQ: new THREE.Quaternion(), handPos: new THREE.Vector3(), handQ: new THREE.Quaternion() }
      return { side, arm, hand, at: w }
    })
    const flapMeshes = flaps ? riggedFlaps([...bones.map((_, i) => ({ flaps: bird.flaps[i]!, look: OUTLINE.look, parent: attach[i]! })), ...wingFlapSets]) : []
    const group = new THREE.Group()
    group.add(body, ...shells, ...flapMeshes)
    // the scrap: under the holding (left) foot and the bill's bite (the eat pose put on the rig once)
    applyPose(bones, eatPose(0.95, 0, undefined))
    group.updateMatrixWorld(true)
    const tipAt = beakTip()
    const tip = new THREE.Vector3(...tipAt).applyMatrix4(attach[HEAD_BONE]!.matrixWorld)
    const foot = new THREE.Vector3(...pivots[13]!).applyMatrix4(attach[13]!.matrixWorld)
    // a heap from just under the holding foot's toes to just past the bill's tip, as high as the bite
    const from = foot.x + 0.02
    const to = tip.x + 0.05
    const scrap = paperScrap(Math.max(0.2, to - from), 0.18, 7, SCRAP_COLOUR, '#fbf3e4', Math.max(0.02, tip.y - 0.03))
    scrap.group.position.set((from + to) / 2, 0, (tip.z + foot.z) / 2)
    // the torn bit, held across the bill's tip (rides the head)
    const torn = paperScrap(0.07, 0.045, 3, SCRAP_COLOUR, '#fbf3e4')
    torn.group.position.set(tipAt[0] - 0.01, tipAt[1] - 0.012, tipAt[2])
    torn.group.rotation.set(Math.PI / 2, 0.3, 0.2)
    attach[HEAD_BONE]!.add(torn.group)
    const dispose = () => {
      skin.dispose()
      scrap.dispose()
      torn.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, wings, headAttach: attach[HEAD_BONE]!, scrap: scrap.group, torn: torn.group, dispose }
  }, [bird, paper, flaps, look, tileLook, pivots, shape, palette, eyeScale])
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
  const shadowRoot = useRef<THREE.Group>(null)
  useFrame((state, dt) => {
    setShape(shape)
    advance(anim, dt)
    const v = anim.values
    const amount: AguilaAmount = { legs: v.legs ?? 1, head: v.head ?? 1, wings: v.wings ?? 1, tail: v.tail ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? anim.clip : 'walk'
    const fn = CLIPS[clip]!
    const time = freeze ? (at ?? 0) : anim.time
    const pose: AguilaPose = freeze ? (at === undefined ? { ...FROZEN, headYaw: cfg.headYaw } : fn(at, cfg.headYaw, undefined)) : fn(anim.time, cfg.headYaw, amount)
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
    updateLids(freeze && at === undefined ? 0 : blinkAt(time))
    // the scrap, only while it eats (not under the frozen standing pose); the torn bit from the first tug to the gulp
    const eating = clip === 'eat' && !(freeze && at === undefined)
    rig.scrap.visible = eating
    const u = (((time * (freeze ? 1 : amount.rate)) % EAT) + EAT) % EAT
    rig.torn.visible = eating && u > TORN_SHOWS[0] && u < TORN_SHOWS[1]
    if (shadow.current) {
      const k = 1 - pose.bob * 2 - pose.hop
      shadow.current.scale.set(k, k, k)
    }
    if (shadowRoot.current) shadowRoot.current.position.x = pose.lunge
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.bird.pos} rotation-y={cfg.bird.yaw}>
      <primitive object={rig.group} />
      <primitive object={rig.scrap} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, a new shape) would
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
      <group ref={shadowRoot}>
        <mesh ref={shadow} position={[-0.06, 0.003, 0]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[1.5, 1.0]} />
          <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
        </mesh>
      </group>
    </group>
  )
}

const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

export function AguilaStage({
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
  view: AguilaView
  variant: AguilaVariant
  /** a variant picked in the panel (the route puts it in ?variant=) */
  onVariant: (v: AguilaVariant) => void
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: AguilaMesh
  knobs?: string
  /** the animation to start with (walk | idle | eat | flap | mantle) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the standing pose */
  at?: number
}) {
  const cfg = VIEWS[view]
  const bg = cfg.bg ?? PALETTES[paletteOf(variant)].bg
  const menus = useMemo<AnimVariants[]>(
    () => [{ label: 'Variant', options: VARIANT_OPTIONS, value: variant, onChange: (k) => onVariant(k as AguilaVariant) }],
    [variant, onVariant],
  )
  const { controls: anim, panel } = useAnimControls(AGUILA_ANIM, { hidden: freeze, clip, variants: menus })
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
      <Canvas key={`${view}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <AguilaBody cfg={cfg} variant={variant} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} look={look} tileLook={tileLook} anim={anim} />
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
