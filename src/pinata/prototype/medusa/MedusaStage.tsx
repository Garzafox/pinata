// PROTOTYPE — la medusa on a plain stage (?view=side|threequarter|front|below|withfox|bell|mouth, ?variant=CA|BB|CC
// (the three kept variants, each with its own glass; also picked in the panel, which swaps the model in place),
// ?clip=swim|idle|eat|twirl, ?freeze=1, ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and
// ?target=x,y,z: any camera), with the animation panel.
// Same paper and lights as the fox, the manta and the koi so they read as one world; it floats through the garden air,
// a soft shadow on the ground under it; `withfox` sets it beside the fox. No face: its mouth is under the bell.
// ?paper=relief (default: the tile mosaic with per-tile relief) | tiles (flat mosaic) | strips (../paper/stripPaper.ts,
// opaque); ?flaps=1|0 turns the silhouette flaps on or off (default: on, except with strips). ?mesh=simple (default:
// the thinned bell) | full.
//
// The glass: the canvas stays opaque (a scene background), the medusa's paper is translucent inside it. Drawn in a
// fixed order so nothing flickers as the camera orbits: the shadow; the oral arms, streamers and flaps (depth written,
// so they show through the bell); the bell's back faces (its far wall, seen through the near one); a depth-only pass of
// its front faces; its front faces (only the nearest layer, blended over all that). Per fragment, in the tile shader:
// each region's opacity (the ground clearest, the pattern holding the colour), a little per tile, the tile's overlap
// (its lower lip, over the tile below) and edge darker and more opaque (two sheets there), and toward the silhouette
// more opaque and more saturated (a fresnel, as a real jelly's rim). The lantern adds a warm light inside the bell.
import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { type OutlineFlapSettings, riggedFlaps } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { type AnimControls, type AnimSpec, type AnimVariants, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import { FOX_OUTLINE } from '../burro/BurroStage'
import {
  BELL_BONE,
  EAT_TIMES,
  FROZEN,
  MESH_SIMPLIFY,
  MOUTH_INKS,
  type Medusa,
  REGIONS,
  type Region,
  type Variant,
  applyPose,
  backgroundOf,
  eatPose,
  feedArm,
  idlePose,
  medusaPaper,
  snagChain,
  swimPose,
  twirlPose,
} from './medusa'
import s from './Medusa.module.css'

export type MedusaView = 'side' | 'threequarter' | 'front' | 'below' | 'withfox' | 'bell' | 'mouth'

interface ViewConfig {
  cam: V3
  target: V3
  fov: number
  /** where the medusa floats (world) and its heading (rad about y; 0 = its front toward +x) */
  medusa: { pos: V3; yaw: number }
  fox: V3 | null
  /** a background other than the variant's (withfox: the fox needs the garden's sky) */
  bg?: string
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }

/** Square, tile-sized paper flaps at the silhouette only — sparse (see the flaps in ./medusa.ts). */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }

const VIEWS: Record<MedusaView, ViewConfig> = {
  // the left side, whole, streamers included
  side: { cam: [0.0, 1.2, 6.9], target: [0.0, 1.14, 0], fov: 30, medusa: AT_ORIGIN, fox: null },
  // from the front-left and a little above
  threequarter: { cam: [4.6, 2.7, 3.9], target: [0.0, 1.18, 0], fov: 30, medusa: AT_ORIGIN, fox: null },
  // head-on at eye level
  front: { cam: [6.9, 1.55, 0], target: [0.0, 1.14, 0], fov: 30, medusa: AT_ORIGIN, fox: null },
  // from under and in front: the lappet disc, the arms' roots, the mouth and the streamers' roots
  below: { cam: [2.9, 0.12, 1.6], target: [0.0, 1.28, 0], fov: 38, medusa: AT_ORIGIN, fox: null },
  // a close three-quarter of the bell's side
  bell: { cam: [2.5, 1.95, 1.5], target: [0.1, 1.5, 0.1], fov: 30, medusa: AT_ORIGIN, fox: null },
  // low and close under the bell's front: the mouth between the arms' roots
  mouth: { cam: [2.0, 0.3, 1.25], target: [0.05, 1.08, 0.05], fov: 30, medusa: AT_ORIGIN, fox: null },
  withfox: {
    cam: [0.0, 1.9, 8.8],
    target: [0.0, 1.0, 0],
    fov: 34,
    medusa: { pos: [1.75, 0, 0], yaw: -0.4 },
    fox: [-1.75, 0, 0],
    bg: '#a8dbe6',
  },
}

// ── the glass ───────────────────────────────────────────────────────────────
type Glass = 'jelly' | 'lantern'

/** The three kept variants: the panel's names, and each one's glass. */
export const MEDUSA_VARIANTS: { key: Variant; label: string; glass: Glass }[] = [
  { key: 'CA', label: 'Ortiga (CA)', glass: 'lantern' },
  { key: 'BB', label: 'Medusita (BB)', glass: 'jelly' },
  { key: 'CC', label: 'Farolito (CC)', glass: 'lantern' },
]
const glassOf = (v: Variant) => MEDUSA_VARIANTS.find((o) => o.key === v)?.glass ?? 'lantern'

interface GlassLook {
  /** opacity face-on: the ground (the bell's own colour, the underside), the pattern (stripes, rim, bands, clover,
   * tips), the oral arms and the streamers */
  ground: number
  pattern: number
  arms: number
  streamers: number
  /** toward the silhouette, as (1 − |n·v|)^power: this much of the way to opaque, and this much more saturated */
  fresnel: [number, number]
  sat: number
  /** the tile's overlap (its lower lip, lying over the tile below) and its edge: this much of the way to opaque (and a
   * little darker) */
  lap: number
  /** per-tile opacity spread (±) */
  jitter: number
  /** the bell's far wall (its back faces, seen through the near one): its opacity × this */
  back: number
  /** a warm light inside the bell (the lantern): strength (0 = none), falloff, colour */
  glow: number
  glowFall: number
  glowColor: string
  /** the flaps' opacity */
  flaps: number
  /** the scene: a background of its own (the lantern's dusk) and the ambient light */
  bg?: string
  ambient: number
  sun: number
}

const GLASS: Record<Glass, GlassLook> = {
  // clear jelly: the ground nearly clear face-on and saturated at the silhouette (a strong fresnel), the clover, rim
  // and ribbons holding the colour, so the arms and streamers' roots show inside the bell
  jelly: { ground: 0.18, pattern: 0.84, arms: 0.62, streamers: 0.72, fresnel: [1.8, 0.85], sat: 0.8, lap: 0.22, jitter: 0.04, back: 0.65, glow: 0, glowFall: 0, glowColor: '#ffffff', flaps: 0.7, ambient: 0.6, sun: 1 },
  // a farolito at dusk: paper lit from inside, a warm glow brightest where the paper faces the light and the viewer
  lantern: { ground: 0.55, pattern: 0.72, arms: 0.75, streamers: 0.8, fresnel: [3, 0.3], sat: 0.25, lap: 0.4, jitter: 0.05, back: 0.85, glow: 7, glowFall: 1.4, glowColor: '#ffc27a', flaps: 0.88, bg: '#46476f', ambient: 0.3, sun: 0.45 },
}

const PATTERN: Region[] = ['stripe', 'rim', 'rim2', 'rim3', 'band1', 'band2', 'deco', 'tip']
const regionAlpha = (g: GlassLook) =>
  REGIONS.map((r) => (r === 'arm' || r === 'ruffle' ? g.arms : r.startsWith('st') ? g.streamers : PATTERN.includes(r) ? g.pattern : g.ground))

/**
 * Makes a tile material translucent (see the header): its alpha per fragment from the tile's region, overlap and edge
 * and the fresnel, and the lantern's glow. Patches the tile shader's source after it is built, so ../paper/tileMaterial
 * stays as every other animal has it. `back`: the pass for the bell's back faces.
 */
function glassify(material: THREE.Material, g: GlassLook, glowAt: V3, back: boolean) {
  material.transparent = true
  const compile = material.onBeforeCompile.bind(material)
  const glow = g.glow > 0
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer)
    shader.uniforms.uAlpha = { value: regionAlpha(g) }
    shader.uniforms.uGlassA = { value: new THREE.Vector4(g.fresnel[0], g.fresnel[1], g.sat, g.lap) }
    shader.uniforms.uGlassB = { value: new THREE.Vector4(g.jitter, back ? g.back : 1, g.glow, g.glowFall) }
    shader.uniforms.uGlowPos = { value: new THREE.Vector3(...glowAt) }
    shader.uniforms.uGlowColor = { value: new THREE.Color(g.glowColor) }
    shader.fragmentShader = shader.fragmentShader
      .replace(
        'vec4 tileId;',
        `vec4 tileId;
        vec2 tileF;
        int tileRegion;
        uniform float uAlpha[${REGIONS.length}];
        uniform vec4 uGlassA;
        uniform vec4 uGlassB;
        uniform vec3 uGlowPos;
        uniform vec3 uGlowColor;`,
      )
      .replace('diffuseColor.rgb = uPal[region]', 'tileF = tf;\n          tileRegion = region;\n          diffuseColor.rgb = uPal[region]')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        ${
          glow
            ? `{
          // the lamp inside: the light through the paper, strongest where the sheet faces it and the viewer; the more
          // opaque pattern lets less through
          vec3 toL = uGlowPos - vObjPos;
          float dL = length(toL);
          float through = abs(dot(normalize(vObjN), toL / max(dL, 1e-4)));
          float ndvG = abs(dot(normalize(vNormal), normalize(vViewPosition)));
          float gl = uGlassB.z * (0.3 + 0.7 * through) / (1.0 + uGlassB.w * dL * dL) * (0.1 + 0.9 * pow(ndvG, 1.5));
          gl *= 1.25 - uAlpha[tileRegion];
          totalEmissiveRadiance += diffuseColor.rgb * uGlowColor * gl * (1.0 - inkMask);
        }`
            : ''
        }`,
      )
      .replace(
        '#include <opaque_fragment>',
        `{
          float ndv = abs(dot(normalize(vNormal), normalize(vViewPosition)));
          float fres = pow(1.0 - ndv, uGlassA.x);
          float a = uAlpha[tileRegion] + (tileHash(tileId + 41.7) - 0.5) * 2.0 * uGlassB.x;
          // two sheets where the tile's lower lip lies over the tile below, and round its edge
          float edgeD = min(min(tileF.x, 1.0 - tileF.x), min(tileF.y, 1.0 - tileF.y));
          float lap = max(1.0 - smoothstep(0.06, 0.2, tileF.y), 1.0 - smoothstep(0.0, 0.045, edgeD));
          a += (1.0 - a) * uGlassA.w * lap;
          outgoingLight *= 1.0 - 0.3 * uGlassA.w * lap;
          // the silhouette: more opaque, more saturated
          a = mix(a, 1.0, uGlassA.y * fres);
          float lum = dot(outgoingLight, vec3(0.299, 0.587, 0.114));
          outgoingLight = max(vec3(0.0), mix(outgoingLight, vec3(lum) + (outgoingLight - lum) * 1.7, uGlassA.z * fres));
          // the mouth's ink stays solid
          a = mix(a, 1.0, inkMask);
          diffuseColor.a = clamp(a * uGlassB.y, 0.0, 1.0);
        }
        #include <opaque_fragment>`,
      )
  }
  const key = material.customProgramCacheKey.bind(material)
  material.customProgramCacheKey = () => `${key()}-glass${glow ? '-glow' : ''}`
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

/** The deepest mouth ink drawn flat, after the lights (the burro's): the open mouth's walls stretch across the gape, and
 * any shading on them reads as an object inside. */
function flatMouth(material: THREE.Material) {
  const deepest = MOUTH_INKS.length - 1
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

/** The draw order (see the header). */
const ORDER = { shadow: 0, ribbons: 1, back: 2, depth: 3, front: 4 }

interface Skin {
  /** the bell's passes: its front faces (and, translucent, its back faces and the depth-only pass) */
  front: THREE.Material
  back: THREE.Material | null
  depth: THREE.Material | null
  ribbons: THREE.Material
  shells: THREE.Material[]
  dispose: () => void
}

/** The paper: the bell's (with the mouth's ink) and the ribbons' (plain tiles), translucent by the glass; or the strip
 * paper (opaque). */
function medusaSkin(m: Medusa, paper: PaperMode, strips: StripLook, tiles: TileLook, g: GlassLook): Skin {
  const pp = medusaPaper(m.variant)
  if (paper === 'strips') {
    const p = stripPaper(m.tiles, strips, pp)
    return { front: p.base, back: null, depth: null, ribbons: p.base, shells: p.shells, dispose: p.dispose }
  }
  const glowAt: V3 = [0, m.yRim + 0.35 * m.height, 0]
  const front = tileMaterial(m.tiles, tiles, pp, { ink: MOUTH_INKS })
  flatMouth(front.material)
  glassify(front.material, g, glowAt, false)
  front.material.depthWrite = false
  const back = tileMaterial(m.tiles, tiles, pp, { ink: MOUTH_INKS })
  flatMouth(back.material)
  glassify(back.material, g, glowAt, true)
  back.material.side = THREE.BackSide
  back.material.depthWrite = false
  // (pushed back a hair, so the front pass's equal depths pass)
  const depth = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })
  const ribbons = tileMaterial(m.tiles, tiles, pp)
  ribbons.material.side = THREE.DoubleSide
  // (one pass: thin ribbons need no back-then-front, and it saves drawing them twice)
  ribbons.material.forceSinglePass = true
  glassify(ribbons.material, g, glowAt, false)
  return {
    front: front.material,
    back: back.material,
    depth,
    ribbons: ribbons.material,
    shells: [],
    dispose: () => {
      for (const t of [front, back, ribbons]) {
        t.material.dispose()
        t.texture.dispose()
      }
      depth.dispose()
    },
  }
}

/** The animation panel: which clip, and how much of each motion (see swimPose / idlePose / eatPose / twirlPose). */
const MEDUSA_ANIM: AnimSpec = {
  pinata: 'medusa',
  clips: [
    { key: 'swim', label: 'Swim (pulse)' },
    { key: 'idle', label: 'Idle (hover)' },
    { key: 'eat', label: 'Eat (shrimp)' },
    { key: 'twirl', label: 'Twirl (jarabe spin)' },
  ],
  duration: 8,
  channels: [
    { key: 'pulse', label: 'Pulse', value: 1 },
    { key: 'arms', label: 'Oral arms', value: 1 },
    { key: 'streamers', label: 'Streamers', value: 1 },
    { key: 'drift', label: 'Bob / drift', value: 1 },
    { key: 'spin', label: 'Spin', value: 1, only: ['twirl'] },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5 },
  ],
}

const CLIPS = { swim: swimPose, idle: idlePose, eat: eatPose, twirl: twirlPose } as const

/** The paper shrimp (the eat clip's food): a curled body of shrinking segments, a fan tail and two feelers, in coral
 * paper. Its own frame: head toward +x, about 0.15 long. */
function shrimpMesh() {
  const parts: THREE.BufferGeometry[] = []
  for (let i = 0; i < 6; i++) {
    const a = -0.3 + i * 0.42
    const r = 0.022 - i * 0.0026
    const g = new THREE.SphereGeometry(r, 10, 8)
    g.scale(1.25, 1, 1)
    g.rotateZ(a + Math.PI / 2)
    g.translate(Math.cos(a) * 0.03 - 0.0, Math.sin(a) * 0.03, 0)
    parts.push(g)
  }
  const tail = new THREE.ConeGeometry(0.018, 0.03, 8)
  tail.scale(1, 1, 0.35)
  tail.rotateZ(Math.PI * 0.95)
  tail.translate(-0.012, 0.052, 0)
  parts.push(tail)
  for (const z of [-0.006, 0.006]) {
    const f = new THREE.CylinderGeometry(0.0018, 0.0012, 0.08, 4)
    f.rotateZ(Math.PI / 2 - 0.5)
    f.translate(0.055, -0.03, z)
    parts.push(f)
  }
  const geo = mergeGeometries(parts.map((p) => p.toNonIndexed()))
  for (const p of parts) p.dispose()
  // (half as big again as a real one's share, so it reads going into the mouth)
  geo.scale(1.5, 1.5, 1.5)
  const mat = new THREE.MeshStandardMaterial({ color: '#f47a5e', roughness: 0.9 })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.frustumCulled = false
  return { mesh, dispose: () => (geo.dispose(), mat.dispose()) }
}

export type MedusaMesh = 'simple' | 'full'

interface BodyProps {
  cfg: ViewConfig
  variant: Variant
  glass: GlassLook
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

function MedusaBody({ mesh, ...props }: BodyProps & { mesh: MedusaMesh }) {
  const m = useBaked('medusa', props.variant, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  // (a variant picked in the panel: the last model stays up until the new one has baked)
  const last = useRef<Medusa | null>(null)
  if (m) last.current = m
  const shown = m ?? last.current
  return shown ? <MedusaModel {...props} medusa={shown} /> : null
}

function MedusaModel({ cfg, freeze, at, medusa: m, glass, paper, flaps, look, tileLook, anim }: BodyProps & { medusa: Medusa }) {
  const rig = useMemo(() => {
    const skin = medusaSkin(m, paper, look, tileLook, glass)
    const bones = m.bones.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const parent = m.parent[i]!
      const pv = m.pivots[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : m.pivots[parent]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (parent >= 0) bones[parent]!.add(b)
    })
    const body = new THREE.SkinnedMesh(m.body, skin.front)
    body.add(bones[0]!)
    const skeleton = new THREE.Skeleton(bones)
    body.bind(skeleton)
    body.frustumCulled = false
    body.renderOrder = ORDER.front
    // the same skinned geometry again for each extra pass
    const pass = (mat: THREE.Material, geo: THREE.BufferGeometry, order: number) => {
      const sm = new THREE.SkinnedMesh(geo, mat)
      sm.bind(skeleton, body.bindMatrix)
      sm.frustumCulled = false
      sm.renderOrder = order
      return sm
    }
    const ribbons = pass(skin.ribbons, m.ribbons, ORDER.ribbons)
    const passes: THREE.Object3D[] = []
    if (skin.back) passes.push(pass(skin.back, m.body, ORDER.back))
    if (skin.depth) passes.push(pass(skin.depth, m.body, ORDER.depth))
    const shells = skin.shells.map((mat) => pass(mat, m.body, ORDER.front))
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const pv = m.pivots[i]!
      g.position.set(-pv[0], -pv[1], -pv[2])
      bone.add(g)
      return g
    })
    // every bone's flaps in one mesh, each riding its bone; translucent with the paper, drawn with the ribbons
    const flapMeshes = flaps ? riggedFlaps(bones.map((_, i) => ({ flaps: m.flaps[i]!, look: OUTLINE.look, parent: attach[i]! }))) : []
    if (skin.back)
      for (const f of flapMeshes) {
        const mat = f.material as THREE.Material
        mat.transparent = true
        mat.opacity = glass.flaps
        f.renderOrder = ORDER.ribbons
      }
    const shrimp = shrimpMesh()
    const group = new THREE.Group()
    group.add(body, ribbons, ...passes, shrimp.mesh, ...shells, ...flapMeshes)
    const snag = snagChain(m)
    const arm = feedArm(m)
    const dispose = () => {
      skin.dispose()
      shrimp.dispose()
      for (const f of flapMeshes) {
        f.geometry.dispose()
        ;(f.material as THREE.Material).dispose()
      }
    }
    return {
      group,
      bones,
      bellAttach: attach[BELL_BONE]!,
      shrimp,
      snag: { attach: attach[snag.bones[snag.bones.length - 1]!]!, tip: snag.tip },
      arm: { attach: attach[arm.bones[arm.bones.length - 1]!]!, tip: arm.tip },
      dispose,
    }
  }, [m, paper, flaps, look, tileLook, glass])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(
    () => () => {
      m.body.dispose()
      m.ribbons.dispose()
    },
    [m],
  )

  const tmp = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3() }), [])

  /** the shrimp: drifting in to the snagging streamer's tip, riding it up, handed to the feeding arm's tip, carried in
   * under the bell, then up into the mouth (all in the rig group's space, from the bones' live matrices) */
  const placeShrimp = (clip: string, u: number, show: boolean) => {
    const sh = rig.shrimp.mesh
    const T = EAT_TIMES
    sh.visible = show && clip === 'eat' && u < T.mouth[1]
    if (!sh.visible) return
    const w = tmp
    rig.group.updateMatrixWorld()
    const local = (attach: THREE.Object3D, p: V3, out: THREE.Vector3) => rig.group.worldToLocal(attach.localToWorld(out.set(...p)))
    const sTip = local(rig.snag.attach, rig.snag.tip, w.a)
    const aTip = local(rig.arm.attach, rig.arm.tip, w.b)
    const mouth = local(rig.bellAttach, m.mouth, w.c)
    let scale = 1
    if (u < T.drift[1]) {
      // drifting in from ahead and to the left, bobbing a little
      const k = smooth01(u / T.drift[1])
      w.p.set(sTip.x + 0.9 * (1 - k), sTip.y + 0.25 * (1 - k) + 0.03 * Math.sin(u * 3), sTip.z + 0.5 * (1 - k))
    } else if (u < T.hand[0]) {
      w.p.copy(sTip)
    } else if (u < T.hand[1]) {
      w.p.copy(sTip).lerp(aTip, smooth01((u - T.hand[0]) / (T.hand[1] - T.hand[0])))
    } else if (u < T.mouth[0]) {
      w.p.copy(aTip)
    } else {
      // up into the mouth, past the lips
      const k = smooth01((u - T.mouth[0]) / (T.mouth[1] - T.mouth[0]))
      w.p.copy(aTip).lerp(w.to.copy(mouth).add(w.n.set(0, 0.05, 0)), k)
      scale = 1 - 0.5 * k
    }
    sh.position.copy(w.p)
    sh.rotation.set(0, -0.6 + 0.3 * Math.sin(u * 2), 0.4 * Math.sin(u * 1.3))
    sh.scale.setScalar(scale)
  }

  const shadow = useRef<THREE.Mesh>(null)
  const shadowMat = useRef<THREE.MeshBasicMaterial>(null)
  useFrame((_, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount = { pulse: v.pulse ?? 1, arms: v.arms ?? 1, streamers: v.streamers ?? 1, drift: v.drift ?? 1, spin: v.spin ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'swim'
    const time = freeze ? (at ?? 0) : anim.time
    const still = freeze && at === undefined
    const pose = still ? FROZEN : CLIPS[clip](time, freeze ? undefined : amount)
    applyPose(rig.bones, pose, m)
    rig.group.updateMatrixWorld()
    placeShrimp(clip, (time * (freeze ? 1 : amount.rate)) % EAT_TIMES.period, !still)
    if (shadow.current && shadowMat.current) {
      const k = 1 + pose.bob * 0.6
      shadow.current.scale.set(k, 1, k)
      shadowMat.current.opacity = 0.2 / (1 + pose.bob * 2)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group position={cfg.medusa.pos} rotation-y={cfg.medusa.yaw}>
      <primitive object={rig.group} />
      <mesh ref={shadow} position={[0, 0.003, 0]} rotation-x={-Math.PI / 2} renderOrder={ORDER.shadow}>
        <planeGeometry args={[m.radius * 3.2, m.radius * 3.2]} />
        <meshBasicMaterial ref={shadowMat} map={shadowTex} transparent opacity={0.2} depthWrite={false} color="#2c2440" />
      </mesh>
    </group>
  )
}

const smooth01 = (x: number) => {
  const t = Math.min(1, Math.max(0, x))
  return t * t * (3 - 2 * t)
}

export function MedusaStage({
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
  view: MedusaView
  variant: Variant
  /** a variant picked in the panel (the route puts it in ?variant=) */
  onVariant: (v: Variant) => void
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: MedusaMesh
  knobs?: string
  /** the animation to start with (swim | idle | eat | twirl) */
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
  const g = GLASS[glassOf(variant)]
  const glassy = paper !== 'strips'
  const bg = cfg.bg ?? (glassy && g.bg ? g.bg : backgroundOf(variant))
  const variants = useMemo<AnimVariants>(
    () => ({ options: MEDUSA_VARIANTS, value: variant, onChange: (k) => onVariant(k as Variant) }),
    [variant, onVariant],
  )
  const { controls: anim, panel } = useAnimControls(MEDUSA_ANIM, { hidden: freeze, clip, variants })
  const look = useMemo(() => withKnobs(FOX_STRIPS, knobs), [knobs])
  const tileLook = useMemo(() => withKnobs(paper === 'relief' ? { ...PAPER, ...RELIEF } : PAPER, knobs), [paper, knobs])
  const foxCfg = useMemo(() => {
    const p = cfg.fox ?? [0, 0, 0]
    const c: [number, number, number] = [cfg.cam[0] - p[0], cfg.cam[1] - p[1], cfg.cam[2] - p[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam: c }, paper, knobs)
  }, [cfg, paper, knobs])
  const showFlaps = flaps ?? (paper !== 'strips' || look.flaps)
  return (
    <div className={s.page} style={{ background: bg }}>
      {/* (no variant in the key: picking one swaps the model inside the running canvas) */}
      <Canvas key={`${view}-${paper}-${knobs}`} flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: cfg.cam, fov: cfg.fov, near: 0.05, far: 50 }}>
        <color attach="background" args={[bg]} />
        <ambientLight intensity={glassy && !cfg.fox ? g.ambient : 0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[cfg.cam[0] + 2, cfg.cam[1] + 4, cfg.cam[2] + 1]} intensity={2.1 * (glassy && !cfg.fox ? g.sun : 1)} />
        <MedusaBody cfg={cfg} variant={variant} glass={g} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} look={look} tileLook={tileLook} anim={anim} />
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
