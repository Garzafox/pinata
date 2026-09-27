// PROTOTYPE — el tiburón, the piñata great white, built procedurally once, cruising through the garden air above the
// grass, then posed by bones.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a slim, long torpedo (a tube with a radius profile, a
//             little narrower than deep, deepest under the first dorsal fin), a head blended onto its front with a conical
//             snout, its tip turned up a little, overhanging the mouth, and the fins as extruded outlines (a 2D outline in the fin's plane, swept
//             round by a sphere a few mesher cells thick, so every edge is round) blended into the body as ridges: the
//             tall first dorsal a third of the way back, long sickle pectorals swept back and down, small pelvics, a
//             small second dorsal and anal fin by the tail stock, and a crescent tail, its upper lobe the longer.
//             Eye sockets, two small comma nostrils under the snout's tip and the mouth's line (a wide, shallow U under
//             the snout, its corners level: no grin, under an upper-lip bead) are carved in.
//             Tiburón space: +x forward (snout), +y up (the ground is y = 0; it hovers, its belly ≈ 0.3 up), +z its left.
//             Fox units.
//   jaw     — the tortuga's / cocodrilo's recipe: the lower jaw (with the chin and the throat's front) cut off the head
//             along the mouth's surface and meshed as a solid of its own on the jaw bone, hinged well back under the eye;
//             closed the seam is the mouth's line, open the cut faces are the palate and the floor (pale pink, darkening
//             to a plum throat) with a tongue, and dark membranes close the mouth's corners only. Triangular ivory teeth
//             on both jaws, seated under the lips (meshed on their own).
//   regions — a 3D grid of band regions (slate blue-grey back, cream belly under a wavy countershade line, fuchsia fin
//             tips); ../paper/tileMaterial.ts lays paper tiles over it, one region per tile. The marigold saddles and the
//             turquoise and fuchsia rings (BANDS) are laid by the stage on whole rows of tiles, so their edges are
//             straight. The gill slits are per-fragment ink in the stage (see GillSpec), not tiles.
//   skin    — body vertices weighted to 9 bones (root, chest, head, mid, tail stock, tail fin, jaw, two pectorals); the
//             spine's share is split along x, so a wave can run down it to the tail.
//   flaps   — tile-sized paper sheets at the silhouette only (../paper/flaps.ts outline mode): on the back's topline
//             ahead of the bands, the first dorsal's trailing half and the tail's upper lobe, sparse; never on the face,
//             belly, pectorals or the tail's lower lobe.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** Paper tile size — the fox's paper (the tiburón is built in fox units at its own size). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size. */
const MESH_H = 0.011
/** The body's simplification: about half a mesher cell, the normals weighing 3 (the cerdo's, the vaca's). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.0055, weights: { normal: 3, planeBias: 4, ink: 10 } }
/** Vertices this close to an ink feature (the nostrils, the mouth's line and rim) keep the fine mesh's spacing. */
const INK_KEEP = 0.03
/** ink at or under this is the mouth's inside (see INK), left free to simplify */
const MOUTH_FREE = -0.1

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
 * sphere of radius `t` (the half thickness: `t[0]` at the root, `t[1]` at the tip), so the outline is inset by it and
 * every edge is fully round. Its root runs `bury` inside the body, so it grows out of it as a blended ridge.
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

/** A fin part. Its info: t = a over the outline's reach along span (− below the root: the tail's lower lobe), a = b
 * (along the chord), r = how far inside the outline (0 at the edge). */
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
  const aMin = Math.min(...poly.map((q) => q[0]))
  // the bounding sphere round the outline's points in 3D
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
  const thick = (a: number) => f.t[0] + (f.t[1] - f.t[0]) * smooth(0, 1, Math.abs(a) / (a >= 0 ? aMax : -aMin || 1))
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
      out.t = a >= 0 ? a / aMax : -a / (aMin || -1)
      out.a = b
      out.r = -polyDist(poly, a, b)
    },
  }
}

// ── shape ───────────────────────────────────────────────────────────────────
/**
 * A band across the body, on whole rows of tiles: where it runs, the stage lays the flanks' paper in rows along x (see
 * withBands in TiburonStage.tsx; the back's and the belly's rows already run along x), so its edges are straight tile-row
 * edges. From row `rows[0]` back to row `rows[1]` (x = row × TILE_H, negative behind the middle); a whole ring, or with
 * `low` a saddle over the back only, down to that height (world y).
 */
export interface Band {
  rows: [number, number]
  color: Region
  low?: number
}

/** The gill slits (world x, y): five vertical lines on each flank, the first at `x0`, each `step` further back, centred
 * on `y`, `half` tall each side of it (the last `taper` × shorter), bowed forward at their ends by `bend` × dy². Drawn
 * per fragment in the stage (see tiburonSkin). */
export interface GillSpec {
  x0: number
  step: number
  y: number
  half: number
  taper: number
  bend: number
  width: number
}

interface Shape {
  /** the torso: its axis points and radii (up/down), and its width over its depth */
  body: { pts: V3[]; r: number[]; wide: number }
  /** the head's bulge: an ellipsoid blended onto the torso's front, its long axis tilted `tilt` rad nose-up */
  head: { c: V3; r: V3; k: number; tilt: number }
  /** the face's frame: its centre and scale (head-local numbers are drawn at this scale about it) */
  headC: V3
  headK: number
  /**
   * The mouth (head-local): one family of rays, from the head's middle line at height `y0`, x running from `front` back
   * to `corner` as |u|^`pow`; the middle ray leans `fwd` forward (so the U's middle lands on the head's lower front,
   * with a chin under it), turning from down round the head's side `phi` rad at the corners, `kink` more over their
   * last fifth: an upturn at the corners (0 here: level corners, no grin).
   */
  mouth: { front: number; corner: number; y0: number; phi: number; kink: number; pow: number; fwd: number }
  /** the eyes: rays from `at` (head-local, z per side) along `dir`; each turned `turn` forward from the surface's normal,
   * so both show head-on */
  eye: { at: V3; dir: V3; turn: number }
  /** the nostrils: from `at` (head-local) along `dir` (z per side) */
  nostril: { at: V3; dir: V3 }
  fins: { dorsal: FinSpec; dorsal2: FinSpec; anal: FinSpec; pec: FinSpec; pelvic: FinSpec; tail: FinSpec }
  /** the countershade line's height by x (world): cream below it */
  shade: [number, number][]
  gills: GillSpec
  /** the teeth: along each side of the mouth, as fractions of the line's half length (front 0 … corner 1), their
   * radius and length at the front */
  teeth: { upper: number[]; lower: number[]; r: number; len: number }
  /** the bones' pivots (x on the axis): chest, head, mid, tail stock, tail fin; and the root (the body's middle) */
  spine: { chest: number; head: number; mid: number; stock: number; fin: number; root: number }
  /** where each fin tip turns fuchsia (× its reach) */
  tip: { dorsal: number; pec: number; tail: number }
}

/** the torso's axis height at x */
const axisY = (s: Shape, x: number) => lerpTable(s.body.pts.map((p) => [p[0], p[1]] as [number, number]), x)

/** scale an outline (a, b) */
const scaled = (o: [number, number][], ka: number, kb: number) => o.map(([a, b]) => [a * ka, b * kb] as [number, number])

/** the first dorsal: a tall triangle, the leading edge convex, the trailing edge hollowed (falcate), a broad root */
const DORSAL: [number, number][] = [
  [-0.12, -0.26],
  [0.0, -0.2],
  [0.12, -0.14],
  [0.24, -0.08],
  [0.34, -0.025],
  [0.41, 0.025],
  [0.385, 0.055],
  [0.3, 0.058],
  [0.2, 0.072],
  [0.1, 0.105],
  [0.02, 0.165],
  [-0.12, 0.24],
]
/** a small fin (second dorsal, anal, pelvic) */
const SMALL: [number, number][] = [
  [-0.06, -0.075],
  [0.03, -0.05],
  [0.085, -0.01],
  [0.095, 0.02],
  [0.06, 0.03],
  [0.02, 0.04],
  [-0.06, 0.07],
]
/** a pectoral: long and sickle-shaped, swept back */
const PEC: [number, number][] = [
  [-0.06, -0.1],
  [0.05, -0.085],
  [0.16, -0.05],
  [0.28, -0.012],
  [0.38, 0.03],
  [0.43, 0.062],
  [0.405, 0.078],
  [0.3, 0.06],
  [0.2, 0.066],
  [0.1, 0.09],
  [0.02, 0.13],
  [-0.06, 0.15],
]
/** the tail (a = up from the stock's axis, b = back from it): a crescent, the upper lobe the longer, the fork hollowed */
const TAIL: [number, number][] = [
  [0.07, -0.1],
  [0.11, -0.01],
  [0.18, 0.07],
  [0.27, 0.16],
  [0.345, 0.245],
  [0.37, 0.29],
  [0.33, 0.285],
  [0.22, 0.22],
  [0.11, 0.165],
  [0.02, 0.148],
  [-0.06, 0.168],
  [-0.17, 0.205],
  [-0.275, 0.238],
  [-0.24, 0.175],
  [-0.14, 0.09],
  [-0.08, 0.02],
  [-0.07, -0.1],
]

/**
 * The shape as designed (the round-1 'sleek racer' the user picked): slim and long (length ≈ 4 × depth), a sharp conical
 * snout turned up a little at its tip, swept fins, a tall crescent tail with a long upper lobe. Drawn at the size it was
 * picked at, then grown by GROW about the belly (see grow), so it reads clearly bigger than the fox and still hovers.
 */
const DESIGN: Shape = {
  body: {
    pts: [
      [0.85, 0.615, 0],
      [0.7, 0.545, 0],
      [0.5, 0.515, 0],
      [0.22, 0.52, 0],
      [-0.1, 0.53, 0],
      [-0.38, 0.545, 0],
      [-0.62, 0.555, 0],
      [-0.7, 0.556, 0],
    ],
    r: [0.062, 0.125, 0.178, 0.215, 0.19, 0.11, 0.05, 0.042],
    wide: 0.88,
  },
  head: { c: [0.6, 0.51, 0], r: [0.22, 0.165, 0.156], k: 0.08, tilt: 0.14 },
  headC: [0.66, 0.5, 0],
  headK: 0.92,
  mouth: { front: 0.01, corner: -0.08, y0: 0.0, phi: 0.98, kink: 0.0, pow: 2.4, fwd: 1.35 },
  eye: { at: [-0.05, 0.03, 0], dir: [0.34, 0.22, 1], turn: 0.35 },
  nostril: { at: [0.17, -0.01, 0], dir: [0.0, -1, 0.42] },
  fins: {
    dorsal: { o: [0.14, 0.64, 0], span: [-0.62, 1, 0], chord: [-1, 0, 0], outline: scaled(DORSAL, 1.0, 0.95), t: [0.028, 0.017], k: 0.045 },
    dorsal2: { o: [-0.44, 0.615, 0], span: [-0.7, 1, 0], chord: [-1, 0, 0], outline: SMALL, t: [0.018, 0.0165], k: 0.022 },
    anal: { o: [-0.48, 0.49, 0], span: [-0.7, -1, 0], chord: [-1, 0, 0], outline: SMALL, t: [0.018, 0.0165], k: 0.022 },
    pec: { o: [0.4, 0.41, 0.11], span: [-0.72, -0.4, 0.6], chord: [-1, 0, 0], outline: scaled(PEC, 1.05, 0.85), t: [0.026, 0.0165], k: 0.04 },
    pelvic: { o: [-0.24, 0.35, 0.055], span: [-0.75, -0.45, 0.5], chord: [-1, 0, 0], outline: SMALL, t: [0.018, 0.0165], k: 0.022 },
    tail: { o: [-0.67, 0.556, 0], span: [-0.12, 1, 0], chord: [-1, 0, 0], outline: scaled(TAIL, 1.22, 1.05), t: [0.026, 0.0165], k: 0.04 },
  },
  shade: [
    [0.98, 0.5],
    [0.76, 0.47],
    [0.6, 0.473],
    [0.35, 0.485],
    [0.0, 0.5],
    [-0.4, 0.525],
    [-0.75, 0.55],
  ],
  gills: { x0: 0.52, step: 0.026, y: 0.49, half: 0.068, taper: 0.09, bend: 2.4, width: 0.0036 },
  teeth: { upper: [0.2, 0.33, 0.46, 0.59, 0.71, 0.82], lower: [0.26, 0.4, 0.53, 0.66, 0.78], r: 0.0082, len: 0.016 },
  spine: { root: 0.12, chest: 0.24, head: 0.46, mid: 0.0, stock: -0.38, fin: -0.64 },
  tip: { dorsal: 0.72, pec: 0.7, tail: 0.66 },
}

/** how much bigger than DESIGN it is built (≈2.7 nose to tail: clearly bigger than the fox), and the point it grows
 * about (under the belly: it still hovers there) */
export const GROW = 1.4
const GROW_AT: V3 = [0, 0.3, 0]
/** a DESIGN x or y where it lands once grown */
const gx = (x: number) => GROW_AT[0] + (x - GROW_AT[0]) * GROW
const gy = (y: number) => GROW_AT[1] + (y - GROW_AT[1]) * GROW

/** A shape grown by k about `at`: positions move, sizes scale; the fins keep their thickness (in mesher cells), and the
 * head-local numbers (mouth, eyes, nostrils, teeth) follow headK. */
function grow(s: Shape, k: number, at: V3): Shape {
  const P = (p: V3): V3 => add(at, sub(p, at), k)
  const X = (x: number) => at[0] + (x - at[0]) * k
  const fin = (f: FinSpec): FinSpec => ({ ...f, o: P(f.o), outline: scaled(f.outline, k, k), k: f.k * k })
  const F = s.fins
  return {
    ...s,
    body: { ...s.body, pts: s.body.pts.map(P), r: s.body.r.map((r) => r * k) },
    head: { ...s.head, c: P(s.head.c), r: mul(s.head.r, k), k: s.head.k * k },
    headC: P(s.headC),
    headK: s.headK * k,
    fins: { dorsal: fin(F.dorsal), dorsal2: fin(F.dorsal2), anal: fin(F.anal), pec: fin(F.pec), pelvic: fin(F.pelvic), tail: fin(F.tail) },
    shade: s.shade.map(([x, y]) => [X(x), at[1] + (y - at[1]) * k]),
    gills: { ...s.gills, x0: X(s.gills.x0), step: s.gills.step * k, y: at[1] + (s.gills.y - at[1]) * k, half: s.gills.half * k },
    spine: Object.fromEntries(Object.entries(s.spine).map(([n, x]) => [n, X(x)])) as Shape['spine'],
  }
}

const SHAPE = grow(DESIGN, GROW, GROW_AT)

/** The head's frame: head-local (x forward, y up, z left) ↔ tiburón space. */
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

const FIN_NAMES = ['dorsal', 'dorsal2', 'anal', 'pecL', 'pecR', 'pelvicL', 'pelvicR', 'tail'] as const

/** the snout widened side to side (DESIGN x, y): evenly by `amount` in front of `to`, fading in from `from` (so from
 * above it's a broader wedge that still tapers straight from the eyes to the tip; widening more toward the tip swelled
 * the cheeks), and only below the eyes (full under `low`, none over `high`), so head-on the eyes still show over it */
const SNOUT_WIDE = { from: 0.5, to: 0.62, amount: 0.1, low: 0.49, high: 0.57 }
/** and narrowed at every height toward the tip (DESIGN x from/to, by up to `amount`): the head's round front swelled
 * out ahead of the eyes, so from above the snout read as a bulb with a nub; this makes it a wedge with straight sides
 * from the eyes to the tip */
const SNOUT_TAPER = { from: 0.62, to: 0.92, amount: 0.12 }

/** A part stretched side to side (z) by a factor that grows toward the snout and down it (see SNOUT_WIDE), then shrinks
 * toward the tip (SNOUT_TAPER); z mapped back into the part's own frame (a rough distance where it narrows, but exact in
 * sign, which is all the mesher needs). */
function widened(part: Part): Part {
  const W = SNOUT_WIDE
  const T = SNOUT_TAPER
  const [from, to, low, high] = [gx(W.from), gx(W.to), gy(W.low), gy(W.high)]
  const [t0, t1] = [gx(T.from), gx(T.to)]
  const f = (x: number, y: number) => (1 + W.amount * smooth(from, to, x) * (1 - smooth(low, high, y))) * (1 - T.amount * smooth(t0, t1, x))
  return {
    ...part,
    br: part.br * (1 + W.amount),
    dist: (x, y, z) => part.dist(x, y, z / f(x, y)),
    info: (x, y, z, out) => part.info(x, y, z / f(x, y), out),
  }
}

function bodyParts(s: Shape): Part[] {
  const parts: Part[] = []
  const B = s.body
  const mid = B.pts[3]!
  parts.push(widened(squashed(tube('torso', B.pts, B.r, 0, [0, -1, 0]), mid, [0, 0, 1], B.wide)))
  const tl = s.head.tilt
  parts.push(widened(ellipsoid('head', s.head.c, s.head.r, s.head.k, [
    [Math.cos(tl), Math.sin(tl), 0],
    [-Math.sin(tl), Math.cos(tl), 0],
    [0, 0, 1],
  ])))
  const F = s.fins
  parts.push(finPart('dorsal', F.dorsal))
  parts.push(finPart('dorsal2', F.dorsal2))
  parts.push(finPart('anal', F.anal))
  parts.push(finPart('pecL', F.pec))
  parts.push(finPart('pecR', F.pec, true))
  parts.push(finPart('pelvicL', F.pelvic))
  parts.push(finPart('pelvicR', F.pelvic, true))
  parts.push(finPart('tail', F.tail))
  return parts
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['back', 'belly', 'fuchsia', 'marigold', 'turquoise'] as const
export type Region = (typeof REGIONS)[number]
export const PALETTE: Record<Region, Rgb> = {
  // a slate blue-grey: the photos' grey as a paper blue
  back: [0x5f, 0x82, 0xa8],
  // cream white underneath
  belly: [0xfb, 0xf2, 0xdc],
  fuchsia: [0xee, 0x2a, 0x8a],
  // cempasúchil
  marigold: [0xfb, 0x9a, 0x1a],
  turquoise: [0x1c, 0xbd, 0xbd],
}
/** regions without paper: none (the teeth are their own mesh, the mouth's inside is ink) */
export const BARE_REGIONS: Region[] = []
export const TIBURON_PAPER = (tileScale = 1): Paper => ({
  colors: REGIONS.map((r) => PALETTE[r]),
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

/** where the countershade dips down the snout's front (world x from/to, its depth at the middle, its half width in z):
 * the grey comes down over the snout's tip, so head-on the edge is a shallow V under the eyes, not a level band */
const SNOUT_DIP = { from: gx(0.724), to: gx(0.897), depth: 0.043 * GROW, half: 0.293 * GROW }

/** The countershade line at (x, z) (world): the table, a slow wave one tile row high and the snout's dip, snapped to the
 * side plane's tile rows (so its edge steps along whole rows, never across a tile; the planes near it are kept to the
 * side and front ones, whose rows both run level: see LINE_BIAS) */
const shadeLine = (s: Shape, x: number, z: number) => {
  const dip = SNOUT_DIP.depth * smooth(SNOUT_DIP.from, SNOUT_DIP.to, x) * Math.max(0, 1 - (z / SNOUT_DIP.half) ** 2)
  const y = lerpTable(s.shade, x) + TILE_H * 0.35 * Math.sin(x * 10 + 0.6) - dip
  return Math.round(y / TILE_H) * TILE_H
}

const BODY_PARTS = new Set(['torso', 'head'])

/** the bands (see Band): three wide marigold saddles across the back from behind the dorsal fin, and a turquoise and a
 * fuchsia ring round the tail stock, in front of the second dorsal */
/** a band's tile rows from its DESIGN x span (front, back), once grown */
const rows = (front: number, back: number): Band['rows'] => [Math.round(gx(front) / TILE_H), Math.round(gx(back) / TILE_H)]
export const BANDS: Band[] = [
  // a collar behind the gills, over the back down to the countershade
  { rows: rows(0.37, 0.335), color: 'turquoise', low: gy(0.5) },
  { rows: rows(0.335, 0.3), color: 'fuchsia', low: gy(0.5) },
  { rows: rows(-0.022, -0.086), color: 'marigold', low: gy(0.559) },
  { rows: rows(-0.129, -0.194), color: 'marigold', low: gy(0.559) },
  { rows: rows(-0.237, -0.302), color: 'marigold', low: gy(0.559) },
  { rows: rows(-0.345, -0.388), color: 'turquoise' },
  { rows: rows(-0.388, -0.431), color: 'fuchsia' },
]
/** the band at x (world), if any */
export const bandAt = (x: number) => BANDS.find((b) => x < b.rows[0] * TILE_H && x >= b.rows[1] * TILE_H)
/** the belly ends at the rings' front edge: behind it, all back */
/** the pectorals' root (× their reach): painted as the flank it grows from */
const PEC_ROOT = 0.16
const BELLY_END = Math.max(...BANDS.filter((b) => b.low === undefined).map((b) => b.rows[0])) * TILE_H

/** a fin's tip colours, outermost first, each band this much of the fin's reach deep */
const TIP_BANDS: Region[] = ['fuchsia', 'turquoise', 'marigold']
const TIP_BAND = 0.09
/** the tail's lower lobe: where its fuchsia tip starts (its reach below the root) */
const TAIL_LOW_TIP = 0.6

/** a fin's colour `t` along its reach whose tip starts at `tip`: the tip bands, then the back */
const finTip = (t: number, tip: number): Region => {
  if (t <= tip - TIP_BAND * (TIP_BANDS.length - 1)) return 'back'
  return TIP_BANDS[Math.min(TIP_BANDS.length - 1, Math.max(0, Math.ceil((tip - t) / TIP_BAND)))]!
}

function regionOf(s: Shape, part: Part, info: PartInfo, p: V3): Region {
  const [x, y] = p
  const name = part.name
  if (name === 'dorsal') return finTip(info.t, s.tip.dorsal)
  if (name === 'pecL' || name === 'pecR') {
    // (the root's blend into the flank follows the countershade, so the line doesn't step down round it)
    if (info.t > PEC_ROOT) return finTip(info.t, s.tip.pec)
  }
  if (name === 'tail') return info.t >= 0 ? finTip(info.t, s.tip.tail) : finTip(-info.t, TAIL_LOW_TIP)
  // (painted here too for the strip paper, inset by a voxel: the tile paper re-lays them on rows (see Band), and the
  // tiles each side of a band read this grid at their centres, which a voxel straddling the edge would colour)
  const body = BODY_PARTS.has(name) || name === 'pecL' || name === 'pecR'
  const band = body && bandAt(x - VOX) === bandAt(x + VOX) ? bandAt(x) : undefined
  if (band && y >= (band.low ?? -1)) return band.color
  if (!body || x < BELLY_END) return 'back'
  return y < shadeLine(s, x, p[2]) ? 'belly' : 'back'
}

function paint(s: Shape, parts: Part[], min: V3, dims: V3): Tiles {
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
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(s, part, info, p))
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
/** root (the body's middle) · chest · head · mid · tail stock · tail fin · jaw · the pectorals */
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
/** the face's ink in value order: the mouth's line (plum, a dark core), the nostrils (near black deepest in), an unused
 * ivory, the palate / floor's pale pink, the tongue's pink, then the throat's ramp to a deep plum */
const mouthInk = (pale: Rgb, tongue: Rgb): Ink => [
  { below: 0.0028, color: [0x5a, 0x22, 0x44] },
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
/** the lower jaw's cut face keeps the mouth line's dark for this far in from its rim (so shut, the rim that peeks out
 * under the upper lip is the line, not a pink edge); pink after it */
const RIM_DARK = 0.012
const rimInk = (d: number) => (d < RIM_DARK ? -0.012 : -0.1 - RIM_SLOPE * (d - RIM_DARK))
const INK_FLOOR = -0.04
/**
 * The lower jaw: everything of the head under the mouth's surface (the slit: the line's head-local height, and behind
 * each corner a straight run down and back to the hinge, blended by nearness across x, z), in front of its back face,
 * cut off with a `fillet` and meshed on its own. The hinge is `behind` and `below` the corners (under the eye); the back
 * face a plane through its axis `back` rad down from straight ahead; the jaw bone's share grows over `bend` in front of it.
 */
const JAW = { behind: 0.05, below: 0.015, back: Math.PI / 2 + 0.08, floorY: 0.2, fillet: 0.005, bend: 0.06, rearSteps: 8 }
const jawShare = (front: number) => smooth(0, JAW.bend, front)
/** the throat stretches with the opening jaw (see the tortuga's THROAT) */
const THROAT = { len: 0.12, depth: 0.045 }
/** the teeth: triangular ivory blades (flattened cones across the jaw), meshed on their own; see the cocodrilo's TEETH */
const TEETH = { tip: 0.28, lower_: 0.8, lowerR: 1.0, root: 0.012, flare: 0.1, back: 0.62, gap: 0.005, rimGap: 0.002, splay: -0.013, splayLower: -0.006, rake: 0.016, flat: 0.45, segs: 6, rings: 2, tipRings: 1 }
const JAW_INSET = { clear: 0.0022, depth: 0.036, fade: 0.06 }
const LIP = { head: 0.008, jaw: 0.0055, rear: 0.011 }
const TOOTH_GUM = { color: [1, 0.8, 0.8] as V3, len: 0.3 }
/** the tongue: a flat pink lump on the floor (head-local x as a fraction from the corner to the front, radii) */
const TONGUE = { at: 0.4, r: [0.07, 0.012, 0.04] as V3, rise: 0.008 }
/** the mouth's side walls when open: membranes only round the corners (see the cocodrilo's MEMBRANE) */
const MEMBRANE = { inset: 0.036, reach: 0.1, notch: 0.68, fold: 0.016, off: 0.003, start: 0.4, cols: 16, rows: 6 }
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
/** the nostrils: commas under the snout's tip, a round head and a slimmer tail sweeping back and out (head-local) */
const NOSTRIL_HEAD: V3 = [0.0085, 0.0055, 0.0075]
const NOSTRIL_TAIL: V3 = [0.012, 0.0035, 0.0055]
const NOSTRIL_SHADE = { dark: 0.45, depth: 0.01 }

/** Eyes, nostrils, the mouth and the teeth, placed on the plain body field `f` (see the cocodrilo's face). */
function face(f: Field, s: Shape, h: Head, eyeScale: number) {
  const S = eyeScale
  const K = h.K
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const { p, n } = hitSurface(f, h.at([s.eye.at[0], s.eye.at[1], s.eye.at[2] * side]), norm([s.eye.dir[0], s.eye.dir[1], s.eye.dir[2] * side]))
    const nt = norm(add(n, [s.eye.turn, 0, 0]))
    return { p: add(p, n, -EYE_SINK * S), n: nt, up: [0, 1, 0], fwd: [1, 0, 0] }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * S), r: SOCKET_R * S }))

  // nostrils: under the snout's tip, the tails sweeping back and out
  const nostrils: Part[] = []
  const snoutIn = h.at(s.nostril.at)
  for (const side of [1, -1]) {
    const { p, n } = hitSurface(f, snoutIn, norm([s.nostril.dir[0], s.nostril.dir[1], s.nostril.dir[2] * side]))
    const along = norm(tangent([-0.7, 0, side], n))
    const across = cross(n, along)
    nostrils.push(ellipsoid('nostril', add(p, n, 0.003 * K), mul(NOSTRIL_HEAD, K), 0, [along, across, n]))
    nostrils.push(ellipsoid('nostril', add(add(p, along, 0.011 * K), n, 0.002 * K), mul(NOSTRIL_TAIL, K), 0, [along, across, n]))
  }

  // the mouth: rays from the head's middle line, straight down under the snout, turning round the sides to the corners
  const M = s.mouth
  const rough: { p: V3; r: number }[] = []
  for (let i = 0; i <= MOUTH_RAYS; i++) {
    const u = (2 * i) / MOUTH_RAYS - 1
    const side = u < 0 ? -1 : 1
    const k = Math.abs(u)
    const x = M.front - (M.front - M.corner) * k ** M.pow
    const phi = M.phi * k ** 1.2 + M.kink * smooth(0.8, 1, k)
    // (the forward lean eases off only toward the corners, so the U's middle stays level: no bump, no cupid's bow)
    const d: V3 = [M.fwd * (1 - k * k), -Math.cos(phi), Math.sin(phi) * side]
    const { p } = hitSurface(f, h.at([x, M.y0, 0]), d, 0.8)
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
    // (the lip's "up" along the surface: forward under the snout, up on the sides)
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
  const radiusAt = (t: number) => {
    const i = Math.min(radii.length - 2, Math.floor(t))
    return radii[i]! + (radii[i + 1]! - radii[i]!) * (t - i)
  }
  const mouthCarve = (p: V3) => {
    if (Math.hypot(...sub(p, mouthBox)) > mouthBoxR) return 0
    const [dg, tg] = nearestOn(surf, p)
    const rg = radiusAt(tg)
    const t = tg / MOUTH_STEPS
    const env = smooth(0, GROOVE.ends, t) * smooth(1, 1 - GROOVE.ends, t)
    let d = GROOVE.depth * rg * env * Math.exp(-((dg / (GROOVE.wide * rg)) ** 2))
    const [db, tb] = nearestOn(upper, p)
    const rb = radiusAt(tb)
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
      out.push(h.local(hitSurface(f, h.at([x, y, 0]), [0, 0, side], 0.5).p))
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
  const NEAR_R = 0.4
  const nearHead = (p: V3, r = NEAR_R) => Math.hypot(p[0] - headC[0], p[1] - headC[1], p[2] - headC[2]) < r * K
  const jawRegion = (p: V3) => {
    const [under, front] = jawDepths(p)
    return Math.max(-under, -front, JAW.floorY - p[1])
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
  const toothK = (frac: number) => 1 + (TEETH.back - 1) * (frac / T.upper[T.upper.length - 1]!)
  const upperWidth = (frac: number) => 2 * T.r * toothK(frac) * (1 + TEETH.flare) * TEETH.flat * K
  // (the shark's upper teeth don't hang outside the lower jaw: shut, each row hides inside the other jaw, so the lower
  // jaw is drawn in only by a hair, to part the two surfaces)
  void upperWidth
  const insetKnots = T.upper.map((fr) => [h.local(surf[sampleAt(fr, 1)]!)[0], JAW_INSET.clear * K] as const)
  const insetD = (x: number) => {
    const n = insetKnots.length
    if (x >= insetKnots[0]![0]) return insetKnots[0]![1]
    if (x <= insetKnots[n - 1]![0]) return insetKnots[n - 1]![1]
    for (let i = 0; i < n - 1; i++) {
      const [x0, d0] = insetKnots[i]!
      const [x1, d1] = insetKnots[i + 1]!
      if (x <= x0 && x >= x1) return d0 + ((d1 - d0) * (x - x0)) / (x1 - x0 || 1)
    }
    return insetKnots[n - 1]![1]
  }
  const jawPushed = (p: V3): V3 => {
    if (!nearHead(p)) return p
    const under = jawDepths(p)[0]
    const J = JAW_INSET
    if (under > J.depth + J.fade) return p
    const fr = frontOf(p)
    if (fr <= 0) return p
    const l = h.local(p)
    const [, ox, oz] = slitPlan(l)
    const amt = insetD(l[0]) * fr * (1 - smooth(J.depth, J.depth + J.fade, under))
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
        const k = toothK(fr)
        const i = sampleAt(fr, side)
        const q = surf[i]!
        const n = normals[i]!
        const out = norm([n[0], 0, n[2]])
        const along = norm(sub(surf[Math.min(surf.length - 1, i + 1)]!, surf[Math.max(0, i - 1)]!))
        const r = T.r * k * (lowerRow ? TEETH.lowerR : 1) * K
        const len = T.len * k * (lowerRow ? TEETH.lower_ : 1) * K
        const wide = r * (1 + TEETH.flare) * TEETH.flat
        const inward = insetD(h.local(q)[0]) + (LIP.jaw + (lowerRow ? TEETH.rimGap : TEETH.gap)) * K + wide
        const g0 = add(q, out, -inward)
        const gl = h.local(g0)
        const gum: V3 = [g0[0], h.at([0, slitY(gl[0], gl[2]), 0])[1], g0[2]]
        // (the front upper teeth raked back more: under the snout the chin slopes away, and shut they'd poke out of it)
        const splay = lowerRow ? TEETH.splayLower : TEETH.splay - TEETH.rake * (1 - smooth(0.2, 0.5, fr))
        const dir = norm(add([0, lowerRow ? len : -len, 0], out, splay * K))
        teeth.push({ root: add(gum, dir, -TEETH.root * k * K), gum, tip: add(gum, dir, len), r, along, upper: !lowerRow })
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
      for (const o of nostrils) if (near(o, p, 0.03)) d = -smin(-d, o.dist(x, y, z), 0.005)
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
    const o = nearest(nostrils, p, 0.03)
    let ink = o < 0.05 ? Math.max(INK_FLOOR, o + 0.006 - 1.5 * depth) : 1
    if (!nearHead(p)) return ink
    const l = h.local(p)
    const w = wholeF(...p)
    const fr = frontOf(p)
    const onMouth = Math.abs(slitY(l[0], l[2]) - l[1]) * K < 0.012
    const lip = (part === 'head' ? LIP.head * K : insetD(l[0]) + LIP.jaw * K) * fr + LIP.rear * K * (1 - fr)
    if (onMouth && inwardAt(l) > lip && Math.abs(jawRegion(p)) < 0.012) {
      const r = Math.hypot((l[0] - hingeL[0]) / THROAT_INK.x, l[2] / THROAT_INK.z)
      ink = INK.throat + (INK.palate - INK.throat) * smooth(THROAT_INK.from, 1, r)
      if (part === 'jaw') ink = Math.max(ink, rimInk(inwardAt(l) - lip))
    } else if (onMouth && inwardAt(l) > lip - 0.014 && Math.abs(jawRegion(p)) < 0.012) ink = part === 'jaw' ? rimInk(inwardAt(l) - lip) : INK.clear
    if (part === 'jaw' && w < -0.008 && tongue.dist(...p) < 0.004 && ink < 0) ink += (INK.tongue - ink) * smooth(0.0005, 0.0035, -jawDepths(p)[0])
    return ink
  }
  const shadeAt = (p: V3) => {
    if (nearest(nostrils, p, 0.03) > 0.01) return 1
    const k = Math.min(1, Math.max(0, -f(...p) / NOSTRIL_SHADE.depth))
    return 1 - NOSTRIL_SHADE.dark * k * k * (3 - 2 * k)
  }
  const nearFeature = (p: V3) => {
    if (nearest(nostrils, p, 0.03) < 0.02) return true
    if (Math.hypot(...sub(p, mouthBox)) > mouthBoxR) return false
    return surf.some((q) => Math.hypot(...sub(p, q)) < 0.035)
  }

  // the membranes at the mouth's corners, one per side (see the cocodrilo's)
  const cheek = { pts: [] as V3[], tris: [] as number[], colors: [] as number[], blend: [] as number[], groups: [] as number[] }
  const MB = MEMBRANE
  const sidePath = (side: number) => {
    const rearRun = side > 0 ? rearL : rearR
    const fwd = side > 0 ? lineLocal.slice().reverse() : lineLocal
    const onSide = fwd.filter((_, i) => i < fwd.length / 2)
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
  // the bite: on the closed mouth's seam, a little behind the U's front
  const biteX = frontL[0] - 0.03
  const bite = h.at([biteX, slitY(biteX, 0), 0])
  const tipX = s.body.pts[0]![0] + s.body.r[0]!
  const jawBox = {
    min: [hinge[0] - 0.14, JAW.floorY - 0.02, -0.34] as V3,
    max: [tipX + 0.03, h.at([0, 0.06, 0])[1], 0.34] as V3,
  }
  const nearMouth = (p: V3) => {
    if (!nearHead(p)) return false
    const [under, front] = jawDepths(p)
    return Math.abs(under) < 0.05 && front > -0.02
  }
  return { eyes, mouth: surf, bite, hinge, head, jaw, jawBox, cheek, nearFeature, nearMouth, inkAt, lineAt, shadeAt, throatWeight, jawWeight, teeth }
}

/** The teeth as one mesh: a flattened lathe round each tooth's axis (wide along the jaw, thin across it: a triangular
 * blade), a buried root flared into the gum, a cone to a point, a small round cap; a gum tint at the gum. */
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
  // (a lathe wound either way: flip if its faces point in)
  return { geo, upper }
}

// ── flaps ───────────────────────────────────────────────────────────────────
/** the share of sampled flaps kept, per bone (BONES order): the back's topline, the dorsal and the tail, sparse */
const FLAP_KEEP = [0, 0.04, 0, 0.07, 0.12, 0.14, 0, 0, 0]
const FLAP_OWN = 0.9
/** how far back a flap reaches over the tiles behind it */
const FLAP_REACH = 0.05

/** Silhouette flaps: only on the back's topline (behind the head), the first dorsal's trailing half and the tail. */
function bodyFlaps(s: Shape, body: THREE.BufferGeometry, tiles: Tiles, fs: OutlineFlapSettings, plain: Field, parts: Part[], weights: (p: V3) => Float64Array): Flap[][] {
  const dorsal = parts.find((q) => q.name === 'dorsal')!
  const tail = parts.find((q) => q.name === 'tail')!
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  const headX = s.spine.head
  const flaps = outlineFlaps(
    body,
    fs,
    (p) => {
      const r = regionAt(tiles, p)
      if (r === 'belly') return null
      const onDorsal = dorsal.dist(...p) < 0.006
      const onTail = tail.dist(...p) < 0.006
      if (onTail) {
        // the upper lobe's edges only: none on the lower lobe or round the fork
        tail.info(...p, info)
        if (info.t < 0.35) return null
      }
      if (onDorsal) {
        dorsal.info(...p, info)
        // the trailing half only
        if (info.a < 0.0) return null
      } else if (!onTail) {
        if (p[0] > headX) return null
        if (gradient(plain, ...p)[1] < 0.6) return null
      }
      const w = weights(p)
      const b = dominant(w)
      if (w[b]! < FLAP_OWN) return null
      // (none on the banded stretch: a flap lies back over a tile row or two, so one from a gap would notch the band
      // behind it)
      if (BANDS.some((bd) => p[0] - FLAP_REACH < bd.rows[0] * TILE_H && p[0] >= bd.rows[1] * TILE_H)) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? PALETTE[r] : null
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
export interface Tiburon {
  /** the whole body but the lower jaw, skinned to BONES; `ink`, `inkLine`, `shade`, `planeBias` for tileMaterial and
   * `gill` (1 on the flanks where the gill slits are drawn) */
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
  gills: GillSpec
}

function bounds(parts: Part[], pad: number): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, p.bc[i]! - p.br - pad)
      max[i] = Math.max(max[i]!, p.bc[i]! + p.br + pad)
    }
  min[1] = Math.max(min[1]!, 0.12)
  return { min, max }
}

/** the flanks keep their tiles on the side plane (z) from the belly's edge up to the back, so the countershade runs
 * along the side plane's rows, never across a seam */
const FLANK_BIAS = 0.3
/** within this of the countershade line (world y) the top and bottom planes lose this much, so the line runs along the
 * side / front planes' level rows and never crosses a plane seam */
const LINE_BIAS = { near: 0.06, amount: 0.7 }
const FEATURE_BIAS = 0.5
/** the snout's front keeps its tiles on the front plane (x), where the countershade crosses it */
const SNOUT_BIAS = 0.25

export function buildTiburon(eyeScale: number, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null = null): Tiburon {
  const s = SHAPE
  const h = headFrame(s)
  const parts = bodyParts(s)
  const plain = fieldOf(parts)
  const fc = face(plain, s, h, eyeScale)
  const b = bounds(parts, 0.03)
  const weights = skinner(s, parts, fc.throatWeight)
  const jawWeights = (p: V3) => {
    const w = weights(p)
    const hj = w[HEAD_BONE]! + w[JAW_BONE]!
    const j = fc.jawWeight(p)
    w[JAW_BONE] = hj * j
    w[HEAD_BONE] = hj * (1 - j)
    return w
  }
  const pecs = parts.filter((q) => q.name === 'pecL' || q.name === 'pecR')
  const G = s.gills
  const gillLast = G.x0 - 4 * G.step
  const dress = (geo: THREE.BufferGeometry, part: 'head' | 'jaw', wf: (p: V3) => Float64Array) => {
    const pos = geo.attributes.position as THREE.BufferAttribute
    const nrm = geo.attributes.normal as THREE.BufferAttribute
    const ink = new Float32Array(pos.count)
    const inkLine = new Float32Array(pos.count * 4)
    const shade = new Float32Array(pos.count)
    const bias = new Float32Array(pos.count * 3)
    const gill = new Float32Array(pos.count)
    const band = new Float32Array(pos.count)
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
      if (part === 'head' && p[0] > BELLY_END) bias[i * 3 + 1] = -LINE_BIAS.amount * (1 - smooth(LINE_BIAS.near * 0.5, LINE_BIAS.near, Math.abs(p[1] - shadeLine(s, p[0], p[2]))))
      if (fc.nearFeature(p)) {
        const n = gradient(plain, ...p).map(Math.abs)
        const m = Math.max(...n)
        bias[i * 3 + n.indexOf(m)]! += FEATURE_BIAS * smooth(0.6, 0.8, m)
      }
      // the gill slits' flank: on the side, off the pectorals
      if (part === 'head' && p[0] < G.x0 + 0.04 && p[0] > gillLast - 0.04 && Math.abs(p[1] - G.y) < G.half + 0.03 && Math.abs(nz) > 0.4 && pecs.every((q) => q.dist(...p) > 0.012)) gill[i] = 1
      // the bands' paper: on the torso and the head, not on the fins grown out of them (set everywhere, not only in the
      // bands: a triangle across a band's edge would blend it off along the edge)
      {
        let dBody = Infinity
        let dFin = Infinity
        for (const q of parts) {
          const d = q.dist(...p)
          if (BODY_PARTS.has(q.name)) dBody = Math.min(dBody, d)
          else dFin = Math.min(dFin, d)
        }
        band[i] = dFin - dBody > 0.004 ? 1 : 0
      }
      const line = inkLine.subarray(i * 4, i * 4 + 3)
      // pinned: the lips' rim and the ink edges round it, the mouth's line, the nostrils. Not the mouth's inside (ink
      // at or under MOUTH_FREE): its ink is a smooth ramp the simplifier weighs (MESH_SIMPLIFY), and pinned it kept
      // every mesher cell of the palate and the floor
      const inside = ink[i]! <= MOUTH_FREE
      lock[i] = (!inside && (ink[i]! < INK_KEEP || fc.nearMouth(p))) || ink[i] === INK.clear || Math.hypot(line[0]!, line[1]!, line[2]!) < INK_KEEP || shade[i]! < 0.999 ? 1 : 0
    }
    geo.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
    geo.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
    geo.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
    geo.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
    geo.setAttribute('gill', new THREE.BufferAttribute(gill, 1))
    geo.setAttribute('band', new THREE.BufferAttribute(band, 1))
    addSkin(geo, wf)
    return lock
  }
  const body = surfaceNets(fc.head(plain), b.min, b.max, MESH_H)
  const lock = dress(body, 'head', weights)
  const jaw0 = surfaceNets(fc.jaw(plain), fc.jawBox.min, fc.jawBox.max, MESH_H)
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
  const tiles = paint(s, parts, b.min, dims)
  const flaps = bodyFlaps(s, body, tiles, flapSettings, plain, parts, weights)
  const S = s.spine
  const at = (x: number): V3 => [x, axisY(s, x), 0]
  const pecO = (side: number): V3 => [s.fins.pec.o[0], s.fins.pec.o[1], s.fins.pec.o[2] * side]
  const pivots: V3[] = [at(S.root), at(S.chest), at(S.head), at(S.mid), at(S.stock), at(S.fin), fc.hinge, pecO(1), pecO(-1)]
  const jaw = simplify ? simplifyMesh(jaw0, simplify, jawLock) : jaw0
  return { body: simplify ? simplifyMesh(body, simplify, lock) : body, jaw, cheeks, teeth: tw.geo, tiles, eyes: fc.eyes, flaps, pivots, bite: fc.bite, gills: s.gills }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface TiburonPose {
  /** the whole body: bob (up, model units), pitch (+ = nose up), roll (+ = its back toward its right... about x) and yaw */
  bob: number
  pitch: number
  roll: number
  yaw: number
  /** the spine's side turns (rad, + = toward its left): chest, mid, tail stock, tail fin; and their pitch (+ = up) */
  spine: [number, number, number, number]
  spinePitch: [number, number, number, number]
  /** head turn (+ = toward its left), nod (+ = snout up), and a push forward (model units: the upper jaw thrusting) */
  headYaw: number
  nod: number
  push: number
  /** the pectorals: trim (+ = tips down) and sweep (+ = back) */
  pec: number
  pecSweep: number
  /** the jaw's opening (rad) */
  jaw: number
}

type Four = [number, number, number, number]
const four = (f: (i: number) => number) => [0, 1, 2, 3].map(f) as Four

/** A pleasant rest pose for screenshots: a slight curve toward the tail. */
export const FROZEN: TiburonPose = {
  bob: 0,
  pitch: 0,
  roll: 0,
  yaw: 0,
  spine: [0, 0.02, 0.05, 0.09],
  spinePitch: [0, 0, 0, 0],
  headYaw: 0,
  nod: 0,
  push: 0,
  pec: 0,
  pecSweep: 0,
  jaw: 0,
}

/** How much of each motion (1 = as designed) and the rate. The animation panel's sliders. */
export interface TiburonAmount {
  tail: number
  body: number
  head: number
  fins: number
  jaw: number
  bob: number
  rate: number
}
export const TIBURON_AMOUNT: TiburonAmount = { tail: 1, body: 1, head: 1, fins: 1, jaw: 1, bob: 1, rate: 1 }

/** one tail beat (s) */
const BEAT = 1.6
/** the travelling wave: its amplitude at each spine bone (widest at the tail) and its lag per bone (rad) */
const WAVE = { amp: [0.025, 0.07, 0.16, 0.3] as Four, lag: 0.8 }

/** Cruising in place: a travelling wave down the spine, widest at the tail, the front half nearly still and the head
 * held steady against it, the pectorals trimming, a slow bob. */
export function swimPose(t: number, headYaw = 0, a: TiburonAmount = TIBURON_AMOUNT): TiburonPose {
  const ph = (2 * Math.PI * t * a.rate) / BEAT
  const slow = (2 * Math.PI * t * a.rate) / 3.2
  const spine = four((i) => (i < 2 ? a.body : a.tail) * WAVE.amp[i]! * Math.sin(ph - WAVE.lag * i))
  return {
    ...FROZEN,
    bob: a.bob * 0.025 * Math.sin(slow),
    pitch: a.bob * 0.02 * Math.sin(slow + 1),
    yaw: -a.body * 0.015 * Math.sin(ph),
    spine,
    // turned back against the chest (and the whole body's counter-yaw), so it holds steady
    headYaw: headYaw - spine[0] + a.body * 0.015 * Math.sin(ph),
    nod: a.head * 0.015 * Math.sin(slow + 0.5),
    pec: a.fins * 0.06 * Math.sin(slow + 0.3),
    pecSweep: a.fins * 0.03 * Math.sin(ph),
  }
}

/** Hovering: a lazy tail sweep, the head looking about, a slow roll and bob. */
export function idlePose(t: number, headYaw = 0, a: TiburonAmount = TIBURON_AMOUNT): TiburonPose {
  const ph = (2 * Math.PI * t * a.rate) / 3.4
  return {
    ...FROZEN,
    bob: a.bob * 0.03 * Math.sin((2 * Math.PI * t) / 4.2),
    roll: a.body * 0.05 * Math.sin((2 * Math.PI * t) / 6.1),
    pitch: a.bob * 0.025 * Math.sin((2 * Math.PI * t) / 5.3),
    spine: four((i) => (i < 2 ? a.body : a.tail) * [0.01, 0.03, 0.08, 0.14][i]! * Math.sin(ph - 0.9 * i)),
    headYaw: headYaw + a.head * 0.22 * Math.sin((2 * Math.PI * t) / 7) * smooth(0.2, 0.8, Math.abs(Math.sin((2 * Math.PI * t) / 14))),
    nod: a.head * 0.06 * Math.sin((2 * Math.PI * t) / 5.5),
    pec: a.fins * 0.1 * Math.sin((2 * Math.PI * t) / 4.2 + 0.6),
    jaw: a.jaw * 0.04 * (0.5 + 0.5 * Math.sin((2 * Math.PI * t) / 3.1)),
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

/** one bite (s) */
const EAT = 5
/** how wide the jaw opens (rad) */
const JAW_OPEN = 0.52
/** how far the upper jaw pushes forward at the gape (model units) */
const PUSH = 0.019 * GROW
/** The eat clip's timing, for the stage: the fish swims in until the snap, is held and slides in over the chomps, and is
 * gone at the swallow; `open` is the widest moment (for screenshots). */
export const EAT_FISH = { period: EAT, snap: 1.4, gone: 3.05, open: 1.25 }
/** how far the fish slides into the mouth by the swallow (model units, back along the head) */
export const FISH_SLIDE = 0.06 * GROW

/**
 * Eating: cruising slowly, a paper fish swims in; the snout lifts and the jaw drops wide (–1.2 s) while the upper jaw
 * pushes forward, SNAPS shut on the fish (1.4 s), three chomps with the fish sliding in (–2.9 s), a swallow (fish gone),
 * back to cruising.
 */
export function eatPose(t: number, headYaw = 0, a: TiburonAmount = TIBURON_AMOUNT): TiburonPose {
  const u = (t * a.rate) % EAT
  const base = swimPose(t, headYaw, { ...a, tail: a.tail * 0.6, body: a.body * 0.5 })
  const open = keyed(
    [
      [0, 0],
      [0.55, 0],
      [1.15, 1],
      [1.3, 1],
      [1.42, 0.1],
      [1.65, 0.38],
      [1.85, 0.1],
      [2.1, 0.36],
      [2.3, 0.1],
      [2.55, 0.32],
      [2.75, 0.06],
      [3.05, 0.1],
      [3.3, 0],
    ],
    u,
  )
  const nod = keyed(
    [
      [0, 0],
      [0.55, 0],
      [1.15, 0.2],
      [1.3, 0.22],
      [1.45, 0.05],
      [1.8, 0.09],
      [2.25, 0.04],
      [2.6, 0.09],
      [2.95, 0.16],
      [3.3, 0.02],
      [3.9, 0],
    ],
    u,
  )
  const push = keyed(
    [
      [0.55, 0],
      [1.15, 1],
      [1.3, 1],
      [1.45, 0],
    ],
    u,
  )
  return {
    ...base,
    nod: base.nod + a.head * nod,
    push: a.jaw * PUSH * push,
    jaw: a.jaw * JAW_OPEN * open,
  }
}

/** one breach (s) */
const BREACH = 4.2
/**
 * Breaching: dips, surges up nose-first with the tail beating hard, arcs over at the top with a half twist, and falls
 * back to the cruising height.
 */
export function breachPose(t: number, headYaw = 0, a: TiburonAmount = TIBURON_AMOUNT): TiburonPose {
  const u = (t * a.rate) % BREACH
  const surge = smooth(0.4, 0.7, u) * (1 - smooth(1.7, 2.1, u))
  const base = swimPose(t, headYaw, { ...a, tail: a.tail * (1 + 0.5 * surge) })
  // the tail beating hard and fast through the surge, on top of the cruise
  const beat = (2 * Math.PI * t * a.rate) / 0.55
  const spine = four((i) => base.spine[i]! + a.tail * surge * [0, 0.03, 0.1, 0.2][i]! * Math.sin(beat - 0.9 * i))
  const lift = keyed(
    [
      [0, 0],
      [0.5, -0.08],
      [1.3, 0.5],
      [1.9, 0.7],
      [2.5, 0.42],
      [3.3, -0.03],
      [3.8, 0.01],
      [4.2, 0],
    ],
    u,
  )
  const pitch = keyed(
    [
      [0, 0],
      [0.5, -0.14],
      [0.95, 0.72],
      [1.45, 0.55],
      [1.95, 0],
      [2.5, -0.6],
      [3.2, -0.18],
      [3.7, 0.04],
      [4.2, 0],
    ],
    u,
  )
  const roll = keyed(
    [
      [0, 0],
      [1.4, 0],
      [2.05, 1.5],
      [2.7, 0.35],
      [3.3, 0],
    ],
    u,
  )
  const gape = keyed(
    [
      [0, 0],
      [1.2, 0],
      [1.6, 1],
      [2.2, 0],
    ],
    u,
  )
  return {
    ...base,
    spine,
    bob: base.bob * (1 - surge) + a.bob * lift,
    pitch: base.pitch + a.body * pitch,
    roll: a.body * roll,
    // the body arcs with the pitch: the tail trails the turn
    spinePitch: four((i) => -a.body * [0.02, 0.05, 0.09, 0.12][i]! * (pitch - 0.3 * lift)),
    jaw: a.jaw * 0.18 * gape,
    pec: base.pec - a.fins * 0.25 * surge,
  }
}

/** the jaw's rest turn (rad) past shut: the lower lip pressed up under the upper, so its cut rim doesn't show at rest */
const JAW_SHUT = 0.045

/** Sets the rig's bones (in BONES order) to a pose; `pivots` are the model's. */
export function applyPose(bones: THREE.Bone[], pose: TiburonPose, pivots: V3[]) {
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
  head.position.set(rh[0] + pose.push, rh[1], rh[2])
  head.rotation.set(0, pose.headYaw, pose.nod, 'YZX')
  PEC_BONES.forEach((b, i) => {
    const side = i === 0 ? 1 : -1
    bones[b]!.rotation.set(side * pose.pec, -side * pose.pecSweep, 0, 'XYZ')
  })
  const rj = rest(JAW_BONE)
  bones[JAW_BONE]!.position.set(...rj)
  bones[JAW_BONE]!.rotation.set(0, 0, JAW_SHUT * (1 - smooth(0, 0.08, pose.jaw)) - pose.jaw)
}
