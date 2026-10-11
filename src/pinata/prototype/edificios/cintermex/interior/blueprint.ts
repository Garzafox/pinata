// PROTOTYPE — Cintermex's interior, as the kit's parts (docs/reference/places/fundidora/cintermex-interior.md; the plan's
// numbers in ./plan.ts): in through the red portal's doors on the convention centre's glazed south-west facet to the
// Vestíbulo 2 lobby (the registration desk, salas MTY 400 and VIP off it, the stair up to the second level), the
// Vestíbulo 1 gallery north (salones 101–108 off it) and its broad flight down into the Arcada, the central walkway the
// whole length of the halls (224 m inside: red lattice columns, balconies at 6 m both sides and the red bridge, the
// café, the card tables, the restaurant La Arcada 1200, first aid, a shop) with the entrances to Salas A1 + A2 (the
// Expo Jardín Piñata), B (a card tournament), C (a hall mid set-up), D (a concert), E (giant piñatas), F (volleyball),
// and its south aisle to Salas H (a bazaar) and G (a graduation); upstairs, the Magno Salón (a gala dinner), the Gran
// Salón (a congress), salones México (a talk), E.U.A. (a piñata workshop) and Canadá (a board meeting) round the
// Vestíbulo 3 foyer. Plain data (no three.js): the walker's colliders (../../walk/colliders.ts) come from these parts,
// and SPEC checks them with the kit's checkBlueprint.
//
// FRAME: the exterior's (../info.ts): u along the halls toward the park, v across them toward the north (north −z,
// east +x in the world), metres from OSM way 30987005's centroid; ground y = 0. Every wall is set inside the exterior's
// blocks (../blueprint.ts) by 0.3 m or more: the lobby, the gallery, the rooms and the second level inside `convention-w`
// and `convention` (west wall u −79.3 inside −80 and the yellow grille at −79.9; south wall v −134.3 inside −134.8; the
// facet 0.7 m in from the exterior's; the lobby's north wall at v −106.5 clears the stair drum; the east line u 35.9
// inside 36.5; the second level's ceiling at 18.1 under the roof's 21), the Arcada inside the barrel (v −22.8 … −4.7
// against −23.3 … −4.2, its glass west end 0.35 m inside the gable, its east end at u 148.4 short of the halls' end and the
// apse, its vault 0.45 m under the crown), the halls inside `halls` (u −124.95 … 148.4, v −4.7 … 83.8 against
// −125.5 … 149 and −4.5 … 89.6; Sala A1's south wall west of the Arcada at v −4.0), the aisle inside `arcada-aisle` (its
// walls 9.7 m under its 10 m roof) and halls G/H inside `halls-gh` (u 69.6 … 148.4, v −97.4 … −29.35, 10.3 m under 13).
// Floors at the real levels: the convention centre's ground floor at the terrace's 1.0 m (the portal's doors open on
// it), its second level at 10.0 (the west face's upper balcony), the Arcada and the halls at grade (0.12, on the lawn).
import { type BlueprintSpec, checkBlueprint as checkKit } from '../../kit/check'
import type { Box, Part, Truss, V2 } from '../../kit/parts'
import { joinRails, joinWalkways, openRails } from '../../kit/passes'
import { N, YAW_U } from '../info'
import { box, deck, drum, flight, post, rect, run, upper, wall, yawAlong } from './frame'
import {
  A_SOUTH_W, AISLE, ARC, AUXILIO, BAL, BALCONY, BAZAR, BOOTHS, BRIDGE, CAFE, CANCHA, CARTAS, CEIL_100, CEIL_2N, CEIL_AISLE, CEIL_GALLERY, CEIL_GH,
  CEIL_LOBBY, CEIL_MTY, CEIL_T, COLUMNS, COL_N, COL_S, CONCIERTO, CONV_E, DOOR, EAST, ENTRADA_TOP, ESTE, FA, FB, FD, FEATURE, FL, FLOOR, FLOOR_CONV, GAL,
  GH, GIGANTES, GRADUACION, HALLS, HALLS_N, INFO, ISLAND, ISLANDS, LOBBY, MONTAJE, MTY, N2, PISO2, PISO2_T, REGISTRO, RESTAURANTE, RIFA, S100, SALAS,
  SEATS, SPRING, STAGE, STAIR2, T, TIENDA, TORNEO, TRIVIA, facetAt, s100Door,
} from './plan'

export * from './plan'

export type InteriorGroup = 'I1' | 'I2' | 'I3' | 'I4' | 'I5' | 'I6' | 'I7' | 'I8'
export const GROUPS: Record<InteriorGroup, string> = {
  I1: 'Vestíbulo 2: the portal lobby behind the glazed facet, its doors, the registration desk, the palms, the stair up',
  I2: 'Vestíbulo 1: the gallery north to the Arcada, the information kiosk, posters and benches, the flight down',
  I3: 'the Arcada: its walls, the glass west end, the east end, the red columns, the balconies, the bridge and stair, the café, the card tables, the restaurant, first aid, the shop',
  I4: 'the exhibition halls A1 + A2 to F: their walls, the entrances from the Arcada, their ceilings',
  I5: 'the booths: islands of 3 × 3 m shell booths, back walls, side walls and counters',
  I6: 'the feature stand, the forum stage and its seats, the raffle and the quiz',
  I7: 'what is on in halls B–F, the south aisle, halls H and G and what is on in them',
  I8: 'the convention centre: salas MTY 400 and VIP, salones 101–108, its service core, the second level and its salons',
}

// ── I1 · Vestíbulo 2 ─────────────────────────────────────────────────────────────────────────────────────────────

function lobby(): Part[] {
  const H = CEIL_LOBBY + CEIL_T
  const L = LOBBY
  const mid = facetAt(FL / 2, 0)
  const transom: Box = {
    kind: 'box', id: 'facet-door-transom', group: 'I1', role: 'glass', at: N(mid[0], DOOR.top + 1, mid[1]), size: [DOOR.d1 - DOOR.d0, H - DOOR.top - 1, T], yaw: yawAlong(...FD),
  }
  const pots = [facetAt(1.6, 2.2), facetAt(FL - 1.6, 2.2), [-77.6, -108.4], [-45.8, -115], [-45.8, -120], [-64.6, -112]] as V2[]
  const R = REGISTRO
  return [
    // the glazed facet, the doorway in its middle (open: the way in), the glass over the doors to the ceiling
    wall('facet-w', 'I1', 'glass', facetAt(-0.2, 0), facetAt(DOOR.d0, 0), H),
    wall('facet-e', 'I1', 'glass', facetAt(DOOR.d1, 0), facetAt(FL + 0.2, 0), H),
    transom,
    wall('lobby-w', 'I1', 'white', FA, [L.u0, L.v1], H),
    wall('lobby-s', 'I1', 'white', FB, [L.u1, L.v0], H),
    // the east wall: the door to MTY 400, and over the stair's head an opening from the stair's underside up
    wall('lobby-e-0', 'I1', 'white', [L.u1, L.v0], [L.u1, MTY.door[0]], H),
    box('lobby-e-lintel', 'I1', 'white', [L.u1 - T / 2, MTY.door[0], L.u1 + T / 2, MTY.door[1]], FLOOR_CONV + 2.4, H - FLOOR_CONV - 2.4),
    wall('lobby-e-1', 'I1', 'white', [L.u1, MTY.door[1]], [L.u1, STAIR2.v - STAIR2.w / 2 - 0.3], H),
    wall('lobby-e-2', 'I1', 'white', [L.u1, STAIR2.v - STAIR2.w / 2 - 0.3], [L.u1, L.v1], 7.5),
    box('lobby-e-lintel-2', 'I1', 'white', [L.u1 - T / 2, STAIR2.v - STAIR2.w / 2 - 0.3, L.u1 + T / 2, L.v1], 12.5, H - 12.5),
    wall('lobby-n-w', 'I1', 'white', [L.u0, L.v1], [GAL.w, L.v1], H),
    wall('lobby-n-e', 'I1', 'white', [GAL.e, L.v1], [L.u1, L.v1], H),
    // over the gallery's mouth, the lobby's wall from the gallery's ceiling up
    box('lobby-n-lintel', 'I1', 'white', [GAL.w, L.v1 - T / 2, GAL.e, L.v1 + T / 2], CEIL_GALLERY + CEIL_T, H - CEIL_GALLERY - CEIL_T),
    deck('ceiling-lobby', 'I1', 'white', [FA, [L.u0, L.v1], [L.u1, L.v1], [L.u1, L.v0], FB], H, CEIL_T),
    // one floor for the lobby, the gallery, salones 101–108 and salas MTY 400 and VIP, at the terrace's level
    deck('floor-vestibulo', 'I1', 'concrete', [
      FA, [L.u0, L.v1], [GAL.w, L.v1], [GAL.w, GAL.head], [GAL.e, GAL.head], [GAL.e, S100.v0 + S100.n * S100.step], [S100.u1, S100.v0 + S100.n * S100.step],
      [S100.u1, S100.v0], [GAL.e, S100.v0], [GAL.e, L.v1], [L.u1, L.v1], [L.u1, MTY.v1], [MTY.u2 + T / 2, MTY.v1], [MTY.u2 + T / 2, L.v0], FB,
    ], FLOOR_CONV, FLOOR_CONV),
    // the threshold under the portal's doors, out to the terrace's paving (the exterior's, a metre out)
    deck('umbral-portal', 'I1', 'concrete', [facetAt(DOOR.d0, 0), facetAt(DOOR.d1, 0), facetAt(DOOR.d1, -1.0), facetAt(DOOR.d0, -1.0)], FLOOR_CONV, FLOOR_CONV),
    // the registration desk (a long counter facing north, staff behind it) and its backdrop
    box('registro-mostrador', 'I1', 'white', [R.u0, R.v - 0.45, R.u1, R.v + 0.45], FLOOR_CONV, 1.05),
    wall('registro-muro', 'I1', 'accent', [R.u0 - 1, R.v - 3.2], [R.u1 + 1, R.v - 3.2], FLOOR_CONV + 4.2, 0.25),
    // the stair up to the second level, along the lobby's north wall, landing in the Vestíbulo 3 foyer
    flight('stair-2n', 'I1', 'grey', [STAIR2.u0, FLOOR_CONV, STAIR2.v], [STAIR2.u1, PISO2, STAIR2.v], STAIR2.w, true),
    ...pots.map(([u, v], i) => drum(`maceta-lobby-${i}`, 'I1', 'rust', u, v, 0.65, FLOOR_CONV, FLOOR_CONV + 0.9, 12)),
  ]
}

// ── I2 · Vestíbulo 1 ─────────────────────────────────────────────────────────────────────────────────────────────

function gallery(): Part[] {
  const H = CEIL_GALLERY + CEIL_T
  const g = GAL
  const out: Part[] = [
    wall('gal-w', 'I2', 'white', [g.w, g.v0], [g.w, ARC.s], H),
    // its east wall, with the doors of salones 101–108
    ...run('gal-e', 'I2', 'white', 'v', g.e, g.v0, ARC.s, Array.from({ length: S100.n }, (_, i) => s100Door(i)), H, FLOOR_CONV + 2.4),
    deck('ceiling-gallery', 'I2', 'white', rect(g.w, g.v0, g.e, ARC.s - T / 2), H, CEIL_T),
    // the broad flight down into the Arcada, through the doorway in its south wall
    flight('stair-arcada', 'I2', 'concrete', [(g.w + g.e) / 2, FLOOR, -20.6], [(g.w + g.e) / 2, FLOOR_CONV, g.head], g.e - g.w - T - 0.7),
    // the information kiosk: a round desk
    drum('info-mostrador', 'I2', 'white', INFO.u, INFO.v, 1.7, FLOOR_CONV, FLOOR_CONV + 1.05, 20),
  ]
  // benches along both walls (the east ones between the rooms' doors), poster panels standing between them
  for (const v of [-98, -86, -50, -38]) out.push(box(`banca-gal-w-${-v}`, 'I2', 'accent', [g.w + 0.25, v - 1.6, g.w + 0.85, v + 1.6], FLOOR_CONV, 0.45))
  for (const v of [-91.4, -74.2, -57, -39.8]) out.push(box(`banca-gal-e-${Math.round(-v)}`, 'I2', 'accent', [g.e - 0.85, v - 1.6, g.e - 0.25, v + 1.6], FLOOR_CONV, 0.45))
  for (const [u, v] of [[g.w + 2.2, -92], [g.e - 2.2, -65.6], [g.w + 2.2, -44], [g.e - 2.2, -48.4]] as V2[]) out.push(box(`cartel-${Math.round(-v)}`, 'I2', 'white', [u - 0.08, v - 1.1, u + 0.08, v + 1.1], FLOOR_CONV, 2.5))
  return out
}

// ── I3 · the Arcada ──────────────────────────────────────────────────────────────────────────────────────────────

function arcada(): Part[] {
  const a = ARC
  const out: Part[] = [
    // the south wall: the gallery's doorway (the wall over it from the gallery's ceiling up), then the convention
    // centre's side and the south aisle's, with its two openings into the aisle (the wall over them from its ceiling)
    wall('arc-s-w', 'I3', 'white', [a.w - T / 2, a.s], [GAL.w, a.s], SPRING),
    box('arc-s-lintel', 'I3', 'white', [GAL.w, a.s - T / 2, GAL.e, a.s + T / 2], CEIL_GALLERY + CEIL_T, SPRING - CEIL_GALLERY - CEIL_T),
    ...run('arc-s', 'I3', 'white', 'u', a.s, GAL.e, a.e + T / 2, AISLE.open, SPRING, CEIL_AISLE + CEIL_T),
    wall('arc-glass-w', 'I3', 'glass', [a.w, a.s - T / 2], [a.w, A_SOUTH_W + T / 2], SPRING),
    // the east end, at the park entrance
    ...run('arc-este', 'I3', 'white', 'v', a.e, a.s - T / 2, a.n + T / 2, [ESTE.door], SPRING, FLOOR + 4.9),
    // Sala A1's south wall on the west court; the halls' south wall along the Arcada, with each hall's entrances
    wall('salas-s-w', 'I4', 'white', [SALAS.w - T / 2, A_SOUTH_W], [a.w, A_SOUTH_W], CEIL_LOBBY - 1),
    ...run('arc-n', 'I3', 'white', 'u', a.n, a.w, a.e + T / 2, HALLS.flatMap((h) => h.doors), SPRING, ENTRADA_TOP),
    // one floor for the Arcada, the halls, the aisle and halls H and G
    deck('floor-expo', 'I4', 'concrete', [
      [SALAS.w, A_SOUTH_W], [a.w, A_SOUTH_W], [a.w, a.s], [AISLE.u0, a.s], [AISLE.u0, AISLE.s], [GH.H[0], AISLE.s], [GH.H[0], GH.s], [EAST, GH.s], [EAST, HALLS_N], [SALAS.w, HALLS_N],
    ], FLOOR, FLOOR),
    // the balconies at 6 m along both walls (railed toward the vault and at their west ends), the red bridge across
    // (the south one railed across the aisle's openings too, where it passes them with nothing under its outer edge)
    deck('balcony-s', 'I3', 'grey', [[BAL.u0, BAL.s[0]], ...AISLE.open.flatMap(([o0, o1]): V2[] => [[o0, BAL.s[0]], [o1, BAL.s[0]]]), [BAL.u1, BAL.s[0]], [BAL.u1, BAL.s[1]], [BAL.u0, BAL.s[1]]], BALCONY, 0.45, [false, true, false, true, false, false, true, true], 'accent'),
    deck('balcony-n', 'I3', 'grey', rect(BAL.u0, BAL.n[0], BAL.u1, BAL.n[1]), BALCONY, 0.45, [true, false, false, true], 'accent'),
    deck('bridge-arcada', 'I3', 'accent', [[BRIDGE[0], BAL.s[1]], [BRIDGE[0], BAL.n[0]], [BRIDGE[1], BAL.n[0]], [BRIDGE[1], BAL.s[1]]], BALCONY, 0.3, [true, false, true, false], 'accent'),
    // the stair up to the south balcony, across the Arcada at Sala B's door
    flight('stair-balcony', 'I3', 'grey', [-29.15, FLOOR, -8.6], [-29.15, BALCONY, BAL.s[1]], 2.8, true),
    // the café kiosk: four posts, a roof slab on them, an L of counters
    ...([[CAFE.u0, CAFE.v0], [CAFE.u1, CAFE.v0], [CAFE.u1, CAFE.v1], [CAFE.u0, CAFE.v1]] as V2[]).map(([u, v], i) => post(`cafe-poste-${i}`, 'I3', 'accent', u, v, FLOOR, 3.2, 0.18)),
    box('cafe-techo', 'I3', 'accent', [CAFE.u0 - 0.4, CAFE.v0 - 0.4, CAFE.u1 + 0.4, CAFE.v1 + 0.4], 3.2, 0.35),
    box('cafe-barra', 'I3', 'rust', [CAFE.u0 + 0.6, CAFE.v1 - 1.4, CAFE.u1 - 0.6, CAFE.v1 - 0.8], FLOOR, 1.05),
    box('cafe-barra-w', 'I3', 'rust', [CAFE.u0 + 0.6, CAFE.v0 + 0.8, CAFE.u0 + 1.2, CAFE.v1 - 1.4], FLOOR, 1.05),
    // the restaurant La Arcada 1200 along the south wall: its bar, its tables
    box('restaurante-barra', 'I3', 'rust', [RESTAURANTE.u0 + 3, a.s + 1.0, RESTAURANTE.u1 - 4, a.s + 1.6], FLOOR, 1.05),
    // first aid before Sala C, the shop and the ATM against the south wall
    box('auxilio', 'I3', 'white', [AUXILIO.u - 1.5, AUXILIO.v - 1.1, AUXILIO.u + 1.5, AUXILIO.v + 1.1], FLOOR, 2.6),
    box('tienda', 'I3', 'white', [TIENDA.u0, a.s + 0.2, TIENDA.u1, a.s + 2.2], FLOOR, 2.6),
    box('cajero', 'I3', 'steel', [8.5, a.s + 0.2, 9.7, a.s + 0.95], FLOOR, 2.0),
  ]
  for (const u of [47, 51.5, 56]) for (const v of [-18.6, -15.2]) out.push(drum(`restaurante-mesa-${u}-${-v}`, 'I3', 'white', u, v, 0.6, FLOOR, FLOOR + 0.75, 10))
  // the café's tables, west of it; the card battle tables
  for (const [u, v] of [[-44, -18.6], [-44, -15.2], [-31.5, -11.5], [-44, -11.8]] as V2[]) out.push(box(`cafe-mesa-${-u}-${-v}`, 'I3', 'white', [u - 0.45, v - 0.45, u + 0.45, v + 0.45], FLOOR, 0.75))
  for (const u of CARTAS.u) for (const v of CARTAS.v) out.push(box(`cartas-mesa-${-u}-${-v}`, 'I3', 'green', [u - 1.3, v - 0.7, u + 1.3, v + 0.7], FLOOR, 0.8))
  // the red lattice columns up both walls, in pairs, through the balconies to the vault's spring
  for (const u of COLUMNS)
    for (const [side, v] of [['s', COL_S], ['n', COL_N]] as const) {
      const t: Truss = { kind: 'truss', id: `col-${side}-${u}`, group: 'I3', role: 'accent', from: N(u, FLOOR, v), to: N(u, SPRING, v), width: 0.9, depth: 0.6, yaw: YAW_U }
      out.push(t)
    }
  // the park entrance's vestibule in the granite block: its walls, the doors out to the podium, its floor at the
  // podium's height and the threshold out to it, the broad flight down to the Arcada's floor, its ceiling
  const EH = ESTE.ceil + CEIL_T
  out.push(
    wall('este-n', 'I3', 'steel', [a.e, ESTE.n], [ESTE.u1 + T / 2, ESTE.n], EH),
    wall('este-s', 'I3', 'steel', [a.e, ESTE.s], [ESTE.u1 + T / 2, ESTE.s], EH),
    ...run('este-e', 'I3', 'steel', 'v', ESTE.u1, ESTE.s, ESTE.n, [ESTE.door], EH, ESTE.floor + 3.2),
    deck('floor-este', 'I3', 'concrete', rect(ESTE.head, ESTE.s, ESTE.podium, ESTE.n), ESTE.floor, ESTE.floor),
    deck('floor-este-pie', 'I3', 'concrete', rect(a.e, ESTE.s, ESTE.foot, ESTE.n), FLOOR, FLOOR),
    flight('stair-este', 'I3', 'concrete', [ESTE.foot, FLOOR, (ESTE.s + ESTE.n) / 2], [ESTE.head, ESTE.floor, (ESTE.s + ESTE.n) / 2], ESTE.n - ESTE.s - 0.8),
    deck('ceiling-este', 'I3', 'white', rect(a.e, ESTE.s, ESTE.u1, ESTE.n), EH, CEIL_T),
  )
  // red benches along the south wall
  for (const u of [-54, -46, -38, -10, 22, 70, 104, 138]) out.push(box(`banca-arc-${u}`, 'I3', 'accent', [u - 1.5, ARC.s + 0.5, u + 1.5, ARC.s + 1.05], FLOOR, 0.45))
  return out
}

// ── I4 · the exhibition halls ────────────────────────────────────────────────────────────────────────────────────

function halls(): Part[] {
  const out: Part[] = [
    wall('salas-w', 'I4', 'white', [SALAS.w, A_SOUTH_W], [SALAS.w, HALLS_N + T / 2], CEIL_LOBBY - 1),
    wall('salas-n-a', 'I4', 'white', [SALAS.w - T / 2, HALLS_N], [SALAS.e, HALLS_N], CEIL_LOBBY - 1),
    wall('salas-n-bf', 'I4', 'white', [SALAS.e, HALLS_N], [EAST + T / 2, HALLS_N], 9.3),
    // the docks' service strip behind the halls' north wall, out to the exterior's north face (the halls are 83 m deep,
    // the block 94): solid, so the façade stays a wall from the north yard in the park, where the exterior's own block
    // gives way to the interior's parts
    box('andenes', 'I4', 'grey', [SALAS.w, HALLS_N + T / 2, EAST, 89.25], 0, 9.3),
  ]
  for (const h of HALLS) {
    const top = h.ceil + CEIL_T
    // the wall at the hall's east end (A's, to Sala B, as tall as A's ceiling)
    out.push(wall(`salas-e-${h.key}`, 'I4', 'white', [h.u1, ARC.n], [h.u1, HALLS_N - T / 2], h.key === 'A' ? CEIL_LOBBY - 1 : top))
    const south = h.key === 'A' ? A_SOUTH_W : ARC.n
    const outline: V2[] = h.key === 'A' ? [[h.u0, A_SOUTH_W], [ARC.w, A_SOUTH_W], [ARC.w, ARC.n], [h.u1, ARC.n], [h.u1, HALLS_N], [h.u0, HALLS_N]] : rect(h.u0, south, h.u1, HALLS_N)
    out.push(deck(`ceiling-sala-${h.key}`, 'I4', 'grey', outline, top, CEIL_T))
  }
  return out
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

// ── I7 · halls B–F, the aisle, halls H and G ─────────────────────────────────────────────────────────────────────

/** a seeded random stream (the crates' sizes) */
function rng(seed: number) {
  let s = seed >>> 0 || 1
  return () => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return ((s >>> 0) % 100000) / 100000
  }
}

function others(): Part[] {
  const out: Part[] = []
  // B · the card tournament: a grid of tables, the judges' desk by the door
  TORNEO.rows.forEach((v, r) => TORNEO.cols.forEach((u, c) => out.push(box(`torneo-mesa-${r}-${c}`, 'I7', 'green', [u - 1.2, v - 0.6, u + 1.2, v + 0.6], FLOOR, 0.8))))
  out.push(box('torneo-jueces', 'I7', 'white', [-25, 4, -19.5, 4.8], FLOOR, 1.0))
  // C · the set-up: crates and pallets, two forklifts, the counters of half-built booths
  const r = rng(13)
  for (let k = 0; k < 30; k++) {
    const u = MONTAJE.u0 + 2.5 + (k % 6) * 5.6 + r() * 1.2
    if (u > 17.5 && u < 27 && k < 6) continue
    const v = 14 + Math.floor(k / 6) * 11 + r() * 3.5
    const [w, d, h] = [1.2 + r() * 1.4, 1.2 + r() * 1.2, 0.9 + r() * 1.5]
    // (clear of the forklifts and the way in from the door)
    if ([[12, 34], [30, 60]].some(([fu, fv]) => u + w > fu! - 2.2 && u < fu! + 2.2 && v + d > fv! - 3 && v < fv! + 4)) continue
    out.push(box(`montaje-caja-${k}`, 'I7', 'rust', [u, v, u + w, v + d], FLOOR, h))
  }
  for (const [k, u, v] of [[0, 12, 34], [1, 30, 60]] as const) out.push(box(`montaje-montacargas-${k}`, 'I7', 'accent', [u - 0.7, v - 1.3, u + 0.7, v + 1.3], FLOOR, 2.1))
  for (let k = 0; k < 4; k++) out.push(box(`montaje-mostrador-${k}`, 'I7', 'white', [8 + k * 7.5, 70, 9.9 + k * 7.5, 70.6], FLOOR, 1.0))
  // D · the concert: the stage at the north end, its two lattice towers and the truss over it, the mixing desk, the bar
  const [s0, s1, s2, s3] = CONCIERTO.stage
  out.push(deck('concierto-escenario', 'I7', 'steel', rect(s0, s1, s2, s3), CONCIERTO.y, CONCIERTO.y - FLOOR))
  for (const [k, u] of [[0, s0 - 0.9], [1, s2 + 0.9]] as const) out.push({ kind: 'truss', id: `concierto-torre-${k}`, group: 'I7', role: 'steel', from: N(u, FLOOR, s1 + 0.6), to: N(u, 8.2, s1 + 0.6), width: 1.2, depth: 1.2, yaw: YAW_U } as Truss)
  out.push({ kind: 'truss', id: 'concierto-puente', group: 'I7', role: 'steel', from: N(s0 - 0.3, 7.6, s1 + 0.6), to: N(s2 + 0.3, 7.6, s1 + 0.6), width: 1.2, depth: 1.2 } as Truss)
  out.push(box('concierto-mezcladora', 'I7', 'steel', [56, 36, 61, 38.5], FLOOR, 1.1))
  out.push(box('concierto-barra', 'I7', 'rust', CONCIERTO.bar, FLOOR, 1.05))
  // E · the giant piñatas' plinths
  GIGANTES.forEach(([u, v], k) => out.push(box(`gigante-plinto-${k}`, 'I7', 'white', [u - 2.2, v - 2.2, u + 2.2, v + 2.2], FLOOR, 0.8)))
  // F · two volleyball courts' net posts, the bleachers (three steps a walker climbs) along the east wall
  CANCHA.courts.forEach(([u, v], k) => {
    for (const s of [-1, 1]) out.push(post(`cancha-poste-${k}-${s < 0 ? 'w' : 'e'}`, 'I7', 'steel', u + s * 5.2, v, FLOOR, 2.6, 0.14))
    // the net, a band from post to post
    out.push({ kind: 'beam', id: `cancha-red-${k}`, group: 'I7', role: 'white', from: N(u - 5.13, 2.1, v), to: N(u + 5.13, 2.1, v), width: 0.04, depth: 1.0, yaw: YAW_U })
  })
  const B = CANCHA.bleachers
  const third = (B.u1 - B.u0) / 3
  for (let k = 0; k < 3; k++) out.push(box(`cancha-grada-${k}`, 'I7', 'accent', [B.u0 + k * third, 14, B.u1 - (k === 2 ? 0 : 0), 70], FLOOR, 0.45 * (k + 1)))
  // the south aisle, its walls; halls H and G behind it
  out.push(wall('aisle-w', 'I7', 'white', [AISLE.u0, AISLE.s - T / 2], [AISLE.u0, ARC.s], CEIL_AISLE + CEIL_T))
  out.push(wall('aisle-e', 'I7', 'white', [EAST, AISLE.s], [EAST, ARC.s], CEIL_AISLE + CEIL_T))
  out.push(wall('aisle-s', 'I7', 'white', [AISLE.u0 - T / 2, AISLE.s], [GH.H[0], AISLE.s], CEIL_AISLE + CEIL_T))
  out.push(deck('ceiling-aisle', 'I7', 'white', rect(AISLE.u0, AISLE.s, EAST, ARC.s), CEIL_AISLE + CEIL_T, CEIL_T))
  const GT = CEIL_GH + CEIL_T
  out.push(...run('gh-n', 'I7', 'white', 'u', GH.n, GH.H[0], EAST + T / 2, [GH.doorH, GH.doorG], GT, FLOOR + 4.9))
  out.push(wall('gh-w', 'I7', 'white', [GH.H[0], GH.s - T / 2], [GH.H[0], GH.n], GT))
  out.push(wall('gh-s', 'I7', 'white', [GH.H[0], GH.s], [EAST + T / 2, GH.s], GT))
  out.push(wall('gh-e', 'I7', 'white', [EAST, GH.s], [EAST, GH.n], GT))
  out.push(wall('gh-mid', 'I7', 'white', [GH.H[1], GH.s], [GH.H[1], GH.n], GT))
  out.push(deck('ceiling-gh', 'I7', 'grey', rect(GH.H[0], GH.s, EAST, GH.n), GT, CEIL_T))
  // H · the bazaar's rows of stalls
  BAZAR.rows.forEach((v, rI) => {
    const len = (BAZAR.u1 - BAZAR.u0 - 2) / 3
    for (let k = 0; k < 3; k++) {
      const u0 = BAZAR.u0 + k * (len + 1)
      out.push(box(`bazar-puesto-${rI}-${k}`, 'I7', 'white', [u0, v - 0.6, u0 + len, v + 0.6], FLOOR, 1.0))
    }
  })
  // G · the graduation: its stage and backdrop, the rows of seats facing it, the lectern
  const [g0, g1, g2, g3] = GRADUACION.stage
  out.push(deck('graduacion-escenario', 'I7', 'steel', rect(g0, g1, g2, g3), GRADUACION.y, GRADUACION.y - FLOOR))
  out.push(wall('graduacion-fondo', 'I7', 'steel', [g0 - 0.5, g1 - 0.4], [g2 + 0.5, g1 - 0.4], 6.5, 0.3))
  out.push(box('graduacion-atril', 'I7', 'rust', [(g0 + g2) / 2 - 0.4, g3 - 1.6, (g0 + g2) / 2 + 0.4, g3 - 1.0], GRADUACION.y, 1.15))
  GRADUACION.rows.forEach((v, rI) => GRADUACION.blocks.forEach(([u0, u1], b) => out.push(box(`graduacion-sillas-${rI}-${b}`, 'I7', 'accent', [u0, v - 0.25, u1, v + 0.25], FLOOR, 0.45))))
  return out
}

// ── I8 · the convention centre's rooms and its second level ──────────────────────────────────────────────────────

function convention(): Part[] {
  const out: Part[] = []
  const y = FLOOR_CONV
  // salas MTY 400 and VIP off the lobby: their walls, the door between them, their ceiling, their furniture
  const MT = CEIL_MTY + CEIL_T
  out.push(wall('mty-s', 'I8', 'white', [MTY.u0, MTY.v0], [MTY.u2 + T / 2, MTY.v0], MT))
  out.push(wall('mty-n', 'I8', 'white', [MTY.u0, MTY.v1], [MTY.u2 + T / 2, MTY.v1], MT))
  out.push(...run('mty-vip', 'I8', 'white', 'v', MTY.u1, MTY.v0, MTY.v1, [[-131.6, -130]], MT, y + 2.4))
  out.push(wall('vip-e', 'I8', 'white', [MTY.u2, MTY.v0], [MTY.u2, MTY.v1], MT))
  out.push(deck('ceiling-mty', 'I8', 'white', rect(MTY.u0, MTY.v0, MTY.u2, MTY.v1), MT, CEIL_T))
  for (const u of [-42.2, -40.9, -39.6]) out.push(box(`mty-sillas-${Math.round(-u * 10)}`, 'I8', 'accent', [u - 0.22, -133.3, u + 0.22, -128.3], y, 0.45))
  out.push(box('mty-atril', 'I8', 'rust', [-37.4, -131.2, -36.8, -130.6], y, 1.15))
  out.push(box('vip-mesa', 'I8', 'rust', [-34.3, -132.6, -29.7, -128.8], y, 0.75))
  // salones 101–108: their partitions and ceiling (the gallery's east wall has their doors), rows of chairs or a table
  const ST = CEIL_100 + CEIL_T
  for (let i = 0; i <= S100.n; i++) {
    const v = S100.v0 + i * S100.step
    out.push(wall(`salon-1xx-${i}`, 'I8', 'white', [S100.u0, v], [S100.u1, v], ST))
  }
  out.push(deck('ceiling-100', 'I8', 'white', rect(S100.u0, S100.v0, S100.u1, S100.v0 + S100.n * S100.step), ST, CEIL_T))
  for (let i = 0; i < S100.n; i++) {
    const c = S100.v0 + S100.step * (i + 0.5)
    if (i % 2 === 0) for (const u of [-57, -55.6, -54.2]) out.push(box(`salon-${101 + i}-sillas-${Math.round(-u * 10)}`, 'I8', 'accent', [u - 0.22, c - 2.6, u + 0.22, c + 2.6], y, 0.45))
    else out.push(box(`salon-${101 + i}-mesa`, 'I8', 'rust', [-57.6, c - 2.2, -54.4, c + 2.2], y, 0.75))
  }
  // the service core (kitchens, offices, the escalators' plant, the link to parking E5): solid on the ground floor,
  // carrying the second level
  const C9 = PISO2 - PISO2_T
  const ce = CONV_E + T / 2
  out.push(box('servicios-n', 'I8', 'grey', [S100.u1, LOBBY.v1 + T / 2, ce, ARC.s - T / 2], 0, C9))
  out.push(box('servicios-e', 'I8', 'grey', [LOBBY.u1 + T / 2, -111.85, ce, LOBBY.v1 + T / 2], 0, C9))
  out.push(box('servicios-c', 'I8', 'grey', [LOBBY.u1 + T / 2, MTY.v1 + T / 2, MTY.u2 + T / 2, -111.85], 0, C9))
  out.push(box('servicios-s', 'I8', 'grey', [MTY.u2 + T / 2, LOBBY.v0 + T / 2, ce, -111.85], 0, C9))
  // the second level: its floor, its ceiling, its walls (blocks on its floor), its salons
  const b = N2.band
  const m = N2.magno
  const outline: V2[] = [[b.u[0]!, b.n], [CONV_E, b.n], [CONV_E, m.v0], [N2.foyer.u0, m.v0], [N2.foyer.u0, b.s], [b.u[0]!, b.s]]
  out.push(deck('piso-2n', 'I8', 'concrete', outline, PISO2, PISO2_T))
  const WH = CEIL_2N + CEIL_T - PISO2
  out.push(deck('ceiling-2n', 'I8', 'white', outline, CEIL_2N + CEIL_T, CEIL_T))
  out.push(upper('n2-n', 'I8', 'white', [b.u[0]! - T / 2, b.n], [CONV_E + T / 2, b.n], PISO2, WH))
  out.push(upper('n2-e', 'I8', 'white', [CONV_E, m.v0], [CONV_E, b.n], PISO2, WH))
  out.push(upper('n2-s', 'I8', 'white', [N2.foyer.u0 - T / 2, m.v0], [CONV_E + T / 2, m.v0], PISO2, WH))
  out.push(upper('n2-gran-w', 'I8', 'white', [b.u[0]!, b.s], [b.u[0]!, b.n], PISO2, WH))
  out.push(...run('n2-foyer-w', 'I8', 'white', 'v', N2.foyer.u0, m.v0, b.s, [[STAIR2.v - STAIR2.w / 2 - 0.3, STAIR2.v + STAIR2.w / 2 + 0.3]], WH, PISO2 + 2.4 + 0.1, PISO2))
  out.push(...run('n2-band-s', 'I8', 'white', 'u', b.s, b.u[0]! - T / 2, CONV_E + T / 2, N2.bandDoors, WH, PISO2 + 2.6, PISO2))
  for (const u of b.u.slice(1, -1)) out.push(upper(`n2-sep-${Math.round(u)}`, 'I8', 'white', [u, b.s], [u, b.n], PISO2, WH))
  out.push(...run('n2-magno-n', 'I8', 'white', 'u', m.v1, m.u0, CONV_E, N2.magnoDoorsN, WH, PISO2 + 2.8, PISO2))
  out.push(...run('n2-magno-w', 'I8', 'white', 'v', m.u0, m.v0, m.v1, [N2.magnoDoorW], WH, PISO2 + 2.8, PISO2))
  // the Magno Salón: a gala dinner, round tables, the band's stage
  for (const u of [-22, -12, -2, 8, 18, 28]) for (const v of [-120, -111, -102, -93, -84]) out.push(drum(`magno-mesa-${u}-${-v}`, 'I8', 'white', u, v, 1.0, PISO2, PISO2 + 0.75, 8))
  out.push(deck('magno-escenario', 'I8', 'steel', rect(-10, m.v0 + 0.4, 14, m.v0 + 6), PISO2 + 0.8, 0.8))
  // the Gran Salón: a congress, its stage at the north end, rows of seats facing it
  out.push(deck('gran-escenario', 'I8', 'steel', rect(-57, b.n - 3.6, -34, b.n - 0.3), PISO2 + 0.7, 0.7))
  for (let k = 0; k < 10; k++) for (const [u0, u1] of [[-56, -46.5], [-45, -35.5]] as V2[]) out.push(box(`gran-sillas-${k}-${u0}`, 'I8', 'accent', [u0, b.n - 7.5 - k * 1.3 - 0.25, u1, b.n - 7.5 - k * 1.3 + 0.25], PISO2, 0.45))
  // México: a talk (rows of seats); E.U.A.: a piñata workshop (work tables); Canadá: a board meeting (one table)
  for (let k = 0; k < 6; k++) for (const [u0, u1] of [[-29.5, -20], [-17.5, -8]] as V2[]) out.push(box(`mexico-sillas-${k}-${u0}`, 'I8', 'accent', [u0, b.n - 6 - k * 1.4 - 0.25, u1, b.n - 6 - k * 1.4 + 0.25], PISO2, 0.45))
  for (const u of [-1, 6.5, 13]) for (const v of [-45, -35]) out.push(box(`eua-mesa-${u}-${-v}`, 'I8', 'green', [u - 1.5, v - 0.6, u + 1.5, v + 0.6], PISO2, 0.8))
  out.push(box('canada-mesa', 'I8', 'rust', [21.5, -46, 31.5, -38], PISO2, 0.75))
  // the foyer: cocktail tables, the coffee station
  for (const [u, v] of [[-37.5, -96], [-37.5, -82], [-10, -66.5], [12, -66.5]] as V2[]) out.push(drum(`foyer-mesa-${u}-${-v}`, 'I8', 'white', u, v, 0.45, PISO2, PISO2 + 1.1, 10))
  out.push(box('foyer-cafe', 'I8', 'rust', [N2.foyer.u0 + 0.3, -95, N2.foyer.u0 + 1.1, -87], PISO2, 1.05))
  return out
}

export const PARTS: Part[] = joinRails(openRails(joinWalkways([...lobby(), ...gallery(), ...arcada(), ...halls(), ...booths(), ...feature(), ...stage(), ...others(), ...convention()])))

// ── the check ────────────────────────────────────────────────────────────────────────────────────────────────────

const REQUIRED = [
  'facet-w', 'facet-e', 'facet-door-transom', 'floor-vestibulo', 'ceiling-lobby', 'registro-mostrador', 'stair-2n',
  'gal-w', 'gal-e-0', 'ceiling-gallery', 'stair-arcada', 'info-mostrador',
  'arc-glass-w', 'arc-este-0', 'stair-este', 'floor-este', 'umbral-portal', 'floor-expo', 'balcony-s', 'balcony-n', 'bridge-arcada', 'stair-balcony', 'cafe-techo', 'restaurante-barra', 'auxilio',
  'salas-w', 'salas-n-a', 'salas-n-bf', 'ceiling-sala-A', 'ceiling-sala-B', 'ceiling-sala-F', 'arc-n-lintel-0', 'arc-n-lintel-6',
  'feature-dais', 'stage', 'stage-fondo', 'rifa-poste', 'trivia-mostrador',
  'torneo-mesa-0-0', 'concierto-escenario', 'gigante-plinto-0', 'cancha-grada-0', 'ceiling-aisle', 'ceiling-gh', 'bazar-puesto-0-0', 'graduacion-escenario',
  'ceiling-mty', 'ceiling-100', 'piso-2n', 'ceiling-2n', 'magno-escenario', 'gran-escenario', 'canada-mesa',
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
