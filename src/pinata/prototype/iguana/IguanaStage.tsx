// PROTOTYPE — la iguana on a plain stage (?view=side|threequarter|front|withfox|face, ?variant=CC|AB|BB|CB|BC|AC (the
// six kept variants: a shape, then its colours; each baked on its own, also picked in the panel, which swaps the model
// in place), ?clip=walk|idle|eat|display, ?freeze=1, ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and
// ?target=x,y,z: any camera), with the animation panel.
// Same paper, lights and eye as the fox, the burro and the cocodrilo so they read as one world; `withfox` sets it beside
// the fox. ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips
// (../paper/stripPaper.ts); ?flaps=1|0 turns the silhouette flaps on or off (default: on, except with strips).
// ?mesh=simple (default: the thinned body) | full (the mesher's whole grid).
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
import { FOX_OUTLINE } from '../burro/BurroStage'
import {
  BARE_REGIONS,
  BONE_PARENT,
  BONES,
  EAT_FLOWER,
  FROZEN,
  HEAD_BONE,
  HEAD_INK,
  type Iguana,
  type IguanaAmount,
  type IguanaShape,
  type IguanaVariant,
  IGUANA_AMOUNT,
  IGUANA_PAPER,
  JAW_BONE,
  JAW_INK,
  MESH_SIMPLIFY,
  REGIONS,
  SIZE,
  applyPose,
  displayPose,
  eatPose,
  idlePose,
  paletteOf,
  shapeOf,
  walkPose,
} from './iguana'
import s from './Iguana.module.css'

export type IguanaView = 'side' | 'threequarter' | 'front' | 'withfox' | 'face'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the iguana stands (world) and its heading (rad about y; 0 = snout toward +x) */
  at: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
  /** the frozen pose's head turn for this camera */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the claws (the mouth and nostrils are ink) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

/** each shape's eye size: small, cool reptile eyes on A and C; the toy's big */
const EYE_SCALE: Record<IguanaShape, number> = { A: 0.5 * SIZE, B: 0.72 * SIZE, C: 0.5 * SIZE }

/** The six kept variants (the user's picks: a shape, then the colours it wears): the panel's names. */
export const IGUANA_VARIANTS: { key: IguanaVariant; label: string }[] = [
  { key: 'CC', label: 'Garrobo de fiesta (CC)' },
  { key: 'AB', label: 'Iguana verde, menta (AB)' },
  { key: 'BB', label: 'Iguanita juguete (BB)' },
  { key: 'CB', label: 'Garrobo, menta (CB)' },
  { key: 'BC', label: 'Iguanita, alebrije (BC)' },
  { key: 'AC', label: 'Iguana verde, alebrije (AC)' },
]
/**
 * A reptile's eye: a gold iris filling most of the eyeball, a dark round pupil, one slim rim a shade darker than the
 * skin, looking ahead, a level lid in the skin's colour hooding the iris's top a little (cool, calm) that comes down to
 * blink. Half the segments, front halves only, merged.
 */
const eyeStyle = (scale: number, variant: IguanaVariant): EyeStyle => {
  const e = paletteOf(variant).eye
  return {
    scale,
    mound: false,
    iris: 0.84,
    pupil: 0.42,
    lid: { color: e.lid, cover: 0.22, depth: 1 },
    rim: 'pink',
    gaze: 'forward',
    rimColors: [e.rim, e.rim],
    rimTube: 0.0042,
    rimRadius: 0.058,
    innerTube: 0,
    irisColor: e.iris,
    slide: 0.4,
    detail: 0.5,
    front: true,
  }
}
/** the upper lid's turn over the eye (rad): at rest (the hood), and shut */
const LID_TURN = { open: -0.04, shut: 1.4 }
/** The blinks: every 3–4 s at uneven gaps with the odd double blink, over one BLINK_PERIOD (s, repeating). */
const BLINKS = [1.3, 4.6, 8.1, 8.42, 11.6]
const BLINK_PERIOD = 14
const BLINK = { close: 0.08, hold: 0.05, open: 0.15 }
/** how shut the eyes are at time t (0 open … 1 shut) */
function blinkAt(t: number): number {
  const u = ((t % BLINK_PERIOD) + BLINK_PERIOD) % BLINK_PERIOD
  let shut = 0
  for (const b of BLINKS) {
    const d = u - b
    if (d < 0 || d > BLINK.close + BLINK.hold + BLINK.open) continue
    const k = d < BLINK.close ? d / BLINK.close : d < BLINK.close + BLINK.hold ? 1 : 1 - (d - BLINK.close - BLINK.hold) / BLINK.open
    shut = Math.max(shut, k * k * (3 - 2 * k))
  }
  return shut
}

/** A membrane at the mouth's side shows only while the camera isn't on its side of the head (the cocodrilo's) */
const CHEEK_HIDE = 0.15
const TOOTH_LOOK = { color: '#fcf6e6', roughness: 0.62 }

/** Square, tile-sized paper flaps at the silhouette only (on the crest and the dewlap's edge: see bodyFlaps). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this (the eyes sit on the head's sides, under
 * the brows, and still show past the snout from the front and three-quarter views) */
const EYE_HIDE = -0.2

/** where each shape's middle is (x), so the views frame it, and its head (x, y) for the face view; its length's
 * framing (× the views' distance) */
const FRAME: Record<IguanaShape, { mid: number; head: [number, number]; zoom: number }> = {
  A: { mid: -0.82 * SIZE, head: [0.72 * SIZE, 0.33 * SIZE], zoom: SIZE },
  B: { mid: -0.22 * SIZE, head: [0.6 * SIZE, 0.35 * SIZE], zoom: 0.7 * SIZE },
  C: { mid: -0.82 * SIZE, head: [0.72 * SIZE, 0.33 * SIZE], zoom: SIZE },
}
const BG = '#eef3e2'

function viewsFor(shape: IguanaShape): Record<IguanaView, ViewConfig> {
  const F = FRAME[shape]
  const z = F.zoom
  const at = { pos: [-F.mid, 0, 0] as V3, yaw: 0 }
  const hx = F.head[0] - F.mid
  const hy = F.head[1]
  return {
    side: { bg: BG, cam: [0, 0.3 + 0.6 * z, 5.5 * z], target: [0, 0.3, 0], fov: 30, at, fox: null, headYaw: 0.1 },
    threequarter: { bg: BG, cam: [3.3 * z, 0.3 + 1.7 * z, 3.4 * z], target: [0.3 * z, 0.18, 0], fov: 30, at, fox: null, headYaw: 0.15 },
    front: { bg: BG, cam: [hx + 1.9 * Math.max(z, 0.85 * SIZE), hy + 0.4, 0], target: [hx - 0.3, hy - 0.1, 0], fov: 30, at, fox: null, headYaw: 0 },
    face: { bg: BG, cam: [hx + 0.62 * SIZE, hy + 0.2 * SIZE, 0.62 * SIZE], target: [hx + 0.02, hy - 0.05, 0], fov: 30, at, fox: null, headYaw: 0.15 },
    withfox: {
      bg: '#8ec9f0',
      cam: [-0.2, 2.0, 10.6],
      target: [-0.2, 0.55, 0],
      fov: 34,
      // at the same depth, side by side, both facing the same way: the fox a little ahead of the iguana's snout
      at: { pos: [0.1 - F.head[0] - 0.2, 0, 0], yaw: 0 },
      fox: [2.4, 0, 0],
      headYaw: 0.15,
    },
  }
}

/** Soft round shadow texture (radial falloff). */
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

/** The body paper: the tile mosaic (flat or with relief), or the strip paper with its shells. */
function iguanaSkin(m: Iguana, variant: IguanaVariant, paper: PaperMode, strips: StripLook, tiles: TileLook, eye: EyeStyle) {
  if (paper === 'strips') {
    const keepOff = m.eyes.map((e) => ({ p: e.p, r: 0.085 * eye.scale }))
    const p = stripPaper(m.tiles, strips, IGUANA_PAPER(variant), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, jaw: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(m.tiles, tiles, IGUANA_PAPER(variant), { bare: BARE, ink: HEAD_INK, shade: true, bias: true, line: true })
  const jaw = tileMaterial(m.tiles, tiles, IGUANA_PAPER(variant), { bare: BARE, ink: JAW_INK, shade: true, bias: true, line: true })
  return {
    material: material as THREE.Material,
    jaw: jaw.material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      for (const m2 of [material, jaw.material]) m2.dispose()
      for (const t of [texture, jaw.texture]) t.dispose()
    },
  }
}

/** A paper hibiscus on a short stem for the eat clip: five red petals cupped round a dark heart and a yellow stamen
 * column, two leaves at the foot. Built with its bloom's centre at the origin, the stem running down `stem` to the
 * ground, the bloom turned toward −x (toward the iguana). One petal is its own mesh (`petal`), torn off by the bite. */
export function paperHibiscus(stem: number) {
  const group = new THREE.Group()
  const red = new THREE.MeshStandardMaterial({ color: '#e8264e', roughness: 0.9, side: THREE.DoubleSide })
  const heart = new THREE.MeshStandardMaterial({ color: '#8a0c2c', roughness: 0.9 })
  const yellow = new THREE.MeshStandardMaterial({ color: '#fbcc1e', roughness: 0.9 })
  const green = new THREE.MeshStandardMaterial({ color: '#3f9a3a', roughness: 0.9, side: THREE.DoubleSide })
  const petalGeo = new THREE.SphereGeometry(1, 12, 8)
  petalGeo.scale(0.042, 0.006, 0.03)
  petalGeo.translate(0.04, 0, 0)
  const bloom = new THREE.Group()
  // the bloom's axis toward −x and a little up
  bloom.rotation.z = Math.PI / 2 - 0.5
  const petals: THREE.Mesh[] = []
  for (let i = 0; i < 5; i++) {
    const p = new THREE.Mesh(petalGeo, red)
    p.rotation.z = 0.45
    const holder = new THREE.Group()
    holder.rotation.y = (i / 5) * Math.PI * 2
    holder.add(p)
    bloom.add(holder)
    petals.push(p)
  }
  const heartGeo = new THREE.SphereGeometry(0.018, 10, 6)
  heartGeo.scale(1, 0.4, 1)
  bloom.add(new THREE.Mesh(heartGeo, heart))
  const stamenGeo = new THREE.CylinderGeometry(0.0035, 0.0035, 0.06, 6)
  stamenGeo.translate(0, 0.03, 0)
  bloom.add(new THREE.Mesh(stamenGeo, yellow))
  const tipGeo = new THREE.SphereGeometry(0.008, 8, 6)
  const tip = new THREE.Mesh(tipGeo, yellow)
  tip.position.y = 0.062
  bloom.add(tip)
  group.add(bloom)
  const stemGeo = new THREE.CylinderGeometry(0.006, 0.008, stem, 6)
  stemGeo.translate(0, -stem / 2, 0)
  group.add(new THREE.Mesh(stemGeo, green))
  const leafGeo = new THREE.SphereGeometry(1, 10, 6)
  leafGeo.scale(0.07, 0.006, 0.03)
  leafGeo.translate(0.06, 0, 0)
  for (const [yaw, tilt] of [
    [0.6, 0.35],
    [2.9, 0.25],
  ] as const) {
    const leaf = new THREE.Mesh(leafGeo, green)
    leaf.position.y = -stem + 0.02
    leaf.rotation.set(0, yaw, tilt)
    group.add(leaf)
  }
  // the torn petal, carried in the mouth while it chews (placed by the stage)
  const torn = new THREE.Mesh(petalGeo, red)
  const dispose = () => {
    for (const g of [petalGeo, heartGeo, stamenGeo, tipGeo, stemGeo, leafGeo]) g.dispose()
    for (const m of [red, heart, yellow, green]) m.dispose()
  }
  return { group, petal: petals[0]!, torn, dispose }
}

/** The animation panel: which clip, and how much of each motion. */
const IGUANA_ANIM: AnimSpec = {
  pinata: 'iguana',
  clips: [
    { key: 'walk', label: 'Walk' },
    { key: 'idle', label: 'Idle' },
    { key: 'eat', label: 'Eat (hibiscus)' },
    { key: 'display', label: 'Head-bob display' },
  ],
  duration: 6.5,
  channels: [
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'body', label: 'Body S-bend', value: 1, only: ['walk', 'idle', 'eat'] },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'jaw', label: 'Jaw', value: 1, only: ['idle', 'eat'] },
    { key: 'dewlap', label: 'Dewlap', value: 1, only: ['display'] },
    { key: 'bob', label: 'Body bob', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

const CLIPS = { walk: walkPose, idle: idlePose, eat: eatPose, display: displayPose } as const
/** the tongue's flick: its tip travels this far forward out of the mouth */
const TONGUE_TRAVEL = 0.13
/** the flower's stem below the bloom, and the bloom's place past the bite (along the head's forward, world) */
const FLOWER = { ahead: 0.035 }

export type IguanaMesh = 'simple' | 'full'

interface BodyProps {
  cfg: ViewConfig
  variant: IguanaVariant
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

function IguanaBody({ mesh, ...props }: BodyProps & { mesh: IguanaMesh }) {
  const m = useBaked('iguana', props.variant, EYE_SCALE[shapeOf(props.variant)], OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  // (a variant picked in the panel: the last model stays up until the new one has baked)
  return m ? <IguanaModel {...props} m={m} /> : null
}

function IguanaModel({ cfg, variant, freeze, at, m, paper, flaps, look, tileLook, anim }: BodyProps & { m: Iguana }) {
  const eye = useMemo(() => eyeStyle(EYE_SCALE[shapeOf(variant)], variant), [variant])
  const rig = useMemo(() => {
    const skin = iguanaSkin(m, variant, paper, look, tileLook, eye)
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = m.pivots[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : m.pivots[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(m.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((mat) => {
      const sm = new THREE.SkinnedMesh(m.body, mat)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const pv = m.pivots[i]!
      g.position.set(-pv[0], -pv[1], -pv[2])
      bone.add(g)
      return g
    })
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: m.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    const jaw = new THREE.SkinnedMesh(m.jaw, skin.jaw)
    jaw.bind(skeleton, body.bindMatrix)
    jaw.frustumCulled = false
    const cheekMaterials = [0, 1].map(() => new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.FrontSide }))
    const cheeks = new THREE.SkinnedMesh(m.cheeks, cheekMaterials)
    cheeks.bind(skeleton, body.bindMatrix)
    cheeks.frustumCulled = false
    const toothMaterial = new THREE.MeshStandardMaterial({ color: TOOTH_LOOK.color, roughness: TOOTH_LOOK.roughness, metalness: 0, vertexColors: true })
    const teeth = new THREE.SkinnedMesh(m.teeth, toothMaterial)
    teeth.bind(skeleton, body.bindMatrix)
    teeth.frustumCulled = false
    // the tongue's flick: a pink tip riding the jaw, slid forward out of the mouth (hidden at rest)
    const tongueMaterial = new THREE.MeshStandardMaterial({ color: '#ee788e', roughness: 0.7 })
    const tongueGeo = new THREE.CapsuleGeometry(0.009, 0.045, 3, 8)
    tongueGeo.rotateZ(Math.PI / 2)
    const tongue = new THREE.Mesh(tongueGeo, tongueMaterial)
    tongue.position.set(...m.tongue)
    attach[JAW_BONE]!.add(tongue)
    const group = new THREE.Group()
    group.add(body, jaw, teeth, cheeks, ...shells, ...flapMeshes)
    // the flower: placed where the mouth closes at the bite (the eat clip's pose then, by forward kinematics), its
    // bloom a little ahead of the lips, its stem down to the ground
    applyPose(bones, eatPose(EAT_FLOWER.bite, 0), m.jawRest)
    group.updateMatrixWorld(true)
    const biteW = new THREE.Vector3(...m.bite).applyMatrix4(attach[HEAD_BONE]!.matrixWorld)
    const fwd = new THREE.Vector3(1, 0, 0).transformDirection(attach[HEAD_BONE]!.matrixWorld)
    fwd.y = 0
    fwd.normalize()
    const bloomAt = biteW.clone().addScaledVector(fwd, FLOWER.ahead)
    const flower = paperHibiscus(Math.max(0.05, bloomAt.y))
    flower.group.position.copy(bloomAt)
    flower.group.rotation.y = -Math.atan2(fwd.z, fwd.x)
    group.add(flower.group)
    // the torn petal rides the jaw at the bite, crosswise in the lips
    flower.torn.position.set(m.bite[0] + 0.01, m.bite[1] - 0.004, m.bite[2] + 0.03)
    flower.torn.rotation.set(0.3, Math.PI / 2, 0.2)
    attach[JAW_BONE]!.add(flower.torn)
    applyPose(bones, FROZEN, m.jawRest)
    const dispose = () => {
      skin.dispose()
      toothMaterial.dispose()
      tongueMaterial.dispose()
      tongueGeo.dispose()
      flower.dispose()
      for (const mat of cheekMaterials) mat.dispose()
      for (const fm of flapMeshes) {
        fm.geometry.dispose()
        ;(fm.material as THREE.Material).dispose()
      }
    }
    return { group, bones, headAttach: attach[HEAD_BONE]!, cheekMaterials, tongue, flower, dispose }
  }, [m, variant, paper, flaps, look, tileLook, eye])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(
    () => () => {
      m.body.dispose()
      m.jaw.dispose()
      m.cheeks.dispose()
      m.teeth.dispose()
    },
    [m],
  )

  // the camera in the iguana's rest space (the Eye needs one; its gaze is 'forward')
  const camLocal = useMemo(() => {
    const mat = new THREE.Matrix4().compose(new THREE.Vector3(...cfg.at.pos), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.at.yaw), new THREE.Vector3(1, 1, 1))
    return new THREE.Vector3(...cfg.cam).applyMatrix4(mat.invert())
  }, [cfg])

  // An eye turned well away from the camera is hidden, checked every frame against the live camera.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), side: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    m.eyes.forEach((e, i) => {
      const g = eyeGroups.current[i]
      if (!g) return
      const w = eyeWorld
      rig.headAttach.getWorldQuaternion(w.q)
      w.n.set(...e.n).applyQuaternion(w.q)
      w.p.set(...e.p).applyMatrix4(rig.headAttach.matrixWorld)
      w.to.copy(camera.position).sub(w.p).normalize()
      g.visible = w.to.dot(w.n) > EYE_HIDE
    })
    const w = eyeWorld
    rig.headAttach.getWorldQuaternion(w.q)
    w.p.set(...m.bite).applyMatrix4(rig.headAttach.matrixWorld)
    w.to.copy(camera.position).sub(w.p).normalize()
    const side = w.to.dot(w.side.set(0, 0, 1).applyQuaternion(w.q))
    rig.cheekMaterials[0]!.visible = side < CHEEK_HIDE
    rig.cheekMaterials[1]!.visible = side > -CHEEK_HIDE
  }
  const updateLids = (shut: number) => {
    for (const lid of lidGroups.current) if (lid) lid.rotation.x = LID_TURN.open + (LID_TURN.shut - LID_TURN.open) * shut
  }

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount: IguanaAmount = { ...IGUANA_AMOUNT, ...Object.fromEntries(Object.keys(IGUANA_AMOUNT).map((k) => [k, v[k] ?? 1])) }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'walk'
    const time = freeze ? (at ?? 0) : anim.time
    const pose = freeze && at === undefined ? { ...FROZEN, headYaw: cfg.headYaw } : CLIPS[clip](time, cfg.headYaw, freeze ? undefined : amount)
    applyPose(rig.bones, pose, m.jawRest)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    updateLids(freeze && at === undefined ? 0 : blinkAt(time))
    rig.tongue.visible = pose.tongue > 0.02
    rig.tongue.position.x = m.tongue[0] + TONGUE_TRAVEL * pose.tongue
    // the flower only for the eat clip; one petal torn off at the bite and chewed until it's swallowed
    const eating = clip === 'eat' && !(freeze && at === undefined)
    const u = (time * (freeze ? 1 : amount.rate)) % EAT_FLOWER.period
    rig.flower.group.visible = eating
    rig.flower.petal.visible = u < EAT_FLOWER.bite + 0.05
    rig.flower.torn.visible = eating && u >= EAT_FLOWER.bite + 0.05 && u < 3.6
    if (shadow.current) {
      const k = 1 - pose.bob * 1.5
      shadow.current.scale.set(k, 1, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])
  const len = FRAME[shapeOf(variant)].mid * -2 + 0.6

  return (
    <group position={cfg.at.pos} rotation-y={cfg.at.yaw}>
      <primitive object={rig.group} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig would otherwise leave the eyes on the
          old, detached head (a hot reload, a new variant) */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          m.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[FRAME[shapeOf(variant)].mid, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[len + 0.6, 0.9]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

export function IguanaStage({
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
  view: IguanaView
  variant: IguanaVariant
  /** a variant picked in the panel (the route puts it in ?variant=) */
  onVariant: (v: IguanaVariant) => void
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: IguanaMesh
  knobs?: string
  /** the animation to start with (walk | idle | eat | display) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the rest pose */
  at?: number
  /** the view's camera and its target, overridden ("x,y,z") */
  cam?: string
  target?: string
}) {
  const shape = shapeOf(variant)
  const cfg = useMemo(() => {
    const v = (str: string | undefined) => {
      const n = str?.split(',').map(Number)
      return n?.length === 3 && n.every(Number.isFinite) ? (n as V3) : null
    }
    const base = viewsFor(shape)[view]
    return { ...base, cam: v(cam) ?? base.cam, target: v(target) ?? base.target }
  }, [view, shape, cam, target])
  const variants = useMemo<AnimVariants>(
    () => ({ options: IGUANA_VARIANTS, value: variant, onChange: (k) => onVariant(k as IguanaVariant) }),
    [variant, onVariant],
  )
  const { controls: anim, panel } = useAnimControls(IGUANA_ANIM, { hidden: freeze, clip, variants })
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  const foxCfg = useMemo(() => {
    const p = cfg.fox ?? [0, 0, 0]
    const c: [number, number, number] = [cfg.cam[0] - p[0], cfg.cam[1] - p[1], cfg.cam[2] - p[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam: c }, paper, knobs)
  }, [cfg, paper, knobs])
  const showFlaps = flaps ?? (paper !== 'strips' || look.flaps)
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      {/* (keyed by the shape, not the variant: its framing moves; a recolour swaps the model inside the running canvas) */}
      <Canvas key={`${view}-${shape}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <IguanaBody cfg={cfg} variant={variant} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} look={look} tileLook={tileLook} anim={anim} />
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
