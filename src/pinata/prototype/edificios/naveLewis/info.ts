// PROTOTYPE — what's known about Nave Lewis (the Molino de Combinación Lewis, 1956; the exhibition centre since 2007)
// and its Domo, for its variants: the anatomy (docs/reference/places/fundidora/nave-lewis-anatomy.md) and the user's
// photos (docs/reference/places/fundidora/images/nave-lewis), its frame, and the stage's views of it (../views.ts reads
// CAMERAS).
import type { V2, V3 } from '../kit/parts'
import type { StageViews } from '../types'

// ── the nave's frame ──────────────────────────────────────────────────────────────────────────────────────────────
// The origin is OSM way 345533998's area centroid, park (−41.2, 188.6) (the park centres a landmark on its hero's
// footprint centroid, parque/load.ts); the world is x east, z south (north −z). The nave runs 17.5° off east–west: its
// long south wall (OSM vertices 0 → 1) bears 107.5°. So the blueprint is written in the nave's own frame:
//   u  along the nave, toward the east gable (bearing 107.5°, ESE)
//   v  across it, toward the north side, the Domo and the garden (bearing 17.5°, NNE)

/** the nave's axis, off due east (rad): the world turns by it */
export const AXIS = (17.5 * Math.PI) / 180
const C = Math.cos(AXIS)
const S = Math.sin(AXIS)

/** the nave frame → the world: u along the nave (ESE), y up, v across it (NNE) */
export const N = (u: number, y: number, v: number): V3 => [C * u + S * v, y, S * u - C * v]
/** a plan point in the nave frame → the world's (x, z) */
export const P = (u: number, v: number): V2 => [C * u + S * v, S * u - C * v]
/** the world's (x, z) → the nave frame's (u, v) (the frame is its own inverse: a reflection) */
export const UV = (x: number, z: number): V2 => [C * x + S * z, S * x - C * z]
/** a block's yaw whose local x runs along u (its local z then runs south, −v) */
export const YAW_U = -AXIS
/** a hall's yaw whose length runs along u (its local x across it, +x toward +v) */
export const HALL_U = Math.PI / 2 - AXIS
/** a hall's yaw whose length runs along v (its local x toward −u) */
export const HALL_V = Math.PI - AXIS

/** the building's OSM footprint (way 345533998), metres from its centroid; x east, z south */
export const FOOTPRINT: [number, number][] = [
  [-124.2, -20.7], [23.0, 25.7], [18.7, 39.1], [74.2, 56.6], [78.7, 42.6], [88.0, 45.6], [82.2, 63.9], [102.8, 70.4],
  [120.1, 15.9], [13.3, -17.6], [12.8, -16.1], [-17.2, -25.4], [-20.0, -16.5], [-20.2, -29.2], [-80.4, -48.2],
  [-74.7, -66.3], [-98.8, -74.0], [-104.3, -56.9], [-110.9, -58.9], [-116.6, -41.0], [-123.1, -43.1], [-127.9, -28.1],
  [-122.4, -26.3],
]

/** the nave's ridge, metres (the Lewis chimney beside it reaches 43) */
export const HEIGHT = 18

/** the gardener's garden (park (0, 0)) from here: ~193 m to the NNE, straight across the north side and the Domo */
export const GARDEN_VIEW: [number, number] = [41.2, -188.6]

/** the stage's camera position and target per view: the south entrance and its globe (the user's
 *  entrance-globe-glass-box photo), the north plaza past the Domo and its tubes (domo-and-tubes-storm), from the
 *  garden, and a drone overhead with north up (to lay over site-plan.png) */
export const CAMERAS: StageViews = {
  close: { cam: N(-56, 1.7, -66), target: N(-16, 6, -24) },
  mid: { cam: N(-75, 2, 50), target: N(0, 8, 30) },
  far: { cam: [GARDEN_VIEW[0], 4, GARDEN_VIEW[1]], target: [0, 12, 0] },
  drone: { cam: [0, 470, 70], target: [0, 0, -2] },
}
