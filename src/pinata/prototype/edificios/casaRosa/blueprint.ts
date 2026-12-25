// PROTOTYPE — the Casa Rosa (the Fundidora director's house, 1927–28) and the Archivo Histórico de Nuevo León (the
// Fundidora's old general offices), one landmark with their grounds: plain, typed data (no three.js), every part of
// docs/reference/places/fundidora/casaRosa-anatomy.md at real scale for its styles to build on. Tier N, walked round
// only (no interiors, no climbing): the buildings are solid; the porches, the steps, the walk, the patio and the plaza
// are walkable. Metres; the origin is ./info.ts ORIGIN (the two footprints' combined centroid, park (−180.9, 593.8)),
// ground at y = 0, north −z, east +x; each building is laid out in its own frame (info CASA, ARCHIVO: u along its long
// side, v across it, from its OSM centroid).
//
// ORIENTATION, and the evidence for it
// - THE ARCHIVO (OSM way 431291257, 45.5 × 22.1 m, its long sides at bearing 107.3°) fronts NORTH, onto its gravel plaza:
//   - the historiadores.org photo (w02) shows the whole front, ~15 bays of red brick over a raised basement, two storeys
//     to a flat parapet (~9.3 m: a man by the steps is 1.7 m), a projecting entrance bay with a stepped clock gable over
//     a porch on two brick piers, the steps between brick cheek walls (w01, Commons, close up), and in front a bare
//     gravel plaza with a round brick well under a steel rail;
//   - the satellite puts that gravel plaza and the well (park (−144, 568.5)) north of the building, and a bump on the
//     north face at u ≈ +1.3 (the bay), so the front is the north face and the entrance a little east of its middle;
//   - the satellite's roof: white, flat, round a courtyard open to the south (the north range ~11.6 m deep, a west wing
//     ~8 m and an east wing ~12 m wide down to the south face, trees in between), a raised skylight over the stair hall
//     behind the entrance, dark light-wells, rooftop plant, and a red strip along each end (red end roofs: [?]).
// - THE CASA ROSA (OSM way 431291259, 579 m², its south side 22.4 m at bearing 103.4°) fronts SOUTH, onto the park's
//   main walk: the satellite shows a pale flat porch roof along its south front and a 3 m walk straight down from it to
//   the main walk (park x −236.9…−233.8). Its roofs are terracotta tile, hipped: a hip along the north block (its NE
//   hip line shows), two square hips side by side over the south block (a valley between them), a lean-to over the
//   north-west wing (a roof plane of its own), a small flat-roofed annex on the north side, a pale paved patio east.
//   Pink walls (the name), two storeys under bracketed eaves (the night mapping videos, w03–w04, which play on its west
//   front: the north-west wing juts out on the left).
// - THE GROUNDS: the Archivo's plaza (the satellite's gravel, from the park's footway on the north-west to the building),
//   the brick apron at its steps; the Casa Rosa's walk to the main walk's kerb (park.json's centreline less 2.0 m: its
//   5 m width halved, less 0.5) and its east patio. Lawn and trees stay the park's; the park's footways crossing the
//   plaza are the park's to join.
// - Not here: the small red-roofed kiosk west of the Casa Rosa by the footway (park (−256, 577), not in OSM); the well's
//   steel rail and the interpretive sign beside it (props); the Expedición Amazonia south of the main walk.
//
// CONNECTION: every part reaches the ground through parts it touches; the kit's checkBlueprint (../kit/check.ts, with
// SPEC at the end) proves it, with this landmark's own rules: no two solids' faces flush in one plane (they flicker),
// the walk reaches the main walk's kerb and stays off the road, and the paving meets the buildings and the steps.
import { type BlueprintSpec, checkBlueprint as checkKit } from '../kit/check'
import { distanceTo, polyDist } from '../kit/geometry'
import type { Beam, Box, Canopy, Deck, Group, Hall, Part, Pipe, Role, Stair, V2, V3, Vessel } from '../kit/parts'
import { ARCHIVO, CASA, type Frame, park, yawX } from './info'

/** the landmark's groups (the anatomy's parts) */
export type CasaRosaGroup = 'C1' | 'C2' | 'C3' | 'A1' | 'A2' | 'A3' | 'G1'
export const GROUPS: Record<CasaRosaGroup, string> = {
  C1: 'the Casa Rosa\'s body: its two-storey block, the north-west wing, the plinths, the north annex',
  C2: 'the Casa Rosa\'s roofs: the hipped tile roofs, the wing\'s lean-to, the annex\'s flat roof',
  C3: 'the Casa Rosa\'s south porch (its floor, posts, roof and steps), the walk to the main walk, the east patio',
  A1: 'the Archivo\'s block: the north range and the two wings round the courtyard, the plinths, the flat roofs and the red end roofs, the downpipes down the front',
  A2: 'the Archivo\'s north entrance: the bay, the clock gable, the porch (its podium floor, piers, pilasters, lintel, balcony parapet with its corner blocks, the balcony\'s drainpipe), the doors, the steps and their sloping cheek walls',
  A3: 'the Archivo\'s rooftop: the skylight over the stair hall, the plant',
  G1: 'the Archivo\'s plaza: the gravel plaza to the north, the brick apron at the steps, the old well, the litter bin by the steps',
}

// ── dimensions (metres) ───────────────────────────────────────────────────────────────────────────────────────────

/** the Casa Rosa, in its frame: the main block (OSM), the north-west wing (OSM), the wall tops (two storeys over a
 *  raised floor: 7.2 to the eaves, the wing 5.8 under its lean-to), the roofs' pitch and overhang, the plinth */
const C = { u0: -9.95, u1: 12.5, v0: -11.1, v1: 12.25, h: 7.2 }
const WING = { u0: -14.72, v1: 0.4, h: 5.8 }
const PITCH = 26
const EAVE = 0.5
/** where the north block's hip and the south block's two meet: each runs 0.2 m past the line, so their sheets cross in
 *  a valley over the walls' top (none of the block's top shows between them) */
const SPLIT = { north: -0.2, south: -0.6, valley: 1.25, past: 0.2 }
export const PLINTH = { h: 0.7, out: 0.1 }
/** the north annex (the satellite's pale flat roof against the north wall) */
const ANNEX = { u0: -1.9, u1: 4.3, v0: -16.1, h: 3.4 }
/** the south porch: its floor 0.5 up, 2.75 m deep, its flat roof on four posts, its steps in line with the walk */
const PORCH = { u0: -6.6, u1: 10.2, v1: 15.0, floor: 0.5, back: 3.7, front: 3.6, thick: 0.15 }
const POSTS = [-6.3, -1.8, 5.4, 9.9]
const STEPS = { u: 2.3, w: 2.6, run: 0.95 }
const WALK = { u0: 0.8, u1: 3.8 }
const PATIO = { u1: 19.0, v0: 3.0, v1: 13.6 }

/** the Archivo, in its frame: its faces (OSM), the north range's depth and the wings (the satellite), the parapet
 *  (w02: ~9.3 m), the raised basement's plinth (w01, w02) */
const A = { u0: -22.75, u1: 22.75, v0: -11.07, v1: 11.07, court: 0.5, h: 9.3 }
const WINGS = { west: -14.5, east: 10.5 }
const BASE = { h: 1.3, out: 0.1 }
/** the roofs: the white flat roofs (inset 0.3 from the faces, 6 cm over the walls' tops), the wings' 6 cm over the
 *  range's where they lap onto it, the red end roofs 6 cm over both (the satellite's red strips) */
const INSET = 0.3
const ROOF_Y = [A.h + 0.06, A.h + 0.12, A.h + 0.18] as const
const ENDS = { west: -18.0, east: 19.7, lap: 0.1 }
/** the entrance bay (w01, w02): 6.4 m wide round u +1.0, 1.0 m proud of the wall from the ground to 9.9 m; the clock
 *  gable 3.2 m wide, 1.2 m over it */
const BAY = { u: 1.0, w: 6.4, out: 1.0, h: 9.9 }
/** the porch in front of the bay (round 3, measured on w02, which looks at it nearly square: the bay 6.6 m there at
 *  ~95 px/m, the door 2.75 m tall, the man on the plaza 1.7 m): 3.3 m over its piers, half the bay, 2.4 m deep; its
 *  brick podium (the porch floor) 1.2 m up; two slender square piers 0.6 m at its front corners (the opening between
 *  them 2.1 m) and two pilasters 0.3 m proud on the bay's face, to the lintel 4 m up; the lintel slab 0.6 m deep, 15 cm
 *  past the porch on its front and sides (the balcony's floor); the balcony's brick parapet 0.9 m high, 0.25 m thick,
 *  a corner block over each pier rising `post` over it (6 cm proud of the parapet's faces), and a lower block `end`
 *  over it where each side parapet meets the bay (w01, the user's mark: the corner, the coping, the step) */
const PORCH_A = { w: 3.3, deep: 2.4, pier: 0.6, pilaster: 0.3, lintel: 4.0, slab: 0.6, over: 0.15, parapet: 0.9, wall: 0.25, post: 0.3, end: 0.12, endW: 0.4 }
const FLOOR = 1.2
/** the doors, deep in the porch: 1.7 × 2.7 m (w02), set 0.3 m back into the bay's face */
const DOOR = { w: 1.7, h: 2.7, recess: 0.3 }
const CLOCK = { w: 3.2, d: 0.87, h: 1.2 }
/** the six steps (w01, w02): 1.9 m wide (a little inside the piers' opening), 2.93 m run; their cheek walls 5 cm off
 *  them, 0.65 m thick, their outer faces in line with the piers'. Each cheek is a brick wedge (w01, the user's mark):
 *  level for `level` from the porch floor at `top`, then falling with the stair to a short upright end `end` high at
 *  the bottom step, 10 cm past the stair's foot; the bottom step runs on under them (w01), `nose` in front of their ends */
const ARCH_STEPS = { w: 1.9, run: 2.93, cheek: 0.65, top: 1.35, level: 0.3, end: 0.6, nose: 0.3 }
/** the downpipes (w01, w02; both look south at the north front, so east is on their left): dark cast iron, 15 cm,
 *  0.2 m off the wall (clear of the basement's 10 cm plinth), from a square hopper head under the parapet's top to a
 *  shoe on the paving: at the bay's east corner (w01's left, the user's mark; w02), and between the 3rd and 4th windows
 *  from the bay each side of it (w02's left and right, w01's right). None at the bay's west corner (w01) */
const DOWNPIPE = { r: 0.075, off: 0.2, top: 9.0, us: [-11.01, BAY.u + BAY.w / 2 + 0.25, 11.16] }
/** the balcony's drain (w01, the user's mark): a thin pipe from a small hopper on the lintel's east side down past the
 *  east pier (w01's left) to a shoe on the apron, the green litter bin standing in front of its foot by the east cheek
 *  wall */
const DRAIN = { r: 0.045, back: 0.15 }
const BIN = { r: 0.29, h: 0.98 }
/** the entrance's openings in the bay's face for the styles (u along the face, y up): the doors and the porch's back
 *  wall between the piers' outer faces, from the porch floor to the lintel */
export const ENTRANCE = {
  door: { u0: BAY.u - DOOR.w / 2, u1: BAY.u + DOOR.w / 2, y0: FLOOR, y1: FLOOR + DOOR.h },
  porch: { u0: BAY.u - PORCH_A.w / 2, u1: BAY.u + PORCH_A.w / 2, y0: FLOOR, y1: PORCH_A.lintel },
} as const

/** paving tops (10 cm over the ground), the brick apron 6 cm over the plaza it lies on */
const PAVE = 0.1
const APRON = PAVE + 0.06

/** the massing's tints */
const PAINT = {
  /** the Casa Rosa's pink walls and darker plinth, its terracotta tile roofs, the porch's white */
  rosa: '#e8a4a4',
  rosaPlinth: '#c98583',
  tile: '#a9532f',
  porch: '#f1ece3',
  annexRoof: '#cfcac0',
  /** the Archivo's red brick and its darker basement, the white flat roofs, the red end roofs */
  brick: '#a5483a',
  brickBase: '#8c3c31',
  flat: '#e8e6e0',
  redRoof: '#9a4935',
  skylight: '#c6d1d4',
  plant: '#9ea2a3',
  doors: '#3a3431',
  stone: '#c9b8a2',
  iron: '#2e2b2a',
  bin: '#2f4a33',
  /** the grounds: the walk's and patio's concrete, the plaza's gravel, the brick apron, the well */
  walk: '#cfc6b5',
  gravel: '#d6c197',
  apron: '#a85b46',
  well: '#9c4a3a',
} as const
/** a part with a massing tint */
const paint = <T extends Part>(p: T, c: string): T => ({ ...p, paint: c })

// ── builders ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** a box in a building's frame over u0…u1, v0…v1, from y0 up h */
function block(f: Frame, id: string, group: Group, role: Role, u0: number, u1: number, v0: number, v1: number, h: number, y0 = 0): Box {
  return { kind: 'box', id, group, role, at: f.at3((u0 + u1) / 2, y0, (v0 + v1) / 2), size: [u1 - u0, h, v1 - v0], yaw: f.yaw }
}
/** a rectangle in a building's frame, as a plan outline */
const rect = (f: Frame, u0: number, u1: number, v0: number, v1: number): V2[] => [f.at(u0, v0), f.at(u1, v0), f.at(u1, v1), f.at(u0, v1)]
/** a floor: its top at y, solid down to `down` under it (default: to the ground) */
const floor = (id: string, group: Group, role: Role, outline: V2[], y: number, down = y): Deck => ({ kind: 'deck', id, group, role, y, thick: down, rails: false, outline })
/** a flat roof deck: its top at y, its underside on the walls' top `top` */
const flatRoof = (id: string, group: Group, outline: V2[], y: number, top: number, c: string) => paint(floor(id, group, 'white', outline, y, y - top), c)

/** a hipped roof over a block's top (u0…u1, v0…v1 in its frame, walls `top` high): four tile sheets meeting at a ridge
 *  along u (or v), hips at 45° in plan, `pitch` degrees, overhanging `eave` beyond the walls. Each sheet's eave line
 *  stands on the walls' top edge (it hangs its thickness under it), so it rests on the block; a square plan makes a
 *  pyramid. The hip ends' apex is split 2 cm along the ridge (a canopy is a quad) */
function hip(f: Frame, id: string, group: Group, u0: number, u1: number, v0: number, v1: number, top: number, along: 'u' | 'v', pitch = PITCH, eave = EAVE): Canopy[] {
  const t = Math.tan((pitch * Math.PI) / 180)
  // work in (a along the ridge, b across it)
  const [a0, a1, b0, b1] = along === 'u' ? [u0, u1, v0, v1] : [v0, v1, u0, u1]
  const half = (b1 - b0) / 2
  const bc = (b0 + b1) / 2
  const ridgeY = top + half * t
  const eaveY = top - eave * t
  const r0 = Math.min(a0 + half, (a0 + a1) / 2 - 0.01)
  const r1 = Math.max(a1 - half, (a0 + a1) / 2 + 0.01)
  const P = (a: number, y: number, b: number): V3 => (along === 'u' ? f.at3(a, y, b) : f.at3(b, y, a))
  const A0 = a0 - eave
  const A1 = a1 + eave
  const B0 = b0 - eave
  const B1 = b1 + eave
  const sheet = (k: string, corners: [V3, V3, V3, V3]): Canopy => paint({ kind: 'canopy', id: `${id}-${k}`, group, role: 'rust', corners, thick: 0.15, posts: false }, PAINT.tile)
  return [
    sheet('a', [P(A0, eaveY, B0), P(A1, eaveY, B0), P(r1, ridgeY, bc), P(r0, ridgeY, bc)]),
    sheet('b', [P(A1, eaveY, B1), P(A0, eaveY, B1), P(r0, ridgeY, bc), P(r1, ridgeY, bc)]),
    sheet('c', [P(A0, eaveY, B1), P(A0, eaveY, B0), P(r0, ridgeY, bc - 0.01), P(r0, ridgeY, bc + 0.01)]),
    sheet('d', [P(A1, eaveY, B0), P(A1, eaveY, B1), P(r1, ridgeY, bc + 0.01), P(r1, ridgeY, bc - 0.01)]),
  ]
}

/** a square cast-iron hopper head at (u, v) in a building's frame, from y up h: its neck r0 at the foot flaring to r1
 *  (corner radii) over 3/4 of it, its faces square to the frame */
function hopper(f: Frame, id: string, group: Group, u: number, v: number, y: number, r0: number, r1: number, h: number): Vessel {
  return { kind: 'vessel', id, group, role: 'steel', at: f.at3(u, y, v), sides: 4, yaw: f.yaw + Math.PI / 4, profile: [[r0, 0], [r1, h * 0.75], [r1, h], [0, h]] }
}
/** a downpipe's shoe on the paving at y: a squat round iron cup r wide, h tall */
function shoe(f: Frame, id: string, group: Group, u: number, v: number, y: number, r: number, h: number): Vessel {
  return { kind: 'vessel', id, group, role: 'steel', at: f.at3(u, y, v), sides: 8, profile: [[r, 0], [r, h * 0.7], [r * 0.72, h], [0, h]] }
}

// ── C1–C3 · the Casa Rosa ─────────────────────────────────────────────────────────────────────────────────────────

function casa(): Part[] {
  const f = CASA
  const o = PLINTH.out
  const out: Part[] = [
    // C1: the block, the north-west wing butting on its west wall, their plinths (the wing's butts on the block's)
    paint(block(f, 'casa', 'C1', 'white', C.u0, C.u1, C.v0, C.v1, C.h), PAINT.rosa),
    paint(block(f, 'casa-wing', 'C1', 'white', WING.u0, C.u0, C.v0, WING.v1, WING.h), PAINT.rosa),
    paint(block(f, 'casa-plinth', 'C1', 'concrete', C.u0 - o, C.u1 + o, C.v0 - o, C.v1 + o, PLINTH.h), PAINT.rosaPlinth),
    paint(block(f, 'casa-wing-plinth', 'C1', 'concrete', WING.u0 - o, C.u0 - o, C.v0 - o, WING.v1 + o, PLINTH.h), PAINT.rosaPlinth),
    // the one-storey annex on the north wall, lapping 10 cm into the block
    paint(block(f, 'casa-annex', 'C1', 'white', ANNEX.u0, ANNEX.u1, ANNEX.v0, C.v0 + 0.1, ANNEX.h), PAINT.rosa),
    // C2: the roofs
    ...hip(f, 'casa-roof-n', 'C2', C.u0, C.u1, C.v0, SPLIT.north, C.h, 'u'),
    ...hip(f, 'casa-roof-sw', 'C2', C.u0, SPLIT.valley + SPLIT.past, SPLIT.south, C.v1, C.h, 'v'),
    ...hip(f, 'casa-roof-se', 'C2', SPLIT.valley - SPLIT.past, C.u1, SPLIT.south, C.v1, C.h, 'v'),
    flatRoof('casa-annex-roof', 'C2', rect(f, ANNEX.u0 + 0.3, ANNEX.u1 - 0.3, ANNEX.v0 + 0.3, C.v0), ANNEX.h + 0.06, ANNEX.h, PAINT.annexRoof),
  ]
  // the wing's lean-to: from 0.5 m out over its west wall up to the block's west wall, under the north hip's eaves
  const lowY = 5.75
  const highY = 6.75
  const W0 = WING.u0 - EAVE
  const lean: Canopy = {
    kind: 'canopy', id: 'casa-roof-wing', group: 'C2', role: 'rust', thick: 0.15, posts: false,
    corners: [f.at3(W0, lowY, C.v0 - EAVE), f.at3(W0, lowY, WING.v1 + EAVE), f.at3(C.u0 + 0.05, highY, WING.v1 + EAVE), f.at3(C.u0 + 0.05, highY, C.v0 - EAVE)],
  }
  out.push(paint(lean, PAINT.tile))
  // C3: the south porch: its floor (tucked 10 cm under the south wall), four posts, its flat roof lapping into the wall
  out.push(paint(floor('casa-porch', 'C3', 'concrete', rect(f, PORCH.u0, PORCH.u1, C.v1 - 0.1, PORCH.v1), PORCH.floor), PAINT.porch))
  const yAt = (v: number) => PORCH.back + ((PORCH.front - PORCH.back) * (v - (C.v1 - 0.1))) / (PORCH.v1 - (C.v1 - 0.1))
  const postV = PORCH.v1 - 0.3
  for (const [k, u] of POSTS.entries()) {
    const post: Beam = { kind: 'beam', id: `casa-porch-post-${k + 1}`, group: 'C3', role: 'white', from: f.at3(u, PORCH.floor, postV), to: f.at3(u, yAt(postV) - PORCH.thick + 0.01, postV), width: 0.3, depth: 0.3 }
    out.push(paint(post, PAINT.porch))
  }
  const porchRoof: Canopy = {
    kind: 'canopy', id: 'casa-porch-roof', group: 'C3', role: 'white', thick: PORCH.thick, posts: false,
    corners: [f.at3(PORCH.u0, PORCH.back, C.v1 - 0.1), f.at3(PORCH.u1, PORCH.back, C.v1 - 0.1), f.at3(PORCH.u1, PORCH.front, PORCH.v1), f.at3(PORCH.u0, PORCH.front, PORCH.v1)],
  }
  out.push(paint(porchRoof, PAINT.porch))
  const steps: Stair = { kind: 'stair', id: 'casa-steps', group: 'C3', role: 'concrete', from: f.at3(STEPS.u, PAVE, PORCH.v1 + STEPS.run), to: f.at3(STEPS.u, PORCH.floor, PORCH.v1), width: STEPS.w, rails: false }
  out.push(paint(steps, PAINT.porch))
  // the walk: from the porch's edge (under the steps) straight south (the satellite) to the main walk's kerb
  const [a, b] = [f.at(WALK.u0, PORCH.v1), f.at(WALK.u1, PORCH.v1)]
  out.push(paint(floor('casa-walk', 'C3', 'concrete', [a, b, [b[0], kerbZ(b[0])], [a[0], kerbZ(a[0])]], PAVE), PAINT.walk))
  // the patio east of the block (tucked 10 cm under its east wall)
  out.push(paint(floor('casa-patio', 'C3', 'concrete', rect(f, C.u1 - 0.1, PATIO.u1, PATIO.v0, PATIO.v1), PAVE), PAINT.walk))
  return out
}

// ── A1–A3 · the Archivo ───────────────────────────────────────────────────────────────────────────────────────────

function archivo(): Part[] {
  const f = ARCHIVO
  const o = BASE.out
  const out: Part[] = [
    // A1: the north range, the wings down to the south face (butting on the range's back), their plinths (the range's
    // proud of its courtyard face too; the wings' butt on it there)
    paint(block(f, 'archivo', 'A1', 'rust', A.u0, A.u1, A.v0, A.court, A.h), PAINT.brick),
    paint(block(f, 'archivo-wing-w', 'A1', 'rust', A.u0, WINGS.west, A.court, A.v1, A.h), PAINT.brick),
    paint(block(f, 'archivo-wing-e', 'A1', 'rust', WINGS.east, A.u1, A.court, A.v1, A.h), PAINT.brick),
    paint(block(f, 'archivo-plinth', 'A1', 'concrete', A.u0 - o, A.u1 + o, A.v0 - o, A.court + o, BASE.h), PAINT.brickBase),
    paint(block(f, 'archivo-wing-w-plinth', 'A1', 'concrete', A.u0 - o, WINGS.west + o, A.court + o, A.v1 + o, BASE.h), PAINT.brickBase),
    paint(block(f, 'archivo-wing-e-plinth', 'A1', 'concrete', WINGS.east - o, A.u1 + o, A.court + o, A.v1 + o, BASE.h), PAINT.brickBase),
    // the flat roofs: the range's, the wings' lapping onto it 6 cm up, the red end roofs over both 6 cm higher again
    flatRoof('archivo-roof', 'A1', rect(f, ENDS.west - ENDS.lap, ENDS.east + ENDS.lap, A.v0 + INSET, A.court - INSET), ROOF_Y[0], A.h, PAINT.flat),
    flatRoof('archivo-roof-w', 'A1', rect(f, ENDS.west - ENDS.lap, WINGS.west - INSET, A.court - INSET - ENDS.lap, A.v1 - INSET - 0.02), ROOF_Y[1], A.h, PAINT.flat),
    flatRoof('archivo-roof-e', 'A1', rect(f, WINGS.east + INSET, ENDS.east + ENDS.lap, A.court - INSET - ENDS.lap, A.v1 - INSET - 0.02), ROOF_Y[1], A.h, PAINT.flat),
    flatRoof('archivo-roof-end-w', 'A1', rect(f, A.u0 + INSET, ENDS.west, A.v0 + INSET, A.v1 - INSET), ROOF_Y[2], A.h, PAINT.redRoof),
    flatRoof('archivo-roof-end-e', 'A1', rect(f, ENDS.east, A.u1 - INSET, A.v0 + INSET, A.v1 - INSET), ROOF_Y[2], A.h, PAINT.redRoof),
  ]
  // A2: the entrance bay on the north face (v −), from the ground, lapping 7 cm into the wall; the clock gable on its
  // front edge; in front of it the porch (w01): its brick podium (the porch floor), the two piers at its front corners
  // and the two pilasters on the bay's face (from the ground, through the podium), the lintel slab over them lapping into the bay, the
  // balcony's parapet on the slab; the doors set back in the bay's face; the steps up to the podium's front between two
  // cheek walls
  const b0 = BAY.u - BAY.w / 2
  const b1 = BAY.u + BAY.w / 2
  const front = A.v0 - BAY.out
  const P = PORCH_A
  const [p0, p1] = [BAY.u - P.w / 2, BAY.u + P.w / 2]
  const pf = front - P.deep
  const pi = P.pier
  const [s0, s1] = [p0 - P.over, p1 + P.over]
  const sf = pf - P.over
  const top = P.lintel + P.slab
  // the porch floor (a brick podium, solid to the ground) round the piers' and the pilasters' feet (they stand on the
  // ground through it), against the bay's face
  const [L, R, pb] = [p0 + pi, p1 - pi, front - P.pilaster]
  const landing: V2[] = [
    [L, pf], [R, pf], [R, pf + pi], [p1, pf + pi], [p1, pb], [R, pb], [R, front], [L, front], [L, pb], [p0, pb], [p0, pf + pi], [L, pf + pi],
  ]
  out.push(
    paint(block(f, 'archivo-bay', 'A2', 'rust', b0, b1, front, A.v0 + 0.07, BAY.h), PAINT.brick),
    paint(block(f, 'archivo-clock', 'A2', 'rust', BAY.u - CLOCK.w / 2, BAY.u + CLOCK.w / 2, front, front + CLOCK.d, CLOCK.h, BAY.h), PAINT.brick),
    paint(floor('archivo-landing', 'A2', 'concrete', landing.map(([u, v]) => f.at(u, v)), FLOOR), PAINT.stone),
    paint(block(f, 'archivo-pier-w', 'A2', 'rust', p0, p0 + pi, pf, pf + pi, P.lintel), PAINT.brick),
    paint(block(f, 'archivo-pier-e', 'A2', 'rust', p1 - pi, p1, pf, pf + pi, P.lintel), PAINT.brick),
    paint(block(f, 'archivo-pilaster-w', 'A2', 'rust', p0, p0 + pi, front - P.pilaster, front + 0.07, P.lintel), PAINT.brick),
    paint(block(f, 'archivo-pilaster-e', 'A2', 'rust', p1 - pi, p1, front - P.pilaster, front + 0.07, P.lintel), PAINT.brick),
    paint(block(f, 'archivo-lintel', 'A2', 'rust', s0, s1, sf, front + 0.07, P.slab, P.lintel), PAINT.brick),
    paint(block(f, 'archivo-balcony-n', 'A2', 'rust', s0, s1, sf, sf + P.wall, P.parapet, top), PAINT.brick),
    paint(block(f, 'archivo-balcony-w', 'A2', 'rust', s0, s0 + P.wall, sf + P.wall, front, P.parapet, top), PAINT.brick),
    paint(block(f, 'archivo-balcony-e', 'A2', 'rust', s1 - P.wall, s1, sf + P.wall, front, P.parapet, top), PAINT.brick),
    // the parapet's corner blocks, over the piers (6 cm proud of the parapet's front and side), and the lower blocks where
    // the side parapets meet the bay (6 cm proud of both their faces, 7 cm into the bay)
    paint(block(f, 'archivo-balcony-post-w', 'A2', 'rust', s0 - 0.06, p0 + pi, sf - 0.06, pf + pi, P.parapet + P.post, top), PAINT.brick),
    paint(block(f, 'archivo-balcony-post-e', 'A2', 'rust', p1 - pi, s1 + 0.06, sf - 0.06, pf + pi, P.parapet + P.post, top), PAINT.brick),
    paint(block(f, 'archivo-balcony-end-w', 'A2', 'rust', s0 - 0.06, s0 + P.wall + 0.06, front - P.endW, front + 0.07, P.parapet + P.end, top), PAINT.brick),
    paint(block(f, 'archivo-balcony-end-e', 'A2', 'rust', s1 - P.wall - 0.06, s1 + 0.06, front - P.endW, front + 0.07, P.parapet + P.end, top), PAINT.brick),
    paint(block(f, 'archivo-doors', 'A2', 'glass', BAY.u - DOOR.w / 2, BAY.u + DOOR.w / 2, front + DOOR.recess, front + DOOR.recess + 0.06, DOOR.h, FLOOR), PAINT.doors),
  )
  const foot = pf - ARCH_STEPS.run
  // the steps: the bottom one a block of its own running on under the cheek walls (w01: they stand on it), 6 cm past
  // their outer faces and `nose` in front of their ends, its back 3 cm under the flight's first riser; the flight of
  // five from its tread (the style's treads: a rise ≤ 0.18 m, the run shared evenly, the last riser the landing's face)
  const S = ARCH_STEPS
  const cheekU = S.w / 2 + 0.05 + S.cheek / 2
  const rise = (FLOOR - APRON) / Math.ceil((FLOOR - APRON) / 0.18)
  const tread = S.run / (Math.ceil((FLOOR - APRON) / 0.18) - 1)
  const outer = cheekU + S.cheek / 2 + 0.06
  out.push(paint(block(f, 'archivo-steps-foot', 'A2', 'concrete', BAY.u - outer, BAY.u + outer, foot - 0.1 - S.nose, foot + tread + 0.03, APRON + rise), PAINT.stone))
  const steps: Stair = { kind: 'stair', id: 'archivo-steps', group: 'A2', role: 'concrete', from: f.at3(BAY.u, APRON + rise, foot + tread), to: f.at3(BAY.u, FLOOR, pf), width: ARCH_STEPS.w, rails: false }
  out.push(paint(steps, PAINT.stone))
  // the cheek walls: brick wedges (a shed of their own section, run across their thickness), level by the porch floor,
  // then falling with the stair to a short upright end past its foot, standing on the bottom step
  const [vA, vB] = [foot - 0.1, pf]
  const W = vB - vA
  const section: V2[] = [[-W / 2, 0], [W / 2, 0], [W / 2, S.top], [W / 2 - S.level, S.top], [-W / 2, S.end]]
  for (const [k, s] of [['w', -1], ['e', 1]] as const) {
    const cheek: Hall = { kind: 'hall', id: `archivo-cheek-${k}`, group: 'A2', role: 'rust', at: f.at(BAY.u + s * cheekU, (vA + vB) / 2), yaw: yawX(f.v), length: S.cheek, width: W, eaves: S.end, ridge: S.top, section }
    out.push(paint(cheek, PAINT.brick))
  }
  // the balcony's drain: a small hopper set into the lintel's east side over the pier's capital, its pipe down close by
  // the east pier (5 cm clear of its capital) to a shoe on the apron
  const du = s1 + 0.04
  const dv = pf + DRAIN.back
  out.push(
    paint(hopper(f, 'archivo-drain-hopper', 'A2', du, dv, 4.06, 0.06, 0.12, 0.22), PAINT.iron),
    paint({ kind: 'pipe', id: 'archivo-drain', group: 'A2', role: 'steel', r: DRAIN.r, points: [f.at3(du, 4.1, dv), f.at3(du, APRON + 0.07, dv)] } satisfies Pipe, PAINT.iron),
    paint(shoe(f, 'archivo-drain-shoe', 'A2', du, dv, APRON, 0.09, 0.11), PAINT.iron),
  )
  // the downpipes down the front: a square hopper head (its back 2 cm into the wall) under the parapet's top, the pipe
  // 0.2 m off the wall, a shoe on the paving (the apron at the steps, the plaza elsewhere)
  for (const [k, u] of DOWNPIPE.us.entries()) {
    const y0 = u > APRON_RECT.u0 && u < APRON_RECT.u1 ? APRON : PAVE
    const v = A.v0 - DOWNPIPE.off
    const id = `archivo-downpipe-${k + 1}`
    out.push(
      paint(hopper(f, `${id}-hopper`, 'A1', u, v, DOWNPIPE.top - 0.4, 0.11, 0.31, 0.4), PAINT.iron),
      paint({ kind: 'pipe', id, group: 'A1', role: 'steel', r: DOWNPIPE.r, points: [f.at3(u, DOWNPIPE.top - 0.35, v), f.at3(u, y0 + 0.08, v)] } satisfies Pipe, PAINT.iron),
      paint(shoe(f, `${id}-shoe`, 'A1', u, A.v0 - 0.25, y0, 0.14, 0.15), PAINT.iron),
    )
  }
  // A3: the skylight over the stair hall behind the entrance (the satellite's striped block), the rooftop plant
  out.push(paint(block(f, 'archivo-skylight', 'A3', 'glass', -1.0, 6.0, -9.0, -2.6, 1.3, ROOF_Y[0]), PAINT.skylight))
  const units: [string, number, number, number][] = [['1', -12, -8, ROOF_Y[0]], ['2', 13, -8, ROOF_Y[0]], ['3', -7, -1.6, ROOF_Y[0]], ['4', 15, 6, ROOF_Y[1]]]
  for (const [k, u, v, y] of units) out.push(paint(block(f, `archivo-plant-${k}`, 'A3', 'steel', u - 1.1, u + 1.1, v - 0.7, v + 0.7, 1.1, y), PAINT.plant))
  return out
}

// ── G1 · the Archivo's plaza ──────────────────────────────────────────────────────────────────────────────────────

/** the gravel plaza (the satellite, in the Archivo's frame): from the park's footway on its north-west round to the
 *  building's north-east corner, its south edge run 0.3 m under the north face from end to end */
const PLAZA: V2[] = [[-18.56, -33.5], [3.15, -41.57], [20.62, -25.41], [22.5, -16.0], [22.5, A.v0 + INSET], [-22.5, A.v0 + INSET], [-22.5, -15.6], [-18.19, -21.83]]
/** the old well (the satellite's ring, w02: a round brick curb), in the Archivo's frame */
const WELL: V2 = [-1.8, -27.2]
/** the brick apron at the steps: in front of the bay, out past the steps' foot */
const APRON_RECT = { u0: -4.5, u1: 6.5, v0: -18.4 }

function grounds(): Part[] {
  const f = ARCHIVO
  const out: Part[] = [
    paint(floor('archivo-plaza', 'G1', 'concrete', PLAZA.map(([u, v]) => f.at(u, v)), PAVE), PAINT.gravel),
    paint(floor('archivo-apron', 'G1', 'concrete', rect(f, APRON_RECT.u0, APRON_RECT.u1, APRON_RECT.v0, A.v0 + INSET), APRON), PAINT.apron),
  ]
  const [x, z] = f.at(...WELL)
  const well: Vessel = { kind: 'vessel', id: 'archivo-well', group: 'G1', role: 'rust', at: [x, 0, z], sides: 16, profile: [[1.5, 0], [1.5, 0.9], [1.15, 0.9], [1.15, 0.5], [0, 0.5]] }
  out.push(paint(well, PAINT.well))
  // the dark green litter bin by the east cheek wall, in front of the balcony drain's foot (w01, the user's mark): round,
  // slatted, a domed lid, on the apron
  const P = PORCH_A
  const p1 = BAY.u + P.w / 2
  const pf = A.v0 - BAY.out - P.deep
  const bin: Vessel = {
    kind: 'vessel', id: 'archivo-bin', group: 'G1', role: 'green', at: f.at3(p1 + 0.05 + BIN.r, APRON, pf - 0.4), sides: 12,
    profile: [[BIN.r - 0.04, 0], [BIN.r - 0.01, 0.8], [BIN.r, 0.8], [BIN.r, 0.85], [0.2, 0.94], [0.07, BIN.h], [0, BIN.h]],
  }
  out.push(paint(bin, PAINT.bin))
  return out
}

// ── the park's main walk ──────────────────────────────────────────────────────────────────────────────────────────

/** the park's main walk south of both buildings (park.json, the pedestrian loop, 5 m wide; OSM tags it 13.6 m), in the
 *  landmark's frame, running east */
export const ROAD: V2[] = ([[-316.8, 619.5], [-304.9, 622.7], [-170.5, 635.7], [-148.8, 636.6]] as V2[]).map(park)
const ROAD_HALF = 2.5
/** its kerb: the centreline less half its width less 0.5 m (the paving tucks under the road's edge) */
const KERB = ROAD_HALF - 0.5
/** the road's centreline z at x (the polyline runs east), or undefined past its ends */
function roadZ(x: number): number | undefined {
  for (let k = 0; k + 1 < ROAD.length; k++) {
    const [x0, z0] = ROAD[k]!
    const [x1, z1] = ROAD[k + 1]!
    if (x >= x0 && x <= x1) return z0 + ((z1 - z0) * (x - x0)) / (x1 - x0)
  }
  return undefined
}
/** the kerb's z at x (north of the centreline: the road runs nearly east, so the offset is taken along z) */
function kerbZ(x: number): number {
  return roadZ(x)! - KERB
}

export const PARTS: Part[] = [...casa(), ...archivo(), ...grounds()]

// ── the landmark's own rules ──────────────────────────────────────────────────────────────────────────────────────

type Face = { id: string; n: V2 | 'up'; d: number; t0: number; t1: number; y0: number; y1: number; plan?: V2[] }
/** the flat faces of the solids whose faces can meet another's in one plane: a box's four sides and its top, a wall's
 *  two sides (copied from the Prieto pair's rule) */
function facesOf(p: Part): Face[] {
  const out: Face[] = []
  const side = (n: V2, c: V2, half: number, off: number, y0: number, y1: number) => {
    const t: V2 = [-n[1], n[0]]
    const m = c[0] * t[0] + c[1] * t[1]
    out.push({ id: p.id, n, d: c[0] * n[0] + c[1] * n[1] + off, t0: m - half, t1: m + half, y0, y1 })
  }
  if (p.kind === 'box') {
    const c: V2 = [p.at[0], p.at[2]]
    const yaw = p.yaw ?? 0
    const ex: V2 = [Math.cos(yaw), -Math.sin(yaw)]
    const ez: V2 = [Math.sin(yaw), Math.cos(yaw)]
    const [y0, y1] = [p.at[1], p.at[1] + p.size[1]]
    for (const k of [1, -1]) {
      side([ex[0] * k, ex[1] * k], c, p.size[2] / 2, p.size[0] / 2, y0, y1)
      side([ez[0] * k, ez[1] * k], c, p.size[0] / 2, p.size[2] / 2, y0, y1)
    }
    const [a, b] = [p.size[0] / 2, p.size[2] / 2]
    const plan = ([[-a, -b], [a, -b], [a, b], [-a, b]] as V2[]).map(([i, j]): V2 => [c[0] + ex[0] * i + ez[0] * j, c[1] + ex[1] * i + ez[1] * j])
    out.push({ id: p.id, n: 'up', d: y1, t0: 0, t1: 0, y0: 0, y1: 0, plan })
  } else if (p.kind === 'wall') {
    const len = Math.hypot(p.to[0] - p.from[0], p.to[1] - p.from[1])
    const along: V2 = [(p.to[0] - p.from[0]) / len, (p.to[1] - p.from[1]) / len]
    const c: V2 = [(p.from[0] + p.to[0]) / 2, (p.from[1] + p.to[1]) / 2]
    for (const k of [1, -1]) side([-along[1] * k, along[0] * k], c, len / 2, p.thick / 2, 0, p.height)
  }
  return out
}
/** do two convex plan quads overlap by more than a sliver */
function quadsOverlap(a: V2[], b: V2[]) {
  const inner = (q: V2[]) => {
    const c: V2 = [q.reduce((s, p) => s + p[0], 0) / q.length, q.reduce((s, p) => s + p[1], 0) / q.length]
    return [c, ...q.map(([x, z]): V2 => [x + (c[0] - x) * 0.05, z + (c[1] - z) * 0.05])]
  }
  return inner(a).some(([x, z]) => polyDist(b, x, z) < -0.05) || inner(b).some(([x, z]) => polyDist(a, x, z) < -0.05)
}
/** flush: no two solids' faces lie in one plane facing the same way where they overlap (they flicker from afar);
 *  faces back to back (blocks butting) and faces meeting only along an edge are fine */
export function flushFaces(parts: Part[]): string[] {
  const faces = parts.flatMap(facesOf)
  const out: string[] = []
  for (let i = 0; i < faces.length; i++)
    for (let j = i + 1; j < faces.length; j++) {
      const a = faces[i]!
      const b = faces[j]!
      if (a.id === b.id || Math.abs(a.d - b.d) > 0.03) continue
      if (a.n === 'up' || b.n === 'up') {
        if (a.n === 'up' && b.n === 'up' && quadsOverlap(a.plan!, b.plan!)) out.push(`flush: ${a.id}'s and ${b.id}'s tops lie flush at ${a.d.toFixed(2)} m`)
        continue
      }
      if (a.n[0] * b.n[0] + a.n[1] * b.n[1] < 0.999) continue
      const t = Math.min(a.t1, b.t1) - Math.max(a.t0, b.t0)
      const y = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)
      if (t > 0.05 && y > 0.05) out.push(`flush: ${a.id} and ${b.id} have faces flush in one plane (${t.toFixed(2)} × ${y.toFixed(2)} m)`)
    }
  return out
}

/** kerb: the Casa Rosa's walk runs to the main walk's kerb (its south corners within 0.15 m of it) and no part stands
 *  on the road (every other part's plan stays north of the kerb) */
export function kerbMeets(parts: Part[]): string[] {
  const out: string[] = []
  const walk = parts.find((p): p is Deck => p.id === 'casa-walk' && p.kind === 'deck')
  if (!walk) return out
  const south = [...walk.outline].sort((a, b) => b[1] - a[1]).slice(0, 2)
  for (const [x, z] of south) {
    const gap = kerbZ(x) - z
    if (Math.abs(gap) > 0.15) out.push(`kerb: the walk ends ${gap.toFixed(2)} m ${gap > 0 ? 'short of' : 'past'} the main walk's kerb at (${x.toFixed(1)}, ${z.toFixed(1)})`)
  }
  for (const p of parts) {
    if (p === walk) continue
    const pts: V2[] = p.kind === 'deck' ? p.outline : p.kind === 'box' ? facesOf(p).find((q) => q.n === 'up')!.plan! : []
    for (const [x, z] of pts) {
      const r = roadZ(x)
      if (r !== undefined && z > r - KERB + 0.05) {
        out.push(`kerb: ${p.id} reaches onto the main walk at (${x.toFixed(1)}, ${z.toFixed(1)})`)
        break
      }
    }
  }
  return out
}
/** paving: the plaza meets the Archivo's north face along its length (no lawn between), the apron takes the steps'
 *  foot, and the Casa Rosa's walk takes its steps' foot */
export function pavingMeets(parts: Part[]): string[] {
  const out: string[] = []
  const deck = (id: string) => parts.find((p): p is Deck => p.id === id && p.kind === 'deck')
  const on = (d: Deck | undefined, [x, z]: V2) => !!d && polyDist(d.outline, x, z) < -0.05
  const plaza = deck('archivo-plaza')
  for (const u of [-21, -14, -7, 7, 14, 21]) {
    const q = ARCHIVO.at(u, A.v0 - BASE.out - 0.1)
    if (!on(plaza, q)) out.push(`paving: the plaza stops short of the Archivo's north face at u ${u} (${q[0].toFixed(1)}, ${q[1].toFixed(1)})`)
  }
  for (const [id, stair] of [['archivo-apron', 'archivo-steps'], ['casa-walk', 'casa-steps']] as const) {
    const s = parts.find((p): p is Stair => p.id === stair && p.kind === 'stair')
    if (!s) continue
    const ends: V2[] = [-0.4, 0.4].map((k) => {
      const dx = s.to[0] - s.from[0]
      const dz = s.to[2] - s.from[2]
      const l = Math.hypot(dx, dz)
      return [s.from[0] - (dz / l) * k * s.width, s.from[2] + (dx / l) * k * s.width] as V2
    })
    if (!ends.every((q) => on(deck(id), q))) out.push(`paving: ${stair}'s foot isn't on ${id}`)
  }
  return out
}

/** drainpipes (round 3, the user: nothing ending in the air): every pipe hangs from a hopper head (its head inside a
 *  vessel whose id says hopper) whose back is set 1–5 cm into the block it drains (the wall, the lintel), stands in a
 *  shoe (its foot inside a vessel whose id says shoe) resting on the paving (on a deck's top, inside its outline), and
 *  between them runs clear of every block by 2 cm or more (the walls, the basement's plinth, the piers) */
export function pipesMeet(parts: Part[]): string[] {
  const out: string[] = []
  const vessels = parts.filter((p): p is Vessel => p.kind === 'vessel')
  const boxes = parts.filter((p): p is Box => p.kind === 'box')
  const decks = parts.filter((p): p is Deck => p.kind === 'deck')
  const f = ARCHIVO
  const dirs: V3[] = [[f.u[0], 0, f.u[1]], [-f.u[0], 0, -f.u[1]], [f.v[0], 0, f.v[1]], [-f.v[0], 0, -f.v[1]]]
  for (const p of parts) {
    if (p.kind !== 'pipe' || p.closed) continue
    const [a, b] = [p.points[0]!, p.points[p.points.length - 1]!]
    const [head, foot] = a[1] > b[1] ? [a, b] : [b, a]
    const hop = vessels.find((v) => /hopper$/.test(v.id) && distanceTo(v, head) === 0)
    if (!hop) out.push(`pipes: ${p.id}'s head isn't in a hopper`)
    else {
      const top = hop.profile.reduce((m, [, y]) => Math.max(m, y), 0)
      const r = hop.profile.reduce((m, [x]) => Math.max(m, x), 0) * Math.cos(Math.PI / 4)
      const at = (d: V3, k: number): V3 => [hop.at[0] + d[0] * k, hop.at[1] + top - 0.02, hop.at[2] + d[2] * k]
      const inWall = (q: V3) => boxes.some((o) => distanceTo(o, q) === 0)
      if (!dirs.some((d) => inWall(at(d, r - 0.01)) && !inWall(at(d, r - 0.05)))) out.push(`pipes: ${hop.id}'s back isn't set 1–5 cm into a wall`)
    }
    const sh = vessels.find((v) => /shoe$/.test(v.id) && distanceTo(v, foot) === 0)
    if (!sh) out.push(`pipes: ${p.id}'s foot isn't in a shoe`)
    else if (!decks.some((d) => Math.abs(d.y - sh.at[1]) < 0.005 && polyDist(d.outline, sh.at[0], sh.at[2]) < -0.05)) out.push(`pipes: ${sh.id} doesn't rest on the paving`)
    const L = Math.hypot(head[0] - foot[0], head[1] - foot[1], head[2] - foot[2])
    for (let t = 0.5; t < L - 0.5; t += 0.25) {
      const q: V3 = [head[0] + ((foot[0] - head[0]) * t) / L, head[1] + ((foot[1] - head[1]) * t) / L, head[2] + ((foot[2] - head[2]) * t) / L]
      const o = boxes.find((o) => distanceTo(o, q) < p.r + 0.02)
      if (o) {
        out.push(`pipes: ${p.id} runs within 2 cm of ${o.id} at ${q[1].toFixed(1)} m`)
        break
      }
    }
  }
  return out
}

/** the parts the silhouette can't do without */
const REQUIRED = [
  'casa', 'casa-wing', 'casa-plinth', 'casa-annex', 'casa-roof-n-a', 'casa-roof-sw-a', 'casa-roof-se-a', 'casa-roof-wing', 'casa-porch', 'casa-porch-roof', 'casa-steps', 'casa-walk',
  'archivo', 'archivo-wing-w', 'archivo-wing-e', 'archivo-roof', 'archivo-bay', 'archivo-pier-w', 'archivo-pier-e', 'archivo-lintel', 'archivo-clock', 'archivo-landing', 'archivo-doors', 'archivo-steps', 'archivo-skylight',
  'archivo-plaza', 'archivo-well',
]

/** the landmark's spec for the kit's checkBlueprint: all seven groups, its site (the Casa Rosa's wing to the Archivo's
 *  plaza, the plaza's north tip to the walk's kerb), its own rules, and no flush floors */
export const SPEC: BlueprintSpec = {
  groups: GROUPS,
  required: REQUIRED,
  site: { x: [-80, 65], z: [-45, 40] },
  crossings: [],
  rules: [flushFaces, kerbMeets, pavingMeets, pipesMeet],
  coplanar: true,
}

/** the landmark's blueprint problems (the kit's checkBlueprint with SPEC): an empty list, or it isn't shown */
export const checkBlueprint = (parts: Part[] = PARTS) => checkKit(parts, SPEC)
