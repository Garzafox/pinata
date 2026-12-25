// PROTOTYPE — the Auditorio Carlos Prieto and the Escuela Adolfo Prieto (CONARTE), one landmark with the Explanada Carlos
// Prieto between them and the fountain garden east of the school: plain, typed data (no three.js), every part of
// docs/reference/places/fundidora/prieto-anatomy.md at real scale for its styles to build on. Tier L, walked round only
// (the user, 2026-09-29): the buildings are solid; the Explanada, the school's forecourt, its steps and ramp, and the
// garden's walks are walkable. Metres; the origin is ./info.ts ORIGIN (the two footprints' combined centroid, park
// (144.0, −46.8)), ground at y = 0, north −z, east +x; each building is laid out in its own frame (info SCHOOL, AUD: u
// along its long side, v across it, from its OSM centroid).
//
// ORIENTATION, and the evidence for it
// - THE SCHOOL (OSM way 695977672, 64.8 × 38.7 m, its long sides at bearing 85.2°) has its entrance on its EAST end:
//   - the drone photo (w03) looks south-west from the north-east (Nave Lewis and its Domo left of centre, the Sierra
//     Madre behind): the entrance front recedes to the left (south) and the long north side steeply to the right (west);
//   - the entrance front is 17 bays wide (w01, w02: ~2.3 m bays), so it's the 38.7 m end, not a long side;
//   - the courtyard's gabled roof runs away from the entrance front (w03) and its ridge runs east-west on the
//     satellite: the entrance front is square to it;
//   - light: w01 (12 Oct, 15:34, the sun in the south-west) has the front in shade; w02 (21 Jul, 12:25, the sun high in
//     the east) has it lit.
//   The front faces the paved forecourt (the Explanada's arm down the school's east side) and the fountain garden.
// - The school's section: two storeys to a flat parapet (~9.8 m, w01) round a courtyard (w05: two-storey galleries on
//   red columns); the flat roof is red (the satellite, w03); the courtyard is roofed by a pale gabled sheet roof whose
//   eaves sit on the flat roof, its gable ends open on a steel truss (w03), its ridge ~4 m over the flat roof (w03). The
//   satellite puts that roof's edges 6 m in from the north and south faces, ~5.6 m from the east and only ~2 m from the
//   west (the west end is dark on the satellite: [?]).
// - THE AUDITORIO (OSM way 431291264, 51.1 m along bearing 84.4°; the satellite shows ~22 m across where OSM has 18) has
//   its entrance on its WEST end, onto the Explanada (the park's plaza, the Fuente Obreros del Acero in it):
//   - the El Norte photo (w04) shows a ~22 m white Art Déco front: a two-storey block (three small upper windows), a
//     pylon with a relief panel over two tall windows, a recessed porch under a flat lintel, a second pylon, a low end.
//     That fits the 22 m west end (not a 51 m long side), and the paved, tree-shaded forecourt is the Explanada's;
//   - the satellite: a tall pale gabled hall in the middle (its ridge east-west: the north slope grey, the south slope
//     white), red-roofed lower blocks west (the foyer: the porch's white lintel at its west edge), east (backstage) and
//     along the south (a one-storey range with rooftop plant);
//   - the interior photo (w05, El Norte) looks from the stage to a balcony under a gabled ceiling on arched steel
//     trusses: the stage east, the balcony over the foyer west.
// - THE GROUNDS (the satellite, park.json's plaza ring, fence and paths): the Explanada's grid paving from 1 m inside
//   the fence (Av. Madero, gate A4 under its canopy) south to the school's north face, from the parking lot (its
//   carports are the park's) east to the auditorio's west front, and its arm down the school's east side to the two
//   footways south; the Fuente Obreros del Acero (a diamond basin, a sculpture on a pedestal) in it; the fountain garden
//   east of the forecourt, its walks diagonal to the diamond basin at its middle (both basins are turned alike, their
//   sides at bearings 39.5° and 129.5°). Lawn and trees stay the park's.
// - Not here: gate A4's canopy (Acceso 4, the park's canopy building 579371871) and the fence; the parking lot and its
//   carport rows west of the Explanada; the two small grey-roofed buildings south of the garden (not in OSM); the
//   semicircular bench by the fence and the planter along it (props, later).
//
// CONNECTION: every part reaches the ground through parts it touches; the kit's checkBlueprint (../kit/check.ts, with
// SPEC at the end) proves it, with this landmark's own rules: no two solids' faces flush in one plane (they flicker),
// the paving stays 1 m inside the park's fence and clear of the gate, and it meets the buildings and the garden's walks.
import { type BlueprintSpec, checkBlueprint as checkKit } from '../kit/check'
import { polyDist } from '../kit/geometry'
import type { Box, Deck, Group, Hall, Part, Role, Sign, Slope, Stair, V2, V3, Vessel, Wall } from '../kit/parts'
import { AUD, type Frame, SCHOOL, dirOf, park, yawZ } from './info'

/** the landmark's groups (the anatomy's parts) */
export type PrietoGroup = 'S1' | 'S2' | 'S3' | 'A1' | 'A2' | 'A3' | 'G1' | 'G2'
export const GROUPS: Record<PrietoGroup, string> = {
  S1: 'the school\'s block: its two storeys to the parapet, the cream plinth, the red flat roof, the north porch',
  S2: 'the school\'s courtyard roof (the pale gable over the courtyard) and the rooftop plant',
  S3: 'the school\'s east entrance: the fretwork portal, the doors, the landing, steps and ramp, the lettering',
  A1: 'the auditorio\'s hall: the tall gabled hall',
  A2: 'the auditorio\'s lower blocks: the foyer (its two-storey north end), the south range, the backstage block, their red roofs and plant',
  A3: 'the auditorio\'s west front: the two relief pylons, the porch and its lintel',
  G1: 'the Explanada Carlos Prieto: its paving and the Fuente Obreros del Acero',
  G2: 'the fountain garden east of the school: its walks and its fountain',
}

// ── dimensions (metres) ───────────────────────────────────────────────────────────────────────────────────────────

/** the school: OSM's footprint, the parapet's top (w01: two storeys, ~10 m), the plinth, the flat roof 6 cm over the
 *  block's top, inset from its faces (the parapet reads as a white rim round it) */
const S_LEN = 64.8
const S_WID = 38.7
const S_H = 9.8
const PLINTH_H = 1.12
const PLINTH_OUT = 0.1
const ROOF = 0.06
const PARAPET = 0.3
/** the courtyard roof (the satellite, rectified: its edges along u and v), its eaves' upstand and its rise (w03) */
const COURT = { u0: -30.4, u1: 26.8, v0: -13.3, v1: 13.5, eaves: 0.5, rise: 4.2 }
/** the entrance on the east face: the portal (w01: ~6.6 m wide, 5.6 m tall, 0.35 m proud), its doors, the floor inside
 *  0.6 m up (four steps), the ramp along the face to the north (w01, w02) */
const PORTAL = { w: 6.6, h: 5.6, out: 0.35, into: 0.2 }
const DOORS = { w: 3.8, h: 3.0 }
const FLOOR = 0.6
const LANDING = 1.6
const STEPS = 1.85
const RAMP = { w: 1.5, len: 6, foot: 0.16 }

/** the auditorio (u from its centroid along its long side, v across): its north and south faces (the satellite's
 *  22 m), the foyer's depth and heights, the porch between the pylons, the hall, the south range, the backstage block */
const A_N = -10.8
const A_S = 11.2
const A_W = -25.5
const A_E = 25.5
const FOYER_E = -14.02
const FOYER_H = 7.2
const UPPER = { u1: -18, v1: -4.3, h: 9.4 }
const PYLON = { out: 0.4, into: 0.3, h: 9.8, n: [-4.7, 0.3] as V2, s: [5.4, 9.0] as V2 }
const PORCH = { v0: 0, v1: 5.7, back: -23, lintel: 4.8 }
const HALL = { u0: -14.3, u1: 14.3, v0: -10.7, v1: 3.7, eaves: 9.5, ridge: 12.6 }
const SOUTH = { v0: 3.4, h: 5.5 }
const EAST = { u0: 14, h: 7.0 }

/** paving tops (10 cm over the ground), the garden's walks 6 cm over the paving they lap onto */
const PAVE = 0.1
const WALK = PAVE + 0.06

/** the massing's tints */
const PAINT = {
  /** the school's white walls and cream plinth (w01, w02) */
  school: '#efe9da',
  plinth: '#e2d2a3',
  /** the red flat roofs (the satellite, w03) */
  roof: '#b5553c',
  /** the courtyard's pale sheet roof */
  court: '#d3d7d5',
  /** the portal's fretwork frame, the doors' dark glass */
  portal: '#f4f0e6',
  doors: '#3b4044',
  letters: '#4a4946',
  /** the auditorio's white Art Déco walls, its hall's pale sheet roof */
  aud: '#f2efe6',
  hall: '#e6e7e2',
  plant: '#9ea2a3',
  /** the Explanada's pale concrete (a grid of squares framed by terracotta bands, the style's to paint), the walks */
  plaza: '#d8d2c6',
  walk: '#d0c7b5',
  rim: '#cfc9bd',
  water: '#7eaac0',
  bronze: '#7a5a3a',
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
/** a flat roof: 6 cm over its block's top, 6 cm thick (it sits on it) */
const roof = (id: string, group: Group, outline: V2[], top: number) => paint(floor(id, group, 'rust', outline, top + ROOF, ROOF), PAINT.roof)

// ── S1–S3 · the school ────────────────────────────────────────────────────────────────────────────────────────────

function school(): Part[] {
  const f = SCHOOL
  const u = S_LEN / 2
  const v = S_WID / 2
  const out: Part[] = [
    paint(block(f, 'school', 'S1', 'white', -u, u, -v, v, S_H), PAINT.school),
    paint(block(f, 'school-plinth', 'S1', 'concrete', -u - PLINTH_OUT, u + PLINTH_OUT, -v - PLINTH_OUT, v + PLINTH_OUT, PLINTH_H), PAINT.plinth),
    roof('school-roof', 'S1', rect(f, -u + PARAPET, u - PARAPET, -v + PARAPET, v - PARAPET), S_H),
    // the little red-roofed porch on the north face by the east end (w03)
    paint(block(f, 'school-porch-n', 'S1', 'rust', 24, 28, -v - 2.8, -v + 0.3, 3.2), PAINT.roof),
  ]
  // S2: the courtyard's gable, standing on the flat roof (an overhang carried by the block: its id says canopy)
  const court: Hall = {
    kind: 'hall', id: 'school-court-canopy', group: 'S2', role: 'grey', at: f.at((COURT.u0 + COURT.u1) / 2, (COURT.v0 + COURT.v1) / 2), base: S_H + ROOF,
    yaw: f.yawLong, length: COURT.u1 - COURT.u0, width: COURT.v1 - COURT.v0, eaves: COURT.eaves, ridge: COURT.eaves + COURT.rise,
  }
  out.push(paint(court, PAINT.court))
  // the rooftop plant in a row along each side of it (the satellite; w03's row of units along the north)
  const units: [string, number, number][] = [
    ['n1', -20, -15.2], ['n2', -8, -15.2], ['n3', 4, -15.2], ['n4', 16, -15.2],
    ['s1', -6, 15.4], ['s2', 8, 15.4], ['s3', 22, 15.4],
  ]
  for (const [k, a, b] of units) out.push(paint(block(f, `school-plant-${k}`, 'S2', 'steel', a - 1.1, a + 1.1, b - 0.7, b + 0.7, 1.1, S_H + ROOF), PAINT.plant))
  // S3: the east entrance (u = +u): the portal proud of the face, the doors 6 cm proud of it, the floor inside the
  // doors 0.6 m up, four steps down to the forecourt, the ramp down along the face to the north
  const face = u
  const fr = face + PORTAL.out
  out.push(
    paint(block(f, 'school-portal', 'S3', 'concrete', face - PORTAL.into, fr, -PORTAL.w / 2, PORTAL.w / 2, PORTAL.h), PAINT.portal),
    paint(block(f, 'school-doors', 'S3', 'glass', fr, fr + 0.06, -DOORS.w / 2, DOORS.w / 2, DOORS.h, FLOOR), PAINT.doors),
    paint(floor('school-landing', 'S3', 'concrete', rect(f, fr, fr + LANDING, -PORTAL.w / 2, PORTAL.w / 2), FLOOR), PAINT.portal),
  )
  const steps: Stair = { kind: 'stair', id: 'school-steps', group: 'S3', role: 'concrete', from: f.at3(fr + LANDING + STEPS, PAVE, 0), to: f.at3(fr + LANDING, FLOOR, 0), width: PORTAL.w - 0.6, rails: false }
  out.push(paint(steps, PAINT.portal))
  // the ramp: 3 cm off the plinth and off the landing's north edge, down to the north, 1:12
  const r0 = face + PLINTH_OUT + 0.03
  const r1 = r0 + RAMP.w
  const n0 = -PORTAL.w / 2 - 0.03
  const n1 = n0 - RAMP.len
  const ramp: Slope = {
    kind: 'slope', id: 'school-ramp', group: 'S3', role: 'concrete', outline: rect(f, r0, r1, n1, n0),
    plane: [f.at3(r0, FLOOR, n0), f.at3(r1, FLOOR, n0), f.at3(r0, RAMP.foot, n1)], holes: [],
  }
  out.push(paint(ramp, PAINT.portal))
  // the lettering (w01): ESCUELAS in the parapet band, "ADOLFO PRIETO" over the portal
  const east = yawZ(f.u)
  const letters: Sign[] = [
    { kind: 'sign', id: 'sign-escuelas', group: 'S3', role: 'white', text: 'ESCUELAS', at: f.at3(face, 8.85, 0), yaw: east, size: [4.4, 0.7] },
    { kind: 'sign', id: 'sign-adolfo-prieto', group: 'S3', role: 'white', text: '“ADOLFO PRIETO”', at: f.at3(face, 6.15, 0), yaw: east, size: [6.6, 0.6] },
  ]
  for (const s of letters) out.push(paint(s, PAINT.letters))
  return out
}

// ── A1–A3 · the auditorio ─────────────────────────────────────────────────────────────────────────────────────────

function auditorio(): Part[] {
  const f = AUD
  const out: Part[] = []
  // A1: the hall, its gable along u (the satellite's ridge), its north wall 10 cm in from the blocks' north faces
  const hall: Hall = {
    kind: 'hall', id: 'aud-hall', group: 'A1', role: 'white', at: f.at((HALL.u0 + HALL.u1) / 2, (HALL.v0 + HALL.v1) / 2),
    yaw: f.yawLong, length: HALL.u1 - HALL.u0, width: HALL.v1 - HALL.v0, eaves: HALL.eaves, ridge: HALL.ridge,
  }
  out.push(paint(hall, PAINT.hall))
  // A2: the foyer (north of the porch, the porch's back, south of it), its two-storey north end, the south range, the
  // backstage block; the pieces at one height meet edge to edge (a roof covers the joints), the hall laps 0.3 m into them
  out.push(
    paint(block(f, 'aud-foyer-n', 'A2', 'white', A_W, FOYER_E, A_N, PORCH.v0, FOYER_H), PAINT.aud),
    paint(block(f, 'aud-porch-back', 'A2', 'white', PORCH.back, FOYER_E, PORCH.v0, PORCH.v1, FOYER_H), PAINT.aud),
    paint(block(f, 'aud-foyer-s', 'A2', 'white', A_W, FOYER_E, PORCH.v1, A_S, FOYER_H), PAINT.aud),
    paint(block(f, 'aud-foyer-upper', 'A2', 'white', A_W, UPPER.u1, A_N, UPPER.v1, UPPER.h - FOYER_H, FOYER_H), PAINT.aud),
    paint(block(f, 'aud-south', 'A2', 'white', FOYER_E, A_E, SOUTH.v0, A_S, SOUTH.h), PAINT.aud),
    paint(block(f, 'aud-east', 'A2', 'white', EAST.u0, A_E, A_N, SOUTH.v0, EAST.h), PAINT.aud),
    // the red roofs, inset from the outer faces, meeting the hall's walls and the upper block
    roof('aud-foyer-roof', 'A2', [f.at(UPPER.u1, A_N + PARAPET), f.at(HALL.u0, A_N + PARAPET), f.at(HALL.u0, A_S - PARAPET), f.at(A_W + PARAPET, A_S - PARAPET), f.at(A_W + PARAPET, UPPER.v1), f.at(UPPER.u1, UPPER.v1)], FOYER_H),
    roof('aud-upper-roof', 'A2', rect(f, A_W + PARAPET, UPPER.u1 - PARAPET, A_N + PARAPET, UPPER.v1 - PARAPET), UPPER.h),
    roof('aud-south-roof', 'A2', rect(f, FOYER_E, A_E - PARAPET, HALL.v1, A_S - PARAPET), SOUTH.h),
    roof('aud-east-roof', 'A2', rect(f, HALL.u1, A_E - PARAPET, A_N + PARAPET, SOUTH.v0), EAST.h),
  )
  for (const [k, a] of [[1, 0], [2, 6], [3, 12]] as const) out.push(paint(block(f, `aud-plant-${k}`, 'A2', 'steel', a - 1.2, a + 1.2, 6.4, 8.2, 1.2, SOUTH.h + ROOF), PAINT.plant))
  // A3: the west front: the relief pylons proud of it (w04), the porch's lintel spanning between them over the porch
  const pw = A_W - PYLON.out
  const pe = A_W + PYLON.into
  out.push(
    paint(block(f, 'aud-pylon-n', 'A3', 'white', pw, pe, PYLON.n[0], PYLON.n[1], PYLON.h), PAINT.aud),
    paint(block(f, 'aud-pylon-s', 'A3', 'white', pw, pe, PYLON.s[0], PYLON.s[1], PYLON.h), PAINT.aud),
    paint(block(f, 'aud-porch-lintel', 'A3', 'white', A_W, PORCH.back, PORCH.v0, PORCH.v1, FOYER_H - PORCH.lintel, PORCH.lintel), PAINT.aud),
    // the dark double doors at the back of the porch (w04), 6 cm proud of its wall
    paint(block(f, 'aud-doors', 'A3', 'glass', PORCH.back - 0.06, PORCH.back, 1.4, 4.3, 3.1, PAVE), PAINT.doors),
  )
  return out
}

// ── G1–G2 · the grounds ───────────────────────────────────────────────────────────────────────────────────────────

/** the park's fence along Av. Madero here (park.json `fence`, park x, z): the paving stops 1 m inside it (south) */
export const FENCE: V2[] = ([[117.1, -119.4], [159.1, -123.1], [192, -125.9], [246.2, -130.6]] as V2[]).map(park)
/** gate A4's canopy (the park's canopy building 579371871, Acceso 4): nothing but the paving under it */
export const GATE: V2[] = ([[171.6, -112.6], [172.3, -102.9], [150.5, -101.5], [149.8, -111.1]] as V2[]).map(park)

/** the Explanada's paving: the park's plaza ring (park.json), its north edge 1 m inside the fence, its east edge run to
 *  the auditorio's west front (into the porch) and its edges along the school tucked 0.3 m under its plinth */
function explanada(): V2[] {
  const P = (x: number, z: number) => park([x, z])
  const a = (u: number, v: number) => AUD.at(u, v)
  const s = (u: number, v: number) => SCHOOL.at(u, v)
  const tuck = S_LEN / 2 - PARAPET
  // where the school's north face (tucked) meets the parking lot's east edge, x = 127.2
  const uNorth = (127.2 - 144.0 - (SCHOOL.centre[0] + SCHOOL.v[0] * -(S_WID / 2 - PARAPET))) / SCHOOL.u[0]
  const under = A_W + PARAPET
  return [
    P(117.2, -118.4), P(159.2, -122.1), P(188.4, -124.6), P(179.3, -111.6),
    a(under, A_N - 0.3), a(under, PORCH.v0), a(PORCH.back + PARAPET, PORCH.v0), a(PORCH.back + PARAPET, PORCH.v1), a(under, PORCH.v1), a(under, A_S + 0.3),
    P(179.1, -19.6), s(tuck, S_WID / 2 - 1.4), s(tuck, -S_WID / 2 + PARAPET), s(uNorth, -S_WID / 2 + PARAPET),
    P(127.2, -56.7), P(122.8, -113.9), P(117.1, -113.5),
  ]
}

/** a diamond basin: its rim walls round a square turned to `bearing` (the side), the water 6 cm under the rims; the
 *  walls on two opposite sides run the full length, the other two butt between them (no two overlap flush) */
function basin(id: string, group: Group, centre: V2, bearing: number, half: number, rimH: number, t: number): Part[] {
  const e1 = dirOf(bearing)
  const e2 = dirOf(bearing - 90)
  const at = (a: number, b: number): V2 => [centre[0] + e1[0] * a + e2[0] * b, centre[1] + e1[1] * a + e2[1] * b]
  const c = half + t / 2
  const wall = (k: string, from: V2, to: V2): Wall => paint({ kind: 'wall', id: `${id}-rim-${k}`, group, role: 'concrete', from, to, height: rimH, thick: t, rail: 0 }, PAINT.rim)
  return [
    wall('a', at(-c - t / 2, -c), at(c + t / 2, -c)),
    wall('b', at(-c - t / 2, c), at(c + t / 2, c)),
    wall('c', at(-c, -half), at(-c, half)),
    wall('d', at(c, -half), at(c, half)),
    paint(floor(`water-${id}`, group, 'glass', [at(-half, -half), at(half, -half), at(half, half), at(-half, half)], rimH - 0.06, rimH - 0.06 - PAVE), PAINT.water),
  ]
}

/** the two basins (park.json's water rings: 8 m squares, their sides at bearings 39.5° and 129.5°) */
const OBREROS: V2 = park([143.08, -84.13])
const GARDEN: V2 = park([198.7, -41.98])
const BASIN_BEARING = 129.5
/** the garden's walks: 2.5 m wide, out from the paved apron round the basin, square to its sides (the satellite) */
const APRON = 6.65
const ARM_W = 2.5
const ARMS = { nw: 23, se: 19, ne: 14, sw: 14 }

function grounds(): Part[] {
  const out: Part[] = [paint(floor('plaza', 'G1', 'concrete', explanada(), PAVE), PAINT.plaza)]
  // the Fuente Obreros del Acero: the basin with a wide seat-rim, the sculpture on its pedestal in the middle
  out.push(...basin('obreros', 'G1', OBREROS, BASIN_BEARING, 4.0, 0.6, 0.6))
  const statue: Vessel = {
    kind: 'vessel', id: 'obreros-statue', group: 'G1', role: 'steel', at: [OBREROS[0], 0, OBREROS[1]], sides: 8,
    profile: [[1.5, 0], [1.5, 1.0], [0.9, 1.0], [0.9, 2.4], [0.55, 2.4], [0.55, 4.4], [0.25, 4.9], [0, 4.9]],
  }
  out.push(paint(statue, PAINT.bronze))
  // G2: the garden's walks (one sheet: the apron and its four arms, 6 cm over the paving where the north-west arm laps
  // onto the forecourt), the fountain in the middle with a low jet bowl
  const e1 = dirOf(BASIN_BEARING)
  const e2 = dirOf(BASIN_BEARING - 90)
  const g = (a: number, b: number): V2 => [GARDEN[0] + e1[0] * a + e2[0] * b, GARDEN[1] + e1[1] * a + e2[1] * b]
  const h = APRON
  const w = ARM_W / 2
  // round the apron from its (−a, −b) corner: each side, with its arm out from its middle
  const walks: V2[] = [
    g(-h, -h), g(-w, -h), g(-w, -h - ARMS.sw), g(w, -h - ARMS.sw), g(w, -h),
    g(h, -h), g(h, -w), g(h + ARMS.se, -w), g(h + ARMS.se, w), g(h, w),
    g(h, h), g(w, h), g(w, h + ARMS.ne), g(-w, h + ARMS.ne), g(-w, h),
    g(-h, h), g(-h, w), g(-h - ARMS.nw, w), g(-h - ARMS.nw, -w), g(-h, -w),
  ]
  out.push(paint(floor('garden-walks', 'G2', 'concrete', walks, WALK), PAINT.walk))
  out.push(...basin('garden', 'G2', GARDEN, BASIN_BEARING, 4.05, 0.55, 0.45))
  const jet: Vessel = { kind: 'vessel', id: 'garden-jet', group: 'G2', role: 'concrete', at: [GARDEN[0], 0, GARDEN[1]], sides: 8, profile: [[0.8, 0], [0.8, 0.8], [0.3, 0.8], [0.3, 1.5], [0, 1.5]] }
  out.push(paint(jet, PAINT.rim))
  return out
}

export const PARTS: Part[] = [...school(), ...auditorio(), ...grounds()]

// ── the landmark's own rules ──────────────────────────────────────────────────────────────────────────────────────

type Face = { id: string; n: V2 | 'up'; d: number; t0: number; t1: number; y0: number; y1: number; plan?: V2[] }
/** the flat faces of the solids whose faces can meet another's in one plane: a box's four sides and its top, a plain
 *  hall's walls (to its eaves), a wall's two sides */
function facesOf(p: Part): Face[] {
  const out: Face[] = []
  const side = (n: V2, c: V2, half: number, off: number, y0: number, y1: number) => {
    const t: V2 = [-n[1], n[0]]
    const m = c[0] * t[0] + c[1] * t[1]
    out.push({ id: p.id, n, d: c[0] * n[0] + c[1] * n[1] + off, t0: m - half, t1: m + half, y0, y1 })
  }
  const four = (c: V2, yaw: number, sx: number, sz: number, y0: number, y1: number) => {
    const ex: V2 = [Math.cos(yaw), -Math.sin(yaw)]
    const ez: V2 = [Math.sin(yaw), Math.cos(yaw)]
    for (const k of [1, -1]) {
      side([ex[0] * k, ex[1] * k], c, sz / 2, sx / 2, y0, y1)
      side([ez[0] * k, ez[1] * k], c, sx / 2, sz / 2, y0, y1)
    }
    return [ex, ez] as const
  }
  if (p.kind === 'box') {
    const c: V2 = [p.at[0], p.at[2]]
    const [ex, ez] = four(c, p.yaw ?? 0, p.size[0], p.size[2], p.at[1], p.at[1] + p.size[1])
    const [a, b] = [p.size[0] / 2, p.size[2] / 2]
    const plan = ([[-a, -b], [a, -b], [a, b], [-a, b]] as V2[]).map(([i, j]): V2 => [c[0] + ex[0] * i + ez[0] * j, c[1] + ex[1] * i + ez[1] * j])
    out.push({ id: p.id, n: 'up', d: p.at[1] + p.size[1], t0: 0, t1: 0, y0: 0, y1: 0, plan })
  } else if (p.kind === 'hall' && !p.section) {
    four(p.at, p.yaw, p.width, p.length, p.base ?? 0, (p.base ?? 0) + p.eaves)
  } else if (p.kind === 'wall') {
    const len = Math.hypot(p.to[0] - p.from[0], p.to[1] - p.from[1])
    const along: V2 = [(p.to[0] - p.from[0]) / len, (p.to[1] - p.from[1]) / len]
    const c: V2 = [(p.from[0] + p.to[0]) / 2, (p.from[1] + p.to[1]) / 2]
    for (const k of [1, -1]) side([-along[1] * k, along[0] * k], c, len / 2, p.thick / 2, 0, p.height)
  }
  return out
}
/** do two convex plan quads overlap by more than a sliver (a point of one inside the other, or their centres) */
function quadsOverlap(a: V2[], b: V2[]) {
  const inner = (q: V2[]) => {
    const c: V2 = [q.reduce((s, p) => s + p[0], 0) / q.length, q.reduce((s, p) => s + p[1], 0) / q.length]
    return [c, ...q.map(([x, z]): V2 => [x + (c[0] - x) * 0.05, z + (c[1] - z) * 0.05])]
  }
  return inner(a).some(([x, z]) => polyDist(b, x, z) < -0.05) || inner(b).some(([x, z]) => polyDist(a, x, z) < -0.05)
}
/** flush: no two solids' faces lie in one plane facing the same way where they overlap (the doc's "nothing touching
 *  sits flush in one plane": they flicker from afar); faces back to back (blocks butting) are fine */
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

/** the fence's z at x (a polyline running east), or undefined past its ends */
function fenceZ(x: number): number | undefined {
  for (let k = 0; k + 1 < FENCE.length; k++) {
    const [x0, z0] = FENCE[k]!
    const [x1, z1] = FENCE[k + 1]!
    if (x >= x0 && x <= x1) return z0 + ((z1 - z0) * (x - x0)) / (x1 - x0)
  }
  return undefined
}
/** the plan points a part stands on (a deck's or a slope's outline; otherwise its plan bounds' corners) */
function planPoints(p: Part): V2[] {
  if (p.kind === 'deck' || p.kind === 'slope') return p.outline
  const f = facesOf(p)
  const top = f.find((q) => q.n === 'up')
  if (top?.plan) return top.plan
  if (p.kind === 'wall') return [p.from, p.to]
  if (p.kind === 'hall') return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
    const ex: V2 = [Math.cos(p.yaw), -Math.sin(p.yaw)]
    const ez: V2 = [Math.sin(p.yaw), Math.cos(p.yaw)]
    return [p.at[0] + (ex[0] * i! * p.width) / 2 + (ez[0] * j! * p.length) / 2, p.at[1] + (ex[1] * i! * p.width) / 2 + (ez[1] * j! * p.length) / 2] as V2
  })
  if ('at' in p && Array.isArray(p.at) && p.at.length === 3) return [[p.at[0], p.at[2]]]
  if (p.kind === 'stair') return [[p.from[0], p.from[2]], [p.to[0], p.to[2]]]
  return []
}
/** fence: every part stands 1 m or more inside the park's fence (the paving stops 1 m short of it, §3.8) */
export function insideFence(parts: Part[]): string[] {
  const out: string[] = []
  for (const p of parts) {
    const worst = planPoints(p).reduce<{ gap: number; at?: V2 }>((w, q) => {
      const z = fenceZ(q[0])
      const gap = z === undefined ? Infinity : q[1] - z
      return gap < w.gap ? { gap, at: q } : w
    }, { gap: Infinity })
    if (worst.gap < 1 - 0.05) out.push(`fence: ${p.id} comes ${worst.gap.toFixed(2)} m from the park's fence at (${worst.at!.map((c) => c.toFixed(1)).join(', ')}) (1 m inside it at least)`)
  }
  return out
}
/** gate: nothing but the ground paving stands under gate A4's canopy or within 1 m of it */
export function gateClear(parts: Part[]): string[] {
  const out: string[] = []
  const grow = (q: V2[]): V2[] => {
    const c: V2 = [q.reduce((s, p) => s + p[0], 0) / q.length, q.reduce((s, p) => s + p[1], 0) / q.length]
    return q.map(([x, z]) => {
      const l = Math.hypot(x - c[0], z - c[1])
      return [x + ((x - c[0]) / l) * 1.4, z + ((z - c[1]) / l) * 1.4] as V2
    })
  }
  const zone = grow(GATE)
  for (const p of parts) {
    if (p.kind === 'deck' && p.y <= PAVE + 0.01) continue
    const pts = planPoints(p)
    if (pts.some(([x, z]) => polyDist(zone, x, z) < 0) || (pts.length >= 3 && zone.some(([x, z]) => polyDist(pts, x, z) < 0))) out.push(`gate: ${p.id} stands at gate A4 (its canopy and 1 m round it stay clear)`)
  }
  return out
}
/** paving: the Explanada meets the buildings it serves (no lawn between them: it runs 0.3 m under the school's east and
 *  north faces and the auditorio's west front), and the garden's north-west walk laps onto it */
export function pavingMeets(parts: Part[]): string[] {
  const out: string[] = []
  const plaza = parts.find((p): p is Deck => p.id === 'plaza' && p.kind === 'deck')
  const walks = parts.find((p): p is Deck => p.id === 'garden-walks' && p.kind === 'deck')
  if (!plaza) return out
  const probes: [string, V2][] = []
  // just outside the school's east face (either side of the entrance) and its north face east of the parking lot
  for (const v of [-18, -12, -6, 6, 12, 16.5]) probes.push([`the school's east face at v ${v}`, SCHOOL.at(S_LEN / 2 + PLINTH_OUT + 0.1, v)])
  for (const u of [8, 16, 24, 31]) probes.push([`the school's north face at u ${u}`, SCHOOL.at(u, -S_WID / 2 - PLINTH_OUT - 0.1)])
  // just outside the auditorio's west front, and inside its porch
  for (const v of [-10, -7, -2, 7, 10.5]) probes.push([`the auditorio's west front at v ${v}`, AUD.at(A_W - 0.1, v)])
  probes.push([`the auditorio's porch`, AUD.at(PORCH.back - 0.1, (PORCH.v0 + PORCH.v1) / 2)])
  for (const [what, [x, z]] of probes) if (polyDist(plaza.outline, x, z) > -0.05) out.push(`paving: the plaza stops short of ${what} (${x.toFixed(1)}, ${z.toFixed(1)})`)
  // the north-west walk's end: both corners on the paving
  if (walks) {
    const e1 = dirOf(BASIN_BEARING)
    const e2 = dirOf(BASIN_BEARING - 90)
    for (const b of [-ARM_W / 2 + 0.05, ARM_W / 2 - 0.05]) {
      const a = -APRON - ARMS.nw + 0.05
      const q: V2 = [GARDEN[0] + e1[0] * a + e2[0] * b, GARDEN[1] + e1[1] * a + e2[1] * b]
      if (polyDist(walks.outline, q[0], q[1]) > 0 || polyDist(plaza.outline, q[0], q[1]) > -0.05) out.push(`paving: the garden's north-west walk ends short of the forecourt at (${q.map((c) => c.toFixed(1)).join(', ')})`)
    }
  }
  return out
}

/** the parts the silhouette can't do without */
const REQUIRED = [
  'school', 'school-plinth', 'school-roof', 'school-court-canopy', 'school-portal', 'school-doors', 'school-landing', 'school-steps', 'school-ramp', 'sign-escuelas', 'sign-adolfo-prieto',
  'aud-hall', 'aud-foyer-n', 'aud-porch-back', 'aud-foyer-s', 'aud-foyer-upper', 'aud-south', 'aud-east', 'aud-pylon-n', 'aud-pylon-s', 'aud-porch-lintel', 'aud-doors',
  'plaza', 'water-obreros', 'obreros-statue', 'garden-walks', 'water-garden',
]

/** the landmark's spec for the kit's checkBlueprint: all eight groups, its site (the Explanada from the fence to the
 *  school, the auditorio, the garden's walks), its own rules, and no flush floors */
export const SPEC: BlueprintSpec = {
  groups: GROUPS,
  required: REQUIRED,
  site: { x: [-60, 95], z: [-85, 40] },
  crossings: [],
  rules: [flushFaces, insideFence, gateClear, pavingMeets],
  coplanar: true,
}

/** the landmark's blueprint problems (the kit's checkBlueprint with SPEC): an empty list, or it isn't shown */
export const checkBlueprint = (parts: Part[] = PARTS) => checkKit(parts, SPEC)
