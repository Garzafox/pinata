// PROTOTYPE — la cascabel on a plain stage (?view=side|threequarter|front|withfox|top,
// ?clip=slither|idle|rattle|eat|coil|jump, ?freeze=1, ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and
// ?target=x,y,z: any camera), with the animation panel.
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
import {
  BARE_REGIONS,
  BONE_PARENT,
  BONES,
  type Cascabel,
  type CascabelAmount,
  type CascabelPose,
  EAT_EGG,
  EGG_SLIDE,
  FANG,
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
  jumpPose,
  rattlePose,
  slitherPose,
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
  side: { bg: BG, cam: [0.13, 2.68, 5.28], target: [0.07, 0.12, -0.18], fov: 32, snake: AT_ORIGIN, fox: null },
  threequarter: { bg: BG, cam: [3.1, 1.71, 2.86], target: [0.07, 0.16, -0.18], fov: 32, snake: AT_ORIGIN, fox: null },
  // head-on and a little above: the spade head, both eyes, the rattle raised behind
  front: { bg: BG, cam: [3.45, 0.7, 0.36], target: [0.4, 0.28, -0.15], fov: 30, snake: AT_ORIGIN, fox: null },
  top: { bg: BG, cam: [0.07, 6.0, 0.66], target: [0.07, 0, -0.18], fov: 34, snake: AT_ORIGIN, fox: null },
  withfox: {
    bg: '#cfe6c4',
    cam: [-0.6, 3.5, 10.6],
    target: [-0.6, 0.45, 0],
    fov: 34,
    snake: { pos: [1.35, 0, 0], yaw: 0 },
    fox: [-1.9, 0, 0],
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
 * coilPose / jumpPose). */
const CASCABEL_ANIM: AnimSpec = {
  pinata: 'cascabel',
  clips: [
    { key: 'slither', label: 'Slither (walk)' },
    { key: 'idle', label: 'Idle' },
    { key: 'rattle', label: 'Rattle (defend, strike)' },
    { key: 'eat', label: 'Eat (an egg)' },
    { key: 'coil', label: 'Coil up' },
    { key: 'jump', label: 'Jump' },
  ],
  duration: 10,
  channels: [
    // (in the coil: how far it winds, up to 1; the jump has no body amount)
    { key: 'body', label: 'Body', value: 1, only: ['slither', 'idle', 'rattle', 'eat', 'coil'] },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'tongue', label: 'Tongue', value: 1, only: ['slither', 'idle', 'coil', 'jump'] },
    { key: 'rattle', label: 'Rattle', value: 1, only: ['idle', 'rattle', 'coil', 'jump'] },
    { key: 'jaw', label: 'Jaw', value: 1, only: ['rattle', 'eat', 'jump'] },
    { key: 'hop', label: 'Jump height', value: 1, min: 0.3, max: 1.4, only: ['jump'] },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

type Clip = (t: number, sp: Spine, a: CascabelAmount | undefined) => CascabelPose
const CLIPS: Record<string, Clip> = { slither: slitherPose, idle: idlePose, rattle: rattlePose, eat: eatPose, coil: coilPose, jump: jumpPose }

/** the paper egg: its half length and radius */
const EGG = { len: 0.068, r: 0.047, color: '#fbf3e0' }
const smooth = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b)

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
}

function CascabelBody({ mesh, ...props }: BodyProps & { mesh: CascabelMesh }) {
  const snake = useBaked('cascabel', EYE_SCALE, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return snake ? <CascabelModel {...props} snake={snake} /> : null
}

function CascabelModel({ cfg, freeze, at, snake, paper, flaps, look, tileLook, anim }: BodyProps & { snake: Cascabel }) {
  const eye = EYE_STYLE
  const sp = snake.spine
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
  }, [snake, sp, paper, flaps, look, tileLook, eye])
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
    rig.floorAt(EGG_SLIDE * k, tmp.a)
    rig.group.worldToLocal(tmp.a)
    e.position.copy(tmp.a)
    rig.jawAttach.getWorldQuaternion(tmp.q2)
    rig.group.getWorldQuaternion(tmp.q)
    e.quaternion.copy(tmp.q.invert().multiply(tmp.q2))
  }

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount: CascabelAmount = { body: v.body ?? 1, head: v.head ?? 1, tongue: v.tongue ?? 1, rattle: v.rattle ?? 1, jaw: v.jaw ?? 1, rate: v.rate ?? 1, hop: v.hop ?? 1 }
    const clip = anim.clip in CLIPS ? anim.clip : 'slither'
    const time = freeze ? (at ?? 0) : anim.time
    const still = freeze && at === undefined
    const pose = still ? displayPose(sp) : CLIPS[clip]!(time, sp, freeze ? undefined : amount)
    applyPose(rig.bones, pose, sp)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // blinking in every clip (and at ?at=, so a blink can be framed); the frozen display pose keeps them open
    updateLids(still ? 0 : blinkAt(time))
    const fang = smooth(0.45, 1.15, pose.jaw)
    rig.fangs.visible = fang > 0.01
    rig.fangs.rotation.z = FANG.folded + (FANG.open - FANG.folded) * fang
    rig.cheeks.visible = pose.jaw > 0.02
    rig.tonguePivot.visible = pose.tongue > 0.01
    rig.tongue.position.set(TONGUE.out * pose.tongue - TONGUE.inside, 0, 0)
    rig.tonguePivot.rotation.z = pose.flick
    rig.bulge.value.set(pose.bulge[0], pose.bulge[1], 0.1)
    placeEgg(clip, (time * (freeze ? 1 : amount.rate)) % EAT_EGG.period, !still)
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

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
      <mesh ref={shadow} position={[0.07, 0.003, -0.18]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[3.9, 1.6]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#2c3420" />
      </mesh>
    </group>
  )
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
}) {
  const cfg = useMemo(() => {
    const v = (str: string | undefined) => {
      const n = str?.split(',').map(Number)
      return n?.length === 3 && n.every(Number.isFinite) ? (n as V3) : null
    }
    const base = VIEWS[view]
    return { ...base, cam: v(cam) ?? base.cam, target: v(target) ?? base.target }
  }, [view, cam, target])
  const { controls: anim, panel } = useAnimControls(CASCABEL_ANIM, { hidden: freeze, clip })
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
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <CascabelBody cfg={cfg} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} look={look} tileLook={tileLook} anim={anim} />
        {cfg.fox && (
          <group position={cfg.fox}>
            <Fox view="threequarter" cfg={foxCfg} outline={FOX_OUTLINE} paper={paper} flaps={paper !== 'strips'} />
          </group>
        )}
        <OrbitControls target={cfg.target} enableDamping />
        <SceneStats controls={anim} />
      </Canvas>
      {panel}
    </div>
  )
}
