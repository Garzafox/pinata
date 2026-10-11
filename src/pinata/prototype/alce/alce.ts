// PROTOTYPE — el alce, the piñata bull moose (Alces alces), built procedurally once, standing, then posed by bones.
// Three kept variants (the user's picks, ?variant=CC|AC|BC): every shape in the alebrije colours.
//   shape
//     A  'Alce real'   — the real bull: a massive shoulder hump far above the rump, a short deep barrel, a short thick
//                        neck carrying the head low and forward, very long legs, a stub tail; a long heavy head with a
//                        bulbous overhanging muzzle, the bell hanging under the throat, wide palmate antlers.
//     B  'Alcecito'    — a toy moose: a 1.3× head on shorter legs, a rounder barrel, a big soft nose, small rounded
//                        paddle antlers and a short round bell.
//     C  'Alce de fiesta' — A carried prouder (the head higher), a wider antler spread with longer tines, a longer bell.
//   colours (C, alebrije): deep teal with marigold, fuchsia and turquoise collar rings, a girth band, cuffs and dots,
//     painted antlers (marigold palms, a fuchsia rim, turquoise tips).
//   body    — ONE smooth implicit surface (../paper/sdf.ts): chest, barrel, rump and the hump, a short thick neck, a head
//             in its own frame (cranium, a broad forehead under brow rolls, a long deep face, the muzzle's dome and the
//             drooping upper lip over a recessed chin), ears out sideways, the bell (a skin flap under the throat), the
//             stub tail and four long legs (the hind with a thigh to the stifle and a hock angled back). Eye sockets,
//             the mouth (the venado's slit: lips pressed shut at rest, open for the eat clip) and two comma nostrils are
//             carved into it. Alce space: +x forward, +y up (the ground is y = 0), +z the alce's left; world units (the
//             fox's), built at its real size, so tiles, region cells and mesher cells are the fox's.
//   antlers — each its own solid, meshed on its own (thin palms with a thicker rounded edge, cupped up, a fringe of
//             tines along the outer rim, a brow palm in front), rooted in a pedicel bump on the skull and merged into the
//             body's geometry on the head bone (one mesh, one draw call).
//   regions — a 3D grid of regions painted per part; ../paper/tileMaterial.ts lays paper tiles over it. Hooves and
//             antlers stay bare; the nostrils and mouth are ink.
//   skin    — 16 bones (root, neck, head, both ears, tail, an upper and a lower bone per leg, the jaw, the bell).
//   flaps   — a short mane of outline flaps along the hump's ridge and the bell's edge only.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

type AlceShape = 'A' | 'B' | 'C'
/** the kept variants: a shape, then the colours it wears (C, the alebrije, for all three); the first is the default */
export const VARIANTS = ['CC', 'AC', 'BC'] as const
export type AlceVariant = (typeof VARIANTS)[number]
const shapeOf = (v: AlceVariant) => v[0] as AlceShape

/** Paper tile size — the fox's paper (world units; the alce stands on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size for the body (a cannon is ~8 cells across), and for the antlers (a palm ≥ 4.5 cells thick). */
const MESH_H = 0.012
const ANTLER_H = 0.0095
/** The body's simplification: about half a mesher cell, the normals weighed 3 (the cerdo's and the vaca's rule). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.008, weights: { normal: 3, planeBias: 4 } }
/** Vertices this close to an ink feature (nostrils, the mouth's ink line) keep the fine mesh. */
const INK_KEEP = 0.02
/** the antlers' simplification, on their own: the normals weigh 5 (at 2–3 the thin palms fold and show dark flecks) */
const ANTLER_SIMPLIFY: SimplifySettings = { error: 0.014, weights: { normal: 5 } }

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
const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const lerpTable = (tab: [number, number][], t: number) => {
  for (let i = 1; i < tab.length; i++) {
    const [t1, v1] = tab[i]!
    const [t0, v0] = tab[i - 1]!
    if (t <= t1) return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0)
  }
  return tab[tab.length - 1]![1]
}

// ── the three shapes ─────────────────────────────────────────────────────────
/** A palm's tine: its angle round the palm's centre (rad, from +u, the span, toward +v, the rise) and its length past
 * the rim (world) */
interface Tine {
  th: number
  len: number
}
/**
 * One antler (the left one; the right mirrors it): a round beam from the pedicel out to the palm, then the palm, a flat
 * plate in its own frame (u along the span: out, up and a little back; v across it, rising forward and up; w its
 * facing, up and in), an ellipse with a neck to the beam, a fringe of tines along its outer and upper rim (pointing out
 * and up, as in side-walking.jpg) and a smaller brow palm low in front with its own tines.
 */
interface RackShape {
  /** the beam: from the pedicel to the palm's root (world, side +1), radius at the root and at the palm */
  beam: V3
  beamR: [number, number]
  /** the span's direction, and the plate's other direction (made normal to the span) */
  span: V3
  rise: V3
  palm: { cu: number; cv: number; ru: number; rv: number }
  tines: Tine[]
  tineR: [number, number]
  brow: { cu: number; cv: number; ru: number; rv: number; tines: Tine[] } | null
  /** the plate's half thickness, and how much thicker it gets at its rim; the dish's curl (1/world) */
  thick: number
  rim: number
  cup: number
}

interface Look {
  /** the body's height change (the toy stands on shorter legs: everything above them is this much lower) */
  lift: number
  /** the barrel, chest and rump this much rounder (their height and width) */
  round: number
  /** the head's size (head-local units → world) and its face's length; the muzzle's dome (× its radii) */
  head: number
  snout: number
  muzzle: number
  /** the eyes' scale (world, EyeStyle.scale) and the ears' size */
  eye: number
  ears: number
  /** the neck's end raised (world) and the head's pitch (rad, + = the nose up) */
  raise: number
  pitch: number
  /** the bell: its length below the throat (world) and its width (× the radii) */
  bell: number
  bellW: number
  /** the hump: its height over the back (× its radius) */
  hump: number
  rack: RackShape
}

/** the real bull's antlers: broad dished palms, ~1.5 across, six tines on the rim and a forked brow palm */
const RACK_A: RackShape = {
  beam: [-0.01, 0.06, 0.15],
  beamR: [0.046, 0.04],
  span: [-0.24, 0.36, 0.9],
  rise: [0.85, 0.52, 0],
  palm: { cu: 0.28, cv: 0.06, ru: 0.26, rv: 0.165 },
  tines: [
    { th: -0.6, len: 0.05 },
    { th: -0.22, len: 0.07 },
    { th: 0.14, len: 0.08 },
    { th: 0.5, len: 0.085 },
    { th: 0.86, len: 0.08 },
    { th: 1.2, len: 0.075 },
    { th: 1.55, len: 0.06 },
  ],
  tineR: [0.034, 0.013],
  brow: {
    cu: 0.05,
    cv: 0.2,
    ru: 0.075,
    rv: 0.07,
    tines: [
      { th: 0.9, len: 0.07 },
      { th: 1.6, len: 0.075 },
    ],
  },
  thick: 0.017,
  rim: 0.008,
  cup: 0.55,
}
/** the toy's: small round paddles with three soft lobes and no brow palm */
const RACK_B: RackShape = {
  beam: [0.0, 0.05, 0.11],
  beamR: [0.048, 0.044],
  span: [-0.15, 0.5, 0.85],
  rise: [0.85, 0.52, 0],
  palm: { cu: 0.17, cv: 0.05, ru: 0.155, rv: 0.115 },
  tines: [
    { th: -0.2, len: 0.03 },
    { th: 0.6, len: 0.035 },
    { th: 1.35, len: 0.03 },
  ],
  tineR: [0.05, 0.045],
  brow: null,
  thick: 0.022,
  rim: 0.008,
  cup: 0.6,
}
/** the fiesta bull's: A's grown 1.22× in the palm, with seven longer tines and a wider beam */
const RACK_C: RackShape = {
  ...RACK_A,
  beam: [-0.01, 0.07, 0.19],
  span: [-0.22, 0.32, 0.92],
  palm: { cu: 0.33, cv: 0.07, ru: 0.31, rv: 0.19 },
  tines: [
    { th: -0.62, len: 0.06 },
    { th: -0.3, len: 0.09 },
    { th: 0.02, len: 0.11 },
    { th: 0.34, len: 0.12 },
    { th: 0.66, len: 0.12 },
    { th: 0.98, len: 0.11 },
    { th: 1.3, len: 0.095 },
    { th: 1.6, len: 0.07 },
  ],
  brow: {
    cu: 0.06,
    cv: 0.23,
    ru: 0.085,
    rv: 0.08,
    tines: [
      { th: 0.85, len: 0.085 },
      { th: 1.55, len: 0.09 },
    ],
  },
}

const LOOKS: Record<AlceShape, Look> = {
  A: { lift: 0, round: 1, head: 0.95, snout: 1.4, muzzle: 1, eye: 0.92, ears: 1.2, raise: 0, pitch: -0.8, bell: 0.3, bellW: 1, hump: 1, rack: RACK_A },
  B: { lift: -0.38, round: 1.12, head: 1.2, snout: 1.1, muzzle: 1.22, eye: 1.2, ears: 1.1, raise: 0.04, pitch: -0.68, bell: 0.2, bellW: 1.15, hump: 0.75, rack: RACK_B },
  C: { lift: 0.04, round: 1, head: 0.95, snout: 1.4, muzzle: 1, eye: 0.92, ears: 1.2, raise: 0.13, pitch: -0.62, bell: 0.44, bellW: 1, hump: 1.15, rack: RACK_C },
}
let LOOK: Look = LOOKS.A
/** a body height (A's numbers) for the current shape */
const Y = (y: number) => y + LOOK.lift
/** the hip's height (A): legs are squeezed from the hoof's top to it so the hip lands LOOK.lift lower */
const HIP_Y = 1.42
const LEG_Y0 = 0.12
const legY = (y: number) => (y < LEG_Y0 ? y : LEG_Y0 + (y - LEG_Y0) * (1 + LOOK.lift / (HIP_Y - LEG_Y0)))

// ── shape ───────────────────────────────────────────────────────────────────
/**
 * The barrel: short and deep, heavy in front (brisket at y ≈ 1.08, the hump's top ≈ 1.98), the back sloping down to a
 * small rump (≈ 1.78); a moose is narrower than a cow. The legs are longer than the body is deep (the elbow ≈ 1.1 off
 * the ground against a depth of ≈ 0.9), which is what reads as a moose rather than a cow or a horse.
 */
const CHEST = { c: [0.42, 1.45, 0] as V3, r: [0.4, 0.38, 0.32] as V3 }
const BARREL = { c: [-0.22, 1.42, 0] as V3, r: [0.52, 0.32, 0.34] as V3, k: 0.16 }
const RUMP = { c: [-0.68, 1.39, 0] as V3, r: [0.32, 0.27, 0.27] as V3, k: 0.18 }
/** the hump: a ridge rising from the back over the barrel to its top over the shoulders (the withers), then down into
 * the neck's crest: [x, y, radius] along it (× LOOK.hump above the barrel's top), flattened side to side */
const HUMP: { pts: [number, number, number][]; squeeze: number; k: number } = {
  pts: [
    [-0.55, 1.58, 0.15],
    [-0.15, 1.7, 0.18],
    [0.18, 1.84, 0.22],
    [0.45, 1.82, 0.2],
  ],
  squeeze: 0.8,
  k: 0.16,
}
/** the shoulder and upper arm: a soft mass per side above the fore leg */
const SHOULDER = { c: [0.5, 1.4, 0.16] as V3, r: [0.2, 0.3, 0.11] as V3, k: 0.08 }
/** the neck: short and thick, forward and a little up from the chest to the back of the head */
const NECK_PTS0: V3[] = [
  [0.6, 1.64, 0],
  [0.86, 1.71, 0],
  [1.1, 1.75, 0],
]
const NECK_R = [0.33, 0.26, 0.2]
const NECK_SQUEEZE = 0.88
let NECK_PTS: V3[] = NECK_PTS0
let NECK_DIR: V3 = norm(sub(NECK_PTS0[2]!, NECK_PTS0[0]!))
let NECK_LEN = Math.hypot(...sub(NECK_PTS0[2]!, NECK_PTS0[0]!))
/** how far along the neck (from its root, along its axis) */
const neckS = (p: V3) => dot(sub(p, NECK_PTS[0]!), NECK_DIR)

/** The head's frame: its centre (the cranium) and pitch (+ = nose up, per shape). */
let HC = Math.cos(-0.8)
let HS = Math.sin(-0.8)
let HEAD_C: V3 = [1.12, 1.88, 0]
let HEAD_K = 0.9
let FACE_F = 1
const FACE_X0 = 0.05
/** head-local (x forward along the face, y up off the face, z left) → alce space */
const hdir = (l: V3): V3 => [l[0] * HC - l[1] * HS, l[0] * HS + l[1] * HC, l[2]]
const hat = (l: V3): V3 => add(HEAD_C, hdir([l[0] > FACE_X0 ? FACE_X0 + (l[0] - FACE_X0) * FACE_F : l[0], l[1], l[2]]), HEAD_K)
const hr = (r: V3): V3 => mul(r, HEAD_K)
/** alce space → head-local */
const hlocal = (p: V3): V3 => {
  const q = mul(sub(p, HEAD_C), 1 / HEAD_K)
  const x = q[0] * HC + q[1] * HS
  return [x > FACE_X0 ? FACE_X0 + (x - FACE_X0) / FACE_F : x, -q[0] * HS + q[1] * HC, q[2]]
}
let HEAD_AXES: [V3, V3, V3] = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]

/**
 * The muzzle (head-local centre, radii): the big dome over the nose, and the upper lip drooping under and in front of
 * it, over a recessed chin (head-profile-muzzle.jpg).
 */
const MUZZLE_END = { c: [0.44, -0.06, 0] as V3, r: [0.11, 0.1, 0.092] as V3, k: 0.07 }
const NOSE = { c: [0.515, -0.11, 0] as V3, r: [0.078, 0.078, 0.088] as V3, k: 0.05 }
/** the lower jaw: a tapering tube under the face to a small chin set back under the lip ([head-local x, y, radius]) */
const JAW_TUBE: [number, number, number][] = [
  [0.0, -0.13, 0.09],
  [0.38, -0.17, 0.05],
]
const CHIN = { c: [0.395, -0.18, 0] as V3, r: [0.055, 0.036, 0.046] as V3, k: 0.04 }
/** the cheeks (under and behind the eyes) and the broad forehead that carries the cranium into the face */
const CHEEK = { c: [0.05, -0.08, 0.09] as V3, r: [0.15, 0.11, 0.075] as V3, k: 0.07 }
const FOREHEAD = { c: [0.1, 0.06, 0] as V3, r: [0.17, 0.12, 0.15] as V3, k: 0.07 }
/** a soft level brow roll over each eye (not a visor), and the jowl along the back of the lower jaw */
const BROW = { c: [0.12, 0.135, 0.13] as V3, r: [0.09, 0.03, 0.042] as V3, k: 0.045 }
const JOWL = { c: [0.07, -0.17, 0.07] as V3, r: [0.16, 0.07, 0.06] as V3, k: 0.05 }

/** leg keys, and each leg's hip → … → pastern (left legs at +z) */
const LEGS = ['FL', 'FR', 'BL', 'BR'] as const
type LegKey = (typeof LEGS)[number]
const LEG_X: Record<LegKey, number> = { FL: 0.48, FR: 0.48, BL: -0.66, BR: -0.66 }
const LEG_Z = { F: 0.165, B: 0.165 }
const legSide = (k: LegKey) => (k === 'FL' || k === 'BL' ? 1 : -1)
/** where the knee (the hind leg's hock) and the fetlock are in legPts */
const KNEE_I = 3
const FETLOCK_I = 5
/**
 * [x offset, y, radius]: the fore leg straight under the chest (forearm → knee → a long cannon → fetlock → pastern);
 * the hind leg from the hip through the stifle and gaskin angled clearly back to the hock (y ≈ 0.7), then the cannon
 * slanting a little forward to the fetlock (side-walking.jpg).
 */
const LEG_SHAPE: Record<'F' | 'B', [number, number, number][]> = {
  F: [
    [0, 1.42, 0.13],
    [0.0, 1.16, 0.1],
    [0.01, 0.9, 0.074],
    [0.016, 0.64, 0.058],
    [0.016, 0.42, 0.048],
    [0.02, 0.22, 0.046],
    [0.036, 0.15, 0.044],
  ],
  B: [
    [0, 1.48, 0.15],
    [0.07, 1.22, 0.12],
    [0.0, 0.98, 0.082],
    [-0.14, 0.72, 0.056],
    [-0.12, 0.44, 0.048],
    [-0.1, 0.22, 0.046],
    [-0.08, 0.15, 0.044],
  ],
}
const legPts = (k: LegKey): V3[] => LEG_SHAPE[k[0] as 'F' | 'B'].map(([dx, y]): V3 => [LEG_X[k] + dx, legY(y), LEG_Z[k[0] as 'F' | 'B'] * legSide(k)])
const legR = (k: LegKey) => LEG_SHAPE[k[0] as 'F' | 'B'].map(([, , r]) => r)
/** the knee's round front / the point of the hock behind (offset from the joint point, radii, blend) */
const JOINT: Record<'F' | 'B', { at: V3; r: V3; k: number }> = {
  F: { at: [0.012, 0, 0], r: [0.06, 0.065, 0.055], k: 0.03 },
  B: { at: [-0.03, 0.02, 0], r: [0.035, 0.06, 0.03], k: 0.03 },
}
const FETLOCK = { r: [0.054, 0.045, 0.05] as V3, k: 0.02 }
/** the hind leg's thigh (offset from the hip, z outward) down to the stifle's round front under the flank */
const THIGH = { at: [-0.03, -0.2, 0.01] as V3, r: [0.2, 0.28, 0.13] as V3, k: 0.08 }
const STIFLE = { at: [0.1, -0.34, 0.03] as V3, r: [0.08, 0.09, 0.08] as V3, k: 0.06 }
/** the hoof: big, cloven, dark, its sole cut flat on the ground; its top is where the bare hoof starts */
const HOOF = { top: 0.12, rTop: 0.05, rSole: 0.06, toe: 0.035 }
/** legs are unioned with each other this softly (no webs), then blended onto the body by LEG_K */
const LEG_UNION_K = 0.008
const LEG_K = 0.08

/** the ears: long broad leaves with a soft point, out sideways (under the antler beams) and a little up, cupped forward */
const EAR_LEN = 0.29
/** radius along the ear (world, × LOOK.ears): a narrow root, fullest past half-way, tapering to a soft point */
const EAR_R: [number, number][] = [
  [0, 0.03],
  [0.14, 0.045],
  [0.38, 0.062],
  [0.6, 0.062],
  [0.8, 0.045],
  [0.93, 0.024],
  [1, 0.01],
]
const EAR_FLAT = 0.55
/** the cup: a narrower tube just in front of the ear's face, sunk in (fractions of the ear's radius) */
const EAR_CUP = { r: 0.66, depth: 0.66 }
const EAR_CUP_SHADE = { dark: 0.28, depth: 0.022 }
const EAR_PALE = { margin: 0.002, near: 0.01 }
const earCupEnv = (u: number) => smooth(0.1, 0.32, u) * (1 - smooth(0.8, 0.97, u))

interface Ear {
  part: Part
  solid: Part
  cup: Part
  base: V3
  dir: V3
  /** the cup's facing and the ear's flat width direction */
  fv: V3
  lat: V3
  len: number
}
const inHollow = (e: Ear, p: V3) => {
  const c = e.cup.dist(...p)
  return c < EAR_PALE.near && c + e.solid.dist(...p) < -EAR_PALE.margin
}

function earPart(side: 1 | -1): Ear {
  const S = LOOK.ears
  const base = hat([-0.17, 0.02, 0.13 * side])
  // out sideways, a little up and back (world: the head's pitch doesn't tip the ears)
  const d = norm([-0.5, 0.68, 0.52 * side])
  // the cupped face looks forward and a little out
  const fv = norm(tangent([0.6, 0.2, 0.75 * side], d))
  const len = EAR_LEN * S
  const n = 12
  const pts: V3[] = []
  const radii: number[] = []
  for (let s = 0; s <= n; s++) {
    const u = s / n
    pts.push(add(base, d, len * u))
    radii.push(lerpTable(EAR_R, u) * S)
  }
  const solid = squashed(tube(side === 1 ? 'earL' : 'earR', pts, radii, 0.03, fv), base, fv, EAR_FLAT)
  const cupR = radii.map((R) => R * EAR_CUP.r)
  const cupPts = pts.map((p, s): V3 => add(p, fv, radii[s]! * EAR_FLAT + cupR[s]! - radii[s]! * EAR_CUP.depth * earCupEnv(s / n)))
  const cup = tube('cup', cupPts, cupR, 0)
  return { part: { ...solid, dist: (x, y, z) => -smin(-solid.dist(x, y, z), cup.dist(x, y, z), 0.01) }, solid, cup, base, dir: d, fv, lat: norm(cross(d, fv)), len }
}
let EARS: [Ear, Ear] = [earPart(1), earPart(-1)]

// ── antlers ─────────────────────────────────────────────────────────────────
/** a 2D ellipse's (approximate) distance */
const ell2 = (x: number, y: number, a: number, b: number) => {
  const k0 = Math.hypot(x / a, y / b)
  const k1 = Math.hypot(x / (a * a), y / (b * b))
  return k1 < 1e-9 ? -Math.min(a, b) : (k0 * (k0 - 1)) / k1
}
/** a 2D round cone from (ax, ay) radius ra to (bx, by) radius rb */
const cone2 = (px: number, py: number, ax: number, ay: number, bx: number, by: number, ra: number, rb: number) => {
  const dx = bx - ax
  const dy = by - ay
  const t = clamp01(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1))
  return Math.hypot(px - ax - dx * t, py - ay - dy * t) - (ra + (rb - ra) * t)
}

interface Antler {
  /** the solid (world), and a Part over it for painting */
  field: Field
  part: Part
  /** the pedicel's point on the skull, and the palm's frame (side-mirrored) */
  root: V3
  side: 1 | -1
  /** in the palm's frame of the left antler: whether a point is on a tine past its middle, on the rim or near the
   * burr (for the paint) */
  where: (p: V3) => 'tip' | 'rim' | 'burr' | 'palm'
  min: V3
  max: V3
}

/** the antler's root is found on the skull from the cranium's centre along this direction (world, side +1) */
const PEDICLE_DIR: V3 = [-0.12, 0.8, 0.58]
/** the pedicel bump on the skull (radii × the head's size) and its blend */
const PEDICLE_R: V3 = [0.055, 0.06, 0.055]
const PEDICLE_K = 0.035
const TINE_K = 0.03

function antlerPart(side: 1 | -1, plain: Field): Antler {
  const R = LOOK.rack
  const hc = HEAD_C
  const root = hitSurface(plain, hc, norm([PEDICLE_DIR[0], PEDICLE_DIR[1], PEDICLE_DIR[2] * side]), 1).p
  // (built on the left; the right antler is the left one mirrored in z)
  const rootL: V3 = [root[0], root[1], Math.abs(root[2])]
  const B = add(rootL, R.beam)
  const U = norm(R.span)
  const V = norm(tangent(R.rise, U))
  // (its facing: up and in, toward the other antler)
  let N = cross(U, V)
  if (N[1] < 0) N = mul(N, -1)
  const P = R.palm
  // each tine: from just inside the rim to past it along the ellipse's normal
  const tineSeg = (cu: number, cv: number, ru: number, rv: number, t: Tine) => {
    const c = Math.cos(t.th)
    const s = Math.sin(t.th)
    const n = norm([c / ru, s / rv, 0])
    const a: [number, number] = [cu + ru * c - n[0] * R.tineR[0] * 0.8, cv + rv * s - n[1] * R.tineR[0] * 0.8]
    const b: [number, number] = [cu + ru * c + n[0] * t.len, cv + rv * s + n[1] * t.len]
    return { a, b }
  }
  const tines = R.tines.map((t) => tineSeg(P.cu, P.cv, P.ru, P.rv, t))
  const browTines = R.brow ? R.brow.tines.map((t) => tineSeg(R.brow!.cu, R.brow!.cv, R.brow!.ru, R.brow!.rv, t)) : []
  const allTines = [...tines, ...browTines]
  const palm2 = (u: number, v: number) => {
    let d = ell2(u - P.cu, v - P.cv, P.ru, P.rv)
    // the palm's neck back to the beam
    d = smin(d, cone2(u, v, 0, 0, P.cu * 0.7, P.cv, R.beamR[1] * 1.05, P.rv * 0.75), 0.05)
    if (R.brow) d = smin(d, ell2(u - R.brow.cu, v - R.brow.cv, R.brow.ru, R.brow.rv), 0.05)
    for (const t of allTines) d = smin(d, cone2(u, v, t.a[0], t.a[1], t.b[0], t.b[1], R.tineR[0], R.tineR[1]), TINE_K)
    return d
  }
  const frame = (p: V3) => {
    const q = sub(p, B)
    const u = dot(q, U)
    const v = dot(q, V)
    // the dish: its rim curls up (toward +w) away from the palm's centre
    const w = dot(q, N) - R.cup * ((u - P.cu) ** 2 + 0.6 * (v - P.cv) ** 2)
    return { u, v, w }
  }
  const beamIn = add(rootL, [0.0, -0.05, -0.04])
  const beam = tube('beam', [beamIn, rootL, B], [R.beamR[0], R.beamR[0], R.beamR[1]], 0)
  const rr = 0.011
  const fieldL: Field = (x, y, z) => {
    const { u, v, w } = frame([x, y, z])
    const d2 = palm2(u, v)
    const half = R.thick + R.rim * smooth(-0.045, 0, d2)
    const a = d2 + rr
    const b = Math.abs(w) - half + rr
    const plate = Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - rr
    return smin(plate, beam.dist(x, y, z), 0.05)
  }
  const field: Field = (x, y, z) => fieldL(x, y, z * side)
  // bounds: the palm's farthest reach round its centre, and the root
  const reach = P.cu + P.ru + Math.max(...R.tines.map((t) => t.len)) + 0.08
  const c = add(B, U, P.cu)
  const min: V3 = [0, 0, 0]
  const max: V3 = [0, 0, 0]
  for (let i = 0; i < 3; i++) {
    min[i] = Math.min(c[i]! - reach, beamIn[i]! - 0.06)
    max[i] = Math.max(c[i]! + reach, beamIn[i]! + 0.06)
  }
  if (side === -1) {
    const z0 = min[2]!
    min[2] = -max[2]!
    max[2] = -z0
  }
  const bc: V3 = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2]
  const br = Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2
  const where = (p: V3): 'tip' | 'rim' | 'burr' | 'palm' => {
    const pl: V3 = [p[0], p[1], p[2] * side]
    if (dist3(...pl, rootL) < R.beamR[0] * 1.4) return 'burr'
    const { u, v } = frame(pl)
    for (const t of allTines) {
      const dx = t.b[0] - t.a[0]
      const dy = t.b[1] - t.a[1]
      const k = ((u - t.a[0]) * dx + (v - t.a[1]) * dy) / (dx * dx + dy * dy)
      if (k > 0.45 && cone2(u, v, t.a[0], t.a[1], t.b[0], t.b[1], R.tineR[0], R.tineR[1]) < 0.012) return 'tip'
    }
    const d2 = palm2(u, v)
    if (d2 > -0.05 && dot(sub(pl, B), U) > 0.05) return 'rim'
    return 'palm'
  }
  return {
    field,
    part: {
      name: side === 1 ? 'antlerL' : 'antlerR',
      k: 0,
      bc,
      br,
      dist: field,
      info(_x, _y, _z, out) {
        out.t = 0
        out.a = 0
        out.r = 0
      },
    },
    root,
    side,
    where,
    min,
    max,
  }
}
let ANTLERS: Antler[] = []

// ── the bell and the tail ──────────────────────────────────────────────────────
/** the bell: a skin flap hanging from the throat behind the jaw, flattened side to side, its tip a rounded tassel
 * (head-local root; the hang in world, × LOOK.bell); its radii along it */
const BELL_ROOT = { ahead: 0.1, into: 0.07 }
const BELL_FLAT = 0.42
const BELL_R = [0.1, 0.075, 0.062, 0.054, 0.046]
let BELL_PTS: V3[] = []
function bellPart(throat: V3): Part {
  const top = add(throat, [0, BELL_ROOT.into, 0])
  const L = LOOK.bell
  // straight down with a little swing forward then back at the tassel
  BELL_PTS = [0, 0.25, 0.5, 0.75, 1].map((u): V3 => add(top, [0.03 * Math.sin(Math.PI * u) - 0.04 * u * u, -L * u, 0]))
  const t = tube('bell', BELL_PTS, BELL_R.map((r) => r * LOOK.bellW), 0.08)
  return squashed(t, BELL_PTS[2]!, [0, 0, 1], BELL_FLAT)
}

/** the tail: a short stub from the croup, hanging */
const TAIL_PTS: V3[] = [
  [-0.92, 1.6, 0],
  [-0.98, 1.54, 0],
  [-1.01, 1.44, 0],
]
const TAIL_R = [0.06, 0.055, 0.04]
const TAIL_K = 0.04
function tailPart(): Part {
  const pts = TAIL_PTS.map((p) => [p[0], Y(p[1]), p[2]] as V3)
  return squashed(tube('tail', pts, TAIL_R, TAIL_K), pts[1]!, [0, 0, 1], 0.6)
}

/** A leg: the tapered tube with its knee (hock), the hind leg's thigh and stifle, the fetlock and the hoof, the sole
 * cut flat (one part, so the union between legs stays tiny). */
function legPart(k: LegKey): Part {
  const pts = legPts(k)
  const leg = tube(`leg${k}`, pts, legR(k), LEG_K)
  const j = JOINT[k[0] as 'F' | 'B']
  const knee = ellipsoid('knee', add(pts[KNEE_I]!, j.at), j.r, 0)
  const hind = k[0] === 'B'
  const side = legSide(k)
  const sq = 1 + LOOK.lift / (HIP_Y - LEG_Y0)
  const thigh = hind ? ellipsoid('thigh', add(pts[0]!, [THIGH.at[0], THIGH.at[1] * sq, THIGH.at[2] * side]), THIGH.r, 0) : null
  const stifle = hind ? ellipsoid('stifle', add(pts[0]!, [STIFLE.at[0], STIFLE.at[1] * sq, STIFLE.at[2] * side]), STIFLE.r, 0) : null
  const fetlock = ellipsoid('fetlock', pts[FETLOCK_I]!, FETLOCK.r, 0)
  const [x, , z] = pts[pts.length - 1]!
  const hoof = tube('hoof', [[x + HOOF.toe, 0.016, z], [x, HOOF.top, z]], [HOOF.rSole, HOOF.rTop], 0)
  return {
    ...leg,
    br: leg.br + 0.16,
    dist: (px, py, pz) => {
      let d = smin(leg.dist(px, py, pz), knee.dist(px, py, pz), j.k)
      if (thigh) d = smin(d, thigh.dist(px, py, pz), THIGH.k)
      if (stifle) d = smin(d, stifle.dist(px, py, pz), STIFLE.k)
      d = smin(d, fetlock.dist(px, py, pz), FETLOCK.k)
      d = smin(d, hoof.dist(px, py, pz), 0.02)
      return -smin(-d, py, 0.008)
    },
  }
}

/** The head's parts (the ears are added after). */
function headParts(): Part[] {
  const parts: Part[] = []
  const M = LOOK.muzzle
  parts.push(ellipsoid('cranium', HEAD_C, hr([0.2, 0.17, 0.18]), 0.1, HEAD_AXES))
  parts.push(ellipsoid('forehead', hat(FOREHEAD.c), hr(FOREHEAD.r), FOREHEAD.k, HEAD_AXES))
  for (const side of [1, -1]) parts.push(ellipsoid('cheek', hat([CHEEK.c[0], CHEEK.c[1], CHEEK.c[2] * side]), hr(CHEEK.r), CHEEK.k, HEAD_AXES))
  // the long deep face, its bridge arched (a roman nose), narrowing a little to the muzzle's dome
  const faceTube = tube('face', [hat([0.08, -0.02, 0]), hat([0.24, 0.0, 0]), hat([0.38, -0.04, 0])], [0.14 * HEAD_K, 0.118 * HEAD_K, 0.098 * HEAD_K * M], 0.08, hdir([0, 1, 0]))
  parts.push(squashed(faceTube, HEAD_C, [0, 0, 1], 0.78))
  parts.push(ellipsoid('muzzleEnd', hat(MUZZLE_END.c), hr(mul(MUZZLE_END.r, M)), MUZZLE_END.k, HEAD_AXES))
  parts.push(NOSE_PART)
  const jaw = tube('chin', JAW_TUBE.map(([x, y]) => hat([x, y, 0])), JAW_TUBE.map(([, , r]) => r * HEAD_K), 0.07, hdir([0, 1, 0]))
  parts.push(squashed(jaw, HEAD_C, [0, 0, 1], 0.85))
  parts.push(ellipsoid('chin', hat(CHIN.c), hr(CHIN.r), CHIN.k, HEAD_AXES))
  for (const side of [1, -1]) {
    parts.push(ellipsoid('cheek', hat([BROW.c[0], BROW.c[1], BROW.c[2] * side]), hr(BROW.r), BROW.k, HEAD_AXES))
    parts.push(ellipsoid('cheek', hat([JOWL.c[0], JOWL.c[1], JOWL.c[2] * side]), hr(JOWL.r), JOWL.k, HEAD_AXES))
  }
  return parts
}
let NOSE_PART = ellipsoid('nose', hat(NOSE.c), hr(NOSE.r), NOSE.k, HEAD_AXES)

/** Everything but the legs, the tail and the pedicels (blended on after, see alceField). */
function bodyParts(): Part[] {
  const parts: Part[] = []
  const y = (c: V3): V3 => [c[0], Y(c[1]), c[2]]
  const R = LOOK.round
  const rnd = (r: V3): V3 => [r[0], r[1] * R, r[2] * R]
  parts.push(ellipsoid('chest', y(CHEST.c), rnd(CHEST.r), 0))
  parts.push(ellipsoid('barrel', y(BARREL.c), rnd(BARREL.r), BARREL.k))
  parts.push(ellipsoid('rump', y(RUMP.c), rnd(RUMP.r), RUMP.k))
  const hump = HUMP.pts.map(([x, hy]): V3 => [x, Y(1.6 + (hy - 1.6) * LOOK.hump), 0])
  parts.push(squashed(tube('hump', hump, HUMP.pts.map(([, , r]) => r), HUMP.k, [0, 1, 0]), hump[2]!, [0, 0, 1], HUMP.squeeze))
  for (const s of [1, -1]) parts.push(ellipsoid('chest', y([SHOULDER.c[0], SHOULDER.c[1], SHOULDER.c[2] * s * R]), SHOULDER.r, SHOULDER.k))
  parts.push(squashed(tube('neck', NECK_PTS, NECK_R, 0.12), NECK_PTS[1]!, [0, 0, 1], NECK_SQUEEZE))
  parts.push(...headParts())
  for (const e of EARS) parts.push(e.part)
  return parts
}
let BELL: Part = bellPart([0, 0, 0])

/** The body's field: the body parts blended in order, the legs unioned with each other (LEG_UNION_K), then that union
 * blended onto the body (LEG_K), then the tail (TAIL_K) and the pedicel bumps. */
function alceField(body: Part[], legs: Part[], tail: Part, pedicels: Part[]): Field {
  const b0 = fieldOf(body)
  return (x, y, z) => {
    const b = b0(x, y, z)
    let l = Infinity
    for (const p of legs) {
      if (dist3(x, y, z, p.bc) - p.br > Math.min(l, b + LEG_K)) continue
      l = smin(l, p.dist(x, y, z), LEG_UNION_K)
    }
    let d = smin(b, l, LEG_K)
    if (dist3(x, y, z, tail.bc) - tail.br < d + tail.k) d = smin(d, tail.dist(x, y, z), tail.k)
    for (const p of pedicels) if (dist3(x, y, z, p.bc) - p.br < d + p.k) d = smin(d, p.dist(x, y, z), p.k)
    return d
  }
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = [
  'coat',
  'mane',
  'muzzle',
  'bell',
  'belly',
  'legs',
  'shin',
  'earIn',
  'hoof',
  'antler',
  'antlerRim',
  'antlerTip',
  'burr',
  'band1',
  'band2',
  'band3',
] as const
export type Region = (typeof REGIONS)[number]
/** regions without paper (plain colour) */
export const BARE_REGIONS: Region[] = ['hoof', 'antler', 'antlerRim', 'antlerTip', 'burr']

/** The colours: each region's colour, and where its pattern goes (collar rings on the neck, a girth band behind the
 * elbows, cuffs above the hooves, dots on the flanks), each in band colours. */
interface Colours {
  colors: Record<Region, Rgb>
  collar: Region[]
  girth: Region[]
  cuffs: Region[]
  dots: Region[]
}
/** the colours, alebrije: deep teal with marigold, fuchsia and turquoise */
const PAL: Colours = {
  colors: {
    coat: [0x0e, 0x5a, 0x62],
    mane: [0xfb, 0xa0, 0x1a],
    muzzle: [0x2c, 0xc4, 0xbe],
    bell: [0xe8, 0x2a, 0x8a],
    belly: [0x0a, 0x46, 0x4e],
    legs: [0x14, 0x78, 0x80],
    shin: [0x5c, 0xd2, 0xca],
    earIn: [0xe8, 0x2a, 0x8a],
    hoof: [0x26, 0x22, 0x2a],
    antler: [0xfb, 0xb0, 0x2a],
    antlerRim: [0xe8, 0x2a, 0x8a],
    antlerTip: [0x2c, 0xd0, 0xc8],
    burr: [0xc8, 0x6a, 0x1a],
    band1: [0xfb, 0xa0, 0x1a],
    band2: [0xe8, 0x2a, 0x8a],
    band3: [0x2c, 0xc4, 0xbe],
  },
  collar: ['band1', 'band2', 'band3', 'band2'],
  girth: ['band3', 'band1', 'band2'],
  cuffs: ['band1', 'band2', 'band3'],
  dots: ['band1', 'band2', 'band3'],
}
export const alcePaper = (colors: Rgb[], tileScale = 1): Paper => ({ colors, tileW: TILE_W * tileScale, tileH: TILE_H * tileScale, vox: VOX })

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/** the collar: rings across the neck's axis, `band` wide each (two tile rows and a little), from `from` × the neck's
 * length along it */
const COLLAR = { from: 0.18, band: 0.056 }
/** the girth band: rings round the barrel behind the elbows, each two tile columns wide, starting this far behind the
 * fore legs */
const GIRTH = { behind: 0.2, band: 0.064 }
/** the dots: 2×2-tile discs (radius, world) on the flanks and rump, set on the surface at build */
const DOT = { r: 0.056, gap: 0.2 }
let DOTS: { p: V3; region: Region }[] = []
/** the hump's ridge (the mane): within this angle of the hump's top (rad) */
const MANE_A = 0.5
/** …from over the middle of the back forward */
const MANE_X = -0.12

const HEAD_PARTS = new Set(['cranium', 'forehead', 'cheek', 'face', 'muzzleEnd', 'nose', 'chin'])
const BODY_PARTS = new Set(['chest', 'barrel', 'rump', 'hump'])

/** Region layout. `jit` is ±half a tile (world) per region cell, so plain edges step. */
function regionOf(name: string, info: PartInfo, jit: number, p: V3): Region {
  const [, y] = p
  if (name.startsWith('leg')) {
    if (y < HOOF.top) return 'hoof'
    // the cuffs: whole rings, two tile rows each, no jitter
    const c = Math.floor((y - HOOF.top) / (2 * TILE_H))
    if (c < PAL.cuffs.length) return PAL.cuffs[c]!
    const k = name.slice(3) as LegKey
    const ky = legPts(k)[KNEE_I]![1]
    // the stockings: pale below the knee (hock), a mid tone just over it, the body's colour above
    if (y < ky + 0.05 + jit * 0.5) return 'shin'
    if (y < ky + 0.17 + jit * 0.5) return 'legs'
    return 'coat'
  }
  if (name === 'antlerL' || name === 'antlerR') {
    const a = ANTLERS[name === 'antlerL' ? 0 : 1]!
    const w = a.where(p)
    return w === 'tip' ? 'antlerTip' : w === 'rim' ? 'antlerRim' : w === 'burr' ? 'burr' : 'antler'
  }
  if (name === 'pedicle') return 'coat'
  if (name === 'tail') return 'coat'
  if (name === 'bell') return 'bell'
  if (name === 'earL' || name === 'earR') {
    const e = EARS[name === 'earL' ? 0 : 1]
    const u = dot(sub(p, e.base), e.dir) / e.len
    const o = sub(p, add(e.base, e.dir, u * e.len))
    const side = Math.abs(dot(o, e.lat))
    const R = lerpTable(EAR_R, clamp01(u)) * LOOK.ears
    // the rim: the leaf's outer lip round its sides and tip
    if (u > 0.2 && (side > R * 0.86 || u > 0.95)) return 'mane'
    if (inHollow(e, p) || (u > 0.12 && dot(o, e.fv) > -0.3 * R)) return 'earIn'
    return 'coat'
  }
  if (HEAD_PARTS.has(name)) {
    const l = hlocal(p)
    // the muzzle: the face's front from the end of the bridge, the dome, the lip and the chin
    if (name === 'nose' || name === 'muzzleEnd' || name === 'chin' || l[0] + jit * 0.6 > 0.3) return 'muzzle'
    return 'coat'
  }
  if (name === 'neck') {
    const s = neckS(p) / NECK_LEN
    const c = Math.floor((s - COLLAR.from) / (COLLAR.band / NECK_LEN))
    if (s >= COLLAR.from && c < PAL.collar.length) return PAL.collar[c]!
    return 'coat'
  }
  if (BODY_PARTS.has(name)) {
    // the collar's rings run on where the neck's root blends into the hump and chest
    const s = neckS(p)
    const side = dot(sub(p, NECK_PTS[0]!), [NECK_DIR[1], -NECK_DIR[0], 0])
    const s0 = COLLAR.from * NECK_LEN
    if (PAL.collar.length && s >= s0 && s < s0 + PAL.collar.length * COLLAR.band && Math.abs(side) < NECK_R[0]! + 0.04) return PAL.collar[Math.floor((s - s0) / COLLAR.band)]!
    // the mane: the hump's ridge
    if (name === 'hump' && Math.abs(info.a) < MANE_A + jit * 4 && p[0] > MANE_X + jit) return 'mane'
    // the belly: the barrel's and the rump's underside, and the chest's behind the elbows
    if ((name === 'barrel' && Math.abs(info.a) > 2.3 + jit * 4) || (name === 'rump' && Math.abs(info.a) > 2.5 + jit * 4) || (name === 'chest' && p[0] < LEG_X.FL - 0.12 && y < Y(1.14) + jit * 0.5))
      return 'belly'
    // the girth band, rings round the barrel behind the elbows (two tile columns each)
    const g0 = LEG_X.FL - GIRTH.behind
    if (PAL.girth.length && p[0] < g0 && p[0] >= g0 - PAL.girth.length * GIRTH.band) return PAL.girth[Math.floor((g0 - p[0]) / GIRTH.band)]!
    for (const d of DOTS) if (dist3(...p, d.p) < DOT.r) return d.region
    return 'coat'
  }
  return 'coat'
}

/** Paints the cells within two of the mesh's surface (its vertices, and each triangle's edge midpoints and centre, so
 * the big flat triangles of a thinned palm stay covered): the rest are never looked up. */
function paint(parts: Part[], min: V3, dims: V3, mesh: THREE.BufferGeometry): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  const near = new Uint8Array(ni * nj * nk)
  const mark = (x: number, y: number, z: number) => {
    const ci = Math.floor((x - min[0]) / VOX)
    const cj = Math.floor((y - min[1]) / VOX)
    const ck = Math.floor((z - min[2]) / VOX)
    for (let k = Math.max(0, ck - 2); k <= Math.min(nk - 1, ck + 2); k++)
      for (let j = Math.max(0, cj - 2); j <= Math.min(nj - 1, cj + 2); j++)
        for (let i = Math.max(0, ci - 2); i <= Math.min(ni - 1, ci + 2); i++) near[i + ni * (j + nj * k)] = 1
  }
  const pa = (mesh.attributes.position as THREE.BufferAttribute).array
  const ix = mesh.index!.array
  for (let v = 0; v < pa.length; v += 3) mark(pa[v]!, pa[v + 1]!, pa[v + 2]!)
  for (let t = 0; t < ix.length; t += 3) {
    const a = ix[t]! * 3
    const b = ix[t + 1]! * 3
    const c = ix[t + 2]! * 3
    const at = (u: number, v: number, w: number) => mark(pa[a]! * u + pa[b]! * v + pa[c]! * w, pa[a + 1]! * u + pa[b + 1]! * v + pa[c + 1]! * w, pa[a + 2]! * u + pa[b + 2]! * v + pa[c + 2]! * w)
    at(1 / 3, 1 / 3, 1 / 3)
    at(0.5, 0.5, 0)
    at(0, 0.5, 0.5)
    at(0.5, 0, 0.5)
  }
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        if (!near[i + ni * (j + nj * k)]) continue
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
        // (the antlers' own cells are the antlers', bare, down to the burr in the pedicel: no skull paper on them)
        const antler = ANTLERS.find((a) => dist3(...p, a.part.bc) < a.part.br && a.field(...p) < VOX * 0.6)
        if (antler) part = antler.part
        // (the air over an ear's hollow is the hollow's, whatever part is nearest)
        const ear = EARS.find((e) => dist3(...p, e.solid.bc) < e.solid.br + 0.02 && e.part.dist(...p) < 0.02 && inHollow(e, p))
        if (ear) {
          data[i + ni * (j + nj * k)] = REGIONS.indexOf('earIn')
          continue
        }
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

// ── bones ───────────────────────────────────────────────────────────────────
/** the jaw's hinge (head-local): partway back along the jaw, a little above the slit, so the front of the mouth opens
 * and the corners stay near shut */
const JAW_HINGE: V3 = [0.24, -0.13, 0]
/** root · neck · head · ears · tail · upper legs (at the hips) · lower legs (at the knees / hocks) · jaw · bell */
export const BONES = ['root', 'neck', 'head', 'earL', 'earR', 'tail', 'upFL', 'upFR', 'upBL', 'upBR', 'lowFL', 'lowFR', 'lowBL', 'lowBR', 'jaw', 'bell'] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 2, 0, 0, 0, 0, 0, 6, 7, 8, 9, 2, 1]
export const NECK_BONE = 1
export const HEAD_BONE = 2
export const TAIL_BONE = 5
export const JAW_BONE = 14
export const BELL_BONE = 15
const pivotsNow = (): V3[] => [
  [0, 0, 0],
  [NECK_PTS[0]![0] + 0.02, NECK_PTS[0]![1] - 0.02, 0],
  hat([-0.16, -0.08, 0]),
  EARS[0].base,
  EARS[1].base,
  [TAIL_PTS[0]![0] + 0.02, Y(TAIL_PTS[0]![1]), 0],
  ...LEGS.map((k) => legPts(k)[0]!),
  ...LEGS.map((k) => legPts(k)[KNEE_I]!),
  hat(JAW_HINGE),
  BELL_PTS[0]!,
]

const GROUP_OF: Record<string, number> = {
  chest: 0,
  barrel: 0,
  rump: 0,
  hump: 0,
  neck: 1,
  cranium: 2,
  forehead: 2,
  cheek: 2,
  face: 2,
  muzzleEnd: 2,
  nose: 2,
  chin: 2,
  pedicle: 2,
  earL: 3,
  earR: 4,
  tail: 5,
  ...Object.fromEntries(LEGS.map((k, i) => [`leg${k}`, 6 + i] as const)),
  bell: 10,
}
const GROUPS = 11
const SKIN_TAU = 0.03
/** along the neck (neckS, × its length): the neck's share over the body's rises over `body`, the head's over the neck's
 * over `head` */
const NECK_RAMP = { body: [-0.05, 0.35] as [number, number], head: [0.8, 1.12] as [number, number] }

function skinner(parts: Part[], jawShare: (p: V3) => number) {
  const d = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const e = new Float64Array(GROUPS)
  const knees = LEGS.map((k) => legPts(k)[KNEE_I]![1])
  return (p: V3): Float64Array => {
    d.fill(Infinity)
    for (const q of parts) {
      const g = GROUP_OF[q.name]
      if (g === undefined) continue
      if (dist3(...p, q.bc) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
    }
    // only the nearest leg counts (no webs between legs)
    let leg = 6
    for (let g = 7; g < 10; g++) if (d[g]! < d[leg]!) leg = g
    for (let g = 6; g < 10; g++) if (g !== leg) d[g] = Infinity
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    // the body/neck and the neck/head shares by how far along the neck, so the neck bends evenly along its length
    const s = neckS(p) / NECK_LEN
    const bn = e[0]! + e[1]!
    const a0 = smooth(NECK_RAMP.body[0], NECK_RAMP.body[1], s)
    e[0] = bn * (1 - a0)
    e[1] = bn * a0
    const hn = e[1]! + e[2]!
    const a1 = smooth(NECK_RAMP.head[0], NECK_RAMP.head[1], s)
    e[1] = hn * (1 - a1)
    e[2] = hn * a1
    w.fill(0)
    for (let g = 0; g < 6; g++) w[g] = e[g]! / sum
    for (let i = 0; i < 4; i++) {
      const lw = e[6 + i]! / sum
      const ky = knees[i]!
      const low = smooth(ky + 0.05, ky - 0.05, p[1])
      w[6 + i] = lw * (1 - low)
      w[10 + i] = lw * low
    }
    w[BELL_BONE] = e[10]! / sum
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
/** how deep the eye sits in its socket (× eye scale) */
const EYE_SINK = 0.034
/** the socket: a round crater round the eye (the vaca's seating: the rim just proud of its lip) */
const SOCKET = { out: -0.0045, r: 0.0588, k: 0.008 }
/** where the eyes sit: rays from inside the head (head-local) out to its sides, turned forward just enough that both
 * show head-on over the long face, under the brow */
const EYE_FROM: V3 = [0.1, 0.04, 0]
const EYE_DIR: V3 = [0.42, 0.2, 0.88]
/**
 * The mouth, per side: [head-local x, angle below the side direction (rad), groove radius ÷ ML] from the corner forward
 * along the muzzle's lower sides, under the drooping lip.
 */
const MOUTH_CTRL: [number, number, number][] = [
  [0.36, -0.7, 0.0075],
  [0.38, -0.76, 0.0085],
  [0.405, -0.76, 0.009],
  [0.43, -0.7, 0.009],
  [0.455, -0.62, 0.0085],
  [0.47, -0.55, 0.008],
]
/** the front arc under the lip: [x of the centre the rays leave from, turn each way (rad), ray drop] */
const MOUTH_FRONT = { x: 0.44, th: 1.0, drop: -0.45, steps: 10, r: 0.008 }
const MOUTH_Y = -0.13
const MOUTH_STEPS = 72
/** the mouth details at this scale of the vaca's drawn numbers (world): the venado's ×0.8 grown with the head */
let ML = 1
let MOUTH_LINE = { side: -0.0185, front: -0.019 }
let LIP = 0.0105
let LOWER_LIP = { r: 0.0115, drop: 0.004 }
let ROLL = { r: 0.0125, up: 0.0145, in: 0.0065, k: 0.007 }
let LOW_ROLL = { r: 0.0135, over: 0.001, in: 0.0065, k: 0.008 }
/** the slit's half-height at least (mesher cells) */
const SLIT_CELLS = 1.6
/** The mouth opens (the vaca's slit, in world units; x values head-local): see vaca.ts's SLIT. */
const slitOf = () => {
  const s = {
    h: Math.max(0.0105 * ML, SLIT_CELLS * MESH_H),
    corner: 0.75,
    grow: 0.32,
    hMax: 0.034 * ML,
    depth: 0.06,
    depthCorner: 0.35,
    deepen: 0.08,
    back: 0.37,
    round: 0.025,
    k: 0.012 * ML,
    taper: 0.06,
    bowl: 0.45,
    front: 0.22,
    frontZ: [0.02, 0.07] as [number, number],
    through: [0.015, 0.05] as [number, number],
  }
  s.hMax = Math.max(s.hMax, s.h * 1.6)
  return s
}
let SLIT = slitOf()
const SLIT_THROUGH = 1
/** the jaw's rest turn: slid up by the slit's whole gap, so the lips press shut */
let JAW_SHUT = 2 * SLIT.h
const JAW = {
  ramp: 0.004,
  rampBack: 0.06,
  fade: [0.2, 0.31] as [number, number],
  deep: { ramp: 0.014, from: 0.02, to: 0.036 },
}
/** The ink: the lips, the mouth's walls, the tongue, then the nostrils (black, inside the walls' darkest band). */
export const MOUTH_INK: Ink = [
  { below: 0.008, color: [0x4a, 0x34, 0x30] },
  { below: 0.0028, color: [0x3a, 0x1a, 0x22] },
  { below: -0.0045, color: [0x2a, 0x0e, 0x18] },
  { below: -0.02, color: [0x1c, 0x05, 0x0b] },
  { below: -0.06, color: [0xd8, 0x5a, 0x78] },
]
const NOSTRIL_INK = -0.045
const WALL_INK_MIN = -0.045
const WALL_INK = { lip: 0.005, lipTo: [0.003, 0.006] as [number, number], rim: 0.001, dark: [0.35, 0.6] as [number, number] }
let POCKET_NORMAL = norm(hdir([1, -0.4, 0]))
const LIP_INK = { value: 0.005, bead: 0.003, lower: 0.022 }
const TONGUE_INK = -0.075
const TONGUE = { from: 0.02, drop: 0.011, back: 0.4, k: 0.013 }
/** The nostrils: big commas on the dome's front sides, splayed outward and slanting: [direction from the lip lobe's
 * centre (head-local, z per side), radii along / across / deep (world, × the head)] */
const NOSTRIL_AT: V3 = [0.42, 0.5, 0.8]
const NOSTRIL_HEAD: V3 = [0.032, 0.021, 0.022]
const NOSTRIL_TAIL: V3 = [0.042, 0.014, 0.016]
const NOSTRIL_SHADE = { dark: 0.5, depth: 0.014 }

/** Eyes, nostrils and mouth, placed on the plain body field `f`; `carve` cuts them in, `inkAt` and `shadeAt` colour them. */
function face(f: Field, eyeScale: number) {
  const S = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const { p, n } = hitSurface(f, hat(EYE_FROM), hdir([EYE_DIR[0], EYE_DIR[1], EYE_DIR[2] * side]))
    return { p: add(p, n, -EYE_SINK * S), n, up: [0, 1, 0], fwd: norm([1, -0.3, 0]) }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET.out) * S), r: SOCKET.r * S }))

  const up = hdir([0, 1, 0])
  const nostrils: Part[] = []
  const ns = HEAD_K / 0.9
  for (const side of [1, -1]) {
    const { p, n } = hitSurface(f, hat(MUZZLE_END.c), hdir(norm([NOSTRIL_AT[0], NOSTRIL_AT[1], NOSTRIL_AT[2] * side])))
    const along = norm(tangent(add(up, [0, 0, side], 0.7), n))
    const across = cross(n, along)
    nostrils.push(ellipsoid('nostril', add(p, n, 0.003 * ns), mul(NOSTRIL_HEAD, ns), 0, [along, across, n]))
    nostrils.push(ellipsoid('nostril', add(add(p, along, 0.04 * ns), n, 0.002 * ns), mul(NOSTRIL_TAIL, ns), 0, [along, across, n]))
  }

  // the mouth: one narrow groove from one corner forward along the muzzle's lower side, round under the lip and back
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
      out.push({ p, r: ctrl(2, t) * ML })
    }
    return out
  }
  rough.push(...sideLine(1))
  for (let i = 1; i < MOUTH_FRONT.steps; i++) {
    const th = MOUTH_FRONT.th * (1 - (2 * i) / MOUTH_FRONT.steps)
    const { p } = hitSurface(f, hat([MOUTH_FRONT.x, MOUTH_Y, 0]), hdir(norm([Math.cos(th), MOUTH_FRONT.drop, Math.sin(th)])), 0.4)
    rough.push({ p, r: MOUTH_FRONT.r * ML })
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
  const mouthR = Math.max(...line.map((q) => Math.hypot(...sub(q, mouthC)))) + 0.06
  const reachAt = (l: V3) => {
    const pocket =
      SLIT.depth *
      (SLIT.front + (1 - SLIT.front) * smooth(SLIT.frontZ[0], SLIT.frontZ[1], Math.abs(l[2]))) *
      (SLIT.depthCorner + (1 - SLIT.depthCorner) * smooth(SLIT.back, SLIT.back + SLIT.deepen, l[0]))
    const t = smooth(SLIT.back + SLIT.through[0], SLIT.back + SLIT.through[1], l[0])
    return pocket + (SLIT_THROUGH - pocket) * t
  }
  const inkReachAt = (l: V3) => Math.min(SLIT.depth, reachAt(l))
  /** the slit and its pocket: negative inside */
  const slit = (p: V3) => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return 1
    const l = hlocal(p)
    const depth = -f(...p)
    const h = Math.min(SLIT.hMax, SLIT.h * (SLIT.corner + (1 - SLIT.corner) * smooth(SLIT.back, SLIT.back + SLIT.taper, l[0])) + SLIT.grow * Math.max(0, depth))
    const off = Math.abs(l[1] - slitY(l[0], l[2])) * HEAD_K
    const dy = off - h
    const bowl = 1 - SLIT.bowl * Math.min(1, off / SLIT.hMax) ** 2
    const reach = bowl * reachAt(l)
    const back = SLIT.back + SLIT.round * (off / SLIT.hMax) ** 2
    return -smin(smin(-dy, reach - depth, SLIT.k), -(back - l[0]) * HEAD_K, SLIT.k)
  }
  const tongue = (p: V3) => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return 1
    const l = hlocal(p)
    const below = (slitY(l[0], l[2]) - l[1]) * HEAD_K
    const smax = (a: number, b: number) => -smin(-a, -b, TONGUE.k)
    return smax(smax(TONGUE.drop - below, TONGUE.from + f(...p)), (TONGUE.back - l[0]) * HEAD_K)
  }
  /** how much of the head's weight at p the jaw takes: all of it under the slit, none over it */
  const jawShare = (p: V3) => {
    const l = hlocal(p)
    const ramp = JAW.ramp + (JAW.rampBack - JAW.ramp) * (1 - smooth(SLIT.back - 0.03, SLIT.back + 0.02, l[0]))
    const upR = ramp + JAW.deep.ramp * smooth(JAW.deep.from, JAW.deep.to, -f(...p))
    return smooth(-upR, ramp, (slitY(l[0], l[2]) - l[1]) * HEAD_K) * smooth(JAW.fade[0], JAW.fade[1], l[0])
  }
  const lineDist = (p: V3) => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return 1
    let bd = Infinity
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i]!
      const ab = sub(line[i + 1]!, a)
      const k = clamp01(dot(sub(p, a), ab) / (dot(ab, ab) || 1))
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
      const k = clamp01(dot(sub(p, a), ab) / (dot(ab, ab) || 1))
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
      if (Math.hypot(...sub(p, mouthC)) > mouthR + 0.06) {
        for (const o of nostrils) if (near(o, p, 0.03)) d = -smin(-d, o.dist(x, y, z), 0.006)
        return d
      }
      for (const l of lips) if (near(l, p, 0.04)) d = smin(d, l.dist(x, y, z), 0.012 * ML)
      d = -smin(-d, slit(p), 0.005)
      if (near(rollLip, p, 0.02)) d = smin(d, rollLip.dist(x, y, z), ROLL.k)
      if (near(lowRollLip, p, 0.02)) d = smin(d, lowRollLip.dist(x, y, z), LOW_ROLL.k)
      if (d > -0.01) d = smin(d, tongue(p), 0.005)
      for (const o of nostrils) if (near(o, p, 0.03)) d = -smin(-d, o.dist(x, y, z), 0.006)
      return d
    }
  /** the nostrils, the lips and the slit's walls */
  const inkAt = (p: V3) => {
    const depth = Math.max(0, -f(...p))
    let nose = 1
    const o = nearest(nostrils, p, 0.03)
    if (o < 0.04) {
      const n0 = o + 0.005 - 1.5 * depth
      nose = Math.min(nose, 1 + (NOSTRIL_INK - 1) * smooth(0.003, -0.002, n0))
    }
    if (slit(p) >= 0.008) {
      const low = near(lowRollLip, p, 0.02) ? lowRollLip.dist(...p) : 1
      const upD = near(rollLip, p, 0.02) ? rollLip.dist(...p) : 1
      const lowRim = lineDist(p) < LIP_INK.lower && jawShare(p) > 0.5
      return Math.min(low, upD) < LIP_INK.bead || lowRim ? Math.min(nose, LIP_INK.value) : nose
    }
    const low = near(lowRollLip, p, 0.02) ? lowRollLip.dist(...p) : 1
    const upD = near(rollLip, p, 0.02) ? rollLip.dist(...p) : 1
    const into = depth / inkReachAt(hlocal(p))
    let wall = Math.min(nose, WALL_INK.lip + (WALL_INK.rim - WALL_INK.lip) * smooth(WALL_INK.lipTo[0], WALL_INK.lipTo[1], depth))
    wall = wall + (WALL_INK_MIN - wall) * smooth(WALL_INK.dark[0], WALL_INK.dark[1], into)
    const lipD = Math.min(upD, low)
    wall = wall + (Math.max(wall, LIP_INK.value) - wall) * smooth(0.008, 0.0015, lipD)
    const l = hlocal(p)
    const below = (slitY(l[0], l[2]) - l[1]) * HEAD_K
    const onTongue = smooth(0.003, 0, tongue(p)) * smooth(0.9, 0.99, jawShare(p)) * smooth(0.003, 0.007, below)
    return Math.min(wall, WALL_INK_MIN + (TONGUE_INK - WALL_INK_MIN) * onTongue)
  }
  const shadeAt = (p: V3) => {
    if (nearest(nostrils, p, 0.03) > 0.01) return 1
    const k = clamp01(-f(...p) / NOSTRIL_SHADE.depth)
    return 1 - NOSTRIL_SHADE.dark * k * k * (3 - 2 * k)
  }
  const pocketAt = (p: V3) => {
    if (slit(p) >= 0.008) return 0
    const into = -f(...p) / inkReachAt(hlocal(p))
    return smooth(WALL_INK.dark[0] - 0.15, WALL_INK.dark[0], into) * smooth(-0.002, 0.004, tongue(p))
  }
  const nose = hitSurface(f, hat(NOSE.c), hdir([1, -0.2, 0])).p
  return { eyes, nose, mouth: line, carve, inkAt, lineAt, shadeAt, jawShare, pocketAt, mouthC }
}

// ── flaps ───────────────────────────────────────────────────────────────────
/** the share of sampled flaps kept, per bone (BONES order): the mane along the hump's ridge (root) and the bell's edge
 * only */
const FLAP_KEEP = [0.55, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.5]
/** a flap only where one bone holds this much of the skin (shared skin stretches under a rigid flap) */
const FLAP_DOMINANT = 0.95

function bodyFlaps(body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array): Flap[][] {
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      const r = regionAt(tiles, p)
      const w = weights(p)
      const b = dominant(w)
      if (w[b]! < FLAP_DOMINANT) return null
      // the mane: only on the hump's ridge; the bell: only its lower edge (the tassel)
      if (b === 0 && r !== 'mane') return null
      if (b === BELL_BONE && p[1] > BELL_PTS[1]![1]) return null
      if (b !== 0 && b !== BELL_BONE) return null
      const c = b === BELL_BONE ? PAL.colors.mane : PAL.colors[r]
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? c : null
    },
    (p) => {
      const b = dominant(weights(p))
      return b === BELL_BONE ? [0, -1, 0] : norm([-1, 0.25, 0])
    },
    17,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const b = dominant(weights(f.p))
    if (b === 0 && f.n[1] < 0.3) continue
    if (b === BELL_BONE) {
      f.scale *= 0.85
      f.lift *= 0.6
    }
    out[b]!.push(f)
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Alce {
  /** the whole body and both antlers, skinned to BONES; `ink` (nostrils, mouth), `inkLine` (the mouth), `shade` (ear
   * cups, nostrils) and `planeBias` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  /** the paper's colours (REGIONS order) and the bare regions' indices */
  colors: Rgb[]
  bare: number[]
  eyes: EyeSpec[]
  /** the eyes' scale (EyeStyle.scale) */
  eyeScale: number
  flaps: Flap[][]
  /** each bone's pivot, rest pose (world) */
  pivots: V3[]
  /** the jaw bone's rest offset from the head bone (slid up by JAW_SHUT) */
  jawRest: V3
  /** the eat clip's willow twig: where its leaves meet the mouth, and the head's forward there (world, rest space) */
  twig: { at: V3; toward: V3 }
  /** the body's centre, for the pitch */
  centre: V3
  mouth: V3[]
}

function bounds(parts: Part[], pad: number, zMax: number): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, p.bc[i]! - p.br - pad)
      max[i] = Math.max(max[i]!, p.bc[i]! + p.br + pad)
    }
  min[1] = Math.max(min[1]!, -0.02)
  min[2] = Math.max(min[2]!, -zMax)
  max[2] = Math.min(max[2]!, zMax)
  return { min, max }
}

/** the face's tiles prefer the forward plane (the face slopes ~45°, where up and forward tie) from the brow down to
 * the nose (head-local x FACE_SPAN) */
const FACE_BIAS = 0.7
const FACE_SPAN: [number, number, number, number] = [-0.2, -0.08, 0.6, 0.7]
const FACE_SIDE = 0.7
const BELLY_BIAS = 0.3
const EAR_BIAS = 0.4
const NECK_BIAS = 0.25

/** Sets the module's numbers for a shape (the builder is synchronous; the stage only reads what the build returns). */
function configure(v: AlceShape) {
  LOOK = LOOKS[v]
  NECK_PTS = NECK_PTS0.map((p, i) => [p[0], Y(p[1]) + (LOOK.raise * i) / 2, p[2]] as V3)
  NECK_DIR = norm(sub(NECK_PTS[2]!, NECK_PTS[0]!))
  NECK_LEN = Math.hypot(...sub(NECK_PTS[2]!, NECK_PTS[0]!))
  HC = Math.cos(LOOK.pitch)
  HS = Math.sin(LOOK.pitch)
  HEAD_K = LOOK.head
  FACE_F = LOOK.snout
  HEAD_AXES = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]
  POCKET_NORMAL = norm(hdir([1, -0.4, 0]))
  // the head's centre over the neck's end, further up and forward as it grows (so its back stays on the neck)
  const g = HEAD_K / 0.95
  HEAD_C = add(NECK_PTS[2]!, [0.12 * g, 0.09 * g, 0])
  NOSE_PART = ellipsoid('nose', hat(NOSE.c), hr(mul(NOSE.r, LOOK.muzzle)), NOSE.k, HEAD_AXES)
  EARS = [earPart(1), earPart(-1)]
  // the mouth's details grow with the head (the venado's ×0.8 at its 0.7 head)
  ML = (0.8 * HEAD_K) / 0.7
  MOUTH_LINE = { side: -0.0185 * ML, front: -0.019 * ML }
  LIP = 0.0105 * ML
  LOWER_LIP = { r: 0.0115 * ML, drop: 0.004 * ML }
  SLIT = slitOf()
  ROLL = { r: 0.0125 * ML, up: SLIT.h + 0.004 * ML, in: 0.0065 * ML, k: 0.007 * ML }
  LOW_ROLL = { r: 0.0135 * ML, over: 0.001 * ML, in: 0.0065 * ML, k: 0.008 * ML }
  JAW_SHUT = 2 * SLIT.h
}

/** The dots: a seeded scatter over the flanks, hump and rump of the plain field, a minimum gap apart, off the girth and
 * collar, each the colour its nearest neighbours have least. */
function placeDots(f: Field): { p: V3; region: Region }[] {
  if (!PAL.dots.length) return []
  const out: { p: V3; region: Region }[] = []
  let seed = 7
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  const g0 = LEG_X.FL - GIRTH.behind
  const g1 = g0 - PAL.girth.length * GIRTH.band
  for (let tries = 0; tries < 900 && out.length < 44; tries++) {
    const side = rand() < 0.5 ? 1 : -1
    const x = -0.95 + rand() * 1.45
    const y = Y(1.22 + rand() * 0.6)
    // aim from inside the body out to the flank (or up to the back)
    const up = rand() * 0.9
    const { p } = hitSurface(f, [x, Y(1.5), 0], norm([0, up, side]), 0.8)
    if (Math.abs(p[1] - y) > 0.5) continue
    if (p[0] > g1 - DOT.r - 0.03 && p[0] < g0 + DOT.r + 0.03) continue
    if (neckS(p) > COLLAR.from * NECK_LEN - 0.08) continue
    if (p[1] < Y(1.22)) continue
    if (out.some((d) => dist3(...p, d.p) < DOT.gap)) continue
    const near = out.filter((d) => dist3(...p, d.p) < DOT.gap * 2.2)
    const count = (r: Region) => near.filter((d) => d.region === r).length
    const region = [...PAL.dots].sort((a, b) => count(a) - count(b))[0]!
    out.push({ p, region })
  }
  return out
}

/** The browse: the head raised a little and the nose brought forward so the front of the mouth meets the willow
 * twig, by forward kinematics on the pivots (as the skinned mesh moves). */
const BROWSE = { neck: 0.16, nod: 0.42 }
function twigAt(mouth: V3[], pivots: V3[]) {
  const rot = (p: V3, c: V3, a: number): V3 => {
    const x = p[0] - c[0]
    const y = p[1] - c[1]
    return [c[0] + x * Math.cos(a) - y * Math.sin(a), c[1] + x * Math.sin(a) + y * Math.cos(a), p[2]]
  }
  const neck = pivots[NECK_BONE]!
  const head = rot(pivots[HEAD_BONE]!, neck, BROWSE.neck)
  const front = rot(rot(mouth[Math.floor(mouth.length / 2)]!, neck, BROWSE.neck), head, BROWSE.nod)
  const toward = norm(rot(rot(hdir([1, 0, 0]), [0, 0, 0], BROWSE.neck), [0, 0, 0], BROWSE.nod))
  return { at: add(front, toward, 0.02), toward }
}

/** Mesh one antler, with the body's per-vertex attributes (plain: no ink, no line, no shade) on the head bone. */
function antlerMesh(a: Antler): THREE.BufferGeometry {
  const geo = surfaceNets(a.field, a.min, a.max, ANTLER_H)
  const n = (geo.attributes.position as THREE.BufferAttribute).count
  geo.setAttribute('ink', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1))
  const line = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) line[i * 4] = 0.1
  geo.setAttribute('inkLine', new THREE.BufferAttribute(line, 4))
  geo.setAttribute('shade', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1))
  geo.setAttribute('planeBias', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
  const idx = new Uint16Array(n * 4)
  const wt = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) {
    idx[i * 4] = HEAD_BONE
    wt[i * 4] = 1
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4))
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wt, 4))
  return geo
}

/** the geometries one after the other (the same attributes on each), with a Uint32 index */
function mergeMeshes(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry()
  const names = Object.keys(geos[0]!.attributes)
  const counts = geos.map((g) => (g.attributes.position as THREE.BufferAttribute).count)
  const total = counts.reduce((a, b) => a + b, 0)
  for (const name of names) {
    const first = geos[0]!.attributes[name] as THREE.BufferAttribute
    const n = first.itemSize
    const src0 = first.array
    const dst = new (src0.constructor as new (len: number) => typeof src0)(total * n)
    let off = 0
    geos.forEach((g, gi) => {
      dst.set((g.attributes[name] as THREE.BufferAttribute).array as never, off * n)
      off += counts[gi]!
    })
    out.setAttribute(name, new THREE.BufferAttribute(dst, n, first.normalized))
  }
  const index: number[] = []
  let off = 0
  geos.forEach((g, gi) => {
    const ix = g.index!.array
    for (let i = 0; i < ix.length; i++) index.push(ix[i]! + off)
    off += counts[gi]!
  })
  out.setIndex(new THREE.BufferAttribute(new Uint32Array(index), 1))
  return out
}

/** `simplify`: null keeps the mesher's full grid (?mesh=full). */
export function buildAlce(variant: AlceVariant, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Alce {
  configure(shapeOf(variant))
  const eyeScale = LOOK.eye
  const core0 = bodyParts()
  // the bell hangs from the throat's skin, just behind the jaw
  const throat = hitSurface(fieldOf(core0), add(NECK_PTS[2]!, [BELL_ROOT.ahead, 0, 0]), [0, -1, 0], 1).p
  BELL = bellPart(throat)
  const core = [...core0, BELL]
  const legs = LEGS.map(legPart)
  const tail = tailPart()
  const bare0 = alceField(core, legs, tail, [])
  // the antlers' roots on the skull, a pedicel bump under each, the antlers themselves (solids of their own)
  ANTLERS = [antlerPart(1, bare0), antlerPart(-1, bare0)]
  const pedicels = ANTLERS.map((a) => ellipsoid('pedicle', add(a.root, norm(sub(a.root, HEAD_C)), -0.01), hr(PEDICLE_R), PEDICLE_K))
  const parts = [...core, ...legs, tail, ...pedicels]
  const plain = alceField(core, legs, tail, pedicels)
  const { eyes, mouth, carve, inkAt, lineAt, shadeAt, jawShare, pocketAt } = face(plain, eyeScale)
  DOTS = placeDots(plain)
  const f = carve(plain)
  const b = bounds(parts, 0.03, 0.62)
  const body = surfaceNets(f, b.min, b.max, MESH_H)
  const weights = skinner(parts, jawShare)
  const pos = body.attributes.position as THREE.BufferAttribute
  const nrm = body.attributes.normal as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const shade = new Float32Array(pos.count)
  const bias = new Float32Array(pos.count * 3)
  const lock = new Uint8Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    ink[i] = inkAt(p)
    inkLine.set(lineAt(p), i * 4)
    let sh = shadeAt(p)
    for (const e of EARS) {
      if (dist3(...p, e.solid.bc) > e.solid.br) continue
      const k = clamp01(-e.solid.dist(...p) / EAR_CUP_SHADE.depth)
      sh = Math.min(sh, 1 - EAR_CUP_SHADE.dark * k * k * (3 - 2 * k))
    }
    const locked = sh < 0.999
    shade[i] = sh
    const w = weights(p)
    const hx = hlocal(p)[0]
    const n: V3 = [nrm.getX(i), nrm.getY(i), nrm.getZ(i)]
    const upF = dot(n, HEAD_AXES[1])
    const faceB = FACE_BIAS * (w[HEAD_BONE]! + w[JAW_BONE]!) * smooth(FACE_SPAN[0], FACE_SPAN[1], hx) * (1 - smooth(FACE_SPAN[2], FACE_SPAN[3], hx)) * smooth(-0.35, 0.05, upF)
    bias[i * 3] = faceB
    for (const [k, e] of EARS.entries()) {
      if (dist3(...p, e.solid.bc) > e.solid.br) continue
      const along = smooth(0.1, 0.28, dot(sub(p, e.base), e.dir) / e.len)
      bias[i * 3] = bias[i * 3]! + along * EAR_BIAS * w[3 + k]! * smooth(-0.1, 0.3, dot(n, e.fv))
    }
    bias[i * 3 + 2] = FACE_SIDE * faceB + BELLY_BIAS * w[0]! * smooth(Y(1.2), Y(1.12), p[1]) + NECK_BIAS * w[1]!
    const pk = pocketAt(p)
    if (pk > 0) {
      const q = norm(add(mul(n, 1 - pk), POCKET_NORMAL, pk))
      nrm.setXYZ(i, q[0], q[1], q[2])
    }
    const line = inkLine.subarray(i * 4, i * 4 + 3)
    lock[i] = ink[i]! < INK_KEEP || Math.hypot(line[0]!, line[1]!, line[2]!) < INK_KEEP || locked ? 1 : 0
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  body.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  addSkin(body, weights)
  // the antlers join the body's geometry (one mesh, one material), riding the head bone
  // (each simplified on its own: the plain palms take a coarser error than the inked face)
  const antlers = ANTLERS.map(antlerMesh).map((g) => (simplify ? simplifyMesh(g, ANTLER_SIMPLIFY) : g))
  const merged = mergeMeshes([simplify ? simplifyMesh(body, simplify, lock) : body, ...antlers])
  const pb = bounds([...parts, ...ANTLERS.map((a) => a.part)], 0.03, 2)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((pb.max[i]! - pb.min[i]!) / VOX) + 1) as V3
  const tiles = paint([...parts, ...ANTLERS.map((a) => a.part)], pb.min, dims, merged)
  const flaps = bodyFlaps(body, tiles, flapSettings, weights)
  const pivots = pivotsNow()
  return {
    body: merged,
    tiles,
    colors: REGIONS.map((r) => PAL.colors[r]),
    bare: BARE_REGIONS.map((r) => REGIONS.indexOf(r)),
    eyes,
    eyeScale,
    flaps,
    pivots,
    jawRest: add(sub(pivots[JAW_BONE]!, pivots[HEAD_BONE]!), hdir([0, 1, 0]), JAW_SHUT),
    twig: twigAt(mouth, pivots),
    centre: [-0.1, Y(1.45), 0],
    mouth,
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface AlcePose {
  /** whole-body bob (world) and breath (a tiny swell about the ground); pitch (rad, + = nose up) about the body's
   * centre; roll (rad, + = toward the alce's left) */
  bob: number
  breath: number
  pitch: number
  roll: number
  /** neck raise and head nod (rad, + = up), head turn (+ = toward the alce's left), head roll (the antler toss) */
  neck: number
  nod: number
  headYaw: number
  headRoll: number
  /** per ear [left, right]: swing back (rad) and droop (rad, + = the tip down) */
  earBack: [number, number]
  earDroop: [number, number]
  /** tail: swing to the side and lift back (rad) */
  tailSwing: number
  tailLift: number
  /** the bell's swing: forward (rad, + = its tip forward) and to the side */
  bellSwing: number
  bellSide: number
  /** per leg FL, FR, BL, BR: hip swing (+ = forward) and knee bend (+ = hoof back; a hind hock flexes with −) */
  hip: [number, number, number, number]
  knee: [number, number, number, number]
  /** the jaw: open (rad) and a sideways grind (rad) */
  jaw: number
  jawSide: number
}

export const FROZEN: AlcePose = {
  bob: 0,
  breath: 1,
  pitch: 0,
  roll: 0,
  neck: 0,
  nod: 0,
  headYaw: 0,
  headRoll: 0,
  earBack: [0, 0],
  earDroop: [0, 0],
  tailSwing: 0,
  tailLift: 0,
  bellSwing: 0,
  bellSide: 0,
  hip: [0, 0, 0, 0],
  knee: [0, 0, 0, 0],
  jaw: 0,
  jawSide: 0,
}

/** How much of each motion (1 = as designed, 0 = still) and the rate (× the clip's). */
export interface AlceAmount {
  legs: number
  head: number
  ears: number
  bell: number
  bob: number
  rate: number
}
export const ALCE_AMOUNT: AlceAmount = { legs: 1, head: 1, ears: 1, bell: 1, bob: 1, rate: 1 }

/** The blinks: every 3–4 s at uneven gaps with the odd double blink, over one BLINK_PERIOD (s, repeating); quick down,
 * a little slower up. */
const BLINKS = [0.9, 4.3, 7.6, 7.92, 11.4]
const BLINK_PERIOD = 14.2
const BLINK = { close: 0.08, hold: 0.05, open: 0.15 }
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

/** one stride (s): slow and long */
const STRIDE = 1.7
/** a lateral-sequence walk (left hind, left fore, right hind, right fore): diagonal pairs a quarter apart */
const LEG_PHASE = [-Math.PI / 2, Math.PI / 2, 0, Math.PI]

/** The walk on the spot: a slow, high-stepping stride (the fore knees fold well up on the forward swing), the head
 * carried low and forward, nodding with each step, the bell swinging, a slow breath. */
export function walkPose(t: number, headYaw = 0, a: AlceAmount = ALCE_AMOUNT): AlcePose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  const hip = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.3 : 0.26) * Math.sin(ph + o)) as AlcePose['hip']
  // the fore knee folds high while the leg swings forward (a high step); the hind hock flexes the other way
  const knee = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 1.35 : -0.9) * Math.max(0, Math.cos(ph + o)) ** 1.5) as AlcePose['knee']
  const slow = Math.sin(2 * Math.PI * 0.18 * t)
  return {
    ...FROZEN,
    bob: -a.bob * 0.016 * (1 - Math.cos(2 * ph)),
    breath: 1 + 0.008 * Math.sin((2 * Math.PI * t) / 3.8),
    roll: -a.bob * 0.016 * Math.sin(ph + Math.PI / 4),
    // the head low and forward
    neck: a.head * (-0.1 + 0.025 * Math.sin(2 * ph + 1.1)),
    nod: a.head * (-0.04 + 0.06 * Math.sin(2 * ph + 0.3)),
    headYaw: headYaw + a.head * 0.05 * Math.sin(ph),
    earBack: [a.ears * (0.1 * Math.sin(ph * 0.5 + 0.4) + 0.06 * slow), a.ears * (0.1 * Math.sin(ph * 0.5 + 2.1) - 0.06 * slow)],
    earDroop: [a.ears * 0.04 * Math.sin(2 * ph - 1.2), a.ears * 0.04 * Math.sin(2 * ph - 0.9)],
    tailSwing: 0.08 * Math.sin(ph + 0.9),
    bellSwing: a.bell * 0.18 * Math.sin(2 * ph - 0.6),
    bellSide: a.bell * 0.1 * Math.sin(ph - 0.4),
    hip,
    knee,
  }
}

/** a quick flick: up fast, a slower settle, once every `period` s at phase `at` */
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

/** one idle loop (s) */
const IDLE = 8
/**
 * Standing: chewing the cud (a small open and a sideways grind), the head swinging slowly round one way and the other
 * to show off the antlers, the ears flicking on their own clocks, the bell swaying, a tail flick.
 */
export function idlePose(t: number, headYaw = 0, a: AlceAmount = ALCE_AMOUNT): AlcePose {
  const u = (t * a.rate) % IDLE
  const swing = keyed(
    [
      [0, 0],
      [1.2, 0.42],
      [2.6, 0.42],
      [4.0, -0.42],
      [5.6, -0.42],
      [7.0, 0],
    ],
    u,
  )
  const breath = Math.sin((2 * Math.PI * t) / 3.8)
  const eL = 0.6 * flick(u, IDLE, 0.12) + 0.6 * flick(u, IDLE, 0.55)
  const eR = 0.6 * flick(u, IDLE, 0.3) + 0.6 * flick(u, IDLE, 0.82)
  const cp = 2 * Math.PI * 1.6 * u
  const chewOn = 1 - smooth(0.9, 1.3, u) * (1 - smooth(6.6, 7.0, u))
  const sway = Math.sin(2 * Math.PI * u / 2.2)
  return {
    ...FROZEN,
    bob: a.bob * -0.004 * (1 - breath),
    breath: 1 + a.bob * 0.01 * breath,
    neck: a.head * (0.03 + 0.015 * breath),
    nod: a.head * (0.03 - 0.06 * Math.abs(swing)),
    headYaw: headYaw + a.head * swing,
    headRoll: a.head * -0.12 * swing,
    earBack: [a.ears * (0.2 + 0.5 * eL), a.ears * (0.2 + 0.5 * eR)],
    earDroop: [a.ears * -0.1 * eL, a.ears * -0.1 * eR],
    tailSwing: 0.15 * Math.sin(2 * Math.PI * u * 3) * flick(u, IDLE, 0.7),
    bellSwing: a.bell * 0.06 * sway,
    bellSide: a.bell * (0.1 * sway - 0.25 * swing),
    jaw: a.head * chewOn * 0.07 * (0.5 - 0.5 * Math.cos(cp)),
    jawSide: a.head * chewOn * 0.05 * Math.sin(cp - 0.8),
  }
}

/** one browse (s): up to the twig, three bites stripping leaves, back down, chewing */
const EAT = 6.6
const JAW_OPEN = { bite: 0.5, chew: 0.13 }

/**
 * Eating: the head comes up and forward so the front of the mouth meets the willow twig (–0.9 s), three bites (the
 * jaw opens wide, snaps shut, a tug back stripping the leaves), the head settles back (–3.4 s) and chews with a grind.
 */
export function eatPose(t: number, headYaw = 0, a: AlceAmount = ALCE_AMOUNT): AlcePose {
  const u = (t * a.rate) % EAT
  const up = keyed(
    [
      [0, 0],
      [0.9, 1],
      [2.85, 1],
      [3.5, 0],
    ],
    u,
  )
  let bite = 0
  let tug = 0
  for (const at of [0.75, 1.4, 2.05]) {
    const x = u - at
    if (x < 0 || x > 0.65) continue
    bite = Math.max(bite, x < 0.28 ? smooth(0, 0.28, x) : 1 - smooth(0.28, 0.38, x))
    tug = Math.max(tug, smooth(0.33, 0.42, x) * (1 - smooth(0.42, 0.65, x)))
  }
  const chewOn = smooth(3.3, 3.6, u) * (1 - smooth(5.6, 5.9, u))
  const cp = 2 * Math.PI * 2 * (u - 3.3)
  const chewOpen = chewOn * (0.5 - 0.5 * Math.cos(cp))
  const grind = chewOn * Math.sin(cp - 0.8)
  const breath = Math.sin((2 * Math.PI * t) / 3.8)
  return {
    ...FROZEN,
    bob: a.bob * -0.004 * (1 - breath),
    breath: 1 + a.bob * 0.01 * breath,
    neck: a.head * (BROWSE.neck * up - 0.05 * tug),
    nod: a.head * (BROWSE.nod * up - 0.1 * tug + 0.04 * chewOn),
    headYaw: headYaw * (1 - up) + a.head * 0.05 * grind,
    earBack: [a.ears * (0.1 * up + 0.2 * tug), a.ears * (0.1 * up + 0.25 * tug)],
    earDroop: [a.ears * 0.1 * up, a.ears * 0.1 * up],
    bellSwing: a.bell * (-0.1 * up + 0.15 * tug),
    bellSide: a.bell * 0.06 * grind,
    jaw: a.head * (JAW_OPEN.bite * bite + JAW_OPEN.chew * chewOpen),
    jawSide: a.head * 0.06 * grind,
  }
}

/** one bellow (s) */
const BELLOW = 5
/**
 * The rut call: the head lifts with the nose to the sky (–1 s), the mouth opens wide and holds a trembling call, the
 * antlers are tossed side to side (a roll of the head, twice each way), and the head comes back down.
 */
export function bellowPose(t: number, headYaw = 0, a: AlceAmount = ALCE_AMOUNT): AlcePose {
  const u = (t * a.rate) % BELLOW
  const lift = keyed(
    [
      [0, 0],
      [1.0, 1],
      [2.6, 1],
      [3.0, 0.55],
      [4.2, 0.55],
      [4.9, 0],
    ],
    u,
  )
  const call = keyed(
    [
      [0.8, 0],
      [1.15, 1],
      [2.4, 1],
      [2.7, 0],
    ],
    u,
  )
  const toss = keyed(
    [
      [2.7, 0],
      [3.0, 1],
      [3.3, -1],
      [3.6, 1],
      [3.9, -1],
      [4.2, 0],
    ],
    u,
  )
  const tremble = Math.sin(2 * Math.PI * 9 * u) * call
  return {
    ...FROZEN,
    bob: -a.bob * 0.01 * lift,
    breath: 1 + a.bob * 0.025 * call,
    neck: a.head * 0.4 * lift,
    nod: a.head * (0.72 * lift - 0.3 * Math.max(0, lift - call) + 0.015 * tremble),
    headYaw,
    headRoll: a.head * 0.3 * toss,
    earBack: [a.ears * (0.7 * lift), a.ears * (0.7 * lift)],
    earDroop: [a.ears * 0.25 * lift, a.ears * 0.25 * lift],
    tailLift: 0.25 * call,
    bellSwing: a.bell * (-0.35 * lift + 0.04 * tremble),
    bellSide: a.bell * -0.3 * toss,
    jaw: a.head * (0.48 * call + 0.03 * tremble),
    hip: [a.legs * -0.04 * lift, a.legs * -0.04 * lift, 0, 0],
  }
}

/** Sets the rig's bones (in BONES order) to a pose. */
export function applyPose(bones: THREE.Bone[], pose: AlcePose, model: Pick<Alce, 'jawRest' | 'centre'>) {
  const [root, neck, head, earL, earR, tail] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  const [cx, cy] = model.centre
  const c = Math.cos(pose.pitch)
  const s = Math.sin(pose.pitch)
  root.position.set(cx - (cx * c - cy * s), cy - (cx * s + cy * c) + pose.bob, 0)
  root.rotation.set(pose.roll, 0, pose.pitch)
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  neck.rotation.set(0, 0, pose.neck)
  head.rotation.set(pose.headRoll, -pose.headYaw, pose.nod, 'YZX')
  // the ears stand out sideways: about y swings one forward or back, about x tips it up or down
  earL.rotation.set(pose.earDroop[0], -pose.earBack[0], 0)
  earR.rotation.set(-pose.earDroop[1], pose.earBack[1], 0)
  tail.rotation.set(pose.tailSwing, 0, -pose.tailLift)
  for (let i = 0; i < 4; i++) {
    bones[6 + i]!.rotation.set(0, 0, pose.hip[i]!)
    bones[10 + i]!.rotation.set(0, 0, -pose.knee[i]!)
  }
  bones[JAW_BONE]!.position.set(...model.jawRest)
  bones[JAW_BONE]!.rotation.set(0, pose.jawSide, -pose.jaw, 'YZX')
  // (the bell hangs from the neck: about z swings its tip forward, about x out to the side)
  bones[BELL_BONE]!.rotation.set(pose.bellSide, 0, pose.bellSwing)
}
