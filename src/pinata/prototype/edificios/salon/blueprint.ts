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
// - THE ENTRANCE is at the east run's south-east corner, facing east-north-east up the diamond-paved forecourt toward
//   the promenade and gate A8 (w01, MiLB: the portal's deep segmental arch over a glass front, the pitcher statue on a
//   gravel bed by its south pier, the lettered wall running from its north pier out toward the tip with a lawn berm
//   before it, the chimney and the east wing's arched high end over that wall): the satellite's diamond walk runs along
//   the run from the promenade to the portal block's east end, the lawn wedge north of it before the long pale strip of
//   the lettered wing; in w01 the portal front and the lettered wall meet in a hollow corner at the north pier (the one
//   receding, the other coming toward the camera), which a portal facing south-south-east (rounds 1–2) can't give.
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
import { E, FOOTPRINT, type Frame, M, W, park, yawZ } from './info'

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
/** the portal (w01, w06, the satellite; round 3): a broad brick block facing east-north-east (+u) up the forecourt, a
 *  little wider than it is tall (w01, read against the lettered wall and the doors), its arch spanning nearly the whole
 *  front between thin piers (each 8 % of it, w01): the north pier stands behind the lettered wall's face, so the wall's
 *  face runs on into the arch as its north reveal; the arch's crown (the head's underside) near the top; the glass front
 *  8 m back under the deep soffit, the lobby behind it. `glass`: the glass front's u */
export const PORTAL = { u0: 63, u1: 79, v0: 14.4, v1: 33.2, pier: 1.6, h: 17.5, head: 15.4, glass: 71 }
// (the satellite's three stepping roofs west of the portal block, their shadows on the roof garden, and w05's tall block
// behind the roof garden: 13–15 m again (round 2 lowered them so w01 showed nothing west of the portal, but with the
// portal facing up the forecourt they stand behind it from there); the lawn berm before them, the last one 0.3 m into
// the portal's west face)
const BAYS: [string, number, number, number][] = [['bahia-1', 40, 48, 13], ['bahia-2', 48, 56, 14], ['bahia-3', 56, PORTAL.u0 + 0.3, 15]]
const BAY = { v0: 12, v1: 24 }
/** the east wing: its quarter vault rising to the east from just over the lettered wall to its high east wall with the big
 *  arched window (w01: the vault's foot over the wall top by the chimney, its high end 20 m east of the portal's front,
 *  standing well over the wall; the satellite's red vault u 75–91 run on 8 m over the tip's pale roof to where w01 puts the high end) */
const EAST = { u0: 75, u1: 99, v0: -4, v1: 12, low: 8.6, high: 15, flat: 2 }
/** the chimney (E): a square brick stack by the east wing's north-west corner (w02, w05) */
const STACK = { u: 73.3, v: -2.3, w: 2.66, h: 28 }
/** the lettered wing: the long wall running from the portal's north pier along the run out to the tip (w01, w06; the
 *  satellite's long pale strip, v 13–18.5), its face (v1) the plane of the arch's north reveal, 7.5 m: a little under
 *  half the portal (w01: 0.48 of the pier where they meet, the wall a few metres nearer), its back 0.5 m into the east
 *  wing */
const SIGN_WING = { u0: PORTAL.u1, u1: 106, v0: 11.5, v1: PORTAL.v0 + PORTAL.pier, h: 7.5 }
/** the lettering (w01): two lines about as long as the portal is wide (15 m), starting 1.8 m past the pier, filling
 *  the wall's middle band (1.6–4.4 m up) */
const LETTERS = { u0: PORTAL.u1 + 1.8, w: 15, h: 2.8, y: 3.0 }
/** the link behind the north pier: the slot between the garden wing and the portal block filled, 0.3 m into each,
 *  under the lettered wing's height */
const LINK = { u0: PORTAL.u0 + 0.3, u1: PORTAL.u1 + 0.3, v0: GARDEN.v1 - 0.3, v1: PORTAL.v0 + 0.3, h: 7 }
/** the tip's mirador: a half-round terrace over the canal, against the east wing's east wall, behind the lettered wing
 *  (0.3 m into it) */
const TIP = { u: EAST.u1, v: 6, r: 6, h: 3.2 }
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
  // P1: the portal, facing +u: its north and south piers the block's whole depth, the head over the arch, the lobby
  // behind the glass front 8 m back, the link behind the north pier
  const P = PORTAL
  const [o0, o1] = [P.v0 + P.pier, P.v1 - P.pier]
  out.push(
    paint(block(E, 'portal-pilar-n', 'P1', 'rust', P.u0, P.u1, P.v0, o0, P.h), PAINT.brick),
    paint(block(E, 'portal-pilar-s', 'P1', 'rust', P.u0, P.u1, o1, P.v1, P.h), PAINT.brick),
    paint(block(E, 'portal-cabeza', 'P1', 'rust', P.u0, P.u1, o0, o1, P.h - P.head, P.head), PAINT.brick),
    paint(block(E, 'portal-cuerpo', 'P1', 'rust', P.u0, P.glass, o0, o1, P.head), PAINT.brick),
    paint(block(E, 'portal-vidrio', 'P1', 'glass', P.glass, P.glass + 0.1, o0 + 0.1, o1 - 0.1, P.head - 0.1), PAINT.glass),
    paint(block(E, 'portal-enlace', 'P1', 'rust', LINK.u0, LINK.u1, LINK.v0, LINK.v1, LINK.h), PAINT.brick),
  )
  // the pitcher statue on his gravel bed by the south pier, 1.6 m out from the portal's front (w01, MiLB), a stone
  // figure on a low plinth
  const statue: Vessel = {
    kind: 'vessel', id: 'estatua-pitcher', group: 'P1', role: 'steel', at: E.at3(P.u1 + 1.6, 0, 30.2), sides: 8,
    profile: [[0.7, 0], [0.7, 0.4], [0.35, 0.4], [0.4, 1.4], [0.5, 2.1], [0.3, 2.5], [0.22, 2.8], [0, 2.85]],
  }
  out.push(paint(statue, PAINT.statue))
  // the lettered wing and its letters on its south face (w01)
  const W_ = SIGN_WING
  out.push(paint(block(E, 'ala-letrero', 'P1', 'rust', W_.u0, W_.u1, W_.v0, W_.v1, W_.h), PAINT.brick))
  const L = LETTERS
  const sign: Sign = { kind: 'sign', id: 'sign-salon', group: 'P1', role: 'white', text: 'SALÓN DE LA FAMA DEL BEISBOL MEXICANO', at: E.at3(L.u0 + L.w / 2, L.y, W_.v1), yaw: yawZ(E.v), size: [L.w, L.h] }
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
/** a park point (x, z) in frame E (u, v) */
const toE = ([x, z]: V2): V2 => [x * E.u[0] + z * E.u[1], x * E.v[0] + z * E.v[1]]
/** the frame-E point on the promenade's edge at v */
function promenadeAt(v: number): V2 {
  const [p, q] = PROMENADE.map(toE) as [V2, V2]
  const t = (v - p[1]) / (q[1] - p[1])
  return [p[0] + (q[0] - p[0]) * t, v]
}
/** where the line from a along d meets the promenade's edge (frame E) */
function promenadeCross(a: V2, d: V2): V2 {
  const [p, q] = PROMENADE.map(toE) as [V2, V2]
  const e: V2 = [q[0] - p[0], q[1] - p[1]]
  const s = ((p[0] - a[0]) * e[1] - (p[1] - a[1]) * e[0]) / (d[0] * e[1] - d[1] * e[0])
  return [a[0] + d[0] * s, a[1] + d[1] * s]
}

/** the lawn's kerb before the lettered wall (w01: it leaves the wall 10 m past the portal and runs out to the promenade,
 *  the walk south of it): its start, 0.3 m off the wall, and its direction */
const KERB = { at: [PORTAL.u1 + 11, SIGN_WING.v1 + 0.3] as V2, d: [0.9, 0.432] as V2 }
/** the pitcher's bed of grey stones (w01, w06): under the arch along the south pier from the glass to the front, and out
 *  past the front along the walk's south side (the style lays it, as two quads; the forecourt leaves it out) */
export const BED: V2[][] = [
  [[PORTAL.glass + 0.3, 27.8], [PORTAL.u1, 28.45], [PORTAL.u1, PORTAL.v1 - PORTAL.pier - 0.1], [PORTAL.glass + 0.3, PORTAL.v1 - PORTAL.pier - 0.1]],
  [[PORTAL.u1, 28.45], [94, 29.4], [94, 36.9], [PORTAL.u1, 36.9]],
]

/** the forecourt: from the glass front under the arch (0.3 m off the reveal) out along the lettered wall to the lawn's
 *  kerb, along the kerb to the promenade, down the promenade's edge, back along the bed's edges (8–10 cm off them) */
function forecourt(): Part[] {
  const g = PORTAL.glass + 0.3
  const k1 = promenadeCross(KERB.at, KERB.d)
  const outline: V2[] = [[g, SIGN_WING.v1 + 0.3], KERB.at, k1, promenadeAt(37), [94.1, 37], [94.1, 29.3], [g, 27.7]]
  return [paint(floor('plaza-diamante', 'G1', 'concrete', outline.map(([u, v]) => E.at(u, v)), PAVE), PAINT.pave), ...berms()]
}

/** a lawn berm: its outline (frame E) and the plane through three of its points at heights over the ground */
function berm(id: string, outline: V2[], plane: [number, number, number][]): Slope {
  const P = plane.map(([u, v, y]): V3 => E.at3(u, y, v)) as [V3, V3, V3]
  return paint({ kind: 'slope', id, group: 'G1', role: 'green', outline: outline.map(([u, v]) => E.at(u, v)), plane: P, holes: [] }, PAINT.green)
}

/** the lawn berms (w01): one before the lettered wall, between it (its back edge 30 cm into the wall) and the kerb (9 cm
 *  off the forecourt), 30 cm high on the kerb rising to 1.6 m against the wall's east end; one before the low bays west
 *  of the portal, 2.2 m against them (30 cm into them and into the portal's west face), down to 30 cm at its front,
 *  clear of the tall Mitras block's east wall */
function berms(): Slope[] {
  const k1 = promenadeCross(KERB.at, KERB.d)
  const off = (q: V2): V2 => [q[0], q[1] - 0.09]
  const along = (s: number): V2 => off([KERB.at[0] + KERB.d[0] * s, KERB.at[1] + KERB.d[1] * s])
  const back = SIGN_WING.v1 - 0.3
  const sign = berm('berma-letrero', [[KERB.at[0] + 0.2, back], [SIGN_WING.u1 + 0.3, back], off(k1), along(0.9)], [[...along(0.9), 0.3], [...off(k1), 0.3], [SIGN_WING.u1 + 0.3, back, 1.6]])
  const BAY_BERM: V2[] = [[42.3, BAY.v1 - 0.3], [PORTAL.u0 + 0.3, BAY.v1 - 0.3], [PORTAL.u0 + 0.3, 31.5], [41.2, 31.5]]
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
  'ala-este', 'portal-pilar-n', 'portal-pilar-s', 'portal-cabeza', 'portal-vidrio', 'ala-letrero', 'sign-salon', 'chimenea', 'mirador-punta', 'plaza-diamante',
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

