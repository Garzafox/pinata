// PROTOTYPE — what's known about the Centro de las Artes (CONARTE, Parque Fundidora), for its variants: the anatomy
// (docs/reference/places/fundidora/artes-anatomy.md), the user's photos and the web's (images/artes/u01–u14, w01–w04,
// satellite-esri-z19-north-up.jpg), its frame, and the stage's views of it (../views.ts reads CAMERAS). Two brick naves
// of the old Fundidora, 98 m apart on one axis:
//   Centro de las Artes I   the Nave Taller de Máquinas (1901): the Cineteca and the Fototeca Nuevo León (1998)
//   Centro de las Artes II  the Nave de Vaciados (1910): the Teatro and the galleries, its NW annex and SE annex
import type { V2, V3 } from '../kit/parts'
import type { StageViews } from '../types'

// ── the naves' frame ──────────────────────────────────────────────────────────────────────────────────────────────
// The origin is the midpoint of the two naves' OSM area centroids (way 345533997 at park (−7.24, 392.14), way 345533996
// at park (87.04, 419.87)), park (39.9, 406.0); the world is x east, z south (north −z). Both naves run 18° off
// east–west: OSM's long walls bear 108.0° (CdA I) and 108.2° (CdA II), so the blueprint is written in one frame:
//   u  along the naves, toward their east gables (bearing 108°, ESE)
//   v  across them, toward their north sides and the garden (bearing 18°, NNE)
// CdA I's centre is at (u, v) = (−49.12, −1.39), CdA II's at (49.12, 1.38): the same axis within 2.8 m.

/** where the park places it (park x, z; ../landmarks.ts `at`): the midpoint of the naves' centroids, the frame's origin
 *  (two buildings, no one hero footprint: placed by this point, like the chimneys and the Auditorio) */
export const ORIGIN: V2 = [39.9, 406.0]
/** the park's OSM buildings it stands in for: the two naves' prisms */
export const BUILDINGS: readonly number[] = [345533997, 345533996]

/** the naves' axis, off due east (rad): the world turns by it */
export const AXIS = (18 * Math.PI) / 180
const C = Math.cos(AXIS)
const S = Math.sin(AXIS)
/** the frame → the world: u along the naves (ESE), y up, v across them (NNE) */
export const N = (u: number, y: number, v: number): V3 => [C * u + S * v, y, S * u - C * v]
/** a plan point in the frame → the world's (x, z) */
export const P = (u: number, v: number): V2 => [C * u + S * v, S * u - C * v]
/** the world's (x, z) → the frame's (u, v) (the frame is its own inverse: a reflection) */
export const UV = (x: number, z: number): V2 => [C * x + S * z, S * x - C * z]
/** a block's yaw whose local x runs along v and local z along u (its size is [across v, up, along u]) */
export const YAW_BOX = Math.PI / 2 - AXIS
/** a hall's yaw whose length runs along u (its local x across it, +x toward +v, north) */
export const HALL_U = Math.PI / 2 - AXIS
/** a hall's yaw whose length runs along v (its local x toward −u, west) */
export const HALL_V = Math.PI - AXIS
/** the yaw a sign faces to look along the plan direction (du, dv) of the frame */
export const facing = (du: number, dv: number) => {
  const [x, z] = P(du, dv)
  return Math.atan2(x, z)
}

/** each nave in the frame: its centre (u, v) and OSM's size (length along u, width along v) */
export const NAVES = {
  /** Centro de las Artes I, OSM 345533997: 71.25 × 38.6 m */
  cda1: { u: -49.12, v: -1.39, length: 71.25, width: 38.6 },
  /** Centro de las Artes II, OSM 345533996: 70.35 × 36.55 m */
  cda2: { u: 49.12, v: 1.38, length: 70.35, width: 36.55 },
} as const

/** the naves' OSM footprints (park.json's rings less ORIGIN), metres from the origin; x east, z south */
export const FOOTPRINTS: Record<'cda1' | 'cda2', [number, number][]> = {
  cda1: [[-19.3, 15.5], [-87.0, -6.5], [-75.0, -43.2], [-7.2, -21.2]],
  cda2: [[74.8, 42.2], [86.3, 7.6], [19.5, -14.5], [8.0, 20.2]],
}
export const FOOTPRINT: [number, number][][] = [FOOTPRINTS.cda1, FOOTPRINTS.cda2]

/** the naves' ridge, metres (the lattice pylon by CdA II's NW annex reaches 25.2, the water tower 19.4) */
export const HEIGHT = 19.8

/** the gardener's garden (park (0, 0)) from here: 408 m to the NNW, across the north sides; Nave Lewis (17 m, 190–230 m
 *  from the garden on the same bearings) hides both naves from it */
export const GARDEN_VIEW: [number, number] = [-39.9, -406.0]

/** the stage's camera position and target per view: the Cineteca's entrance in CdA I's west gable, straight on (u04);
 *  from the south-west across the west plaza at the gable and the long south side (u03, u12, the conarte photo); from the
 *  garden; and a drone overhead with north up (to lay over satellite-esri-z19-north-up.jpg) */
export const CAMERAS: StageViews = {
  close: { cam: N(-126, 1.7, -1.4), target: N(-84.8, 8, -1.4) },
  mid: { cam: N(-112, 2.2, -46), target: N(-66, 9, -8) },
  far: { cam: [GARDEN_VIEW[0], 4, GARDEN_VIEW[1]], target: [0, 10, 0] },
  drone: { cam: [0, 330, 1], target: [0, 0, 0] },
}
