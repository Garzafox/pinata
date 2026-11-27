// PROTOTYPE — el canguro, the piñata kangaroo (an eastern grey / red kangaroo), built procedurally once, standing
// upright on its long feet and tail, then posed by bones. One shape, 'Canguito' (round 2's pick): toy-like, a big head
// on a short muzzle, big eyes, a round pear body on short legs, a chunky tail. Two colour schemes (the `scheme` build
// argument, ?scheme=lavanda|alebrije), each baked on its own:
//   lavanda  — lavender grey, cream belly and muzzle, pink ear insides, a fuchsia/cobalt/marigold collar and cuffs,
//              alternating tail rings (the default).
//   alebrije — turquoise with a marigold underside, a zig-zag fuchsia/cobalt collar, a chevron tail and a fuchsia
//              forehead diamond.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): hips, belly, a torso tube and a chest, the neck, a head
//             (the venado's deer head: a round cranium, a wedge face, a big domed rhinarium), cupped oval ears set high
//             at the back of the skull, thin arms with clawed hands, each hind leg one piece (a big oval thigh bulging
//             off the hip, the shin folded down and back from the knee, the long foot flat on the ground, the sole cut
//             flat), the tail from under the rump lying on the ground behind. The legs are unioned with each other with
//             a tiny blend before they're blended onto the body (no webs), the arms the same. Eye sockets, comma
//             nostrils, a cleft upper lip and the mouth (the venado's slit right through the muzzle, the jaw pressed
//             shut at rest) are carved in.
//             Canguro space: +x forward (the nose), +y up (the ground is y = 0), +z the kangaroo's left; world units
//             (the fox's), built at its real size, so tiles, region cells and mesher cells are the fox's.
//   regions — a 3D grid of regions painted per part by the scheme's rules, laid on the parts' own axes (the neck's
//             axis for the collar, tile rows for the cuffs, the tail's length for its rings).
//   skin    — 22 bones (root at the hips, spine, neck, head, jaw, both ears, upper arm and forearm per side, thigh,
//             shin and foot per side, a 5-bone tail chain); softmax weights over part groups, the nearest
//             leg only; the legs are posed by two-bone IK from a toe target and the foot's angle.
//   flaps   — sparse outline flaps at the silhouette only: the back of the neck, the back, the thighs and the top of
//             the tail, only where one bone holds ≥ 95% of the skin.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** the colour schemes (see SCHEMES) */
export type CanguroScheme = 'lavanda' | 'alebrije'

/** Paper tile size — the fox's paper (a bigger animal gets more tiles, never bigger ones). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size (the venado's: the thin arms and the mouth's lips hold at it). */
const MESH_H = 0.01
/** The body's simplification: about half a mesher cell, the normals weighed 3; only the mouth's slit and lips, the
 * nostrils and the nose pad's edge are pinned (see lock in buildCanguro). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.005, weights: { normal: 3, planeBias: 4, ink: 3 } }
/** Vertices this close to an ink feature (the nose pad, nostrils, the mouth's ink line) keep the fine mesh. */
const INK_KEEP = 0.02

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
  /** the torso's spine [x, y, r] from the pelvis up to the shoulders (it leans ~65° up from the ground) */
  torso: N3[]
  /** the masses (centre, radii along the torso's axis, across it, side to side): the hips, the belly low in front, the
   * narrow chest (the pear: the hips ~1.6× the chest's width head-on) */
  hips: { c: V3; r: V3 }
  belly: { c: V3; r: V3 }
  chest: { c: V3; r: V3 }
  /** the slim neck's spine [x, y, r] from the shoulders to the back of the head */
  neck: N3[]
  /** the head's centre (the cranium), pitch (+ = nose up), size (× the head-local numbers) and the face's stretch past
   * the stop (the muzzle's length) */
  head: V3
  pitch: number
  headK: number
  face: number
  /** the eyes' scale (EyeStyle.scale) and the ears' length (× the head's length: ≈ 0.6 in the photos) */
  eye: number
  ear: number
  /** the arm: shoulder → elbow → wrist (left side, z > 0) and their radii */
  arm: { pts: V3[]; r: number[] }
  /** the hind leg (left side): the hip joint, the knee, the ankle; the thigh (centre offset from the hip, radii along
   * the hip → knee line / across / side to side); the shin's radii at the knee and the ankle; the foot: heel and toe
   * x (world), its radii at the heel, the ball and the toe, and its flattening */
  hip: V3
  knee: V3
  ankle: V3
  thigh: { at: V3; r: V3 }
  shin: [number, number]
  foot: { heel: number; toe: number; r: [number, number, number]; flat: number }
  /** the tail's spine [x, y, r] from its root under the rump to its tip, lying on the ground behind */
  tail: N3[]
}

/** the toy (round 1's B): a bigger head on a shorter muzzle, bigger eyes, a rounder pear, shorter legs, a chunky tail */
const SHAPE: Shape = {
  torso: [
    [-0.1, 0.66, 0.26],
    [0.02, 0.92, 0.22],
    [0.13, 1.2, 0.155],
  ],
  hips: { c: [-0.1, 0.64, 0], r: [0.32, 0.32, 0.3] },
  belly: { c: [0.03, 0.83, 0], r: [0.3, 0.26, 0.25] },
  chest: { c: [0.1, 1.12, 0], r: [0.18, 0.17, 0.16] },
  neck: [
    [0.11, 1.2, 0.145],
    [0.16, 1.33, 0.12],
    [0.2, 1.42, 0.11],
  ],
  head: [0.29, 1.59, 0],
  pitch: -0.22,
  headK: 0.68,
  face: 0.78,
  eye: 1.14,
  ear: 0.6,
  arm: {
    pts: [
      [0.16, 1.13, 0.125],
      [0.3, 0.99, 0.15],
      [0.36, 0.875, 0.14],
    ],
    r: [0.058, 0.044, 0.034],
  },
  hip: [-0.08, 0.6, 0.17],
  knee: [0.1, 0.33, 0.19],
  ankle: [-0.09, 0.095, 0.155],
  thigh: { at: [0.02, -0.12, 0.05], r: [0.25, 0.19, 0.15] },
  shin: [0.078, 0.05],
  foot: { heel: -0.14, toe: 0.3, r: [0.062, 0.058, 0.04], flat: 0.84 },
  tail: [
    [-0.32, 0.54, 0.15],
    [-0.54, 0.32, 0.13],
    [-0.78, 0.15, 0.105],
    [-1.04, 0.09, 0.086],
    [-1.28, 0.078, 0.066],
    [-1.46, 0.088, 0.046],
    [-1.58, 0.11, 0.03],
  ],
}

// ── the head (head-local: x forward along the face, y up off it, z left): the venado's deer head ─────────────────
/** past this head-local x the face is stretched by the shape's `face` */
const FACE_X0 = 0.05
const CRANIUM_R: V3 = [0.2, 0.18, 0.165]
const FOREHEAD = { c: [0.1, 0.05, 0] as V3, r: [0.16, 0.12, 0.125] as V3, k: 0.07 }
const CHEEK = { c: [0.05, -0.07, 0.085] as V3, r: [0.14, 0.1, 0.07] as V3, k: 0.07 }
/** the face: a round tube narrowing toward the nose, squeezed side to side (the deer's wedge) */
const FACE_TUBE: N3[] = [
  [0.08, -0.02, 0.13],
  [0.4, -0.055, 0.078],
]
const MUZZLE_END = { c: [0.46, -0.065, 0] as V3, r: [0.085, 0.075, 0.066] as V3, k: 0.06 }
/** the rhinarium: a large domed nose pad on the muzzle's tip (bigger than the deer's) */
const NOSE = { c: [0.527, -0.036, 0] as V3, r: [0.05, 0.056, 0.064] as V3, k: 0.022 }
/** the lower jaw, deeper than the deer's: on this smaller head the slit (a fixed number of mesher cells) would carve a
 * shallow jaw down to a thin dark hook */
const JAW_TUBE: N3[] = [
  [0.0, -0.125, 0.09],
  [0.44, -0.142, 0.062],
]
const CHIN = { c: [0.455, -0.16, 0] as V3, r: [0.056, 0.046, 0.05] as V3, k: 0.04 }
/** the head's length (head-local, cranium's back to nose tip) before the face's stretch */
const HEAD_BACK = 0.2
const NOSE_TIP = 0.577

/** the ears: broad ovals with a rounded point (width ≈ 0.45 of the length), set high at the back of the skull,
 * upright in a V, the cup open forward and out */
const EAR_BASE: V3 = [-0.1, 0.12, 0.075]
const EAR_DIR: V3 = [-0.22, 1, 0.42]
/** radius along the ear (× its length) */
const EAR_R: [number, number][] = [
  [0, 0.12],
  [0.15, 0.19],
  [0.38, 0.225],
  [0.6, 0.205],
  [0.8, 0.15],
  [0.93, 0.085],
  [1, 0.04],
]
/** front-to-back thickness as a fraction of the width: only a little flattened, so it has real volume */
const EAR_FLAT = 0.74
/** the cup: a narrower tube just in front of the face, sunk in (fractions of the ear's radius) */
const EAR_CUP = { r: 0.74, depth: 0.66 }
const EAR_CUP_SHADE = { dark: 0.3, depth: 0.02 }
const earCupEnv = (u: number) => smooth(0.06, 0.28, u) * (1 - smooth(0.8, 0.97, u))

// ── the design: every number derived from the shape ───────────────────────────────────────────────────────────
function design() {
  const S = SHAPE
  const HC = S.head
  const HK = S.headK
  const F = S.face
  const hc = Math.cos(S.pitch)
  const hs = Math.sin(S.pitch)
  const hdir = (l: V3): V3 => [l[0] * hc - l[1] * hs, l[0] * hs + l[1] * hc, l[2]]
  /** head-local → canguro space (the face stretched past the stop) */
  const hat = (l: V3): V3 => add(HC, hdir([l[0] > FACE_X0 ? FACE_X0 + (l[0] - FACE_X0) * F : l[0], l[1], l[2]]), HK)
  const hr = (r: V3): V3 => mul(r, HK)
  /** canguro space → head-local */
  const hlocal = (p: V3): V3 => {
    const q = mul(sub(p, HC), 1 / HK)
    const x = q[0] * hc + q[1] * hs
    return [x > FACE_X0 ? FACE_X0 + (x - FACE_X0) / F : x, -q[0] * hs + q[1] * hc, q[2]]
  }
  const HEAD_AXES: [V3, V3, V3] = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]
  /** an ellipsoid's radii in head-local numbers past the stop (x stretched with the face) */
  const fr = (r: V3): V3 => hr([r[0] * F, r[1], r[2]])
  const headLen = (HEAD_BACK + FACE_X0 + (NOSE_TIP - FACE_X0) * F) * HK
  // the torso's frame: along it (pelvis → shoulders), forward off it, side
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
  const nlen = Math.hypot(n1[0] - n0[0], n1[1] - n0[1]) + 0.12
  const neckS = (p: V3) => dot(sub(p, N0), ndir) / nlen
  return { S, HC, HK, hdir, hat, hr, fr, hlocal, HEAD_AXES, headLen, T0, tdir, tlen, tfwd, TORSO_AXES, torsoS, N0, ndir, nlen, neckS }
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
  return c < 0.01 && c + e.solid.dist(...p) < -0.002
}

/** One ear: a round cone chain rising up and out from the back of the skull, flattened a little front to back, its
 * face cupped by a narrower tube sunk into it (a real hollow with a raised rim). */
function earPart(D: Design, side: 1 | -1): Ear {
  const len = D.S.ear * D.headLen
  const base = D.hat([EAR_BASE[0], EAR_BASE[1], EAR_BASE[2] * side])
  const d = norm([EAR_DIR[0], EAR_DIR[1], EAR_DIR[2] * side])
  // the cupped face looks forward and out
  const fv = norm(tangent([1, 0.05, 0.55 * side], d))
  const n = 12
  const pts: V3[] = []
  const radii: number[] = []
  for (let s = 0; s <= n; s++) {
    const u = s / n
    // the tip leans a touch back (the ear's front edge is straighter than its back)
    pts.push(add(add(base, d, len * u), fv, -0.12 * len * u * u))
    radii.push(lerpTable(EAR_R, u) * len)
  }
  const solid = squashed(tube(side === 1 ? 'earL' : 'earR', pts, radii, 0.03, fv), base, fv, EAR_FLAT)
  const cupR = radii.map((R) => R * EAR_CUP.r)
  const cupPts = pts.map((p, s): V3 => add(p, fv, radii[s]! * EAR_FLAT + cupR[s]! - radii[s]! * EAR_CUP.depth * earCupEnv(s / n)))
  const cup = tube('cup', cupPts, cupR, 0)
  return { part: { ...solid, dist: (x, y, z) => -smin(-solid.dist(x, y, z), cup.dist(x, y, z), 0.01) }, solid, cup, base, dir: d, fv, len }
}

function headParts(D: Design, nose: Part): Part[] {
  const { hat, hr, fr, HEAD_AXES, HC, HK, hdir } = D
  const parts: Part[] = []
  parts.push(ellipsoid('cranium', HC, hr(CRANIUM_R), 0.1, HEAD_AXES))
  parts.push(ellipsoid('forehead', hat(FOREHEAD.c), hr(FOREHEAD.r), FOREHEAD.k, HEAD_AXES))
  for (const side of [1, -1]) parts.push(ellipsoid('cheek', hat([CHEEK.c[0], CHEEK.c[1], CHEEK.c[2] * side]), hr(CHEEK.r), CHEEK.k, HEAD_AXES))
  const faceTube = tube(
    'face',
    FACE_TUBE.map(([x, y]) => hat([x, y, 0])),
    FACE_TUBE.map(([, , r]) => r * HK),
    0.07,
    hdir([0, 1, 0]),
  )
  parts.push(squashed(faceTube, HC, [0, 0, 1], 0.8))
  parts.push(ellipsoid('muzzleEnd', hat(MUZZLE_END.c), fr(MUZZLE_END.r), MUZZLE_END.k, HEAD_AXES))
  parts.push(nose)
  const jaw = tube(
    'chin',
    JAW_TUBE.map(([x, y]) => hat([x, y, 0])),
    JAW_TUBE.map(([, , r]) => r * HK),
    0.07,
    hdir([0, 1, 0]),
  )
  parts.push(squashed(jaw, HC, [0, 0, 1], 0.85))
  parts.push(ellipsoid('chin', hat(CHIN.c), fr(CHIN.r), CHIN.k, HEAD_AXES))
  return parts
}
const nosePart = (D: Design) => ellipsoid('nose', D.hat(NOSE.c), D.fr(NOSE.r), NOSE.k, D.HEAD_AXES)

interface Limb {
  /** the field's piece (every sub-part blended), and its sub-parts by name for painting and skinning */
  part: Part
  subs: Part[]
}

/** The arm (a thin tapered tube shoulder → elbow → wrist), the hand (a small paddle) and three dark claws. */
function armPart(D: Design, side: 1 | -1): Limb {
  const A = D.S.arm
  const s = side === 1 ? 'L' : 'R'
  const pts = A.pts.map((p): V3 => [p[0], p[1], p[2] * side])
  const upper = tube(`upper${s}`, [pts[0]!, pts[1]!], [A.r[0]!, A.r[1]!], 0)
  const fore = tube(`fore${s}`, [pts[1]!, pts[2]!], [A.r[1]!, A.r[2]!], 0)
  const down = norm(sub(pts[2]!, pts[1]!))
  const w = pts[2]!
  const hc = add(w, down, A.r[2]! * 1.3)
  const hand = ellipsoid(`hand${s}`, hc, [A.r[2]! * 1.55, A.r[2]! * 1.05, A.r[2]! * 1.25], 0, [down, norm(cross([0, 0, 1], down)), [0, 0, 1]])
  const claws: Part[] = []
  for (let i = 0; i < 3; i++) {
    const zi = (i - 1) * A.r[2]! * 0.75
    const root = add(add(hc, down, A.r[2]! * 1.2), [0, 0, zi], 1)
    const tip = add(add(root, down, A.r[2]! * 0.9), [0.3, 0, 0], A.r[2]! * 0.4)
    claws.push(tube(`claw${s}`, [root, tip], [A.r[2]! * 0.34, A.r[2]! * 0.12], 0))
  }
  const subs = [upper, fore, hand, ...claws]
  return {
    subs,
    part: {
      ...upper,
      name: `arm${s}`,
      br: Math.hypot(...sub(hc, upper.bc)) + upper.br + 0.1,
      dist: (x, y, z) => {
        let d = smin(upper.dist(x, y, z), fore.dist(x, y, z), 0.03)
        d = smin(d, hand.dist(x, y, z), 0.02)
        for (const c of claws) d = smin(d, c.dist(x, y, z), 0.008)
        return d
      },
    },
  }
}

/** The hind leg: the big oval thigh bulging off the hip, the shin from the knee down and back to the ankle, the long
 * foot flat on the ground from the heel to the toe (a flattened tube, the sole cut flat), with two toe claws. */
function legPart(D: Design, side: 1 | -1): Limb {
  const S = D.S
  const s = side === 1 ? 'L' : 'R'
  const hip: V3 = [S.hip[0], S.hip[1], S.hip[2] * side]
  const knee: V3 = [S.knee[0], S.knee[1], S.knee[2] * side]
  const ankle: V3 = [S.ankle[0], S.ankle[1], S.ankle[2] * side]
  const hk = norm(sub(knee, hip))
  const tc = add(hip, [S.thigh.at[0], S.thigh.at[1], S.thigh.at[2] * side])
  // (the thigh's long axis runs from the hip toward the knee, a little flatter)
  const along = norm(add(hk, [0.4, 0.15, 0]))
  const thigh = ellipsoid(`thigh${s}`, tc, S.thigh.r, 0, [along, norm(cross([0, 0, 1], along)), [0, 0, 1]])
  const shin = tube(`shin${s}`, [knee, ankle], S.shin, 0)
  const F = S.foot
  const fz = ankle[2]
  const fpts: V3[] = [
    [F.heel, F.r[0] * F.flat, fz],
    [ankle[0] + 0.02, F.r[1] * F.flat + 0.004, fz],
    [F.toe - F.r[2], F.r[2] * F.flat, fz * 0.97],
  ]
  const footT = tube(`foot${s}`, fpts, [F.r[0], F.r[1], F.r[2]], 0)
  const foot = squashed(footT, [0, 0, fz], [0, 1, 0], F.flat)
  // the ankle's knob, where the shin meets the foot
  const heelKnob = ellipsoid(`foot${s}`, [ankle[0] - 0.01, ankle[1] - 0.01, fz], [S.shin[1] * 1.15, S.shin[1] * 1.2, S.shin[1] * 1.05], 0)
  const claws: Part[] = []
  for (const dz of [-0.4, 0.45]) {
    const root: V3 = [F.toe - F.r[2] * 1.2, F.r[2] * F.flat * 0.8, fz + dz * F.r[2]]
    claws.push(tube(`toe${s}`, [root, [F.toe + 0.012, 0.012, fz + dz * F.r[2] * 1.2]], [F.r[2] * 0.42, F.r[2] * 0.18], 0))
  }
  const subs = [thigh, shin, foot, heelKnob, ...claws]
  return {
    subs,
    part: {
      ...shin,
      name: `leg${s}`,
      bc: [(hip[0] + ankle[0]) / 2, (hip[1] + ankle[1]) / 2, hip[2]],
      br: 0.75,
      dist: (x, y, z) => {
        let d = smin(thigh.dist(x, y, z), shin.dist(x, y, z), 0.07)
        d = smin(d, heelKnob.dist(x, y, z), 0.03)
        d = smin(d, foot.dist(x, y, z), 0.04)
        for (const c of claws) d = smin(d, c.dist(x, y, z), 0.01)
        // the sole cut flat on the ground
        return -smin(-d, y, 0.006)
      },
    },
  }
}

/** the tail: a thick root under the rump, tapering to a rounded point, lying on the ground behind */
function tailPart(D: Design): Part {
  const t = D.S.tail
  return tube(
    'tail',
    t.map(([x, y]): V3 => [x, y, 0]),
    t.map(([, , r]) => r),
    0.06,
  )
}
/** the tail's length along its spine */
const tailLength = (D: Design) => {
  let l = 0
  const t = D.S.tail
  for (let i = 1; i < t.length; i++) l += Math.hypot(t[i]![0] - t[i - 1]![0], t[i]![1] - t[i - 1]![1])
  return l
}
/** a point at fraction u of the tail's length */
const tailAt = (D: Design, u: number): V3 => {
  const t = D.S.tail
  const L = tailLength(D) * u
  let acc = 0
  for (let i = 1; i < t.length; i++) {
    const seg = Math.hypot(t[i]![0] - t[i - 1]![0], t[i]![1] - t[i - 1]![1])
    if (acc + seg >= L || i === t.length - 1) {
      const k = Math.min(1, (L - acc) / seg)
      return [t[i - 1]![0] + (t[i]![0] - t[i - 1]![0]) * k, t[i - 1]![1] + (t[i]![1] - t[i - 1]![1]) * k, 0]
    }
    acc += seg
  }
  return [t[t.length - 1]![0], t[t.length - 1]![1], 0]
}

/** Everything but the limbs and the tail (blended on after, see canguroField). */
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
  parts.push(ellipsoid('hips', S.hips.c, S.hips.r, 0.12))
  parts.push(ellipsoid('belly', S.belly.c, S.belly.r, 0.12, D.TORSO_AXES))
  parts.push(ellipsoid('chest', S.chest.c, S.chest.r, 0.1, D.TORSO_AXES))
  parts.push(
    tube(
      'neck',
      S.neck.map(([x, y]): V3 => [x, y, 0]),
      S.neck.map(([, , r]) => r),
      0.09,
    ),
  )
  parts.push(...headParts(D, nose))
  for (const e of ears) parts.push(e.part)
  return parts
}

/** legs unioned with each other this softly (no webs), and that union blended onto the body this much (small, so the
 * thigh bulges off the hip as its own mass: the conejo's haunch rule); the arms the same */
const LEG_UNION_K = 0.008
const LEG_K = 0.04
const ARM_K = 0.03

/** The body's field: the body parts in order, the legs unioned (LEG_UNION_K) then blended on (LEG_K), the arms the
 * same, then the tail. */
function canguroField(body: Part[], legs: Part[], arms: Part[], tail: Part): Field {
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
    if (dist3(x, y, z, tail.bc) - tail.br < d + tail.k) d = smin(d, tail.dist(x, y, z), tail.k)
    return d
  }
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['body', 'light', 'dark', 'inner', 'band1', 'band2', 'band3', 'claw', 'sole'] as const
export type Region = (typeof REGIONS)[number]
/** regions without paper (plain colour): the claws and the soles */
export const BARE_REGIONS: Region[] = ['claw', 'sole']

/** A colour scheme: its colours and where it puts its markings. */
interface Scheme {
  label: string
  colors: Record<Region, Rgb>
  /** the collar's bands up the neck from its root, and zig-zagged (alebrije) */
  collar: Region[]
  zigzag: boolean
  /** the collar's rings also over the parts that meet the neck (the chin, the jaw, the chest's top): alebrije's, so its
   * zig-zag runs round the throat unbroken instead of giving way to the head's light throat and the torso's colour */
  wholeCollar: boolean
  /** the wrist cuffs and the ankle cuffs, from the wrist / ankle up (each two tile rows) */
  wrist: Region[]
  ankle: Region[]
  /** the ears' rim round the cup */
  earRim: Region
  /** the ears' backs toward the tip in `dark` */
  earTips: boolean
  /** the tail: 'rings' (bands across it near the tip) or 'chevrons' (a pattern all along it) */
  tail: 'rings' | 'chevrons'
  tailBands: Region[]
  /** a diamond on the forehead (alebrije) */
  diamond: Region | null
}

const SCHEMES: Record<CanguroScheme, Scheme> = {
  lavanda: {
    label: 'Lavanda',
    colors: {
      // an eastern grey's lavender-grey, cream belly and chest, pink ear insides
      body: [0xa6, 0x9a, 0xc2],
      light: [0xf7, 0xee, 0xdc],
      dark: [0x6c, 0x5e, 0x88],
      inner: [0xf4, 0xa4, 0xc4],
      band1: [0xe8, 0x2a, 0x8a],
      band2: [0x2e, 0x52, 0xcc],
      band3: [0xfb, 0xb0, 0x1e],
      claw: [0x34, 0x28, 0x34],
      sole: [0x4a, 0x3c, 0x4c],
    },
    collar: ['band1', 'band2', 'band3'],
    zigzag: false,
    wholeCollar: false,
    wrist: ['band1', 'band2'],
    ankle: ['band2', 'band1'],
    earRim: 'band2',
    earTips: true,
    tail: 'rings',
    tailBands: ['band3', 'band1', 'band3', 'band1'],
    diamond: null,
  },
  alebrije: {
    label: 'Alebrije',
    colors: {
      // an alebrije: turquoise with marigold, fuchsia and cobalt zig-zags
      body: [0x1a, 0xb6, 0xb0],
      light: [0xfb, 0xb8, 0x2a],
      dark: [0x14, 0x5c, 0x78],
      inner: [0xfb, 0xc4, 0x4c],
      band1: [0xe8, 0x2a, 0x8a],
      band2: [0x2e, 0x4a, 0xc4],
      band3: [0xf8, 0x84, 0x1c],
      claw: [0x22, 0x1c, 0x2c],
      sole: [0x2c, 0x24, 0x3a],
    },
    collar: ['band1', 'band2', 'band1'],
    zigzag: true,
    wholeCollar: true,
    wrist: ['band2', 'band1'],
    ankle: ['band1', 'band2'],
    earRim: 'band1',
    earTips: false,
    tail: 'chevrons',
    tailBands: ['band1', 'band2'],
    diamond: 'band1',
  },
}

/** the schemes in the panel's order, with their names */
export const SCHEME_OPTIONS = (Object.keys(SCHEMES) as CanguroScheme[]).map((key) => ({ key, label: SCHEMES[key].label }))
/** a scheme's colours, for the page's eyes and lids */
export const schemeColor = (scheme: CanguroScheme, r: Region): Rgb => SCHEMES[scheme].colors[r]
export const CANGURO_PAPER = (scheme: CanguroScheme, tileScale = 1): Paper => ({
  colors: REGIONS.map((r) => SCHEMES[scheme].colors[r]),
  tileW: TILE_W * tileScale,
  tileH: TILE_H * tileScale,
  vox: VOX,
})

/** the collar: bands up the neck's axis from `at` (a fraction of the neck's frame), each `band` wide (world, two tile
 * rows), whole rings (no jitter); alebrije's edges zig-zag round the neck `zig` high, `teeth` times round */
const COLLAR = { at: 0.08, band: 0.05, zig: 0.022, teeth: 7 }
/** the cuffs: each band two tile rows tall */
const CUFF_ROWS = 2
/** the tail's rings (lavanda): from `from` (world, from the tip back), each `band` wide with `gap` of body between */
const TAIL_RINGS = { from: 0.1, band: 0.055, gap: 0.055 }
/** alebrije's tail chevrons: stripes across the tail pointing back, `band` wide, `slant` (world per rad round it) */
const CHEVRON = { band: 0.06, slant: 0.035, from: 0.12 }

const HEAD_NAMES = new Set(['cranium', 'forehead', 'cheek', 'face', 'muzzleEnd', 'nose', 'chin'])
const BODY_NAMES = new Set(['torso', 'hips', 'belly', 'chest'])
/** the parts a whole collar (Scheme.wholeCollar) is painted over: everything round the neck but the nose */
const COLLAR_NAMES = new Set(['neck', ...BODY_NAMES, ...HEAD_NAMES].filter((n) => n !== 'nose'))

interface PaintCtx {
  D: Design
  P: Scheme
  ears: readonly [Ear, Ear]
  muzzle: Part[]
  tailLen: number
}

/** alebrije's zig-zag: a triangle wave round an axis (angle a), ±1 */
const zig = (a: number, teeth: number) => {
  const u = (((a / (2 * Math.PI)) * teeth) % 1 + 1) % 1
  return 4 * Math.abs(u - 0.5) - 1
}

/** Region layout, by part and scheme. `jit` is ±half a tile per region cell (for edges that step). */
function regionOf(C: PaintCtx, name: string, info: PartInfo, p: V3, jit: number): Region {
  const { D, P } = C
  const [x, y, z] = p
  const side = z >= 0 ? 1 : -1
  if (name.startsWith('claw') || name.startsWith('toe')) return 'claw'
  if (name.startsWith('foot')) return y < 0.012 ? 'sole' : 'body'
  if (name.startsWith('hand')) return 'body'
  if (name.startsWith('shin')) {
    // the ankle cuffs: whole tile rows from the first row clear of the foot
    const r0 = Math.ceil((D.S.ankle[1] + 0.03) / TILE_H)
    const row = Math.floor(y / TILE_H) - r0
    if (row >= 0 && row < P.ankle.length * CUFF_ROWS) return P.ankle[Math.floor(row / CUFF_ROWS)]!
    // the shin's inside, light
    return z * side < D.S.ankle[2] - 0.035 ? 'light' : 'body'
  }
  if (name.startsWith('thigh')) {
    // the inner thigh, light (the side facing the belly and the other leg)
    return z * side < D.S.hip[2] - 0.03 && x > D.S.hip[0] - 0.05 ? 'light' : 'body'
  }
  if (name.startsWith('upper') || name.startsWith('fore')) {
    // the wrist cuffs: tile rows up from the wrist
    const wy = D.S.arm.pts[2]![1]
    const r0 = Math.ceil((wy + 0.012) / TILE_H)
    const row = Math.floor(y / TILE_H) - r0
    if (name.startsWith('fore') && row >= 0 && row < P.wrist.length * CUFF_ROWS) return P.wrist[Math.floor(row / CUFF_ROWS)]!
    // the inner arm (facing the chest), light
    const a = D.S.arm.pts
    const t = Math.min(1, Math.max(0, (y - a[0]![1]) / (a[2]![1] - a[0]![1])))
    const ax = a[0]![0] + (a[2]![0] - a[0]![0]) * t
    const az = (a[0]![2] + (a[2]![2] - a[0]![2]) * t) * side
    const o: V3 = [x - ax, 0, z - az]
    return dot(o, norm([-1, 0, -side * 0.6])) > 0.4 * Math.hypot(o[0], o[2]) ? 'light' : 'body'
  }
  if (name === 'tail') {
    const fromTip = (1 - info.t) * C.tailLen
    if (P.tail === 'rings') {
      const k = fromTip - TAIL_RINGS.from
      const per = TAIL_RINGS.band + TAIL_RINGS.gap
      const i = Math.floor(k / per)
      if (k >= 0 && i < P.tailBands.length && k - i * per < TAIL_RINGS.band) return P.tailBands[i]!
      // the underside of the tail near the root, light
      return 'body'
    }
    // chevrons pointing back, alternating bands with the body between, a tip in band3
    if (fromTip < CHEVRON.from) return 'band3'
    const along = info.t * C.tailLen + CHEVRON.slant * Math.abs(Math.atan2(Math.sin(info.a), Math.cos(info.a)))
    const i = Math.floor(along / CHEVRON.band)
    if (info.t < 0.08) return 'body'
    return i % 2 === 0 ? 'body' : P.tailBands[Math.floor(i / 2) % P.tailBands.length]!
  }
  if (name === 'earL' || name === 'earR') {
    const e = C.ears[name === 'earL' ? 0 : 1]
    if (inHollow(e, p)) return 'inner'
    const off = sub(p, e.base)
    const u = Math.min(1, Math.max(0, dot(off, e.dir) / e.len))
    const lat = norm(cross(e.dir, e.fv))
    const R = lerpTable(EAR_R, u) * e.len
    // the rim: the ear's edge all round (a tile wide, both faces) and its tip; the front inside it pale, the back in
    // the coat (darkening toward the tip)
    if (u > 0.93 || Math.abs(dot(off, lat)) > R - 0.026) return P.earRim
    if (dot(tangent(off, e.dir), e.fv) > 0) return 'inner'
    if (P.earTips && u + jit * 1.5 > 0.62) return 'dark'
    return 'body'
  }
  // the collar: whole rings up the neck's axis (zig-zag edges for alebrije), over the neck and the head's back
  const s = D.neckS(p) * D.nlen
  const nOff: V3 = sub(sub(p, D.N0), mul(D.ndir, dot(sub(p, D.N0), D.ndir)))
  const collared = P.wholeCollar ? COLLAR_NAMES.has(name) : name === 'neck' || name === 'chest'
  if (collared && s > 0 && Math.hypot(...nOff) < D.S.neck[0]![2] + 0.05) {
    const a = Math.atan2(nOff[2], dot(nOff, [-D.ndir[1], D.ndir[0], 0]))
    const zz = P.zigzag ? COLLAR.zig * zig(a, COLLAR.teeth) : 0
    const k = s - COLLAR.at * D.nlen - zz
    const i = Math.floor(k / COLLAR.band)
    if (k >= 0 && i < P.collar.length) return P.collar[i]!
  }
  if (HEAD_NAMES.has(name)) {
    const l = D.hlocal(p)
    // the throat and chin: light under a line along the jaw
    const under = -0.098 - 0.05 * smooth(0.25, 0.5, l[0]) + 0.02 * smooth(0.1, -0.1, l[0])
    if (l[1] + jit * 0.4 < under && name !== 'nose') return 'light'
    if (P.diamond && l[0] > -0.02 && l[0] < 0.26) {
      // a diamond on the forehead, on the head's top
      const dx = Math.abs(l[0] - 0.12) / 0.11
      const dz = Math.abs(l[2]) / 0.06
      if (l[1] > 0.1 && dx + dz < 1) return P.diamond
    }
    // a light muzzle tip, its edge following the muzzle's own form
    let near = Infinity
    for (const q of C.muzzle) near = Math.min(near, q.dist(...p))
    const env = Math.hypot((l[0] - 0.52) / 0.19, (l[1] + 0.07) / 0.12, l[2] / 0.1)
    if (env + jit * 0.8 < 1 && near < 0.02) return 'light'
    return 'body'
  }
  if (name === 'neck') {
    // the throat: the neck's front, light
    const o = sub(p, D.N0)
    const f = dot(o, [D.ndir[1], -D.ndir[0], 0])
    const r = Math.hypot(f, o[2])
    return f > 0.55 * r ? 'light' : 'body'
  }
  if (BODY_NAMES.has(name)) {
    // the front of the torso, light from the chest down the belly (a band round its front, widest on the belly)
    const o = sub(p, D.T0)
    const s = D.torsoS(p)
    const f = dot(o, D.tfwd)
    const w = 0.62 + 0.1 * smooth(0.6, 0.1, s)
    const a = Math.atan2(Math.abs(z), f)
    if (f > 0 && a + jit * 1.5 < w && s > -0.15 && s < 1.08) return 'light'
    return 'body'
  }
  return 'body'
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
          const d = q.dist(...p)
          if (d < best) {
            best = d
            part = q
          }
        }
        if (!part) continue
        part.info(...p, info)
        const jit = (hash(i, j, k, 1) - 0.5) * TILE_H
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(C, part.name, info, p, jit))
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
 * thigh, shin, foot per side · five tail bones */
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
] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 3, 3, 3, 1, 1, 7, 8, 0, 0, 11, 12, 13, 14, 0, 17, 18, 19, 20]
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
export const TAIL_BONES = [17, 18, 19, 20, 21] as const
/** where each tail bone starts along the tail (fraction of its length) */
const TAIL_AT = [0, 0.16, 0.34, 0.54, 0.75]
/** the jaw's hinge (head-local): partway back along the jaw, a little above the slit (the venado's) */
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
const SKIN_TAU = 0.03
/** leg sub-groups (thigh, shin, foot) blend more tightly at the knee and the ankle */
const LEG_TAU = 0.018
/** along the torso (0 pelvis … 1 shoulders): the spine's share over the root's rises over this */
const SPINE_RAMP: [number, number] = [0.28, 0.62]
/** along the neck's frame: the neck's share over the body's, and the head's over the neck's */
const NECK_RAMP = { body: [-0.06, 0.28] as [number, number], head: [0.72, 0.96] as [number, number] }

function skinner(D: Design, parts: Part[], jawShare: (p: V3) => number, tailLen: number) {
  const d = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const e = new Float64Array(GROUPS)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  const tail = parts.find((q) => q.name === 'tail')!
  const A = D.S.arm.pts
  const armLen = Math.hypot(...sub(A[1]!, A[0]!))
  const armDir = norm(sub(A[1]!, A[0]!))
  void tailLen
  return (p: V3): Float64Array => {
    d.fill(Infinity)
    for (const q of parts) {
      const g = groupOf(q.name)
      if (g === undefined) continue
      if (dist3(...p, q.bc) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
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
    let sum = 0
    for (let g = 0; g < GROUPS; g++) {
      const leg = g >= G.thighL && g <= G.footR
      sum += e[g] = Math.exp(-(d[g]! - m) / (leg ? LEG_TAU : SKIN_TAU))
    }
    // the body, the neck and the head by how far along the neck (so the neck bends evenly along its length); the
    // head's own parts stay the head's
    const s = D.neckS(p)
    const bn = e[G.body]! + e[G.neck]!
    const a0 = smooth(NECK_RAMP.body[0], NECK_RAMP.body[1], s)
    e[G.body] = bn * (1 - a0)
    e[G.neck] = bn * a0
    const hn = e[G.neck]! + e[G.head]!
    const headOwn = e[G.head]! / (hn || 1)
    const a1 = Math.max(smooth(NECK_RAMP.head[0], NECK_RAMP.head[1], s), headOwn * smooth(0.6, 0.8, s))
    e[G.neck] = hn * (1 - a1)
    e[G.head] = hn * a1
    w.fill(0)
    // the body splits between the root (hips) and the spine (chest) along the torso
    const body = e[G.body]! / sum
    const sp = smooth(SPINE_RAMP[0], SPINE_RAMP[1], D.torsoS(p))
    w[0] = body * (1 - sp)
    w[SPINE_BONE] = body * sp
    w[NECK_BONE] = e[G.neck]! / sum
    w[HEAD_BONE] = e[G.head]! / sum
    w[EAR_BONES[0]] = e[G.earL]! / sum
    w[EAR_BONES[1]] = e[G.earR]! / sum
    // each arm splits between its upper and forearm at the elbow
    for (const [i, g] of [G.armL, G.armR].entries()) {
      const aw = e[g]! / sum
      if (aw < 1e-6) continue
      const sd = i === 0 ? 1 : -1
      const sh: V3 = [A[0]![0], A[0]![1], A[0]![2] * sd]
      const k = dot(sub(p, sh), [armDir[0], armDir[1], armDir[2] * sd]) / armLen
      const low = smooth(0.85, 1.12, k)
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
      const band = 0.035
      for (let i = 0; i < 5; i++) {
        const lo = i === 0 ? 0 : smooth(TAIL_AT[i]! - band, TAIL_AT[i]! + band, t)
        const hi = i === 4 ? 0 : smooth(TAIL_AT[i + 1]! - band, TAIL_AT[i + 1]! + band, t)
        w[TAIL_BONES[i]!] = tw * ((i === 0 ? 1 : lo) - hi)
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

// ── face (the venado's: eyes, nostrils, the mouth's slit right through the muzzle, the lips pressed shut) ──────
const EYE_SINK = 0.034
const SOCKET = { out: -0.0045, r: 0.0588, k: 0.008 }
/** the eyes: on the sides, about halfway from the nose to the ears' roots, turned forward enough that both show
 * head-on over the narrow face */
const EYE_FROM: V3 = [0.06, 0.035, 0]
const EYE_DIR: V3 = [0.36, 0.26, 0.9]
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
/** the mouth's details at this scale of the vaca's drawn numbers (world): a small mouth */
const ML = 0.72
const MOUTH_LINE = { side: -0.0185 * ML, front: -0.019 * ML }
const LIP = 0.0105 * ML
const LOWER_LIP = { r: 0.0115 * ML, drop: 0.004 * ML }
const ROLL = { r: 0.0125 * ML, up: 0.0145 * ML, in: 0.0065 * ML, k: 0.007 * ML }
const LOW_ROLL = { r: 0.0135 * ML, over: 0.001 * ML, in: 0.0065 * ML, k: 0.008 * ML }
/** the slit's half-height at least (mesher cells: less and the lips fuse into a curtain when it opens) */
const SLIT_CELLS = 1.6
const SLIT = {
  h: Math.max(0.0105 * ML, SLIT_CELLS * MESH_H),
  corner: 0.75,
  grow: 0.32,
  hMax: 0.034 * ML,
  depth: 0.045,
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
ROLL.up = SLIT.h + (0.0145 - 0.0105) * ML
/** the jaw's rest: slid up by the slit's whole gap, so the lips press shut (a thin line, not a grin) */
const JAW_SHUT = 2 * SLIT.h
const JAW = { ramp: 0.004, rampBack: 0.06, fade: [0.24, 0.35] as [number, number], deep: { ramp: 0.014, from: 0.02, to: 0.036 } }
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
const WALL_INK = { lip: 0.005, lipTo: [0.003, 0.006] as [number, number], rim: 0.001, dark: [0.35, 0.6] as [number, number] }
const LIP_INK = { value: 0.005, bead: 0.003, lower: 0.018 }
const TONGUE_INK = -0.075
const TONGUE = { from: 0.016, drop: 0.015, back: 0.445, k: 0.011 }
/** the nostrils: commas on the rhinarium's front corners, splayed out */
const NOSTRIL_AT: V3 = [0.7, 0.2, 0.62]
const NOSTRIL_HEAD: V3 = [0.013, 0.01, 0.013]
const NOSTRIL_TAIL: V3 = [0.018, 0.0075, 0.01]
const NOSTRIL_SHADE = { dark: 0.5, depth: 0.01 }
const PAD_GROW = 0.003
/** the cleft upper lip: a narrow groove down the midline from the nose pad, stopping a tile above the mouth */
const CLEFT = { r: [0.006, 0.02, 0.006] as V3, stop: 0.026 }

function face(D: Design, f: Field, eyeScale: number, nose: Part) {
  const { hat, hdir, hlocal, HK } = D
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
    nostrils.push(ellipsoid('nostril', add(p, n, 0.002), NOSTRIL_HEAD, 0, [along, across, n]))
    nostrils.push(ellipsoid('nostril', add(add(p, along, 0.016), n, 0.0015), NOSTRIL_TAIL, 0, [along, across, n]))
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
      out.push({ p, r: ctrl(2, t) })
    }
    return out
  }
  rough.push(...sideLine(1))
  for (let i = 1; i < MOUTH_FRONT.steps; i++) {
    const th = MOUTH_FRONT.th * (1 - (2 * i) / MOUTH_FRONT.steps)
    const { p } = hitSurface(f, hat([MOUTH_FRONT.x, MOUTH_Y, 0]), hdir(norm([Math.cos(th), MOUTH_FRONT.drop, Math.sin(th)])), 0.4)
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
    return MOUTH_LINE.side + (MOUTH_LINE.front - MOUTH_LINE.side) * (1 - smooth(0.12, 0.34, mid)) + 0.004 * smooth(0.94, 1, mid)
  }
  const mouthC: V3 = mul(line.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 1 / line.length)
  const mouthR = Math.max(...line.map((q) => Math.hypot(...sub(q, mouthC)))) + 0.05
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
  const lineDist = (p: V3) => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return 1
    let bd = Infinity
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i]!
      const ab = sub(line[i + 1]!, a)
      const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
      const o = sub(add(a, ab, k), p)
      bd = Math.min(bd, dot(o, o))
    }
    return Math.sqrt(bd)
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
  // the cleft: from under the nose pad down the midline, stopping a tile above the mouth's middle
  const noseBottom = hitSurface(f, hat([NOSE.c[0], NOSE.c[1], 0]), hdir([0.35, -1, 0]), 0.3).p
  const mouthMid = line[Math.floor(line.length / 2)]!
  const cleftDir = norm(sub(mouthMid, noseBottom))
  const cleftLen = Math.max(0.005, Math.hypot(...sub(mouthMid, noseBottom)) - CLEFT.stop)
  const cleftN = gradient(f, ...noseBottom)
  const cleft = ellipsoid('cleft', add(add(noseBottom, cleftDir, cleftLen * 0.5), cleftN, 0.001), [CLEFT.r[0], Math.max(CLEFT.r[1], cleftLen * 0.55), CLEFT.r[2]], 0, [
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
      for (const s of sockets) d = -smin(-d, dist3(x, y, z, s.c) - s.r, SOCKET.k)
      if (near(cleft, p, 0.02)) d = -smin(-d, cleft.dist(x, y, z), 0.004)
      if (Math.hypot(...sub(p, mouthC)) > mouthR + 0.05) {
        for (const o of nostrils) if (near(o, p, 0.02)) d = -smin(-d, o.dist(x, y, z), 0.005)
        return d
      }
      for (const l of lips) if (near(l, p, 0.04)) d = smin(d, l.dist(x, y, z), 0.012)
      d = -smin(-d, slit(p), 0.005)
      if (near(rollLip, p, 0.02)) d = smin(d, rollLip.dist(x, y, z), ROLL.k)
      if (near(lowRollLip, p, 0.02)) d = smin(d, lowRollLip.dist(x, y, z), LOW_ROLL.k)
      if (d > -0.01) d = smin(d, tongue(p), 0.005)
      for (const o of nostrils) if (near(o, p, 0.02)) d = -smin(-d, o.dist(x, y, z), 0.005)
      return d
    }
  const inkAt = (p: V3) => {
    const depth = Math.max(0, -f(...p))
    // the rhinarium: charcoal inside the nose's ellipsoid (a steep ramp), the nostrils darker
    const padD = nose.dist(...p) - PAD_GROW
    let nk = padD < 0.03 ? Math.min(1, Math.max(PAD_INK, PAD_INK + padD * 60)) : 1
    const o = nearest(nostrils, p, 0.02)
    if (o < 0.03) {
      const n0 = o + 0.004 - 1.5 * depth
      nk = Math.min(nk, PAD_INK + (NOSTRIL_INK - PAD_INK) * smooth(0.002, -0.002, n0))
    }
    // the cleft: dark in its groove
    if (near(cleft, p, 0.01) && cleft.dist(...p) < 0.0015) nk = Math.min(nk, -0.03)
    if (slit(p) >= 0.008) {
      const low = near(lowRollLip, p, 0.02) ? lowRollLip.dist(...p) : 1
      const upD = near(rollLip, p, 0.02) ? rollLip.dist(...p) : 1
      const lowRim = lineDist(p) < LIP_INK.lower && jawShare(p) > 0.5
      return Math.min(low, upD) < LIP_INK.bead || lowRim ? Math.min(nk, LIP_INK.value) : nk
    }
    const low = near(lowRollLip, p, 0.02) ? lowRollLip.dist(...p) : 1
    const upD = near(rollLip, p, 0.02) ? rollLip.dist(...p) : 1
    const into = depth / inkReachAt(hlocal(p))
    let wall = Math.min(nk, WALL_INK.lip + (WALL_INK.rim - WALL_INK.lip) * smooth(WALL_INK.lipTo[0], WALL_INK.lipTo[1], depth))
    wall = wall + (WALL_INK_MIN - wall) * smooth(WALL_INK.dark[0], WALL_INK.dark[1], into)
    const lipD = Math.min(upD, low)
    wall = wall + (Math.max(wall, LIP_INK.value) - wall) * smooth(0.008, 0.0015, lipD)
    const l = hlocal(p)
    const below = (slitY(l[0], l[2]) - l[1]) * HK
    const onTongue = smooth(0.003, 0, tongue(p)) * smooth(0.9, 0.99, jawShare(p)) * smooth(0.003, 0.007, below)
    return Math.min(wall, WALL_INK_MIN + (TONGUE_INK - WALL_INK_MIN) * onTongue)
  }
  const shadeAt = (p: V3) => {
    if (nearest(nostrils, p, 0.02) > 0.008) return 1
    const k = Math.min(1, Math.max(0, -f(...p) / NOSTRIL_SHADE.depth))
    return 1 - NOSTRIL_SHADE.dark * k * k * (3 - 2 * k)
  }
  const pocketAt = (p: V3) => {
    if (slit(p) >= 0.008) return 0
    const into = -f(...p) / inkReachAt(hlocal(p))
    return smooth(WALL_INK.dark[0] - 0.15, WALL_INK.dark[0], into) * smooth(-0.002, 0.004, tongue(p))
  }
  const noseTip = hitSurface(f, hat(NOSE.c), hdir([1, 0.1, 0])).p
  return { eyes, nose: noseTip, mouth: line, front: mouthMid, carve, inkAt, lineAt, shadeAt, jawShare, pocketAt }
}

// ── flaps ───────────────────────────────────────────────────────────────────
/** the share of sampled flaps kept per bone (BONES order): the back (root, spine), the back of the neck, the thighs and
 * the top of the tail; none on the head, jaw, ears, arms, shins or feet */
const FLAP_KEEP = [0.08, 0.08, 0.14, 0, 0, 0, 0, 0, 0, 0, 0, 0.1, 0.1, 0, 0, 0, 0, 0.1, 0.1, 0.1, 0.08, 0]
/** a flap only where one bone holds this much of the skin (shared skin stretches under a rigid flap) */
const FLAP_DOMINANT = 0.95
const NO_FLAP: Region[] = ['light', 'dark', 'inner', 'claw', 'sole', 'band1', 'band2', 'band3']

function bodyFlaps(D: Design, body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, avoid: { p: V3; r: number }[], colors: Record<Region, Rgb>): Flap[][] {
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (avoid.some((a) => dist3(...p, a.p) < a.r)) return null
      const r = regionAt(tiles, p)
      if (NO_FLAP.includes(r)) return null
      const w = weights(p)
      const b = dominant(w)
      if (w[b]! < FLAP_DOMINANT) return null
      const o = sub(p, D.T0)
      // the body: only its back (behind the torso's axis)
      if ((b === 0 || b === SPINE_BONE) && dot(o, D.tfwd) > -0.05) return null
      // the neck: only its back
      if (b === NECK_BONE && dot(sub(p, D.N0), [D.ndir[1], -D.ndir[0], 0]) > -0.02) return null
      // the thighs: their outside and back, not the knee's front
      if ((b === THIGH_BONES[0] || b === THIGH_BONES[1]) && Math.abs(p[2]) < D.S.hip[2] + 0.04) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? colors[r] : null
    },
    (p) => {
      const b = dominant(weights(p))
      if (b >= TAIL_BONES[0] && b <= TAIL_BONES[4]) return [-1, 0, 0]
      if (b === THIGH_BONES[0] || b === THIGH_BONES[1]) return [-0.3, -1, 0]
      return mul(D.tdir, -1)
    },
    17,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const b = dominant(weights(f.p))
    // the tail: only its top
    if (b >= TAIL_BONES[0] && b <= TAIL_BONES[4] && f.n[1] < 0.3) continue
    if (f.n[1] > 0.7) {
      f.scale *= 0.6
      f.lift *= 0.4
    }
    out[b]!.push(f)
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Canguro {
  /** the whole body, skinned to BONES; it carries `ink`, `inkLine`, `shade` and
   * `planeBias` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  eyeScale: number
  flaps: Flap[][]
  /** each bone's pivot (rest pose), the toes' tips (rest, for the legs' IK), the jaw's rest under the head (slid up
   * to shut the mouth) */
  pivots: V3[]
  toes: V3[]
  jawRest: V3
  /** the front of the mouth between the lips (rest pose): the bite point */
  bite: V3
  mouth: V3[]
  /** the standing height to the ear tips, and nose to tail tip (world), for the notes */
  size: { ears: number; length: number }
}

function bounds(parts: Part[], pad: number): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, p.bc[i]! - p.br - pad)
      max[i] = Math.max(max[i]!, p.bc[i]! + p.br + pad)
    }
  min[1] = Math.max(min[1]!, -0.02)
  min[2] = Math.max(min[2]!, -0.5)
  max[2] = Math.min(max[2]!, 0.5)
  return { min, max }
}

/** the face's tiles prefer the forward plane (the face slopes, where up and forward tie) from the brow to the nose */
const FACE_BIAS = 0.7
const FACE_SPAN: [number, number, number, number] = [-0.2, -0.08, 0.56, 0.64]
const FACE_SIDE = 0.7
const EAR_BIAS = 0.4
const NECK_BIAS = 0.25

/** `scheme` the colours; `simplify`: null keeps the mesher's full grid (?mesh=full). */
export function buildCanguro(scheme: CanguroScheme, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null = null): Canguro {
  const D = design()
  const P = SCHEMES[scheme]
  const eyeScale = D.S.eye
  const nose = nosePart(D)
  const ears = [earPart(D, 1), earPart(D, -1)] as const
  const core = bodyParts(D, ears, nose)
  const legs = [legPart(D, 1), legPart(D, -1)]
  const arms = [armPart(D, 1), armPart(D, -1)]
  const tail = tailPart(D)
  const plain = canguroField(
    core,
    legs.map((l) => l.part),
    arms.map((a) => a.part),
    tail,
  )
  const { eyes, nose: noseTip, mouth, front, carve, inkAt, lineAt, shadeAt, jawShare, pocketAt } = face(D, plain, eyeScale, nose)
  const f = carve(plain)
  const skinParts = [...core, ...legs.flatMap((l) => l.subs), ...arms.flatMap((a) => a.subs), tail]
  const b = bounds([...core, ...legs.map((l) => l.part), tail, ...arms.map((a) => a.part)], 0.03)
  // (the legs' bounding spheres are loose: the ground and the tail bound the mesh below and behind)
  const body = surfaceNets(f, b.min, b.max, MESH_H)
  const tailLen = tailLength(D)
  const weights = skinner(D, skinParts, jawShare, tailLen)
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
    lock[i] = (ink[i]! < INK_KEEP && dist3(...p, noseTip) < 0.12) || Math.hypot(line[0]!, line[1]!, line[2]!) < INK_KEEP ? 1 : 0
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  body.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  addSkin(body, weights)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const muzzle = core.filter((q) => q.name === 'muzzleEnd' || q.name === 'nose' || q.name === 'chin')
  const tiles = paint({ D, P, ears, muzzle, tailLen }, skinParts, b.min, dims)
  const avoid = [...eyes.map((e) => ({ p: e.p, r: 0.1 * eyeScale })), { p: noseTip, r: 0.1 }, ...mouth.map((p) => ({ p, r: 0.04 }))]
  const flaps = bodyFlaps(D, body, tiles, flapSettings, weights, avoid, P.colors)
  const geo = simplify ? simplifyMesh(body, simplify, lock) : body
  const S = D.S
  const side = (v: V3, s: number): V3 => [v[0], v[1], v[2] * s]
  const pivots: V3[] = [
    [S.hip[0], S.hip[1], 0],
    add(D.T0, D.tdir, D.tlen * 0.42),
    [S.neck[0]![0] - 0.01, S.neck[0]![1] - 0.03, 0],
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
  const toes: V3[] = [side([S.foot.toe, 0.02, S.ankle[2]], 1), side([S.foot.toe, 0.02, S.ankle[2]], -1)]
  let top = 0
  const bp = geo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < bp.count; i++) top = Math.max(top, bp.getY(i))
  return {
    body: geo,
    tiles,
    eyes,
    eyeScale,
    flaps,
    pivots,
    toes,
    jawRest: add(sub(pivots[JAW_BONE]!, pivots[HEAD_BONE]!), D.hdir([0, 1, 0]), JAW_SHUT),
    bite: front,
    mouth,
    size: { ears: top, length: noseTip[0] - (S.tail[S.tail.length - 1]![0] - S.tail[S.tail.length - 1]![2]) },
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface CanguroPose {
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
  /** per ear [left, right]: lean back, tip out, and swivel about its own length (+ = the cup turns out) */
  earBack: [number, number]
  earOut: [number, number]
  earTurn: [number, number]
  /** per arm: swing at the shoulder (+ = forward and up), out to the side, bend at the elbow (+ = the hand up) */
  shoulder: [number, number]
  armOut: [number, number]
  elbow: [number, number]
  /** per leg: the toe's offset from its rest (world x, y), and the foot's turn (+ = the toes up, − = the heel up) */
  toeX: [number, number]
  toeY: [number, number]
  foot: [number, number]
  /** the tail: its first bone's angle in the world against rest (− = lifted back and up), the rest bend (+ = down),
   * and a swing to the side */
  tail: [number, number, number, number, number]
  tailSwing: number
}

export const FROZEN: CanguroPose = {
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
  earTurn: [0, 0],
  shoulder: [0, 0],
  armOut: [0, 0],
  elbow: [0, 0],
  toeX: [0, 0],
  toeY: [0, 0],
  foot: [0, 0],
  tail: [0, 0, 0, 0, 0],
  tailSwing: 0,
}

/** How much of each motion (1 = as designed) and the rate (× the clip's). */
export interface CanguroAmount {
  legs: number
  body: number
  head: number
  ears: number
  arms: number
  tail: number
  rate: number
}
export const CANGURO_AMOUNT: CanguroAmount = { legs: 1, body: 1, head: 1, ears: 1, arms: 1, tail: 1, rate: 1 }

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

/** one hop (s) */
export const HOP = 0.72

/**
 * The hop, on the spot: both feet together. It lands and crouches (–0.12 of the cycle), springs with the feet pushing
 * back off the toes (–0.3), the body tipping near level in the air, the arms tucked, the tail straight out behind as
 * a counterweight; the feet swing forward under it and it lands feet first (0.84). The root travels a loop (forward
 * in the air, back on the ground), so it hops in place.
 */
export function hopPose(t: number, headYaw = 0, a: CanguroAmount = CANGURO_AMOUNT): CanguroPose {
  const u = (((t * a.rate) / HOP) % 1 + 1) % 1
  const L = a.legs
  const y = keyed(
    [
      [0, -0.03],
      [0.12, -0.13],
      [0.24, -0.06],
      [0.32, 0.08],
      [0.52, 0.3],
      [0.72, 0.1],
      [0.84, -0.02],
      [1, -0.03],
    ],
    u,
  )
  const x = keyed(
    [
      [0, -0.04],
      [0.3, 0.02],
      [0.55, 0.1],
      [0.84, 0.02],
      [1, -0.04],
    ],
    u,
  )
  const pitch = keyed(
    [
      [0, -0.5],
      [0.12, -0.62],
      [0.3, -0.98],
      [0.55, -0.92],
      [0.78, -0.58],
      [1, -0.5],
    ],
    u,
  )
  const toeX = keyed(
    [
      [0, 0],
      [0.28, 0],
      [0.42, -0.34],
      [0.56, -0.3],
      [0.74, 0.04],
      [0.84, 0.02],
      [1, 0],
    ],
    u,
  )
  const toeY = keyed(
    [
      [0, 0],
      [0.28, 0],
      [0.42, 0.24],
      [0.56, 0.32],
      [0.74, 0.14],
      [0.84, 0],
      [1, 0],
    ],
    u,
  )
  const foot = keyed(
    [
      [0, 0],
      [0.14, 0],
      [0.3, -1.0],
      [0.45, -0.85],
      [0.7, -0.2],
      [0.84, 0],
      [1, 0],
    ],
    u,
  )
  const air = smooth(0.25, 0.4, u) * (1 - smooth(0.7, 0.86, u))
  return {
    ...FROZEN,
    x: x * a.body,
    y: y * a.body,
    pitch: pitch * a.body,
    spine: a.body * (0.12 * air - 0.05),
    neck: a.head * (0.25 + 0.2 * air),
    nod: a.head * (0.35 + 0.15 * air - 0.08 * Math.sin(2 * Math.PI * u)),
    headYaw,
    earBack: pair(a.ears * (0.25 + 0.2 * air)),
    earOut: pair(a.ears * 0.08),
    // the arms tucked in front of the chest
    shoulder: pair(a.arms * (0.35 + 0.15 * air)),
    elbow: pair(a.arms * (1.0 + 0.2 * air)),
    toeX: pair(toeX * L),
    toeY: pair(toeY * L),
    foot: pair(foot * L),
    // the tail straight out behind, lifting a little in the air
    tail: [a.tail * (-0.72 - 0.1 * air), a.tail * 0.32, a.tail * 0.26, a.tail * 0.14, a.tail * 0.06],
    tailSwing: 0,
  }
}

/** an ear swivel: a turn out and back, once every `period` s at phase `at` */
const swivel = (t: number, period: number, at: number) => {
  const x = ((t % period) / period - at) * period
  return x > 0 && x < 1.4 ? Math.sin((x / 1.4) * Math.PI) : 0
}

/** The blinks: every 3–4 s at uneven gaps with the odd double blink. */
const BLINKS = [1.1, 4.4, 7.6, 7.92, 11.3]
const BLINK_PERIOD = 13.8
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

/** one idle loop (s) */
export const IDLE = 10

/**
 * Standing about, upright: a slow breath, the ears swivelling one at a time, the nose twitching, a slow look round, a
 * tail shift, and now and then a scratch of the chest with the right forepaw.
 */
export function idlePose(t: number, headYaw = 0, a: CanguroAmount = CANGURO_AMOUNT): CanguroPose {
  const u = (((t * a.rate) % IDLE) + IDLE) % IDLE
  const breath = Math.sin((2 * Math.PI * t) / 3.4)
  const look = keyed(
    [
      [0, 0],
      [1.6, 0],
      [2.1, 0.35],
      [3.6, 0.35],
      [4.1, -0.2],
      [5.6, -0.2],
      [6.1, 0],
    ],
    u,
  )
  // the nose twitches: quick small lifts in bursts
  const tw = keyed(
    [
      [2.4, 0],
      [2.5, 1],
      [3.2, 1],
      [3.3, 0],
      [7.9, 0],
      [8.0, 1],
      [8.5, 1],
      [8.6, 0],
    ],
    u,
  )
  const twitch = tw * 0.035 * Math.max(0, Math.sin(2 * Math.PI * 6 * t))
  // the scratch: the right paw up to the chest, rubbing
  const sc = keyed(
    [
      [6.4, 0],
      [6.8, 1],
      [8.2, 1],
      [8.6, 0],
    ],
    u,
  )
  const rub = sc * Math.sin(2 * Math.PI * 5 * t)
  const shift = keyed(
    [
      [0, 0],
      [4.4, 0],
      [5.0, 1],
      [8.8, 1],
      [9.6, 0],
    ],
    u,
  )
  return {
    ...FROZEN,
    y: a.body * -0.004 * (1 - breath),
    breath: 1 + a.body * 0.012 * breath,
    spine: a.body * (0.01 * breath - 0.04 * sc),
    neck: a.head * (0.02 * breath - 0.06 * sc),
    nod: a.head * (twitch - 0.1 * sc),
    headYaw: headYaw + a.head * look * (1 - sc),
    earTurn: [a.ears * 0.75 * swivel(u, IDLE, 0.12), a.ears * 0.75 * swivel(u, IDLE, 0.52)],
    earBack: [a.ears * 0.1 * swivel(u, IDLE, 0.3), a.ears * 0.1 * swivel(u, IDLE, 0.75)],
    shoulder: [a.arms * 0.04 * breath, a.arms * (0.04 * breath + sc * (0.55 + 0.08 * rub))],
    armOut: [0, a.arms * sc * 0.05],
    elbow: [a.arms * 0.03, a.arms * sc * (1.25 + 0.15 * rub)],
    tail: [a.tail * 0.03 * shift, a.tail * -0.04 * shift, 0, 0, 0],
    tailSwing: a.tail * 0.12 * shift,
  }
}

/** one feed (s): down onto the forepaws, three nibbles at the grass, back up, chewing, a pause */
export const EAT = 7
/** the pentapedal crouch: the body tipped forward about the hips onto the forepaws and tail, the hips lowered a
 * little (they stay high), the forepaws on the ground, the head down to the grass with the muzzle pointing down and
 * forward (~1 rad under level: pointed straight down, the opening turned back toward the chest) */
export const GRAZE = { pitch: -1.1, y: -0.15, x: 0.04, spine: -0.26, neck: -0.1, nod: 0.75, shoulder: 1.0, elbow: 0 }
/** the bites' times (s into the clip) and how wide the jaw opens (rad) */
export const BITES = [1.2, 1.9, 2.6]
const JAW_OPEN = { bite: 0.4, chew: 0.12 }

/**
 * Grazing: tips forward onto the forepaws and tail (–1.0 s), the head down to a tuft of grass; three nibbles (the
 * jaw wide open, a snap shut, a small tug) (–3.2 s); sits back up (–4.0 s) and chews with the jaw working sideways
 * (–6.3 s).
 */
export function eatPose(t: number, headYaw = 0, a: CanguroAmount = CANGURO_AMOUNT): CanguroPose {
  const u = (t * a.rate) % EAT
  const down = keyed(
    [
      [0, 0],
      [1.0, 1],
      [3.2, 1],
      [4.0, 0],
    ],
    u,
  )
  let bite = 0
  let tug = 0
  for (const at of BITES) {
    const x = u - at
    if (x < -0.3 || x > 0.7) continue
    bite = Math.max(bite, x < 0 ? smooth(-0.3, 0, x) : 1 - smooth(0.2, 0.34, x))
    tug = Math.max(tug, smooth(0.25, 0.36, x) * (1 - smooth(0.36, 0.62, x)))
  }
  const chewOn = smooth(3.9, 4.2, u) * (1 - smooth(6.1, 6.4, u))
  const cp = 2 * Math.PI * 2 * (u - 3.9)
  const chewOpen = chewOn * (0.5 - 0.5 * Math.cos(cp))
  const grind = chewOn * Math.sin(cp - 0.8)
  const breath = Math.sin((2 * Math.PI * t) / 3.4)
  const G = GRAZE
  return {
    ...FROZEN,
    x: a.body * G.x * down,
    y: a.body * (G.y * down - 0.004 * (1 - breath)),
    pitch: a.body * G.pitch * down,
    breath: 1 + 0.01 * breath,
    spine: a.body * G.spine * down,
    neck: a.head * (G.neck * down + 0.04 * tug - 0.05 * chewOn),
    nod: a.head * (G.nod * down + 0.08 * tug + 0.05 * chewOn),
    headYaw: headYaw * (1 - down) + a.head * 0.05 * grind,
    jaw: a.head * (JAW_OPEN.bite * bite + JAW_OPEN.chew * chewOpen),
    jawSide: a.head * 0.05 * grind,
    earBack: pair(a.ears * (0.2 * down)),
    earOut: pair(a.ears * (0.12 * down)),
    earTurn: [a.ears * 0.3 * down * Math.sin(t * 1.3), a.ears * -0.25 * down * Math.sin(t * 1.1 + 1)],
    shoulder: pair(a.arms * G.shoulder * down),
    elbow: pair(a.arms * G.elbow * down),
    // the tail stays on the ground as the hips turn over it
    tail: [a.tail * 0.2 * down, a.tail * -0.1 * down, a.tail * -0.06 * down, 0, 0],
    foot: pair(0),
  }
}

/** one bout (s) */
export const BOX = 4.6

/**
 * Boxing: it rears up tall on its tail (–0.6 s), the feet leave the ground in a two-footed kick forward (–1.0 s) and
 * come back down (–1.5 s); then quick jabs with the forepaws, left, right, left, right, the head pulled back out of
 * reach (–3.6 s), and it settles (–4.6 s).
 */
export function boxPose(t: number, headYaw = 0, a: CanguroAmount = CANGURO_AMOUNT): CanguroPose {
  const u = (t * a.rate) % BOX
  const rear = keyed(
    [
      [0, 0],
      [0.55, 1],
      [1.45, 1],
      [1.9, 0.35],
      [3.6, 0.35],
      [4.4, 0],
    ],
    u,
  )
  const kick = keyed(
    [
      [0.5, 0],
      [0.8, 1],
      [1.1, 1],
      [1.45, 0],
    ],
    u,
  )
  const guard = keyed(
    [
      [0.2, 0],
      [0.6, 1],
      [3.7, 1],
      [4.4, 0],
    ],
    u,
  )
  // the jabs: each a quick punch out and back
  const jab = (at: number) => {
    const x = u - at
    return x < 0 || x > 0.36 ? 0 : x < 0.12 ? smooth(0, 0.12, x) : 1 - smooth(0.12, 0.36, x)
  }
  const jL = Math.max(jab(1.9), jab(2.7))
  const jR = Math.max(jab(2.3), jab(3.1))
  return {
    ...FROZEN,
    // up on the tail: the hips rise, the body leans back a touch
    y: a.body * (0.3 * rear + 0.06 * kick),
    x: a.body * -0.1 * rear,
    pitch: a.body * (0.16 * rear - 0.1 * kick),
    breath: 1,
    spine: a.body * (0.06 * guard - 0.08 * (jL + jR)),
    neck: a.head * (-0.1 * guard),
    nod: a.head * (0.22 * guard + 0.08 * (jL + jR)),
    headYaw: headYaw * (1 - guard) + a.head * 0.12 * (jR - jL),
    earBack: pair(a.ears * 0.45 * guard),
    earOut: pair(a.ears * 0.1 * guard),
    shoulder: [a.arms * (0.75 * guard + 0.75 * jL), a.arms * (0.75 * guard + 0.75 * jR)],
    armOut: pair(-0.05 * guard * a.arms),
    elbow: [a.arms * (1.1 * guard - 1.0 * jL), a.arms * (1.1 * guard - 1.0 * jR)],
    // the feet: lifted off the ground as the hips rise, kicked forward and up together
    toeX: pair(a.legs * (0.34 * kick - 0.02 * rear)),
    toeY: pair(a.legs * (0.28 * rear + 0.2 * kick)),
    foot: pair(a.legs * (0.55 * kick - 0.25 * rear * (1 - kick))),
    // the tail bent down to prop the lifted hips: its first part steeper, the rest along the ground
    tail: [a.tail * 0.7 * rear, a.tail * -0.3 * rear, a.tail * -0.15 * rear, 0, 0],
  }
}

/** the legs' planar two-bone IK: the thigh's and shin's world turn (rad, against rest) that put the ankle at `ax, ay`
 * from a hip at `hx, hy`, the knee forward */
function legIK(hip: V3, knee: V3, ankle: V3, hx: number, hy: number, ax: number, ay: number) {
  const L1 = Math.hypot(knee[0] - hip[0], knee[1] - hip[1])
  const L2 = Math.hypot(ankle[0] - knee[0], ankle[1] - knee[1])
  const a1 = Math.atan2(knee[1] - hip[1], knee[0] - hip[0])
  const a2 = Math.atan2(ankle[1] - knee[1], ankle[0] - knee[0])
  const dx = ax - hx
  const dy = ay - hy
  const D = Math.min(L1 + L2 - 1e-4, Math.max(Math.abs(L1 - L2) + 1e-4, Math.hypot(dx, dy)))
  const base = Math.atan2(dy, dx)
  const A = Math.acos(Math.min(1, Math.max(-1, (L1 * L1 + D * D - L2 * L2) / (2 * L1 * D))))
  const th1 = base + A
  const kx = hx + L1 * Math.cos(th1)
  const ky = hy + L1 * Math.sin(th1)
  const th2 = Math.atan2(ay - ky, ax - kx)
  return { thigh: th1 - a1, shin: th2 - a2 }
}

const _q = new THREE.Quaternion()
const _q2 = new THREE.Quaternion()
const _v = new THREE.Vector3()

/** Sets the rig's bones (in BONES order) to a pose; `rig` is the model's pivots, toes and the jaw's rest. */
export function applyPose(bones: THREE.Bone[], pose: CanguroPose, rig: { pivots: V3[]; toes: V3[]; jawRest: V3 }) {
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
  // the ears: lean back about z, tip out about x, swivel about their own length
  for (let i = 0; i < 2; i++) {
    const sd = i === 0 ? 1 : -1
    const ear = bones[EAR_BONES[i]!]!
    const base = pv[EAR_BONES[i]!]!
    // (the ear's direction from its pivot: up and out, as built)
    _v.set(EAR_DIR[0], EAR_DIR[1], EAR_DIR[2] * sd).normalize()
    _q.setFromEuler(new THREE.Euler(sd * pose.earOut[i]!, 0, pose.earBack[i]!))
    _q2.setFromAxisAngle(_v, sd * pose.earTurn[i]!)
    ear.quaternion.copy(_q).multiply(_q2)
    void base
  }
  for (let i = 0; i < 2; i++) {
    const sd = i === 0 ? 1 : -1
    bones[ARM_BONES[i]!]!.rotation.set(-sd * pose.armOut[i]!, 0, pose.shoulder[i]!)
    bones[FORE_BONES[i]!]!.rotation.set(0, 0, pose.elbow[i]!)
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
    const k = legIK(hip, knee, ankle, hx, hy, ax, ay)
    bones[THIGH_BONES[i]!]!.rotation.set(0, 0, k.thigh - pose.pitch)
    bones[SHIN_BONES[i]!]!.rotation.set(0, 0, k.shin - k.thigh)
    bones[FOOT_BONES[i]!]!.rotation.set(0, 0, f - k.shin)
  }
  // the tail: its first bone in the world's terms (against the root's pitch), the rest bending along it
  const tb = TAIL_BONES
  bones[tb[0]]!.rotation.set(0, pose.tailSwing, pose.tail[0] - pose.pitch, 'YZX')
  for (let i = 1; i < 5; i++) bones[tb[i]!]!.rotation.set(0, pose.tailSwing * 0.35, pose.tail[i]!, 'YZX')
}
