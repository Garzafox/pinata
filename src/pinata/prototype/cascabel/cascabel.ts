// PROTOTYPE — la cascabel, the piñata western diamondback rattlesnake, built procedurally once along a straight spine,
// then posed by a chain of bones (the first animal with no legs).
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a long tube (a chain of round cones with a radius profile:
//             a thin neck behind the head, thickest ~40% along, tapering to a short tail stalk) whose cross-section is a
//             loaf (the belly flattened, cut flat on the ground at y = 0, the back round), a flat-topped spade head
//             blended onto its front (an extruded rounded planform, widest at the jaw hinge, a blunt snout, the sides
//             bulged), heavy flat brow ridges over the eyes, and the rattle: a stack of beaded lobes, flattened side to
//             side, shrinking toward the tip. Eye sockets, comma nostrils, heat pits, a notch at the lips' front (the
//             tongue's) and an upper-lip bead are carved / added on the plain field.
//             Cascabel space: +x forward (the snout; the rest mesh lies straight along x), +y up (belly on y = 0), +z its
//             left. Fox units.
//   jaw     — the tortuga's / tiburón's recipe for a wide gape: the lower jaw (everything of the head under the mouth's
//             cut, in front of the hinge) meshed as a solid of its own on the jaw bone, hinged at the mouth's corners;
//             closed the seam is the mouth's line, open the cut faces are the palate and the floor (pale pink, a plum
//             throat, a tongue sheath), membranes close the corners only. Two long fangs lie folded back inside the upper
//             jaw and swing forward and down as it opens; a forked tongue slides out through the notch (both their own
//             small meshes, placed by the stage).
//   paper   — the head on the tile planes and a region grid (face mask, lip scales); the body and tail in paper rows
//             running ROUND the tube (tileMaterial's `frame`), each tile one scale, its colour looked up per tile from a
//             pattern table (row along the spine × column round it; see CascabelStage's snakePaper), so the diamond chain
//             and the flank blotches are stepped tile by tile in the body's own frame and the tail rings sit on whole rows.
//   skin    — a spine chain of SPINE bones from the neck to the tail, plus the head, the jaw and the rattle; weights by
//             position along the (straight) rest spine, blended across each joint.
//   design  — the user's pick of round 1: the slim 'Alebrije' body and wedge head, made longer, in the 'Diamante' paint
//             (ochre, magenta diamonds ringed in cream, dark flank blotches, a dark mask through the eye).
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import { RAT_BLOBS, RAT_FACE, RAT_PIVOT, RAT_SIDE, RAT_TOP, type Rata, buildRata } from './rata'
import * as THREE from 'three'

/** Paper tile size — the fox's paper. */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size. */
const MESH_H = 0.011
/** The body's simplification: about half a mesher cell, the normals weighing 3; the paper rows' frame and the ink weighed
 * so the head/body hand-over and the inked features hold. */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.0055, weights: { normal: 3, ink: 10, tileFrame: 2, shade: 4 } }

// ── vectors ─────────────────────────────────────────────────────────────────
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const norm = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const tangent = (a: V3, n: V3) => sub(a, mul(n, dot(a, n)))
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
/** a piecewise-linear table [x, y] (x ascending), held past its ends */
const lerpTable = (t: [number, number][], x: number) => {
  if (x <= t[0]![0]) return t[0]![1]
  for (let i = 1; i < t.length; i++) {
    const [x1, y1] = t[i]!
    const [x0, y0] = t[i - 1]!
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0 || 1)
  }
  return t[t.length - 1]![1]
}
const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/** corner cutting (Chaikin), closed */
const chaikin = (pts: [number, number][], passes: number) => {
  let p = pts
  for (let i = 0; i < passes; i++) {
    const out: [number, number][] = []
    for (let j = 0; j < p.length; j++) {
      const a = p[j]!
      const b = p[(j + 1) % p.length]!
      out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75])
    }
    p = out
  }
  return p
}

/** signed distance to a closed polygon (iq's), − inside */
function polyDist(poly: [number, number][], x: number, y: number) {
  let d = (x - poly[0]![0]) ** 2 + (y - poly[0]![1]) ** 2
  let s = 1
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i++) {
    const [vix, viy] = poly[i]!
    const [vjx, vjy] = poly[j]!
    const ex = vjx - vix
    const ey = vjy - viy
    const wx = x - vix
    const wy = y - viy
    const k = Math.min(1, Math.max(0, (wx * ex + wy * ey) / (ex * ex + ey * ey || 1)))
    const bx = wx - ex * k
    const by = wy - ey * k
    d = Math.min(d, bx * bx + by * by)
    const c1 = y >= viy
    const c2 = y < vjy
    const c3 = ex * wy > ey * wx
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s
  }
  return s * Math.sqrt(d)
}

// ── design ──────────────────────────────────────────────────────────────────
interface Design {
  /** nose tip → rattle tip, along the rest spine */
  length: number
  /**
   * The head: length, width at the jaw hinge, height at the back and at the snout; `plan` its outline from above (x as a
   * fraction of the length from the head's middle, z as a fraction of the half width), the right side from the back of
   * the skull to the snout's tip on the middle line; `bulge` rounds the sides (narrower toward the top and the jaw).
   */
  head: { len: number; wide: number; tall: number; snoutTall: number; plan: [number, number][]; bulge: number }
  /** the brow ridges: size (× the default) */
  brow: number
  /** the body's radius along the paper frame (u: 0 at the neck, 1 at the tail's end) */
  radius: [number, number][]
  /** the cross-section's width over its height */
  wide: number
  /** the rattle: lobes and their size (× the default) */
  rattle: { lobes: number; scale: number }
  /** the tail rings (each three tile rows) */
  rings: number
}

/** The cascabel: round 1's slim 'Alebrije' body and narrow wedge head (its girth and head kept as they were), the body
 * made ~23% longer (nose to rattle 3.75 → 4.44; the neck-to-rattle tube 3.00 → 3.69, the girth profile unchanged), in
 * the classic diamondback's paint (see PALETTE and patternAt). */
const DESIGN: Design = {
  length: 4.44,
  head: {
    len: 0.45,
    wide: 0.315,
    tall: 0.172,
    snoutTall: 0.117,
    bulge: 0.18,
    plan: [
      [-0.52, 0],
      [-0.5, 0.55],
      [-0.42, 0.9],
      [-0.3, 1.0],
      [-0.12, 0.95],
      [0.12, 0.76],
      [0.32, 0.56],
      [0.46, 0.42],
      [0.53, 0.24],
      [0.55, 0],
    ],
  },
  brow: 0.9,
  // (the profile is along u, so the longer body keeps the same girth, only its neck and tail stretch a little)
  radius: [
    [0, 0.094],
    [0.08, 0.105],
    [0.28, 0.158],
    [0.44, 0.177],
    [0.6, 0.167],
    [0.78, 0.124],
    [0.91, 0.08],
    [1, 0.052],
  ],
  wide: 1.06,
  rattle: { lobes: 7, scale: 1.12 },
  rings: 5,
}

/** the cross-section, a loaf: `wide` × r to each side, VERT × r over the axis, VERT × FLAT × r under it (then cut
 * flat at y = 0); the axis sits CY × VERT × r above the ground */
const VERT = 0.88
const CY = 0.8
const FLAT = 0.9
const BELLY_K = 0.035
/** the rattle's lobes: half length, half height, half width (× scale × a shrink per lobe), spacing, first lobe's gap */
const LOBE = { r: [0.027, 0.052, 0.042] as V3, step: 0.036, shrink: 0.05, gap: 0.014, k: 0.006, kRoot: 0.018 }

/** Where things are along the rest spine (x), for a design. */
interface Layout {
  D: Design
  /** the nose tip, the head's centre (its bottom on the ground), the frame's start (the head's back: paper rows behind
   * it), the tail's end (the rattle's root), the rattle's tip */
  nose: number
  HC: V3
  X0: number
  xT: number
  tip: number
  /** the head's half height; the mouth's cut (head-local y) at the front, its rise toward the corners; the hinge
   * (head-local x: the mouth's corners, the jaw's back face) */
  cut0: number
  rise: number
  hinge: number
  /** the eye (head-local x, y) */
  eye: [number, number]
}

function layout(D: Design): Layout {
  const L = D.head.len
  const nose = D.length / 2
  const HC: V3 = [nose - 0.54 * L, D.head.tall / 2, 0]
  const X0 = HC[0] - 0.5 * L
  const rattleLen = LOBE.gap + (D.rattle.lobes - 1) * LOBE.step * D.rattle.scale + LOBE.r[0] * D.rattle.scale
  const tip = -D.length / 2
  return {
    D,
    nose,
    HC,
    X0,
    xT: tip + rattleLen,
    tip,
    cut0: -0.2 * D.head.tall,
    rise: 0.012,
    hinge: -0.3 * L,
    eye: [0.1 * L, 0.17 * D.head.tall],
  }
}

/** the body's radius at x (rest) */
const radiusAt = (Y: Layout, x: number) => lerpTable(Y.D.radius, Math.min(1, Math.max(0, (Y.X0 - x) / (Y.X0 - Y.xT))))
/** the spine's axis height at x (rest) */
const axisAt = (Y: Layout, x: number) => CY * VERT * radiusAt(Y, x)
/** the mouth's cut (head-local y) at head-local x: nearly level, rising a little toward the corners (no grin) */
const cutAt = (Y: Layout, lx: number) => Y.cut0 + Y.rise * smooth(Y.eye[0], Y.hinge, lx)

// ── parts ───────────────────────────────────────────────────────────────────
/** The body: the tube with a loaf cross-section and a flat belly on the ground. */
function bodyPart(Y: Layout): Part {
  // (a cone every ~0.07 along the spine, the body's length over 54)
  const n = 54
  const x0 = Y.X0 + 0.1
  const pts: V3[] = []
  const radii: number[] = []
  for (let i = 0; i <= n; i++) {
    const x = x0 - ((x0 - Y.xT) * i) / n
    const r = radiusAt(Y, x)
    pts.push([x, CY * VERT * r, 0])
    radii.push(r)
  }
  const t = tube('body', pts, radii, 0, [0, 1, 0])
  const W = Y.D.wide
  const scale = Math.min(VERT * FLAT, 1 / W)
  return {
    ...t,
    br: t.br * W,
    dist(x, y, z) {
      const c = axisAt(Y, x)
      const yy = c + (y - c) / (y < c ? VERT * FLAT : VERT)
      const d = t.dist(x, yy, z / W) * scale
      return -smin(-d, y, BELLY_K)
    },
  }
}

/** The head: an extruded rounded planform (widest at the hinge, a blunt snout), flat on top, the top dropping toward the
 * snout, the sides bulged. In head-local coordinates about HC. */
function headPart(Y: Layout): Part {
  const H = Y.D.head
  const L = H.len
  const right = H.plan.map(([x, z]) => [x * L, (z * H.wide) / 2] as [number, number])
  const left = right
    .slice(1, -1)
    .reverse()
    .map(([x, z]) => [x, -z] as [number, number])
  const poly = chaikin([...right, ...left], 3)
  const half = H.tall / 2
  const R = 0.55 * half
  const top = (x: number) => headTop(Y, x)
  const bot = (x: number) => -half + 0.016 * smooth(0.15 * L, 0.54 * L, x) + 0.02 * smooth(0.4 * L, 0.56 * L, x) ** 2
  const C = Y.HC
  return {
    name: 'head',
    k: 0.07,
    bc: C,
    br: 0.6 * L + 0.06,
    dist(x, y, z) {
      const lx = x - C[0]
      const ly = y - C[1]
      const lz = z - C[2]
      const t = top(lx)
      const b = bot(lx)
      const mid = (t + b) / 2
      const hh = (t - b) / 2
      const q = Math.min(1, Math.abs(ly - mid) / hh)
      const zq = lz / (1 - H.bulge * q * q)
      const d2 = polyDist(poly, lx, zq) + R
      const dy = Math.abs(ly - mid) - hh + R
      return (Math.hypot(Math.max(d2, 0), Math.max(dy, 0)) + Math.min(Math.max(d2, dy), 0) - R) * (1 - H.bulge * 0.5)
    },
    info(_x, _y, _z, out) {
      out.t = 0
      out.a = 0
      out.r = 0
    },
  }
}

/** the head's top at head-local x (as headPart) */
const headTop = (Y: Layout, lx: number) => {
  const H = Y.D.head
  // (and rounding down over the snout's tip, so the front is a blunt dome, not a wall)
  return H.tall / 2 - (H.tall - H.snoutTall) * smooth(0, 0.54 * H.len, lx) - 0.03 * smooth(0.36 * H.len, 0.56 * H.len, lx) ** 2
}

function bodyParts(Y: Layout): { parts: Part[]; lobes: Part[] } {
  const parts: Part[] = [bodyPart(Y), headPart(Y)]
  // the brows: flat ridges over the eyes, their outer edge standing out past the side of the head (a hood)
  const H = Y.D.head
  const b = Y.D.brow
  for (const side of [1, -1]) {
    const x = Y.HC[0] + Y.eye[0] - 0.004
    const y = Y.HC[1] + headTop(Y, Y.eye[0] - 0.004) - 0.022 * b
    const w = (H.wide / 2) * lerpTable(
      H.plan.map(([px, pz]) => [px * H.len, pz] as [number, number]),
      Y.eye[0],
    )
    // (its long axis tipped down the snout's slope, so its front end doesn't stand up as a horn where the top drops)
    const dl = 0.01
    const slope = Math.atan2(headTop(Y, Y.eye[0] + dl) - headTop(Y, Y.eye[0] - dl), 2 * dl)
    const ax: V3 = [Math.cos(slope), Math.sin(slope), 0]
    const ay: V3 = [-Math.sin(slope), Math.cos(slope), 0]
    parts.push(ellipsoid('brow', [x, y, side * (w - 0.03 * b)], [0.07 * b, 0.02 * b, 0.04 * b], 0.024, [ax, ay, [0, 0, 1]]))
  }
  // the rattle: beaded lobes, flattened side to side, each smaller than the last
  const lobes: Part[] = []
  const S = Y.D.rattle.scale
  const cy = Math.max(axisAt(Y, Y.xT), LOBE.r[1] * S)
  for (let i = 0; i < Y.D.rattle.lobes; i++) {
    const k = (1 - LOBE.shrink * i) * S
    const x = Y.xT - LOBE.gap - i * LOBE.step * S
    lobes.push(ellipsoid('rattle', [x, cy - (1 - k / S) * LOBE.r[1] * S * 0.35, 0], mul(LOBE.r, k), i === 0 ? LOBE.kRoot : LOBE.k))
  }
  parts.push(...lobes)
  return { parts, lobes }
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['back', 'diamond', 'outline', 'belly', 'ringDark', 'ringLight', 'rattle', 'mask', 'pale', 'lip'] as const
export type Region = (typeof REGIONS)[number]

/** The paper colours (sRGB): the classic diamondback's (round 1's 'Diamante' paint): warm ochre sand, magenta diamonds
 * ringed in cream, dark flank blotches (the mask's brown), a cream belly, black-and-cream tail rings, a honey rattle. */
export const PALETTE: Record<Region, Rgb> = {
  back: [0xe2, 0xa4, 0x48],
  diamond: [0xc8, 0x1e, 0x6a],
  outline: [0xfc, 0xf0, 0xcf],
  belly: [0xf9, 0xe8, 0xbe],
  ringDark: [0x24, 0x1a, 0x26],
  ringLight: [0xfc, 0xf6, 0xe6],
  rattle: [0xea, 0xbe, 0x6c],
  mask: [0x6a, 0x2a, 0x1c],
  pale: [0xfc, 0xf0, 0xcf],
  lip: [0xf4, 0xd8, 0x9c],
}
/** regions without paper: the rattle (plain honey, its creases shaded) */
export const BARE_REGIONS: Region[] = ['rattle']
export const CASCABEL_PAPER: Paper = {
  colors: REGIONS.map((r) => PALETTE[r]),
  tileW: TILE_W,
  tileH: TILE_H,
  vox: VOX,
}
const RI = (r: Region) => REGIONS.indexOf(r)

/**
 * The body's paper rows: the pattern table. Rows run round the tube, TILE_H long along the rest spine from the frame's
 * start (row 0 at X0); a row has `n` tiles round it (the cross-section's perimeter over TILE_W), every other row shifted
 * half a tile (a brick bond, like scales). Each tile's colour is decided here at its centre (s along, a round from the
 * top), so a band's edge is always a tile's edge. The stage reads it per tile (see snakePaper in CascabelStage).
 */
export interface SnakeTable {
  /** COLS × rows bytes: the region per (column, row); column COLS − 1 holds the row's tile count */
  data: Uint8Array
  rows: number
}
export const TABLE_COLS = 64
/** a row's brick shift (in tiles), as the stage's shader lays it */
export const rowShift = (row: number) => 0.5 * (row % 2)
/** the tile angle round the tube: 0 on top, + toward its left (z), ±π under the belly */
const colAngle = (c: number, n: number, row: number) => ((c + 0.5 - rowShift(row)) / n - 0.5) * 2 * Math.PI
/** under the belly from this angle round (rad) */
const BELLY_A = 2.2

/** the cross-section's half perimeter measure: its radius as a circle of the same perimeter */
const perimR = (Y: Layout, r: number) => {
  const A = Y.D.wide * r
  const B = ((VERT + VERT * FLAT) / 2) * r
  return Math.sqrt((A * A + B * B) / 2)
}

/** the diamonds' spacing, tip to tip, at the thickest (round 1's Diamante had 0.44 on a 0.226 girth; kept in proportion
 * to this slimmer one, a little over, so they stay big) */
const DIAMOND = 0.36

function snakeTable(Y: Layout): SnakeTable {
  const S = Y.X0 - Y.xT
  const rows = Math.ceil(S / TILE_H) + 1
  const data = new Uint8Array(TABLE_COLS * rows)
  const ringRows = Y.D.rings * 3
  const ringStart = rows - 1 - ringRows
  const rMax = Math.max(...Y.D.radius.map((q) => q[1]))
  // the diamonds' phase along the body: their spacing grows with the girth (DIAMOND at the thickest; an absolute length,
  // so the longer body carries more diamonds, not bigger ones)
  const phase: number[] = [0]
  for (let r = 1; r < rows; r++) {
    const x = Y.X0 - (r - 0.5) * TILE_H
    const P = DIAMOND * (0.5 + (0.5 * radiusAt(Y, x)) / rMax)
    phase.push(phase[r - 1]! + TILE_H / P)
  }
  for (let row = 0; row < rows; row++) {
    const s = (row + 0.5) * TILE_H
    const x = Y.X0 - s
    const R = perimR(Y, radiusAt(Y, x))
    const n = Math.max(6, Math.min(TABLE_COLS - 2, Math.round((2 * Math.PI * R) / TILE_W)))
    data[row * TABLE_COLS + TABLE_COLS - 1] = n
    for (let c = 0; c < n; c++) {
      const a = colAngle(c, n, row)
      data[row * TABLE_COLS + c] = RI(patternAt(Y, row, s, a, R, ringStart, phase))
    }
  }
  return { data, rows }
}

/** The region of the body's tile at row `row` (s along from the neck), angle `a` round the tube (radius R). */
function patternAt(Y: Layout, row: number, s: number, a: number, R: number, ringStart: number, phase: number[]): Region {
  // the tail rings, from the rattle back: black next to the rattle, then cream, three rows each (whole rows)
  if (row >= ringStart) {
    const j = Math.floor((row - ringStart) / 3)
    return (Y.D.rings - 1 - j) % 2 === 0 ? 'ringDark' : 'ringLight'
  }
  if (Math.abs(a) > BELLY_A) return 'belly'
  const v = Math.abs(a) * R
  const S0 = 0.1
  const end = ringStart * TILE_H - 0.04
  if (s < S0 || s > end) return 'back'
  // a chain of diamonds along the back, touching tip to tip, each ringed in cream (two rows and more)
  const p0 = phase[Math.round(S0 / TILE_H)] ?? 0
  const ph = (phase[row] ?? 0) - p0
  const P = TILE_H / (((phase[row + 1] ?? ph + 0.1) - (phase[row] ?? ph)) || 0.1)
  const u = (ph - Math.floor(ph) - 0.5) * P
  const hu = P / 2
  const hv = Math.max(1.3 * R, 0.15)
  const m = Math.abs(u) / hu + v / hv
  if (m < 0.64) return 'diamond'
  if (m < 1.0) return 'outline'
  // a row of small dark blotches low on the flanks, between the diamonds
  const side = Math.abs(a)
  if (side > 1.45 && side < 1.95 && Math.abs(Math.abs(u) - hu) < hu * 0.34) return 'mask'
  return 'back'
}

/** The head's region at a point (world): the face mask (a dark band through the eye to over the mouth's corner, pale
 * stripes above and below it), pale lip scales on the jaw's side, a cream chin and throat, the head's colour on top. */
function headRegion(Y: Layout, p: V3): Region {
  const lx = p[0] - Y.HC[0]
  const ly = p[1] - Y.HC[1]
  const lz = Math.abs(p[2] - Y.HC[2])
  const c = cutAt(Y, lx)
  // under the head: the chin and the jaw's underside, cream
  if (ly < c - 0.032 || p[1] < 0.025) return 'belly'
  // the lower lip's scales (the jaw's side, under the mouth's line)
  if (ly < c) return 'lip'
  const [ex, ey] = Y.eye
  // the dark band: through the eye, sloping down behind it to over the mouth's corner; a pale stripe over it and one
  // under it (down to the corner)
  const slope = (ey - (cutAt(Y, Y.hinge) + 0.045)) / (ex - Y.hinge)
  const u = ly - (ey + slope * (lx - ex))
  const side = lz > 0.6 * (Y.D.head.wide / 2) * (1 - 0.3 * Math.max(0, lx / Y.D.head.len))
  if (side && lx < ex + 0.05 && ly < headTop(Y, lx) - 0.014) {
    if (Math.abs(u) < 0.025) return 'mask'
    if (u > 0 && u < 0.048 && lx < ex - 0.03) return 'pale'
  }
  return 'back'
}

// ── bones ───────────────────────────────────────────────────────────────────
/** spine bones, from the neck to the tail (27 on the longer body: each bone as long as round 1's 22 on the shorter) */
export const SPINE = 27
/** root · head · jaw · rattle · spine0 … spine(SPINE − 1) */
export const BONES = ['root', 'head', 'jaw', 'rattle', ...Array.from({ length: SPINE }, (_, i) => `spine${i}`)]
export const ROOT_BONE = 0
export const HEAD_BONE = 1
export const JAW_BONE = 2
export const RATTLE_BONE = 3
export const SPINE0 = 4
export const BONE_PARENT: number[] = [-1, SPINE0, HEAD_BONE, SPINE0 + SPINE - 1, ...Array.from({ length: SPINE }, (_, i) => (i === 0 ? ROOT_BONE : SPINE0 + i - 1))]

/** The rest spine: each bone's pivot, and the chain the poses lay (spine0 … spine(SPINE − 1), then the rattle's pivot). */
export interface Spine {
  pivots: V3[]
  /** the chain's rest points and their arc length from spine0 */
  chain: V3[]
  s: number[]
  /** the chain's whole length */
  length: number
}

function spineOf(Y: Layout): Spine {
  const xh = Y.X0 + 0.02
  const x0 = xh - 0.1
  const xr = Y.xT - 0.004
  const xl = Y.xT + 0.045
  const pivots: V3[] = BONES.map(() => [0, 0, 0] as V3)
  const at = (x: number): V3 => [x, axisAt(Y, x), 0]
  pivots[HEAD_BONE] = at(xh)
  pivots[JAW_BONE] = add(Y.HC, [Y.hinge, cutAt(Y, Y.hinge), 0])
  pivots[RATTLE_BONE] = at(xr)
  const chain: V3[] = []
  for (let i = 0; i < SPINE; i++) {
    const p = at(x0 - ((x0 - xl) * i) / (SPINE - 1))
    pivots[SPINE0 + i] = p
    chain.push(p)
  }
  chain.push(at(xr))
  const s = [0]
  for (let i = 1; i < chain.length; i++) s.push(s[i - 1]! + Math.hypot(...sub(chain[i]!, chain[i - 1]!)))
  return { pivots, chain, s, length: s[s.length - 1]! }
}

/** how much of the head's weight the jaw takes: the jaw solid (1 in front of its back face, blended over `bend`), and a
 * share of the throat behind it that stretches with the opening jaw (the tortuga's THROAT) */
const JAW = { bend: 0.045, fillet: 0.016 }
const THROAT = { len: 0.14, depth: 0.05 }

/** Bone weights at a rest-pose point on the body (the head solid, the neck, the tail) or on the jaw solid. */
function skinner(Y: Layout, sp: Spine, part: 'body' | 'jaw') {
  const w = new Float64Array(BONES.length)
  const xs = sp.chain.map((p) => p[0])
  const xh = sp.pivots[HEAD_BONE]![0]
  const xr = sp.pivots[RATTLE_BONE]![0]
  return (p: V3): Float64Array => {
    w.fill(0)
    const x = p[0]
    if (x <= xr + 0.01) {
      // the rattle, rigid, its root blended into the last spine bone
      const k = smooth(xr + 0.01, xr - 0.012, x)
      w[RATTLE_BONE] = k
      w[SPINE0 + SPINE - 1] = 1 - k
    } else if (x >= xs[0]!) {
      // the neck in front of spine0, into the head
      const k = smooth(xh - 0.06, xh + 0.05, x)
      w[HEAD_BONE] = k
      w[SPINE0] = 1 - k
    } else {
      // bone i owns the segment behind its pivot; each joint shared half and half, easing over half a segment
      let i = 0
      while (i < SPINE - 1 && x < xs[i + 1]!) i++
      const x0 = xs[i]!
      const x1 = xs[i + 1] ?? xr
      const u = (x0 - x) / (x0 - x1 || 1)
      const front = i === 0 ? 0 : 0.5 * (1 - smooth(0, 0.5, u))
      const back = i === SPINE - 1 ? 0 : 0.5 * smooth(0.5, 1, u)
      w[SPINE0 + i] = 1 - front - back
      if (i > 0) w[SPINE0 + i - 1] = front
      if (i < SPINE - 1) w[SPINE0 + i + 1] = back
    }
    // the jaw's share of the head's weight
    const lx = x - Y.HC[0]
    const ly = p[1] - Y.HC[1]
    const under = cutAt(Y, lx) - ly
    const front = lx - Y.hinge
    let j = 0
    if (part === 'jaw') j = Math.max(smooth(0, JAW.bend, front), smooth(0, THROAT.depth, under))
    else j = smooth(-THROAT.len, 0, front) * smooth(0, THROAT.depth, under) * (front < 0.004 ? 1 : 0)
    if (j > 0) {
      const hb = w[HEAD_BONE]!
      w[JAW_BONE] = hb * j
      w[HEAD_BONE] = hb * (1 - j)
    }
    return w
  }
}

/** The four biggest weights, renormalised, as skinIndex / skinWeight. */
function addSkin(geo: THREE.BufferGeometry, weights: (p: V3, v: number) => Float64Array) {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const idx = new Uint16Array(pos.count * 4)
  const wt = new Float32Array(pos.count * 4)
  const order = BONES.map((_, i) => i)
  for (let v = 0; v < pos.count; v++) {
    const w = weights([pos.getX(v), pos.getY(v), pos.getZ(v)], v)
    order.sort((a, b) => w[b]! - w[a]!)
    let s = 0
    for (let j = 0; j < 4; j++) s += w[order[j]!]!
    for (let j = 0; j < 4; j++) {
      idx[v * 4 + j] = order[j]!
      wt[v * 4 + j] = w[order[j]!]! / (s || 1)
    }
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4))
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wt, 4))
}

const dominant = (w: Float64Array) => {
  let best = 0
  for (let i = 1; i < w.length; i++) if (w[i]! > w[best]!) best = i
  return best
}

// ── face ────────────────────────────────────────────────────────────────────
/** how deep the eye sits in its socket; the socket's sphere centre out from the surface and its radius (× eye scale) */
const EYE_SINK = 0.03
const SOCKET_OUT = 0.035
const SOCKET_R = 0.08
/** the eyes turn this far forward from the surface's normal, so both show head-on */
const EYE_TURN = 0.42
/** the nostrils: commas at the snout's front corners, a round head and a slimmer tail sweeping back */
const NOSTRIL_HEAD: V3 = [0.0085, 0.0062, 0.0075]
const NOSTRIL_TAIL: V3 = [0.012, 0.0036, 0.0055]
/** the heat pits: a round pit between the eye and the nostril */
const PIT: V3 = [0.0095, 0.0082, 0.009]
/** the notch at the lips' front the tongue slides through */
const NOTCH: V3 = [0.012, 0.0072, 0.0105]
/** the upper lip's bead: a soft ridge just over the mouth's cut (head-local: height over the cut, width, height) */
const BEAD = { over: 0.0095, w: 0.0075, h: 0.0035 }
const CARVE_SHADE = { dark: 0.45, depth: 0.01 }

/** the ink: the mouth's line where ink < 0.0028 (a plum line, a darker core), the nostrils and pits (near black
 * deepest), the lining's edge, the palate / floor's pale pink, the tongue's sheath, then the throat's ramp to plum */
const INK = { clear: 0.05, floor: -0.035, rim: -0.012, pale: -0.1, sheath: -0.32, throat: -1.0 }
const RIM_DARK = 0.024
const THROAT_RAMP: Rgb[] = Array.from({ length: 32 }, (_, i) => {
  const k = i / 31
  const a = [0xd8, 0x80, 0x94]
  const b = [0x36, 0x0a, 0x1e]
  return [0, 1, 2].map((j) => Math.round(a[j]! + (b[j]! - a[j]!) * k ** 0.8)) as Rgb
})
const mouthInk = (pale: Rgb, sheath: Rgb): Ink => [
  { below: 0.0028, color: [0x4e, 0x1c, 0x34] },
  { below: -0.006, color: [0x26, 0x10, 0x1e] },
  { below: -0.02, color: [0x0c, 0x04, 0x07] },
  { below: -0.04, color: [0xb0, 0x50, 0x6a] },
  { below: -0.09, color: pale },
  { below: -0.3, color: sheath },
  ...THROAT_RAMP.map((color, i) => ({ below: -0.34 - (0.66 * i) / (THROAT_RAMP.length - 1), color })),
]
/** the head's ink: its cut face is the palate, facing down away from the lights: lifted past white so it reads pink */
export const HEAD_INK = mouthInk([372, 268, 280], [0xd8, 0x5a, 0x7c])
/** the lower jaw's: the floor's pale pink, the tongue's sheath a deeper pink */
export const JAW_INK = mouthInk([0xf8, 0xcc, 0xcc], [0xc8, 0x4a, 0x6a])

/** the fangs: long white curved cones rooted at the front of the upper jaw (head-local x back from the nose, z out from
 * the middle), lying folded back along the palate inside the head, swinging forward and down as the jaw opens */
export const FANG = { back: 0.058, out: 0.036, up: 0.013, len: 0.074, r: 0.0088, curve: 0.016, folded: -1.66, open: 0.28 }
/** the tongue: a thin forked ribbon lying at the seam behind the notch, sliding out `out` for a flick */
export const TONGUE = { len: 0.17, fork: 0.05, w: 0.013, tine: 0.0045, spread: 0.013, out: 0.14, inside: 0.02 }

/** the membranes at the mouth's corners: `reach` forward of the hinge, `inset` in from the lip, a concave front edge
 * (`notch`), `cols` × `rows`; shaded darker toward the hinge and in the fold */
const MEMBRANE = { reach: 0.1, inset: 0.012, notch: 0.62, cols: 12, rows: 6 }
const MEMBRANE_SHADE: { edge: Rgb; front: Rgb; fold: Rgb; hinge: Rgb } = {
  edge: [0x9a, 0x44, 0x60],
  front: [0xe0, 0x9a, 0xa8],
  fold: [0x5a, 0x16, 0x30],
  hinge: [0x2a, 0x08, 0x14],
}
const linear = (c: number) => {
  const v = c / 255
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}

/** Eyes, nostrils, pits, the notch, the lip bead and the mouth's cut, on the plain field `f` (see the tiburón's face). */
function face(f: Field, Y: Layout, eyeScale: number) {
  const C = Y.HC
  const at = (l: V3): V3 => add(C, l)
  const S = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const { p, n } = hitSurface(f, at([Y.eye[0], Y.eye[1], 0]), norm([0.3, 0.02, side]))
    const nt = norm(add(n, [EYE_TURN, 0, 0]))
    return { p: add(p, n, -EYE_SINK * S), n: nt, up: [0, 1, 0], fwd: [1, 0, 0] }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * S), r: SOCKET_R * S }))
  const L = Y.D.head.len
  const carves: Part[] = []
  for (const side of [1, -1]) {
    // nostrils: at the snout's front corners, the tails sweeping back and a little up
    {
      const tipY = (headTop(Y, 0.5 * L) + cutAt(Y, 0.5 * L)) / 2 + 0.006
      const { p, n } = hitSurface(f, at([0.38 * L, tipY, 0]), norm([1, 0.05, side * 0.95]))
      const along = norm(tangent([-1, 0.25, 0], n))
      const across = cross(n, along)
      carves.push(ellipsoid('nostril', add(p, n, 0.003), NOSTRIL_HEAD, 0, [along, across, n]))
      carves.push(ellipsoid('nostril', add(add(p, along, 0.011), n, 0.002), NOSTRIL_TAIL, 0, [along, across, n]))
    }
    // the heat pit: between the eye and the nostril, a little under their line
    {
      const { p, n } = hitSurface(f, at([0.3 * L, Y.eye[1] * 0.45 + cutAt(Y, 0.3 * L) * 0.2, 0]), norm([0.25, 0, side]))
      const along = norm(tangent([1, 0, 0], n))
      carves.push(ellipsoid('pit', add(p, n, 0.0025), PIT, 0, [along, cross(n, along), n]))
    }
  }
  const notch = (() => {
    const cy = cutAt(Y, 0.5 * L)
    const { p } = hitSurface(f, at([0.3 * L, cy, 0]), [1, 0, 0])
    return ellipsoid('notch', p, NOTCH, 0)
  })()
  const near = (g: Part, p: V3, m: number) => Math.hypot(p[0] - g.bc[0], p[1] - g.bc[1], p[2] - g.bc[2]) - g.br < m
  const nearestCarve = (p: V3) => {
    let d = 1
    for (const g of carves) if (near(g, p, 0.03)) d = Math.min(d, g.dist(...p))
    return d
  }
  const NEAR = 0.62 * L + 0.08
  const nearHead = (p: V3) => Math.hypot(p[0] - C[0], p[1] - C[1], p[2] - C[2]) < NEAR
  const local = (p: V3): V3 => sub(p, C)

  // the plain field with the lip bead (under the carves)
  const beaded: Field = (x, y, z) => {
    const d = f(x, y, z)
    const lx = x - C[0]
    if (lx < Y.hinge - 0.02 || !nearHead([x, y, z])) return d
    const ly = y - C[1]
    const off = (ly - cutAt(Y, lx) - BEAD.over) / BEAD.w
    if (Math.abs(off) > 3) return d
    return d - BEAD.h * Math.exp(-off * off) * smooth(Y.hinge, Y.hinge + 0.05, lx)
  }
  const whole: Field = (x, y, z) => {
    const p: V3 = [x, y, z]
    let d = beaded(x, y, z)
    if (!nearHead(p)) return d
    for (const sk of sockets) d = -smin(-d, Math.hypot(x - sk.c[0], y - sk.c[1], z - sk.c[2]) - sk.r, 0.02)
    for (const o of carves) if (near(o, p, 0.03)) d = -smin(-d, o.dist(x, y, z), 0.005)
    if (near(notch, p, 0.03)) d = -smin(-d, notch.dist(x, y, z), 0.004)
    return d
  }

  // the mouth's cut: the jaw region is under the cut, in front of the hinge's back face
  const jawRegion = (l: V3) => Math.max(l[1] - cutAt(Y, l[0]), Y.hinge - l[0])
  // rounded lips along the cut; a hard edge where the back face takes over (it lies inside the neck, and must meet the
  // throat flush: a fillet there would groove the skin behind the jaw)
  const filletAt = (l: V3) => {
    const under = cutAt(Y, l[0]) - l[1]
    const front = l[0] - Y.hinge
    const back = Math.max(smooth(-0.004, 0.004, under - front), smooth(Y.hinge + 0.014, Y.hinge + 0.002, l[0]))
    return JAW.fillet * (1 - back)
  }
  const head: Field = (x, y, z) => {
    const d = whole(x, y, z)
    const p: V3 = [x, y, z]
    if (!nearHead(p)) return d
    const l = local(p)
    return -smin(-d, jawRegion(l), filletAt(l))
  }
  const jaw: Field = (x, y, z) => {
    const p: V3 = [x, y, z]
    if (!nearHead(p)) return 1
    const l = local(p)
    if (l[0] < Y.hinge - 0.03) return 1
    return -smin(-whole(x, y, z), -jawRegion(l), filletAt(l))
  }
  const W = Y.D.head.wide
  const jawBox = {
    min: [C[0] + Y.hinge - 0.03, -0.03, -W / 2 - 0.06] as V3,
    max: [Y.nose + 0.03, C[1] + Y.cut0 + Y.rise + 0.02, W / 2 + 0.06] as V3,
  }

  const inkAt = (p: V3, part: 'head' | 'jaw') => {
    const depth = Math.max(0, -f(...p))
    const o = nearestCarve(p)
    let ink = o < 0.05 ? Math.min(INK.clear, Math.max(INK.floor, o + 0.005 - 1.5 * depth)) : INK.clear
    if (!nearHead(p)) return ink
    const l = local(p)
    if (l[0] < Y.hinge - 0.012) return ink
    const c = cutAt(Y, l[0])
    const above = part === 'head' ? l[1] - c : c - l[1]
    const inside = Math.max(0, -whole(...p))
    // across the lip, continuously (a threshold per vertex broke the rim into steps): d < 0 on the outer surface (the
    // line along the seam, fading out behind the corners), 0 … RIM_DARK a dark rim just inside the lips, then the
    // lining, darkening into a round throat at the back
    const d = inside - Math.max(0, above)
    if (d <= 0 || above > 0.02) {
      const fade = smooth(Y.hinge + 0.012, Y.hinge - 0.004, l[0]) * INK.clear
      return Math.min(ink, INK.clear, Math.max(0, -d) + fade)
    }
    if (d < RIM_DARK) return INK.rim * Math.min(1, d / 0.004)
    // (a rounded dark throat at the back middle, pink round it: a band right across read as a wall)
    const r = Math.hypot((l[0] - Y.hinge) / 0.17, l[2] / (0.36 * Y.D.head.wide))
    let v = INK.throat + (INK.pale - INK.throat) * smooth(0.25, 1, r)
    // the floor's tongue sheath: a groove of deeper pink down its middle
    if (part === 'jaw' && Math.abs(l[2]) < 0.011 && l[0] > Y.hinge + 0.07 && l[0] < 0.5 * Y.D.head.len - 0.03) v = Math.min(v, INK.sheath)
    return INK.rim + (v - INK.rim) * smooth(RIM_DARK, RIM_DARK + 0.006, d)
  }
  const shadeAt = (p: V3) => {
    if (nearestCarve(p) > 0.012) return 1
    const k = Math.min(1, Math.max(0, -f(...p) / CARVE_SHADE.depth))
    return 1 - CARVE_SHADE.dark * k * k * (3 - 2 * k)
  }
  const nearMouth = (p: V3) => {
    if (!nearHead(p)) return false
    const l = local(p)
    return l[0] > Y.hinge - 0.02 && Math.abs(l[1] - cutAt(Y, l[0])) < 0.014 && whole(...p) > -0.012
  }

  // the lip's edge on each side, from the hinge forward (for the membranes)
  const lipEdge = (side: number, lx: number): V3 => {
    const cy = cutAt(Y, lx)
    const { p } = hitSurface(whole, at([lx, cy, 0]), [0, 0, side], 0.5)
    return p
  }

  // the fangs' root line and the tongue's lying place (rest), and where a bite lands
  const L2 = 0.5 * L
  const fangRoot = at([L2 - FANG.back, cutAt(Y, L2 - FANG.back) + FANG.up, 0])
  const tongueTip = at([L2 + 0.02 - TONGUE.inside, cutAt(Y, L2) - 0.0015, 0])
  const bite: V3 = at([L2 - 0.075, cutAt(Y, L2 - 0.075), 0])
  return { eyes, head, jaw, jawBox, inkAt, shadeAt, nearMouth, nearestCarve, lipEdge, fangRoot, tongueTip, bite, nearHead }
}

/** The fangs as one mesh, in their pivot's space (the root line through the origin): each a curved cone pointing down
 * (−y) with a slight backward hook, at z = ±FANG.out. The stage turns them about z (FANG.folded … FANG.open). */
function fangGeometry() {
  const segs = 8
  const rings = 7
  const pos: number[] = []
  const idx: number[] = []
  for (const side of [1, -1]) {
    const base = pos.length / 3
    for (let i = 0; i <= rings; i++) {
      const t = i / rings
      const c: V3 = [-FANG.curve * t * t, -FANG.len * t, side * FANG.out]
      const r = i === rings ? 0.0006 : FANG.r * (1 - t) ** 0.75 + 0.0008
      for (let j = 0; j < segs; j++) {
        const a = (j / segs) * Math.PI * 2
        pos.push(c[0] + Math.cos(a) * r, c[1], c[2] + Math.sin(a) * r * 0.85)
      }
    }
    for (let i = 0; i < rings; i++)
      for (let j = 0; j < segs; j++) {
        const a = base + i * segs + j
        const b = base + i * segs + ((j + 1) % segs)
        const c = a + segs
        const d = b + segs
        idx.push(a, c, b, b, c, d)
      }
    // the root's cap (inside the jaw)
    const top = pos.length / 3
    pos.push(0, 0.004, side * FANG.out)
    for (let j = 0; j < segs; j++) idx.push(top, base + j, base + ((j + 1) % segs))
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}

/** The tongue: a thin flat ribbon along +x (its tip at the origin), widening a little from the root, split into two
 * diverging tines over its last `fork`. */
function tongueGeometry() {
  const pos: number[] = []
  const idx: number[] = []
  const T = TONGUE
  const steps = 10
  // the stem: from −len to −fork
  for (let i = 0; i <= steps; i++) {
    const x = -T.len + ((T.len - T.fork) * i) / steps
    const w = T.w * (0.85 + 0.15 * (i / steps))
    pos.push(x, 0, -w / 2, x, 0, w / 2)
  }
  for (let i = 0; i < steps; i++) {
    const a = i * 2
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
  }
  // the tines
  const fs = 6
  for (const side of [1, -1]) {
    const base = pos.length / 3
    for (let i = 0; i <= fs; i++) {
      const t = i / fs
      const x = -T.fork + T.fork * t
      const zc = side * (T.w / 4 + T.spread * t * t)
      const w = i === fs ? 0.0006 : T.tine * (1 - 0.7 * t)
      pos.push(x, 0, zc - w / 2, x, 0, zc + w / 2)
    }
    for (let i = 0; i < fs; i++) {
      const a = base + i * 2
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}

// ── flaps ───────────────────────────────────────────────────────────────────
/** the share of sampled flaps kept (the back's silhouette only, sparse) */
const FLAP_KEEP = 0.07
const FLAP_OWN = 0.8

function bodyFlaps(Y: Layout, body: THREE.BufferGeometry, table: SnakeTable, fs: OutlineFlapSettings, plain: Field, weights: (p: V3) => Float64Array, pal: Record<Region, Rgb>): Flap[][] {
  const ringS = (table.rows - 1 - Y.D.rings * 3) * TILE_H
  const flaps = outlineFlaps(
    body,
    fs,
    (p) => {
      const s = Y.X0 - p[0]
      if (s < 0.15 || s > ringS - 0.05) return null
      if (gradient(plain, ...p)[1] < 0.55) return null
      const w = weights(p)
      const b = dominant(w)
      if (w[b]! < FLAP_OWN) return null
      if (hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) > FLAP_KEEP) return null
      return pal[tableRegion(Y, table, p)]
    },
    () => norm([-1, -0.1, 0]),
    29,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const fl of flaps) {
    fl.scale *= 0.8
    fl.lift *= 0.6
    out[dominant(weights(fl.p))]!.push(fl)
  }
  return out
}

/** the pattern table's region at a body point (rest) */
function tableRegion(Y: Layout, table: SnakeTable, p: V3): Region {
  const row = Math.min(table.rows - 1, Math.max(0, Math.floor((Y.X0 - p[0]) / TILE_H)))
  const n = table.data[row * TABLE_COLS + TABLE_COLS - 1]!
  const a = Math.atan2(p[2], p[1] - axisAt(Y, p[0]))
  const x = (a / (2 * Math.PI) + 0.5) * n + rowShift(row)
  const c = ((Math.floor(x) % n) + n) % n
  return REGIONS[table.data[row * TABLE_COLS + c]!]!
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Cascabel {
  /** the whole body but the lower jaw, skinned to BONES; `ink`, `shade`, and the paper frame (`tileFrame`, `tileAxis`:
   * on, for the tube behind the head, the rows round the body) */
  body: THREE.BufferGeometry
  /** the lower jaw, a solid of its own on the jaw bone */
  jaw: THREE.BufferGeometry
  /** the mouth's corner membranes, vertex colours */
  cheeks: THREE.BufferGeometry
  /** the fangs (in their pivot's space: see FANG) and their pivot (rest) */
  fangs: THREE.BufferGeometry
  fangRoot: V3
  /** the tongue (tip at the origin) and where its tip lies drawn in (rest) */
  tongue: THREE.BufferGeometry
  tongueTip: V3
  tiles: Tiles
  table: SnakeTable
  eyes: EyeSpec[]
  flaps: Flap[][]
  spine: Spine
  /** where a bite lands (on the closed mouth's seam, a little behind the front, rest) */
  bite: V3
  /** the frame's start (rest x) and the head's centre (rest) */
  X0: number
  headC: V3
  /** the jump clip's enemy, a paper rat (./rata.ts; the stage shows it in that clip only) */
  rat: Rata
}

export function buildCascabel(eyeScale: number, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null = null): Cascabel {
  const D = DESIGN
  const Y = layout(D)
  const pal = PALETTE
  const { parts, lobes } = bodyParts(Y)
  const plain = fieldOf(parts)
  const fc = face(plain, Y, eyeScale)
  const sp = spineOf(Y)
  const weights = skinner(Y, sp, 'body')
  const jawWeights = skinner(Y, sp, 'jaw')
  const table = snakeTable(Y)
  const rattleX = Y.xT - 0.004

  const min: V3 = [Y.tip - 0.04, -0.03, -0.3]
  const max: V3 = [Y.nose + 0.04, Math.max(Y.HC[1] + D.head.tall / 2 + 0.05, 2.1 * Math.max(...D.radius.map((q) => q[1])) + 0.03), 0.3]

  const dress = (geo: THREE.BufferGeometry, part: 'head' | 'jaw', wf: (p: V3) => Float64Array) => {
    const pos = geo.attributes.position as THREE.BufferAttribute
    const n = pos.count
    const ink = new Float32Array(n)
    const shade = new Float32Array(n)
    const frame = new Float32Array(n * 4)
    const axis = new Float32Array(n * 3)
    const lock = new Uint8Array(n)
    for (let i = 0; i < n; i++) {
      const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
      ink[i] = fc.inkAt(p, part)
      let sh = fc.shadeAt(p)
      if (p[0] < Y.xT + 0.01 && part === 'head') {
        // the rattle's creases between lobes: darker where two lobes meet
        let d1 = Infinity
        let d2 = Infinity
        for (const q of lobes) {
          const d = q.dist(...p)
          if (d < d1) {
            d2 = d1
            d1 = d
          } else if (d < d2) d2 = d
        }
        sh *= 1 - 0.62 * Math.exp(-(((d2 - d1) / 0.009) ** 2))
      }
      shade[i] = sh
      const on = part === 'head' && p[0] < Y.X0 && p[0] > rattleX + 0.006 ? 1 : 0
      const a = Math.atan2(p[2], p[1] - axisAt(Y, p[0]))
      frame.set([Math.cos(a), Math.sin(a), Math.max(0, Y.X0 - p[0]), on], i * 4)
      axis.set([-1, 0, 0], i * 3)
      // pinned: the lips' rim and the line, the nostrils and pits; not the mouth's pink inside (its ink is a smooth ramp
      // the simplifier weighs: pinned, it kept every mesher cell of the palate and the floor)
      const lined = ink[i]! < INK.clear - 0.02 && ink[i]! > -0.05
      lock[i] = fc.nearMouth(p) || lined || fc.nearestCarve(p) < 0.02 ? 1 : 0
    }
    geo.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
    geo.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
    geo.setAttribute('tileFrame', new THREE.BufferAttribute(frame, 4))
    geo.setAttribute('tileAxis', new THREE.BufferAttribute(axis, 3))
    addSkin(geo, wf)
    return lock
  }

  const body0 = surfaceNets(fc.head, min, max, MESH_H)
  const lock = dress(body0, 'head', weights)
  const jaw0 = surfaceNets(fc.jaw, fc.jawBox.min, fc.jawBox.max, MESH_H)
  const jawLock = dress(jaw0, 'jaw', jawWeights)

  // the membranes at the mouth's corners: rows from the upper lip (the head's weights) to the lower (the jaw's), all
  // lying on the cut at rest
  const cheekPos: number[] = []
  const cheekCol: number[] = []
  const cheekIdx: number[] = []
  const cheekW: Float64Array[] = []
  const M = MEMBRANE
  const MS = MEMBRANE_SHADE
  for (const side of [1, -1]) {
    const base = cheekPos.length / 3
    for (let r = 0; r <= M.rows; r++) {
      const v = r / M.rows
      const bow = Math.sin(Math.PI * v)
      const reach = M.reach * (1 - M.notch * bow)
      for (let j = 0; j <= M.cols; j++) {
        const a = j / M.cols
        const lx = Y.hinge + 0.004 + reach * a
        const e = fc.lipEdge(side, lx)
        const p: V3 = [e[0], e[1], e[2] - side * M.inset]
        cheekPos.push(...p)
        const wh = weights(p)
        const wj = jawWeights(p)
        cheekW.push(wh.map((w, k) => w + (wj[k]! - w) * v))
        const along = (reach * a) / M.reach
        const c = [0, 1, 2].map((i) => {
          const lining = MS.edge[i]! + (MS.front[i]! - MS.edge[i]!) * smooth(0.2, 1, along)
          const fold = lining + (MS.fold[i]! - lining) * bow * 0.7
          return fold + (MS.hinge[i]! - fold) * (1 - smooth(0, 0.45, along)) * 0.85
        })
        cheekCol.push(...c.map(linear))
      }
    }
    const J = M.cols + 1
    for (let r = 0; r < M.rows; r++)
      for (let j = 0; j < M.cols; j++) {
        const a0 = base + r * J + j
        cheekIdx.push(a0, a0 + 1, a0 + J, a0 + J, a0 + 1, a0 + J + 1)
      }
  }
  const cheeks = new THREE.BufferGeometry()
  cheeks.setAttribute('position', new THREE.Float32BufferAttribute(cheekPos, 3))
  cheeks.setAttribute('color', new THREE.Float32BufferAttribute(cheekCol, 3))
  cheeks.setIndex(cheekIdx)
  addSkin(cheeks, (_, i) => cheekW[i]!)

  // the region grid (the head's paper, the strip paper, and the flaps' colours)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((max[i]! - min[i]!) / VOX) + 1) as V3
  const data = new Uint8Array(dims[0] * dims[1] * dims[2])
  for (let k = 0; k < dims[2]; k++)
    for (let j = 0; j < dims[1]; j++)
      for (let i = 0; i < dims[0]; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        const x = p[0]
        let r: Region
        if (x < rattleX + 0.004) r = 'rattle'
        else if (x >= Y.X0) r = headRegion(Y, p)
        else r = tableRegion(Y, table, p)
        data[i + dims[0] * (j + dims[1] * k)] = RI(r)
      }
  const tiles: Tiles = { data, min, dims }

  const body = simplify ? simplifyMesh(body0, simplify, lock) : body0
  const jaw = simplify ? simplifyMesh(jaw0, simplify, jawLock) : jaw0
  const flaps = bodyFlaps(Y, body, table, flapSettings, plain, weights, pal)
  return {
    body,
    jaw,
    cheeks,
    fangs: fangGeometry(),
    fangRoot: fc.fangRoot,
    tongue: tongueGeometry(),
    tongueTip: fc.tongueTip,
    tiles,
    table,
    eyes: fc.eyes,
    flaps,
    spine: sp,
    bite: fc.bite,
    X0: Y.X0,
    headC: Y.HC,
    rat: buildRata(TILE_W, TILE_H, VOX),
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface CascabelPose {
  /** the chain's points (spine0 … spine(SPINE − 1), the rattle's pivot), placed in cascabel space */
  path: V3[]
  /** the head's turn (+ = toward its left, 0 = facing +x), pitch (+ = snout up) and roll (+ = its left side down) */
  head: V3
  /** the jaw's opening (rad) */
  jaw: number
  /** the tongue: how far out (0 … 1), and its flick (rad, + = up) */
  tongue: number
  flick: number
  /** the rattle: raised (rad, + = up) and its buzz (rad, side to side) */
  rattle: [number, number]
  /** the swallowed egg's bulge: where along the rest spine (x) and how much (model units) */
  bulge: [number, number]
}

/**
 * Lays the chain along a curve: `heading(s)` the direction (rad, in the ground plane: π = toward −x, the rest pose) the
 * spine runs toward the tail at arc length s from spine0, `lift(s)` its height over its rest height. From chain point
 * `anchor`, placed at (x, z), the points are laid forward and back one bone's length apart, so the chain never stretches.
 */
export function layPath(sp: Spine, heading: (s: number) => number, lift: (s: number) => number, anchor: number, at: [number, number]): V3[] {
  const n = sp.chain.length
  const P: V3[] = sp.chain.map(() => [0, 0, 0] as V3)
  const y = (i: number) => sp.chain[i]![1] + lift(sp.s[i]!)
  P[anchor] = [at[0], y(anchor), at[1]]
  const seg = (i: number): V3 => {
    const L = sp.s[i + 1]! - sp.s[i]!
    const dy = Math.max(-0.97 * L, Math.min(0.97 * L, y(i + 1) - y(i)))
    const h = Math.sqrt(L * L - dy * dy)
    const th = heading((sp.s[i]! + sp.s[i + 1]!) / 2)
    return [h * Math.cos(th), dy, h * Math.sin(th)]
  }
  for (let i = anchor; i < n - 1; i++) P[i + 1] = add(P[i]!, seg(i))
  for (let i = anchor - 1; i >= 0; i--) P[i] = sub(P[i + 1]!, seg(i))
  return P
}

/** How much of each motion (1 = as designed) and the rate. The animation panel's sliders. */
export interface CascabelAmount {
  body: number
  head: number
  tongue: number
  rattle: number
  jaw: number
  rate: number
  /** the jump's height (the coil and jump clips) */
  hop: number
  /** the jump clip: how far ahead of the coil the rat stands */
  rat: number
  /** the spit clip: how far the venom flies (1 = as designed) */
  venom: number
}
export const CASCABEL_AMOUNT: CascabelAmount = { body: 1, head: 1, tongue: 1, rattle: 1, jaw: 1, rate: 1, hop: 1, rat: 1.9, venom: 1 }

/** the display pose's shape: the fore body lifted in a low S (the head `neck` up), the body in a loose wide S on the
 * ground (`amp` rad of heading, a wavelength of `wave`), the tail's last `tailLen` curled up (`tail`) and to one side
 * (`curl` rad), so head-on the rattle stands up beside the head, not hidden behind it. Lengths are absolute (arc length
 * along the chain; round 1's were fractions of a 2.92 chain): on the 3.61 chain the S has two full bends, its phase set so
 * the tail's curl turns out (−z), away from the body, the nearest two stretches ≥ 0.7 apart (centre to centre) */
const DISPLAY = { neck: 0.4, neckTo: 0.7, amp: 0.92, wave: 2.11, start: 0.3, tail: 0.36, tailLen: 0.7, curl: 1.45, rattle: 0.45, anchor: [1.1, 0.15] as [number, number] }

/** the chain's lift at arc length s: the neck's `neck` easing down by `neckTo`, the tail's last `tailLen` rising to `tail` */
const easeLift = (s: number, len: number, neck: number, neckTo: number, tail: number, tailLen: number) =>
  neck * (1 - smooth(0.02, neckTo, s)) + tail * smooth(len - tailLen, len, s) ** 1.6

/** A keyed value: [time, value] pairs, eased between them, held before the first and after the last. */
const keyed = (tab: [number, number][], t: number) => {
  if (t <= tab[0]![0]) return tab[0]![1]
  for (let i = 1; i < tab.length; i++) {
    const [t1, v1] = tab[i]!
    const [t0, v0] = tab[i - 1]!
    if (t <= t1) {
      const k = (t - t0) / (t1 - t0)
      return v0 + (v1 - v0) * k * k * (3 - 2 * k)
    }
  }
  return tab[tab.length - 1]![1]
}

/** the display pose's heading at s: straight back from the neck, then the S */
const displayHeading = (sp: Spine, amp: number) => (s: number) => {
  const L = sp.length
  const u = Math.max(0, s - DISPLAY.start)
  const env = smooth(0, 0.35, u)
  return Math.PI + amp * env * Math.sin((2 * Math.PI * u) / DISPLAY.wave) + DISPLAY.curl * smooth(L - DISPLAY.tailLen, L, s)
}

/** The frozen display pose: lying in a loose wide S, the fore body lifted in a low S with the head level, facing +x, the
 * tail's end curled up with the rattle raised. */
export function displayPose(sp: Spine): CascabelPose {
  const L = sp.length
  return {
    path: layPath(sp, displayHeading(sp, DISPLAY.amp), (s) => easeLift(s, L, DISPLAY.neck, DISPLAY.neckTo, DISPLAY.tail, DISPLAY.tailLen), 0, DISPLAY.anchor),
    head: [0, 0, 0],
    jaw: 0,
    tongue: 0,
    flick: 0,
    rattle: [DISPLAY.rattle, 0],
    bulge: [0, 0],
  }
}

/** the tongue's flick: out (0 … 1) and its waggle, `u` s into a flick (0.75 s long) */
const flickAt = (u: number): [number, number] => {
  if (u < 0 || u > 0.75) return [0, 0]
  const out = smooth(0, 0.12, u) * (1 - smooth(0.6, 0.75, u))
  return [out, 0.22 * Math.sin(u * 2 * Math.PI * 9) * out]
}

/** one slither wave (s) and its wavelength; the sway grows over the first `grow`, eases over the last `ease`; the tail's
 * last `tailLen` lifts (arc lengths, absolute: the longer body carries more waves) */
const SLITHER = { period: 1.7, wave: 1.46, amp: 0.62, neck: 0.08, tail: 0.1, tailLen: 0.53, grow: 1.32, ease: 0.88, rattle: 0.35 }

/**
 * Slithering in place: lateral undulation with each segment following the travelling S path (the heading at arc s is
 * the path's heading s behind the head, the path sliding back as the snake moves on), the amplitude growing toward the
 * middle, the head held steady and level just off the ground, the rattle trailing up a little, a flick now and then.
 */
export function slitherPose(t: number, sp: Spine, a: CascabelAmount = CASCABEL_AMOUNT): CascabelPose {
  const L = sp.length
  const lam = SLITHER.wave
  const v = lam / SLITHER.period
  const tt = t * a.rate
  const amp = (s: number) => a.body * SLITHER.amp * (0.18 + 0.82 * smooth(0, SLITHER.grow, s)) * (1 - 0.25 * smooth(L - SLITHER.ease, L, s))
  const heading = (s: number) => Math.PI + amp(s) * Math.sin((2 * Math.PI * (v * tt - s)) / lam)
  const path = layPath(sp, heading, (s) => easeLift(s, L, SLITHER.neck, 0.35, SLITHER.tail, SLITHER.tailLen), 0, [1.62, 0])
  // the head faces straight ahead, turned back against the neck's sway
  const [out, flick] = flickAt((tt % 2.6) - 1.4)
  return {
    path,
    head: [a.head * 0.05 * Math.sin((2 * Math.PI * tt) / SLITHER.period), 0, 0],
    jaw: 0,
    tongue: a.tongue * out,
    flick: a.tongue * flick,
    rattle: [SLITHER.rattle * a.body, 0],
    bulge: [0, 0],
  }
}

/** Idle: the display pose breathing, the head swaying and looking about, the tongue flicking every couple of seconds, a
 * short rattle buzz now and then. */
export function idlePose(t: number, sp: Spine, a: CascabelAmount = CASCABEL_AMOUNT): CascabelPose {
  const L = sp.length
  const tt = t * a.rate
  const breath = Math.sin((2 * Math.PI * tt) / 3.6)
  const neck = DISPLAY.neck + a.body * 0.025 * breath
  const path = layPath(sp, displayHeading(sp, DISPLAY.amp * (1 + a.body * 0.03 * breath)), (s) => easeLift(s, L, neck, DISPLAY.neckTo, DISPLAY.tail, DISPLAY.tailLen), 0, DISPLAY.anchor)
  const [out, flick] = flickAt(tt % 2.3)
  const u = tt % 9
  const buzz = smooth(5.2, 5.35, u) * (1 - smooth(6.0, 6.15, u))
  return {
    path,
    head: [a.head * 0.16 * Math.sin((2 * Math.PI * tt) / 7), a.head * 0.05 * Math.sin((2 * Math.PI * tt) / 5.3), a.head * 0.04 * Math.sin((2 * Math.PI * tt) / 6.1)],
    jaw: 0,
    tongue: a.tongue * out,
    flick: a.tongue * flick,
    rattle: [DISPLAY.rattle + a.rattle * 0.2 * buzz, a.rattle * buzz * 0.2 * Math.sin(tt * 2 * Math.PI * 16)],
    bulge: [0, 0],
  }
}

/** one defensive cycle (s) */
const RATTLE = 4.2
/**
 * The rattle (defence): the fore body drawn back into a raised S, the head up and cocked, the tail raised high and the
 * rattle buzzing fast; then a quick strike forward (the S unfolds, the jaw gapes, the fangs swing out) and back.
 */
export function rattlePose(t: number, sp: Spine, a: CascabelAmount = CASCABEL_AMOUNT): CascabelPose {
  const L = sp.length
  const tt = t * a.rate
  const u = tt % RATTLE
  const draw = keyed(
    [
      [0, 0],
      [0.6, 1],
      [2.75, 1],
      [2.95, 0.85],
      [3.1, -0.35],
      [3.3, -0.35],
      [3.75, 1],
      [4.0, 1],
      [RATTLE, 0],
    ],
    u,
  )
  const k = Math.max(0, draw)
  const strike = Math.max(0, -draw) / 0.35
  // the neck's S: raised and folded back into a tight curve, unfolding forward at the strike
  const neck = DISPLAY.neck + a.body * (0.2 * k - 0.12 * strike)
  const fold = a.body * (0.85 * k - 0.3 * strike)
  const heading = (s: number) => displayHeading(sp, DISPLAY.amp)(s) + fold * Math.sin(Math.PI * Math.min(1, s / 0.55)) * (s < 0.55 ? 1 : 0)
  const anchor = Math.round(SPINE * 0.45)
  const at = displayAnchor(sp, anchor)
  const path = layPath(sp, heading, (s) => easeLift(s, L, neck, DISPLAY.neckTo * (1 - 0.25 * k), DISPLAY.tail + a.rattle * 0.14 * k, DISPLAY.tailLen + 0.175 * k), anchor, at)
  const buzz = a.rattle * (0.25 * smooth(0.3, 0.6, u) * (1 - smooth(3.9, 4.15, u)) + 0.04)
  return {
    path,
    head: [a.head * (-0.12 * k), a.head * (0.12 * k - 0.1 * strike), a.head * 0.16 * k],
    jaw: a.jaw * 1.25 * strike,
    tongue: 0,
    flick: 0,
    rattle: [DISPLAY.rattle + a.rattle * 0.45 * k, buzz * Math.sin(tt * 2 * Math.PI * 19)],
    bulge: [0, 0],
  }
}

/** where the display pose puts chain point `i` (x, z), so a clip anchored there starts from it */
function displayAnchor(sp: Spine, i: number): [number, number] {
  const p = displayPose(sp).path[i]!
  return [p[0], p[2]]
}

/** the eat clip's head: the neck's lift while it eats and the snout's pitch up at the gape */
const EAT_HEAD = { neck: 0.17, up: 0.55 }
/** one meal (s) */
const EAT = 6.4
/** how wide the jaw gapes (rad, ≈ 80°) */
const GAPE = 1.38
/** The eat clip's timing, for the stage: the egg lies on the ground until `reach` (the jaws round it), slides into the
 * mouth until `gone`; the bulge runs down the neck from `gone` to `down`; `open` is the widest moment (screenshots). */
export const EAT_EGG = { period: EAT, reach: 1.45, gone: 2.55, down: 4.4, open: 1.3 }
/** how far the egg slides into the mouth by `gone` (model units, back along the head from the bite) */
export const EGG_SLIDE = 0.13

/**
 * Eating a paper egg: the head lowers to the egg on the ground, the jaw opens WIDE (≈ 80°) with the fangs swung out,
 * the jaws close round the egg and walk it in (a few gulps), the head lifts, and a bulge travels down the neck.
 */
export function eatPose(t: number, sp: Spine, a: CascabelAmount = CASCABEL_AMOUNT): CascabelPose {
  const L = sp.length
  const u = (t * a.rate) % EAT
  const down = keyed(
    [
      [0, 0],
      [0.25, 0],
      [1.1, 1],
      [2.7, 1],
      [3.5, 0.2],
      [4.2, 0],
    ],
    u,
  )
  const open = keyed(
    [
      [0, 0],
      [0.7, 0],
      [1.2, 1],
      [1.5, 1],
      [1.75, 0.72],
      [1.95, 0.95],
      [2.15, 0.6],
      [2.35, 0.8],
      [2.6, 0.2],
      [2.85, 0.35],
      [3.1, 0],
    ],
    u,
  )
  // the snout tips down to look at the egg, then up as the jaw drops, so the lower jaw scoops along the ground
  const pitch = keyed(
    [
      [0, 0],
      [0.3, 0],
      [0.95, -0.15],
      [1.25, EAT_HEAD.up],
      [1.55, EAT_HEAD.up],
      [2.6, 0.3],
      [3.3, 0.05],
      [4.2, 0],
    ],
    u,
  )
  const neck = DISPLAY.neck + (EAT_HEAD.neck - DISPLAY.neck) * down
  const anchor = Math.round(SPINE * 0.45)
  const at = displayAnchor(sp, anchor)
  const path = layPath(sp, displayHeading(sp, DISPLAY.amp), (s) => easeLift(s, L, neck, DISPLAY.neckTo, DISPLAY.tail, DISPLAY.tailLen), anchor, at)
  // the bulge: from the throat back down the neck, swelling in and easing out
  const k = smooth(EAT_EGG.gone - 0.1, EAT_EGG.down, u)
  const xh = sp.pivots[HEAD_BONE]![0]
  const bulgeX = xh - 0.1 - 0.75 * k
  const bulgeAmp = 0.07 * smooth(EAT_EGG.gone - 0.2, EAT_EGG.gone + 0.2, u) * (1 - smooth(EAT_EGG.down - 0.3, EAT_EGG.down + 0.3, u))
  return {
    path,
    head: [0, a.head * pitch, 0],
    jaw: a.jaw * GAPE * open,
    tongue: 0,
    flick: 0,
    rattle: [DISPLAY.rattle, 0],
    bulge: [bulgeX, bulgeAmp * a.body],
  }
}

/** one spit (s) */
const SPIT = 4.6
/** The spit clip's timing, for the stage: the venom leaves the fang tips from `spray[0]` to `spray[1]`; the splats on
 * the ground fade out from `fade` to the end of the cycle; `open` is the moment mid-spray (screenshots). */
export const SPIT_VENOM = { period: SPIT, spray: [1.42, 2.02] as [number, number], fade: 3.7, open: 1.75 }

/**
 * Spitting venom: the fore body rears up high and draws back into a tight S (the rattle up and buzzing a warning), a
 * beat, then a short lunge forward with the jaw gaping and the fangs swung out while the venom jets from the fang tips
 * (the stage draws it, SPIT_VENOM); the head recoils, a tongue flick, and it sinks back to the display pose.
 */
export function spitPose(t: number, sp: Spine, a: CascabelAmount = CASCABEL_AMOUNT): CascabelPose {
  const L = sp.length
  const u = (t * a.rate) % SPIT
  const [s0, s1] = SPIT_VENOM.spray
  const rear = keyed(
    [
      [0, 0],
      [0.75, 1],
      [3.2, 1],
      [4.15, 0],
    ],
    u,
  )
  // the neck's S: folded back while it rears, flung open at the lunge (held through the spray), folded again after
  const draw = keyed(
    [
      [0, 0],
      [0.75, 1],
      [1.28, 1],
      [s0, -0.45],
      [s1, -0.45],
      [s1 + 0.5, 0.7],
      [3.2, 0.7],
      [4.15, 0],
    ],
    u,
  )
  const k = Math.max(0, draw)
  const lunge = Math.max(0, -draw) / 0.45
  const gape = keyed(
    [
      [0, 0],
      [1.3, 0],
      [s0 - 0.02, 1],
      [s1, 1],
      [s1 + 0.3, 0.15],
      [s1 + 0.45, 0],
    ],
    u,
  )
  const pitch = keyed(
    [
      [0, 0],
      [0.75, -0.08],
      [1.28, -0.14],
      [s0, 0.1],
      [s1, 0.06],
      [s1 + 0.5, -0.06],
      [3.2, -0.06],
      [4.15, 0],
    ],
    u,
  )
  const neck = DISPLAY.neck + a.body * (0.65 * rear - 0.12 * lunge)
  const fold = a.body * (0.8 * k - 0.3 * lunge)
  const heading = (s: number) => displayHeading(sp, DISPLAY.amp)(s) + fold * Math.sin(Math.PI * Math.min(1, s / 0.55)) * (s < 0.55 ? 1 : 0)
  const anchor = Math.round(SPINE * 0.45)
  const at = displayAnchor(sp, anchor)
  const path = layPath(sp, heading, (s) => easeLift(s, L, neck, DISPLAY.neckTo * (1 + 0.55 * rear), DISPLAY.tail + a.rattle * 0.12 * rear, DISPLAY.tailLen + 0.15 * rear), anchor, at)
  const buzz = a.rattle * (0.2 * smooth(0.4, 0.8, u) * (1 - smooth(3.2, 3.7, u)) + 0.03)
  const [out, flick] = flickAt(u - 2.75)
  return {
    path,
    head: [0, a.head * pitch, 0],
    jaw: a.jaw * 1.3 * gape,
    tongue: a.tongue * out,
    flick: a.tongue * flick,
    rattle: [DISPLAY.rattle + a.rattle * 0.4 * rear, buzz * Math.sin(u * 2 * Math.PI * 19)],
    bulge: [0, 0],
  }
}

/** the jaw's rest turn (rad) past shut: presses the lower lip up under the upper, so the seam stays a line */
const JAW_SHUT = 0.012

const qa = new THREE.Quaternion()
const qb = new THREE.Quaternion()
const ma = new THREE.Matrix4()
const mb = new THREE.Matrix4()
const va = new THREE.Vector3()
const vb = new THREE.Vector3()
const vc = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)
const euler = new THREE.Euler()

/** the rotation taking direction `from` to `to`, keeping the up side up (no twist round the spine) */
function aimRotation(from: V3, to: V3, out: THREE.Quaternion) {
  const basis = (d: V3, m: THREE.Matrix4) => {
    va.set(...d).normalize()
    vb.copy(UP).addScaledVector(va, -UP.dot(va))
    if (vb.lengthSq() < 1e-6) vb.set(1, 0, 0).addScaledVector(va, -va.x)
    vb.normalize()
    vc.crossVectors(va, vb)
    m.makeBasis(va, vb, vc)
  }
  basis(from, ma)
  basis(to, mb)
  return out.setFromRotationMatrix(mb.multiply(ma.transpose()))
}

/** Sets the rig's bones (in BONES order) to a pose. */
export function applyPose(bones: THREE.Bone[], pose: CascabelPose, sp: Spine) {
  const P = pose.path
  const n = sp.chain.length
  const world: THREE.Quaternion[] = []
  for (let i = 0; i < n - 1; i++) {
    const from = sub(sp.chain[i + 1]!, sp.chain[i]!)
    const to = sub(P[i + 1]!, P[i]!)
    world.push(aimRotation(from, to, new THREE.Quaternion()))
  }
  bones[ROOT_BONE]!.position.set(0, 0, 0)
  bones[ROOT_BONE]!.quaternion.identity()
  for (let i = 0; i < SPINE; i++) {
    const b = bones[SPINE0 + i]!
    if (i === 0) {
      b.position.set(...P[0]!)
      b.quaternion.copy(world[0]!)
    } else {
      const r = sub(sp.chain[i]!, sp.chain[i - 1]!)
      b.position.set(...r)
      b.quaternion.copy(qa.copy(world[i - 1]!).invert().multiply(world[i]!))
    }
  }
  // the head: its own turn in the world, whatever the neck does
  const head = bones[HEAD_BONE]!
  head.position.set(...sub(sp.pivots[HEAD_BONE]!, sp.pivots[SPINE0]!))
  euler.set(pose.head[2], pose.head[0], pose.head[1], 'YZX')
  qb.setFromEuler(euler)
  head.quaternion.copy(qa.copy(world[0]!).invert().multiply(qb))
  const jaw = bones[JAW_BONE]!
  jaw.position.set(...sub(sp.pivots[JAW_BONE]!, sp.pivots[HEAD_BONE]!))
  jaw.rotation.set(0, 0, JAW_SHUT * (1 - smooth(0, 0.05, pose.jaw)) - pose.jaw)
  const rattle = bones[RATTLE_BONE]!
  rattle.position.set(...sub(sp.pivots[RATTLE_BONE]!, sp.pivots[SPINE0 + SPINE - 1]!))
  // (the rattle points along −x: turning it about −z raises it)
  rattle.rotation.set(0, pose.rattle[1], -pose.rattle[0], 'YZX')
}

/** The rest spine (cheap: no meshing), for checking poses. */
export const cascabelSpine = () => spineOf(layout(DESIGN))

/** The eye blinks: every 3–4 s at uneven gaps with the odd double blink (a snake has no lids; this is the head's scale
 * over the eye, quick and rare), over one BLINK_PERIOD (s, repeating). */
const BLINKS = [2.1, 7.4, 7.7, 12.6]
const BLINK_PERIOD = 15.2
const BLINK = { close: 0.06, hold: 0.04, open: 0.11 }

/** How shut the eyes are at time t (0 open, 1 shut), for every clip. */
export function blinkAt(t: number): number {
  const u = ((t % BLINK_PERIOD) + BLINK_PERIOD) % BLINK_PERIOD
  let shut = 0
  for (const b of BLINKS) {
    const d = u - b
    if (d < 0 || d > BLINK.close + BLINK.hold + BLINK.open) continue
    const k = d < BLINK.close ? d / BLINK.close : d < BLINK.close + BLINK.hold ? 1 : 1 - (d - BLINK.close - BLINK.hold) / BLINK.open
    shut = Math.max(shut, k * k * (3 - 2 * k))
  }
  return shut
}

// ── coil and jump (pass 3; one take since pass 4) ─────────────────────────────────────────────────────────
/** The coil clip winds into a flat spiral on the ground (the cinnamon roll); the jump clip (pass 5, its own section
 * below) coils up into it or into the defensive pile and leaps from there. The model, the paint and the other clips are
 * untouched by them. */

/**
 * A pose's shape in the chain's own terms: each bone's heading (`th`, rad, as layPath's: π = toward −x; unwrapped along
 * the chain, so a coil winds on past 2π) and each chain point's lift over its rest height. Laid by layShape at the exact
 * bone lengths. Two shapes mix bone by bone: half a coil's winding is a looser spiral (its turns further apart), so a
 * snake winding in or out never crosses itself.
 */
interface Shape {
  th: number[]
  lift: number[]
}

/** lays a shape from chain point `anchor`, placed at (x, z) (see layPath) */
function layShape(sp: Spine, sh: Shape, anchor: number, at: [number, number]): V3[] {
  const n = sp.chain.length
  const P: V3[] = sp.chain.map(() => [0, 0, 0] as V3)
  const y = (i: number) => sp.chain[i]![1] + sh.lift[i]!
  P[anchor] = [at[0], y(anchor), at[1]]
  const seg = (i: number): V3 => {
    const L = sp.s[i + 1]! - sp.s[i]!
    const dy = Math.max(-0.99 * L, Math.min(0.99 * L, y(i + 1) - y(i)))
    const h = Math.sqrt(L * L - dy * dy)
    return [h * Math.cos(sh.th[i]!), dy, h * Math.sin(sh.th[i]!)]
  }
  for (let i = anchor; i < n - 1; i++) P[i + 1] = add(P[i]!, seg(i))
  for (let i = anchor - 1; i >= 0; i--) P[i] = sub(P[i + 1]!, seg(i))
  return P
}

/** a laid path's shape (headings unwrapped along the chain) */
function shapeOf(sp: Spine, P: V3[]): Shape {
  const th: number[] = []
  for (let i = 0; i < P.length - 1; i++) {
    let a = Math.atan2(P[i + 1]![2] - P[i]![2], P[i + 1]![0] - P[i]![0])
    const prev = th[i - 1]
    if (prev !== undefined) a += 2 * Math.PI * Math.round((prev - a) / (2 * Math.PI))
    th.push(a)
  }
  return { th, lift: P.map((p, i) => p[1] - sp.chain[i]![1]) }
}

/** the body's radius at chain point i (its rest axis height over CY·VERT) and at arc length s */
const chainR = (sp: Spine, i: number) => sp.chain[i]![1] / (CY * VERT)
function radiusAtS(sp: Spine, s: number) {
  const n = sp.chain.length
  if (s <= 0) return chainR(sp, 0)
  for (let i = 1; i < n; i++) if (s <= sp.s[i]!) return chainR(sp, i - 1) + ((chainR(sp, i) - chainR(sp, i - 1)) * (s - sp.s[i - 1]!)) / (sp.s[i]! - sp.s[i - 1]!)
  return chainR(sp, n - 1)
}
/** the body's half width at arc length s */
const halfWidth = (sp: Spine, s: number) => DESIGN.wide * radiusAtS(sp, s)
/** one turn stacked on another: the upper's lift over the lower's (its flat belly on the lower's round back), × r below */
const STACK = VERT * (1 + CY)

/**
 * Lays the chain along a curve at exact bone lengths: `C` a dense polyline of (x, lift, z); chain point 0 (or, with
 * `fromTail`, the last) on its first point, each next point where the bone's length reaches the curve again. Used to
 * design the coils (a spiral, a pile, a helix are easier drawn than integrated); the result is read back as a Shape.
 */
function followCurve(sp: Spine, C: V3[], fromTail = false): V3[] {
  const n = sp.chain.length
  const order = Array.from({ length: n }, (_, i) => (fromTail ? n - 1 - i : i))
  const P: V3[] = sp.chain.map(() => [0, 0, 0] as V3)
  const at = (k: number, t: number, i: number): V3 => {
    const a = C[k]!
    const b = C[Math.min(C.length - 1, k + 1)]!
    return [a[0] + (b[0] - a[0]) * t, sp.chain[i]![1] + a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
  }
  let k = 0
  let t = 0
  P[order[0]!] = at(0, 0, order[0]!)
  for (let j = 1; j < n; j++) {
    const i = order[j]!
    const prev = P[order[j - 1]!]!
    const L = Math.abs(sp.s[i]! - sp.s[order[j - 1]!]!)
    const far = (kk: number, tt: number) => Math.hypot(...sub(at(kk, tt, i), prev))
    // walk on to the segment where the distance passes L, then bisect along it
    while (k < C.length - 2 && far(k, 1) < L) {
      k++
      t = 0
    }
    let lo = t
    let hi = 1
    if (far(k, 1) < L) {
      // past the curve's end: carry on straight along its last direction
      const d = norm(sub(C[C.length - 1]!, C[C.length - 2]!))
      const e = at(C.length - 2, 1, i)
      const toE = sub(e, prev)
      const b = dot(toE, d)
      const q = dot(toE, toE) - L * L
      const u = -b + Math.sqrt(Math.max(0, b * b - q))
      P[i] = add(e, d, u)
      continue
    }
    for (let it = 0; it < 30; it++) {
      const m = (lo + hi) / 2
      if (far(k, m) < L) lo = m
      else hi = m
    }
    t = (lo + hi) / 2
    P[i] = at(k, t, i)
  }
  return P
}

/** A cubic Bézier from a (leaving along da) to b (arriving along db), in (x, lift, z), as `m` + 1 points. */
function bezier(a: V3, da: V3, b: V3, db: V3, m: number): V3[] {
  const p1 = add(a, da)
  const p2 = sub(b, db)
  return Array.from({ length: m + 1 }, (_, j) => {
    const t = j / m
    const u = 1 - t
    return add(add(mul(a, u * u * u), mul(p1, 3 * u * u * t)), add(mul(p2, 3 * u * t * t), mul(b, t * t * t)))
  })
}

/** a polyline's length */
const polyLength = (C: V3[]) => C.reduce((acc, p, i) => (i ? acc + Math.hypot(...sub(p, C[i - 1]!)) : 0), 0)

/**
 * A flat spiral on the ground (the cinnamon roll): from radius `r0` at angle `a0`, winding `dir` (±1, about +y) outward;
 * turn by turn the radius grows by the two half widths side by side plus `gap`. `s0` is the arc length where it starts;
 * `lap` gives each point's neighbour one turn in (or, on the first turn, one turn out), so the turns rest against each
 * other whatever the body's girth there. Returns (x, 0, z) points up to arc length `s1`.
 */
interface Spiral {
  pts: V3[]
  /** each point's angle (from a0, along dir), radius and arc length */
  ang: number[]
  rad: number[]
  arc: number[]
}
function spiralCurve(sp: Spine, c: [number, number], r0: number, a0: number, dir: number, s0: number, s1: number, gap: number, sdir = 1): Spiral {
  const STEP = 0.01
  let prev: { a: number[]; s: number[] } | null = null
  let C: V3[] = []
  let rs: number[] = []
  // (three passes: a point on the first turn is spaced by its neighbour one turn out, known from the pass before)
  for (let pass = 0; pass < 3; pass++) {
    C = []
    rs = []
    const as: number[] = []
    const ss: number[] = []
    const sAt = (list: { a: number[]; s: number[] }, a: number) => {
      const j = list.a.findIndex((x) => x >= a)
      return j < 0 ? list.s[list.s.length - 1]! : list.s[j]!
    }
    let r = r0
    let a = 0
    let s = s0
    while (sdir > 0 ? s < s1 : s > s1) {
      C.push([c[0] + r * Math.cos(a0 + dir * a), 0, c[1] + r * Math.sin(a0 + dir * a)])
      as.push(a)
      ss.push(s)
      rs.push(r)
      const partner = a >= 2 * Math.PI ? sAt({ a: as, s: ss }, a - 2 * Math.PI) : prev ? sAt(prev, a + 2 * Math.PI) : s + sdir * 2 * Math.PI * (r + 0.15)
      const d = halfWidth(sp, s) + halfWidth(sp, partner) + gap
      const da = STEP / r
      r += (d * da) / (2 * Math.PI)
      a += da
      s += sdir * STEP
    }
    prev = { a: as, s: ss }
  }
  return { pts: C, ang: prev!.a, rad: rs, arc: prev!.s }
}

/** the path turned by `ang` about the vertical line through (c) */
function turnPath(P: V3[], c: [number, number], ang: number): V3[] {
  const co = Math.cos(ang)
  const si = Math.sin(ang)
  return P.map((p) => {
    const x = p[0] - c[0]
    const z = p[2] - c[1]
    return [c[0] + co * x - si * z, p[1], c[1] + si * x + co * z] as V3
  })
}
/** the path turned about (c) so the head faces +x (its first bone runs straight back toward −x) */
function faceForward(P: V3[], c: [number, number]): V3[] {
  const th = Math.atan2(P[1]![2] - P[0]![2], P[1]![0] - P[0]![0])
  return turnPath(P, c, Math.PI - th)
}

/**
 * The coil: a flat spiral on the ground like a cinnamon roll, the tail on the outside. The neck comes up out of the
 * middle and lies across the top (the head resting on the first turn, facing +x); from the spiral's start (−x of the
 * middle) the body winds out, each turn against the one inside it; the tail's end lifts at the outer end, the rattle up.
 */
/** the spiral's inner radius and the gap between turns; the head's root (x) and its lift on top, the neck's handle; the
 * tail's lift over its last `tailLen` */
const SPIRAL = { r0: 0.2, gap: 0.055, root: 0.1, rest: 0.29, neck: 0.11, tail: 0.16, tailLen: 0.5 }
function spiralCoil(sp: Spine, S: typeof SPIRAL = SPIRAL): V3[] {
  const L = sp.length
  const S0: V3 = [-S.r0, 0, 0]
  const neck = bezier([S.root, S.rest, 0], [-S.neck, 0, 0], S0, [0, 0, -S.neck], 40)
  const s0 = polyLength(neck)
  const spiral = spiralCurve(sp, [0, 0], S.r0, Math.PI, 1, s0, L + 0.3, S.gap)
  spiral.pts.forEach((p, j) => (p[1] = S.tail * smooth(L - S.tailLen, L, spiral.arc[j]!) ** 1.6))
  return faceForward(followCurve(sp, [...neck, ...spiral.pts.slice(1)]), [0, 0])
}

/**
 * The defensive pile, the coil jump B springs from. From the tail: its end stands up in the middle (the rattle up out
 * of the pile), runs down and out into a spiral on the ground winding outward, then climbs onto the turn inside it (a
 * second ring stacked on the first) and rises from the top of the pile in an S, the head up and cocked, facing out.
 */
/** the ground spiral's inner radius and gap; the tail's tip (up in the middle); the climb onto the turn below and the
 * stacked stretch after it (rad); where the ground spiral ends (arc length from the head) */
const PILE = { rIn: 0.19, gap: 0.03, tip: [-0.03, 0.34, -0.1] as V3, climb: 0.9, stack: 0.8, sA: 1.25 }
function pileCoil(sp: Spine): V3[] {
  const L = sp.length
  const Sin: V3 = [PILE.rIn, 0, 0]
  const tail = bezier(PILE.tip, [0, -0.2, 0], Sin, [0, 0, 0.16], 40)
  const sIn = L - polyLength(tail)
  const g = spiralCurve(sp, [0, 0], PILE.rIn, 0, 1, sIn, PILE.sA, PILE.gap, -1)
  const n = g.pts.length
  const aEnd = g.ang[n - 1]!
  const rEnd = g.rad[n - 1]!
  // the ground turn one lap before angle a (its radius and arc length), for the stacked ring on top of it
  const below = (a: number) => {
    const j = Math.max(0, g.ang.findIndex((x) => x >= a - 2 * Math.PI))
    return { r: g.rad[j]!, s: g.arc[j]! }
  }
  const up: V3[] = []
  for (let a = aEnd; a < aEnd + PILE.climb + PILE.stack; ) {
    const k = smooth(aEnd, aEnd + PILE.climb, a)
    const b = below(a)
    const r = rEnd + (b.r - rEnd) * k
    up.push([r * Math.cos(a), k * (1.2 * STACK * radiusAtS(sp, b.s) + 0.05), r * Math.sin(a)])
    a += 0.01 / r
  }
  const Q = up[up.length - 1]!
  const aQ = Math.atan2(Q[2], Q[0])
  const T: V3 = [-Math.sin(aQ), 0, Math.cos(aQ)]
  const R: V3 = [Math.cos(aQ), 0, Math.sin(aQ)]
  // the S: in over the pile and up, then out and up to the head's root, the head facing out and round
  const M = add(add(Q, T, 0.2), add(mul(R, -0.14), [0, 0.14, 0]))
  const H = add(add(Q, T, 0.3), add(mul(R, 0.12), [0, 0.3, 0]))
  const F = norm(add(mul(R, 0.7), mul(T, 0.7)))
  const s1 = bezier(Q, mul(T, 0.1), M, mul(norm(sub(H, Q)), 0.12), 20)
  const s2 = bezier(M, mul(norm(sub(H, Q)), 0.12), H, mul(F, 0.12), 20)
  const P = followCurve(sp, [...tail, ...g.pts.slice(1), ...up.slice(1), ...s1.slice(1), ...s2.slice(1)], true)
  return faceForward(P, [0, 0])
}

/** where the coil sits (x, z: the middle of the views) and the chain point the coil's wind and unwind are laid from */
const COIL_AT: [number, number] = [0.1, -0.16]
const COIL_ANCHOR = 13
/** the rattle's raise in the coil (rad) */
const COIL_RATTLE = 1.0

interface Held {
  path: V3[]
  shape: Shape
}
const heldMemo = new WeakMap<Spine, Map<string, Held>>()
/** the held poses, laid where they sit: the coil clip's spiral ('coil', at COIL_AT), the display pose ('display'), and
 * the jump's coils (at JUMP_AT: see the jump section) */
const HELD = {
  coil: (sp: Spine) => shiftPath(spiralCoil(sp), COIL_AT),
  display: (sp: Spine) => displayPose(sp).path,
  jumpCoil: (sp: Spine) => shiftPath(spiralCoil(sp), JUMP_AT),
  jumpLoaded: (sp: Spine) => shiftPath(spiralCoil(sp, LOADED), JUMP_AT),
  jumpRaised: (sp: Spine) => shiftPath(spiralCoil(sp, RAISED), JUMP_AT),
  jumpPile: (sp: Spine) => shiftPath(pileCoil(sp), JUMP_AT),
}
type HeldKey = keyof typeof HELD
/** a held pose and its shape (memoized per spine) */
function held(sp: Spine, key: HeldKey): Held {
  let map = heldMemo.get(sp)
  if (!map) heldMemo.set(sp, (map = new Map()))
  const hit = map.get(key)
  if (hit) return hit
  const path = HELD[key](sp)
  const h = { path, shape: shapeOf(sp, path) }
  map.set(key, h)
  return h
}

/** the path moved by (x, z) and lifted by y */
const shiftPath = (P: V3[], at: [number, number], y = 0): V3[] => P.map((p) => [p[0] + at[0], p[1] + y, p[2] + at[1]] as V3)

/** the head's turn (pose.head[0]) that faces it along the path's first bone */
const faceYaw = (P: V3[]) => Math.PI - Math.atan2(P[1]![2] - P[0]![2], P[1]![0] - P[0]![0])

/**
 * How a coil winds: the chain point laid from (it slides from where it lies to where the coil puts it; the rest wraps
 * round it), and `spread`, how far the wind runs along the body from the tail (0 = all at once). The spiral winds all at
 * once from the middle (closing up); the pile from the tail, going on from the bottom like a rope onto a spool, the head
 * leading round to end on top. Each point rises to its height before its heading has wound over the turn below
 * (`lead`), so a turn never sinks into the one it goes onto.
 */
interface Wind {
  anchor: number
  spread: number
  lead: number
}
const WIND_COIL: Wind = { anchor: COIL_ANCHOR, spread: 0, lead: 1 }
const WIND_PILE: Wind = { anchor: SPINE, spread: 0.4, lead: 2 }

/** `k` of the way from the display pose to a held coil (0 … 1), wound as `W` says */
function windPath(sp: Spine, W: Wind, k: number, coil: Held): V3[] {
  const d = held(sp, 'display')
  const a = d.path[W.anchor]!
  const b = coil.path[W.anchor]!
  const at = (i: number) => k * (1 + W.spread) - W.spread * (1 - sp.s[i]! / sp.length)
  const turn = 2 * Math.PI * Math.round((d.shape.th[0]! - coil.shape.th[0]!) / (2 * Math.PI))
  const sh: Shape = {
    th: d.shape.th.map((th, i) => th + (coil.shape.th[i]! + turn - th) * smooth(0, 1, at(i))),
    lift: d.shape.lift.map((l, i) => l + (coil.shape.lift[i]! - l) * smooth(0, 1, at(i) * W.lead)),
  }
  const m = smooth(0, 1, k)
  return layShape(sp, sh, W.anchor, [a[0] + (b[0] - a[0]) * m, a[2] + (b[2] - a[2]) * m])
}

/** one coil cycle (s): lying out, winding in, holding a few breaths (one rattle buzz), unwinding */
const COIL = 10.4
const COIL_KEYS: [number, number][] = [
  [0, 0],
  [0.4, 0],
  [3.1, 1],
  [7.0, 1],
  [9.8, 0],
  [COIL, 0],
]

/**
 * Coiling up: from the display pose the body winds into the spiral (spiralCoil; the shapes mixed bone by bone, so it
 * winds as a spiral opening and closing, never crossing itself), holds a few breaths (the head looking about, the tongue flicking, one buzz of the raised rattle), then unwinds back out.
 * `a.body` how far it winds (≤ 1).
 */
export function coilPose(t: number, sp: Spine, a: CascabelAmount = CASCABEL_AMOUNT): CascabelPose {
  const u = (t * a.rate) % COIL
  const k = keyed(COIL_KEYS, u) * Math.min(1, Math.max(0, a.body))
  const hold = smooth(2.8, 3.4, u) * (1 - smooth(6.6, 7.2, u))
  const breath = Math.sin((2 * Math.PI * (u - 3.1)) / 2.2) * hold
  const path = windPath(sp, WIND_COIL, k, held(sp, 'coil'))
  // the breath: the coil's head end rising and settling a little (re-laid from chain point 6 at the bones' lengths)
  for (let i = 5; i >= 0; i--) {
    const q = path[i + 1]!
    const p = path[i]!
    const L = sp.s[i + 1]! - sp.s[i]!
    const dy = Math.max(-0.99 * L, Math.min(0.99 * L, p[1] + 0.012 * (1 + breath) * (1 - i / 6) - q[1]))
    const hh = Math.hypot(p[0] - q[0], p[2] - q[2]) || 1
    const h = Math.sqrt(L * L - dy * dy) / hh
    path[i] = [q[0] + (p[0] - q[0]) * h, q[1] + dy, q[2] + (p[2] - q[2]) * h]
  }
  const [out, flick] = flickAt(((u - 3.4) % 2.4) + (u < 3.4 ? 9 : 0))
  const buzz = smooth(4.8, 4.95, u) * (1 - smooth(5.8, 5.95, u))
  // (looking about, turned a little toward the viewer's side, +z)
  const look = hold * (0.2 * Math.sin((2 * Math.PI * (u - 3.1)) / 4.4) - 0.12)
  const raise = DISPLAY.rattle + (COIL_RATTLE - DISPLAY.rattle) * k
  return {
    path,
    head: [faceYaw(path) + a.head * look, a.head * 0.04 * hold, 0],
    jaw: 0,
    tongue: a.tongue * out * hold,
    flick: a.tongue * flick * hold,
    rattle: [raise + a.rattle * 0.12 * buzz, a.rattle * 0.24 * buzz * Math.sin(u * 2 * Math.PI * 18)],
    bulge: [0, 0],
  }
}

// ── the jump (pass 5): coil up, leap, bite the rat, land ─────────────────────────────────────────────────────
/**
 * The jump clip, three takes of one story (?variant=A|B|C): lying where the last jump landed, the snake winds into a
 * coil and loads, leaps (the whole body off the ground), bites the rat standing `a.rat` ahead of the coil, lands and
 * settles back where it began, so the clip loops; the rat's reaction is ratPose. Laid as the coil clip is: Shapes
 * (per-bone headings and lifts) mixed bone by bone and laid at the exact bone lengths; in the air the body is a Flight
 * (the head's place, the plan heading it trails in, a lift profile along it, a wave running down it), so it squashes and
 * stretches in its curve only, never in its bones.
 */
export type JumpVariant = 'A' | 'B' | 'C'

/** where the jump's coils sit (x, z): back from the views' middle, so the leap and the rat fit in the frame beside it */
const JUMP_AT: [number, number] = [-0.35, -0.16]
/** the rat's distance ahead of the coil (+x) by default: the panel's Enemy distance */
export const RAT_DIST = CASCABEL_AMOUNT.rat
/** the snout's reach ahead of chain point 0, and the head's middle over it (rest) */
const SNOUT = 0.52
const HEAD_MID = 0.02
/** A's loaded spiral (the turns pressed together, the head drawn back and down onto them); C's raised one (the neck up
 * in a curve over the coil, the head high) */
const LOADED: typeof SPIRAL = { ...SPIRAL, gap: 0.045, root: -0.06, rest: 0.33, neck: 0.1 }
const RAISED: typeof SPIRAL = { ...SPIRAL, root: 0.04, rest: 0.46, neck: 0.06 }

/** where the rat stands (its pivot's x, z at y = 0) */
const ratHome = (a: CascabelAmount): [number, number] => [JUMP_AT[0] + a.rat, JUMP_AT[1]]

interface Flight {
  /** chain point 0's place (x, z) and the plan heading the body trails in (rad, as layPath's: π = back toward −x) */
  x: number
  z: number
  th: number
  /** the lift over rest at the head, the middle and the tail (a parabola along the body through the three) */
  lift: V3
  /** a wave running down the body: its heading amplitude (rad), wavelength and phase */
  wave?: V3
}
function flightShape(sp: Spine, F: Flight): Shape {
  const L = sp.length
  const [h, m, t] = F.lift
  const lift = (s: number) => {
    const u = s / L
    return h * 2 * (u - 0.5) * (u - 1) - m * 4 * u * (u - 1) + t * 2 * u * (u - 0.5)
  }
  const w = F.wave
  return {
    th: sp.s.slice(1).map((s1, i) => {
      const s = (sp.s[i]! + s1) / 2
      return F.th + (w ? w[0] * smooth(0, 0.5, s) * Math.sin((2 * Math.PI * s) / w[1] - w[2]) : 0)
    }),
    lift: sp.s.map(lift),
  }
}

/** `k` of the way from shape a to b (0 … 1), bone by bone: with `spread` one end leads (the head's, or with `fromTail`
 * the tail's; the other end starts `spread` later), each point's lift led by `lead` (see Wind); b's headings are turned
 * by whole turns to meet a's at bone `alignAt` */
function mixShape(sp: Spine, a: Shape, b: Shape, k: number, spread = 0, lead = 1, fromTail = false, alignAt = 0): Shape {
  const L = sp.length
  const turn = 2 * Math.PI * Math.round((a.th[alignAt]! - b.th[alignAt]!) / (2 * Math.PI))
  const at = (s: number) => k * (1 + spread) - spread * (fromTail ? 1 - s / L : s / L)
  return {
    th: a.th.map((th, i) => th + (b.th[i]! + turn - th) * smooth(0, 1, at((sp.s[i]! + sp.s[i + 1]!) / 2))),
    lift: a.lift.map((l, i) => l + (b.lift[i]! - l) * smooth(0, 1, at(sp.s[i]!) * lead)),
  }
}

/** a path's centre in the ground plane (x, z), each point weighed by the body's girth there */
function centre(P: V3[]): [number, number] {
  let x = 0
  let z = 0
  let w = 0
  P.forEach((p, i) => {
    const r = i < P.length - 1 ? 1 - i / P.length : 0.2
    x += p[0] * r
    z += p[2] * r
    w += r
  })
  return [x / w, z / w]
}

/** A quadratic Bézier from a to b through the handle c, at k (0 … 1). */
const quad = (a: number, c: number, b: number, k: number) => (1 - k) * (1 - k) * a + 2 * k * (1 - k) * c + k * k * b
/** a heading brought into (−π, π] */
const wrap = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI))

/** One take's timing (s, within its period) and its coils: lying until wind[0], winding into `coil` by wind[1] (as
 * `how`), then into `loaded` by `load`; off the ground at `launch`, uncoiling over `unwind` (the head's end `spread`
 * ahead of the tail's), the bite, down at `land`, settled into its landed shape by `settle`. The rat is back home by
 * `home` (it gets up at `up`). */
interface Take {
  period: number
  wind: [number, number]
  coil: HeldKey
  how: Wind & { fromTail: boolean }
  load: number
  loaded: HeldKey
  launch: number
  unwind: number
  /** the uncoiling's easing: 0 = smooth in and out, else 1 − (1 − t)^ease (fastest at the start, while it's small) */
  ease: number
  spread: number
  /** the uncoiling: from the tail's end (else the head's), each point's lift `lead`ing its heading, the body placed by
   * its centre ('centre'), or paid out head first off the coil as off a spool ('payout': the head on its path) */
  fromTail: boolean
  lead: number
  place: 'centre' | 'payout'
  bite: number
  land: number
  settle: number
  up: number
  home: number
}
const TAKES: Record<JumpVariant, Take> = {
  // A 'Flecha': the flat spiral wound in fast, pressed down, then a low fast arrow
  A: { period: 6.2, wind: [0.25, 1.35], coil: 'jumpCoil', how: { ...WIND_COIL, lead: 2, fromTail: false }, load: 1.95, loaded: 'jumpLoaded', launch: 2.05, unwind: 0.5, ease: 0, spread: 0, fromTail: false, lead: 1, place: 'payout', bite: 2.6, land: 2.95, settle: 3.6, up: 0.45, home: 1.7 },
  // B 'Resorte alto': the defensive pile, rattle buzzing, then a high parabola down onto the rat
  B: { period: 7.2, wind: [0.25, 2.0], coil: 'jumpPile', how: { ...WIND_PILE, fromTail: true }, load: 2.1, loaded: 'jumpPile', launch: 2.7, unwind: 0.5, ease: 1.5, spread: 0.3, fromTail: false, lead: 1, place: 'centre', bite: 3.55, land: 3.85, settle: 4.6, up: 0.45, home: 1.8 },
  // C 'Latigazo': the flat spiral, the head raised over it, then uncoiling like a whip into a rising leap
  C: { period: 7.4, wind: [0.25, 1.4], coil: 'jumpCoil', how: { ...WIND_COIL, lead: 2, fromTail: false }, load: 2.0, loaded: 'jumpRaised', launch: 2.15, unwind: 0.45, ease: 0, spread: 0, fromTail: false, lead: 1, place: 'payout', bite: 2.62, land: 3.05, settle: 5.4, up: 0.45, home: 1.7 },
}

/** the clip's length (s) for a take */
export const jumpPeriod = (v: JumpVariant) => TAKES[v].period

/** the landed shapes: A stretched out with a gentle wave; B a loose S; C a low S, the head up a little, the tail's end
 * raised (and `proud`, its triumph: the head and the tail up high) */
function landedShape(sp: Spine, v: JumpVariant, proud = 0): Shape {
  const L = sp.length
  const th = (s: number) =>
    v === 'A'
      ? Math.PI + 0.2 * smooth(0.5, 1.3, s) * Math.sin((2 * Math.PI * (s - 0.5)) / 2.0)
      : v === 'B'
        ? Math.PI + 0.75 * smooth(0.2, 0.6, s) * Math.sin((2 * Math.PI * (s - 0.3)) / 2.1)
        : Math.PI + 0.55 * smooth(0.2, 0.7, s) * Math.sin((2 * Math.PI * (s - 0.25)) / 2.3)
  const neck = v === 'A' ? 0.02 : v === 'B' ? 0.08 : 0.12 + 0.22 * proud
  const tail = v === 'C' ? 0.12 + 0.3 * proud : 0.08
  return {
    th: sp.s.slice(1).map((s1, i) => th((sp.s[i]! + s1) / 2)),
    lift: sp.s.map((s) => easeLift(s, L, neck, 0.6, tail, 0.6)),
  }
}

interface Leap {
  F: Flight
  /** the head's pitch (+ = snout up) and how much of its turn is aimed at the rat (0 … 1, else along the neck) */
  pitch: number
  aim: number
}

/** where the head is in the air (chain point 0), `u` s into the take (launch ≤ u ≤ land), and the flight's shape */
function leap(v: JumpVariant, u: number, sp: Spine, a: CascabelAmount, H0: V3): Leap {
  const T = TAKES[v]
  const R = ratHome(a)
  const y0 = sp.chain[0]![1]
  const hop = a.hop
  const k = Math.min(1, (u - T.launch) / (T.bite - T.launch))
  const d = Math.max(0, (u - T.bite) / (T.land - T.bite))
  const air = u < T.bite
  if (v === 'A') {
    // level with the rat's face at the bite, a flat arc up to it; the body a straight arrow behind the head
    const bx = R[0] - RAT_FACE[0] + 0.07 - SNOUT
    const by = RAT_FACE[1] - y0 - HEAD_MID
    // (the arrow's line: the stretch paid out off the coil lies on it; level with the rat's face by the bite)
    const x = air ? H0[0] + (bx - H0[0]) * (1 - (1 - k) ** 1.6) : bx + 0.12 * d
    const h = air ? quad(H0[1], H0[1] + 0.25 * hop, by, k) : quad(by, by * 0.95, 0, d)
    const m = air ? quad(0.28, by + 0.2 * hop, by, k) : quad(by, by * 0.95, 0, d)
    const t = air ? quad(0.28, by + 0.12 * hop, by * 0.9, k) : quad(by * 0.9, by * 0.9, 0, d)
    return { F: { x, z: H0[2] + (R[1] - H0[2]) * smooth(0, 0.8, k), th: Math.PI, lift: [h, m, t] }, pitch: air ? 0.08 * (1 - k) : -0.05 * (1 - d), aim: smooth(0, 0.6, k) * (1 - d) }
  }
  if (v === 'B') {
    // a high parabola, the body arched with it, coming down onto the rat's head nose first
    const p = -0.75
    const bx = R[0] - RAT_TOP[0] - SNOUT * Math.cos(p)
    const by = RAT_TOP[1] + 0.03 - SNOUT * Math.sin(p) - y0
    const x = air ? H0[0] + (bx - H0[0]) * k : bx + 0.18 * d
    const top = by + 1.5 * hop
    const h = air ? quad(H0[1], top, by, k) : quad(by, by * 0.5, 0, d)
    // (the middle over the head rising as it turns over the top; the tail trailing low early, high late)
    const mid = air ? h + quad(-0.1, 0.5, 0.3, k) * Math.min(1, hop + 0.3) : quad(by + 0.3, 0.2, 0, d)
    const tail = air ? Math.max(0.02, h + quad(-0.45, 0.15, 0.05, k) * Math.min(1, hop + 0.3)) : quad(by + 0.05, 0.1, 0, d)
    return { F: { x, z: H0[2] + (R[1] - H0[2]) * k, th: Math.PI, lift: [h, Math.max(0.02, mid), tail] }, pitch: air ? quad(0.35, 0.2, p, k) : p * (1 - smooth(0, 1, d)), aim: smooth(0, 0.4, k) * (1 - d) }
  }
  // C: uncoiling into a rising leap, a wave cracking down the body; the bite meets the rat at the top of its hop
  const bx = R[0] - RAT_FACE[0] + 0.07 - SNOUT
  const by = RAT_FACE[1] + RAT_HOP - y0 - HEAD_MID
  const x = air ? H0[0] + (bx - H0[0]) * (1 - (1 - k) ** 2) : bx + 0.1 * d
  const h = air ? quad(H0[1], by + 0.25 * hop, by, k) : quad(by, by * 0.6, 0, d)
  const mid = air ? quad(0, 0.55 * hop + 0.1, 0.4, k) : quad(0.4, 0.2, 0, d)
  const tail = air ? quad(0, 0.4 * hop + 0.05, 0.22, k) : quad(0.22, 0.1, 0, d)
  const env = smooth(T.launch, T.launch + 0.2, u) * (1 - smooth(T.bite, T.land + 0.1, u))
  return {
    F: { x, z: H0[2] + (R[1] - H0[2]) * smooth(0, 0.8, k), th: Math.PI, lift: [h, mid, tail], wave: [0.5 * env, 1.5, 2 * Math.PI * 2.4 * (u - T.launch)] },
    pitch: air ? quad(0.35, 0.3, 0.05, k) : 0.05 * (1 - d),
    aim: smooth(0.2, 0.8, k) * (1 - d),
  }
}

/** the arc length paid out at `tau` of the uncoiling (0 … 1): the spool's turn (the headings' total change along the
 * body, measured to arc length p) runs at an even eased rate over the first PAYOUT.spin, then p runs on past the tail */
function payoutAt(sp: Spine, thAt: (s: number) => number, tau: number) {
  const L = sp.length
  const P = PAYOUT
  const N = 180
  let total = 0
  const cum = [0]
  for (let j = 1; j <= N; j++) {
    total += Math.abs(thAt((j * L) / N) - thAt(((j - 1) * L) / N))
    cum.push(total)
  }
  if (tau >= P.spin) return L + P.extra * smooth(P.spin, 1, tau)
  const want = total * smooth(0, 1, tau / P.spin) ** 0.8
  const j = Math.max(1, cum.findIndex((c) => c >= want))
  const c0 = cum[j - 1]!
  const c1 = cum[j]!
  return ((j - 1 + (c1 > c0 ? (want - c0) / (c1 - c0) : 1)) * L) / N
}

/** how far over the coil's turns a stretch paid out off it rides (lift over the spool, rising over `rise`, down to the
 * flight's lift from `over` to `over` + `blend` beyond the payout point, and gone when less than `turn` is left to pay
 * out), how far p runs on past the tail and when (`spin`), and how high the spool springs */
const PAYOUT = { clear: 0.36, rise: 0.35, over: 0.9, blend: 0.5, extra: 1.45, spin: 0.75, lift: 0.2, turn: 0.9 }

/**
 * A's uncoiling: the body paid out head first off the coil as off a spool, `u` s into the take. The coil still wound
 * (behind the payout point, arc length p) keeps its shape, turned as a whole so that the stretch paid out leaves it
 * straight along the flight (a spool turning as the tape comes off it), and rises off the ground; the stretch paid out
 * rides `clear` over the turns it crosses, then lies on the flight's lift. p runs past the tail's end, so by the end of
 * the uncoiling the shape is the flight's exactly.
 */
function payout(sp: Spine, coil: Shape, fl: Shape, u: number, T: Take): Shape {
  const Lb = sp.length
  const P = PAYOUT
  const tau = Math.min(1, Math.max(0, (u - T.launch) / T.unwind))
  // the coil's heading at arc length s (its bones' headings at their middles, joined smoothly: a step would turn the
  // spool in jumps)
  const n = coil.th.length
  const mid = (i: number) => (sp.s[i]! + sp.s[i + 1]!) / 2
  const thAt = (s: number) => {
    if (s <= mid(0)) return coil.th[0]!
    for (let i = 1; i < n; i++) if (s <= mid(i)) return coil.th[i - 1]! + ((coil.th[i]! - coil.th[i - 1]!) * (s - mid(i - 1))) / (mid(i) - mid(i - 1))
    return coil.th[n - 1]!
  }
  // how far it has paid out: the spool turns at an even rate (its tight inner turns go slowly, the loose outer ones
  // fast), over the first `spin` of the uncoiling; then the rest runs out straight
  const p = payoutAt(sp, thAt, tau)
  const liftAt = (s: number) => {
    for (let i = 1; i < sp.s.length; i++) if (s <= sp.s[i]!) return coil.lift[i - 1]! + ((coil.lift[i]! - coil.lift[i - 1]!) * (s - sp.s[i - 1]!)) / (sp.s[i]! - sp.s[i - 1]!)
    return coil.lift[coil.lift.length - 1]!
  }
  const turn = Math.PI - thAt(Math.min(p, Lb))
  // (the spool springs up off the ground; the stretch paid out rides over it while there are turns left to cross)
  const spool = P.lift * smooth(0, 0.3, tau)
  const base = liftAt(Math.min(p, Lb)) + spool
  const clear = P.clear * smooth(0, P.turn, Lb - p)
  return {
    th: coil.th.map((th, i) => {
      const s = (sp.s[i]! + sp.s[i + 1]!) / 2
      return s < p ? fl.th[i]! + (Math.PI - fl.th[i]!) * (1 - smooth(P.over, P.over + P.blend, p - s)) : th + turn
    }),
    lift: coil.lift.map((l, i) => {
      const s = sp.s[i]!
      if (s >= p) return l + spool
      const d = p - s
      const w = smooth(P.over, P.over + P.blend, d)
      // (never lower than it lay in the coil: the neck across the top stays up)
      return Math.max(l + spool, base + clear * smooth(0, P.rise, d)) * (1 - w) + fl.lift[i]! * w
    }),
  }
}

/** the landed pose's head (chain point 0: x, z) after the slide */
function landedAt(v: JumpVariant, sp: Spine, a: CascabelAmount): [number, number] {
  const T = TAKES[v]
  const H0 = held(sp, T.loaded).path[0]!
  const F = leap(v, T.land, sp, a, [H0[0], 0, H0[2]]).F
  return [F.x + (v === 'A' ? 0.22 : 0.06), F.z]
}

/**
 * The jump (see the section's note): `v` the take, `a.hop` how high it leaps, `a.rat` how far the rat stands, `a.jaw`
 * the gape, `a.rattle` the buzz.
 */
export function jumpPose(t: number, sp: Spine, a: CascabelAmount = CASCABEL_AMOUNT, v: JumpVariant = 'A'): CascabelPose {
  const T = TAKES[v]
  const u = (t * a.rate) % T.period
  const coil = held(sp, T.coil)
  const loaded = held(sp, T.loaded)
  const end = landedAt(v, sp, a)
  const landed = landedShape(sp, v)
  const landedPath = layShape(sp, landed, 0, end)
  const H0: V3 = [loaded.path[0]![0], loaded.shape.lift[0]!, loaded.path[0]![2]]
  let path: V3[]
  let yaw: number | null = null
  let pitch = 0
  let gape = 0
  // the rattle's raise and its buzz (0 … 1)
  let raise = DISPLAY.rattle
  let buzz = 0
  if (u < T.load) {
    // winding in from where it lay, then loading
    const k = smooth(T.wind[0], T.wind[1], u)
    const W = T.how
    if (u < T.wind[1]) {
      const sh = mixShape(sp, landed, coil.shape, k, W.spread, W.lead, W.fromTail)
      const a0 = landedPath[W.anchor]!
      const b0 = coil.path[W.anchor]!
      const m = smooth(0, 1, k)
      path = layShape(sp, sh, W.anchor, [a0[0] + (b0[0] - a0[0]) * m, a0[2] + (b0[2] - a0[2]) * m])
    } else {
      const kl = smooth(T.wind[1], T.load, u)
      const a0 = coil.path[COIL_ANCHOR]!
      const b0 = loaded.path[COIL_ANCHOR]!
      path = layShape(sp, mixShape(sp, coil.shape, loaded.shape, kl), COIL_ANCHOR, [a0[0] + (b0[0] - a0[0]) * kl, a0[2] + (b0[2] - a0[2]) * kl])
    }
    raise += (COIL_RATTLE - DISPLAY.rattle) * k
    pitch = v === 'A' ? -0.06 * smooth(T.wind[1], T.load, u) : v === 'B' ? 0.12 * k : 0.1 * smooth(T.wind[1], T.load, u)
  } else if (u < T.launch) {
    // loaded: holding still, the rattle buzzing
    path = loaded.path
    raise = COIL_RATTLE
    buzz = smooth(T.load - 0.2, T.load, u) * (1 - smooth(T.launch - 0.08, T.launch, u))
    pitch = v === 'A' ? -0.06 : v === 'B' ? 0.12 : 0.1
  } else if (u < T.land) {
    // in the air: uncoiling out of the loaded coil into the flight, the head placed on its path
    const L = leap(v, u, sp, a, H0)
    const tu = Math.min(1, Math.max(0, (u - T.launch) / T.unwind))
    const k = T.ease ? 1 - (1 - tu) ** T.ease : smooth(0, 1, tu)
    const fl = flightShape(sp, L.F)
    if (T.place === 'payout') path = layShape(sp, payout(sp, loaded.shape, fl, u, T), 0, [L.F.x, L.F.z])
    else {
      const sh = mixShape(sp, loaded.shape, fl, k, T.spread, T.lead, T.fromTail)
      // (placed by its centre, which slides from the coil's to where the flight has it: the coil opens out round its
      // own weight, and by the end of the uncoiling the head is on its path)
      const c0 = centre(loaded.path)
      const f0 = centre(layShape(sp, fl, 0, [L.F.x, L.F.z]))
      const P = layShape(sp, sh, COIL_ANCHOR, [0, 0])
      const c = centre(P)
      path = shiftPath(P, [c0[0] + (f0[0] - c0[0]) * k - c[0], c0[1] + (f0[1] - c0[1]) * k - c[1]])
    }
    yaw = wrap(faceYaw(path)) * (1 - L.aim)
    pitch = L.pitch
    // (dropped out of the way at once as the coil opens: the turns sweep over where it stood; back up by the landing)
    raise = v === 'B' ? COIL_RATTLE + (DISPLAY.rattle - COIL_RATTLE) * k : COIL_RATTLE + (0.1 - COIL_RATTLE) * smooth(T.launch - 0.1, T.launch + 0.06, u) + (DISPLAY.rattle - 0.1) * smooth(T.bite, T.land, u)
    gape = keyed([[T.launch + 0.12, 0], [T.bite - 0.06, 1], [T.bite + 0.14, 1], [T.land, 0]], u)
  } else {
    // down: sliding on to a stop and settling into the landed shape (C first bounces and rattles in triumph)
    const Lg = leap(v, T.land, sp, a, H0)
    const k = smooth(T.land, T.settle, u)
    const slide = v === 'A' ? 1 - (1 - Math.min(1, (u - T.land) / 0.5)) ** 2 : smooth(T.land, T.land + 0.3, u)
    const at: [number, number] = [Lg.F.x + (end[0] - Lg.F.x) * slide, Lg.F.z + (end[1] - Lg.F.z) * slide]
    let to = landed
    if (v === 'C') {
      // a bounce off the ground, then the triumph: head and tail up, rattling, before settling down
      const proud = smooth(T.land + 0.3, T.land + 0.7, u) * (1 - smooth(T.settle - 0.8, T.settle, u))
      to = landedShape(sp, v, proud)
      buzz = smooth(T.land + 0.6, T.land + 0.8, u) * (1 - smooth(T.settle - 1.0, T.settle - 0.8, u))
      raise = DISPLAY.rattle + (1.1 - DISPLAY.rattle) * proud
      pitch = 0.25 * proud
    } else raise = DISPLAY.rattle
    const kc = v === 'C' ? smooth(T.land, T.land + 0.6, u) : k
    const sh = mixShape(sp, flightShape(sp, { ...Lg.F, lift: [0, 0, 0] }), to, kc)
    if (v === 'C') {
      const bounce = 0.12 * Math.min(1, a.hop) * Math.sin(Math.PI * Math.min(1, Math.max(0, (u - T.land) / 0.32)))
      sh.lift = sh.lift.map((l) => l + bounce)
    }
    path = layShape(sp, sh, 0, at)
  }
  // a flick now and then while lying out or coiled
  const [out, flick] = u < T.launch - 0.3 ? flickAt((u % 2.2) - 0.9) : u > T.settle ? flickAt(((u - T.settle) % 2.2) - 0.5) : [0, 0]
  return {
    path,
    head: [yaw ?? faceYaw(path), a.head * pitch, 0],
    jaw: a.jaw * 1.25 * gape,
    tongue: a.tongue * out,
    flick: a.tongue * flick,
    rattle: [raise + a.rattle * 0.12 * buzz, a.rattle * 0.26 * buzz * Math.sin(u * 2 * Math.PI * 19)],
    bulge: [0, 0],
  }
}

// ── the rat's part ──────────────────────────────────────────────────────────────────────────────────────────
/** the rat's hop in C (its pivot's rise at the bite) */
const RAT_HOP = 0.3

/** The rat's place: its pivot (world, cascabel space), its turn about y (π = facing −x, the snake), its tumble (rad
 * about its own left-right axis, + = nose up and over backward), its roll onto its side, and its squash (y scale). */
export interface RatPose {
  pos: V3
  yaw: number
  flip: number
  roll: number
  squash: number
}

/**
 * The rat, as a pure function of the clip time: it stands at home facing the coil, sour (breathing, leaning back as the
 * snake loads); the bite knocks it away (A: tumbling backward onto its side; B: squashed flat, then spinning off; C:
 * after a startled hop, a back flip onto its side); it lies dazed until the snake has wound back up, gets up and
 * walks home, facing the snake again.
 */
export function ratPose(t: number, a: CascabelAmount = CASCABEL_AMOUNT, v: JumpVariant = 'A'): RatPose {
  const T = TAKES[v]
  const u = (t * a.rate) % T.period
  const [hx, hz] = ratHome(a)
  const py = RAT_PIVOT[1]
  const far = v === 'B' ? 0.95 : 1.05
  const knock = v === 'A' ? 0.85 : v === 'B' ? 1.0 : 0.8
  // (dazed on its side where it came down; B ends upright, dizzy)
  const lying = v === 'B' ? 0 : Math.PI / 2
  const sidePy = RAT_SIDE
  const home: RatPose = { pos: [hx, py, hz], yaw: Math.PI, flip: 0, roll: 0, squash: 1 }
  if (u < T.home) {
    // before the snake has wound up: still where it was knocked, getting up and walking home
    const upK = smooth(T.up, T.up + 0.3, u)
    const walk = smooth(T.up + 0.3, T.home, u)
    const step = Math.abs(Math.sin(Math.PI * 5 * walk))
    const x = hx + far * (1 - walk)
    return {
      pos: [x, py + (sidePy - py) * (1 - upK) * (lying ? 1 : 0) + 0.025 * step * (walk > 0 && walk < 1 ? 1 : 0), hz],
      yaw: Math.PI + (v === 'B' ? 0.3 * Math.sin(u * 7) * (1 - upK) : 0),
      flip: 0,
      roll: lying * (1 - upK) + 0.08 * Math.sin(Math.PI * 5 * walk) * (walk > 0 && walk < 1 ? 1 : 0),
      squash: 1,
    }
  }
  if (u < T.bite - (v === 'C' ? 0.3 : 0)) {
    // home: breathing, leaning back (sour) as the snake loads
    const lean = 0.12 * smooth(T.wind[1], T.load, u)
    return { ...home, flip: lean, squash: 1 + 0.02 * Math.sin(u * 5) }
  }
  if (u < T.bite) {
    // C: the startled hop, up to the top as the bite lands
    const k = (u - (T.bite - 0.3)) / 0.3
    return { ...home, pos: [hx, py + RAT_HOP * (1 - (1 - k) ** 2), hz], flip: 0.12 + 0.2 * k, squash: 1 + 0.1 * Math.sin(Math.PI * k) }
  }
  const k = Math.min(1, (u - T.bite) / knock)
  const x = hx + far * (1 - (1 - k) ** 1.5)
  if (v === 'B') {
    // squashed flat under the bite, then spun away along the ground, slowing, dizzy after
    const sq = u - T.bite < 0.16 ? 1 - 0.45 * Math.sin((Math.PI * (u - T.bite)) / 0.16) : 1
    const spin = 3 * 2 * Math.PI * (1 - (1 - k) ** 2)
    const dizzy = k >= 1 ? 0.25 * Math.sin((u - T.bite) * 6) * Math.exp(-(u - T.bite - knock) * 0.5) : 0
    return { pos: [x, py * sq + 0.12 * Math.sin(Math.PI * Math.min(1, k * 1.6)) * (k < 0.62 ? 1 : 0), hz], yaw: Math.PI + spin + dizzy, flip: 0, roll: 0.3 * Math.sin(Math.PI * k) + dizzy * 0.4, squash: sq }
  }
  // A and C: flung up and back, tumbling backward, down on its side with a little bounce
  const y0 = v === 'C' ? py + RAT_HOP : py
  const up = v === 'C' ? 0.25 : 0.45
  const yAir = y0 + (sidePy - y0) * k + up * 4 * k * (1 - k)
  const bounce = k >= 1 ? 0.05 * Math.abs(Math.sin(Math.min(Math.PI, (u - T.bite - knock) * 9))) : 0
  return {
    pos: [x, yAir + bounce, hz],
    yaw: Math.PI,
    flip: 2 * Math.PI * (1 - (1 - k) ** 1.4),
    roll: lying * smooth(0.5, 1, k),
    squash: u - T.bite < 0.1 ? 1 - 0.18 * Math.sin((Math.PI * (u - T.bite)) / 0.1) : 1,
  }
}

/** the rat's reach round its pivot (rat space) and its face, for the checks */
export const RAT_SHAPE = { pivot: RAT_PIVOT, blobs: RAT_BLOBS, face: RAT_FACE }

/** the clips' lengths (s), for the checks */
export const COIL_PERIOD = COIL
/** a take's bite time, for the checks */
export const TAKE_BITE = (v: JumpVariant) => TAKES[v].bite
