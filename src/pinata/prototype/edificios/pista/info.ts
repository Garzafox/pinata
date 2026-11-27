// PROTOTYPE — what's known about the Pista de Hielo Fundidora, the park's year-round indoor ice rink in the old
// Edificio Motores (the motor hall of the Molino 46", whose stack stands on the green to the east), for its variants:
// the anatomy (docs/reference/places/fundidora/pista-anatomy.md, the photos images/pista/ and the satellite), its
// frame, and the stage's views of it (../views.ts reads CAMERAS).
import type { V2, V3 } from '../kit/parts'
import type { StageViews } from '../types'

// ── the landmark's frame ───────────────────────────────────────────────────────────────────────────────────────────
// The origin is OSM way 375275387's area centroid, park (190.23, 317.67) (OSM's leisure=ice_rink node 3786619606,
// "Pista de Hielo Fundidora", seasonal=no, sits 1.6 m from it); the world is x east, z south (north −z), ground 0. The
// hall has a frame of its own along its OSM edges: u along its long sides (bearing 110.2°, east by south), v across
// them (bearing 200.2°, so +v is the south face, −v the north face with the entrance), from the centroid.

/** where the park places it (park x, z): the OSM footprint's area centroid */
export const ORIGIN: V2 = [190.23, 317.67]
/** the park's OSM buildings it stands in for: the hall (way 375275387, building=yes, 1,644 m²) */
export const BUILDINGS: readonly number[] = [375275387]

const D = Math.PI / 180
/** the plan direction of a bearing (degrees from north, clockwise): (x, z) */
export const dirOf = (bearing: number): V2 => [Math.sin(bearing * D), -Math.cos(bearing * D)]
/** a park point (x, z) in the landmark's frame */
export const park = ([x, z]: V2): V2 => [x - ORIGIN[0], z - ORIGIN[1]]
/** the yaw that turns a box's or a member's local +x (its width) onto the plan direction n */
export const yawX = ([nx, nz]: V2) => Math.atan2(-nz, nx)
/** the yaw that turns a sign's local +z (its facing) onto the plan direction d */
export const yawZ = ([dx, dz]: V2) => Math.atan2(dx, dz)

/** the hall's long sides' bearing (the mean of OSM's north side, 110.4°, and south side, 110.0°) */
export const BEARING = 110.2
/** along the long sides (east by south) */
export const U: V2 = dirOf(BEARING)
/** across them, toward the south face */
export const V: V2 = dirOf(BEARING + 90)
/** a plan point u along and v across from the centroid */
export const at = (u: number, v: number): V2 => [U[0] * u + V[0] * v, U[1] * u + V[1] * v]
/** the same at height y */
export const at3 = (u: number, y: number, v: number): V3 => {
  const [x, z] = at(u, v)
  return [x, y, z]
}
/** a box's or member's yaw with its x (width) along u */
export const YAW_U = yawX(U)
/** a box's or member's yaw with its x (width) along v */
export const YAW_V = yawX(V)

/** the OSM footprint (park.json's ring less ORIGIN), metres in the landmark's frame; x east, z south. In the hall's
 *  frame its corners are (u, v) (−28.2, −14.6), (−28.1, 14.7), (27.9, 14.5), (28.7, −14.5): a 56.4 × 29.2 m rectangle */
export const FOOTPRINT: [number, number][] = [
  [-21.43, -23.47],
  [-31.43, 4.13],
  [21.17, 23.23],
  [31.87, -3.67],
]

/** the tallest part: the rooftop penthouses' tops, metres (OSM/heights.ts guessed 8) */
export const HEIGHT = 18.7

/** the gardener's garden (park (0, 0)) from here: 370 m to the north-north-west, past the near range (250 m), so from
 *  home it's the far version. From there you see the north face (the entrance range at its east end) and the west end
 *  obliquely, the two cream penthouses over the red frieze; trees on the loop path hide its foot */
export const GARDEN_VIEW: V2 = [-ORIGIN[0], -ORIGIN[1]]

/** the stage's camera position and target per view: the entrance at the north-east corner (as Posta's photo w01
 *  takes it); the south face from the south-south-west, toward Horno 3 (as the Commons aerial w03 looks back at it);
 *  from the garden; and a drone straight down with north up, to lay over the satellite */
export const CAMERAS: StageViews = {
  close: { cam: at3(44, 1.7, -30), target: at3(22, 6, -15) },
  mid: { cam: [-14, 22, 80], target: [0, 7, 0] },
  far: { cam: [GARDEN_VIEW[0], 4, GARDEN_VIEW[1]], target: [0, 10, 0] },
  drone: { cam: [0, 150, 1], target: [0, 0, 0] },
}
