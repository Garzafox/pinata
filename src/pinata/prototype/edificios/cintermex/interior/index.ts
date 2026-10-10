// PROTOTYPE — Cintermex's interior (the contract: ../../interior/types.ts): in through the red portal's doors on the
// convention centre's glazed south-west facet, the Vestíbulo 2 lobby and its registration desk, the Vestíbulo 1 gallery,
// down into the Arcada (its red lattice, mural vault, balconies and bridge, the café and the card tables), and into
// Salas A1 + A2: the Expo Jardín Piñata in full swing (docs/reference/places/fundidora/cintermex-interior.md). The
// parts are ./blueprint's, the build ./build's; the spots are the expo's things to do.
import type { V3 } from '../../kit/parts'
import type { BuildingInterior, Spot } from '../../interior/types'
import { FACING, N, P } from '../info'
import { BAL, BOOTHS, BRIDGE, CAFE, CARTAS, FEATURE, FI, FL, FLOOR, FLOOR_CONV, GAL, INFO, PARTS, REGISTRO, RIFA, SEATS, STAGE, TRIVIA, VENDOR_BOOTHS, facetAt } from './blueprint'
import { buildInterior } from './build'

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
/** the middle of the plan, under the drone */
const MID = at(-76, 0, -25)

const spots: Spot[] = [
  { id: 'puerta-portal', kind: 'door', at: at(du, FLOOR_CONV, dv), yaw: FACING(-FI[0], -FI[1]), label: 'Pórtico rojo', does: 'Leave through the red portal’s doors to the south plaza and the ladle fountain', r: 3 },
  { id: 'registro', kind: 'npc', at: at((REGISTRO.u0 + REGISTRO.u1) / 2, FLOOR_CONV, REGISTRO.v - 1.3), yaw: FACING(0, 1), label: 'Registro', does: 'Get your visitor’s badge from the registration desk, and a first Lotería card with it', r: 3 },
  { id: 'informacion', kind: 'npc', at: at(INFO.u, FLOOR_CONV, INFO.v - 2.4), yaw: FACING(0, 1), label: 'Información', does: 'Ask the guide what’s on: the demo, the raffle, the card tables, where today’s piñata turns', r: 2.5 },
  { id: 'loteria-nopal', kind: 'pickup', at: at(GAL.e - 1.5, FLOOR_CONV, -50.4), label: 'Carta de Lotería: El Nopal', does: 'A lost Lotería card on the bench: catch it for your deck', r: 1.8 },
  { id: 'cafe', kind: 'vendor', at: at((CAFE.u0 + CAFE.u1) / 2, FLOOR, CAFE.v1 + 0.5), yaw: FACING(0, -1), label: 'Café La Arcada 1200', does: 'Buy a café de olla and a pan dulce: they restore your stamina', r: 2.5 },
  { id: 'cartas-mesas', kind: 'game', at: at((CARTAS.u[0]! + CARTAS.u[1]!) / 2, FLOOR, (CARTAS.v[0]! + CARTAS.v[1]!) / 2), label: 'Mesas de batalla de cartas', does: 'Sit down to a practice card battle against another collector, before the Arena', r: 2.5 },
  { id: 'escalera-balcon', kind: 'door', at: at(-29.15, FLOOR, -7.4), yaw: FACING(0, -1), label: 'Escalera al balcón', does: 'Climb to the Arcada’s balcony and the red bridge', r: 1.8 },
  { id: 'puente-rojo', kind: 'activity', at: at((BRIDGE[0] + BRIDGE[1]) / 2, 6.0, (BAL.s[1] + BAL.n[0]) / 2), label: 'El puente rojo', does: 'Look out over the Arcada from the bridge: spot where the star piñata is turning', r: 2.5 },
  { id: 'semillas', kind: 'vendor', ...booth(VENDOR_BOOTHS.semillas), label: 'Semillas del Norte', does: 'Buy native seed packets for your garden: nopal, cempasúchil, chile piquín', r: 1.8 },
  { id: 'herramientas', kind: 'vendor', ...booth(VENDOR_BOOTHS.herramientas), label: 'Herramientas El Jardinero', does: 'Buy a better spade and a watering can: dig faster, water further', r: 1.8 },
  { id: 'pinateria', kind: 'vendor', ...booth(VENDOR_BOOTHS.pinateria), label: 'Piñatería La Estrella', does: 'Buy tissue paper, card and candy to build and fill your own piñatas', r: 1.8 },
  { id: 'sobres', kind: 'vendor', ...booth(VENDOR_BOOTHS.cartas), label: 'Cartas Fundidora', does: 'Buy card packs and trade doubles for the Arena’s card battles', r: 1.8 },
  { id: 'rifa', kind: 'game', at: at(RIFA.u, FLOOR, RIFA.v - 1.3), yaw: FACING(0, 1), label: 'Rifa: la rueda de la fortuna', does: 'Buy a ticket and spin the wheel: win a rare piñata seed', r: 2 },
  { id: 'trivia', kind: 'game', at: at(TRIVIA.u, FLOOR, TRIVIA.v - 1.6), yaw: FACING(0, 1), label: 'Trivia del jardín', does: 'Beat the buzzer on three questions about Monterrey’s plants and piñatas', r: 2 },
  { id: 'estrella', kind: 'pinata', at: at(FEATURE.u, 0.5, FEATURE.v - 4.4), yaw: FACING(0, 1), label: 'La estrella del Cintermex', does: 'The seven-pointed star piñata on the turntable: when the demo ends, swing at it for candy and seeds', r: 2.2 },
  { id: 'escenario', kind: 'activity', at: at((STAGE.u0 + STAGE.u1) / 2 + 2, STAGE.y, STAGE.v0 + 1.2), yaw: FACING(0, -1), label: 'Foro: demostración en vivo', does: 'Join the demo on stage: learn to fill and hang a piñata', r: 2.5 },
  { id: 'butacas', kind: 'seat', at: at(-39, FLOOR, SEATS.v0 + 4 * SEATS.step), yaw: FACING(0, 1), label: 'Butacas del foro', does: 'Take a seat and watch the talk', r: 2 },
]

const interior: BuildingInterior = {
  name: 'Cintermex · Expo Jardín Piñata',
  blurb: 'In through the red portal: the lobby and its registration, the gallery, the Arcada under its mural vault and red bridge, and Salas A1 + A2 full of booths, a turning star piñata, a raffle wheel and a forum stage',
  parts: PARTS,
  spawn: { at: at(su, FLOOR_CONV, sv), yaw: GARDENER_YAW(FI[0], FI[1]) },
  views: {
    close: { cam: at(cu, FLOOR_CONV + 1.7, cv), target: at(-58, FLOOR_CONV + 2.6, -110) },
    mid: { cam: at(-122.5, 10.5, -1.5), target: at(-72, 1.5, 42) },
    far: { cam: at(-205, 175, -160), target: at(-76, 0, -18) },
    drone: { cam: [MID[0], 340, MID[2] + 2], target: MID },
  },
  spots,
  build: buildInterior,
}

export default interior
