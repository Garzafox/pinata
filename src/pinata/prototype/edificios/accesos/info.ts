// PROTOTYPE — what's known about the park's gates (Accesos A1–A10: their canopies and gatehouses), for its variants: the
// anatomy (docs/reference/places/fundidora/accesos-anatomy.md, the web photos images/accesos/w01–w06 and the satellite
// crops), each gate's frame, and the stage's views of them (../views.ts reads CAMERAS).
import type { V2, V3 } from '../kit/parts'
import type { StageViews } from '../types'

// ── the landmark's frame ───────────────────────────────────────────────────────────────────────────────────────────
// Ten gates over 2 km of the park's edge, all one design (the anatomy): the landmark's frame is centred on the gate
// nearest the garden, A3 on Av. Madero (its OSM area centroid, park (−166.05, −78.05)); the world is x east, z south
// (north −z), ground 0. Each gate is its own group with its own frame along its OSM ring: u along its long side (the
// gate line, the canopy's arch), v across it (the way people walk through), from its ring's area centroid. Its booth
// stands at its +u end; `inward` says which way along v the park lies (+1: +v), so the gates swing open that way and the
// street front (its white fascia band, its totem) faces the other.
//
// PLACEMENT (for the lead): the park gives a landmark spread over `sites` one pad height at its frame's centre
// (parque/load.ts placeLandmarks), which can't hold over the 2 km and ~25 m of fall between A3 and A9. Each gate is
// written as a group in its own frame so it can go on a pad of its own (one site per gate, each with its own height),
// or be instanced from one gate's parts (A3's) at the other nine frames.

/** where the park places it (park x, z; ../landmarks.ts `at`): gate A3's OSM area centroid */
export const ORIGIN: V2 = [-166.05, -78.05]
/** the park's OSM buildings it stands in for: the ten gates' canopies (A3–A9 are building=roof, A1 and A10 building=yes) */
export const BUILDINGS: readonly number[] = [1121947593, 1121947592, 579371874, 579371871, 579371868, 579371866, 579371862, 579371857, 579371852, 1121948933]

const D = Math.PI / 180
/** the plan direction of a bearing (degrees from north, clockwise): (x, z) */
export const dirOf = (bearing: number): V2 => [Math.sin(bearing * D), -Math.cos(bearing * D)]
/** a park point (x, z) in the landmark's frame */
export const park = ([x, z]: V2): V2 => [x - ORIGIN[0], z - ORIGIN[1]]
/** the yaw that turns a box's, a hall's or a sign's local +z onto the plan direction d (a sign faces its yaw's +z) */
export const yawZ = ([dx, dz]: V2) => Math.atan2(dx, dz)

export type GateKey = 'A1' | 'A2' | 'A3' | 'A4' | 'A5' | 'A6' | 'A7' | 'A8' | 'A9' | 'A10'

/** a gate's own frame */
export interface GateFrame {
  key: GateKey
  /** its number on the park's signs */
  n: number
  /** the OSM way it stands in for */
  way: number
  /** what it's next to (the official map's name for it) */
  name: string
  /** the standard canopy, or A9's covered footbridge over the Canal Santa Lucía */
  type: 'canopy' | 'bridge'
  /** its OSM ring's area centroid, in the landmark's frame */
  centre: V2
  /** its long side's bearing (degrees) */
  bearing: number
  /** its OSM ring's length along u and width along v (m) */
  length: number
  width: number
  /** the park lies toward +v (1) or −v (−1) */
  inward: 1 | -1
  u: V2
  v: V2
  /** a plan point u along and v across from its centroid */
  at: (u: number, v: number) => V2
  /** the same at height y */
  at3: (u: number, y: number, v: number) => V3
  /** a box's yaw with its size's x along u (and z along v) */
  yaw: number
  /** the OSM ring (park.json, park x, z), in the landmark's frame */
  ring: V2[]
}

function frameOf(key: GateKey, way: number, name: string, type: GateFrame['type'], centrePark: V2, bearing: number, length: number, width: number, inward: 1 | -1, ringPark: V2[]): GateFrame {
  const centre = park(centrePark)
  const u = dirOf(bearing)
  const v = dirOf(bearing + 90)
  const at = (a: number, b: number): V2 => [centre[0] + u[0] * a + v[0] * b, centre[1] + u[1] * a + v[1] * b]
  return {
    key, n: Number(key.slice(1)), way, name, type, centre, bearing, length, width, inward, u, v, at,
    at3: (a, y, b) => {
      const [x, z] = at(a, b)
      return [x, y, z]
    },
    yaw: Math.atan2(-u[1], u[0]),
    ring: ringPark.map(park),
  }
}

/** the ten gates (park.json `buildings`: the ring, its area centroid, its long side's bearing and its extent along and
 *  across it; `inward` from the park's fence and the streets: Av. Madero north of A3–A5, Av. Fundidora west of A1, A2 and
 *  A10, Av. Constitución south of A7, the plaza and the street south of A8) */
export const GATES: Record<GateKey, GateFrame> = {
  A1: frameOf('A1', 1121947593, 'Cintermex', 'canopy', [-536.65, 477.3], 7.2, 21.6, 10.1, 1, [[-543, 487.4], [-533, 488.6], [-530.3, 467.2], [-540.3, 466]]),
  A2: frameOf('A2', 1121947592, 'Nave Lewis', 'canopy', [-502.22, 173.82], 7.1, 19.6, 5.9, 1, [[-506.3, 183.2], [-500.5, 183.9], [-498.1, 164.5], [-504, 163.8]]),
  A3: frameOf('A3', 579371874, 'Parque Fundidora', 'canopy', [-166.05, -78.05], 95.6, 21.4, 10.0, 1, [[-154.9, -82], [-155.9, -72], [-177.2, -74.1], [-176.2, -84.1]]),
  A4: frameOf('A4', 579371871, 'Escuela Adolfo Prieto', 'canopy', [161.07, -107.03], 86.1, 21.9, 9.7, 1, [[171.6, -112.6], [172.3, -102.9], [150.5, -101.5], [149.8, -111.1]]),
  A5: frameOf('A5', 579371868, 'Parque Acero', 'canopy', [451.47, -127.38], 86.8, 19.6, 9.2, 1, [[441.4, -131.4], [441.9, -122.3], [461.5, -123.3], [461, -132.5]]),
  A6: frameOf('A6', 579371866, 'Auditorio Citibanamex', 'canopy', [663.22, 69.9], 91.6, 17.6, 8.9, 1, [[672.1, 65.7], [671.9, 74.6], [654.3, 74.1], [654.6, 65.2]]),
  A7: frameOf('A7', 579371862, 'Horno 3', 'canopy', [229.4, 684.4], 84.1, 19.4, 7.2, -1, [[219.4, 681.8], [220.2, 689], [239.4, 687], [238.6, 679.8]]),
  A8: frameOf('A8', 579371857, 'Salón de la Fama Béisbol Mexicano', 'canopy', [-1102.45, 993.75], 113.8, 20.6, 8.5, -1, [[-1110.1, 985.7], [-1113.6, 993.5], [-1094.8, 1001.8], [-1091.3, 994]]),
  A9: frameOf('A9', 579371852, 'Santa Lucía', 'bridge', [-1341.08, 962.78], 159.2, 42.6, 9.0, -1, [[-1352.8, 944.4], [-1344.5, 941.5], [-1329.4, 980.7], [-1337.7, 984.2]]),
  A10: frameOf('A10', 1121948933, 'Torre Administrativa', 'canopy', [-617.88, 752.04], 158.6, 24.5, 9.5, -1, [[-626.7, 742.2], [-618.3, 739.1], [-608.9, 761.5], [-617.8, 764.9]]),
}
export const GATE_KEYS = Object.keys(GATES) as GateKey[]

/** the OSM footprints (park.json's rings less ORIGIN), metres in the landmark's frame; x east, z south */
export const FOOTPRINT: [number, number][][] = GATE_KEYS.map((k) => GATES[k].ring)

/** the tallest part: a booth's top (m) */
export const HEIGHT = 5.4

/** the gardener's garden (park (0, 0)) from here. The nearest gates are A3 (183 m west-north-west of home over the NW
 *  meadow) and A4 (193 m north-east, on the Explanada Carlos Prieto): inside the near range (250 m). A5 is 469 m
 *  off, A2 531 m, A6 667 m, A1 719 m, A7 722 m, A10 973 m, A8 1.48 km and A9 1.65 km: from home only A3's and A4's
 *  canopies are seen, low (≤ 5.4 m) and behind the meadow's trees */
export const GARDEN_VIEW: V2 = [-ORIGIN[0], -ORIGIN[1]]

/** the stage's camera position and target per view: at A3 from Av. Madero (the street front, its band and totem), at
 *  A4 from inside the park (its gates swung open), from the garden, and a drone straight down over A3 with north up,
 *  to lay over the satellite crop */
const A3 = GATES.A3
const A4 = GATES.A4
export const CAMERAS: StageViews = {
  close: { cam: A3.at3(-14, 1.7, -22), target: A3.at3(0, 3.5, 0) },
  mid: { cam: A4.at3(10, 2.2, 22), target: A4.at3(0, 3, 0) },
  far: { cam: [GARDEN_VIEW[0], 4, GARDEN_VIEW[1]], target: [0, 4, 0] },
  drone: { cam: [A3.centre[0] + 2, 70, A3.centre[1] - 0.5], target: [A3.centre[0] + 2, 0, A3.centre[1]] },
}
