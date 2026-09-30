// PROTOTYPE — what's known about the Auditorio Carlos Prieto and the Escuela Adolfo Prieto (CONARTE, on the park's north
// edge by gate A4, Av. Madero), one landmark with the Explanada Carlos Prieto between them and the fountain garden east of
// the school, for its variants: the anatomy (docs/reference/places/fundidora/prieto-anatomy.md, the web photos
// images/prieto/w01–w06 and the satellite), its frames, and the stage's views of it (../views.ts reads CAMERAS).
import type { V2, V3 } from '../kit/parts'
import type { StageViews } from '../types'

// ── the landmark's frame ───────────────────────────────────────────────────────────────────────────────────────────
// The origin is the two buildings' combined area centroid, park (144.0, −46.8), 150 m east-north-east of the garden (the
// landmark has no hero in park.json: the park places it by this point, like the Auditorio Banamex and the chimneys);
// the world is x east, z south (north −z), ground 0. Each building has a frame of its own along its OSM edges: u along
// its long side (bearing ~85°, east by a little north), v across it (bearing ~175°, south by a little east), from its
// OSM area centroid. The park's paving, fence and paths (the Explanada, the gate's fence along Av. Madero) are written
// in park coordinates and moved into the frame with `park()`.

/** where the park places it (park x, z; ../landmarks.ts `at`): the two OSM footprints' combined area centroid */
export const ORIGIN: V2 = [144.0, -46.8]
/** the park's OSM buildings it stands in for: the auditorio (way 431291264) and the school (way 695977672) */
export const BUILDINGS: readonly number[] = [431291264, 695977672]

const D = Math.PI / 180
/** the plan direction of a bearing (degrees from north, clockwise): (x, z) */
export const dirOf = (bearing: number): V2 => [Math.sin(bearing * D), -Math.cos(bearing * D)]
/** a park point (x, z) in the landmark's frame */
export const park = ([x, z]: V2): V2 => [x - ORIGIN[0], z - ORIGIN[1]]
/** the yaw that turns a box's or a hall's local +x onto the plan direction n (their local z then runs along (−n.z, n.x)) */
export const yawX = ([nx, nz]: V2) => Math.atan2(-nz, nx)
/** the yaw that turns a box's, a hall's or a sign's local +z onto the plan direction d (a sign faces its yaw's +z) */
export const yawZ = ([dx, dz]: V2) => Math.atan2(dx, dz)

/** a building's own frame: u along its long side, v across it (u × v points down: v is u turned 90° clockwise) */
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
  /** a hall's yaw with its length along u (its width across, along v) */
  yawLong: number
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
    yawLong: yawZ(u),
  }
}

/** the Escuela Adolfo Prieto: OSM way 695977672 (building=school, 2 levels), 64.8 × 38.7 m, its long sides at bearing
 *  85.2°, area centroid park (123.35, −32.70); its entrance on the east face (u +) */
export const SCHOOL = frameOf([123.35, -32.7], 85.2)
/** the Auditorio Carlos Prieto: OSM way 431291264 (amenity=theatre), 51.1 × 18.0 m (the satellite: ~22 m across), its
 *  long sides at bearing 84.4°, area centroid park (200.48, −85.25); its entrance on the west end (u −), on the Explanada */
export const AUD = frameOf([200.48, -85.25], 84.4)

/** the OSM footprints (park.json's rings less ORIGIN), metres in the landmark's frame; x east, z south */
export const FOOTPRINTS: Record<'school' | 'aud', [number, number][]> = {
  school: [[-54.6, -2.5], [10.0, -7.9], [13.3, 30.7], [-51.3, 36.1]],
  aud: [[30.2, -44.9], [31.9, -27.0], [82.8, -32.0], [81.0, -49.9]],
}
export const FOOTPRINT: [number, number][][] = [FOOTPRINTS.school, FOOTPRINTS.aud]

/** the tallest part: the ridge of the school's courtyard roof, metres (heights.ts guessed 8 for the school, 14 for the
 *  auditorio) */
export const HEIGHT = 14.1

/** the gardener's garden (park (0, 0)) from here: 150 m to the west-south-west. The school is 128 m from the garden (its
 *  south-west corner 93 m), the auditorio 218 m: both inside the near range (250 m), so the near version is always on
 *  screen from home. From the garden you see the school's west end and its courtyard roof's west gable over the
 *  parapet, and the auditorio's hall roof just past the school's north-west corner */
export const GARDEN_VIEW: V2 = [-ORIGIN[0], -ORIGIN[1]]

/** the stage's camera position and target per view: at the school's entrance from the north-east, as the CONARTE and
 *  Commons photos take it (w01, w02); across the Explanada at the auditorio's west front, as the El Norte photo (w04);
 *  from the garden; and a drone overhead with north up over the whole site, to lay over the satellite */
export const CAMERAS: StageViews = {
  close: { cam: SCHOOL.at3(56, 1.7, -16), target: SCHOOL.at3(32, 5, 0) },
  mid: { cam: AUD.at3(-52, 3, 20), target: AUD.at3(-22, 6, 0) },
  far: { cam: [GARDEN_VIEW[0], 4, GARDEN_VIEW[1]], target: [0, 10, 0] },
  drone: { cam: [37, 250, -23], target: [37, 0, -24] },
}
