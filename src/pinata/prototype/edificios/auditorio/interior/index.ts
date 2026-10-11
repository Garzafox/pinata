// PROTOTYPE — the Auditorio Banamex's interior (../../interior/types.ts): the concert hall under the fan, a mariachi
// night in full swing (docs/reference/places/fundidora/auditorio-interior.md). Its parts (./blueprint.ts), the build
// (./build.ts), and the stage's views, spawn and spots, all in the building's frame (./frame.ts lays it out by the fan).
import type { BuildingInterior, InteriorBox, Spot } from '../../interior/types'
import { PARTS, STAGE_DOOR } from './blueprint'
import { buildInterior } from './build'
import { CARD_AT, CARD_D, DV, FLOOR_Y, GLASS, LOBBY_U, PHI, PROSC, Q, STAGE_BACK, STAGE_Y, Y1, YAW_V, polarUV, rakeY, yawOf } from './frame'

const D = Math.PI / 180
const at = (u: number, y: number, v: number) => Q(u, y, v)
const onPolar = (r: number, a: number, y: number) => {
  const [u, v] = polarUV(r, a)
  return Q(u, y, v)
}

// ── in the park: the rooms and the ways in (../../interior/park.ts, cut.ts) ────────────────────────────────────────
// The rooms cover the whole hall from the ground to 12 m over the exterior's roof (the fan's field 19.8 m, the stage
// house's frieze 27.4 m), kept inside the fan's flat sides and the rim (96.3 m): the stage house in two boxes (its back
// at full width, then the splay to the proscenium), the stalls in two squared to the axis, the rake, the cross-aisle and
// the foyers in ten narrow wedges round the ring (corners within 96.1 m of the fan's centre), the lobby under the
// entrance block (14 m). The canopy and the plaza stay outdoors.
/** a box squared to the axis, between u0…u1 and v0…v1, from y0 to y1 */
const boxUV = (u0: number, u1: number, v0: number, v1: number, y0: number, y1: number): InteriorBox => ({
  at: Q((u0 + u1) / 2, y0, (v0 + v1) / 2), yaw: YAW_V, size: [u1 - u0, y1 - y0, v1 - v0],
})
/** a box along the radius at angle a (rad) from the axis, from depth d0 to d1, `w` wide */
const boxRadial = (a: number, d0: number, d1: number, w: number, y1: number): InteriorBox => {
  const [u, v] = polarUV((d0 + d1) / 2, a)
  return { at: Q(u, ROOM_FLOOR, v), yaw: yawOf(Math.sin(a), Math.cos(a)), size: [w, y1 - ROOM_FLOOR, d1 - d0] }
}
/** the rooms' floor: just over the plaza's paving and its terracotta inlay (10 and 16 cm), which run on under the lobby
 *  and the rim: their colliders' middles fall inside the rooms' plan, and the park must keep them (a room drops every
 *  exterior solid whose middle it holds); the interior's floors are 10 cm up, so the gardener (0.3 m of slack) is in */
const ROOM_FLOOR = 0.17
const FAN_TOP = 19.8 + 12
const STAGE_TOP_OUT = 27.4 + 12
/** the wedges round the ring: ±48.5° in ten, their outer corners 96.1 m out, in two lengths (the inner ones narrower,
 *  so their corners near the stage stay inside the fan's flat sides) */
const WEDGES: InteriorBox[] = Array.from({ length: 10 }, (_, k) => {
  const step = 97 / 10
  const a = (-48.5 + step * (k + 0.5)) * D
  const half = (step / 2) * D
  const d1 = 96.1 * Math.cos(half)
  return [boxRadial(a, 44, 70, 2 * 70 * Math.tan(half), FAN_TOP), boxRadial(a, 69.5, d1, 2 * d1 * Math.tan(half), FAN_TOP)]
}).flat()
const ROOMS: InteriorBox[] = [
  boxUV(-18.95, 18.95, STAGE_BACK - 0.15, 13, ROOM_FLOOR, STAGE_TOP_OUT),
  boxUV(-16.8, 16.8, 10.8, PROSC + 0.2, ROOM_FLOOR, STAGE_TOP_OUT),
  boxUV(-26, 26, PROSC + 0.2, 30, ROOM_FLOOR, FAN_TOP),
  boxUV(-40, 40, 30, 47, ROOM_FLOOR, FAN_TOP),
  ...WEDGES,
  boxUV(-LOBBY_U - 0.15, LOBBY_U + 0.15, 84, GLASS + 0.15, ROOM_FLOOR, 14 + 12),
]
/** the glass doors under the canopy (through the exterior's glass, 30 cm on), and the stage door onto the dock */
const DOORS: InteriorBox[] = [
  // (over the paving and its terracotta inlay, which run on under the doors: a collider reaching into a door goes, and
  // the plaza's and the inlay's would; the exterior glass's last 7 cm under it stay, a sill)
  boxUV(-2, 2, GLASS - 0.15, GLASS + 0.7, ROOM_FLOOR, 3.2),
  boxUV(STAGE_DOOR[0] - STAGE_DOOR[1] / 2, STAGE_DOOR[0] + STAGE_DOOR[1] / 2, STAGE_BACK - 0.95, STAGE_BACK + 0.15, STAGE_Y, STAGE_Y + STAGE_DOOR[2]),
]

const spots: Spot[] = [
  { id: 'salida', kind: 'door', at: at(0, FLOOR_Y, 101.8), label: 'Salida a la plaza', does: 'Step out through the glass doors, under the canopy, onto the north plaza', r: 1.6 },
  { id: 'taquilla', kind: 'vendor', at: at(-10.7, FLOOR_Y, 97.6), label: 'Taquilla', does: "Buy a ticket for tonight's mariachi (or a pack of Lotería cards)" },
  { id: 'informacion', kind: 'npc', at: at(10.7, FLOOR_Y, 97.6), label: 'Módulo de información', does: "Ask the host where your seat is, and what's on next week" },
  { id: 'foto', kind: 'activity', at: at(0, FLOOR_Y, 87.6), label: 'Foto del recuerdo', does: 'Strike a pose at the photo wall with your piñatas', r: 2.4 },
  { id: 'acomodador', kind: 'npc', at: at(1.2, Y1, 84.6), label: 'Acomodador', does: 'Show your ticket and the usher walks you down to your row' },
  { id: 'barra', kind: 'vendor', at: onPolar(91, -20.5 * D, FLOOR_Y), label: 'Barra', does: 'Order a michelada or an agua de jamaica (a thirsty piñata likes one too)' },
  { id: 'mercancia', kind: 'vendor', at: onPolar(91, 19 * D, FLOOR_Y), label: 'Mercancía oficial', does: 'Buy the tour T-shirt, a sombrero or a piñata keychain' },
  { id: 'dulceria', kind: 'vendor', at: onPolar(91, 35 * D, FLOOR_Y), label: 'Dulcería', does: 'Palomitas, elotes and nieve: snacks that tame a grumpy piñata' },
  { id: 'palco', kind: 'seat', at: onPolar(81, 21.5 * D, Y1), label: 'Palco Platinum', does: 'Watch from the boxes on the cross-aisle, with table service' },
  { id: 'butaca', kind: 'seat', at: onPolar(33.5, PHI[3]!, FLOOR_Y), label: 'Butaca en luneta', does: 'Take your seat in the front stalls and watch the show' },
  { id: 'sonido', kind: 'npc', at: at(0, FLOOR_Y, 46.6), label: 'Ingeniero de sonido', does: 'Ask the sound engineer to turn it up, and get the set list' },
  { id: 'escenario', kind: 'activity', at: at(0, STAGE_Y, 18.4), label: 'Escenario: el zapateado', does: 'Dance a zapateado with the mariachi under the moving lights', r: 2.6 },
  { id: 'ritmo', kind: 'game', at: at(4.2, STAGE_Y, 9.4), label: 'Ritmo del mariachi', does: 'Keep the beat of the son on the guitarrón: a rhythm mini-game' },
  { id: 'jefa', kind: 'npc', at: at(-13.6, STAGE_Y, 11.2), label: 'Jefa de escena', does: 'The stage manager has jobs: cue the band, fix a light, find the lost card' },
  { id: 'pinata', kind: 'pinata', at: at(-8, STAGE_Y, 0.4), label: 'Piñata del camerino', does: "A fan's piñata hangs backstage: break it for candy and a Lotería card" },
  { id: 'artistas', kind: 'door', at: at(6, STAGE_Y, STAGE_BACK + 1.2), label: 'Acceso artistas', does: 'The stage door: out to the dressing rooms and the loading dock' },
  {
    id: 'loteria', kind: 'pickup', at: Q(CARD_AT[0], rakeY(CARD_D), CARD_AT[1]), label: 'Carta de Lotería: El Músico',
    does: 'Someone dropped a Lotería card in the aisle: pick it up for your deck',
  },
]

export default {
  name: 'Auditorio Citibanamex',
  blurb: 'A mariachi night in the fan-shaped hall: raked platea and luneta, the stage under its backdrop, the lobby, the foyers and their bars',
  parts: PARTS,
  rooms: ROOMS,
  doors: DOORS,
  spawn: { at: at(0, FLOOR_Y, 100.6), yaw: Math.atan2(DV[1], -DV[0]) },
  views: {
    close: { cam: at(5, 1.7, 101.6), target: at(-7, 4.5, 90) },
    mid: { cam: at(-4, 12.4, 81), target: at(0, 3, 14) },
    far: { cam: at(-120, 150, 170), target: at(0, 0, 48) },
    drone: { cam: at(0, 290, 48.6), target: at(0, 0, 49) },
  },
  spots,
  build: buildInterior,
} satisfies BuildingInterior

