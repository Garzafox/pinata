// PROTOTYPE — the Centro de las Artes, variant L: the per-kind styling, in Horno 3 L's pattern (part → kind styler →
// papers → one mesh a sheet), on the kit's paper (../../../kit/sheet, mosaic, sign), after the Auditorio's L and Nave
// Lewis's A (copied, not imported). No decal lies on a wall: every wall is cut into cells by its openings (`wallFace`),
// and each cell takes its own paper (brick, the arch recesses' deeper brick, the plinth, a window, a timber door), the
// windows on the glass sheet in the glass role; the arches' heads and the oculus are fans cut into the same plane.
//   halls      the naves: each long wall in bays of two storeys of windows, each gable in its three pieces (the south
//              aisle's end with its arched door, the nave's with its three tall arch recesses, the north aisle's), the
//              faces behind the clerestory bands plain brick; the annexes likewise (the NW one's oculus gable); their own
//              roof faces aren't drawn (the sheets lie over every one of them)
//   canopies   the roof sheets as slabs in the corrugated paper (./../l.ts roofPaper), their long tiles down the slope
//   boxes      the clerestories and the entrances' glass on the kit's mirror paper; the Cineteca's canopy and porch box
//              in dark steel; the white block; the yard's units; the pylon's head; the sculptures
//   machinery  the pylon's lattice, the water tower's tank, legs and braces: grey steel on the straight grid
//   ground     the paving's pale squares, their terracotta bands 6 cm proud on a second depth layer; the yard's floor
//   prints     the signs (letters alone on the canopy; a dark board over CdA II's door) and the banners' words
// Every face is tagged with its part's index and its role (a window in a brick wall is 'glass').
import * as THREE from 'three'
import { tagPart } from '../../../fx/tag'
import { hallSection, hallW } from '../../../kit/geometry'
import { piecesOf } from '../../../kit/massing'
import { type Box, type Canopy, type Deck, type Flags, type Hall, type Part, ROLES, type Sign, type V2, type V3 } from '../../../kit/parts'
import { type Sheet, add, cross, len, lerp, mul, norm, sub } from '../../../kit/sheet'
import { signFace, signTexture } from '../../../kit/sign'
import { HALL_U, N, UV, facing } from '../../info'
import { BANNERS, INK, PAINT, type Paint } from './paint'

export interface Sheets {
  /** the brick, the doors, the white block and chimney, the sculptures (the house mosaic) */
  paper: Sheet
  /** the machinery and the dark steel on the straight grid: the pylon, the water tower, the canopy, the units */
  metal: Sheet
  /** the corrugated roof sheets (front faces only) */
  roof: Sheet
  /** the windows, the clerestories, the entrances' glass (the kit's mirror paper) */
  glass: Sheet
  /** the paving and the yard; the paving's bands 6 cm over it on their own depth layer */
  ground: Sheet
  inlay: Sheet
  /** meshes with their own material (the prints) */
  extra: { geometry: THREE.BufferGeometry; material: THREE.Material }[]
}

/** the tile frame: the naves' (rows along their walls) */
const FRAME = HALL_U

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

/** lays a geometry's triangles on a sheet (without its downward faces, `skipDown`: a slab's underside on the ground) */
function lay(sheet: Sheet, g: THREE.BufferGeometry, skipDown = false) {
  for (const [a, b, c] of trisOf(g)) {
    const n = cross(sub(b, a), sub(c, a))
    const l = len(n)
    if (l < 1e-9) continue
    if (skipDown && n[1] / l < -0.9) continue
    sheet.tri(a, b, c)
  }
}

/** a part's pieces laid on a sheet in one paper */
function laid(sheet: Sheet, p: Part, paint: Paint, skipDown = false) {
  for (const piece of piecesOf(p)) {
    sheet.role(piece.role).use(paint, FRAME)
    lay(sheet, piece.geometry, skipDown)
  }
  sheet.role(p.role)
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

/** an opening in a wall, in the wall's own (s along it, y up): its paper (glass on the glass sheet), and a head: an arch
 *  over the rect (`arch`: the rect is the head's zone, a half disc in `paint` over the wall's own paper in its corners),
 *  or a round window filling the rect (`disc`) */
interface Opening { s0: number; s1: number; y0: number; y1: number; paint: Paint; glass?: boolean; head?: 'arch' | 'disc' }

/** the plinth course's height */
const PLINTH = 0.6
/** the arches' and the oculus's facets a quarter */
const ARC = 6

/**
 * A flat convex wall (poly in (s, y), mapped into the world by F, facing `out`) in `base` paper, cut into cells along
 * every opening's edges: each cell takes the first opening it lies in (or the plinth under PLINTH, or the base), and
 * each row's run of cells in one paper is laid as one face; the heads' zones are laid as fans.
 */
function wallFace(s: Sheets, poly: V2[], F: (a: number, y: number) => V3, out: V3, openings: Opening[], base: Paint = PAINT.brick) {
  const sMin = Math.min(...poly.map((q) => q[0]))
  const sMax = Math.max(...poly.map((q) => q[0]))
  const yMax = Math.max(...poly.map((q) => q[1]))
  const inRange = (v: number, a: number, b: number) => v > a + 1e-6 && v < b - 1e-6
  const xs = [...new Set([sMin, sMax, ...openings.flatMap((o) => [o.s0, o.s1]).filter((v) => inRange(v, sMin, sMax))])].sort((a, b) => a - b)
  const ys = [...new Set([0, yMax, PLINTH, ...openings.flatMap((o) => [o.y0, o.y1]).filter((v) => inRange(v, 0, yMax))])].sort((a, b) => a - b)
  const face = (pts: V2[], paint: Paint, glass: boolean) => {
    const piece = clipConvex(pts, poly)
    if (piece.length < 3) return
    const sheet = glass ? s.glass : s.paper
    if (glass) sheet.role('glass')
    sheet.use(paint, FRAME).face(piece.map(([a, y]) => F(a, y)), out)
  }
  for (let j = 0; j + 1 < ys.length; j++) {
    const [y0, y1] = [ys[j]!, ys[j + 1]!]
    // each row's cells, then its runs of one paper laid as one face
    const cells: ({ s0: number; s1: number; paint: Paint; glass: boolean } | null)[] = []
    for (let i = 0; i + 1 < xs.length; i++) {
      const [s0, s1] = [xs[i]!, xs[i + 1]!]
      const cs = (s0 + s1) / 2
      const cy = (y0 + y1) / 2
      const o = openings.find((q) => cs > q.s0 && cs < q.s1 && cy > q.y0 && cy < q.y1)
      // (the heads' zones are laid on their own)
      cells.push(o?.head ? null : { s0, s1, paint: o ? o.paint : cy < PLINTH ? PAINT.plinth : base, glass: !!o?.glass })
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
  for (const o of openings) if (o.head) head(s, o, F, out, base)
}

/** an arch's head or a round window: fans in its zone, the opening's paper inside the curve, the wall's in the corners */
function head(s: Sheets, o: Opening, F: (a: number, y: number) => V3, out: V3, base: Paint) {
  const R = (o.s1 - o.s0) / 2
  const cx = (o.s0 + o.s1) / 2
  const cy = o.head === 'arch' ? o.y0 : (o.y0 + o.y1) / 2
  const inner = o.glass ? s.glass : s.paper
  const at = (t: number): V2 => [cx + R * Math.cos(t), cy + R * Math.sin(t)]
  // the quarters: [from, to] angles and the zone's corner beyond them
  const quarters: [number, number, V2][] = [[Math.PI / 2, Math.PI, [o.s0, o.y1]], [0, Math.PI / 2, [o.s1, o.y1]]]
  if (o.head === 'disc') quarters.push([Math.PI, (3 * Math.PI) / 2, [o.s0, o.y0]], [(3 * Math.PI) / 2, 2 * Math.PI, [o.s1, o.y0]])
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

/** windows in bays along a long wall (s from −half to half), a row per storey, skipping the bays `skip` names */
function bays(half: number, top: number, pitch: number, rows: [number, number][], skip: (s: number) => boolean = () => false): Opening[] {
  const n = Math.max(1, Math.round((2 * half) / pitch))
  const p = (2 * half) / n
  const w = Math.min(1.7, p * 0.42)
  const out: Opening[] = []
  for (let k = 0; k < n; k++) {
    const c = -half + (k + 0.5) * p
    if (skip(c)) continue
    for (const [y0, y1] of rows) if (y1 < top - 0.5) out.push({ s0: c - w / 2, s1: c + w / 2, y0, y1, paint: PAINT.window, glass: true })
  }
  return out
}
const win = (c: number, w: number, y0: number, y1: number): Opening => ({ s0: c - w / 2, s1: c + w / 2, y0, y1, paint: PAINT.window, glass: true })
/** an arched timber door: its leaves and, over them, its round head */
const door = (c: number, w: number, h: number): Opening[] => [
  { s0: c - w / 2, s1: c + w / 2, y0: 0, y1: h, paint: PAINT.door },
  { s0: c - w / 2, s1: c + w / 2, y0: h, y1: h + w / 2, paint: PAINT.door, head: 'arch' },
]
/** a gable's tall arch recess, its windows inside it (listed first, so they win) */
const recess = (c: number, w: number, y0: number, spring: number): Opening[] => [
  win(c, w * 0.42, y0 + 0.6, y0 + 3.2),
  win(c, w * 0.42, spring - 2.4, spring - 0.4),
  { s0: c - w / 2, s1: c + w / 2, y0, y1: spring, paint: PAINT.recess },
  { s0: c - w / 2, s1: c + w / 2, y0: spring, y1: spring + w / 2, paint: PAINT.recess, head: 'arch' },
]

// ── halls ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/** the storeys' window rows */
const ROWS: [number, number][] = [[1.0, 3.3], [5.0, 7.6]]
const ROWS3: [number, number][] = [[1.0, 3.3], [5.0, 7.6], [9.0, 11.2]]

/** a long wall's bays skipped where something stands in front of it: CdA II's door, its sign and banners */
function skipOf(p: Hall, x: number): (s: number) => boolean {
  if (p.id === 'cda2' && x < 0) return (z) => z > 11.88 - 7 && z < 11.88 + 3
  return () => false
}

/** a nave's gable end, in its three convex pieces: the south aisle's end (an arched door, windows), the nave's (three
 *  tall arch recesses, windows under the outer two), the north aisle's (a door if it's wide enough, else windows) */
function naveEnd(s: Sheets, p: Hall, z: number) {
  const sec = hallSection(p)
  const [a, e, c, b] = [sec[0]![0], sec[1]![0], sec[3]![0], sec[6]![0]]
  const r = (b + c) / 2
  const nw = c - b
  const F = (x: number, y: number) => hallW(p, x, y, z)
  const out = sub(hallW(p, 0, 0, z + Math.sign(z)), hallW(p, 0, 0, z))
  const m = (a + b) / 2
  wallFace(s, [[a, 0], [b, 0], [b, sec[7]![1]], [a, sec[8]![1]]], F, out, [...door(m, 2.4, 3.2), win(m - 3.3, 1.5, 1.0, 3.3), win(m + 3.3, 1.5, 1.0, 3.3), win(m - 3.3, 1.5, 5.0, 7.6), win(m, 1.5, 5.0, 7.6), win(m + 3.3, 1.5, 5.0, 7.6)])
  const openings: Opening[] = []
  for (const k of [-1, 0, 1]) {
    const cx = r + k * nw * 0.305
    openings.push(...recess(cx, nw * 0.24, 4.4, 11.4))
    if (k) openings.push(win(cx, 1.8, 1.0, 3.3))
  }
  wallFace(s, [[b, 0], [c, 0], [c, sec[4]![1]], [r, sec[5]![1]], [b, sec[6]![1]]], F, out, openings)
  const n = (c + e) / 2
  const north: Opening[] = e - c > 5 ? [...door(n, 2.2, 3.0), win(n, 1.4, 5.0, 7.6)] : [win(n, 1.4, 1.0, 3.3), win(n, 1.4, 5.0, 7.6)]
  wallFace(s, [[c, 0], [e, 0], [e, sec[2]![1]], [c, sec[3]![1]]], F, out, north)
}

/** an annex's gable: the NW annex's west gable with its oculus and three tall windows (u02), the SE annex's south one
 *  in three storeys; their other ends plain (the NW's east end in two storeys) */
function annexEnd(s: Sheets, p: Hall, z: number) {
  const sec = hallSection(p)
  const h = p.width / 2
  const F = (x: number, y: number) => hallW(p, x, y, z)
  const out = sub(hallW(p, 0, 0, z + Math.sign(z)), hallW(p, 0, 0, z))
  let openings: Opening[] = []
  if (p.id === 'annex-nw') {
    openings = z < 0
      ? [{ s0: -0.6, s1: 0.6, y0: p.eaves + 0.6, y1: p.eaves + 1.8, paint: PAINT.window, glass: true, head: 'disc' }, ...[-3.2, 0, 3.2].map((c) => win(c, 1.3, 2.6, 8.6))]
      : [-h / 2, 0, h / 2].flatMap((c) => [win(c, 1.5, 1.0, 3.3), win(c, 1.5, 5.0, 7.8)])
  } else if (z < 0) openings = [-h * 0.55, 0, h * 0.55].flatMap((c) => ROWS3.map(([y0, y1]) => win(c, 1.6, y0, y1)))
  wallFace(s, sec, F, out, openings)
}

/** the pilasters between the bays: PIER wide, PIER_OUT proud of the wall (sunk 5 cm into it; no back face), to its top */
const PIER = 0.5
const PIER_OUT = 0.15
/** the south aisles' eave brackets (u12): struts from the wall up to the deep eave's sheet, at every pilaster */
const BRACKET = { foot: 8.9, reach: 0.85, w: 0.14 }

/** a pilaster on a long wall of hall p (its x, facing sx) at z = c, up to `top` */
function pier(s: Sheets, p: Hall, x: number, sx: number, c: number, top: number) {
  const W = (dx: number, y: number, z: number) => hallW(p, x + sx * dx, y, z)
  const out = (dx: number, dz: number): V3 => sub(hallW(p, sx * dx, 0, dz), hallW(p, 0, 0, 0))
  const [f, b, z0, z1] = [PIER_OUT, -0.05, c - PIER / 2, c + PIER / 2]
  s.paper.use(PAINT.brick, FRAME)
  s.paper.face([W(f, 0, z0), W(f, 0, z1), W(f, top, z1), W(f, top, z0)], out(1, 0))
  s.paper.face([W(b, 0, z0), W(f, 0, z0), W(f, top, z0), W(b, top, z0)], out(0, -1))
  s.paper.face([W(b, 0, z1), W(f, 0, z1), W(f, top, z1), W(b, top, z1)], out(0, 1))
  s.paper.face([W(b, top, z0), W(f, top, z0), W(f, top, z1), W(b, top, z1)], [0, 1, 0])
}

/** where a nave's south eave has no brackets: under CdA II's SE annex, its entrance's sign and banners */
const noBracket = (p: Hall, z: number) => p.id === 'cda2' && (z > 18 || (z > 11.88 - 7 && z < 11.88 + 3))

function hall(s: Sheets, p: Hall) {
  const sec = hallSection(p)
  const L = p.length / 2
  const dir = (x: number, y: number, z: number): V3 => sub(hallW(p, x, y, z), hallW(p, 0, 0, 0))
  const nave = !!p.section
  for (let i = 0; i < sec.length; i++) {
    const [xa, ya] = sec[i]!
    const [xb, yb] = sec[(i + 1) % sec.length]!
    // the walls only: the roof faces lie under the sheets, and the floor on the ground
    if (Math.abs(xa - xb) > 1e-6) continue
    const [y0, y1] = [Math.min(ya, yb), Math.max(ya, yb)]
    const F = (z: number, y: number) => hallW(p, xa, y, z)
    const out = dir(Math.sign(xa), 0, 0)
    // a wall that rises from the ground has its storeys of windows; the faces behind the clerestories are plain
    const pitch = nave ? 4.45 : 4.0
    const openings = y0 > 0.01 ? [] : bays(L, y1, pitch, p.id === 'annex-se' ? ROWS3 : ROWS, skipOf(p, xa))
    wallFace(s, [[-L, y0], [L, y0], [L, y1], [-L, y1]], F, out, openings)
    if (y0 > 0.01) continue
    // the pilasters between the bays, and under a nave's south eave its brackets
    const n = Math.max(1, Math.round((2 * L) / pitch))
    const skip = skipOf(p, xa)
    for (let k = 1; k < n; k++) {
      const c = -L + (k * 2 * L) / n
      if (skip(c)) continue
      pier(s, p, xa, Math.sign(xa), c, y1 - 0.08)
      if (nave && xa < 0 && !noBracket(p, c)) {
        const sx = Math.sign(xa)
        // up to 6 cm under the deep eave's sheet (it drops 3 m over the aisle's 10.5 m, and hangs 8 cm under its top)
        const under = y1 + 0.14 - BRACKET.reach * (3 / 10.5) - 0.08 - 0.06
        s.paper.use(PAINT.roofUnder, FRAME).bar(hallW(p, xa + sx * PIER_OUT * 0.5, BRACKET.foot, c), hallW(p, xa + sx * BRACKET.reach, under, c), BRACKET.w, BRACKET.w)
      }
    }
  }
  for (const z of [-L, L]) (nave ? naveEnd : annexEnd)(s, p, z)
}

// ── canopies: the roof sheets ─────────────────────────────────────────────────────────────────────────────────────

/** a sheet's ridge-wise yaw: the tile frame whose x runs along its level edge (the corrugation's rows run along it; the
 *  long tiles run down the slope) */
function levelYaw(cs: V3[]) {
  let best = Infinity
  let d: V3 = sub(N(1, 0, 0), N(0, 0, 0))
  for (let k = 0; k < 4; k++) {
    const e = sub(cs[(k + 1) % 4]!, cs[k]!)
    const l = Math.hypot(e[0], e[2])
    if (l < 0.5) continue
    const slope = Math.abs(e[1]) / l
    if (slope < best) (best = slope), (d = e)
  }
  return Math.atan2(-d[2], d[0])
}

function sheetRoof(s: Sheets, p: Canopy) {
  const cs = [...p.corners]
  const top = /aisle/.test(p.id) ? PAINT.roofLow : PAINT.roof
  const yaw = levelYaw(cs)
  const down: V3 = [0, -p.thick, 0]
  const bot = cs.map((c) => add(c, down))
  const mid = mul(cs.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 0.25)
  s.roof.use(top, yaw, 1).face(cs, [0, 1, 0])
  s.roof.use(PAINT.roofUnder, yaw, 1)
  for (let k = 0; k < 4; k++) {
    const e = mul(add(cs[k]!, cs[(k + 1) % 4]!), 0.5)
    s.roof.face([cs[k]!, cs[(k + 1) % 4]!, bot[(k + 1) % 4]!, bot[k]!], [e[0] - mid[0], 0, e[2] - mid[2]])
  }
  s.roof.face(bot, [0, -1, 0])
}

// ── boxes ─────────────────────────────────────────────────────────────────────────────────────────────────────────

function box(s: Sheets, p: Box) {
  const id = p.id
  if (p.role === 'glass') {
    s.glass.role('glass')
    return laid(s.glass, p, /clerestory/.test(id) ? PAINT.clerestory : PAINT.entrance, true)
  }
  if (id === 'cda1-entrance-w-canopy' || id === 'cda1-porch-e-box') return laid(s.metal, p, PAINT.dark, id !== 'cda1-entrance-w-canopy')
  if (id === 'pylon-head') return laid(s.metal, p, PAINT.pylon)
  if (id.startsWith('yard-unit')) return laid(s.metal, p, PAINT.unit, true)
  if (id === 'cda1-block-se') return laid(s.paper, p, PAINT.white, true)
  const statue = id === 'sculpture-court-1' ? PAINT.gold : id === 'sculpture-court-2' ? PAINT.statue : PAINT.pink
  laid(s.paper, p, statue, true)
}

// ── the ground ────────────────────────────────────────────────────────────────────────────────────────────────────

/** the paving's squares: a band every PITCH m each way (in the naves' frame), BAND wide, 6 cm proud */
const PITCH = 2.8
const BAND = 0.25
const PROUD = 0.06
/** how far a band stops short of the paving's edge */
const INSET = 0.45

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
  if (p.id === 'yard-floor') return laid(s.ground, p, PAINT.yard, true)
  laid(s.ground, p, PAINT.paving, true)
  if (p.id === 'sculpture-pad') return
  // the bands, each a strip 6 cm proud, on the inlay's layer; kept INSET inside the paving's edge
  const poly = p.outline.map(([x, z]) => UV(x, z))
  const lo = [Math.min(...poly.map((q) => q[0])), Math.min(...poly.map((q) => q[1]))]
  const hi = [Math.max(...poly.map((q) => q[0])), Math.max(...poly.map((q) => q[1]))]
  const y = p.y + PROUD / 2
  s.inlay.use(PAINT.band, FRAME)
  for (const alongU of [true, false]) {
    const [a0, a1] = alongU ? [lo[1]!, hi[1]!] : [lo[0]!, hi[0]!]
    for (let at = Math.ceil(a0 / PITCH) * PITCH; at < a1; at += PITCH) {
      // the band's two edges must both lie inside: the stretch common to both
      const edges = [inside(poly, at - BAND / 2, alongU), inside(poly, at + BAND / 2, alongU)]
      for (const [b0, b1] of edges[0]!) {
        for (const [c0, c1] of edges[1]!) {
          const [q0, q1] = [Math.max(b0, c0) + INSET, Math.min(b1, c1) - INSET]
          if (q1 - q0 < 0.6) continue
          const A = alongU ? N(q0, y, at) : N(at, y, q0)
          const B = alongU ? N(q1, y, at) : N(at, y, q1)
          s.inlay.bar(A, B, BAND, PROUD, alongU ? sub(N(0, 0, 1), N(0, 0, 0)) : sub(N(1, 0, 0), N(0, 0, 0)))
        }
      }
    }
  }
}

// ── prints ────────────────────────────────────────────────────────────────────────────────────────────────────────

function sign(s: Sheets, p: Sign) {
  // CINETECA · FOTOTECA: letters alone on the dark canopy's face; CENTRO DE LAS ARTES: white on a dark band over the
  // door (w04); both 6 cm off what they're on, with the print's polygon offset
  const board = p.id === 'cda2-sign' ? INK.board : null
  s.extra.push(signFace({ text: p.text, size: p.size, at: p.at, yaw: p.yaw, out: 0.06, board, ink: INK.light, line: null, logo: false, scale: board ? 0.6 : 0.72 }))
}

/** the banners: a dark rod on two brackets, each banner a print, its word reading up it */
function flags(s: Sheets, p: Flags) {
  const along = norm(sub(p.to, p.from))
  const [du, dv] = p.id === 'cda1-banners' ? [-1, 0] : [0, -1]
  const yaw = facing(du, dv)
  const fwd: V3 = [Math.sin(yaw), 0, Math.cos(yaw)]
  s.metal.use(PAINT.rod, FRAME).bar(add(p.from, along, -0.3), add(p.to, along, 0.3), 0.08, 0.08, fwd)
  for (const t of [0, 1]) {
    const q = add(lerp(p.from, p.to, t), along, t ? 0.2 : -0.2)
    s.metal.bar(q, add(q, fwd, -0.14), 0.06, 0.06, along)
  }
  const look = BANNERS[p.id] ?? { color: '#3a3d42', words: [] }
  const [bw, bh] = p.size
  for (let k = 0; k < p.count; k++) {
    const q = add(lerp(p.from, p.to, p.count > 1 ? k / (p.count - 1) : 0.5), fwd, 0.02)
    const map = signTexture({ text: look.words[k] ?? '', size: [bh, bw], board: look.color, ink: INK.light, line: null, logo: false, scale: 0.6 })
    const geometry = new THREE.PlaneGeometry(bh, bw).rotateZ(Math.PI / 2).rotateY(yaw).translate(q[0], q[1] - 0.1 - bh / 2, q[2])
    const material = new THREE.MeshStandardMaterial({ map, roughness: 0.85, metalness: 0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })
    s.extra.push({ geometry, material })
  }
}

// ── the map ───────────────────────────────────────────────────────────────────────────────────────────────────────

function style(s: Sheets, p: Part) {
  switch (p.kind) {
    case 'hall':
      return hall(s, p)
    case 'canopy':
      return sheetRoof(s, p)
    case 'box':
      return box(s, p)
    case 'deck':
      return deck(s, p)
    case 'sign':
      return sign(s, p)
    case 'flags':
      return flags(s, p)
    case 'vessel':
      return p.id === 'tank' ? laid(s.metal, p, PAINT.tank) : laid(s.paper, p, PAINT.chimney, true)
    case 'beam':
      return laid(s.metal, p, PAINT.tankLeg)
    case 'truss':
      return laid(s.metal, p, PAINT.pylon)
    case 'wall':
      return laid(s.paper, p, PAINT.brick, true)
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

