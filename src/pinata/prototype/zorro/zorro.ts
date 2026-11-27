// PROTOTYPE — el zorro, the piñata fox, rebuilt on the current pipeline (the redo of the project's first piñata, the
// old fox in ../pretztail, which stays as it was). Built procedurally once, standing, then posed by bones. A small, slim,
// light canid from the photos in docs/reference/animals/zorro/: a long low body on slender legs with small neat paws
// under its mass, a delicate head with a narrow pointed muzzle, upright triangular ears (sized from the photos: about
// half the head's length), and a very bushy brush tail about 2/3 of the body's length, carried low and straight out.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): chest, withers, loin, croup and forechest masses, the neck
//             tube, the head (a cranium, a slight brow, cheek ruffs, a narrow tapering muzzle, a small nose pad, the
//             lower jaw and chin), the ears (tubes with a triangular radius profile, a cup tube sunk into their front),
//             the brush tail (a fat tube along a curve), four 4-point legs (unioned with a tiny blend) on small paws.
//             Eye sockets, comma nostrils and the mouth (the xolo's slit right through the muzzle in front of the
//             corners, the lips pressed shut at rest by the jaw's rest pose) are carved in.
//             Zorro space: +x forward (muzzle), +y up (the ground is y = 0), +z the fox's left; world units (the old fox's).
//   variant — the four kept pairings (?variant=AA|AB|CA|CB, the user's picks): a shape, then the colours it wears.
//             AA the gray fox (zorra gris) and CA the red fox's build, both adults in the gray fox's colours; AB and CB
//             their kits (cachorros, built at their own size, ≈ 0.58 of the adult's height) in the pastel peach coat.
//             The markings are placed relative to the parts (a part's normal, a tail's own length and angle, head-local
//             face lines) so any shape wears any coat.
//   regions — a 3D grid of regions painted per part; ../paper/tileMaterial.ts lays paper tiles over it, one region per
//             tile. The nails are bare; the nose pad, nostrils, mouth, the muzzle stripe / tear lines and the ear cups
//             are ink.
//   skin    — 19 bones (root, neck, head, both ears, an upper and a lower bone per leg, the jaw, three tail bones, the
//             fore paws); softmax weights over part groups, the nearest leg only, the neck/head split along the neck.
//   flaps   — sparse tile-sized paper flaps at the silhouette only: the cheek ruff, the chest, the backs of the thighs
//             and the whole tail's outline.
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
/** Mesher cell size (the old fox's: thin legs and a narrow muzzle); a kit's is scaled with it (see Shape.mesh). */
const MESH_H = 0.01
/** The body's simplification: about half a mesher cell, the normals weighed 3; only the mouth's slit and lips are
 * pinned (see lock in buildZorro). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.005, weights: { normal: 3, planeBias: 4, ink: 3, shade: 3 } }

/** The kept variants (the user's picks): a shape, then the coat it wears. A = the gray fox's build, C = the red fox's;
 * coat A = the gray fox's colours, coat B = the pastel peach, worn by the kits. */
export const VARIANTS = ['AA', 'AB', 'CA', 'CB'] as const
export type ZorroVariant = (typeof VARIANTS)[number]
type ShapeKey = 'A' | 'C' | 'kitA' | 'kitC'
type CoatKey = 'A' | 'B'
const PAIRING: Record<ZorroVariant, { shape: ShapeKey; coat: CoatKey }> = {
  AA: { shape: 'A', coat: 'A' },
  AB: { shape: 'kitA', coat: 'B' },
  CA: { shape: 'C', coat: 'A' },
  CB: { shape: 'kitC', coat: 'B' },
}
/** a kit (cachorro): the B pairings */
export const isKit = (v: ZorroVariant) => PAIRING[v].coat === 'B'
/** the adult a kit grows into (and an adult's own kit), for the family view */
export const ADULT_OF: Record<ZorroVariant, ZorroVariant> = { AA: 'AA', AB: 'AA', CA: 'CA', CB: 'CA' }
export const KIT_OF: Record<ZorroVariant, ZorroVariant> = { AA: 'AB', AB: 'AB', CA: 'CB', CB: 'CB' }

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
const dist3 = (x: number, y: number, z: number, c: V3) => Math.hypot(x - c[0], y - c[1], z - c[2])
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const lerpTable = (tab: [number, number][], t: number) => {
  if (t <= tab[0]![0]) return tab[0]![1]
  for (let i = 1; i < tab.length; i++) {
    const [t1, v1] = tab[i]!
    const [t0, v0] = tab[i - 1]!
    if (t <= t1) return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0)
  }
  return tab[tab.length - 1]![1]
}
const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}
/** a point on a segment closest to p, and the distance */
const segDist = (p: V3, a: V3, b: V3) => {
  const ab = sub(b, a)
  const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
  return Math.hypot(...sub(add(a, ab, k), p))
}

// ── the build's numbers ───────────────────────────────────────────────────
/** [x, y, radius] */
type N3 = [number, number, number]
interface Mass {
  c: V3
  r: V3
}
interface Shape {
  /** the loin: a tube along the spine [x, y, r] from the withers to the croup (a level back) */
  spine: N3[]
  /** body masses: the chest, the withers over it, the forechest, the croup */
  chest: Mass
  withers: Mass
  forechest: Mass
  croup: Mass
  /** the neck's spine [x, y, r] from the withers to the back of the head (short, carrying the head forward) */
  neck: N3[]
  /** the head's centre (the cranium), its pitch (+ = muzzle up) and its size (× the head-local numbers) */
  head: V3
  pitch: number
  headK: number
  /** the muzzle's length past the stop (× head-local); the ears' size, their width × that, their lean out (rad) */
  muzzle: number
  ear: number
  earW: number
  earOut: number
  /** legs: fore and hind x, z; the fore leg's spine [dx, y, r] (shoulder, elbow, wrist, ankle) and the hind's (hip,
   * stifle, hock, ankle); the paws [half length, half width, height] */
  foreX: number
  hindX: number
  foreZ: number
  hindZ: number
  fore: N3[]
  hind: N3[]
  foot: [number, number, number]
  /** the hind thigh (offset from the hip, radii) and the fore arm's muscle (radii) */
  thigh: Mass
  arm: V3
  /** the brush: its control points (root on the croup → the tip) and its radius along its length [t, r] */
  tail: V3[]
  tailR: [number, number][]
  /** the eye's size (× the head's) */
  eye: number
  /** the ear's radius along its length (× `ear` × `earW`; default EAR_R, a kit's rounder) */
  earR?: [number, number][]
  /** built this much bigger than the numbers (see SIZE); a kit (see KIT_POST) */
  size: number
  kit?: boolean
}

/** A — the real gray fox (zorra gris, gris-side.jpg, gris-threequarter.jpg): withers ≈ 0.74 (back top), a long low
 * level back, legs a little over half the height, the head about half the withers' height long, ears ≈ half the head's
 * length, the brush ≈ 0.95 long (2/3 of the body), stocky and carried low. */
const SHAPE_A: Shape = {
  spine: [
    [0.25, 0.62, 0.12],
    [-0.08, 0.61, 0.104],
    [-0.4, 0.615, 0.115],
  ],
  chest: { c: [0.22, 0.55, 0], r: [0.27, 0.165, 0.13] },
  withers: { c: [0.26, 0.63, 0], r: [0.16, 0.1, 0.12] },
  forechest: { c: [0.4, 0.56, 0], r: [0.085, 0.105, 0.09] },
  croup: { c: [-0.4, 0.6, 0], r: [0.17, 0.115, 0.125] },
  neck: [
    [0.3, 0.64, 0.115],
    [0.4, 0.75, 0.1],
    [0.47, 0.84, 0.09],
  ],
  head: [0.57, 0.9, 0],
  pitch: -0.08,
  headK: 1.12,
  muzzle: 0.82,
  ear: 0.44,
  earW: 1.42,
  earOut: 0.32,
  foreX: 0.25,
  hindX: -0.4,
  foreZ: 0.08,
  hindZ: 0.085,
  fore: [
    [0, 0.54, 0.068],
    [-0.03, 0.35, 0.046],
    [0, 0.1, 0.032],
    [0.01, 0.05, 0.031],
  ],
  hind: [
    [0, 0.56, 0.078],
    [0.085, 0.36, 0.052],
    [-0.065, 0.145, 0.034],
    [-0.055, 0.05, 0.032],
  ],
  foot: [0.05, 0.032, 0.032],
  thigh: { c: [-0.01, -0.1, 0.012], r: [0.115, 0.15, 0.068] },
  arm: [0.05, 0.1, 0.048],
  tail: [
    [-0.5, 0.66, 0],
    [-0.7, 0.58, 0],
    [-0.93, 0.49, 0],
    [-1.17, 0.43, 0],
    [-1.38, 0.4, 0],
  ],
  tailR: [
    [0, 0.055],
    [0.12, 0.095],
    [0.4, 0.138],
    [0.65, 0.145],
    [0.85, 0.12],
    [1, 0.05],
  ],
  eye: 0.5,
  size: 1.1,
}

/** The kits (cachorros, the user's B pairings, a few weeks old): not the adults scaled down but
 * their own build, drawn at about a toy's size and built at SIZE ≈ 0.8 of that (≈ 0.58 of the adult's height): a
 * relatively bigger head (≈ 0.77 of the adult's), a shorter muzzle, ears big for the head with rounder tips, a short
 * round body, short legs on big paws, a short fluffy brush. The eyes stay narrow (the stage's lids): a predator's.
 * kitA — the gray fox's kit: the shorter legs, the lower broader ears, the shortest muzzle. */
const KIT_A: Shape = {
  spine: [
    [0.15, 0.45, 0.13],
    [-0.02, 0.44, 0.126],
    [-0.17, 0.445, 0.128],
  ],
  chest: { c: [0.13, 0.4, 0], r: [0.18, 0.15, 0.135] },
  withers: { c: [0.15, 0.46, 0], r: [0.13, 0.095, 0.12] },
  forechest: { c: [0.26, 0.41, 0], r: [0.08, 0.1, 0.09] },
  croup: { c: [-0.17, 0.44, 0], r: [0.15, 0.125, 0.135] },
  neck: [
    [0.19, 0.48, 0.115],
    [0.27, 0.57, 0.108],
    [0.33, 0.65, 0.102],
  ],
  head: [0.42, 0.73, 0],
  pitch: -0.04,
  headK: 1.5,
  muzzle: 0.6,
  ear: 0.4,
  earW: 1.55,
  earOut: 0.42,
  foreX: 0.15,
  hindX: -0.17,
  foreZ: 0.085,
  hindZ: 0.09,
  fore: [
    [0, 0.4, 0.068],
    [-0.02, 0.25, 0.054],
    [0, 0.085, 0.042],
    [0.01, 0.05, 0.041],
  ],
  hind: [
    [0, 0.42, 0.08],
    [0.06, 0.26, 0.06],
    [-0.04, 0.12, 0.044],
    [-0.035, 0.05, 0.041],
  ],
  foot: [0.064, 0.046, 0.043],
  thigh: { c: [-0.01, -0.07, 0.012], r: [0.11, 0.12, 0.075] },
  arm: [0.05, 0.078, 0.054],
  tail: [
    [-0.27, 0.48, 0],
    [-0.37, 0.44, 0],
    [-0.48, 0.42, 0],
    [-0.58, 0.425, 0],
    [-0.65, 0.45, 0],
  ],
  tailR: [
    [0, 0.05],
    [0.15, 0.095],
    [0.45, 0.132],
    [0.7, 0.135],
    [0.88, 0.11],
    [1, 0.05],
  ],
  eye: 0.5,
  earR: [
    [0, 0.085],
    [0.1, 0.124],
    [0.3, 0.12],
    [0.55, 0.1],
    [0.78, 0.074],
    [0.92, 0.052],
    [1, 0.036],
  ],
  size: 0.78,
  kit: true,
}

/** kitC — the red fox's kit: longer legs, taller ears, a longer muzzle and brush than the gray kit's. */
const KIT_C: Shape = {
  spine: [
    [0.16, 0.5, 0.125],
    [-0.02, 0.49, 0.118],
    [-0.19, 0.495, 0.122],
  ],
  chest: { c: [0.14, 0.45, 0], r: [0.18, 0.145, 0.13] },
  withers: { c: [0.16, 0.51, 0], r: [0.13, 0.095, 0.118] },
  forechest: { c: [0.27, 0.46, 0], r: [0.08, 0.1, 0.088] },
  croup: { c: [-0.19, 0.49, 0], r: [0.145, 0.12, 0.13] },
  neck: [
    [0.2, 0.53, 0.11],
    [0.28, 0.63, 0.102],
    [0.35, 0.72, 0.096],
  ],
  head: [0.44, 0.8, 0],
  pitch: -0.05,
  headK: 1.42,
  muzzle: 0.68,
  ear: 0.46,
  earW: 1.4,
  earOut: 0.34,
  foreX: 0.16,
  hindX: -0.19,
  foreZ: 0.082,
  hindZ: 0.087,
  fore: [
    [0, 0.45, 0.066],
    [-0.02, 0.29, 0.051],
    [0, 0.09, 0.04],
    [0.01, 0.05, 0.039],
  ],
  hind: [
    [0, 0.47, 0.078],
    [0.07, 0.3, 0.057],
    [-0.048, 0.13, 0.042],
    [-0.042, 0.05, 0.039],
  ],
  foot: [0.062, 0.044, 0.041],
  thigh: { c: [-0.01, -0.078, 0.012], r: [0.11, 0.128, 0.07] },
  arm: [0.05, 0.086, 0.051],
  tail: [
    [-0.29, 0.53, 0],
    [-0.41, 0.48, 0],
    [-0.54, 0.45, 0],
    [-0.66, 0.445, 0],
    [-0.75, 0.465, 0],
  ],
  tailR: [
    [0, 0.05],
    [0.15, 0.09],
    [0.45, 0.13],
    [0.7, 0.134],
    [0.88, 0.108],
    [1, 0.045],
  ],
  eye: 0.5,
  earR: [
    [0, 0.085],
    [0.1, 0.122],
    [0.28, 0.114],
    [0.52, 0.09],
    [0.76, 0.062],
    [0.92, 0.04],
    [1, 0.026],
  ],
  size: 0.81,
  kit: true,
}

/** C — a red fox (roja-side.jpg, roja-front.jpg): taller on longer legs, taller ears (≈ 0.6 of the head), a longer
 * muzzle, a longer brush (≈ 1.2) tapering to a white tip. */
const SHAPE_C: Shape = {
  spine: [
    [0.26, 0.7, 0.12],
    [-0.08, 0.69, 0.1],
    [-0.42, 0.695, 0.112],
  ],
  chest: { c: [0.23, 0.63, 0], r: [0.27, 0.16, 0.125] },
  withers: { c: [0.27, 0.71, 0], r: [0.16, 0.1, 0.118] },
  forechest: { c: [0.41, 0.64, 0], r: [0.085, 0.105, 0.088] },
  croup: { c: [-0.42, 0.68, 0], r: [0.165, 0.115, 0.12] },
  neck: [
    [0.31, 0.72, 0.11],
    [0.41, 0.84, 0.096],
    [0.48, 0.93, 0.086],
  ],
  head: [0.58, 1.0, 0],
  pitch: -0.06,
  headK: 1.08,
  muzzle: 0.94,
  ear: 0.56,
  earW: 1.3,
  earOut: 0.28,
  foreX: 0.26,
  hindX: -0.42,
  foreZ: 0.08,
  hindZ: 0.085,
  fore: [
    [0, 0.62, 0.066],
    [-0.03, 0.4, 0.044],
    [0, 0.11, 0.031],
    [0.01, 0.05, 0.03],
  ],
  hind: [
    [0, 0.64, 0.076],
    [0.095, 0.41, 0.05],
    [-0.075, 0.16, 0.033],
    [-0.062, 0.05, 0.031],
  ],
  foot: [0.05, 0.032, 0.031],
  thigh: { c: [-0.01, -0.11, 0.012], r: [0.115, 0.16, 0.066] },
  arm: [0.048, 0.11, 0.046],
  tail: [
    [-0.52, 0.74, 0],
    [-0.74, 0.64, 0],
    [-0.99, 0.53, 0],
    [-1.26, 0.45, 0],
    [-1.52, 0.41, 0],
    [-1.72, 0.4, 0],
  ],
  tailR: [
    [0, 0.05],
    [0.12, 0.09],
    [0.4, 0.128],
    [0.68, 0.132],
    [0.88, 0.1],
    [1, 0.035],
  ],
  eye: 0.5,
  size: 1.1,
}
const SHAPES: Record<ShapeKey, Shape> = { A: SHAPE_A, C: SHAPE_C, kitA: KIT_A, kitC: KIT_C }

/** SIZE: each shape is built `size` bigger than its numbers above: beside the old fox (a huge head and tail) a fox at
 * its back's height read smaller than it. Built at this size, not scaled after: the paper's tiles stay the fox's, so it
 * gets more tiles, never bigger ones.
 * KIT_POST: a kit is built with its head at the gray fox's head size (the face's numbers — the mouth's slit, lips and
 * ink, the eye sockets — are in world units, drawn for that head), then the mesh and everything on it is scaled down to
 * its own size: its mesher cell shrinks with it (its thin legs and the mouth's slit keep their cells) and its paper's
 * tiles stay the fox's. */
const ADULT_HK = SHAPE_A.headK * SHAPE_A.size
const kitPost = (S: Shape) => (S.kit ? (S.headK * S.size) / ADULT_HK : 1)
/** How big a variant is beside its adult (the hind hips' height): the clips' and the views' distances scale by it. */
export const zorroScale = (v: ZorroVariant) => {
  const S = SHAPES[PAIRING[v].shape]
  const A = SHAPES[PAIRING[ADULT_OF[v]].shape]
  return (S.hind[0]![1] * S.size) / (A.hind[0]![1] * A.size)
}
const grow = (S: Shape, k: number): Shape => {
  const n3 = (v: N3): N3 => [v[0] * k, v[1] * k, v[2] * k]
  const v3 = (v: V3): V3 => [v[0] * k, v[1] * k, v[2] * k]
  const mass = (m: Mass): Mass => ({ c: v3(m.c), r: v3(m.r) })
  return {
    ...S,
    spine: S.spine.map(n3),
    chest: mass(S.chest),
    withers: mass(S.withers),
    forechest: mass(S.forechest),
    croup: mass(S.croup),
    neck: S.neck.map(n3),
    head: v3(S.head),
    headK: S.headK * k,
    ear: S.ear * k,
    foreX: S.foreX * k,
    hindX: S.hindX * k,
    foreZ: S.foreZ * k,
    hindZ: S.hindZ * k,
    fore: S.fore.map(n3),
    hind: S.hind.map(n3),
    foot: [S.foot[0] * k, S.foot[1] * k, S.foot[2] * k],
    thigh: mass(S.thigh),
    arm: v3(S.arm),
    tail: S.tail.map(v3),
    tailR: S.tailR.map(([t, r]): [number, number] => [t, r * k]),
  }
}

// ── the head (head-local: x forward along the muzzle, y up off it, z left) ───────────────────────────────────────
/** the stop: head-local x past which the muzzle is stretched by the shape's `muzzle` */
const STOP_X = 0.08
/** the cranium: a delicate, flat-topped skull */
const CRANIUM = { c: [0, 0, 0] as V3, r: [0.12, 0.09, 0.098] as V3 }
/** the brow over the stop, blended wide: a slight brow the eyes sit flush under */
const BROW = { c: [0.065, 0.03, 0] as V3, r: [0.07, 0.055, 0.075] as V3, k: 0.06 }
/** the cheek ruffs: full masses under and behind the eyes, so head-on the face is a broad triangle tapering to the nose */
const CHEEK = { c: [-0.005, -0.04, 0.06] as V3, r: [0.09, 0.066, 0.06] as V3, k: 0.06 }
/** the muzzle: a narrow tapering tube from the stop to the nose (the fox's pointed face) */
const MUZZLE: N3[] = [
  [0.07, -0.012, 0.058],
  [0.3, -0.026, 0.027],
]
const MUZZLE_K = 0.06
/** the nose pad: a small dark dome on the muzzle's end */
const PAD = { past: 0.008, y: -0.018, r: [0.02, 0.019, 0.022] as V3, k: 0.016 }
/** the lower jaw: a slim tube under the muzzle tapering to the chin a little behind the nose */
const JAW_T: N3[] = [
  [0.02, -0.072, 0.052],
  [0.27, -0.062, 0.024],
]
const JAW_FLAT = 0.84
const JAW_K = 0.05
const CHIN = { c: [0.25, -0.07, 0] as V3, r: [0.026, 0.018, 0.022] as V3, k: 0.03 }

/** the ears: rooted on the crown's upper sides, standing up (a fox's are upright, a little apart) */
const EAR_BASE: V3 = [-0.035, 0.055, 0.07]
/** the ear's length (world units, × the shape's `ear`) */
const EAR_LEN = 0.5
/** its radius along its length (× `ear` × `earW`): broad at the base, straight sides to a sharp-ish point (a fox's
 * triangle; never a rounded oval tip: a rabbit) */
const EAR_R: [number, number][] = [
  [0, 0.085],
  [0.1, 0.122],
  [0.25, 0.112],
  [0.5, 0.08],
  [0.75, 0.047],
  [0.92, 0.024],
  [1, 0.014],
]
/** front-to-back thickness as a fraction of the width */
const EAR_FLAT = 0.56
/** the cup: a narrower tube in front of the ear's face, sunk in (fractions of the ear's radius) */
const EAR_CUP = { r: 0.72, depth: 0.62 }
/** how far the cupped face turns outward from straight ahead (rad): a fox listens forward */
const EAR_FACE = 0.32
/** the hollow's ink, by the hollow's signed distance, steep so its edge is a hairline */
const EAR_INK = { band: -0.097, floor: -0.1, slope: 18, margin: 0.002, near: 0.012 }

// ── the design: every number derived from the shape ───────────────────────────────────────────────────────────
function design(shape: ShapeKey) {
  const post = kitPost(SHAPES[shape])
  const S = grow(SHAPES[shape], SHAPES[shape].size / post)
  const HC = S.head
  const HK = S.headK
  const hc = Math.cos(S.pitch)
  const hs = Math.sin(S.pitch)
  const hdir = (l: V3): V3 => [l[0] * hc - l[1] * hs, l[0] * hs + l[1] * hc, l[2]]
  /** head-local → zorro space (the muzzle stretched past the stop) */
  const hat = (l: V3): V3 => add(HC, hdir([l[0] > STOP_X ? STOP_X + (l[0] - STOP_X) * S.muzzle : l[0], l[1], l[2]]), HK)
  const hr = (r: V3): V3 => mul(r, HK)
  /** zorro space → head-local */
  const hlocal = (p: V3): V3 => {
    const q = mul(sub(p, HC), 1 / HK)
    const x = q[0] * hc + q[1] * hs
    return [x > STOP_X ? STOP_X + (x - STOP_X) / S.muzzle : x, -q[0] * hs + q[1] * hc, q[2]]
  }
  const HEAD_AXES: [V3, V3, V3] = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]
  const mr = (r: V3): V3 => hr([r[0] * S.muzzle, r[1], r[2]])
  const padC: V3 = [MUZZLE[1]![0] + PAD.past / S.muzzle, PAD.y, 0]
  return { S, HC, HK, hdir, hat, hr, mr, hlocal, HEAD_AXES, padC, mesh: MESH_H, post }
}
type Design = ReturnType<typeof design>

// ── shape ───────────────────────────────────────────────────────────────────
const LEGS = ['FL', 'FR', 'BL', 'BR'] as const
type LegKey = (typeof LEGS)[number]
const legSide = (k: LegKey) => (k === 'FL' || k === 'BL' ? 1 : -1)
const isFore = (k: LegKey) => k[0] === 'F'
/** the leg's spine: shoulder/hip → elbow/stifle → wrist/hock → ankle (the lower bone turns at the second point) */
function legPts(D: Design, k: LegKey): V3[] {
  const S = D.S
  const x = isFore(k) ? S.foreX : S.hindX
  const z = (isFore(k) ? S.foreZ : S.hindZ) * legSide(k)
  return (isFore(k) ? S.fore : S.hind).map(([dx, y], i): V3 => [x + dx, y, z * (i === 0 ? 0.9 : 1)])
}
const legR = (D: Design, k: LegKey) => (isFore(k) ? D.S.fore : D.S.hind).map(([, , r]) => r)
/** legs are unioned with each other this softly (no webs), and that union is blended onto the body by LEG_K */
const LEG_UNION_K = 0.008
const LEG_K = 0.055

/** The paw: a small round flattened ellipsoid forward of the ankle (a fox's neat cat-like foot), four toe lobes along
 * its front with a nail each, the sole cut flat on the ground. */
function footParts(D: Design, k: LegKey) {
  const pts = legPts(D, k)
  const [x, , z] = pts[pts.length - 1]!
  const [len, wid, h] = D.S.foot
  /** the toes and nails are the adult's paw's (half length 0.055), scaled with a kit's */
  const ts = len / 0.055
  const side = legSide(k)
  const yaw = -0.04 * side
  const fwd: V3 = [Math.cos(yaw), 0, -Math.sin(yaw)]
  const lat: V3 = [Math.sin(yaw), 0, Math.cos(yaw)]
  const c: V3 = [x + len * 0.4, h * 0.62, z]
  const pad = ellipsoid('foot', c, [len, h, wid], 0, [fwd, [0, 1, 0], lat])
  const toes: Part[] = []
  const nails: Part[] = []
  for (let i = 0; i < 4; i++) {
    const a = (i - 1.5) * 0.5
    const reach = i === 1 || i === 2 ? 0.86 : 0.72
    const tp = add(add(c, fwd, len * reach * Math.cos(a * 0.6)), lat, wid * 0.72 * Math.sin(a))
    toes.push(ellipsoid('foot', [tp[0], h * 0.46, tp[2]], mul([0.02, 0.02, 0.016], ts), 0, [fwd, [0, 1, 0], lat]))
    const np = add(tp, fwd, 0.018 * ts)
    nails.push(ellipsoid('nail', [np[0], h * 0.32, np[2]], mul([0.011, 0.009, 0.007], ts), 0, [fwd, [0, 1, 0], lat]))
  }
  return { pad, toes, nails, c, fwd, len }
}

/** A leg: the tapered 4-point tube (the hind thigh its own round volume), the paw blended on, the sole cut flat. */
function legPart(D: Design, k: LegKey): Part {
  const pts = legPts(D, k)
  const leg = tube(`leg${k}`, pts, legR(D, k), LEG_K)
  const side = legSide(k)
  const T = D.S.thigh
  const thigh = isFore(k) ? null : ellipsoid('thigh', add(pts[0]!, [T.c[0], T.c[1], T.c[2] * side]), T.r, 0)
  const arm = isFore(k) ? ellipsoid('arm', add(pts[1]!, [0.005, D.S.arm[1] * 0.45, 0.005 * side]), D.S.arm, 0) : null
  const foot = footParts(D, k)
  return {
    ...leg,
    br: leg.br + 0.2,
    dist: (px, py, pz) => {
      let d = leg.dist(px, py, pz)
      if (thigh) d = smin(d, thigh.dist(px, py, pz), 0.08)
      if (arm) d = smin(d, arm.dist(px, py, pz), 0.045)
      let fd = foot.pad.dist(px, py, pz)
      for (const t of foot.toes) fd = smin(fd, t.dist(px, py, pz), 0.014)
      d = smin(d, fd, 0.03)
      for (const n of foot.nails) d = smin(d, n.dist(px, py, pz), 0.005)
      return -smin(-d, py, 0.006)
    },
  }
}
const nailsOf = (D: Design) => LEGS.flatMap((k) => footParts(D, k).nails)

interface Ear {
  part: Part
  solid: Part
  cup: Part
  base: V3
  dir: V3
  /** the cupped face's direction */
  face: V3
}

/** One ear: a tube with a triangular radius profile standing up off the crown, flattened front to back, its front
 * face cupped by a narrower sunk tube (a real hollow with a raised rim), facing forward and a little out. */
function earPart(D: Design, side: 1 | -1): Ear {
  const E = D.S.ear
  const base = D.hat([EAR_BASE[0], EAR_BASE[1], EAR_BASE[2] * side])
  const a = D.S.earOut
  const d = norm([-0.1, Math.cos(a), Math.sin(a) * side])
  const fv = norm(tangent(norm([Math.cos(EAR_FACE), 0, Math.sin(EAR_FACE) * side]), d))
  const n = 12
  const pts: V3[] = []
  const radii: number[] = []
  for (let s = 0; s <= n; s++) {
    const u = s / n
    pts.push(add(add(base, d, EAR_LEN * E * u), fv, 0.02 * E * u * u))
    radii.push(lerpTable(D.S.earR ?? EAR_R, u) * E * D.S.earW)
  }
  const solid = squashed(tube(side === 1 ? 'earL' : 'earR', pts, radii, 0.045, fv), base, fv, EAR_FLAT)
  const env = (u: number) => smooth(0.04, 0.2, u) * (1 - smooth(0.8, 0.97, u))
  const cupR = radii.map((R) => R * EAR_CUP.r)
  const cupPts = pts.map((p, s): V3 => add(p, fv, radii[s]! * EAR_FLAT + cupR[s]! - radii[s]! * EAR_CUP.depth * env(s / n)))
  const cup = tube('cup', cupPts, cupR, 0)
  return { part: { ...solid, dist: (x, y, z) => -smin(-solid.dist(x, y, z), cup.dist(x, y, z), 0.012) }, solid, cup, base, dir: d, face: fv }
}
const hollowDist = (e: Ear, p: V3) => {
  const c = e.cup.dist(...p)
  return Math.max(c + e.solid.dist(...p) + EAR_INK.margin, c - EAR_INK.near)
}

/** The brush: a fat tube through the shape's points (a Catmull-Rom curve) with the shape's radius profile; `a` round
 * it is 0 on its top (see the tail's markings). */
function tailPart(D: Design) {
  const curve = new THREE.CatmullRomCurve3(D.S.tail.map((p) => new THREE.Vector3(...p)))
  const N = 30
  const pts = curve.getSpacedPoints(N).map((v) => v.toArray() as V3)
  const radii = pts.map((_, i) => lerpTable(D.S.tailR, i / N))
  return { part: tube('tail', pts, radii, 0.06, [0, 1, 0]), pts }
}
/** the tail's bones sit at these fractions of its length */
const TAIL_JOINTS = [0, 0.3, 0.62]

/** The head's parts (the ears apart). */
function headParts(D: Design): Part[] {
  const { hat, hr, mr, HEAD_AXES } = D
  const parts: Part[] = []
  parts.push(ellipsoid('cranium', hat(CRANIUM.c), hr(CRANIUM.r), 0.1, HEAD_AXES))
  parts.push(ellipsoid('cranium', hat(BROW.c), hr(BROW.r), BROW.k, HEAD_AXES))
  for (const side of [1, -1]) parts.push(ellipsoid('cheek', hat([CHEEK.c[0], CHEEK.c[1], CHEEK.c[2] * side]), hr(CHEEK.r), CHEEK.k, HEAD_AXES))
  const up = D.hdir([0, 1, 0])
  parts.push(squashed(tube('muzzle', MUZZLE.map(([x, y]) => hat([x, y, 0])), MUZZLE.map(([, , r]) => r * D.HK), MUZZLE_K, up), D.HC, [0, 0, 1], 0.9))
  parts.push(ellipsoid('pad', hat(D.padC), hr(PAD.r), PAD.k, HEAD_AXES))
  parts.push(squashed(tube('jaw', JAW_T.map(([x, y]) => hat([x, y, 0])), JAW_T.map(([, , r]) => r * D.HK), JAW_K, up), hat([0.15, -0.064, 0]), up, JAW_FLAT))
  parts.push(ellipsoid('chin', hat(CHIN.c), mr(CHIN.r), CHIN.k, HEAD_AXES))
  return parts
}

/** Everything but the legs (blended on after, see zorroField). */
function bodyParts(D: Design, ears: readonly [Ear, Ear], tail: Part): Part[] {
  const S = D.S
  const parts: Part[] = []
  parts.push(
    tube(
      'loin',
      S.spine.map(([x, y]): V3 => [x, y, 0]),
      S.spine.map(([, , r]) => r),
      0,
    ),
  )
  parts.push(ellipsoid('chest', S.chest.c, S.chest.r, 0.12))
  parts.push(ellipsoid('withers', S.withers.c, S.withers.r, 0.1))
  parts.push(ellipsoid('fore', S.forechest.c, S.forechest.r, 0.08))
  parts.push(ellipsoid('croup', S.croup.c, S.croup.r, 0.1))
  parts.push(tail)
  parts.push(
    tube(
      'neck',
      S.neck.map(([x, y]): V3 => [x, y, 0]),
      S.neck.map(([, , r]) => r),
      0.1,
    ),
  )
  parts.push(...headParts(D))
  for (const e of ears) parts.push(e.part)
  return parts
}

/** The body's field: the body parts in order, the legs unioned with each other (LEG_UNION_K), then that union blended
 * onto the body (LEG_K). */
function zorroField(body: Part[], legs: Part[]): Field {
  const b0 = fieldOf(body)
  return (x, y, z) => {
    const b = b0(x, y, z)
    let l = Infinity
    for (const p of legs) {
      if (dist3(x, y, z, p.bc) - p.br > Math.min(l, b + LEG_K)) continue
      l = smin(l, p.dist(x, y, z), LEG_UNION_K)
    }
    return smin(b, l, LEG_K)
  }
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['back', 'back2', 'flank', 'cream', 'dark', 'tip', 'earback', 'nail'] as const
export type Region = (typeof REGIONS)[number]
/** regions without paper (plain colour): the nails */
export const BARE_REGIONS: Region[] = ['nail']

/** A coat: the colours, and which markings it has and where (all relative to the parts, so any shape wears it). */
interface Coat {
  colors: Record<Region, Rgb>
  /** the body's back and flank split by its part's normal's height (above `back`: the back; below `belly`: cream) */
  back: number
  belly: number
  /** the share of the back's tiles in the second back colour (a grizzled grey; a flicker of deeper orange) */
  grizzle: number
  /** the tail: its tip's length back from the end (world units), a dark stripe along its top (half-angle, rad; 0 = none),
   * and its underside's region */
  tail: { tip: number; stripe: number; under: Region | null }
  /** the paws in cream */
  creamPaws: boolean
  /** the face's ink: the gray fox's black stripe from the eye to the mouth, or a thin tear line */
  mask: 'stripe' | 'tear'
  /** the ears' backs in their own colour */
  earBack: boolean
  /** the ear cups' ink (the inner ear) and the eye's iris */
  cup: Rgb
  iris: string
}

/** A — the gray fox (gris-side.jpg, gris-trot.jpg): a grizzled grey back and tail, rust neck sides, flanks and legs,
 * a cream-white throat, chest, belly and cheeks, a black stripe along the top of the tail to a black tip, the black
 * muzzle stripe from the eye to the mouth, rusty ear backs, cream inner ears. */
const COAT_A: Coat = {
  colors: {
    back: [0x98, 0x99, 0x9e],
    back2: [0x5c, 0x5c, 0x63],
    flank: [0xc2, 0x6a, 0x2e],
    cream: [0xf3, 0xec, 0xdf],
    dark: [0x24, 0x22, 0x27],
    tip: [0x24, 0x22, 0x27],
    earback: [0xa8, 0x6a, 0x42],
    nail: [0x2a, 0x24, 0x24],
  },
  back: 0.02,
  belly: -0.62,
  grizzle: 0.34,
  tail: { tip: 0.13, stripe: 0.5, under: 'flank' },
  creamPaws: false,
  mask: 'stripe',
  earBack: true,
  cup: [0xf0, 0xe6, 0xd6],
  iris: '#c98a26',
}
/** B — pastel: peach back, apricot flanks and legs, cream throat, belly, cheeks and paws, a lavender tail tip. */
const COAT_B: Coat = {
  colors: {
    back: [0xf6, 0xb6, 0x8c],
    back2: [0xf8, 0xc4, 0xa0],
    flank: [0xf2, 0x98, 0x5e],
    cream: [0xff, 0xf1, 0xdc],
    dark: [0x6a, 0x58, 0x86],
    tip: [0xb8, 0xa0, 0xe2],
    earback: [0xe8, 0x84, 0x58],
    nail: [0x8a, 0x60, 0x58],
  },
  back: 0.3,
  belly: -0.55,
  grizzle: 0.25,
  tail: { tip: 0.2, stripe: 0, under: 'cream' },
  creamPaws: true,
  mask: 'tear',
  earBack: true,
  cup: [0xf8, 0xd4, 0xcc],
  iris: '#c7922c',
}
const COATS: Record<CoatKey, Coat> = { A: COAT_A, B: COAT_B }
const coatOf = (v: ZorroVariant) => COATS[PAIRING[v].coat]

export const zorroColors = (v: ZorroVariant) => coatOf(v).colors
export const zorroIris = (v: ZorroVariant) => coatOf(v).iris
/** the paper; `vox` the build's region-grid cell (Zorro.vox: a kit's is scaled down with it) */
export const zorroPaper = (v: ZorroVariant, vox = VOX): Paper => ({
  colors: REGIONS.map((r) => coatOf(v).colors[r]),
  tileW: TILE_W,
  tileH: TILE_H,
  vox,
})

/** The neck's frame: along its axis from the neck's pivot toward the head's, and how far along a point is. */
function neckFrame(D: Design) {
  const a = NECK_PIVOT(D)
  const b = POLL(D)
  const dir = norm(sub(b, a))
  const len = Math.hypot(...sub(b, a))
  const s = (p: V3) => dot(sub(p, a), dir) / len
  /** the neck's underside direction (perpendicular to it, in the body's plane) */
  const down = norm(tangent([0, -1, 0], dir))
  return { a, dir, len, s, down }
}

const BODY_NAMES = new Set(['loin', 'chest', 'withers', 'croup', 'fore'])

/** a part's own outward direction at p */
const partNormal = (q: Part, p: V3): V3 => {
  const e = 0.004
  return norm([
    q.dist(p[0] + e, p[1], p[2]) - q.dist(p[0] - e, p[1], p[2]),
    q.dist(p[0], p[1] + e, p[2]) - q.dist(p[0], p[1] - e, p[2]),
    q.dist(p[0], p[1], p[2] + e) - q.dist(p[0], p[1], p[2] - e),
  ])
}

interface PaintCtx {
  coat: Coat
  neck: ReturnType<typeof neckFrame>
  ears: readonly [Ear, Ear]
  tailLen: number
  info: PartInfo
  /** a per-cell hash (0..1) for the grizzle */
  h: number
}

/** the face's cream line (head-local [x, y]): below it the cheeks, upper lip and chin are cream */
const FACE_LINE: [number, number][] = [
  [-0.16, -0.085],
  [-0.03, -0.03],
  [0.06, -0.012],
  [0.18, -0.016],
  [0.34, -0.03],
]

const backOr = (ctx: PaintCtx): Region => (ctx.h < ctx.coat.grizzle ? 'back2' : 'back')

/** Region layout. `jit` is ±half a tile per region cell, for the edges that step. */
function regionOf(D: Design, q: Part, p: V3, jit: number, ctx: PaintCtx): Region {
  const [x, y, z] = p
  const name = q.name
  const C = ctx.coat
  if (name === 'nail') return 'nail'
  if (name.startsWith('leg')) {
    const k = name.slice(3) as LegKey
    const top = legPts(D, k)[0]![1]
    if (C.creamPaws && y < D.S.foot[2] * 1.9 + jit * 0.3) return 'cream'
    // the upper hind leg's outside keeps the back's colour on the gray fox's thigh; the rest the flank's
    if (!isFore(k) && y > top * 0.72 && z * legSide(k) > D.S.hindZ) return y > top * 0.86 ? backOr(ctx) : 'flank'
    return 'flank'
  }
  if (name === 'earL' || name === 'earR') {
    const e = ctx.ears[name === 'earL' ? 0 : 1]
    const along = dot(sub(p, e.base), e.dir)
    if (C.earBack && along > 0.03 && dot(partNormal(q, p), e.face) < -0.35) return 'earback'
    return 'back'
  }
  if (name === 'tail') {
    q.info(x, y, z, ctx.info)
    const fromTip = (1 - ctx.info.t) * ctx.tailLen
    const a = Math.abs(ctx.info.a)
    if (fromTip < C.tail.tip + jit * 0.5) return 'tip'
    if (C.tail.stripe > 0 && a < C.tail.stripe + jit * 4 && ctx.info.t > 0.12) return 'dark'
    if (C.tail.under && a > 2.25 + jit * 4) return C.tail.under
    return backOr(ctx)
  }
  const n = partNormal(q, p)
  if (name === 'jaw' || name === 'chin') return 'cream'
  if (name === 'cranium' || name === 'cheek' || name === 'muzzle' || name === 'pad') {
    const l = D.hlocal(p)
    if (l[1] < lerpTable(FACE_LINE, l[0]) + jit * 0.4) return 'cream'
    // the cheeks' backs, under the ears, in the flank's colour (the gray fox's rust behind the jaw)
    if (name === 'cheek' && l[0] < -0.02 && l[1] < 0.0) return 'flank'
    return backOr(ctx)
  }
  if (name === 'neck') {
    const d = dot(n, ctx.neck.down)
    if (d > 0.3 + jit * 3) return 'cream'
    if (d < -0.45 + jit * 3) return backOr(ctx)
    return 'flank'
  }
  if (BODY_NAMES.has(name)) {
    // the bib: the forechest's front and the chest's front below the neck
    if (name === 'fore' && n[0] > 0.2 + jit * 3 && n[1] < 0.55) return 'cream'
    if (n[1] < C.belly + jit * 4) return 'cream'
    if (name === 'chest' && n[0] > 0.55 + jit * 3 && y < D.S.withers.c[1]) return 'cream'
    if (n[1] > C.back + jit * 4) return backOr(ctx)
    return 'flank'
  }
  return 'back'
}

function paint(D: Design, parts: Part[], min: V3, dims: V3, coat: Coat, ears: readonly [Ear, Ear], tailLen: number): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const ctx: PaintCtx = { coat, neck: neckFrame(D), ears, tailLen, info: { t: 0, a: 0, r: 0 }, h: 0 }
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        let best = VOX * 5
        let part: Part | null = null
        for (const q of parts) {
          if (dist3(...p, q.bc) - q.br > best) continue
          const d = q.dist(...p)
          if (d < best) {
            best = d
            part = q
          }
        }
        if (!part) continue
        const jit = (hash(i, j, k, 1) - 0.5) * TILE_H
        ctx.h = hash(i, j, k, 9)
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(D, part, p, jit, ctx))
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
/** root · neck · head · ears · upper legs (shoulders / hips) · lower legs (elbows / stifles) · jaw · tail · the fore
 * paws (at the wrists) */
export const BONES = ['root', 'neck', 'head', 'earL', 'earR', 'upFL', 'upFR', 'upBL', 'upBR', 'lowFL', 'lowFR', 'lowBL', 'lowBR', 'jaw', 'tail0', 'tail1', 'tail2', 'pawFL', 'pawFR'] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 2, 0, 0, 0, 0, 5, 6, 7, 8, 2, 0, 14, 15, 9, 10]
export const NECK_BONE = 1
export const HEAD_BONE = 2
export const JAW_BONE = 13
export const TAIL_BONE = 14
export const PAW_BONE = 17
const NECK_PIVOT = (D: Design): V3 => {
  const n = D.S.neck[0]!
  return [n[0] - 0.03, n[1] - 0.02, 0]
}
/** the head's pivot: the atlas, behind the skull at about the ears' height */
const POLL = (D: Design): V3 => D.hat([-0.1, -0.01, 0])

const GROUP_OF: Record<string, number> = {
  loin: 0,
  chest: 0,
  withers: 0,
  fore: 0,
  croup: 0,
  neck: 1,
  cranium: 2,
  cheek: 2,
  muzzle: 2,
  pad: 2,
  jaw: 2,
  chin: 2,
  earL: 3,
  earR: 4,
  ...Object.fromEntries(LEGS.map((k, i) => [`leg${k}`, 5 + i] as const)),
  tail: 9,
}
const GROUPS = 10
const SKIN_TAU = 0.025
const EAR_ROOT = 0.045
const NECK_RAMP = { body: [-0.1, 0.28] as [number, number], head: [0.96, 1.1] as [number, number] }

/** Bone weights (all 19) for a rest-pose point; `jawShare` is how much of the head's weight the jaw takes there. */
function skinner(D: Design, parts: Part[], tail: Part, ears: readonly [Ear, Ear], jawShare: (p: V3) => number) {
  const d = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const e = new Float64Array(GROUPS)
  const N = neckFrame(D)
  const knees = LEGS.map((k) => legPts(D, k)[1]![1])
  const wrists = LEGS.map((k) => legPts(D, k)[2]![1])
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  return (p: V3): Float64Array => {
    d.fill(Infinity)
    for (const q of parts) {
      const g = GROUP_OF[q.name]
      if (g === undefined) continue
      if (dist3(...p, q.bc) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
    }
    ears.forEach((e, i) => {
      const along = dot(sub(p, e.base), e.dir)
      if (along < EAR_ROOT) d[3 + i] = d[3 + i]! + (EAR_ROOT - along) * 1.5
    })
    let leg = 5
    for (let g = 6; g < 9; g++) if (d[g]! < d[leg]!) leg = g
    for (let g = 5; g < 9; g++) if (g !== leg) d[g] = Infinity
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    const bnh = e[0]! + e[1]! + e[2]!
    const s = N.s(p)
    const toNeck = smooth(NECK_RAMP.body[0], NECK_RAMP.body[1], s)
    const toHead = smooth(NECK_RAMP.head[0], NECK_RAMP.head[1], s)
    const headOwn = e[2]! / (bnh || 1)
    const head = Math.max(toHead, headOwn * smooth(0.95, 1.0, s))
    e[0] = bnh * (1 - toNeck) * (1 - head)
    e[1] = bnh * toNeck * (1 - head)
    e[2] = bnh * head
    w.fill(0)
    for (let g = 0; g < 5; g++) w[g] = e[g]! / sum
    for (let i = 0; i < 4; i++) {
      const lw = e[5 + i]! / sum
      const ky = knees[i]!
      const low = smooth(ky + 0.04, ky - 0.04, p[1])
      w[5 + i] = lw * (1 - low)
      w[9 + i] = lw * low
      if (i < 2) {
        const paw = smooth(wrists[i]! + 0.025, wrists[i]! - 0.02, p[1])
        w[PAW_BONE + i] = w[9 + i]! * paw
        w[9 + i] = w[9 + i]! * (1 - paw)
      }
    }
    const tw = e[9]! / sum
    if (tw > 1e-5) {
      tail.info(...p, info)
      const s1 = smooth(TAIL_JOINTS[1]! - 0.1, TAIL_JOINTS[1]! + 0.1, info.t)
      const s2 = smooth(TAIL_JOINTS[2]! - 0.1, TAIL_JOINTS[2]! + 0.1, info.t)
      w[TAIL_BONE] = tw * (1 - s1)
      w[TAIL_BONE + 1] = tw * (s1 - s2)
      w[TAIL_BONE + 2] = tw * s2
    }
    if (w[HEAD_BONE]! > 1e-4) {
      const j = jawShare(p)
      w[JAW_BONE] = w[HEAD_BONE]! * j
      w[HEAD_BONE] = w[HEAD_BONE]! * (1 - j)
    }
    return w
  }
}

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
/** how deep the eye sits in its socket and the socket's crater (× eye scale) */
const EYE_SINK = 0.034
const SOCKET = { out: -0.0045, r: 0.0588, k: 0.01 }
/** where the eyes sit: rays from inside the head out to the sides of the brow, turned well forward (a fox's eyes face
 * more forward than a dog's, set oblique) */
const EYE_FROM: V3 = [0.035, 0.022, 0]
const EYE_DIR: V3 = [0.82, 0.28, 0.55]
/** the mouth, per side: [head-local x, angle below the side direction (rad), groove radius] from the corner (under the
 * eye: a canid's long gape) forward along the muzzle's lower side */
const MOUTH_CTRL: [number, number, number][] = [
  [0.07, -0.62, 0.006],
  [0.12, -0.56, 0.0066],
  [0.17, -0.5, 0.0066],
  [0.215, -0.44, 0.0066],
  [0.245, -0.38, 0.0066],
]
const MOUTH_FRONT = { x: 0.23, th: 1.1, drop: -0.22, steps: 10, r: 0.0066 }
const MOUTH_Y = -0.046
const MOUTH_STEPS = 72
const MOUTH_LINE = { side: -0.004, front: -0.007 }
const LIP = 0.007
const LOWER_LIP = { r: 0.01, drop: 0.005, out: 0.004 }
/** The mouth opens (the xolo's slit: see docs/pinata-animals.md step 3). */
const SLIT_CELLS = 1.5
/** the slit's height (world): at least SLIT_CELLS of the build's mesher cell (`mesh`) */
const slitH = (mesh: number) => Math.max(0.0105, SLIT_CELLS * mesh)
const SLIT = {
  corner: 0.75,
  grow: 0.3,
  hMax: 0.024,
  depth: 0.032,
  depthCorner: 0.35,
  deepen: 0.05,
  back: 0.08,
  round: 0.015,
  k: 0.007,
  taper: 0.05,
  bowl: 0.45,
  through: [0.03, 0.07] as [number, number],
}
/** the upper lip's roll: `up` past the slit's height (its underside a hair below the slit's top, so the shut lips meet
 * rather than cross: crossing, they drew a zig-zag seam across the chin from the front) */
const ROLL = { r: 0.008, up: 0.007, in: 0.005, k: 0.006 }
const LOW_ROLL = { r: 0.009, over: 0.001, in: 0.005, k: 0.007 }
const JAW_HINGE: V3 = [SLIT.back - 0.02, -0.035, 0]
const JAW = { ramp: 0.004, rampBack: 0.04, fade: [SLIT.back - 0.045, SLIT.back + 0.01] as [number, number], deep: { ramp: 0.012, from: 0.016, to: 0.03 } }
/** The ink bands: the lips (a dark rim), the dark leather, the near-black mouth, the tongue, then the ear cups. */
const MOUTH_INK: Ink = [
  // (index 0, the lips' band: the cream round the mouth a shade darker, see zorroInk: the slit's walls step with the
  // mesher's cells, and a dark band there drew a jagged seam; the ink line draws the seam)
  { below: 0.008, color: [0, 0, 0] },
  { below: 0.0028, color: [0x2a, 0x1c, 0x22] },
  { below: -0.0045, color: [0x1c, 0x17, 0x1b] },
  { below: -0.02, color: [0x10, 0x08, 0x0b] },
  { below: -0.06, color: [0xc4, 0x6c, 0x7c] },
]
const tint = (c: Rgb, k: number): Rgb => [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)]
export const zorroInk = (v: ZorroVariant): Ink => [
  { below: MOUTH_INK[0]!.below, color: tint(coatOf(v).colors.cream, 0.86) },
  ...MOUTH_INK.slice(1),
  { below: -0.09, color: coatOf(v).cup },
]
const PAD_INK = { at: 0.003, slope: 10, floor: -0.012 }
const WALL_INK_MIN = -0.045
const WALL_INK = { lip: 0.005, lipTo: [0.02, 0.03] as [number, number], rim: 0.001, dark: [0.4, 0.65] as [number, number] }
const LIP_INK = { value: 0.005, bead: 0.004, lower: 0.016 }
const TONGUE_INK = -0.075
const TONGUE = { from: 0.016, drop: 0.014, k: 0.01 }
const NOSTRIL_AT: V3 = [0.8, 0.1, 0.55]
const NOSTRIL_HEAD: V3 = [0.008, 0.006, 0.008]
const NOSTRIL_TAIL: V3 = [0.01, 0.004, 0.006]
/** the face's ink line from each eye's front corner down the muzzle: the gray fox's black stripe to the mouth (half
 * width, world units) or a thin tear line; the head-local offsets of its start and end from the eye (and the end's
 * |z|, which only steers its ray) */
const MASK = {
  stripe: { w: 0.013, from: [0.03, -0.03] as [number, number], to: [0.14, -0.04, 0.035] as V3 },
  tear: { w: 0.0085, from: [0.024, -0.028] as [number, number], to: [0.07, -0.06, 0.042] as V3 },
  slope: 20,
}

/** Eyes, nostrils, mouth and the face's ink line, placed on the plain body field `f`. */
function face(D: Design, f: Field, eyeScale: number, mask: 'stripe' | 'tear') {
  const { hat, hdir, hlocal, HK } = D
  const H = slitH(D.mesh)
  const S = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const { p, n } = hitSurface(f, hat(EYE_FROM), hdir([EYE_DIR[0], EYE_DIR[1], EYE_DIR[2] * side]))
    return { p: add(p, n, -EYE_SINK * S), n, up: [0, 1, 0], fwd: norm(hdir([1, 0.05, 0])) }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET.out) * S), r: SOCKET.r * S }))

  const pad = ellipsoid('pad', hat(D.padC), D.hr(PAD.r), 0, D.HEAD_AXES)
  const up = hdir([0, 1, 0])
  const nostrils: Part[] = []
  for (const side of [1, -1]) {
    const { p, n } = hitSurface(f, hat(D.padC), hdir(norm([NOSTRIL_AT[0], NOSTRIL_AT[1], NOSTRIL_AT[2] * side])))
    const along = norm(tangent(add(mul(up, -0.6), [0, 0, side], 1), n))
    const across = cross(n, along)
    nostrils.push(ellipsoid('nostril', add(p, n, 0.002), mul(NOSTRIL_HEAD, HK), 0, [along, across, n]))
    nostrils.push(ellipsoid('nostril', add(add(p, along, 0.011 * HK), n, 0.002), mul(NOSTRIL_TAIL, HK), 0, [along, across, n]))
  }

  // the face's ink line: a polyline from the eye's front corner down the muzzle's side, dropped onto the surface
  const M = MASK[mask]
  const maskLines: V3[][] = eyes.map((e, i) => {
    const side = i === 0 ? 1 : -1
    const le = hlocal(e.p)
    const a: V3 = [le[0] + M.from[0], le[1] + M.from[1], le[2]]
    const b: V3 = [le[0] + M.to[0], le[1] + M.to[1], M.to[2] * side]
    const out: V3[] = []
    for (let s = 0; s <= 12; s++) {
      const u = s / 12
      const t: V3 = add(mul(a, 1 - u), b, u)
      const o = hat([t[0], -0.02, 0])
      out.push(hitSurface(f, o, sub(hat(t), o), 0.5).p)
    }
    return out
  })
  const maskInk = (p: V3) => {
    let d = Infinity
    for (const line of maskLines) {
      if (dist3(...p, line[6]!) > 0.25) continue
      for (let i = 0; i < line.length - 1; i++) d = Math.min(d, segDist(p, line[i]!, line[i + 1]!))
    }
    return d === Infinity ? 1 : Math.max(-0.012, (d - M.w) * MASK.slope - 0.0046)
  }

  // the mouth: one groove from the corner at one cheek, forward along the muzzle's lower side, round under the nose pad
  // and back to the other corner
  const ctrl = (k: number, t: number) => {
    const u = t * (MOUTH_CTRL.length - 1)
    const i = Math.min(MOUTH_CTRL.length - 2, Math.floor(u))
    return MOUTH_CTRL[i]![k]! + (MOUTH_CTRL[i + 1]![k]! - MOUTH_CTRL[i]![k]!) * (u - i)
  }
  const rough: { p: V3; r: number }[] = []
  const sideLine = (side: number) => {
    const out: { p: V3; r: number }[] = []
    for (let i = 0; i <= 12; i++) {
      const t = i / 12
      const ang = ctrl(1, t)
      const { p } = hitSurface(f, hat([ctrl(0, t), MOUTH_Y, 0]), hdir([0, Math.sin(ang), Math.cos(ang) * side]), 0.6)
      out.push({ p, r: ctrl(2, t) })
    }
    return out
  }
  rough.push(...sideLine(1))
  for (let i = 1; i < MOUTH_FRONT.steps; i++) {
    const th = MOUTH_FRONT.th * (1 - (2 * i) / MOUTH_FRONT.steps)
    const { p } = hitSurface(f, hat([MOUTH_FRONT.x, MOUTH_Y, 0]), hdir(norm([Math.cos(th), MOUTH_FRONT.drop, Math.sin(th)])), 0.6)
    rough.push({ p, r: MOUTH_FRONT.r })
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
  const lineLocal = line.map(hlocal)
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
  const lower: V3[] = []
  const roll: V3[] = []
  const lowRoll: V3[] = []
  const normals = line.map((p) => gradient(f, ...p))
  /** the shut mouth's seam: the upper lip's lower edge, where the jaw's lip meets it at rest (see lineAt) */
  const seam: V3[] = []
  line.forEach((p, i) => {
    const n = normals[i]!
    const r = radii[i]!
    const u = norm(tangent(up, n))
    const P = add(p, n, -r * 0.3)
    upper.push(add(add(P, u, r * 0.95), n, r * 0.25 - LIP * 0.3))
    roll.push(add(add(p, u, H + ROLL.up), n, -ROLL.in))
    lowRoll.push(add(add(p, u, -(H + LOW_ROLL.r - LOW_ROLL.over)), n, -LOW_ROLL.in))
    lower.push(add(add(P, u, -(H + LOWER_LIP.drop)), n, r * 0.25 - LIP * 0.3 + LOWER_LIP.out))
    seam.push(add(p, u, H))
    line[i] = add(p, u, -r * 0.45)
  })
  const lips: Part[] = [tube('lip', upper, radii.map((r) => Math.max(LIP, r * 0.8)), 0), tube('lip', lower, radii.map(() => LOWER_LIP.r), 0)]
  const rollLip = tube('lip', roll, roll.map((_, i) => ROLL.r * (0.55 + 0.45 * Math.sin((Math.PI * i) / (roll.length - 1)))), 0)
  const lowRollLip = tube('lip', lowRoll, lowRoll.map((_, i) => LOW_ROLL.r * (0.5 + 0.5 * Math.sin((Math.PI * i) / (lowRoll.length - 1)))), 0)
  const lineTaper = (t: number) => {
    const mid = Math.abs(t - 0.5) * 2
    return MOUTH_LINE.side + (MOUTH_LINE.front - MOUTH_LINE.side) * (1 - smooth(0.12, 0.34, mid)) + 0.01 * smooth(0.8, 1, mid)
  }
  const mouthC: V3 = mul(line.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 1 / line.length)
  const mouthR = Math.max(...line.map((q) => Math.hypot(...sub(q, mouthC)))) + 0.05
  const reachAt = (l: V3) => {
    const pocket = SLIT.depth * (SLIT.depthCorner + (1 - SLIT.depthCorner) * smooth(SLIT.back, SLIT.back + SLIT.deepen, l[0]))
    const t = smooth(SLIT.back + SLIT.through[0], SLIT.back + SLIT.through[1], l[0])
    return pocket + (1 - pocket) * t
  }
  const inkReachAt = (l: V3) => Math.min(SLIT.depth, reachAt(l))
  const slit = (p: V3) => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return 1
    const l = hlocal(p)
    const depth = -f(...p)
    const h = Math.min(SLIT.hMax, H * (SLIT.corner + (1 - SLIT.corner) * smooth(SLIT.back, SLIT.back + SLIT.taper, l[0])) + SLIT.grow * Math.max(0, depth))
    const off = Math.abs(l[1] - slitY(l[0], l[2])) * HK
    const dy = off - h
    const bowl = 1 - SLIT.bowl * Math.min(1, off / SLIT.hMax) ** 2
    const reach = bowl * reachAt(l)
    const back = SLIT.back + SLIT.round * (off / SLIT.hMax) ** 2
    return -smin(smin(-dy, reach - depth, SLIT.k), -(back - l[0]) * HK, SLIT.k)
  }
  const tongue = (p: V3) => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return 1
    const l = hlocal(p)
    const below = (slitY(l[0], l[2]) - l[1]) * HK
    const smax = (a: number, b: number) => -smin(-a, -b, TONGUE.k)
    return smax(smax(TONGUE.drop - below, TONGUE.from + f(...p)), (SLIT.back + 0.03 - l[0]) * HK)
  }
  const jawShare = (p: V3) => {
    const l = hlocal(p)
    const ramp = JAW.ramp + (JAW.rampBack - JAW.ramp) * (1 - smooth(SLIT.back - 0.03, SLIT.back + 0.02, l[0]))
    const upR = ramp + JAW.deep.ramp * smooth(JAW.deep.from, JAW.deep.to, -f(...p))
    return smooth(-upR, ramp, slitY(l[0], l[2]) - l[1]) * smooth(JAW.fade[0], JAW.fade[1], l[0])
  }
  const lineDist = (p: V3) => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return 1
    let bd = Infinity
    for (let i = 0; i < line.length - 1; i++) bd = Math.min(bd, segDist(p, line[i]!, line[i + 1]!))
    return bd
  }
  // The closed mouth's ink line, drawn on the seam where the lips meet at rest: the upper lip's vertices measure from
  // where they are, the jaw's from where they are with the mouth shut (slid up 2H by the jaw's rest, × their share of
  // it), so the line lies across both, its edges smooth. (Drawn in the slit's gap on the upper lip alone, its lower
  // edge stepped along the jaw's vertices: a jagged black edge that read as teeth up close.)
  const lineAt = (p0: V3): [number, number, number, number] => {
    if (Math.hypot(...sub(p0, mouthC)) > mouthR) return [0.1, 0, 0, 0]
    const p = add(p0, up, 2 * H * jawShare(p0))
    let best: [number, number, number, number] = [0.1, 0, 0, 0]
    let bd = Infinity
    for (let i = 0; i < seam.length - 1; i++) {
      const a = seam[i]!
      const ab = sub(seam[i + 1]!, a)
      const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
      const c = add(a, ab, k)
      const off = sub(c, p)
      const d = dot(off, off)
      if (d >= bd) continue
      bd = d
      const n = norm(add(mul(normals[i]!, 1 - k), normals[i + 1]!, k))
      const t = tangent(off, n)
      best = [t[0], t[1], t[2], lineTaper((i + k) / (seam.length - 1))]
    }
    return best
  }

  const near = (g: Part, p: V3, m: number) => dist3(...p, g.bc) - g.br < m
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
      for (const s of sockets) d = -smin(-d, dist3(x, y, z, s.c) - s.r, SOCKET.k)
      if (Math.hypot(...sub(p, mouthC)) < mouthR + 0.03) {
        for (const l of lips) if (near(l, p, 0.05)) d = smin(d, l.dist(x, y, z), 0.011)
        d = -smin(-d, slit(p), 0.005)
        if (near(rollLip, p, 0.03)) d = smin(d, rollLip.dist(x, y, z), ROLL.k)
        if (near(lowRollLip, p, 0.03)) d = smin(d, lowRollLip.dist(x, y, z), LOW_ROLL.k)
        if (d > -0.01) d = smin(d, tongue(p), 0.005)
      }
      for (const o of nostrils) if (near(o, p, 0.03)) d = -smin(-d, o.dist(x, y, z), 0.004)
      return d
    }
  /** how far p is in from the mouth's line across the head's x, z (world) */
  const inwardAt = (p: V3) => {
    const l = hlocal(p)
    let d = Infinity
    for (let i = 0; i < lineLocal.length - 1; i++) {
      const a = lineLocal[i]!
      const b = lineLocal[i + 1]!
      d = Math.min(d, segDist([l[0], 0, l[2]], [a[0], 0, a[2]], [b[0], 0, b[2]]))
    }
    return d * HK
  }
  const inkAt = (p: V3) => {
    const depth = Math.max(0, -f(...p))
    const pd = near(pad, p, 0.04) ? pad.dist(...p) : 1
    let nose = Math.max(PAD_INK.floor, (pd - PAD_INK.at) * PAD_INK.slope - 0.006)
    const o = nearest(nostrils, p, 0.03)
    if (o < 0.03) nose = Math.min(nose, Math.max(-0.035, o * 2 - 0.004 - 2 * depth))
    // the face's stripe / tear line (never inside the mouth)
    if (slit(p) >= 0.008) nose = Math.min(nose, maskInk(p))
    const low = near(lowRollLip, p, 0.02) ? lowRollLip.dist(...p) : 1
    const upD = near(rollLip, p, 0.02) ? rollLip.dist(...p) : 1
    const lowRim = lineDist(p) < LIP_INK.lower && jawShare(p) > 0.5
    if (slit(p) >= 0.008) return Math.min(low, upD) < LIP_INK.bead || lowRim ? Math.min(nose, LIP_INK.value) : nose
    // the walls darken by how far in from the mouth's line they are across x, z (not by depth under the surface: a
    // vertex a cell inside the 1.5-cell slit is already deep, and its dark spread over the lip's edge as a jagged rim)
    const inward = inwardAt(p)
    const into = inward / inkReachAt(hlocal(p))
    let wall = Math.min(nose, WALL_INK.lip + (WALL_INK.rim - WALL_INK.lip) * smooth(WALL_INK.lipTo[0], WALL_INK.lipTo[1], inward))
    wall = wall + (WALL_INK_MIN - wall) * smooth(WALL_INK.dark[0], WALL_INK.dark[1], into)
    const lipD = Math.min(upD, low)
    wall = wall + (Math.max(wall, LIP_INK.value) - wall) * smooth(0.01, 0.002, lipD)
    const l = hlocal(p)
    const below = (slitY(l[0], l[2]) - l[1]) * HK
    const onTongue = smooth(0.004, 0, tongue(p)) * smooth(0.9, 0.99, jawShare(p)) * smooth(0.004, 0.009, below)
    // (the tongue's pink over the jaw's floor; a min with the floor's dark here once inked every wall near-black, and
    // the shut jaw's top, poking through the upper lip's edge, drew the jagged black rim)
    return wall + (TONGUE_INK - wall) * onTongue
  }
  const shadeAt = (p: V3) => {
    if (nearest(nostrils, p, 0.03) > 0.01) return 1
    const k = Math.min(1, Math.max(0, -f(...p) / 0.01))
    return 1 - 0.45 * k * k * (3 - 2 * k)
  }
  const pocketAt = (p: V3) => {
    if (slit(p) >= 0.008) return 0
    const into = -f(...p) / inkReachAt(hlocal(p))
    return smooth(WALL_INK.dark[0] - 0.15, WALL_INK.dark[0], into) * smooth(-0.002, 0.004, tongue(p))
  }
  const front = line[Math.floor(line.length / 2)]!
  return { eyes, front, mouth: line, carve, inkAt, lineAt, shadeAt, jawShare, pocketAt, maskLines }
}

// ── flaps ───────────────────────────────────────────────────────────────────
/** the share of sampled flaps kept per bone (BONES order): the chest's front (root, neck), the cheek ruff (head), the
 * backs of the thighs (upBL, upBR) and the whole brush (the tail bones); nothing else */
const FLAP_KEEP = [0.3, 0.3, 0.35, 0, 0, 0, 0, 0.3, 0.3, 0, 0, 0, 0, 0, 0.45, 0.5, 0.5, 0, 0]
const NO_FLAP: Region[] = ['nail']

/** Silhouette flaps, grouped by the bone they ride (only where that bone holds ≥ 95% of the skin). */
function bodyFlaps(D: Design, body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, color: Record<Region, Rgb>): Flap[][] {
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      const r = regionAt(tiles, p)
      if (NO_FLAP.includes(r)) return null
      const w = weights(p)
      const b = dominant(w)
      if (w[b]! < 0.95 || !FLAP_KEEP[b]) return null
      // the chest: its front, below the withers
      if ((b === 0 || b === NECK_BONE) && (p[0] < D.S.chest.c[0] || p[1] > D.S.withers.c[1] - 0.02)) return null
      // the cheek ruff: the cheeks' lower backs, behind the eyes
      if (b === HEAD_BONE) {
        const l = D.hlocal(p)
        if (l[0] > 0.04 || l[1] > -0.01 || Math.abs(l[2]) < 0.05) return null
      }
      // the thighs: only their backs, high
      if ((b === 7 || b === 8) && p[1] < D.S.hind[1]![1]) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? color[r] : null
    },
    (p) => {
      const b = dominant(weights(p))
      if (b >= TAIL_BONE && b < TAIL_BONE + 3) return norm([-1, -0.15, 0])
      if (b === HEAD_BONE) return norm([-0.6, -1, 0])
      if (b >= 5) return [0, -1, 0]
      return norm([-0.3, -1, 0])
    },
    23,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const b = dominant(weights(f.p))
    if ((b === 7 || b === 8) && f.n[0] > -0.3) continue
    out[b]!.push(f)
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Zorro {
  /** the whole body, skinned to BONES; it carries `ink`, `inkLine`, `shade` and `planeBias` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  /** the region grid's cell (VOX, a kit's scaled down with it) */
  vox: number
  eyes: EyeSpec[]
  eyeScale: number
  flaps: Flap[][]
  /** each bone's pivot (rest pose) and the jaw's rest position under the head (slid up to shut the mouth) */
  pivots: V3[]
  jawRest: V3
  /** the tail bones' rest directions (each toward the next joint), for their side-to-side swing */
  tailDirs: V3[]
  /** the body's middle (the pounce pitches about it) */
  centre: V3
  /** how big it is beside its adult (zorroScale: 1 for an adult): the clips' distances scale by it */
  scale: number
  /** the front of the mouth between the lips (rest pose): the bite point */
  bite: V3
  mouth: V3[]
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
  min[2] = Math.max(min[2]!, -0.5)
  max[2] = Math.min(max[2]!, 0.5)
  return { min, max }
}

const FACE_BIAS = 0.6
const EAR_BIAS = 0.5

export function buildZorro(variant: ZorroVariant, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Zorro {
  const D = design(PAIRING[variant].shape)
  const coat = coatOf(variant)
  const eyeScale = D.S.eye * D.HK
  const ears = [earPart(D, 1), earPart(D, -1)] as const
  const tail = tailPart(D)
  const core = bodyParts(D, ears, tail.part)
  const legs = LEGS.map((k) => legPart(D, k))
  const parts = [...core, ...legs]
  const plain = zorroField(core, legs)
  const { eyes, front, mouth, carve, inkAt, lineAt, shadeAt, jawShare, pocketAt } = face(D, plain, eyeScale, coat.mask)
  const f = carve(plain)
  const b = bounds(parts, 0.04)
  const body = surfaceNets(f, b.min, b.max, D.mesh)
  const weights = skinner(D, parts, tail.part, ears, jawShare)
  const pos = body.attributes.position as THREE.BufferAttribute
  const nrm = body.attributes.normal as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const shade = new Float32Array(pos.count)
  const bias = new Float32Array(pos.count * 3)
  const lock = new Uint8Array(pos.count)
  const pocketNormal = norm(D.hdir([1, -0.4, 0]))
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    let k = inkAt(p)
    for (const e of ears) if (dist3(...p, e.solid.bc) < e.solid.br + 0.02) k = Math.min(k, Math.max(EAR_INK.floor, EAR_INK.band + EAR_INK.slope * hollowDist(e, p)))
    ink[i] = k
    inkLine.set(lineAt(p), i * 4)
    let sh = shadeAt(p)
    for (const e of ears) {
      if (dist3(...p, e.solid.bc) > e.solid.br) continue
      const t = Math.min(1, Math.max(0, -e.solid.dist(...p) / 0.02))
      sh = Math.min(sh, 1 - 0.3 * t * t * (3 - 2 * t))
    }
    shade[i] = sh
    const w = weights(p)
    const n: V3 = [nrm.getX(i), nrm.getY(i), nrm.getZ(i)]
    const l = D.hlocal(p)
    const upH = dot(n, D.HEAD_AXES[1])
    const faceB = FACE_BIAS * (w[HEAD_BONE]! + w[JAW_BONE]!) * smooth(0.02, 0.12, l[0]) * smooth(-0.35, 0.05, upH)
    bias[i * 3] = faceB
    for (const [ei, e] of ears.entries()) {
      if (dist3(...p, e.solid.bc) > e.solid.br) continue
      bias[i * 3] = bias[i * 3]! + EAR_BIAS * w[3 + ei]! * smooth(-0.1, 0.3, n[0])
    }
    bias[i * 3 + 2] = 0.7 * faceB + 0.3 * w[NECK_BONE]!
    const pk = pocketAt(p)
    if (pk > 0) {
      const q = norm(add(mul(n, 1 - pk), pocketNormal, pk))
      nrm.setXYZ(i, q[0], q[1], q[2])
    }
    const line = inkLine.subarray(i * 4, i * 4 + 3)
    // (and the face's ink: the nose, and the stripe / tear line, which the simplifier breaks into dashes)
    lock[i] = Math.hypot(line[0]!, line[1]!, line[2]!) < 0.03 || (k < 0.012 && dist3(...p, front) < 0.42 * D.HK) ? 1 : 0
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  body.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  addSkin(body, weights)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  let tailLen = 0
  for (let i = 1; i < tail.pts.length; i++) tailLen += Math.hypot(...sub(tail.pts[i]!, tail.pts[i - 1]!))
  const tiles = paint(D, [...parts, ...nailsOf(D)], b.min, dims, coat, ears, tailLen)
  const flaps = bodyFlaps(D, body, tiles, flapSettings, weights, coat.colors)
  const tailAt = (u: number) => tail.pts[Math.round(u * (tail.pts.length - 1))]!
  const tailPivots = TAIL_JOINTS.map(tailAt)
  const tailDirs = TAIL_JOINTS.map((u, i) => norm(sub(i + 1 < TAIL_JOINTS.length ? tailAt(TAIL_JOINTS[i + 1]!) : tailAt(1), tailAt(u))))
  const pivots: V3[] = [
    [0, 0, 0],
    NECK_PIVOT(D),
    POLL(D),
    ears[0].base,
    ears[1].base,
    ...LEGS.map((k) => legPts(D, k)[0]!),
    ...LEGS.map((k) => legPts(D, k)[1]!),
    D.hat(JAW_HINGE),
    ...tailPivots,
    legPts(D, 'FL')[2]!,
    legPts(D, 'FR')[2]!,
  ]
  // the jaw's rest: slid up twice the slit's height, the lips pressed shut
  const jawRest = add(sub(pivots[JAW_BONE]!, pivots[HEAD_BONE]!), D.hdir([0, 1, 0]), 2 * slitH(D.mesh))
  // a kit, built with the adult's head size, scaled down to its own (KIT_POST): the mesh and every point on it, the
  // region grid; the ink and its line stay in the build's units (the ink bands' thresholds are), the paper's tiles and
  // the flaps' size the fox's
  const k = D.post
  const out = simplify ? simplifyMesh(body, simplify, lock) : body
  if (k !== 1) out.scale(k, k, k)
  const at = (p: V3): V3 => mul(p, k)
  return {
    body: out,
    tiles: { ...tiles, min: at(tiles.min) },
    vox: VOX * k,
    eyes: eyes.map((e) => ({ ...e, p: at(e.p) })),
    eyeScale: eyeScale * k,
    flaps: flaps.map((list) => list.map((f) => ({ ...f, p: at(f.p) }))),
    pivots: pivots.map(at),
    jawRest: at(jawRest),
    tailDirs,
    centre: at([(D.S.foreX + D.S.hindX) / 2, D.S.spine[1]![1], 0]),
    scale: zorroScale(variant),
    bite: at(front),
    mouth: mouth.map(at),
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface ZorroPose {
  /** whole-body bob (world units) and breath (a tiny swell about the ground) */
  bob: number
  breath: number
  /** the body's roll (rad, + = leaning to its left) */
  roll: number
  /** pitching about the hind hips (rad, + = the front up), the hind feet pinned where they stand */
  rear: number
  /** pitching about the body's middle (rad, + = nose up), and a shift forward and up (world): the pounce's flight */
  pitch: number
  fwd: number
  lift: number
  /** the heading (rad about y; the pounce turns round to trot back) */
  yaw: number
  /** neck raise and head nod (rad, + = up), head turn (+ = toward its left), head tilt (rad, + = the left ear down) */
  neck: number
  nod: number
  headYaw: number
  tilt: number
  /** per ear [left, right]: tip back and tip out (rad) */
  earBack: [number, number]
  earOut: [number, number]
  /** per leg FL, FR, BL, BR: swing at the shoulder / hip (+ = forward) and bend at the elbow / stifle (+ = foot back) */
  hip: [number, number, number, number]
  knee: [number, number, number, number]
  /** the fore paws FL, FR: bend at the wrist (rad, + = the toes turn back and down) */
  wrist: [number, number]
  /** the jaw: open (rad) and a sideways grind */
  jaw: number
  jawSide: number
  /** the tail: its three bones' side-to-side swing (rad, + = toward its left) and a lift at the root (rad, + = up), and
   * a droop down each bone (rad, + = down) */
  wag: [number, number, number]
  tailLift: number
  droop: [number, number, number]
}

export const FROZEN: ZorroPose = {
  bob: 0,
  breath: 1,
  roll: 0,
  rear: 0,
  pitch: 0,
  fwd: 0,
  lift: 0,
  yaw: 0,
  neck: 0,
  nod: 0,
  headYaw: 0,
  tilt: 0,
  earBack: [0, 0],
  earOut: [0, 0],
  hip: [0, 0, 0, 0],
  knee: [0, 0, 0, 0],
  wrist: [0, 0],
  jaw: 0,
  jawSide: 0,
  wag: [0, 0, 0],
  tailLift: 0,
  droop: [0, 0, 0],
}

/** How much of each motion (1 = as designed) and the rate (× the clip's). */
export interface ZorroAmount {
  legs: number
  head: number
  ears: number
  tail: number
  bob: number
  rate: number
}
export const ZORRO_AMOUNT: ZorroAmount = { legs: 1, head: 1, ears: 1, tail: 1, bob: 1, rate: 1 }

/** a keyframed value: [time, value] pairs, eased between them, held before the first and after the last */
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
const mix = (a: number, b: number, k: number) => a + (b - a) * k
const mix4 = (a: readonly number[], b: readonly number[], k: number) => a.map((v, i) => mix(v, b[i]!, k)) as [number, number, number, number]

/** one trot stride (s): quick light steps */
export const STRIDE = 0.56
/** a trot: diagonal pairs (FL with BR, FR with BL) */
const LEG_PHASE = [0, Math.PI, Math.PI, 0]

/**
 * The trot on the spot: diagonal pairs swing together; while a leg bears weight the elbow / stifle turns against the
 * swing so the paw stays flat, and on the forward swing it folds back, lifting the paw. The body floats a little
 * between steps, the head stays level and steady, the brush streams out behind with a soft ripple.
 */
export function walkPose(t: number, headYaw = 0, a: ZorroAmount = ZORRO_AMOUNT, k = 1): ZorroPose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  const hip = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.42 : 0.36) * Math.sin(ph + o)) as ZorroPose['hip']
  const knee = LEG_PHASE.map((o, i) => hip[i]! + a.legs * (i < 2 ? 1.05 : 0.9) * Math.max(0, Math.cos(ph + o)) ** 1.4) as ZorroPose['knee']
  const breath = Math.sin((2 * Math.PI * t) / 3.0)
  return {
    ...FROZEN,
    bob: a.bob * 0.014 * k * Math.cos(2 * ph),
    breath: 1 + 0.006 * breath,
    roll: a.bob * 0.015 * Math.sin(ph),
    neck: a.head * (-0.12 + 0.02 * Math.sin(2 * ph + 1.1)),
    nod: a.head * (0.06 - 0.025 * Math.sin(2 * ph + 0.6)),
    headYaw: headYaw + a.head * 0.04 * Math.sin(ph + 0.4),
    earBack: [a.ears * (-0.05 + 0.03 * Math.sin(2 * ph - 0.6)), a.ears * (-0.05 + 0.03 * Math.sin(2 * ph - 0.2))],
    hip,
    knee,
    wrist: [a.legs * 0.8 * Math.max(0, Math.cos(ph + LEG_PHASE[0]!)) ** 2, a.legs * 0.8 * Math.max(0, Math.cos(ph + LEG_PHASE[1]!)) ** 2],
    // the brush streams out: lifted level, a ripple running down it
    wag: [a.tail * 0.06 * Math.sin(ph), a.tail * 0.1 * Math.sin(ph - 0.7), a.tail * 0.14 * Math.sin(ph - 1.4)],
    tailLift: a.tail * (0.1 + 0.03 * Math.sin(2 * ph - 1)),
    droop: [0, a.tail * 0.04 * Math.sin(2 * ph - 1.6), a.tail * 0.06 * Math.sin(2 * ph - 2.2)],
  }
}

/** an ear flick: a quick swing and a slower settle, once every `period` s at phase `at` */
const flick = (t: number, period: number, at: number) => {
  const x = ((t % period) / period - at) * period
  return x > 0 ? Math.exp(-x * 5) * Math.min(1, x * 18) : 0
}

/** the sit: the front raised about the hind hips and the whole body lowered until the haunches rest on the ground,
 * the fore legs kept upright, the hind legs folded under (thigh forward, hock flat), the brush curled round the paws */
export const SIT = { rear: 0.6, lift: -0.27, hindHip: 0.95, hindKnee: 1.55, neck: -0.25, nod: -0.32, wag: [0.65, 0.95, 1.05] as [number, number, number], tailLift: -0.72, droop: [0.15, 0.15, 0.1] as [number, number, number] }
/** one idle (s): standing, looking round, sitting down, the brush curled round the paws, ears swivelling, standing */
export const IDLE = 12

/** Standing about, then sitting: the ears swivel independently, the head looks round, it sits with the brush curled
 * round its paws, and gets up again. `k`: the build's scale beside its adult (a kit sits lower). */
export function idlePose(t: number, headYaw = 0, a: ZorroAmount = ZORRO_AMOUNT, k = 1): ZorroPose {
  const u = t % IDLE
  const sit = keyed(
    [
      [2.0, 0],
      [3.0, 1],
      [9.2, 1],
      [10.2, 0],
    ],
    u,
  )
  const curl = keyed(
    [
      [2.7, 0],
      [3.6, 1],
      [8.8, 1],
      [9.6, 0],
    ],
    u,
  )
  const look = keyed(
    [
      [0, 0],
      [0.8, 0.4],
      [1.8, 0.4],
      [3.6, 0],
      [5.0, -0.35],
      [6.4, -0.35],
      [7.2, 0.2],
      [8.4, 0.2],
      [9.0, 0],
    ],
    u,
  )
  const breath = Math.sin((2 * Math.PI * t) / 3.4)
  const fl = [flick(t, 2.3, 0.2), flick(t, 3.7, 0.6)]
  const r = SIT.rear * sit * a.legs
  return {
    ...FROZEN,
    bob: a.bob * -0.004 * (1 - breath),
    breath: 1 + a.bob * 0.014 * breath,
    rear: r,
    lift: SIT.lift * sit * a.legs * k,
    neck: a.head * (0.02 * breath + SIT.neck * sit),
    nod: a.head * (0.03 * breath + SIT.nod * sit),
    headYaw: headYaw * (1 - Math.abs(look)) + a.head * look,
    tilt: a.head * 0.12 * Math.sin(t * 0.6) * sit,
    // the ears swivel on their own: one turned out and back to listen, the other flicked
    earBack: [a.ears * (0.4 * fl[0]! + 0.18 * Math.max(0, Math.sin(t * 0.9))), a.ears * (0.4 * fl[1]! + 0.18 * Math.max(0, Math.sin(t * 0.9 + 2)))],
    earOut: [a.ears * (0.3 * fl[0]! + 0.12 * Math.sin(t * 0.9)), a.ears * (0.3 * fl[1]! - 0.12 * Math.sin(t * 0.9 + 2))],
    // the fore legs stay upright as the front rises; the hind legs fold under the lowered haunches
    hip: [-r, -r, SIT.hindHip * sit * a.legs - r, SIT.hindHip * sit * a.legs - r],
    knee: [0, 0, SIT.hindKnee * sit * a.legs, SIT.hindKnee * sit * a.legs],
    wag: [a.tail * (SIT.wag[0] * curl + 0.04 * Math.sin(t * 1.3)), a.tail * SIT.wag[1] * curl, a.tail * (SIT.wag[2] * curl + 0.08 * Math.sin(t * 1.3 - 1))],
    tailLift: a.tail * SIT.tailLift * curl,
    droop: [a.tail * SIT.droop[0] * curl, a.tail * SIT.droop[1] * curl, a.tail * SIT.droop[2] * curl],
  }
}

/** one meal (s): reach down to the paper mouse, three bites, back up, chewing, a pause */
export const EAT = 7
/** the reach: the front lowered (a bow about the hind hips), the neck lowered and the head nodded so the front of the
 * mouth meets the mouse on the ground, the muzzle pointing down and forward */
export const REACH = { rear: -0.24, neck: -0.82, nod: 0.22, fore: 0.6 }
/** the reach scaled by `k` (the stage solves k per shape so the mouth meets the mouse: longer legs reach further) */
export const reachBy = (k: number): typeof REACH => ({ rear: REACH.rear * k, neck: REACH.neck * k, nod: REACH.nod, fore: REACH.fore * k })
export const BITES = [1.1, 1.85, 2.6]
const JAW_OPEN = { bite: 0.42, chew: 0.14 }

/**
 * Eating a paper mouse: the head reaches down and forward (–1.0 s), three bites (each a wide open, a snap shut and a
 * tug back), the head comes up (–3.6 s) and chews with a sideways grind (–6.2 s).
 */
export function eatPose(t: number, headYaw = 0, a: ZorroAmount = ZORRO_AMOUNT, reach: typeof REACH = REACH): ZorroPose {
  const u = (t * a.rate) % EAT
  const down = keyed(
    [
      [0, 0],
      [0.95, 1],
      [3.0, 1],
      [3.6, 0],
    ],
    u,
  )
  let bite = 0
  let tug = 0
  for (const at of BITES) {
    const x = u - at
    if (x < -0.3 || x > 0.7) continue
    bite = Math.max(bite, x < 0 ? smooth(-0.3, 0, x) : 1 - smooth(0.25, 0.4, x))
    tug = Math.max(tug, smooth(0.3, 0.42, x) * (1 - smooth(0.42, 0.7, x)))
  }
  const chewOn = smooth(3.4, 3.7, u) * (1 - smooth(5.9, 6.2, u))
  const cp = 2 * Math.PI * 1.8 * (u - 3.4)
  const chewOpen = chewOn * (0.5 - 0.5 * Math.cos(cp))
  const grind = chewOn * Math.sin(cp - 0.8)
  const breath = Math.sin((2 * Math.PI * t) / 3.4)
  const r = reach.rear * down * a.legs
  return {
    ...FROZEN,
    bob: a.bob * -0.004 * (1 - breath),
    breath: 1 + a.bob * 0.012 * breath,
    rear: r,
    neck: a.head * (reach.neck * down + 0.05 * tug + 0.03 * chewOn),
    nod: a.head * (reach.nod * down + 0.08 * tug + 0.06 * chewOn),
    headYaw: headYaw * (1 - down) + a.head * (0.05 * tug + 0.05 * grind),
    earBack: [a.ears * -0.1 * down, a.ears * -0.1 * down],
    earOut: [a.ears * 0.05 * down, a.ears * 0.05 * down],
    hip: [-r - reach.fore * down * a.legs, -r - reach.fore * down * a.legs, -r, -r],
    knee: [-2 * reach.fore * down * a.legs, -2 * reach.fore * down * a.legs, 0, 0],
    jaw: a.head * (JAW_OPEN.bite * bite + JAW_OPEN.chew * chewOpen),
    jawSide: a.head * 0.06 * grind,
    wag: [a.tail * 0.1 * Math.sin(t * 3), a.tail * 0.14 * Math.sin(t * 3 - 0.5), a.tail * 0.18 * Math.sin(t * 3 - 1)],
    tailLift: a.tail * 0.05 * down,
  }
}

/** one pounce (s): stalk and crouch, the leap, forepaws first into the ground, up again, turn and trot back */
export const POUNCE = 4.8
/** the pounce's timing (s) and size: the crouch's drop and the leap's height and length (world) */
const LEAP = { crouch: -0.07, height: 0.55, length: 0.85, take: 0.95, land: 1.75, up: 2.45, turn: 2.9, back: 3.9, home: 4.4 }

/**
 * The mouse pounce: a stalk with the ears pricked and the body low (–0.95 s), a spring into a high arc with the fore
 * legs reaching forward and down and the hind legs trailing, the brush lifting as a rudder; it comes down forepaws
 * first, nose into the ground (–1.75 s), holds the dive, rises (–2.45 s), turns round and trots back to its place
 * (–4.4 s), turning to face ahead again.
 */
export function pouncePose(t: number, headYaw = 0, a: ZorroAmount = ZORRO_AMOUNT, k = 1): ZorroPose {
  const u = (t * a.rate) % POUNCE
  const crouch = keyed(
    [
      [0, 0],
      [0.6, 1],
      [0.88, 1],
      [LEAP.take, 0],
    ],
    u,
  )
  // the flight, 0 → 1 between take-off and landing
  const fl = Math.min(1, Math.max(0, (u - LEAP.take) / (LEAP.land - LEAP.take)))
  const inAir = u > LEAP.take && u < LEAP.land ? 1 : 0
  const dive =
    u < LEAP.land
      ? 0
      : keyed(
          [
            [LEAP.land, 1],
            [LEAP.up - 0.25, 1],
            [LEAP.up, 0],
          ],
          u,
        )
  // turning round (yaw π), trotting back, turning again (2π)
  const yaw = keyed(
    [
      [LEAP.up, 0],
      [LEAP.turn, Math.PI],
      [LEAP.back, Math.PI],
      [LEAP.home, 2 * Math.PI],
    ],
    u,
  )
  const back = keyed(
    [
      [LEAP.turn - 0.1, 0],
      [LEAP.back, 1],
    ],
    u,
  )
  // (a kit's leap is its own size: `k`, its scale beside the adult)
  const fwd = k * a.legs * LEAP.length * (u < LEAP.take ? 0 : u < LEAP.up ? smooth(0, 1, fl) : 1 - back)
  const lift = k * a.legs * (LEAP.height * Math.sin(Math.PI * fl) * inAir + LEAP.crouch * crouch + 0.1 * dive)
  // the body's pitch: nose up at take-off, turning nose down through the arc into the dive
  const pitch = a.legs * (inAir * (0.5 * Math.cos(Math.PI * fl) - 0.15) - 0.5 * dive)
  // the legs: crouched (folded), then in the air the fore legs reaching forward and down, the hind trailing; planted in
  // the dive
  const crouchHip = [0.2, 0.2, 0.35, 0.35]
  const crouchKnee = [0.5, 0.5, 0.75, 0.75]
  const airHip = [0.9 - 0.5 * fl, 0.85 - 0.5 * fl, -0.75, -0.8]
  const airKnee = [0.25 * (1 - fl), 0.25 * (1 - fl), 0.3, 0.35]
  const diveHip = [0.62, 0.56, -0.35, -0.35]
  const diveKnee = [0.4, 0.36, 0.2, 0.2]
  let hip = mix4(mix4(mix4([0, 0, 0, 0], crouchHip, crouch), airHip, inAir), diveHip, dive)
  let knee = mix4(mix4(mix4([0, 0, 0, 0], crouchKnee, crouch), airKnee, inAir), diveKnee, dive)
  // the trot while it turns and goes back
  const trotting = u > LEAP.up ? Math.min(1, (u - LEAP.up) / 0.2, Math.max(0, (LEAP.home - u) / 0.2)) : 0
  if (trotting > 0) {
    const w = walkPose(u, 0, a, k)
    hip = mix4(hip, w.hip, trotting)
    knee = mix4(knee, w.knee, trotting)
  }
  const ears = a.ears * (-0.15 * crouch - 0.1 * inAir)
  return {
    ...FROZEN,
    pitch,
    fwd,
    lift,
    yaw,
    neck: a.head * (-0.25 * crouch + inAir * (0.1 - 0.25 * fl) - 0.3 * dive),
    nod: a.head * (-0.2 * crouch - inAir * 0.15 * fl - 0.25 * dive),
    headYaw: headYaw * (1 - Math.max(crouch, inAir, dive, trotting)),
    earBack: [ears, ears],
    hip,
    knee,
    wrist: [0.4 * crouch + inAir * 0.6 * (1 - fl), 0.4 * crouch + inAir * 0.6 * (1 - fl)],
    wag: [a.tail * 0.15 * crouch * Math.sin(u * 14), a.tail * 0.2 * crouch * Math.sin(u * 14 - 0.7), a.tail * 0.1 * Math.sin(u * 3)],
    tailLift: a.tail * (inAir * (0.1 + 0.55 * fl) + 0.6 * dive + 0.1 * trotting - 0.1 * crouch),
    droop: [0, a.tail * -0.1 * dive, a.tail * -0.15 * dive],
  }
}

/** The blinks: every 3–4 s at uneven gaps with the odd double blink. */
const BLINKS = [1.1, 4.4, 7.6, 7.92, 11.3]
const BLINK_PERIOD = 13.8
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

const _q = new THREE.Quaternion()
const _qz = new THREE.Quaternion()
const _axis = new THREE.Vector3()
const Z = new THREE.Vector3(0, 0, 1)
const rot2 = (x: number, y: number, a: number): [number, number] => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]

/** Sets the rig's bones (in BONES order) to a pose. */
export function applyPose(bones: THREE.Bone[], pose: ZorroPose, rig: { pivots: V3[]; jawRest: V3; tailDirs: V3[]; centre: V3 }) {
  const [root, neck, head, earL, earR] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  // the body turns by `rear` about the hind hips, then by `pitch` about its middle, then shifts by fwd / lift
  const h = rig.pivots[7]!
  const c = rig.centre
  const rh = rot2(h[0], h[1], pose.rear)
  const hx = h[0] - rh[0]
  const hy = h[1] - rh[1]
  const rc = rot2(c[0], c[1], pose.pitch)
  const rt = rot2(hx, hy, pose.pitch)
  const tx = c[0] - rc[0] + rt[0]
  root.position.set(tx * Math.cos(pose.yaw) + pose.fwd, c[1] - rc[1] + rt[1] + pose.lift + pose.bob, -tx * Math.sin(pose.yaw))
  root.rotation.set(pose.roll, pose.yaw, pose.rear + pose.pitch)
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  neck.rotation.set(0, 0, pose.neck)
  head.rotation.set(pose.tilt, -pose.headYaw, pose.nod, 'YZX')
  earL.rotation.set(pose.earOut[0], 0, pose.earBack[0])
  earR.rotation.set(-pose.earOut[1], 0, pose.earBack[1])
  for (let i = 0; i < 4; i++) {
    bones[5 + i]!.rotation.set(0, 0, pose.hip[i]!)
    bones[9 + i]!.rotation.set(0, 0, -pose.knee[i]!)
  }
  bones[PAW_BONE]!.rotation.set(0, 0, -pose.wrist[0])
  bones[PAW_BONE + 1]!.rotation.set(0, 0, -pose.wrist[1])
  bones[JAW_BONE]!.position.set(...rig.jawRest)
  bones[JAW_BONE]!.rotation.set(0, pose.jawSide, -pose.jaw, 'YZX')
  // the tail: each bone swings sideways about the axis across its own rest direction and droops about z; the root lifts
  for (let i = 0; i < 3; i++) {
    const d = rig.tailDirs[i]!
    _axis.set(-d[1], d[0], 0).normalize()
    _q.setFromAxisAngle(_axis, pose.wag[i]!)
    _q.premultiply(_qz.setFromAxisAngle(Z, (i === 0 ? -pose.tailLift : 0) + pose.droop[i]!))
    bones[TAIL_BONE + i]!.quaternion.copy(_q)
  }
}
