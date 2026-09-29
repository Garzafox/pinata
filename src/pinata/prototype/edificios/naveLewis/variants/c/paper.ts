// PROTOTYPE — Nave Lewis C's papers (after Horno 3 M's paper, copied and grown): a matte vertex-coloured material that
// prints a few calm patterns from each vertex's print id (./sheet.ts PAT), laid in the building's own rest frame (the
// geometry's position and normal, so the prints ride with a piece through the landmark effects' intros; a wall's
// patterns run along it, a floor's are squared to the nave). Every print is calm by design (the user rejected light
// blotches, speckle and stripe moiré): lines are box-filtered over the pixel and fade to their mean before they get finer
// than a few pixels, tones only ever darken, and grain dies out with distance.
//   PANEL      the pale grey wall panels' vertical joints
//   CORRUGATE  the roof sheets' corrugation: a shading wave down the slope (the normal tilted along the ridge), each
//              trough a touch darker; flat colour far off
//   BRICK      the annex's running bond: darker mortar joints, each brick its own shade
//   PERF       the entrance crowns' perforated bronze: a grid of dark round holes
//   STONE      the white pillars' and benches' grain: a soft mottle and fine speckle, darkening only
//   PAVING     the plazas' concrete flags squared to the nave, a darker band every 12 m
//   REDPAVE    the entrance aprons' red-brown pavers in a running bond
//   GRASS      the lawns: wavy drifts of two greens, short tufts up close
//   WATER      the pools: slow soft bands of ripple
//   TILE       the fountain panel's white tiles
//   LEAF       the hedges, topiary and shrubs: a leafy mottle
//   CORTEN     the weathering steel: patches of darker rust
//   RUNGS      the chimney ladder's rungs
//   FACETS     one shade per flat facet (the continents' foil)
// The glass (glassMaterial) is tinted paper with bronze mullions, see-through near and opaque tint from 45 to 110 m, as
// the kit's glass is. The foil (foilMaterial) is the Domo's and the tubes' mirror steel: each facet takes the colour of
// what it faces (a bright sky over it, the pale plaza's glow at the horizon, the warm ground under it), with a per-facet
// flutter, and a little of that light of its own by day, so the sphere reads bright silver from every side.
import * as THREE from 'three'
import { CIELO } from '../../../../cielo/uniforms'
import { AXIS } from '../../info'

const C = Math.cos(AXIS).toFixed(6)
const S = Math.sin(AXIS).toFixed(6)

const VERT_HEAD = /* glsl */ `
attribute float pat;
varying vec3 vCP;
varying vec3 vCN;
varying float vCPat;
varying vec3 vCTan;
`
/** the rest pose (position, normal), and the wall's horizontal tangent turned into view space for the corrugation */
const VERT_BODY = /* glsl */ `
vCP = position;
vCN = normal;
vCPat = pat;
{
  vec2 th = length(normal.xz) > 0.2 ? normalize(vec2(-normal.z, normal.x)) : vec2(${C}, ${S});
  vCTan = normalize((modelViewMatrix * vec4(th.x, 0.0, th.y, 0.0)).xyz);
}
`

const FRAG_HEAD = /* glsl */ `
varying vec3 vCP;
varying vec3 vCN;
varying float vCPat;
varying vec3 vCTan;
float ch(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cn(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(ch(i), ch(i + vec2(1.0, 0.0)), f.x), mix(ch(i + vec2(0.0, 1.0)), ch(i + vec2(1.0, 1.0)), f.x), f.y);
}
// lines every 'period' along x, half-width w, box-filtered over a pixel px wide, fading to their mean cover when fine
float clines(float x, float period, float w, float px) {
  float d = abs(fract(x / period + 0.5) - 0.5) * period;
  float cover = clamp((min(w, d + px * 0.5) - max(-w, d - px * 0.5)) / px, 0.0, 1.0);
  return mix(cover, min(1.0, 2.0 * w / period), smoothstep(0.12, 0.4, px / period));
}
// how much of a pattern of this period survives at this pixel size (1 near, 0 once it's only a few pixels)
float ckeep(float period, float px) { return 1.0 - smoothstep(0.1, 0.3, px / period); }
// the building's frame: u along the nave, v across it
vec2 cNave(vec3 p) { return vec2(${C} * p.x + ${S} * p.z, ${S} * p.x - ${C} * p.z); }
// a face's own 2D coordinates: along its horizontal tangent and up (walls), or the nave's frame (floors)
vec2 cFace(vec3 p, vec3 n) {
  if (length(n.xz) < 0.2) return cNave(p);
  vec2 t = normalize(vec2(-n.z, n.x));
  return vec2(dot(p.xz, t), p.y);
}
float cPat;
float cWave = 0.0;
vec3 cprint(vec3 c) {
  cPat = floor(vCPat + 0.5);
  vec3 n = normalize(vCN);
  float dist = length(vViewPosition);
  if (cPat == 1.0) {
    // PANEL: vertical joints every 2.4 m, faint
    vec2 q = cFace(vCP, n);
    float px = max(fwidth(q.x), 1e-4);
    c *= 1.0 - 0.1 * clines(q.x, 2.4, 0.03, px);
  } else if (cPat == 2.0) {
    // CORRUGATE: along the ridge (the face's tangent), a 1.2 m paper corrugation (a smooth wave, faded by the time
    // it's only 4 px a period)
    vec2 q = cFace(vCP, n);
    float px = max(fwidth(q.x), 1e-4);
    float k = 1.0 - smoothstep(0.12, 0.26, px / 1.2);
    float ph = q.x / 1.2 * 6.2831853;
    cWave = cos(ph) * k;
    c *= mix(0.94, 1.0 - 0.13 * (0.5 - 0.5 * sin(ph)), k);
  } else if (cPat == 3.0) {
    // BRICK: 0.6 × 0.25 m running bond
    vec2 q = cFace(vCP, n);
    float pxx = max(fwidth(q.x), 1e-4);
    float pxy = max(fwidth(q.y), 1e-4);
    float row = floor(q.y / 0.25);
    float bx = q.x + 0.3 * mod(row, 2.0);
    float tone = 0.86 + 0.14 * ch(vec2(floor(bx / 0.6), row));
    c *= mix(0.93, tone, ckeep(0.25, pxy));
    float m = max(clines(bx, 0.6, 0.02, pxx), clines(q.y, 0.25, 0.018, pxy));
    c *= 1.0 - 0.3 * m;
  } else if (cPat == 4.0) {
    // PERF: round holes on a 0.24 m grid
    vec2 q = cFace(vCP, n);
    float px = max(max(fwidth(q.x), fwidth(q.y)), 1e-4);
    vec2 f = (fract(q / 0.24) - 0.5) * 0.24;
    float hole = 1.0 - smoothstep(0.055 - px * 0.5, 0.055 + px * 0.5, length(f));
    float mean = 3.1416 * 0.055 * 0.055 / (0.24 * 0.24);
    c *= 1.0 - 0.55 * mix(hole, mean, 1.0 - ckeep(0.24, px));
  } else if (cPat == 5.0) {
    // STONE: soft mottle and fine speckle, close up only
    vec2 q = cFace(vCP, n) + n.xz * 3.7;
    float near = 1.0 - smoothstep(30.0, 120.0, dist);
    float g = 0.6 * cn(q * 2.2) + 0.4 * cn(q * 9.0);
    c *= 1.0 - near * (0.05 * g + 0.035 * step(0.82, cn(q * 17.0)));
  } else if (cPat == 6.0) {
    // PAVING: 1.5 m flags squared to the nave, a darker band every 12 m
    vec2 q = cNave(vCP);
    float px = max(max(fwidth(q.x), fwidth(q.y)), 1e-4);
    c *= mix(0.975, 0.95 + 0.05 * ch(floor(q / 1.5)), ckeep(1.5, px));
    c *= 1.0 - 0.06 * max(clines(q.x, 12.0, 0.4, px), clines(q.y, 12.0, 0.4, px));
    c *= 1.0 - 0.2 * max(clines(q.x, 1.5, 0.025, px), clines(q.y, 1.5, 0.025, px));
  } else if (cPat == 7.0) {
    // REDPAVE: 0.9 × 0.45 m pavers in a running bond
    vec2 q = cNave(vCP);
    float px = max(max(fwidth(q.x), fwidth(q.y)), 1e-4);
    float row = floor(q.y / 0.45);
    float bx = q.x + 0.45 * mod(row, 2.0);
    c *= mix(0.95, 0.9 + 0.1 * ch(vec2(floor(bx / 0.9), row)), ckeep(0.45, px));
    c *= 1.0 - 0.22 * max(clines(bx, 0.9, 0.02, px), clines(q.y, 0.45, 0.02, px));
  } else if (cPat == 8.0) {
    // GRASS: wavy drifts of two greens, and short tufts close up
    vec2 q = cNave(vCP);
    float px = max(max(fwidth(q.x), fwidth(q.y)), 1e-4);
    float w = q.x * 0.8 + q.y * 0.6 + 1.6 * sin(q.y * 0.35 - q.x * 0.11);
    float band = smoothstep(0.3, 0.7, fract(w / 5.0));
    band = mix(band, 0.5, smoothstep(0.08, 0.3, px / 5.0));
    c *= mix(0.9, 1.0, band);
    vec2 g = vec2(q.x * 2.0, q.y * 1.1);
    vec2 id = floor(g);
    vec2 f = fract(g) - 0.5;
    float tuft = (1.0 - smoothstep(0.05, 0.12, abs(f.x + 0.25 * f.y))) * (1.0 - smoothstep(0.2, 0.35, abs(f.y))) * step(0.35, ch(id));
    c *= 1.0 - 0.14 * tuft * ckeep(0.9, px);
  } else if (cPat == 9.0) {
    // WATER: slow soft ripple bands
    vec2 q = cNave(vCP);
    float px = max(max(fwidth(q.x), fwidth(q.y)), 1e-4);
    float w = sin(q.x * 0.9 + 1.3 * sin(q.y * 0.7)) * 0.5 + 0.5;
    c *= mix(0.95, mix(0.9, 1.0, w), ckeep(7.0, px));
  } else if (cPat == 10.0) {
    // TILE: 0.6 m tiles, grey-blue joints
    vec2 q = cNave(vCP);
    float px = max(max(fwidth(q.x), fwidth(q.y)), 1e-4);
    c *= 1.0 - 0.18 * max(clines(q.x, 0.6, 0.02, px), clines(q.y, 0.6, 0.02, px));
  } else if (cPat == 11.0) {
    // LEAF: a leafy mottle, two scales
    vec3 p = vCP * 2.6;
    float near = 1.0 - smoothstep(25.0, 110.0, dist);
    float g = 0.55 * cn(p.xz + p.y * 1.3) + 0.45 * cn(p.zy * 2.1 + p.x);
    c *= 1.0 - (0.06 + near * 0.12) * g;
  } else if (cPat == 12.0) {
    // CORTEN: patches of darker rust
    vec2 q = cFace(vCP, n) + n.xz * 5.1;
    float near = 1.0 - smoothstep(40.0, 160.0, dist);
    float g = smoothstep(0.45, 0.75, cn(q * 1.3)) * 0.6 + 0.4 * cn(q * 5.0) * near;
    c *= 1.0 - 0.16 * g;
  } else if (cPat == 13.0) {
    // RUNGS: dark rungs every 0.45 m up the ladder
    float px = max(fwidth(vCP.y), 1e-4);
    c *= 1.0 - 0.6 * clines(vCP.y, 0.45, 0.035, px);
  } else if (cPat == 15.0) {
    // FACETS: one shade per flat facet
    c *= 0.88 + 0.12 * ch(n.xz * 37.0 + n.y * 11.0);
  }
  // paper grain: a gentle, darkening-only mottle and tooth that fades away with distance
  float fade = 1.0 - smoothstep(30.0, 160.0, dist);
  vec2 gq = vCP.xz * 0.7 + vCP.y * 0.9;
  float g = 0.6 * cn(gq) + 0.4 * cn(vec2(vCP.x + vCP.z, vCP.y) * 3.1);
  c *= 1.0 - fade * g * 0.06;
  return c;
}
`

/** the corrugation's tilt of the normal (after <normal_fragment_maps>) */
const NORMAL = /* glsl */ `
if (cPat == 2.0) normal = normalize(normal + vCTan * cWave * 0.36 * (gl_FrontFacing ? 1.0 : -1.0));
`

function inject(m: THREE.MeshStandardMaterial, key: string, extra: { head?: string; color?: string; emissive?: string; uniforms?: Record<string, unknown> } = {}) {
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, extra.uniforms ?? {})
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_HEAD}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_BODY}`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_HEAD}${extra.head ?? ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb = cprint(diffuseColor.rgb);\n${extra.color ?? ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${NORMAL}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${extra.emissive ?? ''}`)
  }
  m.customProgramCacheKey = () => `edificios-nl-c-${key}`
}

/** the cut-paper material: `side` FrontSide for the closed cards, DoubleSide for the thin sheets */
export function paperMaterial(side: THREE.Side) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0, side, shadowSide: THREE.BackSide })
  inject(m, `paper-${side}`, {
    uniforms: { uCNight: CIELO.uniforms.uNight },
    head: 'uniform float uCNight;\n',
    // the white stone keeps a little light of its own by day, so the pillar field reads white even on its shaded
    // faces (an even lift, never a spot; none at night)
    emissive: 'if (cPat == 5.0) totalEmissiveRadiance += diffuseColor.rgb * 0.16 * (1.0 - smoothstep(0.05, 0.35, uCNight));',
  })
  return m
}

const GLASS_NEAR = 45
const GLASS_FAR = 110

/** the glass: tinted paper with bronze mullions (every 1.6 m along a pane, a transom every 2.5 m up), front faces only,
 *  see-through up close and turning opaque tint between GLASS_NEAR and GLASS_FAR m (see-through from afar, a far wall's
 *  mullions slide across a near one's and shimmer) */
export function glassMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0, side: THREE.FrontSide, transparent: true })
  inject(m, 'glass', {
    color: /* glsl */ `
{
  vec3 n = normalize(vCN);
  vec2 q = cFace(vCP, n);
  float px = max(max(fwidth(q.x), fwidth(q.y)), 1e-4);
  float mull = max(clines(q.x, 1.6, 0.045, px), clines(q.y, 2.5, 0.04, px));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1, 0.075, 0.055), 0.75 * mull);
  // see-through near, opaque tint far
  float gFar = smoothstep(${GLASS_NEAR.toFixed(1)}, ${GLASS_FAR.toFixed(1)}, length(vViewPosition));
  diffuseColor.a = mix(0.58, 1.0, gFar);
  diffuseColor.rgb *= mix(1.0, 0.78, gFar);
}
`,
  })
  return m
}

/** the Domo's and the tubes' mirror steel (see the header) */
export function foilMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0, side: THREE.FrontSide, shadowSide: THREE.BackSide })
  inject(m, 'foil', {
    uniforms: { uCNight: CIELO.uniforms.uNight },
    head: /* glsl */ `
uniform float uCNight;
vec3 cMirror;
`,
    color: /* glsl */ `
{
  vec3 n = normalize(vCN);
  // what the facet faces: the sky over it, the pale plaza at the horizon, the warm ground under it
  float h = ch(n.xz * 53.0 + n.y * 17.0);
  float up = n.y + (h - 0.5) * 0.35;
  vec3 sky = vec3(0.9, 0.94, 1.0);
  vec3 horizon = vec3(0.72, 0.72, 0.7);
  vec3 ground = vec3(0.33, 0.28, 0.24);
  vec3 env = up > 0.0 ? mix(horizon, sky, smoothstep(0.0, 0.6, up)) : mix(horizon, ground, smoothstep(0.0, 0.4, -up));
  // a few facets catch the sky whole, a few the plaza: the mirror's flutter
  cMirror = diffuseColor.rgb * env * (0.84 + 0.22 * h);
  diffuseColor.rgb = cMirror;
}
`,
    // by day a little of the mirrored light of its own (none at night, where the stage's light takes over)
    emissive: 'totalEmissiveRadiance += cMirror * 0.32 * (1.0 - smoothstep(0.05, 0.35, uCNight));',
  })
  return m
}
