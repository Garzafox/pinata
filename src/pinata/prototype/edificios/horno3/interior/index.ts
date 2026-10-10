// PROTOTYPE — Horno 3's interior: the Museo del Acero Horno³ (docs/reference/places/fundidora/horno3-interior.md), the
// stage's /prototype/edificios?b=horno3&inside=1. In through the lobby's glass front on the plaza (the taquilla, the
// guide, the shop), north under the green roof to the round Galería del Acero (hands-on: the coal mine's lift, the
// open-pit mine, Reacción en Cadena, Planeta Tierra, the labs, the steel quiz), east into the louvred hall's Galería de
// Historia (the torpedo car, the locomotive, the ladle, the timeline), up the yellow stair to the cast floor at 6 m
// for the Show del Horno (the taphole, the runners, the pour, the bleachers) and the café in the old control room, and
// down round the sleeping giant's hearth. The parts are ./blueprint; the look is ./build.
import type { V3 } from '../../kit/parts'
import type { BuildingInterior, Spot } from '../../interior/types'
import { COLADA_Y, DECK, FLOOR, GALLERY, H, SPIRAL, TORPEDO_Z, PARTS } from './blueprint'
import { FACE, buildInterior } from './build'

const [cx, cz] = GALLERY.c
const yA = FLOOR.acceso
const yG = FLOOR.acero
const yH = FLOOR.historia
const y = COLADA_Y
const g = (dx: number, dz: number): V3 => [cx + dx, yG, cz + dz]

const spots: Spot[] = [
  // the lobby
  { id: 'salida', kind: 'door', at: [-33, yA, 35.4], yaw: 0, label: 'Salida a la plaza', does: 'Back out to the plaza, under the furnace' },
  { id: 'taquilla', kind: 'vendor', at: [-44, yA, 31.3], yaw: Math.PI, label: 'Taquilla', does: 'Buy a ticket for the museum, the Show del Horno and the ride to the top' },
  { id: 'guia', kind: 'npc', at: [-28, yA, 29.3], yaw: Math.PI, label: 'Guía del museo', does: 'Ask the guide the way round and when the next Show del Horno starts' },
  { id: 'tienda', kind: 'vendor', at: [-23.5, yA, 34.4], yaw: Math.PI, label: 'Tienda horno³', does: 'Buy a mini steel ingot, a furnace keyring or a Fundidora Lotería deck' },
  // the Galería del Acero
  { id: 'mina-carbon', kind: 'activity', at: g(-7.5, -2), yaw: -Math.PI / 2, label: 'Elevador a la mina', does: 'Ride the cage 200 m down into a coal mine' },
  { id: 'mina-hierro', kind: 'game', at: g(-2.8, 7.6), yaw: -1.6, label: 'Mina a cielo abierto', does: 'Dig iron ore with the toy shovel and fill the dump truck before the whistle', r: 2.4 },
  { id: 'reaccion', kind: 'activity', at: g(0.6, -12.2), yaw: Math.PI, label: 'Reacción en cadena', does: 'Turn the crank: gears, pulleys and a catapult set off a chain reaction' },
  { id: 'planeta', kind: 'activity', at: g(0, 2.0), yaw: Math.PI, label: 'Planeta Tierra', does: "Spin the globe and watch today's hurricanes and earthquakes" },
  { id: 'trivia', kind: 'game', at: g(8.8, 5.6), yaw: 2.04, label: 'Trivia del acero', does: 'Answer the steel quiz at the kiosk to win a Lotería card' },
  { id: 'lego', kind: 'activity', at: g(-3.4, -7.6), yaw: -2.0, label: 'Laboratorio de innovación', does: 'Build a LEGO robot strong enough to carry a piñata' },
  // the Galería de Historia, and under the cast floor
  { id: 'torpedo', kind: 'activity', at: H(6.3, yH, TORPEDO_Z), yaw: FACE.hx, label: 'Carro torpedo', does: 'Watch the torpedo car fill with molten steel from the cast floor above', r: 2.4 },
  { id: 'obrero', kind: 'npc', at: H(-3, yH, -50.2), yaw: FACE.hmz, label: 'Don Chema, exobrero', does: 'A retired Fundidora worker tells how Horno 3 was lit in 1968 and shut in 1986' },
  { id: 'checador', kind: 'game', at: H(-10.4, yH, -27.5), yaw: FACE.hmx, label: 'Checador', does: 'Punch your time card before the shift whistle blows' },
  { id: 'amarilla', kind: 'door', at: H(SPIRAL.w, yH, -39.2), yaw: FACE.hmz, label: 'Escalera amarilla', does: 'Climb the yellow stair to the cast floor and the Show del Horno' },
  { id: 'loteria', kind: 'pickup', at: H(-6, yH, -41.4), label: 'Carta de Lotería: La Escalera', does: 'A Lotería card lost under the yellow stair: pick it up', r: 1.4 },
  // the cast floor
  { id: 'show', kind: 'activity', at: H(-2.2, y, -12.9), yaw: FACE.hz, label: 'Show del Horno: la colada', does: 'Open the taphole and watch the molten steel pour down the runners', r: 2.6 },
  { id: 'gradas', kind: 'seat', at: H(1.2, y + 0.8, -23.3), yaw: FACE.hz, label: 'Gradas del show', does: 'Sit and watch the Show del Horno: fire, steam and sparks' },
  { id: 'cafe', kind: 'vendor', at: H(-9.2, y, -20.5), yaw: FACE.hmx, label: 'Café El Cuarto de Control', does: 'Order a café de olla and a pan dulce where the furnace was once run' },
  // round the hearth
  { id: 'gigante', kind: 'activity', at: H(-10.2, yH, 0.4), yaw: FACE.hmx, label: 'El Gigante Durmiente', does: "Put your hands on the hearth and feel the sleeping giant breathe" },
  { id: 'pinata', kind: 'pinata', at: H(0, yH, 9.8), yaw: FACE.hz, label: 'Piñata del Gigante', does: "A piñata hides behind the sleeping giant's hearth: give it a whack", r: 2.4 },
]

const look = H(0, 5, -16)
const interior: BuildingInterior = {
  name: 'Museo del Acero',
  blurb: 'The lobby and shop, the round hands-on Galería del Acero, the Galería de Historia in the louvred hall, and the Show del Horno on the cast floor at 6 m',
  parts: PARTS,
  spawn: { at: [-33, yA + 0.05, 34.6], yaw: Math.PI / 2 },
  views: {
    close: { cam: [-33, 2.9, 36.2], target: [-37.5, 1.0, 25] },
    mid: { cam: H(5, 10, -67), target: [look[0], look[1], look[2]] },
    far: { cam: [30, 120, 62], target: [-22, 0, -10] },
    drone: { cam: [-20, 190, -9.9], target: [-20, 0, -10] },
  },
  spots,
  build: buildInterior,
}

void DECK
export default interior
