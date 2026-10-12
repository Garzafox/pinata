// PROTOTYPE — el bobo on a plain stage (?view=side|threequarter|front|withfox, ?clip=walk|idle|eat|flap|cortejo,
// ?freeze=1, ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and ?target=x,y,z: a camera of its own), with
// the animation panel. ?variant=AA|AB|AC picks the colouring of the one kept shape (the user's picks), each baked on its
// own (see ./bobo.ts); also picked in the panel's Variant menu, which swaps the model in place. Same paper, lights and eye as the fox and the garza so they read as one world; `withfox` stands it next to the
// fox. ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips; ?flaps=1|0 turns the
// silhouette flaps on or off (default: on, except with strips); ?mesh=simple (default) | full (the mesher's whole grid).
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
  type Bobo,
  type BoboAmount,
  type BoboPose,
  type BoboRig,
  type BoboVariant,
  FISH,
  HEAD_BONE,
  MESH_SIMPLIFY,
  PALETTES,
  REGIONS,
  WING_BONES,
  applyPose,
  blinkAt,
  boboInk,
  boboPaper,
  cortejoPose,
  eatPose,
  fishAt,
  flapPose,
  gripOf,
  idlePose,
  restPose,
  walkPose,
  wingPose,
} from './bobo'
import s from './Bobo.module.css'

export type BoboView = 'side' | 'threequarter' | 'front' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the bobo stands (world) and its heading (rad about y; 0 = bill toward +x) */
  bobo: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
  /** the frozen pose's head turn for this camera */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the bill and the face skin (the bill's colour, nostril, gape and mouth are ink: see boboInk) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

const hex = (c: Rgb) => `#${c.map((x) => x.toString(16).padStart(2, '0')).join('')}`

/** the eyes' size: the booby's pale stare */
const EYE_SCALE = 0.36

/**
 * The booby's stare: a pale iris filling the eye, a small dark pupil, a slim dark rim, set forward on the bare face
 * skin and looking ahead down the bill; an upper lid in the face skin's colour tucked up out of sight at rest that comes
 * down to blink. Half the segments, front halves only, merged.
 */
const eyeStyle = (variant: BoboVariant): EyeStyle => {
  const P = PALETTES[variant]
  return {
    scale: EYE_SCALE,
    mound: false,
    iris: 0.88,
    pupil: 0.34,
    pupilLift: 0.014,
    ball: '#f4eed2',
    lid: { color: hex(P.colors.skin), cover: 0.1, depth: 1 },
    rim: 'pink',
    gaze: 'forward',
    rimColors: ['#22232e', '#5a5c6c'],
    rimTube: 0.0026,
    rimRadius: 0.058,
    innerTube: 0,
    irisColor: P.iris,
    slide: 0.4,
    converge: 0.35,
    detail: 0.5,
    front: true,
  }
}
/** the upper lid's turn over the eye (rad): at rest (turned up out of sight), and shut */
const LID_TURN = { open: -0.45, shut: 1.4 }

/** Square, tile-sized paper flaps at the silhouette only, lying close (kept only on the folded wing tips and the tail's
 * edge: see FLAP_KEEP in ./bobo.ts). */
const OUTLINE: OutlineFlapSettings = {
  density: 900,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this: the eyes are turned forward, so the far
 * one still shows past the bill from the front and some way round */
const EYE_HIDE = -0.25

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }

const viewsFor = (sky: string): Record<BoboView, ViewConfig> => ({
  side: { bg: sky, cam: [-0.1, 0.55, 3.3], target: [-0.1, 0.46, 0], fov: 30, bobo: AT_ORIGIN, fox: null, headYaw: 0 },
  threequarter: { bg: sky, cam: [1.95, 1.05, -2.2], target: [-0.05, 0.44, 0], fov: 30, bobo: AT_ORIGIN, fox: null, headYaw: -0.12 },
  front: { bg: sky, cam: [3.1, 0.62, 0], target: [0, 0.46, 0], fov: 30, bobo: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#8ec9f0',
    cam: [2.2, 1.9, -5.0],
    target: [-0.7, 0.6, -0.8],
    fov: 40,
    // a little nearer the camera than the fox, so the two read at their real sizes
    bobo: { pos: [0.4, 0, -0.3], yaw: 0 },
    fox: [-1.5, 0, -1.3],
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
function boboSkin(bobo: Bobo, variant: BoboVariant, eyeScale: number, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  const colors = boboPaper(variant)
  if (paper === 'strips') {
    const keepOff = bobo.eyes.map((e) => ({ p: e.p, r: 0.085 * eyeScale }))
    const p = stripPaper(bobo.tiles, strips, colors, { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: () => p.dispose() }
  }
  const { material, texture } = tileMaterial(bobo.tiles, tiles, colors, { bare: BARE, ink: boboInk(variant), shade: true, line: true })
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

/** The wings' paper: always the tile mosaic (they are rigid pieces of their own, see BoboWings in ./bobo.ts). */
function wingSkin(bobo: Bobo, variant: BoboVariant, tiles: TileLook) {
  const { material, texture } = tileMaterial(bobo.wings.tiles, tiles, boboPaper(variant), { bare: BARE, shade: true })
  return {
    material: material as THREE.Material,
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

/** The fish: a flat crepe-paper sardine (a silver-blue back, a marigold band and forked tail), its length along +x (the
 * head at +x), upright (its height along y), thin across z; about 0.15 long. */
function fishGeometry() {
  const sh = new THREE.Shape()
  sh.moveTo(0.08, 0)
  sh.bezierCurveTo(0.075, 0.024, 0.02, 0.026, -0.03, 0.017)
  sh.lineTo(-0.058, 0.007)
  sh.lineTo(-0.085, 0.028)
  sh.lineTo(-0.078, 0)
  sh.lineTo(-0.085, -0.028)
  sh.lineTo(-0.058, -0.007)
  sh.lineTo(-0.03, -0.017)
  sh.bezierCurveTo(0.02, -0.026, 0.075, -0.024, 0.08, 0)
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.0025, bevelSegments: 2, curveSegments: 10 })
  g.translate(0, 0, -0.004)
  g.scale(0.9, 0.9, 1)
  const pos = g.attributes.position as THREE.BufferAttribute
  const col = new Float32Array(pos.count * 3)
  const back = new THREE.Color('#5d86b8')
  const belly = new THREE.Color('#dfe8f0')
  const band = new THREE.Color('#f4a81c')
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const c = x < -0.05 || (x > 0.0 && x < 0.016) ? band : y > 0.004 ? back : belly
    col.set([c.r, c.g, c.b], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return g
}

/** The animation panel: which clip, and how much of each motion (see walkPose / idlePose / eatPose / flapPose /
 * cortejoPose). */
const BOBO_ANIM: AnimSpec = {
  pinata: 'bobo',
  clips: [
    { key: 'walk', label: 'Walk (waddle)' },
    { key: 'idle', label: 'Idle (bob, tilt)' },
    { key: 'eat', label: 'Eat (fish, gulp)' },
    { key: 'flap', label: 'Flap wings' },
    { key: 'cortejo', label: 'Cortejo (foot dance, sky-point)' },
  ],
  duration: 10,
  channels: [
    { key: 'legs', label: 'Legs', value: 1, only: ['walk', 'idle', 'flap', 'cortejo'] },
    { key: 'head', label: 'Head & neck', value: 1 },
    { key: 'wings', label: 'Wings', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'bob', label: 'Body (rock, bob)', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

/** The panel's Variant menu: the kept variants (the user's picks), the real booby in three colourings. */
const VARIANT_OPTIONS: { key: BoboVariant; label: string }[] = [
  { key: 'AA', label: 'AA · Patas azules' },
  { key: 'AB', label: 'AB · Pastel' },
  { key: 'AC', label: 'AC · Alebrije' },
]

const CLIPS = { walk: walkPose, idle: idlePose, eat: eatPose, flap: flapPose, cortejo: cortejoPose } as const

export type BoboMesh = 'simple' | 'full'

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

function BoboBody({ mesh, variant, ...props }: BodyProps & { mesh: BoboMesh; variant: BoboVariant }) {
  const baked = useBaked('bobo', variant, EYE_SCALE, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  // (a variant picked in the panel: the last model stays up until the new one has baked)
  const last = useRef<{ bobo: Bobo; variant: BoboVariant } | null>(null)
  if (baked && last.current?.bobo !== baked) last.current = { bobo: baked, variant }
  const shown = last.current
  return shown ? <BoboModel {...props} bobo={shown.bobo} variant={shown.variant} /> : null
}

const _m = new THREE.Matrix4()
const _inv = new THREE.Matrix4()
const _p = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _q2 = new THREE.Quaternion()
const _s = new THREE.Vector3()
const X_AXIS = new THREE.Vector3(1, 0, 0)

function BoboModel({ cfg, freeze, at, bobo, variant, paper, flaps, look, tileLook, anim }: BodyProps & { bobo: Bobo; variant: BoboVariant }) {
  const R: BoboRig = bobo.rig
  const eye = useMemo(() => eyeStyle(variant), [variant])
  const rig = useMemo(() => {
    const skin = boboSkin(bobo, variant, eye.scale, paper, look, tileLook)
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
    const body = new THREE.SkinnedMesh(bobo.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(bobo.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    // things riding on a bone are placed in rest-pose coordinates under an offset group
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const pv = pivots[i]!
      g.position.set(-pv[0], -pv[1], -pv[2])
      bone.add(g)
      return g
    })
    // every bone's flaps in one mesh, each riding its bone
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: bobo.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    // the wings, one mesh: each folded plate rides its wing bone; each open wing a bone of its own on the body at the
    // shoulder, its hand a bone on it at the wrist (see wingPose)
    const wingPaper = wingSkin(bobo, variant, tileLook)
    const oy = bobo.wings.openY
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
    const wings = new THREE.SkinnedMesh(bobo.wings.geo, wingPaper.material)
    // (bound as is: each vertex lands at its bone's world matrix × its inverse, i.e. rides the bone from its rest place)
    wings.bind(new THREE.Skeleton(wingBones, inverses), new THREE.Matrix4())
    wings.frustumCulled = false
    const group = new THREE.Group()
    group.add(body, wings, ...shells, ...flapMeshes)
    const dispose = () => {
      skin.dispose()
      wingPaper.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, open, hand, headAttach: attach[HEAD_BONE]!, dispose }
  }, [bobo, R, variant, eye.scale, paper, flaps, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(
    () => () => {
      bobo.body.dispose()
      bobo.wings.geo.dispose()
    },
    [bobo],
  )

  // the camera in the bobo's rest space (the eyes look forward, but Eye takes it)
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.bobo.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.bobo.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // An eye turned well away from the camera is behind the head; hide it (and its lid with it), every frame against
  // the live camera, so orbiting and head turns never leave an eye missing.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    bobo.eyes.forEach((e, i) => {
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

  // the meal, for the eat clip only: a puddle at the bill's dip and a paper fish in it, placed by putting the dip's
  // pose on the rig (the grip, between the mandibles near the tip, lands on the fish); the fish is then held in the bill
  // (its place in the head's frame at the pick), flipped head first, and slid into the mouth
  const catchProps = useMemo(() => {
    applyPose(rig.bones, eatPose(FISH.pick + 0.05, 0, { legs: 1, head: 1, wings: 1, tail: 1, bob: 1, rate: 1 }, R), R)
    rig.group.updateMatrixWorld(true)
    const toGroup = new THREE.Matrix4().copy(rig.group.matrixWorld).invert()
    const head = new THREE.Matrix4().multiplyMatrices(toGroup, rig.headAttach.matrixWorld)
    const grip = new THREE.Vector3(...gripOf(R)).applyMatrix4(head)
    const ground = new THREE.Matrix4().compose(grip, new THREE.Quaternion(), new THREE.Vector3(1, 1, 1))
    const held = new THREE.Matrix4().copy(head).invert().multiply(ground)
    const q0 = new THREE.Quaternion()
    const p0 = new THREE.Vector3()
    held.decompose(p0, q0, new THREE.Vector3())
    // aligned in the bill for the swallow: its length along the bill, the head toward the throat, upright in the gape
    const u = new THREE.Vector3(...R.bill.u)
    const v = new THREE.Vector3(...R.bill.v)
    const q1 = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(u.clone().negate(), v, new THREE.Vector3(0, 0, -1)))
    const into = R.bill.back + 0.02
    const fishMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })
    const fish = new THREE.Mesh(fishGeometry(), fishMat)
    fish.matrixAutoUpdate = false
    fish.frustumCulled = false
    // the puddle: a disc of water, deeper blue in the middle
    const disc = new THREE.CircleGeometry(0.22, 40)
    const dp = disc.attributes.position as THREE.BufferAttribute
    const dc = new Float32Array(dp.count * 3)
    const deep = new THREE.Color('#5c9fd0')
    const edge = new THREE.Color('#a6d2ee')
    for (let i = 0; i < dp.count; i++) {
      const c = deep.clone().lerp(edge, Math.hypot(dp.getX(i), dp.getY(i)) / 0.22)
      dc.set([c.r, c.g, c.b], i * 3)
    }
    disc.setAttribute('color', new THREE.BufferAttribute(dc, 3))
    const puddleMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 })
    const puddle = new THREE.Mesh(disc, puddleMat)
    puddle.rotation.x = -Math.PI / 2
    puddle.position.set(grip.x - 0.01, 0.004, grip.z)
    const dispose = () => {
      fish.geometry.dispose()
      fishMat.dispose()
      disc.dispose()
      puddleMat.dispose()
    }
    return { fish, puddle, ground, p0, q0, q1, grip: new THREE.Vector3(...gripOf(R)), u, v, into, dispose }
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
    // flipped: up out of the bill in a little arc, turning head first (with a roll), back into the gape; then slid in
    const k = f.toss
    _p.copy(c.p0).lerp(c.grip, k).addScaledVector(c.v, 0.1 * Math.sin(Math.PI * k))
    _q.copy(c.q0).slerp(c.q1, k)
    _q2.setFromAxisAngle(X_AXIS, 2 * Math.PI * k)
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
    const amount: BoboAmount = { legs: v.legs ?? 1, head: v.head ?? 1, wings: v.wings ?? 1, tail: v.tail ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'walk'
    const time = freeze ? (at ?? 0) : anim.time
    let pose: BoboPose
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
    <group position={cfg.bobo.pos} rotation-y={cfg.bobo.yaw}>
      <primitive object={rig.group} />
      <primitive object={catchProps.puddle} />
      <primitive object={catchProps.fish} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs, another
          variant) would otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          bobo.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[-0.1, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[1.5, 0.85]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

/** the fox keeps its own (the colibrí's) silhouette flaps */
const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

export function BoboStage({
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
  view: BoboView
  variant: BoboVariant
  /** a variant picked in the panel (the route puts it in ?variant=) */
  onVariant: (v: BoboVariant) => void
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: BoboMesh
  knobs?: string
  /** the animation to start with (walk | idle | eat | flap | cortejo) */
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
  const variants = useMemo<AnimVariants>(
    () => ({ label: 'Variant', options: VARIANT_OPTIONS, value: variant, onChange: (k) => onVariant(k as BoboVariant) }),
    [variant, onVariant],
  )
  // frozen (screenshots): no panel, the standing pose
  const { controls: anim, panel } = useAnimControls(BOBO_ANIM, { hidden: freeze, clip, variants })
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
        <BoboBody cfg={cfg} freeze={freeze} at={at} variant={variant} paper={paper} flaps={showFlaps} mesh={mesh} look={look} tileLook={tileLook} anim={anim} />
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
