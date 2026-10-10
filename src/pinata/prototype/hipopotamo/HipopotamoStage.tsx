// PROTOTYPE — el hipopótamo on a plain stage (?view=side|threequarter|front|withfox|family, ?variant=real|fiesta the
// coat and ?stage=adulto|cria the age, both also picked in the animation panel, each pairing baked on its own;
// ?clip=walk|idle|eat|yawn, ?freeze=1, ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and ?target=x,y,z:
// any camera; ";" separates too, for the shoot script), with the animation panel.
// Same paper, lights and eye as the elefante, the vaca and the oso so they read as one world; `withfox` stands it next
// to the fox; `family` stands the cría beside the adulto (both in the coat picked). Each view is framed for the stage's
// size.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the silhouette flaps on or off (default: on, except with strips).
// ?mesh=simple (default: the thinned body, see MESH_SIMPLIFY) | full (the mesher's whole grid).
// The eat clip's grass is a paper tuft (../paper/grass.ts) where the lips reach it, shown only for that clip.
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type OutlineFlapSettings, riggedFlaps } from '../paper/flaps'
import { grassTuft } from '../paper/grass'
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
  FROZEN,
  HEAD_BONE,
  type HipoAmount,
  type HipoCoat,
  type HipoPose,
  type HipoStage,
  type Hipopotamo,
  MESH_SIMPLIFY,
  REGIONS,
  TUFT_H,
  applyPose,
  blinkAt,
  eatPose,
  hipoColors,
  hipoInk,
  hipoPaper,
  idlePose,
  stageSize,
  walkPose,
  yawnPose,
} from './hipopotamo'
import s from './Hipopotamo.module.css'

export type HipoView = 'side' | 'threequarter' | 'front' | 'withfox' | 'family'

/** where a hipopótamo stands (world) and its heading (rad about y; 0 = nose toward +x) */
interface Place {
  pos: V3
  yaw: number
}
interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the hipopótamo stands (the adulto, in `family`) */
  at: Place
  /** `family`: where the cría stands beside it */
  calf?: Place
  /** the fox's position next to it, or null */
  fox: V3 | null
  /** the frozen pose's head turn for this camera (+ = toward the hipopótamo's left) */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the toenails and soles (the mouth, nostrils and ear cups are ink: see hipoInk) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))
/** the teeth's ivory */
const IVORY = '#f3ead2'

const hex = (c: readonly number[]) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`

/**
 * Small eyes (a hippo's are small, seated flush in the side-front of its brow mounds): a warm brown iris filling most
 * of the eyeball, one slim rim a shade darker than the face ring, looking level and ahead (gaze forward, a small slide),
 * under a heavy, slightly sleepy upper lid in the face ring's colour (its edge level across the top of the iris, never
 * sloping to the nose, which reads angry) that comes down to blink. Half the segments, front halves only, merged.
 */
const eyeStyle = (scale: number, skin: string, rim: string): EyeStyle => ({
  scale,
  mound: false,
  iris: 0.84,
  pupil: 0.5,
  lid: { color: skin, cover: 0.2, depth: 1 },
  rim: 'pink',
  gaze: 'forward',
  rimColors: [rim, '#5a4450'],
  rimTube: 0.0026,
  rimRadius: 0.056,
  innerTube: 0,
  irisColor: '#4a2a18',
  slide: 0.4,
  converge: 0.15,
  detail: 0.5,
  front: true,
})
/** the upper lid's turn over the eye (rad): at rest (none: the heavy lid lies across the top of the iris, `cover`), and
 * shut */
const LID_TURN = { open: 0, shut: 1.5 }

/** Square, tile-sized paper flaps at the silhouette only, lying close and straight (few kept: see FLAP_KEEP). */
const OUTLINE: OutlineFlapSettings = {
  density: 500,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this. Low: the eyes sit high on the head's
 * top corners looking a little ahead, so the far one still shows across the muzzle from three-quarter views and over
 * the crown from above (measured all round the head by ray: at −0.35 up to a third of its front is still in sight,
 * below −0.5 only a few rim points); the body hides it where it's behind the head. */
const EYE_HIDE = -0.5

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }
/** a pale river-bank sand the grey paper reads against */
const SAND = '#ece6d4'

const VIEWS: Record<HipoView, ViewConfig> = {
  side: { bg: SAND, cam: [0.0, 1.05, 8.6], target: [0.0, 0.66, 0], fov: 30, at: AT_ORIGIN, fox: null, headYaw: 0.1 },
  threequarter: { bg: SAND, cam: [5.4, 2.6, -5.2], target: [0.15, 0.62, 0], fov: 30, at: AT_ORIGIN, fox: null, headYaw: -0.12 },
  front: { bg: SAND, cam: [9.6, 1.25, 0], target: [0, 0.68, 0], fov: 21, at: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#e9e5d3',
    // near eye level, so their heights compare honestly
    cam: [-0.7, 1.35, -10.4],
    target: [-0.85, 0.72, -0.5],
    fov: 34,
    at: { pos: [0.75, 0, -0.5], yaw: 0 },
    // beside the hipopótamo's hindquarters, at the same depth, both facing the same way
    fox: [-2.55, 0, -0.5],
    headYaw: -0.12,
  },
  family: {
    bg: SAND,
    // the calf-and-adult photo: from the side, a little ahead and above; the cría on the near side, half a body back,
    // so both heads show
    cam: [1.2, 2.3, 11.5],
    target: [0.0, 0.6, 0],
    fov: 24,
    at: { pos: [0.2, 0, -0.62], yaw: 0 },
    calf: { pos: [-0.45, 0, 0.62], yaw: 0 },
    fox: null,
    headYaw: 0.1,
  },
}

/** The views are the adulto's; the cría is framed by its size: the whole-body views' cameras and targets scaled about
 * the ground under it; `withfox` frames the pair (the fox keeps its size) with the fox behind the smaller
 * hindquarters; `family` frames both, whatever the stage. */
function viewFor(view: HipoView, stage: HipoStage): ViewConfig {
  const base = VIEWS[view]
  const k = stageSize(stage)
  if (view === 'family' || k === 1) return base
  if (view === 'withfox') {
    const f = 0.3 + 0.7 * k
    const target: V3 = [base.target[0] + 0.9 * (1 - k), base.target[1] * f, base.target[2]]
    const cam: V3 = [target[0] + (base.cam[0] - base.target[0]) * f, base.cam[1] * f, base.target[2] + (base.cam[2] - base.target[2]) * f]
    const fox: V3 = [base.at.pos[0] - 1.57 * k - 1.0, 0, base.at.pos[2]]
    return { ...base, target, cam, fox }
  }
  return { ...base, cam: mulV(base.cam, k), target: mulV(base.target, k) }
}
const mulV = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]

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

/** The body paper: the tile mosaic (flat or with relief) with the mouth's ink and line and the eyes' plane bias, or the
 * strip paper. */
function hipoSkin(e: Hipopotamo, coat: HipoCoat, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  const P = hipoPaper(coat)
  if (paper === 'strips') {
    const keepOff = e.eyes.map((q) => ({ p: q.p, r: 0.085 * e.eyeScale }))
    const p = stripPaper(e.tiles, strips, P, { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(e.tiles, tiles, P, { bare: BARE, ink: hipoInk(coat), line: true, bias: true })
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

/** The animation panel: which clip, and how much of each motion (see walkPose / idlePose / eatPose / yawnPose). */
const HIPO_ANIM: AnimSpec = {
  pinata: 'hipopotamo',
  clips: [
    { key: 'walk', label: 'Walk (rolling)' },
    { key: 'idle', label: 'Idle' },
    { key: 'eat', label: 'Eat (graze)' },
    { key: 'yawn', label: 'Yawn' },
  ],
  duration: 7,
  channels: [
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'jaw', label: 'Jaw', value: 1 },
    { key: 'ears', label: 'Ears', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'bob', label: 'Body roll', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5, only: ['walk', 'eat', 'yawn'] },
  ],
}

/** the coats (the panel's Variant menu) and the stages */
const HIPO_COATS: { key: HipoCoat; label: string }[] = [
  { key: 'real', label: 'Real' },
  { key: 'fiesta', label: 'Fiesta' },
]
const HIPO_STAGES: { key: HipoStage; label: string }[] = [
  { key: 'adulto', label: 'Adulto' },
  { key: 'cria', label: 'Cría' },
]

type Clip = (t: number, headYaw: number, a: HipoAmount | undefined, e: Hipopotamo) => HipoPose
const CLIPS: Record<string, Clip> = {
  walk: (t, y, a) => walkPose(t, y, a),
  idle: (t, y, a) => idlePose(t, y, a),
  eat: (t, y, a, e) => eatPose(t, y, a, e.graze),
  yawn: (t, y, a) => yawnPose(t, y, a),
}

export type HipoMesh = 'simple' | 'full'

interface ModelProps {
  cfg: ViewConfig
  /** where this one stands */
  place: Place
  freeze: boolean
  at?: number
  stage: HipoStage
  coat: HipoCoat
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

/** the last value that wasn't null (a new coat's model keeps the old one on show while it loads) */
function useKept<T>(v: T | null): T | null {
  const kept = useRef(v)
  if (v) kept.current = v
  return v ?? kept.current
}

function HipoBody({ mesh, ...props }: ModelProps & { mesh: HipoMesh }) {
  const baked = useBaked('hipopotamo', props.stage, props.coat, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  const kept = useKept(baked ? { e: baked, coat: props.coat, stage: props.stage } : null)
  return kept ? <HipoModel {...props} coat={kept.coat} stage={kept.stage} e={kept.e} /> : null
}

function HipoModel({ cfg, place, freeze, at, e, stage, coat, paper, flaps, look, tileLook, anim }: ModelProps & { e: Hipopotamo }) {
  const colors = hipoColors(coat)
  const eye = useMemo(() => eyeStyle(e.eyeScale, hex(colors.face), hex(colors.body.map((c) => c * 0.5))), [e, colors])
  const rig = useMemo(() => {
    const skin = hipoSkin(e, coat, paper, look, tileLook)
    const pv = e.pivots
    // the bones, each at its pivot relative to its parent's
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const p = pv[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : pv[parent]!
      b.position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(e.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const bound = (geo: THREE.BufferGeometry, m: THREE.Material) => {
      const sm = new THREE.SkinnedMesh(geo, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    }
    const shells = skin.shells.map((m) => bound(e.body, m))
    // the lower jaw (the same paper), the corners' membranes and the teeth
    const jaw = bound(e.jaw, skin.material)
    const cheekMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })
    const cheeks = bound(e.cheeks, cheekMaterial)
    const teethMaterial = new THREE.MeshStandardMaterial({ color: IVORY, roughness: 0.55, metalness: 0 })
    const teeth = bound(e.teeth, teethMaterial)
    // things riding on a bone are placed in rest-pose coordinates under an offset group
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const p = pv[i]!
      g.position.set(-p[0], -p[1], -p[2])
      bone.add(g)
      return g
    })
    // every bone's flaps in one mesh, each riding its bone
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: e.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    const group = new THREE.Group()
    group.add(body, jaw, cheeks, teeth, ...shells, ...flapMeshes)
    applyPose(bones, FROZEN)
    const dispose = () => {
      skin.dispose()
      cheekMaterial.dispose()
      teethMaterial.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, headAttach: attach[HEAD_BONE]!, dispose }
  }, [e, coat, paper, flaps, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(
    () => () => {
      e.body.dispose()
      e.jaw.dispose()
      e.cheeks.dispose()
      e.teeth.dispose()
    },
    [e],
  )

  // the camera in the hipopótamo's rest space, so the eyes can look at it
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...place.pos), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), place.yaw), new THREE.Vector3(1, 1, 1))
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg, place])

  // An eye turned away from the camera is behind the head's curve; hide it (and its lid with it), every frame against
  // the live camera.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    e.eyes.forEach((q, i) => {
      const g = eyeGroups.current[i]
      if (!g) return
      const w = eyeWorld
      rig.headAttach.getWorldQuaternion(w.q)
      w.n.set(...q.n).applyQuaternion(w.q)
      w.p.set(...q.p).applyMatrix4(rig.headAttach.matrixWorld)
      w.to.copy(camera.position).sub(w.p).normalize()
      g.visible = w.to.dot(w.n) > EYE_HIDE
    })
  }
  const updateLids = (shut: number) => {
    for (const lid of lidGroups.current) if (lid) lid.rotation.x = LID_TURN.open + (LID_TURN.shut - LID_TURN.open) * shut
  }

  // the eat clip's grass: a tuft where the lips reach it (Hipopotamo.graze)
  const tuft = useMemo(() => grassTuft({ x: e.graze.x, h: TUFT_H }), [e])
  useEffect(() => () => tuft.dispose(), [tuft])

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount: HipoAmount = { legs: v.legs ?? 1, head: v.head ?? 1, jaw: v.jaw ?? 1, ears: v.ears ?? 1, tail: v.tail ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? anim.clip : 'walk'
    const fn = CLIPS[clip]!
    // frozen: the standing pose, or the clip held at ?at= (key poses for screenshots)
    const time = freeze ? (at ?? 0) : anim.time
    const pose = freeze && at === undefined ? { ...FROZEN, headYaw: cfg.headYaw } : fn(time, cfg.headYaw, freeze ? undefined : amount, e)
    applyPose(rig.bones, pose)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // blinking in every clip (and at ?at=, so a blink can be framed); the frozen standing pose keeps them open
    updateLids(freeze && at === undefined ? 0 : blinkAt(time))
    // the grass only grows for the eat clip
    const eating = clip === 'eat' && !(freeze && at === undefined)
    tuft.mesh.visible = eating
    if (shadow.current) {
      const k = 1 + pose.bob * 2
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])
  const k = stageSize(stage)

  return (
    <group position={place.pos} rotation-y={place.yaw}>
      <primitive object={rig.group} />
      <primitive object={tuft.mesh} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs) would
          otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          e.eyes.map((q, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={q} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[-0.05 * k, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[3.8 * k, 1.9 * k]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.24} depthWrite={false} color="#2c2440" />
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
const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, density: 700, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

/** Moves the camera and its target to the view's when they change in the running canvas (a new stage is framed for its
 * size; the canvas itself stays, so the model swaps in place). */
function Framing({ cam, target }: { cam: V3; target: V3 }) {
  const camera = useThree((st) => st.camera)
  const controls = useThree((st) => st.controls) as unknown as { target: THREE.Vector3; update: () => void } | null
  useEffect(() => {
    camera.position.set(...cam)
    camera.lookAt(...target)
    if (controls) {
      controls.target.set(...target)
      controls.update()
    }
  }, [cam, target, camera, controls])
  return null
}

export function HipopotamoStage({
  view,
  coat,
  onCoat,
  stage,
  onStage,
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
  view: HipoView
  coat: HipoCoat
  /** a coat picked in the panel's Variant menu (the route puts it in ?variant=) */
  onCoat: (c: HipoCoat) => void
  stage: HipoStage
  /** a stage picked in the panel (the route puts it in ?stage=) */
  onStage: (st: HipoStage) => void
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: HipoMesh
  knobs?: string
  /** the animation to start with (walk | idle | eat | yawn) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the standing pose */
  at?: number
  /** the view's camera and its target, overridden ("x,y,z") */
  cam?: string
  target?: string
}) {
  const cfg = useMemo(() => {
    const v = (str: string | undefined) => {
      const n = str?.split(/[,;]/).map(Number)
      return n?.length === 3 && n.every(Number.isFinite) ? (n as V3) : null
    }
    const base = viewFor(view, stage)
    return { ...base, cam: v(cam) ?? base.cam, target: v(target) ?? base.target }
  }, [view, stage, cam, target])
  const variants = useMemo<AnimVariants[]>(
    () => [
      { options: HIPO_COATS, value: coat, onChange: (k) => onCoat(k as HipoCoat) },
      { label: 'Stage', options: HIPO_STAGES, value: stage, onChange: (k) => onStage(k as HipoStage) },
    ],
    [coat, onCoat, stage, onStage],
  )
  // frozen (screenshots): no panel, the standing pose
  const { controls: anim, panel } = useAnimControls(HIPO_ANIM, { hidden: freeze, clip, variants })
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  // the fox in its three-quarter pose; its eyes look at this stage's camera (in the fox's own space)
  const foxCfg = useMemo(() => {
    const fat = cfg.fox ?? [0, 0, 0]
    const fcam: [number, number, number] = [cfg.cam[0] - fat[0], cfg.cam[1] - fat[1], cfg.cam[2] - fat[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam: fcam }, paper, knobs)
  }, [cfg, paper, knobs])
  const showFlaps = flaps ?? (paper !== 'strips' || look.flaps)
  const common = { cfg, freeze, at, coat, paper, flaps: showFlaps, mesh, look, tileLook, anim }
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      {/* (no coat or stage in the key: picking one swaps the model inside the running canvas) */}
      <Canvas key={`${view}-${paper}-${knobs}-${cam}-${target}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 80 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#eadfcf', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        {cfg.calf ? (
          <>
            <HipoBody {...common} stage="adulto" place={cfg.at} />
            <HipoBody {...common} stage="cria" place={cfg.calf} />
          </>
        ) : (
          <HipoBody {...common} stage={stage} place={cfg.at} />
        )}
        {cfg.fox && (
          <group position={cfg.fox}>
            <Fox view="threequarter" cfg={foxCfg} outline={FOX_OUTLINE} paper={paper} flaps={showFlaps} />
            <FoxShadow />
          </group>
        )}
        <OrbitControls makeDefault target={cfg.target} enableDamping />
        <Framing cam={cfg.cam} target={cfg.target} />
        <SceneStats controls={anim} />
      </Canvas>
      {panel}
    </div>
  )
}
