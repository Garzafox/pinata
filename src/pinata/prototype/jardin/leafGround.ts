// PROTOTYPE — the ground's paper, worked out per pixel from the world position (no UVs, no region texture, no bounds, so
// one material covers the plot and the hills to the horizon). Four patterns of pointed-oval pieces:
//   A  Teselas   the round-2 mosaic, each tile cut to a pointed oval standing along its column, dark grout between
//   B  Briznas   long thin blades following a gentle flow, overlapping like brushstrokes, each folded down its middle
//   C  Flecos    rows of cut-paper fringe: strips with pointed teeth, each row's teeth lying over the row behind
//   D  Escamas   broad leaves overlapping like fish scales
// Round 4 found B and C best on flat ground, A and D on slopes, so round 5 pairs them (COMBOS): the flat pattern
// where the ground is level, the slope pattern past a (ragged) steepness, projected sideways onto the face it's on so
// its pieces stand up the slope instead of stretching down it. Ground that's been dug shows paper soil instead.
// Every piece takes the round-2 mosaic's colours (three greens in patches, the odd pink or yellow; sand and earth where
// water sits), gets a relief from its shape, and with distance fades into the average green so far off stays calm.
import * as THREE from 'three'
import { WATER } from './terrain'

export type PatternKey = 'A' | 'B' | 'C' | 'D'

export interface LeafLook {
  /** the size of a piece (m): a tile's length, a blade's, a fringe row's */
  size: number
  /** how pointed: the exponent of the oval's taper (low = fat and round, high = narrow and sharp) */
  shape: number
  /** the relief's strength */
  relief: number
}

/** what a pattern finds at a point: which piece (its centre and a random), how to shade it and how it tilts */
const TILE = `
  struct Tile { bool hit; vec2 centre; float h; float shade; vec2 slope; };
  Tile noTile() { Tile T; T.hit = false; T.centre = vec2(0.0); T.h = 0.0; T.shade = 1.0; T.slope = vec2(0.0); return T; }`

export const PATTERNS: Record<PatternKey, { name: string; blurb: string; look: LeafLook; glsl: string }> = {
  A: {
    name: 'Teselas',
    blurb: 'mosaic tiles cut to pointed ovals, grout between',
    look: { size: 0.26, shape: 0.6, relief: 1 },
    glsl: `
    Tile pattern(vec2 P) {
      Tile T = noTile();
      float cw = uSize * 0.46;
      float ch = uSize * 0.95;
      float col = floor(P.x / cw);
      float off = lh(vec2(col, 3.0)) * ch;
      float row = floor((P.y - off) / ch);
      vec2 id = vec2(col, row);
      float h = lh(id);
      float h2 = lh(id + 17.3);
      vec2 centre = vec2((col + 0.5) * cw, (row + 0.5) * ch + off);
      float a = 1.5708 + (h - 0.5) * 0.3;
      vec2 ax = vec2(cos(a), sin(a));
      vec2 ay = vec2(-ax.y, ax.x);
      vec2 d = P - centre;
      vec2 local = vec2(dot(d, ax), dot(d, ay));
      float halfL = ch * 0.47 * (0.9 + h2 * 0.1);
      float halfW = cw * 0.44;
      float t = local.x / halfL;
      if (abs(t) >= 1.0) return T;
      float w = halfW * pow(1.0 - t * t, uShape);
      if (abs(local.y) >= w) return T;
      float q = local.y / w;
      T.hit = true; T.centre = centre; T.h = h;
      T.shade = mix(1.0, 0.8, smoothstep(0.72, 1.0, max(abs(q), abs(t))));
      T.shade *= 1.0 - 0.12 * (1.0 - smoothstep(0.0, 0.1, abs(q)));
      vec2 s = vec2(-0.45 * t, -0.8 * q);
      T.slope = ax * s.x + ay * s.y;
      return T;
    }`,
  },
  B: {
    name: 'Briznas',
    blurb: 'long blades following a flow, folded down the middle',
    look: { size: 0.3, shape: 0.9, relief: 1 },
    glsl: `
    Tile pattern(vec2 P) {
      Tile T = noTile();
      // two blades per cell, none longer than a cell either side of its centre, so the 3 × 3 cells round this point
      // hold every blade that can reach it (a wider search made the shader slow to compile and to draw)
      float cs = uSize * 0.5;
      vec2 c0 = floor(P / cs);
      float best = -1.0;
      for (int dj = -1; dj <= 1; dj++)
        for (int di = -1; di <= 1; di++)
          for (int k = 0; k < 2; k++) {
            vec2 id = c0 + vec2(float(di), float(dj)) + float(k) * 0.37;
            float h = lh(id);
            float h2 = lh(id + 17.3);
            vec2 centre = (floor(id) + vec2(h, h2)) * cs;
            float a = lnoise(centre * 0.12) * 6.2832 + (h - 0.5) * 0.8;
            vec2 ax = vec2(cos(a), sin(a));
            vec2 ay = vec2(-ax.y, ax.x);
            vec2 d = P - centre;
            vec2 local = vec2(dot(d, ax), dot(d, ay));
            float halfL = cs * (0.7 + h2 * 0.3);
            float halfW = cs * 0.17 * (0.8 + h * 0.4);
            float t = local.x / halfL;
            if (abs(t) >= 1.0) continue;
            float w = halfW * pow(1.0 - t * t, uShape);
            if (abs(local.y) >= w || h <= best) continue;
            best = h;
            float q = local.y / w;
            T.hit = true; T.centre = centre; T.h = h;
            // folded paper: the two halves either side of the crease catch the light differently
            T.shade = (q > 0.0 ? 1.0 : 0.82) * mix(1.0, 0.8, smoothstep(0.8, 1.0, abs(q)));
            T.slope = ay * sign(q) * 0.7 * (1.0 - abs(t)) - ax * 0.2 * t;
          }
      return T;
    }`,
  },
  C: {
    name: 'Flecos',
    blurb: 'rows of cut-paper fringe, pointed teeth over the row behind',
    look: { size: 0.3, shape: 0.8, relief: 1 },
    glsl: `
    Tile pattern(vec2 P) {
      Tile T = noTile();
      float rh = uSize * 0.32;
      float tw = uSize * 0.2;
      float r0 = floor(P.y / rh);
      // the row whose strip holds this point, or one in front of it whose teeth reach back over it (front wins)
      for (int k = 0; k <= 2; k++) {
        float j = r0 + 2.0 - float(k);
        float shift = lh(vec2(j, 5.0)) * tw;
        float u = (P.x - shift) / tw;
        float ti = floor(u);
        float fx = u - ti;
        float h = lh(vec2(ti, j));
        float toothLen = rh * (1.1 + h * 0.8);
        float e = 2.0 * fx - 1.0;
        float prof = pow(max(1.0 - e * e, 0.0), uShape);
        float back = j * rh - toothLen * prof;
        float front = (j + 1.0) * rh;
        if (P.y > front || P.y < back) continue;
        T.hit = true; T.centre = vec2(shift + (ti + 0.5) * tw, (j + 0.5) * rh); T.h = h;
        float v = (front - P.y) / (front - back);
        T.shade = (0.8 + 0.25 * v) * mix(0.7, 1.0, smoothstep(0.0, rh * 0.18, P.y - back));
        T.slope = vec2(e * 0.5, 0.5 * v);
        return T;
      }
      return T;
    }`,
  },
  D: {
    name: 'Escamas',
    blurb: 'round 3: broad leaves overlapping like fish scales',
    look: { size: 0.26, shape: 0.7, relief: 1 },
    glsl: `
    Tile pattern(vec2 P) {
      Tile T = noTile();
      float rowH = uSize * 0.42;
      float cellW = uSize * 0.62;
      float row = floor(P.y / rowH);
      float best = -1e9;
      for (int dj = -2; dj <= 2; dj++) {
        float j = row + float(dj);
        float shift = lh(vec2(j, 7.0)) * cellW;
        float ci = floor((P.x - shift) / cellW);
        for (int di = -1; di <= 1; di++) {
          float i = ci + float(di);
          vec2 id = vec2(i, j);
          float h = lh(id);
          float h2 = lh(id + 17.3);
          vec2 centre = vec2((i + 0.5 + (h2 - 0.5) * 0.35) * cellW + shift, (j + 0.5) * rowH);
          float a = -1.5708 + (h - 0.5) * 0.9;
          vec2 ax = vec2(cos(a), sin(a));
          vec2 ay = vec2(-ax.y, ax.x);
          float halfL = uSize * 0.5 * (0.8 + h2 * 0.4);
          float halfW = rowH * 0.95 * (0.85 + h * 0.3);
          vec2 d = P - centre;
          vec2 local = vec2(dot(d, ax), dot(d, ay));
          float t = local.x / halfL;
          if (abs(t) >= 1.0) continue;
          float w = halfW * pow(1.0 - t * t, uShape);
          if (abs(local.y) >= w) continue;
          float pri = j * 10.0 + h;
          if (pri <= best) continue;
          best = pri;
          float q = local.y / w;
          T.hit = true; T.centre = centre; T.h = h;
          T.shade = (1.0 - 0.18 * (1.0 - smoothstep(0.0, 0.12, abs(q))) * step(-0.85, t)) * mix(1.0, 0.72, smoothstep(0.7, 1.0, abs(q)));
          vec2 s = vec2(-0.35 * (0.3 + t * 0.7), -0.9 * q);
          T.slope = ax * s.x + ay * s.y;
        }
      }
      return T;
    }`,
  },
}

const PALETTE = ['#5fae4a', '#4c9a40', '#7cc155', '#e8488a', '#f5c22b', '#7b5636', '#dcb97c', '#3d7a33']

export type ComboKey = 'A' | 'B' | 'C' | 'D'
/** round 5's variants: which pattern on the flat, which on slopes */
export const COMBOS: Record<ComboKey, { flat: PatternKey; steep: PatternKey }> = {
  A: { flat: 'B', steep: 'A' },
  B: { flat: 'B', steep: 'D' },
  C: { flat: 'C', steep: 'A' },
  D: { flat: 'C', steep: 'D' },
}
export const comboName = (k: ComboKey) => `${PATTERNS[COMBOS[k].flat].name} + ${PATTERNS[COMBOS[k].steep].name}`

export interface GroundLook {
  flat: LeafLook
  steep: LeafLook
  /** how steep before the slope pattern takes over (1 − normal.y: 0 level, ~0.3 about 45°) */
  slope: number
}
export const groundLook = (k: ComboKey): GroundLook => ({ flat: PATTERNS[COMBOS[k].flat].look, steep: PATTERNS[COMBOS[k].steep].look, slope: 0.16 })

/** a pattern's GLSL under its own name, reading its own size and shape */
const renamed = (key: PatternKey, suffix: 'Flat' | 'Steep') =>
  PATTERNS[key].glsl.replace('Tile pattern(', `Tile pattern${suffix}(`).replace(/\buSize\b/g, `uSize${suffix}`).replace(/\buShape\b/g, `uShape${suffix}`)

export function leafMaterial(combo: ComboKey) {
  const look = groundLook(combo)
  const uniforms = {
    uSizeFlat: { value: look.flat.size },
    uShapeFlat: { value: look.flat.shape },
    uSizeSteep: { value: look.steep.size },
    uShapeSteep: { value: look.steep.shape },
    uRelief: { value: look.flat.relief },
    uSlope: { value: look.slope },
    uWater: { value: WATER },
    uFade: { value: new THREE.Vector2(22, 70) },
    uPal: { value: PALETTE.map((c) => new THREE.Color(c)) },
  }
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 })
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float dug;\nvarying float vDug;\nvarying vec3 vWPos;\nvarying vec3 vWN;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvDug = dug;\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWN = normalize(mat3(modelMatrix) * objectNormal);',
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vDug;
        varying vec3 vWPos;
        varying vec3 vWN;
        uniform float uSizeFlat;
        uniform float uShapeFlat;
        uniform float uSizeSteep;
        uniform float uShapeSteep;
        uniform float uRelief;
        uniform float uSlope;
        uniform float uWater;
        uniform vec2 uFade;
        uniform vec3 uPal[8];
        float lh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float lnoise(vec2 p) {
          vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(lh(i), lh(i + vec2(1, 0)), u.x), mix(lh(i + vec2(0, 1)), lh(i + vec2(1, 1)), u.x), u.y);
        }
        // the green a piece takes from where it lies: patches of the three greens, the odd flower-coloured one
        vec3 leafGreen(vec2 c, float h) {
          float n = lnoise(c * 0.4) + (h - 0.5) * 0.35;
          vec3 g = n < 0.42 ? uPal[1] : n < 0.72 ? uPal[0] : uPal[2];
          float f = lh(c * 1.7 + 3.1);
          if (f < 0.006) g = uPal[3]; else if (f < 0.012) g = uPal[4];
          return g;
        }
        ${TILE}
        ${renamed(COMBOS[combo].flat, 'Flat')}
        ${renamed(COMBOS[combo].steep, 'Steep')}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 P = vWPos.xz;
        float fade = smoothstep(uFade.x, uFade.y, distance(cameraPosition, vWPos));
        vec3 far = mix(uPal[1], uPal[0], lnoise(P * 0.4)) * 0.97;
        // level ground takes the flat pattern; past a ragged steepness, the slope pattern, laid on the vertical plane
        // the face looks along most (so its pieces stand up the slope rather than smear down it)
        float steepness = 1.0 - vWN.y + (lnoise(P * 1.7) - 0.5) * 0.08;
        bool steep = steepness > uSlope;
        bool alongX = abs(vWN.x) > abs(vWN.z);
        Tile T;
        if (steep) T = patternSteep(alongX ? vWPos.zy : vWPos.xy);
        else T = patternFlat(P);
        vec3 leafCol = uPal[7];
        vec3 leafN = vWN;
        if (T.hit) {
          leafCol = leafGreen(T.centre, T.h) * (0.88 + T.h * 0.24) * T.shade;
          vec2 s = T.slope * uRelief * (1.0 - fade);
          vec3 off = steep ? (alongX ? vec3(0.0, s.y, s.x) : vec3(s.x, s.y, 0.0)) : vec3(s.x, 0.0, s.y);
          leafN = normalize(vWN + off);
        }
        // dug ground: paper soil, mottled, with the odd pebble, and no leaves
        float soilK = smoothstep(0.03, 0.1, vDug);
        if (soilK > 0.0) {
          vec3 soil = uPal[5] * (0.78 + 0.34 * lnoise(P * 5.0) + 0.1 * lh(floor(P * 22.0)));
          vec2 g = fract(P * 9.0) - 0.5;
          if (lh(floor(P * 9.0) + 4.2) < 0.07 && length(g) < 0.22) soil = vec3(0.66, 0.6, 0.52) * (0.85 + 0.3 * lh(floor(P * 9.0)));
          leafCol = mix(leafCol, soil, soilK);
          leafN = normalize(mix(leafN, vWN, soilK));
        }
        // water's edge: sand, then earth under the pond
        if (vWPos.y < uWater + 0.16) leafCol = mix(leafCol, uPal[6] * (0.9 + T.h * 0.2), 0.85);
        if (vWPos.y < uWater + 0.02) leafCol = uPal[5] * (0.85 + T.h * 0.3);
        diffuseColor.rgb = mix(leafCol, far, fade);
        leafN = normalize(mix(leafN, vWN, fade));`,
      )
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(leafN, 0.0)).xyz);')
  }
  m.customProgramCacheKey = () => `jardin-ground-${combo}`
  const set = (l: GroundLook) => {
    uniforms.uSizeFlat.value = l.flat.size
    uniforms.uShapeFlat.value = l.flat.shape
    uniforms.uSizeSteep.value = l.steep.size
    uniforms.uShapeSteep.value = l.steep.shape
    uniforms.uRelief.value = l.flat.relief
    uniforms.uSlope.value = l.slope
  }
  return { material: m, set }
}
