// PROTOTYPE — Cintermex's interior: its levels and its plan (docs/reference/places/fundidora/cintermex-interior.md), in
// the exterior's frame (../info.ts: u along the halls toward the park, v across them toward the north; metres from OSM
// way 30987005's centroid; ground y = 0). Wall lines are their centre lines, T thick. The plan follows the 2019 brochure:
// the halls A1 49.40, A2 48.17, B 32, C 37, D 37, E 36, F 37 m wide and 83 m deep along the Arcada's north side (laid at
// 98.2 % so the seven fit the shell's 273 m), the Arcada itself from its glass west end to the park's east entrance,
// halls H 44.10 and G 44.69 × 68.39 m behind the Arcada's south aisle, and the convention centre: the portal's lobby
// (Vestíbulo 2), the gallery (Vestíbulo 1), salas MTY 400 and VIP and salones 101–108 on its ground floor, and on its
// second level (2N, the west face's upper balcony's level) the Magno Salón, the Gran Salón (201–206), salones México,
// E.U.A. and Canadá round the Vestíbulo 3 foyer.
import type { V2 } from '../../kit/parts'

// ── the levels ───────────────────────────────────────────────────────────────────────────────────────────────────

/** the convention centre's floor: the terrace's level, where the portal's doors open */
export const FLOOR_CONV = 1.0
/** the Arcada's and the halls' floor (12 cm of polished stone and screed over the lawn) */
export const FLOOR = 0.12
/** the ceilings' undersides (each slab is CEIL_T thick over it) */
export const CEIL_T = 0.3
export const CEIL_LOBBY = 13.3
export const CEIL_GALLERY = 6.7
/** Salas A1 + A2: 12 m clear; B–F: 9 m; G and H: 10 m (the brochure); the south aisle to G/H */
export const CEIL_SALAS = 12.0
export const CEIL_BF = 9.0
export const CEIL_GH = 10.0
export const CEIL_AISLE = 9.4
/** the convention centre's ground-floor rooms: salones 101–108 (3.8 m clear), MTY 400 and VIP (3.31 m) */
export const CEIL_100 = FLOOR_CONV + 3.8
export const CEIL_MTY = FLOOR_CONV + 3.3
/** the second level (2N): its floor's top, its slab, the salons' ceiling (the Magno Salón's 8 m clear) */
export const PISO2 = 10.0
export const PISO2_T = 0.4
export const CEIL_2N = 17.8
/** the Arcada: its walls rise to the vault's spring; the vault (drawn, not walked) is a half round over its width */
export const SPRING = 16
/** the balconies' and the bridge's floor */
export const BALCONY = 6.0

// ── the plan (u, v) ──────────────────────────────────────────────────────────────────────────────────────────────

/** wall thickness */
export const T = 0.3
/** the line of the interior's east walls (the halls', the Arcada's east end, G's), 0.35 m or more inside the shell */
export const EAST = 148.4
/** the lobby */
export const LOBBY = { u0: -79.3, u1: -44, v0: -134.3, v1: -106.5 }
/** the facet's inner line: its west end on the lobby's west wall, its south end on the south wall (u + v = −196.81) */
export const FV = -196.81
export const FA: V2 = [LOBBY.u0, FV - LOBBY.u0]
export const FB: V2 = [FV - LOBBY.v0, LOBBY.v0]
export const FL = Math.hypot(FB[0] - FA[0], FB[1] - FA[1])
/** along the facet (west end → south end), and into the lobby */
export const FD: V2 = [(FB[0] - FA[0]) / FL, (FB[1] - FA[1]) / FL]
export const FI: V2 = [-FD[1], FD[0]]
/** a point d along the facet from its west end, n into the lobby */
export const facetAt = (d: number, n: number): V2 => [FA[0] + FD[0] * d + FI[0] * n, FA[1] + FD[1] * d + FI[1] * n]
/** the doorway in the facet: 14 m of doors in its middle (the exterior's `doors-south`) */
export const DOOR = { d0: FL / 2 - 7, d1: FL / 2 + 7, top: FLOOR_CONV + 2.4 }
/** the gallery (Vestíbulo 1): its walls' centre lines, its floor's north end (the flight's head) */
export const GAL = { w: -74.65, e: -59.85, v0: LOBBY.v1, head: -24.0 }
/** the Arcada: its walls' centre lines (south; north, inside the barrel's flank under the halls' roof; the glass west
 *  end; the east end at the park entrance) */
export const ARC = { s: -22.8, n: -4.7, w: -75.45, e: EAST }
/** Sala A1's south wall west of the Arcada (on the west court) */
export const A_SOUTH_W = -4.0
/** the halls' north wall */
export const HALLS_N = 83.8

/** the exhibition halls along the Arcada's north side: their walls' u (west → east), their names, their entrance from
 *  the Arcada (a u span), their ceiling, and what's on */
export interface Hall { key: 'A' | 'B' | 'C' | 'D' | 'E' | 'F'; name: string; u0: number; u1: number; doors: [number, number][]; ceil: number; use: string }
export const HALLS: Hall[] = [
  { key: 'A', name: 'Salas A1 + A2', u0: -124.95, u1: -27.25, doors: [[-71, -65], [-40.8, -35]], ceil: CEIL_SALAS, use: 'Expo Jardín Piñata' },
  { key: 'B', name: 'Sala B', u0: -27.25, u1: 4.17, doors: [[-14.5, -8.5]], ceil: CEIL_BF, use: 'Torneo de cartas' },
  { key: 'C', name: 'Sala C', u0: 4.17, u1: 40.5, doors: [[19.3, 25.3]], ceil: CEIL_BF, use: 'Montaje: la expo de mañana' },
  { key: 'D', name: 'Sala D', u0: 40.5, u1: 76.83, doors: [[55.7, 61.7]], ceil: CEIL_BF, use: 'Concierto' },
  { key: 'E', name: 'Sala E', u0: 76.83, u1: 112.18, doors: [[91.5, 97.5]], ceil: CEIL_BF, use: 'Piñatas gigantes' },
  { key: 'F', name: 'Sala F', u0: 112.18, u1: EAST, doors: [[127.3, 133.3]], ceil: CEIL_BF, use: 'Cancha de voleibol' },
]
/** Salas A1 + A2: their walls' centre lines */
export const SALAS = { w: HALLS[0]!.u0, e: HALLS[0]!.u1, s: A_SOUTH_W, n: HALLS_N }
/** the entrances from the Arcada into Salas A1 and A2 (u spans) */
export const ENTRADA_A1: [number, number] = [-71, -65]
export const ENTRADA_A2: [number, number] = [-40.8, -35]
export const ENTRADA_TOP = FLOOR + 4.9

/** the Arcada's south aisle (to halls G and H), its openings off the Arcada, and halls H and G behind it */
export const AISLE = { u0: 36.8, u1: EAST, s: -29.35, n: ARC.s, open: [[84, 94], [123, 133]] as [number, number][] }
export const GH = { s: -97.4, n: AISLE.s, H: [69.6, 109] as [number, number], G: [109, EAST] as [number, number], doorH: [86, 92] as [number, number], doorG: [125, 131] as [number, number] }

/** the park entrance at the Arcada's east end: a vestibule inside the dark granite block (u 148.7 … 163, v −26 … −3.8),
 *  its floor at the podium's 3 m (the park's stair comes up to it), a broad flight down to the Arcada through a doorway
 *  in its east end, its doors in the block's east face */
export const ESTE = { u1: 162.5, s: -25.5, n: -4.3, door: [-17.25, -10.25] as [number, number], floor: 3.0, foot: 149.4, head: 154.4, ceil: 14.0, podium: 162.7 }

/** the red lattice columns along the Arcada's walls, in pairs across it (u), clear of the doorways either side */
const CLEAR_N = [...HALLS.flatMap((h) => h.doors)]
const CLEAR_S: [number, number][] = [[GAL.w, GAL.e], ...AISLE.open]
const clearOf = (u: number, spans: [number, number][]) => spans.every(([a, b]) => u < a - 0.8 || u > b + 0.8)
export const COLUMNS = [-58, -50, -42, -34, ...Array.from({ length: 11 }, (_, k) => -18 + 16 * k)].filter((u) => u < EAST - 3 && clearOf(u, CLEAR_N) && clearOf(u, CLEAR_S))
export const COL_S = ARC.s + T / 2 + 0.35
export const COL_N = ARC.n - T / 2 - 0.35
/** the balconies (both sides, u −59.5 to the east end) and the bridge between them */
export const BAL = { u0: -59.5, u1: EAST - T / 2 + 0.1, s: [ARC.s + 0.05, ARC.s + 3.15] as [number, number], n: [ARC.n - 3.15, ARC.n - 0.05] as [number, number] }
export const BRIDGE: [number, number] = [-46.5, -43.5]

// ── the convention centre ────────────────────────────────────────────────────────────────────────────────────────

/** the convention block's interior east line (0.45 m inside its east face) */
export const CONV_E = 35.9
/** salas MTY 400 and VIP (planta baja, 54 m² each): off the lobby's east wall */
export const MTY = { u0: LOBBY.u1, u1: -36, u2: -28, v0: LOBBY.v0, v1: -127, door: [-131.2, -129.6] as [number, number] }
/** salones 101–108: a row of rooms off the gallery's east side, 8 m deep, 8.6 m each along it */
export const S100 = { u0: GAL.e, u1: -51.7, v0: -100, step: 8.6, n: 8 }
export const s100Door = (i: number): [number, number] => {
  const c = S100.v0 + S100.step * (i + 0.5)
  return [c - 0.9, c + 0.9]
}
/** the stair from the lobby up to the second level, along the lobby's north wall */
export const STAIR2 = { u0: -57, u1: LOBBY.u1, v: -108.6, w: 3 }
/** the second level's rooms */
export const N2 = {
  /** the band of salons along the Arcada: Gran Salón (201–206), México, E.U.A., Canadá (their walls' u), its two sides */
  band: { u: [-59.85, -31.5, -6, 17, CONV_E], s: -60, n: -23.45 },
  /** the Magno Salón (301–309) */
  magno: { u0: -31, u1: CONV_E, v0: -134.15, v1: -73.5 },
  /** the foyer (Vestíbulo 3): west of the Magno Salón and between it and the band */
  foyer: { u0: LOBBY.u1, u1: CONV_E },
  /** the band's doors off the foyer, the Magno Salón's doors */
  bandDoors: [[-40, -37.6], [-20, -17.6], [1.5, 3.9], [25, 27.4]] as [number, number][],
  magnoDoorsN: [[-2, 1], [15, 18]] as [number, number][],
  magnoDoorW: [-106, -103] as [number, number],
}

// ── the expo's layout ────────────────────────────────────────────────────────────────────────────────────────────

/** the booth islands: rows of two booth rows back to back (6 m deep in v), blocks of four 3 m booths (12 m in u) */
export const ISLAND = { v0: 12, step: 10, rows: 7, u0: -121.3, ustep: 15.7, blocks: 6, depth: 6, width: 12 }
/** the central feature stand (a round dais) */
export const FEATURE = { u: -76, v: 38, r: 6 }
/** the forum stage (a deck), its backdrop, its seats (rows of benches facing north to it) */
export const STAGE = { u0: -47, u1: -31, v0: 74, v1: 80.5, y: 0.9 }
export const SEATS = { rows: 10, v0: 58, step: 1.3, blocks: [[-46, -39.8], [-38.2, -32]] as [number, number][] }
/** the raffle (its wheel) and the quiz booths, in the foyer by the entrances */
export const RIFA = { u: -55, v: 4.5 }
export const TRIVIA = { u: -92, v: 4.5 }
/** the café kiosk in the Arcada, the card battle tables */
export const CAFE = { u0: -41, u1: -33, v0: -17, v1: -12.5 }
export const CARTAS = { u: [-61, -56] as number[], v: [-15.5, -10.5] as number[] }
/** the information kiosk in the gallery, the registration desk in the lobby (facing north; its backdrop south of it) */
export const INFO = { u: (GAL.w + GAL.e) / 2, v: -62 }
export const REGISTRO = { u0: -60, u1: -47.5, v: -128.4 }
/** the restaurant La Arcada 1200 on the Arcada's south side, the first-aid post before Sala C, the shop and the ATM */
export const RESTAURANTE = { u0: 44, u1: 62 }
export const AUXILIO = { u: 29.5, v: -8 }
export const TIENDA = { u0: 1, u1: 7 }

/** a booth: its stall's middle (u, v at its front edge), which way its front faces (v: −1 south, +1 north), its island */
export interface Booth { k: number; j: number; i: number; u: number; v: number; face: 1 | -1; id: string }

const FEATURE_ZONE = { u: [-86, -66], v: [28, 48] }
const STAGE_ZONE = { u: [-52, -27.4], v: [44, 84] }
const over = (a: [number, number], b: number[]) => a[1] > b[0]! && a[0] < b[1]!

/** the islands that stand (none over the feature stand's ring or the stage and its seats) */
export const ISLANDS: { k: number; j: number; u0: number; v0: number }[] = []
for (let k = 0; k < ISLAND.rows; k++)
  for (let j = 0; j < ISLAND.blocks; j++) {
    const u0 = ISLAND.u0 + j * ISLAND.ustep
    const v0 = ISLAND.v0 + k * ISLAND.step
    const us: [number, number] = [u0, u0 + ISLAND.width]
    const vs: [number, number] = [v0, v0 + ISLAND.depth]
    if (over(us, FEATURE_ZONE.u) && over(vs, FEATURE_ZONE.v)) continue
    if (over(us, STAGE_ZONE.u) && over(vs, STAGE_ZONE.v)) continue
    ISLANDS.push({ k, j, u0, v0 })
  }

/** every booth: four along each side of an island */
export const BOOTHS: Booth[] = ISLANDS.flatMap(({ k, j, u0, v0 }) =>
  [-1, 1].flatMap((face) =>
    [0, 1, 2, 3].map((i): Booth => ({ k, j, i, u: u0 + 1.5 + 3 * i, v: face < 0 ? v0 : v0 + ISLAND.depth, face: face as 1 | -1, id: `${k}-${j}-${face < 0 ? 's' : 'n'}${i}` })),
  ),
)

/** the booths the vendor spots are at (row 0, facing the foyer), by what they sell */
export const VENDOR_BOOTHS = { semillas: '0-1-s1', herramientas: '0-2-s2', pinateria: '0-4-s1', cartas: '0-5-s2' } as const

// ── the other halls' layouts (what's on) ─────────────────────────────────────────────────────────────────────────

const hall = (k: Hall['key']) => HALLS.find((h) => h.key === k)!
/** Sala B: the card tournament's tables (a grid), the judges' desk by the door */
export const TORNEO = { cols: [-21.5, -14.5, -7.5, -0.5], rows: Array.from({ length: 8 }, (_, k) => 12 + k * 7.5) }
/** Sala C: crates, forklifts and half-built booths */
export const MONTAJE = { u0: hall('C').u0, u1: hall('C').u1 }
/** Sala D: the concert stage at the north end, the bar by the door */
export const CONCIERTO = { stage: [46, 71.3, 66, 80.5] as [number, number, number, number], y: 1.6, bar: [63, 3, 72, 4.2] as [number, number, number, number] }
/** Sala E: the giant piñatas' plinths (centres) */
export const GIGANTES = [[86, 22], [103, 22], [86, 44], [103, 44], [86, 66], [103, 66]] as V2[]
/** Sala F: two volleyball courts (centres, 9 × 18 m along v), the bleachers along the east wall */
export const CANCHA = { courts: [[125.5, 26], [125.5, 58]] as V2[], bleachers: { u0: 139.5, u1: 146.5 } }
/** Sala H: the bazaar's rows of stalls (their v), Sala G: the graduation's seats and stage */
export const BAZAR = { rows: [-44, -54, -64, -74, -84], u0: 74, u1: 104.5 }
export const GRADUACION = { stage: [114, -95.2, 144, -88] as [number, number, number, number], y: 1.0, rows: Array.from({ length: 10 }, (_, k) => -84 + k * 2.4), blocks: [[112.5, 127], [130, 145]] as [number, number][] }
