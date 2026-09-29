// PROTOTYPE — la garza on a plain stage (?view=side|threequarter|front|withfox, ?clip=walk|idle|eat|flap|acecho,
// ?freeze=1, ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and ?target=x,y,z: a camera of its own), with
// the animation panel. ?variant=CA|CB|CC (default CC) picks one of the three kept variants — the one shape in three
// palettes, each baked on its own (see ./garza.ts) — also picked in the panel, which swaps the model in place.
// Same paper, lights and eye as the fox and the pato so they read as one world; `withfox` stands it next to the fox.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the silhouette flaps on or off (default: on, except with strips).
// ?mesh=simple (default: the thinned body, see MESH_SIMPLIFY) | full (the mesher's whole grid).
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
  BODY_BONE,
  BONE_PARENT,
  BONES,
  FISH,
  type Garza,
  type GarzaAmount,
  type GarzaPose,
  type GarzaRig,
  type GarzaVariant,
  HEAD_BONE,
  MESH_SIMPLIFY,
  PALETTES,
  REGIONS,
  WING_BONES,
  acechoPose,
  applyPose,
  blinkAt,
  eatPose,
  fishAt,
  flapPose,
  garzaInk,
  garzaPaper,
  gripOf,
  idlePose,
  restPose,
  walkPose,
  wingPose,
} from './garza'
import s from './Garza.module.css'

export type GarzaView = 'side' | 'threequarter' | 'front' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the garza stands (world) and its heading (rad about y; 0 = bill toward +x) */
  garza: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
  /** the frozen pose's head turn for this camera */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the bill and the legs (the bill's colour, nostril, gape and mouth are ink: see garzaInk) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

const hex = (c: Rgb) => `#${c.map((x) => x.toString(16).padStart(2, '0')).join('')}`

/** the eye's size: small and cool (a predator) */
const EYE_SCALE = 0.46

/**
 * Small, cool, fierce eyes (a predator: the tiburón's rule): a yellow iris filling the eye, a small black pupil, a
 * slim dark rim, looking ahead down the bill with a small slide; an upper lid in the face's colour tucked up out of
 * sight at rest that comes down to blink. Half the segments, front halves only, merged.
 */
const eyeStyle = (variant: GarzaVariant): EyeStyle => {
  const P = PALETTES[variant].colors
  return {
    scale: EYE_SCALE,
    mound: false,
    iris: 0.9,
    pupil: 0.4,
    pupilLift: 0.014,
    ball: '#efe0a0',
    lid: { color: hex(P.light), cover: 0.12, depth: 1 },
    rim: 'pink',
    gaze: 'forward',
    rimColors: [hex(P.stripe), '#6c6a5c'],
    rimTube: 0.0026,
    rimRadius: 0.058,
    innerTube: 0,
    irisColor: '#f2bf1e',
    slide: 0.4,
    converge: 0.25,
    detail: 0.5,
    front: true,
  }
}
/** the upper lid's turn over the eye (rad): at rest (turned up out of sight), and shut */
const LID_TURN = { open: -0.45, shut: 1.4 }

/** Square, tile-sized paper flaps at the silhouette only, lying close (kept only on the back, the shoulders and the
 * tail: see FLAP_KEEP in ./garza.ts). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this: the eyes are turned a little forward,
 * so the far one still shows past the bill from the front and some way round */
const EYE_HIDE = -0.2

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }

const viewsFor = (sky: string): Record<GarzaView, ViewConfig> => ({
  side: { bg: sky, cam: [0.25, 1.3, 7.6], target: [0.2, 1.2, 0], fov: 30, garza: AT_ORIGIN, fox: null, headYaw: 0 },
  threequarter: { bg: sky, cam: [4.4, 2.6, -4.9], target: [0.1, 1.15, 0], fov: 30, garza: AT_ORIGIN, fox: null, headYaw: -0.12 },
  front: { bg: sky, cam: [7.2, 1.45, 0], target: [0, 1.2, 0], fov: 30, garza: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#8ec9f0',
    cam: [2.8, 2.6, -6.8],
    target: [-0.55, 1.05, -0.95],
    fov: 40,
    // a little nearer the camera than the fox, so the two read at their real sizes
    garza: { pos: [0.55, 0, -0.35], yaw: 0 },
    fox: [-1.6, 0, -1.45],
    headYaw: -0.2,
  },
})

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

/** The body paper: the tile mosaic (flat or with relief), or the strip paper. */
function garzaSkin(garza: Garza, variant: GarzaVariant, eyeScale: number, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  const colors = garzaPaper(variant)
  if (paper === 'strips') {
    const keepOff = garza.eyes.map((e) => ({ p: e.p, r: 0.085 * eyeScale }))
    const p = stripPaper(garza.tiles, strips, colors, { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: () => p.dispose() }
  }
  const { material, texture } = tileMaterial(garza.tiles, tiles, colors, { bare: BARE, ink: garzaInk(variant), shade: true, line: true })
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

/** The wings' paper: always the tile mosaic (they are rigid pieces of their own, see GarzaWings in ./garza.ts). */
function wingSkin(garza: Garza, variant: GarzaVariant, tiles: TileLook) {
  const { material, texture } = tileMaterial(garza.wings.tiles, tiles, garzaPaper(variant), { bare: BARE, shade: true })
  return {
    material: material as THREE.Material,
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

/** The fish: a flat crepe-paper fish (a marigold body, a rosa band and forked tail), its length along +x (the head at
 * +x), upright (its height along y), thin across z; about 0.21 long. */
function fishGeometry() {
  const sh = new THREE.Shape()
  sh.moveTo(0.08, 0)
  sh.bezierCurveTo(0.075, 0.026, 0.02, 0.03, -0.03, 0.02)
  sh.lineTo(-0.058, 0.008)
  // the forked tail
  sh.lineTo(-0.085, 0.03)
  sh.lineTo(-0.078, 0)
  sh.lineTo(-0.085, -0.03)
  sh.lineTo(-0.058, -0.008)
  sh.lineTo(-0.03, -0.02)
  sh.bezierCurveTo(0.02, -0.03, 0.075, -0.026, 0.08, 0)
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 2, curveSegments: 10 })
  g.translate(0, 0, -0.005)
  g.scale(1.3, 1.3, 1)
  const pos = g.attributes.position as THREE.BufferAttribute
  const col = new Float32Array(pos.count * 3)
  const marigold = new THREE.Color('#f4a81c')
  const rosa = new THREE.Color('#f26e9f')
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const c = x < -0.05 || (x > 0.0 && x < 0.018) ? rosa : marigold
    col.set([c.r, c.g, c.b], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return g
}

/** The animation panel: which clip, and how much of each motion (see walkPose / idlePose / eatPose / flapPose /
 * acechoPose). */
const GARZA_ANIM: AnimSpec = {
  pinata: 'garza',
  clips: [
    { key: 'walk', label: 'Walk (wade)' },
    { key: 'idle', label: 'Idle (hunch, stretch)' },
    { key: 'eat', label: 'Fish (eat)' },
    { key: 'flap', label: 'Flap wings' },
    { key: 'acecho', label: 'Acecho (stalk, strike)' },
  ],
  duration: 8,
  channels: [
    { key: 'legs', label: 'Legs', value: 1, only: ['walk', 'flap', 'acecho'] },
    { key: 'head', label: 'Head & neck', value: 1 },
    { key: 'wings', label: 'Wings', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'bob', label: 'Body (roll, bob)', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

/** The three kept variants, the panel's names for them. */
const GARZA_VARIANTS = [
  { key: 'CA', label: 'CA · Garza morena' },
  { key: 'CB', label: 'CB · Garza blanca' },
  { key: 'CC', label: 'CC · Garza de fiesta' },
]

const CLIPS = { walk: walkPose, idle: idlePose, eat: eatPose, flap: flapPose, acecho: acechoPose } as const

export type GarzaMesh = 'simple' | 'full'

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

function GarzaBody({ mesh, variant, ...props }: BodyProps & { mesh: GarzaMesh; variant: GarzaVariant }) {
  const baked = useBaked('garza', variant, EYE_SCALE, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  // (a variant picked in the panel: the last model stays up until the new one has baked)
  const last = useRef<{ garza: Garza; variant: GarzaVariant } | null>(null)
  if (baked && last.current?.garza !== baked) last.current = { garza: baked, variant }
  const shown = last.current
  return shown ? <GarzaModel {...props} garza={shown.garza} variant={shown.variant} /> : null
}

const _m = new THREE.Matrix4()
const _inv = new THREE.Matrix4()
const _p = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _q2 = new THREE.Quaternion()
const _s = new THREE.Vector3()

function GarzaModel({ cfg, freeze, at, garza, variant, paper, flaps, look, tileLook, anim }: BodyProps & { garza: Garza; variant: GarzaVariant }) {
  const R: GarzaRig = garza.rig
  const eye = useMemo(() => eyeStyle(variant), [variant])
  const rig = useMemo(() => {
    const skin = garzaSkin(garza, variant, eye.scale, paper, look, tileLook)
    const pivots = R.pivots
    // the bones, each at its pivot relative to its parent's
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = pivots[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : pivots[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(garza.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(garza.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    // the plumes: flat ribbons in plain colour, riding the skeleton by their roots' weights
    const plumeMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1 })
    const plumes = new THREE.SkinnedMesh(garza.plumes, plumeMat)
    plumes.bind(skeleton, body.bindMatrix)
    plumes.frustumCulled = false
    // things riding on a bone are placed in rest-pose coordinates under an offset group
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const pv = pivots[i]!
      g.position.set(-pv[0], -pv[1], -pv[2])
      bone.add(g)
      return g
    })
    // every bone's flaps in one mesh, each riding its bone
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: garza.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    // the wings, one mesh: each folded plate rides its wing bone (in rest-pose coordinates, about the bone's pivot); each
    // open wing a bone of its own on the body at the shoulder (its pieces in the open frame, the midsurface on openY),
    // its hand a bone on it at the wrist (see wingPose)
    const wingPaper = wingSkin(garza, variant, tileLook)
    const oy = garza.wings.openY
    const open: [THREE.Bone, THREE.Bone] = [new THREE.Bone(), new THREE.Bone()]
    const hand: [THREE.Bone, THREE.Bone] = [new THREE.Bone(), new THREE.Bone()]
    open.forEach((o, i) => {
      bones[BODY_BONE]!.add(o)
      o.add(hand[i]!)
    })
    const tr = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z)
    const wingBones = WING_BONES.map((n) => (n === 'openL' ? open[0] : n === 'openR' ? open[1] : n === 'handL' ? hand[0] : n === 'handR' ? hand[1] : bones[BONES.indexOf(n)]!))
    const inverses = WING_BONES.map((n) => {
      if (n === 'wingL' || n === 'wingR') {
        const pv = pivots[BONES.indexOf(n)]!
        return tr(-pv[0], -pv[1], -pv[2])
      }
      if (n === 'openL' || n === 'openR') return tr(0, -oy, 0)
      return tr(0, -oy, n === 'handL' ? -R.wrist : R.wrist)
    })
    const wings = new THREE.SkinnedMesh(garza.wings.geo, wingPaper.material)
    // (bound as is: each vertex lands at its bone's world matrix × its inverse, i.e. rides the bone from its rest place)
    wings.bind(new THREE.Skeleton(wingBones, inverses), new THREE.Matrix4())
    wings.frustumCulled = false
    const group = new THREE.Group()
    group.add(body, wings, plumes, ...shells, ...flapMeshes)
    const dispose = () => {
      skin.dispose()
      wingPaper.dispose()
      plumeMat.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, open, hand, headAttach: attach[HEAD_BONE]!, dispose }
  }, [garza, R, variant, eye.scale, paper, flaps, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(
    () => () => {
      garza.body.dispose()
      garza.plumes.dispose()
    },
    [garza],
  )

  // the camera in the garza's rest space (the eyes look forward, but Eye takes it)
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.garza.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.garza.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // An eye turned well away from the camera is behind the head; hide it (and its lid with it), every frame against
  // the live camera, so orbiting and head turns never leave an eye missing.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  // the upper lids' pose groups (see LidRef), turned down over the eyes to blink
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    garza.eyes.forEach((e, i) => {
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

  // the catch, for the eat clip only: a puddle at the bill's strike and a paper fish in it, placed by putting the
  // strike's pose on the rig (the grip, between the mandibles near the tip, lands on the fish); the fish is then held
  // in the bill (its place in the head's frame at the pick), tossed and turned head first, and slid into the mouth
  const catchProps = useMemo(() => {
    applyPose(rig.bones, eatPose(FISH.pick + 0.1, 0, { legs: 1, head: 1, wings: 1, tail: 1, bob: 1, rate: 1 }, R), R)
    rig.group.updateMatrixWorld(true)
    const toGroup = new THREE.Matrix4().copy(rig.group.matrixWorld).invert()
    const head = new THREE.Matrix4().multiplyMatrices(toGroup, rig.headAttach.matrixWorld)
    const grip = new THREE.Vector3(...gripOf(R)).applyMatrix4(head)
    // swimming upright in the puddle, its head forward: struck from above, it lies crosswise in the bill (square to
    // it in the side plane, so the side and three-quarter views see it whole)
    const ground = new THREE.Matrix4().compose(grip, new THREE.Quaternion(), new THREE.Vector3(1, 1, 1))
    const held = new THREE.Matrix4().copy(head).invert().multiply(ground)
    const q0 = new THREE.Quaternion()
    const p0 = new THREE.Vector3()
    held.decompose(p0, q0, new THREE.Vector3())
    // aligned in the bill for the swallow: its length along the bill, the head toward the throat, upright in the gape
    const u = new THREE.Vector3(...R.bill.u)
    const v = new THREE.Vector3(...R.bill.v)
    const q1 = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(u.clone().negate(), v, new THREE.Vector3(0, 0, -1)))
    const into = R.bill.back + 0.03
    const fishMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })
    const fish = new THREE.Mesh(fishGeometry(), fishMat)
    fish.matrixAutoUpdate = false
    fish.frustumCulled = false
    // the puddle: a disc of water, deeper blue in the middle
    const disc = new THREE.CircleGeometry(0.34, 40)
    const dp = disc.attributes.position as THREE.BufferAttribute
    const dc = new Float32Array(dp.count * 3)
    const deep = new THREE.Color('#5c9fd0')
    const edge = new THREE.Color('#a6d2ee')
    for (let i = 0; i < dp.count; i++) {
      const c = deep.clone().lerp(edge, Math.hypot(dp.getX(i), dp.getY(i)) / 0.34)
      dc.set([c.r, c.g, c.b], i * 3)
    }
    disc.setAttribute('color', new THREE.BufferAttribute(dc, 3))
    const puddleMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 })
    const puddle = new THREE.Mesh(disc, puddleMat)
    puddle.rotation.x = -Math.PI / 2
    puddle.position.set(grip.x - 0.02, 0.004, grip.z)
    const dispose = () => {
      fish.geometry.dispose()
      fishMat.dispose()
      disc.dispose()
      puddleMat.dispose()
    }
    return { fish, puddle, ground, p0, q0, q1, grip: new THREE.Vector3(...gripOf(R)), u, v, into, toGroup, dispose }
  }, [rig, R])
  useEffect(() => () => catchProps.dispose(), [catchProps])
  /** the fish at clip time t, in the rig group's space */
  const placeFish = (t: number, rate: number, visible: boolean) => {
    const c = catchProps
    const f = fishAt(t, rate)
    c.fish.visible = visible && f.shown
    c.puddle.visible = visible
    if (!c.fish.visible) return
    if (!f.held) {
      c.fish.matrix.copy(c.ground)
      return
    }
    // tossed: up out of the bill in an arc, turning head first (with a roll), back into the gape; then slid in
    const k = f.toss
    _p.copy(c.p0).lerp(c.grip, k).addScaledVector(c.v, 0.17 * Math.sin(Math.PI * k))
    _q.copy(c.q0).slerp(c.q1, k)
    _q2.setFromAxisAngle(new THREE.Vector3(1, 0, 0), 2 * Math.PI * k)
    _q.multiply(_q2)
    const into = c.grip.dot(c.u) - c.u.dot(new THREE.Vector3(...R.bill.o)) - c.into
    _p.addScaledVector(c.u, -into * f.slide)
    _s.setScalar(1 - 0.6 * f.slide)
    _m.compose(_p, _q, _s)
    rig.group.updateMatrixWorld()
    _inv.copy(rig.group.matrixWorld).invert()
    c.fish.matrix.multiplyMatrices(_inv, rig.headAttach.matrixWorld).multiply(_m)
  }

  // the idle's looks: the head turns toward each new target and holds (damped by time; paused or scrubbed, straight
  // to it)
  const looks = useRef<[number, number]>([0, 0])
  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    const step = advance(anim, dt)
    const v = anim.values
    const amount: GarzaAmount = { legs: v.legs ?? 1, head: v.head ?? 1, wings: v.wings ?? 1, tail: v.tail ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'walk'
    const time = freeze ? (at ?? 0) : anim.time
    let pose: GarzaPose
    if (freeze) pose = at === undefined ? { ...restPose(R), headYaw: cfg.headYaw } : CLIPS[clip](at, cfg.headYaw, { ...amount, rate: 1 }, R)
    else {
      pose = CLIPS[clip](anim.time, cfg.headYaw, amount, R)
      if (clip === 'idle') {
        const k = anim.playing ? 1 - Math.exp(-step * 6) : 1
        const l = looks.current
        looks.current = [l[0] + (pose.headYaw - l[0]) * k, l[1] + (pose.tilt - l[1]) * k]
        pose = { ...pose, headYaw: looks.current[0], tilt: looks.current[1] }
      }
    }
    applyPose(rig.bones, pose, R)
    wingPose(rig.bones, rig.open, rig.hand, pose, R)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // blinking in every clip (and at ?at=, so a blink can be framed); the frozen standing pose keeps them open
    updateLids(freeze && at === undefined ? 0 : blinkAt(time))
    placeFish(time, freeze ? 1 : amount.rate, clip === 'eat' && !(freeze && at === undefined))
    if (shadow.current) {
      const k = 1 + Math.min(0, pose.bob) * 1.5 - Math.max(0, pose.bob) * 2
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.garza.pos} rotation-y={cfg.garza.yaw}>
      <primitive object={rig.group} />
      <primitive object={catchProps.puddle} />
      <primitive object={catchProps.fish} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs, another
          variant) would otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          garza.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[-0.02, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[1.9, 1.1]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

/** the fox keeps its own (the colibrí's) silhouette flaps */
const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

export function GarzaStage({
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
  view: GarzaView
  variant: GarzaVariant
  /** a variant picked in the panel (the route puts it in ?variant=) */
  onVariant: (v: GarzaVariant) => void
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: GarzaMesh
  knobs?: string
  /** the animation to start with (walk | idle | eat | flap | acecho) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the standing pose */
  at?: number
  /** the view's camera and its target, overridden */
  cam?: V3
  target?: V3
}) {
  const cfg = useMemo(() => {
    const base = viewsFor(PALETTES[variant].sky)[view]
    return { ...base, cam: cam ?? base.cam, target: target ?? base.target }
  }, [view, variant, cam, target])
  const variants = useMemo<AnimVariants>(() => ({ options: GARZA_VARIANTS, value: variant, onChange: (k) => onVariant(k as GarzaVariant) }), [variant, onVariant])
  // frozen (screenshots): no panel, the standing pose
  const { controls: anim, panel } = useAnimControls(GARZA_ANIM, { hidden: freeze, clip, variants })
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  // the fox in its three-quarter pose; its eyes look at this stage's camera (in the fox's own space)
  const foxCfg = useMemo(() => {
    const f = cfg.fox ?? [0, 0, 0]
    const c: [number, number, number] = [cfg.cam[0] - f[0], cfg.cam[1] - f[1], cfg.cam[2] - f[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam: c }, paper, knobs)
  }, [cfg, paper, knobs])
  const showFlaps = flaps ?? (paper !== 'strips' || look.flaps)
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      {/* (no variant in the key: picking one swaps the model inside the running canvas) */}
      <Canvas key={`${view}-${paper}-${knobs}-${cfg.cam.join(',')}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <GarzaBody cfg={cfg} freeze={freeze} at={at} variant={variant} paper={paper} flaps={showFlaps} mesh={mesh} look={look} tileLook={tileLook} anim={anim} />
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
