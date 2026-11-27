// PROTOTYPE — the Pista de Hielo Fundidora: the park's year-round indoor ice rink in the old Edificio Motores (the
// motor hall of the Molino 46"), as plain, typed data (no three.js): every part of
// docs/reference/places/fundidora/pista-anatomy.md at real scale for its styles to build on. Walked round only (no
// interior: the rink, its boards and the mezzanine round it are inside a closed hall); the paving round it is walkable.
// Metres; the origin is ./info.ts ORIGIN (OSM way 375275387's centroid, park (190.23, 317.67)), ground at y = 0, north
// −z, east +x; the hall is laid out in its own frame (info U, V: u along its long sides, v across, +v the south face).
//
// ORIENTATION, and the evidence for it
// - THE HALL (OSM way 375275387, 56.4 × 29.2 m, its long sides at bearing 110.2°) is a closed box, not an open-sided
//   canopy: cream concrete-block panels in a rust-red steel frame, a red frieze of V-bracing under a flat roof with a
//   parapet, and two cream penthouses on the roof (the Commons aerial from Horno 3, w03; the photo from the Auditorio,
//   w04; the satellite). OSM tags the rink seasonal=no: it's open all year (Posta, Telediario).
//   - Its height: ~13.5 m to the roof (w04: the 46" stack's gallery at 21 m for scale; w03 against the 40" chimney),
//     the penthouses ~5 m more (w03, w04); the satellite's shadows agree (the penthouses' ~half the hall's).
//   - The frame (w03): 14 bays along the long sides (~4.0 m), 7 across the ends (~4.2 m), the frieze ~2.2 m deep at
//     the top; the corners are built-up columns (w04).
//   - The penthouses (w03 and the satellite): the west one 6.2 m in from the west end and 14 m long, the east one 4 m in
//     from the east end and 13.4 m long, both ~11 m across, a little north of the middle; a grey duct runs east on the
//     roof from the west one (w03).
// - THE ENTRANCE is on the NORTH face, at its EAST end:
//   - Posta's photo (w01) shows a one-storey cream range with red trim along a long face, from a corner: the glass
//     doors in a taller block by the corner (a "Pista de Hielo Fundidora" board over them), then the ticket window
//     (TAQUILLA) under a striped awning, a second awning; an old rust motor (a compressor) on the verge in front;
//   - w04 (from the east) shows that range at the foot of the north face, running west from the north-east corner, and
//     the board on the east face; w03 (from the south) shows no range along the south face (only two small sheds) and
//     the south board near the west end;
//   - OSM's footway runs along the north face 3–4 m off it, from the east path to the path north: the entrance's walk.
// - THE GROUNDS (the satellite, park.json's paths): paving round the hall, wide along the north face (the entrance's
//   forecourt, taking in OSM's footway) and the east end, a 1.5 m walk along the south and west faces; lawn and trees
//   beyond stay the park's. Not here: the Molino 40" (36 m south) and 46" (71 m east) chimneys (edificios/chimeneas),
//   the round plaza and pergolas north-west of the hall, the shade sails east of it (the park's, or props later).
//
// CONNECTION: every part reaches the ground through parts it touches; the kit's checkBlueprint (../kit/check.ts, with
// SPEC at the end) proves it, with this landmark's own rules: no two solids' faces flush in one plane (they flicker),
// and the forecourt takes in the paths it serves.
import { type BlueprintSpec, checkBlueprint as checkKit } from '../kit/check'
import { polyDist } from '../kit/geometry'
import type { Beam, Box, Canopy, Deck, Group, Part, Pipe, Role, Sign, V2, Vessel } from '../kit/parts'
import { U, V, YAW_U, YAW_V, at, at3, park, yawZ } from './info'

/** the landmark's groups (the anatomy's parts) */
export type PistaGroup = 'H1' | 'H2' | 'H3' | 'E1' | 'G1'
export const GROUPS: Record<PistaGroup, string> = {
  H1: 'the hall: its cream walls, the red frieze, the parapets and the flat roof',
  H2: 'the hall\'s steel frame: the red columns round it, the built-up corners',
  H3: 'the roof\'s penthouses and the duct between them',
  E1: 'the entrance range on the north face: the ticket range, the entrance block, its doors, the awnings and the boards',
  G1: 'the grounds: the paving round the hall, the south sheds, the old motor on the forecourt',
}

// ── dimensions (metres) ───────────────────────────────────────────────────────────────────────────────────────────

/** the hall: OSM's footprint (half its length and width), its walls' top, the frieze's foot, how proud the frieze stands */
const HU = 28.2
const HV = 14.6
const WALL_H = 13.5
const FRIEZE = { y0: 11.4, top: 13.65, out: 0.06 }
/** the parapet on the frieze, 6 cm in from its faces; the roof 6 cm over the frieze's top, inside the parapets */
const PARAPET = { h: 0.55, t: 0.3, inset: 0.06 }
const ROOF_Y = FRIEZE.top + 0.06
/** the frame: 14 bays along, 7 across; the columns 0.4 wide, 0.3 deep, 2 cm off the wall */
const BAYS_U = 14
const BAYS_V = 7
const COL = { w: 0.4, d: 0.3, gap: 0.02 }
/** the penthouses (u from the centroid; v across), their height over the roof */
const PENT_H = 5
const PENT = { w: [-22.0, -8.0] as V2, e: [11.4, 24.8] as V2, v: [-9.0, 2.0] as V2 }
/** the entrance range on the north face: the ticket range, the entrance block, the doors (from the paving) */
const RANGE = { u: [6.0, 27.7] as V2, front: -17.6, back: -14.3, h: 4.2 }
const ENTRY = { u: [21.0, 27.2] as V2, front: -18.4, back: -14.0, h: 5.6 }
const DOORS = { u: [22.2, 26.0] as V2, h: 2.7 }
/** the paving's top (10 cm over the ground) */
const PAVE = 0.1

/** the massing's tints */
const PAINT = {
  /** the cream concrete-block panels (w01, w03) */
  wall: '#e7d6b4',
  /** the rust-red frame, frieze and trim (w01, w03, w04) */
  frame: '#b4553a',
  /** the pale flat roof (the satellite) */
  roof: '#d6d7d2',
  duct: '#a7abad',
  doors: '#3b4246',
  /** the awnings' blue-and-white stripes (w01): blue for the massing */
  awning: '#3f6fb0',
  board: '#f4f1ea',
  paving: '#d4cdbf',
  motor: '#7a4a2e',
  plinth: '#bdb6a8',
} as const
/** a part with a massing tint */
const paint = <T extends Part>(p: T, c: string): T => ({ ...p, paint: c })

// ── builders ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** a box in the hall's frame over u0…u1, v0…v1, from y0 up h */
function block(id: string, group: Group, role: Role, u0: number, u1: number, v0: number, v1: number, h: number, y0 = 0): Box {
  return { kind: 'box', id, group, role, at: at3((u0 + u1) / 2, y0, (v0 + v1) / 2), size: [u1 - u0, h, v1 - v0], yaw: YAW_U }
}
/** a rectangle in the hall's frame, as a plan outline */
const rect = (u0: number, u1: number, v0: number, v1: number): V2[] => [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)]
/** a vertical column at (u, v), its width along u (or along v when `acrossV`), from y0 to y1 */
function column(id: string, u: number, v: number, y0: number, y1: number, acrossV: boolean): Beam {
  return paint({ kind: 'beam', id, group: 'H2', role: 'rust', from: at3(u, y0, v), to: at3(u, y1, v), width: COL.w, depth: COL.d, yaw: acrossV ? YAW_V : YAW_U }, PAINT.frame)
}

// ── H1–H3 · the hall ──────────────────────────────────────────────────────────────────────────────────────────────

function hall(): Part[] {
  const out: Part[] = [
    paint(block('hall', 'H1', 'white', -HU, HU, -HV, HV, WALL_H), PAINT.wall),
    // the frieze: the band of V-bracing round the top, 6 cm proud of the walls, lapping 10 cm up over their top
    paint(block('hall-frieze', 'H1', 'rust', -HU - FRIEZE.out, HU + FRIEZE.out, -HV - FRIEZE.out, HV + FRIEZE.out, FRIEZE.top - FRIEZE.y0, FRIEZE.y0), PAINT.frame),
  ]
  // the parapets on the frieze, their outer faces 6 cm in from its faces: the long ones full length, the ends between
  const pu = HU + FRIEZE.out - PARAPET.inset
  const pv = HV + FRIEZE.out - PARAPET.inset
  const t = PARAPET.t
  out.push(
    paint(block('hall-parapet-n', 'H1', 'rust', -pu, pu, -pv, -pv + t, PARAPET.h, FRIEZE.top), PAINT.frame),
    paint(block('hall-parapet-s', 'H1', 'rust', -pu, pu, pv - t, pv, PARAPET.h, FRIEZE.top), PAINT.frame),
    paint(block('hall-parapet-w', 'H1', 'rust', -pu, -pu + t, -pv + t, pv - t, PARAPET.h, FRIEZE.top), PAINT.frame),
    paint(block('hall-parapet-e', 'H1', 'rust', pu - t, pu, -pv + t, pv - t, PARAPET.h, FRIEZE.top), PAINT.frame),
  )
  // the flat roof: 6 cm over the frieze's top, 6 cm thick, out to the parapets' inner faces
  const roof: Deck = { kind: 'deck', id: 'hall-roof', group: 'H1', role: 'grey', y: ROOF_Y, thick: 0.06, rails: false, outline: rect(-pu + t, pu - t, -pv + t, pv - t) }
  out.push(paint(roof, PAINT.roof))
  // H2: the frame's columns, 2 cm off the walls, up to the frieze's top (where the entrance range stands against the
  // north face, from its roof). The corners are two columns each, one on each face, each 6 cm proud of the other face
  const foot = (u: number, side: 'n' | 's') => {
    if (side === 's') return 0
    if (u - COL.w / 2 < ENTRY.u[1] && u + COL.w / 2 > ENTRY.u[0]) return ENTRY.h
    if (u - COL.w / 2 < RANGE.u[1] && u + COL.w / 2 > RANGE.u[0]) return RANGE.h
    return 0
  }
  const off = COL.gap + COL.d / 2
  const corner = COL.w / 2 - 0.06
  for (let k = 0; k <= BAYS_U; k++) {
    const u = k === 0 ? -HU + corner : k === BAYS_U ? HU - corner : -HU + (2 * HU * k) / BAYS_U
    out.push(column(`col-n-${k}`, u, -HV - off, foot(u, 'n'), FRIEZE.top, false))
    out.push(column(`col-s-${k}`, u, HV + off, foot(u, 's'), FRIEZE.top, false))
  }
  for (let k = 0; k <= BAYS_V; k++) {
    const v = k === 0 ? -HV + corner : k === BAYS_V ? HV - corner : -HV + (2 * HV * k) / BAYS_V
    out.push(column(`col-w-${k}`, -HU - off, v, 0, FRIEZE.top, true))
    out.push(column(`col-e-${k}`, HU + off, v, 0, FRIEZE.top, true))
  }
  // H3: the penthouses on the roof, and the duct east from the west one, lying on the roof
  out.push(
    paint(block('penthouse-w', 'H3', 'white', PENT.w[0], PENT.w[1], PENT.v[0], PENT.v[1], PENT_H, ROOF_Y), PAINT.wall),
    paint(block('penthouse-e', 'H3', 'white', PENT.e[0], PENT.e[1], PENT.v[0], PENT.v[1], PENT_H, ROOF_Y), PAINT.wall),
  )
  // the duct: from an air unit against the west penthouse's east wall to a round vent 9 m east, lying 3 cm over the
  // roof, its ends 10 cm into the drums' walls
  const r = 0.4
  const unit = PENT.w[1] + 0.1 + 0.6
  const vent = PENT.w[1] + 10
  const drum = (id: string, u: number, rad: number, h: number): Vessel =>
    paint({ kind: 'vessel', id, group: 'H3', role: 'steel', at: at3(u, ROOF_Y, -4), sides: 10, profile: [[rad, 0], [rad, h], [rad * 0.6, h + 0.25], [0, h + 0.25]] }, PAINT.duct)
  out.push(drum('roof-unit', unit, 0.6, 1.3), drum('roof-vent', vent, 0.7, 1.1))
  const duct: Pipe = { kind: 'pipe', id: 'roof-duct', group: 'H3', role: 'steel', r, points: [at3(unit + 0.5, ROOF_Y + r + 0.03, -4), at3(vent - 0.6, ROOF_Y + r + 0.03, -4)] }
  out.push(paint(duct, PAINT.duct))
  return out
}

// ── E1 · the entrance range ───────────────────────────────────────────────────────────────────────────────────────

function entrance(): Part[] {
  const out: Part[] = [
    paint(block('range', 'E1', 'white', RANGE.u[0], RANGE.u[1], RANGE.front, RANGE.back, RANGE.h), PAINT.wall),
    paint(block('entry', 'E1', 'white', ENTRY.u[0], ENTRY.u[1], ENTRY.front, ENTRY.back, ENTRY.h), PAINT.wall),
    // the glass doors, 6 cm proud of the entrance block's front, on the paving
    paint(block('entry-doors', 'E1', 'glass', DOORS.u[0], DOORS.u[1], ENTRY.front - 0.06, ENTRY.front, DOORS.h, PAVE), PAINT.doors),
  ]
  // the striped awnings over the ticket window and the next window, sloping out 1 m from the range's front
  for (const [k, u0] of [['taquilla', 17.0], ['window', 10.5]] as const) {
    const u1 = u0 + 2.6
    const f = RANGE.front
    const awning: Canopy = {
      kind: 'canopy', id: `awning-${k}`, group: 'E1', role: 'accent', thick: 0.06, posts: false,
      corners: [at3(u0, 2.65, f), at3(u1, 2.65, f), at3(u1, 2.3, f - 1.0), at3(u0, 2.3, f - 1.0)],
    }
    out.push(paint(awning, PAINT.awning))
  }
  // the boards: over the doors (w01), on the south face by the west end and on the east face (w03, w04), each within
  // one bay of the frame
  const north = yawZ([-V[0], -V[1]])
  const south = yawZ(V)
  const east = yawZ(U)
  const bayU = (2 * HU) / BAYS_U
  const bayV = (2 * HV) / BAYS_V
  const boards: Sign[] = [
    { kind: 'sign', id: 'sign-entry', group: 'E1', role: 'white', text: 'PISTA DE HIELO FUNDIDORA', at: at3((DOORS.u[0] + DOORS.u[1]) / 2, 4.45, ENTRY.front), yaw: north, size: [4.6, 0.9] },
    { kind: 'sign', id: 'sign-south', group: 'E1', role: 'white', text: 'PISTA DE HIELO FUNDIDORA', at: at3(-HU + 1.5 * bayU, 9.5, HV), yaw: south, size: [3.4, 1.6] },
    { kind: 'sign', id: 'sign-east', group: 'E1', role: 'white', text: 'PISTA DE HIELO FUNDIDORA', at: at3(HU, 7.5, -HV + 4.5 * bayV), yaw: east, size: [3.4, 1.6] },
  ]
  for (const s of boards) out.push(paint(s, PAINT.board))
  return out
}

// ── G1 · the grounds ──────────────────────────────────────────────────────────────────────────────────────────────

/** the paving's edges in the hall's frame: the walk round the south and west faces, the east end's apron, the north
 *  forecourt out past OSM's footway (from where the path north leaves it to the east path's junction) */
const APRON = { w: -HU - 1.5, s: HV + 1.5, e: HU + 7.5, n: -21.6, nw: -6 }
export const apronOutline = (): V2[] => [
  at(APRON.w, -HV - 1.5), at(APRON.nw, -HV - 1.5), at(APRON.nw, APRON.n), at(APRON.e, APRON.n), at(APRON.e, APRON.s), at(APRON.w, APRON.s),
]

function grounds(): Part[] {
  const out: Part[] = []
  const apron: Deck = { kind: 'deck', id: 'apron', group: 'G1', role: 'concrete', y: PAVE, thick: PAVE, rails: false, outline: apronOutline() }
  out.push(paint(apron, PAINT.paving))
  // the two small sheds on the south face (w03): one by the middle, one by the east end, each within two columns
  out.push(
    paint(block('shed-s-mid', 'G1', 'white', 0.5, 3.5, HV - 0.3, HV + 2.7, 2.6), PAINT.wall),
    paint(block('shed-s-east', 'G1', 'white', 20.5, 23.6, HV - 0.3, HV + 2.9, 3.4), PAINT.wall),
  )
  // the old motor on the verge east of the entrance (w01): a rust drum lying across a low plinth
  const [mu, mv] = [33.5, -17.0]
  out.push(paint(block('motor-plinth', 'G1', 'concrete', mu - 2.2, mu + 2.2, mv - 1.0, mv + 1.0, 0.45), PAINT.plinth))
  const motor: Vessel = {
    kind: 'vessel', id: 'motor', group: 'G1', role: 'rust', at: at3(mu - 1.9, 0.45 + 0.85, mv), axis: [U[0], 0, U[1]], sides: 12,
    profile: [[0, 0], [0.85, 0], [0.85, 3.8], [0, 3.8]],
  }
  out.push(paint(motor, PAINT.motor))
  return out
}

export const PARTS: Part[] = [...hall(), ...entrance(), ...grounds()]

// ── the landmark's own rules ──────────────────────────────────────────────────────────────────────────────────────

type Face = { id: string; n: V2 | 'up'; d: number; t0: number; t1: number; y0: number; y1: number; plan?: V2[] }
/** the flat faces of the boxes: their four sides and their top */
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
  const side = (n: V2, half: number, offset: number) => {
    const t: V2 = [-n[1], n[0]]
    const m = c[0] * t[0] + c[1] * t[1]
    out.push({ id: p.id, n, d: c[0] * n[0] + c[1] * n[1] + offset, t0: m - half, t1: m + half, y0, y1 })
  }
  for (const k of [1, -1]) {
    side([ex[0] * k, ex[1] * k], sz / 2, sx / 2)
    side([ez[0] * k, ez[1] * k], sx / 2, sz / 2)
  }
  const plan = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as V2[]).map(([i, j]): V2 => [c[0] + (ex[0] * i * sx) / 2 + (ez[0] * j * sz) / 2, c[1] + (ex[1] * i * sx) / 2 + (ez[1] * j * sz) / 2])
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
/** flush: no two boxes' faces lie in one plane facing the same way where they overlap (the doc's "nothing touching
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

/** the park's footway points the forecourt serves (park.json, park x, z): where OSM's footway along the north face
 *  turns north to the path, and a point on it in front of the entrance range */
const SERVED: [string, V2][] = [
  ['the footway\'s turn north (198.0, 302.0)', park([198.0, 302.0])],
  ['the footway in front of the entrance', park([216.1, 307.9])],
]
/** paving: the forecourt takes in the footway along the north face, the walk round the hall meets every face, and the
 *  entrance's doors open onto it */
export function pavingMeets(parts: Part[]): string[] {
  const out: string[] = []
  const apron = parts.find((p): p is Deck => p.id === 'apron' && p.kind === 'deck')
  if (!apron) return out
  const probes: [string, V2][] = [...SERVED]
  // just outside each face (the north face west of the range, the range's front, the doors, the ends, the south face)
  for (const u of [-24, -12]) probes.push([`the north face at u ${u}`, at(u, -HV - COL.gap - COL.d - 0.1)])
  for (const u of [8, 16]) probes.push([`the entrance range's front at u ${u}`, at(u, RANGE.front - 0.1)])
  probes.push(['the entrance doors', at((DOORS.u[0] + DOORS.u[1]) / 2, ENTRY.front - 0.6)])
  for (const v of [-10, 0, 10]) {
    probes.push([`the west end at v ${v}`, at(-HU - COL.gap - COL.d - 0.1, v)])
    probes.push([`the east end at v ${v}`, at(HU + COL.gap + COL.d + 0.1, v)])
  }
  for (const u of [-20, 10, 26]) probes.push([`the south face at u ${u}`, at(u, HV + COL.gap + COL.d + 0.1)])
  for (const [what, [x, z]] of probes) if (polyDist(apron.outline, x, z) > -0.05) out.push(`paving: the apron stops short of ${what} (${x.toFixed(1)}, ${z.toFixed(1)})`)
  return out
}

/** the parts the silhouette can't do without */
const REQUIRED = [
  'hall', 'hall-frieze', 'hall-roof', 'hall-parapet-n', 'hall-parapet-s', 'hall-parapet-w', 'hall-parapet-e',
  'col-n-0', 'col-s-7', 'col-e-3', 'col-w-3', 'penthouse-w', 'penthouse-e',
  'range', 'entry', 'entry-doors', 'sign-entry', 'sign-south', 'sign-east', 'apron',
]

/** the landmark's spec for the kit's checkBlueprint: its five groups, its site (the paving), its own rules, and no
 *  flush floors */
export const SPEC: BlueprintSpec = {
  groups: GROUPS,
  required: REQUIRED,
  site: { x: [-45, 45], z: [-42, 42] },
  crossings: [],
  rules: [flushFaces, pavingMeets],
  coplanar: true,
}

/** the landmark's blueprint problems (the kit's checkBlueprint with SPEC): an empty list, or it isn't shown */
export const checkBlueprint = (parts: Part[] = PARTS) => checkKit(parts, SPEC)
