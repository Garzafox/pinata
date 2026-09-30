// PROTOTYPE — what's known about the Papalote Museo del Niño Monterrey (Iñaki Echeverría, opened 2015; 16 m underground
// under a green roof, LEED Platinum), for its variants: the anatomy (docs/reference/places/fundidora/papalote-anatomy.md)
// and its photos (images/papalote/), its frame, and the stage's views of it (../views.ts reads CAMERAS).
import type { V2 } from '../kit/parts'
import type { StageViews } from '../types'

// ── the frame ─────────────────────────────────────────────────────────────────────────────────────────────────────
// Papalote has no footprint of its own in OSM (node 3786619600, park (-20.9, 499.2), sits on its big skylight). Its two
// brick naves (OSM 431291252, the IMAX nave, and 431291254, the museum's logo nave) run at bearing 108.5° (their long
// sides, OSM), and the green roof, its skylights, the courts, the plazas and the Juegos para niños round lie round them.
// The origin is the middle of the whole (the roof's west foot to the east plaza, the IMAX nave to the Juegos round):
// park (-10, 490), 490 m south of the garden. The world is x east, z south (north −z), ground 0. The blueprint gives
// its plan in park coordinates (`park`, as the anatomy lists them) or in the IMAX nave's own frame (`uv`: u along the
// naves, east-south-east; v across them, south-south-west; origin the IMAX nave's centroid).

/** where the park places it (park x, z; ../landmarks.ts `at`): the middle of the complex, the frame's origin */
export const ORIGIN: V2 = [-10, 490]
/** the park's OSM buildings it stands in for: the IMAX nave (Megapantalla IMAX Papalote) and the museum's nave */
export const BUILDINGS: readonly number[] = [431291252, 431291254]
/** OSM's node for the museum (tourism=museum), park coordinates */
export const NODE: V2 = [-20.9, 499.2]

/** the naves' bearing (degrees clockwise from north): OSM's long sides, 108.5° (431291252) and 109.2° (431291254) */
export const AXIS = 108.5
const D2R = Math.PI / 180
/** along the naves (east-south-east) and across them (south-south-west), as plan directions (x, z) */
export const ALONG: V2 = [Math.sin(AXIS * D2R), -Math.cos(AXIS * D2R)]
export const ACROSS: V2 = [-ALONG[1], ALONG[0]]

/** a park point (x, z) in the building's frame */
export const park = (x: number, z: number): V2 => [x - ORIGIN[0], z - ORIGIN[1]]
/** the IMAX nave's area centroid (park), the `uv` frame's origin */
export const IMAX_C: V2 = [-13.3, 440.5]
/** a point u along the naves and v across them (south) from the IMAX nave's centroid, in the building's frame */
export const uv = (u: number, v: number): V2 => park(IMAX_C[0] + u * ALONG[0] + v * ACROSS[0], IMAX_C[1] + u * ALONG[1] + v * ACROSS[1])

/** the yaw that turns a hall's, a vault's or a box's local +x onto the plan direction n */
export const yawX = ([nx, nz]: V2) => Math.atan2(-nz, nx)
/** the yaw that turns a box's or a hall's local +z onto the plan direction d (a sign faces its yaw's +z) */
export const yawZ = ([dx, dz]: V2) => Math.atan2(dx, dz)

/** the naves' OSM footprints (park.json's rings minus ORIGIN); x east, z south */
export const FOOTPRINTS: Record<'imax' | 'museo', V2[]> = {
  imax: [[-26.8, -64.6], [-30.1, -51.5], [19.6, -34.3], [23.4, -47.8]],
  museo: [[-7.6, -24.9], [-11.3, -11.9], [20.5, -0.7], [25.7, -13.3]],
}

/** the tallest part: the IMAX nave's monitor ridge, metres */
export const HEIGHT = 12.9

/** the gardener's garden (park (0, 0)) from here: 490 m to the north (bearing 359°), looking at the IMAX nave's long
 *  north side over the trees; the roof (2 m) and its skylights are out of sight behind it */
export const GARDEN_VIEW: V2 = [10, -490]

/** the stage's camera position and target per view: on the east plaza by the logo gable, looking west between the naves
 *  at the ramp and the court (u06, u07); on the roof at the big skylight's north-west corner looking east-south-east, as
 *  w02 does (Horno 3 and the Cerro de la Silla beyond); from the garden; and a drone overhead with north up (to lay over
 *  the satellite) */
export const CAMERAS: StageViews = {
  close: { cam: [45, 1.7, -18], target: [0, 3, -26] },
  mid: { cam: [-40, 3.8, -1], target: [5, 2, 18] },
  far: { cam: [GARDEN_VIEW[0], 4, GARDEN_VIEW[1]], target: [0, 8, 0] },
  drone: { cam: [0, 250, 1], target: [0, 0, 0] },
}
