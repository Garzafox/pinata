// PROTOTYPE — the Auditorio Banamex's interior (../../interior/types.ts): the concert hall under the fan, a mariachi
// night in full swing (docs/reference/places/fundidora/auditorio-interior.md). Its parts (./blueprint.ts), the build
// (./build.ts), and the stage's views, spawn and spots, all in the building's frame (./frame.ts lays it out by the fan).
import type { BuildingInterior, Spot } from '../../interior/types'
import { PARTS } from './blueprint'
import { buildInterior } from './build'
import { CARD_AT, CARD_D, DV, FLOOR_Y, PHI, Q, STAGE_BACK, STAGE_Y, Y1, polarUV, rakeY } from './frame'

const D = Math.PI / 180
const at = (u: number, y: number, v: number) => Q(u, y, v)
const onPolar = (r: number, a: number, y: number) => {
  const [u, v] = polarUV(r, a)
  return Q(u, y, v)
}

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

