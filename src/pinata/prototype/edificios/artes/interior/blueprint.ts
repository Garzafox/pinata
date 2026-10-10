// PROTOTYPE — the Centro de las Artes's interiors' blueprint (docs/reference/places/fundidora/artes-interior.md): both
// naves, inside, in the kit's kinds, in the building's own frame (../info.ts: u along the naves toward their east gables,
// v across them toward the north, ground 0; N and P turn the frame into the world). Plain data: the walker's colliders
// are made from these (../../walk/colliders.ts), ./build.ts draws them and furnishes round them, and the spec at the end
// checks them with the kit's checkBlueprint.
//
// CdA I, the Nave Taller de Máquinas: the CINETECA NUEVO LEÓN and the FOTOTECA NUEVO LEÓN, entered by the glass doors
// under the dark canopy in the west gable (u04, u12). West to east: the lobby (the taquilla to the south, the dulcería to
// the north, the bookshop by the doors, a star piñata hanging over the middle); the Fototeca's ground-floor galleries on
// partitions and its stair up to the PLANTA ALTA (the upper-floor gallery the bulletins name, over the north half), where
// the projection booth looks into Sala 1 through a port; then the cinemas: SALA 1 in the nave (stadium rows rising west
// from the screen on the east gable), SALA 2 and SALA 3 in the south aisle, off a corridor between them and Sala 1, and the
// north aisle a corridor of coming-attractions lightboxes to Sala 1's door.
// CdA II, the Nave de Vaciados: the galleries of CONARTE, entered by the glass doors on the south side (w04): the Informes
// desk at the door, Galería 1 (paintings of the north-east's landscape on partitions) to the west, Galería 2 (textile
// sculptures on plinths and a kinetic sculpture) in the middle, the TEATRO (its stage to the west, rows of seats) over the
// north half of the middle, and the Taller (the artists' workshop) behind a low partition at the east end, over the SE
// annex's corner.
//
// Both naves' inner skins (their brick walls, gables and the columns of the nave's arcades) stand 0.3 m or more inside
// the exterior's walls (../blueprint.ts), cut at the aisle's eave (9.6 m): what's over that (the gables' tops, the
// clerestory walls, the trusses and the roof's underside) is drawn as the roof, a ceiling the stage hides from above.
import { type BlueprintSpec, checkBlueprint as checkKit } from '../../kit/check'
import { joinRails, openRails } from '../../kit/passes'
import type { Box, Deck, Group, Part, Role, Stair, V2, V3, Vessel, Wall } from '../../kit/parts'
import { N, NAVES, P, UV, YAW_BOX } from '../info'

export type InteriorGroup = 'I1' | 'I2' | 'I3' | 'I4' | 'II1' | 'II2' | 'II3'
export const GROUPS: Record<InteriorGroup, string> = {
  I1: "CdA I's inner skin: its brick walls and gables (the west doors' opening), the arcades' columns, its floor",
  I2: "CdA I's lobby: the taquilla, the dulcería, the bookshop, benches and planters",
  I3: "the Fototeca: the ground floor's partitions and the photo booth, the stair up to the planta alta, its gallery and the projection booth on it",
  I4: 'the cinemas: Sala 1 (its walls, stadium tiers, rows of seats, stage and screen), Sala 2 and Sala 3 in the south aisle',
  II1: "CdA II's inner skin: its brick walls and gables (the south doors' opening), the arcades' columns, its floor",
  II2: "CdA II's Informes desk, its galleries (Galería 1's partitions and benches, Galería 2's plinths and the kinetic sculpture's) and the Teatro (its walls, stage and rows)",
  II3: 'the Taller: its low partition, the paint table, the children\'s table, the turning model stand and the shelves',
}

// ── the naves' shells (the frame) ─────────────────────────────────────────────────────────────────────────────────

type R4 = [number, number, number, number]
/** each nave's exterior rectangle in the frame (u0, v0, u1, v1) */
export const SHELL: Record<'cda1' | 'cda2', R4> = Object.fromEntries(
  (['cda1', 'cda2'] as const).map((k) => {
    const n = NAVES[k]
    return [k, [n.u - n.length / 2, n.v - n.width / 2, n.u + n.length / 2, n.v + n.width / 2]]
  }),
) as Record<'cda1' | 'cda2', R4>
/** the inner skin's walls: 0.3 thick, their outer faces 0.3 inside the exterior's (centre lines 0.45 in) */
export const WALL_T = 0.3
const IN = 0.45
/** the cut: the long walls to the aisle's eave less the roof (the doll's house edge); the gables a hand lower, so no two
 *  tops meet flush where they lap at the corners */
export const LONG_H = 9.6
export const GABLE_H = 9.5
/** the floors' tops (paving, wood, carpet over the ground) */
export const FLOOR = 0.1

/** the arcades' column lines (v): the nave's south and north walls over the aisles (../blueprint.ts sectionOf) */
export const COLS = { cda1: { b: NAVES.cda1.v - NAVES.cda1.width / 2 + 10.5, c: NAVES.cda1.v + NAVES.cda1.width / 2 - 6.5 }, cda2: { b: NAVES.cda2.v - NAVES.cda2.width / 2 + 10.7, c: NAVES.cda2.v + NAVES.cda2.width / 2 - 4.25 } }
/** the ridge's line (v) and the entrances: CdA I's doors in its west gable on the nave's middle (u04), CdA II's on its
 *  south wall 11.88 east of its middle (w04) */
export const MID1 = (COLS.cda1.b + COLS.cda1.c) / 2
export const DOOR1 = { u: SHELL.cda1[0], v0: MID1 - 2.4, v1: MID1 + 2.4 }
export const DOOR2 = { v: SHELL.cda2[1], u0: NAVES.cda2.u + 11.88 - 2.2, u1: NAVES.cda2.u + 11.88 + 2.2 }
export const COL_W = 0.4

// ── builders in the frame ─────────────────────────────────────────────────────────────────────────────────────────

/** a block on the plan rectangle u0…u1 × v0…v1, standing at y0, h tall */
export const box = (id: string, group: Group, role: Role, [u0, v0, u1, v1]: R4, y0: number, h: number, paint?: string): Box => ({
  kind: 'box', id, group, role, at: N((u0 + u1) / 2, y0, (v0 + v1) / 2), size: [Math.abs(v1 - v0), h, Math.abs(u1 - u0)], yaw: YAW_BOX, ...(paint ? { paint } : {}),
})
/** a wall on the ground from (u0, v0) to (u1, v1) */
export const wall = (id: string, group: Group, role: Role, u0: number, v0: number, u1: number, v1: number, height: number, thick = WALL_T): Wall => ({
  kind: 'wall', id, group, role, from: P(u0, v0), to: P(u1, v1), height, thick, rail: 0,
})
/** a floor or a raised deck: its top at y, `thick` deep (default: down to the ground), railed per edge */
const deck = (id: string, group: Group, role: Role, outline: V2[], y: number, thick = y, rails: boolean | boolean[] = false): Deck => ({
  kind: 'deck', id, group, role, y, thick, rails, outline: outline.map(([u, v]) => P(u, v)),
})
const rect = ([u0, v0, u1, v1]: R4): V2[] => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]

/** a nave's inner skin: its four walls (the long ones the full length, the gables lapping 0.1 into them), an opening
 *  for the way in, its floor, and its arcades' columns at `cols` (u) on both lines, less those `skip` drops */
function skin(key: 'cda1' | 'cda2', group: Group, cols: number[], skip: (u: number, line: 'b' | 'c') => boolean): Part[] {
  const [U0, V0, U1, V1] = SHELL[key]
  const [u0, v0, u1, v1] = [U0 + IN, V0 + IN, U1 - IN, V1 - IN]
  const out: Part[] = []
  const t = WALL_T / 2
  const id = key === 'cda1' ? 'i' : 'ii'
  // the long walls, end to end over the gables' outer faces
  if (key === 'cda2') {
    out.push(wall(`${id}-muro-s-a`, group, 'rust', u0 - t, v0, DOOR2.u0, v0, LONG_H), wall(`${id}-muro-s-b`, group, 'rust', DOOR2.u1, v0, u1 + t, v0, LONG_H))
  } else out.push(wall(`${id}-muro-s`, group, 'rust', u0 - t, v0, u1 + t, v0, LONG_H))
  out.push(wall(`${id}-muro-n`, group, 'rust', u0 - t, v1, u1 + t, v1, LONG_H))
  // the gables, from 0.1 into the south wall to 0.1 into the north
  const g0 = v0 + t - 0.1
  const g1 = v1 - t + 0.1
  if (key === 'cda1') {
    out.push(wall(`${id}-hastial-w-a`, group, 'rust', u0, g0, u0, DOOR1.v0, GABLE_H), wall(`${id}-hastial-w-b`, group, 'rust', u0, DOOR1.v1, u0, g1, GABLE_H))
    // the lintel over the doors (the exterior's glass is 3.6 m tall)
    out.push(box(`${id}-dintel-w`, group, 'rust', [u0 - t, DOOR1.v0, u0 + t, DOOR1.v1], 3.7, GABLE_H - 3.7))
  } else out.push(wall(`${id}-hastial-w`, group, 'rust', u0, g0, u0, g1, GABLE_H))
  if (key === 'cda2') out.push(box(`${id}-dintel-s`, group, 'rust', [DOOR2.u0, v0 - t, DOOR2.u1, v0 + t], 3.6, LONG_H - 3.6))
  out.push(wall(`${id}-hastial-e`, group, 'rust', u1, g0, u1, g1, GABLE_H))
  // its floor, from 0.3 inside the exterior's walls (under the skin's walls), out through the way in
  out.push(deck(`${id}-piso`, group, 'concrete', rect([U0 + 0.3, V0 + 0.3, U1 - 0.3, V1 - 0.3]), FLOOR))
  // the arcades' columns, from the floor to the cut
  for (const line of ['b', 'c'] as const)
    for (const u of cols) {
      if (skip(u, line)) continue
      const v = COLS[key][line]
      out.push(box(`${id}-columna-${line}-${u.toFixed(0)}`, group, 'steel', [u - COL_W / 2, v - COL_W / 2, u + COL_W / 2, v + COL_W / 2], FLOOR, LONG_H - FLOOR))
    }
  return out
}

// ── CdA I: the Cineteca y Fototeca ───────────────────────────────────────────────────────────────────────────────

/** CdA I's inner faces (the skin's): west, south, east, north */
const [W1, S1, E1, N1] = [SHELL.cda1[0] + IN + WALL_T / 2, SHELL.cda1[1] + IN + WALL_T / 2, SHELL.cda1[2] - IN - WALL_T / 2, SHELL.cda1[3] - IN - WALL_T / 2]
export const INNER1 = { w: W1, s: S1, e: E1, n: N1 }

/** the cinemas' walls: Sala 1's west wall (u), its south wall (v), the arcades' lines carrying Sala 1's north wall and
 *  Sala 2 and 3's north wall; the wall between Sala 2 and Sala 3 */
export const SALA = { west: -40, south: -8.0, north: COLS.cda1.c, aisle: COLS.cda1.b, mid: -27.2 }
/** the cinemas' heights (their lids are ceilings in ./build.ts) */
export const SALA1_H = 9.0
export const SALA23_H = 6.2
/** Sala 1's door (u, in its north wall), Sala 2's and 3's (in the south corridor's wall) */
export const SALA_DOORS = { s1: [-21.6, -19.6], s2: [-31.2, -29.6], s3: [-18.6, -17.0] } as const

/** Sala 1's stadium: the screen's stage, its tiers (each RISE over the last, DEPTH deep, from the front row back), the
 *  rows' seats from v SEAT_V0 to SEAT_V1 (aisles both sides) */
export const STAGE_U = -17.0
export const TIER = { front: -21.2, depth: 1.15, rise: 0.3, count: 12 }
export const SEAT_V: [number, number] = [-5.9, 9.3]
/** the tier k's plan (k 1…count), its top */
export const tierOf = (k: number) => ({
  u0: k === TIER.count ? SALA.west + WALL_T / 2 + 0.05 : TIER.front - TIER.depth * k,
  u1: TIER.front - TIER.depth * (k - 1),
  y: FLOOR + TIER.rise * k,
})
/** the rows: row 0 on the floor before the first tier, row k on tier k (k < count); each row's front edge (u, toward the
 *  screen) and its floor */
export const ROWS = Array.from({ length: TIER.count }, (_, k) => ({ front: k === 0 ? TIER.front - 0.15 : tierOf(k).u1 - 0.15, y: k === 0 ? FLOOR : tierOf(k).y }))
/** a row's block: from its front edge back SEAT_D (the seats' cushions and backs) */
export const SEAT_D = 0.62
export const SEAT_H = 0.95

/** the planta alta (the Fototeca's upper floor): its deck's top, its plan, its columns' u */
export const PA = { y: 4.5, thick: 0.3, u0: -62, u1: SALA.west - WALL_T / 2 - 0.05, v0: 3.0, v1: N1 - 0.06 }
export const PA_COLS = [-61.6, -54.0, -47.0]
/** the projection booth on the planta alta, against Sala 1's west wall: its walls 2.6 tall, its door in the west wall */
export const BOOTH = { u0: -44.0, u1: PA.u1 - 0.05, v0: PA.v0 + 0.05, v1: 8.75, h: 2.6, door: [5.0, 6.4] as [number, number] }
/** the stair up to the planta alta, rising north to its south edge */
export const STAIR_PA = { u: -57.5, v0: -4.6, v1: PA.v0 + 0.4, width: 2.0 }

function cda1(): Part[] {
  const out: Part[] = []
  // the skin: the arcades' columns every 7 m, less those in a cinema's room (the ones in its walls stay) and the planta
  // alta's span on the north line (its own columns carry it)
  const cols = [-77.4, -70.4, -63.4, -56.4, -49.4, -42.4, -35.4, -28.4, -21.4, -16.4]
  out.push(...skin('cda1', 'I1', cols, (u, line) => (line === 'c' && (u === -21.4 || (u > PA.u0 && u < PA.u1))) || (line === 'b' && u === -16.4) || (line === 'c' && u === -42.4)))

  // ── the lobby (I2) ──
  // the taquilla: a booth on the south side, its counter facing north, glass over it, a header for its sign
  out.push(
    box('taquilla-fondo', 'I2', 'white', [-79.0, -9.65, -74.5, -9.35], FLOOR, 2.6),
    box('taquilla-lado-w', 'I2', 'white', [-79.0, -9.35, -78.7, -5.6], FLOOR, 2.6),
    box('taquilla-lado-e', 'I2', 'white', [-74.8, -9.35, -74.5, -5.6], FLOOR, 2.6),
    box('taquilla-mostrador', 'I2', 'accent', [-79.0, -5.6, -74.5, -5.0], FLOOR, 1.1),
    box('taquilla-vidrio', 'I2', 'glass', [-78.7, -5.4, -74.8, -5.3], FLOOR + 1.1, 1.3),
    box('taquilla-cabecera', 'I2', 'white', [-79.0, -5.6, -74.5, -5.0], FLOOR + 2.4, 0.5),
  )
  // the dulcería: its counter facing south, the shelves behind, the menu board over them
  out.push(
    box('dulceria-mostrador', 'I2', 'accent', [-78.0, 6.4, -71.0, 7.2], FLOOR, 1.05),
    box('dulceria-estante', 'I2', 'white', [-78.0, 9.6, -71.0, 10.3], FLOOR, 2.3),
    box('dulceria-menu', 'I2', 'steel', [-77.5, 9.85, -71.5, 10.05], FLOOR + 2.3, 1.4),
  )
  // the bookshop by the doors: shelves 6 cm off the gable, a table of books
  out.push(box('libreria-estante', 'I2', 'white', [W1 + 0.06, -18.0, W1 + 0.66, -8.0], FLOOR, 2.2), box('libreria-mesa', 'I2', 'accent', [-80.5, -15.0, -78.5, -12.5], FLOOR, 0.8))
  // benches round the piñata's spot, planters at the lobby's corners
  out.push(box('banca-lobby-1', 'I2', 'accent', [-72.0, -2.2, -69.0, -1.7], FLOOR, 0.45), box('banca-lobby-2', 'I2', 'accent', [-72.0, 2.9, -69.0, 3.4], FLOOR, 0.45))
  for (const [k, [u, v]] of ([[-82.6, 5.0], [-82.6, -4.0], [-64.0, 15.8], [-64.0, -18.6]] as V2[]).entries()) {
    const [x, , z] = N(u, FLOOR, v)
    out.push({ kind: 'vessel', id: `maceta-${k + 1}`, group: 'I2', role: 'accent', at: [x, FLOOR, z], profile: [[0.32, 0], [0.42, 0.62], [0.46, 0.68], [0, 0.68]], sides: 10 } satisfies Vessel)
  }

  // ── the Fototeca (I3) ──
  // the ground floor's partitions, prints both sides
  out.push(
    wall('fototeca-muro-1', 'I3', 'white', -60.5, -14.5, -51.5, -14.5, 3.2, 0.2),
    wall('fototeca-muro-2', 'I3', 'white', -49.5, -14.5, -42.0, -14.5, 3.2, 0.2),
    wall('fototeca-muro-3', 'I3', 'white', -46.0, -9.5, -46.0, -1.5, 3.2, 0.2),
    wall('fototeca-muro-4', 'I3', 'white', -61.0, -9.0, -61.0, -1.0, 3.2, 0.2),
    box('fotomaton', 'I3', 'accent', [-44.6, S1 + 0.06, -42.4, -18.5], FLOOR, 2.3),
    box('banca-fototeca', 'I3', 'accent', [-55.5, -8.6, -52.5, -8.1], FLOOR, 0.45),
  )
  // the planta alta: its deck over the north half, railed where it's open (south, west, and over the north corridor),
  // its columns, the stair up to it; the projection booth on it, the gallery's partition, the projector's stand
  const { u0, u1, v0, v1 } = PA
  const pa: V2[] = [[u0, v0], [BOOTH.u0, v0], [u1, v0], [u1, SALA.north + WALL_T / 2 + 0.06], [u1, v1], [u0, v1]]
  out.push(deck('planta-alta', 'I3', 'concrete', pa, PA.y, PA.thick, [true, false, false, true, false, true]))
  for (const u of PA_COLS) out.push(box(`planta-alta-columna-${-u}`, 'I3', 'steel', [u - 0.2, v0 + 0.1, u + 0.2, v0 + 0.5], FLOOR, PA.y - PA.thick - FLOOR))
  out.push({ kind: 'stair', id: 'escalera-planta-alta', group: 'I3', role: 'steel', from: N(STAIR_PA.u, FLOOR, STAIR_PA.v0), to: N(STAIR_PA.u, PA.y, STAIR_PA.v1), width: STAIR_PA.width } satisfies Stair)
  const b = BOOTH
  out.push(
    box('cabina-s', 'I3', 'white', [b.u0, b.v0, b.u1, b.v0 + 0.25], PA.y, b.h),
    box('cabina-n', 'I3', 'white', [b.u0, b.v1 - 0.25, b.u1, b.v1], PA.y, b.h),
    box('cabina-w-a', 'I3', 'white', [b.u0, b.v0 + 0.25, b.u0 + 0.25, b.door[0]], PA.y, b.h),
    box('cabina-w-b', 'I3', 'white', [b.u0, b.door[1], b.u0 + 0.25, b.v1 - 0.25], PA.y, b.h),
    box('cabina-proyector', 'I3', 'steel', [-42.6, 4.9, -41.0, 6.3], PA.y, 1.0),
    box('planta-alta-muro', 'I3', 'white', [-58.0, 12.0, -50.0, 12.2], PA.y, 2.8),
    box('planta-alta-banca', 'I3', 'accent', [-57.0, 7.0, -54.0, 7.5], PA.y, 0.45),
  )

  // ── the cinemas (I4) ──
  const t = WALL_T / 2
  // Sala 1: its west wall (a little taller than the others: their tops never lap flush), its south wall along the
  // corridor, its north wall on the arcade's line with the door (a lintel over it), lapping 0.1 into the east gable
  out.push(
    wall('sala1-w', 'I4', 'steel', SALA.west, SALA.south - t, SALA.west, SALA.north + t, SALA1_H + 0.2),
    wall('sala1-s', 'I4', 'steel', SALA.west - t, SALA.south, E1 + 0.1, SALA.south, SALA1_H),
    wall('sala1-n-a', 'I4', 'steel', SALA.west - t, SALA.north, SALA_DOORS.s1[0], SALA.north, SALA1_H),
    wall('sala1-n-b', 'I4', 'steel', SALA_DOORS.s1[1], SALA.north, E1 + 0.1, SALA.north, SALA1_H),
    box('sala1-dintel', 'I4', 'steel', [SALA_DOORS.s1[0], SALA.north - t, SALA_DOORS.s1[1], SALA.north + t], 2.7, SALA1_H - 2.7),
  )
  // its stage and screen on the east gable, 6 cm off it
  out.push(
    box('sala1-escenario', 'I4', 'accent', [STAGE_U, SALA.south + t + 1.0, E1 - 0.06, SALA.north - t - 1.0], FLOOR, 0.5),
    box('sala1-pantalla', 'I4', 'white', [E1 - 0.5, -6.6, E1 - 0.3, 9.9], FLOOR + 0.5, 7.6),
  )
  // the stadium's tiers (each solid to the floor), and a block per row of seats
  for (let k = 1; k <= TIER.count; k++) {
    const { u0: a, u1: c, y } = tierOf(k)
    out.push(deck(`sala1-grada-${k}`, 'I4', 'concrete', rect([a, SALA.south + t + 0.05, c, SALA.north - t - 0.05]), y))
  }
  ROWS.forEach((r, k) => {
    out.push(box(`sala1-fila-${k}`, 'I4', 'accent', [r.front - SEAT_D, SEAT_V[0], r.front, SEAT_V[1]], r.y, SEAT_H))
  })
  // Sala 2 and Sala 3: their north wall along the corridor (doors, lintels), the west wall and the wall between them
  const [d2, d3] = [SALA_DOORS.s2, SALA_DOORS.s3]
  out.push(
    wall('sala23-n-a', 'I4', 'steel', SALA.west - t, SALA.aisle, d2[0], SALA.aisle, SALA23_H + 0.05),
    wall('sala23-n-b', 'I4', 'steel', d2[1], SALA.aisle, d3[0], SALA.aisle, SALA23_H + 0.05),
    wall('sala23-n-c', 'I4', 'steel', d3[1], SALA.aisle, E1 + 0.1, SALA.aisle, SALA23_H + 0.05),
    box('sala2-dintel', 'I4', 'steel', [d2[0], SALA.aisle - t, d2[1], SALA.aisle + t], 2.7, SALA23_H + 0.05 - 2.7),
    box('sala3-dintel', 'I4', 'steel', [d3[0], SALA.aisle - t, d3[1], SALA.aisle + t], 2.7, SALA23_H + 0.05 - 2.7),
    wall('sala2-w', 'I4', 'steel', SALA.west, S1 - 0.1, SALA.west, SALA.aisle + t, SALA23_H),
    wall('sala23-medio', 'I4', 'steel', SALA.mid, S1 - 0.1, SALA.mid, SALA.aisle + t, SALA23_H),
  )
  // their rows (flat floors): six rows of twelve before each screen
  for (const [key, uScreen] of [['sala2', SALA.mid - t], ['sala3', E1]] as const)
    for (let k = 0; k < 6; k++) {
      const f = uScreen - 4.2 - k * 1.15
      out.push(box(`${key}-fila-${k}`, 'I4', 'accent', [f - SEAT_D, -19.5, f, -12.3], FLOOR, SEAT_H))
    }
  return out
}

// ── CdA II: the galleries and the Taller ──────────────────────────────────────────────────────────────────────────

const [W2, S2, E2, N2] = [SHELL.cda2[0] + IN + WALL_T / 2, SHELL.cda2[1] + IN + WALL_T / 2, SHELL.cda2[2] - IN - WALL_T / 2, SHELL.cda2[3] - IN - WALL_T / 2]
export const INNER2 = { w: W2, s: S2, e: E2, n: N2 }
/** the Taller's partition (u), its doorway (v) south of the Teatro, its height */
export const TALLER = { u: 67.6, door: [0, 2.65] as [number, number], h: 3.4 }
/** the Teatro (the CONARTE theatre of the Nave de Vaciados): its walls' lines (west and east u, south v; the north is the
 *  skin's), their height, its doors (u, in the south wall), its stage (to u, raised), its rows (facing west, the first
 *  row's front edge, their pitch, the seats' span in v) */
export const TEATRO = { w: 40.0, e: TALLER.u, s: 2.8, h: 7.5, doors: [[51.0, 53.0], [60.0, 62.0]] as [number, number][], stage: 45.5, stageH: 0.8, front: 48.0, pitch: 1.1, rows: 15, seats: [4.6, 17.4] as [number, number] }
/** the kinetic sculpture's plinth and the model stand's (their middles: ./build.ts turns what stands on them) */
export const KINETIC: V2 = [47.0, -8.0]
export const MODEL: V2 = [79.5, -1.0]

function cda2(): Part[] {
  const out: Part[] = []
  const cols = [21.4, 28.4, 35.4, 42.4, 49.4, 56.4, 63.4, 70.4, 77.4]
  // (the Teatro's room has no columns on the north line)
  out.push(...skin('cda2', 'II1', cols, (u, line) => line === 'c' && u > TEATRO.w && u < TEATRO.e))
  // the Informes desk facing the door, the panel behind it
  out.push(box('informes-mostrador', 'II2', 'accent', [58.0, -10.6, 64.0, -9.9], FLOOR, 1.05), box('informes-panel', 'II2', 'white', [57.0, -8.4, 65.0, -8.1], FLOOR, 3.4))
  // Galería 1: the partitions for the paintings, the benches before them
  out.push(
    wall('galeria1-muro-1', 'II2', 'white', 19.0, 2.0, 37.0, 2.0, 3.6, 0.25),
    wall('galeria1-muro-2', 'II2', 'white', 27.0, -12.5, 27.0, -4.0, 3.6, 0.25),
    wall('galeria1-muro-3', 'II2', 'white', 31.0, 7.0, 31.0, 14.0, 3.6, 0.25),
    wall('galeria1-muro-4', 'II2', 'white', 31.0, -10.0, 37.0, -10.0, 3.6, 0.25),
    wall('galeria1-muro-5', 'II2', 'white', 19.5, 8.0, 19.5, 15.0, 3.6, 0.25),
    box('galeria1-banca-1', 'II2', 'accent', [22.0, -1.6, 25.5, -1.1], FLOOR, 0.45),
    box('galeria1-banca-2', 'II2', 'accent', [23.5, 8.8, 27.0, 9.3], FLOOR, 0.45),
    box('galeria1-banca-3', 'II2', 'accent', [31.8, -7.6, 34.8, -7.1], FLOOR, 0.45),
  )
  // Galería 2: the plinths of the textile sculptures and the kinetic sculpture's
  for (const [k, [u, v, s]] of ([[41.0, -12.0, 1.4], [53.0, -12.5, 1.6], [41.0, -1.5, 1.2], [53.5, -1.5, 1.2]] as V3[]).entries())
    out.push(box(`galeria2-pedestal-${k + 1}`, 'II2', 'white', [u - s / 2, v - s / 2, u + s / 2, v + s / 2], FLOOR, 0.6))
  out.push(box('galeria2-cinetica', 'II2', 'white', [KINETIC[0] - 1.1, KINETIC[1] - 1.1, KINETIC[0] + 1.1, KINETIC[1] + 1.1], FLOOR, 0.5))
  // the Teatro: its south wall with two doors (lintels over them), its west wall, its east wall (the Taller's partition
  // north of the Taller's door), each lapping 0.1 into the skin's north wall; its stage, the steps up at its corners, its
  // rows of seats (each a block)
  const T = TEATRO
  const t = WALL_T / 2
  const [d1, d2] = T.doors as [[number, number], [number, number]]
  out.push(
    wall('teatro-s-a', 'II2', 'steel', T.w - t, T.s, d1[0], T.s, T.h),
    wall('teatro-s-b', 'II2', 'steel', d1[1], T.s, d2[0], T.s, T.h),
    wall('teatro-s-c', 'II2', 'steel', d2[1], T.s, T.e + t, T.s, T.h),
    box('teatro-dintel-1', 'II2', 'steel', [d1[0], T.s - t, d1[1], T.s + t], 2.7, T.h - 2.7),
    box('teatro-dintel-2', 'II2', 'steel', [d2[0], T.s - t, d2[1], T.s + t], 2.7, T.h - 2.7),
    wall('teatro-w', 'II2', 'steel', T.w, T.s - t, T.w, N2 + 0.1, T.h + 0.1),
    wall('teatro-e', 'II2', 'steel', T.e, T.s - t, T.e, N2 + 0.1, T.h + 0.1),
    box('teatro-escenario', 'II2', 'accent', [T.w + t + 0.06, 4.0, T.stage, 17.8], FLOOR, T.stageH),
    box('teatro-escalon-s', 'II2', 'accent', [T.stage, 4.0, T.stage + 0.6, 5.2], FLOOR, T.stageH / 2),
    box('teatro-escalon-n', 'II2', 'accent', [T.stage, 16.6, T.stage + 0.6, 17.8], FLOOR, T.stageH / 2),
  )
  for (let k = 0; k < T.rows; k++) {
    const f = T.front + k * T.pitch
    out.push(box(`teatro-fila-${k}`, 'II2', 'accent', [f, T.seats[0], f + SEAT_D, T.seats[1]], FLOOR, SEAT_H))
  }
  // the Taller: its low partition (lapping into the south wall) to its doorway, the tables, the turning model stand, the
  // shelves along the east gable
  out.push(
    wall('taller-muro-a', 'II3', 'white', TALLER.u, S2 - 0.1, TALLER.u, TALLER.door[0], TALLER.h, 0.25),
    box('taller-mesa', 'II3', 'accent', [72.0, 8.0, 78.0, 9.6], FLOOR, 0.85),
    box('taller-mesa-ninos', 'II3', 'accent', [70.8, -11.6, 74.6, -10.0], FLOOR, 0.55),
    box('taller-tarima', 'II3', 'white', [MODEL[0] - 1.0, MODEL[1] - 1.0, MODEL[0] + 1.0, MODEL[1] + 1.0], FLOOR, 0.4),
    box('taller-estante', 'II3', 'white', [E2 - 0.66, 4.0, E2 - 0.06, 14.0], FLOOR, 2.0),
  )
  // the SE annex's white chimney (../blueprint.ts), rising through the Taller's corner from the floor to the cut: cased
  // 5 cm round the exterior's
  const [cx, , cz] = N(NAVES.cda2.u + 27, 0, NAVES.cda2.v - 9.4)
  out.push({ kind: 'vessel', id: 'taller-chimenea', group: 'II3', role: 'white', at: [cx, 0, cz], profile: [[0.8, 0], [0.8, LONG_H], [0, LONG_H]], sides: 12 } satisfies Vessel)
  return out
}

/** the interiors' parts, the railings opened where the stair arrives and its handrails joined to them */
export const PARTS: Part[] = joinRails(openRails([...cda1(), ...cda2()]))

// ── the check ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** a part's plan points (frame), for the inset rule: its corners or outline, its ends ± its width */
function planOf(p: Part): V2[] {
  const uv = (x: number, z: number) => UV(x, z)
  switch (p.kind) {
    case 'box': {
      const c = Math.cos(p.yaw ?? 0)
      const s = Math.sin(p.yaw ?? 0)
      return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
        const lx = (i! * p.size[0]) / 2
        const lz = (j! * p.size[2]) / 2
        return uv(p.at[0] + lx * c + lz * s, p.at[2] - lx * s + lz * c)
      })
    }
    case 'wall': {
      const [a, b] = [uv(...p.from), uv(...p.to)]
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      const n: V2 = [(-(b[1] - a[1]) / l) * (p.thick / 2), ((b[0] - a[0]) / l) * (p.thick / 2)]
      return [a, b].flatMap((q): V2[] => [[q[0] + n[0], q[1] + n[1]], [q[0] - n[0], q[1] - n[1]]])
    }
    case 'deck':
      return p.outline.map(([x, z]) => uv(x, z))
    case 'stair':
    case 'vessel':
      return p.kind === 'stair' ? [uv(p.from[0], p.from[2]), uv(p.to[0], p.to[2])] : [uv(p.at[0], p.at[2])]
    default:
      return []
  }
}
/** every part stands 0.3 m or more inside its nave's exterior walls (the stair by its width too, the planters by their
 *  radius): the interiors fit the real shells */
function inset(parts: Part[]): string[] {
  const out: string[] = []
  for (const p of parts) {
    const pts = planOf(p)
    if (!pts.length) continue
    const pad = p.kind === 'stair' ? p.width / 2 : p.kind === 'vessel' ? 0.5 : 0
    const nave = (Object.entries(SHELL) as [string, R4][]).find(([, [u0, v0, u1, v1]]) => pts.every(([u, v]) => u > u0 - 1 && u < u1 + 1 && v > v0 - 1 && v < v1 + 1))
    if (!nave) {
      out.push(`inset: ${p.id} isn't inside either nave`)
      continue
    }
    const [u0, v0, u1, v1] = nave[1]
    const bad = pts.find(([u, v]) => u - pad < u0 + 0.3 - 1e-3 || u + pad > u1 - 0.3 + 1e-3 || v - pad < v0 + 0.3 - 1e-3 || v + pad > v1 - 0.3 + 1e-3)
    if (bad) out.push(`inset: ${p.id} reaches within 0.3 m of ${nave[0]}'s exterior walls at (u ${bad[0].toFixed(2)}, v ${bad[1].toFixed(2)})`)
  }
  return out
}

const REQUIRED = [
  'i-muro-s', 'i-muro-n', 'i-hastial-w-a', 'i-hastial-w-b', 'i-hastial-e', 'i-piso',
  'taquilla-mostrador', 'dulceria-mostrador', 'fotomaton', 'planta-alta', 'escalera-planta-alta', 'cabina-proyector',
  'sala1-w', 'sala1-pantalla', 'sala1-grada-1', 'sala1-fila-0', 'sala2-fila-0', 'sala3-fila-0',
  'ii-muro-s-a', 'ii-muro-s-b', 'ii-muro-n', 'ii-hastial-w', 'ii-hastial-e', 'ii-piso',
  'informes-mostrador', 'galeria1-muro-1', 'galeria2-cinetica', 'teatro-escenario', 'teatro-fila-0', 'taller-tarima',
]

export const SPEC: BlueprintSpec = {
  groups: GROUPS,
  required: REQUIRED,
  site: { x: [-105, 110], z: [-56, 56] },
  crossings: [],
  rules: [inset],
  coplanar: true,
}

export const checkInterior = (parts: Part[] = PARTS) => checkKit(parts, SPEC)
