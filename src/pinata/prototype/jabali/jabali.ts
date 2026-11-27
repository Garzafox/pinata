// PROTOTYPE — el jabalí: the collared peccary (pecarí de collar, javelina, Pecari tajacu) of the Nuevo León brush, and
// its cousin the Eurasian wild boar (Sus scrofa), as piñatas, built procedurally once, standing, then posed by bones.
//   body    — ONE smooth implicit surface (../paper/sdf.ts), a compact front-heavy wedge: deep shoulders and neck
//             tapering to slim hips, a big deep head running out into a long tapering muzzle that ends in a flat snout
//             disc, small rounded ears, short thin legs on small cloven hooves (soles cut flat), a tiny tail, and a low
//             bristle ridge (the mane) blended along the spine from the crown to the rump. Small eye sockets under a
//             brow, the two nostrils in the disc and the mouth (the cerdo's: a slit under the snout from corner to
//             corner, a small upper lip over it, a thin ink line along it) are carved into it.
//             Design space: +x forward (snout), +y up (the ground is y = 0), +z the jabalí's left, at about the cerdo's
//             size (so the cerdo's face recipe carries over); the finished mesh is scaled by the shape's `size` to fox
//             units, and the paper (tiles, region grid, flaps) is laid out at that real size, so the tiles stay the
//             fox's size on every shape.
//   regions — a 3D grid of regions painted per part (a grizzled body: a random share of the tiles a lighter tone; a
//             darker mane strip and darker socks; a pale collar band from the withers down round the throat, laid in
//             one slanted plane so it is whole on every shape; or, palette C, a piglet's banded stripes along the
//             flanks in the barrel's own frame); ../paper/tileMaterial.ts lays paper tiles over it. The disc, its rim,
//             the nostrils, the mouth and the ear cups are ink; the hooves bare.
//   skin    — 15 bones (root, neck, head, both ears, tail, an upper and a lower bone per leg, the jaw), weighted by
//             nearness to each group of parts; the jaw takes what lies under the mouth's slit, so the lips part.
//   flaps   — tile-sized paper sheets at the silhouette only (sparse, a short fringe at the cheeks), the mane as fixed
//             bristle cards along the spine (each on a hinge of its own, so the threat display can stand them up),
//             and a small tassel at the tail's tip. The boar (shape C) has curved tusks, a mesh of their own riding the jaw.
//   variant — the user's six picks (?variant=AC|AB|BC|BB|CC|CB): a shape (A the real javelina, B a toy peccary, C a wild
//             boar), then the colours it wears (C chestnut with a rust mane and fiesta stripes, the adults; B pastel
//             lilac with a mint collar, worn by each shape's cría). A cría is its own build (`cria()`), not the adult
//             scaled down: a bigger head, a shorter snout, bigger eyes, a rounder body on shorter legs, a soft short
//             mane, no tusks, laid out at its real size (`grown` ≈ 0.6 of its adult; the mesher's cell scales with it).
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps, seeded } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** The six kept variants (the user's picks): a shape, then its colours; every palette-B pairing is that shape's cría. */
export const VARIANTS = ['AC', 'AB', 'BC', 'BB', 'CC', 'CB'] as const
export type JabaliVariant = (typeof VARIANTS)[number]
type JabaliShape = 'A' | 'B' | 'C'
type JabaliPalette = 'B' | 'C'
export const shapeOf = (v: JabaliVariant) => v[0] as JabaliShape
/** a palette-B pairing is a cría (a baby of its shape) */
export const isCria = (v: JabaliVariant) => v[1] === 'B'
/** the adult and the cría of a variant's shape (?view=family stands them side by side) */
export const familyOf = (v: JabaliVariant): [JabaliVariant, JabaliVariant] => [`${shapeOf(v)}C` as JabaliVariant, `${shapeOf(v)}B` as JabaliVariant]

/** Paper tile size — the fox's paper (real size). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell (real size). */
export const VOX = 0.0227
/** Mesher cell (real size, an adult's; the design space meshes at this × grown / the shape's size). */
const MESH_CELL = 0.0118
/** The body's simplification (real size): about half a mesher cell, the normals weighed 3 (the cerdo's). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.006, weights: { normal: 3, planeBias: 4 } }
/** Vertices this close to an ink feature (nostrils, the mouth's line) keep the fine mesh's spacing. */
const INK_KEEP = 0.03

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
const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}
/** v turned by angle a about the unit axis k */
const rotateAbout = (v: V3, k: V3, a: number): V3 => add(add(mul(v, Math.cos(a)), cross(k, v), Math.sin(a)), k, dot(k, v) * (1 - Math.cos(a)))

// ── the shapes (design space) ─────────────────────────────────────────────────
type N2 = [number, number]
interface EarSpec {
  /** length along the spine, root half-width, the half-width before the tip closes, half-thickness root → tip */
  len: number
  w: number
  tip: number
  thick: N2
  /** the root (head-local, the left ear; mirrored), the spine's direction and the cupped face's facing (head-local) */
  root: V3
  dir: V3
  facing: V3
  /** the cup: its share of the half-width and its depth; the leaf's curl across */
  cupW: number
  cupDepth: number
  curl: number
}
interface Shape {
  /** real = design × size */
  size: number
  /** 1 for an adult, the cría's share of its adult's size (its mesher cell, simplification and collar scale with it) */
  grown: number
  /** the eat clip's jaw opening (× the adult's): a cría's short jaw swings wider, so its open mouth reads */
  gape: number
  /** the barrel: chest → rump centres and radii (the wedge: deep in front, slim behind) */
  chest: V3
  rump: V3
  barrelR: N2
  /** the shoulders' hump (the withers), the belly, and each slim haunch (the left one; mirrored) */
  withers: { c: V3; r: V3 }
  belly: { c: V3; r: V3 }
  haunch: { c: V3; r: V3 }
  /** the thick neck: shoulders → back of the head, radii */
  neck: [V3, V3]
  neckR: N2
  /** the head's frame: its centre (the cranium), pitch (+ = snout up) and scale (× the head-local numbers) */
  head: V3
  pitch: number
  headK: number
  /** head-local: the cranium's radii, the deep jowls, the face tube from the cranium to the snout's root */
  cranium: V3
  jowl: { c: V3; r: V3 }
  faceR: N2
  /** the brow over each eye (head-local, the left; mirrored) */
  brow: { c: V3; r: V3 }
  /** the muzzle (head-local): from x0 (its root, in the face) to its flat disc at x1, its axis at height y turned up
   * `pitch` from the head's x, the disc's half-height and half-width, and how much it thickens toward the face
   * (`root` × over `rootLen` × its length: the tapering wedge) */
  snout: { x0: number; x1: number; y: number; pitch: number; ry: number; rz: number; root: number; rootLen: number }
  ear: EarSpec
  /** legs: fore and hind x, z either side, the hip and knee heights, radii hip → knee → pastern */
  foreX: number
  hindX: number
  legZ: number
  hipY: number
  kneeY: number
  foreR: [number, number, number]
  hindR: [number, number, number]
  /** the small cloven hoof: its top, radius at the top and at the sole */
  hoof: { top: number; rTop: number; rSole: number }
  /** the tail's line and radii (root first, in the rump) */
  tail: V3[]
  tailR: number[]
  /** the mane: a ridge along the topline from head-local x `from` on the crown back to design x `to`, its radius at
   * the crown, the withers and the end (`peak` along it is the withers), and how far it stands proud (× its radius) */
  mane: { from: number; r: [number, number, number]; peak: number; proud: number; to: number }
  /** the mane's bristle cards: how many, their length and width (real), curl, how far they lift (rad) */
  cards: { n: number; len: number; width: number; curl: number; lift: number; rows: number }
  tusks: boolean
  /** the eye's size (real Eye scale) and its direction from the cranium's centre (head-local) */
  eye: number
  eyeDir: V3
  /** pivots: the neck bends at the shoulders, the head at the back of the skull */
  neckPivot: V3
  poll: V3
}

/** Shape A — the real javelina: the photos' proportions. A compact wedge (withers 0.71, the back sloping to slim hips at
 * 0.6), the head ≈ 0.42 of nose-to-rump, carried low, the muzzle tapering to a disc ≈ 0.35 of the head's height; small
 * round ears set high and back; thin legs ≈ 0.4 of the height; a tail you barely see. */
const SHAPE_A: Shape = {
  size: 1.36,
  grown: 1,
  gape: 1,
  chest: [0.17, 0.48, 0],
  rump: [-0.27, 0.45, 0],
  barrelR: [0.205, 0.14],
  withers: { c: [0.1, 0.57, 0], r: [0.24, 0.16, 0.16] },
  belly: { c: [-0.02, 0.42, 0], r: [0.29, 0.16, 0.19] },
  haunch: { c: [-0.28, 0.43, 0.055], r: [0.15, 0.15, 0.1] },
  neck: [
    [0.2, 0.5, 0],
    [0.36, 0.47, 0],
  ],
  neckR: [0.19, 0.15],
  head: [0.47, 0.47, 0],
  pitch: -0.3,
  headK: 1.16,
  cranium: [0.15, 0.14, 0.13],
  jowl: { c: [-0.01, -0.06, 0], r: [0.14, 0.11, 0.14] },
  faceR: [0.115, 0.085],
  brow: { c: [0.055, 0.075, 0.07], r: [0.07, 0.028, 0.045] },
  snout: { x0: 0.12, x1: 0.37, y: -0.05, pitch: 0.12, ry: 0.048, rz: 0.055, root: 0.55, rootLen: 1.0 },
  ear: { len: 0.12, w: 0.07, tip: 0.03, thick: [0.022, 0.012], root: [-0.085, 0.1, 0.075], dir: [-0.3, 0.8, 0.5], facing: [0.85, 0.05, 0.5], cupW: 0.6, cupDepth: 0.012, curl: 1.4 },
  foreX: 0.16,
  hindX: -0.3,
  legZ: 0.095,
  hipY: 0.42,
  kneeY: 0.17,
  foreR: [0.07, 0.04, 0.034],
  hindR: [0.09, 0.042, 0.034],
  hoof: { top: 0.045, rTop: 0.034, rSole: 0.04 },
  tail: [
    [-0.38, 0.52, 0],
    [-0.44, 0.49, 0],
    [-0.47, 0.43, 0],
  ],
  tailR: [0.03, 0.02, 0.013],
  mane: { from: -0.03, r: [0.02, 0.034, 0.016], peak: 0.32, proud: 0.45, to: -0.33 },
  cards: { n: 34, len: 0.075, width: 0.022, curl: 0.2, lift: 0.4, rows: 2 },
  tusks: false,
  eye: 0.64,
  eyeDir: [0.5, 0.36, 0.78],
  neckPivot: [0.22, 0.5, 0],
  poll: [0.38, 0.53, 0],
}

/** Shape B — a toy peccary: a 1.3× round head with a short muzzle, a plumper rounder body, a soft tuft of mane on the
 * neck and withers only, a little bigger eyes (still small and level). */
const SHAPE_B: Shape = {
  ...SHAPE_A,
  size: 1.3,
  chest: [0.15, 0.47, 0],
  rump: [-0.27, 0.47, 0],
  barrelR: [0.215, 0.18],
  withers: { c: [0.08, 0.55, 0], r: [0.24, 0.15, 0.18] },
  belly: { c: [-0.04, 0.42, 0], r: [0.32, 0.19, 0.23] },
  haunch: { c: [-0.29, 0.46, 0.065], r: [0.16, 0.17, 0.12] },
  neck: [
    [0.18, 0.5, 0],
    [0.34, 0.48, 0],
  ],
  neckR: [0.2, 0.17],
  head: [0.45, 0.5, 0],
  pitch: -0.22,
  headK: 1.27,
  cranium: [0.15, 0.145, 0.13],
  jowl: { c: [0.0, -0.055, 0], r: [0.13, 0.105, 0.125] },
  faceR: [0.11, 0.085],
  brow: { c: [0.06, 0.07, 0.068], r: [0.06, 0.024, 0.04] },
  snout: { x0: 0.12, x1: 0.28, y: -0.05, pitch: 0.12, ry: 0.05, rz: 0.058, root: 0.4, rootLen: 0.9 },
  ear: { len: 0.11, w: 0.075, tip: 0.04, thick: [0.022, 0.013], root: [-0.075, 0.105, 0.08], dir: [-0.2, 0.82, 0.55], facing: [0.85, 0.05, 0.5], cupW: 0.62, cupDepth: 0.012, curl: 1.4 },
  foreX: 0.14,
  hindX: -0.27,
  legZ: 0.1,
  hipY: 0.43,
  kneeY: 0.17,
  foreR: [0.075, 0.046, 0.04],
  hindR: [0.095, 0.048, 0.04],
  hoof: { top: 0.045, rTop: 0.04, rSole: 0.046 },
  tail: [
    [-0.4, 0.56, 0],
    [-0.46, 0.55, 0],
    [-0.49, 0.5, 0],
  ],
  tailR: [0.03, 0.022, 0.016],
  mane: { from: -0.06, r: [0.024, 0.038, 0.01], peak: 0.25, proud: 0.4, to: -0.05 },
  cards: { n: 16, len: 0.062, width: 0.034, curl: 0.45, lift: 0.55, rows: 2 },
  eye: 0.8,
  eyeDir: [0.52, 0.34, 0.78],
  neckPivot: [0.2, 0.5, 0],
  poll: [0.36, 0.53, 0],
}

/** Shape C — a wild boar: bigger and taller, the shoulders a high ridge over a deeper chest, longer legs, a longer
 * straight snout carried lower, pointed upright ears, a longer tail with a tassel, curved tusks. */
const SHAPE_C: Shape = {
  ...SHAPE_A,
  size: 1.48,
  chest: [0.17, 0.5, 0],
  rump: [-0.31, 0.45, 0],
  barrelR: [0.21, 0.14],
  withers: { c: [0.08, 0.62, 0], r: [0.27, 0.17, 0.15] },
  belly: { c: [-0.03, 0.44, 0], r: [0.32, 0.16, 0.18] },
  haunch: { c: [-0.32, 0.44, 0.055], r: [0.16, 0.155, 0.1] },
  neck: [
    [0.2, 0.54, 0],
    [0.37, 0.49, 0],
  ],
  neckR: [0.2, 0.15],
  head: [0.48, 0.47, 0],
  pitch: -0.36,
  headK: 1.16,
  cranium: [0.15, 0.14, 0.115],
  jowl: { c: [-0.01, -0.06, 0], r: [0.14, 0.11, 0.12] },
  faceR: [0.11, 0.08],
  brow: { c: [0.05, 0.072, 0.066], r: [0.07, 0.028, 0.042] },
  snout: { x0: 0.12, x1: 0.42, y: -0.05, pitch: 0.16, ry: 0.046, rz: 0.052, root: 0.7, rootLen: 1.0 },
  ear: { len: 0.15, w: 0.065, tip: 0.012, thick: [0.022, 0.011], root: [-0.085, 0.1, 0.072], dir: [-0.22, 0.85, 0.45], facing: [0.85, 0.05, 0.5], cupW: 0.6, cupDepth: 0.012, curl: 1.3 },
  foreX: 0.15,
  hindX: -0.32,
  legZ: 0.09,
  hipY: 0.44,
  kneeY: 0.18,
  foreR: [0.07, 0.04, 0.034],
  hindR: [0.09, 0.042, 0.034],
  tail: [
    [-0.42, 0.54, 0],
    [-0.48, 0.5, 0],
    [-0.5, 0.42, 0],
    [-0.5, 0.35, 0],
  ],
  tailR: [0.028, 0.017, 0.013, 0.011],
  mane: { from: -0.03, r: [0.022, 0.05, 0.016], peak: 0.3, proud: 0.5, to: -0.36 },
  cards: { n: 40, len: 0.1, width: 0.022, curl: 0.18, lift: 0.45, rows: 2 },
  tusks: true,
  eye: 0.6,
  eyeDir: [0.5, 0.38, 0.78],
  neckPivot: [0.22, 0.53, 0],
  poll: [0.39, 0.54, 0],
}

/** How a cría differs from its adult (design space): its size (× the adult's), how much shorter its legs are (the whole
 * body drops), the body's length (× about its middle) and roundness (× its widths), the head's scale (× the adult's)
 * and lift, the head's pitch (× the adult's: carried more level), the snout's length (×), the eye (× the adult's, after
 * the size), the tail's length (×) and its own short soft mane cards. */
interface CriaSpec {
  k: number
  drop: number
  bx: number
  round: number
  headK: number
  lift: number
  pitch: number
  snout: number
  eye: number
  tail: number
  cards: Shape['cards']
}
function cria(A: Shape, c: CriaSpec): Shape {
  const xc = -0.05
  /** a body point: the body shortened about its middle and lowered onto the shorter legs */
  const T = (p: V3): V3 => [xc + (p[0] - xc) * c.bx, p[1] - c.drop, p[2] * c.round]
  const head = add(T(A.head), [0, c.lift, 0])
  /** a point fixed to the head (the neck's end, the poll): the same place on the bigger head */
  const onHead = (p: V3): V3 => add(head, sub(p, A.head), c.headK)
  const hipY = A.hipY - c.drop
  const legK = (hipY - 0.06) / (A.hipY - 0.06)
  const tail0 = T(A.tail[0]!)
  const ell = (e: { c: V3; r: V3 }, ry = 1): { c: V3; r: V3 } => ({ c: T(e.c), r: [e.r[0] * c.bx, e.r[1] * ry * c.round, e.r[2] * c.round] })
  return {
    ...A,
    size: A.size * c.k,
    grown: c.k,
    gape: 1.5,
    chest: T(A.chest),
    rump: T(A.rump),
    barrelR: [A.barrelR[0] * c.round, A.barrelR[1] * c.round],
    // (the withers' hump lower: a baby's back is nearly level)
    withers: ell(A.withers, 0.8),
    belly: ell(A.belly),
    haunch: ell(A.haunch),
    neck: [T(A.neck[0]), onHead(A.neck[1])],
    neckR: [A.neckR[0] * c.round, A.neckR[1] * c.round],
    head,
    pitch: A.pitch * c.pitch,
    headK: A.headK * c.headK,
    snout: { ...A.snout, x1: A.snout.x0 + (A.snout.x1 - A.snout.x0) * c.snout, root: A.snout.root * 0.7 },
    foreX: T([A.foreX, 0, 0])[0],
    hindX: T([A.hindX, 0, 0])[0],
    legZ: A.legZ * c.round,
    hipY,
    kneeY: 0.06 + (A.kneeY - 0.06) * legK,
    foreR: A.foreR.map((r) => r * 1.08) as Shape['foreR'],
    hindR: A.hindR.map((r) => r * 1.08) as Shape['hindR'],
    tail: A.tail.map((p) => add(tail0, sub(T(p), tail0), c.tail)),
    mane: { ...A.mane, r: A.mane.r.map((r) => r * 0.7) as Shape['mane']['r'], proud: 0.4, to: T([A.mane.to, 0, 0])[0] },
    cards: c.cards,
    tusks: false,
    eye: A.eye * c.k * c.eye,
    neckPivot: T(A.neckPivot),
    poll: onHead(A.poll),
  }
}

/** The javelina's cría (a "red" baby): the wedge gone, a round barrel on short legs, a big round head, a stubby disc. */
const CRIA_A = cria(SHAPE_A, {
  k: 0.62,
  drop: 0.035,
  bx: 0.76,
  round: 1.04,
  headK: 1.28,
  lift: 0.03,
  pitch: 0.55,
  snout: 0.62,
  eye: 1.6,
  tail: 0.6,
  cards: { n: 14, len: 0.04, width: 0.026, curl: 0.45, lift: 0.55, rows: 2 },
})
/** The toy peccary's cría: rounder still, the head bigger again, the shortest snout. */
const CRIA_B = cria(SHAPE_B, {
  k: 0.62,
  drop: 0.035,
  bx: 0.8,
  round: 1.02,
  headK: 1.2,
  lift: 0.03,
  pitch: 0.55,
  snout: 0.75,
  eye: 1.45,
  tail: 0.6,
  cards: { n: 12, len: 0.038, width: 0.028, curl: 0.5, lift: 0.55, rows: 2 },
})
/** The boar's piglet (a rayón): its longer snout and pointed ears kept, no tusks, a little leggier than the javelina's. */
const CRIA_C = cria(SHAPE_C, {
  k: 0.58,
  drop: 0.045,
  bx: 0.76,
  round: 1.04,
  headK: 1.28,
  lift: 0.03,
  pitch: 0.55,
  snout: 0.62,
  eye: 1.6,
  tail: 0.6,
  cards: { n: 16, len: 0.045, width: 0.024, curl: 0.4, lift: 0.5, rows: 2 },
})

const SHAPES: Record<JabaliVariant, Shape> = { AC: SHAPE_A, AB: CRIA_A, BC: SHAPE_B, BB: CRIA_B, CC: SHAPE_C, CB: CRIA_C }
/** the share of its adult's size (1 for an adult): the stage frames a cría by it */
export const grownOf = (v: JabaliVariant) => SHAPES[v].grown
/** the mane's bristle cards' look */
export const maneLookOf = (v: JabaliVariant) => {
  const C = SHAPES[v].cards
  return { width: C.width, length: C.len, curl: C.curl }
}

// ── the design: every number derived from the shape ───────────────────────────
const LEGS = ['FL', 'FR', 'BL', 'BR'] as const
type LegKey = (typeof LEGS)[number]
const legSide = (k: LegKey) => (k === 'FL' || k === 'BL' ? 1 : -1)

function design(S: Shape) {
  const K = S.headK
  const hc = Math.cos(S.pitch)
  const hs = Math.sin(S.pitch)
  /** head-local (x forward along the head, y up, z left) → design space */
  const hdir = (l: V3): V3 => [l[0] * hc - l[1] * hs, l[0] * hs + l[1] * hc, l[2]]
  const hat = (l: V3): V3 => add(S.head, hdir(l), K)
  const hr = (r: V3): V3 => mul(r, K)
  const hlocal = (p: V3): V3 => {
    const q = mul(sub(p, S.head), 1 / K)
    return [q[0] * hc + q[1] * hs, -q[0] * hs + q[1] * hc, q[2]]
  }
  const HEAD_AXES: [V3, V3, V3] = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]
  const SN = S.snout
  const SN_LEN = SN.x1 - SN.x0
  const spc = Math.cos(SN.pitch)
  const sps = Math.sin(SN.pitch)
  /** snout-local (x along it from its root, y up, z left) → head-local, and back */
  const snoutToHead = (s: V3): V3 => [SN.x0 + s[0] * spc - s[1] * sps, SN.y + s[0] * sps + s[1] * spc, s[2]]
  const headToSnout = (l: V3): V3 => {
    const dx = l[0] - SN.x0
    const dy = l[1] - SN.y
    return [dx * spc + dy * sps, -dx * sps + dy * spc, l[2]]
  }
  const SNOUT_DIR = hdir([spc, sps, 0])
  /** the muzzle's radius factor along it: thicker toward the face (the wedge) */
  const grow = (s: number) => 1 + SN.root * (1 - smooth(0, SN.rootLen * SN_LEN, s))
  /** the mouth's corners: just in front of the muzzle's root */
  // (a little forward of the root: further back the wide face sent the side ray up the cheek, and the line began with
  // a hook)
  const corner = SN.x0 + 0.05
  /** the lower jaw (head-local): an oval bar from deep in the jowls forward under the muzzle to its middle, its top
   * tucked just under the muzzle's underside (the cerdo's relation, carried along the longer muzzle) */
  const jb = snoutToHead([SN_LEN * 0.55, -SN.ry * grow(SN_LEN * 0.55) - 0.034, 0])
  const LOWER_JAW = { a: [SN.x0 - 0.1, jb[1] - 0.035] as N2, b: [jb[0], jb[1]] as N2, ry: [0.065, 0.022] as N2, rz: [0.105, 0.042] as N2, k: 0.06 }
  /** the mouth line's control rows: [head-local x, angle below the side direction, groove radius], the corner first */
  // (the angles fall evenly toward the front, so the line runs level along the muzzle: a wild animal's flat mouth, not
  // the cerdo's smile rising to its corners)
  const MOUTH_CTRL: [number, number, number][] = [0, 1, 2, 3, 4].map((i) => [corner + ((SN.x1 - 0.03 - corner) * i) / 4, [-0.74, -0.76, -0.8, -0.87, -0.98][i]!, [0.0082, 0.0086, 0.009, 0.009, 0.009][i]!])
  const MOUTH_FRONT = { x: SN.x1 - 0.045, th: 0.9, drop: -2.0, steps: 10, r: 0.0088 }
  /** the slit (the cerdo's): half-height at the lips, growth inward, caps, where it closes at the corners */
  const SLIT = { h: 0.0098, grow: 0.4, hMax: 0.03, hMaxDown: 0.012, back: corner + 0.007, close: 0.025, k: 0.01 }
  const JAW = { ramp: 0.004, rampBack: 0.06, fade: [corner - 0.025, corner + 0.065] as N2, snout: [SN.x1 - 0.04, SN.x1 - 0.01] as N2, part: 0.006 }
  /** the jaw's hinge (head-local): at the mouth's corners, a little above the slit */
  const axisY = (x: number) => SN.y + (x - SN.x0) * Math.tan(SN.pitch)
  const JAW_HINGE: V3 = [corner + 0.005, axisY(corner) - 0.75 * SN.ry, 0]
  return { S, K, hdir, hat, hr, hlocal, HEAD_AXES, SN, SN_LEN, spc, sps, snoutToHead, headToSnout, SNOUT_DIR, grow, corner, LOWER_JAW, MOUTH_CTRL, MOUTH_FRONT, SLIT, JAW, JAW_HINGE }
}
type Design = ReturnType<typeof design>

/** hip → knee → the pastern above the hoof; the hind legs from the haunch a little forward (the stifle), back to the
 * hock, forward again to the hoof */
function legPts(D: Design, k: LegKey): V3[] {
  const S = D.S
  const hind = k[0] === 'B'
  const x = hind ? S.hindX : S.foreX
  const z = S.legZ * legSide(k)
  return [
    [x + (hind ? 0.06 : 0), S.hipY + (hind ? 0.04 : 0), z],
    [x + (hind ? -0.07 : 0.006), S.kneeY + (hind ? 0.04 : 0), z],
    [x + 0.012, 0.06, z],
  ]
}
const legR = (D: Design, k: LegKey) => (k[0] === 'B' ? D.S.hindR : D.S.foreR)

// ── ears ────────────────────────────────────────────────────────────────────
interface Ear {
  part: Part
  solid: Part
  base: V3
  dir: V3
}
/** the cup's depth along the ear (0 root … 1 tip) */
const earCupEnv = (u: number) => smooth(0.1, 0.36, u) * (1 - smooth(0.72, 0.96, u))
/** the tip's closing (1 … 0 over the last fifth) */
const earEnd = (u: number) => {
  const k = Math.min(1, Math.max(0, (u - 0.8) / 0.2))
  return Math.sqrt(1 - k * k)
}
const EAR_OUTER = 0.45

/**
 * One ear (the cerdo's leaf, small and upright, no flop): a leaf on a straight spine, rooted high on the back of the
 * skull. PartInfo: t along it (0 root … 1 tip), a through it (+1 the cupped front face), r across (over the half-width).
 */
function earPart(D: Design, side: 1 | -1): Ear {
  const E = D.S.ear
  const K = D.K
  const len = E.len * K
  const w0 = E.w * K
  const tip = E.tip * K
  const th: N2 = [E.thick[0] * K, E.thick[1] * K]
  const bury = 0.04 * K
  const earW = (u: number) => {
    const b = Math.min(1, Math.max(0, (u + 0.02) / 0.24))
    // a rounded leaf: full width low, easing in to the tip's round
    return (tip + (w0 - tip) * Math.pow(Math.max(0, 1 - u), 1.1)) * earEnd(u) * (0.5 + 0.5 * Math.sqrt(1 - (1 - b) ** 2))
  }
  const earT = (u: number) => (th[0] + (th[1] - th[0]) * u) * (0.45 + 0.55 * earEnd(u))
  const earSpan = (u: number, k: number): N2 => {
    const W = earW(u) * k
    const out = W * (EAR_OUTER + (1 - EAR_OUTER) * smooth(0, 0.55, u))
    return [(out - W) / 2, (out + W) / 2]
  }
  const base = D.hat([E.root[0], E.root[1], E.root[2] * side])
  const d0 = norm(D.hdir([E.dir[0], E.dir[1], E.dir[2] * side]))
  const f0 = norm(tangent(D.hdir([E.facing[0], E.facing[1], E.facing[2] * side]), d0))
  const sw = cross(d0, f0)
  const s0 = sw[2] * side < 0 ? mul(sw, -1) : sw
  const a = add(base, d0, -bury)
  const local = (x: number, y: number, z: number) => {
    const r = sub([x, y, z], a)
    const u = dot(r, d0) - bury
    const along = Math.min(len, Math.max(0, u))
    const q = sub(r, mul(d0, along + bury))
    const v = dot(q, s0)
    return { u, v, w: dot(q, f0) - E.curl * v * v }
  }
  const solidDist = (x: number, y: number, z: number) => {
    const { u, v, w } = local(x, y, z)
    const uc = Math.min(1, Math.max(0, u / len))
    const T = earT(uc)
    const [c, W] = earSpan(uc, u < 0 ? 0.4 + 0.6 * smooth(-bury, 0, u) : 1)
    const e = Math.max(0, W - T)
    const b = 0.02 * K * (1 - 0.6 * uc) * Math.max(0, 1 - ((v - c) / Math.max(W, 1e-3)) ** 2) * 0.5
    const d2 = Math.hypot(Math.max(0, Math.abs(v - c) - e), w + b) - T - b
    const dt = u - len
    const d = Math.min(Math.max(d2, dt), 0) + Math.hypot(Math.max(d2, 0), Math.max(dt, 0))
    return Math.max(d, -(u + bury)) * 0.9
  }
  const cupDist = (x: number, y: number, z: number) => {
    const { u, v, w } = local(x, y, z)
    const uc = Math.min(1, Math.max(0, u / len))
    const [c, W] = earSpan(uc, 1)
    const wc = W * E.cupW
    const depth = E.cupDepth * K * earCupEnv(uc) * Math.max(0, 1 - ((v - c) / Math.max(wc, 1e-3)) ** 2)
    return Math.max(Math.abs(v - c) - wc, earT(uc) - depth - w, -u)
  }
  const info = (x: number, y: number, z: number, out: PartInfo) => {
    const { u, v, w } = local(x, y, z)
    const uc = Math.min(1, Math.max(0, u / len))
    out.t = uc
    out.a = w / earT(uc)
    const [c, W] = earSpan(uc, 1)
    out.r = Math.abs(v - c) / Math.max(W, 1e-3)
  }
  const bc = add(base, d0, len / 2)
  const br = len / 2 + w0 + bury + 0.02
  const name = side === 1 ? 'earL' : 'earR'
  const solid: Part = { name, k: 0.05, bc, br, dist: solidDist, info }
  return { part: { ...solid, dist: (x, y, z) => -smin(-solidDist(x, y, z), cupDist(x, y, z), 0.006) }, solid, base, dir: d0 }
}

// ── head parts ─────────────────────────────────────────────────────────────
/** The lower jaw: an oval-sectioned bar tapering from a to b in the head's middle plane (the cerdo's). */
function lowerJawPart(D: Design): Part {
  const { a, b, ry, rz } = D.LOWER_JAW
  const ax = b[0] - a[0]
  const ay = b[1] - a[1]
  const L = Math.hypot(ax, ay)
  const c = D.hat([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0])
  return {
    name: 'chin',
    k: D.LOWER_JAW.k,
    bc: c,
    br: (L / 2 + Math.max(...rz, ...ry) + 0.03) * D.K,
    dist(px, py, pz) {
      const l = D.hlocal([px, py, pz])
      const s = ((l[0] - a[0]) * ax + (l[1] - a[1]) * ay) / L
      const t = Math.min(1, Math.max(0, s / L))
      const h = ry[0] + (ry[1] - ry[0]) * t
      const w = rz[0] + (rz[1] - rz[0]) * t
      const cy = a[1] + ay * t
      const cx = a[0] + ax * t
      const across = (-(l[0] - cx) * ay + (l[1] - cy) * ax) / L
      const past = s < 0 ? s : s > L ? s - L : 0
      return (Math.hypot(across / h, l[2] / w, past / h) - 1) * Math.min(h, w) * D.K
    },
    info(px, py, pz, out) {
      const l = D.hlocal([px, py, pz])
      out.t = Math.min(1, Math.max(0, ((l[0] - a[0]) * ax + (l[1] - a[1]) * ay) / (L * L)))
      out.a = Math.atan2(l[2], -(l[1] - a[1]))
      out.r = 0
    },
  }
}

/** The disc's raised rim and its dish (the cerdo's snout, made a long tapering muzzle). PartInfo: t along it (0 the
 * root … 1 the disc), a round it (0 = down), r its radial fraction. */
const DISC = { round: 0.012, dish: 0.003, dishR: 0.7, rim: { q: 0.9, r: 0.0075 } }
function snoutPart(D: Design): Part {
  const { ry, rz } = D.SN
  const { round, dish, dishR, rim } = DISC
  const len = D.SN_LEN
  const rm = Math.min(ry, rz)
  const dx = 0.034
  const drx = dx + dish
  const lat = 1 / Math.sqrt(1 - (dx / drx) ** 2)
  const cyl = (s: V3) => {
    const g = D.grow(s[0])
    const q = Math.hypot(s[1] / (ry * g), s[2] / (rz * g))
    const dr = (q - 1) * rm * g + round
    const dd = Math.abs(s[0] - len / 2) - len / 2 + round
    return Math.min(Math.max(dr, dd), 0) + Math.hypot(Math.max(dr, 0), Math.max(dd, 0)) - round
  }
  const ring = (s: V3) => Math.hypot((Math.hypot(s[1] / ry, s[2] / rz) - rim.q) * rm, s[0] - (len - rim.r * 0.55)) - rim.r
  const dishD = (s: V3) => (Math.hypot((s[0] - len - dx) / drx, s[1] / (ry * dishR * lat), s[2] / (rz * dishR * lat)) - 1) * drx
  const c = D.hat(D.snoutToHead([len / 2, 0, 0]))
  return {
    name: 'snout',
    k: 0.04,
    bc: c,
    br: (len / 2 + Math.max(ry, rz) * (1 + D.SN.root) + 0.03) * D.K,
    dist(px, py, pz) {
      const s = D.headToSnout(D.hlocal([px, py, pz]))
      return -smin(-smin(cyl(s), ring(s), 0.007), dishD(s), 0.005) * D.K
    },
    info(px, py, pz, out) {
      const s = D.headToSnout(D.hlocal([px, py, pz]))
      out.t = s[0] / len
      out.a = Math.atan2(s[2], -s[1])
      out.r = Math.hypot(s[1] / ry, s[2] / rz)
    },
  }
}

/** Everything but the mane ridge (which is laid along this body's own topline). */
function bodyParts(D: Design): Part[] {
  const S = D.S
  const parts: Part[] = []
  parts.push(tube('torso', [S.chest, S.rump], S.barrelR, 0))
  parts.push(ellipsoid('belly', S.belly.c, S.belly.r, 0.1))
  // the high, deep shoulders: the wedge's heavy front
  parts.push(ellipsoid('withers', S.withers.c, S.withers.r, 0.1))
  for (const side of [1, -1]) parts.push(ellipsoid(side === 1 ? 'hipL' : 'hipR', [S.haunch.c[0], S.haunch.c[1], S.haunch.c[2] * side], S.haunch.r, 0.06))
  parts.push(tube('neck', S.neck, S.neckR, 0.1))
  parts.push(ellipsoid('cranium', S.head, D.hr(S.cranium), 0.1, D.HEAD_AXES))
  parts.push(ellipsoid('jowl', D.hat(S.jowl.c), D.hr(S.jowl.r), 0.08, D.HEAD_AXES))
  // the face: from the cranium forward, tapering into the muzzle's root (one wedge from the brow to the disc)
  const rootR = D.SN.ry * (1 + D.SN.root) * 1.02
  parts.push(tube('face', [D.hat([0.0, -0.012, 0]), D.hat(D.snoutToHead([0.03, 0, 0]))], [S.faceR[0] * D.K, Math.max(S.faceR[1], rootR) * D.K], 0.07, D.hdir([0, 1, 0])))
  for (const side of [1, -1]) parts.push(ellipsoid(side === 1 ? 'browL' : 'browR', D.hat([S.brow.c[0], S.brow.c[1], S.brow.c[2] * side]), D.hr(S.brow.r), 0.04, D.HEAD_AXES))
  parts.push(snoutPart(D))
  parts.push(lowerJawPart(D))
  for (const e of [earPart(D, 1), earPart(D, -1)]) parts.push(e.part)
  // the tail's root blends into the rump; the rest hangs free of it
  parts.push(tube('tailRoot', S.tail.slice(0, 2), S.tailR.slice(0, 2), 0.03))
  parts.push(tube('tail', S.tail.slice(1), S.tailR.slice(1), 0.004))
  for (const k of LEGS) {
    parts.push(tube(`leg${k}`, legPts(D, k), legR(D, k), 0.05))
    const [x, , z] = legPts(D, k)[2]!
    const H = S.hoof
    const hoof = tube(`hoof${k}`, [[x + 0.01, 0.022, z], [x, H.top, z]], [H.rSole, H.rTop], 0.018)
    parts.push({
      ...hoof,
      dist: (px, py, pz) => {
        const d = -smin(-hoof.dist(px, py, pz), py, 0.008)
        // the cloven toes: a shallow V up the front
        const notch = Math.max(Math.abs(pz - z) - 0.008 * (0.3 + 0.7 * smooth(x + 0.01, x + 0.05, px)), x + 0.01 - px, py - H.top + 0.002)
        return -smin(-d, notch, 0.004)
      },
    })
  }
  return parts
}

const LEG_UNION_K = 0.008
const LEG_K = { fore: 0.05, hind: 0.08 }
/** The body's field: the rest blended, the legs joined to each other with a hair of blend, then onto the body. */
function jabaliField(parts: Part[]): Field {
  const isLeg = (q: Part) => q.name.startsWith('leg') || q.name.startsWith('hoof')
  const body = fieldOf(parts.filter((q) => !isLeg(q)))
  const legs = LEGS.map((k) => [parts.find((q) => q.name === `leg${k}`)!, parts.find((q) => q.name === `hoof${k}`)!] as const)
  return (x, y, z) => {
    const b = body(x, y, z)
    let l = Infinity
    for (const [leg, hoof] of legs) {
      if (Math.hypot(x - leg.bc[0], y - leg.bc[1], z - leg.bc[2]) - leg.br > 0.15) continue
      l = smin(l, smin(leg.dist(x, y, z), hoof.dist(x, y, z), hoof.k), LEG_UNION_K)
    }
    return smin(b, l, LEG_K.fore + (LEG_K.hind - LEG_K.fore) * smooth(0.0, -0.15, x))
  }
}

/** The mane ridge: the plain body's topline sampled at z = 0 from the crown back to the rump, sunk in so the ridge
 * stands `proud` × its radius over it, its radius swelling to the withers. Returns the ridge and its top line. */
function maneRidge(D: Design, plain: Field): { part: Part; top: V3[]; u: number[] } {
  const M = D.S.mane
  const x0 = D.hat([M.from, 0.1, 0])[0]
  const x1 = M.to
  const n = 26
  const pts: V3[] = []
  const radii: number[] = []
  const top: V3[] = []
  const us: number[] = []
  for (let i = 0; i <= n; i++) {
    const u = i / n
    const x = x0 + (x1 - x0) * u
    const { p, n: nn } = hitSurface(plain, [x, 1.4, 0], [0, -1, 0], 1.4)
    const r = u < M.peak ? M.r[0] + (M.r[1] - M.r[0]) * smooth(0, M.peak, u) : M.r[1] + (M.r[2] - M.r[1]) * smooth(M.peak, 1, u)
    // (the ends taper to nothing, so the ridge grows out of the crown and fades on the rump)
    const env = smooth(0, 0.08, u) * smooth(1, 0.9, u)
    const rr = Math.max(0.004, r * (0.35 + 0.65 * env))
    pts.push(add(p, norm(nn), -rr * (1 - M.proud)))
    radii.push(rr)
    top.push(add(p, norm(nn), rr * M.proud))
    us.push(u)
  }
  return { part: tube('mane', pts, radii, 0.05), top, u: us }
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['body', 'grizzle', 'mane', 'collar', 'stripe1', 'stripe2', 'socks', 'hoof'] as const
export type Region = (typeof REGIONS)[number]
interface PaletteSpec {
  colors: Record<Region, Rgb>
  /** the share of the body's tiles in the grizzle tone */
  grizzle: number
  /** a pale collar band (palette B) */
  collar: boolean
  /** the piglet's banded stripes along the flanks (palette C) */
  stripes: boolean
  /** ink: the disc's rim (and the ear cups), the disc's face, the nostrils' and lips' edge, the dark inside */
  ink: [Rgb, Rgb, Rgb, Rgb]
  /** the tusks' plain colour */
  tusk: Rgb
}
const PALETTES: Record<JabaliPalette, PaletteSpec> = {
  // B — pastel (the crías): a lilac-grey body speckled lighter, a deeper lilac mane and socks, a mint collar, a pink disc
  B: {
    colors: {
      body: [0xb2, 0xa2, 0xc6],
      grizzle: [0xcb, 0xbf, 0xda],
      mane: [0x7e, 0x6a, 0x9c],
      collar: [0xa6, 0xe8, 0xcc],
      stripe1: [0xb2, 0xa2, 0xc6],
      stripe2: [0xb2, 0xa2, 0xc6],
      socks: [0x8c, 0x78, 0xa8],
      hoof: [0x56, 0x3c, 0x5c],
    },
    grizzle: 0.25,
    collar: true,
    stripes: false,
    ink: [
      [0xe8, 0x74, 0xa0],
      [0xff, 0xb8, 0xd0],
      [0x6e, 0x22, 0x3c],
      [0x2c, 0x0c, 0x18],
    ],
    tusk: [0xfb, 0xf2, 0xdc],
  },
  // C — the boar in fiesta: dark chestnut speckled lighter, a rust mane, near-black socks, and a piglet's stripes
  // along the flanks in marigold and turquoise; a dark slate disc
  C: {
    colors: {
      body: [0x6c, 0x44, 0x2e],
      grizzle: [0x88, 0x5c, 0x3e],
      mane: [0xb8, 0x54, 0x22],
      collar: [0x6c, 0x44, 0x2e],
      stripe1: [0xf7, 0xae, 0x1e],
      stripe2: [0x1c, 0xb8, 0xb2],
      socks: [0x34, 0x24, 0x1e],
      hoof: [0x24, 0x1a, 0x16],
    },
    grizzle: 0.3,
    collar: false,
    stripes: true,
    ink: [
      [0x8e, 0x5e, 0x52],
      [0x86, 0x66, 0x60],
      [0x48, 0x22, 0x1c],
      [0x1e, 0x0e, 0x0a],
    ],
    tusk: [0xf6, 0xec, 0xd4],
  },
}
const paletteKey = (v: JabaliVariant) => v[1] as JabaliPalette
export const paletteOf = (v: JabaliVariant) => PALETTES[paletteKey(v)]
export const BARE_REGIONS: Region[] = ['hoof']
export const JABALI_PAPER = (variant: JabaliVariant, tileScale = 1): Paper => ({
  colors: REGIONS.map((r) => paletteOf(variant).colors[r]),
  tileW: TILE_W * tileScale,
  tileH: TILE_H * tileScale,
  vox: VOX,
})

/** The ink bands, from the paper down (the cerdo's order: rim → disc → plum edge → dark). */
const RIM_INK = { r: 0.94, t: 0.93, scale: 4, disc: 0.01, discMax: 0.0012, ring: 0.00015 }
const RIM_INK_BELOW = 0.0046
const DISC_INK_BELOW = 0.0036
export function mouthInk(variant: JabaliVariant): Ink {
  const [rim, disc, plum, dark] = paletteOf(variant).ink
  return [
    { below: RIM_INK_BELOW, color: rim },
    { below: DISC_INK_BELOW, color: disc },
    { below: 0.0028, color: plum },
    { below: -0.0045, color: dark },
  ]
}

/** The collar (real units): a slab in one slanted plane — from the withers' top down and forward round the throat —
 * `w` thick, its back face `back` in front of the neck's pivot along the plane's normal; the same on every shape and
 * every part it crosses, so it is one whole band. */
const COLLAR = { n: norm([0.86, 0.5, 0]) as V3, back: -0.03, w: 0.1 }
/** the piglet's stripes (palette C): bands of the body's height at each x (0 the belly line … 1 the back line, so they
 * follow the profile on every shape) [from, to, region, how far each runs: its share of the shoulder → haunch span,
 * centred] */
const STRIPES: [number, number, Region, number][] = [
  [0.74, 0.83, 'stripe1', 0.85],
  [0.6, 0.69, 'stripe2', 1],
  [0.46, 0.55, 'stripe1', 1],
  [0.32, 0.41, 'stripe2', 0.85],
]
const BODY_PARTS = new Set(['torso', 'belly', 'withers', 'hipL', 'hipR', 'neck'])
const HEAD_PARTS = new Set(['cranium', 'jowl', 'face', 'chin', 'browL', 'browR'])

function painter(D: Design, P: PaletteSpec, mane: Part) {
  const S = D.S
  const G = S.size
  const neck0 = mul(S.neckPivot, G)
  /** the collar's width (real): narrower on a cría, still a couple of tile rows */
  const collarW = COLLAR.w * (0.35 + 0.65 * S.grown)
  /** the collar's signed place (real): 0 … collarW inside */
  const collarAt = (pr: V3) => dot(sub(pr, neck0), COLLAR.n) - COLLAR.back * S.grown
  /** the height fraction at p (0 the belly line … 1 the back line), between straight back and belly lines from the
   * withers' top and the brisket to the rump's top and bottom: the stripes run straight from the shoulder to the haunch,
   * as a piglet's do (between the real outline's curves they bunched up over the withers' hump) */
  const heightAt = (p: V3) => {
    const t = Math.min(1, Math.max(0, (p[0] - S.rump[0]) / (S.chest[0] - S.rump[0])))
    const top = S.rump[1] + S.barrelR[1] + (S.withers.c[1] + S.withers.r[1] * 0.8 - S.rump[1] - S.barrelR[1]) * t
    const bot = S.rump[1] - S.barrelR[1] + (S.belly.c[1] - S.belly.r[1] - S.rump[1] + S.barrelR[1]) * t
    return (p[1] - bot) / Math.max(0.05, top - bot)
  }
  /** the region at a design-space point p (pr: the same, real), nearest part `name` */
  return (name: string, info: PartInfo, p: V3, pr: V3, cell: [number, number, number]): Region => {
    const [i, j, k] = cell
    const speckle = hash(i, j, k, 3) < P.grizzle ? 'grizzle' : 'body'
    if (name.startsWith('hoof') || name.startsWith('leg')) {
      if (p[1] < S.hoof.top) return 'hoof'
      // dark socks up to over the knee (the javelina's darker legs)
      if (p[1] < S.kneeY - 0.01) return 'socks'
      if (P.collar && name.startsWith('legF') && p[1] > S.hipY - 0.12) {
        const c = collarAt(pr)
        if (c > 0 && c < collarW) return 'collar'
      }
      return speckle
    }
    if (name === 'tail' || name === 'tailRoot') return 'mane'
    if (name === 'mane' || mane.dist(...p) < 0.012) return 'mane'
    if (name === 'earL' || name === 'earR') return 'body'
    if (name === 'snout') return info.t > 0.97 ? 'body' : speckle
    if (P.collar && (BODY_PARTS.has(name) || HEAD_PARTS.has(name))) {
      const c = collarAt(pr)
      if (c > 0 && c < collarW) return 'collar'
    }
    if (P.stripes && BODY_PARTS.has(name)) {
      // from the haunch to just behind the shoulder
      const back = S.rump[0] - 0.07
      const front = S.chest[0] + 0.1
      const mid = (back + front) / 2
      const h = heightAt(p)
      for (const [lo, hi, r, len] of STRIPES) if (h > lo && h < hi && Math.abs(p[0] - mid) < ((front - back) / 2) * len) return r
    }
    return speckle
  }
}

function paint(parts: Part[], G: number, minR: V3, dims: V3, regionOf: ReturnType<typeof painter>): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const pr: V3 = [minR[0] + (i + 0.5) * VOX, minR[1] + (j + 0.5) * VOX, minR[2] + (k + 0.5) * VOX]
        const p = mul(pr, 1 / G)
        let best = (VOX * 3) / G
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
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(part.name, info, p, pr, [i, j, k]))
      }
  return { data, min: minR, dims }
}

export function regionAt(tiles: Tiles, p: V3): Region {
  const [ni, nj, nk] = tiles.dims
  const i = Math.min(ni - 1, Math.max(0, Math.floor((p[0] - tiles.min[0]) / VOX)))
  const j = Math.min(nj - 1, Math.max(0, Math.floor((p[1] - tiles.min[1]) / VOX)))
  const k = Math.min(nk - 1, Math.max(0, Math.floor((p[2] - tiles.min[2]) / VOX)))
  return REGIONS[tiles.data[i + ni * (j + nj * k)]!]!
}

// ── bones ───────────────────────────────────────────────────────────────────
/** root · neck · head · ears · tail · upper legs · lower legs · jaw (the cerdo's rig) */
export const BONES = ['root', 'neck', 'head', 'earL', 'earR', 'tail', 'upFL', 'upFR', 'upBL', 'upBR', 'lowFL', 'lowFR', 'lowBL', 'lowBR', 'jaw'] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 2, 0, 0, 0, 0, 0, 6, 7, 8, 9, 2]
export const ROOT_BONE = 0
export const NECK_BONE = 1
export const HEAD_BONE = 2
export const TAIL_BONE = 5
export const JAW_BONE = 14
/** the jaw's rest lift (design units, along the head's up): presses the lips shut (the cerdo's JAW_LIFT) */
const JAW_LIFT = 0.027

const GROUP_OF: Record<string, number> = {
  torso: 0,
  belly: 0,
  withers: 0,
  hipL: 0,
  hipR: 0,
  tailRoot: 0,
  neck: 1,
  cranium: 2,
  jowl: 2,
  face: 2,
  browL: 2,
  browR: 2,
  snout: 2,
  chin: 2,
  earL: 3,
  earR: 4,
  tail: 5,
  ...Object.fromEntries(LEGS.flatMap((k, i) => [[`leg${k}`, 6 + i] as const, [`hoof${k}`, 6 + i] as const])),
}
const GROUPS = 10
const SKIN_TAU = 0.03

/** Bone weights (all 15) for a design-space point; `jawShare` is how much of the head's weight the jaw takes there. */
function skinner(D: Design, parts: Part[], jawShare: (p: V3) => number) {
  const snout = parts.find((q) => q.name === 'snout')!
  const chin = parts.find((q) => q.name === 'chin')!
  const d = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const kneeY = D.S.kneeY
  return (p: V3): Float64Array => {
    d.fill(Infinity)
    for (const q of parts) {
      const g = GROUP_OF[q.name]
      if (g === undefined) continue
      if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
    }
    let leg = 6
    for (let g = 7; g < 10; g++) if (d[g]! < d[leg]!) leg = g
    for (let g = 6; g < 10; g++) if (g !== leg) d[g] = Infinity
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    const e = new Float64Array(GROUPS)
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    w.fill(0)
    for (let g = 0; g < 6; g++) w[g] = e[g]! / sum
    for (let i = 0; i < 4; i++) {
      const lw = e[6 + i]! / sum
      const low = smooth(kneeY + 0.04, kneeY - 0.04, p[1])
      w[6 + i] = lw * (1 - low)
      w[10 + i] = lw * low
    }
    if (w[HEAD_BONE]! > 1e-4) {
      const front = smooth(D.JAW.snout[0], D.JAW.snout[1], D.hlocal(p)[0])
      const j = jawShare(p) * (1 - front * smooth(D.JAW.part, -D.JAW.part, snout.dist(...p) - chin.dist(...p)))
      w[JAW_BONE] = w[HEAD_BONE]! * j
      w[HEAD_BONE] = w[HEAD_BONE]! * (1 - j)
    }
    return w
  }
}

/** The four biggest weights, renormalised, as skinIndex / skinWeight (positions read in design space). */
function addSkin(geo: THREE.BufferGeometry, weights: (p: V3) => Float64Array, G: number) {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const idx = new Uint16Array(pos.count * 4)
  const wt = new Float32Array(pos.count * 4)
  const order = BONES.map((_, i) => i)
  for (let v = 0; v < pos.count; v++) {
    const w = weights([pos.getX(v) / G, pos.getY(v) / G, pos.getZ(v) / G])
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
const EYE_SINK = 0.03
const SOCKET_OUT = 0.035
const GROOVE = { wide: 1.7, depth: 0.34, ends: 0.14, lip: 2.2, bead: { w: 1.3, h: 0.3 }, lipSides: [0.55, 0.95] as N2 }
const MOUTH_STEPS = 72
const MOUTH_LINE = { side: -0.017, front: -0.017 }
const SLIT_INK = 3
const SLIT_LIP = 0.0075
const NOSTRIL = { z: 0.03, y: 0.003, r: [0.019, 0.0115, 0.012] as V3, lean: 0.25 }
const NOSTRIL_INK = { edge: 0.0028, k: 3, reach: 0.014 }
const LINE_FAR = 0.01
/** a vertex further than this from the mouth's line (design units) takes the far default */
const LINE_NEAR = 0.03
const NOSTRIL_SHADE = { dark: 0.45, depth: 0.012 }

/** Eyes (under the brow), nostrils and mouth (the cerdo's recipe), placed on the plain body field `f` (design space);
 * `carve` cuts them in, `inkAt` / `lineAt` / `shadeAt` colour them, `jawShare` weights the jaw. */
function face(D: Design, f: Field) {
  const S = D.S
  const E = S.eye / S.size
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const { p, n } = hitSurface(f, D.hat([0.03, 0.02, 0]), D.hdir(norm([S.eyeDir[0], S.eyeDir[1], S.eyeDir[2] * side])))
    return { p: add(p, n, -EYE_SINK * E), n, up: [0, 1, 0], fwd: D.hdir([1, 0, 0]) }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * E), r: 0.078 * E }))

  const fwd = D.hdir([1, 0, 0])
  const up = D.hdir([0, 1, 0])
  const snoutUp = D.hdir([-D.sps, D.spc, 0])
  const nostrils: Part[] = []
  const ovals: { c: V3; along: V3; across: V3; n: V3 }[] = []
  const nk = D.SN.rz / 0.055
  for (const side of [1, -1]) {
    const { p, n } = hitSurface(f, D.hat(D.snoutToHead([D.SN_LEN - 0.06, NOSTRIL.y, NOSTRIL.z * nk * side])), D.SNOUT_DIR, 0.3)
    const along = norm(tangent(add(snoutUp, [0, 0, side], NOSTRIL.lean), n))
    const across = cross(n, along)
    nostrils.push(ellipsoid('nostril', add(p, n, 0.004), mul(NOSTRIL.r, D.K * nk), 0, [along, across, n]))
    ovals.push({ c: p, along, across, n })
  }

  // the mouth line: down one side under the muzzle, round the front just behind the disc, back up the other
  const ctrl = (k: number, t: number) => {
    const C = D.MOUTH_CTRL
    const u = t * (C.length - 1)
    const i = Math.min(C.length - 2, Math.floor(u))
    return C[i]![k]! + (C[i + 1]![k]! - C[i]![k]!) * (u - i)
  }
  const axisAt = (x: number): V3 => D.snoutToHead([(x - D.SN.x0) / D.spc, 0, 0])
  const rough: { p: V3; r: number }[] = []
  const sideLine = (side: number) => {
    const out: { p: V3; r: number }[] = []
    for (let i = 0; i <= 10; i++) {
      const t = i / 10
      const ang = ctrl(1, t)
      const a = axisAt(ctrl(0, t))
      const { p } = hitSurface(f, D.hat([a[0], a[1], 0]), D.hdir([0, Math.sin(ang), Math.cos(ang) * side]), 0.6)
      out.push({ p, r: ctrl(2, t) })
    }
    return out
  }
  rough.push(...sideLine(1))
  for (let i = 1; i < D.MOUTH_FRONT.steps; i++) {
    const th = D.MOUTH_FRONT.th * (1 - (2 * i) / D.MOUTH_FRONT.steps)
    const a = axisAt(D.MOUTH_FRONT.x)
    const { p } = hitSurface(f, D.hat([a[0], a[1], 0]), D.hdir(norm([Math.cos(th), D.MOUTH_FRONT.drop, Math.sin(th)])), 0.6)
    rough.push({ p, r: D.MOUTH_FRONT.r })
  }
  rough.push(...sideLine(-1).reverse())
  const cum = [0]
  for (let i = 1; i < rough.length; i++) cum.push(cum[i - 1]! + Math.hypot(...sub(rough[i]!.p, rough[i - 1]!.p)))
  const total = cum[cum.length - 1]!
  let line: V3[] = []
  const radii: number[] = []
  for (let i = 0, j = 0; i <= MOUTH_STEPS; i++) {
    const s = (i / MOUTH_STEPS) * total
    while (j < rough.length - 2 && cum[j + 1]! < s) j++
    const k = (s - cum[j]!) / (cum[j + 1]! - cum[j]! || 1)
    line.push(add(mul(rough[j]!.p, 1 - k), rough[j + 1]!.p, k))
    radii.push(rough[j]!.r * (1 - k) + rough[j + 1]!.r * k)
  }
  const snap = (p: V3): V3 => {
    let q = p
    for (let it = 0; it < 6; it++) q = add(q, gradient(f, ...q), -f(...q))
    return q
  }
  for (let pass = 0; pass < 8; pass++) {
    line = line.map((p, i) => (i === 0 || i === line.length - 1 ? p : snap(add(mul(p, 0.5), add(line[i - 1]!, line[i + 1]!), 0.25))))
    for (let i = 1; i < radii.length - 1; i++) radii[i] = (radii[i - 1]! + 2 * radii[i]! + radii[i + 1]!) / 4
  }
  const lineLocal = line.map(D.hlocal)
  const slitY = (x: number, z: number) => {
    let sw = 0
    let sy = 0
    for (const q of lineLocal) {
      const w = 1 / ((q[0] - x) ** 2 + (q[2] - z) ** 2 + 1e-4) ** 1.5
      sw += w
      sy += w * q[1]
    }
    return sy / sw
  }
  const upper: V3[] = []
  const surf = line.slice()
  const normals = line.map((p) => gradient(f, ...p))
  line.forEach((p, i) => {
    const n = normals[i]!
    const u = norm(tangent(add(up, fwd, 1.6 * Math.max(0, -dot(n, up))), n))
    upper.push(snap(add(p, u, radii[i]! * GROOVE.lip)))
  })
  const nearestOn = (P: V3[], p: V3): N2 => {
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
  const lineTaper = (t: number) => {
    const mid = Math.abs(t - 0.5) * 2
    return MOUTH_LINE.side + (MOUTH_LINE.front - MOUTH_LINE.side) * (1 - smooth(0.2, 0.5, mid)) + 0.017 * smooth(0.8, 1, mid)
  }
  const mouthC: V3 = mul(line.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 1 / line.length)
  const mouthR = Math.max(...line.map((q) => Math.hypot(...sub(q, mouthC)))) + 0.06
  const mouthCarve = (p: V3) => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return 0
    const [dg, tg] = nearestOn(surf, p)
    const rg = radiusAt(tg)
    const t = tg / MOUTH_STEPS
    const env = smooth(0, GROOVE.ends, t) * smooth(1, 1 - GROOVE.ends, t)
    let d = GROOVE.depth * rg * env * Math.exp(-((dg / (GROOVE.wide * rg)) ** 2))
    const [db, tb] = nearestOn(upper, p)
    const rb = radiusAt(tb)
    const lipEnv = smooth(GROOVE.lipSides[1], GROOVE.lipSides[0], Math.abs(tb / MOUTH_STEPS - 0.5) * 2) * env
    d -= GROOVE.bead.h * rb * lipEnv * Math.exp(-((db / (GROOVE.bead.w * rb)) ** 2))
    return d
  }
  const inside = (x: number, z: number) => {
    let d = Infinity
    let sign = 1
    const n = lineLocal.length
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const a = lineLocal[j]!
      const b = lineLocal[i]!
      const ex = b[0] - a[0]
      const ez = b[2] - a[2]
      const wx = x - a[0]
      const wz = z - a[2]
      const k = Math.min(1, Math.max(0, (wx * ex + wz * ez) / (ex * ex + ez * ez || 1)))
      d = Math.min(d, Math.hypot(wx - ex * k, wz - ez * k))
      if (a[2] > z !== b[2] > z && x < a[0] + ((z - a[2]) * ex) / (ez || 1e-9)) sign = -sign
    }
    return sign * d
  }
  const SLIT = D.SLIT
  /** the slit: negative inside (the cerdo's: right through the muzzle between the corners) */
  const slit = (p: V3) => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return 1
    const l = D.hlocal(p)
    const s = inside(l[0], l[2]) * D.K
    const inward = Math.max(0, -s)
    const lips = SLIT.h * smooth(SLIT.back, SLIT.back + SLIT.close, l[0])
    const upw = (l[1] - slitY(l[0], l[2])) * D.K
    const dy = Math.abs(upw) - Math.min(upw > 0 ? SLIT.hMax : SLIT.hMaxDown, lips + SLIT.grow * inward)
    return -smin(-dy, -s, SLIT.k)
  }
  const jawShare = (p: V3) => {
    const l = D.hlocal(p)
    const ramp = D.JAW.ramp + (D.JAW.rampBack - D.JAW.ramp) * (1 - smooth(SLIT.back - 0.03, SLIT.back + 0.02, l[0]))
    return smooth(-ramp, ramp, slitY(l[0], l[2]) - l[1]) * smooth(D.JAW.fade[0], D.JAW.fade[1], l[0])
  }
  const nostrilLine = (p: V3): [number, number, number, number] | null => {
    let best: [number, number, number, number] | null = null
    let bv = Infinity
    const { k, edge } = NOSTRIL_INK
    const r0 = NOSTRIL.r[0] * D.K * nk
    const r1 = NOSTRIL.r[1] * D.K * nk
    for (const v of ovals) {
      const q = sub(v.c, p)
      // (only on the disc itself: further along its normal, the muzzle's top behind it projected onto a nostril)
      if (Math.abs(dot(q, v.n)) > 0.016 || Math.hypot(...q) > 0.07) continue
      const o = add(mul(v.along, (dot(q, v.along) * k * r1) / r0), v.across, dot(q, v.across) * k)
      const w = edge - k * r1
      const val = Math.hypot(...o) + w
      if (val < bv && val < edge + k * NOSTRIL_INK.reach) {
        bv = val
        best = [o[0], o[1], o[2], w]
      }
    }
    return best
  }
  const lineAt = (p: V3): [number, number, number, number] => {
    const nl = nostrilLine(p)
    if (nl) return nl
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return [0.1, 0, 0, 0]
    let best: [number, number, number, number] = [0.1, 0, 0, 0]
    let bd = Infinity
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i]!
      const ab = sub(line[i + 1]!, a)
      const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
      const c = add(a, ab, k)
      const off = sub(c, p)
      const d = dot(off, off)
      if (d >= bd) continue
      bd = d
      const n = norm(add(mul(normals[i]!, 1 - k), normals[i + 1]!, k))
      const t = tangent(off, n)
      best = [t[0], t[1], t[2], lineTaper((i + k) / (line.length - 1))]
    }
    // (and only near the line itself: on the slim muzzle the top lies right over the line, where the offset's part
    // along the surface is short however far through the muzzle the line is, and drew a second line up there)
    return Math.hypot(best[0], best[1], best[2]) + best[3] > LINE_FAR || bd > LINE_NEAR ** 2 ? [0.1, 0, 0, 0] : best
  }
  const near = (g: Part, p: V3, m: number) => Math.hypot(p[0] - g.bc[0], p[1] - g.bc[1], p[2] - g.bc[2]) - g.br < m
  const nearest = (list: Part[], p: V3, m: number) => {
    let d = 1
    for (const g of list) if (near(g, p, m)) d = Math.min(d, g.dist(...p))
    return d
  }
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      const p: V3 = [x, y, z]
      let d = base(x, y, z)
      for (const s of sockets) d = -smin(-d, Math.hypot(x - s.c[0], y - s.c[1], z - s.c[2]) - s.r, 0.025)
      d += mouthCarve(p)
      d = -smin(-d, slit(p), 0.006)
      for (const o of nostrils) if (near(o, p, 0.03)) d = -smin(-d, o.dist(x, y, z), 0.01)
      return d
    }
  const inkAt = (p: V3) => {
    const depth = Math.max(0, -f(...p))
    return slit(p) < 0.008 ? SLIT_LIP - SLIT_INK * depth : 1
  }
  const shadeAt = (p: V3) => {
    if (nearest(nostrils, p, 0.03) > 0.01) return 1
    const k = Math.min(1, Math.max(0, -f(...p) / NOSTRIL_SHADE.depth))
    return 1 - NOSTRIL_SHADE.dark * k * k * (3 - 2 * k)
  }
  const nose = D.hat(D.snoutToHead([D.SN_LEN, 0, 0]))
  // the bite point: the middle of the mouth's front, between the lips
  const bite = line[Math.round(MOUTH_STEPS / 2)]!
  return { eyes, nose, bite, mouth: line, normals, carve, inkAt, lineAt, shadeAt, jawShare, up }
}

// ── tusks (shape C) ────────────────────────────────────────────────────────────
/**
 * The boar's lower tusks: each a curved cream cone rooted inside the lower lip a third of the way from the corner to
 * the front, leaving the mouth along its line (so the shut lips close round it) and curving up, out and back past the
 * upper lip, its tip clear of the muzzle. Meshed on its own (design space), riding the jaw.
 */
function tuskMesh(D: Design, f: Field, mouth: V3[], normals: V3[], up: V3): THREE.BufferGeometry {
  const fwd = D.hdir([1, 0, 0])
  const K = D.K
  const parts: Part[] = []
  for (const side of [1, -1]) {
    const i = side === 1 ? Math.round(MOUTH_STEPS * 0.17) : Math.round(MOUTH_STEPS * 0.83)
    const m = mouth[i]!
    const n0 = norm(normals[i]!)
    const out = norm(tangent([0, 0, side], up))
    const pts: V3[] = [add(add(m, n0, -0.03 * K), up, -0.018 * K), add(m, n0, 0.002), add(add(add(m, out, 0.02 * K), up, 0.04 * K), fwd, -0.004 * K), add(add(add(m, out, 0.03 * K), up, 0.068 * K), fwd, -0.03 * K)]
    const r = [0.011 * K, 0.0105 * K, 0.0085 * K, 0.0025 * K]
    // the tip and its curve stay clear of the muzzle's side
    for (const j of [2, 3]) for (let it = 0; it < 30 && f(...pts[j]!) < r[j]! + 0.006; it++) pts[j] = add(pts[j]!, out, 0.003)
    parts.push(tube(side === 1 ? 'tuskL' : 'tuskR', pts, r, 0))
  }
  const field: Field = (x, y, z) => Math.min(parts[0]!.dist(x, y, z), parts[1]!.dist(x, y, z))
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, p.bc[i]! - p.br - 0.01)
      max[i] = Math.max(max[i]!, p.bc[i]! + p.br + 0.01)
    }
  return surfaceNets(field, min, max, 0.0032)
}

// ── flaps and cards ─────────────────────────────────────────────────────────────
const tint = (rgb: Rgb, k: number): Rgb => [Math.min(255, rgb[0] * k), Math.min(255, rgb[1] * k), Math.min(255, rgb[2] * k)]
/** the share of sampled outline flaps kept, per bone (BONES order): a sparse fringe on the back half and the haunches,
 * the cheeks' short fringe (head) and the ears' edges */
const FLAP_KEEP = [0.12, 0.08, 0.16, 0.1, 0.1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]

function bodyFlaps(
  D: Design,
  body: THREE.BufferGeometry,
  tiles: Tiles,
  s: OutlineFlapSettings,
  weights: (p: V3) => Float64Array,
  avoid: { p: V3; r: number }[],
  P: PaletteSpec,
): Flap[][] {
  const G = D.S.size
  const toward = norm([-1, -0.45, 0])
  const wAt = (p: V3) => weights(mul(p, 1 / G))
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (avoid.some((a) => Math.hypot(p[0] - a.p[0], p[1] - a.p[1], p[2] - a.p[2]) < a.r)) return null
      const r = regionAt(tiles, p)
      const w = wAt(p)
      const b = dominant(w)
      if (r === 'hoof' || r === 'socks' || r === 'stripe1' || r === 'stripe2' || r === 'mane') return null
      if (b === JAW_BONE || b >= 6) return null
      const l = D.hlocal(mul(p, 1 / G))
      // the head: only the cheeks' back and the jowls (behind the eyes, under them), never the muzzle or the brow
      if (b === HEAD_BONE && (l[0] > 0.02 || l[1] > 0.0)) return null
      if (b === 1 && w[1]! < 0.9) return null
      if (b === 0 && w[0]! < 0.9) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? P.colors[r] : null
    },
    (p) => {
      const b = dominant(wAt(p))
      if (b === 3 || b === 4) return [0, 1, 0]
      return toward
    },
    17,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const b = dominant(wAt(f.p))
    // none on the belly line
    if (b === 0 && f.n[1] < 0.3 && f.n[0] > -0.55) continue
    if (b === 3 || b === 4) {
      f.scale *= 0.55
      f.lift *= 0.5
    } else if (b === HEAD_BONE) {
      // the cheeks' fringe: short, lying back
      f.scale *= 0.75
      f.lift *= 0.7
    } else if (f.n[1] > 0.6) {
      f.scale *= 0.7
      f.lift *= 0.5
    }
    out[b]!.push(f)
  }
  return out
}

/** One mane bristle card: its root on the ridge (real, rest pose), the bone it rides, and the card. */
export interface ManeCard {
  root: V3
  bone: number
  flap: Flap
}

/** The mane's bristle cards along the ridge's top (real), in `rows` rows either side of the spine, longest at the
 * withers, lying back along the topline at rest (the threat display stands them up on their own hinges). */
function maneCards(D: Design, f: Field, top: V3[], us: number[], weights: (p: V3) => Float64Array, P: PaletteSpec): ManeCard[] {
  const S = D.S
  const G = S.size
  const C = S.cards
  const rand = seeded(41)
  const out: ManeCard[] = []
  const M = S.mane
  for (let i = 0; i < C.n; i++) {
    const u = (i + 0.5) / C.n
    // along the ridge's top line
    const t = u * (top.length - 1)
    const j = Math.min(top.length - 2, Math.floor(t))
    const a = top[j]!
    const b = top[j + 1]!
    const k = t - j
    const along = norm(sub(b, a))
    const row = C.rows > 1 ? (i % C.rows === 0 ? 1 : -1) : 0
    const guess: V3 = add(add(mul(a, 1 - k), b, k), [0, 0, 1], row * 0.012)
    const { p, n } = hitSurface(f, add(guess, [0, 0.2, 0], 1), [0, -1, 0], 0.5)
    const nn = norm(add(norm(n), [0, 0, 1], row * 0.35))
    const uu = us[j]! + (us[j + 1]! - us[j]!) * k
    // longest over the withers, shorter on the crown and the rump
    const size = uu < M.peak ? 0.6 + 0.55 * smooth(0, M.peak, uu) : 1.15 - 0.55 * smooth(M.peak, 1, uu)
    const dir = norm(add(along, [0, 0.35, 0]))
    const w = weights(p)
    // the head's cards ride the head, the neck's the neck, the rest the body
    const bone = w[HEAD_BONE]! > 0.5 ? HEAD_BONE : w[NECK_BONE]! > w[ROOT_BONE]! ? NECK_BONE : ROOT_BONE
    const root = mul(p, G)
    const shade = 0.9 + rand() * 0.2
    out.push({
      root,
      bone,
      flap: { p: [0, 0, 0], n: nn, dir, lift: C.lift + (rand() - 0.5) * 0.15, color: tint(rand() < 0.2 ? P.colors.grizzle : P.colors.mane, shade), scale: size * (0.9 + rand() * 0.2) },
    })
  }
  return out
}

/** the tail's tassel: a few thin cards fanned round the tip, hanging */
function tailCards(D: Design, P: PaletteSpec): Flap[][] {
  const S = D.S
  const G = S.size
  const out: Flap[][] = BONES.map(() => [])
  const rand = seeded(29)
  const n = S.tail.length
  const tip = S.tail[n - 1]!
  const dirT = norm(sub(tip, S.tail[n - 2]!))
  const a = norm(cross(dirT, [1, 0, 0]))
  const b = cross(dirT, a)
  const cards = 8
  for (let i = 0; i < cards; i++) {
    const th = (i / cards) * Math.PI * 2 + (rand() - 0.5) * 0.3
    const side = add(mul(a, Math.cos(th)), b, Math.sin(th))
    const dir = norm(add(dirT, side, 0.35))
    out[TAIL_BONE]!.push({
      p: mul(add(tip, dirT, 0.002), G),
      n: norm(tangent(side, dir)),
      dir,
      lift: 0,
      color: tint(P.colors.mane, 0.9 + rand() * 0.2),
      scale: 0.8 + rand() * 0.3,
    })
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Jabali {
  /** the whole body (real size), skinned to BONES; it carries `ink`, `inkLine`, `shade` and `planeBias` */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  eyeScale: number
  flaps: Flap[][]
  /** the tail's tassel cards per bone */
  cards: Flap[][]
  /** the mane's bristle cards, each on a hinge at its root */
  mane: ManeCard[]
  /** shape C's tusks (real, rest pose), riding the jaw; null otherwise */
  tusks: THREE.BufferGeometry | null
  /** each bone's pivot (rest, real) and the jaw's rest offset under the head's pivot (lifted shut) */
  pivots: V3[]
  jawRest: V3
  /** the front of the mouth between the lips (rest, real) */
  bite: V3
  /** the real height of the withers (for framing) */
  withersY: number
  /** the eat clip's reach (× its neck and nod): the head's underside just meets the ground as the mouth opens */
  reach: number
  /** the eat clip's jaw opening (× the adult's) */
  gape: number
}

function bounds(parts: Part[], pad: number): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, p.bc[i]! - p.br - pad)
      max[i] = Math.max(max[i]!, p.bc[i]! + p.br + pad)
    }
  min[1] = Math.max(min[1]!, -0.03)
  min[2] = Math.max(min[2]!, -0.4)
  max[2] = Math.min(max[2]!, 0.4)
  return { min, max }
}

/** the disc's face keeps its tiles on the forward plane right out to the rim; the brow's seam moves up onto the crown;
 * the legs' lower parts never take the up plane's tiles */
const DISC_BIAS = 0.5
const BROW_BIAS = 0.4
const LEG_UP_BIAS = 0.5
const EAR_CUP_INK = { u0: 0.5, ur: 0.4, r: 0.66, rose: 0.0039, slope: 0.01 }
const EAR_CUP_SHADE = { dark: 0.3, depth: 0.012 }

/** `simplify`: null keeps the mesher's full grid (?mesh=full). */
export function buildJabali(variant: JabaliVariant, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Jabali {
  const D = design(SHAPES[variant])
  const S = D.S
  const G = S.size
  const P = paletteOf(variant)
  const base = bodyParts(D)
  const plain0 = jabaliField(base)
  const ridge = maneRidge(D, plain0)
  const parts = [...base, ridge.part]
  const plain = jabaliField(parts)
  const F = face(D, plain)
  const f = F.carve(plain)
  const b = bounds(parts, 0.04)
  // (a cría's cell shrinks with it, so its slit and features keep the adult's cells)
  const body = surfaceNets(f, b.min, b.max, (MESH_CELL * S.grown) / G)
  const weights = skinner(D, parts, F.jawShare)
  const pos = body.attributes.position as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const shade = new Float32Array(pos.count)
  const bias = new Float32Array(pos.count * 3)
  const snout = parts.find((q) => q.name === 'snout')!
  const earSolids = [earPart(D, 1).solid, earPart(D, -1).solid]
  const sInfo: PartInfo = { t: 0, a: 0, r: 0 }
  const eInfo: PartInfo = { t: 0, a: 0, r: 0 }
  const rimInk = (p: V3) => {
    if (Math.hypot(p[0] - snout.bc[0], p[1] - snout.bc[1], p[2] - snout.bc[2]) > snout.br || snout.dist(...p) > 0.02) return 1
    snout.info(...p, sInfo)
    const radial = Math.max(-RIM_INK.discMax, Math.min(RIM_INK.ring, RIM_INK.disc * (sInfo.r - RIM_INK.r)))
    return RIM_INK_BELOW - 0.0002 + Math.max(RIM_INK.scale * (RIM_INK.t - sInfo.t), radial)
  }
  const lock = new Uint8Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    ink[i] = Math.min(F.inkAt(p), rimInk(p))
    inkLine.set(F.lineAt(p), i * 4)
    let sh = F.shadeAt(p)
    for (const e of earSolids) {
      if (Math.hypot(p[0] - e.bc[0], p[1] - e.bc[1], p[2] - e.bc[2]) > e.br) continue
      const ed = e.dist(...p)
      const k = Math.min(1, Math.max(0, -ed / EAR_CUP_SHADE.depth))
      sh = Math.min(sh, 1 - EAR_CUP_SHADE.dark * k * k * (3 - 2 * k))
      if (ed < 0.012) {
        e.info(...p, eInfo)
        if (eInfo.a > -0.2) {
          const { u0, ur, r, rose, slope } = EAR_CUP_INK
          const c = 1 - (eInfo.r / r) ** 2 - ((eInfo.t - u0) / ur) ** 6
          ink[i] = Math.min(ink[i]!, rose + Math.max(0, -c * slope))
        }
      }
    }
    if (p[1] < S.hoof.top + 0.01)
      for (const k of LEGS) {
        const [x, , z] = legPts(D, k)[2]!
        if (Math.abs(p[0] - x) > 0.07 || Math.abs(p[2] - z) > 0.025) continue
        sh = Math.min(sh, 1 - 0.5 * (1 - smooth(0.003, 0.012, Math.abs(p[2] - z))) * smooth(x + 0.012, x + 0.03, p[0]))
      }
    shade[i] = sh
    const w = weights(p)
    const l = D.hlocal(p)
    bias[i * 3] = DISC_BIAS * smooth(D.SN_LEN - 0.03, D.SN_LEN - 0.01, D.headToSnout(l)[0])
    const brow = BROW_BIAS * (w[HEAD_BONE]! + w[JAW_BONE]!) * smooth(-0.1, -0.07, l[0])
    bias[i * 3] = bias[i * 3]! + brow
    bias[i * 3 + 2] = brow
    let legW = 0
    for (let g = 6; g < 14; g++) legW += w[g]!
    bias[i * 3 + 1] = -LEG_UP_BIAS * legW * smooth(0.2, 0.14, p[1])
    const line = inkLine.subarray(i * 4, i * 4 + 3)
    lock[i] = ink[i]! < INK_KEEP || Math.hypot(line[0]!, line[1]!, line[2]!) + Math.min(0, inkLine[i * 4 + 3]!) < INK_KEEP || shade[i]! < 0.999 ? 1 : 0
  }
  // to real size (the ink, line and shade stay as built: they are read by value, not against positions)
  body.scale(G, G, G)
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  body.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  addSkin(body, weights, G)
  const minR = mul(b.min, G)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil(((b.max[i]! - b.min[i]!) * G) / VOX) + 1) as V3
  const tiles = paint(parts, G, minR, dims, painter(D, P, ridge.part))
  const eyes: EyeSpec[] = F.eyes.map((e) => ({ ...e, p: mul(e.p, G) }))
  const avoid = [
    ...eyes.map((e) => ({ p: e.p, r: 0.1 * S.eye })),
    { p: mul(F.nose, G), r: 0.2 * G },
    ...F.mouth.map((p) => ({ p: mul(p, G), r: 0.05 })),
    { p: mul(S.tail[0]!, G), r: 0.1 },
  ]
  const flaps = bodyFlaps(D, body, tiles, flapSettings, weights, avoid, P)
  const mane = maneCards(D, f, ridge.top, ridge.u, weights, P)
  let tusks: THREE.BufferGeometry | null = null
  if (S.tusks) {
    tusks = tuskMesh(D, f, F.mouth, F.normals, F.up)
    tusks.scale(G, G, G)
  }
  const rest: V3[] = [
    [0, 0, 0],
    S.neckPivot,
    S.poll,
    earPart(D, 1).base,
    earPart(D, -1).base,
    S.tail[0]!,
    ...LEGS.map((k) => legPts(D, k)[0]!),
    ...LEGS.map((k) => legPts(D, k)[1]!),
    D.hat(D.JAW_HINGE),
  ]
  const pivots = rest.map((p) => mul(p, G))
  const jawRest = add(sub(pivots[JAW_BONE]!, pivots[HEAD_BONE]!), D.hdir([0, 1, 0]), JAW_LIFT * G)
  const reach = solveReach(body, pivots, jawRest, S.gape)
  return {
    body: simplify ? simplifyMesh(body, { ...simplify, error: simplify.error * S.grown }, lock) : body,
    tiles,
    eyes,
    eyeScale: S.eye,
    flaps,
    cards: tailCards(D, P),
    mane,
    tusks,
    pivots,
    jawRest,
    bite: mul(F.bite, G),
    withersY: (S.withers.c[1] + S.withers.r[1]) * G,
    reach,
    gape: S.gape,
  }
}

/** The eat clip's reach for this shape: posed at the take (EAT_TIMES.open) by forward kinematics, the lowest point of
 * the head's own skin should sit just above the ground (a bisection on the reach). */
function solveReach(body: THREE.BufferGeometry, pivots: V3[], jawRest: V3, gape: number): number {
  const bones = BONES.map(() => new THREE.Bone())
  bones.forEach((b, i) => {
    const parent = BONE_PARENT[i]!
    const pv = pivots[i]!
    const pp: V3 = parent < 0 ? [0, 0, 0] : pivots[parent]!
    b.position.set(pv[0] - pp[0], pv[1] - pp[1], pv[2] - pp[2])
    if (parent >= 0) bones[parent]!.add(b)
  })
  const pos = body.attributes.position as THREE.BufferAttribute
  const si = body.attributes.skinIndex as THREE.BufferAttribute
  const sw = body.attributes.skinWeight as THREE.BufferAttribute
  const head: number[] = []
  for (let i = 0; i < pos.count; i += 3) if ((si.getX(i) === HEAD_BONE || si.getX(i) === JAW_BONE) && sw.getX(i) > 0.7) head.push(i)
  const hp = pivots[HEAD_BONE]!
  const q = new THREE.Vector3()
  const lowest = (reach: number) => {
    applyPose(bones, eatPose(EAT_TIMES.open, 0, JABALI_AMOUNT, reach, gape), jawRest)
    bones[0]!.updateMatrixWorld(true)
    const m = bones[HEAD_BONE]!.matrixWorld
    let low = Infinity
    for (const i of head) {
      q.set(pos.getX(i) - hp[0], pos.getY(i) - hp[1], pos.getZ(i) - hp[2]).applyMatrix4(m)
      low = Math.min(low, q.y)
    }
    return low
  }
  // (from low: a cría's big head on short legs reaches the ground with little bend)
  let lo = 0.1
  let hi = 2.0
  for (let it = 0; it < 18; it++) {
    const mid = (lo + hi) / 2
    if (lowest(mid) > EAT_GROUND) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}
/** how high the head's lowest point stays over the ground as the mouth opens on the root */
const EAT_GROUND = 0.012

// ── pose ────────────────────────────────────────────────────────────────────
export interface JabaliPose {
  /** whole-body bob (real units), breath, roll (rad) and a slide forward (the threat's charge, real units) */
  bob: number
  breath: number
  roll: number
  charge: number
  /** the body's pitch (rad, + = nose up: a skid back on the haunches) */
  pitch: number
  /** neck raise and head nod (rad, + = up), head turn (+ = toward the jabalí's left) */
  neck: number
  nod: number
  headYaw: number
  /** per ear [left, right]: lean back and splay out (rad) */
  earBack: [number, number]
  earOut: [number, number]
  /** tail: swing to the side and lift (rad) */
  tailSwing: number
  tailLift: number
  hip: [number, number, number, number]
  knee: [number, number, number, number]
  /** the jaw: open (rad) and a sideways grind (rad) */
  jaw: number
  jawSide: number
  /** the mane's bristles: 0 lying back … 1 standing up */
  mane: number
}

export const FROZEN: JabaliPose = {
  bob: 0,
  breath: 1,
  roll: 0,
  charge: 0,
  pitch: 0,
  neck: 0,
  nod: 0,
  headYaw: 0,
  earBack: [0, 0],
  earOut: [0, 0],
  tailSwing: 0,
  tailLift: 0,
  hip: [0, 0, 0, 0],
  knee: [0, 0, 0, 0],
  jaw: 0,
  jawSide: 0,
  mane: 0,
}

export interface JabaliAmount {
  legs: number
  head: number
  ears: number
  tail: number
  bob: number
  mane: number
  rate: number
}
export const JABALI_AMOUNT: JabaliAmount = { legs: 1, head: 1, ears: 1, tail: 1, bob: 1, mane: 1, rate: 1 }

/** one stride (s): quick short steps */
const STRIDE = 0.56
const LEG_PHASE = [0, Math.PI, Math.PI, 0]

/** The trot (the jabalí's walk): quick short diagonal steps, the head carried low and bobbing, the ears flicking. */
export function walkPose(t: number, headYaw = 0, a: JabaliAmount = JABALI_AMOUNT): JabaliPose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  const hip = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.42 : 0.38) * Math.sin(ph + o)) as JabaliPose['hip']
  const knee = LEG_PHASE.map((o) => a.legs * 0.95 * Math.max(0, Math.cos(ph + o)) ** 1.3) as JabaliPose['knee']
  const pop = Math.max(0, Math.sin(2 * ph))
  return {
    ...FROZEN,
    bob: -a.bob * 0.012 * (1 - Math.cos(2 * ph)) + a.bob * 0.02 * pop,
    breath: 1 + 0.008 * Math.sin((2 * Math.PI * t) / 3.4),
    roll: a.bob * 0.04 * Math.sin(ph),
    // the head low and a little forward, nodding with each footfall
    neck: a.head * (-0.1 + 0.03 * Math.sin(2 * ph + 1.1)),
    nod: a.head * (-0.04 + 0.06 * Math.sin(2 * ph + 0.3)),
    headYaw: headYaw + a.head * 0.04 * Math.sin(ph),
    earBack: [a.ears * 0.2 * Math.sin(2 * ph - 1.2), a.ears * 0.2 * Math.sin(2 * ph - 0.9)],
    earOut: [a.ears * 0.08 * Math.sin(ph + 0.4), -a.ears * 0.08 * Math.sin(ph + 0.4)],
    tailSwing: a.tail * 0.4 * Math.sin(ph + 0.9),
    tailLift: a.tail * 0.12 * Math.sin(2 * ph + 0.5),
    hip,
    knee,
    mane: a.mane * 0.1,
  }
}

/** Standing about: sniffing the air (quick little nods, the snout up), the head looking round, the ears flicking one
 * at a time, a flick of the tail; a slow breath. */
export function idlePose(t: number, headYaw = 0, a: JabaliAmount = JABALI_AMOUNT): JabaliPose {
  const looks: N2[] = [
    [0, 0],
    [0.35, 0.08],
    [0.35, -0.05],
    [-0.3, 0.12],
    [0, -0.04],
  ]
  const hold = 1.6
  const i = Math.floor(t / hold)
  const k = Math.min(1, (t - i * hold) / 0.3)
  const ease = k * k * (3 - 2 * k)
  const from = looks[(i + looks.length - 1) % looks.length]!
  const to = looks[i % looks.length]!
  const look = [from[0] + (to[0] - from[0]) * ease, from[1] + (to[1] - from[1]) * ease]
  const flick = (period: number, at: number) => {
    const x = ((t % period) / period - at) * period
    return x > 0 ? Math.exp(-x * 6) * Math.min(1, x * 20) : 0
  }
  // a sniff every 3.3 s: the snout lifts and twitches in quick little nods
  const sn = t % 3.3
  const sniffOn = smooth(1.9, 2.1, sn) * (1 - smooth(2.7, 2.9, sn))
  const sniff = sniffOn * Math.sin(((sn - 1.9) / 0.9) * Math.PI * 10)
  const sw = (t % 2.9) / 2.9
  const wiggle = Math.sin(sw * Math.PI * 8) * Math.exp(-(((sw - 0.4) / 0.12) ** 2))
  const breath = Math.sin((2 * Math.PI * t) / 3.0)
  return {
    ...FROZEN,
    bob: a.bob * -0.004 * (1 - breath),
    breath: 1 + a.bob * 0.012 * breath,
    neck: a.head * (0.02 * breath + 0.3 * look[1]! + 0.08 * sniffOn),
    nod: a.head * (0.4 * look[1]! + 0.12 * sniffOn + 0.03 * sniff),
    headYaw: headYaw + a.head * look[0]!,
    earBack: [a.ears * 0.5 * flick(3.1, 0.2), a.ears * 0.5 * flick(3.7, 0.6)],
    earOut: [a.ears * 0.05 * Math.sin(t * 0.9), a.ears * 0.05 * Math.sin(t * 0.7 + 1)],
    tailSwing: a.tail * 0.5 * wiggle,
    tailLift: a.tail * 0.1 * Math.abs(wiggle),
    jaw: a.head * 0.02 * Math.max(0, sniff),
    mane: a.mane * 0.1,
  }
}

/** a keyframed value: [time, value] pairs, eased between them, held before the first and after the last */
const keyed = (tab: N2[], t: number) => {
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

/** one feed (s) */
export const EAT = 7.2
/** the eat clip's key times (s): the root is taken (the lips close on it) at `take`, gone at `gone` */
export const EAT_TIMES = { take: 3.55, gone: 6.4, open: 3.1 }
/** the reach: the neck lowered and the head nodded down so the disc ploughs the ground in front of the fore hooves */
const ROOT = { neck: -0.3, nod: -0.42, hipF: [0.12, -0.04] as N2 }

/**
 * Rooting: the head goes down (–0.7 s) and the snout ploughs forward through the ground in short shoves, the head
 * swinging side to side (–2.5 s); it noses the paper root up, the jaw opens wide (–3.2 s) and closes on it (3.55 s);
 * the head comes up with the root held across the mouth and chews it down (–6.4 s), the jaw opening and grinding.
 */
export function eatPose(t: number, headYaw = 0, a: JabaliAmount = JABALI_AMOUNT, reach = 1, gape = 1): JabaliPose {
  const u = (t * a.rate) % EAT
  const down = keyed(
    [
      [0, 0],
      [0.7, 1],
      [3.6, 1],
      [4.3, 0.15],
    ],
    u,
  )
  // ploughing: short forward shoves of the snout along the ground, swinging side to side
  const plough = smooth(0.6, 0.8, u) * (1 - smooth(2.6, 3.0, u))
  const pp = 2 * Math.PI * 2.4 * u
  const shove = Math.max(0, Math.sin(pp))
  // the take: the mouth opens wide on the root, then snaps shut on it
  const open = keyed(
    [
      [2.4, 0],
      [3.0, 1],
      [3.4, 1],
      [3.55, 0.12],
    ],
    u,
  )
  // (the snout stays lifted onto the root from the opening until the head comes up)
  const hold = keyed(
    [
      [2.4, 0],
      [3.0, 1],
      [3.7, 1],
      [4.3, 0],
    ],
    u,
  )
  const chewOn = smooth(4.1, 4.3, u) * (1 - smooth(6.2, 6.5, u))
  const cp = 2 * Math.PI * 2.2 * (u - 4.1)
  const chewOpen = chewOn * (0.5 - 0.5 * Math.cos(cp))
  const grind = chewOn * Math.sin(cp - 0.8)
  const breath = Math.sin((2 * Math.PI * t) / 3.2)
  const wg = smooth(5.0, 5.1, u) * (1 - smooth(5.6, 5.8, u))
  return {
    ...FROZEN,
    bob: a.bob * (-0.004 * (1 - breath) - 0.01 * down),
    breath: 1 + a.bob * 0.012 * breath,
    neck: a.head * (ROOT.neck * reach * down + 0.03 * plough * shove + 0.04 * chewOpen),
    // (as it opens, the snout lifts a touch, so the open mouth turns toward the root)
    nod: a.head * (ROOT.nod * reach * down + 0.13 * plough - 0.03 * plough * shove + 0.16 * hold - 0.03 * chewOpen + 0.05 * chewOn),
    headYaw: headYaw * (1 - down) + a.head * (0.14 * plough * Math.sin(pp * 0.5) + 0.05 * grind),
    earBack: [a.ears * (0.15 * down + 0.1 * plough * shove), a.ears * (0.15 * down + 0.1 * plough * shove)],
    earOut: [a.ears * 0.05 * grind, -a.ears * 0.05 * grind],
    tailSwing: a.tail * 0.45 * wg * Math.sin(2 * Math.PI * 4 * u),
    tailLift: a.tail * 0.06 * wg,
    hip: [a.legs * ROOT.hipF[0] * down, a.legs * ROOT.hipF[1] * down, 0, 0],
    jaw: a.head * gape * (0.55 * open + 0.2 * chewOpen),
    jawSide: a.head * 0.06 * grind,
    mane: a.mane * 0.1,
  }
}

/** one display (s) */
const THREAT = 5.2
/**
 * The threat display: the mane bristles up and the head drops low, ears back (–0.7 s); the jaw clacks four times
 * (–1.9 s); a short charge forward on quick legs (–2.6 s) and a stop, skidding back on the haunches (–3.0 s); a last
 * clack and a huff; then it settles, backing off to where it stood (–5.2 s), the mane lying down.
 */
export function threatPose(t: number, headYaw = 0, a: JabaliAmount = JABALI_AMOUNT): JabaliPose {
  const u = (t * a.rate) % THREAT
  const bristle = keyed(
    [
      [0, 0],
      [0.5, 1],
      [4.0, 1],
      [4.9, 0],
    ],
    u,
  )
  const low = keyed(
    [
      [0, 0],
      [0.6, 1],
      [3.9, 1],
      [4.6, 0],
    ],
    u,
  )
  // the clacks: quick open-and-snap
  let clack = 0
  for (const at of [0.8, 1.1, 1.4, 1.7, 3.15]) {
    const x = u - at
    if (x < 0 || x > 0.25) continue
    clack = Math.max(clack, x < 0.12 ? smooth(0, 0.12, x) : 1 - smooth(0.12, 0.2, x))
  }
  // the charge: a quick dash forward and a stop, then backing off slowly
  const charge = keyed(
    [
      [1.9, 0],
      [2.55, 1],
      [3.4, 1],
      [5.0, 0],
    ],
    u,
  )
  const running = smooth(1.85, 1.95, u) * (1 - smooth(2.5, 2.6, u))
  const backing = smooth(3.5, 3.7, u) * (1 - smooth(4.8, 5.0, u))
  const ph = 2 * Math.PI * (u / 0.3)
  const bph = 2 * Math.PI * (u / 0.7)
  const skid = Math.max(0, 1 - Math.abs(u - 2.65) / 0.25)
  const steps = running + 0.5 * backing
  const legPh = running > 0 ? ph : -bph
  const hip = LEG_PHASE.map((o, i) => a.legs * steps * (i < 2 ? 0.5 : 0.45) * Math.sin(legPh + o)) as JabaliPose['hip']
  const knee = LEG_PHASE.map((o) => a.legs * steps * 1.0 * Math.max(0, Math.cos(legPh + o)) ** 1.3) as JabaliPose['knee']
  const huff = Math.max(0, 1 - Math.abs(u - 3.3) / 0.2)
  return {
    ...FROZEN,
    bob: a.bob * (0.025 * running * Math.max(0, Math.sin(2 * ph)) - 0.012 * low),
    charge: 0.38 * charge,
    pitch: 0.06 * skid - 0.03 * low,
    neck: a.head * (-0.22 * low),
    nod: a.head * (-0.16 * low + 0.12 * clack + 0.06 * huff),
    headYaw: headYaw * (1 - low) + a.head * 0.06 * Math.sin(u * 3.1) * low,
    earBack: [a.ears * 0.6 * low, a.ears * 0.6 * low],
    earOut: [a.ears * 0.15 * low, -a.ears * 0.15 * low],
    tailSwing: a.tail * 0.3 * Math.sin(u * 14) * low,
    tailLift: a.tail * 0.5 * low,
    hip: [hip[0] + a.legs * 0.25 * skid, hip[1] + a.legs * 0.25 * skid, hip[2] + a.legs * 0.15 * skid, hip[3] + a.legs * 0.15 * skid],
    knee,
    jaw: a.head * 0.38 * clack,
    mane: a.mane * (0.1 + 0.9 * bristle),
  }
}

/** the hinge (rad) the mane's bristles turn through from lying back to standing up */
export const MANE_RAISE = 1.0

/** Sets the rig's bones (in BONES order) to a pose; `jawRest` from the model (the jaw lifted shut under the head). */
export function applyPose(bones: THREE.Bone[], pose: JabaliPose, jawRest: V3) {
  const [root, neck, head, earL, earR, tail] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  root.position.set(pose.charge, pose.bob, 0)
  root.rotation.set(pose.roll, 0, pose.pitch)
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  neck.rotation.set(0, 0, pose.neck)
  head.rotation.set(0, -pose.headYaw, pose.nod, 'YZX')
  earL.rotation.set(pose.earOut[0], 0, pose.earBack[0])
  earR.rotation.set(-pose.earOut[1], 0, pose.earBack[1])
  tail.rotation.set(0, pose.tailSwing, -pose.tailLift)
  for (let i = 0; i < 4; i++) {
    bones[6 + i]!.rotation.set(0, 0, pose.hip[i]!)
    bones[10 + i]!.rotation.set(0, 0, -pose.knee[i]!)
  }
  const jaw = bones[JAW_BONE]!
  jaw.position.set(jawRest[0], jawRest[1], jawRest[2])
  jaw.rotation.set(0, pose.jawSide, -pose.jaw, 'YZX')
}

/** blinks: how shut the eyes are at time t (0 open … 1 shut) */
const BLINKS = [1.3, 4.6, 7.8, 8.1, 11.5]
const BLINK_PERIOD = 13.4
const BLINK = { close: 0.07, hold: 0.04, open: 0.13 }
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
