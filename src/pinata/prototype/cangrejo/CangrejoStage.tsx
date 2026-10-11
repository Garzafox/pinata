// PROTOTYPE — el cangrejo on a plain stage (?variant=AC|BC|CC, the kept variants: A Sally Lightfoot, B blue crab, C
// ghost crab, each in the lilac colours; also picked in the panel, which swaps the model;
// ?view=side|threequarter|front|withfox|face, ?clip=walk|idle|eat|wave, ?freeze=1, ?at=<s>: with freeze, the clip
// held at that time), with the animation panel. Same paper, lights and eye as the burro and the fox so they read as
// one world; `withfox` stands it next to the fox.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the rim's outline flaps on or off (default: on, except with strips).
// ?mesh=simple (default: the thinned body, see MESH_SIMPLIFY) | full (the mesher's whole grid).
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
  type Cangrejo,
  type CangrejoAmount,
  type CangrejoShape,
  type CangrejoVariant,
  BARE_REGIONS,
  BONE_PARENT,
  BONES,
  CANGREJO_PAPER,
  CLAW_BONE,
  COLOURS,
  EAT,
  EYE_BONE,
  EYE_SCALE,
  FROZEN,
  MESH_SIMPLIFY,
  MOUTH_INK,
  REGIONS,
  applyPose,
  blinkAt,
  eatPose,
  idlePose,
  scrapGrab,
  scrapLeft,
  shapeOf,
  walkPose,
  wavePose,
} from './cangrejo'
import s from './Cangrejo.module.css'

export type CangrejoView = 'side' | 'threequarter' | 'front' | 'withfox' | 'face' | 'top'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the crab stands (world) and its heading (rad about y; 0 = its face toward +x) */
  crab: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** regions with no paper (none now: the mouthplates are tiled; the mouth behind them is ink, see MOUTH_INK) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))
const hex = (rgb: [number, number, number]) => `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`

/**
 * Bright, round eyes on the stalks' tips: a dark iris filling most of the eyeball, one slim rim a shade darker than
 * the stalk, a level upper lid in the stalk's colour (it comes down to blink). Half the segments, front halves only,
 * merged.
 */
const eyeStyle = (variant: CangrejoVariant): EyeStyle => {
  const stalk = COLOURS.stalk
  const rim = hex([stalk[0] * 0.5, stalk[1] * 0.5, stalk[2] * 0.5])
  return {
    scale: EYE_SCALE[shapeOf(variant)],
    mound: false,
    iris: 0.72,
    pupil: 0.5,
    lid: { color: hex(stalk), cover: 0.18, depth: 1 },
    rim: 'pink',
    gaze: 'forward',
    rimColors: [rim, '#3a3040'],
    rimTube: 0.0036,
    rimRadius: 0.06,
    innerTube: 0,
    irisColor: '#20140e',
    slide: 0.5,
    converge: 0.2,
    detail: 0.5,
    front: true,
  }
}
/** the lid's turn about its hinge: open (a little hood) and shut (blinking) */
const LID_TURN = { open: -0.04, shut: 1.4 }

/** Short square outline flaps on the carapace's rim only (see rimFlaps in ./cangrejo.ts), lying close. */
const OUTLINE: OutlineFlapSettings = {
  density: 900,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.12,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.032, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this (on stalks, they show over the shell
 * from well behind) */
const EYE_HIDE = -0.35

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }

const VIEWS: Record<CangrejoView, ViewConfig> = {
  side: { bg: '#ffffff', cam: [0.1, 0.75, 3.6], target: [0.05, 0.2, 0], fov: 30, crab: AT_ORIGIN, fox: null },
  threequarter: { bg: '#ffffff', cam: [2.3, 1.75, -2.45], target: [0.08, 0.15, 0], fov: 30, crab: AT_ORIGIN, fox: null },
  front: { bg: '#ffffff', cam: [3.3, 1.05, 0], target: [0.05, 0.2, 0], fov: 30, crab: AT_ORIGIN, fox: null },
  // from above (its face toward the top of the frame): the shell's outline and pattern, the legs' spread
  top: { bg: '#ffffff', cam: [-0.45, 4.2, -0.02], target: [0.05, 0.1, 0], fov: 30, crab: AT_ORIGIN, fox: null },
  // the face close, from the front-right and a little above: the eyes on their stalks, the mouthplates, the claws
  face: { bg: '#ffffff', cam: [1.8, 0.82, -0.58], target: [0.44, 0.24, 0], fov: 30, crab: AT_ORIGIN, fox: null },
  withfox: {
    bg: '#8ec9f0',
    cam: [2.4, 2.4, -5.4],
    target: [-0.55, 0.55, -1.1],
    fov: 36,
    // a little nearer the camera than the fox, so it reads at its real size next to it
    crab: { pos: [0.45, 0, -0.75], yaw: 0 },
    fox: [-1.45, 0, -1.5],
  },
}

/** how much higher the face close-up looks per shape (its face's height over A's) */
const FACE_LIFT: Record<CangrejoShape, number> = { A: 0, B: -0.01, C: 0.13 }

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

/** The deepest band of MOUTH_INK (the back of the mouth's pocket) drawn flat, after the lights, as the burro's: any
 * shading in there reads as a shape inside rather than a hollow. */
function flatMouth(material: THREE.Material) {
  const deepest = MOUTH_INK.length - 1
  const compile = material.onBeforeCompile.bind(material)
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `#include <opaque_fragment>
      {
        float aa = fwidth(vInk) * 0.75 + 1e-5;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uInkColor[${deepest}], 1.0 - smoothstep(uInkBelow[${deepest}] - aa, uInkBelow[${deepest}] + aa, vInk));
      }`,
    )
  }
  const key = material.customProgramCacheKey.bind(material)
  material.customProgramCacheKey = () => `${key()}-flatmouth`
}

/** The body paper: the tile mosaic (flat or with relief), or the strip paper with its shells. */
function crabSkin(model: Cangrejo, paper: PaperMode, strips: StripLook, tiles: TileLook, eyeScale: number) {
  if (paper === 'strips') {
    const keepOff = model.eyes.map((e) => ({ p: e.p, r: 0.085 * eyeScale }))
    const p = stripPaper(model.tiles, strips, CANGREJO_PAPER, { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(model.tiles, tiles, CANGREJO_PAPER, { bare: BARE, ink: MOUTH_INK })
  flatMouth(material)
  return {
    material: material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      material.dispose()
      texture.dispose()
    },
  }
}

/**
 * The eat clip's paper scrap: a small square of green tissue paper, crumpled (its corners bent up and down), two-sided,
 * plain paper colour, one draw call. Its middle at the origin.
 */
function paperScrap() {
  const geo = new THREE.PlaneGeometry(0.09, 0.072, 4, 4)
  geo.rotateX(-Math.PI / 2)
  const pos = geo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    pos.setY(i, 0.012 * Math.sin(x * 70 + 0.6) * Math.cos(z * 60) + 0.008 * Math.sin((x + z) * 90))
  }
  geo.computeVertexNormals()
  const material = new THREE.MeshStandardMaterial({ color: '#7cc04a', roughness: 1, side: THREE.DoubleSide, flatShading: true })
  const mesh = new THREE.Mesh(geo, material)
  return {
    mesh,
    dispose: () => {
      geo.dispose()
      material.dispose()
    },
  }
}

/** The animation panel: which clip, and how much of each motion (see walkPose / idlePose / eatPose / wavePose). */
const CANGREJO_ANIM: AnimSpec = {
  pinata: 'cangrejo',
  clips: [
    { key: 'walk', label: 'Scuttle (sideways)' },
    { key: 'idle', label: 'Idle' },
    { key: 'eat', label: 'Eat' },
    { key: 'wave', label: 'Claw display' },
  ],
  duration: 8,
  channels: [
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'claws', label: 'Claws', value: 1 },
    { key: 'eyes', label: 'Eye stalks', value: 1 },
    { key: 'mouth', label: 'Mouthplates', value: 1 },
    { key: 'bob', label: 'Body bob', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5, only: ['walk', 'eat', 'wave'] },
  ],
}

const CLIPS = { walk: walkPose, idle: idlePose, eat: eatPose, wave: wavePose } as const

export type CangrejoMesh = 'simple' | 'full'

interface BodyProps {
  cfg: ViewConfig
  variant: CangrejoVariant
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

function CangrejoBody({ mesh, ...props }: BodyProps & { mesh: CangrejoMesh }) {
  const model = useBaked('cangrejo', props.variant, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  // (a variant picked in the panel: the last model stays up until the new one has baked)
  return model ? <CangrejoModel {...props} model={model} /> : null
}

function CangrejoModel({ cfg, variant, freeze, at, model, paper, flaps, look, tileLook, anim }: BodyProps & { model: Cangrejo }) {
  const eye = useMemo(() => eyeStyle(variant), [variant])
  const rig = useMemo(() => {
    const skin = crabSkin(model, paper, look, tileLook, eye.scale)
    // the bones, each at its pivot relative to its parent's
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = model.pivots[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : model.pivots[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(model.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(model.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    // things riding on a bone are placed in rest-pose coordinates under an offset group
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const pv = model.pivots[i]!
      g.position.set(-pv[0], -pv[1], -pv[2])
      bone.add(g)
      return g
    })
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: model.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    const group = new THREE.Group()
    group.add(body, ...shells, ...flapMeshes)
    const dispose = () => {
      skin.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, attach, dispose }
  }, [model, paper, flaps, look, tileLook, eye.scale])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => model.body.dispose(), [model])

  // the camera in the crab's rest space (the eyes' gaze)
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.crab.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.crab.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // an eye turned well away from the camera hides (checked every frame against the live camera, on its stalk)
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    model.eyes.forEach((e, i) => {
      const g = eyeGroups.current[i]
      if (!g) return
      const stalk = rig.attach[EYE_BONE + i]!
      const w = eyeWorld
      stalk.getWorldQuaternion(w.q)
      w.n.set(...e.n).applyQuaternion(w.q)
      w.p.set(...e.p).applyMatrix4(stalk.matrixWorld)
      w.to.copy(camera.position).sub(w.p).normalize()
      g.visible = w.to.dot(w.n) > EYE_HIDE
    })
  }
  const updateLids = (shut: number) => {
    for (const lid of lidGroups.current) if (lid) lid.rotation.x = LID_TURN.open + (LID_TURN.shut - LID_TURN.open) * shut
  }

  // the eat clip's scrap: on the ground where the left claw closes on it, then carried in the claw to the mouth
  const scrap = useMemo(() => paperScrap(), [])
  useEffect(() => () => scrap.dispose(), [scrap])
  const claw = useMemo(() => {
    const tip = new THREE.Vector3()
    const hand = CLAW_BONE + 2
    /** the left claw's grip now, in the rig group's space */
    const at = (out: THREE.Vector3) => {
      tip.set(...model.clawTips[0]!).applyMatrix4(rig.attach[hand]!.matrixWorld)
      return out.copy(rig.group.worldToLocal(tip))
    }
    return { at, grip: new THREE.Vector3(), spot: new THREE.Vector3(...model.reach.scrap) }
  }, [rig, model])

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount: CangrejoAmount = { legs: v.legs ?? 1, claws: v.claws ?? 1, eyes: v.eyes ?? 1, mouth: v.mouth ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'walk'
    const standing = freeze && at === undefined
    const time = freeze ? (at ?? 0) : anim.time
    const pose = standing ? FROZEN : freeze ? CLIPS[clip](time, model.reach) : CLIPS[clip](time, model.reach, amount)
    applyPose(rig.bones, pose, model)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    updateLids(standing ? 0 : blinkAt(time))
    // the scrap: only in the eat clip, carried from its spot to the claw, shrinking as it's nibbled
    const u = (((time * (freeze ? 1 : amount.rate)) % EAT) + EAT) % EAT
    const left = scrapLeft(u)
    scrap.mesh.visible = clip === 'eat' && !standing && left > 0.02
    if (scrap.mesh.visible) {
      claw.at(claw.grip)
      const g = scrapGrab(u)
      scrap.mesh.position.lerpVectors(claw.spot, claw.grip, g)
      // held upright in the claw, its far edge toward the mouth
      scrap.mesh.rotation.set(0, 0, g * 1.2)
      scrap.mesh.scale.setScalar(0.35 + 0.65 * left)
    }
    if (shadow.current) {
      const k = 1 - pose.bob * 2
      shadow.current.scale.set(k, k, k)
      // the scuttle carries the body sideways (the root's z): the shadow goes with it
      shadow.current.position.z = pose.sway
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.crab.pos} rotation-y={cfg.crab.yaw}>
      <primitive object={rig.group} />
      <primitive object={scrap.mesh} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig would otherwise strand the eyes */}
      {model.eyes.map((e, i) => (
        <Fragment key={`${rig.group.uuid}-${i}`}>
          {createPortal(
            <group ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>,
            rig.attach[EYE_BONE + i]!,
          )}
        </Fragment>
      ))}
      <mesh ref={shadow} position={[0.02, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[1.7, 2.1]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.24} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

/** the fox keeps its own (the colibrí's) silhouette flaps: the burro's settings, key for key, so its bake is shared */
const FOX_OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.46,
  liftJitter: 0.12,
  spinJitter: 0.25,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** The kept variants (the user's picks: a shape, then the colours it wears): the panel's names. */
export const CANGREJO_VARIANTS: { key: CangrejoVariant; label: string }[] = [
  { key: 'AC', label: 'Sally Lightfoot, lila (AC)' },
  { key: 'BC', label: 'Jaiba azul, lila (BC)' },
  { key: 'CC', label: 'Cangrejo fantasma, lila (CC)' },
]

export function CangrejoStage({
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
  view: CangrejoView
  variant: CangrejoVariant
  /** a variant picked in the panel (the route puts it in ?variant=) */
  onVariant: (v: CangrejoVariant) => void
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: CangrejoMesh
  knobs?: string
  /** the animation to start with (walk | idle | eat | wave) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the standing pose */
  at?: number
}) {
  const cfg = useMemo(() => {
    const c = VIEWS[view]
    // the face close-up follows the face up (C's stands high)
    const lift = view === 'face' ? FACE_LIFT[shapeOf(variant)] : 0
    return lift ? { ...c, cam: [c.cam[0], c.cam[1] + lift, c.cam[2]] as V3, target: [c.target[0], c.target[1] + lift, c.target[2]] as V3 } : c
  }, [view, variant])
  const variants = useMemo<AnimVariants>(
    () => ({ options: CANGREJO_VARIANTS, value: variant, onChange: (k) => onVariant(k as CangrejoVariant) }),
    [variant, onVariant],
  )
  const { controls: anim, panel } = useAnimControls(CANGREJO_ANIM, { hidden: freeze, clip, variants })
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  // the fox in its three-quarter pose; its eyes look at this stage's camera (in the fox's own space)
  const foxCfg = useMemo(() => {
    const p = cfg.fox ?? [0, 0, 0]
    const cam: [number, number, number] = [cfg.cam[0] - p[0], cfg.cam[1] - p[1], cfg.cam[2] - p[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam }, paper, knobs)
  }, [cfg, paper, knobs])
  const showFlaps = flaps ?? (paper !== 'strips' || look.flaps)
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      <Canvas key={`${view}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.03, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <CangrejoBody
          cfg={cfg}
          variant={variant}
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
