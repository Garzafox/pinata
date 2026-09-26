// PROTOTYPE — el xexook on a plain stage (?view=side|threequarter|front|top|withfox,
// ?clip=walk|idle|swim|eat|strike|hide, ?freeze=1, ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and
// ?target=x,y,z: any camera), with the animation panel. Same paper, lights and eyes as the fox and the burro so they read
// as one world; `withfox` stands it next to the fox. ?paper=relief (default: the tile mosaic with per-tile relief) |
// tiles | strips; ?flaps=1|0. The alebrije's painted pattern is drawn per fragment over the tiles (see decalPatch).
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { Eye, type EyeStyle } from '../paper/Eye'
import { type FlapLook, type OutlineFlapSettings, flapMesh } from '../paper/flaps'
import type { V3 } from '../paper/sdf'
import { RELIEF, tileMaterial, type TileLook } from '../paper/tileMaterial'
import { type PaperMode, type StripLook, stripPaper, withKnobs } from '../paper/stripPaper'
import { type AnimControls, type AnimSpec, SceneStats, advance, useAnimControls } from '../paper/AnimPanel'
import { useBaked } from '../paper/bake'
import { bakers } from '../paper/bakers'
import { FOX_STRIPS, FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import {
  BARE_REGIONS,
  DECAL,
  EAT_ORDER,
  EAT_TURN,
  FROZEN,
  MESH_SIMPLIFY,
  MOUTH_INK,
  REGIONS,
  type Decal,
  type Xexook,
  applyPose,
  eatPose,
  hidePose,
  idlePose,
  strikePose,
  swimPose,
  walkPose,
  xexookPaper,
} from './xexook'
import s from './Xexook.module.css'

export type XexookView = 'side' | 'threequarter' | 'front' | 'top' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where it stands (world) and its heading (rad about y; 0 = facing +x) */
  at: { pos: V3; yaw: number }
  fox: V3 | null
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

/** the background: a pale blue the neon reads on */
const BG = '#dbe9f9'
/** the eyes' black */
const BEAD = '#0d0a14'

/** The sharks' eyes: small black beads, a deep-sea creature's — glossy black all over (no white, no coloured iris),
 * a hairline dark rim and a tiny glint; at half detail and front halves only (six of them). */
const eyeStyle = (scale: number): EyeStyle => ({
  scale,
  detail: 0.5,
  front: true,
  mound: false,
  iris: 0.9,
  rim: 'pink',
  gaze: 'forward',
  slide: 0,
  rimColors: ['#2a0f2a', '#2a0f2a'],
  rimTube: 0.0035,
  rimRadius: 0.059,
  innerTube: 0,
  ball: BEAD,
  irisColor: BEAD,
  // (the iris nearly the whole ball, a small pupil sunk in its dome: one bead, no rings)
  pupil: 0.3,
  pupilLift: 0.004,
  glint: [0.3, 0.36],
})

/** Square, tile-sized paper flaps at the silhouette only (the burro's), sparse. */
const OUTLINE: OutlineFlapSettings = {
  density: 700,
  lift: 0.3,
  liftJitter: 0.06,
  spinJitter: 0.1,
  tilt: [0.55, 1.0],
  look: { mode: 'outline', width: 0.03, length: 0.034, curl: 0.12, silhouette: { lo: 0.18, hi: 0.34, min: 0 } },
}
const _look: FlapLook = OUTLINE.look

/** an eye shows while its facing · the direction to the camera is above this (they sit high on the heads' sides, so
 * they stay through the side views and from above, and go before the far one shows edge-on past the head's outline
 * as a loose black sliver) */
const EYE_HIDE = -0.04

const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }
const views = (bg: string): Record<XexookView, ViewConfig> => ({
  side: { bg, cam: [-0.06, 0.62, 4.15], target: [-0.06, 0.55, 0], fov: 30, at: AT_ORIGIN, fox: null },
  threequarter: { bg, cam: [2.4, 1.55, 2.7], target: [-0.05, 0.5, 0], fov: 30, at: AT_ORIGIN, fox: null },
  // (a little above the middle head's eye line, so its face reads, not its jaw from below)
  front: { bg, cam: [3.6, 1.2, 0], target: [0, 0.6, 0], fov: 30, at: AT_ORIGIN, fox: null },
  // from above, the head up the frame (like the user's photos): the chevrons and the tail's eyes read
  top: { bg, cam: [-0.3, 5.3, 0], target: [0.05, 0, 0], fov: 30, at: AT_ORIGIN, fox: null },
  // at the fox's depth, side by side, so the scale reads
  withfox: { bg, cam: [2.1, 2.4, -6.1], target: [-0.45, 0.55, -1.3], fov: 39, at: { pos: [0.35, 0, -1.3], yaw: 0 }, fox: [-2.05, 0, -1.35] },
})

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

/** The deepest band of MOUTH_INK (the clam's hollows, the throats) drawn flat, after the lights (the burro's). */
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

/** GLSL twin of decalDist in ./xexook.ts, with the colours: a decal's paint (rgb, cover) at its own coordinates q. */
const DECAL_GLSL = (n: number) => `
        varying vec4 vDecal;
        uniform vec4 uDecalA[${n}];
        uniform vec4 uDecalB[${n}];
        uniform vec3 uDecalC[${n}];
        float cover(float d) {
          float aa = fwidth(d) * 0.75 + 1e-5;
          return 1.0 - smoothstep(-aa, aa, d);
        }
        vec4 decalPaint(vec2 q, vec4 A, vec4 B, vec3 C) {
          float kind = A.x;
          if (kind < ${DECAL.dot}.5) return vec4(C, cover(length(q) - A.y));
          if (kind < ${DECAL.chevron}.5) {
            // a triangle, its base across at u = -L/2 (width W), its point at u = +L/2
            vec2 nn = normalize(vec2(A.z * 0.5, A.y));
            float d = max(-A.y * 0.5 - q.x, (q.x - A.y * 0.5) * nn.x + abs(q.y) * nn.y);
            return vec4(C, cover(d));
          }
          if (kind < ${DECAL.net}.5) {
            // a diamond lattice
            float a = abs(fract((q.x + q.y) / A.y + 0.5) - 0.5);
            float b = abs(fract((q.x - q.y) / A.y + 0.5) - 0.5);
            return vec4(C, cover(min(a, b) * A.y * 0.7071 - A.z));
          }
          if (kind < ${DECAL.eye}.5) {
            // a cartoon eye: the ball, a coloured iris ring, a dark pupil and a glint
            float rho = length(q);
            vec3 col = mix(C, B.rgb, cover(rho - A.z));
            col = mix(col, vec3(0.02, 0.02, 0.05), cover(rho - A.w));
            col = mix(col, vec3(1.0), cover(length(q - vec2(0.35, 0.35) * A.w) - A.w * 0.32));
            return vec4(col, cover(rho - A.y));
          }
          if (kind < ${DECAL.teeth}.5) {
            // needle teeth: a spike every A.y along the lip, A.z half-wide at its root (B.x in), A.w long
            float w = abs(fract(q.x / A.y) - 0.5) * A.y;
            float along = (q.y - B.x) / A.w;
            return vec4(C, cover(max(w - A.z * (1.0 - along), max(-along, along - 1.0) * A.w)));
          }
          if (kind < ${DECAL.band}.5) {
            // a band along an edge: q.x the (negative) distance in from it, A.y its width
            return vec4(C, cover(-q.x - A.y));
          }
          return vec4(C, 1.0);
        }`

/**
 * The alebrije's pattern over the paper (chevrons, dots, the claws' scale net, the tail fan's eyes, the sharks' teeth):
 * each vertex carries a decal's own 2D coordinates and its id (`decal`), so the shapes are worked out per fragment from
 * coordinates that interpolate exactly, and their edges are crisp at any mesh size. A triangle spanning two decals has
 * a fractional id there and draws neither. Drawn before the lights, like ink: plain colour, no tile relief under it.
 */
function decalPatch(material: THREE.Material, decals: Decal[], relief: boolean) {
  const n = decals.length
  const lin = (c: [number, number, number]) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace)
  const A = decals.map((d) => new THREE.Vector4(...d.a))
  // the eye's iris colour rides in b as sRGB bytes: linear here
  const B = decals.map((d) => {
    if (d.a[0] !== DECAL.eye) return new THREE.Vector4(...d.b)
    const c = lin([d.b[0], d.b[1], d.b[2]])
    return new THREE.Vector4(c.r, c.g, c.b, 0)
  })
  const C = decals.map((d) => lin(d.color))
  const compile = material.onBeforeCompile.bind(material)
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer)
    shader.uniforms.uDecalA = { value: A }
    shader.uniforms.uDecalB = { value: B }
    shader.uniforms.uDecalC = { value: C }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n        attribute vec4 decal;\n        varying vec4 vDecal;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n        vDecal = decal;`)
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${DECAL_GLSL(n)}`).replace(
      '#include <normal_fragment_maps>',
      `{
          float di = vDecal.z;
          float fi = floor(di + 0.5);
          if (fi > 0.5 && abs(di - fi) < 0.02) {
            int i = int(fi);
            vec4 paint = decalPaint(vDecal.xy, uDecalA[i], uDecalB[i], uDecalC[i]);
            diffuseColor.rgb = mix(diffuseColor.rgb, paint.rgb, paint.a);
            inkMask = max(inkMask, paint.a);
            ${relief ? 'reliefN = normalize(mix(reliefN, normalize(vObjN), paint.a));' : ''}
          }
        }
        #include <normal_fragment_maps>`,
    )
  }
  const key = material.customProgramCacheKey.bind(material)
  material.customProgramCacheKey = () => `${key()}-xexook-decal${n}`
}

function xexookSkin(model: Xexook, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  if (paper === 'strips') {
    const keepOff = model.eyes.map((e) => ({ p: e.spec.p, r: 0.09 * model.eyeScale }))
    const p = stripPaper(model.tiles, strips, xexookPaper(), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(model.tiles, tiles, xexookPaper(), { bare: BARE, ink: MOUTH_INK })
  decalPatch(material, model.decals, (tiles.relief ?? 0) > 0)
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

/** the eat clip's time into a head's turn when its jaws gape widest, when they start to snap shut on the fish (it
 * leaps from the ground into them, held there by the snap at EAT_HELD), and when it's swallowed (gone by EAT_GULP) */
const EAT_OPEN = 1.0
const EAT_SNAP = 1.22
const EAT_HELD = 1.33
const EAT_SWALLOW = 2.2
const EAT_GULP = 2.36
/** where the fish lies between the open lower lip (0) and the snout's tip (1): in the gape, near the jaw */
const FISH_AT = 0.15
/** the fish's half-length and half-height (it stands upright, as if just landed) */
const FISH = { l: 0.058, h: 0.024, w: 0.5 }

/** The fish's paper: rows of orange tiles, a little uneven in tone, with dark seams between them (the mosaic's look,
 * drawn once into a small texture). */
function fishPaper() {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 128
  const g = c.getContext('2d')!
  g.fillStyle = '#b34a0c'
  g.fillRect(0, 0, 256, 128)
  const tones = ['#ff8a1f', '#ff9a2e', '#f57d14', '#ff9224']
  for (let row = 0; row < 8; row++)
    for (let col = -1; col < 13; col++) {
      const x = col * 21 + (row % 2) * 10
      g.fillStyle = tones[(row * 7 + col * 3 + 8) % tones.length]!
      g.fillRect(x + 1.5, row * 16 + 1.5, 18, 13)
    }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = THREE.RepeatWrapping
  return t
}

/** A flat fin cut from a 2D outline (in the fish's x, y), a sliver thick with softly rounded edges. */
function finGeometry(pts: [number, number][]) {
  const sh = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)))
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.002, bevelEnabled: true, bevelThickness: 0.0012, bevelSize: 0.0012, bevelSegments: 2, curveSegments: 6 })
  g.translate(0, 0, -0.001)
  return g
}

/**
 * A paper fish for the eat clip (shown only then), in its own frame: x its length (nose forward), y its back, z its
 * side. A tiled orange body with a fusiform profile (a round nose, deepest a third along, tapering to a slim tail
 * stock), a big forked yellow tail, a dorsal fin, a white eye with a dark pupil on each side, and a soft contact
 * shadow under it on the ground (hidden once it's in the jaws).
 */
function paperFish(shadow: THREE.Texture) {
  const group = new THREE.Group()
  const paper = fishPaper()
  const bodyMat = new THREE.MeshStandardMaterial({ map: paper, roughness: 1, vertexColors: true })
  const finMat = new THREE.MeshStandardMaterial({ color: '#ffd31f', roughness: 1 })
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 })
  const pupilMat = new THREE.MeshStandardMaterial({ color: '#15123a', roughness: 0.5 })
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadow, transparent: true, opacity: 0.35, depthWrite: false, color: '#2a1c3a' })
  // the body: a lathe round the length (the nose at +x), squashed flat sideways
  const prof: [number, number][] = [[0, 0], [0.07, 0.5], [0.18, 0.82], [0.34, 1], [0.55, 0.88], [0.75, 0.56], [0.9, 0.3], [1, 0.24]]
  const bodyGeo = new THREE.LatheGeometry(prof.map(([t, r]) => new THREE.Vector2(Math.max(r * FISH.h, 1e-4), FISH.l - t * 2 * FISH.l)).reverse(), 20)
  bodyGeo.rotateZ(-Math.PI / 2)
  bodyGeo.scale(1, 1, FISH.w)
  bodyGeo.computeVertexNormals()
  // a darker back, a paler belly
  const bp = bodyGeo.getAttribute('position')
  const col = new Float32Array(bp.count * 3)
  for (let i = 0; i < bp.count; i++) {
    const y = bp.getY(i) / FISH.h
    const k = y > 0 ? 1 - 0.3 * Math.min(1, y * 1.4) : 1
    const b = y < -0.35 ? Math.min(1, (-0.35 - y) * 2.5) : 0
    col.set([k, k + b * 0.25, k + b * 0.6], i * 3)
  }
  bodyGeo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  const body = new THREE.Mesh(bodyGeo, bodyMat)
  // the tail: two lobes and a notch between them
  const x0 = -FISH.l + 0.004
  const tailGeo = finGeometry([[x0, 0.005], [x0 - 0.026, 0.03], [x0 - 0.04, 0.034], [x0 - 0.028, 0.012], [x0 - 0.024, 0], [x0 - 0.028, -0.012], [x0 - 0.04, -0.034], [x0 - 0.026, -0.03], [x0, -0.005]])
  const dorsalGeo = finGeometry([[0.018, FISH.h - 0.003], [0.002, FISH.h + 0.016], [-0.022, FISH.h + 0.012], [-0.03, FISH.h - 0.009]])
  const ventralGeo = finGeometry([[-0.012, -FISH.h + 0.006], [-0.022, -FISH.h - 0.008], [-0.036, -FISH.h - 0.004], [-0.034, -FISH.h + 0.012]])
  const eyeGeo = new THREE.SphereGeometry(1, 12, 8)
  group.add(body, new THREE.Mesh(tailGeo, finMat), new THREE.Mesh(dorsalGeo, finMat), new THREE.Mesh(ventralGeo, finMat))
  // the eyes: a white bead and a pupil on it, sitting on the body's side a little behind the nose
  const ex = 0.034
  const ey = 0.004
  for (const side of [1, -1]) {
    const tz = FISH.w * Math.sqrt(Math.max(0, (0.84 * FISH.h) ** 2 - ey * ey))
    const white = new THREE.Mesh(eyeGeo, whiteMat)
    white.position.set(ex, ey, side * tz)
    white.scale.set(0.0085, 0.0085, 0.004)
    const pupil = new THREE.Mesh(eyeGeo, pupilMat)
    pupil.position.set(ex + 0.0015, ey + 0.001, side * (tz + 0.003))
    pupil.scale.set(0.0048, 0.0048, 0.0022)
    group.add(white, pupil)
  }
  const shadowGeo = new THREE.PlaneGeometry(0.2, 0.1)
  const under = new THREE.Mesh(shadowGeo, shadowMat)
  under.position.set(-0.015, -FISH.h + 0.001, 0)
  under.rotation.x = -Math.PI / 2
  group.add(under)
  group.matrixAutoUpdate = false
  return {
    mesh: group,
    shadow: under,
    dispose: () => {
      for (const g of [bodyGeo, tailGeo, dorsalGeo, ventralGeo, eyeGeo, shadowGeo]) g.dispose()
      for (const m of [bodyMat, finMat, whiteMat, pupilMat, shadowMat]) m.dispose()
      paper.dispose()
    },
  }
}

/** The animation panel: which clip, and how much of each motion. */
const XEXOOK_ANIM: AnimSpec = {
  pinata: 'xexook',
  clips: [
    { key: 'walk', label: 'Walk' },
    { key: 'idle', label: 'Idle' },
    { key: 'swim', label: 'Swim' },
    { key: 'eat', label: 'Eat' },
    { key: 'strike', label: 'Strike' },
    { key: 'hide', label: 'Hide' },
  ],
  duration: EAT_TURN * 3,
  channels: [
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'necks', label: 'Necks', value: 1 },
    { key: 'heads', label: 'Heads (look)', value: 1 },
    { key: 'jaws', label: 'Jaws', value: 1 },
    { key: 'claws', label: 'Claws', value: 1 },
    { key: 'tail', label: 'Abdomen and tail fan', value: 1 },
    { key: 'swim', label: 'Swimmerets', value: 1 },
    { key: 'bob', label: 'Body (bob, sway)', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5, only: ['walk', 'swim', 'eat', 'strike', 'hide'] },
  ],
}
const CLIPS = { walk: walkPose, idle: idlePose, swim: swimPose, eat: eatPose, strike: strikePose, hide: hidePose } as const
type ClipKey = keyof typeof CLIPS

type Props = {
  cfg: ViewConfig
  freeze: boolean
  at?: number
  paper: PaperMode
  flaps: boolean
  look: StripLook
  tileLook: TileLook
  anim: AnimControls
}

function XexookBody(props: Props) {
  const model = useBaked('xexook', bakers.xexook, OUTLINE, MESH_SIMPLIFY)
  return model ? <XexookModel {...props} model={model} /> : null
}

function XexookModel({ cfg, freeze, at, model, paper, flaps, look, tileLook, anim }: Props & { model: Xexook }) {
  const rig = useMemo(() => {
    const skin = xexookSkin(model, paper, look, tileLook)
    const { bones: names, parent, pivot } = model.rig
    const bones = names.map(() => new THREE.Bone())
    bones.forEach((b, i) => {
      const pi = parent[i]!
      const pv = pivot[i]!
      const pp: V3 = pi < 0 ? [0, 0, 0] : pivot[pi]!
      b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
      if (pi >= 0) bones[pi]!.add(b)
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
    const attach = bones.map((bone, i) => {
      const g = new THREE.Group()
      const pv = pivot[i]!
      g.position.set(-pv[0], -pv[1], -pv[2])
      bone.add(g)
      return g
    })
    const flapMeshes: THREE.InstancedMesh[] = []
    if (flaps)
      bones.forEach((_, i) => {
        const list = model.flaps[i]!
        if (!list.length) return
        const m = flapMesh(list, _look)
        attach[i]!.add(m)
        flapMeshes.push(m)
      })
    const group = new THREE.Group()
    group.add(body, ...shells)
    // where each head's jaws gape at the bottom of its dip (forward kinematics on the eat clip's pose, the mouth wide
    // open): its fish lies on the ground slantwise across the gape (a fish from the side and from the front), between
    // the lower lip and the snout's tip, touching neither
    const food = model.rig.heads.map((h, i) => {
      const turn = EAT_ORDER.indexOf(i)
      applyPose(bones, model.rig, model.jawShut, eatPose(turn * EAT_TURN + EAT_OPEN, undefined, model.rig.dips))
      group.updateMatrixWorld(true)
      const lip = new THREE.Vector3(...model.mouths[i]!).applyMatrix4(attach[h.jaw]!.matrixWorld)
      const tip = new THREE.Vector3(...model.snouts[i]!).applyMatrix4(attach[h.bone]!.matrixWorld)
      return { x: lip.x + (tip.x - lip.x) * FISH_AT, z: lip.z + (tip.z - lip.z) * FISH_AT, yaw: Math.atan2(-(tip.z - lip.z), tip.x - lip.x) + Math.PI / 4 }
    })
    const dispose = () => {
      skin.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    // where each head holds its fish once snapped up: the builder's bite frame (rest pose), riding the jaw
    const bites = model.bites.map((b) => {
      const z = new THREE.Vector3(...b.x).cross(new THREE.Vector3(...b.y))
      return new THREE.Matrix4().makeBasis(new THREE.Vector3(...b.x), new THREE.Vector3(...b.y), z).setPosition(...b.p)
    })
    return { group, bones, headAttach: model.rig.heads.map((h) => attach[h.bone]!), jawAttach: model.rig.heads.map((h) => attach[h.jaw]!), food, bites, dispose }
  }, [model, paper, flaps, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => model.body.dispose(), [model])

  const eye = useMemo(() => eyeStyle(model.eyeScale), [model])
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...cfg.at.pos), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.at.yaw), new THREE.Vector3(1, 1, 1))
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // the eyes: each hidden only when it faces well away from the live camera (checked every frame)
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const w = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const updateEyes = (camera: THREE.Camera) => {
    model.eyes.forEach((e, i) => {
      const g = eyeGroups.current[i]
      if (!g) return
      const at = rig.headAttach[e.head]!
      at.getWorldQuaternion(w.q)
      w.n.set(...e.spec.n).applyQuaternion(w.q)
      w.p.set(...e.spec.p).applyMatrix4(at.matrixWorld)
      w.to.copy(camera.position).sub(w.p).normalize()
      g.visible = w.to.dot(w.n) > EYE_HIDE
    })
  }

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])
  const fish = useMemo(() => rig.food.map(() => paperFish(shadowTex)), [rig, shadowTex])
  useEffect(() => () => fish.forEach((f) => f.dispose()), [fish])

  const fw = useMemo(
    () => ({
      ground: new THREE.Matrix4(),
      hold: new THREE.Matrix4(),
      p: new THREE.Vector3(),
      p2: new THREE.Vector3(),
      q: new THREE.Quaternion(),
      q2: new THREE.Quaternion(),
      s: new THREE.Vector3(),
      s2: new THREE.Vector3(),
      y: new THREE.Vector3(0, 1, 0),
      one: new THREE.Vector3(1, 1, 1),
    }),
    [],
  )
  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount = {
      legs: v.legs ?? 1,
      necks: v.necks ?? 1,
      heads: v.heads ?? 1,
      jaws: v.jaws ?? 1,
      claws: v.claws ?? 1,
      tail: v.tail ?? 1,
      swim: v.swim ?? 1,
      bob: v.bob ?? 1,
      rate: v.rate ?? 1,
    }
    const clip = anim.clip in CLIPS ? (anim.clip as ClipKey) : 'walk'
    // (the eat clip dips each head by its own rig's dip)
    const play = (t: number, a?: typeof amount) => (clip === 'eat' ? eatPose(t, a, model.rig.dips) : CLIPS[clip](t, a))
    const pose = freeze ? (at === undefined ? FROZEN : play(at)) : play(anim.time, amount)
    applyPose(rig.bones, model.rig, model.jawShut, pose)
    rig.group.updateMatrixWorld()
    updateEyes(state.camera)
    // one fish at a time: the one lying under the head whose turn it is, there until its jaws snap shut on it
    const eating = clip === 'eat' && !(freeze && at === undefined)
    const u = ((freeze ? (at ?? 0) : anim.time * amount.rate) % (EAT_TURN * 3) + EAT_TURN * 3) % (EAT_TURN * 3)
    const turn = Math.floor(u / EAT_TURN)
    const served = EAT_ORDER[turn]
    const ut = u - turn * EAT_TURN
    fish.forEach((f, i) => {
      f.mesh.visible = eating && i === served && ut < EAT_GULP
      if (!f.mesh.visible) return
      // on the ground until the snap, then it leaps into the jaws and is held there, riding the jaw as the head
      // chews and rises, until it's swallowed
      const food = rig.food[i]!
      fw.ground.compose(fw.p.set(food.x, FISH.h, food.z), fw.q.setFromAxisAngle(fw.y, food.yaw + Math.PI), fw.one)
      const k = THREE.MathUtils.smootherstep(ut, EAT_SNAP, EAT_HELD)
      f.shadow.visible = k === 0
      if (k === 0) {
        f.mesh.matrix.copy(fw.ground)
      } else {
        fw.hold.copy(rig.group.matrixWorld).invert().multiply(rig.jawAttach[i]!.matrixWorld).multiply(rig.bites[i]!)
        fw.hold.decompose(fw.p2, fw.q2, fw.s2)
        fw.ground.decompose(fw.p, fw.q, fw.s)
        const gulp = 1 - THREE.MathUtils.smoothstep(ut, EAT_SWALLOW, EAT_GULP)
        f.mesh.matrix.compose(fw.p.lerp(fw.p2, k), fw.q.slerp(fw.q2, k), fw.s.setScalar(Math.max(1e-3, gulp)))
      }
      f.mesh.matrixWorldNeedsUpdate = true
    })
    if (shadow.current) {
      const k = 1 + pose.bob * 2
      shadow.current.scale.set(k, k, k)
    }
  })

  return (
    <group position={cfg.at.pos} rotation-y={cfg.at.yaw}>
      <primitive object={rig.group} />
      {fish.map((f, i) => (
        <primitive key={i} object={f.mesh} />
      ))}
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig would strand the eyes on old heads */}
      <Fragment key={rig.group.uuid}>
        {rig.headAttach.map((head, hi) => (
          <Fragment key={hi}>
            {createPortal(
              model.eyes.map((e, i) =>
                e.head === hi ? (
                  <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
                    <Eye e={e.spec} cam={camLocal} style={eye} />
                  </group>
                ) : null,
              ),
              head,
            )}
          </Fragment>
        ))}
      </Fragment>
      <mesh ref={shadow} position={[-0.1, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[2.3, 1.1]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.2} depthWrite={false} color="#2a1c3a" />
      </mesh>
    </group>
  )
}

export function XexookStage({
  view,
  freeze,
  paper,
  flaps,
  knobs,
  clip,
  at,
  cam,
  target,
}: {
  view: XexookView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  knobs?: string
  clip?: string
  at?: number
  cam?: string
  target?: string
}) {
  const cfg = useMemo(() => {
    const v = (s: string | undefined) => {
      const n = s?.split(',').map(Number)
      return n?.length === 3 && n.every(Number.isFinite) ? (n as V3) : null
    }
    const base = views(BG)[view]
    return { ...base, cam: v(cam) ?? base.cam, target: v(target) ?? base.target }
  }, [view, cam, target])
  const { controls: anim, panel } = useAnimControls(XEXOOK_ANIM, { hidden: freeze, clip })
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
        <XexookBody cfg={cfg} freeze={freeze} at={at} paper={paper} flaps={showFlaps} look={look} tileLook={tileLook} anim={anim} />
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

/** the fox keeps its own silhouette flaps */
const FOX_OUTLINE: OutlineFlapSettings = { ...OUTLINE, lift: 0.46, liftJitter: 0.12, spinJitter: 0.25 }
