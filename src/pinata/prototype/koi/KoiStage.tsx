// PROTOTYPE — el koi on a plain stage (?view=side|threequarter|front|top|withfox|face,
// ?clip=swim|idle|eat|leap, ?freeze=1, ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and
// ?target=x,y,z: any camera), with the animation panel.
// Same paper, lights and eye as the fox, the colibrí and the tiburón so they read as one world; it swims in the garden
// air, a soft shadow on the ground under it; `withfox` sets it beside the fox, `top` looks down on it from a little
// behind (the way koi are judged). ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic)
// | strips (../paper/stripPaper.ts); ?flaps=1|0 turns the silhouette flaps on or off (default: on, except with
// strips). ?mesh=simple (default: the thinned body) | full.
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type OutlineFlapSettings, riggedFlaps } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { type AnimControls, type AnimSpec, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import { FOX_OUTLINE } from '../burro/BurroStage'
import {
  BARE_REGIONS,
  BONE_PARENT,
  BONES,
  EAT_PELLETS,
  FROZEN,
  type Band,
  type GillSpec,
  HEAD_BONE,
  HEAD_INK,
  JAW_BONE,
  JAW_INK,
  KOI_PAPER,
  type Koi,
  MESH_SIMPLIFY,
  REGIONS,
  SNOUT_BONE,
  TILE_H,
  applyPose,
  blinkAt,
  eatPose,
  idlePose,
  leapPose,
  swimPose,
} from './koi'
import s from './Koi.module.css'

export type KoiView = 'side' | 'threequarter' | 'front' | 'top' | 'withfox' | 'face'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where the koi swims (world) and its heading (rad about y; 0 = nose toward +x) */
  koi: { pos: V3; yaw: number }
  fox: V3 | null
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

/**
 * The eyes: medium, round and calm — a dark iris filling most of the eyeball, one slim plum rim, looking where it swims
 * with a small slide; the upper lid in the face's white, tucked up out of sight at rest, comes down to blink. Merged,
 * half detail, front halves only.
 */
const eyeStyle = (scale: number): EyeStyle => ({
  scale,
  mound: false,
  iris: 0.8,
  rim: 'pink',
  gaze: 'forward',
  rimColors: ['#3a2430', '#f4b0b8'],
  rimTube: 0.0042,
  rimRadius: 0.06,
  innerTube: 0,
  irisColor: '#2a1c16',
  pupil: 0.58,
  slide: 0.35,
  // (full depth: flattened, a lid sits inside the eyeball and never shows)
  lid: { color: '#fbf5e9', cover: 0.12, depth: 1 },
  detail: 0.5,
  front: true,
  merge: true,
})
/** the eye size */
const EYE_SCALE = 1.12
/** the upper lids' turn (rad): tucked up at rest, down over the eye shut */
const LID_TURN = { open: -0.45, shut: 1.4 }

/** an eye shows while its facing · the direction to the camera is above this (set on the head's sides, it still shows
 * from the front and from above) */
const EYE_HIDE = -0.3
/** a membrane at the mouth's corner shows only while the camera isn't on its side (see the cocodrilo's CHEEK_HIDE) */
const CHEEK_HIDE = 0.15
/** the gill cover's line and the fin rays' ink */
const GILL_INK = '#6a3040'
const RAY = { width: 0.0032, dark: 0.4 }
/** how far the gill cover's edge flares back on a gulp (model units) */
const GILL_PULSE = 0.014

/** Square, tile-sized paper flaps at the silhouette only — sparse (see FLAP_KEEP in ./koi.ts). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }
/** a pond blue: the white body needs a tinted background */
const BG = '#c4e2ee'

const VIEWS: Record<KoiView, ViewConfig> = {
  side: { bg: BG, cam: [-0.14, 0.84, 7.1], target: [-0.16, 0.74, 0], fov: 30, koi: AT_ORIGIN, fox: null, headYaw: 0 },
  threequarter: { bg: BG, cam: [4.4, 2.3, 4.65], target: [-0.07, 0.7, 0], fov: 30, koi: AT_ORIGIN, fox: null, headYaw: 0 },
  // head-on from about the eye line, so both eyes and the mouth under the nose read
  front: { bg: BG, cam: [4.9, 0.84, 0], target: [0.4, 0.72, 0], fov: 30, koi: AT_ORIGIN, fox: null, headYaw: FROZEN.spine[0] },
  // from straight above, a little behind: the way koi are judged
  top: { bg: BG, cam: [-1.0, 7.1, 0.001], target: [-0.2, 0.74, 0], fov: 30, koi: AT_ORIGIN, fox: null, headYaw: 0 },
  face: { bg: BG, cam: [2.65, 1.02, 1.6], target: [1.0, 0.7, 0], fov: 30, koi: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: '#a8dbe6',
    cam: [0.3, 2.2, 9.9],
    target: [0.0, 0.7, 0],
    fov: 34,
    koi: { pos: [1.75, 0, 0], yaw: 0 },
    fox: [-1.7, 0, 0],
    headYaw: 0,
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

/**
 * The gill cover's edge and the fin rays, per fragment over the paper (the monarca's veins' idea): the rest-pose
 * position is exact per pixel, so the lines have smooth, even edges at any size, where tile-painted they'd step.
 * The gill cover's curve only where the body's `gill` attribute is on (the head's flanks, off the fins); its radius
 * grows by `pulse` on a gulp (set per frame). The rays where `ray` shows (the fins, away from the body): lines of
 * constant ray coordinate, `RAY.width` wide at the rays' spacing there, darkening the paper under them.
 */
function withLines(m: THREE.MeshStandardMaterial, g: GillSpec, relief: boolean, pulse: { value: number }) {
  const inner = m.onBeforeCompile
  const key = m.customProgramCacheKey
  m.onBeforeCompile = (shader, renderer) => {
    inner.call(m, shader, renderer)
    shader.uniforms.uGillA = { value: new THREE.Vector4(g.cx, g.cy, g.r, g.width) }
    shader.uniforms.uGillB = { value: new THREE.Vector2(g.from, g.to) }
    shader.uniforms.uGillPulse = pulse
    shader.uniforms.uGillInk = { value: new THREE.Color(GILL_INK) }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n        attribute float gill;\n        attribute vec3 ray;\n        varying float vGill;\n        varying vec3 vRay;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n        vGill = gill;\n        vRay = ray;`)
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\n        varying float vGill;\n        varying vec3 vRay;\n        uniform vec4 uGillA;\n        uniform vec2 uGillB;\n        uniform float uGillPulse;\n        uniform vec3 uGillInk;`,
      )
      .replace(
        '#include <alphamap_fragment>',
        `if (vGill > 0.01) {
          // (back, up) from the arc's centre
          vec2 d = vec2(uGillA.x - vObjPos.x, vObjPos.y - uGillA.y);
          float th = atan(d.y, d.x);
          float dd = abs(length(d) - uGillA.z - uGillPulse);
          float w = uGillA.w * smoothstep(uGillB.x, uGillB.x + 0.3, th) * smoothstep(uGillB.y, uGillB.y - 0.3, th);
          float aa = fwidth(dd) * 0.8 + 1e-5;
          float gm = (1.0 - smoothstep(w - aa, w + aa, dd)) * clamp(vGill, 0.0, 1.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, uGillInk, gm);
          inkMask = max(inkMask, gm);
          ${relief ? 'reliefN = normalize(mix(reliefN, normalize(vObjN), gm));' : ''}
        }
        if (vRay.z > 0.01) {
          float dr = abs(fract(vRay.x + 0.5) - 0.5) * vRay.y;
          float aa = fwidth(vRay.x) * vRay.y * 0.8 + 1e-5;
          float rm = (1.0 - smoothstep(${RAY.width.toFixed(4)} - aa, ${RAY.width.toFixed(4)} + aa, dr)) * clamp(vRay.z, 0.0, 1.0);
          diffuseColor.rgb *= 1.0 - ${RAY.dark.toFixed(2)} * rm;
        }
        #include <alphamap_fragment>`,
      )
  }
  m.customProgramCacheKey = () => `${key.call(m)}-koi-lines`
  return m
}

/**
 * The rings (see Band in ./koi.ts) on whole rows of tiles (the tiburón's): where a ring runs (and only on the torso
 * and the head, the vertex attribute `band`) the side plane's rows are turned to run along x, like the back's and the
 * belly's already do, and every row is one colour, so a ring's edges are straight row edges all round.
 */
function withBands(m: THREE.MeshStandardMaterial, bands: Band[]) {
  const inner = m.onBeforeCompile
  const key = m.customProgramCacheKey
  const n = bands.length
  m.onBeforeCompile = (shader, renderer) => {
    inner.call(m, shader, renderer)
    shader.uniforms.uBand = { value: bands.map((b) => new THREE.Vector4(b.rows[0] * TILE_H, b.rows[1] * TILE_H, REGIONS.indexOf(b.color), -1)) }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n        attribute float band;\n        varying float vBand;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n        vBand = band;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n        varying float vBand;\n        uniform vec4 uBand[${n}];`)
      .replace(
        'float v = 1.0 + (tileHash(tileId + 5.1)',
        `int bi = -1;
          for (int i = 0; i < ${n}; i++) if (vObjPos.x < uBand[i].x && vObjPos.x >= uBand[i].y) bi = i;
          if (bi >= 0 && vBand > 0.5) {
            // the planes again, the side plane's rows turned to run along x (its plane coordinates as (y, x))
            float bs = -1.0;
            for (int i = 0; i < 3; i++) {
              float a = float(i);
              vec2 uv = planeUv(a, vObjPos);
              if (i == 2) uv = uv.yx;
              vec2 f2; float w2; vec2 ctr2;
              vec2 ci2 = brickCell(uv, f2, w2, ctr2);
              float score = an[i] + (tileHash(vec4(ci2, a, 9.0)) - 0.5) * 0.3 + vPlaneBias[i];
              if (score > bs) { bs = score; ax = a; c = ci2; tf = f2; tw = w2; cc = i == 2 ? ctr2.yx : ctr2; }
            }
            na = ax == 0.0 ? on.x : ax == 1.0 ? on.y : on.z;
            vec4 B = uBand[0];
            for (int i = 0; i < ${n}; i++) if (i == bi) B = uBand[i];
            region = int(B.z + 0.5);
            tileId = vec4(c, ax + (na > 0.0 ? 10.0 : 13.0), float(region));
            tT = ax == 2.0 ? vec3(0.0, 1.0, 0.0) : ax == 1.0 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 0.0, 1.0);
            tB = ax == 0.0 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
          }
          float v = 1.0 + (tileHash(tileId + 5.1)`,
      )
  }
  m.customProgramCacheKey = () => `${key.call(m)}-bands${n}-${bands.map((b) => `${b.rows[0]}.${b.rows[1]}.${b.color}`).join('_')}`
  return m
}

/** The body paper: the tile mosaic (flat or with relief), or the strip paper with its shells. */
function koiSkin(koi: Koi, paper: PaperMode, strips: StripLook, tiles: TileLook, eye: EyeStyle, pulse: { value: number }) {
  if (paper === 'strips') {
    const keepOff = koi.eyes.map((e) => ({ p: e.p, r: 0.085 * eye.scale }))
    const p = stripPaper(koi.tiles, strips, KOI_PAPER(), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, jaw: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(koi.tiles, tiles, KOI_PAPER(), { bare: BARE, ink: HEAD_INK, shade: true, bias: true, line: true })
  withBands(withLines(material, koi.gill, (tiles.relief ?? 0) > 0, pulse), koi.bands)
  const jaw = tileMaterial(koi.tiles, tiles, KOI_PAPER(), { bare: BARE, ink: JAW_INK, shade: true, bias: true, line: true })
  return {
    material: material as THREE.Material,
    jaw: jaw.material as THREE.Material,
    shells: [] as THREE.Material[],
    dispose: () => {
      for (const m of [material, jaw.material]) m.dispose()
      for (const t of [texture, jaw.texture]) t.dispose()
    },
  }
}

/** The animation panel: which clip, and how much of each motion (see swimPose / idlePose / eatPose / leapPose). */
const KOI_ANIM: AnimSpec = {
  pinata: 'koi',
  clips: [
    { key: 'swim', label: 'Swim (cruise)' },
    { key: 'idle', label: 'Idle (hover)' },
    { key: 'eat', label: 'Eat (pellets)' },
    { key: 'leap', label: 'Leap (the waterfall)' },
  ],
  duration: 8,
  channels: [
    { key: 'tail', label: 'Tail sweep', value: 1 },
    { key: 'body', label: 'Body wave', value: 1 },
    { key: 'head', label: 'Head', value: 1 },
    { key: 'fins', label: 'Pectorals', value: 1 },
    { key: 'mouth', label: 'Mouth / gills', value: 1 },
    { key: 'bob', label: 'Bob / lift', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

/** the pellets: their size, colour, and where each floats (model units from the bite, rest frame: up and ahead, where
 * the mouth arrives as the koi rises and tilts its head up) */
const PELLET = {
  r: 0.028,
  color: '#d98a32',
  at: [
    [0.13, 0.28, 0.03],
    [0.26, 0.4, -0.11],
    [0.39, 0.25, 0.12],
  ] as V3[],
}

const CLIPS = { swim: swimPose, idle: idlePose, eat: eatPose, leap: leapPose } as const

export type KoiMesh = 'simple' | 'full'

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

function KoiBody({ mesh, ...props }: BodyProps & { mesh: KoiMesh }) {
  const koi = useBaked('koi', EYE_SCALE, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return koi ? <KoiModel {...props} koi={koi} /> : null
}

function KoiModel({ cfg, freeze, at, koi, paper, flaps, look, tileLook, anim }: BodyProps & { koi: Koi }) {
  const eye = useMemo(() => eyeStyle(EYE_SCALE), [])
  const rig = useMemo(() => {
    const pulse = { value: 0 }
    const skin = koiSkin(koi, paper, look, tileLook, eye, pulse)
    const bones = BONES.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = BONE_PARENT[i]!
      const pv = koi.pivots[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : koi.pivots[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(koi.body, skin.material)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    const shells = skin.shells.map((m) => {
      const sm = new THREE.SkinnedMesh(koi.body, m)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      return sm
    })
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const pv = koi.pivots[i]!
      g.position.set(-pv[0], -pv[1], -pv[2])
      bone.add(g)
      return g
    })
    // every bone's flaps in one mesh, each riding its bone
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: koi.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    const jaw = new THREE.SkinnedMesh(koi.jaw, skin.jaw)
    jaw.bind(skeleton, body.bindMatrix)
    jaw.frustumCulled = false
    const cheekMaterials = [0, 1].map(() => new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.FrontSide }))
    const cheeks = new THREE.SkinnedMesh(koi.cheeks, cheekMaterials)
    cheeks.bind(skeleton, body.bindMatrix)
    cheeks.frustumCulled = false
    // the pellets: small faceted paper balls, one instanced mesh
    const pelletGeo = new THREE.IcosahedronGeometry(PELLET.r, 1)
    const pelletMat = new THREE.MeshStandardMaterial({ color: PELLET.color, roughness: 0.85, flatShading: true })
    const pellets = new THREE.InstancedMesh(pelletGeo, pelletMat, PELLET.at.length)
    pellets.frustumCulled = false
    const group = new THREE.Group()
    group.add(body, jaw, cheeks, pellets, ...shells, ...flapMeshes)
    const dispose = () => {
      skin.dispose()
      for (const m of cheekMaterials) m.dispose()
      pelletGeo.dispose()
      pelletMat.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, headAttach: attach[HEAD_BONE]!, snoutAttach: attach[SNOUT_BONE]!, jawAttach: attach[JAW_BONE]!, pellets, cheekMaterials, pulse, dispose }
  }, [koi, paper, flaps, look, tileLook, eye])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(
    () => () => {
      koi.body.dispose()
      koi.jaw.dispose()
      koi.cheeks.dispose()
    },
    [koi],
  )

  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...cfg.koi.pos),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.koi.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  // the upper lids' pose groups (see LidRef), turned down over the eyes to blink
  const lidGroups = useRef<(THREE.Group | null)[]>([])
  const tmp = useMemo(
    () => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), side: new THREE.Vector3(), q: new THREE.Quaternion(), a: new THREE.Vector3(), b: new THREE.Vector3(), m: new THREE.Matrix4(), one: new THREE.Vector3(1, 1, 1), rot: new THREE.Quaternion() }),
    [],
  )
  // Each eye is hidden only once it has turned well away from the live camera, checked every frame (orbiting and
  // head turns never leave an eye missing); its lid goes with it (it's inside the eye's group). The far membrane
  // likewise.
  const updateEyes = (camera: THREE.Camera) => {
    const w = tmp
    rig.headAttach.getWorldQuaternion(w.q)
    koi.eyes.forEach((e, i) => {
      const g = eyeGroups.current[i]
      if (!g) return
      w.n.set(...e.n).applyQuaternion(w.q)
      w.p.set(...e.p).applyMatrix4(rig.headAttach.matrixWorld)
      w.to.copy(camera.position).sub(w.p).normalize()
      g.visible = w.to.dot(w.n) > EYE_HIDE
    })
    w.p.set(...koi.bite).applyMatrix4(rig.headAttach.matrixWorld)
    w.to.copy(camera.position).sub(w.p).normalize()
    const side = w.to.dot(w.side.set(0, 0, 1).applyQuaternion(w.q))
    rig.cheekMaterials[0]!.visible = side < CHEEK_HIDE
    rig.cheekMaterials[1]!.visible = side > -CHEEK_HIDE
  }
  const updateLids = (shut: number) => {
    for (const lid of lidGroups.current) if (lid) lid.rotation.x = LID_TURN.open + (LID_TURN.shut - LID_TURN.open) * shut
  }

  /** the pellets: floating ahead of the mouth, each sucked in over its span, gone until they're all back */
  const placePellets = (clip: string, u: number, show: boolean) => {
    const P = rig.pellets
    P.visible = show && clip === 'eat'
    if (!P.visible) return
    const w = tmp
    const bite = koi.bite
    // the mouth's middle as it is now: between the lips (the snout's side and the jaw's)
    w.a.set(bite[0] - 0.03, bite[1], bite[2]).applyMatrix4(rig.snoutAttach.matrixWorld)
    w.b.set(bite[0] - 0.03, bite[1], bite[2]).applyMatrix4(rig.jawAttach.matrixWorld)
    w.a.add(w.b).multiplyScalar(0.5)
    rig.group.worldToLocal(w.a)
    PELLET.at.forEach((o, i) => {
      const [s0, s1] = EAT_PELLETS.suck[i]!
      let k = 0
      let scale = 1
      if (u >= s1 && u < EAT_PELLETS.back) scale = 0
      else if (u >= s0 && u < s1) k = (u - s0) / (s1 - s0)
      else if (u >= EAT_PELLETS.back) scale = Math.min(1, (u - EAT_PELLETS.back) / 0.3)
      const bob = 0.012 * Math.sin(u * 2.3 + i * 2.1)
      w.p.set(bite[0] + o[0], bite[1] + o[1] + bob, bite[2] + o[2])
      // drawn in, faster and faster, shrinking into the mouth
      const e = k * k
      w.p.lerp(w.a, e)
      scale *= 1 - 0.45 * e
      w.rot.setFromAxisAngle(w.side.set(0.3, 1, 0.2).normalize(), u * 1.3 + i)
      w.m.compose(w.p, w.rot, w.n.set(scale, scale, scale))
      P.setMatrixAt(i, w.m)
    })
    P.instanceMatrix.needsUpdate = true
  }

  const shadow = useRef<THREE.Mesh>(null)
  const shadowMat = useRef<THREE.MeshBasicMaterial>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount = { tail: v.tail ?? 1, body: v.body ?? 1, head: v.head ?? 1, fins: v.fins ?? 1, mouth: v.mouth ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'swim'
    const time = freeze ? (at ?? 0) : anim.time
    const still = freeze && at === undefined
    const pose = still ? { ...FROZEN, headYaw: cfg.headYaw } : CLIPS[clip](time, cfg.headYaw, freeze ? undefined : amount)
    applyPose(rig.bones, pose, koi.pivots)
    rig.pulse.value = GILL_PULSE * pose.gulp
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    updateLids(still ? 0 : blinkAt(time))
    const u = (time * (freeze ? 1 : amount.rate)) % EAT_PELLETS.period
    placePellets(clip, u, !still)
    if (shadow.current && shadowMat.current) {
      // the shadow fades and spreads as it rises (the leap)
      const k = 1 + pose.bob * 0.8
      shadow.current.scale.set(k, 1, k)
      shadowMat.current.opacity = 0.2 / (1 + pose.bob * 2.5)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.koi.pos} rotation-y={cfg.koi.yaw}>
      <primitive object={rig.group} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig would strand the eyes on the old head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          koi.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye e={e} cam={camLocal} style={eye} lidRef={(which, g) => void (which === 'upper' && (lidGroups.current[i] = g))} />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[-0.05, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[2.6, 1.0]} />
        <meshBasicMaterial ref={shadowMat} map={shadowTex} transparent opacity={0.2} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

export function KoiStage({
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
  view: KoiView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: KoiMesh
  knobs?: string
  /** the animation to start with (swim | idle | eat | leap) */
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
  const { controls: anim, panel } = useAnimControls(KOI_ANIM, { hidden: freeze, clip })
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
      <Canvas key={`${view}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[cfg.bg]} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1} />
        <KoiBody cfg={cfg} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} look={look} tileLook={tileLook} anim={anim} />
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
