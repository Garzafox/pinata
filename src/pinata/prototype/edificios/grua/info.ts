// PROTOTYPE — what's known about the Grúa Portal (Valor Histórico #14: the steel gantry crane on its plaza south of Horno 3,
// by gate A7), for its variants: the anatomy (docs/reference/places/fundidora/grua-anatomy.md, the web photos
// images/grua/w01–w04 and the satellite), its frame, and the stage's views of it (../views.ts reads CAMERAS).
//
// The brief also named the two OSM prisms just west of Horno 3 (ways 532336754 and 682794960). They aren't this
// landmark's: they are Horno 3's own entrance pavilion (its `entrance` box, OSM's south-west annex, 36 × 18 m) and its
// round garden roof (its `disc`, OSM's 15.7 m circle), both in horno3/blueprint.ts, and the park already drops both
// prisms under Horno 3 (parque/load.ts covers the buildings inside a placed landmark's plan). So the Grúa Portal is one
// site: the crane (G1) and its plaza (G2).
import type { V2, V3 } from '../kit/parts'
import type { StageViews } from '../types'

// ── the frame ─────────────────────────────────────────────────────────────────────────────────────────────────────
// The origin is the crane's centre, park (236.0, 618.0) (x east, z south), 661 m south-south-east of the garden. OSM's
// `historic=monument` way 1262980996 (10.1 × 62.5 m, 630 m², its long sides at bearing 353.5°) has its centroid at
// (232.9, 618.4); the satellite's rust girder lies 7 m east of it at (239.8, 617.0) and its shadow 8 m west, so the
// girder's top leans east in the image and OSM traced between the two. The photos put the east legs ~3 m inside the
// plaza's east bench (w01), so the crane stands at x 236, between them. The world is x east, z south (north −z),
// ground 0. The crane is laid out in its own frame along OSM's long sides: u along the girder (bearing 353.5°, north
// by a little west), v across it (bearing 83.5°, east by a little north).

/** where the park places it (park x, z; ../landmarks.ts `at`): the crane's centre */
export const ORIGIN: V2 = [236.0, 618.0]
/** the park's OSM buildings it stands in for: none (the crane is a `historic=monument` way, not a building, and the two
 *  prisms west of Horno 3 are Horno 3's) */
export const BUILDINGS: readonly number[] = []

const D = Math.PI / 180
/** the plan direction of a bearing (degrees from north, clockwise): (x, z) */
export const dirOf = (bearing: number): V2 => [Math.sin(bearing * D), -Math.cos(bearing * D)]
/** a park point (x, z) in the landmark's frame */
export const park = ([x, z]: V2): V2 => [x - ORIGIN[0], z - ORIGIN[1]]
/** the yaw that turns a box's (or a vertical member's width) local +x onto the plan direction n */
export const yawX = ([nx, nz]: V2) => Math.atan2(-nz, nx)

/** the crane's bearing (OSM's long sides) */
export const BEARING = 353.5
/** u: along the girder, toward the north end */
export const U = dirOf(BEARING)
/** v: across the girder, toward the east side */
export const V = dirOf(BEARING + 90)
/** a plan point u along and v across from the crane's centre */
export const at = (u: number, v: number): V2 => [U[0] * u + V[0] * v, U[1] * u + V[1] * v]
/** the same at height y */
export const at3 = (u: number, y: number, v: number): V3 => {
  const [x, z] = at(u, v)
  return [x, y, z]
}
/** a box's yaw with its size's x along u (and z along v); a vertical member's yaw with its width along u */
export const YAW_U = yawX(U)
/** the frame coordinates (u, v) of a frame point (x, z) */
export const uv = ([x, z]: V2): V2 => [x * U[0] + z * U[1], x * V[0] + z * V[1]]

/** OSM's footprint of the crane (way 1262980996, the park's projection less ORIGIN), metres in the landmark's frame */
export const OSM_CRANE: V2[] = ([[231.47, 650.06], [241.47, 648.94], [234.42, 586.8], [224.4, 587.92]] as V2[]).map(park)
/** the plaza round it: OSM's pedestrian area (way 1262980997, park.json's `plaza` area), park x, z */
export const OSM_PLAZA: V2[] = [[215.1, 597.6], [245.6, 594.2], [250.8, 640], [248.7, 661.6], [238.7, 662.7], [229.2, 663.7], [220.3, 643.4]]
/** the landmark's plan: the plaza, run out to the loop's kerb in the south and, in the north, 11 m on past OSM's
 *  pedestrian area along the crane (round 3: the north leg frame stands at the girder's north end, 3–8 m past that
 *  area's north edge, and w01 shows its pads on the plaza's paving, as the satellite's pale ground round the end),
 *  metres in the frame */
export const FOOTPRINT: [number, number][] = ([[213.85, 586.67], [244.35, 583.27], [250.8, 640], [247.9, 669.6], [232.5, 671.3], [220.3, 643.4]] as V2[]).map(park)

/** the tallest part: the ladder's stiles, run on 1 m over the girder's top chords (the walkway inside it has no railings
 *  over them), metres */
export const HEIGHT = 18.5

/** the gardener's garden (park (0, 0)) from here: 661 m to the north-north-west. From the garden the crane stands 4.7°
 *  east of Horno 3's centre and ~95 m behind it, so Horno 3's stoves hide it; past the near range always */
export const GARDEN_VIEW: V2 = [-ORIGIN[0], -ORIGIN[1]]

/** the stage's camera position and target per view: from the loop south-east of the plaza, looking north-north-west
 *  up the girder, as the Commons photo w01 takes it (round 3: fitted to w01, the camera ~70 m south of the crane's
 *  centre and 18 m east of its axis, the girder's vanishing point at the photo's right edge; round 1 had it south-west,
 *  which mirrors the photo; the stage's orbit can't look up, so this one looks a little down at the same line); from the
 *  north-east, side on, as w03 (Horno 3's skip bridge behind it); from the garden; and a drone overhead with north up
 *  over the plaza, to lay over the satellite */
export const CAMERAS: StageViews = {
  close: { cam: at3(-85, 7.5, 21), target: at3(-5, 2.5, -10) },
  mid: { cam: at3(30, 2.5, 42), target: at3(-6, 10, 0) },
  far: { cam: [GARDEN_VIEW[0], 4, GARDEN_VIEW[1]], target: [0, 10, 0] },
  drone: { cam: [-2, 150, 14], target: [-2, 0, 13] },
}
