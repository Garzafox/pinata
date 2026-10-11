// PROTOTYPE — la cobra on a plain stage (?view=side|threequarter|front|back|withfox, ?clip=slither|idle|eat|coil|hood,
// ?freeze=1, ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and ?target=x,y,z: any camera;
// ?variant=AA|AB|AC: the spectacled cobra in one of its three palettes, also picked in the panel, which recolours
// the model in place), with the animation panel. Built from the cascabel's stage (../cascabel/CascabelStage.tsx): the
// same paper rows round the body (snakePaper), the egg and the lump down the neck, the fangs and the tongue; plus the
// hood's rib bones (applyPose scales them).
// Same paper, lights and eye as the fox and the cascabel so they read as one world; frozen, it stands reared with the
// hood spread, its body lying back in a loose S, a soft shadow under it; `withfox` sets it beside the fox. The views are
// framed on its display pose.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips; ?flaps=1 adds sparse
// silhouette flaps on the back (default: off, the tiles read as scales). ?mesh=simple (default) | full.
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type OutlineFlapSettings, riggedFlaps } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileFrame, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { type AnimControls, type AnimSpec, type AnimVariants, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import { FOX_OUTLINE } from '../burro/BurroStage'
import {
  BARE_REGIONS,
  BONE_PARENT,
  BONES,
  COBRA_AMOUNT,
  type Cobra,
  type CobraAmount,
  type CobraPose,
  type CobraVariant,
  DESIGN,
  DISPLAY_YAW,
  EAT_EGG,
  EGG_SLIDE,
  HEAD_BONE,
  HEAD_INK,
  JAW_BONE,
  JAW_INK,
  MESH_SIMPLIFY,
  REGIONS,
  type SnakeTable,
  type Spine,
  TABLE_COLS,
  applyPose,
  blinkAt,
  cobraPaper,
  cobraSpine,
  coilPose,
  displayPose,
  eatPose,
  hoodPose,
  idlePose,
  liePose,
  paletteOf,
  slitherPose,
} from './cobra'
import s from './Cobra.module.css'

export type CobraView = 'side' | 'threequarter' | 'front' | 'back' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the cobra lies (world) and its heading (rad about y; 0 = snout toward +x) */
  snake: { pos: V3; yaw: number }
  fox: V3 | null
  /** the soft shadow's centre and size (cobra space) */
  shadow: { c: [number, number]; size: [number, number] }
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))
const hex = (c: [number, number, number]) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`

/** The three kept variants (the user's picks: the spectacled cobra, then the colours it wears): the panel's names. */
export const COBRA_VARIANTS: { key: CobraVariant; label: string }[] = [
  { key: 'AA', label: 'Cobra de anteojos (AA)' },
  { key: 'AB', label: 'Cobra lila (AB)' },
  { key: 'AC', label: 'Cobra de fiesta (AC)' },
]

/** The eyes: a predator's, small and cool: a dark amber iris filling the eye (no white), a round black pupil (an
 * elapid's), one slim dark rim, a level brow lid in the head's colour over the top fifth, looking where it goes.
 * Merged, half detail, front halves only; the lids move (blinks). */
const eyeStyle = (variant: CobraVariant): EyeStyle => ({
  scale: DESIGN.eye,
  mound: false,
  iris: 0.9,
  rim: 'pink',
  gaze: 'forward',
  rimColors: ['#24160e', '#f59cc8'],
  rimTube: 0.0055,
  rimRadius: 0.061,
  innerTube: 0,
  irisColor: variant === 'AB' ? '#8a5a3a' : '#9a6418',
  ball: '#5a3410',
  pupil: 0.46,
  pupilAspect: 1,
  pupilLift: 0.014,
  slide: 0.25,
  lid: { color: hex(paletteOf(variant).colors.back), cover: 0.22, depth: 1 },
  detail: 0.5,
  front: true,
  merge: true,
})
/** an eye shows while its facing · the direction to the camera is above this */
const EYE_HIDE = -0.35
/** the blink: the lid's turn open and shut */
const LID_TURN = { open: 0, shut: 2.05 }

/** Square, tile-sized paper flaps at the silhouette only, sparse and flat (?flaps=1). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.25,
  liftJitter: 0.05,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.032, curl: 0.1, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

/** a pale sage: the tan and cream need a tinted background */
const BG = '#e2eed6'

/** the clips that lie on the ground (framed on the lying pose), against the reared ones (framed on the display pose) */
const lyingClip = (clip: string) => clip === 'slither' || clip === 'eat' || clip === 'coil'

/** The views, framed on the display pose (the reared column on the origin, turned DISPLAY_YAW toward +z,
 * the body lying back along −x), or with `lying` on its lying poses (the slither, the eat and the coil, which reach
 * further back); the shadow covers both. */
function viewsOf(sp: Spine, lying: boolean): Record<CobraView, ViewConfig> {
  const D = DESIGN
  const yaw = lying ? 0 : DISPLAY_YAW
  const lie = liePose(sp).path
  const pts = lying ? [...lie, ...slitherPose(0, sp).path, ...coilPose(5, sp).path] : [...displayPose(sp).path]
  const head = (lying ? lie : displayPose(sp).path)[0]!
  // (the snout: the head reaches a head's length and the neck's stretch in front of spine0)
  const reach = D.head.len + 0.12
  pts.push([head[0] + reach * Math.cos(yaw), head[1] + D.head.tall, head[2] + reach * Math.sin(yaw)])
  const lo: V3 = [Infinity, 0, Infinity]
  const hi: V3 = [-Infinity, 0, -Infinity]
  for (const p of pts)
    for (const i of [0, 1, 2] as const) {
      lo[i] = Math.min(lo[i], p[i])
      hi[i] = Math.max(hi[i], p[i])
    }
  const c: V3 = [(lo[0] + hi[0]) / 2, hi[1] * 0.45, (lo[2] + hi[2]) / 2]
  const w = hi[0] - lo[0] + 0.4 + 4 * D.wide * Math.max(...D.radius.map((q) => q[1]))
  const h = hi[1] + 0.3
  // (fov 32 on a 4:3 frame: the distance that fits w across and h up)
  const fit = 1.08 * Math.max(w / (2 * Math.tan((16 * Math.PI) / 180) * 1.333), h / (2 * Math.tan((16 * Math.PI) / 180)))
  const at = (az: number, el: number, d: number, t: V3): V3 => [t[0] + d * Math.cos(el) * Math.cos(az), t[1] + d * Math.sin(el), t[2] + d * Math.cos(el) * Math.sin(az)]
  const hood: V3 = lying ? [head[0], 0.15, head[2]] : [head[0] - 0.05, head[1] * 0.68, head[2]]
  const back = Math.min(lo[0], ...lie.map((p) => p[0]))
  const shadow = { c: [(back + hi[0]) / 2, c[2]] as [number, number], size: [hi[0] - back + 0.9, hi[2] - lo[2] + 0.9] as [number, number] }
  const base = { bg: BG, fov: 32, snake: { pos: [0, 0, 0] as V3, yaw: 0 }, fox: null, shadow }
  const front = Math.max(1.6 * hi[1] + 1.2, 0.75 * fit)
  // withfox: the fox (nose ~1.3 ahead of its pivot, tail ~1.7 behind) on the left, the cobra's tail 0.6 clear of its nose
  const foxX = -2.75
  const snakeX = foxX + 1.9 - lo[0]
  const both = (foxX - 1.8 + snakeX + hi[0]) / 2
  const span = snakeX + hi[0] - (foxX - 1.8) + 0.6
  return {
    side: { ...base, cam: at(Math.PI / 2, 0.42, fit, c), target: c },
    threequarter: { ...base, cam: at(0.85, 0.3, 0.85 * fit, c), target: c },
    front: { ...base, cam: at(yaw, lying ? 0.35 : 0.16, front, [hood[0] - 0.4, hood[1] * 0.85, hood[2]]), target: [hood[0] - 0.4, hood[1] * 0.85, hood[2]] },
    back: { ...base, cam: at(yaw + Math.PI, 0.3, 1.5 * hi[1] + 1.4, hood), target: hood },
    withfox: {
      ...base,
      bg: '#cfe6c4',
      fov: 34,
      cam: [both, 0.75 + 0.3 * span, 0.62 * span / Math.tan((17 * Math.PI) / 180) / 1.333 + 1.5],
      target: [both, 0.5, 0],
      snake: { pos: [snakeX, 0, 0], yaw: 0 },
      fox: [foxX, 0, 0],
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

/** the paper rows round the body (tileMaterial's frame): one row per TILE_H along the rest spine; the counts and the
 * colours come from the pattern table (snakePaper) */
const FRAME: TileFrame = { start: 0, rows: 1, regions: [0], around: [8, 8, 6], length: 1 }

/** the shader lines of tileMaterial's frame block this rewrites (see snakePaper) */
const FRAME_N = 'float n = max(uFrameAround.z, floor(mix(uFrameAround.x, uFrameAround.y, clamp((row + 0.5) * uTile.y / uFrame.w, 0.0, 1.0)) + 0.5));'
const FRAME_X = 'float x = (atan(vFrame.y, vFrame.x) / 6.2831853 + 0.5) * n + shift;'
const FRAME_ID = 'tileId = vec4(c, 7.0, float(region));'

/**
 * The body's scales (the cascabel's snakePaper): tileMaterial's paper rows round the tube, with each row's tile count
 * and each tile's colour read from the pattern table (a byte texture, one texel per tile), every other row shifted half
 * a tile (a brick bond). With `bulge`, the swallowed egg's swelling: the rest-pose vertices pushed out along their
 * normals round a point on the spine before skinning.
 */
function snakePaper(m: THREE.MeshStandardMaterial, table: SnakeTable, bulge: { value: THREE.Vector3 } | null) {
  const tex = new THREE.DataTexture(table.data, TABLE_COLS, table.rows, THREE.RedFormat, THREE.UnsignedByteType)
  tex.minFilter = THREE.NearestFilter
  tex.magFilter = THREE.NearestFilter
  tex.unpackAlignment = 1
  tex.needsUpdate = true
  const inner = m.onBeforeCompile
  const key = m.customProgramCacheKey
  m.onBeforeCompile = (shader, renderer) => {
    inner.call(m, shader, renderer)
    shader.uniforms.uSnake = { value: tex }
    shader.uniforms.uSnakeRows = { value: table.rows }
    const f = shader.fragmentShader
    if (!f.includes(FRAME_N) || !f.includes(FRAME_X) || !f.includes(FRAME_ID)) console.error('[cobra] the paper frame shader changed: snakePaper no longer applies')
    shader.fragmentShader = f
      .replace(
        '#include <common>',
        `#include <common>
        uniform highp sampler2D uSnake;
        uniform float uSnakeRows;
        int snakeAt(float c, float row) { return int(texelFetch(uSnake, ivec2(int(c + 0.5), int(clamp(row, 0.0, uSnakeRows - 1.0))), 0).r * 255.0 + 0.5); }`,
      )
      .replace(FRAME_N, `float n = float(snakeAt(${TABLE_COLS - 1}.0, row));`)
      .replace(FRAME_X, `shift = 0.5 * mod(row, 2.0);\n            ${FRAME_X}`)
      .replace(FRAME_ID, `region = snakeAt(c.x, row);\n            ${FRAME_ID}`)
    if (bulge) {
      shader.uniforms.uBulge = bulge
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\n        uniform vec3 uBulge;')
        .replace('#include <skinning_vertex>', 'transformed += normal * uBulge.y * exp(-pow((position.x - uBulge.x) / uBulge.z, 2.0));\n        #include <skinning_vertex>')
    }
  }
  m.customProgramCacheKey = () => `${key.call(m)}-snake${bulge ? '-bulge' : ''}`
  return tex
}

/** The body paper: the tile mosaic (flat or with relief) with the scale rows, or the strip paper with its shells. */
function snakeSkin(snake: Cobra, variant: CobraVariant, paper: PaperMode, strips: StripLook, tiles: TileLook, eye: EyeStyle, bulge: { value: THREE.Vector3 }) {
  const P = cobraPaper(variant)
  if (paper === 'strips') {
    const keepOff = snake.eyes.map((e) => ({ p: e.p, r: 0.085 * eye.scale }))
    const p = stripPaper(snake.tiles, strips, P, { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, jaw: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const body = tileMaterial(snake.tiles, tiles, P, { bare: BARE, ink: HEAD_INK, shade: true, frame: FRAME })
  const table = snakePaper(body.material, snake.table, bulge)
  const jaw = tileMaterial(snake.tiles, tiles, P, { bare: BARE, ink: JAW_INK, shade: true })
  return {
    material: body.material as THREE.Material,
    jaw: jaw.material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      for (const m of [body.material, jaw.material]) m.dispose()
      for (const t of [body.texture, jaw.texture, table]) t.dispose()
    },
  }
}

/** The animation panel: which clip, and how much of each motion (see slitherPose / idlePose / eatPose / coilPose /
 * hoodPose). */
const COBRA_ANIM: AnimSpec = {
  pinata: 'cobra',
  clips: [
    { key: 'slither', label: 'Slither (walk)' },
    { key: 'idle', label: 'Idle' },
    { key: 'eat', label: 'Eat (an egg)' },
    { key: 'coil', label: 'Coil up' },
    { key: 'hood', label: 'Hood display' },
  ],
  duration: 10,
  channels: [
    { key: 'body', label: 'Body', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'tongue', label: 'Tongue', value: 1, only: ['slither', 'idle', 'coil', 'hood'] },
    { key: 'hood', label: 'Hood', value: 1, only: ['idle', 'coil', 'hood'] },
    { key: 'jaw', label: 'Jaw', value: 1, only: ['eat', 'hood'] },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

type Clip = (t: number, sp: Spine, a: CobraAmount | undefined) => CobraPose
const CLIPS: Record<string, Clip> = { slither: slitherPose, idle: idlePose, eat: eatPose, coil: coilPose, hood: hoodPose }

/** the paper egg: its half length and radius (× the head's scale) */
const EGG = { len: 0.068, r: 0.047, color: '#fbf3e0' }
const smooth = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b)

function eggGeometry(k: number) {
  const pts: THREE.Vector2[] = []
  for (let i = 0; i <= 16; i++) {
    const t = i / 16
    const y = (-EGG.len + 2 * EGG.len * t) * k
    // a little fuller toward the blunt end
    const r = i === 0 || i === 16 ? 0 : EGG.r * k * Math.sqrt(Math.max(0, 1 - (y / (EGG.len * k)) ** 2)) * (1 - 0.1 * (y / (EGG.len * k)))
    pts.push(new THREE.Vector2(r, y))
  }
  const g = new THREE.LatheGeometry(pts, 18)
  // lying along x
  g.rotateZ(-Math.PI / 2)
  return g
}

export type CobraMesh = 'simple' | 'full'

interface BodyProps {
  cfg: ViewConfig
  freeze: boolean
  at?: number
  variant: CobraVariant
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

function CobraBody({ mesh, ...props }: BodyProps & { mesh: CobraMesh }) {
  const snake = useBaked('cobra', props.variant, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  // (a variant picked in the panel: the last model stays up until the new one has baked)
  return snake ? <CobraModel {...props} snake={snake} /> : null
}

function CobraModel({ cfg, freeze, at, snake, variant, paper, flaps, look, tileLook, anim }: BodyProps & { snake: Cobra }) {
  const eye = useMemo(() => eyeStyle(variant), [variant])
  const sp = snake.spine
  const hs = DESIGN.head.len / 0.45
  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])
  const rig = useMemo(() => {
    const bulge = { value: new THREE.Vector3(0, 0, 0.1 * hs) }
    const skin = snakeSkin(snake, variant, paper, look, tileLook, eye, bulge)
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = sp.pivots[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : sp.pivots[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(snake.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(snake.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const pv = sp.pivots[i]!
      g.position.set(-pv[0], -pv[1], -pv[2])
      bone.add(g)
      return g
    })
    // every bone's flaps in one mesh, each riding its bone
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: snake.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    const jaw = new THREE.SkinnedMesh(snake.jaw, skin.jaw)
    jaw.bind(skeleton, body.bindMatrix)
    jaw.frustumCulled = false
    const cheekMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })
    const cheeks = new THREE.SkinnedMesh(snake.cheeks, cheekMaterial)
    cheeks.bind(skeleton, body.bindMatrix)
    cheeks.frustumCulled = false
    // the fangs: short, rooted at the front of the upper jaw; laid back inside it when shut, turned down as it opens
    const fangMaterial = new THREE.MeshStandardMaterial({ color: '#fbf6e8', roughness: 0.45 })
    const fangs = new THREE.Group()
    fangs.position.set(...snake.fangRoot)
    fangs.add(new THREE.Mesh(snake.fangs, fangMaterial))
    attach[HEAD_BONE]!.add(fangs)
    // the tongue: drawn in behind the notch, slid out for a flick, waggling about the lips
    const tongueMaterial = new THREE.MeshStandardMaterial({ color: '#2a1420', roughness: 0.55, side: THREE.DoubleSide })
    const tonguePivot = new THREE.Group()
    const lips: V3 = [snake.tongueTip[0] + snake.tongueSpec.inside, snake.tongueTip[1], snake.tongueTip[2]]
    tonguePivot.position.set(...lips)
    const tongue = new THREE.Mesh(snake.tongue, tongueMaterial)
    tonguePivot.add(tongue)
    attach[HEAD_BONE]!.add(tonguePivot)
    // the egg: on the ground where the jaws will close round it (worked out from the eat clip on this rig), then riding
    // the lower jaw into the mouth
    const eggMaterial = new THREE.MeshStandardMaterial({ color: EGG.color, roughness: 0.85 })
    const egg = new THREE.Mesh(eggGeometry(hs), eggMaterial)
    const group = new THREE.Group()
    group.add(body, jaw, cheeks, egg, ...shells, ...flapMeshes)
    applyPose(bones, eatPose(EAT_EGG.reach, sp), sp)
    group.updateMatrixWorld(true)
    const floorAt = (slide: number, out: THREE.Vector3) => {
      out.set(snake.bite[0] - slide, snake.bite[1], snake.bite[2]).applyMatrix4(attach[JAW_BONE]!.matrixWorld)
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(attach[JAW_BONE]!.getWorldQuaternion(new THREE.Quaternion()))
      return out.addScaledVector(up, EGG.r * hs * 1.05)
    }
    const eggReach = floorAt(0, new THREE.Vector3())
    const eggGround = new THREE.Vector3(eggReach.x, EGG.r * hs, eggReach.z)
    const dispose = () => {
      skin.dispose()
      for (const m of [cheekMaterial, fangMaterial, tongueMaterial, eggMaterial]) m.dispose()
      egg.geometry.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, attach, headAttach: attach[HEAD_BONE]!, jawAttach: attach[JAW_BONE]!, cheeks, fangs, tonguePivot, tongue, egg, eggGround, eggReach, floorAt, bulge, dispose }
  }, [snake, sp, variant, paper, flaps, look, tileLook, eye, hs])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(
    () => () => {
      snake.body.dispose()
      snake.jaw.dispose()
      snake.cheeks.dispose()
      snake.fangs.dispose()
      snake.tongue.dispose()
    },
    [snake],
  )

  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.snake.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.snake.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const tmp = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion(), a: new THREE.Vector3(), q2: new THREE.Quaternion() }), [])
  // Each eye is hidden only once it has turned well away from the live camera, checked every frame (orbiting and head
  // turns never leave an eye missing); its lid goes with it (it's inside the eye's group).
  const updateEyes = (camera: THREE.Camera) => {
    const w = tmp
    rig.headAttach.getWorldQuaternion(w.q)
    snake.eyes.forEach((e, i) => {
      const g = eyeGroups.current[i]
      if (!g) return
      w.n.set(...e.n).applyQuaternion(w.q)
      w.p.set(...e.p).applyMatrix4(rig.headAttach.matrixWorld)
      w.to.copy(camera.position).sub(w.p).normalize()
      g.visible = w.to.dot(w.n) > EYE_HIDE
    })
  }
  const updateLids = (shut: number) => {
    for (const lid of lidGroups.current) if (lid) lid.rotation.x = LID_TURN.open + (LID_TURN.shut - LID_TURN.open) * shut
  }

  /** the egg: on the ground until the jaws come round it, scooped up onto the lower jaw's floor, then riding it into
   * the mouth until swallowed */
  const placeEgg = (clip: string, u: number, show: boolean) => {
    const e = rig.egg
    e.visible = show && clip === 'eat' && u < EAT_EGG.gone
    if (!e.visible) return
    const scoop = EAT_EGG.reach - 0.3
    if (u < scoop) {
      e.position.copy(rig.eggGround)
      e.quaternion.identity()
      return
    }
    if (u < EAT_EGG.reach) {
      const k = smooth(scoop, EAT_EGG.reach, u)
      e.position.copy(rig.eggGround).lerp(rig.eggReach, k)
      rig.jawAttach.getWorldQuaternion(tmp.q2)
      tmp.q.identity().slerp(tmp.q2, k)
      e.quaternion.copy(tmp.q)
      return
    }
    const k = smooth(EAT_EGG.reach, EAT_EGG.gone, u)
    rig.floorAt(EGG_SLIDE * hs * k, tmp.a)
    rig.group.worldToLocal(tmp.a)
    e.position.copy(tmp.a)
    rig.jawAttach.getWorldQuaternion(tmp.q2)
    rig.group.getWorldQuaternion(tmp.q)
    e.quaternion.copy(tmp.q.invert().multiply(tmp.q2))
  }

  /** the fangs: laid back inside the upper jaw, turned down as the jaw opens */
  const setFangs = (jaw: number) => {
    const F = snake.fang
    const k = smooth(0.12, 0.5, jaw)
    rig.fangs.visible = k > 0.01
    rig.fangs.rotation.z = F.folded + (F.open - F.folded) * k
  }

  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount: CobraAmount = { body: v.body ?? 1, head: v.head ?? 1, tongue: v.tongue ?? 1, hood: v.hood ?? 1, jaw: v.jaw ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? anim.clip : 'slither'
    const time = freeze ? (at ?? 0) : anim.time
    const still = freeze && at === undefined
    const pose = still ? displayPose(sp) : CLIPS[clip]!(time, sp, freeze ? COBRA_AMOUNT : amount)
    applyPose(rig.bones, pose, sp)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // blinking in every clip (and at ?at=, so a blink can be framed); the frozen display pose keeps them open
    updateLids(still ? 0 : blinkAt(time))
    setFangs(pose.jaw)
    rig.cheeks.visible = pose.jaw > 0.02
    rig.tonguePivot.visible = pose.tongue > 0.01
    rig.tongue.position.set(snake.tongueSpec.out * pose.tongue - snake.tongueSpec.inside, 0, 0)
    rig.tonguePivot.rotation.z = pose.flick
    rig.bulge.value.set(pose.bulge[0], pose.bulge[1], 0.1 * hs)
    placeEgg(clip, (time * (freeze ? 1 : amount.rate)) % EAT_EGG.period, !still)
  })

  return (
    <group position={cfg.snake.pos} rotation-y={cfg.snake.yaw}>
      <primitive object={rig.group} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig would strand the eyes on the old head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          snake.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh position={[cfg.shadow.c[0], 0.003, cfg.shadow.c[1]]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={cfg.shadow.size} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c3420" />
      </mesh>
    </group>
  )
}

/** Moves the camera to the view's lying or reared framing when the panel switches between a lying clip and a reared
 * one (only on the switch: orbiting stays free). */
function ClipFraming({ framings, view, anim, start }: { framings: Record<'reared' | 'lying', Record<CobraView, ViewConfig>>; view: CobraView; anim: AnimControls; start: boolean }) {
  const framed = useRef(start)
  useFrame((state) => {
    const lying = lyingClip(anim.clip)
    if (lying === framed.current) return
    framed.current = lying
    const f = framings[lying ? 'lying' : 'reared'][view]
    state.camera.position.set(...f.cam)
    const controls = state.controls as unknown as { target: THREE.Vector3; update: () => void } | null
    controls?.target.set(...f.target)
    controls?.update()
  })
  return null
}

export function CobraStage({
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
  view: CobraView
  variant: CobraVariant
  /** a variant picked in the panel (the route puts it in ?variant=) */
  onVariant: (v: CobraVariant) => void
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: CobraMesh
  knobs?: string
  /** the animation to start with (slither | idle | eat | coil | hood) */
  clip?: string
  at?: number
  cam?: string
  target?: string
}) {
  const variants = useMemo<AnimVariants>(
    () => ({ options: COBRA_VARIANTS, value: variant, onChange: (k) => onVariant(k as CobraVariant) }),
    [variant, onVariant],
  )
  const { controls: anim, panel } = useAnimControls(COBRA_ANIM, { hidden: freeze, clip, variants })
  // (framed for the clip it opens on; ClipFraming reframes when the panel switches between lying and reared clips)
  const startLying = lyingClip(anim.clip) && !(freeze && at === undefined)
  const framings = useMemo(() => {
    const sp = cobraSpine()
    return { reared: viewsOf(sp, false), lying: viewsOf(sp, true) }
  }, [])
  const views = startLying ? framings.lying : framings.reared
  const cfg = useMemo(() => {
    const v = (str: string | undefined) => {
      const n = str?.split(/[,_]/).map(Number)
      return n?.length === 3 && n.every(Number.isFinite) ? (n as V3) : null
    }
    const base = views[view]
    return { ...base, cam: v(cam) ?? base.cam, target: v(target) ?? base.target }
  }, [views, view, cam, target])
  const light = views[view].cam
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  const foxCfg = useMemo(() => {
    const p = cfg.fox ?? [0, 0, 0]
    const c: [number, number, number] = [cfg.cam[0] - p[0], cfg.cam[1] - p[1], cfg.cam[2] - p[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam: c }, paper, knobs)
  }, [cfg, paper, knobs])
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      {/* (not keyed by the variant: a recolour swaps the model inside the running canvas) */}
      <Canvas key={`${view}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 80 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[light[0] + 2, light[1] + 4, light[2] + 1]} intensity={2.1} />
        <CobraBody cfg={cfg} freeze={freeze} at={at} variant={variant} paper={paper} flaps={flaps ?? false} mesh={mesh} look={look} tileLook={tileLook} anim={anim} />
        {cfg.fox && (
          <group position={cfg.fox}>
            <Fox view="threequarter" cfg={foxCfg} outline={FOX_OUTLINE} paper={paper} flaps={paper !== 'strips'} />
          </group>
        )}
        <OrbitControls makeDefault target={cfg.target} enableDamping />
        {!cam && !target && !freeze && <ClipFraming framings={framings} view={view} anim={anim} start={startLying} />}
        <SceneStats controls={anim} />
      </Canvas>
      {panel}
    </div>
  )
}
