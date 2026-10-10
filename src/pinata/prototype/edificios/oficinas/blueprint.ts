// PROTOTYPE — the Oficinas Generales del Parque Fundidora and the Parque de Béisbol Acero's grandstand beside them, one
// landmark on the park's north-east edge by gate A5 (Av. Madero): plain, typed data (no three.js), every part of
// docs/reference/places/fundidora/oficinas-anatomy.md at real scale for its styles to build on. Walked round only (the
// default): the offices are solid; the stands' aisle and seats are open slopes and decks the walker can climb, as
// spectators do. Metres; the origin is ./info.ts ORIGIN (the two footprints' combined centroid, park (358.1, −62.6)),
// ground at y = 0, north −z, east +x; everything is written in park coordinates and moved into the frame with park().
//
// IDENTITY AND ORIENTATION, and the evidence for them
// - THE OFFICES (OSM way 579371888, building=yes, 3,229 m²): the official map's hotspot 40 "Oficinas Generales" ("the
//   general offices in charge of the park's administration… Acceso A5 · Est. E5") fits here (an affine fit of the map's
//   hotspots to OSM puts it at park (360, −64), ±30 m, between this building and the stands); Milenio: parking lot E5
//   "Acero" is entered from Av. Madero "at the height of the park's general offices" — E5 is the lot along this
//   building's west side. The aerial (w01, from the south over the outfield) shows a long white two-storey block with
//   a rounded roof edge: a long west wing along E5, a short wing bent north-east at its north end, and a wing angled
//   north-north-east from its south end along the first-base side, a service yard (stalls, carports) between them; the
//   satellite shows the roofs covered in solar panels (a later fit-out). The OSM ring is crude; the blueprint keeps
//   its lines (west wing 17 m wide, the south wing 14.9 m) and rounds what it can.
// - THE GRANDSTAND (OSM way 579371887, building=roof, 2,382 m²) is the Parque de Béisbol Acero's stands behind home
//   plate (the pitch, way 30987028 "Parque Acero", sport=baseball, shares its inner edge): ESTADIOSdeMÉXICO "a baseball
//   park for 3,600 spectators" (w01–w03). A V of concrete stands round the plate, ~18.5 m deep (OSM), the arms ~50 m
//   along the foul lines from the rounded corner; a cantilevered steel roof (red underneath, pale on top: w02, w03,
//   the satellite) over the corner and the first ~14 m of each arm, on two rows of red columns; the arms' ends open;
//   a green-painted wall along the field with two dugouts (w03); light towers round the field (w01, w03, the
//   satellite's shadows). Home plate faces south: the outfield runs to the trees north of Boulevard Acero.
// - Not here: gate A5's canopy (Acceso 5, OSM 579371868: `accesos`'s), the fence, Estacionamiento E5 and its carports,
//   the yard's stalls and carports (not in OSM), the field itself (its dirt and grass are the park's ground), the
//   backstop net, the outfield fence, the new Línea 6 station north of Av. Madero.
//
// CONNECTION: every part reaches the ground through parts it touches; the kit's checkBlueprint (../kit/check.ts, with
// SPEC at the end) proves it, with this landmark's own rules: no two solids' faces flush in one plane, everything 1 m
// inside the park's fence, the stands' roof sheets lapped edge to edge, and headroom under the roof over every seat.
import { type BlueprintSpec, checkBlueprint as checkKit } from '../kit/check'
import { planeY, polyDist } from '../kit/geometry'
import type { Beam, Box, Canopy, Deck, Group, Part, Role, Slope, V2, V3, Vessel, Wall } from '../kit/parts'
import { STANDS, park, yawX } from './info'

/** the landmark's groups (the anatomy's parts) */
export type OficinasGroup = 'O1' | 'O2' | 'G1' | 'G2' | 'G3'
export const GROUPS: Record<OficinasGroup, string> = {
  O1: 'the offices\' wings: the long west wing on E5, the north-east tip, the south link, the south wing and its head, the rounded corner',
  O2: 'the offices\' flat roofs and their solar arrays',
  G1: 'the grandstand\'s stands: the field wall, the front aisle, the raked seats, the back wall, the dugouts',
  G2: 'the grandstand\'s roof: its sheets over the corner and the arms\' first bays, and its red columns',
  G3: 'the ball field\'s light towers',
}

/** the massing's tints */
const PAINT = {
  /** the offices' white render and their pale roofs, the solar panels */
  office: '#f1efe9',
  roof: '#d9d6cf',
  solar: '#2c3a52',
  /** the stands' grey concrete, the field wall's green, the dugouts' dark */
  stands: '#bfc0bb',
  wall: '#2f7a55',
  dugout: '#3e4a44',
  /** the roof's pale sheet (its underside red, the style's), the red steel */
  sheet: '#e7e1d2',
  red: '#c43b2e',
  lamp: '#9aa0a6',
} as const
const paint = <T extends Part>(p: T, c: string): T => ({ ...p, paint: c })

// ── plan helpers (park coordinates) ───────────────────────────────────────────────────────────────────────────────

const unit = (a: V2, b: V2): V2 => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1])
  return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
}
/** a rectangle's frame: from P, u along d, v along n (n is d turned a quarter, to either side) */
interface Rect { P: V2; d: V2; n: V2 }
const at = (r: Rect, u: number, v: number): V2 => [r.P[0] + r.d[0] * u + r.n[0] * v, r.P[1] + r.d[1] * u + r.n[1] * v]
/** a box over u0…u1, v0…v1 of a frame, from y0 up h (park coordinates in, the landmark's frame out) */
function block(id: string, group: Group, role: Role, r: Rect, u0: number, u1: number, v0: number, v1: number, h: number, y0 = 0): Box {
  const [x, z] = park(at(r, (u0 + u1) / 2, (v0 + v1) / 2))
  return { kind: 'box', id, group, role, at: [x, y0, z], size: [u1 - u0, h, v1 - v0], yaw: yawX(r.d) }
}
/** the same rectangle as a plan outline (the landmark's frame) */
const outline = (r: Rect, u0: number, u1: number, v0: number, v1: number): V2[] => [at(r, u0, v0), at(r, u1, v0), at(r, u1, v1), at(r, u0, v1)].map(park)
/** a slab: its top at y, `thick` deep */
const slab = (id: string, group: Group, role: Role, out: V2[], y: number, thick: number): Deck => ({ kind: 'deck', id, group, role, y, thick, rails: false, outline: out })

// ── O1–O2 · the offices ───────────────────────────────────────────────────────────────────────────────────────────

/** the wings' frames, on the OSM ring's edges: the west wing's west face (on E5), the north-east tip's north face, the
 *  south link's south face, the south wing's south-east face, the head's north end face; each n points into the wing */
const WING: Rect = { P: [309.5, -98.4], d: unit([309.5, -98.4], [301.9, -7.4]), n: [0, 0] }
WING.n = [WING.d[1], -WING.d[0]]
const TIP: Rect = { P: [311.4, -102.1], d: unit([311.4, -102.1], [333.9, -120.6]), n: [0, 0] }
TIP.n = [-TIP.d[1], TIP.d[0]]
const LINK: Rect = { P: [307.9, 13.1], d: unit([307.9, 13.1], [337.6, 7]), n: [0, 0] }
LINK.n = [LINK.d[1], -LINK.d[0]]
const SOUTH: Rect = { P: [337.6, 7], d: unit([337.6, 7], [356.1, -24.1]), n: [0, 0] }
SOUTH.n = [SOUTH.d[1], -SOUTH.d[0]]
const HEAD: Rect = { P: [340.9, -56.9], d: unit([340.9, -56.9], [357.8, -36.8]), n: [0, 0] }
HEAD.n = [-HEAD.d[1], HEAD.d[0]]

/** each wing: its frame, its extent (u0…u1 along, depth across), its height (the wings' tops differ by 6 cm or more
 *  wherever they overlap: nothing flush), its solar array's extent (where no taller wing covers it) */
interface Wing { id: string; r: Rect; u: [number, number]; w: number; h: number; solar: [number, number, number, number] }
const WINGS: Wing[] = [
  { id: 'west', r: WING, u: [-4, 106], w: 17.0, h: 8.0, solar: [6, 92, 1.5, 15.5] },
  { id: 'tip', r: TIP, u: [0, 29.1], w: 8.5, h: 7.9, solar: [12, 27, 1.2, 7.3] },
  { id: 'link', r: LINK, u: [0, 33], w: 15.2, h: 7.84, solar: [13.5, 18.5, 1.5, 12] },
  { id: 'south', r: SOUTH, u: [-1, 43], w: 14.9, h: 8.0, solar: [6, 40, 1.5, 13.4] },
  { id: 'head', r: HEAD, u: [0, 26.3], w: 10.5, h: 7.92, solar: [1.5, 16, 1.5, 8.5] },
]
/** the roofs: 6 cm over each wing's top, inset 0.3 m inside its parapet; the panels 15 cm over the roof */
const ROOF = 0.06
const PARAPET = 0.3
const PANEL = 0.15
/** the rounded south-west corner where the west wing turns into the link (the aerial, OSM's three points) */
const CORNER = { c: [306.8, 7.5] as V2, r: 5.9, h: 7.72 }

function offices(): Part[] {
  const out: Part[] = []
  for (const g of WINGS) {
    out.push(paint(block(`office-${g.id}`, 'O1', 'white', g.r, g.u[0], g.u[1], 0, g.w, g.h), PAINT.office))
    out.push(paint(slab(`office-${g.id}-roof`, 'O2', 'concrete', outline(g.r, g.u[0] + PARAPET, g.u[1] - PARAPET, PARAPET, g.w - PARAPET), g.h + ROOF, ROOF), PAINT.roof))
    const [a, b, c, d] = g.solar
    out.push({ ...paint(slab(`office-${g.id}-solar`, 'O2', 'glass', outline(g.r, a, b, c, d), g.h + ROOF + PANEL, PANEL), PAINT.solar), shine: 0.3 })
  }
  // the rounded corner: a quarter round between the west wing's south end and the link's west end
  const [cx, cz] = park(CORNER.c)
  const corner: Vessel = {
    kind: 'vessel', id: 'office-corner', group: 'O1', role: 'white', at: [cx, 0, cz], sides: 6, sweep: [-Math.PI / 2, 0],
    profile: [[CORNER.r, 0], [CORNER.r, CORNER.h], [0, CORNER.h]],
  }
  out.push(paint(corner, PAINT.office))
  return out
}

// ── G1–G3 · the grandstand ────────────────────────────────────────────────────────────────────────────────────────

/** the stands' section, outward from the field's front line (v): the field wall (0…0.3, 1.5 m: 0.3 m over the aisle),
 *  the front aisle (to 2.5, 1.2 m up), the seats (2.5…17.2, rising from 1.6 to 8.0 m: 23.5°), the back wall (17.2…17.5,
 *  to 9.0 m); OSM's depth is 18.6–19.1 m along the arms (the satellite: the roof's back edge a metre past the wall) */
export const SEC = { wall: 0.3, wallH: 1.5, aisle: 2.5, aisleY: 1.2, seat0: 1.6, seat1: 8.0, back: 17.2, backT: 0.3, backH: 9.0 }
/** the roof: over v 0.8…18.8, its front edge 11.3 m up, its back 10.5 (it rises toward the field: w02), 0.25 m thick;
 *  over the corner and each arm to u = ROOF_U from its tangent point: the third-base arm's first 14 m (the satellite, w03),
 *  the first-base arm's first 38 m (round 2: w03 fitted with a camera solve, the back wall's white posts 9.8–9.9 m apart
 *  on both arms, puts its end at u 37–41 for every principal point tried, the east end at 12–18; w02 counts seven bays of
 *  red columns along it. The satellite's cream sheet stops at ~16 m: the rest of that roof reads grey there, older sheet);
 *  its columns in two rows, every 5.5–5.8 m along each arm */
const RF = { v0: 0.8, v1: 18.8, y0: 11.3, y1: 10.5, thick: 0.25, lap: 0.1, lift: 0.06 }
export const ROOF_U = { w: 38, e: 14 }
const COLS = { v: [8.5, 16.5], u: { w: Array.from({ length: 7 }, (_, k) => 2 + (35 * k) / 6), e: [2, 7.5, 13] }, size: 0.35 }
/** the corner's fan: its wedges between the two arms' outward normals (through north, behind the plate) */
const FAN = 6
/** the dugouts (w03: two dark openings in the field wall): on each arm, field side, u from…to */
const DUGOUT = { u: [10, 22] as V2, depth: 2.6, h: 1.1 }

const { centre: C, R0, west: W, east: E } = STANDS
const angOf = ([x, z]: V2) => Math.atan2(z, x)
const A0 = angOf(W.out)
const A1 = angOf(E.out)
/** the fan's ray angles, from the west arm's normal round through north to the east arm's */
const RAYS = Array.from({ length: FAN + 1 }, (_, k) => A0 + ((A1 - A0) * k) / FAN)
const ray = (a: number, r: number): V2 => [C[0] + Math.cos(a) * r, C[1] + Math.sin(a) * r]
/** the seats' height at v */
const seatY = (v: number) => SEC.seat0 + ((SEC.seat1 - SEC.seat0) * (v - SEC.aisle)) / (SEC.back - SEC.aisle)
/** the roof's underside height at v (lifted on the lapping sheets) */
const roofY = (v: number) => RF.y0 + ((RF.y1 - RF.y0) * (v - RF.v0)) / (RF.v1 - RF.v0)

type Arm = typeof W
/** a band of the stands, v0…v1 outward, round the whole V (the west arm from its end, the corner's arc, the east arm to
 *  its end): its plan outline, park coordinates */
function band(v0: number, v1: number): V2[] {
  const outer: V2[] = [W.at(W.len, v1), W.at(0, v1), ...RAYS.slice(1, -1).map((a) => ray(a, R0 + v1)), E.at(0, v1), E.at(E.len, v1)]
  const inner: V2[] = [E.at(E.len, v0), E.at(0, v0), ...RAYS.slice(1, -1).reverse().map((a) => ray(a, R0 + v0)), W.at(0, v0), W.at(W.len, v0)]
  return [...outer, ...inner]
}
/** the seats' plane over an arm's quad or a wedge's trapezoid: through three of its corners (front at seat0, back at
 *  seat1; its front and back edges are parallel, so the fourth lies on it too) */
const seatPlane = (f0: V2, b0: V2, b1: V2): [V3, V3, V3] => [[f0[0], SEC.seat0, f0[1]], [b0[0], SEC.seat1, b0[1]], [b1[0], SEC.seat1, b1[1]]]
/** a slope in the landmark's frame from its park-coordinate quad (front 0, front 1, back 1, back 0) */
function seats(id: string, f0: V2, f1: V2, b1: V2, b0: V2): Slope {
  const q = [f0, f1, b1, b0].map(park)
  return paint({ kind: 'slope', id, group: 'G1', role: 'concrete', outline: q, plane: seatPlane(q[0]!, q[3]!, q[2]!), holes: [] }, PAINT.stands)
}
/** a wall along a park-coordinate segment */
const wall = (id: string, a: V2, b: V2, h: number, t: number, c: string): Wall => paint({ kind: 'wall', id, group: 'G1', role: 'concrete', from: park(a), to: park(b), height: h, thick: t, rail: 0 }, c)
/** a roof sheet on four park-coordinate plan corners (front pair at v0, back pair at v1), lifted by `lift` */
function sheet(id: string, f0: V2, f1: V2, b1: V2, b0: V2, lift: number): Canopy {
  const c = (q: V2, y: number): V3 => {
    const [x, z] = park(q)
    return [x, y + lift, z]
  }
  return paint({ kind: 'canopy', id, group: 'G2', role: 'white', corners: [c(f0, RF.y0), c(f1, RF.y0), c(b1, RF.y1), c(b0, RF.y1)], thick: RF.thick, posts: false }, PAINT.sheet)
}
/** a red column from the ground to the roof sheet's underside over a park-coordinate point at v */
function column(id: string, q: V2, v: number, lift: number): Beam {
  const [x, z] = park(q)
  return paint({ kind: 'beam', id, group: 'G2', role: 'steel', from: [x, 0, z], to: [x, roofY(v) + lift - RF.thick, z], width: COLS.size, depth: COLS.size }, PAINT.red)
}
/** a point offset sideways (perpendicular to a ray of angle a) by s: + turns toward larger angles */
const side = (q: V2, a: number, s: number): V2 => [q[0] - Math.sin(a) * s, q[1] + Math.cos(a) * s]

function grandstand(): Part[] {
  const out: Part[] = []
  // the field wall: along each arm and each wedge's chord, 0.15 m out from the front line; walls meeting at the
  // corner's joints alternate 6 cm in height (no two tops flush) and run 0.15 m past their ends (they meet)
  const fw = SEC.wall / 2
  const ext = (a: V2, b: V2, e0: number, e1: number): [V2, V2] => {
    const d = unit(a, b)
    return [[a[0] - d[0] * e0, a[1] - d[1] * e0], [b[0] + d[0] * e1, b[1] + d[1] * e1]]
  }
  /** a run of walls round the V at v: the west arm (from its end), the corner's chords, the east arm (to its end) */
  const run = (v: number): [V2, V2][] => {
    const segs: [V2, V2][] = [[W.at(W.len, v), W.at(0, v)], ...RAYS.slice(0, -1).map((a, k): [V2, V2] => [ray(a, R0 + v), ray(RAYS[k + 1]!, R0 + v)]), [E.at(0, v), E.at(E.len, v)]]
    return segs.map(([a, b], k) => ext(a, b, k === 0 ? 0 : 0.15, k === segs.length - 1 ? 0 : 0.15))
  }
  run(fw).forEach(([a, b], k) => out.push(wall(`stands-field-wall-${k}`, a, b, SEC.wallH + (k % 2) * 0.06, SEC.wall, PAINT.wall)))
  // the front aisle: one slab round the V, solid to the ground
  out.push(paint(slab('stands-aisle', 'G1', 'concrete', band(SEC.wall, SEC.aisle).map(park), SEC.aisleY, SEC.aisleY), PAINT.stands))
  // the seats: a slope per arm, one per wedge of the corner
  out.push(seats('stands-seats-w', W.at(W.len, SEC.aisle), W.at(0, SEC.aisle), W.at(0, SEC.back), W.at(W.len, SEC.back)))
  RAYS.slice(0, -1).forEach((a, k) => {
    const b = RAYS[k + 1]!
    out.push(seats(`stands-seats-c${k}`, ray(a, R0 + SEC.aisle), ray(b, R0 + SEC.aisle), ray(b, R0 + SEC.back), ray(a, R0 + SEC.back)))
  })
  out.push(seats('stands-seats-e', E.at(0, SEC.aisle), E.at(E.len, SEC.aisle), E.at(E.len, SEC.back), E.at(0, SEC.back)))
  // the back wall: along the seats' top edge, alternating 6 cm like the field wall
  run(SEC.back + SEC.backT / 2).forEach(([a, b], k) => out.push(wall(`stands-back-wall-${k}`, a, b, SEC.backH + (k % 2) * 0.06, SEC.backT, PAINT.stands)))
  // the dugouts: low dark blocks on the field side of the wall, on each arm
  for (const [k, arm] of [['w', W], ['e', E]] as [string, Arm][]) {
    const r: Rect = { P: arm.T, d: arm.d, n: arm.out }
    out.push(paint(block(`stands-dugout-${k}`, 'G1', 'grey', r, DUGOUT.u[0], DUGOUT.u[1], -DUGOUT.depth, 0, DUGOUT.h), PAINT.dugout))
  }
  return out
}

function roof(): Part[] {
  const out: Part[] = []
  // the sheets, west arm → the corner's wedges → east arm; every other one lifted 6 cm and lapped 0.1 m over its
  // neighbours' edges (sheets meeting edge to edge flicker as dashes from afar)
  out.push(sheet('roof-w', W.at(ROOF_U.w, RF.v0), W.at(0, RF.v0), W.at(0, RF.v1), W.at(ROOF_U.w, RF.v1), 0))
  RAYS.slice(0, -1).forEach((a, k) => {
    const b = RAYS[k + 1]!
    const up = k % 2 === 0
    const s = up ? RF.lap : 0
    const lift = up ? RF.lift : 0
    out.push(sheet(`roof-c${k}`, side(ray(a, R0 + RF.v0), a, -s), side(ray(b, R0 + RF.v0), b, s), side(ray(b, R0 + RF.v1), b, s), side(ray(a, R0 + RF.v1), a, -s), lift))
  })
  const eastUp = (FAN - 1) % 2 === 1
  const eu = eastUp ? -RF.lap : 0
  out.push(sheet('roof-e', E.at(eu, RF.v0), E.at(ROOF_U.e, RF.v0), E.at(ROOF_U.e, RF.v1), E.at(eu, RF.v1), eastUp ? RF.lift : 0))
  // the columns: two rows (mid-seats and the back), three per arm, one per wedge at its middle angle
  for (const [k, arm, lift] of [['w', W, 0], ['e', E, eastUp ? RF.lift : 0]] as ['w' | 'e', Arm, number][])
    for (const v of COLS.v) for (const u of COLS.u[k]) out.push(column(`roof-col-${k}-${+u.toFixed(2)}-${v}`, arm.at(u, v), v, lift))
  RAYS.slice(0, -1).forEach((a, k) => {
    const m = (a + RAYS[k + 1]!) / 2
    const lift = k % 2 === 0 ? RF.lift : 0
    for (const v of COLS.v) out.push(column(`roof-col-c${k}-${v}`, ray(m, R0 + v), v, lift))
  })
  return out
}

/** the light towers (the satellite's four shadows round the outfield; w03's two tall masts behind the stands: the
 *  first-base one 17 m along its arm, the third-base one 38 m along its arm, from round 2's camera solve of w03): a red
 *  mast 28 m tall, its lamp frame facing the field's middle */
const FIELD: V2 = [417, -37]
const TOWERS: V2[] = [[358.5, 0.8], [401.3, 15.8], [446.3, 6.8], [457.5, -25.5], W.at(17, 21.5), E.at(38, 21.5)]
const MAST = 28

function towers(): Part[] {
  const out: Part[] = []
  TOWERS.forEach((q, k) => {
    const [x, z] = park(q)
    const mast: Vessel = { kind: 'vessel', id: `tower-${k}`, group: 'G3', role: 'steel', at: [x, 0, z], sides: 8, profile: [[0.6, 0], [0.6, 0.8], [0.32, 0.8], [0.22, MAST], [0, MAST]] }
    out.push(paint(mast, PAINT.red))
    const face = unit(q, FIELD)
    const head: Box = { kind: 'box', id: `tower-${k}-lamps`, group: 'G3', role: 'grey', at: [x, MAST - 0.8, z], size: [4.4, 2.6, 0.5], yaw: yawX([-face[1], face[0]]) }
    out.push(paint(head, PAINT.lamp))
  })
  return out
}

export const PARTS: Part[] = [...offices(), ...grandstand(), ...roof(), ...towers()]

// ── the landmark's own rules ──────────────────────────────────────────────────────────────────────────────────────

type Face = { id: string; n: V2 | 'up'; d: number; t0: number; t1: number; y0: number; y1: number; plan?: V2[] }
/** the flat faces of the solids whose faces can meet another's in one plane: a box's four sides and its top, a wall's
 *  two sides (copied from Prieto's blueprint) */
function facesOf(p: Part): Face[] {
  const out: Face[] = []
  const sideF = (n: V2, c: V2, half: number, off: number, y0: number, y1: number) => {
    const t: V2 = [-n[1], n[0]]
    const m = c[0] * t[0] + c[1] * t[1]
    out.push({ id: p.id, n, d: c[0] * n[0] + c[1] * n[1] + off, t0: m - half, t1: m + half, y0, y1 })
  }
  if (p.kind === 'box') {
    const c: V2 = [p.at[0], p.at[2]]
    const yaw = p.yaw ?? 0
    const ex: V2 = [Math.cos(yaw), -Math.sin(yaw)]
    const ez: V2 = [Math.sin(yaw), Math.cos(yaw)]
    const y0 = p.at[1]
    const y1 = p.at[1] + p.size[1]
    for (const k of [1, -1]) {
      sideF([ex[0] * k, ex[1] * k], c, p.size[2] / 2, p.size[0] / 2, y0, y1)
      sideF([ez[0] * k, ez[1] * k], c, p.size[0] / 2, p.size[2] / 2, y0, y1)
    }
    const [a, b] = [p.size[0] / 2, p.size[2] / 2]
    const plan = ([[-a, -b], [a, -b], [a, b], [-a, b]] as V2[]).map(([i, j]): V2 => [c[0] + ex[0] * i + ez[0] * j, c[1] + ex[1] * i + ez[1] * j])
    out.push({ id: p.id, n: 'up', d: y1, t0: 0, t1: 0, y0: 0, y1: 0, plan })
  } else if (p.kind === 'wall') {
    const len = Math.hypot(p.to[0] - p.from[0], p.to[1] - p.from[1])
    const along: V2 = [(p.to[0] - p.from[0]) / len, (p.to[1] - p.from[1]) / len]
    const c: V2 = [(p.from[0] + p.to[0]) / 2, (p.from[1] + p.to[1]) / 2]
    for (const k of [1, -1]) sideF([-along[1] * k, along[0] * k], c, len / 2, p.thick / 2, 0, p.height)
  }
  return out
}
function quadsOverlap(a: V2[], b: V2[]) {
  const inner = (q: V2[]) => {
    const c: V2 = [q.reduce((s, p) => s + p[0], 0) / q.length, q.reduce((s, p) => s + p[1], 0) / q.length]
    return [c, ...q.map(([x, z]): V2 => [x + (c[0] - x) * 0.05, z + (c[1] - z) * 0.05])]
  }
  return inner(a).some(([x, z]) => polyDist(b, x, z) < -0.05) || inner(b).some(([x, z]) => polyDist(a, x, z) < -0.05)
}
/** flush: no two solids' faces lie in one plane facing the same way where they overlap (they flicker from afar) */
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

/** the park's fence here (park.json `fence`, park x, z): Av. Madero's side, then the east side by gate A5 */
export const FENCE: V2[] = ([[246.2, -130.6], [300.3, -135.3], [317.9, -136.8], [476, -149.8], [476.2, -146.1], [476.8, -137.6], [477.2, -131.2], [479.9, -94], [491.4, -95.2], [491.9, -91.8], [495.7, -92], [496.4, -62.4]] as V2[]).map(park)
/** the plan points a part stands on */
function planPoints(p: Part): V2[] {
  if (p.kind === 'deck' || p.kind === 'slope') return p.outline
  if (p.kind === 'wall') return [p.from, p.to]
  if (p.kind === 'canopy') return p.corners.map(([x, , z]): V2 => [x, z])
  if (p.kind === 'beam') return [[p.from[0], p.from[2]]]
  const top = facesOf(p).find((q) => q.n === 'up')
  if (top?.plan) return top.plan
  if ('at' in p && Array.isArray(p.at) && p.at.length === 3) return [[p.at[0], p.at[2]]]
  return []
}
/** fence: every part stands 1 m or more inside the park's fence (its polyline, the park on its south-west side) */
export function insideFence(parts: Part[]): string[] {
  const out: string[] = []
  const gapTo = ([x, z]: V2) => {
    let best = Infinity
    let inside = true
    for (let k = 0; k + 1 < FENCE.length; k++) {
      const [x0, z0] = FENCE[k]!
      const [x1, z1] = FENCE[k + 1]!
      const dx = x1 - x0
      const dz = z1 - z0
      const t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz)))
      const d = Math.hypot(x - x0 - dx * t, z - z0 - dz * t)
      if (d < best) {
        best = d
        // the park lies to the right of the fence walked from Madero's west end round to the east side (x east, z south)
        inside = dx * (z - z0) - dz * (x - x0) > 0
      }
    }
    return inside ? best : -best
  }
  for (const p of parts) {
    const worst = Math.min(...planPoints(p).map(gapTo))
    if (worst < 1 - 0.05) out.push(`fence: ${p.id} comes ${worst.toFixed(2)} m from the park's fence (1 m inside it at least)`)
  }
  return out
}
/** roof-laps: the stands' roof sheets, in order round the V, each overlap their neighbour by 5–15 cm (no seam between
 *  them, no wide double sheet), one lifted 6 cm over the other (no two flush) */
export function roofLaps(parts: Part[]): string[] {
  const out: string[] = []
  const sheets = parts.filter((p): p is Canopy => p.kind === 'canopy' && p.id.startsWith('roof-'))
  const order = ['roof-w', ...Array.from({ length: FAN }, (_, k) => `roof-c${k}`), 'roof-e'].map((id) => sheets.find((s) => s.id === id))
  for (let k = 0; k + 1 < order.length; k++) {
    const a = order[k]
    const b = order[k + 1]
    if (!a || !b) {
      out.push(`roof-laps: sheet ${k} or ${k + 1} round the V is missing`)
      continue
    }
    // the overlap along their shared edge, measured across it at the front and back: the lower sheet's edge (its corners
    // 1 and 2 for a, 0 and 3 for b) inside the upper one by lap
    const lift = Math.abs(a.corners[0][1] - RF.y0 - (b.corners[0][1] - RF.y0))
    if (lift < RF.lift - 0.005) out.push(`roof-laps: ${a.id} and ${b.id} are flush (${lift.toFixed(2)} m apart; ${RF.lift} at least)`)
    const upper = a.corners[0][1] > b.corners[0][1] ? a : b
    const lower = upper === a ? b : a
    const edge = lower === a ? [a.corners[1], a.corners[2]] : [b.corners[0], b.corners[3]]
    const plan = upper.corners.map(([x, , z]): V2 => [x, z])
    for (const t of [0.25, 0.5, 0.75]) {
      const q: V3 = [edge[0]![0] + (edge[1]![0] - edge[0]![0]) * t, 0, edge[0]![2] + (edge[1]![2] - edge[0]![2]) * t]
      const d = -polyDist(plan, q[0], q[2])
      if (d < 0.05 - 1e-3 || d > 0.15 + 1e-3) out.push(`roof-laps: ${upper.id} laps ${lower.id} by ${d.toFixed(2)} m at (${q[0].toFixed(1)}, ${q[2].toFixed(1)}) (5–15 cm)`)
    }
  }
  return out
}
/** headroom: under the roof, every seat and the aisle keep 2.1 m clear to the sheets' underside */
export function seatHeadroom(parts: Part[]): string[] {
  const out: string[] = []
  const sheets = parts.filter((p): p is Canopy => p.kind === 'canopy')
  const floors = parts.filter((p): p is Slope | Deck => p.kind === 'slope' || (p.kind === 'deck' && p.id === 'stands-aisle'))
  for (const s of sheets) {
    const [a, b, c, d] = s.corners
    for (let i = 1; i < 10; i++)
      for (let j = 1; j < 20; j++) {
        const [u, w] = [i / 10, j / 20]
        const lerp = (p: V3, q: V3, t: number): V3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]
        const q = lerp(lerp(a, b, u), lerp(d, c, u), w)
        const under = q[1] - s.thick
        for (const f of floors) {
          if (polyDist(f.outline, q[0], q[2]) > 0) continue
          const y = f.kind === 'slope' ? planeY(f.plane, q[0], q[2]) : f.y
          if (under - y < 2.1 - 1e-3) out.push(`headroom: ${s.id} is ${(under - y).toFixed(2)} m over ${f.id} at (${q[0].toFixed(1)}, ${q[2].toFixed(1)}) (2.1 m clear)`)
        }
      }
  }
  return out
}

/** the parts the silhouette can't do without */
const REQUIRED = [
  ...WINGS.map((g) => `office-${g.id}`), 'office-corner',
  'stands-aisle', 'stands-seats-w', 'stands-seats-e', 'stands-dugout-w', 'stands-dugout-e',
  'roof-w', 'roof-e', ...Array.from({ length: FAN }, (_, k) => `roof-c${k}`),
]

/** the landmark's spec for the kit's checkBlueprint: its groups, its site (the offices' tip to the outfield towers),
 *  its own rules, and no flush floors */
export const SPEC: BlueprintSpec = {
  groups: GROUPS,
  required: REQUIRED,
  site: { x: [-62, 112], z: [-66, 84] },
  crossings: [],
  rules: [flushFaces, insideFence, roofLaps, seatHeadroom],
  coplanar: true,
}

/** the landmark's blueprint problems (the kit's checkBlueprint with SPEC): an empty list, or it isn't shown */
export const checkBlueprint = (parts: Part[] = PARTS) => checkKit(parts, SPEC)
