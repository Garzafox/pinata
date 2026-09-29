// PROTOTYPE — look B, "cut paper" (docs/superpowers/specs/2026-09-29-park-far-ground-design.md §5): paths and plazas
// are pale card laid on the lawn, a thin darker kerb along each edge, the card's soft shadow on the lawn beside it (on
// the side away from the sun: the paper edges, LOOK_PAVE_UP) and, up close, its edge lifting a touch; avenues are darker card with a dashed centre line; the water is paper cut in
// bands, paler at the shore and darker toward the middle (steps at 1, 4 and 10 m, each with a thin darker line, each
// narrowing to an end where a channel hasn't room for it), with short drawn ripple strokes along the breeze.
import { AREA_RANGE, LINE_RANGE } from '../fields'
import { PATH_HALF } from '../groundMap'
import type { Look } from './types'

const f1 = (v: number) => v.toFixed(1)

export const B: Look = {
  name: 'Papel recortado',
  ground: /* glsl */ `
    #define LOOK_EDGE
    // the paper edges (groundMaterial.ts): here the card lies over the lawn, so its drop shadow falls on the lawn on the
    // side away from the sun (as wide and soft as the card's own shadow was: 25 cm, its outer half fading) and the light
    // rim is on the card's cut edge toward it (faint: the card is pale already); the card's own shadow on every side
    // (lookEdge) stays only as a faint contact line, so the two don't double
    #define LOOK_PAVE_UP
    #define LOOK_EDGE_SHADOW 0.6
    #define LOOK_EDGE_SHADOW_W 0.25
    #define LOOK_EDGE_SHADOW_SOFT 0.6
    #define LOOK_EDGE_RIM 0.3
    // pale card #e8ddc6, its kerb #a08f78; the avenues' darker blue-grey card #5c636e with a cream dash, linear
    const vec3 B_CARD = vec3(0.807, 0.723, 0.565);
    const vec3 B_KERB = vec3(0.352, 0.275, 0.184);
    const vec3 B_ROAD = vec3(0.107, 0.122, 0.155);
    const vec3 B_DASH = vec3(0.83, 0.76, 0.58);
    #define LOOK_FAR_PATH vec3(0.78, 0.7, 0.55)
    #define LOOK_FAR_ROAD vec3(0.107, 0.122, 0.155)
    // card: a faint fibre (long one way, short the other) and a slow mottle; the fibre fades as it shrinks under a pixel
    float bFibre(vec2 P, float px) {
      float k = 1.0 - smoothstep(0.015, 0.06, px);
      return 1.0 + 0.04 * (lnoise(P * 0.4) - 0.5) + k * (0.05 * lnoise(P * vec2(2.5, 19.0)) + 0.03 * lnoise(P * vec2(17.0, 3.0)) - 0.04);
    }
    // the distance to the nearest path or plaza edge, read straight off the maps (explicit LOD: this runs in a branch)
    float bPaveD(vec2 P) {
      vec2 uv = parkUv(P);
      vec4 L = textureLod(uLines, uv, 0.0);
      vec4 A = textureLod(uAreas, uv, 0.0);
      return min(L.r * ${f1(LINE_RANGE)} - L.g * ${f1(PATH_HALF)}, (A.r * 255.0 - 128.0) / 127.0 * ${f1(AREA_RANGE)});
    }
    // a thin line at the inside of an edge (w wide), anti-aliased by the pixel; once the pixel is wider than the line it
    // spreads over the pixel but weakens to the line's own share of it, so far edges are a slightly darker rim, not a
    // black one
    float bLine(float d, float w, float px) { return (1.0 - smoothstep(w, w + px, -d)) * min(1.0, 1.5 * w / px); }
    vec3 lookPath(vec2 P, float d, float px, inout vec3 n) {
      vec3 c = B_CARD * bFibre(P, px);
      // the lift: within 10 cm of the edge the card curls up a touch (its normal tilts toward the middle), up close only
      float lift = smoothstep(-0.1, 0.0, d) * (1.0 - smoothstep(0.02, 0.05, px)) * (1.0 - fade);
      if (lift > 0.0) {
        vec2 g = vec2(bPaveD(P + vec2(0.25, 0.0)) - bPaveD(P - vec2(0.25, 0.0)), bPaveD(P + vec2(0.0, 0.25)) - bPaveD(P - vec2(0.0, 0.25)));
        n = normalize(n - vec3(g.x, 0.0, g.y) / max(length(g), 1e-4) * 0.45 * lift);
      }
      return mix(c, B_KERB, bLine(d, 0.07, px));
    }
    vec3 lookRoad(vec2 P, float d, float h, float px, inout vec3 n) {
      vec3 c = B_ROAD * bFibre(P * 1.3, px);
      c = mix(c, B_ROAD * 0.5, bLine(d, 0.07, px));
      // the dashed centre line (1.5 m dashes, 24 cm wide) on the wider avenues. d + h is the centreline distance, but the lines map
      // is 2 m bilinear and a distance folds at the centreline, so within a texel of it the map reads high; the exact
      // distance comes from two samples 3 m either side along the axis that crosses the avenue most (both land clear of
      // the fold: |a − b| / 2 is then the distance). The dashes run along the other axis (a period of 3 m on it, so
      // 3–4.2 m along a slanted avenue), their ends square to it; all faded as the line shrinks under a pixel.
      float k = 1.0 - smoothstep(0.15, 0.5, px);
      if (h > 2.5 && d + h < 1.5 && k > 0.0) {
        vec2 uv = parkUv(P);
        vec2 e = vec2(3.0, 0.0) / uMapRect.zw;
        vec2 f = vec2(0.0, 3.0) / uMapRect.zw;
        float xp = textureLod(uLines, uv + e, 0.0).b;
        float xm = textureLod(uLines, uv - e, 0.0).b;
        float yp = textureLod(uLines, uv + f, 0.0).b;
        float ym = textureLod(uLines, uv - f, 0.0).b;
        bool alongX = yp + ym > xp + xm;
        float cd = (alongX ? abs(yp - ym) : abs(xp - xm)) * 0.5 * ${f1(LINE_RANGE)};
        float u = (alongX ? P.x : P.y) / 3.0;
        float tri = abs(fract(u) - 0.5);
        float dash = smoothstep(0.25 - px / 6.0, 0.25 + px / 6.0, tri);
        float line = (1.0 - smoothstep(0.12, 0.12 + px, cd)) * min(1.0, 0.36 / px);
        c = mix(c, B_DASH, line * dash * k);
      }
      return c;
    }
    // the card's contact line on the lawn all round: a faint shade for 6 cm, gone by 14 cm (its sun-cast shadow is the
    // paper edge's, above); faded as it shrinks under a pixel
    float lookEdge(vec2 P, float d, float px) {
      float sh = 1.0 - 0.18 * (1.0 - smoothstep(0.06, 0.14, d));
      return mix(1.0, sh, 1.0 - smoothstep(0.06, 0.2, px));
    }`,
  water: /* glsl */ `
    // four flat paper tones by the shore distance, steps at 1, 4 and 10 m: #a6d8de, #6cb2cc, #3d86b0, #235d8a, linear
    vec3 lookWater(vec2 P, float d, float px, float depth) {
      vec3 t0 = vec3(0.381, 0.686, 0.730);
      vec3 t1 = vec3(0.150, 0.445, 0.604);
      vec3 t2 = vec3(0.047, 0.238, 0.430);
      vec3 t3 = vec3(0.017, 0.109, 0.254);
      float h = 0.5 * px;
      // each band's edge where the channel has room for it (parkBandEdge): narrowing to a point and ending where it
      // hasn't (some metres, and a few pixels), so a channel only just deep enough holds no dashes along its middle
      float r = max(1.5, 3.0 * px);
      float e1 = parkBandEdge(P, depth, 1.0, r);
      float e2 = parkBandEdge(P, depth, 4.0, r);
      float e3 = parkBandEdge(P, depth, 10.0, r);
      float s1 = smoothstep(e1 - h, e1 + h, depth);
      float s2 = smoothstep(e2 - h, e2 + h, depth);
      float s3 = smoothstep(e3 - h, e3 + h, depth);
      vec3 c = mix(mix(mix(t0, t1, s1), t2, s2), t3, s3);
      // each step's edge: a thin darker line (6 cm) on its deeper side, weakening to its share of a wider pixel
      float lw = 0.06;
      float lk = min(1.0, 1.5 * lw / px);
      c = mix(c, t1 * 0.62, (1.0 - smoothstep(lw, lw + px, abs(depth - e1 - 0.5 * lw))) * lk);
      c = mix(c, t2 * 0.62, (1.0 - smoothstep(lw, lw + px, abs(depth - e2 - 0.5 * lw))) * lk);
      c = mix(c, t3 * 0.62, (1.0 - smoothstep(lw, lw + px, abs(depth - e3 - 0.5 * lw))) * lk);
      // drawn ripples: a short pale stroke in some of the cells of a grid laid along the breeze, drifting slowly with
      // it, tapered at the ends; faded as they shrink under a pixel, and kept off the shallows
      float k = (1.0 - smoothstep(0.03, 0.12, px)) * smoothstep(1.5, 2.5, depth);
      if (k > 0.0) {
        vec2 wd = vec2(0.917, 0.4);
        vec2 q = vec2(dot(P, wd), dot(P, vec2(-wd.y, wd.x)));
        q.x -= uClock * 0.1;
        vec2 cell = vec2(3.4, 1.7);
        vec2 id = floor(q / cell);
        if (wh(id + 0.5) < 0.42) {
          vec2 g = q - (id + 0.5) * cell - (vec2(wh(id + 3.1), wh(id + 7.7)) - 0.5) * vec2(1.0, 0.7);
          float len = 0.35 + 0.45 * wh(id + 1.9);
          float t = clamp(abs(g.x) / len, 0.0, 1.0);
          float w = 0.03 * (1.0 - t * t);
          float dist = length(vec2(max(abs(g.x) - len, 0.0), g.y));
          float line = 1.0 - smoothstep(w, w + px, dist);
          c = mix(c, vec3(0.8, 0.9, 0.92), line * k * 0.85);
        }
      }
      return c;
    }`,
}
