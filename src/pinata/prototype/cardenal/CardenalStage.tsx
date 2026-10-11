// PROTOTYPE — el cardenal on a plain stage (?view=side|threequarter|front|withfox|low, ?clip=walk|idle|eat|flap|sing,
// ?freeze=1, ?at=<s>: with freeze, the clip held at that time), with the animation panel. ?variant=AD|CD — the two kept
// pairings (the real shape A and the fiesta shape C, both in the hembra's colours D), each baked on its own; also picked
// in the panel's Variant menu, which swaps the model in place.
// Same paper, lights and eye as the paloma and the fox so they read as one world; `withfox` stands him next to the fox.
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
  type Cardenal,
  type CardenalAmount,
  type CardenalPose,
  type CardenalVariant,
  FROZEN,
  HEAD_BONE,
  MESH_SIMPLIFY,
  PALETTE,
  REGIONS,
  type WingRig,
  applyPose,
  blinkAt,
  bonePivots,
  cardenalInk,
  cardenalPaper,
  eatPose,
  flapPose,
  idlePose,
  SEED,
  seedAt,
  seedHold,
  singPose,
  walkPose,
  wingRig,
} from './cardenal'
import s from './Cardenal.module.css'

export type CardenalView = 'side' | 'threequarter' | 'front' | 'withfox' | 'low'

interface ViewConfig {
  bg: string | null
  cam: V3
  target: V3
  fov: number
  /** where the cardenal stands (world) and his heading (rad about y; 0 = bill toward +x) */
  bird: { pos: V3; yaw: number }
  fox: V3 | null
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

/** the eye's size on each shape's head */
const EYE_SCALE: Record<CardenalVariant, number> = { AD: 0.44, CD: 0.42 }

/** The kept variants (the user's picks: a shape, then the colours it wears): the panel's names. */
export const CARDENAL_VARIANTS: { key: CardenalVariant; label: string }[] = [
  { key: 'AD', label: 'AD · Real hembra' },
  { key: 'CD', label: 'CD · Fiesta hembra' },
]

const rgb = (c: [number, number, number]) => `rgb(${c[0]},${c[1]},${c[2]})`

/**
 * A cardinal's eye: a dark brown iris filling most of it round a black pupil, a cream sliver of eyeball, a slim rim in
 * the mask's own colour so the eye sits flush in the mask; an upper lid in the mask's colour, tucked up out of sight at
 * rest, that comes down to blink. Merged, half the segments, front halves only.
 */
const eyeStyle = (scale: number, mask: string, iris: string): EyeStyle => ({
  scale,
  mound: false,
  iris: 0.8,
  rim: 'pink',
  gaze: 'forward',
  rimColors: [mask, mask],
  rimTube: 0.0045,
  rimRadius: 0.062,
  innerTube: 0,
  irisColor: iris,
  ball: '#f3ebe2',
  pupil: 0.5,
  pupilLift: 0.013,
  lid: { color: mask, cover: 0.12, depth: 1 },
  slide: 0.5,
  converge: 0.15,
  detail: 0.5,
  front: true,
})
/** the upper lid's turn over the eye (rad): at rest (turned up out of sight), and shut */
const LID_TURN = { open: -0.45, shut: 1.4 }

/** Square, tile-sized paper flaps at the silhouette only, sparse (see bodyFlaps in ./cardenal.ts). */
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

/** the views (bg null: the hembra colours' background) */
const VIEWS: Record<CardenalView, ViewConfig> = {
  side: { bg: null, cam: [-0.18, 0.38, 2.45], target: [-0.18, 0.33, 0], fov: 30, bird: AT_ORIGIN, fox: null, headYaw: 0 },
  threequarter: { bg: null, cam: [1.5, 0.88, -1.68], target: [-0.12, 0.31, 0], fov: 30, bird: AT_ORIGIN, fox: null, headYaw: -0.15 },
  front: { bg: null, cam: [2.2, 0.6, 0], target: [0, 0.34, 0], fov: 30, bird: AT_ORIGIN, fox: null, headYaw: 0 },
  low: { bg: null, cam: [1.4, 0.22, 1.4], target: [0.05, 0.26, 0], fov: 30, bird: AT_ORIGIN, fox: null, headYaw: 0 },
  // the paloma's withfox framing, so the garden birds read at the same scale
  withfox: {
    bg: '#8ec9f0',
    cam: [2.1, 2.1, -4.5],
    target: [-0.62, 0.66, -0.95],
    fov: 39,
    bird: { pos: [0.45, 0, -0.55], yaw: 0 },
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

/** A paper sunflower seed (centred, its length along x): a flattened teardrop, charcoal with cream stripes along it. */
function seedGeometry(len = 0.044) {
  const g = new THREE.SphereGeometry(1, 10, 6)
  const pos = g.attributes.position as THREE.BufferAttribute
  const col = new Float32Array(pos.count * 3)
  const dark = new THREE.Color('#1c181a')
  const light = new THREE.Color('#e6dccb')
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    // a teardrop: fatter at the back (−x), pointed at the front
    const k = 0.75 + 0.25 * -x
    pos.setXYZ(i, x * len * 0.5, pos.getY(i) * len * 0.2 * k, pos.getZ(i) * len * 0.3 * k)
    const a = Math.atan2(pos.getY(i), pos.getZ(i))
    const c = Math.cos(a * 6) > 0.8 ? light : dark
    col.set([c.r, c.g, c.b], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.deleteAttribute('uv')
  g.computeVertexNormals()
  return g
}

/** a few seeds scattered on the ground round (x, z), one draw call (the one he takes is its own mesh) */
function seedScatter(x: number, z: number) {
  let seed = 11
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  const parts: THREE.BufferGeometry[] = []
  for (let i = 0; i < 6; i++) {
    const g = seedGeometry(0.038 + rand() * 0.01)
    g.rotateY(rand() * Math.PI * 2)
    const a = rand() * Math.PI * 2
    const d = 0.05 + rand() * 0.07
    g.translate(x + Math.cos(a) * d, 0.005, z + Math.sin(a) * d)
    parts.push(g)
  }
  const geo = mergeGeometries(parts)!
  for (const p of parts) p.dispose()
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

function cardenalSkin(bird: Cardenal, paper: PaperMode, strips: StripLook, tiles: TileLook, eyeScale: number) {
  const colors = cardenalPaper()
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
  const { material, texture } = tileMaterial(bird.tiles, tiles, colors, { bare: BARE, ink: cardenalInk(), bias: true, shade: true, line: true })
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
const CARDENAL_ANIM: AnimSpec = {
  pinata: 'cardenal',
  clips: [
    { key: 'walk', label: 'Hop (walk)' },
    { key: 'idle', label: 'Idle (crest, head flicks)' },
    { key: 'eat', label: 'Crack a seed (eat)' },
    { key: 'flap', label: 'Flap wings' },
    { key: 'sing', label: 'Sing' },
  ],
  duration: 7.6,
  channels: [
    { key: 'legs', label: 'Legs', value: 1, only: ['walk'] },
    { key: 'head', label: 'Head & bill', value: 1 },
    { key: 'crest', label: 'Crest', value: 1 },
    { key: 'wings', label: 'Wings', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'bob', label: 'Body', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

type ClipFn = (t: number, headYaw: number, a: CardenalAmount | undefined, v: CardenalVariant) => CardenalPose
const CLIPS: Record<string, ClipFn> = {
  walk: (t, y, a) => walkPose(t, y, a),
  idle: (t, y, a) => idlePose(t, y, a),
  eat: eatPose,
  flap: (t, y, a) => flapPose(t, y, a),
  sing: (t, y, a) => singPose(t, y, a),
}

export type CardenalMesh = 'simple' | 'full'

interface BodyProps {
  cfg: ViewConfig
  variant: CardenalVariant
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

function CardenalBody({ mesh, ...props }: BodyProps & { mesh: CardenalMesh }) {
  const bird = useBaked('cardenal', props.variant, EYE_SCALE[props.variant], OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  // (a variant picked in the panel: the last model stays up, posed as its own shape, until the new one has baked)
  const last = useRef<{ bird: Cardenal; variant: CardenalVariant } | null>(null)
  if (bird) last.current = { bird, variant: props.variant }
  const shown = last.current
  return shown ? <CardenalModel {...props} variant={shown.variant} bird={shown.bird} /> : null
}

function CardenalModel({ cfg, variant, freeze, at, bird, paper, flaps, look, tileLook, anim }: BodyProps & { bird: Cardenal }) {
  const eyeScale = EYE_SCALE[variant]
  const pivots = useMemo(() => bonePivots(variant), [variant])
  const EYE = useMemo(() => eyeStyle(eyeScale, rgb(PALETTE.colors.mask), PALETTE.iris), [eyeScale])
  const rig = useMemo(() => {
    const skin = cardenalSkin(bird, paper, look, tileLook, eyeScale)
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
    // hand hinged on the arm's wrist (see wingRig); their edge flaps ride the pieces themselves. The four pieces are one
    // skinned mesh (one draw call): each rigid on a bone of its own placed where the piece's mesh would sit.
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
    // the seed: where the bill closes on it at the bottom of the bite (the bite's pose put on the rig once), on the ground
    // there; then held between the mandibles (riding the head) until it's swallowed
    applyPose(bones, eatPose(SEED.take - 0.04, 0, undefined, variant), variant)
    group.updateMatrixWorld(true)
    const hold = new THREE.Vector3(...seedHold(variant))
    const bite = hold.clone().applyMatrix4(attach[HEAD_BONE]!.matrixWorld)
    const seedGeo = seedGeometry()
    const seedMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })
    const groundSeed = new THREE.Mesh(seedGeo, seedMat)
    groundSeed.position.set(bite.x, 0.007, bite.z)
    const heldSeed = new THREE.Mesh(seedGeo, seedMat)
    heldSeed.position.copy(hold)
    attach[HEAD_BONE]!.add(heldSeed)
    const scatterGeo = seedScatter(bite.x - 0.02, bite.z)
    const scatter = new THREE.Mesh(scatterGeo, seedMat)
    const seeds = new THREE.Group()
    seeds.add(groundSeed, scatter)
    const dispose = () => {
      skin.dispose()
      wingGeo.dispose()
      seedGeo.dispose()
      scatterGeo.dispose()
      seedMat.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, wings, headAttach: attach[HEAD_BONE]!, seeds, groundSeed, heldSeed, dispose }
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
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount: CardenalAmount = { legs: v.legs ?? 1, head: v.head ?? 1, crest: v.crest ?? 1, wings: v.wings ?? 1, tail: v.tail ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? anim.clip : 'walk'
    const fn = CLIPS[clip]!
    const time = freeze ? (at ?? 0) : anim.time
    const standing = freeze && at === undefined
    const pose: CardenalPose = standing ? { ...FROZEN, headYaw: cfg.headYaw } : freeze ? fn(at ?? 0, cfg.headYaw, undefined, variant) : fn(anim.time, cfg.headYaw, amount, variant)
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
    updateLids(standing ? 0 : blinkAt(time))
    // the seeds, only while he eats (not under the frozen standing pose): the one he takes on the ground, then in his bill
    const eating = clip === 'eat' && !standing
    rig.seeds.visible = eating
    const sd = seedAt(time, freeze ? 1 : amount.rate)
    rig.groundSeed.visible = eating && !sd.held
    rig.heldSeed.visible = eating && sd.held && sd.shown
    rig.heldSeed.scale.setScalar(sd.scale)
    if (shadow.current) {
      const k = 1 - pose.bob * 2 - pose.hop * 2.5
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.bird.pos} rotation-y={cfg.bird.yaw}>
      <primitive object={rig.group} />
      <primitive object={rig.seeds} />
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
      <mesh ref={shadow} position={[-0.2, 0.002, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[1.3, 0.6]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#3a2028" />
      </mesh>
    </group>
  )
}

const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

export function CardenalStage({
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
  view: CardenalView
  variant: CardenalVariant
  /** a variant picked in the panel (the route puts it in ?variant=) */
  onVariant: (v: CardenalVariant) => void
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: CardenalMesh
  knobs?: string
  /** the animation to start with (walk | idle | eat | flap | sing) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the standing pose */
  at?: number
  /** a camera and its target overriding the view's (close-ups of an open bill or wing from any angle) */
  cam?: V3
  target?: V3
}) {
  const cfg = useMemo(() => ({ ...VIEWS[view], ...(cam ? { cam } : {}), ...(target ? { target } : {}) }), [view, cam, target])
  const bg = cfg.bg ?? PALETTE.bg
  const variants = useMemo<AnimVariants>(
    () => ({ options: CARDENAL_VARIANTS, value: variant, onChange: (k) => onVariant(k as CardenalVariant) }),
    [variant, onVariant],
  )
  const { controls: anim, panel } = useAnimControls(CARDENAL_ANIM, { hidden: freeze, clip, variants })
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
        <CardenalBody cfg={cfg} variant={variant} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} look={look} tileLook={tileLook} anim={anim} />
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
