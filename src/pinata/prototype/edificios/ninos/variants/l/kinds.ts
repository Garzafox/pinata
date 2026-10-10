// PROTOTYPE — Niños CONARTE y Muscera, variant L: the per-kind styling, in Horno 3 L's pattern (part → kind styler →
// papers → one mesh a sheet), on the kit's paper (../../../kit/sheet, mosaic), after the Centro de las Artes' L (its wall
// cells and roof sheets) and the Prieto's L (its recessed windows), copied, not imported. No decal lies on a wall: every
// wall is cut into cells by its openings (`wallFace`), each cell taking its own paper (brick, plinth, a window on the
// glass sheet in the glass role, a timber door), the arches' heads fans cut into the same plane; the Muscera's windows
// are set 8 cm back into reveals. Everything laid over a wall (pilasters, mouldings, heads and sills, the louvres'
// frames, the entrance's mullions) stands proud of it as a solid, sunk 2 cm into what carries it.
//   halls      the nave: its long walls in bays (pilasters 12 cm proud, an arched timber door or arched window a bay;
//              none behind the louvres), its gables each in two convex pieces (the step splits them) with their raking
//              mouldings and eave lines, the east gable's big arched doorway; the step's face plain brick behind the
//              clerestory; the annex in white render with its own little roof (two slabs in the browner sheet paper)
//   canopies   the roof sheets as slabs in the corrugated paper (../l.ts roofPaper); the Muscera's red awning
//   boxes      the clerestory band on the mirror paper; the entrance's black glass with its black mullions, and its
//              yellow frame as solid members (the fascia, the posts, the transom ring); the louvres: slat paper in a
//              yellow frame; the Muscera's stucco block with its two rows of recessed windows, the shop's glass, the
//              brown heads and sills, the coping; its cornice; the dark portal; the grey plant; the hedge
//   decks      the Muscera's grey membrane roof; the paving's pale squares, their terracotta bands 6 cm proud on the
//              next depth layer
//   signs      crisp prints (./prints)
// Every face is tagged with its part's index and its role (a window in a brick wall is 'glass').
import type * as THREE from 'three'
import { tagPart } from '../../../fx/tag'
import { hallSection, hallW } from '../../../kit/geometry'
import { piecesOf } from '../../../kit/massing'
import { type Box, type Canopy, type Deck, type Hall, type Part, ROLES, type Sign, type V2, type V3 } from '../../../kit/parts'
import { type Sheet, add, cross, len, mul, sub } from '../../../kit/sheet'
import { BLOCK, ENTRANCE_OUT, NAVE } from '../../blueprint'
import { type Frame, MUSCERA, NINOS } from '../../info'
import { PAINT, type Paint } from './paint'
import { printFace } from './prints'

export interface Sheets {
  /** the house mosaic: the brick, the render, the stucco, the doors, the mouldings, the surrounds, the hedge */
  paper: Sheet
  /** the straight grid: the yellow frame and louvres, the mullions, the portal, the awning, the plant */
  metal: Sheet
  /** the corrugated roof sheets (front faces only) */
  roof: Sheet
  /** the windows, the clerestory, the entrance's glass, the shop (the kit's mirror paper) */
  glass: Sheet
  /** the paving; its bands 6 cm over it on their own depth layer */
  ground: Sheet
  inlay: Sheet
  /** meshes with their own material (the prints) */
  extra: { geometry: THREE.BufferGeometry; material: THREE.Material }[]
}

/** both buildings stand at bearing 108°: one tile frame (rows along their walls) and one pair of plan axes */
const FRAME = NINOS.yaw
const U: V3 = [NINOS.u[0], 0, NINOS.u[1]]
const V: V3 = [NINOS.v[0], 0, NINOS.v[1]]
const UP: V3 = [0, 1, 0]
const DOWN: V3 = [0, -1, 0]

// ── helpers ───────────────────────────────────────────────────────────────────────────────────────────────────────

/** a landmark-frame point (x, z) in a building frame's (u, v), from its centre */
function toUV(f: Frame, x: number, z: number): V2 {
  const dx = x - f.centre[0]
  const dz = z - f.centre[1]
  return [dx * f.u[0] + dz * f.u[1], dx * f.v[0] + dz * f.v[1]]
}

/** a part's pieces laid on a sheet in one paper (without their downward faces, `skipDown`) */
function laid(sheet: Sheet, p: Part, paint: Paint, skipDown = false, lock = -1) {
  for (const piece of piecesOf(p)) {
    const g = piece.geometry
    const n = g.index ? g.toNonIndexed() : g
    const pos = n.attributes.position as THREE.BufferAttribute
    sheet.role(piece.role).use(paint, FRAME, lock)
    for (let i = 0; i + 2 < pos.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => [pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k)] as V3) as [V3, V3, V3]
      const nn = cross(sub(b, a), sub(c, a))
      const l = len(nn)
      if (l < 1e-9 || (skipDown && nn[1] / l < -0.9)) continue
      sheet.tri(a, b, c)
    }
    if (n !== g) n.dispose()
    g.dispose()
  }
  sheet.role(p.role)
}

/** the faces of a cuboid in a local frame: P maps (a along t, y up, d along n) into the world; `skip` names the faces
 *  not drawn ('+a', '-a', '+y', '-y', '+d', '-d': those hidden inside what carries it) */
type P3 = (a: number, y: number, d: number) => V3
function cuboid(sheet: Sheet, P: P3, t: V3, n: V3, [a0, a1]: V2, [y0, y1]: V2, [d0, d1]: V2, skip: string[] = [], side?: Paint) {
  const q = (k: string, vs: V3[], out: V3) => {
    if (!skip.includes(k)) sheet.face(vs, out)
  }
  q('+d', [P(a0, y0, d1), P(a1, y0, d1), P(a1, y1, d1), P(a0, y1, d1)], n)
  // the rest in the side paper if given
  if (side) sheet.use(side, FRAME)
  q('-d', [P(a0, y0, d0), P(a1, y0, d0), P(a1, y1, d0), P(a0, y1, d0)], mul(n, -1))
  q('+a', [P(a1, y0, d0), P(a1, y0, d1), P(a1, y1, d1), P(a1, y1, d0)], t)
  q('-a', [P(a0, y0, d0), P(a0, y0, d1), P(a0, y1, d1), P(a0, y1, d0)], mul(t, -1))
  q('+y', [P(a0, y1, d0), P(a1, y1, d0), P(a1, y1, d1), P(a0, y1, d1)], UP)
  q('-y', [P(a0, y0, d0), P(a1, y0, d0), P(a1, y0, d1), P(a0, y0, d1)], DOWN)
}
/** a building frame's cuboid: a along u, d along v */
const inFrame = (f: Frame): P3 => (a, y, d) => f.at3(a, y, d)

/** a box part's extents in its frame (every box here is squared to its building) */
function extents(f: Frame, p: Box) {
  const [uc, vc] = toUV(f, p.at[0], p.at[2])
  return { u: [uc - p.size[0] / 2, uc + p.size[0] / 2] as V2, v: [vc - p.size[2] / 2, vc + p.size[2] / 2] as V2, y: [p.at[1], p.at[1] + p.size[1]] as V2 }
}

/** a convex polygon (in (s, y)) cut by another convex one (the clip region): Sutherland–Hodgman */
function clipConvex(poly: V2[], region: V2[]): V2[] {
  let area = 0
  for (let i = 0; i < region.length; i++) {
    const [x0, y0] = region[i]!
    const [x1, y1] = region[(i + 1) % region.length]!
    area += x0 * y1 - x1 * y0
  }
  const r = area < 0 ? [...region].reverse() : region
  let out = poly
  for (let i = 0; i < r.length && out.length; i++) {
    const [ax, ay] = r[i]!
    const [bx, by] = r[(i + 1) % r.length]!
    const side = ([x, y]: V2) => (bx - ax) * (y - ay) - (by - ay) * (x - ax)
    const next: V2[] = []
    for (let k = 0; k < out.length; k++) {
      const p = out[k]!
      const q = out[(k + 1) % out.length]!
      const sp = side(p)
      const sq = side(q)
      if (sp >= -1e-9) next.push(p)
      if ((sp >= -1e-9) !== (sq >= -1e-9)) {
        const t = sp / (sp - sq)
        next.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t])
      }
    }
    out = next
  }
  return out
}

// ── walls: cells by their openings ───────────────────────────────────────────────────────────────────────────────

/** an opening in a wall, in the wall's own (s along it, y up): its paper (glass on the glass sheet), and an arch over
 *  the rect (`arch`: the rect is the head's zone, a half disc in `paint` over the wall's own paper in its corners) */
interface Opening { s0: number; s1: number; y0: number; y1: number; paint: Paint; glass?: boolean; arch?: boolean }

/** the plinth course's height */
const PLINTH = 0.6
/** the arches' facets a quarter */
const ARC = 6

/**
 * A flat convex wall (poly in (s, y), mapped into the world by F, facing `out`) in `base` paper, cut into cells along
 * every opening's edges: each cell takes the first opening it lies in (or the plinth under PLINTH, or the base), and
 * each row's run of cells in one paper is laid as one face; the arches' zones are laid as fans (only by the piece that
 * holds the opening's middle, when a wall comes in pieces).
 */
function wallFace(s: Sheets, poly: V2[], F: (a: number, y: number) => V3, out: V3, openings: Opening[], base: Paint = PAINT.brick, plinth: Paint = PAINT.plinth) {
  const sMin = Math.min(...poly.map((q) => q[0]))
  const sMax = Math.max(...poly.map((q) => q[0]))
  const yMax = Math.max(...poly.map((q) => q[1]))
  const yMin = Math.min(...poly.map((q) => q[1]))
  const inRange = (v: number, a: number, b: number) => v > a + 1e-6 && v < b - 1e-6
  const xs = [...new Set([sMin, sMax, ...openings.flatMap((o) => [o.s0, o.s1]).filter((v) => inRange(v, sMin, sMax))])].sort((a, b) => a - b)
  const ys = [...new Set([yMin, yMax, ...[PLINTH, ...openings.flatMap((o) => [o.y0, o.y1])].filter((v) => inRange(v, yMin, yMax))])].sort((a, b) => a - b)
  const face = (pts: V2[], paint: Paint, glass: boolean) => {
    const piece = clipConvex(pts, poly)
    if (piece.length < 3) return
    const sheet = glass ? s.glass : s.paper
    if (glass) sheet.role('glass')
    sheet.use(paint, FRAME).face(piece.map(([a, y]) => F(a, y)), out)
  }
  for (let j = 0; j + 1 < ys.length; j++) {
    const [y0, y1] = [ys[j]!, ys[j + 1]!]
    const cells: ({ s0: number; s1: number; paint: Paint; glass: boolean } | null)[] = []
    for (let i = 0; i + 1 < xs.length; i++) {
      const [s0, s1] = [xs[i]!, xs[i + 1]!]
      const cs = (s0 + s1) / 2
      const cy = (y0 + y1) / 2
      const o = openings.find((q) => cs > q.s0 && cs < q.s1 && cy > q.y0 && cy < q.y1)
      cells.push(o?.arch ? null : { s0, s1, paint: o ? o.paint : cy < PLINTH ? plinth : base, glass: !!o?.glass })
    }
    for (let i = 0; i < cells.length; ) {
      const c = cells[i]
      if (!c) {
        i++
        continue
      }
      let k = i + 1
      while (k < cells.length && cells[k] && cells[k]!.paint === c.paint && cells[k]!.glass === c.glass) k++
      face([[c.s0, y0], [cells[k - 1]!.s1, y0], [cells[k - 1]!.s1, y1], [c.s0, y1]], c.paint, c.glass)
      i = k
    }
  }
  for (const o of openings) {
    const m = (o.s0 + o.s1) / 2
    if (o.arch && m > sMin && m < sMax) arch(s, o, F, out, base)
  }
}

/** an arch's head: fans in its zone, the opening's paper inside the curve, the wall's in the corners */
function arch(s: Sheets, o: Opening, F: (a: number, y: number) => V3, out: V3, base: Paint) {
  const R = (o.s1 - o.s0) / 2
  const cx = (o.s0 + o.s1) / 2
  const cy = o.y0
  const inner = o.glass ? s.glass : s.paper
  const at = (t: number): V2 => [cx + R * Math.cos(t), cy + (o.y1 - o.y0) * Math.sin(t)]
  const quarters: [number, number, V2][] = [[Math.PI / 2, Math.PI, [o.s0, o.y1]], [0, Math.PI / 2, [o.s1, o.y1]]]
  for (const [t0, t1, corner] of quarters) {
    for (let k = 0; k < ARC; k++) {
      const a = at(t0 + ((t1 - t0) * k) / ARC)
      const b = at(t0 + ((t1 - t0) * (k + 1)) / ARC)
      if (o.glass) inner.role('glass')
      inner.use(o.paint, FRAME).face([F(cx, cy), F(...a), F(...b)], out)
      s.paper.use(base, FRAME).face([F(...corner), F(...a), F(...b)], out)
    }
  }
}

/** an arched window (sill y0, springing y1, a half-round head) and an arched timber door */
const archWin = (c: number, w: number, y0: number, y1: number): Opening[] => [
  { s0: c - w / 2, s1: c + w / 2, y0, y1, paint: PAINT.window, glass: true },
  { s0: c - w / 2, s1: c + w / 2, y0: y1, y1: y1 + w / 2, paint: PAINT.window, glass: true, arch: true },
]
const archDoor = (c: number, w: number, h: number, head = w / 2): Opening[] => [
  { s0: c - w / 2, s1: c + w / 2, y0: 0, y1: h, paint: PAINT.door },
  { s0: c - w / 2, s1: c + w / 2, y0: h, y1: h + head, paint: PAINT.door, arch: true },
]

// ── the nave ──────────────────────────────────────────────────────────────────────────────────────────────────────

const L = NAVE.length / 2
const H = NAVE.width / 2
const W = -L
/** the long walls' bays: 4.8 m, the first three centred on the south side's louvres (blueprint: W + 3.6, 8.4, 13.2);
 *  twelve of them, then a narrow end bay to the east gable */
const BAY = 4.8
const BAYS = Array.from({ length: 12 }, (_, k) => W + 3.6 + BAY * k)
const END_BAY = (BAYS[11]! + BAY / 2 + L) / 2
/** the pilasters: PIER wide, PIER_OUT proud (sunk 2 cm), up to 8 cm under the eave */
const PIER = 0.5
const PIER_OUT = 0.12

/** a long wall's openings (k = 1 the south side, −1 the north): an arched door every third bay, arched windows in the
 *  rest, none behind the louvres (the south side's first three bays, the north side's first) */
function longOpenings(k: 1 | -1): Opening[] {
  const out: Opening[] = []
  BAYS.forEach((c, i) => {
    if (k > 0 ? i < 3 : i < 1) return
    out.push(...(i % 3 === 1 ? archDoor(c, 1.8, 2.9) : archWin(c, 1.5, 1.1, 3.1)))
  })
  out.push(...archWin(END_BAY, 1.1, 1.1, 3.1))
  return out
}

/** the roof's line over the gable at v (the section's top): the north slope, the upper south slope, the lower one */
function roofY(v: number) {
  const { eaves, step, ridge } = NAVE
  if (v <= ridge.v) return eaves + ((v + H) * (ridge.y - eaves)) / (ridge.v + H)
  if (v <= step.v) return ridge.y + ((v - ridge.v) * (step.top - ridge.y)) / (step.v - ridge.v)
  return step.foot + ((v - step.v) * (NAVE.eaves - step.foot)) / (H - step.v)
}

/** the mouldings' section: 12 cm tall, 10 cm deep, 8 cm proud (sunk 2 cm) */
const MOULD = { w: 0.12, d: 0.1, c: 0.03 }
/** the eave line across a gable, and how far under the roof's line the raking mouldings run */
const EAVE_LINE = 5.95
const RAKE_DROP = 0.3

/** a moulding bar on the gable at u = k·L from (v0, y0) to (v1, y1) */
function gableBar(s: Sheets, k: number, v0: number, y0: number, v1: number, y1: number) {
  const u = k * (L + MOULD.c)
  s.paper.bar(NINOS.at3(u, y0, v0), NINOS.at3(u, y1, v1), MOULD.d, MOULD.w, mul(U, k))
}

/** a gable's pediment lines (w01): the eave line from each corner to whatever stands on it (the entrance's frame on the
 *  west, the annex on the east), and the raking mouldings from the eave line up to the ridge, stepping down at the
 *  clerestory's step */
function gableMouldings(s: Sheets, k: 1 | -1) {
  const { step, ridge } = NAVE
  s.paper.use(PAINT.moulding, FRAME)
  // where the raking lines meet the eave line
  const vn = -H + (EAVE_LINE + RAKE_DROP - NAVE.eaves) / ((ridge.y - NAVE.eaves) / (ridge.v + H))
  const vs = step.v + (step.foot - EAVE_LINE - RAKE_DROP) / ((step.foot - NAVE.eaves) / (H - step.v))
  const r = (v: number) => roofY(v) - RAKE_DROP
  if (k < 0) {
    // the west: either side of the entrance's frame (its posts at 2.62 m either side of its middle, v −2.2)
    gableBar(s, k, -H + 0.05, EAVE_LINE, -2.2 - 2.62, EAVE_LINE)
    gableBar(s, k, -2.2 + 2.62, EAVE_LINE, H - 0.05, EAVE_LINE)
  } else {
    // the east: from the north corner into the annex's north wall (v 4.4)
    gableBar(s, k, -H + 0.05, EAVE_LINE, 4.45, EAVE_LINE)
  }
  gableBar(s, k, vn, EAVE_LINE, ridge.v, r(ridge.v))
  gableBar(s, k, ridge.v, r(ridge.v), step.v, step.top - RAKE_DROP)
  gableBar(s, k, step.v, step.top - RAKE_DROP, step.v, step.foot - RAKE_DROP)
  // the lower rake: down to the eave line on the west; on the east it stops short of the annex's roof
  const end = k < 0 ? vs : 4.3
  gableBar(s, k, step.v, r(step.v + 1e-6), end, k < 0 ? EAVE_LINE : r(end))
}

/** a pilaster on the long wall v = k·H at u = c */
function pier(s: Sheets, k: 1 | -1, c: number, top: number) {
  s.paper.use(PAINT.pier, FRAME)
  const d: V2 = k > 0 ? [H - 0.02, H + PIER_OUT] : [-H - PIER_OUT, -H + 0.02]
  cuboid(s.paper, inFrame(NINOS), U, V, [c - PIER / 2, c + PIER / 2], [0, top], d, [k > 0 ? '-d' : '+d', '-y'])
}

function nave(s: Sheets) {
  const { eaves, step, ridge } = NAVE
  const P = (u: number, y: number, v: number) => NINOS.at3(u, y, v)
  // the long walls, their pilasters at every bay's edge and both corners
  for (const k of [1, -1] as const) {
    wallFace(s, [[-L, 0], [L, 0], [L, eaves], [-L, eaves]], (a, y) => P(a, y, k * H), mul(V, k), longOpenings(k))
    const piers = [W + PIER / 2, ...BAYS.map((c) => c - BAY / 2).slice(1), BAYS[11]! + BAY / 2, L - PIER / 2]
    for (const c of piers) pier(s, k, c, eaves - 0.08)
  }
  // the step's face, plain brick behind the clerestory band
  wallFace(s, [[-L, step.foot], [L, step.foot], [L, step.top], [-L, step.top]], (a, y) => P(a, y, step.v), V, [])
  // the gables, each in two convex pieces (the step splits them): the west plain behind its entrance and louvres; the
  // east with its big arched doorway (w03), an arched window either side
  const east: Opening[] = [...archDoor(-1, 3.6, 3.4, 1.8), ...archWin(-5.5, 1.5, 1.1, 3.1), ...archWin(3.1, 1.3, 1.1, 3.1)]
  for (const k of [-1, 1] as const) {
    const F = (a: number, y: number) => P(k * L, y, a)
    const openings = k > 0 ? east : []
    wallFace(s, [[step.v, 0], [H, 0], [H, eaves], [step.v, step.foot]], F, mul(U, k), openings)
    wallFace(s, [[-H, 0], [step.v, 0], [step.v, step.top], [ridge.v, ridge.y], [-H, eaves]], F, mul(U, k), openings)
    gableMouldings(s, k)
  }
}

/** the annex at the east gable's south corner (w03): white render, a door in its east gable (the public toilets), a
 *  small window high in its south side, its own little roof of two slabs (the satellite's brown) running into the nave's
 *  gable */
function annex(s: Sheets, p: Hall) {
  const w = p.width / 2
  const l = p.length / 2
  const dir = (x: number, z: number): V3 => sub(hallW(p, x, 0, z), hallW(p, 0, 0, 0))
  for (const k of [1, -1]) {
    const openings: Opening[] = k < 0 ? [{ s0: 0.2, s1: 1.0, y0: 3.2, y1: 4.1, paint: PAINT.window, glass: true }] : []
    wallFace(s, [[-l, 0], [l, 0], [l, p.eaves], [-l, p.eaves]], (a, y) => hallW(p, k * w, y, a), dir(k, 0), openings, PAINT.render, PAINT.renderBase)
  }
  wallFace(s, hallSection(p), (x, y) => hallW(p, x, y, l), dir(0, 1), [{ s0: -0.55, s1: 0.55, y0: 0, y1: 2.3, paint: PAINT.door }, { s0: -0.4, s1: 0.4, y0: 3.4, y1: 4.2, paint: PAINT.window, glass: true }], PAINT.render, PAINT.renderBase)
  // the roof: each slope a 10 cm slab on the hall's roof plane, 0.3 m past its eave and 0.2 m past its gable
  const E = 0.3
  const drop = ((p.ridge - p.eaves) / w) * E
  const T = 0.1
  for (const k of [1, -1]) {
    const c: V3[] = [hallW(p, k * (w + E), p.eaves - drop + T, -l), hallW(p, k * (w + E), p.eaves - drop + T, l + 0.2), hallW(p, 0, p.ridge + T, l + 0.2), hallW(p, 0, p.ridge + T, -l)]
    slabRoof(s.roof, c, T, PAINT.roofLow)
  }
}

// ── canopies: the roof sheets, the awning ─────────────────────────────────────────────────────────────────────────

/** a sheet's ridge-wise yaw: the tile frame whose x runs along its level edge (the corrugation's rows run along it; the
 *  long tiles run down the slope) */
function levelYaw(cs: V3[]) {
  let best = Infinity
  let d: V3 = U
  for (let k = 0; k < 4; k++) {
    const e = sub(cs[(k + 1) % 4]!, cs[k]!)
    const l = Math.hypot(e[0], e[2])
    if (l < 0.5) continue
    const slope = Math.abs(e[1]) / l
    if (slope < best) (best = slope), (d = e)
  }
  return Math.atan2(-d[2], d[0])
}

/** a slab under its four top corners, its top in `top`, its edges and underside in `under` */
function slabRoof(sheet: Sheet, corners: V3[], thick: number, top: Paint, under: Paint = PAINT.roofUnder) {
  const yaw = levelYaw(corners)
  const bot = corners.map((c) => add(c, [0, -thick, 0]))
  const mid = mul(corners.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 0.25)
  sheet.use(top, yaw, 1).face(corners, UP)
  sheet.use(under, yaw, 1)
  for (let k = 0; k < 4; k++) {
    const e = mul(add(corners[k]!, corners[(k + 1) % 4]!), 0.5)
    sheet.face([corners[k]!, corners[(k + 1) % 4]!, bot[(k + 1) % 4]!, bot[k]!], [e[0] - mid[0], 0, e[2] - mid[2]])
  }
  sheet.face(bot, DOWN)
}

function canopy(s: Sheets, p: Canopy) {
  if (p.id === 'muscera-awning') return slabRoof(s.metal, [...p.corners], p.thick, PAINT.awning, PAINT.awning)
  slabRoof(s.roof, [...p.corners], p.thick, PAINT.roof)
}

// ── Niños' dress: the entrance, its frame, the louvres ───────────────────────────────────────────────────────────

/** the entrance box's black glass (w01): its front and its two sides out to the gable, three black mullions on the
 *  front and one on each side, 5 cm proud */
function entrance(s: Sheets, p: Box) {
  const e = extents(NINOS, p)
  const [u0] = e.u
  const [v0, v1] = e.v
  const [y0, y1] = e.y
  const P = inFrame(NINOS)
  s.glass.role('glass').use(PAINT.entrance, FRAME)
  s.glass.face([P(u0, y0, v0), P(u0, y0, v1), P(u0, y1, v1), P(u0, y1, v0)], mul(U, -1))
  for (const v of [v0, v1]) s.glass.face([P(u0, y0, v), P(W, y0, v), P(W, y1, v), P(u0, y1, v)], mul(V, Math.sign(v - (v0 + v1) / 2)))
  s.metal.role('steel').use(PAINT.mullion, FRAME)
  const vc = (v0 + v1) / 2
  const step = (v1 - v0) / 4
  for (const k of [-1, 0, 1]) cuboid(s.metal, P, U, V, [u0 - 0.05, u0 + 0.03], [y0, y1], [vc + k * step - 0.035, vc + k * step + 0.035], ['+a', '-y'])
  const um = (u0 + W) / 2
  cuboid(s.metal, P, U, V, [um - 0.035, um + 0.035], [y0, y1], [v0 - 0.05, v0 + 0.03], ['+d', '-y'])
  cuboid(s.metal, P, U, V, [um - 0.035, um + 0.035], [y0, y1], [v1 - 0.03, v1 + 0.05], ['-d', '-y'])
  // the double doors at the bottom of the front, in its middle two panes (w01): a black rail over them, a black kick
  // rail along the foot of the front, and two steel pulls by the meeting stiles, set on the glass (3–4 cm in front of
  // the mullions where they cross)
  cuboid(s.metal, P, U, V, [u0 - 0.09, u0 + 0.03], [2.6, 2.72], [vc - step, vc + step], ['+a'])
  cuboid(s.metal, P, U, V, [u0 - 0.09, u0 + 0.03], [y0, 0.32], [v0, v1], ['+a', '-y'])
  s.metal.use(PAINT.pull, FRAME)
  for (const k of [-1, 1]) cuboid(s.metal, P, U, V, [u0 - 0.15, u0 + 0.01], [0.95, 2.05], [vc + k * 0.14 - 0.025, vc + k * 0.14 + 0.025], [])
  s.metal.role(p.role)
}

/** the entrance's yellow frame as solid members round the glass: the fascia over it, the posts at its four corners (the
 *  back ones sunk into the gable), the transom ring at the storeys' line; each member runs into the next */
function entranceFrame(s: Sheets, p: Box) {
  const e = extents(NINOS, p)
  const vc = (e.v[0] + e.v[1]) / 2
  const front = W - ENTRANCE_OUT
  const P = inFrame(NINOS)
  const m = s.metal.use(PAINT.yellow, FRAME)
  const half = 2.55
  // the fascia: 14 cm in front of the glass (4 cm before the posts), into the gable
  cuboid(m, P, U, V, [front - 0.14, W + 0.05], [6.25, e.y[1]], [vc - 2.75, vc + 2.75], ['+a'])
  for (const k of [-1, 1]) {
    const v: V2 = k < 0 ? [vc - half - 0.18, vc - half + 0.04] : [vc + half - 0.04, vc + half + 0.18]
    // the front post round the glass's corner, the back post sunk into the gable, both up into the fascia
    cuboid(m, P, U, V, [front - 0.1, front + 0.1], [0, 6.4], v, ['+y', '-y'])
    cuboid(m, P, U, V, [W - 0.22, W + 0.05], [0, 6.4], v, ['+a', '+y', '-y'])
    // the side transom, between them
    cuboid(m, P, U, V, [front + 0.1, W - 0.22], [3.15, 3.4], k < 0 ? [vc - half - 0.1, vc - half + 0.1] : [vc + half - 0.1, vc + half + 0.1], ['+a', '-a'])
  }
  // the front transom, between the front posts
  cuboid(m, P, U, V, [front - 0.1, front + 0.1], [3.15, 3.4], [vc - half + 0.04, vc + half - 0.04], ['+a', '-d', '+d'])
}

/** a louvre (w01, u10): its face in the slat paper, its edges and a 10 cm yellow frame 6 cm proud of the face round it;
 *  its back is in the wall */
function louvre(s: Sheets, p: Box) {
  const e = extents(NINOS, p)
  // which way it faces: off the west gable, the south side or the north
  const out = p.id.startsWith('louvre-w') ? '-u' : p.id.startsWith('louvre-s') ? '+v' : '-v'
  // its face's own frame: a along the wall, d out of it from the face, y up
  const alongU = out !== '-u'
  const t = alongU ? U : V
  const sign = out === '-u' || out === '-v' ? -1 : 1
  const n = mul(alongU ? V : U, sign)
  const [a0, a1] = alongU ? e.u : e.v
  const [y0, y1] = e.y
  const faceAt = alongU ? (sign > 0 ? e.v[1] : e.v[0]) : e.u[0]
  const depth = alongU ? e.v[1] - e.v[0] : e.u[1] - e.u[0]
  const P: P3 = (a, y, d) => (alongU ? NINOS.at3(a, y, faceAt + sign * d) : NINOS.at3(faceAt + sign * d, y, a))
  const m = s.metal
  m.use(PAINT.slats, FRAME)
  cuboid(m, P, t, n, [a0, a1], [y0, y1], [-depth, 0], ['-d'], PAINT.yellow)
  m.use(PAINT.yellow, FRAME)
  const b = 0.1
  const d: V2 = [-0.02, 0.06]
  cuboid(m, P, t, n, [a0, a1], [y1 - b, y1], d, ['-d'])
  cuboid(m, P, t, n, [a0, a1], [y0, y0 + b], d, ['-d'])
  cuboid(m, P, t, n, [a0, a0 + b], [y0 + b, y1 - b], d, ['-d', '+y', '-y'])
  cuboid(m, P, t, n, [a1 - b, a1], [y0 + b, y1 - b], d, ['-d', '+y', '-y'])
}

// ── the Muscera ───────────────────────────────────────────────────────────────────────────────────────────────────

/** a row of windows on a face: sill y0 to head y1, w wide, at `at` (along the face from its middle) or every `pitch`
 *  metres; set 8 cm back in their reveals; `surround` adds the brown head and sill (u05's upper windows) */
interface Row { y0: number; y1: number; w: number; at?: number[]; pitch?: number; glass?: Paint; surround?: boolean }
/** a face: the middle of its foot, along it (t), out of it (n), half its length, its height */
interface Face { o: V3; t: V3; n: V3; half: number; h: number }

const R = 0.08

function layFace(s: Sheets, f: Face, bands: [number, Paint][], rows: Row[]) {
  const P = (u: number, y: number, d = 0): V3 => add(add(add(f.o, f.t, u), UP, y), f.n, d)
  const bandAt = (y: number) => bands.find(([top]) => y < top)?.[1] ?? bands[bands.length - 1]![1]
  const quad = (u0: number, u1: number, y0: number, y1: number, paint: Paint) => {
    if (u1 - u0 < 1e-3 || y1 - y0 < 1e-3) return
    s.paper.use(paint, FRAME).face([P(u0, y0), P(u1, y0), P(u1, y1), P(u0, y1)], f.n)
  }
  const band = (y0: number, y1: number) => {
    const cuts = [y0, ...bands.map(([t]) => t).filter((t) => t > y0 && t < y1), y1]
    for (let k = 0; k + 1 < cuts.length; k++) quad(-f.half, f.half, cuts[k]!, cuts[k + 1]!, bandAt((cuts[k]! + cuts[k + 1]!) / 2))
  }
  let y = 0
  for (const r of [...rows].sort((a, b) => a.y0 - b.y0)) {
    band(y, r.y0)
    const n = r.pitch ? Math.max(1, Math.round((2 * f.half) / r.pitch)) : 0
    const centres = r.at ?? Array.from({ length: n }, (_, k) => -f.half + ((k + 0.5) * 2 * f.half) / n)
    const wins = centres.map((c): V2 => [c - r.w / 2, c + r.w / 2]).filter(([a, b]) => a > -f.half + 0.3 && b < f.half - 0.3).sort((a, b) => a[0] - b[0])
    const pierPaint = bandAt((r.y0 + r.y1) / 2)
    let u = -f.half
    for (const [a, b] of wins) {
      quad(u, a, r.y0, r.y1, pierPaint)
      s.glass.role('glass').use(r.glass ?? PAINT.mWindow, FRAME).face([P(a, r.y0, -R), P(b, r.y0, -R), P(b, r.y1, -R), P(a, r.y1, -R)], f.n)
      s.paper.use(PAINT.reveal, FRAME)
      s.paper.face([P(a, r.y0), P(a, r.y1), P(a, r.y1, -R), P(a, r.y0, -R)], f.t)
      s.paper.face([P(b, r.y0), P(b, r.y1), P(b, r.y1, -R), P(b, r.y0, -R)], mul(f.t, -1))
      s.paper.face([P(a, r.y1), P(b, r.y1), P(b, r.y1, -R), P(a, r.y1, -R)], DOWN)
      s.paper.face([P(a, r.y0), P(b, r.y0), P(b, r.y0, -R), P(a, r.y0, -R)], UP)
      if (r.surround) {
        // the brown head over it and the sill under it, 8 cm proud (sunk 2 cm), a little wider than the opening
        s.paper.use(PAINT.surround, FRAME)
        s.paper.bar(P(a - 0.14, r.y1 + 0.11, 0.03), P(b + 0.14, r.y1 + 0.11, 0.03), 0.1, 0.22, f.n)
        s.paper.bar(P(a - 0.1, r.y0 - 0.07, 0.03), P(b + 0.1, r.y0 - 0.07, 0.03), 0.1, 0.14, f.n)
      }
      u = b
    }
    quad(u, f.half, r.y0, r.y1, pierPaint)
    y = r.y1
  }
  band(y, f.h)
}

/** the Muscera's faces (u05): two storeys of windows under the cornice, the upper ones with brown heads and sills; on
 *  the west front the shop's glass under its awning at the north end (the portal stands over the south end's ground
 *  floor); none low on the east, behind the plant */
function muscera(s: Sheets) {
  const hu = BLOCK.length / 2
  const hv = BLOCK.width / 2
  const h = BLOCK.height
  const bands: [number, Paint][] = [[0.6, PAINT.stuccoBase], [99, PAINT.stucco]]
  const upper = (at?: number[]): Row => ({ y0: 5.2, y1: 7.0, w: 1.2, ...(at ? { at } : { pitch: 3.4 }), surround: true })
  const lower: Row = { y0: 1.3, y1: 3.2, w: 1.2, pitch: 3.4 }
  const ends = [-4.7, -1.6, 1.6, 4.7]
  const M = (u: number, v: number) => MUSCERA.at3(u, 0, v)
  layFace(s, { o: M(-hu, 0), t: V, n: mul(U, -1), half: hv, h }, bands, [upper(ends), { y0: 0.4, y1: 2.8, w: 4.4, at: [-3.1], glass: PAINT.shop }])
  layFace(s, { o: M(hu, 0), t: V, n: U, half: hv, h }, bands, [upper(ends)])
  layFace(s, { o: M(0, -hv), t: U, n: mul(V, -1), half: hu, h }, bands, [upper(), lower])
  layFace(s, { o: M(0, hv), t: U, n: V, half: hu, h }, bands, [upper(), lower])
  // the parapet's coping: a ring round the roof slab (0.4 m in), never under it
  const i = 0.4
  const c = (u: number, v: number) => MUSCERA.at3(u, h, v)
  s.paper.use(PAINT.coping, FRAME)
  s.paper.face([c(-hu, -hv), c(hu, -hv), c(hu - i, -hv + i), c(-hu + i, -hv + i)], UP)
  s.paper.face([c(hu, -hv), c(hu, hv), c(hu - i, hv - i), c(hu - i, -hv + i)], UP)
  s.paper.face([c(hu, hv), c(-hu, hv), c(-hu + i, hv - i), c(hu - i, hv - i)], UP)
  s.paper.face([c(-hu, hv), c(-hu, -hv), c(-hu + i, -hv + i), c(-hu + i, hv - i)], UP)
}

// ── boxes ─────────────────────────────────────────────────────────────────────────────────────────────────────────

function box(s: Sheets, p: Box) {
  const id = p.id
  if (id === 'muscera') return muscera(s)
  if (id === 'ninos-entrance') return entrance(s, p)
  if (id === 'ninos-entrance-frame') return entranceFrame(s, p)
  if (id.startsWith('louvre-')) return louvre(s, p)
  if (id === 'ninos-clerestory') {
    const e = extents(NINOS, p)
    s.glass.role('glass').use(PAINT.clerestory, FRAME)
    return cuboid(s.glass, inFrame(NINOS), U, V, e.u, e.y, e.v, ['-d', '-y'])
  }
  if (id === 'muscera-cornice') return laid(s.paper, p, PAINT.cornice)
  if (id === 'muscera-portal') {
    const e = extents(MUSCERA, p)
    s.metal.use(PAINT.portal, FRAME)
    return cuboid(s.metal, inFrame(MUSCERA), U, V, e.u, e.y, e.v, ['+a', '-y'])
  }
  if (id === 'muscera-units') {
    const e = extents(MUSCERA, p)
    s.metal.use(PAINT.unit, FRAME)
    cuboid(s.metal, inFrame(MUSCERA), U, V, e.u, e.y, e.v, ['+y', '-y'])
    s.metal.use(PAINT.grille, FRAME)
    return cuboid(s.metal, inFrame(MUSCERA), U, V, e.u, e.y, e.v, ['+a', '-a', '+d', '-d', '-y'])
  }
  if (id === 'ninos-hedge') {
    // its back (towards the wall) not drawn: it would sit 3 cm off the pilasters' faces
    const e = extents(NINOS, p)
    s.paper.use(PAINT.hedge, FRAME)
    return cuboid(s.paper, inFrame(NINOS), U, V, e.u, e.y, e.v, ['-d', '-y'])
  }
  laid(s.paper, p, PAINT.stucco, true)
}

// ── the ground ────────────────────────────────────────────────────────────────────────────────────────────────────

/** the paving's squares: a band every PITCH m each way (in the buildings' frame), BAND wide, 6 cm proud */
const PITCH = 2.8
const BAND = 0.25
const PROUD = 0.06
/** how far a band stops short of the paving's edge, and how far one along an edge keeps off it (no band hugs the
 *  paving's rim with a sliver of concrete outside it) */
const INSET = 0.45
const MARGIN = 0.3

/** the frame's plan axes about the landmark's origin */
const UVo = (x: number, z: number): V2 => [x * U[0] + z * U[2], x * V[0] + z * V[2]]
const No = (u: number, y: number, v: number): V3 => [u * U[0] + v * V[0], y, u * U[2] + v * V[2]]

/** the stretches of the line v = const (along u; or u = const along v) inside a polygon (in the frame) */
function inside(poly: V2[], at: number, alongU: boolean): [number, number][] {
  const hits: number[] = []
  for (let i = 0; i < poly.length; i++) {
    const [u0, v0] = poly[i]!
    const [u1, v1] = poly[(i + 1) % poly.length]!
    const [a0, a1, b0, b1] = alongU ? [v0, v1, u0, u1] : [u0, u1, v0, v1]
    if ((a0 - at) * (a1 - at) < 0) hits.push(b0 + ((b1 - b0) * (at - a0)) / (a1 - a0))
  }
  hits.sort((a, b) => a - b)
  const out: [number, number][] = []
  for (let k = 0; k + 1 < hits.length; k += 2) out.push([hits[k]!, hits[k + 1]!])
  return out
}

function deck(s: Sheets, p: Deck) {
  if (p.id === 'muscera-roof') return laid(s.paper, p, PAINT.membrane, true, 1)
  laid(s.ground, p, PAINT.paving, true)
  // the bands, each a strip 6 cm proud, on the inlay's layer; kept INSET inside the paving's edge
  const poly = p.outline.map(([x, z]) => UVo(x, z))
  const lo = [Math.min(...poly.map((q) => q[0])), Math.min(...poly.map((q) => q[1]))]
  const hi = [Math.max(...poly.map((q) => q[0])), Math.max(...poly.map((q) => q[1]))]
  const y = p.y + PROUD / 2
  s.inlay.use(PAINT.band, FRAME)
  for (const alongU of [true, false]) {
    const [a0, a1] = alongU ? [lo[1]!, hi[1]!] : [lo[0]!, hi[0]!]
    for (let at = Math.ceil(a0 / PITCH) * PITCH; at < a1; at += PITCH) {
      const edges = [inside(poly, at - BAND / 2 - MARGIN, alongU), inside(poly, at + BAND / 2 + MARGIN, alongU)]
      for (const [b0, b1] of edges[0]!) {
        for (const [c0, c1] of edges[1]!) {
          const [q0, q1] = [Math.max(b0, c0) + INSET, Math.min(b1, c1) - INSET]
          if (q1 - q0 < 0.6) continue
          const A = alongU ? No(q0, y, at) : No(at, y, q0)
          const B = alongU ? No(q1, y, at) : No(at, y, q1)
          s.inlay.bar(A, B, BAND, PROUD, alongU ? V : U)
        }
      }
    }
  }
}

// ── prints ────────────────────────────────────────────────────────────────────────────────────────────────────────

function sign(s: Sheets, p: Sign) {
  s.extra.push(printFace(p.id === 'muscera-sign' ? 'muscera' : 'ninos', p.size, p.at, p.yaw))
}

// ── the map ───────────────────────────────────────────────────────────────────────────────────────────────────────

function style(s: Sheets, p: Part) {
  switch (p.kind) {
    case 'hall':
      return p.id === 'ninos' ? nave(s) : annex(s, p)
    case 'canopy':
      return canopy(s, p)
    case 'box':
      return box(s, p)
    case 'deck':
      return deck(s, p)
    case 'sign':
      return sign(s, p)
    default:
      return laid(s.paper, p, PAINT.brick)
  }
}

/** lay one part (PARTS[index]) onto the sheets, every face tagged with the part's index and its role */
export function stylePart(s: Sheets, p: Part, index: number) {
  for (const sh of [s.paper, s.metal, s.roof, s.glass, s.ground, s.inlay]) sh.tag(index, p.role)
  const extras = s.extra.length
  style(s, p)
  // the prints belong to the part too
  for (const m of s.extra.slice(extras)) tagPart(m.geometry, index, ROLES.indexOf(p.role))
}
