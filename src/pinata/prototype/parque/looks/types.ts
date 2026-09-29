// PROTOTYPE — a look for the park's ground (docs/superpowers/specs/2026-09-29-park-far-ground-design.md §5): how its
// paths, plazas, avenues and water are drawn, as GLSL the ground's and the water's shaders take in. The maps say where
// each edge is (groundMap.ts); a look says only what lies on either side of it.
export type LookKey = 'A' | 'B' | 'C'
export const LOOKS: readonly LookKey[] = ['A', 'B', 'C']

export interface Look {
  name: string
  /** GLSL for the ground's fragment shader (groundMaterial.ts), placed at FILE scope just before main(). In scope there:
   *  leafGround's lh, lnoise, soilAt, stoneAt and uPal; the maps' uLines, uAreas, uMapRect and parkUv; and `fade`, which
   *  the patch renames to the file-scope copy parkFade (0 near, 1 far). main()'s locals (its ParkSurf, P, N) are not:
   *  P is only the functions' own parameter. Defines
   *    vec3 lookPath(vec2 P, float d, float px, inout vec3 n)           // d: signed distance to the path/plaza edge (< 0 inside)
   *    vec3 lookRoad(vec2 P, float d, float h, float px, inout vec3 n)  // h: the avenue's half-width (d + h: to its centreline)
   *  px is the pixel's footprint (m) across that edge; n is the surface normal (world), which it may tilt for relief near
   *  the camera. Optional, by #define before them:
   *    LOOK_EDGE: float lookEdge(vec2 P, float d, float px) — a factor on the lawn just outside any path, plaza or avenue
   *      (d > 0: the distance out from the edge, under 1 m), e.g. a shadow step
   *    LOOK_FAR_PATH / LOOK_FAR_ROAD: the paving's average colours (vec3), the far colour until the swatches are baked.
   *  These functions run in non-uniform control flow (they're called only where their cover > 0): no dFdx, dFdy or
   *  fwidth, and no implicit-LOD texture lookups inside a look (textureLod only); anything like that is passed in, as
   *  px is. */
  ground: string
  /** GLSL for the water's fragment (water.tsx), at file scope after its uniforms (uAreas, uMapRect, uClock, uNight,
   *  uShade) and its noise (wh, wn): vec3 lookWater(vec2 P, float d, float px, float depth) — d: signed shore distance
   *  (< 0 in the water), depth = −d, px the pixel's footprint (m) */
  water: string
}
