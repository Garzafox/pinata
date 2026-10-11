// PROTOTYPE — Cintermex's interior (the contract: ../../interior/types.ts): in through the red portal's doors on the
// convention centre's glazed south-west facet, the Vestíbulo 2 lobby (registration; salas MTY 400 and VIP; the stair up
// to the Magno Salón, the Gran Salón and salones México, E.U.A. and Canadá round the Vestíbulo 3 foyer), the Vestíbulo 1
// gallery and salones 101–108, down into the Arcada (224 m of red lattice and mural vault, balconies and the red bridge,
// the café, the card tables, the restaurant La Arcada 1200, first aid) and through its doors into the halls: A1 + A2's
// Expo Jardín Piñata, B's card tournament, C's set-up, D's concert, E's giant piñatas, F's volleyball, and off its south
// aisle H's bazaar and G's graduation (docs/reference/places/fundidora/cintermex-interior.md). The parts are
// ./blueprint's, the build ./build's and ./uses'; the spots are the things to do in each.
import type { V3 } from '../../kit/parts'
import type { BuildingInterior, InteriorBox, Spot } from '../../interior/types'
import { FACING, N, P, YAW_U } from '../info'
import {
  AISLE, ARC, AUXILIO, BAL, CONV_E, DOOR, ESTE, FD, GH, HALLS, HALLS_N, LOBBY, BOOTHS, BRIDGE, CAFE, CARTAS, FEATURE, FI, FL, FLOOR, FLOOR_CONV, GAL, INFO, N2, PARTS, PISO2, REGISTRO, RESTAURANTE, RIFA, S100, SEATS,
  STAGE, STAIR2, TRIVIA, VENDOR_BOOTHS, facetAt,
} from './blueprint'
import { buildInterior } from './build'
import { yawAlong } from './frame'

const at = (u: number, y: number, v: number): V3 => N(u, y, v)
/** the gardener's yaw facing the plan direction (du, dv) (it faces (cos yaw, 0, −sin yaw)) */
const GARDENER_YAW = (du: number, dv: number) => {
  const [x, z] = P(du, dv)
  return Math.atan2(-z, x)
}
/** the spot in the aisle before a booth's counter */
const booth = (id: string): { at: V3; yaw: number } => {
  const b = BOOTHS.find((x) => x.id === id)!
  return { at: at(b.u, FLOOR, b.v + b.face * 1.2), yaw: FACING(0, -b.face) }
}
const [du, dv] = facetAt(FL / 2, 1.0)
const [su, sv] = facetAt(FL / 2, 2.4)
const [cu, cv] = facetAt(FL / 2, 1.2)
/** the facet's west end's v, its south end's u */
const FA_V = facetAt(0, 0)[1]
const FB_U = facetAt(FL, 0)[0]
/** the middle of the whole plan (the halls' 273 m and the convention centre's 218 m), under the drone */
const MID = at(12, 0, -25)
const BAND_N = N2.band.n

// ── in the park (../../interior/types.ts `rooms`, `doors`) ──────────────────────────────────────────────────────────

/** a box on the plan rectangle u0…u1 × v0…v1 (its walls' lines), from y0 to y1 */
const room = (u0: number, v0: number, u1: number, v1: number, y0: number, y1: number): InteriorBox => ({
  at: N((u0 + u1) / 2, y0, (v0 + v1) / 2), yaw: YAW_U, size: [u1 - u0, y1 - y0, v1 - v0],
})
/** the rooms, each from the ground to about 12 m over the exterior's roof above it, inside its outer walls: the
 *  convention centre (both levels: north of the facet, east of it, and a box along the facet for the lobby's cut
 *  corner), the Arcada and the park entrance's vestibule in the granite block, each hall, the aisle, halls H and G */
const [fu, fv] = facetAt(FL / 2, 6)
const ROOMS: InteriorBox[] = [
  room(LOBBY.u0, FA_V, CONV_E, N2.band.n, 0, 33),
  room(FB_U, LOBBY.v0, CONV_E, FA_V, 0, 33),
  { at: N(fu, 0, fv), yaw: yawAlong(...FD), size: [FL, 33, 12] },
  room(ARC.w - 0.15, ARC.s - 0.15, ARC.e, ARC.n + 0.15, 0, 37),
  room(ARC.e, ESTE.s - 0.15, ESTE.u1 + 0.15, ESTE.n + 0.15, 0, 29),
  ...HALLS.map((h) => room(h.u0, h.key === 'A' ? -4.0 : ARC.n + 0.15, h.u1, HALLS_N, 0, 27)),
  room(AISLE.u0, AISLE.s, AISLE.u1, ARC.s - 0.15, 0, 22),
  room(GH.H[0], GH.s, GH.G[1], GH.n, 0, 25),
]
/** the doors: the red portal's (14 m of doors on the facet, from the terrace up, through the exterior's glass and its
 *  facet wall in front of ours) and the park entrance's (7 m in the granite block's east face, from the podium up) */
const [pu, pv] = facetAt(FL / 2, -0.7)
const DOORS: InteriorBox[] = [
  { at: N(pu, FLOOR_CONV + 0.02, pv), yaw: yawAlong(...FD), size: [DOOR.d1 - DOOR.d0, DOOR.top - FLOOR_CONV - 0.02, 2.2] },
  { at: N(ESTE.u1 + 0.5, ESTE.floor + 0.02, (ESTE.door[0] + ESTE.door[1]) / 2), yaw: YAW_U, size: [2.2, 3.2 - 0.02, ESTE.door[1] - ESTE.door[0]] },
]

const spots: Spot[] = [
  // the convention centre
  { id: 'puerta-portal', kind: 'door', at: at(du, FLOOR_CONV, dv), yaw: FACING(-FI[0], -FI[1]), label: 'Pórtico rojo', does: 'Leave through the red portal’s doors to the south plaza and the ladle fountain', r: 3 },
  { id: 'registro', kind: 'npc', at: at((REGISTRO.u0 + REGISTRO.u1) / 2, FLOOR_CONV, REGISTRO.v + 1.3), yaw: FACING(0, -1), label: 'Registro', does: 'Get your visitor’s badge from the registration desk, and a first Lotería card with it', r: 3 },
  { id: 'escalera-2n', kind: 'door', at: at(STAIR2.u0 - 1.2, FLOOR_CONV, STAIR2.v), yaw: FACING(1, 0), label: 'Escalera al segundo nivel', does: 'Climb to the convention salons: the Magno Salón, the Gran Salón, México, E.U.A. and Canadá', r: 2 },
  { id: 'mty-400', kind: 'npc', at: at(-39, FLOOR_CONV, -131.2), yaw: FACING(1, 0), label: 'Sala MTY 400: rueda de prensa', does: 'Answer the reporters’ questions about your garden: a good interview brings visitors', r: 2 },
  { id: 'informacion', kind: 'npc', at: at(INFO.u, FLOOR_CONV, INFO.v - 2.4), yaw: FACING(0, 1), label: 'Información', does: 'Ask the guide what’s on in every hall today, and where the star piñata turns', r: 2.5 },
  { id: 'salon-105', kind: 'activity', at: at(-56.5, FLOOR_CONV, S100.v0 + S100.step * 4.5 - 2.6), label: 'Salón 105: clase de papel picado', does: 'Cut a sheet of papel picado to string over your garden', r: 2.2 },
  { id: 'loteria-nopal', kind: 'pickup', at: at(GAL.e - 1.5, FLOOR_CONV, -40.2), label: 'Carta de Lotería: El Nopal', does: 'A lost Lotería card on the bench: catch it for your deck', r: 1.8 },
  // the Arcada
  { id: 'cafe', kind: 'vendor', at: at((CAFE.u0 + CAFE.u1) / 2, FLOOR, CAFE.v1 + 0.5), yaw: FACING(0, -1), label: 'Café de la Arcada', does: 'Buy a café de olla and a pan dulce: they restore your stamina', r: 2.5 },
  { id: 'cartas-mesas', kind: 'game', at: at((CARTAS.u[0]! + CARTAS.u[1]!) / 2, FLOOR, (CARTAS.v[0]! + CARTAS.v[1]!) / 2), label: 'Mesas de batalla de cartas', does: 'Sit down to a practice card battle against another collector, before the Arena', r: 2.5 },
  { id: 'escalera-balcon', kind: 'door', at: at(-29.15, FLOOR, -7.4), yaw: FACING(0, -1), label: 'Escalera al balcón', does: 'Climb to the Arcada’s balconies and the red bridge', r: 1.8 },
  { id: 'puente-rojo', kind: 'activity', at: at((BRIDGE[0] + BRIDGE[1]) / 2, 6.0, (BAL.s[1] + BAL.n[0]) / 2), label: 'El puente rojo', does: 'Look out along the Arcada from the bridge: spot where the star piñata is turning', r: 2.5 },
  { id: 'acceso-parque', kind: 'door', at: at(ESTE.u1 - 2, ESTE.floor, (ESTE.door[0] + ESTE.door[1]) / 2), yaw: FACING(1, 0), label: 'Acceso Parque Fundidora', does: 'The park entrance under the granite block: out to the podium, its fountain trough and the running track', r: 3 },
  { id: 'restaurante', kind: 'vendor', at: at((RESTAURANTE.u0 + RESTAURANTE.u1) / 2 - 2, FLOOR, ARC.s + 2.4), yaw: FACING(0, -1), label: 'Restaurante La Arcada 1200', does: 'Order cabrito and an agua fresca: a full meal restores all your stamina', r: 2.5 },
  { id: 'auxilio', kind: 'npc', at: at(AUXILIO.u, FLOOR, AUXILIO.v - 2.0), yaw: FACING(0, 1), label: 'Primeros auxilios', does: 'Get patched up after a fall, or mend a piñata after a rough battle', r: 2 },
  // Salas A1 + A2: the Expo Jardín Piñata
  { id: 'semillas', kind: 'vendor', ...booth(VENDOR_BOOTHS.semillas), label: 'Semillas del Norte', does: 'Buy native seed packets for your garden: nopal, cempasúchil, chile piquín', r: 1.8 },
  { id: 'herramientas', kind: 'vendor', ...booth(VENDOR_BOOTHS.herramientas), label: 'Herramientas El Jardinero', does: 'Buy a better spade and a watering can: dig faster, water further', r: 1.8 },
  { id: 'pinateria', kind: 'vendor', ...booth(VENDOR_BOOTHS.pinateria), label: 'Piñatería La Estrella', does: 'Buy tissue paper, card and candy to build and fill your own piñatas', r: 1.8 },
  { id: 'sobres', kind: 'vendor', ...booth(VENDOR_BOOTHS.cartas), label: 'Cartas Fundidora', does: 'Buy card packs and trade doubles for the Arena’s card battles', r: 1.8 },
  { id: 'rifa', kind: 'game', at: at(RIFA.u, FLOOR, RIFA.v - 1.3), yaw: FACING(0, 1), label: 'Rifa: la rueda de la fortuna', does: 'Buy a ticket and spin the wheel: win a rare piñata seed', r: 2 },
  { id: 'trivia', kind: 'game', at: at(TRIVIA.u, FLOOR, TRIVIA.v - 1.6), yaw: FACING(0, 1), label: 'Trivia del jardín', does: 'Beat the buzzer on three questions about Monterrey’s plants and piñatas', r: 2 },
  { id: 'estrella', kind: 'pinata', at: at(FEATURE.u, 0.5, FEATURE.v - 4.4), yaw: FACING(0, 1), label: 'La estrella del Cintermex', does: 'The seven-pointed star piñata on the turntable: when the demo ends, swing at it for candy and seeds', r: 2.2 },
  { id: 'escenario', kind: 'activity', at: at((STAGE.u0 + STAGE.u1) / 2 + 2, STAGE.y, STAGE.v0 + 1.2), yaw: FACING(0, -1), label: 'Foro: demostración en vivo', does: 'Join the demo on stage: learn to fill and hang a piñata', r: 2.5 },
  { id: 'butacas', kind: 'seat', at: at(-39, FLOOR, SEATS.v0 + 4 * SEATS.step), yaw: FACING(0, 1), label: 'Butacas del foro', does: 'Take a seat and watch the talk', r: 2 },
  // the other halls
  { id: 'torneo', kind: 'game', at: at(-11.5, FLOOR, 8.5), yaw: FACING(0, 1), label: 'Torneo de cartas (Sala B)', does: 'Sign up and play a round: the winners go on to the Arena', r: 2.5 },
  { id: 'montaje', kind: 'pickup', at: at(12, FLOOR, 29.6), label: 'Montaje (Sala C): una caja rota', does: 'A crate of seed packets split open by the forklift: pick some up, the crew don’t mind', r: 2 },
  { id: 'concierto', kind: 'activity', at: at(58.7, FLOOR, 60), yaw: FACING(0, 1), label: 'Concierto (Sala D)', does: 'Dance in front of the stage: your piñatas back home cheer up', r: 3 },
  { id: 'gigantes', kind: 'pinata', at: at(86, FLOOR, 18.6), yaw: FACING(0, 1), label: 'Piñatas gigantes (Sala E)', does: 'The five-metre star, the burro, the flower: find out which one gets broken tonight', r: 2.5 },
  { id: 'cancha', kind: 'game', at: at(130.3, FLOOR, 13.5), yaw: FACING(0, 1), label: 'Cancha de voleibol (Sala F)', does: 'Join a match: three points to win', r: 2.5 },
  { id: 'bazar', kind: 'vendor', at: at(89, FLOOR, -42.4), yaw: FACING(0, -1), label: 'Bazar navideño (Sala H)', does: 'Buy nativity figures, candied fruit and piñata ornaments', r: 2.5 },
  { id: 'graduacion', kind: 'seat', at: at(128.5, FLOOR, -70), yaw: FACING(0, -1), label: 'Graduación (Sala G)', does: 'Sit with the families and cheer the graduates', r: 2.5 },
  // the second level
  { id: 'gala', kind: 'seat', at: at(8, PISO2, -86.3), yaw: FACING(0, -1), label: 'Gala en el Magno Salón', does: 'Take a seat at the gala dinner and dance to the orchestra', r: 2.5 },
  { id: 'congreso', kind: 'seat', at: at(-45.75, PISO2, BAND_N - 12), yaw: FACING(0, 1), label: 'Congreso (Gran Salón)', does: 'Listen to a talk on Monterrey’s soils: learn which seeds thrive where', r: 2.5 },
  { id: 'taller-eua', kind: 'activity', at: at(2.75, PISO2, -40), label: 'Taller de piñatas (Salón E.U.A.)', does: 'Build a piñata from card and tissue paper, and take it home', r: 2.5 },
  { id: 'junta-canada', kind: 'npc', at: at(26.5, PISO2, -48.5), yaw: FACING(0, 1), label: 'Junta (Salón Canadá)', does: 'Talk to the organisers: they’ll hire you to fill tomorrow’s expo in Sala C', r: 2.5 },
]

const interior: BuildingInterior = {
  name: 'Cintermex · Expo Jardín Piñata',
  blurb: 'In through the red portal: the lobby, the gallery and the convention salons upstairs, the Arcada’s whole length under its mural vault and red bridge, and its halls: the Expo Jardín Piñata, a card tournament, a set-up, a concert, giant piñatas, volleyball, a bazaar and a graduation',
  parts: PARTS,
  spawn: { at: at(su, FLOOR_CONV, sv), yaw: GARDENER_YAW(FI[0], FI[1]) },
  views: {
    close: { cam: at(cu, FLOOR_CONV + 1.7, cv), target: at(-52, FLOOR_CONV + 2.8, -116) },
    // along the Arcada from its west end, the whole walkway to the park entrance
    mid: { cam: at(-62, 12.5, -16), target: at(80, 3.5, -12.5) },
    far: { cam: at(-150, 300, -330), target: at(10, 0, -15) },
    drone: { cam: [MID[0], 470, MID[2] + 2], target: MID },
  },
  spots,
  rooms: ROOMS,
  doors: DOORS,
  build: buildInterior,
}

export default interior
