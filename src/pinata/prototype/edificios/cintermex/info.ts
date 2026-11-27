// PROTOTYPE — what's known about Cintermex (1991; the Centro Internacional de Negocios Monterrey), for its variants: the
// anatomy (docs/reference/places/fundidora/cintermex-anatomy.md) and the user's photos (images/cintermex/user-*), its
// frame, and the stage's views of it (../views.ts reads CAMERAS).
import type { V2, V3 } from '../kit/parts'
import type { StageViews } from '../types'

// ── the building's frame ──────────────────────────────────────────────────────────────────────────────────────────
// The origin is OSM way 30987005's area centroid, park (−396.9, 324.9), 513 m west-south-west of the garden (the park
// centres a landmark on its hero's footprint centroid, parque/load.ts); the world is x east, z south (north −z). The
// halls' long north edge (OSM (−110.7, −102.1) → (157.8, −73.2) from the centroid) turns 6.14° off east–west, so the
// blueprint is written in the building's own frame, as the Arena's is:
//   u  along the halls, toward the park (bearing 96.1°, a little south of east)
//   v  across them, toward the north side and the Arena (bearing 6.1°)

/** where the park places the building: its frame's origin, OSM way 30987005's area centroid (park x, z) */
export const ORIGIN: [number, number] = [-396.9155, 324.8584]

/** the OSM buildings of park.json it stands in for: Cintermex, halls G/H (a city building), the Holiday Inn's tower and
 *  its low wing. Named, as its plan's bounds also take in the park's Acceso 1 gate, which stays */
export const REPLACES = [30987005, 1444076705, 115482417, 532336765] as const

/** the halls' axis, off due east (rad): the world turns by it */
export const AXIS = Math.atan2(28.9, 268.5)
const C = Math.cos(AXIS)
const S = Math.sin(AXIS)

/** the building's frame → the world: u along the halls (east), y up, v across them (north) */
export const N = (u: number, y: number, v: number): V3 => [C * u + S * v, y, S * u - C * v]
/** a plan point in the frame → the world's (x, z) */
export const P = (u: number, v: number): V2 => [C * u + S * v, S * u - C * v]
/** the world's (x, z) → the frame's (u, v) (the frame is its own inverse: a reflection) */
export const UV = (x: number, z: number): V2 => [C * x + S * z, S * x - C * z]
/** a block's yaw whose local x runs along u (its local z then runs south, −v) */
export const YAW_U = -AXIS
/** a hall's yaw whose length runs along u (its local x across it, +x toward +v) */
export const HALL_U = Math.PI / 2 - AXIS
/** a hall's yaw whose length runs along v (its local z toward −v; its local x across it, +x toward +u) */
export const HALL_V = -AXIS
/** the yaw of a sign facing the plan direction (du, dv) (a sign faces its yaw's +z) */
export const FACING = (du: number, dv: number) => {
  const [x, z] = P(du, dv)
  return Math.atan2(x, z)
}

/** the building's OSM footprint (way 30987005), metres from its centroid; x east, z south */
export const FOOTPRINT: [number, number][] = [
  [-93.9, 124.9], [-90.1, 96.8], [-84.8, 32.4], [-138, 26.5], [-136.2, 18.6], [-108.7, 21.2], [-106.7, -4.7],
  [-135.7, -8.2], [-125.1, -98.6], [-111.2, -97.1], [-110.7, -102.1], [157.8, -73.2], [145, 45.1], [33, 33.3],
  [21.9, 137.8], [-45.9, 130.7],
]

/** the Arcada's crown, metres (the photos, scaled on the brochure's 22 m clear: 25–27) */
export const HEIGHT = 26

/** the gardener's garden (park (0, 0)) from here: 513 m to the east-north-east, looking at the north-east corner */
export const GARDEN_VIEW: [number, number] = [396.9, -324.9]

/** the stage's camera position and target per view: low on the south plaza by the ladle fountain looking at the red
 *  portal (the user's photo 3), from Av. Fundidora looking east along the whole west side (photo 14), from the garden,
 *  and a drone overhead with north up (to lay over the satellite, satellite-frame-grid.jpg) */
export const CAMERAS: StageViews = {
  close: { cam: N(-52, 1.7, -178), target: N(-64, 9, -134) },
  mid: { cam: N(-190, 2.2, -95), target: N(-60, 14, -40) },
  far: { cam: [GARDEN_VIEW[0], 4, GARDEN_VIEW[1]], target: [0, 12, 0] },
  drone: { cam: [10, 600, 92], target: [10, 0, 90] },
}
