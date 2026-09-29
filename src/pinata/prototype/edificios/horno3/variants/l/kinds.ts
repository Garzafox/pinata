// PROTOTYPE — Horno 3, variant L: the per-kind styling. STYLE maps each blueprint kind to a function that lays a part
// onto the sheets (./sheet) in its papers (./paint). The plain kinds (trusses, beams, stairs, slopes, walls, canopies,
// rocks, the disc) take the massing's own geometry (../../massing KINDS) and only choose papers; the kinds that carry
// the look are built here: vessels split at their bands into painted courses with proud rust hoops (and pale ribs on
// the museum's louvred drums), pipes with rust flanges, decks with a deep rust fascia, the gabled halls as panels of a
// few greys with ribs and a lighter roof, banded blocks (the office's window band, the entrance's vitrine), the
// lettered board and H's fiesta banners. The building skill's pattern: part → kind styler → papers → one mesh a sheet.
// Every face is tagged for the landmark effects with its part's index and its role (the massing piece's role: rails
// 'accent', panes 'glass'; the office's window band and the entrance's vitrine 'glass', so they glow warm at night).
import type * as THREE from 'three'
import { tagPart } from '../../../fx/tag'
import { hallWalls } from '../../../kit/geometry'
import { piecesOf } from '../../../kit/massing'
import { type Kind, type Part, ROLES, type Role, SIGN_DEPTH, type V3 } from '../../../kit/parts'
import { HALL_YAW, ROW_YAW } from '../../blueprint'
import { BANNERS, PAINT, type Paint, type PaintKey } from './paint'
import { Sheet, add, lerp, mul, norm, sub } from './sheet'
import { signFace } from './sign'

export interface Sheets {
  /** the rust and charcoal steelwork: P1–P5, P9 */
  steel: Sheet
  /** the museum: P6 */
  hall: Sheet
  /** the garden roof and the ground: P7, P8 */
  ground: Sheet
  /** the glass: glossy tinted paper, its own mesh */
  glass: Sheet
  /** meshes with their own material (the lettered board) */
  extra: { geometry: THREE.BufferGeometry; material: THREE.Material }[]
}

const TAU = Math.PI * 2

/** which sheet a part is laid on */
export function sheetOf(s: Sheets, p: Part): Sheet {
  if (p.group === 'P6') return s.hall
  if (p.group === 'P7' || p.group === 'P8') return s.ground
  return s.steel
}

/** a role's default paper, by what the part is (a deck, a member, anything else) */
function roleKey(role: Role, as: 'solid' | 'deck' | 'member' = 'solid'): PaintKey {
  switch (role) {
    case 'rust':
      return as === 'deck' ? 'deck' : 'rust'
    case 'steel':
      return as === 'deck' ? 'deckSteel' : as === 'member' ? 'steelFrame' : 'steel'
    case 'grey':
      return 'hallHigh'
    case 'bluegrey':
      return 'office'
    case 'glass':
      return 'glass'
    case 'concrete':
      return as === 'deck' ? 'paving' : 'concrete'
    case 'white':
      return 'white'
    case 'green':
      return 'green'
    case 'accent':
      return 'rail'
  }
}

/** lay a massing piece list, painting piece i with keys[i] (the last key repeats); `up` winds piece 0 to face up */
function massing(sheet: Sheet, s: Sheets, p: Part, keys: PaintKey[], up = false, yaw = 0) {
  piecesOf(p).forEach((piece, i) => {
    const key = keys[Math.min(i, keys.length - 1)]!
    ;(PAINT[key] === PAINT.glass || PAINT[key] === PAINT.skylight ? s.glass : sheet).role(piece.role).use(PAINT[key], yaw).geometry(piece.geometry, up && i === 0 ? () => [0, 1, 0] : undefined)
  })
  // the part's own role again for what's laid after (a deck's fascia)
  sheet.role(p.role)
  s.glass.role(p.role)
}

// ── vessels ───────────────────────────────────────────────────────────────────────────────────────────────────────

/** how a vessel is painted: courses cut at heights (from its foot), a paper per course, hoops, ribs */
interface VesselLook {
  cuts?: number[]
  paintAt: (y: number, top: boolean) => Paint
  hoop?: Paint
  /** pale ribs up the facets from y0 to y1, every `every` facets */
  ribs?: { y0: number; y1: number; every: number }
}

const steelLook = (top: Paint = PAINT.dome): VesselLook => ({ paintAt: (_y, t) => (t ? top : PAINT.steel), hoop: PAINT.band })
const louvred = (wallTop: number, every: number): VesselLook => ({
  cuts: [1.4, wallTop * 0.5],
  paintAt: (y, top) => (top || y > wallTop ? PAINT.roof : y < 1.4 ? PAINT.plinth : y < wallTop * 0.5 ? PAINT.hallLow : PAINT.hallHigh),
  ribs: { y0: 1.4, y1: wallTop - 0.2, every },
})

function vesselLook(p: Extract<Part, { kind: 'vessel' }>): VesselLook {
  const id = p.id
  if (id === 'shell') return { cuts: [21], paintAt: (y, t) => (t ? PAINT.shell : y < 21 ? PAINT.hearth : PAINT.shell), hoop: PAINT.band }
  if (id.startsWith('stove')) return { cuts: [33], paintAt: (y) => (y < 2.5 ? PAINT.band : y < 33 ? PAINT.steel : PAINT.dome), hoop: PAINT.band }
  if (id.startsWith('cup')) return { paintAt: () => PAINT.rust }
  if (id.startsWith('horn')) return { paintAt: (y) => (y > 1.5 ? PAINT.band : PAINT.steel) }
  if (id === 'stack-tall') return { cuts: [75], paintAt: (y) => (y > 75 ? PAINT.band : PAINT.steel), hoop: PAINT.band }
  if (id === 'hearth-house') return louvred(12, 1)
  if (id === 'drum') return louvred(10, 4)
  if (p.role === 'rust') return { paintAt: () => PAINT.rust }
  if (p.role === 'grey') return louvred(p.profile[p.profile.length - 2]![1], 2)
  return steelLook()
}

/** the profile with extra points at the cuts */
function cutProfile(profile: [number, number][], cuts: number[]): [number, number][] {
  const out: [number, number][] = [profile[0]!]
  for (let i = 1; i < profile.length; i++) {
    const [r0, y0] = profile[i - 1]!
    const [r1, y1] = profile[i]!
    for (const c of cuts) if (c > Math.min(y0, y1) + 0.05 && c < Math.max(y0, y1) - 0.05) out.push([r0 + ((r1 - r0) * (c - y0)) / (y1 - y0), c])
    out.push([r1, y1])
  }
  return out
}

/** the radius at height y (the widest, where the profile steps) */
function radiusAt(profile: [number, number][], y: number) {
  for (let i = 1; i < profile.length; i++) {
    const [r0, y0] = profile[i - 1]!
    const [r1, y1] = profile[i]!
    if (y >= y0 && y <= y1 && y1 > y0) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0)
  }
  return profile[0]![0]
}

function vessel(sheet: Sheet, p: Extract<Part, { kind: 'vessel' }>) {
  const look = vesselLook(p)
  const n = p.sides ?? 16
  const yaw = p.yaw ?? 0
  const prof = cutProfile(p.profile, look.cuts ?? [])
  const at = (r: number, y: number, k: number): V3 => {
    const a = (k / n) * TAU + yaw
    return [p.at[0] + r * Math.sin(a), p.at[1] + y, p.at[2] + r * Math.cos(a)]
  }
  const topY = prof[prof.length - 1]![1]
  for (let i = 1; i < prof.length; i++) {
    const [r0, y0] = prof[i - 1]!
    const [r1, y1] = prof[i]!
    if (r0 < 0.01 && r1 < 0.01) continue
    // the profile's outward normal (r, y): the tangent turned
    const nr = y1 - y0
    const ny = -(r1 - r0)
    const ym = (y0 + y1) / 2
    sheet.use(look.paintAt(ym, y1 >= topY - 1e-6 && Math.abs(y1 - y0) < Math.abs(r1 - r0) + 1))
    for (let k = 0; k < n; k++) {
      const am = ((k + 0.5) / n) * TAU + yaw
      const out: V3 = [Math.sin(am) * nr, ny, Math.cos(am) * nr]
      const q = [at(r0, y0, k), at(r0, y0, k + 1), at(r1, y1, k + 1), at(r1, y1, k)]
      if (r0 < 0.01) sheet.face([q[0]!, q[2]!, q[3]!], out)
      else if (r1 < 0.01) sheet.face([q[0]!, q[1]!, q[2]!], out)
      else sheet.face(q, out)
    }
  }
  // proud hoops at the bands: an outer face and its top and bottom lips
  if (look.hoop && p.bands)
    for (const b of p.bands) {
      const r = radiusAt(p.profile, b) + 0.2
      const r0 = r - 0.3
      sheet.use(look.hoop)
      for (let k = 0; k < n; k++) {
        const am = ((k + 0.5) / n) * TAU + yaw
        const out: V3 = [Math.sin(am), 0, Math.cos(am)]
        sheet.face([at(r, b - 0.3, k), at(r, b - 0.3, k + 1), at(r, b + 0.3, k + 1), at(r, b + 0.3, k)], out)
        sheet.face([at(r0, b + 0.3, k), at(r0, b + 0.3, k + 1), at(r, b + 0.3, k + 1), at(r, b + 0.3, k)], [0, 1, 0])
        sheet.face([at(r0, b - 0.3, k), at(r0, b - 0.3, k + 1), at(r, b - 0.3, k + 1), at(r, b - 0.3, k)], [0, -1, 0])
      }
    }
  // pale ribs up the louvred walls, at the facets' corners
  if (look.ribs) {
    sheet.use(PAINT.rib)
    const { y0, y1, every } = look.ribs
    const r = radiusAt(p.profile, (y0 + y1) / 2)
    for (let k = 0; k < n; k += every) {
      const a = (k / n) * TAU + yaw
      const o: V3 = [Math.sin(a), 0, Math.cos(a)]
      const base: V3 = [p.at[0] + o[0] * (r + 0.12), p.at[1], p.at[2] + o[2] * (r + 0.12)]
      sheet.bar(add(base, [0, y0, 0]), add(base, [0, y1, 0]), 0.45, 0.3, [o[2], 0, -o[0]])
    }
  }
}

// ── pipes ─────────────────────────────────────────────────────────────────────────────────────────────────────────

function pipe(sheet: Sheet, s: Sheets, p: Extract<Part, { kind: 'pipe' }>) {
  massing(sheet, s, p, [roleKey(p.role)])
  // rust flanges at the joints and every ~7 m along the runs
  sheet.use(PAINT.band)
  const pts = p.closed ? [...p.points, p.points[0]!] : p.points
  const R = p.r * 1.14
  const flange = (c: V3, dir: V3) => {
    const d = norm(dir)
    let u = norm([d[2], 0, -d[0]])
    if (Math.abs(d[1]) > 0.98) u = [1, 0, 0]
    const v = norm([d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]])
    const m = 10
    const ring = (o: number) => Array.from({ length: m }, (_, k) => add(add(c, d, o), add(mul(u, Math.cos((k / m) * TAU) * R), mul(v, Math.sin((k / m) * TAU) * R))))
    const a = ring(-0.22)
    const b = ring(0.22)
    for (let k = 0; k < m; k++) {
      const j = (k + 1) % m
      sheet.face([a[k]!, a[j]!, b[j]!, b[k]!], sub(lerp(a[k]!, b[j]!, 0.5), c))
    }
  }
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!
    const b = pts[i]!
    const d = sub(b, a)
    const L = Math.hypot(...d)
    const count = Math.floor(L / 7)
    for (let k = 1; k <= count; k++) flange(lerp(a, b, k / (count + 1)), d)
  }
  // at the joints of the open runs (a bend's collar)
  if (!p.closed) for (let i = 1; i < pts.length - 1; i++) flange(pts[i]!, sub(pts[i + 1]!, pts[i - 1]!))
}

// ── decks ─────────────────────────────────────────────────────────────────────────────────────────────────────────

function deck(sheet: Sheet, s: Sheets, p: Extract<Part, { kind: 'deck' }>) {
  const slab = roleKey(p.role, 'deck')
  // the platforms' tiles squared to the frame they're built in
  const yaw = p.group === 'P1' ? HALL_YAW : p.group === 'P4' || p.group === 'P5' ? ROW_YAW : 0
  massing(sheet, s, p, [slab, roleKey(p.railRole ?? p.role)], false, yaw)
  if (p.rails === false) return
  // the deep edge girder under a platform's rim
  sheet.use(p.role === 'rust' ? PAINT.fascia : PAINT.steelFrame, yaw)
  const y0 = p.y - p.thick
  const y1 = y0 - 0.6
  const n = p.outline.length
  let cx = 0
  let cz = 0
  for (const [x, z] of p.outline) (cx += x / n), (cz += z / n)
  // (not along a keyhole's slit: an edge the outline runs back along)
  const same = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6
  const slit = (i: number) => p.outline.some((q, j) => same(q, p.outline[(i + 1) % n]!) && same(p.outline[(j + 1) % n]!, p.outline[i]!))
  for (let i = 0; i < n; i++) {
    if (slit(i)) continue
    const [x0, z0] = p.outline[i]!
    const [x1, z1] = p.outline[(i + 1) % n]!
    const mx = (x0 + x1) / 2 - cx
    const mz = (z0 + z1) / 2 - cz
    sheet.face([[x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0]], [mx, 0, mz])
  }
}

// ── gabled halls ──────────────────────────────────────────────────────────────────────────────────────────────────

interface HallLook {
  /** wall courses: up to y (from the hall's base), the paper */
  walls: [number, Paint][]
  gable: Paint
  roof: Paint
  clere: Paint
  soffit: Paint
  ribs?: Paint
}

const GREY_HALL: HallLook = {
  walls: [[1.4, PAINT.plinth], [9.5, PAINT.hallLow], [Infinity, PAINT.hallHigh]],
  gable: PAINT.gable,
  roof: PAINT.roof,
  clere: PAINT.clere,
  soffit: PAINT.soffit,
  ribs: PAINT.rib,
}
const RUST_HUT: HallLook = { walls: [[Infinity, PAINT.hut]], gable: PAINT.hut, roof: PAINT.hutRoof, clere: PAINT.hut, soffit: PAINT.fascia }

function hall(sheet: Sheet, p: Extract<Part, { kind: 'hall' }>) {
  const look = p.role === 'rust' ? RUST_HUT : GREY_HALL
  const c = Math.cos(p.yaw)
  const sn = Math.sin(p.yaw)
  const base = p.base ?? 0
  const h = p.width / 2
  const L = p.length / 2
  /** the hall frame (x across, y up from the base, z along) → world */
  const W = (x: number, y: number, z: number): V3 => [p.at[0] + x * c + z * sn, base + y, p.at[1] - x * sn + z * c]
  const dir = (x: number, y: number, z: number): V3 => [x * c + z * sn, y, -x * sn + z * c]
  // the walls up to the eaves (less their doorways), in courses
  for (const wl of hallWalls(p)) {
    const k = wl.side[0] === '+' ? 1 : -1
    const onX = wl.side[1] === 'x'
    const P = (u: number, y: number) => (onX ? W(k * h, y, u) : W(u, y, k * L))
    let y = 0
    for (const [top, paint] of look.walls) {
      const y1 = Math.min(top, p.eaves)
      const [c0, c1] = [Math.max(y, wl.y0), Math.min(y1, wl.y1)]
      if (c1 > c0) sheet.use(paint, p.yaw).face([P(wl.u0, c0), P(wl.u1, c0), P(wl.u1, c1), P(wl.u0, c1)], onX ? dir(k, 0, 0) : dir(0, 0, k))
      y = Math.max(y, y1)
    }
  }
  // a dark frame round each doorway: two jambs and a head, proud of the wall both ways
  for (const d of p.doors ?? []) {
    const k = d.side[0] === '+' ? 1 : -1
    const onX = d.side[1] === 'x'
    const P = (u: number, y: number) => (onX ? W(k * h, y, u) : W(u, y, k * L))
    const c = d.offset ?? 0
    const along = onX ? dir(0, 0, 1) : dir(1, 0, 0)
    sheet.use(look.soffit, p.yaw)
    for (const u of [c - d.width / 2 - 0.07, c + d.width / 2 + 0.07]) sheet.bar(P(u, 0), P(u, d.height + 0.14), 0.14, 0.24, along)
    sheet.bar(P(c - d.width / 2 - 0.14, d.height + 0.07), P(c + d.width / 2 + 0.14, d.height + 0.07), 0.14, 0.24, [0, 1, 0])
  }
  // the gable ends: the roof's triangle (or trapezoid), the clerestory and its gable
  const cl = p.clerestory
  for (const s of [-1, 1]) {
    const out = dir(0, 0, s)
    sheet.use(look.gable, p.yaw)
    if (cl) {
      sheet.face([W(-h, p.eaves, s * L), W(h, p.eaves, s * L), W(cl.half, cl.base, s * L), W(-cl.half, cl.base, s * L)], out)
      sheet.use(look.clere, p.yaw).face([W(-cl.half, cl.base, s * L), W(cl.half, cl.base, s * L), W(cl.half, cl.top, s * L), W(-cl.half, cl.top, s * L)], out)
      sheet.use(look.gable, p.yaw).face([W(-cl.ridgeHalf, cl.top, s * L), W(cl.ridgeHalf, cl.top, s * L), W(0, p.ridge, s * L)], out)
    } else sheet.face([W(-h, p.eaves, s * L), W(h, p.eaves, s * L), W(0, p.ridge, s * L)], out)
  }
  // the roofs (a touch past the gables), the clerestory walls, the soffit under the upper roof's overhang
  const o = 0.4
  for (const s of [-1, 1]) {
    sheet.use(look.roof, p.yaw, 1)
    if (cl) {
      const up = dir(s * (cl.base - p.eaves), h - cl.half, 0)
      sheet.face([W(s * (h + 0.3), p.eaves - 0.25, -L - o), W(s * (h + 0.3), p.eaves - 0.25, L + o), W(s * cl.half, cl.base, L + o), W(s * cl.half, cl.base, -L - o)], up)
      sheet.face([W(s * (cl.ridgeHalf + 0.3), cl.top - 0.2, -L - o), W(s * (cl.ridgeHalf + 0.3), cl.top - 0.2, L + o), W(0, p.ridge, L + o), W(0, p.ridge, -L - o)], dir(s * (p.ridge - cl.top), cl.ridgeHalf, 0))
      sheet.use(look.clere, p.yaw).face([W(s * cl.half, cl.base, -L), W(s * cl.half, cl.base, L), W(s * cl.half, cl.top, L), W(s * cl.half, cl.top, -L)], dir(s, 0, 0))
      sheet.use(look.soffit, p.yaw).face([W(s * cl.half, cl.top, -L - o), W(s * cl.half, cl.top, L + o), W(s * (cl.ridgeHalf + 0.3), cl.top - 0.2, L + o), W(s * (cl.ridgeHalf + 0.3), cl.top - 0.2, -L - o)], [0, -1, 0])
    } else {
      sheet.face([W(s * (h + 0.3), p.eaves - 0.2, -L - o), W(s * (h + 0.3), p.eaves - 0.2, L + o), W(0, p.ridge, L + o), W(0, p.ridge, -L - o)], dir(s * (p.ridge - p.eaves), h, 0))
    }
  }
  // pale ribs standing proud of the long walls and the gables (few, wide apart)
  if (look.ribs) {
    sheet.use(look.ribs, p.yaw)
    const top = p.eaves - 0.3
    for (const s of [-1, 1]) {
      const bays = Math.max(2, Math.round(p.length / 7.5))
      for (let k = 1; k < bays; k++) {
        const z = -L + (p.length * k) / bays
        sheet.bar(W(s * (h + 0.15), 1.4, z), W(s * (h + 0.15), top, z), 0.5, 0.3, dir(0, 0, 1))
      }
      for (const x of [-h + 0.4, -h / 2, 0, h / 2, h - 0.4]) sheet.bar(W(x, 1.4, s * (L + 0.15)), W(x, top, s * (L + 0.15)), 0.5, 0.3, dir(1, 0, 0))
    }
  }
}

// ── blocks ────────────────────────────────────────────────────────────────────────────────────────────────────────

interface BoxLook {
  /** the courses of a side, up from the foot, given its outward normal */
  side: (out: V3) => [number, Paint][]
  top: Paint
}

const plain = (paint: Paint, top = paint): BoxLook => ({ side: () => [[Infinity, paint]], top })

function boxLook(p: Extract<Part, { kind: 'box' }>): BoxLook {
  if (p.id === 'office')
    return { side: () => [[1.2, PAINT.plinth], [9.2, PAINT.office], [12, PAINT.officeWin], [Infinity, PAINT.office]], top: PAINT.soffit }
  if (p.id === 'entrance')
    return {
      side: (o) => (o[2] > 0.9 ? [[3, PAINT.vitrine], [Infinity, PAINT.entrance]] : [[1.2, PAINT.plinth], [Infinity, PAINT.entrance]]),
      top: PAINT.roof,
    }
  if (p.id === 'office-solar') return plain(PAINT.solar, PAINT.solar)
  if (p.id.startsWith('gas-door')) return plain(PAINT.door)
  if (p.id === 'hoist-house') return plain(PAINT.hut, PAINT.hutRoof)
  if (p.id.startsWith('planter')) return p.role === 'green' ? plain(PAINT.green) : plain(PAINT.door)
  return plain(PAINT[roleKey(p.role)])
}

function box(sheet: Sheet, p: Extract<Part, { kind: 'box' }>) {
  const look = boxLook(p)
  const c = Math.cos(p.yaw ?? 0)
  const s = Math.sin(p.yaw ?? 0)
  const [sx, sy, sz] = p.size
  // a glass box stops 6 cm short of what it stands on and what roofs it (the terrace room's floor was the deck's top and
  // its roof the canopy's underside: see-through, those coplanar faces flickered from a distance), and has no floor
  const glass = p.role === 'glass'
  const lo = glass ? 0.06 : 0
  const hi = glass ? sy - 0.06 : sy
  const P = (x: number, y: number, z: number): V3 => [p.at[0] + x * c + z * s, p.at[1] + y, p.at[2] - x * s + z * c]
  const corners: [number, number][] = [[-sx / 2, -sz / 2], [sx / 2, -sz / 2], [sx / 2, sz / 2], [-sx / 2, sz / 2]]
  for (let k = 0; k < 4; k++) {
    const [x0, z0] = corners[k]!
    const [x1, z1] = corners[(k + 1) % 4]!
    const mx = (x0 + x1) / 2
    const mz = (z0 + z1) / 2
    const out: V3 = [mx * c + mz * s, 0, -mx * s + mz * c]
    let y = lo
    for (const [top, paint] of look.side(norm(out))) {
      const y1 = Math.min(top, hi)
      if (y1 <= y) continue
      sheet.role(paint === PAINT.officeWin || paint === PAINT.vitrine ? 'glass' : p.role)
      sheet.use(paint, p.yaw ?? 0).face([P(x0, y, z0), P(x1, y, z1), P(x1, y1, z1), P(x0, y1, z0)], out)
      y = y1
    }
  }
  sheet.role(p.role).use(look.top, p.yaw ?? 0).face(corners.map(([x, z]) => P(x, hi, z)), [0, 1, 0])
  if (p.at[1] > 0.05 && !glass) sheet.face(corners.map(([x, z]) => P(x, 0, z)), [0, -1, 0])
}

// ── the sign and the banners ──────────────────────────────────────────────────────────────────────────────────────

function sign(sheet: Sheet, s: Sheets, p: Extract<Part, { kind: 'sign' }>) {
  const [w, h] = p.size
  // the dark board it's mounted on, its back flush on the facade at `at`, the printed face just proud of it
  const d = SIGN_DEPTH
  const c = Math.cos(p.yaw)
  const sn = Math.sin(p.yaw)
  const fwd: V3 = [sn, 0, c]
  const side: V3 = [c, 0, -sn]
  const mid = add(p.at, fwd, d / 2)
  sheet.use(PAINT.signBack).bar(add(mid, side, -(w / 2 + 0.25)), add(mid, side, w / 2 + 0.25), d, h + 0.5, fwd)
  // 4 cm proud plus a polygon offset: at 1 cm the face z-fought the board from across the park
  s.extra.push(signFace({ text: p.text, size: [w, h], at: p.at, yaw: p.yaw, out: d + 0.04 }))
}

function flags(sheet: Sheet, p: Extract<Part, { kind: 'flags' }>) {
  const a: V3 = p.from
  const b: V3 = p.to
  const along = norm(sub(b, a))
  const out: V3 = [-along[2], 0, along[0]]
  const fwd: V3 = out[2] < 0 ? mul(out, -1) : out
  // the hanging bar (the blueprint's line, 0.12 m proud of the facade), with brackets back to it
  sheet.use(PAINT.steelFrame).bar(add(a, along, -0.5), add(b, along, 0.5), 0.14, 0.14, fwd)
  for (const t of [0, 0.5, 1]) {
    const q = add(lerp(a, b, t), along, t === 0 ? -0.4 : t === 1 ? 0.4 : 0)
    sheet.bar(q, add(q, fwd, -0.14), 0.12, 0.12, along)
  }
  // the banners: a swallow-tail notch at the foot, a column of white 'lettering' down each
  const [bw, bh] = p.size
  for (let k = 0; k < p.count; k++) {
    const q = add(lerp(a, b, p.count > 1 ? k / (p.count - 1) : 0.5), fwd, 0.04)
    const P = (u: number, v: number, o = 0): V3 => add(add(add(q, along, u), [0, v, 0]), fwd, o)
    sheet.use({ tile: [0.55, 0.45], color: BANNERS[k % BANNERS.length]!, spread: 0.05, gap: 0.88 })
    sheet.face([P(-bw / 2, -0.15), P(bw / 2, -0.15), P(bw / 2, -bh), P(0, -bh + 0.45), P(-bw / 2, -bh)], fwd)
    sheet.use({ tile: [0.3, 0.3], color: '#f6efe2', spread: 0, gap: 1 })
    sheet.face([P(-0.08, -0.7, 0.12), P(0.08, -0.7, 0.12), P(0.08, -bh + 1.0, 0.12), P(-0.08, -bh + 1.0, 0.12)], fwd)
    sheet.face([P(0.2, -0.9, 0.12), P(0.3, -0.9, 0.12), P(0.3, -bh * 0.55, 0.12), P(0.2, -bh * 0.55, 0.12)], fwd)
  }
}

// ── the map ───────────────────────────────────────────────────────────────────────────────────────────────────────

type Styler<K extends Kind> = (p: Extract<Part, { kind: K }>, sheet: Sheet, s: Sheets) => void

export const STYLE: { [K in Kind]: Styler<K> } = {
  vessel: (p, sheet) => vessel(sheet, p),
  pipe: (p, sheet, s) => pipe(sheet, s, p),
  truss: (p, sheet, s) => massing(sheet, s, p, [roleKey(p.role, 'member')]),
  beam: (p, sheet, s) => massing(sheet, s, p, [roleKey(p.role, 'member')]),
  deck: (p, sheet, s) => deck(sheet, s, p),
  // the flight, then its handrails in the rail paper
  stair: (p, sheet, s) => massing(sheet, s, p, ['stair', 'rail']),
  box: (p, sheet, s) => box(p.role === 'glass' && p.id !== 'office-solar' ? s.glass : sheet, p),
  hall: (p, sheet) => hall(sheet, p),
  disc: (p, sheet, s) => massing(sheet, s, p, ['white', 'white', 'white', 'skylight']),
  slope: (p, sheet, s) => massing(sheet, s, p, ['green', 'concrete'], true),
  wall: (p, sheet, s) => massing(sheet, s, p, [p.id === 'muro' ? 'muro' : roleKey(p.role)]),
  canopy: (p, sheet, s) => massing(sheet, s, p, [roleKey(p.role), 'steelFrame']),
  sign: (p, sheet, s) => sign(sheet, s, p),
  flags: (p, sheet) => flags(sheet, p),
  rock: (p, sheet, s) => massing(sheet, s, p, ['rock']),
  // (Horno 3 has none: the Arena's roof, laid on the kit's massing)
  vault: (p, sheet, s) => massing(sheet, s, p, [roleKey(p.role), 'white', 'glass', roleKey(p.role)]),
}

/** lay one part (PARTS[index]) onto the sheets, every face tagged with the part's index and its role */
export function stylePart(s: Sheets, p: Part, index: number) {
  for (const sh of [s.steel, s.hall, s.ground, s.glass]) sh.tag(index, p.role)
  const extras = s.extra.length
  ;(STYLE[p.kind] as Styler<Kind>)(p as never, sheetOf(s, p), s)
  // meshes with their own material (the board's printed face) belong to the part too
  for (const m of s.extra.slice(extras)) tagPart(m.geometry, index, ROLES.indexOf(p.role))
}

