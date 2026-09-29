// PROTOTYPE — look A, "today's, sharpened" (docs/superpowers/specs/2026-09-29-park-far-ground-design.md §5): paths and
// plazas are the cantera stones they were, now with a crisp edge and a thin mortar line at it; avenues are grey card
// with a faint fibre; the water is blue with a pale shore band (drawn by the ground: groundMaterial.ts).
import type { Look } from './types'

export const A: Look = {
  name: 'Cantera, afilado',
  ground: /* glsl */ `
    vec3 lookPath(vec2 P, float d, float px, inout vec3 n) {
      vec2 b;
      vec3 c = stoneAt(P, 0.55, b) * vec3(0.95, 0.93, 0.9);
      n = normalize(n + vec3(b.x, 0.0, b.y) * 0.4 * (1.0 - fade));
      // a mortar line along the edge, a few cm, faded under a pixel
      float line = 1.0 - smoothstep(0.04, 0.04 + px, -d);
      return mix(c, vec3(0.42, 0.36, 0.3), line * (1.0 - smoothstep(0.02, 0.08, px)));
    }
    vec3 lookRoad(vec2 P, float d, float h, float px, inout vec3 n) {
      // today's strips' #6b6663, in the shader's linear colour
      return vec3(0.147, 0.133, 0.125) * (0.94 + 0.08 * lnoise(P * 3.0) + 0.03 * lh(floor(P * 20.0)));
    }`,
  water: /* glsl */ `
    vec3 lookWater(vec2 P, float d, float px, float depth) {
      // #5cb8db shallows, #1a619e deep, #e6f2f5 at the band, in the shader's linear colour
      vec3 shallow = vec3(0.107, 0.477, 0.711);
      vec3 deep = vec3(0.01, 0.119, 0.342);
      vec3 c = mix(shallow, deep, smoothstep(0.0, 12.0, -d));
      float band = 1.0 - smoothstep(0.6, 0.6 + px, -d);
      return mix(c, vec3(0.787, 0.89, 0.911), band);
    }`,
}
