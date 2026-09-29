// PROTOTYPE — a look for the park's ground (docs/superpowers/specs/2026-09-29-park-far-ground-design.md §5): how its
// paths, plazas, avenues and water are drawn, as GLSL the ground's and the water's shaders take in. The maps say where
// each edge is (groundMap.ts); a look says only what lies on either side of it.
export type LookKey = 'A' | 'B' | 'C'
export const LOOKS: readonly LookKey[] = ['A', 'B', 'C']

export interface Look {
  name: string
  /** GLSL, inside the ground's fragment shader after the leaf pattern (it may use lh, lnoise, soilAt, stoneAt, uPal, P,
   *  fade, and ParkSurf s): defines
   *    vec3 lookPath(vec2 P, float d, float px, inout vec3 n)   // d: signed distance to the path/plaza edge (< 0 inside)
   *    vec3 lookRoad(vec2 P, float d, float px, inout vec3 n)
   *  n is the surface normal (world), which it may tilt for relief near the camera */
  ground: string
  /** GLSL for the water's fragment (water.tsx): vec3 lookWater(vec2 P, float d, float px, float depth) — d: signed
   *  shore distance (< 0 in the water) */
  water: string
}
