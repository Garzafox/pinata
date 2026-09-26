// PROTOTYPE — el koi, the piñata nishikigoi, built procedurally once, swimming through the garden air above the grass
// like the tiburón, then posed by bones: standard carp proportions (depth ≈ ¼ of the length), a forked tail with
// rounded lobes, in showa colours — sumi black wrapping the red and white, a red crown, bright rings (turquoise +
// marigold) at the gills and (fuchsia + turquoise) at the tail stock, fuchsia-edged fins with black pectoral bases.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): the torso (a tube with a radius profile, deepest a third
//             back, the back gently arched), a blunt rounded head narrowing to a fleshy lip mass at the very front, and
//             the fins as extruded outlines (the tiburón's: a 2D outline in the fin's plane swept round by a sphere a few
//             mesher cells thick) blended into the body as ridges: ONE long low dorsal from the back's highest point
//             almost to the tail stock (its root follows the back), broad rounded pectoral paddles low behind the gill
//             cover, small rounded pelvics and anal fin, the forked tail. Eye sockets, round nostrils above-front of the
//             eyes and the mouth (a small terminal U under the nose with an upper and a lower lip roll) are carved in;
//             the barbels (a long pair at the mouth's corners, a short pair on the upper lip) are tapered tubes blended
//             into the upper lip after the jaw is cut, so they ride the head.
//             Koi space: +x forward (nose), +y up (the ground is y = 0; it hovers, its belly ≈ 0.37 up), +z its left.
//             Fox units, built at full size (≈ 2.2 nose to tail tip).
//   jaw     — the tiburón's / tortuga's recipe: the lower lip and chin cut off the head along the mouth's surface and
//             meshed as a solid of its own on the jaw bone, hinged just behind and below the corners; closed the seam is
//             the mouth's line, open the cut faces are the palate and the floor (pale pink, darkening to a plum
//             throat), membranes close the corners only. No teeth (koi have none in the jaws). The jaw hangs off a
//             `snout` bone that pushes the lips forward as they open: the koi's protrusible O.
//   regions — a 3D grid of paint regions: warm paper white, cream belly, vermilion `hi` saddles and crown, `sumi` ink
//             black wrapping them, pink lips and barbels (bare), fin edges in band colours; ../paper/tileMaterial.ts lays tiles over
//             it, one region per tile. The rings (BANDS) are laid by the stage on whole rows of tiles; the fin rays and
//             the gill cover's curve are per-fragment ink in the stage (the `ray` and `gill` attributes), not tiles.
//   skin    — body vertices weighted to 11 bones (root, chest, head, mid, stock, tail fin, jaw, two pectorals, snout,
//             tail tip); the spine's share is split along x, so a wave can run down it to the tail.
//   flaps   — tile-sized paper sheets at the silhouette only: the back's topline, the dorsal's trailing half and the
//             tail's trailing edges, sparse; never on the face, belly or pectorals.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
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
 * A fin (the tiburón's): a 2D outline in its own plane, through `o`, spanned by `span` (root → tip) and `chord`
 * (leading → trailing edge, made square to `span`), in (a along span, b along chord); rounded off twice by corner
 * cutting, then swept round by a sphere of radius `t` (the half thickness: `t[0]` at the root, `t[1]` at the tip), so
 * every edge is fully round. Its root runs inside the body, so it grows out of it as a blended ridge. `rays`: the fin
 * rays' fan (inked per fragment in the stage) — lines through `focus` (a, b), one every `step` rad.
 */
interface FinSpec {
  o: V3
  span: V3
  chord: V3
  outline: [number, number][]
  t: [number, number]
  k: number
  rays: { focus: [number, number]; step: number }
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

/** A fin part, with its plane frame: `local` gives (a, b, across). Its info: t = a over the outline's reach along span
 * (− below the root: the tail's lower lobe), a = b (along the chord), r = how far inside the outline (0 at the edge). */
interface FinPart extends Part {
  local: (x: number, y: number, z: number) => V3
  spec: FinSpec
}

function finPart(name: string, f: FinSpec, mirrorZ = false): FinPart {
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
    local,
    spec: f,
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
 * A band across the body, on whole rows of tiles (see withBands in KoiStage.tsx): from row `rows[0]` back to row
 * `rows[1]` (x = row × TILE_H, negative behind the middle), a whole ring.
 */
export interface Band {
  rows: [number, number]
  color: Region
}

/** The gill cover's edge (world x, y): an arc round (cx, cy) of radius `r`, from `from` to `to` rad (0 = straight back
 * from the centre, + = up), `width` wide. Drawn per fragment in the stage; the eat and idle clips pulse its radius. */
export interface GillSpec {
  cx: number
  cy: number
  r: number
  from: number
  to: number
  width: number
}

/**
 * A colour patch on the body (the koi's pattern): round the torso's axis at `a0` rad from the top (0 = the dorsal
 * line, π = the belly), `ha` rad each way at its middle, from x − hx to x + hx; its sides curve in as (1 − u²)^pow
 * (small pow: a square saddle; 0.5: an oval), its edge waving by `wave` rad. `skew` shifts it forward on its left
 * side and back on its right (koi patterns are never symmetric); `side` keeps it to one flank (1 left, −1 right).
 */
interface Patch {
  x: number
  hx: number
  a0: number
  ha: number
  pow: number
  color: Region
  wave?: number
  skew?: number
  side?: number
}

/** How the fins are painted: the fin's colour, its root's (to `rootT` of its reach, the showa's black pectoral bases),
 * and its free edges' bands, outermost first, each `edge` deep. */
interface FinPaint {
  body: Region
  root?: Region
  rootT?: number
  edges: Region[]
  edge: number
}

interface Barbel {
  /** offsets from its root point (world units; z per side, + outward) */
  pts: V3[]
  r: number[]
}

interface Shape {
  /** the torso: its axis points and radii (up/down), and its width over its depth */
  body: { pts: V3[]; r: number[]; wide: number }
  /** the head's bulge: an ellipsoid blended onto the torso's front */
  head: { c: V3; r: V3; k: number; tilt: number }
  /** the head and torso narrowed side to side toward the nose (world x from/to, by up to `amount`): a carp's head
   * seen from above is a rounded wedge, so the lips at its tip stay small */
  taper: { from: number; to: number; amount: number }
  /** the fleshy lip mass at the very front */
  lips: { c: V3; r: V3; k: number }
  /** the face's frame: its centre and scale (head-local numbers are drawn at this scale about it) */
  headC: V3
  headK: number
  /**
   * The mouth (head-local): one family of rays from (x, y0) on the head's middle line, the middle one leaning `fwd`
   * forward (onto the lip mass's front, a little under the nose), turning round to the sides `phi` rad at the corners.
   */
  mouth: { x: number; y0: number; phi: number; fwd: number }
  /** the lip rolls: how far above / below the line (along the surface), their height and half width */
  lipRoll: { up: number; down: number; h: number; w: number }
  /** the eyes: rays from `at` (head-local, z per side) along `dir`; each turned `turn` forward from the surface's normal,
   * so both show head-on */
  eye: { at: V3; dir: V3; turn: number }
  /** the nostrils: from `at` (head-local) along `dir` (z per side), round pits of radius `r` */
  nostril: { at: V3; dir: V3; r: number }
  /** the barbels: the long pair from the mouth's corners, the short pair from the upper lip `shortAt` of the way
   * from the front to the corner */
  barbels: { long: Barbel; short: Barbel; shortAt: number }
  fins: { dorsal: FinSpec; anal: FinSpec; pec: FinSpec; pelvic: FinSpec; tail: FinSpec }
  /** the bones' pivots (x on the axis): chest, head, mid, tail stock, tail fin, tail tip; and the root */
  spine: { root: number; chest: number; head: number; mid: number; stock: number; fin: number; tip: number }
  gill: GillSpec
  /** the pattern, painted in order (later patches over earlier) */
  pattern: Patch[]
  bands: Band[]
  fin: FinPaint
  /** the belly (cream) from this angle round from the top */
  belly: number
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

/**
 * The dorsal's outline in its plane (span straight up, chord straight back, from `o`): its root runs along the back's
 * top line, `bury` inside it, from b = 0 to `root`; its top edge at the back's height plus `h(b)` (a table), out to
 * the table's last b (past `root`: a trailing flag). So however the back arches, the fin grows out of it evenly.
 */
function dorsalOutline(bodyPts: V3[], bodyR: number[], o: V3, h: [number, number][], root: number, bury: number): [number, number][] {
  const back = (x: number) =>
    lerpTable(
      bodyPts.map((p) => [p[0], p[1]] as [number, number]),
      x,
    ) +
    lerpTable(
      bodyPts.map((p, i) => [p[0], bodyR[i]!] as [number, number]),
      x,
    )
  const top: [number, number][] = []
  const last = h[h.length - 1]![0]
  const N = 24
  for (let i = 0; i <= N; i++) {
    const b = (i / N) * last
    const bb = Math.min(b, root)
    top.push([back(o[0] - bb) - o[1] + lerpTable(h, b), b])
  }
  const bottom: [number, number][] = []
  for (let i = 8; i >= 0; i--) {
    const b = (i / 8) * root
    bottom.push([back(o[0] - b) - o[1] - bury, b])
  }
  return [...top, ...bottom]
}

/** a pectoral: a broad rounded paddle */
const PEC_A: [number, number][] = [
  [-0.05, -0.035],
  [0.05, -0.05],
  [0.14, -0.058],
  [0.21, -0.042],
  [0.25, 0.0],
  [0.255, 0.06],
  [0.215, 0.11],
  [0.13, 0.13],
  [0.05, 0.12],
  [-0.05, 0.09],
]
/** a small rounded fin (pelvic, anal) */
const SMALL: [number, number][] = [
  [-0.045, -0.03],
  [0.04, -0.04],
  [0.1, -0.025],
  [0.125, 0.02],
  [0.11, 0.065],
  [0.06, 0.085],
  [-0.045, 0.075],
]
/** the tail (a = up from the stock's axis, b = back from it): forked, the lobes rounded */
const TAIL_A: [number, number][] = [
  [0.07, -0.06],
  [0.12, 0.05],
  [0.19, 0.19],
  [0.235, 0.32],
  [0.22, 0.4],
  [0.16, 0.405],
  [0.09, 0.335],
  [0.03, 0.26],
  [-0.03, 0.26],
  [-0.09, 0.335],
  [-0.16, 0.405],
  [-0.22, 0.4],
  [-0.235, 0.32],
  [-0.19, 0.19],
  [-0.12, 0.05],
  [-0.07, -0.06],
]
/** the long barbels (from the corners: out, down and back, drooping) and the short ones (forward, out and down) */
const LONG_BARBEL: Barbel = {
  pts: [
    [-0.004, 0.006, -0.012],
    [-0.01, -0.003, 0.026],
    [-0.034, -0.018, 0.042],
    [-0.064, -0.034, 0.046],
  ],
  r: [0.0168, 0.0125, 0.0092, 0.007],
}
const SHORT_BARBEL: Barbel = {
  pts: [
    [0.0, 0.012, -0.006],
    [0.01, 0.006, 0.016],
    [0.012, -0.004, 0.026],
  ],
  r: [0.0165, 0.011, 0.0075],
}

/** the shared rays: dorsal near-parallel, raked back; the pectoral and small fins fanning from the root; the tail's
 * fanning back from the stock */
const RAYS = {
  dorsal: { focus: [-1.2, -0.55] as [number, number], step: 0.022 },
  pec: { focus: [-0.07, 0.03] as [number, number], step: 0.15 },
  small: { focus: [-0.06, 0.0] as [number, number], step: 0.24 },
  tail: { focus: [0, -0.1] as [number, number], step: 0.08 },
}

/** the koi: standard carp proportions, in showa colours */
function shape(): Shape {
  const pts: V3[] = [
    [0.93, 0.575, 0],
    [0.8, 0.59, 0],
    [0.6, 0.618, 0],
    [0.33, 0.628, 0],
    [0.0, 0.622, 0],
    [-0.35, 0.612, 0],
    [-0.65, 0.603, 0],
    [-0.84, 0.6, 0],
    [-0.9, 0.6, 0],
  ]
  const r = [0.065, 0.165, 0.24, 0.278, 0.262, 0.182, 0.108, 0.08, 0.072]
  const dorsalO: V3 = [0.33, 0, 0]
  return {
    body: { pts, r, wide: 0.8 },
    head: { c: [0.68, 0.605, 0], r: [0.27, 0.205, 0.19], k: 0.08, tilt: 0.05 },
    taper: { from: 0.64, to: 0.97, amount: 0.4 },
    lips: { c: [0.895, 0.548, 0], r: [0.066, 0.058, 0.07], k: 0.045 },
    headC: [0.82, 0.56, 0],
    headK: 1,
    mouth: { x: 0.08, y0: -0.012, phi: 1.35, fwd: 3 },
    lipRoll: { up: 0.011, down: 0.012, h: 0.0065, w: 0.0105 },
    eye: { at: [-0.06, 0.035, 0], dir: [0.3, 0.1, 1], turn: 0.35 },
    nostril: { at: [0.0, 0.085, 0], dir: [0.55, 0.3, 1], r: 0.0115 },
    barbels: { long: LONG_BARBEL, short: SHORT_BARBEL, shortAt: 0.84 },
    fins: {
      dorsal: {
        o: dorsalO,
        span: [0, 1, 0],
        chord: [-1, 0, 0],
        outline: dorsalOutline(
          pts,
          r,
          dorsalO,
          [
            [0, 0.0],
            [0.05, 0.13],
            [0.11, 0.165],
            [0.25, 0.15],
            [0.5, 0.125],
            [0.72, 0.1],
            [0.84, 0.07],
            [0.9, 0.0],
          ],
          0.9,
          0.05,
        ),
        t: [0.022, 0.017],
        k: 0.035,
        rays: RAYS.dorsal,
      },
      anal: { o: [-0.45, 0.47, 0], span: [-0.4, -1, 0], chord: [-1, 0, 0], outline: scaled(SMALL, 0.9, 0.9), t: [0.019, 0.0165], k: 0.025, rays: RAYS.small },
      pec: { o: [0.5, 0.45, 0.11], span: [-0.5, -0.28, 0.85], chord: [-1, 0.15, 0], outline: scaled(PEC_A, 1.2, 1.15), t: [0.02, 0.0165], k: 0.035, rays: RAYS.pec },
      pelvic: { o: [0.02, 0.4, 0.06], span: [-0.5, -0.6, 0.6], chord: [-1, 0, 0], outline: SMALL, t: [0.019, 0.0165], k: 0.025, rays: RAYS.small },
      tail: { o: [-0.86, 0.6, 0], span: [0, 1, 0], chord: [-1, 0, 0], outline: TAIL_A, t: [0.021, 0.0165], k: 0.04, rays: RAYS.tail },
    },
    spine: { root: 0.1, chest: 0.3, head: 0.55, mid: -0.05, stock: -0.5, fin: -0.84, tip: -1.02 },
    gill: { cx: 0.76, cy: 0.58, r: 0.205, from: -1.15, to: 1.2, width: 0.0042 },
    // (the showa scheme first drawn on a shorter body, refitted to this one: every x stretched about the head's centre
    // so the head and the tail stock land where they did, ×1.2 along the body; the angles round it unchanged)
    pattern: [
      // the sumi first (wrapping far down the flanks), the red over it (so the black wraps the red), white between
      { x: 0.273, hx: 0.36, a0: 0, ha: 2.0, pow: 0.3, color: 'sumi', wave: 0.16, skew: 0.06 },
      { x: -0.385, hx: 0.19, a0: 0, ha: 1.85, pow: 0.3, color: 'sumi', wave: 0.14, skew: -0.06 },
      { x: 0.249, hx: 0.227, a0: 0, ha: 1.1, pow: 0.35, color: 'hi', wave: 0.12, skew: -0.036 },
      { x: -0.349, hx: 0.12, a0: 0, ha: 0.95, pow: 0.4, color: 'hi', skew: 0.036 },
      // the head: a red crown, meeting the saddle under the gill ring
      { x: 0.68, hx: 0.135, a0: 0, ha: 1.0, pow: 0.45, color: 'hi' },
    ],
    // bright rings: a collar just behind the gill cover's edge, and the tail stock
    bands: [
      { rows: [22, 20], color: 'turquoise' },
      { rows: [20, 18], color: 'marigold' },
      { rows: [-24, -26], color: 'fuchsia' },
      { rows: [-26, -28], color: 'turquoise' },
    ],
    // (fuchsia edges and black pectoral bases; the edge's depth is in built units, not grown)
    fin: { body: 'white', root: 'sumi', rootT: 0.32, edges: ['fuchsia'], edge: 0.045 },
    belly: 2.1,
  }
}

/** how much bigger than drawn it is built (drawn at the brief's 2.2 nose to tail, it read smaller than the fox beside
 * it, as the tiburón did twice: grown, it is ≈ 3 long and 0.75 deep), and the point it grows about (under the belly:
 * it still hovers there) */
const GROW = 1.35
const GROW_AT: V3 = [0, 0.35, 0]

/** A shape grown by k about `at`: positions move, sizes scale; the fins keep their thickness (in mesher cells) and
 * their rays' spacing, the rings their width in tile rows, the head-local numbers (mouth, eyes, nostrils) follow
 * headK. */
function grow(s: Shape, k: number, at: V3): Shape {
  const P = (p: V3): V3 => add(at, sub(p, at), k)
  const X = (x: number) => at[0] + (x - at[0]) * k
  const Y = (y: number) => at[1] + (y - at[1]) * k
  const fin = (f: FinSpec): FinSpec => ({
    ...f,
    o: P(f.o),
    outline: scaled(f.outline, k, k),
    k: f.k * k,
    rays: { focus: [f.rays.focus[0] * k, f.rays.focus[1] * k], step: f.rays.step / k },
  })
  const F = s.fins
  const barbel = (b: Barbel): Barbel => ({ pts: b.pts.map((q) => mul(q, k)), r: b.r.map((r) => r * k) })
  return {
    ...s,
    body: { ...s.body, pts: s.body.pts.map(P), r: s.body.r.map((r) => r * k) },
    head: { ...s.head, c: P(s.head.c), r: mul(s.head.r, k), k: s.head.k * k },
    taper: { ...s.taper, from: X(s.taper.from), to: X(s.taper.to) },
    lips: { c: P(s.lips.c), r: mul(s.lips.r, k), k: s.lips.k * k },
    headC: P(s.headC),
    headK: s.headK * k,
    barbels: { ...s.barbels, long: barbel(s.barbels.long), short: barbel(s.barbels.short) },
    fins: { dorsal: fin(F.dorsal), anal: fin(F.anal), pec: fin(F.pec), pelvic: fin(F.pelvic), tail: fin(F.tail) },
    spine: Object.fromEntries(Object.entries(s.spine).map(([n, x]) => [n, X(x)])) as Shape['spine'],
    gill: { ...s.gill, cx: X(s.gill.cx), cy: Y(s.gill.cy), r: s.gill.r * k, width: s.gill.width * k },
    pattern: s.pattern.map((q) => ({ ...q, x: X(q.x), hx: q.hx * k })),
    // (each ring moved with the body, kept its rows)
    bands: s.bands.map((b) => {
      const front = Math.round(X(b.rows[0] * TILE_H) / TILE_H)
      return { ...b, rows: [front, front - (b.rows[0] - b.rows[1])] }
    }),
  }
}

const SHAPE = (): Shape => grow(shape(), GROW, GROW_AT)

/** The head's frame: head-local (x forward, y up, z left) ↔ koi space. */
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

/** A part narrowed side to side (z) toward the nose (see Shape.taper); z mapped back into the part's own frame (a
 * rough distance where it narrows, but exact in sign, which is all the mesher needs). */
function tapered(part: Part, s: Shape): Part {
  const T = s.taper
  const f = (x: number) => 1 - T.amount * smooth(T.from, T.to, x)
  return {
    ...part,
    dist: (x, y, z) => part.dist(x, y, z / f(x)),
    info: (x, y, z, out) => part.info(x, y, z / f(x), out),
  }
}

const BODY_PARTS = new Set(['torso', 'head', 'lips'])

function bodyParts(s: Shape): Part[] {
  const parts: Part[] = []
  const B = s.body
  const mid = B.pts[3]!
  parts.push(tapered(squashed(tube('torso', B.pts, B.r, 0, [0, 1, 0]), mid, [0, 0, 1], B.wide), s))
  const tl = s.head.tilt
  parts.push(
    tapered(
      ellipsoid('head', s.head.c, s.head.r, s.head.k, [
        [Math.cos(tl), Math.sin(tl), 0],
        [-Math.sin(tl), Math.cos(tl), 0],
        [0, 0, 1],
      ]),
      s,
    ),
  )
  parts.push(ellipsoid('lips', s.lips.c, s.lips.r, s.lips.k))
  const F = s.fins
  parts.push(finPart('dorsal', F.dorsal))
  parts.push(finPart('anal', F.anal))
  parts.push(finPart('pecL', F.pec))
  parts.push(finPart('pecR', F.pec, true))
  parts.push(finPart('pelvicL', F.pelvic))
  parts.push(finPart('pelvicR', F.pelvic, true))
  parts.push(finPart('tail', F.tail))
  return parts
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['white', 'belly', 'hi', 'sumi', 'marigold', 'turquoise', 'fuchsia', 'lip', 'flesh'] as const
export type Region = (typeof REGIONS)[number]
export const PALETTE: Record<Region, Rgb> = {
  // a warm paper white
  white: [0xfb, 0xf5, 0xe9],
  // cream underneath, a touch warmer
  belly: [0xf8, 0xe6, 0xc2],
  // vermilion: the koi's hi
  hi: [0xe8, 0x3a, 0x1c],
  // ink black: the sumi
  sumi: [0x24, 0x20, 0x2a],
  // cempasúchil
  marigold: [0xfb, 0x9a, 0x1a],
  turquoise: [0x1c, 0xbd, 0xbd],
  fuchsia: [0xee, 0x2a, 0x8a],
  // the lips, soft pink paper
  lip: [0xf4, 0xa8, 0xa6],
  // the barbels, a paler pink without paper
  flesh: [0xf6, 0xcc, 0xc0],
}
/** regions without paper: the barbels (thin, smooth, fleshy) */
export const BARE_REGIONS: Region[] = ['flesh']
export const KOI_PAPER = (tileScale = 1): Paper => ({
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

/** the band at x (world), if any */
const bandAt = (bands: Band[], x: number) => bands.find((b) => x < b.rows[0] * TILE_H && x >= b.rows[1] * TILE_H)

/** how far round the body from its top line (0) to the belly (π) a point is, and which side (1 left, −1 right) */
const around = (s: Shape, p: V3): [number, number] => {
  const dy = p[1] - axisY(s, p[0])
  const dz = p[2] / s.body.wide
  return [Math.atan2(Math.abs(dz), dy), p[2] >= 0 ? 1 : -1]
}

/** the patch colour at p, if any (later patches over earlier) */
function patchAt(s: Shape, p: V3): Region | null {
  const [a, side] = around(s, p)
  let out: Region | null = null
  for (const P of s.pattern) {
    if (P.side && P.side !== side) continue
    const xc = P.x + (P.skew ?? 0) * side
    const u = (p[0] - xc) / P.hx
    if (Math.abs(u) >= 1) continue
    const lim = P.ha * (1 - u * u) ** P.pow + (P.wave ?? 0) * Math.sin(p[0] * 11 + side * 1.3 + P.x * 5)
    if (Math.abs(a - P.a0) < lim) out = P.color
  }
  return out
}

/** a barbel is painted where it's this much nearer than the skin round it */
const BARBEL_PAINT = 0.012
/** the lips' pink reaches this far from the mouth's line */
const LIP_PAINT = 0.024

/** a fin's colour: its free edges in bands (not where it grows out of the body: `bodyD` near 0), its root, its body */
const finRegion = (s: Shape, info: PartInfo, bodyD: number): Region => {
  const F = s.fin
  if (bodyD > 0.03) {
    const band = Math.floor(info.r / F.edge)
    if (band < F.edges.length) return F.edges[Math.max(0, band)]!
  }
  if (F.root && info.t < (F.rootT ?? 0)) return F.root
  return F.body
}

function regionOf(s: Shape, part: Part, info: PartInfo, p: V3, bodyD: () => number, lipD: (p: V3) => number): Region {
  const name = part.name
  if (name === 'barbel') return 'flesh'
  const body = BODY_PARTS.has(name)
  if (body && lipD(p) < LIP_PAINT) return 'lip'
  if (!body) {
    // (the pectorals' roots blend into the flank: painted as the flank below a fifth of their reach)
    if (!((name === 'pecL' || name === 'pecR') && info.t < 0.16)) return finRegion(s, info, bodyD())
  }
  // (the rings are painted here too for the strip paper, inset by a voxel: the tile paper re-lays them on rows (see
  // Band), and the tiles each side of a band read this grid at their centres, which a voxel straddling the edge would
  // colour)
  const x = p[0]
  const band = bandAt(s.bands, x - VOX) === bandAt(s.bands, x + VOX) ? bandAt(s.bands, x) : undefined
  if (band) return band.color
  const patch = patchAt(s, p)
  if (patch) return patch
  return around(s, p)[0] > s.belly && p[0] < s.lips.c[0] - s.lips.r[0] ? 'belly' : 'white'
}

function paint(s: Shape, parts: Part[], min: V3, dims: V3, lipD: (p: V3) => number): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  const bodyList = parts.filter((q) => BODY_PARTS.has(q.name))
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        let best = VOX * 3
        let part: Part | null = null
        let barbel = Infinity
        for (const q of parts) {
          if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > Math.min(best, barbel)) continue
          const d = q.dist(...p)
          if (q.name === 'barbel') barbel = Math.min(barbel, d)
          else if (d < best) {
            best = d
            part = q
          }
        }
        // (a barbel's colour only where it's clearly nearer than the lip it grows out of, or the pale pink spreads
        // over the lip round its root)
        if (barbel < best - BARBEL_PAINT) part = parts.find((q) => q.name === 'barbel') ?? part
        if (!part) continue
        part.info(...p, info)
        const bodyD = () => Math.min(...bodyList.map((q) => q.dist(...p)))
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(s, part, info, p, bodyD, lipD))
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
/** root (the body's middle) · chest · head · mid · tail stock · tail fin · jaw · the pectorals · snout · tail tip */
export const BONES = ['root', 'chest', 'head', 'mid', 'stock', 'fin', 'jaw', 'pecL', 'pecR', 'snout', 'tip'] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 1, 3, 4, 9, 1, 1, 2, 5]
export const HEAD_BONE = 2
export const JAW_BONE = 6
export const SNOUT_BONE = 9
const PEC_BONES = [7, 8]
const SPINE_BONES = [1, 2, 3, 4, 5, 9, 10]

/** skinning groups: 0 the spine (everything but the pectorals, split along x), 1 the left pectoral, 2 the right */
const groupOf = (name: string) => (name === 'pecL' ? 1 : name === 'pecR' ? 2 : 0)
const GROUPS = 3
const SKIN_TAU = 0.03

/**
 * Bone weights for a rest-pose point; `throatShare` is how much of the head's weight the jaw takes there, and
 * `snoutShare` how much of what the head keeps goes to the snout (the lips, pushed forward as they open).
 */
function skinner(s: Shape, parts: Part[], throatShare: (p: V3) => number, snoutShare: (p: V3) => number) {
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
    [10, S.tip],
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
      const sn = snoutShare(p)
      w[SNOUT_BONE] = w[HEAD_BONE]! * sn
      w[HEAD_BONE] = w[HEAD_BONE]! * (1 - sn)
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
const MOUTH_R: V3 = [0.0055, 0.006, 0.0045]
/** the mouth's ink line: the amount added to the distance from it (see tileMaterial's `line`) */
const MOUTH_LINE = { side: -0.0016, front: -0.002 }
const LINE_UNDER = 500
/** the groove: a soft bell-shaped profile across the line (see the cocodrilo's GROOVE) */
const GROOVE = { wide: 2.4, depth: 0.3, ends: 0.06, ink: -1.0 }
/** the ink values of the mouth's parts (see mouthInk) */
const INK = { palate: -0.2, throat: -1.0, clear: 40 }
const THROAT_RAMP: Rgb[] = Array.from({ length: 40 }, (_, i) => {
  const k = i / 39
  const [a, b] = [
    [0xe0, 0x8c, 0x9a],
    [0x30, 0x0a, 0x1a],
  ] as const
  return [0, 1, 2].map((j) => Math.round(a[j]! + (b[j]! - a[j]!) * k ** 0.8)) as Rgb
})
/** the mouth's inside darkens toward the throat by its distance from the hinge's middle (head-local ellipse radii) */
const THROAT_INK = { x: 0.1, z: 0.07, from: 0.25 }
/** the face's ink in value order: the mouth's line (plum, a dark core), the nostrils (near black deepest in), an unused
 * ivory, the palate / floor's pale pink, then the throat's ramp to a deep plum */
const mouthInk = (pale: Rgb): Ink => [
  { below: 0.0028, color: [0x6a, 0x26, 0x40] },
  { below: -0.0045, color: [0x2a, 0x10, 0x1e] },
  { below: -0.022, color: [0x0c, 0x04, 0x07] },
  { below: -0.05, color: [0xfc, 0xf6, 0xe6] },
  { below: -0.1, color: pale },
  { below: -0.3, color: pale },
  ...THROAT_RAMP.map((color, i) => ({ below: -0.34 - (0.64 * i) / (THROAT_RAMP.length - 1), color })),
]
/** the head's ink: its cut face is the palate, facing down away from the lights: lifted past white so it reads pink */
export const HEAD_INK = mouthInk([372, 272, 280])
/** the lower jaw's: the floor's pale pink */
export const JAW_INK = mouthInk([0xfa, 0xd2, 0xd2]).slice(4)
const RIM_SLOPE = 10
/** the lower jaw's cut face keeps the mouth line's dark for this far in from its rim (so shut, the rim that peeks out
 * under the upper lip is the line, not a pink edge); pink after it */
const RIM_DARK = 0.008
const rimInk = (d: number) => (d < RIM_DARK ? -0.012 : -0.1 - RIM_SLOPE * (d - RIM_DARK))
const INK_FLOOR = -0.04
/**
 * The lower jaw: everything of the head under the mouth's surface (the slit: the line's head-local height, and behind
 * each corner a straight run down and back to the hinge, blended by nearness across x, z), in front of its back face,
 * cut off with a `fillet` and meshed on its own. The hinge is `behind` and `below` the corners; the back face a plane
 * through its axis `back` rad down from straight ahead; the jaw bone's share grows over `bend` in front of it.
 */
const JAW = { behind: 0.085, below: 0.02, back: Math.PI / 2 + 0.08, floorY: 0.3, fillet: 0.004, bend: 0.04, rearSteps: 8 }
const jawShare = (front: number) => smooth(0, JAW.bend, front)
/** the throat stretches with the opening jaw (see the tortuga's THROAT) */
const THROAT = { len: 0.08, depth: 0.035 }
/** the lower jaw drawn in by a hair, to part it from the upper lip's surface */
const JAW_INSET = { clear: 0.002, depth: 0.03, fade: 0.05 }
const LIP = { head: 0.006, jaw: 0.005, rear: 0.009 }
/** the mouth's side walls when open: membranes only round the corners (see the cocodrilo's MEMBRANE) */
const MEMBRANE = { inset: 0.018, reach: 0.045, notch: 0.68, fold: 0.008, off: 0.002, start: 0.4, cols: 12, rows: 5 }
const MEMBRANE_SHADE: { edge: Rgb; front: Rgb; fold: Rgb; hinge: Rgb; top: number } = {
  edge: [0xa0, 0x48, 0x62],
  front: [0xe0, 0x94, 0xa2],
  fold: [0x4a, 0x12, 0x28],
  hinge: [0x2a, 0x08, 0x14],
  top: 0.3,
}
const linear = (c: number) => {
  const v = c / 255
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}
const NOSTRIL_SHADE = { dark: 0.45, depth: 0.01 }
/** the snout's share of the head (the lips pushed forward): from this far behind the corners to the corners */
const SNOUT = { from: 0.1, to: 0.0 }
/** the barbels blend into the upper lip */
const BARBEL_K = 0.012

/** Eyes, nostrils, the mouth, the lips and the barbels, placed on the plain body field `f` (see the tiburón's face). */
function face(f: Field, s: Shape, h: Head, eyeScale: number) {
  const S = eyeScale
  const K = h.K
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const { p, n } = hitSurface(f, h.at([s.eye.at[0], s.eye.at[1], s.eye.at[2] * side]), norm([s.eye.dir[0], s.eye.dir[1], s.eye.dir[2] * side]))
    const nt = norm(add(n, [s.eye.turn, 0, 0]))
    return { p: add(p, n, -EYE_SINK * S), n: nt, up: [0, 1, 0], fwd: [1, 0, 0] }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * S), r: SOCKET_R * S }))

  // nostrils: round pits above and in front of the eyes
  const nostrils: Part[] = []
  for (const side of [1, -1]) {
    const N = s.nostril
    const { p, n } = hitSurface(f, h.at([N.at[0], N.at[1], 0]), norm([N.dir[0], N.dir[1], N.dir[2] * side]))
    const along = norm(tangent([1, 0, 0], n))
    const across = cross(n, along)
    nostrils.push(ellipsoid('nostril', add(p, n, 0.002 * K), mul([N.r, N.r * 0.85, N.r], K), 0, [along, across, n]))
  }

  // the mouth: rays from one point on the head's middle line, forward-down onto the lips' front, turning round the sides
  const M = s.mouth
  const rough: { p: V3; r: number }[] = []
  for (let i = 0; i <= MOUTH_RAYS; i++) {
    const u = (2 * i) / MOUTH_RAYS - 1
    const side = u < 0 ? -1 : 1
    const k = Math.abs(u)
    const phi = M.phi * k ** 1.2
    const d: V3 = [M.fwd * (1 - k * k), -Math.cos(phi), Math.sin(phi) * side]
    const { p } = hitSurface(f, h.at([M.x, M.y0, 0]), d, 0.5)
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
  const lower: V3[] = []
  const normals = line.map((p) => gradient(f, ...p))
  const L = s.lipRoll
  line.forEach((p, i) => {
    // (the lip's "up" along the surface: forward over the lips' front, up on the sides)
    const u = norm(tangent(add(up, [0.6, 0, 0]), normals[i]!))
    upper.push(snap(add(p, u, L.up * K)))
    lower.push(snap(add(p, u, -L.down * K)))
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
  // the groove along the line, and the two lip rolls either side of it (added)
  const mouthCarve = (p: V3) => {
    if (Math.hypot(...sub(p, mouthBox)) > mouthBoxR) return 0
    const [dg, tg] = nearestOn(surf, p)
    const rg = radiusOn(tg)
    const t = tg / MOUTH_STEPS
    const env = smooth(0, GROOVE.ends, t) * smooth(1, 1 - GROOVE.ends, t)
    let d = GROOVE.depth * rg * env * Math.exp(-((dg / (GROOVE.wide * rg)) ** 2))
    const rollEnv = smooth(0, 0.1, t) * smooth(1, 0.9, t)
    const [du] = nearestOn(upper, p)
    d -= L.h * K * rollEnv * Math.exp(-((du / (L.w * K)) ** 2))
    const [dl] = nearestOn(lower, p)
    d -= L.h * 0.85 * K * rollEnv * Math.exp(-((dl / (L.w * K)) ** 2))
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
  const headC = h.at([(frontL[0] + hingeL[0]) / 2, -0.04, 0])
  const NEAR_R = 0.25
  const nearHead = (p: V3, r = NEAR_R) => Math.hypot(p[0] - headC[0], p[1] - headC[1], p[2] - headC[2]) < r * K
  const jawRegion = (p: V3) => {
    const [under, front] = jawDepths(p)
    return Math.max(-under, -front, JAW.floorY - p[1])
  }
  const frontOf = (p: V3) => smooth(cornerL[0] - 0.02, cornerL[0] + 0.03, h.local(p)[0])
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

  const jawPushed = (p: V3): V3 => {
    if (!nearHead(p)) return p
    const under = jawDepths(p)[0]
    const J = JAW_INSET
    if (under > J.depth + J.fade) return p
    const fr = frontOf(p)
    if (fr <= 0) return p
    const l = h.local(p)
    const [, ox, oz] = slitPlan(l)
    const amt = J.clear * K * fr * (1 - smooth(J.depth, J.depth + J.fade, under))
    return [p[0] + ox * amt, p[1], p[2] + oz * amt]
  }

  // the barbels: the long pair from the corners, the short pair from the upper lip, tubes blended into the upper lip
  const barbels: Part[] = []
  const B = s.barbels
  const arc = [0]
  for (let i = 1; i < surf.length; i++) arc.push(arc[i - 1]! + Math.hypot(...sub(surf[i]!, surf[i - 1]!)))
  const midArc = arc[MOUTH_STEPS / 2]!
  const sampleAt = (frac: number, side: number) => {
    let bi = MOUTH_STEPS / 2
    let bd = Infinity
    arc.forEach((a, i) => {
      if (lineLocal[i]![2] * side < 0) return
      const dd = Math.abs(Math.abs(a - midArc) - frac * midArc)
      if (dd < bd) {
        bd = dd
        bi = i
      }
    })
    return bi
  }
  for (const side of [1, -1]) {
    for (const [bb, frac] of [
      [B.long, 1],
      [B.short, B.shortAt],
    ] as const) {
      const i = sampleAt(frac, side)
      const root = upper[i]!
      const pts = bb.pts.map((o) => add(root, [o[0], o[1], o[2] * side]))
      barbels.push(tube('barbel', pts, bb.r, 0))
    }
  }
  const barbelD = (p: V3) => {
    let d = 1
    for (const b of barbels) if (Math.hypot(p[0] - b.bc[0], p[1] - b.bc[1], p[2] - b.bc[2]) - b.br < 0.03) d = Math.min(d, b.dist(...p))
    return d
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
      for (const o of nostrils) if (near(o, p, 0.03)) d = -smin(-d, o.dist(x, y, z), 0.004)
      return d
    }
  const head = (base: Field): Field => {
    const w = whole(base)
    return (x, y, z) => {
      let d = w(x, y, z)
      const p: V3 = [x, y, z]
      if (!nearHead(p)) return d
      d = -smin(-d, jawRegion(p), filletAt(p))
      for (const b of barbels) if (near(b, p, BARBEL_K)) d = smin(d, b.dist(x, y, z), BARBEL_K)
      return d
    }
  }
  const jaw = (base: Field): Field => {
    const w = whole(base)
    return (x, y, z) => {
      const p: V3 = [x, y, z]
      if (!nearHead(p)) return 1
      return -smin(-w(...jawPushed(p)), -jawRegion(p), filletAt(p))
    }
  }
  const wholeF = whole(f)

  const inkAt = (p: V3, part: 'head' | 'jaw') => {
    const depth = Math.max(0, -f(...p))
    const o = nearest(nostrils, p, 0.03)
    let ink = o < 0.05 ? Math.max(INK_FLOOR, o + 0.005 - 1.5 * depth) : 1
    if (!nearHead(p)) return ink
    const l = h.local(p)
    const fr = frontOf(p)
    const onMouth = Math.abs(slitY(l[0], l[2]) - l[1]) * K < 0.012
    const lip = (part === 'head' ? LIP.head * K : JAW_INSET.clear * K + LIP.jaw * K) * fr + LIP.rear * K * (1 - fr)
    if (onMouth && inwardAt(l) > lip && Math.abs(jawRegion(p)) < 0.012) {
      const r = Math.hypot((l[0] - hingeL[0]) / THROAT_INK.x, l[2] / THROAT_INK.z)
      ink = INK.throat + (INK.palate - INK.throat) * smooth(THROAT_INK.from, 1, r)
      if (part === 'jaw') ink = Math.max(ink, rimInk(inwardAt(l) - lip))
    } else if (onMouth && inwardAt(l) > lip - 0.012 && Math.abs(jawRegion(p)) < 0.012) ink = part === 'jaw' ? rimInk(inwardAt(l) - lip) : INK.clear
    void wholeF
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
    return surf.some((q) => Math.hypot(...sub(p, q)) < 0.03)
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
      const Bp = pts[i + 1]!
      const nx = -(Bp[2] - A[2]) * -side
      const nz = (Bp[0] - A[0]) * -side
      const ln = Math.hypot(nx, nz) || 1
      return [add(A, sub(Bp, A), k), nx / ln, nz / ln]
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
        const inset = (MB.inset + MB.fold * bow * smooth(0, 0.04, a)) / K
        const x = q[0] + nx * inset
        const z = q[2] + nz * inset
        cheek.pts.push(h.at([x, slitY(x, z) + MB.off * (2 * v - 1) * smooth(corner, corner + 0.06, a), z]))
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
    if (!nearHead(p) || barbelD(p) < 0.012) return 0
    const [under, front] = jawDepths(p)
    return smooth(-THROAT.len, 0, front) * smooth(0, THROAT.depth, under) * (1 - smooth(0.004, 0.012, front))
  }
  const jawWeight = (p: V3) => {
    const [under, front] = jawDepths(p)
    return Math.max(jawShare(front), smooth(0, THROAT.depth, under))
  }
  // the snout: the lips and the front of the face, from a little behind the hinge (the eyes stay on the head)
  const snoutX: [number, number] = [h.at([hingeL[0] - SNOUT.from, 0, 0])[0], h.at([cornerL[0] - SNOUT.to, 0, 0])[0]]
  const snoutShare = (p: V3) => smooth(snoutX[0], snoutX[1], p[0])
  const snoutPivot = h.at([hingeL[0] - SNOUT.from * 0.5, hingeL[1] + 0.02, 0])
  // the bite: on the closed mouth's seam, a little behind the U's front
  const biteX = frontL[0] - 0.02
  const bite = h.at([biteX, slitY(biteX, 0), 0])
  const tipX = s.lips.c[0] + s.lips.r[0] + 0.03 * K
  const jawBox = {
    min: [hinge[0] - 0.1 * K, JAW.floorY - 0.02, -0.2 * K] as V3,
    max: [tipX, h.at([0, 0.04, 0])[1], 0.2 * K] as V3,
  }
  const nearMouth = (p: V3) => {
    if (!nearHead(p)) return false
    const [under, front] = jawDepths(p)
    return Math.abs(under) < 0.04 && front > -0.02
  }
  const lipD = (p: V3) => (Math.hypot(...sub(p, mouthBox)) > mouthBoxR ? 1 : Math.min(nearestOn(surf, p)[0], nearestOn(upper, p)[0] + 0.008, nearestOn(lower, p)[0] + 0.008))
  return { eyes, mouth: surf, bite, hinge, snoutPivot, head, jaw, jawBox, cheek, barbels, barbelD, nearFeature, nearMouth, inkAt, lineAt, shadeAt, throatWeight, jawWeight, snoutShare, lipD }
}

// ── flaps ───────────────────────────────────────────────────────────────────
/** the share of sampled flaps kept, per bone (BONES order): the back's topline, the dorsal and the tail, sparse */
const FLAP_KEEP = [0, 0.05, 0, 0.08, 0.12, 0.14, 0, 0, 0, 0, 0.14]
const FLAP_OWN = 0.9
/** how far back a flap reaches over the tiles behind it */
const FLAP_REACH = 0.05

/** Silhouette flaps: only on the back's topline (behind the head), the dorsal's trailing half and the tail's trailing
 * edges. */
function bodyFlaps(s: Shape, body: THREE.BufferGeometry, tiles: Tiles, fs: OutlineFlapSettings, plain: Field, parts: Part[], weights: (p: V3) => Float64Array): Flap[][] {
  const dorsal = parts.find((q) => q.name === 'dorsal')!
  const tail = parts.find((q) => q.name === 'tail')!
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  const headX = s.spine.head
  const dorsalLen = Math.max(...s.fins.dorsal.outline.map((q) => q[1]))
  const tailLen = Math.max(...s.fins.tail.outline.map((q) => q[1]))
  const flaps = outlineFlaps(
    body,
    fs,
    (p) => {
      const r = regionAt(tiles, p)
      if (r === 'belly' || r === 'lip' || r === 'flesh') return null
      const onDorsal = dorsal.dist(...p) < 0.006
      const onTail = tail.dist(...p) < 0.006
      if (onTail) {
        // the trailing edges only
        tail.info(...p, info)
        if (info.a < tailLen * 0.55) return null
      } else if (onDorsal) {
        dorsal.info(...p, info)
        // the trailing half only
        if (info.a < dorsalLen * 0.5) return null
      } else {
        if (p[0] > headX) return null
        if (gradient(plain, ...p)[1] < 0.6) return null
      }
      const w = weights(p)
      const b = dominant(w)
      if (w[b]! < FLAP_OWN) return null
      // (none on the rings: a flap lies back over a tile row or two, so one from a gap would notch the band behind it)
      if (s.bands.some((bd) => p[0] - FLAP_REACH < bd.rows[0] * TILE_H && p[0] >= bd.rows[1] * TILE_H)) return null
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
export interface Koi {
  /** the whole body but the lower jaw, skinned to BONES; `ink`, `inkLine`, `shade`, `planeBias` for tileMaterial,
   * `gill` (1 on the head's flanks where the gill cover's curve is drawn), `band` (the torso, where rings lie on rows)
   * and `ray` (the fin rays: the ray coordinate, the rays' spacing there, and how much they show) */
  body: THREE.BufferGeometry
  /** the lower jaw, a solid of its own on the jaw bone */
  jaw: THREE.BufferGeometry
  /** the mouth's corner membranes (groups 0 left, 1 right), vertex colours */
  cheeks: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  flaps: Flap[][]
  /** each bone's pivot (rest pose) */
  pivots: V3[]
  /** where a bite lands (the closed mouth's seam, rest pose) */
  bite: V3
  gill: GillSpec
  bands: Band[]
  /** the tail tip's x (rest pose), for framing */
  length: [number, number]
}

function bounds(parts: Part[], pad: number): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, p.bc[i]! - p.br - pad)
      max[i] = Math.max(max[i]!, p.bc[i]! + p.br + pad)
    }
  min[1] = Math.max(min[1]!, 0.15)
  return { min, max }
}

/** the flanks keep their tiles on the side plane (z) from the belly's edge up to the back */
const FLANK_BIAS = 0.3
const FEATURE_BIAS = 0.5
/** the nose's front keeps its tiles on the front plane (x) */
const SNOUT_BIAS = 0.25
/** the fin rays' line (see the stage): shown from this far out of the body */
const RAY_FROM = { d: 0.004, full: 0.03 }

export function buildKoi(eyeScale: number, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null = null): Koi {
  const s = SHAPE()
  const h = headFrame(s)
  const parts = bodyParts(s)
  const plain = fieldOf(parts)
  const fc = face(plain, s, h, eyeScale)
  const b = bounds(parts, 0.03)
  const weights = skinner(s, parts, fc.throatWeight, fc.snoutShare)
  const jawWeights = (p: V3) => {
    const w = weights(p)
    const hj = w[HEAD_BONE]! + w[SNOUT_BONE]! + w[JAW_BONE]!
    const j = fc.jawWeight(p)
    const sn = fc.snoutShare(p)
    w[JAW_BONE] = hj * j
    w[SNOUT_BONE] = hj * (1 - j) * sn
    w[HEAD_BONE] = hj * (1 - j) * (1 - sn)
    return w
  }
  const pecs = parts.filter((q) => q.name === 'pecL' || q.name === 'pecR')
  const fins = parts.filter((q): q is FinPart => 'local' in q)
  const G = s.gill
  const dress = (geo: THREE.BufferGeometry, part: 'head' | 'jaw', wf: (p: V3) => Float64Array) => {
    const pos = geo.attributes.position as THREE.BufferAttribute
    const nrm = geo.attributes.normal as THREE.BufferAttribute
    const ink = new Float32Array(pos.count)
    const inkLine = new Float32Array(pos.count * 4)
    const shade = new Float32Array(pos.count)
    const bias = new Float32Array(pos.count * 3)
    const gill = new Float32Array(pos.count)
    const band = new Float32Array(pos.count)
    const ray = new Float32Array(pos.count * 3)
    const lock = new Uint8Array(pos.count)
    for (let i = 0; i < pos.count; i++) {
      const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
      const onBarbel = part === 'head' && fc.barbelD(p) < 0.004
      ink[i] = onBarbel ? 1 : fc.inkAt(p, part)
      inkLine.set(onBarbel ? [0.1, 0, 0, 0] : fc.lineAt(p, part), i * 4)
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
      // the body and the fins grown out of it
      let dBody = Infinity
      let dFin = Infinity
      let fin: FinPart | null = null
      for (const q of parts) {
        const d = q.dist(...p)
        if (BODY_PARTS.has(q.name)) dBody = Math.min(dBody, d)
        else if (d < dFin) {
          dFin = d
          fin = fins.find((f) => f === q) ?? null
        }
      }
      // the gill cover's flank: on the head's side, off the pectorals and the fins
      if (part === 'head' && Math.abs(p[0] - G.cx) < G.r + 0.05 && Math.abs(p[1] - G.cy) < G.r + 0.03 && Math.abs(nz) > 0.3 && pecs.every((q) => q.dist(...p) > 0.012) && dFin - dBody > 0.004) gill[i] = 1
      // the rings' paper: on the torso and the head, not on the fins grown out of them (set everywhere, not only in the
      // bands: a triangle across a band's edge would blend it off along the edge)
      band[i] = dFin - dBody > 0.004 ? 1 : 0
      // the fin rays: lines through the fin's focus, one every `step` rad (the angle, in steps, and their spacing here)
      if (fin && dBody - dFin > RAY_FROM.d) {
        const [a, bb] = fin.local(...p)
        const R = fin.spec.rays
        const da = a - R.focus[0]
        const db = bb - R.focus[1]
        ray[i * 3] = Math.atan2(da, db) / R.step
        ray[i * 3 + 1] = Math.hypot(da, db) * R.step
        ray[i * 3 + 2] = smooth(RAY_FROM.d, RAY_FROM.full, dBody - dFin)
      }
      const line = inkLine.subarray(i * 4, i * 4 + 3)
      // pinned: the lips' rim and the ink edges round it, the mouth's line, the nostrils. Not the mouth's inside (ink
      // at or under MOUTH_FREE): its ink is a smooth ramp the simplifier weighs (MESH_SIMPLIFY)
      const inside = ink[i]! <= MOUTH_FREE
      lock[i] = (!inside && (ink[i]! < INK_KEEP || fc.nearMouth(p))) || ink[i] === INK.clear || Math.hypot(line[0]!, line[1]!, line[2]!) < INK_KEEP || shade[i]! < 0.999 ? 1 : 0
    }
    geo.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
    geo.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
    geo.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
    geo.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
    geo.setAttribute('gill', new THREE.BufferAttribute(gill, 1))
    geo.setAttribute('band', new THREE.BufferAttribute(band, 1))
    geo.setAttribute('ray', new THREE.BufferAttribute(ray, 3))
    addSkin(geo, wf)
    return lock
  }
  const body = surfaceNets(fc.head(plain), b.min, b.max, MESH_H)
  const lock = dress(body, 'head', weights)
  const jaw0 = surfaceNets(fc.jaw(plain), fc.jawBox.min, fc.jawBox.max, MESH_H)
  const jawLock = dress(jaw0, 'jaw', jawWeights)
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
  const tiles = paint(s, [...parts, ...fc.barbels], b.min, dims, fc.lipD)
  const flaps = bodyFlaps(s, body, tiles, flapSettings, plain, parts, weights)
  const S = s.spine
  const at = (x: number): V3 => [x, axisY(s, x), 0]
  const pecO = (side: number): V3 => [s.fins.pec.o[0], s.fins.pec.o[1], s.fins.pec.o[2] * side]
  const pivots: V3[] = [at(S.root), at(S.chest), at(S.head), at(S.mid), at(S.stock), at(S.fin), fc.hinge, pecO(1), pecO(-1), fc.snoutPivot, at(S.tip)]
  const jaw = simplify ? simplifyMesh(jaw0, simplify, jawLock) : jaw0
  const tailBack = Math.max(...s.fins.tail.outline.map((q) => q[1]))
  void radiusAt
  return {
    body: simplify ? simplifyMesh(body, simplify, lock) : body,
    jaw,
    cheeks,
    tiles,
    eyes: fc.eyes,
    flaps,
    pivots,
    bite: fc.bite,
    gill: s.gill,
    bands: s.bands,
    length: [s.fins.tail.o[0] - tailBack, s.lips.c[0] + s.lips.r[0]],
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
type Five = [number, number, number, number, number]
const five = (f: (i: number) => number) => [0, 1, 2, 3, 4].map(f) as Five

export interface KoiPose {
  /** the whole body: bob (up, model units), pitch (+ = nose up), roll (about x) and yaw */
  bob: number
  pitch: number
  roll: number
  yaw: number
  /** the spine's side turns (rad, + = toward its left): chest, mid, tail stock, tail fin, tail tip; and their pitch */
  spine: Five
  spinePitch: Five
  /** head turn (+ = toward its left), nod (+ = nose up) */
  headYaw: number
  nod: number
  /** the lips pushed forward (0…1: the snout bone's reach, see PUSH) */
  push: number
  /** the pectorals, left and right: trim (+ = tips down) and sweep (+ = back) */
  pec: [number, number]
  pecSweep: [number, number]
  /** the jaw's opening (rad) */
  jaw: number
  /** a gulp: the gill covers flare and the head swells a little (0…1) */
  gulp: number
}

/** A pleasant rest pose for screenshots: a slight curve toward the tail. */
export const FROZEN: KoiPose = {
  bob: 0,
  pitch: 0,
  roll: 0,
  yaw: 0,
  spine: [0, 0.02, 0.05, 0.08, 0.06],
  spinePitch: [0, 0, 0, 0, 0],
  headYaw: 0,
  nod: 0,
  push: 0,
  pec: [0, 0],
  pecSweep: [0, 0],
  jaw: 0,
  gulp: 0,
}

/** How much of each motion (1 = as designed) and the rate. The animation panel's sliders. */
export interface KoiAmount {
  tail: number
  body: number
  head: number
  fins: number
  mouth: number
  bob: number
  rate: number
}
export const KOI_AMOUNT: KoiAmount = { tail: 1, body: 1, head: 1, fins: 1, mouth: 1, bob: 1, rate: 1 }

/** The blinks: every 3–4 s at uneven gaps with the odd double blink, over one BLINK_PERIOD (s, repeating); each closes
 * in `close` s, holds `hold` s, opens in `open` s (quick down, a little slower up). */
const BLINKS = [1.4, 4.9, 7.6, 7.92, 11.5]
const BLINK_PERIOD = 13.9
const BLINK = { close: 0.07, hold: 0.04, open: 0.13 }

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

/** one tail beat (s): a slow carp cruise */
const BEAT = 1.9
/** the travelling wave: its amplitude at each spine bone (the front calm, widest at the tail) and its lag per bone */
const WAVE = { amp: [0.015, 0.045, 0.12, 0.2, 0.26] as Five, lag: 0.75 }

/** Cruising: an S-wave down the spine, growing toward the tail, the head held nearly still against it, the pectorals
 * sculling alternately, a gentle bob. */
export function swimPose(t: number, headYaw = 0, a: KoiAmount = KOI_AMOUNT): KoiPose {
  const ph = (2 * Math.PI * t * a.rate) / BEAT
  const slow = (2 * Math.PI * t * a.rate) / 3.6
  const spine = five((i) => (i < 2 ? a.body : a.tail) * WAVE.amp[i]! * Math.sin(ph - WAVE.lag * i))
  const scull = (2 * Math.PI * t * a.rate) / 2.2
  return {
    ...FROZEN,
    bob: a.bob * 0.02 * Math.sin(slow),
    pitch: a.bob * 0.015 * Math.sin(slow + 1),
    yaw: -a.body * 0.012 * Math.sin(ph),
    spine,
    // turned back against the chest (and the whole body's counter-yaw), so it holds steady
    headYaw: headYaw - spine[0] + a.body * 0.012 * Math.sin(ph),
    nod: a.head * 0.012 * Math.sin(slow + 0.5),
    pec: [a.fins * 0.12 * Math.sin(scull), a.fins * 0.12 * Math.sin(scull + Math.PI)],
    pecSweep: [a.fins * 0.1 * Math.sin(scull + 1.2), a.fins * 0.1 * Math.sin(scull + 1.2 + Math.PI)],
    jaw: a.mouth * 0.02 * (0.5 + 0.5 * Math.sin(slow * 1.7)),
  }
}

/** Hovering in place: the pectorals fanning, a lazy tail flick now and then, the mouth gently working and the gill covers
 * pulsing with it, a slow bob and roll. */
export function idlePose(t: number, headYaw = 0, a: KoiAmount = KOI_AMOUNT): KoiPose {
  const T = t * a.rate
  const ph = (2 * Math.PI * T) / 3.8
  // a flick every 5 s: one quick sweep of the tail
  const fu = T % 5
  const flick = fu > 3.6 && fu < 4.4 ? Math.sin(((fu - 3.6) / 0.8) * 2 * Math.PI) : 0
  const breath = 0.5 + 0.5 * Math.sin((2 * Math.PI * T) / 2.6)
  const fan = (2 * Math.PI * T) / 1.4
  return {
    ...FROZEN,
    bob: a.bob * 0.025 * Math.sin((2 * Math.PI * T) / 4.2),
    roll: a.body * 0.03 * Math.sin((2 * Math.PI * T) / 6.1),
    pitch: a.bob * 0.02 * Math.sin((2 * Math.PI * T) / 5.3),
    spine: five((i) => (i < 2 ? a.body : a.tail) * ([0.005, 0.015, 0.04, 0.07, 0.09][i]! * Math.sin(ph - 0.9 * i) + flick * [0, 0.02, 0.1, 0.2, 0.22][i]!)),
    headYaw: headYaw + a.head * 0.1 * Math.sin((2 * Math.PI * T) / 7) * smooth(0.2, 0.8, Math.abs(Math.sin((2 * Math.PI * T) / 14))),
    nod: a.head * 0.03 * Math.sin((2 * Math.PI * T) / 5.5),
    pec: [a.fins * 0.25 * Math.sin(fan), a.fins * 0.25 * Math.sin(fan + 0.6)],
    pecSweep: [a.fins * 0.18 * Math.sin(fan + 1.3), a.fins * 0.18 * Math.sin(fan + 1.9)],
    jaw: a.mouth * 0.1 * breath,
    push: a.mouth * 0.25 * breath,
    gulp: a.mouth * breath,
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

/** one feeding (s) */
const EAT = 6
/** how wide the jaw opens (rad) */
const JAW_OPEN = 0.6
/** how far the snout pushes the lips forward at full push (model units) */
export const PUSH = 0.05
/**
 * The eat clip's timing, for the stage: each pellet is sucked in over its `suck` span (s), all are back floating from
 * `back`; `open` is the widest moment (for screenshots).
 */
export const EAT_PELLETS = {
  period: EAT,
  suck: [
    [1.05, 1.35],
    [1.4, 1.7],
    [1.75, 2.05],
  ] as [number, number][],
  back: 5.2,
  open: 1.25,
}

/**
 * Eating: pellets float in front; the koi rises and tilts its head up (–0.9 s), the lips push forward and open wide
 * into an O (–1.05 s), each pellet is sucked in (–2.05 s), the mouth closes, three small gulps with the gill covers
 * pulsing (–3.7 s), back to cruising.
 */
export function eatPose(t: number, headYaw = 0, a: KoiAmount = KOI_AMOUNT): KoiPose {
  const u = (t * a.rate) % EAT
  const base = swimPose(t, headYaw, { ...a, tail: a.tail * 0.5, body: a.body * 0.4 })
  const open = keyed(
    [
      [0, 0],
      [0.75, 0],
      [1.05, 1],
      [1.35, 0.85],
      [1.45, 1],
      [1.7, 0.85],
      [1.8, 1],
      [2.05, 0.9],
      [2.3, 0],
      [2.55, 0.18],
      [2.75, 0],
      [3.05, 0.18],
      [3.25, 0],
      [3.55, 0.18],
      [3.75, 0],
    ],
    u,
  )
  const push = keyed(
    [
      [0.7, 0],
      [1.0, 1],
      [2.05, 1],
      [2.35, 0],
    ],
    u,
  )
  const gulp = keyed(
    [
      [2.35, 0],
      [2.55, 1],
      [2.8, 0],
      [3.05, 1],
      [3.3, 0],
      [3.55, 1],
      [3.8, 0],
    ],
    u,
  )
  const rise = keyed(
    [
      [0, 0],
      [0.9, 1],
      [3.8, 1],
      [4.8, 0],
    ],
    u,
  )
  return {
    ...base,
    bob: base.bob + a.bob * 0.06 * rise,
    pitch: base.pitch + a.head * 0.2 * rise,
    nod: base.nod + a.head * 0.08 * rise,
    push: a.mouth * push,
    jaw: a.mouth * JAW_OPEN * open,
    gulp: a.mouth * gulp,
    pec: [base.pec[0] + a.fins * 0.15 * rise, base.pec[1] + a.fins * 0.15 * rise],
  }
}

/** one leap (s) */
const LEAP = 4.6
/**
 * Leaping the waterfall: a C-bend wind-up (the whole body curling to one side), a snap the other way that launches it
 * nose-up in an arc, a tail flick at the top, nose down on the way back, and on to cruising.
 */
export function leapPose(t: number, headYaw = 0, a: KoiAmount = KOI_AMOUNT): KoiPose {
  const u = (t * a.rate) % LEAP
  const base = swimPose(t, headYaw, a)
  const coil = keyed(
    [
      [0, 0],
      [0.25, 0],
      [0.75, 1],
      [0.95, -0.7],
      [1.2, 0.2],
      [1.5, 0],
    ],
    u,
  )
  const lift = keyed(
    [
      [0, 0],
      [0.7, -0.05],
      [1.1, 0.35],
      [1.75, 0.85],
      [2.4, 0.4],
      [3.1, 0],
    ],
    u,
  )
  const pitch = keyed(
    [
      [0, 0],
      [0.7, -0.08],
      [1.05, 0.75],
      [1.6, 0.3],
      [2.1, -0.45],
      [2.7, -0.3],
      [3.3, 0],
    ],
    u,
  )
  // the flick at the top: fast, the tail only
  const fl = u > 1.55 && u < 2.15 ? Math.sin(((u - 1.55) / 0.6) * 4 * Math.PI) * Math.sin(((u - 1.55) / 0.6) * Math.PI) : 0
  const still = 1 - smooth(0.2, 0.5, u) * (1 - smooth(2.8, 3.4, u))
  return {
    ...base,
    spine: five((i) => base.spine[i]! * still + a.body * coil * [0.22, 0.3, 0.38, 0.4, 0.34][i]! + a.tail * fl * [0, 0, 0.12, 0.3, 0.4][i]!),
    // the body arcs with the pitch: nose and tail trail the turn
    spinePitch: five((i) => -a.body * [0.02, 0.05, 0.09, 0.12, 0.1][i]! * (pitch - 0.3 * lift)),
    bob: base.bob * still + a.bob * lift,
    pitch: base.pitch * still + a.body * pitch,
    headYaw: headYaw - a.body * coil * 0.12,
    pec: [base.pec[0] - a.fins * 0.3 * (1 - still), base.pec[1] - a.fins * 0.3 * (1 - still)],
    pecSweep: [a.fins * 0.4 * (1 - still), a.fins * 0.4 * (1 - still)],
  }
}

/** how much the upper lip lifts (rad) per radian the jaw drops */
const SNOUT_LIFT = 0.3
/** the jaw's rest turn (rad) past shut: the lower lip pressed up under the upper, so its cut rim doesn't show at rest */
const JAW_SHUT = 0.04

/** Sets the rig's bones (in BONES order) to a pose; `pivots` are the model's. */
export function applyPose(bones: THREE.Bone[], pose: KoiPose, pivots: V3[]) {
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
  ;[1, 3, 4, 5, 10].forEach((b, i) => bones[b]!.rotation.set(0, pose.spine[i]!, pose.spinePitch[i]!, 'YZX'))
  const head = bones[HEAD_BONE]!
  head.rotation.set(0, pose.headYaw, pose.nod, 'YZX')
  head.scale.set(1, 1 + 0.02 * pose.gulp, 1 + 0.05 * pose.gulp)
  const snout = bones[SNOUT_BONE]!
  const rs = rest(SNOUT_BONE)
  snout.position.set(rs[0] + PUSH * pose.push, rs[1], rs[2])
  // the upper lip lifts as the jaw drops, so the gape opens round (an O), not a slot
  const lift = SNOUT_LIFT * pose.jaw
  snout.rotation.set(0, 0, lift)
  PEC_BONES.forEach((b, i) => {
    const side = i === 0 ? 1 : -1
    bones[b]!.rotation.set(side * pose.pec[i]!, -side * pose.pecSweep[i]!, 0, 'XYZ')
  })
  const rj = rest(JAW_BONE)
  bones[JAW_BONE]!.position.set(...rj)
  bones[JAW_BONE]!.rotation.set(0, 0, JAW_SHUT * (1 - smooth(0, 0.08, pose.jaw)) - pose.jaw - lift)
}
