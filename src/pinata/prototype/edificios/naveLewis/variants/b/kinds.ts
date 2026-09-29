// PROTOTYPE — Nave Lewis, variant B: the per-kind styling. STYLE maps each blueprint kind to a function that lays a part
// onto the sheets (./sheet) in its papers (./palette), after Horno 3 L's kinds (copied, not imported) but built lean for
// a building that's always on screen:
//   halls        walls only where they can be seen, in courses (the dark room behind the curtain glass, pale panels
//                above, brick on the annex); roofs are the roof sheets' (the blueprint's canopies), gables only at ends
//   canopies     thin slabs, not grids: corrugated terracotta sheets (ribs down the slope), white caps and fascia,
//                dark-glass risers, the globe's silver continents cut as wavy sheets between its rings (kit foil)
//   boxes        glass boxes with bronze mullion posts up into their crowns, pillars in speckled stone, hedges in leaves
//   trusses      the entrance crowns (a perforated bronze plate, posts, the W zig-zag and the A's cross-bars, chords
//                that grip the glass) and the chimney's ladder (rails, cut-out rungs, brackets into the shaft)
//   vessels      lathes in courses with proud hoops; the Domo's faceted mirror steel and the tubes' smooth steel with
//                their window bands (the kit's foil, ../../../kit/foil); the globe's hubs over its poles
//   floors       one paper each: the apron, the paving, the red pavers, grass on soil, the tiled panel; the pools on the
//                kit's water (../../../kit/water), the weir spilling into the low channel
// Every face is tagged for the landmark effects with its part's index and its role.
import * as THREE from 'three'
import { tagPart } from '../../../fx/tag'
import type { Foil } from '../../../kit/foil'
import { hallWalls, vesselAxes } from '../../../kit/geometry'
import { piecesOf } from '../../../kit/massing'
import { type Kind, type Part, ROLES, type Role, SIGN_DEPTH, type V2, type V3, memberAxes } from '../../../kit/parts'
import { signFace } from '../../../kit/sign'
import type { Water } from '../../../kit/water'
import { PARTS, SEGS, UE, UW, VS } from '../../blueprint'
import { AXIS, HALL_U, HALL_V, N, UV } from '../../info'
import { BANNER_ACCENTS, PAINT, SIGN } from './palette'
import { type BPaint, Sheet, add, cross, dot, lerp, mul, norm, sub } from './sheet'

export interface Sheets {
  /** the nave, its annexes, the entrances and the Domo: P1–P5 */
  paper: Sheet
  /** the fountain, the plazas and the furniture: P6–P8 */
  ground: Sheet
  /** the see-through curtain glass: its own mesh */
  glass: Sheet
  /** the Domo, its tubes, the globe's continents (the kit's mirror steel) */
  foil: Foil
  /** the pools, the weir's spill (the kit's water) */
  water: Water
  /** meshes with their own material (the printed sign) */
  extra: { geometry: THREE.BufferGeometry; material: THREE.Material }[]
}

type P<K extends Kind> = Extract<Part, { kind: K }>

const TAU = Math.PI * 2
/** the tiles' frame: squared to the nave */
const Y = HALL_U
/** the nave frame's unit direction along it (u, ESE), in the world */
const U_DIR = sub(N(1, 0, 0), N(0, 0, 0))
/** the blueprint's lines this style needs (blueprint.ts keeps them private): the high shed's north wall (the
 *  clerestory's face), the north glass wall, the aisle's top against the high shed, the annex's west wall */
const VM = 6.0
const VG = 17.5
const AISLE_HI = 9.2
const ANNEX_W = -116.6

const byId = (id: string) => PARTS.find((q) => q.id === id)
const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const mid = (vs: V3[]) => mul(vs.reduce((a, b) => add(a, b), [0, 0, 0] as V3), 1 / vs.length)

export function sheetOf(s: Sheets, p: Part): Sheet {
  return p.group === 'P6' || p.group === 'P7' || p.group === 'P8' ? s.ground : s.paper
}

/** a role's paper, for anything without its own */
function byRole(role: Role): BPaint {
  switch (role) {
    case 'rust':
      return PAINT.corten
    case 'steel':
      return PAINT.steel
    case 'grey':
      return PAINT.panel
    case 'bluegrey':
      return PAINT.steel
    case 'glass':
      return PAINT.darkGlass
    case 'concrete':
      return PAINT.paving
    case 'white':
      return PAINT.white
    case 'green':
      return PAINT.leaf
    case 'accent':
      return PAINT.door
  }
}

/** a face glued to the nave (a box's back on its wall, an annex's end against the aisle): never drawn */
function attached(c: V3, out: V3) {
  const [u, v] = UV(c[0], c[2])
  const [du, dv] = UV(out[0], out[2])
  const on = (a: number, b: number) => Math.abs(a - b) < 0.03
  return (
    (on(v, VS) && dv > 0.5) || (on(v, VG) && dv < -0.5) || (on(v, VM) && dv < -0.5) ||
    (on(u, UW) && du > 0.5) || (on(u, UE) && du < -0.5) || (on(u, ANNEX_W) && du > 0.5)
  )
}

/** a convex polygon (x, y) clipped to lo ≤ y ≤ hi */
function clipY(poly: V2[], lo: number, hi: number): V2[] {
  const cut = (pts: V2[], keep: (p: V2) => boolean, y: number) => {
    const out: V2[] = []
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]!
      const b = pts[(i + 1) % pts.length]!
      if (keep(a)) out.push(a)
      if (keep(a) !== keep(b)) {
        const t = (y - a[1]) / (b[1] - a[1])
        out.push([a[0] + (b[0] - a[0]) * t, y])
      }
    }
    return out
  }
  return cut(cut(poly, (p) => p[1] >= lo, lo), (p) => p[1] <= hi, hi)
}

// ── halls ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/** a wall's courses up from y0: [top, paper] */
type Courses = { y0: number; courses: [number, BPaint][] } | null
const BEHIND_GLASS: Courses = { y0: 0, courses: [[7, PAINT.inside], [Infinity, PAINT.panel]] }
const PANELLED: Courses = { y0: 0, courses: [[0.9, PAINT.plinth], [Infinity, PAINT.panel]] }

function hallLook(p: P<'hall'>): { side: (s: '+x' | '-x' | '+z' | '-z') => Courses; gable: BPaint } {
  const id = p.id
  if (/^nave-\d+$/.test(id)) {
    const k = Number(id.slice(5))
    return {
      side: (s) =>
        s === '-x' ? BEHIND_GLASS
        // (the north wall shows only over the aisle, behind the clerestory glass)
        : s === '+x' ? { y0: AISLE_HI, courses: [[Infinity, PAINT.inside]] }
        // (the gable walls only at the nave's two ends: the steps between segments are the risers')
        : (s === '-z' && k === 1) || (s === '+z' && k === SEGS) ? BEHIND_GLASS : null,
      gable: PAINT.panel,
    }
  }
  if (id === 'pabellon-2') return { side: (s) => (s === '+x' ? null : PANELLED), gable: PAINT.panel }
  if (id.startsWith('pabellon-2-porch')) return { side: (s) => (s === '+z' ? null : PANELLED), gable: PAINT.panel }
  if (id === 'annex') return { side: (s) => (s === '-z' ? null : { y0: 0, courses: [[Infinity, PAINT.brick]] }), gable: PAINT.brick }
  if (id === 'landing-block') return { side: (s) => (s === '-z' ? null : { y0: 0, courses: [[Infinity, PAINT.darkGlass]] }), gable: PAINT.darkGlass }
  return { side: () => PANELLED, gable: byRole(p.role) }
}

function hall(sheet: Sheet, p: P<'hall'>) {
  const c = Math.cos(p.yaw)
  const sn = Math.sin(p.yaw)
  const base = p.base ?? 0
  const W = (x: number, y: number, z: number): V3 => [p.at[0] + x * c + z * sn, base + y, p.at[1] - x * sn + z * c]
  const dir = (x: number, y: number, z: number): V3 => [x * c + z * sn, y, -x * sn + z * c]
  const L = p.length / 2
  if (p.section) return sectionHall(sheet, p, W, dir)
  const look = hallLook(p)
  const h = p.width / 2
  // the walls to the eaves, in courses (their roofs are the roof sheets over them)
  for (const wl of hallWalls(p)) {
    const cs = look.side(wl.side)
    if (!cs) continue
    const k = wl.side[0] === '+' ? 1 : -1
    const onX = wl.side[1] === 'x'
    const Q = (u: number, y: number) => (onX ? W(k * h, y, u) : W(u, y, k * L))
    let y = cs.y0
    for (const [top, paint] of cs.courses) {
      const y1 = Math.min(top, p.eaves)
      const [c0, c1] = [Math.max(y, wl.y0), Math.min(y1, wl.y1)]
      if (c1 > c0) sheet.use(paint, Y).face([Q(wl.u0, c0), Q(wl.u1, c0), Q(wl.u1, c1), Q(wl.u0, c1)], onX ? dir(k, 0, 0) : dir(0, 0, k))
      y = Math.max(y, y1)
    }
  }
  // the gables' triangles, where the gable wall is drawn
  for (const s of [-1, 1] as const) {
    if (!look.side(s > 0 ? '+z' : '-z')) continue
    sheet.use(look.gable, Y).face([W(-h, p.eaves, s * L), W(h, p.eaves, s * L), W(0, p.ridge, s * L)], dir(0, 0, s))
  }
}

/** the lean-to aisle (a hall with its own section): its north glass wall's dark room, its two end walls in courses; its
 *  roof is the aisle's sheets, its south face is against the high shed */
function sectionHall(sheet: Sheet, p: P<'hall'>, W: (x: number, y: number, z: number) => V3, dir: (x: number, y: number, z: number) => V3) {
  const sec = p.section!
  const L = p.length / 2
  const xMax = Math.max(...sec.map((q) => q[0]))
  for (let i = 0; i < sec.length; i++) {
    const [x0, y0] = sec[i]!
    const [x1, y1] = sec[(i + 1) % sec.length]!
    if (Math.abs(x1 - x0) > 0.01 || Math.abs(x0 - xMax) > 0.01) continue
    sheet.use(PAINT.inside, Y).face([W(x0, y0, -L), W(x1, y1, -L), W(x1, y1, L), W(x0, y0, L)], dir(1, 0, 0))
  }
  for (const s of [-1, 1] as const) {
    let y = 0
    for (const [top, paint] of BEHIND_GLASS!.courses) {
      const piece = clipY(sec, y, top)
      if (piece.length >= 3) sheet.use(paint, Y).face(piece.map(([x, yy]) => W(x, yy, s * L)), dir(0, 0, s))
      y = top
    }
  }
}

// ── canopies: roof sheets, caps, fascia, risers, the continents ──────────────────────────────────────────────────

/** a sheet on four corners, `thick` deep (straight down); a card when it has no thickness */
function slab(sheet: Sheet, cs: V3[], thick: number, under?: BPaint, yaw = Y) {
  sheet.face(cs, [0, 1, 0])
  if (thick <= 0.001) return
  const dn = cs.map((q) => [q[0], q[1] - thick, q[2]] as V3)
  const m = mid(cs)
  for (let k = 0; k < 4; k++) {
    const j = (k + 1) % 4
    sheet.face([cs[k]!, cs[j]!, dn[j]!, dn[k]!], sub(mid([cs[k]!, cs[j]!]), m))
  }
  if (under) sheet.use(under, yaw)
  sheet.face(dn, [0, -1, 0])
}

function canopy(sheet: Sheet, s: Sheets, p: P<'canopy'>) {
  const id = p.id
  if (id.startsWith('globe-continent')) return continent(s.foil, p)
  // the corrugated sheets: their ribs run down the slope (the tiles locked to the plane, squared to the hall they roof)
  if (/^roof-\d+-[sn]$/.test(id)) return slab(sheet.use(PAINT.roof, Y, 1), p.corners, p.thick)
  if (id.startsWith('aisle-roof')) return slab(sheet.use(PAINT.aisle, Y, 1), p.corners, p.thick)
  if (id.startsWith('porch-roof')) {
    // the porch's sheets lap under the aisle's, as corrugated sheets are laid: 5 cm lower, run 0.3 m up under them
    // (flush and edge to edge, their seam cracked open at the T-junctions and flickered from afar)
    const cs = p.corners.map((q) => [q[0], q[1] - 0.05, q[2]] as V3)
    const top = Math.max(...cs.map((q) => q[1]))
    const hi = cs.map((q) => Math.abs(q[1] - top) < 1e-3)
    const up = norm(sub(mid(cs.filter((_, k) => hi[k])), mid(cs.filter((_, k) => !hi[k]))))
    return slab(sheet.use(PAINT.aisle, Y, 1), cs.map((q, k) => (hi[k] ? add(q, up, 0.3) : q)), p.thick)
  }
  if (/-roof-[ab]$/.test(id)) {
    const yaw = id.startsWith('pabellon-2-roof') ? HALL_U : HALL_V
    return slab(sheet.use(PAINT.roof, yaw, 1), p.corners, p.thick, undefined, yaw)
  }
  if (id.startsWith('riser')) return slab(sheet.use(PAINT.darkGlass, Y), p.corners, p.thick)
  slab(sheet.use(id.startsWith('ridge') || id.startsWith('fascia') ? PAINT.white : byRole(p.role), Y), p.corners, p.thick)
}

/** the globe's rings: each ring's plane normal, its radius offset (so no two rings' faces lie flush where they cross at
 *  the poles), and the sphere's centre and radius */
function globeRings() {
  const rings = PARTS.filter((q): q is P<'pipe'> => q.kind === 'pipe' && q.id.startsWith('globe-ring-'))
  const pts = rings[0]!.points
  const c = mid(pts)
  const R = dist(pts[0]!, c)
  return {
    c,
    R,
    rings: rings.map((r, j) => ({ id: r.id, off: 0.025 * j, m: norm(cross(sub(r.points[0]!, c), sub(r.points[4]!, c))) })),
  }
}

/** a flat hoop band round the globe: its faces tangent to the sphere, 0.3 wide and 5 cm thick */
function ring(sheet: Sheet, p: P<'pipe'>) {
  const g = globeRings()
  const me = g.rings.find((r) => r.id === p.id)!
  const hw = 0.15
  const at = (q: V3, dr: number, dm: number): V3 => {
    const r = norm(sub(q, g.c))
    return add(add(g.c, r, g.R + me.off + dr), me.m, dm)
  }
  const n = p.points.length
  for (let k = 0; k < n; k++) {
    const a = p.points[k]!
    const b = p.points[(k + 1) % n]!
    const o = sub(mid([a, b]), g.c)
    sheet.face([at(a, 0.025, -hw), at(b, 0.025, -hw), at(b, 0.025, hw), at(a, 0.025, hw)], o)
    sheet.face([at(a, -0.025, -hw), at(b, -0.025, -hw), at(b, -0.025, hw), at(a, -0.025, hw)], mul(o, -1))
    sheet.face([at(a, -0.025, hw), at(b, -0.025, hw), at(b, 0.025, hw), at(a, 0.025, hw)], me.m)
    sheet.face([at(a, -0.025, -hw), at(b, -0.025, -hw), at(b, 0.025, -hw), at(a, 0.025, -hw)], mul(me.m, -1))
  }
}

/** a silver continent: a wavy cut sheet from one ring to the next, curved on the sphere, passing through both bands,
 *  in the kit's mirror steel */
function continent(foil: Foil, p: P<'canopy'>) {
  const g = globeRings()
  const [c00, c10, c11, c01] = p.corners
  const i = g.rings.findIndex((r) => Math.abs(dot(sub(c00, g.c), r.m)) < 0.02)
  const Rc = g.R + 0.025 * Math.max(0, i) + 0.0125
  const seed = Number(p.id.slice(-1))
  const wob = (s: number, k: number) => 0.5 + 0.5 * Math.sin(s * 7.3 + seed * 2.1 + k * 4.7)
  const at = (s: number, t: number): V3 => {
    const tb = 0.06 + 0.16 * wob(s, 0)
    const tt = 0.94 - 0.16 * wob(s, 1)
    const tt2 = tb + (tt - tb) * t
    const q = lerp(lerp(c00, c10, s), lerp(c01, c11, s), tt2)
    return add(g.c, norm(sub(q, g.c)), Rc)
  }
  const S = 4
  const T = 3
  const v = (q: V3) => new THREE.Vector3(q[0], q[1], q[2])
  for (let a = 0; a < S; a++)
    for (let b = 0; b < T; b++) {
      const q = [at(a / S, b / T), at((a + 1) / S, b / T), at((a + 1) / S, (b + 1) / T), at(a / S, (b + 1) / T)]
      // (wound outward: the foil takes its facet's normal from its winding)
      const o = sub(mid(q), g.c)
      const [q0, q1, q2, q3] = dot(cross(sub(q[1]!, q[0]!), sub(q[2]!, q[0]!)), o) < 0 ? [q[3]!, q[2]!, q[1]!, q[0]!] : [q[0]!, q[1]!, q[2]!, q[3]!]
      foil.tri([v(q0), v(q1), v(q2)])
      foil.tri([v(q0), v(q2), v(q3)])
    }
}

// ── boxes ─────────────────────────────────────────────────────────────────────────────────────────────────────────

interface BoxLook {
  side: BPaint
  top: BPaint | null
  under?: BPaint
  /** bronze mullion posts on its open faces, up to this height; `ends` also at the faces' ends */
  posts?: { top: number; every: number; ends: boolean }
}

function boxLook(p: P<'box'>): BoxLook {
  const id = p.id
  if (/^entrance-[swe]$/.test(id)) return { side: PAINT.glass, top: null, posts: { top: 8.1, every: 5.6, ends: true } }
  if (id === 'glass-box') return { side: PAINT.glass, top: null, posts: { top: 9.25, every: 5.2, ends: true } }
  if (/^glass-[snwe]/.test(id)) return { side: PAINT.glass, top: PAINT.glass, posts: { top: p.size[1] - 0.1, every: 6.6, ends: false } }
  if (id.startsWith('clerestory')) return { side: PAINT.glass, top: null }
  if (id.endsWith('-roof')) return { side: PAINT.fascia, top: PAINT.roof, under: PAINT.fascia }
  if (id.startsWith('annex-door')) return { side: PAINT.door, top: PAINT.door }
  if (id.startsWith('pillar')) return { side: PAINT.stone, top: PAINT.stone }
  if (id.startsWith('bench')) return { side: PAINT.granite, top: PAINT.granite }
  if (id.startsWith('hedge')) return { side: PAINT.leaf, top: PAINT.leaf }
  if (id.startsWith('totem')) return { side: PAINT.corten, top: PAINT.corten }
  const paint = byRole(p.role)
  return { side: paint, top: paint }
}

function box(sheet: Sheet, s: Sheets, p: P<'box'>) {
  const look = boxLook(p)
  const glass = look.side === PAINT.glass
  const target = glass ? s.glass : sheet
  const c = Math.cos(p.yaw ?? 0)
  const sn = Math.sin(p.yaw ?? 0)
  const [sx, sy, sz] = p.size
  const Q = (x: number, y: number, z: number): V3 => [p.at[0] + x * c + z * sn, p.at[1] + y, p.at[2] - x * sn + z * c]
  const corners: [number, number][] = [[-sx / 2, -sz / 2], [sx / 2, -sz / 2], [sx / 2, sz / 2], [-sx / 2, sz / 2]]
  // (a clerestory pane's ends only at the nave's ends: between segments they're inside the band)
  const k = p.id.startsWith('clerestory') ? Number(p.id.slice(11)) : 0
  const open: [V3, V3, V3][] = []
  for (let i = 0; i < 4; i++) {
    const [x0, z0] = corners[i]!
    const [x1, z1] = corners[(i + 1) % 4]!
    const mx = (x0 + x1) / 2
    const mz = (z0 + z1) / 2
    const out = norm([mx * c + mz * sn, 0, -mx * sn + mz * c])
    const cm = Q(mx, sy / 2, mz)
    if (attached(cm, out)) continue
    if (k) {
      const du = UV(out[0], out[2])[0]
      if (Math.abs(du) > 0.5 && !((k === 1 && du < 0) || (k === SEGS && du > 0))) continue
    }
    target.use(look.side, Y).face([Q(x0, 0, z0), Q(x1, 0, z1), Q(x1, sy, z1), Q(x0, sy, z0)], out)
    open.push([Q(x0, 0, z0), Q(x1, 0, z1), out])
  }
  if (look.top) target.use(look.top, Y, look.top === PAINT.roof ? 1 : -1).face(corners.map(([x, z]) => Q(x, sy, z)), [0, 1, 0])
  // (resting on the ground, a deck or another block, it has no underside; a roof slab does)
  if (p.at[1] > 1) target.use(look.under ?? look.side, Y).face(corners.map(([x, z]) => Q(x, 0, z)), [0, -1, 0])
  // the bronze mullion posts, half in the glass, from the ground up into the crown (or the roof)
  if (look.posts) {
    const { top, every, ends } = look.posts
    const seen: V3[] = []
    sheet.use(PAINT.bronze, Y)
    for (const [a, b] of open) {
      const L = dist(a, b)
      const n = Math.max(1, Math.round(L / every))
      const along = norm(sub(b, a))
      for (let j = ends ? 0 : 1; j <= (ends ? n : n - 1); j++) {
        const f = lerp(a, b, j / n)
        if (seen.some((q) => dist(q, f) < 0.05)) continue
        seen.push(f)
        const ax: V3 = Math.abs(dot(along, [Math.cos(Y), 0, -Math.sin(Y)])) > 0.7 ? along : [along[2], 0, -along[0]]
        sheet.bar(f, add(f, [0, top, 0]), 0.34, 0.34, ax)
      }
    }
  }
}

// ── trusses: the entrance crowns and the chimney's ladder ────────────────────────────────────────────────────────

/**
 * A crown run: the perforated bronze plate on the run's line, a bronze post every ~2.4 m in front of it, the W
 * zig-zag of flat bars bay by bay in front of those, a cross-bar in each A, and top and bottom chords that grip the
 * glass behind (5 cm into it) and hold it all. The front runs (s, n) carry the corners; the side runs' chords stop a
 * little smaller inside theirs, so no two faces lie flush.
 */
function crown(sheet: Sheet, p: P<'truss'>) {
  const [, key, face] = p.id.split('-') as [string, string, string]
  const box = byId(`entrance-${key}`) as P<'box'>
  const runs = PARTS.filter((q): q is P<'truss'> => q.kind === 'truss' && q.id.startsWith(`crown-${key}-`))
  const A = p.from
  const B = p.to
  const len = dist(A, B)
  const d = norm(sub(B, A))
  let n: V3 = [d[2], 0, -d[0]]
  if (dot(n, sub(mid([A, B]), box.at)) < 0) n = mul(n, -1)
  const primary = face === 's' || face === 'n'
  const shared = (q: V3) => runs.some((r) => r !== p && (dist(r.from, q) < 0.01 || dist(r.to, q) < 0.01))
  const y0 = A[1] - p.depth / 2
  const y1 = A[1] + p.depth / 2
  const at = (t: number, y: number, o: number): V3 => {
    const q = add(add(A, d, t), n, o)
    return [q[0], y, q[2]]
  }
  // the plate, between the chords
  sheet.use(PAINT.mesh, Y).face([at(0, y0 + 0.12, 0), at(len, y0 + 0.12, 0), at(len, y1 - 0.15, 0), at(0, y1 - 0.15, 0)], n)
  // the chords: from 5 cm inside the glass out past the plate; the front runs' past the corners
  sheet.use(PAINT.bronze, Y)
  const i = primary ? 0 : 0.03
  const [ea, eb] = [primary && shared(A) ? 0.25 : 0, primary && shared(B) ? 0.25 : 0]
  for (const [ya, yb] of [[y0, y0 + 0.22], [y1 - 0.3, y1 - 0.06]] as const) {
    const ym = (ya + yb) / 2
    sheet.bar(at(-ea, ym, -0.05), at(len + eb, ym, -0.05), 0.6 - 2 * i, yb - ya - 2 * i, n)
  }
  // the posts
  const nb = Math.max(2, Math.round(len / 2.4))
  const T = (k: number) => (len * k) / nb
  for (let k = 0; k <= nb; k++) {
    if ((k === 0 || k === nb) && !primary && shared(k === 0 ? A : B)) continue
    sheet.bar(at(T(k), y0, 0.1), at(T(k), y1, 0.1), 0.1, 0.06, d)
  }
  // the W: bay by bay, up and down, ends in the chords
  const [yb, yt] = [y0 + 0.11, y1 - 0.18]
  for (let k = 0; k < nb; k++) {
    const up = k % 2 === 0
    sheet.bar(at(T(k), up ? yb : yt, 0.19), at(T(k + 1), up ? yt : yb, 0.19), 0.07, 0.16, n)
  }
  // each A's cross-bar, half way up, from diagonal to diagonal
  const ym = (yb + yt) / 2
  for (let k = 0; k + 1 < nb; k += 2) {
    const l = T(k) + (T(k + 1) - T(k)) * 0.5 - 0.08
    const r = T(k + 1) + (T(k + 2) - T(k + 1)) * 0.5 + 0.08
    sheet.bar(at(l, ym, 0.14), at(r, ym, 0.14), 0.05, 0.1, n)
  }
}

/** the chimney's ladder: two rails, a card of cut-out rungs between them, brackets into the shaft */
function ladder(sheet: Sheet, p: P<'truss'>) {
  const { w, a, len } = memberAxes(p.from, p.to, p.yaw)
  const chimney = byId('chimney') as P<'vessel'>
  const hw = 0.28
  sheet.use(PAINT.steel, Y)
  for (const s of [-1, 1]) sheet.bar(add(p.from, w, s * hw), add(p.to, w, s * hw), 0.07, 0.07, w)
  sheet.use(PAINT.rungs, Y).face([add(p.from, w, -hw), add(p.from, w, hw), add(p.to, w, hw), add(p.to, w, -hw)])
  sheet.use(PAINT.steel, Y)
  for (let y = 3; y <= len; y += 5) {
    const t = Math.min(y, len - 0.25)
    const q = add(p.from, a, t)
    const toAxis = norm([chimney.at[0] - q[0], 0, chimney.at[2] - q[2]])
    sheet.bar(q, add(q, toAxis, 0.62), 0.08, 0.08, w)
  }
}

// ── vessels ───────────────────────────────────────────────────────────────────────────────────────────────────────

interface VesselLook {
  paintAt: (y: number, top: boolean) => BPaint
  hoop?: BPaint
}

function vesselLook(p: P<'vessel'>): VesselLook {
  const id = p.id
  if (id === 'chimney') return { paintAt: (y) => (y >= 41.99 ? PAINT.soot : PAINT.chimney), hoop: PAINT.chimneyBand }
  if (id.startsWith('pot')) return { paintAt: (_y, top) => (top ? PAINT.soil : PAINT.pot) }
  if (id.startsWith('topiary')) return { paintAt: () => PAINT.leaf }
  if (id.startsWith('bin')) return { paintAt: (y) => (y < 0.78 ? PAINT.slats : PAINT.corten) }
  if (id.startsWith('flagpole')) return { paintAt: () => PAINT.pole }
  if (id === 'stone-disc') return { paintAt: () => PAINT.cortenStone }
  return { paintAt: () => byRole(p.role) }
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

/** a vessel's point: radius r at height y on side k, in its own frame (laid over onto its axis if it has one) */
function vesselPoint(p: P<'vessel'>) {
  const n = p.sides ?? 16
  const yaw = p.yaw ?? 0
  const f = vesselAxes(p)
  return (r: number, y: number, k: number): V3 => {
    const a = (k / n) * TAU + yaw
    const l: V3 = [r * Math.sin(a), y, r * Math.cos(a)]
    if (!f) return add(p.at, l)
    return add(add(add(p.at, f[0], l[0]), f[1], l[1]), f[2], l[2])
  }
}

function vessel(sheet: Sheet, s: Sheets, p: P<'vessel'>) {
  // the Domo's flat mirror facets, the tubes' smooth steel and window bands: the kit's foil
  if (p.stagger) return void s.foil.sphere(p)
  if (p.id.startsWith('tube')) return void s.foil.tube(p, { windows: true })
  const look = vesselLook(p)
  const n = p.sides ?? 16
  const at = vesselPoint(p)
  const prof = p.profile
  const topY = prof[prof.length - 1]![1]
  const axisC = (y: number) => at(0, y, 0)
  for (let i = 1; i < prof.length; i++) {
    const [r0, y0] = prof[i - 1]!
    const [r1, y1] = prof[i]!
    if (r0 < 0.01 && r1 < 0.01) continue
    // (a flat foot on the ground is never seen)
    if (!p.axis && y0 === 0 && y1 === 0 && p.at[1] < 0.2) continue
    const top = y1 >= topY - 1e-6 && Math.abs(y1 - y0) < Math.abs(r1 - r0) + 1e-6
    sheet.use(look.paintAt((y0 + y1) / 2, top), Y)
    for (let k = 0; k < n; k++) {
      const q = [at(r0, y0, k), at(r0, y0, k + 1), at(r1, y1, k + 1), at(r1, y1, k)]
      // outward: away from the axis, or up/down on a flat course
      const mdl = mid(q)
      const o = Math.abs(y1 - y0) < 1e-6 ? sub(at(0, y0 + (r1 < r0 ? 1 : -1), 0), axisC(y0)) : sub(mdl, axisC((y0 + y1) / 2))
      if (r0 < 0.01) sheet.face([q[0]!, q[2]!, q[3]!], o)
      else if (r1 < 0.01) sheet.face([q[0]!, q[1]!, q[2]!], o)
      else sheet.face(q, o)
    }
  }
  // proud hoops at the bands: an outer face and its top and bottom lips
  if (look.hoop && p.bands) {
    sheet.use(look.hoop, Y)
    for (const b of p.bands) {
      const r = radiusAt(p.profile, b) + 0.14
      const r0 = r - 0.24
      for (let k = 0; k < n; k++) {
        const o = sub(at(1, b, k + 0.5), at(0, b, 0))
        sheet.face([at(r, b - 0.25, k), at(r, b - 0.25, k + 1), at(r, b + 0.25, k + 1), at(r, b + 0.25, k)], o)
        sheet.face([at(r0, b + 0.25, k), at(r0, b + 0.25, k + 1), at(r, b + 0.25, k + 1), at(r, b + 0.25, k)], [0, 1, 0])
        sheet.face([at(r0, b - 0.25, k), at(r0, b - 0.25, k + 1), at(r, b - 0.25, k + 1), at(r, b - 0.25, k)], [0, -1, 0])
      }
    }
  }
  if (p.id === 'globe-base') globeHubs(sheet, p)
}

/** a plain lathe (the hubs): `sides` round, its caps and walls */
function lathe(sheet: Sheet, at: V3, profile: [number, number][], sides: number) {
  const P3 = (r: number, y: number, k: number): V3 => [at[0] + r * Math.sin((k / sides) * TAU), at[1] + y, at[2] + r * Math.cos((k / sides) * TAU)]
  for (let i = 1; i < profile.length; i++) {
    const [r0, y0] = profile[i - 1]!
    const [r1, y1] = profile[i]!
    for (let k = 0; k < sides; k++) {
      const am = ((k + 0.5) / sides) * TAU
      const out: V3 = [Math.sin(am) * (y1 - y0), -(r1 - r0), Math.cos(am) * (y1 - y0)]
      const q = [P3(r0, y0, k), P3(r0, y0, k + 1), P3(r1, y1, k + 1), P3(r1, y1, k)]
      if (r0 < 0.01) sheet.face([q[0]!, q[2]!, q[3]!], out)
      else if (r1 < 0.01) sheet.face([q[0]!, q[1]!, q[2]!], out)
      else sheet.face(q, out)
    }
  }
}

/**
 * The globe's hubs, where its rings cross at the poles: a corten cap over the top (proud of every ring's band) and a
 * short post from inside the drum up round the bottom crossing. They belong to the first ring, so they turn with the
 * globe (../b.ts splits the rings out to spin).
 */
function globeHubs(sheet: Sheet, base: P<'vessel'>) {
  const g = globeRings()
  sheet.tag(PARTS.findIndex((q) => q.id === 'globe-ring-1'), 'rust').use(PAINT.corten, Y)
  lathe(sheet, [g.c[0], g.c[1] + g.R - 0.1, g.c[2]], [[0, 0], [0.32, 0], [0.32, 0.26], [0, 0.26]], 10)
  const foot = base.at[1] + base.profile[base.profile.length - 1]![1] - 0.05
  lathe(sheet, [g.c[0], foot, g.c[2]], [[0, 0], [0.34, 0], [0.34, g.c[1] - g.R + 0.1 - foot], [0, g.c[1] - g.R + 0.1 - foot]], 10)
  sheet.tag(PARTS.indexOf(base), base.role)
}

// ── pipes: the globe's rings and the bollards' chains ────────────────────────────────────────────────────────────

function pipe(sheet: Sheet, p: P<'pipe'>) {
  if (p.id.startsWith('globe-ring')) return ring(sheet.use(PAINT.corten, Y), p)
  sheet.use(p.id.startsWith('chain') ? PAINT.steel : byRole(p.role), Y)
  // a chain slung between its posts, sagging; any other pipe a run of thin bars
  const pts = p.id.startsWith('chain') && p.points.length === 2 ? [p.points[0]!, add(lerp(p.points[0]!, p.points[1]!, 0.5), [0, -0.12, 0]), p.points[1]!] : p.points
  for (let i = 1; i < pts.length; i++) sheet.bar(pts[i - 1]!, pts[i]!, p.r * 1.4, p.r * 1.4, undefined, false)
}

// ── floors ────────────────────────────────────────────────────────────────────────────────────────────────────────

function floorLook(id: string): { top: BPaint; side: BPaint | null } {
  if (id.startsWith('lawn')) return { top: PAINT.grass, side: PAINT.soil }
  if (id.startsWith('paving-red')) return { top: PAINT.redPave, side: PAINT.redPave }
  if (id === 'plaza-north') return { top: PAINT.apron, side: PAINT.apron }
  if (id.startsWith('forum')) return { top: PAINT.forum, side: PAINT.forum }
  if (id === 'fountain-platform') return { top: PAINT.platform, side: PAINT.platform }
  if (id === 'fountain-tiles') return { top: PAINT.tiles, side: PAINT.tiles }
  return { top: PAINT.paving, side: PAINT.paving }
}

function deck(sheet: Sheet, s: Sheets, p: P<'deck'>) {
  // the water's surface only (its sides stand in the rims), on the kit's water, on a grid squared to the nave
  if (p.id.startsWith('water')) return void s.water.pool(p.outline, p.y, { yaw: AXIS })
  const look = floorLook(p.id)
  const o = p.outline
  const y = p.y
  const tris = THREE.ShapeUtils.triangulateShape(o.map(([x, z]) => new THREE.Vector2(x, z)), [])
  sheet.use(look.top, Y)
  for (const [a, b, c] of tris) sheet.face([[o[a!]![0], y, o[a!]![1]], [o[b!]![0], y, o[b!]![1]], [o[c!]![0], y, o[c!]![1]]], [0, 1, 0])
  if (!look.side) return
  sheet.use(look.side, Y)
  const y0 = y - p.thick
  // (outward: the side of the edge away from the polygon, by its winding)
  let area = 0
  for (let i = 0; i < o.length; i++) {
    const [x0, z0] = o[i]!
    const [x1, z1] = o[(i + 1) % o.length]!
    area += x0 * z1 - x1 * z0
  }
  for (let i = 0; i < o.length; i++) {
    const [x0, z0] = o[i]!
    const [x1, z1] = o[(i + 1) % o.length]!
    if (Math.hypot(x1 - x0, z1 - z0) < 1e-4) continue
    const out: V3 = area > 0 ? [z1 - z0, 0, -(x1 - x0)] : [-(z1 - z0), 0, x1 - x0]
    sheet.face([[x0, y0, z0], [x1, y0, z1], [x1, y, z1], [x0, y, z0]], out)
  }
}

// ── walls, beams, the rest ────────────────────────────────────────────────────────────────────────────────────────

function wallPaint(p: P<'wall'>): BPaint {
  if (p.id.startsWith('fountain-tiles-')) return PAINT.navy
  if (p.id.startsWith('fountain-') || p.id.startsWith('globe-rim')) return PAINT.rim
  if (p.id.startsWith('chimney-yard')) return PAINT.panel
  return byRole(p.role)
}

function wall(sheet: Sheet, s: Sheets, p: P<'wall'>) {
  const a: V3 = [p.from[0], p.height / 2, p.from[1]]
  const b: V3 = [p.to[0], p.height / 2, p.to[1]]
  sheet.use(wallPaint(p), Y).bar(a, b, p.thick, p.height)
  if (p.id.startsWith('fountain-weir-')) weir(s, p)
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
 * kit's spill over its crest, along the stretch of it the upper water reaches, 6 cm clear of the rims at its ends.
 */
function weir(s: Sheets, p: P<'wall'>) {
  const upper = byId('water-fountain') as P<'deck'> | undefined
  const low = PARTS.filter((q): q is P<'deck'> => q.kind === 'deck' && q.id.startsWith('water-fountain-low'))
  if (!upper || !low.length) return
  const L = Math.hypot(p.to[0] - p.from[0], p.to[1] - p.from[1])
  const e: V2 = [(p.to[0] - p.from[0]) / L, (p.to[1] - p.from[1]) / L]
  const back: V2 = [-U_DIR[0], -U_DIR[2]]
  const at = (t: number, o: number): V2 => [p.from[0] + e[0] * t + back[0] * o, p.from[1] + e[1] * t + back[1] * o]
  let [t0, t1] = [Infinity, -Infinity]
  for (let t = 0; t <= L; t += 0.02) {
    if (!inside(at(t, p.thick / 2 + 0.05), upper.outline)) continue
    t0 = Math.min(t0, t)
    t1 = Math.max(t1, t)
  }
  if (!(t1 > t0)) return
  const m = at((t0 + t1) / 2, -p.thick / 2 - 0.3)
  const below = low.find((q) => inside(m, q.outline)) ?? low[0]!
  s.water.role('glass').weir({ from: at(t0 + 0.06, 0), to: at(t1 - 0.06, 0), crest: p.height, thick: p.thick, upper: upper.y, lower: below.y, toward: [U_DIR[0], U_DIR[2]] })
  s.water.role(p.role)
}

/** the massing's own pieces, in one paper each (the kinds this style doesn't redraw) */
function pieces(sheet: Sheet, p: Part, papers: BPaint[], outward?: (c: V3) => V3) {
  piecesOf(p).forEach((piece, i) => {
    sheet.role(piece.role).use(papers[Math.min(i, papers.length - 1)]!, Y).geometry(piece.geometry, outward)
  })
  sheet.role(p.role)
}

// ── the sign and the banners ──────────────────────────────────────────────────────────────────────────────────────

function sign(sheet: Sheet, s: Sheets, p: P<'sign'>) {
  const [w, h] = p.size
  const d = SIGN_DEPTH
  const fwd: V3 = [Math.sin(p.yaw), 0, Math.cos(p.yaw)]
  const side: V3 = [Math.cos(p.yaw), 0, -Math.sin(p.yaw)]
  const m = add(p.at, fwd, d / 2)
  // the bronze board, its back on the glass, and the crisp print 4 cm proud of it (and pulled forward in depth)
  sheet.use(PAINT.signBack, Y).bar(add(m, side, -(w / 2 + 0.2)), add(m, side, w / 2 + 0.2), d, h + 0.3, fwd)
  s.extra.push(signFace({ text: p.text, size: [w, h], at: p.at, yaw: p.yaw, out: d + 0.04, ...SIGN }))
}

/** the exhibition banners: black totems hanging from their rod on brackets, a coloured title block and pale lettering */
function flags(sheet: Sheet, p: P<'flags'>) {
  const a = p.from
  const b = p.to
  const along = norm(sub(b, a))
  // facing away from the glass box it hangs on
  const box = byId(`entrance-${p.id.slice(-1)}`) as P<'box'>
  const out: V3 = [-along[2], 0, along[0]]
  const F = dot(out, sub(a, box.at)) >= 0 ? out : mul(out, -1)
  sheet.use(PAINT.bronze, Y).bar(add(a, along, -0.5), add(b, along, 0.5), 0.12, 0.12, F)
  for (const t of [0, 0.5, 1]) {
    const q = add(lerp(a, b, t), along, t === 0 ? -0.4 : t === 1 ? 0.4 : 0)
    sheet.bar(q, add(q, F, -0.14), 0.1, 0.1, along)
  }
  const [bw, bh] = p.size
  for (let k = 0; k < p.count; k++) {
    const q = add(lerp(a, b, p.count > 1 ? k / (p.count - 1) : 0.5), F, 0.04)
    const P = (u: number, v: number, o = 0): V3 => add(add(add(q, along, u), [0, v, 0]), F, o)
    sheet.use(PAINT.banner, Y).face([P(-bw / 2, -0.15), P(bw / 2, -0.15), P(bw / 2, -bh), P(-bw / 2, -bh)], F)
    sheet.use({ weave: 'grid', tile: [1, 1], color: BANNER_ACCENTS[p.id === 'banners-e' ? 1 : 0]!, spread: 0, gap: 1 }, Y)
    sheet.face([P(-bw / 2 + 0.15, -0.5, 0.06), P(bw / 2 - 0.15, -0.5, 0.06), P(bw / 2 - 0.15, -1.6, 0.06), P(-bw / 2 + 0.15, -1.6, 0.06)], F)
    sheet.use({ weave: 'grid', tile: [1, 1], color: '#efe9dd', spread: 0, gap: 1 }, Y)
    for (let r = 0; r < 3; r++) {
      const yy = -2.2 - r * 0.5
      sheet.face([P(-bw / 2 + 0.2, yy, 0.06), P(bw / 2 - 0.2 - r * 0.2, yy, 0.06), P(bw / 2 - 0.2 - r * 0.2, yy - 0.22, 0.06), P(-bw / 2 + 0.2, yy - 0.22, 0.06)], F)
    }
  }
}

// ── the map ───────────────────────────────────────────────────────────────────────────────────────────────────────

type Styler<K extends Kind> = (p: P<K>, sheet: Sheet, s: Sheets) => void

export const STYLE: { [K in Kind]: Styler<K> } = {
  vessel: (p, sheet, s) => vessel(sheet, s, p),
  pipe: (p, sheet) => pipe(sheet, p),
  truss: (p, sheet) => (p.id.startsWith('crown') ? crown(sheet, p) : p.id === 'chimney-ladder' ? ladder(sheet, p) : pieces(sheet, p, [PAINT.steel])),
  beam: (p, sheet) => sheet.use(PAINT.steel, Y).bar(p.from, p.to, p.width, p.depth),
  deck: (p, sheet, s) => deck(sheet, s, p),
  stair: (p, sheet) => pieces(sheet, p, [PAINT.steel, PAINT.bronze]),
  box: (p, sheet, s) => box(sheet, s, p),
  hall: (p, sheet) => hall(sheet, p),
  disc: (p, sheet) => pieces(sheet, p, [PAINT.white]),
  slope: (p, sheet) => pieces(sheet, p, [PAINT.ramp, PAINT.rim], (c) => (c[1] > 0.3 ? [0, 1, 0] : [0, 0, 0])),
  wall: (p, sheet, s) => wall(sheet, s, p),
  canopy: (p, sheet, s) => canopy(sheet, s, p),
  sign: (p, sheet, s) => sign(sheet, s, p),
  flags: (p, sheet) => flags(sheet, p),
  rock: (p, sheet) => pieces(sheet, p, [PAINT.leaf], (c) => sub(c, p.at)),
  vault: (p, sheet) => pieces(sheet, p, [byRole(p.role)]),
}

/** lay one part (PARTS[index]) onto the sheets, every face tagged with the part's index and its role */
export function stylePart(s: Sheets, p: Part, index: number) {
  for (const sh of [s.paper, s.ground, s.glass]) sh.tag(index, p.role)
  s.foil.tag(index, p.role)
  s.water.tag(index, p.role)
  const extras = s.extra.length
  ;(STYLE[p.kind] as Styler<Kind>)(p as never, sheetOf(s, p), s)
  for (const m of s.extra.slice(extras)) tagPart(m.geometry, index, ROLES.indexOf(p.role))
}
