// PROTOTYPE — la araña on a plain stage (?variant=A|B|C the shape, ?palette=A|B|C its colours: all nine pairings are
// kept as permanent options, each baked separately; the panel's Shape and Colours menus switch them in place;
// ?view=side|threequarter|front|withfox|face, ?clip=walk|idle|eat|threat, ?freeze=1, ?at=<s>: with freeze, the clip held
// at that time), with the animation panel. Same paper, lights and eye as the burro and the fox so they read as one
// world; `withfox` stands it next to the fox.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the hair flaps on or off (default: on, except with strips).
// ?mesh=simple (default: the thinned body, see MESH_SIMPLIFY) | full (the mesher's whole grid).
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
  type Arana,
  type AranaAmount,
  type AranaPalette,
  type AranaShape,
  BARE_REGIONS,
  BONE_PARENT,
  BONES,
  EAT,
  EYE_SCALE,
  FROZEN,
  MESH_SIMPLIFY,
  MOUTH_INK,
  PALETTES,
  REGIONS,
  type RigInfo,
  applyPose,
  aranaPaper,
  blinkAt,
  cricketAt,
  cricketLeft,
  eatPose,
  idlePose,
  threatPose,
  walkPose,
} from './arana'
import s from './Arana.module.css'

export type AranaView = 'side' | 'threequarter' | 'front' | 'withfox' | 'face'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the araña stands (world) and its heading (rad about y; 0 = chelicerae toward +x) */
  arana: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the fangs (the mouth and the small eyes are ink: see MOUTH_INK) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))
const hex = (rgb: [number, number, number]) => `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`

/**
 * Small, cool, glossy eyes (a spider's: no white, a dark lens with a bright glint), one slim rim a shade darker than
 * the tubercle, looking ahead, a level lid in the tubercle's colour that comes down to blink. Half the segments, front
 * halves only, merged.
 */
const eyeStyle = (shape: AranaShape, palette: AranaPalette): EyeStyle => {
  const patch = PALETTES[palette].colors.tuber
  const rim = hex([patch[0] * 0.5, patch[1] * 0.5, patch[2] * 0.5])
  return {
    scale: EYE_SCALE[shape],
    mound: false,
    iris: 0.86,
    pupil: 0.5,
    lid: { color: hex(patch), cover: 0.12, depth: 1 },
    rim: 'pink',
    gaze: 'forward',
    rimColors: [rim, '#2a2228'],
    rimTube: shape === 'B' ? 0.006 : 0.0045,
    rimRadius: 0.06,
    innerTube: 0,
    ball: '#241c26',
    irisColor: '#3a2a3e',
    slide: 0.3,
    converge: 0.2,
    detail: 0.5,
    front: true,
  }
}
/** the lid's turn about its hinge: open (a little hood) and shut (blinking) */
const LID_TURN = { open: -0.1, shut: 1.4 }

/** Sparse thin hair flaps at the outline (see hairFlaps in ./arana.ts). */
const OUTLINE: OutlineFlapSettings = {
  density: 1000,
  lift: 0.42,
  liftJitter: 0.12,
  spinJitter: 0.2,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.018, length: 0.04, curl: 0.1, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this (the eyes sit on top: they still show
 * over the carapace from a little behind) */
const EYE_HIDE = -0.2

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }

const VIEWS: Record<AranaView, ViewConfig> = {
  side: { bg: '#ffffff', cam: [0.0, 0.66, 3.5], target: [0.0, 0.24, 0], fov: 30, arana: AT_ORIGIN, fox: null },
  threequarter: { bg: '#ffffff', cam: [2.25, 1.5, -2.4], target: [0.0, 0.2, 0], fov: 30, arana: AT_ORIGIN, fox: null },
  front: { bg: '#ffffff', cam: [3.05, 0.75, 0], target: [0.06, 0.24, 0], fov: 30, arana: AT_ORIGIN, fox: null },
  // the head close, from the front-right and a little above: the eyes, the tubercle and the chelicerae
  face: { bg: '#ffffff', cam: [1.22, 0.55, -0.18], target: [0.34, 0.2, 0], fov: 30, arana: AT_ORIGIN, fox: null },
  withfox: {
    bg: '#8ec9f0',
    cam: [2.0, 2.2, -4.9],
    target: [-0.55, 0.62, -1.1],
    fov: 36,
    // a little nearer the camera than the fox, so it reads at its real size next to it
    arana: { pos: [0.1, 0, -0.55], yaw: 0 },
    fox: [-1.35, 0, -1.4],
  },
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

/** The deepest band of MOUTH_INK (the back of the mouth's pocket, the small eyes) drawn flat, after the lights, as the
 * burro's: any shading in there reads as a shape inside rather than a hollow. */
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
function aranaSkin(model: Arana, palette: AranaPalette, paper: PaperMode, strips: StripLook, tiles: TileLook, eyeScale: number) {
  if (paper === 'strips') {
    const keepOff = model.eyes.map((e) => ({ p: e.p, r: 0.085 * eyeScale }))
    const p = stripPaper(model.tiles, strips, aranaPaper(palette), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(model.tiles, tiles, aranaPaper(palette), { bare: BARE, ink: MOUTH_INK })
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
 * The eat clip's paper cricket: a little green-brown body, a round head, two folded jumping legs and two long
 * antennae, plain paper colour, one draw call. Built facing −x (its head toward the spider's mouth), its middle at the
 * origin.
 */
function paperCricket() {
  const parts: THREE.BufferGeometry[] = []
  const add = (g: THREE.BufferGeometry, color: string, m: THREE.Matrix4) => {
    const geo = g.index ? g.toNonIndexed() : g
    geo.deleteAttribute('uv')
    geo.applyMatrix4(m)
    const c = new THREE.Color(color)
    const n = (geo.attributes.position as THREE.BufferAttribute).count
    const col = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3)
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    parts.push(geo)
  }
  const M = (pos: V3, rot: V3, scale: V3) =>
    new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale))
  add(new THREE.SphereGeometry(1, 12, 8), '#6b8a34', M([0.01, 0, 0], [0, 0, 0], [0.075, 0.03, 0.032]))
  add(new THREE.SphereGeometry(1, 10, 8), '#55702a', M([-0.07, 0.008, 0], [0, 0, 0], [0.028, 0.026, 0.027]))
  for (const z of [1, -1]) {
    // the jumping legs: a thigh up and back, a shin back down
    add(new THREE.CylinderGeometry(0.009, 0.006, 0.08, 6), '#7d9a3c', M([0.04, 0.03, z * 0.03], [z * 0.3, 0, -1.0], [1, 1, 1]))
    add(new THREE.CylinderGeometry(0.005, 0.004, 0.075, 5), '#4c6224', M([0.075, 0.0, z * 0.04], [z * 0.2, 0, 0.7], [1, 1, 1]))
    // an antenna sweeping back over the body
    add(new THREE.CylinderGeometry(0.0025, 0.0018, 0.12, 4), '#3e2e1c', M([-0.07, 0.05, z * 0.03], [z * 0.5, 0, -0.5], [1, 1, 1]))
  }
  const geo = mergeGeometries(parts)!
  geo.scale(0.8, 0.8, 0.8)
  geo.computeVertexNormals()
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true })
  const mesh = new THREE.Mesh(geo, material)
  return {
    mesh,
    dispose: () => {
      geo.dispose()
      material.dispose()
      for (const p of parts) p.dispose()
    },
  }
}

/** The animation panel: which clip, and how much of each motion (see walkPose / idlePose / eatPose / threatPose). */
const ARANA_ANIM: AnimSpec = {
  pinata: 'arana',
  clips: [
    { key: 'walk', label: 'Walk' },
    { key: 'idle', label: 'Idle' },
    { key: 'eat', label: 'Eat' },
    { key: 'threat', label: 'Threat pose' },
  ],
  duration: 8,
  channels: [
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'palps', label: 'Pedipalps', value: 1 },
    { key: 'body', label: 'Body', value: 1 },
    { key: 'mouth', label: 'Chelicerae', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5, only: ['walk', 'eat', 'threat'] },
  ],
}

const CLIPS = { walk: walkPose, idle: idlePose, eat: eatPose, threat: threatPose } as const

export type AranaMesh = 'simple' | 'full'

const SHAPE_OPTIONS: { key: AranaShape; label: string }[] = [
  { key: 'A', label: 'A · Tarántula' },
  { key: 'B', label: 'B · Arañita juguete' },
  { key: 'C', label: 'C · Argiope' },
]
const COLOUR_OPTIONS: { key: AranaPalette; label: string }[] = [
  { key: 'A', label: 'A · Rodillas rojas' },
  { key: 'B', label: 'B · Pastel' },
  { key: 'C', label: 'C · Fiesta' },
]

interface BodyProps {
  cfg: ViewConfig
  shape: AranaShape
  palette: AranaPalette
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

function AranaBody({ mesh, ...props }: BodyProps & { mesh: AranaMesh }) {
  const model = useBaked('arana', props.shape, props.palette, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return model ? <AranaModel {...props} model={model} /> : null
}

function AranaModel({ cfg, shape, palette, freeze, at, model, paper, flaps, look, tileLook, anim }: BodyProps & { model: Arana }) {
  const eye = useMemo(() => eyeStyle(shape, palette), [shape, palette])
  const rigInfo: RigInfo = useMemo(() => ({ chains: model.chains, mouth: model.mouth, stride: model.stride }), [model])
  const rig = useMemo(() => {
    const skin = aranaSkin(model, palette, paper, look, tileLook, eye.scale)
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
  }, [model, palette, paper, flaps, look, tileLook, eye.scale])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => model.body.dispose(), [model])

  // the camera in the araña's rest space (the eyes' gaze)
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.arana.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.arana.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // an eye turned well away from the camera hides (checked every frame against the live camera)
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    const head = rig.attach[0]!
    model.eyes.forEach((e, i) => {
      const g = eyeGroups.current[i]
      if (!g) return
      const w = eyeWorld
      head.getWorldQuaternion(w.q)
      w.n.set(...e.n).applyQuaternion(w.q)
      w.p.set(...e.p).applyMatrix4(head.matrixWorld)
      w.to.copy(camera.position).sub(w.p).normalize()
      g.visible = w.to.dot(w.n) > EYE_HIDE
    })
  }
  const updateLids = (shut: number) => {
    for (const lid of lidGroups.current) if (lid) lid.rotation.x = LID_TURN.open + (LID_TURN.shut - LID_TURN.open) * shut
  }

  // the eat clip's cricket: on the ground ahead, pulled in by the palps under the chelicerae, shrinking as it's eaten
  const cricket = useMemo(() => paperCricket(), [])
  useEffect(() => () => cricket.dispose(), [cricket])

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount: AranaAmount = { legs: v.legs ?? 1, palps: v.palps ?? 1, body: v.body ?? 1, mouth: v.mouth ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'walk'
    const standing = freeze && at === undefined
    const time = freeze ? (at ?? 0) : anim.time
    const pose = standing ? FROZEN : freeze ? CLIPS[clip](time, rigInfo) : CLIPS[clip](time, rigInfo, amount)
    applyPose(rig.bones, pose, model.chains)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    updateLids(standing ? 0 : blinkAt(time))
    const u = ((time * (freeze ? 1 : amount.rate)) % EAT + EAT) % EAT
    const left = cricketLeft(u)
    cricket.mesh.visible = clip === 'eat' && !standing && left > 0.02
    if (cricket.mesh.visible) {
      cricket.mesh.position.set(...cricketAt(u, rigInfo))
      cricket.mesh.scale.set(left, 0.6 + 0.4 * left, 0.6 + 0.4 * left)
    }
    if (shadow.current) {
      const k = 1 - pose.bob * 2
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.arana.pos} rotation-y={cfg.arana.yaw}>
      <primitive object={rig.group} />
      <primitive object={cricket.mesh} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig would otherwise strand the eyes */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          model.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.attach[0]!,
        )}
      </Fragment>
      <mesh ref={shadow} position={[0, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[1.9, 1.6]} />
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

export function AranaStage({
  view,
  shape,
  palette,
  onPick,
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
  view: AranaView
  shape: AranaShape
  palette: AranaPalette
  /** the panel's Shape / Colours menus: the page writes the pick to its route */
  onPick?: (pick: { variant?: AranaShape; palette?: AranaPalette }) => void
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: AranaMesh
  knobs?: string
  /** the animation to start with (walk | idle | eat | threat) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the standing pose */
  at?: number
  /** 'x,y,z' overrides of the view's camera and target */
  cam?: string
  target?: string
}) {
  const cfg = useMemo(() => {
    const v3 = (q: string | undefined): V3 | null => {
      const n = (q ?? '').split(/[,_]/).map(Number)
      return n.length === 3 && n.every(Number.isFinite) ? (n as V3) : null
    }
    const base = VIEWS[view]
    return { ...base, cam: v3(cam) ?? base.cam, target: v3(target) ?? base.target }
  }, [view, cam, target])
  const { controls: anim, panel } = useAnimControls(ARANA_ANIM, {
    hidden: freeze,
    clip,
    variants: onPick
      ? [
          { label: 'Shape', options: SHAPE_OPTIONS, value: shape, onChange: (k) => onPick({ variant: k as AranaShape }) },
          { label: 'Colours', options: COLOUR_OPTIONS, value: palette, onChange: (k) => onPick({ palette: k as AranaPalette }) },
        ]
      : undefined,
  })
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
      <Canvas key={`${view}-${paper}-${knobs}-${cam}-${target}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.03, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <AranaBody
          cfg={cfg}
          shape={shape}
          palette={palette}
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
