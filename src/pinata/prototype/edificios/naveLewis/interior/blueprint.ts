// PROTOTYPE — Nave Lewis inside (docs/reference/places/fundidora/naveLewis-interior.md): the Centro de Exposiciones
// Fundidora in the 1956 Molino de Combinación Lewis's 244 × 39 m hall, as the kit's parts, in the nave's own frame
// (../info.ts N, P: u along the nave toward the east gable, v across it toward the north side; metres; ground y = 0).
//
// The hall is two large wings and a small centre (the user, 2026-10-10; El Norte rents it as the Lobby, the Ala Acero
// and the Ala Maestranza). The centre is the lobby behind the main south doors (u −37.3…0.7, 38 m, round the main
// entrance box and the Domo's tunnel), shut off from each wing by a real wall up to the roof, with a wide doorway in
// the high shed and a narrow one in the north aisle:
//   the centre (Lobby)          the main doors, the information desk, the taquilla, the shop, a plaque to the mill, a
//                               turning sign drum, the tunnel north to the Domo
//   the west wing (Ala Acero)   Egypt (the 2007 "Isis y la Serpiente Emplumada"'s Egyptian half, Zahi Hawass's): a
//                               temple pylon for its door, obelisks, seated colossi, a gold mask turning in its case,
//                               sarcophagi in vitrines, a model of the Giza pyramids, a walk-through tomb (an antechamber
//                               and a burial chamber), hieroglyph walls, display cases, a sphinx, Anubis; its windows
//                               blacked out, a night-blue starred ceiling, spotlights
//   the east wing (Ala Maestranza)  Mesoamerica (the exhibition's other half): a portal with a stepped-fret frieze,
//                               two Olmec heads, a Maya stela and its altar, a model of a stepped temple, the Aztec Sun
//                               Stone, a Chac Mool, codex screens, display cases; and at its east end, behind white
//                               drapes, by its own east doors, a small wedding (round tables, a dance floor, papel
//                               picado, the couple's table, a cake, a piñata)
// The shell: walls inset 0.3 m inside the exterior's (glass to 7 m on the south and the gables, 5 m on the north, as the
// outside's bands; blacked out in Egypt), a door in each of the exterior's entrances (the main box, the west bump, the
// SE box) and one north into the Domo's landing block; the column line at v 5.7 between the high shed and the low north
// aisle; ceilings 0.45 m under the exterior's roofs.
import { type BlueprintSpec, checkBlueprint as checkKit } from '../../kit/check'
import type { Box, Canopy, Deck, Group, Part, Role, V2, V3, Vessel, Wall } from '../../kit/parts'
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

// ── the doors and the three parts ─────────────────────────────────────────────────────────────────────────────────

/** the main doors, in the main entrance box (u −26…−4) */
export const DOOR_MAIN: [number, number] = [-16, -6]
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
/** the walls between the centre and the wings (their centre lines, between two trusses), their doorways (v) and heights */
export const XW = -37.3
export const XE = 0.7
export const X_DOOR: [number, number] = [-6, 0]
export const X_DOOR_H = 4.6
export const X_AISLE: [number, number] = [9.5, 12.5]
export const X_AISLE_H = 3.2
/** the three parts' inner faces along u */
export const WEST: [number, number] = [IU0, XW - T / 2]
export const CENTRE: [number, number] = [XW + T / 2, XE - T / 2]
export const EAST: [number, number] = [XE + T / 2, IU1]
/** which part a point along u is in */
export const partAt = (u: number): 'w' | 'c' | 'e' => (u < XW ? 'w' : u < XE ? 'c' : 'e')

// ── builders ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** each part's paper (./paint.ts PAPER's keys), by id */
export const PAPER_OF = new Map<string, string>()
const parts: Part[] = []
function put<T extends Part>(p: T, paper: string): T {
  parts.push(p)
  PAPER_OF.set(p.id, paper)
  return p
}

export type R4 = [number, number, number, number]
/** a block standing at y0 on the plan rectangle u0…u1 × v0…v1, h tall */
export const boxUV = (id: string, group: Group, role: Role, [u0, v0, u1, v1]: R4, y0: number, h: number): Box => ({
  kind: 'box', id, group, role, at: N((u0 + u1) / 2, y0, (v0 + v1) / 2), size: [Math.abs(u1 - u0), h, Math.abs(v1 - v0)], yaw: YAW_U,
})
/** a block centred on (u, v), du × dv, turned by `turn` (rad, from u toward v) */
const boxTurned = (id: string, group: Group, role: Role, u: number, v: number, du: number, dv: number, y0: number, h: number, turn: number): Box => ({
  kind: 'box', id, group, role, at: N(u, y0, v), size: [du, h, dv], yaw: YAW_U - turn,
})
const wallUV = (id: string, group: Group, u0: number, v0: number, u1: number, v1: number, height: number, thick = T): Wall => ({
  kind: 'wall', id, group, role: 'grey', from: P(u0, v0), to: P(u1, v1), height, thick, rail: 0,
})
const rect = (u0: number, v0: number, u1: number, v1: number): V2[] => [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)]
const deckUV = (id: string, group: Group, role: Role, [u0, v0, u1, v1]: R4, y: number, thick: number): Deck => ({
  kind: 'deck', id, group, role, y, thick, rails: false, outline: rect(u0, v0, u1, v1),
})
const sheetUV = (id: string, group: Group, corners: [V3, V3, V3, V3]): Canopy => ({ kind: 'canopy', id, group, role: 'grey', corners, thick: CT, posts: false })
const round = (id: string, group: Group, role: Role, u: number, y: number, v: number, profile: [number, number][], sides = 16): Vessel => ({
  kind: 'vessel', id, group, role, at: N(u, y, v), profile, sides,
})

/** the glass band's top for each wall (the rest of it is panels) */
export const GLASS_TO = new Map<string, number>()
/** the walls between the centre and the wings: their two faces' papers [the centre's side, the wing's side] and the wing's
 *  side (+1: the wing is toward +u) */
export const TWO_FACED = new Map<string, { papers: [string, string]; wing: 1 | -1 }>()

// ── the shell ─────────────────────────────────────────────────────────────────────────────────────────────────────

const WING_PAPER = { w: 'egyptWall', c: 'wall', e: 'wall' } as const

function shell() {
  const g = 'shell'
  // the floors, one per part (the west wing's dark), under the walls to their outer faces
  put(deckUV('floor-w', g, 'concrete', [UW_C - T / 2, V_HI0, XW, V_AI1], F, F), 'egyptFloor')
  put(deckUV('floor-c', g, 'concrete', [XW, V_HI0, XE, V_AI1], F, F), 'floor')
  put(deckUV('floor-e', g, 'concrete', [XE, V_HI0, UE_C + T / 2, V_AI1], F, F), 'floor')
  // the long walls, between the gables' and the cross walls' faces, less the doors (each with a lintel over it); the
  // west wing's blacked out
  const long = (id: string, v: number, h: number, runs: [number, number][]) =>
    runs.forEach(([a, b], k) => {
      const part = partAt((a + b) / 2)
      put(wallUV(`${id}-${k + 1}`, g, a, v, b, v, h), WING_PAPER[part])
      GLASS_TO.set(`${id}-${k + 1}`, part === 'w' ? 0 : h > 8 ? GLASS_S : GLASS_N)
    })
  long('wall-s', VS_C, H_HIGH, [WEST, [CENTRE[0], DOOR_MAIN[0]], [DOOR_MAIN[1], CENTRE[1]], [EAST[0], DOOR_EAST[0]], [DOOR_EAST[1], IU1]])
  long('wall-n', VN_C, H_NORTH, [WEST, [CENTRE[0], DOOR_DOMO[0]], [DOOR_DOMO[1], CENTRE[1]], EAST])
  put(boxUV('lintel-main', g, 'grey', [DOOR_MAIN[0], VS_C - T / 2, DOOR_MAIN[1], VS_C + T / 2], GLASS_S, H_HIGH - GLASS_S), 'wall')
  put(boxUV('lintel-east', g, 'grey', [DOOR_EAST[0], VS_C - T / 2, DOOR_EAST[1], VS_C + T / 2], GLASS_S, H_HIGH - GLASS_S), 'wall')
  put(boxUV('lintel-domo', g, 'grey', [DOOR_DOMO[0], VN_C - T / 2, DOOR_DOMO[1], VN_C + T / 2], DOOR_DOMO_H, H_NORTH - DOOR_DOMO_H), 'bronze')
  // the gables: the high shed's part to the eaves' line, the aisle's to its ceiling (the west one blacked out)
  const gable = (id: string, u: number, paper: string, runs: [number, number, number, number][]) =>
    runs.forEach(([a, b, h, glass], k) => {
      put(wallUV(`${id}-${k + 1}`, g, u, a, u, b, h), paper)
      GLASS_TO.set(`${id}-${k + 1}`, glass)
    })
  gable('gable-w', UW_C, 'egyptWall', [[V_HI0, DOOR_WEST[0], H_HIGH, 0], [DOOR_WEST[1], V_HI1, H_HIGH, 0], [V_HI1, V_AI1, H_NORTH, 0]])
  gable('gable-e', UE_C, 'wall', [[V_HI0, V_HI1, H_HIGH, GLASS_S], [V_HI1, V_AI1, H_NORTH, GLASS_N]])
  put(boxUV('lintel-west', g, 'grey', [UW_C - T / 2, DOOR_WEST[0], UW_C + T / 2, DOOR_WEST[1]], GLASS_S, H_HIGH - GLASS_S), 'egyptWall')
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
  // the walls between the centre and the wings, up to the roof: the high shed's part to the eaves' line (its gable
  // closed above it in the ceilings), a wide doorway with a lintel; the aisle's to its ceiling, a narrow doorway
  for (const [id, u, wing] of [['cross-w', XW, -1], ['cross-e', XE, 1]] as const) {
    const papers: [string, string] = ['wall', wing < 0 ? 'egyptWall' : 'mesoWall']
    const two = (pid: string) => TWO_FACED.set(pid, { papers, wing })
    for (const [k, a, b, h] of [[1, IV0, X_DOOR[0], H_HIGH], [2, X_DOOR[1], V_HI1, H_HIGH], [3, V_HI1, X_AISLE[0], H_NORTH], [4, X_AISLE[1], IV1, H_NORTH]] as const) {
      put(wallUV(`${id}-${k}`, g, u, a, u, b, h), 'wall')
      two(`${id}-${k}`)
    }
    put(boxUV(`${id}-lintel`, g, 'grey', [u - T / 2, X_DOOR[0], u + T / 2, X_DOOR[1]], X_DOOR_H, H_HIGH - X_DOOR_H), 'wall')
    put(boxUV(`${id}-lintel-aisle`, g, 'grey', [u - T / 2, X_AISLE[0], u + T / 2, X_AISLE[1]], X_AISLE_H, H_NORTH - X_AISLE_H), 'wall')
    two(`${id}-lintel`)
    two(`${id}-lintel-aisle`)
  }
  // the column line, a column under every truss, from the floor to the ceiling over it
  TRUSS_U.forEach((u, k) => {
    put({ kind: 'beam', id: `column-${k + 1}`, group: g, role: 'steel', from: N(u, 0, VC), to: N(u, yHigh(V_HI1) - CT, VC), width: COL, depth: COL, yaw: YAW_U }, 'steelBlue')
  })
  // the ceilings, per part (the west wing's a starry night): the high shed's two slopes, the aisle's lean-to
  const hi = (u: number, v: number): V3 => N(u, yHigh(v), v)
  const ai = (u: number, v: number): V3 => N(u, yAisle(v), v)
  for (const [k, a, b, paper, low] of [['w', UW_C - T / 2, XW, 'starCeiling', 'starCeiling'], ['c', XW, XE, 'ceiling', 'ceilingLow'], ['e', XE, UE_C + T / 2, 'ceiling', 'ceilingLow']] as const) {
    put(sheetUV(`ceiling-s-${k}`, g, [hi(a, V_HI0), hi(b, V_HI0), hi(b, V_RIDGE), hi(a, V_RIDGE)]), paper)
    put(sheetUV(`ceiling-n-${k}`, g, [hi(a, V_RIDGE), hi(b, V_RIDGE), hi(b, V_HI1), hi(a, V_HI1)]), paper)
    put(sheetUV(`ceiling-aisle-${k}`, g, [ai(a, V_HI1), ai(b, V_HI1), ai(b, V_AI1), ai(a, V_AI1)]), low)
  }
}

// ── stands (the centre's taquilla and shop): a back panel, a side panel, a counter ───────────────────────────────

export interface Stand {
  id: string
  /** its middle along u, its back line's v (the back panel's front face), and the way it faces (+1: toward +v) */
  u: number
  vb: number
  dir: 1 | -1
  w: number
  name: string
  board: string
  ink: string
  goods: string
}
export const STAND_DEPTH = 2.6
const BACK_H = 2.5
export const STANDS: Stand[] = []

function stand(id: string, group: Group, u0: number, vb: number, dir: 1 | -1, w: number, [name, board, ink, goods]: [string, string, string, string]) {
  const vBack = vb - dir * 0.12
  put(boxUV(`${id}-back`, group, 'white', [u0, Math.min(vb, vBack), u0 + w, Math.max(vb, vBack)], F, BACK_H), 'panel')
  const u = u0 + w / 2
  STANDS.push({ id, u, vb, dir, w, name, board, ink, goods })
  for (const [k, e] of [['w', u0], ['e', u0 + w]] as const) {
    const v1 = vb + dir * (STAND_DEPTH - 0.2)
    put(boxUV(`${id}-side-${k}`, group, 'white', [e - 0.05, Math.min(vb, v1), e + 0.05, Math.max(vb, v1)], F, BACK_H - 0.3), 'panel')
  }
  const vf = vb + dir * STAND_DEPTH
  const vc = vf - dir * 0.6
  put(boxUV(`${id}-counter`, group, 'accent', [u - w / 2 + 0.35, Math.min(vf, vc), u + w / 2 - 0.35, Math.max(vf, vc)], F, 1.0), `counter:${board}`)
}

// ── the centre: the lobby ─────────────────────────────────────────────────────────────────────────────────────────

/** the lobby's red paving, in front of the main doors */
export const RUG: R4 = [-27.4, IV0 + 0.5, -6, -7.5]
export const INFO: R4 = [-17.5, -6.0, -12.5, -5.2]
/** the plaque to the Molino Lewis, on its lectern */
export const PLAQUE: R4 = [-31.6, 0.4, -30.4, 0.8]
export const BENCHES: R4[] = [
  [-35.5, -12.5, -33.1, -11.95], [-35.5, 3.0, -33.1, 3.55], [-3.6, 3.0, -1.2, 3.55], [-27, 9.6, -24.6, 10.15], [-16, 9.6, -13.6, 10.15],
]
export const POTS: V2[] = [[-21.6, -15.4], [-8.4, -15.4], [-21.6, -8.4], [-8.4, -8.4], [99.4, -15.6], [114.6, -15.6]]

function centro() {
  const g = 'centro'
  put(deckUV('rug-lobby', g, 'rust', RUG, F + 0.06, 0.06), 'redPave')
  put(boxUV('info-desk', g, 'accent', INFO, F, 1.05), 'desk')
  put(boxUV('plaque', g, 'steel', PLAQUE, F, 1.15), 'steel')
  BENCHES.forEach((r, k) => put(boxUV(`bench-${k + 1}`, g, 'concrete', r, F, 0.45), 'granite'))
  POTS.forEach(([u, v], k) => put(round(`pot-${k + 1}`, k < 4 ? g : 'boda', 'white', u, F, v, [[0, 0], [0.32, 0], [0.42, 0.55], [0.36, 0.6], [0, 0.6]], 10), 'pot'))
  stand('taquilla', g, -32.2, IV0 + 0.18, 1, 4.4, ['TAQUILLA', '#1f9e9a', '#fdf6e3', 'tickets'])
  stand('tienda', g, -4.8, IV0 + 0.18, 1, 4.4, ['TIENDA DEL MUSEO', '#c2302f', '#fdf6e3', 'replicas'])
}

// ── the west wing: Egypt ─────────────────────────────────────────────────────────────────────────────────────────

/** the pylon's two towers, on the centre's side of the west wall, either side of its doorway */
export const PYLONS: R4[] = [[XW + T / 2, -10.6, XW + T / 2 + 1.4, -6.2], [XW + T / 2, 0.2, XW + T / 2 + 1.4, 4.6]]
export const PYLON_H = 7.6
/** the obelisks just inside, either side of the way in */
export const OBELISKS: V2[] = [[-41.8, -8.2], [-41.8, 2.2]]
export const OBELISK_H = 6.2
/** the seated colossi, facing the way in (east) */
export const COLOSSI: V2[] = [[-48.5, -10.6], [-48.5, 3.4]]
/** the gold mask's plinth and case (it turns in it) */
export const MASK = { u: -56, v: -3 }
/** the sarcophagi in their vitrines */
export const COFFINS = [-64.5, -71, -77.5]
export const COFFIN_V = -10.4
/** the model of the Giza plateau */
export const GIZA: R4 = [-93, -7.5, -84, 1.5]
/** the walk-through tomb: its outline, its two rooms split at TOMB_MID, the door in (east), the door between, the way
 *  out (north) */
export const TOMB: R4 = [-119, -14, -101, -2]
export const TOMB_MID = -109
export const TOMB_IN: [number, number] = [-7, -5]
export const TOMB_INNER: [number, number] = [-10, -8]
export const TOMB_OUT: [number, number] = [-105, -103]
export const TOMB_H = 3.4
const TOMB_T = 0.4
export const SARCOPHAGUS: R4 = [-116.4, -9.8, -113.4, -8.2]
export const OFFERING: R4 = [-112.2, -13.0, -111.2, -12.2]
/** the ka statues guarding the burial chamber's door, Anubis at the tomb's door */
export const GUARDIANS: V2[] = [[-108.3, -11.2], [-108.3, -6.8]]
export const ANUBIS: V2 = [-99.3, -9.4]
/** the hieroglyph walls in the aisle, the vitrines along the north wall, the sphinx */
export const GLYPH_WALLS: [number, number][] = [[-114, -104], [-98, -88], [-80, -70]]
export const GLYPH_V = 11
export const CASES_W = [-118, -110, -102, -94, -86, -78, -70, -62, -54, -46]
export const CASE_V = 15.3
export const SPHINX: R4 = [-66, 9.6, -60, 12.0]

function egipto() {
  const g = 'egipto'
  PYLONS.forEach((r, k) => put(boxUV(`pylon-${k + 1}`, g, 'concrete', r, F, PYLON_H), 'sandstone'))
  OBELISKS.forEach(([u, v], k) => {
    put(boxUV(`obelisk-base-${k + 1}`, g, 'concrete', [u - 0.75, v - 0.75, u + 0.75, v + 0.75], F, 0.7), 'granite')
    put(boxUV(`obelisk-${k + 1}`, g, 'rust', [u - 0.42, v - 0.42, u + 0.42, v + 0.42], F + 0.7, OBELISK_H), 'redGranite')
  })
  COLOSSI.forEach(([u, v], k) => {
    put(boxUV(`colossus-plinth-${k + 1}`, g, 'concrete', [u - 1.6, v - 1.4, u + 1.6, v + 1.4], F, 0.5), 'sandstone')
    put(boxUV(`colossus-${k + 1}`, g, 'concrete', [u - 1.3, v - 1.0, u + 1.1, v + 1.0], F + 0.5, 4.6), 'sandstone')
  })
  put(boxUV('mask-plinth', g, 'white', [MASK.u - 0.8, MASK.v - 0.8, MASK.u + 0.8, MASK.v + 0.8], F, 1.0), 'egyptPlinth')
  put(boxUV('mask-case', g, 'glass', [MASK.u - 0.65, MASK.v - 0.65, MASK.u + 0.65, MASK.v + 0.65], F + 1.0, 1.25), 'glass')
  COFFINS.forEach((u, k) => {
    put(boxUV(`coffin-plinth-${k + 1}`, g, 'white', [u - 1.5, COFFIN_V - 0.75, u + 1.5, COFFIN_V + 0.75], F, 0.6), 'egyptPlinth')
    put(boxUV(`coffin-case-${k + 1}`, g, 'glass', [u - 1.4, COFFIN_V - 0.65, u + 1.4, COFFIN_V + 0.65], F + 0.6, 0.9), 'glass')
  })
  put(boxUV('giza', g, 'concrete', GIZA, F, 0.8), 'sand')
  // the tomb: its walls, the lintels over its doors, the sarcophagus and the offering table in the burial chamber
  const [t0, s0, t1, s1] = TOMB
  const tw = (id: string, u0: number, v0: number, u1: number, v1: number) => put(wallUV(id, g, u0, v0, u1, v1, TOMB_H, TOMB_T), 'sandstone')
  tw('tomb-s', t0 - TOMB_T / 2, s0, t1 + TOMB_T / 2, s0)
  tw('tomb-n-1', t0 - TOMB_T / 2, s1, TOMB_OUT[0], s1)
  tw('tomb-n-2', TOMB_OUT[1], s1, t1 + TOMB_T / 2, s1)
  tw('tomb-w', t0, s0, t0, s1)
  tw('tomb-e-1', t1, s0, t1, TOMB_IN[0])
  tw('tomb-e-2', t1, TOMB_IN[1], t1, s1)
  tw('tomb-mid-1', TOMB_MID, s0, TOMB_MID, TOMB_INNER[0])
  tw('tomb-mid-2', TOMB_MID, TOMB_INNER[1], TOMB_MID, s1)
  const lintel = (id: string, r: R4) => put(boxUV(id, g, 'concrete', r, 2.4, TOMB_H - 2.4), 'sandstone')
  lintel('tomb-lintel-in', [t1 - TOMB_T / 2, TOMB_IN[0], t1 + TOMB_T / 2, TOMB_IN[1]])
  lintel('tomb-lintel-inner', [TOMB_MID - TOMB_T / 2, TOMB_INNER[0], TOMB_MID + TOMB_T / 2, TOMB_INNER[1]])
  lintel('tomb-lintel-out', [TOMB_OUT[0], s1 - TOMB_T / 2, TOMB_OUT[1], s1 + TOMB_T / 2])
  put(boxUV('tomb-sarcophagus', g, 'concrete', SARCOPHAGUS, F, 1.15), 'redGranite')
  put(boxUV('tomb-offering', g, 'accent', OFFERING, F, 0.7), 'wood')
  GUARDIANS.forEach(([u, v], k) => put(boxUV(`guardian-${k + 1}`, g, 'steel', [u - 0.35, v - 0.4, u + 0.35, v + 0.4], F, 2.3), 'black'))
  put(boxUV('anubis', g, 'steel', [ANUBIS[0] - 0.5, ANUBIS[1] - 0.6, ANUBIS[0] + 0.5, ANUBIS[1] + 0.6], F, 2.9), 'black')
  // the hieroglyph walls in the aisle, the vitrines, the sphinx
  GLYPH_WALLS.forEach(([a, b], k) => put(wallUV(`glyph-wall-${k + 1}`, g, a, GLYPH_V, b, GLYPH_V, 3.4, 0.3), 'sandstone'))
  CASES_W.forEach((u, k) => {
    put(boxUV(`case-w-${k + 1}`, g, 'white', [u - 0.7, CASE_V - 0.45, u + 0.7, CASE_V + 0.45], F, 0.9), 'egyptPlinth')
    put(boxUV(`case-w-${k + 1}-glass`, g, 'glass', [u - 0.62, CASE_V - 0.38, u + 0.62, CASE_V + 0.38], F + 0.9, 0.8), 'glass')
  })
  put(boxUV('sphinx-plinth', g, 'concrete', SPHINX, F, 0.5), 'granite')
  put(boxUV('sphinx', g, 'concrete', [SPHINX[0] + 0.3, SPHINX[1] + 0.3, SPHINX[2] - 0.3, SPHINX[3] - 0.3], F + 0.5, 2.2), 'sandstone')
}

// ── the east wing: Mesoamerica ───────────────────────────────────────────────────────────────────────────────────

/** the portal on the centre's side of the east wall: two pillars and a stepped-fret frieze over them */
export const PORTAL: R4[] = [[XE - T / 2 - 1.2, -7.4, XE - T / 2, -6.2], [XE - T / 2 - 1.2, 0.2, XE - T / 2, 1.4]]
export const PORTAL_H = 6
/** the Olmec heads, the stela and its altar, the stepped temple model, the Sun Stone, the Chac Mool */
export const OLMECS: V2[] = [[8.5, -10.6], [8.5, 3.4]]
export const STELA = { u: 20, v: -3 }
export const TEMPLE = { u: 35, v: -3, w: 10 }
export const TEMPLE_TIERS = [1.0, 0.9, 0.8, 0.7, 0.6]
export const SUN = { u: 51, v: -3, r: 1.8, t: 0.55, y: F + 0.5 }
export const CHACMOOL: R4 = [60, -11.4, 62.6, -9.8]
/** the codex screens zig-zagging down the aisle, the vitrines along the south wall */
export const CODEX = { u0: 9, v: 11, n: 10, w: 3 }
export const CASES_E = [8, 16, 24, 32, 40, 48, 56, 64, 72]
export const CASE_E_V = -15.2

function meso() {
  const g = 'meso'
  PORTAL.forEach((r, k) => put(boxUV(`portal-${k + 1}`, g, 'concrete', r, F, PORTAL_H), 'stone'))
  put(boxUV('portal-frieze', g, 'concrete', [PORTAL[0]![0], PORTAL[0]![1], PORTAL[0]![2], PORTAL[1]![3]], F + PORTAL_H, 1.3), 'stone')
  OLMECS.forEach(([u, v], k) => {
    put(boxUV(`olmec-plinth-${k + 1}`, g, 'concrete', [u - 1.4, v - 1.4, u + 1.4, v + 1.4], F, 0.3), 'stone')
    put(round(`olmec-${k + 1}`, g, 'steel', u, F + 0.3, v, [[0, 0], [0.95, 0], [1.12, 0.6], [1.15, 1.4], [1.05, 2.1], [0.75, 2.6], [0, 2.75]], 14), 'basalt')
  })
  put(boxUV('stela-plinth', g, 'concrete', [STELA.u - 0.6, STELA.v - 1.3, STELA.u + 0.6, STELA.v + 1.3], F, 0.25), 'stone')
  put(boxUV('stela', g, 'concrete', [STELA.u - 0.3, STELA.v - 0.95, STELA.u + 0.3, STELA.v + 0.95], F + 0.25, 4.2), 'stone')
  put(round('altar', g, 'concrete', STELA.u - 2.6, F, STELA.v, [[0, 0], [0.85, 0], [0.9, 0.6], [0.8, 0.7], [0, 0.7]], 12), 'stone')
  // the temple model: its tiers stacked, each resting on the one under it, the shrine on top
  let y = F
  TEMPLE_TIERS.forEach((h, k) => {
    const half = TEMPLE.w / 2 - k * 0.9
    put(boxUV(`temple-${k + 1}`, g, 'concrete', [TEMPLE.u - half, TEMPLE.v - half, TEMPLE.u + half, TEMPLE.v + half], y, h), 'stone')
    y += h
  })
  put(boxUV('temple-shrine', g, 'rust', [TEMPLE.u - 1.0, TEMPLE.v - 1.3, TEMPLE.u + 1.0, TEMPLE.v + 1.3], y, 1.0), 'templeRed')
  put(boxUV('sun-base', g, 'concrete', [SUN.u - 0.6, SUN.v - 1.3, SUN.u + 0.6, SUN.v + 1.3], F, 0.5), 'stone')
  put({ kind: 'vessel', id: 'sun-stone', group: g, role: 'concrete', at: N(SUN.u - SUN.t / 2, SUN.y + SUN.r, SUN.v), axis: U_DIR, profile: [[0, 0], [SUN.r, 0], [SUN.r, SUN.t], [0, SUN.t]], sides: 32 } satisfies Vessel, 'basalt')
  put(boxUV('chacmool', g, 'concrete', CHACMOOL, F, 0.5), 'stone')
  // the codex screens, alternately turned
  for (let k = 0; k < CODEX.n; k++) {
    const turn = (k % 2 ? -1 : 1) * 0.35
    const run = CODEX.w * Math.cos(0.35)
    put(boxTurned(`codex-${k + 1}`, g, 'white', CODEX.u0 + run * (k + 0.5), CODEX.v, CODEX.w, 0.08, F, 2.4, turn), 'codexBack')
  }
  CASES_E.forEach((u, k) => {
    put(boxUV(`case-e-${k + 1}`, g, 'white', [u - 0.7, CASE_E_V - 0.45, u + 0.7, CASE_E_V + 0.45], F, 0.9), 'mesoPlinth')
    put(boxUV(`case-e-${k + 1}-glass`, g, 'glass', [u - 0.62, CASE_E_V - 0.38, u + 0.62, CASE_E_V + 0.38], F + 0.9, 0.8), 'glass')
  })
}

// ── the east wing's end: a wedding ───────────────────────────────────────────────────────────────────────────────

/** the drapes closing off the wedding (u), their opening (v) */
export const DRAPE_U = 84
export const DRAPE_OPEN: [number, number] = [-3.5, 1.5]
export const DRAPE_H = 3.6
export const DANCE: R4 = [97, -6.5, 107, 2.5]
/** the round tables (u, v), r 0.8 */
export const TABLES: V2[] = [
  [88.54, -12], [88.5, -7], [88.5, -2], [88.5, 3], [93.5, -12.5], [93.5, -8], [93.5, 3.2],
  [103, -11.5], [110, -11.5], [89, 10.5], [95.5, 11.5], [102.5, 11.5], [109.5, 11.5],
]
export const TABLE_R = 0.8
export const HEAD_TABLE: R4 = [114.6, -6.5, 115.8, 0.5]
export const CAKE: R4 = [114.6, 3.0, 115.6, 4.0]
/** the flowered backdrop behind the couple's table */
export const BACKDROP: R4 = [117.4, -6.8, 117.6, 0.8]
export const PINATA = { u: TRUSS_U[29]!, v: 1.2, y: 3.6 }

function boda() {
  const g = 'boda'
  put(wallUV('drape-1', g, DRAPE_U, IV0, DRAPE_U, DRAPE_OPEN[0], DRAPE_H, 0.12), 'drape')
  put(wallUV('drape-2', g, DRAPE_U, DRAPE_OPEN[1], DRAPE_U, IV1, DRAPE_H, 0.12), 'drape')
  put(deckUV('dance-floor', g, 'accent', DANCE, F + 0.06, 0.06), 'danceFloor')
  TABLES.forEach(([u, v], k) => put(round(`table-${k + 1}`, g, 'white', u, F, v, [[0, 0], [0.12, 0], [0.12, 0.7], [TABLE_R, 0.7], [TABLE_R, 0.76], [0, 0.76]], 14), 'tablecloth'))
  put(boxUV('head-table', g, 'white', HEAD_TABLE, F, 0.76), 'tablecloth')
  put(boxUV('cake-table', g, 'white', CAKE, F, 0.76), 'tablecloth')
  put(boxUV('backdrop', g, 'white', BACKDROP, F, 2.8), 'drape')
}

// ── the vestibules (the 2007 glass entrance boxes) and the Domo's landing block, for the park ──────────────────────

/** a glass vestibule inside an exterior entrance box: its plan inside the box's glass (0.3 m in), the side its doors
 *  face, its doorway, its floor (6 cm over the plaza or the red paving under it), its apron out to the paving */
export interface Vestibule {
  key: string
  r: R4
  front: 's' | 'w'
  door: [number, number]
  y: number
  apron: number
}
export const VEST_H = 12
export const VESTIBULES: Vestibule[] = [
  // the main box (u −26…−4, v −24.8…−17.6): its doors east of the globe's pool, onto the red paving
  { key: 'main', r: [-25.7, -24.5, -4.3, V_HI0], front: 's', door: [-13, -9], y: 0.22, apron: -25.02 },
  // the west bump (u −130.5…−124.7, v −11.6…4.1), onto the red paving
  { key: 'west', r: [-130.2, -11.3, UW_C - T / 2, 3.8], front: 'w', door: [-5, -1], y: 0.22, apron: -130.76 },
  // the SE box (u 97.6…119.2, v −36.2…−17.6), onto the lawn
  { key: 'east', r: [97.9, -35.9, 118.9, V_HI0], front: 's', door: [105, 109], y: F, apron: -36.6 },
]
/** the Domo's landing block (u −18.4…−0.6, v 17.5…25): a room behind the north wall's door, the tube's mouth in its
 *  north wall */
export const LANDING: R4 = [-18.1, V_AI1, -0.9, 24.7]
export const LANDING_H = 6.2
export const LANDING_Y = F + 0.06

function vestibulos() {
  const g = 'vestibulos'
  const t = 0.12
  for (const vb of VESTIBULES) {
    const [u0, v0, u1, v1] = vb.r
    const id = `vest-${vb.key}`
    put(deckUV(`${id}-floor`, g, 'concrete', vb.r, vb.y, vb.y), 'floor')
    const [d0, d1] = vb.door
    const glass = (wid: string, a0: number, b0: number, a1: number, b1: number) => {
      put(wallUV(wid, g, a0, b0, a1, b1, VEST_H, t), 'bronze')
      GLASS_TO.set(wid, VEST_H)
    }
    if (vb.front === 's') {
      const vf = v0 + t / 2
      put(deckUV(`${id}-apron`, g, 'concrete', [d0, vb.apron, d1, v0], vb.y, vb.y), 'floor')
      glass(`${id}-front-1`, u0, vf, d0, vf)
      glass(`${id}-front-2`, d1, vf, u1, vf)
      put(boxUV(`${id}-lintel`, g, 'glass', [d0, v0, d1, v0 + t], DOORWAY_H, VEST_H - DOORWAY_H), 'glass')
      glass(`${id}-side-w`, u0 + t / 2, v0, u0 + t / 2, v1)
      glass(`${id}-side-e`, u1 - t / 2, v0, u1 - t / 2, v1)
    } else {
      const uf = u0 + t / 2
      put(deckUV(`${id}-apron`, g, 'concrete', [vb.apron, d0, u0, d1], vb.y, vb.y), 'floor')
      glass(`${id}-front-1`, uf, v0, uf, d0)
      glass(`${id}-front-2`, uf, d1, uf, v1)
      put(boxUV(`${id}-lintel`, g, 'glass', [u0, d0, u0 + t, d1], DOORWAY_H, VEST_H - DOORWAY_H), 'glass')
      glass(`${id}-side-s`, u0, v0 + t / 2, u1, v0 + t / 2)
      glass(`${id}-side-n`, u0, v1 - t / 2, u1, v1 - t / 2)
    }
    const top = (u: number, v: number): V3 => N(u, VEST_H + CT, v)
    put(sheetUV(`${id}-ceiling`, g, [top(u0, v0), top(u1, v0), top(u1, v1), top(u0, v1)]), 'ceilingLow')
  }
  // the landing block's room (not 'landing': the kit reads that as a stair's landing)
  const [a0, b0, a1, b1] = LANDING
  put(deckUV('domo-room-floor', g, 'concrete', LANDING, LANDING_Y, LANDING_Y), 'floor')
  put(wallUV('domo-room-w', g, a0 + T / 2, b0, a0 + T / 2, b1, LANDING_H), 'wall')
  put(wallUV('domo-room-e', g, a1 - T / 2, b0, a1 - T / 2, b1, LANDING_H), 'wall')
  put(wallUV('domo-room-n', g, a0, b1 - T / 2, a1, b1 - T / 2, LANDING_H), 'wall')
  const top = (u: number, v: number): V3 => N(u, LANDING_H + CT, v)
  put(sheetUV('domo-room-ceiling', g, [top(a0, b0), top(a1, b0), top(a1, b1), top(a0, b1)]), 'ceilingLow')
}

shell()
vestibulos()
centro()
egipto()
meso()
boda()

export const PARTS: Part[] = parts

// ── the check ─────────────────────────────────────────────────────────────────────────────────────────────────────

const REQUIRED = ['floor-w', 'floor-c', 'floor-e', 'wall-s-1', 'wall-n-1', 'gable-w-1', 'gable-e-1', 'cross-w-1', 'cross-e-1', 'info-desk', 'giza', 'tomb-s', 'sun-stone', 'stela', 'olmec-1', 'dance-floor']

/** its own rules: every wall inside the exterior's (0.3 m in from its faces) */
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
        const box = p.id.startsWith('vest-main') ? [-26, -24.8, -4, -16.7] : p.id.startsWith('vest-west') ? [-130.5, -11.6, -123.8, 4.1] : p.id.startsWith('vest-east') ? [97.6, -36.2, UE, -16.7] : p.id.startsWith('domo-room') ? [-18.4, 16.9, -0.6, 25] : [UW, -17.6, UE, 17.5]
        const e = 1e-3
        if (u < box[0]! + 0.3 - e || u > box[2]! - 0.3 + e || v < box[1]! + 0.3 - e || v > box[3]! - 0.3 + e) out.push(`inside: ${p.id} reaches past 0.3 m inside the exterior's walls at (u ${u.toFixed(2)}, v ${v.toFixed(2)})`)
      }
    }
  }
  return out
}

export const SPEC: BlueprintSpec = {
  groups: {
    shell: "the hall's floors, walls, doors, the walls between its three parts, columns and ceilings",
    centro: 'the centre (the lobby): its paving, the information desk, the plaque, the taquilla, the shop, benches and pots',
    egipto: 'the west wing, Egypt: the pylon, obelisks, colossi, the gold mask, sarcophagi, the Giza model, the tomb, hieroglyph walls, vitrines, the sphinx, Anubis',
    meso: 'the east wing, Mesoamerica: the portal, Olmec heads, the stela and altar, the temple model, the Sun Stone, the Chac Mool, codex screens, vitrines',
    vestibulos: "the glass vestibules in the exterior's three entrance boxes, the Domo's landing block's room",
    boda: "the east wing's end, a wedding: the drapes, the dance floor, the round tables, the couple's table, the cake",
  },
  required: REQUIRED,
  site: { x: [-140, 140], z: [-80, 80] },
  crossings: [
    // the columns stand on the ground through the floor slab
    [/^column/, /^floor/, 'the columns stand on the ground through the floor'],
  ],
  rules: [inside],
  coplanar: true,
}

/** the interior's blueprint problems: an empty list, or it isn't right */
export const checkInterior = (ps: Part[] = PARTS) => checkKit(ps, SPEC)
