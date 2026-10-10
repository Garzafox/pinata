// PROTOTYPE — the Papalote Museo del Niño's interior (the interior contract, ../../interior/types.ts): the two brick naves
// fitted out (docs/reference/places/fundidora/papalote-interior.md). The museum's logo nave is a hands-on floor in the
// real museum's zones, round a mezzanine (./blueprint.ts), the IMAX nave the Megapantalla and its lobby, a walk across
// the plaza between their doors. Built in Horno 3 L's mosaic in Papalote's colours (./build.ts); its spots are the
// museum's things to do (Toca, juega y aprende). The way in is the logo gable's arched door, as the real one.
import type { BuildingInterior, Spot } from '../../interior/types'
import type { V3 } from '../../kit/parts'
import { ALONG } from '../info'
import { MEZZ, PARTS, checkBlueprint, rowBand } from './blueprint'
import { build } from './build'
import { FLOOR, P } from './frame'

const m = (a: number, s: number, y = FLOOR): V3 => P('museo', a, y, s)
const i = (a: number, s: number, y = FLOOR): V3 => P('imax', a, y, s)
/** the gardener's yaw facing along the nave's −a (west, into the museum from its east door) */
const WEST = Math.atan2(ALONG[1], -ALONG[0])

const row6 = rowBand(5).y

const spots: Spot[] = [
  // ── the museum ──
  { id: 'salida', kind: 'door', at: m(16.3, -0.9), label: 'Salida a la plaza', does: 'Go out across the plaza to the Megapantalla IMAX' },
  { id: 'taquilla', kind: 'vendor', at: m(14.2, 3.6), label: 'Taquilla', does: 'Buy a day pass for the museum and the Megapantalla, and a Lotería album to fill' },
  { id: 'guia', kind: 'npc', at: m(13.0, -1.6), label: 'Guía Papalote', does: 'Ask the guide where to start: she stamps your passport at every zone' },
  { id: 'engranes', kind: 'activity', at: m(7.4, 4.3), label: 'Engranes gigantes', does: 'Turn the crank and watch the giant gears drive one another' },
  { id: 'agua', kind: 'game', at: m(2.5, 1.0), label: 'Mesa de agua', does: 'Open the locks and race your paper boat down the channels before the timer runs out' },
  { id: 'turbina', kind: 'activity', at: m(3.4, 3.9), label: 'Energía del viento', does: 'Pedal the bike to spin the wind turbine and light up its lamps' },
  { id: 'super', kind: 'activity', at: m(2.2, -3.3), label: 'Mi Súper', does: 'Fill the little cart from the shelves and ring it up at the till' },
  { id: 'trepa', kind: 'activity', at: m(-0.5, 5.25), label: 'Torre para trepar', does: 'Climb the giant blocks up to the lab on the mezzanine' },
  { id: 'resbaladilla', kind: 'activity', at: m(-9.2, -2.7, MEZZ.y), label: 'Resbaladilla', does: 'Whoosh down the slide from the lab to EXPRESO' },
  { id: 'burbuja', kind: 'game', at: m(-5.6, 0.95), label: 'Burbuja gigante', does: 'Step into the tub and pull the hoop up: close yourself inside a giant soap bubble' },
  { id: 'pinata', kind: 'pinata', at: m(-4.4, 0.7), label: 'Piñata de estrella', does: 'Swing at the star piñata and catch the sweets and the Lotería cards that fall out' },
  { id: 'carrusel', kind: 'activity', at: m(-10.3, 2.2), label: 'Carrusel', does: 'Ride the alebrije horses round and round' },
  { id: 'tv', kind: 'activity', at: m(-13.6, -3.9), label: 'Estudio de TV', does: 'Read the news to the camera: your broadcast plays on the monitor' },
  { id: 'carta-estrella', kind: 'pickup', at: m(-2.7, -3.2, MEZZ.y), label: 'Carta de Lotería: La Estrella', does: 'Pick up the lost Lotería card by the telescope' },
  { id: 'carta-corazon', kind: 'pickup', at: m(-10.8, -3.4, MEZZ.y), label: 'Carta de Lotería: El Corazón', does: 'Pick up the lost Lotería card by the giant heart' },
  // ── the Megapantalla ──
  { id: 'carta-pescado', kind: 'pickup', at: i(19.3, -2.6), label: 'Carta de Lotería: El Pescado', does: 'Pick up the lost Lotería card under the Monstruo de Aramberri' },
  { id: 'dulceria', kind: 'vendor', at: i(16.0, -3.5), label: 'Dulcería', does: 'Buy palomitas and an agua fresca for the movie' },
  { id: 'tienda', kind: 'vendor', at: i(21.0, 3.5), label: 'Tienda Papalote', does: 'Buy kites, plush toys and Lotería decks' },
  { id: 'acceso', kind: 'door', at: i(9.9, -5.3), label: 'Acceso a la Megapantalla', does: 'Show your ticket to the usher and go in to the theatre' },
  { id: 'butaca', kind: 'seat', at: i(-4.6, -5.4, row6), label: 'Butaca IMAX', does: "Take your seat and watch the Megapantalla's film" },
]

for (const p of checkBlueprint(PARTS)) console.warn(`[papalote interior] blueprint: ${p}`)

export default {
  name: 'Papalote Museo del Niño',
  blurb: 'Toca, juega y aprende: the six zones round a mezzanine in the logo nave, the Megapantalla IMAX next door',
  parts: PARTS,
  spawn: { at: m(15.4, 0), yaw: WEST },
  views: {
    // at the arched door, eye height, looking down the museum
    close: { cam: m(16.3, 0.7, 1.75), target: m(2, -0.6, 1.55) },
    // from the mezzanine's west end across the zones to the vestíbulo
    mid: { cam: m(-16.2, 5.6, 5.9), target: m(5, -1.0, 1.0) },
    // a doll's house from the south-east, over both naves
    far: { cam: [52, 62, 12], target: [2, 0, -30] },
    // the plan
    drone: { cam: [0, 150, -31.99], target: [0, 0, -32] },
  },
  spots,
  build,
} satisfies BuildingInterior
