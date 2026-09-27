// PROTOTYPE — el jaguar on a plain stage (?view=side|threequarter|front|withfox|attack|eat|rear|top,
// ?clip=walk|idle|attack|eat, ?freeze=1, ?panel=0). At rest its face is calm (the mouth closed); the Attack clip bares
// the snarl (?view=attack freezes at its peak); the Eat clip feeds on a meal on the ground (?view=eat freezes on a bite).
// Same paper, lights and eye as the fox, the colibrí and the burro so they read as one world; `withfox` stands it next
// to the fox. The collar is its own tile-paper piece on the same skeleton (see Collar in ./jaguar.ts); the nose pad and
// the teeth are vertex-coloured pieces riding the head (the upper ones) and the jaw (the lower ones). ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips
// (../paper/stripPaper.ts); ?flaps=1|0 turns the silhouette flaps on or off (default: on, except with strips);
// ?knobs=relief:0.7,… look overrides. Not frozen, an animation panel (../paper/AnimPanel.tsx) drives the prowl (?panel=0
// hides it, for clean walk captures). ?mesh=simple (default: the thinned meshes, see MESH_SIMPLIFY) | full (the mesher's
// whole grids, for comparison).
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeStyle, type LidRef } from '../paper/Eye'
import { type OutlineFlapSettings, riggedFlaps } from '../paper/flaps'
import { type AnimControls, type AnimSpec, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { useBaked } from '../paper/bake'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import {
  ATTACK_PEAK,
  ATTACK_T,
  EAT_BITE,
  EAT_FOOD,
  BARE_REGIONS,
  BONE_PARENT,
  BONE_PIVOT,
  BONES,
  COLLAR_PAPER,
  FROZEN,
  HEAD_BONE,
  JAGUAR_PAPER,
  JAGUAR_REV,
  JAW_BONE,
  MESH_SIMPLIFY,
  type Jaguar,
  type JaguarPose,
  MOUTH_INK,
  REGIONS,
  STRIDE,
  WALK_AMOUNT,
  applyPose,
  attackPose,
  eatPose,
  idlePose,
  walkPose,
} from './jaguar'
import s from './Jaguar.module.css'

export type JaguarView = 'side' | 'threequarter' | 'front' | 'withfox' | 'attack' | 'attackside' | 'eat' | 'rear' | 'top'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the jaguar stands (world) and its heading (rad about y; 0 = muzzle toward +x) */
  jaguar: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
  /** the frozen pose's head turn for this camera */
  headYaw: number
  /** frozen, hold the attack's snarl instead of the standing pose */
  attack?: boolean
  /** frozen, hold a bite of the meal (the Eat clip) instead of the standing pose */
  eat?: boolean
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the bare regions (the nose is its own piece; the mouth and whisker dots are ink: see MOUTH_INK) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))
/** the lids: the coat's golden orange, a touch deeper than the paper's so it matches the lit tiles */
const LID_COLOR = '#e8962a'
const EYE: EyeStyle = {
  // smaller than a baby-faced cartoon's
  scale: 0.8,
  // half the segments, and only the domes' front halves (the eye sits deep in its socket): about 5.3k → 2k triangles
  // an eye, the same to the eye in the face close-ups
  detail: 0.5,
  front: true,
  mound: false,
  // the iris fills almost the whole opening between the lids, and round it the eyeball is a deeper amber, not white:
  // no white shows (an intense stare, not a googly eye)
  iris: 0.72,
  ball: '#c7801a',
  rim: 'pink',
  gaze: 'camera',
  // one slim rim, a deep brown (the rosettes' colour), lying right on the eyeball's visible edge in its socket (see
  // EYE_SINK in ./jaguar.ts), like a lid, with no coat showing between them
  // (the coat's orange: the almond's lash lines outline the eye, not a round dark ring)
  rimColors: [LID_COLOR, '#f4c4b8'],
  rimTube: 0.0032,
  rimRadius: 0.0555,
  innerTube: 0,
  // a golden-yellow iris with a clear dark pupil (≈40% of the iris, a touch taller than wide, lifted in front of the
  // domed iris so all of it shows), the glint inside the iris at the pupil's upper edge (clear of both lids)
  irisColor: '#f5c61c',
  pupil: 0.4,
  pupilLift: 0.015,
  pupilAspect: 1.15,
  glint: [0.28, 0.24],
  slide: 1.2,
  converge: 0.5,
  // lids of the head's own golden coat, open and alert: the upper one just over the iris's top (a lid cutting straight
  // across its top third read as bored and sleepy), with a thin dark lash line along its edge; the lower one a little
  // over its bottom. Both are arched well (see EyeLid), so their edges curve and meet at the corners: an almond, its
  // outer corner lifted a little (the tilt, the same for both, turns the whole almond). The attack narrows and slants
  // them per frame (see LID_ATTACK).
  lid: { color: LID_COLOR, cover: 0.47, tilt: 0.15, arch: 0.42, line: { color: '#2a1c14', width: 0.08 }, depth: 0.8 },
  lowerLid: { color: LID_COLOR, cover: 0.37, tilt: 0.15, arch: 0.38, line: { color: '#2a1c14', width: 0.07 }, depth: 0.8 },
}

/** Square, tile-sized paper flaps at the silhouette only (see FLAP_KEEP in ./jaguar.ts for how few are kept). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this (the eyes face well forward, so the far
 * one is hidden before its rim can stick out past the head's outline in three-quarter views) */
const EYE_HIDE = 0.18

/** how the lids move per frame (rad of their pose group, see LidRef): at full snarl the upper one closes over the
 * iris's top and slants down toward the nose (the frown), the lower one rises; a blink shuts both */
const LID_ATTACK = { upper: 0.34, frown: 0.34, lower: 0.16 }
const LID_BLINK = { upper: 1.05, lower: 0.5 }

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }

const VIEWS: Record<JaguarView, ViewConfig> = {
  // (the head turned a little toward the camera, so the forward-looking eye shows under its brow in profile)
  side: { bg: '#ffffff', cam: [-0.08, 0.82, 4.8], target: [-0.08, 0.58, 0], fov: 30, jaguar: AT_ORIGIN, fox: null, headYaw: 0.32 },
  threequarter: { bg: '#ffffff', cam: [3.05, 1.72, -2.9], target: [-0.02, 0.62, 0], fov: 30, jaguar: AT_ORIGIN, fox: null, headYaw: -0.15 },
  // head-on at about the eyes' height, so the collar's front under the chin isn't seen edge-on from above; from further
  // off with a longer lens, so the head (well forward of the legs) isn't blown up by the perspective
  front: { bg: '#ffffff', cam: [5.4, 0.92, 0], target: [0, 0.6, 0], fov: 19, jaguar: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#8ec9f0',
    // in profile from their left, as the side view, square on to the line they stand on and centred between them, so
    // both are the same distance from the camera
    cam: [-1.3, 1.3, 7.2],
    target: [-1.3, 0.7, -1.0],
    fov: 34,
    // side by side at the same depth, both facing the same way (right): the fox, in its own side pose, a body length
    // behind the jaguar's tail
    jaguar: { pos: [0.45, 0, -1.0], yaw: 0 },
    fox: [-2.25, 0, -1.0],
    headYaw: 0.32,
  },
  // the attack's snarl, frozen at its peak (the lunge carries it forward), from the front-right a little above
  attack: { bg: '#ffffff', cam: [2.75, 1.5, -2.55], target: [0.2, 0.66, 0], fov: 30, jaguar: AT_ORIGIN, fox: null, headYaw: -0.15, attack: true },
  // the same, in profile (for checking the pose)
  attackside: { bg: '#ffffff', cam: [-0.08, 0.82, 4.8], target: [-0.08, 0.58, 0], fov: 30, jaguar: AT_ORIGIN, fox: null, headYaw: 0.32, attack: true },
  // eating: a bite of the meal on the ground, from the front-right, low (the head down at the paws)
  eat: { bg: '#ffffff', cam: [2.9, 0.95, -2.3], target: [0.35, 0.35, 0], fov: 30, jaguar: AT_ORIGIN, fox: null, headYaw: 0, eat: true },
  // from behind its left haunch, a little above: the ear backs' cream spots and the tail's S
  rear: { bg: '#ffffff', cam: [-3.3, 1.9, 2.7], target: [-0.15, 0.62, 0], fov: 30, jaguar: AT_ORIGIN, fox: null, headYaw: 0.2 },
  // from above, for the tail's swing
  top: { bg: '#ffffff', cam: [-0.15, 5.6, 0.9], target: [-0.15, 0.5, 0], fov: 30, jaguar: AT_ORIGIN, fox: null, headYaw: 0 },
}

/** The animation panel: which clip (the prowl, standing at ease, the attack, eating) and how much of each motion. */
const JAGUAR_ANIM: AnimSpec = {
  pinata: 'jaguar',
  clips: [
    { key: 'walk', label: 'Walk' },
    { key: 'idle', label: 'Idle' },
    { key: 'attack', label: 'Attack' },
    { key: 'eat', label: 'Eat' },
  ],
  duration: STRIDE * 6,
  channels: [
    { key: 'breathe', label: 'Breathing', value: 1, only: ['walk', 'idle', 'eat'] },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'ears', label: 'Ears', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'legs', label: 'Legs', value: 1, only: ['walk', 'attack', 'eat'] },
    { key: 'knees', label: 'Knees', value: 1, only: ['walk'] },
    { key: 'face', label: 'Face (snarl, bites, blinks)', value: 1 },
    { key: 'stride', label: 'Stride', value: STRIDE, min: 0.5, max: 3, step: 0.05, unit: ' s', only: ['walk'] },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5, only: ['idle', 'attack', 'eat'] },
  ],
}

const CLIPS = { walk: walkPose, idle: idlePose, attack: attackPose, eat: eatPose } as const
export type JaguarClip = keyof typeof CLIPS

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
function jaguarSkin(jaguar: Jaguar, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  if (paper === 'strips') {
    const keepOff = jaguar.eyes.map((e) => ({ p: e.p, r: 0.085 * EYE.scale }))
    const p = stripPaper(jaguar.tiles, strips, JAGUAR_PAPER(), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(jaguar.tiles, tiles, JAGUAR_PAPER(), { bare: BARE, ink: MOUTH_INK, shade: true, bias: true, line: true })
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

interface ModelProps {
  cfg: ViewConfig
  freeze: boolean
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
  /** the thinned meshes (default) or the mesher's full grids */
  mesh?: JaguarMesh
}

export type JaguarMesh = 'simple' | 'full'

/** Waits for the baked model (built once on the dev server, see ../paper/bake.ts), then shows it. */
function JaguarBody(props: ModelProps) {
  const jaguar = useBaked('jaguar', EYE.scale, OUTLINE, props.mesh === 'full' ? null : MESH_SIMPLIFY, JAGUAR_REV)
  return jaguar ? <JaguarModel {...props} jaguar={jaguar} /> : null
}

function JaguarModel({ cfg, freeze, jaguar, paper, flaps, look, tileLook, anim }: ModelProps & { jaguar: Jaguar }) {
  const rig = useMemo(() => {
    const skin = jaguarSkin(jaguar, paper, look, tileLook)
    // the bones, each at its pivot relative to its parent's
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = BONE_PIVOT[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : BONE_PIVOT[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(jaguar.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    // the strip paper's shells ride the same skeleton
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(jaguar.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    // the collar: its own paper piece in its own frame (so its tile rows run round the neck), riding the same
    // skeleton: the bind matrix takes its frame to the body's rest pose
    // (its tiles' relief much flatter than the coat's: round a ring each row's lifted, shaded lip reads as a hoop, and
    // the rows together as a raised ring standing off the neck; flat, the bands read as painted on)
    const collarMat = tileMaterial(
      jaguar.collar.tiles,
      // (no lift or lip shadow at all: the band's trailing edge row stood up off the coat and cast a shadow onto it)
      { ...tileLook, relief: (tileLook.relief ?? 0) * 0.2, lift: 0, lipShadow: 0 },
      COLLAR_PAPER(),
      { bias: true },
    )
    const collar = new THREE.SkinnedMesh(jaguar.collar.geometry, collarMat.material)
    collar.bind(skeleton, new THREE.Matrix4().fromArray(jaguar.collar.frame))
    collar.frustumCulled = false
    // things riding on a bone are placed in rest-pose coordinates under an offset group
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const pv = BONE_PIVOT[i]!
      g.position.set(-pv[0], -pv[1], -pv[2])
      bone.add(g)
      return g
    })
    // every bone's flaps in one mesh, each riding its bone
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: jaguar.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    // the nose piece rides the head
    // (a little glossy, so the domed pad catches a highlight)
    const nose = new THREE.Mesh(jaguar.nose.geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 }))
    attach[HEAD_BONE]!.add(nose)
    // the teeth, cream-white and a little glossy: the upper ones on the head, the lower ones on the jaw
    const toothMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38 })
    const teeth = new THREE.Mesh(jaguar.teeth.geometry, toothMat)
    attach[HEAD_BONE]!.add(teeth)
    const lowerTeeth = new THREE.Mesh(jaguar.lowerTeeth.geometry, toothMat)
    attach[JAW_BONE]!.add(lowerTeeth)
    const group = new THREE.Group()
    group.add(body, collar, ...shells, ...flapMeshes)
    const dispose = () => {
      skin.dispose()
      collarMat.material.dispose()
      collarMat.texture.dispose()
      ;(nose.material as THREE.Material).dispose()
      toothMat.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, headAttach: attach[HEAD_BONE]!, lowerTeeth, dispose }
  }, [jaguar, paper, flaps, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(
    () => () => {
      jaguar.body.dispose()
      jaguar.nose.geometry.dispose()
      jaguar.teeth.geometry.dispose()
      jaguar.lowerTeeth.geometry.dispose()
      jaguar.collar.geometry.dispose()
    },
    [jaguar],
  )

  // the camera in the jaguar's rest space, so the eyes can look at it
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.jaguar.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.jaguar.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // An eye turned away from the camera is behind the head's curve; hide it so its iris can't poke out past the outline
  // (the socket hides the rest of it by then). Checked every frame against the live camera, so orbiting and head turns
  // never leave an eye missing.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    jaguar.eyes.forEach((e, i) => {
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

  // the lids' pose groups (see LidRef), per eye, driven every frame from the pose's lid and blink
  const lids = useRef<{ upper: THREE.Group | null; lower: THREE.Group | null; inner: number }[]>([])
  const lidRefs = useMemo(
    () =>
      jaguar.eyes.map((_, i): LidRef => (which, g, inner) => {
        const l = (lids.current[i] ??= { upper: null, lower: null, inner })
        l[which] = g
        l.inner = inner
      }),
    [jaguar],
  )
  const updateLids = (pose: JaguarPose) => {
    for (const l of lids.current) {
      if (!l) continue
      l.upper?.rotation.set(LID_ATTACK.upper * pose.lid + LID_BLINK.upper * pose.blink, 0, -LID_ATTACK.frown * pose.lid * l.inner, 'ZXY')
      l.lower?.rotation.set(LID_ATTACK.lower * pose.lid + LID_BLINK.lower * pose.blink, 0, 0)
    }
  }

  const shadow = useRef<THREE.Mesh>(null)
  const food = useRef<THREE.Group>(null)
  useFrame((state) => {
    const v = anim.values
    const amount = Object.fromEntries(Object.entries(WALK_AMOUNT).map(([k, d]) => [k, v[k] ?? d])) as typeof WALK_AMOUNT
    const clip: JaguarClip = anim.clip in CLIPS ? (anim.clip as JaguarClip) : 'walk'
    const pose = freeze
      ? cfg.attack
        ? attackPose(ATTACK_PEAK * ATTACK_T, cfg.headYaw)
        : cfg.eat
          ? eatPose(EAT_BITE, cfg.headYaw)
          : { ...FROZEN, headYaw: cfg.headYaw }
      : CLIPS[clip](anim.time, cfg.headYaw, amount)
    // the meal only lies there for the Eat clip (and its frozen view)
    if (food.current) food.current.visible = freeze ? !!cfg.eat : clip === 'eat'
    applyPose(rig.bones, pose)
    // the lower teeth only once the jaw is open: shut, the lower lip closes up over them
    rig.lowerTeeth.visible = pose.jaw > 0.03
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    updateLids(pose)
    if (shadow.current) {
      // the shadow tightens a touch as the body dips
      const k = 1 + pose.bob * 2
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.jaguar.pos} rotation-y={cfg.jaguar.yaw}>
      <primitive object={rig.group} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs) would
          otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          jaguar.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={EYE} lidRef={lidRefs[i]} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <group ref={food} position={EAT_FOOD} visible={false}>
        <Meal />
      </group>
      <mesh ref={shadow} position={[-0.1, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[2.5, 1.0]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#3a2410" />
      </mesh>
    </group>
  )
}

/** The meal for the Eat clip: a meaty bone lying on the ground across the jaguar's path, a piñata garden's
 * drumstick — a rose-red lump of meat round a cream bone with a knuckle at each end (plain colours, like the teeth). */
function Meal() {
  return (
    <group rotation-y={0.5}>
      <mesh position={[0, 0.045, 0]} scale={[1.25, 0.72, 0.9]}>
        <sphereGeometry args={[0.06, 24, 16]} />
        <meshStandardMaterial color="#b8404a" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.04, 0]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.014, 0.014, 0.22, 12]} />
        <meshStandardMaterial color="#f4ead2" roughness={0.7} />
      </mesh>
      {[-1, 1].map((e) =>
        [-1, 1].map((k) => (
          <mesh key={`${e}${k}`} position={[e * 0.11, 0.04, k * 0.012]}>
            <sphereGeometry args={[0.019, 12, 8]} />
            <meshStandardMaterial color="#f4ead2" roughness={0.7} />
          </mesh>
        )),
      )}
    </group>
  )
}

/** Advances the panel's clock (the models only read it). */
function Clock({ anim }: { anim: AnimControls }) {
  useFrame((_, dt) => void advance(anim, dt))
  return null
}

/** the fox keeps its own (the colibrí's) silhouette flaps */
const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

/**
 * A jaguar standing at `at` (world), turned `yaw` about y, moving on its own clock `anim` (advanced here: the model only reads it), its eyes
 * toward the camera at `cam`: for scenes with many piñatas (/prototype/zoo). Built with the three-quarter page's
 * arguments, so it shares that page's baked model.
 */
export function JaguarPinata({ at, yaw, cam, anim, flaps }: { at: V3; yaw: number; cam: V3; anim: AnimControls; flaps: boolean }) {
  const cfg = useMemo<ViewConfig>(() => ({ ...VIEWS.threequarter, cam, jaguar: { pos: at, yaw }, headYaw: 0 }), [at, yaw, cam])
  const tileLook = useMemo(() => ({ ...PAPER, ...RELIEF }), [])
  return (
    <>
      <JaguarBody cfg={cfg} freeze={false} paper="relief" flaps={flaps} look={FOX_STRIPS} tileLook={tileLook} anim={anim} />
      <Clock anim={anim} />
    </>
  )
}

export function JaguarStage({
  view,
  freeze,
  paper,
  flaps,
  knobs,
  clip,
  mesh = 'simple',
  showPanel = true,
}: {
  view: JaguarView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  knobs?: string
  clip?: JaguarClip
  mesh?: JaguarMesh
  showPanel?: boolean
}) {
  const cfg = VIEWS[view]
  // frozen (screenshots): no panel, the fixed pose; the attack and eat views start on their clips
  const { controls: anim, panel } = useAnimControls(JAGUAR_ANIM, { hidden: freeze || !showPanel, clip: clip ?? (cfg.attack ? 'attack' : cfg.eat ? 'eat' : undefined) })
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  // the fox in its side pose (standing, not its run), seen from this stage's camera (in the fox's own space)
  const foxCfg = useMemo(() => {
    const at = cfg.fox ?? [0, 0, 0]
    const cam: [number, number, number] = [cfg.cam[0] - at[0], cfg.cam[1] - at[1], cfg.cam[2] - at[2]]
    return withPaper({ ...FOX_VIEWS.side, cam }, paper, knobs)
  }, [cfg, paper, knobs])
  const showFlaps = flaps ?? (paper !== 'strips' || look.flaps)
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      <Canvas key={`${view}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <JaguarBody cfg={cfg} freeze={freeze} paper={paper} flaps={showFlaps} look={look} tileLook={tileLook} anim={anim} mesh={mesh} />
        {!freeze && <Clock anim={anim} />}
        {cfg.fox && (
          <group position={cfg.fox}>
            <Fox view="side" cfg={foxCfg} outline={FOX_OUTLINE} paper={paper} flaps={showFlaps} anim={freeze ? undefined : anim} clip="idle" />
          </group>
        )}
        <OrbitControls target={cfg.target} enableDamping />
        <SceneStats controls={anim} />
      </Canvas>
      {panel}
    </div>
  )
}
