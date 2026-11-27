// PROTOTYPE — look C, "inked" (docs/superpowers/specs/2026-09-29-park-far-ground-design.md §5): paths, plazas and
// avenues are kraft paper (the avenues a darker kraft), each outlined in ink by hand: a dark line whose width wobbles
// along the edge, which far off (once a pixel is wider than the pen) becomes a slightly darker kraft rim. The water is
// tissue: two blues mottled at two scales, sheets laid over one another toward the middle (each a touch deeper, its
// torn edge darker where it overlaps), and a few thin inked ripple strokes.
import type { Look } from './types'

export const C: Look = {
  name: 'Entintado',
  ground: /* glsl */ `
    // kraft #caa577, the avenues' darker kraft #8e6843, ink #251f1b, linear
    const vec3 C_KRAFT = vec3(0.59, 0.376, 0.184);
    const vec3 C_ROAD = vec3(0.27, 0.138, 0.056);
    const vec3 C_INK = vec3(0.018, 0.014, 0.012);
    // the paper edges (groundMaterial.ts): the lawn over the kraft as in A, its drop shadow reaching past the pen's line
    // (10 cm up close, so it isn't lost under the ink) and a little lighter (the ink already darkens that edge)
    #define LOOK_EDGE_SHADOW 0.6
    #define LOOK_EDGE_SHADOW_W 0.1
    #define LOOK_FAR_PATH vec3(0.57, 0.36, 0.178)
    #define LOOK_FAR_ROAD vec3(0.26, 0.133, 0.055)
    // kraft: a slow mottle, and up close its fibre and the odd dark fleck (both faded as they shrink under a pixel)
    vec3 cKraft(vec2 P, vec3 base, float px) {
      float k = 1.0 - smoothstep(0.015, 0.06, px);
      float mottle = 0.08 * (lnoise(P * 0.8) - 0.5) + 0.05 * (lnoise(P * 0.21 + 3.0) - 0.5);
      float fibre = 0.07 * (lnoise(P * vec2(4.0, 31.0)) - 0.5) + 0.05 * (lnoise(P * vec2(29.0, 5.0)) - 0.5);
      vec2 g = P * 9.0;
      float fleck = step(lh(floor(g) + 1.3), 0.05) * (1.0 - smoothstep(0.12, 0.12 + px * 9.0, length(fract(g) - 0.5)));
      return base * (1.0 + mottle + k * (fibre - 0.3 * fleck));
    }
    // the pen: a dark line just inside the edge, w0 wide on average, wobbling 0.5–1.5× along it (noise in the world,
    // so it runs along any edge); as the pixel outgrows it, its colour eases to a slightly darker kraft
    vec3 cInk(vec2 P, float d, float px, vec3 c, float w0) {
      float w = w0 * (0.5 + lnoise(P * 1.9 + 7.0));
      float cov = 1.0 - smoothstep(w, w + px, -d);
      vec3 pen = mix(c * 0.72, C_INK, 1.0 - smoothstep(0.03, 0.15, px));
      return mix(c, pen, cov);
    }
    vec3 lookPath(vec2 P, float d, float px, inout vec3 n) {
      return cInk(P, d, px, cKraft(P, C_KRAFT, px), 0.06);
    }
    vec3 lookRoad(vec2 P, float d, float h, float px, inout vec3 n) {
      return cInk(P, d, px, cKraft(P * 1.2, C_ROAD, px), 0.08);
    }`,
  water: /* glsl */ `
    // tissue blues #86c6e2 / #4e98cc, each deeper sheet tinting it; ink as the paths', linear
    vec3 lookWater(vec2 P, float d, float px, float depth) {
      float m = wn(P * 0.09) * 0.65 + wn(P * 0.37 + 5.3) * 0.35;
      vec3 c = mix(vec3(0.238, 0.565, 0.761), vec3(0.076, 0.314, 0.604), smoothstep(0.3, 0.7, m));
      // three sheets over one another toward the middle, edges at 2, 6 and 12 m from the shore, torn (wobbled by the
      // noise, so a pixel's edge is spread by the wobble's slope too); the overlap's edge a touch darker, up close. Each
      // narrowing to an end where a channel hasn't room for it (parkBandEdge), so a narrow channel holds no scraps
      float wob = (wn(P * 0.45 + 2.0) - 0.5) * 1.6;
      float x = depth + wob;
      float aa = px * 1.5 + 0.01;
      float rimK = 1.0 - smoothstep(0.05, 0.3, px);
      float r = max(1.5, 3.0 * px);
      vec3 tint = vec3(0.74, 0.83, 0.92);
      for (int i = 0; i < 3; i++) {
        float e = i == 0 ? 2.0 : i == 1 ? 6.0 : 12.0;
        e = parkBandEdge(P, depth, e, r);
        c *= mix(vec3(1.0), tint, smoothstep(e - aa, e + aa, x));
        c *= 1.0 - 0.2 * rimK * (1.0 - smoothstep(0.05, 0.05 + aa, abs(x - e - 0.06)));
      }
      // inked ripples: in some 5 m cells a thin arc (its middle at least 1.5 m inside the cell, so it's never cut),
      // bulging along the breeze, tapered at its ends; some with a shorter second stroke inside; static, drawn on
      float k = (1.0 - smoothstep(0.03, 0.12, px)) * smoothstep(2.0, 3.0, depth);
      if (k > 0.0) {
        vec2 id = floor(P / 5.0);
        if (wh(id + 0.37) < 0.38) {
          vec2 mid = (id + 0.3 + 0.4 * vec2(wh(id + 1.7), wh(id + 4.1))) * 5.0;
          float R = 0.9 + 0.9 * wh(id + 8.3);
          float ang = 0.35 + (wh(id + 2.2) - 0.5) * 0.6;
          vec2 dir = vec2(cos(ang), sin(ang));
          vec2 v = P - (mid - dir * R);
          float r = length(v);
          float a = acos(clamp(dot(v / max(r, 1e-4), dir), -1.0, 1.0));
          float t = a / 0.65;
          if (t < 1.0) {
            float w = 0.02 * (1.0 - t * t) + 0.004;
            c = mix(c, vec3(0.012, 0.016, 0.03), (1.0 - smoothstep(w, w + px, abs(r - R))) * k);
          }
          float t2 = a / 0.4;
          if (t2 < 1.0 && wh(id + 6.6) < 0.5) {
            float w = 0.016 * (1.0 - t2 * t2) + 0.003;
            c = mix(c, vec3(0.012, 0.016, 0.03), (1.0 - smoothstep(w, w + px, abs(r - R + 0.22))) * k);
          }
        }
      }
      return c;
    }`,
}
