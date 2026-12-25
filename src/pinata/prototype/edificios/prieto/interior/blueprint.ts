// PROTOTYPE — the interiors of Carlos y Adolfo Prieto (docs/reference/places/fundidora/prieto-interior.md): the
// Auditorio Carlos Prieto (its foyer behind the west porch, the hall with its balcony over the foyer end, the stage at
// the east end, the backstage, the south aisle and the dressing rooms) and the Escuela Adolfo Prieto (CONARTE's arts
// school: two storeys of rooms round the courtyard under its pale gable, galleries on red columns, the studios upstairs),
// as plain blueprint parts in the kit's kinds, for the walker's colliders and this file's check. Metres, in the
// landmark's frame (../info.ts: ground 0, north −z, east +x); each building laid out in its own frame (info AUD, SCHOOL:
// u along its long side, v across it, from its OSM centroid), like the exterior's blueprint (../blueprint.ts).
//
// FIT (the exterior's blueprint): every outer wall stands 0.4 m inside the exterior's faces (the auditorio: north
// v −10.8, the hall's −10.7, south 11.2, west −25.5, east 25.5, the porch's recess v 0…5.7 back to u −23; the school:
// u ±32.4, v ±19.35); the floors are the exterior's levels (the auditorio at the porch's paving, 16 cm; the school at its
// landing, 0.6 m, the courtyard a step down at 0.3, the upper floor at 5.0 in its 9.8 m block); the ways in are the
// exterior's doors (the auditorio's double doors at the back of its porch, v 1.4…4.3; the school's in the fretwork
// portal on its east face, v ±1.9). The ceilings (the build's, not parts) stay under the exterior's roofs: the foyer
// 6.8 (its block 7.2), the hall's gable eaves 9.2 / ridge 12.3 (9.5 / 12.6), the south range 5.2 (5.5), the backstage
// 6.7 (7.0), the school's upper rooms 9.2 (9.8), the courtyard's gable 10.3 → 14.2 under the exterior's (9.86 → 14.56).
//
// The walls are blocks (a wall with doorways is cut into blocks round them), so the gardener bumps every one; the
// floors are decks, the flights stairs, the balcony and the upper galleries railed decks; chair rows, counters, the
// press, the planters and the picnic tables are blocks. Purely visual things (people, chairs, instruments, easels) are
// the build's (./build.ts).
import { type BlueprintSpec, checkBlueprint as checkKit } from '../../kit/check'
import type { Beam, Box, Deck, Group, Part, Role, Stair, V2, V3, Vessel } from '../../kit/parts'
import { AUD, type Frame, SCHOOL } from '../info'

export const GROUPS: Record<Group, string> = {
  AF: "the auditorio's foyer: the porch doors, the taquilla, the café bar, the flight up to the balcony",
  AH: "the auditorio's hall: its walls, the arcade to the south aisle, the chair rows, the balcony and its tiers",
  AS: "the auditorio's stage, the backstage, the south aisle's rooms and the dressing room",
  SE: "the school's east range: the vestíbulo and its desk, the main flight, the exhibition room, the library over it",
  SG: "the school's ground floor round the courtyard: its ranges, the galleries on their red columns, the workshops",
  SP: "the school's courtyard (the patio): its floor, planters, steps, picnic tables and the round tarima",
  SU: "the school's upper floor: the galleries, the dance studio, the music room, the art room and the others",
}

// ── the levels ────────────────────────────────────────────────────────────────────────────────────────────────────

/** the auditorio's floor (6 cm over the porch's 10 cm paving), its stage and backstage, its balcony */
export const A_FLOOR = 0.16
export const A_STAGE = 1.0
export const A_BALC = 3.6
/** the auditorio's ceilings (undersides): the foyer, the hall's eaves and ridge, the south range, the backstage */
export const A_CEIL = { foyer: 6.8, eaves: 9.2, ridge: 12.3, south: 5.2, back: 6.7 }
/** the school's floors: the ground floor, the courtyard a step down, the upper floor (its slab 0.3 under it) */
export const S_FLOOR = 0.6
export const S_PATIO = 0.3
export const S_UP = 5.0
export const SLAB = 0.3
/** the school's upper rooms' ceiling, and the courtyard's gable (eaves, ridge) */
export const S_CEIL = { rooms: 9.2, eaves: 10.3, ridge: 14.2 }
/** walls run 10 cm up into the ceiling over them (their tops hide in it: never flush with its underside) */
const INTO = 0.1

// ── the plans (u, v in each building's frame) ─────────────────────────────────────────────────────────────────────

/** the auditorio's rooms: the outer walls' inner faces, the partitions' middle lines */
export const AP = {
  w: -24.85, e: 24.85, n: -10.15, s: 10.55,
  /** the porch: its back wall's inner face and the doors in it (v), its cheeks' inner faces */
  porch: { back: -22.35, doors: [1.4, 4.3] as V2, cheeks: [-0.4, 6.1] as V2 },
  /** foyer | hall, hall | backstage (the stage's back wall), the hall's arcade to the south aisle, the aisle's back wall,
   *  the backstage | dressing room wall */
  foyerHall: -14.475, stageBack: 14.575, arcade: 3.545, aisleBack: 7.325, backSouth: 3.125,
  /** the stage's front: straight at its ends (u 8.2), bulging to u 6.4 at the middle */
  stage: { u: 8.2, bulge: 1.8 },
  /** the balcony's front, the landing in the foyer at its head */
  balcony: { front: -9.0, landing: [-19.0, -6.4] as V2 },
}
/** the school's rooms: the outer walls' inner faces, the courtyard's (the range walls' courtyard faces), the galleries'
 *  edges, the stairwell (the flight's well in the upper floor) */
export const SP = {
  w: -31.75, e: 31.75, n: -18.7, s: 18.7,
  court: { n: -13.0, s: 12.95, e: 26.25 },
  gallery: { n: -10.6, s: 10.55, e: 23.85, w: -29.35 },
  well: { u0: 29.85, v0: -10.6, v1: -3.65 },
  doors: [-1.9, 1.9] as V2,
}

// ── builders ──────────────────────────────────────────────────────────────────────────────────────────────────────

const paint = <T extends Part>(p: T, c: string): T => ({ ...p, paint: c })

/** a block in a building's frame over u0…u1, v0…v1, y0…y1 */
export function block(f: Frame, id: string, group: Group, role: Role, u0: number, u1: number, v0: number, v1: number, y0: number, y1: number): Box {
  return { kind: 'box', id, group, role, at: f.at3((u0 + u1) / 2, y0, (v0 + v1) / 2), size: [u1 - u0, y1 - y0, v1 - v0], yaw: f.yaw }
}
/** a rectangle as a plan outline */
export const rect = (f: Frame, u0: number, u1: number, v0: number, v1: number): V2[] => [f.at(u0, v0), f.at(u1, v0), f.at(u1, v1), f.at(u0, v1)]
/** a floor: its top at y, `thick` deep, rails per edge (default none) */
const floor = (id: string, group: Group, role: Role, outline: V2[], y: number, thick: number, rails: boolean | boolean[] = false): Deck => ({ kind: 'deck', id, group, role, y, thick, rails, outline })

/** a hole in a wall: from a0 to a1 along it, y0 to y1 */
type Hole = [number, number, number, number]
/**
 * A straight wall cut into blocks round its holes: along u (`along` 'u': from a0 to a1, across v t0…t1) or along v,
 * from y0 to y1. The pieces are named id-1, id-2…; the columns between the holes' edges, each split round the holes in it.
 */
export function wall(f: Frame, id: string, group: Group, role: Role, along: 'u' | 'v', t0: number, t1: number, a0: number, a1: number, y0: number, y1: number, holes: Hole[] = []): Box[] {
  const cuts = [...new Set([a0, a1, ...holes.flatMap(([h0, h1]) => [h0, h1]).filter((a) => a > a0 && a < a1)])].sort((a, b) => a - b)
  const out: Box[] = []
  for (let k = 0; k + 1 < cuts.length; k++) {
    const [c0, c1] = [cuts[k]!, cuts[k + 1]!]
    const mid = (c0 + c1) / 2
    // the holes over this column, as y spans, and the wall's spans left between them
    const gaps = holes.filter(([h0, h1]) => mid > h0 && mid < h1).map(([, , g0, g1]): V2 => [Math.max(y0, g0), Math.min(y1, g1)]).sort((a, b) => a[0] - b[0])
    let y = y0
    for (const [g0, g1] of [...gaps, [y1, y1] as V2]) {
      if (g0 - y > 0.05) {
        const n = `${id}-${out.length + 1}`
        out.push(along === 'u' ? block(f, n, group, role, c0, c1, t0, t1, y, g0) : block(f, n, group, role, t0, t1, c0, c1, y, g0))
      }
      y = Math.max(y, g1)
    }
  }
  return out
}

/** a flight in a building's frame: from (u0, y0, v0) up to (u1, y1, v1), no handrails (a balustrade beam carries the
 *  open side where there's a drop) */
const flight = (f: Frame, id: string, group: Group, role: Role, from: V3, to: V3, width: number): Stair => ({ kind: 'stair', id, group, role, from: f.at3(...from), to: f.at3(...to), width, rails: false })
/** a flight's balustrade: a solid parapet 1.1 m deep along its open side, from its foot to its head (a beam whose ends
 *  sit on the floors there) */
const balustrade = (f: Frame, id: string, group: Group, from: V3, to: V3): Beam => ({
  kind: 'beam', id, group, role: 'white', from: f.at3(from[0], from[1] + 0.55, from[2]), to: f.at3(to[0], to[1] + 0.55, to[2]), width: 0.1, depth: 1.1,
})

// ── the auditorio ─────────────────────────────────────────────────────────────────────────────────────────────────

/** the stage's front edge at v (the curved lip, w05) */
export const stageFront = (v: number) => {
  const vc = (AP.n + AP.arcade - 0.125) / 2
  const hw = (AP.arcade - 0.125 - AP.n) / 2
  const t = (v - vc) / hw
  return AP.stage.u - AP.stage.bulge * Math.max(0, 1 - t * t)
}

/** the hall's chair rows: their middle u, and the two blocks across (v) either side of the middle aisle */
export const ROWS = Array.from({ length: 13 }, (_, k) => -7.6 + k)
export const ROW_BLOCKS: V2[] = [[-9.3, -4.1], [-2.4, 2.8]]

function auditorio(): Part[] {
  const f = AUD
  const W = (id: string, g: Group, along: 'u' | 'v', t0: number, t1: number, a0: number, a1: number, y1: number, holes: Hole[] = [], y0 = 0) =>
    wall(f, id, g, 'white', along, t0, t1, a0, a1, y0, y1, holes)
  const out: Part[] = []
  const { w, e, n, s, porch } = AP
  const T = 0.25
  const hall = A_CEIL.eaves + INTO
  // the outer walls: north (the foyer's, the hall's, the backstage's heights), south, west (round the porch), east
  out.push(
    ...W('aud-wall-n-foyer', 'AF', 'u', n - T, n, w - T, AP.foyerHall - 0.125, A_CEIL.foyer + INTO),
    ...W('aud-wall-n-hall', 'AH', 'u', n - T, n, AP.foyerHall - 0.125, AP.stageBack + 0.125, hall),
    ...W('aud-wall-n-back', 'AS', 'u', n - T, n, AP.stageBack + 0.125, e + T, A_CEIL.back + INTO),
    ...W('aud-wall-s-foyer', 'AF', 'u', s, s + T, w - T, AP.foyerHall - 0.125, A_CEIL.foyer + INTO),
    ...W('aud-wall-s', 'AS', 'u', s, s + T, AP.foyerHall - 0.125, e + T, A_CEIL.south + INTO),
    ...W('aud-wall-w-n', 'AF', 'v', w - T, w, n, porch.cheeks[0] - T, A_CEIL.foyer + INTO),
    ...W('aud-wall-w-s', 'AF', 'v', w - T, w, porch.cheeks[1] + T, s, A_CEIL.foyer + INTO),
    // the porch: its cheeks, and its back wall with the double doors (w04)
    ...W('aud-porch-cheek-n', 'AF', 'u', porch.cheeks[0] - T, porch.cheeks[0], w - T, porch.back, A_CEIL.foyer + INTO),
    ...W('aud-porch-cheek-s', 'AF', 'u', porch.cheeks[1], porch.cheeks[1] + T, w - T, porch.back, A_CEIL.foyer + INTO),
    ...W('aud-porch-wall', 'AF', 'v', porch.back - T, porch.back, porch.cheeks[0], porch.cheeks[1], A_CEIL.foyer + INTO, [[porch.doors[0], porch.doors[1], 0, 3.2]]),
    ...W('aud-wall-e-back', 'AS', 'v', e, e + T, n, AP.backSouth + 0.125, A_CEIL.back + INTO),
    ...W('aud-wall-e-south', 'AS', 'v', e, e + T, AP.backSouth + 0.125, s, A_CEIL.south + INTO),
  )
  // the foyer | hall wall: two doors into the stalls, the balcony's opening over the landing, a door to the south aisle
  const fh = AP.foyerHall
  out.push(
    ...W('aud-foyer-hall', 'AH', 'v', fh - 0.125, fh + 0.125, n, AP.arcade + 0.125, hall, [[n, -8.0, A_BALC - SLAB, 5.9], [-7.0, -5.2, 0, 2.7], [-0.2, 1.6, 0, 2.7]]),
    ...W('aud-foyer-aisle', 'AS', 'v', fh - 0.125, fh + 0.125, AP.arcade + 0.125, s, A_CEIL.foyer + INTO, [[4.6, 6.4, 0, 2.7]]),
  )
  // the hall's south side: an arcade of black piers into the south aisle (w05), the wall over it to the eaves
  const arches: Hole[] = Array.from({ length: 6 }, (_, k): Hole => [-13.75 + 3.6 * k, -10.85 + 3.6 * k, 0, 3.2])
  out.push(...W('aud-arcade', 'AH', 'u', AP.arcade - 0.125, AP.arcade + 0.125, fh + 0.125, AP.stageBack - 0.125, hall, arches))
  // the stage's back wall: the wings' doors at both ends, the dressing room's door from the aisle's flight
  const sb = AP.stageBack
  out.push(
    ...W('aud-stage-back', 'AS', 'v', sb - 0.125, sb + 0.125, n, AP.arcade + 0.125, hall, [[-9.7, -8.1, 0, 3.4], [1.4, 3.1, 0, 3.4]]),
    ...W('aud-back-aisle', 'AS', 'v', sb - 0.125, sb + 0.125, AP.arcade + 0.125, s, A_CEIL.south + INTO, [[4.6, 6.4, 0, 3.4]]),
    // the backstage | dressing room wall, its door
    ...W('aud-back-south', 'AS', 'u', AP.backSouth - 0.125, AP.backSouth + 0.125, sb + 0.125, e, A_CEIL.back + INTO, [[16.0, 17.6, 0, 3.4]]),
    // the south aisle's back wall (doors to the rehearsal room and the props store), the wall between those two
    ...W('aud-aisle-back', 'AS', 'u', AP.aisleBack - 0.125, AP.aisleBack + 0.125, fh + 0.125, sb - 0.125, A_CEIL.south + INTO, [[-6.0, -4.4, 0, 2.7], [4.0, 5.6, 0, 2.7]]),
    ...W('aud-rooms-wall', 'AS', 'v', -0.125, 0.125, AP.aisleBack + 0.125, s, A_CEIL.south + INTO),
  )
  // the floors: the foyer's (out under the porch's doors), the hall's, the aisle's and its rooms', the stage and the
  // backstage a metre up
  const foyer: V2[] = [f.at(w, n), f.at(fh, n), f.at(fh, s), f.at(w, s), f.at(w, porch.cheeks[1] + 0.1), f.at(porch.back - 0.55, porch.cheeks[1] + 0.1), f.at(porch.back - 0.55, porch.cheeks[0] - 0.1), f.at(w, porch.cheeks[0] - 0.1)]
  out.push(
    floor('aud-floor-foyer', 'AF', 'concrete', foyer, A_FLOOR, A_FLOOR),
    floor('aud-floor-hall', 'AH', 'concrete', rect(f, fh, sb, n, AP.arcade), A_FLOOR, A_FLOOR),
    floor('aud-floor-aisle', 'AS', 'concrete', rect(f, fh, sb, AP.arcade, s), A_FLOOR, A_FLOOR),
  )
  const lip: V2[] = []
  for (let k = 0; k <= 16; k++) {
    const v = AP.arcade - 0.125 + ((n - (AP.arcade - 0.125)) * k) / 16
    lip.push(f.at(stageFront(v), v))
  }
  out.push(
    floor('aud-stage', 'AS', 'steel', [f.at(sb, n), f.at(sb, AP.arcade - 0.125), ...lip], A_STAGE, A_STAGE),
    floor('aud-floor-back', 'AS', 'steel', rect(f, sb, e, n, s), A_STAGE, A_STAGE),
  )
  // the flights onto the stage at its two ends (w05: the steps by the lip), and up from the aisle to the dressing room
  out.push(
    flight(f, 'aud-stage-steps-n', 'AS', 'steel', [6.0, A_FLOOR, -9.4], [stageFront(-9.4) + 0.12, A_STAGE, -9.4], 1.2),
    flight(f, 'aud-stage-steps-s', 'AS', 'steel', [5.8, A_FLOOR, 2.3], [stageFront(2.3) + 0.15, A_STAGE, 2.3], 1.2),
    flight(f, 'aud-aisle-steps', 'AS', 'concrete', [11.3, A_FLOOR, 5.5], [sb + 0.15, A_STAGE, 5.5], 1.4),
  )
  // the balcony over the hall's west end (w05: its tiers under the clerestory, a white railing on its front), the
  // landing it opens onto in the foyer, the flight up to it along the north wall and the flight's balustrade
  const bf = AP.balcony.front
  const [l0, l1] = AP.balcony.landing
  out.push(
    floor('aud-balcony', 'AH', 'concrete', rect(f, fh, bf, n, AP.arcade - 0.125), A_BALC, SLAB, [false, true, false, false]),
    floor('aud-foyer-mezzanine', 'AF', 'concrete', [f.at(l0, n), f.at(fh, n), f.at(fh, l1), f.at(l0, l1), f.at(l0, -8.3)], A_BALC, SLAB, [false, false, true, true, false]),
    flight(f, 'aud-balcony-stair', 'AF', 'concrete', [-23.9, A_FLOOR, -9.2], [l0 + 0.3, A_BALC, -9.2], 1.8),
    balustrade(f, 'aud-balcony-stair-rail', 'AF', [-23.9, A_FLOOR, -8.25], [l0 + 0.3, A_BALC, -8.25]),
  )
  // the balcony's tiers (three steps of benches rising to the west wall), clear of the aisle along its north side; the
  // black columns under its front
  for (const [k, [u0, u1]] of ([[-11.95, -10.75], [-13.15, -11.95], [fh + 0.125, -13.15]] as V2[]).entries())
    out.push(block(f, `aud-tier-${k + 1}`, 'AH', 'concrete', u0, u1, -7.6, AP.arcade - 0.125, A_BALC, A_BALC + 0.35 * (k + 1)))
  for (const [k, v] of [-6.6, -3.3, 0].entries()) out.push(block(f, `aud-balcony-column-${k + 1}`, 'AH', 'steel', bf - 0.35, bf - 0.05, v - 0.15, v + 0.15, 0, A_BALC - SLAB))
  // the chair rows (the recital's stacking chairs, set out in blocks either side of the middle aisle): a row's backs
  // are a block the gardener bumps
  for (const [r, u] of ROWS.entries()) for (const [b, [v0, v1]] of ROW_BLOCKS.entries()) out.push(block(f, `aud-row-${r + 1}-${b + 1}`, 'AH', 'accent', u - 0.22, u + 0.28, v0, v1, A_FLOOR, A_FLOOR + 0.9))
  // the foyer's taquilla and café bar, the grand piano on the stage, the backstage's crates, the dressing counter
  out.push(
    block(f, 'aud-taquilla', 'AF', 'accent', -23.9, -21.5, -4.6, -2.4, A_FLOOR, A_FLOOR + 1.1),
    block(f, 'aud-bar', 'AF', 'accent', -23.6, -18.4, 8.7, 9.5, A_FLOOR, A_FLOOR + 1.1),
    block(f, 'aud-piano', 'AS', 'steel', 9.7, 11.9, -7.1, -5.6, A_STAGE, A_STAGE + 1.0),
    block(f, 'aud-crates', 'AS', 'rust', 22.0, 24.4, -9.8, -7.6, A_STAGE, A_STAGE + 1.2),
    block(f, 'aud-rack', 'AS', 'steel', 18.0, 22.0, -1.6, -1.0, A_STAGE, A_STAGE + 1.8),
    block(f, 'aud-dressing', 'AS', 'white', 15.4, 24.4, 9.75, AP.s, A_STAGE, A_STAGE + 0.85),
  )
  return out
}

// ── the school ────────────────────────────────────────────────────────────────────────────────────────────────────

/** the courtyard's gallery columns (u or v of each, along each side) */
export const COLUMNS = {
  n: Array.from({ length: 12 }, (_, k) => -27 + 4.4 * k),
  e: Array.from({ length: 5 }, (_, k) => -8.4 + 4.2 * k),
}
/** the upper floor's rooms (u spans) along the north and south ranges, and the doors from the gallery into them */
export const ROOMS = {
  north: [[SP.w, -8], [-8, 12], [12, SP.e]] as V2[],
  south: [[SP.w, -4], [-4, 14], [14, SP.e]] as V2[],
  upDoorsN: [[-11.4, -9.6], [9.4, 11.2], [20, 21.8]] as V2[],
  upDoorsS: [[-7.2, -5.4], [11.4, 13.2], [21, 22.8]] as V2[],
  /** the ground floor's: the gráfica and the offices north, the library and the theatre room south */
  groundN: [[SP.w, -6], [-6, SP.e]] as V2[],
  groundS: [[SP.w, 0], [0, SP.e]] as V2[],
  downDoorsN: [[-20, -18.2], [8, 9.8]] as V2[],
  downDoorsS: [[-16, -14.2], [12, 13.8]] as V2[],
}

function school(): Part[] {
  const f = SCHOOL
  const out: Part[] = []
  const { w, e, n, s, court, gallery: g, well } = SP
  const T = 0.25
  const top = S_CEIL.rooms + INTO
  const W = (id: string, gr: Group, along: 'u' | 'v', t0: number, t1: number, a0: number, a1: number, y0: number, y1: number, holes: Hole[] = []) => wall(f, id, gr, 'white', along, t0, t1, a0, a1, y0, y1, holes)
  const door = (a: V2, y0: number, h = 2.5): Hole => [a[0], a[1], 0, y0 + h]
  // the outer walls (the east one with the entrance in the portal: 3.8 m wide, from the floor 3 m up, w01)
  out.push(
    ...W('school-wall-n', 'SG', 'u', n - T, n, w - T, e + T, 0, top),
    ...W('school-wall-s', 'SG', 'u', s, s + T, w - T, e + T, 0, top),
    ...W('school-wall-w', 'SG', 'v', w - T, w, n, s, 0, top),
    ...W('school-wall-e', 'SE', 'v', e, e + T, n, s, 0, top, [[SP.doors[0], SP.doors[1], 0, S_FLOOR + 3.0]]),
  )
  // the ranges' courtyard walls, in two bands (the ground floor's under the slab, the upper floor's on it to the
  // courtyard gable's eaves): doors from the galleries into each room
  const up = S_UP
  const low = S_UP - SLAB
  const upDoor = (a: V2): Hole => [a[0], a[1], up - 0.1, up + 2.5]
  out.push(
    ...W('school-court-n-low', 'SG', 'u', court.n - T, court.n, w, e, 0, low, ROOMS.downDoorsN.map((a) => door(a, S_FLOOR))),
    ...W('school-court-n-up', 'SU', 'u', court.n - T, court.n, w, e, up, S_CEIL.eaves, ROOMS.upDoorsN.map(upDoor)),
    ...W('school-court-s-low', 'SG', 'u', court.s, court.s + T, w, e, 0, low, ROOMS.downDoorsS.map((a) => door(a, S_FLOOR))),
    ...W('school-court-s-up', 'SU', 'u', court.s, court.s + T, w, e, up, S_CEIL.eaves, ROOMS.upDoorsS.map(upDoor)),
    // the east range's: the vestíbulo open to the east gallery, a door from the stair hall, the exhibition room's
    ...W('school-court-e-low', 'SE', 'v', court.e, court.e + T, court.n, court.s, 0, low, [[-2.5, 2.5, 0, S_FLOOR + 3.0], door([-12.4, -10.6], S_FLOOR), door([7.0, 8.6], S_FLOOR)]),
    // upstairs: the way from the flight's head round to the north gallery, the library's door
    ...W('school-court-e-up', 'SU', 'v', court.e, court.e + T, court.n, court.s, up, S_CEIL.eaves, [[court.n, -10.8, up - 0.1, up + 2.6], upDoor([4.0, 5.6])]),
  )
  // the partitions: the ground floor's under the slab, the upper floor's on it
  for (const [k, [, u1]] of ROOMS.groundN.slice(0, -1).entries()) out.push(...W(`school-part-gn${k + 1}`, 'SG', 'v', u1 - 0.125, u1 + 0.125, n, court.n - T, 0, low))
  for (const [k, [, u1]] of ROOMS.groundS.slice(0, -1).entries()) out.push(...W(`school-part-gs${k + 1}`, 'SG', 'v', u1 - 0.125, u1 + 0.125, court.s + T, s, 0, low))
  for (const [k, [, u1]] of ROOMS.north.slice(0, -1).entries()) out.push(...W(`school-part-un${k + 1}`, 'SU', 'v', u1 - 0.125, u1 + 0.125, n, court.n - T, up, top))
  for (const [k, [, u1]] of ROOMS.south.slice(0, -1).entries()) out.push(...W(`school-part-us${k + 1}`, 'SU', 'v', u1 - 0.125, u1 + 0.125, court.s + T, s, up, top))
  out.push(
    // the exhibition room's north wall (its door from the vestíbulo), the library's over it (its door from the landing)
    ...W('school-part-expo', 'SE', 'u', 3.4, 3.65, court.e + T, e, 0, low, [door([27.6, 29.2], S_FLOOR)]),
    ...W('school-part-library', 'SU', 'u', well.v1, well.v1 + 0.25, court.e + T, e, up, top, [upDoor([27.0, 28.6])]),
  )
  // the ground floor round the courtyard (four strips that butt; the east one out under the doors), the courtyard a
  // step down, the upper floor's four strips with the stairwell cut from the east one, railed along the courtyard
  out.push(
    floor('school-floor-n', 'SG', 'concrete', rect(f, w, e, n, g.n), S_FLOOR, S_FLOOR),
    floor('school-floor-s', 'SG', 'concrete', rect(f, w, e, g.s, s), S_FLOOR, S_FLOOR),
    floor('school-floor-e', 'SE', 'concrete', [f.at(g.e, g.n), f.at(e, g.n), f.at(e, SP.doors[0] - 0.1), f.at(e + 0.97, SP.doors[0] - 0.1), f.at(e + 0.97, SP.doors[1] + 0.1), f.at(e, SP.doors[1] + 0.1), f.at(e, g.s), f.at(g.e, g.s)], S_FLOOR, S_FLOOR),
    floor('school-floor-w', 'SG', 'concrete', rect(f, w, g.w, g.n, g.s), S_FLOOR, S_FLOOR),
    floor('school-patio', 'SP', 'concrete', rect(f, g.w, g.e, g.n, g.s), S_PATIO, S_PATIO),
    floor('school-up-n', 'SU', 'concrete', [f.at(w, n), f.at(e, n), f.at(e, g.n), f.at(g.e, g.n), f.at(g.w, g.n), f.at(w, g.n)], up, SLAB, [false, false, false, true, false, false]),
    floor('school-up-s', 'SU', 'concrete', [f.at(w, s), f.at(w, g.s), f.at(g.w, g.s), f.at(g.e, g.s), f.at(e, g.s), f.at(e, s)], up, SLAB, [false, false, true, false, false, false]),
    floor('school-up-e', 'SU', 'concrete', [f.at(g.e, g.n), f.at(well.u0, g.n), f.at(well.u0, well.v1), f.at(e, well.v1), f.at(e, g.s), f.at(g.e, g.s)], up, SLAB, [false, true, false, false, false, true]),
    floor('school-up-w', 'SU', 'concrete', rect(f, w, g.w, g.n, g.s), up, SLAB, [false, true, false, false]),
  )
  // the main flight (the east range, up along its outer wall to the north), its balustrade over the well
  const su = (well.u0 + e) / 2 + 0.05
  out.push(
    flight(f, 'school-stair', 'SE', 'concrete', [su, S_FLOOR, -4.0], [su, up, -10.8], 1.7),
    balustrade(f, 'school-stair-rail', 'SE', [well.u0 + 0.1, S_FLOOR, -4.0], [well.u0 + 0.1, up, -10.8]),
  )
  // the galleries' red columns (w06), under the upper galleries' edges
  for (const [k, u] of COLUMNS.n.entries()) {
    out.push(block(f, `school-col-n${k + 1}`, 'SG', 'rust', u - 0.17, u + 0.17, g.n - 0.3, g.n, 0, low))
    out.push(block(f, `school-col-s${k + 1}`, 'SG', 'rust', u - 0.17, u + 0.17, g.s, g.s + 0.3, 0, low))
  }
  for (const [k, v] of COLUMNS.e.entries()) {
    out.push(block(f, `school-col-e${k + 1}`, 'SG', 'rust', g.e, g.e + 0.3, v - 0.17, v + 0.17, 0, low))
    out.push(block(f, `school-col-w${k + 1}`, 'SG', 'rust', g.w - 0.3, g.w, v - 0.17, v + 0.17, 0, low))
  }
  // the courtyard: red steps up to the galleries, planters with their palms and trees, the picnic tables, the round
  // tarima (w06)
  out.push(
    block(f, 'patio-step-e', 'SP', 'rust', g.e - 1.2, g.e, -3.0, 3.0, S_PATIO, S_PATIO + 0.15),
    block(f, 'patio-step-n', 'SP', 'rust', -3.0, 3.0, g.n, g.n + 1.2, S_PATIO, S_PATIO + 0.15),
    block(f, 'patio-step-s', 'SP', 'rust', -3.0, 3.0, g.s - 1.2, g.s, S_PATIO, S_PATIO + 0.15),
    block(f, 'patio-step-w', 'SP', 'rust', g.w, g.w + 1.2, -3.0, 3.0, S_PATIO, S_PATIO + 0.15),
  )
  for (const [k, [u0, u1, v0, v1]] of PLANTERS.entries()) out.push(block(f, `patio-planter-${k + 1}`, 'SP', 'green', u0, u1, v0, v1, S_PATIO, S_PATIO + 0.55))
  for (const [k, [u, v]] of TABLES.entries()) out.push(block(f, `patio-table-${k + 1}`, 'SP', 'accent', u - 0.95, u + 0.95, v - 0.8, v + 0.8, S_PATIO, S_PATIO + 0.75))
  const tarima: Vessel = { kind: 'vessel', id: 'patio-tarima', group: 'SP', role: 'rust', at: f.at3(TARIMA[0], S_PATIO, TARIMA[1]), sides: 24, profile: [[3.0, 0], [3.0, 0.35], [0, 0.35]] }
  out.push(tarima)
  // the furniture you bump: the vestíbulo's desk, the exhibition's plinths, the gráfica's press, the studios' pieces
  out.push(
    block(f, 'school-desk', 'SE', 'accent', 28.0, 30.6, 2.0, 2.8, S_FLOOR, S_FLOOR + 1.1),
    block(f, 'expo-plinth-1', 'SE', 'white', 28.4, 29.4, 6.0, 7.0, S_FLOOR, S_FLOOR + 1.0),
    block(f, 'expo-plinth-2', 'SE', 'white', 28.4, 29.4, 10.0, 11.0, S_FLOOR, S_FLOOR + 1.0),
    block(f, 'grafica-press', 'SG', 'steel', -26.2, -24.2, -17.4, -15.6, S_FLOOR, S_FLOOR + 1.1),
    block(f, 'grafica-table', 'SG', 'accent', -18.0, -12.0, -16.6, -15.2, S_FLOOR, S_FLOOR + 0.9),
    block(f, 'musica-piano', 'SU', 'steel', -6.6, -4.9, -18.65, -18.0, up, up + 1.25),
    block(f, 'musica-drums', 'SU', 'steel', 8.0, 10.6, -18.2, -16.2, up, up + 1.0),
    block(f, 'danza-tocadiscos', 'SU', 'accent', -31.0, -30.0, -18.0, -17.0, up, up + 0.8),
    block(f, 'artes-mesa', 'SU', 'accent', -24.0, -17.0, 15.6, 16.8, up, up + 0.85),
    block(f, 'artes-torno', 'SU', 'steel', -13.0, -12.0, 17.0, 18.0, up, up + 0.6),
    ...[0, 1, 2, 3].map((k) => block(f, `library-shelf-${k + 1}`, 'SU', 'accent', 15 + 4 * k, 17.6 + 4 * k, 18.0, 18.6, up, up + 2.2)),
  )
  return out
}

/** the courtyard's planters (u0, u1, v0, v1), picnic tables (their middles) and the tarima (w06) */
export const PLANTERS: [number, number, number, number][] = [
  [-24, -16, -10.4, -8.6], [4, 12, -10.4, -8.6], [-18, -10, 8.6, 10.35], [12, 20, 8.6, 10.35], [-27.6, -25.6, -5, 5],
]
export const TABLES: V2[] = [[-14, -3.5], [-9, -3.5], [-4, -3.5], [-14, 2.5], [-9, 2.5], [-4, 2.5]]
export const TARIMA: V2 = [12, -1]

// ── the skins (for the park) ──────────────────────────────────────────────────────────────────────────────────────

/** a skin: a block the build doesn't draw, filling the gap between an outer wall here and the exterior's face */
export const SKIN = /-skin-/
/**
 * In the park the zone's walker drops the exterior's solids inside the rooms (../../interior/park.ts), the auditorio's
 * and the school's blocks among them, and keeps these walls' colliders; but these stand 0.4 m inside the exterior's
 * faces (0.5 m inside the school's plinth), so outside the gardener would sink that far into the drawn walls. The skins
 * fill the gaps from the ground to 4 m (over any jump), round the ways in (the porch's doors, the portal's): unseen, and
 * on the stage they only stand outside the walls.
 */
function skins(): Part[] {
  const H = 4
  const A = AUD
  const S = SCHOOL
  const out: Part[] = []
  const sk = (f: Frame, id: string, g: Group, u0: number, u1: number, v0: number, v1: number, y1 = H) => out.push(block(f, id, g, 'white', u0, u1, v0, v1, 0, y1))
  // the auditorio: its faces (north −10.8, south 11.2, west −25.5, east 25.5), the porch's recess (u −25.5…−23, v 0…5.7)
  sk(A, 'aud-skin-n', 'AF', -25.5, 25.5, -10.8, AP.n - 0.25)
  sk(A, 'aud-skin-s', 'AS', -25.5, 25.5, AP.s + 0.25, 11.2)
  sk(A, 'aud-skin-e', 'AS', AP.e + 0.25, 25.5, AP.n - 0.25, AP.s + 0.25)
  sk(A, 'aud-skin-w-n', 'AF', -25.5, AP.w - 0.25, AP.n - 0.25, 0)
  sk(A, 'aud-skin-w-s', 'AF', -25.5, AP.w - 0.25, 5.7, AP.s + 0.25)
  sk(A, 'aud-skin-porch-n', 'AF', AP.w - 0.25, -23, AP.porch.cheeks[0], 0)
  sk(A, 'aud-skin-porch-s', 'AF', AP.w - 0.25, -23, 5.7, AP.porch.cheeks[1])
  sk(A, 'aud-skin-porch-1', 'AF', -23, AP.porch.back - 0.25, 0, AP.porch.doors[0])
  sk(A, 'aud-skin-porch-2', 'AF', -23, AP.porch.back - 0.25, AP.porch.doors[1], 5.7)
  // the school: its plinth's faces (u ±32.5, v ±19.45), the portal (u to 32.75, v ±3.3) round its doors (v ±1.9)
  const T = 0.25
  sk(S, 'school-skin-n', 'SG', -32.5, 32.5, -19.45, SP.n - T)
  sk(S, 'school-skin-s', 'SG', -32.5, 32.5, SP.s + T, 19.45)
  sk(S, 'school-skin-w', 'SG', -32.5, SP.w - T, SP.n - T, SP.s + T)
  sk(S, 'school-skin-e-n', 'SE', SP.e + T, 32.5, SP.n - T, SP.doors[0])
  sk(S, 'school-skin-e-s', 'SE', SP.e + T, 32.5, SP.doors[1], SP.s + T)
  sk(S, 'school-skin-portal-n', 'SE', 32.5, 32.75, -3.3, SP.doors[0], 5.6)
  sk(S, 'school-skin-portal-s', 'SE', 32.5, 32.75, SP.doors[1], 3.3, 5.6)
  return out
}

export const PARTS: Part[] = [...auditorio(), ...school(), ...skins()]

// ── this interior's own rules ─────────────────────────────────────────────────────────────────────────────────────

/** a part's plan points (a deck's outline, a block's corners, a flight's or a beam's ends, a vessel's foot) */
function planPoints(p: Part): V2[] {
  if (p.kind === 'deck') return p.outline
  if (p.kind === 'box') {
    const c = Math.cos(p.yaw ?? 0)
    const sn = Math.sin(p.yaw ?? 0)
    const [a, b] = [p.size[0] / 2, p.size[2] / 2]
    return [[-a, -b], [a, -b], [a, b], [-a, b]].map(([x, z]): V2 => [p.at[0] + x! * c + z! * sn, p.at[2] - x! * sn + z! * c])
  }
  if (p.kind === 'stair' || p.kind === 'beam') return [[p.from[0], p.from[2]], [p.to[0], p.to[2]]]
  if (p.kind === 'vessel') return [[p.at[0], p.at[2]]]
  return []
}
/** a plan point in a building's frame */
const local = (f: Frame, [x, z]: V2): V2 => {
  const d: V2 = [x - f.centre[0], z - f.centre[1]]
  return [d[0] * f.u[0] + d[1] * f.u[1], d[0] * f.v[0] + d[1] * f.v[1]]
}
/** the exterior's shells, each building's faces (u0, u1, v0, v1), less 0.3 m (the brief: the inner walls 0.3 m or more
 *  inside them); a threshold under the doors may reach out to the doors' line */
const SHELLS: [Frame, string, [number, number, number, number]][] = [
  [AUD, 'aud', [-25.5 + 0.3, 25.5 - 0.3, -10.8 + 0.3, 11.2 - 0.3]],
  [SCHOOL, 'school', [-32.4 + 0.3, 32.4 - 0.3, -19.35 + 0.3, 19.35 - 0.3]],
]
export function insideShell(parts: Part[]): string[] {
  const out: string[] = []
  for (const p of parts) {
    if (SKIN.test(p.id)) continue
    const [f, , [u0, u1, v0, v1]] = SHELLS.find(([, k]) => p.id.startsWith(k)) ?? SHELLS[1]!
    // (the school's east floor runs out under its doors, to the portal's doors' line)
    const east = p.id === 'school-floor-e' ? 0.7 : 0
    for (const q of planPoints(p)) {
      const [u, v] = local(f, q)
      if (u < u0 - 1e-3 || u > u1 + east + 1e-3 || v < v0 - 1e-3 || v > v1 + 1e-3) {
        out.push(`shell: ${p.id} reaches outside the exterior's walls at (${u.toFixed(2)}, ${v.toFixed(2)}) in its building's frame`)
        break
      }
    }
  }
  // the auditorio's porch (u −25.5…−23, v 0…5.7): nothing inside its recess, or within 0.3 m of its walls, but the
  // foyer's threshold under the doors
  for (const p of parts) {
    if (!p.id.startsWith('aud') || p.id === 'aud-floor-foyer' || SKIN.test(p.id)) continue
    for (const q of planPoints(p)) {
      const [u, v] = local(AUD, q)
      if (u < -23 + 0.3 - 1e-3 && v > -0.3 + 1e-3 && v < 5.7 + 0.3 - 1e-3) {
        out.push(`shell: ${p.id} stands in the porch's recess at (${u.toFixed(2)}, ${v.toFixed(2)})`)
        break
      }
    }
  }
  return out
}

/** the parts the interior can't do without */
const REQUIRED = [
  'aud-floor-foyer', 'aud-floor-hall', 'aud-stage', 'aud-balcony', 'aud-balcony-stair', 'aud-taquilla', 'aud-piano',
  'school-floor-e', 'school-patio', 'school-up-n', 'school-up-s', 'school-stair', 'school-desk', 'patio-tarima',
]

export const SPEC: BlueprintSpec = {
  groups: GROUPS,
  required: REQUIRED,
  site: { x: [-60, 90], z: [-55, 42] },
  crossings: [],
  rules: [insideShell],
  coplanar: true,
}

export const checkInterior = (parts: Part[] = PARTS) => checkKit(parts, SPEC)
