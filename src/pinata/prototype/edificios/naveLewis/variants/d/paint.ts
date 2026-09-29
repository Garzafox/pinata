// PROTOTYPE — Nave Lewis, variant D (cartón pintado): the paint, after Horno 3's K. Every piece is card cut and pressed
// by hand, then painted with a soft brush in flat, matte colours; one material paints the whole complex from per-vertex
// attributes (./card.ts), so nothing needs UVs or images:
//
//   kcol  (vec3)  the piece's ground colour (linear)
//   pa    (vec4)  pattern, a random per piece, u, v: the painting coordinates in metres (round a round piece, or across
//                 and up a flat face)
//
// Each pattern is a material the photos show: the terracotta roof's corrugation, the pale grey wall panels, the dark
// interior seen through the glass, glass panes, the annex's brick bond, the bronze mesh's cut perforation, silver foil
// (the Domo: its facets mirror a painted sky, so each one catches the light on its own), paving flags and red pavers
// (squared to the nave), mown grass, leafy hedges, grained white stone, rippled water, the tiled panel, poured concrete,
// the exhibition banners. Over it all the cardboard: pasted paper strips in low relief and an uneven brush. All of that
// only ever DARKENS the paint a touch (no light flecks: Horno 3's round 1 read them as pigeon droppings), and every line
// fades to its average colour before it gets finer than a pixel, so the far view is clean colour with no moiré.
// `glass` makes the glazing's twin: see-through tinted card up close, solid tint beyond 45–110 m (L's rule).
import * as THREE from 'three'
import { CIELO } from '../../../../cielo/uniforms'
import { AXIS } from '../../info'

/** the patterns (pa.x) */
export const PAT = {
  plain: 0,
  corten: 1,
  roof: 2,
  wall: 3,
  interior: 4,
  glass: 5,
  brick: 6,
  mesh: 7,
  foil: 8,
  tube: 9,
  paving: 10,
  red: 11,
  grass: 12,
  leaves: 13,
  stone: 14,
  water: 15,
  tiles: 16,
  concrete: 17,
  banner: 18,
  door: 19,
  slats: 20,
  stack: 21,
} as const

/** the palette (sRGB hex), read off the photos */
export const HEX = {
  terracotta: '#b9653b',
  terracottaDeep: '#a4552f',
  roofEdge: '#8e4a2b',
  pale: '#d9dcdc',
  paleShade: '#c9cdce',
  plinth: '#7d8387',
  interior: '#26303a',
  glass: '#2f3d48',
  fascia: '#f1ede4',
  brick: '#9b4f35',
  ochre: '#cf973a',
  corten: '#7d4428',
  cortenDark: '#63361f',
  bronze: '#6d5037',
  brace: '#3f2e22',
  steel: '#3d3632',
  silver: '#d7dce1',
  steelGrey: '#7e858b',
  paving: '#cfc9bc',
  pavingPale: '#dcd7cc',
  red: '#a45c4a',
  grass: '#7ba752',
  hedge: '#4d7c3b',
  topiary: '#557f3c',
  stone: '#eeebe3',
  granite: '#b7b0a5',
  water: '#6d9ea5',
  tile: '#e7edf3',
  navy: '#27305c',
  concrete: '#c9c3b6',
  rim: '#d5d0c5',
  ramp: '#6c6f72',
  chimney: '#d6cdbd',
  pot: '#efebe3',
  banner: '#25262c',
  white: '#f1eee7',
} as const

const LIB = /* glsl */ `
varying vec3 vObj;
varying vec3 vObjN;
varying vec3 vCol;
varying vec4 vPA;
float h13(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
vec3 h33(vec3 p) { return vec3(h13(p), h13(p + 17.13), h13(p + 31.71)); }
float h12(vec2 p) { return h13(vec3(p, 3.7)); }
float vnoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h13(i), h13(i + vec3(1, 0, 0)), f.x), mix(h13(i + vec3(0, 1, 0)), h13(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(h13(i + vec3(0, 0, 1)), h13(i + vec3(1, 0, 1)), f.x), mix(h13(i + vec3(0, 1, 1)), h13(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float a = 0.5; float s = 0.0; for (int i = 0; i < 3; i++) { s += a * vnoise(p); p *= 2.07; a *= 0.5; } return s; }
/** metres per pixel on the surface */
float kPx() { return max(length(fwidth(vObj)) * 0.7, 1e-4); }
/** how much of a detail of size s (m) survives here: 1 up close, 0 before it would turn to noise */
float keep(float s) { return smoothstep(2.0, 0.8, kPx() / s); }
/** a line of half-width w at distance d, box-filtered over the pixel */
float kline(float d, float w) { float px = kPx(); d = abs(d); return max(0.0, min(w, d + px * 0.5) - max(-w, d - px * 0.5)) / px; }
/** lines every period along x, half-width w, fading to their mean cover when finer than a pixel */
float klines(float x, float period, float w) {
  float px = kPx();
  float d = abs(fract(x / period + 0.5) - 0.5) * period;
  return mix(kline(d, w), min(1.0, 2.0 * w / period), smoothstep(0.25, 0.7, px / period));
}
/** the pasted strips: (distance to a strip's torn edge, strip id), cells of cs metres */
vec2 strips(vec3 p, float cs) {
  vec3 w = vec3(vnoise(p * 1.3), vnoise(p * 1.3 + 11.3), vnoise(p * 1.3 + 23.7)) - 0.5;
  vec3 q = p / cs + w * 0.5;
  vec3 i = floor(q); vec3 f = fract(q);
  float d1 = 9.0; float d2 = 9.0; float id = 0.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 g = vec3(float(x), float(y), float(z));
    vec3 r = g + h33(i + g + 3.1) - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = h13(i + g + 9.7); }
    else if (d < d2) { d2 = d; }
  }
  return vec2((sqrt(d2) - sqrt(d1)) * cs * 0.5, id);
}
/** the nave's own frame (u along it, v across it), so paving and mowing run with the building */
vec2 naveUV(vec3 p) { return vec2(${Math.cos(AXIS).toFixed(6)} * p.x + ${Math.sin(AXIS).toFixed(6)} * p.z, ${Math.sin(AXIS).toFixed(6)} * p.x - ${Math.cos(AXIS).toFixed(6)} * p.z); }
`

const PAINT = /* glsl */ `
const vec3 FRAME = vec3(0.03, 0.028, 0.03);
const vec3 WINDOW = vec3(0.028, 0.04, 0.055);
/** 1 on the foil (the Domo, its tubes), where the painted sky is mirrored */
float kFoil = 0.0;
/** 1 on water (a little gloss) */
float kWet = 0.0;
/** panes in thin dark frames, each pane a touch darker toward its foot */
vec3 panes(vec3 c, vec2 uv, vec2 cell) {
  c *= 1.0 - 0.1 * (1.0 - fract(uv.y / cell.y)) * keep(cell.y * 0.4);
  c *= 1.0 - 0.06 * h12(floor(uv / cell) + 1.7) * keep(cell.x * 0.5);
  c = mix(c, FRAME, max(klines(uv.x, cell.x, 0.035), klines(uv.y, cell.y, 0.035)) * 0.85);
  return c;
}
vec3 paintD(vec3 c, vec3 p, vec3 n) {
  int pat = int(vPA.x + 0.5);
  float rnd = vPA.y;
  vec2 uv = vPA.zw;
  bool wall = abs(n.y) < 0.3;
  bool top = n.y > 0.7;
  if (pat == 1 || pat == 20) {
    // corten: a browner, darker mottle in patches, a few rain streaks down the faces; never lighter
    float m = smoothstep(0.42, 0.8, vnoise(p * 1.1 + rnd * 17.0));
    c = mix(c, c * vec3(0.76, 0.68, 0.64), m * 0.6);
    if (wall) c *= 1.0 - 0.1 * keep(0.25) * smoothstep(0.55, 0.9, vnoise(vec3(uv.x * 4.0, uv.y * 0.3, rnd * 7.0)));
    // the bins' slats
    if (pat == 20) c = mix(c, c * 0.4, klines(uv.x, 0.13, 0.022));
  } else if (pat == 2) {
    // the terracotta roof: corrugations running down the slope, the sheets' laps across it, each sheet its own tone
    if (n.y > 0.2) {
      float w = 0.5 + 0.5 * cos(uv.x / 0.42 * 6.2831853);
      c *= mix(0.92, 0.84 + 0.16 * w, keep(0.2));
      c = mix(c, c * 0.8, klines(uv.y, 5.6, 0.05) * 0.8);
      c *= 1.0 - 0.06 * h12(vec2(floor(uv.x / 3.36), floor(uv.y / 5.6)) + rnd * 11.0);
    } else if (n.y < -0.2) c *= 0.6;
    else c *= 0.78;
  } else if (pat == 3) {
    // the pale grey wall panels: a few near greys, fine joints
    vec2 cell = floor(vec2(uv.x / 3.2, uv.y / 1.6));
    float k = h12(cell + floor(rnd * 13.0));
    c *= k < 0.5 ? 1.0 : (k < 0.8 ? 0.965 : 0.94);
    c = mix(c, c * 0.8, max(klines(uv.x, 3.2, 0.03), klines(uv.y, 1.6, 0.025)));
  } else if (pat == 4) {
    // the dark hall behind the glass: its columns, the floor's shadow
    c = mix(c, c * 0.62, klines(uv.x, 7.6, 0.3));
    c *= 0.8 + 0.2 * smoothstep(0.0, 5.0, uv.y);
  } else if (pat == 5) {
    c = panes(c, uv, vec2(1.9, 2.5));
  } else if (pat == 6) {
    // the annex's brick: a running bond (card-sized bricks), each a little darker or not, shadowed joints
    float row = floor(uv.y / 0.32);
    float x = uv.x + 0.36 * mod(row, 2.0);
    float k = keep(0.3);
    c *= mix(0.93, 0.86 + 0.14 * h12(vec2(floor(x / 0.72), row) + rnd * 5.0), k);
    c = mix(c, c * 0.68, max(klines(uv.y, 0.32, 0.022), klines(x, 0.72, 0.022) * step(0.05, fract(uv.y / 0.32)) * step(fract(uv.y / 0.32), 0.95)));
    if (uv.y < 0.5 && wall) c *= 0.8;
  } else if (pat == 7) {
    // the bronze mesh: a field of cut holes (the dark behind shows through), panel joints
    vec2 f = fract(uv / 0.17) - 0.5;
    float hole = 1.0 - smoothstep(0.24, 0.33, length(f));
    c *= mix(1.0 - 0.25 * 0.6, 1.0 - hole * 0.6, keep(0.1));
    c = mix(c, c * 0.72, klines(uv.x, 1.5, 0.02));
  } else if (pat == 8 || pat == 9) {
    // silver foil: a dim ground, the mirrored sky added as light (kReflect)
    kFoil = 1.0;
    c *= 0.07;
    if (pat == 9) {
      // the tubes: a joint every 2.4 m, and a band of windows down each side
      c = mix(c, c * 0.55, klines(uv.y, 2.4, 0.03));
      float side = 1.0 - smoothstep(0.2, 0.26, abs(n.y + 0.02));
      float cell = fract(uv.y / 1.2);
      float win = side * step(2.4, uv.y) * step(0.12, cell) * step(cell, 0.88);
      c = mix(c, WINDOW, win);
      kFoil = 1.0 - win * 0.85;
    }
  } else if (pat == 10) {
    // paving flags, squared to the nave
    vec2 q = naveUV(p);
    if (top) {
      c *= 1.0 - 0.05 * h12(floor(q / 2.0) + 3.0) * keep(0.5);
      c = mix(c, c * 0.8, max(klines(q.x, 2.0, 0.03), klines(q.y, 2.0, 0.03)));
    } else c *= 0.82;
  } else if (pat == 11) {
    // the red-brown pavers in a running bond
    vec2 q = naveUV(p);
    float row = floor(q.y / 0.3);
    float x = q.x + 0.3 * mod(row, 2.0);
    c *= 1.0 - 0.1 * h12(vec2(floor(x / 0.6), row)) * keep(0.25);
    c = mix(c, c * 0.8, max(klines(q.y, 0.3, 0.018), klines(x, 0.6, 0.018)));
    if (!top) c *= 0.8;
  } else if (pat == 12) {
    // mown grass: broad stripes along the nave, darker patches, the blades up close
    vec2 q = naveUV(p);
    if (top) {
      c *= 0.97 + 0.03 * sin(q.x * 3.14159 / 3.0);
      c *= 1.0 - 0.1 * smoothstep(0.45, 0.8, vnoise(vec3(q * 0.3, 2.0)));
      c *= mix(0.95, 0.9 + 0.1 * vnoise(vec3(q * 11.0, 4.0)), keep(0.06));
    } else c *= 0.7;
  } else if (pat == 13) {
    // leaves: clumps with shaded edges
    vec2 s = strips(p, 0.4);
    c *= mix(0.9, 0.8 + 0.2 * smoothstep(0.0, 0.07, s.x) - 0.06 * s.y, keep(0.12));
  } else if (pat == 14) {
    // white stone or granite: a grain of darker specks, each block a touch its own
    c *= 1.0 - 0.05 * rnd;
    c *= mix(0.97, 0.93 + 0.07 * vnoise(p * 6.0 + rnd * 9.0), keep(0.08));
    c *= 1.0 - 0.12 * smoothstep(0.74, 0.92, vnoise(p * 16.0 + rnd * 3.0)) * keep(0.04);
  } else if (pat == 15) {
    // water: slow ripple bands, a little gloss
    kWet = 1.0;
    vec2 q = naveUV(p);
    float r = sin((q.x + 2.0 * vnoise(vec3(q * 0.22, 1.0))) * 1.3 + q.y * 0.3);
    c *= mix(0.94, 0.89 + 0.11 * smoothstep(-0.4, 0.9, r), keep(0.6));
  } else if (pat == 16) {
    vec2 q = naveUV(p);
    c = mix(c, c * 0.82, max(klines(q.x, 0.4, 0.015), klines(q.y, 0.4, 0.015)));
  } else if (pat == 17) {
    // poured concrete: a soft mottle, the formwork's lines on its faces
    c *= 1.0 - 0.06 * smoothstep(0.4, 0.8, vnoise(p * 0.8 + rnd * 5.0));
    if (wall) c = mix(c, c * 0.86, klines(uv.y, 0.6, 0.012));
    else if (!top) c *= 0.8;
  } else if (pat == 18) {
    // an exhibition banner (uv 0…1 across, 0…1 down): a title in cream, a picture in ochre and rust, lines of text
    float x = uv.x;
    float y = uv.y;
    vec3 cream = vec3(0.86, 0.8, 0.68);
    if (y > 0.06 && y < 0.2 && x > 0.1 && x < 0.9) c = mix(c, cream, 0.9 * (0.6 + 0.4 * step(0.5, fract(y * 28.0))));
    if (y > 0.26 && y < 0.62 && x > 0.08 && x < 0.92) c = mix(vec3(0.52, 0.27, 0.12), vec3(0.8, 0.55, 0.22), smoothstep(0.62, 0.26, y) * (0.7 + 0.3 * vnoise(vec3(x * 6.0, y * 9.0, rnd * 3.0))));
    if (y > 0.7 && y < 0.9 && x > 0.14 && x < 0.86) c = mix(c, cream, 0.75 * step(0.55, fract(y * 22.0)) * keep(0.05));
  } else if (pat == 19) {
    c = mix(c, c * 0.8, klines(uv.x, 0.45, 0.02));
    c = mix(c, c * 0.8, kline(uv.y - 2.4, 0.03));
  } else if (pat == 21) {
    // the chimney's concrete: pour lines every 1.2 m, a soot shadow toward its lip
    c *= 1.0 - 0.07 * smoothstep(0.4, 0.85, vnoise(p * vec3(0.6, 0.15, 0.6) + rnd * 5.0));
    c = mix(c, c * 0.86, klines(uv.y, 1.2, 0.02));
    c *= 1.0 - 0.25 * smoothstep(34.0, 43.0, uv.y);
  }
  return c;
}
`

/** the painted sky the foil mirrors: a hazy pale horizon under a clear blue, the plaza and the lawns below it */
const REFLECT = /* glsl */ `
vec3 kEnv(vec3 w) {
  float up = w.y;
  float az = atan(w.z, w.x);
  vec3 sky = mix(vec3(0.95, 0.9, 0.86), vec3(0.6, 0.7, 0.86), smoothstep(0.05, 0.75, up));
  // below the horizon: the park's trees (in clumps round the compass), then the plaza's grey and the lawns
  float trees = 0.55 + 0.45 * sin(az * 5.0 + 1.3) * sin(az * 3.0 - 0.4);
  vec3 tree = mix(vec3(0.16, 0.22, 0.14), vec3(0.5, 0.52, 0.48), (1.0 - trees) * 0.6);
  vec3 gnd = mix(tree, mix(vec3(0.62, 0.6, 0.56), vec3(0.36, 0.46, 0.28), 0.5 + 0.5 * sin(az * 2.0)), smoothstep(-0.1, -0.45, up));
  // (picked as sRGB, lit as linear)
  return pow(mix(gnd, sky, smoothstep(-0.02, 0.02, up)), vec3(2.2));
}
vec3 kReflect(vec3 nView) {
  vec3 V = normalize(vViewPosition);
  vec3 r = reflect(-V, nView);
  return kEnv(inverseTransformDirection(r, viewMatrix));
}
`

/**
 * The night, on top of the landmark effects (../../../fx/night.ts), which patchFx splices in between kE0 and kNightD:
 * `fx` is what they added. The paint keeps the fx's light but cuts the glazing's glow into panes by its dark frames, and
 * the foil's painted sky goes dark with the evening.
 */
const NIGHT = /* glsl */ `
uniform float kNight;
uniform float kLook;
vec3 kNightD(vec3 fx) {
  int pat = int(vPA.x + 0.5);
  vec2 uv = vPA.zw;
  if (pat == 5) return fx * mix(1.0, 0.12, max(klines(uv.x, 1.9, 0.035), klines(uv.y, 2.5, 0.035)));
  return fx;
}
`

const GLASS = /* glsl */ `
float gFar = smoothstep(45.0, 110.0, length(vViewPosition));
diffuseColor.a = mix(0.62, 1.0, gFar);
diffuseColor.rgb *= mix(1.0, 0.74, gFar);
`

/** the painted-cardboard material every card piece is drawn with; `glass` the glazing's (see-through near, solid far) */
export function cartonMaterial({ glass = false, strip = 1.6, relief = 0.03 } = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: glass ? 0.3 : 0.9,
    metalness: 0,
    side: glass ? THREE.FrontSide : THREE.DoubleSide,
    shadowSide: THREE.BackSide,
    transparent: glass,
  })
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uStrip = { value: strip }
    shader.uniforms.uRelief = { value: relief }
    // the sky's night and look (../../../../cielo), under the paint's own names so they never clash with the fx's
    shader.uniforms.kNight = CIELO.uniforms.uNight
    shader.uniforms.kLook = CIELO.uniforms.uLook
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec3 kcol;
attribute vec4 pa;
varying vec3 vObj;
varying vec3 vObjN;
varying vec3 vCol;
varying vec4 vPA;`,
      )
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvObj = position; vObjN = normal; vCol = kcol; vPA = pa;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${LIB}\nuniform float uStrip;\nuniform float uRelief;\n${PAINT}\n${REFLECT}\n${NIGHT}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
vec3 kN = normalize(vObjN);
vec2 kStrip = strips(vObj, uStrip);
vec3 kCol = paintD(vCol, vObj, kN);
// the soft brush: loads unevenly in broad strokes, each strip under it drinks a little differently; only darker
float kFar = keep(0.4);
float kFlat = ${glass ? '0.0' : '1.0 - max(kFoil, kWet)'};
kCol *= 1.0 - kFlat * (0.08 * (1.0 - fbm(vObj * vec3(0.35, 0.9, 0.35) + vPA.y * 5.0)) + (0.05 * kStrip.y + 0.03 * exp(-kStrip.x * kStrip.x * 30.0)) * kFar);
diffuseColor.rgb *= kCol;
${glass ? GLASS : ''}`,
      )
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.3, kFoil);\nroughnessFactor = mix(roughnessFactor, 0.4, kWet);`)
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  // the strips' low relief (the torn edges lifting where they overlap) and the paper's fibre; none on foil and water
  float hh = uRelief * ${glass ? '0.0' : '(1.0 - max(kFoil, kWet))'} * (exp(-kStrip.x * kStrip.x * 30.0) * 0.8 + 0.25 * vnoise(vObj * 5.0)) * keep(0.5);
  vec3 sx = dFdx(-vViewPosition);
  vec3 sy = dFdy(-vViewPosition);
  float dhx = dFdx(hh);
  float dhy = dFdy(hh);
  vec3 r1 = cross(sy, normal);
  vec3 r2 = cross(normal, sx);
  float det = dot(sx, r1);
  vec3 grad = sign(det) * (dhx * r1 + dhy * r2);
  normal = normalize(abs(det) * normal - grad);
}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `vec3 kE0 = totalEmissiveRadiance;
#include <emissivemap_fragment>
totalEmissiveRadiance = kE0 + kNightD(totalEmissiveRadiance - kE0);
// the foil mirrors the painted sky (dimming into the night); the glazing a faint sheen of it, strongest at a glance
{
  vec3 env = kReflect(normal) * (1.0 - 0.9 * kNight);
  // each facet its own: a panel turned a hair differently catches a little less (darker only)
  float kFacet = 1.0 - 0.18 * h13(floor(vObjN * 40.0) + 0.5);
  totalEmissiveRadiance += env * kFoil * kFacet;
  ${glass ? 'float fr = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 3.0); totalEmissiveRadiance += env * (0.05 + 0.2 * fr);' : ''}
}`,
      )
  }
  m.customProgramCacheKey = () => `carton-pintado-nave-lewis-d${glass ? '-glass' : ''}`
  return m
}
