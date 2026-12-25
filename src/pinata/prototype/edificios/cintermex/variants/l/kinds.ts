// PROTOTYPE — Cintermex, variant L: the per-part styling, in Horno 3 L's pattern (part → styler → papers → one mesh a
// sheet), on the kit's paper (../../../kit/sheet, mosaic, sign, water). The blocks are laid face by face so each face and
// each height band takes its own paper: the halls' dark patterned north face over its grey base, their silver east
// wall and the roof's four bays; the Sala A1 front's silver slats over a beige base; the convention centre's white-grey
// panels under a grey cap; the parking tower's open levels; the hotel's yellow podium under its ribbon glass. The
// Arcada is laid stripe by stripe across its barrel. Glass is mirror paper with red (or pale) mullions laid 4 cm proud
// of it; the plaza's dark grid is laid 5 cm over its paving. Every face is tagged for the landmark effects with its
// part's index and its role.
import * as THREE from 'three'
import { tagPart } from '../../../fx/tag'
import { type OBB, boxOBB, hallW, wallOBB } from '../../../kit/geometry'
import { piecesOf } from '../../../kit/massing'
import type { Paint } from '../../../kit/paint'
import { type Part, ROLES, SIGN_DEPTH, type V2, type V3, memberAxes } from '../../../kit/parts'
import { type Sheet, add, cross, dot, mul, norm, sub } from '../../../kit/sheet'
import { signFace } from '../../../kit/sign'
import type { Water } from '../../../kit/water'
import { PARTS } from '../../blueprint'
import { AXIS, HALL_U, N, P, UV } from '../../info'
import { PAINT } from './paint'

export interface Sheets {
  /** the building in L's staggered paper: roofs, concrete, stone, the vault, the red frames, the ladles */
  paper: Sheet
  /** cladding panels on the kit's straight grid */
  panel: Sheet
  /** glass: glossy mirror paper, its gaps the mullions */
  mirror: Sheet
  /** things laid 4 cm proud of a wall (dock doors, mullions, glazing lines), drawn with a polygon offset */
  trim: Sheet
  /** the plazas, the lots and the yards; the plaza's grid laid on them (`inlay`); nothing yet on `decal` */
  ground: Sheet
  inlay: Sheet
  decal: Sheet
  water: Water
  /** meshes with their own material (the printed signs) */
  extra: { geometry: THREE.BufferGeometry; material: THREE.Material }[]
}

/** the tiles squared to the building's frame (rows along the halls and across them) */
const YAW = HALL_U
/** the facet's diagonal frame (the south-west corner's portal, glass and terrace) */
const YAW_FACET = HALL_U + Math.PI / 4
const UP: V3 = [0, 1, 0]
/** how far a trim stands proud of its wall */
const PROUD = 0.04

// ── helpers ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** lay a massing piece list, painting piece i with papers[i] (the last repeats) */
function pieces(sheet: Sheet, p: Part, papers: Paint[], yaw = YAW) {
  piecesOf(p).forEach((piece, i) => sheet.role(piece.role).use(papers[Math.min(i, papers.length - 1)]!, yaw).geometry(piece.geometry))
  sheet.role(p.role)
}

/** lay a geometry triangle by triangle, each in the paper `pick` gives for its normal and centre */
function split(sheet: Sheet, g: THREE.BufferGeometry, pick: (n: V3, c: V3) => Paint, yaw = YAW) {
  const q = g.index ? g.toNonIndexed() : g
  const a = q.attributes.position as THREE.BufferAttribute
  for (let i = 0; i + 2 < a.count; i += 3) {
    const t = [0, 1, 2].map((k) => [a.getX(i + k), a.getY(i + k), a.getZ(i + k)] as V3)
    const n = norm(cross(sub(t[1]!, t[0]!), sub(t[2]!, t[0]!)))
    sheet.use(pick(n, mul(add(add(t[0]!, t[1]!), t[2]!), 1 / 3)), yaw).tri(t[0]!, t[1]!, t[2]!)
  }
  if (q !== g) q.dispose()
  g.dispose()
}

/** a closed plan ring's cap at y (any simple polygon), facing up or down */
function cap(sheet: Sheet, ring: V2[], y: number, down = false) {
  const tris = THREE.ShapeUtils.triangulateShape(ring.map(([x, z]) => new THREE.Vector2(x, z)), [])
  for (const [i, j, k] of tris) sheet.face([[ring[i!]![0], y, ring[i!]![1]], [ring[j!]![0], y, ring[j!]![1]], [ring[k!]![0], y, ring[k!]![1]]], down ? [0, -1, 0] : UP)
}

/** a band of wall along each edge of a closed plan ring from y0 to y1, wound outward (away from the ring's middle);
 *  `pick` gives each edge's paper from its outward normal (null leaves the edge out) */
function walls(sheet: Sheet, ring: V2[], y0: number, y1: number, pick: (n: V3) => Paint | null, yaw = YAW) {
  const n = ring.length
  const cx = ring.reduce((s, q) => s + q[0], 0) / n
  const cz = ring.reduce((s, q) => s + q[1], 0) / n
  for (let i = 0; i < n; i++) {
    const [ax, az] = ring[i]!
    const [bx, bz] = ring[(i + 1) % n]!
    let o: V3 = norm([bz - az, 0, -(bx - ax)])
    if (dot(o, [(ax + bx) / 2 - cx, 0, (az + bz) / 2 - cz]) < 0) o = mul(o, -1)
    const paint = pick(o)
    if (!paint) continue
    sheet.use(paint, yaw).face([[ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az]], o)
  }
}

/** a prism on a closed plan ring: its walls in height bands ([top, paper], from y0 up; `pick` may choose per face),
 *  its roof, and its underside if asked */
function prism(sheet: Sheet, ring: V2[], y0: number, bands: [number, Paint | ((n: V3) => Paint | null)][], roof: Paint | null, under: Paint | null = null, yaw = YAW) {
  let lo = y0
  for (const [top, paint] of bands) {
    walls(sheet, ring, lo, top, typeof paint === 'function' ? paint : () => paint, yaw)
    lo = top
  }
  if (roof) cap(sheet.use(roof, yaw), ring, lo)
  if (under) cap(sheet.use(under, yaw), ring, y0, true)
}

/** an oriented box's plan ring (its four foot corners, in order) */
function ringOf(o: OBB): V2[] {
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, k]) => {
    const q = add(add(o.c, o.ax[0], i! * o.h[0]), o.ax[2], k! * o.h[2])
    return [q[0], q[2]] as V2
  })
}
const boxRing = (p: Extract<Part, { kind: 'box' }>) => ringOf(boxOBB(p))

/** the world direction of the building's plan direction (du, dv) */
const dir = (du: number, dv: number): V3 => {
  const [x, z] = P(du, dv)
  return [x, 0, z]
}
const NORTH = dir(0, 1)
const EAST = dir(1, 0)
const facing = (n: V3, d: V3) => dot(n, d) > 0.9

/** a grid of bars laid PROUD of a face: the face's bottom-left corner `o`, `ax` along it and `ay` up it, w by h, `out`
 *  its outward normal; cols + 1 uprights and rows + 1 rails, `bar` wide */
function grid(sheet: Sheet, o: V3, ax: V3, ay: V3, w: number, h: number, cols: number, rows: number, bar: number, out: V3, paint: Paint, yaw = YAW) {
  sheet.use(paint, yaw)
  const f = add(o, out, PROUD + bar / 2)
  for (let i = 0; i <= cols; i++) {
    const a = add(f, ax, (w * i) / cols)
    sheet.bar(a, add(a, ay, h), bar, bar, ax)
  }
  for (let j = 0; j <= rows; j++) {
    const a = add(f, ay, (h * j) / rows)
    sheet.bar(a, add(a, ax, w), bar, bar, ay)
  }
}

/** a box's face toward `d` (a world direction): its bottom-left corner, its axes along and up it, its size, its normal */
function faceOf(o: OBB, d: V3) {
  const k = Math.abs(dot(o.ax[0], d)) > Math.abs(dot(o.ax[2], d)) ? 0 : 2
  const s = dot(o.ax[k], d) > 0 ? 1 : -1
  const out = mul(o.ax[k], s)
  const along = o.ax[k === 0 ? 2 : 0]
  const w = o.h[k === 0 ? 2 : 0] * 2
  const centre = add(o.c, out, o.h[k])
  const bottomLeft = add(add(centre, along, -w / 2), [0, 1, 0], -o.h[1])
  return { o: bottomLeft, ax: along, ay: UP, w, h: o.h[1] * 2, out }
}

// ── C1 · the halls ───────────────────────────────────────────────────────────────────────────────────────────────

function halls(s: Sheets, p: Extract<Part, { kind: 'box' }>) {
  const ring = boxRing(p)
  const H = p.size[1]
  const uv = ring.map(([x, z]) => UV(x, z))
  const [u0, u1] = [Math.min(...uv.map((q) => q[0])), Math.max(...uv.map((q) => q[0]))]
  const [v0, v1] = [Math.min(...uv.map((q) => q[1])), Math.max(...uv.map((q) => q[1]))]
  // the walls: the north face's dark patterned panels over a grey base on the Sala A block (its 2019 cladding, to
  // u −27: photo 8), plain grey metal beyond; the east face silver; the hidden faces grey
  const quad = (sh: Sheet, paint: Paint, a: V2, b: V2, y0: number, y1: number, out: V3) =>
    sh.use(paint, YAW).face([N(a[0], y0, a[1]), N(b[0], y0, b[1]), N(b[0], y1, b[1]), N(a[0], y1, a[1])], out)
  const SALA_A = -27
  quad(s.panel, PAINT.hallsBase, [u0, v1], [SALA_A, v1], 0, 5, NORTH)
  quad(s.panel, PAINT.hallsNorth, [u0, v1], [SALA_A, v1], 5, H - 0.7, NORTH)
  quad(s.panel, PAINT.hallsMetal, [SALA_A, v1], [u1, v1], 0, H - 0.7, NORTH)
  quad(s.panel, PAINT.hallsEast, [u1, v1], [u1, v0], 0, H - 0.7, EAST)
  quad(s.panel, PAINT.panelGrey, [u0, v0], [u0, v1], 0, H - 0.7, mul(EAST, -1))
  quad(s.panel, PAINT.panelGrey, [u1, v0], [u0, v0], 0, H - 0.7, mul(NORTH, -1))
  walls(s.paper, ring, H - 0.7, H, () => PAINT.cap)
  // the roof in its four bays (the satellite's seams at u −30, 39, 99)
  const seams = [u0, -30, 39, 99, u1]
  const roofs = [PAINT.roofA, PAINT.roofB, PAINT.roofC, PAINT.roofB]
  for (let k = 0; k < 4; k++) s.paper.use(roofs[k]!, YAW).face([N(seams[k]!, H, v0), N(seams[k + 1]!, H, v0), N(seams[k + 1]!, H, v1), N(seams[k]!, H, v1)], UP)
  // the dock doors along the north face, dark, 4 cm proud
  s.trim.role('steel').use(PAINT.openLevel, YAW)
  for (let u = u0 + 12; u < u1 - 8; u += 14) {
    const a = N(u, 0.05, v1 + PROUD)
    s.trim.face([a, N(u + 5, 0.05, v1 + PROUD), N(u + 5, 4.6, v1 + PROUD), N(u, 4.6, v1 + PROUD)], NORTH)
  }
  s.trim.role(p.role)
}

function frontWest(s: Sheets, p: Extract<Part, { kind: 'box' }>) {
  prism(s.panel, boxRing(p), 0, [[6, PAINT.beige], [p.size[1] - 0.6, PAINT.silver]], null)
  prism(s.paper, boxRing(p), p.size[1] - 0.6, [[p.size[1], PAINT.cap]], PAINT.roofA)
}

/** mirror glass on a box, with pale glazing lines or a red grid of mullions on its face toward `d` */
function glassBox(s: Sheets, p: Extract<Part, { kind: 'box' }>, paint: Paint, d: V3 | null, mullions?: { cols: number; rows: number; paint: Paint; bar: number }, yaw = YAW) {
  s.mirror.role('glass')
  prism(s.mirror, boxRing(p), p.at[1], [[p.at[1] + p.size[1], paint]], paint, null, yaw)
  s.mirror.role(p.role)
  if (!d || !mullions) return
  const f = faceOf(boxOBB(p), d)
  s.trim.role('accent')
  grid(s.trim, f.o, f.ax, f.ay, f.w, f.h, mullions.cols, mullions.rows, mullions.bar, f.out, mullions.paint, yaw)
  s.trim.role(p.role)
}

/** a thin square rod from a to b, t across, its four sides only (its ends meet other rods) */
function rod(sheet: Sheet, a: V3, b: V3, t: number) {
  const ax = norm(sub(b, a))
  let u = cross(ax, UP)
  if (Math.hypot(...u) < 1e-4) u = [1, 0, 0]
  u = mul(norm(u), t / 2)
  const v = mul(norm(cross(u, ax)), t / 2)
  const c = [add(u, v), add(mul(u, -1), v), add(mul(u, -1), mul(v, -1)), add(u, mul(v, -1))]
  for (let k = 0; k < 4; k++) {
    const [p, q] = [c[k]!, c[(k + 1) % 4]!]
    sheet.face([add(a, p), add(a, q), add(b, q), add(b, p)], add(p, q))
  }
}

/** the red space frame (the photos: small cubic cells, each face braced by a zigzag of diagonals): a lattice box from →
 *  to, rods along it at every grid point of its section's rim, a ring round it every cell, one diagonal per cell per
 *  face, turning each course */
const CELL = 1.5
const ROD = 0.16
function spaceFrame(sheet: Sheet, p: Extract<Part, { kind: 'truss' }>) {
  const { a, w, n, len } = memberAxes(p.from, p.to, p.yaw)
  const nA = Math.max(1, Math.round(len / CELL))
  const nW = Math.max(1, Math.round(p.width / CELL))
  const nD = Math.max(1, Math.round(p.depth / CELL))
  const [W, D] = [p.width / 2, p.depth / 2]
  // the section's rim, corner to corner
  const rim: [number, number][] = []
  for (let i = 0; i < nW; i++) rim.push([-W + (2 * W * i) / nW, -D])
  for (let j = 0; j < nD; j++) rim.push([W, -D + (2 * D * j) / nD])
  for (let i = 0; i < nW; i++) rim.push([W - (2 * W * i) / nW, D])
  for (let j = 0; j < nD; j++) rim.push([-W, D - (2 * D * j) / nD])
  const at = (k: number, [x, y]: [number, number]) => add(add(add(p.from, a, (len * k) / nA), w, x), n, y)
  const corners: [number, number][] = [[-W, -D], [W, -D], [W, D], [-W, D]]
  sheet.use(PAINT.red, YAW_FACET)
  for (const q of rim) rod(sheet, at(0, q), at(nA, q), ROD)
  for (let k = 0; k <= nA; k++) for (let c = 0; c < 4; c++) rod(sheet, at(k, corners[c]!), at(k, corners[(c + 1) % 4]!), ROD * 0.8)
  for (let k = 0; k < nA; k++)
    for (let i = 0; i < rim.length; i++) {
      const [q0, q1] = [rim[i]!, rim[(i + 1) % rim.length]!]
      if ((k + i) % 2) rod(sheet, at(k, q0), at(k + 1, q1), ROD * 0.7)
      else rod(sheet, at(k, q1), at(k + 1, q0), ROD * 0.7)
    }
}

// ── C2 · the Arcada ──────────────────────────────────────────────────────────────────────────────────────────────

/** the barrel, stripe by stripe (white and pale grey-blue, ~6.4 m each), from a metre under the halls' roof up */
function arcada(s: Sheets, p: Extract<Part, { kind: 'hall' }>) {
  const sec = p.section!
  const spring = sec[2]![1]
  const r = sec[1]![0]
  const pts: V2[] = [[r, 13], ...sec.slice(2), [-r, 13]]
  const n = Math.max(2, Math.round(p.length / 6.4))
  for (let k = 0; k < n; k++) {
    const z0 = -p.length / 2 + (p.length * k) / n
    const z1 = -p.length / 2 + (p.length * (k + 1)) / n
    s.paper.use(k % 2 ? PAINT.stripeBlue : PAINT.stripeWhite, YAW)
    for (let i = 0; i + 1 < pts.length; i++) {
      const [x0, y0] = pts[i]!
      const [x1, y1] = pts[i + 1]!
      const [xm, ym] = [(x0 + x1) / 2, (y0 + y1) / 2]
      const out = sub(hallW(p, xm * 2, ym + (ym - spring), 0), hallW(p, xm, ym, 0))
      s.paper.face([hallW(p, x0, y0, z0), hallW(p, x1, y1, z0), hallW(p, x1, y1, z1), hallW(p, x0, y0, z1)], out)
    }
  }
}

// ── C3 · the convention centre ───────────────────────────────────────────────────────────────────────────────────

/** a block as a deck (a plan outline, solid from its foot): panels to a grey cap, the roof white, the soffit under it
 *  if it floats */
function block(s: Sheets, p: Extract<Part, { kind: 'deck' }>, wall: Paint, roof: Paint | null, under: Paint | null = null, roofRing: V2[] = p.outline) {
  const y0 = p.y - p.thick
  prism(s.panel, p.outline, y0, [[p.y - 0.7, wall]], null)
  prism(s.paper, p.outline, p.y - 0.7, [[p.y, PAINT.cap]], null)
  if (roof) cap(s.paper.use(roof, YAW), roofRing, p.y)
  if (under) cap(s.paper.use(under, YAW), p.outline, y0, true)
}

/** the red portal's lattices, the flags and their poles */
function flag(s: Sheets, p: Extract<Part, { kind: 'box' }>) {
  if (p.id === 'flag-1') return prism(s.paper, boxRing(p), p.at[1], [[p.at[1] + p.size[1], PAINT.flagWhite]], PAINT.flagWhite)
  // the Mexican flag: green, white and red, hoist to fly
  const o = boxOBB(p)
  const w = o.h[0] * 2
  ;[PAINT.flagGreen, PAINT.flagWhite, PAINT.flagRed].forEach((paint, i) => {
    const c = add(o.c, o.ax[0], -o.h[0] + (w * (i + 0.5)) / 3)
    const ring = ringOf({ c, ax: o.ax, h: [w / 6, o.h[1], o.h[2]] })
    prism(s.paper, ring, p.at[1], [[p.at[1] + p.size[1], paint]], paint)
  })
}

// ── C4 · the park side ───────────────────────────────────────────────────────────────────────────────────────────

/** the park lobby: two storeys of pale green glass, a dark upper band, dark fins every 1.8 m on its east face */
function lobbyEast(s: Sheets, p: Extract<Part, { kind: 'box' }>) {
  const ring = boxRing(p)
  const H = p.size[1]
  s.mirror.role('glass')
  prism(s.mirror, ring, 0, [[H - 3.4, PAINT.greenGlass], [H - 0.5, PAINT.darkBand]], null)
  s.mirror.role(p.role)
  prism(s.paper, ring, H - 0.5, [[H, PAINT.cap]], PAINT.roofA)
  const f = faceOf(boxOBB(p), EAST)
  s.trim.role('steel').use(PAINT.steel, YAW)
  for (let x = 1.8; x < f.w - 0.5; x += 1.8) {
    const a = add(add(f.o, f.ax, x), f.out, 0.2)
    s.trim.bar(a, add(a, UP, H - 3.4), 0.12, 0.4, f.ax)
  }
  s.trim.role(p.role)
}

/** a roof plane: white on top and at its edges, a pale soffit under it */
function roofPlane(s: Sheets, p: Extract<Part, { kind: 'canopy' }>) {
  for (const piece of piecesOf(p)) split(s.paper.role(piece.role), piece.geometry, (n) => (n[1] < -0.5 ? PAINT.panelGrey : PAINT.white))
  s.paper.role(p.role)
}

// ── C5 · G/H, E5, the yard ───────────────────────────────────────────────────────────────────────────────────────

/** the parking tower: seven levels, each a concrete sill and a dark open band, a parapet */
function parking(s: Sheets, p: Extract<Part, { kind: 'box' }>) {
  const H = p.size[1]
  const L = 7
  const h = (H - 0.8) / L
  const bands: [number, Paint][] = []
  for (let i = 0; i < L; i++) bands.push([i * h + 1.2, PAINT.concrete], [(i + 1) * h, PAINT.openLevel])
  bands.push([H, PAINT.concrete])
  prism(s.paper, boxRing(p), 0, bands, PAINT.concrete)
}

// ── C6 · the Holiday Inn ─────────────────────────────────────────────────────────────────────────────────────────

function tower(s: Sheets, p: Extract<Part, { kind: 'deck' }>) {
  prism(s.paper, p.outline, 0, [[3.4, PAINT.hotelYellow]], null)
  s.mirror.role('glass')
  prism(s.mirror, p.outline, 3.4, [[p.y, PAINT.ribbon]], null)
  s.mirror.role(p.role)
  cap(s.paper.use(PAINT.plant, YAW), p.outline, p.y)
}

// ── C7 · the ground ──────────────────────────────────────────────────────────────────────────────────────────────

/** the south plaza's dark grid: bands 1 m wide every 10 m, laid 6 cm over its paving, inside the plaza's open middle */
function plazaGrid(s: Sheets, p: Extract<Part, { kind: 'deck' }>) {
  const y = p.y + 0.06
  const [U0, U1, V0, V1] = [-118, 30, -194, -140]
  s.inlay.use(PAINT.band, YAW)
  for (let u = U0; u <= U1; u += 10) s.inlay.face([N(u - 0.5, y, V0), N(u + 0.5, y, V0), N(u + 0.5, y, V1), N(u - 0.5, y, V1)], UP)
  // the rails across, cut between the uprights (never two bands in one plane over each other)
  for (let v = V0; v <= V1; v += 10)
    for (let u = U0; u < U1; u += 10) s.inlay.face([N(u + 0.5, y, v - 0.5), N(u + 9.5, y, v - 0.5), N(u + 9.5, y, v + 0.5), N(u + 0.5, y, v + 0.5)], UP)
}

/** a picket nearer a post than this would share a face with it */
const PICKET_CLEAR = 0.11
/** the avenue's steel picket fence: pickets every 0.4 m you see through, a rail top and bottom, a stouter post every
 *  ~2.5 m (the photos along Av. Fundidora) */
function fence(s: Sheets, p: Extract<Part, { kind: 'wall' }>, paint: Paint) {
  const a: V3 = [p.from[0], 0, p.from[1]]
  const b: V3 = [p.to[0], 0, p.to[1]]
  const L = Math.hypot(b[0] - a[0], b[2] - a[2])
  const along = norm(sub(b, a))
  s.paper.use(paint, YAW)
  const n = Math.round(L / 0.4)
  const m = Math.max(1, Math.round(L / 2.5))
  for (let i = 0; i <= n; i++) {
    const t = (L * i) / n
    if (Math.abs(t - Math.round((t * m) / L) * (L / m)) < PICKET_CLEAR) continue
    const q = add(a, along, t)
    rod(s.paper, add(q, UP, 0.12), add(q, UP, p.height), 0.07)
  }
  for (const y of [0.3, p.height - 0.15]) rod(s.paper, add(add(a, UP, y), along, -0.05), add(add(b, UP, y), along, 0.05), 0.08)
  s.paper.use(PAINT.steel, YAW)
  for (let i = 0; i <= m; i++) {
    const q = add(a, along, (L * i) / m)
    rod(s.paper, q, add(q, UP, p.height + 0.15), 0.14)
  }
}

// ── signs ────────────────────────────────────────────────────────────────────────────────────────────────────────

/** the Sala A1 front's big square screen: the red triangle with its white bands over a pale blue glow, CINTERMEX */
function logoTexture() {
  const S = 512
  const cv = document.createElement('canvas')
  cv.width = S
  cv.height = S
  const g = cv.getContext('2d')!
  const bg = g.createRadialGradient(S / 2, S * 0.4, S * 0.05, S / 2, S * 0.45, S * 0.75)
  bg.addColorStop(0, '#eaf6fc')
  bg.addColorStop(1, '#9fd0ea')
  g.fillStyle = bg
  g.fillRect(0, 0, S, S)
  // the triangle
  const [ax, ay, bx, by, cx] = [S / 2, S * 0.12, S * 0.22, S * 0.66, S * 0.78]
  g.fillStyle = '#e12a2c'
  g.beginPath()
  g.moveTo(ax, ay)
  g.lineTo(cx, by)
  g.lineTo(bx, by)
  g.closePath()
  g.fill()
  // its white bands, curving across it
  g.save()
  g.clip()
  g.strokeStyle = '#ffffff'
  g.lineWidth = S * 0.035
  for (let k = 0; k < 3; k++) {
    const y = S * (0.34 + k * 0.1)
    g.beginPath()
    g.moveTo(bx - S * 0.05, y + S * 0.08)
    g.quadraticCurveTo(S / 2, y - S * 0.1, cx + S * 0.05, y + S * 0.02)
    g.stroke()
  }
  g.restore()
  g.fillStyle = '#2e3a46'
  g.font = `600 ${S * 0.1}px "Helvetica Neue", Helvetica, Arial, sans-serif`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText('C I N T E R M E X', S / 2, S * 0.82)
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  t.generateMipmaps = true
  return t
}

function sign(s: Sheets, p: Extract<Part, { kind: 'sign' }>) {
  const [w, h] = p.size
  const c = Math.cos(p.yaw)
  const sn = Math.sin(p.yaw)
  const fwd: V3 = [sn, 0, c]
  const side: V3 = [c, 0, -sn]
  const board = (paint: Paint, d = SIGN_DEPTH) => {
    const mid = add(p.at, fwd, d / 2)
    s.paper.use(paint, YAW).bar(add(mid, side, -(w / 2 + 0.15)), add(mid, side, w / 2 + 0.15), d, h + 0.3, fwd)
  }
  if (p.id === 'sign-front') {
    // the screen in a dark frame, its print 4 cm proud
    board(PAINT.steel)
    const geometry = new THREE.PlaneGeometry(w, h).translate(0, 0, SIGN_DEPTH + PROUD).rotateY(p.yaw).translate(...p.at)
    const material = new THREE.MeshStandardMaterial({ map: logoTexture(), roughness: 0.6, metalness: 0, emissive: '#ffffff', emissiveIntensity: 0.18, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })
    material.emissiveMap = material.map
    s.extra.push({ geometry, material })
    return
  }
  if (p.id === 'sign-south') {
    // red capitals on the white band over the doors
    board(PAINT.white, 0.12)
    s.extra.push(signFace({ text: p.text, size: [w, h], at: p.at, yaw: p.yaw, out: 0.12 + PROUD, board: '#f1f0ea', ink: '#c62d28', line: null, logo: false, scale: 0.62 }))
    return
  }
  if (p.id === 'sign-lobby-west') {
    // steel letters on a dark marble board
    board(PAINT.granite, 0.15)
    s.extra.push(signFace({ text: p.text, size: [w, h], at: p.at, yaw: p.yaw, out: 0.15 + PROUD, board: '#2b2b2f', ink: '#e4e4e2', line: null, logo: false, scale: 0.6 }))
    return
  }
  // letters alone on the wall: steel on the granite, green on the hotel's pylon
  const ink = p.id.startsWith('sign-hotel') ? '#2f9a55' : '#dfe1e2'
  s.extra.push(signFace({ text: p.text, size: [w, h], at: p.at, yaw: p.yaw, out: 0.06, board: null, ink, line: null, logo: false, scale: 0.86 }))
}

// ── the map ──────────────────────────────────────────────────────────────────────────────────────────────────────

const WATER = /^water-/

function style(s: Sheets, p: Part) {
  const id = p.id
  switch (p.kind) {
    case 'box': {
      if (id === 'halls') return halls(s, p)
      if (id === 'front-west') return frontWest(s, p)
      if (id.startsWith('front-glass')) return glassBox(s, p, PAINT.blackGlass, dir(-1, 0), { cols: 1, rows: 6, paint: PAINT.panelGrey, bar: 0.1 })
      if (id === 'arcada-glass-w') return glassBox(s, p, PAINT.blueGlass, dir(-1, 0), { cols: 5, rows: 6, paint: PAINT.red, bar: 0.2 })
      if (id === 'lobby-west') return glassBox(s, p, PAINT.darkGlass, dir(-1, 0), { cols: 1, rows: 4, paint: PAINT.panel, bar: 0.08 })
      if (id === 'portal-glass') return glassBox(s, p, PAINT.blueGlass, dir(-1, -1), { cols: 6, rows: 4, paint: PAINT.red, bar: 0.22 }, YAW_FACET)
      if (id === 'doors-south') return glassBox(s, p, PAINT.darkGlass, dir(-1, -1), { cols: 7, rows: 1, paint: PAINT.red, bar: 0.18 }, YAW_FACET)
      if (id === 'lobby-east') return lobbyEast(s, p)
      if (id === 'parking-e5') return parking(s, p)
      if (id.startsWith('flag-')) return flag(s, p)
      if (id === 'frame-red') return prism(s.paper, boxRing(p), p.at[1], [[p.at[1] + p.size[1], PAINT.red]], PAINT.red, PAINT.red)
      if (id === 'grille') return prism(s.paper, boxRing(p), p.at[1], [[p.at[1] + p.size[1], PAINT.yellow]], PAINT.yellow, PAINT.yellow)
      if (id === 'granite') return prism(s.paper, boxRing(p), 0, [[p.size[1], PAINT.granite]], PAINT.granite)
      if (id === 'pylon') return prism(s.paper, boxRing(p), 0, [[p.size[1], PAINT.concrete]], PAINT.concrete)
      if (id.startsWith('chiller') || id === 'tower-roof-plant') return prism(s.paper, boxRing(p), p.at[1], [[p.at[1] + p.size[1], PAINT.plant]], PAINT.steel)
      // the convention centre's two blocks: panels to a grey cap, and one roof over the whole rectangle, the cut corner
      // and the notch behind the facet too (the overhang's roof met it edge to edge in a dashed seam from 400 m up)
      if (id === 'convention' || id === 'convention-w') {
        prism(s.panel, boxRing(p), 0, [[p.size[1] - 0.7, PAINT.panel]], null)
        prism(s.paper, boxRing(p), p.size[1] - 0.7, [[p.size[1], PAINT.cap]], null)
        if (id === 'convention-w') return
        const west = PARTS.find((q) => q.id === 'convention-w')
        const uv = [...boxRing(p), ...(west?.kind === 'box' ? boxRing(west) : [])].map(([x, z]) => UV(x, z))
        const [u0, u1, v0, v1] = [Math.min(...uv.map((q) => q[0])), Math.max(...uv.map((q) => q[0])), Math.min(...uv.map((q) => q[1])), Math.max(...uv.map((q) => q[1]))]
        return cap(s.paper.use(PAINT.roofWhite, YAW), [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)], p.size[1])
      }
      if (id === 'court-block' || id === 'dock-gh') {
        prism(s.panel, boxRing(p), 0, [[p.size[1] - 0.5, PAINT.panelGrey]], null)
        return prism(s.paper, boxRing(p), p.size[1] - 0.5, [[p.size[1], PAINT.cap]], PAINT.roofA)
      }
      // the white-grey panelled blocks: G/H, the aisle, the penthouse
      prism(s.panel, boxRing(p), p.at[1], [[p.at[1] + p.size[1] - 0.6, PAINT.panel]], null)
      return prism(s.paper, boxRing(p), p.at[1] + p.size[1] - 0.6, [[p.at[1] + p.size[1], PAINT.cap]], id === 'halls-gh' ? PAINT.roofB : PAINT.roofWhite)
    }
    case 'deck': {
      if (WATER.test(id)) return void s.water.pool(p.outline, p.y, { yaw: AXIS })
      // the convention centre's roof in one sheet over its cut corner too (the overhang's roof met it edge to edge in
      // one plane, a dashed seam from 400 m up); the overhang lays its walls and soffit only
      if (id === 'overhang-sw') return block(s, p, PAINT.panel, null, PAINT.soffit)
      if (id === 'tower') return tower(s, p)
      if (id.startsWith('band-')) return prism(s.paper, p.outline, p.y - p.thick, [[p.y, PAINT.maroon]], PAINT.maroon, PAINT.maroon)
      if (id === 'skybridge') return prism(s.paper, p.outline, p.y - p.thick, [[p.y, PAINT.concrete]], PAINT.concrete, PAINT.concrete)
      if (id.startsWith('balcony')) {
        pieces(s.paper, p, [PAINT.yellow, PAINT.red])
        // the dark glass behind it, from its floor to under the balcony above (photo 5), 4 cm proud of the wall
        const uv = p.outline.map(([x, z]) => UV(x, z))
        const [va, vb] = [Math.min(...uv.map((q) => q[1])), Math.max(...uv.map((q) => q[1]))]
        const uw = Math.max(...uv.map((q) => q[0])) - PROUD
        s.trim.role('glass').use(PAINT.darkGlass, YAW).face([N(uw, p.y, va), N(uw, p.y, vb), N(uw, p.y + 2.8, vb), N(uw, p.y + 2.8, va)], dir(-1, 0))
        return void s.trim.role(p.role)
      }
      if (id.startsWith('landing-fire')) return pieces(s.paper, p, [PAINT.red])
      if (id === 'terrace-south') return pieces(s.paper, p, [PAINT.paving], YAW_FACET)
      if (id === 'podium-east') return pieces(s.paper, p, [PAINT.granite])
      if (id === 'plaza-south') {
        pieces(s.ground, p, [PAINT.paving])
        return plazaGrid(s, p)
      }
      const paper = id.startsWith('lot') || id.startsWith('yard') ? PAINT.asphalt : PAINT.paving
      return pieces(s.ground, p, [paper])
    }
    case 'hall':
      if (id === 'arcada') return arcada(s, p)
      if (id === 'arcada-gable-w') return pieces(s.panel, p, [PAINT.panel])
      if (id === 'stone-wedge') return pieces(s.paper, p, [PAINT.stone])
      if (id === 'skybridge-tube') {
        s.mirror.role('glass')
        return pieces(s.mirror, p, [PAINT.ribbon])
      }
      // the hotel's wings: teal walls under terracotta roofs
      for (const piece of piecesOf(p)) split(s.panel.role(piece.role), piece.geometry, (n) => (n[1] > 0.3 ? PAINT.terracotta : PAINT.teal))
      return void s.panel.role(p.role)
    case 'vessel':
      if (id === 'stair-drum') {
        s.mirror.role('glass')
        return pieces(s.mirror, p, [PAINT.darkGlass])
      }
      if (id === 'arcada-apse') return pieces(s.paper, p, [PAINT.stripeWhite])
      if (id.startsWith('flagpole')) return pieces(s.paper, p, [PAINT.panelGrey])
      if (id.endsWith('-rim')) return pieces(s.paper, p, [PAINT.ochre])
      if (id.endsWith('-gear')) return pieces(s.paper, p, [PAINT.corten])
      if (id.startsWith('planter')) return pieces(s.paper, p, [PAINT.kerb])
      return pieces(s.paper, p, [PAINT.rust])
    case 'truss':
      return spaceFrame(s.paper, p)
    case 'beam':
      if (id.startsWith('porch-v') || id.startsWith('skybridge-pier')) return pieces(s.paper, p, [PAINT.beige])
      return pieces(s.paper, p, [PAINT.corten])
    case 'canopy':
      if (id === 'porch-west' || id.startsWith('roof-')) return roofPlane(s, p)
      return pieces(s.paper, p, [PAINT.plant, PAINT.steel])
    case 'stair':
      if (id.startsWith('stair-fire')) return pieces(s.paper, p, [PAINT.red])
      return pieces(s.paper, p, [id === 'stair-east' ? PAINT.granite : PAINT.paving], id === 'steps-south' ? YAW_FACET : YAW)
    case 'wall':
      if (id.startsWith('fence')) return fence(s, p, PAINT.picket)
      if (id.startsWith('gate')) return fence(s, p, PAINT.picketRed)
      if (id === 'screen-east') return pieces(s.paper, p, [PAINT.perforated])
      if (id === 'facet') return pieces(s.panel, p, [PAINT.panel], YAW_FACET)
      return pieces(s.paper, p, [PAINT.corten])
    case 'pipe':
      return pieces(s.paper, p, [PAINT.corten])
    case 'slope':
      return pieces(s.paper, p, [PAINT.white, PAINT.panelGrey])
    case 'sign':
      return sign(s, p)
    default:
      return pieces(s.paper, p, [PAINT.panel])
  }
}

/** lay one part (PARTS[index]) onto the sheets, every face tagged with the part's index and its role */
export function stylePart(s: Sheets, p: Part, index: number) {
  for (const sh of [s.paper, s.panel, s.mirror, s.trim, s.ground, s.inlay, s.decal]) sh.tag(index, p.role)
  s.water.tag(index, p.role)
  const extras = s.extra.length
  style(s, p)
  // the prints belong to the part too
  for (const m of s.extra.slice(extras)) tagPart(m.geometry, index, ROLES.indexOf(p.role))
}
