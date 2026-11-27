// PROTOTYPE — la cobra, the piñata cobra, built from the cascabel's snake recipe (../cascabel/cascabel.ts: the spine
// chain, the slither, the coil, the jaw solid, the fangs and the forked tongue; the cascabel itself is untouched), built
// once along a straight spine and posed by a chain of bones.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a long tube (a chain of round cones with a radius profile:
//             a slim neck behind the head, thickest ~40% along, tapering to a thin tail tip) whose cross-section is a
//             loaf (the belly flattened, cut flat on the ground at y = 0, the back round), a rounded head blended onto
//             its front (an extruded rounded planform, a round snout, the sides bulged). THE HOOD: right behind the head
//             the cross-section is built spread: split down the middle and pulled apart into a flat oval (a stadium of
//             the loaf, wider and thinner, its edges still round), along a spoon-shaped profile (widest a little past
//             halfway). Eye sockets, comma nostrils, a notch at the lips' front (the tongue's) and an upper-lip bead are
//             carved / added on the plain field.
//             Cobra space: +x forward (the snout; the rest mesh lies straight along x), +y up (belly on y = 0), +z its
//             left. Fox units.
//   hood    — a ring of rib bones: each spine bone over the hood has a rib bone at its own pivot that takes its weights;
//             a rib scaled in z (and y) about the spine's axis folds the spread cross-section back into a round neck,
//             so the hood folds flat along the neck (slithering) and spreads (rearing) as one smooth skin. The paper is
//             laid on the spread rest pose, so the spectacle mark stays put as the hood spreads.
//   jaw     — the cascabel's wide gape: the lower jaw meshed as a solid of its own on the jaw bone, hinged at the
//             mouth's corners; open, the cut faces are the palate and the floor (pale pink, a plum throat), membranes
//             close the corners only. Two short front fangs rooted in the upper jaw (laid back inside it when shut), a
//             forked tongue through the notch (both their own small meshes, placed by the stage).
//   paper   — the head on the tile planes and a region grid (lip scales, the chin); the body in paper rows running
//             ROUND the tube (tileMaterial's `frame`), each tile one scale, its colour looked up per tile from a
//             pattern table (row along the spine × column round it, the column measured by arc length round the
//             cross-section, so the spread hood's tiles stay square), so the spectacle, the throat bands and the
//             chevrons are stepped tile by tile in the body's own frame.
//   variant — the user's three kept pairings, all on the one shape (the spectacled Indian cobra) in a palette: AA tan
//             with the black-and-cream spectacle, AB pastel lilac with a mint spectacle, AC olive-black with cream
//             chevrons and a marigold/fuchsia throat (the palette also says where its markings go).
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** Paper tile size — the fox's paper. */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size. */
const MESH_H = 0.011
/** The body's simplification (the cascabel's): about half a mesher cell, the normals weighing 3; the paper rows' frame
 * and the ink weighed so the head/body hand-over and the inked features hold. */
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
/** The kept variants (the user's picks): the shape (A, the only one), then the colours it wears. */
export const VARIANTS = ['AA', 'AB', 'AC'] as const
export type CobraVariant = (typeof VARIANTS)[number]
type CobraColours = 'A' | 'B' | 'C'
const coloursOf = (v: CobraVariant) => v[1] as CobraColours

interface Hood {
  /** arc lengths from the head's back (the frame's start): where it starts, is widest and ends */
  start: number
  peak: number
  end: number
  /** the half width at the widest × the folded neck's; the thickness there × the folded neck's (1 − thin) */
  spread: number
  thin: number
}

interface Design {
  /** nose tip → tail tip, along the rest spine */
  length: number
  /**
   * The head: length, width at its widest, height at the back and at the snout; `plan` its outline from above (x as a
   * fraction of the length from the head's middle, z as a fraction of the half width), the right side from the back of
   * the skull to the snout's tip on the middle line; `bulge` rounds the sides (narrower toward the top and the jaw).
   */
  head: { len: number; wide: number; tall: number; snoutTall: number; plan: [number, number][]; bulge: number }
  /** the body's radius along the paper frame (u: 0 at the neck, 1 at the tail's tip) */
  radius: [number, number][]
  /** the cross-section's width over its height */
  wide: number
  hood: Hood
  /** the eyes' size (a build input: the sockets grow with it) */
  eye: number
  /** the reared stance: the arc length of the reared front (from spine0), its bottom bend and its top (the neck
   * curving over to the head) */
  rear: { front: number; bend: number; top: number }
}

/** The shape: the spectacled Indian cobra (Naja naja). Arc lengths and radii are absolute (fox units); the hood's
 * numbers come from the photos (docs/reference/animals/cobra): the hood ~2.5 head lengths long, ~3.4× the head's width.
 * A medium-slim body as long as the cascabel and a little more, a round head barely wider than the neck, a wide
 * spoon-shaped hood. */
export const DESIGN: Design = {
  length: 4.8,
  head: {
    len: 0.31,
    wide: 0.2,
    tall: 0.13,
    snoutTall: 0.094,
    bulge: 0.2,
    plan: [
      [-0.52, 0],
      [-0.5, 0.6],
      [-0.4, 0.9],
      [-0.24, 1.0],
      [-0.04, 0.98],
      [0.16, 0.88],
      [0.32, 0.72],
      [0.44, 0.52],
      [0.51, 0.28],
      [0.53, 0],
    ],
  },
  radius: [
    [0, 0.076],
    [0.06, 0.082],
    [0.25, 0.11],
    [0.42, 0.122],
    [0.6, 0.115],
    [0.78, 0.088],
    [0.9, 0.055],
    [0.97, 0.029],
    [1, 0.016],
  ],
  wide: 1.06,
  hood: { start: 0.04, peak: 0.5, end: 0.92, spread: 3.4, thin: 0.4 },
  eye: 0.33,
  rear: { front: 1.15, bend: 0.3, top: 0.2 },
}

/** the cross-section, a loaf: `wide` × r to each side, VERT × r over the axis, VERT × FLAT × r under it (then cut
 * flat at y = 0); the axis sits CY × VERT × r above the ground */
const VERT = 0.88
const CY = 0.8
const FLAT = 0.9
const BELLY_K = 0.035

/** Where things are along the rest spine (x), for a design. */
interface Layout {
  D: Design
  /** the nose tip, the head's centre (its bottom on the ground), the frame's start (the head's back: paper rows behind
   * it), the tail's tip */
  nose: number
  HC: V3
  X0: number
  tip: number
  /** the head's scale against the cascabel's (0.45 long): the face's small parts scale with it */
  hs: number
  /** the mouth's cut (head-local y) at the front, its rise toward the corners; the hinge (head-local x) */
  cut0: number
  rise: number
  hinge: number
  /** the eye (head-local x, y) */
  eye: [number, number]
  /** the hood's back: its half arc (dorsal midline to the edge) at the widest */
  hoodArc: number
}

function layout(D: Design): Layout {
  const L = D.head.len
  const nose = D.length / 2
  const HC: V3 = [nose - 0.54 * L, D.head.tall / 2, 0]
  const X0 = HC[0] - 0.5 * L
  const Y: Layout = {
    D,
    nose,
    HC,
    X0,
    tip: -D.length / 2,
    hs: L / 0.45,
    cut0: -0.2 * D.head.tall,
    rise: 0,
    hinge: -0.3 * L,
    eye: [0.12 * L, 0.17 * D.head.tall],
    hoodArc: 0,
  }
  Y.hoodArc = sectionArc(section(Y, X0 - D.hood.peak), 0, 1).half / 2
  return Y
}

/** the body's radius at x (rest) */
const radiusAt = (Y: Layout, x: number) => lerpTable(Y.D.radius, Math.min(1, Math.max(0, (Y.X0 - x) / (Y.X0 - Y.tip))))
/** the spine's axis height at x (rest) */
const axisAt = (Y: Layout, x: number) => CY * VERT * radiusAt(Y, x)
/** the mouth's cut (head-local y) at head-local x: level to the corners (a flat mouth, no grin; `rise` kept from the cascabel at 0) */
const cutAt = (Y: Layout, lx: number) => Y.cut0 + Y.rise * smooth(Y.eye[0], Y.hinge, lx)

/** the hood's spread (0 … 1) at arc length s from the head's back: a spoon, rising round to its widest, then tapering
 * longer back into the neck */
function hoodP(H: Hood, s: number) {
  if (s <= H.start || s >= H.end) return 0
  if (s < H.peak) return Math.sin((Math.PI / 2) * ((s - H.start) / (H.peak - H.start))) ** 1.1
  return Math.cos((Math.PI / 2) * ((s - H.peak) / (H.end - H.peak))) ** 1.3
}

/** The cross-section at x (rest): its radius, the hood's spread there, the axis height, the loaf's sideways scale (sz),
 * the flat stretch let in down its middle (wz, each side) and its height scale (hy). */
interface Section {
  r: number
  p: number
  c: number
  sz: number
  wz: number
  hy: number
  W: number
}
function section(Y: Layout, x: number): Section {
  const r = radiusAt(Y, x)
  const H = Y.D.hood
  const p = hoodP(H, Y.X0 - x)
  const W = Y.D.wide
  const sp = H.spread - 1
  return { r, p, c: CY * VERT * r, sz: 1 + 0.25 * sp * p, wz: 0.75 * sp * p * W * r, hy: 1 - H.thin * p, W }
}

/** ∫₀^τ √(A² cos² t + B² sin² t) dt (Simpson, 12 steps): an ellipse's arc from its top */
function ellArc(A: number, B: number, t0: number, t1: number) {
  const n = 12
  const h = (t1 - t0) / n
  const f = (t: number) => Math.sqrt(A * A * Math.cos(t) ** 2 + B * B * Math.sin(t) ** 2)
  let s = f(t0) + f(t1)
  for (let i = 1; i < n; i++) s += (i % 2 ? 4 : 2) * f(t0 + i * h)
  return (s * h) / 3
}

/**
 * The arc-length angle round a cross-section of a point (dz sideways, dy over the axis): 0 on the dorsal midline, + to
 * its left, ±π under the belly, spaced by arc length round the loaf (its flat middle stretch, then the round side), so
 * the paper's tiles are as wide on the spread hood's flat back as on its edge. `half` is the half perimeter.
 */
function sectionArc(S: Section, dz: number, dy: number): { a: number; half: number } {
  const A = S.W * S.r * S.sz
  const Bu = VERT * S.r * S.hy
  const Bl = VERT * FLAT * S.r * S.hy
  const qu = ellArc(A, Bu, 0, Math.PI / 2)
  const ql = ellArc(A, Bl, Math.PI / 2, Math.PI)
  const half = 2 * S.wz + qu + ql
  const az = Math.abs(dz)
  let arc: number
  if (az <= S.wz) arc = dy >= 0 ? az : half - az
  else {
    const tau = Math.atan2((az - S.wz) / A, dy / (dy >= 0 ? Bu : Bl))
    arc = S.wz + (tau <= Math.PI / 2 ? ellArc(A, Bu, 0, tau) : qu + ellArc(A, Bl, Math.PI / 2, tau))
  }
  return { a: (dz >= 0 ? 1 : -1) * Math.PI * Math.min(1, arc / half), half }
}

// ── parts ───────────────────────────────────────────────────────────────────
/** The body: the tube with a loaf cross-section and a flat belly on the ground, spread into the hood behind the head. */
function bodyPart(Y: Layout): Part {
  const n = Math.round((Y.X0 - Y.tip) / 0.07)
  const x0 = Y.X0 + 0.1
  const xe = Y.tip + radiusAt(Y, Y.tip) * 0.9
  const pts: V3[] = []
  const radii: number[] = []
  for (let i = 0; i <= n; i++) {
    const x = x0 - ((x0 - xe) * i) / n
    const r = radiusAt(Y, x)
    pts.push([x, CY * VERT * r, 0])
    radii.push(r)
  }
  const t = tube('body', pts, radii, 0, [0, 1, 0])
  const W = Y.D.wide
  return {
    ...t,
    br: t.br * W * Y.D.hood.spread,
    dist(x, y, z) {
      const S = section(Y, x)
      const zz = Math.sign(z) * Math.max(0, Math.abs(z) - S.wz)
      const yy = S.c + (y - S.c) / ((y < S.c ? VERT * FLAT : VERT) * S.hy)
      const d = t.dist(x, yy, zz / (W * S.sz)) * Math.min(VERT * FLAT * S.hy, 1)
      return -smin(-d, y, BELLY_K)
    },
  }
}

/** The head: an extruded rounded planform (a round snout), flat on top, the top dropping toward the snout, the sides
 * bulged. In head-local coordinates about HC. */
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
  const R = 0.6 * half
  const top = (x: number) => headTop(Y, x)
  const bot = (x: number) => -half + 0.016 * Y.hs * smooth(0.15 * L, 0.54 * L, x) + 0.02 * Y.hs * smooth(0.4 * L, 0.56 * L, x) ** 2
  const C = Y.HC
  return {
    name: 'head',
    k: 0.07 * Math.min(1, Y.hs * 1.1),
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

/** the head's top at head-local x (as headPart): level, dropping to the snout, rounding over its tip */
const headTop = (Y: Layout, lx: number) => {
  const H = Y.D.head
  return H.tall / 2 - (H.tall - H.snoutTall) * smooth(0, 0.54 * H.len, lx) - 0.03 * Y.hs * smooth(0.36 * H.len, 0.56 * H.len, lx) ** 2
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['back', 'belly', 'throat', 'band', 'mark', 'markLight', 'lip', 'chevron'] as const
export type Region = (typeof REGIONS)[number]

/** A palette: the colours (sRGB) and which markings it lays (each placed relative to the parts: the hood's own length
 * and back, the tile rows along the body). */
interface Palette {
  colors: Record<Region, Rgb>
  /** the spectacle on the hood's back */
  spectacle: boolean
  /** the hood front's two dark side spots */
  frontSpots: boolean
  /** the throat bands across the hood's front (as fractions of the hood's length), and the ventral bands behind it */
  throatBands: [number, number][]
  /** chevron bands along the back, pointing toward the head */
  chevrons: boolean
}

export const PALETTES: Record<CobraColours, Palette> = {
  // A — the spectacled cobra's own: tan-brown, a cream belly and throat, a dark throat band, the black-and-cream
  // spectacle and the hood front's two dark spots
  A: {
    colors: {
      back: [0xc0, 0x86, 0x4e],
      belly: [0xf6, 0xe4, 0xc0],
      throat: [0xfa, 0xee, 0xd4],
      band: [0x4e, 0x30, 0x22],
      mark: [0x26, 0x18, 0x14],
      markLight: [0xfc, 0xf2, 0xda],
      lip: [0xf2, 0xdc, 0xb0],
      chevron: [0xe6, 0xc6, 0x92],
    },
    spectacle: true,
    frontSpots: true,
    throatBands: [
      [0.56, 0.69],
      [1.06, 1.16],
    ],
    chevrons: false,
  },
  // B — pastel lilac, a peach belly and throat, a mint spectacle and mint throat band
  B: {
    colors: {
      back: [0xc6, 0xa8, 0xe6],
      belly: [0xff, 0xd0, 0xb0],
      throat: [0xff, 0xdc, 0xc2],
      band: [0x7e, 0xd6, 0xbc],
      mark: [0x3a, 0xb0, 0x94],
      markLight: [0xcc, 0xf6, 0xe4],
      lip: [0xff, 0xe2, 0xcc],
      chevron: [0xff, 0xd0, 0xb0],
    },
    spectacle: true,
    frontSpots: false,
    throatBands: [[0.58, 0.68]],
    chevrons: false,
  },
  // C — the fiesta king cobra's colours: olive-black with crisp cream-yellow chevrons along the body (no spectacle),
  // a marigold throat crossed by fuchsia bands
  C: {
    colors: {
      back: [0x36, 0x3a, 0x24],
      belly: [0xf2, 0xe2, 0x9c],
      throat: [0xf8, 0xaa, 0x1e],
      band: [0xd8, 0x1e, 0x7a],
      mark: [0x1c, 0x1e, 0x14],
      markLight: [0xf6, 0xe8, 0x9e],
      lip: [0xf4, 0xe4, 0xa6],
      chevron: [0xf4, 0xe0, 0x8a],
    },
    spectacle: false,
    frontSpots: false,
    throatBands: [
      [0.5, 0.6],
      [0.76, 0.86],
    ],
    chevrons: true,
  },
}

/** regions without paper: none (the fangs and the tongue are their own meshes) */
export const BARE_REGIONS: Region[] = []
export const paletteOf = (v: CobraVariant) => PALETTES[coloursOf(v)]
export const cobraPaper = (variant: CobraVariant): Paper => ({
  colors: REGIONS.map((r) => paletteOf(variant).colors[r]),
  tileW: TILE_W,
  tileH: TILE_H,
  vox: VOX,
})
const RI = (r: Region) => REGIONS.indexOf(r)

/**
 * The body's paper rows: the pattern table (the cascabel's). Rows run round the tube, TILE_H long along the rest spine
 * from the frame's start (row 0 at X0); a row has `n` tiles round it (the cross-section's perimeter over TILE_W),
 * every other row shifted half a tile (a brick bond, like scales). Each tile's colour is decided here at its centre (s
 * along, a round from the top), so a band's edge is always a tile's edge. The stage reads it per tile (snakePaper).
 */
export interface SnakeTable {
  /** COLS × rows bytes: the region per (column, row); column COLS − 1 holds the row's tile count */
  data: Uint8Array
  rows: number
}
export const TABLE_COLS = 128
/** a row's brick shift (in tiles), as the stage's shader lays it */
export const rowShift = (row: number) => 0.5 * (row % 2)
/** the tile angle round the tube: 0 on top, + toward its left (z), ±π under the belly */
const colAngle = (c: number, n: number, row: number) => ((c + 0.5 - rowShift(row)) / n - 0.5) * 2 * Math.PI
/** under the belly from this angle round (rad, arc-length angle); on the hood's front from FRONT_A (its whole face) */
const BELLY_A = 2.2
const FRONT_A = 1.85

function snakeTable(Y: Layout, P: Palette): SnakeTable {
  const S = Y.X0 - Y.tip
  const rows = Math.ceil(S / TILE_H) + 1
  const data = new Uint8Array(TABLE_COLS * rows)
  for (let row = 0; row < rows; row++) {
    const s = (row + 0.5) * TILE_H
    const half = sectionArc(section(Y, Y.X0 - s), 0, 1).half
    const n = Math.max(6, Math.min(TABLE_COLS - 2, Math.round((2 * half) / TILE_W)))
    data[row * TABLE_COLS + TABLE_COLS - 1] = n
    for (let c = 0; c < n; c++) data[row * TABLE_COLS + c] = RI(patternAt(Y, P, s, colAngle(c, n, row), half, S))
  }
  return { data, rows }
}

/** The region of the body's tile at s along from the head's back, at arc-length angle `a` round a section of half
 * perimeter `half`; `S` the body's length behind the head. */
function patternAt(Y: Layout, P: Palette, s: number, a: number, half: number, S: number): Region {
  const H = Y.D.hood
  const Lh = H.end - H.start
  const p = hoodP(H, s)
  const q = (s - H.start) / Lh
  // the signed arc from the dorsal midline
  const v = (a / Math.PI) * half
  const thr = BELLY_A + (FRONT_A - BELLY_A) * smooth(0, 0.35, p)
  if (Math.abs(a) > thr) {
    // the belly; over the hood its whole front is the throat, banded across
    for (const [b0, b1] of P.throatBands) if (q >= b0 && q < b1) return 'band'
    if (p > 0.04) {
      if (P.frontSpots && q > 0.3 && q < 0.48 && Math.abs(a) < thr + 0.32) return 'mark'
      return 'throat'
    }
    return 'belly'
  }
  if (P.spectacle && p > 0.02) {
    const r = spectacleAt(Y, s, v)
    if (r) return r
  }
  if (P.chevrons && s > H.start + 0.2 * Lh && s < S - 0.15) {
    // two tile rows per band, every CHEVRON.gap along the back, the sides swept back (the point toward the head)
    const u = s - H.start - CHEVRON.slope * Math.abs(v)
    if (u > 0 && u % CHEVRON.gap < CHEVRON.thick) return 'chevron'
  }
  return 'back'
}

/** the chevrons: spacing along the body (absolute: a longer body carries more), thickness (two tile rows), the sides'
 * sweep back per unit of arc out from the midline */
const CHEVRON = { gap: 0.3, thick: 0.05, slope: 0.55 }

/**
 * The spectacle on the hood's back (the Indian cobra's): two ocelli, cream drops ringed in black with a dark centre,
 * at the hood's widest, joined by a cream bridge outlined in black that sags toward the tail between them. Laid in the
 * hood's own terms (s along its length, v the arc out from the midline, sized by the hood's back half-arc), so it sits
 * right on any hood, wide or narrow.
 */
function spectacleAt(Y: Layout, s: number, v: number): Region | null {
  const H = Y.D.hood
  const Lh = H.end - H.start
  const Hh = Y.hoodArc
  const so = H.start + 0.5 * Lh
  const Rv = Math.max(0.058, 0.25 * Hh)
  const Rs = Math.max(0.09, 0.44 * Hh)
  const vo = Math.max(0.44 * Hh, 1.1 * Rv)
  const av = Math.abs(v)
  // (each ocellus a drop: rounder at its tail end, narrowing toward the head; its dark dot up near the head end)
  const ds = (s - so) / Rs
  const m = Math.hypot(ds, (av - vo) / (Rv * (1 - 0.18 * Math.max(0, -ds))))
  if (m < 1) {
    if (Math.hypot((s - (so - 0.3 * Rs)) / Rs, (av - vo) / Rv) < 0.3) return 'mark'
    return m < 0.7 ? 'markLight' : 'mark'
  }
  if (av < vo) {
    // the bridge leaves each ocellus low on its inner side and sags toward the tail between them: one figure with
    // the rings, the spectacles' U
    const sb = so + 0.62 * Rs + 0.42 * Rs * (1 - (av / vo) ** 2)
    const d = s - sb
    if (Math.abs(d) < 0.026) return 'markLight'
    if (d > -0.05 && d < 0.055) return 'mark'
  }
  return null
}

/** The head's region at a point (world): the chin and the jaw's underside in the belly's colour, pale lip scales on
 * both lips, the head's colour on top. */
function headRegion(Y: Layout, p: V3): Region {
  const lx = p[0] - Y.HC[0]
  const ly = p[1] - Y.HC[1]
  const lz = Math.abs(p[2] - Y.HC[2])
  const c = cutAt(Y, lx)
  if (ly < c - 0.03 * Y.hs || p[1] < 0.02) return 'belly'
  if (ly < c) return 'lip'
  // the upper lip's scales: a band over the cut, round the side of the head
  const side = lz > 0.5 * (Y.D.head.wide / 2) * (1 - 0.5 * Math.max(0, lx / Y.D.head.len))
  if (side && ly < c + 0.028 * Y.hs && lx > Y.hinge - 0.03) return 'lip'
  return 'back'
}

// ── bones ───────────────────────────────────────────────────────────────────
/** spine bones, from the neck to the tail; rib bones (the hood) on the first RIBS of them */
export const SPINE = 44
export const RIBS = 14
/** root · head · jaw · spine0 … spine(SPINE − 1) · rib0 … rib(RIBS − 1) */
export const BONES = ['root', 'head', 'jaw', ...Array.from({ length: SPINE }, (_, i) => `spine${i}`), ...Array.from({ length: RIBS }, (_, i) => `rib${i}`)]
export const ROOT_BONE = 0
export const HEAD_BONE = 1
export const JAW_BONE = 2
export const SPINE0 = 3
export const RIB0 = SPINE0 + SPINE
export const BONE_PARENT: number[] = [
  -1,
  SPINE0,
  HEAD_BONE,
  ...Array.from({ length: SPINE }, (_, i) => (i === 0 ? ROOT_BONE : SPINE0 + i - 1)),
  ...Array.from({ length: RIBS }, (_, i) => SPINE0 + i),
]

/** What the poses need of a design (plain numbers, baked with the spine). */
interface PoseDesign {
  wide: number
  rmax: number
  headTall: number
  headLen: number
  rear: Design['rear']
}

/** The rest spine: each bone's pivot, and the chain the poses lay (spine0 … spine(SPINE − 1), then the tail's tip). */
export interface Spine {
  pivots: V3[]
  /** the chain's rest points and their arc length from spine0 */
  chain: V3[]
  s: number[]
  /** the chain's whole length */
  length: number
  /** each rib's fold (its scale in z and y that takes the spread hood back to a round neck) */
  ribFold: [number, number][]
  design: PoseDesign
}

function spineOf(Y: Layout): Spine {
  const xh = Y.X0 + 0.02
  const x0 = xh - 0.1
  const xl = Y.tip + 0.07
  const xe = Y.tip + 0.012
  const pivots: V3[] = BONES.map(() => [0, 0, 0] as V3)
  const at = (x: number): V3 => [x, axisAt(Y, x), 0]
  pivots[HEAD_BONE] = at(xh)
  pivots[JAW_BONE] = add(Y.HC, [Y.hinge, cutAt(Y, Y.hinge), 0])
  const chain: V3[] = []
  for (let i = 0; i < SPINE; i++) {
    const p = at(x0 - ((x0 - xl) * i) / (SPINE - 1))
    pivots[SPINE0 + i] = p
    chain.push(p)
  }
  chain.push(at(xe))
  for (let i = 0; i < RIBS; i++) pivots[RIB0 + i] = [...chain[i]!]
  const s = [0]
  for (let i = 1; i < chain.length; i++) s.push(s[i - 1]! + Math.hypot(...sub(chain[i]!, chain[i - 1]!)))
  // each rib folds the stretch behind its pivot: the fold measured at that stretch's middle
  const ribFold: [number, number][] = Array.from({ length: RIBS }, (_, i) => {
    const S = section(Y, (chain[i]![0] + chain[i + 1]![0]) / 2)
    return [1 / (S.sz + S.wz / (S.W * S.r)), 1 / S.hy]
  })
  const D = Y.D
  return {
    pivots,
    chain,
    s,
    length: s[s.length - 1]!,
    ribFold,
    design: { wide: D.wide, rmax: Math.max(...D.radius.map((q) => q[1])), headTall: D.head.tall, headLen: D.head.len, rear: D.rear },
  }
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
  return (p: V3): Float64Array => {
    w.fill(0)
    const x = p[0]
    if (x >= xs[0]!) {
      // the neck in front of spine0, into the head
      const k = smooth(xh - 0.06, xh + 0.05, x)
      w[HEAD_BONE] = k
      w[SPINE0] = 1 - k
    } else {
      // bone i owns the segment behind its pivot; each joint shared half and half, easing over half a segment
      let i = 0
      while (i < SPINE - 1 && x < xs[i + 1]!) i++
      const x0 = xs[i]!
      const x1 = xs[i + 1] ?? x0 - 0.1
      const u = Math.min(1, (x0 - x) / (x0 - x1 || 1))
      const front = i === 0 ? 0 : 0.5 * (1 - smooth(0, 0.5, u))
      const back = i === SPINE - 1 ? 0 : 0.5 * smooth(0.5, 1, u)
      w[SPINE0 + i] = 1 - front - back
      if (i > 0) w[SPINE0 + i - 1] = front
      if (i < SPINE - 1) w[SPINE0 + i + 1] = back
    }
    // the hood: the first RIBS spine bones hand their weights to their ribs (same pivots; a rib only scales)
    for (let i = 0; i < RIBS; i++) {
      w[RIB0 + i] = w[SPINE0 + i]!
      w[SPINE0 + i] = 0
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
const EYE_TURN = 0.4
/** the nostrils: commas at the snout's front corners, a round head and a slimmer tail sweeping back (× the head's
 * scale) */
const NOSTRIL_HEAD: V3 = [0.0085, 0.0062, 0.0075]
const NOSTRIL_TAIL: V3 = [0.012, 0.0036, 0.0055]
/** the notch at the lips' front the tongue slides through */
const NOTCH: V3 = [0.012, 0.0072, 0.0105]
/** the upper lip's bead: a soft ridge just over the mouth's cut (head-local: height over the cut, width, height) */
const BEAD = { over: 0.0095, w: 0.0075, h: 0.0035 }
const CARVE_SHADE = { dark: 0.45, depth: 0.01 }

/** the ink: the mouth's line where ink < 0.0028 (a plum line, a darker core), the nostrils (near black deepest), the
 * lining's edge, the palate / floor's pale pink, the tongue's sheath, then the throat's ramp to plum */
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

/** The fangs (a cobra's are short and fixed at the front of the upper jaw): rooted `back` from the nose and `out` from
 * the middle, `len` long; laid back inside the upper jaw when it's shut, turned down (`open`) as it opens. And the
 * tongue: a thin forked ribbon lying at the seam behind the notch, sliding out `out` for a flick. All × the head's
 * scale (the stage reads them from the model). */
export interface FangSpec {
  back: number
  out: number
  up: number
  len: number
  r: number
  curve: number
  folded: number
  open: number
}
export interface TongueSpec {
  len: number
  fork: number
  w: number
  tine: number
  spread: number
  out: number
  inside: number
}
const fangSpec = (hs: number): FangSpec => ({ back: 0.052 * hs, out: 0.034 * hs, up: 0.012 * hs, len: 0.052 * hs, r: 0.0085 * hs, curve: 0.01 * hs, folded: -1.5, open: 0.12 })
const tongueSpec = (hs: number): TongueSpec => ({ len: 0.17 * hs, fork: 0.05 * hs, w: 0.013 * hs, tine: 0.0045 * hs, spread: 0.013 * hs, out: 0.14 * hs, inside: 0.02 * hs })

/** the membranes at the mouth's corners: `reach` forward of the hinge (× the head's scale), `inset` in from the lip, a
 * concave front edge (`notch`), `cols` × `rows`; shaded darker toward the hinge and in the fold */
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

/** Eyes, nostrils, the notch, the lip bead and the mouth's cut, on the plain field `f` (the cascabel's face, without
 * its heat pits and brow ridges). */
function face(f: Field, Y: Layout, eyeScale: number, fang: FangSpec, tongue: TongueSpec) {
  const C = Y.HC
  const at = (l: V3): V3 => add(C, l)
  const S = eyeScale
  const hs = Math.max(0.75, Y.hs)
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const { p, n } = hitSurface(f, at([Y.eye[0], Y.eye[1], 0]), norm([0.3, 0.05, side]))
    const nt = norm(add(n, [EYE_TURN, 0, 0]))
    return { p: add(p, n, -EYE_SINK * S), n: nt, up: [0, 1, 0], fwd: [1, 0, 0] }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * S), r: SOCKET_R * S }))
  const L = Y.D.head.len
  const carves: Part[] = []
  for (const side of [1, -1]) {
    // nostrils: at the snout's front corners, the tails sweeping back and a little up
    const tipY = (headTop(Y, 0.5 * L) + cutAt(Y, 0.5 * L)) / 2 + 0.006 * hs
    const { p, n } = hitSurface(f, at([0.36 * L, tipY, 0]), norm([1, 0.05, side * 0.95]))
    const along = norm(tangent([-1, 0.25, 0], n))
    const across = cross(n, along)
    carves.push(ellipsoid('nostril', add(p, n, 0.003 * hs), mul(NOSTRIL_HEAD, hs), 0, [along, across, n]))
    carves.push(ellipsoid('nostril', add(add(p, along, 0.011 * hs), n, 0.002 * hs), mul(NOSTRIL_TAIL, hs), 0, [along, across, n]))
  }
  const notch = (() => {
    const cy = cutAt(Y, 0.5 * L)
    const { p } = hitSurface(f, at([0.3 * L, cy, 0]), [1, 0, 0])
    return ellipsoid('notch', p, mul(NOTCH, hs), 0)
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
    const off = (ly - cutAt(Y, lx) - BEAD.over * hs) / (BEAD.w * hs)
    if (Math.abs(off) > 3) return d
    return d - BEAD.h * hs * Math.exp(-off * off) * smooth(Y.hinge, Y.hinge + 0.05, lx)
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
    // across the lip, continuously: d < 0 on the outer surface (the line along the seam, fading out behind the corners),
    // 0 … RIM_DARK a dark rim just inside the lips, then the lining, darkening into a round throat at the back
    const d = inside - Math.max(0, above)
    if (d <= 0 || above > 0.02) {
      const fade = smooth(Y.hinge + 0.012, Y.hinge - 0.004, l[0]) * INK.clear
      return Math.min(ink, INK.clear, Math.max(0, -d) + fade)
    }
    if (d < RIM_DARK) return INK.rim * Math.min(1, d / 0.004)
    // (a rounded dark throat at the back middle, pink round it: a band right across read as a wall)
    const r = Math.hypot((l[0] - Y.hinge) / (0.17 * Y.hs), l[2] / (0.36 * Y.D.head.wide))
    let v = INK.throat + (INK.pale - INK.throat) * smooth(0.25, 1, r)
    // the floor's tongue sheath: a groove of deeper pink down its middle
    if (part === 'jaw' && Math.abs(l[2]) < 0.011 * hs && l[0] > Y.hinge + 0.07 * Y.hs && l[0] < 0.5 * Y.D.head.len - 0.03 * hs) v = Math.min(v, INK.sheath)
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
  const fangRoot = at([L2 - fang.back, cutAt(Y, L2 - fang.back) + fang.up, 0])
  const tongueTip = at([L2 + 0.02 * hs - tongue.inside, cutAt(Y, L2) - 0.0015, 0])
  const bite: V3 = at([L2 - 0.075 * Y.hs, cutAt(Y, L2 - 0.075 * Y.hs), 0])
  return { eyes, head, jaw, jawBox, inkAt, shadeAt, nearMouth, nearestCarve, lipEdge, fangRoot, tongueTip, bite, nearHead }
}

/** The fangs as one mesh, in their pivot's space (the root line through the origin): each a short curved cone pointing
 * down (−y) with a slight backward hook, at z = ±out. The stage turns them about z (folded … open). */
function fangGeometry(F: FangSpec) {
  const segs = 8
  const rings = 6
  const pos: number[] = []
  const idx: number[] = []
  for (const side of [1, -1]) {
    const base = pos.length / 3
    for (let i = 0; i <= rings; i++) {
      const t = i / rings
      const c: V3 = [-F.curve * t * t, -F.len * t, side * F.out]
      const r = i === rings ? 0.0005 : F.r * (1 - t) ** 0.75 + 0.0007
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
    pos.push(0, 0.004, side * F.out)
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
function tongueGeometry(T: TongueSpec) {
  const pos: number[] = []
  const idx: number[] = []
  const steps = 10
  for (let i = 0; i <= steps; i++) {
    const x = -T.len + ((T.len - T.fork) * i) / steps
    const w = T.w * (0.85 + 0.15 * (i / steps))
    pos.push(x, 0, -w / 2, x, 0, w / 2)
  }
  for (let i = 0; i < steps; i++) {
    const a = i * 2
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
  }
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
/** the share of sampled flaps kept (the back's silhouette only, sparse; off by default: the tiles read as scales) */
const FLAP_KEEP = 0.07
const FLAP_OWN = 0.8

function bodyFlaps(Y: Layout, body: THREE.BufferGeometry, table: SnakeTable, fs: OutlineFlapSettings, plain: Field, weights: (p: V3) => Float64Array, pal: Record<Region, Rgb>): Flap[][] {
  const flaps = outlineFlaps(
    body,
    fs,
    (p) => {
      const s = Y.X0 - p[0]
      if (s < 0.15 || p[0] < Y.tip + 0.2) return null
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
  const S = section(Y, p[0])
  const { a } = sectionArc(S, p[2], p[1] - S.c)
  const x = (a / (2 * Math.PI) + 0.5) * n + rowShift(row)
  const c = ((Math.floor(x) % n) + n) % n
  return REGIONS[table.data[row * TABLE_COLS + c]!]!
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Cobra {
  /** the whole body but the lower jaw, skinned to BONES; `ink`, `shade`, and the paper frame (`tileFrame`, `tileAxis`:
   * on, for the tube behind the head, the rows round the body) */
  body: THREE.BufferGeometry
  /** the lower jaw, a solid of its own on the jaw bone */
  jaw: THREE.BufferGeometry
  /** the mouth's corner membranes, vertex colours */
  cheeks: THREE.BufferGeometry
  /** the fangs (in their pivot's space) and their pivot (rest) */
  fangs: THREE.BufferGeometry
  fangRoot: V3
  fang: FangSpec
  /** the tongue (tip at the origin) and where its tip lies drawn in (rest) */
  tongue: THREE.BufferGeometry
  tongueTip: V3
  tongueSpec: TongueSpec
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
}

export function buildCobra(variant: CobraVariant, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null = null): Cobra {
  const D = DESIGN
  const P = paletteOf(variant)
  const Y = layout(D)
  const pal = P.colors
  const parts: Part[] = [bodyPart(Y), headPart(Y)]
  const plain = fieldOf(parts)
  const fang = fangSpec(Y.hs)
  const tng = tongueSpec(Y.hs)
  const fc = face(plain, Y, D.eye, fang, tng)
  const sp = spineOf(Y)
  const weights = skinner(Y, sp, 'body')
  const jawWeights = skinner(Y, sp, 'jaw')
  const table = snakeTable(Y, P)

  const rmax = Math.max(...D.radius.map((q) => q[1]))
  const zMax = Math.max(D.head.wide / 2, D.wide * rmax * D.hood.spread) + 0.06
  const min: V3 = [Y.tip - 0.04, -0.03, -zMax]
  const max: V3 = [Y.nose + 0.04, Math.max(Y.HC[1] + D.head.tall / 2 + 0.05, 2.1 * rmax + 0.03), zMax]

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
      shade[i] = fc.shadeAt(p)
      const on = part === 'head' && p[0] < Y.X0 ? 1 : 0
      const S = section(Y, p[0])
      const { a } = sectionArc(S, p[2], p[1] - S.c)
      frame.set([Math.cos(a), Math.sin(a), Math.max(0, Y.X0 - p[0]), on], i * 4)
      axis.set([-1, 0, 0], i * 3)
      // pinned: the lips' rim and the line, the nostrils; not the mouth's pink inside (its ink is a smooth ramp the
      // simplifier weighs)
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
      const reach = M.reach * Y.hs * (1 - M.notch * bow)
      for (let j = 0; j <= M.cols; j++) {
        const a = j / M.cols
        const lx = Y.hinge + 0.004 + reach * a
        const e = fc.lipEdge(side, lx)
        const p: V3 = [e[0], e[1], e[2] - side * M.inset * Y.hs]
        cheekPos.push(...p)
        const wh = weights(p)
        const wj = jawWeights(p)
        cheekW.push(wh.map((w, k) => w + (wj[k]! - w) * v))
        const along = (reach * a) / (M.reach * Y.hs)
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

  // the region grid (the head's paper, and the flaps' colours)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((max[i]! - min[i]!) / VOX) + 1) as V3
  const data = new Uint8Array(dims[0] * dims[1] * dims[2])
  for (let k = 0; k < dims[2]; k++)
    for (let j = 0; j < dims[1]; j++)
      for (let i = 0; i < dims[0]; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        const r: Region = p[0] >= Y.X0 ? headRegion(Y, p) : tableRegion(Y, table, p)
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
    fangs: fangGeometry(fang),
    fangRoot: fc.fangRoot,
    fang,
    tongue: tongueGeometry(tng),
    tongueTip: fc.tongueTip,
    tongueSpec: tng,
    tiles,
    table,
    eyes: fc.eyes,
    flaps,
    spine: sp,
    bite: fc.bite,
    X0: Y.X0,
    headC: Y.HC,
  }
}

/** The rest spine (cheap: no meshing), for framing and checking poses. */
export const cobraSpine = () => spineOf(layout(DESIGN))

// ── pose ────────────────────────────────────────────────────────────────────
export interface CobraPose {
  /** the chain's points (spine0 … spine(SPINE − 1), the tail's tip), placed in cobra space */
  path: V3[]
  /** the head's turn (+ = toward its left, 0 = facing +x), pitch (+ = snout up) and roll (+ = its left side down) */
  head: V3
  /** the jaw's opening (rad) */
  jaw: number
  /** the tongue: how far out (0 … 1), and its flick (rad, + = up) */
  tongue: number
  flick: number
  /** the swallowed egg's bulge: where along the rest spine (x) and how much (model units) */
  bulge: [number, number]
  /** the hood: 0 folded flat along the neck, 1 spread wide */
  hood: number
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
export interface CobraAmount {
  body: number
  head: number
  tongue: number
  hood: number
  jaw: number
  rate: number
}
export const COBRA_AMOUNT: CobraAmount = { body: 1, head: 1, tongue: 1, hood: 1, jaw: 1, rate: 1 }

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

/** the tongue's flick: out (0 … 1) and its waggle, `u` s into a flick (0.75 s long) */
const flickAt = (u: number): [number, number] => {
  if (u < 0 || u > 0.75) return [0, 0]
  const out = smooth(0, 0.12, u) * (1 - smooth(0.6, 0.75, u))
  return [out, 0.22 * Math.sin(u * 2 * Math.PI * 9) * out]
}

/** the chain's lift at arc length s: the neck's `neck` easing down by `neckTo`, the tail's last `tailLen` rising to
 * `tail` */
const easeLift = (s: number, len: number, neck: number, neckTo: number, tail: number, tailLen: number) =>
  neck * (1 - smooth(0.02, neckTo, s)) + tail * smooth(len - tailLen, len, s) ** 1.6

// ── the reared stance ────────────────────────────────────────────────────────
/** The views' plan: the reared column stands on the origin (the base of its bend), turned DISPLAY_YAW toward the
 * viewer's side (+z) so the hood shows; the body lies back from it along −x in a loose S. (The head's turn runs the
 * other way: a turn about +y takes +x toward −z, so the head faces the hood's way at −DISPLAY_YAW.) */
export const DISPLAY_YAW = 0.6
/** the reared column: its lean (rad over the forward horizontal: a little forward of upright, so the hood's back faces
 * back), the neck's angle at its top (curving over to the level head); the ground S behind it (amp rad of heading, a
 * wavelength, where it starts, the tail's curl over its last tailLen) */
const REAR = { lean: 1.44, nod: 0.72, amp: 0.85, wave: 2.1, start: 0.3, curl: 1.3, tailLen: 0.7 }

interface Rear {
  /** how far reared (0 lying, the front stretched forward on the ground; 1 the full column) */
  k: number
  /** the column's top swung sideways (model units) */
  sway: number
  /** the mock strike: the column's upper part thrown forward and down (0 … 1) */
  strike: number
  /** the column's turn about y (rad, + toward +z) */
  yaw: number
}

/**
 * The reared stance as a path: the body's back part lies on the ground in a loose S running back from the origin, the
 * front `rear.front` rises from it: lying flat forward for the stretch it doesn't need, bending up over `bend`, standing
 * a little forward of upright, and curving over at its top toward the level head. Laid from the tail along the curve
 * at the exact bone lengths (followCurve), so as it rears the body stays where it lies and the head draws up and back.
 */
function rearPath(sp: Spine, r: Rear): V3[] {
  const R = sp.design.rear
  const F = R.front
  const kk = smooth(0, 0.35, r.k)
  const flat = (1 - r.k) * (F - R.bend - R.top)
  const phi = (s: number) =>
    kk * (REAR.lean * smooth(flat, flat + R.bend, s) - (REAR.lean - REAR.nod) * smooth(F - R.top, F, s)) - r.strike * smooth(0.3 * F, F, s)
  const fwd: V3 = [Math.cos(r.yaw), 0, Math.sin(r.yaw)]
  const side: V3 = [-Math.sin(r.yaw), 0, Math.cos(r.yaw)]
  const STEP = 0.01
  // the front, from the base up (a gentle bow in plan while it lies flat)
  const front: V3[] = [[0, 0, 0]]
  let p: V3 = [0, 0, 0]
  for (let s = 0; s < F + 0.25; s += STEP) {
    const f = phi(s + STEP / 2)
    const bow = (1 - kk) * 0.35 * Math.sin((Math.PI * s) / F)
    const h = Math.cos(f) * STEP
    const dir = add(mul(fwd, Math.cos(bow)), side, Math.sin(bow))
    p = add(add(p, dir, h), [0, Math.sin(f) * STEP, 0])
    front.push(p)
  }
  const yTop = Math.max(0.05, front[Math.min(front.length - 1, Math.round(F / STEP))]![1])
  if (r.sway) for (const q of front) Object.assign(q, add(q, side, r.sway * Math.max(0, q[1] / yTop) ** 1.5))
  // the ground, from the base back to the tail: heading toward the tail
  const Lg = Math.max(0.2, sp.length - F)
  const th = (s: number) =>
    Math.PI + r.yaw * (1 - smooth(0, 0.5, s)) + REAR.amp * smooth(REAR.start, REAR.start + 0.5, s) * Math.sin((2 * Math.PI * (s - REAR.start)) / REAR.wave) + REAR.curl * smooth(Lg - REAR.tailLen, Lg, s)
  const ground: V3[] = [[0, 0, 0]]
  let g: V3 = [0, 0, 0]
  for (let s = 0; s < Lg; s += STEP) {
    const t = th(s + STEP / 2)
    g = [g[0] + Math.cos(t) * STEP, 0, g[2] + Math.sin(t) * STEP]
    ground.push(g)
  }
  return followCurve(sp, [...ground.reverse(), ...front.slice(1)], true)
}

/** The frozen display pose: reared full height, the hood spread, the head level facing out over it. */
export function displayPose(sp: Spine): CobraPose {
  return { path: rearPath(sp, { k: 1, sway: 0, strike: 0, yaw: DISPLAY_YAW }), head: [-DISPLAY_YAW, 0, 0], jaw: 0, tongue: 0, flick: 0, bulge: [0, 0], hood: 1 }
}

/** Idle: half reared, breathing, the head swaying and looking about, the hood half spreading and folding, the tongue
 * flicking every couple of seconds. */
export function idlePose(t: number, sp: Spine, a: CobraAmount = COBRA_AMOUNT): CobraPose {
  const tt = t * a.rate
  const breath = Math.sin((2 * Math.PI * tt) / 3.6)
  const sway = a.body * 0.05 * Math.sin((2 * Math.PI * tt) / 5.2) * sp.design.rear.front
  const path = rearPath(sp, { k: 0.5 + a.body * 0.03 * breath, sway, strike: 0, yaw: DISPLAY_YAW })
  const [out, flick] = flickAt(tt % 2.3)
  const hood = 0.2 + 0.4 * smooth(-0.6, 0.6, Math.sin((2 * Math.PI * tt) / 6.4))
  return {
    path,
    head: [-DISPLAY_YAW + a.head * 0.2 * Math.sin((2 * Math.PI * tt) / 7), a.head * 0.05 * Math.sin((2 * Math.PI * tt) / 5.3), a.head * 0.05 * Math.sin((2 * Math.PI * tt) / 6.1)],
    jaw: 0,
    tongue: a.tongue * out,
    flick: a.tongue * flick,
    bulge: [0, 0],
    hood: Math.min(1, a.hood * hood),
  }
}

/** one hood display (s) */
const HOOD_SHOW = 9.6
/** The hood clip's timing: rears (0.3 … 1.5), spreads (1.1 … 1.8), sways and hisses (2.0 … 4.6), the mock strike
 * (its peak at `strike`), lowers and folds (7.2 … 8.9). */
export const HOOD_TIMES = { period: HOOD_SHOW, spread: 2.2, hiss: 3.2, strike: 5.25 }

/**
 * The hood display: from lying, the front third rears straight up and the hood spreads wide; it sways side to side
 * with the head turning to keep its eyes on you, hisses with the mouth a little open, throws a mock strike (the column
 * pitched forward and down, the jaw wide, back up at once), then sinks and folds the hood.
 */
export function hoodPose(t: number, sp: Spine, a: CobraAmount = COBRA_AMOUNT): CobraPose {
  const u = (t * a.rate) % HOOD_SHOW
  const k = keyed(
    [
      [0, 0],
      [0.3, 0],
      [1.5, 1],
      [7.2, 1],
      [8.9, 0],
    ],
    u,
  )
  const hood = keyed(
    [
      [0, 0],
      [1.1, 0],
      [1.8, 1],
      [7.0, 1],
      [7.8, 0],
    ],
    u,
  )
  const swayOn = smooth(1.9, 2.4, u) * (1 - smooth(4.4, 4.8, u))
  const sway = a.body * 0.09 * sp.design.rear.front * swayOn * Math.sin((2 * Math.PI * (u - 1.9)) / 1.25)
  const strike = keyed(
    [
      [0, 0],
      [4.8, 0],
      [5.0, -0.12],
      [5.25, 1],
      [5.45, 1],
      [6.0, 0],
    ],
    u,
  )
  const jaw = keyed(
    [
      [0, 0],
      [2.5, 0],
      [2.7, 0.22],
      [3.6, 0.22],
      [3.8, 0],
      [5.05, 0],
      [5.2, 0.9],
      [5.45, 0.9],
      [5.75, 0],
    ],
    u,
  )
  const path = rearPath(sp, { k, sway, strike: a.body * Math.max(0, strike) * 0.85, yaw: DISPLAY_YAW })
  // the head keeps facing out while the column sways (turned back against it a little), dips at the strike
  const [out, flick] = flickAt(u - 6.4)
  return {
    path,
    head: [-DISPLAY_YAW + a.head * 0.5 * (sway / Math.max(0.1, sp.design.rear.front)), a.head * (-0.28 * Math.max(0, strike) + 0.06 * Math.min(0, strike)), 0],
    jaw: a.jaw * jaw,
    tongue: a.tongue * out,
    flick: a.tongue * flick,
    bulge: [0, 0],
    hood: Math.min(1, a.hood * hood),
  }
}

// ── lying: slither, eat, coil ────────────────────────────────────────────────
/** the lying pose: the neck lifted `neck` (× the head's height), the body in a loose wide S back from the head (at
 * LIE_AT), the tail's end lifted a little */
const LIE = { neck: 1.3, neckTo: 0.6, amp: 0.85, wave: 2.1, start: 0.35, tail: 0.04, tailLen: 0.5 }
const LIE_AT: [number, number] = [0.45, 0.05]

const lieHeading = (amp: number) => (s: number) => Math.PI + amp * smooth(LIE.start, LIE.start + 0.35, s) * Math.sin((2 * Math.PI * (s - LIE.start)) / LIE.wave)

export function liePose(sp: Spine): CobraPose {
  const L = sp.length
  return {
    path: layPath(sp, lieHeading(LIE.amp), (s) => easeLift(s, L, LIE.neck * sp.design.headTall, LIE.neckTo, LIE.tail, LIE.tailLen), 0, LIE_AT),
    head: [0, 0, 0],
    jaw: 0,
    tongue: 0,
    flick: 0,
    bulge: [0, 0],
    hood: 0,
  }
}

/** one slither wave (s) and its wavelength; the sway grows over the first `grow`, eases over the last `ease`; the tail's
 * last `tailLen` lifts (arc lengths, absolute: the longer body carries more waves) */
const SLITHER = { period: 1.7, wave: 1.46, amp: 0.62, neck: 0.6, tail: 0.04, tailLen: 0.4, grow: 1.32, ease: 0.88 }

/**
 * Slithering in place: lateral undulation with each segment following the travelling S path (the heading at arc s is
 * the path's heading s behind the head, the path sliding back as the snake moves on), the amplitude growing toward the
 * middle, the head held low and level just off the ground, the hood folded flat, a flick now and then.
 */
export function slitherPose(t: number, sp: Spine, a: CobraAmount = COBRA_AMOUNT): CobraPose {
  const L = sp.length
  const lam = SLITHER.wave
  const v = lam / SLITHER.period
  const tt = t * a.rate
  const amp = (s: number) => a.body * SLITHER.amp * (0.18 + 0.82 * smooth(0, SLITHER.grow, s)) * (1 - 0.25 * smooth(L - SLITHER.ease, L, s))
  const heading = (s: number) => Math.PI + amp(s) * Math.sin((2 * Math.PI * (v * tt - s)) / lam)
  const path = layPath(sp, heading, (s) => easeLift(s, L, SLITHER.neck * sp.design.headTall, 0.35, SLITHER.tail, SLITHER.tailLen), 0, LIE_AT)
  const [out, flick] = flickAt((tt % 2.6) - 1.4)
  return {
    path,
    head: [a.head * 0.05 * Math.sin((2 * Math.PI * tt) / SLITHER.period), 0, 0],
    jaw: 0,
    tongue: a.tongue * out,
    flick: a.tongue * flick,
    bulge: [0, 0],
    hood: 0,
  }
}

/** the eat clip's head: the neck's lift while it eats (× the head's height) and the snout's pitch up at the gape */
const EAT_HEAD = { neck: 1.0, up: 0.55 }
/** one meal (s) */
const EAT = 6.4
/** how wide the jaw gapes (rad, ≈ 80°: a snake's gape) */
const GAPE = 1.38
/** The eat clip's timing, for the stage: the egg lies on the ground until `reach` (the jaws round it), slides into the
 * mouth until `gone`; the bulge runs down the neck from `gone` to `down`; `open` is the widest moment (screenshots). */
export const EAT_EGG = { period: EAT, reach: 1.45, gone: 2.55, down: 4.4, open: 1.3 }
/** how far the egg slides into the mouth by `gone` (× the head's scale, back along the head from the bite) */
export const EGG_SLIDE = 0.13

/**
 * Eating a paper egg, head first: from lying, the head lowers to the egg on the ground, the jaw opens WIDE (≈ 80°),
 * the jaws close round the egg and walk it in (a few gulps), the head lifts, and a lump travels down the neck.
 */
export function eatPose(t: number, sp: Spine, a: CobraAmount = COBRA_AMOUNT): CobraPose {
  const L = sp.length
  const u = (t * a.rate) % EAT
  const tall = sp.design.headTall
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
  const neck = (LIE.neck + (EAT_HEAD.neck - LIE.neck) * down) * tall
  const anchor = Math.round(SPINE * 0.45)
  const lie = held(sp, 'lie').path[anchor]!
  const path = layPath(sp, lieHeading(LIE.amp), (s) => easeLift(s, L, neck, LIE.neckTo, LIE.tail, LIE.tailLen), anchor, [lie[0], lie[2]])
  // the lump: from the throat back down the neck, swelling in and easing out
  const k = smooth(EAT_EGG.gone - 0.1, EAT_EGG.down, u)
  const xh = sp.pivots[HEAD_BONE]![0]
  const bulgeX = xh - 0.1 - 0.75 * k
  const bulgeAmp = 0.07 * (sp.design.headLen / 0.45) * smooth(EAT_EGG.gone - 0.2, EAT_EGG.gone + 0.2, u) * (1 - smooth(EAT_EGG.down - 0.3, EAT_EGG.down + 0.3, u))
  return {
    path,
    head: [0, a.head * pitch, 0],
    jaw: a.jaw * GAPE * open,
    tongue: 0,
    flick: 0,
    bulge: [bulgeX, bulgeAmp * a.body],
    hood: 0,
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
export function applyPose(bones: THREE.Bone[], pose: CobraPose, sp: Spine) {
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
  // the hood's ribs: folded (their fold scale) … spread (1)
  const h = Math.min(1, Math.max(0, pose.hood))
  for (let i = 0; i < RIBS; i++) {
    const rib = bones[RIB0 + i]!
    const [fz, fy] = sp.ribFold[i]!
    rib.position.set(0, 0, 0)
    rib.quaternion.identity()
    rib.scale.set(1, fy + (1 - fy) * h, fz + (1 - fz) * h)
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
}

/** The eye blinks (a snake has no lids; this is the head's scale over the eye, quick and rare): every 3–4 s at uneven
 * gaps with the odd double blink, over one BLINK_PERIOD (s, repeating). */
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

// ── the coil (the cascabel's flat spiral) ─────────────────────────────────────
/**
 * A pose's shape in the chain's own terms: each bone's heading (`th`, rad, as layPath's: π = toward −x; unwrapped along
 * the chain, so a coil winds on past 2π) and each chain point's lift over its rest height. Laid by layShape at the exact
 * bone lengths. Two shapes mix bone by bone, so a snake winding in or out never crosses itself.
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
/** the body's half width at arc length s (the hood folded) */
const halfWidth = (sp: Spine, s: number) => sp.design.wide * radiusAtS(sp, s)

/**
 * Lays the chain along a curve at exact bone lengths: `C` a dense polyline of (x, lift, z); chain point 0 (or, with
 * `fromTail`, the last) on its first point, each next point where the bone's length reaches the curve again.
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
 * turn by turn the radius grows by the two half widths side by side plus `gap`, so the turns rest against each other
 * whatever the body's girth there. Returns (x, 0, z) points from arc length s0 up to s1.
 */
interface Spiral {
  pts: V3[]
  arc: number[]
}
function spiralCurve(sp: Spine, c: [number, number], r0: number, a0: number, dir: number, s0: number, s1: number, gap: number): Spiral {
  const STEP = 0.01
  let prev: { a: number[]; s: number[] } | null = null
  let C: V3[] = []
  // (three passes: a point on the first turn is spaced by its neighbour one turn out, known from the pass before)
  for (let pass = 0; pass < 3; pass++) {
    C = []
    const as: number[] = []
    const ss: number[] = []
    const sAt = (list: { a: number[]; s: number[] }, a: number) => {
      const j = list.a.findIndex((x) => x >= a)
      return j < 0 ? list.s[list.s.length - 1]! : list.s[j]!
    }
    let r = r0
    let a = 0
    let s = s0
    while (s < s1) {
      C.push([c[0] + r * Math.cos(a0 + dir * a), 0, c[1] + r * Math.sin(a0 + dir * a)])
      as.push(a)
      ss.push(s)
      const partner = a >= 2 * Math.PI ? sAt({ a: as, s: ss }, a - 2 * Math.PI) : prev ? sAt(prev, a + 2 * Math.PI) : s + 2 * Math.PI * (r + 0.15)
      const d = halfWidth(sp, s) + halfWidth(sp, partner) + gap
      const da = STEP / r
      r += (d * da) / (2 * Math.PI)
      a += da
      s += STEP
    }
    prev = { a: as, s: ss }
  }
  return { pts: C, arc: prev!.s }
}

/** the path turned about (c) so the head faces +x (its first bone runs straight back toward −x) */
function faceForward(P: V3[], c: [number, number]): V3[] {
  const th = Math.atan2(P[1]![2] - P[0]![2], P[1]![0] - P[0]![0])
  const ang = Math.PI - th
  const co = Math.cos(ang)
  const si = Math.sin(ang)
  return P.map((p) => {
    const x = p[0] - c[0]
    const z = p[2] - c[1]
    return [c[0] + co * x - si * z, p[1], c[1] + si * x + co * z] as V3
  })
}

/**
 * The coil: a flat spiral on the ground like a cinnamon roll, the tail on the outside. The neck comes up out of the
 * middle and lies across the top (the head resting on the turns, facing +x); from the spiral's start the body winds
 * out, each turn against the one inside it. Sized by the girth (the cascabel's numbers at its 0.177), the inner radius
 * kept to at least 1.6 bone lengths so the bones round it.
 */
function spiralCoil(sp: Spine): V3[] {
  const L = sp.length
  const g = sp.design.rmax / 0.177
  const bone = sp.s[1]! - sp.s[0]!
  const S = { r0: Math.max(0.2 * g, 1.6 * bone), gap: 0.05 * g, root: 0.1 * g, rest: 1.64 * sp.design.rmax, neck: 0.11 * g, tail: 0.08, tailLen: 0.5 }
  const S0: V3 = [-S.r0, 0, 0]
  const neck = bezier([S.root, S.rest, 0], [-S.neck, 0, 0], S0, [0, 0, -S.neck], 40)
  const s0 = polyLength(neck)
  const spiral = spiralCurve(sp, [0, 0], S.r0, Math.PI, 1, s0, L + 0.3, S.gap)
  spiral.pts.forEach((p, j) => (p[1] = S.tail * smooth(L - S.tailLen, L, spiral.arc[j]!) ** 1.6))
  return faceForward(followCurve(sp, [...neck, ...spiral.pts.slice(1)]), [0, 0])
}

/** where the coil sits (x, z) and the chain point the wind is laid from (the middle) */
const COIL_AT: [number, number] = [-0.2, -0.05]
const COIL_ANCHOR = Math.round(SPINE * 0.48)

interface Held {
  path: V3[]
  shape: Shape
}
const heldMemo = new WeakMap<Spine, Map<string, Held>>()
const HELD = {
  coil: (sp: Spine) => spiralCoil(sp).map((p) => [p[0] + COIL_AT[0], p[1], p[2] + COIL_AT[1]] as V3),
  lie: (sp: Spine) => liePose(sp).path,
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

/** the head's turn (pose.head[0]) that faces it along the path's first bone */
const faceYaw = (P: V3[]) => Math.PI - Math.atan2(P[1]![2] - P[0]![2], P[1]![0] - P[0]![0])

/** `k` of the way from the lying pose to the coil (0 … 1), the shapes mixed bone by bone, laid from the middle */
function windPath(sp: Spine, k: number): V3[] {
  const d = held(sp, 'lie')
  const coil = held(sp, 'coil')
  const A = COIL_ANCHOR
  const a = d.path[A]!
  const b = coil.path[A]!
  const turn = 2 * Math.PI * Math.round((d.shape.th[0]! - coil.shape.th[0]!) / (2 * Math.PI))
  const m = smooth(0, 1, k)
  const sh: Shape = {
    th: d.shape.th.map((th, i) => th + (coil.shape.th[i]! + turn - th) * m),
    lift: d.shape.lift.map((l, i) => l + (coil.shape.lift[i]! - l) * smooth(0, 1, k * 2)),
  }
  return layShape(sp, sh, A, [a[0] + (b[0] - a[0]) * m, a[2] + (b[2] - a[2]) * m])
}

/** one coil cycle (s): lying out, winding in, holding a few breaths, unwinding */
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
 * Coiling up: from lying the body winds into the spiral (the shapes mixed bone by bone, so it winds as a spiral
 * closing, never crossing itself), the head coming to rest on top; it holds a few breaths (the head looking about, the
 * tongue flicking, the hood flaring a little), then unwinds back out. `a.body` how far it winds (≤ 1).
 */
export function coilPose(t: number, sp: Spine, a: CobraAmount = COBRA_AMOUNT): CobraPose {
  const u = (t * a.rate) % COIL
  const k = keyed(COIL_KEYS, u) * Math.min(1, Math.max(0, a.body))
  const hold = smooth(2.8, 3.4, u) * (1 - smooth(6.6, 7.2, u))
  const breath = Math.sin((2 * Math.PI * (u - 3.1)) / 2.2) * hold
  const path = windPath(sp, k)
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
  const look = hold * (0.2 * Math.sin((2 * Math.PI * (u - 3.1)) / 4.4) - 0.12)
  return {
    path,
    head: [faceYaw(path) + a.head * look, a.head * 0.04 * hold, 0],
    jaw: 0,
    tongue: a.tongue * out * hold,
    flick: a.tongue * flick * hold,
    bulge: [0, 0],
    hood: a.hood * 0.25 * hold,
  }
}

/** the clips' lengths (s), for the checks */
export const COIL_PERIOD = COIL
