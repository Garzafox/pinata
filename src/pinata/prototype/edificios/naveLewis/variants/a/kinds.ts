// PROTOTYPE — Nave Lewis, variant A ("Mosaico oxidado"): the per-kind styling, after Horno 3 L's (horno3/variants/l/
// kinds.ts, copied, not imported). Each blueprint part is laid by its kind onto the sheets (the kit's Sheet: one mesh
// each) in its papers (./paint), and a few onto meshes of their own: the kit's mirror steel (../../../kit/foil: the
// Domo, its tubes, the globe's continents), the kit's water (../../../kit/water: the pools, the weir's spill) and the
// crowns' perforated mesh (./paper):
//   halls      any section: its walls cut into courses (the dark hall behind the glass up to 7.25 m, the pale panels
//              over it; brick on the annex; glass walls on the landing block), its roof under the sheets
//   canopies   the roof sheets as slabs in the corrugated paper, their long tiles down the slope; the white ridge caps
//              and fascia; the risers as glass; the globe's continents cut out as land shapes on the sphere
//   boxes      the curtain walls (glass, 6 cm short of what they stand on and under), with bronze posts and a head beam
//              into the wall over them; the entrance boxes' bronze columns up into their roofs; roofs, doors, the
//              pillars' fine stone grain, hedges, benches
//   trusses    the entrance crowns: a perforated bronze panel (its own mesh) between a head and a sill frame, the W's
//              braces 4 cm proud of it; the chimney's ladder with its rungs and brackets
//   vessels    the Domo's facets and the tubes (the foil), the tubes' windows; the chimney with its bands; the pots,
//              the topiary, the bins, the bollards, the flagpoles, the globe's drum
//   pipes      the globe's rings as flat corten bands with a hub at each pole; the chains, slung
//   floors     their slabs without undersides; the pools' water on the kit's water, and the weir spilling over into the
//              low channel
//   the rest   the ramp, the rims and tile lines, the columns, the bushes,
//              the sign (a crisp print on a bronze board) and the banners
// Every face is tagged with its part's index and its role (a mullion on a glass box is 'steel', a window 'glass').
import * as THREE from 'three'
import { tagPart } from '../../../fx/tag'
import type { Foil } from '../../../kit/foil'
import { hallSection, hallW, planeY } from '../../../kit/geometry'
import { piecesOf } from '../../../kit/massing'
import { type Box, type Canopy, type Deck, type Flags, type Hall, type Part, type Pipe, ROLES, SIGN_DEPTH, type Sign, type Truss, type V2, type V3, type Vessel, type Wall } from '../../../kit/parts'
import { Sheet, add, cross, dot, len, lerp, mul, norm, sub } from '../../../kit/sheet'
import { signFace } from '../../../kit/sign'
import type { Water } from '../../../kit/water'
import { AXIS, HALL_U, N, UV } from '../../info'
import { BANNER_ACCENTS, MESH, PAINT, type Paint } from './paint'
import type { Tris } from './paper'

export interface Sheets {
  /** the nave and its annexes, the chimney, the entrances' steel, the sign's board, the banners */
  hall: Sheet
  /** the corrugated roofs (their own material: ./paper roofPaper) */
  roof: Sheet
  /** the plazas, the fountain, the globe, the furniture */
  ground: Sheet
  /** the curtain walls, the clerestory, the risers (see-through near) */
  glass: Sheet
  /** the pools, the weir's spill (the kit's water) */
  water: Water
  /** the Domo, its tubes, the globe's continents (the kit's mirror steel) */
  foil: Foil
  /** the crowns' perforated panels */
  mesh: Tris
  /** meshes with their own material (the sign's print) */
  extra: { geometry: THREE.BufferGeometry; material: THREE.Material }[]
}

/** everything a styler may look up: the whole blueprint */
export interface Ctx {
  parts: Part[]
}

/** the tile frame: the nave's (rows along its walls) */
const FRAME = HALL_U
const TAU = Math.PI * 2
const O = N(0, 0, 0)
/** the nave frame's unit directions in the world: along it (u, ESE), across it (v, NNE) */
const U_DIR = sub(N(1, 0, 0), O)
const V_DIR = sub(N(0, 0, 1), O)
/** the dark hall behind the curtain walls reaches this high (the glass is 7 m) */
const DARK = 7.25
const byId = (ctx: Ctx, id: string) => ctx.parts.find((q) => q.id === id)
const col = (hex: string) => new THREE.Color(hex)

// ── helpers ───────────────────────────────────────────────────────────────────────────────────────────────────────

/** a geometry's triangles (it's disposed) */
function trisOf(g: THREE.BufferGeometry): [V3, V3, V3][] {
  const n = g.index ? g.toNonIndexed() : g
  const p = n.attributes.position as THREE.BufferAttribute
  const out: [V3, V3, V3][] = []
  for (let i = 0; i + 2 < p.count; i += 3) out.push([0, 1, 2].map((k) => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)] as V3) as [V3, V3, V3])
  if (n !== g) n.dispose()
  g.dispose()
  return out
}
const normalOf = (a: V3, b: V3, c: V3) => cross(sub(b, a), sub(c, a))
const centre = (...ps: V3[]) => mul(ps.reduce((s, q) => add(s, q), [0, 0, 0] as V3), 1 / ps.length)

/** lays a geometry's triangles on a sheet (without its downward faces, `skipDown`: a slab's underside on the ground) */
function lay(sheet: Sheet, g: THREE.BufferGeometry, skipDown = false) {
  for (const [a, b, c] of trisOf(g)) {
    const n = normalOf(a, b, c)
    const l = len(n)
    if (l < 1e-9) continue
    if (skipDown && n[1] / l < -0.9) continue
    sheet.tri(a, b, c)
  }
}

/** a convex polygon cut to the heights lo…hi */
function clipY(poly: V2[], lo: number, hi: number): V2[] {
  const cut = (pts: V2[], keep: (y: number) => boolean, at: number): V2[] => {
    const out: V2[] = []
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]!
      const b = pts[(i + 1) % pts.length]!
      const ka = keep(a[1])
      if (ka) out.push(a)
      if (ka !== keep(b[1])) out.push([a[0] + ((b[0] - a[0]) * (at - a[1])) / (b[1] - a[1]), at])
    }
    return out
  }
  let r = poly
  if (lo > -Infinity) r = cut(r, (y) => y >= lo, lo)
  if (hi < Infinity) r = cut(r, (y) => y <= hi, hi)
  return r
}

/** a wall course: up to `top` (m from the foot), its paper, and whether it's glass (on the glass sheet) */
type Course = [number, Paint, boolean?]

/** a flat convex polygon (in its own (s, y)), mapped into the world by F, cut into courses by height */
function coursed(s: Sheets, poly: V2[], F: (a: number, y: number) => V3, out: V3, courses: Course[]) {
  let y0 = -Infinity
  for (const [top, paint, glass] of courses) {
    const piece = clipY(poly, y0, top)
    if (piece.length >= 3) (glass ? s.glass : s.hall).use(paint, FRAME).face(piece.map(([a, y]) => F(a, y)), out)
    y0 = top
    if (top === Infinity) break
  }
}

/** a lathe laid face by face (as L's vessels), `sides` round, painted by height; triangles at the poles */
function lathe(sheet: Sheet, at: V3, profile: [number, number][], sides: number, paintAt: (y: number) => Paint, yaw = 0) {
  const P = (r: number, y: number, k: number): V3 => {
    const a = (k / sides) * TAU + yaw
    return [at[0] + r * Math.sin(a), at[1] + y, at[2] + r * Math.cos(a)]
  }
  for (let i = 1; i < profile.length; i++) {
    const [r0, y0] = profile[i - 1]!
    const [r1, y1] = profile[i]!
    if (r0 < 0.01 && r1 < 0.01) continue
    const nr = y1 - y0
    const ny = -(r1 - r0)
    sheet.use(paintAt((y0 + y1) / 2), FRAME)
    for (let k = 0; k < sides; k++) {
      const am = ((k + 0.5) / sides) * TAU + yaw
      const out: V3 = [Math.sin(am) * nr, ny, Math.cos(am) * nr]
      const q = [P(r0, y0, k), P(r0, y0, k + 1), P(r1, y1, k + 1), P(r1, y1, k)]
      if (r0 < 0.01) sheet.face([q[0]!, q[2]!, q[3]!], out)
      else if (r1 < 0.01) sheet.face([q[0]!, q[1]!, q[2]!], out)
      else sheet.face(q, out)
    }
  }
}

// ── halls ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/** the u ranges along the south wall that have glass (or an entrance box) in front: the dark hall shows there */
function southGlass(ctx: Ctx): [number, number][] {
  const out: [number, number][] = []
  for (const q of ctx.parts) {
    if (q.kind !== 'box' || !/^(glass-s-\d+|entrance-[se])$/.test(q.id)) continue
    const u = UV(q.at[0], q.at[2])[0]
    out.push([u - q.size[0] / 2, u + q.size[0] / 2])
  }
  return out
}

interface HallLook {
  /** a long wall's courses, the wall's side (+1 north / −1 south in the hall's x), and where along it (u) */
  wall: (side: 1 | -1, u0: number, u1: number) => Course[]
  /** a gable end's courses, its side (+1 toward the hall's +z) */
  end: (side: 1 | -1) => Course[]
}

const PALE: Course[] = [[Infinity, PAINT.wall]]
const GLAZED: Course[] = [[DARK, PAINT.interior], [Infinity, PAINT.wall]]
const DARK_ALL: Course[] = [[Infinity, PAINT.interior]]

function hallLook(p: Hall, ctx: Ctx): HallLook {
  const nave = /^nave-(\d+)$/.exec(p.id)
  if (nave) {
    const k = Number(nave[1]) - 1
    const last = ctx.parts.filter((q) => /^nave-\d+$/.test(q.id)).length - 1
    const glass = southGlass(ctx)
    return {
      // the south wall: the dark hall behind its glass, the pale band over it; the north wall behind the aisle and
      // the clerestory: dark
      wall: (side, u0, u1) => (side > 0 ? DARK_ALL : glass.some(([a, b]) => a < u1 - 0.01 && b > u0 + 0.01) ? GLAZED : PALE),
      // the gables at the nave's ends are pale over their glass; the ends between segments show only above the low
      // roof, behind the risers' glass: dark
      end: (side) => ((side < 0 && k === 0) || (side > 0 && k === last) ? GLAZED : DARK_ALL),
    }
  }
  if (p.id === 'nave-aisle') return { wall: () => DARK_ALL, end: () => GLAZED }
  if (p.id === 'annex') return { wall: () => [[Infinity, PAINT.brick]], end: () => [[Infinity, PAINT.brick]] }
  if (p.role === 'glass') return { wall: () => [[Infinity, PAINT.glass, true]], end: () => [[p.eaves, PAINT.glass, true], [Infinity, PAINT.bronze]] }
  const plinth: Course[] = [[0.9, PAINT.plinth], [Infinity, PAINT.wall]]
  return { wall: () => plinth, end: () => plinth }
}

/**
 * A hall of any section: each section edge run along its length (a vertical one a wall, in courses; a sloping one its
 * roof, in the dark underside paper: the sheets lie 6 cm over it), and its two ends (the section, in courses). A long
 * wall is split where its courses change along it (the nave's south wall: dark behind the glass, pale by Pabellón 2).
 */
function hall(s: Sheets, p: Hall, ctx: Ctx) {
  const look = hallLook(p, ctx)
  const sec = hallSection(p)
  const L = p.length / 2
  const W = (x: number, y: number, z: number) => hallW(p, x, y, z)
  const dir = (x: number, y: number, z: number): V3 => sub(hallW(p, x, y, z), hallW(p, 0, 0, 0))
  // along the nave's u: a HALL_U hall's z runs along u, from its centre
  const uc = UV(p.at[0], p.at[1])[0]
  const alongU = Math.abs(p.yaw - HALL_U) < 1e-6
  for (let i = 0; i < sec.length; i++) {
    const [xa, ya] = sec[i]!
    const [xb, yb] = sec[(i + 1) % sec.length]!
    if (ya < 1e-6 && yb < 1e-6) continue
    const out = dir(yb - ya, -(xb - xa), 0)
    if (Math.abs(xa - xb) < 1e-6) {
      const side: 1 | -1 = xa > 0 ? 1 : -1
      const [y0, y1] = [Math.min(ya, yb), Math.max(ya, yb)]
      // split along the wall where the look changes (only the nave's segments ask)
      const cuts = [-L, L]
      if (alongU) for (const [a, b] of southGlass(ctx)) for (const u of [a, b]) if (u - uc > -L + 0.01 && u - uc < L - 0.01) cuts.push(u - uc)
      cuts.sort((m, n) => m - n)
      for (let j = 0; j + 1 < cuts.length; j++) {
        const [z0, z1] = [cuts[j]!, cuts[j + 1]!]
        coursed(s, [[z0, y0], [z1, y0], [z1, y1], [z0, y1]], (z, y) => W(xa, y, z), out, look.wall(side, uc + z0, uc + z1))
      }
    } else {
      s.hall.use(PAINT.roofUnder, FRAME).face([W(xa, ya, -L), W(xa, ya, L), W(xb, yb, L), W(xb, yb, -L)], out)
    }
  }
  for (const side of [-1, 1] as const) coursed(s, sec, (x, y) => W(x, y, side * L), dir(0, 0, side), look.end(side))
}

// ── canopies: roof sheets, caps, fascia, risers, continents ───────────────────────────────────────────────────────

/** a sheet's ridge-wise yaw: the tile frame whose x runs along its level edge (the corrugation's rows and ripple run
 *  along it; the long tiles run down the slope) */
function levelYaw(cs: V3[]) {
  let best = Infinity
  let d: V3 = U_DIR
  for (let k = 0; k < 4; k++) {
    const e = sub(cs[(k + 1) % 4]!, cs[k]!)
    const l = Math.hypot(e[0], e[2])
    if (l < 0.5) continue
    const slope = Math.abs(e[1]) / l
    if (slope < best) (best = slope), (d = e)
  }
  return Math.atan2(-d[2], d[0])
}

/** a slab on four top corners, `thick` deep: top, underside and edges */
function slab(sheet: Sheet, cs: V3[], thick: number, top: Paint, under: Paint, yaw: number, lock: number) {
  const down: V3 = [0, -thick, 0]
  const bot = cs.map((c) => add(c, down))
  const mid = centre(...cs)
  sheet.use(top, yaw, lock).face(cs, [0, 1, 0])
  for (let k = 0; k < 4; k++) {
    const e = mul(add(cs[k]!, cs[(k + 1) % 4]!), 0.5)
    sheet.face([cs[k]!, cs[(k + 1) % 4]!, bot[(k + 1) % 4]!, bot[k]!], [e[0] - mid[0], 0, e[2] - mid[2]])
  }
  sheet.use(under, yaw, lock).face(bot, [0, -1, 0])
}

function canopy(s: Sheets, p: Canopy, ctx: Ctx) {
  const cs = [...p.corners]
  if (p.id.startsWith('globe-continent')) return continent(s, p, ctx)
  if (p.role === 'glass') {
    // a riser: glass facing the low segment beside it (between segments k and k + 1, k from 0; the odd ones raised)
    const k = Number(/^riser-(\d+)-/.exec(p.id)?.[1] ?? 1) - 1
    s.glass.use(PAINT.glassHigh, FRAME).face(cs, mul(U_DIR, k % 2 === 1 ? 1 : -1))
    return
  }
  if (p.role === 'white') {
    // the ridge caps (slabs) and the fascia boards (cards)
    if (p.thick > 0.01) slab(s.hall, cs, p.thick, PAINT.white, PAINT.white, FRAME, -1)
    else s.hall.use(PAINT.white, FRAME).face(cs)
    return
  }
  const paint = /^(aisle|porch)-roof/.test(p.id) ? PAINT.roofLow : PAINT.roof
  slab(s.roof, cs, Math.max(p.thick, 0.05), paint, PAINT.roofUnder, levelYaw(cs), 1)
}

/** the globe: its centre and radius (from its first ring, a closed circle of points) */
function globeOf(ctx: Ctx) {
  const ring = byId(ctx, 'globe-ring-1') as Pipe
  const c = centre(...ring.points)
  return { c, R: len(sub(ring.points[0]!, c)) }
}

/** the continents' outlines in the canopy's (s: ring to ring, t: latitude a to b), each touching both rings */
const LANDS: V2[][] = [
  // the Americas' north
  [[0, 0.58], [0.1, 0.34], [0.26, 0.2], [0.4, 0], [0.52, 0.1], [0.58, 0.32], [0.8, 0.42], [1, 0.5], [1, 0.82], [0.84, 1], [0.56, 0.9], [0.34, 1], [0.1, 0.92], [0, 0.76]],
  // Africa
  [[0, 0.62], [0.16, 0.4], [0.3, 0.18], [0.46, 0], [0.62, 0.14], [0.74, 0.38], [1, 0.56], [1, 0.8], [0.8, 1], [0.44, 0.94], [0.2, 1], [0, 0.86]],
  // Eurasia
  [[0, 0.3], [0.2, 0.1], [0.44, 0], [0.62, 0.16], [0.86, 0.08], [1, 0.26], [1, 0.62], [0.9, 0.88], [0.66, 1], [0.4, 0.86], [0.18, 1], [0, 0.72]],
]

/**
 * A continent: its land shape cut from the canopy's patch between two rings, laid on the sphere (the flat outline
 * triangulated, each triangle split twice and pushed out onto the globe), in the kit's mirror steel (silver, as the photos').
 */
function continent(s: Sheets, p: Canopy, ctx: Ctx) {
  const k = Number(/(\d+)$/.exec(p.id)?.[1] ?? 1) - 1
  const land = LANDS[k % LANDS.length]!
  const { c, R } = globeOf(ctx)
  const [c0, c1, c2, c3] = p.corners
  const at = ([u, t]: V2): V3 => {
    const q = lerp(lerp(c0, c1, u), lerp(c3, c2, u), t)
    return add(c, mul(norm(sub(q, c)), R))
  }
  const faces = THREE.ShapeUtils.triangulateShape(land.map(([u, t]) => new THREE.Vector2(u, t)), [])
  const split = (t: [V2, V2, V2], depth: number): [V2, V2, V2][] => {
    if (!depth) return [t]
    const m = (a: V2, b: V2): V2 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    const [a, b, d] = t
    const [ab, bd, da] = [m(a, b), m(b, d), m(d, a)]
    return ([[a, ab, da], [ab, b, bd], [da, bd, d], [ab, bd, da]] as [V2, V2, V2][]).flatMap((q) => split(q, depth - 1))
  }
  for (const f of faces) {
    for (const [a, b, d] of split([land[f[0]!]!, land[f[1]!]!, land[f[2]!]!], 2)) {
      s.foil.tri([at(a), at(b), at(d)].map((q) => new THREE.Vector3(...q)))
    }
  }
}

// ── the mirror steel: the Domo, its tubes ────────────────────────────────────────────────────────────────────────

/** the Domo: the massing's staggered lathe (the geodesic's triangles), each facet flat foil mirroring the painted sky */
function domo(s: Sheets, p: Vessel) {
  s.foil.sphere(p)
}

/** a tube: a smooth foil capsule with its joints, and its band of little windows along each side (glass), 5 a side */
function tube(s: Sheets, p: Vessel) {
  s.foil.tube(p)
  const a = norm(p.axis!)
  const R = Math.max(...p.profile.map(([r]) => r))
  const L = p.profile[p.profile.length - 1]![1]
  const side = norm(cross(a, [0, 1, 0]))
  s.hall.role('glass').use(PAINT.window, FRAME)
  for (const k of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const t = 2.0 + ((L - 5.5) * i) / 4
      const c = add(add(p.at, a, t), side, k * R)
      s.hall.bar(add(c, a, -0.5), add(c, a, 0.5), 0.62, 0.3, [0, 1, 0])
    }
  }
  s.hall.role(p.role)
}

// ── vessels ───────────────────────────────────────────────────────────────────────────────────────────────────────

/** the topiary's ball, 1 m across, lean */
const BALL: [number, number][] = [[0, 0], [0.36, 0.14], [0.5, 0.5], [0.36, 0.86], [0, 1]]

function vessel(s: Sheets, p: Vessel, ctx: Ctx) {
  if (p.id === 'domo') return domo(s, p)
  if (p.id.startsWith('tube-')) return tube(s, p)
  if (p.axis) {
    // the stone disc on its edge
    const [piece] = piecesOf(p)
    s.ground.use(PAINT.disc, FRAME)
    lay(s.ground, piece!.geometry)
    return
  }
  if (p.id === 'chimney') {
    const bands = p.bands ?? []
    lathe(s.hall, p.at, p.profile, p.sides ?? 16, () => PAINT.chimney)
    // proud bands, 0.5 m, hugging the taper
    const r0 = p.profile[0]![0]
    const top = p.profile[1]!
    for (const b of bands) {
      const r = r0 + ((top[0] - r0) * b) / top[1] + 0.1
      lathe(s.hall, p.at, [[r - 0.12, b - 0.25], [r, b - 0.25], [r, b + 0.25], [r - 0.12, b + 0.25]], p.sides ?? 16, () => PAINT.chimneyBand)
    }
    return
  }
  const id = p.id
  if (id.startsWith('topiary')) return lathe(s.ground, p.at, BALL, 8, () => PAINT.topiary)
  if (id.startsWith('pot')) return lathe(s.ground, p.at, p.profile, 10, () => PAINT.pot)
  if (id.startsWith('flagpole')) return lathe(s.ground, p.at, p.profile, 6, () => PAINT.pot)
  if (id.startsWith('bollard')) return lathe(s.ground, p.at, p.profile, 4, () => PAINT.corten, p.yaw ?? 0)
  if (id === 'globe-base') {
    lathe(s.ground, p.at, p.profile, 16, () => PAINT.corten)
    // (the hubs belong to the first ring, so they turn with the globe: ../a.ts splits it out to spin)
    const ring = ctx.parts.findIndex((q) => q.id === 'globe-ring-1')
    s.ground.tag(ring, 'rust')
    globeHubs(s, ctx)
    s.ground.tag(ctx.parts.indexOf(p), p.role)
    return
  }
  lathe(p.group === 'P6' || p.group === 'P7' || p.group === 'P8' ? s.ground : s.hall, p.at, p.profile, Math.min(p.sides ?? 10, 10), () => PAINT.corten)
}

// ── pipes: the globe's rings, the chains ─────────────────────────────────────────────────────────────────────────

/** a ring's band: its width across the ring's plane and its thickness out from the globe */
const BAND: [number, number] = [0.32, 0.04]

/**
 * A ring as a flat corten band (the photos': wide flat steel, not a tube), its face on the sphere: an outer and an
 * inner face and two edges per segment. Every ring passes the poles, so each sits 12 mm further out than the last
 * (never coplanar) and a hub caps each pole (globeHubs).
 */
function ring(s: Sheets, p: Pipe, ctx: Ctx) {
  const { c, R } = globeOf(ctx)
  const i = Number(/(\d+)$/.exec(p.id)?.[1] ?? 1) - 1
  const r = R + (i - 2) * 0.012
  const pts = p.points
  const nr = norm(cross(sub(pts[1]!, pts[0]!), sub(pts[2]!, pts[0]!)))
  const [bw, th] = BAND
  const at = (q: V3, dr: number, dw: number) => add(add(c, norm(sub(q, c)), r + dr), nr, dw)
  s.ground.use(PAINT.corten, FRAME)
  for (let k = 0; k < pts.length; k++) {
    const a = pts[k]!
    const b = pts[(k + 1) % pts.length]!
    const out = norm(sub(mul(add(a, b), 0.5), c))
    s.ground.face([at(a, th / 2, -bw / 2), at(b, th / 2, -bw / 2), at(b, th / 2, bw / 2), at(a, th / 2, bw / 2)], out)
    s.ground.face([at(a, -th / 2, -bw / 2), at(b, -th / 2, -bw / 2), at(b, -th / 2, bw / 2), at(a, -th / 2, bw / 2)], mul(out, -1))
    for (const e of [-1, 1]) s.ground.face([at(a, -th / 2, (e * bw) / 2), at(b, -th / 2, (e * bw) / 2), at(b, th / 2, (e * bw) / 2), at(a, th / 2, (e * bw) / 2)], mul(nr, e))
  }
}

/** the hubs over the poles where the rings cross (the lower one standing in the drum) */
function globeHubs(s: Sheets, ctx: Ctx) {
  const { c, R } = globeOf(ctx)
  const top: V3 = [c[0], c[1] + R - 0.1, c[2]]
  lathe(s.ground, top, [[0, 0], [0.3, 0], [0.3, 0.2], [0, 0.2]], 10, () => PAINT.corten)
  const foot: V3 = [c[0], 0.55, c[2]]
  const h = c[1] - R + 0.1 - 0.55
  lathe(s.ground, foot, [[0, 0], [0.34, 0], [0.34, h], [0, h]], 10, () => PAINT.corten)
}

function pipe(s: Sheets, p: Pipe, ctx: Ctx) {
  if (p.id.startsWith('globe-ring')) return ring(s, p, ctx)
  // the chains: slung between their bollards, a little sag
  s.ground.use(PAINT.steel, FRAME)
  const pts = p.closed ? [...p.points, p.points[0]!] : p.points
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1]!, pts[i]!]
    const m = add(mul(add(a, b), 0.5), [0, -0.12, 0])
    const w = Math.max(p.r * 1.6, 0.05)
    s.ground.bar(a, m, w, w)
    s.ground.bar(m, b, w, w)
  }
}

// ── boxes ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/** a box's plan in the nave frame (box() lays them with yaw YAW_U: size x along u, z along v) */
function planOf(p: Box) {
  const [u, v] = UV(p.at[0], p.at[2])
  return { u0: u - p.size[0] / 2, u1: u + p.size[0] / 2, v0: v - p.size[2] / 2, v1: v + p.size[2] / 2, y0: p.at[1], h: p.size[1] }
}

/** a plain block: its sides in `side`, its top in `top`; a glass one stops 6 cm short of its foot and its head and has
 *  no floor; `bottom` draws its underside (a roof slab in the air) */
function block(sheet: Sheet, p: Box, side: Paint, top: Paint, { glass = false, bottom = false, under = top } = {}) {
  const c = Math.cos(p.yaw ?? 0)
  const sn = Math.sin(p.yaw ?? 0)
  const [sx, sy, sz] = p.size
  const lo = glass ? 0.06 : 0
  const hi = glass ? sy - 0.06 : sy
  const P = (x: number, y: number, z: number): V3 => [p.at[0] + x * c + z * sn, p.at[1] + y, p.at[2] - x * sn + z * c]
  const k: [number, number][] = [[-sx / 2, -sz / 2], [sx / 2, -sz / 2], [sx / 2, sz / 2], [-sx / 2, sz / 2]]
  sheet.use(side, FRAME)
  for (let i = 0; i < 4; i++) {
    const [x0, z0] = k[i]!
    const [x1, z1] = k[(i + 1) % 4]!
    const mx = (x0 + x1) / 2
    const mz = (z0 + z1) / 2
    sheet.face([P(x0, lo, z0), P(x1, lo, z1), P(x1, hi, z1), P(x0, hi, z0)], [mx * c + mz * sn, 0, -mx * sn + mz * c])
  }
  sheet.use(top, FRAME).face(k.map(([x, z]) => P(x, hi, z)), [0, 1, 0])
  if (bottom) sheet.use(under, FRAME).face(k.map(([x, z]) => P(x, 0, z)), [0, -1, 0])
}

/** a vertical bronze post on the plan point (u, v), square, from y0 to y1 */
function post(sheet: Sheet, u: number, v: number, y0: number, y1: number, w: number) {
  sheet.bar(N(u, y0, v), N(u, y1, v), w, w, U_DIR)
}

/** the curtain walls' outward side, by their id's letter */
const OUT: Record<string, [number, number]> = { s: [0, -1], n: [0, 1], w: [-1, 0], e: [1, 0] }

/**
 * A curtain wall's bronze: posts every ~7.6 m standing 6 cm off the glass, and over the glass a head beam from the wall
 * out past the posts, which the posts run up into; under the porch (the north glass) the posts run up into its roof.
 */
function mullions(s: Sheets, p: Box, ctx: Ctx) {
  const f = /^glass-([snwe])/.exec(p.id)![1]!
  const [ou, ov] = OUT[f]!
  const { u0, u1, v0, v1, h } = planOf(p)
  const alongU = ov !== 0
  const [t0, t1] = alongU ? [u0, u1] : [v0, v1]
  // the glass's outer face, the posts' line (6 cm off it, 0.18 deep)
  const face = alongU ? (ov < 0 ? v0 : v1) : ou < 0 ? u0 : u1
  const back = alongU ? (ov < 0 ? v1 : v0) : ou < 0 ? u1 : u0
  const o = ou || ov
  const line = face + o * (0.06 + 0.09)
  const at = (t: number, off: number): [number, number] => (alongU ? [t, off] : [off, t])
  const n = Math.max(1, Math.round((t1 - t0) / 7.6))
  s.hall.role('steel').use(PAINT.bronze, FRAME)
  // the porch's roof over the north glass: its sheet's underside over a point
  const roofOver = (u: number, v: number) => {
    const [x, , z] = N(u, 0, v)
    for (const q of ctx.parts) {
      if (q.kind !== 'canopy' || !/^porch-roof-/.test(q.id)) continue
      const us = q.corners.map((c) => UV(c[0], c[2])[0])
      if (u < Math.min(...us) || u > Math.max(...us)) continue
      return planeY([q.corners[0], q.corners[1], q.corners[3]], x, z) - q.thick
    }
    return h + 0.3
  }
  for (let k = 1; k < n; k++) {
    const t = t0 + ((t1 - t0) * k) / n
    const [u, v] = at(t, line)
    post(s.hall, u, v, 0, f === 'n' ? roofOver(u, v) + 0.03 : h + 0.02, 0.2)
  }
  if (f !== 'n') {
    // the head beam: from the wall (the glass's back) out to the posts' front, 6 cm over the glass
    const [a, b] = [back, face + o * 0.24]
    const mid = (a + b) / 2
    const [ua, va] = at(t0, mid)
    const [ub, vb] = at(t1, mid)
    s.hall.bar(N(ua, h + 0.15, va), N(ub, h + 0.15, vb), 0.3, Math.abs(b - a), [0, 1, 0])
  }
  s.hall.role(p.role)
}

/** the entrance boxes' faces with a crown (the blueprint's entrance() calls) */
const ENTRANCE_FACES: Record<string, string[]> = { s: ['s', 'w', 'e'], w: ['w', 's', 'n'], e: ['s', 'e', 'w'] }

/** an entrance box's bronze columns: at its outer corners and every ~7 m along its crowned faces, 6 cm off the glass,
 *  up into its roof slab */
function columns(s: Sheets, p: Box) {
  const key = p.id.slice('entrance-'.length)
  const faces = ENTRANCE_FACES[key] ?? []
  const { u0, u1, v0, v1, h } = planOf(p)
  const w = 0.3
  const off = 0.06 + w / 2
  const pts: [number, number][] = []
  const run = (a: [number, number], b: [number, number]) => {
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 7))
    for (let k = 0; k <= n; k++) pts.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n])
  }
  const [U0, U1, V0, V1] = [u0 - off, u1 + off, v0 - off, v1 + off]
  // a face's line of columns, its ends at the outer corners where another crowned face meets it, else at the wall
  if (faces.includes('s')) run([faces.includes('w') ? U0 : u0 + w / 2, V0], [faces.includes('e') ? U1 : u1 - w / 2, V0])
  if (faces.includes('n')) run([faces.includes('w') ? U0 : u0 + w / 2, V1], [faces.includes('e') ? U1 : u1 - w / 2, V1])
  if (faces.includes('w')) run([U0, faces.includes('s') ? V0 : v0 + w / 2], [U0, faces.includes('n') ? V1 : v1 - w / 2])
  if (faces.includes('e')) run([U1, faces.includes('s') ? V0 : v0 + w / 2], [U1, faces.includes('n') ? V1 : v1 - w / 2])
  const seen: [number, number][] = []
  s.hall.role('steel').use(PAINT.bronze, FRAME)
  for (const [u, v] of pts) {
    if (seen.some(([a, b]) => Math.hypot(a - u, b - v) < 0.1)) continue
    seen.push([u, v])
    post(s.hall, u, v, 0, h + 0.02, w)
  }
  s.hall.role(p.role)
}

function box(s: Sheets, p: Box, ctx: Ctx) {
  const id = p.id
  if (p.role === 'glass') {
    block(s.glass, p, id.startsWith('clerestory') ? PAINT.glassHigh : PAINT.glass, PAINT.glass, { glass: true })
    if (/^glass-[snwe]-?\d*$/.test(id) && id !== 'glass-box') mullions(s, p, ctx)
    if (/^entrance-[swe]$/.test(id)) columns(s, p)
    return
  }
  if (id === 'totem-1') return block(s.ground, p, PAINT.corten, PAINT.corten)
  if (p.role === 'rust') return block(s.roof, p, PAINT.roof, PAINT.roof, { bottom: p.at[1] > 0.05, under: PAINT.roofUnder })
  if (p.role === 'accent') return block(s.hall, p, PAINT.door, PAINT.door)
  if (p.role === 'white') return block(s.ground, p, PAINT.stone, PAINT.stone)
  if (p.role === 'green') return block(s.ground, p, PAINT.hedge, PAINT.hedge)
  if (p.role === 'concrete') return block(s.ground, p, PAINT.granite, PAINT.granite)
  block(p.group === 'P6' || p.group === 'P7' || p.group === 'P8' ? s.ground : s.hall, p, PAINT.wall, PAINT.wall)
}

// ── trusses: the entrance crowns, the chimney's ladder ──────────────────────────────────────────────────────────

/** the crown's frames: their depth out from the crown's centre line (−0.21…+0.32: 9 cm off the glass to past the
 *  braces), their height; the panel's plane (0.2 out); the braces' plane (4 cm off it), their width and pitch */
const FRAME_IN = -0.21
const FRAME_OUT = 0.32
const FRAME_H = 0.3
const PANEL = 0.2
const BRACE = 0.27
const BRACE_W = 0.16
const BRACE_STEP = 1.7

/**
 * An entrance crown (the blueprint's lattice along one face): the perforated bronze panel (its own mesh, the holes cut
 * by its material), between a sill frame and a head frame that runs 2 cm up into the roof slab, and the W's braces zig-
 * zagging over it 4 cm proud. At the box's corners the panels meet edge to face and the frames butt, never overlapping
 * flush.
 */
function crown(s: Sheets, p: Truss, ctx: Ctx) {
  const m = /^crown-([swe])-([snwe])$/.exec(p.id)
  if (!m) return
  const [, key, f] = m as unknown as [string, string, string]
  const faces = ENTRANCE_FACES[key!] ?? []
  const boxP = byId(ctx, `entrance-${key}`) as Box
  const top = boxP.size[1]
  const [ua, va] = UV(p.from[0], p.from[2])
  const [ub, vb] = UV(p.to[0], p.to[2])
  const [ou, ov] = OUT[f!]!
  // along the run (unit, in u, v), its length; out
  const lu = Math.hypot(ub - ua, vb - va)
  const [tu, tv] = [(ub - ua) / lu, (vb - va) / lu]
  const W = (t: number, o: number, y: number) => N(ua + tu * t + ou * o, y, va + tv * t + ov * o)
  const oW = add(mul(U_DIR, ou), V_DIR, ov)
  const y0 = top - p.depth
  const y1 = top
  // the frames: along u (s, n) they run on to the outer corners; along v (w, e) they butt against those, or run on
  // into the nave's wall
  const alongV = f === 'w' || f === 'e'
  const ext = (end: 0 | 1) => (alongV && faces.includes(end ? 'n' : 's') ? -0.21 : 0.21)
  const [fa, fb] = [-ext(0), lu + ext(1)]
  s.hall.role('steel').use(PAINT.bronze, FRAME)
  const oc = (FRAME_IN + FRAME_OUT) / 2
  for (const yc of [y0 + FRAME_H / 2, y1 + 0.02 - FRAME_H / 2]) s.hall.bar(W(fa, oc, yc), W(fb, oc, yc), FRAME_OUT - FRAME_IN, FRAME_H, oW)
  // the panel, from the sill frame's top to the head frame's foot, on to the other faces' planes at the corners
  const [pa, pb] = [-0.2, lu + 0.2]
  const [py0, py1] = [y0 + FRAME_H, y1 + 0.02 - FRAME_H]
  const c = col(MESH)
  const q = [W(pa, PANEL, py0), W(pb, PANEL, py0), W(pb, PANEL, py1), W(pa, PANEL, py1)]
  const uv = [pa, py0, pb, py0, pb, py1, pa, py1]
  s.mesh.role('steel')
  s.mesh.tri(q[0]!, q[1]!, q[2]!, c, { perf: [uv[0]!, uv[1]!, uv[2]!, uv[3]!, uv[4]!, uv[5]!] })
  s.mesh.tri(q[0]!, q[2]!, q[3]!, c, { perf: [uv[0]!, uv[1]!, uv[4]!, uv[5]!, uv[6]!, uv[7]!] })
  // the W's braces: a zig-zag from sill to head, 4 cm proud of the panel
  s.hall.use(PAINT.brace, FRAME)
  const [ba, bb] = [0.15, lu - 0.15]
  const n = Math.max(2, Math.round((bb - ba) / BRACE_STEP))
  for (let k = 0; k < n; k++) {
    const [t0, t1] = [ba + ((bb - ba) * k) / n, ba + ((bb - ba) * (k + 1)) / n]
    const [ya, yb] = k % 2 ? [py1, py0] : [py0, py1]
    s.hall.bar(W(t0, BRACE, ya), W(t1, BRACE, yb), 0.06, BRACE_W, oW)
  }
  s.hall.role(p.role)
}

/** the chimney's ladder: two rails 0.3 off its middle, a rung every 1.2 m (a thin card facing out), a bracket back
 *  into the chimney every ~6 m */
function ladder(s: Sheets, p: Truss, ctx: Ctx) {
  const chim = byId(ctx, 'chimney') as Vessel
  const axis: V3 = [chim.at[0], 0, chim.at[2]]
  const a = p.from
  const b = p.to
  const toward = (q: V3) => norm([axis[0] - q[0], 0, axis[2] - q[2]])
  const side = norm(cross(toward(a), [0, 1, 0]))
  s.hall.use(PAINT.steel, FRAME)
  for (const k of [-1, 1]) s.hall.bar(add(a, side, k * 0.3), add(b, side, k * 0.3), 0.08, 0.08, side)
  const L = b[1] - a[1]
  for (let y = 0.6; y < L - 0.2; y += 1.2) {
    const c = lerp(a, b, y / L)
    const out = mul(toward(c), -1)
    s.hall.face([add(c, side, -0.3), add(c, side, 0.3), add(add(c, side, 0.3), [0, 0.05, 0]), add(add(c, side, -0.3), [0, 0.05, 0])], out)
  }
  for (let y = 3; y < L; y += 6) {
    const c = lerp(a, b, y / L)
    for (const k of [-1, 1]) {
      const q = add(c, side, k * 0.3)
      s.hall.bar(q, add(q, toward(q), 0.5), 0.06, 0.06)
    }
  }
}

// ── the sign and the banners ──────────────────────────────────────────────────────────────────────────────────────

/** the NAVE LEWIS print: cream letters on a dark bronze board, a corten keyline */
function sign(s: Sheets, p: Sign) {
  const [w, h] = p.size
  const d = SIGN_DEPTH
  const c = Math.cos(p.yaw)
  const sn = Math.sin(p.yaw)
  const fwd: V3 = [sn, 0, c]
  const side: V3 = [c, 0, -sn]
  const mid = add(p.at, fwd, d / 2)
  s.hall.use(PAINT.signBack, FRAME).bar(add(mid, side, -(w / 2 + 0.25)), add(mid, side, w / 2 + 0.25), d, h + 0.5, fwd)
  // 4 cm proud of the board, and a polygon offset (kit/sign)
  s.extra.push(signFace({ text: p.text, size: [w, h], board: '#3a2a1f', ink: '#f4e9d4', line: '#c98a4e', logo: false, scale: 0.6, at: p.at, yaw: p.yaw, out: d + 0.04 }))
}

/** the exhibition banners (the photos' Teotihuacan and Einstein totems): dark, a coloured head, pale lettering */
function flags(s: Sheets, p: Flags, index: number) {
  const a = p.from
  const b = p.to
  const along = norm(sub(b, a))
  const out: V3 = [-along[2], 0, along[0]]
  const fwd: V3 = out[2] < 0 ? mul(out, -1) : out
  const sheet = s.hall
  sheet.use(PAINT.steel, FRAME).bar(add(a, along, -0.5), add(b, along, 0.5), 0.14, 0.14, fwd)
  for (const t of [0, 0.5, 1]) {
    const q = add(lerp(a, b, t), along, t === 0 ? -0.4 : t === 1 ? 0.4 : 0)
    sheet.bar(q, add(q, fwd, -0.14), 0.12, 0.12, along)
  }
  const [bw, bh] = p.size
  for (let k = 0; k < p.count; k++) {
    const q = add(lerp(a, b, p.count > 1 ? k / (p.count - 1) : 0.5), fwd, 0.04)
    const P = (u: number, v: number, o = 0): V3 => add(add(add(q, along, u), [0, v, 0]), fwd, o)
    sheet.use(PAINT.banner, FRAME).face([P(-bw / 2, -0.15), P(bw / 2, -0.15), P(bw / 2, -bh), P(-bw / 2, -bh)], fwd)
    sheet.use({ tile: [0.5, 0.4], color: BANNER_ACCENTS[(k + index) % BANNER_ACCENTS.length]!, spread: 0.04, gap: 0.9 })
    sheet.face([P(-bw / 2 + 0.12, -0.4, 0.06), P(bw / 2 - 0.12, -0.4, 0.06), P(bw / 2 - 0.12, -bh * 0.36, 0.06), P(-bw / 2 + 0.12, -bh * 0.36, 0.06)], fwd)
    sheet.use({ tile: [0.3, 0.3], color: '#efe8da', spread: 0, gap: 1 })
    for (const [y, wd] of [[0.5, 0.7], [0.62, 0.5], [0.8, 0.62]] as const) {
      sheet.face([P(-(bw * wd) / 2, -bh * y, 0.06), P((bw * wd) / 2, -bh * y, 0.06), P((bw * wd) / 2, -bh * y - 0.22, 0.06), P(-(bw * wd) / 2, -bh * y - 0.22, 0.06)], fwd)
    }
  }
}

// ── floors ────────────────────────────────────────────────────────────────────────────────────────────────────────

function deckPaint(p: Deck): Paint {
  const id = p.id
  if (id.startsWith('lawn')) return PAINT.grass
  if (id.startsWith('paving-red')) return PAINT.redPave
  if (id === 'fountain-platform') return PAINT.platform
  if (id === 'fountain-tiles') return PAINT.azulejo
  return PAINT.paving
}

function deck(s: Sheets, p: Deck) {
  // the water's surface only (its sides stand in the rims), on a grid squared to the nave
  if (p.id.startsWith('water')) return void s.water.pool(p.outline, p.y, { yaw: AXIS })
  const [piece] = piecesOf(p)
  s.ground.use(deckPaint(p), FRAME)
  lay(s.ground, piece!.geometry, true)
}

/** a point's inside a polygon (x, z) */
function inside(q: V2, poly: V2[]) {
  let c = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = [poly[i]!, poly[j]!]
    if (a[1] > q[1] !== b[1] > q[1] && q[0] < ((b[0] - a[0]) * (q[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c
  }
  return c
}

/**
 * The weir spilling (a wall across the fountain's east end, the upper pool west of it, the low channel east): the
 * kit's spill over its crest, along the stretch of it the upper water reaches, 6 cm clear of the rim and the kerb at
 * its ends.
 */
function weir(s: Sheets, p: Wall, ctx: Ctx) {
  const upper = byId(ctx, 'water-fountain') as Deck | undefined
  const low = ctx.parts.filter((q): q is Deck => q.kind === 'deck' && q.id.startsWith('water-fountain-low'))
  if (!upper || !low.length) return
  const L = Math.hypot(p.to[0] - p.from[0], p.to[1] - p.from[1])
  const e: V2 = [(p.to[0] - p.from[0]) / L, (p.to[1] - p.from[1]) / L]
  const back: V2 = [-U_DIR[0], -U_DIR[2]]
  const at = (t: number, o: number): V2 => [p.from[0] + e[0] * t + back[0] * o, p.from[1] + e[1] * t + back[1] * o]
  // the stretch the upper water reaches, just upstream of the wall
  let [t0, t1] = [Infinity, -Infinity]
  for (let t = 0; t <= L; t += 0.02) {
    if (!inside(at(t, p.thick / 2 + 0.05), upper.outline)) continue
    t0 = Math.min(t0, t)
    t1 = Math.max(t1, t)
  }
  if (!(t1 > t0)) return
  const mid = at((t0 + t1) / 2, -p.thick / 2 - 0.3)
  const below = low.find((q) => inside(mid, q.outline)) ?? low[0]!
  s.water.role('glass').weir({ from: at(t0 + 0.06, 0), to: at(t1 - 0.06, 0), crest: p.height, thick: p.thick, upper: upper.y, lower: below.y, toward: [U_DIR[0], U_DIR[2]] })
  s.water.role(p.role)
}

// ── the map ───────────────────────────────────────────────────────────────────────────────────────────────────────

/** lay one part (PARTS[index]) onto the sheets, every face tagged with the part's index and its role */
export function stylePart(s: Sheets, ctx: Ctx, p: Part, index: number) {
  for (const sh of [s.hall, s.roof, s.ground, s.glass, s.water]) sh.tag(index, p.role)
  s.foil.tag(index, p.role)
  s.mesh.tag(index, p.role)
  const extras = s.extra.length
  const ground = p.group === 'P6' || p.group === 'P7' || p.group === 'P8'
  switch (p.kind) {
    case 'hall':
      hall(s, p, ctx)
      break
    case 'canopy':
      canopy(s, p, ctx)
      break
    case 'box':
      box(s, p, ctx)
      break
    case 'truss':
      if (p.id.startsWith('crown')) crown(s, p, ctx)
      else if (p.id === 'chimney-ladder') ladder(s, p, ctx)
      else for (const pc of piecesOf(p)) lay(s.hall.use(PAINT.steel, FRAME), pc.geometry)
      break
    case 'vessel':
      vessel(s, p, ctx)
      break
    case 'pipe':
      pipe(s, p, ctx)
      break
    case 'deck':
      deck(s, p)
      break
    case 'slope': {
      const [top, walls] = piecesOf(p)
      s.ground.use(PAINT.ramp, FRAME)
      lay(s.ground, top!.geometry)
      s.ground.role('concrete').use(PAINT.rim, FRAME)
      if (walls) lay(s.ground, walls.geometry)
      break
    }
    case 'wall': {
      const paint = p.role === 'bluegrey' ? PAINT.navy : p.role === 'concrete' ? PAINT.rim : PAINT.wall
      const sheet = ground ? s.ground : s.hall
      for (const pc of piecesOf(p)) lay(sheet.use(paint, FRAME), pc.geometry, p.id.startsWith('fountain-tiles'))
      if (p.id.startsWith('fountain-weir-')) weir(s, p, ctx)
      break
    }
    case 'beam':
      for (const pc of piecesOf(p)) lay(s.hall.use(PAINT.bronze, FRAME), pc.geometry)
      break
    case 'rock':
      for (const pc of piecesOf(p)) lay(s.ground.use(PAINT.hedge, FRAME), pc.geometry, true)
      break
    case 'sign':
      sign(s, p)
      break
    case 'flags':
      flags(s, p, index)
      break
    default:
      for (const pc of piecesOf(p)) lay((ground ? s.ground : s.hall).use(PAINT.wall, FRAME), pc.geometry)
  }
  // meshes with their own material (the sign's print) belong to the part too
  for (const m of s.extra.slice(extras)) tagPart(m.geometry, index, ROLES.indexOf(p.role))
}
