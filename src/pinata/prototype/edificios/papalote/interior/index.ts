// PROTOTYPE — the Papalote Museo del Niño's interior (the interior contract, ../../interior/types.ts): the museum as it
// is, mostly underground (docs/reference/places/fundidora/papalote-interior.md): three levels round a 15 m atrium under
// the green roof and its heart skylight, the Megapantalla sunk under its nave; the logo nave's vestíbulo at ground is
// the way in, by the arched east door. The ground opens over all of it (`ground.holes`); the green roof and the naves'
// floors are the interior's own, as ceilings. Built in Horno 3 L's mosaic in Papalote's colours (./build.ts,
// ./props.ts); its spots are the museum's things to do (Toca, juega y aprende).
import type { BuildingInterior, InteriorBox, Spot } from '../../interior/types'
import type { V3 } from '../../kit/parts'
import { ACROSS, ALONG, park, yawX } from '../info'
import { HOLES, L1, L2, L3, MA, MS, PARTS, THEATRE, U, checkBlueprint, rowBand } from './blueprint'
import { build as buildInterior } from './build'
import { FLOOR, P, YAW } from './frame'

const at = (u: number, v: number, y: number): V3 => U(u, y, v)
/** the gardener's yaw facing along −u (west, into the museum from its east door) */
const WEST = Math.atan2(ALONG[1], -ALONG[0])

/** a box squared to the naves (u along, v across, the uv frame): u0…u1 × v0…v1, y0…y1 */
const ubox = (u0: number, u1: number, v0: number, v1: number, y0: number, y1: number): InteriorBox => ({ at: U((u0 + u1) / 2, y0, (v0 + v1) / 2), yaw: YAW, size: [u1 - u0, y1 - y0, v1 - v0] })
/** in the park: the rooms, from the museum's bottom (−15.4) or the theatre's (−11) to about 12 m over the roofs, each
 *  inside the exterior's brick or under its green roof: the logo nave and the north wing under it; the museum's main
 *  body, its south and far-south parts under the green roof (its diagonal edges' slivers left out); the west wing under
 *  the leaf; the IMAX nave and its theatre; the theatre's strips beyond the nave's long walls (below ground only) */
const ROOMS: InteriorBox[] = [
  ubox(MA - 17.0, MA + 17.0, MS - 6.55, MS + 6.55, L3 - 0.4, 23),
  ubox(-6, 36, 38.6, 60, L3 - 0.4, 12),
  ubox(-3.5, 30, 60, 70, L3 - 0.4, 12),
  ubox(2, 22, 70, 79, L3 - 0.4, 12),
  ubox(-23.5, -6, 38.6, 53.5, L1 - 0.4, 12),
  // (the slivers along the diagonal walls, where the ramp's foot and the south corners are)
  ubox(30, 34.8, 60, 62, L3 - 0.4, 12),
  ubox(30, 33, 62, 65, L3 - 0.4, 12),
  ubox(-5.8, -3.5, 60, 65.5, L3 - 0.4, 12),
  ubox(-1.8, 2, 70, 72.5, L3 - 0.4, 12),
  ubox(22, 26.4, 70, 74, L3 - 0.4, 12),
  ubox(-26.2, 26.2, -6.5, 6.5, -11, 24),
  ubox(THEATRE.u0, THEATRE.u1, -THEATRE.v, -6.5, -11, -1.3),
  ubox(THEATRE.u0, THEATRE.u1, 6.5, THEATRE.v, -11, -1.3),
]
/** the two real ways in: the logo gable's arched door, the IMAX nave's east door; each box standing 12 cm up (over
 *  the exterior's plaza, which stays), deep enough to take the brick and its pilasters */
const across = yawX(ACROSS)
const DOORS: InteriorBox[] = [
  { at: P('museo', 17.05, 0.12, 0), yaw: across, size: [2.6, 3.38, 1.5] },
  { at: P('imax', 26.25, 0.12, 0), yaw: across, size: [2.4, 3.18, 1.5] },
]
void park

const spots: Spot[] = [
  // ── ground ──
  { id: 'entrada', kind: 'door', at: at(MA + 16.3, MS - 0.9, FLOOR), label: 'Entrada del museo', does: 'The arched door under the butterfly kite, out to the east plaza' },
  { id: 'entrada-imax', kind: 'door', at: at(25.2, -0.9, FLOOR), label: 'Entrada de la Megapantalla', does: 'The IMAX nave’s east door, out to the east plaza' },
  { id: 'taquilla', kind: 'vendor', at: at(MA + 14.2, MS + 3.6, FLOOR), label: 'Taquilla', does: 'Buy a day pass for the museum and the Megapantalla, and a Lotería album to fill' },
  { id: 'guia', kind: 'npc', at: at(MA + 5.6, MS + 1.6, FLOOR), label: 'Guía Papalote', does: 'Ask the guide where to start: she stamps your passport at every zone below' },
  { id: 'tienda', kind: 'vendor', at: at(MA + 6.0, MS - 2.4, FLOOR), label: 'Tienda Papalote', does: 'Buy kites, plush toys and Lotería decks' },
  { id: 'bajada', kind: 'door', at: at(25.6, 35.9, FLOOR), label: 'Bajada al museo', does: 'Go down the grand stair to Nivel 1, 5 m under the green roof' },
  { id: 'dulceria', kind: 'vendor', at: at(19.5, -3.5, FLOOR), label: 'Dulcería', does: 'Buy palomitas and an agua fresca for the movie' },
  { id: 'acceso', kind: 'door', at: at(15.4, 0, FLOOR), label: 'Acceso a la Megapantalla', does: 'Show your ticket to the usher and go down to the theatre' },
  { id: 'dinos', kind: 'activity', at: at(-11.8, 0.4, FLOOR), label: 'Dinosaurios entre nosotros', does: 'Spin the tyrannosaur round on its turntable and find the bird inside the dinosaur' },
  // ── Nivel 1 ──
  { id: 'tv', kind: 'activity', at: at(8.5, 28.6, L1), label: 'Estudio de TV', does: 'Read the news to the camera: your broadcast plays upstairs' },
  { id: 'telepresencia', kind: 'activity', at: at(7.3, 31.6, L1), label: 'Telepresencia', does: 'Wave to children in museums in other countries on the big screens' },
  { id: 'arte', kind: 'activity', at: at(29.0, 30.2, L1), label: 'Taller de arte y expresión', does: 'Paint, model and collage with reused materials' },
  { id: 'corazon', kind: 'activity', at: at(1.3, 44.4, L1), label: 'El corazón gigante', does: 'Listen to the giant heart beat and count your own' },
  { id: 'carta-corazon', kind: 'pickup', at: at(-3.4, 46.0, L1), label: 'Carta de Lotería: El Corazón', does: 'Pick up the lost Lotería card by the giant heart' },
  { id: 'carrusel', kind: 'activity', at: at(-12.0, 46.0, L1), label: 'Carrusel', does: 'Ride the alebrije horses round and round under the leaf skylight' },
  { id: 'pelotas', kind: 'game', at: at(-15.0, 50.6, L1), label: 'Alberca de pelotas', does: 'Find the three golden balls hidden in the ball pit' },
  { id: 'reciclaje', kind: 'game', at: at(14.0, 40.3, L1), label: 'Estación de reciclaje', does: 'Sort the rubbish into the right bins before the truck comes' },
  { id: 'rampa', kind: 'door', at: at(34.0, 38.8, L1), label: 'La rampa', does: 'Walk down the ramp to Nivel 2' },
  // ── Nivel 2 ──
  { id: 'engranes', kind: 'activity', at: at(14.2, 27.6, L2), label: 'Engranes gigantes', does: 'Turn the crank and watch the giant gears drive one another' },
  { id: 'robots', kind: 'game', at: at(11.4, 37.0, L2), label: 'Vehículos automatizados', does: 'Race your robot car round the track against the others' },
  { id: 'microscopios', kind: 'activity', at: at(27.5, 31.2, L2), label: 'Laboratorio', does: 'Look at leaves, wings and water drops under the microscopes' },
  { id: 'agua', kind: 'game', at: at(0.5, 41.8, L2), label: 'Mesa de agua', does: 'Open the locks and race your paper boat down the channels before the timer runs out' },
  { id: 'acuario', kind: 'activity', at: at(-1.0, 57.0, L2), label: 'Acuario', does: 'Count the fish of the Río Santa Catarina circling the round tank' },
  { id: 'super', kind: 'activity', at: at(16.2, 72.6, L2), label: 'Mi Súper', does: 'Fill the little cart from the shelves and ring it up at the till' },
  { id: 'carta-estrella', kind: 'pickup', at: at(-0.6, 66.0, L2), label: 'Carta de Lotería: La Estrella', does: 'Pick up the lost Lotería card by the hydroponic racks' },
  { id: 'tobogan', kind: 'activity', at: at(9.0, 66.4, L2), label: 'Resbaladilla', does: 'Whoosh down the slide into the dinosaur court' },
  // ── Nivel 3 ──
  { id: 'fosiles', kind: 'game', at: at(17.0, 58.2, L3 + 0.15), label: 'Excavación de fósiles', does: 'Brush the sand away and dig up a fossil before your friends do' },
  { id: 'paleontologa', kind: 'npc', at: at(23.0, 58.4, L3 + 0.15), label: 'La paleontóloga', does: 'Ask about Einstein the apatosaurus and the Monstruo de Aramberri overhead' },
  { id: 'carta-pescado', kind: 'pickup', at: at(16.0, 66.6, L3), label: 'Carta de Lotería: El Pescado', does: 'Pick up the lost Lotería card under the Monstruo de Aramberri' },
  { id: 'burbuja', kind: 'game', at: at(14.0, 37.9, L3), label: 'Burbuja gigante', does: 'Step into the tub and pull the hoop up: close yourself inside a giant soap bubble' },
  { id: 'pinata', kind: 'pinata', at: at(22.0, 41.4, L3), label: 'Piñata de estrella', does: 'Swing at the star piñata and catch the sweets and the Lotería cards that fall out' },
  { id: 'cafeteria', kind: 'vendor', at: at(30.0, 29.0, L3), label: 'Cafetería', does: 'Buy a snack and a juice and rest at the tables' },
  { id: 'loteria', kind: 'game', at: at(-3.0, 52.0, L3), label: 'Lotería gigante', does: 'Play a round of Lotería on the giant board with your cards' },
  // ── the Megapantalla ──
  { id: 'butaca', kind: 'seat', at: at(rowBand(5).a1 - 0.9, -7.7, rowBand(5).y), label: 'Butaca IMAX', does: "Take your seat and watch the Megapantalla's film" },
]

export default {
  name: 'Papalote Museo del Niño',
  blurb: 'Toca, juega y aprende: three levels down round a 15 m atrium under the green roof, the Megapantalla sunk under its nave',
  parts: PARTS,
  ground: { holes: HOLES },
  rooms: ROOMS,
  doors: DOORS,
  spawn: { at: at(MA + 15.4, MS, FLOOR), yaw: WEST },
  views: {
    // the way into the museum: at the grand stair's foot on Nivel 1, eye height, looking along the level
    close: { cam: U(13.6, L1 + 1.6, 35.4), target: U(4, L1 + 1.2, 52) },
    // over the atrium from under the skylight: the three levels, the dinosaur court, the pliosaur
    mid: { cam: U(17, -1.4, 67), target: U(19, -11, 50) },
    // a doll's house from the south-east, over the whole museum and the theatre (the roof and the naves' floors hidden)
    far: { cam: [30, 66, 62], target: [-7.8, -6, -11] },
    // the plan
    drone: { cam: [-7.8, 150, -10.99], target: [-7.8, 0, -11] },
  },
  spots,
  build: () => {
    for (const p of checkBlueprint(PARTS)) console.warn(`[papalote interior] blueprint: ${p}`)
    return buildInterior()
  },
} satisfies BuildingInterior

export { THEATRE }
