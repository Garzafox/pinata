// PROTOTYPE — what's known about the Horno Alto 1 naves east of Horno 3: the Nave Generadores (CONARTE's design house),
// the Nave Mitsubishi on its east end (the 1921–23 Nueva Planta Eléctrica), the Pabellón Sopladores (Horno Alto 1's
// blower house, 1900–01), the Explanadas Mitsubishi y Sopladores between them, the service yard north of them and the
// Auditorio Banamex's back-of-house row across it, for its variants: the anatomy
// (docs/reference/places/fundidora/naves-anatomy.md, the photos and the satellite in images/naves/), its frame, and the
// stage's views of it (../views.ts reads CAMERAS).
import type { V2, V3 } from '../kit/parts'
import type { StageViews } from '../types'

// ── the landmark's frame ───────────────────────────────────────────────────────────────────────────────────────────
// The origin is the ten OSM footprints' combined area centroid, park (382.85, 484.27), 617 m south-east of the garden
// (no hero in park.json: the park places it by this point, like the Prieto pair); the world is x east, z south (north
// −z), ground 0. Every building here is square to one grid: OSM's edges all run at bearing 84.2° (the naves' long
// sides, the Sopladores' gables, the back-of-house row), and the satellite agrees once it's moved 4.5 m west onto OSM.
// So the blueprint is written in one frame of its own, NAVE: u along bearing 84.2° (east by a little north), v across
// it (bearing 174.2°, south by a little east), from park (360, 500), between the naves. Park points (the service road,
// the auditorio's outline, the chimneys' yard) come in through `park()` and `uv()`.

/** where the park places it (park x, z; ../landmarks.ts `at`): the ten OSM footprints' combined area centroid */
export const ORIGIN: V2 = [382.85, 484.27]
/** the park's OSM buildings it stands in for: the Generadores and Mitsubishi (way 345534555, one ring), the Sopladores
 *  (345534554), and the Auditorio Banamex's back-of-house row with the small block by the Sopladores (532336757…764) */
export const BUILDINGS: readonly number[] = [345534555, 345534554, 532336757, 532336758, 532336759, 532336760, 532336761, 532336762, 532336763, 532336764]

const D = Math.PI / 180
/** the plan direction of a bearing (degrees from north, clockwise): (x, z) */
export const dirOf = (bearing: number): V2 => [Math.sin(bearing * D), -Math.cos(bearing * D)]
/** a park point (x, z) in the landmark's frame */
export const park = ([x, z]: V2): V2 => [x - ORIGIN[0], z - ORIGIN[1]]
/** the yaw that turns a box's local +x onto the plan direction n (its local z then runs along (−n.z, n.x)) */
export const yawX = ([nx, nz]: V2) => Math.atan2(-nz, nx)
/** the yaw that turns a hall's or a sign's local +z onto the plan direction d (a hall's length runs along it) */
export const yawZ = ([dx, dz]: V2) => Math.atan2(dx, dz)

/** the naves' grid: u along bearing 84.2°, v along 174.2° (u × v points down), from park (360, 500) */
export const BEARING = 84.2
const ANCHOR: V2 = [360, 500]
export const U = dirOf(BEARING)
export const V = dirOf(BEARING + 90)
const A = park(ANCHOR)
/** a plan point u along and v across, in the landmark's frame */
export const at = (u: number, v: number): V2 => [A[0] + U[0] * u + V[0] * v, A[1] + U[1] * u + V[1] * v]
/** the same at height y */
export const at3 = (u: number, y: number, v: number): V3 => {
  const [x, z] = at(u, v)
  return [x, y, z]
}
/** a landmark-frame point's (u, v) */
export const uvOf = ([x, z]: V2): V2 => {
  const dx = x - A[0]
  const dz = z - A[1]
  return [dx * U[0] + dz * U[1], dx * V[0] + dz * V[1]]
}
/** a park point's (u, v) */
export const uv = (p: V2): V2 => uvOf(park(p))
/** a box's yaw with its size's x along u (and z along v) */
export const YAW_BOX = yawX(U)
/** a hall's yaw with its length along u (the naves: the Generadores, its aisles), and along v (the Mitsubishi, the
 *  Sopladores: their ridges run north–south) */
export const YAW_ALONG_U = yawZ(U)
export const YAW_ALONG_V = yawZ(V)

/** the OSM footprints (park.json's rings less ORIGIN), metres in the landmark's frame; x east, z south */
const ring = (pts: V2[]): V2[] => pts.map(park)
export const FOOTPRINTS: Record<string, V2[]> = {
  generadores: ring([[345.8, 528.1], [305.5, 532.2], [306.5, 542.1], [262.6, 546.5], [258.9, 510.6], [304.3, 506.1], [304.8, 511.4], [343.7, 507.5]]),
  sopladores: ring([[439.6, 537.3], [424.5, 538.8], [420.4, 498.8], [435.5, 496.9]]),
  b757: ring([[282.3, 483.2], [281.2, 463.6], [317.3, 460.7], [318.1, 471.1], [308.7, 472.5], [309.8, 480.8]]),
  b758: ring([[329.6, 463.5], [332.4, 482.1], [343.4, 480.5], [343.2, 476.2], [354.5, 474.3], [352.3, 459.4]]),
  b759: ring([[354.5, 474.3], [363.6, 467.1], [365.8, 470.1], [376.6, 460.4], [379, 462.6], [382.2, 459.1], [381, 454.2], [352.3, 459.4]]),
  b760: ring([[382.2, 459.1], [396.8, 476.8], [407, 467.7], [410.5, 470.9], [425.8, 457.7], [407.4, 439.7], [395.8, 451.5]]),
  b761: ring([[429.3, 438.7], [430.7, 455.1], [438.8, 454.5], [439, 458.8], [468.1, 456.1], [465.4, 434.4]]),
  b762: ring([[471.9, 442.8], [474.3, 463.4], [497.7, 460.4], [494.5, 439.8]]),
  b763: ring([[507.7, 432.6], [511.5, 458.6], [544.8, 454.8], [543.5, 444.6], [537.6, 444.9], [535.7, 434.2], [544, 433.4], [543, 427.8]]),
  b764: ring([[434.6, 482], [436, 491.3], [465.4, 488.6], [464, 478.9]]),
}
export const FOOTPRINT: V2[][] = Object.values(FOOTPRINTS)

/** the tallest part: the Sopladores' ridge, metres (park.json extruded the naves 12 m and 8 m) */
export const HEIGHT = 18.5

/** the gardener's garden (park (0, 0)) from here: 617 m to the north-west (bearing 322°). The nearest part, the
 *  Generadores' west gable, is 579 m off, the Sopladores 650 m: the far version only, from home. Their tops (13–18.5 m)
 *  stand 1.2–1.7° over the eye, under the park's 10–15 m tree line (3–4°): from the garden they're hidden, like the
 *  chimneys' Horno Alto 1 yard behind them, and Horno 3 (573 m, 164°) is the landmark you see past them */
export const GARDEN_VIEW: V2 = [-ORIGIN[0], -ORIGIN[1]]

/** the stage's camera position and target per view: on the Explanada at the Mitsubishi's east side and its stepped
 *  south gable (images/naves/m01–m03); from the east over the Sopladores' long side with its ducts and across the
 *  Explanada (s02); from the garden; and a drone overhead with north up over the whole plan, to lay over the satellite */
export const CAMERAS: StageViews = {
  close: { cam: at3(22, 1.7, 46), target: at3(-24, 8, 14) },
  mid: { cam: at3(150, 16, 64), target: at3(30, 6, 22) },
  far: { cam: [GARDEN_VIEW[0], 4, GARDEN_VIEW[1]], target: [0, 10, 0] },
  drone: { cam: [19, 280, 4.5], target: [19, 0, 3.5] },
}
