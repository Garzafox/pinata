// PROTOTYPE — the Horno Alto 1 naves east of Horno 3, one landmark: the Nave Generadores (CONARTE's design house) and
// the Nave Mitsubishi on its east end, the Pabellón Sopladores, the Explanadas Mitsubishi y Sopladores between them,
// the service yard north of them and the Auditorio Banamex's back-of-house row across it: plain, typed data (no
// three.js), every part of docs/reference/places/fundidora/naves-anatomy.md at real scale for its styles to build on.
// Tier N, walked round only: the halls are solid; the Explanada, its lawns and the yard are walkable. Metres; the origin
// is ./info.ts ORIGIN (the ten footprints' combined centroid, park (382.85, 484.27)), ground at y = 0, north −z, east
// +x; everything is laid out on the naves' grid (info NAVE: u along bearing 84.2°, v across it, from park (360, 500)).
//
// IDENTITIES, and the evidence for them (the anatomy has the sources)
// - OSM way 345534555 is TWO naves in one ring. Its west 68 m is the NAVE GENERADORES (Google's label "Nave
//   Generadores del Centro de las Artes"; the satellite's long red gable with flat-roofed side aisles crowded with
//   rooftop plant). Its east 16 m, the tan-roofed block with a north–south ridge, is the NAVE MITSUBISHI: the INAH
//   Boletín 47 (2019) history of the Fuerza Motriz department calls it the Nueva Planta Eléctrica (1921–23), "anexa al
//   edificio de calderas del Horno Alto número uno, justo al norte de las estufas", renamed in 1975 for its Mitsubishi
//   turbo-blower: concrete walls on a steel frame, a corrugated gable roof, STEPPED PARAPETS on its front and back
//   (north and south) gables with a central oculus each, glass-block windows north and south, a sliding steel door
//   with steps in its east wall. Its photos (images/naves/m01–m03) show the stepped south gable with the Generadores against
//   its west side and the Auditorio's grey drum behind: that fixes it on the ring's east end. The official map's
//   hotspots (fitted locally: Generadores (292, 505), Mitsubishi (357, 505), ±30 m) agree.
// - OSM way 345534554 is the PABELLÓN SOPLADORES (Google's label; the chimneys' anatomy: the brick hall behind the water
//   tower): a tall brick hall, ridge north–south, two storeys of windows under a louvred clerestory band, its east side
//   hung with rust ducts on brackets and a railed platform, a dust cyclone beside it (images/naves/s01, s02; chimeneas/user-14).
// - The EXPLANADAS MITSUBISHI Y SOPLADORES are the one paved plaza between them (Google's "Explanada Sopladores" pin;
//   the map's hotspots: Mitsubishi on its west half, Sopladores on its east half): a grid of square lawns in pale
//   paving, a long lawn down its east side, a green steel fence along the service yard on its north (u09).
// - The eight buildings north of the service road (OSM 532336757…764) are the Auditorio Banamex's back-of-house: flat-
//   roofed beige service blocks and a striped canopy behind a green fence (the satellite, auditorio u09); 532336764 is a
//   small low block in the yard by the Sopladores' north gable. Plain boxes at their OSM outlines.
//
// ONE OWNER PER PART: the chimneys landmark owns the Horno Alto 1 yard south of the Explanada (the five stoves, their
// stacks and main, the furnace shell and its planter, the B&W chimney and its wall, the water tower 12 m south of the
// Sopladores' gable): nothing here comes within 1 m of it (the `neighbours` rule). The auditorio owns everything inside
// its OSM outline: the back-of-house row and the yard stop 0.3–0.5 m short of it. The service road is the park's: the
// yard's paving runs to its kerbs (the centreline offset 3.0 m: half its 7 m less 0.5).
//
// CONNECTION: every part reaches the ground through parts it touches; the kit's checkBlueprint (../kit/check.ts, with
// SPEC at the end) proves it, with this landmark's own rules: no two solids' faces flush in one plane, nothing on the
// chimneys' yard or in the auditorio, the paving meets the halls, and the yard meets the road's kerbs.
import { type BlueprintSpec, checkBlueprint as checkKit } from '../kit/check'
import { polyDist } from '../kit/geometry'
import type { Box, Canopy, Deck, Group, Hall, Part, Pipe, Role, Stair, V2, V3, Vessel, Wall } from '../kit/parts'
import { U, V, YAW_ALONG_U, YAW_ALONG_V, YAW_BOX, at, at3, park, uv, yawX } from './info'

/** the landmark's groups (the anatomy's parts) */
export type NavesGroup = 'G1' | 'M1' | 'S1' | 'E1' | 'Y1' | 'A1'
export const GROUPS: Record<NavesGroup, string> = {
  G1: 'the Nave Generadores: its gabled hall, the flat-roofed aisles north and south, the stair core, the rooftop plant',
  M1: 'the Nave Mitsubishi: its hall, the stepped parapets and oculi of its north and south gables, its doors and steps',
  S1: 'the Pabellón Sopladores: its tall hall, the south gable\'s doors, the ducts and platform on its east side, the cyclone',
  E1: 'the Explanadas Mitsubishi y Sopladores: the paving, its grid of lawns, the green fence along the yard',
  Y1: 'the service yard: its paving either side of the park\'s service road, from kerb to building',
  A1: 'the Auditorio Banamex\'s back-of-house row north of the road, and the small block by the Sopladores',
}

// ── dimensions (metres, on the naves' grid: u east-ish, v south-ish) ─────────────────────────────────────────────

/** the Generadores: OSM's west 68 m (u −101.5 … −32.9), the gable 20.3 m across over the satellite's red roof, the
 *  aisles (OSM's north notch, 5.9 m, and its south wing, 10.4 m), eaves and ridge kept under the Mitsubishi's eaves */
const GEN = { u0: -101.5, u1: -32.9, v0: 6.0, v1: 26.3, eaves: 11.3, ridge: 13.2 }
const AISLE_N = { u0: -101.7, u1: -56.0, v0: 0.3, v1: 6.2, h: 6.5 }
const AISLE_S = { u0: -101.7, u1: -57.5, v0: 26.1, v1: 36.5, h: 6.3 }
/** the Mitsubishi: the tan block (the satellite: u −33 … −17), OSM's 20.7 m (v 5.8 … 26.5); eaves 13.4 (images/naves/m02:
 *  its side wall's top level with the Generadores'), a ~23° truss roof (m04's section), its stepped gables to 17.8 */
const MIT = { u0: -33.0, u1: -17.0, v0: 5.8, v1: 26.5, eaves: 13.4, ridge: 16.8 }
const MIT_C = (MIT.u0 + MIT.u1) / 2
/** the stepped parapet's three steps: width, foot, top, thickness (each thinner than the one under it: no flush faces) */
const STEPS: [number, number, number, number][] = [
  [17.4, 12.0, 14.7, 0.6],
  [11.0, 14.5, 16.0, 0.5],
  [4.8, 15.8, 17.8, 0.4],
]
/** the Sopladores: OSM's outline (15.2 × 40.4 m), eaves and ridge from the satellite's shadows and the photos */
const SOP = { u0: 60.2, u1: 75.4, v0: 4.8, v1: 45.2, eaves: 14.5, ridge: 18.5 }
/** paving tops: the yard's asphalt, the Explanada 8 cm over it, its lawns 8 cm over that (no two within 6 cm) */
const YARD = 0.06
const PAVE = 0.14
const LAWN = 0.22
/** the service road (park.json, a 7 m `service` path) and its kerbs: the centreline offset 3.0 m */
const ROAD: V2[] = [[243, 494], [303, 492], [357, 487], [414, 479], [487, 473], [519, 469], [536, 465], [549, 458], [562, 449]]
const KERB = 3.0
const ROAD_HALF = 3.5
/** the Auditorio Banamex's OSM outline (way 175305228), park metres: its south side, west to east */
const AUD_SOUTH: V2[] = [[270.3, 432.4], [329.6, 463.5], [395.8, 451.5], [444.8, 401.4]]
const AUD_RING: V2[] = [[270.3, 432.4], [329.6, 463.5], [395.8, 451.5], [444.8, 401.4], [439, 394.4], [424.1, 381], [409.8, 371.5], [391, 362.8], [374.2, 358.6], [365.1, 356.9], [364.2, 347.9], [328.7, 354.1], [331.3, 363], [309.3, 372.8], [289.7, 390.6], [280, 402.7], [271.4, 422.8]]
/** the chimneys' Horno Alto 1 yard (their blueprint, park metres): the stoves, shell planter, B&W and its wall, grown
 *  1 m; and the water tower */
const H1_YARD: V2[] = [[329.4, 555.8], [353, 550.2], [398, 550.2], [401, 557], [416, 561.7], [416, 567.3], [400.5, 569.5], [353.5, 580], [329.4, 580]]
const WATER_TOWER = { at: [431, 554] as V2, r: 3.35 + 1 }

/** the massing's tints */
const PAINT = {
  /** the Generadores' brick and red roof; its aisles' darker brick; the Mitsubishi's brick and tan roof; the
   *  Sopladores' brick and red roof (the satellite, the photos) */
  gen: '#b0563d',
  aisle: '#94503e',
  mit: '#a24b36',
  sop: '#b45a40',
  plant: '#c9cbc8',
  core: '#8f8f8a',
  /** doors: dark steel and old timber; the oculi's steel rings */
  door: '#3f3a36',
  wood: '#6b4a2f',
  ring: '#4c4a47',
  /** the ducts' weathered steel, the cyclone, the platform */
  duct: '#6f5747',
  /** the back-of-house's beige stucco (u09), the striped canopy */
  back: '#d8ccb2',
  canopy: '#e6eae6',
  /** the Explanada's pale paving, its lawns, the fence's green steel, the yard's asphalt */
  plaza: '#d3cabc',
  lawn: '#6e9a4c',
  fence: '#2f5d44',
  yard: '#5e6062',
} as const
const paint = <T extends Part>(p: T, c: string): T => ({ ...p, paint: c })

// ── builders ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** a box over u0…u1, v0…v1, from y0 up h */
function block(id: string, group: Group, role: Role, u0: number, u1: number, v0: number, v1: number, h: number, y0 = 0): Box {
  return { kind: 'box', id, group, role, at: at3((u0 + u1) / 2, y0, (v0 + v1) / 2), size: [u1 - u0, h, v1 - v0], yaw: YAW_BOX }
}
/** a rectangle on the grid, as a plan outline */
const rect = (u0: number, u1: number, v0: number, v1: number): V2[] => [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)]
/** a floor: its top at y, solid `thick` under it */
const floor = (id: string, group: Group, role: Role, outline: V2[], y: number, thick: number, rails: boolean | boolean[] = false): Deck => ({ kind: 'deck', id, group, role, y, thick, rails, outline })
/** a gabled hall on the grid: along u or along v */
function hall(id: string, group: Group, u0: number, u1: number, v0: number, v1: number, eaves: number, ridge: number, alongV: boolean): Hall {
  return {
    kind: 'hall', id, group, role: 'rust', at: at((u0 + u1) / 2, (v0 + v1) / 2), yaw: alongV ? YAW_ALONG_V : YAW_ALONG_U,
    length: alongV ? v1 - v0 : u1 - u0, width: alongV ? u1 - u0 : v1 - v0, eaves, ridge,
  }
}
/** a plan direction on the grid (du, dv) in the landmark's frame */
const dirUV = (du: number, dv: number): V2 => [U[0] * du + V[0] * dv, U[1] * du + V[1] * dv]

/** a polyline (u, v) offset sideways by d (+: to its right, toward +v for one running along +u), mitred */
function offsetLine(pts: V2[], d: number): V2[] {
  const nrm = (a: V2, b: V2): V2 => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]
  }
  return pts.map((p, i) => {
    const n0 = i > 0 ? nrm(pts[i - 1]!, p) : nrm(p, pts[i + 1]!)
    const n1 = i < pts.length - 1 ? nrm(p, pts[i + 1]!) : n0
    const m: V2 = [n0[0] + n1[0], n0[1] + n1[1]]
    const k = d / ((m[0] * n0[0] + m[1] * n0[1]) || 1)
    return [p[0] + m[0] * k, p[1] + m[1] * k]
  })
}
/** the part of a polyline (u, v), running toward +u, between u0 and u1 (its ends cut there) */
function clipU(pts: V2[], u0: number, u1: number): V2[] {
  const out: V2[] = []
  const cut = (a: V2, b: V2, u: number): V2 => [u, a[1] + ((b[1] - a[1]) * (u - a[0])) / (b[0] - a[0])]
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i]!
    const b = pts[i + 1]!
    if (b[0] < u0 || a[0] > u1) continue
    if (!out.length) out.push(a[0] < u0 ? cut(a, b, u0) : a)
    out.push(b[0] > u1 ? cut(a, b, u1) : b)
    if (b[0] >= u1) break
  }
  return out
}
/** where the line through a, b (u, v) crosses v = vc */
const atV = (a: V2, b: V2, vc: number): V2 => [a[0] + ((b[0] - a[0]) * (vc - a[1])) / (b[1] - a[1]), vc]
/** where the lines a0–a1 and b0–b1 (u, v) cross */
function cross(a0: V2, a1: V2, b0: V2, b1: V2): V2 {
  const [dx, dz] = [a1[0] - a0[0], a1[1] - a0[1]]
  const [ex, ez] = [b1[0] - b0[0], b1[1] - b0[1]]
  const t = ((b0[0] - a0[0]) * ez - (b0[1] - a0[1]) * ex) / (dx * ez - dz * ex)
  return [a0[0] + dx * t, a0[1] + dz * t]
}

/** the road's centreline and its kerbs on the grid */
const ROAD_UV = ROAD.map(uv)
const KERB_N = offsetLine(ROAD_UV, -KERB)
const KERB_S = offsetLine(ROAD_UV, KERB)

// ── G1 · the Nave Generadores ────────────────────────────────────────────────────────────────────────────────────

function generadores(): Part[] {
  const g: NavesGroup = 'G1'
  const out: Part[] = [
    paint(hall('gen-hall', g, GEN.u0, GEN.u1, GEN.v0, GEN.v1, GEN.eaves, GEN.ridge, false), PAINT.gen),
    paint(block('gen-aisle-n', g, 'rust', AISLE_N.u0, AISLE_N.u1, AISLE_N.v0, AISLE_N.v1, AISLE_N.h), PAINT.aisle),
    paint(block('gen-aisle-s', g, 'rust', AISLE_S.u0, AISLE_S.u1, AISLE_S.v0, AISLE_S.v1, AISLE_S.h), PAINT.aisle),
    // the stair core at the north aisle's east end (the satellite's raised grey box)
    paint(block('gen-core', g, 'grey', -61.0, -55.8, 0.5, 6.4, 9.0), PAINT.core),
  ]
  // the rooftop plant on the aisles (the satellite's white units)
  const plant: [string, number, number, number, number, number][] = [
    ['n1', -88, -82, 1.4, 4.6, AISLE_N.h],
    ['n2', -76, -66, 1.4, 4.8, AISLE_N.h],
    ['s1', -96, -89, 29.0, 33.5, AISLE_S.h],
    ['s2', -80, -64, 28.5, 34.0, AISLE_S.h],
  ]
  for (const [k, u0, u1, v0, v1, y] of plant) out.push(paint(block(`gen-plant-${k}`, g, 'steel', u0, u1, v0, v1, 1.6, y), PAINT.plant))
  return out
}

// ── M1 · the Nave Mitsubishi ─────────────────────────────────────────────────────────────────────────────────────

function mitsubishi(): Part[] {
  const g: NavesGroup = 'M1'
  const out: Part[] = [paint(hall('mit-hall', g, MIT.u0, MIT.u1, MIT.v0, MIT.v1, MIT.eaves, MIT.ridge, true), PAINT.mit)]
  // the stepped parapets of the north and south gables, each step a slab astride the gable's plane; the oculus on the
  // lowest step's face, 6 cm proud (m01, m02: high in the gable, between the steps and the window heads)
  for (const [side, v, out_] of [['n', MIT.v0, -1], ['s', MIT.v1, 1]] as const) {
    STEPS.forEach(([w, y0, y1, t], i) => out.push(paint(block(`mit-parapet-${side}${i + 1}`, g, 'rust', MIT_C - w / 2, MIT_C + w / 2, v - t / 2, v + t / 2, y1 - y0, y0), PAINT.mit)))
    const face = v + out_ * (STEPS[0]![3] / 2)
    const oculus: Vessel = {
      kind: 'vessel', id: `mit-oculus-${side}`, group: g, role: 'steel', at: at3(MIT_C, 13.8, face), axis: [V[0] * out_, 0, V[1] * out_],
      sides: 16, profile: [[0.85, 0], [0.85, 0.16], [0.6, 0.16], [0.6, 0.08], [0, 0.08]],
    }
    out.push(paint(oculus, PAINT.ring))
  }
  // the south gable's arched door over its steps (m01, m02): a landing 0.9 m up, the steps down to the Explanada
  const dw = 3.4
  out.push(
    paint(block('mit-door-s', g, 'steel', MIT_C - dw / 2, MIT_C + dw / 2, MIT.v1 - 0.06, MIT.v1 + 0.06, 6.0, 0.9), PAINT.wood),
    paint(floor('mit-landing', g, 'concrete', rect(MIT_C - 2.6, MIT_C + 2.6, MIT.v1 - 0.1, MIT.v1 + 1.8), 0.9, 0.9), PAINT.plaza),
  )
  const steps: Stair = { kind: 'stair', id: 'mit-steps', group: g, role: 'concrete', from: at3(MIT_C, PAVE, MIT.v1 + 3.6), to: at3(MIT_C, 0.9, MIT.v1 + 1.8), width: 4.4, rails: false }
  out.push(paint(steps, PAINT.plaza))
  // the sliding steel door in the east wall (the INAH text, m03), onto the Explanada
  out.push(paint(block('mit-door-e', g, 'steel', MIT.u1 - 0.06, MIT.u1 + 0.06, 14.0, 18.4, 5.0), PAINT.door))
  return out
}

// ── S1 · the Pabellón Sopladores ─────────────────────────────────────────────────────────────────────────────────

function sopladores(): Part[] {
  const g: NavesGroup = 'S1'
  const out: Part[] = [paint(hall('sop-hall', g, SOP.u0, SOP.u1, SOP.v0, SOP.v1, SOP.eaves, SOP.ridge, true), PAINT.sop)]
  // the south gable's two arched doors (s01), 6 cm proud
  out.push(
    paint(block('sop-door-1', g, 'steel', 61.4, 63.4, SOP.v1 - 0.06, SOP.v1 + 0.06, 4.4), PAINT.door),
    paint(block('sop-door-2', g, 'steel', 65.0, 67.8, SOP.v1 - 0.06, SOP.v1 + 0.06, 5.0), PAINT.door),
  )
  // the railed platform on brackets high on the east side (s02), lapping 10 cm into the wall
  const pu0 = SOP.u1 - 0.1
  const pu1 = SOP.u1 + 2.3
  out.push(paint(floor('sop-platform', g, 'steel', rect(pu0, pu1, 33.5, 40.5), 10.4, 0.3, [true, true, true, false]), PAINT.duct))
  // the upper duct: down from the platform, south along the east side at 7.6 m, round the south gable and west past
  // it (chimeneas/user-14: a rust pipe leaves the gable toward the stoves), down into its pedestal
  const du = SOP.u1 + 1.5
  const upper: Pipe = {
    kind: 'pipe', id: 'sop-duct-upper', group: g, role: 'steel', r: 0.55,
    points: [at3(du, 10.0, 37.0), at3(du, 7.6, 37.0), at3(du, 7.6, SOP.v1 + 1.2), at3(SOP.u0 - 1.2, 7.6, SOP.v1 + 1.2), at3(SOP.u0 - 1.2, 0.9, SOP.v1 + 1.2)],
  }
  out.push(paint(upper, PAINT.duct))
  out.push(paint(floor('sop-duct-pedestal', g, 'concrete', rect(SOP.u0 - 2.3, SOP.u0 - 0.1, SOP.v1 + 0.1, SOP.v1 + 2.3), 0.9, 0.9), PAINT.plaza))
  // the dust cyclone by the east side (s01; the satellite's round shadow): a cone on a post, a drum, a conical cap
  const cy = at(79.2, 16.8)
  const cyclone: Vessel = {
    kind: 'vessel', id: 'sop-cyclone', group: g, role: 'steel', at: [cy[0], 0, cy[1]], sides: 14,
    profile: [[0.35, 0], [0.35, 4.2], [1.5, 6.6], [1.5, 8.8], [1.6, 8.8], [0.35, 10.0], [0.35, 10.6], [0, 10.6]],
  }
  out.push(paint(cyclone, PAINT.duct))
  // the lower duct: off the upper one, north along the east side at 5.4 m, into the cyclone's cone (s02)
  const lower: Pipe = {
    kind: 'pipe', id: 'sop-duct-lower', group: g, role: 'steel', r: 0.45,
    points: [at3(du, 7.25, 41.5), at3(du, 5.4, 41.5), at3(du, 5.4, 16.8), at3(78.5, 5.4, 16.8)],
  }
  out.push(paint(lower, PAINT.duct))
  return out
}

// ── E1 · the Explanadas Mitsubishi y Sopladores ──────────────────────────────────────────────────────────────────

/** the Explanada's paving (u, v): from the yard's fence to the stoves' lawn, lapping 0.3 m under the Mitsubishi's east
 *  and south faces, the Generadores' south face and aisle, and the Sopladores' west face */
const EXPLANADA_UV: V2[] = [[MIT.u1 - 0.3, 2.5], [SOP.u0 + 0.3, 2.5], [SOP.u0 + 0.3, 47.0], [AISLE_S.u1 - 0.3, 47.0], [AISLE_S.u1 - 0.3, 26.0], [MIT.u1 - 0.3, 26.0]]
/** its lawns (the satellite): a 4 × 4 grid of ~8 m squares in 2.2 m paths, three more along its north row, and the long
 *  lawn down its east half */
const LAWN_COLS: [number, number][] = [[-10.5, -2.5], [0, 8], [10, 18.5], [20.5, 29]]
const LAWN_ROWS: [number, number][] = [[6, 13], [15.5, 23.5], [26, 34], [36.5, 45]]
const LAWNS: [string, number, number, number, number][] = [
  ...LAWN_ROWS.flatMap(([v0, v1], r) => LAWN_COLS.map(([u0, u1], c): [string, number, number, number, number] => [`${r + 1}${c + 1}`, u0, u1, v0, v1])),
  ['1w', -16.0, -12.0, 6, 13],
  ['1e', 31.5, 40, 6, 13],
  ['1f', 41.5, 46, 6, 13],
  ['east', 31.5, 40, 15.5, 45],
]
/** the fence's line along the yard, and its west end (the NW corner is the way in from the yard) */
const FENCE_V = 2.6
const FENCE_U0 = -12.0

function explanada(): Part[] {
  const g: NavesGroup = 'E1'
  const out: Part[] = [paint(floor('explanada', g, 'concrete', EXPLANADA_UV.map(([u, v]) => at(u, v)), PAVE, PAVE), PAINT.plaza)]
  for (const [k, u0, u1, v0, v1] of LAWNS) out.push(paint(floor(`lawn-${k}`, g, 'green', rect(u0, u1, v0, v1), LAWN, LAWN - PAVE), PAINT.lawn))
  // the green steel fence along the yard (u09), and its short return into the Sopladores' north-west corner
  const fence = (id: string, a: V2, b: V2): Wall => paint({ kind: 'wall', id, group: g, role: 'steel', from: at(...a), to: at(...b), height: 2.4, thick: 0.12, rail: 0.15 }, PAINT.fence)
  out.push(fence('fence', [FENCE_U0, FENCE_V], [SOP.u0 + 0.2, FENCE_V]), fence('fence-return', [SOP.u0 + 0.2, FENCE_V], [SOP.u0 + 0.2, SOP.v0 + 0.15]))
  return out
}

// ── Y1 · the service yard ────────────────────────────────────────────────────────────────────────────────────────

/** the yard north of the road: from the north kerb to the auditorio's outline (0.5 m short of it) and the back-of-house
 *  row's north faces, from the trees west of 532336757 to past 532336763 */
const YARD_N_U: [number, number] = [-88, 191]
const YARD_N_V = { west: -47, east: -56 }
/** the yard south of the road: from the south kerb to the Generadores' north face, the fence and the Sopladores' gable,
 *  past the small block 532336764 */
const YARD_S_U: [number, number] = [-101.9, 108]

function yardNorth(): V2[] {
  const aud = offsetLine(AUD_SOUTH.map(uv), 0.5)
  const [a0, a1, a2, a3] = aud as [V2, V2, V2, V2]
  const west = atV(a0, a1, YARD_N_V.west)
  const east = atV(a2, a3, YARD_N_V.east)
  const north: V2[] = [[YARD_N_U[0], YARD_N_V.west], west, a1, a2, east, [YARD_N_U[1], YARD_N_V.east]]
  return [...north, ...clipU(KERB_N, ...YARD_N_U).reverse()]
}
function yardSouth(): V2[] {
  const south: V2[] = [
    [YARD_S_U[1], -0.4], [SOP.u1 - 0.3, -0.4], [SOP.u1 - 0.3, SOP.v0 + 0.3], [SOP.u0 + 0.2, SOP.v0 + 0.3], [SOP.u0 + 0.2, 2.7],
    [MIT.u1 - 0.3, 2.7], [MIT.u1 - 0.3, GEN.v0 + 0.1], [AISLE_N.u1 - 0.2, GEN.v0 + 0.1], [AISLE_N.u1 - 0.2, AISLE_N.v0 + 0.3], [YARD_S_U[0], AISLE_N.v0 + 0.3],
  ]
  return [...clipU(KERB_S, ...YARD_S_U), ...south]
}

function yard(): Part[] {
  const g: NavesGroup = 'Y1'
  return [
    paint(floor('yard-n', g, 'concrete', yardNorth().map(([u, v]) => at(u, v)), YARD, YARD), PAINT.yard),
    paint(floor('yard-s', g, 'concrete', yardSouth().map(([u, v]) => at(u, v)), YARD, YARD), PAINT.yard),
  ]
}

// ── A1 · the back-of-house row ───────────────────────────────────────────────────────────────────────────────────

/** 532336760's own grid: its long sides run along the auditorio's south-east edge (a), its short ones across (b) */
const A_DIR: V2 = [0.7702, -0.6378]
const B_DIR: V2 = [0.6378, 0.7702]
/** a box on 532336760's grid over a0…a1, b0…b1 (a, b: its (u, v) along A_DIR and B_DIR) */
function blockAB(id: string, a0: number, a1: number, b0: number, b1: number, h: number): Box {
  const [a, b] = [(a0 + a1) / 2, (b0 + b1) / 2]
  const c = at(a * A_DIR[0] + b * B_DIR[0], a * A_DIR[1] + b * B_DIR[1])
  return { kind: 'box', id, group: 'A1', role: 'white', at: [c[0], 0, c[1]], size: [a1 - a0, h, b1 - b0], yaw: yawX(dirUV(...A_DIR)) }
}

function backOfHouse(): Part[] {
  const g: NavesGroup = 'A1'
  const box = (id: string, u0: number, u1: number, v0: number, v1: number, h: number) => paint(block(id, g, 'white', u0, u1, v0, v1, h), PAINT.back)
  const out: Part[] = [
    box('b757-a', -75.4, -38.7, -44.0, -33.0, 7.5),
    box('b757-b', -75.2, -48.2, -33.3, -24.4, 6.0),
    box('b758-a', -26.2, -3.4, -39.1, -25.8, 7.5),
    box('b758-b', -25.4, -14.6, -26.1, -20.8, 5.0),
    paint(blockAB('b760-a', 56.0, 76.3, -8.1, 15.5, 7.0), PAINT.back),
    paint(blockAB('b760-b', 43.0, 56.3, -8.0, 10.5, 5.5), PAINT.back),
    box('b761-a', 75.0, 111.8, -54.4, -37.4, 7.0),
    box('b761-b', 82.9, 111.6, -37.7, -33.0, 5.0),
    box('b762', 117.3, 140.4, -46.0, -25.2, 7.0),
    box('b763-a', 154.2, 181.9, -52.7, -26.2, 7.0),
    box('b763-b', 181.6, 188.3, -36.8, -26.35, 6.0),
    box('b763-c', 181.6, 189.6, -53.2, -47.8, 6.0),
    box('b764', 76.2, 105.8, -10.4, -0.9, 4.0),
  ]
  // 532336759: the striped canopy (the satellite's white stripes) on posts, between 758 and 760, 4 m up (OSM)
  const c = (u: number, v: number): V3 => at3(u, 4.0, v)
  const canopy: Canopy = { kind: 'canopy', id: 'b759-canopy', group: g, role: 'glass', corners: [c(-3.0, -40.6), c(25.0, -42.7), c(22.2, -36.0), c(-2.6, -27.0)], thick: 0.15, posts: true }
  out.push(paint(canopy, PAINT.canopy))
  return out
}

export const PARTS: Part[] = [...generadores(), ...mitsubishi(), ...sopladores(), ...explanada(), ...yard(), ...backOfHouse()]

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
/** do two convex plan quads overlap by more than a sliver */
function quadsOverlap(a: V2[], b: V2[]) {
  const inner = (q: V2[]) => {
    const c: V2 = [q.reduce((s, p) => s + p[0], 0) / q.length, q.reduce((s, p) => s + p[1], 0) / q.length]
    return [c, ...q.map(([x, z]): V2 => [x + (c[0] - x) * 0.05, z + (c[1] - z) * 0.05])]
  }
  return inner(a).some(([x, z]) => polyDist(b, x, z) < -0.05) || inner(b).some(([x, z]) => polyDist(a, x, z) < -0.05)
}
/** flush: no two solids' faces lie in one plane facing the same way where they overlap (they flicker from afar); faces
 *  back to back (blocks butting) are fine */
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

/** a part's plan: a deck's outline, a box's or a hall's rectangle, a wall's or a pipe's points, a vessel's foot ring, a
 *  canopy's corners, a stair's ends (landmark frame) */
function planOf(p: Part): V2[] {
  if (p.kind === 'deck' || p.kind === 'slope') return p.outline
  if (p.kind === 'box') return facesOf(p).find((f) => f.n === 'up')!.plan!
  if (p.kind === 'hall') {
    const ex: V2 = [Math.cos(p.yaw), -Math.sin(p.yaw)]
    const ez: V2 = [Math.sin(p.yaw), Math.cos(p.yaw)]
    return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as V2[]).map(([i, j]): V2 => [p.at[0] + (ex[0] * i * p.width) / 2 + (ez[0] * j * p.length) / 2, p.at[1] + (ex[1] * i * p.width) / 2 + (ez[1] * j * p.length) / 2])
  }
  if (p.kind === 'wall') return [p.from, p.to]
  if (p.kind === 'pipe') return p.points.map(([x, , z]): V2 => [x, z])
  if (p.kind === 'canopy') return p.corners.map(([x, , z]): V2 => [x, z])
  if (p.kind === 'stair') return [[p.from[0], p.from[2]], [p.to[0], p.to[2]]]
  if (p.kind === 'vessel') {
    const r = Math.max(...p.profile.map(([q]) => q))
    return Array.from({ length: 8 }, (_, k): V2 => [p.at[0] + r * Math.cos((k * Math.PI) / 4), p.at[2] + r * Math.sin((k * Math.PI) / 4)])
  }
  return []
}
/** does a part's plan come within `margin` of a zone (a polygon, landmark frame), or the zone reach into its plan */
function meets(plan: V2[], zone: V2[], margin: number) {
  if (plan.some(([x, z]) => polyDist(zone, x, z) < margin)) return true
  return plan.length >= 3 && zone.some(([x, z]) => polyDist(plan, x, z) < margin)
}
/** neighbours: nothing stands within 0.3 m of the auditorio's outline (or in it), within 1 m of the chimneys' Horno
 *  Alto 1 yard (the stoves, the shell's planter, the B&W and its wall), or within 1 m of their water tower */
export function neighbours(parts: Part[]): string[] {
  const out: string[] = []
  const aud = AUD_RING.map(park)
  const h1 = H1_YARD.map(park)
  const wt = park(WATER_TOWER.at)
  for (const p of parts) {
    const plan = planOf(p)
    if (meets(plan, aud, 0.3)) out.push(`neighbours: ${p.id} reaches into the auditorio's outline (or within 0.3 m of it)`)
    if (meets(plan, h1, 0)) out.push(`neighbours: ${p.id} stands on the chimneys' Horno Alto 1 yard`)
    if (plan.some(([x, z]) => Math.hypot(x - wt[0], z - wt[1]) < WATER_TOWER.r) || (plan.length >= 3 && polyDist(plan, wt[0], wt[1]) < WATER_TOWER.r)) out.push(`neighbours: ${p.id} comes within 1 m of the chimneys' water tower`)
  }
  return out
}
/** paving: the Explanada laps under the halls round it (no lawn strip at their feet), the yard under the Generadores'
 *  north face, the fence's line and the Sopladores' north gable, and every lawn lies on the Explanada, 0.5 m inside it */
export function pavingMeets(parts: Part[]): string[] {
  const out: string[] = []
  const deck = (id: string) => parts.find((p): p is Deck => p.id === id && p.kind === 'deck')
  const plaza = deck('explanada')
  const ys = deck('yard-s')
  const probe = (d: Deck | undefined, name: string, what: string, u: number, v: number) => {
    const [x, z] = at(u, v)
    if (d && polyDist(d.outline, x, z) > -0.05) out.push(`paving: ${name} stops short of ${what} (u ${u}, v ${v})`)
  }
  for (const v of [6.5, 16, 25.8]) probe(plaza, 'the Explanada', 'the Mitsubishi\'s east face', MIT.u1 + 0.1, v)
  for (const u of [-31, -25, -19]) probe(plaza, 'the Explanada', 'the Mitsubishi\'s south face', u, MIT.v1 + 0.1)
  for (const u of [-55, -45, -35]) probe(plaza, 'the Explanada', 'the Generadores\' south face', u, GEN.v1 + 0.1)
  for (const v of [6, 25, 44.5]) probe(plaza, 'the Explanada', 'the Sopladores\' west face', SOP.u0 - 0.1, v)
  for (const u of [-100, -80, -60]) probe(ys, 'the yard', 'the Generadores\' north aisle', u, AISLE_N.v0 - 0.1)
  for (const u of [-50, -40, -20]) probe(ys, 'the yard', 'the Generadores\' and Mitsubishi\'s north faces', u, MIT.v0 - 0.1)
  for (const u of [62, 68, 74]) probe(ys, 'the yard', 'the Sopladores\' north gable', u, SOP.v0 - 0.1)
  for (const u of [-10, 20, 50]) probe(ys, 'the yard', 'the fence', u, FENCE_V)
  if (plaza)
    for (const p of parts)
      if (p.kind === 'deck' && p.id.startsWith('lawn-') && p.outline.some(([x, z]) => polyDist(plaza.outline, x, z) > -0.5)) out.push(`paving: ${p.id} isn't 0.5 m inside the Explanada`)
  return out
}
/** kerbs: the yard's paving runs to the service road's kerbs on both sides (every 15 m along them), and nothing but
 *  that paving stands on the road's carriageway */
export function kerbs(parts: Part[]): string[] {
  const out: string[] = []
  const deck = (id: string) => parts.find((p): p is Deck => p.id === id && p.kind === 'deck')
  const sideOf = (d: Deck | undefined, line: V2[], into: number, [u0, u1]: [number, number], name: string) => {
    if (!d) return
    for (let u = u0 + 2; u < u1 - 2; u += 15) {
      const [, v] = clipU(line, u, u + 0.01)[0]!
      const [x, z] = at(u, v + into)
      if (polyDist(d.outline, x, z) > 0) out.push(`kerbs: ${name} stops short of the road's kerb at u ${u.toFixed(0)}`)
    }
  }
  sideOf(deck('yard-n'), KERB_N, -0.1, YARD_N_U, 'the north yard')
  sideOf(deck('yard-s'), KERB_S, 0.1, YARD_S_U, 'the south yard')
  const road = ROAD.map(park)
  const carriage = (x: number, z: number) => {
    let d = Infinity
    for (let i = 0; i + 1 < road.length; i++) {
      const [a, b] = [road[i]!, road[i + 1]!]
      const [ex, ez] = [b[0] - a[0], b[1] - a[1]]
      const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez)))
      d = Math.min(d, Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t))
    }
    return d
  }
  for (const p of parts) {
    if (p.kind === 'deck' && p.y <= YARD + 0.01) continue
    if (planOf(p).some(([x, z]) => carriage(x, z) < ROAD_HALF)) out.push(`kerbs: ${p.id} stands on the service road`)
  }
  return out
}

/** the parts the plan can't do without */
const REQUIRED = [
  'gen-hall', 'gen-aisle-n', 'gen-aisle-s', 'gen-core',
  'mit-hall', 'mit-parapet-n1', 'mit-parapet-s1', 'mit-parapet-s3', 'mit-oculus-n', 'mit-oculus-s', 'mit-door-s', 'mit-landing', 'mit-steps', 'mit-door-e',
  'sop-hall', 'sop-door-1', 'sop-platform', 'sop-duct-upper', 'sop-duct-lower', 'sop-cyclone',
  'explanada', 'lawn-11', 'lawn-east', 'fence', 'yard-n', 'yard-s',
  'b757-a', 'b758-a', 'b759-canopy', 'b760-a', 'b761-a', 'b762', 'b763-a', 'b764',
]

/** the landmark's spec for the kit's checkBlueprint: all six groups, its site (the Generadores' west gable to past
 *  532336763, the auditorio's line to the Explanada's south edge), its own rules, and no flush floors */
export const SPEC: BlueprintSpec = {
  groups: GROUPS,
  required: REQUIRED,
  site: { x: [-135, 170], z: [-70, 72] },
  crossings: [],
  rules: [flushFaces, neighbours, pavingMeets, kerbs],
  coplanar: true,
}

/** the landmark's blueprint problems (the kit's checkBlueprint with SPEC): an empty list, or it isn't shown */
export const checkBlueprint = (parts: Part[] = PARTS) => checkKit(parts, SPEC)
