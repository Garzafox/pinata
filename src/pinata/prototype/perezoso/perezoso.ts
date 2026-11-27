// PROTOTYPE — el perezoso, the brown-throated three-toed sloth (Bradypus variegatus) of the forests of southern Mexico
// and Central America, for the piñata garden, built procedurally once, resting on all fours, then posed by bones.
// Two shapes (?variant=A|B, SHAPES), each its own body plan, and three colourings (?palette=A|B|C, PALETTES)
// that fit either shape, all six pairings kept as permanent options: every marking is laid on the parts' own anchors
// (the head's frame, the torso's axis, a forearm's length), never at absolute coordinates.
//   A  the real three-toed sloth: a round shaggy body lying low, a small round flat-faced head on a short thick neck,
//      long arms (≈1.4× the legs) sprawled out to three long hook claws, short legs with three claws, a stub tail.
//   B  a toy sloth: a huge round head, a bean body sitting a little up, short plush arms and legs with soft claws.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): the pelvis, the chest and the back between them, a short
//             neck, the head (a round skull, a flat face disc, a soft brow, a small muzzle with a bare nose pad, a
//             chin, cheeks and a throat, all in a head frame drawn `k` bigger), the tail, and four limbs (a tube
//             shoulder → elbow → wrist, a hand and three claws), each limb unioned with a tiny blend before it is
//             blended onto the body (no webs between them). Eye sockets, two comma nostrils and the mouth (a slab cut
//             right through the muzzle in front of its corners, its mid-plane curling up toward them: the smile) are
//             carved into it. Perezoso space: +x forward (the face), +y up (the ground is y = 0), +z its left.
//   regions — a 3D grid of regions painted per part: the coat with a scatter of algae-tinted tiles, a cream face with a
//             dark stripe through each eye back toward the ear, a darker crown, a brown throat, bare claws, a bare
//             nose; colourings C adds rings round the torso, cuffs on the forearms and violet dots.
//   skin    — 19 bones (root, chest, neck, head, jaw, per limb an upper, a lower and an end bone, two tail bones):
//             softmax part-group weights (only the nearest limb counts), the body shared between the root and the
//             chest by how far forward it is, the limbs split at their joints, the jaw taking what lies under the
//             mouth's slab.
//   flaps   — tile-sized paper sheets at the silhouette only, a little more than usual for a shaggy animal: the back,
//             the flanks, the arms and legs, the crown (../paper/flaps.ts outline mode).
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps, seeded } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** Paper tile size — the fox's paper (the sloth is built in fox units, resting on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** The body's simplification at A's mesher cell: about half a cell, the normals weighed 3 (scaled with each shape's
 * cell, see buildPerezoso). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.0045, weights: { normal: 3, planeBias: 4 } }
/** Vertices this close to an ink feature (the nostrils, the mouth's line and slab) keep the fine mesh's spacing. */
const INK_KEEP = 0.01

export type PerezosoVariant = 'A' | 'B'
export type PerezosoPalette = 'A' | 'B' | 'C'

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
/** z mirrored (the right side from the left's numbers) */
const side = (p: V3, s: number): V3 => [p[0], p[1], p[2] * s]
/** distance from p to the segment ab, and where along it (0…1) */
function segDist(p: V3, a: V3, b: V3) {
  const ab = sub(b, a)
  const t = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
  return { d: Math.hypot(...sub(p, add(a, ab, t))), t }
}

// ── regions and palettes ────────────────────────────────────────────────────
export const REGIONS = ['body', 'algae', 'face', 'stripe', 'throat', 'crown', 'claw', 'nose', 'band1', 'band2', 'dot'] as const
export type Region = (typeof REGIONS)[number]
/** regions without paper (plain colour): the nose pad (the claws are bare horn, but tiled) */
export const BARE_REGIONS: Region[] = ['nose']

export interface PerezosoColours {
  colors: Record<Region, Rgb>
  /** the share of coat tiles tinted (the green algae living in a sloth's fur; the toy's mint) */
  algae: number
  /** rings round the torso (centre out: each a band of these regions, two tile columns each), or none */
  rings: Region[] | null
  /** cuffs round each forearm above the hand (wrist up, two tile rows each), or none */
  cuffs: Region[]
  /** a scatter of round dots over the coat */
  dots: boolean
}

const FUCHSIA: Rgb = [0xee, 0x2a, 0x8a]
const MARIGOLD: Rgb = [0xfb, 0xb4, 0x1e]
const TURQUOISE: Rgb = [0x1c, 0xbd, 0xbd]

export const PALETTES: Record<PerezosoPalette, PerezosoColours> = {
  /** the real brown-throated sloth: a grizzled grey-brown shag with green algae tiles, a cream face, dark eye stripes,
   * a brown throat and crown, horn-cream claws */
  A: {
    colors: {
      body: [0x94, 0x86, 0x72],
      algae: [0x8c, 0x94, 0x70],
      face: [0xf0, 0xe2, 0xc2],
      stripe: [0x3a, 0x2a, 0x22],
      throat: [0x7c, 0x56, 0x36],
      crown: [0x62, 0x4c, 0x3a],
      claw: [0xe6, 0xd8, 0xb8],
      nose: [0x2a, 0x1e, 0x1c],
      band1: [0x7c, 0x56, 0x36],
      band2: [0x7c, 0x56, 0x36],
      dot: [0x86, 0x96, 0x6a],
    },
    algae: 0.09,
    rings: null,
    cuffs: [],
    dots: false,
  },
  /** the toy: oat and caramel, a cream face, cocoa eye stripes, a mint tint */
  B: {
    colors: {
      body: [0xe6, 0xd2, 0xae],
      algae: [0xc8, 0xe6, 0xc8],
      face: [0xfb, 0xf2, 0xdc],
      stripe: [0x6a, 0x46, 0x34],
      throat: [0xc8, 0x8a, 0x52],
      crown: [0xb8, 0x7c, 0x4a],
      claw: [0xf6, 0xe8, 0xd0],
      nose: [0x5a, 0x38, 0x2c],
      band1: [0xc8, 0x8a, 0x52],
      band2: [0xb4, 0xe2, 0xc4],
      dot: [0xb4, 0xe2, 0xc4],
    },
    algae: 0.09,
    rings: null,
    cuffs: [],
    dots: false,
  },
  /** an alebrije: terracotta with marigold rings edged in turquoise, a marigold face with plum stripes, a turquoise
   * throat, fuchsia claws and violet dots */
  C: {
    colors: {
      body: [0xcc, 0x5e, 0x36],
      algae: [0xcc, 0x5e, 0x36],
      face: [0xfb, 0xd2, 0x86],
      stripe: [0x3c, 0x1e, 0x5c],
      throat: TURQUOISE,
      crown: [0x8e, 0x34, 0x22],
      claw: FUCHSIA,
      nose: [0x3a, 0x1c, 0x36],
      band1: MARIGOLD,
      band2: TURQUOISE,
      dot: [0x7a, 0x3c, 0xc8],
    },
    algae: 0,
    rings: ['band1', 'band2'],
    cuffs: ['band2', 'band1'],
    dots: true,
  },
}

export const perezosoPaper = (palette: PerezosoPalette): Paper => ({
  colors: REGIONS.map((r) => PALETTES[palette].colors[r]),
  tileW: TILE_W,
  tileH: TILE_H,
  vox: VOX,
})
const hex = (c: Rgb) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`
/** the upper lid's colour: the stripe's (the eyes sit inside the stripes) */
export const lidColor = (palette: PerezosoPalette) => hex(PALETTES[palette].colors.stripe)

// ── the shapes ──────────────────────────────────────────────────────────────
/** A limb (the left one; the right mirrors it): its joints and radii, the hand (or foot) off the end joint, and the
 * three claws off the hand. */
interface Limb {
  pts: [V3, V3, V3]
  r: [number, number, number]
  /** the hand: its direction from the wrist (z is the outward side), length and radii */
  hand: { dir: V3; len: number; r: [number, number] }
  /** the claws (hooked forward and down): length (the middle one; the sides 0.88 of it), root radius, spread between
   * them */
  claw: { len: number; r: number; spread: number }
}

export interface PerezosoShape {
  /** how big it is (gait reaches, props and the camera scale with it) and the mesher's cell */
  size: number
  mesh: number
  pelvis: { c: V3; r: V3 }
  chest: { c: V3; r: V3 }
  /** the back: a tube from over the pelvis to over the chest */
  back: { pts: [V3, V3]; r: [number, number] }
  neck: { pts: [V3, V3]; r: [number, number] }
  /** the head's frame: centre, drawn k bigger, pitch (+ = face up); the muzzle's length (× the shared one) */
  head: { c: V3; k: number; pitch: number }
  muzzle: number
  eye: { scale: number; y: number; dir: V3 }
  arm: Limb
  leg: Limb
  /** the tail through these points (two bones: the first stretch and the rest) */
  tail: { pts: V3[]; r: number[] }
  /** the crawl: how far a hand and a foot travel, how high they lift, the elbows' and knees' poles (left side) */
  gait: { arm: number; leg: number; lift: number; armPole: V3; legPole: V3 }
}

/** A: the real three-toed sloth (ground-side.jpg, front-claws.jpg): nose to rump ≈ 1.27 (0.8 of the fox's body), the
 * body a low round mound (back ≈ 0.63), the head small (≈ 0.25 across) and low in front, the arms ≈ 1.4× the legs,
 * sprawled, the claws ≈ 0.4 of the head's height... long hooks, a stub tail lost in the shag. */
const SHAPE_A: PerezosoShape = {
  size: 1,
  mesh: 0.009,
  pelvis: { c: [-0.22, 0.33, 0], r: [0.28, 0.265, 0.27] },
  chest: { c: [0.1, 0.35, 0], r: [0.28, 0.26, 0.27] },
  back: {
    pts: [
      [-0.26, 0.37, 0],
      [0.1, 0.39, 0],
    ],
    r: [0.24, 0.235],
  },
  neck: {
    pts: [
      [0.24, 0.41, 0],
      [0.42, 0.43, 0],
    ],
    r: [0.16, 0.12],
  },
  head: { c: [0.51, 0.45, 0], k: 1.3, pitch: -0.05 },
  muzzle: 1,
  eye: { scale: 0.5, y: 0.006, dir: [0.74, 0, 0.67] },
  arm: {
    pts: [
      [0.16, 0.36, 0.17],
      [0.36, 0.23, 0.35],
      [0.6, 0.085, 0.34],
    ],
    r: [0.08, 0.064, 0.05],
    hand: { dir: [1, -0.15, 0.12], len: 0.045, r: [0.048, 0.042] },
    claw: { len: 0.13, r: 0.017, spread: 0.026 },
  },
  leg: {
    pts: [
      [-0.32, 0.3, 0.17],
      [-0.18, 0.17, 0.32],
      [-0.3, 0.08, 0.32],
    ],
    r: [0.095, 0.066, 0.05],
    hand: { dir: [1, -0.2, 0.2], len: 0.04, r: [0.05, 0.044] },
    claw: { len: 0.085, r: 0.014, spread: 0.022 },
  },
  tail: {
    pts: [
      [-0.47, 0.37, 0],
      [-0.53, 0.34, 0],
      [-0.56, 0.31, 0],
    ],
    r: [0.065, 0.055, 0.04],
  },
  gait: { arm: 0.3, leg: 0.15, lift: 0.11, armPole: [-0.15, 0.6, 0.8], legPole: [0.35, 0.45, 0.8] },
}

/** B: a toy sloth — a huge round head (≈ 0.45 across, its top ≈ the fox's head) on a bean body sitting a little up,
 * short plush arms and legs, short soft claws. */
const SHAPE_B: PerezosoShape = {
  size: 0.9,
  mesh: 0.0095,
  pelvis: { c: [-0.15, 0.31, 0], r: [0.27, 0.27, 0.27] },
  chest: { c: [0.04, 0.43, 0], r: [0.22, 0.26, 0.245] },
  back: {
    pts: [
      [-0.2, 0.38, 0],
      [0.05, 0.5, 0],
    ],
    r: [0.22, 0.2],
  },
  neck: {
    pts: [
      [0.08, 0.56, 0],
      [0.18, 0.64, 0],
    ],
    r: [0.15, 0.14],
  },
  head: { c: [0.28, 0.8, 0], k: 2.05, pitch: 0.04 },
  muzzle: 0.72,
  eye: { scale: 0.92, y: 0.008, dir: [0.74, 0, 0.67] },
  arm: {
    pts: [
      [0.1, 0.47, 0.19],
      [0.24, 0.3, 0.29],
      [0.34, 0.1, 0.28],
    ],
    r: [0.085, 0.078, 0.07],
    hand: { dir: [1, -0.2, 0.15], len: 0.035, r: [0.066, 0.06] },
    claw: { len: 0.078, r: 0.021, spread: 0.032 },
  },
  leg: {
    pts: [
      [-0.22, 0.25, 0.16],
      [-0.07, 0.15, 0.26],
      [-0.15, 0.08, 0.27],
    ],
    r: [0.1, 0.085, 0.074],
    hand: { dir: [1, -0.2, 0.15], len: 0.035, r: [0.07, 0.064] },
    claw: { len: 0.062, r: 0.019, spread: 0.03 },
  },
  tail: {
    pts: [
      [-0.4, 0.3, 0],
      [-0.44, 0.28, 0],
      [-0.47, 0.26, 0],
    ],
    r: [0.065, 0.06, 0.05],
  },
  gait: { arm: 0.2, leg: 0.11, lift: 0.1, armPole: [-0.15, 0.6, 0.8], legPole: [0.35, 0.45, 0.8] },
}

export const SHAPES: Record<PerezosoVariant, PerezosoShape> = { A: SHAPE_A, B: SHAPE_B }

// ── the head's frame ────────────────────────────────────────────────────────
/** head-local ↔ perezoso space for a shape's head (centre, pitch: + = face up, drawn k bigger) */
function headFrame(shape: PerezosoShape) {
  const { c, k, pitch } = shape.head
  const HC = Math.cos(pitch)
  const HS = Math.sin(pitch)
  const hdir = (l: V3): V3 => [l[0] * HC - l[1] * HS, l[0] * HS + l[1] * HC, l[2]]
  const hat = (l: V3): V3 => add(c, hdir(l), k)
  const hlocal = (p: V3): V3 => {
    const q = mul(sub(p, c), 1 / k)
    return [q[0] * HC + q[1] * HS, -q[0] * HS + q[1] * HC, q[2]]
  }
  const axes: [V3, V3, V3] = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]
  return { hdir, hat, hlocal, axes, k }
}
type HeadFrame = ReturnType<typeof headFrame>

/** head-local features: the round skull, the flat face disc in front of it, a soft brow, the small blunt muzzle (its x
 * × the shape's `muzzle`), the bare nose pad on its front, the chin, the cheeks and the throat. No ears: a sloth's
 * are lost in its fur. */
const CRANIUM = { c: [-0.012, 0.01, 0] as V3, r: [0.105, 0.1, 0.106] as V3, k: 0.07 }
const FACE = { c: [0.04, -0.012, 0] as V3, r: [0.055, 0.082, 0.092] as V3, k: 0.04 }
const BROW = { c: [0.058, 0.036, 0] as V3, r: [0.03, 0.02, 0.066] as V3, k: 0.03 }
const MUZZLE = { c: [0.072, -0.04, 0] as V3, r: [0.046, 0.038, 0.05] as V3, k: 0.035 }
const NOSE_PAD = { c: [0.11, -0.016, 0] as V3, r: [0.011, 0.013, 0.02] as V3, k: 0.012 }
const CHIN = { c: [0.068, -0.08, 0] as V3, r: [0.034, 0.022, 0.04] as V3, k: 0.025 }
const CHEEK = { c: [0.0, -0.04, 0.064] as V3, r: [0.058, 0.058, 0.048] as V3, k: 0.05 }
const THROAT = { c: [0.0, -0.085, 0] as V3, r: [0.055, 0.04, 0.068] as V3, k: 0.05 }
/** the muzzle's parts stretched along x by the shape's `muzzle` about the face (x = 0.03) */
const stretch = (c: V3, r: V3, m: number): [V3, V3] => [[0.03 + (c[0] - 0.03) * m, c[1], c[2]], [r[0] * (0.4 + 0.6 * m), r[1], r[2]]]
/** the nose pad's paint: its ellipsoid a little bigger, so the whole pad is dark with a clean edge */
const NOSE_PAINT = 1.15
/** the crown's edge (head-local): above y + slope·x + side·z² + vee·|z| (down to the brow in a V, never straight
 * across: that reads as a hat) */
const CROWN = { y: 0.045, slope: 0.5, side: 0.9, vee: -0.12 }
/** the cream face: points whose direction from the head's centre leans forward more than this */
const FACE_FWD = 0.28
/** the eye stripe (head-local, per side): from just inside the eye's front, out through it and back toward where the
 * ear would be, its half-width × the eyeball's radius, tapering to `tail` of it at the back end */
const STRIPE = { front: [0.008, 0.004, -0.006] as V3, back: [-0.075, -0.016, 0.03] as V3, w: 1.15, pad: 0.006, tail: 0.65 }

// ── shape ───────────────────────────────────────────────────────────────────
/** the limbs' union blend with each other (tiny: no webs), and their blend onto the body (wide: shaggy shoulders) */
const LIMB_UNION_K = 0.008
const LIMB_K = 0.07
/** the tail's blend onto the rump */
const TAIL_K = 0.07
/** soles cut flat on the ground, the edge just rounded */
const SOLE_K = 0.01

const flat = (p: Part): Part => ({ ...p, dist: (x, y, z) => -smin(-p.dist(x, y, z), y, SOLE_K) })

/** A claw's centre line in its hand's frame (forward f, up u), × the claw's length: a hook forward and down; and its
 * radius along it (× the root's). */
const CLAW_CURVE: [number, number][] = [
  [0, 0.12],
  [0.42, 0.2],
  [0.8, 0.06],
  [0.96, -0.26],
  [0.88, -0.55],
]
const CLAW_TAPER = [1, 0.92, 0.78, 0.62, 0.5]

interface Parts {
  body: Part[]
  head: Part[]
  limbs: Part[]
  tail: Part
  all: Part[]
  /** the nose pad's paint */
  nosePaint: Part
}

/** a limb's parts (s: 1 left, −1 right; L: 'A' arm or 'L' leg): the tube, the hand and three claws */
function limbParts(limb: Limb, s: 1 | -1, key: string): Part[] {
  const pts = limb.pts.map((p) => side(p, s)) as [V3, V3, V3]
  const out: Part[] = [tube(`limb${key}`, pts, limb.r, 0)]
  const W = pts[2]
  const f = norm(side(limb.hand.dir, s))
  const P = add(W, f, limb.hand.len)
  const hand = tube(`hand${key}`, [W, P], limb.hand.r, 0.03)
  out.push(W[1] - limb.hand.r[0] < 0.01 || P[1] - limb.hand.r[1] < 0.01 ? flat(hand) : hand)
  // the claws' frame: forward along the hand's level direction, up, and across
  const fl = norm([f[0], 0, f[2]])
  const across = norm(cross(fl, [0, 1, 0]))
  const C = limb.claw
  for (const i of [-1, 0, 1]) {
    const len = C.len * (i === 0 ? 1 : 0.88)
    const root = add(add(P, across, i * C.spread), fl, limb.hand.r[1] * 0.3)
    const cpts = CLAW_CURVE.map(([a, u]): V3 => {
      const q = add(add(root, fl, a * len), [0, 1, 0], u * len)
      return q
    })
    const radii = CLAW_TAPER.map((t) => C.r * t)
    // nothing below the ground
    cpts.forEach((q, j) => (q[1] = Math.max(q[1], radii[j]! + 0.004)))
    out.push(tube(`claw${key}`, cpts, radii, 0.012))
  }
  return out
}

function perezosoParts(shape: PerezosoShape, H: HeadFrame): Parts {
  const body: Part[] = []
  body.push(ellipsoid('pelvis', shape.pelvis.c, shape.pelvis.r, 0))
  body.push(ellipsoid('chest', shape.chest.c, shape.chest.r, 0.12))
  body.push(tube('back', shape.back.pts, shape.back.r, 0.1))
  body.push(tube('neck', shape.neck.pts, shape.neck.r, 0.08))
  const T = shape.tail
  const tailPart = tube('tail', T.pts, T.r, TAIL_K)
  const tail = T.pts.at(-1)![1] - T.r.at(-1)! < 0.01 ? flat(tailPart) : tailPart

  const head: Part[] = []
  const hr = (r: V3): V3 => mul(r, H.k)
  const m = shape.muzzle
  head.push(ellipsoid('cranium', H.hat(CRANIUM.c), hr(CRANIUM.r), CRANIUM.k, H.axes))
  head.push(ellipsoid('face', H.hat(FACE.c), hr(FACE.r), FACE.k, H.axes))
  head.push(ellipsoid('brow', H.hat(BROW.c), hr(BROW.r), BROW.k, H.axes))
  const [mc, mr] = stretch(MUZZLE.c, MUZZLE.r, m)
  head.push(ellipsoid('muzzle', H.hat(mc), hr(mr), MUZZLE.k, H.axes))
  const [nc] = stretch(NOSE_PAD.c, NOSE_PAD.r, m)
  head.push(ellipsoid('nosePad', H.hat(nc), hr(NOSE_PAD.r), NOSE_PAD.k, H.axes))
  const [cc, cr] = stretch(CHIN.c, CHIN.r, m)
  head.push(ellipsoid('chin', H.hat(cc), hr(cr), CHIN.k, H.axes))
  for (const s of [1, -1]) head.push(ellipsoid('cheek', H.hat(side(CHEEK.c, s)), hr(CHEEK.r), CHEEK.k, H.axes))
  head.push(ellipsoid('jowl', H.hat(THROAT.c), hr(THROAT.r), THROAT.k, H.axes))

  const limbs: Part[] = []
  for (const s of [1, -1] as const) {
    const L = s > 0 ? 'L' : 'R'
    limbs.push(...limbParts(shape.arm, s, `A${L}`))
    limbs.push(...limbParts(shape.leg, s, `L${L}`))
  }
  const nosePaint = ellipsoid('nose', H.hat(nc), hr(mul(NOSE_PAD.r, NOSE_PAINT)), 0, H.axes)
  return { body, head, limbs, tail, all: [...body, tail, ...head, ...limbs], nosePaint }
}

/** a part's limb: 'AL', 'AR' (arms), 'LL', 'LR' (legs), or null */
const limbOf = (name: string) => (/^(limb|hand|claw)/.test(name) ? name.slice(-2) : null)
const LIMB_KEYS = ['AL', 'AR', 'LL', 'LR'] as const

/** The plain field: the body, the tail and the head blended in order, each limb unioned with a tiny blend, then
 * blended on. */
function perezosoField(P: Parts): Field {
  const b0 = fieldOf([...P.body, P.tail, ...P.head])
  const limbFields = LIMB_KEYS.map((key) => {
    const list = P.limbs.filter((p) => limbOf(p.name) === key)
    const f = fieldOf(list)
    let c: V3 = [0, 0, 0]
    for (const p of list) c = add(c, p.bc, 1 / list.length)
    const r = Math.max(...list.map((p) => dist3(...p.bc, c) + p.br))
    return { f, c, r }
  })
  return (x, y, z) => {
    const b = b0(x, y, z)
    let l = Infinity
    for (const g of limbFields) {
      if (dist3(x, y, z, g.c) - g.r > Math.min(l, b + LIMB_K)) continue
      l = smin(l, g.f(x, y, z), LIMB_UNION_K)
    }
    return smin(b, l, LIMB_K)
  }
}

// ── paint ───────────────────────────────────────────────────────────────────
const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

const TORSO = new Set(['pelvis', 'chest', 'back'])
const HEAD_NAMES = new Set(['cranium', 'face', 'brow', 'muzzle', 'nosePad', 'chin', 'cheek', 'jowl'])
/** a ring's band: two tile columns (side-plane tiles are TILE_W wide) */
const RING_BAND = 2 * TILE_W
/** a cuff's band along the forearm: two tile rows */
const CUFF_BAND = 2 * TILE_H
/** the dots: radius (≥ 2×2 tiles, or the region grid turns them into crosses), the scatter's cell and the minimum gap */
const DOT = { r: 0.052, cell: 0.16, gap: 0.17 }
/** the algae tint's patch (a few tiles) */
const ALGAE_CELL = 0.045

/** the torso's axis (pelvis → chest centre) and the rings' centres along it (absolute spacing: a longer torso gets more
 * rings, never wider ones) */
function ringsOf(shape: PerezosoShape) {
  const a = shape.pelvis.c
  const b = shape.chest.c
  const span = b[0] - a[0]
  const n = Math.max(2, Math.round(span / 0.28))
  const xs = Array.from({ length: n }, (_, i) => a[0] + span * (0.05 + (0.9 * i) / (n - 1)))
  return xs
}

/** the eye stripes' segments (perezoso space), per eye */
function stripesOf(H: HeadFrame, eyes: EyeSpec[]) {
  return eyes.map((e, i) => {
    const s = i === 0 ? 1 : -1
    const l = H.hlocal(e.p)
    return { a: H.hat(add(l, side(STRIPE.front, s))), b: H.hat(add(l, side(STRIPE.back, s))) }
  })
}

function painter(shape: PerezosoShape, H: HeadFrame, P: Parts, pal: PerezosoColours, field: Field, eyes: EyeSpec[], dots: V3[]) {
  const nose = P.nosePaint
  const noseX = stretch(NOSE_PAD.c, NOSE_PAD.r, shape.muzzle)[0][0]
  const eyeR = 0.058 * shape.eye.scale
  const stripes = stripesOf(H, eyes)
  const rings = ringsOf(shape)
  const arms = [1, -1].map((s) => {
    const [, E, W] = shape.arm.pts.map((p) => side(p, s)) as [V3, V3, V3]
    return { W, up: norm(sub(E, W)) }
  })
  /** the ring band at x along the torso, or null */
  const ringAt = (x: number): Region | null => {
    if (!pal.rings) return null
    for (const c of rings) {
      const d = Math.abs(x - c)
      // the middle band, then the others outward, each RING_BAND wide (the middle one 1.5×)
      if (d < RING_BAND * 0.75) return pal.rings[0]!
      const i = Math.floor((d - RING_BAND * 0.75) / RING_BAND) + 1
      if (i < pal.rings.length) return pal.rings[i]!
    }
    return null
  }
  const coat = (p: V3, jit: number, n: V3): Region => {
    if (pal.dots && dots.some((d) => dist3(...p, d) + jit * 0.15 < DOT.r)) return 'dot'
    if (pal.algae > 0 && n[1] > -0.3) {
      const c = p.map((v) => Math.floor(v / ALGAE_CELL)) as V3
      if (hash(c[0], c[1], c[2], 5) < pal.algae) return 'algae'
    }
    return 'body'
  }
  /** Band layout. `jit` is ±half a tile per region cell, so every free boundary steps. */
  return (name: string, _info: PartInfo, jit: number, p: V3): Region => {
    const [x, y, z] = p
    if (name.startsWith('claw')) return 'claw'
    const limb = limbOf(name)
    if (limb) {
      // the cuffs: rows up the forearm from the wrist, by the forearm's own axis
      if (limb[0] === 'A' && pal.cuffs.length && !name.startsWith('hand')) {
        const A = arms[limb[1] === 'L' ? 0 : 1]!
        const along = dot(sub(p, A.W), A.up) - 0.02
        if (along > 0) {
          const i = Math.floor(along / CUFF_BAND)
          if (i < pal.cuffs.length) return pal.cuffs[i]!
        }
      }
      return coat(p, jit, gradient(field, x, y, z))
    }
    if (HEAD_NAMES.has(name)) {
      const l = H.hlocal(p)
      if (nose.dist(...p) < 0.004 && l[0] > noseX - 0.01) return 'nose'
      // the stripes: round each eye and back toward the ear, by distance to the stripe's own segment
      for (const st of stripes) {
        const { d, t } = segDist(p, st.a, st.b)
        if (d + jit * 0.25 < (eyeR * STRIPE.w + STRIPE.pad * H.k) * (1 - (1 - STRIPE.tail) * t)) return 'stripe'
      }
      const crownAt = l[1] + jit * 0.3 - (CROWN.y + CROWN.slope * l[0] + CROWN.side * l[2] * l[2] + CROWN.vee * Math.abs(l[2]))
      if (crownAt > 0) return 'crown'
      if (l[1] + jit * 0.2 < -0.072 && l[0] < 0.05) return 'throat'
      const d = norm(l)
      if (d[0] + jit * 0.5 > FACE_FWD) return 'face'
      return 'body'
    }
    const n = gradient(field, x, y, z)
    if (name === 'neck') return n[1] + jit * 2 < -0.15 || (n[0] > 0.6 && n[1] < 0.3) ? 'throat' : coat(p, jit, n)
    if (TORSO.has(name)) {
      // the brown throat runs down onto the chest's front
      if (x > shape.chest.c[0] + shape.chest.r[0] * 0.55 && y + jit > shape.chest.c[1] - shape.chest.r[1] * 0.15 && n[0] + jit * 2 > 0.5 && n[1] < 0.35 && Math.abs(z) < shape.chest.r[2] * 0.55) return 'throat'
      if (n[1] > -0.55) {
        const r = ringAt(x + jit * 0.2)
        if (r) return r
      }
    }
    return coat(p, jit, n)
  }
}

function paint(parts: Part[], min: V3, dims: V3, regionOf: ReturnType<typeof painter>): Tiles {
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
          if (dist3(...p, q.bc) - q.br > best) continue
          const d = q.dist(...p)
          if (d < best) {
            best = d
            part = q
          }
        }
        if (!part) continue
        part.info(...p, info)
        const jit = (hash(i, j, k, 1) - 0.5) * TILE_H
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(part.name, info, jit, p))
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

/** The dots' centres: a seeded scatter snapped onto the coat (the torso and the upper limbs), a minimum gap apart,
 * clear of the rings and the underside. */
function scatterDots(shape: PerezosoShape, P: Parts, f: Field, min: V3, max: V3): V3[] {
  const rand = seeded(17)
  const out: V3[] = []
  const rings = ringsOf(shape)
  const near = [...P.body, ...P.limbs.filter((q) => q.name.startsWith('limb'))]
  for (let x = min[0]; x < max[0]; x += DOT.cell)
    for (let y = min[1]; y < max[1]; y += DOT.cell)
      for (let z = min[2]; z < max[2]; z += DOT.cell) {
        const c: V3 = [x + rand() * DOT.cell, y + rand() * DOT.cell, z + rand() * DOT.cell]
        if (Math.abs(f(...c)) > DOT.cell) continue
        let q = c
        for (let it = 0; it < 6; it++) q = add(q, gradient(f, ...q), -f(...q))
        if (Math.abs(f(...q)) > 0.004 || dist3(...q, c) > DOT.cell) continue
        const n = gradient(f, ...q)
        if (n[1] < -0.35 || q[1] < 0.12 * shape.size) continue
        // on the coat: nearest the torso or an upper limb, not the head or a hand
        let best = Infinity
        let name = ''
        for (const part of P.all) {
          const d = part.dist(...q)
          if (d < best) {
            best = d
            name = part.name
          }
        }
        if (!near.some((n2) => n2.name === name)) continue
        if (TORSO.has(name) && rings.some((r) => Math.abs(q[0] - r) < RING_BAND * 2 + DOT.r)) continue
        if (out.some((o) => dist3(...q, o) < DOT.gap)) continue
        out.push(q)
      }
  return out
}

// ── bones ───────────────────────────────────────────────────────────────────
/** root · chest (about the waist) · neck · head · jaw · per limb (arm L, arm R, leg L, leg R) an upper, a lower and an
 * end bone (the hand or foot) · two tail bones */
export const BONES = [
  'root',
  'chest',
  'neck',
  'head',
  'jaw',
  'shL',
  'elL',
  'haL',
  'shR',
  'elR',
  'haR',
  'hipL',
  'kneeL',
  'footL',
  'hipR',
  'kneeR',
  'footR',
  'tail0',
  'tail1',
] as const
export const CHEST_BONE = 1
export const NECK_BONE = 2
export const HEAD_BONE = 3
export const JAW_BONE = 4
/** [upper, lower, end] per limb: arm L, arm R, leg L, leg R */
export const LIMB_BONES: [number, number, number][] = [
  [5, 6, 7],
  [8, 9, 10],
  [11, 12, 13],
  [14, 15, 16],
]
export const TAIL_BONE = 17
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 3, 1, 5, 6, 1, 8, 9, 0, 11, 12, 0, 14, 15, 0, 17]
/** each limb's parent bone (the arms hang from the chest, the legs from the root) */
const LIMB_PARENT = [CHEST_BONE, CHEST_BONE, 0, 0]

/** The mouth: a slab cut right through the muzzle in front of its corners (see face). Head-local. */
const MOUTH_Y = -0.054
/** the smile: the slab's mid-plane rises toward the corners by this at |z| = SLIT.zc */
const SMILE = 0.013
const mouthY = (z: number) => MOUTH_Y + SMILE * Math.min(1.4, (z / SLIT.zc) ** 2)
/**
 * The slab: its half-height in mesher cells (at least 1.5, or the lips fuse into a curtain: the vaca's SLIT_CELLS), its
 * back edge (head-local x) at `back` in the middle, curving forward by `round` at |z| = `zc` (the U the lips make round
 * the muzzle seen from above; its corners are where that curve leaves the surface), its edges rounded by `k`.
 */
const SLIT = { cells: 1.6, back: 0.064, round: 0.03, zc: 0.042, k: 0.006 }
/** the jaw's hinge (head-local): partway along the mouth, a little above the slab, so the front opens and the corners
 * stay shut */
const JAW_HINGE: V3 = [SLIT.back - 0.008, MOUTH_Y + 0.02, 0]
/** the jaw's share of the head's weight: a step across the slab's mid-plane (half-width `ramp` in front of the corners,
 * `rampBack` behind them, where the cheek stretches), fading out behind the corners over `fade` (head-local) */
const JAW = { ramp: 0.003, rampBack: 0.025, fade: [0.02, 0.045] as [number, number] }
/** how far the jaw slides forward per radian it opens (head units) */
const JAW_SLIDE = 0.025

export interface Pivots {
  pivot: V3[]
  /** the jaw bone's rest offset from the head's pivot, slid up by the slab's whole gap so the lips press shut */
  jawRest: V3
  jawSlide: number
  /** where each hand's grip sits (rest, arm L and R): in front of the hooked claws */
  grip: [V3, V3]
  /** the mouth's front middle, and a point further forward along the face (rest) */
  mouth: V3
  mouthFwd: V3
  /** the top of the back (rest), and the shape's size */
  backTop: number
  size: number
  gait: PerezosoShape['gait']
  /** the head's scale (the face close-up frames by it) */
  headK: number
}

export function perezosoPivots(variant: PerezosoVariant): Pivots {
  const shape = SHAPES[variant]
  const H = headFrame(shape)
  const chestPivot: V3 = [(shape.pelvis.c[0] + shape.chest.c[0]) / 2, (shape.pelvis.c[1] + shape.chest.c[1]) / 2, 0]
  const pivot: V3[] = [[0, 0, 0], chestPivot, shape.neck.pts[0], H.hat([-0.06, -0.02, 0]), H.hat(JAW_HINGE)]
  for (const limb of [shape.arm, shape.arm, shape.leg, shape.leg].map((l, i) => ({ l, s: i % 2 === 0 ? 1 : -1 }))) pivot.push(...limb.l.pts.map((p) => side(p, limb.s)))
  const T = shape.tail
  pivot.push(T.pts[0]!, T.pts[1]!)
  const h = (SLIT.cells * shape.mesh) / H.k
  const jawRest = add(sub(pivot[JAW_BONE]!, pivot[HEAD_BONE]!), H.hdir([0, 1, 0]), 2 * h * H.k * 0.92)
  const grip = [1, -1].map((s) => {
    const A = shape.arm
    const W = side(A.pts[2], s)
    const f = norm(side(A.hand.dir, s))
    return add(add(W, f, A.hand.len + A.claw.len * 0.7), [0, 1, 0], A.claw.len * 0.1)
  }) as [V3, V3]
  const backTop = Math.max(shape.back.pts[0][1] + shape.back.r[0], shape.back.pts[1][1] + shape.back.r[1], shape.chest.c[1] + shape.chest.r[1])
  const [mc, mr] = stretch(MUZZLE.c, MUZZLE.r, shape.muzzle)
  return {
    pivot,
    jawRest,
    jawSlide: JAW_SLIDE * H.k,
    grip,
    mouth: H.hat([mc[0] + mr[0] * 0.9, MOUTH_Y, 0]),
    mouthFwd: H.hat([0.3, MOUTH_Y, 0]),
    backTop,
    size: shape.size,
    gait: shape.gait,
    headK: H.k,
  }
}

/** skinning groups: body (shared by root and chest), neck, head, then each limb, then the tail */
const GROUPS = 8
const TAIL_GROUP = 7
const groupOf = (name: string): number => {
  if (TORSO.has(name)) return 0
  if (name === 'neck') return 1
  if (name === 'tail') return TAIL_GROUP
  const limb = limbOf(name)
  if (limb) return 3 + LIMB_KEYS.indexOf(limb as (typeof LIMB_KEYS)[number])
  return 2
}
/** how quickly a vertex's weight falls off with its distance to a group, past the nearest one */
const SKIN_TAU = 0.028

/** Bone weights (all 19) for a rest-pose point; `jawShare` is how much of the head's weight the jaw takes there. */
function skinner(shape: PerezosoShape, parts: Part[], jawShare: (p: V3) => number) {
  const d = new Float64Array(GROUPS)
  const e = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const groups = parts.map((q) => groupOf(q.name))
  const ends = parts.map((q) => /^(hand|claw)/.test(q.name))
  const limbs = [shape.arm, shape.arm, shape.leg, shape.leg].map((L, i) => {
    const s = i % 2 === 0 ? 1 : -1
    const [, E, W] = L.pts.map((p) => side(p, s)) as [V3, V3, V3]
    const S = side(L.pts[0], s)
    return { E, W, upper: norm(sub(E, S)), low: norm(sub(W, E)) }
  })
  // the body's share of the chest bone rises across the waist
  const cx = (shape.pelvis.c[0] + shape.chest.c[0]) / 2
  const ramp = 0.18 * shape.size
  const T = shape.tail
  const t0 = T.pts[0]!
  const t1 = T.pts[1]!
  const tailDir = norm(sub(T.pts.at(-1)!, t0))
  const t1At = dot(sub(t1, t0), tailDir)
  const endD = new Float64Array(4)
  const tubeD = new Float64Array(4)
  return (p: V3): Float64Array => {
    d.fill(Infinity)
    endD.fill(Infinity)
    tubeD.fill(Infinity)
    parts.forEach((q, i) => {
      const g = groups[i]!
      const limb = g >= 3 && g < 7
      if (dist3(...p, q.bc) - q.br > (limb ? (ends[i] ? endD[g - 3]! : tubeD[g - 3]!) : d[g]!)) return
      const dd = q.dist(...p)
      d[g] = Math.min(d[g]!, dd)
      if (limb) {
        if (ends[i]) endD[g - 3] = Math.min(endD[g - 3]!, dd)
        else tubeD[g - 3] = Math.min(tubeD[g - 3]!, dd)
      }
    })
    // only the nearest limb counts (no webs between limbs)
    let limb = 3
    for (let g = 4; g < 7; g++) if (d[g]! < d[limb]!) limb = g
    for (let g = 3; g < 7; g++) if (g !== limb) d[g] = Infinity
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    w.fill(0)
    const chest = smooth(cx - ramp, cx + ramp, p[0])
    w[0] = (e[0]! / sum) * (1 - chest)
    w[CHEST_BONE] = (e[0]! / sum) * chest
    w[NECK_BONE] = e[1]! / sum
    w[HEAD_BONE] = e[2]! / sum
    for (let i = 0; i < 4; i++) {
      const a = e[3 + i]! / sum
      if (a <= 0) continue
      const L = limbs[i]!
      const lower = smooth(-0.04, 0.04, dot(sub(p, L.E), L.upper))
      // the hand: past the wrist along the forearm, or on the hand and claws themselves
      const past = smooth(-0.03, 0.015, dot(sub(p, L.W), L.low))
      const own = smooth(0.012, -0.012, endD[i]! - tubeD[i]!) * smooth(-0.06, -0.02, dot(sub(p, L.W), L.low))
      const hand = Math.max(past, own)
      const [up, low, end] = LIMB_BONES[i]!
      w[up] = a * (1 - lower) * (1 - hand)
      w[low] = a * lower * (1 - hand)
      w[end] = a * hand
    }
    // the tail: its first stretch (and the rump round its root) on the root, then its two bones by its own axis
    const t = e[TAIL_GROUP]! / sum
    if (t > 1e-5) {
      const s = dot(sub(p, t0), tailDir)
      const b1 = smooth(t1At - 0.04, t1At + 0.04, s)
      const own = smooth(-0.02, 0.06, s)
      w[0] = w[0]! + t * (1 - own)
      w[TAIL_BONE] = t * own * (1 - b1)
      w[TAIL_BONE + 1] = t * own * b1
    }
    // the jaw: whatever of the head lies under the mouth's slab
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
/** how deep the eye sits in its socket (× eye scale) and the socket's crater (the rim just proud of it) */
const EYE_SINK = 0.04
/** how much of the face's upward tilt the eye keeps */
const EYE_LEVEL = 0.2
const SOCKET = { out: -0.0045, r: 0.0588, k: 0.009 }
/** the mouth's ink line (tileMaterial's `line`: the amount added to the distance from it; more negative = wider) */
const MOUTH_LINE = { mid: -0.0042, corner: -0.0026 }
/** the upper lip's bead: its radius (head-local), just over the slab */
const LIP = 0.009
/** the mouth's and nostrils' ink: a rose rim, then dark, then near black deepest (drawn flat by the stage) */
export const MOUTH_INK: Ink = [
  { below: 0.0028, color: [0x4e, 0x2a, 0x26] },
  { below: -0.003, color: [0x34, 0x14, 0x1a] },
  { below: -0.014, color: [0x14, 0x06, 0x0a] },
]
/** how fast the slab's walls darken going in from the lips (ink per unit depth under the plain surface) */
const SLIT_INK = 3.5
/** the nostrils: small commas on the nose pad's front, set apart and opening down and out */
const NOSTRIL_AT: V3 = [0.75, -0.15, 0.62]
const NOSTRIL_HEAD: V3 = [0.0065, 0.006, 0.0065]
const NOSTRIL_TAIL: V3 = [0.0048, 0.0045, 0.0048]
const NOSTRIL_CURL = { down: 0.8, at: 0.008 }
const NOSTRIL_SHADE = { dark: 0.45, depth: 0.01 }

/** Eyes, nostrils and mouth, placed on the plain field `f`; `carve` cuts them in, the rest colour and skin them. */
function face(shape: PerezosoShape, H: HeadFrame, f: Field) {
  const S = shape.eye.scale
  const eyes: EyeSpec[] = [1, -1].map((s) => {
    const d = shape.eye.dir
    const hit = hitSurface(f, H.hat([0, shape.eye.y, 0]), H.hdir([d[0], d[1], d[2] * s]))
    // forward and out, level: both seen from the front
    const [a0, a1] = H.axes
    const n = norm(add(add(mul(a0, dot(hit.n, a0)), a1, dot(hit.n, a1) * EYE_LEVEL), [0, 0, 1], hit.n[2]))
    return { p: add(hit.p, n, -EYE_SINK * S), n, up: [0, 1, 0], fwd: H.hdir([1, 0, 0]) }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET.out) * S), r: SOCKET.r * S }))

  // nostrils: on the pad's front, each tail sweeping down and out
  const up = H.hdir([0, 1, 0])
  const [nc] = stretch(NOSE_PAD.c, NOSE_PAD.r, shape.muzzle)
  const nostrils: Part[] = []
  for (const s of [1, -1]) {
    const { p, n } = hitSurface(f, H.hat(nc), H.hdir(norm([NOSTRIL_AT[0], NOSTRIL_AT[1], NOSTRIL_AT[2] * s])))
    const along = norm(tangent(add(mul(up, -NOSTRIL_CURL.down), [0, 0, 0.5 * s]), n))
    const across = cross(n, along)
    nostrils.push(ellipsoid('nostril', add(p, n, 0.003), mul(NOSTRIL_HEAD, H.k), 0, [along, across, n]))
    nostrils.push(ellipsoid('nostril', add(add(p, along, NOSTRIL_CURL.at * H.k), n, 0.002), mul(NOSTRIL_TAIL, H.k), 0, [along, across, n]))
  }

  // the slab: head-local, half-height h (in perezoso units, at least SLIT.cells mesher cells), its mid-plane curling up
  // toward the corners (the smile)
  const h = SLIT.cells * shape.mesh
  const back0 = 0.03 + (SLIT.back - 0.03) * shape.muzzle
  const backAt = (z: number) => back0 + SLIT.round * (z / SLIT.zc) ** 2
  const slit = (p: V3) => {
    const l = H.hlocal(p)
    if (l[0] < back0 - 0.04 || Math.abs(l[1] - MOUTH_Y) > 0.07) return 1
    const dy = Math.abs(l[1] - mouthY(l[2])) * H.k - h
    const behind = (backAt(l[2]) - l[0]) * H.k
    return -smin(-dy, -behind, SLIT.k)
  }
  // the mouth line: where the slab's top leaves the plain surface (the upper lip's edge), by rays across the muzzle at
  // that height (curling up with the smile), kept in front of the corners, smoothed and snapped back
  const top = (z: number) => mouthY(z) + h / H.k
  const rough: V3[] = []
  for (let i = 0; i <= 40; i++) {
    const th = -1.45 + (2.9 * i) / 40
    const dir = H.hdir([Math.cos(th), 0, Math.sin(th)])
    let { p } = hitSurface(f, H.hat([back0 - 0.03, top(0), 0]), dir, 0.6)
    p = hitSurface(f, H.hat([back0 - 0.03, top(H.hlocal(p)[2]), 0]), dir, 0.6).p
    const l = H.hlocal(p)
    if (l[0] > backAt(l[2]) + 0.003) rough.push(p)
  }
  const snap = (p: V3): V3 => {
    let q = p
    for (let it = 0; it < 6; it++) q = add(q, gradient(f, ...q), -f(...q))
    return q
  }
  let line = rough
  for (let pass = 0; pass < 4; pass++)
    line = line.map((p, i) => (i === 0 || i === line.length - 1 ? p : snap(add(mul(p, 0.5), add(line[i - 1]!, line[i + 1]!), 0.25))))
  const normals = line.map((p) => gradient(f, ...p))
  // the upper lip's bead, just over the line, sunk half in
  const bead: V3[] = line.map((p, i) => add(add(p, norm(tangent(up, normals[i]!)), LIP * 0.8 * H.k), normals[i]!, -LIP * 0.45 * H.k))
  const lip = tube('lip', bead, bead.map((_, i) => LIP * H.k * (0.5 + 0.5 * Math.sin((Math.PI * i) / (bead.length - 1)))), 0)
  const mouthC: V3 = mul(
    line.reduce((a, q) => add(a, q), [0, 0, 0] as V3),
    1 / Math.max(1, line.length),
  )
  const mouthR = Math.max(...line.map((q) => Math.hypot(...sub(q, mouthC)))) + 0.03

  /** how much of the head's weight at p the jaw takes: all of it under the slab's mid-plane in front of the corners */
  const jawShare = (p: V3) => {
    const l = H.hlocal(p)
    const back = backAt(l[2])
    const ramp = JAW.ramp + (JAW.rampBack - JAW.ramp) * (1 - smooth(back - 0.02, back + 0.006, l[0]))
    return smooth(-ramp, ramp, mouthY(l[2]) - l[1]) * smooth(back0 - JAW.fade[1], back0 - JAW.fade[0], l[0] - (back - back0))
  }
  /** The mouth's ink line at p (tileMaterial's `line`): the offset to the nearest point of the line along the surface,
   * and its width there (fine at the corners). */
  const lineAt = (p: V3): [number, number, number, number] => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return [0.1, 0, 0, 0]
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
      const u = Math.abs((i + k) / (line.length - 1) - 0.5) * 2
      best = [t[0], t[1], t[2], MOUTH_LINE.mid + (MOUTH_LINE.corner - MOUTH_LINE.mid) * smooth(0.6, 1, u)]
    }
    return best
  }

  const near = (g: Part, p: V3, m: number) => dist3(...p, g.bc) - g.br < m
  const nearest = (list: Part[], p: V3, m: number) => {
    let d = 1
    for (const g of list) if (near(g, p, m)) d = Math.min(d, g.dist(...p))
    return d
  }
  /** the face carved into a field: sockets, the lip bead (added), the slab, the nostrils */
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      const p: V3 = [x, y, z]
      let d = base(x, y, z)
      for (const s of sockets) if (dist3(x, y, z, s.c) < s.r + 0.03) d = -smin(-d, dist3(x, y, z, s.c) - s.r, SOCKET.k)
      if (near(lip, p, 0.02)) d = smin(d, lip.dist(x, y, z), 0.008)
      if (dist3(x, y, z, mouthC) < mouthR + 0.06 * H.k) d = -smin(-d, slit(p), 0.005)
      for (const o of nostrils) if (near(o, p, 0.02)) d = -smin(-d, o.dist(x, y, z), 0.006)
      return d
    }
  /** the nostrils' ink (past a little depth) and the slab's walls (rose at the lips, dark deeper in) */
  const inkAt = (p: V3) => {
    const depth = Math.max(0, -f(...p))
    const o = nearest(nostrils, p, 0.02)
    const nose = o < 0.04 ? o + 0.0028 - 4 * depth : 1
    return slit(p) < 0.008 ? Math.min(nose, 0.004 - SLIT_INK * depth) : nose
  }
  const shadeAt = (p: V3) => {
    if (nearest(nostrils, p, 0.02) > 0.008) return 1
    const k = Math.min(1, Math.max(0, -f(...p) / NOSTRIL_SHADE.depth))
    return 1 - NOSTRIL_SHADE.dark * k * k * (3 - 2 * k)
  }
  const inMouth = (p: V3) => slit(p) < 0.01 || Math.hypot(...sub(p, mouthC)) < mouthR
  const nosePoint = hitSurface(f, H.hat(nc), H.hdir([1, 0, 0])).p
  return { eyes, nosePoint, carve, inkAt, lineAt, shadeAt, jawShare, inMouth }
}

// ── flaps ───────────────────────────────────────────────────────────────────
/** the share of sampled flaps kept per bone (BONES order): a shaggy coat, a little more than usual — the back, the
 * flanks, the neck, the arms and legs, the tail; the crown a few; none on the jaw, the hands or feet */
const FLAP_KEEP = [0.3, 0.3, 0.26, 0.14, 0, 0.3, 0.24, 0, 0.3, 0.24, 0, 0.26, 0.2, 0, 0.26, 0.2, 0, 0.3, 0.3]
/** only where one bone holds this much of the skin (a flap riding one bone floats off skin shared with another) */
const FLAP_SOLE = 0.9
const FLAP_OK: Region[] = ['body', 'algae', 'crown', 'throat', 'band1', 'band2', 'dot']

function bodyFlaps(
  H: HeadFrame,
  pal: PerezosoColours,
  body: THREE.BufferGeometry,
  tiles: Tiles,
  s: OutlineFlapSettings,
  weights: (p: V3) => Float64Array,
  avoid: { p: V3; r: number }[],
  inMouth: (p: V3) => boolean,
): Flap[][] {
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (avoid.some((a) => dist3(...p, a.p) < a.r) || inMouth(p)) return null
      const r = regionAt(tiles, p)
      if (!FLAP_OK.includes(r)) return null
      const w = weights(p)
      const b = dominant(w)
      if (w[b]! < FLAP_SOLE) return null
      // the head: the crown and the shag round the face's sides and back, never the face
      if (b === HEAD_BONE && !(r === 'crown' || H.hlocal(p)[0] < -0.02)) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? pal.colors[r] : null
    },
    // the shag hangs down and back
    (p) => (dominant(weights(p)) === HEAD_BONE ? norm([-1, -0.5, 0]) : norm([-0.5, -1, 0])),
    29,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const b = dominant(weights(f.p))
    if (f.n[1] > 0.6) {
      // the tops: smaller and flatter, so the outline stays soft
      f.scale *= 0.75
      f.lift *= 0.6
    } else if (f.n[1] < -0.5) continue
    out[b]!.push(f)
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Perezoso {
  variant: PerezosoVariant
  palette: PerezosoPalette
  /** the whole body, skinned to BONES; it carries `ink`, `inkLine`, `shade` and `planeBias` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  eyeScale: number
  /** silhouette flaps per bone */
  flaps: Flap[][]
}

function bounds(parts: Part[], pad: number): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, p.bc[i]! - p.br - pad)
      max[i] = Math.max(max[i]!, p.bc[i]! + p.br + pad)
    }
  // nothing reaches below the ground
  min[1] = Math.max(min[1]!, -0.04)
  return { min, max }
}

/** the face's tiles lie on the forward plane (their rows run straight across the brow and muzzle head-on) */
const FACE_BIAS = 0.4

/** `variant`: the shape; `palette`: the colours. `simplify`: null keeps the mesher's full grid (?mesh=full). */
export function buildPerezoso(variant: PerezosoVariant, palette: PerezosoPalette, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Perezoso {
  const shape = SHAPES[variant] ?? SHAPE_A
  const pal = PALETTES[palette] ?? PALETTES.A
  const H = headFrame(shape)
  const P = perezosoParts(shape, H)
  const plain = perezosoField(P)
  const fc = face(shape, H, plain)
  const f = fc.carve(plain)
  const b = bounds(P.all, 0.03)
  const body = surfaceNets(f, b.min, b.max, shape.mesh)
  const weights = skinner(shape, P.all, fc.jawShare)
  const pos = body.attributes.position as THREE.BufferAttribute
  const nrm = body.attributes.normal as THREE.BufferAttribute
  const fwd = H.hdir([1, 0, 0])
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const shade = new Float32Array(pos.count)
  const bias = new Float32Array(pos.count * 3)
  const lock = new Uint8Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    ink[i] = fc.inkAt(p)
    inkLine.set(fc.lineAt(p), i * 4)
    shade[i] = fc.shadeAt(p)
    const w = weights(p)
    const l = H.hlocal(p)
    // the face (in front of the cheeks, under the brow) keeps its tiles on the forward plane
    const facing = nrm.getX(i) * fwd[0] + nrm.getY(i) * fwd[1] + nrm.getZ(i) * fwd[2]
    bias[i * 3] = FACE_BIAS * (w[HEAD_BONE]! + w[JAW_BONE]!) * smooth(0.015, 0.06, l[0]) * (1 - smooth(0.03, 0.05, l[1])) * smooth(0, 0.01, P.nosePaint.dist(...p)) * smooth(0.6, 0.8, facing)
    const line = inkLine.subarray(i * 4, i * 4 + 3)
    lock[i] = ink[i]! < INK_KEEP || Math.hypot(line[0]!, line[1]!, line[2]!) < INK_KEEP ? 1 : 0
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  body.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  addSkin(body, weights)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const dots = pal.dots ? scatterDots(shape, P, plain, b.min, b.max) : []
  const tiles = paint(P.all, b.min, dims, painter(shape, H, P, pal, plain, fc.eyes, dots))
  const avoid = [...fc.eyes.map((e) => ({ p: e.p, r: 0.12 * shape.eye.scale })), { p: fc.nosePoint, r: 0.1 * H.k }]
  const flaps = bodyFlaps(H, pal, body, tiles, flapSettings, weights, avoid, fc.inMouth)
  const cell = shape.mesh / SHAPE_A.mesh
  return {
    variant,
    palette,
    body: simplify ? simplifyMesh(body, { ...simplify, error: simplify.error * cell }, lock) : body,
    tiles,
    eyes: fc.eyes,
    eyeScale: shape.eye.scale,
    flaps,
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
/** one limb's bones: the upper's, the lower's and the end's rotations (Euler XYZ, rest-space axes) */
export interface LimbPose {
  up: V3
  low: V3
  end: V3
}
export interface PerezosoPose {
  /** whole-body bob (model units) and breath (a small swell of the chest) */
  bob: number
  breath: number
  /** the whole body's turn (Euler XYZ about the origin) and shift */
  root: V3
  lift: V3
  /** the chest about the waist (Euler XYZ: x a roll; y a turn; z the pitch, + = the front up) */
  chest: V3
  /** the neck (Euler: x a roll, y a turn, z a raise) */
  neck: V3
  /** head nod (rad, + = up), turn (+ = toward its left) and roll */
  nod: number
  headYaw: number
  headRoll: number
  /** the jaw: open (rad, + = the lower lip drops) */
  jaw: number
  /** arm L, arm R, leg L, leg R */
  limbs: [LimbPose, LimbPose, LimbPose, LimbPose]
  /** the tail's two bones (about z, + = up) */
  tail: [number, number]
}

const ZERO: V3 = [0, 0, 0]
const still = (): LimbPose => ({ up: ZERO, low: ZERO, end: ZERO })

/** The blinks: every 3–4 s at uneven gaps with the odd double blink, over one BLINK_PERIOD (s, repeating); each closes
 * in `close` s, holds `hold` s, opens in `open` s (a sloth's blink is slow: down 0.14 s, up 0.3 s). */
const BLINKS = [1.4, 5.2, 8.6, 9.1, 12.4]
const BLINK_PERIOD = 15
const BLINK = { close: 0.14, hold: 0.1, open: 0.3 }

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

/** Resting on all four, as built. */
export function frozenPose(headYaw = 0): PerezosoPose {
  return {
    bob: 0,
    breath: 1,
    root: ZERO,
    lift: ZERO,
    chest: ZERO,
    neck: ZERO,
    nod: 0,
    headYaw,
    headRoll: 0,
    jaw: 0,
    limbs: [still(), still(), still(), still()],
    tail: [0, 0],
  }
}

/** How much of each motion (1 = as designed, 0 = still) and the rate (× the clip's). */
export interface PerezosoAmount {
  arms: number
  legs: number
  head: number
  jaw: number
  bob: number
  rate: number
}
export const AMOUNT: PerezosoAmount = { arms: 1, legs: 1, head: 1, jaw: 1, bob: 1, rate: 1 }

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

// ── forward and inverse kinematics (rest space) ─────────────────────────────
const fkRigs = new WeakMap<Pivots, THREE.Bone[]>()
/** A skeleton of our own for a pivot set (never drawn), to find where a pose puts things. */
function fkBones(pv: Pivots) {
  let bones = fkRigs.get(pv)
  if (!bones) {
    const b = BONES.map(() => new THREE.Bone())
    b.forEach((bone, i) => {
      const parent = BONE_PARENT[i]!
      const p = pv.pivot[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : pv.pivot[parent]!
      bone.position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2])
      if (parent >= 0) b[parent]!.add(bone)
    })
    fkRigs.set(pv, b)
    bones = b
  }
  return bones
}
/** the bones posed (world = perezoso space) */
function fk(pv: Pivots, pose: PerezosoPose) {
  const bones = fkBones(pv)
  applyPose(bones, pose, pv)
  bones[0]!.updateMatrixWorld(true)
  return bones
}
/** a rest-space point riding bone b, posed */
export const posedAt = (pv: Pivots, bones: THREE.Bone[], b: number, p: V3) => {
  const q = pv.pivot[b]!
  return new THREE.Vector3(p[0] - q[0], p[1] - q[1], p[2] - q[2]).applyMatrix4(bones[b]!.matrixWorld)
}
/** where a pose puts the mouth's front (perezoso space): the face close-up aims at it */
export function mouthAt(pv: Pivots, pose: PerezosoPose): V3 {
  const bones = fk(pv, pose)
  return posedAt(pv, bones, HEAD_BONE, pv.mouth).toArray() as V3
}
/** a bone's rest frame (rest space → perezoso space) in the posed skeleton */
const restFrame = (pv: Pivots, bones: THREE.Bone[], b: number) => {
  const q = pv.pivot[b]!
  return bones[b]!.matrixWorld.clone().multiply(new THREE.Matrix4().makeTranslation(-q[0], -q[1], -q[2]))
}
const eul = (q: THREE.Quaternion): V3 => {
  const e = new THREE.Euler().setFromQuaternion(q, 'XYZ')
  return [e.x, e.y, e.z]
}

/**
 * Two-bone IK for limb i in its parent's rest frame: the upper's and the lower's rotations that put the end joint at
 * `target`, bending toward `pole`; the end bone turned so it holds `endRot` (in the parent's rest frame), or kept on
 * the lower bone.
 */
function reach(pv: Pivots, i: number, target: THREE.Vector3, pole: THREE.Vector3, endRot: THREE.Quaternion | null): LimbPose {
  const [up, low, end] = LIMB_BONES[i]!
  const S = new THREE.Vector3(...pv.pivot[up]!)
  const E0 = new THREE.Vector3(...pv.pivot[low]!)
  const F0 = new THREE.Vector3(...pv.pivot[end]!)
  const a = E0.distanceTo(S)
  const b = F0.distanceTo(E0)
  const dir = target.clone().sub(S)
  const d = THREE.MathUtils.clamp(dir.length(), Math.abs(a - b) + 1e-3, a + b - 1e-3)
  dir.normalize()
  const cosA = (a * a + d * d - b * b) / (2 * a * d)
  const perp = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize()
  const E = S.clone().addScaledVector(dir, a * cosA).addScaledVector(perp, a * Math.sqrt(Math.max(0, 1 - cosA * cosA)))
  const F = S.clone().addScaledVector(dir, d)
  const q1 = new THREE.Quaternion().setFromUnitVectors(E0.clone().sub(S).normalize(), E.clone().sub(S).normalize())
  const lowNow = F0.clone().sub(E0).applyQuaternion(q1).normalize()
  const q12 = new THREE.Quaternion().setFromUnitVectors(lowNow, F.clone().sub(E).normalize()).multiply(q1)
  const q2 = q1.clone().invert().multiply(q12)
  const q3 = endRot ? q12.clone().invert().multiply(endRot) : new THREE.Quaternion()
  return { up: eul(q1), low: eul(q2), end: eul(q3) }
}

/** blends two limb poses (per Euler angle; they stay near each other where this is used) */
const mixLimb = (p: LimbPose, q: LimbPose, k: number): LimbPose => {
  const m = (a: V3, b: V3): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
  return { up: m(p.up, q.up), low: m(p.low, q.low), end: m(p.end, q.end) }
}

/**
 * Puts limbs' end joints at world (perezoso-space) targets for a pose whose body is already set: one FK pass for the
 * parents' frames, then two-bone IK per limb. `hold` turns an end bone to a world rotation (a planted hand keeps its
 * rest turn on the ground), else it follows the lower bone.
 */
function solveLimbs(pv: Pivots, pose: PerezosoPose, goals: ({ at: THREE.Vector3; pole: V3; hold: THREE.Quaternion | null } | null)[]) {
  const bones = fk(pv, pose)
  const frames = [restFrame(pv, bones, CHEST_BONE), restFrame(pv, bones, 0)]
  goals.forEach((g, i) => {
    if (!g) return
    const M = frames[LIMB_PARENT[i] === 0 ? 1 : 0]!
    const inv = M.clone().invert()
    const q = new THREE.Quaternion().setFromRotationMatrix(M)
    const target = g.at.clone().applyMatrix4(inv)
    const s = i % 2 === 0 ? 1 : -1
    const pole = new THREE.Vector3(g.pole[0], g.pole[1], g.pole[2] * s).applyQuaternion(q.clone().invert())
    const hold = g.hold ? q.clone().invert().multiply(g.hold) : null
    pose.limbs[i] = reach(pv, i, target, pole, hold)
  })
}

/** the rest end joint (wrist or ankle) of limb i */
const endRest = (pv: Pivots, i: number) => new THREE.Vector3(...pv.pivot[LIMB_BONES[i]![2]]!)

// ── the clips ───────────────────────────────────────────────────────────────
/** one crawl cycle (s): slow */
const CRAWL = 4.6
/** each limb's phase in the cycle (arm L, arm R, leg L, leg R): a lateral sequence, left hind then left fore, a little
 * apart, then the right */
const CRAWL_PHASE = [0, 0.5, 0.62, 0.12]
/** how much of the cycle a limb swings (the rest it is planted, dragging) */
const SWING = { arm: 0.34, leg: 0.28 }

/**
 * The crawl (ground-side.jpg): each long arm in turn reaches far ahead, lifted and swung slowly, hooks its claws in,
 * and drags the low body forward (the hand sliding back under the shoulder on the spot); the short legs push behind;
 * the chest rolls toward the pulling arm and the head sways slowly, looking ahead, the elbows sprawled out and up.
 */
export function walkPose(t: number, headYaw: number, a: PerezosoAmount, pv: Pivots): PerezosoPose {
  const ph = (t * a.rate) / CRAWL
  const G = pv.gait
  const pose = frozenPose(headYaw)
  const pull = Math.sin(2 * Math.PI * (ph - 0.1))
  pose.bob = a.bob * (-0.012 - 0.008 * Math.cos(4 * Math.PI * ph)) * pv.size
  pose.breath = 1 + 0.008 * Math.sin((2 * Math.PI * t) / 3.6)
  pose.chest = [a.bob * 0.06 * pull, a.arms * 0.05 * pull, a.bob * 0.02 * Math.cos(4 * Math.PI * ph)]
  pose.neck = [0, 0, a.head * -0.05]
  pose.nod = a.head * (0.04 + 0.03 * Math.sin(4 * Math.PI * ph + 0.6))
  pose.headYaw = headYaw + a.head * 0.18 * Math.sin(2 * Math.PI * ph + 0.8)
  pose.headRoll = -a.head * 0.05 * pull
  const goals = [0, 1, 2, 3].map((i) => {
    const arm = i < 2
    const sw = arm ? SWING.arm : SWING.leg
    const u = (((ph + CRAWL_PHASE[i]!) % 1) + 1) % 1
    const span = (arm ? G.arm * a.arms : G.leg * a.legs) * pv.size
    const back = -0.3 * span
    const front = 0.7 * span
    let dx: number
    let lift = 0
    if (u < sw) {
      const k = smooth(0, 1, u / sw)
      dx = back + (front - back) * k
      lift = Math.sin(Math.PI * (u / sw)) * G.lift * pv.size * (arm ? a.arms : a.legs)
    } else dx = front + (back - front) * ((u - sw) / (1 - sw))
    const at = endRest(pv, i).add(new THREE.Vector3(dx, lift, 0))
    // planted: the hand keeps its rest turn on the ground; swinging, its claws lift and hook back down
    const curl = u < sw ? Math.sin(Math.PI * (u / sw)) * 0.5 : 0
    return { at, pole: arm ? G.armPole : G.legPole, hold: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), curl) }
  })
  solveLimbs(pv, pose, goals)
  pose.tail = [0.08 * Math.sin(2 * Math.PI * ph), 0.05 * Math.sin(2 * Math.PI * ph - 0.6)]
  return pose
}

/** one idle cycle (s) */
export const IDLE = 15
/**
 * Resting: a slow head turn one way, held, then the other (a sloth turns its head far); a slow scratch of the right
 * flank with the right claws, three rakes; a yawn (the head tips up, the jaw drops wide, held, closes slowly).
 */
export function idlePose(t: number, headYaw: number, a: PerezosoAmount, pv: Pivots): PerezosoPose {
  const u = (t * a.rate) % IDLE
  const pose = frozenPose(headYaw)
  const breath = Math.sin((2 * Math.PI * t) / 4)
  pose.bob = a.bob * -0.004 * (1 - breath) * pv.size
  pose.breath = 1 + a.bob * 0.014 * breath
  const turn = keyed(
    [
      [0, 0],
      [1.0, 0],
      [2.6, 0.95],
      [4.4, 0.95],
      [6.0, -0.7],
      [7.6, -0.7],
      [8.8, 0],
    ],
    u,
  )
  // the yawn
  const yawn = keyed(
    [
      [10.2, 0],
      [11.0, 0.4],
      [11.5, 1],
      [12.7, 1],
      [13.9, 0],
    ],
    u,
  )
  pose.headYaw = headYaw * (1 - Math.abs(turn)) + a.head * turn
  pose.neck = [0, 0, a.head * (0.03 * breath + 0.12 * yawn)]
  pose.nod = a.head * (0.25 * yawn + 0.05 * Math.sin((2 * Math.PI * u) / 7))
  pose.headRoll = a.head * 0.08 * turn
  pose.jaw = a.jaw * 0.62 * yawn
  // the scratch: the right arm lifts to the flank and rakes down three times
  const sc = keyed(
    [
      [3.2, 0],
      [4.4, 1],
      [8.0, 1],
      [9.2, 0],
    ],
    u,
  )
  if (sc > 0) {
    const s = pv.size
    const rest = endRest(pv, 1)
    const rake = 0.5 - 0.5 * Math.cos(2 * Math.PI * Math.max(0, u - 4.4) / 1.2)
    const flank = new THREE.Vector3(pv.pivot[CHEST_BONE]![0] + 0.08 * s, pv.backTop * 0.62 + 0.05 * s * (1 - rake), rest.z * 0.95)
    const at = rest.clone().lerp(flank, sc)
    const goals = [null, { at, pole: pv.gait.armPole, hold: null }, null, null]
    const lp = frozenPose(headYaw)
    solveLimbs(pv, lp, goals)
    pose.limbs[1] = mixLimb(still(), lp.limbs[1], sc)
    pose.limbs[1].end = [0, 0, -0.5 * sc * a.arms]
    pose.chest = [-0.06 * sc, 0, 0.04 * sc]
  }
  pose.tail = [0.04 * Math.sin((2 * Math.PI * t) / 5), 0]
  return pose
}

/** one eat (s): look up, reach the leaf, hook it, pull it to the mouth, bite, chew, let go */
export const EAT = 13
export const EAT_T = { up: 1.2, reach: 2.8, hook: 3.3, pull: 5.0, open: 4.4, bite: 5.4, chew: 8.6, bite2: 9.4, release: 10.4, down: 12.4 }
/** how wide the jaw opens: the bite, and chewing */
const JAW_OPEN = { bite: 0.5, chew: 0.14 }

/** the eat clip's leaf (rest space): above and in front of the head, on the right */
export function leafAt(pv: Pivots): V3 {
  const s = pv.size
  const m = pv.mouth
  return [m[0] + 0.1 * s, m[1] + 0.32 * s, -0.12 * s]
}
/** the leaf's radius (its cluster) */
export const leafR = (pv: Pivots) => 0.05 * pv.size

/** how the eat clip goes at time u (s, one cycle): the arm's reach (0 rest … 1 at the leaf), its pull (0 at the leaf …
 * 1 at the mouth), the sit-up and the jaw */
function eatPhases(u: number) {
  const T = EAT_T
  const raise = keyed(
    [
      [0, 0],
      [T.up, 1],
      [T.release + 0.6, 1],
      [T.down, 0],
    ],
    u,
  )
  const reachK = keyed(
    [
      [T.up - 0.4, 0],
      [T.reach, 1],
      [T.release, 1],
      [T.down - 0.4, 0],
    ],
    u,
  )
  const pull = keyed(
    [
      [T.hook, 0],
      [T.pull, 1],
      [T.release - 0.5, 1],
      [T.release, 0],
    ],
    u,
  )
  const hook = keyed(
    [
      [T.reach - 0.2, 0],
      [T.hook, 1],
      [T.release, 1],
      [T.release + 0.4, 0],
    ],
    u,
  )
  const open =
    keyed(
      [
        [T.open, 0],
        [T.pull, 1],
        [T.bite, 1],
        [T.bite + 0.25, 0],
      ],
      u,
    ) +
    keyed(
      [
        [T.chew, 0],
        [T.chew + 0.4, 0.8],
        [T.bite2, 0.8],
        [T.bite2 + 0.25, 0],
      ],
      u,
    )
  const chewing = (from: number, to: number) => {
    const on = smooth(from, from + 0.3, u) * (1 - smooth(to - 0.3, to, u))
    return on * (0.5 - 0.5 * Math.cos(2 * Math.PI * 0.55 * (u - from)))
  }
  const chew = chewing(T.bite + 0.3, T.chew) + chewing(T.bite2 + 0.3, T.release + 1.6)
  return { raise, reachK, pull, hook, open, chew }
}

/** whether the leaf is held in the right hand at time u (s, one cycle) */
export const leafHeld = (u: number) => u > EAT_T.hook && u < EAT_T.release

/**
 * Eating (eating-claw.jpg): the sloth sits up a little and looks up at a paper leaf hanging above; the right arm
 * reaches up slowly, the claws hook the leaf's twig and pull it down to the mouth; the mouth opens wide, bites, chews
 * slowly; another bite; the claws let go (the twig springs back) and it settles down again.
 */
export function eatPose(t: number, headYaw: number, a: PerezosoAmount, pv: Pivots): PerezosoPose {
  const u = (t * a.rate) % EAT
  const E = eatPhases(u)
  const pose = frozenPose(headYaw * (1 - E.raise))
  const breath = Math.sin((2 * Math.PI * t) / 4)
  pose.bob = a.bob * -0.004 * (1 - breath) * pv.size
  pose.breath = 1 + a.bob * 0.012 * breath
  // sitting up a little, the head up at the leaf, then down to the leaf at the mouth
  pose.chest = [0.04 * E.raise, -0.06 * E.raise, 0.2 * E.raise]
  pose.neck = [0, 0, a.head * (0.16 * E.raise - 0.1 * E.pull)]
  pose.nod = a.head * (0.32 * E.raise * (1 - E.pull) - 0.08 * E.pull)
  pose.headYaw += a.head * -0.12 * E.raise * (1 - E.pull)
  pose.jaw = a.jaw * (JAW_OPEN.bite * Math.min(1, E.open) + JAW_OPEN.chew * E.chew)
  if (E.reachK > 0) {
    // where the grip must be: at the leaf, then pulled to just in front of the open mouth
    const bones = fk(pv, pose)
    const mouth = posedAt(pv, bones, HEAD_BONE, pv.mouth)
    const ahead = posedAt(pv, bones, HEAD_BONE, pv.mouthFwd).sub(mouth).normalize()
    // (a little to the right of the lips and under them, so the open mouth shows beside it)
    const atMouth = mouth.clone().addScaledVector(ahead, leafR(pv) * 0.8).add(new THREE.Vector3(0, -0.02 * pv.size, -0.05 * pv.size))
    const goalGrip = new THREE.Vector3(...leafAt(pv)).lerp(atMouth, E.pull)
    // IK on the wrist, corrected so the grip (in front of the claws) lands on the goal
    const restGrip = new THREE.Vector3(...pv.grip[1])
    let wrist = goalGrip.clone().sub(restGrip.clone().sub(endRest(pv, 1)))
    const hookRot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -0.7 * E.hook)
    let lp = pose
    for (let it = 0; it < 3; it++) {
      lp = { ...pose, limbs: [...pose.limbs] }
      solveLimbs(pv, lp, [null, { at: wrist, pole: [-0.4, -0.7, -0.5], hold: null }, null, null])
      lp.limbs[1].end = eul(hookRot)
      const b2 = fk(pv, lp)
      const got = posedAt(pv, b2, LIMB_BONES[1]![2], pv.grip[1])
      wrist = wrist.add(goalGrip.clone().sub(got))
    }
    pose.limbs[1] = mixLimb(still(), lp.limbs[1], smooth(0, 0.25, E.reachK))
    pose.limbs[1].end = eul(hookRot)
  }
  return pose
}

/** one hang cycle (s) */
export const HANG = 12

/** the hang's branch: its middle (rest space; it runs along the body, x) and its radius */
export function branchOf(pv: Pivots): { at: V3; r: number } {
  return { at: [pv.pivot[CHEST_BONE]![0], pv.backTop + 0.22 * pv.size, 0], r: 0.035 * pv.size }
}

/**
 * The hang (hanging.jpg): upside down under a paper branch by all four claws, swaying slowly, the head rolled over to
 * look the right way up and turning about; halfway, one arm lets go and reaches a little further along.
 */
export function hangPose(t: number, headYaw: number, a: PerezosoAmount, pv: Pivots): PerezosoPose {
  const u = (t * a.rate) % HANG
  const pose = frozenPose(headYaw)
  const br = branchOf(pv)
  const s = pv.size
  pose.breath = 1 + 0.012 * Math.sin((2 * Math.PI * t) / 4)
  // hanging: rolled over about the branch, the body's ground plane on the branch line
  const sway = a.bob * 0.14 * Math.sin((2 * Math.PI * t) / 5.2)
  pose.root = [Math.PI + sway, 0, 0]
  pose.lift = [0, br.at[1] + br.r * 0.4, 0]
  pose.bob = 0
  // the head rolled over to look the right way up, turning slowly to look about
  pose.neck = [a.head * 0.9, 0, a.head * -0.15]
  pose.headRoll = a.head * 1.9
  pose.nod = a.head * 0.12 * Math.sin((2 * Math.PI * t) / 6.5)
  pose.headYaw = a.head * (-0.35 + 0.35 * Math.sin((2 * Math.PI * t) / 8))
  // the step: the left arm lets go, reaches along the branch and hooks on again
  const step = keyed(
    [
      [5, 0],
      [6.5, 1],
      [8.5, 1],
      [10, 0],
    ],
    u,
  )
  const swingUp = Math.sin(Math.PI * smooth(5, 6.5, u)) + Math.sin(Math.PI * smooth(8.5, 10, u))
  const flipped = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI + sway, 0, 0))
  const goals = [0, 1, 2, 3].map((i) => {
    const arm = i < 2
    const rest = endRest(pv, i)
    const along = arm ? 0.12 * s + (i === 0 ? 0.14 * s * step * a.arms : 0) : -0.06 * s
    const off = (i % 2 === 0 ? -1 : 1) * 0.035 * s
    const drop = i === 0 ? 0.1 * s * swingUp * a.arms : 0
    const at = new THREE.Vector3(rest.x + along, br.at[1] + br.r * 0.6 - drop, off)
    return { at, pole: arm ? ([0.3, -0.2, 0.9] as V3) : ([-0.3, -0.2, 0.9] as V3), hold: flipped }
  })
  solveLimbs(pv, pose, goals)
  return pose
}

/** Sets the rig's bones (in BONES order) to a pose. */
export function applyPose(bones: THREE.Bone[], pose: PerezosoPose, pv: Pivots) {
  const root = bones[0]!
  root.position.set(pose.lift[0], pose.lift[1] + pose.bob, pose.lift[2])
  root.rotation.set(pose.root[0], pose.root[1], pose.root[2])
  const chest = bones[CHEST_BONE]!
  chest.rotation.set(pose.chest[0], pose.chest[1], pose.chest[2])
  chest.scale.set(1 + (pose.breath - 1) * 0.5, pose.breath, 1 + (pose.breath - 1))
  bones[NECK_BONE]!.rotation.set(pose.neck[0], pose.neck[1], pose.neck[2], 'YZX')
  bones[HEAD_BONE]!.rotation.set(pose.headRoll, -pose.headYaw, pose.nod, 'YZX')
  // − about z drops the lower lip; the jaw slides forward a little as it opens, so the chin drops down and ahead
  bones[JAW_BONE]!.position.set(pv.jawRest[0] + pv.jawSlide * pose.jaw, pv.jawRest[1], pv.jawRest[2])
  bones[JAW_BONE]!.rotation.set(0, 0, -pose.jaw)
  for (let i = 0; i < 4; i++) {
    const [up, low, end] = LIMB_BONES[i]!
    const p = pose.limbs[i]!
    bones[up]!.rotation.set(...p.up)
    bones[low]!.rotation.set(...p.low)
    bones[end]!.rotation.set(...p.end)
  }
  bones[TAIL_BONE]!.rotation.set(0, 0, pose.tail[0])
  bones[TAIL_BONE + 1]!.rotation.set(0, 0, pose.tail[1])
}
