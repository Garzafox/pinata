// PROTOTYPE — the Salón de la Fama del Béisbol Mexicano (Daniel López Salgado y Asociados, 2019): plain, typed data (no
// three.js), every part of docs/reference/places/fundidora/salon-anatomy.md at real scale for its styles to build on.
// Tier N/L, walked round only: the brick blocks are solid; the round plaza, the forecourt and the tip's mirador top
// are walkable. Metres; the origin is ./info.ts ORIGIN (the OSM footprint's area centroid, park (−1190.3, 948.0)),
// ground at y = 0, north −z, east +x; the parts are laid out in three frames along the building's three runs (info W, M,
// E: u along the run, v across it, v + the south side).
//
// ORIENTATION, and the evidence for it
// - THE PLAN is the satellite's (Esri z19, images/salon/satellite-z19.jpg, rectified per frame and scaled by OSM): from
//   the west, a round paved plaza (~33 m across, a slatted pergola round its south rim), the perforated brick tower and
//   its vault (two curved roof surfaces across the run), three batting cages' grey steel roofs south of them, the long
//   ribbed barrel vault (the hall, 57 × 19 m) with the two-storey north wing along the canal (a seating terrace on its
//   roof), the two tall blocks at the bend, then the east run: the low garden wing (a roof garden with an oval walk), the
//   south bays, the portal, the east wing, the chimney, the low sign wing out to the round tip over the canal.
// - THE SILHOUETTE is the aerials': w04 (La Razón, from the west, the Cerro de la Silla behind) and w05 (FAHHO, from the
//   north-north-west across the canal): every block ends in the "Mitras" profile, a high north wall and a quarter vault
//   sweeping down to the south (the architect: the vaults recall the Cerro de las Mitras); the tallest at the hall's east
//   end, a lower one east of it; the west tower's vault rises to the east over its perforated west wall.
// - THE ENTRANCE is on the south-east, onto the diamond-paved forecourt (w01, MiLB: the portal's deep segmental arch over
//   a glass front, the pitcher statue on a gravel bed to its west, the lettered wall running east from it with a lawn
//   berm in front, the chimney behind): the satellite has the diamond paving there, south of the round tip.
// - Not here: gate A8's canopy (the accesos landmark), the park's water (the canal, and the jet pool along the north
//   wall: park.json's water ring), the park's paths and the promenade to gate A8 (the forecourt runs up to its edge),
//   the low rim wall/ramp round the tip and the cages' nets (style details), the service drives to the south face.
//
// CONNECTION: every part reaches the ground through parts it touches; the kit's checkBlueprint (../kit/check.ts, with
// SPEC at the end) proves it, with this landmark's own rules: no two solids' faces flush in one plane (they flicker),
// and every block stands inside the OSM footprint.
import { type BlueprintSpec, checkBlueprint as checkKit } from '../kit/check'
import { polyDist } from '../kit/geometry'
import type { Box, Canopy, Deck, Group, Hall, Part, Role, Sign, Slope, V2, V3, Vessel } from '../kit/parts'
import { E, FOOTPRINT, type Frame, M, W, park, yawX, yawZ } from './info'

/** the landmark's groups (the anatomy's parts) */
export type SalonGroup = 'W1' | 'W2' | 'W3' | 'H1' | 'N1' | 'T1' | 'S1' | 'P1' | 'C1' | 'X1' | 'G1'
export const GROUPS: Record<SalonGroup, string> = {
  W1: 'the round plaza at the west end and the slatted pergola round its south rim',
  W2: 'the west tower: the perforated brick block and its vault rising east',
  W3: 'the three batting cages\' steel roofs south of the west tower',
  H1: 'the hall: the long ribbed barrel vault on its brick walls',
  N1: 'the north wings along the canal (two storeys) and the seating terrace on their roof',
  T1: 'the two tall Mitras blocks at the bend: high north walls, quarter vaults sweeping south',
  S1: 'the east run: the garden wing and its roof garden, the south bays, the east wing',
  P1: 'the portal (the deep-arched glass entrance), the pitcher statue, the lettered sign wing',
  C1: 'the brick chimney',
  X1: 'the tip: the half-round mirador over the canal',
  G1: 'the forecourt: the diamond paving before the portal',
}

// ── dimensions (metres) ───────────────────────────────────────────────────────────────────────────────────────────

/** the round plaza (W frame): its centre, radius, the pergola ring's inner and outer radii and height */
const PLAZA = { u: -91, v: 0, r: 16.5, y: 0.1 }
const PERGOLA = { r0: 15, r1: 17.8, y: 3.0, t: 0.15 }
/** the west tower (W): the perforated block, its vault (low over the block's top, high at its east wall) */
const TOWER = { u0: -72, u1: -64, v0: -15, v1: 1.5, h: 13 }
const TVAULT = { u1: -46, v0: -12.5, low: 13, high: 18, flat: 3 }
/** the batting cages' roofs (W), on posts */
const CAGES = { u0: -71, u1: -49, y: 4.5, t: 0.12, rows: [[3, 7.5], [8, 12.5], [13, 17.5]] as V2[] }
/** the hall (W): its plan, wall height (the vault's springing) and crown */
const HALL = { u0: -46, u1: 11, v0: 1.5, v1: 20.5, spring: 11.5, crown: 15 }
/** the north wing (W, then M) and the seating terrace on its roof */
const NORTH = { v0: -12, h: 8 }
const NORTH_M = { u0: 5, u1: 27, v0: -11, v1: 1.5, h: 7.5 }
const SEATS = { u0: -38, u1: -21, v0: -10, v1: -3, h: 1.2 }
/** the Mitras blocks (M): high north wall, quarter vault down to the south wall */
const MITRAS1 = { u0: 7.5, u1: 27, v0: 1.5, v1: 23, low: 12, high: 24, flat: 3 }
const MITRAS2 = { u0: 27, u1: 45, v0: -11, v1: 23, low: 11, high: 19, flat: 3 }
/** the east run (E): the garden wing (low, its roof a garden), the south bays (stepping up toward the portal), the
 *  portal (piers, head, the lobby behind the arch, its glass), the east wing */
const GARDEN = { u0: 40, u1: 75, v0: -4, v1: 12, h: 6.5 }
// (w01: nothing stands west of the portal at its front, only sky over the lawn berm: the bays are low, set back 6 m
// behind the portal's front, the berm before them; the satellite's three stepping roofs)
const BAYS: [string, number, number, number][] = [['bahia-1', 40, 50, 4.5], ['bahia-2', 50, 59, 5], ['bahia-3', 59, 68, 5.5]]
const BAY = { v0: 12, v1: 24 }
/** the portal (w01, w06): a tall square brick block, its arch spanning nearly the whole of it between thin piers, the
 *  arch's crown (the head's underside) near its top; the lobby behind, its glass front filling the opening */
const PORTAL = { u0: 68, u1: 82, v0: 12, v1: 30, pier: 1.5, h: 17.5, head: 14.6, lobby: 24 }
/** the east wing: its quarter vault rising to the east (w01, w06: the tall arched window in its high east end) */
const EAST = { u0: 75, u1: 91, v0: -4, v1: 12, low: 10, high: 14, flat: 2 }
/** the chimney (E): a square brick stack by the east wing's north-west corner (w02, w05) */
const STACK = { u: 73.3, v: -2.3, w: 2.6, h: 28 }
/** the sign wing: the low lettered wall running east-north-east from the portal to the tip (w01; the satellite's pale
 *  strip), its width and height */
const SIGN_WING = { from: [81.3, 26.6] as V2, to: [106, 19.6] as V2, w: 5, h: 5.5 }
/** the lettering's height (its middle over the ground: w01, the letters about mid-wall) */
const SIGN_Y = 2.4
/** the tip's mirador: a half-round terrace over the canal, against the east wing's east wall */
const TIP = { u: 91, v: 7, r: 11, h: 3.2 }
/** paving tops (10 cm over the ground) */
const PAVE = 0.1
/** the roof garden 6 cm over the garden wing's top */
const ROOF = 0.06

/** the massing's tints */
const PAINT = {
  /** the red brick (w01: an orange-red brick, its vaults the same brick) */
  brick: '#b8613f',
  vault: '#b0583a',
  /** the dark glass of the portal (w01), the cages' grey steel roofs, the pergola's slats */
  glass: '#2f3a40',
  steel: '#7d8285',
  pergola: '#4b4f52',
  /** the pale paving (w01: concrete with brick diamonds, the style's to inlay), the round plaza's pale grid */
  pave: '#d7cfc0',
  plaza: '#dcd8cf',
  /** the roof garden, the seats (white chairs), the statue's dark stone, the letters (black) */
  green: '#6f8f4a',
  seats: '#e8e6e0',
  statue: '#5f625f',
  letters: '#1e1e1e',
} as const
/** a part with a massing tint */
const paint = <T extends Part>(p: T, c: string): T => ({ ...p, paint: c })

// ── builders ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** a box in a frame over u0…u1, v0…v1, from y0 up h */
function block(f: Frame, id: string, group: Group, role: Role, u0: number, u1: number, v0: number, v1: number, h: number, y0 = 0): Box {
  return { kind: 'box', id, group, role, at: f.at3((u0 + u1) / 2, y0, (v0 + v1) / 2), size: [u1 - u0, h, v1 - v0], yaw: f.yaw }
}
/** a rectangle in a frame, as a plan outline */
const rect = (f: Frame, u0: number, u1: number, v0: number, v1: number): V2[] => [f.at(u0, v0), f.at(u1, v0), f.at(u1, v1), f.at(u0, v1)]
/** a floor: its top at y, solid down to `down` under it (default: to the ground) */
const floor = (id: string, group: Group, role: Role, outline: V2[], y: number, down = y): Deck => ({ kind: 'deck', id, group, role, y, thick: down, rails: false, outline })

/** the Mitras section, `w` across (its +x the high side): the low wall, a quarter vault rising to a flat top `flat`
 *  wide, the high wall (the vault's tangent level at the top, upright at the low wall) */
function mitras(w: number, low: number, high: number, flat: number): V2[] {
  const h = w / 2
  const xc = h - flat
  const a = w - flat
  const out: V2[] = [[-h, 0], [h, 0], [h, high]]
  for (let k = 0; k <= 8; k++) {
    const t = (k / 8) * (Math.PI / 2)
    out.push([xc - a * Math.sin(t), low + (high - low) * Math.cos(t)])
  }
  return out
}
/** a block ending in the Mitras profile. `along`: its length runs along u (the high side north, at −v) or along v
 *  (the high side east, at +u) */
function wave(f: Frame, id: string, group: Group, along: 'u' | 'v', u0: number, u1: number, v0: number, v1: number, low: number, high: number, flat: number): Hall {
  const lenU = along === 'u'
  const width = lenU ? v1 - v0 : u1 - u0
  return {
    kind: 'hall', id, group, role: 'rust', at: f.at((u0 + u1) / 2, (v0 + v1) / 2), yaw: lenU ? f.yawLong : f.yawAcross,
    length: lenU ? u1 - u0 : v1 - v0, width, eaves: low, ridge: high, section: mitras(width, low, high, flat),
  }
}
/** the hall's section: walls to the springing, a segmental vault to the crown */
function segmental(w: number, spring: number, crown: number): V2[] {
  const h = w / 2
  const rise = crown - spring
  const r = (h * h + rise * rise) / (2 * rise)
  const yc = crown - r
  const a = Math.asin(h / r)
  const out: V2[] = [[-h, 0], [h, 0]]
  for (let k = 0; k <= 12; k++) {
    const t = a - (k / 12) * 2 * a
    out.push([r * Math.sin(t), yc + r * Math.cos(t)])
  }
  return out
}
/** a box along a plan segment a → b, `w` wide, from y0 up h */
function boxAlong(id: string, group: Group, role: Role, a: V2, b: V2, w: number, h: number, y0 = 0): Box {
  const d: V2 = [b[0] - a[0], b[1] - a[1]]
  const len = Math.hypot(d[0], d[1])
  return { kind: 'box', id, group, role, at: [(a[0] + b[0]) / 2, y0, (a[1] + b[1]) / 2], size: [len, h, w], yaw: yawX([d[0] / len, d[1] / len]) }
}
/** a flat sheet on posts over the ring between radii r0 and r1, from angle a0 to a1 (degrees, in a frame: 0 along u,
 *  90 along v) round a centre */
function ringSheet(f: Frame, id: string, group: Group, role: Role, c: V2, r0: number, r1: number, a0: number, a1: number, y: number, t: number): Canopy {
  const p = (r: number, a: number): V3 => {
    const q = a * (Math.PI / 180)
    return f.at3(c[0] + r * Math.cos(q), y, c[1] + r * Math.sin(q))
  }
  return { kind: 'canopy', id, group, role, corners: [p(r0, a0), p(r1, a0), p(r1, a1), p(r0, a1)], thick: t, posts: true }
}

// ── W1–W3 · the west end ─────────────────────────────────────────────────────────────────────────────────────────

function westEnd(): Part[] {
  const out: Part[] = []
  // W1: the round plaza (24 sides) and the pergola round its south rim, from east-south-east round to the west
  const ring: V2[] = Array.from({ length: 24 }, (_, k): V2 => {
    const q = (k / 24) * 2 * Math.PI
    return W.at(PLAZA.u + PLAZA.r * Math.cos(q), PLAZA.v + PLAZA.r * Math.sin(q))
  })
  out.push(paint(floor('plaza-circular', 'W1', 'concrete', ring, PLAZA.y), PAINT.plaza))
  const arcs: V2[] = [[15, 56], [56, 97], [97, 138], [138, 179]]
  arcs.forEach(([a0, a1], k) => out.push(paint(ringSheet(W, `pergola-anillo-${k + 1}`, 'W1', 'steel', [PLAZA.u, PLAZA.v], PERGOLA.r0, PERGOLA.r1, a0, a1, PERGOLA.y, PERGOLA.t), PAINT.pergola)))
  // W2: the perforated tower, its vault east of it rising to its east wall
  out.push(
    paint(block(W, 'torre-oeste', 'W2', 'rust', TOWER.u0, TOWER.u1, TOWER.v0, TOWER.v1, TOWER.h), PAINT.brick),
    paint(wave(W, 'boveda-oeste', 'W2', 'v', TOWER.u1, TVAULT.u1, TVAULT.v0, TOWER.v1, TVAULT.low, TVAULT.high, TVAULT.flat), PAINT.vault),
  )
  // W3: the batting cages' steel roofs on posts
  CAGES.rows.forEach(([v0, v1], k) => {
    const corners: [V3, V3, V3, V3] = [W.at3(CAGES.u0, CAGES.y, v0), W.at3(CAGES.u1, CAGES.y, v0), W.at3(CAGES.u1, CAGES.y, v1), W.at3(CAGES.u0, CAGES.y, v1)]
    out.push(paint({ kind: 'canopy', id: `jaula-${k + 1}`, group: 'W3', role: 'steel', corners, thick: CAGES.t, posts: true }, PAINT.steel))
  })
  return out
}

// ── H1, N1, T1 · the hall, the north wing, the Mitras ────────────────────────────────────────────────────────────

function middle(): Part[] {
  const hall: Hall = {
    kind: 'hall', id: 'nave', group: 'H1', role: 'rust', at: W.at((HALL.u0 + HALL.u1) / 2, (HALL.v0 + HALL.v1) / 2), yaw: W.yawLong,
    length: HALL.u1 - HALL.u0, width: HALL.v1 - HALL.v0, eaves: HALL.spring, ridge: HALL.crown, section: segmental(HALL.v1 - HALL.v0, HALL.spring, HALL.crown),
  }
  return [
    paint(hall, PAINT.vault),
    paint(block(W, 'ala-norte', 'N1', 'rust', HALL.u0, HALL.u1, NORTH.v0, HALL.v0, NORTH.h), PAINT.brick),
    paint(block(M, 'ala-norte-m', 'N1', 'rust', NORTH_M.u0, NORTH_M.u1, NORTH_M.v0, NORTH_M.v1, NORTH_M.h), PAINT.brick),
    paint(block(W, 'gradas', 'N1', 'white', SEATS.u0, SEATS.u1, SEATS.v0, SEATS.v1, SEATS.h, NORTH.h), PAINT.seats),
    paint(wave(M, 'mitras-1', 'T1', 'u', MITRAS1.u0, MITRAS1.u1, MITRAS1.v0, MITRAS1.v1, MITRAS1.low, MITRAS1.high, MITRAS1.flat), PAINT.vault),
    paint(wave(M, 'mitras-2', 'T1', 'u', MITRAS2.u0, MITRAS2.u1, MITRAS2.v0, MITRAS2.v1, MITRAS2.low, MITRAS2.high, MITRAS2.flat), PAINT.vault),
  ]
}

// ── S1, P1, C1, X1 · the east run ────────────────────────────────────────────────────────────────────────────────

function eastRun(): Part[] {
  const out: Part[] = [
    paint(block(E, 'ala-jardin', 'S1', 'rust', GARDEN.u0, GARDEN.u1, GARDEN.v0, GARDEN.v1, GARDEN.h), PAINT.brick),
    paint(floor('jardin-azotea', 'S1', 'green', rect(E, GARDEN.u0 + 0.4, GARDEN.u1 - 0.4, GARDEN.v0 + 0.4, GARDEN.v1 - 0.4), GARDEN.h + ROOF, ROOF), PAINT.green),
    ...BAYS.map(([id, u0, u1, h]) => paint(block(E, id, 'S1', 'rust', u0, u1, BAY.v0, BAY.v1, h), PAINT.brick)),
    paint(wave(E, 'ala-este', 'S1', 'v', EAST.u0, EAST.u1, EAST.v0, EAST.v1, EAST.low, EAST.high, EAST.flat), PAINT.vault),
  ]
  // P1: the portal: two piers, the head over the arch, the lobby behind it and its glass front 6 m back
  const P = PORTAL
  out.push(
    paint(block(E, 'portal-pilar-o', 'P1', 'rust', P.u0, P.u0 + P.pier, P.v0, P.v1, P.h), PAINT.brick),
    paint(block(E, 'portal-pilar-e', 'P1', 'rust', P.u1 - P.pier, P.u1, P.v0, P.v1, P.h), PAINT.brick),
    paint(block(E, 'portal-cabeza', 'P1', 'rust', P.u0 + P.pier, P.u1 - P.pier, P.v0, P.v1, P.h - P.head, P.head), PAINT.brick),
    paint(block(E, 'portal-cuerpo', 'P1', 'rust', P.u0 + P.pier, P.u1 - P.pier, P.v0, P.lobby, P.head), PAINT.brick),
    paint(block(E, 'portal-vidrio', 'P1', 'glass', P.u0 + P.pier + 0.1, P.u1 - P.pier - 0.1, P.lobby, P.lobby + 0.1, P.head - 0.1), PAINT.glass),
  )
  // the pitcher statue on its gravel bed west of the walk (MiLB), a stone figure on a low plinth
  const statue: Vessel = {
    kind: 'vessel', id: 'estatua-pitcher', group: 'P1', role: 'steel', at: E.at3(66.2, 0, 33), sides: 8,
    profile: [[0.7, 0], [0.7, 0.4], [0.35, 0.4], [0.4, 1.4], [0.5, 2.1], [0.3, 2.5], [0.22, 2.8], [0, 2.85]],
  }
  out.push(paint(statue, PAINT.statue))
  // the sign wing and its letters on its south face (w01)
  const a = E.at(...SIGN_WING.from)
  const b = E.at(...SIGN_WING.to)
  const wing = boxAlong('ala-letrero', 'P1', 'rust', a, b, SIGN_WING.w, SIGN_WING.h)
  out.push(paint(wing, PAINT.brick))
  const d: V2 = [(b[0] - a[0]) / Math.hypot(b[0] - a[0], b[1] - a[1]), (b[1] - a[1]) / Math.hypot(b[0] - a[0], b[1] - a[1])]
  const south: V2 = [-d[1], d[0]]
  const mid: V2 = [(a[0] + b[0]) / 2 + south[0] * (SIGN_WING.w / 2) - d[0] * 3, (a[1] + b[1]) / 2 + south[1] * (SIGN_WING.w / 2) - d[1] * 3]
  const sign: Sign = { kind: 'sign', id: 'sign-salon', group: 'P1', role: 'white', text: 'SALÓN DE LA FAMA DEL BEISBOL MEXICANO', at: [mid[0], SIGN_Y, mid[1]], yaw: yawZ(south), size: [12, 1.8] }
  out.push(paint(sign, PAINT.letters))
  // C1: the chimney
  out.push(paint(block(E, 'chimenea', 'C1', 'rust', STACK.u - STACK.w / 2, STACK.u + STACK.w / 2, STACK.v - STACK.w / 2, STACK.v + STACK.w / 2, STACK.h), PAINT.brick))
  // X1: the half-round mirador against the east wing's east wall
  const ue = E.u
  const aim = Math.atan2(ue[0], ue[1])
  const tip: Vessel = {
    kind: 'vessel', id: 'mirador-punta', group: 'X1', role: 'rust', at: E.at3(TIP.u, 0, TIP.v), sides: 12,
    profile: [[0, 0], [TIP.r, 0], [TIP.r, TIP.h], [0, TIP.h]], sweep: [aim - Math.PI / 2, aim + Math.PI / 2],
  }
  out.push(paint(tip, PAINT.brick))
  return out
}

// ── G1 · the forecourt ───────────────────────────────────────────────────────────────────────────────────────────

/** the promenade to gate A8 (park.json's plaza ring): its north-west edge, park points, in the landmark's frame */
const PROMENADE: [V2, V2] = [park([-1058.3, 872.3]), park([-1094.7, 956.7])]
/** the frame-E point on the promenade's edge at v */
function promenadeAt(v: number): V2 {
  const toE = ([x, z]: V2): V2 => [x * E.u[0] + z * E.u[1], x * E.v[0] + z * E.v[1]]
  const [p, q] = PROMENADE.map(toE) as [V2, V2]
  const t = (v - p[1]) / (q[1] - p[1])
  return [p[0] + (q[0] - p[0]) * t, v]
}

function forecourt(): Part[] {
  const tuck = PORTAL.v1 - 0.3
  const e1 = promenadeAt(33.5)
  const e2 = promenadeAt(39)
  const outline: V2[] = [
    E.at(67.5, tuck), E.at(PORTAL.u1, tuck), E.at(PORTAL.u1 + 0.3, 30.5), E.at(96, 31.5), E.at(e1[0], e1[1]), E.at(e2[0], e2[1]), E.at(82, 39.5), E.at(67.5, 37),
  ]
  return [paint(floor('plaza-diamante', 'G1', 'concrete', outline, PAVE), PAINT.pave), ...berms()]
}

/** a lawn berm: its outline (frame E) and the plane through three of its points at heights over the ground */
function berm(id: string, outline: V2[], plane: [number, number, number][]): Slope {
  const P = plane.map(([u, v, y]): V3 => E.at3(u, y, v)) as [V3, V3, V3]
  return paint({ kind: 'slope', id, group: 'G1', role: 'green', outline: outline.map(([u, v]) => E.at(u, v)), plane: P, holes: [] }, PAINT.green)
}

/** the lawn berms (w01): one before the lettered wall, low (30 cm) on the forecourt's edge (8 cm off it) rising toward
 *  the tip against the wall (its back edge 30 cm into the wall); one before the low bays west of the portal, 2.2 m
 *  against them (30 cm into them), down to 30 cm at its front, clear of the tall Mitras block's east wall, behind the
 *  pitcher's bed (w01: only sky and this berm west of the portal) */
function berms(): Slope[] {
  const [f, t] = [SIGN_WING.from, SIGN_WING.to]
  const L = Math.hypot(t[0] - f[0], t[1] - f[1])
  const d: V2 = [(t[0] - f[0]) / L, (t[1] - f[1]) / L]
  const n: V2 = [-d[1], d[0]]
  const face = (s: number): V2 => [f[0] + d[0] * s + n[0] * (SIGN_WING.w / 2 - 0.3), f[1] + d[1] * s + n[1] * (SIGN_WING.w / 2 - 0.3)]
  const [b1, b2] = [face(4.5), face(22)]
  // the forecourt's north edge (82.3, 30.5) → (96, 31.5) → its corner on the promenade at v 33.5, 8 cm north of it
  const edge = (u: number): V2 => (u <= 96 ? [u, 30.5 + (u - 82.3) / 13.7 - 0.08] : [u, 31.5 + ((u - 96) * 2) / (promenadeAt(33.5)[0] - 96) - 0.08])
  const sign = berm('berma-letrero', [b1, b2, edge(107), edge(96), edge(b1[0])], [[...edge(b1[0]), 0.3], [...b1, 0.45], [...b2, 1.4]])
  // (to the portal's west pier, 30 cm into it, short of the forecourt's corner tucked under it and of the pitcher's bed)
  const BAY_BERM: V2[] = [[42.3, BAY.v1 - 0.3], [PORTAL.u0 + 0.3, BAY.v1 - 0.3], [PORTAL.u0 + 0.3, PORTAL.v1 - 0.36], [67.44, PORTAL.v1 - 0.36], [67.44, 30.3], [60.4, 30.3], [60.4, 31.5], [41.2, 31.5]]
  const bays = berm('berma-bahias', BAY_BERM, [[42.3, BAY.v1 - 0.3, 2.2], [60.4, BAY.v1 - 0.3, 2.2], [60.4, 31.5, 0.3]])
  return [sign, bays]
}

export const PARTS: Part[] = [...westEnd(), ...middle(), ...eastRun(), ...forecourt()]

// ── the landmark's own rules ──────────────────────────────────────────────────────────────────────────────────────

type Face = { id: string; n: V2 | 'up'; d: number; t0: number; t1: number; y0: number; y1: number; plan?: V2[] }
/** the flat faces of the solids whose faces can meet another's in one plane: a box's four sides and its top */
function facesOf(p: Part): Face[] {
  const out: Face[] = []
  if (p.kind !== 'box') return out
  const c: V2 = [p.at[0], p.at[2]]
  const yaw = p.yaw ?? 0
  const ex: V2 = [Math.cos(yaw), -Math.sin(yaw)]
  const ez: V2 = [Math.sin(yaw), Math.cos(yaw)]
  const [sx, sz] = [p.size[0], p.size[2]]
  const y0 = p.at[1]
  const y1 = y0 + p.size[1]
  const side = (n: V2, half: number, off: number) => {
    const t: V2 = [-n[1], n[0]]
    const m = c[0] * t[0] + c[1] * t[1]
    out.push({ id: p.id, n, d: c[0] * n[0] + c[1] * n[1] + off, t0: m - half, t1: m + half, y0, y1 })
  }
  for (const k of [1, -1]) {
    side([ex[0] * k, ex[1] * k], sz / 2, sx / 2)
    side([ez[0] * k, ez[1] * k], sx / 2, sz / 2)
  }
  const [a, b] = [sx / 2, sz / 2]
  const plan = ([[-a, -b], [a, -b], [a, b], [-a, b]] as V2[]).map(([i, j]): V2 => [c[0] + ex[0] * i + ez[0] * j, c[1] + ex[1] * i + ez[1] * j])
  out.push({ id: p.id, n: 'up', d: y1, t0: 0, t1: 0, y0: 0, y1: 0, plan })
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
/** flush: no two blocks' faces lie in one plane facing the same way where they overlap (they flicker from afar); faces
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

/** the parts that are the museum itself (not its plazas, pergola, cages, statue or forecourt) */
const BUILT = /^(torre|boveda|nave|ala-|gradas|mitras|bahia|portal|chimenea|mirador|jardin)/
/** the plan points a building part stands on: a box's corners, a hall's plan corners, a vessel's rim points, a deck's
 *  outline */
function planOf(p: Part): V2[] {
  if (p.kind === 'box') return facesOf(p).find((f) => f.n === 'up')!.plan!
  if (p.kind === 'deck') return p.outline
  if (p.kind === 'hall') {
    const ex: V2 = [Math.cos(p.yaw), -Math.sin(p.yaw)]
    const ez: V2 = [Math.sin(p.yaw), Math.cos(p.yaw)]
    return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as V2[]).map(([i, j]): V2 => [p.at[0] + (ex[0] * i * p.width) / 2 + (ez[0] * j * p.length) / 2, p.at[1] + (ex[1] * i * p.width) / 2 + (ez[1] * j * p.length) / 2])
  }
  if (p.kind === 'vessel') {
    const r = Math.max(...p.profile.map(([q]) => q))
    const [a0, a1] = p.sweep ?? [0, 2 * Math.PI]
    return Array.from({ length: 9 }, (_, k): V2 => {
      const a = a0 + ((a1 - a0) * k) / 8
      return [p.at[0] + r * Math.sin(a), p.at[2] + r * Math.cos(a)]
    })
  }
  return []
}
/** footprint: every part of the museum stands within the OSM footprint (grown by 1.5 m: OSM's ±1–2 m) */
export function insideFootprint(parts: Part[]): string[] {
  const out: string[] = []
  for (const p of parts) {
    if (!BUILT.test(p.id)) continue
    const worst = planOf(p).reduce<{ d: number; at?: V2 }>((w, q) => {
      const d = polyDist(FOOTPRINT, q[0], q[1])
      return d > w.d ? { d, at: q } : w
    }, { d: -Infinity })
    if (worst.d > 1.5) out.push(`footprint: ${p.id} stands ${worst.d.toFixed(1)} m outside the OSM footprint at (${worst.at!.map((c) => c.toFixed(1)).join(', ')})`)
  }
  return out
}

/** the parts the silhouette can't do without */
const REQUIRED = [
  'plaza-circular', 'torre-oeste', 'boveda-oeste', 'nave', 'ala-norte', 'ala-norte-m', 'mitras-1', 'mitras-2', 'ala-jardin', 'bahia-1', 'bahia-2', 'bahia-3',
  'ala-este', 'portal-pilar-o', 'portal-pilar-e', 'portal-cabeza', 'portal-vidrio', 'ala-letrero', 'sign-salon', 'chimenea', 'mirador-punta', 'plaza-diamante',
]

/** the landmark's spec for the kit's checkBlueprint: all its groups, its site (the round plaza to the forecourt), its own
 *  rules, and no flush floors */
export const SPEC: BlueprintSpec = {
  groups: GROUPS,
  required: REQUIRED,
  site: { x: [-115, 115], z: [-60, 55] },
  crossings: [],
  rules: [flushFaces, insideFootprint],
  coplanar: true,
}

/** the landmark's blueprint problems (the kit's checkBlueprint with SPEC): an empty list, or it isn't shown */
export const checkBlueprint = (parts: Part[] = PARTS) => checkKit(parts, SPEC)

