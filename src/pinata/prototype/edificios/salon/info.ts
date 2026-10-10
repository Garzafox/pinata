// PROTOTYPE — what's known about the Salón de la Fama del Béisbol Mexicano (Daniel López Salgado y Asociados, opened
// February 2019), on the Paseo Santa Lucía's south bank in the park's south-west tail by gate A8, for its variants: the
// anatomy (docs/reference/places/fundidora/salon-anatomy.md, the web photos images/salon/w01–w06 and the satellite), its
// frames, and the stage's views of it (../views.ts reads CAMERAS).
import type { V2, V3 } from '../kit/parts'
import type { StageViews } from '../types'

// ── the landmark's frame ───────────────────────────────────────────────────────────────────────────────────────────
// The origin is the OSM footprint's area centroid (way 339254027, park.json's ring: 7,774 m²), park (−1190.3, 948.0);
// the world is x east, z south (north −z), ground 0. The building is one long brick range that bends twice along the
// canal, so its parts are laid out in three frames sharing the origin, each along a run of its OSM edges: u along the
// run (east by north), v across it (v + is the south side, away from the canal).
//   W  bearing 76.5°: the round plaza, the west tower and its vault, the batting cages, the ribbed hall, the north wing;
//   M  bearing 68.5°: the two tall "Mitras" blocks at the bend;
//   E  bearing 59°:   the garden wing, the south bays, the portal, the east wing, the chimney, the sign wing, the tip.

/** where the park places it (park x, z; the footprint's area centroid) */
export const ORIGIN: V2 = [-1190.3, 948.0]
/** the park's OSM buildings it stands in for: the museum (way 339254027, tourism=museum) */
export const BUILDINGS: readonly number[] = [339254027]

const D = Math.PI / 180
/** the plan direction of a bearing (degrees from north, clockwise): (x, z) */
export const dirOf = (bearing: number): V2 => [Math.sin(bearing * D), -Math.cos(bearing * D)]
/** a park point (x, z) in the landmark's frame */
export const park = ([x, z]: V2): V2 => [x - ORIGIN[0], z - ORIGIN[1]]
/** the yaw that turns a box's or a hall's local +x onto the plan direction n (their local z then runs along (−n.z, n.x)) */
export const yawX = ([nx, nz]: V2) => Math.atan2(-nz, nx)
/** the yaw that turns a box's, a hall's or a sign's local +z onto the plan direction d (a sign faces its yaw's +z) */
export const yawZ = ([dx, dz]: V2) => Math.atan2(dx, dz)

/** a run's frame: u along it, v across it (v is u turned 90° clockwise in plan: the south side), from the origin */
export interface Frame {
  bearing: number
  u: V2
  v: V2
  /** a plan point u along and v across */
  at: (u: number, v: number) => V2
  /** the same at height y */
  at3: (u: number, y: number, v: number) => V3
  /** a box's yaw with its size's x along u (and z along v) */
  yaw: number
  /** a hall's yaw with its length along u (its section across, along v: the section's +x is −v, the canal side) */
  yawLong: number
  /** a hall's yaw with its length along v (its section across, along u: the section's +x is +u) */
  yawAcross: number
}
function frameOf(bearing: number): Frame {
  const u = dirOf(bearing)
  const v = dirOf(bearing + 90)
  const at = (a: number, b: number): V2 => [u[0] * a + v[0] * b, u[1] * a + v[1] * b]
  return {
    bearing, u, v, at,
    at3: (a, y, b) => {
      const [x, z] = at(a, b)
      return [x, y, z]
    },
    yaw: yawX(u),
    yawLong: yawZ(u),
    yawAcross: yawZ(v),
  }
}

/** the west run (OSM's straight north edge −44…−1 and south edge −35…3, bearing 76.5°) */
export const W = frameOf(76.5)
/** the bend (OSM's edges −1…41 north and 3…51 south, bearing ~68.5°) */
export const M = frameOf(68.5)
/** the east run (OSM's north edge 44…88 and south edge 44…93, bearing ~59°) and its round tip (centre E(93, 14.5), r 18) */
export const E = frameOf(59)

/** the OSM footprint (park.json's ring less ORIGIN), metres in the landmark's frame; x east, z south */
export const FOOTPRINT: [number, number][] = [
  [-108.1, 28.2], [-108.9, 23.0], [-108.3, 17.7], [-106.2, 12.9], [-102.9, 8.8], [-98.6, 5.6], [-93.6, 3.8], [-45.4, -0.8],
  [-3.8, -10.8], [36.2, -26.3], [72.9, -48.5], [77.2, -51.6], [82.2, -53.4], [87.6, -53.8], [93.4, -52.5], [98.5, -49.5],
  [102.5, -45.0], [104.9, -39.6], [105.6, -33.7], [104.4, -27.9], [101.5, -22.7], [97.1, -18.7], [53.4, 3.4], [7.9, 21.8],
  [-28.9, 30.8], [-37.5, 33.4], [-88.5, 41.9], [-93.6, 41.5], [-98.5, 39.7], [-102.7, 36.8], [-106.0, 32.8],
]

/** the tallest part: the chimney's top, metres (the tallest block, the Mitras, 24 m; park.json guessed 12) */
export const HEIGHT = 28

/** the gardener's garden (park (0, 0)) from here: 1,521 m to the north-east (bearing 51°). From home the museum is a
 *  far piece only: the chimney and the two Mitras blocks' high north walls over the trees of the park's tail, the
 *  canal side (north) and the east tip toward the garden */
export const GARDEN_VIEW: V2 = [-ORIGIN[0], -ORIGIN[1]]

/** the stage's camera position and target per view: at the portal from the forecourt by the promenade (east-north-east
 *  of it, looking west-south-west up the walk), as w01 takes it (its camera read off w01 against the satellite); across the canal from the north-north-west at the whole canal front, as the FAHHO aerial (w05)
 *  and the Commons canal photos (w02, w03); from the garden; and a drone straight down with north up over the whole
 *  site, to lay over the satellite */
export const CAMERAS: StageViews = {
  close: { cam: E.at3(104, 1.6, 36), target: E.at3(80, 6, 16) },
  mid: { cam: [-40, 60, -170], target: [0, 8, 0] },
  far: { cam: [GARDEN_VIEW[0], 4, GARDEN_VIEW[1]], target: [0, 10, 0] },
  drone: { cam: [10, 240, 1], target: [10, 0, 0] },
}
