// PROTOTYPE — variant M's paper: a matte vertex-coloured material with a soft paper grain and a few prints drawn in
// world space from each vertex's pattern id (./sheet.ts PAT). Every print is calm by design (the user rejected light
// blotches, speckle and stripe moiré): lines are box-filtered over the pixel and fade to their mean colour before they
// get finer than a pixel, tones only ever darken a little, and the grain dies out with distance.
//   LOUVRE    faint horizontal louvre lines every 0.9 m on the hall's grey panels
//   PAVING    the plaza's flags: joints every 2.5 m, a darker band every 15 m, a two-tone checker of 5 m squares
//   PLANTING  the green roof: wavy drifts of two greens, and short tufts close up
//   SOLAR     the office roof's cells
//   GLASS     glazing: mullions and transoms with a sky-lit upper half
//   GRAVEL    the paths: a soft two-tone wash along the path
// At night (the sky's uNight, ../../../../cielo) each vertex's glow (./sheet.ts GLOW) says how it takes the dark: the
// stage's night light (../../../fx/night.ts, added to the emissive by patchFx) is kept on the steel, the glass and the
// ground, and dropped on the cladding and the furniture; M's paper lanterns light up, pool warm light on the paving and
// the paths under them, and catch the papel picado strung between them.
import * as THREE from 'three'
import { CIELO } from '../../../../cielo/uniforms'
import type { V3 } from './sheet'

/** the most lanterns the paper lights (./surroundings.ts LANTERNS) */
const MAX_LANTERNS = 48

const FRAG_HEAD = /* glsl */ `
varying vec3 vW;
varying float vPat;
float mh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float mn(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mh(i), mh(i + vec2(1.0, 0.0)), f.x), mix(mh(i + vec2(0.0, 1.0)), mh(i + vec2(1.0, 1.0)), f.x), f.y);
}
// lines every 'period' along x, half-width w, box-filtered over a pixel px wide, fading to their mean cover when fine
float mlines(float x, float period, float w, float px) {
  float d = abs(fract(x / period + 0.5) - 0.5) * period;
  float cover = max(0.0, min(w, d + px * 0.5) - max(-w, d - px * 0.5)) / px;
  return mix(cover, min(1.0, 2.0 * w / period), smoothstep(0.15, 0.5, px / period));
}
vec3 mprint(vec3 c) {
  float pat = floor(vPat + 0.5);
  float dist = length(vViewPosition);
  float near = 1.0 - smoothstep(60.0, 220.0, dist);
  if (pat == 1.0) {
    float px = max(fwidth(vW.y), 1e-4);
    c *= 1.0 - 0.1 * mlines(vW.y, 0.9, 0.05, px);
  } else if (pat == 2.0) {
    float px = max(max(fwidth(vW.x), fwidth(vW.z)), 1e-4);
    vec2 sq = floor(vW.xz / 5.0);
    c *= 1.0 - 0.035 * mod(sq.x + sq.y, 2.0);
    c *= 1.0 - 0.07 * max(mlines(vW.x, 15.0, 0.55, px), mlines(vW.z, 15.0, 0.55, px));
    c *= 1.0 - 0.22 * max(mlines(vW.x, 2.5, 0.04, px), mlines(vW.z, 2.5, 0.04, px));
  } else if (pat == 3.0) {
    float px = max(max(fwidth(vW.x), fwidth(vW.z)), 1e-4);
    float w = vW.x * 0.8 + vW.z * 0.6 + 2.2 * sin(vW.z * 0.21 - vW.x * 0.07);
    float band = smoothstep(0.35, 0.65, fract(w / 7.0));
    band = mix(band, 0.5, smoothstep(0.1, 0.4, px / 7.0));
    c *= mix(0.9, 1.04, band);
    // tufts: short dark dashes on a staggered grid, close up only
    vec2 g = vec2(vW.x * 1.6, vW.z * 0.9);
    vec2 id = floor(g);
    vec2 f = fract(g) - 0.5;
    float tuft = (1.0 - smoothstep(0.05, 0.12, abs(f.x + 0.25 * f.y))) * (1.0 - smoothstep(0.2, 0.35, abs(f.y))) * step(0.35, mh(id));
    c *= 1.0 - 0.14 * tuft * (1.0 - smoothstep(0.05, 0.25, px)) * near;
  } else if (pat == 4.0) {
    float px = max(max(fwidth(vW.x), fwidth(vW.z)), 1e-4);
    c = mix(c, vec3(0.55, 0.6, 0.66), 0.6 * max(mlines(vW.x, 1.05, 0.035, px), mlines(vW.z, 1.7, 0.05, px)));
  } else if (pat == 5.0) {
    float s = vW.x + vW.z;
    float px = max(max(fwidth(s), fwidth(vW.y)), 1e-4);
    c *= mix(0.85, 1.12, smoothstep(0.2, 0.9, fract(vW.y / 4.0)));
    c = mix(c, vec3(0.05, 0.06, 0.07), 0.8 * max(mlines(s, 1.8, 0.06, px), mlines(vW.y, 2.0, 0.06, px)));
  } else if (pat == 6.0) {
    c *= 0.96 + 0.06 * mn(vW.xz * 0.35);
  }
  // paper grain: a gentle, darkening-only mottle and tooth that fades away with distance
  float fade = 1.0 - smoothstep(40.0, 200.0, dist);
  float g = 0.6 * mn(vW.xz * 0.7 + vW.y * 0.9) + 0.4 * mn(vec2(vW.x + vW.z, vW.y) * 3.1);
  c *= 1.0 - fade * g * 0.07;
  return c;
}
`

const NIGHT_HEAD = /* glsl */ `
#define M_LANTERNS ${MAX_LANTERNS}
uniform float uMNight;
uniform float uMLook;
uniform vec4 uMLanterns[M_LANTERNS];
uniform int uMLanternN;
varying float vGlow;
`

/** after <emissivemap_fragment> (and the stage's night, which patchFx puts straight after it) */
const NIGHT = /* glsl */ `
{
  float glow = floor(vGlow + 0.5);
  // only glow 1 keeps the stage's light
  if (abs(glow - 1.0) > 0.5) totalEmissiveRadiance = vec3(0.0);
  float pat = floor(vPat + 0.5);
  // lit glazing keeps its printed mullions and transoms (the stage lights a pane evenly)
  if (pat == 5.0) {
    float s = vW.x + vW.z;
    float px = max(max(fwidth(s), fwidth(vW.y)), 1e-4);
    totalEmissiveRadiance *= 1.0 - 0.85 * max(mlines(s, 1.8, 0.06, px), mlines(vW.y, 2.0, 0.06, px));
  }
  float on = smoothstep(0.26, 0.34, uMNight);
  if (on > 0.0) {
    vec3 warm = mix(vec3(1.0, 0.82, 0.55), vec3(1.0, 0.7, 0.38), uMLook);
    vec3 nW = normalize(inverseTransformDirection(normal, viewMatrix));
    if (glow > 1.5 && glow < 2.5) {
      // a lit paper lantern: brightest through its sides
      totalEmissiveRadiance += warm * mix(1.35, 1.1, uMLook) * (0.8 + 0.2 * (1.0 - abs(nW.y))) * on;
    } else if (glow > 2.5 || ((pat == 2.0 || pat == 6.0) && nW.y > 0.5)) {
      // the lanterns' light: pools on the paving and the paths, a wash on the papel picado
      float air = step(2.5, glow);
      float sum = 0.0;
      for (int i = 0; i < M_LANTERNS; i++) {
        if (i >= uMLanternN) break;
        vec3 d = vW - uMLanterns[i].xyz;
        float r2 = mix(dot(d.xz, d.xz), dot(d, d), air);
        sum += exp(-r2 / (2.0 * 2.3 * 2.3));
      }
      float m = max(max(diffuseColor.r, diffuseColor.g), diffuseColor.b);
      vec3 tex = 0.45 + 0.55 * diffuseColor.rgb / max(m, 0.03);
      totalEmissiveRadiance += warm * tex * min(sum, 1.2) * mix(0.5, 0.42, uMLook) * mix(1.0, 2.2, air) * on;
    }
  }
}
`

/** the cut-paper material: `side` DoubleSide for the thin sheets, FrontSide for the closed cards; `lanterns` light it at night */
export function paperMaterial(side: THREE.Side, lanterns: readonly V3[] = []) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0, side })
  const spots = Array.from({ length: MAX_LANTERNS }, (_, i) => {
    const l = lanterns[i]
    return l ? new THREE.Vector4(l[0], l[1], l[2], 1) : new THREE.Vector4()
  })
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uMNight: CIELO.uniforms.uNight,
      uMLook: CIELO.uniforms.uLook,
      uMLanterns: { value: spots },
      uMLanternN: { value: Math.min(lanterns.length, MAX_LANTERNS) },
    })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float pat;\nattribute float glow;\nvarying vec3 vW;\nvarying float vPat;\nvarying float vGlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz;\nvPat = pat;\nvGlow = glow;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_HEAD}${NIGHT_HEAD}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mprint(diffuseColor.rgb);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${NIGHT}`)
  }
  m.customProgramCacheKey = () => `edificios-horno3-m-paper-${side}`
  return m
}
