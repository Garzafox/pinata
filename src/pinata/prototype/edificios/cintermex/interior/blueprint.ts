// PROTOTYPE — Cintermex's interior, as the kit's parts (docs/reference/places/fundidora/cintermex-interior.md): the way in
// through the red portal's doors on the convention centre's glazed south-west facet, the Vestíbulo 2 lobby behind it
// (double height, the registration desk), the Vestíbulo 1 gallery north to the Arcada, a broad flight down into the
// Arcada (the central atrium: red lattice columns, balconies at 6 m both sides joined by the red bridge, a stair up,
// the café and the card tables), and through Entrada Sala A1 and A2 into Salas A1 + A2 (their partition open): an expo
// in full swing, islands of 3 × 3 m shell booths, the central feature stand, the forum stage and its seats, the raffle
// and the quiz by the entrances. Plain data (no three.js): the walker's colliders (../../walk/colliders.ts) come from
// these parts, and SPEC checks them with the kit's checkBlueprint.
//
// FRAME: the exterior's (../info.ts): u along the halls toward the park, v across them toward the north (north −z,
// east +x in the world), metres from OSM way 30987005's centroid; ground y = 0. Every wall is set inside the exterior's
// blocks (../blueprint.ts) by 0.3 m or more: the lobby and gallery inside `convention-w` and `convention` (west wall
// u −79.3 inside the face at −80 and the yellow grille at −79.9; south wall v −134.3 inside −134.8; the facet 0.7 m in
// from the exterior's facet line; the lobby's north wall at v −106.5 clears the dark glass stair drum), the Arcada inside
// the barrel (v −22.8 … −4.0 against −23.3 … −4.2, its glass west end 0.35 m inside the gable, its vault 0.45 m under
// the barrel's crown), Salas A1 + A2 inside `halls` (u −124.95 … −27.25, v −4.0 … 83.8 against −125.5 … 149 and
// −4.5 … 89.6). Floors at the real levels: the convention centre's at the terrace's 1.0 m (the portal's doors open on
// it), the Arcada's and the halls' at grade (0.12, on the stage's lawn).
import { type BlueprintSpec, checkBlueprint as checkKit } from '../../kit/check'
import type { Beam, Box, Deck, Group, Part, Role, Stair, Truss, V2, V3, Vessel, Wall } from '../../kit/parts'
import { joinRails, joinWalkways, openRails } from '../../kit/passes'
import { N, P, YAW_U } from '../info'

export type InteriorGroup = 'I1' | 'I2' | 'I3' | 'I4' | 'I5' | 'I6'
export const GROUPS: Record<InteriorGroup, string> = {
  I1: 'Vestíbulo 2: the portal lobby behind the glazed facet, its doors, the registration desk, the palms',
  I2: 'Vestíbulo 1: the gallery north to the Arcada, the information kiosk, posters and benches, the flight down',
  I3: 'the Arcada: its walls, the glass west end, the partition, the red columns, the balconies, the bridge and stair, the café, the card tables',
  I4: 'Salas A1 + A2: their walls, the entrances from the Arcada, the ceiling',
  I5: 'the booths: islands of 3 × 3 m shell booths, back walls, side walls and counters',
  I6: 'the feature stand, the forum stage and its seats, the raffle and the quiz',
}

// ── the levels ───────────────────────────────────────────────────────────────────────────────────────────────────

/** the convention centre's floor: the terrace's level, where the portal's doors open */
export const FLOOR_CONV = 1.0
/** the Arcada's and the halls' floor (12 cm of polished stone and screed over the lawn) */
export const FLOOR = 0.12
/** the ceilings' undersides (each slab is CEIL_T thick over it) */
export const CEIL_T = 0.3
export const CEIL_LOBBY = 13.3
export const CEIL_GALLERY = 6.7
export const CEIL_SALAS = 12.0
/** the Arcada: its walls rise to the vault's spring; the vault (drawn, not walked) is a half round over its width */
export const SPRING = 16
/** the balconies' and the bridge's floor */
export const BALCONY = 6.0

// ── the plan (u, v) ──────────────────────────────────────────────────────────────────────────────────────────────

/** wall thickness */
const T = 0.3
/** the lobby */
export const LOBBY = { u0: -79.3, u1: -44, v0: -134.3, v1: -106.5 }
/** the facet's inner line: its west end on the lobby's west wall, its south end on the south wall (u + v = −196.81) */
const FV = -196.81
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
/** the Arcada: its walls' centre lines (south, north = the halls' south wall, the glass west end, the partition east) */
export const ARC = { s: -22.8, n: -4.0, w: -75.45, e: -27.25 }
/** Salas A1 + A2: their walls' centre lines */
export const SALAS = { w: -124.95, e: ARC.e, s: ARC.n, n: 83.8 }
/** the entrances from the Arcada into the halls (u spans) */
export const ENTRADA_A1: [number, number] = [-71, -65]
export const ENTRADA_A2: [number, number] = [-40.8, -35]
const ENTRADA_TOP = FLOOR + 4.9
/** the red lattice columns along the Arcada's walls, in pairs across it (u), and their lines (v) */
export const COLUMNS = [-58, -50, -42, -34]
export const COL_S = ARC.s + T / 2 + 0.35
export const COL_N = ARC.n - T / 2 - 0.35
/** the balconies (both sides, u −59.5 to the partition) and the bridge between them */
export const BAL = { u0: -59.5, s: [ARC.s + 0.05, ARC.s + 3.15] as [number, number], n: [ARC.n - 3.15, ARC.n - 0.05] as [number, number] }
export const BRIDGE: [number, number] = [-46.5, -43.5]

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
/** the information kiosk in the gallery, the registration desk in the lobby */
export const INFO = { u: (GAL.w + GAL.e) / 2, v: -62 }
export const REGISTRO = { u0: -60, u1: -46.5, v: -111.5 }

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

// ── builders in the frame ────────────────────────────────────────────────────────────────────────────────────────

type R4 = [number, number, number, number]
const box = (id: string, group: Group, role: Role, [u0, v0, u1, v1]: R4, y0: number, h: number): Box => ({
  kind: 'box', id, group, role, at: N((u0 + u1) / 2, y0, (v0 + v1) / 2), size: [Math.abs(u1 - u0), h, Math.abs(v1 - v0)], yaw: YAW_U,
})
const wall = (id: string, group: Group, role: Role, [u0, v0]: V2, [u1, v1]: V2, height: number, thick = T): Wall => ({
  kind: 'wall', id, group, role, from: P(u0, v0), to: P(u1, v1), height, thick, rail: 0,
})
const rect = (u0: number, v0: number, u1: number, v1: number): V2[] => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]
const deck = (id: string, group: Group, role: Role, outline: V2[], y: number, thick: number, rails: boolean | boolean[] = false, railRole?: Role): Deck => ({
  kind: 'deck', id, group, role, y, thick, rails, outline: outline.map(([u, v]) => P(u, v)), ...(railRole ? { railRole } : {}),
})
const flight = (id: string, group: Group, role: Role, from: V3, to: V3, width: number, rails = false): Stair => ({
  kind: 'stair', id, group, role, from: N(...from), to: N(...to), width, rails,
})
const drum = (id: string, group: Group, role: Role, u: number, v: number, r: number, y0: number, y1: number, sides = 24): Vessel => ({
  kind: 'vessel', id, group, role, at: N(u, y0, v), profile: [[0, 0], [r, 0], [r, y1 - y0], [0, y1 - y0]], sides,
})
/** the yaw that turns a block's local x to the plan direction (du, dv) */
const yawAlong = (du: number, dv: number) => {
  const [x, z] = P(du, dv)
  return Math.atan2(-z, x)
}
/** a post from the floor up (u, v), w square */
const post = (id: string, group: Group, role: Role, u: number, v: number, y0: number, y1: number, w: number): Beam => ({
  kind: 'beam', id, group, role, from: N(u, y0, v), to: N(u, y1, v), width: w, depth: w, yaw: YAW_U,
})

// ── I1 · Vestíbulo 2 ─────────────────────────────────────────────────────────────────────────────────────────────

function lobby(): Part[] {
  const H = CEIL_LOBBY + CEIL_T
  const L = LOBBY
  const mid = facetAt(FL / 2, 0)
  const transom: Box = {
    kind: 'box', id: 'facet-door-transom', group: 'I1', role: 'glass', at: N(mid[0], DOOR.top + 1, mid[1]), size: [DOOR.d1 - DOOR.d0, H - DOOR.top - 1, T], yaw: yawAlong(...FD),
  }
  const pots = [facetAt(1.6, 2.2), facetAt(FL - 1.6, 2.2), [-77.6, -108.4], [-45.8, -132.4], [-45.8, -120], [-64.6, -108.6]] as V2[]
  return [
    // the glazed facet, the doorway in its middle (open: the way in), the glass over the doors to the ceiling
    wall('facet-w', 'I1', 'glass', facetAt(-0.2, 0), facetAt(DOOR.d0, 0), H),
    wall('facet-e', 'I1', 'glass', facetAt(DOOR.d1, 0), facetAt(FL + 0.2, 0), H),
    transom,
    wall('lobby-w', 'I1', 'white', FA, [L.u0, L.v1], H),
    wall('lobby-s', 'I1', 'white', FB, [L.u1, L.v0], H),
    wall('lobby-e', 'I1', 'white', [L.u1, L.v0], [L.u1, L.v1], H),
    wall('lobby-n-w', 'I1', 'white', [L.u0, L.v1], [GAL.w, L.v1], H),
    wall('lobby-n-e', 'I1', 'white', [GAL.e, L.v1], [L.u1, L.v1], H),
    // over the gallery's mouth, the lobby's wall from the gallery's ceiling up
    box('lobby-n-lintel', 'I1', 'white', [GAL.w, L.v1 - T / 2, GAL.e, L.v1 + T / 2], CEIL_GALLERY + CEIL_T, H - CEIL_GALLERY - CEIL_T),
    deck('ceiling-lobby', 'I1', 'white', [FA, [L.u0, L.v1], [L.u1, L.v1], [L.u1, L.v0], FB], H, CEIL_T),
    // one floor for the lobby and the gallery, at the terrace's level, solid to the ground
    deck('floor-vestibulo', 'I1', 'concrete', [FA, [L.u0, L.v1], [GAL.w, L.v1], [GAL.w, GAL.head], [GAL.e, GAL.head], [GAL.e, L.v1], [L.u1, L.v1], [L.u1, L.v0], FB], FLOOR_CONV, FLOOR_CONV),
    // the registration desk (a long counter, staff behind it) and its backdrop
    box('registro-mostrador', 'I1', 'white', [REGISTRO.u0, REGISTRO.v - 0.45, REGISTRO.u1, REGISTRO.v + 0.45], FLOOR_CONV, 1.05),
    wall('registro-muro', 'I1', 'accent', [REGISTRO.u0 - 1, REGISTRO.v + 3.2], [REGISTRO.u1 + 1, REGISTRO.v + 3.2], FLOOR_CONV + 4.2, 0.25),
    ...pots.map(([u, v], i) => drum(`maceta-lobby-${i}`, 'I1', 'rust', u, v, 0.65, FLOOR_CONV, FLOOR_CONV + 0.9, 12)),
  ]
}

// ── I2 · Vestíbulo 1 ─────────────────────────────────────────────────────────────────────────────────────────────

function gallery(): Part[] {
  const H = CEIL_GALLERY + CEIL_T
  const g = GAL
  const out: Part[] = [
    wall('gal-w', 'I2', 'white', [g.w, g.v0], [g.w, ARC.s], H),
    wall('gal-e', 'I2', 'white', [g.e, g.v0], [g.e, ARC.s], H),
    deck('ceiling-gallery', 'I2', 'white', rect(g.w, g.v0, g.e, ARC.s - T / 2), H, CEIL_T),
    // the broad flight down into the Arcada, through the doorway in its south wall
    flight('stair-arcada', 'I2', 'concrete', [(g.w + g.e) / 2, FLOOR, -20.6], [(g.w + g.e) / 2, FLOOR_CONV, g.head], g.e - g.w - T - 0.7),
    // the information kiosk: a round desk
    drum('info-mostrador', 'I2', 'white', INFO.u, INFO.v, 1.7, FLOOR_CONV, FLOOR_CONV + 1.05, 20),
  ]
  // benches along both walls, poster panels standing between them
  for (const v of [-98, -86, -50, -38]) {
    out.push(box(`banca-gal-w-${-v}`, 'I2', 'accent', [g.w + 0.25, v - 1.6, g.w + 0.85, v + 1.6], FLOOR_CONV, 0.45))
    out.push(box(`banca-gal-e-${-v}`, 'I2', 'accent', [g.e - 0.85, v - 1.6, g.e - 0.25, v + 1.6], FLOOR_CONV, 0.45))
  }
  for (const [u, v] of [[g.w + 2.2, -92], [g.e - 2.2, -78], [g.w + 2.2, -44], [g.e - 2.2, -32]] as V2[]) out.push(box(`cartel-${-v}`, 'I2', 'white', [u - 0.08, v - 1.1, u + 0.08, v + 1.1], FLOOR_CONV, 2.5))
  return out
}

// ── I3 · the Arcada ──────────────────────────────────────────────────────────────────────────────────────────────

function arcada(): Part[] {
  const a = ARC
  const out: Part[] = [
    // the south wall (the gallery's doorway in it, the wall over it from the gallery's ceiling up), the glass west end,
    // the partition closing it east of Sala A2
    wall('arc-s-w', 'I3', 'white', [a.w - T / 2, a.s], [GAL.w, a.s], SPRING),
    wall('arc-s-e', 'I3', 'white', [GAL.e, a.s], [a.e + T / 2, a.s], SPRING),
    box('arc-s-lintel', 'I3', 'white', [GAL.w, a.s - T / 2, GAL.e, a.s + T / 2], CEIL_GALLERY + CEIL_T, SPRING - CEIL_GALLERY - CEIL_T),
    wall('arc-glass-w', 'I3', 'glass', [a.w, a.s - T / 2], [a.w, a.n + T / 2], SPRING),
    wall('arc-mampara', 'I3', 'white', [a.e, a.s - T / 2], [a.e, a.n + T / 2], SPRING),
    // the halls' south wall, the Arcada's north: higher along the Arcada, its two entrances, the wall over each
    wall('salas-s-w', 'I4', 'white', [SALAS.w - T / 2, a.n], [a.w, a.n], CEIL_SALAS + CEIL_T),
    wall('arc-n-1', 'I3', 'white', [a.w, a.n], [ENTRADA_A1[0], a.n], SPRING),
    wall('arc-n-2', 'I3', 'white', [ENTRADA_A1[1], a.n], [ENTRADA_A2[0], a.n], SPRING),
    wall('arc-n-3', 'I3', 'white', [ENTRADA_A2[1], a.n], [a.e, a.n], SPRING),
    box('entrada-a1-lintel', 'I3', 'white', [ENTRADA_A1[0], a.n - T / 2, ENTRADA_A1[1], a.n + T / 2], ENTRADA_TOP, SPRING - ENTRADA_TOP),
    box('entrada-a2-lintel', 'I3', 'white', [ENTRADA_A2[0], a.n - T / 2, ENTRADA_A2[1], a.n + T / 2], ENTRADA_TOP, SPRING - ENTRADA_TOP),
    // one floor for the Arcada and the halls
    deck('floor-expo', 'I4', 'concrete', [[SALAS.w, SALAS.s], [a.w, SALAS.s], [a.w, a.s], [a.e, a.s], [SALAS.e, SALAS.n], [SALAS.w, SALAS.n]], FLOOR, FLOOR),
    // the balconies at 6 m along both walls (railed toward the vault and at their west ends), the red bridge across
    deck('balcony-s', 'I3', 'grey', rect(BAL.u0, BAL.s[0], a.e - T / 2 + 0.1, BAL.s[1]), BALCONY, 0.45, [false, false, true, true], 'accent'),
    deck('balcony-n', 'I3', 'grey', rect(BAL.u0, BAL.n[0], a.e - T / 2 + 0.1, BAL.n[1]), BALCONY, 0.45, [true, false, false, true], 'accent'),
    deck('bridge-arcada', 'I3', 'accent', [[BRIDGE[0], BAL.s[1]], [BRIDGE[0], BAL.n[0]], [BRIDGE[1], BAL.n[0]], [BRIDGE[1], BAL.s[1]]], BALCONY, 0.3, [true, false, true, false], 'accent'),
    // the stair up to the south balcony, along the partition
    flight('stair-balcony', 'I3', 'grey', [a.e - T / 2 - 1.75, FLOOR, -8.6], [a.e - T / 2 - 1.75, BALCONY, BAL.s[1]], 2.8, true),
    // the café kiosk: four posts, a roof slab on them, an L of counters
    ...([[CAFE.u0, CAFE.v0], [CAFE.u1, CAFE.v0], [CAFE.u1, CAFE.v1], [CAFE.u0, CAFE.v1]] as V2[]).map(([u, v], i) => post(`cafe-poste-${i}`, 'I3', 'accent', u, v, FLOOR, 3.2, 0.18)),
    box('cafe-techo', 'I3', 'accent', [CAFE.u0 - 0.4, CAFE.v0 - 0.4, CAFE.u1 + 0.4, CAFE.v1 + 0.4], 3.2, 0.35),
    box('cafe-barra', 'I3', 'rust', [CAFE.u0 + 0.6, CAFE.v1 - 1.4, CAFE.u1 - 0.6, CAFE.v1 - 0.8], FLOOR, 1.05),
    box('cafe-barra-w', 'I3', 'rust', [CAFE.u0 + 0.6, CAFE.v0 + 0.8, CAFE.u0 + 1.2, CAFE.v1 - 1.4], FLOOR, 1.05),
  ]
  // the café's tables, west of it; the card battle tables
  for (const [u, v] of [[-44, -18.6], [-44, -15.2], [-31.5, -11.5], [-44, -11.8]] as V2[]) out.push(box(`cafe-mesa-${-u}-${-v}`, 'I3', 'white', [u - 0.45, v - 0.45, u + 0.45, v + 0.45], FLOOR, 0.75))
  for (const u of CARTAS.u) for (const v of CARTAS.v) out.push(box(`cartas-mesa-${-u}-${-v}`, 'I3', 'green', [u - 1.3, v - 0.7, u + 1.3, v + 0.7], FLOOR, 0.8))
  // the red lattice columns up both walls, in pairs, through the balconies to the vault's spring
  for (const u of COLUMNS)
    for (const [side, v] of [['s', COL_S], ['n', COL_N]] as const) {
      const t: Truss = { kind: 'truss', id: `col-${side}-${-u}`, group: 'I3', role: 'accent', from: N(u, FLOOR, v), to: N(u, SPRING, v), width: 0.9, depth: 0.6, yaw: YAW_U }
      out.push(t)
    }
  // red benches along the walls
  for (const u of [-54, -46, -38]) out.push(box(`banca-arc-${-u}`, 'I3', 'accent', [u - 1.5, ARC.s + 0.5, u + 1.5, ARC.s + 1.05], FLOOR, 0.45))
  return out
}

// ── I4 · Salas A1 + A2 ───────────────────────────────────────────────────────────────────────────────────────────

function salas(): Part[] {
  const s = SALAS
  const H = CEIL_SALAS + CEIL_T
  return [
    wall('salas-w', 'I4', 'white', [s.w, s.s], [s.w, s.n + T / 2], H),
    wall('salas-n', 'I4', 'white', [s.w - T / 2, s.n], [s.e + T / 2, s.n], H),
    wall('salas-e', 'I4', 'white', [s.e, s.s], [s.e, s.n - T / 2], H),
    deck('ceiling-salas', 'I4', 'grey', rect(s.w, s.s, s.e, s.n), H, CEIL_T),
  ]
}

// ── I5 · the booths ──────────────────────────────────────────────────────────────────────────────────────────────

const BOOTH_H = 2.5
function booths(): Part[] {
  const out: Part[] = []
  for (const { k, j, u0, v0 } of ISLANDS) {
    const id = `${k}-${j}`
    const vm = v0 + ISLAND.depth / 2
    out.push(box(`isla-fondo-${id}`, 'I5', 'white', [u0, vm - 0.1, u0 + ISLAND.width, vm + 0.1], FLOOR, BOOTH_H))
    for (let i = 0; i <= 4; i++) {
      const u = u0 + 3 * i
      out.push(box(`isla-lado-${id}-${i}`, 'I5', 'white', [u - 0.05, v0 + 0.3, u + 0.05, v0 + ISLAND.depth - 0.3], FLOOR, BOOTH_H))
    }
  }
  for (const b of BOOTHS) {
    const v = b.v - b.face * 0.75
    out.push(box(`mostrador-${b.id}`, 'I5', 'white', [b.u - 0.95, v - 0.3, b.u + 0.95, v + 0.3], FLOOR, 1.0))
  }
  return out
}

// ── I6 · the feature stand, the stage, the games ─────────────────────────────────────────────────────────────────

function feature(): Part[] {
  const f = FEATURE
  const out: Part[] = [
    drum('feature-dais', 'I6', 'white', f.u, f.v, f.r, FLOOR, 0.5, 32),
    drum('feature-plinto', 'I6', 'accent', f.u, f.v, 3.3, 0.5, 0.9, 28),
  ]
  // four glass cases on the dais (the card packs), four pylons round it with the expo's banners
  for (const [du, dv] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as V2[]) {
    const [u, v] = [f.u + du * 3.6, f.v + dv * 3.6]
    out.push(box(`feature-vitrina-${du > 0 ? 'e' : 'w'}${dv > 0 ? 'n' : 's'}`, 'I6', 'glass', [u - 0.5, v - 0.5, u + 0.5, v + 0.5], 0.5, 1.3))
    const [pu, pv] = [f.u + du * 7.6, f.v + dv * 7.6]
    out.push(box(`feature-pilon-${du > 0 ? 'e' : 'w'}${dv > 0 ? 'n' : 's'}`, 'I6', 'accent', [pu - 0.4, pv - 0.4, pu + 0.4, pv + 0.4], FLOOR, 6.5))
  }
  return out
}

function stage(): Part[] {
  const s = STAGE
  const out: Part[] = [
    deck('stage', 'I6', 'steel', rect(s.u0, s.v0, s.u1, s.v1), s.y, s.y - FLOOR),
    wall('stage-fondo', 'I6', 'steel', [s.u0 - 0.5, s.v1 + 0.3], [s.u1 + 0.5, s.v1 + 0.3], 7.5, 0.3),
    flight('stair-stage', 'I6', 'steel', [s.u0 - 2.6, FLOOR, s.v0 + 3.4], [s.u0, s.y, s.v0 + 3.4], 1.8),
    flight('stair-stage-e', 'I6', 'steel', [s.u1 + 2.6, FLOOR, s.v0 + 3.4], [s.u1, s.y, s.v0 + 3.4], 1.8),
    // a lectern on the stage
    box('stage-atril', 'I6', 'rust', [(s.u0 + s.u1) / 2 + 3, s.v0 + 2.2, (s.u0 + s.u1) / 2 + 3.7, s.v0 + 2.7], s.y, 1.15),
  ]
  for (let r = 0; r < SEATS.rows; r++) {
    const v = SEATS.v0 + r * SEATS.step
    SEATS.blocks.forEach(([u0, u1], b) => out.push(box(`butacas-${r}-${b}`, 'I6', 'accent', [u0, v - 0.25, u1, v + 0.25], FLOOR, 0.45)))
  }
  // the raffle: a counter, the wheel's post (the wheel turns on it, drawn); the quiz: a counter and its buzzer desk
  out.push(box('rifa-mostrador', 'I6', 'white', [RIFA.u - 2.5, RIFA.v - 0.4, RIFA.u + 2.5, RIFA.v + 0.4], FLOOR, 1.0))
  out.push(post('rifa-poste', 'I6', 'steel', RIFA.u, RIFA.v + 2.05, FLOOR, 3.75, 0.25))
  out.push(box('rifa-fondo', 'I6', 'accent', [RIFA.u - 3, RIFA.v + 2.2, RIFA.u + 3, RIFA.v + 2.45], FLOOR, 4.85))
  out.push(box('trivia-mostrador', 'I6', 'white', [TRIVIA.u - 3, TRIVIA.v - 0.4, TRIVIA.u + 3, TRIVIA.v + 0.4], FLOOR, 1.0))
  out.push(box('trivia-fondo', 'I6', 'accent', [TRIVIA.u - 3.5, TRIVIA.v + 2.2, TRIVIA.u + 3.5, TRIVIA.v + 2.45], FLOOR, 4.85))
  return out
}

export const PARTS: Part[] = joinRails(openRails(joinWalkways([...lobby(), ...gallery(), ...arcada(), ...salas(), ...booths(), ...feature(), ...stage()])))

// ── the check ────────────────────────────────────────────────────────────────────────────────────────────────────

const REQUIRED = [
  'facet-w', 'facet-e', 'facet-door-transom', 'floor-vestibulo', 'ceiling-lobby', 'registro-mostrador',
  'gal-w', 'gal-e', 'ceiling-gallery', 'stair-arcada', 'info-mostrador',
  'arc-glass-w', 'arc-mampara', 'floor-expo', 'balcony-s', 'balcony-n', 'bridge-arcada', 'stair-balcony', 'cafe-techo',
  'salas-w', 'salas-n', 'salas-e', 'ceiling-salas', 'entrada-a1-lintel', 'entrada-a2-lintel',
  'feature-dais', 'stage', 'stage-fondo', 'rifa-poste', 'trivia-mostrador',
]

/** the interior's spec for the kit's checkBlueprint: its groups, the exterior's site, the columns through the balconies */
export const SPEC: BlueprintSpec = {
  groups: GROUPS,
  required: REQUIRED,
  site: { x: [-180, 200], z: [-125, 300] },
  crossings: [[/^col-/, /^balcony-/, 'the balconies are hung on the red columns, which run on up to the vault']],
  coplanar: true,
}

/** the interior's blueprint problems: an empty list */
export const checkInterior = (parts: Part[] = PARTS) => checkKit(parts, SPEC)
