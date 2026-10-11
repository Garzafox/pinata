// PROTOTYPE — Horno 3's interior: the Museo del Acero Horno³ (docs/reference/places/fundidora/horno3-interior.md), the
// stage's /prototype/edificios?b=horno3&inside=1. In through the lobby's glass front on the plaza (the taquilla, the
// guide, the shop); along the passage at grade into the science museum's level 0, or down the lobby's grand stair to its
// level −1, 5.5 m below ground (the Galería del Acero: two levels of hands-on exhibits round an atrium, the yellow
// helical stair hanging in it round Planeta Tierra); east into the louvred hall's Galería de Historia (the torpedo car,
// the locomotive, the ladle, the mezzanine); up to the cast floor at 6 m for the Show del Horno and the café, and up
// again through the furnace's structure to the tuyere platform; round the sleeping giant's hearth; and, by its own
// door on the plaza, El Lingote, the restaurant on the museum's top floor over the stoves' terrace. The parts are
// ./blueprint; the look is ./build and ./dress.
import type { V3 } from '../../kit/parts'
import type { BuildingInterior, Spot } from '../../interior/types'
import { COLADA_Y, EXHIBITS, FLOOR, GALLERY, GROUND_HOLES, H, PARTS, R, SALON, TOBERAS_Y, TORPEDO_Z, WELL, helix, onCircle } from './blueprint'
import { buildInterior } from './build'
import { DOORS, GREEN_ROOF_SHEETS, ROOMS } from './inpark'
import { FACE } from './sheets'

const yA = FLOOR.acceso
const yG = FLOOR.acero
const yL = FLOOR.low
const yH = FLOOR.historia
const [cx, cz] = GALLERY.c
/** a spot on a science-museum station's front, `d` metres out, facing it */
const atStation = (id: string, d: number): { at: V3; yaw: number } => {
  const e = EXHIBITS.find((q) => q.id === id)!
  const a = (e.deg * Math.PI) / 180
  const [x, z] = onCircle(a, e.r - e.size[2] / 2 - d)
  return { at: [x, e.level < 0 ? yL : yG, z], yaw: Math.atan2(Math.cos(a), Math.sin(a)) }
}
const hx = helix()
const top = hx.A(8)
const d7 = hx.dir(7)
/** a step onto level 0 past the helix's top flight */
const helixTop: V3 = [top.mid[0] + d7[0] * 1.0, yG, top.mid[1] + d7[1] * 1.0]
const MID = onCircle((95 * Math.PI) / 180, 8.6)
const MID2 = onCircle((280 * Math.PI) / 180, 7)
const rowYaw = (a: number, b: number) => {
  const p = R(0, 0, 0)
  const q = R(a, 0, b)
  return Math.atan2(q[0] - p[0], q[2] - p[2])
}

const spots: Spot[] = [
  // the lobby
  { id: 'salida', kind: 'door', at: [-33, yA, 35.4], yaw: 0, label: 'Salida a la plaza', does: 'Back out to the plaza, under the furnace' },
  { id: 'taquilla', kind: 'vendor', at: [-49, yA, 31.3], yaw: Math.PI, label: 'Taquilla', does: 'Buy a ticket for the museum, the Show del Horno and the ride to the top' },
  { id: 'guia', kind: 'npc', at: [-30, yA, 33.0], yaw: Math.PI, label: 'Guía del museo', does: 'Ask the guide the way round and when the next Show del Horno starts' },
  { id: 'tienda', kind: 'vendor', at: [-23.5, yA, 34.4], yaw: Math.PI, label: 'Tienda horno³', does: 'Buy a mini steel ingot, a furnace keyring or a Fundidora Lotería deck' },
  { id: 'gran-escalera', kind: 'door', at: [WELL.mid, yA, WELL.z1 + 0.9], yaw: Math.PI, label: 'Gran escalera', does: "Go down the grand stair to the science museum's lower level, 5.5 m underground" },
  // the science museum
  { id: 'helice', kind: 'door', at: helixTop, yaw: Math.PI, label: 'Escalera helicoidal', r: 1.6, does: 'Wind down the yellow helical stair round Planeta Tierra' },
  { id: 'mina-carbon', kind: 'activity', ...atStation('mina-jaula', 1.1), label: 'Elevador a la mina', does: 'Ride the cage 200 m down into a coal mine', r: 2.4 },
  { id: 'mina-hierro', kind: 'game', ...atStation('mina-tajo', 1.0), label: 'Mina a cielo abierto', does: 'Dig iron ore with the toy shovel and fill the dump truck before the whistle', r: 2.6 },
  { id: 'reaccion', kind: 'activity', ...atStation('reaccion', 1.0), label: 'Reacción en cadena', does: 'Turn the crank: gears, pulleys and a catapult set off a chain reaction', r: 2.6 },
  { id: 'planeta', kind: 'activity', at: [cx, yL, cz + 2.7], yaw: Math.PI, label: 'Planeta Tierra', does: "Spin the globe and watch today's hurricanes and earthquakes" },
  { id: 'trivia', kind: 'game', ...atStation('trivia', 0.9), label: 'Trivia del acero', does: 'Answer the steel quiz at the kiosk to win a Lotería card' },
  { id: 'robots', kind: 'activity', ...atStation('lego', 1.0), label: 'Laboratorio de innovación', does: 'Build a LEGO robot strong enough to carry a piñata, then race it in the Iron Lion arena', r: 2.4 },
  // the history hall and the cast house
  { id: 'torpedo', kind: 'activity', at: H(6.3, yH, TORPEDO_Z), yaw: FACE.hx, label: 'Carro torpedo', does: 'Watch the torpedo car fill with molten steel from the cast floor above', r: 2.4 },
  { id: 'loteria', kind: 'pickup', at: H(-6, yH, -41.4), label: 'Carta de Lotería: La Escalera', does: 'A Lotería card lost under the cast floor\'s stair: pick it up', r: 1.4 },
  { id: 'show', kind: 'activity', at: H(-2.2, COLADA_Y, -12.9), yaw: FACE.hz, label: 'Show del Horno: El Gigante Durmiente', does: 'Open the taphole and watch the molten steel pour down the runners', r: 2.6 },
  { id: 'toberas', kind: 'activity', at: H(1.6, TOBERAS_Y, -8.6), yaw: FACE.hz, label: 'Plataforma de toberas', does: "Look through a tuyere's peephole at the fire inside the hearth" },
  { id: 'pinata', kind: 'pinata', at: H(0, yH, 9.8), yaw: FACE.hz, label: 'Piñata del Gigante', does: "A piñata hides behind the sleeping giant's hearth: give it a whack", r: 2.4 },
  // El Lingote
  { id: 'lingote', kind: 'npc', at: [1.2, 0.1, 28.4], yaw: Math.PI, label: 'El Lingote: anfitrión', does: 'Ask for a table upstairs at El Lingote, over the stoves' },
  { id: 'barra', kind: 'vendor', at: R(11.4, FLOOR.lingote, 12.75), yaw: rowYaw(0, -1), label: 'Barra de El Lingote', does: 'Order an agua fresca or a café de olla at the copper bar', r: 2.2 },
  { id: 'mesa', kind: 'seat', at: R(SALON.a1 - 4.8, FLOOR.lingote, 14.05), yaw: rowYaw(1, 0), label: 'Mesa en la terraza', does: 'Sit on the terrace and watch the stoves and the Cerro de la Silla over dinner' },
]

const interior: BuildingInterior = {
  name: 'Museo del Acero',
  blurb: 'The lobby and its grand stair, the two-level science museum round its helical stair, the history hall, the Show del Horno on the cast floor and the tuyere platform, and El Lingote over the stoves',
  // (and, for the park's walker, the green roof's top where its door boxes drop the berm under it: ./inpark)
  parts: [...PARTS, ...GREEN_ROOF_SHEETS],
  rooms: ROOMS,
  doors: DOORS,
  spawn: { at: [-33, yA + 0.05, 34.6], yaw: Math.PI / 2 },
  views: {
    close: { cam: [-33, 2.9, 36.2], target: [-38.5, 0.6, 26] },
    mid: { cam: [MID[0], yG + 2.4, MID[1]], target: [MID2[0], yL + 0.5, MID2[1]] },
    far: { cam: [48, 120, 92], target: [-16, -2, -4] },
    drone: { cam: [-13, 205, 0.1], target: [-13, 0, 0] },
  },
  spots,
  ground: { holes: GROUND_HOLES },
  build: buildInterior,
}

export default interior
