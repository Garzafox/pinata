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
import * as THREE from 'three'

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

/** the cut-paper material: `side` DoubleSide for the thin sheets, FrontSide for the closed cards */
export function paperMaterial(side: THREE.Side) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0, side })
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float pat;\nvarying vec3 vW;\nvarying float vPat;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz;\nvPat = pat;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_HEAD}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mprint(diffuseColor.rgb);')
  }
  m.customProgramCacheKey = () => `edificios-horno3-m-paper-${side}`
  return m
}
