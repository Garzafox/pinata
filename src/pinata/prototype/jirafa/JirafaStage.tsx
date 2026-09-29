// PROTOTYPE — la jirafa on a plain stage (?view=side|threequarter|front|withfox, plus the close-ups face and mouth,
// ?clip=walk|idle|eat|drink|grow, ?freeze=1, ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and
// ?target=x,y,z: any camera), with the animation panel. ?variant=A|B|C is the coat and ?stage=cria|joven|adulta the
// age, each pairing baked on its own (see ./jirafa.ts); all three stages of the coat are loaded, so the grow clip
// (cría → joven → adulta, a piñata pop at each swap) never stalls. Each view is framed for the stage's size. Same paper,
// lights and eye as the fox, the venado and the llama so they read as one world; `withfox` stands it next to the fox,
// at the same depth.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the silhouette flaps and paper cards on or off (default: on, except with strips).
// ?mesh=simple (default: the thinned body, see MESH_SIMPLIFY) | full; ?wire=1 draws the triangles.
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type Flap, type FlapLook, type OutlineFlapSettings, type Rgb, flapMesh, riggedFlaps, seeded } from '../paper/flaps'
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
  type ClipFit,
  FROZEN,
  HEAD_BONE,
  JIRAFA_AMOUNT,
  JIRAFA_OUTLINE,
  type Jirafa,
  type JirafaAmount,
  type JirafaCoat,
  type JirafaPose,
  type JirafaStage as Stage,
  MESH_SIMPLIFY,
  MOUTH_INK,
  REGIONS,
  STAGES,
  TAIL_BONES,
  applyPose,
  blinkAt,
  coatColor,
  drinkPhase,
  drinkPose,
  eatPhase,
  eatPose,
  idlePose,
  jirafaPaper,
  restHead,
  stageSize,
  walkPose,
} from './jirafa'
import s from './Jirafa.module.css'

export const JIRAFA_VIEWS = ['side', 'threequarter', 'front', 'withfox', 'face', 'mouth'] as const
export type JirafaView = (typeof JIRAFA_VIEWS)[number]

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the jirafa stands (world) and its heading (rad about y; 0 = muzzle toward +x) */
  jirafa: { pos: V3; yaw: number }
  fox: V3 | null
  /** the frozen pose's head turn for this camera */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the hooves (the mouth and nostrils are ink: see MOUTH_INK) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))
const hex = (c: Rgb) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`

/**
 * Big dark cartoon eyes with one slim dark rim, looking ahead; a level upper lid in the face's colour just over the
 * iris's top, which comes down to blink (a dark lash line along it read as a frowning brow).
 */
const eyeStyle = (scale: number, lid: string): EyeStyle => ({
  scale,
  mound: false,
  iris: 0.8,
  pupil: 0.56,
  lid: { color: lid, cover: 0.1, depth: 1 },
  rim: 'pink',
  gaze: 'forward',
  rimColors: ['#2e1c14', '#f4e6d0'],
  rimTube: 0.0028,
  rimRadius: 0.056,
  innerTube: 0,
  irisColor: '#2a160c',
  slide: 0.35,
  converge: 0.15,
  detail: 0.5,
  front: true,
})
/** the upper lid's turn over the eye (rad): at rest (level, just over the iris) and shut */
const LID_TURN = { open: 0, shut: 1.35 }

/** the silhouette flaps (a bake argument) */
const OUTLINE = JIRAFA_OUTLINE
/** the tail's tassel: long flat crepe ribbons (their length × the stage's size) */
const TASSEL_LOOK: FlapLook = { width: 0.026, length: 0.24, curl: 0.18, silhouette: null }

/** an eye shows while its facing · the direction to the camera is above this: set high on the head's sides, the eyes
 * still show over the crown and the brow from three-quarter views, so the threshold sits below zero */
const EYE_HIDE = -0.12

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }
const SKY = '#dcebf6'

const VIEWS: Record<JirafaView, ViewConfig> = {
  side: { bg: SKY, cam: [0.4, 1.75, 10.6], target: [0.4, 1.72, 0], fov: 30, jirafa: AT_ORIGIN, fox: null, headYaw: -0.12 },
  threequarter: { bg: '#e1efd9', cam: [6.8, 3.3, -6.6], target: [0.3, 1.68, 0], fov: 30, jirafa: AT_ORIGIN, fox: null, headYaw: -0.15 },
  front: { bg: '#e6e2f4', cam: [12.5, 1.95, 0], target: [0, 1.72, 0], fov: 22, jirafa: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#8ec9f0',
    // near the fox's eye level, so their heights compare honestly
    cam: [-0.4, 1.9, -12.6],
    target: [-0.5, 1.6, 0],
    fov: 33,
    jirafa: { pos: [0.9, 0, 0], yaw: 0 },
    // behind the jirafa's hindquarters, at the same depth, both facing the same way
    fox: [-2.2, 0, 0],
    headYaw: -0.2,
  },
  // close-ups, aimed at the head (see aimOf): the face from the front-right, the mouth from the right side
  face: { bg: SKY, cam: [0, 0, 0], target: [0, 0, 0], fov: 30, jirafa: AT_ORIGIN, fox: null, headYaw: -0.1 },
  mouth: { bg: SKY, cam: [0, 0, 0], target: [0, 0, 0], fov: 30, jirafa: AT_ORIGIN, fox: null, headYaw: 0 },
}

/** The views are the adulta's; a smaller stage is framed by its size: the whole-body views' cameras scaled about the
 * ground under it, the close-ups' offsets from its head (rest pose; the mouth's from the eat clip's branch). `withfox`
 * frames the pair (the fox keeps its size) and moves the fox up behind a smaller jirafa's hindquarters. */
function viewFor(view: JirafaView, stage: Stage): ViewConfig {
  const base = VIEWS[view]
  const k = stageSize(stage)
  if (view === 'face') {
    const { c: h, k: hk } = restHead(stage)
    return { ...base, cam: [h[0] + 1.35 * hk, h[1] + 0.22 * hk, h[2] - 1.05 * hk], target: [h[0] + 0.14 * hk, h[1] - 0.08 * hk, 0] }
  }
  if (view === 'mouth') return base
  if (view === 'withfox') {
    const f = 0.3 + 0.7 * k
    const target: V3 = [base.target[0] + 0.5 * (1 - k), base.target[1] * f, 0]
    return { ...base, target, cam: [target[0] + (base.cam[0] - base.target[0]) * f, base.cam[1] * f, base.cam[2] * f], fox: [0.9 - 1.5 - 1.6 * k, 0, 0] }
  }
  return { ...base, cam: [base.cam[0] * k, base.cam[1] * k, base.cam[2] * k], target: [base.target[0] * k, base.target[1] * k, base.target[2] * k] }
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

/** The deepest mouth ink drawn flat, after the lights: the opened skin stretches into sheets across the mouth, and any
 * shading on them reads as an object inside (the burro's). */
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

function jirafaSkin(jirafa: Jirafa, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  const colors = jirafaPaper(jirafa.coat)
  if (paper === 'strips') {
    const keepOff = jirafa.eyes.map((e) => ({ p: e.p, r: 0.085 * jirafa.eyeScale }))
    const p = stripPaper(jirafa.tiles, strips, colors, { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(jirafa.tiles, tiles, colors, { bare: BARE, ink: MOUTH_INK, shade: true, bias: true, line: true })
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

/** the coats (the panel's Variant menu) and the stages */
const JIRAFA_COATS: { key: JirafaCoat; label: string }[] = [
  { key: 'A', label: 'Clásica' },
  { key: 'B', label: 'Jirafita' },
  { key: 'C', label: 'Fiesta' },
]
const JIRAFA_STAGES: { key: Stage; label: string }[] = [
  { key: 'cria', label: 'Cría' },
  { key: 'joven', label: 'Joven' },
  { key: 'adulta', label: 'Adulta' },
]

/** The animation panel: which clip, and how much of each motion. */
const JIRAFA_ANIM: AnimSpec = {
  pinata: 'jirafa',
  clips: [
    { key: 'walk', label: 'Walk (pace)' },
    { key: 'idle', label: 'Idle' },
    { key: 'eat', label: 'Eat (browse)' },
    { key: 'drink', label: 'Drink' },
    { key: 'grow', label: 'Grow (cría → adulta)' },
  ],
  duration: 9,
  channels: [
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'neck', label: 'Neck', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'ears', label: 'Ears', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'bob', label: 'Body bob', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5, only: ['walk', 'idle', 'grow'] },
  ],
}

type ClipKey = 'walk' | 'idle' | 'eat' | 'drink' | 'grow'
/** (the grow clip stands each stage in the idle) */
const clipPose = (clip: ClipKey, t: number, headYaw: number, a: JirafaAmount, fit: ClipFit): JirafaPose =>
  clip === 'walk' ? walkPose(t, headYaw, a) : clip === 'idle' || clip === 'grow' ? idlePose(t, headYaw, a) : clip === 'eat' ? eatPose(t, headYaw, a, fit) : drinkPose(t, headYaw, a, fit)
const clipOf = (key: string): ClipKey => (key === 'idle' || key === 'eat' || key === 'drink' || key === 'grow' ? key : 'walk')

/**
 * The grow clip (s): the cría, a pop into the joven, a pop into the adulta, held; then the cría pops back in and it
 * starts over. `at` when each stage takes over.
 */
const GROW = { period: 9, at: [0, 2.4, 5.2] as [number, number, number] }
/** which stage shows at time t in the grow clip, and how long since it took over */
function growAt(t: number): { stage: Stage; since: number; index: number } {
  const u = ((t % GROW.period) + GROW.period) % GROW.period
  const i = u >= GROW.at[2] ? 2 : u >= GROW.at[1] ? 1 : 0
  return { stage: STAGES[i]!, since: u - GROW.at[i]!, index: i }
}
/** how long before a pop the old stage crouches (s) */
const CROUCH = 0.3
/**
 * The piñata pop (scale [side, up]): the new model starts at the old one's height (`from`, × its own) and springs to
 * its size with an overshoot, stretching tall as it shoots up and squashing as it settles; the crouch before it is a
 * small squash of the old one.
 */
function popScale(since: number, from: number): [number, number] {
  const e = Math.exp(-4.5 * since)
  const u = 1 + (from - 1) * e * Math.cos(10 * since)
  const v = 0.16 * e * Math.sin(10 * since)
  return [u * (1 - 0.5 * v), u * (1 + v)]
}
function crouchScale(left: number): [number, number] {
  const k = 1 - Math.min(1, Math.max(0, left / CROUCH))
  return [1 + 0.06 * k * k, 1 - 0.1 * k * k]
}

/**
 * The eat clip's acacia branch (jirafa space): a brown twig reaching in from the front and above to the mouth, forking
 * into sprigs whose ends carry small paper leaf tiles (bunched round the mouth's reach) and a few pale thorns along
 * the twigs. Shown only while eating; it shivers as the jirafa tugs.
 */
function acaciaBranch(eat: ClipFit['eat'], k: number) {
  const b = new THREE.Vector3(...eat.branch)
  const fwd = new THREE.Vector3(...eat.toward)
  const up = new THREE.Vector3(0, 1, 0)
  const side = new THREE.Vector3(0, 0, 1)
  // the main twig from ahead and above down to just past the mouth, and three sprigs off it
  const main = new THREE.CatmullRomCurve3([
    b.clone().addScaledVector(fwd, 0.9 * k).addScaledVector(up, 0.55 * k),
    b.clone().addScaledVector(fwd, 0.45 * k).addScaledVector(up, 0.22 * k),
    b.clone().addScaledVector(fwd, 0.12 * k).addScaledVector(up, 0.05 * k),
    b.clone().addScaledVector(fwd, -0.02 * k),
  ])
  const sprigs = [
    [0.55, 0.16, 1],
    [0.35, -0.12, -1],
    [0.2, 0.14, -1],
  ].map(([t, lift, z]) => {
    const from = main.getPoint(1 - t!)
    const to = from.clone().addScaledVector(fwd, -0.14 * k).addScaledVector(up, lift! * k).addScaledVector(side, 0.12 * z! * k)
    return new THREE.LineCurve3(from, to)
  })
  const geos = [new THREE.TubeGeometry(main, 24, 0.014 * Math.sqrt(k), 6), ...sprigs.map((c) => new THREE.TubeGeometry(c, 4, 0.008 * Math.sqrt(k), 5))]
  const bark = new THREE.MeshStandardMaterial({ color: '#7a5232', roughness: 0.95 })
  const twigs = geos.map((g) => new THREE.Mesh(g, bark))
  // leaf tiles: small paper cards bunched round the sprigs' ends and the twig's tip
  const rand = seeded(61)
  const greens: Rgb[] = [
    [0x5c, 0xae, 0x3c],
    [0x3e, 0x92, 0x38],
    [0x86, 0xc4, 0x4a],
  ]
  const leaves: Flap[] = []
  const ends = [main.getPoint(1), main.getPoint(0.8), ...sprigs.map((c) => c.getPoint(1)), ...sprigs.map((c) => c.getPoint(0.6))]
  ends.forEach((e, ei) => {
    for (let i = 0; i < 22; i++) {
      const d = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize()
      const p = e.clone().addScaledVector(d, (0.02 + rand() * 0.07) * k)
      leaves.push({
        p: [p.x, p.y, p.z],
        n: [d.x, d.y, d.z],
        dir: [rand() - 0.5, -0.4 - rand() * 0.6, rand() - 0.5],
        lift: 0.4 + rand() * 0.5,
        color: greens[(i + ei) % greens.length]!,
        scale: 0.8 + rand() * 0.4,
      })
    }
  })
  const leafMesh = flapMesh(leaves, { width: 0.026, length: 0.038, curl: 0.2, silhouette: null })
  // thorns: pale needles along the main twig, in pairs
  const thornGeo = new THREE.ConeGeometry(0.004, 0.05, 5).translate(0, 0.025, 0)
  const thornMat = new THREE.MeshStandardMaterial({ color: '#f3ecdc', roughness: 0.7 })
  const thorns = new THREE.InstancedMesh(thornGeo, thornMat, 12)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  for (let i = 0; i < 12; i++) {
    const t = 0.1 + 0.07 * Math.floor(i / 2)
    const p = main.getPoint(t)
    const tan = main.getTangent(t)
    const out = new THREE.Vector3().crossVectors(tan, up).normalize().multiplyScalar(i % 2 ? 1 : -1).addScaledVector(up, 0.3).normalize()
    q.setFromUnitVectors(up, out)
    thorns.setMatrixAt(i, m.compose(p, q, new THREE.Vector3(1, 1, 1)))
  }
  const group = new THREE.Group()
  group.add(...twigs, leafMesh, thorns)
  return {
    group,
    dispose: () => {
      for (const g of geos) g.dispose()
      bark.dispose()
      leafMesh.geometry.dispose()
      ;(leafMesh.material as THREE.Material).dispose()
      thornGeo.dispose()
      thornMat.dispose()
    },
  }
}

/** The drink clip's puddle: a flat paper pool with a paler rim, under where the lips come down. */
function puddle(at: V3, k: number) {
  const water = new THREE.Mesh(new THREE.CircleGeometry(0.42 * k, 40).rotateX(-Math.PI / 2).scale(1.35, 1, 1), new THREE.MeshStandardMaterial({ color: '#5ab3e0', roughness: 0.35 }))
  const rim = new THREE.Mesh(new THREE.RingGeometry(0.42 * k, 0.42 * k + 0.06, 40).rotateX(-Math.PI / 2).scale(1.35, 1, 1), new THREE.MeshStandardMaterial({ color: '#b9e2f4', roughness: 0.6 }))
  water.position.set(at[0] + 0.1 * k, 0.004, at[2])
  rim.position.set(at[0] + 0.1 * k, 0.005, at[2])
  const group = new THREE.Group()
  group.add(water, rim)
  return {
    group,
    dispose: () => {
      for (const m of [water, rim]) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    },
  }
}

export type JirafaMesh = 'simple' | 'full'

interface BodyProps {
  cfg: ViewConfig
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  wire: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

/** What every model reads each frame: the clip, its time and the panel's amounts (set once per frame by <Clock>,
 * before the models). */
interface Live {
  clip: ClipKey
  time: number
  still: boolean
  amount: JirafaAmount
}

/** Advances the panel's clock once a frame and says which clip at which time the models play. */
function Clock({ anim, live, freeze, at }: { anim: AnimControls; live: Live; freeze: boolean; at?: number }) {
  useFrame((_, dt) => {
    advance(anim, dt)
    live.clip = clipOf(anim.clip)
    live.still = freeze && at === undefined
    live.time = freeze ? (at ?? 0) : anim.time
    const v = anim.values
    live.amount = { legs: v.legs ?? 1, neck: v.neck ?? 1, head: v.head ?? 1, ears: v.ears ?? 1, tail: v.tail ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
  })
  return null
}

/** the last value that wasn't null (a new coat's models keep the old ones on show while they load) */
function useKept<T>(v: T | null): T | null {
  const kept = useRef(v)
  if (v) kept.current = v
  return v ?? kept.current
}

/** The stage's model, with the coat's other two stages loaded alongside for the grow clip. */
function JirafaBody({ mesh, stage, coat, aimMouth, ...props }: BodyProps & { mesh: JirafaMesh; stage: Stage; coat: JirafaCoat; aimMouth: boolean }) {
  const simplify = mesh === 'full' ? null : MESH_SIMPLIFY
  const models = {
    cria: useKept(useBaked('jirafa', 'cria', coat, OUTLINE, simplify)),
    joven: useKept(useBaked('jirafa', 'joven', coat, OUTLINE, simplify)),
    adulta: useKept(useBaked('jirafa', 'adulta', coat, OUTLINE, simplify)),
  }
  const live = useMemo<Live>(() => ({ clip: 'walk', time: 0, still: false, amount: JIRAFA_AMOUNT }), [])
  const heights = STAGES.map((st) => models[st]?.height ?? stageSize(st) * 3.46) as [number, number, number]
  return (
    <>
      <Clock anim={props.anim} live={live} freeze={props.freeze} at={props.at} />
      {STAGES.map((st) => {
        const m = models[st]
        return m ? <JirafaModel key={st} {...props} jirafa={m} me={st} stage={stage} live={live} heights={heights} aimMouth={aimMouth && st === stage} /> : null
      })}
      <Confetti live={live} coat={coat} pos={props.cfg.jirafa.pos} heights={heights} />
    </>
  )
}

/** Points the camera at the eat clip's branch once the model (and its fit) is in: the mouth close-up. */
function AimAtMouth({ fit, pos, k }: { fit: ClipFit; pos: V3; k: number }) {
  const camera = useThree((st) => st.camera)
  const controls = useThree((st) => st.controls) as unknown as { target: THREE.Vector3; update: () => void } | null
  useEffect(() => {
    const b = fit.eat.branch
    const t = new THREE.Vector3(b[0] + pos[0] - 0.12 * k, b[1] + pos[1] - 0.04 * k, b[2] + pos[2])
    camera.position.set(t.x - 0.1 * k, t.y + 0.12 * k, t.z - 1.25 * k)
    camera.lookAt(t)
    if (controls) {
      controls.target.copy(t)
      controls.update()
    }
  }, [fit, pos, k, camera, controls])
  return null
}

function JirafaModel({
  cfg,
  jirafa,
  paper,
  flaps,
  wire,
  look,
  tileLook,
  aimMouth,
  me,
  stage,
  live,
  heights,
}: BodyProps & { jirafa: Jirafa; aimMouth: boolean; me: Stage; stage: Stage; live: Live; heights: [number, number, number] }) {
  const eye = useMemo(() => eyeStyle(jirafa.eyeScale, hex(coatColor(jirafa.coat, 'face'))), [jirafa])
  const rig = useMemo(() => {
    const skin = jirafaSkin(jirafa, paper, look, tileLook)
    const pivots = jirafa.pivots
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = pivots[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : pivots[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(jirafa.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(jirafa.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    const wireMaterial = wire ? new THREE.MeshBasicMaterial({ color: '#2c2440', wireframe: true, transparent: true, opacity: 0.35 }) : null
    if (wireMaterial) {
      const wm = new THREE.SkinnedMesh(jirafa.body, wireMaterial)
      wm.bind(skeleton, body.bindMatrix)
      wm.frustumCulled = false
      shells.push(wm)
    }
    // things riding on a bone are placed in rest-pose coordinates under an offset group
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const pv = pivots[i]!
      g.position.set(-pv[0], -pv[1], -pv[2])
      bone.add(g)
      return g
    })
    // every bone's flaps and the tassel in one mesh per look, each riding its bone
    const tassel: FlapLook = { ...TASSEL_LOOK, length: TASSEL_LOOK.length * jirafa.size }
    const flapMeshes = flaps
      ? riggedFlaps(
          bones.flatMap((_, i) =>
            (
              [
                [jirafa.flaps[i]!, OUTLINE.look],
                [jirafa.cards[i]!, tassel],
              ] as const
            ).map(([list, look]) => ({ flaps: list, look, parent: attach[i]! })),
          ),
        )
      : []
    const group = new THREE.Group()
    group.add(body, ...shells, ...flapMeshes)
    const dispose = () => {
      skin.dispose()
      wireMaterial?.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, headAttach: attach[HEAD_BONE]!, dispose }
  }, [jirafa, paper, flaps, wire, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => jirafa.body.dispose(), [jirafa])

  // the camera in the jirafa's rest space, so the eyes can look at it
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.jirafa.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.jirafa.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // An eye turned well away from the camera is behind the head's curve: hidden, every frame, against the live camera
  // (its lid with it, on the eye's own test: the lid is inside the eye's group).
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const eyeWorld = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    jirafa.eyes.forEach((e, i) => {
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

  const branch = useMemo(() => acaciaBranch(jirafa.fit.eat, jirafa.size), [jirafa])
  useEffect(() => () => branch.dispose(), [branch])
  const pool = useMemo(() => puddle(jirafa.fit.drink.puddle, jirafa.size), [jirafa])
  useEffect(() => () => pool.dispose(), [pool])

  const outer = useRef<THREE.Group>(null)
  const shadow = useRef<THREE.Mesh>(null)
  const index = STAGES.indexOf(me)
  useFrame((state) => {
    const g = outer.current
    if (!g) return
    const { clip, time, still } = live
    // the stage picked shows; in the grow clip, the one whose turn it is, popping in from the one before
    let scale: [number, number] = [1, 1]
    if (clip === 'grow') {
      const now = growAt(time)
      g.visible = now.stage === me
      if (g.visible) {
        const from = now.index === 0 ? 0.8 : heights[now.index - 1]! / heights[now.index]!
        scale = popScale(now.since, from)
        const next = GROW.at[index + 1] ?? GROW.period
        if (index < 2) {
          const [cs, cu] = crouchScale(next - (now.since + GROW.at[index]!))
          scale = [scale[0] * cs, scale[1] * cu]
        }
      }
    } else g.visible = me === stage
    if (!g.visible) return
    g.scale.set(scale[0], scale[1], scale[0])
    const pose = still ? { ...FROZEN, headYaw: cfg.headYaw } : clipPose(clip, time, cfg.headYaw, live.amount, jirafa.fit)
    applyPose(rig.bones, pose, jirafa)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // blinking in every clip (and at ?at=); the frozen standing pose keeps them open
    updateLids(still ? 0 : blinkAt(time))
    branch.group.visible = clip === 'eat' && !still
    if (branch.group.visible) {
      const tug = eatPhase(time).tug
      branch.group.rotation.set(0.04 * tug * Math.sin(time * 40), 0, 0.02 * tug)
    }
    pool.group.visible = clip === 'drink' && !still && drinkPhase(time) > 0.02
    if (shadow.current) shadow.current.scale.setScalar(1 + pose.bob * 2)
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group ref={outer} position={cfg.jirafa.pos} rotation-y={cfg.jirafa.yaw} visible={me === stage}>
      <primitive object={rig.group} />
      <primitive object={branch.group} />
      <primitive object={pool.group} />
      {aimMouth && <AimAtMouth fit={jirafa.fit} pos={cfg.jirafa.pos} k={restHead(jirafa.stage).k} />}
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs) would
          otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          jirafa.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[-0.02 * jirafa.size, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[2.1 * jirafa.size, 0.9 * jirafa.size]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

/** the confetti: small paper cards in the coat's colours bursting from the old stage's middle at each pop of the grow
 * clip, falling and settling on the ground, gone after `life` s */
const CONFETTI = { n: 80, life: 1.8, w: 0.06, h: 0.045, gravity: 4.2 }
const CONFETTI_REGIONS = ['patch1', 'patch2', 'band1', 'band2', 'band3', 'earIn'] as const

function Confetti({ live, coat, pos, heights }: { live: Live; coat: JirafaCoat; pos: V3; heights: [number, number, number] }) {
  const mesh = useMemo(() => {
    const geo = new THREE.PlaneGeometry(CONFETTI.w, CONFETTI.h)
    const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9 })
    const m = new THREE.InstancedMesh(geo, mat, CONFETTI.n)
    m.frustumCulled = false
    m.visible = false
    return m
  }, [])
  useEffect(() => {
    const c = new THREE.Color()
    for (let i = 0; i < CONFETTI.n; i++) {
      const rgb = coatColor(coat, CONFETTI_REGIONS[i % CONFETTI_REGIONS.length]!)
      mesh.setColorAt(i, c.setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, THREE.SRGBColorSpace))
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [mesh, coat])
  useEffect(
    () => () => {
      mesh.geometry.dispose()
      ;(mesh.material as THREE.Material).dispose()
    },
    [mesh],
  )
  // each card's launch: direction (mostly up and out), speed, spin axis and rate
  const cards = useMemo(() => {
    const rand = seeded(83)
    return Array.from({ length: CONFETTI.n }, () => {
      const a = rand() * Math.PI * 2
      const up = 0.5 + rand() * 0.5
      const out = Math.sqrt(1 - up * up)
      return {
        dir: new THREE.Vector3(Math.cos(a) * out * 1.6, up, Math.sin(a) * out),
        speed: 1.4 + rand() * 1.4,
        axis: new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(),
        spin: 6 + rand() * 10,
      }
    })
  }, [])
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(1, 1, 1) }), [])
  useFrame(() => {
    const now = growAt(live.time)
    mesh.visible = live.clip === 'grow' && now.index > 0 && now.since < CONFETTI.life
    if (!mesh.visible) return
    const x = now.since
    const h = heights[now.index - 1]!
    cards.forEach((c, i) => {
      tmp.p.set(pos[0], pos[1] + 0.5 * h, pos[2]).addScaledVector(c.dir, c.speed * x * Math.sqrt(h / 2))
      tmp.p.y = Math.max(0.01, tmp.p.y - 0.5 * CONFETTI.gravity * x * x)
      // flat on the ground once landed
      const landed = tmp.p.y <= 0.011
      tmp.q.setFromAxisAngle(landed ? new THREE.Vector3(1, 0, 0) : c.axis, landed ? -Math.PI / 2 : c.spin * x)
      tmp.s.setScalar(1 - Math.max(0, (x - CONFETTI.life * 0.75) / (CONFETTI.life * 0.25)))
      mesh.setMatrixAt(i, tmp.m.compose(tmp.p, tmp.q, tmp.s))
    })
    mesh.instanceMatrix.needsUpdate = true
  })
  return <primitive object={mesh} />
}

/** A soft round shadow on the ground under the fox. */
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
const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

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

export function JirafaStage({
  view,
  coat,
  onCoat,
  stage,
  onStage,
  freeze,
  paper,
  flaps,
  mesh = 'simple',
  wire = false,
  knobs,
  clip,
  at,
  cam,
  target,
}: {
  view: JirafaView
  coat: JirafaCoat
  /** a coat picked in the panel's Variant menu (the route puts it in ?variant=) */
  onCoat: (c: JirafaCoat) => void
  stage: Stage
  /** a stage picked in the panel (the route puts it in ?stage=) */
  onStage: (st: Stage) => void
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: JirafaMesh
  wire?: boolean
  knobs?: string
  /** the animation to start with (walk | idle | eat | drink | grow) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the standing pose */
  at?: number
  /** the view's camera and its target, overridden ("x,y,z") */
  cam?: string
  target?: string
}) {
  // the grow clip ends on the adulta: framed for it
  const framed = clip === 'grow' ? 'adulta' : stage
  const cfg = useMemo(() => {
    const v = (str: string | undefined) => {
      const n = str?.split(',').map(Number)
      return n?.length === 3 && n.every(Number.isFinite) ? (n as V3) : null
    }
    const base = viewFor(view, framed)
    return { ...base, cam: v(cam) ?? base.cam, target: v(target) ?? base.target }
  }, [view, framed, cam, target])
  const variants = useMemo<AnimVariants[]>(
    () => [
      { options: JIRAFA_COATS, value: coat, onChange: (k) => onCoat(k as JirafaCoat) },
      { label: 'Stage', options: JIRAFA_STAGES, value: stage, onChange: (k) => onStage(k as Stage) },
    ],
    [coat, onCoat, stage, onStage],
  )
  const { controls: anim, panel } = useAnimControls(JIRAFA_ANIM, { hidden: freeze, clip, variants })
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  const foxCfg = useMemo(() => {
    const p = cfg.fox ?? [0, 0, 0]
    const c: [number, number, number] = [cfg.cam[0] - p[0], cfg.cam[1] - p[1], cfg.cam[2] - p[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam: c }, paper, knobs)
  }, [cfg, paper, knobs])
  const showFlaps = flaps ?? (paper !== 'strips' || look.flaps)
  // the mouth close-up aims itself at the branch once the model is in (unless a camera was given)
  const aimMouth = view === 'mouth' && !cam
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      {/* (no coat or stage in the key: picking one swaps the model inside the running canvas) */}
      <Canvas key={`${view}-${paper}-${knobs}-${cam}-${target}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 80 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#eadfcf', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <JirafaBody cfg={cfg} coat={coat} stage={stage} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} wire={wire} look={look} tileLook={tileLook} anim={anim} aimMouth={aimMouth} />
        {cfg.fox && (
          <group position={cfg.fox}>
            <Fox view="threequarter" cfg={foxCfg} outline={FOX_OUTLINE} paper={paper} flaps={showFlaps} />
            <FoxShadow />
          </group>
        )}
        <OrbitControls makeDefault target={cfg.target} enableDamping />
        {!aimMouth && <Framing cam={cfg.cam} target={cfg.target} />}
        <SceneStats controls={anim} />
      </Canvas>
      {panel}
    </div>
  )
}
