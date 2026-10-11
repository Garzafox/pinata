// PROTOTYPE — la ardilla, the piñata tree squirrel (the eastern fox squirrel / Allen's squirrel of Nuevo León's parks),
// built procedurally once, sitting up on its haunches and long hind feet, then posed by bones. Built from the canguro
// (its sitting-up body, hind-leg IK, slit mouth and jaw), with a bushy plume tail on a 6-bone chain.
// One design (the user's pick of pass 1, "C in B's colours"): the fox squirrel's real proportions — a pear body, a
// round head ≈ 1/4 of the sitting height, short rounded ears — with a big S-curved plume tail edged in crepe flecos
// and a curled tip; caramel and butter cream with pastel bands (a mint / pink / lilac collar and rings on the tail).
//   body    — ONE smooth implicit surface (../paper/sdf.ts): hips (the haunch), belly, a torso tube and a chest, a short
//             neck, a round head (cranium, full cheeks, a short blunt muzzle with a small domed nose pad), short rounded
//             cupped ears, thin arms with small clawed hands held at the chest, each hind leg one piece (an oval thigh
//             bulging off the hip, the shin folded down and back from the knee, the long foot flat on the ground), and
//             the tail: a fat tapered tube along a smoothed spine from the rump, back along the ground and up behind
//             the back in an S, flattened a little side to side (a plume). Everything is cut flat at the ground.
//             Ardilla space: +x forward (the nose), +y up (the ground is y = 0), +z the squirrel's left; world units
//             (the fox's), built at its real size, so tiles and region cells are the fox's.
//   regions — a 3D grid of regions painted per part, laid on the parts' own axes (the torso's
//             angle round its axis for back / flank / belly, the neck's axis for the collar, the tail's length for its
//             rings).
//   skin    — 23 bones (root at the hips, spine, neck, head, jaw, both ears, upper arm and forearm per side, thigh,
//             shin and foot per side, a 6-bone tail chain); softmax weights over part groups, the nearest leg only;
//             the legs are posed by two-bone IK from a toe target, the arms by IK to a wrist target when asked.
//   flaps   — sparse outline flaps on the back and haunches, and the tail's pale edge: flaps all round its silhouette
//             in the butter-cream edge colour (crepe flecos: many and big).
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
/** Mesher cell size: a small animal, so a fine cell (the murciélago's is 0.007), or the face's lips and slit and the
 * thin arms don't hold. */
const MESH_H = 0.005
/** The body's simplification: about half a mesher cell, the normals weighed 3; only the mouth's slit and lips, the
 * nostrils and the nose pad's edge are pinned (see lock in buildArdilla). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.0025, weights: { normal: 3, planeBias: 4, ink: 3 } }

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
interface Shape {
  /** the torso's spine [x, y, r] from the pelvis up to the shoulders (sitting up: it leans ~75° up from the ground) */
  torso: N3[]
  /** the masses (centre, radii): the hips (the haunch, world axes), the belly low in front and the chest (along the
   * torso's axis, across it, side to side) */
  hips: { c: V3; r: V3 }
  belly: { c: V3; r: V3 }
  chest: { c: V3; r: V3 }
  /** the short neck's spine [x, y, r] from the shoulders to the back of the head */
  neck: N3[]
  /** the head's centre (the cranium), pitch (+ = nose up), size (× the head-local numbers) and the face's stretch past
   * the stop (the muzzle's length) */
  head: V3
  pitch: number
  headK: number
  face: number
  /** the eyes' scale (EyeStyle.scale) and the ears' length (× the head's length: ≈ 0.36 in the photos) */
  eye: number
  ear: number
  /** the arm: shoulder → elbow → wrist (left side, z > 0) and their radii */
  arm: { pts: V3[]; r: number[] }
  /** the hind leg (left side): the hip joint, the knee, the ankle; the thigh (centre offset from the hip, radii); the
   * shin's radii at the knee and the ankle; the foot: heel and toe x (world), its radii at the heel, the ball and the
   * toe, and its flattening */
  hip: V3
  knee: V3
  ankle: V3
  thigh: { at: V3; r: V3 }
  shin: [number, number]
  foot: { heel: number; toe: number; r: [number, number, number]; flat: number }
  /** the tail's control points [x, y, r] from its root in the rump (a smooth curve is run through them) and its
   * side-to-side flattening (a plume: broad from the side) */
  tail: N3[]
  tailFlat: number
  /** how far the plume's top leans to one side (z; − = the squirrel's right), so head-on it shows as a plume beside
   * the head, not a column standing on it */
  tailLean: number
  /** the tail's flaps: the share kept and their scale (crepe flecos: many and big) */
  flecos: { keep: number; scale: number }
}

/** the fox squirrel's real proportions, sitting up (head top ≈ 0.6 of the fox's head height), with a big plume tail
 * edged in crepe flecos, its tip curled */
const SHAPE: Shape = {
  torso: [
    [-0.055, 0.135, 0.11],
    [-0.035, 0.26, 0.098],
    [-0.005, 0.37, 0.074],
  ],
  hips: { c: [-0.06, 0.125, 0], r: [0.13, 0.12, 0.118] },
  belly: { c: [-0.005, 0.2, 0], r: [0.12, 0.098, 0.1] },
  chest: { c: [0.008, 0.335, 0], r: [0.08, 0.072, 0.074] },
  neck: [
    [-0.002, 0.37, 0.068],
    [0.016, 0.42, 0.06],
    [0.03, 0.455, 0.056],
  ],
  head: [0.055, 0.515, 0],
  pitch: -0.12,
  headK: 0.31,
  face: 0.56,
  eye: 0.36,
  ear: 0.36,
  arm: {
    pts: [
      [0.03, 0.355, 0.06],
      [0.07, 0.255, 0.082],
      [0.135, 0.3, 0.042],
    ],
    r: [0.027, 0.02, 0.015],
  },
  hip: [-0.04, 0.125, 0.085],
  knee: [0.055, 0.14, 0.105],
  ankle: [-0.085, 0.032, 0.078],
  thigh: { at: [0.015, 0.0, 0.03], r: [0.1, 0.078, 0.058] },
  shin: [0.036, 0.024],
  foot: { heel: -0.115, toe: 0.095, r: [0.026, 0.026, 0.019], flat: 0.8 },
  tail: [
    [-0.14, 0.11, 0.038],
    [-0.245, 0.072, 0.072],
    [-0.345, 0.135, 0.108],
    [-0.36, 0.27, 0.124],
    [-0.33, 0.41, 0.128],
    [-0.32, 0.55, 0.12],
    [-0.36, 0.68, 0.104],
    [-0.45, 0.73, 0.084],
    [-0.525, 0.67, 0.064],
    [-0.51, 0.585, 0.046],
    [-0.455, 0.57, 0.032],
  ],
  tailFlat: 0.76,
  tailLean: -0.16,
  flecos: { keep: 0.8, scale: 1.45 },
}

// ── the head (head-local: x forward along the face, y up off it, z left) ─────────────────────────────────────
/** past this head-local x the face is stretched by the shape's `face` */
const FACE_X0 = 0.05
const CRANIUM_R: V3 = [0.2, 0.185, 0.19]
const FOREHEAD = { c: [0.1, 0.05, 0] as V3, r: [0.16, 0.12, 0.13] as V3, k: 0.07 }
/** full round cheeks (a squirrel's) */
const CHEEK = { c: [0.08, -0.07, 0.1] as V3, r: [0.16, 0.115, 0.09] as V3, k: 0.08 }
/** the face: a round tube narrowing toward the nose */
const FACE_TUBE: N3[] = [
  [0.08, -0.02, 0.13],
  [0.4, -0.05, 0.088],
]
/** a blunt muzzle end with whisker pads */
const MUZZLE_END = { c: [0.45, -0.065, 0] as V3, r: [0.09, 0.08, 0.085] as V3, k: 0.06 }
/** the nose pad: a small dome on the muzzle's tip */
const NOSE = { c: [0.505, -0.03, 0] as V3, r: [0.032, 0.032, 0.04] as V3, k: 0.022 }
const JAW_TUBE: N3[] = [
  [0.0, -0.125, 0.09],
  [0.44, -0.142, 0.066],
]
const CHIN = { c: [0.45, -0.16, 0] as V3, r: [0.056, 0.046, 0.054] as V3, k: 0.04 }
/** the head's length (head-local, cranium's back to nose tip) before the face's stretch */
const HEAD_BACK = 0.2
const NOSE_TIP = 0.557

/** the ears: short, broad and rounded (width ≈ 0.6 of the length), set high at the back of the skull, upright and a
 * little out, the cup open forward */
const EAR_BASE: V3 = [-0.06, 0.13, 0.09]
const EAR_DIR: V3 = [-0.25, 1, 0.38]
/** radius along the ear (× its length) */
const EAR_R: [number, number][] = [
  [0, 0.2],
  [0.2, 0.3],
  [0.45, 0.32],
  [0.68, 0.27],
  [0.86, 0.18],
  [1, 0.07],
]
const EAR_FLAT = 0.7
/** the cup: a narrower tube just in front of the face, sunk in (fractions of the ear's radius) */
const EAR_CUP = { r: 0.7, depth: 0.55 }
const EAR_CUP_SHADE = { dark: 0.3, depth: 0.008 }
const earCupEnv = (u: number) => smooth(0.08, 0.3, u) * (1 - smooth(0.78, 0.96, u))

// ── the design: every number derived from the shape ───────────────────────────────────────────────────────────
function design() {
  const S = SHAPE
  const HC = S.head
  const HK = S.headK
  const F = S.face
  const hc = Math.cos(S.pitch)
  const hs = Math.sin(S.pitch)
  const hdir = (l: V3): V3 => [l[0] * hc - l[1] * hs, l[0] * hs + l[1] * hc, l[2]]
  /** head-local → ardilla space (the face stretched past the stop) */
  const hat = (l: V3): V3 => add(HC, hdir([l[0] > FACE_X0 ? FACE_X0 + (l[0] - FACE_X0) * F : l[0], l[1], l[2]]), HK)
  const hr = (r: V3): V3 => mul(r, HK)
  /** ardilla space → head-local */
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
const nosePart = (D: Design) => ellipsoid('nose', D.hat(NOSE.c), D.fr(NOSE.r), NOSE.k * D.HK, D.HEAD_AXES)

interface Limb {
  /** the field's piece (every sub-part blended), and its sub-parts by name for painting and skinning */
  part: Part
  subs: Part[]
}

/** the hand's direction: on from the forearm, the fingers curled down (held at the chest) */
const handDir = (D: Design) => {
  const A = D.S.arm.pts
  return norm(add(norm(sub(A[2]!, A[1]!)), [0.25, -1.2, 0]))
}

/** The arm (a thin tapered tube shoulder → elbow → wrist), the hand (a small paddle) and four dark claws. */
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

/** Everything but the limbs and the tail (blended on after, see ardillaField). */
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
function ardillaField(body: Part[], legs: Part[], arms: Part[], tail: Part, tailRoot: V3): Field {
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
export const REGIONS = ['back', 'grizzle', 'flank', 'light', 'ring', 'inner', 'tail', 'band1', 'band2', 'band3', 'claw', 'sole'] as const
export type Region = (typeof REGIONS)[number]
/** regions without paper (plain colour): the claws and the soles */
export const BARE_REGIONS: Region[] = ['claw', 'sole']

/** The colours and where the markings go. */
interface PaletteSpec {
  colors: Record<Region, Rgb>
  /** the tail's pale edge: the colour of its outline flaps */
  tailEdge: Rgb
  /** the share of the back's cells drawn in `grizzle` (the grizzled coat) */
  grizzle: number
  /** the collar's bands up the neck from its root (each two tile rows) */
  collar: Region[]
  /** rings along the tail (from 0.28 of its length to the tip, each two tile rows, a gap between) */
  tailRings: Region[]
  /** the ears' backs: the coat ('flank') or a band */
  earBack: Region
}

const PALETTE: PaletteSpec = {
  colors: {
    // caramel and butter cream with pastel bands
    back: [0xc8, 0x84, 0x46],
    grizzle: [0xd8, 0x9c, 0x5e],
    flank: [0xe2, 0xa0, 0x5c],
    light: [0xfa, 0xea, 0xbe],
    ring: [0xff, 0xf6, 0xe2],
    inner: [0xf6, 0xb0, 0xb8],
    tail: [0xd4, 0x8a, 0x44],
    band1: [0x8e, 0xd8, 0xc0],
    band2: [0xf6, 0xa4, 0xc6],
    band3: [0xbc, 0xac, 0xec],
    claw: [0x4a, 0x30, 0x26],
    sole: [0x6a, 0x46, 0x36],
  },
  tailEdge: [0xfa, 0xea, 0xbe],
  grizzle: 0.18,
  collar: ['band1', 'band2', 'band3'],
  tailRings: ['band2', 'band1', 'band3'],
  earBack: 'flank',
}

/** a colour, for the page's eyes and lids */
export const coatColor = (r: Region): Rgb => PALETTE.colors[r]
export const ARDILLA_PAPER = (tileScale = 1): Paper => ({
  colors: REGIONS.map((r) => PALETTE.colors[r]),
  tileW: TILE_W * tileScale,
  tileH: TILE_H * tileScale,
  vox: VOX,
})

/** the collar: bands up the neck's axis from `at` (a fraction of the neck's frame), each `band` wide (two tile rows) */
const COLLAR = { from: -0.045, band: 0.05 }
/** the tail's rings: from `from` of its length, each `band` wide (world, two tile rows) with `gap` of tail between */
const TAIL_RINGS = { from: 0.3, band: 0.05, gap: 0.06 }
/** the eye ring: this far past the eye's socket (world: about a tile row) */
const EYE_RING = 0.022

const HEAD_NAMES = new Set(['cranium', 'forehead', 'cheek', 'face', 'muzzleEnd', 'nose', 'chin'])
const BODY_NAMES = new Set(['torso', 'hips', 'belly', 'chest'])
/** the parts the collar is painted over: the neck and the body round its root (a whole ring low on the neck, clear of
 * the chin) */
const COLLAR_NAMES = new Set(['neck', ...BODY_NAMES])
/** the tail must be this much nearer than the body to own a cell or a vertex (the blend's bulge on the back sits close
 * to the plume rising behind it) */
const TAIL_BIAS = 0.025

interface PaintCtx {
  D: Design
  P: PaletteSpec
  ears: readonly [Ear, Ear]
  tailLen: number
  /** the eyes' centres and their sockets' radii (the pale ring round them) */
  eyes: { c: V3; r: number }[]
}

/** Region layout, by part. `jit` is ±half a tile per region cell (for edges that step); `g` a hash per
 * cell (the grizzle). */
function regionOf(C: PaintCtx, name: string, info: PartInfo, p: V3, jit: number, g: number): Region {
  const { D, P } = C
  const [x, y, z] = p
  const side = z >= 0 ? 1 : -1
  const coat = (): Region => (g < P.grizzle ? 'grizzle' : 'back')
  if (name.startsWith('claw') || name.startsWith('toe')) return 'claw'
  if (name.startsWith('foot')) return y < 0.006 ? 'sole' : 'flank'
  if (name.startsWith('hand')) return 'flank'
  if (name.startsWith('shin')) return 'flank'
  if (name.startsWith('thigh')) {
    // the haunch: grizzled on its outside top, rufous below and inside
    return y > D.S.hip[1] - 0.01 + jit * 0.6 && z * side > D.S.hip[2] + 0.01 ? coat() : 'flank'
  }
  if (name.startsWith('upper')) return 'flank'
  if (name.startsWith('fore')) return 'flank'
  if (name === 'tail') {
    const along = info.t * C.tailLen
    const k = along - TAIL_RINGS.from * C.tailLen
    const per = TAIL_RINGS.band + TAIL_RINGS.gap
    const i = Math.floor(k / per)
    if (P.tailRings.length && k >= 0 && k - i * per < TAIL_RINGS.band && along < C.tailLen - 0.03) return P.tailRings[i % P.tailRings.length]!
    return 'tail'
  }
  if (name === 'earL' || name === 'earR') {
    const e = C.ears[name === 'earL' ? 0 : 1]
    if (inHollow(e, p)) return 'inner'
    const off = sub(p, e.base)
    if (dot(tangent(off, e.dir), e.fv) > 0.002) return 'inner'
    return P.earBack
  }
  // the eye ring, round each eye on the head
  if (HEAD_NAMES.has(name)) for (const e of C.eyes) if (dist3(...p, e.c) < e.r + EYE_RING) return 'ring'
  // the collar: whole rings up the neck's axis, over the neck and whatever meets it
  const s = D.neckS(p) * D.nlen
  const nOff: V3 = sub(sub(p, D.N0), mul(D.ndir, dot(sub(p, D.N0), D.ndir)))
  if (COLLAR_NAMES.has(name) && s > COLLAR.from && Math.hypot(...nOff) < D.S.neck[0]![2] + 0.045) {
    const k = s - COLLAR.from
    const i = Math.floor(k / COLLAR.band)
    if (k >= 0 && i < P.collar.length) return P.collar[i]!
  }
  if (HEAD_NAMES.has(name)) {
    const l = D.hlocal(p)
    // the throat and chin: light under a line along the jaw
    const under = -0.1 - 0.04 * smooth(0.25, 0.5, l[0]) + 0.02 * smooth(0.1, -0.1, l[0])
    if (l[1] + jit * 0.4 < under && name !== 'nose') return 'light'
    // the crown and the muzzle's top grizzled, the cheeks and the muzzle's sides rufous
    const crown = 0.02 + 0.1 * smooth(0.0, -0.2, l[0]) - 0.05 * smooth(0.25, 0.5, l[0])
    return l[1] + jit * 0.5 > crown ? coat() : 'flank'
  }
  if (name === 'neck') {
    // the throat: the neck's front, light; its back grizzled
    const o = sub(p, D.N0)
    const f = dot(o, [D.ndir[1], -D.ndir[0], 0])
    const r = Math.hypot(f, o[2])
    if (f > 0.4 * r) return 'light'
    return f < -0.3 * r ? coat() : 'flank'
  }
  if (BODY_NAMES.has(name)) {
    // round the torso's axis: the belly in front, the flanks, the back behind
    const o = sub(p, D.T0)
    const st = D.torsoS(p)
    const f = dot(o, D.tfwd)
    const a = Math.atan2(Math.abs(z), f)
    if (a + jit * 1.5 < 0.78 && st > -0.4) return 'light'
    return a + jit * 1.5 > 1.95 ? coat() : 'flank'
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
          const d = q.dist(...p) + (q.name === 'tail' ? TAIL_BIAS : 0)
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

export function regionAt(tiles: Tiles, p: V3): Region {
  const [ni, nj, nk] = tiles.dims
  const i = Math.min(ni - 1, Math.max(0, Math.floor((p[0] - tiles.min[0]) / VOX)))
  const j = Math.min(nj - 1, Math.max(0, Math.floor((p[1] - tiles.min[1]) / VOX)))
  const k = Math.min(nk - 1, Math.max(0, Math.floor((p[2] - tiles.min[2]) / VOX)))
  return REGIONS[tiles.data[i + ni * (j + nj * k)]!]!
}

// ── bones ───────────────────────────────────────────────────────────────────
/** root (at the hips) · spine (the chest, from the waist) · neck · head · jaw · ears · upper arm, forearm per side ·
 * thigh, shin, foot per side · six tail bones */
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
] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 3, 3, 3, 1, 1, 7, 8, 0, 0, 11, 12, 13, 14, 0, 17, 18, 19, 20, 21]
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
export const TAIL_BONES = [17, 18, 19, 20, 21, 22] as const
const TAIL_N = TAIL_BONES.length
/** where each tail bone starts along the tail (fraction of its length) */
const TAIL_AT = [0, 0.12, 0.27, 0.43, 0.6, 0.78]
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
  { below: 0.008, color: [0x4e, 0x34, 0x34] },
  { below: 0.0028, color: [0x3a, 0x1a, 0x22] },
  { below: -0.0045, color: [0x2a, 0x0e, 0x18] },
  { below: -0.02, color: [0x1c, 0x05, 0x0b] },
  { below: -0.06, color: [0x8a, 0x34, 0x48] },
  { below: -0.1, color: [0x2e, 0x24, 0x28] },
  { below: -0.14, color: [0x08, 0x05, 0x05] },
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
    JAW_SHUT: 2 * SLIT.h,
    JAW: { ramp: 0.004 * FS, rampBack: 0.06 * FS, fade: [0.24, 0.35] as [number, number], deep: { ramp: 0.014 * FS, from: 0.02 * FS, to: 0.036 * FS } },
    // (the lips' walls stay paper until a little way in: on this small face a dark rim along them read as a ragged
    // moustache; the thin ink line draws the shut mouth)
    WALL_INK: { lip: 0.02, lipTo: [0.004 * FS, 0.008 * FS] as [number, number], rim: 0.001, dark: [0.35, 0.6] as [number, number] },
    LIP_INK: { value: 0.005, bead: 0.0018 * FS },
    TONGUE: { from: 0.016 * FS, drop: 0.015 * FS, back: 0.445, k: 0.011 * FS },
    NOSTRIL_HEAD: mul([0.013, 0.01, 0.013], FS),
    NOSTRIL_TAIL: mul([0.018, 0.0075, 0.01], FS),
    NOSTRIL_DEPTH: 0.01 * FS,
    PAD_GROW: 0.003 * FS,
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
    // the cleft: dark in its groove
    if (near(cleft, p, 0.01) && cleft.dist(...p) < 0.0015 * FS) nk = Math.min(nk, -0.03)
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
  // the upper incisors: a pair seated in the roof of the mouth just behind the upper lip, their tips at the slit's
  // middle (shut, the lower lip covers them; open, they show)
  const mn = normals[Math.floor(normals.length / 2)]!
  const tUp = norm(tangent(up, mn))
  const teeth = {
    p: add(add(mouthMid, mn, -0.006 * FS - SLIT.h * 0.4), tUp, SLIT.h * 0.9),
    inward: mul(mn, -1),
    up: tUp,
    size: [0.0055 * FS * 1.4, 0.011 * FS * 1.4, 0.0035 * FS * 1.4] as V3,
  }
  return { eyes, sockets, nose: noseTip, mouth: line, front: mouthMid, teeth, carve, inkAt, lineAt, shadeAt, jawShare, pocketAt, K }
}

// ── flaps ───────────────────────────────────────────────────────────────────
/** the share of sampled flaps kept per bone (BONES order): the back (root, spine), the back of the neck, the thighs;
 * the tail's is the shape's (`flecos`); none on the head, jaw, ears, arms, shins or feet */
const FLAP_KEEP = [0.12, 0.12, 0.12, 0, 0, 0, 0, 0, 0, 0, 0, 0.14, 0.14, 0, 0, 0, 0]
/** a flap only where one bone holds this much of the skin (shared skin stretches under a rigid flap); the tail's bones
 * bend gently, so a little less there */
const FLAP_DOMINANT = { body: 0.95, tail: 0.8 }
const NO_FLAP: Region[] = ['light', 'ring', 'inner', 'claw', 'sole', 'band1', 'band2', 'band3']

function bodyFlaps(D: Design, body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, avoid: { p: V3; r: number }[], P: PaletteSpec): Flap[][] {
  const isTail = (b: number) => b >= TAIL_BONES[0] && b <= TAIL_BONES[TAIL_N - 1]!
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (avoid.some((a) => dist3(...p, a.p) < a.r)) return null
      const w = weights(p)
      const b = dominant(w)
      if (isTail(b)) {
        // the tail's pale edge, all round its silhouette (its root's fillet left bare)
        if (w[b]! < FLAP_DOMINANT.tail || w[TAIL_BONES[0]]! > 0.5) return null
        return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < D.S.flecos.keep ? P.tailEdge : null
      }
      const r = regionAt(tiles, p)
      if (NO_FLAP.includes(r)) return null
      if (w[b]! < FLAP_DOMINANT.body) return null
      const o = sub(p, D.T0)
      // the body: only its back (behind the torso's axis)
      if ((b === 0 || b === SPINE_BONE) && dot(o, D.tfwd) > -0.03) return null
      if (b === NECK_BONE && dot(sub(p, D.N0), [D.ndir[1], -D.ndir[0], 0]) > -0.01) return null
      if ((b === THIGH_BONES[0] || b === THIGH_BONES[1]) && Math.abs(p[2]) < D.S.hip[2] + 0.02) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < (FLAP_KEEP[b] ?? 0) ? P.colors[r] : null
    },
    (p) => {
      const b = dominant(weights(p))
      // the tail's flaps lie back along it (toward the tip)
      if (isTail(b)) return [-0.3, 1, 0]
      if (b === THIGH_BONES[0] || b === THIGH_BONES[1]) return [-0.3, -1, 0]
      return mul(D.tdir, -1)
    },
    17,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const b = dominant(weights(f.p))
    if (isTail(b)) f.scale *= D.S.flecos.scale
    else if (f.n[1] > 0.7) {
      f.scale *= 0.6
      f.lift *= 0.4
    }
    out[b]!.push(f)
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Ardilla {
  /** the whole body, skinned to BONES; it carries `ink`, `inkLine`, `shade` and `planeBias` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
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
  /** the hands' centres (rest pose; the eat clip's nut sits between them) */
  paws: V3[]
  /** the upper incisors (rest pose, on the head): the pair's centre, the mouth's inward and up, one tooth's size */
  teeth: { p: V3; inward: V3; up: V3; size: V3 }
  mouth: V3[]
  /** the sitting height to the ear tips, the head top (no ears), nose to tail tip (world), for the notes */
  size: { top: number; length: number }
}

function bounds(parts: Part[], pad: number): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, p.bc[i]! - p.br - pad)
      max[i] = Math.max(max[i]!, p.bc[i]! + p.br + pad)
    }
  min[1] = Math.max(min[1]!, -0.01)
  min[2] = Math.max(min[2]!, -0.24)
  max[2] = Math.min(max[2]!, 0.24)
  return { min, max }
}

/** the face's tiles prefer the forward plane (the face slopes, where up and forward tie) from the brow to the nose */
const FACE_BIAS = 0.7
const FACE_SPAN: [number, number, number, number] = [-0.2, -0.08, 0.56, 0.64]
const FACE_SIDE = 0.7
const EAR_BIAS = 0.4
const NECK_BIAS = 0.25

/** `simplify`: null keeps the mesher's full grid (?mesh=full). */
export function buildArdilla(flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null = null): Ardilla {
  const D = design()
  const P = PALETTE
  const eyeScale = D.S.eye
  const nose = nosePart(D)
  const ears = [earPart(D, 1), earPart(D, -1)] as const
  const core = bodyParts(D, ears, nose)
  const legs = [legPart(D, 1), legPart(D, -1)]
  const arms = [armPart(D, 1), armPart(D, -1)]
  const tail = tailPart(D)
  const tailRoot: V3 = [D.S.tail[0]![0], D.S.tail[0]![1], 0]
  const plain = ardillaField(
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
  const b = bounds([...core, ...legs.map((l) => l.part), tail, ...arms.map((a) => a.part)], 0.02)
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
  const flaps = bodyFlaps(D, body, tiles, flapSettings, weights, avoid, P)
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
  const tip = tailAt(D, 1)
  return {
    body: geo,
    tiles,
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
    mouth,
    size: { top, length: noseTip[0] - Math.min(tip[0], ...S.tail.map((q) => q[0] - q[2])) },
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface ArdillaPose {
  /** the root (the hips): offset (world) and pitch about the hips (rad, + = leaning back, − = tipping forward) */
  x: number
  y: number
  pitch: number
  /** a breath (a tiny swell) */
  breath: number
  /** the chest's bend at the waist (+ = back), the neck's raise and the head's nod (+ = up), the head's turn */
  spine: number
  neck: number
  nod: number
  headYaw: number
  /** the jaw: open (rad) and a sideways grind */
  jaw: number
  jawSide: number
  /** per ear [left, right]: lean back, tip out */
  earBack: [number, number]
  earOut: [number, number]
  /** per arm: swing at the shoulder (+ = forward and up), out to the side, bend at the elbow (+ = the hand up) */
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
  /** the tail: its first bone's turn against the root's pitch (+ = back and down), each later bone's bend (+ = toward
   * the back of the curl), and each bone's swing to the side */
  tail: number[]
  tailSide: number[]
}

const zeros = () => [0, 0, 0, 0, 0, 0]
export const FROZEN: ArdillaPose = {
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
export interface ArdillaAmount {
  legs: number
  body: number
  head: number
  ears: number
  arms: number
  tail: number
  rate: number
}
export const ARDILLA_AMOUNT: ArdillaAmount = { legs: 1, body: 1, head: 1, ears: 1, arms: 1, tail: 1, rate: 1 }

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

/** one bound (s) */
export const BOUND = 0.56
/** the lope's body: tipped forward about the hips until the back is near level, the head held up and forward */
const LOPE = { pitch: -1.12, y: 0.05, neck: 0.55, nod: 0.45 }
/** the lope's tail: the rising part turned back (bone 1), the curl opened out, so it streams out behind */
const BOUND_TAIL = [0, 1.0, 0.1, -0.1, -0.22, -0.28]

/**
 * The bound, on the spot: the squirrel's half-bound. Tipped forward onto all fours, it pushes off the hind feet (0)
 * and stretches out in the air, lands on the fore paws (–0.3), the back arches as the hind feet swing forward past
 * them and land ahead of the paws (–0.62), the fore paws lift and reach forward, and it pushes off again. The tail
 * streams back and undulates a beat behind the body.
 */
export function boundPose(t: number, headYaw = 0, a: ArdillaAmount = ARDILLA_AMOUNT): ArdillaPose {
  const u = (((t * a.rate) / BOUND) % 1 + 1) % 1
  const L = a.legs
  // the body's height and its arch (spine + = the chest back up: flexed when the hind feet come forward)
  const y = loop(
    [
      [0, 0.04],
      [0.15, 0.085],
      [0.3, 0.035],
      [0.5, 0.02],
      [0.7, 0.03],
      [0.85, 0.035],
      [1, 0.04],
    ],
    u,
  )
  const pitch = loop(
    [
      [0, -0.06],
      [0.18, -0.14],
      [0.35, -0.2],
      [0.55, 0.06],
      [0.75, 0.12],
      [1, -0.06],
    ],
    u,
  )
  const arch = loop(
    [
      [0, -0.12],
      [0.2, -0.14],
      [0.45, 0.12],
      [0.62, 0.22],
      [0.8, 0.06],
      [1, -0.12],
    ],
    u,
  )
  // the hind toes: pushed back at the push-off, swung forward past the paws to land ahead
  const toeX = loop(
    [
      [0, -0.06],
      [0.12, -0.1],
      [0.3, -0.02],
      [0.5, 0.17],
      [0.62, 0.24],
      [0.85, 0.12],
      [1, -0.06],
    ],
    u,
  )
  const toeY = loop(
    [
      [0, 0.0],
      [0.08, 0.03],
      [0.25, 0.08],
      [0.45, 0.07],
      [0.6, 0.0],
      [0.9, 0.0],
      [1, 0.0],
    ],
    u,
  )
  const foot = loop(
    [
      [0, -0.6],
      [0.12, -0.45],
      [0.35, 0.1],
      [0.6, 0],
      [0.85, -0.2],
      [1, -0.6],
    ],
    u,
  )
  // the fore paws: on the ground from the landing to the hind feet's, reaching forward in the air
  const paw = (ph: number) => {
    const v = (u + ph + 1) % 1
    const px = loop(
      [
        [0, 0.36],
        [0.3, 0.33],
        [0.45, 0.24],
        [0.6, 0.15],
        [0.75, 0.26],
        [1, 0.36],
      ],
      v,
    )
    const py = loop(
      [
        [0, 0.07],
        [0.25, 0.03],
        [0.3, 0.018],
        [0.6, 0.018],
        [0.72, 0.05],
        [1, 0.07],
      ],
      v,
    )
    return [px, py] as const
  }
  const pL = paw(0)
  const pR = paw(-0.04)
  const tailWave = (i: number) => Math.sin(2 * Math.PI * (u - 0.12 * i))
  return {
    ...FROZEN,
    x: 0,
    y: a.body * (LOPE.y + y),
    pitch: a.body * (LOPE.pitch + pitch),
    spine: a.body * arch,
    neck: a.head * (LOPE.neck - 0.3 * arch),
    nod: a.head * (LOPE.nod - 0.25 * pitch + 0.04 * Math.sin(2 * Math.PI * u)),
    headYaw,
    earBack: pair(a.ears * 0.3),
    armIK: pair(a.arms),
    pawX: [pL[0], pR[0]],
    pawY: [pL[1], pR[1]],
    toeX: pair(toeX * L),
    toeY: pair(toeY * L),
    foot: pair(foot * L),
    // the tail turned back to stream out behind, straightened, undulating a beat behind the body
    tail: [0.38 * a.tail, ...[1, 2, 3, 4, 5].map((i) => a.tail * (BOUND_TAIL[i]! + 0.12 * tailWave(i)))],
    tailSide: zeros(),
  }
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

/** a tail flick: a quick S-wave up the tail, once at `at` (s), lasting `len` */
const flick = (t: number, at: number, len = 0.5) => {
  const x = (t - at) / len
  return x > 0 && x < 1 ? Math.sin(x * Math.PI) : 0
}
/** the tail's bends for a flick of strength k at phase ph (a wave travelling to the tip) */
const flickTail = (k: number, t: number, hz = 7): number[] => [0, 1, 2, 3, 4, 5].map((i) => (i === 0 ? 0.06 * k : k * 0.16 * Math.sin(2 * Math.PI * hz * t - 0.9 * i)))

/** one idle loop (s) */
export const IDLE = 8

/**
 * Sitting up: a quick breath, the head snapping round in quick turns and holding (a squirrel's look-out), the nose
 * twitching, the tail flicking in short bursts, the paws held at the chest.
 */
export function idlePose(t: number, headYaw = 0, a: ArdillaAmount = ARDILLA_AMOUNT): ArdillaPose {
  const u = (((t * a.rate) % IDLE) + IDLE) % IDLE
  const breath = Math.sin((2 * Math.PI * t) / 1.6)
  // quick head turns: snapped (short eases), then held still
  const look = keyed(
    [
      [0, 0],
      [0.9, 0],
      [1.0, 0.55],
      [2.2, 0.55],
      [2.3, -0.35],
      [3.4, -0.35],
      [3.5, 0.15],
      [5.2, 0.15],
      [5.32, -0.5],
      [6.4, -0.5],
      [6.55, 0],
    ],
    u,
  )
  const tilt = keyed(
    [
      [3.5, 0],
      [3.6, 0.12],
      [5.1, 0.12],
      [5.2, 0],
    ],
    u,
  )
  const tw = keyed(
    [
      [1.8, 0],
      [1.85, 1],
      [2.2, 1],
      [2.25, 0],
      [6.0, 0],
      [6.05, 1],
      [6.4, 1],
      [6.45, 0],
    ],
    u,
  )
  const twitch = tw * 0.03 * Math.max(0, Math.sin(2 * Math.PI * 9 * t))
  const fl = flick(u, 1.4, 0.6) + flick(u, 4.3, 0.45) + 0.7 * flick(u, 4.85, 0.4)
  const ft = flickTail(a.tail * fl, t)
  return {
    ...FROZEN,
    y: a.body * -0.002 * (1 - breath),
    breath: 1 + a.body * 0.014 * breath,
    spine: a.body * 0.012 * breath,
    neck: a.head * 0.02 * breath,
    nod: a.head * (twitch + tilt * 0.4),
    headYaw: headYaw + a.head * look,
    earBack: pair(a.ears * 0.08 * Math.abs(look)),
    shoulder: pair(a.arms * 0.03 * breath),
    elbow: pair(a.arms * 0.04 * breath),
    tail: ft.map((v, i) => v + (i === 0 ? a.tail * 0.02 * breath : 0)),
    tailSide: [0, 1, 2, 3, 4, 5].map((i) => a.tail * 0.06 * fl * Math.sin(2 * Math.PI * 5 * t - i)),
  }
}

/** one feed (s): the nut up to the mouth in both paws, the head down to it, gnawing, a turn of the nut, more gnawing,
 * a look round */
export const EAT = 6
/** the wrists' place at the mouth (from the bite point, world): a little below and in front, so the nut held above
 * them meets the lips */
const EAT_PAW = { x: -0.004, y: -0.05 }
const JAW_OPEN = { bite: 0.6, gnaw: [0.18, 0.42] as [number, number] }

/**
 * Eating a nut: the paws bring a paper acorn up to the mouth (–0.8 s), the head dips to it, the jaw opens wide and
 * gnaws (quick open–shut chews, –2.6 s), the paws turn the nut, a wide bite and more gnawing (–4.6 s), then the head
 * comes up for a look round while chewing, the nut still held.
 */
export function eatPose(t: number, headYaw = 0, a: ArdillaAmount = ARDILLA_AMOUNT): ArdillaPose {
  const u = (t * a.rate) % EAT
  const hold = keyed(
    [
      [0, 0],
      [0.8, 1],
      [5.4, 1],
      [6, 0],
    ],
    u,
  )
  const dip = keyed(
    [
      [0.3, 0],
      [0.9, 1],
      [4.6, 1],
      [5.0, 0.2],
      [5.8, 0],
    ],
    u,
  )
  const gnawOn = smooth(0.9, 1.05, u) * (1 - smooth(2.5, 2.65, u)) + smooth(3.15, 3.3, u) * (1 - smooth(4.5, 4.65, u))
  const g = 0.5 - 0.5 * Math.cos(2 * Math.PI * 4.2 * (u - 0.9))
  const wide = keyed(
    [
      [2.7, 0],
      [2.85, 1],
      [3.1, 1],
      [3.2, 0],
    ],
    u,
  )
  const chew = smooth(4.9, 5.1, u) * (1 - smooth(5.8, 6, u)) * (0.5 - 0.5 * Math.cos(2 * Math.PI * 3 * u))
  const turn = keyed(
    [
      [2.55, 0],
      [2.95, 1],
      [3.2, 1],
    ],
    u,
  )
  const look = keyed(
    [
      [4.8, 0],
      [4.9, 0.4],
      [5.4, 0.4],
      [5.5, 0],
    ],
    u,
  )
  const breath = Math.sin((2 * Math.PI * t) / 1.6)
  const jaw = gnawOn * (JAW_OPEN.gnaw[0] + (JAW_OPEN.gnaw[1] - JAW_OPEN.gnaw[0]) * g) + wide * JAW_OPEN.bite + chew * 0.1
  return {
    ...FROZEN,
    breath: 1 + 0.01 * breath,
    spine: a.body * -0.08 * dip,
    neck: a.head * -0.12 * dip,
    nod: a.head * (-0.32 * dip + 0.04 * wide),
    headYaw: headYaw * (1 - dip) + a.head * look,
    jaw: a.head * jaw,
    jawSide: a.head * 0.04 * chew * Math.sin(2 * Math.PI * 3 * u),
    earBack: pair(a.ears * 0.1 * dip),
    // the paws up at the mouth (IK), the nut held between them
    armIK: pair(a.arms * hold),
    pawMouth: 1,
    mouthX: EAT_PAW.x + 0.006 * turn,
    mouthY: EAT_PAW.y - 0.004 * g * gnawOn,
    tail: [0, ...[1, 2, 3, 4, 5].map((i) => a.tail * 0.04 * Math.sin(2 * Math.PI * 0.6 * t - i))],
  }
}

/** one alarm (s) */
export const ALARM = 4.4

/**
 * The alarm: it sits up tall and stiff, the head snapping toward the threat, the paws pressed to the chest, and
 * chatters (the jaw clattering in bursts) while the tail flags — hard flicks rippling up from the root, again and
 * again — then settles.
 */
export function alarmPose(t: number, headYaw = 0, a: ArdillaAmount = ARDILLA_AMOUNT): ArdillaPose {
  const u = (t * a.rate) % ALARM
  const tall = keyed(
    [
      [0, 0],
      [0.25, 1],
      [3.8, 1],
      [4.4, 0],
    ],
    u,
  )
  const snap = keyed(
    [
      [0.1, 0],
      [0.2, 0.45],
      [2.0, 0.45],
      [2.1, 0.1],
      [3.6, 0.1],
      [4.2, 0],
    ],
    u,
  )
  // the chatter: bursts of fast jaw clacks
  const burst = smooth(0.4, 0.5, u) * (1 - smooth(1.3, 1.4, u)) + smooth(2.3, 2.4, u) * (1 - smooth(3.3, 3.4, u))
  const clack = burst * Math.max(0, Math.sin(2 * Math.PI * 11 * t))
  // the tail flagging: a hard flick every 0.36 s while alarmed
  const flagOn = smooth(0.3, 0.5, u) * (1 - smooth(3.6, 3.9, u))
  const ph = (u % 0.36) / 0.36
  const flag = flagOn * Math.sin(ph * Math.PI) ** 2
  return {
    ...FROZEN,
    y: a.body * 0.012 * tall,
    pitch: a.body * 0.08 * tall,
    breath: 1 + 0.02 * burst * Math.sin(2 * Math.PI * 11 * t),
    spine: a.body * (0.06 * tall + 0.02 * clack),
    neck: a.head * 0.1 * tall,
    nod: a.head * (0.06 * tall - 0.08 * snap * 0),
    headYaw: headYaw * (1 - tall) + a.head * snap,
    jaw: a.head * 0.22 * clack,
    earBack: pair(a.ears * -0.1 * tall),
    earOut: pair(a.ears * -0.06 * tall),
    shoulder: pair(a.arms * 0.12 * tall),
    elbow: pair(a.arms * 0.35 * tall),
    // the tail flagged: lifted, its curl thrown up and back with each flick
    tail: [0, 1, 2, 3, 4, 5].map((i) => a.tail * (i === 0 ? -0.08 * tall + 0.12 * flag : (0.22 - 0.03 * i) * flag * Math.sin(Math.PI * (ph * 2 - i * 0.12)) - 0.05 * tall)),
    tailSide: [0, 1, 2, 3, 4, 5].map((i) => a.tail * 0.05 * flag * Math.sin(2 * Math.PI * (ph - i * 0.1))),
  }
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
export function applyPose(bones: THREE.Bone[], pose: ArdillaPose, rig: { pivots: V3[]; toes: V3[]; wrists: V3[]; bite: V3; jawRest: V3 }) {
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
