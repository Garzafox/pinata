// PROTOTYPE — el quetzal on a plain stage (?view=side|threequarter|front|withfox|low, ?clip=walk|idle|eat|flap|display,
// ?freeze=1, ?at=<s>: with freeze, the clip held at that time), with the animation panel. One bird: the real male in
// his real colours (the user's pick of pass 1's three shapes and three palettes).
// Same paper, lights and eye as the cardenal and the fox so they read as one world; `withfox` stands him next to the fox.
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
  FROZEN,
  FRUIT,
  HEAD_BONE,
  MESH_SIMPLIFY,
  PAL,
  QUETZAL_INK,
  QUETZAL_PAPER,
  type Quetzal,
  type QuetzalAmount,
  type QuetzalPose,
  REGIONS,
  type WingRig,
  applyPose,
  blinkAt,
  bonePivots,
  displayPose,
  eatPose,
  flapPose,
  fruitAt,
  fruitGulp,
  fruitHold,
  idlePose,
  walkPose,
  wingRig,
} from './quetzal'
import s from './Quetzal.module.css'

export type QuetzalView = 'side' | 'threequarter' | 'front' | 'withfox' | 'low'

interface ViewConfig {
  bg: string | null
  cam: V3
  target: V3
  fov: number
  /** where the quetzal stands (world) and his heading (rad about y; 0 = bill toward +x) */
  bird: { pos: V3; yaw: number }
  fox: V3 | null
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

/** the eye's size on the head */
const EYE_SCALE = 0.5

const rgb = (c: [number, number, number]) => `rgb(${c[0]},${c[1]},${c[2]})`

/**
 * A quetzal's eye: big and dark, a near-black iris filling most of it round a black pupil, a sliver of eyeball, a slim
 * rim in the eye ring's dark so the eye sits flush in the head; an upper lid in the head's colour, tucked up out of
 * sight at rest, that comes down to blink. Merged, half the segments, front halves only.
 */
const eyeStyle = (scale: number, ring: string, head: string, iris: string): EyeStyle => ({
  scale,
  mound: false,
  iris: 0.86,
  rim: 'pink',
  gaze: 'forward',
  rimColors: [ring, ring],
  rimTube: 0.0045,
  rimRadius: 0.062,
  innerTube: 0,
  irisColor: iris,
  ball: '#f1ebe0',
  pupil: 0.55,
  pupilLift: 0.012,
  lid: { color: head, cover: 0.1, depth: 1 },
  slide: 0.5,
  converge: 0.15,
  detail: 0.5,
  front: true,
})
/** the upper lid's turn over the eye (rad): at rest (turned up out of sight), and shut */
const LID_TURN = { open: -0.45, shut: 1.4 }

/** Square, tile-sized paper flaps at the silhouette only, sparse (see bodyFlaps in ./quetzal.ts). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.12,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.028, length: 0.032, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this */
const EYE_HIDE = -0.3

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }

/** The framing: the middle of what must show (x, y) and how far the side camera stands back (his streamers reach far
 * behind him), and the soft shadow under him (centre x, length, width). */
const FRAME = { cx: -0.62, cy: 0.36, dist: 3.25, shadow: [-0.45, 2.0, 0.5] as [number, number, number] }

/** the views (bg null: the colours' background) */
const VIEWS: Record<QuetzalView, ViewConfig> = (() => {
  const f = FRAME
  const k = f.dist / 2.45
  return {
    side: { bg: null, cam: [f.cx, f.cy + 0.06, f.dist], target: [f.cx, f.cy, 0], fov: 30, bird: AT_ORIGIN, fox: null, headYaw: 0 },
    threequarter: {
      bg: null,
      cam: [f.cx * 0.6 + 1.62 * k, f.cy + 0.6 * k, -1.72 * k],
      target: [f.cx * 0.6, f.cy - 0.02, 0],
      fov: 30,
      bird: AT_ORIGIN,
      fox: null,
      headYaw: -0.15,
    },
    front: { bg: null, cam: [2.4, 0.62, 0], target: [0, 0.37, 0], fov: 30, bird: AT_ORIGIN, fox: null, headYaw: 0 },
    low: { bg: null, cam: [1.4, 0.24, 1.4], target: [0.05, 0.3, 0], fov: 30, bird: AT_ORIGIN, fox: null, headYaw: 0 },
    // the garden birds' withfox framing (the cardenal's), the quetzal a little further right and turned a little toward
    // the camera so his streamers run back behind him, clear of the fox
    withfox: {
      bg: '#8ec9f0',
      cam: [2.1, 2.1, -4.5],
      target: [-0.62, 0.66, -0.95],
      fov: 39,
      bird: { pos: [0.7, 0, -0.6], yaw: 0.45 },
      fox: [-1.35, 0, -1.3],
      headYaw: -0.2,
    },
  }
})()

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

/** A paper aguacatillo (the quetzal's wild avocado) on its branch, centred on the fruit: an olive-shaped berry, nearly
 * black-green, faceted like folded paper, on a short stalk under a slim branch that arches back to a sapling's trunk
 * standing on the ground ahead of him and off to his left (so no view's face is hidden behind it), leaves along the
 * branch and a tuft at the trunk's top. The fruit is its own mesh (it leaves with the bird); the rest is one. */
function fruitGeometry() {
  const g = new THREE.SphereGeometry(1, 10, 7)
  g.scale(0.02, 0.027, 0.02)
  g.deleteAttribute('uv')
  return g.toNonIndexed()
}
/** the branch and the sapling (fruit-local: the fruit at the origin, +x his forward, +z his left) */
const BRANCH = {
  /** where the trunk stands (x, z) and its top's height */
  trunk: [0.3, 0.3] as [number, number],
  top: 0.48,
  /** the branch's centre line from just past the stalk's top to the trunk */
  arch: [
    [-0.015, 0.08, 0],
    [0.02, 0.09, 0.008],
    [0.1, 0.135, 0.075],
    [0.2, 0.185, 0.175],
    [0.29, 0.23, 0.285],
  ] as V3[],
}
/** `ground`: the ground's height in the fruit's frame (below it, negative) */
function twigGeometry(ground: number) {
  const parts: THREE.BufferGeometry[] = []
  const col = (g: THREE.BufferGeometry, c: string) => {
    const k = new THREE.Color(c)
    const n = g.attributes.position!.count
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => [k.r, k.g, k.b][i % 3]!), 3))
    g.deleteAttribute('uv')
    return g.index ? g.toNonIndexed() : g
  }
  /** a faceted tube along `pts`, its radius from r0 to r1 (a smooth taper) */
  const limb = (pts: V3[], r0: number, r1: number, c: string) => {
    const curve = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)))
    const segs = 14
    const radial = 6
    const g = new THREE.TubeGeometry(curve, segs, 1, radial, false)
    const p = g.attributes.position as THREE.BufferAttribute
    const c0 = new THREE.Vector3()
    for (let v = 0; v < p.count; v++) {
      const u = Math.floor(v / (radial + 1)) / segs
      curve.getPointAt(u, c0)
      const r = r0 + (r1 - r0) * u
      p.setXYZ(v, c0.x + (p.getX(v) - c0.x) * r, c0.y + (p.getY(v) - c0.y) * r, c0.z + (p.getZ(v) - c0.z) * r)
    }
    return col(g, c)
  }
  // the stalk up from the fruit to the branch
  const stalk = new THREE.CylinderGeometry(0.0035, 0.0035, 0.06, 5)
  stalk.translate(0, 0.055, 0)
  parts.push(col(stalk, '#6b5a3a'))
  // the branch (thin at its tip past the stalk, thicker where it leaves the trunk) and the trunk, from a hair under the
  // ground (its open end hidden) up past the branch to a point
  const [tx, tz] = BRANCH.trunk
  parts.push(limb([...BRANCH.arch], 0.006, 0.014, '#7a5a3c'))
  parts.push(
    limb(
      [
        [tx + 0.03, ground - 0.02, tz + 0.02],
        [tx + 0.02, ground * 0.5, tz + 0.01],
        [tx, 0.22, tz],
        [tx - 0.03, BRANCH.top, tz - 0.02],
      ],
      0.032,
      0.004,
      '#6e5034',
    ),
  )
  // a root flare where the trunk meets the ground
  const flare = new THREE.ConeGeometry(0.06, 0.07, 7, 1, true)
  flare.translate(tx + 0.03, ground + 0.035 - 0.01, tz + 0.02)
  parts.push(col(flare, '#6e5034'))
  // leaves: long paper ovals folded down the middle, their stems on the wood, hanging
  const leaf = (at: V3, turn: number, droop: number, size = 1) => {
    const l = new THREE.CircleGeometry(1, 8)
    l.scale(0.11 * size, 0.04 * size, 1)
    const p = l.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.abs(p.getY(i)) * 0.6 * size)
    l.translate(0.105 * size, 0, 0)
    l.rotateX(Math.PI / 2)
    l.rotateZ(-droop)
    l.rotateY(turn)
    l.translate(...at)
    return col(l, '#3f7a3a')
  }
  const arch = BRANCH.arch
  // (only on the branch's outer half, turned out to his left, toward the trunk's side, so none hangs over his face)
  parts.push(leaf(arch[3]!, -2.3, 0.5), leaf(arch[3]!, -1.2, 0.7, 0.9), leaf(arch[4]!, -1.8, 0.6))
  const top: V3 = [tx - 0.03, BRANCH.top - 0.01, tz - 0.02]
  for (let i = 0; i < 5; i++) parts.push(leaf(top, (i * 2 * Math.PI) / 5 + 0.3, 0.35 + 0.15 * (i % 2), 1.1))
  const geo = mergeGeometries(parts)!
  for (const q of parts) q.dispose()
  geo.computeVertexNormals()
  return geo
}

/** The four wing pieces in one geometry, each vertex wholly on its piece's bone (skinIndex = the piece). */
function wingPiecesGeometry(pieces: THREE.BufferGeometry[]) {
  const parts = pieces.map((p, i) => {
    const g = p.clone()
    const n = g.attributes.position!.count
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4).map((_, j) => (j % 4 ? 0 : i)), 4))
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(n * 4).map((_, j) => (j % 4 ? 0 : 1)), 4))
    return g
  })
  const geo = mergeGeometries(parts)!
  for (const p of parts) p.dispose()
  return geo
}

function quetzalSkin(bird: Quetzal, paper: PaperMode, strips: StripLook, tiles: TileLook, eyeScale: number) {
  const colors = QUETZAL_PAPER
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
  const { material, texture } = tileMaterial(bird.tiles, tiles, colors, { bare: BARE, ink: QUETZAL_INK, bias: true, shade: true, line: true })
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
const QUETZAL_ANIM: AnimSpec = {
  pinata: 'quetzal',
  clips: [
    { key: 'walk', label: 'Hop (walk)' },
    { key: 'idle', label: 'Idle (comb, streamers sway)' },
    { key: 'eat', label: 'Pluck an aguacatillo (eat)' },
    { key: 'flap', label: 'Flap wings' },
    { key: 'display', label: 'Display flight' },
  ],
  duration: 7.6,
  channels: [
    { key: 'legs', label: 'Legs', value: 1, only: ['walk', 'display'] },
    { key: 'head', label: 'Head & bill', value: 1 },
    { key: 'crest', label: 'Crest', value: 1 },
    { key: 'wings', label: 'Wings', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'streamers', label: 'Streamers', value: 1 },
    { key: 'bob', label: 'Body', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

type ClipFn = (t: number, headYaw: number, a: QuetzalAmount | undefined) => QuetzalPose
const CLIPS: Record<string, ClipFn> = {
  walk: walkPose,
  idle: idlePose,
  eat: eatPose,
  flap: flapPose,
  display: displayPose,
}

export type QuetzalMesh = 'simple' | 'full'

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

function QuetzalBody({ mesh, ...props }: BodyProps & { mesh: QuetzalMesh }) {
  const bird = useBaked('quetzal', EYE_SCALE, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return bird ? <QuetzalModel {...props} bird={bird} /> : null
}

const EYE = eyeStyle(EYE_SCALE, rgb(PAL.colors.ring), rgb(PAL.colors.head), PAL.iris)

function QuetzalModel({ cfg, freeze, at, bird, paper, flaps, look, tileLook, anim }: BodyProps & { bird: Quetzal }) {
  const eyeScale = EYE_SCALE
  const pivots = useMemo(() => bonePivots(), [])
  const rig = useMemo(() => {
    const skin = quetzalSkin(bird, paper, look, tileLook, eyeScale)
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
    const flapSets = flaps ? bones.map((_, i) => ({ flaps: bird.flaps[i]!, look: OUTLINE.look, parent: attach[i]! as THREE.Object3D })) : []
    // the wings: each an arm hinged on the body (its folded rest pose undone, so it turns in its own open frame) and a
    // hand hinged on the arm's wrist (see wingRig); their edge flaps (the coverts' fringe) ride the pieces themselves.
    // The four pieces are one skinned mesh (one draw call): each rigid on a bone of its own placed where the piece's
    // mesh would sit.
    const f = bird.wings.fold
    const unfold = new THREE.Quaternion(...bird.wings.foldQ).invert()
    const pieceBones = bird.wings.pieces.map(() => new THREE.Bone())
    const wings = ([0, 1] as const).map((side) => {
      const m = side ? -1 : 1
      const arm = new THREE.Group()
      const undo = new THREE.Group()
      undo.quaternion.set(unfold.x * m, unfold.y * m, unfold.z, unfold.w)
      const armMesh = pieceBones[side * 2]!
      armMesh.position.set(-f[0], -f[1], -f[2] * m)
      undo.add(armMesh)
      const hand = new THREE.Group()
      const handMesh = pieceBones[side * 2 + 1]!
      handMesh.position.set(0, 0, -bird.wings.arm * m)
      hand.add(handMesh)
      arm.add(undo, hand)
      attach[BODY_BONE]!.add(arm)
      if (flaps) {
        flapSets.push({ flaps: bird.wings.flaps[side * 2]!, look: OUTLINE.look, parent: armMesh })
        flapSets.push({ flaps: bird.wings.flaps[side * 2 + 1]!, look: OUTLINE.look, parent: handMesh })
      }
      const w: WingRig = { armPos: new THREE.Vector3(), armQ: new THREE.Quaternion(), handPos: new THREE.Vector3(), handQ: new THREE.Quaternion() }
      return { side, arm, hand, at: w }
    })
    const wingGeo = wingPiecesGeometry(bird.wings.pieces)
    const wingMesh = new THREE.SkinnedMesh(wingGeo, skin.wings)
    // the pieces are drawn in their bones' own frames: identity inverses and bind matrix
    wingMesh.bind(new THREE.Skeleton(pieceBones, pieceBones.map(() => new THREE.Matrix4())), new THREE.Matrix4())
    wingMesh.frustumCulled = false
    const flapMeshes = riggedFlaps(flapSets)
    const group = new THREE.Group()
    group.add(body, wingMesh, ...shells, ...flapMeshes)
    // the fruit: hanging where the bill closes on it at the bite (the bite's pose put on the rig once), then held across
    // the bill (riding the head) until it slides down the throat
    applyPose(bones, eatPose(FRUIT.take - 0.03, 0, undefined))
    group.updateMatrixWorld(true)
    const hold = new THREE.Vector3(...fruitHold())
    const gulp = new THREE.Vector3(...fruitGulp())
    const bite = hold.clone().applyMatrix4(attach[HEAD_BONE]!.matrixWorld)
    const fruitGeo = fruitGeometry()
    const fruitMat = new THREE.MeshStandardMaterial({ color: '#2b3a24', roughness: 0.75, flatShading: true })
    const twigGeo = twigGeometry(-bite.y)
    const twigMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true, side: THREE.DoubleSide })
    const hanging = new THREE.Mesh(fruitGeo, fruitMat)
    const twig = new THREE.Mesh(twigGeo, twigMat)
    const tree = new THREE.Group()
    tree.position.copy(bite)
    tree.add(hanging, twig)
    const held = new THREE.Mesh(fruitGeo, fruitMat)
    held.position.copy(hold)
    attach[HEAD_BONE]!.add(held)
    const dispose = () => {
      skin.dispose()
      wingGeo.dispose()
      fruitGeo.dispose()
      fruitMat.dispose()
      twigGeo.dispose()
      twigMat.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, wings, headAttach: attach[HEAD_BONE]!, tree, hanging, held, hold, gulp, dispose }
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
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    bird.eyes.forEach((e, i) => {
      const g = eyeGroups.current[i]
      if (!g) return
      const w = eyeWorld
      rig.headAttach.getWorldQuaternion(w.q)
      w.n.set(e.n[0], e.n[1], e.n[2]).applyQuaternion(w.q)
      w.p.set(e.p[0], e.p[1], e.p[2]).applyMatrix4(rig.headAttach.matrixWorld)
      w.to.copy(camera.position).sub(w.p).normalize()
      g.visible = w.to.dot(w.n) > EYE_HIDE
    })
  }
  const updateLids = (shut: number) => {
    for (const lid of lidGroups.current) if (lid) lid.rotation.x = LID_TURN.open + (LID_TURN.shut - LID_TURN.open) * shut
  }

  const shadow = useRef<THREE.Mesh>(null)
  const sh = FRAME.shadow
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount: QuetzalAmount = {
      legs: v.legs ?? 1,
      head: v.head ?? 1,
      crest: v.crest ?? 1,
      wings: v.wings ?? 1,
      tail: v.tail ?? 1,
      streamers: v.streamers ?? 1,
      bob: v.bob ?? 1,
      rate: v.rate ?? 1,
    }
    const clip = anim.clip in CLIPS ? anim.clip : 'walk'
    const fn = CLIPS[clip]!
    const time = freeze ? (at ?? 0) : anim.time
    const standing = freeze && at === undefined
    const pose: QuetzalPose = standing ? { ...FROZEN, headYaw: cfg.headYaw } : freeze ? fn(at ?? 0, cfg.headYaw, undefined) : fn(anim.time, cfg.headYaw, amount)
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
    updateLids(standing ? 0 : blinkAt(time))
    // the fruit and its twig, only while he eats (not under the frozen standing pose): hanging, then in his bill, then
    // sliding down his throat
    const eating = clip === 'eat' && !standing
    rig.tree.visible = eating
    const fr = fruitAt(time, freeze ? 1 : amount.rate)
    rig.hanging.visible = eating && !fr.held
    rig.held.visible = eating && fr.held && fr.shown
    rig.held.position.lerpVectors(rig.hold, rig.gulp, fr.slide)
    rig.held.scale.setScalar(1 - 0.5 * fr.slide)
    if (shadow.current) {
      const k = Math.max(0.4, 1 - pose.bob * 2 - pose.hop * 1.6)
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.bird.pos} rotation-y={cfg.bird.yaw}>
      <primitive object={rig.group} />
      <primitive object={rig.tree} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, a new bake) would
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
      <mesh ref={shadow} position={[sh[0], 0.002, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[sh[1], sh[2]]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#22302a" />
      </mesh>
    </group>
  )
}

const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

export function QuetzalStage({
  view,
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
  view: QuetzalView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: QuetzalMesh
  knobs?: string
  /** the animation to start with (walk | idle | eat | flap | display) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the standing pose */
  at?: number
  /** a camera and its target overriding the view's (close-ups of an open bill or wing from any angle) */
  cam?: V3
  target?: V3
}) {
  const cfg = useMemo(() => ({ ...VIEWS[view], ...(cam ? { cam } : {}), ...(target ? { target } : {}) }), [view, cam, target])
  const bg = cfg.bg ?? PAL.bg
  const { controls: anim, panel } = useAnimControls(QUETZAL_ANIM, { hidden: freeze, clip })
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  const foxCfg = useMemo(() => {
    const p = cfg.fox ?? [0, 0, 0]
    const c: [number, number, number] = [cfg.cam[0] - p[0], cfg.cam[1] - p[1], cfg.cam[2] - p[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam: c }, paper, knobs)
  }, [cfg, paper, knobs])
  const showFlaps = flaps ?? (paper !== 'strips' || look.flaps)
  return (
    <div className={s.page} style={{ background: bg }}>
      <Canvas key={`${view}-${paper}-${knobs}-${cfg.cam.join()}-${cfg.target.join()}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <QuetzalBody
          cfg={cfg}
          freeze={freeze}
          at={at}
          paper={paper}
          flaps={showFlaps}
          mesh={mesh}
          look={look}
          tileLook={tileLook}
          anim={anim}
        />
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
