// PROTOTYPE — the ground's paper, worked out per pixel from the world position (no UVs, no region texture, no bounds, so
// one material covers the plot and the hills to the horizon). Four patterns of pointed-oval pieces:
//   A  Teselas   the round-2 mosaic, each tile cut to a pointed oval standing along its column, dark grout between
//   B  Briznas   long thin blades following a gentle flow, overlapping like brushstrokes, each folded down its middle
//   C  Flecos    rows of cut-paper fringe: strips with pointed teeth, each row's teeth lying over the row behind
//   D  Escamas   broad leaves overlapping like fish scales
// Round 4 found B and C best on flat ground; round 5 paired them with A or D on slopes; round 6 tried four ways to
// treat raised ground after other games, and kept two: walls (steep ground) are paper soil under a toothed grass
// fringe, as Minecraft's dirt (Tierra, the default), or, where the player has painted them with the Cantera brush, a
// mosaic of irregular cantera stones, as Breath of the Wild's cliffs. Ground that's been dug shows paper soil.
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
      // the flow noise's lattice corners round this point, read once: every blade's centre is within a cell of P, so
      // nearly all of them fall in this lattice cell (lnoise answers the rest)
      vec2 fi = floor(P * 0.12);
      float n00 = lh(fi);
      float n10 = lh(fi + vec2(1, 0));
      float n01 = lh(fi + vec2(0, 1));
      float n11 = lh(fi + vec2(1, 1));
      for (int dj = -1; dj <= 1; dj++)
        for (int di = -1; di <= 1; di++)
          for (int k = 0; k < 2; k++) {
            vec2 id = c0 + vec2(float(di), float(dj)) + float(k) * 0.37;
            float h = lh(id);
            // (a blade that can't win or can't reach this point is dropped before its noise and trig)
            if (h <= best) continue;
            float h2 = lh(id + 17.3);
            vec2 centre = (floor(id) + vec2(h, h2)) * cs;
            vec2 d = P - centre;
            float halfL = cs * (0.7 + h2 * 0.3);
            float halfW = cs * 0.17 * (0.8 + h * 0.4);
            if (dot(d, d) >= halfL * halfL + halfW * halfW) continue;
            vec2 fp = centre * 0.12;
            float flow;
            if (floor(fp) == fi) {
              vec2 f = fract(fp); vec2 u = f * f * (3.0 - 2.0 * f);
              flow = mix(mix(n00, n10, u.x), mix(n01, n11, u.x), u.y);
            } else flow = lnoise(fp);
            float a = flow * 6.2832 + (h - 0.5) * 0.8;
            vec2 ax = vec2(cos(a), sin(a));
            vec2 ay = vec2(-ax.y, ax.x);
            vec2 local = vec2(dot(d, ax), dot(d, ay));
            float t = local.x / halfL;
            if (abs(t) >= 1.0) continue;
            float w = halfW * pow(1.0 - t * t, uShape);
            if (abs(local.y) >= w) continue;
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

export type FlatKey = 'B' | 'C'

export interface GroundLook {
  flat: LeafLook
  /** how steep before ground counts as a wall (1 − normal.y: 0 level, ~0.3 about 45°) */
  slope: number
  /** a cantera stone's size (m) */
  stone: number
}
export const groundLook = (flat: FlatKey): GroundLook => ({ flat: PATTERNS[flat].look, slope: 0.18, stone: 0.34 })

/** helpers every treatment can use: paper soil and a cantera stone mosaic, on any plane */
const MATERIALS = `
  // paper soil: mottled earth, faint strata on walls, the odd pebble
  vec3 soilAt(vec2 q, float walls) {
    vec3 soil = uPal[5] * (0.78 + 0.34 * lnoise(q * 5.0) + 0.1 * lh(floor(q * 22.0)));
    soil *= 1.0 - walls * 0.08 * step(0.5, fract(q.y * 7.0 + lnoise(q * 2.0) * 0.6));
    vec2 g = fract(q * 9.0) - 0.5;
    if (lh(floor(q * 9.0) + 4.2) < 0.07 && length(g) < 0.22) soil = vec3(0.66, 0.6, 0.52) * (0.85 + 0.3 * lh(floor(q * 9.0)));
    return soil;
  }
  // cantera stones: the nearest of jittered points (a Voronoi cell) is a stone, the gap to the next one is mortar;
  // returns the colour, and in 'bump' a tilt toward the stone's middle (a domed stone)
  vec3 stoneAt(vec2 q, float size, out vec2 bump) {
    vec2 c = q / size;
    vec2 ci = floor(c);
    float d1 = 1e9; float d2 = 1e9; vec2 best = vec2(0.0); vec2 bid = vec2(0.0);
    for (int j = -1; j <= 1; j++)
      for (int i = -1; i <= 1; i++) {
        vec2 id = ci + vec2(float(i), float(j));
        vec2 pt = id + vec2(lh(id), lh(id + 9.1)) * 0.8 + 0.1;
        float d = length(c - pt);
        if (d < d1) { d2 = d1; d1 = d; best = pt; bid = id; } else if (d < d2) d2 = d;
      }
    float h = lh(bid + 3.3);
    vec3 col = h < 0.4 ? vec3(0.85, 0.72, 0.55) : h < 0.75 ? vec3(0.78, 0.64, 0.47) : vec3(0.72, 0.69, 0.64);
    col *= 0.86 + lh(bid + 5.7) * 0.2;
    float edge = d2 - d1;
    bump = (c - best) * 0.9 * smoothstep(0.0, 0.25, edge);
    if (edge < 0.07) { col = vec3(0.42, 0.36, 0.3); bump = vec2(0.0); }
    return col;
  }`

/** walls: past the steepness, soil (or, where painted, cantera stone), with the grass reaching over in a toothed
 * fringe; works on leafCol / leafN (the flat pattern already drawn), knowing the surface's normal N, its steepness and
 * Q, its coordinates on the vertical plane it faces most */
const WALLS = `
  {
    float tw = 0.09;
    float u = Q.x / tw;
    float e = 2.0 * fract(u) - 1.0;
    float tooth = pow(max(1.0 - e * e, 0.0), 0.6) * (0.6 + 0.4 * lh(vec2(floor(u), 3.0)));
    float over = steepness - uSlope;
    float lip = 0.08 + 0.16 * tooth;
    if (over > lip) {
      // painted cantera where the brush has been (a ragged edge), soil everywhere else
      if (vWall + (lnoise(Q * 2.5) - 0.5) * 0.4 > 0.5) {
        vec2 b;
        leafCol = stoneAt(Q, uStone, b);
        vec3 off = alongX ? vec3(0.0, b.y, b.x) : vec3(b.x, b.y, 0.0);
        leafN = normalize(N + off * uRelief);
      } else {
        leafCol = soilAt(Q, 1.0);
        leafN = N;
      }
    } else if (over > 0.0) {
      // the fringe: the grass's own colour, a little darker toward its tips, tipped out from the wall
      leafCol *= mix(1.0, 0.8, over / lip);
      leafN = normalize(N + vec3(0.0, 0.35, 0.0));
    }
  }`

/** a pattern's GLSL under its own name, reading its own size and shape */
const renamed = (key: PatternKey, suffix: 'Flat') =>
  PATTERNS[key].glsl.replace('Tile pattern(', `Tile pattern${suffix}(`).replace(/\buSize\b/g, `uSize${suffix}`).replace(/\buShape\b/g, `uShape${suffix}`)

export function leafMaterial(flat: FlatKey) {
  const look = groundLook(flat)
  const uniforms = {
    uSizeFlat: { value: look.flat.size },
    uShapeFlat: { value: look.flat.shape },
    uRelief: { value: look.flat.relief },
    uSlope: { value: look.slope },
    uStone: { value: look.stone },
    uWater: { value: WATER },
    uFade: { value: new THREE.Vector2(22, 70) },
    uPal: { value: PALETTE.map((c) => new THREE.Color(c)) },
  }
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 })
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float dug;
        attribute float wall;
        varying float vDug;
        varying float vWall;
        varying vec3 vWPos;
        varying vec3 vWN;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vDug = dug;
        vWall = wall;
        vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vWN = normalize(mat3(modelMatrix) * objectNormal);`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vDug;
        varying float vWall;
        varying vec3 vWPos;
        varying vec3 vWN;
        uniform float uSizeFlat;
        uniform float uShapeFlat;
        uniform float uRelief;
        uniform float uSlope;
        uniform float uStone;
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
        ${MATERIALS}
        ${renamed(flat, 'Flat')}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 P = vWPos.xz;
        float fade = smoothstep(uFade.x, uFade.y, distance(cameraPosition, vWPos));
        vec3 far = mix(uPal[1], uPal[0], lnoise(P * 0.4)) * 0.97;
        vec3 N = vWN;
        Tile T = noTile();
        vec3 leafCol = uPal[7];
        vec3 leafN = N;
        // past the fade's far end all the near paper is thrown away (the colour is 'far', the normal N): skip it
        if (fade < 1.0) {
          float steepness = 1.0 - N.y + (lnoise(P * 1.7) - 0.5) * 0.08;
          bool alongX = abs(N.x) > abs(N.z);
          vec2 Q = alongX ? vWPos.zy : vWPos.xy;
          // the flat pattern everywhere first
          T = patternFlat(P);
          if (T.hit) {
            leafCol = leafGreen(T.centre, T.h) * (0.88 + T.h * 0.24) * T.shade;
            vec2 s = T.slope * uRelief * (1.0 - fade);
            leafN = normalize(N + vec3(s.x, 0.0, s.y));
          }
          // then the walls
          ${WALLS}
          // dug ground: paper soil, and no leaves
          float soilK = smoothstep(0.03, 0.1, vDug);
          if (soilK > 0.0) {
            leafCol = mix(leafCol, soilAt(P, 0.0), soilK);
            leafN = normalize(mix(leafN, N, soilK));
          }
          // water's edge: sand, then earth under the pond
          if (vWPos.y < uWater + 0.16) leafCol = mix(leafCol, uPal[6] * (0.9 + T.h * 0.2), 0.85);
          if (vWPos.y < uWater + 0.02) leafCol = uPal[5] * (0.85 + T.h * 0.3);
        }
        diffuseColor.rgb = mix(leafCol, far, fade);
        leafN = normalize(mix(leafN, N, fade));`,
      )
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(leafN, 0.0)).xyz);')
  }
  m.customProgramCacheKey = () => `jardin-ground-${flat}`
  const set = (l: GroundLook) => {
    uniforms.uSizeFlat.value = l.flat.size
    uniforms.uShapeFlat.value = l.flat.shape
    uniforms.uRelief.value = l.flat.relief
    uniforms.uSlope.value = l.slope
    uniforms.uStone.value = l.stone
  }
  return { material: m, set }
}
