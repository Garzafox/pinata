// PROTOTYPE — el delfín, the piñata dolphin, built procedurally once, swimming through the garden air at about the
// fox's head height, then posed by bones. Built from the tiburón's recipe (../tiburon/tiburon.ts): its fins, its
// lower jaw meshed as a solid of its own and its rig, with the swim turned on its side (a dolphin's flukes beat up and
// down).
//   variant — ?variant=AA (default) | AC, the user's two kept pairings: the real bottlenose (Tursiops truncatus: a
//             long spindle, the melon, a short thick beak, a falcate dorsal, pointed pectorals, horizontal flukes) in its
//             colours A (a slate cape, grey flanks, a pink-white belly) or C (the orca's map — eye patch, saddle, belly and
//             flank lobes — in cobalt and cream, edged with fuchsia and marigold rows). Every marking is placed by the
//             body's own axis (how far along it, how far round it), the eye and the mouth's line.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a spindle torso (a tube with a radius profile, squeezed side
//             to side more toward the keeled tail stock), the melon blended on its front, the beak a short tube under it,
//             the fins as extruded outlines blended in as ridges. Eye sockets, the blowhole (a crescent on top) and the
//             mouth's line (along the beak, curving up at the corner into the smile) are carved in.
//             Delfín space: +x forward (beak), +y up (the ground is y = 0; its axis hovers ≈ 1.0 up), +z its left.
//   jaw     — the tiburón's: the lower jaw (with the chin and the throat's front) cut off the head along the mouth's
//             surface, meshed on its own on the jaw bone; open, the cut faces are the palate and the floor with a tongue;
//             small conical teeth seated under the lips on both jaws (meshed on their own).
//   skin    — 9 bones (root, chest, head, mid, tail stock, flukes, jaw, two pectorals); the spine split along x, so a
//             wave can run down it to the flukes.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** Paper tile size — the fox's paper (the delfín is built in fox units at its own size). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size. */
const MESH_H = 0.011
/** The body's simplification: about half a mesher cell, the normals weighing 3 (the cerdo's, the vaca's). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.0055, weights: { normal: 3, planeBias: 4, ink: 10 } }
/** Vertices this close to an ink feature (the blowhole, the mouth's line and rim) keep the fine mesh's spacing. */
const INK_KEEP = 0.03
/** ink at or under this is the mouth's inside (see INK), left free to simplify */
const MOUTH_FREE = -0.1

/** the kept variants: the bottlenose (shape A), then the colours it wears (A grey, C orca fiesta) */
export const VARIANTS = ['AA', 'AC'] as const
export type DelfinVariant = (typeof VARIANTS)[number]
type Colours = 'A' | 'C'
export const coloursOf = (v: DelfinVariant) => v[1] as Colours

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
/** a with its component along unit n removed */
const tangent = (a: V3, n: V3) => sub(a, mul(n, dot(a, n)))
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
/** a piecewise-linear table [x, y] (x descending or ascending), held past its ends */
const lerpTable = (tab: [number, number][], x: number) => {
  const asc = tab[0]![0] < tab[tab.length - 1]![0]
  const t = asc ? tab : [...tab].reverse()
  if (x <= t[0]![0]) return t[0]![1]
  for (let i = 1; i < t.length; i++) {
    const [x1, y1] = t[i]!
    const [x0, y0] = t[i - 1]!
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0 || 1)
  }
  return t[t.length - 1]![1]
}

// ── fins ────────────────────────────────────────────────────────────────────
/**
 * A fin: a 2D outline in its own plane, through `o`, spanned by `span` (root → tip) and `chord` (leading → trailing edge,
 * made square to `span`), in (a along span, b along chord); rounded off twice by corner cutting, then swept round by a
 * sphere of radius `t` (the half thickness: `t[0]` at the root, `t[1]` at the tip), so every edge is round. Its root runs
 * inside the body, so it grows out of it as a blended ridge. (The tiburón's.)
 */
interface FinSpec {
  o: V3
  span: V3
  chord: V3
  outline: [number, number][]
  t: [number, number]
  k: number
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

/** A fin part. Its info: t = a over the outline's reach along span, a = b (along the chord), r = how far inside the
 * outline (0 at the edge). */
function finPart(name: string, f: FinSpec, mirrorZ = false): Part {
  const S = norm(f.span)
  const C = norm(tangent(f.chord, S))
  const N = cross(S, C)
  const z = mirrorZ ? -1 : 1
  const o: V3 = [f.o[0], f.o[1], f.o[2] * z]
  const s: V3 = [S[0], S[1], S[2] * z]
  const c: V3 = [C[0], C[1], C[2] * z]
  const n: V3 = [N[0], N[1], N[2] * z]
  const poly = chaikin(f.outline, 2)
  const aMax = Math.max(...poly.map((q) => q[0]))
  const pts3 = poly.map(([a, b]) => add(add(o, s, a), c, b))
  const bc = mul(
    pts3.reduce((acc, q) => add(acc, q), [0, 0, 0] as V3),
    1 / pts3.length,
  )
  const br = Math.max(...pts3.map((q) => Math.hypot(...sub(q, bc)))) + f.t[0] + 0.01
  const local = (x: number, y: number, zz: number): V3 => {
    const d: V3 = [x - o[0], y - o[1], zz - o[2]]
    return [dot(d, s), dot(d, c), dot(d, n)]
  }
  const thick = (a: number) => f.t[0] + (f.t[1] - f.t[0]) * smooth(0, 1, Math.max(0, a) / aMax)
  return {
    name,
    k: f.k,
    bc,
    br,
    dist(x, y, zz) {
      const [a, b, w] = local(x, y, zz)
      const T = thick(a)
      const qx = polyDist(poly, a, b) + T
      return Math.hypot(Math.max(qx, 0), w) - T
    },
    info(x, y, zz, out) {
      const [a, b] = local(x, y, zz)
      out.t = Math.max(0, a) / aMax
      out.a = b
      out.r = -polyDist(poly, a, b)
    },
  }
}

// ── shape ───────────────────────────────────────────────────────────────────
interface Shape {
  /** the torso: its axis points and radii (up/down), and its width over its depth by x (narrowing to the keeled stock) */
  body: { pts: V3[]; r: number[]; wide: [number, number][] }
  /** the melon (the bulging forehead; the orca's whole round head): an ellipsoid blended onto the torso's front */
  melon: { c: V3; r: V3; k: number }
  /** the beak (rostrum): a short tube under the melon's front, or none (the orca) */
  beak: { pts: V3[]; r: number[]; k: number } | null
  /** the nose's tip and the flukes' trailing tips (world x): the body's length, for painting along it */
  nose: number
  tail: number
  /** the face's frame: its centre (by the mouth's corner) and scale (the jaw's numbers are head-local, at this scale) */
  headC: V3
  headK: number
  /** how far round the face's centre the jaw's cut reaches (world) and the jaw's mesh box's half width and floor */
  nearR: number
  jawZ: number
  floorY: number
  /**
   * The mouth (world x, y): rays from the beak's (head's) middle line at height `y0`, x running from `front` back to
   * `corner` as |u|^`pow`; the middle ray leans `fwd` forward (it lands on the beak's tip), turning from down round the
   * side to `phi` rad at the corners, `kink` more over their last fifth: the corners' upturn, the smile.
   */
  mouth: { front: number; corner: number; y0: number; phi: number; kink: number; pow: number; fwd: number }
  /** the eyes: rays from `at` (world, z per side) along `dir`; each turned `turn` forward from the surface's normal, so
   * both show head-on */
  eye: { at: V3; dir: V3; turn: number }
  /** the blowhole: straight down onto the head's top at world x, z 0; its size (× the default) */
  blow: { x: number; size: number }
  fins: { dorsal: FinSpec; pec: FinSpec; fluke: FinSpec }
  /** the teeth: along each side of the mouth, as fractions of the line's half length (front 0 … corner 1), their
   * radius and length (head-local) */
  teeth: { upper: number[]; lower: number[]; r: number; len: number }
  /** the bones' pivots (x on the axis): chest, head, mid, tail stock, flukes; and the root (the body's middle) */
  spine: { chest: number; head: number; mid: number; stock: number; fin: number; root: number }
  /** fin edges: how far in from a fin's outline its darker edge reaches (world) */
  edge: number
}

/** the torso's axis height at x */
const axisY = (s: Shape, x: number) => lerpTable(s.body.pts.map((p) => [p[0], p[1]] as [number, number]), x)
/** the torso's radius (up/down) at x */
const radiusAt = (s: Shape, x: number) =>
  lerpTable(
    s.body.pts.map((p, i) => [p[0], s.body.r[i]!] as [number, number]),
    x,
  )

/** scale an outline (a, b) */
const scaled = (o: [number, number][], ka: number, kb: number) => o.map(([a, b]) => [a * ka, b * kb] as [number, number])

/** the bottlenose's dorsal: falcate, the leading edge convex, the trailing edge hollowed, a broad root (the tiburón's) */
const DORSAL: [number, number][] = [
  [-0.12, -0.26],
  [0.0, -0.2],
  [0.12, -0.14],
  [0.24, -0.075],
  [0.33, -0.015],
  [0.39, 0.04],
  [0.375, 0.07],
  [0.3, 0.068],
  [0.2, 0.08],
  [0.1, 0.11],
  [0.02, 0.17],
  [-0.12, 0.25],
]
/** a pointed pectoral, swept back */
const PEC: [number, number][] = [
  [-0.05, -0.09],
  [0.06, -0.075],
  [0.17, -0.045],
  [0.28, -0.012],
  [0.37, 0.025],
  [0.41, 0.055],
  [0.385, 0.072],
  [0.29, 0.06],
  [0.19, 0.066],
  [0.09, 0.085],
  [0.0, 0.11],
  [-0.05, 0.12],
]
/** one fluke (a = out from the midline, b = back): the leading edge swept, a pointed tip, the trailing edge hollowed to
 * the notch at the midline */
const FLUKE: [number, number][] = [
  [-0.04, -0.07],
  [0.08, -0.06],
  [0.18, -0.035],
  [0.28, 0.01],
  [0.36, 0.06],
  [0.42, 0.11],
  [0.4, 0.135],
  [0.31, 0.12],
  [0.2, 0.125],
  [0.1, 0.14],
  [0.03, 0.12],
  [-0.04, 0.085],
]
/** the face's scale: the tiburón's grown head, so the jaw's head-local numbers keep their size */
const HEAD_K = 1.29

/** A: the real bottlenose, from the photos: ≈ 3.6 long, depth ≈ 0.19 of it, the beak ≈ 0.07, the dorsal ≈ 0.13 tall
 * mid-back, pointed pectorals ≈ 0.14, flukes ≈ 0.25 across. */
const SHAPE_A: Shape = {
  body: {
    pts: [
      [1.5, 0.95, 0],
      [1.28, 0.965, 0],
      [0.98, 0.985, 0],
      [0.55, 1.0, 0],
      [0.1, 1.0, 0],
      [-0.4, 1.0, 0],
      [-0.88, 1.01, 0],
      [-1.26, 1.02, 0],
      [-1.5, 1.02, 0],
      [-1.6, 1.02, 0],
    ],
    r: [0.12, 0.2, 0.27, 0.32, 0.335, 0.3, 0.21, 0.12, 0.08, 0.065],
    wide: [
      [1.4, 0.84],
      [0.5, 0.86],
      [-0.4, 0.8],
      [-1.0, 0.62],
      [-1.5, 0.52],
    ],
  },
  melon: { c: [1.33, 1.04, 0], r: [0.3, 0.22, 0.2], k: 0.11 },
  beak: {
    pts: [
      [1.42, 0.925, 0],
      [1.62, 0.918, 0],
      [1.76, 0.912, 0],
    ],
    r: [0.105, 0.085, 0.07],
    k: 0.03,
  },
  nose: 1.83,
  tail: -2.0,
  headC: [1.42, 0.94, 0],
  headK: HEAD_K,
  nearR: 0.55,
  jawZ: 0.36,
  floorY: 0.45,
  mouth: { front: 1.78, corner: 1.41, y0: 0.912, phi: 1.5, kink: 0.42, pow: 1.25, fwd: 3.0 },
  eye: { at: [1.3, 0.975, 0], dir: [0.3, 0.12, 1], turn: 0.3 },
  blow: { x: 1.16, size: 1 },
  fins: {
    dorsal: { o: [0.02, 1.27, 0], span: [-0.62, 1, 0], chord: [-1, 0, 0], outline: scaled(DORSAL, 1.15, 1.15), t: [0.034, 0.018], k: 0.06 },
    pec: { o: [0.95, 0.8, 0.2], span: [-0.62, -0.55, 0.56], chord: [-1, 0, 0], outline: scaled(PEC, 1.2, 1.0), t: [0.03, 0.017], k: 0.05 },
    fluke: { o: [-1.56, 1.02, 0], span: [-0.42, 0, 1], chord: [-1, 0, 0], outline: scaled(FLUKE, 1.1, 1.1), t: [0.03, 0.016], k: 0.05 },
  },
  teeth: { upper: [0.12, 0.22, 0.32, 0.42, 0.52, 0.62, 0.72], lower: [0.17, 0.27, 0.37, 0.47, 0.57, 0.67], r: 0.0045, len: 0.009 },
  spine: { root: 0.1, chest: 0.5, head: 1.12, mid: -0.3, stock: -1.0, fin: -1.48 },
  edge: 0.04,
}

/** The head, for the stage's face view: where to look (the melon's front) and how far back to stand. */
export const FACE_AT: { target: V3; dist: number } = { target: [1.45, 0.98, 0], dist: 2.4 }

/** The head's frame: head-local (x forward, y up, z left) ↔ delfín space. */
interface Head {
  K: number
  C: V3
  at: (l: V3) => V3
  local: (p: V3) => V3
}
const headFrame = (s: Shape): Head => ({
  K: s.headK,
  C: s.headC,
  at: (l) => add(s.headC, l, s.headK),
  local: (p) => mul(sub(p, s.headC), 1 / s.headK),
})

/** A part squeezed side to side (z) by the shape's width table along x (z mapped back into the part's frame: a rough
 * distance where it narrows, but exact in sign, which is all the mesher needs). */
function lateral(part: Part, wide: [number, number][]): Part {
  return {
    ...part,
    dist: (x, y, z) => part.dist(x, y, z / lerpTable(wide, x)),
    info: (x, y, z, out) => part.info(x, y, z / lerpTable(wide, x), out),
  }
}

const BODY_PARTS = new Set(['torso', 'melon', 'beak'])

function bodyParts(s: Shape): Part[] {
  const parts: Part[] = []
  const B = s.body
  parts.push(lateral(tube('torso', B.pts, B.r, 0, [0, -1, 0]), B.wide))
  parts.push(ellipsoid('melon', s.melon.c, s.melon.r, s.melon.k))
  if (s.beak) parts.push(tube('beak', s.beak.pts, s.beak.r, s.beak.k, [0, -1, 0]))
  const F = s.fins
  parts.push(finPart('dorsal', F.dorsal))
  parts.push(finPart('pecL', F.pec))
  parts.push(finPart('pecR', F.pec, true))
  parts.push(finPart('flukeL', F.fluke))
  parts.push(finPart('flukeR', F.fluke, true))
  return parts
}

// ── paint ───────────────────────────────────────────────────────────────────
/** cape (the back), flank, belly, fin, its edge, mark (eye rings, lip patches), saddle, and two accents (edging rows) */
export const REGIONS = ['cape', 'flank', 'belly', 'fin', 'edge', 'mark', 'saddle', 'accent1', 'accent2'] as const
export type Region = (typeof REGIONS)[number]
export const PALETTES: Record<Colours, Record<Region, Rgb>> = {
  // the bottlenose: a slate cape, grey-blue flanks, a pink-white belly, the fins the cape's slate with a darker edge
  A: {
    cape: [0x5e, 0x6c, 0x84],
    flank: [0x9c, 0xa8, 0xbb],
    belly: [0xf7, 0xe6, 0xe4],
    fin: [0x5e, 0x6c, 0x84],
    edge: [0x3e, 0x48, 0x5e],
    mark: [0x3e, 0x48, 0x5e],
    saddle: [0x7a, 0x86, 0x9c],
    accent1: [0x5e, 0x6c, 0x84],
    accent2: [0x9c, 0xa8, 0xbb],
  },
  // the orca's map in cobalt and cream, the cream edged with a fuchsia and a marigold row; a pale periwinkle saddle
  C: {
    cape: [0x24, 0x3e, 0xa6],
    flank: [0x24, 0x3e, 0xa6],
    belly: [0xfb, 0xf0, 0xd6],
    fin: [0x24, 0x3e, 0xa6],
    edge: [0xfb, 0x9a, 0x1a],
    mark: [0xfb, 0xf0, 0xd6],
    saddle: [0x9c, 0xaa, 0xe0],
    accent1: [0xee, 0x2a, 0x8a],
    accent2: [0xfb, 0x9a, 0x1a],
  },
}
/** regions without paper: none (the teeth are their own mesh, the mouth's inside and the blowhole are ink) */
export const BARE_REGIONS: Region[] = []
export const DELFIN_PAPER = (variant: DelfinVariant, tileScale = 1): Paper => ({
  colors: REGIONS.map((r) => PALETTES[coloursOf(variant)][r]),
  tileW: TILE_W * tileScale,
  tileH: TILE_H * tileScale,
  vox: VOX,
})

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/** What the painter knows besides the point: the shape, the eyes (rest) and the mouth's line. */
interface PaintCtx {
  s: Shape
  eyes: EyeSpec[]
  mouth: V3[]
  /** the eye's radius (world) */
  eyeR: number
}

/** Where a point sits on the body: u along it (0 at the nose, 1 at the flukes' tips), th how far round from the side
 * (+π/2 on top, −π/2 underneath), and the torso's radius there (so a turn round it is a length on the skin). */
const bodyCoords = (s: Shape, p: V3) => {
  const u = (s.nose - p[0]) / (s.nose - s.tail)
  const w = lerpTable(s.body.wide, p[0])
  // (round the very front the side's distance takes the forward one too, so the nose's tip isn't all top or bottom)
  const th = Math.atan2(p[1] - axisY(s, p[0]), Math.hypot(Math.abs(p[2]) / w, Math.max(0, p[0] - (s.nose - 0.25))))
  return { u, th, R: Math.max(0.06, radiusAt(s, p[0])) }
}

/** A: the cape over the back (above this angle, by u), dipping lowest under the dorsal; the pale belly below its line,
 * reaching up to the mouth on the lower jaw and narrowing toward the stock */
const A_CAPE: [number, number][] = [
  [0, 0.4],
  [0.06, 0.45],
  [0.14, 0.75],
  [0.26, 0.7],
  [0.38, 0.45],
  [0.52, 0.42],
  [0.66, 0.6],
  [0.8, 0.45],
  [1, 0.2],
]
const A_BELLY: [number, number][] = [
  [0, -0.05],
  [0.06, -0.12],
  [0.14, -0.3],
  [0.24, -0.5],
  [0.5, -0.55],
  [0.7, -0.8],
  [0.84, -1.15],
  [1, -1.7],
]
/** C: the orca's white underneath (below this angle, by u): the chin and throat up to just under the mouth, a narrow
 * belly stripe between the flippers, the flank lobe sweeping up behind, gone by the stock */
const C_WHITE: [number, number][] = [
  [0, -0.62],
  [0.1, -0.62],
  [0.2, -0.55],
  [0.3, -0.95],
  [0.44, -1.1],
  [0.53, -0.75],
  [0.59, -0.1],
  [0.65, 0.12],
  [0.7, 0.05],
  [0.75, -0.5],
  [0.8, -1.2],
  [0.86, -2],
]
/** C's eye patch: an oval behind and above the eye (× the melon's height over the orca's), and the saddle behind the
 * dorsal (u past the dorsal's root, high on the back) */
/** (the orca's melon height the patch was drawn for in pass 1, so it keeps its size on the bottlenose) */
const ORCA_MELON_Y = 0.33
const EYE_PATCH = { back: 0.36, up: 0.095, rx: 0.2, ry: 0.07 }
const SADDLE = { from: 0.02, to: 0.17, th: 0.75, arch: 0.7 }
/** C's edging rows round the cream: fuchsia then marigold, each this deep (≈ two tile rows) */
const EDGE_ROW = 0.045

/** the nearest distance from p to a polyline */
const toLine = (P: V3[], p: V3) => {
  let bd = Infinity
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i]!
    const ab = sub(P[i + 1]!, a)
    const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
    bd = Math.min(bd, Math.hypot(...sub(add(a, ab, k), p)))
  }
  return bd
}

/** The body's colours (torso, melon, beak, and each fin's root) in colours A or C. */
function bodyRegion(c: PaintCtx, palette: Colours, p: V3, jit: number): Region {
  const s = c.s
  const { u, th, R } = bodyCoords(s, p)
  if (palette === 'A') {
    if (th > lerpTable(A_CAPE, u) + jit) return 'cape'
    if (th < lerpTable(A_BELLY, u) + jit) return 'belly'
    return 'flank'
  }
  // C: how far inside the cream (world, + inside), the belly's line or the eye patch, whichever is nearer
  const K = s.melon.r[1] / ORCA_MELON_Y
  let white = (lerpTable(C_WHITE, u) - th) * R
  const eye = c.eyes.find((e) => e.p[2] * p[2] > 0)
  if (eye && Math.abs(p[2]) > 0.05) {
    const dx = (p[0] - (eye.p[0] - EYE_PATCH.back * K)) / (EYE_PATCH.rx * K)
    const dy = (p[1] - (eye.p[1] + EYE_PATCH.up * K)) / (EYE_PATCH.ry * K)
    white = Math.max(white, (1 - Math.hypot(dx, dy)) * EYE_PATCH.ry * K * 1.6)
  }
  const dorsalU = (s.nose - s.fins.dorsal.o[0]) / (s.nose - s.tail)
  if (white > 0) return 'belly'
  if (white > -EDGE_ROW) return 'accent1'
  if (white > -2 * EDGE_ROW) return 'accent2'
  const sm = (u - dorsalU - (SADDLE.from + SADDLE.to) / 2) / ((SADDLE.to - SADDLE.from) / 2)
  if (Math.abs(sm) < 1 && th > SADDLE.th + SADDLE.arch * sm * sm + jit) return 'saddle'
  return 'cape'
}

function regionOf(c: PaintCtx, palette: Colours, part: Part, info: PartInfo, p: V3, jit: number): Region {
  const name = part.name
  if (BODY_PARTS.has(name)) return bodyRegion(c, palette, p, jit)
  // a fin's root is painted as the body it grows from; then the fin, its outline edged
  if (info.t < 0.12 && name !== 'dorsal') return bodyRegion(c, palette, p, jit)
  if (name === 'dorsal' && info.t < 0.05) return bodyRegion(c, palette, p, jit)
  return info.r < c.s.edge ? 'edge' : 'fin'
}

function paint(c: PaintCtx, palette: Colours, parts: Part[], min: V3, dims: V3): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        let best = VOX * 3
        let part: Part | null = null
        for (const q of parts) {
          if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > best) continue
          const d = q.dist(...p)
          if (d < best) {
            best = d
            part = q
          }
        }
        if (!part) continue
        part.info(...p, info)
        // (band edges roughened a little, a tile row's worth of angle at most)
        const jit = (hash(i >> 1, j >> 1, k >> 1, 3) - 0.5) * 0.08
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(c, palette, part, info, p, jit))
      }
  return { data, min, dims }
}

export function regionAt(tiles: Tiles, p: V3): Region {
  const [ni, nj, nk] = tiles.dims
  const i = Math.min(ni - 1, Math.max(0, Math.floor((p[0] - tiles.min[0]) / VOX)))
  const j = Math.min(nj - 1, Math.max(0, Math.floor((p[1] - tiles.min[1]) / VOX)))
  const k = Math.min(nk - 1, Math.max(0, Math.floor((p[2] - tiles.min[2]) / VOX)))
  return REGIONS[tiles.data[i + ni * (j + nj * k)]!]!
}

// ── bones ───────────────────────────────────────────────────────────────────
/** root (the body's middle) · chest · head · mid · tail stock · flukes · jaw · the pectorals */
export const BONES = ['root', 'chest', 'head', 'mid', 'stock', 'fin', 'jaw', 'pecL', 'pecR'] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 1, 3, 4, 2, 1, 1]
export const HEAD_BONE = 2
export const JAW_BONE = 6
const PEC_BONES = [7, 8]
const SPINE_BONES = [1, 2, 3, 4, 5]

/** skinning groups: 0 the spine (everything but the pectorals, split along x), 1 the left pectoral, 2 the right */
const groupOf = (name: string) => (name === 'pecL' ? 1 : name === 'pecR' ? 2 : 0)
const GROUPS = 3
const SKIN_TAU = 0.03

/** Bone weights for a rest-pose point; `throatShare` is how much of the head's weight the jaw takes there. */
function skinner(s: Shape, parts: Part[], throatShare: (p: V3) => number) {
  const d = new Float64Array(GROUPS)
  const e = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const groups = parts.map((q) => groupOf(q.name))
  const S = s.spine
  // [bone, x] knots, eased between
  const knots: [number, number][] = [
    [HEAD_BONE, S.head + 0.06],
    [1, S.chest + 0.02],
    [3, S.mid - 0.04],
    [4, S.stock - 0.02],
    [5, S.fin - 0.02],
  ]
  return (p: V3): Float64Array => {
    d.fill(Infinity)
    parts.forEach((q, qi) => {
      const g = groups[qi]!
      if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > d[g]!) return
      const dd = q.dist(...p)
      if (dd < d[g]!) d[g] = dd
    })
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    w.fill(0)
    const sw = e[0]! / sum
    const x = p[0]
    const first = knots[0]!
    const last = knots[knots.length - 1]!
    if (x >= first[1]) w[first[0]] = sw
    else if (x <= last[1]) w[last[0]] = sw
    else
      for (let i = 0; i < knots.length - 1; i++) {
        const [b0, x0] = knots[i]!
        const [b1, x1] = knots[i + 1]!
        if (x > x0 || x < x1) continue
        const k = smooth(x0, x1, x)
        w[b0] = w[b0]! + sw * (1 - k)
        w[b1] = w[b1]! + sw * k
        break
      }
    w[PEC_BONES[0]!] = e[1]! / sum
    w[PEC_BONES[1]!] = e[2]! / sum
    if (w[HEAD_BONE]! > 1e-4) {
      const j = throatShare(p)
      w[JAW_BONE] = w[HEAD_BONE]! * j
      w[HEAD_BONE] = w[HEAD_BONE]! * (1 - j)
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
      wt[v * 4 + j] = w[order[j]!]! / s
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
/** the eye's visible radius (× eye scale) */
const EYE_R = 0.07
/** the mouth's rays; the line's samples, smoothing passes; the groove's radius at the front, along the side and at the
 * corner (head-local) */
const MOUTH_RAYS = 60
const MOUTH_STEPS = 96
const MOUTH_SMOOTH = 30
const MOUTH_R: V3 = [0.0062, 0.0068, 0.005]
/** the mouth's ink line: the amount added to the distance from it (see tileMaterial's `line`) */
const MOUTH_LINE = { side: -0.0018, front: -0.0022 }
const LINE_UNDER = 500
/** the groove and the upper lip's bead: soft bell-shaped profiles across the line (see the cocodrilo's GROOVE) */
const GROOVE = { wide: 2.4, depth: 0.3, ends: 0.06, ink: -1.0, lip: 2.7, bead: { w: 2.2, h: 0.32 } }
/** the ink values of the mouth's parts (see mouthInk) */
const INK = { palate: -0.2, tongue: -0.32, throat: -1.0, clear: 40 }
const THROAT_RAMP: Rgb[] = Array.from({ length: 40 }, (_, i) => {
  const k = i / 39
  const [a, b] = [
    [0xd0, 0x70, 0x88],
    [0x34, 0x0a, 0x1c],
  ] as const
  return [0, 1, 2].map((j) => Math.round(a[j]! + (b[j]! - a[j]!) * k ** 0.8)) as Rgb
})
/** the mouth's inside darkens toward the throat by its distance from the hinge's middle (head-local ellipse radii) */
const THROAT_INK = { x: 0.2, z: 0.13, from: 0.25 }
/** the face's ink in value order: the mouth's line (plum, a dark core), the blowhole (near black deepest in), an unused
 * ivory, the palate / floor's pale pink, the tongue's pink, then the throat's ramp to a deep plum */
const mouthInk = (pale: Rgb, tongue: Rgb): Ink => [
  { below: 0.0028, color: [0x4a, 0x22, 0x3c] },
  { below: -0.0045, color: [0x26, 0x10, 0x1e] },
  { below: -0.022, color: [0x0c, 0x04, 0x07] },
  { below: -0.05, color: [0xfc, 0xf6, 0xe6] },
  { below: -0.1, color: pale },
  { below: -0.3, color: tongue },
  ...THROAT_RAMP.map((color, i) => ({ below: -0.34 - (0.64 * i) / (THROAT_RAMP.length - 1), color })),
]
/** the head's ink: its cut face is the palate, facing down away from the lights: lifted past white so it reads pink */
export const HEAD_INK = mouthInk([372, 262, 272], [372, 262, 272])
/** the lower jaw's: the floor's pale pink and the tongue */
export const JAW_INK = mouthInk([0xf8, 0xcc, 0xcc], [0xe8, 0x72, 0x92]).slice(4)
const RIM_SLOPE = 10
/** the lower jaw's cut face keeps the mouth line's dark for this far in from its rim; pink after it */
const RIM_DARK = 0.012
const rimInk = (d: number) => (d < RIM_DARK ? -0.012 : -0.1 - RIM_SLOPE * (d - RIM_DARK))
const INK_FLOOR = -0.04
/**
 * The lower jaw (the tiburón's): everything of the head under the mouth's surface (the slit: the line's head-local
 * height, and behind each corner a straight run down and back to the hinge, blended by nearness across x, z), in front
 * of its back face, cut off with a `fillet` and meshed on its own. The hinge is `behind` and `below` the corners; the
 * back face a plane through its axis `back` rad down from straight ahead; the jaw bone's share grows over `bend`.
 */
const JAW = { behind: 0.05, below: 0.015, back: Math.PI / 2 + 0.08, fillet: 0.005, bend: 0.06, rearSteps: 8 }
const jawShare = (front: number) => smooth(0, JAW.bend, front)
/** the throat stretches with the opening jaw (see the tortuga's THROAT) */
const THROAT = { len: 0.12, depth: 0.045 }
/** the teeth: small round cones (a dolphin's pegs), meshed on their own; see the cocodrilo's TEETH */
const TEETH = { tip: 0.3, lower_: 1.0, lowerR: 1.0, root: 0.01, flare: 0.1, gap: 0.004, rimGap: 0.002, splay: -0.006, splayLower: -0.004, flat: 1.0, segs: 6, rings: 2, tipRings: 1 }
const JAW_INSET = { clear: 0.0022, depth: 0.036, fade: 0.06 }
const LIP = { head: 0.008, jaw: 0.0055, rear: 0.011 }
const TOOTH_GUM = { color: [1, 0.8, 0.8] as V3, len: 0.3 }
/** the tongue: a flat pink lump on the floor (head-local x as a fraction from the corner to the front, radii) */
const TONGUE = { at: 0.35, r: [0.07, 0.012, 0.035] as V3, rise: 0.008 }
/** the mouth's side walls when open: membranes only round the corners (see the cocodrilo's MEMBRANE) */
const MEMBRANE = { inset: 0.03, reach: 0.08, notch: 0.68, fold: 0.012, off: 0.003, start: 0.4, cols: 16, rows: 6 }
const MEMBRANE_SHADE: { edge: Rgb; front: Rgb; fold: Rgb; hinge: Rgb; top: number } = {
  edge: [0x9a, 0x44, 0x60],
  front: [0xd8, 0x8a, 0x9a],
  fold: [0x4a, 0x12, 0x28],
  hinge: [0x2a, 0x08, 0x14],
  top: 0.3,
}
const linear = (c: number) => {
  const v = c / 255
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}
/** the blowhole: a crescent across the top of the head, its horns curving forward (head-local radii: the middle piece,
 * and each horn) */
const BLOW_MID: V3 = [0.007, 0.007, 0.018]
const BLOW_HORN: V3 = [0.007, 0.006, 0.011]
const BLOW_SHADE = { dark: 0.45, depth: 0.01 }

/** Eyes, the blowhole, the mouth and the teeth, placed on the plain body field `f` (see the tiburón's face). */
function face(f: Field, s: Shape, h: Head, eyeScale: number) {
  const S = eyeScale
  const K = h.K
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const { p, n } = hitSurface(f, [s.eye.at[0], s.eye.at[1], 0], norm([s.eye.dir[0], s.eye.dir[1], s.eye.dir[2] * side]))
    const nt = norm(add(n, [s.eye.turn, 0, 0]))
    return { p: add(p, n, -EYE_SINK * S), n: nt, up: [0, 1, 0], fwd: [1, 0, 0] }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * S), r: SOCKET_R * S }))

  // the blowhole: straight down onto the head's top, a crescent whose horns curve forward
  const top = hitSurface(f, [s.blow.x, axisY(s, s.blow.x), 0], [0, 1, 0])
  const blowAt = top.p
  const bk = K * s.blow.size
  const fwd = norm(tangent([1, 0, 0], top.n))
  const across: V3 = [0, 0, 1]
  const blowParts: Part[] = [ellipsoid('blow', add(blowAt, top.n, 0.002 * bk), mul(BLOW_MID, bk), 0, [fwd, top.n, across])]
  for (const side of [1, -1]) {
    const hp = add(add(blowAt, across, side * 0.018 * bk), fwd, 0.008 * bk)
    const along = norm(add(mul(across, side), fwd, 0.9))
    blowParts.push(ellipsoid('blow', add(hp, top.n, 0.002 * bk), [BLOW_HORN[2] * bk, BLOW_HORN[1] * bk, BLOW_HORN[0] * bk], 0, [along, top.n, cross(along, top.n)]))
  }

  // the mouth: rays from the beak's middle line, forward at the tip, turning out round its sides to the corners
  const M = s.mouth
  const rough: { p: V3; r: number }[] = []
  for (let i = 0; i <= MOUTH_RAYS; i++) {
    const u = (2 * i) / MOUTH_RAYS - 1
    const side = u < 0 ? -1 : 1
    const k = Math.abs(u)
    const x = M.front - (M.front - M.corner) * k ** M.pow
    const phi = M.phi * k ** 0.6 + M.kink * smooth(0.8, 1, k)
    const d: V3 = [M.fwd * (1 - k * k), -Math.cos(phi), Math.sin(phi) * side]
    const { p } = hitSurface(f, [x, M.y0, 0], norm(d), 0.8)
    const r = MOUTH_R[0] + (MOUTH_R[1] - MOUTH_R[0]) * smooth(0, 0.5, k) + (MOUTH_R[2] - MOUTH_R[1]) * smooth(0.8, 1, k)
    rough.push({ p, r: r * K })
  }
  const cum = [0]
  for (let i = 1; i < rough.length; i++) cum.push(cum[i - 1]! + Math.hypot(...sub(rough[i]!.p, rough[i - 1]!.p)))
  const total = cum[cum.length - 1]!
  let line: V3[] = []
  const radii: number[] = []
  for (let i = 0, j = 0; i <= MOUTH_STEPS; i++) {
    const sl = (i / MOUTH_STEPS) * total
    while (j < rough.length - 2 && cum[j + 1]! < sl) j++
    const k = (sl - cum[j]!) / (cum[j + 1]! - cum[j]! || 1)
    line.push(add(mul(rough[j]!.p, 1 - k), rough[j + 1]!.p, k))
    radii.push(rough[j]!.r * (1 - k) + rough[j + 1]!.r * k)
  }
  const snap = (p: V3): V3 => {
    let q = p
    for (let it = 0; it < 6; it++) q = add(q, gradient(f, ...q), -f(...q))
    return q
  }
  for (let pass = 0; pass < MOUTH_SMOOTH; pass++) {
    line = line.map((p, i) => (i === 0 || i === line.length - 1 ? p : snap(add(mul(p, 0.5), add(line[i - 1]!, line[i + 1]!), 0.25))))
    for (let i = 1; i < radii.length - 1; i++) radii[i] = (radii[i - 1]! + 2 * radii[i]! + radii[i + 1]!) / 4
  }
  const up: V3 = [0, 1, 0]
  const surf = line.slice()
  const upper: V3[] = []
  const normals = line.map((p) => gradient(f, ...p))
  line.forEach((p, i) => {
    // (the lip's "up" along the surface: forward over the beak's tip, up on the sides)
    const u = norm(tangent(add(up, [0.6, 0, 0]), normals[i]!))
    upper.push(snap(add(p, u, radii[i]! * GROOVE.lip)))
    line[i] = add(p, u, -radii[i]! * GROOVE.ink)
  })
  const mouthBox = surf.reduce((a, q) => add(a, q, 1 / surf.length), [0, 0, 0] as V3)
  const mouthBoxR = Math.max(...surf.map((q) => Math.hypot(...sub(q, mouthBox)))) + 0.06
  const nearestOn = (P: V3[], p: V3): [number, number] => {
    let bd = Infinity
    let bt = 0
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i]!
      const ab = sub(P[i + 1]!, a)
      const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
      const dd = Math.hypot(...sub(add(a, ab, k), p))
      if (dd < bd) {
        bd = dd
        bt = i + k
      }
    }
    return [bd, bt]
  }
  const radiusOn = (t: number) => {
    const i = Math.min(radii.length - 2, Math.floor(t))
    return radii[i]! + (radii[i + 1]! - radii[i]!) * (t - i)
  }
  const mouthCarve = (p: V3) => {
    if (Math.hypot(...sub(p, mouthBox)) > mouthBoxR) return 0
    const [dg, tg] = nearestOn(surf, p)
    const rg = radiusOn(tg)
    const t = tg / MOUTH_STEPS
    const env = smooth(0, GROOVE.ends, t) * smooth(1, 1 - GROOVE.ends, t)
    let d = GROOVE.depth * rg * env * Math.exp(-((dg / (GROOVE.wide * rg)) ** 2))
    const [db, tb] = nearestOn(upper, p)
    const rb = radiusOn(tb)
    d -= GROOVE.bead.h * rb * env * Math.exp(-((db / (GROOVE.bead.w * rb)) ** 2))
    return d
  }

  // the hinge behind and below the corners; the slit: the line, and a run from each corner down and back to the hinge
  const lineLocal = surf.map(h.local)
  const cornerL: V3 = [lineLocal[0]![0], lineLocal[0]![1], 0]
  const hingeL: [number, number] = [cornerL[0] - JAW.behind, cornerL[1] - JAW.below]
  const rear = (side: number) => {
    const out: V3[] = []
    for (let i = 0; i < JAW.rearSteps; i++) {
      const t = i / JAW.rearSteps
      const x = hingeL[0] + (cornerL[0] - hingeL[0]) * t
      const y = hingeL[1] + (cornerL[1] - hingeL[1]) * t
      out.push(h.local(hitSurface(f, h.at([x, y, 0]), [0, 0, side], 0.8).p))
    }
    return out
  }
  const rearR = rear(-1)
  const rearL = rear(1)
  const slitLocal = [...rearR, ...lineLocal, ...[...rearL].reverse()]
  const slitY = (x: number, z: number) => {
    let sw = 0
    let sy = 0
    for (const q of slitLocal) {
      const w = 1 / ((q[0] - x) ** 2 + (q[2] - z) ** 2 + 1e-4) ** 1.5
      sw += w
      sy += w * q[1]
    }
    return sy / sw
  }
  const backN: [number, number] = [Math.sin(JAW.back), Math.cos(JAW.back)]
  const jawDepths = (p: V3): [number, number] => {
    const l = h.local(p)
    return [(slitY(l[0], l[2]) - l[1]) * K, ((l[0] - hingeL[0]) * backN[0] + (l[1] - hingeL[1]) * backN[1]) * K]
  }
  const frontL = lineLocal[MOUTH_STEPS / 2]!
  const headC = h.at([(frontL[0] + hingeL[0]) / 2, -0.06, 0])
  const nearHead = (p: V3) => Math.hypot(p[0] - headC[0], p[1] - headC[1], p[2] - headC[2]) < s.nearR
  const jawRegion = (p: V3) => {
    const [under, front] = jawDepths(p)
    return Math.max(-under, -front, s.floorY - p[1])
  }
  const frontOf = (p: V3) => smooth(cornerL[0] - 0.02, cornerL[0] + 0.04, h.local(p)[0])
  const filletAt = (p: V3) => {
    const [under, front] = jawDepths(p)
    const back = Math.max(smooth(-0.004, 0.004, under - front), smooth(cornerL[0] + 0.004, cornerL[0] - 0.012, h.local(p)[0]))
    return JAW.fillet * (1 - back)
  }
  const slitMidX = lineLocal.reduce((a, q) => a + q[0], 0) / lineLocal.length
  const slitPlan = (l: V3): [number, number, number] => {
    let bd = Infinity
    let sign = 1
    let ox = 0
    let oz = 0
    for (let i = 0; i < slitLocal.length - 1; i++) {
      const a = slitLocal[i]!
      const b = slitLocal[i + 1]!
      const ex = b[0] - a[0]
      const ez = b[2] - a[2]
      const k = Math.min(1, Math.max(0, ((l[0] - a[0]) * ex + (l[2] - a[2]) * ez) / (ex * ex + ez * ez || 1)))
      const dx = l[0] - a[0] - ex * k
      const dz = l[2] - a[2] - ez * k
      const d = Math.hypot(dx, dz)
      if (d >= bd) continue
      bd = d
      let nx = -ez
      let nz = ex
      if (nx * (slitMidX - a[0]) + nz * -a[2] < 0) {
        nx = -nx
        nz = -nz
      }
      sign = dx * nx + dz * nz >= 0 ? 1 : -1
      const ln = Math.hypot(nx, nz) || 1
      ox = -nx / ln
      oz = -nz / ln
    }
    return [sign * bd * K, ox, oz]
  }
  const inwardAt = (l: V3) => slitPlan(l)[0]

  // the teeth: along each side from the front middle, by fractions of the line's half length
  const arc = [0]
  for (let i = 1; i < surf.length; i++) arc.push(arc[i - 1]! + Math.hypot(...sub(surf[i]!, surf[i - 1]!)))
  const mid = arc[MOUTH_STEPS / 2]!
  const halfLen = mid
  const sampleAt = (frac: number, side: number) => {
    const d = frac * halfLen
    let bi = MOUTH_STEPS / 2
    let bd = Infinity
    arc.forEach((a, i) => {
      if (lineLocal[i]![2] * side < 0) return
      const dd = Math.abs(Math.abs(a - mid) - d)
      if (dd < bd) {
        bd = dd
        bi = i
      }
    })
    return bi
  }
  const T = s.teeth
  const insetD = () => JAW_INSET.clear * K
  const jawPushed = (p: V3): V3 => {
    if (!nearHead(p)) return p
    const under = jawDepths(p)[0]
    const J = JAW_INSET
    if (under > J.depth + J.fade) return p
    const fr = frontOf(p)
    if (fr <= 0) return p
    const l = h.local(p)
    const [, ox, oz] = slitPlan(l)
    const amt = insetD() * fr * (1 - smooth(J.depth, J.depth + J.fade, under))
    return [p[0] + ox * amt, p[1], p[2] + oz * amt]
  }

  interface Tooth {
    root: V3
    gum: V3
    tip: V3
    r: number
    along: V3
    upper: boolean
  }
  const teeth: Tooth[] = []
  for (const lowerRow of [false, true])
    for (const fr of lowerRow ? T.lower : T.upper)
      for (const side of [1, -1]) {
        const i = sampleAt(fr, side)
        const q = surf[i]!
        const n = normals[i]!
        const out = norm([n[0], 0, n[2]])
        const along = norm(sub(surf[Math.min(surf.length - 1, i + 1)]!, surf[Math.max(0, i - 1)]!))
        const r = T.r * (lowerRow ? TEETH.lowerR : 1) * K
        const len = T.len * (lowerRow ? TEETH.lower_ : 1) * K
        const inward = insetD() + (LIP.jaw + (lowerRow ? TEETH.rimGap : TEETH.gap)) * K + r * (1 + TEETH.flare)
        const g0 = add(q, out, -inward)
        const gl = h.local(g0)
        const gum: V3 = [g0[0], h.at([0, slitY(gl[0], gl[2]), 0])[1], g0[2]]
        const splay = lowerRow ? TEETH.splayLower : TEETH.splay
        const dir = norm(add([0, lowerRow ? len : -len, 0], out, splay * K))
        teeth.push({ root: add(gum, dir, -TEETH.root * K), gum, tip: add(gum, dir, len), r, along, upper: !lowerRow })
      }

  const lineTaper = (t: number) => {
    const m = Math.abs(t - 0.5) * 2
    return MOUTH_LINE.side + (MOUTH_LINE.front - MOUTH_LINE.side) * (1 - smooth(0.1, 0.3, m)) + 0.004 * smooth(0.95, 1, m)
  }
  const lineAt = (p: V3, part: 'head' | 'jaw'): [number, number, number, number] => {
    if (part === 'jaw' || Math.hypot(...sub(p, mouthBox)) > mouthBoxR) return [0.1, 0, 0, 0]
    const l = h.local(p)
    if (inwardAt(l) > LIP.head * K && Math.abs(slitY(l[0], l[2]) - l[1]) * K < 0.004) return [0.1, 0, 0, 0]
    let best: [number, number, number, number] = [0.1, 0, 0, 0]
    let bd = Infinity
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i]!
      const ab = sub(line[i + 1]!, a)
      const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
      const off = sub(add(a, ab, k), p)
      const dd = dot(off, off)
      if (dd >= bd) continue
      bd = dd
      const n = norm(add(mul(normals[i]!, 1 - k), normals[i + 1]!, k))
      const t = tangent(off, n)
      best = [t[0], t[1], t[2], lineTaper((i + k) / (line.length - 1))]
    }
    const under = 1 + LINE_UNDER * Math.max(0, inwardAt(l))
    return [best[0] * under, best[1] * under, best[2] * under, best[3]]
  }

  const near = (g: Part, p: V3, m: number) => Math.hypot(p[0] - g.bc[0], p[1] - g.bc[1], p[2] - g.bc[2]) - g.br < m
  const nearest = (list: Part[], p: V3, m: number) => {
    let d = 1
    for (const g of list) if (near(g, p, m)) d = Math.min(d, g.dist(...p))
    return d
  }

  const whole =
    (base: Field): Field =>
    (x, y, z) => {
      const p: V3 = [x, y, z]
      let d = base(x, y, z)
      for (const sk of sockets) d = -smin(-d, Math.hypot(x - sk.c[0], y - sk.c[1], z - sk.c[2]) - sk.r, 0.02)
      d += mouthCarve(p)
      for (const o of blowParts) if (near(o, p, 0.03)) d = -smin(-d, o.dist(x, y, z), 0.005)
      return d
    }
  const head = (base: Field): Field => {
    const w = whole(base)
    return (x, y, z) => {
      const d = w(x, y, z)
      const p: V3 = [x, y, z]
      if (!nearHead(p)) return d
      return -smin(-d, jawRegion(p), filletAt(p))
    }
  }
  const tongue = (() => {
    const tx = cornerL[0] + (frontL[0] - cornerL[0]) * TONGUE.at
    const c = h.at([tx, slitY(tx, 0) - TONGUE.r[1] + TONGUE.rise, 0])
    return ellipsoid('tongue', c, mul(TONGUE.r, K), 0)
  })()
  const jaw = (base: Field): Field => {
    const w = whole(base)
    return (x, y, z) => {
      const p: V3 = [x, y, z]
      if (!nearHead(p)) return 1
      const d = w(x, y, z)
      const j = -smin(-w(...jawPushed(p)), -jawRegion(p), filletAt(p))
      return Math.min(j, Math.max(tongue.dist(x, y, z), d + 0.02))
    }
  }
  const wholeF = whole(f)

  const inkAt = (p: V3, part: 'head' | 'jaw') => {
    const depth = Math.max(0, -f(...p))
    const o = nearest(blowParts, p, 0.03)
    let ink = o < 0.05 ? Math.max(INK_FLOOR, o + 0.004 - 1.5 * depth) : 1
    if (!nearHead(p)) return ink
    const l = h.local(p)
    const w = wholeF(...p)
    const fr = frontOf(p)
    const onMouth = Math.abs(slitY(l[0], l[2]) - l[1]) * K < 0.012
    const lip = (part === 'head' ? LIP.head * K : insetD() + LIP.jaw * K) * fr + LIP.rear * K * (1 - fr)
    if (onMouth && inwardAt(l) > lip && Math.abs(jawRegion(p)) < 0.012) {
      const r = Math.hypot((l[0] - hingeL[0]) / THROAT_INK.x, l[2] / THROAT_INK.z)
      ink = INK.throat + (INK.palate - INK.throat) * smooth(THROAT_INK.from, 1, r)
      if (part === 'jaw') ink = Math.max(ink, rimInk(inwardAt(l) - lip))
    } else if (onMouth && inwardAt(l) > lip - 0.014 && Math.abs(jawRegion(p)) < 0.012) ink = part === 'jaw' ? rimInk(inwardAt(l) - lip) : INK.clear
    if (part === 'jaw' && w < -0.008 && tongue.dist(...p) < 0.004 && ink < 0) ink += (INK.tongue - ink) * smooth(0.0005, 0.0035, -jawDepths(p)[0])
    return ink
  }
  const shadeAt = (p: V3) => {
    if (nearest(blowParts, p, 0.03) > 0.01) return 1
    const k = Math.min(1, Math.max(0, -f(...p) / BLOW_SHADE.depth))
    return 1 - BLOW_SHADE.dark * k * k * (3 - 2 * k)
  }
  const nearFeature = (p: V3) => {
    if (nearest(blowParts, p, 0.03) < 0.02) return true
    if (Math.hypot(...sub(p, mouthBox)) > mouthBoxR) return false
    return surf.some((q) => Math.hypot(...sub(p, q)) < 0.035)
  }

  // the membranes at the mouth's corners, one per side (see the cocodrilo's)
  const cheek = { pts: [] as V3[], tris: [] as number[], colors: [] as number[], blend: [] as number[], groups: [] as number[] }
  const MB = MEMBRANE
  const sidePath = (side: number) => {
    const rearRun = side > 0 ? rearL : rearR
    const fwdRun = side > 0 ? lineLocal.slice().reverse() : lineLocal
    const onSide = fwdRun.filter((_, i) => i < fwdRun.length / 2)
    const pts = [...rearRun, ...onSide]
    const arcs = [0]
    for (let i = 1; i < pts.length; i++) arcs.push(arcs[i - 1]! + Math.hypot(...sub(pts[i]!, pts[i - 1]!)))
    return { pts, arcs, corner: arcs[rearRun.length]! }
  }
  for (const side of [1, -1]) {
    const { pts, arcs, corner } = sidePath(side)
    const at = (a: number): [V3, number, number] => {
      let i = 0
      while (i < arcs.length - 2 && arcs[i + 1]! < a) i++
      const k = Math.min(1, Math.max(0, (a - arcs[i]!) / (arcs[i + 1]! - arcs[i]! || 1)))
      const A = pts[i]!
      const B = pts[i + 1]!
      const nx = -(B[2] - A[2]) * -side
      const nz = (B[0] - A[0]) * -side
      const ln = Math.hypot(nx, nz) || 1
      return [add(A, sub(B, A), k), nx / ln, nz / ln]
    }
    const base = cheek.pts.length
    const J = MB.cols
    const R = MB.rows
    for (let r = 0; r <= R; r++) {
      const v = r / R
      const bow = Math.sin(Math.PI * v)
      const len = corner + MB.reach * (1 - MB.notch * bow)
      for (let j = 0; j <= J; j++) {
        const a = MB.start * corner + (j / J) * (len - MB.start * corner)
        const [q, nx, nz] = at(a)
        const inset = (MB.inset + MB.fold * bow * smooth(0, 0.06, a)) / K
        const x = q[0] + nx * inset
        const z = q[2] + nz * inset
        cheek.pts.push(h.at([x, slitY(x, z) + MB.off * (2 * v - 1) * smooth(corner, corner + 0.1, a), z]))
        cheek.blend.push(v)
        const MS = MEMBRANE_SHADE
        const toHinge = 1 - smooth(0, corner + 0.02, a)
        const c = [0, 1, 2].map((i) => {
          const lining = MS.edge[i]! + (MS.front[i]! - MS.edge[i]!) * smooth(corner, corner + MB.reach, a)
          const edge = lining + (MS.hinge[i]! - lining) * MS.top * (1 - v)
          const fold = edge + (MS.fold[i]! - edge) * bow
          return fold + (MS.hinge[i]! - fold) * toHinge
        })
        cheek.colors.push(...c.map(linear))
      }
    }
    const tris: number[] = []
    for (let r = 0; r < R; r++)
      for (let j = 0; j < J; j++) {
        const a0 = base + r * (J + 1) + j
        const b0 = a0 + 1
        const a1 = a0 + J + 1
        const b1 = a1 + 1
        if (side > 0) tris.push(a0, b0, a1, a1, b0, b1)
        else tris.push(a0, a1, b0, a1, b1, b0)
      }
    cheek.tris.push(...tris)
    cheek.groups.push(tris.length)
  }

  const hinge = h.at([hingeL[0], hingeL[1], 0])
  const throatWeight = (p: V3) => {
    if (!nearHead(p)) return 0
    const [under, front] = jawDepths(p)
    return smooth(-THROAT.len, 0, front) * smooth(0, THROAT.depth, under) * (1 - smooth(0.004, 0.012, front))
  }
  const jawWeight = (p: V3) => {
    const [under, front] = jawDepths(p)
    return Math.max(jawShare(front), smooth(0, THROAT.depth, under))
  }
  // the bite: on the closed mouth's seam, a little behind the front
  const biteX = frontL[0] - 0.03
  const bite = h.at([biteX, slitY(biteX, 0), 0])
  const jawBox = {
    min: [hinge[0] - 0.14, s.floorY - 0.02, -s.jawZ] as V3,
    max: [s.nose + 0.03, h.at([0, 0.08, 0])[1], s.jawZ] as V3,
  }
  const nearMouth = (p: V3) => {
    if (!nearHead(p)) return false
    const [under, front] = jawDepths(p)
    return Math.abs(under) < 0.05 && front > -0.02
  }
  return { eyes, mouth: surf, bite, hinge, blow: add(blowAt, top.n, 0.01), head, jaw, jawBox, cheek, nearFeature, nearMouth, inkAt, lineAt, shadeAt, throatWeight, jawWeight, teeth }
}

/** The teeth as one mesh: a lathe round each tooth's axis, a buried root flared into the gum, a cone to a point, a small
 * round cap; a gum tint at the gum. */
function toothGeometry(teeth: { root: V3; gum: V3; tip: V3; r: number; along: V3; upper: boolean }[]) {
  const T = TEETH
  const pos: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const upper: number[] = []
  for (const t of teeth) {
    const axis = norm(sub(t.tip, t.gum))
    const len = Math.hypot(...sub(t.tip, t.gum))
    const rootLen = Math.hypot(...sub(t.gum, t.root))
    const u = norm(tangent(t.along, axis))
    const w = cross(axis, u)
    const rt = t.r * T.tip
    const rings: [number, number, number][] = [[-rootLen, t.r * (1 + T.flare), 1]]
    for (let i = 0; i <= T.rings; i++) {
      const s = i / T.rings
      const cone = t.r * (1 - (1 - T.tip) * s)
      const flare = 1 + T.flare * (1 - smooth(0, 0.3, s))
      rings.push([s * len, cone * flare, 1 - smooth(0, TOOTH_GUM.len, s)])
    }
    for (let i = 1; i <= T.tipRings; i++) {
      const a = (i / (T.tipRings + 1)) * (Math.PI / 2)
      rings.push([len + rt * Math.sin(a), rt * Math.cos(a), 0])
    }
    const base = pos.length / 3
    pos.push(...add(t.gum, axis, -rootLen))
    col.push(...TOOTH_GUM.color)
    for (const [a, r, g] of rings)
      for (let j = 0; j < T.segs; j++) {
        const th = (j / T.segs) * Math.PI * 2
        const p = add(add(t.gum, axis, a), add(mul(u, Math.cos(th) * r), w, Math.sin(th) * r * T.flat))
        pos.push(...p)
        col.push(...[0, 1, 2].map((c) => 1 + (TOOTH_GUM.color[c]! - 1) * g))
      }
    pos.push(...add(t.gum, axis, len + rt))
    col.push(1, 1, 1)
    const n = rings.length
    const ring = (i: number, j: number) => base + 1 + i * T.segs + (j % T.segs)
    for (let j = 0; j < T.segs; j++) idx.push(base, ring(0, j + 1), ring(0, j))
    for (let i = 0; i < n - 1; i++)
      for (let j = 0; j < T.segs; j++) idx.push(ring(i, j), ring(i, j + 1), ring(i + 1, j), ring(i + 1, j), ring(i, j + 1), ring(i + 1, j + 1))
    const top = base + 1 + n * T.segs
    for (let j = 0; j < T.segs; j++) idx.push(ring(n - 1, j), ring(n - 1, j + 1), top)
    for (let i = 0; i < 2 + n * T.segs; i++) upper.push(t.upper ? 1 : 0)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return { geo, upper }
}

// ── flaps ───────────────────────────────────────────────────────────────────
/** the share of sampled flaps kept, per bone (BONES order): the back's topline, the dorsal and the flukes, sparse */
const FLAP_KEEP = [0, 0.05, 0, 0.07, 0.1, 0.12, 0, 0, 0]
const FLAP_OWN = 0.9

/** Silhouette flaps: only on the back's topline (behind the head), the dorsal's trailing half and the flukes' trailing
 * edges. */
function bodyFlaps(s: Shape, body: THREE.BufferGeometry, tiles: Tiles, fs: OutlineFlapSettings, plain: Field, parts: Part[], weights: (p: V3) => Float64Array, palette: Colours): Flap[][] {
  const dorsal = parts.find((q) => q.name === 'dorsal')!
  const flukes = parts.filter((q) => q.name === 'flukeL' || q.name === 'flukeR')
  const pecs = parts.filter((q) => q.name === 'pecL' || q.name === 'pecR')
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  const headX = s.spine.head
  const flaps = outlineFlaps(
    body,
    fs,
    (p) => {
      const r = regionAt(tiles, p)
      if (r === 'belly' || r === 'mark' || r === 'accent1' || r === 'accent2') return null
      if (pecs.some((q) => q.dist(...p) < 0.01)) return null
      const onDorsal = dorsal.dist(...p) < 0.006
      const fluke = flukes.find((q) => q.dist(...p) < 0.006)
      if (fluke) {
        // the trailing edges only, out from the notch
        fluke.info(...p, info)
        if (info.a < 0.04 || info.t < 0.3) return null
      } else if (onDorsal) {
        dorsal.info(...p, info)
        if (info.a < 0.0) return null
      } else {
        if (p[0] > headX) return null
        if (gradient(plain, ...p)[1] < 0.6) return null
      }
      const w = weights(p)
      const b = dominant(w)
      if (w[b]! < FLAP_OWN) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? PALETTES[palette][r] : null
    },
    () => norm([-1, -0.15, 0]),
    23,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    if (f.n[1] > 0.6) {
      f.scale *= 0.75
      f.lift *= 0.55
    }
    out[dominant(weights(f.p))]!.push(f)
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Delfin {
  /** the whole body but the lower jaw, skinned to BONES; `ink`, `inkLine`, `shade`, `planeBias` for tileMaterial */
  body: THREE.BufferGeometry
  /** the lower jaw (with the tongue), a solid of its own on the jaw bone */
  jaw: THREE.BufferGeometry
  /** the mouth's corner membranes (groups 0 left, 1 right), vertex colours */
  cheeks: THREE.BufferGeometry
  /** the teeth, one mesh: the upper ones on the head bone, the lower on the jaw's; vertex colours */
  teeth: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  flaps: Flap[][]
  /** each bone's pivot (rest pose) */
  pivots: V3[]
  /** where a bite lands (the closed mouth's seam, rest pose) */
  bite: V3
  /** the blowhole's mouth (rest pose, on the head bone): where the spray comes from */
  blow: V3
}

function bounds(parts: Part[], pad: number): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, p.bc[i]! - p.br - pad)
      max[i] = Math.max(max[i]!, p.bc[i]! + p.br + pad)
    }
  min[1] = Math.max(min[1]!, 0.25)
  return { min, max }
}

/** the flanks keep their tiles on the side plane (z), so the cape's and belly's lines run along its rows */
const FLANK_BIAS = 0.3
const FEATURE_BIAS = 0.5
/** the beak's front keeps its tiles on the front plane (x) */
const SNOUT_BIAS = 0.25

export function buildDelfin(variant: DelfinVariant, eyeScale: number, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null = null): Delfin {
  const s = SHAPE_A
  const palette = coloursOf(variant)
  const h = headFrame(s)
  const parts = bodyParts(s)
  const plain = fieldOf(parts)
  const fc = face(plain, s, h, eyeScale)
  // (padded past the parts: a wide blend swells the surface beyond each part's own bounds)
  const b = bounds(parts, 0.08)
  const weights = skinner(s, parts, fc.throatWeight)
  const jawWeights = (p: V3) => {
    const w = weights(p)
    const hj = w[HEAD_BONE]! + w[JAW_BONE]!
    const j = fc.jawWeight(p)
    w[JAW_BONE] = hj * j
    w[HEAD_BONE] = hj * (1 - j)
    return w
  }
  const dress = (geo: THREE.BufferGeometry, part: 'head' | 'jaw', wf: (p: V3) => Float64Array) => {
    const pos = geo.attributes.position as THREE.BufferAttribute
    const nrm = geo.attributes.normal as THREE.BufferAttribute
    const ink = new Float32Array(pos.count)
    const inkLine = new Float32Array(pos.count * 4)
    const shade = new Float32Array(pos.count)
    const bias = new Float32Array(pos.count * 3)
    const lock = new Uint8Array(pos.count)
    for (let i = 0; i < pos.count; i++) {
      const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
      ink[i] = fc.inkAt(p, part)
      inkLine.set(fc.lineAt(p, part), i * 4)
      shade[i] = fc.shadeAt(p)
      const w = wf(p)
      let spine = 0
      for (const bn of SPINE_BONES) spine += w[bn]!
      const nx = nrm.getX(i)
      const ny = nrm.getY(i)
      const nz = nrm.getZ(i)
      bias[i * 3 + 2] = FLANK_BIAS * spine * smooth(0.5, 0.8, Math.abs(nz) + 0.2) * smooth(-0.8, -0.5, ny) * (1 - smooth(0.55, 0.8, ny))
      bias[i * 3] = SNOUT_BIAS * smooth(0.55, 0.8, nx)
      if (fc.nearFeature(p)) {
        const n = gradient(plain, ...p).map(Math.abs)
        const m = Math.max(...n)
        bias[i * 3 + n.indexOf(m)]! += FEATURE_BIAS * smooth(0.6, 0.8, m)
      }
      const line = inkLine.subarray(i * 4, i * 4 + 3)
      // pinned: the lips' rim and the ink edges round it, the mouth's line, the blowhole; not the mouth's inside
      const inside = ink[i]! <= MOUTH_FREE
      lock[i] = (!inside && (ink[i]! < INK_KEEP || fc.nearMouth(p))) || ink[i] === INK.clear || Math.hypot(line[0]!, line[1]!, line[2]!) < INK_KEEP || shade[i]! < 0.999 ? 1 : 0
    }
    geo.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
    geo.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
    geo.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
    geo.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
    addSkin(geo, wf)
    return lock
  }
  const body = surfaceNetsOf(fc.head(plain), b.min, b.max)
  const lock = dress(body, 'head', weights)
  const jaw0 = surfaceNetsOf(fc.jaw(plain), fc.jawBox.min, fc.jawBox.max)
  const jawLock = dress(jaw0, 'jaw', jawWeights)
  const tw = toothGeometry(fc.teeth)
  const headOnly = new Float64Array(BONES.length)
  headOnly[HEAD_BONE] = 1
  const jawOnly = new Float64Array(BONES.length)
  jawOnly[JAW_BONE] = 1
  addSkin(tw.geo, (_, i) => (tw.upper[i] ? headOnly : jawOnly))
  const cheeks = new THREE.BufferGeometry()
  cheeks.setAttribute('position', new THREE.Float32BufferAttribute(fc.cheek.pts.flat(), 3))
  addSkin(cheeks, (p, i) => {
    const v = fc.cheek.blend[i]!
    const a = Float64Array.from(weights(p))
    const bw = jawWeights(p)
    return a.map((w, k) => w + (bw[k]! - w) * v)
  })
  cheeks.setAttribute('color', new THREE.Float32BufferAttribute(fc.cheek.colors, 3))
  cheeks.setIndex(fc.cheek.tris)
  let start = 0
  fc.cheek.groups.forEach((n, i) => {
    cheeks.addGroup(start, n, i)
    start += n
  })
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const tiles = paint({ s, eyes: fc.eyes, mouth: fc.mouth, eyeR: EYE_R * eyeScale }, palette, parts, b.min, dims)
  const flaps = bodyFlaps(s, body, tiles, flapSettings, plain, parts, weights, palette)
  const S = s.spine
  const at = (x: number): V3 => [x, axisY(s, x), 0]
  const pecO = (side: number): V3 => [s.fins.pec.o[0], s.fins.pec.o[1], s.fins.pec.o[2] * side]
  const pivots: V3[] = [at(S.root), at(S.chest), at(S.head), at(S.mid), at(S.stock), at(S.fin), fc.hinge, pecO(1), pecO(-1)]
  const jaw = simplify ? simplifyMesh(jaw0, simplify, jawLock) : jaw0
  return { body: simplify ? simplifyMesh(body, simplify, lock) : body, jaw, cheeks, teeth: tw.geo, tiles, eyes: fc.eyes, flaps, pivots, bite: fc.bite, blow: fc.blow }
}

const surfaceNetsOf = (f: Field, min: V3, max: V3) => surfaceNets(f, min, max, MESH_H)

// ── pose ────────────────────────────────────────────────────────────────────
export interface DelfinPose {
  /** the whole body: bob (up, model units), pitch (+ = nose up), roll (about its long axis) and yaw */
  bob: number
  pitch: number
  roll: number
  yaw: number
  /** the spine's side turns (rad, + = toward its left): chest, mid, tail stock, flukes; and their pitch (+ = up: the
   * dolphin's beat) */
  spine: [number, number, number, number]
  spinePitch: [number, number, number, number]
  /** head turn (+ = toward its left) and nod (+ = beak up) */
  headYaw: number
  nod: number
  /** the pectorals: trim (+ = tips down) and sweep (+ = back) */
  pec: number
  pecSweep: number
  /** the jaw's opening (rad) */
  jaw: number
}

type Four = [number, number, number, number]
const four = (f: (i: number) => number) => [0, 1, 2, 3].map(f) as Four

/** A pleasant rest pose for screenshots: level, the flukes a touch up. */
export const FROZEN: DelfinPose = {
  bob: 0,
  pitch: 0,
  roll: 0,
  yaw: 0,
  spine: [0, 0, 0, 0],
  spinePitch: [0, 0.01, -0.03, -0.06],
  headYaw: 0,
  nod: 0,
  pec: 0,
  pecSweep: 0,
  jaw: 0,
}

/** How much of each motion (1 = as designed) and the rate. The animation panel's sliders. */
export interface DelfinAmount {
  tail: number
  body: number
  head: number
  fins: number
  jaw: number
  bob: number
  rate: number
}
export const DELFIN_AMOUNT: DelfinAmount = { tail: 1, body: 1, head: 1, fins: 1, jaw: 1, bob: 1, rate: 1 }

/** one fluke beat (s) */
const BEAT = 1.25
/** the travelling wave, up and down: its amplitude at each spine bone (widest at the flukes) and its lag per bone */
const WAVE = { amp: [0.02, 0.05, 0.13, 0.3] as Four, lag: 0.9 }
/** the porpoising path: one slow rise and fall (s), its height */
const PORPOISE = { period: 3.75, lift: 0.07 }

/** Swimming in place: the flukes beat up and down, a wave rolling forward through the whole body from the stock, the
 * head held steady against it; the whole body rides a gentle up-and-down path, pitched along it; the pectorals steer. */
export function swimPose(t: number, headYaw = 0, a: DelfinAmount = DELFIN_AMOUNT): DelfinPose {
  const ph = (2 * Math.PI * t * a.rate) / BEAT
  const slow = (2 * Math.PI * t * a.rate) / PORPOISE.period
  const spinePitch = four((i) => (i < 2 ? a.body : a.tail) * WAVE.amp[i]! * Math.sin(ph - WAVE.lag * i))
  return {
    ...FROZEN,
    bob: a.bob * PORPOISE.lift * Math.sin(slow),
    // pitched along the path (its slope)
    pitch: a.bob * 0.07 * Math.cos(slow) - a.body * 0.012 * Math.sin(ph),
    roll: a.body * 0.03 * Math.sin(slow * 0.5),
    spinePitch,
    headYaw,
    nod: -spinePitch[0] + a.body * 0.012 * Math.sin(ph) + a.head * 0.02 * Math.sin(slow + 0.4),
    pec: a.fins * (0.08 * Math.sin(slow + 0.3) + 0.03 * Math.sin(ph)),
    pecSweep: a.fins * 0.05 * Math.cos(slow),
  }
}

/** The idle's clock: one cycle (s); the blowhole's puff (from, to) and the chirp (from, to). */
export const IDLE = { period: 7, puff: [0.8, 2.0] as [number, number], chirp: [3.6, 4.5] as [number, number] }

/** Hovering: a slow bob, the flukes stirring, the blowhole puffing a little paper spray, a chirp with the beak slightly
 * open, the head nodding. */
export function idlePose(t: number, headYaw = 0, a: DelfinAmount = DELFIN_AMOUNT): DelfinPose {
  const u = (t * a.rate) % IDLE.period
  const ph = (2 * Math.PI * t * a.rate) / 3.2
  const chirp = smooth(IDLE.chirp[0], IDLE.chirp[0] + 0.15, u) * (1 - smooth(IDLE.chirp[1] - 0.2, IDLE.chirp[1], u))
  const puff = smooth(IDLE.puff[0] - 0.3, IDLE.puff[0], u) * (1 - smooth(IDLE.puff[0] + 0.3, IDLE.puff[1], u))
  return {
    ...FROZEN,
    bob: a.bob * 0.04 * Math.sin((2 * Math.PI * t) / 4.4) + a.bob * 0.02 * puff,
    pitch: a.bob * 0.025 * Math.sin((2 * Math.PI * t) / 5.1) + 0.03 * puff,
    roll: a.body * 0.04 * Math.sin((2 * Math.PI * t) / 6.3),
    spinePitch: four((i) => FROZEN.spinePitch[i]! + (i < 2 ? a.body : a.tail) * [0.01, 0.025, 0.06, 0.12][i]! * Math.sin(ph - 0.9 * i)),
    headYaw: headYaw + a.head * 0.12 * Math.sin((2 * Math.PI * t) / 7.7),
    // a nod, and the beak lifted to chirp, chattering
    nod: a.head * (0.05 * Math.sin((2 * Math.PI * t) / 3.5) + 0.12 * chirp),
    pec: a.fins * 0.1 * Math.sin((2 * Math.PI * t) / 4.4 + 0.6),
    jaw: a.jaw * chirp * (0.1 + 0.05 * Math.sin(u * 40)),
  }
}

/** a keyed value: [time, value] pairs, eased between them, held before the first and after the last */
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

/** how wide the jaw opens (rad) */
const JAW_OPEN = 0.5
/** The eat clip's timing, for the stage: the fish drifts past until the snap, is held crosswise in the beak, tossed (it
 * flips head first) and slides in, gone at the swallow; `open` is the widest moment (for screenshots). */
export const EAT_FISH = { period: 6, turn: 0.7, snap: 1.5, toss: 2.1, catch: 2.5, gone: 3.2, open: 1.35 }

/**
 * Eating: hovering, a paper fish drifts past on its left; a quick turn toward it (–1.0 s), the jaw opens wide (–1.35 s),
 * SNAPS shut on it (1.5 s), the head tosses up (the fish flips head first, 2.1–2.5 s), the jaw opens to swallow (fish
 * gone at 3.2 s), two gulps, back to hovering.
 */
export function eatPose(t: number, headYaw = 0, a: DelfinAmount = DELFIN_AMOUNT): DelfinPose {
  const u = (t * a.rate) % EAT_FISH.period
  const base = idlePose(t, headYaw, { ...a, jaw: 0, head: a.head * 0.4 })
  const turn = keyed(
    [
      [0.3, 0],
      [0.9, 1],
      [1.6, 1],
      [2.3, 0.2],
      [3.4, 0],
    ],
    u,
  )
  const open = keyed(
    [
      [0, 0],
      [0.85, 0],
      [1.3, 1],
      [1.4, 1],
      [1.52, 0.06],
      [2.05, 0.06],
      [2.25, 0.35],
      [2.5, 0.3],
      [2.95, 0.42],
      [3.2, 0.05],
      [3.45, 0.18],
      [3.65, 0],
      [3.85, 0.12],
      [4.05, 0],
    ],
    u,
  )
  const nod = keyed(
    [
      [0, 0],
      [0.85, 0],
      [1.3, -0.06],
      [1.55, 0.02],
      [2.0, -0.05],
      [2.3, 0.38],
      [2.55, 0.3],
      [3.1, 0.22],
      [3.6, 0.05],
      [4.2, 0],
    ],
    u,
  )
  return {
    ...base,
    yaw: base.yaw + a.body * 0.22 * turn,
    headYaw: base.headYaw + a.head * 0.28 * turn,
    spine: four((i) => -a.body * [0.04, 0.06, 0.06, 0.05][i]! * turn),
    nod: base.nod + a.head * nod,
    pitch: base.pitch + a.body * 0.1 * nod,
    jaw: a.jaw * JAW_OPEN * open,
  }
}

/** one leap (s) */
const LEAP = 4.6
/**
 * Leaping: dips, surges up nose-first with the flukes beating hard, arcs up in a breach, spins once round its long axis
 * at the top, and dives back down to the swimming height nose-first.
 */
export function leapPose(t: number, headYaw = 0, a: DelfinAmount = DELFIN_AMOUNT): DelfinPose {
  const u = (t * a.rate) % LEAP
  const surge = smooth(0.3, 0.6, u) * (1 - smooth(1.4, 1.8, u))
  const base = swimPose(t, headYaw, { ...a, tail: a.tail * (1 + 0.6 * surge) })
  const beat = (2 * Math.PI * t * a.rate) / 0.5
  const spinePitch = four((i) => base.spinePitch[i]! + a.tail * surge * [0, 0.04, 0.12, 0.25][i]! * Math.sin(beat - 0.9 * i))
  const lift = keyed(
    [
      [0, 0],
      [0.45, -0.1],
      [1.3, 0.6],
      [2.05, 0.95],
      [2.8, 0.6],
      [3.6, -0.06],
      [4.1, 0.01],
      [4.6, 0],
    ],
    u,
  )
  const pitch = keyed(
    [
      [0, 0],
      [0.45, -0.18],
      [0.95, 0.75],
      [1.55, 0.55],
      [2.05, 0],
      [2.6, -0.62],
      [3.3, -0.25],
      [3.9, 0.05],
      [4.6, 0],
    ],
    u,
  )
  // once round, eased, through the top of the arc
  const roll = 2 * Math.PI * smooth(1.55, 2.6, u)
  return {
    ...base,
    spinePitch: four((i) => spinePitch[i]! - a.body * [0.03, 0.06, 0.1, 0.12][i]! * pitch * 0.6),
    bob: base.bob * (1 - surge) + a.bob * lift,
    pitch: base.pitch + a.body * pitch,
    roll: a.body * roll,
    pec: base.pec - a.fins * 0.3 * surge + a.fins * 0.2 * smooth(1.6, 2.0, u) * (1 - smooth(2.4, 2.8, u)),
  }
}

/** the jaw's rest turn (rad) past shut: the lower lip pressed up under the upper, so its cut rim doesn't show at rest */
const JAW_SHUT = 0.04

/** Sets the rig's bones (in BONES order) to a pose; `pivots` are the model's. */
export function applyPose(bones: THREE.Bone[], pose: DelfinPose, pivots: V3[]) {
  const rest = (i: number): V3 => {
    const p = BONE_PARENT[i]!
    const a = pivots[i]!
    const b: V3 = p < 0 ? [0, 0, 0] : pivots[p]!
    return sub(a, b)
  }
  const root = bones[0]!
  const r0 = rest(0)
  root.position.set(r0[0], r0[1] + pose.bob, r0[2])
  root.rotation.set(pose.roll, pose.yaw, pose.pitch, 'YZX')
  ;[1, 3, 4, 5].forEach((b, i) => bones[b]!.rotation.set(0, pose.spine[i]!, pose.spinePitch[i]!, 'YZX'))
  const head = bones[HEAD_BONE]!
  const rh = rest(HEAD_BONE)
  head.position.set(...rh)
  head.rotation.set(0, pose.headYaw, pose.nod, 'YZX')
  PEC_BONES.forEach((b, i) => {
    const side = i === 0 ? 1 : -1
    bones[b]!.rotation.set(side * pose.pec, -side * pose.pecSweep, 0, 'XYZ')
  })
  const rj = rest(JAW_BONE)
  bones[JAW_BONE]!.position.set(...rj)
  bones[JAW_BONE]!.rotation.set(0, 0, JAW_SHUT * (1 - smooth(0, 0.08, pose.jaw)) - pose.jaw)
}
