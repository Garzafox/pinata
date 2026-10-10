// PROTOTYPE — Horno 3's interior, the Museo del Acero Horno³ (docs/reference/places/fundidora/horno3-interior.md), as
// plain data in the kit's kinds: the walker's colliders are made from these parts (../../walk/colliders.ts) and SPEC
// checks them (../../kit/check.ts). The building's own frame (the exterior blueprint's: the OSM centroid, ground y = 0,
// north −z, east +x, metres), and its hall frame H(x, y, z): x across the hall (ENE), z along it (SSE), the furnace at
// its origin.
//
// THE ROOMS, inside the exterior's shells (walls inset 0.3 m or more from the shells' faces):
// - acceso   the Pabellón de Acceso: the entrance box (x −55…−19, z 19…37, 8 m tall), its door on the plaza at x −33
// - acero    the Galería del Acero: the round room under the sunflower disc (centre (−47, −1)), its passage north from
//            the lobby under the green roof, its vestibule east through the hall's west wall (hall z −20)
// - historia the Galería de Historia: the long louvred hall (hall z −70…−12) and the ground ring round the hearth in
//            the octagonal house; the torpedo car on its track, the ladle under the crane, the locomotive, the stairs
// - colada   the Casa de Vaciados: the cast floor (piso de colada) at 6 m over the hall's south end and up to the
//            furnace's north face (the taphole, the runners, the show's bleachers, the café in the old control room)
// Floors are decks a hair over the stage's lawn, each room at its own height (0.10, 0.17, 0.24) so no two overlap flush.
import { type BlueprintSpec, checkBlueprint as checkKit } from '../../kit/check'
import { joinRails, joinWalkways, openRails } from '../../kit/passes'
import type { Part, V2, V3 } from '../../kit/parts'
import { H, HALL_YAW } from '../blueprint'

export { H, HALL_YAW }

export type IGroup = 'acceso' | 'acero' | 'historia' | 'colada'
export const GROUPS: Record<IGroup, string> = {
  acceso: 'the Pabellón de Acceso (lobby, taquilla, shop)',
  acero: 'the Galería del Acero (the round hands-on gallery and its passages)',
  historia: 'the Galería de Historia (the louvred hall, the hearth ring) and its stairs',
  colada: 'the Casa de Vaciados: the cast floor, the Show del Horno, the café',
}

// ── frames and helpers ────────────────────────────────────────────────────────────────────────────────────────────

/** the hall frame's plan point → world (x, z) */
export const Hxz = (x: number, z: number): V2 => {
  const p = H(x, 0, z)
  return [p[0], p[2]]
}
const Hpoly = (pts: [number, number][]): V2[] => pts.map(([x, z]) => Hxz(x, z))

/** the cast floor's top */
export const COLADA_Y = 6
/** the floors (deck tops): each room its own, so none overlap flush */
export const FLOOR = { acceso: 0.1, passage: 0.17, acero: 0.24, historia: 0.1 } as const
/** the ceilings' undersides (the stage hides each while the camera is above it) */
export const CEIL = { acceso: 7.5, acero: 3.2, hall: 18.4, octagon: 11.6, cafe: 9.0 } as const
const WALL_T = 0.2

/** the lobby: wall centrelines (the entrance box is x −55…−19, z 19…37) */
export const LOBBY = { x0: -54.5, x1: -19.5, z0: 19.5, z1: 36.5, door: -33, back: -41 } as const
/** the Galería del Acero: the disc's centre and the inner wall's radius (the rim is r 15…15.8) */
export const GALLERY = { c: [-47, -1] as V2, r: 14.6, sides: 24 } as const
/** the passage from the lobby's back door to the gallery: x across (wall centrelines) */
export const PASSAGE = { x0: -42.7, x1: -39.3 } as const
/** the hall's inner wall centrelines (hall frame): the shell is ±12.5 across, its north gable at z −70 */
export const HALL = { x: 12.1, n: -69.6, s: -12.4 } as const
/** the octagonal house's inner wall: its faces' centreline apothem (the shell's is 12.93) */
export const OCT = 12.53
const OCT_V = OCT * Math.tan(Math.PI / 8)
/** the vestibule from the gallery into the hall (hall z), and its half-width */
export const VEST = { z: -20, half: 1.7 } as const
/** where the gallery's circle meets hall x (on the vestibule's line) */
const galleryHall = (() => {
  const g = GALLERY.c
  const p0 = H(0, 0, 0)
  // the gallery's centre in the hall frame
  const dx = g[0] - p0[0]
  const dz = g[1] - p0[2]
  const c = Math.cos(HALL_YAW)
  const s = Math.sin(HALL_YAW)
  return { x: dx * c - dz * s, z: dx * s + dz * c }
})()
export const GALLERY_H = galleryHall

/** the cast floor: the hall's south end (to z −36) and a tongue to the furnace's north face; the slot east of x 7.2 is
 *  open to the ground (the torpedo car under the pour) */
export const DECK = { n: -36, east: 7.2, pour: -18 } as const
/** the torpedo track (hall x) and the car's middle (hall z) */
export const TRACK_X = 8.9
export const TORPEDO_Z = -18
/** the plant's model on its table (hall x, z) */
export const MAQUETA: [number, number] = [0.8, -45]

/** the yellow stair: a winding stair of four flights round a square well, up to the cast floor's north edge */
export const SPIRAL = { w: -8, e: -4, n: -43.35, ne: -39.35, run: 2.7, land: 1.3, width: 1.2 } as const

// ── the parts ─────────────────────────────────────────────────────────────────────────────────────────────────────

const wall = (id: string, group: IGroup, a: V2, b: V2, height: number, paint?: string): Part => ({
  kind: 'wall', id, group, role: 'grey', from: a, to: b, height, thick: WALL_T, rail: 0, ...(paint ? { paint } : {}),
})
const floor = (id: string, group: IGroup, y: number, outline: V2[]): Part => ({ kind: 'deck', id, group, role: 'concrete', y, thick: y, rails: false, outline })
const box = (id: string, group: IGroup, at: V3, size: V3, role: Part['role'] = 'steel', yaw = 0, paint?: string): Part => ({
  kind: 'box', id, group, role, at, size, yaw, ...(paint ? { paint } : {}),
})
/** a box in the hall frame: its foot's middle (x, y, z) and its size (across, up, along) */
const hbox = (id: string, group: IGroup, x: number, y: number, z: number, size: V3, role: Part['role'] = 'steel', paint?: string) => box(id, group, H(x, y, z), size, role, HALL_YAW, paint)

function acceso(): Part[] {
  const g = 'acceso' as const
  const { x0, x1, z0, z1, door, back } = LOBBY
  const h = CEIL.acceso + 0.1
  const parts: Part[] = [
    floor('acceso-floor', g, FLOOR.acceso, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]),
    // the glass front on the plaza, its door in the middle; the back wall, its door into the passage
    wall('acceso-front-w', g, [x0, z1], [door - 1.6, z1], h, 'front'),
    wall('acceso-front-e', g, [door + 1.6, z1], [x1, z1], h, 'front'),
    wall('acceso-back-w', g, [x0, z0], [PASSAGE.x0, z0], h),
    wall('acceso-back-e', g, [PASSAGE.x1, z0], [x1, z0], h),
    wall('acceso-west', g, [x0, z0], [x0, z1], h),
    wall('acceso-east', g, [x1, z0], [x1, z1], h),
    // the taquilla: its counter and the back panel the clerks stand before
    box('taquilla', g, [-44, FLOOR.acceso, 30.2], [5.4, 1.1, 0.9], 'steel', 0, 'counter'),
    box('taquilla-back', g, [-44, FLOOR.acceso, 27.6], [6.4, 2.8, 0.35], 'steel', 0, 'black'),
    // the info desk (the guide), the lockers, benches
    box('info', g, [-28, FLOOR.acceso, 28], [2.6, 1.05, 1.2], 'steel', 0, 'counter'),
    box('casilleros', g, [-53.95, FLOOR.acceso, 25], [0.7, 2.1, 7], 'steel', 0, 'lockers'),
    box('banca-1', g, [-36, FLOOR.acceso, 23.2], [3.2, 0.45, 0.7], 'steel', 0, 'wood'),
    box('banca-2', g, [-49, FLOOR.acceso, 33.5], [3.2, 0.45, 0.7], 'steel', 0, 'wood'),
    // the lobby's sculpture plinth (a turning steel star on it)
    box('estrella-base', g, [-34, FLOOR.acceso, 26.5], [2.2, 0.7, 2.2], 'concrete'),
    // the museum shop along the east wall: shelves, two tables, the till
    box('tienda-caja', g, [-23.5, FLOOR.acceso, 33.2], [3.4, 1.05, 0.9], 'steel', 0, 'counter'),
    box('tienda-mesa-1', g, [-24.5, FLOOR.acceso, 27.5], [2.4, 0.85, 1.3], 'steel', 0, 'wood'),
    box('tienda-mesa-2', g, [-24.5, FLOOR.acceso, 23.6], [2.4, 0.85, 1.3], 'steel', 0, 'wood'),
    // the furnace's model in a glass case, the museum's map on a freestanding board, planters along the glass front
    box('maqueta-horno-base', g, [-50.5, FLOOR.acceso, 22.6], [2, 0.9, 2], 'steel', 0, 'black'),
    box('maqueta-horno', g, [-50.5, FLOOR.acceso + 0.9, 22.6], [1.8, 2.0, 1.8], 'glass'),
    wall('mapa', g, [-39.6, 32.2], [-36.4, 32.2], 2.5, 'map'),
    box('maceta-1', g, [-50, FLOOR.acceso, 35.6], [2.6, 0.6, 1.0], 'steel', 0, 'black'),
    box('maceta-2', g, [-38, FLOOR.acceso, 35.6], [2.6, 0.6, 1.0], 'steel', 0, 'black'),
    box('maceta-3', g, [-28, FLOOR.acceso, 35.6], [2.6, 0.6, 1.0], 'steel', 0, 'black'),
  ]
  for (let k = 0; k < 4; k++) parts.push(box(`tienda-repisa-${k + 1}`, g, [-20.05, FLOOR.acceso, 22 + k * 3.3], [0.7, 2.2, 2.9], 'steel', 0, 'shelf'))
  // (the back door's passage: its own walls run on from the lobby's back wall)
  void back
  return parts
}

/** the gallery's circle at x (the z north of its centre's row where x crosses it; side −1 the north crossing) */
const circleZ = (x: number, side: 1 | -1) => GALLERY.c[1] + side * Math.sqrt(GALLERY.r ** 2 - (x - GALLERY.c[0]) ** 2)
/** an angle on the gallery's circle (rad, from +x toward +z), and its point */
const onCircle = (a: number, r = GALLERY.r): V2 => [GALLERY.c[0] + r * Math.cos(a), GALLERY.c[1] + r * Math.sin(a)]
const angleOf = (p: V2) => Math.atan2(p[1] - GALLERY.c[1], p[0] - GALLERY.c[0])

function acero(): Part[] {
  const g = 'acero' as const
  const parts: Part[] = []
  const n = GALLERY.sides
  const h = CEIL.acero + 0.06
  parts.push(floor('acero-floor', g, FLOOR.acero, Array.from({ length: n }, (_, k) => onCircle((k / n) * Math.PI * 2, GALLERY.r))))
  // the doorways in the ring: south to the passage (its walls' ends on the circle), east to the vestibule
  const south: [number, number] = [angleOf([PASSAGE.x1, circleZ(PASSAGE.x1, 1)]), angleOf([PASSAGE.x0, circleZ(PASSAGE.x0, 1)])]
  const vw = VEST.half + WALL_T / 2
  const vs = [-vw, vw].map((o) => Hxz(galleryHall.x + Math.sqrt(GALLERY.r ** 2 - (VEST.z + o - galleryHall.z) ** 2), VEST.z + o))
  const east = [angleOf(vs[0]!), angleOf(vs[1]!)].sort((a, b) => a - b) as [number, number]
  const gaps = [south, east]
  // the ring: chords between the polygon's corners, cut at the doorways' edges
  const norm = (a: number) => ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)
  const inGap = (a: number) => gaps.some(([a0, a1]) => norm(a - a0) < norm(a1 - a0))
  const cuts = [...gaps.flat().map(norm), ...Array.from({ length: n }, (_, k) => (k / n) * Math.PI * 2)].sort((a, b) => a - b)
  let w = 0
  cuts.forEach((a0, i) => {
    const a1 = i + 1 < cuts.length ? cuts[i + 1]! : cuts[0]! + Math.PI * 2
    if (a1 - a0 < 1e-4 || inGap((a0 + a1) / 2)) return
    parts.push(wall(`acero-wall-${++w}`, g, onCircle(a0), onCircle(a1), h, 'gallery'))
  })
  // the passage from the lobby's back door, its floor running under the gallery's
  const zs = circleZ(PASSAGE.x0, 1)
  const ze = circleZ(PASSAGE.x1, 1)
  parts.push(wall('acero-passage-w', g, [PASSAGE.x0, LOBBY.z0], [PASSAGE.x0, zs], h, 'gallery'))
  parts.push(wall('acero-passage-e', g, [PASSAGE.x1, LOBBY.z0], [PASSAGE.x1, ze], h, 'gallery'))
  parts.push(floor('acero-passage-floor', g, FLOOR.passage, [[PASSAGE.x0 + 0.1, LOBBY.z0], [PASSAGE.x1 - 0.1, LOBBY.z0], [PASSAGE.x1 - 0.1, ze - 0.6], [PASSAGE.x0 + 0.1, zs - 0.6]]))
  // the vestibule east into the hall (its floor under the gallery's and over the hall's)
  const gx = (z: number) => galleryHall.x + Math.sqrt(GALLERY.r ** 2 - (z - galleryHall.z) ** 2)
  for (const [s, k] of [[-1, 'n'], [1, 's']] as const) {
    const z = VEST.z + s * (VEST.half + WALL_T / 2)
    parts.push(wall(`acero-vestibule-${k}`, g, Hxz(gx(z), z), Hxz(-HALL.x, z), h, 'gallery'))
  }
  parts.push(floor('acero-vestibule-floor', g, FLOOR.passage, Hpoly([[gx(VEST.z - VEST.half) - 0.6, VEST.z - VEST.half], [-HALL.x + 0.5, VEST.z - VEST.half], [-HALL.x + 0.5, VEST.z + VEST.half], [gx(VEST.z + VEST.half) - 0.6, VEST.z + VEST.half]])))
  // the exhibits (each where the build styles it): the coal mine's lift cage, the open-pit mine, Reacción en Cadena's
  // gear wall, Planeta Tierra's globe plinth, the steel quiz kiosk, the lab benches, the LEGO robot table, a steel coil
  const [cx, cz] = GALLERY.c
  const y = FLOOR.acero
  parts.push(
    box('mina-jaula', g, [cx - 10.2, y, cz - 2], [3, 2.7, 3.2], 'steel', 0, 'cage'),
    box('mina-tajo', g, [cx - 6.5, y, cz + 7.5], [5.2, 0.85, 3.6], 'concrete', 0.5, 'ore'),
    box('reaccion', g, [cx + 1, y, cz - 13.2], [7, 2.8, 0.5], 'steel', 0, 'panel'),
    { kind: 'vessel', id: 'planeta-base', group: g, role: 'steel', at: [cx, y, cz], sides: 16, profile: [[1.3, 0], [1.3, 0.8], [0.6, 0.85], [0, 0.85]], paint: 'plinth' },
    box('trivia', g, [cx + 10, y, cz + 5], [1.3, 1.7, 0.8], 'accent', -1.1, 'kiosk'),
    box('ciencia-1', g, [cx + 6.5, y, cz - 9.5], [1.1, 0.95, 3.6], 'white', 0, 'bench'),
    box('ciencia-2', g, [cx + 8.6, y, cz - 9.5], [1.1, 0.95, 3.6], 'white', 0, 'bench'),
    box('lego', g, [cx - 6, y, cz - 8.5], [3.2, 0.75, 2.2], 'accent', 0.4, 'lego'),
    { kind: 'vessel', id: 'bobina', group: g, role: 'steel', at: [cx + 4.5, y + 1.1, cz + 4.5], axis: [Math.cos(0.7), 0, -Math.sin(0.7)], sides: 14, profile: [[0, 0], [1.1, 0], [1.1, 1.5], [0, 1.5]], paint: 'coil' },
    box('banca-acero', g, [cx + 2.5, y, cz + 11], [3, 0.45, 0.7], 'steel', 0.3, 'wood'),
    // the rolling mill's demo (rollers between two cheeks) and the magnet crane's table
    box('laminador', g, [cx - 11, y, cz + 3.5], [1.6, 0.95, 3], 'steel', 0, 'machine'),
    box('grua-magnetica', g, [cx + 3.5, y, cz - 6], [2.2, 0.8, 1.5], 'accent', 0.2, 'kiosk'),
  )
  return parts
}

function historia(): Part[] {
  const g = 'historia' as const
  const { x, n, s } = HALL
  const a = OCT
  const v = OCT_V
  // where the octagon's NW / NE faces meet the hall's south gable line
  const d = a * Math.SQRT2 + s
  const parts: Part[] = [
    // the floor: the hall and the octagonal house round the hearth, one slab
    floor('historia-floor', g, FLOOR.historia, Hpoly([[-x, n], [x, n], [x, s], [d, s], [a, -v], [a, v], [v, a], [-v, a], [-a, v], [-a, -v], [-d, s], [-x, s]])),
  ]
  const hall = CEIL.hall + 0.1
  const oct = CEIL.octagon + 0.1
  // the hall's walls (the west one open into the vestibule), its north gable, the gable's two pieces either side of the
  // octagon, and the octagon's seven faces round the hearth
  parts.push(
    wall('historia-west-n', g, Hxz(-x, n), Hxz(-x, VEST.z - VEST.half), hall, 'hall'),
    wall('historia-west-s', g, Hxz(-x, VEST.z + VEST.half), Hxz(-x, s), hall, 'hall'),
    wall('historia-east', g, Hxz(x, n), Hxz(x, s), hall, 'hall'),
    wall('historia-north', g, Hxz(-x, n), Hxz(x, n), hall, 'hall'),
    wall('historia-gable-w', g, Hxz(-x, s), Hxz(-d, s), hall, 'hall'),
    wall('historia-gable-e', g, Hxz(d, s), Hxz(x, s), hall, 'hall'),
  )
  const oct8: [number, number][] = [[-d, s], [-a, -v], [-a, v], [-v, a], [v, a], [a, v], [a, -v], [d, s]]
  for (let k = 0; k < oct8.length - 1; k++) parts.push(wall(`historia-octagon-${k + 1}`, g, Hxz(...oct8[k]!), Hxz(...oct8[k + 1]!), oct, 'octagon'))
  // the hearth's jacket (the furnace's foot, 15 cm proud of the shell), up into the octagon's ceiling
  parts.push({ kind: 'vessel', id: 'crisol', group: 'colada', role: 'steel', at: H(0, 0, 0), sides: 20, profile: [[7.15, 0], [7.15, 10], [7.4, CEIL.octagon + 0.1], [0, CEIL.octagon + 0.1]], bands: [2.5, 6.8], paint: 'hearth' })
  // the torpedo car on its track under the pour, on two bogies; a switcher locomotive at the track's north end
  const ty = 2.3
  parts.push(
    hbox('torpedo-bogie-1', g, TRACK_X, FLOOR.historia, TORPEDO_Z - 2.6, [2.6, 0.75, 2.4], 'steel', 'bogie'),
    hbox('torpedo-bogie-2', g, TRACK_X, FLOOR.historia, TORPEDO_Z + 2.6, [2.6, 0.75, 2.4], 'steel', 'bogie'),
    { kind: 'vessel', id: 'torpedo', group: g, role: 'rust', at: H(TRACK_X, ty, TORPEDO_Z - 4.4), axis: [Math.sin(HALL_YAW), 0, Math.cos(HALL_YAW)], sides: 16,
      profile: [[0, 0], [0.9, 0.25], [1.55, 1.6], [1.6, 4.4], [1.55, 7.2], [0.9, 8.55], [0, 8.8]], paint: 'torpedo' },
    hbox('torpedo-boca', g, TRACK_X - 0.5, ty + 1.45, TORPEDO_Z, [1.3, 0.75, 1.3], 'rust', 'torpedoMouth'),
    hbox('locomotora', g, TRACK_X, FLOOR.historia, -64, [2.6, 2.3, 7.5], 'accent', 'loco'),
    hbox('locomotora-cabina', g, TRACK_X, FLOOR.historia + 2.3, -61.6, [2.6, 1.9, 2.6], 'accent', 'locoCab'),
    // the ladle on its stand, under the overhead crane's bridge (ends in the long walls) and its trolley
    hbox('olla-base', g, -3, FLOOR.historia, -53, [3.8, 0.9, 3.8], 'concrete', 'plinth'),
    { kind: 'vessel', id: 'olla', group: g, role: 'rust', at: H(-3, FLOOR.historia + 0.9, -53), sides: 16, profile: [[1.3, 0], [1.6, 0.25], [1.95, 3.1], [2.1, 3.3], [1.9, 3.3]], bands: [1.2, 2.4], paint: 'ladle' },
    { kind: 'beam', id: 'grua-puente', group: g, role: 'accent', from: H(-x + WALL_T / 2, 13, -53), to: H(x - WALL_T / 2, 13, -53), width: 1.1, depth: 1.3, paint: 'crane' },
    hbox('grua-carro', g, -3, 13.65, -53, [2.6, 1.3, 2.4], 'accent', 'craneCab'),
    // the vitrines on their plinths, the plant's model, two photo walls, benches
    ...[-66, -62, -58].flatMap((z, k) => [
      hbox(`vitrina-base-${k + 1}`, g, -9.5, FLOOR.historia, z, [1.6, 0.9, 2.2], 'steel', 'black'),
      hbox(`vitrina-${k + 1}`, g, -9.5, FLOOR.historia + 0.9, z, [1.5, 1.2, 2.1], 'glass'),
    ]),
    hbox('maqueta', g, MAQUETA[0], FLOOR.historia, MAQUETA[1], [6.5, 0.9, 4.2], 'steel', 'wood'),
    // Fundidora's own products: train wheels on a length of track, rail sections, a stack of ingots; the film wall's
    // benches (the screen on the east wall, across the track)
    hbox('ruedas-base', g, 3.6, FLOOR.historia, -66.6, [3.4, 0.3, 4.4], 'concrete', 'plinth'),
    hbox('rieles-base', g, -4.6, FLOOR.historia, -67.4, [3.6, 0.5, 1.4], 'steel', 'black'),
    hbox('lingotes', g, 5.2, FLOOR.historia, -51.5, [2.4, 0.8, 1.6], 'steel', 'black'),
    hbox('banca-cine-1', g, 6.1, FLOOR.historia, -43.5, [0.7, 0.45, 2.6], 'steel', 'wood'),
    hbox('banca-cine-2', g, 6.1, FLOOR.historia, -39.6, [0.7, 0.45, 2.6], 'steel', 'wood'),
    wall('mampara-1', g, Hxz(-4.5, -62), Hxz(1.5, -62), 3.2, 'photos'),
    wall('mampara-2', g, Hxz(3.5, -61), Hxz(3.5, -57), 3.2, 'photos'),
    hbox('banca-historia-1', g, -6.5, FLOOR.historia, -48, [3, 0.45, 0.7], 'steel', 'wood'),
    hbox('banca-historia-2', g, 4, FLOOR.historia, -54, [0.7, 0.45, 3], 'steel', 'wood'),
    // under the cast floor: the workers' corner (the time clock, the lockers)
    hbox('checador', g, -x + 0.55, FLOOR.historia, -27.5, [0.6, 1.8, 1.1], 'accent', 'clock'),
    hbox('casilleros-obreros', g, -x + 0.45, FLOOR.historia, -32.2, [0.5, 2.1, 5], 'steel', 'lockers'),
    // round the hearth (clear of the furnace frame's four legs, at hall (±8.5, ±7)): the tuyeres' stand, a stack of
    // refractory bricks
    hbox('toberas', g, -10.5, FLOOR.historia, 2.6, [1.4, 0.9, 2.2], 'steel', 'black'),
    hbox('ladrillos', g, 10.4, FLOOR.historia, -2.4, [1.6, 0.8, 1.6], 'concrete', 'refractory'),
  )
  // the cast floor's columns
  for (const cx of [-6.5, -0.5, 5.2])
    for (const cz of [-32, -25, -18]) {
      if (cx > 0 && cz === -18) continue
      parts.push({ kind: 'beam', id: `colada-columna-${cx}-${cz}`, group: 'colada', role: 'steel', from: H(cx, FLOOR.historia, cz), to: H(cx, COLADA_Y - 0.4, cz), width: 0.5, depth: 0.5, yaw: HALL_YAW, paint: 'column' })
    }
  return parts
}

/** the stairs up to the cast floor: the yellow winding stair and the straight one along the west wall */
function stairs(): Part[] {
  const g = 'historia' as const
  const { w, e, n, ne, run, land, width } = SPIRAL
  const hl = land / 2
  const y0 = FLOOR.historia
  const parts: Part[] = []
  const landing = (k: number, cx: number, cz: number, y: number) => {
    parts.push({ kind: 'deck', id: `amarilla-landing-${k}`, group: g, role: 'accent', y, thick: 0.25, rails: true, railRole: 'accent', outline: Hpoly([[cx - hl, cz - hl], [cx + hl, cz - hl], [cx + hl, cz + hl], [cx - hl, cz + hl]]), paint: 'yellow' })
    // its post to the floor, at its outer corner
    const px = cx + (cx < (w + e) / 2 ? -hl + 0.2 : hl - 0.2)
    const pz = cz + (cz < ne ? -hl + 0.2 : hl - 0.2)
    parts.push({ kind: 'beam', id: `amarilla-poste-${k}`, group: g, role: 'accent', from: H(px, y0, pz), to: H(px, y - 0.25, pz), width: 0.22, depth: 0.22, yaw: HALL_YAW, paint: 'yellow' })
  }
  landing(1, w, n, 1.5)
  landing(2, e, n, 3.0)
  landing(3, e, ne, 4.5)
  const flight = (k: number, from: V3, to: V3) => parts.push({ kind: 'stair', id: `amarilla-${k}`, group: g, role: 'accent', from, to, width, paint: 'yellow' })
  flight(1, H(w, y0, n + hl + run), H(w, 1.5, n + hl))
  flight(2, H(w + hl, 1.5, n), H(e - hl, 3.0, n))
  flight(3, H(e, 3.0, n + hl), H(e, 4.5, ne - hl))
  flight(4, H(e, 4.5, ne + hl), H(e, COLADA_Y, DECK.n))
  // the straight flight up the west wall
  parts.push({ kind: 'stair', id: 'escalera-oeste', group: g, role: 'steel', from: H(-10.4, y0, DECK.n - 11), to: H(-10.4, COLADA_Y, DECK.n), width: 1.4 })
  return parts
}

function colada(): Part[] {
  const g = 'colada' as const
  const y = COLADA_Y
  const x = HALL.x - WALL_T / 2
  const d = OCT * Math.SQRT2 + HALL.s
  const r = 7.38
  const tongue = 3.2
  const tz = -Math.sqrt(r * r - tongue * tongue)
  // the deck, edge by edge with its railing: the north edge (the stairs come up through it), the slot's edge (open
  // where the spout pours), round the octagon's NE face, the tongue to the hearth (open against it), back up the west
  const edges: [number, number, boolean][] = [
    [-x, DECK.n, true], [DECK.east, DECK.n, true], [DECK.east, DECK.pour - 1.1, false], [DECK.east, DECK.pour + 1.1, true],
    [DECK.east, HALL.s, false], [d + 0.05, HALL.s, false], [DECK.east, HALL.s + DECK.east - d - 0.05, true], [DECK.east, -8.9, true], [tongue, -8.9, true],
    [tongue, tz, false], [1.6, -Math.sqrt(r * r - 2.56), false], [0, -r, false], [-1.6, -Math.sqrt(r * r - 2.56), false], [-tongue, tz, true],
    [-tongue, -8.9, true], [-DECK.east, -8.9, true], [-DECK.east, HALL.s + DECK.east - d - 0.05, false], [-d - 0.05, HALL.s, false], [-x, HALL.s, false],
  ]
  const parts: Part[] = [
    { kind: 'deck', id: 'colada-piso', group: g, role: 'steel', y, thick: 0.4, rails: edges.map((q) => q[2]), railRole: 'accent', outline: Hpoly(edges.map(([a, b]) => [a, b])), paint: 'castFloor' },
    // the taphole's block on the hearth, the mud gun and the drill either side, the main runner north and the
    // runner east to the tilting spout over the torpedo car
    hbox('piquera', g, 0, y, -7.85, [2.4, 1.5, 0.9], 'rust', 'refractory'),
    hbox('canon-barro', g, -4.6, y, -10.3, [2.2, 1.4, 1.8], 'rust', 'machine'),
    hbox('perforadora', g, 4.6, y, -10.3, [2.2, 1.4, 1.8], 'rust', 'machine'),
    hbox('canal', g, 0, y, (-8.3 + DECK.pour - 0.65) / 2, [1.3, 0.5, -8.3 - (DECK.pour - 0.65)], 'concrete', 'refractory'),
    hbox('canal-este', g, (0.65 + TRACK_X - 0.5) / 2, y, DECK.pour, [TRACK_X - 0.5 - 0.65, 0.5, 1.3], 'concrete', 'refractory'),
    // the show's bleachers, facing the taphole
    ...[1, 2, 3, 4].map((k) => hbox(`gradas-${k}`, g, 1.2, y, -22.4 - 0.9 * (k - 1), [11, 0.4 * k, 0.9], 'steel', 'bleacher')),
    // the café in the old control room: a glazed room on the deck, its door east
    { kind: 'hall', id: 'cafe-control', group: g, role: 'glass', at: Hxz(-8.75, -18.4), base: y, yaw: HALL_YAW, length: 9.6, width: 5.6, eaves: CEIL.cafe - y, ridge: CEIL.cafe - y + 0.3, doors: [{ side: '+x', width: 1.8, height: 2.4, offset: 1.5 }] },
    hbox('cafe-barra', g, -10.5, y, -20.5, [1, 1.05, 3.6], 'steel', 'counter'),
  ]
  return parts
}

export const PARTS: Part[] = joinRails(openRails(joinWalkways([...acceso(), ...acero(), ...historia(), ...stairs(), ...colada()])))

// ── the check ─────────────────────────────────────────────────────────────────────────────────────────────────────

const CROSSINGS: BlueprintSpec['crossings'] = []

export const SPEC: BlueprintSpec = {
  groups: GROUPS,
  required: ['acceso-floor', 'taquilla', 'acero-floor', 'historia-floor', 'colada-piso', 'crisol', 'torpedo', 'amarilla-4', 'cafe-control'],
  site: { x: [-80, 80], z: [-80, 80] },
  crossings: CROSSINGS,
  coplanar: true,
}

/** the interior's blueprint problems (an empty list, or it isn't shown) */
export const checkInterior = (parts: Part[] = PARTS) => checkKit(parts, SPEC)
