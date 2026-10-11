// PROTOTYPE — the interiors of Carlos y Adolfo Prieto (/prototype/edificios?b=prieto&inside=1): the Auditorio Carlos
// Prieto (its Déco foyer with the taquilla and the café, the hall under its timber gable on white arched trusses with
// its chair rows, balcony and fans, a recital on the stage, the backstage and dressing room) and the Escuela Adolfo
// Prieto (CONARTE's arts school: the vestíbulo, the exhibition, the gráfica's press, two storeys of rooms round the
// courtyard under its pale gable, with its palms, picnic tables, papel picado and a piñata; upstairs the dance studio,
// the music room, the circus room, the art room, the photo studio and the library). The research and the layout are
// docs/reference/places/fundidora/prieto-interior.md; the parts ./blueprint.ts, the build ./build.ts and ./rooms.ts.
import type { BuildingInterior, Spot } from '../../interior/types'
import { AUD, SCHOOL } from '../info'
import { AP, A_BALC, A_FLOOR, A_STAGE, PARTS, SP, S_FLOOR, S_PATIO, S_UP, TARIMA } from './blueprint'
import type { InteriorBox } from '../../interior/types'
import { build } from './build'

const A = AUD
const S = SCHOOL
/** a spot's yaw facing a frame direction (du, dv) */
const face = (f: typeof A, du: number, dv: number) => {
  const x = f.u[0] * du + f.v[0] * dv
  const z = f.u[1] * du + f.v[1] * dv
  return Math.atan2(x, z)
}

/** a box in a frame: u0..u1 along, v0..v1 across, from y0 to y1 */
const box = (f: typeof A, u0: number, u1: number, v0: number, v1: number, y0: number, y1: number): InteriorBox => ({ at: f.at3((u0 + u1) / 2, y0, (v0 + v1) / 2), yaw: f.yaw, size: [u1 - u0, y1 - y0, v1 - v0] })

/** a door box: its threshold's middle at (u, y0, v) in a frame, facing out along the frame direction (du, 0) (its depth
 *  runs along u, its width across along v), w wide, from y0 to y1, `depth` through the walls */
const doorBox = (f: typeof A, u: number, v: number, out: 1 | -1, w: number, y0: number, y1: number, depth: number): InteriorBox => ({
  at: f.at3(u, y0, v), yaw: f.yawLong + (out > 0 ? 0 : Math.PI), size: [w, y1 - y0, depth],
})

/**
 * In the park: the rooms, from the ground to about 12 m over the exterior's roofs (the follow camera over them still
 * counts as in), out to 5 cm inside the exterior's faces (the camera can reach my outer walls' backs: the boxes take in
 * their thickness). Each building's are notched round its way in: the exterior is cut 1.2 m round a room
 * (../../interior/cut.ts ROOM_PAD) while the camera is in one, and that must not reach the paving outside the doors (the
 * porch's, the portal's landing and ramp), or looking out you'd see the lawn under it. So the auditorio's boxes keep
 * 1.3 m off the porch's recess (u −25.5…−23 to its paving's end at −22.7, v 0…5.7), and the school's 1.5 m off the
 * landing (from u 32.75) and the ramp (u 32.5…34, v −9.3…−3.3) in front of its portal (v ±3.3)
 */
const ROOMS: InteriorBox[] = [
  // the auditorio: the hall, the south range, the backstage and the foyer's east part (its ridge 12.6); the foyer's
  // west parts north and south of the porch (its blocks 7.2 / 9.4)
  box(A, -21.4, 25.45, -10.65, 11.15, 0, 12.6 + 12),
  box(A, -25.45, -21.4, -10.75, -1.3, 0, 9.4 + 12),
  box(A, -25.45, -21.4, 7.0, 11.15, 0, 9.4 + 12),
  // the school (its parapet 9.8, the courtyard's ridge 14.56), and its east range's ends either side of the portal
  box(S, -32.35, 31.25, -19.3, 19.3, 0, 14.6 + 12),
  box(S, 31.25, 32.35, -19.3, -10.7, 0, 14.6 + 12),
  box(S, 31.25, 32.35, 4.6, 19.3, 0, 14.6 + 12),
]
/**
 * The ways in: the auditorio's double doors at the back of its porch (its doorway v 1.4…4.3, 3.2 m tall, through the
 * porch's back wall and the exterior's doors at u −23), and the school's doors in the fretwork portal (v ±1.9, from its
 * floor at 0.6 to 3.6, through its east wall, the plinth and the portal to u 32.81). Each starts 2 cm over the paving
 * outside (the Explanada's at 0.1, the portal's landing at 0.6), so the zone keeps those floors.
 */
const DOORS: InteriorBox[] = [
  doorBox(A, AP.porch.back - 0.6, (AP.porch.doors[0] + AP.porch.doors[1]) / 2, -1, AP.porch.doors[1] - AP.porch.doors[0], 0.12, 3.2, 1.6),
  doorBox(S, SP.e + 0.55, (SP.doors[0] + SP.doors[1]) / 2, 1, SP.doors[1] - SP.doors[0], S_FLOOR + 0.02, S_FLOOR + 3.0, 1.4),
]

const spots: Spot[] = [
  // the auditorio
  { id: 'aud-entrada', kind: 'door', at: A.at3(-21.9, A_FLOOR, 2.85), yaw: face(A, 1, 0), label: 'Entrada del Auditorio', does: 'The double doors under the Déco porch, out to the Explanada and its fountain' },
  { id: 'taquilla', kind: 'vendor', at: A.at3(-20.9, A_FLOOR, -3.5), yaw: face(A, -1, 0), label: 'Taquilla', does: "Buy a ticket for tonight's recital: a string quartet and a soprano" },
  { id: 'cafe', kind: 'vendor', at: A.at3(-21.0, A_FLOOR, 7.5), yaw: face(A, 0, 1), label: 'Café del foyer', does: 'Buy an agua fresca and a concha before the show' },
  { id: 'butaca', kind: 'seat', at: A.at3(-2.6, A_FLOOR, -3.35), yaw: face(A, 1, 0), label: 'Butaca, fila 6', does: 'Take your seat and listen to the quartet: piñatas love music' },
  { id: 'escenario', kind: 'activity', at: A.at3(7.2, A_STAGE, -3.35), yaw: face(A, -1, 0), label: 'El escenario', does: 'Step into the light and sing a duet with the soprano, then take a bow' },
  { id: 'jefa-de-foro', kind: 'npc', at: A.at3(15.8, A_STAGE, -5.9), yaw: face(A, 0, -1), label: 'Jefa de foro', does: 'Ask the stage manager for a part in the next show (and a costume from the rack)' },
  { id: 'loteria-musico', kind: 'pickup', at: A.at3(-13.2, A_BALC, -8.3), yaw: face(A, 0, 1), label: 'Carta de Lotería: El Músico', does: 'Someone left a Lotería card on the top tier of the balcony: pick it up' },
  // the school
  { id: 'escuela-entrada', kind: 'door', at: S.at3(30.9, S_FLOOR, 0), yaw: face(S, -1, 0), label: 'Entrada de la Escuela Adolfo Prieto', does: 'The doors in the fretwork portal, out to the forecourt and the fountain garden' },
  { id: 'recepcion', kind: 'npc', at: S.at3(29.3, S_FLOOR, 1.2), yaw: face(S, 0, 1), label: 'Recepción', does: "Ask what's on this season: theatre, dance, music, film, circus, photography, visual arts and printmaking" },
  { id: 'maestra-grafica', kind: 'npc', at: S.at3(-22.0, S_FLOOR, -17.4), yaw: face(S, -1, 0), label: 'Maestra de gráfica', does: 'The printmaker shows you how to cut a block for the Septentrional print fair' },
  { id: 'prensa', kind: 'activity', at: S.at3(-25.2, S_FLOOR, -14.6), yaw: face(S, 0, -1), label: 'La prensa', does: 'Ink your block and turn the star wheel: print your own Lotería card' },
  { id: 'maestra-danza', kind: 'npc', at: S.at3(-16.5, S_UP, -15.0), yaw: face(S, 0, 1), label: 'Maestra de danza', does: 'Join the class at the barre: she counts you in, cinco, seis, siete, ocho' },
  { id: 'a-bailar', kind: 'game', at: S.at3(-22.5, S_UP, -14.0), yaw: face(S, 0, 1), label: '¡A bailar!', does: "Copy the teacher's steps in time with the record, in the mirror: a rhythm game" },
  { id: 'maestro-musica', kind: 'npc', at: S.at3(3.2, S_UP, -13.9), yaw: face(S, 0, -1), label: 'Maestro de música', does: 'Pick an instrument from the room and join the ensemble' },
  { id: 'bateria', kind: 'game', at: S.at3(9.3, S_UP, -15.3), yaw: face(S, 0, -1), label: 'Ritmo en la batería', does: 'Keep the beat on the drum kit as the ensemble speeds up: a music mini-game' },
  { id: 'maestra-artes', kind: 'npc', at: S.at3(-18.6, S_UP, 17.6), yaw: face(S, -1, 0), label: 'Maestra de artes visuales', does: 'She hands you a brush and an apron, and shows you the potter at her wheel' },
  { id: 'caballete', kind: 'activity', at: S.at3(-26.8, S_UP, 15.2), yaw: face(S, 0, -1), label: 'Caballete libre', does: 'Paint a portrait of your favourite piñata; it goes on the wall to dry' },
  { id: 'pinata-patio', kind: 'pinata', at: S.at3(TARIMA[0], S_PATIO + 0.35, TARIMA[1] + 1.4), yaw: face(S, 0, -1), label: 'La piñata del patio', does: 'Take the stick, spin three times and break the star piñata: its candy calls wild piñatas', r: 2.5 },
  { id: 'mesas-patio', kind: 'seat', at: S.at3(-9, S_PATIO, -0.5), yaw: face(S, 0, 1), label: 'Mesas del patio', does: 'Sit with the students under the banners and swap Lotería cards' },
]

export default {
  name: 'Auditorio Carlos Prieto y Escuela Adolfo Prieto',
  blurb: 'A recital in the Déco auditorio (taquilla, chair rows, balcony, fans); the arts school round its courtyard: dance, music, circus, art, gráfica, a piñata',
  parts: PARTS,
  rooms: ROOMS,
  doors: DOORS,
  spawn: { at: A.at3(-21.6, A_FLOOR, 2.85), yaw: A.yawLong },
  views: {
    // at the auditorio's doors, looking into the foyer: the taquilla's queue, the hall's doors
    close: { cam: A.at3(-22.3, 1.75, 1.55), target: A.at3(-15.5, 1.5, -3.2) },
    // from the balcony across the hall to the recital on the stage
    mid: { cam: A.at3(-12.6, 6.0, -1.0), target: A.at3(10.5, 1.6, -3.6) },
    // the doll's house: both buildings from above at an angle (over every ceiling)
    far: { cam: [-30, 120, 95], target: [18, 0, -12] },
    // the plan straight down
    drone: { cam: [16, 170, -8], target: [16, 0, -8.5] },
  },
  spots,
  build,
} satisfies BuildingInterior
