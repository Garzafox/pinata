// PROTOTYPE — Nave Lewis inside (the interior contract, ../../interior/types.ts): the Centro de Exposiciones in the 1956
// Molino de Combinación Lewis, its lobby, the Ala Acero's mill heritage and the Ala Maestranza's fair and stage
// (docs/reference/places/fundidora/naveLewis-interior.md). Its parts are ./blueprint.ts, its build ./build.ts.
import type { BuildingInterior, Spot } from '../../interior/types'
import { N } from '../info'
import { F, FACE, PARTS, STAGE_Y, WALK_V } from './blueprint'
import { build } from './build'

const Q = (u: number, y: number, v: number) => N(u, y, v)

const spots: Spot[] = [
  { id: 'entrada', kind: 'door', at: Q(-15, F, -15.6), yaw: FACE['v-'], label: 'Acceso principal', does: 'Go back out to the south plaza and the corten globe' },
  { id: 'guia', kind: 'npc', at: Q(-15, F, -6.9), yaw: FACE['v+'], label: 'Módulo de información', does: "Ask the guide what's on in the Nave today, and where the piñatas hide" },
  { id: 'taquilla', kind: 'vendor', at: Q(-30, F, -13.2), yaw: FACE['v-'], label: 'Taquilla', does: "Buy a ticket for the Domo's show or a pass to the fair" },
  { id: 'domo', kind: 'door', at: Q(-8.5, F, 15.4), yaw: FACE['v+'], label: 'Túnel al Domo', does: 'Walk through the silver tube into the Domo de Proyecciones' },
  { id: 'cafe', kind: 'vendor', at: Q(-36, F, 13.2), yaw: FACE['v+'], label: 'Café Fundidora', does: 'Buy a café de olla and a concha to keep the gardener going' },
  { id: 'volante', kind: 'activity', at: Q(-55.25, F, -6.3), yaw: FACE['v+'], label: 'El volante del molino', does: "Throw the lever and watch the mill's great flywheel spin up", r: 2.5 },
  { id: 'obrero', kind: 'npc', at: Q(-72, F, -7.2), yaw: FACE['v+'], label: 'Don Ramón, obrero del Molino Lewis', does: 'Hear how the Lewis mill rolled red-hot billets into wire rod and beams, 1956–1981' },
  { id: 'laminadora', kind: 'activity', at: Q(-96.2, F, -8.6), yaw: FACE['v-'], label: 'Laminadora de mano', does: 'Turn the crank and roll a strip of tin into a shiny sheet' },
  { id: 'carta', kind: 'pickup', at: Q(-118.2, F, 12.8), yaw: FACE['v+'], label: 'Carta de Lotería: El Sol', does: 'Pick up the lost Lotería card lying on the crate behind the ore cart' },
  { id: 'maqueta', kind: 'activity', at: Q(-83, F, 8.6), yaw: FACE['v+'], label: 'La maqueta del parque', does: 'Find the garden, the Nave and Horno 3 on the model of the park', r: 2.5 },
  { id: 'semillas', kind: 'vendor', at: Q(22, F, -13.4), yaw: FACE['v-'], label: 'Semillas y macetas', does: 'Buy seed packets and pots for the garden' },
  { id: 'pinatas', kind: 'vendor', at: Q(44, F, -13.4), yaw: FACE['v-'], label: 'Piñatas Doña Lupe', does: 'Buy paper, paste and paint to dress up a piñata' },
  { id: 'tacos', kind: 'vendor', at: Q(14, F, 13.2), yaw: FACE['v+'], label: 'Tacos', does: 'Grab tacos for the gardener and a treat for your piñatas' },
  { id: 'intercambio', kind: 'game', at: Q(46.6, F, 7.6), yaw: FACE['v+'], label: 'Mesa de intercambio de cartas', does: 'Trade piñata cards with the collectors, or challenge one to a card battle' },
  { id: 'loteria', kind: 'game', at: Q(61.5, F, 7.9), yaw: FACE['v+'], label: 'Lotería con el gritón', does: 'Play a round of Lotería: mark the cards the gritón calls before anyone else' },
  { id: 'pinata', kind: 'pinata', at: Q(83, F + 0.06, 9.0), yaw: FACE['v+'], label: 'La piñata del rincón infantil', does: 'Take a swing at the star piñata, or coax out the little piñata hiding in it', r: 2.5 },
  { id: 'butacas', kind: 'seat', at: Q(95, F, -1.6), yaw: FACE['u+'], label: 'Butacas frente al escenario', does: 'Sit down and watch the band play' },
  { id: 'escenario', kind: 'activity', at: Q(111, STAGE_Y, -1.5), yaw: FACE['u-'], label: 'El escenario', does: 'Climb the steps and dance on stage with the band' },
  { id: 'maestranza', kind: 'door', at: Q(107, F, -15.6), yaw: FACE['v-'], label: 'Acceso Maestranza', does: 'Out by the east doors, toward the Lewis chimney' },
  { id: 'acero', kind: 'door', at: Q(-122.8, F, -3), yaw: FACE['u-'], label: 'Acceso Blvd. Acero', does: 'Out by the west doors, toward the Arena' },
]

export default {
  name: 'Centro de Exposiciones Nave Lewis',
  blurb: "The Molino Lewis's 244 m hall: a lobby with the Domo's tunnel, the mill's flywheel and roll stands in the Ala Acero, a fair, a Lotería table and a stage in the Ala Maestranza",
  parts: PARTS,
  spawn: { at: Q(-15, F, -15.2), yaw: WALK_V },
  views: {
    close: { cam: Q(-15, 1.7, -16.4), target: Q(-15, 3.4, 0) },
    mid: { cam: Q(9.5, 6.5, -15.5), target: Q(62, 0.5, 2) },
    far: { cam: Q(-12, 125, 95), target: Q(-12, 0, -3) },
    drone: { cam: [-1.6, 440, 1], target: [-1.6, 0, 0] },
  },
  spots,
  build,
} satisfies BuildingInterior
