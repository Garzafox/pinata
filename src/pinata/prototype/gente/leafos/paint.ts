// PROTOTYPE — throwaway look test (see ./leafos.ts): Leafos's materials, the game's own textures on the OBJ's uvs.
import * as THREE from 'three'
import type { Materials, PaintedEyes } from '../../humano/paint'
import type { V3 } from '../../paper/sdf'
import { SKIN } from './lips'

const loader = new THREE.TextureLoader()

// the same git-ignored rip as ./leafos.ts: a dev-only glob, so a clean clone builds and only her looks need the files
const TEX: Record<string, string> = import.meta.env.DEV
  ? import.meta.glob<string>(
      [
        '../../../../../docs/reference/humans/VP/3D/Leafos/Tex_0026_0.png',
        '../../../../../docs/reference/humans/VP/3D/Leafos/Tex_0020_0.png',
        '../../../../../docs/reference/humans/VP/3D/Leafos/Tex_0111_0.png',
        '../../../../../docs/reference/humans/VP/3D/Leafos/Tex_0016_0.png',
      ],
      { eager: true, query: '?url', import: 'default' },
    )
  : {}

/** the url of one of the rip's textures; throws where the reference isn't on disk */
function tex(file: string): string {
  const url = TEX['../../../../../docs/reference/humans/VP/3D/Leafos/' + file]
  if (!url) throw new Error(`Leafos: docs/reference/humans/VP/3D/Leafos/${file} is missing (kept out of git); her looks need it on disk`)
  return url
}

function textured(url: string, roughness: number) {
  const map = loader.load(url)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.anisotropy = 4
  // the rip's thin pieces (sleeve hems, glove cuffs, leaves) are single sheets
  const m = new THREE.MeshStandardMaterial({ map, roughness, metalness: 0, side: THREE.DoubleSide })
  const dispose = m.dispose.bind(m)
  m.dispose = () => {
    map.dispose()
    dispose()
  }
  return m
}

/**
 * The bare copy's eyes' texture: rows run from the eye's front (top) out to twice the iris's angle (bottom), columns round
 * it: a black pupil, a green iris lighter toward its middle with fine radial streaks, a dark ring at its edge, then the
 * white, shaded a little toward the ring.
 */
function eyeMaterial() {
  const W = 128
  const H = 256
  const data = new Uint8Array(W * H * 4)
  const mix = (a: number[], b: number[], t: number) => a.map((x, i) => x + (b[i]! - x) * Math.max(0, Math.min(1, t)))
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      // t: 0 at the front, 1 at the iris's edge, 2 at the bottom row
      const t = (2 * (H - 1 - y)) / (H - 1)
      const streak = 0.5 + 0.5 * Math.sin((x / W) * Math.PI * 2 * 23) * Math.sin((x / W) * Math.PI * 2 * 7 + t * 3)
      const iris = mix([22, 92, 70], [70, 160, 120], 1 - Math.abs(t - 0.62) / 0.4)
      const irisS = mix(iris, [20, 70, 52], streak * 0.35)
      let c = t < 0.3 ? [8, 8, 8] : t < 0.36 ? mix([8, 8, 8], irisS, (t - 0.3) / 0.06) : t < 0.92 ? irisS : t < 1.02 ? mix(irisS, [20, 45, 36], (t - 0.92) / 0.1) : t < 1.1 ? mix([20, 45, 36], [226, 222, 214], (t - 1.02) / 0.08) : mix([226, 222, 214], [244, 241, 234], (t - 1.1) / 0.4)
      c = c.map((v) => Math.round(v))
      const o = (y * W + x) * 4
      data[o] = c[0]!
      data[o + 1] = c[1]!
      data[o + 2] = c[2]!
      data[o + 3] = 255
    }
  const map = new THREE.DataTexture(data, W, H)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = THREE.RepeatWrapping
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.15, metalness: 0 })
  const dispose = m.dispose.bind(m)
  m.dispose = () => {
    map.dispose()
    dispose()
  }
  return m
}

/** a painted iris's colours (sRGB 0…1): dark at its top, light at its bottom, its rim */
export interface PaintedIris {
  dark: V3
  light: V3
  rim: V3
}
const GREEN_IRIS: PaintedIris = { dark: [0.06, 0.3, 0.23], light: [0.3, 0.78, 0.58], rim: [0.04, 0.16, 0.12] }
/** a painted mouth's colours (sRGB 0…1): the upper lip, the lower's light middle and its edge, its shine, the line */
export interface PaintedLips {
  upper: V3
  lowerLight: V3
  lower: V3
  shine: V3
  line: V3
}
const CORAL_LIPS: PaintedLips = { upper: [0.79, 0.4, 0.33], lowerLight: [0.9, 0.5, 0.41], lower: [0.8, 0.4, 0.33], shine: [1.0, 0.8, 0.72], line: [0.42, 0.16, 0.13] }
const glsl = (c: V3) => `vec3(${c.map((x) => (Number.isInteger(x) ? x.toFixed(1) : String(x))).join(', ')})`

/**
 * The pretty finish's painted eyes, anime-style, on the patches laid over each eye (./bare.ts eyePatches: vEye is the
 * eye's own frame, u outward from its middle, v up; vColor.r is 1 on her right eye). An almond opening lifted toward the
 * outer corner; a white shaded under the lid; a tall oval iris dark at the top and bright at the bottom, a dark rim, a
 * big pupil, two highlights; a thick lash line along the upper lid running out into a flick; a hint of lower lashes and
 * a lid crease. The irises follow uLook (−1…1, toward the figure's right and up); the lid comes down with uBlink.
 */
export function paintedEyeMaterial(eyes: PaintedEyes, iris: PaintedIris = GREEN_IRIS) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0, transparent: true, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  m.depthWrite = false
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uLook = { value: eyes.look }
    shader.uniforms.uBlink = eyes.blink
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vEye;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEye = uv;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying vec2 vEye;
        uniform vec2 uLook;
        uniform float uBlink;
        // coverage of d < 0, antialiased over a pixel
        float cover(float d) { return clamp(0.5 - d / max(fwidth(d), 1e-4), 0.0, 1.0); }
        vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }`,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        {
          vec2 p = vEye;
          float right = vColor.r;
          // the opening, between the inner corner (u −1) and the outer (u 0.95)
          float span = sqrt(max(0.0, 1.0 - pow((p.x + 0.025) / 0.975, 2.0)));
          float t = clamp((p.x + 1.0) / 1.95, 0.0, 1.0);
          float bot = -0.56 * pow(span, 0.8) + 0.06 * t;
          float top = mix(0.74 * pow(span, 0.55) + 0.14 * t * t, bot + 0.015, uBlink);
          float open = cover(max(max(p.y - top, bot - p.y), abs(p.x + 0.025) - 0.975));
          // the white, shaded under the upper lid
          vec3 col = mix(vec3(0.98, 0.97, 0.95), vec3(0.72, 0.74, 0.82), smoothstep(top - 0.32, top, p.y));
          // the iris: a tall oval following the look (look.x toward the figure's right: outward on her right eye)
          float lx = uLook.x * (right > 0.5 ? 1.0 : -1.0);
          vec2 c = vec2(-0.02 + lx * 0.22, -0.04 + uLook.y * 0.1);
          vec2 q = (p - c) / vec2(0.5, 0.64);
          float r = length(q);
          vec3 iris = mix(${glsl(iris.dark)}, ${glsl(iris.light)}, smoothstep(0.6, -0.8, q.y));
          iris = mix(iris, ${glsl(iris.rim)}, smoothstep(0.78, 1.0, r));
          col = mix(col, iris, cover(r - 1.0));
          col = mix(col, vec3(0.03, 0.05, 0.05), cover(length((p - c) / vec2(0.22, 0.3)) - 1.0));
          // highlights, up and out, and a small one low and in
          col = mix(col, vec3(1.0), cover(length((p - c - vec2(0.13, 0.24)) / vec2(0.13, 0.11)) - 1.0));
          col = mix(col, vec3(1.0), cover(length(p - c - vec2(-0.14, -0.26)) - 0.06));
          // the upper lash line: thickest toward the outer corner, running on past it into a flick
          float lashW = 0.05 + 0.07 * smoothstep(-0.8, 0.7, p.x);
          float lash = cover(max(abs(p.y - top - lashW * 0.6) - lashW, abs(p.x + 0.025) - 1.0));
          float fx = p.x - 0.95;
          // (short and curving up: long and level, it trailed off like a tail)
          float flick = cover(max(abs(p.y - (0.15 + fx * 0.9 + fx * fx * 3.0)) - 0.09 * (1.0 - fx / 0.26), max(-fx, fx - 0.26)));
          // a hint of lower lashes on the outer half, and a crease over the lid
          float lower = cover(abs(p.y - bot + 0.02) - 0.018) * smoothstep(0.0, 0.7, p.x) * step(p.x, 0.95) * 0.7;
          float crease = cover(abs(p.y - top - 0.3 * span - 0.05) - 0.018) * step(abs(p.x), 0.75) * 0.35 * (1.0 - uBlink);
          vec3 ink = vec3(0.12, 0.07, 0.06);
          float inkA = max(max(lash, flick), max(lower, crease));
          col = mix(col, ink, inkA);
          diffuseColor = vec4(lin(col), max(open, inkA));
        }`,
      )
  }
  m.customProgramCacheKey = () => `leafos-painted-eyes-${iris.dark}-${iris.light}-${iris.rim}`
  return m
}

/**
 * The pretty finish's painted mouth, anime-style, on the patch laid over the mouth (./bare.ts mouthPatch: vEye is the
 * mouth's frame, u across, v up, in its half-widths): a mouth line curving up at the corners into little ticks; a thin
 * upper lip meeting in a cupid's bow, a fuller, lighter lower lip with a highlight; crisp edges, soft coral.
 */
export function paintedMouthMaterial(lips: PaintedLips = CORAL_LIPS) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  m.depthWrite = false
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vEye;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEye = uv;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying vec2 vEye;
        float cover(float d) { return clamp(0.5 - d / max(fwidth(d), 1e-4), 0.0, 1.0); }
        vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }`,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        {
          vec2 p = vEye;
          float a = abs(p.x);
          float line = -0.02 + 0.1 * p.x * p.x;
          // the upper lip: two lobes and the bow between them
          float top = line + 0.17 * pow(max(0.0, 1.0 - pow(a / 0.9, 2.0)), 0.7) - 0.05 * exp(-pow(p.x / 0.13, 2.0)) + 0.025 * exp(-pow((a - 0.25) / 0.12, 2.0));
          // the lower lip, fuller in the middle
          float bot = line - 0.27 * pow(max(0.0, 1.0 - pow(a / 0.78, 2.0)), 0.6);
          float upper = cover(max(max(p.y - top, line - p.y), a - 0.9));
          float lower = cover(max(max(bot - p.y, p.y - line), a - 0.78));
          vec3 col = ${glsl(lips.upper)};
          vec3 lowC = mix(${glsl(lips.lowerLight)}, ${glsl(lips.lower)}, smoothstep(line - 0.08, bot, p.y));
          col = mix(col, lowC, lower);
          // a highlight on the lower lip
          float hl = cover(length((p - vec2(0.16, line - 0.12)) / vec2(0.15, 0.045)) - 1.0);
          col = mix(col, ${glsl(lips.shine)}, hl * lower * 0.7);
          // the mouth line, tapering to the corners, and a tick up at each
          float t = a / 0.98;
          float ml = cover(max(abs(p.y - line) - 0.028 * (1.0 - 0.55 * t * t), a - 0.98));
          float tick = cover(length((vec2(a, p.y) - vec2(1.0, line + 0.05)) / vec2(0.035, 0.07)) - 1.0);
          float ink = max(ml, tick);
          col = mix(col, ${glsl(lips.line)}, ink);
          diffuseColor = vec4(lin(col), max(max(upper, lower), ink));
        }`,
      )
  }
  m.customProgramCacheKey = () => `leafos-painted-mouth-${Object.values(lips).join()}`
  return m
}

export function materials(_env: THREE.Texture | null): { mats: Materials; eyes: PaintedEyes | null } {
  const eyes: PaintedEyes = { look: new THREE.Vector2(), blink: { value: 0 } }
  return {
    mats: {
      cloth: textured(tex('Tex_0026_0.png'), 0.85),
      skin: textured(tex('Tex_0020_0.png'), 0.7),
      hair: textured(tex('Tex_0111_0.png'), 0.6),
      eyes: textured(tex('Tex_0016_0.png'), 0.3),
      // the bare copy's one surface (./bare.ts): her skin's colour and the lips', painted by vertex
      bare: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0 }),
      // the bare copy's eyeballs (./bare.ts): the iris and pupil drawn on the uvs running out from the front
      bareEyes: eyeMaterial(),
      // the bare copy's brows, laid on the forehead (./bare.ts): a soft dark brown, matte like hair
      bareBrows: new THREE.MeshStandardMaterial({ color: '#4a3326', roughness: 0.85, metalness: 0 }),
      // and its lash lines along the upper lids, near black
      bareLashes: new THREE.MeshStandardMaterial({ color: '#221612', roughness: 0.6, metalness: 0 }),
      // the clothed copy's hair (./bare.ts), coloured by vertex (streaked), a soft sheen
      bareHair: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0 }),
      // the pretty finish's painted eyes (they glance and blink with the stage's eye motion)
      bareEyePaint: paintedEyeMaterial(eyes),
      bareMouthPaint: paintedMouthMaterial(),
    },
    eyes,
  }
}
