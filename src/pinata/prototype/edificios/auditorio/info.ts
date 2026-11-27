// PROTOTYPE — what's known about the Auditorio Banamex (1994, roofed 2007–10; 8,200 seats), for its variants: the anatomy
// (docs/reference/places/fundidora/auditorio-anatomy.md) and the user's photos (images/auditorio/u01–u10), its frame,
// and the stage's views of it (../views.ts reads CAMERAS).
import type { V2, V3 } from '../kit/parts'
import type { StageViews } from '../types'

// ── the auditorio's frame ─────────────────────────────────────────────────────────────────────────────────────────
// The origin is OSM way 175305228's area centroid, park (354.5, 408.5), 541 m south-east of the garden (the park centres
// a landmark on its hero's footprint centroid, parque/load.ts); the world is x east, z south (north −z). The building is
// a FAN: its curved rim is a circular arc (fitted to OSM's rim vertices to 0.6 m RMS) about CENTRE, and everything is
// laid out round that centre by bearing (degrees clockwise from north) and radius:
//   the rim         radius RIM, from bearing FACE_W to FACE_E (the fan's flat sides; the wings lie along them, outside)
//   the axis        bearing AXIS, their bisector: the stage at the centre (south), the entrance on the rim (north)

/** where the park places it (park x, z; ../landmarks.ts `at`): OSM way 175305228's area centroid, the frame's origin (it
 *  isn't a hero in park.json, so it's placed by this point, like the chimneys and Cintermex) */
export const ORIGIN: V2 = [354.5, 408.5]
/** the park's OSM buildings it stands in for: its own way (the park's plain prism of it) */
export const BUILDINGS: readonly number[] = [175305228]

/** the fan's centre (its rim's arc centre), metres from the centroid */
export const CENTRE: V2 = [7.5, 45.5]
/** the rim's radius (OSM, fitted) */
export const RIM = 96.3
/** the fan's flat sides' bearings: OSM's wing edges run exactly parallel to them, 23.5 m and 22.3 m out */
export const FACE_W = -62.2
export const FACE_E = 44.4
/** the fan's axis: the entrance canopy's middle (OSM) is within 0.4° of it */
export const AXIS = (FACE_W + FACE_E) / 2

const D = Math.PI / 180
/** the plan direction of a bearing (degrees from north, clockwise): (x, z) */
export const dirOf = (bearing: number): V2 => [Math.sin(bearing * D), -Math.cos(bearing * D)]
/** a plan point at a bearing and a radius from the fan's centre */
export const polar = (r: number, bearing: number): V2 => {
  const [dx, dz] = dirOf(bearing)
  return [CENTRE[0] + r * dx, CENTRE[1] + r * dz]
}
/** the same point at height y */
export const polar3 = (r: number, bearing: number, y: number): V3 => {
  const [x, z] = polar(r, bearing)
  return [x, y, z]
}
/** the yaw that turns a hall's, a vault's or a box's local +x onto the plan direction n (their local z then runs along
 *  (−n.z, n.x)) */
export const yawX = ([nx, nz]: V2) => Math.atan2(-nz, nx)
/** the yaw that turns a box's or a hall's local +z onto the plan direction d (a sign faces its yaw's +z) */
export const yawZ = ([dx, dz]: V2) => Math.atan2(dx, dz)
/** a vessel's lathe angle (three's (sin a, cos a) in (x, z)) for a bearing */
export const latheAngle = (bearing: number) => Math.PI - bearing * D

/** the building's OSM footprint (way 175305228), metres from its centroid; x east, z south */
export const FOOTPRINT: [number, number][] = [
  [-84.2, 23.9], [-24.9, 55.0], [41.3, 43.0], [90.3, -7.1], [84.5, -14.1], [69.6, -27.5], [55.3, -37.0], [36.5, -45.7],
  [19.7, -49.9], [10.6, -51.6], [9.7, -60.6], [-25.8, -54.4], [-23.2, -45.5], [-45.2, -35.7], [-64.8, -17.9],
  [-74.5, -5.8], [-83.1, 14.3],
]

/** the stage house's top, metres (the tallest part; heights.ts guessed 26 for the whole) */
export const HEIGHT = 27

/** the gardener's garden (park (0, 0)) from here: 541 m to the north-west, looking at the fan's west flank */
export const GARDEN_VIEW: [number, number] = [-354.5, -408.5]

const at = (r: number, bearing: number, y: number) => polar3(r, bearing, y)

/** the stage's camera position and target per view: on the approach, looking at the entrance straight on (the user's
 *  photos u03, u06); from the north-west lawn at the west fin and the L2 shell (u02, u05); from the garden; and a drone
 *  overhead with north up (to lay over the satellite crop, u01) */
export const CAMERAS: StageViews = {
  close: { cam: at(150, AXIS, 1.7), target: at(100, AXIS, 8) },
  mid: { cam: at(150, -58, 2.2), target: at(80, -40, 9) },
  far: { cam: [GARDEN_VIEW[0], 4, GARDEN_VIEW[1]], target: [0, 12, 0] },
  drone: { cam: [0, 440, -30], target: [0, 0, -40] },
}
