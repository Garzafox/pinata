// PROTOTYPE — el lobo, the piñata Mexican gray wolf (lobo mexicano, Canis lupus baileyi, once native to Nuevo León),
// built procedurally once, standing, then posed by bones. A long-legged, deep-chested, narrow-bodied canid: a level
// back, the chest deep and narrow down to the elbow, a tucked waist, long legs on big paws under the body, a bushy
// tail hanging low from the croup, a broad skull with a long tapering muzzle, small upright ears and a ruff of thicker
// fur round the neck and cheeks. A predator: small cool eyes flush under a brow roll, a flat mouth line.
// One shape, three kept variants (the user's picks, pass 5: CA | CB | CC, the shape C then the colours it wears):
//   shape   — the timber wolf: the real wolf's proportions (BASE) stretched taller, a big ruff and cheeks, a longer
//             bushy tail; legs ≈ 1.35× the photos' (pass 2) and a belly mass under the loin tipped and lifted (pass 3),
//             so the chest is the deepest part and the underline climbs to a moderate tuck at the waist.
//   colours — A: real (grizzled grey-tan, a dark saddle, rusty tawny legs, ear backs and muzzle sides, a cream
//             underside, a black tail tip). B: blue-grey with a lavender saddle, a peach underside and dusty-rose legs.
//             C: an alebrije, charcoal-indigo with turquoise, fuchsia and marigold flames up the flanks and the legs and
//             dots down the back. Every marking is laid from the parts (a part's normal, its own axis, tile rows).
//   body    — ONE smooth implicit surface (../paper/sdf.ts): loin, chest, withers, forechest and croup masses, the neck
//             tube under a ruff, the head (a broad cranium, a brow roll over each eye, cheek ruffs, a long straight
//             muzzle, the nose pad, the lower jaw and chin), small triangular ears (tubes with a cup sunk into their
//             front), the bushy tail, four 4-point legs (unioned with a tiny blend) on round paws with toe lobes and
//             nails. Eye sockets and comma nostrils are carved in.
//             Lobo space: +x forward (muzzle), +y up (the ground is y = 0), +z the wolf's left; world units (the fox's).
//   mouth   — the tortuga's and the hipopótamo's recipe for a wide gape: the lower jaw (the lower lips, the chin, the
//             jaw's underside) is cut off the head along the mouth's surface (low along the muzzle, rising a little to
//             the corner under the eye, then down and back to the hinge) and meshed as a solid of its own on the jaw
//             bone; closed the two meet flush and the seam is an inked line; open, the cut faces are a ridged palate
//             and a floor with a tongue, darkening to the throat, and the gap shows daylight through to the far side
//             (a wolf has no cheeks in front of the corners). Membranes close only the corners. Ivory teeth (canines
//             and incisors) are a mesh of their own seated inside the jaws, hidden by the lips when shut.
//   regions — a 3D grid of regions painted per part; ../paper/tileMaterial.ts lays paper tiles over it, one region per
//             tile. The nails are bare; the nose pad, nostrils, mouth and ear cups are ink.
//   skin    — 19 bones (root, neck, head, both ears, an upper and a lower bone per leg, the jaw, three tail bones, the
//             fore paws); softmax weights over part groups, the nearest leg only, the neck/head split along the neck.
//   flaps   — sparse tile-sized paper flaps at the silhouette only: the ruff, the cheeks, the tail and the backs of the
//             thighs.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** Paper tile size — the fox's paper (a bigger animal gets more tiles, never bigger ones). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size (the xolo's: thin legs and a long muzzle). */
const MESH_H = 0.01
/** The body's simplification: about half a mesher cell, the normals weighed 3; only the jaw's cut rim, the mouth's
 * line and the nostrils are pinned (see buildLobo). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.005, weights: { normal: 3, planeBias: 4, ink: 3, shade: 3 } }

/** the kept variants (?variant=): the timber wolf (shape C) in each of the colours */
export const VARIANTS = ['CA', 'CB', 'CC'] as const
export type LoboVariant = (typeof VARIANTS)[number]
/** the colours a variant wears */
type LoboColours = 'A' | 'B' | 'C'
const coloursOf = (v: LoboVariant) => v[1] as LoboColours

// ── vectors ─────────────────────────────────────────────────────────────────
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const len = (a: V3) => Math.hypot(a[0], a[1], a[2])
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
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k)
const lerpTable = (tab: [number, number][], t: number) => {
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
/** sRGB bytes → linear 0–1 (a vertex colour) */
const linear = (c: number) => {
  const v = c / 255
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}

// ── the shapes ──────────────────────────────────────────────────────────────
/** [x, y, radius] */
type N3 = [number, number, number]
interface Mass {
  c: V3
  r: V3
}
interface Shape {
  /** the loin: a tube along the spine [x, y, r] from the withers to the croup (a level back, narrow at the waist) */
  spine: N3[]
  /** body masses: the deep narrow chest (down to the elbow), the withers over it, the forechest, the croup */
  chest: Mass
  withers: Mass
  forechest: Mass
  croup: Mass
  /** the belly: a mass under the loin from behind the chest to the flank, tipped by BELLY_TILT (its front low, its back
   * up), so the underline rises from behind the elbow to a moderate tuck at the waist — fuller than pass 1's wasp waist,
   * clearly shallower than the chest (pass 3: pass 2's belly hung as deep as the chest, a tube) */
  belly: Mass
  /** the neck's spine [x, y, r] from the withers to the back of the head */
  neck: N3[]
  /** the ruff: a mass round the neck at `at` of its length (radii), and the cheek ruffs' size (× the head-local ones) */
  ruff: { at: number; r: V3 }
  cheek: number
  /** the head's centre (the cranium), its pitch (+ = muzzle up) and its size (× the head-local numbers) */
  head: V3
  pitch: number
  headK: number
  /** the muzzle's length past the stop (× head-local) */
  muzzle: number
  /** the ears: their length (world), their width (× the profile) and how far they lean out from vertical (rad) */
  earLen: number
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
  /** the hind thigh (offset from the hip, radii): its own round volume down to the stifle; the fore arm (offset from
   * the elbow, radii): the forearm's muscle over the elbow */
  thigh: Mass
  arm: Mass
  /** the tail's control points (root on the croup → the tip) and its radius at the root, at its fullest and the tip */
  tail: V3[]
  tailR: [number, number, number]
  /** the eye's size (× the head's) */
  eye: number
}

/**
 * BASE: the real Mexican gray wolf, from the photos (docs/reference/animals/lobo): withers ≈ 1.2 (a little over the fox's
 * head); body length (forechest to rump) ≈ 1.05 × the withers' height; the chest's floor at the elbow, ≈ half the
 * withers' height; a tuck-up to a narrow waist; the head ≈ 0.4 of the body's length, its muzzle ≈ half of it; the ears
 * ≈ 0.35 of the head's length; the tail hanging to the hock.
 */
const BASE: Shape = {
  spine: [
    [0.3, 1.04, 0.155],
    [-0.08, 1.02, 0.14],
    [-0.42, 1.03, 0.148],
  ],
  chest: { c: [0.3, 0.845, 0], r: [0.29, 0.275, 0.17] },
  withers: { c: [0.29, 1.05, 0], r: [0.2, 0.14, 0.15] },
  forechest: { c: [0.52, 0.9, 0], r: [0.11, 0.16, 0.12] },
  croup: { c: [-0.45, 1.01, 0], r: [0.21, 0.16, 0.155] },
  belly: { c: [-0.02, 0.88, 0], r: [0.34, 0.15, 0.15] },
  neck: [
    [0.38, 1.08, 0.16],
    [0.55, 1.21, 0.135],
    [0.66, 1.31, 0.118],
  ],
  ruff: { at: 0.48, r: [0.17, 0.21, 0.17] },
  cheek: 1,
  head: [0.8, 1.4, 0],
  pitch: -0.2,
  headK: 1.3,
  muzzle: 1.0,
  earLen: 0.13,
  earW: 1,
  earOut: 0.28,
  foreX: 0.31,
  hindX: -0.44,
  foreZ: 0.098,
  hindZ: 0.1,
  // (pass 2: every leg radius ≈ 1.35× pass 1's, the thigh and forearm masses fuller, the paws ≈ 1.12×)
  fore: [
    [0, 0.92, 0.115],
    [-0.04, 0.6, 0.086],
    [0, 0.17, 0.061],
    [0.012, 0.075, 0.058],
  ],
  hind: [
    [0, 0.95, 0.125],
    [0.13, 0.58, 0.092],
    [-0.1, 0.24, 0.06],
    [-0.08, 0.075, 0.056],
  ],
  foot: [0.079, 0.057, 0.054],
  thigh: { c: [-0.03, -0.13, 0.018], r: [0.17, 0.22, 0.104] },
  arm: { c: [0.006, 0.07, 0.006], r: [0.092, 0.16, 0.08] },
  tail: [
    [-0.6, 1.1, 0],
    [-0.72, 1.01, 0],
    [-0.82, 0.87, 0],
    [-0.88, 0.71, 0],
    [-0.9, 0.57, 0],
    [-0.9, 0.45, 0],
  ],
  tailR: [0.05, 0.09, 0.02],
  eye: 0.4,
}

/** scale a shape's layout about the ground (x and z by `xz`, y by `y`; radii by `r`), the head's size apart */
const stretch = (S: Shape, k: { x: number; y: number; z: number; r: number }): Shape => {
  const n3 = (v: N3): N3 => [v[0] * k.x, v[1] * k.y, v[2] * k.r]
  const v3 = (v: V3): V3 => [v[0] * k.x, v[1] * k.y, v[2] * k.z]
  const mass = (m: Mass): Mass => ({ c: v3(m.c), r: [m.r[0] * k.x, m.r[1] * k.y, m.r[2] * k.z] })
  return {
    ...S,
    spine: S.spine.map(n3),
    chest: mass(S.chest),
    withers: mass(S.withers),
    forechest: mass(S.forechest),
    croup: mass(S.croup),
    belly: mass(S.belly),
    neck: S.neck.map(n3),
    ruff: { ...S.ruff, r: [S.ruff.r[0] * k.x, S.ruff.r[1] * k.y, S.ruff.r[2] * k.z] },
    head: v3(S.head),
    foreX: S.foreX * k.x,
    hindX: S.hindX * k.x,
    foreZ: S.foreZ * k.z,
    hindZ: S.hindZ * k.z,
    fore: S.fore.map(([x, y, r]): N3 => [x * k.x, y * k.y, r * k.r]),
    hind: S.hind.map(([x, y, r]): N3 => [x * k.x, y * k.y, r * k.r]),
    thigh: mass(S.thigh),
    arm: mass(S.arm),
    tail: S.tail.map(v3),
    tailR: [S.tailR[0] * k.r, S.tailR[1] * k.r, S.tailR[2] * k.r],
  }
}

/** The timber wolf (shape C, the kept one) — BASE taller (y 1.08; pass 2: its girth and legs nearly BASE's, no longer
 * lean), a big ruff and cheeks, a longer bushy tail. */
const TIMBER: Shape = (() => {
  const S = stretch(BASE, { x: 1.04, y: 1.08, z: 0.97, r: 1 })
  return {
    ...S,
    ruff: { at: 0.4, r: [0.19, 0.23, 0.2] },
    cheek: 1.4,
    head: [0.82, 1.51, 0],
    neck: [
      [0.4, 1.16, 0.145],
      [0.56, 1.3, 0.118],
      [0.68, 1.41, 0.1],
    ],
    muzzle: 1.1,
    earLen: 0.14,
    tail: [
      [-0.63, 1.2, 0],
      [-0.75, 1.1, 0],
      [-0.84, 0.94, 0],
      [-0.89, 0.76, 0],
      [-0.91, 0.58, 0],
      [-0.9, 0.42, 0],
      [-0.87, 0.33, 0],
    ],
    tailR: [0.05, 0.1, 0.02],
  }
})()

/** The shape is built this much bigger than its numbers above (BASE's withers ≈ 1.44, its ear tips about the fox's): at
 * the photos' proportions with the withers just over the fox's head (1.2, and 1.34), the wolf still read smaller than
 * the fox (its huge ears and tail) in `withfox`.
 * Built at this size, not scaled after: the mesher's cells and the paper's tiles stay the fox's (more tiles, never
 * bigger ones). */
const GROW = 1.2
const grow = (S: Shape, k: number): Shape => ({
  ...stretch(S, { x: k, y: k, z: k, r: k }),
  headK: S.headK * k,
  earLen: S.earLen * k,
  foot: [S.foot[0] * k, S.foot[1] * k, S.foot[2] * k],
})
const SHAPE: Shape = grow(TIMBER, GROW)

// ── the head (head-local: x forward along the muzzle, y up off it, z left) ───────────────────────────────────────
/** the stop: head-local x past which the muzzle is stretched by the shape's `muzzle` */
const STOP_X = 0.08
/** the cranium: broad between the ears */
const CRANIUM = { c: [0, 0, 0] as V3, r: [0.135, 0.105, 0.12] as V3 }
/** the forehead over the stop, blended wide: a slight stop down onto the muzzle */
const FOREHEAD = { c: [0.065, 0.026, 0] as V3, r: [0.075, 0.06, 0.075] as V3, k: 0.06 }
/** the brow roll over each eye (a predator's: the eye sits flush under it) */
const BROW = { c: [0.07, 0.05, 0.056] as V3, r: [0.05, 0.026, 0.042] as V3, k: 0.035 }
/** the cheek ruffs: fur flaring behind and under the eyes (× the shape's `cheek`), so head-on the head is broad */
const CHEEK = { c: [-0.035, -0.05, 0.075] as V3, r: [0.1, 0.09, 0.074] as V3, k: 0.07 }
/** the muzzle: a long straight tapering tube from the stop to the nose */
const MUZZLE: N3[] = [
  [0.07, -0.012, 0.066],
  [0.3, -0.024, 0.045],
]
const MUZZLE_K = 0.06
/** the nose pad: a broad dark dome on the muzzle's end, a little past the lower jaw */
const PAD = { past: 0.016, y: -0.01, r: [0.032, 0.029, 0.037] as V3, k: 0.022 }
/** the lower jaw: a tube under the muzzle tapering to the chin a little behind the nose */
const JAW_T: N3[] = [
  [0.0, -0.078, 0.062],
  [0.27, -0.074, 0.037],
]
const JAW_FLAT = 0.84
const JAW_K = 0.05
const CHIN = { c: [0.255, -0.08, 0] as V3, r: [0.034, 0.024, 0.03] as V3, k: 0.03 }

/** the ears: rooted on the crown's upper sides, standing up and leaning out by the shape's `earOut` */
const EAR_BASE: V3 = [-0.05, 0.07, 0.07]
/** the ear's radius along its length (× its length and `earW`): a broad base, straight sides, a rounded tip (a
 * triangle, never a spike; never an oval: a rabbit's) */
const EAR_R: [number, number][] = [
  [0, 0.42],
  [0.12, 0.5],
  [0.35, 0.44],
  [0.6, 0.31],
  [0.82, 0.19],
  [0.95, 0.12],
  [1, 0.09],
]
/** front-to-back thickness as a fraction of the width (the cup makes the shell) */
const EAR_FLAT = 0.7
/** the cup: a tube a little narrower than the ear, in front of its face and sunk in (fractions of the ear's radius) */
const EAR_CUP = { r: 0.7, depth: 0.62 }
/** how far the cupped face turns outward from straight ahead (rad) */
const EAR_FACE = 0.3
/** the hollow's ink: inside the cup's rim (by the hollow's signed distance) the cup's band, which sits just over the
 * lips' (see loboInk), so its edge crosses no other band */
const EAR_INK = { value: 0.0035, margin: 0.002, near: 0.01 }

// ── the design: every number derived from the shape ───────────────────────────────────────────────────────────
/** the mouth (head-local, unstretched x): the lips' front, the low run along the muzzle at `low` back to `flat`, then
 * rising a little to the corner at (`corner`, `cornerY`) under the front of the eye */
const MOUTH = { front: 0.33, low: -0.05, flat: 0.17, corner: 0.075, cornerY: -0.04, curve: 1.6 }
/**
 * The lower jaw: everything of the head under the mouth's surface (behind each corner a straight run down and back to
 * the hinge) and in front of its back face, a plane through the hinge `back` rad down from straight ahead (sloping down
 * and forward, so the throat stays on the neck); the hinge `behind` and `below` the corners; `floor` the region's
 * bottom (head-local y). Cut off with a `fillet` (world) along the mouth, none behind the corners.
 */
const JAW = { behind: 0.06, below: 0.022, back: 1.2, floor: -0.24, bend: 0.03, fillet: 0.004 }
/** the throat stretches with the opening jaw: the jaw bone's share fades from all at the jaw's back face to none `len`
 * behind it, and from none at the mouth's surface to all `depth` under it (world) */
const THROAT = { len: 0.12, depth: 0.04 }

function design() {
  const S = SHAPE
  const HC = S.head
  const HK = S.headK
  const hc = Math.cos(S.pitch)
  const hs = Math.sin(S.pitch)
  const hdir = (l: V3): V3 => [l[0] * hc - l[1] * hs, l[0] * hs + l[1] * hc, l[2]]
  /** a head-local x stretched past the stop */
  const mx = (x: number) => (x > STOP_X ? STOP_X + (x - STOP_X) * S.muzzle : x)
  /** head-local → lobo space (the muzzle stretched past the stop) */
  const hat = (l: V3): V3 => add(HC, hdir([mx(l[0]), l[1], l[2]]), HK)
  const hr = (r: V3): V3 => mul(r, HK)
  /** lobo space → head-local */
  const hlocal = (p: V3): V3 => {
    const q = mul(sub(p, HC), 1 / HK)
    const x = q[0] * hc + q[1] * hs
    return [x > STOP_X ? STOP_X + (x - STOP_X) / S.muzzle : x, -q[0] * hs + q[1] * hc, q[2]]
  }
  const HEAD_AXES: [V3, V3, V3] = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]
  /** the muzzle's parts' (stretched) ellipsoid: x radii along the muzzle scale with it */
  const mr = (r: V3): V3 => hr([r[0] * S.muzzle, r[1], r[2]])
  /** the nose pad's centre: a fixed way past the muzzle tube's end whatever the stretch */
  const padC: V3 = [MUZZLE[1]![0] + PAD.past / S.muzzle, PAD.y, 0]
  const M = MOUTH
  const hinge: [number, number] = [M.corner - JAW.behind, M.cornerY - JAW.below]
  /** the mouth's surface: its head-local height at head-local x */
  const slitY = (x: number) => {
    if (x >= M.flat) return M.low
    if (x >= M.corner) {
      const t = (M.flat - x) / (M.flat - M.corner)
      return M.low + (M.cornerY - M.low) * t ** M.curve
    }
    const t = Math.min(1, (M.corner - x) / (M.corner - hinge[0]))
    return M.cornerY + (hinge[1] - M.cornerY) * t
  }
  return { S, HC, HK, hdir, mx, hat, hr, mr, hlocal, HEAD_AXES, padC, M, hinge, slitY }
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
const LEG_K = 0.06

/** The paw: a round flattened pad forward of the ankle, four toe lobes along its front with a nail each, the sole
 * cut flat on the ground. */
function footParts(D: Design, k: LegKey) {
  const pts = legPts(D, k)
  const [x, , z] = pts[pts.length - 1]!
  const [lng, wid, h] = D.S.foot
  const side = legSide(k)
  const yaw = -0.06 * side
  const fwd: V3 = [Math.cos(yaw), 0, -Math.sin(yaw)]
  const lat: V3 = [Math.sin(yaw), 0, Math.cos(yaw)]
  const c: V3 = [x + lng * 0.4, h * 0.6, z]
  const pad = ellipsoid('foot', c, [lng, h, wid], 0, [fwd, [0, 1, 0], lat])
  const toes: Part[] = []
  const nails: Part[] = []
  const tr = lng * 0.38
  for (let i = 0; i < 4; i++) {
    const a = (i - 1.5) * 0.52
    const reach = i === 1 || i === 2 ? 0.8 : 0.66
    const tp = add(add(c, fwd, lng * reach * Math.cos(a * 0.6)), lat, wid * 0.66 * Math.sin(a))
    toes.push(ellipsoid('foot', [tp[0], h * 0.44, tp[2]], [tr, tr * 0.9, tr * 0.8], 0, [fwd, [0, 1, 0], lat]))
    const np = add(tp, fwd, tr * 0.95)
    nails.push(ellipsoid('nail', [np[0], h * 0.3, np[2]], [tr * 0.42, tr * 0.32, tr * 0.28], 0, [fwd, [0, 1, 0], lat]))
  }
  return { pad, toes, nails }
}

/** A leg: the tapered 4-point tube (the hind thigh its own round volume, the fore arm a lean mass), the paw blended on,
 * the sole cut flat. */
function legPart(D: Design, k: LegKey): Part {
  const pts = legPts(D, k)
  const leg = tube(`leg${k}`, pts, legR(D, k), LEG_K)
  const side = legSide(k)
  const T = D.S.thigh
  const thigh = isFore(k) ? null : ellipsoid('thigh', add(pts[0]!, [T.c[0], T.c[1], T.c[2] * side]), T.r, 0)
  const A = D.S.arm
  const arm = isFore(k) ? ellipsoid('arm', add(pts[1]!, [A.c[0], A.c[1], A.c[2] * side]), A.r, 0) : null
  const foot = footParts(D, k)
  return {
    ...leg,
    br: leg.br + 0.22,
    dist: (px, py, pz) => {
      let d = leg.dist(px, py, pz)
      if (thigh) d = smin(d, thigh.dist(px, py, pz), 0.09)
      if (arm) d = smin(d, arm.dist(px, py, pz), 0.05)
      let fd = foot.pad.dist(px, py, pz)
      for (const t of foot.toes) fd = smin(fd, t.dist(px, py, pz), 0.016)
      d = smin(d, fd, 0.04)
      for (const n of foot.nails) d = smin(d, n.dist(px, py, pz), 0.006)
      return -smin(-d, py, 0.006)
    },
  }
}
/** the nails (for painting: bare) */
const nailsOf = (D: Design) => LEGS.flatMap((k) => footParts(D, k).nails)

interface Ear {
  part: Part
  /** the ear before its cup is carved, and the cup itself */
  solid: Part
  cup: Part
  base: V3
  dir: V3
}

/** One ear: a tube with a triangular radius profile up and a little out off the crown, flattened front to back, its
 * front face cupped by a narrower sunk tube (a real hollow with a raised rim), facing forward and a little out. */
function earPart(D: Design, side: 1 | -1): Ear {
  const L = D.S.earLen
  const base = D.hat([EAR_BASE[0], EAR_BASE[1], EAR_BASE[2] * side])
  const a = D.S.earOut
  const d = norm(add(D.hdir([-0.12, Math.cos(a), 0]), [0, 0, Math.sin(a) * side]))
  const fv = norm(tangent(norm([Math.cos(EAR_FACE), 0, Math.sin(EAR_FACE) * side]), d))
  const n = 12
  const pts: V3[] = []
  const radii: number[] = []
  for (let s = 0; s <= n; s++) {
    const u = s / n
    pts.push(add(add(base, d, L * u), fv, 0.02 * L * u * u))
    radii.push(lerpTable(EAR_R, u) * L * 0.62 * D.S.earW)
  }
  const solid = squashed(tube(side === 1 ? 'earL' : 'earR', pts, radii, 0.045, fv), base, fv, EAR_FLAT)
  const env = (u: number) => smooth(0.05, 0.25, u) * (1 - smooth(0.8, 0.97, u))
  const cupR = radii.map((R) => R * EAR_CUP.r)
  const cupPts = pts.map((p, s): V3 => add(p, fv, radii[s]! * EAR_FLAT + cupR[s]! - radii[s]! * EAR_CUP.depth * env(s / n)))
  const cup = tube('cup', cupPts, cupR, 0)
  return { part: { ...solid, dist: (x, y, z) => -smin(-solid.dist(x, y, z), cup.dist(x, y, z), 0.01) }, solid, cup, base, dir: d }
}
/** the hollow's signed distance (< 0 inside the cup's rim) */
const hollowDist = (e: Ear, p: V3) => {
  const c = e.cup.dist(...p)
  return Math.max(c + e.solid.dist(...p) + EAR_INK.margin, c - EAR_INK.near)
}

/** The bushy tail: through the shape's points (a Catmull-Rom curve), full in the middle, tapering to a soft point. */
function tailPart(D: Design) {
  const curve = new THREE.CatmullRomCurve3(D.S.tail.map((p) => new THREE.Vector3(...p)))
  const N = 28
  const pts = curve.getSpacedPoints(N).map((v) => v.toArray() as V3)
  const [r0, r1, r2] = D.S.tailR
  const radii = pts.map((_, i) => lerpTable([[0, r0], [0.12, r0 * 0.95], [0.5, r1], [0.78, r1 * 0.88], [0.95, r2 * 1.6], [1, r2]], i / N))
  return { part: tube('tail', pts, radii, 0.05), pts }
}
/** the tail's bones sit at these fractions of its length */
const TAIL_JOINTS = [0, 0.3, 0.62]

/** The head's parts (the ears apart). */
function headParts(D: Design): Part[] {
  const { hat, hr, mr, HEAD_AXES, S } = D
  const parts: Part[] = []
  parts.push(ellipsoid('cranium', hat(CRANIUM.c), hr(CRANIUM.r), 0.1, HEAD_AXES))
  parts.push(ellipsoid('cranium', hat(FOREHEAD.c), hr(FOREHEAD.r), FOREHEAD.k, HEAD_AXES))
  for (const side of [1, -1]) parts.push(ellipsoid('brow', hat([BROW.c[0], BROW.c[1], BROW.c[2] * side]), hr(BROW.r), BROW.k, HEAD_AXES))
  for (const side of [1, -1])
    parts.push(ellipsoid('cheek', hat([CHEEK.c[0] - 0.01 * (S.cheek - 1), CHEEK.c[1], CHEEK.c[2] * side * (0.9 + 0.1 * S.cheek)]), hr(mul(CHEEK.r, S.cheek)), CHEEK.k, HEAD_AXES))
  const up = D.hdir([0, 1, 0])
  parts.push(squashed(tube('muzzle', MUZZLE.map(([x, y]) => hat([x, y, 0])), MUZZLE.map(([, , r]) => r * D.HK), MUZZLE_K, up), D.HC, [0, 0, 1], 0.9))
  parts.push(ellipsoid('pad', hat(D.padC), hr(PAD.r), PAD.k, HEAD_AXES))
  parts.push(squashed(tube('jaw', JAW_T.map(([x, y]) => hat([x, y, 0])), JAW_T.map(([, , r]) => r * D.HK), JAW_K, up), hat([0.15, -0.07, 0]), up, JAW_FLAT))
  parts.push(ellipsoid('chin', hat(CHIN.c), mr(CHIN.r), CHIN.k, HEAD_AXES))
  return parts
}

/** the belly's tip (rad): its front end lower than its back, so the underline climbs into the tuck */
const BELLY_TILT = 0.2

/** Everything but the legs (blended on after, see loboField). */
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
  parts.push(ellipsoid('chest', S.forechest.c, S.forechest.r, 0.08))
  parts.push(ellipsoid('croup', S.croup.c, S.croup.r, 0.1))
  const bt = BELLY_TILT
  parts.push(ellipsoid('loin', S.belly.c, S.belly.r, 0.12, [[Math.cos(bt), -Math.sin(bt), 0], [Math.sin(bt), Math.cos(bt), 0], [0, 0, 1]]))
  parts.push(tail)
  const neck = tube(
    'neck',
    S.neck.map(([x, y]): V3 => [x, y, 0]),
    S.neck.map(([, , r]) => r),
    0.1,
  )
  parts.push(neck)
  // the ruff round the neck, tipped along it
  const a = S.neck[0]!
  const b = S.neck[S.neck.length - 1]!
  const at: V3 = [a[0] + (b[0] - a[0]) * S.ruff.at, a[1] + (b[1] - a[1]) * S.ruff.at - 0.01, 0]
  const nd = norm([b[0] - a[0], b[1] - a[1], 0])
  parts.push(ellipsoid('ruff', at, S.ruff.r, 0.09, [nd, [-nd[1], nd[0], 0], [0, 0, 1]]))
  parts.push(...headParts(D))
  for (const e of ears) parts.push(e.part)
  return parts
}

/** The body's field: the body parts in order, the legs unioned with each other (LEG_UNION_K), then that union blended
 * onto the body (LEG_K). */
function loboField(body: Part[], legs: Part[]): Field {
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
export const REGIONS = ['body', 'saddle', 'tawny', 'cream', 'grizzle', 'tip', 'f1', 'f2', 'f3', 'nail'] as const
export type Region = (typeof REGIONS)[number]
interface Palette {
  colors: Record<Region, Rgb>
  /** the ear cups' ink colour */
  cup: Rgb
  /** the eyes' iris */
  iris: string
  /** 'real': grizzled tiles, a saddle, tawny legs and muzzle sides, a cream underside; 'fiesta': flames up the flanks
   * and legs, dots down the back, tail rings */
  style: 'real' | 'fiesta'
  /** the share of body and saddle tiles turned to the grizzle colour */
  grizzle: number
}
const PALETTES: Record<LoboColours, Palette> = {
  A: {
    colors: {
      body: [0x9a, 0x90, 0x82],
      saddle: [0x4c, 0x46, 0x44],
      tawny: [0xb6, 0x74, 0x40],
      cream: [0xee, 0xe4, 0xce],
      grizzle: [0xc6, 0xbe, 0xae],
      tip: [0x22, 0x1e, 0x20],
      f1: [0xb6, 0x74, 0x40],
      f2: [0xb6, 0x74, 0x40],
      f3: [0xb6, 0x74, 0x40],
      nail: [0x2a, 0x26, 0x24],
    },
    cup: [0xf0, 0xe6, 0xd4],
    iris: '#c98a1c',
    style: 'real',
    grizzle: 0.1,
  },
  B: {
    colors: {
      body: [0x86, 0x98, 0xb6],
      saddle: [0x9a, 0x84, 0xc4],
      tawny: [0xd8, 0x96, 0x9c],
      cream: [0xf8, 0xd4, 0xb8],
      grizzle: [0xa8, 0xb6, 0xd0],
      tip: [0x4a, 0x40, 0x72],
      f1: [0xd8, 0x96, 0x9c],
      f2: [0xd8, 0x96, 0x9c],
      f3: [0xd8, 0x96, 0x9c],
      nail: [0x3a, 0x34, 0x4c],
    },
    cup: [0xf2, 0xae, 0xb8],
    iris: '#c98a1c',
    style: 'real',
    grizzle: 0.1,
  },
  C: {
    colors: {
      body: [0x30, 0x32, 0x52],
      saddle: [0x24, 0x22, 0x3e],
      tawny: [0x3e, 0x40, 0x6c],
      cream: [0x86, 0x7a, 0xb8],
      grizzle: [0x30, 0x32, 0x52],
      tip: [0xfd, 0xb4, 0x1c],
      f1: [0x22, 0xc6, 0xc2],
      f2: [0xf0, 0x2e, 0x92],
      f3: [0xfd, 0xb4, 0x1c],
      nail: [0x16, 0x14, 0x22],
    },
    cup: [0xf0, 0x2e, 0x92],
    iris: '#f2b01e',
    style: 'fiesta',
    grizzle: 0,
  },
}
export const loboPalette = (v: LoboVariant) => PALETTES[coloursOf(v)]
/** regions without paper (plain colour): the nails */
export const BARE_REGIONS: Region[] = ['nail']
export const loboPaper = (v: LoboVariant, tileScale = 1): Paper => ({
  colors: REGIONS.map((r) => PALETTES[coloursOf(v)].colors[r]),
  tileW: TILE_W * tileScale,
  tileH: TILE_H * tileScale,
  vox: VOX,
})
/** the tail's black tip: this share of its length (real palettes) */
const TAIL_TIP = 0.17
/** the fiesta tail: a marigold tip `tip` long, then rings `ring` long with `gap` between, laid back from the tip in
 * whole tile rows (so a longer tail gets more rings, never bigger ones) */
const TAIL_RINGS = { tip: 4 * TILE_H, ring: 2 * TILE_H, gap: 2 * TILE_H, order: ['f2', 'f1', 'f2', 'f1', 'f2'] as Region[] }
const tailRing = (fromTip: number): Region | null => {
  if (fromTip < TAIL_RINGS.tip) return 'tip'
  const u = fromTip - TAIL_RINGS.tip
  const i = Math.floor(u / (TAIL_RINGS.ring + TAIL_RINGS.gap))
  if (i >= TAIL_RINGS.order.length) return null
  return u - i * (TAIL_RINGS.ring + TAIL_RINGS.gap) >= TAIL_RINGS.gap ? TAIL_RINGS.order[i]! : null
}
/** the fiesta flank flames: `n` tongues from the thigh's front to the shoulder, rising from `base` of the trunk's own height
 * at that point (0 its underside, 1 its top line) in three bands `step` tall each (≈ two tile rows on the flank), the
 * tongues reaching `height` higher at their tips */
const FLAMES = { n: 3, base: 0.16, step: 0.085, height: 0.32 }
/** the fiesta dots down the back: every `step` (world) from the croup to the withers, `r` round (≥ 2×2 tiles) */
const DOTS = { step: 0.13, r: 0.06, colors: ['f3', 'f1', 'f2'] as Region[] }
/** the fiesta leg flames: bands rising from `from` over the ankle by `step` each, `n` tongues round the leg */
const LEG_FLAMES = { from: 0.04, step: 2 * TILE_H, n: 3, height: 0.06 }

const HEAD_NAMES = new Set(['cranium', 'brow', 'cheek', 'muzzle', 'pad', 'jaw', 'chin'])
const MUZZLE_NAMES = new Set(['muzzle', 'pad', 'jaw', 'chin'])
const BODY_NAMES = new Set(['loin', 'chest', 'withers', 'croup'])

/** a part's own outward direction at p (its gradient; cheap) */
const partNormal = (q: Part, p: V3): V3 => {
  const e = 0.004
  return norm([
    q.dist(p[0] + e, p[1], p[2]) - q.dist(p[0] - e, p[1], p[2]),
    q.dist(p[0], p[1] + e, p[2]) - q.dist(p[0], p[1] - e, p[2]),
    q.dist(p[0], p[1], p[2] + e) - q.dist(p[0], p[1], p[2] - e),
  ])
}

interface PaintCtx {
  P: Palette
  tailLen: number
  info: PartInfo
  /** the trunk's own field (body masses, neck and ruff blended): its gradient is the skin's facing on the blended
   * waist and shoulders, where a part's own normal is wrong */
  trunk: Field
  /** the barrel's underside and top line (y) down its middle at x (the neck apart) */
  span: (x: number) => [number, number]
}

/** the flank flame's band at a body point: its along (0 at the haunch, 1 at the shoulder) and its height in the
 * trunk (0 its underside, 1 its top line) */
const flameBand = (u: number, v: number): Region | null => {
  if (u < -0.05 || u > 1.08) return null
  const tongue = (0.5 + 0.5 * Math.cos(2 * Math.PI * (u * FLAMES.n + 0.5))) ** 3
  const lift = FLAMES.height * tongue * smooth(-0.05, 0.1, u) * (1 - smooth(0.95, 1.08, u))
  const k = (v - FLAMES.base) / FLAMES.step
  if (k < 0) return 'cream'
  if (k < 1 + (lift / FLAMES.step) * 0.34) return 'f1'
  if (k < 2 + (lift / FLAMES.step) * 0.67) return 'f2'
  if (k < 3 + lift / FLAMES.step) return 'f3'
  return null
}

/** a leg's skin within this of the trunk's own surface is painted as the barrel */
const TRUNK_SKIN = 0.03

/** Region layout. `jit` is ±half a tile per region cell, for the edges that step; `g` a per-cell hash for grizzle. */
function regionOf(D: Design, q: Part, p: V3, jit: number, g: number, ctx: PaintCtx): Region {
  const [x, y, z] = p
  let name = q.name
  const P = ctx.P
  const fiesta = P.style === 'fiesta'
  const griz = (r: Region): Region => (g < P.grizzle ? 'grizzle' : r)
  if (name === 'nail') return 'nail'
  // the fuller thigh and forearm lie on the flank: where their skin is the barrel's, it takes the barrel's paint
  if (name.startsWith('leg') && y > legPts(D, name.slice(3) as LegKey)[1]![1] + 0.04 && ctx.trunk(...p) < TRUNK_SKIN) name = 'loin'
  if (name.startsWith('leg')) {
    const k = name.slice(3) as LegKey
    const pts = legPts(D, k)
    const side = legSide(k)
    const ankle = pts[3]!
    const knee = pts[1]!
    const zc = pts[2]![2]
    // the paws: cream socks up to just over the ankle (fiesta: then the flame bands rising round the leg)
    const pawTop = ankle[1] + D.S.foot[2] * 0.9
    if (fiesta) {
      if (y < pawTop) return 'cream'
      const th = Math.atan2((z - zc) * side, x - pts[2]![0])
      const lift = LEG_FLAMES.height * (0.5 + 0.5 * Math.cos(th * LEG_FLAMES.n)) ** 2
      const h = (y - pawTop - LEG_FLAMES.from) / LEG_FLAMES.step
      if (h < 0) return 'f3'
      if (h < 1 + (lift / LEG_FLAMES.step) * 0.34) return 'f2'
      if (h < 2 + (lift / LEG_FLAMES.step) * 0.67) return 'f1'
      if (y > knee[1] - 0.02) return 'body'
      return 'tawny'
    }
    if (y < pawTop + jit * 0.3) return 'cream'
    // the inner side: cream (a share of the leg's own radius there, so the thicker legs keep the same cream stripe)
    if ((z - zc) * side < -0.34 * legR(D, k)[1]! + jit * 0.3 && y < knee[1] + 0.08) return 'cream'
    // the upper leg (shoulder, thigh): the body's colour; below the elbow / stifle tawny
    if (y > knee[1] + 0.02 + jit) return griz('body')
    return 'tawny'
  }
  if (name === 'earL' || name === 'earR') return fiesta ? 'f1' : 'tawny'
  if (name === 'tail') {
    q.info(x, y, z, ctx.info)
    const fromTip = (1 - ctx.info.t) * ctx.tailLen
    if (fiesta) return tailRing(fromTip) ?? (partNormal(q, p)[1] > 0.3 ? 'saddle' : 'body')
    if (ctx.info.t > 1 - TAIL_TIP + jit * 0.6) return 'tip'
    return partNormal(q, p)[1] + jit * 4 > 0.25 ? griz('saddle') : griz('body')
  }
  if (HEAD_NAMES.has(name)) {
    const l = D.hlocal(p)
    const n = partNormal(q, p)
    const ny = dot(n, D.hdir([0, 1, 0]))
    if (MUZZLE_NAMES.has(name)) {
      // the lower jaw, the lips and the chin: cream; the muzzle's sides tawny (fiesta: fuchsia), its top the body's
      if (l[1] < D.slitY(l[0]) + 0.006) return 'cream'
      if (name === 'pad') return 'body'
      if (ny < 0.55 + jit * 3) return fiesta ? 'f2' : 'tawny'
      return fiesta ? 'body' : griz('body')
    }
    if (name === 'cheek') return l[1] < -0.035 + jit * 0.4 ? 'cream' : griz('body')
    if (name === 'brow') return fiesta ? 'f1' : 'tawny'
    // the cranium: fiesta, a marigold blaze between the eyes; real, a little tawny over the stop between the brows
    if (fiesta) return l[0] > 0.02 && Math.abs(l[2]) < 0.03 + 0.4 * (l[0] - 0.02) && ny > 0.4 ? 'f3' : 'body'
    if (l[0] > 0.06 && ny > 0.35 && Math.abs(l[2]) < 0.05) return 'tawny'
    return griz('body')
  }
  const n = norm(gradient(ctx.trunk, ...p, 0.01))
  if (name === 'neck' || name === 'ruff') {
    // the throat cream, the top of the neck the saddle's
    if (n[1] < -0.25 + jit * 4 || (n[0] > 0.6 && n[1] < 0.2)) return 'cream'
    if (n[1] > 0.62 + jit * 4) return griz('saddle')
    return griz('body')
  }
  if (BODY_NAMES.has(name)) {
    const S = D.S
    if (fiesta) return fiestaBarrel(S, p, n, name, ctx)
    // the underside cream: the belly and the chest's floor; the bib down the forechest
    if (n[1] < -0.62 + jit * 4) return 'cream'
    if (name === 'chest' && x > S.chest.c[0] + 0.05 && n[0] > 0.45 && n[1] < 0.25) return 'cream'
    // a rusty band along the lower flank, between the cream and the grey
    if (n[1] < -0.36 + jit * 2) return 'tawny'
    // the saddle over the back and the shoulders
    if (n[1] > 0.4 + jit * 5 && x > S.hindX - 0.12 && x < S.foreX + 0.14) return griz('saddle')
    return griz('body')
  }
  return 'body'
}

/** the alebrije's barrel: dots down the back, flames up the flanks from the cream underside */
function fiestaBarrel(S: Shape, p: V3, n: V3, name: string, ctx: PaintCtx): Region {
  const [x, y, z] = p
  {
    // the dots down the back
    if (n[1] > 0.6) {
      const span = S.foreX + 0.05 - (S.hindX - 0.05)
      const count = Math.round(span / DOTS.step)
      const step = span / count
      const i = Math.round((x - (S.hindX - 0.05)) / step)
      const cx = S.hindX - 0.05 + i * step
      if (i >= 0 && i <= count && Math.hypot(x - cx, z) < DOTS.r) return DOTS.colors[((i % 3) + 3) % 3]!
    }
    // the flames rise from the belly (the underside lavender, then turquoise, fuchsia, marigold tongues)
    const [lo, hi] = ctx.span(x)
    // (from the thigh's front: the thigh's own skin is a leg's, a tongue there would break up)
    const back = S.hindX + S.thigh.c[0] + S.thigh.r[0] * 0.5
    const f = n[1] < 0.75 ? flameBand((x - back) / (S.forechest.c[0] + S.forechest.r[0] - back), (y - lo) / Math.max(0.05, hi - lo)) : null
    if (f) return f
    if (name === 'chest' && x > S.chest.c[0] + 0.05 && n[0] > 0.45 && n[1] < 0.25) return 'cream'
    if (n[1] < -0.62) return 'cream'
    if (n[1] > 0.5) return 'saddle'
    return 'body'
  }
}

function paint(D: Design, parts: Part[], min: V3, dims: V3, ctx: PaintCtx): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        // (cells a little way off the surface are painted too: a tile's centre laid back on its plane can land there)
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
        // the grizzle: one hash per tile-sized block, so a whole tile turns
        const g = hash(Math.floor(p[0] / TILE_W), Math.floor(p[1] / TILE_H), Math.floor(p[2] / TILE_W), 5)
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(D, part, p, jit, g, ctx))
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
export const UP_BONE = 5
export const LOW_BONE = 9
export const JAW_BONE = 13
export const TAIL_BONE = 14
export const PAW_BONE = 17
/** the neck's pivot: in the withers, at the neck's root */
const NECK_PIVOT = (D: Design): V3 => {
  const n = D.S.neck[0]!
  return [n[0] - 0.03, n[1] - 0.02, 0]
}
/** the head's pivot: the atlas, behind the skull at about the ears' height */
const POLL = (D: Design): V3 => D.hat([-0.1, -0.01, 0])

/** skinning groups: parts that move together (body, neck, head, each ear, each leg, the tail) */
const GROUP_OF: Record<string, number> = {
  loin: 0,
  chest: 0,
  withers: 0,
  croup: 0,
  neck: 1,
  ruff: 1,
  cranium: 2,
  brow: 2,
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
/** how far up its own axis an ear's skin starts (below, the head's) */
const EAR_ROOT = 0.03
/** along the neck (0 at its pivot, 1 at the head's): all body before `body[0]`, all neck from `body[1]`; all head
 * from `head[1]` */
const NECK_RAMP = { body: [-0.1, 0.3] as [number, number], head: [0.9, 1.08] as [number, number] }

/** The neck's frame: along its axis from the neck's pivot toward the head's. */
function neckFrame(D: Design) {
  const a = NECK_PIVOT(D)
  const b = POLL(D)
  const dir = norm(sub(b, a))
  const l = len(sub(b, a))
  const s = (p: V3) => dot(sub(p, a), dir) / l
  return { a, dir, len: l, s }
}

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
    // an ear owns only what stands above its root (the crown's skin stays the head's)
    ears.forEach((ear, i) => {
      const along = dot(sub(p, ear.base), ear.dir)
      if (along < EAR_ROOT) d[3 + i] = d[3 + i]! + (EAR_ROOT - along) * 1.5
    })
    // only the nearest leg counts (no webs between legs)
    let leg = 5
    for (let g = 6; g < 9; g++) if (d[g]! < d[leg]!) leg = g
    for (let g = 5; g < 9; g++) if (g !== leg) d[g] = Infinity
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    // the body's, the neck's and the head's shares by how far along the neck the point is
    const bnh = e[0]! + e[1]! + e[2]!
    const s = N.s(p)
    const toNeck = smooth(NECK_RAMP.body[0], NECK_RAMP.body[1], s)
    const toHead = smooth(NECK_RAMP.head[0], NECK_RAMP.head[1], s)
    const headOwn = e[2]! / (bnh || 1)
    const head = Math.max(toHead, headOwn * smooth(0.85, 1.0, s))
    e[0] = bnh * (1 - toNeck) * (1 - head)
    e[1] = bnh * toNeck * (1 - head)
    e[2] = bnh * head
    w.fill(0)
    for (let g = 0; g < 5; g++) w[g] = e[g]! / sum
    // each leg splits between its upper and lower bone at the elbow / stifle
    for (let i = 0; i < 4; i++) {
      const lw = e[5 + i]! / sum
      const ky = knees[i]!
      const low = smooth(ky + 0.05, ky - 0.05, p[1])
      w[UP_BONE + i] = lw * (1 - low)
      w[LOW_BONE + i] = lw * low
      if (i < 2) {
        const paw = smooth(wrists[i]! + 0.03, wrists[i]! - 0.02, p[1])
        w[PAW_BONE + i] = w[LOW_BONE + i]! * paw
        w[LOW_BONE + i] = w[LOW_BONE + i]! * (1 - paw)
      }
    }
    // the tail: along its length between its three bones
    const tw = e[9]! / sum
    if (tw > 1e-5) {
      tail.info(...p, info)
      const s1 = smooth(TAIL_JOINTS[1]! - 0.08, TAIL_JOINTS[1]! + 0.08, info.t)
      const s2 = smooth(TAIL_JOINTS[2]! - 0.08, TAIL_JOINTS[2]! + 0.08, info.t)
      w[TAIL_BONE] = tw * (1 - s1)
      w[TAIL_BONE + 1] = tw * (s1 - s2)
      w[TAIL_BONE + 2] = tw * s2
    }
    // the jaw: its share of the head's weight (the lower jaw's solid, and the throat stretching with it)
    if (w[HEAD_BONE]! > 1e-4) {
      const j = jawShare(p)
      w[JAW_BONE] = w[HEAD_BONE]! * j
      w[HEAD_BONE] = w[HEAD_BONE]! * (1 - j)
    }
    return w
  }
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

// ── face ────────────────────────────────────────────────────────────────────
/** how deep the eye sits in its socket and the socket's crater (× eye scale; the xolo's seating) */
const EYE_SINK = 0.034
const SOCKET = { out: -0.0045, r: 0.0588, k: 0.01 }
/** where the eyes sit: rays from inside the head out under the brow roll, turned forward (almond eyes set a little
 * oblique, both showing head-on) */
const EYE_FROM: V3 = [0.03, 0.02, 0]
const EYE_DIR: V3 = [0.78, 0.2, 0.6]
/** the nose pad's ink: by its distance, steep, so its edge is a clean curve with a hairline rim */
const PAD_INK = { at: 0.003, slope: 4, floor: -0.012 }
/** the nostrils: commas on the pad's front, splayed out (head-local sizes) */
const NOSTRIL_AT: V3 = [0.8, 0.1, 0.55]
const NOSTRIL_HEAD: V3 = [0.009, 0.0068, 0.009]
const NOSTRIL_TAIL: V3 = [0.012, 0.0045, 0.0068]
/** The ink values: the mouth's inside from the lips back to the throat, the palate's ridges' step, the tongue. */
const INK = { front: -0.33, back: -1.12, ridge: 0.16, tongue: -3, lip: -0.012 }
/** how far in from the skin the cut faces stay the lips' black (world) */
const LIP_RIM = 0.007
/** the palate's ridges: crosswise every `step` (head-local) over its front `reach` */
const RIDGES = { step: 0.03, reach: 0.17, w: 0.05 }
/** the tongue: a soft lump on the floor behind the lips (head-local, from the mouth's front and its low run) */
const TONGUE = { back: 0.13, down: 0.02, r: [0.12, 0.014, 0.024] as V3 }
/** the corners' membranes: inset (world) from the lips' outer skin, and how far forward of the corner they reach (a
 * share of the way to the end of the curve) */
const MEMBRANE = { inset: 0.012, reach: 0.6, steps: 8, runSteps: 4 }
/** sRGB: the membranes' rose just behind the lips, darkening back to the corners and down to the hinge */
const MEMBRANE_SHADE: { front: Rgb; corner: Rgb; hinge: Rgb; top: number } = { front: [0xb4, 0x5c, 0x70], corner: [0x7a, 0x30, 0x46], hinge: [0x3a, 0x14, 0x20], top: 0.35 }
/** the mouth's line: the amount added to the distance from it (see tileMaterial's `line`) */
const MOUTH_LINE = -0.0045
const MOUTH_STEPS = 96
const MOUTH_SMOOTH = 10
/** The ink bands: the ear cups (first, just over the lips' band: a cup's edge then crosses no other band, and the
 * mouth's line and the nose pad cross it in a hair), the mouth's line (plum, a near-black core that is also the nose's
 * leather), the nostrils, the mouth's inside from a pale pink at the lips through rose to a dark plum throat, the
 * tongue. */
export function loboInk(v: LoboVariant): Ink {
  return [
    { below: 0.0042, color: PALETTES[coloursOf(v)].cup },
    { below: 0.0028, color: [0x3c, 0x24, 0x2a] },
    { below: -0.0045, color: [0x1c, 0x16, 0x1a] },
    { below: -0.03, color: [0x0a, 0x07, 0x09] },
    { below: -0.3, color: [0xe6, 0x9e, 0xac] },
    { below: -0.45, color: [0xd8, 0x86, 0x98] },
    { below: -0.6, color: [0xc4, 0x6a, 0x80] },
    { below: -0.75, color: [0xa4, 0x4e, 0x66] },
    { below: -0.9, color: [0x76, 0x30, 0x46] },
    { below: -1.05, color: [0x3e, 0x16, 0x24] },
    { below: -2.5, color: [0xe8, 0x74, 0x8c] },
  ]
}

/** Eyes, nostrils and mouth, placed on the plain body field `f`: `whole` carves the sockets and nostrils, `head` cuts
 * the lower jaw off that, `jaw` is the lower jaw alone with the tongue; `inkAt`, `lineAt`, `shadeAt` colour them;
 * `cheek` the corners' membranes. */
function face(D: Design, f: Field, eyeScale: number) {
  const { hat, hdir, hlocal, HK, HC, M, hinge, slitY } = D
  const Sc = eyeScale
  const R = HK * 0.5 + 0.05
  const nearHead = (x: number, y: number, z: number) => dist3(x, y, z, hat([0.12, -0.02, 0])) < R
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const { p, n } = hitSurface(f, hat(EYE_FROM), hdir([EYE_DIR[0], EYE_DIR[1], EYE_DIR[2] * side]))
    return { p: add(p, n, -EYE_SINK * Sc), n, up: [0, 1, 0], fwd: norm(hdir([1, 0.05, 0])) }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET.out) * Sc), r: SOCKET.r * Sc }))

  // the nose pad (its ink) and the nostrils: commas on its front, the tails slanting out and down
  const pad = ellipsoid('pad', hat(D.padC), D.hr(PAD.r), 0, D.HEAD_AXES)
  const up = hdir([0, 1, 0])
  const nostrils: Part[] = []
  for (const side of [1, -1]) {
    const { p, n } = hitSurface(f, hat(D.padC), hdir(norm([NOSTRIL_AT[0], NOSTRIL_AT[1], NOSTRIL_AT[2] * side])))
    const along = norm(tangent(add(mul(up, -0.6), [0, 0, side], 1), n))
    const across = cross(n, along)
    nostrils.push(ellipsoid('nostril', add(p, n, 0.002), mul(NOSTRIL_HEAD, HK), 0, [along, across, n]))
    nostrils.push(ellipsoid('nostril', add(add(p, along, 0.012 * HK), n, 0.002), mul(NOSTRIL_TAIL, HK), 0, [along, across, n]))
  }

  /** the face carved into a field, the jaw still on: the sockets and the nostrils */
  const whole =
    (base: Field): Field =>
    (x, y, z) => {
      let d = base(x, y, z)
      if (!nearHead(x, y, z)) return d
      for (const s of sockets) if (dist3(x, y, z, s.c) < s.r + 0.05) d = smax(d, -(dist3(x, y, z, s.c) - s.r), SOCKET.k)
      for (const o of nostrils) if (dist3(x, y, z, o.bc) < o.br + 0.03) d = smax(d, -o.dist(x, y, z), 0.005)
      return d
    }
  const wholeF = whole(f)

  // the back face's normal (pointing forward, out of the jaw's back)
  const backN: [number, number] = [Math.sin(JAW.back), Math.cos(JAW.back)]
  /** how far (head-local) under the mouth's surface, and in front of the back face */
  const jawDepths = (p: V3): [number, number] => {
    const l = hlocal(p)
    return [slitY(l[0]) - l[1], (l[0] - hinge[0]) * backN[0] + (l[1] - hinge[1]) * backN[1]]
  }
  /** the lower jaw's region (signed world distance, < 0 inside) */
  const jawRegion = (p: V3) => {
    const [under, front] = jawDepths(p)
    const l = hlocal(p)
    return Math.max(-under, -front, JAW.floor - l[1]) * HK
  }
  /** the cut's fillet: along the mouth in front of the corners, none behind them */
  const filletAt = (p: V3) => JAW.fillet * smooth(M.corner - 0.012, M.corner + 0.01, hlocal(p)[0])
  const tongue = ellipsoid('tongue', hat([M.front - TONGUE.back, M.low - TONGUE.down, 0]), D.hr([TONGUE.r[0] * D.S.muzzle, TONGUE.r[1], TONGUE.r[2]]), 0, D.HEAD_AXES)
  /** the head and body: the carved field with the lower jaw cut away (its cut face is the palate) */
  const head = (base: Field): Field => {
    const w = whole(base)
    return (x, y, z) => {
      const d = w(x, y, z)
      if (!nearHead(x, y, z)) return d
      const p: V3 = [x, y, z]
      return -smin(-d, jawRegion(p), filletAt(p))
    }
  }
  /** the lower jaw alone: the carved field inside the jaw's region, with the tongue on its floor (inside the lips) */
  const jaw = (base: Field): Field => {
    const w = whole(base)
    return (x, y, z) => {
      const d = w(x, y, z)
      const p: V3 = [x, y, z]
      const j = -smin(-d, -jawRegion(p), filletAt(p))
      return Math.min(j, Math.max(tongue.dist(x, y, z), d + 0.012))
    }
  }

  // the mouth's line: along the left side from the corner to the end of the low run, round the muzzle's front, back
  // along the right side; each point where the mouth's surface meets the skin
  const rough: V3[] = []
  const SIDE_STEPS = 16
  const sideLine = (side: number) => {
    const out: V3[] = []
    for (let i = 0; i <= SIDE_STEPS; i++) {
      const x = M.corner + ((M.flat + 0.1 - M.corner) * i) / SIDE_STEPS
      out.push(hitSurface(f, hat([x, slitY(x), 0]), [0, 0, side], 0.6).p)
    }
    return out
  }
  rough.push(...sideLine(1))
  const FRONT_STEPS = 16
  for (let j = 1; j < FRONT_STEPS; j++) {
    const th = (Math.PI / 2) * (1 - (2 * j) / FRONT_STEPS)
    rough.push(hitSurface(f, hat([M.flat + 0.1, M.low, 0]), hdir([Math.cos(th), 0, Math.sin(th)]), 0.6).p)
  }
  rough.push(...sideLine(-1).reverse())
  const cum = [0]
  for (let i = 1; i < rough.length; i++) cum.push(cum[i - 1]! + len(sub(rough[i]!, rough[i - 1]!)))
  const total = cum[cum.length - 1]!
  let line: V3[] = []
  for (let i = 0, j = 0; i <= MOUTH_STEPS; i++) {
    const s = (i / MOUTH_STEPS) * total
    while (j < rough.length - 2 && cum[j + 1]! < s) j++
    const k = (s - cum[j]!) / (cum[j + 1]! - cum[j]! || 1)
    line.push(add(mul(rough[j]!, 1 - k), rough[j + 1]!, k))
  }
  const snap = (p: V3): V3 => {
    let q = p
    for (let it = 0; it < 6; it++) q = add(q, gradient(f, ...q), -f(...q))
    return q
  }
  for (let pass = 0; pass < MOUTH_SMOOTH; pass++) line = line.map((p, i) => (i === 0 || i === line.length - 1 ? p : snap(add(mul(p, 0.5), add(line[i - 1]!, line[i + 1]!), 0.25))))
  const normals = line.map((p) => norm(gradient(f, ...p)))
  const mouthC: V3 = mul(
    line.reduce((a, q) => add(a, q), [0, 0, 0] as V3),
    1 / line.length,
  )
  const mouthR = Math.max(...line.map((q) => len(sub(q, mouthC)))) + 0.05
  /** The mouth's ink line at p (see tileMaterial's `line`): the offset to the nearest point of the line along the
   * surface, and the taper there (fading out at the corners). */
  const lineAt = (p: V3): [number, number, number, number] => {
    if (len(sub(p, mouthC)) > mouthR) return [0.1, 0, 0, 0]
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
      const u = (i + k) / (line.length - 1)
      const fade = 0.004 * (1 - smooth(0, 0.05, Math.min(u, 1 - u)))
      best = [t[0], t[1], t[2], MOUTH_LINE + fade]
    }
    return best
  }

  /** The face's ink at a vertex of the head's mesh (`jawMesh` false) or the jaw's: on the cut faces (the palate, the
   * floor) the mouth's inside, paler at the lips and darker back toward the throat, with ridges across the palate; the
   * tongue; the nose pad's leather and the nostrils (darkest deepest in). */
  const inkAt = (p: V3, jawMesh: boolean) => {
    if (!nearHead(...p)) return 1
    const w = wholeF(...p)
    const [under] = jawDepths(p)
    if (w < -0.003 && Math.abs(jawRegion(p)) < 0.01 && Math.abs(under) * HK < 0.01) {
      if (jawMesh && tongue.dist(...p) < 0.004) return INK.tongue
      // the lips' rims: black (a wolf's lips), so the shut mouth's edge is a dark line, never a band of pinks
      if (w > -LIP_RIM) return INK.lip
      const l = hlocal(p)
      const back = smooth(M.front - 0.03, hinge[0] + 0.03, l[0])
      let v = INK.front + (INK.back - INK.front) * back ** 1.2
      if (!jawMesh) {
        // the palate's ridges, crosswise over its front
        const from = M.front - l[0]
        if (from > 0.03 && from < RIDGES.reach && Math.abs(l[2]) < RIDGES.w) v -= INK.ridge * (Math.floor(from / RIDGES.step) % 2)
      }
      return v
    }
    if (jawMesh && w < -0.004 && tongue.dist(...p) < 0.004) return INK.tongue
    // the nose pad: dark leather within its dome, a hairline rim at its edge; the nostrils deeper
    const pd = dist3(...p, pad.bc) < pad.br + 0.04 ? pad.dist(...p) : 1
    let nose = Math.max(PAD_INK.floor, (pd - PAD_INK.at) * PAD_INK.slope - 0.006)
    let o = 1
    for (const q of nostrils) if (dist3(...p, q.bc) < q.br + 0.03) o = Math.min(o, q.dist(...p))
    if (o < 0.03) nose = Math.min(nose, Math.max(-0.035, o * 2 - 0.004 - 2 * Math.max(0, -f(...p))))
    return nose < 0.01 ? nose : 1
  }
  /** a baked darkening deep in the nostrils */
  const shadeAt = (p: V3) => {
    let o = 1
    for (const q of nostrils) if (dist3(...p, q.bc) < q.br + 0.03) o = Math.min(o, q.dist(...p))
    if (o > 0.01) return 1
    const k = Math.min(1, Math.max(0, -f(...p) / 0.01))
    return 1 - 0.45 * k * k * (3 - 2 * k)
  }
  /** on the lips' or the jaw's cut rim, the mouth's line, the nostrils (pinned when simplifying) */
  const rim = (p: V3) => nearHead(...p) && ((Math.abs(jawRegion(p)) < 0.012 && wholeF(...p) > -0.02) || dist3(...p, pad.bc) < pad.br + 0.012)

  // the corners' membranes: from the hinge up to the corner and forward along the curve, inset from the skin onto the
  // mouth's surface; closed they have no height, open the top row stays on the head and the bottom row goes with the
  // jaw, less of it toward the front end (so each is a web in the corner, open in front)
  const cheek = { pts: [] as V3[], tris: [] as number[], colors: [] as number[], open: [] as number[] }
  const MB = MEMBRANE
  const endX = M.corner + (M.flat - M.corner) * MB.reach
  for (const side of [1, -1]) {
    const base = cheek.pts.length
    const n = MB.runSteps + MB.steps + 1
    for (let i = 0; i < n; i++) {
      const x = i < MB.runSteps ? hinge[0] + ((M.corner - hinge[0]) * i) / MB.runSteps : M.corner + ((endX - M.corner) * (i - MB.runSteps)) / MB.steps
      const y = slitY(x)
      const from = hat([x, y, 0])
      const hit = hitSurface(f, from, [0, 0, side], 0.6).p
      const p: V3 = [hit[0], from[1], hit[2] - side * MB.inset]
      cheek.pts.push(p, p)
      const t = i < MB.runSteps ? 0 : (i - MB.runSteps) / MB.steps
      const run = i < MB.runSteps ? 1 - i / MB.runSteps : 0
      cheek.open.push(0, 1 - smooth(0.3, 1, t))
      const S2 = MEMBRANE_SHADE
      const c = [0, 1, 2].map((ch) => {
        const toFront = S2.corner[ch]! + (S2.front[ch]! - S2.corner[ch]!) * smooth(0, 1, t)
        return toFront + (S2.hinge[ch]! - toFront) * run
      })
      cheek.colors.push(...c.map((v, ch) => linear(v + (S2.hinge[ch]! - v) * S2.top)), ...c.map(linear))
    }
    for (let j = 0; j < n - 1; j++) {
      const [a0, a1, b0, b1] = [base + 2 * j, base + 2 * j + 1, base + 2 * j + 2, base + 2 * j + 3]
      cheek.tris.push(a0, b0, a1, a1, b0, b1)
    }
  }

  /** the jaw bone's share at a rest-pose point of the body's throat (THROAT): none above the mouth's surface */
  const throatWeight = (p: V3) => {
    if (!nearHead(...p)) return 0
    const [under, front] = jawDepths(p)
    return smooth(-THROAT.len, 0, front * HK) * smooth(0, THROAT.depth, under * HK)
  }
  /** the jaw bone's share at a rest-pose point of the lower jaw: all of it past `JAW.bend` in front of the back face,
   * and toward the back face as much as the throat's there, so the two meet */
  const jawWeight = (p: V3) => {
    const [under, front] = jawDepths(p)
    return Math.max(smooth(0, JAW.bend, front * HK), smooth(0, THROAT.depth, under * HK))
  }
  /** the box the lower jaw lies in (world) */
  const jawBox = (): { min: V3; max: V3 } => {
    const corners: V3[] = []
    for (const x of [hinge[0] - 0.1, M.front + 0.08]) for (const y of [JAW.floor - 0.02, M.cornerY + 0.04]) for (const z of [-0.2, 0.2]) corners.push(hat([x, y, z]))
    return { min: [0, 1, 2].map((a) => Math.min(...corners.map((c) => c[a]!))) as V3, max: [0, 1, 2].map((a) => Math.max(...corners.map((c) => c[a]!))) as V3 }
  }
  // the front of the lower lip (the bite point)
  const bite = hat([M.front - 0.02, M.low - 0.012, 0])
  return { eyes, whole, head, jaw, inkAt, lineAt, shadeAt, rim, cheek, throatWeight, jawWeight, jawBox, bite, hinge: hat([hinge[0], hinge[1], 0]), nearHead }
}

// ── teeth ───────────────────────────────────────────────────────────────────
/** A tooth (head-local, unstretched x): from its root (buried in its jaw) through a bend to its tip, its root
 * radius, which jaw. */
interface ToothSpec {
  root: V3
  bend: V3
  tip: V3
  r: number
  lower: boolean
}
/** The teeth (mirrored per side): long upper canines hanging from the palate past the gape (shut, their tips sit
 * inside the lower jaw), lower canines in front of them standing up into the upper jaw, small incisors across the
 * front. All inboard of the lips. */
const TEETH: ToothSpec[] = [
  { root: [0.262, -0.028, 0.014], bend: [0.266, -0.05, 0.014], tip: [0.272, -0.074, 0.012], r: 0.0075, lower: false },
  { root: [0.287, -0.074, 0.011], bend: [0.29, -0.054, 0.012], tip: [0.284, -0.034, 0.012], r: 0.0065, lower: true },
  { root: [0.3, -0.03, 0.004], bend: [0.304, -0.044, 0.004], tip: [0.306, -0.058, 0.004], r: 0.0038, lower: false },
  { root: [0.296, -0.03, 0.0095], bend: [0.3, -0.044, 0.0095], tip: [0.302, -0.058, 0.0095], r: 0.0038, lower: false },
  { root: [0.296, -0.072, 0.0045], bend: [0.3, -0.058, 0.0045], tip: [0.3, -0.044, 0.0045], r: 0.0034, lower: true },
]
const TOOTH_SIDES = 7
const TOOTH_RINGS = 6

/** The teeth as one mesh: each a tapered tube along a quadratic curve, closed to a point at the tip. */
function teethGeometry(D: Design): THREE.BufferGeometry {
  const pos: number[] = []
  const idx: number[] = []
  const bone: number[] = []
  // the teeth sit back from the front by as much as the lips' front moves with the muzzle's stretch: placed in
  // unstretched head-local x, then hat stretches them with the muzzle
  for (const t of TEETH)
    for (const side of [1, -1]) {
      const place = (q: V3): V3 => D.hat([q[0], q[1], q[2] * side])
      const p0 = place(t.root)
      const p1 = place(t.bend)
      const p2 = place(t.tip)
      const rad = t.r * D.HK
      const at = (u: number): V3 => add(add(mul(p0, (1 - u) ** 2), p1, 2 * u * (1 - u)), p2, u * u)
      const base = pos.length / 3
      for (let i = 0; i <= TOOTH_RINGS; i++) {
        const u = i / TOOTH_RINGS
        const c = at(u)
        const d = norm(sub(at(Math.min(1, u + 0.02)), at(Math.max(0, u - 0.02))))
        const a = norm(cross(d, Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]))
        const b = cross(d, a)
        const r = i === TOOTH_RINGS ? 0 : rad * (1 - u ** 1.6 * 0.85)
        for (let s = 0; s < TOOTH_SIDES; s++) {
          const th = (2 * Math.PI * s) / TOOTH_SIDES
          pos.push(...add(add(c, a, Math.cos(th) * r), b, Math.sin(th) * r))
          bone.push(t.lower ? JAW_BONE : HEAD_BONE)
        }
      }
      for (let i = 0; i < TOOTH_RINGS; i++)
        for (let s = 0; s < TOOTH_SIDES; s++) {
          const a0 = base + i * TOOTH_SIDES + s
          const a1 = base + i * TOOTH_SIDES + ((s + 1) % TOOTH_SIDES)
          idx.push(a0, a1, a1 + TOOTH_SIDES, a0, a1 + TOOTH_SIDES, a0 + TOOTH_SIDES)
        }
    }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bone.flatMap((b) => [b, 0, 0, 0]), 4))
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(bone.flatMap(() => [1, 0, 0, 0]), 4))
  return geo
}

// ── flaps ───────────────────────────────────────────────────────────────────
/** the share of sampled flaps kept per bone (BONES order): the ruff (neck), the cheeks (head), the backs of the upper
 * hind legs, the tail; none on the body, the ears, the jaw, the lower legs or the paws */
const FLAP_KEEP = [0, 0.4, 0.35, 0, 0, 0, 0, 0.2, 0.2, 0, 0, 0, 0, 0, 0.3, 0.45, 0.5, 0, 0]
const NO_FLAP: Region[] = ['nail', 'tip', 'f1', 'f2', 'f3']

/** Silhouette flaps, grouped by the bone they ride (only where that bone holds ≥ 95% of the skin). */
function bodyFlaps(D: Design, body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, color: Record<Region, Rgb>, nearMouth: (p: V3) => boolean): Flap[][] {
  const toward = norm([-1, -0.25, 0])
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      const r = regionAt(tiles, p)
      if (NO_FLAP.includes(r)) return null
      const w = weights(p)
      const b = dominant(w)
      if (w[b]! < 0.95) return null
      // the head: only the cheek ruffs behind and under the eyes
      if (b === HEAD_BONE) {
        const l = D.hlocal(p)
        if (l[0] > 0.0 || l[1] > -0.01 || nearMouth(p)) return null
      }
      // the hind legs: only their backs, the thighs
      if ((b === UP_BONE + 2 || b === UP_BONE + 3) && p[1] < legPts(D, 'BL')[1]![1]) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? color[r] : null
    },
    (p) => {
      const b = dominant(weights(p))
      return b >= TAIL_BONE && b < PAW_BONE ? [0, -1, 0] : toward
    },
    17,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const b = dominant(weights(f.p))
    if ((b === UP_BONE + 2 || b === UP_BONE + 3) && f.n[0] > -0.3) continue
    out[b]!.push(f)
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Lobo {
  /** the whole body but the lower jaw, skinned to BONES; it carries `ink`, `inkLine`, `shade` and `planeBias` */
  body: THREE.BufferGeometry
  /** the lower jaw, a solid of its own (the same paper) */
  jaw: THREE.BufferGeometry
  /** the corners' membranes (vertex colours) and the teeth (ivory) */
  cheeks: THREE.BufferGeometry
  teeth: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  eyeScale: number
  flaps: Flap[][]
  /** each bone's pivot (rest pose) and the fore and hind paws' ankles (for the sit's leg IK) */
  pivots: V3[]
  ankles: V3[]
  /** the tail bones' rest directions (each toward the next joint), for their side-to-side swing */
  tailDirs: V3[]
  /** the front of the lower lip (rest pose): the bite point */
  bite: V3
  /** the eat clip's reach, solved by forward kinematics: the neck's turn and the head's nod that bring the lip to the
   * bone with the muzzle pointing down and forward */
  reach: { neck: number; nod: number }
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

/** the muzzle's tiles lie on the forward plane where it faces up the head (the up and forward planes tie on its slope) */
const FACE_BIAS = 0.6
const EAR_BIAS = 0.5

/** rotate p about c by angle a in the x–y plane */
const turnZ = (p: V3, c: V3, a: number): V3 => {
  const co = Math.cos(a)
  const si = Math.sin(a)
  const dx = p[0] - c[0]
  const dy = p[1] - c[1]
  return [c[0] + dx * co - dy * si, c[1] + dx * si + dy * co, p[2]]
}
/** the eat clip: the body bows this much about the hind hips (the feet held where they stand, see `ik`), the muzzle
 * points this far down from level (rad: down and forward, so the front of the mouth meets the bone, never straight
 * down); the bone's top */
export const REACH = { rear: -0.3, muzzle: -1.0 }
export const BONE_TOP = 0.06

export function buildLobo(variant: LoboVariant, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Lobo {
  const D = design()
  const P = PALETTES[coloursOf(variant)]
  const eyeScale = D.S.eye * D.HK
  const ears = [earPart(D, 1), earPart(D, -1)] as const
  const tail = tailPart(D)
  const core = bodyParts(D, ears, tail.part)
  const legs = LEGS.map((k) => legPart(D, k))
  const parts = [...core, ...legs]
  const plain = loboField(core, legs)
  const F = face(D, plain, eyeScale)
  const f = F.head(plain)
  const b = bounds(parts, 0.04)
  const body = surfaceNets(f, b.min, b.max, MESH_H)
  const weights = skinner(D, parts, tail.part, ears, F.throatWeight)
  // the lower jaw: its own solid, on the body's grid (closed, the two meet flush along the cut)
  const jb = F.jawBox()
  const jmin = [0, 1, 2].map((a) => b.min[a]! + Math.floor((jb.min[a]! - b.min[a]!) / MESH_H) * MESH_H) as V3
  const jaw = surfaceNets(F.jaw(plain), jmin, jb.max, MESH_H)
  const jawWeights = skinner(D, parts, tail.part, ears, F.jawWeight)
  const meshes = [body, jaw]
  const locks: Uint8Array[] = []
  for (const [gi, g] of meshes.entries()) {
    const pos = g.attributes.position as THREE.BufferAttribute
    const nrm = g.attributes.normal as THREE.BufferAttribute
    const ink = new Float32Array(pos.count)
    const inkLine = new Float32Array(pos.count * 4)
    const shade = new Float32Array(pos.count)
    const bias = new Float32Array(pos.count * 3)
    const lock = new Uint8Array(pos.count)
    for (let i = 0; i < pos.count; i++) {
      const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
      let k = F.inkAt(p, gi === 1)
      // the ear cups: their own ink band, by the hollow's depth
      for (const e of ears) if (dist3(...p, e.solid.bc) < e.solid.br + 0.02 && hollowDist(e, p) < 0) k = Math.min(k, EAR_INK.value)
      ink[i] = k
      inkLine.set(F.lineAt(p), i * 4)
      let sh = F.shadeAt(p)
      for (const e of ears) {
        if (dist3(...p, e.solid.bc) > e.solid.br) continue
        const t = Math.min(1, Math.max(0, -e.solid.dist(...p) / 0.02))
        sh = Math.min(sh, 1 - 0.3 * t * t * (3 - 2 * t))
      }
      shade[i] = sh
      const w = (gi === 0 ? weights : jawWeights)(p)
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
      const line = inkLine.subarray(i * 4, i * 4 + 3)
      lock[i] = F.rim(p) || Math.hypot(line[0]!, line[1]!, line[2]!) < 0.012 ? 1 : 0
    }
    g.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
    g.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
    g.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
    g.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
    addSkin(g, gi === 0 ? weights : jawWeights)
    locks.push(lock)
  }
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  let tailLen = 0
  for (let i = 1; i < tail.pts.length; i++) tailLen += len(sub(tail.pts[i]!, tail.pts[i - 1]!))
  const trunk = fieldOf(core.filter((q) => BODY_NAMES.has(q.name) || q.name === 'neck' || q.name === 'ruff'))
  const barrel = fieldOf(core.filter((q) => BODY_NAMES.has(q.name)))
  const spans = new Map<number, [number, number]>()
  const span = (x: number): [number, number] => {
    const key = Math.round(x / VOX)
    let v = spans.get(key)
    if (!v) {
      // down from above and up from below, in small steps, to the trunk's skin at z = 0
      let top = 2.5
      while (top > 0 && barrel(x, top, 0) > 0) top -= 0.01
      let bot = 0
      while (bot < top && barrel(x, bot, 0) > 0) bot += 0.01
      v = [bot, top]
      spans.set(key, v)
    }
    return v
  }
  const tiles = paint(D, [...parts, ...nailsOf(D)], b.min, dims, { P, tailLen, info: { t: 0, a: 0, r: 0 }, trunk, span })
  const outBody = simplify ? simplifyMesh(body, simplify, locks[0]!) : body
  const outJaw = simplify ? simplifyMesh(jaw, simplify, locks[1]!) : jaw
  const nearMouth = (p: V3) => D.hlocal(p)[0] > MOUTH.corner - 0.03 && D.hlocal(p)[1] < MOUTH.cornerY + 0.02
  const flaps = bodyFlaps(D, outBody, tiles, flapSettings, weights, P.colors, nearMouth)
  // the membranes, skinned to the head (top rows) and partly the jaw (bottom rows)
  const cheeks = new THREE.BufferGeometry()
  const ch = F.cheek
  cheeks.setAttribute('position', new THREE.Float32BufferAttribute(ch.pts.flat(), 3))
  cheeks.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(ch.pts.flatMap(() => [JAW_BONE, HEAD_BONE, 0, 0]), 4))
  cheeks.setAttribute(
    'skinWeight',
    new THREE.Float32BufferAttribute(
      ch.pts.flatMap((p, i) => {
        const w = F.jawWeight(p) * ch.open[i]!
        return [w, 1 - w, 0, 0]
      }),
      4,
    ),
  )
  cheeks.setAttribute('color', new THREE.Float32BufferAttribute(ch.colors, 3))
  cheeks.setIndex(ch.tris)
  cheeks.computeVertexNormals()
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
    F.hinge,
    ...tailPivots,
    legPts(D, 'FL')[2]!,
    legPts(D, 'FR')[2]!,
  ]
  const ankles = LEGS.map((k) => legPts(D, k)[3]!)
  // the eat clip's reach: the neck's turn that brings the lip to the bone's top (the body bowed), the head nodded so
  // the muzzle points REACH.muzzle from level (a few rounds: the nod depends on the neck's turn)
  const hip = pivots[UP_BONE + 2]!
  let nod = 0
  let lo = -1.6
  let hi = 0
  for (let round = 0; round < 6; round++) {
    const at = (neck: number) => turnZ(turnZ(turnZ(F.bite, pivots[HEAD_BONE]!, nod), pivots[NECK_BONE]!, neck), hip, REACH.rear)
    lo = -1.6
    hi = 0.4
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2
      if (at(mid)[1] < BONE_TOP + 0.01) lo = mid
      else hi = mid
    }
    nod = REACH.muzzle - D.S.pitch - REACH.rear - (lo + hi) / 2
  }
  return {
    body: outBody,
    jaw: outJaw,
    cheeks,
    teeth: teethGeometry(D),
    tiles,
    eyes: F.eyes,
    eyeScale,
    flaps,
    pivots,
    ankles,
    tailDirs,
    bite: F.bite,
    reach: { neck: (lo + hi) / 2, nod },
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface LoboPose {
  /** whole-body bob (world units) and breath (a tiny swell about the ground) */
  bob: number
  breath: number
  /** the body's roll (rad, + = leaning to its left) */
  roll: number
  /** pitching about the hind hips (rad, + = the front up, − = a bow) */
  rear: number
  /** the feet held on the ground (0 … 1): the legs reach them by IK instead of their swing and bend; `sit` (0 … 1)
   * moves the hind feet forward under the hips */
  ik: number
  sit: number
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
  /** the jaw: open (rad, + = the lower jaw drops) and a sideways grind */
  jaw: number
  jawSide: number
  /** the tail: its three bones' side-to-side swing (rad) and a lift at the root (rad, + = up) */
  wag: [number, number, number]
  tailLift: number
}

export const FROZEN: LoboPose = {
  bob: 0,
  breath: 1,
  roll: 0,
  rear: 0,
  ik: 0,
  sit: 0,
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
}

/** How much of each motion (1 = as designed) and the rate (× the clip's). */
export interface LoboAmount {
  legs: number
  head: number
  jaw: number
  ears: number
  tail: number
  bob: number
  rate: number
}
export const LOBO_AMOUNT: LoboAmount = { legs: 1, head: 1, jaw: 1, ears: 1, tail: 1, bob: 1, rate: 1 }

/** one stride (s): an easy trot */
const STRIDE = 0.72
/** leg phases (FL, FR, BL, BR): the trot's diagonal pairs (the left fore with the right hind) */
const LEG_PHASE = [0, Math.PI, Math.PI, 0]

/**
 * The trot on the spot: diagonal pairs swing together; while a leg bears weight its elbow / stifle turns against the
 * swing so the foot stays flat, and on the forward swing it folds back, lifting the paw. The head is carried low and
 * level, out in front; the body rises twice a stride; the tail hangs and sways.
 */
export function walkPose(t: number, headYaw = 0, a: LoboAmount = LOBO_AMOUNT): LoboPose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  const hip = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.36 : 0.32) * Math.sin(ph + o)) as LoboPose['hip']
  const knee = LEG_PHASE.map((o, i) => hip[i]! + a.legs * (i < 2 ? 1.0 : 0.85) * Math.max(0, Math.cos(ph + o)) ** 1.4) as LoboPose['knee']
  const breath = Math.sin((2 * Math.PI * t) / 2.6)
  return {
    ...FROZEN,
    bob: -a.bob * 0.016 * (1 + Math.cos(2 * ph)),
    breath: 1 + 0.006 * breath,
    roll: -a.bob * 0.02 * Math.sin(ph),
    // the head low and level: the neck dropped toward the back's line, the head nodded back up to keep the muzzle level
    neck: a.head * (-0.42 + 0.025 * Math.sin(2 * ph + 1.1)),
    nod: a.head * (0.3 - 0.02 * Math.sin(2 * ph + 0.6)),
    headYaw: headYaw + a.head * 0.05 * Math.sin(ph + 0.4),
    earBack: [a.ears * (0.12 + 0.04 * Math.sin(2 * ph - 0.6)), a.ears * (0.12 + 0.04 * Math.sin(2 * ph - 0.2))],
    earOut: [a.ears * 0.03 * Math.sin(2 * ph - 1.2), a.ears * 0.03 * Math.sin(2 * ph - 0.9)],
    hip,
    knee,
    wrist: [a.legs * 0.8 * Math.max(0, Math.cos(ph + LEG_PHASE[0]!)) ** 2, a.legs * 0.8 * Math.max(0, Math.cos(ph + LEG_PHASE[1]!)) ** 2],
    wag: [a.tail * 0.08 * Math.sin(ph), a.tail * 0.12 * Math.sin(ph - 0.5), a.tail * 0.16 * Math.sin(ph - 1)],
    tailLift: a.tail * 0.08,
  }
}

/** an ear flick: a quick swing and a slower settle, once every `period` s at phase `at` */
const flick = (t: number, period: number, at: number) => {
  const x = ((t % period) / period - at) * period
  return x > 0 ? Math.exp(-x * 5) * Math.min(1, x * 18) : 0
}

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

/** Standing watch: breathing, a slow look round, the ears swivelling one at a time toward sounds, a sniff (the head
 * lifts, the nose twitches), a slow sway of the hanging tail (blinks: blinkAt). */
export function idlePose(t: number, headYaw = 0, a: LoboAmount = LOBO_AMOUNT): LoboPose {
  const u = t % 10
  const look = keyed(
    [
      [0, 0],
      [1.4, 0.32],
      [3.2, 0.32],
      [4.0, -0.22],
      [5.6, -0.22],
      [6.3, 0],
    ],
    u,
  )
  // the sniff: 6.6–8.8 s of each 10 s, the head up, the nose twitching
  const sniff = keyed(
    [
      [6.6, 0],
      [7.0, 1],
      [8.4, 1],
      [8.9, 0],
    ],
    u,
  )
  const twitch = sniff * Math.max(0, Math.sin(2 * Math.PI * 6 * t)) ** 3
  const breath = Math.sin((2 * Math.PI * t) / 3.4)
  const fl = [flick(t, 3.3, 0.25), flick(t, 4.7, 0.6)]
  // the ears swivel: each turns out toward a sound and back, on its own clock
  const swivel = [keyed([[0, 0], [1.2, 0.35], [2.6, 0.35], [3.2, 0], [10, 0]], u), keyed([[0, 0], [4.2, 0], [4.8, 0.4], [6.0, 0.4], [6.5, 0]], u)]
  const sway = Math.sin(2 * Math.PI * 0.32 * t)
  return {
    ...FROZEN,
    bob: a.bob * -0.004 * (1 - breath),
    breath: 1 + a.bob * 0.014 * breath,
    neck: a.head * (0.02 * breath + 0.12 * sniff),
    nod: a.head * (0.03 * breath + 0.12 * sniff + 0.025 * twitch),
    headYaw: headYaw * (1 - Math.abs(look)) + a.head * look,
    tilt: a.head * 0.05 * sniff,
    earBack: [a.ears * (0.4 * fl[0]! - 0.1 * sniff), a.ears * (0.4 * fl[1]! - 0.1 * sniff)],
    earOut: [a.ears * (0.25 * fl[0]! + swivel[0]!), a.ears * (0.25 * fl[1]! + swivel[1]!)],
    jaw: a.jaw * 0.02 * twitch,
    wag: [a.tail * 0.1 * sway, a.tail * 0.14 * Math.sin(2 * Math.PI * 0.32 * t - 0.6), a.tail * 0.18 * Math.sin(2 * Math.PI * 0.32 * t - 1.2)],
  }
}

/** one feed (s): down to the bone, three bites, chewing on it, back up, a pause */
export const EAT = 7.5
/** the bites' times (s into the clip) and how wide the jaw opens (rad): wide bites, then chewing */
export const BITES = [1.2, 2.0, 2.8]
const JAW_OPEN = { bite: 0.45, chew: 0.2 }

/**
 * Eating a paper bone: the head reaches down to it (–1.0 s; the neck by `reach`, solved on the rig), three wide
 * bites (the jaw opens, snaps shut, a tug), then chewing it with the head tipped sideways onto the cheek teeth
 * (–6.0 s), and back up.
 */
export function eatPose(t: number, headYaw = 0, a: LoboAmount = LOBO_AMOUNT, reach = { neck: -1.0, nod: -0.3 }): LoboPose {
  const u = (t * a.rate) % EAT
  const down = keyed(
    [
      [0, 0],
      [1.0, 1],
      [6.0, 1],
      [6.8, 0],
    ],
    u,
  )
  let bite = 0
  let tug = 0
  for (const at of BITES) {
    const x = u - at
    if (x < -0.35 || x > 0.7) continue
    bite = Math.max(bite, x < 0 ? smooth(-0.35, 0, x) : 1 - smooth(0.12, 0.28, x))
    tug = Math.max(tug, smooth(0.25, 0.4, x) * (1 - smooth(0.4, 0.7, x)))
  }
  const chewOn = smooth(3.3, 3.6, u) * (1 - smooth(5.6, 5.9, u))
  const cp = 2 * Math.PI * 1.9 * (u - 3.3)
  const chewOpen = chewOn * (0.5 - 0.5 * Math.cos(cp))
  const breath = Math.sin((2 * Math.PI * t) / 3.4)
  const r = REACH.rear * down * a.legs
  return {
    ...FROZEN,
    bob: a.bob * -0.004 * (1 - breath),
    breath: 1 + a.bob * 0.012 * breath,
    rear: r,
    ik: down * a.legs,
    neck: a.head * (reach.neck * down + 0.04 * tug - 0.03 * chewOn),
    nod: a.head * (reach.nod * down + 0.1 * tug),
    headYaw: headYaw * (1 - down) + a.head * 0.04 * tug,
    tilt: a.head * 0.35 * chewOn,
    earBack: [a.ears * 0.2 * down, a.ears * 0.2 * down],
    earOut: [a.ears * 0.12 * down, a.ears * 0.12 * down],
    jaw: a.jaw * (JAW_OPEN.bite * bite + JAW_OPEN.chew * chewOpen),
    jawSide: a.jaw * 0.05 * chewOn * Math.sin(cp - 0.8),
    wag: [a.tail * 0.06 * Math.sin(t * 2), a.tail * 0.08 * Math.sin(t * 2 - 0.5), a.tail * 0.1 * Math.sin(t * 2 - 1)],
    tailLift: a.tail * 0.05 * down,
  }
}

/** one howl (s): sitting down, the muzzle raised, the howl held, the mouth closing, back up */
export const HOWL = 8
/** the sit: the body pitched up about the hind hips (rad) and dropped (world) so the haunches meet the ground; the
 * neck and head raised so the muzzle points at the sky; the mouth's O (rad at the jaw) */
export const HOWL_POSE = { rear: 0.74, drop: 0.56, neck: 0.3, nod: 0.45, jaw: 0.42, tail: 1.05 }

/**
 * The howl: the wolf sits back (–1.0 s), raises the muzzle to the sky (–1.8 s), the mouth opens into an O and holds the
 * note with a slow waver (–5.4 s), closes, the head comes down and the wolf stands (–7.4 s).
 */
export function howlPose(t: number, headYaw = 0, a: LoboAmount = LOBO_AMOUNT): LoboPose {
  const u = (t * a.rate) % HOWL
  const sit = keyed(
    [
      [0, 0],
      [1.0, 1],
      [6.6, 1],
      [7.4, 0],
    ],
    u,
  )
  const raise = keyed(
    [
      [0.6, 0],
      [1.8, 1],
      [5.8, 1],
      [6.6, 0],
    ],
    u,
  )
  const open = keyed(
    [
      [1.7, 0],
      [2.2, 1],
      [5.2, 1],
      [5.6, 0],
    ],
    u,
  )
  const waver = open * Math.sin(2 * Math.PI * 0.9 * u)
  const breath = Math.sin((2 * Math.PI * t) / 3)
  return {
    ...FROZEN,
    breath: 1 + 0.01 * breath + 0.02 * open,
    rear: HOWL_POSE.rear * sit * a.legs,
    bob: -HOWL_POSE.drop * sit * a.legs,
    ik: sit * a.legs,
    sit: sit * a.legs,
    neck: a.head * (HOWL_POSE.neck * raise + 0.03 * waver),
    nod: a.head * (HOWL_POSE.nod * raise + 0.04 * waver),
    headYaw: headYaw * (1 - raise),
    earBack: [a.ears * 0.3 * raise, a.ears * 0.3 * raise],
    earOut: [a.ears * 0.08 * raise, a.ears * 0.08 * raise],
    jaw: a.jaw * HOWL_POSE.jaw * open * (0.9 + 0.1 * Math.sin(2 * Math.PI * 1.6 * u)),
    // the tail laid out on the ground behind (turned up against the body's pitch)
    tailLift: a.tail * HOWL_POSE.tail * sit,
  }
}

/** The blinks: every 3–4 s at uneven gaps with the odd double blink, over one BLINK_PERIOD (s, repeating). */
const BLINKS = [1.3, 4.8, 8.1, 8.42, 11.6]
const BLINK_PERIOD = 14.2
const BLINK = { close: 0.07, hold: 0.04, open: 0.13 }
/** how shut the eyes are at time t (0 open … 1 shut) */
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

/** Two-bone IK in the side plane: the upper bone's turn `a` and the lower's `b` (both about z, the lower relative to
 * the upper) that bring the leg's end from its rest place to `target` (in the root's frame), the knee bending the way
 * it does at rest. */
function legIK(hip: V3, knee: V3, end: V3, target: V3): [number, number] {
  const u0: [number, number] = [knee[0] - hip[0], knee[1] - hip[1]]
  const l0: [number, number] = [end[0] - knee[0], end[1] - knee[1]]
  const L1 = Math.hypot(...u0)
  const L2 = Math.hypot(...l0)
  const tx = target[0] - hip[0]
  const ty = target[1] - hip[1]
  const Dd = Math.min(L1 + L2 - 1e-4, Math.max(Math.abs(L1 - L2) + 1e-4, Math.hypot(tx, ty)))
  // the angle between the bones (0 = straight), signed like the rest bend
  const th0 = Math.atan2(u0[0] * l0[1] - u0[1] * l0[0], u0[0] * l0[0] + u0[1] * l0[1])
  const c = (Dd * Dd - L1 * L1 - L2 * L2) / (2 * L1 * L2)
  const phi = Math.acos(Math.min(1, Math.max(-1, c))) * (Math.sign(th0) || 1)
  const b = phi - th0
  const cb = Math.cos(b)
  const sb = Math.sin(b)
  const v: [number, number] = [u0[0] + l0[0] * cb - l0[1] * sb, u0[1] + l0[0] * sb + l0[1] * cb]
  const a = Math.atan2(ty, tx) - Math.atan2(v[1], v[0])
  return [a, b]
}

/** Sets the rig's bones (in BONES order) to a pose; `rig` is the model's pivots, ankles, jaw hinge and tail rest
 * directions. */
export function applyPose(bones: THREE.Bone[], pose: LoboPose, rig: { pivots: V3[]; ankles: V3[]; tailDirs: V3[] }) {
  const [root, neck, head, earL, earR] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  // pitching turns the body about the hind hips
  const hp = rig.pivots[UP_BONE + 2]!
  const c = Math.cos(pose.rear)
  const s = Math.sin(pose.rear)
  const ox = hp[0] - (hp[0] * c - hp[1] * s)
  const oy = hp[1] - (hp[0] * s + hp[1] * c) + pose.bob
  root.position.set(ox, oy, 0)
  root.rotation.set(pose.roll, 0, pose.rear)
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  neck.rotation.set(0, 0, pose.neck)
  head.rotation.set(pose.tilt, -pose.headYaw, pose.nod, 'YZX')
  earL.rotation.set(pose.earOut[0], 0, pose.earBack[0])
  earR.rotation.set(-pose.earOut[1], 0, pose.earBack[1])
  for (let i = 0; i < 4; i++) {
    let hip = pose.hip[i]!
    let knee = -pose.knee[i]!
    if (pose.ik > 0) {
      // the feet held on the ground (in the root's frame): where they stand, the hind paws moved in under the hips as
      // the wolf sits
      const up = rig.pivots[UP_BONE + i]!
      const lo = rig.pivots[LOW_BONE + i]!
      const an = rig.ankles[i]!
      const world: V3 = i < 2 ? [an[0] - 0.04 * pose.sit, an[1], 0] : [an[0] + 0.12 * pose.sit, an[1], 0]
      const wx = world[0] - ox
      const wy = world[1] - oy
      const target: V3 = [wx * c + wy * s, -wx * s + wy * c, 0]
      const [a, b] = legIK(up, lo, an, target)
      hip = hip + (a - hip) * pose.ik
      knee = knee + (b - knee) * pose.ik
    }
    bones[UP_BONE + i]!.rotation.set(0, 0, hip)
    bones[LOW_BONE + i]!.rotation.set(0, 0, knee)
  }
  bones[PAW_BONE]!.rotation.set(0, 0, -pose.wrist[0])
  bones[PAW_BONE + 1]!.rotation.set(0, 0, -pose.wrist[1])
  bones[JAW_BONE]!.rotation.set(0, pose.jawSide, -pose.jaw, 'YZX')
  // the tail: each bone swings sideways about the axis across its own rest direction; the root lifts about z
  for (let i = 0; i < 3; i++) {
    const d = rig.tailDirs[i]!
    _axis.set(-d[1], d[0], 0).normalize()
    _q.setFromAxisAngle(_axis, pose.wag[i]!)
    if (i === 0) _q.premultiply(_qz.setFromAxisAngle(Z, -pose.tailLift))
    bones[TAIL_BONE + i]!.quaternion.copy(_q)
  }
}
