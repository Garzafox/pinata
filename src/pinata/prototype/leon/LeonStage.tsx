// PROTOTYPE — el león on a plain stage (?view=side|threequarter|front|withfox|face|eat, ?clip=walk|idle|eat|roar,
// ?freeze=1, ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and ?target=x,y,z: any camera), with the
// animation panel. ?variant=A|B|C picks the shape and ?palette=A|B|C the colours (default: the variant's), each pairing
// baked on its own (see ./leon.ts); the panel's Variant menu swaps the shape in place. Same paper, lights and eye as the
// jaguar, the burro and the fox so they read as one world; `withfox` stands it next to the fox. The nose pad and the
// teeth are vertex-coloured pieces riding the head (the upper ones) and the jaw (the lower ones). The eat clip's paper
// steak on its bone lies on the ground for that clip only.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips; ?flaps=1|0;
// ?knobs=relief:0.7,… look overrides; ?mesh=simple (default) | full; ?panel=0 hides the animation panel.
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeStyle, type LidRef } from '../paper/Eye'
import { type OutlineFlapSettings, riggedFlaps } from '../paper/flaps'
import { type AnimControls, type AnimSpec, type AnimVariants, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { useBaked } from '../paper/bake'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import {
  BARE_REGIONS,
  BONE_PARENT,
  BONES,
  EAT_BITE,
  FROZEN,
  HEAD_BONE,
  JAW_BONE,
  LEON_PAPER,
  LEON_REV,
  type Leon,
  type LeonPaletteKey,
  type LeonPose,
  type LeonVariant,
  MESH_SIMPLIFY,
  MOUTH_INK,
  REGIONS,
  ROAR_PEAK,
  ROAR_T,
  STRIDE,
  WALK_AMOUNT,
  applyPose,
  design,
  eatFood,
  eatPose,
  eyeScaleOf,
  idlePose,
  regionHex,
  roarPose,
  walkPose,
} from './leon'
import s from './Leon.module.css'

export type LeonView = 'side' | 'threequarter' | 'front' | 'withfox' | 'face' | 'eat'
export type LeonClip = 'walk' | 'idle' | 'eat' | 'roar'
export type LeonMesh = 'simple' | 'full'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the lion stands (world) and its heading */
  leon: { pos: V3; yaw: number }
  fox: V3 | null
  /** the frozen pose's head turn for this camera */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))
/** a soft savanna-gold backdrop for the tawny lion (white washes the cream out) */
const BG = '#eef3e2'

/** The eye: small, cool and amber, a slim single rim, level lids (cover ≤ 0.25) of the coat's colour; ~0.9 of the
 * jaguar's. Merged, half detail, front halves only. */
const eyeStyle = (variant: LeonVariant, palette: LeonPaletteKey): EyeStyle => {
  const lid = regionHex(palette, 'body')
  return {
    scale: eyeScaleOf(variant),
    detail: 0.5,
    front: true,
    merge: true,
    mound: false,
    iris: 0.7,
    ball: '#b8761c',
    rim: 'pink',
    gaze: 'forward',
    rimColors: [lid, '#f4c4b8'],
    rimTube: 0.003,
    rimRadius: 0.0555,
    innerTube: 0,
    irisColor: '#e7b02a',
    pupil: 0.38,
    pupilLift: 0.015,
    pupilAspect: 1.1,
    glint: [0.28, 0.26],
    slide: 0.8,
    converge: 0.5,
    lid: { color: lid, cover: 0.25, tilt: 0, arch: 0.4, line: { color: '#2a1c14', width: 0.08 }, depth: 1 },
    lowerLid: { color: lid, cover: 0.22, tilt: 0, arch: 0.36, line: { color: '#2a1c14', width: 0.06 }, depth: 1 },
  }
}

/** Square, tile-sized paper flaps at the silhouette only (see FLAP_KEEP in ./leon.ts for how few are kept). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this */
const EYE_HIDE = 0.15
/** the lids per frame (rad of their pose group): narrowed in the roar, shut in a blink */
const LID_NARROW = { upper: 0.3, lower: 0.14 }
const LID_BLINK = { upper: 1.15, lower: 0.5 }

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }

function viewsFor(variant: LeonVariant): Record<LeonView, ViewConfig> {
  const D = design(variant)
  const h = D.HEAD_C
  const food = eatFood(variant)
  return {
    side: { bg: BG, cam: [-0.05, 1.0, 6.2], target: [-0.05, 0.8, 0], fov: 30, leon: AT_ORIGIN, fox: null, headYaw: 0.28 },
    threequarter: { bg: BG, cam: [4.1, 2.2, -3.9], target: [0.05, 0.8, 0], fov: 30, leon: AT_ORIGIN, fox: null, headYaw: -0.15 },
    front: { bg: BG, cam: [7.2, 1.2, 0], target: [0, 0.82, 0], fov: 20, leon: AT_ORIGIN, fox: null, headYaw: 0 },
    withfox: {
      bg: '#8ec9f0',
      // in profile from their left, side by side at the same depth, both facing right
      cam: [-0.75, 1.5, 9.0],
      target: [-0.75, 0.8, -1.0],
      fov: 34,
      leon: { pos: [0.85, 0, -1.0], yaw: 0 },
      fox: [-2.55, 0, -1.0],
      headYaw: 0.28,
    },
    // the head close, from the front-right a little above
    face: { bg: BG, cam: [h[0] + 1.25, h[1] + 0.3, -0.95], target: [h[0] + 0.05, h[1] - 0.03, 0], fov: 30, leon: AT_ORIGIN, fox: null, headYaw: -0.12 },
    // the head down at the meal, from the front-right, low
    eat: { bg: BG, cam: [food[0] + 1.35, 0.62, -1.55], target: [food[0] - 0.18, 0.3, 0], fov: 30, leon: AT_ORIGIN, fox: null, headYaw: 0 },
  }
}

const LEON_ANIM: AnimSpec = {
  pinata: 'leon',
  clips: [
    { key: 'walk', label: 'Walk' },
    { key: 'idle', label: 'Idle' },
    { key: 'eat', label: 'Eat' },
    { key: 'roar', label: 'Roar' },
  ],
  duration: STRIDE * 6,
  channels: [
    { key: 'breathe', label: 'Breathing', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'ears', label: 'Ears', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'mane', label: 'Mane sway', value: 1 },
    { key: 'legs', label: 'Legs', value: 1, only: ['walk', 'eat', 'roar'] },
    { key: 'knees', label: 'Knees', value: 1, only: ['walk'] },
    { key: 'face', label: 'Face (jaw, blinks)', value: 1 },
    { key: 'stride', label: 'Stride', value: STRIDE, min: 0.6, max: 3, step: 0.05, unit: ' s', only: ['walk'] },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5, only: ['idle', 'eat', 'roar'] },
  ],
}

const LEON_VARIANT_OPTIONS = [
  { key: 'A', label: 'A · León real' },
  { key: 'B', label: 'B · Leoncito sol' },
  { key: 'C', label: 'C · León de fiesta' },
]

const poseAt = (variant: LeonVariant, clip: LeonClip, t: number, headYaw: number, a = WALK_AMOUNT): LeonPose =>
  clip === 'walk' ? walkPose(t, headYaw, a) : clip === 'idle' ? idlePose(t, headYaw, a) : clip === 'eat' ? eatPose(variant, t, headYaw, a) : roarPose(variant, t, headYaw, a)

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

function leonSkin(leon: Leon, palette: LeonPaletteKey, eye: EyeStyle, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  if (paper === 'strips') {
    const keepOff = leon.eyes.map((e) => ({ p: e.p, r: 0.085 * eye.scale }))
    const p = stripPaper(leon.tiles, strips, LEON_PAPER(palette), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(leon.tiles, tiles, LEON_PAPER(palette), { bare: BARE, ink: MOUTH_INK, shade: true, bias: true, line: true })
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
  variant: LeonVariant
  palette: LeonPaletteKey
  cfg: ViewConfig
  freeze: boolean
  at?: number
  frozenClip?: LeonClip
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
  mesh: LeonMesh
}

/** Waits for the baked model (built once on the dev server, see ../paper/bake.ts), then shows it. */
function LeonBody(props: ModelProps) {
  const leon = useBaked('leon', props.variant, props.palette, OUTLINE, props.mesh === 'full' ? null : MESH_SIMPLIFY, LEON_REV)
  return leon && leon.variant === props.variant ? <LeonModel {...props} leon={leon} /> : null
}

function LeonModel({ variant, palette, cfg, freeze, at, frozenClip, leon, paper, flaps, look, tileLook, anim }: ModelProps & { leon: Leon }) {
  const D = design(variant)
  const eye = useMemo(() => eyeStyle(variant, palette), [variant, palette])
  const rig = useMemo(() => {
    const skin = leonSkin(leon, palette, eye, paper, look, tileLook)
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = D.pivots[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : D.pivots[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(leon.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(leon.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const pv = D.pivots[i]!
      g.position.set(-pv[0], -pv[1], -pv[2])
      bone.add(g)
      return g
    })
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: leon.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    const nose = new THREE.Mesh(leon.nose.geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 }))
    attach[HEAD_BONE]!.add(nose)
    const toothMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38 })
    const teeth = new THREE.Mesh(leon.teeth.geometry, toothMat)
    attach[HEAD_BONE]!.add(teeth)
    const lowerTeeth = new THREE.Mesh(leon.lowerTeeth.geometry, toothMat)
    attach[JAW_BONE]!.add(lowerTeeth)
    const group = new THREE.Group()
    group.add(body, ...shells, ...flapMeshes)
    const dispose = () => {
      skin.dispose()
      ;(nose.material as THREE.Material).dispose()
      toothMat.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, headAttach: attach[HEAD_BONE]!, lowerTeeth, dispose }
  }, [leon, palette, eye, paper, flaps, look, tileLook, D])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(
    () => () => {
      leon.body.dispose()
      leon.nose.geometry.dispose()
      leon.teeth.geometry.dispose()
      leon.lowerTeeth.geometry.dispose()
    },
    [leon],
  )

  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...cfg.leon.pos), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.leon.yaw), new THREE.Vector3(1, 1, 1))
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // an eye turned away from the live camera is hidden (its iris can't poke out past the outline), every frame
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    leon.eyes.forEach((e, i) => {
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
  const lids = useRef<{ upper: THREE.Group | null; lower: THREE.Group | null; inner: number }[]>([])
  const lidRefs = useMemo(
    () =>
      leon.eyes.map((_, i): LidRef => (which, g, inner) => {
        const l = (lids.current[i] ??= { upper: null, lower: null, inner })
        l[which] = g
        l.inner = inner
      }),
    [leon],
  )
  const updateLids = (pose: LeonPose) => {
    for (const l of lids.current) {
      if (!l) continue
      l.upper?.rotation.set(LID_NARROW.upper * pose.lid + LID_BLINK.upper * pose.blink, 0, 0)
      l.lower?.rotation.set(LID_NARROW.lower * pose.lid + LID_BLINK.lower * pose.blink, 0, 0)
    }
  }

  const shadow = useRef<THREE.Mesh>(null)
  const food = useRef<THREE.Group>(null)
  useFrame((state) => {
    const v = anim.values
    const amount = Object.fromEntries(Object.entries(WALK_AMOUNT).map(([k, d]) => [k, v[k] ?? d])) as typeof WALK_AMOUNT
    const clip: LeonClip = (['walk', 'idle', 'eat', 'roar'] as const).includes(anim.clip as LeonClip) ? (anim.clip as LeonClip) : 'walk'
    let pose: LeonPose
    let shown: LeonClip | null = clip
    if (freeze) {
      shown = frozenClip ?? null
      if (frozenClip) {
        const t = at ?? (frozenClip === 'eat' ? EAT_BITE : frozenClip === 'roar' ? ROAR_PEAK * ROAR_T : 0)
        pose = { ...poseAt(variant, frozenClip, t, cfg.headYaw), blink: 0 }
      } else pose = { ...FROZEN, headYaw: cfg.headYaw }
    } else pose = poseAt(variant, clip, anim.time, cfg.headYaw, amount)
    if (food.current) food.current.visible = shown === 'eat'
    applyPose(D, rig.bones, pose)
    rig.lowerTeeth.visible = pose.jaw > 0.03
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    updateLids(pose)
    if (shadow.current) {
      const k = 1 + pose.bob * 1.5
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.leon.pos} rotation-y={cfg.leon.yaw}>
      <primitive object={rig.group} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig would otherwise strand the eyes */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          leon.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} lidRef={lidRefs[i]} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <group ref={food} position={eatFood(variant)} visible={false}>
        <Steak />
      </group>
      <mesh ref={shadow} position={[-0.1, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[3.4, 1.3]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#3a2410" />
      </mesh>
    </group>
  )
}

/** The meal for the Eat clip: a paper steak on its bone lying on the ground — a rose-red slab of meat with a cream
 * fat rim round a cream bone, knuckled at the end that sticks out (plain colours, like the teeth). */
function Steak() {
  return (
    <group rotation-y={0.45}>
      <mesh position={[0, 0.05, 0]} scale={[1.35, 0.6, 1]}>
        <sphereGeometry args={[0.085, 24, 14]} />
        <meshStandardMaterial color="#b8404a" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.045, 0]} scale={[1.42, 0.5, 1.07]}>
        <sphereGeometry args={[0.085, 24, 14]} />
        <meshStandardMaterial color="#f6e2c6" roughness={0.85} />
      </mesh>
      <mesh position={[0.15, 0.045, 0]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.018, 0.018, 0.14, 12]} />
        <meshStandardMaterial color="#f4ead2" roughness={0.7} />
      </mesh>
      {[-1, 1].map((k) => (
        <mesh key={k} position={[0.22, 0.045, k * 0.016]}>
          <sphereGeometry args={[0.026, 12, 8]} />
          <meshStandardMaterial color="#f4ead2" roughness={0.7} />
        </mesh>
      ))}
    </group>
  )
}

function Clock({ anim }: { anim: AnimControls }) {
  useFrame((_, dt) => void advance(anim, dt))
  return null
}

const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

export function LeonStage({
  view,
  variant,
  palette,
  onVariant,
  freeze,
  at,
  paper,
  flaps,
  knobs,
  clip,
  mesh = 'simple',
  showPanel = true,
  cam,
  target,
}: {
  view: LeonView
  variant: LeonVariant
  palette?: LeonPaletteKey
  onVariant: (v: LeonVariant) => void
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps?: boolean
  knobs?: string
  clip?: LeonClip
  mesh?: LeonMesh
  showPanel?: boolean
  cam?: string
  target?: string
}) {
  const cfg = useMemo(() => {
    const v = (str: string | undefined) => {
      const n = str?.split(',').map(Number)
      return n?.length === 3 && n.every(Number.isFinite) ? (n as V3) : null
    }
    const base = viewsFor(variant)[view]
    return { ...base, cam: v(cam) ?? base.cam, target: v(target) ?? base.target }
  }, [view, variant, cam, target])
  const variants = useMemo<AnimVariants>(() => ({ options: LEON_VARIANT_OPTIONS, value: variant, onChange: (k) => onVariant(k as LeonVariant) }), [variant, onVariant])
  // the eat view starts on its clip; frozen, a clip given holds its key pose (the bite, the roar's peak) or ?at
  const startClip = clip ?? (view === 'eat' ? 'eat' : undefined)
  const { controls: anim, panel } = useAnimControls(LEON_ANIM, { hidden: freeze || !showPanel, clip: startClip, variants })
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  const foxCfg = useMemo(() => {
    const p = cfg.fox ?? [0, 0, 0]
    const c: [number, number, number] = [cfg.cam[0] - p[0], cfg.cam[1] - p[1], cfg.cam[2] - p[2]]
    return withPaper({ ...FOX_VIEWS.side, cam: c }, paper, knobs)
  }, [cfg, paper, knobs])
  const showFlaps = flaps ?? (paper !== 'strips' || look.flaps)
  const pal = palette ?? variant
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      {/* (no variant in the key: picking one swaps the model inside the running canvas) */}
      <Canvas key={`${view}-${paper}-${knobs}-${cam}-${target}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <LeonBody
          variant={variant}
          palette={pal}
          cfg={cfg}
          freeze={freeze}
          at={at}
          frozenClip={startClip}
          paper={paper}
          flaps={showFlaps}
          look={look}
          tileLook={tileLook}
          anim={anim}
          mesh={mesh}
        />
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
