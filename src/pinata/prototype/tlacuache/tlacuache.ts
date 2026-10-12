// PROTOTYPE — el tlacuache, the piñata opossum of the garden (Didelphis virginiana, Mexico's tlacuache, the marsupial
// of the Aztec story that stole fire for people), built procedurally once, then posed by bones. Built from the rata
// (its quadruped plan, the slit mouth through the muzzle with the jaw pressed shut at rest, the leg IK from a toe
// target and the arm IK to a paw target, the 8-bone tail chain), with a long gape and rows of small teeth.
// From the photos (docs/reference/animals/tlacuache): a low hunched body, broadest and highest at the hips, a long
// conical snout ending in a pink nose that overhangs the mouth, a white face, round bare black ears with pale tips set
// on the crown's corners (about a third of the head's length), small dark eyes, short legs black to the wrists with
// pink five-fingered hands (the hind foot with an opposable thumb), and a bare scaly tail about as long as the body,
// dark at its root and pale after, carried off the ground; the mouth runs back nearly under the eye and opens ~50°
// on many small teeth.
//   shape   — the real Virginia opossum (the user's pick, pass 2): low and hunched, the long pointed snout, the tail as
//             long as the body held in a low arc.
//   colours — its real ones: grizzled grey with a white face, a grey smudge round the eyes, black ears with white tips,
//             black legs, pink hands, feet, nose and tail, the tail black at the root.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): hips, belly and chest along a torso tube, a short neck,
//             the head (cranium, cheeks, a tapering snout to the nose pad), round thin cupped ears, the fore legs (a
//             tapered arm to a star hand of five fingers), each hind leg one piece (thigh, shin, a flat foot with four
//             toes and an inward thumb), and the tail along a smoothed spine. Cut flat at the ground.
//             Tlacuache space: +x forward (the nose), +y up (the ground is y = 0), +z the animal's left; world units
//             (the fox's), built at its real size, so tiles stay the fox's.
//   skin    — 25 bones (root at the hips, spine, neck, head, jaw, both ears, upper arm and forearm per side, thigh,
//             shin and foot per side, an 8-bone tail chain).
//   face    — small eyes flush in sockets inside a dark smudge, comma nostrils on the pink nose pad, one long mouth
//             slit along the snout from under the eye to the nose (dark inside, see-through when open), rows of small
//             teeth on the head and the jaw seated behind the lips, whiskers as thin paper cards.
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
/** The body's simplification: about half a mesher cell, the normals weighed 3; only the mouth's slit and lips, the
 * nostrils and the nose pad's edge are pinned. */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.0034, weights: { normal: 3, planeBias: 4, ink: 3 } }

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
  /** the mesher's cell (a bigger body a little coarser, so it bakes in seconds) */
  meshH: number
  /** the torso's spine [x, y, r] from the pelvis to the shoulders */
  torso: N3[]
  /** the masses (centre, radii): the hips (world axes), the belly and the chest (along the torso's axis) */
  hips: { c: V3; r: V3 }
  belly: { c: V3; r: V3 }
  chest: { c: V3; r: V3 }
  /** the short neck's spine [x, y, r] from the shoulders to the back of the head */
  neck: N3[]
  /** the head's centre (the cranium), pitch (+ = nose up), size (× the head-local numbers) and the face's stretch past
   * the stop (the snout's length); `snout` thins (< 1) or fattens the snout's far end */
  head: V3
  pitch: number
  headK: number
  face: number
  snout: number
  /** the eyes' scale (EyeStyle.scale), the ears' length (× the head's length) and flattening (front to back) */
  eye: number
  ear: number
  earFlat: number
  /** the fore leg: shoulder → elbow → wrist (left side, z > 0), their radii, the hand's direction off the wrist */
  arm: { pts: V3[]; r: number[]; paw: V3 }
  /** the hind leg (left side): hip joint, knee, ankle; the thigh (centre offset from the hip, radii); the shin's radii
   * at the knee and the ankle; the foot: heel and toe x, its radii at the heel, the ball and the toe, its flattening */
  hip: V3
  knee: V3
  ankle: V3
  thigh: { at: V3; r: V3 }
  shin: [number, number]
  foot: { heel: number; toe: number; r: [number, number, number]; flat: number }
  /** the tail's control points [x, y, r] from its root in the rump (a smooth curve is run through them), and how far
   * its far end swings to the animal's left (z) */
  tail: N3[]
  tailLean: number
  /** the outline flaps kept on the back and the cheeks (the guard hairs; 0 = none) */
  fringe: number
  /** the whiskers' length (world) */
  whisker: number
  /** the amble's stride (world, each way) */
  stride: number
}

/** The real Virginia opossum (photos 01, 06): nose to rump ≈ 1.25, the back highest over the hips (≈ 0.5), low
 * and hunched, the long conical snout (face 1.35, thinned 0.78), small eyes, round ears ≈ a third of the head, short
 * legs, the bare tail ≈ the body's length carried in a low arc off the ground */
const SHAPE_A: Shape = {
  meshH: 0.0072,
  torso: [
    [-0.33, 0.34, 0.17],
    [-0.1, 0.33, 0.175],
    [0.13, 0.29, 0.135],
  ],
  hips: { c: [-0.32, 0.33, 0], r: [0.23, 0.19, 0.2] },
  belly: { c: [-0.1, 0.3, 0], r: [0.23, 0.16, 0.19] },
  chest: { c: [0.13, 0.28, 0], r: [0.14, 0.14, 0.14] },
  neck: [
    [0.15, 0.29, 0.115],
    [0.22, 0.3, 0.1],
    [0.27, 0.305, 0.092],
  ],
  head: [0.33, 0.305, 0],
  pitch: -0.14,
  headK: 0.56,
  face: 1.35,
  snout: 0.78,
  eye: 0.36,
  ear: 0.3,
  earFlat: 0.5,
  arm: {
    pts: [
      [0.12, 0.25, 0.1],
      [0.085, 0.145, 0.118],
      [0.165, 0.045, 0.112],
    ],
    r: [0.056, 0.04, 0.028],
    paw: [1, -0.3, 0],
  },
  hip: [-0.33, 0.27, 0.13],
  knee: [-0.22, 0.16, 0.155],
  ankle: [-0.38, 0.05, 0.14],
  thigh: { at: [0.02, -0.01, 0.025], r: [0.16, 0.14, 0.085] },
  shin: [0.056, 0.035],
  foot: { heel: -0.42, toe: -0.2, r: [0.035, 0.034, 0.029], flat: 0.8 },
  tail: [
    [-0.5, 0.34, 0.058],
    [-0.64, 0.28, 0.05],
    [-0.79, 0.21, 0.04],
    [-0.95, 0.165, 0.032],
    [-1.1, 0.155, 0.026],
    [-1.24, 0.175, 0.02],
    [-1.35, 0.215, 0.016],
  ],
  tailLean: 0.1,
  fringe: 0.2,
  whisker: 0.2,
  stride: 0.07,
}

/** A shape grown about the origin (every world length, the head and the eyes with it; the mesher's cell by √k, so a
 * bigger body keeps its bake time). The numbers above were drawn at the rata's size; grown, the tlacuache reads about
 * 0.6 of the fox's body length beside it. */
function grow(S: Shape, k: number): Shape {
  const v = (p: V3): V3 => mul(p, k)
  const n = (q: N3[]): N3[] => q.map(([x, y, r]) => [x * k, y * k, r * k])
  return {
    ...S,
    meshH: S.meshH * Math.sqrt(k),
    torso: n(S.torso),
    hips: { c: v(S.hips.c), r: v(S.hips.r) },
    belly: { c: v(S.belly.c), r: v(S.belly.r) },
    chest: { c: v(S.chest.c), r: v(S.chest.r) },
    neck: n(S.neck),
    head: v(S.head),
    headK: S.headK * k,
    eye: S.eye * k,
    arm: { pts: S.arm.pts.map(v), r: S.arm.r.map((r) => r * k), paw: S.arm.paw },
    hip: v(S.hip),
    knee: v(S.knee),
    ankle: v(S.ankle),
    thigh: { at: v(S.thigh.at), r: v(S.thigh.r) },
    shin: [S.shin[0] * k, S.shin[1] * k],
    foot: { ...S.foot, heel: S.foot.heel * k, toe: S.foot.toe * k, r: [S.foot.r[0] * k, S.foot.r[1] * k, S.foot.r[2] * k] },
    tail: n(S.tail),
    tailLean: S.tailLean * k,
    whisker: S.whisker * k,
    stride: S.stride * k,
  }
}

const SHAPE = grow(SHAPE_A, 1.3)

// ── the head (head-local: x forward along the face, y up off it, z left) ─────────────────────────────────────
/** past this head-local x the face is stretched by the shape's `face` */
const FACE_X0 = 0.05
const CRANIUM_R: V3 = [0.2, 0.185, 0.19]
const FOREHEAD = { c: [0.1, 0.05, 0] as V3, r: [0.16, 0.12, 0.13] as V3, k: 0.07 }
/** cheeks: the white cheek ruff, the head widest here before it tapers to the snout */
const CHEEK = { c: [0.06, -0.06, 0.095] as V3, r: [0.15, 0.11, 0.085] as V3, k: 0.08 }
/** the face: a round tube narrowing toward the nose (its far radius × the shape's `snout`) */
const FACE_TUBE: N3[] = [
  [0.08, -0.02, 0.125],
  [0.4, -0.05, 0.08],
]
/** the snout's end, under the nose pad */
const MUZZLE_END = { c: [0.45, -0.065, 0] as V3, r: [0.085, 0.07, 0.072] as V3, k: 0.06 }
/** the nose pad: a pink dome on the snout's tip, overhanging the mouth a little */
const NOSE = { c: [0.51, -0.03, 0] as V3, r: [0.042, 0.04, 0.048] as V3, k: 0.022 }
const JAW_TUBE: N3[] = [
  [0.0, -0.125, 0.09],
  [0.44, -0.14, 0.064],
]
const CHIN = { c: [0.44, -0.155, 0] as V3, r: [0.054, 0.044, 0.052] as V3, k: 0.04 }
/** the head's length (head-local, cranium's back to nose tip) before the face's stretch */
const HEAD_BACK = 0.2
const NOSE_TIP = 0.56

/** the ears: round and thin, set on the crown's corners just behind the eyes, standing up and out, the cup open
 * forward and out */
const EAR_BASE: V3 = [-0.06, 0.13, 0.11]
const EAR_DIR: V3 = [-0.15, 1, 0.6]
/** radius along the ear (× its length): a round leaf, fullest past the middle, a round top */
const EAR_R: [number, number][] = [
  [0, 0.26],
  [0.18, 0.38],
  [0.42, 0.45],
  [0.64, 0.44],
  [0.82, 0.36],
  [0.95, 0.21],
  [1, 0.08],
]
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
  /** head-local → body space (the face stretched past the stop) */
  const hat = (l: V3): V3 => add(HC, hdir([l[0] > FACE_X0 ? FACE_X0 + (l[0] - FACE_X0) * F : l[0], l[1], l[2]]), HK)
  const hr = (r: V3): V3 => mul(r, HK)
  /** body space → head-local */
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

/** One ear: a short round cone chain rising up and out from the crown's corner, flattened front to back, its face
 * cupped by a narrower tube sunk into it (a real hollow with a raised rim). */
function earPart(D: Design, side: 1 | -1): Ear {
  const len = D.S.ear * D.headLen
  const base = D.hat([EAR_BASE[0], EAR_BASE[1], EAR_BASE[2] * side])
  const d = norm([EAR_DIR[0], EAR_DIR[1], EAR_DIR[2] * side])
  // the cupped face looks forward and a little out
  const fv = norm(tangent([1, 0.05, 0.35 * side], d))
  const n = 10
  const pts: V3[] = []
  const radii: number[] = []
  for (let s = 0; s <= n; s++) {
    const u = s / n
    pts.push(add(add(base, d, len * u), fv, -0.1 * len * u * u))
    radii.push(lerpTable(EAR_R, u) * len)
  }
  const solid = squashed(tube(side === 1 ? 'earL' : 'earR', pts, radii, 0.02, fv), base, fv, D.S.earFlat)
  const cupR = radii.map((R) => R * EAR_CUP.r)
  const cupPts = pts.map((p, s): V3 => add(p, fv, radii[s]! * D.S.earFlat + cupR[s]! - radii[s]! * EAR_CUP.depth * earCupEnv(s / n)))
  const cup = tube('cup', cupPts, cupR, 0)
  return { part: { ...solid, dist: (x, y, z) => -smin(-solid.dist(x, y, z), cup.dist(x, y, z), 0.005) }, solid, cup, base, dir: d, fv, len }
}

function headParts(D: Design, nose: Part): Part[] {
  const { hat, hr, fr, HEAD_AXES, HC, HK, hdir, S } = D
  const parts: Part[] = []
  parts.push(ellipsoid('cranium', HC, hr(CRANIUM_R), 0.1, HEAD_AXES))
  parts.push(ellipsoid('forehead', hat(FOREHEAD.c), hr(FOREHEAD.r), FOREHEAD.k * HK, HEAD_AXES))
  for (const side of [1, -1]) parts.push(ellipsoid('cheek', hat([CHEEK.c[0], CHEEK.c[1], CHEEK.c[2] * side]), hr(CHEEK.r), CHEEK.k * HK, HEAD_AXES))
  const faceR = [FACE_TUBE[0]![2], FACE_TUBE[1]![2] * S.snout]
  const faceTube = tube(
    'face',
    FACE_TUBE.map(([x, y]) => hat([x, y, 0])),
    faceR.map((r) => r * HK),
    0.07 * HK,
    hdir([0, 1, 0]),
  )
  parts.push(squashed(faceTube, HC, [0, 0, 1], 0.85))
  const me = MUZZLE_END.r
  parts.push(ellipsoid('muzzleEnd', hat(MUZZLE_END.c), fr([me[0], me[1] * S.snout, me[2] * S.snout]), MUZZLE_END.k * HK, HEAD_AXES))
  parts.push(nose)
  const jawR = [JAW_TUBE[0]![2], JAW_TUBE[1]![2] * S.snout]
  const jaw = tube(
    'chin',
    JAW_TUBE.map(([x, y]) => hat([x, y, 0])),
    jawR.map((r) => r * HK),
    0.07 * HK,
    hdir([0, 1, 0]),
  )
  parts.push(squashed(jaw, HC, [0, 0, 1], 0.88))
  parts.push(ellipsoid('chin', hat(CHIN.c), fr([CHIN.r[0], CHIN.r[1] * S.snout, CHIN.r[2] * S.snout]), CHIN.k * HK, HEAD_AXES))
  return parts
}
/** the nose pad keeps its round dome however short the face */
const nosePart = (D: Design) => ellipsoid('nose', D.hat(NOSE.c), D.hr([NOSE.r[0] * Math.max(D.S.face, 0.9), NOSE.r[1], NOSE.r[2]]), NOSE.k * D.HK, D.HEAD_AXES)

interface Limb {
  /** the field's piece (every sub-part blended), and its sub-parts by name for painting and skinning */
  part: Part
  subs: Part[]
}

/** the hand's direction off the wrist */
const handDir = (D: Design) => norm(D.S.arm.paw)

/** The fore leg (a tapered tube shoulder → elbow → wrist), the palm (a small paddle) and five fingers splayed in a
 * star (the opossum's pink hand). */
function armPart(D: Design, side: 1 | -1): Limb {
  const A = D.S.arm
  const s = side === 1 ? 'L' : 'R'
  const pts = A.pts.map((p): V3 => [p[0], p[1], p[2] * side])
  const upper = tube(`upper${s}`, [pts[0]!, pts[1]!], [A.r[0]!, A.r[1]!], 0)
  const fore = tube(`fore${s}`, [pts[1]!, pts[2]!], [A.r[1]!, A.r[2]!], 0)
  const down = handDir(D)
  const r = A.r[2]!
  const hc = add(pts[2]!, down, r * 0.9)
  const hand = ellipsoid(`hand${s}`, hc, [r * 1.3, r * 0.85, r * 1.25], 0, [down, norm(cross([0, 0, 1], down)), [0, 0, 1]])
  const fingers: Part[] = []
  for (let i = 0; i < 5; i++) {
    // fanned from the thumb (out, back) through the middle finger (forward) to the little finger (in)
    const a = (i - 2) * 0.5 * side
    const fd = norm([Math.cos(a) * down[0], -0.25, Math.sin(a)])
    const root = add(hc, fd, r * 0.8)
    const tip = add(root, fd, r * (i === 2 ? 1.05 : 0.85))
    fingers.push(tube(`finger${s}`, [root, [tip[0], Math.max(r * 0.28, tip[1]), tip[2]]], [r * 0.34, r * 0.26], 0))
  }
  const subs = [upper, fore, hand, ...fingers]
  return {
    subs,
    part: {
      ...upper,
      name: `arm${s}`,
      br: Math.hypot(...sub(hc, upper.bc)) + upper.br + 0.06,
      dist: (x, y, z) => {
        let d = smin(upper.dist(x, y, z), fore.dist(x, y, z), 0.015)
        d = smin(d, hand.dist(x, y, z), 0.01)
        for (const c of fingers) d = smin(d, c.dist(x, y, z), 0.005)
        return d
      },
    },
  }
}

/** The hind leg: the oval thigh bulging off the hip (the haunch), the shin from the knee down and back to the ankle,
 * the flat foot from the heel to the toe (the sole cut flat), four toes forward and the opposable thumb turned in. */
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
  const toes: Part[] = []
  for (const dz of [-0.6, -0.2, 0.2, 0.6]) {
    const root: V3 = [F.toe - F.r[2] * 1.1, F.r[2] * F.flat * 0.8, fz + dz * F.r[2]]
    toes.push(tube(`toe${s}`, [root, [F.toe + 0.012, F.r[2] * 0.3, fz + dz * F.r[2] * 1.5]], [F.r[2] * 0.36, F.r[2] * 0.26], 0))
  }
  // the thumb: off the inner side of the ball of the foot, turned in and a little back
  const tRoot: V3 = [F.toe - F.r[2] * 2.2, F.r[2] * F.flat * 0.8, fz - side * F.r[2] * 0.7]
  toes.push(tube(`toe${s}`, [tRoot, [tRoot[0] - F.r[2] * 0.3, F.r[2] * 0.3, fz - side * F.r[2] * 2.1]], [F.r[2] * 0.38, F.r[2] * 0.28], 0))
  const subs = [thigh, shin, foot, heelKnob, ...toes]
  return {
    subs,
    part: {
      ...shin,
      name: `leg${s}`,
      bc: [(hip[0] + ankle[0]) / 2, (hip[1] + ankle[1]) / 2, hip[2]],
      br: 0.34,
      dist: (x, y, z) => {
        let d = smin(thigh.dist(x, y, z), shin.dist(x, y, z), 0.035)
        d = smin(d, heelKnob.dist(x, y, z), 0.015)
        d = smin(d, foot.dist(x, y, z), 0.02)
        for (const c of toes) d = smin(d, c.dist(x, y, z), 0.006)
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

/** the tail: a round tapered tube along the smoothed spine (bare and scaly: its scales are tile rows) */
const tailPart = (D: Design): Part => {
  const { pts, radii } = tailSpine(D.S)
  return tube('tail', pts, radii, 0.03)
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

/** Everything but the limbs and the tail (blended on after, see tlacuacheField). */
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
const LEG_K = 0.022
const ARM_K = 0.016
/** the tail's blend onto the rump: wide at its root, nearly none past it */
const TAIL_K = { root: 0.035, tip: 0.003, near: 0.05, far: 0.14 }
/** everything cut flat at the ground */
const GROUND_K = 0.004

/** The body's field: the body parts in order, the legs unioned (LEG_UNION_K) then blended on (LEG_K), the arms the
 * same, then the tail (its blend fading out from the root), the whole cut flat at the ground. */
function tlacuacheField(body: Part[], legs: Part[], arms: Part[], tail: Part, tailRoot: V3): Field {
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
export const REGIONS = ['coat', 'grizzle', 'belly', 'face', 'smudge', 'ear', 'earTip', 'leg', 'skin', 'tailBase', 'tail', 'tailRing', 'claw', 'sole'] as const
export type Region = (typeof REGIONS)[number]
/** regions without paper (plain colour): only the soles (the hands, feet and tail are bare skin, papered in their own
 * colour: bare skin in plain colour read as "too smooth" on the avestruz) */
export const BARE_REGIONS: Region[] = ['claw', 'sole']

/** The colours and where the markings go (every marking on the parts' own axes). */
interface PaletteSpec {
  colors: Record<Region, Rgb>
  /** the share of the coat's cells drawn in `grizzle` (the white-tipped guard hairs) */
  grizzle: number
  /** the eye smudge's reach past the socket (world), and how much further it runs toward the nose (× along the snout:
   * 0 a round smudge, > 0 a mask stretched forward) */
  smudge: number
  maskFwd: number
  /** the white face reaches back to this head-local x (behind it the coat) */
  faceBack: number
  /** the ears' pale tip from this fraction of their length */
  earTip: number
  /** the tail's dark root to this fraction of its length; scale rings (`tailRing`, two tile rows) after it */
  tailBase: number
  /** the whiskers' colour and the nose pad's (ink) */
  whisker: Rgb
  nose: Rgb
}

const PALETTE: PaletteSpec = {
  // the Virginia opossum: grizzled grey (dark underfur, white-tipped guard hairs), a white face, a grey smudge round
  // the eyes, black ears with white tips, black legs, pink hands, feet, nose and tail, the tail black at its root
  colors: {
    coat: [0x7e, 0x7c, 0x7c],
    grizzle: [0xe2, 0xe0, 0xdc],
    belly: [0xa8, 0xa4, 0xa0],
    face: [0xf7, 0xf4, 0xee],
    smudge: [0x55, 0x50, 0x52],
    ear: [0x26, 0x24, 0x28],
    earTip: [0xf2, 0xec, 0xe6],
    leg: [0x2e, 0x2c, 0x30],
    skin: [0xf2, 0xb4, 0xb6],
    tailBase: [0x32, 0x2e, 0x30],
    tail: [0xf2, 0xdc, 0xd6],
    tailRing: [0xe4, 0xc8, 0xc2],
    claw: [0xf4, 0xec, 0xe4],
    sole: [0xdc, 0x96, 0x9a],
  },
  grizzle: 0.32,
  smudge: 0.012,
  maskFwd: 0.3,
  faceBack: -0.1,
  earTip: 0.8,
  tailBase: 0.24,
  whisker: [0xf6, 0xf2, 0xee],
  nose: [0xee, 0x96, 0xa2],
}

export const TLACUACHE_PAPER = (colors: Rgb[], tileScale = 1): Paper => ({
  colors,
  tileW: TILE_W * tileScale,
  tileH: TILE_H * tileScale,
  vox: VOX,
})

/** the tail's scale rings: two tile rows of `tail`, then two of `tailRing` (world) */
const TAIL_RINGS = 0.05
const HEAD_NAMES = new Set(['cranium', 'forehead', 'cheek', 'face', 'muzzleEnd', 'nose', 'chin'])
const BODY_NAMES = new Set(['torso', 'hips', 'belly', 'chest'])
/** the tail must be this much nearer than the body to own a cell or a vertex (its root's fillet is the body's) */
const TAIL_BIAS = 0.015
/** an ear must be this much nearer than the head to own a cell */
const EAR_PAINT_BIAS = 0.008

interface PaintCtx {
  D: Design
  P: PaletteSpec
  ears: readonly [Ear, Ear]
  tailLen: number
  /** the eyes' centres and their sockets' radii (the smudge round them) */
  eyes: { c: V3; r: number }[]
}

/** Region layout, by part. `jit` is ±half a tile per region cell (for edges that step); `g` a hash per cell (the
 * grizzle). */
function regionOf(C: PaintCtx, name: string, info: PartInfo, p: V3, jit: number, g: number): Region {
  const { D, P } = C
  const [, y, z] = p
  const side = z >= 0 ? 1 : -1
  const coat = (): Region => (g < P.grizzle ? 'grizzle' : 'coat')
  const o = sub(p, D.T0)
  const st = D.torsoS(p)
  if (name.startsWith('claw')) return 'claw'
  if (name.startsWith('foot')) return y < 0.006 ? 'sole' : 'skin'
  if (name.startsWith('hand') || name.startsWith('finger') || name.startsWith('toe')) return 'skin'
  if (name.startsWith('shin') || name === 'foreL' || name === 'foreR') return 'leg'
  if (name.startsWith('upper')) return y < D.S.arm.pts[1]![1] + 0.04 + jit * 0.5 ? 'leg' : coat()
  if (name.startsWith('thigh')) return y > D.S.hip[1] - 0.03 + jit * 0.6 && z * side > D.S.hip[2] ? coat() : 'leg'
  if (name === 'tail') {
    const along = info.t * C.tailLen
    if (info.t < P.tailBase + jit * 0.4) return 'tailBase'
    const from = P.tailBase * C.tailLen
    return Math.floor((along - from) / TAIL_RINGS) % 2 ? 'tailRing' : 'tail'
  }
  if (name === 'earL' || name === 'earR') {
    const e = C.ears[name === 'earL' ? 0 : 1]
    return dot(sub(p, e.base), e.dir) > P.earTip * e.len + jit * 0.3 ? 'earTip' : 'ear'
  }
  if (HEAD_NAMES.has(name)) {
    const l = D.hlocal(p)
    // the smudge (or mask) round each eye, stretched toward the nose by `maskFwd`
    for (const e of C.eyes) {
      const q = sub(l, D.hlocal(e.c))
      const dx = q[0] > 0 ? q[0] / (1 + P.maskFwd) : q[0]
      if (Math.hypot(dx, q[1], q[2]) * D.HK < e.r + P.smudge + jit * 0.2) return 'smudge'
    }
    if (name === 'nose') return 'face'
    // the white face to the back of the crown, the coat behind it
    return l[0] + jit * 0.8 / D.HK > P.faceBack ? 'face' : coat()
  }
  if (name === 'neck') {
    // the throat: the neck's front pale, its back the coat
    const on = sub(p, D.N0)
    const f = dot(on, [D.ndir[1], -D.ndir[0], 0])
    const r = Math.hypot(f, on[2])
    if (f > 0.35 * r) return 'belly'
    return coat()
  }
  if (BODY_NAMES.has(name)) {
    // round the torso's axis: the belly underneath, the coat on the flanks and the back
    const f = dot(o, D.tfwd)
    const a = Math.atan2(Math.abs(z), f)
    if (a + jit * 1.5 < 0.85 && st > -0.6) return 'belly'
    return coat()
  }
  return coat()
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

export function tlacuacheRegionAt(tiles: Tiles, p: V3): Region {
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
/** where each tail bone starts along the tail (fraction of its length): shorter toward the tip, so it curls smoothly */
const TAIL_AT = [0, 0.1, 0.21, 0.33, 0.45, 0.58, 0.71, 0.84]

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
  if (name.startsWith('upper') || name === 'foreL' || name === 'foreR' || name.startsWith('hand') || name.startsWith('finger')) return L ? G.armL : G.armR
  if (name.startsWith('thigh')) return L ? G.thighL : G.thighR
  if (name.startsWith('shin')) return L ? G.shinL : G.shinR
  if (name.startsWith('foot') || name.startsWith('toe')) return L ? G.footL : G.footR
  return undefined
}
const SKIN_TAU = 0.016
/** leg sub-groups (thigh, shin, foot) blend more tightly at the knee and the ankle */
const LEG_TAU = 0.01
/** the tail and the rump keep apart (a tight blend, cut off past `cut`) */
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
    // an ear and its root ride the ear and the head only
    if (Math.min(d[G.earL]!, d[G.earR]!) < m + 0.004) for (let g = 0; g < GROUPS; g++) if (g !== G.earL && g !== G.earR && g !== G.head) d[g] = Infinity
    // the tail: only its own skin and the root's fillet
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

// ── face (the rata's: eyes, nostrils, the mouth's slit right through the muzzle, the lips pressed shut; here the slit
// runs the snout's whole length, from under the eye to the nose, for the opossum's long gape) ────────────────────
const EYE_SINK = 0.034
const SOCKET = { out: -0.0045, r: 0.0588, k: 0.008 }
/** the eyes: on the sides just past the stop, turned forward enough that both show head-on over the snout */
const EYE_FROM: V3 = [0.08, 0.04, 0]
const EYE_DIR: V3 = [0.5, 0.32, 0.8]
/** the mouth's corners (head-local x): under the front of the eye — the opossum's gape runs back that far */
const MOUTH_BACK = 0.19
/** the mouth, per side: [head-local x, angle below the side direction, groove radius]: along the snout's lower side,
 * rising toward the corners (head-on, corners lower than the middle read as a frown) */
const MOUTH_CTRL: [number, number, number][] = [
  [MOUTH_BACK, 0.12, 0.0075],
  [0.26, -0.15, 0.0085],
  [0.34, -0.4, 0.009],
  [0.42, -0.5, 0.009],
  [0.47, -0.5, 0.0085],
  [0.5, -0.48, 0.008],
]
const MOUTH_FRONT = { x: 0.47, th: 1.0, drop: -0.45, steps: 10, r: 0.008 }
const MOUTH_Y = -0.09
const MOUTH_STEPS = 72
/** the mouth's details at this scale of the vaca's drawn numbers (× FS) */
const ML0 = 0.72
/** the slit's half-height at least (mesher cells: less and the lips fuse into a curtain when it opens) */
const SLIT_CELLS = 1.6
const PAD_INK = -0.12
const NOSTRIL_INK = -0.16
const WALL_INK_MIN = -0.045
const TONGUE_INK = -0.075
/** The ink: the lips, the mouth's walls, the tongue, then the nose pad (the palette's pink) and the nostrils. */
const mouthInk = (nose: Rgb): Ink => [
  { below: 0.008, color: [0x8e, 0x58, 0x5c] },
  { below: 0.0028, color: [0x62, 0x32, 0x3a] },
  { below: -0.0045, color: [0x2a, 0x0e, 0x18] },
  { below: -0.02, color: [0x1c, 0x05, 0x0b] },
  { below: -0.06, color: [0x8a, 0x34, 0x48] },
  { below: -0.1, color: nose },
  { below: -0.14, color: [0x4a, 0x1a, 0x26] },
]
/** the nostrils: commas on the nose pad's front corners, splayed out */
const NOSTRIL_AT: V3 = [0.7, 0.2, 0.62]
const NOSTRIL_SHADE = { dark: 0.5 }

/** the face's numbers at the head's size */
function faceConsts(FS: number, meshH: number) {
  const ML = ML0 * FS
  const SLIT = {
    h: Math.max(0.0105 * ML, SLIT_CELLS * meshH),
    corner: 0.75,
    grow: 0.32,
    hMax: 0.034 * ML,
    depth: 0.045 * FS,
    depthCorner: 0.35,
    deepen: 0.08,
    back: MOUTH_BACK,
    round: 0.025,
    k: 0.012 * ML,
    taper: 0.06,
    bowl: 0.45,
    front: 0.22,
    frontZ: [0.02, 0.07] as [number, number],
    through: [0.03, 0.08] as [number, number],
  }
  SLIT.hMax = Math.max(SLIT.hMax, SLIT.h * 1.6)
  return {
    ML,
    SLIT,
    /** the shut mouth's ink line (its half-width past the dark core): capped, so a bigger head's never reads as a
     * thick black frown head-on */
    MOUTH_LINE: { side: -0.011 * Math.min(ML, 0.72), front: -0.012 * Math.min(ML, 0.72) },
    LIP: 0.0105 * ML,
    LOWER_LIP: { r: 0.0115 * ML, drop: 0.004 * ML },
    ROLL: { r: 0.0125 * ML, up: SLIT.h + (0.0145 - 0.0105) * ML, in: 0.0065 * ML, k: 0.007 * ML },
    LOW_ROLL: { r: 0.0135 * ML, over: 0.001 * ML, in: 0.0065 * ML, k: 0.008 * ML },
    /** the jaw's rest: slid up by the slit's whole gap, so the lips press shut (a thin line, not a grin) */
    JAW_SHUT: SLIT.h * 2.9,
    JAW: { ramp: 0.004 * FS, rampBack: 0.06 * FS, fade: [MOUTH_BACK - 0.07, MOUTH_BACK + 0.03] as [number, number], deep: { ramp: 0.014 * FS, from: 0.02 * FS, to: 0.036 * FS } },
    WALL_INK: { lip: 0.02, lipTo: [0.009 * FS, 0.016 * FS] as [number, number], rim: 0.001, dark: [0.45, 0.7] as [number, number] },
    LIP_INK: { value: 0.005, bead: 0.0018 * FS },
    TONGUE: { from: 0.016 * FS, drop: 0.015 * FS, back: MOUTH_BACK + 0.06, k: 0.011 * FS },
    NOSTRIL_HEAD: mul([0.009, 0.007, 0.009], FS),
    NOSTRIL_TAIL: mul([0.013, 0.0055, 0.007], FS),
    NOSTRIL_DEPTH: 0.01 * FS,
    PAD_GROW: 0.003 * FS + 0.25 * NOSE.k * FS * 0.68,
    CLEFT: { r: mul([0.006, 0.02, 0.006], FS), stop: Math.max(0.026 * FS, TILE_H * 0.5) },
    /** vertices this close to an ink feature keep the fine mesh */
    INK_KEEP: 0.02 * FS,
  }
}

/** one tooth: its root (rest pose), the direction to its tip, its length and its root's radius */
export interface Tooth {
  p: V3
  d: V3
  len: number
  r: number
}

function face(D: Design, f: Field, eyeScale: number, nose: Part) {
  const { hat, hdir, hlocal, HK, FS } = D
  const K = faceConsts(FS, D.S.meshH)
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
    for (let i = 0; i <= 16; i++) {
      const t = i / 16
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
  /** the slit's mid-line (rest pose), kept for the teeth */
  const slitLine = line.slice()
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
    // the nose pad: pink inside the nose's ellipsoid (a steep ramp), the nostrils darker
    const padD = nose.dist(...p) - K.PAD_GROW
    let nk = padD < 0.03 ? Math.min(1, Math.max(PAD_INK, PAD_INK + (padD * 60) / FS)) : 1
    const o = nearest(nostrils, p, 0.01)
    if (o < 0.02) {
      const n0 = o + 0.004 * FS - 1.5 * depth
      nk = Math.min(nk, PAD_INK + (NOSTRIL_INK - PAD_INK) * smooth(0.002 * FS, -0.002 * FS, n0))
    }
    if (near(cleft, p, 0.01) && cleft.dist(...p) < 0.0015 * FS) nk = Math.min(nk, PAD_INK)
    if (slit(p) >= 0.008 * FS) {
      const low = near(lowRollLip, p, 0.01) ? lowRollLip.dist(...p) : 1
      const upD = near(rollLip, p, 0.01) ? rollLip.dist(...p) : 1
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
  // the teeth: a row along each lip, rooted just inside it and a little above (the upper, on the head) or below (the
  // lower, on the jaw) the slit, their tips reaching the slit's middle: shut, the other lip covers them; open, they
  // show. Small cones, a canine near the front of each side, small incisors across the front.
  const teethUp: Tooth[] = []
  const teethLow: Tooth[] = []
  const nT = slitLine.length
  const TOOTH = { r: 0.0036 * FS, in: 0.011 * FS, root: 0.006 * FS, reach: 0.72 }
  const addTooth = (i: number, canine: boolean) => {
    const p = slitLine[i]!
    const n = normals[i]!
    const u = norm(tangent(up, n))
    const k = canine ? 1.3 : 1
    const reach = SLIT.h + TOOTH.root
    for (const [list, sg] of [
      [teethUp, 1],
      [teethLow, -1],
    ] as const) {
      const root = add(add(p, u, sg * reach), n, -TOOTH.in)
      // the tips stop short of the slit's middle (the canines just past it), so the shut lips cover them
      list.push({ p: root, d: mul(u, -sg), len: reach * TOOTH.reach * k, r: TOOTH.r * (canine ? 1.25 : 1) })
    }
  }
  // along each side from near the corner to the front (fractions of the line: 0 one corner … 0.5 the front middle; none
  // across the front, where the lips are thinnest and a tooth showed through the shut mouth)
  for (const half of [0, 1])
    for (let j = 0; j < 9; j++) {
      const t = 0.07 + j * 0.043
      const i = Math.round((half ? 1 - t : t) * (nT - 1))
      addTooth(i, j === 7)
    }
  // the tongue (for playing dead): a flat pink lobe lying on the mouth's floor behind the front teeth, its tip at the
  // lower lip; the page slides it out over the lip
  const mid = Math.floor(nT / 2)
  const mn = normals[mid]!
  const mu = norm(tangent(up, mn))
  const tongueSpec = { p: add(add(slitLine[mid]!, mu, -SLIT.h - 0.005 * FS), mn, -0.075 * FS), fwd: norm(tangent(mn, mu)), up: mu, size: mul([0.036, 0.006, 0.022], FS) as V3 }
  // the whiskers: three per side from the whisker pad (the snout's side behind the nose), fanned back, out, up and down
  const whiskers: { p: V3; d: V3 }[] = []
  for (const side of [1, -1])
    for (let i = 0; i < 3; i++) {
      const { p, n } = hitSurface(f, hat([0.42, -0.04, 0]), hdir(norm([0.15, 0.25 - 0.22 * i, side])), 0.4)
      const d = norm(add(add(mul(n, 1), hdir([-0.55, 0, 0]), 1), hdir([0, 0.35 - 0.3 * i, 0]), 1))
      whiskers.push({ p: add(p, n, -0.002), d })
    }
  return { eyes, sockets, nose: noseTip, mouth: line, front: mouthMid, teethUp, teethLow, tongue: tongueSpec, whiskers, carve, inkAt, lineAt, shadeAt, jawShare, pocketAt, K }
}

// ── flaps ───────────────────────────────────────────────────────────────────
/** a flap only where one bone holds this much of the skin (shared skin stretches under a rigid flap) */
const FLAP_DOMINANT = 0.95
/** the guard hairs: on the back's outline (root, spine) and the cheeks (the head, under and behind the eyes) */
const NO_FLAP: Region[] = ['belly', 'smudge', 'ear', 'earTip', 'leg', 'skin', 'tailBase', 'tail', 'tailRing', 'claw', 'sole']

function bodyFlaps(D: Design, body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, avoid: { p: V3; r: number }[], P: PaletteSpec): Flap[][] {
  const keep = (p: V3, share: number) => hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < share
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (!D.S.fringe || avoid.some((a) => dist3(...p, a.p) < a.r)) return null
      const w = weights(p)
      const b = dominant(w)
      if (w[b]! < FLAP_DOMINANT) return null
      const r = tlacuacheRegionAt(tiles, p)
      if (NO_FLAP.includes(r)) return null
      if (b === 0 || b === SPINE_BONE) {
        // the back only (above the torso's axis)
        if (dot(sub(p, D.T0), D.tfwd) > -0.03) return null
        return keep(p, D.S.fringe) ? P.colors[r] : null
      }
      if (b === HEAD_BONE) {
        // the cheeks: the head's sides from under the eye back to the jaw's angle
        const l = D.hlocal(p)
        if (l[0] < -0.08 || l[0] > 0.14 || l[1] > -0.02 || Math.abs(l[2]) < 0.1) return null
        return keep(p, D.S.fringe * 1.5) ? P.colors[r] : null
      }
      return null
    },
    (p) => {
      const b = dominant(weights(p))
      if (b === HEAD_BONE) return mul(D.HEAD_AXES[0], -1)
      return mul(D.tdir, -1)
    },
    17,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const b = dominant(weights(f.p))
    if (f.n[1] > 0.7) {
      f.scale *= 0.6
      f.lift *= 0.4
    }
    out[b]!.push(f)
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
/** what the clips need of the body: the fore paws' rest (wrist x from the hips' rest x, y), the amble's stride, and
 * for playing dead how far the hips' pivot drops so the rolled body lies on its flank (the widest side, the thigh) */
export interface TlacuacheGait {
  paw: [number, number]
  stride: number
  lie: number
  /** the eat clip's dip (× its designed neck, nod and lean), fitted so the shut mouth comes down to the fruit */
  reach: number
}

export interface TlacuachePinata {
  /** the whole body, skinned to BONES; it carries `ink`, `inkLine`, `shade` and `planeBias` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  /** the palette's colours in REGIONS order (for TLACUACHE_PAPER), the ink (the nose pad's pink), the eyes' lid and
   * rim base colours */
  colors: Rgb[]
  ink: Ink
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
  /** the teeth (rest pose): the upper row on the head, the lower on the jaw; the tongue on the jaw */
  teethUp: Tooth[]
  teethLow: Tooth[]
  tongue: { p: V3; fwd: V3; up: V3; size: V3 }
  /** the whiskers (rest pose, on the head): roots and directions, their length and colour */
  whiskers: { p: V3; d: V3 }[]
  whiskerLen: number
  whiskerColor: Rgb
  mouth: V3[]
  gait: TlacuacheGait
  /** the head top (no ears), nose to tail tip (world), and the x extent (tail tip … nose) for the views */
  size: { top: number; length: number; minX: number; maxX: number }
}

function bounds(parts: Part[], pad: number, tailPts: V3[], tailR: number): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, p.bc[i]! - p.br - pad)
      max[i] = Math.max(max[i]!, p.bc[i]! + p.br + pad)
    }
  for (const q of tailPts)
    for (let i = 0; i < 2; i++) {
      min[i] = Math.min(min[i]!, q[i]! - tailR - pad)
      max[i] = Math.max(max[i]!, q[i]! + tailR + pad)
    }
  min[1] = Math.max(min[1]!, -0.01)
  min[2] = Math.max(min[2]!, -0.32)
  max[2] = Math.min(max[2]!, 0.32)
  return { min, max }
}

/** the bite point (rest) carried through a pose's turns in the side plane (applyPose's own chain, without bones) */
function biteAt(pv: V3[], bite: V3, pose: TlacuachePose): V3 {
  let q = turn2(bite, pv[HEAD_BONE]!, pose.nod)
  q = turn2(q, pv[NECK_BONE]!, pose.neck)
  q = turn2(q, pv[SPINE_BONE]!, pose.spine)
  q = turn2(q, pv[0]!, pose.pitch)
  return [q[0] + pose.x, q[1] + pose.y, q[2]]
}
/** the shut mouth's height over the ground at the eat clip's bite (world, × the head's size): the fruit's top */
const BITE_HEIGHT = 0.16

/** the face's tiles prefer the forward plane (the face slopes, where up and forward tie) from the brow to the nose */
const FACE_BIAS = 0.7
const FACE_SPAN: [number, number, number, number] = [-0.2, -0.08, 0.56, 0.64]
const FACE_SIDE = 0.7
const EAR_BIAS = 0.4
const NECK_BIAS = 0.25

/** `simplify`: null keeps the mesher's full grid (?mesh=full). */
export function buildTlacuache(flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null = null): TlacuachePinata {
  const D = design(SHAPE)
  const P = PALETTE
  const eyeScale = D.S.eye
  const nose = nosePart(D)
  const ears = [earPart(D, 1), earPart(D, -1)] as const
  const core = bodyParts(D, ears, nose)
  const legs = [legPart(D, 1), legPart(D, -1)]
  const arms = [armPart(D, 1), armPart(D, -1)]
  const tail = tailPart(D)
  const tailRoot: V3 = [D.S.tail[0]![0], D.S.tail[0]![1], 0]
  const plain = tlacuacheField(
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
  const spine = tailSpine(D.S)
  const b = bounds([...core, ...legs.map((l) => l.part), ...arms.map((a) => a.part)], 0.02, spine.pts, D.S.tail[0]![2])
  const body = surfaceNets(f, b.min, b.max, D.S.meshH)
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
    D.hat([MOUTH_BACK - 0.05, -0.1, 0]),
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
  let top = 0
  let minX = Infinity
  const bp = geo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < bp.count; i++) {
    top = Math.max(top, bp.getY(i))
    minX = Math.min(minX, bp.getX(i))
  }
  const wrist = S.arm.pts[2]!
  // lying on its side: the widest point (the hips or the thigh's outside) comes down to the ground
  const halfW = Math.max(S.hips.r[2], S.hip[2] + S.thigh.at[2] + S.thigh.r[2])
  const gait: TlacuacheGait = { paw: [wrist[0] - S.hip[0], wrist[1]], stride: S.stride, lie: S.hip[1] - halfW + 0.012, reach: 1 }
  // the eat clip's dip, fitted (bisection) so the bite comes down to BITE_HEIGHT
  let lo = 0.2
  let hi = 2
  for (let it = 0; it < 24; it++) {
    gait.reach = (lo + hi) / 2
    if (biteAt(pivots, front, eatPose(EAT_BITE, 0, TLACUACHE_AMOUNT, gait))[1] > BITE_HEIGHT * D.HK) lo = gait.reach
    else hi = gait.reach
  }
  return {
    body: geo,
    tiles,
    colors: REGIONS.map((r) => P.colors[r]),
    ink: mouthInk(P.nose),
    lidColor: P.colors.smudge,
    rimColor: P.colors.smudge,
    eyes,
    eyeScale,
    flaps,
    pivots,
    toes,
    wrists,
    jawRest: add(sub(pivots[JAW_BONE]!, pivots[HEAD_BONE]!), D.hdir([0, 1, 0]), K.JAW_SHUT),
    bite: front,
    teethUp: F.teethUp,
    teethLow: F.teethLow,
    tongue: F.tongue,
    whiskers: F.whiskers,
    whiskerLen: S.whisker,
    whiskerColor: P.whisker,
    mouth,
    gait,
    size: { top, length: noseTip[0] - minX, minX, maxX: noseTip[0] },
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface TlacuachePose {
  /** the root (the hips): offset (world), pitch about the hips (rad, + = rearing up), roll about the body's length
   * (rad, + = onto its left side), and how far the feet stay planted on the ground as it rolls (1 the walk's
   * waddle … 0 the legs posed in the body's own frame, playing dead) */
  x: number
  y: number
  pitch: number
  roll: number
  plant: number
  /** a breath (a tiny swell) */
  breath: number
  /** the chest's bend at the waist (+ = up and back), the neck's raise and the head's nod (+ = up), the head's turn */
  spine: number
  neck: number
  nod: number
  headYaw: number
  /** the jaw: open (rad) and a sideways grind; the tongue out over the lower lip (0 … 1) */
  jaw: number
  jawSide: number
  tongue: number
  /** the whiskers' twitch (rad, + = forward), drawn by the page */
  whisk: number
  /** per ear [left, right]: lean back, tip out */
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
  /** per leg: the whole leg swung out to its side at the hip after the IK (+ = away from the body; playing dead) */
  legOut: [number, number]
  /** the tail: its first bone's turn against the root's pitch (+ = down), each later bone's bend (+ = down: the curl),
   * and each bone's swing to the side */
  tail: number[]
  tailSide: number[]
}

const zeros = () => [0, 0, 0, 0, 0, 0, 0, 0]
export const FROZEN: TlacuachePose = {
  x: 0,
  y: 0,
  pitch: 0,
  roll: 0,
  plant: 1,
  breath: 1,
  spine: 0,
  neck: 0,
  nod: 0,
  headYaw: 0,
  jaw: 0,
  jawSide: 0,
  tongue: 0,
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
  legOut: [0, 0],
  tail: zeros(),
  tailSide: zeros(),
}
/** the standing pose: FROZEN with the fore paws planted at their rest */
export const standing = (g: TlacuacheGait): TlacuachePose => ({ ...FROZEN, armIK: pair(1), pawX: pair(g.paw[0]), pawY: pair(g.paw[1]) })

/** How much of each motion (1 = as designed) and the rate (× the clip's). */
export interface TlacuacheAmount {
  legs: number
  body: number
  head: number
  ears: number
  arms: number
  tail: number
  rate: number
}
export const TLACUACHE_AMOUNT: TlacuacheAmount = { legs: 1, body: 1, head: 1, ears: 1, arms: 1, tail: 1, rate: 1 }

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
const pair = (v: number): [number, number] => [v, v]
const TAIL_I = [0, 1, 2, 3, 4, 5, 6, 7]
const frac = (u: number) => ((u % 1) + 1) % 1

/** the nose working: a fast small nod and the whiskers twitching */
const sniffing = (t: number, k: number) => ({ nod: k * 0.03 * Math.max(0, Math.sin(2 * Math.PI * 7 * t)), whisk: k * 0.2 * Math.sin(2 * Math.PI * 8 * t) })

/** one amble stride (s) */
export const AMBLE = 1.15

/**
 * The amble, on the spot: a slow walk in lateral sequence (left hind, left fore, right hind, right fore), each foot
 * sweeping back on the ground and lifting forward; the body rolls from side to side over the planted legs (the
 * waddle) with the head swaying against it, the nose low and working, the tail carried off the ground in a low curve,
 * swaying.
 */
export function walkPose(t: number, headYaw = 0, a: TlacuacheAmount = TLACUACHE_AMOUNT, g: TlacuacheGait): TlacuachePose {
  const u = frac((t * a.rate) / AMBLE)
  const L = a.legs
  const stride = g.stride * L
  /** a foot at phase v: [forward offset, lift 0…1]: on the ground sweeping back (0–0.7), lifted forward (0.7–1) */
  const step = (v: number): [number, number] => {
    const w = frac(v)
    if (w < 0.7) return [stride * (1 - (2 * w) / 0.7), 0]
    const k = (w - 0.7) / 0.3
    return [stride * (-1 + 2 * k * k * (3 - 2 * k)), Math.sin(Math.PI * k)]
  }
  const hL = step(u)
  const fL = step(u - 0.25)
  const hR = step(u - 0.5)
  const fR = step(u - 0.75)
  const sn = sniffing(t, a.head)
  const sway = Math.sin(2 * Math.PI * u)
  const wave = (i: number) => Math.sin(2 * Math.PI * (u - 0.09 * i))
  return {
    ...FROZEN,
    y: a.body * 0.006 * Math.cos(4 * Math.PI * u),
    roll: a.body * 0.06 * sway,
    pitch: a.body * 0.012 * Math.sin(4 * Math.PI * u),
    neck: a.head * -0.03,
    nod: a.head * -0.05 + sn.nod,
    whisk: sn.whisk,
    headYaw: headYaw - a.head * 0.09 * Math.sin(2 * Math.PI * u + 0.6),
    earBack: pair(a.ears * 0.08),
    armIK: pair(1),
    pawX: [g.paw[0] + fL[0], g.paw[0] + fR[0]],
    pawY: [g.paw[1] + 0.035 * L * fL[1], g.paw[1] + 0.035 * L * fR[1]],
    toeX: [hL[0], hR[0]],
    toeY: [0.032 * L * hL[1], 0.032 * L * hR[1]],
    foot: [-0.4 * L * hL[1], -0.4 * L * hR[1]],
    // carried off the ground: the root lifted a little, the rest curving gently up
    tail: TAIL_I.map((i) => a.tail * (i === 0 ? -0.1 : -0.015)),
    tailSide: TAIL_I.map((i) => a.tail * (i === 0 ? 0.06 : 0.07) * wave(i)),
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

/** one idle loop (s) */
export const IDLE = 8

/**
 * Sniffing about: the nose working and the whiskers twitching all the while, the head turning to look one way then the
 * other, the ears twitching; it lifts its nose to scent the air (faster sniffs), and the tail slowly curls its tip
 * under and uncurls (the prehensile grip).
 */
export function idlePose(t: number, headYaw = 0, a: TlacuacheAmount = TLACUACHE_AMOUNT, g: TlacuacheGait): TlacuachePose {
  const u = (((t * a.rate) % IDLE) + IDLE) % IDLE
  const breath = Math.sin((2 * Math.PI * t) / 1.4)
  const look = keyed(
    [
      [0, 0],
      [0.5, 0],
      [0.8, 0.45],
      [1.7, 0.45],
      [2.0, -0.35],
      [2.8, -0.35],
      [3.1, 0],
      [6.3, 0],
      [6.6, -0.3],
      [7.4, -0.3],
      [7.7, 0],
    ],
    u,
  )
  const scent = keyed(
    [
      [3.2, 0],
      [3.6, 1],
      [5.4, 1],
      [5.9, 0],
    ],
    u,
  )
  const curl = keyed(
    [
      [0.6, 0],
      [2.2, 1],
      [5.2, 1],
      [6.8, 0],
    ],
    u,
  )
  const twitch = keyed(
    [
      [1.0, 0],
      [1.08, 1],
      [1.3, 0],
      [6.0, 0],
      [6.08, 1],
      [6.3, 0],
    ],
    u,
  )
  const sn = sniffing(t * (1 + 0.6 * scent), a.head * (1 + scent))
  return {
    ...standing(g),
    y: a.body * -0.002 * (1 - breath),
    breath: 1 + a.body * 0.016 * breath,
    spine: a.body * (0.012 * breath + 0.04 * scent),
    neck: a.head * (-0.04 + 0.16 * scent),
    nod: a.head * (-0.05 + 0.22 * scent) + sn.nod,
    whisk: sn.whisk,
    headYaw: headYaw + a.head * look * (1 - 0.5 * scent),
    earBack: [a.ears * (0.06 + 0.2 * twitch), a.ears * (0.06 - 0.1 * twitch)],
    earOut: [a.ears * 0.15 * twitch, a.ears * -0.05 * twitch],
    // the tip curling under bone by bone (more toward the tip), the root lifted a little
    tail: TAIL_I.map((i) => a.tail * (i === 0 ? -0.06 : curl * 0.06 * i + 0.015 * Math.sin(2 * Math.PI * 0.3 * t - i * 0.5))),
    tailSide: TAIL_I.map((i) => a.tail * 0.04 * Math.sin(2 * Math.PI * 0.22 * t - i * 0.45)),
  }
}

/** one feed (s): two bites at a fruit on the ground, chewing head-up after each */
export const EAT = 6
/** when the first bite closes on the fruit (the page sets the fruit where the mouth is then) */
export const EAT_BITE = 0.95
const JAW_OPEN = { bite: 0.62, chew: [0.06, 0.22] as [number, number] }
/** how much of the fruit is left (the page shrinks it at each bite) */
export const fruitLeft = (t: number, a: TlacuacheAmount = TLACUACHE_AMOUNT) =>
  keyed(
    [
      [0.95, 1],
      [1.05, 0.62],
      [3.95, 0.62],
      [4.05, 0.25],
    ],
    (t * a.rate) % EAT,
  )

/**
 * Eating a fruit (a paper tuna, the prickly pear's fruit): the head dips to it on the ground, the long jaw opens wide
 * and bites, the head lifts and chews (the jaw working with a sideways grind, the nose twitching), dips for a second
 * bite, chews again, and looks up.
 */
export function eatPose(t: number, headYaw = 0, a: TlacuacheAmount = TLACUACHE_AMOUNT, g: TlacuacheGait): TlacuachePose {
  const u = (t * a.rate) % EAT
  // the head comes down with the jaw opening (the snout lifted, so the lower jaw clears the ground) and pushes in as
  // it bites
  const dip = keyed(
    [
      [0, 0],
      [0.45, 0.65],
      [0.85, 0.85],
      [0.95, 1],
      [1.15, 1],
      [1.5, 0.25],
      [3.0, 0.25],
      [3.4, 0.65],
      [3.8, 0.85],
      [3.95, 1],
      [4.15, 1],
      [4.5, 0.25],
      [5.6, 0.25],
      [6, 0],
    ],
    u,
  )
  const open = keyed(
    [
      [0.35, 0],
      [0.65, 1],
      [0.85, 1],
      [0.95, 0],
      [3.3, 0],
      [3.6, 1],
      [3.85, 1],
      [3.95, 0],
    ],
    u,
  )
  const chewOn = smooth(1.2, 1.35, u) * (1 - smooth(2.85, 3.0, u)) + smooth(4.2, 4.35, u) * (1 - smooth(5.4, 5.55, u))
  const ch = 0.5 - 0.5 * Math.cos(2 * Math.PI * 3.2 * (u - 1.2))
  const jaw = open * JAW_OPEN.bite + chewOn * (JAW_OPEN.chew[0] + (JAW_OPEN.chew[1] - JAW_OPEN.chew[0]) * ch)
  const breath = Math.sin((2 * Math.PI * t) / 1.4)
  const sn = sniffing(t, a.head * (0.5 + 0.5 * chewOn))
  return {
    ...standing(g),
    breath: 1 + 0.01 * breath,
    y: a.body * -0.012 * dip * g.reach,
    pitch: a.body * -0.06 * dip * g.reach,
    spine: a.body * -0.05 * dip * g.reach,
    neck: a.head * -0.2 * dip * g.reach,
    nod: a.head * (-0.3 * dip * g.reach + 0.2 * open) + sn.nod,
    whisk: sn.whisk,
    headYaw: headYaw * (1 - dip),
    jaw: a.head * jaw,
    jawSide: a.head * 0.05 * chewOn * Math.sin(2 * Math.PI * 3.2 * u),
    earBack: pair(a.ears * 0.12 * dip),
    // the fore paws stay planted as the chest lowers (their IK bends the elbows)
    tail: TAIL_I.map((i) => a.tail * (i === 0 ? -0.08 : 0.02 * Math.sin(2 * Math.PI * 0.5 * t - i * 0.6))),
    tailSide: TAIL_I.map((i) => a.tail * 0.04 * Math.sin(2 * Math.PI * 0.4 * t - i * 0.5)),
  }
}

/** one round of playing dead (s) */
export const MUERTO = 7.5
/** playing dead, the swing out at the hips (rad): the upper hind leg's into the air, the lower one's down to the ground;
 * the lower fore leg's at the shoulder, down to the ground */
const MUERTO_OUT = { up: 0.9, down: 0.2, arm: 0.4 }

/**
 * Playing dead (the tlacuache's trick): it freezes, its legs give way and it rolls onto its side; the body curls, the
 * head lies on the ground with the mouth open and the tongue out a little, the legs stiff, the fore paws curled at the
 * chest, the tail curled; it holds there (one twitch of the nose), then lifts its head, peeks, rolls back onto its feet
 * and shakes its head.
 */
export function muertoPose(t: number, headYaw = 0, a: TlacuacheAmount = TLACUACHE_AMOUNT, g: TlacuacheGait): TlacuachePose {
  const u = (t * a.rate) % MUERTO
  const down = keyed(
    [
      [0.3, 0],
      [1.2, 1],
      [5.0, 1],
      [5.9, 0],
    ],
    u,
  )
  const buckle = keyed(
    [
      [0, 0],
      [0.4, 1],
      [1.2, 0.6],
      [5.4, 0.6],
      [6.0, 1],
      [6.4, 0],
    ],
    u,
  )
  const gape = keyed(
    [
      [1.0, 0],
      [1.4, 1],
      [4.6, 1],
      [4.9, 0],
    ],
    u,
  )
  const peek = keyed(
    [
      [4.5, 0],
      [4.8, 1],
      [5.2, 1],
      [5.5, 0],
    ],
    u,
  )
  const shake = smooth(6.1, 6.2, u) * (1 - smooth(6.9, 7.1, u)) * Math.sin(2 * Math.PI * 5 * u)
  const twitch = keyed(
    [
      [3.0, 0],
      [3.06, 1],
      [3.2, 0],
    ],
    u,
  )
  const k = a.body * down
  const stiff = down * (1 - peek)
  return {
    ...standing(g),
    // the legs give way, then it rolls onto its right side, the hips coming down to lie on the flank
    y: -0.03 * buckle * (1 - down) - g.lie * k,
    roll: -1.42 * k,
    plant: 1 - down,
    spine: a.body * -0.22 * down,
    neck: a.head * (-0.28 * down + 0.2 * peek),
    nod: a.head * (-0.2 * down + 0.15 * peek) + 0.03 * twitch,
    // the head turned down to lie on the ground, lifting to peek
    headYaw: headYaw * (1 - down) + a.head * (-0.5 * stiff + 0.35 * shake),
    jaw: a.head * 0.5 * gape,
    tongue: gape * (1 - peek),
    whisk: 0.25 * twitch,
    earBack: pair(a.ears * 0.3 * down),
    // the fore paws curled at the chest (the lower one resting on the ground), the hind legs stiff and drawn up a little
    armIK: pair(1),
    armOut: [0, a.arms * MUERTO_OUT.arm * down],
    pawMouth: 0.55 * stiff * a.arms,
    mouthX: -0.12,
    mouthY: -0.1,
    toeX: pair(a.legs * (0.14 * stiff - 0.02 * buckle * (1 - down))),
    toeY: pair(a.legs * 0.12 * stiff),
    foot: pair(a.legs * 0.9 * stiff),
    // swung out at the hips: the upper (left) leg up and out into the air, the lower (right) one down onto the ground
    legOut: [a.legs * MUERTO_OUT.up * stiff, a.legs * MUERTO_OUT.down * down],
    // the tail curled round (the tip under), held stiff
    tail: TAIL_I.map((i) => a.tail * (i === 0 ? 0.1 * down : 0.14 * down)),
    tailSide: TAIL_I.map((i) => a.tail * 0.06 * down * (i > 0 ? 1 : 0)),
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
 * jaw's rest. The IK is solved in the body's own (unrolled) frame; the roll then turns the whole body about its
 * length at the hips, and with `plant` the targets are first moved so the feet land on the ground after it. */
export function applyPose(bones: THREE.Bone[], pose: TlacuachePose, rig: { pivots: V3[]; toes: V3[]; wrists: V3[]; bite: V3; jawRest: V3 }) {
  const pv = rig.pivots
  const root = bones[0]!
  const r0 = pv[0]!
  root.position.set(r0[0] + pose.x, r0[1] + pose.y, r0[2])
  _q.setFromAxisAngle(_v.set(1, 0, 0), pose.roll)
  _q2.setFromAxisAngle(_v.set(0, 0, 1), pose.pitch)
  root.quaternion.copy(_q).multiply(_q2)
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
  // a ground target (world y) for a foot at side offset z, moved into the unrolled frame so it lands after the roll
  const py = r0[1] + pose.y
  const cr = Math.cos(pose.roll)
  const sr = Math.sin(pose.roll)
  const planted = (y: number, z: number) => y + pose.plant * ((y - py + z * sr) / cr + py - y)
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
      const gy = planted(pose.pawY[i]!, wrist[2])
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
    const ty = planted(toe[1] + pose.toeY[i]!, toe[2])
    const vx = toe[0] - ankle[0]
    const vy = toe[1] - ankle[1]
    const ax = tx - (vx * Math.cos(f) - vy * Math.sin(f))
    const ay = ty - (vx * Math.sin(f) + vy * Math.cos(f))
    const k = twoBoneIK(hip, knee, ankle, hx, hy, ax, ay, 1)
    // (the swing out turns the solved leg's plane about the body's length at the hip)
    bones[THIGH_BONES[i]!]!.rotation.set(-(i === 0 ? 1 : -1) * pose.legOut[i]!, 0, k.upper - pose.pitch)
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
