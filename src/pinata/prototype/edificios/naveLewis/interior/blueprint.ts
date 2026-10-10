// PROTOTYPE — Nave Lewis inside (docs/reference/places/fundidora/naveLewis-interior.md): the Centro de Exposiciones
// Fundidora, the 1956 Molino de Combinación Lewis's 244 × 39 m hall, as the kit's parts, in the nave's own frame
// (../info.ts N, P: u along the nave toward the east gable, v across it toward the north side; metres; ground y = 0).
//
// The real hall is one long nave, rented in three parts (El Norte): the Lobby behind the main south doors, the Ala Acero
// to the west (toward Blvd. Acero) and the Ala Maestranza to the east; it holds trade fairs (ExpoPlast 2026), the
// park's temporary exhibitions (Isis y la Serpiente Emplumada 2007, Teotihuacan, Einstein 2009) and big events
// (Cintermex: 10,000 m², 2,000 guests). Here, as the game has it:
//   Lobby (u −44.9…8.3)        the main doors from the south entrance box, the information desk, the taquilla and the
//                              park shop, a steel coil on its cradle, the tunnel north to the Domo, a café in the aisle
//   Ala Acero (u −124…−44.9)   the mill's heritage show: the drive's flywheel (it turns), the pinion stand and three
//                              roll stands on a roller table with a hot bar, an overhead crane over them, a hand-cranked
//                              mill to try, history panels, a casting ladle, an ore cart, the park's maqueta
//   Ala Maestranza (8.3…118.6) a fair: rows of stands, a food court, the card-trading and Lotería tables, the kids'
//                              corner with a piñata, chairs before a stage on the east gable, its lighting truss
// The shell: walls inset 0.3 m inside the exterior's (glass to 7 m on the south and the gables, 5 m on the north, as the
// outside's bands), a door in each of the exterior's entrances (the main box, the west bump, the SE box) and one north
// into the Domo's landing block; the column line at v 5.7 between the high shed and the low north aisle; ceilings 0.45 m
// under the exterior's roofs (the high shed's gable, the aisle's lean-to).
import { type BlueprintSpec, checkBlueprint as checkKit } from '../../kit/check'
import type { Box, Canopy, Deck, Group, Part, Role, Stair, V2, V3, Vessel, Wall } from '../../kit/parts'
import { AXIS, N, P, YAW_U } from '../info'

// ── the frame ─────────────────────────────────────────────────────────────────────────────────────────────────────

const C = Math.cos(AXIS)
const S = Math.sin(AXIS)
/** the world's directions of +u and +v */
export const U_DIR: V3 = [C, 0, S]
export const V_DIR: V3 = [S, 0, -C]
/** a facing's yaw for spots, people and signs (0 faces +z): toward +u, −u, +v, −v */
export const FACE = { 'u+': Math.atan2(C, S), 'u-': Math.atan2(-C, -S), 'v+': Math.atan2(S, -C), 'v-': Math.atan2(-S, C) } as const
export type Facing = keyof typeof FACE
/** the gardener's yaw (its forward is (cos yaw, −sin yaw)) toward +v */
export const WALK_V = Math.atan2(C, S)

// ── the shell's dimensions ────────────────────────────────────────────────────────────────────────────────────────

/** the floor's top */
export const F = 0.1
/** the walls' thickness and centre lines: the gables (u) and the long walls (v), 0.3 m inside the exterior's */
const T = 0.3
const UW_C = -124.25
const UE_C = 118.75
const VS_C = -17.15
const VN_C = 17.05
/** their inner faces */
export const IU0 = UW_C + T / 2
export const IU1 = UE_C - T / 2
export const IV0 = VS_C + T / 2
export const IV1 = VN_C - T / 2
/** the column line between the high shed and the aisle, and the columns' size */
export const VC = 5.7
const COL = 0.4
/** the trusses (and the columns under them): every half segment of the exterior's roof (15.2 m) */
const UW = -124.7
const UE = 119.2
export const BAY = (UE - UW) / 32
export const TRUSS_U = Array.from({ length: 31 }, (_, k) => UW + (k + 1) * BAY)
/** the ceilings: their sheets' tops 0.45 m under the exterior's roof lines, CT thick */
export const CT = 0.15
const yRoof = (v: number) => 17.2 - (6.2 * Math.abs(v + 5.8)) / 11.8
export const yHigh = (v: number) => yRoof(v) - 0.45
export const yAisle = (v: number) => 9.2 - (3.7 * (v - 6)) / 15 - 0.45
/** where the high ceiling's sheets reach: the south wall's outer face, the ridge, the columns' north face */
export const V_HI0 = VS_C - T / 2
export const V_RIDGE = -5.8
export const V_HI1 = VC + COL / 2
export const V_AI1 = VN_C + T / 2
/** the walls' heights: to the high ceiling's underside at the south wall, to the aisle's at the north wall */
export const H_HIGH = yHigh(V_HI0) - CT
export const H_NORTH = yAisle(V_AI1) - CT
/** the trusses' bottom tie */
export const TIE = 9.6
/** the glass bands' tops (the exterior's: 7 m on the south and the gables, 6.2 m on the north under the porch) */
export const GLASS_S = 7
export const GLASS_N = 5

// ── the doors (the exterior's entrances) ──────────────────────────────────────────────────────────────────────────

/** the main doors, in the main entrance box (u −26…−4) */
export const DOOR_MAIN: [number, number] = [-20, -10]
/** the east doors, in the SE box (u 97.6…119.2) */
export const DOOR_EAST: [number, number] = [101, 113]
/** the west doors, in the west bump (v −11.6…4.1) */
export const DOOR_WEST: [number, number] = [-9, 3]
/** the Domo's tunnel, into its landing block (u −18.4…−0.6), the lower tube's axis at u −8.5 */
export const DOOR_DOMO: [number, number] = [-10.5, -6.5]
export const DOOR_DOMO_H = 3.4
/** the doorway held open in each door's glass screen, and its height */
export const DOORWAY = 4
export const DOORWAY_H = 3.2
/** the partitions between the lobby and the wings */
export const PART_W = -44.9
export const PART_E = 8.3
const PART_H = 5

// ── builders ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** each part's paper (./paint.ts PAPER's keys), by id */
export const PAPER_OF = new Map<string, string>()
const parts: Part[] = []
function put<T extends Part>(p: T, paper: string): T {
  parts.push(p)
  PAPER_OF.set(p.id, paper)
  return p
}

type R4 = [number, number, number, number]
/** a block standing at y0 on the plan rectangle u0…u1 × v0…v1, h tall */
export const boxUV = (id: string, group: Group, role: Role, [u0, v0, u1, v1]: R4, y0: number, h: number): Box => ({
  kind: 'box', id, group, role, at: N((u0 + u1) / 2, y0, (v0 + v1) / 2), size: [Math.abs(u1 - u0), h, Math.abs(v1 - v0)], yaw: YAW_U,
})
const wallUV = (id: string, group: Group, u0: number, v0: number, u1: number, v1: number, height: number, thick = T): Wall => ({
  kind: 'wall', id, group, role: 'grey', from: P(u0, v0), to: P(u1, v1), height, thick, rail: 0,
})
const rect = (u0: number, v0: number, u1: number, v1: number): V2[] => [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)]
const deckUV = (id: string, group: Group, role: Role, [u0, v0, u1, v1]: R4, y: number, thick: number, rails: boolean | boolean[] = false): Deck => ({
  kind: 'deck', id, group, role, y, thick, rails, outline: rect(u0, v0, u1, v1),
})
const sheetUV = (id: string, group: Group, corners: [V3, V3, V3, V3]): Canopy => ({ kind: 'canopy', id, group, role: 'grey', corners, thick: CT, posts: false })

/** the glass band's top for each wall (the rest of it is pale panels) */
export const GLASS_TO = new Map<string, number>()

// ── the shell ─────────────────────────────────────────────────────────────────────────────────────────────────────

function shell() {
  const g = 'shell'
  // the floor: polished concrete, under the walls to their outer faces
  put(deckUV('floor', g, 'concrete', [UW_C - T / 2, V_HI0, UE_C + T / 2, V_AI1], F, F), 'floor')
  // the long walls, between the gables' inner faces, less the doors (each with a lintel over it)
  const long = (id: string, v: number, h: number, glass: number, runs: [number, number][]) =>
    runs.forEach(([a, b], k) => {
      put(wallUV(`${id}-${k + 1}`, g, a, v, b, v, h), 'wall')
      GLASS_TO.set(`${id}-${k + 1}`, glass)
    })
  long('wall-s', VS_C, H_HIGH, GLASS_S, [[IU0, DOOR_MAIN[0]], [DOOR_MAIN[1], DOOR_EAST[0]], [DOOR_EAST[1], IU1]])
  long('wall-n', VN_C, H_NORTH, GLASS_N, [[IU0, DOOR_DOMO[0]], [DOOR_DOMO[1], IU1]])
  put(boxUV('lintel-main', g, 'grey', [DOOR_MAIN[0], VS_C - T / 2, DOOR_MAIN[1], VS_C + T / 2], GLASS_S, H_HIGH - GLASS_S), 'wall')
  put(boxUV('lintel-east', g, 'grey', [DOOR_EAST[0], VS_C - T / 2, DOOR_EAST[1], VS_C + T / 2], GLASS_S, H_HIGH - GLASS_S), 'wall')
  put(boxUV('lintel-domo', g, 'grey', [DOOR_DOMO[0], VN_C - T / 2, DOOR_DOMO[1], VN_C + T / 2], DOOR_DOMO_H, H_NORTH - DOOR_DOMO_H), 'bronze')
  // the gables: the high shed's part to the eaves' line (glass to 7 m), the aisle's to its ceiling (glass to 5 m)
  const gable = (id: string, u: number, runs: [number, number, number, number][]) =>
    runs.forEach(([a, b, h, glass], k) => {
      put(wallUV(`${id}-${k + 1}`, g, u, a, u, b, h), 'wall')
      GLASS_TO.set(`${id}-${k + 1}`, glass)
    })
  gable('gable-w', UW_C, [[V_HI0, DOOR_WEST[0], H_HIGH, GLASS_S], [DOOR_WEST[1], V_HI1, H_HIGH, GLASS_S], [V_HI1, V_AI1, H_NORTH, GLASS_N]])
  gable('gable-e', UE_C, [[V_HI0, V_HI1, H_HIGH, GLASS_S], [V_HI1, V_AI1, H_NORTH, GLASS_N]])
  put(boxUV('lintel-west', g, 'grey', [UW_C - T / 2, DOOR_WEST[0], UW_C + T / 2, DOOR_WEST[1]], GLASS_S, H_HIGH - GLASS_S), 'wall')
  // the doors' glass screens: a glass panel each side of a 4 m doorway held open, a transom over it
  const screen = (id: string, along: 'u' | 'v', at: number, [a0, a1]: [number, number]) => {
    const c = (a0 + a1) / 2
    const r = (x0: number, x1: number): R4 => (along === 'u' ? [x0, at - 0.06, x1, at + 0.06] : [at - 0.06, x0, at + 0.06, x1])
    put(boxUV(`doorglass-${id}-1`, g, 'glass', r(a0, c - DOORWAY / 2), 0, GLASS_S), 'glass')
    put(boxUV(`doorglass-${id}-2`, g, 'glass', r(c + DOORWAY / 2, a1), 0, GLASS_S), 'glass')
    put(boxUV(`doorglass-${id}-3`, g, 'glass', r(c - DOORWAY / 2, c + DOORWAY / 2), DOORWAY_H, GLASS_S - DOORWAY_H), 'glass')
  }
  screen('main', 'u', VS_C, DOOR_MAIN)
  screen('east', 'u', VS_C, DOOR_EAST)
  screen('west', 'v', UW_C, DOOR_WEST)
  // the column line, a column under every truss, from the floor to the ceiling over it
  TRUSS_U.forEach((u, k) => {
    put({ kind: 'beam', id: `column-${k + 1}`, group: g, role: 'steel', from: N(u, 0, VC), to: N(u, yHigh(V_HI1) - CT, VC), width: COL, depth: COL, yaw: YAW_U }, 'steelBlue')
  })
  // the ceilings: the high shed's two slopes (its gable, the trusses under it), the aisle's lean-to
  const hi = (u: number, v: number): V3 => N(u, yHigh(v), v)
  const [a, b] = [UW_C - T / 2, UE_C + T / 2]
  put(sheetUV('ceiling-s', g, [hi(a, V_HI0), hi(b, V_HI0), hi(b, V_RIDGE), hi(a, V_RIDGE)]), 'ceiling')
  put(sheetUV('ceiling-n', g, [hi(a, V_RIDGE), hi(b, V_RIDGE), hi(b, V_HI1), hi(a, V_HI1)]), 'ceiling')
  const ai = (u: number, v: number): V3 => N(u, yAisle(v), v)
  put(sheetUV('ceiling-aisle', g, [ai(a, V_HI1), ai(b, V_HI1), ai(b, V_AI1), ai(a, V_AI1)]), 'ceilingLow')
  // the movable partitions between the lobby and the wings, each with a wide opening
  for (const [id, u] of [['partition-w', PART_W], ['partition-e', PART_E]] as const) {
    put(wallUV(`${id}-1`, g, u, IV0, u, -8, PART_H, 0.2), 'partition')
    put(wallUV(`${id}-2`, g, u, 1, u, VC - COL / 2 - 0.1, PART_H, 0.2), 'partition')
  }
}

// ── stands (the lobby's, the fair's, the food court's): a back panel, a side panel, a counter ─────────────────────

export interface Stand {
  id: string
  /** its middle along u, its back line's v (the back panel's front face), and the way it faces (+1: toward +v) */
  u: number
  vb: number
  dir: 1 | -1
  w: number
  name: string
  /** the fascia's board and ink */
  board: string
  ink: string
  /** what's on its counter (./build.ts GOODS) */
  goods: string
}
export const STAND_DEPTH = 2.6
const BACK_H = 2.5
const COUNTER_H = 1.0
export const STANDS: Stand[] = []

/** a row of stands, `w` wide each, from u0, its back panel one block along the row (or none, against a wall) */
function standRow(id: string, group: Group, u0: number, vb: number, dir: 1 | -1, w: number, list: [string, string, string, string][], back = true) {
  const n = list.length
  const vBack = vb - dir * 0.12
  if (back) put(boxUV(`${id}-back`, group, 'white', [u0, Math.min(vb, vBack), u0 + n * w, Math.max(vb, vBack)], F, BACK_H), 'panel')
  list.forEach(([name, board, ink, goods], k) => {
    const u = u0 + (k + 0.5) * w
    const sid = `${id}-${k + 1}`
    STANDS.push({ id: sid, u, vb, dir, w, name, board, ink, goods })
    // its side panel on its west end (the last one on both)
    for (const e of k === n - 1 ? [u0 + k * w, u0 + (k + 1) * w] : [u0 + k * w]) {
      const side = e === u0 + (k + 1) * w ? `${sid}-side-e` : `${sid}-side`
      const v1 = vb + dir * (STAND_DEPTH - 0.2)
      put(boxUV(side, group, 'white', [e - 0.05, Math.min(vb, v1), e + 0.05, Math.max(vb, v1)], F, BACK_H - 0.3), 'panel')
    }
    // the counter, across its front, 0.6 deep, short of the side panels
    const vf = vb + dir * STAND_DEPTH
    const vc = vf - dir * 0.6
    put(boxUV(`${sid}-counter`, group, 'accent', [u - w / 2 + 0.35, Math.min(vf, vc), u + w / 2 - 0.35, Math.max(vf, vc)], F, COUNTER_H), `counter:${board}`)
  })
}

// ── the lobby ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** the lobby's red paving, in front of the main doors */
export const RUG: R4 = [-27.4, IV0 + 0.5, -2, -7.5]
/** the steel coil and its cradle */
export const COIL = { u: -33, v: -1.5, r: 1.15, len: 1.5 }
export const INFO: R4 = [-17.5, -6.0, -12.5, -5.2]
export const BENCHES: R4[] = [
  [-41.5, -12.5, -39.1, -11.95], [-41.5, -4.5, -39.1, -3.95], [-1.5, 2.2, 0.9, 2.75], [-26, 2.2, -23.6, 2.75],
  [-36, 8.2, -33.6, 8.75], [-80, 7.0, -77.6, 7.55], [76, -12.5, 78.4, -11.95], [79.5, -12.5, 81.9, -11.95], [76, 1.0, 78.4, 1.55],
]
export const POTS: V2[] = [[-21.6, -15.4], [-8.4, -15.4], [-21.6, -8.4], [-8.4, -8.4], [99.4, -15.6], [114.6, -15.6]]

function lobby() {
  const g = 'lobby'
  put(deckUV('rug-lobby', g, 'rust', RUG, F + 0.06, 0.06), 'redPave')
  put(boxUV('info-desk', g, 'accent', INFO, F, 1.05), 'desk')
  // the coil, lying on its cradle (its axis along u)
  put(boxUV('coil-cradle', g, 'steel', [COIL.u - 0.9, COIL.v - 1.0, COIL.u + 0.9, COIL.v + 1.0], F, 0.35), 'steel')
  put({ kind: 'vessel', id: 'coil', group: g, role: 'rust', at: N(COIL.u - COIL.len / 2, F + 0.3 + COIL.r, COIL.v), axis: U_DIR, profile: [[0.42, 0], [COIL.r, 0], [COIL.r, COIL.len], [0.42, COIL.len]], sides: 20 } satisfies Vessel, 'coil')
  BENCHES.forEach((r, k) => put(boxUV(`bench-${k + 1}`, k < 5 ? g : k === 5 ? 'acero' : 'feria', 'concrete', r, F, 0.45), 'granite'))
  POTS.forEach(([u, v], k) => put({ kind: 'vessel', id: `pot-${k + 1}`, group: k < 4 ? g : 'escena', role: 'white', at: N(u, F, v), profile: [[0, 0], [0.32, 0], [0.42, 0.55], [0.36, 0.6], [0, 0.6]], sides: 10 } satisfies Vessel, 'pot'))
  standRow('taquilla', g, -32.2, IV0 + 0.06 + 0.12, 1, 4.4, [['TAQUILLA', '#1f9e9a', '#fdf6e3', 'tickets']])
  standRow('tienda', g, -0.2, IV0 + 0.06 + 0.12, 1, 4.4, [['TIENDA DEL PARQUE', '#e2423b', '#fdf6e3', 'shop']])
  standRow('cafe', g, -38.2, IV1 - 0.06 - 0.12, -1, 4.4, [['CAFÉ FUNDIDORA', '#4a3022', '#f2d23c', 'cafe']])
}

// ── the Ala Acero: the mill's heritage ───────────────────────────────────────────────────────────────────────────

/** the mill line's middle (v), the roll stands' u, the flywheel's */
export const MILL_V = -2
export const ROLL_STANDS = [-64, -72, -80]
export const HOUSING = { du: 1.0, dv: 0.8, h: 4.6, gap: 3.0 }
export const ROLL_R = 0.42
export const ROLL_Y = [F + 1.5, F + 1.5 + 2 * ROLL_R + 0.06]
export const TABLE: R4 = [-86, MILL_V - 0.8, -60.5, MILL_V + 0.8]
export const TABLE_H = 0.85
export const PINION: R4 = [-59, MILL_V - 1.2, -57, MILL_V + 1.2]
export const MOTOR: R4 = [-50.5, MILL_V - 1.2, -48, MILL_V + 1.2]
export const FLY = { u: -53, v: MILL_V, y: F + 2.9, r: 2.4, t: 0.5 }
export const PEDESTALS: R4[] = [[-54.0, MILL_V - 0.6, -53.33, MILL_V + 0.6], [-52.67, MILL_V - 0.6, -52.0, MILL_V + 0.6]]
/** the history panels (u middle; at v −13, 2.8 wide) */
export const PANELS = [-120, -113, -106, -99]
export const PANEL_V = -13
/** the hand-cranked mill's table; its handwheel's axle (along v) */
export const HANDMILL: R4 = [-97.2, -11.1, -95.2, -9.9]
export const HANDWHEEL = { u: -96.2, v: -9.62, y: F + 1.55, r: 0.42 }
export const LADLE = { u: -100, v: 11.5 }
export const CART: R4 = [-112.2, 10.8, -110.2, 12.2]
export const CRATE: R4 = [-118.6, 13.6, -117.8, 14.4]
export const MAQUETA: R4 = [-86, 9.6, -80, 12.6]
export const BEAMS: R4 = [-70, 9.2, -62, 12.8]

function acero() {
  const g = 'acero'
  // the drive: motor, the flywheel between its two pedestals, the pinion stand
  put(boxUV('motor', g, 'steel', MOTOR, F, 3.6), 'machineGreen')
  PEDESTALS.forEach((r, k) => put(boxUV(`pedestal-${k + 1}`, g, 'steel', r, F, FLY.y - F + 0.15), 'machineGreen'))
  put({ kind: 'vessel', id: 'flywheel', group: g, role: 'steel', at: N(FLY.u - FLY.t / 2, FLY.y, FLY.v), axis: U_DIR, profile: [[0, 0], [FLY.r, 0], [FLY.r, FLY.t], [0, FLY.t]], sides: 24 } satisfies Vessel, 'iron')
  put(boxUV('pinion-stand', g, 'steel', PINION, F, 3.4), 'machineGreen')
  // the axle, from the pinion stand to the motor, through the pedestals' bearings and the wheel's hub
  put({ kind: 'beam', id: 'axle', group: g, role: 'steel', from: N(PINION[2], FLY.y, FLY.v), to: N(MOTOR[0], FLY.y, FLY.v), width: 0.24, depth: 0.24 }, 'roll')
  // the roll stands: two housings, two rolls between them (along v), a crosshead over them; the roller table runs
  // through their windows under the bottom roll
  ROLL_STANDS.forEach((u, k) => {
    const n = k + 1
    const half = HOUSING.gap / 2
    for (const [s, v0] of [['s', MILL_V - half - HOUSING.dv], ['n', MILL_V + half]] as const) {
      put(boxUV(`housing-${n}-${s}`, g, 'steel', [u - HOUSING.du / 2, v0, u + HOUSING.du / 2, v0 + HOUSING.dv], F, HOUSING.h), 'machineGreen')
    }
    put(boxUV(`crosshead-${n}`, g, 'steel', [u - 0.6, MILL_V - half - HOUSING.dv - 0.1, u + 0.6, MILL_V + half + HOUSING.dv + 0.1], F + HOUSING.h, 0.6), 'machineGreen')
    ROLL_Y.forEach((y, j) => {
      put({ kind: 'vessel', id: `roll-${n}-${j + 1}`, group: g, role: 'steel', at: N(u, y, MILL_V - half - 0.12), axis: V_DIR, profile: [[ROLL_R, 0], [ROLL_R, HOUSING.gap + 0.24]], sides: 14 } satisfies Vessel, 'roll')
    })
  })
  put(boxUV('roller-table', g, 'steel', TABLE, F, TABLE_H), 'steel')
  // the history panels, freestanding
  PANELS.forEach((u, k) => put(boxUV(`panel-${k + 1}`, g, 'white', [u - 1.4, PANEL_V - 0.08, u + 1.4, PANEL_V + 0.08], F, 2.5), 'panel'))
  // the hand-cranked mill's table
  put(boxUV('handmill-table', g, 'accent', HANDMILL, F, 0.9), 'wood')
  // in the aisle: the ladle on its cradle, the ore cart, the crate the Lotería card lies on, the maqueta's table, a
  // stack of rolled sections
  put(boxUV('ladle-cradle', g, 'steel', [LADLE.u - 1.8, LADLE.v - 0.6, LADLE.u + 1.8, LADLE.v + 0.6], F, 0.8), 'steel')
  put({ kind: 'vessel', id: 'ladle', group: g, role: 'rust', at: N(LADLE.u, F + 0.8, LADLE.v), profile: [[0, 0], [1.15, 0], [1.5, 2.3], [1.66, 2.45], [1.66, 2.6], [1.4, 2.6], [1.3, 2.45], [0, 2.45]], sides: 18 } satisfies Vessel, 'ladle')
  put(boxUV('ore-cart', g, 'rust', CART, F, 1.35), 'cart')
  put(boxUV('crate', g, 'accent', CRATE, F, 0.8), 'wood')
  put(boxUV('maqueta-table', g, 'accent', MAQUETA, F, 0.9), 'wood')
  put(boxUV('sections', g, 'steel', BEAMS, F, 0.9), 'steelBlue')
}

// ── the Ala Maestranza: the fair ─────────────────────────────────────────────────────────────────────────────────

type Row = [string, string, string, string][]
const SOUTH_ROW: Row = [
  ['DULCES TÍPICOS', '#d9479b', '#fff4fb', 'sweets'], ['PAPEL PICADO', '#f2d23c', '#7a1f5c', 'picado'], ['SEMILLAS Y MACETAS', '#3fae72', '#fdf6e3', 'plants'],
  ['TALAVERA', '#24476b', '#f4f1ea', 'pots'], ['SOMBREROS', '#e86f2d', '#fdf6e3', 'hats'], ['JUGUETES', '#2f8fce', '#fff7d6', 'toys'],
  ['ALEBRIJES', '#7b4fc4', '#f2d23c', 'alebrijes'], ['PIÑATAS', '#e2423b', '#fff4d0', 'pinatas'], ['CERÁMICA', '#b97d55', '#fdf6e3', 'pots'],
  ['LIBROS', '#1f9e9a', '#fdf6e3', 'books'], ['TEXTILES', '#d9479b', '#fdf6e3', 'textiles'], ['VELAS', '#f0a630', '#4a3022', 'candles'],
  ['MIEL', '#f2d23c', '#5a3a12', 'honey'], ['GLOBOS', '#2f8fce', '#ffffff', 'balloons'],
]
const ISLAND_S: Row = [
  ['ACERO MTY', '#38383c', '#f0a630', 'steel'], ['EXPO PLAST', '#2f8fce', '#ffffff', 'plastic'], ['ROBÓTICA', '#e2423b', '#ffffff', 'robots'],
  ['FUNDIDORA 1900', '#8c4b2a', '#fdf6e3', 'steel'], ['MAQUINARIA', '#3fae72', '#ffffff', 'machines'], ['ENERGÍA SOLAR', '#f2d23c', '#24476b', 'solar'],
  ['TALLER 3D', '#7b4fc4', '#ffffff', 'plastic'], ['RECICLA', '#3fae72', '#fdf6e3', 'plants'], ['MOTORES', '#e86f2d', '#222222', 'machines'],
  ['HERRAMIENTAS', '#24476b', '#f2d23c', 'steel'], ['SOLDADURA', '#d9479b', '#ffffff', 'machines'],
]
const ISLAND_N: Row = [
  ['CARTAS', '#7b4fc4', '#f2d23c', 'cards'], ['CÓMICS', '#e2423b', '#fff7d6', 'books'], ['VIDEOJUEGOS', '#1f9e9a', '#ffffff', 'screens'],
  ['LOTERÍA', '#f2d23c', '#b5172f', 'cards'], ['MÚSICA', '#2d3a5c', '#f0a630', 'records'], ['FOTOGRAFÍA', '#38383c', '#ffffff', 'screens'],
  ['PELUCHES', '#d9479b', '#ffffff', 'toys'], ['DISFRACES', '#7b4fc4', '#ffffff', 'textiles'], ['MÁSCARAS', '#e86f2d', '#ffffff', 'masks'],
  ['PINTURA', '#3fae72', '#ffffff', 'paint'], ['MARIONETAS', '#2f8fce', '#fff7d6', 'toys'],
]
const FOOD: Row = [
  ['TACOS', '#e2423b', '#fff4d0', 'tacos'], ['ELOTES', '#f2d23c', '#2d5a1f', 'corn'], ['AGUAS FRESCAS', '#3fae72', '#ffffff', 'aguas'],
  ['CAFÉ DE OLLA', '#5a3a28', '#f2d23c', 'cafe'], ['PAN DULCE', '#f0a630', '#4a3022', 'bread'], ['NIEVES', '#2f8fce', '#ffffff', 'ice'],
]
export const ROW_S = { u0: 11.0, vb: IV0 + 0.06 + 0.12, w: 4.4 }
export const ISLAND = { u0: 17.6, v: -5, w: 4.4 }
export const FOOD_ROW = { u0: 11.8, vb: IV1 - 0.06 - 0.12, w: 4.4 }
/** the carpets down the fair's aisles */
export const CARPETS: [R4, string][] = [
  [[11, -13.7, 72.6, -8.6], 'carpetRed'],
  [[15, -1.8, 68.6, 4.6], 'carpetBlue'],
]
/** the food court's tables (u, v), 1.2 square */
export const FOOD_TABLES: V2[] = [14.4, 19.2, 24, 28.8, 33.6].flatMap((u) => [[u, 9.0], [u + 2.2, 11.8]] as V2[])
/** the card-trading tables and the Lotería table */
export const CARD_TABLES: R4[] = [[45, 9.4, 48.2, 10.6], [50.5, 9.4, 53.7, 10.6]]
export const LOTERIA: R4 = [58, 9.4, 65, 10.6]
/** the kids' corner's mat, the piñata over it (its top), the rope's foot on the ceiling */
export const KIDS: R4 = [76, 7.2, 90, 16.2]
export const PINATA = { u: 83, v: 11.5, y: 3.3 }

function feria() {
  const g = 'feria'
  standRow('fs', g, ROW_S.u0, ROW_S.vb, 1, ROW_S.w, SOUTH_ROW)
  // the island: back to back on one panel, its stands facing south and north
  const vb0 = ISLAND.v - 0.06
  const vb1 = ISLAND.v + 0.06
  put(boxUV('island-back', g, 'white', [ISLAND.u0, vb0, ISLAND.u0 + ISLAND_S.length * ISLAND.w, vb1], F, BACK_H), 'panel')
  standRow('is', g, ISLAND.u0, vb0, -1, ISLAND.w, ISLAND_S, false)
  standRow('in', g, ISLAND.u0, vb1, 1, ISLAND.w, ISLAND_N, false)
  standRow('food', g, FOOD_ROW.u0, FOOD_ROW.vb, -1, FOOD_ROW.w, FOOD)
  CARPETS.forEach(([r, paper], k) => put(deckUV(`carpet-${k + 1}`, g, 'accent', r, F + 0.06, 0.06), paper))
  FOOD_TABLES.forEach(([u, v], k) => put(boxUV(`food-table-${k + 1}`, g, 'white', [u - 0.6, v - 0.6, u + 0.6, v + 0.6], F, 0.75), 'tableTop'))
  CARD_TABLES.forEach((r, k) => put(boxUV(`card-table-${k + 1}`, g, 'accent', r, F, 0.75), 'feltGreen'))
  put(boxUV('loteria-table', g, 'accent', LOTERIA, F, 0.75), 'tableRed')
  put(deckUV('kids-mat', g, 'green', KIDS, F + 0.06, 0.06), 'mat')
}

// ── the stage, its chairs and its lighting truss ─────────────────────────────────────────────────────────────────

export const STAGE: R4 = [108, -8, IU1 - 0.06, 4]
export const STAGE_Y = F + 1.0
/** its two front flights (v), down to the floor west of it */
export const STAGE_STEPS = [-6.4, 2.4]
const STEP_RUN = 1.8
export const STEP_W = 2.0
/** the chairs: rows (u) facing the stage, in two blocks (v) */
export const CHAIR_ROWS = Array.from({ length: 8 }, (_, k) => 90 + 1.15 * k)
export const CHAIR_BLOCKS: [number, number][] = [[-8.4, -2.6], [-0.6, 4.4]]
export const CHAIR_PITCH = 0.58
export const CHAIR_DEPTH = 0.5
/** the sound desk, behind the chairs' middle aisle */
export const FOH: R4 = [85.6, -2.3, 87.2, -0.8]
export const TOWERS: V2[] = [[108.6, -7.5], [108.6, 3.5]]
export const TOWER_TOP = 7.6
export const BACKDROP: R4 = [117.9, -7.8, 118.1, 3.8]
export const SPEAKERS: R4[] = [[110.2, -7.8, 111.2, -6.6], [110.2, 2.6, 111.2, 3.8]]
export const CASES: R4[] = [[110.5, 8.0, 112.5, 9.0], [113.0, 8.0, 115.0, 9.0], [110.5, 9.4, 112.0, 10.4]]

function escena() {
  const g = 'escena'
  put(deckUV('stage', g, 'accent', STAGE, STAGE_Y, STAGE_Y - F), 'stageWood')
  STAGE_STEPS.forEach((v, k) => {
    put({ kind: 'stair', id: `stage-steps-${k + 1}`, group: g, role: 'concrete', from: N(STAGE[0] - STEP_RUN, F, v), to: N(STAGE[0], STAGE_Y, v), width: STEP_W, rails: false } satisfies Stair, 'stageWood')
  })
  put(boxUV('backdrop', g, 'white', BACKDROP, STAGE_Y, 6.0), 'panel')
  SPEAKERS.forEach((r, k) => put(boxUV(`speaker-${k + 1}`, g, 'steel', r, STAGE_Y, 1.9), 'speaker'))
  TOWERS.forEach(([u, v], k) => {
    put({ kind: 'truss', id: `light-tower-${k + 1}`, group: g, role: 'steel', from: N(u, STAGE_Y, v), to: N(u, TOWER_TOP, v), width: 0.4, depth: 0.4, yaw: YAW_U }, 'truss')
  })
  put({ kind: 'truss', id: 'light-truss', group: g, role: 'steel', from: N(TOWERS[0]![0], TOWER_TOP - 0.2, TOWERS[0]![1] + 0.2), to: N(TOWERS[1]![0], TOWER_TOP - 0.2, TOWERS[1]![1] - 0.2), width: 0.4, depth: 0.4 }, 'truss')
  CHAIR_ROWS.forEach((u, k) =>
    CHAIR_BLOCKS.forEach(([v0, v1], j) => put(boxUV(`chairs-${k + 1}-${j + 1}`, g, 'accent', [u, v0, u + CHAIR_DEPTH, v1], F, 0.85), 'chair')),
  )
  put(boxUV('foh-desk', g, 'steel', FOH, F, 1.0), 'speaker')
  CASES.forEach((r, k) => put(boxUV(`case-${k + 1}`, g, 'steel', r, F, 1.0), 'speaker'))
}

shell()
lobby()
acero()
feria()
escena()

export const PARTS: Part[] = parts

// ── the check ─────────────────────────────────────────────────────────────────────────────────────────────────────

const REQUIRED = ['floor', 'wall-s-1', 'wall-n-1', 'gable-w-1', 'gable-e-1', 'ceiling-s', 'ceiling-n', 'ceiling-aisle', 'info-desk', 'flywheel', 'roller-table', 'stage', 'island-back']

/** its own rules: every wall inside the exterior's (0.3 m in from its faces), no part above its ceiling */
function inside(ps: Part[]): string[] {
  const out: string[] = []
  for (const p of ps) {
    if (p.kind !== 'wall') continue
    // its slab's four corners, in the nave's frame
    const [dx, dz] = [p.to[0] - p.from[0], p.to[1] - p.from[1]]
    const l = Math.hypot(dx, dz) || 1
    const [nx, nz] = [(-dz / l) * (p.thick / 2), (dx / l) * (p.thick / 2)]
    for (const [x, z] of [p.from, p.to]) {
      for (const k of [-1, 1]) {
        const [qx, qz] = [x + k * nx, z + k * nz]
        const u = C * qx + S * qz
        const v = S * qx - C * qz
        if (u < UW + 0.3 - 1e-3 || u > UE - 0.3 + 1e-3 || v < -17.6 + 0.3 - 1e-3 || v > 17.5 - 0.3 + 1e-3) out.push(`inside: ${p.id} reaches past 0.3 m inside the exterior's walls at (u ${u.toFixed(2)}, v ${v.toFixed(2)})`)
      }
    }
  }
  return out
}

export const SPEC: BlueprintSpec = {
  groups: {
    shell: "the hall's floor, walls, doors, columns, ceilings and partitions",
    lobby: 'the lobby: its paving, the information desk, the taquilla, the shop, the café, the coil, benches and pots',
    acero: "the Ala Acero: the mill's drive and roll stands, the history panels, the hand mill, the ladle, the cart, the maqueta",
    feria: "the Ala Maestranza's fair: its stands, carpets, food court, card and Lotería tables, the kids' corner",
    escena: 'the stage, its flights, backdrop, speakers and lighting truss, the chairs and the sound desk',
  },
  required: REQUIRED,
  site: { x: [-140, 140], z: [-80, 80] },
  crossings: [
    // the columns stand through the floor slab to the ground
    [/^column/, /^floor$/, 'the columns stand on the ground through the floor'],
    [/^axle$/, /^(pedestal-\d|flywheel)$/, "the drive's axle runs through its bearings and the flywheel's hub"],
  ],
  rules: [inside],
  coplanar: true,
}

/** the interior's blueprint problems: an empty list, or it isn't right */
export const checkInterior = (ps: Part[] = PARTS) => checkKit(ps, SPEC)
