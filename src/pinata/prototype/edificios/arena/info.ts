// PROTOTYPE — what's known about Arena Monterrey (2003; 17,599 seats), for its variants: the anatomy
// (docs/reference/places/fundidora/arena-anatomy.md) and the user's photos (sent in chat, 2026-09-29), its frame, and the
// stage's views of it (../views.ts reads CAMERAS).
import type { V2, V3 } from '../kit/parts'
import type { StageViews } from '../types'

// ── the arena's frame ─────────────────────────────────────────────────────────────────────────────────────────────
// The origin is OSM way 476715983's area centroid, park (−395.2, 47.1), 398 m west of the garden (the park centres a
// landmark on its hero's footprint centroid, parque/load.ts); the world is x east, z south (north −z). The building's
// rectangle turns 6.69° off east–west: its north edge (OSM vertices 0 → 1) bears 96.7°. So the blueprint is written in
// the arena's own frame:
//   u  along the vault's axis, toward the east end (bearing 96.7°, a little south of east)
//   v  across it, toward the north side and Av. Madero (bearing 6.7°)

/** the vault's axis, off due east (rad): the world turns by it */
export const AXIS = (6.69 * Math.PI) / 180
const C = Math.cos(AXIS)
const S = Math.sin(AXIS)

/** the arena frame → the world: u along the axis (east), y up, v across it (north) */
export const N = (u: number, y: number, v: number): V3 => [C * u + S * v, y, S * u - C * v]
/** a plan point in the arena frame → the world's (x, z) */
export const P = (u: number, v: number): V2 => [C * u + S * v, S * u - C * v]
/** the world's (x, z) → the arena frame's (u, v) (the frame is its own inverse: a reflection) */
export const UV = (x: number, z: number): V2 => [C * x + S * z, S * x - C * z]
/** a block's yaw whose local x runs along u (its local z then runs south, −v) */
export const YAW_U = -AXIS
/** a hall's (or a vault's) yaw whose length runs along u (its local x across it, +x toward +v) */
export const HALL_U = Math.PI / 2 - AXIS
/** the yaw of a sign or a hall facing the plan direction (du, dv) (a sign faces its yaw's +z) */
export const FACING = (du: number, dv: number) => {
  const [x, z] = P(du, dv)
  return Math.atan2(x, z)
}

/** the building's OSM footprint (way 476715983), metres from its centroid; x east, z south */
export const FOOTPRINT: [number, number][] = [
  [-60.4, -68.7], [76.8, -52.6], [74.3, -31.0], [80.7, -30.1], [82.2, -28.8], [83.1, -27.1], [83.2, -25.1],
  [82.4, -23.2], [81.2, -22.0], [79.7, -21.2], [73.2, -21.8], [67.0, 30.3], [73.8, 31.2], [75.2, 32.4], [76.3, 35.5],
  [76.0, 37.0], [74.8, 38.8], [72.9, 39.8], [66.0, 39.4], [62.5, 69.2], [-74.8, 53.2], [-71.5, 25.3], [-89.4, 23.3],
  [-91.1, 22.0], [-92.1, 20.0], [-92.1, 18.1], [-91.3, 16.4], [-90.1, 15.1], [-88.5, 14.5], [-70.4, 16.1],
  [-64.0, -37.9], [-81.3, -40.1], [-83.5, -41.1], [-84.9, -43.2], [-85.1, -45.4], [-84.3, -47.4], [-82.5, -48.9],
  [-80.2, -49.3], [-62.9, -47.1],
]

/** the vault's crown, metres (the photos, scaled on OSM's 123 m span: 26–28; scripts/parque/heights.ts guessed 32) */
export const HEIGHT = 28

/** the gardener's garden (park (0, 0)) from here: 398 m to the east, looking almost straight down the axis at the east end */
export const GARDEN_VIEW: [number, number] = [395.2, -47.1]

/** the stage's camera position and target per view: low on the west plaza by the south-west drum (the user's photo 2),
 *  from the west lot looking east at the whole west end (photo 1), from the garden, and a drone overhead with north up
 *  (to lay over the user's satellite crop, photo 6) */
export const CAMERAS: StageViews = {
  close: { cam: N(-112, 1.7, -40), target: N(-66, 12, 6) },
  mid: { cam: N(-190, 2.2, 4), target: N(-62, 13, 3) },
  far: { cam: [GARDEN_VIEW[0], 4, GARDEN_VIEW[1]], target: [0, 12, 0] },
  drone: { cam: [0, 420, 8], target: [0, 0, -2] },
}
