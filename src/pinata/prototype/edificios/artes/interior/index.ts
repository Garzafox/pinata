// PROTOTYPE — the Centro de las Artes's interiors (the contract: ../../interior/types.ts; the stage:
// /prototype/edificios?b=artes&inside=1). Both naves, inside, fitted to their real shells (docs/reference/places/
// fundidora/artes-interior.md): CdA I, the Cineteca y Fototeca Nuevo León (the lobby with its taquilla and dulcería,
// the Fototeca's galleries and its planta alta with the projection booth, Sala 1's stadium and Salas 2 and 3), entered
// by its west gable's glass doors; and CdA II, the galleries, the Teatro and the Taller of CONARTE, by its south doors. The parts
// (./blueprint.ts) are the walker's colliders; ./build.ts draws and furnishes them.
import type { V3 } from '../../kit/parts'
import type { BuildingInterior, InteriorBox, Spot } from '../../interior/types'
import { AXIS, HEIGHT, N, YAW_BOX, facing } from '../info'
import { BOOTH, DOOR1, DOOR2, SHELL, FLOOR, KINETIC, MID1, MODEL, PA, PARTS, ROWS, SALA_DOORS, STAIR_PA, TEATRO } from './blueprint'
import { build } from './build'

/** a spot at a frame point (u, v) on a floor, facing a frame direction */
const spot = (id: string, kind: Spot['kind'], u: number, v: number, label: string, does: string, o: { y?: number; face?: [number, number]; r?: number } = {}): Spot => ({
  id, kind, at: N(u, o.y ?? FLOOR, v), label, does, ...(o.face ? { yaw: facing(...o.face) } : {}), ...(o.r ? { r: o.r } : {}),
})

const door2 = (DOOR2.u0 + DOOR2.u1) / 2
const row6 = ROWS[6]!

const SPOTS: Spot[] = [
  // CdA I · the lobby
  spot('entrada-cineteca', 'door', -83.4, MID1, 'Entrada · Cineteca y Fototeca', "Step out through the glass doors to the west plaza", { face: [-1, 0], r: 1.5 }),
  spot('taquilla', 'vendor', -76.75, -4.3, 'Taquilla', "Buy a ticket for tonight's film in Sala 1 (keep the stub: stubs trade for Lotería cards)", { face: [0, -1] }),
  spot('dulceria', 'vendor', -74.5, 5.5, 'Dulcería', 'Buy palomitas, a cajeta oblea or a bag of piñata candy to take into the film', { face: [0, 1] }),
  spot('libreria', 'npc', -81.3, -13.0, 'Librería de la Cineteca', "Browse the film books; the bookseller knows where today's wild piñata was seen", { face: [-1, 0] }),
  spot('pinata-estrella', 'pinata', -70.4, MID1 - 0.6, 'Piñata de siete picos', 'Swing at the star piñata hung over the lobby and catch the candy before the kids do', { r: 1.8 }),
  // CdA I · the Fototeca
  spot('guia-fototeca', 'npc', -50.5, -11.6, 'Guía de la Fototeca', "Hear the stories behind Fundidora's photographs, and find the piñata hidden in one of them", { face: [0, -1] }),
  spot('fotomaton', 'game', -43.5, -17.7, 'Fotomatón', 'Pose with your piñatas in the booth: four flashes, four frames, one strip for your album', { face: [0, -1] }),
  spot('loteria-perdida', 'pickup', -54.0, -7.5, 'Carta de Lotería: La Piñata', 'A lost Lotería card lies on the gallery bench: pick it up for your deck', { r: 1.6 }),
  spot('escalera-planta-alta', 'door', STAIR_PA.u, STAIR_PA.v0 - 1.0, 'Escalera a la planta alta', "Climb to the Fototeca's upper gallery and the projection booth", { face: [0, 1], r: 1.6 }),
  spot('concurso', 'npc', -54.0, 9.6, 'Concurso de Fotografía', "Vote for your favourite print in the state's photo contest", { y: PA.y, face: [0, 1] }),
  spot('cabina', 'activity', BOOTH.u0 + 0.9, 7.6, 'Cabina de proyección', 'Thread the 35 mm reel and start the film in Sala 1', { y: PA.y, face: [1, 0], r: 1.8 }),
  // CdA I · the cinemas
  spot('acomodador', 'npc', (SALA_DOORS.s1[0] + SALA_DOORS.s1[1]) / 2, 12.9, 'Acomodador', "Show your ticket at Sala 1's door; the usher lights your way to a seat", { face: [0, -1] }),
  spot('butaca', 'seat', row6.front - 0.3, 10.3, 'Butaca, Sala 1', 'Take a seat in the stalls and watch the film', { y: row6.y, face: [1, 0] }),
  spot('sala2', 'seat', (SALA_DOORS.s2[0] + SALA_DOORS.s2[1]) / 2 - 2.5, -11.3, 'Sala 2 · ciclo de cortos', 'Slip into Sala 2 for the short-film cycle (the fox is on tonight)', { face: [1, 0] }),
  // CdA II
  spot('entrada-nave2', 'door', door2, DOOR2.v + 1.3, 'Entrada · Centro de las Artes II', 'Step out to the court between the naves', { face: [0, -1], r: 1.6 }),
  spot('informes', 'npc', door2, -11.7, 'Informes', "Ask about the shows, the Taller's classes and what's on at the Teatro", { face: [0, 1] }),
  spot('banca-galeria', 'seat', 23.75, -2.2, 'Banca de la Galería 1', 'Sit before the paintings of the Sierra Madre and the Cerro de la Silla', { face: [0, 1] }),
  spot('cinetica', 'activity', KINETIC[0], KINETIC[1] - 1.9, 'Escultura cinética', 'Give the mobile a push and watch its colours turn', { face: [0, 1] }),
  spot('taller-dibujo', 'game', MODEL[0] - 4.9, MODEL[1] - 0.2, 'Taller de dibujo', 'Draw the turning burro at an easel before it comes round again', { face: [1, 0] }),
  spot('teatro-escenario', 'activity', TEATRO.stage - 2.6, 11.0, 'Escenario del Teatro', 'Step into the spotlight and dance with your piñatas at the rehearsal', { y: FLOOR + TEATRO.stageH, face: [1, 0], r: 2.2 }),
]

/** a box on the plan rectangle u0…u1 × v0…v1 (the frame), from y0 to y1: a kit box's yaw and size ([across v, up,
 *  along u]), as ../blueprint.ts lays its blocks */
const zone = (u0: number, v0: number, u1: number, v1: number, y0: number, y1: number): InteriorBox => ({ at: N((u0 + u1) / 2, y0, (v0 + v1) / 2), yaw: YAW_BOX, size: [v1 - v0, y1 - y0, u1 - u0] })

/** in the park: each nave's rooms, one box from the floor to 12 m over its ridge, 0.3 inside the exterior's walls (its
 *  walls stay walls; the SE annex's corner, over CdA II's south aisle, is in the nave) */
const ROOMS: InteriorBox[] = (['cda1', 'cda2'] as const).map((k) => {
  const [u0, v0, u1, v1] = SHELL[k]
  return zone(u0 + 0.3, v0 + 0.3, u1 - 0.3, v1 - 0.3, 0, HEIGHT + 12)
})
/** the ways in: the Cineteca's glass doors in CdA I's west gable (u04), and CdA II's under "CENTRO DE LAS ARTES" on its
 *  south side (w04). Each stands just over the paving (10 cm: the plazas' slabs, flush with the floors inside, stay
 *  whole) and runs from outside the exterior's glass through its wall to inside the inner skin, as wide and tall as the
 *  inner skin's doorway */
const DOORS: InteriorBox[] = [
  zone(SHELL.cda1[0] - 0.45, DOOR1.v0, SHELL.cda1[0] + 0.65, DOOR1.v1, 0.105, 3.7),
  zone(DOOR2.u0, SHELL.cda2[1] - 0.45, DOOR2.u1, SHELL.cda2[1] + 0.65, 0.105, 3.6),
]

/** views: 1 at the Cineteca's doors, 2 across the lobby to the Fototeca and the planta alta, 3 a doll's house of both
 *  naves from the south-west, 4 the plan */
const v = (u: number, y: number, w: number): V3 => N(u, y, w)

const interior: BuildingInterior = {
  name: 'Cineteca, Fototeca y galerías',
  blurb: "Inside both naves: the Cineteca's lobby, three cinemas and the projection booth, the Fototeca's two floors; Nave II's galleries, Teatro and Taller",
  parts: PARTS,
  // (the gardener walks along (cos yaw, −sin yaw) in x, z: into the lobby, along +u, is −AXIS)
  spawn: { at: N(-82.6, FLOOR, MID1), yaw: -AXIS },
  views: {
    close: { cam: v(-82.6, 1.7, MID1), target: v(-70, 2.4, MID1) },
    mid: { cam: v(-80.5, 7.2, -17.5), target: v(-55, 3.0, 5) },
    far: { cam: v(-118, 95, -105), target: v(-8, 0, 0) },
    // (centred a little west, on CdA I's cinemas: the stage's panel covers the left of the frame)
    drone: { cam: [N(-20, 0, 0)[0], 300, N(-20, 0, 0)[2] + 1], target: N(-20, 0, 0) },
  },
  rooms: ROOMS,
  doors: DOORS,
  spots: SPOTS,
  build,
}
export default interior
