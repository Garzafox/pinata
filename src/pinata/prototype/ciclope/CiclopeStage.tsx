// PROTOTYPE — el cíclope on a plain stage (?view=side|threequarter|front|withfox, ?clip=walk|idle|eat|display,
// ?freeze=1, ?at=<s>: with freeze, the clip held at that time; ?cam=x,y,z and ?target=x,y,z: any camera), with the
// animation panel. Same paper, lights and eye as the fox and the burro so they read as one world; `withfox` stands
// it next to the fox. ?paper=relief (default: the tile mosaic with per-tile relief) | tiles | strips; ?flaps=1|0.
// The alebrije's painted pattern is drawn per fragment over the tiles (see decalPatch).
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { EYEBALL, Eye, type EyeStyle } from '../paper/Eye'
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
  CICLOPE_PAPER,
  type Ciclope,
  type Decal,
  FROZEN,
  LEAF_INK,
  MESH_SIMPLIFY,
  MOUTH_INK,
  PALETTE,
  REGIONS,
  TILE_H,
  TILE_W,
  WASH,
  CLIMB,
  CLIMB_LENGTH,
  CLIMB_YAW,
  LASER,
  THROW,
  TREE_X,
  applyPose,
  climbPose,
  displayPose,
  laserPose,
  throwPose,
  eatPose,
  idlePose,
  walkPose,
} from './ciclope'
import s from './Ciclope.module.css'

export type CiclopeView = 'side' | 'threequarter' | 'front' | 'withfox'

interface ViewConfig {
  bg: string
  cam: V3
  target: V3
  fov: number
  /** where it stands (world) and its heading (rad about y; 0 = facing +x) */
  at: { pos: V3; yaw: number }
  fox: V3 | null
  /** the frozen pose's head turn for this camera (+ = toward its left) */
  headYaw: number
}

const PAPER: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1 }
const BARE = BARE_REGIONS.map((r) => REGIONS.indexOf(r))

/** The one big eye: a deep blue iris ringed with neon cyan spokes round a black pupil, on a navy eyeball with thin
 * yellow lines, a slim dark rim (the violet lid rolls round it are sculpted into the head). The lid caps are half
 * spheres turned back into the head (under the rolls) at rest, and come down to meet in the middle to blink. */
const eyeStyle = (scale: number, lidMap: THREE.Texture): EyeStyle => ({
  scale,
  mound: false,
  iris: 0.6,
  rim: 'pink',
  gaze: 'forward',
  slide: 0,
  rimColors: ['#15185e', '#15185e'],
  rimTube: 0.0015,
  rimRadius: 0.0575,
  innerTube: 0,
  irisColor: '#1d3ce8',
  ball: '#161a74',
  pupil: 0.44,
  pupilLift: 0.012,
  // (on the near side from the side views: at the far side it stood out past the ball's outline in profile)
  glint: [-0.3, 0.36],
  // (the caps flat like the ball's dome: closed, they lie on it instead of standing out as a beak)
  lid: { color: '#9b4dff', map: lidMap, cover: 0.5, depth: 0.72 },
  lowerLid: { color: '#9b4dff', map: lidMap, cover: 0.5, depth: 0.72 },
  // half the segments, and only the front halves of the eyeball, iris, pupil and glint (the backs are in the socket;
  // the llama's and the vaca's): the same eye in far fewer triangles
  detail: 0.5,
  front: true,
  spokes: {
    iris: { color: '#2fe0ff', count: 24, width: 0.0034, from: 0.5, to: 0.94 },
    ball: { color: '#ffd31f', count: 32, width: 0.0014, from: 0.66, to: 0.97 },
  },
})
/** how far the iris slides for a full look (eye units), where it rests (down a little: the ball is tilted up with the
 * head's front, the gaze stays level) and how flat its layers are (the iris, pupil and glint pressed onto the ball, so
 * nothing stands proud of the lid rolls in the side views) */
const LOOK = 0.02
const IRIS_REST = -0.005
const IRIS_FLAT = 0.4
/** the iris never slides further from the eyeball's centre than this (eye units): its edge stays on the ball */
const IRIS_REACH = 0.022
/** how far the iris's base sits under the ball's tangent plane where it rests (eye units): the rest pose's 0.024 under
 * the ball's front (0.029), which its flattened dome just fills */
const IRIS_SINK = 0.005

/**
 * Seats the iris on the eyeball at a slide of (x, y) from the eye's centre: the ball is a dome squashed to half its
 * depth, so an iris slid across a flat plane sank into it on the side toward the middle (the ball rises there). It
 * stands on the ball's surface at that point instead, turned to the surface's normal: the dome is convex, so it lies
 * under its tangent plane everywhere and can't come up through the iris. At rest this is the old seat (z ≈ 0.024).
 */
function seatIris(g: THREE.Group, x: number, y: number, t: { n: THREE.Vector3; z: THREE.Vector3 }) {
  const d = Math.hypot(x, y)
  if (d > IRIS_REACH) {
    x *= IRIS_REACH / d
    y *= IRIS_REACH / d
  }
  const a = EYEBALL
  const c = EYEBALL * 0.5
  const z = c * Math.sqrt(Math.max(0, 1 - (x * x + y * y) / (a * a)))
  // the ellipsoid's normal there
  t.n.set(x / (a * a), y / (a * a), z / (c * c)).normalize()
  g.position.set(x, y, z).addScaledVector(t.n, -IRIS_SINK)
  g.quaternion.setFromUnitVectors(t.z, t.n)
  g.scale.set(1, 1, IRIS_FLAT)
}
/** how far each lid cap is turned back, open (rad): a blink turns it down to meet the other, and a hair past (so no
 * seam of the eyeball shows between them) */
const LID_OPEN = 1.35
const LID_PAST = 0.08

/** The lid caps' paper: the body's tiles (brick rows of TILE_W × TILE_H, each its own shade, dark seams between), as
 * a repeating texture laid round the cap (a sphere's uv: u round it, v from its pole to its edge), so a blink closes
 * tiled paper over the eye, not a smooth plastic dome. */
function lidTiles(eyeScale: number) {
  const cols = 8
  const rows = 8
  const px = 32
  const c = document.createElement('canvas')
  c.width = cols * px
  c.height = rows * px
  const g = c.getContext('2d')!
  g.fillStyle = 'rgb(120,110,140)'
  g.fillRect(0, 0, c.width, c.height)
  for (let j = 0; j < rows; j++)
    for (let i = -1; i < cols; i++) {
      const x = i * px + (j % 2 ? px / 2 : 0)
      const v = 212 + ((((i + 1) * 73 + j * 151) % 17) / 16) * 43
      g.fillStyle = `rgb(${v},${v},${v})`
      g.fillRect(x + 1.5, j * px + 1.5, px - 3, px - 3)
      // (a lighter top edge: the tile's lip, as the relief paper catches it)
      g.fillStyle = 'rgba(255,255,255,0.35)'
      g.fillRect(x + 1.5, j * px + 1.5, px - 3, 3)
    }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  // the cap's radius in model units, round it and from its pole to its edge (a quarter circle, squashed by its depth)
  const r = EYEBALL * 1.04 * eyeScale
  t.repeat.set(Math.max(1, Math.round((2 * Math.PI * r) / TILE_W / cols)), (0.5 * Math.PI * r * 0.85) / TILE_H / rows)
  return t
}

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

/** the eye shows while its facing · the direction to the camera is above this: it faces forward and bulges, so it
 * stays through the side views and only goes when the camera is well behind it */
const EYE_HIDE = -0.35

/** the photo's salmon-pink wall, lightened: the indigo and the neon both read on it */
const BG = '#f7dcd2'
const AT_ORIGIN = { pos: [0, 0, 0] as V3, yaw: 0 }
const VIEWS: Record<CiclopeView, ViewConfig> = {
  side: { bg: BG, cam: [-0.14, 0.8, 4.4], target: [-0.14, 0.66, 0], fov: 30, at: AT_ORIGIN, fox: null, headYaw: 0.4 },
  threequarter: { bg: BG, cam: [2.55, 1.55, 2.8], target: [-0.1, 0.64, 0], fov: 30, at: AT_ORIGIN, fox: null, headYaw: 0.12 },
  front: { bg: BG, cam: [4.0, 0.95, 0], target: [0, 0.72, 0], fov: 30, at: AT_ORIGIN, fox: null, headYaw: 0 },
  withfox: {
    bg: BG,
    cam: [2.6, 2.8, -5.2],
    target: [-0.8, 0.7, -1.05],
    fov: 39,
    at: { pos: [0.1, 0, -0.75], yaw: 0 },
    fox: [-1.85, 0, -1.35],
    headYaw: -0.25,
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

/** The deepest band of MOUTH_INK (the throat) drawn flat, after the lights (see the burro's flatMouth). */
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

/** GLSL twin of decalDist in ./ciclope.ts: a decal's signed distance at its own coordinates q. */
const DECAL_GLSL = (n: number) => `
        attribute_placeholder
        varying vec4 vDecal;
        uniform vec4 uDecalA[${n}];
        uniform vec4 uDecalB[${n}];
        uniform vec3 uDecalC[${n}];
        float dVesica(vec2 p, float b, float w) {
          p = abs(p);
          float r = (b * b / w + w) * 0.5;
          float d = r - w;
          return (p.y - b) * d > p.x * b ? length(p - vec2(0.0, b)) : length(p + vec2(d, 0.0)) - r;
        }
        float vesW(float y, float b, float w) {
          float r = (b * b / w + w) * 0.5;
          return sqrt(max(0.0, r * r - y * y)) - (r - w);
        }
        float decalDist(vec2 q, vec4 A, vec4 B) {
          float kind = A.x;
          if (kind < 1.5) return length(q) - A.y;
          if (kind < 2.5) {
            float a = A.y / (6.2831853 * A.z);
            float rho = length(q);
            float th = atan(q.y, q.x);
            if (th < 0.0) th += 6.2831853;
            float t = floor((rho / a - th) / 6.2831853);
            float best = rho - A.w * 1.3;
            for (int i = 0; i < 2; i++) {
              float r = a * (th + 6.2831853 * (t + float(i)));
              if (r >= 0.0 && r <= A.y) best = min(best, abs(rho - r) - A.w);
            }
            return best;
          }
          if (kind < 3.5) {
            float k = floor(q.y / A.z + (A.y - 1.0) * 0.5 + 0.5);
            float best = 1.0;
            for (int i = -1; i <= 1; i++) {
              float j = k + float(i);
              if (j < 0.0 || j > A.y - 1.0) continue;
              float dv = q.y - (j - (A.y - 1.0) * 0.5) * A.z - q.x * B.y;
              float h = clamp(q.x / A.w, 0.0, 1.0);
              best = min(best, length(vec2(q.x - h * A.w, dv)) - B.x * (1.0 - 0.65 * h));
            }
            return best;
          }
          if (kind < 4.5) return dVesica(vec2(q.y, q.x), A.y * 0.5, A.z);
          if (kind < 5.5) {
            float L = A.y;
            float w = vesW(q.x - L * 0.5, L * 0.5, A.z);
            float av = abs(q.y);
            float d = 1.0;
            if (q.x > max(0.1 * L, ${LEAF_INK.from.toFixed(4)}) && q.x < 0.9 * L) d = min(d, av - ${LEAF_INK.mid.toFixed(4)});
            if (av > ${LEAF_INK.mid.toFixed(4)} && av < w - ${LEAF_INK.rim.toFixed(4)} && q.x > max(0.12 * L, ${(LEAF_INK.from + 0.02).toFixed(4)}) && q.x < 0.84 * L) {
              float t = q.x - ${LEAF_INK.slant.toFixed(3)} * av;
              float e = abs(fract(t / ${LEAF_INK.period.toFixed(4)} + 0.5) - 0.5) * ${LEAF_INK.period.toFixed(4)};
              d = min(d, e / ${Math.hypot(1, LEAF_INK.slant).toFixed(4)} - ${LEAF_INK.vein.toFixed(4)});
            }
            return d;
          }
          if (kind < 6.5) return q.x;
          if (kind < 7.5) return -1.0;
          if (kind < 8.5) {
            float w = B.x < 0.0 ? -q.y : q.y;
            float phi = clamp(atan(q.x, w + A.w), 0.0, A.z);
            vec2 t = vec2(A.w * sin(phi), -A.w + A.w * cos(phi));
            return min(length(vec2(q.x, w)) - A.y, length(vec2(q.x, w) - t) - A.y * 0.8 * (1.0 - phi / A.z));
          }
          float k = 6.2831853 / A.w;
          float dv = abs(q.y - A.z * sin(k * q.x)) / length(vec2(1.0, A.z * k * cos(k * q.x)));
          return max(dv - B.x, abs(q.x) - A.y);
        }`

/**
 * The alebrije's pattern over the paper (dots, spirals, comb strokes, leaf motifs, the crest's rims and veins, wave
 * rings, the mouth's inside): each vertex carries a decal's own 2D coordinates and its id (`decal`), so the shapes are
 * worked out per fragment from coordinates that interpolate exactly, and their edges are crisp at any mesh size. A
 * triangle spanning two decals has a fractional id there and draws neither. Drawn before the lights, like ink: plain
 * colour, no tile relief under it. Under it, the washes (`wash` per vertex: the underside's light blue, 0 … 1, and
 * the lids' violet, a signed distance to their crease cut hard at 0.5): each tile's paper recoloured, keeping its own shade and relief, so their edges run smoothly round
 * the form instead of stepping by voxel.
 */
function decalPatch(material: THREE.Material, decals: Decal[], relief: boolean) {
  const n = decals.length
  const A = decals.map((d) => new THREE.Vector4(...d.a))
  const B = decals.map((d) => new THREE.Vector4(...d.b))
  const C = decals.map((d) => new THREE.Color().setRGB(d.color[0] / 255, d.color[1] / 255, d.color[2] / 255, THREE.SRGBColorSpace))
  const wash = WASH.map((c) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace))
  const lb = PALETTE.cobalt
  const leafBase = new THREE.Color().setRGB(lb[0] / 255, lb[1] / 255, lb[2] / 255, THREE.SRGBColorSpace)
  const compile = material.onBeforeCompile.bind(material)
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer)
    shader.uniforms.uDecalA = { value: A }
    shader.uniforms.uDecalB = { value: B }
    shader.uniforms.uDecalC = { value: C }
    shader.uniforms.uWash = { value: wash }
    shader.uniforms.uLeafBase = { value: leafBase }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n        attribute vec4 decal;\n        varying vec4 vDecal;\n        attribute vec2 wash;\n        varying vec2 vWash;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n        vDecal = decal;\n        vWash = wash;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${DECAL_GLSL(n).replace('attribute_placeholder', '')}\n        varying vec2 vWash;\n        uniform vec3 uWash[2];\n        uniform vec3 uLeafBase;`)
      .replace(
        '#include <normal_fragment_maps>',
        `{
          // the washes: the tile's own shade (its colour over its region's) carried onto the wash's colour
          vec3 base = uPal[int(tileId.w + 0.5)];
          float tone = dot(diffuseColor.rgb, vec3(1.0)) / max(dot(base, vec3(1.0)), 1e-4);
          diffuseColor.rgb = mix(diffuseColor.rgb, uWash[0] * tone, clamp(vWash.x, 0.0, 1.0) * (1.0 - inkMask));
          // (the lids' is a signed distance to their crease: cut hard there, a clean band)
          float lw = fwidth(vWash.y) * 0.75 + 1e-4;
          diffuseColor.rgb = mix(diffuseColor.rgb, uWash[1] * tone, smoothstep(0.5 - lw, 0.5 + lw, vWash.y) * (1.0 - inkMask));
        }
        {
          float di = vDecal.z;
          float fi = floor(di + 0.5);
          // only on triangles whose corners all carry the same decal (a triangle spanning two ids passes through every
          // id between them: those fragments drew stray specks of other decals' colours)
          if (fi > 0.5 && abs(di - fi) < 0.02 && fwidth(di) < 1e-3) {
            int i = int(fi);
            // a leaf: the head's cobalt up to where it leaves the casque, cut on the leaf's own coordinates (the
            // painted regions' edge there stepped tile by tile into a sawtooth)
            if (uDecalA[i].x > 4.5 && uDecalA[i].x < 5.5) {
              vec3 base = uPal[int(tileId.w + 0.5)];
              float tone = dot(diffuseColor.rgb, vec3(1.0)) / max(dot(base, vec3(1.0)), 1e-4);
              float bw = fwidth(vDecal.x) * 0.75 + 1e-5;
              diffuseColor.rgb = mix(diffuseColor.rgb, uLeafBase * tone, 1.0 - smoothstep(-bw, bw, vDecal.x - ${(LEAF_INK.from - 0.005).toFixed(4)}));
            }
            float d = decalDist(vDecal.xy, uDecalA[i], uDecalB[i]);
            float aa = fwidth(d) * 0.75 + 1e-5;
            float w = 1.0 - smoothstep(-aa, aa, d);
            diffuseColor.rgb = mix(diffuseColor.rgb, uDecalC[i], w);
            inkMask = max(inkMask, w);
            ${relief ? 'reliefN = normalize(mix(reliefN, normalize(vObjN), w));' : ''}
          }
        }
        #include <normal_fragment_maps>`,
      )
  }
  const key = material.customProgramCacheKey.bind(material)
  material.customProgramCacheKey = () => `${key()}-decal${n}`
}

function ciclopeSkin(model: Ciclope, paper: PaperMode, strips: StripLook, tiles: TileLook) {
  if (paper === 'strips') {
    const keepOff = model.eyes.map((e) => ({ p: e.p, r: 0.09 * model.eyeScale }))
    const p = stripPaper(model.tiles, strips, CICLOPE_PAPER(), { keepOff, bare: BARE })
    return { material: p.base as THREE.Material, shells: p.shells as THREE.Material[], dispose: p.dispose }
  }
  const { material, texture } = tileMaterial(model.tiles, tiles, CICLOPE_PAPER(), { bare: BARE, ink: MOUTH_INK })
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

/** A paper stone for the throw clip: a faceted grey pebble. */
function paperStone() {
  const geo = new THREE.IcosahedronGeometry(THROW.r, 0)
  geo.scale(1, 0.8, 0.9)
  const mat = new THREE.MeshStandardMaterial({ color: '#9b93a6', roughness: 1, flatShading: true })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.visible = false
  return { mesh, dispose: () => (geo.dispose(), mat.dispose()) }
}

/** the stroma's colour as the laser charges (0 → 1): the eye's own cyan, violet, magenta, orange, white-hot */
const STROMA = ['#2fe0ff', '#8a5cff', '#ff2e9a', '#ff8a1f', '#fff1b8'].map((c) => new THREE.Color(c))
/** the iris under it, heating from its deep blue to a deep ember, always well under the stroma's value so the spokes
 * stay spokes (heated as brightly, they melted into one disc) */
const IRIS_HEAT = ['#1d3ce8', '#2e1c9a', '#5a0f62', '#7a1420', '#8a2a08'].map((c) => new THREE.Color(c))
const PUPIL = new THREE.Color('#0c0605')
const PUPIL_HOT = new THREE.Color('#fff6e0')
const RAYS = new THREE.Color('#ffd31f')
const RAYS_HOT = new THREE.Color('#fff6c8')
const WHITE = new THREE.Color('#ffffff')
/** the beam's glow round its white core: the stroma's magenta (in the white-hot stroma's own colour it read as a plain
 * white bar) */
const BEAM = new THREE.Color('#ff2e7a')
const ramp = (stops: THREE.Color[], k: number, out: THREE.Color) => {
  const x = Math.min(0.9999, Math.max(0, k)) * (stops.length - 1)
  const i = Math.floor(x)
  return out.lerpColors(stops[i]!, stops[i + 1]!, x - i)
}

/**
 * The laser's charge on the eye (the shared Eye's iris group, `g`: its children are the stroma's spokes, the iris, the
 * pupil and the glint; the eyeball's rays are a sibling): the stroma runs through STROMA and spins, pulsing toward
 * white faster as it fills; the iris heats; the pupil closes, and turns white-hot while the beam is on; the rays
 * brighten. At charge 0 every colour is the eye's own. Returns the stroma's colour (for the glow and the beam).
 */
function chargeEye(g: THREE.Group, charge: number, spin: number, beam: number, t: number, out: THREE.Color) {
  const [spokes, iris, pupil] = g.children as THREE.Mesh[]
  const pulse = 0.5 + 0.5 * Math.sin(2 * Math.PI * (2 + 10 * charge) * t)
  ramp(STROMA, charge, out).lerp(WHITE, 0.35 * charge * charge * pulse + 0.5 * beam)
  if (spokes) {
    ;(spokes.material as THREE.MeshBasicMaterial).color.copy(out)
    spokes.rotation.z = spin
  }
  if (iris) {
    const m = iris.material as THREE.MeshStandardMaterial
    ramp(IRIS_HEAT, charge, m.color)
    m.emissive.copy(m.color).multiplyScalar(0.3 * charge)
  }
  if (pupil) {
    const k = 1 - 0.45 * charge
    pupil.scale.set(k, k, 0.35)
    ;(pupil.material as THREE.MeshStandardMaterial).color.lerpColors(PUPIL, PUPIL_HOT, beam)
  }
  const rays = g.parent?.children.find((o) => (o as THREE.Mesh).material instanceof THREE.MeshBasicMaterial) as THREE.Mesh | undefined
  if (rays) (rays.material as THREE.MeshBasicMaterial).color.lerpColors(RAYS, RAYS_HOT, charge * (0.4 + 0.6 * pulse))
  return out
}

/** The laser's beam (a white-hot core in an additive glow, a unit long up +y, scaled to length), a flare where it hits
 * the ground, and a scorch there that fades after. */
function laserBeam() {
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 12, 1, true)
  cyl.translate(0, 0.5, 0)
  const ball = new THREE.SphereGeometry(1, 16, 12)
  const disc = new THREE.CircleGeometry(1, 28)
  const coreMat = new THREE.MeshBasicMaterial({ color: '#fffbe8' })
  // (normal blending: added onto the light background, the glow saturated to plain white)
  const glowMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false })
  const flareMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false })
  const scorchMat = new THREE.MeshBasicMaterial({ color: '#2a1030', transparent: true, opacity: 0, depthWrite: false })
  const core = new THREE.Mesh(cyl, coreMat)
  const glow = new THREE.Mesh(cyl, glowMat)
  const flare = new THREE.Mesh(ball, flareMat)
  const scorch = new THREE.Mesh(disc, scorchMat)
  scorch.rotation.x = -Math.PI / 2
  const beam = new THREE.Group()
  beam.add(core, glow, flare)
  const group = new THREE.Group()
  group.add(beam, scorch)
  return {
    group,
    beam,
    core,
    glow,
    flare,
    scorch,
    dispose: () => {
      for (const g of [cyl, ball, disc]) g.dispose()
      for (const m of [coreMat, glowMat, flareMat, scorchMat]) m.dispose()
    },
  }
}

/**
 * A paper tree for the climb clip (shown only then): a faceted cardboard trunk flaring at its foot, standing where the
 * cíclope's feet meet it once it pitches up (TREE_X), two short branches out to the back and sides with clumps of
 * paper leaves, and a canopy above the frame's top.
 */
function paperTree() {
  const group = new THREE.Group()
  const bark = new THREE.MeshStandardMaterial({ color: '#9a5a34', roughness: 1, flatShading: true })
  const leaf = new THREE.MeshStandardMaterial({ color: '#3fae4a', roughness: 1, flatShading: true })
  const r = CLIMB.r
  const trunkGeo = new THREE.LatheGeometry(
    [
      [1.45, 0],
      [1.1, 0.1],
      [1.0, 0.3],
      [0.92, 1.6],
      [0.82, 2.9],
    ].map(([k, y]) => new THREE.Vector2(r * k!, y!)),
    11,
  )
  const branchGeo = new THREE.CylinderGeometry(0.035, 0.06, 0.5, 7)
  branchGeo.translate(0, 0.25, 0)
  const clumpGeo = new THREE.IcosahedronGeometry(0.2, 0)
  const trunk = new THREE.Mesh(trunkGeo, bark)
  trunk.position.set(TREE_X, 0, 0)
  group.add(trunk)
  // (out to the back and sides, away from the bark the cíclope climbs)
  for (const [y, yaw, tilt] of [
    [1.75, 0.9, 0.95],
    [2.2, -1.1, 0.8],
  ] as const) {
    const branch = new THREE.Group()
    branch.position.set(TREE_X, y, 0)
    branch.rotation.set(0, yaw, -tilt, 'YXZ')
    branch.add(new THREE.Mesh(branchGeo, bark))
    const clump = new THREE.Mesh(clumpGeo, leaf)
    clump.position.set(0, 0.55, 0)
    clump.scale.set(1, 0.7, 1)
    branch.add(clump)
    group.add(branch)
  }
  const canopy = new THREE.Mesh(clumpGeo, leaf)
  canopy.position.set(TREE_X, 3.0, 0)
  canopy.scale.set(3, 1.6, 3)
  group.add(canopy)
  return {
    mesh: group,
    dispose: () => {
      for (const g of [trunkGeo, branchGeo, clumpGeo]) g.dispose()
      for (const m of [bark, leaf]) m.dispose()
    },
  }
}

/** the flower stands a little to the cíclope's right, so the low front view sees into the mouth past it */
const FLOWER_Z = -0.06
/** A paper flower on a stem for the eat clip (shown only then): a stem, six magenta petals round a yellow heart. */
function paperFlower({ x, h }: { x: number; h: number }) {
  const group = new THREE.Group()
  const stemMat = new THREE.MeshStandardMaterial({ color: '#2e9a45', roughness: 1, flatShading: true })
  const petalMat = new THREE.MeshStandardMaterial({ color: '#ff2e7a', roughness: 1, flatShading: true, side: THREE.DoubleSide })
  const heartMat = new THREE.MeshStandardMaterial({ color: '#ffd31f', roughness: 1, flatShading: true })
  const stemGeo = new THREE.CylinderGeometry(0.008, 0.011, h, 6)
  const petalGeo = new THREE.CircleGeometry(0.035, 6)
  const heartGeo = new THREE.SphereGeometry(0.022, 8, 6)
  const stem = new THREE.Mesh(stemGeo, stemMat)
  stem.position.set(x, h / 2, FLOWER_Z)
  group.add(stem)
  const head = new THREE.Group()
  head.position.set(x, h, FLOWER_Z)
  // facing up and a little toward the cíclope
  head.rotation.set(0, 0, 0.5)
  // the six petals merged into one mesh (one draw call, not six)
  const petal = new THREE.Object3D()
  const petalsGeo = mergeGeometries(
    Array.from({ length: 6 }, (_, i) => {
      const a = (i / 6) * Math.PI * 2
      petal.position.set(Math.cos(a) * 0.036, 0.004, Math.sin(a) * 0.036)
      petal.rotation.set(-Math.PI / 2 + 0.25 * Math.sin(a), 0, 0)
      petal.scale.set(1, 0.6, 1)
      petal.rotateZ(a)
      petal.updateMatrix()
      return petalGeo.clone().applyMatrix4(petal.matrix)
    }),
  )
  head.add(new THREE.Mesh(petalsGeo, petalMat))
  const heart = new THREE.Mesh(heartGeo, heartMat)
  heart.scale.set(1, 0.6, 1)
  head.add(heart)
  group.add(head)
  return {
    mesh: group,
    dispose: () => {
      for (const g of [stemGeo, petalGeo, petalsGeo, heartGeo]) g.dispose()
      for (const m of [stemMat, petalMat, heartMat]) m.dispose()
    },
  }
}

/** The animation panel: which clip, and how much of each motion. */
const CICLOPE_ANIM: AnimSpec = {
  pinata: 'ciclope',
  clips: [
    { key: 'walk', label: 'Walk' },
    { key: 'idle', label: 'Idle' },
    { key: 'eat', label: 'Eat' },
    { key: 'display', label: 'Display' },
    { key: 'climb', label: 'Climb a tree' },
    { key: 'throw', label: 'Throw a stone' },
    { key: 'laser', label: 'Laser eye' },
  ],
  duration: Math.max(6.4, CLIMB_LENGTH, THROW.length, LASER.length),
  channels: [
    { key: 'legs', label: 'Legs', value: 1 },
    { key: 'head', label: 'Head and jaw', value: 1 },
    { key: 'eye', label: 'Eye (look, blink)', value: 1 },
    { key: 'crest', label: 'Crest', value: 1 },
    { key: 'tail', label: 'Tail coil', value: 1 },
    { key: 'bob', label: 'Body (bob, rock, sway)', value: 1 },
    { key: 'rate', label: 'Rate', value: 1, min: 0.25, max: 2.5, only: ['walk', 'eat', 'display', 'climb', 'throw', 'laser'] },
  ],
}
const CLIPS = { walk: walkPose, idle: idlePose, eat: eatPose, display: displayPose, climb: climbPose, throw: throwPose, laser: laserPose } as const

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

function CiclopeBody({ mesh, ...props }: Props & { mesh: 'simple' | 'full' }) {
  const model = useBaked('ciclope', bakers.ciclope, OUTLINE, mesh === 'full' ? null : MESH_SIMPLIFY)
  return model ? <CiclopeModel {...props} model={model} /> : null
}

function CiclopeModel({ cfg, freeze, at, model, paper, flaps, look, tileLook, anim }: Props & { model: Ciclope }) {
  const rig = useMemo(() => {
    const skin = ciclopeSkin(model, paper, look, tileLook)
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
    // the tongue: a flat pink paper tongue lying on the mouth's floor, riding the jaw: thick at the root, tapering to
    // a neck and a round, slightly bulbous tip. It flicks out along its length: the taper stretches (scaled along x),
    // the tip stays round and rides its end.
    const r0 = model.tongue.r
    const profile = [
      [0.0, 1.0],
      [0.3, 0.92],
      [0.65, 0.76],
      [0.86, 0.7],
      [1.0, 0.74],
    ].map(([x, k]) => new THREE.Vector2(r0 * k!, x!))
    const tongueGeo = new THREE.LatheGeometry(profile, 14)
    tongueGeo.rotateZ(-Math.PI / 2)
    const tipGeo = new THREE.SphereGeometry(r0 * 0.9, 14, 10)
    const tongueMat = new THREE.MeshStandardMaterial({ color: '#ff6ea0', roughness: 0.7 })
    const tongue = new THREE.Group()
    tongue.position.set(...model.tongue.p)
    tongue.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3(...model.tongue.dir))
    // flattened: broad, not a rod
    tongue.scale.set(1, 0.62, 1.2)
    const tongueBody = new THREE.Mesh(tongueGeo, tongueMat)
    const tongueTip = new THREE.Mesh(tipGeo, tongueMat)
    tongue.add(tongueBody, tongueTip)
    attach[3]!.add(tongue)
    const group = new THREE.Group()
    group.add(body, ...shells)
    const dispose = () => {
      skin.dispose()
      tongueGeo.dispose()
      tipGeo.dispose()
      tongueMat.dispose()
      for (const m of flapMeshes) {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
    return { group, bones, headAttach: attach[2]!, tongue: { group: tongue, body: tongueBody, tip: tongueTip }, dispose }
  }, [model, paper, flaps, look, tileLook])
  useEffect(() => () => rig.dispose(), [rig])
  useEffect(() => () => model.body.dispose(), [model])

  const lidMap = useMemo(() => lidTiles(model.eyeScale), [model])
  useEffect(() => () => lidMap.dispose(), [lidMap])
  const eye = useMemo(() => eyeStyle(model.eyeScale, lidMap), [model, lidMap])
  const camLocal = useMemo(() => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...cfg.at.pos), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.at.yaw), new THREE.Vector3(1, 1, 1))
    return new THREE.Vector3(...cfg.cam).applyMatrix4(m.invert())
  }, [cfg])

  // the eye: hidden only when it faces well away from the live camera (checked every frame); its iris and lids are
  // moved per frame (the look and the blink)
  const eyeGroups = useRef<(THREE.Group | null)[]>([])
  const iris = useRef<THREE.Group | null>(null)
  const irisTmp = useMemo(() => ({ n: new THREE.Vector3(), z: new THREE.Vector3(0, 0, 1) }), [])
  const lids = useRef<{ upper: THREE.Group | null; lower: THREE.Group | null }>({ upper: null, lower: null })
  const w = useMemo(() => ({ p: new THREE.Vector3(), n: new THREE.Vector3(), to: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  // the Eye's slim rim rings (found once): hidden while the lids are closed, which they would stand through
  const rims = useRef<THREE.Object3D[] | null>(null)
  const updateEyes = (camera: THREE.Camera, blink: number) => {
    model.eyes.forEach((e, i) => {
      const g = eyeGroups.current[i]
      if (!g) return
      if (!rims.current) {
        const found: THREE.Object3D[] = []
        g.traverse((o) => (o as THREE.Mesh).geometry?.type === 'TorusGeometry' && found.push(o))
        if (found.length) rims.current = found
      }
      for (const r of rims.current ?? []) r.visible = blink < 0.6
      rig.headAttach.getWorldQuaternion(w.q)
      w.n.set(...e.n).applyQuaternion(w.q)
      w.p.set(...e.p).applyMatrix4(rig.headAttach.matrixWorld)
      w.to.copy(camera.position).sub(w.p).normalize()
      g.visible = w.to.dot(w.n) > EYE_HIDE
    })
  }

  const flower = useMemo(() => paperFlower(model.food), [model])
  useEffect(() => () => flower.dispose(), [flower])
  const tree = useMemo(() => paperTree(), [])
  const stone = useMemo(() => paperStone(), [])
  useEffect(() => () => stone.dispose(), [stone])
  const laser = useMemo(() => laserBeam(), [])
  useEffect(() => () => laser.dispose(), [laser])
  const outer = useRef<THREE.Group>(null)
  const glow = useRef<THREE.PointLight>(null)
  const fx = useMemo(() => ({ color: new THREE.Color(), p: new THREE.Vector3(), d: new THREE.Vector3(), hit: new THREE.Vector3(), q: new THREE.Quaternion(), q2: new THREE.Quaternion(), up: new THREE.Vector3(0, 1, 0), heat: 0 }), [])
  const turn = useRef<THREE.Group>(null)
  useEffect(() => () => tree.dispose(), [tree])

  const shadow = useRef<THREE.Mesh>(null)
  useFrame((state, dt) => {
    advance(anim, dt)
    const v = anim.values
    const amount = { legs: v.legs ?? 1, head: v.head ?? 1, eye: v.eye ?? 1, crest: v.crest ?? 1, tail: v.tail ?? 1, bob: v.bob ?? 1, rate: v.rate ?? 1 }
    const clip = anim.clip in CLIPS ? (anim.clip as keyof typeof CLIPS) : 'walk'
    const pose = freeze ? (at === undefined ? { ...FROZEN, headYaw: cfg.headYaw } : CLIPS[clip](at, cfg.headYaw)) : CLIPS[clip](anim.time, cfg.headYaw, amount)
    applyPose(rig.bones, model.rig, model.jawShut, pose)
    if (iris.current) seatIris(iris.current, -pose.look[0] * LOOK, IRIS_REST + pose.look[1] * LOOK, irisTmp)
    const lidTurn = -LID_OPEN * (1 - pose.blink) + LID_PAST * pose.blink
    if (lids.current.upper) lids.current.upper.rotation.x = lidTurn
    if (lids.current.lower) lids.current.lower.rotation.x = lidTurn
    // the tongue only when the mouth is open, flicking out along its length (its tip riding the end)
    rig.tongue.group.visible = pose.jaw > 0.04
    const tl = model.tongue.len + (model.tongue.reach - model.tongue.len) * pose.tongue
    rig.tongue.body.scale.set(tl, 1, 1)
    rig.tongue.tip.position.set(tl, 0, 0)
    tree.mesh.visible = clip === 'climb' && !(freeze && at === undefined)
    if (turn.current) turn.current.rotation.y = tree.mesh.visible ? CLIMB_YAW : 0
    ;(turn.current ?? rig.group).updateMatrixWorld()
    updateEyes(state.camera, pose.blink)
    // the thrown stone
    stone.mesh.visible = pose.stone !== null
    if (pose.stone) {
      stone.mesh.position.set(...pose.stone.p)
      stone.mesh.rotation.set(0.4, 0.2, -pose.stone.spin)
    }
    // the laser: the iris charging, the glow on the face, the beam from the eye to the ground
    const now = freeze && at !== undefined ? at : anim.time
    if (iris.current) chargeEye(iris.current, pose.charge, pose.spin, pose.beam, now, fx.color)
    fx.heat = pose.beam > 0.01 ? 1 : Math.max(0, fx.heat - dt / 1.6)
    const e = model.eyes[0]
    const o = outer.current
    if (e && o) {
      rig.headAttach.getWorldQuaternion(fx.q)
      fx.d.set(...e.n).applyQuaternion(fx.q).normalize()
      fx.p.set(...e.p).applyMatrix4(rig.headAttach.matrixWorld).addScaledVector(fx.d, EYEBALL * model.eyeScale * 0.45)
      if (glow.current) {
        glow.current.position.copy(fx.p).addScaledVector(fx.d, 0.12)
        o.worldToLocal(glow.current.position)
        glow.current.color.copy(fx.color)
        glow.current.intensity = 0.5 * pose.charge ** 2 + 1.0 * pose.beam
      }
      const len = fx.d.y < -0.02 ? Math.min(6, fx.p.y / -fx.d.y) : 6
      fx.hit.copy(fx.p).addScaledVector(fx.d, len)
      laser.beam.visible = pose.beam > 0.01
      if (laser.beam.visible) {
        const w = pose.beam * (1 + 0.12 * Math.sin(2 * Math.PI * 23 * now))
        o.worldToLocal(laser.beam.position.copy(fx.p))
        fx.q.setFromUnitVectors(fx.up, fx.d)
        laser.beam.quaternion.copy(o.getWorldQuaternion(fx.q2).invert().multiply(fx.q))
        laser.core.scale.set(0.007 * w, len, 0.007 * w)
        laser.glow.scale.set(0.022 * w, len, 0.022 * w)
        ;(laser.glow.material as THREE.MeshBasicMaterial).color.copy(BEAM)
        laser.flare.position.set(0, len, 0)
        laser.flare.scale.setScalar(0.075 * w * (1 + 0.3 * Math.sin(2 * Math.PI * 17 * now)))
        ;(laser.flare.material as THREE.MeshBasicMaterial).color.copy(BEAM)
        if (len < 6) o.worldToLocal(laser.scorch.position.copy(fx.hit).setY(0.004))
      }
      laser.scorch.visible = fx.heat > 0 && len < 6
      laser.scorch.scale.setScalar(0.09)
      ;(laser.scorch.material as THREE.MeshBasicMaterial).opacity = 0.55 * fx.heat
    }
    flower.mesh.visible = clip === 'eat' && !(freeze && at === undefined)
    if (shadow.current) {
      const k = 1 + pose.bob * 2
      shadow.current.scale.set(k, k, k)
    }
  })

  const shadowTex = useMemo(() => shadowTexture(), [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  return (
    <group ref={outer} position={cfg.at.pos} rotation-y={cfg.at.yaw}>
      {/* turned with its tree while climbing (CLIMB_YAW) */}
      <group ref={turn}>
        <primitive object={rig.group} />
        <primitive object={tree.mesh} />
        <primitive object={stone.mesh} />
      </group>
      <primitive object={laser.group} />
      {/* the laser's glow on the face (always there, dark unless charging, so the lights never change count) */}
      <pointLight ref={glow} intensity={0} distance={1.4} decay={2} />
      <primitive object={flower.mesh} />
      {/* keyed by the rig: a portal keeps its first container, so a rebuilt rig would strand the eye on the old head */}
      <Fragment key={rig.group.uuid}>
        {createPortal(
          model.eyes.map((e, i) => (
            <group key={i} ref={(g) => void (eyeGroups.current[i] = g)}>
              <Eye
                e={e}
                cam={camLocal}
                style={eye}
                irisRef={(g) => void (iris.current = g)}
                lidRef={(which, g) => void (lids.current[which] = g)}
              />
            </group>
          )),
          rig.headAttach,
        )}
      </Fragment>
      <mesh ref={shadow} position={[-0.12, 0.003, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[1.8, 0.9]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.22} depthWrite={false} color="#3a1c3a" />
      </mesh>
    </group>
  )
}

export function CiclopeStage({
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
  view: CiclopeView
  freeze: boolean
  paper: PaperMode
  flaps?: boolean
  mesh?: 'simple' | 'full'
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
    return { ...VIEWS[view], cam: v(cam) ?? VIEWS[view].cam, target: v(target) ?? VIEWS[view].target }
  }, [view, cam, target])
  const { controls: anim, panel } = useAnimControls(CICLOPE_ANIM, { hidden: freeze, clip })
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
        <CiclopeBody cfg={cfg} freeze={freeze} at={at} paper={paper} flaps={showFlaps} mesh={mesh} look={look} tileLook={tileLook} anim={anim} />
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
