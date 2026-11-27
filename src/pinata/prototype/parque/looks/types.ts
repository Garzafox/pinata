// PROTOTYPE — a look for the park's ground (docs/superpowers/specs/2026-09-29-park-far-ground-design.md §5): how its
// paths, plazas, avenues and water are drawn, as GLSL the ground's shader takes in. The maps say where each edge is
// (groundMap.ts); a look says only what lies on either side of it.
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
   *    The paper edges (groundMaterial.ts: the lawn a sheet over the paving and the land over the water, a thin drop
   *    shadow on the lower side away from the sun and a light rim on the upper sheet's cut edge toward it), tuned by:
   *      LOOK_PAPER_EDGE_OFF      none at all
   *      LOOK_PAVE_UP             the paving lies over the lawn instead (its shadow on the lawn, the rim on the paving)
   *      LOOK_EDGE_SHADOW         how much of the sun the drop shadow takes (0.75)
   *      LOOK_EDGE_SHADOW_W       its width up close (m, 0.05; longer as the sun sinks, and never under 1.8 pixels)
   *      LOOK_EDGE_SHADOW_SOFT    the share of it that fades out (0.3)
   *      LOOK_EDGE_RIM            how much the rim lifts the colour (0.8)
   *      LOOK_EDGE_RIM_W          its width up close (m, 0.04; never under 1.5 pixels)
   *  These functions run in non-uniform control flow (they're called only where their cover > 0): no dFdx, dFdy or
   *  fwidth, and no implicit-LOD texture lookups inside a look (textureLod only); anything like that is passed in, as
   *  px is. */
  ground: string
  /** GLSL for the water, which the ground's fragment shader paints where the shore distance is < 0 (groundMaterial.ts),
   *  at file scope after the ground's (so uAreas, uMapRect, uClock, uNight, uShade, the water's noise wh and wn,
   *  and parkBandEdge are in scope; `fade` is parkFade, as for `ground`): vec3 lookWater(vec2 P, float d,
   *  float px, float depth) — d: signed shore distance (< 0 in the water), depth = −d, px the pixel's footprint (m). It
   *  runs in non-uniform control flow too: no derivatives, textureLod only. parkBandEdge(P, depth, D, r) gives where a
   *  band from depth D in starts there: D where the channel is D + r deep at its middle, deeper where it isn't (the band
   *  narrows to an end), for bands that must not break into slivers in a narrow channel. */
  water: string
}
