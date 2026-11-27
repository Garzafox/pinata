// PROTOTYPE — la cabra, the piñata goat of the Mexican ranchos (the Nubian and criolla goats of Nuevo León), built
// procedurally once, standing, then posed by bones. Three shapes and three colourings from one builder, each a build
// argument (each pairing baked separately); all nine pairings are permanent options, any shape in any colours:
//   variant A  'Nubia'        — a real Anglo-Nubian: a lean, leggy doe, a Roman (convex) nose, long pendulous ears hanging
//                              past the jaw, short backswept horns, a small beard.
//   variant B  'Cabrito'      — a toy kid: a 1.3× head, a short muzzle, short legs on a rounder barrel, horn buds, short
//                              floppy ears out to the sides, a tufted beard, bigger eyes.
//   variant C  'De fiesta'    — a criolla/alpine buck: tall scimitar horns sweeping back, horizontal ears, a long beard,
//                              an erect tail, the male head (a broader brow over smaller eyes) on a thicker neck.
//   palette A  — warm tan with a white face blaze, white moon-spot dapples and a chocolate dorsal line.
//   palette B  — pastel: cream with big lilac and pink patches, a lilac eye patch and pink cuffs.
//   palette C  — alebrije: cobalt with a black face, dorsal line and stockings, marigold and fuchsia bands (collar,
//                girth, cuffs) and painted horns.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a straight back over a deep but narrow barrel, slim legs
//             with small cloven hooves cut flat on the ground, a slender neck at ~55° carrying a long head (the face
//             ~34° down), ears as flattened ribbons (each a tube with a flat cross-section turning along it), the horns
//             rising from the crown (only their base blended into the skull), a short flat tail flicked up. Eye sockets,
//             the mouth (the venado's / vaca's slit: right through the muzzle in front of the corners, rolled lips, a
//             tongue, the jaw pressed shut at rest) and two comma nostrils are carved into it.
//             Cabra space: +x forward (the nose), +y up (the ground is y = 0), +z the cabra's left; world units (the
//             fox's), built at its real size: no scale, so tiles, region cells and mesher cells are the fox's.
//   regions — a 3D grid of regions painted per part (see regionOf), every marking laid relative to its part (the neck's
//             own axis, the knee's height, tile rows over the hoof, the head's frame, points found on the surface from
//             each part's centre), so every shape × palette pairing is painted on purpose. Hooves and horns stay bare.
//   skin    — 15 bones (root, neck, head, both ears, tail, an upper and a lower bone per leg, the jaw).
//   flaps   — sparse outline flaps on the back, the throat and the thighs where one bone holds ≥ 95% of the skin; the
//             beard and the tail's tuft are paper cards.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps, seeded } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

export type CabraVariant = 'A' | 'B' | 'C'
export type CabraPalette = 'A' | 'B' | 'C'

/** Paper tile size — the fox's paper (world units; the cabra stands on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/**
 * The cabra is drawn in the venado's units and built CABRA_SIZE times that (its withers ≈ 1.57, a little above the
 * fox's head; its head about the burro's): the field is scaled and meshed in world units at MESH_H × CABRA_SIZE (so the
 * drawn cells, the slit's cells and the legs' cells are the same), and every attribute is looked up at the vertex's
 * drawn position. Tiles, region cells and flaps stay the fox's size in the world: a bigger goat gets more tiles.
 */
export const CABRA_SIZE = 1.4
/** Mesher cell size (drawn units): fine enough for the slim legs (a cannon ~6 cells across) and the horns (≥ 3 cells). */
const MESH_H = 0.01
/** The body's simplification: about half a mesher cell, the normals weighed 3 (the cerdo's and the vaca's rule). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.005, weights: { normal: 3, planeBias: 4 } }
/** Vertices this close to an ink feature (the nostrils, the mouth's ink line) keep the fine mesh. */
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

/**
 * A ribbon: a tube whose cross-section is an ellipse, flattened (× `flat`) along a normal that turns along it (an ear
 * that leaves the head flat side up and hangs flat side out; a horn flattened side to side). `pts` dense enough that
 * the normal turns little per segment. info: t along (0 root … 1 tip), r the distance off the centre line.
 */
function ribbon(name: string, pts: V3[], radii: number[], normals: V3[], flat: number, k: number): Part {
  const n = pts.length
  const segs = pts.slice(1).map((b, i) => {
    const a = pts[i]!
    const ab = sub(b, a)
    const l2 = dot(ab, ab) || 1e-9
    return { a, ab, l2, len: Math.sqrt(l2) }
  })
  const cum = [0]
  for (const s of segs) cum.push(cum[cum.length - 1]! + s.len)
  const total = cum[n - 1]!
  const lo: V3 = [Infinity, Infinity, Infinity]
  const hi: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of pts)
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i]!, p[i]!)
      hi[i] = Math.max(hi[i]!, p[i]!)
    }
  const bc: V3 = mul(add(lo, hi), 0.5)
  let br = 0
  pts.forEach((p, i) => (br = Math.max(br, Math.hypot(...sub(p, bc)) + radii[i]!)))
  /** the nearest segment's point: [distance, t along the whole ribbon, the offset off the centre line] */
  const near = (p: V3): [number, number, number] => {
    let best = Infinity
    let bt = 0
    let bo = 0
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i]!
      const ap = sub(p, s.a)
      const u = Math.min(1, Math.max(0, dot(ap, s.ab) / s.l2))
      const o = sub(ap, mul(s.ab, u))
      const r = radii[i]! + (radii[i + 1]! - radii[i]!) * u
      const nn = norm(tangent(add(mul(normals[i]!, 1 - u), normals[i + 1]!, u), mul(s.ab, 1 / s.len)))
      const on = dot(o, nn)
      const lat = Math.sqrt(Math.max(0, dot(o, o) - on * on))
      const d = (Math.hypot(lat, on / flat) - r) * flat
      if (d < best) {
        best = d
        bt = (cum[i]! + u * s.len) / total
        bo = Math.hypot(lat, on)
      }
    }
    return [best, bt, bo]
  }
  return {
    name,
    k,
    bc,
    br,
    dist: (x, y, z) => near([x, y, z])[0],
    info(x, y, z, out) {
      const [, t, r] = near([x, y, z])
      out.t = t
      out.a = 0
      out.r = r
    },
  }
}

// ── the three shapes ──────────────────────────────────────────────────────────
type EarKind = 'nubian' | 'floppy' | 'criolla'
type HornKind = 'short' | 'buds' | 'scimitar'
interface Look {
  /** the legs' height change (the kid stands on shorter legs: everything above them is this much lower) */
  lift: number
  /** the head's size (head-local units → world), its cranium's roundness and its face's length */
  head: number
  round: number
  snout: number
  /** the Roman nose: how much the bridge bulges (0 straight) */
  roman: number
  ears: EarKind
  earSize: number
  /** the eyes' scale (world, EyeStyle.scale) */
  eye: number
  horns: HornKind
  hornSize: number
  /** the beard's cards: rows down and cards across, and how far each row steps down (world) */
  beard: { rows: number; across: number; step: number }
  tail: 'up' | 'erect'
  /** the male head: the muzzle, jaw and chin this much deeper and wider, the forehead broader, a brow roll */
  muzzle: number
  forehead: number
  brow: number
  /** the neck: radii root → poll, the side-to-side squeeze and its length (× the Nubian's); the barrel's girth (× its
   * height and width) */
  neck: { r: number[]; squeeze: number; len: number }
  barrel: number
}
const LOOKS: Record<CabraVariant, Look> = {
  // the Nubian doe: lean and leggy, a long Roman-nosed face, ears hanging past the jaw, short horns swept back
  A: {
    lift: 0,
    head: 0.68,
    round: 1,
    snout: 1.22,
    roman: 1,
    ears: 'nubian',
    earSize: 1,
    eye: 0.78,
    horns: 'short',
    hornSize: 1,
    beard: { rows: 3, across: 5, step: 0.034 },
    tail: 'up',
    muzzle: 1.05,
    forehead: 1,
    brow: 0.6,
    neck: { r: [0.15, 0.095, 0.08], squeeze: 0.86, len: 1 },
    barrel: 1,
  },
  // the kid: a 1.3× head on a short-legged round body, horn buds, short floppy ears, a tuft of a beard
  B: {
    lift: -0.2,
    head: 0.86,
    round: 1.1,
    snout: 0.82,
    roman: 0,
    ears: 'floppy',
    earSize: 1.35,
    eye: 1.06,
    horns: 'buds',
    hornSize: 1,
    beard: { rows: 2, across: 4, step: 0.028 },
    tail: 'up',
    muzzle: 1,
    forehead: 1,
    brow: 0,
    neck: { r: [0.15, 0.11, 0.1], squeeze: 0.9, len: 0.78 },
    barrel: 1.08,
  },
  // the criolla buck: tall scimitar horns, horizontal ears, a long beard, an erect tail, a male head and neck
  C: {
    lift: 0.03,
    head: 0.7,
    round: 1,
    snout: 1.1,
    roman: 0.25,
    ears: 'criolla',
    earSize: 1.2,
    eye: 0.76,
    horns: 'scimitar',
    hornSize: 1,
    beard: { rows: 5, across: 5, step: 0.038 },
    tail: 'erect',
    muzzle: 1.16,
    forehead: 1.16,
    brow: 1,
    neck: { r: [0.17, 0.118, 0.09], squeeze: 0.92, len: 1 },
    barrel: 1.02,
  },
}
let LOOK: Look = LOOKS.A
/** a body height (the Nubian's numbers) for the current shape */
const Y = (y: number) => y + LOOK.lift
/** a leg height: from the pastern (y 0.08) up, squeezed so the hip lands LOOK.lift lower */
const legY = (y: number) => (y < 0.08 ? y : 0.08 + (y - 0.08) * (1 + LOOK.lift / 0.78))

// ── shape ───────────────────────────────────────────────────────────────────
/**
 * The barrel: a straight back (withers ≈ 1.12, croup ≈ 1.1, side-nubian-dappled.jpg), a deep but narrow barrel (the
 * brisket at ≈ 0.6: the body about as deep as the legs are long), an angular rump. Point of chest to buttock ≈ 1.1, a
 * little longer than the withers are high.
 */
const CHEST = { c: [0.25, 0.86, 0] as V3, r: [0.26, 0.26, 0.155] as V3 }
const BARREL = { c: [-0.06, 0.86, 0] as V3, r: [0.36, 0.265, 0.185] as V3, k: 0.12 }
const RUMP = { c: [-0.37, 0.9, 0] as V3, r: [0.22, 0.2, 0.15] as V3, k: 0.1 }
const WITHERS = { c: [0.2, 1.04, 0] as V3, r: [0.2, 0.08, 0.075] as V3, k: 0.09 }
/** the shoulder and upper arm: a soft mass per side above the fore leg */
const SHOULDER = { c: [0.34, 0.8, 0.07] as V3, r: [0.11, 0.16, 0.068] as V3, k: 0.06 }
/** the hip bones: the goat's angular rump (a soft point each side of the croup) */
const HIPBONE = { c: [-0.3, 1.02, 0.1] as V3, r: [0.09, 0.07, 0.05] as V3, k: 0.06 }
/** the neck: slender, rising ~55° from the chest to the back of the head (radii per shape, see Look.neck) */
const NECK_PTS0: V3[] = [
  [0.36, 0.92, 0],
  [0.49, 1.1, 0],
  [0.6, 1.25, 0],
]
let NECK_PTS: V3[] = NECK_PTS0
let NECK_DIR: V3 = norm(sub(NECK_PTS0[2]!, NECK_PTS0[0]!))
/** how far along the neck (from its root, along its axis) */
const neckS = (p: V3) => dot(sub(p, NECK_PTS[0]!), NECK_DIR)
let NECK_LEN = Math.hypot(...sub(NECK_PTS0[2]!, NECK_PTS0[0]!))

/** The head's frame: its centre (the cranium) and pitch (+ = nose up): the long face ~34° down from level. */
const HEAD_PITCH = -0.6
const HC = Math.cos(HEAD_PITCH)
const HS = Math.sin(HEAD_PITCH)
let HEAD_C: V3 = [0.72, 1.35, 0]
let HEAD_K = 0.6
let FACE_F = 1
const FACE_X0 = 0.05
/** head-local (x forward along the face, y up off the face, z left) → cabra space */
const hdir = (l: V3): V3 => [l[0] * HC - l[1] * HS, l[0] * HS + l[1] * HC, l[2]]
const hat = (l: V3): V3 => add(HEAD_C, hdir([l[0] > FACE_X0 ? FACE_X0 + (l[0] - FACE_X0) * FACE_F : l[0], l[1], l[2]]), HEAD_K)
const hr = (r: V3): V3 => mul(r, HEAD_K)
/** cabra space → head-local */
const hlocal = (p: V3): V3 => {
  const q = mul(sub(p, HEAD_C), 1 / HEAD_K)
  const x = q[0] * HC + q[1] * HS
  return [x > FACE_X0 ? FACE_X0 + (x - FACE_X0) / FACE_F : x, -q[0] * HS + q[1] * HC, q[2]]
}
const HEAD_AXES: [V3, V3, V3] = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]

/** the muzzle's end and the small rounded nose on its tip (head-local centre, radii): a goat's hairy nose, no pad */
const MUZZLE_END = { c: [0.46, -0.065, 0] as V3, r: [0.085, 0.072, 0.06] as V3, k: 0.06 }
const NOSE = { c: [0.522, -0.04, 0] as V3, r: [0.044, 0.048, 0.05] as V3, k: 0.03 }
/** the lower jaw: a tapering tube under the face to a small chin behind the nose ([head-local x, y, radius]) */
const JAW_TUBE: [number, number, number][] = [
  [0.0, -0.12, 0.085],
  [0.44, -0.132, 0.047],
]
const CHIN = { c: [0.455, -0.152, 0] as V3, r: [0.05, 0.034, 0.042] as V3, k: 0.04 }
/** the beard's root: a small soft mass under the chin the cards grow from */
const GOATEE = { c: [0.4, -0.19, 0] as V3, r: [0.07, 0.04, 0.035] as V3, k: 0.04 }
/** the cheeks (under and behind the eyes) and the forehead that carries the cranium into the face */
const CHEEK = { c: [0.05, -0.07, 0.085] as V3, r: [0.14, 0.1, 0.07] as V3, k: 0.07 }
const FOREHEAD = { c: [0.1, 0.05, 0] as V3, r: [0.16, 0.12, 0.13] as V3, k: 0.07 }
/** the Roman nose: a long soft swell along the bridge (its height × Look.roman) */
const BRIDGE = { c: [0.3, 0.035, 0] as V3, r: [0.19, 0.045, 0.07] as V3, rise: 0.04, k: 0.06 }
/** the brow: a soft level roll over each eye, in the face's coat (× Look.brow), and the buck's jowl */
const BROW = { c: [0.095, 0.142, 0.15] as V3, r: [0.095, 0.03, 0.048] as V3, k: 0.03 }
const JOWL = { c: [0.07, -0.165, 0.07] as V3, r: [0.16, 0.07, 0.055] as V3, k: 0.05 }

/** leg keys, and each leg's hip → … → pastern (left legs at +z) */
const LEGS = ['FL', 'FR', 'BL', 'BR'] as const
type LegKey = (typeof LEGS)[number]
const LEG_X: Record<LegKey, number> = { FL: 0.35, FR: 0.35, BL: -0.37, BR: -0.37 }
const LEG_Z = { F: 0.08, B: 0.085 }
const legSide = (k: LegKey) => (k === 'FL' || k === 'BL' ? 1 : -1)
/** where the knee (the hind leg's hock) and the fetlock are in legPts */
const KNEE_I = 3
const FETLOCK_I = 5
/**
 * [x offset, y, radius]: the fore leg straight under the chest (forearm → knee → a slim cannon → fetlock → pastern);
 * the hind leg from the hip through the gaskin angled back to the hock (y ≈ 0.4), then the cannon straight down to the
 * fetlock, as in side-nubian-dappled.jpg. Slim, light-boned, a little thicker than the venado's.
 */
const LEG_SHAPE: Record<'F' | 'B', [number, number, number][]> = {
  F: [
    [0, 0.82, 0.09],
    [0.004, 0.66, 0.068],
    [0.01, 0.5, 0.05],
    [0.014, 0.36, 0.038],
    [0.014, 0.23, 0.032],
    [0.016, 0.11, 0.031],
    [0.026, 0.07, 0.03],
  ],
  B: [
    [0, 0.88, 0.1],
    [0.03, 0.73, 0.082],
    [0.0, 0.58, 0.057],
    [-0.075, 0.4, 0.038],
    [-0.064, 0.25, 0.032],
    [-0.054, 0.11, 0.031],
    [-0.044, 0.07, 0.03],
  ],
}
const legPts = (k: LegKey): V3[] => LEG_SHAPE[k[0] as 'F' | 'B'].map(([dx, y]): V3 => [LEG_X[k] + dx, legY(y), LEG_Z[k[0] as 'F' | 'B'] * legSide(k)])
const legR = (k: LegKey) => LEG_SHAPE[k[0] as 'F' | 'B'].map(([, , r]) => r)
/** the knee's round front / the point of the hock behind (offset from the joint point, radii, blend) */
const JOINT: Record<'F' | 'B', { at: V3; r: V3; k: number }> = {
  F: { at: [0.007, 0, 0], r: [0.041, 0.045, 0.038], k: 0.018 },
  B: { at: [-0.022, 0.012, 0], r: [0.024, 0.04, 0.023], k: 0.018 },
}
const FETLOCK = { r: [0.036, 0.031, 0.033] as V3, k: 0.014 }
/** the hind leg's thigh (offset from the hip, z outward) down to the stifle's round front under the flank */
const THIGH = { at: [-0.03, -0.12, 0.01] as V3, r: [0.12, 0.16, 0.08] as V3, k: 0.06 }
const STIFLE = { at: [0.065, -0.21, 0.016] as V3, r: [0.05, 0.055, 0.05] as V3, k: 0.045 }
/** the hoof: small, dark and pointed, its sole cut flat on the ground; a cleft carved down its front (the two toes) */
const HOOF = { top: 0.062, rTop: 0.03, rSole: 0.034, toe: 0.02 }
const CLEFT = { w: 0.0055, back: 0.006 }
/** legs are unioned with each other this softly (no webs), then blended onto the body by LEG_K */
const LEG_UNION_K = 0.008
const LEG_K = 0.055

// ── ears ──────────────────────────────────────────────────────────────────────
/**
 * The ears, as ribbons: [u along, out, up, forward] (× the ear's length; out is sideways from the head), the half-width
 * along it (× length), and the flat face's normal (out, up, forward) at the root and the tip.
 *   nubian  — long and pendulous (front-nubian-head-ears.jpg): out from the crown's side, folding down past the cheek
 *             to below the jaw, hanging a little out from it, broad and round-tipped, the tip flaring out and forward
 *             (its inner face turned to the front)
 *   floppy  — the kid's: short, out sideways and drooping at the tip
 *   criolla — horizontal (front-criolla-horns-beard.jpg): straight out to the sides, a little forward and down, tapered
 */
interface EarShape {
  len: number
  path: [number, number, number, number][]
  width: [number, number][]
  n0: V3
  n1: V3
  /** the flat face's normal at the tip, when the ear flares (blended in over the last third) */
  nTip?: V3
  flat: number
  /** the root, head-local (z per side) */
  root: V3
}
const EAR_SHAPES: Record<EarKind, EarShape> = {
  nubian: {
    len: 0.36,
    path: [
      [0, 0, 0, 0],
      [0.12, 0.16, 0.0, -0.04],
      [0.28, 0.27, -0.1, -0.03],
      [0.5, 0.33, -0.32, 0.01],
      [0.75, 0.4, -0.55, 0.06],
      [1, 0.5, -0.76, 0.1],
    ],
    width: [
      [0, 0.06],
      [0.14, 0.11],
      [0.32, 0.15],
      [0.55, 0.17],
      [0.78, 0.19],
      [0.92, 0.16],
      [1, 0.07],
    ],
    n0: [-0.3, 1, 0],
    n1: [1, 0.05, 0.1],
    nTip: [0.85, 0, -0.45],
    flat: 0.3,
    root: [-0.17, 0.0, 0.11],
  },
  floppy: {
    len: 0.2,
    path: [
      [0, 0, 0, 0],
      [0.3, 0.3, 0.05, -0.02],
      [0.6, 0.6, -0.04, 0.0],
      [0.82, 0.82, -0.16, 0.02],
      [1, 0.95, -0.3, 0.03],
    ],
    width: [
      [0, 0.08],
      [0.25, 0.16],
      [0.55, 0.21],
      [0.8, 0.19],
      [0.94, 0.12],
      [1, 0.05],
    ],
    n0: [0, 1, 0.1],
    n1: [0.6, 0.8, 0.1],
    flat: 0.34,
    root: [-0.12, 0.08, 0.12],
  },
  criolla: {
    len: 0.24,
    path: [
      [0, 0, 0, 0],
      [0.3, 0.3, 0.0, 0.03],
      [0.6, 0.6, -0.06, 0.07],
      [0.85, 0.85, -0.11, 0.1],
      [1, 0.98, -0.14, 0.11],
    ],
    width: [
      [0, 0.07],
      [0.25, 0.14],
      [0.5, 0.16],
      [0.75, 0.12],
      [0.92, 0.06],
      [1, 0.02],
    ],
    n0: [0.15, 1, -0.4],
    n1: [0.1, 0.9, -0.5],
    flat: 0.32,
    root: [-0.11, 0.07, 0.115],
  },
}
const EAR_STEPS = 14

interface Ear {
  part: Part
  base: V3
  /** the centre line, half-widths and flat normals (outward/upward: the inner face looks the other way) */
  pts: V3[]
  radii: number[]
  normals: V3[]
  flat: number
  len: number
}

function earPart(side: 1 | -1): Ear {
  const E = EAR_SHAPES[LOOK.ears]
  const len = E.len * LOOK.earSize
  const base = hat([E.root[0], E.root[1], E.root[2] * side])
  // the ear's frame: out sideways, up, forward (world: the ears hang under gravity whatever the head's pitch)
  const at = (o: number, u: number, f: number): V3 => add(base, [f * len, u * len, o * len * side])
  const pts: V3[] = []
  const radii: number[] = []
  const normals: V3[] = []
  const P = E.path
  for (let s = 0; s <= EAR_STEPS; s++) {
    const u = s / EAR_STEPS
    // a smooth path through the control rows (Catmull-Rom over them by u)
    let i = 1
    while (i < P.length - 1 && P[i]![0] < u) i++
    const a = P[i - 1]!
    const b = P[i]!
    const k = (u - a[0]) / (b[0] - a[0] || 1)
    const p0 = P[Math.max(0, i - 2)]!
    const p3 = P[Math.min(P.length - 1, i + 1)]!
    const cr = (j: 1 | 2 | 3) => {
      const t = k
      const v0 = p0[j]
      const v1 = a[j]
      const v2 = b[j]
      const v3 = p3[j]
      return 0.5 * (2 * v1 + (-v0 + v2) * t + (2 * v0 - 5 * v1 + 4 * v2 - v3) * t * t + (-v0 + 3 * v1 - 3 * v2 + v3) * t * t * t)
    }
    pts.push(at(cr(1), cr(2), cr(3)))
    radii.push(lerpTable(E.width, u) * len)
    const n0 = norm(add(mul(E.n0, 1 - smooth(0.08, 0.45, u)), E.n1, smooth(0.08, 0.45, u)))
    const n = E.nTip ? norm(add(mul(n0, 1 - smooth(0.62, 1, u)), norm(E.nTip), smooth(0.62, 1, u))) : n0
    normals.push(norm([n[2], n[1], n[0] * side]))
  }
  const part = ribbon(side === 1 ? 'earL' : 'earR', pts, radii, normals, E.flat, 0.03)
  return { part, base, pts, radii, normals, flat: E.flat, len }
}
let EARS: [Ear, Ear] = [earPart(1), earPart(-1)]
/** where on an ear a point is: u along (0 … 1) and its side (+ the flat normal's side, − the inner face) */
function earAt(e: Ear, p: V3) {
  let best = Infinity
  let bi = 0
  e.pts.forEach((q, i) => {
    const d = dist3(...p, q)
    if (d < best) (best = d), (bi = i)
  })
  const o = sub(p, e.pts[bi]!)
  return { u: bi / (e.pts.length - 1), face: dot(o, e.normals[bi]!), lat: Math.hypot(...o), r: e.radii[bi]! }
}

// ── horns ─────────────────────────────────────────────────────────────────────
/**
 * The horns: scimitar curves (front-criolla-horns-beard.jpg), not the carnero's coils. Each rises from the crown
 * behind the brow and sweeps back, its heading turning from θ0 to θ1 (rad back from straight up) as it goes, the pair diverging outward by `spread`; flattened side to side a little; radii root →
 * tip (world, ≥ 1.6 mesher cells at the tip).
 */
interface HornShape {
  len: number
  th: [number, number]
  spread: number
  r: [number, number]
}
const HORN_SHAPES: Record<HornKind, HornShape> = {
  short: { len: 0.19, th: [0.3, 1.3], spread: 0.22, r: [0.03, 0.016] },
  buds: { len: 0.07, th: [0.1, 0.45], spread: 0.15, r: [0.032, 0.02] },
  scimitar: { len: 0.5, th: [0.15, 1.6], spread: 0.3, r: [0.042, 0.016] },
}
/** the horns' bases on the crown (head-local, z per side) */
const HORN_ROOT: V3 = [-0.02, 0.15, 0.068]
const HORN_K = 0.012
const HORN_STEPS = 16
/** only what stands this far off the hornless skull is painted as horn (the fillet keeps the skull's paper) */
const HORN_OFF = 0.012
/** the ridged rings along a horn: one dark ring this long in every period (world, along it) */
const HORN_RING = { period: 0.1, ring: 0.048 }
/** the ridges across a horn: a darker groove every `period` along it (drawn units), baked into the shade */
const HORN_RIDGE = { period: 0.032, dark: 0.3, from: 0.02 }

interface Horn {
  part: Part
  root: V3
  len: number
}
function hornPart(side: 1 | -1): Horn {
  const H = HORN_SHAPES[LOOK.horns]
  const len = H.len * LOOK.hornSize
  const root = hat([HORN_ROOT[0], HORN_ROOT[1], HORN_ROOT[2] * side])
  // straight up and back (world): the horns rise from the crown and sweep back over the neck
  const up: V3 = [0, 1, 0]
  const back: V3 = [-1, 0, 0]
  const pts: V3[] = [add(root, norm(up), -0.03)]
  const radii: number[] = [H.r[0]]
  const normals: V3[] = [[0, 0, side]]
  let p = root
  for (let s = 0; s <= HORN_STEPS; s++) {
    const u = s / HORN_STEPS
    if (s > 0) {
      const th = H.th[0] + (H.th[1] - H.th[0]) * (u - 0.5 / HORN_STEPS)
      const d = norm(add(add(mul(norm(up), Math.cos(th)), norm(back), Math.sin(th)), [0, 0, side * H.spread]))
      p = add(p, d, len / HORN_STEPS)
    }
    pts.push(p)
    radii.push(H.r[0] + (H.r[1] - H.r[0]) * Math.pow(u, 0.8))
    normals.push([0, 0, side])
  }
  return { part: ribbon(side === 1 ? 'hornL' : 'hornR', pts, radii, normals, 0.82, HORN_K), root, len }
}
let HORNS: Horn[] = []

// ── tail ───────────────────────────────────────────────────────────────────────
/** the tail: short, flat and flicked up from the croup; [points], [half-widths], the axis it is flattened along */
interface TailShape {
  pts: V3[]
  r: number[]
  axis: V3
}
const TAILS: Record<Look['tail'], TailShape> = {
  up: {
    pts: [
      [-0.5, 1.0, 0],
      [-0.545, 1.05, 0],
      [-0.572, 1.11, 0],
      [-0.585, 1.16, 0],
    ],
    r: [0.034, 0.04, 0.034, 0.02],
    axis: norm([-1, 0.4, 0]),
  },
  erect: {
    pts: [
      [-0.5, 1.0, 0],
      [-0.54, 1.07, 0],
      [-0.558, 1.15, 0],
      [-0.562, 1.225, 0],
    ],
    r: [0.036, 0.043, 0.036, 0.021],
    axis: norm([-1, 0.15, 0]),
  },
}
const TAIL_FLAT = 0.55
const TAIL_K = 0.02
let TAIL: TailShape = TAILS.up
function tailPart(): Part {
  const pts = TAIL.pts.map((p) => [p[0], Y(p[1]), p[2]] as V3)
  return squashed(tube('tail', pts, TAIL.r, TAIL_K), pts[1]!, TAIL.axis, TAIL_FLAT)
}

/** A leg: the tapered tube with its knee (hock), the hind leg's thigh and stifle, the fetlock and the cloven hoof, the
 * sole cut flat (one part, so the union between legs stays tiny). */
function legPart(k: LegKey): Part {
  const pts = legPts(k)
  const leg = tube(`leg${k}`, pts, legR(k), LEG_K)
  const j = JOINT[k[0] as 'F' | 'B']
  const knee = ellipsoid('knee', add(pts[KNEE_I]!, j.at), j.r, 0)
  const hind = k[0] === 'B'
  const side = legSide(k)
  const sq = 1 + LOOK.lift / 0.78
  const thigh = hind ? ellipsoid('thigh', add(pts[0]!, [THIGH.at[0], THIGH.at[1] * sq, THIGH.at[2] * side]), THIGH.r, 0) : null
  const stifle = hind ? ellipsoid('stifle', add(pts[0]!, [STIFLE.at[0], STIFLE.at[1] * sq, STIFLE.at[2] * side]), STIFLE.r, 0) : null
  const fetlock = ellipsoid('fetlock', pts[FETLOCK_I]!, FETLOCK.r, 0)
  const [x, , z] = pts[pts.length - 1]!
  const hoof = tube('hoof', [[x + HOOF.toe, 0.012, z], [x, HOOF.top, z]], [HOOF.rSole, HOOF.rTop], 0)
  const toeX = x + HOOF.toe + HOOF.rSole
  return {
    ...leg,
    br: leg.br + 0.12,
    dist: (px, py, pz) => {
      let d = smin(leg.dist(px, py, pz), knee.dist(px, py, pz), j.k)
      if (thigh) d = smin(d, thigh.dist(px, py, pz), THIGH.k)
      if (stifle) d = smin(d, stifle.dist(px, py, pz), STIFLE.k)
      d = smin(d, fetlock.dist(px, py, pz), FETLOCK.k)
      d = smin(d, hoof.dist(px, py, pz), 0.015)
      // the cleft between the two toes: a thin slot down the hoof's front half
      if (py < HOOF.top - 0.01 && px > x - CLEFT.back) d = -smin(-d, Math.max(Math.abs(pz - z) - CLEFT.w, x - CLEFT.back - px, py - (HOOF.top - 0.012), px - toeX - 0.01), 0.004)
      return -smin(-d, py, 0.006)
    },
  }
}

/** The head's parts (the horns and ears are added after). */
function headParts(): Part[] {
  const parts: Part[] = []
  const R = LOOK.round
  // (the buck: a broader forehead and cranium between the horn bases, a deeper, heavier muzzle, jaw and chin)
  const F = LOOK.forehead
  const M = LOOK.muzzle
  parts.push(ellipsoid('cranium', HEAD_C, hr([0.2, 0.18 * R, 0.165 * R * (1 + (F - 1) * 0.4)]), 0.1, HEAD_AXES))
  parts.push(ellipsoid('forehead', hat(FOREHEAD.c), hr([FOREHEAD.r[0], FOREHEAD.r[1], FOREHEAD.r[2] * F]), FOREHEAD.k, HEAD_AXES))
  for (const side of [1, -1]) parts.push(ellipsoid('cheek', hat([CHEEK.c[0], CHEEK.c[1], CHEEK.c[2] * side]), hr(CHEEK.r), CHEEK.k, HEAD_AXES))
  // the long face narrows a little toward the nose (a round tube squeezed side to side)
  const faceTube = tube('face', [hat([0.08, -0.02, 0]), hat([0.4, -0.055, 0])], [0.13 * HEAD_K, 0.08 * HEAD_K * M], 0.07, hdir([0, 1, 0]))
  parts.push(squashed(faceTube, HEAD_C, [0, 0, 1], 0.78))
  if (LOOK.roman > 0) parts.push(ellipsoid('face', hat([BRIDGE.c[0], BRIDGE.c[1] + BRIDGE.rise * LOOK.roman, 0]), hr([BRIDGE.r[0], BRIDGE.r[1], BRIDGE.r[2]]), BRIDGE.k, HEAD_AXES))
  parts.push(ellipsoid('muzzleEnd', hat(MUZZLE_END.c), hr([MUZZLE_END.r[0], MUZZLE_END.r[1] * M, MUZZLE_END.r[2] * M]), MUZZLE_END.k, HEAD_AXES))
  parts.push(NOSE_PART)
  const jaw = tube('chin', JAW_TUBE.map(([x, y]) => hat([x, y - (M - 1) * 0.05, 0])), JAW_TUBE.map(([, , r]) => r * HEAD_K * M), 0.07, hdir([0, 1, 0]))
  parts.push(squashed(jaw, HEAD_C, [0, 0, 1], 0.82))
  parts.push(ellipsoid('chin', hat([CHIN.c[0], CHIN.c[1] - (M - 1) * 0.05, 0]), hr([CHIN.r[0], CHIN.r[1] * M, CHIN.r[2] * M]), CHIN.k, HEAD_AXES))
  parts.push(ellipsoid('chin', hat([GOATEE.c[0], GOATEE.c[1] - (M - 1) * 0.05, 0]), hr(GOATEE.r), GOATEE.k, HEAD_AXES))
  if (LOOK.brow > 0)
    for (const side of [1, -1]) parts.push(ellipsoid('cheek', hat([BROW.c[0], BROW.c[1], BROW.c[2] * side]), hr([BROW.r[0], BROW.r[1] * LOOK.brow, BROW.r[2]]), BROW.k, HEAD_AXES))
  if (LOOK.brow >= 1) for (const side of [1, -1]) parts.push(ellipsoid('cheek', hat([JOWL.c[0], JOWL.c[1], JOWL.c[2] * side]), hr(JOWL.r), JOWL.k, HEAD_AXES))
  return parts
}
let NOSE_PART = ellipsoid('nose', hat(NOSE.c), hr(NOSE.r), NOSE.k, HEAD_AXES)

/** Everything but the legs and the tail (blended on after, see goatField). */
function bodyParts(): Part[] {
  const parts: Part[] = []
  const y = (c: V3): V3 => [c[0], Y(c[1]), c[2]]
  const G = LOOK.barrel
  parts.push(ellipsoid('chest', y(CHEST.c), CHEST.r, 0))
  parts.push(ellipsoid('barrel', y([BARREL.c[0], BARREL.c[1] - (G - 1) * 0.15, 0]), [BARREL.r[0], BARREL.r[1] * G, BARREL.r[2] * G], BARREL.k))
  parts.push(ellipsoid('rump', y(RUMP.c), RUMP.r, RUMP.k))
  parts.push(ellipsoid('withers', y(WITHERS.c), WITHERS.r, WITHERS.k))
  for (const s of [1, -1]) parts.push(ellipsoid('chest', y([SHOULDER.c[0], SHOULDER.c[1], SHOULDER.c[2] * s]), SHOULDER.r, SHOULDER.k))
  for (const s of [1, -1]) parts.push(ellipsoid('rump', y([HIPBONE.c[0], HIPBONE.c[1], HIPBONE.c[2] * s]), HIPBONE.r, HIPBONE.k))
  parts.push(squashed(tube('neck', NECK_PTS, LOOK.neck.r, 0.11), NECK_PTS[1]!, [0, 0, 1], LOOK.neck.squeeze))
  parts.push(...headParts())
  for (const h of HORNS) parts.push(h.part)
  for (const e of EARS) parts.push(e.part)
  return parts
}

/** The body's field: the body parts blended in order, the legs unioned with each other (LEG_UNION_K), then that union
 * blended onto the body (LEG_K), then the tail (TAIL_K). */
function goatField(body: Part[], legs: Part[], tail: Part): Field {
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
    return d
  }
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['coat', 'light', 'dark', 'earIn', 'patch1', 'patch2', 'band1', 'band2', 'hoof', 'horn', 'hornRing'] as const
export type Region = (typeof REGIONS)[number]

/** A colouring: the colours and where its markings go (every one placed relative to the parts, see regionOf). */
interface Coat {
  colors: Record<Region, Rgb>
  /** the dorsal line along the back, the neck's crest and the tail's top */
  stripe: Region | null
  /** the face blaze from the forehead down the bridge to the nose; the whole head (bar the blaze and muzzle) */
  blaze: Region | null
  face: Region | null
  muzzle: Region
  belly: Region
  ears: Region
  earTips: Region | null
  /** moon-spot dapples on the body and cheeks */
  dapples: Region | null
  /** big patches on the flanks and rump, and one round the right eye */
  patches: boolean
  /** rings round the neck, the barrel and over the hooves (two tile rows / columns each) */
  collar: Region[]
  girth: Region[]
  cuffs: Region[]
  /** the legs below the knees and hocks */
  stockings: Region | null
  beard: Region[]
  tailTip: Region
}
const COATS: Record<CabraPalette, Coat> = {
  // the Nubian's: warm tan, a white blaze and muzzle, white moon-spot dapples, a chocolate dorsal line and beard
  A: {
    colors: {
      coat: [0xc9, 0x86, 0x4c],
      light: [0xf7, 0xee, 0xdf],
      dark: [0x6b, 0x3f, 0x28],
      earIn: [0xf0, 0xd0, 0xc2],
      patch1: [0xc9, 0x86, 0x4c],
      patch2: [0xc9, 0x86, 0x4c],
      band1: [0x6b, 0x3f, 0x28],
      band2: [0xf7, 0xee, 0xdf],
      hoof: [0x3a, 0x2c, 0x28],
      // (the rings are the ridges' baked shade: one horn colour)
      horn: [0x9c, 0x8c, 0x76],
      hornRing: [0x9c, 0x8c, 0x76],
    },
    stripe: 'dark',
    blaze: 'light',
    face: null,
    muzzle: 'light',
    belly: 'light',
    ears: 'light',
    earTips: null,
    dapples: 'light',
    patches: false,
    collar: [],
    girth: [],
    cuffs: [],
    stockings: null,
    beard: ['dark'],
    tailTip: 'dark',
  },
  // pastel: cream with lilac and pink patches, a lilac eye patch, a blush muzzle and belly, pink ear tips and cuffs
  B: {
    colors: {
      coat: [0xfb, 0xf1, 0xe0],
      light: [0xfc, 0xe2, 0xe4],
      dark: [0xb8, 0xa0, 0xdc],
      earIn: [0xf6, 0xb4, 0xc8],
      patch1: [0xc2, 0xaa, 0xe8],
      patch2: [0xf6, 0xae, 0xc6],
      band1: [0xc2, 0xaa, 0xe8],
      band2: [0xf6, 0xae, 0xc6],
      hoof: [0x8c, 0x78, 0x8c],
      horn: [0xee, 0xdc, 0xb6],
      hornRing: [0xee, 0xdc, 0xb6],
    },
    stripe: null,
    blaze: null,
    face: null,
    muzzle: 'light',
    belly: 'light',
    ears: 'coat',
    earTips: 'patch2',
    dapples: null,
    patches: true,
    collar: [],
    girth: [],
    cuffs: ['band2', 'band1'],
    stockings: null,
    beard: ['patch1', 'patch2'],
    tailTip: 'patch2',
  },
  // alebrije: cobalt with a black head, dorsal line, belly and stockings, a marigold blaze, marigold and fuchsia rings
  // (collar, girth, cuffs) and painted horns, fuchsia ear hollows
  C: {
    colors: {
      coat: [0x24, 0x52, 0xcc],
      light: [0xfb, 0xa4, 0x1c],
      dark: [0x20, 0x1c, 0x2a],
      earIn: [0xe8, 0x2a, 0x8a],
      patch1: [0x24, 0x52, 0xcc],
      patch2: [0x24, 0x52, 0xcc],
      band1: [0xfb, 0xa4, 0x1c],
      band2: [0xe8, 0x2a, 0x8a],
      hoof: [0x22, 0x1e, 0x26],
      horn: [0xfb, 0xb0, 0x2a],
      hornRing: [0xe8, 0x2a, 0x8a],
    },
    stripe: 'dark',
    blaze: 'light',
    face: 'dark',
    muzzle: 'light',
    belly: 'dark',
    ears: 'coat',
    earTips: 'band1',
    dapples: null,
    patches: false,
    collar: ['band2', 'band1', 'band2'],
    girth: ['band1', 'band2'],
    cuffs: ['band1', 'band2'],
    stockings: 'dark',
    beard: ['dark', 'dark', 'band2'],
    tailTip: 'band2',
  },
}
let COAT: Coat = COATS.A
/** regions without paper (plain colour) */
export const BARE_REGIONS: Region[] = ['hoof', 'horn', 'hornRing']
export const cabraPaper = (palette: CabraPalette, tileScale = 1): Paper => ({
  colors: REGIONS.map((r) => COATS[palette].colors[r]),
  tileW: TILE_W * tileScale,
  tileH: TILE_H * tileScale,
  vox: VOX,
})
/** a palette's colour for a region (the stage's lid, the twig's leaves…) */
export const cabraColor = (palette: CabraPalette, r: Region): Rgb => COATS[palette].colors[r]

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/** the collar: rings across the neck's axis, `band` wide each (two tile rows and a little, in the world), from this far
 * along it (× the neck's length) */
const COLLAR = { from: 0.32, band: 0.052 / CABRA_SIZE }
/** the girth: rings round the barrel, each two tile columns wide (world), starting this far behind the fore legs */
const GIRTH = { behind: 0.13, band: 0.064 / CABRA_SIZE }
/** the cuffs start on this tile row (world), the first whole row over the hoof */
const CUFF_ROW = Math.ceil((HOOF.top * CABRA_SIZE) / TILE_H)
/** the dorsal line's half-width (world) */
const STRIPE_W = 0.03
/** the face blaze's half-width (head-local) at the forehead and at the nose */
const BLAZE = { from: -0.06, w0: 0.06, w1: 0.035, top: -0.02 }
/** the muzzle's pale (or dark) band: within this distance of the nose (world) */
const MUZZLE_BAND = 0.05
/** spots and patches, set on the surface at build (centres, radius) */
const DAPPLE_R = 0.055
let SPOTS: { c: V3; r: number; region: Region }[] = []

const HEAD_PARTS = new Set(['cranium', 'forehead', 'cheek', 'face', 'muzzleEnd', 'nose', 'chin'])
const BODY_PARTS = new Set(['chest', 'barrel', 'rump', 'withers'])
/** eye centres (world): B's patch round its right eye */
let EYE_AT: V3[] = []

function hornRegion(info: PartInfo, len: number): Region {
  const s = info.t * len
  return s % HORN_RING.period > HORN_RING.period - HORN_RING.ring && s > 0.03 ? 'hornRing' : 'horn'
}

/** Region layout. `jit` is ±half a tile (world) per region cell, so plain edges step. */
function regionOf(name: string, info: PartInfo, jit: number, p: V3): Region {
  const [, y] = p
  const C = COAT
  for (const s of SPOTS) if (dist3(...p, s.c) + jit * 0.4 < s.r && !name.startsWith('leg') && !name.startsWith('horn')) return s.region
  if (name.startsWith('leg')) {
    if (y < HOOF.top) return 'hoof'
    // the cuffs: whole rings, two tile rows each (world: rows are TILE_H from y = 0), from the first row over the hoof,
    // no jitter
    const c = Math.floor((y * CABRA_SIZE) / (2 * TILE_H) - CUFF_ROW / 2)
    if (c >= 0 && c < C.cuffs.length) return C.cuffs[c]!
    if (c < 0) return 'coat'
    const k = name.slice(3) as LegKey
    const pts = legPts(k)
    if (C.stockings && y < pts[KNEE_I]![1] + 0.02) return C.stockings
    // the inner legs pale (or dark), down to the knees
    if ((p[2] - pts[0]![2]) * legSide(k) < -0.012 && y < legY(k[0] === 'F' ? 0.72 : 0.76)) return C.belly
    return 'coat'
  }
  if (name === 'hornL' || name === 'hornR') return hornRegion(info, HORNS[name === 'hornL' ? 0 : 1]!.len)
  if (name === 'tail') {
    if (info.t > 0.55 + jit) return C.tailTip
    return 'coat'
  }
  if (name === 'earL' || name === 'earR') {
    const e = EARS[name === 'earL' ? 0 : 1]
    const a = earAt(e, p)
    if (C.earTips && a.u > 0.8 + jit) return C.earTips
    // the inner face: the side away from the flat normal, inside the rim
    if (a.face < -0.002 && a.u > 0.12 && a.lat < a.r * 0.84) return 'earIn'
    return C.ears
  }
  if (HEAD_PARTS.has(name)) {
    const l = hlocal(p)
    if (C.patches && EYE_AT[1] && dist3(...p, EYE_AT[1]) + jit * 0.4 < 0.075 * LOOK.eye + 0.035) return 'patch1'
    // the muzzle round the nose and the chin, following the nose's own dome
    if (l[0] > 0.3 && NOSE_PART.dist(...p) + jit * 0.2 < MUZZLE_BAND) return C.muzzle
    if (name === 'chin' && l[0] + jit > 0.3) return C.muzzle
    // the blaze: down the bridge from the forehead, narrowing to the nose, on the face's top
    if (C.blaze && l[0] > BLAZE.from + jit && l[1] > BLAZE.top) {
      const w = BLAZE.w0 + (BLAZE.w1 - BLAZE.w0) * smooth(BLAZE.from, 0.45, l[0])
      if (Math.abs(l[2]) < w) return C.blaze
    }
    return C.face ?? 'coat'
  }
  const top: V3 = [-NECK_DIR[1], NECK_DIR[0], 0]
  if (name === 'neck') {
    const s = neckS(p)
    const c = Math.floor((s - COLLAR.from * NECK_LEN) / COLLAR.band)
    if (s >= COLLAR.from * NECK_LEN && c < C.collar.length) return C.collar[c]!
    if (C.stripe && Math.abs(p[2]) < STRIPE_W && dot(sub(p, NECK_PTS[0]!), top) > 0) return C.stripe
    // the throat under the jaw, pale
    if (s > NECK_LEN * 0.75 + jit && dot(sub(p, NECK_PTS[0]!), top) < -0.02) return C.belly
    return 'coat'
  }
  if (BODY_PARTS.has(name)) {
    // (the collar's rings run on where the neck's root blends into the withers and chest)
    const s = neckS(p)
    const side = dot(sub(p, NECK_PTS[0]!), top)
    if (C.collar.length && s >= COLLAR.from * NECK_LEN && Math.abs(side) < LOOK.neck.r[0]! + 0.04) {
      const c = Math.floor((s - COLLAR.from * NECK_LEN) / COLLAR.band)
      if (c < C.collar.length) return C.collar[c]!
    }
    if (C.stripe && Math.abs(p[2]) < STRIPE_W + jit * 0.15 && p[1] > Y(0.98) && p[0] < WITHERS.c[0] + 0.12) return C.stripe
    // the belly: the barrel's and the rump's underside, and the chest's behind the elbows
    if ((name === 'barrel' && Math.abs(info.a) > 2.3 + jit) || (name === 'rump' && Math.abs(info.a) > 2.5 + jit) || (name === 'chest' && p[0] < LEG_X.FL - 0.02 && p[1] < Y(0.66) + jit * 0.5)) return C.belly
    const g0 = LEG_X.FL - GIRTH.behind - C.girth.length * GIRTH.band
    if (C.girth.length && name !== 'withers' && p[0] > g0 && p[0] < LEG_X.FL - GIRTH.behind) return C.girth[Math.floor((p[0] - g0) / GIRTH.band)]!
    return 'coat'
  }
  return 'coat'
}

/** `bare` is the body's field without the horns: only what stands off it is horn. */
function paint(parts: Part[], min: V3, dims: V3, bare: Field): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        // (the grid is in world units, the parts in drawn ones)
        const p: V3 = mul([min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX], 1 / CABRA_SIZE)
        let best = VOX * 5
        let part: Part | null = null
        for (const q of parts) {
          if (dist3(...p, q.bc) - q.br > best) continue
          if ((q.name === 'hornL' || q.name === 'hornR') && bare(...p) < HORN_OFF) continue
          const d = q.dist(...p)
          if (d < best) {
            best = d
            part = q
          }
        }
        if (!part) continue
        part.info(...p, info)
        const jit = ((hash(i, j, k, 1) - 0.5) * TILE_H) / CABRA_SIZE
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
const JAW_HINGE: V3 = [0.26, -0.1, 0]
/** root · neck · head · ears · tail · upper legs (at the hips) · lower legs (at the knees / hocks) · jaw */
export const BONES = ['root', 'neck', 'head', 'earL', 'earR', 'tail', 'upFL', 'upFR', 'upBL', 'upBR', 'lowFL', 'lowFR', 'lowBL', 'lowBR', 'jaw'] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 2, 0, 0, 0, 0, 0, 6, 7, 8, 9, 2]
export const NECK_BONE = 1
export const HEAD_BONE = 2
export const TAIL_BONE = 5
export const JAW_BONE = 14
const pivotsNow = (): V3[] => [
  [0, 0, 0],
  [NECK_PTS[0]![0] + 0.02, NECK_PTS[0]![1] + 0.04, 0],
  hat([-0.16, -0.08, 0]),
  EARS[0].base,
  EARS[1].base,
  [TAIL.pts[0]![0] - 0.02, Y(TAIL.pts[0]![1]), 0],
  ...LEGS.map((k) => legPts(k)[0]!),
  ...LEGS.map((k) => legPts(k)[KNEE_I]!),
  hat(JAW_HINGE),
]

const GROUP_OF: Record<string, number> = {
  chest: 0,
  barrel: 0,
  rump: 0,
  withers: 0,
  neck: 1,
  cranium: 2,
  forehead: 2,
  cheek: 2,
  face: 2,
  muzzleEnd: 2,
  nose: 2,
  chin: 2,
  hornL: 2,
  hornR: 2,
  earL: 3,
  earR: 4,
  tail: 5,
  ...Object.fromEntries(LEGS.map((k, i) => [`leg${k}`, 6 + i] as const)),
}
const GROUPS = 10
const SKIN_TAU = 0.03
/** along the neck (neckS, × its length): the neck's share over the body's rises over `body`, the head's over the
 * neck's over `head` */
const NECK_RAMP = { body: [-0.04, 0.4] as [number, number], head: [0.8, 1.12] as [number, number] }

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
    const s = neckS(p)
    const bn = e[0]! + e[1]!
    const a0 = smooth(NECK_RAMP.body[0] * NECK_LEN, NECK_RAMP.body[1] * NECK_LEN, s)
    e[0] = bn * (1 - a0)
    e[1] = bn * a0
    const hn = e[1]! + e[2]!
    const a1 = smooth(NECK_RAMP.head[0] * NECK_LEN, NECK_RAMP.head[1] * NECK_LEN, s)
    e[1] = hn * (1 - a1)
    e[2] = hn * a1
    w.fill(0)
    for (let g = 0; g < 6; g++) w[g] = e[g]! / sum
    for (let i = 0; i < 4; i++) {
      const lw = e[6 + i]! / sum
      const ky = knees[i]!
      const low = smooth(ky + 0.04, ky - 0.04, p[1])
      w[6 + i] = lw * (1 - low)
      w[10 + i] = lw * low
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
/** how deep the eye sits in its socket (× eye scale) */
const EYE_SINK = 0.04
/** the socket: a round crater round the eye (the vaca's seating: the rim just proud of its lip) */
const SOCKET = { out: -0.0045, r: 0.0588, k: 0.008 }
/** where the eyes sit: rays from inside the head (head-local) out to its sides, turned forward just enough that both
 * show head-on over the narrow face */
const EYE_FROM: V3 = [0.0, 0.03, 0]
const EYE_DIR: V3 = [0.32, 0.22, 0.9]
/**
 * The mouth, per side: [head-local x, angle below the side direction (rad), groove radius] from the corner forward
 * along the muzzle's lower sides, low under the nose: a small mouth.
 */
const MOUTH_CTRL: [number, number, number][] = [
  [0.41, -0.66, 0.0075],
  [0.425, -0.72, 0.0085],
  [0.445, -0.72, 0.009],
  [0.465, -0.66, 0.009],
  [0.485, -0.58, 0.0085],
  [0.5, -0.5, 0.008],
]
/** the front arc under the nose: [x of the centre the rays leave from, turn each way (rad), ray drop] */
const MOUTH_FRONT = { x: 0.47, th: 1.0, drop: -0.35, steps: 10, r: 0.008 }
const MOUTH_Y = -0.09
const MOUTH_STEPS = 72
/** the mouth details at this scale of the vaca's drawn numbers (world) */
const ML = 0.8
const MOUTH_LINE = { side: -0.0185 * ML, front: -0.019 * ML }
const LIP = 0.0105 * ML
const LOWER_LIP = { r: 0.0115 * ML, drop: 0.004 * ML }
const ROLL = { r: 0.0125 * ML, up: 0.0145 * ML, in: 0.0065 * ML, k: 0.007 * ML }
const LOW_ROLL = { r: 0.0135 * ML, over: 0.001 * ML, in: 0.0065 * ML, k: 0.008 * ML }
/** the slit's half-height at least (mesher cells) */
const SLIT_CELLS = 1.6
/** The mouth opens (the vaca's slit, in world units; x values head-local): see vaca.ts's SLIT. */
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
const SLIT_THROUGH = 1
/** the jaw's rest turn: slid up by the slit's whole gap, so the lips press shut */
const JAW_SHUT = 2 * SLIT.h
const JAW = {
  ramp: 0.004,
  rampBack: 0.06,
  fade: [0.24, 0.35] as [number, number],
  deep: { ramp: 0.014, from: 0.02, to: 0.036 },
}
/** The ink: the lips, the mouth's walls, the tongue, then the nose pad and the nostrils inside it. */
export const MOUTH_INK: Ink = [
  // the lips a dark grey-brown (shut, the mouth is one dark line under the nose, not a pink smile)
  { below: 0.008, color: [0x5a, 0x44, 0x40] },
  { below: 0.0028, color: [0x3a, 0x1a, 0x22] },
  { below: -0.0045, color: [0x2a, 0x0e, 0x18] },
  { below: -0.02, color: [0x1c, 0x05, 0x0b] },
  { below: -0.06, color: [0xd8, 0x5a, 0x78] },
  // the nostrils' rim, and their dark inside
  { below: -0.1, color: [0x3e, 0x2c, 0x2c] },
  { below: -0.14, color: [0x08, 0x05, 0x05] },
]
const PAD_INK = -0.12
const NOSTRIL_INK = -0.16
const WALL_INK_MIN = -0.045
const WALL_INK = { lip: 0.005, lipTo: [0.003, 0.006] as [number, number], rim: 0.001, dark: [0.35, 0.6] as [number, number] }
const POCKET_NORMAL = norm(hdir([1, -0.4, 0]))
const LIP_INK = { value: 0.005, bead: 0.003, lower: 0.018 }
const TONGUE_INK = -0.075
const TONGUE = { from: 0.016, drop: 0.009, back: 0.445, k: 0.011 }
/** The nostrils: commas on the nose's front corners, splayed outward: [direction from the nose's centre (head-local,
 * z per side), radii along / across / deep (world)] */
const NOSTRIL_AT: V3 = [0.7, 0.25, 0.62]
const NOSTRIL_HEAD: V3 = [0.014, 0.011, 0.014]
const NOSTRIL_TAIL: V3 = [0.02, 0.008, 0.011]
const NOSTRIL_SHADE = { dark: 0.5, depth: 0.01 }

/** Eyes, nostrils and mouth, placed on the plain body field `f`; `carve` cuts them in, `inkAt` and `shadeAt` colour them. */
function face(f: Field, eyeScale: number) {
  const S = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const { p, n } = hitSurface(f, hat(EYE_FROM), hdir([EYE_DIR[0], EYE_DIR[1], EYE_DIR[2] * side]))
    return { p: add(p, n, -EYE_SINK * S), n, up: [0, 1, 0], fwd: norm([1, -0.2, 0]) }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET.out) * S), r: SOCKET.r * S }))

  const up = hdir([0, 1, 0])
  const nostrils: Part[] = []
  for (const side of [1, -1]) {
    const { p, n } = hitSurface(f, hat(NOSE.c), hdir(norm([NOSTRIL_AT[0], NOSTRIL_AT[1], NOSTRIL_AT[2] * side])))
    const along = norm(tangent(add(up, [0, 0, side], 0.8), n))
    const across = cross(n, along)
    nostrils.push(ellipsoid('nostril', add(p, n, 0.002), NOSTRIL_HEAD, 0, [along, across, n]))
    nostrils.push(ellipsoid('nostril', add(add(p, along, 0.018), n, 0.0015), NOSTRIL_TAIL, 0, [along, across, n]))
  }

  // the mouth: one narrow groove from one corner forward along the muzzle's lower side, round under the nose and back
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
  /** the nose pad and its nostrils, the lips and the slit's walls */
  const inkAt = (p: V3) => {
    const depth = Math.max(0, -f(...p))
    // no pad (a goat's nose is haired): only the nostrils, inked dark in a hair-thin ramp
    let nose = 1
    const o = nearest(nostrils, p, 0.02)
    if (o < 0.03) {
      const n0 = o + 0.004 - 1.5 * depth
      if (n0 < 0.002) nose = NOSTRIL_INK + (PAD_INK - NOSTRIL_INK) * smooth(-0.002, 0.002, n0)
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
    if (nearest(nostrils, p, 0.02) > 0.008) return 1
    const k = Math.min(1, Math.max(0, -f(...p) / NOSTRIL_SHADE.depth))
    return 1 - NOSTRIL_SHADE.dark * k * k * (3 - 2 * k)
  }
  const pocketAt = (p: V3) => {
    if (slit(p) >= 0.008) return 0
    const into = -f(...p) / inkReachAt(hlocal(p))
    return smooth(WALL_INK.dark[0] - 0.15, WALL_INK.dark[0], into) * smooth(-0.002, 0.004, tongue(p))
  }
  const nose = hitSurface(f, hat(NOSE.c), hdir([1, 0.1, 0])).p
  return { eyes, nose, mouth: line, carve, inkAt, lineAt, shadeAt, jawShare, pocketAt, mouthC }
}

// ── flaps ───────────────────────────────────────────────────────────────────
const tint = (rgb: Rgb, k: number): Rgb => [rgb[0] * k, rgb[1] * k, rgb[2] * k]
/** the share of sampled flaps kept, per bone (BONES order): a sparse fringe along the back, the throat, the thighs'
 * back edge and the tail; none on the head, ears, jaw or lower legs */
const FLAP_KEEP = [0.06, 0.1, 0, 0, 0, 0.35, 0.02, 0.02, 0.1, 0.1, 0, 0, 0, 0, 0]
/** a flap only where one bone holds this much of the skin (shared skin stretches under a rigid flap) */
const FLAP_DOMINANT = 0.95

function bodyFlaps(body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, avoid: { p: V3; r: number }[]): Flap[][] {
  const toward = norm([-1, -0.35, 0])
  const noFlap = new Set<Region>(['hoof', 'horn', 'hornRing', ...COAT.collar, ...COAT.girth, ...COAT.cuffs])
  const top: V3 = [-NECK_DIR[1], NECK_DIR[0], 0]
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (avoid.some((a) => dist3(...p, a.p) < a.r)) return null
      const r = regionAt(tiles, p)
      const d = mul(p, 1 / CABRA_SIZE)
      if (noFlap.has(r)) return null
      const w = weights(p)
      const b = dominant(w)
      if (w[b]! < FLAP_DOMINANT) return null
      // the neck: only the throat's outline (its underside)
      if (b === NECK_BONE && dot(sub(d, NECK_PTS[0]!), top) > -0.02) return null
      // the belly's underside: none
      if (b === 0 && r === COAT.belly && d[1] < Y(0.8)) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? COAT.colors[r] : null
    },
    (p) => {
      const b = dominant(weights(p))
      if (b === TAIL_BONE) return norm(sub(TAIL.pts[TAIL.pts.length - 1]!, TAIL.pts[0]!))
      if (b === NECK_BONE) return [0, -1, 0]
      return b >= 6 ? [0, -1, 0] : toward
    },
    23,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const b = dominant(weights(f.p))
    // the body: only along the topline (none on the chest's and flanks' outline head-on)
    if (b === 0 && f.n[1] < 0.5) continue
    // the thighs: only their back edge
    if ((b === 8 || b === 9) && f.n[0] > -0.3) continue
    if (b === 0 && f.n[1] > 0.7) {
      if (hash(Math.round(f.p[0] * 991), Math.round(f.p[2] * 991), 3, 11) > 0.5) continue
      f.scale *= 0.55
      f.lift *= 0.3
    } else if (b === TAIL_BONE) {
      f.scale *= 0.6
      f.lift *= 0.4
    }
    out[b]!.push(f)
  }
  return out
}

/**
 * The paper cards: the beard, a tassel hanging from the goatee under the chin (rows down × cards across, each row a
 * little shorter, riding the jaw: loose narrow strands, see the stage's BEARD_LOOK), and the tuft at the tail's tip.
 * Each card's root sits just inside the skin, so it grows out of it; the strands face every way at random, so the
 * tassel reads both side-on and head-on.
 */
function paperCards(f: Field): Flap[][] {
  const out: Flap[][] = BONES.map(() => [])
  const rand = seeded(31)
  const B = LOOK.beard
  const root = add(hitSurface(f, hat([GOATEE.c[0], GOATEE.c[1] + 0.05, 0]), [0, -1, 0.0], 0.4).p, [0, 1, 0], 0.006)
  const down = norm([-0.12, -1, 0])
  const w = 0.021 * (HEAD_K / 0.6)
  // loose strands, not a brush: each strand's root jittered across and fore-and-aft, the rows staggered, each strand
  // hanging at its own angle and length, its face turned at random
  for (let row = 0; row < B.rows; row++)
    for (let i = 0; i < B.across; i++) {
      const a = i - (B.across - 1) / 2 + (rand() - 0.5) * 0.7
      const drop = (row + (i % 2) * 0.45 + rand() * 0.25) * B.step
      const p = add(add(root, [(rand() - 0.5) * 0.024, 0, a * w * 1.15 * (1 - row * 0.1)]), down, drop)
      const turn = (rand() - 0.5) * 2.2
      const n = norm([Math.cos(turn), 0, Math.sin(turn)])
      const dir = norm(add(down, [0.08 * a + (rand() - 0.5) * 0.25, 0, 0.16 * a + (rand() - 0.5) * 0.2]))
      const region = COAT.beard[(row + (i === 1 ? 0 : 1)) % COAT.beard.length]!
      out[JAW_BONE]!.push({ p, n, dir, lift: 0, color: tint(COAT.colors[region], 0.95 + rand() * 0.08), scale: (1 - row * 0.06) * (0.8 + rand() * 0.4) })
    }
  // the tail's tuft: cards fanning up from its tip
  const pts = TAIL.pts.map((p) => [p[0], Y(p[1]), p[2]] as V3)
  const tip = pts[pts.length - 1]!
  const along = norm(sub(tip, pts[pts.length - 2]!))
  for (let i = -1; i <= 1; i++) {
    const p = add(add(tip, along, -0.03), [0, 0, i * 0.014])
    out[TAIL_BONE]!.push({ p, n: TAIL.axis, dir: norm(add(along, [0, 0, i * 0.35])), lift: 0.1, color: tint(COAT.colors[COAT.tailTip], 0.95 + rand() * 0.08), scale: 0.85 })
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Cabra {
  /** the whole body, skinned to BONES; `ink` (nostrils, mouth), `inkLine` (the mouth), `shade` (nostrils) and
   * `planeBias` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  /** the eyes' scale (EyeStyle.scale) */
  eyeScale: number
  flaps: Flap[][]
  cards: Flap[][]
  /** each bone's pivot, rest pose (world) */
  pivots: V3[]
  /** the jaw bone's rest offset from the head bone (slid up by JAW_SHUT) */
  jawRest: V3
  /** how far the tail bone turns to flick the tail fully up (rad) */
  tailFlag: number
  /** the eat clip's twig: the mouth's front at the browse (world) and the head's forward there */
  twig: { at: V3; toward: V3 }
  /** the body's centre, for the hop's pitch */
  centre: V3
  /** the build's scale (CABRA_SIZE): the poses' bob and lift are drawn units */
  size: number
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
  min[1] = Math.max(min[1]!, -0.02)
  min[2] = Math.max(min[2]!, -0.5)
  max[2] = Math.min(max[2]!, 0.5)
  return { min, max }
}

/** the face's tiles prefer the forward plane (the face slopes ~34°, where up and forward tie) from the brow down to
 * the nose (head-local x FACE_SPAN) */
const FACE_BIAS = 0.7
const FACE_SPAN: [number, number, number, number] = [-0.2, -0.08, 0.56, 0.64]
const FACE_SIDE = 0.7
const BELLY_BIAS = 0.3
const NECK_BIAS = 0.25

/** Sets the module's numbers for a shape and a colouring (the builder is synchronous; the stage only reads what the
 * build returns). */
function configure(v: CabraVariant, palette: CabraPalette) {
  LOOK = LOOKS[v]
  COAT = COATS[palette]
  const n0: V3 = [NECK_PTS0[0]![0], Y(NECK_PTS0[0]![1]), 0]
  NECK_PTS = NECK_PTS0.map((p) => add(n0, sub([p[0], Y(p[1]), p[2]], n0), LOOK.neck.len))
  NECK_DIR = norm(sub(NECK_PTS[2]!, NECK_PTS[0]!))
  NECK_LEN = Math.hypot(...sub(NECK_PTS[2]!, NECK_PTS[0]!))
  HEAD_K = LOOK.head
  FACE_F = LOOK.snout
  // the head's centre over the neck's end, further up and forward as it grows (so its back stays on the neck)
  const g = HEAD_K / 0.6
  HEAD_C = add(NECK_PTS[2]!, [0.11 * g, 0.1 * g, 0])
  NOSE_PART = ellipsoid('nose', hat(NOSE.c), hr(NOSE.r), NOSE.k, HEAD_AXES)
  EARS = [earPart(1), earPart(-1)]
  HORNS = [hornPart(1), hornPart(-1)]
  TAIL = TAILS[LOOK.tail]
}

/**
 * The spots and patches, found on the plain field's surface from points inside the parts (so they land on any shape):
 * the Nubian's moon-spot dapples scattered over the flanks, shoulders, rump and neck (off the dorsal line and the
 * belly, a minimum gap apart) and one on each cheek; the pastel coat's big patches, two each side, swapped in colour
 * from one side to the other.
 */
function placeSpots(f: Field): { c: V3; r: number; region: Region }[] {
  const out: { c: V3; r: number; region: Region }[] = []
  const y = (c: V3): V3 => [c[0], Y(c[1]), c[2]]
  if (COAT.dapples) {
    const rand = seeded(7)
    const mid = NECK_PTS[1]!
    const anchors: V3[] = [y(CHEST.c), y(BARREL.c), y(BARREL.c), y(RUMP.c), mid]
    for (let tries = 0; tries < 600 && out.length < 24; tries++) {
      const from = anchors[Math.floor(rand() * anchors.length)]!
      const dir = norm([rand() * 2 - 1, rand() * 1.1 - 0.15, rand() < 0.5 ? 1 : -1])
      const { p } = hitSurface(f, from, dir, 0.6)
      if (p[1] < Y(0.74) || Math.abs(p[2]) < 0.06) continue
      if (out.some((s) => dist3(...p, s.c) < 0.15)) continue
      out.push({ c: p, r: DAPPLE_R * (0.9 + 0.3 * rand()), region: COAT.dapples })
    }
    for (const side of [1, -1]) out.push({ c: hitSurface(f, HEAD_C, hdir([0.3, -0.45, 0.85 * side]), 0.5).p, r: 0.05, region: COAT.dapples })
  }
  if (COAT.patches) {
    const spec: [V3, V3, number, Region][] = [
      [y(RUMP.c), [-0.35, 0.4, 1], 0.17, 'patch1'],
      [y(CHEST.c), [0.15, 0.3, 1], 0.13, 'patch2'],
      [y(RUMP.c), [-0.25, 0.35, -1], 0.15, 'patch2'],
      [y(BARREL.c), [0.05, 0.45, -1], 0.15, 'patch1'],
      [NECK_PTS[1]!, [0.0, 0.2, 1], 0.09, 'patch1'],
    ]
    for (const [c, d, r, region] of spec) out.push({ c: hitSurface(f, c, norm(d), 0.6).p, r, region })
  }
  return out
}

/** Where the eat clip's twig is: the mouth's front carried by the browse's neck and nod (forward kinematics on the
 * pivots, as the skinned mesh moves), and the head's forward there. */
function twigAt(mouth: V3[], pivots: V3[]) {
  const rot = (p: V3, c: V3, a: number): V3 => {
    const x = p[0] - c[0]
    const y = p[1] - c[1]
    return [c[0] + x * Math.cos(a) - y * Math.sin(a), c[1] + x * Math.sin(a) + y * Math.cos(a), p[2]]
  }
  const neck = pivots[NECK_BONE]!
  const head = rot(pivots[HEAD_BONE]!, neck, BROWSE.neck)
  const front = rot(rot(mouth[Math.floor(mouth.length / 2)]!, neck, BROWSE.neck), head, BROWSE.nod)
  const a = HEAD_PITCH + BROWSE.neck + BROWSE.nod
  const toward: V3 = [Math.cos(a), Math.sin(a), 0]
  return { at: add(front, toward, TWIG.ahead), toward }
}

/** `simplify`: null keeps the mesher's full grid (?mesh=full). */
export function buildCabra(variant: CabraVariant, palette: CabraPalette, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Cabra {
  configure(variant, palette)
  const eyeScale = LOOK.eye
  const core = bodyParts()
  const legs = LEGS.map(legPart)
  const tail = tailPart()
  const parts = [...core, ...legs, tail]
  const plain = goatField(core, legs, tail)
  const hornless = goatField(
    core.filter((q) => q.name !== 'hornL' && q.name !== 'hornR'),
    legs,
    tail,
  )
  const hornInfo: PartInfo = { t: 0, a: 0, r: 0 }
  const { eyes, nose, mouth, carve, inkAt, lineAt, shadeAt, jawShare, pocketAt } = face(plain, eyeScale)
  EYE_AT = eyes.map((e) => e.p)
  SPOTS = placeSpots(plain)
  const f = carve(plain)
  // built CABRA_SIZE times the drawn size: the field scaled and meshed in world units, every attribute looked up at the
  // vertex's drawn position (the ink and the mouth's line stay in drawn units, so they grow with the head)
  const S = CABRA_SIZE
  const fw: Field = (x, y, z) => S * f(x / S, y / S, z / S)
  const bd = bounds(parts, 0.03)
  const b = { min: mul(bd.min, S), max: mul(bd.max, S) }
  b.min[1] = Math.max(b.min[1]!, -0.02)
  const body = surfaceNets(fw, b.min, b.max, MESH_H * S)
  const weightsDrawn = skinner(parts, jawShare)
  const weights = (p: V3) => weightsDrawn(mul(p, 1 / S))
  const pos = body.attributes.position as THREE.BufferAttribute
  const nrm = body.attributes.normal as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const shade = new Float32Array(pos.count)
  const bias = new Float32Array(pos.count * 3)
  const lock = new Uint8Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = mul([pos.getX(i), pos.getY(i), pos.getZ(i)], 1 / S)
    ink[i] = inkAt(p)
    inkLine.set(lineAt(p), i * 4)
    let sh = shadeAt(p)
    const locked = sh < 0.999
    // the horns' ridged rings: a soft dark groove every HORN_RIDGE.period along each horn (not locked: the horns'
    // own cells carry it)
    for (const h of HORNS) {
      if (dist3(...p, h.part.bc) > h.part.br + 0.02 || h.part.dist(...p) > 0.006 || hornless(...p) < HORN_OFF * 0.5) continue
      h.part.info(...p, hornInfo)
      const along = hornInfo.t * h.len
      const k = Math.cos((2 * Math.PI * along) / HORN_RIDGE.period)
      if (along > HORN_RIDGE.from) sh = Math.min(sh, 1 - HORN_RIDGE.dark * Math.max(0, k) ** 3 * smooth(0.98, 0.85, hornInfo.t))
    }
    shade[i] = sh
    const w = weightsDrawn(p)
    const hx = hlocal(p)[0]
    const n: V3 = [nrm.getX(i), nrm.getY(i), nrm.getZ(i)]
    const upF = dot(n, HEAD_AXES[1])
    const faceB = FACE_BIAS * (w[HEAD_BONE]! + w[JAW_BONE]!) * smooth(FACE_SPAN[0], FACE_SPAN[1], hx) * (1 - smooth(FACE_SPAN[2], FACE_SPAN[3], hx)) * smooth(-0.35, 0.05, upF)
    bias[i * 3] = faceB
    bias[i * 3 + 2] = FACE_SIDE * faceB + BELLY_BIAS * w[0]! * smooth(Y(0.72), Y(0.66), p[1]) + NECK_BIAS * w[1]!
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
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const tiles = paint(parts, b.min, dims, hornless)
  const avoid = [...eyes.map((e) => ({ p: e.p, r: 0.1 * eyeScale })), { p: nose, r: 0.1 }, ...mouth.map((p) => ({ p, r: 0.04 }))].map((a) => ({ p: mul(a.p, S), r: a.r * S }))
  const flaps = bodyFlaps(body, tiles, flapSettings, weights, avoid)
  const pivots = pivotsNow()
  const twig = twigAt(mouth, pivots)
  const world = (p: V3) => mul(p, S)
  return {
    body: simplify ? simplifyMesh(body, { ...simplify, error: simplify.error * S }, lock) : body,
    tiles,
    eyes: eyes.map((e) => ({ ...e, p: world(e.p) })),
    eyeScale: eyeScale * S,
    flaps,
    cards: paperCards(plain).map((list) => list.map((c) => ({ ...c, p: world(c.p) }))),
    pivots: pivots.map(world),
    jawRest: world(add(sub(pivots[JAW_BONE]!, pivots[HEAD_BONE]!), hdir([0, 1, 0]), JAW_SHUT)),
    tailFlag: 0.5,
    twig: { at: world(twig.at), toward: twig.toward },
    centre: world([-0.05, Y(0.86), 0]),
    size: S,
    mouth: mouth.map(world),
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface CabraPose {
  /** whole-body bob (world) and breath (a tiny swell about the ground); the bound's lift off the ground and pitch
   * (rad, + = nose up) about the body's centre; roll (rad, + = toward the cabra's left) and twist (rad about y) */
  bob: number
  breath: number
  lift: number
  pitch: number
  roll: number
  twist: number
  /** neck raise and head nod (rad, + = up), head turn (+ = toward the cabra's left) */
  neck: number
  nod: number
  headYaw: number
  /** per ear [left, right]: swing back (rad) and droop (rad, + = the tip down / in) */
  earBack: [number, number]
  earDroop: [number, number]
  /** tail: swing to the side, lift back (rad), and the flick (0 … 1: fully up) */
  tailSwing: number
  tailLift: number
  flag: number
  /** per leg FL, FR, BL, BR: hip swing (+ = forward) and knee bend (+ = hoof back; a hind hock flexes with −) */
  hip: [number, number, number, number]
  knee: [number, number, number, number]
  /** the jaw: open (rad) and a sideways grind (rad) */
  jaw: number
  jawSide: number
}

export const FROZEN: CabraPose = {
  bob: 0,
  breath: 1,
  lift: 0,
  pitch: 0,
  roll: 0,
  twist: 0,
  neck: 0,
  nod: 0,
  headYaw: 0,
  earBack: [0, 0],
  earDroop: [0, 0],
  tailSwing: 0,
  tailLift: 0,
  flag: 0,
  hip: [0, 0, 0, 0],
  knee: [0, 0, 0, 0],
  jaw: 0,
  jawSide: 0,
}

/** How much of each motion (1 = as designed, 0 = still) and the rate (× the clip's). */
export interface CabraAmount {
  legs: number
  head: number
  ears: number
  tail: number
  bob: number
  rate: number
}
export const CABRA_AMOUNT: CabraAmount = { legs: 1, head: 1, ears: 1, tail: 1, bob: 1, rate: 1 }

/** The blinks: every 3–4 s at uneven gaps with the odd double blink, over one BLINK_PERIOD (s, repeating); quick down,
 * a little slower up. */
const BLINKS = [2.4, 4.6, 7.6, 7.92, 11.4]
const BLINK_PERIOD = 14.2
const BLINK = { close: 0.07, hold: 0.04, open: 0.13 }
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

/** one stride (s): brisk and light */
const STRIDE = 1.0
/** a lateral-sequence walk (left hind, left fore, right hind, right fore): diagonal pairs a quarter apart */
const LEG_PHASE = [-Math.PI / 2, Math.PI / 2, 0, Math.PI]

/** The walk on the spot: neat, brisk steps (the knees fold on the forward swing), the head nodding with each step,
 * the ears swinging, the tail flicking. */
export function walkPose(t: number, headYaw = 0, a: CabraAmount = CABRA_AMOUNT): CabraPose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  const hip = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.32 : 0.28) * Math.sin(ph + o)) as CabraPose['hip']
  const knee = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 1.05 : -0.75) * Math.max(0, Math.cos(ph + o)) ** 1.5) as CabraPose['knee']
  const slow = Math.sin(2 * Math.PI * 0.21 * t)
  return {
    ...FROZEN,
    bob: -a.bob * 0.01 * (1 - Math.cos(2 * ph)),
    breath: 1 + 0.008 * Math.sin((2 * Math.PI * t) / 3.4),
    roll: -a.bob * 0.018 * Math.sin(ph + Math.PI / 4),
    neck: a.head * (0.03 * Math.sin(2 * ph + 1.1)),
    nod: a.head * 0.08 * Math.sin(2 * ph + 0.3),
    headYaw: headYaw + a.head * 0.06 * Math.sin(ph),
    earBack: [a.ears * (0.1 * Math.sin(ph + 0.4) + 0.06 * slow), a.ears * (0.1 * Math.sin(ph + 2.1) - 0.06 * slow)],
    earDroop: [a.ears * 0.06 * Math.sin(2 * ph - 1.2), a.ears * 0.06 * Math.sin(2 * ph - 0.9)],
    tailSwing: a.tail * 0.15 * Math.sin(ph + 0.9),
    tailLift: a.tail * 0.05 * (1 + Math.sin(2 * ph)),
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
const IDLE = 7.2
/**
 * Chewing the cud: the jaw working in small sideways circles the whole time, the head looking round in small turns,
 * ear flicks (each ear on its own clock) and quick tail flicks.
 */
export function idlePose(t: number, headYaw = 0, a: CabraAmount = CABRA_AMOUNT): CabraPose {
  const u = (t * a.rate) % IDLE
  const looks: [number, number][] = [
    [0, 0.02],
    [0.3, 0.05],
    [0.3, 0.0],
    [-0.25, 0.04],
    [-0.08, 0.06],
  ]
  const hold = IDLE / looks.length
  const i = Math.floor(u / hold)
  const k = Math.min(1, (u - i * hold) / 0.35)
  const ease = k * k * (3 - 2 * k)
  const from = looks[(i + looks.length - 1) % looks.length]!
  const to = looks[i % looks.length]!
  const look = [from[0] + (to[0] - from[0]) * ease, from[1] + (to[1] - from[1]) * ease]
  const breath = Math.sin((2 * Math.PI * t) / 3.4)
  const eL = flick(u, IDLE, 0.22) + flick(u, IDLE, 0.71)
  const eR = flick(u, IDLE, 0.45) + 0.7 * flick(u, IDLE, 0.9)
  const tf = Math.max(flick(u, IDLE, 0.12), flick(u, IDLE, 0.58))
  // the cud: about 1.4 chews a second, the jaw circling (open, across, shut)
  const cp = 2 * Math.PI * 1.4 * u
  return {
    ...FROZEN,
    bob: a.bob * -0.004 * (1 - breath),
    breath: 1 + a.bob * 0.01 * breath,
    neck: a.head * (0.03 + 0.015 * breath + look[1]!),
    nod: a.head * (0.02 + 0.4 * look[1]!),
    headYaw: headYaw + a.head * look[0]!,
    earBack: [a.ears * 0.35 * eL, a.ears * -0.3 * eR],
    earDroop: [a.ears * -0.12 * eL, a.ears * -0.12 * eR],
    tailSwing: a.tail * 0.15 * Math.sin(2 * Math.PI * u * 4) * tf,
    flag: a.tail * tf,
    jaw: a.head * 0.06 * (0.5 - 0.5 * Math.cos(cp)),
    jawSide: a.head * 0.07 * Math.sin(cp - 0.9),
  }
}

/** one browse (s): up to the twig, three bites stripping leaves, back, chewing sideways, a pause */
const EAT = 6.6
/** the browse's reach: the neck raised a little and the nose lifted, so the front of the mouth meets the twig ahead
 * (the twig is placed from forward kinematics on the pivots; see twigAt) */
const BROWSE = { neck: 0.12, nod: 0.3 }
/** the twig's leaves start this far ahead of the mouth's front at the browse (world) */
const TWIG = { ahead: 0.035 }
const JAW_OPEN = { bite: 0.55, chew: 0.14 }

/**
 * Eating: the head reaches up and forward to a leafy twig (–0.8 s), three bites (the jaw open wide, a snap shut, a tug
 * back stripping the leaves), the head comes back (–3.4 s) and chews with a wide sideways grind.
 */
export function eatPose(t: number, headYaw = 0, a: CabraAmount = CABRA_AMOUNT): CabraPose {
  const u = (t * a.rate) % EAT
  const reach = keyed(
    [
      [0, 0],
      [0.8, 1],
      [2.85, 1],
      [3.5, 0],
    ],
    u,
  )
  let bite = 0
  let tug = 0
  for (const at of [0.7, 1.4, 2.1]) {
    const x = u - at
    if (x < 0 || x > 0.68) continue
    bite = Math.max(bite, x < 0.3 ? smooth(0, 0.3, x) : 1 - smooth(0.3, 0.4, x))
    tug = Math.max(tug, smooth(0.36, 0.46, x) * (1 - smooth(0.46, 0.68, x)))
  }
  const chewOn = smooth(3.3, 3.6, u) * (1 - smooth(5.7, 6.0, u))
  const cp = 2 * Math.PI * 1.8 * (u - 3.3)
  const chewOpen = chewOn * (0.5 - 0.5 * Math.cos(cp))
  const grind = chewOn * Math.sin(cp - 0.8)
  const breath = Math.sin((2 * Math.PI * t) / 3.4)
  return {
    ...FROZEN,
    bob: a.bob * -0.004 * (1 - breath),
    breath: 1 + a.bob * 0.01 * breath,
    neck: a.head * (BROWSE.neck * reach - 0.05 * tug),
    nod: a.head * (BROWSE.nod * reach - 0.1 * tug + 0.03 * chewOn),
    headYaw: headYaw * (1 - reach) + a.head * 0.06 * grind,
    earBack: [a.ears * (0.12 * reach + 0.15 * tug), a.ears * (0.12 * reach + 0.2 * tug)],
    earDroop: [a.ears * -0.05 * reach, a.ears * -0.05 * reach],
    tailSwing: a.tail * 0.18 * Math.sin(2 * Math.PI * 1.5 * u) * reach,
    flag: a.tail * 0.3 * tug,
    hip: [a.legs * 0.05 * reach, a.legs * -0.03 * reach, 0, 0],
    jaw: a.head * (JAW_OPEN.bite * bite + JAW_OPEN.chew * chewOpen),
    jawSide: a.head * 0.1 * grind,
  }
}

/** one hop (s): crouch, a stiff-legged spring, a twist sideways in the air with a head shake, landing, a settle */
const HOP = 1.6
/**
 * The goat hop (a kid's pronk): a quick crouch, a spring straight up off all four stiff legs, the body twisting
 * sideways in the air (the hind end kicked round, a roll) while the head shakes, a stiff landing and a short settle;
 * the tail flicked up throughout.
 */
export function hopPose(t: number, headYaw = 0, a: CabraAmount = CABRA_AMOUNT): CabraPose {
  const u = (t * a.rate) % HOP
  const air = u > 0.24 && u < 0.86 ? (u - 0.24) / 0.62 : -1
  const lift = air >= 0 ? 4 * air * (1 - air) * 0.36 : 0
  const crouch = keyed(
    [
      [0, 0],
      [0.16, 1],
      [0.26, 0],
      [0.86, 0],
      [0.94, 0.6],
      [1.15, 0],
    ],
    u,
  )
  // the twist: out and back in the air
  const tw = air >= 0 ? Math.sin(Math.PI * air) : 0
  // the head shake: three quick turns while airborne
  const shake = air >= 0 ? Math.sin(2 * Math.PI * 3 * air) * Math.sin(Math.PI * air) : 0
  // the legs stay nearly straight: only a small tuck and a reach for the landing
  const tuck = air >= 0 ? smooth(0, 0.3, air) * (1 - smooth(0.6, 0.9, air)) : 0
  return {
    ...FROZEN,
    bob: -a.bob * 0.06 * crouch,
    lift: a.legs * lift,
    pitch: a.legs * (0.08 * smooth(0.16, 0.3, u) * (1 - smooth(0.4, 0.8, u)) - 0.06 * smooth(0.7, 0.86, u) * (1 - smooth(0.86, 1.1, u))),
    roll: a.legs * 0.16 * tw,
    twist: a.legs * 0.45 * tw,
    breath: 1,
    neck: a.head * (0.1 - 0.12 * crouch),
    nod: a.head * (0.05 - 0.1 * crouch + 0.05 * tw),
    headYaw: headYaw + a.head * 0.45 * shake,
    earBack: [a.ears * (0.2 + 0.3 * tw), a.ears * (0.2 + 0.3 * tw)],
    earDroop: [a.ears * -0.25 * shake, a.ears * 0.25 * shake],
    tailSwing: a.tail * 0.15 * Math.sin(2 * Math.PI * 5 * u),
    flag: a.tail * keyed(
      [
        [0, 0.3],
        [0.2, 1],
        [1.1, 1],
        [1.6, 0.3],
      ],
      u,
    ),
    hip: [a.legs * (0.12 * tuck - 0.08 * crouch), a.legs * (0.12 * tuck - 0.08 * crouch), a.legs * (-0.1 * tuck + 0.1 * crouch), a.legs * (-0.1 * tuck + 0.1 * crouch)],
    knee: [a.legs * (0.35 * tuck + 0.25 * crouch), a.legs * (0.35 * tuck + 0.25 * crouch), a.legs * (-0.3 * tuck - 0.2 * crouch), a.legs * (-0.3 * tuck - 0.2 * crouch)],
  }
}

/** Sets the rig's bones (in BONES order) to a pose. */
export function applyPose(bones: THREE.Bone[], pose: CabraPose, model: Pick<Cabra, 'jawRest' | 'tailFlag' | 'centre' | 'size'>) {
  const [root, neck, head, earL, earR, tail] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  // pitched about the body's centre (so the hop rocks about its middle, not the ground under the nose)
  const [cx, cy] = model.centre
  const c = Math.cos(pose.pitch)
  const s = Math.sin(pose.pitch)
  root.position.set(cx - (cx * c - cy * s), cy - (cx * s + cy * c) + (pose.bob + pose.lift) * model.size, 0)
  root.rotation.set(pose.roll, pose.twist, pose.pitch, 'YXZ')
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  neck.rotation.set(0, 0, pose.neck)
  head.rotation.set(0, -pose.headYaw, pose.nod, 'YZX')
  // about y swings an ear forward or back, about x tips it out or in
  earL.rotation.set(pose.earDroop[0], -pose.earBack[0], 0)
  earR.rotation.set(-pose.earDroop[1], pose.earBack[1], 0)
  // − about z lifts the tail back and up (the flick: fully up by tailFlag)
  tail.rotation.set(pose.tailSwing, 0, -(pose.tailLift + pose.flag * model.tailFlag))
  for (let i = 0; i < 4; i++) {
    bones[6 + i]!.rotation.set(0, 0, pose.hip[i]!)
    bones[10 + i]!.rotation.set(0, 0, -pose.knee[i]!)
  }
  bones[JAW_BONE]!.position.set(...model.jawRest)
  bones[JAW_BONE]!.rotation.set(0, pose.jawSide, -pose.jaw, 'YZX')
}
