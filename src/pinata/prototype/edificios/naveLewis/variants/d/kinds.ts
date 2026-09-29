// PROTOTYPE — Nave Lewis, variant D (cartón pintado): the per-kind styling. STYLE maps every blueprint kind to how it's
// cut from card and painted (./card.ts, ./paint.ts); paints are chosen by the part's role and id. The reusable half for
// the building skill: any landmark's PARTS (the kit's kinds and roles) run through STYLE get this painted-card look.
//   - halls: walls cut into courses, so where a glass box stands against a wall the wall behind it is painted as the dark
//     hall inside (see-through glass then reads as dark glass), a dark plinth elsewhere, pale grey panels above; the
//     nave's inner gables (seen only through the glazed risers of its stepped roof) dark; brick on the annex
//   - roof sheets: card slabs painted with the corrugation; ridge caps and fascia white card
//   - glass boxes: glazed card 6 cm short of what they stand on and what roofs them, no face against a wall, a bronze
//     cap, and corten columns up their corners and bays; the entrances' crowns: a bronze mesh band cut with holes,
//     braced in W zig-zags of dark bronze card strips folded back to it
//   - the Domo: the kit's faceted geodesic lathe in silver foil (each facet mirrors a painted sky); its tubes foil lathes
//     with a band of windows
//   - the globe: flat corten straps and cut continents curving between them; bins, bollards, pots and topiary, bushes
//   - floors: paving flags, red pavers, lawns, water, the tiled panel; hedges with rounded tops; white stone pillars
// Every face is tagged with its part's index and its role (a piece of another role takes that role: the caps and
// columns of a glass box 'steel', its panes 'glass').
import * as THREE from 'three'
import { tagPart } from '../../../fx/tag'
import { boxOBB, distanceTo, hallSection, hallW, type OBB, vesselAxes } from '../../../kit/geometry'
import { piecesOf } from '../../../kit/massing'
import { type Kind, type Part, ROLES, type Role, SIGN_DEPTH, type V3, memberAxes } from '../../../kit/parts'
import { signFace } from '../../../kit/sign'
import { PARTS, SEGS, UE, UW } from '../../blueprint'
import { N, UV } from '../../info'
import { Card, type Mapper, type Paint, faceMap } from './card'
import { hashOf, noise3 } from './noise'
import { HEX, PAT } from './paint'

export interface Cards {
  /** the nave, its roofs, entrances and annexes (P1–P4) */
  bldg: Card
  /** the Domo and its tubes (P5) */
  domo: Card
  /** the water, the plazas, the lawns and the street furniture (P6–P8) */
  ground: Card
  /** every pane of glass: its own see-through mesh */
  glass: Card
  /** meshes with their own material (the sign's printed face) */
  extra: { geometry: THREE.BufferGeometry; material: THREE.Material }[]
}

type Styler<K extends Kind> = (p: Extract<Part, { kind: K }>, card: Card, c: Cards) => void

const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const byId = (id: string) => PARTS.find((q) => q.id === id)

const paint = (p: Part, color: string, pat: number, salt = ''): Paint => ({ color, pat, rnd: hashOf(p.id + salt) })

// ── the covers: the glass standing against the halls' walls ──────────────────────────────────────────────────────

/** every glass box, and the glass pavilion, as oriented boxes */
const COVERS: OBB[] = PARTS.flatMap((p): OBB[] => {
  if (p.role !== 'glass') return []
  if (p.kind === 'box') return [boxOBB(p)]
  if (p.kind === 'hall') {
    const c = Math.cos(p.yaw)
    const s = Math.sin(p.yaw)
    return [{ c: [p.at[0], (p.base ?? 0) + p.ridge / 2, p.at[1]], ax: [[c, 0, -s], [0, 1, 0], [s, 0, c]], h: [p.width / 2, p.ridge / 2, p.length / 2] }]
  }
  return []
})

/** the stretches of a wall (origin o, lateral axis S, outward `out`) that glass stands against: [s0, s1, y0, y1] */
function coversOf(o: V3, S: V3, out: V3): [number, number, number, number][] {
  const res: [number, number, number, number][] = []
  for (const b of COVERS) {
    const rel = sub(b.c, o)
    const dn = dot(rel, out)
    const hn = Math.abs(dot(b.ax[0], out)) * b.h[0] + Math.abs(dot(b.ax[2], out)) * b.h[2]
    if (Math.abs(dn - hn) > 0.12 || dn + hn < 0.05) continue
    const ds = dot(rel, S)
    const hs = Math.abs(dot(b.ax[0], S)) * b.h[0] + Math.abs(dot(b.ax[2], S)) * b.h[2]
    res.push([ds - hs, ds + hs, b.c[1] - b.h[1], b.c[1] + b.h[1]])
  }
  return res
}

type P2 = [number, number]
/** a convex polygon clipped to one side of a line along an axis (0: s, 1: y) */
function clip(poly: P2[], axis: 0 | 1, v: number, above: boolean): P2[] {
  const out: P2[] = []
  const inside = (p: P2) => (above ? p[axis] >= v - 1e-9 : p[axis] <= v + 1e-9)
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!
    const b = poly[(i + 1) % poly.length]!
    const ia = inside(a)
    if (ia) out.push(a)
    if (ia !== inside(b)) {
      const t = (v - a[axis]) / (b[axis] - a[axis])
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
    }
  }
  return out
}

/** how a wall is painted: its plinth, its face, the hall inside where glass stands before it */
interface WallLook {
  plinth: Paint
  main: Paint
  inside: Paint
}

/**
 * A wall (a convex polygon in its own plane: s along it, y up), cut into courses: where glass stands against it, the
 * dark hall inside behind the glass; elsewhere a plinth under 0.8 m and the face above.
 */
function wallPoly(card: Card, poly: P2[], world: (s: number, y: number) => V3, S: V3, out: V3, look: WallLook, allInside = false) {
  if (allInside) {
    card.face(poly.map(([s, y]) => world(s, y)), look.inside, out)
    return
  }
  const covers = coversOf(world(0, 0), S, out)
  const s0 = Math.min(...poly.map((q) => q[0]))
  const s1 = Math.max(...poly.map((q) => q[0]))
  const cuts = [...new Set([s0, s1, ...covers.flatMap((c) => [c[0], c[1]]).filter((s) => s > s0 && s < s1)])].sort((a, b) => a - b)
  for (let i = 0; i + 1 < cuts.length; i++) {
    const [sa, sb] = [cuts[i]!, cuts[i + 1]!]
    if (sb - sa < 1e-3) continue
    const mid = (sa + sb) / 2
    const cover = covers.find((c) => c[0] <= mid && mid <= c[1])
    const piece = clip(clip(poly, 0, sa, true), 0, sb, false)
    const bands: [number, number, Paint][] = cover
      ? [[-1e9, Math.min(0.8, cover[2]), look.plinth], [0.8, cover[2], look.main], [cover[2], cover[3], look.inside], [cover[3], 1e9, look.main]]
      : [[-1e9, 0.8, look.plinth], [0.8, 1e9, look.main]]
    for (const [ya, yb, pt] of bands) {
      if (yb - ya < 1e-3) continue
      const q = clip(clip(piece, 1, ya, true), 1, yb, false)
      if (q.length >= 3) card.face(q.map(([s, y]) => world(s, y)), pt, out)
    }
  }
}

// ── halls ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/** a hall: its walls (each edge of its section run along its length, and its section at both ends), its roof */
function hall(p: Extract<Part, { kind: 'hall' }>, card: Card, c: Cards) {
  const glass = p.role === 'glass'
  const target = glass ? c.glass : card
  const rust = p.role === 'rust'
  const look: WallLook = glass
    ? { plinth: paint(p, HEX.glass, PAT.glass), main: paint(p, HEX.glass, PAT.glass), inside: paint(p, HEX.glass, PAT.glass) }
    : rust
      ? { plinth: paint(p, HEX.brick, PAT.brick), main: paint(p, HEX.brick, PAT.brick), inside: paint(p, HEX.brick, PAT.brick) }
      : { plinth: paint(p, HEX.plinth, PAT.concrete, 'p'), main: paint(p, HEX.pale, PAT.wall), inside: paint(p, HEX.interior, PAT.interior) }
  const roof = glass ? look.main : paint(p, HEX.terracotta, PAT.roof, 'r')
  const sec = hallSection(p)
  const L = p.length / 2
  const W = (x: number, y: number, z: number) => hallW(p, x, y, z)
  const dir = (x: number, y: number, z: number): V3 => sub(W(x, y, z), W(0, 0, 0))
  const cx = sec.reduce((a, q) => a + q[0], 0) / sec.length
  const cy = sec.reduce((a, q) => a + q[1], 0) / sec.length
  for (let i = 0; i < sec.length; i++) {
    const a = sec[i]!
    const b = sec[(i + 1) % sec.length]!
    if (Math.abs(a[1]) < 1e-6 && Math.abs(b[1]) < 1e-6) continue
    if (Math.abs(a[0] - b[0]) < 1e-3) {
      // a long wall
      const k = a[0] > cx ? 1 : -1
      const [y0, y1] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])]
      wallPoly(target, [[-L, y0], [L, y0], [L, y1], [-L, y1]], (s, y) => W(a[0], y, s), dir(0, 0, 1), dir(k, 0, 0), look)
    } else {
      // a roof slope (under its sheets)
      const nrm: V3 = [b[1] - a[1], -(b[0] - a[0]), 0]
      const mid = [(a[0] + b[0]) / 2 - cx, (a[1] + b[1]) / 2 - cy]
      const o = nrm[0] * mid[0]! + nrm[1] * mid[1]! < 0 ? -1 : 1
      target.face([W(a[0], a[1], -L), W(b[0], b[1], -L), W(b[0], b[1], L), W(a[0], a[1], L)], roof, dir(o * nrm[0], o * nrm[1], 0))
    }
  }
  // the ends; the nave's inner gables (between its segments) are the dark hall seen through the risers' glass
  const nave = /^nave-\d+$/.test(p.id)
  for (const s of [-1, 1]) {
    const e = W(0, 0, s * L)
    const u = UV(e[0], e[2])[0]
    const inner = nave && Math.abs(u - UW) > 0.2 && Math.abs(u - UE) > 0.2
    wallPoly(target, sec.map(([x, y]) => [x, y] as P2), (x, y) => W(x, y, s * L), dir(1, 0, 0), dir(0, 0, s), look, inner)
  }
}

// ── roofs, caps, fascia, risers, continents ──────────────────────────────────────────────────────────────────────

/** the roof sheets, for their shared edges */
const SHEETS = PARTS.filter((q): q is Extract<Part, { kind: 'canopy' }> => q.kind === 'canopy' && q.role === 'rust')

/** an edge a → b another sheet runs along too (the aisle's sheets against the porch's): no edge face there, so the
 *  seam between two tops shows the roof under them, not a dark edge in dashes */
function shared(self: Part, a: V3, b: V3) {
  const ab = sub(b, a)
  const L = Math.hypot(...ab)
  const d = norm(ab)
  const off = (q: V3) => {
    const r = sub(q, a)
    const t = dot(r, d)
    return { t, e: Math.hypot(...sub(r, [d[0] * t, d[1] * t, d[2] * t])) }
  }
  return SHEETS.some((q) => {
    if (q === self) return false
    return q.corners.some((c, k) => {
      const [p0, p1] = [off(c), off(q.corners[(k + 1) % 4]!)]
      if (p0.e > 0.03 || p1.e > 0.03) return false
      return Math.min(L, Math.max(p0.t, p1.t)) - Math.max(0, Math.min(p0.t, p1.t)) > 0.1
    })
  })
}

/** a card slab on four corners (its top), `thick` down; a card of no thickness is one face; `skip` leaves an edge open */
function slab(card: Card, corners: V3[], thick: number, top: Paint, edge: Paint = top, under: Paint = top, skip?: (a: V3, b: V3) => boolean) {
  const n = norm(cross(sub(corners[1]!, corners[0]!), sub(corners[3]!, corners[0]!)))
  const up: V3 = Math.abs(n[1]) > 0.05 ? (n[1] > 0 ? n : [-n[0], -n[1], -n[2]]) : n
  card.face(corners, top, up)
  if (thick <= 0) return
  const lo = corners.map((q) => add(q, [0, -thick, 0]))
  card.face(lo, under, [-up[0], -up[1], -up[2]])
  const mid = corners.reduce((a, q) => add(a, q, 0.25), [0, 0, 0] as V3)
  for (let k = 0; k < 4; k++) {
    const [a, b] = [corners[k]!, corners[(k + 1) % 4]!]
    if (skip?.(a, b)) continue
    const o = sub(lerp(a, b, 0.5), mid)
    card.face([a, b, lo[(k + 1) % 4]!, lo[k]!], edge, [o[0], 0, o[2]])
  }
}

/** the segments' width, for the risers' facing */
const SEG = (UE - UW) / SEGS

function canopy(p: Extract<Part, { kind: 'canopy' }>, card: Card, c: Cards) {
  if (p.role === 'glass') {
    // a riser: the glazed step between a raised segment and its low neighbour, facing the low one
    const u = UV(p.corners[0][0], p.corners[0][2])[0]
    const edge = UW + Math.round((u - UW) / SEG) * SEG
    const s = Math.sign(u - edge) || 1
    c.glass.face(p.corners, paint(p, HEX.glass, PAT.glass), sub(N(s, 0, 0), N(0, 0, 0)))
    return
  }
  if (p.id.startsWith('globe-continent')) return continent(p, card)
  if (p.role === 'white') {
    const w = paint(p, HEX.fascia, PAT.plain)
    return slab(card, p.corners, p.thick > 0.1 ? p.thick : 0, w, paint(p, HEX.paleShade, PAT.plain))
  }
  slab(card, p.corners, p.thick, paint(p, HEX.terracotta, PAT.roof), paint(p, HEX.roofEdge, PAT.roof, 'e'), paint(p, HEX.terracottaDeep, PAT.roof, 'u'), (a, b) => shared(p, a, b))
}

/** the globe's centre and radius, from its first ring */
function globe(): { C: V3; R: number } {
  const ring = byId('globe-ring-1')
  if (ring?.kind !== 'pipe') return { C: [0, 0, 0], R: 1 }
  const C = ring.points.reduce((a, q) => add(a, q, 1 / ring.points.length), [0, 0, 0] as V3)
  return { C, R: Math.hypot(...sub(ring.points[0]!, C)) }
}

/** a cut continent: the card between two rings, curved on the sphere just inside them, its coasts wavy */
function continent(p: Extract<Part, { kind: 'canopy' }>, card: Card) {
  const { C, R } = globe()
  const [c0, c1, c2, c3] = p.corners
  const at = (s: number, t: number): V3 => {
    const q = lerp(lerp(c0, c1, s), lerp(c3, c2, s), t)
    return add(C, norm(sub(q, C)), R - 0.12)
  }
  const seed = Math.floor(hashOf(p.id) * 97)
  const t0 = (s: number) => 0.04 + 0.22 * noise3(s * 3.1, 0.5, 0, seed)
  const t1 = (s: number) => 0.96 - 0.26 * noise3(s * 2.7, 4.5, 0, seed + 3)
  const pt = paint(p, HEX.steelGrey, PAT.plain)
  const [ns, nt] = [7, 5]
  for (let i = 0; i < ns; i++) {
    const [sa, sb] = [i / ns, (i + 1) / ns]
    for (let j = 0; j < nt; j++) {
      const T = (s: number, k: number) => t0(s) + ((t1(s) - t0(s)) * k) / nt
      const q = [at(sa, T(sa, j)), at(sb, T(sb, j)), at(sb, T(sb, j + 1)), at(sa, T(sa, j + 1))]
      card.face(q, pt, norm(sub(lerp(q[0]!, q[2]!, 0.5), C)))
    }
  }
}

// ── glass boxes and their crowns ─────────────────────────────────────────────────────────────────────────────────

const inHall = (q: V3) => PARTS.some((h) => h.kind === 'hall' && h.role !== 'glass' && distanceTo(h, q) === 0)

/** a box's corners and faces in the world: the face's outward normal and its four corners at y0…y1 */
function boxFrame(p: Extract<Part, { kind: 'box' }>) {
  const c = Math.cos(p.yaw ?? 0)
  const s = Math.sin(p.yaw ?? 0)
  const [sx, , sz] = p.size
  const P = (x: number, y: number, z: number): V3 => [p.at[0] + x * c + z * s, p.at[1] + y, p.at[2] - x * s + z * c]
  const corners: [number, number][] = [[-sx / 2, -sz / 2], [sx / 2, -sz / 2], [sx / 2, sz / 2], [-sx / 2, sz / 2]]
  return { P, corners, dirOf: (x: number, z: number): V3 => [x * c + z * s, 0, -x * s + z * c] }
}

/**
 * A block: its sides (each face's paint by its outward normal), its top, and its foot only when it stands clear of the
 * ground.
 */
function block(card: Card, p: Extract<Part, { kind: 'box' }>, side: Paint, top: Paint = side, under: Paint = side, y0 = 0, y1 = p.size[1]) {
  const { P, corners, dirOf } = boxFrame(p)
  for (let k = 0; k < 4; k++) {
    const [x0, z0] = corners[k]!
    const [x1, z1] = corners[(k + 1) % 4]!
    card.face([P(x0, y0, z0), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z0)], side, dirOf((x0 + x1) / 2, (z0 + z1) / 2))
  }
  card.face(corners.map(([x, z]) => P(x, y1, z)), top, [0, 1, 0])
  if (p.at[1] > 1) card.face(corners.map(([x, z]) => P(x, y0, z)), under, [0, -1, 0])
}

/** the entrance boxes' columns' section */
const COLUMN = 0.36

/**
 * A glass box: its panes 6 cm short of its foot and its head (so nothing it meets lies in its planes), no face against a
 * hall, a bronze cap on it; the entrance boxes also stand on corten columns at their corners and bays.
 */
function glassBox(p: Extract<Part, { kind: 'box' }>, card: Card, c: Cards) {
  const { P, corners, dirOf } = boxFrame(p)
  const [, sy] = p.size
  const [lo, hi] = [0.06, sy - 0.06]
  const pane = paint(p, HEX.glass, PAT.glass)
  const entrance = /^entrance-[swe]$/.test(p.id)
  const col = paint(p, HEX.brace, PAT.corten, 'col')
  for (let k = 0; k < 4; k++) {
    const [x0, z0] = corners[k]!
    const [x1, z1] = corners[(k + 1) % 4]!
    const out = dirOf((x0 + x1) / 2, (z0 + z1) / 2)
    const mid = P((x0 + x1) / 2, sy / 2, (z0 + z1) / 2)
    // (a face whose outside is a hall's inside stands against its wall)
    if (inHall(add(mid, norm(out), 0.15))) continue
    c.glass.role('glass').face([P(x0, lo, z0), P(x1, lo, z1), P(x1, hi, z1), P(x0, hi, z0)], pane, out)
    if (entrance) {
      // corten columns: at both corners and about every 7 m between, standing across the glass's line
      const a = P(x0, 0, z0)
      const b = P(x1, 0, z1)
      const len = Math.hypot(b[0] - a[0], b[2] - a[2])
      const bays = Math.max(1, Math.round(len / 7))
      card.role('steel')
      for (let j = 0; j <= bays; j++) {
        const f = lerp(a, b, j / bays)
        // (up into the roof slab over the box, so it never stops short of it)
        card.bar(f, add(f, [0, sy + 0.2, 0]), COLUMN, COLUMN, col, norm(sub(b, a)), false)
      }
    }
  }
  // the cap: dark bronze card over the panes' head
  card.role('steel')
  card.face(corners.map(([x, z]) => P(x, hi, z)), paint(p, HEX.brace, PAT.plain, 'cap'), [0, 1, 0])
  card.role(p.role)
}

/**
 * An entrance's crown on one face: a band of perforated bronze mesh (its outer and inner faces cut with holes, its top,
 * foot and ends in dark bronze; its top under the roof slab), braced across its outer face in W zig-zags of dark bronze card strips 8 cm proud and
 * folded back to it, with a post at every bay, a tie across each V and a chord along the top and the foot.
 */
function crown(p: Extract<Part, { kind: 'truss' }>, card: Card) {
  const key = p.id.split('-')[1]
  const box = byId(`entrance-${key}`)
  const { a, w, n, len } = memberAxes(p.from, p.to, p.yaw)
  const centre: V3 = box?.kind === 'box' ? box.at : add(p.from, w, -1)
  const out: V3 = dot(sub(p.from, centre), w) >= 0 ? w : [-w[0], -w[1], -w[2]]
  const [hw, hd] = [p.width / 2, p.depth / 2]
  const at = (s: number, y: number, o: number): V3 => add(add(add(p.from, a, s), n, y), out, o)
  const mesh = paint(p, HEX.bronze, PAT.mesh)
  const dark = paint(p, HEX.brace, PAT.plain)
  const q = (s0: number, s1: number, y0: number, y1: number, o: number): V3[] => [at(s0, y0, o), at(s1, y0, o), at(s1, y1, o), at(s0, y1, o)]
  card.face(q(0, len, -hd, hd, hw), mesh, out)
  card.face(q(0, len, -hd, hd, -hw), mesh, [-out[0], -out[1], -out[2]])
  // (no top: the box's roof slab lies on it)
  card.face([at(0, -hd, -hw), at(len, -hd, -hw), at(len, -hd, hw), at(0, -hd, hw)], dark, [-n[0], -n[1], -n[2]])
  for (const [s, k] of [[0, -1], [len, 1]] as const) card.face([at(s, -hd, -hw), at(s, -hd, hw), at(s, hd, hw), at(s, hd, -hw)], dark, add([0, 0, 0], a, k))
  // the bracing on the outer face
  const brace = paint(p, HEX.brace, PAT.plain, 'b')
  const face = (s: number, y: number) => at(s, y, hw)
  const strip = (s0: number, y0: number, s1: number, y1: number, width: number) => card.strip(face(s0, y0), face(s1, y1), width, out, 0.08, brace)
  const bays = Math.max(1, Math.round(len / 3.4))
  const bw = len / bays
  const [yb, yt] = [-hd + 0.12, hd - 0.12]
  strip(0, yt, len, yt, 0.2)
  strip(0, yb, len, yb, 0.2)
  for (let j = 0; j < bays; j++) {
    const [s0, s1] = [j * bw, (j + 1) * bw]
    const sm = (s0 + s1) / 2
    strip(s0 + 0.08, yb, s0 + 0.08, yt, 0.16)
    strip(s0 + 0.1, yt, sm, yb, 0.14)
    strip(sm, yb, s1 - 0.1, yt, 0.14)
    const yTie = yb + (yt - yb) * 0.42
    strip(sm - (sm - s0) * 0.42, yTie, sm + (s1 - sm) * 0.42, yTie, 0.1)
  }
  strip(len - 0.08, yb, len - 0.08, yt, 0.16)
}

/** the chimney's cat ladder: two stiles and a rung every 0.6 m, braced back to the stack every 6 m */
function ladder(p: Extract<Part, { kind: 'truss' }>, card: Card) {
  const stack = byId('chimney')
  const { a, w, len } = memberAxes(p.from, p.to, p.yaw)
  const pt = paint(p, HEX.steel, PAT.plain)
  const side = (k: number, t: number) => add(lerp(p.from, p.to, t), w, (k * p.width) / 2)
  for (const k of [-1, 1]) card.bar(side(k, 0), side(k, 1), 0.07, 0.07, pt, undefined, false)
  const rungs = Math.floor(len / 0.6)
  for (let j = 1; j < rungs; j++) {
    const t = j / rungs
    const [l, r] = [side(-1, t), side(1, t)]
    const toStack = stack ? norm([stack.kind === 'vessel' ? stack.at[0] - l[0] : 0, 0, stack.kind === 'vessel' ? stack.at[2] - l[2] : 0]) : a
    card.face([l, r, add(r, [0, 0.05, 0]), add(l, [0, 0.05, 0])], pt, [-toStack[0], 0, -toStack[2]])
  }
  if (stack?.kind === 'vessel') {
    for (let y = 1; y < len; y += 6) {
      for (const k of [-1, 1]) {
        const q = side(k, y / len)
        const d = norm([stack.at[0] - q[0], 0, stack.at[2] - q[2]])
        card.bar(q, add(q, d, 0.5), 0.06, 0.06, pt, undefined, false)
      }
    }
  }
}

// ── vessels ───────────────────────────────────────────────────────────────────────────────────────────────────────

function vessel(p: Extract<Part, { kind: 'vessel' }>, card: Card) {
  const id = p.id
  const axis = vesselAxes(p)
  const lathe = (pt: Paint, sides: number, o: { bands?: number[]; band?: Paint; wobble?: number; smooth?: boolean } = {}) =>
    card.lathe(p.at, p.profile, sides, pt, { yaw: p.yaw, axis, ...o })
  if (id === 'domo') {
    // the kit's faceted geodesic (every other course turned half a facet), each facet flat: silver foil
    for (const piece of piecesOf(p)) card.soup(piece.geometry, paint(p, HEX.silver, PAT.foil))
    return
  }
  if (id.startsWith('tube-')) return lathe(paint(p, HEX.silver, PAT.tube), 20, { wobble: 0 })
  if (id === 'chimney') return lathe(paint(p, HEX.chimney, PAT.stack), 18, { bands: p.bands, band: paint(p, '#b9ae9b', PAT.concrete, 'band'), wobble: 0.006 })
  if (id.startsWith('bollard')) return lathe(paint(p, HEX.corten, PAT.corten), 4, { wobble: 0, smooth: false })
  if (id.startsWith('bin')) return lathe(paint(p, HEX.corten, PAT.slats), 12)
  if (id.startsWith('pot')) return lathe(paint(p, HEX.pot, PAT.plain), 12)
  if (id.startsWith('topiary')) return lathe(paint(p, HEX.topiary, PAT.leaves), 10, { wobble: 0.05 })
  if (id.startsWith('flagpole')) return lathe(paint(p, HEX.white, PAT.plain), 6, { wobble: 0 })
  if (p.role === 'rust') return lathe(paint(p, HEX.corten, PAT.corten), Math.max(p.sides ?? 16, 16), { wobble: 0.004 })
  lathe(paintByRole(p), p.sides ?? 16)
}

// ── pipes: the globe's straps, the bollards' chains ──────────────────────────────────────────────────────────────

function pipe(p: Extract<Part, { kind: 'pipe' }>, card: Card) {
  if (p.id.startsWith('globe-ring')) {
    // a flat corten strap round the meridian (each ring a little further out, so none lies on another at the poles)
    const n = p.points.length
    const C = p.points.reduce((a, q) => add(a, q, 1 / n), [0, 0, 0] as V3)
    const e1 = norm(sub(p.points[0]!, C))
    const nr = norm(cross(e1, sub(p.points[Math.floor(n / 4)]!, C)))
    const e2 = cross(nr, e1)
    const R = Math.hypot(...sub(p.points[0]!, C)) + 0.06 * (Number(p.id.split('-').pop()) - 1)
    const pt = paint(p, HEX.corten, PAT.corten)
    const m = 36
    const at = (k: number, dr: number, dw: number) => {
      const f = (k / m) * Math.PI * 2
      const d = add([0, 0, 0], add(add([0, 0, 0], e1, Math.cos(f)), e2, Math.sin(f)))
      return add(add(C, d, R + dr), nr, dw)
    }
    const [t, w] = [0.05, 0.17]
    for (let k = 0; k < m; k++) {
      const radial = norm(sub(lerp(at(k, 0, 0), at(k + 1, 0, 0), 0.5), C))
      card.face([at(k, t, -w), at(k + 1, t, -w), at(k + 1, t, w), at(k, t, w)], pt, radial)
      card.face([at(k, -t, -w), at(k + 1, -t, -w), at(k + 1, -t, w), at(k, -t, w)], pt, [-radial[0], -radial[1], -radial[2]])
      card.face([at(k, -t, w), at(k + 1, -t, w), at(k + 1, t, w), at(k, t, w)], pt, nr)
      card.face([at(k, -t, -w), at(k + 1, -t, -w), at(k + 1, t, -w), at(k, t, -w)], pt, [-nr[0], -nr[1], -nr[2]])
    }
    return
  }
  if (p.id.startsWith('chain')) {
    // a chain slung between two bollards: a dark ribbon sagging in three pieces
    const [a, b] = [p.points[0]!, p.points[p.points.length - 1]!]
    const pt = paint(p, HEX.steel, PAT.plain)
    const at = (t: number) => add(lerp(a, b, t), [0, -0.14 * 4 * t * (1 - t), 0])
    const along = norm(sub(b, a))
    const side: V3 = [along[2], 0, -along[0]]
    for (let k = 0; k < 3; k++) {
      const [q0, q1] = [at(k / 3), at((k + 1) / 3)]
      card.face([add(q0, [0, -0.025, 0]), add(q1, [0, -0.025, 0]), add(q1, [0, 0.025, 0]), add(q0, [0, 0.025, 0])], pt, side)
    }
    return
  }
  for (const piece of piecesOf(p)) card.soup(piece.geometry, paintByRole(p))
}

// ── floors ───────────────────────────────────────────────────────────────────────────────────────────────────────

function floorPaint(p: Extract<Part, { kind: 'deck' }>): Paint {
  const id = p.id
  if (id.startsWith('water')) return paint(p, HEX.water, PAT.water)
  if (id.startsWith('lawn')) return paint(p, HEX.grass, PAT.grass)
  if (id.startsWith('paving-red')) return paint(p, HEX.red, PAT.red)
  if (id === 'fountain-tiles') return paint(p, HEX.tile, PAT.tiles)
  if (id === 'fountain-platform') return paint(p, HEX.pavingPale, PAT.paving)
  return paint(p, HEX.paving, PAT.paving)
}

/** a floor: its top (any outline), its edges down to its foot, and its underside only when it stands clear */
function floor(p: Extract<Part, { kind: 'deck' }>, card: Card) {
  const pt = floorPaint(p)
  const shape = new THREE.Shape(p.outline.map(([x, z]) => new THREE.Vector2(x, -z)))
  const top = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, p.y, 0)
  card.soup(top, pt, faceMap, () => new THREE.Vector3(0, 1, 0))
  const y0 = Math.max(0, p.y - p.thick)
  const n = p.outline.length
  let area = 0
  for (let i = 0; i < n; i++) {
    const [x0, z0] = p.outline[i]!
    const [x1, z1] = p.outline[(i + 1) % n]!
    area += x0 * z1 - x1 * z0
  }
  const k = area > 0 ? 1 : -1
  for (let i = 0; i < n; i++) {
    const [x0, z0] = p.outline[i]!
    const [x1, z1] = p.outline[(i + 1) % n]!
    if (Math.hypot(x1 - x0, z1 - z0) < 1e-4) continue
    card.face([[x0, y0, z0], [x1, y0, z1], [x1, p.y, z1], [x0, p.y, z0]], pt, [k * (z1 - z0), 0, -k * (x1 - x0)])
  }
  if (y0 > 0.01) {
    const under = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, y0, 0)
    card.soup(under, pt, faceMap, () => new THREE.Vector3(0, -1, 0))
  }
}

// ── blocks ───────────────────────────────────────────────────────────────────────────────────────────────────────

/** a hedge: its section rounded over the top (never a plain block), run along its longer side */
function hedge(p: Extract<Part, { kind: 'box' }>, card: Card) {
  const { P, dirOf } = boxFrame(p)
  const [sx, sy, sz] = p.size
  const alongX = sx >= sz
  const [len, wid] = alongX ? [sx, sz] : [sz, sx]
  const h = wid / 2
  const sec: P2[] = [[-h, 0], [h, 0], [h, sy * 0.62], [h * 0.72, sy * 0.9], [0, sy], [-h * 0.72, sy * 0.9], [-h, sy * 0.62]]
  const W = (x: number, y: number, z: number) => (alongX ? P(z, y, x) : P(x, y, z))
  const D = (x: number, y: number, z: number): V3 => (alongX ? add(dirOf(z, x), [0, y, 0]) : add(dirOf(x, z), [0, y, 0]))
  const pt = paint(p, HEX.hedge, PAT.leaves)
  const L = len / 2
  for (let i = 1; i < sec.length; i++) {
    const [a, b] = [sec[i]!, sec[(i + 1) % sec.length]!]
    const nx = b[1] - a[1]
    const ny = -(b[0] - a[0])
    const o = nx * ((a[0] + b[0]) / 2) + ny * ((a[1] + b[1]) / 2 - sy / 2) < 0 ? -1 : 1
    card.face([W(a[0], a[1], -L), W(b[0], b[1], -L), W(b[0], b[1], L), W(a[0], a[1], L)], pt, D(o * nx, o * ny, 0))
  }
  for (const s of [-1, 1]) card.face(sec.map(([x, y]) => W(x, y, s * L)), pt, D(0, 0, s))
}

function box(p: Extract<Part, { kind: 'box' }>, card: Card, c: Cards) {
  const id = p.id
  if (p.role === 'glass') return glassBox(p, card, c)
  if (id.startsWith('hedge')) return hedge(p, card)
  if (id.startsWith('pillar')) return block(card, p, paint(p, HEX.stone, PAT.stone))
  if (id.startsWith('bench')) return block(card, p, paint(p, HEX.granite, PAT.stone))
  if (id.startsWith('annex-door')) return block(card, p, paint(p, HEX.ochre, PAT.door))
  if (p.role === 'rust' && id.endsWith('-roof')) {
    return block(card, p, paint(p, HEX.roofEdge, PAT.plain, 'e'), paint(p, HEX.terracotta, PAT.roof), paint(p, HEX.brace, PAT.plain, 'u'))
  }
  block(card, p, paintByRole(p))
}

// ── the sign and the banners ─────────────────────────────────────────────────────────────────────────────────────

function sign(p: Extract<Part, { kind: 'sign' }>, card: Card, c: Cards) {
  const [w, h] = p.size
  const fwd: V3 = [Math.sin(p.yaw), 0, Math.cos(p.yaw)]
  const side: V3 = [Math.cos(p.yaw), 0, -Math.sin(p.yaw)]
  // the card board, its back flush on the glass, the printed face 4 cm proud of it with a polygon offset
  const mid = add(p.at, fwd, SIGN_DEPTH / 2)
  card.bar(add(mid, side, -(w / 2 + 0.2)), add(mid, side, w / 2 + 0.2), SIGN_DEPTH, h + 0.4, paint(p, HEX.brace, PAT.plain), fwd)
  c.extra.push(signFace({ text: p.text, size: [w, h], at: p.at, yaw: p.yaw, out: SIGN_DEPTH + 0.04, board: '#2c2521', ink: '#f4ead8', line: '#c7703f', logo: false, scale: 0.72 }))
}

function flags(p: Extract<Part, { kind: 'flags' }>, card: Card) {
  const along = norm(sub(p.to, p.from))
  // the wall is behind: the side of the rod a glass box stands on
  const perp: V3 = [along[2], 0, -along[0]]
  const midRod = lerp(p.from, p.to, 0.5)
  const behind = COVERS.some((b) => {
    const q = sub(add(midRod, perp, 0.3), b.c)
    return b.ax.every((ax, i) => Math.abs(dot(q, ax)) <= b.h[i]!)
  })
  const out: V3 = behind ? [-perp[0], 0, -perp[2]] : perp
  const dark = paint(p, HEX.steel, PAT.plain)
  card.bar(add(p.from, along, -0.4), add(p.to, along, 0.4), 0.1, 0.1, dark, out)
  for (const t of [0, 0.5, 1]) {
    const q = lerp(add(p.from, along, -0.3), add(p.to, along, 0.3), t)
    card.bar(q, add(q, out, -0.13), 0.08, 0.08, dark, along, false)
  }
  const [bw, bh] = p.size
  for (let k = 0; k < p.count; k++) {
    const q = add(lerp(p.from, p.to, p.count > 1 ? k / (p.count - 1) : 0.5), [0, -0.08, 0])
    const P = (x: number, y: number, o: number) => add(add(add(q, along, x), [0, -y, 0]), out, o)
    const map: Mapper = (tri) => tri.map((v) => [(v.clone().sub(new THREE.Vector3(...P(-bw / 2, 0, 0))).dot(new THREE.Vector3(...along))) / bw, (q[1] - v.y) / bh] as [number, number])
    const front = paint(p, HEX.banner, PAT.banner, `f${k}`)
    card.face([P(-bw / 2, 0, 0.02), P(bw / 2, 0, 0.02), P(bw / 2, bh, 0.02), P(-bw / 2, bh, 0.02)], front, out, map)
    card.face([P(-bw / 2, 0, -0.02), P(bw / 2, 0, -0.02), P(bw / 2, bh, -0.02), P(-bw / 2, bh, -0.02)], paint(p, HEX.banner, PAT.plain), [-out[0], 0, -out[2]])
  }
}

// ── bushes ───────────────────────────────────────────────────────────────────────────────────────────────────────

function bush(p: Extract<Part, { kind: 'rock' }>, card: Card) {
  const g = new THREE.IcosahedronGeometry(p.r, 1)
  const pos = g.attributes.position as THREE.BufferAttribute
  const seen = new Map<string, number>()
  for (let i = 0; i < pos.count; i++) {
    const key = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`
    if (!seen.has(key)) seen.set(key, 0.84 + 0.3 * noise3(pos.getX(i) * 2.1, pos.getY(i) * 2.1, pos.getZ(i) * 2.1, p.seed))
    const k = seen.get(key)!
    pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k * 0.8, pos.getZ(i) * k)
  }
  g.translate(p.at[0], p.at[1] + p.r * 0.5, p.at[2])
  const C = new THREE.Vector3(p.at[0], p.at[1] + p.r * 0.5, p.at[2])
  card.soup(g, paint(p, HEX.hedge, PAT.leaves), faceMap, (c) => c.clone().sub(C))
}

// ── by role ──────────────────────────────────────────────────────────────────────────────────────────────────────

function paintByRole(p: Part): Paint {
  switch (p.role) {
    case 'rust':
      return paint(p, HEX.corten, PAT.corten)
    case 'steel':
      return paint(p, HEX.steel, PAT.plain)
    case 'grey':
      return paint(p, HEX.pale, PAT.concrete)
    case 'bluegrey':
      return p.id.startsWith('fountain-tiles') ? paint(p, HEX.navy, PAT.plain) : paint(p, HEX.silver, PAT.foil)
    case 'glass':
      return paint(p, HEX.glass, PAT.glass)
    case 'concrete':
      return paint(p, HEX.rim, PAT.concrete)
    case 'white':
      return paint(p, HEX.white, PAT.plain)
    case 'green':
      return paint(p, HEX.hedge, PAT.leaves)
    case 'accent':
      return paint(p, HEX.ochre, PAT.plain)
  }
}

/** a kit massing piece list, each piece in its own role (a slope's retaining walls 'concrete') */
function massing(p: Part, card: Card, pt: (role: Role, i: number) => Paint, orient?: (i: number) => ((c: THREE.Vector3, n: THREE.Vector3) => THREE.Vector3 | null) | undefined) {
  piecesOf(p).forEach((piece, i) => {
    card.role(piece.role).soup(piece.geometry, pt(piece.role, i), faceMap, orient?.(i))
  })
  card.role(p.role)
}

export const STYLE: { [K in Kind]: Styler<K> } = {
  vessel: (p, card) => vessel(p, card),
  pipe: (p, card) => pipe(p, card),
  truss: (p, card) => (p.id.startsWith('crown') ? crown(p, card) : p.id === 'chimney-ladder' ? ladder(p, card) : massing(p, card, () => paintByRole(p))),
  beam: (p, card) => massing(p, card, () => paint(p, HEX.steel, PAT.plain)),
  deck: (p, card) => floor(p, card),
  stair: (p, card) => massing(p, card, () => paintByRole(p)),
  box: (p, card, c) => box(p, card, c),
  hall: (p, card, c) => hall(p, card, c),
  disc: (p, card) => massing(p, card, () => paintByRole(p)),
  slope: (p, card) => {
    // the fountain's dark ramp, its sides poured concrete
    const mid = p.outline.reduce((a, q) => [a[0] + q[0] / p.outline.length, a[1] + q[1] / p.outline.length], [0, 0])
    massing(
      p,
      card,
      (_r, i) => (i === 0 ? paint(p, HEX.ramp, PAT.concrete) : paint(p, HEX.rim, PAT.concrete, 's')),
      (i) => (i === 0 ? () => new THREE.Vector3(0, 1, 0) : (c) => new THREE.Vector3(c.x - mid[0]!, 0, c.z - mid[1]!)),
    )
  },
  wall: (p, card) => {
    const pt = p.id.startsWith('fountain-tiles') ? paint(p, HEX.navy, PAT.plain) : p.id.startsWith('chimney-yard') ? paint(p, HEX.pale, PAT.concrete) : paint(p, HEX.rim, PAT.concrete)
    massing(p, card, () => pt)
  },
  canopy: (p, card, c) => canopy(p, card, c),
  sign: (p, card, c) => sign(p, card, c),
  flags: (p, card) => flags(p, card),
  rock: (p, card) => bush(p, card),
  vault: (p, card) => massing(p, card, () => paintByRole(p)),
}

/** which card a part is cut on */
function cardOf(c: Cards, p: Part): Card {
  if (p.group === 'P5') return c.domo
  if (p.group === 'P6' || p.group === 'P7' || p.group === 'P8') return c.ground
  return c.bldg
}

/** cut one part (PARTS[index]) onto the cards, every face tagged with the part's index and its role */
export function stylePart(c: Cards, p: Part, index: number) {
  for (const card of [c.bldg, c.domo, c.ground, c.glass]) card.tag(index, p.role)
  const extras = c.extra.length
  ;(STYLE[p.kind] as Styler<Kind>)(p as never, cardOf(c, p), c)
  for (const m of c.extra.slice(extras)) tagPart(m.geometry, index, ROLES.indexOf(p.role))
}

