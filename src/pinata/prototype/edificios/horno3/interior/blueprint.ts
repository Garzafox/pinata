// PROTOTYPE — Horno 3's interior, the Museo del Acero Horno³ (docs/reference/places/fundidora/horno3-interior.md), as
// plain data in the kit's kinds: the walker's colliders are made from these parts (../../walk/colliders.ts) and SPEC
// checks them (../../kit/check.ts). The building's own frame (the exterior blueprint's: the OSM centroid, ground y = 0,
// north −z, east +x, metres), its hall frame H(x, y, z) (x across the hall, ENE; z along it, SSE; the furnace at the
// origin) and its stove-row frame R(a, y, b) (a along the stoves, east; b across them, south).
//
// THE ROOMS, at their real sizes, inside the exterior's shells (walls inset 0.3 m or more) or below ground under them:
// - acceso   the Pabellón de Acceso: the entrance box (36 × 18 m, 8 m tall), its door on the plaza at x −33; the
//            taquilla, the shop, the guide; a grand stair down through the floor to the science museum's lower level
// - acero    the Galería del Acero, the science museum: the round steel building under the ~700 m² folded sedum roof
//            (the disc), on two levels (Atelier Ten: "above and below grade pavilions"): level 0 a ring round an atrium,
//            level −1 (5.5 m down) the whole disc; the yellow helical stair hangs in the atrium (Grimshaw's centrepiece,
//            suspended on cables); 99 hands-on exhibits in the real one. Reached by a passage at grade from the lobby and
//            by the grand stair and a passage below grade
// - historia the Galería de Historia in the louvred cast hall (58 × 24 m, 18 m tall): the torpedo car, the locomotive,
//            the ladle under the crane, a mezzanine along the west wall at 6 m with its own stair; the ring round the
//            hearth in the octagonal house
// - colada   the Casa de Vaciados: the cast floor at 6 m (the Show del Horno: the taphole, the runners, the pour,
//            the bleachers, the café in the old control room) and, up through the furnace's structure, the tuyere
//            platform at 11 m round the hearth
// - lingote  El Lingote, the restaurant on the museum's top floor: its entrance and stair in the office block, the
//            kitchen on the block's upper floor, a bridge into the glazed dining room on the stoves' terrace (5 m up,
//            under the flat canopy) and its open terrace, looking at the stoves and the Cerro de la Silla
// Floors are decks a hair over the stage's lawn, each room at its own height (0.10, 0.17, 0.24) so none overlap flush;
// below ground (the ground's holes: GROUND_HOLES) level −1 is at −5.5 and its passage at −5.43.
import { type BlueprintSpec, checkBlueprint as checkKit } from '../../kit/check'
import { joinRails, joinWalkways, openRails } from '../../kit/passes'
import type { Part, V2, V3 } from '../../kit/parts'
import { H, HALL_YAW, R, ROW_YAW } from '../blueprint'

export { H, HALL_YAW, R, ROW_YAW }

export type IGroup = 'acceso' | 'acero' | 'historia' | 'colada' | 'lingote'
export const GROUPS: Record<IGroup, string> = {
  acceso: 'the Pabellón de Acceso (lobby, taquilla, shop, the grand stair down)',
  acero: 'the Galería del Acero, the science museum on two levels, its helical stair and passages',
  historia: 'the Galería de Historia in the louvred hall, its mezzanine and stairs, the hearth ring',
  colada: 'the Casa de Vaciados: the cast floor, the Show del Horno, the café, the tuyere platform',
  lingote: 'El Lingote: the restaurant, its stair and kitchen in the office block, the dining room and terrace',
}

// ── frames and helpers ────────────────────────────────────────────────────────────────────────────────────────────

/** the hall frame's plan point → world (x, z) */
export const Hxz = (x: number, z: number): V2 => {
  const p = H(x, 0, z)
  return [p[0], p[2]]
}
const Hpoly = (pts: [number, number][]): V2[] => pts.map(([x, z]) => Hxz(x, z))
/** the stove-row frame's plan point → world (x, z) */
export const Rxz = (a: number, b: number): V2 => {
  const p = R(a, 0, b)
  return [p[0], p[2]]
}
const Rpoly = (pts: [number, number][]): V2[] => pts.map(([a, b]) => Rxz(a, b))

/** the cast floor's top */
export const COLADA_Y = 6
/** the floors (deck tops): each room its own, so none overlap flush */
export const FLOOR = { acceso: 0.1, passage: 0.17, acero: 0.24, historia: 0.1, low: -5.5, lowPassage: -5.43, lingote: 5.12 } as const
/** the ceilings' undersides (the stage hides each while the camera is above it) */
export const CEIL = { acceso: 7.5, acero: 3.2, hall: 18.4, octagon: 11.6, cafe: 9.0, lingote: 10.2, low: -2.0 } as const
const WALL_T = 0.2
/** level 0's slab: its underside 4 cm under the ground, where the ring wall's two courses meet */
const SPLIT_T = 0.28

/** the lobby: wall centrelines (the entrance box is x −55…−19, z 19…37) */
export const LOBBY = { x0: -54.5, x1: -19.5, z0: 19.5, z1: 36.5, door: -33 } as const
/** the grand stair's well through the lobby's floor (x across, from z0 at the back wall to z1 where it starts down) */
export const WELL = { x0: -40.2, x1: -37.2, z0: 19.5, z1: 29.0, mid: -38.7 } as const
/** the Galería del Acero: the disc's centre and its ring wall's radius (the rim is r 15…15.8), the polygon's sides */
export const GALLERY = { c: [-47, -1] as V2, r: 14.6, sides: 24 } as const
/** the passage at grade from the lobby's back door to the gallery's level 0: x across (wall centrelines) */
export const PASSAGE = { x0: -46.4, x1: -43.0 } as const
/** the yellow helix in the gallery's atrium: its flights' octagon (vertex radius), landing half-depth, width */
export const HELIX = { rv: 5.0, a: 0.6, w: 1.4, sides: 8 } as const
/** the atrium: the hole in level 0, an octagon (vertex radius) a hand outside the helix */
export const ATRIUM = (HELIX.rv * Math.cos(Math.PI / 8) + HELIX.w / 2 + 0.15) / Math.cos(Math.PI / 8)
/** the hall's inner wall centrelines (hall frame): the shell is ±12.5 across, its north gable at z −70 */
export const HALL = { x: 12.1, n: -69.6, s: -12.4 } as const
/** the octagonal house's inner wall: its faces' centreline apothem (the shell's is 12.93) */
export const OCT = 12.53
const OCT_V = OCT * Math.tan(Math.PI / 8)
/** the vestibule from the gallery into the hall (hall z), and its half-width */
export const VEST = { z: -20, half: 1.7 } as const
/** the gallery's centre in the hall frame */
export const GALLERY_H = (() => {
  const g = GALLERY.c
  const p0 = H(0, 0, 0)
  const dx = g[0] - p0[0]
  const dz = g[1] - p0[2]
  const c = Math.cos(HALL_YAW)
  const s = Math.sin(HALL_YAW)
  return { x: dx * c - dz * s, z: dx * s + dz * c }
})()

/** the cast floor: the hall's south end (to z −36) and a tongue to the furnace's north face; the slot east of x 7.2 is
 *  open to the ground (the torpedo car under the pour) */
export const DECK = { n: -36, east: 7.2, pour: -18 } as const
/** the torpedo track (hall x) and the car's middle (hall z) */
export const TRACK_X = 8.9
export const TORPEDO_Z = -18
/** the plant's model on its table (hall x, z) */
export const MAQUETA: [number, number] = [0.8, -45]
/** the history mezzanine along the hall's west wall (hall x from the wall to its edge) */
export const MEZZ = { x1: -8.6, y: 6 } as const
/** the cast floor's winding stair (hall frame): its square well's west and east flights, landings' rows */
export const SPIRAL = { w: -8, e: -4, n: -43.35, ne: -39.35, run: 2.7, land: 1.3, width: 1.2 } as const
/** the tuyere platform round the hearth's north face (hall frame, its top) */
export const TOBERAS_Y = 11
/** El Lingote: the office block's inner wall centrelines (the block is x −6…6, z 19…30, 16 m tall), and the glazed
 *  dining room in the stove-row frame (the terrace room is a −2.2…23.8, b 9.4…18.7, 5 → 10.5 m) */
export const OFFICE = { x0: -5.6, x1: 5.6, z0: 19.4, z1: 29.6, door: [0.2, 2.2] as [number, number] } as const
export const SALON = { a0: -1.9, a1: 23.5, b0: 9.7, b1: 18.4, glass: 13.45 } as const

// ── the part makers ───────────────────────────────────────────────────────────────────────────────────────────────

const wall = (id: string, group: IGroup, a: V2, b: V2, height: number, paint?: string): Part => ({
  kind: 'wall', id, group, role: 'grey', from: a, to: b, height, thick: WALL_T, rail: 0, ...(paint ? { paint } : {}),
})
const floor = (id: string, group: IGroup, y: number, outline: V2[], thick = Math.max(0.05, y), paint?: string): Part => ({ kind: 'deck', id, group, role: 'concrete', y, thick, rails: false, outline, ...(paint ? { paint } : {}) })
const box = (id: string, group: IGroup, at: V3, size: V3, role: Part['role'] = 'steel', yaw = 0, paint?: string): Part => ({
  kind: 'box', id, group, role, at, size, yaw, ...(paint ? { paint } : {}),
})
/** a box in the hall frame: its foot's middle (x, y, z) and its size (across, up, along) */
const hbox = (id: string, group: IGroup, x: number, y: number, z: number, size: V3, role: Part['role'] = 'steel', paint?: string) => box(id, group, H(x, y, z), size, role, HALL_YAW, paint)
/** a box in the stove-row frame */
const rbox = (id: string, group: IGroup, a: number, y: number, b: number, size: V3, role: Part['role'] = 'steel', paint?: string) => box(id, group, R(a, y, b), size, role, ROW_YAW, paint)
/** a wall slab from p to q (plan), from y0 to y1, as a block (below ground, or a wall with an opening above its foot) */
const slab = (id: string, group: IGroup, p: V2, q: V2, y0: number, y1: number, paint?: string, thick = WALL_T): Part => {
  const len = Math.hypot(q[0] - p[0], q[1] - p[1])
  return box(id, group, [(p[0] + q[0]) / 2, y0, (p[1] + q[1]) / 2], [len, y1 - y0, thick], 'grey', Math.atan2(-(q[1] - p[1]), q[0] - p[0]), paint)
}
const deck = (id: string, group: IGroup, y: number, outline: V2[], rails: boolean | boolean[], role: Part['role'] = 'steel', paint?: string, thick = 0.3): Part => ({
  kind: 'deck', id, group, role, y, thick, rails, railRole: 'accent', outline, ...(paint ? { paint } : {}),
})
const flight = (id: string, group: IGroup, from: V3, to: V3, width: number, paint?: string): Part => ({ kind: 'stair', id, group, role: 'steel', from, to, width, ...(paint ? { paint } : {}) })
const post = (id: string, group: IGroup, foot: V3, top: number, paint = 'column', w = 0.3): Part => ({ kind: 'beam', id, group, role: 'steel', from: foot, to: [foot[0], top, foot[2]], width: w, depth: w, paint })

// ── the Pabellón de Acceso ────────────────────────────────────────────────────────────────────────────────────────

function acceso(): Part[] {
  const g = 'acceso' as const
  const { x0, x1, z0, z1, door } = LOBBY
  const y = FLOOR.acceso
  const h = CEIL.acceso + 0.1
  // the floor, open over the grand stair's well (railed round it, open where the stair starts down)
  const outline: V2[] = [[x0, z0], [PASSAGE.x0, z0], [WELL.x0, z0], [WELL.x0, WELL.z1], [WELL.x1, WELL.z1], [WELL.x1, z0], [x1, z0], [x1, z1], [x0, z1]]
  const rails = [false, false, true, true, true, false, false, false, false]
  const parts: Part[] = [
    { ...floor('acceso-floor', g, y, outline, 0.1), rails, railRole: 'accent' } as Part,
    // the glass front on the plaza, its door in the middle; the back wall, its door into the passage at grade
    // the threshold under the glass front's door, out to the plaza's paving (2 cm short of it: they'd lie flush)
    floor('acceso-umbral', g, y, [[door - 1.6, z1], [door + 1.6, z1], [door + 1.6, 36.98], [door - 1.6, 36.98]], 0.1),
    wall('acceso-front-w', g, [x0, z1], [door - 1.6, z1], h, 'front'),
    wall('acceso-front-e', g, [door + 1.6, z1], [x1, z1], h, 'front'),
    wall('acceso-back-w', g, [x0, z0], [PASSAGE.x0, z0], h),
    wall('acceso-back-e', g, [PASSAGE.x1, z0], [x1, z0], h),
    wall('acceso-west', g, [x0, z0], [x0, z1], h),
    wall('acceso-east', g, [x1, z0], [x1, z1], h),
    // the taquilla: its counter and the back panel the clerks stand before
    box('taquilla', g, [-49, y, 30.2], [5.4, 1.1, 0.9], 'steel', 0, 'counter'),
    box('taquilla-back', g, [-49, y, 27.6], [6.4, 2.8, 0.35], 'steel', 0, 'black'),
    // the info desk (the guide), the lockers, benches
    box('info', g, [-30, y, 31.8], [2.6, 1.05, 1.2], 'steel', 0, 'counter'),
    box('casilleros', g, [-53.95, y, 24.5], [0.7, 2.1, 6], 'steel', 0, 'lockers'),
    box('banca-1', g, [-33.5, y, 22.0], [3.2, 0.45, 0.7], 'steel', 0, 'wood'),
    box('banca-2', g, [-51, y, 33.8], [3.2, 0.45, 0.7], 'steel', 0, 'wood'),
    // the lobby's sculpture plinth (a steel star on it)
    box('estrella-base', g, [-31, y, 26], [2.2, 0.7, 2.2], 'concrete'),
    // the museum shop along the east wall: shelves, two tables, the till
    box('tienda-caja', g, [-23.5, y, 33.2], [3.4, 1.05, 0.9], 'steel', 0, 'counter'),
    box('tienda-mesa-1', g, [-24.5, y, 27.5], [2.4, 0.85, 1.3], 'steel', 0, 'wood'),
    box('tienda-mesa-2', g, [-24.5, y, 23.6], [2.4, 0.85, 1.3], 'steel', 0, 'wood'),
    // the furnace's model in a glass case, the museum's map on a freestanding board, planters along the glass front
    box('maqueta-horno-base', g, [-50.5, y, 22.6], [2, 0.9, 2], 'steel', 0, 'black'),
    box('maqueta-horno', g, [-50.5, y + 0.9, 22.6], [1.8, 2.0, 1.8], 'glass'),
    wall('mapa', g, [-45.6, 33.4], [-42.4, 33.4], 2.5, 'map'),
    box('maceta-1', g, [-50, y, 35.6], [2.6, 0.6, 1.0], 'steel', 0, 'black'),
    box('maceta-2', g, [-38, y, 35.6], [2.6, 0.6, 1.0], 'steel', 0, 'black'),
    box('maceta-3', g, [-28, y, 35.6], [2.6, 0.6, 1.0], 'steel', 0, 'black'),
  ]
  for (let k = 0; k < 4; k++) parts.push(box(`tienda-repisa-${k + 1}`, g, [-20.05, y, 22 + k * 3.3], [0.7, 2.2, 2.9], 'steel', 0, 'shelf'))
  // the grand stair down to the science museum's lower level: two flights and a landing in its well, walled below
  // grade (the walls' tops under the lobby's floor), on under the back wall into the passage below grade
  const m = WELL.mid
  const sw = 2.4
  parts.push(
    flight('gran-escalera-1', g, [m, -2.7, 24.0], [m, y, WELL.z1], sw, 'black'),
    deck('gran-escalera-landing', g, -2.7, [[WELL.x0, 24.0], [WELL.x1, 24.0], [WELL.x1, 22.4], [WELL.x0, 22.4]], false, 'steel', 'black', 0.3),
    flight('gran-escalera-2', g, [m, FLOOR.lowPassage, 17.4], [m, -2.7, 22.4], sw, 'black'),
    slab('pozo-oeste', g, [WELL.x0 - 0.1, WELL.z0], [WELL.x0 - 0.1, WELL.z1 + 0.2], -5.8, 0, 'below'),
    slab('pozo-este', g, [WELL.x1 + 0.1, WELL.z0], [WELL.x1 + 0.1, WELL.z1 + 0.2], -5.8, 0, 'below'),
    slab('pozo-sur', g, [WELL.x0 - 0.2, WELL.z1 + 0.1], [WELL.x1 + 0.2, WELL.z1 + 0.1], -5.8, 0, 'below'),
  )
  return parts
}

// ── the Galería del Acero ─────────────────────────────────────────────────────────────────────────────────────────

/** the gallery's circle at x (z south of its centre) */
const circleZ = (x: number) => GALLERY.c[1] + Math.sqrt(GALLERY.r ** 2 - (x - GALLERY.c[0]) ** 2)
/** an angle on the gallery's circle (rad, from +x toward +z), and its point */
export const onCircle = (a: number, r: number = GALLERY.r): V2 => [GALLERY.c[0] + r * Math.cos(a), GALLERY.c[1] + r * Math.sin(a)]
const angleOf = (p: V2) => Math.atan2(p[1] - GALLERY.c[1], p[0] - GALLERY.c[0])
const TAU = Math.PI * 2
const norm = (a: number) => ((a % TAU) + TAU) % TAU

/** the helix's geometry: its octagon's corners, each side's direction and outward normal, the flights' ends */
export function helix() {
  const [cx, cz] = GALLERY.c
  const { rv, a, w, sides } = HELIX
  const V = (k: number): V2 => [cx + rv * Math.cos((k / sides) * TAU), cz + rv * Math.sin((k / sides) * TAU)]
  const dir = (k: number): V2 => {
    const p = V(k)
    const q = V(k + 1)
    const l = Math.hypot(q[0] - p[0], q[1] - p[1])
    return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]
  }
  /** the outward normal of side k */
  const out = (k: number): V2 => {
    const am = ((k + 0.5) / sides) * TAU
    return [Math.cos(am), Math.sin(am)]
  }
  const at = (p: V2, d: V2, s: number, n: V2, t: number): V2 => [p[0] + d[0] * s + n[0] * t, p[1] + d[1] * s + n[1] * t]
  const rise = FLOOR.acero - FLOOR.low
  const h = (k: number) => FLOOR.low + (rise * k) / sides
  /** the end of flight k−1 arriving at corner k (A) and the start of flight k leaving it (B): their middles and edges */
  const A = (k: number) => ({ mid: at(V(k), dir(k - 1), -a, out(k - 1), 0), inner: at(V(k), dir(k - 1), -a, out(k - 1), -w / 2), outer: at(V(k), dir(k - 1), -a, out(k - 1), w / 2) })
  const B = (k: number) => ({ mid: at(V(k), dir(k), a, out(k), 0), inner: at(V(k), dir(k), a, out(k), -w / 2), outer: at(V(k), dir(k), a, out(k), w / 2) })
  return { V, dir, out, h, A, B }
}

function acero(): Part[] {
  const g = 'acero' as const
  const parts: Part[] = []
  const n = GALLERY.sides
  const [cx, cz] = GALLERY.c
  const top = CEIL.acero + 0.06
  const ring = (k: number): V2 => onCircle((k / n) * TAU)
  // level −1: the whole disc
  parts.push({ ...floor('acero-nivel-1', g, FLOOR.low, Array.from({ length: n }, (_, k) => ring(k)), 0.3), paint: 'galleryLow' } as Part)
  // level 0: a ring round the atrium, in two halves (a deck has no holes); the helix's top flight arrives on a tongue
  // at the atrium's corner 0 (its edge square to the flight); the atrium's edge railed but there
  const hx = helix()
  const at8 = hx.A(HELIX.sides)
  const H8 = (k: number): V2 => onCircle((k / HELIX.sides) * TAU, ATRIUM)
  const sideDir = (p: V2, q: V2): V2 => {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1])
    return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]
  }
  const n7 = hx.out(HELIX.sides - 1)
  const q7: V2 = [at8.outer[0] + n7[0] * 0.15, at8.outer[1] + n7[1] * 0.15]
  const d0 = sideDir(H8(0), H8(1))
  const q0: V2 = [H8(0)[0] + d0[0] * 1.7, H8(0)[1] + d0[1] * 1.7]
  // half A: θ from −90° to 90° (outer, counting up), then the atrium back from 90° to −90° (through the tongue)
  const outerA = Array.from({ length: 13 }, (_, i) => ring(-6 + i))
  const innerA: [V2, boolean][] = [[H8(2), true], [H8(1), true], [q0, true], [at8.inner, false], [at8.outer, true], [q7, true], [H8(7), true], [H8(6), false]]
  const outlineA: V2[] = [...outerA, ...innerA.map((q) => q[0])]
  const rA: boolean[] = [...outerA.slice(0, -1).map(() => false), false, ...innerA.map((q) => q[1])]
  // edges: outer arcs (walls), the split at 90° (outer[12] → H8(2)), the atrium's edges, the split at −90° (H8(6) → outer[0])
  rA[innerA.length + outerA.length - 1] = false
  parts.push(deck('acero-nivel-0-este', g, FLOOR.acero, outlineA, rA, 'concrete', 'galleryFloor', SPLIT_T))
  const outerB = Array.from({ length: 13 }, (_, i) => ring(6 + i))
  const innerB: V2[] = [H8(6), H8(5), H8(4), H8(3), H8(2)]
  const rB: boolean[] = [...outerB.slice(0, -1).map(() => false), false, true, true, true, true, false]
  parts.push(deck('acero-nivel-0-oeste', g, FLOOR.acero, [...outerB, ...innerB], rB, 'concrete', 'galleryFloor', SPLIT_T))
  // the helix: eight flights round the atrium, seven landings at its corners (each a quadrilateral: the arriving
  // flight's end, the leaving flight's start); hung from the roof on cables (the build draws them), so no posts
  for (let k = 0; k < HELIX.sides; k++) {
    const from = hx.B(k).mid
    const to = hx.A(k + 1).mid
    parts.push(flight(`helice-${k + 1}`, g, [from[0], hx.h(k), from[1]], [to[0], hx.h(k + 1), to[1]], HELIX.w, 'yellow'))
    if (k === 0) continue
    const A = hx.A(k)
    const B = hx.B(k)
    parts.push(deck(`helice-landing-${k}`, g, hx.h(k), [A.inner, A.outer, B.outer, B.inner], [false, true, false, true], 'accent', 'yellow', 0.25))
  }
  // the ring wall, in two courses: below grade (level −1, its doorway to the passage below) and above (level 0, its
  // doorways to the passage at grade and the vestibule into the hall); lintels over the doorways
  const vw = VEST.half + WALL_T / 2
  const vs = [-vw, vw].map((o) => Hxz(GALLERY_H.x + Math.sqrt(GALLERY.r ** 2 - (VEST.z + o - GALLERY_H.z) ** 2), VEST.z + o))
  const gapsUp: [number, number][] = [
    [angleOf([PASSAGE.x1, circleZ(PASSAGE.x1)]), angleOf([PASSAGE.x0, circleZ(PASSAGE.x0)])],
    [angleOf(vs[0]!), angleOf(vs[1]!)].sort((p, q) => p - q) as [number, number],
  ]
  const gapsLow: [number, number][] = [[angleOf([WELL.x1 + 0.1, circleZ(WELL.x1 + 0.1)]), angleOf([WELL.x0 - 0.1, circleZ(WELL.x0 - 0.1)])]]
  const courseOf = (id: string, gaps: [number, number][], y0: number, y1: number, lintel: number) => {
    const inGap = (a: number) => gaps.some(([a0, a1]) => norm(a - a0) < norm(a1 - a0))
    const cuts = [...gaps.flat().map(norm), ...Array.from({ length: n }, (_, k) => (k / n) * TAU)].sort((p, q) => p - q)
    let w = 0
    cuts.forEach((a0, i) => {
      const a1 = i + 1 < cuts.length ? cuts[i + 1]! : cuts[0]! + TAU
      if (a1 - a0 < 1e-4) return
      const gap = inGap((a0 + a1) / 2)
      parts.push(slab(`${id}-${++w}`, g, onCircle(a0), onCircle(a1), gap ? lintel : y0, y1, gap ? 'galleryLintel' : id.includes('bajo') ? 'galleryLow' : 'gallery'))
    })
  }
  courseOf('acero-muro-bajo', gapsLow, -5.8, FLOOR.acero - SPLIT_T, FLOOR.lowPassage + 2.9)
  courseOf('acero-muro', gapsUp, FLOOR.acero - SPLIT_T, top, FLOOR.acero + 2.5)
  // the passage at grade from the lobby's back door, its floor running under the gallery's level 0
  const zs = circleZ(PASSAGE.x0)
  const ze = circleZ(PASSAGE.x1)
  parts.push(wall('acero-passage-w', g, [PASSAGE.x0, LOBBY.z0], [PASSAGE.x0, zs], top, 'gallery'))
  parts.push(wall('acero-passage-e', g, [PASSAGE.x1, LOBBY.z0], [PASSAGE.x1, ze], top, 'gallery'))
  parts.push(floor('acero-passage-floor', g, FLOOR.passage, [[PASSAGE.x0 + 0.1, LOBBY.z0], [PASSAGE.x1 - 0.1, LOBBY.z0], [PASSAGE.x1 - 0.1, ze - 0.6], [PASSAGE.x0 + 0.1, zs - 0.6]], 0.17, 'passageFloor'))
  // the passage below grade, from the grand stair's foot into level −1
  const lw = circleZ(WELL.x0 - 0.1)
  const le = circleZ(WELL.x1 + 0.1)
  parts.push(floor('acero-pasaje-bajo', g, FLOOR.lowPassage, [[WELL.x0, 17.7], [WELL.x1, 17.7], [WELL.x1, le - 0.5], [WELL.x0, lw - 0.5]], 0.3, 'passageFloor'))
  parts.push(slab('acero-pasaje-bajo-w', g, [WELL.x0 - 0.1, lw], [WELL.x0 - 0.1, WELL.z0], -5.8, CEIL.low + 0.06, 'below'))
  parts.push(slab('acero-pasaje-bajo-e', g, [WELL.x1 + 0.1, le], [WELL.x1 + 0.1, WELL.z0], -5.8, CEIL.low + 0.06, 'below'))
  // the vestibule east into the hall (its floor under the gallery's level 0 and over the hall's)
  const gx = (z: number) => GALLERY_H.x + Math.sqrt(GALLERY.r ** 2 - (z - GALLERY_H.z) ** 2)
  for (const [s, k] of [[-1, 'n'], [1, 's']] as const) {
    const z = VEST.z + s * vw
    parts.push(wall(`acero-vestibule-${k}`, g, Hxz(gx(z), z), Hxz(-HALL.x, z), top, 'gallery'))
  }
  parts.push(floor('acero-vestibule-floor', g, FLOOR.passage, Hpoly([[gx(VEST.z - VEST.half) - 0.6, VEST.z - VEST.half], [-HALL.x + 0.5, VEST.z - VEST.half], [-HALL.x + 0.5, VEST.z + VEST.half], [gx(VEST.z + VEST.half) - 0.6, VEST.z + VEST.half]]), 0.17, 'passageFloor'))
  // the exhibits: each a station at (level, angle, radius), facing the middle; the build dresses each by its id
  for (const e of EXHIBITS) {
    const y = e.level < 0 ? FLOOR.low : FLOOR.acero
    const [x, z] = onCircle((e.deg * Math.PI) / 180, e.r)
    const yaw = Math.atan2(cx - x, cz - z)
    if (e.kind === 'coil') parts.push({ kind: 'vessel', id: e.id, group: g, role: 'steel', at: [x, y + 1.1, z], axis: [Math.cos(yaw), 0, -Math.sin(yaw)], sides: 14, profile: [[0, 0], [1.1, 0], [1.1, 1.5], [0, 1.5]], paint: 'coil' })
    else if (e.kind === 'cutaway') parts.push({ kind: 'vessel', id: e.id, group: g, role: 'rust', at: [x, y, z], sides: 14, profile: [[1.5, 0], [1.5, 0.6], [1.7, 1.4], [1.7, 2.0], [1.2, 3.0], [0.6, 3.2], [0, 3.2]], paint: 'hearth' })
    else parts.push(box(e.id, g, [x, y, z], e.size, e.role ?? 'steel', yaw, e.paint))
  }
  // Planeta Tierra's plinth in the atrium, on level −1, the helix round it
  parts.push({ kind: 'vessel', id: 'planeta-base', group: g, role: 'steel', at: [cx, FLOOR.low, cz], sides: 16, profile: [[1.9, 0], [1.9, 0.9], [0.9, 0.95], [0, 0.95]], paint: 'plinth' })
  return parts
}

/** the science museum's stations: level (0 or −1), angle on the ring (deg, from +x toward +z), radius, size, look */
export interface Exhibit { id: string; level: 0 | -1; deg: number; r: number; size: V3; kind?: 'box' | 'coil' | 'cutaway'; role?: Part['role']; paint?: string }
export const EXHIBITS: Exhibit[] = [
  // level −1: the big pieces: the coal mine's lift cage and its gallery mouth, the open-pit iron mine, Reacción en
  // Cadena's long wall, the rolling mill, the magnet crane, the strength press, a blast furnace cut open, a steel coil,
  // and stations with screens round the wall
  { id: 'mina-jaula', level: -1, deg: 180, r: 11.2, size: [3.4, 3.0, 3.4], paint: 'cage' },
  { id: 'mina-boca', level: -1, deg: 205, r: 12.4, size: [4.2, 3.2, 1.0], paint: 'mine' },
  { id: 'mina-tajo', level: -1, deg: 140, r: 10.2, size: [5.6, 0.85, 3.8], role: 'concrete', paint: 'ore' },
  { id: 'reaccion', level: -1, deg: 270, r: 13.4, size: [9, 3.0, 0.6], paint: 'panel' },
  { id: 'laminador', level: -1, deg: 235, r: 10.0, size: [1.8, 0.95, 3.2], paint: 'machine' },
  { id: 'grua-magnetica', level: -1, deg: 315, r: 10.2, size: [2.4, 0.8, 1.6], role: 'accent', paint: 'kiosk' },
  { id: 'prensa', level: -1, deg: 15, r: 10.6, size: [2.0, 2.6, 1.6], paint: 'machine' },
  { id: 'horno-corte', level: -1, deg: 100, r: 10.2, size: [0, 0, 0], kind: 'cutaway' },
  { id: 'bobina', level: -1, deg: 35, r: 8.8, size: [0, 0, 0], kind: 'coil' },
  ...[120, 160, 228, 300, 340].map((deg, k): Exhibit => ({ id: `estacion-bajo-${k + 1}`, level: -1, deg, r: 13.6, size: [2.2, 1.6, 0.8], paint: 'station' })),
  // level 0: the labs (Una Ventana a la Ciencia, Laboratorio de Innovación), the science demonstrations' stage and
  // its benches, Iron Lion's robot arena, the steel quiz, steel in your home (a kitchen), a bicycle and a car body,
  // stations round the wall
  { id: 'ciencia-1', level: 0, deg: 300, r: 9.6, size: [1.2, 0.95, 3.6], role: 'white', paint: 'bench' },
  { id: 'ciencia-2', level: 0, deg: 312, r: 11.6, size: [1.2, 0.95, 3.6], role: 'white', paint: 'bench' },
  { id: 'lego', level: 0, deg: 232, r: 9.8, size: [3.4, 0.75, 2.2], role: 'accent', paint: 'lego' },
  { id: 'escenario', level: 0, deg: 180, r: 12.6, size: [5.0, 0.5, 2.6], paint: 'stage' },
  { id: 'escenario-banca-1', level: 0, deg: 180, r: 8.4, size: [3.6, 0.45, 0.7], paint: 'wood' },
  { id: 'escenario-banca-2', level: 0, deg: 180, r: 7.2, size: [3.2, 0.45, 0.7], paint: 'wood' },
  { id: 'arena-robots', level: 0, deg: 135, r: 10.2, size: [3.4, 0.4, 3.4], role: 'accent', paint: 'arena' },
  { id: 'trivia', level: 0, deg: 8, r: 10.4, size: [1.3, 1.7, 0.8], role: 'accent', paint: 'kiosk' },
  { id: 'cocina-acero', level: 0, deg: 45, r: 11.8, size: [3.6, 0.95, 1.0], role: 'white', paint: 'kitchen' },
  { id: 'bicicleta', level: 0, deg: 110, r: 10.6, size: [1.9, 0.3, 0.7], paint: 'plinth' },
  { id: 'carroceria', level: 0, deg: 158, r: 9.8, size: [2.0, 1.3, 3.8], role: 'accent', paint: 'car' },
  ...[25, 60, 200, 255, 275].map((deg, k): Exhibit => ({ id: `estacion-${k + 1}`, level: 0, deg, r: 13.7, size: [2.2, 1.6, 0.8], paint: 'station' })),
]

// ── the Galería de Historia ───────────────────────────────────────────────────────────────────────────────────────

function historia(): Part[] {
  const g = 'historia' as const
  const { x, n, s } = HALL
  const a = OCT
  const v = OCT_V
  const y = FLOOR.historia
  // where the octagon's NW / NE faces meet the hall's south gable line
  const d = a * Math.SQRT2 + s
  const parts: Part[] = [floor('historia-floor', g, y, Hpoly([[-x, n], [x, n], [x, s], [d, s], [a, -v], [a, v], [v, a], [-v, a], [-a, v], [-a, -v], [-d, s], [-x, s]]), 0.1, 'hallFloor')]
  const hall = CEIL.hall + 0.1
  const oct = CEIL.octagon + 0.1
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
  // the hearth's jacket (the furnace's foot, 15 cm proud of the shell), up through the octagonal house to its roof
  parts.push({ kind: 'vessel', id: 'crisol', group: 'colada', role: 'steel', at: H(0, 0, 0), sides: 20, profile: [[7.15, 0], [7.15, 10], [7.75, 15], [7.75, 17.6], [0, 17.6]], bands: [2.5, 6.8, 13.5], paint: 'hearth' })
  // the torpedo car on its track under the pour, on two bogies; a switcher locomotive at the track's north end
  const ty = 2.3
  parts.push(
    hbox('torpedo-bogie-1', g, TRACK_X, y, TORPEDO_Z - 2.6, [2.6, 0.75, 2.4], 'steel', 'bogie'),
    hbox('torpedo-bogie-2', g, TRACK_X, y, TORPEDO_Z + 2.6, [2.6, 0.75, 2.4], 'steel', 'bogie'),
    { kind: 'vessel', id: 'torpedo', group: g, role: 'rust', at: H(TRACK_X, ty, TORPEDO_Z - 4.4), axis: [Math.sin(HALL_YAW), 0, Math.cos(HALL_YAW)], sides: 16,
      profile: [[0, 0], [0.9, 0.25], [1.55, 1.6], [1.6, 4.4], [1.55, 7.2], [0.9, 8.55], [0, 8.8]], paint: 'torpedo' },
    hbox('torpedo-boca', g, TRACK_X - 0.5, ty + 1.45, TORPEDO_Z, [1.3, 0.75, 1.3], 'rust', 'torpedoMouth'),
    hbox('locomotora', g, TRACK_X, y, -64, [2.6, 2.3, 7.5], 'accent', 'loco'),
    hbox('locomotora-cabina', g, TRACK_X, y + 2.3, -61.6, [2.6, 1.9, 2.6], 'accent', 'locoCab'),
    // the ladle on its stand, under the overhead crane's bridge (ends in the long walls) and its trolley
    hbox('olla-base', g, -3, y, -53, [3.8, 0.9, 3.8], 'concrete', 'plinth'),
    { kind: 'vessel', id: 'olla', group: g, role: 'rust', at: H(-3, y + 0.9, -53), sides: 16, profile: [[1.3, 0], [1.6, 0.25], [1.95, 3.1], [2.1, 3.3], [1.9, 3.3]], bands: [1.2, 2.4], paint: 'ladle' },
    { kind: 'beam', id: 'grua-puente', group: g, role: 'accent', from: H(-x + WALL_T / 2, 13, -53), to: H(x - WALL_T / 2, 13, -53), width: 1.1, depth: 1.3, paint: 'crane' },
    hbox('grua-carro', g, -3, 13.65, -53, [2.6, 1.3, 2.4], 'accent', 'craneCab'),
    // the vitrines (under the mezzanine), the plant's model, Fundidora's products, the film's benches, photo walls
    ...[-66, -62, -58].flatMap((z, k) => [
      hbox(`vitrina-base-${k + 1}`, g, -10.2, y, z, [1.6, 0.9, 2.2], 'steel', 'black'),
      hbox(`vitrina-${k + 1}`, g, -10.2, y + 0.9, z, [1.5, 1.2, 2.1], 'glass'),
    ]),
    hbox('maqueta', g, MAQUETA[0], y, MAQUETA[1], [6.5, 0.9, 4.2], 'steel', 'wood'),
    hbox('ruedas-base', g, 4.3, y, -66.6, [3.4, 0.3, 4.4], 'concrete', 'plinth'),
    hbox('rieles-base', g, -3, y, -65.4, [3.6, 0.5, 1.4], 'steel', 'black'),
    hbox('lingotes', g, 5.2, y, -51.5, [2.4, 0.8, 1.6], 'steel', 'black'),
    hbox('banca-cine-1', g, 6.1, y, -43.5, [0.7, 0.45, 2.6], 'steel', 'wood'),
    hbox('banca-cine-2', g, 6.1, y, -39.6, [0.7, 0.45, 2.6], 'steel', 'wood'),
    wall('mampara-1', g, Hxz(-4.5, -62), Hxz(1.5, -62), 3.2, 'photos'),
    wall('mampara-2', g, Hxz(3.5, -61), Hxz(3.5, -57), 3.2, 'photos'),
    hbox('banca-historia-1', g, -6.0, y, -48, [3, 0.45, 0.7], 'steel', 'wood'),
    hbox('banca-historia-2', g, 4, y, -54, [0.7, 0.45, 3], 'steel', 'wood'),
    // under the cast floor: the workers' corner (the time clock, the lockers)
    hbox('checador', g, -x + 0.55, y, -27.5, [0.6, 1.8, 1.1], 'accent', 'clock'),
    hbox('casilleros-obreros', g, -x + 0.45, y, -32.2, [0.5, 2.1, 5], 'steel', 'lockers'),
    // round the hearth (clear of the furnace frame's four legs, at hall (±8.5, ±7)): the tuyeres' stand, bricks
    hbox('toberas', g, -10.5, y, 2.6, [1.4, 0.9, 2.2], 'steel', 'black'),
    hbox('ladrillos', g, 10.4, y, -2.4, [1.6, 0.8, 1.6], 'concrete', 'refractory'),
  )
  // the mezzanine along the west wall at the cast floor's height, from the cast floor to the north gable (the
  // timeline's upper gallery), on posts at its edge; its stair up from the north end of the hall
  parts.push(deck('historia-mezzanine', g, MEZZ.y, Hpoly([[-x + WALL_T / 2, n + WALL_T / 2], [MEZZ.x1, n + WALL_T / 2], [MEZZ.x1, DECK.n], [-x + WALL_T / 2, DECK.n]]), [false, true, false, false], 'steel', 'castFloor', 0.4))
  for (const z of [-66, -57, -48, -39]) parts.push(post(`mezzanine-poste-${-z}`, g, H(MEZZ.x1 - 0.25, y, z), MEZZ.y - 0.4, 'column', 0.35))
  parts.push(flight('escalera-norte', g, H(1.0, y, -67.9), H(MEZZ.x1, MEZZ.y, -67.9), 1.6, 'black'))
  // the cast floor's columns
  for (const cx of [-6.5, -0.5, 5.2])
    for (const cz of [-32, -25, -18]) {
      if (cx > 0 && cz === -18) continue
      parts.push({ kind: 'beam', id: `colada-columna-${cx}-${cz}`, group: 'colada', role: 'steel', from: H(cx, y, cz), to: H(cx, COLADA_Y - 0.4, cz), width: 0.5, depth: 0.5, yaw: HALL_YAW, paint: 'column' })
    }
  return parts
}

/** the cast floor's winding stair from the hall (black enamel, the new steel), round a square well */
function spiral(): Part[] {
  const g = 'historia' as const
  const { w, e, n, ne, run, land, width } = SPIRAL
  const hl = land / 2
  const y0 = FLOOR.historia
  const parts: Part[] = []
  const landing = (k: number, cx: number, cz: number, y: number) => {
    parts.push(deck(`vaciado-landing-${k}`, g, y, Hpoly([[cx - hl, cz - hl], [cx + hl, cz - hl], [cx + hl, cz + hl], [cx - hl, cz + hl]]), true, 'steel', 'black', 0.25))
    const px = cx + (cx < (w + e) / 2 ? -hl + 0.2 : hl - 0.2)
    const pz = cz + (cz < ne ? -hl + 0.2 : hl - 0.2)
    parts.push({ kind: 'beam', id: `vaciado-poste-${k}`, group: g, role: 'steel', from: H(px, y0, pz), to: H(px, y - 0.25, pz), width: 0.22, depth: 0.22, yaw: HALL_YAW, paint: 'column' })
  }
  landing(1, w, n, 1.5)
  landing(2, e, n, 3.0)
  landing(3, e, ne, 4.5)
  parts.push(
    flight('vaciado-1', g, H(w, y0, n + hl + run), H(w, 1.5, n + hl), width, 'black'),
    flight('vaciado-2', g, H(w + hl, 1.5, n), H(e - hl, 3.0, n), width, 'black'),
    flight('vaciado-3', g, H(e, 3.0, n + hl), H(e, 4.5, ne - hl), width, 'black'),
    flight('vaciado-4', g, H(e, 4.5, ne + hl), H(e, COLADA_Y, DECK.n), width, 'black'),
  )
  return parts
}

// ── the Casa de Vaciados ──────────────────────────────────────────────────────────────────────────────────────────

function colada(): Part[] {
  const g = 'colada' as const
  const y = COLADA_Y
  const x = HALL.x - WALL_T / 2
  const d = OCT * Math.SQRT2 + HALL.s
  const r = 7.38
  const tongue = 3.2
  const tz = -Math.sqrt(r * r - tongue * tongue)
  // the deck, edge by edge with its railing: the north edge (open to the mezzanine, the stairs come up through it), the
  // slot's edge (open where the spout pours), round the octagon's NE face, the tongue to the hearth, back up the west
  const split = -17.5
  const south: [number, number, boolean][] = [
    [-x, split, false], [DECK.east, split, false], [DECK.east, DECK.pour + 1.1, true],
    [DECK.east, HALL.s, false], [d + 0.05, HALL.s, false], [DECK.east, HALL.s + DECK.east - d - 0.05, true], [DECK.east, -8.9, true], [tongue, -8.9, true],
    [tongue, tz, false], [1.6, -Math.sqrt(r * r - 2.56), false], [0, -r, false], [-1.6, -Math.sqrt(r * r - 2.56), false], [-tongue, tz, true],
    [-tongue, -8.9, true], [-DECK.east, -8.9, true], [-DECK.east, HALL.s + DECK.east - d - 0.05, false], [-d - 0.05, HALL.s, false], [-x, HALL.s, false],
  ]
  const north: [number, number, boolean][] = [[-x, DECK.n, false], [MEZZ.x1, DECK.n, true], [DECK.east, DECK.n, true], [DECK.east, DECK.pour - 1.1, false], [DECK.east, split, false], [-x, split, false]]
  // (in two at z −17.5, where the tuyere platform's stair starts: a flight's foot sits on a deck's edge)
  const parts: Part[] = [
    deck('colada-piso', g, y, Hpoly(south.map(([a, b]) => [a, b])), south.map((q) => q[2]), 'steel', 'castFloor', 0.4),
    deck('colada-piso-norte', g, y, Hpoly(north.map(([a, b]) => [a, b])), north.map((q) => q[2]), 'steel', 'castFloor', 0.4),
    hbox('piquera', g, 0, y, -7.85, [2.4, 1.5, 0.9], 'rust', 'refractory'),
    hbox('canon-barro', g, -4.6, y, -10.3, [2.2, 1.4, 1.8], 'rust', 'machine'),
    hbox('perforadora', g, 4.6, y, -10.3, [2.2, 1.4, 1.8], 'rust', 'machine'),
    hbox('canal', g, 0, y, (-8.3 + DECK.pour - 0.65) / 2, [1.3, 0.5, -8.3 - (DECK.pour - 0.65)], 'concrete', 'refractory'),
    hbox('canal-este', g, (0.65 + TRACK_X - 0.5) / 2, y, DECK.pour, [TRACK_X - 0.5 - 0.65, 0.5, 1.3], 'concrete', 'refractory'),
    ...[1, 2, 3, 4].map((k) => hbox(`gradas-${k}`, g, 1.2, y, -22.4 - 0.9 * (k - 1), [11, 0.4 * k, 0.9], 'steel', 'bleacher')),
    // the café in the old control room: a glazed room on the deck, its door east
    { kind: 'hall', id: 'cafe-control', group: g, role: 'glass', at: Hxz(-8.75, -18.4), base: y, yaw: HALL_YAW, length: 9.6, width: 5.6, eaves: CEIL.cafe - y, ridge: CEIL.cafe - y + 0.3, doors: [{ side: '+x', width: 1.8, height: 2.4, offset: -2.5 }] },
    hbox('cafe-barra', g, -10.5, y, -20.5, [1, 1.05, 3.6], 'steel', 'counter'),
    // up through the furnace's structure: the tuyere platform round the hearth's north face (the blowpipes come in
    // above it), its stair up from the cast floor, two posts to the floor
    deck('toberas-plataforma', g, TOBERAS_Y, Hpoly([[-6, -9.5], [6, -9.5], [5.3, -5.3], [2.85, -6.9], [0, -7.45], [-2.85, -6.9], [-5.3, -5.3]]), [true, true, false, false, false, false, true], 'steel', 'castFloor', 0.3),
    flight('escalera-toberas', g, H(-4.5, y, split), H(-4.5, TOBERAS_Y, -9.5), 1.2, 'black'),
    post('toberas-poste-w', g, H(-5.9, y, -9.35), TOBERAS_Y - 0.3),
    post('toberas-poste-e', g, H(5.9, y, -9.35), TOBERAS_Y - 0.3),
  ]
  return parts
}

// ── El Lingote ────────────────────────────────────────────────────────────────────────────────────────────────────

function lingote(): Part[] {
  const g = 'lingote' as const
  const { x0, x1, z0, z1, door } = OFFICE
  const yl = FLOOR.lingote
  const top = CEIL.cafe + 0.1
  const parts: Part[] = [
    // the office block: its ground floor (the entrance, the host), the walls (the south one open at the door, the east
    // one at the bridge's door upstairs), the kitchen's floor upstairs over all but the stair's well
    floor('lingote-piso-0', g, 0.1, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], 0.1, 'woodFloor'),
    floor('lingote-umbral', g, 0.1, [[door[0], z1], [door[1], z1], [door[1], 30.4], [door[0], 30.4]], 0.1, 'woodFloor'),
    wall('lingote-muro-oeste', g, [x0, z0], [x0, z1], top, 'lingote'),
    wall('lingote-muro-norte', g, [x0, z0], [x1, z0], top, 'lingote'),
    slab('lingote-muro-sur-w', g, [x0, z1], [door[0], z1], 0, top, 'lingote'),
    slab('lingote-muro-sur-e', g, [door[1], z1], [x1, z1], 0, top, 'lingote'),
    slab('lingote-muro-sur-dintel', g, [door[0], z1], [door[1], z1], 2.6, top, 'lingote'),
    slab('lingote-muro-este-bajo', g, [x1, z0], [x1, z1], 0, yl - 0.3, 'lingote'),
    slab('lingote-muro-este-n', g, [x1, z0], [x1, 24.9], yl - 0.3, top, 'lingote'),
    slab('lingote-muro-este-s', g, [x1, 27.3], [x1, z1], yl - 0.3, top, 'lingote'),
    slab('lingote-muro-este-dintel', g, [x1, 24.9], [x1, 27.3], yl + 2.5, top, 'lingote'),
    deck('lingote-cocina', g, yl, [[x0 + 0.1, z0 + 0.1], [x1 - 0.1, z0 + 0.1], [x1 - 0.1, z1 - 0.1], [x0 + 0.1, z1 - 0.1], [x0 + 0.1, 28.5], [-2.55, 28.5], [-2.55, 21.4], [x0 + 0.1, 21.4]],
      [false, false, false, false, true, true, true, false], 'concrete', 'kitchenFloor', 0.3),
    // the stair: up north, a landing, back south onto the kitchen floor
    flight('lingote-escalera-1', g, [-4.75, 0.1, 28.5], [-4.75, 2.6, 23.3], 1.4, 'black'),
    deck('lingote-escalera-landing', g, 2.6, [[x0 + 0.1, 23.3], [x0 + 0.1, 21.4], [-2.55, 21.4], [-2.55, 23.3]], [false, true, true, true], 'steel', 'black', 0.25),
    flight('lingote-escalera-2', g, [-3.25, 2.6, 23.3], [-3.25, yl, 28.5], 1.4, 'black'),
    post('lingote-landing-poste', g, [-2.75, 0.1, 21.6], 2.35, 'column', 0.2),
    // the host's stand, a waiting bench, a wine rack; upstairs the kitchen's counters, ranges and island
    box('lingote-anfitrion', g, [1.2, 0.1, 27.4], [1.2, 1.1, 0.6], 'steel', 0, 'woodDark'),
    box('lingote-banca', g, [4.6, 0.1, 25], [0.6, 0.45, 3], 'steel', 0, 'woodDark'),
    box('lingote-vinos', g, [x1 - 0.45, 0.1, 21.5], [0.5, 2.4, 3], 'steel', 0, 'wine'),
    box('cocina-barra-norte', g, [1.5, yl, z0 + 0.55], [7.6, 0.95, 0.8], 'steel', 0, 'steelBright'),
    box('cocina-isla', g, [1.6, yl, 23.6], [3.6, 0.95, 1.4], 'steel', 0, 'steelBright'),
    box('cocina-pase', g, [3.4, yl, 27.6], [2.6, 1.1, 0.7], 'steel', 0, 'steelBright'),
  ]
  // the bridge into the dining room, over the gap between the block and the terrace (a walkway: open at both ends)
  parts.push(deck('lingote-bridge', g, yl, [[x1 - 0.3, 24.95], [9.1, 24.95], [9.1, 27.25], [x1 - 0.3, 27.25]], [true, false, true, false], 'steel', 'castFloor', 0.3))
  // the dining room's floor and the open terrace beyond its glass, on the terrace's steel (posts down its truss lines);
  // the glazed room (a raised hall: its walls, doors west to the bridge and east to the terrace; its roof the build's
  // ceiling)
  const { a0, a1, b0, b1, glass } = SALON
  parts.push(deck('lingote-salon-piso', g, yl, Rpoly([[a0, b0], [a1, b0], [a1, b1], [a0, b1]]), [true, true, true, false], 'concrete', 'woodFloor', 0.1))
  for (const a of [0, 8, 16, 23]) for (const b of [b0 + 0.3, b1 - 0.3]) parts.push(post(`lingote-poste-${a}-${b > 14 ? 's' : 'n'}`, g, R(a, 0, b), yl - 0.1, 'column', 0.3))
  const bm = (b0 + b1) / 2
  const len = glass - a0 - 0.15
  // (the hall's local x runs north, −b: the bridge door's offset is the bridge's middle across the room)
  const bridgeB = (() => {
    // the bridge's middle line, z 26.1 at the room's west end, in the row frame
    const p = R(a0, 0, bm)
    return bm + (26.1 - p[2])
  })()
  parts.push({ kind: 'hall', id: 'lingote-salon', group: g, role: 'glass', at: Rxz(a0 + 0.15 + len / 2, bm), base: yl, yaw: ROW_YAW + Math.PI / 2, length: len, width: b1 - b0 - 0.3, eaves: CEIL.lingote - yl, ridge: CEIL.lingote - yl + 0.3,
    doors: [{ side: '-z', width: 2.0, height: 2.5, offset: -(bridgeB - bm) }, { side: '+z', width: 3.0, height: 2.6, offset: 0 }] })
  // its tables (the build lays their cloths, chairs and diners), the bar with its back bar, the pass from the kitchen
  const tables: [number, number][] = [[1.6, 11.2], [4.8, 11.2], [8.0, 11.2], [1.6, 16.9], [4.8, 16.9], [8.0, 16.9], [3.2, 14.05], [6.4, 14.05], [9.6, 14.05], [15.6, 11.0], [18.6, 11.0], [21.6, 11.0], [15.6, 17.1], [18.6, 17.1], [21.6, 17.1], [19.2, 14.05]]
  tables.forEach(([a, b], k) => parts.push(rbox(`lingote-mesa-${k + 1}`, g, a, yl, b, [1.1, 0.76, 1.1], 'white', 'tablecloth')))
  parts.push(rbox('lingote-barra', g, 11.4, yl, 11.6, [3.6, 1.1, 0.9], 'steel', 'bar'))
  parts.push(rbox('lingote-contrabarra', g, 11.4, yl, 10.4, [3.6, 2.3, 0.45], 'steel', 'backbar'))
  parts.push(rbox('lingote-pase', g, a0 + 1.0, yl, 11.1, [0.9, 1.1, 2.2], 'steel', 'steelBright'))
  return parts
}

export const PARTS: Part[] = joinRails(openRails(joinWalkways([...acceso(), ...acero(), ...historia(), ...spiral(), ...colada(), ...lingote()])))

// ── below ground ──────────────────────────────────────────────────────────────────────────────────────────────────

/** where the stage's ground (and the park's) opens: the science museum's disc (its ring wall's centreline) and the grand
 *  stair's well */
export const GROUND_HOLES: V2[][] = [
  Array.from({ length: GALLERY.sides }, (_, k) => onCircle(-(k / GALLERY.sides) * TAU)),
  // (the well's, 2 m and more wider than the well each way under the lobby's floor: the park's walkable ground opens
  // only by whole cells of its 2 m grid, and its ragged edge must stay under the lobby's floor, not over the stair)
  [[WELL.x0 - 2.2, LOBBY.z0 + 0.15], [WELL.x0 - 2.2, WELL.z1 + 2.2], [WELL.x1 + 2.2, WELL.z1 + 2.2], [WELL.x1 + 2.2, LOBBY.z0 + 0.15]],
]

// ── the check ─────────────────────────────────────────────────────────────────────────────────────────────────────

const CROSSINGS: BlueprintSpec['crossings'] = []

export const SPEC: BlueprintSpec = {
  groups: GROUPS,
  required: ['acceso-floor', 'taquilla', 'gran-escalera-1', 'acero-nivel-1', 'acero-nivel-0-este', 'helice-8', 'historia-floor', 'colada-piso', 'crisol', 'torpedo',
    'vaciado-4', 'toberas-plataforma', 'lingote-salon', 'lingote-escalera-2', 'lingote-bridge'],
  site: { x: [-80, 80], z: [-80, 80] },
  crossings: CROSSINGS,
  coplanar: true,
}

/** the deepest a part may go: level −1's slab and its walls' feet */
const DEPTH = 5.85

/**
 * The interior's blueprint problems (an empty list, or it isn't shown): the kit's check, less its "below the ground"
 * reports for the parts under the ground's holes or in the earth beside them (level −1, the passage below grade, the
 * grand stair's well), which go there on purpose down to DEPTH (the kit's site rule doesn't know a stage's holes yet).
 * Their support is still checked: anything below ground counts as standing on it, so they're also proven to touch.
 */
export function checkInterior(parts: Part[] = PARTS) {
  return checkKit(parts, SPEC).filter((p) => {
    const m = /^site: (\S+) goes below the ground \((-?[\d.]+)\)/.exec(p)
    return !m || Number(m[2]) < -DEPTH - 0.01 || !BELOW.test(m[1]!)
  })
}
/** the parts that go below ground on purpose */
const BELOW = /^(acero-nivel-1|acero-muro-bajo-|acero-pasaje-bajo|pozo-|gran-escalera|helice-|planeta-base|mina-|reaccion|laminador|grua-magnetica|prensa|horno-corte|bobina|estacion-bajo-)/
