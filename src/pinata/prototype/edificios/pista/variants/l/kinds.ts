// PROTOTYPE — the Pista de Hielo, variant L: the per-kind styling, in Horno 3 L's pattern (part → kind styler → papers →
// one mesh a sheet), on the kit's paper (../../../kit/sheet, mosaic), after Carlos y Adolfo Prieto's and the Centro de
// las Artes' L (copied, not imported). No decal lies on a wall: every wall is cut into horizontal bands and around its
// openings (`wall`), each cell in its own paper, each opening's pane set 8 cm back into its reveals.
//   hall       the four walls in calm cream panels on the straight grid (a joint on every column and every bay's
//              middle), a deeper plinth, two red girts cut into them at 3.8 and 7.6 m; its top isn't drawn (inside the
//              frieze, under the roof)
//   frieze     the salmon-red band, one tile a bay, with its V-bracing as real red members standing 8 cm proud (a chord
//              along the foot and the head, two diagonals a bay meeting at its foot's middle): 4 m bays, nothing dense;
//              only its visible rims drawn on top and underneath
//   parapets   red, with a pale coping; the roof's pale membrane (its top only, nothing under it to fight from above)
//   columns    the frame's rust-red members on the straight grid
//   penthouses cream panels with a red top band, the pale roof; the east one's louvred opening (w04)
//   entrance   the range and the entrance block in small cream blocks with a red trim band, the range's windows (dark
//              mirror leaves in dark frames), its door and the TAQUILLA window; the glass doors in four leaves; the
//              blue-and-white striped awnings with their valances and cheeks
//   prints     the boards in white (the east one blue, w04), "PISTA DE HIELO / FUNDIDORA" crisp prints 4 cm proud of
//              them; the TAQUILLA plate (w01)
//   machinery  the roof's duct and drums in grey steel; the old motor in corroded brown iron with its flywheel, two
//              cylinders, their pipe and two hoops (w01), on its concrete plinth
//   ground     the paving's pale squares on its own depth layer
// Every face is tagged with its part's index and its role (a window in a cream wall is 'glass', its frame 'steel').
import * as THREE from 'three'
import { tagPart } from '../../../fx/tag'
import { piecesOf } from '../../../kit/massing'
import { type Box, type Canopy, type Deck, type Part, ROLES, type Role, SIGN_DEPTH, type Sign, type V2, type V3, type Vessel } from '../../../kit/parts'
import { type Sheet, add, cross, dot, len, lerp, mul, norm, sub } from '../../../kit/sheet'
import { U, V, YAW_U, at3 } from '../../info'
import { INK, PAINT, type Paint } from './paint'
import { type Print, printFace } from './print'

export interface Sheets {
  /** the small blocks, trim, roofs, coping, boards, doors, plinth (the house mosaic) */
  paper: Sheet
  /** the straight grid: the hall's panels and girts, the frieze, the frame, the penthouses, the machinery */
  grid: Sheet
  /** the windows and the glass doors (nothing modelled behind them: the kit's mirror paper) */
  glass: Sheet
  /** the paving, on its own depth layer */
  ground: Sheet
  /** meshes with their own material (the prints) */
  extra: { geometry: THREE.BufferGeometry; material: THREE.Material }[]
}

/** the tile frame: the hall's (rows along its walls, the grid from its centroid) */
const FRAME = YAW_U
const UP: V3 = [0, 1, 0]
const DOWN: V3 = [0, -1, 0]
/** how far a pane sits back in its reveals */
const R = 0.08

/** the papers on the straight grid */
const GRID = new Set<Paint>([PAINT.panels, PAINT.panelsEnd, PAINT.plinth, PAINT.frame, PAINT.band, PAINT.frieze, PAINT.friezeEnd, PAINT.pent, PAINT.louvre, PAINT.steel, PAINT.motor, PAINT.iron])
const sheetFor = (s: Sheets, paint: Paint) => (GRID.has(paint) ? s.grid : s.paper)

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

/** lay a geometry triangle by triangle, each in the paper `pick` gives for its facing (null: not laid) */
function routed(s: Sheets, g: THREE.BufferGeometry, role: Role, pick: (n: V3, c: V3) => Paint | null) {
  for (const [a, b, c] of trisOf(g)) {
    const nn = cross(sub(b, a), sub(c, a))
    if (len(nn) < 1e-9) continue
    const paint = pick(norm(nn), mul(add(add(a, b), c), 1 / 3))
    if (paint) sheetFor(s, paint).role(role).use(paint, FRAME).tri(a, b, c)
  }
}
/** a part's massing pieces in one paper, without the faces looking straight down (`skipDown`) */
function plain(s: Sheets, p: Part, paint: Paint, skipDown = true) {
  for (const piece of piecesOf(p)) routed(s, piece.geometry, piece.role, (n) => (skipDown && n[1] < -0.9 ? null : paint))
}

// ── walls ─────────────────────────────────────────────────────────────────────────────────────────────────────────

type Side = '+x' | '-x' | '+z' | '-z'
/** a box's face: the middle of its foot `o`, along it `t` (toward +u or +v), out of it `n`, half its length, its foot
 *  and its height, and its middle's coordinate along it (the hall frame's u or v) */
interface Face { o: V3; t: V3; n: V3; half: number; y0: number; h: number; mid: number }

function boxFace(p: Box, side: Side): Face {
  const yaw = p.yaw ?? 0
  const ex: V3 = [Math.cos(yaw), 0, -Math.sin(yaw)]
  const ez: V3 = [Math.sin(yaw), 0, Math.cos(yaw)]
  const [sx, h, sz] = p.size
  const [n, t, off, half]: [V3, V3, number, number] =
    side === '+x' ? [ex, ez, sx / 2, sz / 2] : side === '-x' ? [mul(ex, -1), ez, sx / 2, sz / 2] : side === '+z' ? [ez, ex, sz / 2, sx / 2] : [mul(ez, -1), ex, sz / 2, sx / 2]
  const axis = Math.abs(t[0] * U[0] + t[2] * U[1]) > 0.9 ? U : V
  const sign = t[0] * axis[0] + t[2] * axis[1] > 0 ? 1 : -1
  const o = add(p.at, n, off)
  return { o, t: mul(t, sign), n, half, y0: p.at[1], h, mid: o[0] * axis[0] + o[2] * axis[1] }
}
/** a point on a face: `a` along it (absolute u or v), at height y, d out of it */
const onFace = (f: Face, a: number, y: number, d = 0): V3 => [f.o[0] + f.t[0] * (a - f.mid) + f.n[0] * d, y, f.o[2] + f.t[2] * (a - f.mid) + f.n[2] * d]

/** a wall's bands: its paper up to `top` (absolute heights) */
interface Band { top: number; paint: Paint }
/** an opening: from s0 to s1 along the face (absolute u or v), y0 to y1; glass in `leaves` leaves (dark frames between),
 *  or a plain panel (a door, louvres) in its paper; its reveals in `reveal` */
interface Opening { s0: number; s1: number; y0: number; y1: number; paint: Paint; glass?: boolean; leaves?: number; reveal?: Paint }

/** a glazed rectangle at depth d on a face: a dark frame round it and between its leaves (role 'steel'), the leaves on
 *  the glass sheet (role 'glass'); `frame` is the frame's width */
function panes(s: Sheets, f: Face, s0: number, s1: number, y0: number, y1: number, d: number, leaves: number, frame = 0.07) {
  const q = (a: number, b: number, c: number, e: number, sheet: Sheet, paint: Paint, role: Role) => {
    if (b - a < 1e-3 || e - c < 1e-3) return
    sheet.role(role).use(paint, FRAME).face([onFace(f, a, c, d), onFace(f, b, c, d), onFace(f, b, e, d), onFace(f, a, e, d)], f.n)
  }
  const w = (s1 - s0 - frame * (leaves + 1)) / leaves
  q(s0, s1, y0, y0 + frame, s.paper, PAINT.mullion, 'steel')
  q(s0, s1, y1 - frame, y1, s.paper, PAINT.mullion, 'steel')
  for (let k = 0; k <= leaves; k++) {
    const a = s0 + k * (w + frame)
    q(a, a + frame, y0 + frame, y1 - frame, s.paper, PAINT.mullion, 'steel')
    if (k < leaves) q(a + frame, a + frame + w, y0 + frame, y1 - frame, s.glass, PAINT.window, 'glass')
  }
}

/** a face laid in its bands, cut round its openings, from its foot (or `from`) up to `to` */
function wall(s: Sheets, f: Face, bands: Band[], openings: Opening[], role: Role, to = f.y0 + f.h, from = f.y0) {
  const bandAt = (y: number) => bands.find((b) => y < b.top)?.paint ?? bands[bands.length - 1]!.paint
  const cuts = [...new Set([from, to, ...bands.map((b) => b.top), ...openings.flatMap((o) => [o.y0, o.y1])])].filter((y) => y >= from && y <= to).sort((a, b) => a - b)
  for (let k = 0; k + 1 < cuts.length; k++) {
    const [ya, yb] = [cuts[k]!, cuts[k + 1]!]
    const paint = bandAt((ya + yb) / 2)
    const gaps = openings.filter((o) => o.y0 <= ya + 1e-6 && o.y1 >= yb - 1e-6).sort((a, b) => a.s0 - b.s0)
    let a = f.mid - f.half
    const quad = (a0: number, a1: number) => {
      if (a1 - a0 < 1e-3) return
      sheetFor(s, paint).role(role).use(paint, FRAME).face([onFace(f, a0, ya), onFace(f, a1, ya), onFace(f, a1, yb), onFace(f, a0, yb)], f.n)
    }
    for (const o of gaps) {
      quad(a, o.s0)
      a = o.s1
    }
    quad(a, f.mid + f.half)
  }
  for (const o of openings) {
    // the pane 8 cm back, its reveals
    if (o.glass) panes(s, f, o.s0, o.s1, o.y0, o.y1, -R, o.leaves ?? 1)
    else sheetFor(s, o.paint).role(role).use(o.paint, FRAME).face([onFace(f, o.s0, o.y0, -R), onFace(f, o.s1, o.y0, -R), onFace(f, o.s1, o.y1, -R), onFace(f, o.s0, o.y1, -R)], f.n)
    const rv = o.reveal ?? PAINT.trim
    const sh = sheetFor(s, rv).role(role).use(rv, FRAME)
    sh.face([onFace(f, o.s0, o.y0), onFace(f, o.s0, o.y1), onFace(f, o.s0, o.y1, -R), onFace(f, o.s0, o.y0, -R)], f.t)
    sh.face([onFace(f, o.s1, o.y0), onFace(f, o.s1, o.y1), onFace(f, o.s1, o.y1, -R), onFace(f, o.s1, o.y0, -R)], mul(f.t, -1))
    sh.face([onFace(f, o.s0, o.y1), onFace(f, o.s1, o.y1), onFace(f, o.s1, o.y1, -R), onFace(f, o.s0, o.y1, -R)], DOWN)
    if (o.y0 > f.y0 + 0.2) sh.face([onFace(f, o.s0, o.y0), onFace(f, o.s1, o.y0), onFace(f, o.s1, o.y0, -R), onFace(f, o.s0, o.y0, -R)], UP)
  }
}

/** a box's top (a flat roof) in one paper */
function top(s: Sheets, p: Box, paint: Paint, inset = 0) {
  const yaw = p.yaw ?? 0
  const ex: V3 = [Math.cos(yaw), 0, -Math.sin(yaw)]
  const ez: V3 = [Math.sin(yaw), 0, Math.cos(yaw)]
  const [sx, h, sz] = p.size
  const c = (i: number, j: number) => add(add(add(p.at, ex, i * (sx / 2 - inset)), ez, j * (sz / 2 - inset)), UP, h)
  sheetFor(s, paint).role(p.role).use(paint, FRAME).face([c(-1, -1), c(1, -1), c(1, 1), c(-1, 1)], UP)
}

/** a block's faces in its bands (all but `hidden`, the faces inside the hall), with openings per face, and its top */
function block(s: Sheets, p: Box, bands: Band[], roof: Paint | null, openings: Partial<Record<Side, Opening[]>> = {}, hidden: Side[] = []) {
  for (const side of ['+x', '-x', '+z', '-z'] as Side[]) if (!hidden.includes(side)) wall(s, boxFace(p, side), bands, openings[side] ?? [], p.role)
  if (roof) top(s, p, roof)
}

// ── H1 · the hall, its frieze and parapets ────────────────────────────────────────────────────────────────────────

/** the walls' heights: the plinth, the two girts (a third and two thirds up to the frieze), the frieze's foot */
const PLINTH = 0.5
const GIRT = 0.22
const girtBands = (panel: Paint): Band[] => [
  { top: PLINTH, paint: PAINT.plinth },
  { top: 3.8 - GIRT / 2, paint: panel },
  { top: 3.8 + GIRT / 2, paint: PAINT.band },
  { top: 7.6 - GIRT / 2, paint: panel },
  { top: 7.6 + GIRT / 2, paint: PAINT.band },
  { top: 99, paint: panel },
]

function hall(s: Sheets, p: Box, friezeY0: number) {
  // the walls up to 5 cm into the frieze (6 cm proud of them); their top stays inside the frieze, under the roof
  for (const side of ['+x', '-x', '+z', '-z'] as Side[]) {
    const f = boxFace(p, side)
    wall(s, f, girtBands(side === '+x' || side === '-x' ? PAINT.panelsEnd : PAINT.panels), [], p.role, friezeY0 + 0.05)
  }
}

/** the frieze's members: 18 cm in the wall's plane, 10 deep, their backs 2 cm into its face */
const MEMBER = { w: 0.18, d: 0.1, out: 0.03 }

function frieze(s: Sheets, p: Box, hallHalf: V2, bays: V2) {
  const y0 = p.at[1]
  const y1 = y0 + p.size[1]
  for (const side of ['+x', '-x', '+z', '-z'] as Side[]) {
    const f = boxFace(p, side)
    const end = side === '+x' || side === '-x'
    // the infill, one tile a bay
    const infill = end ? PAINT.friezeEnd : PAINT.frieze
    s.grid.role(p.role).use(infill, FRAME).face([onFace(f, f.mid - f.half, y0), onFace(f, f.mid + f.half, y0), onFace(f, f.mid + f.half, y1), onFace(f, f.mid - f.half, y1)], f.n)
    // the members: a chord along the foot and one along the head, and a V in every bay (from the head's ends, in
    // against the columns, to the foot's middle)
    s.grid.use(PAINT.frame, FRAME)
    const bar = (a: V3, b: V3) => s.grid.bar(a, b, MEMBER.d, MEMBER.w, f.n)
    const lo = y0 + 0.02 + MEMBER.w / 2
    const hi = y1 - 0.02 - MEMBER.w / 2
    bar(onFace(f, f.mid - f.half, lo, MEMBER.out), onFace(f, f.mid + f.half, lo, MEMBER.out))
    bar(onFace(f, f.mid - f.half, hi, MEMBER.out), onFace(f, f.mid + f.half, hi, MEMBER.out))
    const half = end ? hallHalf[1] : hallHalf[0]
    const n = end ? bays[1] : bays[0]
    const bay = (2 * half) / n
    for (let k = 0; k < n; k++) {
      const a = f.mid - half + k * bay
      const foot = onFace(f, a + bay / 2, lo + 0.05, MEMBER.out)
      bar(onFace(f, a + 0.15, hi - 0.05, MEMBER.out), foot)
      bar(onFace(f, a + bay - 0.15, hi - 0.05, MEMBER.out), foot)
    }
  }
  // its rims: the 6 cm strip on top outside the parapets, and the 6 cm underneath outside the walls
  const [hu, hv] = [p.size[0] / 2, p.size[2] / 2]
  const out = hu - hallHalf[0]
  const P = (u: number, v: number, y: number) => at3(u, y, v)
  const ring = (y: number, n: V3) => {
    const sh = s.grid.role(p.role).use(PAINT.frame, FRAME)
    for (const k of [-1, 1]) {
      sh.face([P(-hu, k * hv, y), P(hu, k * hv, y), P(hu, k * (hv - out), y), P(-hu, k * (hv - out), y)], n)
      sh.face([P(k * hu, -hv + out, y), P(k * hu, hv - out, y), P(k * (hu - out), hv - out, y), P(k * (hu - out), -hv + out, y)], n)
    }
  }
  ring(y1, UP)
  ring(y0, DOWN)
}

/** a parapet: red, its top the pale coping; its foot (on the frieze) not drawn */
const parapet = (s: Sheets, p: Box) => plain2(s, p, (n) => (n[1] > 0.9 ? PAINT.coping : n[1] < -0.9 ? null : PAINT.frame))
function plain2(s: Sheets, p: Part, pick: (n: V3, c: V3) => Paint | null) {
  for (const piece of piecesOf(p)) routed(s, piece.geometry, piece.role, pick)
}

// ── H3 · the penthouses ───────────────────────────────────────────────────────────────────────────────────────────

function penthouse(s: Sheets, p: Box) {
  const y1 = p.at[1] + p.size[1]
  const bands: Band[] = [{ top: y1 - 0.35, paint: PAINT.pent }, { top: 99, paint: PAINT.band }]
  // the east one's louvred opening on its east face (w04)
  const openings: Partial<Record<Side, Opening[]>> = p.id === 'penthouse-e' ? { '+x': [{ s0: -4.6, s1: -2.8, y0: p.at[1] + 2.5, y1: p.at[1] + 3.7, paint: PAINT.louvre, reveal: PAINT.pent }] } : {}
  block(s, p, bands, PAINT.pentRoof, openings)
}

// ── E1 · the entrance ─────────────────────────────────────────────────────────────────────────────────────────────

/** the range's front (w01), west to east: a display window, the second awning's window, a door, the TAQUILLA window */
const RANGE_FRONT: Opening[] = [
  { s0: 7.6, s1: 9.6, y0: 0.9, y1: 2.3, paint: PAINT.window, glass: true, leaves: 2 },
  { s0: 10.9, s1: 12.7, y0: 0.95, y1: 2.2, paint: PAINT.window, glass: true, leaves: 2 },
  { s0: 14.6, s1: 15.6, y0: 0.1, y1: 2.2, paint: PAINT.door },
  { s0: 17.5, s1: 19.1, y0: 0.95, y1: 2.2, paint: PAINT.window, glass: true, leaves: 1 },
]
const TAQUILLA = { u: 18.3, y: 3.05, size: [1.3, 0.34] as V2 }

/** a box's front plane v (its −z face, in the hall's frame) */
const frontV = (p: Box) => p.at[0] * V[0] + p.at[2] * V[1] - p.size[2] / 2

function range(s: Sheets, p: Box) {
  const h = p.at[1] + p.size[1]
  block(s, p, [{ top: h - 0.35, paint: PAINT.block }, { top: 99, paint: PAINT.trim }], PAINT.roof, { '-z': RANGE_FRONT }, ['+z'])
  // the TAQUILLA plate over its window (w01): a thin dark plate, its print 4 cm proud of it
  const f = frontV(p)
  const yaw = Math.atan2(-V[0], -V[1])
  const plate: Box = { kind: 'box', id: 'taquilla', group: p.group, role: p.role, at: at3(TAQUILLA.u, TAQUILLA.y - TAQUILLA.size[1] / 2, f - 0.025), size: [TAQUILLA.size[0], TAQUILLA.size[1], 0.05], yaw: p.yaw }
  plain(s, plate, PAINT.mullion)
  const print: Print = { lines: [{ text: 'TAQUILLA', size: 1 }], size: [TAQUILLA.size[0] - 0.06, TAQUILLA.size[1] - 0.06], board: INK.plate, ink: INK.white }
  s.extra.push(printFace({ ...print, at: at3(TAQUILLA.u, TAQUILLA.y, f), yaw, out: 0.05 + 0.04 }))
}

function entry(s: Sheets, p: Box) {
  const h = p.at[1] + p.size[1]
  block(s, p, [{ top: h - 0.4, paint: PAINT.block }, { top: 99, paint: PAINT.trim }], PAINT.roof, {}, ['+z'])
}

/** the glass doors: four leaves in a dark frame on their front, the frame's edges round the sides and top */
function doors(s: Sheets, p: Box) {
  const f = boxFace(p, '-z')
  panes(s, f, f.mid - f.half, f.mid + f.half, f.y0, f.y0 + f.h, 0, 4, 0.08)
  for (const side of ['+x', '-x'] as Side[]) {
    const g = boxFace(p, side)
    s.paper.role('steel').use(PAINT.mullion, FRAME).face([onFace(g, g.mid - g.half, g.y0), onFace(g, g.mid + g.half, g.y0), onFace(g, g.mid + g.half, g.y0 + g.h), onFace(g, g.mid - g.half, g.y0 + g.h)], g.n)
  }
  s.paper.role('steel')
  top(s, { ...p, role: 'steel' }, PAINT.mullion)
}

/** an awning: eight stripes front to back, a valance 25 cm deep along its front and its two cheeks */
const STRIPES = 8
const VALANCE = 0.25

function awning(s: Sheets, p: Canopy) {
  const [c0, c1, c2, c3] = p.corners
  const drop = (q: V3): V3 => [q[0], q[1] - VALANCE, q[2]]
  const outward = norm(sub(c3, c0))
  const n = norm(cross(sub(c1, c0), sub(c3, c0)))
  const up: V3 = n[1] > 0 ? n : mul(n, -1)
  for (let i = 0; i < STRIPES; i++) {
    const paint = i % 2 ? PAINT.awningWhite : PAINT.awningBlue
    const [a, b] = [i / STRIPES, (i + 1) / STRIPES]
    const sh = s.paper.role(p.role).use(paint, FRAME)
    sh.face([lerp(c0, c1, a), lerp(c0, c1, b), lerp(c3, c2, b), lerp(c3, c2, a)], up)
    sh.face([lerp(c3, c2, a), lerp(c3, c2, b), drop(lerp(c3, c2, b)), drop(lerp(c3, c2, a))], [outward[0], 0, outward[2]])
  }
  const along = norm(sub(c1, c0))
  const sh = s.paper.role(p.role).use(PAINT.awningBlue, FRAME)
  sh.face([c0, c3, drop(c3)], mul(along, -1))
  sh.face([c1, c2, drop(c2)], along)
}

/** a board: its box (not its back, on the wall) in the board's paper, and the print 4 cm proud of its face */
function board(s: Sheets, p: Sign) {
  const blue = p.id === 'sign-east'
  const facing: V3 = [Math.sin(p.yaw), 0, Math.cos(p.yaw)]
  for (const piece of piecesOf(p)) routed(s, piece.geometry, piece.role, (n) => (dot(n, facing) < -0.9 ? null : blue ? PAINT.boardBlue : PAINT.board))
  const [w, h] = p.size
  const big = h > 1.2
  const print: Print = {
    lines: [{ text: 'PISTA DE HIELO', size: big ? 0.62 : 0.7 }, { text: 'FUNDIDORA', size: 1 }],
    size: [w - 0.1, h - 0.1],
    board: blue ? PAINT.boardBlue.color : PAINT.board.color,
    ink: blue ? INK.white : INK.navy,
  }
  s.extra.push(printFace({ ...print, at: p.at, yaw: p.yaw, out: SIGN_DEPTH + 0.04 }))
}

// ── G1 · the grounds and the machinery ────────────────────────────────────────────────────────────────────────────

function shed(s: Sheets, p: Box) {
  const h = p.at[1] + p.size[1]
  // its steel door on the south face (w03)
  const c = p.at[0] * U[0] + p.at[2] * U[1]
  const door: Opening = { s0: c - 0.5, s1: c + 0.5, y0: 0.1, y1: 2.2, paint: PAINT.shedDoor }
  block(s, p, [{ top: h - 0.25, paint: PAINT.block }, { top: 99, paint: PAINT.trim }], PAINT.roof, { '+z': [door] }, ['-z'])
}

/** the old motor's extras (w01), all resting on the drum or the plinth: the flywheel at its west end (its rim 2 cm into
 *  the plinth, its face 10 cm into the drum's end) on a stub shaft, two cylinders standing in the drum's top with caps,
 *  the pipe arching between them, two hoops round the drum */
function motor(s: Sheets, p: Vessel) {
  plain(s, p, PAINT.motor, false)
  const [ax, , az] = p.axis ?? [0, 1, 0]
  const u0 = p.at[0] * U[0] + p.at[2] * U[1]
  const v0 = p.at[0] * V[0] + p.at[2] * V[1]
  const r = p.profile[1]![0]
  const L = p.profile[2]![1]
  const cy = p.at[1]
  const foot = cy - r
  const along = new THREE.Vector3(ax, 0, az).normalize()
  const lay = (g: THREE.BufferGeometry, u: number, y: number, horizontal: boolean, paint: Paint) => {
    if (horizontal) g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along))
    const [x, , z] = at3(u, 0, v0)
    g.translate(x, y, z)
    routed(s, g, p.role, () => paint)
  }
  const R1 = 1.1
  lay(new THREE.CylinderGeometry(R1, R1, 0.35, 20), u0 - 0.075, foot + R1 - 0.02, true, PAINT.iron)
  lay(new THREE.CylinderGeometry(0.16, 0.16, 0.7, 8), u0 - 0.5, foot + R1 - 0.02, true, PAINT.iron)
  for (const k of [0.12, 0.88]) lay(new THREE.CylinderGeometry(r + 0.05, r + 0.05, 0.14, 12, 1, true), u0 + k * L, cy, true, PAINT.iron)
  const cyl = [u0 + 0.32 * L, u0 + 0.68 * L]
  const capTop = cy + r + 0.72
  for (const u of cyl) {
    // from 25 cm down in the drum's top up 10 cm into its cap
    const [yb, yt] = [cy + r - 0.25, capTop - 0.1]
    lay(new THREE.CylinderGeometry(0.36, 0.36, yt - yb, 10), u, (yb + yt) / 2, false, PAINT.motor)
    lay(new THREE.CylinderGeometry(0.44, 0.44, 0.14, 10), u, capTop - 0.07, false, PAINT.iron)
  }
  // the pipe: up from each cap, across between them
  const pr = 0.09
  const rise = capTop + 0.35
  const pts: [number, number][] = [[cyl[0]!, capTop - 0.02], [cyl[0]!, rise], [cyl[1]!, rise], [cyl[1]!, capTop - 0.02]]
  for (let i = 1; i < pts.length; i++) {
    const [ua, ya] = pts[i - 1]!
    const [ub, yb] = pts[i]!
    const a = new THREE.Vector3(...at3(ua, ya, v0))
    const b = new THREE.Vector3(...at3(ub, yb, v0))
    const g = new THREE.CylinderGeometry(pr, pr, a.distanceTo(b), 8, 1, true)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()))
    g.translate(...a.clone().add(b).multiplyScalar(0.5).toArray())
    routed(s, g, p.role, () => PAINT.iron)
  }
  for (const [u, y] of pts.slice(1, 3)) {
    const g = new THREE.SphereGeometry(pr, 8, 4)
    const [x, , z] = at3(u, 0, v0)
    routed(s, g.translate(x, y, z), p.role, () => PAINT.iron)
  }
}

function deck(s: Sheets, p: Deck) {
  if (p.id === 'apron') {
    for (const piece of piecesOf(p)) {
      s.ground.role(piece.role).use(PAINT.paving, FRAME)
      for (const [a, b, c] of trisOf(piece.geometry)) {
        const n = cross(sub(b, a), sub(c, a))
        if (len(n) > 1e-9 && n[1] / len(n) > -0.9) s.ground.tri(a, b, c)
      }
    }
    return void s.ground.role(p.role)
  }
  // the flat roof: its top only (its edges lie against the parapets, its underside on the frieze)
  for (const piece of piecesOf(p)) routed(s, piece.geometry, piece.role, (n) => (n[1] > 0.9 ? PAINT.roof : null))
}

// ── the parts ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** what the frieze needs to know about the hall: its half-length and half-width, and its bays along and across */
export interface HallInfo { half: V2; bays: V2; friezeY0: number }

function box(s: Sheets, p: Box, info: HallInfo) {
  const id = p.id
  if (id === 'hall') return hall(s, p, info.friezeY0)
  if (id === 'hall-frieze') return frieze(s, p, info.half, info.bays)
  if (id.startsWith('hall-parapet')) return parapet(s, p)
  if (id.startsWith('penthouse')) return penthouse(s, p)
  if (id === 'range') return range(s, p)
  if (id === 'entry') return entry(s, p)
  if (id === 'entry-doors') return doors(s, p)
  if (id.startsWith('shed')) return shed(s, p)
  if (id === 'motor-plinth') return plain(s, p, PAINT.concrete)
  plain(s, p, PAINT.block)
}

function style(s: Sheets, p: Part, info: HallInfo) {
  switch (p.kind) {
    case 'box':
      return box(s, p, info)
    case 'beam':
      return plain(s, p, PAINT.frame)
    case 'deck':
      return deck(s, p)
    case 'vessel':
      return p.id === 'motor' ? motor(s, p) : plain(s, p, PAINT.steel)
    case 'pipe':
      return plain(s, p, PAINT.steel, false)
    case 'canopy':
      return awning(s, p)
    case 'sign':
      return board(s, p)
    default:
      return plain(s, p, PAINT.block)
  }
}

/** lay one part (PARTS[index]) onto the sheets, every face tagged with the part's index and its role */
export function stylePart(s: Sheets, p: Part, index: number, info: HallInfo) {
  for (const sh of [s.paper, s.grid, s.glass, s.ground]) sh.tag(index, p.role)
  const extras = s.extra.length
  style(s, p, info)
  for (const m of s.extra.slice(extras)) tagPart(m.geometry, index, ROLES.indexOf(p.role))
}
