// PROTOTYPE — la rana on a plain stage (?view=side|threequarter|front|withfox, ?clip=hop|idle|eat|croak, ?freeze=1,
// ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and ?target=x,y,z: any camera), with the animation panel.
// ?variant=A|B|C|D picks the shape (the four kept variants, also picked in the panel, which swaps the model in place)
// and ?palette=A|B|C|D the colours (default: the variant's own), each pairing baked on its own (see ./rana.ts). Same paper, lights and eye as the fox, the burro and the ajolote so they read as one world;
// `withfox` sets it next to the fox. ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) |
// strips (../paper/stripPaper.ts); ?flaps=1|0 turns the silhouette flaps on or off (default: on, except with strips).
// ?mesh=simple (default: the thinned body, see MESH_SIMPLIFY) | full (the mesher's whole grid).
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type OutlineFlapSettings, riggedFlaps } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileLook, type Tiles } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { type AnimControls, type AnimSpec, type AnimVariants, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import {
  BARE_REGIONS,
  BONE_PARENT,
  BONES,
  EAT,
  EYE_BONES,
  EYE_SCALE,
  FROZEN,
  HEAD_BONE,
  JAW_BONE,
  MESH_SIMPLIFY,
  MOUTH_INK,
  RANA_PAPER,
  REGIONS,
  type Rana,
  type RanaAmount,
  type RanaVariant,
  applyPose,
  blinkAt,
  croakPose,
  eatFly,
  eatPose,
  hopPose,
  idlePose,
  paletteColor,
} from './rana'
import s from './Rana.module.css'

export type RanaView = 'side' | 'threequarter' | 'front' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the frog sits (world) and its heading (rad about y; 0 = snout toward +x) */
  rana: { pos: V3; yaw: number }
  /** the fox's position next to it, or null */
  fox: V3 | null
  /** the head's turn for this camera (+ = toward its left) */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
/** no paper on the finger and toe discs (the mouth, its inside and the nostrils are ink: see MOUTH_INK) */
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

const hex = (c: readonly number[]) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`
const shade = (c: readonly number[], k: number) => hex(c.map((v) => v * k))

/** The iris per palette: A the red-eyed frog's red with a vertical pupil, B a bullfrog's gold with a level one, C the
 * leaf frog's dark eye, D the dart frog's all-black eye (iris and ball the pupil's black: no ring, just the glint). The
 * whole lens is iris (a frog shows no white), a slim rim a shade darker than the skin. */
const IRIS: Record<RanaVariant, { ball: string; iris: string; pupil: number; aspect: number }> = {
  A: { ball: '#b8101c', iris: '#d42430', pupil: 0.4, aspect: 2.1 },
  B: { ball: '#b88a2a', iris: '#caa03c', pupil: 0.58, aspect: 0.55 },
  C: { ball: '#2a1c1e', iris: '#3c2a26', pupil: 0.62, aspect: 1 },
  D: { ball: '#0e0a0c', iris: '#0e0a0c', pupil: 0.6, aspect: 1 },
}

/** The four kept variants, the panel's names for them. */
const RANA_VARIANTS: { key: RanaVariant; label: string }[] = [
  { key: 'A', label: 'Ojos rojos' },
  { key: 'B', label: 'Rana toro' },
  { key: 'C', label: 'Rana de fiesta' },
  { key: 'D', label: 'Dardo azul' },
]

/** the frog's eye: its size from the shape, its colours from the palette; an upper lid in the skin's colour tucked up
 * out of sight at rest that comes down to blink. Half the segments, front halves only, merged. */
const eyeStyle = (variant: RanaVariant, palette: RanaVariant): EyeStyle => {
  const skin = paletteColor(palette, 'skin')
  const I = IRIS[palette]
  return {
    scale: EYE_SCALE[variant],
    mound: false,
    iris: 0.9,
    ball: I.ball,
    irisColor: I.iris,
    pupil: I.pupil,
    pupilAspect: I.aspect,
    pupilLift: 0.012,
    lid: { color: hex(skin), cover: 0.14, depth: 1 },
    rim: 'pink',
    gaze: 'forward',
    rimColors: [shade(skin, 0.55), shade(skin, 0.8)],
    rimTube: 0.0034,
    rimRadius: 0.061,
    innerTube: 0,
    slide: 0.2,
    glint: [0.3, 0.4],
    detail: 0.5,
    front: true,
  }
}
/** the upper lid's turn over the eye (rad): at rest (turned up out of sight), and shut */
const LID_TURN = { open: -0.45, shut: 1.4 }

/** Square, tile-sized paper flaps at the silhouette only — the burro's: a sparse, aligned fringe (see FLAP_KEEP). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** an eye shows while its facing · the direction to the camera is above this: well below zero, since the eyes sit in
 * turrets on top of the head and show over the crown from three-quarter and above (the ajolote's) */
const EYE_HIDE = -0.3

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }
/** a soft leaf-pale background the greens and turquoise read against */
const BG = '#f3f0e4'

const VIEWS: Record<RanaView, ViewConfig> = {
  side: { bg: BG, cam: [0.02, 0.55, 3.5], target: [0.02, 0.4, 0], fov: 30, rana: AT_ORIGIN, fox: null, headYaw: 0 },
  threequarter: { bg: BG, cam: [2.35, 1.35, 2.45], target: [0.04, 0.36, 0], fov: 30, rana: AT_ORIGIN, fox: null, headYaw: 0.12 },
  front: { bg: BG, cam: [3.3, 0.75, 0], target: [0, 0.42, 0], fov: 30, rana: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#8ec9f0',
    cam: [1.4, 1.75, 6.0],
    target: [-0.6, 0.55, 0],
    fov: 34,
    // at the same depth, both facing the same way, seen three-quarter from the front-left: the frog a little ahead
    rana: { pos: [0.8, 0, -0.45], yaw: 0 },
    fox: [-1.45, 0, 0],
    headYaw: 0.12,
  },
}

/** The animation panel: which clip, and how much of each motion (see hopPose / idlePose / eatPose / croakPose). */
const RANA_ANIM: AnimSpec = {
  pinata: 'rana',
  clips: [
    { key: 'hop', label: 'Hop' },
    { key: 'idle', label: 'Idle' },
    { key: 'eat', label: 'Eat' },
    { key: 'croak', label: 'Croak' },
  ],
  duration: EAT,
  channels: [
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'body', label: 'Body / breath', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'mouth', label: 'Mouth & tongue', value: 1 },
    { key: 'throat', label: 'Throat & sac', value: 1 },
    { key: 'eyes', label: 'Eyes', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5, only: ['hop', 'eat', 'croak'] },
  ],
}

const CLIPS = { hop: hopPose, idle: idlePose, eat: eatPose, croak: croakPose } as const

/** the vocal sac's full radius (about the head's size) and how much of it stays sunk in the throat */
const SAC_R = 0.19
const SAC_SUNK = 0.4
/** the tongue: rings along it, sides round it, its half-width and flatness, and its sticky tip's swell */
const TONGUE = { rings: 18, sides: 8, w: 0.024, flat: 0.55, tip: 0.4, color: '#ee4a6c', lift: 0.007 }
/** the fly: its body's length, and how it hovers (wobble, model units) */
const FLY = { size: 0.028, wobble: 0.02 }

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
function ranaSkin(rana: Rana, palette: RanaVariant, paper: PaperMode, strips: StripLook, tiles: TileLook, eyeScale: number) {
  if (paper === 'strips') {
    const keepOff = rana.eyes.map((e) => ({ p: e.p, r: 0.085 * eyeScale }))
    const p = stripPaper(rana.tiles, strips, RANA_PAPER(palette), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(rana.tiles, tiles, RANA_PAPER(palette), { bare: BARE, ink: MOUTH_INK, bias: true, line: true })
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
 * The vocal sac: a paper balloon (a sphere, the throat's colour in tiles: cream, D's pale blue) that grows out of the throat. Its tiles are laid
 * on the unit sphere at the full sac's size, so blown up they're the body's size (they stretch with it, like skin).
 */
function sacMesh(palette: RanaVariant, look: TileLook) {
  const belly = REGIONS.indexOf('belly')
  const tiles: Tiles = { data: new Uint8Array(8).fill(belly), min: [-2, -2, -2], dims: [2, 2, 2] }
  const paper = { ...RANA_PAPER(palette, 1 / SAC_R), vox: 2 }
  const { material, texture } = tileMaterial(tiles, look, paper)
  const geo = new THREE.SphereGeometry(1, 28, 18)
  const mesh = new THREE.Mesh(geo, material)
  mesh.visible = false
  return {
    mesh,
    dispose: () => {
      geo.dispose()
      material.dispose()
      texture.dispose()
    },
  }
}

/** The tongue: a flat pink strap rebuilt along its curve every frame (rings × sides, and a cap at the sticky tip). */
function tongueMesh() {
  const { rings, sides } = TONGUE
  const count = rings * sides + 1
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
  const index: number[] = []
  for (let r = 0; r < rings - 1; r++)
    for (let k = 0; k < sides; k++) {
      const a = r * sides + k
      const b = r * sides + ((k + 1) % sides)
      index.push(a, a + sides, b, b, a + sides, b + sides)
    }
  const cap = rings * sides
  for (let k = 0; k < sides; k++) index.push((rings - 1) * sides + k, cap, (rings - 1) * sides + ((k + 1) % sides))
  geo.setIndex(index)
  const material = new THREE.MeshStandardMaterial({ color: TONGUE.color, roughness: 0.55 })
  const mesh = new THREE.Mesh(geo, material)
  mesh.frustumCulled = false
  const P = new THREE.Vector3()
  const T = new THREE.Vector3()
  const side = new THREE.Vector3()
  const up = new THREE.Vector3()
  const pts = Array.from({ length: rings }, () => new THREE.Vector3())
  /** lay it along the quadratic curve root → ctrl → tip; `lateral` its flat side's direction */
  const update = (root: THREE.Vector3, ctrl: THREE.Vector3, tip: THREE.Vector3, lateral: THREE.Vector3) => {
    const pos = geo.attributes.position as THREE.BufferAttribute
    for (let r = 0; r < rings; r++) {
      const u = r / (rings - 1)
      pts[r]!.copy(root)
        .multiplyScalar((1 - u) * (1 - u))
        .addScaledVector(ctrl, 2 * u * (1 - u))
        .addScaledVector(tip, u * u)
    }
    for (let r = 0; r < rings; r++) {
      const u = r / (rings - 1)
      T.copy(pts[Math.min(rings - 1, r + 1)]!).sub(pts[Math.max(0, r - 1)]!).normalize()
      side.copy(lateral).addScaledVector(T, -lateral.dot(T)).normalize()
      up.crossVectors(T, side)
      // a little narrower at the root, swelling into a round sticky pad at the tip, the very end rounded off
      const w = TONGUE.w * (0.78 + 0.22 * u) * (1 + TONGUE.tip * Math.max(0, (u - 0.72) / 0.28)) * (u > 0.94 ? 0.75 : 1)
      const h = w * (TONGUE.flat + (1 - TONGUE.flat) * Math.max(0, (u - 0.72) / 0.28) * 0.6)
      for (let k = 0; k < sides; k++) {
        const th = (k / sides) * Math.PI * 2
        P.copy(pts[r]!).addScaledVector(side, Math.cos(th) * w).addScaledVector(up, Math.sin(th) * h)
        pos.setXYZ(r * sides + k, P.x, P.y, P.z)
      }
    }
    P.copy(tip).addScaledVector(T.copy(tip).sub(pts[rings - 2]!).normalize(), TONGUE.w * 0.5)
    pos.setXYZ(cap, P.x, P.y, P.z)
    pos.needsUpdate = true
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
  }
  return { mesh, update, dispose: () => (geo.dispose(), material.dispose()) }
}

/** The eat clip's paper fly: a dark faceted body and two pale wings buzzing. */
function flyMesh() {
  const group = new THREE.Group()
  const bodyGeo = new THREE.IcosahedronGeometry(FLY.size * 0.5, 1)
  bodyGeo.scale(1.3, 0.8, 0.8)
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#2a2438', roughness: 0.8, flatShading: true })
  const body = new THREE.Mesh(bodyGeo, bodyMat)
  const headGeo = new THREE.IcosahedronGeometry(FLY.size * 0.3, 0)
  const head = new THREE.Mesh(headGeo, new THREE.MeshStandardMaterial({ color: '#b0203a', roughness: 0.7, flatShading: true }))
  head.position.x = FLY.size * 0.62
  const wingGeo = new THREE.CircleGeometry(FLY.size * 0.55, 10)
  wingGeo.scale(1.25, 0.6, 1)
  wingGeo.translate(-FLY.size * 0.35, 0, 0)
  const wingMat = new THREE.MeshStandardMaterial({ color: '#eef4ff', roughness: 0.5, transparent: true, opacity: 0.8, side: THREE.DoubleSide })
  const wings = [1, -1].map((sd) => {
    const pivot = new THREE.Group()
    const w = new THREE.Mesh(wingGeo, wingMat)
    // lying back over the body, tipped out to its side
    w.rotation.set(-Math.PI / 2, 0, 0)
    w.position.set(0, 0, (sd * FLY.size * 0.4) / 2)
    pivot.add(w)
    pivot.position.set(0, FLY.size * 0.3, 0)
    pivot.userData.side = sd
    group.add(pivot)
    return pivot
  })
  group.add(body, head)
  const flap = (t: number) => wings.forEach((w) => (w.rotation.x = (w.userData.side as number) * (0.25 + 0.55 * Math.abs(Math.sin(t * 60)))))
  return {
    group,
    flap,
    dispose: () => {
      bodyGeo.dispose()
      headGeo.dispose()
      wingGeo.dispose()
      bodyMat.dispose()
      wingMat.dispose()
      ;(head.material as THREE.Material).dispose()
    },
  }
}

export type RanaMesh = 'simple' | 'full'

/** Waits for the baked model (built once on the dev server, see ../paper/bake.ts), then shows it. */
function RanaBody({
  mesh,
  variant,
  palette,
  ...props
}: {
  cfg: ViewConfig
  freeze: boolean
  at?: number
  variant: RanaVariant
  palette: RanaVariant
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
  mesh: RanaMesh
}) {
  const baked = useBaked('rana', variant, palette, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  // (a variant picked in the panel: the last model, with its own shape and colours, stays up until the new one has baked)
  const last = useRef<{ rana: Rana; variant: RanaVariant; palette: RanaVariant } | null>(null)
  if (baked && last.current?.rana !== baked) last.current = { rana: baked, variant, palette }
  const shown = last.current
  return shown ? <RanaModel {...props} rana={shown.rana} variant={shown.variant} palette={shown.palette} /> : null
}

function RanaModel({
  cfg,
  freeze,
  at,
  rana,
  variant,
  palette,
  paper,
  flaps,
  look,
  tileLook,
  anim,
}: {
  cfg: ViewConfig
  freeze: boolean
  /** with freeze: hold the clip at this time (s) instead of the rest pose */
  at?: number
  rana: Rana
  variant: RanaVariant
  palette: RanaVariant
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}) {
  const eye = useMemo(() => eyeStyle(variant, palette), [variant, palette])
  const rig = useMemo(() => {
    const skin = ranaSkin(rana, palette, paper, look, tileLook, eye.scale)
    // the bones, each at its pivot relative to its parent's
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = rana.pivots[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : rana.pivots[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(rana.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    // the lower jaw and the strip paper's shells ride the same skeleton
    const jaw = new THREE.SkinnedMesh(rana.jaw, skin.material)
    jaw.bind(skeleton, body.bindMatrix)
    jaw.frustumCulled = false
    const shells = skin.shells.flatMap((m) =>
      [rana.body, rana.jaw].map((g) => {
        const sm = new THREE.SkinnedMesh(g, m)
        sm.bind(skeleton, body.bindMatrix)
        sm.frustumCulled = false
        return sm
      }),
    )
    // things riding on a bone are placed in rest-pose coordinates under an offset group
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const pv = rana.pivots[i]!
      g.position.set(-pv[0], -pv[1], -pv[2])
      bone.add(g)
      return g
    })
    // every bone's flaps in one mesh, each riding its bone
    const flapMeshes: THREE.InstancedMesh[] = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: rana.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    // the vocal sac on the head, the tongue on the jaw
    const sac = sacMesh(palette, tileLook)
    attach[HEAD_BONE]!.add(sac.mesh)
    const tongue = tongueMesh()
    attach[JAW_BONE]!.add(tongue.mesh)
    const group = new THREE.Group()
    group.add(body, jaw, ...shells, ...flapMeshes)
    const dispose = () => {
      skin.dispose()
      sac.dispose()
      tongue.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, attach, sac, tongue, dispose }
  }, [rana, palette, paper, flaps, look, tileLook, eye.scale])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(
    () => () => {
      rana.body.dispose()
      rana.jaw.dispose()
    },
    [rana],
  )

  // the camera in the frog's rest space, so the eyes can look at it
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.rana.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.rana.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // An eye turned away from the camera is behind the head's curve; hide it, every frame against the live camera.
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  // the upper lids' pose groups (see LidRef), turned down over the eyes to blink
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const w = useMemo(
    () => ({
      p: new THREE.Vector3(),
      n: new THREE.Vector3(),
      to: new THREE.Vector3(),
      q: new THREE.Quaternion(),
      root: new THREE.Vector3(),
      back: new THREE.Vector3(),
      up: new THREE.Vector3(),
      lateral: new THREE.Vector3(),
      dir: new THREE.Vector3(),
      target: new THREE.Vector3(),
      ctrl: new THREE.Vector3(),
      tip: new THREE.Vector3(),
      mid: new THREE.Vector3(),
      fly: new THREE.Vector3(),
    }),
    [],
  )
  const updateEyes = (camera: THREE.Camera) => {
    rana.eyes.forEach((e, i) => {
      const g = eyeGroups.current[i]
      if (!g) return
      const a = rig.attach[EYE_BONES[i]!]!
      a.getWorldQuaternion(w.q)
      w.n.set(...e.n).applyQuaternion(w.q)
      w.p.set(...e.p).applyMatrix4(a.matrixWorld)
      w.to.copy(camera.position).sub(w.p).normalize()
      g.visible = w.to.dot(w.n) > EYE_HIDE
    })
  }
  const updateLids = (shut: number) => {
    for (const lid of lidGroups.current) if (lid) lid.rotation.x = LID_TURN.open + (LID_TURN.shut - LID_TURN.open) * shut
  }

  const fly = useMemo(() => flyMesh(), [])
  useEffect(() => () => fly.dispose(), [fly])
  const outer = useRef<THREE.Group>(null)
  const shadow = useRef<THREE.Mesh>(null)

  /** the tongue for this frame: `flick` 0 lying on the floor of the mouth … 1 out at the fly (world `target`) */
  const layTongue = (flick: number, target: THREE.Vector3) => {
    const T = rana.tongue
    const jawAttach = rig.attach[JAW_BONE]!
    w.root.set(...T.root)
    w.root.addScaledVector(w.up.set(...T.up), TONGUE.lift)
    w.back.set(...T.back)
    w.up.set(...T.up)
    w.lateral.crossVectors(w.back, w.up).normalize()
    // the target in the jaw's rest space
    w.target.copy(target)
    jawAttach.worldToLocal(w.target)
    w.dir.copy(w.target).sub(w.root)
    const reach = w.dir.length()
    w.dir.normalize()
    // flipping over the front: its heading swings from lying back along the floor, up, to the fly; then it stretches
    const k = Math.min(1, flick / 0.5)
    const heading = (f: number, out: THREE.Vector3) =>
      f < 0.5 ? out.copy(w.back).lerp(w.up, f * 2).normalize() : out.copy(w.up).lerp(w.dir, (f - 0.5) * 2).normalize()
    const L = T.len + (reach - T.len) * (flick > 0.5 ? smoothstep((flick - 0.5) / 0.5) : 0)
    heading(k, w.tip)
    heading(k * 0.55, w.mid)
    w.ctrl.copy(w.root).addScaledVector(w.mid, L * 0.5)
    w.tip.multiplyScalar(L).add(w.root)
    rig.tongue.update(w.root, w.ctrl, w.tip, w.lateral)
    return w.tip
  }

  useFrame((state, dt) => {
    // animation time and amounts from the panel (paused, scrubbed or sped up)
    advance(anim, dt)
    const v = anim.values
    const amount: RanaAmount = { legs: v.legs ?? 1, body: v.body ?? 1, head: v.head ?? 1, mouth: v.mouth ?? 1, throat: v.throat ?? 1, eyes: v.eyes ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'hop'
    // frozen: the rest pose, or the clip held at ?at= (key poses for screenshots)
    const time = freeze ? at : anim.time
    const a = freeze ? undefined : amount
    const pose = time === undefined ? { ...FROZEN, headYaw: cfg.headYaw } : clip === 'hop' ? hopPose(time, cfg.headYaw, a, variant) : CLIPS[clip](time, cfg.headYaw, a)
    applyPose(rig.bones, pose, rana.pivots)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    updateLids(time === undefined ? 0 : blinkAt(time))
    // the vocal sac: grown out of the throat, a third of it sunk in
    const sc = pose.sac
    rig.sac.mesh.visible = sc > 0.01
    if (sc > 0.01) {
      const r = SAC_R * sc
      rig.sac.mesh.scale.setScalar(r)
      rig.sac.mesh.position.set(...rana.sac.c).addScaledVector(w.n.set(...rana.sac.n), r * (1 - SAC_SUNK))
    }
    // the fly hovers in front for the eat clip; caught, it rides the tongue's tip until the mouth shuts on it
    const eating = clip === 'eat' && time !== undefined
    const f = eating ? eatFly(time!, freeze ? undefined : amount) : { caught: false, shown: 0 }
    const tt = state.clock.elapsedTime
    w.fly.set(...rana.fly)
    w.fly.x += FLY.wobble * Math.sin(tt * 3.1)
    w.fly.y += FLY.wobble * Math.sin(tt * 4.3 + 1)
    w.fly.z += FLY.wobble * 1.4 * Math.sin(tt * 2.2)
    outer.current?.localToWorld(w.fly)
    const tip = layTongue(pose.tongue, w.fly)
    fly.group.visible = f.shown > 0.01
    fly.group.scale.setScalar(Math.max(0.01, f.shown))
    if (f.caught) {
      w.target.copy(tip).applyMatrix4(rig.attach[JAW_BONE]!.matrixWorld)
      fly.group.position.copy(outer.current ? outer.current.worldToLocal(w.target) : w.target)
    } else fly.group.position.copy(outer.current ? outer.current.worldToLocal(w.fly) : w.fly)
    fly.flap(tt)
    if (shadow.current) {
      shadow.current.position.x = pose.x - 0.02
      const k = 1 - pose.y * 1.2
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group ref={outer} position={cfg.rana.pos} rotation-y={cfg.rana.yaw}>
      <primitive object={rig.group} />
      <primitive object={fly.group} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig (a hot reload, new knobs) would
          otherwise leave the eyes on the old, detached head. Each eye rides its own bone (they sink to swallow). */}
      <Fragment key={rig.group.uuid}>
        {rana.eyes.map((e, i) => (
          <Fragment key={i}>
            {createPortal(
              <group ref={(g) => void (eyeGroups.current[i] = g)}>
                <Eye e={e} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
              </group>,
              rig.attach[EYE_BONES[i]!]!,
            )}
          </Fragment>
        ))}
      </Fragment>
      <mesh ref={shadow} position={[-0.02, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[1.7, 1.3]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c3a24" />
      </mesh>
    </group>
  )
}

const smoothstep = (x: number) => {
  const t = Math.min(1, Math.max(0, x))
  return t * t * (3 - 2 * t)
}

/** A soft round shadow under the fox. */
function FoxShadow() {
  const tex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => tex.dispose(), [tex])
  return (
    <mesh position={[-0.3, 0.003, 0]} rotation-x={-Math.PI / 2}>
      <planeGeometry args={[2.4, 1.1]} />
      <meshBasicMaterial map={tex} transparent opacity={0.22} depthWrite={false} color="#40203a" />
    </mesh>
  )
}

/** the fox keeps its own (the colibrí's) silhouette flaps */
const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }

export function RanaStage({
  view,
  variant,
  onVariant,
  palette,
  freeze,
  paper,
  flaps,
  knobs,
  clip,
  mesh = 'simple',
  at,
  cam,
  target,
}: {
  view: RanaView
  variant: RanaVariant
  /** a variant picked in the panel (the route puts it in ?variant=) */
  onVariant: (v: RanaVariant) => void
  /** the colours (default: the variant's own) */
  palette?: RanaVariant
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: RanaMesh
  knobs?: string
  /** the animation to start with (hop | idle | eat | croak) */
  clip?: string
  /** with freeze: hold the clip at this time (s) instead of the rest pose */
  at?: number
  /** the view's camera and its target, overridden ("x,y,z") */
  cam?: string
  target?: string
}) {
  const cfg = useMemo(() => {
    const v = (s: string | undefined) => {
      const n = s?.split(',').map(Number)
      return n?.length === 3 && n.every(Number.isFinite) ? (n as V3) : null
    }
    return { ...VIEWS[view], cam: v(cam) ?? VIEWS[view].cam, target: v(target) ?? VIEWS[view].target }
  }, [view, cam, target])
  const variants = useMemo<AnimVariants>(
    () => ({ options: RANA_VARIANTS, value: variant, onChange: (k) => onVariant(k as RanaVariant) }),
    [variant, onVariant],
  )
  // frozen (screenshots): no panel, the rest pose
  const { controls: anim, panel } = useAnimControls(RANA_ANIM, { hidden: freeze, clip, variants })
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  // the fox in its three-quarter pose; its eyes look at this stage's camera (in the fox's own space)
  const foxCfg = useMemo(() => {
    const at = cfg.fox ?? [0, 0, 0]
    const cam: [number, number, number] = [cfg.cam[0] - at[0], cfg.cam[1] - at[1], cfg.cam[2] - at[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam }, paper, knobs)
  }, [cfg, paper, knobs])
  const showFlaps = flaps ?? (paper !== 'strips' || look.flaps)
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      {/* (no variant in the key: picking one swaps the model inside the running canvas) */}
      <Canvas key={`${view}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <RanaBody cfg={cfg} freeze={freeze} at={at} variant={variant} palette={palette ?? variant} paper={paper} flaps={showFlaps} look={look} tileLook={tileLook} anim={anim} mesh={mesh} />
        {cfg.fox && (
          <group position={cfg.fox}>
            <Fox view="threequarter" cfg={foxCfg} outline={FOX_OUTLINE} paper={paper} flaps={showFlaps} />
            <FoxShadow />
          </group>
        )}
        <OrbitControls target={cfg.target} enableDamping />
        <SceneStats controls={anim} />
      </Canvas>
      {panel}
    </div>
  )
}
