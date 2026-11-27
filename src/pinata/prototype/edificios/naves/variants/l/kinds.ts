// PROTOTYPE — the Naves Generadores, Mitsubishi y Sopladores, variant L: the per-kind styling, in Horno 3 L's pattern
// (part → kind styler → papers → one mesh a sheet), on the kit's paper (../../../kit/sheet, mosaic), after the Centro de
// las Artes' and Carlos Prieto's L (copied, not imported). No decal lies on a wall: every wall is cut into cells by its
// openings (`wallFace`), each cell taking its own paper (the wall's bands: plinth, brick or stucco, a cap or coping; a
// window on the glass sheet in the glass role; a door, a louvre band or a shutter on the straight grid), the arches'
// heads and the oculus fans cut into the same plane. What stands proud of a wall (pilasters, string courses, the doors'
// leaves, brackets) is real geometry, 6 cm or more off it and sunk 2 cm into it, never flush. Faces that lie inside a
// neighbour (an aisle's side in the nave, the Generadores' east gable in the Mitsubishi) aren't laid.
//   halls      the Generadores: bays of two storeys of windows between brick pilasters (the lower row only where no aisle
//              stands against it), its west gable with an arched door, two rows of windows and an oculus; the
//              Mitsubishi: brick with cream string courses, its gables' pilasters up to the parapets, the glass-block
//              windows, the arched timber door's opening, the east wall's five bays and the sliding door's opening; the
//              Sopladores: nine bays a side between charcoal steel pilasters, arched windows below, square ones above,
//              the grey louvre band under the eaves, its gables with brick pilaster strips, arched doors and windows.
//              Each hall's roof is two corrugated sheets laid over its roof line (the eaves and verges overhanging; the
//              Mitsubishi's stopping inside its parapets), front faces only (../l.ts roofPaper)
//   boxes      the aisles (brick bays, a cap course, the flat membrane roof), the stair core in grey render, the plant on
//              the grid; the Mitsubishi's stepped parapets (brick, cream coping); the doors' leaves (the arched timber
//              and steel ones as arched slabs, the sliding door with its track); the back-of-house in beige stucco with a
//              grey plinth and a pale coping, shutters and doors on its road side, high windows round it, the solar array
//   machinery  the ducts in charcoal with rusty plates, on rust brackets to the wall's pilasters; the cyclone; the rust
//              platform, its rails (accent), its struts
//   ground     four layers, each its own sheet with more polygon offset than the one under it (../l.ts): the yard's
//              asphalt, the Explanada's paving, its slate squares 4 cm over it, its lawns 8 cm over it with their kerbs
//   fence      the green bars on the grid between black posts; the canopy's translucent stripes on dark posts
// Every face is tagged with its part's index and its role (a window in a brick wall is 'glass', a rail 'accent').
import * as THREE from 'three'
import { hallW } from '../../../kit/geometry'
import { piecesOf } from '../../../kit/massing'
import type { Box, Canopy, Deck, Hall, Part, Pipe, Role, Stair, V2, V3, Vessel, Wall } from '../../../kit/parts'
import { type Sheet, add, cross, len, lerp, mul, norm, sub } from '../../../kit/sheet'
import { U, V, YAW_BOX, at3, uvOf } from '../../info'
import { PAINT, type Paint } from './paint'

export interface Sheets {
  /** the house mosaic: brick, stucco, render, timber, concrete, the machinery */
  paper: Sheet
  /** the straight grid: louvres, steel doors, shutters, steel pilasters, plant, the fence's bars, the canopy, solar */
  metal: Sheet
  /** the corrugated roof sheets (front faces only) */
  roof: Sheet
  /** the windows (the kit's mirror paper: nothing is modelled behind them) */
  glass: Sheet
  /** the ground's layers: the yard's asphalt, the Explanada's paving, its slate squares, its lawns */
  yard: Sheet
  plaza: Sheet
  inlay: Sheet
  lawn: Sheet
}

const UP: V3 = [0, 1, 0]
const U3: V3 = [U[0], 0, U[1]]
const V3G: V3 = [V[0], 0, V[1]]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
/** the tile frame: the naves' grid (rows along their walls) */
const FRAME = YAW_BOX

// ── the parts' extents and the solids (set once per build by `prepare`) ─────────────────────────────────────────

interface Ext { u0: number; u1: number; v0: number; v1: number; y0: number; y1: number }
let EXT = new Map<string, Ext>()
let SOLIDS: Part[] = []

/** a hall's along (z) direction in the world */
const hallZ = (p: Hall): V3 => [Math.sin(p.yaw), 0, Math.cos(p.yaw)]

/** each box's and hall's extent on the naves' grid (u, v) and in height, and the solids that hide faces */
export function prepare(parts: Part[]) {
  EXT = new Map()
  SOLIDS = parts.filter((p) => p.kind === 'box' || p.kind === 'hall')
  for (const p of parts) {
    if (p.kind === 'box') {
      const [cu, cv] = uvOf([p.at[0], p.at[2]])
      EXT.set(p.id, { u0: cu - p.size[0] / 2, u1: cu + p.size[0] / 2, v0: cv - p.size[2] / 2, v1: cv + p.size[2] / 2, y0: p.at[1], y1: p.at[1] + p.size[1] })
    } else if (p.kind === 'hall') {
      const [cu, cv] = uvOf(p.at)
      const alongU = Math.abs(dot(hallZ(p), U3)) > 0.9
      const [du, dv] = alongU ? [p.length, p.width] : [p.width, p.length]
      EXT.set(p.id, { u0: cu - du / 2, u1: cu + du / 2, v0: cv - dv / 2, v1: cv + dv / 2, y0: 0, y1: p.ridge })
    }
  }
}
const ext = (id: string) => EXT.get(id)!

/** is a point inside a solid (a box, or a hall under its roof line) other than `self` */
function insideSolid(q: V3, self: Part) {
  for (const p of SOLIDS) {
    if (p === self) continue
    if (p.kind === 'box') {
      const yaw = p.yaw ?? 0
      const d = sub(q, p.at)
      const x = d[0] * Math.cos(yaw) - d[2] * Math.sin(yaw)
      const z = d[0] * Math.sin(yaw) + d[2] * Math.cos(yaw)
      if (Math.abs(x) < p.size[0] / 2 && Math.abs(z) < p.size[2] / 2 && d[1] > 0 && d[1] < p.size[1]) return true
    } else if (p.kind === 'hall') {
      const dx = q[0] - p.at[0]
      const dz = q[2] - p.at[1]
      const x = dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw)
      const z = dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)
      const h = p.width / 2
      if (Math.abs(x) < h && Math.abs(z) < p.length / 2 && q[1] < p.eaves + (p.ridge - p.eaves) * (1 - Math.abs(x) / h)) return true
    }
  }
  return false
}

// ── faces and openings ────────────────────────────────────────────────────────────────────────────────────────────

/** which way a face looks on the grid: north (−v), south (+v), east (+u), west (−u); '?' off the grid */
type Side = 'N' | 'S' | 'E' | 'W' | '?'
/** a flat wall: its foot at s = 0 (o), along it (t), out of it (n), its outline in (s, y) (convex), its side, and the grid
 *  coordinate (u or v) along it at s = 0 with its sign, so openings can be placed by the grid */
interface Face { o: V3; t: V3; n: V3; poly: V2[]; len: number; side: Side; g0: number; sg: number; yaw: number }

function makeFace(o: V3, t: V3, n: V3, poly: V2[], yaw = FRAME): Face {
  const side: Side = dot(n, U3) > 0.9 ? 'E' : dot(n, U3) < -0.9 ? 'W' : dot(n, V3G) > 0.9 ? 'S' : dot(n, V3G) < -0.9 ? 'N' : '?'
  const alongU = Math.abs(dot(t, U3)) > 0.9
  const [u, v] = uvOf([o[0], o[2]])
  return { o, t, n, poly, len: Math.max(...poly.map((q) => q[0])), side, g0: alongU ? u : v, sg: Math.sign(dot(t, alongU ? U3 : V3G)) || 1, yaw }
}
/** a point on a face: s along, y up, d out */
const FP = (f: Face, s: number, y: number, d = 0): V3 => add(add(add(f.o, f.t, s), UP, y), f.n, d)
/** a grid coordinate along a face, as its s */
const sOf = (f: Face, g: number) => (g - f.g0) * f.sg

/** is every sample of a face inside a neighbour */
function faceHidden(f: Face, self: Part) {
  const yMax = Math.max(...f.poly.map((q) => q[1]))
  let seen = 0
  for (let i = 0; i < 6; i++)
    for (let j = 0; j < 4; j++) {
      const s = (f.len * (i + 0.5)) / 6
      const y = (yMax * (j + 0.5)) / 4
      if (clipConvex([[s - 0.01, y - 0.01], [s + 0.01, y - 0.01], [s + 0.01, y + 0.01], [s - 0.01, y + 0.01]], f.poly).length < 3) continue
      if (!insideSolid(FP(f, s, y, 0.2), self)) return false
      seen++
    }
  return seen > 0
}

/** the four walls of a box (its foot at at[1]) */
function boxFaces(p: Box): Face[] {
  const yaw = p.yaw ?? 0
  const ex: V3 = [Math.cos(yaw), 0, -Math.sin(yaw)]
  const ez: V3 = [Math.sin(yaw), 0, Math.cos(yaw)]
  const [sx, h, sz] = p.size
  const out: Face[] = []
  for (const [n, t, hn, ht] of [[ex, ez, sx / 2, sz / 2], [mul(ex, -1), ez, sx / 2, sz / 2], [ez, ex, sz / 2, sx / 2], [mul(ez, -1), ex, sz / 2, sx / 2]] as [V3, V3, number, number][]) {
    out.push(makeFace(add(add(p.at, n, hn), t, -ht), t, n, [[0, 0], [2 * ht, 0], [2 * ht, h], [0, h]], yaw))
  }
  return out
}
/** a box's top (and its underside, if it stands clear of the ground) in one paper */
function boxTop(sheet: Sheet, p: Box, paint: Paint, under?: Paint) {
  const yaw = p.yaw ?? 0
  const ex: V3 = [Math.cos(yaw), 0, -Math.sin(yaw)]
  const ez: V3 = [Math.sin(yaw), 0, Math.cos(yaw)]
  const [sx, h, sz] = p.size
  const ring = (y: number) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => add(add(add(p.at, ex, (i! * sx) / 2), ez, (j! * sz) / 2), UP, y))
  sheet.use(paint, yaw).face(ring(h), UP)
  if (under) sheet.use(under, yaw).face(ring(0), mul(UP, -1))
}

/** the walls of a plain gabled hall: its long walls (x = ±width/2) and its gable ends (z = ±length/2) */
function hallFaces(p: Hall): Face[] {
  const h = p.width / 2
  const L = p.length / 2
  const out: Face[] = []
  for (const k of [1, -1]) {
    const o = hallW(p, k * h, 0, -L)
    out.push(makeFace(o, norm(sub(hallW(p, k * h, 0, L), o)), norm(sub(hallW(p, k * (h + 1), 0, 0), hallW(p, k * h, 0, 0))), [[0, 0], [2 * L, 0], [2 * L, p.eaves], [0, p.eaves]]))
  }
  for (const k of [1, -1]) {
    const o = hallW(p, -h, 0, k * L)
    out.push(makeFace(o, norm(sub(hallW(p, h, 0, k * L), o)), norm(sub(hallW(p, 0, 0, k * (L + 1)), hallW(p, 0, 0, k * L))), [[0, 0], [2 * h, 0], [2 * h, p.eaves], [h, p.ridge], [0, p.eaves]]))
  }
  return out
}

/** an opening in a wall, in the wall's (s, y): its paper and sheet (glass: the glass sheet, glass role; metal: the
 *  straight grid), and a head: an arch over the rect (the rect is the head's zone: a half disc in the opening's paper,
 *  the wall's in its corners), or a round window filling the rect (`disc`) */
interface Opening { s0: number; s1: number; y0: number; y1: number; paint: Paint; sheet?: 'glass' | 'metal'; head?: 'arch' | 'disc' }
/** an opening centred on c (s), w wide */
const opS = (c: number, w: number, y0: number, y1: number, paint: Paint, sheet?: Opening['sheet']): Opening => ({ s0: c - w / 2, s1: c + w / 2, y0, y1, paint, sheet })
/** an opening centred on the grid coordinate g */
const opG = (f: Face, g: number, w: number, y0: number, y1: number, paint: Paint, sheet?: Opening['sheet']) => opS(sOf(f, g), w, y0, y1, paint, sheet)
/** an arched opening: its rect from y0 to the spring, its round head over it */
const arch = (c: number, w: number, y0: number, spring: number, paint: Paint, sheet?: Opening['sheet']): Opening[] => [
  opS(c, w, y0, spring, paint, sheet),
  { ...opS(c, w, spring, spring + w / 2, paint, sheet), head: 'arch' },
]
const win = (c: number, w: number, y0: number, y1: number) => opS(c, w, y0, y1, PAINT.window, 'glass')

/** a convex polygon (in (s, y)) cut by another convex one: Sutherland–Hodgman */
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

/** a wall's bands by height: [up to y, paper] */
type Bands = [number, Paint][]
const bandAt = (b: Bands, y: number) => b.find(([top]) => y < top)?.[1] ?? b[b.length - 1]![1]
const sheetOf = (s: Sheets, o?: Opening) => (o?.sheet === 'glass' ? s.glass.role('glass') : o?.sheet === 'metal' ? s.metal : s.paper)

/** the arches' and the oculi's facets a quarter */
const ARC = 3

/**
 * A wall (a convex face) cut into cells along its openings' edges and its bands' heights: each cell takes the first
 * opening it lies in, or its band's paper; each row's run of cells in one paper on one sheet is laid as one face; the
 * heads' zones are laid as fans.
 */
function wallFace(s: Sheets, f: Face, openings: Opening[], bands: Bands) {
  const yMax = Math.max(...f.poly.map((q) => q[1]))
  const inRange = (v: number, a: number, b: number) => v > a + 1e-6 && v < b - 1e-6
  const xs = [...new Set([0, f.len, ...openings.flatMap((o) => [o.s0, o.s1]).filter((v) => inRange(v, 0, f.len))])].sort((a, b) => a - b)
  const ys = [...new Set([0, yMax, ...bands.map(([t]) => t).filter((v) => inRange(v, 0, yMax)), ...openings.flatMap((o) => [o.y0, o.y1]).filter((v) => inRange(v, 0, yMax))])].sort((a, b) => a - b)
  const face = (pts: V2[], paint: Paint, o?: Opening) => {
    const piece = clipConvex(pts, f.poly)
    if (piece.length < 3) return
    sheetOf(s, o).use(paint, f.yaw).face(piece.map(([a, y]) => FP(f, a, y)), f.n)
  }
  for (let j = 0; j + 1 < ys.length; j++) {
    const [y0, y1] = [ys[j]!, ys[j + 1]!]
    const cells: ({ s0: number; s1: number; paint: Paint; o?: Opening } | null)[] = []
    for (let i = 0; i + 1 < xs.length; i++) {
      const [s0, s1] = [xs[i]!, xs[i + 1]!]
      const cs = (s0 + s1) / 2
      const cy = (y0 + y1) / 2
      const o = openings.find((q) => cs > q.s0 && cs < q.s1 && cy > q.y0 && cy < q.y1)
      cells.push(o?.head ? null : { s0, s1, paint: o ? o.paint : bandAt(bands, cy), o })
    }
    for (let i = 0; i < cells.length; ) {
      const c = cells[i]
      if (!c) {
        i++
        continue
      }
      let k = i + 1
      while (k < cells.length && cells[k] && cells[k]!.paint === c.paint && cells[k]!.o?.sheet === c.o?.sheet) k++
      face([[c.s0, y0], [cells[k - 1]!.s1, y0], [cells[k - 1]!.s1, y1], [c.s0, y1]], c.paint, c.o)
      i = k
    }
  }
  for (const o of openings) if (o.head) head(s, f, o, bands)
}

/** an arch's head or a round window: fans in its zone, the opening's paper inside the curve, the wall's in the corners */
function head(s: Sheets, f: Face, o: Opening, bands: Bands) {
  const R = (o.s1 - o.s0) / 2
  const cx = (o.s0 + o.s1) / 2
  const cy = o.head === 'arch' ? o.y0 : (o.y0 + o.y1) / 2
  const base = bandAt(bands, (o.y0 + o.y1) / 2)
  const pt = (t: number): V2 => [cx + R * Math.cos(t), cy + R * Math.sin(t)]
  const quarters: [number, number, V2][] = [[Math.PI / 2, Math.PI, [o.s0, o.y1]], [0, Math.PI / 2, [o.s1, o.y1]]]
  if (o.head === 'disc') quarters.push([Math.PI, (3 * Math.PI) / 2, [o.s0, o.y0]], [(3 * Math.PI) / 2, 2 * Math.PI, [o.s1, o.y0]])
  for (const [t0, t1, corner] of quarters) {
    for (let k = 0; k < ARC; k++) {
      const a = pt(t0 + ((t1 - t0) * k) / ARC)
      const b = pt(t0 + ((t1 - t0) * (k + 1)) / ARC)
      sheetOf(s, o).use(o.paint, f.yaw).face([FP(f, cx, cy), FP(f, ...a), FP(f, ...b)], f.n)
      s.paper.use(base, f.yaw).face([FP(f, ...corner), FP(f, ...a), FP(f, ...b)], f.n)
    }
  }
}

/** a pilaster on a face at s: w wide, `proud` out of it (sunk 2 cm into it), from y0 to y1 */
function pier(sheet: Sheet, paint: Paint, f: Face, s: number, w: number, proud: number, y0: number, y1: number) {
  const d = (proud - 0.02) / 2
  sheet.use(paint, f.yaw).bar(FP(f, s, y0, d), FP(f, s, y1, d), w, proud + 0.02, f.t)
}
/** a string course along a face from s0 to s1, centred at y, `height` tall, `proud` out of it (sunk 2 cm) */
function course(sheet: Sheet, paint: Paint, f: Face, s0: number, s1: number, y: number, height: number, proud: number) {
  const d = (proud - 0.02) / 2
  sheet.use(paint, f.yaw).bar(FP(f, s0, y, d), FP(f, s1, y, d), proud + 0.02, height, f.n)
}

// ── the halls ─────────────────────────────────────────────────────────────────────────────────────────────────────

const BRICK_BANDS = (brick: Paint): Bands => [[0.6, PAINT.plinth], [99, brick]]

/** bays: n equal bays over [g0, g1] (grid), their centres and their edges */
function bays(g0: number, g1: number, pitch: number) {
  const n = Math.max(1, Math.round((g1 - g0) / pitch))
  const w = (g1 - g0) / n
  return { centres: Array.from({ length: n }, (_, k) => g0 + (k + 0.5) * w), edges: Array.from({ length: n + 1 }, (_, k) => g0 + k * w) }
}

/** the Nave Generadores: its long walls in bays of two storeys (the lower only where no aisle or core stands against
 *  it), its west gable (an arched door, two rows of windows, an oculus); its east gable lies in the Mitsubishi */
function generadores(s: Sheets, p: Hall, f: Face) {
  const g = ext(p.id)
  const mit = ext('mit-hall')
  const bands = BRICK_BANDS(PAINT.genBrick)
  if (f.side === 'N' || f.side === 'S') {
    const aisle = ext(f.side === 'N' ? 'gen-aisle-n' : 'gen-aisle-s')
    const core = ext('gen-core')
    const coreAt = (u: number, m: number) => f.side === 'N' && u > core.u0 - m && u < core.u1 + m
    const { centres, edges } = bays(g.u0, g.u1, 4.6)
    const ops: Opening[] = []
    for (const c of centres) {
      if (c > mit.u0 - 1.0 || coreAt(c, 1.0)) continue
      ops.push(opG(f, c, 1.6, 7.4, 10.2, PAINT.window, 'glass'))
      if (c > aisle.u1 + 1.0) ops.push(opG(f, c, 1.6, 1.4, 4.4, PAINT.window, 'glass'))
    }
    wallFace(s, f, ops, bands)
    for (const e of edges.slice(1, -1)) {
      if (e > mit.u0 - 0.3) continue
      const foot = coreAt(e, 0.3) ? core.y1 : e < aisle.u1 + 0.3 ? aisle.y1 : -0.05
      pier(s.paper, PAINT.genBrick, f, sOf(f, e), 0.5, 0.15, foot, p.eaves - 0.08)
    }
    return
  }
  // the west gable (s along v)
  const c = f.len / 2
  const ops: Opening[] = [
    ...arch(c, 3.0, 0, 3.6, PAINT.door),
    ...[-7.6, -4.4, 4.4, 7.6].map((d) => win(c + d, 1.5, 1.4, 4.4)),
    ...[-7.6, -4.4, 0, 4.4, 7.6].map((d) => win(c + d, 1.5, 6.4, 9.6)),
    { ...win(c, 0.9, p.eaves + 0.25, p.eaves + 1.15), head: 'disc' },
  ]
  wallFace(s, f, ops, bands)
  for (const d of [-9.7, -6.0, -2.2, 2.2, 6.0, 9.7]) pier(s.paper, PAINT.genBrick, f, c + d, 0.5, 0.15, -0.05, p.eaves - 0.08)
}

/** the Nave Mitsubishi: brick with cream string courses; its gables' pilasters up to the parapets, the glass-block
 *  windows, the south door's arched opening (its leaf is mit-door-s), the north door and window; the east wall's five
 *  bays, high glass-block windows, the sliding door's opening (its leaf is mit-door-e); the west wall plain */
function mitsubishi(s: Sheets, p: Hall, f: Face) {
  const bands = BRICK_BANDS(PAINT.mitBrick)
  const parapet = ext('mit-parapet-s1')
  if (f.side === 'S' || f.side === 'N') {
    const c = f.len / 2
    const gb = (d: number, w: number, y0: number, y1: number) => opS(c + d, w, y0, y1, PAINT.glassBlock, 'glass')
    const door = ext('mit-door-s')
    const ops: Opening[] =
      f.side === 'S'
        ? [...arch(c, door.u1 - door.u0, door.y0, door.y1 - (door.u1 - door.u0) / 2, PAINT.door), gb(-4.6, 2.0, 2.4, 9.8), gb(4.6, 2.0, 2.4, 9.8)]
        : [opS(c, 2.0, 0, 3.0, PAINT.steelDoor, 'metal'), gb(0, 2.4, 4.2, 9.8), gb(-4.6, 2.0, 2.4, 9.8), gb(4.6, 2.0, 2.4, 9.8)]
    wallFace(s, f, ops, bands)
    // the pilasters up under the lowest parapet step; the sill and head courses (the sill's round the door)
    for (const [d, w] of [[-7.65, 0.7], [-2.75, 0.6], [2.75, 0.6], [7.65, 0.7]] as const) pier(s.paper, PAINT.mitBrick, f, c + d, w, 0.22, -0.05, parapet.y0)
    const half = (f.side === 'S' ? (door.u1 - door.u0) / 2 : 1.0) + 0.2
    for (const [a, b] of [[0.05, c - half], [c + half, f.len - 0.05]]) course(s.paper, PAINT.cream, f, a!, b!, 2.25, 0.18, 0.1)
    course(s.paper, PAINT.cream, f, 0.05, f.len - 0.05, 10.0, 0.2, 0.1)
    return
  }
  if (f.side === 'W') return wallFace(s, f, [], bands)
  // the east wall (s along v): five bays, the middle one wide for the sliding door
  const door = ext('mit-door-e')
  const edges = [ext(p.id).v0 + 0.35, 9.9, 13.6, 18.8, 22.4, ext(p.id).v1 - 0.35]
  const ops: Opening[] = [opS(sOf(f, (door.v0 + door.v1) / 2), Math.abs(door.v1 - door.v0), 0, door.y1, PAINT.steelDoor, 'metal')]
  for (let k = 0; k + 1 < edges.length; k++) {
    if (k === 2) continue
    ops.push(opG(f, (edges[k]! + edges[k + 1]!) / 2, 2.0, 9.8, 12.2, PAINT.glassBlock, 'glass'))
  }
  wallFace(s, f, ops, bands)
  edges.forEach((e, k) => pier(s.paper, PAINT.mitBrick, f, sOf(f, e), k === 0 || k === edges.length - 1 ? 0.7 : 0.6, 0.22, -0.05, p.eaves - 0.08))
  course(s.paper, PAINT.cream, f, 0.05, f.len - 0.05, 5.6, 0.18, 0.1)
  course(s.paper, PAINT.cream, f, 0.05, f.len - 0.05, 9.4, 0.18, 0.1)
}

/** the Pabellón Sopladores: nine bays a side between charcoal steel pilasters (arched windows below, square ones above,
 *  a door each side), the grey louvre band under the eaves; its gables with brick pilaster strips, the south one's two
 *  arched doors (their leaves are sop-door-1/2) and arched window, the north one's door; a row of windows over them */
function sopladores(s: Sheets, p: Hall, f: Face) {
  const sp = ext(p.id)
  const bands = BRICK_BANDS(PAINT.brick)
  if (f.side === 'E' || f.side === 'W') {
    const { centres, edges } = bays(sp.v0, sp.v1, 4.5)
    const doorBay = f.side === 'E' ? 6 : 4
    const ops: Opening[] = [{ s0: 0.3, s1: f.len - 0.3, y0: 11.4, y1: 14.2, paint: PAINT.louvre, sheet: 'metal' }]
    centres.forEach((c, k) => {
      const sc = sOf(f, c)
      ops.push(...(k === doorBay ? arch(sc, 1.8, 0, 3.0, PAINT.steelDoor, 'metal') : arch(sc, 1.4, 1.4, 4.0, PAINT.window, 'glass')))
      ops.push(win(sc, 1.6, 6.6, 9.6))
    })
    wallFace(s, f, ops, bands)
    edges.forEach((e, k) => {
      const end = k === 0 || k === edges.length - 1
      const g = k === 0 ? e + 0.25 : end ? e - 0.25 : e
      pier(s.metal, PAINT.pier, f, sOf(f, g), end ? 0.5 : 0.45, 0.2, -0.05, p.eaves - 0.08)
    })
    return
  }
  // the gables (s along u): brick pilaster strips up to the rake, doors, windows
  const h = p.width / 2
  const mid = (sp.u0 + sp.u1) / 2
  const rake = (u: number) => p.eaves + (p.ridge - p.eaves) * (1 - Math.abs(u - mid) / h)
  const ops: Opening[] = []
  if (f.side === 'S') {
    for (const id of ['sop-door-1', 'sop-door-2']) {
      const d = ext(id)
      const w = d.u1 - d.u0
      ops.push(...arch(sOf(f, (d.u0 + d.u1) / 2), w, 0, d.y1 - w / 2, PAINT.steelDoor, 'metal'))
    }
    ops.push(...arch(sOf(f, 71.3), 1.4, 1.4, 4.0, PAINT.window, 'glass'))
  } else {
    ops.push(...arch(sOf(f, 67.8), 2.4, 0, 3.4, PAINT.steelDoor, 'metal'))
    for (const u of [63.2, 72.4]) ops.push(...arch(sOf(f, u), 1.4, 1.4, 4.0, PAINT.window, 'glass'))
  }
  for (const u of [62.0, 66.9, 72.4]) ops.push(opG(f, u, 1.5, 8.6, 11.0, PAINT.window, 'glass'))
  wallFace(s, f, ops, bands)
  for (const u of [sp.u0 + 0.25, 64.2, 69.4, sp.u1 - 0.25]) pier(s.paper, PAINT.brick, f, sOf(f, u), 0.5, 0.12, -0.05, Math.min(rake(u + 0.25), rake(u - 0.25)) - 0.12)
}

/** a sheet's ridge-wise yaw: the tile frame whose x runs along its level edge (the corrugation's rows run along it) */
function levelYaw(cs: V3[]) {
  let best = Infinity
  let d: V3 = [1, 0, 0]
  for (let k = 0; k < 4; k++) {
    const e = sub(cs[(k + 1) % 4]!, cs[k]!)
    const l = Math.hypot(e[0], e[2])
    if (l < 0.5) continue
    const slope = Math.abs(e[1]) / l
    if (slope < best) (best = slope), (d = e)
  }
  return Math.atan2(-d[2], d[0])
}

/** the roof: two corrugated sheets (closed slabs `thick`, front faces only), their undersides on the hall's roof line,
 *  the eaves `over` past the long walls, the verges past the ends (negative: stopping short, inside a parapet) */
function roof(s: Sheets, p: Hall, paint: Paint, over: number, verge: [number, number], thick = 0.1) {
  const w = p.width / 2
  const L = p.length / 2
  const drop = ((p.ridge - p.eaves) / w) * over
  const [z0, z1] = [-L - verge[0], L + verge[1]]
  for (const k of [1, -1]) {
    const bot = [hallW(p, k * (w + over), p.eaves - drop, z0), hallW(p, k * (w + over), p.eaves - drop, z1), hallW(p, 0, p.ridge, z1), hallW(p, 0, p.ridge, z0)]
    const top = bot.map((q) => add(q, UP, thick))
    const yaw = levelYaw(top)
    const mid = mul(top.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 0.25)
    s.roof.use(paint, yaw, 1).face(top, UP)
    s.roof.use(PAINT.roofUnder, yaw, 1)
    for (let i = 0; i < 4; i++) {
      const e = mul(add(top[i]!, top[(i + 1) % 4]!), 0.5)
      s.roof.face([top[i]!, top[(i + 1) % 4]!, bot[(i + 1) % 4]!, bot[i]!], [e[0] - mid[0], 0, e[2] - mid[2]])
    }
    s.roof.face(bot, mul(UP, -1))
  }
}

function hall(s: Sheets, p: Hall) {
  for (const f of hallFaces(p)) {
    if (faceHidden(f, p)) continue
    if (p.id === 'gen-hall') generadores(s, p, f)
    else if (p.id === 'mit-hall') mitsubishi(s, p, f)
    else sopladores(s, p, f)
  }
  if (p.id === 'gen-hall') roof(s, p, PAINT.roofRed, 0.35, [0.3, 0])
  else if (p.id === 'mit-hall') roof(s, p, PAINT.roofTan, 0.3, [-0.15, -0.15])
  else roof(s, p, PAINT.roofRed, 0.45, [0.35, 0.35])
}

// ── boxes ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/** the convex outline of an arched leaf (a rect, a half disc over it), in a face's (s, y) */
function archOutline(c: number, w: number, y0: number, y1: number): V2[] {
  const R = w / 2
  const spring = y1 - R
  const out: V2[] = [[c - R, y0], [c + R, y0]]
  for (let k = 0; k <= 4 * ARC; k++) {
    const t = (k * Math.PI) / (4 * ARC)
    out.push([c + R * Math.cos(t), spring + R * Math.sin(t)])
  }
  return out
}
/** an arched leaf: its face on the box's front, its edge back to the wall `depth` behind it */
function archedLeaf(sheet: Sheet, paint: Paint, f: Face, depth: number) {
  const yMax = Math.max(...f.poly.map((q) => q[1]))
  const pts = archOutline(f.len / 2, f.len, 0, yMax)
  sheet.use(paint, f.yaw).face(pts.map(([a, y]) => FP(f, a, y)), f.n)
  for (let i = 0; i < pts.length; i++) {
    const [a, b] = [pts[i]!, pts[(i + 1) % pts.length]!]
    if (a[1] < 1e-6 && b[1] < 1e-6) continue
    const q = [FP(f, ...a), FP(f, ...b), FP(f, ...b, -depth), FP(f, ...a, -depth)]
    const m = lerp(FP(f, ...a), FP(f, ...b), 0.5)
    const c = FP(f, f.len / 2, yMax / 2)
    sheet.face(q, sub(m, c))
  }
}

/** the face of a box whose out direction is `side` */
const faceTo = (p: Box, side: Side) => boxFaces(p).find((f) => f.side === side)!

/** the back-of-house's road side: north of the service road its south faces, south of it (532336764) its north */
function roadSide(p: Box): Face {
  const [, v] = uvOf([p.at[0], p.at[2]])
  const want = v < -15 ? V3G : mul(V3G, -1)
  return boxFaces(p).reduce((a, b) => (dot(b.n, want) > dot(a.n, want) ? b : a))
}

/** a back-of-house block: beige stucco over a grey plinth under a pale coping; on its road side shutters and windows
 *  in turn, round the rest high windows; the pale membrane roof (and 532336762's solar array) */
function backBlock(s: Sheets, p: Box) {
  const h = p.size[1]
  const bands: Bands = [[0.5, PAINT.plinthB], [h - 0.4, PAINT.stucco], [99, PAINT.coping]]
  const road = roadSide(p)
  for (const f of boxFaces(p)) {
    if (faceHidden(f, p)) continue
    const ops: Opening[] = []
    if (dot(f.n, road.n) > 0.99) {
      const n = Math.max(1, Math.round(f.len / 5.5))
      const w = f.len / n
      for (let k = 0; k < n; k++) {
        const c = (k + 0.5) * w
        if (k % 2 === 0 && w > 4.2) ops.push(opS(c, 3.4, 0, Math.min(4.2, h - 1.4), PAINT.shutter, 'metal'))
        else ops.push(opS(c, 1.4, 2.0, 3.2, PAINT.serviceWin, 'glass'))
      }
    } else if (f.len > 5) {
      const n = Math.floor(f.len / 6.5)
      for (let k = 0; k < n; k++) ops.push(opS(((k + 0.5) * f.len) / n, 1.2, h - 2.6, h - 1.5, PAINT.serviceWin, 'glass'))
    }
    wallFace(s, f, ops, bands)
  }
  boxTop(s.paper, p, PAINT.roofB)
  if (p.id === 'b762') {
    // the solar array: one low slab of panels on the roof, 1.2 m in from its edges
    const inset: Box = { ...p, at: [p.at[0], p.at[1] + h, p.at[2]], size: [p.size[0] - 2.4, 0.2, p.size[2] - 2.4] }
    for (const f of boxFaces(inset)) s.metal.use(PAINT.post, f.yaw).face(f.poly.map(([a, y]) => FP(f, a, y)), f.n)
    boxTop(s.metal, inset, PAINT.solar)
  }
}

/** an aisle of the Generadores: brick bays of windows under a darker cap course, a door at its ends, the flat roof */
function aisle(s: Sheets, p: Box) {
  const h = p.size[1]
  const e = ext(p.id)
  const bands: Bands = [[0.6, PAINT.plinth], [h - 0.45, PAINT.genBrick], [99, PAINT.cap]]
  for (const f of boxFaces(p)) {
    if (faceHidden(f, p)) continue
    if (f.side === 'N' || f.side === 'S') {
      const { centres, edges } = bays(e.u0, e.u1, 4.6)
      wallFace(s, f, centres.map((c) => opG(f, c, 1.5, 1.5, 4.5, PAINT.window, 'glass')), bands)
      for (const g of edges.slice(1, -1)) pier(s.paper, PAINT.genBrick, f, sOf(f, g), 0.45, 0.15, -0.05, h - 0.08)
    } else {
      const c = f.len / 2
      const ops = f.len > 8 ? [opS(c, 1.6, 0, 2.8, PAINT.steelDoor, 'metal'), win(c - 3.2, 1.5, 1.5, 4.5), win(c + 3.2, 1.5, 1.5, 4.5)] : [opS(c, 1.4, 0, 2.6, PAINT.steelDoor, 'metal'), win(c, 1.2, 3.4, 5.0)]
      wallFace(s, f, ops, bands)
    }
  }
  boxTop(s.paper, p, PAINT.roofFlat)
}

function box(s: Sheets, p: Box) {
  const id = p.id
  if (id === 'gen-aisle-n' || id === 'gen-aisle-s') return aisle(s, p)
  if (id.startsWith('gen-plant')) return laid(s.metal, p, PAINT.plant, true)
  if (id === 'gen-core') {
    for (const f of boxFaces(p)) {
      if (faceHidden(f, p)) continue
      const c = f.len / 2
      wallFace(s, f, f.side === 'N' ? [opS(c, 1.2, 0, 2.4, PAINT.steelDoor, 'metal'), opS(c, 1.0, 5.0, 6.6, PAINT.serviceWin, 'glass')] : [], [[99, PAINT.render]])
    }
    return boxTop(s.paper, p, PAINT.render)
  }
  if (id.startsWith('mit-parapet-')) {
    // brick under a cream coping; its underside shows where it stands out of the gable
    const h = p.size[1]
    const faces = boxFaces(p)
    for (const f of faces) if (!faceHidden(f, p)) wallFace(s, f, [], [[h - 0.32, PAINT.mitBrick], [99, PAINT.cream]])
    boxTop(s.paper, p, PAINT.cream, PAINT.mitBrick)
    // the cream blocks standing on each step's ends (m01), sunk 10 cm into it, 6 cm proud of its faces and its end
    const f = faces.reduce((a, b) => (b.len > a.len ? b : a))
    const t = p.size[0] < p.size[2] ? p.size[0] : p.size[2]
    const mid = (q: V3) => add(q, f.n, -t / 2)
    s.paper.use(PAINT.cream, f.yaw)
    for (const e of [0.24, f.len - 0.24]) s.paper.bar(mid(FP(f, e, h - 0.1)), mid(FP(f, e, h + 0.45)), 0.6, t + 0.12, f.t)
    return
  }
  if (id === 'mit-door-s') return archedLeaf(s.paper, PAINT.door, faceTo(p, 'S'), 0.06)
  if (id === 'sop-door-1' || id === 'sop-door-2') return archedLeaf(s.metal, PAINT.steelDoor, faceTo(p, 'S'), 0.06)
  if (id === 'mit-door-e') {
    // the sliding leaf, and its track over the opening, from its post to past its open position
    laid(s.metal, p, PAINT.steelDoor, true)
    const f = faceTo(p, 'E')
    const wall = { ...f, o: add(f.o, f.n, -p.size[0] / 2) }
    return course(s.metal, PAINT.steelDoor, wall, -1.6, f.len + 1.6, p.size[1] + 0.16, 0.16, 0.22)
  }
  backBlock(s, p)
}

// ── the machinery ─────────────────────────────────────────────────────────────────────────────────────────────────

/** a part's pieces laid on a sheet in one paper (without their downward faces, `skipDown`: a slab's underside on the
 *  ground, a unit's on the roof) */
function laid(sheet: Sheet, p: Part, paint: Paint, skipDown = false) {
  for (const piece of piecesOf(p)) {
    sheet.role(piece.role).use(paint, FRAME)
    lay(sheet, piece.geometry, skipDown)
  }
  sheet.role(p.role)
}
function lay(sheet: Sheet, g: THREE.BufferGeometry, skipDown = false, pick?: (c: V3, n: V3) => [Sheet, Paint] | null) {
  const n = g.index ? g.toNonIndexed() : g
  const pos = n.attributes.position as THREE.BufferAttribute
  for (let i = 0; i + 2 < pos.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => [pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k)] as V3) as [V3, V3, V3]
    const nn = cross(sub(b, a), sub(c, a))
    const l = len(nn)
    if (l < 1e-9) continue
    if (skipDown && nn[1] / l < -0.9) continue
    const routed = pick?.(mul(add(add(a, b), c), 1 / 3), mul(nn, 1 / l))
    ;(routed ? routed[0].use(routed[1], FRAME) : sheet).tri(a, b, c)
  }
  if (n !== g) n.dispose()
  g.dispose()
}

/** a rust bracket from a wall (at w, the wall's point at the arm's height) out along `out` to under a duct of radius r
 *  whose axis is at height y, `reach` out: the arm (its top 5 cm into the duct), a strut from the wall under it */
function bracket(sheet: Sheet, w: V3, out: V3, reach: number, y: number, r: number) {
  const arm = y - r + 0.05 - 0.08
  const at = (d: number, yy: number): V3 => [w[0] + out[0] * d, yy, w[2] + out[2] * d]
  sheet.use(PAINT.bracket, FRAME)
  sheet.bar(at(0, arm), at(reach + 0.25, arm), 0.16, 0.16)
  sheet.bar(at(0, arm - 1.1), at(reach - 0.15, arm - 0.06), 0.13, 0.13)
}

/** the ducts on their brackets: to the east wall's steel pilasters, to the south gable's pilaster strips */
function pipe(s: Sheets, p: Pipe) {
  laid(s.paper, p, PAINT.duct)
  const sp = ext('sop-hall')
  const { edges } = bays(sp.v0, sp.v1, 4.5)
  const pierV = [edges[0]! + 0.25, ...edges.slice(1, -1), edges[edges.length - 1]! - 0.25]
  const [y, du] = [p.points[1]![1], uvOf([p.points[1]![0], p.points[1]![2]])[0]]
  const wallE = (v: number) => at3(sp.u1 + 0.17, 0, v)
  const reachE = du - (sp.u1 + 0.17)
  if (p.id === 'sop-duct-upper') {
    const vs = p.points.map(([x, , z]) => uvOf([x, z])[1])
    const [vA, vB] = [Math.min(vs[1]!, vs[2]!), Math.max(vs[1]!, vs[2]!)]
    for (const v of pierV) if (v > vA + 0.5 && v < vB - 0.5) bracket(s.paper, wallE(v), U3, reachE, y, p.r)
    const vg = uvOf([p.points[2]![0], p.points[2]![2]])[1]
    for (const u of [sp.u0 + 0.25, 64.2, 69.4]) bracket(s.paper, at3(u, 0, sp.v1 + 0.09), V3G, vg - (sp.v1 + 0.09), y, p.r)
  } else {
    const vs = p.points.map(([x, , z]) => uvOf([x, z])[1])
    const [vA, vB] = [Math.min(vs[1]!, vs[2]!), Math.max(vs[1]!, vs[2]!)]
    for (const v of pierV) if (v > vA + 0.5 && v < vB - 0.5) bracket(s.paper, wallE(v), U3, reachE, y, p.r)
  }
}

/** a deck: the ground's layers, the landing, the pedestal, the platform with its rails and struts */
function deck(s: Sheets, p: Deck) {
  const id = p.id
  if (id === 'yard-n' || id === 'yard-s') return laid(s.yard, p, PAINT.asphalt, true)
  if (id === 'explanada') {
    laid(s.plaza, p, PAINT.paving, true)
    return slates(s, p.y)
  }
  if (id.startsWith('lawn-')) {
    for (const piece of piecesOf(p)) {
      s.lawn.role(piece.role)
      s.paper.role(piece.role)
      lay(s.lawn, piece.geometry, true, (_, n) => (n[1] > 0.5 ? [s.lawn, PAINT.lawn] : [s.paper, PAINT.kerb]))
    }
    s.paper.role(p.role)
    return
  }
  if (id === 'sop-platform') {
    const [slab, rails] = piecesOf(p)
    s.paper.use(PAINT.deck, FRAME)
    lay(s.paper, slab!.geometry)
    if (rails) {
      s.paper.role('accent').use(PAINT.rail, FRAME)
      lay(s.paper, rails.geometry)
      s.paper.role(p.role)
    }
    // its struts, from the wall up to under its outer edge
    const sp = ext('sop-hall')
    s.paper.use(PAINT.bracket, FRAME)
    for (const v of [34.2, 37.0, 39.8]) s.paper.bar(at3(sp.u1 - 0.03, p.y - 1.6, v), at3(sp.u1 + 2.0, p.y - p.thick - 0.05, v), 0.13, 0.13)
    return
  }
  laid(s.paper, p, PAINT.concrete, true)
}

/** the Explanada's slate squares south of the Generadores and the Mitsubishi (m01), 4 cm over the paving, on their own
 *  layer */
const SLATE_U: [number, number][] = [[-55.5, -49.5], [-47.5, -41.5], [-39.5, -33.5], [-31.5, -25.5], [-23.5, -17.5]]
const SLATE_V: [number, number][] = [[31.5, 37.5], [39.5, 45.5]]
function slates(s: Sheets, y: number) {
  s.inlay.use(PAINT.slate, FRAME)
  for (const [u0, u1] of SLATE_U) for (const [v0, v1] of SLATE_V) s.inlay.face([at3(u0, y + 0.04, v0), at3(u1, y + 0.04, v0), at3(u1, y + 0.04, v1), at3(u0, y + 0.04, v1)], UP)
}

/** the Mitsubishi's steps, solid (m02): a block a step, each from the ground up to its tread, the last against the
 *  landing */
function steps(s: Sheets, p: Stair) {
  const n = Math.max(2, Math.ceil((p.to[1] - p.from[1]) / 0.3))
  const run: V3 = [p.to[0] - p.from[0], 0, p.to[2] - p.from[2]]
  const side = norm(cross(run, UP))
  s.paper.use(PAINT.concrete, FRAME)
  for (let k = 0; k < n; k++) {
    const c = add(p.from, run, (k + 0.5) / n)
    const top = p.from[1] + ((k + 1) * (p.to[1] - p.from[1])) / n
    s.paper.bar([c[0], 0, c[2]], [c[0], top, c[2]], p.width, len(run) / n, side)
  }
}

/** the oculus: its cream ring, its round pane (glass) */
function vessel(s: Sheets, p: Vessel) {
  if (p.id === 'sop-cyclone') return laid(s.paper, p, PAINT.shell)
  const ax: V3 = p.axis ? norm(p.axis) : UP
  for (const piece of piecesOf(p)) {
    lay(s.paper, piece.geometry, false, (c) => {
      const d = sub(c, p.at)
      const r = len(sub(d, mul(ax, dot(d, ax))))
      return r < 0.62 ? [s.glass.role('glass'), PAINT.window] : [s.paper, PAINT.cream]
    })
  }
}

/** the green fence: its bars on the grid, black posts every 2.5 m and at its ends */
function fence(s: Sheets, p: Wall) {
  laid(s.metal, p, PAINT.fence, true)
  const a: V3 = [p.from[0], 0, p.from[1]]
  const b: V3 = [p.to[0], 0, p.to[1]]
  const n = Math.max(1, Math.round(len(sub(b, a)) / 2.5))
  const along = norm(sub(b, a))
  s.metal.use(PAINT.fencePost, FRAME)
  for (let k = 0; k <= n; k++) {
    const q = lerp(a, b, k / n)
    s.metal.bar(add(q, UP, -0.05), add(q, UP, p.height + 0.15), 0.24, 0.24, along)
  }
}

/** the loading canopy: translucent stripes across it, white and pale green, a slab on dark posts */
function canopy(s: Sheets, p: Canopy) {
  const [c0, c1, c2, c3] = p.corners
  const n = Math.max(2, Math.round(len(sub(c1, c0)) / 1.4))
  const down: V3 = [0, -p.thick, 0]
  for (let k = 0; k < n; k++) {
    const [a, b] = [lerp(c0, c1, k / n), lerp(c0, c1, (k + 1) / n)]
    const [d, c] = [lerp(c3, c2, k / n), lerp(c3, c2, (k + 1) / n)]
    const paint = k % 2 ? PAINT.stripeB : PAINT.stripeA
    s.metal.use(paint, FRAME).face([a, b, c, d], UP)
    s.metal.face([a, b, c, d].map((q) => add(q, down)), mul(UP, -1))
  }
  const cs = [c0, c1, c2, c3]
  const mid = mul(cs.reduce((t, q) => add(t, q), [0, 0, 0] as V3), 0.25)
  s.metal.use(PAINT.stripeA, FRAME)
  for (let k = 0; k < 4; k++) {
    const [a, b] = [cs[k]!, cs[(k + 1) % 4]!]
    const e = mul(add(a, b), 0.5)
    s.metal.face([a, b, add(b, down), add(a, down)], [e[0] - mid[0], 0, e[2] - mid[2]])
  }
  s.metal.use(PAINT.post, FRAME)
  for (const c of cs) s.metal.bar([c[0], -0.05, c[2]], add(c, down), 0.25, 0.25)
}

// ── the map ───────────────────────────────────────────────────────────────────────────────────────────────────────

function style(s: Sheets, p: Part) {
  switch (p.kind) {
    case 'hall':
      return hall(s, p)
    case 'box':
      return box(s, p)
    case 'deck':
      return deck(s, p)
    case 'pipe':
      return pipe(s, p)
    case 'vessel':
      return vessel(s, p)
    case 'wall':
      return fence(s, p)
    case 'canopy':
      return canopy(s, p)
    case 'stair':
      return steps(s, p)
    default:
      return laid(s.paper, p, PAINT.concrete)
  }
}

/** lay one part (PARTS[index]) onto the sheets, every face tagged with the part's index and its role */
export function stylePart(s: Sheets, p: Part, index: number, role: Role = p.role) {
  for (const sh of [s.paper, s.metal, s.roof, s.glass, s.yard, s.plaza, s.inlay, s.lawn]) sh.tag(index, role)
  style(s, p)
}
