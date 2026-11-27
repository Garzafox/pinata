// PROTOTYPE — what's known about the Casa Rosa (the steel company director's house, 1927–28, now an events venue) and the
// Archivo Histórico de Nuevo León (the Fundidora's old general offices, the state archive since 2009), the
// administration heritage row south-west of the park's main body, one landmark with their grounds, for its variants: the
// anatomy (docs/reference/places/fundidora/casaRosa-anatomy.md, the photos images/casaRosa/w01–w04 and the satellite),
// its frames, and the stage's views of it (../views.ts reads CAMERAS).
import type { V2, V3 } from '../kit/parts'
import type { StageViews } from '../types'

// ── the landmark's frame ───────────────────────────────────────────────────────────────────────────────────────────
// The origin is the two buildings' combined area centroid, park (−180.9, 593.8), 620 m south-south-west of the garden
// (no hero in park.json: the park places it by this point, like the Prieto pair); the world is x east, z south (north
// −z), ground 0. Each building has a frame of its own along its OSM edges: u along its long side (bearing ~103–107°,
// east by a little south), v across it (bearing ~193–197°, south by a little west), from its OSM area centroid. The
// park's road and paths are written in park coordinates and moved into the frame with `park()`.

/** where the park places it (park x, z; ../landmarks.ts `at`): the two OSM footprints' combined area centroid */
export const ORIGIN: V2 = [-180.89, 593.79]
/** the park's OSM buildings it stands in for: the Casa Rosa (way 431291259) and the Archivo (way 431291257) */
export const BUILDINGS: readonly number[] = [431291259, 431291257]

const D = Math.PI / 180
/** the plan direction of a bearing (degrees from north, clockwise): (x, z) */
export const dirOf = (bearing: number): V2 => [Math.sin(bearing * D), -Math.cos(bearing * D)]
/** a park point (x, z) in the landmark's frame */
export const park = ([x, z]: V2): V2 => [x - ORIGIN[0], z - ORIGIN[1]]
/** the yaw that turns a box's or a hall's local +x onto the plan direction n (their local z then runs along (−n.z, n.x)) */
export const yawX = ([nx, nz]: V2) => Math.atan2(-nz, nx)
/** the yaw that turns a box's, a hall's or a sign's local +z onto the plan direction d (a sign faces its yaw's +z) */
export const yawZ = ([dx, dz]: V2) => Math.atan2(dx, dz)

/** a building's own frame: u along its long side, v across it (v is u turned 90° clockwise) */
export interface Frame {
  /** its OSM area centroid, in the landmark's frame */
  centre: V2
  /** its long side's bearing (degrees) */
  bearing: number
  u: V2
  v: V2
  /** a plan point u along and v across from its centroid */
  at: (u: number, v: number) => V2
  /** the same at height y */
  at3: (u: number, y: number, v: number) => V3
  /** a box's yaw with its size's x along u (and z along v) */
  yaw: number
}
function frameOf(centrePark: V2, bearing: number): Frame {
  const centre = park(centrePark)
  const u = dirOf(bearing)
  const v = dirOf(bearing + 90)
  const at = (a: number, b: number): V2 => [centre[0] + u[0] * a + v[0] * b, centre[1] + u[1] * a + v[1] * b]
  return {
    centre, bearing, u, v, at,
    at3: (a, y, b) => {
      const [x, z] = at(a, b)
      return [x, y, z]
    },
    yaw: yawX(u),
  }
}

/** the Casa Rosa: OSM way 431291259 (building=yes), 579 m², its south side 22.4 m at bearing 103.4°, area centroid
 *  park (−233.98, 591.70). In its frame the main block is u −9.95…12.5, v −11.1…12.25, and the north-west wing juts
 *  4.8 m further west over v −11.1…0.4 */
export const CASA = frameOf([-233.98, 591.7], 103.4)
/** the Archivo Histórico: OSM way 431291257 (amenity=library), 45.5 × 22.1 m, its long sides at bearing 107.3°, area
 *  centroid park (−150.37, 595.00); in its frame u −22.75…22.75, v −11.07…11.07, its entrance on the north face (v −) */
export const ARCHIVO = frameOf([-150.37, 595.0], 107.3)

/** the OSM footprints (park.json's rings less ORIGIN), metres in the landmark's frame; x east, z south */
export const FOOTPRINTS: Record<'casa' | 'archivo', [number, number][]> = {
  casa: [[-64.81, -16.29], [-67.51, -5.09], [-62.81, -3.99], [-65.61, 7.51], [-43.81, 12.71], [-38.31, -9.99]],
  archivo: [[12.09, -16.09], [5.49, 5.01], [48.89, 18.51], [55.59, -2.59]],
}
export const FOOTPRINT: [number, number][][] = [FOOTPRINTS.casa, FOOTPRINTS.archivo]

/** the tallest part: the Archivo's clock gable over its entrance bay (w01, w02), metres */
export const HEIGHT = 11.1

/** the gardener's garden (park (0, 0)) from here: 620 m to the north-north-east, far beyond the near range (250 m), so
 *  from home it's only ever the far version, and low (9–11 m) behind the park's trees */
export const GARDEN_VIEW: V2 = [-ORIGIN[0], -ORIGIN[1]]

/** the stage's camera position and target per view: the Casa Rosa's south porch from the south-west, off the park's
 *  main walk; the Archivo's north front across its plaza from the north-west, as the historiadores.org photo (w02); from
 *  the garden; and a drone overhead with north up over both, to lay over the satellite */
export const CAMERAS: StageViews = {
  close: { cam: CASA.at3(-16, 1.7, 34), target: CASA.at3(0, 5, 6) },
  mid: { cam: ARCHIVO.at3(-22, 1.7, -42), target: ARCHIVO.at3(2, 5, -11) },
  far: { cam: [GARDEN_VIEW[0], 4, GARDEN_VIEW[1]], target: [0, 10, 0] },
  drone: { cam: [-6, 190, -3], target: [-6, 0, -4] },
}
