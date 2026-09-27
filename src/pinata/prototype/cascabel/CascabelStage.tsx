// PROTOTYPE — la cascabel on a plain stage (?view=side|threequarter|front|withfox|top,
// ?clip=slither|idle|rattle|eat|coil|jump|spit, ?freeze=1, ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and
// ?target=x,y,z: any camera; ?variant=A|B|C: the jump's take), with the animation panel. The jump clip brings on the
// rat (./rata.ts), frames the views wider, and lays a soft shadow under each stretch of the body so the leap shows. The
// spit clip jets glossy toxic-green venom from the fang tips (drawn here: `Venom`), splatting on the ground.
// Same paper, lights and eye as the fox, the tiburón and the cocodrilo so they read as one world; it lies on the ground
// in a loose S, a soft shadow under it; `withfox` sets it beside the fox. ?paper=relief (default: the tile mosaic with
// per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts); ?flaps=1 adds sparse silhouette flaps on
// the back (default: off, the tiles read as scales). ?mesh=simple (default: the thinned body) | full.
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type OutlineFlapSettings, riggedFlaps } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileFrame, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { type AnimControls, type AnimSpec, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import { FOX_OUTLINE } from '../burro/BurroStage'
import { RAT_BARE, RAT_PIVOT } from './rata'
import {
  BARE_REGIONS,
  BONE_PARENT,
  CASCABEL_AMOUNT,
  BONES,
  type Cascabel,
  type CascabelAmount,
  type CascabelPose,
  EAT_EGG,
  EGG_SLIDE,
  FANG,
  RAT_DIST,
  SPIT_VENOM,
  HEAD_BONE,
  HEAD_INK,
  JAW_BONE,
  JAW_INK,
  MESH_SIMPLIFY,
  CASCABEL_PAPER,
  PALETTE,
  REGIONS,
  type SnakeTable,
  type Spine,
  TABLE_COLS,
  TONGUE,
  applyPose,
  blinkAt,
  coilPose,
  displayPose,
  eatPose,
  idlePose,
  type JumpVariant,
  jumpPose,
  ratPose,
  rattlePose,
  slitherPose,
  spitPose,
} from './cascabel'
import s from './Cascabel.module.css'

export type CascabelView = 'side' | 'threequarter' | 'front' | 'withfox' | 'top'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the cascabel lies (world) and its heading (rad about y; 0 = snout toward +x) */
  snake: { pos: V3; yaw: number }
  fox: V3 | null
  /** the jump clip's framing (wider: the coil, the leap, the rat and where it's knocked to) */
  jump?: { cam: V3; target: V3 }
  /** the spit clip's framing (the reared head and the venom's whole arc, out ahead of the snout) */
  spit?: { cam: V3; target: V3 }
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

/** the eyes' size (a builder argument: the sockets grow with it) */
const EYE_SCALE = 0.39
const hex = (c: [number, number, number]) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`

/** The eyes: a predator's, small and cool: a gold iris filling the eye (no white), a vertical slit pupil, one slim dark
 * rim, a level brow lid in the head's colour over the top fifth (the hooded look), looking where it goes. Merged, half
 * detail, front halves only; the lids move (blinks). */
const EYE_STYLE: EyeStyle = {
  scale: EYE_SCALE,
  mound: false,
  iris: 0.9,
  rim: 'pink',
  gaze: 'forward',
  rimColors: ['#2a1a14', '#f59cc8'],
  rimTube: 0.0055,
  rimRadius: 0.061,
  innerTube: 0,
  irisColor: '#e8a818',
  ball: '#b87812',
  pupil: 0.26,
  pupilAspect: 3.3,
  pupilLift: 0.014,
  slide: 0.25,
  lid: { color: hex(PALETTE.back), cover: 0.25, depth: 1 },
  detail: 0.5,
  front: true,
  merge: true,
}
/** an eye shows while its facing · the direction to the camera is above this (set on the head's sides, turned forward:
 * both show head-on, and over the flat top from above) */
const EYE_HIDE = -0.35
/** the blink: the lid's turn open (as drawn, over the top fifth) and shut (over the whole front) */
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

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }
/** a pale sage: the sand and cream need a tinted background */
const BG = '#e2eed6'

/** The views, framed on the display pose (its S from x −1.41 to the snout at 1.55, z −0.57 … 0.21: see DISPLAY in
 * ./cascabel.ts); round 1's shorter body pulled back ~1.2× to fit the longer one. */
const VIEWS: Record<CascabelView, ViewConfig> = {
  // from its left and well above, so the S on the ground shows (a pure side view flattens it into a line)
  side: { bg: BG, cam: [0.13, 2.68, 5.28], target: [0.07, 0.12, -0.18], fov: 32, snake: AT_ORIGIN, fox: null, jump: { cam: [0.2, 3.5, 9.0], target: [0.2, 0.7, -0.16] }, spit: { cam: [0.9, 2.3, 7.6], target: [0.9, 0.42, -0.1] } },
  threequarter: { bg: BG, cam: [3.1, 1.71, 2.86], target: [0.07, 0.16, -0.18], fov: 32, snake: AT_ORIGIN, fox: null, jump: { cam: [3.7, 3.9, 8.3], target: [0.55, 0.78, -0.16] }, spit: { cam: [4.6, 2.3, 4.9], target: [1.3, 0.4, -0.2] } },
  // head-on and a little above: the spade head, both eyes, the rattle raised behind (the jump: from beside the rat)
  front: { bg: BG, cam: [3.45, 0.7, 0.36], target: [0.4, 0.28, -0.15], fov: 30, snake: AT_ORIGIN, fox: null, jump: { cam: [3.9, 1.3, 4.6], target: [0.5, 0.45, -0.16] }, spit: { cam: [5.2, 1.0, 1.4], target: [1.3, 0.45, -0.15] } },
  top: { bg: BG, cam: [0.07, 6.0, 0.66], target: [0.07, 0, -0.18], fov: 34, snake: AT_ORIGIN, fox: null, jump: { cam: [0.15, 9.4, 1.0], target: [0.15, 0, -0.16] }, spit: { cam: [1.0, 7.0, 0.8], target: [1.0, 0, -0.16] } },
  withfox: {
    bg: '#cfe6c4',
    cam: [-0.75, 3.5, 10.6],
    target: [-0.75, 0.45, 0],
    fov: 34,
    snake: { pos: [1.35, 0, 0], yaw: 0 },
    fox: [-2.75, 0, 0],
    jump: { cam: [0.3, 4.2, 13.4], target: [0.3, 0.55, 0] },
    spit: { cam: [0.4, 3.6, 11.4], target: [0.4, 0.5, 0] },
  },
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
 * The body's scales: tileMaterial's paper rows round the tube, with each row's tile count and each tile's colour read
 * from the pattern table (see SnakeTable in ./cascabel.ts; a byte texture, one texel per tile), and every other row
 * shifted half a tile (a brick bond, like scales), so the diamonds, chevrons and rings step tile by tile in the body's
 * own frame. With `bulge`, the swallowed egg's swelling: the rest-pose vertices pushed out along their normals round a
 * point on the spine before skinning (the paper, laid on the rest pose before it, stays glued).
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
    if (!f.includes(FRAME_N) || !f.includes(FRAME_X) || !f.includes(FRAME_ID)) console.error('[cascabel] the paper frame shader changed: snakePaper no longer applies')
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
function snakeSkin(snake: Cascabel, paper: PaperMode, strips: StripLook, tiles: TileLook, eye: EyeStyle, bulge: { value: THREE.Vector3 }) {
  const P = CASCABEL_PAPER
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

/** The animation panel: which clip, and how much of each motion (see slitherPose / idlePose / rattlePose / eatPose /
 * coilPose / jumpPose / spitPose). */
const CASCABEL_ANIM: AnimSpec = {
  pinata: 'cascabel',
  clips: [
    { key: 'slither', label: 'Slither (walk)' },
    { key: 'idle', label: 'Idle' },
    { key: 'rattle', label: 'Rattle (defend, strike)' },
    { key: 'eat', label: 'Eat (an egg)' },
    { key: 'coil', label: 'Coil up' },
    { key: 'jump', label: 'Jump' },
    { key: 'spit', label: 'Spit venom' },
  ],
  duration: 10,
  channels: [
    // (in the coil: how far it winds, up to 1; the jump has no body amount)
    { key: 'body', label: 'Body', value: 1, only: ['slither', 'idle', 'rattle', 'eat', 'coil', 'spit'] },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'tongue', label: 'Tongue', value: 1, only: ['slither', 'idle', 'coil', 'jump', 'spit'] },
    { key: 'rattle', label: 'Rattle', value: 1, only: ['idle', 'rattle', 'coil', 'jump', 'spit'] },
    { key: 'jaw', label: 'Jaw', value: 1, only: ['rattle', 'eat', 'jump', 'spit'] },
    { key: 'venom', label: 'Venom reach', value: 1, min: 0.5, max: 1.5, only: ['spit'] },
    { key: 'hop', label: 'Jump height', value: 1, min: 0.3, max: 1.4, only: ['jump'] },
    { key: 'rat', label: 'Enemy distance', value: RAT_DIST, min: 1.7, max: 2.5, only: ['jump'] },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

type Clip = (t: number, sp: Spine, a: CascabelAmount | undefined, v: JumpVariant) => CascabelPose
const CLIPS: Record<string, Clip> = { slither: slitherPose, idle: idlePose, rattle: rattlePose, eat: eatPose, coil: coilPose, jump: jumpPose, spit: spitPose }

/** The rat's eyes: small and cool, a pale sour-green iris, heavy fur lids slanted into a frown, a lower lid pushed up:
 * the sour look. Merged, half detail. */
const RAT_EYE: EyeStyle = {
  scale: 0.52,
  mound: false,
  iris: 0.78,
  rim: 'pink',
  gaze: 'forward',
  rimColors: ['#3a2c4a', '#f0b8c8'],
  rimTube: 0.008,
  rimRadius: 0.064,
  innerTube: 0,
  irisColor: '#c2d23c',
  ball: '#f6f2e2',
  pupil: 0.36,
  pupilLift: 0.014,
  lid: { color: '#8a7ea6', cover: 0.5, tilt: 0.38, depth: 1 },
  lowerLid: { color: '#8a7ea6', cover: 0.2, depth: 1 },
  detail: 0.5,
  front: true,
  merge: true,
}
/** the soft shadows laid under the body in the jump: one per SHADOW_STEP chain points, shrinking as it rises */
const SHADOW_STEP = 2

/** the paper egg: its half length and radius */
const EGG = { len: 0.068, r: 0.047, color: '#fbf3e0' }
const smooth = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b)

/** The spit's venom: `drops` per fang leaving over SPIT_VENOM.spray at `speed` (model units/s) along the head's heading,
 * `up` of that rising, the two streams drawn together by `converge` (1/s) and fanned by `spread`, falling under `g`; each
 * drop a glossy green bead of radius `r` drawn out along its flight (`stretch` per unit/s), a flat splat of radius
 * `splat` where it lands. The speed beats by `pulse` (the venom comes in squirts). `samples`: the fang tips worked out at that
 * many moments across the spray. */
const VENOM = { drops: 56, speed: 3.1, up: 0.2, converge: 0.9, spread: 0.03, pulse: 0.1, g: 8, r: 0.019, stretch: 0.55, splat: 0.04, samples: 9, color: '#5cc41e' }
/** a fixed pseudo-random number in [0, 1) for seed n (the drops' jitter, the same every cycle) */
const rnd = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}
const X_AXIS = new THREE.Vector3(1, 0, 0)
const UP_AXIS = new THREE.Vector3(0, 1, 0)

function eggGeometry() {
  const pts: THREE.Vector2[] = []
  for (let i = 0; i <= 16; i++) {
    const t = i / 16
    const y = -EGG.len + 2 * EGG.len * t
    // a little fuller toward the blunt end
    const r = i === 0 || i === 16 ? 0 : EGG.r * Math.sqrt(Math.max(0, 1 - (y / EGG.len) ** 2)) * (1 - 0.1 * (y / EGG.len))
    pts.push(new THREE.Vector2(r, y))
  }
  const g = new THREE.LatheGeometry(pts, 18)
  // lying along x
  g.rotateZ(-Math.PI / 2)
  return g
}

export type CascabelMesh = 'simple' | 'full'

interface BodyProps {
  cfg: ViewConfig
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
  variant: JumpVariant
}

function CascabelBody({ mesh, ...props }: BodyProps & { mesh: CascabelMesh }) {
  const snake = useBaked('cascabel', EYE_SCALE, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return snake ? <CascabelModel {...props} snake={snake} /> : null
}

function CascabelModel({ cfg, freeze, at, snake, paper, flaps, look, tileLook, anim, variant }: BodyProps & { snake: Cascabel }) {
  const eye = EYE_STYLE
  const sp = snake.spine
  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])
  const rig = useMemo(() => {
    const bulge = { value: new THREE.Vector3(0, 0, 0.1) }
    const skin = snakeSkin(snake, paper, look, tileLook, eye, bulge)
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
    // the fangs: folded back inside the upper jaw, turned out about their root line as the jaw opens
    const fangMaterial = new THREE.MeshStandardMaterial({ color: '#fdfaf2', roughness: 0.45 })
    const fangs = new THREE.Group()
    fangs.position.set(...snake.fangRoot)
    fangs.add(new THREE.Mesh(snake.fangs, fangMaterial))
    attach[HEAD_BONE]!.add(fangs)
    // the tongue: drawn in behind the notch, slid out for a flick, waggling about the lips
    const tongueMaterial = new THREE.MeshStandardMaterial({ color: '#c41c42', roughness: 0.55, side: THREE.DoubleSide })
    const tonguePivot = new THREE.Group()
    const lips: V3 = [snake.tongueTip[0] + TONGUE.inside, snake.tongueTip[1], snake.tongueTip[2]]
    tonguePivot.position.set(...lips)
    const tongue = new THREE.Mesh(snake.tongue, tongueMaterial)
    tonguePivot.add(tongue)
    attach[HEAD_BONE]!.add(tonguePivot)
    // the egg: on the ground where the jaws will close round it (worked out from the eat clip on this rig), then riding
    // the lower jaw into the mouth
    const eggMaterial = new THREE.MeshStandardMaterial({ color: EGG.color, roughness: 0.85 })
    const egg = new THREE.Mesh(eggGeometry(), eggMaterial)
    const group = new THREE.Group()
    group.add(body, jaw, cheeks, egg, ...shells, ...flapMeshes)
    applyPose(bones, eatPose(EAT_EGG.reach, sp), sp)
    group.updateMatrixWorld(true)
    const floorAt = (slide: number, out: THREE.Vector3) => {
      out.set(snake.bite[0] - slide, snake.bite[1], snake.bite[2]).applyMatrix4(attach[JAW_BONE]!.matrixWorld)
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(attach[JAW_BONE]!.getWorldQuaternion(new THREE.Quaternion()))
      return out.addScaledVector(up, EGG.r * 1.05)
    }
    const eggReach = floorAt(0, new THREE.Vector3())
    const eggGround = new THREE.Vector3(eggReach.x, EGG.r, eggReach.z)
    // the rat (the jump's): turned and tumbled about its pivot, squashed by its root's scale
    const R = snake.rat
    const ratSkin = tileMaterial(R.tiles, tileLook, R.paper, { bare: RAT_BARE })
    const ratRoot = new THREE.Group()
    const ratInner = new THREE.Group()
    ratInner.position.set(-RAT_PIVOT[0], -RAT_PIVOT[1], -RAT_PIVOT[2])
    ratInner.add(new THREE.Mesh(R.body, ratSkin.material))
    ratRoot.add(ratInner)
    ratRoot.rotation.order = 'YZX'
    // the jump's shadows: soft discs under the body (one draw call) and one under the rat
    const shadowMaterial = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.2, depthWrite: false, color: '#2c3420' })
    const disc = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
    const nShadow = Math.ceil(sp.chain.length / SHADOW_STEP)
    const shadows = new THREE.InstancedMesh(disc, shadowMaterial, nShadow)
    shadows.frustumCulled = false
    const ratShadow = new THREE.Mesh(disc, shadowMaterial)
    // the spit's venom: every drop and splat one glossy green bead, instanced (one draw call)
    const venomGeometry = new THREE.IcosahedronGeometry(1, 2)
    const venomMaterial = new THREE.MeshStandardMaterial({ color: VENOM.color, roughness: 0.12, metalness: 0.2 })
    const venom = new THREE.InstancedMesh(venomGeometry, venomMaterial, 2 * VENOM.drops)
    venom.frustumCulled = false
    venom.count = 0
    group.add(venom)
    const dispose = () => {
      skin.dispose()
      for (const m of [cheekMaterial, fangMaterial, tongueMaterial, eggMaterial, ratSkin.material, shadowMaterial]) m.dispose()
      ratSkin.texture.dispose()
      disc.dispose()
      shadows.dispose()
      venomGeometry.dispose()
      venomMaterial.dispose()
      venom.dispose()
      egg.geometry.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, attach, headAttach: attach[HEAD_BONE]!, jawAttach: attach[JAW_BONE]!, cheeks, fangs, tonguePivot, tongue, egg, eggGround, eggReach, floorAt, bulge, ratRoot, ratInner, shadows, ratShadow, venom, dispose }
  }, [snake, sp, paper, flaps, look, tileLook, eye, shadowTex])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(
    () => () => {
      snake.body.dispose()
      snake.jaw.dispose()
      snake.cheeks.dispose()
      snake.fangs.dispose()
      snake.tongue.dispose()
      snake.rat.body.dispose()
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
    rig.floorAt(EGG_SLIDE * k, tmp.a)
    rig.group.worldToLocal(tmp.a)
    e.position.copy(tmp.a)
    rig.jawAttach.getWorldQuaternion(tmp.q2)
    rig.group.getWorldQuaternion(tmp.q)
    e.quaternion.copy(tmp.q.invert().multiply(tmp.q2))
  }

  const shadow = useRef<THREE.Mesh>(null)
  const [tmpM, tmpV, tmpQ, tmpS] = useMemo(() => [new THREE.Matrix4(), new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3()] as const, [])
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount: CascabelAmount = { body: v.body ?? 1, head: v.head ?? 1, tongue: v.tongue ?? 1, rattle: v.rattle ?? 1, jaw: v.jaw ?? 1, rate: v.rate ?? 1, hop: v.hop ?? 1, rat: v.rat ?? RAT_DIST, venom: v.venom ?? 1 }
    const clip = anim.clip in CLIPS ? anim.clip : 'slither'
    const time = freeze ? (at ?? 0) : anim.time
    const still = freeze && at === undefined
    const spit = clip === 'spit' && !still
    if (spit) aimMuzzle(freeze ? CASCABEL_AMOUNT : amount)
    const pose = still ? displayPose(sp) : CLIPS[clip]!(time, sp, freeze ? undefined : amount, variant)
    applyPose(rig.bones, pose, sp)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // blinking in every clip (and at ?at=, so a blink can be framed); the frozen display pose keeps them open
    updateLids(still ? 0 : blinkAt(time))
    setFangs(pose.jaw)
    rig.cheeks.visible = pose.jaw > 0.02
    rig.tonguePivot.visible = pose.tongue > 0.01
    rig.tongue.position.set(TONGUE.out * pose.tongue - TONGUE.inside, 0, 0)
    rig.tonguePivot.rotation.z = pose.flick
    rig.bulge.value.set(pose.bulge[0], pose.bulge[1], 0.1)
    placeEgg(clip, (time * (freeze ? 1 : amount.rate)) % EAT_EGG.period, !still)
    placeRat(clip === 'jump' && !still, time, freeze ? undefined : amount, pose)
    placeVenom(spit, (time * (freeze ? 1 : amount.rate)) % SPIT_VENOM.period, freeze ? 1 : amount.venom)
  })

  /** the fangs: folded back inside the upper jaw, swung out as the jaw opens past halfway */
  const setFangs = (jaw: number) => {
    const fang = smooth(0.45, 1.15, jaw)
    rig.fangs.visible = fang > 0.01
    rig.fangs.rotation.z = FANG.folded + (FANG.open - FANG.folded) * fang
  }

  /** The fang tips (in the rig group's space) and the head's heading on the ground, at VENOM.samples moments across the
   * spray: the spit clip posed at each, read off the rig. Worked out again only when the amounts that move the head
   * change, so each drop flies from where its fang was when it left, and ?freeze=1&at= frames any moment. */
  const muzzle = useRef<{ key: string; tips: [THREE.Vector3, THREE.Vector3][]; dirs: THREE.Vector3[] }>({ key: '', tips: [], dirs: [] })
  const aimMuzzle = (a: CascabelAmount) => {
    const key = [a.body, a.head, a.jaw, a.rattle, a.tongue].join()
    const m = muzzle.current
    if (m.key === key && m.tips.length) return
    m.key = key
    m.tips = []
    m.dirs = []
    const [s0, s1] = SPIT_VENOM.spray
    for (let i = 0; i < VENOM.samples; i++) {
      const pose = spitPose(s0 + ((s1 - s0) * i) / (VENOM.samples - 1), sp, { ...a, rate: 1 })
      applyPose(rig.bones, pose, sp)
      setFangs(pose.jaw)
      rig.group.updateMatrixWorld(true)
      const tip = (side: number) => rig.group.worldToLocal(rig.fangs.localToWorld(new THREE.Vector3(-FANG.curve, -FANG.len, side * FANG.out)))
      m.tips.push([tip(1), tip(-1)])
      rig.headAttach.getWorldQuaternion(tmp.q)
      rig.group.getWorldQuaternion(tmp.q2)
      const d = X_AXIS.clone().applyQuaternion(tmp.q).applyQuaternion(tmp.q2.invert())
      m.dirs.push(d.setY(0).normalize())
    }
  }

  /** The venom `u` s into the spit cycle: each drop leaves its fang tip at its moment in the spray and flies a parabola,
   * a bead drawn out along its path, until it meets the ground and spreads into a splat; the splats fade by the cycle's
   * end. `reach` scales the flight's length. */
  const placeVenom = (on: boolean, u: number, reach: number) => {
    const V = rig.venom
    V.visible = on
    if (!on) return
    const { tips, dirs } = muzzle.current
    const [s0, s1] = SPIT_VENOM.spray
    const speed = VENOM.speed * Math.sqrt(reach)
    const fade = 1 - smooth(SPIT_VENOM.fade, SPIT_VENOM.period, u)
    const p = tmpV
    const vel = new THREE.Vector3()
    let n = 0
    for (let f = 0; f < 2; f++)
      for (let k = 0; k < VENOM.drops; k++) {
        const seed = f * 131 + k
        const born = s0 + ((s1 - s0) * (k + 0.6 * rnd(seed))) / VENOM.drops
        const age = u - born
        if (age < 0) continue
        // where its fang was and where the head pointed when it left
        const x = ((born - s0) / (s1 - s0)) * (VENOM.samples - 1)
        const i = Math.min(VENOM.samples - 2, Math.floor(x))
        const w = x - i
        const p0 = p.copy(tips[i]![f]!).lerp(tips[i + 1]![f]!, w)
        const d = tmpS.copy(dirs[i]!).lerp(dirs[i + 1]!, w).normalize()
        const mid = tips[i]![0]!.clone().lerp(tips[i]![1]!, 0.5)
        const sp0 = speed * (1 + 0.08 * (rnd(seed + 0.5) - 0.5) + VENOM.pulse * Math.sin(2 * Math.PI * 7 * (born - s0)))
        const side = VENOM.spread * speed * (rnd(seed + 0.25) - 0.5) * 2
        vel.set(d.x * sp0 - d.z * side, VENOM.up * sp0 * (1 + 0.3 * (rnd(seed + 0.75) - 0.5)), d.z * sp0 + d.x * side)
        vel.x += (mid.x - p0.x) * VENOM.converge
        vel.z += (mid.z - p0.z) * VENOM.converge
        // the drops thin toward the stream's end
        const r = VENOM.r * (1.15 - 0.55 * (k / VENOM.drops)) * (0.8 + 0.4 * rnd(seed + 0.9))
        const hit = (vel.y + Math.sqrt(vel.y * vel.y + 2 * VENOM.g * Math.max(0, p0.y))) / VENOM.g
        if (age < hit) {
          p0.addScaledVector(vel, age)
          p0.y -= 0.5 * VENOM.g * age * age
          vel.y -= VENOM.g * age
          const len = 1 + VENOM.stretch * vel.length()
          tmpQ.setFromUnitVectors(X_AXIS, vel.normalize())
          tmpM.compose(p0, tmpQ, new THREE.Vector3(r * len, r, r))
        } else {
          p0.addScaledVector(vel, hit)
          p0.y = 0.002
          const size = VENOM.splat * (0.7 + 0.6 * rnd(seed + 0.1)) * (r / VENOM.r) * smooth(0, 0.08, age - hit) * fade
          if (size < 1e-4) continue
          tmpQ.setFromAxisAngle(UP_AXIS, 2 * Math.PI * rnd(seed + 0.3))
          tmpM.compose(p0, tmpQ, new THREE.Vector3(size * 1.25, size * 0.16, size * 0.85))
        }
        V.setMatrixAt(n++, tmpM)
      }
    V.count = n
    V.instanceMatrix.needsUpdate = true
  }

  /** the jump's rat and shadows: the rat where ratPose has it, a soft disc under each stretch of the body (smaller and
   * fainter as it rises) and one under the rat; the big still shadow otherwise */
  const placeRat = (jump: boolean, time: number, amount: CascabelAmount | undefined, pose: CascabelPose) => {
    rig.ratRoot.visible = rig.shadows.visible = rig.ratShadow.visible = jump
    if (shadow.current) shadow.current.visible = !jump
    if (!jump) return
    const r = ratPose(time, amount, variant)
    rig.ratRoot.position.set(...r.pos)
    rig.ratRoot.rotation.set(r.roll, r.yaw, r.flip)
    rig.ratRoot.scale.set(1 / Math.sqrt(r.squash), r.squash, 1 / Math.sqrt(r.squash))
    const size = (h: number) => 1 / (1 + 1.6 * Math.max(0, h))
    const k = size(r.pos[1] - RAT_PIVOT[1])
    rig.ratShadow.position.set(r.pos[0], 0.004, r.pos[2])
    rig.ratShadow.scale.set(0.9 * k, 1, 0.6 * k)
    const P = pose.path
    for (let j = 0; j < rig.shadows.count; j++) {
      const i = Math.min(P.length - 1, j * SHADOW_STEP)
      const p = P[i]!
      const h = p[1] - sp.chain[i]![1]
      const w = (sp.chain[i]![1] / 0.704) * 3.4 * size(h)
      tmpM.compose(tmpV.set(p[0], 0.003 + 0.0002 * j, p[2]), tmpQ.identity(), tmpS.set(w, 1, w))
      rig.shadows.setMatrixAt(j, tmpM)
    }
    rig.shadows.instanceMatrix.needsUpdate = true
  }

  return (
    <group position={cfg.snake.pos} rotation-y={cfg.snake.yaw}>
      <primitive object={rig.group} />
      <primitive object={rig.ratRoot} />
      <primitive object={rig.shadows} />
      <primitive object={rig.ratShadow} />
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
        {createPortal(
          snake.rat.eyes.map((e, i) => <Eye key={i} e={e} cam={camLocal} style={RAT_EYE} />),
          rig.ratInner,
        )}
      </Fragment>
      <mesh ref={shadow} position={[0.07, 0.003, -0.18]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[3.9, 1.6]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c3420" />
      </mesh>
    </group>
  )
}

/** the view's own framing for a clip (the jump's, the spit's), if it has one */
const framingOf = (view: ViewConfig, clip: string) => (clip === 'jump' || clip === 'spit' ? view[clip] : undefined)

/** Moves the camera to the view's framing for the clip when the panel switches to the jump or the spit, and back when it
 * leaves it (only on the switch: orbiting stays free). */
function ClipFraming({ view, anim, start }: { view: ViewConfig; anim: AnimControls; start: string }) {
  const framed = useRef(start)
  useFrame((state) => {
    const key = framingOf(view, anim.clip) ? anim.clip : ''
    if (key === framed.current) return
    framed.current = key
    const f = framingOf(view, key) ?? view
    state.camera.position.set(...f.cam)
    const controls = state.controls as unknown as { target: THREE.Vector3; update: () => void } | null
    controls?.target.set(...f.target)
    controls?.update()
  })
  return null
}

export function CascabelStage({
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
  variant = 'A',
}: {
  view: CascabelView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: CascabelMesh
  knobs?: string
  /** the animation to start with (slither | idle | rattle | eat | coil | jump) */
  clip?: string
  at?: number
  cam?: string
  target?: string
  /** the jump's take */
  variant?: JumpVariant
}) {
  const { controls: anim, panel } = useAnimControls(CASCABEL_ANIM, { hidden: freeze, clip })
  // (framed for the clip it opens on; ClipFraming reframes when the panel switches into or out of the jump or the spit)
  const startClip = framingOf(VIEWS[view], anim.clip) ? anim.clip : ''
  const cfg = useMemo(() => {
    const v = (str: string | undefined) => {
      const n = str?.split(',').map(Number)
      return n?.length === 3 && n.every(Number.isFinite) ? (n as V3) : null
    }
    const base = VIEWS[view]
    const f = framingOf(base, startClip) ?? base
    return { ...base, cam: v(cam) ?? f.cam, target: v(target) ?? f.target }
  }, [view, cam, target, startClip])
  const light = VIEWS[view].cam
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  const foxCfg = useMemo(() => {
    const p = cfg.fox ?? [0, 0, 0]
    const c: [number, number, number] = [cfg.cam[0] - p[0], cfg.cam[1] - p[1], cfg.cam[2] - p[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam: c }, paper, knobs)
  }, [cfg, paper, knobs])
  const showFlaps = flaps ?? false
  return (
    <div className={s.page} style={{ background: cfg.bg }}>
      <Canvas key={`${view}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[light[0] + 2, light[1] + 4, light[2] + 1]} intensity={2.1} />
        <CascabelBody cfg={cfg} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} look={look} tileLook={tileLook} anim={anim} variant={variant} />
        {cfg.fox && (
          <group position={cfg.fox}>
            <Fox view="threequarter" cfg={foxCfg} outline={FOX_OUTLINE} paper={paper} flaps={paper !== 'strips'} />
          </group>
        )}
        <OrbitControls makeDefault target={cfg.target} enableDamping />
        {!cam && !target && <ClipFraming view={VIEWS[view]} anim={anim} start={startClip} />}
        <SceneStats controls={anim} />
      </Canvas>
      {panel}
    </div>
  )
}
