// PROTOTYPE — el caracol on a plain stage (?variant=A|B|C the shape, ?palette=A|B|C its colours, both also in the
// panel's Shape and Colours menus; ?view=side|threequarter|front|withfox|face, ?clip=glide|idle|eat|hide, ?freeze=1,
// ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and ?target=x,y,z: any camera), with the animation panel.
// Same paper, lights and eye as the fox and the burro so they read as one world; `withfox` sets it beside the fox.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts);
// ?flaps=1|0 turns the silhouette flaps on or off (default: on, except with strips). ?mesh=simple (default) | full.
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
import { FOX_OUTLINE } from '../burro/BurroStage'
import {
  BONE_PARENT,
  BONES,
  type Caracol,
  EAT,
  FROZEN,
  HEAD_BONE,
  MESH_SIMPLIFY,
  MOUTH_INK,
  NIBBLES,
  PALETTES,
  SHAPES,
  UPPER,
  type Variant,
  applyPose,
  caracolPaper,
  eatPose,
  glidePose,
  hidePose,
  idlePose,
  sutureInk,
} from './caracol'
import s from './Caracol.module.css'

export type CaracolView = 'side' | 'threequarter' | 'front' | 'withfox' | 'face' | 'mouth'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the snail glides (world) and its heading (rad about y; 0 = head toward +x) */
  at: { pos: V3; yaw: number }
  fox: V3 | null
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }

/** The eyes: for the real snail and the tree snail, small dark beads at the stalks' tips (a dark ball, a near-black
 * iris, a glint), one slim rim in the stalk's colour; the toy's are big cartoon eyes (white, a big brown iris). */
const eyeStyle = (variant: Variant, palette: Variant): EyeStyle => {
  const rim = PALETTES[palette].rim
  const scale = SHAPES[variant].eye
  if (variant === 'B')
    return {
      scale,
      mound: false,
      iris: 0.66,
      rim: 'pink',
      gaze: 'forward',
      rimColors: [rim, '#f59cc8'],
      rimTube: 0.0045,
      rimRadius: 0.06,
      innerTube: 0,
      irisColor: '#3a2014',
      pupil: 0.52,
      slide: 0.4,
      detail: 0.5,
      front: true,
      merge: true,
    }
  return {
    scale,
    mound: false,
    iris: 0.8,
    rim: 'pink',
    gaze: 'forward',
    rimColors: [rim, '#f59cc8'],
    rimTube: 0.006,
    rimRadius: 0.06,
    innerTube: 0,
    irisColor: '#1a120e',
    ball: '#2a221c',
    pupil: 0.5,
    slide: 0,
    detail: 0.5,
    front: true,
    merge: true,
  }
}
/** an eye shows while its facing · the direction to the camera is above this (on a stalk's tip it shows from
 * nearly everywhere but straight behind) */
const EYE_HIDE = -0.45

/** Square, tile-sized paper flaps at the silhouette only — sparse (see FLAP_KEEP_* in ./caracol.ts). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** a pale garden green: the white shell and pale skins need a tinted background */
const BG = '#e2ecdc'
const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }

function viewsFor(variant: Variant): Record<CaracolView, ViewConfig> {
  const h = SHAPES[variant].head.c
  const ft: V3 = [h[0] - 0.04, h[1] + 0.1, 0]
  const dir = new THREE.Vector3(0.78, 0.3, 0.55).normalize().multiplyScalar(variant === 'B' ? 1.7 : 1.5)
  // the mouth from low at the front-left, close (the eat clip's open mouth)
  const hr = SHAPES[variant].head.r
  const mt: V3 = [h[0] + hr[0] * 0.95, Math.max(0.05, h[1] - hr[1] * 0.75), 0]
  const md = variant === 'B' ? 1.25 : 1
  return {
    mouth: { bg: BG, cam: [mt[0] + 0.5 * md, mt[1] + 0.1 * md, mt[2] + 0.42 * md], target: mt, fov: 30, at: AT_ORIGIN, fox: null, headYaw: 0 },
    side: { bg: BG, cam: [0, 0.55, 5.0], target: [-0.08, 0.36, 0], fov: 30, at: AT_ORIGIN, fox: null, headYaw: 0 },
    threequarter: { bg: BG, cam: [3.0, 1.75, 3.5], target: [0.0, 0.32, 0], fov: 30, at: AT_ORIGIN, fox: null, headYaw: 0 },
    front: { bg: BG, cam: [4.6, 0.8, 0.0], target: [0, 0.36, 0], fov: 30, at: AT_ORIGIN, fox: null, headYaw: 0 },
    face: { bg: BG, cam: [ft[0] + dir.x, ft[1] + dir.y, ft[2] + dir.z], target: ft, fov: 30, at: AT_ORIGIN, fox: null, headYaw: 0 },
    withfox: {
      bg: '#bfe0f0',
      cam: [0.0, 2.2, 8.4],
      target: [0.0, 0.7, 0],
      fov: 34,
      at: { pos: [1.55, 0, 0.3], yaw: 0 },
      fox: [-1.7, 0, 0],
      headYaw: 0,
    },
  }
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

/**
 * The deepest band of MOUTH_INK (the back of the open mouth) drawn flat, after the lights (the burro's): when the lower
 * lip drops, the skin there stretches into sheets, and any shading on them reads as a shape in the mouth.
 */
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

/** The paper: the body's and the shell's (each its own region grid), tiles or strips. */
function snailSkin(model: Caracol, palette: Variant, paper: PaperMode, strips: StripLook, tiles: TileLook, eye: EyeStyle) {
  if (paper === 'strips') {
    const keepOff = model.eyes.map((e) => ({ p: e.p, r: 0.085 * eye.scale }))
    const b = stripPaper(model.tiles, strips, caracolPaper(palette), { keepOff })
    const sh = stripPaper(model.shellTiles, strips, caracolPaper(palette), {})
    return {
      body: b.base as THREE.Material,
      shell: sh.base as THREE.Material,
      shells: [...b.shells, ...sh.shells] as THREE.Material[],
      shellShells: sh.shells as THREE.Material[],
      dispose: () => (b.dispose(), sh.dispose()),
    }
  }
  const body = tileMaterial(model.tiles, tiles, caracolPaper(palette), { ink: MOUTH_INK, line: true })
  flatMouth(body.material)
  const shell = tileMaterial(model.shellTiles, tiles, caracolPaper(palette), { ink: sutureInk(palette) })
  return {
    body: body.material as THREE.Material,
    shell: shell.material as THREE.Material,
    shells: [] as THREE.Material[],
    shellShells: [] as THREE.Material[],
    dispose: () => {
      for (const m of [body.material, shell.material]) m.dispose()
      for (const t of [body.texture, shell.texture]) t.dispose()
    },
  }
}

// ── the leaf ────────────────────────────────────────────────────────────────
/** the leaf: its length (across the snail's path, z), width (along it, x) and how high its near edge curls up; the
 * bites taken out of its near edge, one more after each nibble */
const LEAF = { length: 0.56, width: 0.3, rings: 9, around: 72 }
const BITES = [0, 0.03, 0.045, 0.058, 0.07]
const LEAF_COLORS = ['#2f9a46', '#46b450', '#74c85a']

/**
 * A paper leaf lying on the ground with its near edge (u = 0, toward the snail) curled up to `lift`, a bite of radius
 * `bite` out of that edge's middle. A fan of rings from its centre to its outline, so the curl bends smoothly; darker
 * toward the middle (the midrib) like the grass's paper.
 */
function leafGeometry(lift: number, bite: number) {
  const pos: number[] = []
  const col: number[] = []
  const c = new THREE.Color()
  const cu = LEAF.width / 2
  // the outline: a pointed oval (u along the snail's path, z across), bitten at (0, 0)
  const outline: [number, number][] = []
  for (let i = 0; i < LEAF.around; i++) {
    const t = (i / LEAF.around) * Math.PI * 2
    let u = cu - cu * Math.cos(t)
    let z = (LEAF.length / 2) * Math.sin(t) * (1 - 0.18 * Math.cos(t) ** 2)
    const d = Math.hypot(u, z)
    if (bite > 0 && d < bite) {
      const k = bite / (d || 1e-6)
      u = Math.max(u * k, u)
      z *= k
      if (d < 1e-6) u = bite
    }
    outline.push([u, z])
  }
  const curl = (u: number) => 0.004 + lift * (1 - Math.min(1, u / (LEAF.width * 0.42))) ** 2
  const at = (ring: number, i: number): [number, number, number] => {
    const k = ring / LEAF.rings
    const [ou, oz] = outline[i % LEAF.around]!
    const u = cu + (ou - cu) * k
    const z = oz * k
    return [u, curl(u), z]
  }
  for (let r = 0; r < LEAF.rings; r++)
    for (let i = 0; i < LEAF.around; i++) {
      const a = at(r, i)
      const b = at(r + 1, i)
      const d = at(r + 1, i + 1)
      const e = at(r, i + 1)
      const tris = r === 0 ? [a, b, d] : [a, b, d, a, d, e]
      c.set(LEAF_COLORS[Math.min(2, Math.floor(((r + 0.5) / LEAF.rings) * 3))]!)
      for (const v of tris) {
        pos.push(...v)
        col.push(c.r, c.g, c.b)
      }
    }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  geo.computeVertexNormals()
  return geo
}

/** The animation panel: which clip, and how much of each motion (see glidePose / idlePose / eatPose / hidePose). */
const CARACOL_ANIM: AnimSpec = {
  pinata: 'caracol',
  clips: [
    { key: 'glide', label: 'Glide' },
    { key: 'idle', label: 'Idle (feeling about)' },
    { key: 'eat', label: 'Eat (a paper leaf)' },
    { key: 'hide', label: 'Hide in the shell' },
  ],
  duration: 6.4,
  channels: [
    { key: 'waves', label: 'Sole waves', value: 1, only: ['glide'] },
    { key: 'stretch', label: 'Body stretch', value: 1, only: ['idle', 'eat'] },
    { key: 'shell', label: 'Shell rock', value: 1 },
    { key: 'tentacles', label: 'Tentacles', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'jaw', label: 'Mouth', value: 1, only: ['eat'] },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

/** the panel's Shape and Colours menus */
const SHAPE_OPTIONS = [
  { key: 'A', label: 'A · Caracol de jardín (real)' },
  { key: 'B', label: 'B · Caracolito (toy, ball shell)' },
  { key: 'C', label: 'C · Caracol arborícola (tall cone)' },
]
const COLOUR_OPTIONS = [
  { key: 'A', label: 'A · Ámbar (real bands and flames)' },
  { key: 'B', label: 'B · Fresa y crema on mint' },
  { key: 'C', label: 'C · Alebrije (zig-zag flames on violet)' },
]

const CLIPS = { glide: glidePose, idle: idlePose, eat: eatPose, hide: hidePose } as const

export type CaracolMesh = 'simple' | 'full'

interface BodyProps {
  variant: Variant
  palette: Variant
  cfg: ViewConfig
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

function CaracolBody({ mesh, ...props }: BodyProps & { mesh: CaracolMesh }) {
  const model = useBaked('caracol', props.variant, props.palette, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return model ? <CaracolModel {...props} model={model} /> : null
}

function CaracolModel({ variant, palette, cfg, freeze, at, model, paper, flaps, look, tileLook, anim }: BodyProps & { model: Caracol }) {
  const eye = useMemo(() => eyeStyle(variant, palette), [variant, palette])
  const rig = useMemo(() => {
    const skin = snailSkin(model, palette, paper, look, tileLook, eye)
    const P = model.pivots
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = P[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : P[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(model.body, skin.body)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shell = new THREE.SkinnedMesh(model.shell, skin.shell)
    shell.bind(skeleton, body.bindMatrix)
    shell.frustumCulled = false
    const extra = skin.shells.map((m, i) => {
      const sm = new THREE.SkinnedMesh(i < skin.shells.length - skin.shellShells.length ? model.body : model.shell, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const pv = P[i]!
      g.position.set(-pv[0], -pv[1], -pv[2])
      bone.add(g)
      return g
    })
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: model.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    const group = new THREE.Group()
    group.add(body, shell, ...extra, ...flapMeshes)
    const dispose = () => {
      skin.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    // the eyes ride the upper tentacles' tips
    return { group, bones, eyeAttach: UPPER.map((c) => attach[c[2]]!), headAttach: attach[HEAD_BONE]!, dispose }
  }, [model, palette, paper, flaps, look, tileLook, eye])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(
    () => () => {
      model.body.dispose()
      model.shell.dispose()
    },
    [model],
  )

  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.at.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.at.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // the leaf: its near edge under the mouth at the bottom of the nod (forward kinematics on a scratch pose), curled up
  // to the mouth's height there; one geometry per bite stage
  const shape = SHAPES[variant]
  const leaf = useMemo(() => {
    applyPose(rig.bones, eatPose(NIBBLES[0]!, 0, undefined, shape.eatNod), model.pivots, model.drop)
    rig.group.updateMatrixWorld(true)
    const m = new THREE.Vector3(...model.mouth).applyMatrix4(rig.headAttach.matrixWorld)
    rig.group.worldToLocal(m)
    applyPose(rig.bones, FROZEN, model.pivots, model.drop)
    rig.group.updateMatrixWorld(true)
    // the curled edge just under the lower lip and a little ahead of it, so the open mouth shows above it
    const lift = Math.max(0.01, m.y - 0.03)
    const geos = BITES.map((b) => leafGeometry(lift, b))
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1, flatShading: true })
    const mesh = new THREE.Mesh(geos[0], material)
    mesh.position.set(m.x - 0.005, 0, 0)
    return { mesh, geos, material }
  }, [rig, model, shape])
  useEffect(
    () => () => {
      leaf.geos.forEach((g) => g.dispose())
      leaf.material.dispose()
    },
    [leaf],
  )

  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const tmp = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  // Each eye is hidden only once it has turned well away from the live camera, checked every frame.
  const updateEyes = (camera: THREE.Camera) => {
    const w = tmp
    model.eyes.forEach((e, i) => {
      const g = eyeGroups.current[i]
      const a = rig.eyeAttach[i]
      if (!g || !a) return
      a.getWorldQuaternion(w.q)
      w.n.set(...e.n).applyQuaternion(w.q)
      w.p.set(...e.p).applyMatrix4(a.matrixWorld)
      w.to.copy(camera.position).sub(w.p).normalize()
      g.visible = w.to.dot(w.n) > EYE_HIDE
    })
  }

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount = {
      waves: v.waves ?? 1,
      stretch: v.stretch ?? 1,
      shell: v.shell ?? 1,
      tentacles: v.tentacles ?? 1,
      head: v.head ?? 1,
      jaw: v.jaw ?? 1,
      rate: v.rate ?? 1,
    }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'glide'
    const time = freeze ? (at ?? 0) : anim.time
    const still = freeze && at === undefined
    const a = freeze ? undefined : amount
    const pose = still
      ? { ...FROZEN, headYaw: cfg.headYaw }
      : clip === 'eat'
        ? eatPose(time, cfg.headYaw, a, shape.eatNod)
        : CLIPS[clip](time, cfg.headYaw, a)
    applyPose(rig.bones, pose, model.pivots, model.drop)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // the leaf only for the eat clip: a bite gone after each nibble shuts
    const u = (time * (freeze ? 1 : amount.rate)) % EAT
    leaf.mesh.visible = clip === 'eat' && !still
    const bitten = NIBBLES.filter((n) => u > n + 0.36).length
    const g = leaf.geos[Math.min(bitten, leaf.geos.length - 1)]!
    if (leaf.mesh.geometry !== g) leaf.mesh.geometry = g
    if (shadow.current) {
      const k = 1 - 0.25 * pose.hide
      shadow.current.scale.set(k, 1, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])
  const sx = shape.foot.x
  const footLen = sx[sx.length - 1]![0] - sx[0]![0]

  return (
    <group position={cfg.at.pos} rotation-y={cfg.at.yaw}>
      <primitive object={rig.group} />
      <primitive object={leaf.mesh} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig would strand the eyes on the old stalks */}
      <Fragment key={rig.group.uuid}>
        {model.eyes.map((e, i) => (
          <Fragment key={i}>
            {createPortal(
              <group ref={(g) => void (eyeGroups.current[i] = g)}>
                <Eye e={e} cam={camLocal} style={eye} />
              </group>,
              rig.eyeAttach[i]!,
            )}
          </Fragment>
        ))}
      </Fragment>
      <mesh ref={shadow} position={[(sx[0]![0] + sx[sx.length - 1]![0]) / 2, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[footLen * 1.25, 0.75]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.2} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

export function CaracolStage({
  variant,
  palette,
  onPick,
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
  variant: Variant
  palette: Variant
  /** the panel's Shape / Colours menus: the page writes the pick to its route */
  onPick?: (pick: { variant?: Variant; palette?: Variant }) => void
  view: CaracolView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: CaracolMesh
  knobs?: string
  /** the animation to start with (glide | idle | eat | hide) */
  clip?: string
  at?: number
  cam?: string
  target?: string
}) {
  const cfg = useMemo(() => {
    const v = (str: string | undefined) => {
      const n = str?.split(/[ ,_]/).map(Number)
      return n?.length === 3 && n.every(Number.isFinite) ? (n as V3) : null
    }
    const base = viewsFor(variant)[view]
    return { ...base, cam: v(cam) ?? base.cam, target: v(target) ?? base.target }
  }, [variant, view, cam, target])
  const variants = useMemo<AnimVariants[] | undefined>(
    () =>
      onPick
        ? [
            { label: 'Shape', options: SHAPE_OPTIONS, value: variant, onChange: (k: string) => onPick({ variant: k as Variant }) },
            { label: 'Colours', options: COLOUR_OPTIONS, value: palette, onChange: (k: string) => onPick({ palette: k as Variant }) },
          ]
        : undefined,
    [variant, palette, onPick],
  )
  const { controls: anim, panel } = useAnimControls(CARACOL_ANIM, { hidden: freeze, clip, variants })
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  const foxCfg = useMemo(() => {
    const p = cfg.fox ?? [0, 0, 0]
    const c: [number, number, number] = [cfg.cam[0] - p[0], cfg.cam[1] - p[1], cfg.cam[2] - p[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam: c }, paper, knobs)
  }, [cfg, paper, knobs])
  const showFlaps = flaps ?? (paper !== 'strips' || look.flaps)
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      <Canvas key={`${view}-${paper}-${knobs}-${variant}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 60 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <CaracolBody
          variant={variant}
          palette={palette}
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
