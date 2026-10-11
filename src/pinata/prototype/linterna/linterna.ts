// PROTOTYPE — el pez linterna, the piñata anglerfish, built procedurally once, hanging in the garden air about the fox's
// head height, then posed by bones.
//   shapes (the `variant` build argument; `palette` is the colours, apart, so any shape wears any colours: all nine
//   pairings are kept as permanent options)
//     A  the humpback anglerfish (Melanocetus johnsonii) as drawn: a round ball of a body that is mostly head and mouth,
//        the back humped behind it, a short tail with a fan fin, a near-vertical gape whose lower jaw juts past the upper
//        with long needle fangs standing on its rim, small eyes high beside the rod's root, the rod arching forward
//     B  a toy anglerfish: a near-sphere, a short tail stub under a big round fan, a wide smile across the front (its
//        corners lifted) with a few stubby round teeth, bigger eyes, chubby paddle fins, a thick short rod, a big lure
//     C  the goosefish (Lophius): a broad flat head as wide as it is long, the body tapering behind it to a slim tail
//        (a frying pan from above), a very wide mouth on the head's front edge with a fringe of paper flaps along the
//        jaw, small eyes on top, broad leg-like pectorals, two short spines behind the long lure rod
//   body    — ONE smooth implicit surface (../paper/sdf.ts) of blended parts (the head's globe or disc, a hump, the body
//             tube to the tail, the rod's boss) and fins as extruded outlines (the tiburón's finPart), the eye sockets
//             carved. Linterna space: +x forward, +y up (the ground is y = 0; it hovers, its middle ≈ 1.0 up), +z its
//             left. Fox units.
//   mouth   — the head's field is cut in two along the mouth's surface (a plane through the hinge, its sides lifted by
//             `curve`) and, behind, a plane through the hinge square to it: the lower jaw (everything in front of the
//             hinge under the mouth's surface, grown a little past the upper jaw so it juts) is meshed as a solid of its
//             own on the jaw bone, hinged at `hinge`. Both cut faces are carved by one cavity (a bowl each side), so shut,
//             the seam is the mouth's line, a soft groove; open (the gape goes past 70°) the bowls are the mouth's dark
//             inside and the camera sees through the gap where an anglerfish has no cheeks. Fangs (meshed on their own)
//             stand on the jutting rim and round the bowls' edges, each shortened until it clears the other jaw shut.
//   rod     — the illicium: a tube (meshed on its own) from a boss on the forehead, on three bones; the esca (the lure
//             bulb) is the stage's own glowing mesh on the last one.
//   regions — a 3D grid of regions (body, belly and lower jaw, fins, fin edges, two pattern colours); ../paper/
//             tileMaterial.ts lays the tiles over it. The pattern (spots or blotches) is scattered on the meshed surface
//             itself, so it fits whichever shape wears it. The mouth's inside and lip line are ink (`ink`).
//   skin    — the body weighted to root, tail1, tail2, fin (split along x, so the tail sculls) and the pectorals; the
//             jaw and its fangs to the jaw bone; the rod to its three bones.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps, seeded } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

export const VARIANTS = ['A', 'B', 'C'] as const
export type Variant = (typeof VARIANTS)[number]

/** Paper tile size — the fox's paper. */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size. */
const MESH_H = 0.011
/** The body's simplification: about half a mesher cell, the normals weighing 3 (the cerdo's), the ink weighed. */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.0055, weights: { normal: 3, ink: 14 } }

// ── vectors ─────────────────────────────────────────────────────────────────
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const len = (a: V3) => Math.hypot(a[0], a[1], a[2])
const norm = (a: V3): V3 => {
  const l = len(a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
/** a with its component along unit n removed */
const tangent = (a: V3, n: V3) => sub(a, mul(n, dot(a, n)))
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
/** a smooth max (a rounded intersection) */
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k)
const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

// ── fins (the tiburón's: an outline in its own plane, swept round by a sphere) ─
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
  const aMin = Math.min(...poly.map((q) => q[0]))
  const pts3 = poly.map(([a, b]) => add(add(o, s, a), c, b))
  const bc = mul(
    pts3.reduce((acc, q) => add(acc, q), [0, 0, 0] as V3),
    1 / pts3.length,
  )
  const br = Math.max(...pts3.map((q) => len(sub(q, bc)))) + f.t[0] + 0.01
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

/** scale an outline (a, b) */
const scaled = (o: [number, number][], ka: number, kb: number) => o.map(([a, b]) => [a * ka, b * kb] as [number, number])

/** a small rounded fan (a pectoral, the dorsal, the anal fin): a along the span (root → edge), b along the chord */
const FAN: [number, number][] = [
  [-0.04, -0.065],
  [0.05, -0.075],
  [0.11, -0.05],
  [0.135, -0.005],
  [0.125, 0.04],
  [0.08, 0.072],
  [-0.04, 0.07],
]
/** the tail: a rounded fan (a up from the stock's axis, b back from it) */
const TAIL: [number, number][] = [
  [-0.05, -0.04],
  [0.05, -0.04],
  [0.15, 0.06],
  [0.2, 0.15],
  [0.18, 0.23],
  [0.08, 0.27],
  [-0.08, 0.27],
  [-0.18, 0.23],
  [-0.2, 0.15],
  [-0.15, 0.06],
]
/** the goosefish's pectoral: a broad paddle on a narrow wrist, like a flipper-foot */
const PADDLE: [number, number][] = [
  [-0.04, -0.05],
  [0.1, -0.045],
  [0.2, -0.07],
  [0.29, -0.06],
  [0.33, -0.01],
  [0.32, 0.05],
  [0.25, 0.085],
  [0.16, 0.06],
  [0.08, 0.05],
  [-0.04, 0.06],
]

// ── shape ───────────────────────────────────────────────────────────────────
interface Shape {
  /** the head's main mass: the globe (A, B) or the flat disc (C) */
  head: { c: V3; r: V3 }
  /** the back's hump behind the head (A) */
  hump: { c: V3; r: V3; k: number } | null
  /** low brow mounds the eyes sit on (C's eyes on top of its flat head; z mirrored) */
  brow: { c: V3; r: V3; k: number } | null
  /** the body tube to the tail: its axis points and radii, squashed side to side (`wide`) or top to bottom (`flat`) */
  body: { pts: V3[]; r: number[]; wide: number; flat: number; k: number }
  /**
   * The mouth: the hinge (x, y; z = 0) and the mouth's surface through it at `angle` (rad up from +x), its sides lifted
   * (back across it, away from the jaw) by `curve` × z², so the corners turn up; the lip's width round the cavity, the cavity's depth into the head and into
   * the jaw, the lower jaw's jut past the upper (`grow` in the plane, `thick` across it), and the fillet at the seam.
   */
  mouth: { hinge: [number, number]; angle: number; curve: number; lip: number; cavity: { head: number; jaw: number }; jut: { grow: number; thick: number }; fillet: number }
  /** the eyes: rays from `at` along `dir` (z per side); each turned `turn` forward of the surface's normal; their size */
  eye: { at: V3; dir: V3; turn: number; scale: number }
  /**
   * The rod: from where a ray (`at` along `dir`) meets the forehead, through `pts` (offsets in x, y from there), its
   * radius at the root and the tip, the lure's radius; short `spines` (C) stand on the head behind it.
   */
  rod: { at: V3; dir: V3; pts: [number, number][]; r: [number, number]; lure: number; boss: number; spines: { at: V3; pts: [number, number][]; r: number }[] }
  fins: { dorsal: FinSpec; anal: FinSpec; tail: FinSpec; pec: FinSpec }
  /** the bones' pivots: the root (the body's middle) and x on the axis of tail1, tail2 and the tail fin */
  spine: { root: V3; t1: number; t2: number; fin: number }
  /**
   * The fangs: on the jutting rim (`ledge`: how many, over ±`spread` rad of the rim), round the bowls' edges (`upper`,
   * `lower`), their length, radius, curl inward, and whether they are needles or stubby round toy teeth.
   */
  fangs: { ledge: number; upper: number; lower: number; spread: number; len: number; ledgeLen: number; r: number; curl: number; stubby: boolean }
  /** paper flaps: where they go (none on A) */
  flaps: 'none' | 'fins' | 'frill'
}

const SHAPES: Record<Variant, Shape> = {
  // the humpback anglerfish, from the side drawing (melanocetus-johnsonii.jpg): ~1.5 long (≈ the fox's body)
  A: {
    head: { c: [0.1, 1.0, 0], r: [0.44, 0.42, 0.37] },
    hump: { c: [-0.15, 1.1, 0], r: [0.34, 0.3, 0.3], k: 0.12 },
    brow: null,
    body: {
      pts: [
        [-0.1, 1.0, 0],
        [-0.38, 1.02, 0],
        [-0.6, 1.04, 0],
        [-0.7, 1.045, 0],
      ],
      r: [0.33, 0.2, 0.085, 0.07],
      wide: 0.85,
      flat: 1,
      k: 0.1,
    },
    mouth: { hinge: [0.02, 0.78], angle: 0.75, curve: 0.6, lip: 0.05, cavity: { head: 0.2, jaw: 0.2 }, jut: { grow: 0.05, thick: 0.08 }, fillet: 0.024 },
    eye: { at: [0.1, 1.05, 0], dir: [0.22, 0.3, 0.2], turn: 0.4, scale: 0.5 },
    rod: {
      at: [0.1, 1.1, 0],
      dir: [0.22, 1, 0],
      pts: [
        [0, 0],
        [0.02, 0.17],
        [0.11, 0.31],
        [0.25, 0.37],
        [0.38, 0.33],
        [0.45, 0.24],
      ],
      r: [0.017, 0.009],
      lure: 0.05,
      boss: 0.04,
      spines: [],
    },
    fins: {
      pec: { o: [-0.09, 0.97, 0.29], span: [-0.8, 0.05, 0.55], chord: [0, 1, 0], outline: scaled(FAN, 1.15, 1.2), t: [0.022, 0.0165], k: 0.03 },
      dorsal: { o: [-0.46, 1.19, 0], span: [-0.45, 1, 0], chord: [-1, 0, 0], outline: scaled(FAN, 1.35, 1.3), t: [0.02, 0.0165], k: 0.025 },
      anal: { o: [-0.5, 0.89, 0], span: [-0.45, -1, 0], chord: [-1, 0, 0], outline: scaled(FAN, 1.15, 1.1), t: [0.02, 0.0165], k: 0.025 },
      tail: { o: [-0.67, 1.045, 0], span: [0, 1, 0], chord: [-1, 0, 0], outline: TAIL, t: [0.022, 0.0165], k: 0.035 },
    },
    spine: { root: [0.05, 1.0, 0], t1: -0.3, t2: -0.5, fin: -0.66 },
    fangs: { ledge: 11, upper: 12, lower: 9, spread: 1.75, len: 0.09, ledgeLen: 0.14, r: 0.012, curl: 0.18, stubby: false },
    flaps: 'none',
  },
  // the toy: a ball with a stub tail and a big fan, a wide smile, big eyes, a thick rod and a big lure
  B: {
    head: { c: [0.05, 1.0, 0], r: [0.5, 0.48, 0.46] },
    hump: null,
    brow: null,
    body: {
      pts: [
        [-0.22, 1.0, 0],
        [-0.46, 1.02, 0],
        [-0.56, 1.03, 0],
      ],
      r: [0.26, 0.13, 0.1],
      wide: 0.85,
      flat: 1,
      k: 0.12,
    },
    mouth: { hinge: [0.18, 0.86], angle: 0.3, curve: 0.55, lip: 0.055, cavity: { head: 0.17, jaw: 0.14 }, jut: { grow: 0.06, thick: 0.06 }, fillet: 0.022 },
    eye: { at: [0.05, 1.1, 0], dir: [0.55, 0.42, 0.45], turn: 0.2, scale: 1.0 },
    rod: {
      at: [0.05, 1.1, 0],
      dir: [0.15, 1, 0],
      pts: [
        [0, 0],
        [0.02, 0.12],
        [0.09, 0.22],
        [0.2, 0.26],
        [0.3, 0.22],
      ],
      r: [0.034, 0.024],
      lure: 0.095,
      boss: 0.06,
      spines: [],
    },
    fins: {
      pec: { o: [-0.13, 0.94, 0.36], span: [-0.6, -0.1, 0.8], chord: [0, 1, 0], outline: scaled(FAN, 1.45, 1.55), t: [0.034, 0.028], k: 0.04 },
      dorsal: { o: [-0.3, 1.36, 0], span: [-0.55, 1, 0], chord: [-1, 0, 0], outline: scaled(FAN, 1.1, 1.15), t: [0.03, 0.026], k: 0.035 },
      anal: { o: [-0.36, 0.7, 0], span: [-0.5, -1, 0], chord: [-1, 0, 0], outline: scaled(FAN, 0.95, 1.0), t: [0.03, 0.026], k: 0.035 },
      tail: { o: [-0.54, 1.03, 0], span: [0, 1, 0], chord: [-1, 0, 0], outline: scaled(TAIL, 1.3, 1.15), t: [0.032, 0.026], k: 0.045 },
    },
    spine: { root: [0.05, 1.0, 0], t1: -0.3, t2: -0.44, fin: -0.53 },
    fangs: { ledge: 2, upper: 4, lower: 4, spread: 0.26, len: 0.05, ledgeLen: 0.075, r: 0.022, curl: 0.05, stubby: true },
    flaps: 'fins',
  },
  // the goosefish: a flat frying pan from above (lophius-in-situ.jpg, lophius-mhnt.jpg), ~2.1 long
  C: {
    head: { c: [0.22, 0.95, 0], r: [0.5, 0.17, 0.55] },
    hump: null,
    brow: { c: [0.3, 1.08, 0.25], r: [0.13, 0.095, 0.1], k: 0.1 },
    body: {
      pts: [
        [0.0, 0.97, 0],
        [-0.4, 0.99, 0],
        [-0.8, 1.0, 0],
        [-1.02, 1.0, 0],
      ],
      r: [0.32, 0.2, 0.095, 0.065],
      wide: 1,
      flat: 0.62,
      k: 0.15,
    },
    mouth: { hinge: [0.32, 0.9], angle: 0.14, curve: 0.25, lip: 0.05, cavity: { head: 0.09, jaw: 0.06 }, jut: { grow: 0.05, thick: 0.05 }, fillet: 0.018 },
    eye: { at: [0.3, 0.98, 0.1], dir: [0.0, 1, 1.3], turn: 0.3, scale: 0.68 },
    rod: {
      at: [0.5, 0.95, 0],
      dir: [0.3, 1, 0],
      pts: [
        [0, 0],
        [0.03, 0.12],
        [0.12, 0.22],
        [0.25, 0.25],
        [0.36, 0.2],
      ],
      r: [0.015, 0.008],
      lure: 0.045,
      boss: 0.035,
      spines: [
        {
          at: [0.34, 1.0, 0],
          pts: [
            [0, 0],
            [-0.02, 0.1],
            [-0.06, 0.17],
          ],
          r: 0.011,
        },
        {
          at: [0.12, 1.0, 0],
          pts: [
            [0, 0],
            [-0.03, 0.08],
            [-0.07, 0.13],
          ],
          r: 0.01,
        },
      ],
    },
    fins: {
      pec: { o: [-0.04, 0.87, 0.36], span: [-0.25, -0.55, 0.8], chord: [-1, 0, 0.2], outline: PADDLE, t: [0.03, 0.02], k: 0.05 },
      dorsal: { o: [-0.62, 1.04, 0], span: [-0.35, 1, 0], chord: [-1, 0, 0], outline: scaled(FAN, 1.0, 1.15), t: [0.02, 0.0165], k: 0.025 },
      anal: { o: [-0.64, 0.96, 0], span: [-0.35, -1, 0], chord: [-1, 0, 0], outline: scaled(FAN, 0.9, 1.05), t: [0.02, 0.0165], k: 0.025 },
      tail: { o: [-0.99, 1.0, 0], span: [0, 1, 0], chord: [-1, 0, 0], outline: scaled(TAIL, 0.9, 0.85), t: [0.022, 0.0165], k: 0.03 },
    },
    spine: { root: [0.1, 0.95, 0], t1: -0.25, t2: -0.6, fin: -0.95 },
    fangs: { ledge: 11, upper: 14, lower: 12, spread: 1.6, len: 0.06, ledgeLen: 0.07, r: 0.0095, curl: 0.3, stubby: false },
    flaps: 'frill',
  },
}

/** the eye's size per shape (the stage's EyeStyle uses it too) */
export const EYE_SCALE: Record<Variant, number> = { A: SHAPES.A.eye.scale, B: SHAPES.B.eye.scale, C: SHAPES.C.eye.scale }

const FIN_NAMES = new Set(['pecL', 'pecR', 'dorsal', 'anal', 'tail'])
const BODY_NAMES = new Set(['head', 'hump', 'brow', 'body', 'boss', 'jut'])

function bodyParts(s: Shape): Part[] {
  const parts: Part[] = []
  parts.push(ellipsoid('head', s.head.c, s.head.r, 0))
  if (s.hump) parts.push(ellipsoid('hump', s.hump.c, s.hump.r, s.hump.k))
  if (s.brow) for (const side of [1, -1]) parts.push(ellipsoid('brow', [s.brow.c[0], s.brow.c[1], s.brow.c[2] * side], s.brow.r, s.brow.k))
  const B = s.body
  const mid = B.pts[1]!
  let t: Part = tube('body', B.pts, B.r, B.k, [0, -1, 0])
  if (B.wide !== 1) t = squashed(t, mid, [0, 0, 1], B.wide)
  if (B.flat !== 1) t = squashed(t, mid, [0, 1, 0], B.flat)
  parts.push(t)
  const F = s.fins
  parts.push(finPart('pecL', F.pec))
  parts.push(finPart('pecR', F.pec, true))
  parts.push(finPart('dorsal', F.dorsal))
  parts.push(finPart('anal', F.anal))
  parts.push(finPart('tail', F.tail))
  return parts
}

// ── palettes ────────────────────────────────────────────────────────────────
export const REGIONS = ['body', 'belly', 'fin', 'edge', 'spot1', 'spot2'] as const
export type Region = (typeof REGIONS)[number]

export interface PaletteSpec {
  name: string
  colors: Record<Region, Rgb>
  /** the mouth's ink: the lip line, the inside, the throat */
  mouth: [Rgb, Rgb, Rgb]
  rod: string
  /** the lure: its paper colour and its glow */
  lure: string
  glow: string
  tooth: string
  eye: { iris: string; ball: string; rim: [string, string]; lid: string }
  /** the pattern scattered on the body: spots of `colors` (radius range, gap between them, how far round from the top) */
  pattern: { spots: Region[]; r: [number, number]; gap: number; up: number } | null
}

export const PALETTES: Record<Variant, PaletteSpec> = {
  // abyss black-indigo, a violet sheen on the fin edges, a cyan-white lure
  A: {
    name: 'Abismo',
    colors: {
      body: [0x34, 0x2c, 0x52],
      belly: [0x5e, 0x4c, 0x8e],
      fin: [0x42, 0x37, 0x68],
      edge: [0xa8, 0x7c, 0xf0],
      spot1: [0x6a, 0x58, 0xa0],
      spot2: [0xa8, 0x7c, 0xf0],
    },
    mouth: [
      [0x16, 0x0c, 0x22],
      [0x5c, 0x16, 0x3e],
      [0x1a, 0x06, 0x14],
    ],
    rod: '#3c3260',
    lure: '#d8fdff',
    glow: '#4cecff',
    tooth: '#f4f1ea',
    eye: { iris: '#161a28', ball: '#cdd5e6', rim: ['#1a1630', '#9a7ce0'], lid: '#342c52' },
    pattern: null,
  },
  // pastel lilac and bubblegum pink, a few cream spots on the back, a marigold lure
  B: {
    name: 'Chicle',
    colors: {
      body: [0xc6, 0xa6, 0xf0],
      belly: [0xff, 0xa8, 0xcc],
      fin: [0xff, 0x92, 0xc2],
      edge: [0xff, 0xd2, 0xe8],
      spot1: [0xff, 0xf2, 0xf6],
      spot2: [0xff, 0xf2, 0xf6],
    },
    mouth: [
      [0x8a, 0x2c, 0x5a],
      [0xd8, 0x4a, 0x7a],
      [0x6a, 0x14, 0x3a],
    ],
    rod: '#a382dc',
    lure: '#ffd668',
    glow: '#ffa21a',
    tooth: '#fffaf2',
    eye: { iris: '#3a2030', ball: '#ffffff', rim: ['#6a4a9a', '#f6b0d8'], lid: '#c6a6f0' },
    pattern: { spots: ['spot1'], r: [0.05, 0.065], gap: 0.2, up: 0.35 },
  },
  // fiesta: mottled teal with marigold and fuchsia blotches, a turquoise belly, a magenta lure
  C: {
    name: 'Fiesta',
    colors: {
      body: [0x1f, 0x8a, 0x88],
      belly: [0x48, 0xd8, 0xcf],
      fin: [0x17, 0x72, 0x74],
      edge: [0x5e, 0xc4, 0xbc],
      spot1: [0xfb, 0x9a, 0x1a],
      spot2: [0xee, 0x2a, 0x8a],
    },
    mouth: [
      [0x3a, 0x10, 0x2a],
      [0xa8, 0x26, 0x66],
      [0x30, 0x08, 0x1c],
    ],
    rod: '#156262',
    lure: '#ffb0ec',
    glow: '#ff2ad0',
    tooth: '#fff6e4',
    eye: { iris: '#e0a020', ball: '#f6eedc', rim: ['#0e4a48', '#f0b030'], lid: '#1f8a88' },
    pattern: { spots: ['spot1', 'spot2'], r: [0.05, 0.09], gap: 0.12, up: -0.25 },
  },
}

export const linternaPaper = (palette: Variant, tileScale = 1): Paper => ({
  colors: REGIONS.map((r) => PALETTES[palette].colors[r]),
  tileW: TILE_W * tileScale,
  tileH: TILE_H * tileScale,
  vox: VOX,
})

/** The mouth's ink (see inkAt): the lip line where the seam's groove dips under the surface, the inside, the throat. */
export const mouthInk = (palette: Variant): Ink => {
  const [line, inside, throat] = PALETTES[palette].mouth
  return [
    { below: -0.0022, color: line },
    { below: -0.012, color: inside },
    { below: -0.06, color: throat },
  ]
}

// ── bones ───────────────────────────────────────────────────────────────────
/** root (the head and body) · tail1 · tail2 · fin · jaw · the rod's three · the pectorals */
export const BONES = ['root', 'tail1', 'tail2', 'fin', 'jaw', 'rod1', 'rod2', 'rod3', 'pecL', 'pecR'] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 0, 0, 5, 6, 0, 0]
export const HEAD_BONE = 0
export const JAW_BONE = 4
export const ROD_BONES = [5, 6, 7]
const PEC_BONES = [8, 9]
/** where along the rod (its arc, 0…1) each rod bone's pivot sits */
const ROD_AT = [0, 0.34, 0.68]
const SKIN_TAU = 0.03

// ── the mouth's frame ───────────────────────────────────────────────────────
interface MouthFrame {
  H: V3
  d: V3
  n: V3
  curve: number
  /** (u across the mouth's surface, + toward the jaw; v along it from the hinge; w = z) */
  uvw: (p: V3) => [number, number, number]
  at: (v: number, w: number, u: number) => V3
}
const mouthFrame = (s: Shape): MouthFrame => {
  const M = s.mouth
  const H: V3 = [M.hinge[0], M.hinge[1], 0]
  const d: V3 = [Math.cos(M.angle), Math.sin(M.angle), 0]
  const n: V3 = [Math.sin(M.angle), -Math.cos(M.angle), 0]
  return {
    H,
    d,
    n,
    curve: M.curve,
    uvw: (p) => {
      const q = sub(p, H)
      return [dot(q, n) + M.curve * p[2] * p[2], dot(q, d), p[2]]
    },
    at: (v, w, u) => add(add(add(H, d, v), [0, 0, w]), n, u - M.curve * w * w),
  }
}

/** a polar table round the cavity's centre in the mouth's surface (N angles, from +d toward +z) */
const POLAR = 96
const polarAt = (tab: Float64Array, phi: number) => {
  const f = (((phi / (2 * Math.PI)) % 1) + 1) % 1
  const x = f * POLAR
  const i = Math.floor(x) % POLAR
  const k = x - Math.floor(x)
  return tab[i]! * (1 - k) + tab[(i + 1) % POLAR]! * k
}

// ── geometry helpers ────────────────────────────────────────────────────────
interface MeshBuf {
  pos: number[]
  idx: number[]
  /** per vertex: which bone(s), as a weight function's input (arc fraction, or a fixed bone) */
  tag: number[]
}

/** A tube through `pts` (resampled smooth), radius `r0` → `r1`, `sides` round; each vertex tagged with its arc fraction
 * (or `fixed` if given). Capped at the far end with a point, the near end left open (it's buried). */
function tubeInto(buf: MeshBuf, pts: V3[], r0: number, r1: number, sides: number, steps: number, fixed: number | null, tipRound = false) {
  // Catmull-Rom through the points
  const P = (i: number) => pts[Math.min(pts.length - 1, Math.max(0, i))]!
  const samples: V3[] = []
  const segs = pts.length - 1
  for (let i = 0; i <= steps; i++) {
    const g = (i / steps) * segs
    const j = Math.min(segs - 1, Math.floor(g))
    const t = g - j
    const p0 = P(j - 1)
    const p1 = P(j)
    const p2 = P(j + 1)
    const p3 = P(j + 2)
    const c = (k: number) => 0.5 * (2 * p1[k]! + (-p0[k]! + p2[k]!) * t + (2 * p0[k]! - 5 * p1[k]! + 4 * p2[k]! - p3[k]!) * t * t + (-p0[k]! + 3 * p1[k]! - 3 * p2[k]! + p3[k]!) * t * t * t)
    samples.push([c(0), c(1), c(2)])
  }
  const arc = [0]
  for (let i = 1; i < samples.length; i++) arc.push(arc[i - 1]! + len(sub(samples[i]!, samples[i - 1]!)))
  const total = arc[arc.length - 1]! || 1
  let ref: V3 = [0, 0, 1]
  const base = buf.pos.length / 3
  samples.forEach((p, i) => {
    const tdir = norm(sub(samples[Math.min(samples.length - 1, i + 1)]!, samples[Math.max(0, i - 1)]!))
    const a = norm(tangent(ref, tdir))
    ref = a
    const b = cross(tdir, a)
    const f = arc[i]! / total
    const r = tipRound ? (r0 + (r1 - r0) * f) * Math.sqrt(Math.max(0, 1 - smooth(0.85, 1, f) ** 2)) : r0 + (r1 - r0) * f
    for (let j = 0; j < sides; j++) {
      const th = (j / sides) * Math.PI * 2
      const q = add(add(p, a, Math.cos(th) * r), b, Math.sin(th) * r)
      buf.pos.push(...q)
      buf.tag.push(fixed ?? f)
    }
  })
  const n = samples.length
  for (let i = 0; i < n - 1; i++)
    for (let j = 0; j < sides; j++) {
      const a0 = base + i * sides + j
      const a1 = base + i * sides + ((j + 1) % sides)
      const b0 = a0 + sides
      const b1 = a1 + sides
      buf.idx.push(a0, a1, b0, b0, a1, b1)
    }
  // the tip: a point (or the last ring's centre)
  const last = samples[n - 1]!
  const tipDir = norm(sub(last, samples[n - 2]!))
  const tip = add(last, tipDir, tipRound ? 0 : r1 * 0.6)
  const ti = buf.pos.length / 3
  buf.pos.push(...tip)
  buf.tag.push(fixed ?? 1)
  for (let j = 0; j < sides; j++) buf.idx.push(base + (n - 1) * sides + j, base + (n - 1) * sides + ((j + 1) % sides), ti)
  return { tip: last, dir: tipDir, total }
}

/** a small round knob (an icosphere-ish lathe) */
function ballInto(buf: MeshBuf, c: V3, r: number, fixed: number) {
  const rows = 6
  const cols = 8
  const base = buf.pos.length / 3
  for (let i = 0; i <= rows; i++) {
    const th = (i / rows) * Math.PI
    for (let j = 0; j < cols; j++) {
      const ph = (j / cols) * Math.PI * 2
      buf.pos.push(c[0] + r * Math.sin(th) * Math.cos(ph), c[1] + r * Math.cos(th), c[2] + r * Math.sin(th) * Math.sin(ph))
      buf.tag.push(fixed)
    }
  }
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < cols; j++) {
      const a0 = base + i * cols + j
      const a1 = base + i * cols + ((j + 1) % cols)
      buf.idx.push(a0, a0 + cols, a1, a1, a0 + cols, a1 + cols)
    }
}

function toGeometry(buf: MeshBuf, weights: (tag: number) => Float64Array) {
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3))
  geo.setIndex(buf.idx)
  geo.computeVertexNormals()
  const count = buf.tag.length
  const idx = new Uint16Array(count * 4)
  const wt = new Float32Array(count * 4)
  const order = BONES.map((_, i) => i)
  for (let v = 0; v < count; v++) {
    const w = weights(buf.tag[v]!)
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
  return geo
}

const only = (b: number) => {
  const w = new Float64Array(BONES.length)
  w[b] = 1
  return w
}

/** The four biggest weights, renormalised, as skinIndex / skinWeight. */
function addSkin(geo: THREE.BufferGeometry, weights: (p: V3) => Float64Array) {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const idx = new Uint16Array(pos.count * 4)
  const wt = new Float32Array(pos.count * 4)
  const order = BONES.map((_, i) => i)
  for (let v = 0; v < pos.count; v++) {
    const w = weights([pos.getX(v), pos.getY(v), pos.getZ(v)])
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

// ── assemble ────────────────────────────────────────────────────────────────
export interface Linterna {
  /** the head and body (all but the lower jaw), skinned to BONES; `ink` for the mouth */
  body: THREE.BufferGeometry
  /** the lower jaw, a solid of its own on the jaw bone; `ink` */
  jaw: THREE.BufferGeometry
  /** the fangs, one mesh: upper ones on the root, lower on the jaw */
  teeth: THREE.BufferGeometry
  /** the rod (and C's spines), on the rod bones */
  rod: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  flaps: Flap[][]
  pivots: V3[]
  /** the lure: its centre (rest pose, at the rod's tip) and radius */
  lure: { p: V3; r: number; dir: V3 }
  /** the mouth (rest pose): the cavity's centre, the direction it opens toward at EAT_GAPE, and the hinge */
  mouth: { c: V3; open: V3; hinge: V3 }
  counts: { fangs: number; short: number; buried: number; narrow: number }
}

function bounds(parts: Part[], pad: number): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, p.bc[i]! - p.br - pad)
      max[i] = Math.max(max[i]!, p.bc[i]! + p.br + pad)
    }
  return { min, max }
}

/** the eat clip's widest gape (rad, ≈ 75°) */
export const EAT_GAPE = 1.3

export function buildLinterna(variant: Variant, palette: Variant, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null = null): Linterna {
  const s = SHAPES[variant]
  const pal = PALETTES[palette]
  const M = s.mouth
  const mf = mouthFrame(s)
  const parts0 = bodyParts(s)
  const plain0 = fieldOf(parts0)

  // the rod's root: where its ray meets the forehead; a boss there, blended in, for it to grow from
  const rodHit = hitSurface(plain0, s.rod.at, norm(s.rod.dir))
  const boss = ellipsoid('boss', add(rodHit.p, rodHit.n, -s.rod.boss * 0.35), [s.rod.boss, s.rod.boss, s.rod.boss], 0.04)
  const parts = [...parts0, boss]
  const F = fieldOf(parts)

  // ── the mouth's section, its cavity and the jaw's jut
  const inside = (v: number, w: number, f: Field) => f(...mf.at(v, w, 0)) < 0
  let vlo = -1
  let vhi = -1
  for (let v = 0; v < 1.6; v += 0.003)
    if (inside(v, 0, F)) {
      if (vlo < 0) vlo = v
      vhi = v
    }
  if (vlo < 0) throw new Error('linterna: the mouth surface misses the head')
  const vc = (vlo + vhi) / 2
  const radial = (f: Field) => {
    const tab = new Float64Array(POLAR)
    for (let i = 0; i < POLAR; i++) {
      const phi = (i / POLAR) * 2 * Math.PI
      const cv = Math.cos(phi)
      const sw = Math.sin(phi)
      let rho = 0
      for (let r = 0; r < 1.4; r += 0.003) {
        const v = vc + r * cv
        if (v < 0 || !inside(v, r * sw, f)) break
        rho = r
      }
      tab[i] = rho
    }
    return tab
  }
  const rhoHead = radial(F)
  const halfV = (vhi - vlo) / 2
  const halfW = polarAt(rhoHead, Math.PI / 2)
  const J = M.jut
  const jutC = mf.at(vc + J.grow, 0, J.thick * 0.35)
  const jut = ellipsoid('jut', jutC, [halfV + J.grow, J.thick, halfW + J.grow], 0.05, [mf.d, mf.n, [0, 0, 1]])
  const Fj: Field = (x, y, z) => smin(F(x, y, z), jut.dist(x, y, z), jut.k)
  const rhoJaw = radial(Fj)
  const rhoCav = rhoHead.map((r) => Math.max(0, r - M.lip))
  const cav = (p: V3) => {
    const [u, v, w] = mf.uvw(p)
    const dv = v - vc
    const rho = Math.hypot(dv, w)
    const rc = polarAt(rhoCav, Math.atan2(w, dv))
    if (rc < 0.01) return 1
    const D = u > 0 ? M.cavity.jaw : M.cavity.head
    return (Math.hypot(rho / rc, u / D) - 1) * Math.min(rc, D)
  }
  // jaw region: u > 0 and v > 0 (negative inside)
  const R = (p: V3) => {
    const [u, v] = mf.uvw(p)
    return Math.max(-u, -v)
  }

  // ── eyes and their sockets (on the head, never the jaw)
  const E = s.eye
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const { p, n } = hitSurface(F, [E.at[0], E.at[1], E.at[2] * side], norm([E.dir[0], E.dir[1], E.dir[2] * side]))
    const nt = norm(add(n, [E.turn, 0, 0]))
    return { p: add(p, n, -0.03 * E.scale), n: nt, up: [0, 1, 0], fwd: [1, 0, 0] }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, 0.065 * E.scale), r: 0.08 * E.scale }))
  const withSockets: Field = (x, y, z) => {
    let d = F(x, y, z)
    for (const sk of sockets) d = -smin(-d, Math.hypot(x - sk.c[0], y - sk.c[1], z - sk.c[2]) - sk.r, 0.02)
    return d
  }

  const kf = M.fillet
  const headF: Field = (x, y, z) => {
    const p: V3 = [x, y, z]
    const d = smax(withSockets(x, y, z), -R(p), kf)
    return smax(d, -cav(p), 0.02)
  }
  const jawF: Field = (x, y, z) => {
    const p: V3 = [x, y, z]
    const r = R(p)
    if (r > 0.06) return Math.max(r, 0.06)
    const d = smax(Fj(x, y, z), r, kf)
    return smax(d, -cav(p), 0.02)
  }

  // ── mesh
  const b = bounds([...parts, jut], 0.03)
  const body0 = surfaceNets(headF, b.min, b.max, MESH_H)
  const jaw0 = surfaceNets(jawF, b.min, b.max, MESH_H)

  /** near the mouth: on the seam's groove, the cut faces, the cavity */
  const nearMouth = (p: V3) => {
    const [u, v] = mf.uvw(p)
    return (Math.abs(u) < 0.03 && v > -0.03) || (Math.abs(v) < 0.03 && u > -0.03) || cav(p) < 0.03
  }
  const inkAt = (p: V3, base: Field) => (nearMouth(p) ? base(...p) : 1)

  // ── skin
  const S = s.spine
  const knots: [number, number][] = [
    [HEAD_BONE, S.t1 + 0.08],
    [1, S.t1 - 0.03],
    [2, S.t2 - 0.03],
    [3, S.fin - 0.02],
  ]
  const pecL = parts.find((q) => q.name === 'pecL')!
  const pecR = parts.find((q) => q.name === 'pecR')!
  const others = parts.filter((q) => q !== pecL && q !== pecR)
  const w = new Float64Array(BONES.length)
  const weights = (p: V3): Float64Array => {
    const dO = Math.min(...others.map((q) => q.dist(...p)))
    const dL = pecL.dist(...p)
    const dR = pecR.dist(...p)
    const m = Math.min(dO, dL, dR)
    const eO = Math.exp(-(dO - m) / SKIN_TAU)
    const eL = Math.exp(-(dL - m) / SKIN_TAU)
    const eR = Math.exp(-(dR - m) / SKIN_TAU)
    const sum = eO + eL + eR
    w.fill(0)
    const sw = eO / sum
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
    w[PEC_BONES[0]!] = eL / sum
    w[PEC_BONES[1]!] = eR / sum
    return Float64Array.from(w)
  }

  const dress = (geo: THREE.BufferGeometry, base: Field, wf: (p: V3) => Float64Array) => {
    const pos = geo.attributes.position as THREE.BufferAttribute
    const ink = new Float32Array(pos.count)
    const lock = new Uint8Array(pos.count)
    for (let i = 0; i < pos.count; i++) {
      const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
      ink[i] = inkAt(p, base)
      const [u, v] = mf.uvw(p)
      // the seams stay exactly where both pieces have them, so shut they meet
      const fb = base(...p)
      lock[i] = fb > -0.025 && ((Math.abs(u) < 0.016 && v > -0.02) || (Math.abs(v) < 0.016 && u > -0.02)) ? 1 : 0
    }
    geo.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
    addSkin(geo, wf)
    return lock
  }
  const lock = dress(body0, F, weights)
  const jawLock = dress(jaw0, Fj, () => only(JAW_BONE))

  // ── fangs
  const teethBuf: MeshBuf = { pos: [], idx: [], tag: [] }
  let fangCount = 0
  const DEBUG = { short: 0, buried: 0, narrow: 0 }
  const FG = s.fangs
  const inward = (v: number, w: number): V3 => norm(add(mul(mf.d, vc - v), [0, 0, -w]))
  const fang = (root: V3, dir: V3, inn: V3, length: number, own: Field, other: Field, bone: number, k: number) => {
    // shortened until it clears the other jaw shut (and leaves its own)
    const r = FG.r * (FG.stubby ? 1 : 0.85 + 0.3 * k)
    const curve = (L: number, t: number) => add(add(root, dir, L * t), inn, L * FG.curl * t * t)
    const rAt = (t: number) => (FG.stubby ? r : r * (1 - 0.88 * t))
    let L = length
    for (let tries = 0; tries < 8; tries++) {
      let ok = true
      for (let i = 2; i <= 10; i++) {
        const t = i / 10
        const q = curve(L, t)
        const clear = other(...q) > rAt(t) + 0.004
        if (!clear) {
          ok = false
          break
        }
      }
      if (ok) break
      L *= 0.85
    }
    if (L < length * 0.45) return void (DEBUG.short++)
    if (own(...curve(L, 1)) < 0.004) return void (DEBUG.buried++)
    const pts: V3[] = [0, 0.33, 0.66, 1].map((t) => curve(L, t))
    tubeInto(teethBuf, [add(root, dir, -0.02), ...pts], r, FG.stubby ? r * 0.85 : r * 0.12, 6, 7, bone, FG.stubby)
    fangCount++
  }
  const spreadAt = (i: number, n: number, spread: number) => (n === 1 ? 0 : -spread + (2 * spread * i) / (n - 1))
  // on the jutting rim, standing in front of the upper lip
  for (let i = 0; i < FG.ledge; i++) {
    const phi = spreadAt(i, FG.ledge, FG.spread)
    const rh = polarAt(rhoHead, phi)
    const rj = polarAt(rhoJaw, phi)
    if (rj - rh < 0.018) {
      DEBUG.narrow++
      continue
    }
    const rho = rh + 0.6 * (rj - rh)
    const v = vc + rho * Math.cos(phi)
    const ww = rho * Math.sin(phi)
    const out = mul(inward(v, ww), -1)
    const root = mf.at(v, ww, 0.012)
    const dir = norm(add(mul(mf.n, -1), out, 0.15))
    fang(root, dir, inward(v, ww), FG.ledgeLen * (0.8 + 0.35 * hash(i, 3, 1, 5)), jawF, headF, JAW_BONE, hash(i, 4, 1, 5))
  }
  // round the bowls' edges: the lower row stands up out of the jaw's bowl, the upper hangs from the head's
  for (const [n, upper] of [
    [FG.lower, false],
    [FG.upper, true],
  ] as const)
    for (let i = 0; i < n; i++) {
      const phi = spreadAt(i, n, FG.spread * 1.05) + (upper ? 0.04 : -0.04)
      const rc = polarAt(rhoCav, phi)
      if (rc < 0.04) continue
      const sR = 0.93
      const rho = rc * sR
      const v = vc + rho * Math.cos(phi)
      const ww = rho * Math.sin(phi)
      const D = upper ? M.cavity.head : M.cavity.jaw
      const wall = D * Math.sqrt(1 - sR * sR)
      const root = mf.at(v, ww, upper ? -(wall + 0.012) : wall + 0.012)
      const inn = inward(v, ww)
      const dir = norm(add(mul(mf.n, upper ? 1 : -1), inn, 0.25))
      const k = hash(i, upper ? 7 : 8, 2, 5)
      fang(root, dir, inn, FG.len * (0.75 + 0.4 * k), upper ? headF : jawF, upper ? jawF : headF, upper ? HEAD_BONE : JAW_BONE, k)
    }
  const teeth = toGeometry(teethBuf, (b) => only(b))

  // ── the rod (and spines)
  const rodBuf: MeshBuf = { pos: [], idx: [], tag: [] }
  const rodRoot = rodHit.p
  const rodPts: V3[] = [add(rodRoot, rodHit.n, -0.03), ...s.rod.pts.map(([x, y]) => add(rodRoot, [x, y, 0]))]
  const rodEnd = tubeInto(rodBuf, rodPts, s.rod.r[0], s.rod.r[1], 8, 30, null)
  for (const sp of s.rod.spines) {
    const h = hitSurface(F, add(sp.at, [0, -0.15, 0]), [0, 1, 0])
    const pts: V3[] = [add(h.p, [0, -0.03, 0]), ...sp.pts.map(([x, y]) => add(h.p, [x, y, 0]))]
    const e = tubeInto(rodBuf, pts, sp.r, sp.r * 0.6, 6, 10, -1)
    ballInto(rodBuf, e.tip, sp.r * 1.5, -1)
  }
  const rodWeights = (tag: number) => {
    const ww = new Float64Array(BONES.length)
    if (tag < 0) {
      ww[HEAD_BONE] = 1
      return ww
    }
    // (the buried start belongs to the head)
    const a = tag
    const w1 = 1 - smooth(0.2, 0.44, a)
    const w3 = smooth(0.56, 0.8, a)
    ww[ROD_BONES[0]!] = w1
    ww[ROD_BONES[2]!] = w3
    ww[ROD_BONES[1]!] = Math.max(0, 1 - w1 - w3)
    return ww
  }
  const rod = toGeometry(rodBuf, rodWeights)
  // rod pivots along its arc
  const arcPoint = (f: number): V3 => {
    const cum = [0]
    for (let i = 1; i < rodPts.length; i++) cum.push(cum[i - 1]! + len(sub(rodPts[i]!, rodPts[i - 1]!)))
    const target = f * cum[cum.length - 1]!
    for (let i = 1; i < rodPts.length; i++)
      if (cum[i]! >= target) {
        const k = (target - cum[i - 1]!) / (cum[i]! - cum[i - 1]! || 1)
        return add(rodPts[i - 1]!, sub(rodPts[i]!, rodPts[i - 1]!), k)
      }
    return rodPts[rodPts.length - 1]!
  }
  const lure = { p: add(rodEnd.tip, rodEnd.dir, s.rod.lure * 0.85), r: s.rod.lure, dir: rodEnd.dir }

  // ── paint
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  // the pattern: spots scattered on the meshed surface (so it fits any shape)
  const spots: { c: V3; r: number; color: Region }[] = []
  if (pal.pattern) {
    const P = pal.pattern
    const pos = body0.attributes.position as THREE.BufferAttribute
    const nrm = body0.attributes.normal as THREE.BufferAttribute
    const rand = seeded(variant.charCodeAt(0) * 31 + palette.charCodeAt(0))
    const order = Array.from({ length: pos.count }, (_, i) => i)
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1))
      ;[order[i], order[j]] = [order[j]!, order[i]!]
    }
    for (const i of order) {
      const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
      if (nrm.getY(i) < P.up) continue
      if (F(...p) < -0.004) continue
      const [u, v] = mf.uvw(p)
      if (Math.abs(u) < 0.06 && v > -0.04) continue
      if (eyes.some((e) => len(sub(e.p, p)) < 0.13 * E.scale + 0.06)) continue
      if (len(sub(p, rodRoot)) < s.rod.boss + 0.05) continue
      let near: Part | null = null
      let bd = Infinity
      for (const q of parts) {
        const dd = q.dist(...p)
        if (dd < bd) {
          bd = dd
          near = q
        }
      }
      if (!near || !BODY_NAMES.has(near.name)) continue
      const r = P.r[0] + (P.r[1] - P.r[0]) * rand()
      if (spots.some((q) => len(sub(q.c, p)) < q.r + r + P.gap * 0.5)) continue
      // the colour its nearest neighbours have least
      const counts = P.spots.map((c) => spots.filter((q) => q.color === c && len(sub(q.c, p)) < 0.4).length)
      const color = P.spots[counts.indexOf(Math.min(...counts))]!
      spots.push({ c: p, r, color })
    }
  }
  const tiles = paintTiles(parts, jut, F, R, b.min, dims, spots)

  // ── flaps
  const flaps: Flap[][] = BONES.map(() => [])
  const regionOfP = (p: V3) => regionAtGrid(tiles, p)
  if (s.flaps === 'fins') {
    const tail = parts.find((q) => q.name === 'tail')!
    const dorsal = parts.find((q) => q.name === 'dorsal')!
    const info: PartInfo = { t: 0, a: 0, r: 0 }
    const list = outlineFlaps(
      body0,
      { ...flapSettings, density: flapSettings.density * 0.7 },
      (p) => {
        const onT = tail.dist(...p) < 0.006
        const onD = dorsal.dist(...p) < 0.006
        if (!onT && !onD) return null
        ;(onT ? tail : dorsal).info(...p, info)
        if (info.r > 0.03 || info.t < 0.4) return null
        return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < 0.45 ? pal.colors[regionOfP(p)] : null
      },
      (p) => norm(sub(p, s.spine.root)),
      23,
    )
    for (const f of list) flaps[dominant(weights(f.p))]!.push(f)
  } else if (s.flaps === 'frill') {
    // the goosefish's fringe of skin flaps: along the jaw's outer edge, and the head's rim round the sides
    const jawList = outlineFlaps(
      jaw0,
      { ...flapSettings, density: flapSettings.density * 2.2, lift: flapSettings.lift + 0.15 },
      (p) => {
        const [u] = mf.uvw(p)
        if (u > 0.07 || Fj(...p) < -0.004) return null
        return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 11) < 0.75 ? pal.colors[regionOfP(p)] : null
      },
      (p) => norm([p[0] - mf.H[0], -0.6, p[2]]),
      29,
    )
    flaps[JAW_BONE]!.push(...jawList)
    const headPart = parts.find((q) => q.name === 'head')!
    const headList = outlineFlaps(
      body0,
      { ...flapSettings, density: flapSettings.density * 1.4, lift: flapSettings.lift + 0.1 },
      (p) => {
        const g = gradient(F, ...p)
        if (Math.abs(g[1]) > 0.4 || p[0] > mf.H[0] - 0.04 || p[0] < -0.45) return null
        if (headPart.dist(...p) > 0.01 && parts.find((q) => q.name === 'body')!.dist(...p) > 0.01) return null
        if (pecL.dist(...p) < 0.03 || pecR.dist(...p) < 0.03) return null
        return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 13) < 0.55 ? pal.colors[regionOfP(p)] : null
      },
      (p) => norm([0, -0.5, Math.sign(p[2])]),
      31,
    )
    for (const f of headList) flaps[dominant(weights(f.p))]!.push(f)
  }

  // ── pivots
  const axisY = (x: number) => {
    const P = s.body.pts
    for (let i = 1; i < P.length; i++) if (x >= P[i]![0]) return P[i - 1]![1] + ((P[i]![1] - P[i - 1]![1]) * (x - P[i - 1]![0])) / (P[i]![0] - P[i - 1]![0] || 1)
    return P[P.length - 1]![1]
  }
  const pecO = (side: number): V3 => [s.fins.pec.o[0], s.fins.pec.o[1], s.fins.pec.o[2] * side]
  const pivots: V3[] = [
    S.root,
    [S.t1, axisY(S.t1), 0],
    [S.t2, axisY(S.t2), 0],
    [S.fin, axisY(S.fin), 0],
    mf.H,
    ...ROD_AT.map(arcPoint),
    pecO(1),
    pecO(-1),
  ]

  // the mouth: its middle (rest) and the way it faces when open wide (d turned down by half the gape)
  const mouthC = mf.at(vc, 0, 0)
  const half = -EAT_GAPE / 2
  const open: V3 = [mf.d[0] * Math.cos(half) - mf.d[1] * Math.sin(half), mf.d[0] * Math.sin(half) + mf.d[1] * Math.cos(half), 0]

  const body = simplify ? simplifyMesh(body0, simplify, lock) : body0
  const jaw = simplify ? simplifyMesh(jaw0, simplify, jawLock) : jaw0
  return { body, jaw, teeth, rod, tiles, eyes, flaps, pivots, lure, mouth: { c: mouthC, open, hinge: mf.H }, counts: { fangs: fangCount, ...DEBUG } }
}

// ── paint ───────────────────────────────────────────────────────────────────
/** a fin's edge band (model units in from the outline) and how far up its reach its root stays body-coloured */
const EDGE = 0.034
const FIN_ROOT = 0.16

function paintTiles(parts: Part[], jut: Part, F: Field, R: (p: V3) => number, min: V3, dims: V3, spots: { c: V3; r: number; color: Region }[]): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  const all = [...parts, jut]
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        let best = VOX * 3
        let part: Part | null = null
        for (const q of all) {
          if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > best) continue
          const d = q.dist(...p)
          if (d < best) {
            best = d
            part = q
          }
        }
        if (!part) continue
        let region: Region = 'body'
        if (FIN_NAMES.has(part.name)) {
          part.info(...p, info)
          const root = part.name === 'tail' ? 0.08 : FIN_ROOT
          if (info.t < root) region = 'body'
          else region = info.r < EDGE ? 'edge' : 'fin'
        } else if (part.name === 'jut' || R(p) < 0) region = 'belly'
        else {
          const g = gradient(F, ...p)
          const jit = (hash(i, j, k, 3) - 0.5) * 0.12
          if (g[1] < -0.55 + jit) region = 'belly'
        }
        if (region === 'body') for (const sp of spots) if (Math.hypot(p[0] - sp.c[0], p[1] - sp.c[1], p[2] - sp.c[2]) < sp.r) region = sp.color
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(region)
      }
  return { data, min, dims }
}

function regionAtGrid(tiles: Tiles, p: V3): Region {
  const [ni, nj, nk] = tiles.dims
  const i = Math.min(ni - 1, Math.max(0, Math.floor((p[0] - tiles.min[0]) / VOX)))
  const j = Math.min(nj - 1, Math.max(0, Math.floor((p[1] - tiles.min[1]) / VOX)))
  const k = Math.min(nk - 1, Math.max(0, Math.floor((p[2] - tiles.min[2]) / VOX)))
  return REGIONS[tiles.data[i + ni * (j + nj * k)]!]!
}

// ── pose ────────────────────────────────────────────────────────────────────
type Three = [number, number, number]
export interface LinternaPose {
  /** the whole fish: bob (up), forward push (along its own x), pitch (+ = nose up), roll, yaw */
  bob: number
  fwd: number
  pitch: number
  roll: number
  yaw: number
  /** the tail's side turns: tail1, tail2, the fin (+ = toward its left) */
  tail: Three
  /** the jaw's opening (rad) */
  jaw: number
  /** the pectorals' paddle (rad, + = the trailing edge out) */
  pecL: number
  pecR: number
  /** the rod's bends at each bone: pitch (+ = the tip up and back) and yaw (+ = toward its left) */
  rod: Three
  rodYaw: Three
  /** the lure's brightness (1 = rest) */
  glow: number
  /** where the eyes look (−1…1 across, up) */
  look: [number, number]
}

/** A rest pose for screenshots: hanging nose a little up, the tail a touch curved. */
export const FROZEN: LinternaPose = {
  bob: 0,
  fwd: 0,
  pitch: 0.08,
  roll: 0,
  yaw: 0,
  tail: [0, 0.04, 0.08],
  jaw: 0,
  pecL: 0,
  pecR: 0,
  rod: [0, 0, 0],
  rodYaw: [0, 0, 0],
  glow: 1,
  look: [0, 0],
}

/** How much of each motion (1 = as designed) and the rate. The animation panel's sliders. */
export interface LinternaAmount {
  tail: number
  fins: number
  rod: number
  glow: number
  jaw: number
  body: number
  rate: number
}
export const LINTERNA_AMOUNT: LinternaAmount = { tail: 1, fins: 1, rod: 1, glow: 1, jaw: 1, body: 1, rate: 1 }

/** a keyed value: [time, value] pairs, eased between them, held before the first and after the last */
const keyed = (tab: [number, number][], t: number) => {
  if (t <= tab[0]![0]) return tab[0]![1]
  for (let i = 1; i < tab.length; i++) {
    const [t1, v1] = tab[i]!
    const [t0, v0] = tab[i - 1]!
    if (t <= t1) {
      const k = (t - t0) / (t1 - t0 || 1)
      return v0 + (v1 - v0) * k * k * (3 - 2 * k)
    }
  }
  return tab[tab.length - 1]![1]
}
const three = (f: (i: number) => number) => [0, 1, 2].map(f) as Three

/** one tail beat (s) */
const BEAT = 1.9

/** Swimming in place: the tail sculling slowly (a wave widening to the fin), the pectorals paddling in turn, the rod
 * bobbing behind the motion, the body hanging nose a little up. */
export function swimPose(t: number, a: LinternaAmount = LINTERNA_AMOUNT): LinternaPose {
  const ph = (2 * Math.PI * t * a.rate) / BEAT
  return {
    ...FROZEN,
    bob: a.body * 0.03 * Math.sin(ph),
    pitch: 0.1 + a.body * 0.03 * Math.sin(ph * 0.5 + 0.4),
    yaw: -a.body * 0.04 * Math.sin(ph),
    tail: three((i) => a.tail * [0.1, 0.22, 0.38][i]! * Math.sin(ph - 0.9 * i)),
    pecL: a.fins * 0.32 * Math.sin(ph + 0.4),
    pecR: a.fins * 0.32 * Math.sin(ph + 0.4 + Math.PI),
    rod: three((i) => a.rod * [0.05, 0.08, 0.1][i]! * Math.sin(ph + 1.2 - 0.6 * i)),
    jaw: a.jaw * 0.02 * (0.5 + 0.5 * Math.sin(ph)),
    glow: 1 + a.glow * 0.08 * Math.sin(ph * 0.7),
  }
}

/** Hovering: the lure sways in a slow figure eight and its glow pulses, the eyes look round, a lazy scull. */
export function idlePose(t: number, a: LinternaAmount = LINTERNA_AMOUNT): LinternaPose {
  const T = t * a.rate
  const w = (2 * Math.PI * T) / 4.5
  const u = T % 7
  return {
    ...FROZEN,
    bob: a.body * 0.035 * Math.sin((2 * Math.PI * T) / 4.2),
    pitch: 0.12 + a.body * 0.025 * Math.sin((2 * Math.PI * T) / 5.3),
    roll: a.body * 0.03 * Math.sin((2 * Math.PI * T) / 6.1),
    tail: three((i) => a.tail * [0.03, 0.07, 0.13][i]! * Math.sin((2 * Math.PI * T) / 3.2 - 0.9 * i)),
    pecL: a.fins * 0.15 * Math.sin((2 * Math.PI * T) / 2.6),
    pecR: a.fins * 0.15 * Math.sin((2 * Math.PI * T) / 2.6 + 1.3),
    // the tip draws an 8: the root swings side to side once while the rod nods twice
    rodYaw: [a.rod * 0.2 * Math.sin(w), 0, a.rod * 0.08 * Math.sin(w - 0.5)],
    rod: [0, a.rod * 0.12 * Math.sin(2 * w), a.rod * 0.08 * Math.sin(2 * w - 0.6)],
    glow: 1 + a.glow * 0.3 * Math.sin((2 * Math.PI * T) / 2.4),
    jaw: a.jaw * 0.03 * (0.5 + 0.5 * Math.sin((2 * Math.PI * T) / 3.3)),
    // the eyes dart: ahead, to its left, to its right, up, ahead
    look: [
      keyed(
        [
          [0, 0],
          [0.9, 0],
          [1.05, 0.85],
          [2.3, 0.85],
          [2.45, -0.8],
          [3.8, -0.8],
          [3.95, 0],
          [7, 0],
        ],
        u,
      ),
      keyed(
        [
          [0, 0],
          [4.6, 0],
          [4.75, 0.7],
          [5.8, 0.7],
          [5.95, 0],
          [7, 0],
        ],
        u,
      ),
    ],
  }
}

/** one meal (s) */
const EAT = 6
/** The eat clip's timing, for the stage: the shrimp drifts in to the lure until `snap`, is sucked in, and is gone at
 * `gone`; `open` is the widest moment (for screenshots). */
export const EAT_SHRIMP = { period: EAT, snap: 1.55, gone: 1.95, open: 1.8 }

/**
 * Eating: the rod lowers until the lure dangles in front of the mouth while a paper shrimp drifts in to it (–1.4 s);
 * the jaw snaps WIDE open (≈75°) with a little lunge (1.55–1.72 s), the shrimp is gulped, the jaw shuts (–2 s), three
 * chews, and the rod rises back up.
 */
export function eatPose(t: number, a: LinternaAmount = LINTERNA_AMOUNT): LinternaPose {
  const u = (t * a.rate) % EAT
  const base = idlePose(t, { ...a, rod: a.rod * 0.2, glow: a.glow * 0.5 })
  const dangle = keyed(
    [
      [0, 0],
      [1.3, 1],
      [1.6, 1],
      [1.8, 0.6],
      [3.8, 0.6],
      [4.9, 0],
    ],
    u,
  )
  const open = keyed(
    [
      [0, 0],
      [1.55, 0],
      [1.72, 1],
      [1.86, 1],
      [2.02, 0],
      [2.35, 0.13],
      [2.6, 0],
      [2.9, 0.13],
      [3.15, 0],
      [3.45, 0.12],
      [3.7, 0],
    ],
    u,
  )
  const lunge = keyed(
    [
      [0, 0],
      [1.5, -0.01],
      [1.7, 1],
      [2.1, 0.6],
      [3.2, 0],
    ],
    u,
  )
  return {
    ...base,
    fwd: a.body * 0.06 * lunge,
    pitch: base.pitch + a.body * 0.05 * lunge,
    rod: [base.rod[0] - a.rod * 0.55 * dangle, base.rod[1] - a.rod * 0.6 * dangle, base.rod[2] - a.rod * 0.5 * dangle],
    jaw: a.jaw * EAT_GAPE * open,
    glow: base.glow + a.glow * 0.35 * dangle,
    look: [0, -0.4 * dangle],
  }
}

/** one flash (s) */
const FLASH = 4

/** The lure flash: the glow brightens and flickers while the rod whips the lure round in two quick circles to attract,
 * the body pivoting after it. */
export function flashPose(t: number, a: LinternaAmount = LINTERNA_AMOUNT): LinternaPose {
  const u = (t * a.rate) % FLASH
  const base = idlePose(t, { ...a, rod: 0, glow: 0 })
  const env = smooth(0.3, 0.6, u) * (1 - smooth(2.5, 3.1, u))
  const psi = (2 * Math.PI * 2 * Math.max(0, u - 0.55)) / 1.9
  const flicker = 0.6 + 0.4 * Math.abs(Math.sin(37 * u) * Math.sin(23 * u + 1))
  return {
    ...base,
    rodYaw: [a.rod * 0.12 * env * Math.sin(psi + 0.5), a.rod * 0.45 * env * Math.sin(psi), a.rod * 0.3 * env * Math.sin(psi - 0.6)],
    rod: [a.rod * 0.08 * env * Math.cos(psi + 0.5), a.rod * 0.35 * env * Math.cos(psi), a.rod * 0.25 * env * Math.cos(psi - 0.6)],
    yaw: a.body * 0.3 * env * Math.sin(psi - 1.3),
    roll: a.body * 0.08 * env * Math.sin(psi - 1.6),
    tail: three((i) => base.tail[i]! - a.tail * [0.08, 0.16, 0.26][i]! * env * Math.sin(psi - 2 - 0.6 * i)),
    glow: 1 + a.glow * env * 1.6 * flicker,
    look: [0.8 * env * Math.sin(psi - 0.4), 0.3 * env * Math.cos(psi - 0.4)],
  }
}

/** Sets the rig's bones (in BONES order) to a pose; `pivots` are the model's. */
export function applyPose(bones: THREE.Bone[], pose: LinternaPose, pivots: V3[]) {
  const rest = (i: number): V3 => {
    const p = BONE_PARENT[i]!
    const a = pivots[i]!
    const b: V3 = p < 0 ? [0, 0, 0] : pivots[p]!
    return sub(a, b)
  }
  const root = bones[0]!
  const r0 = rest(0)
  root.rotation.set(pose.roll, pose.yaw, pose.pitch, 'YZX')
  // the push forward along the fish's own heading
  root.position.set(r0[0] + pose.fwd * Math.cos(pose.yaw) * Math.cos(pose.pitch), r0[1] + pose.bob + pose.fwd * Math.sin(pose.pitch), r0[2] - pose.fwd * Math.sin(pose.yaw))
  ;[1, 2, 3].forEach((b, i) => {
    bones[b]!.position.set(...rest(b))
    bones[b]!.rotation.set(0, pose.tail[i]!, 0)
  })
  bones[JAW_BONE]!.position.set(...rest(JAW_BONE))
  bones[JAW_BONE]!.rotation.set(0, 0, -pose.jaw)
  ROD_BONES.forEach((b, i) => {
    bones[b]!.position.set(...rest(b))
    bones[b]!.rotation.set(0, pose.rodYaw[i]!, pose.rod[i]!, 'YZX')
  })
  PEC_BONES.forEach((b, i) => {
    const side = i === 0 ? 1 : -1
    bones[b]!.position.set(...rest(b))
    bones[b]!.rotation.set(0, side * (i === 0 ? pose.pecL : pose.pecR), 0)
  })
}
