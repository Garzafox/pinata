// PROTOTYPE — el camello on a plain stage (?view=side|threequarter|front|withfox, plus the close-ups face and mouth,
// ?clip=walk|idle|eat|kneel, ?freeze=1, ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and
// ?target=x,y,z: any camera), with the animation panel. ?stage=adulto|cria is the age and ?variant=A|B|C the colours,
// each pairing baked on its own (see ./camello.ts); both are also picked in the panel (Stage, Variant) and swap the
// model in the running canvas. Each view is framed for the stage's size. Same paper, lights and eye as the
// fox, the llama and the jirafa so they read as one world; `withfox` stands it next to the fox, at the same depth.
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
  CAMELLO_AMOUNT,
  CAMELLO_OUTLINE,
  type Camello,
  type CamelloAge,
  type CamelloAmount,
  type CamelloPose,
  type CamelloVariant,
  type ClipFit,
  FROZEN,
  HEAD_BONE,
  MESH_SIMPLIFY,
  MOUTH_INK,
  REGIONS,
  TAIL_BONES,
  applyPose,
  blinkAt,
  camelloPaper,
  colorOf,
  eatPhase,
  eatPose,
  frameOf,
  idlePose,
  kneelPose,
  walkPose,
} from './camello'
import s from './Camello.module.css'

export const CAMELLO_VIEWS = ['side', 'threequarter', 'front', 'withfox', 'face', 'facefront', 'mouth'] as const
export type CamelloView = (typeof CAMELLO_VIEWS)[number]

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the camello stands (world) and its heading (rad about y; 0 = muzzle toward +x) */
  camello: { pos: V3; yaw: number }
  fox: V3 | null
  /** the frozen pose's head turn for this camera */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the pads' soles and the toenails (the mouth and nostrils are ink: see MOUTH_INK) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))
const hex = (c: Rgb) => `#${c.map((v) => Math.round(Math.min(255, v)).toString(16).padStart(2, '0')).join('')}`

/**
 * Dark cartoon eyes with one slim dark rim, looking ahead; a heavy level upper lid in the coat's colour over the top
 * quarter (sleepy, aloof, never sloping toward the nose), which comes down to blink.
 */
const eyeStyle = (scale: number, lid: string): EyeStyle => ({
  scale,
  mound: false,
  iris: 0.78,
  pupil: 0.56,
  lid: { color: lid, cover: 0.25, depth: 1 },
  rim: 'pink',
  gaze: 'forward',
  rimColors: ['#2e1c14', '#f4e6d0'],
  rimTube: 0.0028,
  rimRadius: 0.056,
  innerTube: 0,
  irisColor: '#2a160c',
  slide: 0.35,
  converge: 0.1,
  detail: 0.5,
  front: true,
})
/** the upper lid's turn over the eye (rad): at rest and shut */
const LID_TURN = { open: 0, shut: 1.2 }

/** the silhouette flaps (a bake argument) */
const OUTLINE = CAMELLO_OUTLINE
/** the paper cards' looks, by the bone they ride: the tail's tuft and fringe (long flat crepe ribbons), the blanket's
 * corner tassels (on the root: thin strips), the halter's pompom tassels (on the head: thin strips) */
const TUFT_LOOK: FlapLook = { width: 0.024, length: 0.17, curl: 0.2, silhouette: null }
const TASSEL_LOOK: FlapLook = { width: 0.02, length: 0.09, curl: 0.2, silhouette: null }
const POMPOM_LOOK: FlapLook = { width: 0.012, length: 0.075, curl: 0.4, silhouette: null }
const cardLook = (bone: number) => (TAIL_BONES.includes(bone) ? TUFT_LOOK : bone === HEAD_BONE ? POMPOM_LOOK : TASSEL_LOOK)

/** an eye shows while its facing · the direction to the camera is above this: set high on the head's sides, the eyes
 * still show over the brow from three-quarter views, so the threshold sits below zero */
const EYE_HIDE = -0.12

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }
const SKY = '#dcebf6'

/** the adulto's views (its height about 2.0); the cría is framed by its height (see viewFor) */
const VIEWS: Record<CamelloView, ViewConfig> = {
  side: { bg: SKY, cam: [0.4, 1.12, 7.0], target: [0.4, 1.05, 0], fov: 30, camello: AT_ORIGIN, fox: null, headYaw: -0.12 },
  threequarter: { bg: '#e1efd9', cam: [4.7, 2.45, -4.7], target: [0.25, 1.0, 0], fov: 30, camello: AT_ORIGIN, fox: null, headYaw: -0.15 },
  front: { bg: '#e6e2f4', cam: [7.6, 1.45, 0], target: [0, 1.05, 0], fov: 26, camello: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#8ec9f0',
    // near the fox's eye level, so their heights compare honestly
    cam: [-0.55, 1.5, -10.2],
    target: [-0.65, 1.1, 0],
    fov: 33,
    camello: { pos: [1.05, 0, 0], yaw: 0 },
    // behind the camello's hindquarters, at the same depth, both facing the same way
    fox: [-2.45, 0, 0],
    headYaw: -0.2,
  },
  face: { bg: SKY, cam: [0, 0, 0], target: [0, 0, 0], fov: 30, camello: AT_ORIGIN, fox: null, headYaw: -0.1 },
  facefront: { bg: SKY, cam: [0, 0, 0], target: [0, 0, 0], fov: 30, camello: AT_ORIGIN, fox: null, headYaw: 0 },
  mouth: { bg: SKY, cam: [0, 0, 0], target: [0, 0, 0], fov: 30, camello: AT_ORIGIN, fox: null, headYaw: 0 },
}

function viewFor(view: CamelloView, stage: CamelloAge): ViewConfig {
  const base = VIEWS[view]
  const F = frameOf(stage)
  // (the views were framed for a camello 2.02 tall)
  const k = F.h / 2.02
  const h = F.head
  const hk = F.k / 0.9
  if (view === 'face') return { ...base, cam: [h[0] + 1.05 * hk, h[1] + 0.12 * hk, -0.95 * hk], target: [h[0] + 0.12 * hk, h[1] - 0.05 * hk, 0] }
  if (view === 'facefront') return { ...base, cam: [h[0] + 1.6 * hk, h[1] + 0.05 * hk, 0], target: [h[0] + 0.2 * hk, h[1] - 0.04 * hk, 0] }
  if (view === 'mouth') return base
  if (view === 'withfox') {
    // the fox moves up behind a smaller camello's hindquarters (the adulto's gap kept), the pair framed between them
    const shift = F.tail - frameOf('adulto').tail
    const f = 0.45 + (0.55 * F.h) / frameOf('adulto').h
    const target: V3 = [base.target[0] + 0.5 * shift, base.target[1] * f, 0]
    const fox: V3 = [base.fox![0] + shift, 0, 0]
    return { ...base, target, cam: [target[0] + (base.cam[0] - base.target[0]) * f, base.cam[1] * f, base.cam[2] * f], fox }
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

function camelloSkin(camello: Camello, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  const colors = camelloPaper(camello.variant)
  if (paper === 'strips') {
    const keepOff = camello.eyes.map((e) => ({ p: e.p, r: 0.085 * camello.eyeScale }))
    const p = stripPaper(camello.tiles, strips, colors, { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(camello.tiles, tiles, colors, { bare: BARE, ink: MOUTH_INK, shade: true, bias: true, line: true })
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

/** the colours and the ages (the panel's Variant and Stage menus) */
const VARIANTS_MENU: { key: CamelloVariant; label: string }[] = [
  { key: 'A', label: 'A Caramelo' },
  { key: 'B', label: 'B Mantequilla' },
  { key: 'C', label: 'C Fiesta' },
]
const STAGES_MENU: { key: CamelloAge; label: string }[] = [
  { key: 'adulto', label: 'Adulto' },
  { key: 'cria', label: 'Cría' },
]

/** The animation panel: which clip, and how much of each motion. */
const CAMELLO_ANIM: AnimSpec = {
  pinata: 'camello',
  clips: [
    { key: 'walk', label: 'Walk (pace)' },
    { key: 'idle', label: 'Idle (chewing the cud)' },
    { key: 'eat', label: 'Eat (browse)' },
    { key: 'kneel', label: 'Kneel (cush)' },
  ],
  duration: 12,
  channels: [
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'neck', label: 'Neck', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'ears', label: 'Ears', value: 1 },
    { key: 'tail', label: 'Tail', value: 1 },
    { key: 'bob', label: 'Body bob', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5, only: ['walk', 'idle'] },
  ],
}

type ClipKey = 'walk' | 'idle' | 'eat' | 'kneel'
const clipPose = (clip: ClipKey, t: number, headYaw: number, a: CamelloAmount, fit: ClipFit): CamelloPose =>
  clip === 'walk' ? walkPose(t, headYaw, a, fit.size) : clip === 'idle' ? idlePose(t, headYaw, a, fit.size) : clip === 'eat' ? eatPose(t, headYaw, a, fit) : kneelPose(t, headYaw, a, fit)
const clipOf = (key: string): ClipKey => (key === 'idle' || key === 'eat' || key === 'kneel' ? key : 'walk')

/**
 * The eat clip's thorny twig (camello space): a brown twig reaching in from the front and above to the mouth, forking
 * into sprigs whose ends carry small paper leaf tiles (bunched round the mouth's reach) and pale thorns along the twigs.
 * Shown only while eating; it shivers as the camello tugs. Its reach and thickness × the stage's size.
 */
function thornyTwig(eat: ClipFit['eat'], size: number) {
  const b = new THREE.Vector3(...eat.twig)
  const fwd = new THREE.Vector3(...eat.toward)
  const up = new THREE.Vector3(0, 1, 0)
  const side = new THREE.Vector3(0, 0, 1)
  const main = new THREE.CatmullRomCurve3([
    b.clone().addScaledVector(fwd, 0.85 * size).addScaledVector(up, 0.5 * size),
    b.clone().addScaledVector(fwd, 0.42 * size).addScaledVector(up, 0.2 * size),
    b.clone().addScaledVector(fwd, 0.12 * size).addScaledVector(up, 0.04 * size),
    b.clone().addScaledVector(fwd, -0.02 * size),
  ])
  const sprigs = [
    [0.55, 0.16, 1],
    [0.35, -0.12, -1],
    [0.2, 0.14, -1],
  ].map(([t, lift, z]) => {
    const from = main.getPoint(1 - t!)
    const to = from.clone().addScaledVector(fwd, -0.13 * size).addScaledVector(up, lift! * size).addScaledVector(side, 0.11 * z! * size)
    return new THREE.LineCurve3(from, to)
  })
  const geos = [new THREE.TubeGeometry(main, 24, 0.014 * Math.sqrt(size), 6), ...sprigs.map((c) => new THREE.TubeGeometry(c, 4, 0.008 * Math.sqrt(size), 5))]
  const bark = new THREE.MeshStandardMaterial({ color: '#7a5232', roughness: 0.95 })
  const twigs = geos.map((g) => new THREE.Mesh(g, bark))
  const rand = seeded(61)
  const greens: Rgb[] = [
    [0x5c, 0xae, 0x3c],
    [0x3e, 0x92, 0x38],
    [0x86, 0xc4, 0x4a],
  ]
  const leaves: Flap[] = []
  // (none right at the mouth: a bunch there hid the open lips)
  const ends = [main.getPoint(0.72), ...sprigs.map((c) => c.getPoint(1)), ...sprigs.map((c) => c.getPoint(0.6))]
  ends.forEach((e, ei) => {
    for (let i = 0; i < 16; i++) {
      const d = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize()
      const p = e.clone().addScaledVector(d, (0.02 + rand() * 0.06) * size)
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
  const thorns = new THREE.InstancedMesh(thornGeo, thornMat, 14)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  for (let i = 0; i < 14; i++) {
    const t = 0.08 + 0.06 * Math.floor(i / 2)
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

export type CamelloMesh = 'simple' | 'full'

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

/** the last value that wasn't null (a new stage or variant keeps the old model on show while it loads) */
function useKept<T>(v: T | null): T | null {
  const kept = useRef(v)
  if (v) kept.current = v
  return v ?? kept.current
}

function CamelloBody({ mesh, stage, variant, aimMouth, ...props }: BodyProps & { mesh: CamelloMesh; stage: CamelloAge; variant: CamelloVariant; aimMouth: boolean }) {
  const camello = useKept(useBaked('camello', stage, variant, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY))
  return camello ? <CamelloModel {...props} camello={camello} aimMouth={aimMouth} /> : null
}

/** Points the camera at the eat clip's twig once the model (and its fit) is in: the mouth close-up, from the right
 * side and a little in front, so the open mouth reads. */
function AimAtMouth({ fit, pos, k }: { fit: ClipFit; pos: V3; k: number }) {
  const camera = useThree((st) => st.camera)
  const controls = useThree((st) => st.controls) as unknown as { target: THREE.Vector3; update: () => void } | null
  useEffect(() => {
    const b = fit.eat.twig
    const t = new THREE.Vector3(b[0] + pos[0] - 0.12 * k, b[1] + pos[1] - 0.02 * k, b[2] + pos[2])
    camera.position.set(t.x - 0.2 * k, t.y + 0.1 * k, t.z - 0.95 * k)
    camera.lookAt(t)
    if (controls) {
      controls.target.copy(t)
      controls.update()
    }
  }, [fit, pos, k, camera, controls])
  return null
}

function CamelloModel({ cfg, freeze, at, camello, paper, flaps, wire, look, tileLook, anim, aimMouth }: BodyProps & { camello: Camello; aimMouth: boolean }) {
  const eye = useMemo(() => eyeStyle(camello.eyeScale, hex(colorOf(camello.variant, 'coat'))), [camello])
  const rig = useMemo(() => {
    const skin = camelloSkin(camello, paper, look, tileLook)
    const pivots = camello.pivots
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = pivots[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : pivots[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(camello.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(camello.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    const wireMaterial = wire ? new THREE.MeshBasicMaterial({ color: '#2c2440', wireframe: true, transparent: true, opacity: 0.35 }) : null
    if (wireMaterial) {
      const wm = new THREE.SkinnedMesh(camello.body, wireMaterial)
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
    // every bone's flaps and cards in one mesh per look, each riding its bone (the cards' length × the stage's size)
    const sized = (lk: FlapLook): FlapLook => ({ ...lk, length: lk.length * camello.size, width: lk.width * Math.sqrt(camello.size) })
    const flapMeshes = flaps
      ? riggedFlaps(
          bones.flatMap((_, i) =>
            (
              [
                [camello.flaps[i]!, OUTLINE.look],
                [camello.cards[i]!, sized(cardLook(i))],
              ] as const
            ).map(([list, lk]) => ({ flaps: list, look: lk, parent: attach[i]! })),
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
  }, [camello, paper, flaps, wire, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => camello.body.dispose(), [camello])

  // the camera in the camello's rest space, so the eyes can look at it
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.camello.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.camello.yaw),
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
    camello.eyes.forEach((e, i) => {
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

  const twig = useMemo(() => thornyTwig(camello.fit.eat, camello.size), [camello])
  useEffect(() => () => twig.dispose(), [twig])

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount: CamelloAmount = { ...CAMELLO_AMOUNT, legs: v.legs ?? 1, neck: v.neck ?? 1, head: v.head ?? 1, ears: v.ears ?? 1, tail: v.tail ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = clipOf(anim.clip)
    const still = freeze && at === undefined
    const time = freeze ? (at ?? 0) : anim.time
    const pose = still ? { ...FROZEN, headYaw: cfg.headYaw } : clipPose(clip, time, cfg.headYaw, amount, camello.fit)
    applyPose(rig.bones, pose, camello)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // blinking in every clip (slow and sleepy while chewing the cud); the frozen standing pose keeps them open
    updateLids(still ? 0 : blinkAt(time, clip === 'idle' || clip === 'kneel'))
    twig.group.visible = clip === 'eat' && !still
    if (twig.group.visible) {
      const tug = eatPhase(time).tug
      twig.group.rotation.set(0.04 * tug * Math.sin(time * 40), 0, 0.02 * tug)
    }
    if (shadow.current) shadow.current.scale.setScalar(1 + Math.max(-0.4, pose.bob) * 0.4)
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.camello.pos} rotation-y={cfg.camello.yaw}>
      <primitive object={rig.group} />
      <primitive object={twig.group} />
      {aimMouth && <AimAtMouth fit={camello.fit} pos={cfg.camello.pos} k={camello.headK / 0.9} />}
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs, a new
          variant) would otherwise leave the eyes on the old, detached head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          camello.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[0, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[2.3 * camello.size, 1.0 * camello.size]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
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

export function CamelloStage({
  view,
  stage,
  variant,
  onStage,
  onVariant,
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
  view: CamelloView
  stage: CamelloAge
  variant: CamelloVariant
  /** a stage or variant picked in the panel (the route puts it in ?stage= / ?variant=) */
  onStage: (st: CamelloAge) => void
  onVariant: (v: CamelloVariant) => void
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: CamelloMesh
  wire?: boolean
  knobs?: string
  /** the animation to start with (walk | idle | eat | kneel) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the standing pose */
  at?: number
  /** the view's camera and its target, overridden ("x,y,z") */
  cam?: string
  target?: string
}) {
  const cfg = useMemo(() => {
    const v = (str: string | undefined) => {
      const n = str?.split(',').map(Number)
      return n?.length === 3 && n.every(Number.isFinite) ? (n as V3) : null
    }
    const base = viewFor(view, stage)
    return { ...base, cam: v(cam) ?? base.cam, target: v(target) ?? base.target }
  }, [view, stage, cam, target])
  const variants = useMemo<AnimVariants[]>(
    () => [
      { options: VARIANTS_MENU, value: variant, onChange: (k) => onVariant(k as CamelloVariant) },
      { label: 'Stage', options: STAGES_MENU, value: stage, onChange: (k) => onStage(k as CamelloAge) },
    ],
    [variant, onVariant, stage, onStage],
  )
  const { controls: anim, panel } = useAnimControls(CAMELLO_ANIM, { hidden: freeze, clip, variants })
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  const foxCfg = useMemo(() => {
    const p = cfg.fox ?? [0, 0, 0]
    const c: [number, number, number] = [cfg.cam[0] - p[0], cfg.cam[1] - p[1], cfg.cam[2] - p[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam: c }, paper, knobs)
  }, [cfg, paper, knobs])
  const showFlaps = flaps ?? (paper !== 'strips' || look.flaps)
  const aimMouth = view === 'mouth' && !cam
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      {/* (no stage or variant in the key: picking one swaps the model inside the running canvas) */}
      <Canvas key={`${view}-${paper}-${knobs}-${cam}-${target}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 80 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#eadfcf', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <CamelloBody cfg={cfg} stage={stage} variant={variant} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} wire={wire} look={look} tileLook={tileLook} anim={anim} aimMouth={aimMouth} />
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
