// PROTOTYPE — la rata, the piñata rat of the garden (a full piñata animal of its own: the cascabel's little prop rat
// in ../cascabel/rata.ts is a different thing, and every export here is named so it never clashes with it), built
// procedurally once, then posed by bones. Built from the ardilla (its rodent head: the slit mouth through the muzzle,
// the jaw pressed shut at rest, the upper incisors seated behind the lip; its hind-leg IK from a toe target and its
// arm IK), turned onto all fours for the rats, with a long naked tail on an 8-bone chain.
// From the photos (docs/reference/animals/rata): the brown rat (Rattus norvegicus) a long low pear body, the rump
// heavier and highest, a pointed tapering snout with a blunt pink nose, round thin ears standing up behind the eyes,
// short legs (small fingered fore paws, longer hind feet), and a naked ringed tail about the body's length, thick at
// the root; Merriam's kangaroo rat (Dipodomys merriami) a compact round body on huge folded hind legs and long hind
// feet, tiny fore limbs under the chin, a big head with huge eyes, and a tail longer than the body ending in a tuft.
//   variant — the six kept pairings (the user's picks, the `variant` build argument, one bake each): a body, then the
//             colours it wears (BA, BB, BC, CA, CB, CC). The two bodies share the rig, clips and panel:
//             B  Ratita — a toy rat: a round chubby body, a big round head with big round ears and eyes, a short
//                snout, short legs, a shorter fat tail, a sparse outline of flaps;
//             C  Rata canguro — Merriam's kangaroo rat: the body held up at ~45° on huge folded hind legs and long
//                feet, tiny arms tucked under the chin, a big head with huge eyes, a very long tail with a tuft (crepe
//                flecos); its way of moving is a two-footed hop.
//   colours — every marking laid on the parts' own axes so it fits either body: A agouti grey-brown with a pale
//             belly; B a fancy rat (white, a lilac hood over the head and shoulders and a lilac stripe down the back);
//             C a fiesta kangaroo rat (sandy tangerine, a white belly, a turquoise and fuchsia stripe along the hip, a
//             marigold tail tuft). Pink bare parts in all: nose, ear insides, paws, the tail ringed every two tile rows.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): the hips (the haunch), a belly and a chest along a torso
//             tube, a short neck, the head (cranium, cheeks, a tapering face to a blunt muzzle with a pink nose pad),
//             round thin cupped ears, the fore legs (a tapered arm to a small paw with four claws), each hind leg one
//             piece (the thigh bulging off the hip, the shin, a long flat foot), and the tail along a smoothed spine.
//             Everything is cut flat at the ground. Rata space: +x forward (the nose), +y up (the ground is y = 0),
//             +z the rat's left; world units (the fox's), built at its real size, so tiles stay the fox's.
//   skin    — 25 bones (root at the hips, spine, neck, head, jaw, both ears, upper arm and forearm per side, thigh,
//             shin and foot per side, an 8-bone tail chain); softmax weights over part groups, the nearest leg only;
//             the legs posed by two-bone IK from a toe target, the fore legs by IK to a paw target (on the ground for
//             the rats' scurry, at the mouth to eat).
//   face    — small dark eyes in sockets, comma nostrils on the pink nose pad, the split upper lip, the mouth's slit
//             with the lower jaw on its own bone (dark inside, see-through when open), cream-orange incisors upper
//             and lower (pieces on the head and the jaw, seated behind the lips), whiskers as thin paper cards.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** Paper tile size — the fox's paper (a smaller animal gets fewer tiles, never smaller ones). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size: a small animal (the ardilla's 0.005 on a smaller head, the murciélago's 0.007), fine enough that
 * the face's lips and slit, the thin fore legs and the tail's tip hold. */
const MESH_H = 0.0065
/** The body's simplification: about half a mesher cell, the normals weighed 3; only the mouth's slit and lips, the
 * nostrils and the nose pad's edge are pinned (see lock in buildRataPinata). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.0032, weights: { normal: 3, planeBias: 4, ink: 3 } }

/** The kept variants (the user's picks): a body (B the toy, C the kangaroo rat), then the colours it wears (A agouti,
 * B the lilac-hooded fancy rat, C fiesta) — one build argument, one bake each. */
export const RATA_VARIANTS = ['BA', 'BB', 'BC', 'CA', 'CB', 'CC'] as const
export type RataVariant = (typeof RATA_VARIANTS)[number]
export type RataShape = 'B' | 'C'
type RataColours = 'A' | 'B' | 'C'
export const rataShapeOf = (v: RataVariant) => v[0] as RataShape
const coloursOf = (v: RataVariant) => v[1] as RataColours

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

// ── the shape ────────────────────────────────────────────────────────────────
/** [x, y, radius] */
type N3 = [number, number, number]
/** how the body carries itself: on all fours (the rats: the fore legs walk, the scurry) or up on the hind legs (the
 * kangaroo rat: the arms tucked, the hop) */
export type RataPlan = 'quad' | 'hop'
interface Shape {
  plan: RataPlan
  /** the torso's spine [x, y, r] from the pelvis to the shoulders (level on all fours, ~45° up for the kangaroo rat) */
  torso: N3[]
  /** the masses (centre, radii): the hips (the haunch, world axes), the belly and the chest (along the torso's axis,
   * across it, side to side) */
  hips: { c: V3; r: V3 }
  belly: { c: V3; r: V3 }
  chest: { c: V3; r: V3 }
  /** the short neck's spine [x, y, r] from the shoulders to the back of the head */
  neck: N3[]
  /** the head's centre (the cranium), pitch (+ = nose up), size (× the head-local numbers) and the face's stretch past
   * the stop (the snout's length) */
  head: V3
  pitch: number
  headK: number
  face: number
  /** the eyes' scale (EyeStyle.scale) and the ears' length (× the head's length) */
  eye: number
  ear: number
  /** the fore leg: shoulder → elbow → wrist (left side, z > 0), their radii, and the paw's direction off the wrist
   * (flat forward on the ground for the rats, curled down under the chin for the kangaroo rat) */
  arm: { pts: V3[]; r: number[]; paw: V3 }
  /** the hind leg (left side): the hip joint, the knee, the ankle; the thigh (centre offset from the hip, radii); the
   * shin's radii at the knee and the ankle; the foot: heel and toe x (world), its radii at the heel, the ball and the
   * toe, and its flattening */
  hip: V3
  knee: V3
  ankle: V3
  thigh: { at: V3; r: V3 }
  shin: [number, number]
  foot: { heel: number; toe: number; r: [number, number, number]; flat: number }
  /** the tail's control points [x, y, r] from its root in the rump (a smooth curve is run through them), its
   * flattening (1 = round) and how far its far end swings to the rat's left (z), so it lies in a gentle curve */
  tail: N3[]
  tailFlat: number
  tailLean: number
  /** the outline flaps kept on the back and haunches (0 = none) */
  fringe: number
  /** the tail's tuft (from this fraction of its length) and its flaps (crepe flecos), or null */
  tuft: { from: number; keep: number; scale: number } | null
  /** the whiskers' length (world) */
  whisker: number
}

/** B — a toy rat: nose to rump ≈ 0.85, a round chubby body, a big round head (headK 0.62) with big round ears and
 * big eyes, a short snout, short legs, a shorter fat tail curling up at its end, a sparse outline of flaps */
const SHAPE_B: Shape = {
  plan: 'quad',
  torso: [
    [-0.15, 0.25, 0.15],
    [-0.03, 0.245, 0.165],
    [0.08, 0.245, 0.135],
  ],
  hips: { c: [-0.13, 0.25, 0], r: [0.2, 0.2, 0.19] },
  belly: { c: [-0.03, 0.23, 0], r: [0.17, 0.17, 0.185] },
  chest: { c: [0.08, 0.25, 0], r: [0.13, 0.145, 0.145] },
  neck: [
    [0.1, 0.27, 0.115],
    [0.15, 0.3, 0.105],
    [0.18, 0.325, 0.1],
  ],
  head: [0.25, 0.375, 0],
  pitch: -0.06,
  headK: 0.63,
  face: 0.52,
  eye: 0.54,
  ear: 0.42,
  arm: {
    pts: [
      [0.08, 0.21, 0.085],
      [0.05, 0.12, 0.1],
      [0.145, 0.04, 0.098],
    ],
    r: [0.052, 0.038, 0.027],
    paw: [1, -0.3, 0],
  },
  hip: [-0.13, 0.2, 0.11],
  knee: [-0.04, 0.125, 0.14],
  ankle: [-0.18, 0.044, 0.125],
  thigh: { at: [0.02, -0.005, 0.03], r: [0.14, 0.12, 0.08] },
  shin: [0.05, 0.032],
  foot: { heel: -0.215, toe: -0.025, r: [0.033, 0.032, 0.026], flat: 0.8 },
  tail: [
    [-0.31, 0.23, 0.056],
    [-0.41, 0.17, 0.05],
    [-0.5, 0.11, 0.043],
    [-0.59, 0.078, 0.036],
    [-0.68, 0.08, 0.03],
    [-0.75, 0.105, 0.025],
    [-0.79, 0.14, 0.02],
  ],
  tailFlat: 1,
  tailLean: 0.1,
  fringe: 0.1,
  tuft: null,
  whisker: 0.15,
}

/** C — Merriam's kangaroo rat (Dipodomys merriami): a compact round body held up at ~45° on huge folded hind legs
 * with long feet (≈ 0.32), tiny fore limbs tucked under the chin, a big head (headK 0.55) with huge eyes and small
 * round ears, and a tail longer than the body ending in a tuft */
const SHAPE_C: Shape = {
  plan: 'hop',
  torso: [
    [-0.12, 0.2, 0.135],
    [-0.03, 0.29, 0.125],
    [0.05, 0.365, 0.1],
  ],
  hips: { c: [-0.12, 0.19, 0], r: [0.17, 0.15, 0.15] },
  belly: { c: [-0.02, 0.245, 0], r: [0.15, 0.12, 0.13] },
  chest: { c: [0.05, 0.335, 0], r: [0.1, 0.09, 0.1] },
  neck: [
    [0.06, 0.38, 0.085],
    [0.11, 0.42, 0.08],
    [0.15, 0.445, 0.08],
  ],
  head: [0.21, 0.48, 0],
  pitch: -0.22,
  headK: 0.62,
  face: 0.48,
  eye: 0.66,
  ear: 0.24,
  arm: {
    pts: [
      [0.07, 0.33, 0.07],
      [0.13, 0.25, 0.076],
      [0.205, 0.285, 0.045],
    ],
    r: [0.025, 0.019, 0.015],
    paw: [0.25, -1.2, 0],
  },
  hip: [-0.1, 0.17, 0.1],
  knee: [0.03, 0.17, 0.13],
  ankle: [-0.17, 0.042, 0.112],
  thigh: { at: [0.02, 0.0, 0.03], r: [0.15, 0.11, 0.075] },
  shin: [0.042, 0.027],
  foot: { heel: -0.2, toe: 0.12, r: [0.03, 0.028, 0.022], flat: 0.8 },
  tail: [
    [-0.24, 0.13, 0.036],
    [-0.36, 0.065, 0.03],
    [-0.5, 0.036, 0.025],
    [-0.7, 0.032, 0.021],
    [-0.9, 0.05, 0.019],
    [-1.06, 0.09, 0.019],
    [-1.19, 0.15, 0.03],
    [-1.28, 0.2, 0.044],
    [-1.33, 0.235, 0.036],
  ],
  tailFlat: 1,
  tailLean: 0.12,
  fringe: 0,
  tuft: { from: 0.84, keep: 0.9, scale: 1.25 },
  whisker: 0.2,
}

const SHAPES: Record<RataShape, Shape> = { B: SHAPE_B, C: SHAPE_C }

// ── the head (head-local: x forward along the face, y up off it, z left) ─────────────────────────────────────
/** past this head-local x the face is stretched by the shape's `face` */
const FACE_X0 = 0.05
const CRANIUM_R: V3 = [0.2, 0.185, 0.19]
const FOREHEAD = { c: [0.1, 0.05, 0] as V3, r: [0.16, 0.12, 0.13] as V3, k: 0.07 }
/** cheeks: slimmer than the ardilla's full squirrel cheeks (a rat's head tapers from the ears to the nose) */
const CHEEK = { c: [0.07, -0.07, 0.09] as V3, r: [0.15, 0.105, 0.08] as V3, k: 0.08 }
/** the face: a round tube narrowing toward the nose */
const FACE_TUBE: N3[] = [
  [0.08, -0.02, 0.125],
  [0.4, -0.05, 0.078],
]
/** a blunt muzzle end with whisker pads (narrower than the squirrel's: the rat's snout points) */
const MUZZLE_END = { c: [0.45, -0.065, 0] as V3, r: [0.085, 0.074, 0.076] as V3, k: 0.06 }
/** the nose pad: a blunt pink dome on the muzzle's tip */
const NOSE = { c: [0.505, -0.03, 0] as V3, r: [0.036, 0.034, 0.044] as V3, k: 0.022 }
const JAW_TUBE: N3[] = [
  [0.0, -0.125, 0.09],
  [0.44, -0.142, 0.066],
]
const CHIN = { c: [0.45, -0.16, 0] as V3, r: [0.056, 0.046, 0.054] as V3, k: 0.04 }
/** the head's length (head-local, cranium's back to nose tip) before the face's stretch */
const HEAD_BACK = 0.2
const NOSE_TIP = 0.557

/** the ears: round and thin (as wide as they are long), set on the crown's sides just behind the eyes, standing up
 * and a little out, the cup open forward and out */
const EAR_BASE: V3 = [-0.07, 0.13, 0.1]
const EAR_DIR: V3 = [-0.2, 1, 0.5]
/** radius along the ear (× its length): a round leaf, fullest past the middle, a soft round top */
const EAR_R: [number, number][] = [
  [0, 0.24],
  [0.18, 0.36],
  [0.42, 0.43],
  [0.64, 0.42],
  [0.82, 0.34],
  [0.95, 0.2],
  [1, 0.08],
]
const EAR_FLAT = 0.5
/** the cup: a narrower tube just in front of the face, sunk in (fractions of the ear's radius) */
const EAR_CUP = { r: 0.7, depth: 0.55 }
const EAR_CUP_SHADE = { dark: 0.3, depth: 0.008 }
const earCupEnv = (u: number) => smooth(0.08, 0.3, u) * (1 - smooth(0.78, 0.96, u))

// ── the design: every number derived from the shape ───────────────────────────────────────────────────────────
function design(S: Shape) {
  const HC = S.head
  const HK = S.headK
  const F = S.face
  const hc = Math.cos(S.pitch)
  const hs = Math.sin(S.pitch)
  const hdir = (l: V3): V3 => [l[0] * hc - l[1] * hs, l[0] * hs + l[1] * hc, l[2]]
  /** head-local → rata space (the face stretched past the stop) */
  const hat = (l: V3): V3 => add(HC, hdir([l[0] > FACE_X0 ? FACE_X0 + (l[0] - FACE_X0) * F : l[0], l[1], l[2]]), HK)
  const hr = (r: V3): V3 => mul(r, HK)
  /** rata space → head-local */
  const hlocal = (p: V3): V3 => {
    const q = mul(sub(p, HC), 1 / HK)
    const x = q[0] * hc + q[1] * hs
    return [x > FACE_X0 ? FACE_X0 + (x - FACE_X0) / F : x, -q[0] * hs + q[1] * hc, q[2]]
  }
  const HEAD_AXES: [V3, V3, V3] = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]
  /** an ellipsoid's radii in head-local numbers past the stop (x stretched with the face) */
  const fr = (r: V3): V3 => hr([r[0] * F, r[1], r[2]])
  const headLen = (HEAD_BACK + FACE_X0 + (NOSE_TIP - FACE_X0) * F) * HK
  /** the face's world details at this size of the canguro's (its head numbers were drawn at headK 0.68) */
  const FS = HK / 0.68
  // the torso's frame: along it (pelvis → shoulders), forward off it (the belly), side
  const t0 = S.torso[0]!
  const t1 = S.torso[S.torso.length - 1]!
  const T0: V3 = [t0[0], t0[1], 0]
  const tdir = norm([t1[0] - t0[0], t1[1] - t0[1], 0])
  const tlen = Math.hypot(t1[0] - t0[0], t1[1] - t0[1])
  const tfwd: V3 = [tdir[1], -tdir[0], 0]
  const TORSO_AXES: [V3, V3, V3] = [tdir, [-tfwd[0], -tfwd[1], 0], [0, 0, 1]]
  const torsoS = (p: V3) => dot(sub(p, T0), tdir) / tlen
  // the neck's frame
  const n0 = S.neck[0]!
  const n1 = S.neck[S.neck.length - 1]!
  const N0: V3 = [n0[0], n0[1], 0]
  const ndir = norm([n1[0] - n0[0], n1[1] - n0[1], 0])
  const nlen = Math.hypot(n1[0] - n0[0], n1[1] - n0[1]) + 0.04
  const neckS = (p: V3) => dot(sub(p, N0), ndir) / nlen
  return { S, HC, HK, FS, hdir, hat, hr, fr, hlocal, HEAD_AXES, headLen, T0, tdir, tlen, tfwd, TORSO_AXES, torsoS, N0, ndir, nlen, neckS }
}
type Design = ReturnType<typeof design>

// ── shape ───────────────────────────────────────────────────────────────────
interface Ear {
  part: Part
  solid: Part
  cup: Part
  base: V3
  dir: V3
  fv: V3
  len: number
}
/** in the ear's hollow (inside the cup's rim) */
const inHollow = (e: Ear, p: V3) => {
  const c = e.cup.dist(...p)
  return c < 0.006 && c + e.solid.dist(...p) < -0.001
}

/** One ear: a short round cone chain rising up and out from the back of the skull, flattened a little front to back,
 * its face cupped by a narrower tube sunk into it (a real hollow with a raised rim). */
function earPart(D: Design, side: 1 | -1): Ear {
  const len = D.S.ear * D.headLen
  const base = D.hat([EAR_BASE[0], EAR_BASE[1], EAR_BASE[2] * side])
  const d = norm([EAR_DIR[0], EAR_DIR[1], EAR_DIR[2] * side])
  // the cupped face looks forward and a little out
  const fv = norm(tangent([1, 0.05, 0.4 * side], d))
  const n = 10
  const pts: V3[] = []
  const radii: number[] = []
  for (let s = 0; s <= n; s++) {
    const u = s / n
    pts.push(add(add(base, d, len * u), fv, -0.1 * len * u * u))
    radii.push(lerpTable(EAR_R, u) * len)
  }
  const solid = squashed(tube(side === 1 ? 'earL' : 'earR', pts, radii, 0.02, fv), base, fv, EAR_FLAT)
  const cupR = radii.map((R) => R * EAR_CUP.r)
  const cupPts = pts.map((p, s): V3 => add(p, fv, radii[s]! * EAR_FLAT + cupR[s]! - radii[s]! * EAR_CUP.depth * earCupEnv(s / n)))
  const cup = tube('cup', cupPts, cupR, 0)
  return { part: { ...solid, dist: (x, y, z) => -smin(-solid.dist(x, y, z), cup.dist(x, y, z), 0.005) }, solid, cup, base, dir: d, fv, len }
}

function headParts(D: Design, nose: Part): Part[] {
  const { hat, hr, fr, HEAD_AXES, HC, HK, hdir } = D
  const parts: Part[] = []
  parts.push(ellipsoid('cranium', HC, hr(CRANIUM_R), 0.1, HEAD_AXES))
  parts.push(ellipsoid('forehead', hat(FOREHEAD.c), hr(FOREHEAD.r), FOREHEAD.k * HK, HEAD_AXES))
  for (const side of [1, -1]) parts.push(ellipsoid('cheek', hat([CHEEK.c[0], CHEEK.c[1], CHEEK.c[2] * side]), hr(CHEEK.r), CHEEK.k * HK, HEAD_AXES))
  const faceTube = tube(
    'face',
    FACE_TUBE.map(([x, y]) => hat([x, y, 0])),
    FACE_TUBE.map(([, , r]) => r * HK),
    0.07 * HK,
    hdir([0, 1, 0]),
  )
  parts.push(squashed(faceTube, HC, [0, 0, 1], 0.85))
  parts.push(ellipsoid('muzzleEnd', hat(MUZZLE_END.c), fr(MUZZLE_END.r), MUZZLE_END.k * HK, HEAD_AXES))
  parts.push(nose)
  const jaw = tube(
    'chin',
    JAW_TUBE.map(([x, y]) => hat([x, y, 0])),
    JAW_TUBE.map(([, , r]) => r * HK),
    0.07 * HK,
    hdir([0, 1, 0]),
  )
  parts.push(squashed(jaw, HC, [0, 0, 1], 0.88))
  parts.push(ellipsoid('chin', hat(CHIN.c), fr(CHIN.r), CHIN.k * HK, HEAD_AXES))
  return parts
}
/** the nose pad keeps its round dome however short the face (stretched with a short face it sank into the muzzle and
 * only its nostrils' rims showed pink) */
const nosePart = (D: Design) => ellipsoid('nose', D.hat(NOSE.c), D.hr([NOSE.r[0] * Math.max(D.S.face, 0.9), NOSE.r[1], NOSE.r[2]]), NOSE.k * D.HK, D.HEAD_AXES)

interface Limb {
  /** the field's piece (every sub-part blended), and its sub-parts by name for painting and skinning */
  part: Part
  subs: Part[]
}

/** the paw's direction off the wrist (the shape's: flat forward on the ground, or curled down under the chin) */
const handDir = (D: Design) => norm(D.S.arm.paw)

/** The fore leg (a tapered tube shoulder → elbow → wrist), the paw (a small paddle) and four fingers with claws. */
function armPart(D: Design, side: 1 | -1): Limb {
  const A = D.S.arm
  const s = side === 1 ? 'L' : 'R'
  const pts = A.pts.map((p): V3 => [p[0], p[1], p[2] * side])
  const upper = tube(`upper${s}`, [pts[0]!, pts[1]!], [A.r[0]!, A.r[1]!], 0)
  const fore = tube(`fore${s}`, [pts[1]!, pts[2]!], [A.r[1]!, A.r[2]!], 0)
  const down = handDir(D)
  const hc = add(pts[2]!, down, A.r[2]! * 1.1)
  const hand = ellipsoid(`hand${s}`, hc, [A.r[2]! * 1.45, A.r[2]! * 1.0, A.r[2]! * 1.25], 0, [down, norm(cross([0, 0, 1], down)), [0, 0, 1]])
  const claws: Part[] = []
  for (let i = 0; i < 4; i++) {
    const zi = (i - 1.5) * A.r[2]! * 0.55
    const root = add(add(hc, down, A.r[2]! * 1.15), [0, 0, zi], 1)
    const tip = add(add(root, down, A.r[2]! * 0.75), [-0.6, 0, 0], A.r[2]! * 0.3)
    claws.push(tube(`claw${s}`, [root, tip], [A.r[2]! * 0.26, A.r[2]! * 0.1], 0))
  }
  const subs = [upper, fore, hand, ...claws]
  return {
    subs,
    part: {
      ...upper,
      name: `arm${s}`,
      br: Math.hypot(...sub(hc, upper.bc)) + upper.br + 0.06,
      dist: (x, y, z) => {
        let d = smin(upper.dist(x, y, z), fore.dist(x, y, z), 0.015)
        d = smin(d, hand.dist(x, y, z), 0.01)
        for (const c of claws) d = smin(d, c.dist(x, y, z), 0.004)
        return d
      },
    },
  }
}

/** The hind leg: the oval thigh bulging off the hip (the haunch), the shin from the knee down and back to the ankle,
 * the long foot flat on the ground from the heel to the toe (a flattened tube, the sole cut flat), with three claws. */
function legPart(D: Design, side: 1 | -1): Limb {
  const S = D.S
  const s = side === 1 ? 'L' : 'R'
  const hip: V3 = [S.hip[0], S.hip[1], S.hip[2] * side]
  const knee: V3 = [S.knee[0], S.knee[1], S.knee[2] * side]
  const ankle: V3 = [S.ankle[0], S.ankle[1], S.ankle[2] * side]
  const hk = norm(sub(knee, hip))
  const tc = add(hip, [S.thigh.at[0], S.thigh.at[1], S.thigh.at[2] * side])
  const along = norm(add(hk, [0.3, 0.1, 0]))
  const thigh = ellipsoid(`thigh${s}`, tc, S.thigh.r, 0, [along, norm(cross([0, 0, 1], along)), [0, 0, 1]])
  const shin = tube(`shin${s}`, [knee, ankle], S.shin, 0)
  const F = S.foot
  const fz = ankle[2]
  const fpts: V3[] = [
    [F.heel, F.r[0] * F.flat, fz],
    [ankle[0] + 0.02, F.r[1] * F.flat + 0.002, fz],
    [F.toe - F.r[2], F.r[2] * F.flat, fz * 1.02],
  ]
  const footT = tube(`foot${s}`, fpts, [F.r[0], F.r[1], F.r[2]], 0)
  const foot = squashed(footT, [0, 0, fz], [0, 1, 0], F.flat)
  const heelKnob = ellipsoid(`foot${s}`, [ankle[0] - 0.005, ankle[1] - 0.004, fz], [S.shin[1] * 1.15, S.shin[1] * 1.2, S.shin[1] * 1.05], 0)
  const claws: Part[] = []
  for (const dz of [-0.5, 0, 0.5]) {
    const root: V3 = [F.toe - F.r[2] * 1.1, F.r[2] * F.flat * 0.8, fz + dz * F.r[2]]
    claws.push(tube(`toe${s}`, [root, [F.toe + 0.008, 0.006, fz + dz * F.r[2] * 1.25]], [F.r[2] * 0.36, F.r[2] * 0.14], 0))
  }
  const subs = [thigh, shin, foot, heelKnob, ...claws]
  return {
    subs,
    part: {
      ...shin,
      name: `leg${s}`,
      bc: [(hip[0] + ankle[0]) / 2, (hip[1] + ankle[1]) / 2, hip[2]],
      br: 0.3,
      dist: (x, y, z) => {
        let d = smin(thigh.dist(x, y, z), shin.dist(x, y, z), 0.035)
        d = smin(d, heelKnob.dist(x, y, z), 0.015)
        d = smin(d, foot.dist(x, y, z), 0.02)
        for (const c of claws) d = smin(d, c.dist(x, y, z), 0.005)
        return d
      },
    },
  }
}

/** a Catmull-Rom curve through the tail's control points, `per` samples a span, radii eased between them */
function tailSpine(S: Shape, per = 6): { pts: V3[]; radii: number[] } {
  const c = S.tail
  const pts: V3[] = []
  const radii: number[] = []
  const at = (i: number) => c[Math.min(c.length - 1, Math.max(0, i))]!
  for (let i = 0; i < c.length - 1; i++) {
    const p0 = at(i - 1)
    const p1 = at(i)
    const p2 = at(i + 1)
    const p3 = at(i + 2)
    for (let s = 0; s < per; s++) {
      const t = s / per
      const t2 = t * t
      const t3 = t2 * t
      const cr = (k: 0 | 1) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)
      pts.push([cr(0), cr(1), S.tailLean * smooth(0.3, 1, (i + t) / (c.length - 1))])
      const e = t * t * (3 - 2 * t)
      radii.push(p1[2] + (p2[2] - p1[2]) * e)
    }
  }
  const last = c[c.length - 1]!
  pts.push([last[0], last[1], S.tailLean])
  radii.push(last[2])
  return { pts, radii }
}

/** the tail: a fat tapered tube along the smoothed spine, flattened a little side to side (a plume) */
function tailPart(D: Design): Part {
  const { pts, radii } = tailSpine(D.S)
  return squashed(tube('tail', pts, radii, 0.03), [0, 0, D.S.tailLean * 0.5], [0, 0, 1], D.S.tailFlat)
}
/** the tail's length along its spine */
const tailLength = (D: Design) => {
  const { pts } = tailSpine(D.S)
  let l = 0
  for (let i = 1; i < pts.length; i++) l += Math.hypot(...sub(pts[i]!, pts[i - 1]!))
  return l
}
/** a point at fraction u of the tail's length */
const tailAt = (D: Design, u: number): V3 => {
  const { pts } = tailSpine(D.S)
  const L = tailLength(D) * u
  let acc = 0
  for (let i = 1; i < pts.length; i++) {
    const seg = Math.hypot(...sub(pts[i]!, pts[i - 1]!))
    if (acc + seg >= L || i === pts.length - 1) return add(pts[i - 1]!, sub(pts[i]!, pts[i - 1]!), Math.min(1, (L - acc) / seg))
    acc += seg
  }
  return pts[pts.length - 1]!
}

/** Everything but the limbs and the tail (blended on after, see rataField). */
function bodyParts(D: Design, ears: readonly [Ear, Ear], nose: Part): Part[] {
  const S = D.S
  const parts: Part[] = []
  parts.push(
    tube(
      'torso',
      S.torso.map(([x, y]): V3 => [x, y, 0]),
      S.torso.map(([, , r]) => r),
      0,
      D.tfwd,
    ),
  )
  parts.push(ellipsoid('hips', S.hips.c, S.hips.r, 0.07))
  parts.push(ellipsoid('belly', S.belly.c, S.belly.r, 0.07, D.TORSO_AXES))
  parts.push(ellipsoid('chest', S.chest.c, S.chest.r, 0.06, D.TORSO_AXES))
  parts.push(
    tube(
      'neck',
      S.neck.map(([x, y]): V3 => [x, y, 0]),
      S.neck.map(([, , r]) => r),
      0.05,
    ),
  )
  parts.push(...headParts(D, nose))
  for (const e of ears) parts.push(e.part)
  return parts
}

/** legs unioned with each other this softly (no webs), and that union blended onto the body (small, so the thigh
 * bulges off the hip as its own mass: the conejo's haunch rule); the arms the same */
const LEG_UNION_K = 0.004
const LEG_K = 0.02
const ARM_K = 0.014
/** the tail's blend onto the rump: wide at its root, nearly none past it (it rises close behind the back) */
const TAIL_K = { root: 0.03, tip: 0.003, near: 0.05, far: 0.13 }
/** everything cut flat at the ground */
const GROUND_K = 0.004

/** The body's field: the body parts in order, the legs unioned (LEG_UNION_K) then blended on (LEG_K), the arms the
 * same, then the tail (its blend fading out from the root), the whole cut flat at the ground. */
function rataField(body: Part[], legs: Part[], arms: Part[], tail: Part, tailRoot: V3): Field {
  const b0 = fieldOf(body)
  return (x, y, z) => {
    let d = b0(x, y, z)
    let l = Infinity
    for (const p of legs) {
      if (dist3(x, y, z, p.bc) - p.br > Math.min(l, d + LEG_K)) continue
      l = smin(l, p.dist(x, y, z), LEG_UNION_K)
    }
    d = smin(d, l, LEG_K)
    let a = Infinity
    for (const p of arms) {
      if (dist3(x, y, z, p.bc) - p.br > Math.min(a, d + ARM_K)) continue
      a = smin(a, p.dist(x, y, z), LEG_UNION_K)
    }
    d = smin(d, a, ARM_K)
    if (dist3(x, y, z, tail.bc) - tail.br < d + TAIL_K.root) {
      const k = TAIL_K.tip + (TAIL_K.root - TAIL_K.tip) * (1 - smooth(TAIL_K.near, TAIL_K.far, dist3(x, y, z, tailRoot)))
      d = smin(d, tail.dist(x, y, z), k)
    }
    return -smin(-d, y, GROUND_K)
  }
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['back', 'grizzle', 'flank', 'light', 'ring', 'inner', 'skin', 'tail', 'tailRing', 'hood', 'stripe', 'stripe2', 'tuft', 'claw', 'sole'] as const
export type Region = (typeof REGIONS)[number]
/** regions without paper (plain colour): the claws and the soles (the paws, the ears' insides and the tail are bare
 * skin, but papered in their own pink: bare skin in plain colour read as "too smooth" on the avestruz) */
export const BARE_REGIONS: Region[] = ['claw', 'sole']

/** The colours and where the markings go: every marking on the parts' own axes, so any colours fit either body. */
interface PaletteSpec {
  colors: Record<Region, Rgb>
  /** the share of the back's cells drawn in `grizzle` (the agouti's ticking) */
  grizzle: number
  /** a hood (`hood`) over the head, the neck and the shoulders (from this fraction along the torso), or null */
  hood: number | null
  /** a stripe (`hood`) down the middle of the back from the hood to the tail's root, this half-width (world), or 0 */
  dorsal: number
  /** two stripes along the hip and the flank (`stripe` over `stripe2`, each two tile rows) at the torso's axis */
  hip: boolean
  /** the ears' backs */
  earBack: Region
  /** the whiskers' colour */
  whisker: Rgb
}

const PALETTES: Record<RataColours, PaletteSpec> = {
  // A: the brown rat's agouti: grey-brown ticked darker, a pale grey-cream belly, pink bare parts
  A: {
    colors: {
      back: [0x86, 0x6e, 0x5a],
      grizzle: [0x6a, 0x56, 0x46],
      flank: [0x9c, 0x85, 0x6e],
      light: [0xe4, 0xdb, 0xc9],
      ring: [0x7c, 0x66, 0x54],
      inner: [0xf0, 0xa6, 0xae],
      skin: [0xf0, 0xb2, 0xb0],
      tail: [0xe8, 0xaa, 0xa8],
      tailRing: [0xcf, 0x8e, 0x90],
      hood: [0x86, 0x6e, 0x5a],
      stripe: [0x86, 0x6e, 0x5a],
      stripe2: [0x86, 0x6e, 0x5a],
      tuft: [0x6a, 0x56, 0x46],
      claw: [0xf2, 0xe4, 0xd6],
      sole: [0xdc, 0x94, 0x96],
    },
    grizzle: 0.24,
    hood: null,
    dorsal: 0,
    hip: false,
    earBack: 'flank',
    whisker: [0x3a, 0x2e, 0x26],
  },
  // B: a fancy hooded rat: white, a pastel lilac hood over the head and shoulders and a lilac stripe down the back
  B: {
    colors: {
      back: [0xfb, 0xf7, 0xf1],
      grizzle: [0xfb, 0xf7, 0xf1],
      flank: [0xf7, 0xf2, 0xec],
      light: [0xff, 0xfc, 0xf6],
      ring: [0xb2, 0x9c, 0xdc],
      inner: [0xf6, 0xae, 0xc0],
      skin: [0xf6, 0xbc, 0xc6],
      tail: [0xf3, 0xb6, 0xc0],
      tailRing: [0xe2, 0x9e, 0xae],
      hood: [0xc4, 0xb0, 0xe8],
      stripe: [0xc4, 0xb0, 0xe8],
      stripe2: [0xc4, 0xb0, 0xe8],
      tuft: [0xc4, 0xb0, 0xe8],
      claw: [0xfa, 0xee, 0xe6],
      sole: [0xe6, 0xa0, 0xae],
    },
    grizzle: 0,
    hood: 0.85,
    dorsal: 0.045,
    hip: false,
    earBack: 'hood',
    whisker: [0xf4, 0xf0, 0xfa],
  },
  // C: a fiesta kangaroo rat: sandy tangerine, a white belly, a turquoise and fuchsia stripe along the hip, a marigold
  // tail tuft, the tail ringed in cream
  C: {
    colors: {
      back: [0xf0, 0x9c, 0x56],
      grizzle: [0xe6, 0x8e, 0x4a],
      flank: [0xf6, 0xae, 0x68],
      light: [0xff, 0xf8, 0xee],
      ring: [0xff, 0xf8, 0xee],
      inner: [0xf8, 0xb6, 0xaa],
      skin: [0xfa, 0xcc, 0xb8],
      tail: [0xf0, 0x9c, 0x56],
      tailRing: [0xff, 0xf0, 0xdc],
      hood: [0xf0, 0x9c, 0x56],
      stripe: [0x2c, 0xc2, 0xba],
      stripe2: [0xea, 0x3e, 0x98],
      tuft: [0xf8, 0xb4, 0x1c],
      claw: [0xfa, 0xee, 0xe0],
      sole: [0xe8, 0xa6, 0x8e],
    },
    grizzle: 0.1,
    hood: null,
    dorsal: 0,
    hip: true,
    earBack: 'flank',
    whisker: [0x5a, 0x3a, 0x2a],
  },
}

export const RATA_PAPER = (colors: Rgb[], tileScale = 1): Paper => ({
  colors,
  tileW: TILE_W * tileScale,
  tileH: TILE_H * tileScale,
  vox: VOX,
})

/** the tail's rings: every `every` along its length (world: two tile rows of `tail`, then two of `tailRing`) */
const TAIL_RINGS = { every: 0.05, from: 0.1 }
/** the eye ring: this far past the eye's socket (world: about half a tile row) */
const EYE_RING = 0.012
/** the hip stripes: from this to that fraction along the torso, at the axis' height, each `band` tall (two rows) */
const HIP_STRIPE = { from: -0.45, to: 0.62, band: 0.05, out: 0.55 }

const HEAD_NAMES = new Set(['cranium', 'forehead', 'cheek', 'face', 'muzzleEnd', 'nose', 'chin'])
const BODY_NAMES = new Set(['torso', 'hips', 'belly', 'chest'])
/** the tail must be this much nearer than the body to own a cell or a vertex (its root's fillet is the body's) */
const TAIL_BIAS = 0.015
/** an ear must be this much nearer than the head to own a cell (its pink cup bled onto the crown round its root) */
const EAR_PAINT_BIAS = 0.008

interface PaintCtx {
  D: Design
  P: PaletteSpec
  ears: readonly [Ear, Ear]
  tailLen: number
  /** the eyes' centres and their sockets' radii (the ring round them) */
  eyes: { c: V3; r: number }[]
}

/** Region layout, by part. `jit` is ±half a tile per region cell (for edges that step); `g` a hash per
 * cell (the grizzle). */
function regionOf(C: PaintCtx, name: string, info: PartInfo, p: V3, jit: number, g: number): Region {
  const { D, P } = C
  const [x, y, z] = p
  void x
  const side = z >= 0 ? 1 : -1
  const coat = (): Region => (g < P.grizzle ? 'grizzle' : 'back')
  const o = sub(p, D.T0)
  const st = D.torsoS(p)
  /** height off the torso's axis toward the back (world), for the hip stripes */
  const v = dot(o, mul(D.tfwd, -1))
  const hipStripe = (): Region | null => {
    if (!P.hip || st < HIP_STRIPE.from || st > HIP_STRIPE.to) return null
    if (Math.abs(z) < HIP_STRIPE.out * Math.max(0.05, Math.hypot(v, z))) return null
    if (v >= 0 && v < HIP_STRIPE.band) return 'stripe'
    if (v < 0 && v >= -HIP_STRIPE.band) return 'stripe2'
    return null
  }
  if (name.startsWith('claw') || name.startsWith('toe')) return 'claw'
  if (name.startsWith('foot')) return y < 0.006 ? 'sole' : 'skin'
  if (name.startsWith('hand')) return 'skin'
  if (name.startsWith('shin')) return 'flank'
  if (name.startsWith('thigh')) {
    const h = hipStripe()
    if (h) return h
    if (P.hood !== null && P.dorsal > 0) return y > D.S.hip[1] + jit * 0.6 && z * side > D.S.hip[2] + 0.01 ? 'back' : 'flank'
    return y > D.S.hip[1] - 0.01 + jit * 0.6 && z * side > D.S.hip[2] + 0.01 ? coat() : 'flank'
  }
  if (name.startsWith('upper')) return P.hood !== null ? 'hood' : 'flank'
  if (name === 'foreL' || name === 'foreR') return 'flank'
  if (name === 'tail') {
    const along = info.t * C.tailLen
    if (D.S.tuft && info.t > D.S.tuft.from + jit * 0.4) return 'tuft'
    if (along < TAIL_RINGS.from * C.tailLen) return 'tail'
    return Math.floor(along / TAIL_RINGS.every) % 2 ? 'tailRing' : 'tail'
  }
  if (name === 'earL' || name === 'earR') {
    const e = C.ears[name === 'earL' ? 0 : 1]
    if (inHollow(e, p) && dot(sub(p, e.base), e.dir) > 0.12 * e.len) return 'inner'
    const off = sub(p, e.base)
    if (dot(off, e.dir) > 0.18 * e.len && dot(tangent(off, e.dir), e.fv) > 0.002) return 'inner'
    return P.earBack
  }
  // the eye ring, round each eye on the head
  if (HEAD_NAMES.has(name)) for (const e of C.eyes) if (dist3(...p, e.c) < e.r + EYE_RING) return 'ring'
  // the hood: the whole head, the neck and the shoulders
  if (P.hood !== null && (HEAD_NAMES.has(name) || name === 'neck' || (BODY_NAMES.has(name) && st > P.hood + jit * 0.8))) return 'hood'
  if (HEAD_NAMES.has(name)) {
    const l = D.hlocal(p)
    // the throat and chin: light under a line along the jaw
    const under = -0.1 - 0.04 * smooth(0.25, 0.5, l[0]) + 0.02 * smooth(0.1, -0.1, l[0])
    if (l[1] + jit * 0.4 < under && name !== 'nose') return 'light'
    const crown = 0.02 + 0.1 * smooth(0.0, -0.2, l[0]) - 0.05 * smooth(0.25, 0.5, l[0])
    return l[1] + jit * 0.5 > crown ? coat() : 'flank'
  }
  if (name === 'neck') {
    // the throat: the neck's front, light; its back the coat
    const on = sub(p, D.N0)
    const f = dot(on, [D.ndir[1], -D.ndir[0], 0])
    const r = Math.hypot(f, on[2])
    if (f > 0.4 * r) return 'light'
    return f < -0.3 * r ? coat() : 'flank'
  }
  if (BODY_NAMES.has(name)) {
    // round the torso's axis: the belly underneath, the flanks, the back on top; the stripes on the axis' frame
    const f = dot(o, D.tfwd)
    const a = Math.atan2(Math.abs(z), f)
    if (a + jit * 1.5 < 0.85 && st > -0.55) return 'light'
    const h = hipStripe()
    if (h) return h
    if (P.dorsal > 0 && v > 0 && Math.abs(z) < P.dorsal + jit * 0.12) return 'hood'
    return a + jit * 1.5 > 1.9 ? coat() : 'flank'
  }
  return 'flank'
}

function paint(C: PaintCtx, parts: Part[], min: V3, dims: V3): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        let best = VOX * 4
        let part: Part | null = null
        for (const q of parts) {
          if (dist3(...p, q.bc) - q.br > best) continue
          const d = q.dist(...p) + (q.name === 'tail' ? TAIL_BIAS : q.name === 'earL' || q.name === 'earR' ? EAR_PAINT_BIAS : 0)
          if (d < best) {
            best = d
            part = q
          }
        }
        if (!part) continue
        part.info(...p, info)
        const jit = (hash(i, j, k, 1) - 0.5) * TILE_H
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(C, part.name, info, p, jit, hash(i, j, k, 5)))
      }
  return { data, min, dims }
}

export function rataRegionAt(tiles: Tiles, p: V3): Region {
  const [ni, nj, nk] = tiles.dims
  const i = Math.min(ni - 1, Math.max(0, Math.floor((p[0] - tiles.min[0]) / VOX)))
  const j = Math.min(nj - 1, Math.max(0, Math.floor((p[1] - tiles.min[1]) / VOX)))
  const k = Math.min(nk - 1, Math.max(0, Math.floor((p[2] - tiles.min[2]) / VOX)))
  return REGIONS[tiles.data[i + ni * (j + nj * k)]!]!
}

// ── bones ───────────────────────────────────────────────────────────────────
/** root (at the hips) · spine (the chest, from the waist) · neck · head · jaw · ears · upper arm, forearm per side ·
 * thigh, shin, foot per side · eight tail bones */
export const BONES = [
  'root',
  'spine',
  'neck',
  'head',
  'jaw',
  'earL',
  'earR',
  'armL',
  'armR',
  'foreL',
  'foreR',
  'thighL',
  'thighR',
  'shinL',
  'shinR',
  'footL',
  'footR',
  'tail0',
  'tail1',
  'tail2',
  'tail3',
  'tail4',
  'tail5',
  'tail6',
  'tail7',
] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 3, 3, 3, 1, 1, 7, 8, 0, 0, 11, 12, 13, 14, 0, 17, 18, 19, 20, 21, 22, 23]
export const SPINE_BONE = 1
export const NECK_BONE = 2
export const HEAD_BONE = 3
export const JAW_BONE = 4
export const EAR_BONES = [5, 6] as const
export const ARM_BONES = [7, 8] as const
export const FORE_BONES = [9, 10] as const
export const THIGH_BONES = [11, 12] as const
export const SHIN_BONES = [13, 14] as const
export const FOOT_BONES = [15, 16] as const
export const TAIL_BONES = [17, 18, 19, 20, 21, 22, 23, 24] as const
const TAIL_N = TAIL_BONES.length
/** where each tail bone starts along the tail (fraction of its length): shorter toward the tip, so it bends smoothly */
const TAIL_AT = [0, 0.1, 0.21, 0.33, 0.45, 0.58, 0.71, 0.84]
/** the jaw's hinge (head-local): partway back along the jaw, a little above the slit */
const JAW_HINGE: V3 = [0.26, -0.1, 0]

/** skinning groups: body, neck, head, each ear, each arm, each leg's thigh / shin / foot, the tail */
const G = { body: 0, neck: 1, head: 2, earL: 3, earR: 4, armL: 5, armR: 6, thighL: 7, shinL: 8, footL: 9, thighR: 10, shinR: 11, footR: 12, tail: 13 }
const GROUPS = 14
const groupOf = (name: string): number | undefined => {
  if (BODY_NAMES.has(name)) return G.body
  if (name === 'neck') return G.neck
  if (HEAD_NAMES.has(name)) return G.head
  if (name === 'earL') return G.earL
  if (name === 'earR') return G.earR
  if (name === 'tail') return G.tail
  const s = name[name.length - 1]
  const L = s === 'L'
  if (name.startsWith('upper') || name.startsWith('fore') || name.startsWith('hand') || name.startsWith('claw')) return L ? G.armL : G.armR
  if (name.startsWith('thigh')) return L ? G.thighL : G.thighR
  if (name.startsWith('shin')) return L ? G.shinL : G.shinR
  if (name.startsWith('foot') || name.startsWith('toe')) return L ? G.footL : G.footR
  return undefined
}
const SKIN_TAU = 0.016
/** leg sub-groups (thigh, shin, foot) blend more tightly at the knee and the ankle */
const LEG_TAU = 0.01
/** the tail and the back it rises close behind keep apart (a tight blend, cut off past `cut`) */
const TAIL_TAU = { tau: 0.008, cut: 0.02 }
/** along the torso (0 pelvis … 1 shoulders): the spine's share over the root's rises over this */
const SPINE_RAMP: [number, number] = [0.3, 0.68]
/** along the neck's frame: the neck's share over the body's, and the head's over the neck's */
const NECK_RAMP = { body: [-0.1, 0.25] as [number, number], head: [0.62, 0.92] as [number, number] }

function skinner(D: Design, parts: Part[], jawShare: (p: V3) => number) {
  const d = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const e = new Float64Array(GROUPS)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  const tail = parts.find((q) => q.name === 'tail')!
  const A = D.S.arm.pts
  const armLen = Math.hypot(...sub(A[1]!, A[0]!))
  const armDir = norm(sub(A[1]!, A[0]!))
  return (p: V3): Float64Array => {
    d.fill(Infinity)
    for (const q of parts) {
      const g = groupOf(q.name)
      if (g === undefined) continue
      if (dist3(...p, q.bc) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p) + (g === G.tail ? TAIL_BIAS : 0))
    }
    // only the nearest leg counts (no webs between the legs)
    const lL = Math.min(d[G.thighL]!, d[G.shinL]!, d[G.footL]!)
    const lR = Math.min(d[G.thighR]!, d[G.shinR]!, d[G.footR]!)
    if (lL < lR) d[G.thighR] = d[G.shinR] = d[G.footR] = Infinity
    else d[G.thighL] = d[G.shinL] = d[G.footL] = Infinity
    if (d[G.armL]! < d[G.armR]!) d[G.armR] = Infinity
    else d[G.armL] = Infinity
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    // an ear and its root ride the ear and the head only (a share of the neck's or the body's stretched the ear into a
    // sheet as the head nodded)
    if (Math.min(d[G.earL]!, d[G.earR]!) < m + 0.004) for (let g = 0; g < GROUPS; g++) if (g !== G.earL && g !== G.earR && g !== G.head) d[g] = Infinity
    // the tail: only its own skin and the root's fillet (not the back it rises behind)
    const tailNear = d[G.tail]! - m
    const onTail = tailNear <= 0
    let sum = 0
    for (let g = 0; g < GROUPS; g++) {
      const leg = g >= G.thighL && g <= G.footR
      let tau = leg ? LEG_TAU : SKIN_TAU
      if (g === G.tail || onTail) tau = TAIL_TAU.tau
      sum += e[g] = g === G.tail && tailNear > TAIL_TAU.cut ? 0 : Math.exp(-(d[g]! - m) / tau)
    }
    // the body, the neck and the head by how far along the neck; the head's own parts stay the head's
    const s = D.neckS(p)
    const bn = e[G.body]! + e[G.neck]!
    const a0 = smooth(NECK_RAMP.body[0], NECK_RAMP.body[1], s)
    e[G.body] = bn * (1 - a0)
    e[G.neck] = bn * a0
    const hn = e[G.neck]! + e[G.head]!
    const headOwn = e[G.head]! / (hn || 1)
    const a1 = Math.max(smooth(NECK_RAMP.head[0], NECK_RAMP.head[1], s), headOwn * smooth(0.5, 0.75, s))
    e[G.neck] = hn * (1 - a1)
    e[G.head] = hn * a1
    w.fill(0)
    const body = e[G.body]! / sum
    const sp = smooth(SPINE_RAMP[0], SPINE_RAMP[1], D.torsoS(p))
    w[0] = body * (1 - sp)
    w[SPINE_BONE] = body * sp
    w[NECK_BONE] = e[G.neck]! / sum
    w[HEAD_BONE] = e[G.head]! / sum
    w[EAR_BONES[0]] = e[G.earL]! / sum
    w[EAR_BONES[1]] = e[G.earR]! / sum
    for (const [i, g] of [G.armL, G.armR].entries()) {
      const aw = e[g]! / sum
      if (aw < 1e-6) continue
      const sd = i === 0 ? 1 : -1
      const sh: V3 = [A[0]![0], A[0]![1], A[0]![2] * sd]
      const k = dot(sub(p, sh), [armDir[0], armDir[1], armDir[2] * sd]) / armLen
      const low = smooth(0.85, 1.1, k)
      w[ARM_BONES[i]!] = aw * (1 - low)
      w[FORE_BONES[i]!] = aw * low
    }
    w[THIGH_BONES[0]] = e[G.thighL]! / sum
    w[SHIN_BONES[0]] = e[G.shinL]! / sum
    w[FOOT_BONES[0]] = e[G.footL]! / sum
    w[THIGH_BONES[1]] = e[G.thighR]! / sum
    w[SHIN_BONES[1]] = e[G.shinR]! / sum
    w[FOOT_BONES[1]] = e[G.footR]! / sum
    // the tail along its length
    const tw = e[G.tail]! / sum
    if (tw > 1e-6) {
      tail.info(...p, info)
      const t = info.t
      const band = 0.04
      for (let i = 0; i < TAIL_N; i++) {
        const lo = i === 0 ? 1 : smooth(TAIL_AT[i]! - band, TAIL_AT[i]! + band, t)
        const hi = i === TAIL_N - 1 ? 0 : smooth(TAIL_AT[i + 1]! - band, TAIL_AT[i + 1]! + band, t)
        w[TAIL_BONES[i]!] = tw * (lo - hi)
      }
    }
    // the jaw: whatever of the head lies under the mouth's slit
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

// ── face (the canguro's: eyes, nostrils, the mouth's slit right through the muzzle, the lips pressed shut) ──────
// Every world number below was drawn for the canguro's head (headK 0.68) and is scaled by the head's size (FS) where it
// is used; only the slit's half-height stays a mesh quantity (SLIT_CELLS).
const EYE_SINK = 0.034
const SOCKET = { out: -0.0045, r: 0.0588, k: 0.008 }
/** the eyes: on the sides, about halfway from the nose to the ears' roots, turned forward enough that both show
 * head-on over the muzzle */
const EYE_FROM: V3 = [0.08, 0.04, 0]
const EYE_DIR: V3 = [0.42, 0.3, 0.86]
/** the mouth, per side: [head-local x, angle below the side direction, groove radius]: a small mouth under the nose */
const MOUTH_CTRL: [number, number, number][] = [
  [0.41, -0.66, 0.0075],
  [0.425, -0.72, 0.0085],
  [0.445, -0.72, 0.009],
  [0.465, -0.66, 0.009],
  [0.485, -0.58, 0.0085],
  [0.5, -0.5, 0.008],
]
const MOUTH_FRONT = { x: 0.47, th: 1.0, drop: -0.35, steps: 10, r: 0.008 }
const MOUTH_Y = -0.09
const MOUTH_STEPS = 72
/** the mouth's details at this scale of the vaca's drawn numbers (× FS) */
const ML0 = 0.72
/** the slit's half-height at least (mesher cells: less and the lips fuse into a curtain when it opens) */
const SLIT_CELLS = 1.6
/** The ink: the lips, the mouth's walls, the tongue, then the nose pad and the nostrils inside it. */
export const MOUTH_INK: Ink = [
  { below: 0.008, color: [0x8e, 0x58, 0x5c] },
  { below: 0.0028, color: [0x62, 0x32, 0x3a] },
  { below: -0.0045, color: [0x2a, 0x0e, 0x18] },
  { below: -0.02, color: [0x1c, 0x05, 0x0b] },
  { below: -0.06, color: [0x8a, 0x34, 0x48] },
  { below: -0.1, color: [0xec, 0x92, 0x9e] },
  { below: -0.14, color: [0x5a, 0x22, 0x30] },
]
const PAD_INK = -0.12
const NOSTRIL_INK = -0.16
const WALL_INK_MIN = -0.045
const TONGUE_INK = -0.075
/** the nostrils: commas on the nose pad's front corners, splayed out */
const NOSTRIL_AT: V3 = [0.7, 0.2, 0.62]
const NOSTRIL_SHADE = { dark: 0.5 }

/** the face's numbers at the head's size */
function faceConsts(FS: number) {
  const ML = ML0 * FS
  const SLIT = {
    h: Math.max(0.0105 * ML, SLIT_CELLS * MESH_H),
    corner: 0.75,
    grow: 0.32,
    hMax: 0.034 * ML,
    depth: 0.045 * FS,
    depthCorner: 0.35,
    deepen: 0.08,
    back: 0.41,
    round: 0.025,
    k: 0.012 * ML,
    taper: 0.06,
    bowl: 0.45,
    front: 0.22,
    frontZ: [0.02, 0.07] as [number, number],
    through: [0.015, 0.05] as [number, number],
  }
  SLIT.hMax = Math.max(SLIT.hMax, SLIT.h * 1.6)
  return {
    ML,
    SLIT,
    MOUTH_LINE: { side: -0.011 * ML, front: -0.012 * ML },
    LIP: 0.0105 * ML,
    LOWER_LIP: { r: 0.0115 * ML, drop: 0.004 * ML },
    ROLL: { r: 0.0125 * ML, up: SLIT.h + (0.0145 - 0.0105) * ML, in: 0.0065 * ML, k: 0.007 * ML },
    LOW_ROLL: { r: 0.0135 * ML, over: 0.001 * ML, in: 0.0065 * ML, k: 0.008 * ML },
    /** the jaw's rest: slid up by the slit's whole gap, so the lips press shut (a thin line, not a grin) */
    JAW_SHUT: SLIT.h * (2.3 + 1.6 * Math.max(0, FS - 0.6)),
    JAW: { ramp: 0.004 * FS, rampBack: 0.06 * FS, fade: [0.24, 0.35] as [number, number], deep: { ramp: 0.014 * FS, from: 0.02 * FS, to: 0.036 * FS } },
    // (the lips' walls stay paper until a little way in: on this small face a dark rim along them read as a ragged
    // moustache; the thin ink line draws the shut mouth)
    WALL_INK: { lip: 0.02, lipTo: [0.009 * FS, 0.016 * FS] as [number, number], rim: 0.001, dark: [0.45, 0.7] as [number, number] },
    LIP_INK: { value: 0.005, bead: 0.0018 * FS },
    TONGUE: { from: 0.016 * FS, drop: 0.015 * FS, back: 0.445, k: 0.011 * FS },
    NOSTRIL_HEAD: mul([0.009, 0.007, 0.009], FS),
    NOSTRIL_TAIL: mul([0.013, 0.0055, 0.007], FS),
    NOSTRIL_DEPTH: 0.01 * FS,
    PAD_GROW: 0.003 * FS + 0.25 * NOSE.k * FS * 0.68,
    CLEFT: { r: mul([0.006, 0.02, 0.006], FS), stop: Math.max(0.026 * FS, TILE_H * 0.5) },
    /** vertices this close to an ink feature keep the fine mesh */
    INK_KEEP: 0.02 * FS,
  }
}

function face(D: Design, f: Field, eyeScale: number, nose: Part) {
  const { hat, hdir, hlocal, HK, FS } = D
  const K = faceConsts(FS)
  const { SLIT, ROLL, LOW_ROLL, LOWER_LIP, LIP, MOUTH_LINE, JAW, WALL_INK, LIP_INK, TONGUE, CLEFT } = K
  const S = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const { p, n } = hitSurface(f, hat(EYE_FROM), hdir([EYE_DIR[0], EYE_DIR[1], EYE_DIR[2] * side]))
    return { p: add(p, n, -EYE_SINK * S), n, up: [0, 1, 0], fwd: norm(hdir([1, -0.1, 0])) }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET.out) * S), r: SOCKET.r * S }))

  const up = hdir([0, 1, 0])
  const nostrils: Part[] = []
  for (const side of [1, -1]) {
    const { p, n } = hitSurface(f, hat(NOSE.c), hdir(norm([NOSTRIL_AT[0], NOSTRIL_AT[1], NOSTRIL_AT[2] * side])))
    const along = norm(tangent(add(mul(up, 0.4), [0, 0, side], 1), n))
    const across = cross(n, along)
    nostrils.push(ellipsoid('nostril', add(p, n, 0.002 * FS), K.NOSTRIL_HEAD, 0, [along, across, n]))
    nostrils.push(ellipsoid('nostril', add(add(p, along, 0.016 * FS), n, 0.0015 * FS), K.NOSTRIL_TAIL, 0, [along, across, n]))
  }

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
      const { p } = hitSurface(f, hat([ctrl(0, t), MOUTH_Y, 0]), hdir([0, Math.sin(ang), Math.cos(ang) * side]), 0.4)
      out.push({ p, r: ctrl(2, t) * FS })
    }
    return out
  }
  rough.push(...sideLine(1))
  for (let i = 1; i < MOUTH_FRONT.steps; i++) {
    const th = MOUTH_FRONT.th * (1 - (2 * i) / MOUTH_FRONT.steps)
    const { p } = hitSurface(f, hat([MOUTH_FRONT.x, MOUTH_Y, 0]), hdir(norm([Math.cos(th), MOUTH_FRONT.drop, Math.sin(th)])), 0.4)
    rough.push({ p, r: MOUTH_FRONT.r * FS })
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
    for (let it = 0; it < 6; it++) q = add(q, gradient(f, ...q, 0.002), -f(...q))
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
  const normals = line.map((p) => gradient(f, ...p, 0.002))
  line.forEach((p, i) => {
    const n = normals[i]!
    const r = radii[i]!
    const u = norm(tangent(up, n))
    const P = add(p, n, -r * 0.3)
    upper.push(add(add(P, u, r * 0.95), n, r * 0.25 - LIP * 0.3))
    roll.push(add(add(p, u, ROLL.up), n, -ROLL.in))
    lowRoll.push(add(add(p, u, -(SLIT.h + LOW_ROLL.r - LOW_ROLL.over)), n, -LOW_ROLL.in))
    lower.push(add(add(P, u, -(SLIT.h + LOWER_LIP.drop)), n, r * 0.25 - LIP * 0.3))
    line[i] = add(p, u, -r * 0.45)
  })
  const lips: Part[] = [tube('lip', upper, radii.map((r) => Math.max(LIP, r * 0.8)), 0), tube('lip', lower, radii.map(() => LOWER_LIP.r), 0)]
  const rollLip = tube('lip', roll, roll.map((_, i) => ROLL.r * (0.55 + 0.45 * Math.sin((Math.PI * i) / (roll.length - 1)))), 0)
  const lowRollLip = tube('lip', lowRoll, lowRoll.map((_, i) => LOW_ROLL.r * (0.5 + 0.5 * Math.sin((Math.PI * i) / (lowRoll.length - 1)))), 0)
  const lineTaper = (t: number) => {
    const mid = Math.abs(t - 0.5) * 2
    return MOUTH_LINE.side + (MOUTH_LINE.front - MOUTH_LINE.side) * (1 - smooth(0.12, 0.34, mid)) + 0.004 * FS * smooth(0.94, 1, mid)
  }
  const mouthC: V3 = mul(line.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 1 / line.length)
  const mouthR = Math.max(...line.map((q) => Math.hypot(...sub(q, mouthC)))) + 0.05 * FS
  const reachAt = (l: V3) => {
    const pocket =
      SLIT.depth *
      (SLIT.front + (1 - SLIT.front) * smooth(SLIT.frontZ[0], SLIT.frontZ[1], Math.abs(l[2]))) *
      (SLIT.depthCorner + (1 - SLIT.depthCorner) * smooth(SLIT.back, SLIT.back + SLIT.deepen, l[0]))
    const t = smooth(SLIT.back + SLIT.through[0], SLIT.back + SLIT.through[1], l[0])
    return pocket + (1 - pocket) * t
  }
  const inkReachAt = (l: V3) => Math.min(SLIT.depth, reachAt(l))
  /** the slit: negative inside */
  const slit = (p: V3) => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return 1
    const l = hlocal(p)
    const depth = -f(...p)
    const h = Math.min(SLIT.hMax, SLIT.h * (SLIT.corner + (1 - SLIT.corner) * smooth(SLIT.back, SLIT.back + SLIT.taper, l[0])) + SLIT.grow * Math.max(0, depth))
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
    const sm = (a: number, b: number) => -smin(-a, -b, TONGUE.k)
    return sm(sm(TONGUE.drop - below, TONGUE.from + f(...p)), (TONGUE.back - l[0]) * HK)
  }
  const jawShare = (p: V3) => {
    const l = hlocal(p)
    const ramp = JAW.ramp + (JAW.rampBack - JAW.ramp) * (1 - smooth(SLIT.back - 0.03, SLIT.back + 0.02, l[0]))
    const upR = ramp + JAW.deep.ramp * smooth(JAW.deep.from, JAW.deep.to, -f(...p))
    return smooth(-upR, ramp, (slitY(l[0], l[2]) - l[1]) * HK) * smooth(JAW.fade[0], JAW.fade[1], l[0])
  }
  const lineAt = (p: V3): [number, number, number, number] => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR || jawShare(p) > 0.5) return [0.1, 0, 0, 0]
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
    return best
  }
  // the cleft (the split upper lip): from under the nose pad down the midline, stopping a tile above the mouth
  const noseBottom = hitSurface(f, hat([NOSE.c[0], NOSE.c[1], 0]), hdir([0.35, -1, 0]), 0.3).p
  const mouthMid = line[Math.floor(line.length / 2)]!
  const cleftDir = norm(sub(mouthMid, noseBottom))
  const cleftLen = Math.max(0.003, Math.hypot(...sub(mouthMid, noseBottom)) - CLEFT.stop)
  const cleftN = gradient(f, ...noseBottom, 0.002)
  const cleft = ellipsoid('cleft', add(add(noseBottom, cleftDir, cleftLen * 0.5), cleftN, 0.001 * FS), [CLEFT.r[0], Math.max(CLEFT.r[1], cleftLen * 0.55), CLEFT.r[2]], 0, [
    cleftN,
    cleftDir,
    [0, 0, 1],
  ])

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
      for (const s of sockets) d = -smin(-d, dist3(x, y, z, s.c) - s.r, SOCKET.k * S)
      if (near(cleft, p, 0.01)) d = -smin(-d, cleft.dist(x, y, z), 0.003)
      if (Math.hypot(...sub(p, mouthC)) > mouthR + 0.03) {
        for (const o of nostrils) if (near(o, p, 0.01)) d = -smin(-d, o.dist(x, y, z), 0.004 * FS)
        return d
      }
      for (const l of lips) if (near(l, p, 0.02)) d = smin(d, l.dist(x, y, z), 0.012 * FS)
      d = -smin(-d, slit(p), 0.005 * FS)
      if (near(rollLip, p, 0.01)) d = smin(d, rollLip.dist(x, y, z), ROLL.k)
      if (near(lowRollLip, p, 0.01)) d = smin(d, lowRollLip.dist(x, y, z), LOW_ROLL.k)
      if (d > -0.01) d = smin(d, tongue(p), 0.005 * FS)
      for (const o of nostrils) if (near(o, p, 0.01)) d = -smin(-d, o.dist(x, y, z), 0.004 * FS)
      return d
    }
  const inkAt = (p: V3) => {
    const depth = Math.max(0, -f(...p))
    // the nose pad: charcoal inside the nose's ellipsoid (a steep ramp), the nostrils darker
    const padD = nose.dist(...p) - K.PAD_GROW
    let nk = padD < 0.03 ? Math.min(1, Math.max(PAD_INK, PAD_INK + (padD * 60) / FS)) : 1
    const o = nearest(nostrils, p, 0.01)
    if (o < 0.02) {
      const n0 = o + 0.004 * FS - 1.5 * depth
      nk = Math.min(nk, PAD_INK + (NOSTRIL_INK - PAD_INK) * smooth(0.002 * FS, -0.002 * FS, n0))
    }
    // the cleft (the split upper lip): the nose pad's pink down its groove
    if (near(cleft, p, 0.01) && cleft.dist(...p) < 0.0015 * FS) nk = Math.min(nk, PAD_INK)
    if (slit(p) >= 0.008 * FS) {
      const low = near(lowRollLip, p, 0.01) ? lowRollLip.dist(...p) : 1
      const upD = near(rollLip, p, 0.01) ? rollLip.dist(...p) : 1
      // (no dark rim along the lower lip: on this small face it read as a ragged moustache)
      return Math.min(low, upD) < LIP_INK.bead ? Math.min(nk, LIP_INK.value) : nk
    }
    const low = near(lowRollLip, p, 0.01) ? lowRollLip.dist(...p) : 1
    const upD = near(rollLip, p, 0.01) ? rollLip.dist(...p) : 1
    const into = depth / inkReachAt(hlocal(p))
    let wall = Math.min(nk, WALL_INK.lip + (WALL_INK.rim - WALL_INK.lip) * smooth(WALL_INK.lipTo[0], WALL_INK.lipTo[1], depth))
    wall = wall + (WALL_INK_MIN - wall) * smooth(WALL_INK.dark[0], WALL_INK.dark[1], into)
    const lipD = Math.min(upD, low)
    wall = wall + (Math.max(wall, LIP_INK.value) - wall) * smooth(0.008 * FS, 0.0015 * FS, lipD)
    const l = hlocal(p)
    const below = (slitY(l[0], l[2]) - l[1]) * HK
    const onTongue = smooth(0.003 * FS, 0, tongue(p)) * smooth(0.9, 0.99, jawShare(p)) * smooth(0.003 * FS, 0.007 * FS, below)
    return Math.min(wall, WALL_INK_MIN + (TONGUE_INK - WALL_INK_MIN) * onTongue)
  }
  const shadeAt = (p: V3) => {
    if (nearest(nostrils, p, 0.01) > 0.008 * FS) return 1
    const k = Math.min(1, Math.max(0, -f(...p) / K.NOSTRIL_DEPTH))
    return 1 - NOSTRIL_SHADE.dark * k * k * (3 - 2 * k)
  }
  const pocketAt = (p: V3) => {
    if (slit(p) >= 0.008 * FS) return 0
    const into = -f(...p) / inkReachAt(hlocal(p))
    return smooth(WALL_INK.dark[0] - 0.15, WALL_INK.dark[0], into) * smooth(-0.002 * FS, 0.004 * FS, tongue(p))
  }
  const noseTip = hitSurface(f, hat(NOSE.c), hdir([1, 0.1, 0])).p
  // the incisors: the upper pair seated in the roof of the mouth just behind the upper lip, their tips at the slit's
  // middle (shut, the lower lip covers them; open, they show); the lower pair rooted in the jaw's floor a little further
  // in (a rat's lower incisors close behind the upper), their tips up at the slit
  const mn = normals[Math.floor(normals.length / 2)]!
  const tUp = norm(tangent(up, mn))
  const teeth = {
    p: add(add(mouthMid, mn, -0.006 * FS - SLIT.h * 0.4), tUp, SLIT.h * 0.9),
    inward: mul(mn, -1),
    up: tUp,
    size: [0.0055 * FS * 1.4, 0.011 * FS * 1.4, 0.0035 * FS * 1.4] as V3,
  }
  const lowerTeeth = {
    p: add(add(mouthMid, mn, -0.02 * FS - SLIT.h * 0.4), tUp, -SLIT.h * 0.6),
    inward: mul(mn, -1),
    up: tUp,
    size: [0.0048 * FS * 1.4, 0.009 * FS * 1.4, 0.003 * FS * 1.4] as V3,
  }
  // the whiskers: three per side from the whisker pad (the muzzle's side behind the nose), fanned back, out and a
  // little up and down
  const whiskers: { p: V3; d: V3 }[] = []
  for (const side of [1, -1])
    for (let i = 0; i < 3; i++) {
      const { p, n } = hitSurface(f, hat([0.43, -0.045, 0]), hdir(norm([0.15, 0.25 - 0.22 * i, side])), 0.4)
      const d = norm(add(add(mul(n, 1), hdir([-0.55, 0, 0]), 1), hdir([0, 0.35 - 0.3 * i, 0]), 1))
      whiskers.push({ p: add(p, n, -0.002), d })
    }
  return { eyes, sockets, nose: noseTip, mouth: line, front: mouthMid, teeth, lowerTeeth, whiskers, carve, inkAt, lineAt, shadeAt, jawShare, pocketAt, K }
}

// ── flaps ───────────────────────────────────────────────────────────────────
/** the bones whose skin may carry outline flaps (the shape's `fringe`): the back (root, spine), the back of the neck,
 * the haunches; never the head, jaw, ears, legs or feet */
const FLAP_BONES = new Set<number>([0, SPINE_BONE, NECK_BONE, THIGH_BONES[0], THIGH_BONES[1]])
/** a flap only where one bone holds this much of the skin (shared skin stretches under a rigid flap); the tail's bones
 * bend gently, so a little less there */
const FLAP_DOMINANT = { body: 0.95, tail: 0.8 }
const NO_FLAP: Region[] = ['light', 'ring', 'inner', 'skin', 'claw', 'sole', 'tail', 'tailRing', 'stripe', 'stripe2']

function bodyFlaps(D: Design, body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, avoid: { p: V3; r: number }[], P: PaletteSpec, tail: Part): Flap[][] {
  const isTail = (b: number) => b >= TAIL_BONES[0] && b <= TAIL_BONES[TAIL_N - 1]!
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  const keep = (p: V3, share: number) => hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < share
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (avoid.some((a) => dist3(...p, a.p) < a.r)) return null
      const w = weights(p)
      const b = dominant(w)
      if (isTail(b)) {
        // the tuft's crepe flecos, all round its silhouette
        const tuft = D.S.tuft
        if (!tuft || w[b]! < FLAP_DOMINANT.tail) return null
        tail.info(...p, info)
        return info.t > tuft.from + 0.02 && keep(p, tuft.keep) ? P.colors.tuft : null
      }
      if (!D.S.fringe || !FLAP_BONES.has(b) || w[b]! < FLAP_DOMINANT.body) return null
      const r = rataRegionAt(tiles, p)
      if (NO_FLAP.includes(r)) return null
      const o = sub(p, D.T0)
      // the body: only its back (above the torso's axis)
      if ((b === 0 || b === SPINE_BONE) && dot(o, D.tfwd) > -0.03) return null
      if (b === NECK_BONE && dot(sub(p, D.N0), [D.ndir[1], -D.ndir[0], 0]) > -0.01) return null
      if ((b === THIGH_BONES[0] || b === THIGH_BONES[1]) && Math.abs(p[2]) < D.S.hip[2] + 0.02) return null
      return keep(p, D.S.fringe) ? P.colors[r] : null
    },
    (p) => {
      const b = dominant(weights(p))
      // the tuft's flaps lie back along the tail (toward the tip)
      if (isTail(b)) return [-1, 0.5, 0]
      if (b === THIGH_BONES[0] || b === THIGH_BONES[1]) return [-0.3, -1, 0]
      return mul(D.tdir, -1)
    },
    17,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const b = dominant(weights(f.p))
    if (isTail(b)) f.scale *= D.S.tuft?.scale ?? 1
    else if (f.n[1] > 0.7) {
      f.scale *= 0.6
      f.lift *= 0.4
    }
    out[b]!.push(f)
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
/** what the clips need of the body plan: on all fours or up on the hind legs, the fore paws' rest (wrist x from the
 * hips' rest x, y), and where the eat clip's seed lies before it's picked up (rest pose, on the ground) */
export interface RataGait {
  plan: RataPlan
  paw: [number, number]
  seed: V3
}

export interface RataPinata {
  /** the whole body, skinned to BONES; it carries `ink`, `inkLine`, `shade` and `planeBias` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  /** the palette's colours in REGIONS order (for RATA_PAPER), and the eyes' lid and rim base colours */
  colors: Rgb[]
  lidColor: Rgb
  rimColor: Rgb
  eyes: EyeSpec[]
  eyeScale: number
  flaps: Flap[][]
  /** each bone's pivot (rest pose), the toes' tips (rest, for the legs' IK), the wrists (rest, for the arms' IK), the
   * jaw's rest under the head (slid up to shut the mouth) */
  pivots: V3[]
  toes: V3[]
  wrists: V3[]
  jawRest: V3
  /** the front of the mouth between the lips (rest pose): the bite point */
  bite: V3
  /** the paws' centres (rest pose; the eat clip's seed sits between them) */
  paws: V3[]
  /** the incisors (rest pose): the upper pair on the head, the lower pair on the jaw: the pair's centre, the mouth's
   * inward and up, one tooth's size */
  teeth: { p: V3; inward: V3; up: V3; size: V3 }
  lowerTeeth: { p: V3; inward: V3; up: V3; size: V3 }
  /** the whiskers (rest pose, on the head): roots and directions, their length and colour */
  whiskers: { p: V3; d: V3 }[]
  whiskerLen: number
  whiskerColor: Rgb
  mouth: V3[]
  gait: RataGait
  /** the head top (no ears), nose to tail tip (world), and the x extent (tail tip … nose) for the views */
  size: { top: number; length: number; minX: number; maxX: number }
}

function bounds(parts: Part[], pad: number, tailTip: number): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, p.bc[i]! - p.br - pad)
      max[i] = Math.max(max[i]!, p.bc[i]! + p.br + pad)
    }
  min[0] = Math.min(min[0]!, tailTip - pad - 0.05)
  min[1] = Math.max(min[1]!, -0.01)
  min[2] = Math.max(min[2]!, -0.3)
  max[2] = Math.min(max[2]!, 0.3)
  return { min, max }
}

/** the face's tiles prefer the forward plane (the face slopes, where up and forward tie) from the brow to the nose */
const FACE_BIAS = 0.7
const FACE_SPAN: [number, number, number, number] = [-0.2, -0.08, 0.56, 0.64]
const FACE_SIDE = 0.7
const EAR_BIAS = 0.4
const NECK_BIAS = 0.25

/** `variant`: the shape × colours pairing (BA … CC). `simplify`: null keeps the mesher's full grid (?mesh=full). */
export function buildRataPinata(variant: RataVariant, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null = null): RataPinata {
  const D = design(SHAPES[rataShapeOf(variant)])
  const P = PALETTES[coloursOf(variant)]
  const eyeScale = D.S.eye
  const nose = nosePart(D)
  const ears = [earPart(D, 1), earPart(D, -1)] as const
  const core = bodyParts(D, ears, nose)
  const legs = [legPart(D, 1), legPart(D, -1)]
  const arms = [armPart(D, 1), armPart(D, -1)]
  const tail = tailPart(D)
  const tailRoot: V3 = [D.S.tail[0]![0], D.S.tail[0]![1], 0]
  const plain = rataField(
    core,
    legs.map((l) => l.part),
    arms.map((a) => a.part),
    tail,
    tailRoot,
  )
  const F = face(D, plain, eyeScale, nose)
  const { eyes, nose: noseTip, mouth, front, carve, inkAt, lineAt, shadeAt, jawShare, pocketAt, K } = F
  const f = carve(plain)
  const skinParts = [...core, ...legs.flatMap((l) => l.subs), ...arms.flatMap((a) => a.subs), tail]
  const tip = tailAt(D, 1)
  const b = bounds([...core, ...legs.map((l) => l.part), ...arms.map((a) => a.part)], 0.02, tip[0] - D.S.tail[D.S.tail.length - 1]![2])
  const body = surfaceNets(f, b.min, b.max, MESH_H)
  const tailLen = tailLength(D)
  const weights = skinner(D, skinParts, jawShare)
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
    ink[i] = inkAt(p)
    inkLine.set(lineAt(p), i * 4)
    let sh = shadeAt(p)
    for (const e of ears) {
      if (dist3(...p, e.solid.bc) > e.solid.br) continue
      const t = Math.min(1, Math.max(0, -e.solid.dist(...p) / EAR_CUP_SHADE.depth))
      sh = Math.min(sh, 1 - EAR_CUP_SHADE.dark * t * t * (3 - 2 * t))
    }
    shade[i] = sh
    const w = weights(p)
    const l = D.hlocal(p)
    const n: V3 = [nrm.getX(i), nrm.getY(i), nrm.getZ(i)]
    const upF = dot(n, D.HEAD_AXES[1])
    const faceB = FACE_BIAS * (w[HEAD_BONE]! + w[JAW_BONE]!) * smooth(FACE_SPAN[0], FACE_SPAN[1], l[0]) * (1 - smooth(FACE_SPAN[2], FACE_SPAN[3], l[0])) * smooth(-0.35, 0.05, upF)
    bias[i * 3] = faceB
    for (const [ei, e] of ears.entries()) {
      if (dist3(...p, e.solid.bc) > e.solid.br) continue
      const along = smooth(0.1, 0.28, dot(sub(p, e.base), e.dir) / e.len)
      bias[i * 3] = bias[i * 3]! + along * EAR_BIAS * w[EAR_BONES[ei]!]! * smooth(-0.1, 0.3, dot(n, e.fv))
    }
    bias[i * 3 + 2] = FACE_SIDE * faceB + NECK_BIAS * w[NECK_BONE]!
    const pk = pocketAt(p)
    if (pk > 0) {
      const q = norm(add(mul(n, 1 - pk), pocketNormal, pk))
      nrm.setXYZ(i, q[0], q[1], q[2])
    }
    const line = inkLine.subarray(i * 4, i * 4 + 3)
    lock[i] = (ink[i]! < K.INK_KEEP && dist3(...p, noseTip) < 0.06) || Math.hypot(line[0]!, line[1]!, line[2]!) < K.INK_KEEP ? 1 : 0
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  body.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  addSkin(body, weights)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const ringEyes = F.sockets.map((s) => ({ c: s.c, r: s.r }))
  const tiles = paint({ D, P, ears, tailLen, eyes: ringEyes }, skinParts, b.min, dims)
  const avoid = [...eyes.map((e) => ({ p: e.p, r: 0.1 * eyeScale })), { p: noseTip, r: 0.05 }, ...mouth.map((p) => ({ p, r: 0.025 }))]
  const flaps = bodyFlaps(D, body, tiles, flapSettings, weights, avoid, P, tail)
  const geo = simplify ? simplifyMesh(body, simplify, lock) : body
  const S = D.S
  const side = (v: V3, s: number): V3 => [v[0], v[1], v[2] * s]
  const pivots: V3[] = [
    [S.hip[0], S.hip[1], 0],
    add(D.T0, D.tdir, D.tlen * 0.45),
    [S.neck[0]![0] - 0.005, S.neck[0]![1] - 0.01, 0],
    D.hat([-0.16, -0.08, 0]),
    D.hat(JAW_HINGE),
    ears[0].base,
    ears[1].base,
    side(S.arm.pts[0]!, 1),
    side(S.arm.pts[0]!, -1),
    side(S.arm.pts[1]!, 1),
    side(S.arm.pts[1]!, -1),
    side(S.hip, 1),
    side(S.hip, -1),
    side(S.knee, 1),
    side(S.knee, -1),
    side(S.ankle, 1),
    side(S.ankle, -1),
    ...TAIL_AT.map((u) => tailAt(D, u)),
  ]
  const toes: V3[] = [side([S.foot.toe, 0.01, S.ankle[2]], 1), side([S.foot.toe, 0.01, S.ankle[2]], -1)]
  const wrists: V3[] = [side(S.arm.pts[2]!, 1), side(S.arm.pts[2]!, -1)]
  const hd = handDir(D)
  const paws: V3[] = wrists.map((w) => add(w, hd, S.arm.r[2]! * 1.1))
  let top = 0
  const bp = geo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < bp.count; i++) top = Math.max(top, bp.getY(i))
  const wrist = S.arm.pts[2]!
  // the seed lies on the ground in front of the fore paws (the rats) or the toes (the kangaroo rat)
  const seed: V3 = S.plan === 'quad' ? [wrist[0] + 0.1, 0.012, 0] : [S.foot.toe + 0.05, 0.012, 0]
  const tipX = tip[0] - S.tail[S.tail.length - 1]![2]
  return {
    body: geo,
    tiles,
    colors: REGIONS.map((r) => P.colors[r]),
    lidColor: P.colors.ring,
    rimColor: P.colors[P.hood !== null ? 'hood' : 'back'],
    eyes,
    eyeScale,
    flaps,
    pivots,
    toes,
    wrists,
    jawRest: add(sub(pivots[JAW_BONE]!, pivots[HEAD_BONE]!), D.hdir([0, 1, 0]), K.JAW_SHUT),
    bite: front,
    paws,
    teeth: F.teeth,
    lowerTeeth: F.lowerTeeth,
    whiskers: F.whiskers,
    whiskerLen: S.whisker,
    whiskerColor: P.whisker,
    mouth,
    gait: { plan: S.plan, paw: [wrist[0] - S.hip[0], wrist[1]], seed },
    size: { top, length: noseTip[0] - tipX, minX: tipX, maxX: noseTip[0] },
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface RataPose {
  /** the root (the hips): offset (world) and pitch about the hips (rad, + = rearing up, − = tipping forward) */
  x: number
  y: number
  pitch: number
  /** a breath (a tiny swell) */
  breath: number
  /** the chest's bend at the waist (+ = up and back), the neck's raise and the head's nod (+ = up), the head's turn */
  spine: number
  neck: number
  nod: number
  headYaw: number
  /** the jaw: open (rad) and a sideways grind */
  jaw: number
  jawSide: number
  /** the whiskers' twitch (rad, + = forward), drawn by the page */
  whisk: number
  /** per ear [left, right]: lean back, tip out (− = turned in: the swivel) */
  earBack: [number, number]
  earOut: [number, number]
  /** per arm: swing at the shoulder (+ = forward and up), out to the side, bend at the elbow (+ = the paw up) */
  shoulder: [number, number]
  armOut: [number, number]
  elbow: [number, number]
  /** per arm: how far the arm reaches its wrist to a target instead (0 the angles above … 1 the target): on the
   * ground at (pawX, pawY) from the hips' rest x and the ground, blended toward the mouth (`pawMouth`: the wrist at
   * (mouthX, mouthY) from the bite point, as the head is posed) */
  armIK: [number, number]
  pawX: [number, number]
  pawY: [number, number]
  pawMouth: number
  mouthX: number
  mouthY: number
  /** per leg: the toe's offset from its rest (world x, y), and the foot's turn (+ = the toes up, − = the heel up) */
  toeX: [number, number]
  toeY: [number, number]
  foot: [number, number]
  /** the tail: its first bone's turn against the root's pitch (+ = down), each later bone's bend (+ = down), and each
   * bone's swing to the side */
  tail: number[]
  tailSide: number[]
}

const zeros = () => [0, 0, 0, 0, 0, 0, 0, 0]
export const FROZEN: RataPose = {
  x: 0,
  y: 0,
  pitch: 0,
  breath: 1,
  spine: 0,
  neck: 0,
  nod: 0,
  headYaw: 0,
  jaw: 0,
  jawSide: 0,
  whisk: 0,
  earBack: [0, 0],
  earOut: [0, 0],
  shoulder: [0, 0],
  armOut: [0, 0],
  elbow: [0, 0],
  armIK: [0, 0],
  pawX: [0, 0],
  pawY: [0, 0],
  pawMouth: 0,
  mouthX: 0,
  mouthY: 0,
  toeX: [0, 0],
  toeY: [0, 0],
  foot: [0, 0],
  tail: zeros(),
  tailSide: zeros(),
}

/** How much of each motion (1 = as designed) and the rate (× the clip's). */
export interface RataAmount {
  legs: number
  body: number
  head: number
  ears: number
  arms: number
  tail: number
  rate: number
}
export const RATA_AMOUNT: RataAmount = { legs: 1, body: 1, head: 1, ears: 1, arms: 1, tail: 1, rate: 1 }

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
/** a looping keyframed value (the last key's value should equal the first's) */
const loop = (tab: [number, number][], u: number) => keyed(tab, ((u % 1) + 1) % 1)
const pair = (v: number): [number, number] => [v, v]
const TAIL_I = [0, 1, 2, 3, 4, 5, 6, 7]

/** two poses blended (k = 0 → a, 1 → b), field by field */
function mixPose(a: RataPose, b: RataPose, k: number): RataPose {
  if (k <= 0) return a
  if (k >= 1) return b
  const out = { ...a } as Record<string, unknown>
  for (const key of Object.keys(a) as (keyof RataPose)[]) {
    const va = a[key]
    const vb = b[key]
    if (typeof va === 'number' && typeof vb === 'number') out[key] = va + (vb - va) * k
    else if (Array.isArray(va) && Array.isArray(vb)) out[key] = va.map((x, i) => x + ((vb[i] ?? 0) - x) * k)
  }
  return out as unknown as RataPose
}

/** sitting up on the haunches (eat, the face wash): the root's pitch, lift and the spine's curl, per body plan (the
 * kangaroo rat already sits up, so it only straightens a little) */
const SIT = { quad: { pitch: 0.95, y: -0.015, spine: -0.45, neck: -0.12, nod: -0.3 }, hop: { pitch: 0.3, y: 0, spine: -0.12, neck: -0.12, nod: -0.25 } }
/** standing up tall (the stand-up sniff): the neck and head bent back down from the body's pitch, so the nose points
 * up at ~40° */
const TALL = { quad: { pitch: 1.4, y: 0.06, spine: 0.08, neck: -0.42, nod: -0.36 }, hop: { pitch: 0.72, y: 0.1, spine: 0.1, neck: -0.2, nod: -0.1 } }

/** the nose working: a fast small nod and the whiskers twitching */
const sniffing = (t: number, k: number) => ({ nod: k * 0.035 * Math.max(0, Math.sin(2 * Math.PI * 8 * t)), whisk: k * 0.22 * Math.sin(2 * Math.PI * 9 * t) })

/** one scurry stride (s) */
export const SCURRY = 0.42
/** one hop (s) */
export const HOP = 0.56

/**
 * The rats' scurry, on the spot: a quick trot, diagonal pairs (the left fore paw with the right hind foot), each foot
 * sweeping back on the ground and lifting forward, the back rippling, the head low with the nose working, the tail
 * swaying from side to side in a wave that travels to its tip.
 */
function scurryPose(t: number, headYaw: number, a: RataAmount, g: RataGait): RataPose {
  const u = ((((t * a.rate) / SCURRY) % 1) + 1) % 1
  const L = a.legs
  const stride = 0.06 * L
  /** a foot at phase v: [forward offset, lift 0…1]: on the ground sweeping back (0–0.58), lifted forward (0.58–1) */
  const step = (v: number): [number, number] => {
    const w = ((v % 1) + 1) % 1
    if (w < 0.58) return [stride * (1 - (2 * w) / 0.58), 0]
    const k = (w - 0.58) / 0.42
    return [stride * (-1 + 2 * k * k * (3 - 2 * k)), Math.sin(Math.PI * k)]
  }
  const fL = step(u)
  const fR = step(u + 0.5)
  const hL = step(u + 0.5)
  const hR = step(u)
  const sn = sniffing(t, a.head)
  const wave = (i: number) => Math.sin(2 * Math.PI * (u - 0.11 * i))
  return {
    ...FROZEN,
    y: a.body * 0.007 * Math.cos(4 * Math.PI * u),
    pitch: a.body * 0.025 * Math.sin(4 * Math.PI * u),
    spine: a.body * 0.04 * Math.sin(4 * Math.PI * u + 0.6),
    neck: a.head * -0.04,
    nod: a.head * -0.04 + sn.nod,
    whisk: sn.whisk,
    headYaw: headYaw + a.head * 0.06 * Math.sin(2 * Math.PI * u),
    earBack: pair(a.ears * 0.18),
    armIK: pair(1),
    pawX: [g.paw[0] + fL[0], g.paw[0] + fR[0]],
    pawY: [g.paw[1] + 0.032 * L * fL[1], g.paw[1] + 0.032 * L * fR[1]],
    toeX: [hL[0], hR[0]],
    toeY: [0.03 * L * hL[1], 0.03 * L * hR[1]],
    foot: [-0.45 * L * hL[1], -0.45 * L * hR[1]],
    tail: TAIL_I.map((i) => a.tail * (i === 0 ? 0.04 : -0.01)),
    tailSide: TAIL_I.map((i) => a.tail * (i === 0 ? 0.08 : 0.11) * wave(i)),
  }
}

/**
 * The kangaroo rat's hop, on the spot: both feet together, it crouches, kicks off the long feet (the heels up), flies
 * with the feet trailing then swung forward, lands on the toes and sinks into the next crouch; the tiny arms stay
 * tucked, the long tail streams out behind as a counterweight.
 */
function hopPose(t: number, headYaw: number, a: RataAmount, g: RataGait): RataPose {
  void g
  const u = ((((t * a.rate) / HOP) % 1) + 1) % 1
  const L = a.legs
  const y = loop(
    [
      [0, 0],
      [0.15, -0.025],
      [0.3, 0.05],
      [0.5, 0.12],
      [0.7, 0.05],
      [0.85, -0.02],
      [1, 0],
    ],
    u,
  )
  const toeY = loop(
    [
      [0, 0],
      [0.27, 0],
      [0.42, 0.07],
      [0.55, 0.09],
      [0.7, 0.03],
      [0.8, 0],
      [1, 0],
    ],
    u,
  )
  const toeX = loop(
    [
      [0, 0],
      [0.27, -0.03],
      [0.45, -0.06],
      [0.65, 0.03],
      [0.8, 0.02],
      [1, 0],
    ],
    u,
  )
  const foot = loop(
    [
      [0, 0],
      [0.22, -0.45],
      [0.34, -0.75],
      [0.55, -0.25],
      [0.75, 0.1],
      [0.85, 0],
      [1, 0],
    ],
    u,
  )
  const pitch = loop(
    [
      [0, 0],
      [0.25, -0.16],
      [0.5, -0.1],
      [0.75, 0.06],
      [1, 0],
    ],
    u,
  )
  const sn = sniffing(t, a.head * 0.5)
  return {
    ...FROZEN,
    y: a.body * y,
    pitch: a.body * pitch,
    spine: a.body * -0.5 * pitch,
    neck: a.head * 0.4 * pitch,
    nod: a.head * -0.3 * pitch + sn.nod,
    whisk: sn.whisk,
    headYaw,
    earBack: pair(a.ears * (0.12 + 0.2 * Math.max(0, y / 0.12))),
    elbow: pair(a.arms * 0.25),
    shoulder: pair(a.arms * -0.1),
    toeX: pair(toeX * L),
    toeY: pair(toeY * L),
    foot: pair(foot * L),
    tail: TAIL_I.map((i) => a.tail * (i === 0 ? -0.6 * pitch : 0.05 * Math.sin(2 * Math.PI * (u - 0.1 * i)))),
    tailSide: TAIL_I.map((i) => a.tail * 0.03 * Math.sin(2 * Math.PI * (u - 0.1 * i))),
  }
}

/** The way of moving, by body plan: the scurry on all fours, the hop on the hind legs. */
export function walkPose(t: number, headYaw = 0, a: RataAmount = RATA_AMOUNT, g: RataGait): RataPose {
  return g.plan === 'quad' ? scurryPose(t, headYaw, a, g) : hopPose(t, headYaw, a, g)
}

/** The blinks: every 3–4 s at uneven gaps with the odd double blink. */
const BLINKS = [1.1, 4.4, 7.6, 7.92, 11.3]
const BLINK_PERIOD = 13.8
const BLINK = { close: 0.06, hold: 0.04, open: 0.11 }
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

/** the fore paws: on the ground at rest (the rats) or tucked (the kangaroo rat), blended toward the mouth by `k` */
const pawsTo = (g: RataGait, k: number, mx: number, my: number) => ({
  armIK: pair(g.plan === 'quad' ? 1 : k),
  pawX: pair(g.paw[0]),
  pawY: pair(g.paw[1]),
  pawMouth: k,
  mouthX: mx,
  mouthY: my,
})

/** one idle loop (s) */
export const IDLE = 8

/**
 * Sniffing about: the nose working and the whiskers twitching, the head turning to look, the ears swivelling one way
 * then the other; then it sits up and washes its face with both fore paws (quick circles over the muzzle, the head
 * bobbing into them), and drops back down to sniff.
 */
export function idlePose(t: number, headYaw = 0, a: RataAmount = RATA_AMOUNT, g: RataGait): RataPose {
  const u = (((t * a.rate) % IDLE) + IDLE) % IDLE
  const breath = Math.sin((2 * Math.PI * t) / 1.2)
  const sit = keyed(
    [
      [2.5, 0],
      [3.0, 1],
      [5.6, 1],
      [6.1, 0],
    ],
    u,
  )
  const wash = keyed(
    [
      [2.9, 0],
      [3.2, 1],
      [5.3, 1],
      [5.6, 0],
    ],
    u,
  )
  const look = keyed(
    [
      [0, 0],
      [0.5, 0],
      [0.7, 0.45],
      [1.5, 0.45],
      [1.7, -0.3],
      [2.3, -0.3],
      [2.5, 0],
      [6.3, 0],
      [6.5, -0.4],
      [7.3, -0.4],
      [7.6, 0],
    ],
    u,
  )
  // the ears swivel: both turned out and back, then one in and one out
  const sw1 = keyed(
    [
      [0.8, 0],
      [0.95, 1],
      [1.6, 1],
      [1.75, 0],
    ],
    u,
  )
  const sw2 = keyed(
    [
      [6.4, 0],
      [6.55, 1],
      [7.2, 1],
      [7.35, 0],
    ],
    u,
  )
  const pl = SIT[g.plan]
  const sn = sniffing(t, a.head * (1 - 0.6 * wash))
  const rub = 2 * Math.PI * 3.2 * t
  return {
    ...FROZEN,
    y: a.body * (pl.y * sit - 0.002 * (1 - breath)),
    pitch: a.body * pl.pitch * sit,
    breath: 1 + a.body * 0.016 * breath,
    spine: a.body * (pl.spine * sit + 0.012 * breath),
    neck: a.head * (-0.05 * (1 - sit) + pl.neck * sit - 0.06 * wash),
    nod: a.head * (-0.05 * (1 - sit) + pl.nod * sit - 0.18 * wash + 0.07 * wash * Math.sin(rub)) + sn.nod,
    whisk: sn.whisk,
    headYaw: (headYaw + a.head * look) * (1 - wash),
    earBack: [a.ears * (0.1 + 0.25 * sw1 - 0.1 * sw2), a.ears * (0.1 + 0.25 * sw1 + 0.2 * sw2)],
    earOut: [a.ears * (0.25 * sw1 + 0.3 * sw2), a.ears * (0.25 * sw1 - 0.25 * sw2)],
    ...pawsTo(g, a.arms * wash, -0.03 + 0.018 * Math.sin(rub), -0.035 + 0.02 * Math.cos(rub)),
    tail: TAIL_I.map((i) => a.tail * (i === 0 ? 0.04 * sit : 0.02 * Math.sin(2 * Math.PI * 0.3 * t - i * 0.5))),
    tailSide: TAIL_I.map((i) => a.tail * 0.05 * Math.sin(2 * Math.PI * 0.25 * t - i * 0.45)),
  }
}

/** one feed (s): the head down to the seed, up onto the haunches with it in both fore paws, gnawing, a look round,
 * back down */
export const EAT = 6
/** the seed's carry (0 on the ground … 1 in the paws) and how much of it is left (the page shrinks it as it's
 * gnawed) */
export function seedAt(t: number, a: RataAmount = RATA_AMOUNT): { carry: number; left: number } {
  const u = (t * a.rate) % EAT
  return {
    carry: keyed(
      [
        [0.75, 0],
        [1.15, 1],
      ],
      u,
    ),
    left: keyed(
      [
        [1.3, 1],
        [4.9, 0.45],
      ],
      u,
    ),
  }
}
/** the wrists' place at the mouth (from the bite point, world): a little below and in front, so the seed held above
 * them meets the incisors */
const EAT_PAW = { quad: { x: -0.03, y: -0.05 }, hop: { x: -0.06, y: -0.035 } }
const JAW_OPEN = { bite: 0.68, gnaw: [0.12, 0.42] as [number, number] }

/**
 * Eating a seed: the head dips to a paper seed on the ground (–0.7 s), it sits up on its haunches lifting it in both
 * fore paws to the mouth (–1.2 s), the head bends down to it and the jaw gnaws fast (quick open–shut nibbles, the
 * incisors showing), a wide bite, more gnawing (–4.9 s), a look round while chewing, then back down onto all fours.
 */
export function eatPose(t: number, headYaw = 0, a: RataAmount = RATA_AMOUNT, g: RataGait): RataPose {
  const u = (t * a.rate) % EAT
  const dip = keyed(
    [
      [0, 0],
      [0.35, 1],
      [0.7, 1],
      [1.0, 0],
    ],
    u,
  )
  const sit = keyed(
    [
      [0.7, 0],
      [1.2, 1],
      [5.3, 1],
      [5.8, 0],
    ],
    u,
  )
  const { carry } = seedAt(t, a)
  const gnawOn = smooth(1.25, 1.4, u) * (1 - smooth(2.55, 2.7, u)) + smooth(3.0, 3.15, u) * (1 - smooth(4.75, 4.9, u))
  const gn = 0.5 - 0.5 * Math.cos(2 * Math.PI * 6.5 * (u - 1.25))
  const wide = keyed(
    [
      [2.6, 0],
      [2.75, 1],
      [2.95, 1],
      [3.05, 0],
    ],
    u,
  )
  const chew = smooth(4.9, 5.05, u) * (1 - smooth(5.5, 5.7, u)) * (0.5 - 0.5 * Math.cos(2 * Math.PI * 4 * u))
  const look = keyed(
    [
      [4.9, 0],
      [5.0, 0.35],
      [5.4, 0.35],
      [5.5, 0],
    ],
    u,
  )
  const pl = SIT[g.plan]
  const quad = g.plan === 'quad'
  const breath = Math.sin((2 * Math.PI * t) / 1.2)
  const jaw = gnawOn * (JAW_OPEN.gnaw[0] + (JAW_OPEN.gnaw[1] - JAW_OPEN.gnaw[0]) * gn) + wide * JAW_OPEN.bite + chew * 0.12
  const sn = sniffing(t, a.head * (1 - sit))
  const down = sit * (1 - smooth(4.9, 5.05, u) * (1 - smooth(5.4, 5.5, u)))
  return {
    ...FROZEN,
    breath: 1 + 0.01 * breath,
    y: a.body * pl.y * sit,
    // the kangaroo rat leans forward to reach the seed; the rats only lower the head to it
    pitch: a.body * (pl.pitch * sit - (quad ? 0 : 0.45 * dip)),
    spine: a.body * (pl.spine * sit - (quad ? 0.06 : 0.1) * dip - (quad ? 0.12 : 0) * down),
    neck: a.head * ((quad ? -0.13 : -0.2) * dip + pl.neck * sit - 0.1 * down),
    nod: a.head * ((quad ? -0.24 : -0.3) * dip + pl.nod * sit - (quad ? 0.3 : 0.35) * down + 0.04 * wide) + sn.nod,
    whisk: sn.whisk + 0.08 * gnawOn * Math.sin(2 * Math.PI * 6.5 * u),
    headYaw: headYaw * (1 - Math.max(dip, sit)) + a.head * look,
    jaw: a.head * jaw,
    jawSide: a.head * 0.04 * chew * Math.sin(2 * Math.PI * 4 * u),
    earBack: pair(a.ears * (0.12 * dip + 0.08 * sit)),
    // the paws to the mouth with the seed (the rats' from the ground, the kangaroo rat's from under its chin)
    ...pawsTo(g, a.arms * carry, EAT_PAW[g.plan].x, EAT_PAW[g.plan].y - 0.004 * gn * gnawOn),
    tail: TAIL_I.map((i) => a.tail * (i === 0 ? 0.05 * sit : 0.025 * Math.sin(2 * Math.PI * 0.5 * t - i * 0.6))),
    tailSide: TAIL_I.map((i) => a.tail * 0.04 * Math.sin(2 * Math.PI * 0.4 * t - i * 0.5)),
  }
}

/** one stand-up sniff (s) */
export const ALZA = 5.2

/**
 * The stand-up sniff: it rises on its hind legs to full height, the tail pressed to the ground as a prop, the fore
 * paws held at the chest, the nose high scenting the air (fast sniffs, the whiskers working, the head turning a little
 * each way, the ears pricked), then drops back down and dashes off a few steps (the scurry or the hop, faster).
 */
export function alzaPose(t: number, headYaw = 0, a: RataAmount = RATA_AMOUNT, g: RataGait): RataPose {
  const u = (t * a.rate) % ALZA
  const rise = keyed(
    [
      [0, 0],
      [0.5, 1],
      [2.9, 1],
      [3.3, 0],
    ],
    u,
  )
  const scan = keyed(
    [
      [0.6, 0],
      [0.8, 0.3],
      [1.5, 0.3],
      [1.7, -0.3],
      [2.4, -0.3],
      [2.6, 0],
    ],
    u,
  )
  const dash = keyed(
    [
      [3.2, 0],
      [3.4, 1],
      [4.9, 1],
      [5.2, 0],
    ],
    u,
  )
  const pl = TALL[g.plan]
  const sn = sniffing(t * 1.3, a.head * (0.4 + rise))
  const up: RataPose = {
    ...FROZEN,
    y: a.body * pl.y * rise,
    pitch: a.body * pl.pitch * rise,
    spine: a.body * pl.spine * rise,
    neck: a.head * pl.neck * rise,
    nod: a.head * pl.nod * rise + sn.nod,
    whisk: sn.whisk,
    headYaw: headYaw * (1 - rise) + a.head * scan,
    earBack: pair(a.ears * -0.15 * rise),
    earOut: pair(a.ears * 0.12 * rise),
    // the paws held at the chest under the chin
    ...pawsTo(g, a.arms * rise, -0.05, -0.12),
    // the tail pressed down behind as a prop (its root turned down; the rest lying on the ground)
    tail: TAIL_I.map((i) => a.tail * (i === 0 ? 0.25 * rise : i === 1 ? -0.1 * rise : 0)),
    toeX: pair(0),
  }
  if (dash <= 0) return up
  return mixPose(up, walkPose(t * 1.35, headYaw, a, g), dash)
}

/** planar two-bone IK: the upper and lower bones' world turns (rad, against rest) that put the end at `ex, ey` from a
 * root at `rx, ry`; `bend` +1 bends the middle joint counter-clockwise of the line (a knee forward), −1 clockwise */
function twoBoneIK(root: V3, mid: V3, end: V3, rx: number, ry: number, ex: number, ey: number, bend: 1 | -1) {
  const L1 = Math.hypot(mid[0] - root[0], mid[1] - root[1])
  const L2 = Math.hypot(end[0] - mid[0], end[1] - mid[1])
  const a1 = Math.atan2(mid[1] - root[1], mid[0] - root[0])
  const a2 = Math.atan2(end[1] - mid[1], end[0] - mid[0])
  const dx = ex - rx
  const dy = ey - ry
  const D = Math.min(L1 + L2 - 1e-4, Math.max(Math.abs(L1 - L2) + 1e-4, Math.hypot(dx, dy)))
  const base = Math.atan2(dy, dx)
  const A = Math.acos(Math.min(1, Math.max(-1, (L1 * L1 + D * D - L2 * L2) / (2 * L1 * D))))
  const th1 = base + bend * A
  const kx = rx + L1 * Math.cos(th1)
  const ky = ry + L1 * Math.sin(th1)
  const th2 = Math.atan2(ey - ky, ex - kx)
  return { upper: th1 - a1, lower: th2 - a2 }
}

/** a point turned by `ang` about `c` (in x, y) */
const turn2 = (p: V3, c: V3, ang: number): V3 => {
  const cs = Math.cos(ang)
  const sn = Math.sin(ang)
  const dx = p[0] - c[0]
  const dy = p[1] - c[1]
  return [c[0] + dx * cs - dy * sn, c[1] + dx * sn + dy * cs, p[2]]
}

const _q = new THREE.Quaternion()
const _q2 = new THREE.Quaternion()
const _e = new THREE.Euler()
const _v = new THREE.Vector3()

/** Sets the rig's bones (in BONES order) to a pose; `rig` is the model's pivots, toes, wrists, bite point and the
 * jaw's rest. */
export function applyPose(bones: THREE.Bone[], pose: RataPose, rig: { pivots: V3[]; toes: V3[]; wrists: V3[]; bite: V3; jawRest: V3 }) {
  const pv = rig.pivots
  const root = bones[0]!
  const r0 = pv[0]!
  root.position.set(r0[0] + pose.x, r0[1] + pose.y, r0[2])
  root.rotation.set(0, 0, pose.pitch)
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  bones[SPINE_BONE]!.rotation.set(0, 0, pose.spine)
  bones[NECK_BONE]!.rotation.set(0, 0, pose.neck)
  bones[HEAD_BONE]!.rotation.set(0, -pose.headYaw, pose.nod, 'YZX')
  bones[JAW_BONE]!.position.set(...rig.jawRest)
  bones[JAW_BONE]!.rotation.set(0, pose.jawSide, -pose.jaw, 'YZX')
  for (let i = 0; i < 2; i++) {
    const sd = i === 0 ? 1 : -1
    bones[EAR_BONES[i]!]!.rotation.set(sd * pose.earOut[i]!, 0, pose.earBack[i]!)
  }
  // the chain's turns in the side plane, innermost first about each rest pivot, then the root's move
  const toWorld = (p: V3, upto: 'spine' | 'head'): V3 => {
    let q = p
    if (upto === 'head') {
      q = turn2(q, pv[HEAD_BONE]!, pose.nod)
      q = turn2(q, pv[NECK_BONE]!, pose.neck)
    }
    q = turn2(q, pv[SPINE_BONE]!, pose.spine)
    q = turn2(q, r0, pose.pitch)
    return [q[0] + pose.x, q[1] + pose.y, q[2]]
  }
  const bite = toWorld(rig.bite, 'head')
  const chain = pose.pitch + pose.spine
  for (let i = 0; i < 2; i++) {
    const sd = i === 0 ? 1 : -1
    let sh = pose.shoulder[i]!
    let el = pose.elbow[i]!
    const k = pose.armIK[i]!
    if (k > 0) {
      const shoulder = pv[ARM_BONES[i]!]!
      const elbow = pv[FORE_BONES[i]!]!
      const wrist = rig.wrists[i]!
      const s = toWorld(shoulder, 'spine')
      const gx = r0[0] + pose.pawX[i]!
      const gy = pose.pawY[i]!
      const tx = gx + (bite[0] + pose.mouthX - gx) * pose.pawMouth
      const ty = gy + (bite[1] + pose.mouthY - gy) * pose.pawMouth
      // the elbow bends back (clockwise of the shoulder → wrist line, facing +x)
      const ik = twoBoneIK(shoulder, elbow, wrist, s[0], s[1], tx, ty, -1)
      const ikSh = ik.upper - chain
      const ikEl = ik.lower - ik.upper
      sh = sh + (ikSh - sh) * k
      el = el + (ikEl - el) * k
    }
    _e.set(-sd * pose.armOut[i]!, 0, sh)
    bones[ARM_BONES[i]!]!.quaternion.setFromEuler(_e)
    bones[FORE_BONES[i]!]!.rotation.set(0, 0, el)
  }
  // the legs: the toe's target and the foot's turn give the ankle's target; two-bone IK from the hip (the root turned
  // and moved), the knee forward
  const c = Math.cos(pose.pitch)
  const s = Math.sin(pose.pitch)
  for (let i = 0; i < 2; i++) {
    const hip = pv[THIGH_BONES[i]!]!
    const knee = pv[SHIN_BONES[i]!]!
    const ankle = pv[FOOT_BONES[i]!]!
    const toe = rig.toes[i]!
    const hx0 = hip[0] - r0[0]
    const hy0 = hip[1] - r0[1]
    const hx = r0[0] + pose.x + hx0 * c - hy0 * s * pose.breath
    const hy = r0[1] + pose.y + hx0 * s + hy0 * c * pose.breath
    const f = pose.foot[i]!
    const tx = toe[0] + pose.toeX[i]!
    const ty = toe[1] + pose.toeY[i]!
    const vx = toe[0] - ankle[0]
    const vy = toe[1] - ankle[1]
    const ax = tx - (vx * Math.cos(f) - vy * Math.sin(f))
    const ay = ty - (vx * Math.sin(f) + vy * Math.cos(f))
    const k = twoBoneIK(hip, knee, ankle, hx, hy, ax, ay, 1)
    bones[THIGH_BONES[i]!]!.rotation.set(0, 0, k.upper - pose.pitch)
    bones[SHIN_BONES[i]!]!.rotation.set(0, 0, k.lower - k.upper)
    bones[FOOT_BONES[i]!]!.rotation.set(0, 0, f - k.lower)
  }
  // the tail: its first bone against the root's pitch (so it keeps its carriage as the body tips), the rest bending
  const tb = TAIL_BONES
  for (let i = 0; i < TAIL_N; i++) {
    const bend = (pose.tail[i] ?? 0) - (i === 0 ? pose.pitch : 0)
    _q.setFromAxisAngle(_v.set(0, 0, 1), bend)
    _q2.setFromAxisAngle(_v.set(0, 1, 0), pose.tailSide[i] ?? 0)
    bones[tb[i]!]!.quaternion.copy(_q2).multiply(_q)
  }
}
