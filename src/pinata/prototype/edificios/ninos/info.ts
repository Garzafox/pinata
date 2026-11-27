// PROTOTYPE — what's known about Niños CONARTE (CONARTE's children's library and arts centre, in the Nave de Ruedas: the
// Fundidora's old railway-wheel factory and bronze foundry, a protected brick-and-iron nave of ~1900) and the Muscera
// (Museo de Cera de Monterrey, opened 2014 in a two-storey stuccoed block beside it), one landmark between the Centro de
// las Artes (north) and the Papalote (west and south), for its variants: the anatomy
// (docs/reference/places/fundidora/ninos-anatomy.md, the photos images/ninos/ and the shared ones in images/artes/ and
// images/papalote/, the satellite), its frames, and the stage's views of it (../views.ts reads CAMERAS).
import type { V2, V3 } from '../kit/parts'
import type { StageViews } from '../types'

// ── the landmark's frame ───────────────────────────────────────────────────────────────────────────────────────────
// The origin is the two OSM footprints' combined area centroid, park (59.0, 476.0), 480 m south (bearing 173°) of the
// garden; the world is x east, z south (north −z), ground 0. Each building has a frame of its own along its OSM long
// sides (both at bearing ~108°, east-south-east, like the Papalote's and the Centro de las Artes' naves): u along it
// (east-south-east), v across it (south-south-west), from its OSM area centroid. Paving edges taken from the park's paths
// and the Papalote's plaza are written in park coordinates and moved into the frame with `park()`.

/** where the park places it (park x, z; ../landmarks.ts `at`): the two OSM footprints' combined area centroid */
export const ORIGIN: V2 = [59.0, 476.0]
/** the park's OSM buildings it stands in for: Niños CONARTE (way 431291250) and the Muscera (way 431291255) */
export const BUILDINGS: readonly number[] = [431291250, 431291255]

const D = Math.PI / 180
/** the plan direction of a bearing (degrees from north, clockwise): (x, z) */
export const dirOf = (bearing: number): V2 => [Math.sin(bearing * D), -Math.cos(bearing * D)]
/** a park point (x, z) in the landmark's frame */
export const park = ([x, z]: V2): V2 => [x - ORIGIN[0], z - ORIGIN[1]]
/** the yaw that turns a box's local +x onto the plan direction n (its local z then runs along (−n.z, n.x)) */
export const yawX = ([nx, nz]: V2) => Math.atan2(-nz, nx)
/** the yaw that turns a hall's or a sign's local +z onto the plan direction d (a sign faces its yaw's +z) */
export const yawZ = ([dx, dz]: V2) => Math.atan2(dx, dz)

/** a building's own frame: u along its long side, v across it (v is u turned 90° clockwise: south-south-west here) */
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
  /** a hall's yaw with its length along u (its section's x then runs along −v) */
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

/** Niños CONARTE, the Nave de Ruedas: OSM way 431291250, 60.3–62.4 × 15.6–16.7 m (taken as 61.4 × 16.0), its long sides
 *  at bearing 107.4° and 108.5° (taken as 108°), area centroid park (65.6, 468.5); its entrance (a yellow glazed box) on
 *  its west gable, on the Papalote's plaza */
export const NINOS = frameOf([65.6, 468.5], 108)
/** the Muscera: OSM way 431291255, 33.6–34.5 × 13.5–13.9 m (taken as 34.0 × 13.7), its long sides at 108.1° (taken as
 *  108°), area centroid park (45.0, 491.9); its entrance (a dark portal under the MUSCERA letters) at the south end of its
 *  west face, on the Papalote's walk */
export const MUSCERA = frameOf([45.0, 491.9], 108)

/** the OSM footprints (park.json's rings less ORIGIN), metres in the landmark's frame; x east, z south */
export const FOOTPRINTS: Record<'ninos' | 'muscera', V2[]> = {
  ninos: [[-20.8, -24.5], [-25.0, -9.5], [32.2, 9.6], [38.7, -5.8]],
  muscera: [[-28.3, 4.0], [-32.0, 17.0], [-0.2, 27.8], [4.5, 14.7]],
}
export const FOOTPRINT: V2[][] = [FOOTPRINTS.ninos, FOOTPRINTS.muscera]

/** the tallest part: Niños CONARTE's ridge, metres (park.json guessed 8 for both) */
export const HEIGHT = 10.7

/** the gardener's garden (park (0, 0)) from here: 480 m to the north-north-west. Past the near range (250 m), and from
 *  home it stands behind Nave Lewis (bearings 162–226° at 190–230 m, 17 m tall) and the Centro de las Artes II: Niños'
 *  ridge (10.7 m at 470 m) reaches 0.8° over a 4 m eye, Nave Lewis 3.6°, so it's hidden; the far version shows from the
 *  paths round the Centro de las Artes and the Papalote */
export const GARDEN_VIEW: V2 = [-ORIGIN[0], -ORIGIN[1]]

/** the stage's camera position and target per view: on the Papalote's plaza at Niños' west gable and its yellow
 *  entrance, looking east-south-east as the Commons photo (w01); from the north-west over the plaza, as the street view
 *  u05 (Niños' gable and north side, the Muscera's west face at the right); from the garden; and a drone straight down
 *  with north up over both, to lay over the satellite (fov 42: 123 × 197 m at 160 m) */
export const CAMERAS: StageViews = {
  close: { cam: [-45, 1.7, -24], target: NINOS.at3(-30, 5, -1) },
  mid: { cam: [-46, 6, -40], target: [-12, 4, 2] },
  far: { cam: [GARDEN_VIEW[0], 4, GARDEN_VIEW[1]], target: [0, 8, 0] },
  drone: { cam: [0, 160, 1], target: [0, 0, 0] },
}
