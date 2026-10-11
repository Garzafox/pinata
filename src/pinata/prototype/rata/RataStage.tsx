// PROTOTYPE — la rata on a plain stage (?variant=BA|BB|BC|CA|CB|CC the six kept variants: a body, then its colours;
// each baked on its own, also picked in the panel, which swaps the model in place; ?view=side|threequarter|front|withfox,
// ?clip=walk|idle|eat|alza, ?freeze=1, ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and ?target=x,y,z:
// any camera), with the animation panel. Same paper, lights and eye
// as the fox and the ardilla so they read as one world; `withfox` stands it next to the fox.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the silhouette flaps on or off (default: on, except with strips). ?mesh=simple (default) | full.
// The incisors are small pieces seated behind the lips (the upper pair on the head, the lower pair on the jaw), the
// whiskers thin paper cards fanned from the muzzle (twitching with the pose's `whisk`), and the eat clip's paper seed
// lies on the ground until it's picked up, then rides between the fore paws (placed from the forearms' bones every
// frame), shrinking as it's gnawed.
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type OutlineFlapSettings, type Rgb, riggedFlaps } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { type AnimControls, type AnimSpec, type AnimVariants, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import {
  BARE_REGIONS,
  BONE_PARENT,
  BONES,
  EAT,
  FORE_BONES,
  FROZEN,
  HEAD_BONE,
  JAW_BONE,
  MESH_SIMPLIFY,
  MOUTH_INK,
  RATA_PAPER,
  REGIONS,
  type RataAmount,
  type RataGait,
  type RataPinata,
  type RataPose,
  type RataShape,
  type RataVariant,
  alzaPose,
  applyPose,
  blinkAt,
  eatPose,
  idlePose,
  rataShapeOf,
  seedAt,
  walkPose,
} from './rata'
import s from './Rata.module.css'

export type RataView = 'side' | 'threequarter' | 'front' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the rat stands (world) and its heading (rad about y; 0 = nose toward +x) */
  rata: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
  /** the frozen pose's head turn for this camera (+ = toward its left) */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the claws and soles (the nose pad, nostrils and mouth are ink: see MOUTH_INK) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

const hex = (c: readonly number[]) => `#${c.map((v) => Math.round(Math.min(255, v)).toString(16).padStart(2, '0')).join('')}`
const shade = (c: readonly number[], k: number) => hex(c.map((v) => v * k))

/**
 * Small dark bright eyes (a near-black iris filling them, a glint) with one slim dark rim, set flush in their sockets;
 * an upper lid in the face's colour tucked up out of sight at rest that comes down to blink. Half the segments, front
 * halves only, merged.
 */
const eyeStyle = (scale: number, lid: Rgb, coat: Rgb): EyeStyle => ({
  scale,
  mound: false,
  iris: 0.94,
  pupil: 0.62,
  lid: { color: hex(lid), cover: 0.12, depth: 1 },
  rim: 'pink',
  gaze: 'forward',
  rimColors: [shade(coat, 0.3), shade(coat, 0.55)],
  rimTube: 0.0032,
  rimRadius: 0.056,
  innerTube: 0,
  irisColor: '#140c0a',
  slide: 0.3,
  converge: 0.15,
  detail: 0.5,
  front: true,
})
/** the upper lid's turn over the eye (rad): at rest (turned up out of sight), and shut */
const LID_TURN = { open: -0.45, shut: 1.4 }

/** Square, tile-sized paper flaps at the silhouette only, lying close (few kept: B's sparse outline, C's tail tuft). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.12,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.028, length: 0.032, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this */
const EYE_HIDE = -0.05

/** a warm pale sand the browns, whites and tangerines read against */
const SAND = '#ece6d6'

/** each body's extent (tail tip … nose, the head top: from the builds), for framing the views */
const FRAME: Record<RataShape, { minX: number; maxX: number; top: number }> = {
  B: { minX: -0.82, maxX: 0.43, top: 0.6 },
  C: { minX: -1.37, maxX: 0.39, top: 0.64 },
}

function views(shape: RataShape): Record<RataView, ViewConfig> {
  const f = FRAME[shape]
  const len = f.maxX - f.minX
  const cx = (f.minX + f.maxX) / 2
  // far enough that the whole body and tail fill ~85% of the 4:3 frame's width
  const d = Math.max(1.5, len * 1.6)
  const at = { pos: [0, 0, 0] as V3, yaw: 0 }
  return {
    side: { bg: SAND, cam: [cx, f.top * 0.6 + 0.08, d], target: [cx, f.top * 0.55, 0], fov: 30, rata: at, fox: null, headYaw: 0 },
    threequarter: {
      bg: SAND,
      cam: [cx + d * 0.62, f.top * 0.6 + d * 0.32, d * 0.72],
      target: [cx + 0.05, f.top * 0.45, 0],
      fov: 30,
      rata: at,
      fox: null,
      headYaw: 0.2,
    },
    front: { bg: '#e4eef2', cam: [f.maxX + 2.6, f.top * 0.75 + 0.12, 0], target: [f.maxX - 0.3, f.top * 0.55, 0], fov: 22, rata: at, fox: null, headYaw: 0 },
    withfox: {
      bg: '#8ec9f0',
      // near the fox's eye level, so their heights compare honestly
      cam: [-0.7, 0.9, 7.6],
      target: [-0.7, 0.6, 0],
      fov: 34,
      // the rat's tail tip just past where the fox's nose ends, both at the same depth, facing the same way
      rata: { pos: [0.75 - f.minX * 0.45, 0, 0.3], yaw: 0 },
      fox: [-1.7, 0, 0.3],
      headYaw: 0.2,
    },
  }
}

/** The six kept variants (the user's picks: a body, then the colours it wears): the panel's names. */
const RATA_VARIANT_NAMES: { key: RataVariant; label: string }[] = [
  { key: 'BA', label: 'Ratita, agutí (BA)' },
  { key: 'BB', label: 'Ratita, capucha lila (BB)' },
  { key: 'BC', label: 'Ratita, fiesta (BC)' },
  { key: 'CA', label: 'Rata canguro, agutí (CA)' },
  { key: 'CB', label: 'Rata canguro, capucha lila (CB)' },
  { key: 'CC', label: 'Rata canguro, fiesta (CC)' },
]

/** The animation panel: which clip, and how much of each motion (see walkPose / idlePose / eatPose / alzaPose). */
const RATA_ANIM: AnimSpec = {
  pinata: 'rata',
  clips: [
    { key: 'walk', label: 'Scurry (C: hop)' },
    { key: 'idle', label: 'Idle (sniff, wash)' },
    { key: 'eat', label: 'Eat a seed' },
    { key: 'alza', label: 'Stand-up sniff' },
  ],
  duration: EAT,
  channels: [
    { key: 'legs', label: 'Legs & feet', value: 1 },
    { key: 'body', label: 'Body', value: 1 },
    { key: 'head', label: 'Head & jaw', value: 1 },
    { key: 'ears', label: 'Ears', value: 1 },
    { key: 'arms', label: 'Fore paws', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

const CLIPS: Record<string, (t: number, headYaw: number, a: RataAmount, g: RataGait) => RataPose> = { walk: walkPose, idle: idlePose, eat: eatPose, alza: alzaPose }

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
function rataSkin(rata: RataPinata, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  if (paper === 'strips') {
    const keepOff = rata.eyes.map((e) => ({ p: e.p, r: 0.085 * rata.eyeScale }))
    const p = stripPaper(rata.tiles, strips, RATA_PAPER(rata.colors), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(rata.tiles, tiles, RATA_PAPER(rata.colors), { bare: BARE, ink: MOUTH_INK, shade: true, bias: true, line: true })
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

/** a list of geometries as one (position, normal, index) */
function mergeGeos(parts: THREE.BufferGeometry[]) {
  const merged = new THREE.BufferGeometry()
  const pos: number[] = []
  const nrm: number[] = []
  const idx: number[] = []
  for (const g of parts) {
    const base = pos.length / 3
    pos.push(...(g.attributes.position!.array as Float32Array))
    nrm.push(...(g.attributes.normal!.array as Float32Array))
    if (g.index) for (const i of g.index.array) idx.push(base + i)
    else for (let i = 0; i < g.attributes.position!.count; i++) idx.push(base + i)
    g.dispose()
  }
  merged.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  merged.setIndex(idx)
  return merged
}

/** A pair of incisors: two small rounded cream-orange plates side by side, merged into one mesh. */
function incisors(t: RataPinata['teeth'], material: THREE.Material) {
  const geo = new THREE.SphereGeometry(1, 8, 6)
  const fwd = new THREE.Vector3(...t.inward).negate()
  const up = new THREE.Vector3(...t.up)
  const side = new THREE.Vector3().crossVectors(fwd, up).normalize()
  const basis = new THREE.Matrix4().makeBasis(side, up, fwd)
  const parts = [-1, 1].map((k) => {
    const g = geo.clone()
    g.scale(t.size[0], t.size[1], t.size[2])
    g.applyMatrix4(basis)
    g.translate(t.p[0] + side.x * k * t.size[0] * 1.05, t.p[1] + side.y * k * t.size[0] * 1.05, t.p[2] + side.z * k * t.size[0] * 1.05)
    return g
  })
  geo.dispose()
  return new THREE.Mesh(mergeGeos(parts), material)
}

/**
 * The whiskers: per side one mesh of thin tapering paper cards (each two crossed strips, so it reads from the side and
 * from above), under a group pivoting at the whisker pad so the page can twitch them.
 */
function whiskerSides(rata: RataPinata) {
  const mat = new THREE.MeshStandardMaterial({ color: hex(rata.whiskerColor), roughness: 1, side: THREE.DoubleSide })
  const groups = [1, -1].map((sd) => {
    const list = rata.whiskers.filter((w) => Math.sign(w.p[2]) === sd)
    const c = list.reduce((a, w) => a.add(new THREE.Vector3(...w.p)), new THREE.Vector3()).multiplyScalar(1 / Math.max(1, list.length))
    const pos: number[] = []
    const nrm: number[] = []
    list.forEach((w, i) => {
      const len = rata.whiskerLen * (1 - 0.12 * Math.abs(i - 1))
      const p = new THREE.Vector3(...w.p).sub(c)
      const d = new THREE.Vector3(...w.d).normalize()
      const tip = p.clone().addScaledVector(d, len)
      const sides = [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)].map((ax) => ax.addScaledVector(d, -ax.dot(d)).normalize())
      for (const sv of sides) {
        const n = new THREE.Vector3().crossVectors(d, sv).normalize()
        const w0 = 0.0022
        const w1 = 0.0006
        const a = p.clone().addScaledVector(sv, w0)
        const b = p.clone().addScaledVector(sv, -w0)
        const ta = tip.clone().addScaledVector(sv, w1)
        const tb = tip.clone().addScaledVector(sv, -w1)
        for (const v of [a, b, ta, ta, b, tb]) {
          pos.push(v.x, v.y, v.z)
          nrm.push(n.x, n.y, n.z)
        }
      }
    })
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
    const g = new THREE.Group()
    g.position.copy(c)
    g.add(new THREE.Mesh(geo, mat))
    return { group: g, geo, side: sd }
  })
  return {
    groups,
    dispose: () => {
      for (const g of groups) g.geo.dispose()
      mat.dispose()
    },
  }
}

/** The eat clip's paper seed: a faceted sunflower seed (a flattened teardrop, charcoal with cream stripes). */
function paperSeed(size: number) {
  const g = new THREE.Group()
  const shell = new THREE.Mesh(new THREE.SphereGeometry(size, 7, 5), new THREE.MeshStandardMaterial({ color: '#3c3430', roughness: 0.9, flatShading: true }))
  shell.scale.set(0.62, 1.45, 0.42)
  const stripeMat = new THREE.MeshStandardMaterial({ color: '#efe6d2', roughness: 0.9, flatShading: true })
  const stripes = [-1, 1].map((k) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(size, 5, 4), stripeMat)
    m.scale.set(0.14, 1.3, 0.44)
    m.position.x = k * size * 0.3
    return m
  })
  g.add(shell, ...stripes)
  // lying on its side on the ground
  g.rotation.z = Math.PI / 2
  const dispose = () => {
    shell.geometry.dispose()
    ;(shell.material as THREE.Material).dispose()
    for (const m of stripes) m.geometry.dispose()
    stripeMat.dispose()
  }
  return { group: g, dispose }
}

export type RataMesh = 'simple' | 'full'

/** Waits for the baked model (built once on the dev server, see ../paper/bake.ts), then shows it. */
function RataBody({
  mesh,
  variant,
  ...props
}: {
  variant: RataVariant
  cfg: ViewConfig
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
  mesh: RataMesh
}) {
  const rata = useBaked('rata', variant, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  // (a variant picked in the panel: the last model stays up until the new one has baked)
  return rata ? <RataModel {...props} rata={rata} /> : null
}

function RataModel({
  cfg,
  freeze,
  at,
  rata,
  paper,
  flaps,
  look,
  tileLook,
  anim,
}: {
  cfg: ViewConfig
  freeze: boolean
  /** with freeze: hold the clip at this time (s) instead of the rest pose */
  at?: number
  rata: RataPinata
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}) {
  const eye = useMemo(() => eyeStyle(rata.eyeScale, rata.lidColor, rata.rimColor), [rata])
  const rig = useMemo(() => {
    const skin = rataSkin(rata, paper, look, tileLook)
    const pv = rata.pivots
    // the bones, each at its pivot relative to its parent's
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const p = pv[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : pv[parent]!
      b.position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(rata.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(rata.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    // things riding on a bone are placed in rest-pose coordinates under an offset group
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const p = pv[i]!
      g.position.set(-p[0], -p[1], -p[2])
      bone.add(g)
      return g
    })
    // every bone's flaps in one mesh, each riding its bone
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: rata.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    // the incisors: cream-orange (a rat's enamel), upper on the head, lower on the jaw
    const toothMat = new THREE.MeshStandardMaterial({ color: '#f2c46e', roughness: 0.55 })
    const upper = incisors(rata.teeth, toothMat)
    const lower = incisors(rata.lowerTeeth, toothMat)
    attach[HEAD_BONE]!.add(upper)
    attach[JAW_BONE]!.add(lower)
    const whiskers = whiskerSides(rata)
    for (const w of whiskers.groups) attach[HEAD_BONE]!.add(w.group)
    const seedR = 0.016 * Math.max(1, rata.eyeScale / 0.4)
    const seed = paperSeed(seedR)
    const group = new THREE.Group()
    group.add(body, ...shells, ...flapMeshes, seed.group)
    applyPose(bones, FROZEN, rata)
    group.updateMatrixWorld(true)
    const dispose = () => {
      skin.dispose()
      upper.geometry.dispose()
      lower.geometry.dispose()
      toothMat.dispose()
      whiskers.dispose()
      seed.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, attach, headAttach: attach[HEAD_BONE]!, whiskers: whiskers.groups, seed: seed.group, seedR, dispose }
  }, [rata, paper, flaps, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => rata.body.dispose(), [rata])

  // the camera in the rat's rest space, so the eyes can look at it
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.rata.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.rata.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // An eye turned away from the camera is behind the head's curve; hide it, every frame against the live camera.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  // the upper lids' pose groups (see LidRef), turned down over the eyes to blink
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const tmp = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion(), a: new THREE.Vector3(), b: new THREE.Vector3() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    rata.eyes.forEach((e, i) => {
      const g = eyeGroups.current[i]
      if (!g) return
      const w = tmp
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
  /** the seed: on the ground until it's picked up, then between the fore paws (the paws' centres as the forearms are
   * posed), a little above them; shrinking as it's gnawed */
  const placeSeed = (carry: number, left: number) => {
    const [l, r] = rata.paws
    tmp.a.set(...l!).applyMatrix4(rig.attach[FORE_BONES[0]]!.matrixWorld)
    tmp.b.set(...r!).applyMatrix4(rig.attach[FORE_BONES[1]]!.matrixWorld)
    tmp.a.add(tmp.b).multiplyScalar(0.5)
    rig.group.worldToLocal(tmp.a)
    tmp.a.y += rig.seedR * 0.9
    // held out toward the incisors: the short fore legs stop a little short of the mouth, so the seed bridges the gap
    tmp.n.set(...rata.bite).applyMatrix4(rig.headAttach.matrixWorld)
    rig.group.worldToLocal(tmp.n)
    tmp.n.sub(tmp.a)
    const reach = tmp.n.length()
    if (reach > 1e-4) tmp.a.addScaledVector(tmp.n, Math.min(reach - rig.seedR * 0.6, rig.seedR * 2.6) / reach)
    const g = rata.gait.seed
    tmp.b.set(g[0], g[1], g[2]).lerp(tmp.a, carry)
    rig.seed.position.copy(tmp.b)
    rig.seed.rotation.z = Math.PI / 2 * (1 - carry)
    rig.seed.scale.setScalar(0.4 + 0.6 * left)
  }

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    // animation time and amounts from the panel (paused, scrubbed or sped up)
    advance(anim, dt)
    const v = anim.values
    const amount: RataAmount = { legs: v.legs ?? 1, body: v.body ?? 1, head: v.head ?? 1, ears: v.ears ?? 1, arms: v.arms ?? 1, tail: v.tail ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? anim.clip : 'walk'
    const fn = CLIPS[clip]!
    // frozen: the standing pose, or the clip held at ?at= (key poses for screenshots)
    const time = freeze ? (at ?? 0) : anim.time
    const still = freeze && at === undefined
    const pose = still ? { ...FROZEN, headYaw: cfg.headYaw } : fn(time, cfg.headYaw, freeze ? { legs: 1, body: 1, head: 1, ears: 1, arms: 1, tail: 1, rate: 1 } : amount, rata.gait)
    applyPose(rig.bones, pose, rata)
    for (const w of rig.whiskers) w.group.rotation.y = w.side * pose.whisk
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // blinking in every clip (and at ?at=); the frozen standing pose keeps them open
    updateLids(still ? 0 : blinkAt(time))
    rig.seed.visible = clip === 'eat' && !still
    if (rig.seed.visible) {
      const sd = seedAt(time, freeze ? undefined : amount)
      placeSeed(sd.carry, sd.left)
    }
    if (shadow.current) shadow.current.position.x = pose.x
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.rata.pos} rotation-y={cfg.rata.yaw}>
      <primitive object={rig.group} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload)
          would otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          rata.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[0, 0.002, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[1.3, 0.55]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#3a2c24" />
      </mesh>
    </group>
  )
}

/** A soft round shadow under the fox. */
function FoxShadow() {
  const tex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => tex.dispose(), [tex])
  return (
    <mesh position={[-0.25, 0.003, 0]} rotation-x={-Math.PI / 2}>
      <planeGeometry args={[1.9, 0.75]} />
      <meshBasicMaterial map={tex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
    </mesh>
  )
}

/** the fox keeps its own (the colibrí's) silhouette flaps */
const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25, look: { ...OUTLINE.look, width: 0.03, length: 0.034 } }

export function RataStage({
  variant,
  onVariant,
  view,
  freeze,
  paper,
  flaps,
  knobs,
  clip,
  mesh = 'simple',
  at,
  cam,
  target,
}: {
  variant: RataVariant
  /** a variant picked in the panel (the route puts it in ?variant=) */
  onVariant: (v: RataVariant) => void
  view: RataView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: RataMesh
  knobs?: string
  /** the animation to start with (walk | idle | eat | alza) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the standing pose */
  at?: number
  /** the view's camera and its target, overridden ("x,y,z") */
  cam?: string
  target?: string
}) {
  const shape = rataShapeOf(variant)
  const cfg = useMemo(() => {
    const v = (str: string | undefined) => {
      const n = str?.split(/[,;]/).map(Number)
      return n?.length === 3 && n.every(Number.isFinite) ? (n as V3) : null
    }
    const base = views(shape)[view]
    return { ...base, cam: v(cam) ?? base.cam, target: v(target) ?? base.target }
  }, [shape, view, cam, target])
  const variants = useMemo<AnimVariants>(() => ({ options: RATA_VARIANT_NAMES, value: variant, onChange: (k) => onVariant(k as RataVariant) }), [variant, onVariant])
  // frozen (screenshots): no panel, the standing pose
  const { controls: anim, panel } = useAnimControls(RATA_ANIM, { hidden: freeze, clip, variants })
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  // the fox in its three-quarter pose; its eyes look at this stage's camera (in the fox's own space)
  const foxCfg = useMemo(() => {
    const fat = cfg.fox ?? [0, 0, 0]
    const fcam: [number, number, number] = [cfg.cam[0] - fat[0], cfg.cam[1] - fat[1], cfg.cam[2] - fat[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam: fcam }, paper, knobs)
  }, [cfg, paper, knobs])
  const showFlaps = flaps ?? (paper !== 'strips' || look.flaps)
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      {/* (keyed by the shape, not the variant: its framing moves; a recolour swaps the model inside the running canvas) */}
      <Canvas key={`${shape}-${view}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.02, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <RataBody variant={variant} cfg={cfg} freeze={freeze} at={at} paper={paper} flaps={showFlaps} look={look} tileLook={tileLook} anim={anim} mesh={mesh} />
        {cfg.fox && (
          <group position={cfg.fox}>
            <Fox view="threequarter" cfg={foxCfg} outline={FOX_OUTLINE} paper={paper} flaps={showFlaps} />
            <FoxShadow />
          </group>
        )}
        <OrbitControls target={cfg.target} enableDamping />
        <SceneStats controls={anim} />
      </Canvas>
      {panel}
    </div>
  )
}
