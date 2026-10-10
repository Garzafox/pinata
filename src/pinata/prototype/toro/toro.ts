// PROTOTYPE — el toro, the vaca's bull, built procedurally once, standing, then posed by bones. A copy of the vaca
// (../vaca/vaca.ts) reshaped into a bull: its slit mouth, jaw, graze, bare horns, build scale and simplifier are the
// vaca's recipes; the shape is the bull's.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a deep, short barrel heavier in front than behind (a wedge
//             from the side and from above: a big chest and brisket, a tucked-up flank, a narrower, leaner rump), the
//             morrillo (a hump of muscle on top of the neck rising above the withers, so the topline climbs from the
//             back to the poll), a short neck as thick as the head is wide carried nearly level, a dewlap hanging in a
//             soft fold from the throat to the brisket, a masculine head in front of the chest (a broad flat poll, a
//             short straight face, a deep square jaw, a broad muzzle with a big nose pad, soft brow rolls over small
//             deep-set eyes, a curly forelock dome between the horns), horns leaving the poll's top corners out
//             sideways and curving up and forward (a lyre head-on), cupped ears under them, four stout legs on cloven
//             hooves and a tail from a high tailhead to the hock. No udder, no genitals: it's a toy.
//             Toro space: +x forward (muzzle), +y up (the ground is y = 0), +z the toro's left.
//   shape   — the torito de fiesta (the user's pick from round 1): the fighting bull's build with a tall morrillo
//             hump, wide sweeping horns and crepe streamers off the hump's crest and the tail.
//   variant — the colours, three kept variants of the one shape: negro (blue-charcoal, the divisa rosette), colorado
//             (terracotta, the brass nose ring), alebrije (cobalt, papel-picado bands, banded horns; the default).
//             Every marking is placed relative to the parts (tile rows, a part's own axis), so each is painted on
//             purpose.
//   regions — a 3D grid of regions painted per part; ../paper/tileMaterial.ts lays paper tiles over it, one region per
//             tile. Hooves and horns stay bare.
//   skin    — 15 bones (root, neck, head, both ears, tail, an upper and a lower bone per leg, the jaw), weighted by
//             nearness to each group of parts; the jaw takes what lies under the mouth's slit, so the lips part.
//   flaps   — sparse outline flaps where one bone holds ≥ 95 % of the skin, plus fixed paper cards (the
//             forelock's curls) and ribbons (the divisa's rosette, the crepe streamers, the streamer switch).
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps, seeded } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/**
 * The toro is drawn in the vaca's units (withers ≈ 1.0) and built this much bigger: withers ≈ 1.1× the vaca's (1.5)
 * and the hump's top ≈ 1.2× its withers. Only the field is scaled; the mesher's cells, the tiles, the region cells and
 * the flaps stay the fox's size in world units, so a bigger animal gets more tiles, never bigger ones.
 */
export const TORO_SCALE = 1.65
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell (world). */
export const VOX = 0.0227
/** Mesher cell: the burro's 0.011 in drawn units (as the vaca's). */
const MESH_H = 0.011 * TORO_SCALE
/** The body's simplification (the vaca's, a touch looser for the bigger build): about half a mesher cell, the normals weighed 3. */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.0115, weights: { normal: 3, planeBias: 4 } }
/** Vertices this close to an ink feature keep the fine mesh's spacing. */
const INK_KEEP = 0.03

/** The kept variants: the one shape in three palettes. */
export const VARIANTS = ['negro', 'colorado', 'alebrije'] as const
export type ToroVariant = (typeof VARIANTS)[number]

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
 * The legs' length per shape (the vaca's warp): heights between `from` and `to` (drawn) are stretched or squeezed
 * smoothly so everything above stands `by` higher (B's toy: lower, on shorter legs). Only the field is warped; every
 * lookup maps a built point back to the drawn numbers (toDrawn) and every export maps a drawn point up (toWorld).
 */
const LEG_STRETCH = { from: 0.12, to: 0.42, by: 0 }
const liftY = (y: number) => y + LEG_STRETCH.by * smooth(LEG_STRETCH.from, LEG_STRETCH.to, y)
const dropY = (Y: number) => {
  if (Y <= LEG_STRETCH.from) return Y
  if (Y >= LEG_STRETCH.to + LEG_STRETCH.by) return Y - LEG_STRETCH.by
  let lo = LEG_STRETCH.from
  let hi = LEG_STRETCH.to
  for (let i = 0; i < 26; i++) {
    const m = (lo + hi) / 2
    if (liftY(m) < Y) lo = m
    else hi = m
  }
  return (lo + hi) / 2
}
const toWorld = (p: V3): V3 => [p[0] * TORO_SCALE, liftY(p[1]) * TORO_SCALE, p[2] * TORO_SCALE]
const toDrawn = (w: V3): V3 => [w[0] / TORO_SCALE, dropY(w[1] / TORO_SCALE), w[2] / TORO_SCALE]

/** A box with rounded edges (radius r round a core box of half-extents b), stretched `sz` times side to side. */
function roundBox(name: string, c: V3, b: V3, r: number, k: number, sz = 1): Part {
  return {
    name,
    k,
    bc: c,
    br: (Math.hypot(...b) + r) * sz,
    dist(x, y, z) {
      const qx = Math.abs(x - c[0]) - b[0]
      const qy = Math.abs(y - c[1]) - b[1]
      const qz = Math.abs(z - c[2]) / sz - b[2]
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r
    },
    info(x, y, z, out) {
      out.t = ((x - c[0]) / (b[0] + r) + 1) / 2
      out.a = Math.atan2(z - c[2], y - c[1])
      out.r = Math.hypot(y - c[1], z - c[2])
    },
  }
}

/** A superellipsoid (the vaca's rump): `n` squares its side profile, `m` its section across. */
function superEllipsoid(name: string, c: V3, r: V3, n: number, m: number, k: number): Part {
  return {
    name,
    k,
    bc: c,
    br: Math.hypot(...r),
    dist(x, y, z) {
      const q = [(x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]].map(Math.abs) as V3
      const A = q[0] ** n + q[1] ** n
      const F = (A ** (m / n) + q[2] ** m) ** (1 / m)
      if (F < 1e-9 || A < 1e-12) return F - 1
      const a = F ** (1 - m) * A ** (m / n - 1)
      const g = Math.hypot((a * q[0] ** (n - 1)) / r[0], (a * q[1] ** (n - 1)) / r[1], (F ** (1 - m) * q[2] ** (m - 1)) / r[2])
      return (F - 1) / g
    },
    info(x, y, z, out) {
      out.t = ((x - c[0]) / r[0] + 1) / 2
      out.a = Math.atan2(z - c[2], y - c[1])
      out.r = Math.hypot(y - c[1], z - c[2])
    },
  }
}

// ── the shapes ──────────────────────────────────────────────────────────────
type N2 = [number, number]
type N3 = [number, number, number]
interface Blob {
  c: V3
  r: V3
}
/** The shape's numbers (drawn units, the vaca's: withers ≈ 1.0). */
interface ShapeSpec {
  /** the legs' length change (see LEG_STRETCH) and girth (× the vaca's radii) */
  legBy: number
  legR: number
  legX: { F: number; B: number }
  legZ: { F: number; B: number }
  /** the barrel: a deep rounded box (see roundBox) */
  barrel: { c: V3; b: V3; r: number; sz: number }
  /** the rump: narrower and leaner than the chest */
  rump: Blob
  /** the belly (forward: the flank tucks up behind it), the brisket, the chest's front mass, the points of the
   * shoulder (z per side) */
  belly: Blob
  breast: Blob
  chest: Blob
  shoulder: Blob
  /** the morrillo: the hump of muscle on top of the neck, over the shoulders */
  hump: Blob
  /** the crest along the neck's top from the hump to the poll [x, y, r] */
  crest: N3[]
  /** the neck's spine [x, y, r]: short, thick, nearly level */
  neck: N3[]
  /** the dewlap: a soft fold from the throat to the brisket (centre, radii, its long axis) */
  dewlap: { c: N2; r: V3; along: N2 }
  /** the head: the atlas (its pivot), the cranium's centre, its pitch (rad, + = muzzle up), its size */
  poll: N2
  head: N2
  pitch: number
  headK: number
  /** the forelock's dome (head-local radii) and its curls (cards) */
  forelock: V3
  curls: number
  /** the horns: [offset from the root (drawn, z per side), radius], and their root (head-local) */
  horn: [V3, number][]
  hornRoot: V3
  /** the ears' length (× the features' scale) */
  earLen: number
  /** the brow rolls' size (× BROW): a male's heavy brow, softer on the toy */
  brow: number
  /** the collar's plane: [cx, cy, dirx, diry] (drawn), across the neck in front of the hump */
  collar: [number, number, number, number]
  /** the tail's centre line (drawn) */
  tail: V3[]
  /** the graze: [neck, nod] (rad), and the grass tuft [x, h] (drawn) */
  graze: N2
  grass: N2
}

/** The torito de fiesta: the fighting bull's build (a deep short barrel, a lean rear), a tall morrillo, wide sweeping
 * horns (span ≈ 1.9× the poll). */
const SH: ShapeSpec = {
  legBy: 0.05,
  legR: 1.12,
  legX: { F: 0.4, B: -0.39 },
  legZ: { F: 0.225, B: 0.185 },
  barrel: { c: [0.02, 0.77, 0], b: [0.31, 0.05, 0.04], r: 0.2, sz: 1.26 },
  rump: { c: [-0.38, 0.77, 0], r: [0.26, 0.24, 0.245] },
  belly: { c: [0.05, 0.68, 0], r: [0.38, 0.21, 0.33] },
  breast: { c: [0.45, 0.63, 0], r: [0.2, 0.23, 0.3] },
  chest: { c: [0.3, 0.8, 0], r: [0.34, 0.27, 0.355] },
  shoulder: { c: [0.5, 0.8, 0.21], r: [0.13, 0.15, 0.1] },
  hump: { c: [0.42, 1.0, 0], r: [0.31, 0.19, 0.21] },
  crest: [
    [0.56, 1.06, 0.1],
    [0.74, 1.02, 0.085],
    [0.88, 0.97, 0.065],
  ],
  neck: [
    [0.42, 0.86, 0.31],
    [0.66, 0.89, 0.26],
    [0.9, 0.9, 0.2],
  ],
  dewlap: { c: [0.73, 0.6], r: [0.24, 0.07, 0.11], along: [-0.82, -0.57] },
  poll: [0.95, 1.01],
  head: [1.07, 0.95],
  pitch: -0.95,
  headK: 0.92,
  forelock: [0.13, 0.09, 0.15],
  curls: 16,
  horn: [
    [[0, 0, 0], 0.058],
    [[0.0, 0.006, 0.095], 0.054],
    [[0.02, 0.024, 0.19], 0.046],
    [[0.065, 0.065, 0.265], 0.037],
    [[0.135, 0.12, 0.3], 0.028],
    [[0.215, 0.165, 0.295], 0.019],
    [[0.26, 0.188, 0.275], 0.011],
  ],
  hornRoot: [-0.075, 0.095, 0.2],
  earLen: 0.27,
  brow: 1,
  collar: [0.77, 0.88, 0.9, 0.38],
  tail: [
    [-0.56, 0.93, 0],
    [-0.62, 0.925, 0],
    [-0.66, 0.885, 0],
    [-0.675, 0.78, 0],
    [-0.68, 0.6, 0],
    [-0.68, 0.42, 0],
    [-0.68, 0.34, 0],
  ],
  graze: [-0.55, 0.55],
  grass: [1.2, 0.3],
}

// ── shape state (set per build by applyShape) ─────────────────────────────────
let HEAD_C: V3 = [1, 0.94, 0]
let HEAD_PITCH = -0.95
let HEAD_K = 0.78
/** the features' scale (eyes, ears, lips), with the head */
let FEAT = 0.84
let HC = Math.cos(HEAD_PITCH)
let HS = Math.sin(HEAD_PITCH)
/** how much shorter the face is past the eyes (head-local x past FACE_X0): a bull's short straight face */
const FACE_F = 0.95
const FACE_X0 = 0.05
/** head-local (x forward along the face, y up off the face, z left) → toro space */
const hdir = (l: V3): V3 => [l[0] * HC - l[1] * HS, l[0] * HS + l[1] * HC, l[2]]
const hat = (l: V3): V3 => add(HEAD_C, hdir([l[0] > FACE_X0 ? FACE_X0 + (l[0] - FACE_X0) * FACE_F : l[0], l[1], l[2]]), HEAD_K)
const hr = (r: V3): V3 => mul(r, HEAD_K)
/** toro space → head-local */
const hlocal = (p: V3): V3 => {
  const q = mul(sub(p, HEAD_C), 1 / HEAD_K)
  const x = q[0] * HC + q[1] * HS
  return [x > FACE_X0 ? FACE_X0 + (x - FACE_X0) / FACE_F : x, -q[0] * HS + q[1] * HC, q[2]]
}
let HEAD_AXES: [V3, V3, V3] = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]
/** the face from under the eyes to the nose pad: shorter than the vaca's (0.1), a bull's short straight face */
const SNOUT = 0.06
/** the nose pad: wide and deep, broader than the vaca's (a bull's broad muzzle) */
const MUZZLE_END: V3 = [0.4 + SNOUT, -0.04, 0]
const MUZZLE_R: V3 = [0.13, 0.165, 0.215]
const FLARE = { c: [0.425 + SNOUT, 0.0, 0] as V3, r: [0.085, 0.1, 0.235] as V3 }
/** the face tube squeezed side to side (less than the vaca's: a broad face) */
const FACE_SQUEEZE = 0.74
const JAW_SQUEEZE = 0.96
/** the jowls: big and low, a deep square jaw */
const JOWL = { c: [-0.08, -0.2, 0] as V3, r: [0.2, 0.2, 0.135] as V3, k: 0.1 }
/** the cheeks (the masseters), one per side under and behind the eye */
const CHEEK = { c: [0.05, -0.11, 0.16] as V3, r: [0.16, 0.13, 0.11] as V3, k: 0.08 }
const MUZZLE_FILL = { c: [0.27 + SNOUT * 0.6, -0.05, 0.085] as V3, r: [0.14, 0.11, 0.105] as V3, k: 0.08 }
/** the lower jaw: deep, nearly as wide as the face */
const JAW_TUBE: [number, number, number][] = [
  [0.02, -0.15, 0.13],
  [0.38 + SNOUT, -0.16, 0.105],
]
const JAW_K = 0.12
const CHIN = { c: [0.43 + SNOUT, -0.21, 0] as V3, r: [0.1, 0.06, 0.1] as V3, k: 0.06 }
/** the nose pad's colour: within `pad` of the pad's parts; the light muzzle ring (the bocinero) round it within
 * `ring` more (and the chin) */
const MASK = { pad: 0.02, ring: 0.042 }
const LIPS = { c: [0.43 + SNOUT, -0.17, 0] as V3, r: [0.085, 0.035, 0.12] as V3 }
let MUZZLE = ellipsoid('muzzleEnd', hat(MUZZLE_END), hr(MUZZLE_R), 0.095, HEAD_AXES)
let MUZZLE_FLARE = ellipsoid('muzzleEnd', hat(FLARE.c), hr(FLARE.r), 0.08, HEAD_AXES)
let LIPS_MASK = ellipsoid('lips', hat(LIPS.c), hr(LIPS.r), 0, HEAD_AXES)
let PAD_CENTRE = ellipsoid('padCentre', hat([0.47 + SNOUT, -0.01, 0]), hr([0.075, 0.085, 0.115]), 0, HEAD_AXES)
const padDist = (p: V3) => Math.min(MUZZLE.dist(...p), MUZZLE_FLARE.dist(...p), LIPS_MASK.dist(...p))
/** the nose pad's own colour: the pad and its flare only (the lips and chin take the light ring's, a bull's pale
 * lips under a dark or pink nose; a pink pad down over the lips read as a pig's snout disc) */
const inMask = (name: string, p: V3, jit: number) =>
  hlocal(p)[0] + jit * 0.6 > PAD_FRONT && ((name === 'muzzleEnd' && LIPS_MASK.dist(...p) > 0.01) || Math.min(MUZZLE.dist(...p), MUZZLE_FLARE.dist(...p)) + jit * 0.5 < MASK.pad)
/** only the pad's front plate (head-local x past this) is the nose's colour: its top and sides take the muzzle's, so
 * the pad reads as a bovine's nose plate rather than a whole pink disc (a pig's) */
const PAD_FRONT = 0.43 + SNOUT

/** leg keys, and each leg's hip → … → pastern (left legs at +z) */
const LEGS = ['FL', 'FR', 'BL', 'BR'] as const
type LegKey = (typeof LEGS)[number]
const legSide = (k: LegKey) => (k === 'FL' || k === 'BL' ? 1 : -1)
const KNEE_I = 3
const FETLOCK_I = 5
/** [x offset, y, radius] (the vaca's legs; radii × the shape's legR) */
const LEG_SHAPE: Record<'F' | 'B', [number, number, number][]> = {
  F: [
    [0, 0.62, 0.13],
    [0.005, 0.53, 0.115],
    [0.008, 0.43, 0.1],
    [0.01, 0.29, 0.068],
    [0.012, 0.19, 0.058],
    [0.016, 0.115, 0.064],
    [0.022, 0.09, 0.062],
  ],
  B: [
    [0, 0.7, 0.13],
    [-0.04, 0.52, 0.108],
    [-0.1, 0.41, 0.076],
    [-0.178, 0.31, 0.05],
    [-0.13, 0.2, 0.047],
    [-0.09, 0.115, 0.058],
    [-0.08, 0.09, 0.062],
  ],
}
const legPts = (k: LegKey): V3[] => LEG_SHAPE[k[0] as 'F' | 'B'].map(([dx, y]): V3 => [SH.legX[k[0] as 'F' | 'B'] + dx, y, SH.legZ[k[0] as 'F' | 'B'] * legSide(k)])
const legR = (k: LegKey) => LEG_SHAPE[k[0] as 'F' | 'B'].map(([, , r]) => r * SH.legR)
const JOINT: Record<'F' | 'B', { at: V3; r: V3; k: number }> = {
  F: { at: [0.016, 0.006, 0], r: [0.078, 0.08, 0.082], k: 0.04 },
  B: { at: [-0.03, 0.022, 0], r: [0.03, 0.05, 0.024], k: 0.022 },
}
const FETLOCK = { r: [0.07, 0.05, 0.06] as V3, k: 0.03 }
/** the hind leg's thigh down to the stifle (offset from the hip, z outward, radii): leaner than the vaca's */
const THIGH = { at: [-0.06, -0.07, -0.01] as V3, r: [0.155, 0.17, 0.095] as V3, k: 0.08 }
const STIFLE = { at: [0.07, -0.19, 0.04] as V3, r: [0.075, 0.09, 0.075] as V3, k: 0.07 }
const HOOF = { top: 0.088, rTop: 0.068, rSole: 0.08, toe: 0.02 }
const CLEFT = { w: 0.011, flare: 0.12, back: -0.015, top: 0.078, k: 0.005 }
const CLEFT_SHADE = { dark: 0.55, w: 0.03 }
/** legs unioned with each other this softly (no webs), then blended onto the body */
const LEG_UNION_K = 0.008
const LEG_K = 0.07

/** the ears: broad leaves out sideways under the horns, a little back and down, cupped (the vaca's, a bit smaller) */
const EAR_R: [number, number][] = [
  [0, 0.04],
  [0.2, 0.05],
  [0.42, 0.082],
  [0.66, 0.086],
  [0.85, 0.068],
  [1, 0.03],
]
const EAR_FLAT = 0.62
const EAR_CUP = { r: 0.62, depth: 0.62 }
const EAR_CUP_SHADE = { dark: 0.3, depth: 0.03 }
const EAR_PINK = { margin: 0.003, near: 0.012 }
const inHollow = (e: { solid: Part; cup: Part }, p: V3) => {
  const c = e.cup.dist(...p)
  return c < EAR_PINK.near && c + e.solid.dist(...p) < -EAR_PINK.margin
}
const EAR_HOLLOW_BIAS = 0.7
/** the ears' root (head-local, z per side), below and behind the horns' roots, and their direction [x, y] */
const EAR_BASE: V3 = [-0.13, -0.02, 0.165]
const EAR_DIR: N2 = [-0.9, -0.36]

/** the horns blend only at the root; only what stands this far off the skull is painted as horn (the fillet keeps the
 * poll's paper: the carnero's pitfall) */
const HORN_K = 0.014
const HORN_OFF = 0.04
/** along the horn (0 root … 1 tip): the dark tip from `tip`, a painted band (alebrije) over `band`, and the baked
 * darkening toward the point */
const HORN_PAINT = { tip: 0.76, band: [0.56, 0.7] as N2, dark: 0.35, from: 0.6, to: 0.98 }

const TAIL_R = [0.024, 0.021, 0.018, 0.016, 0.015, 0.015, 0.015]
const TAIL_K = 0.014

/** the soft brow roll over each eye: centred `up` over the eye's centre and `out` along its normal, radii across, up
 * and out (× the eye's scale), blended `k` */
const BROW = { up: 0.062, out: 0.008, r: [0.09, 0.034, 0.034] as V3, k: 0.03, lift: 0.35 }

/** bone pivots */
let NECK_PIVOT: V3 = [0.42, 0.88, 0]

/** the cup's depth along the ear (0 root … 1 tip) */
const earCupEnv = (u: number) => smooth(0.12, 0.35, u) * (1 - smooth(0.78, 0.97, u))

interface Ear {
  part: Part
  solid: Part
  cup: Part
  base: V3
  dir: V3
}

/** One ear: a cone chain out sideways, a little back and down, flattened front to back, its face cupped. */
function earPart(side: 1 | -1): Ear {
  const base = hat([EAR_BASE[0], EAR_BASE[1], EAR_BASE[2] * side])
  const d = norm([EAR_DIR[0], EAR_DIR[1], side])
  const fv = norm(tangent([1, 0.12, 0], d))
  const n = 10
  const len = SH.earLen * FEAT
  const pts: V3[] = []
  const radii: number[] = []
  for (let s = 0; s <= n; s++) {
    const u = s / n
    pts.push(add(add(base, d, len * u), [0, -0.03 * FEAT * u * u, 0]))
    radii.push(lerpTable(EAR_R, u) * FEAT)
  }
  const solid = squashed(tube(side === 1 ? 'earL' : 'earR', pts, radii, 0.05, fv), base, fv, EAR_FLAT)
  const cupR = radii.map((R) => R * EAR_CUP.r)
  const cupPts = pts.map((p, s): V3 => add(p, fv, radii[s]! * EAR_FLAT + cupR[s]! - radii[s]! * EAR_CUP.depth * earCupEnv(s / n)))
  const cup = tube('cup', cupPts, cupR, 0)
  return { part: { ...solid, dist: (x, y, z) => -smin(-solid.dist(x, y, z), cup.dist(x, y, z), 0.014) }, solid, cup, base, dir: d }
}

let EARS = [earPart(1), earPart(-1)] as const

/** One horn: a tapering tube out of the poll's top corner, out sideways, then up and forward. */
function hornPart(side: 1 | -1): Part {
  const root = hat([SH.hornRoot[0], SH.hornRoot[1], SH.hornRoot[2] * side])
  const pts = SH.horn.map(([o]) => add(root, [o[0], o[1], o[2] * side]))
  return tube(side === 1 ? 'hornL' : 'hornR', pts, SH.horn.map(([, r]) => r), HORN_K)
}

/** A leg: the tapered tube with its knee (hock), the hind leg's thigh and stifle, the hoof (sole cut flat, cleft). */
function legPart(k: LegKey): Part {
  const pts = legPts(k)
  const leg = tube(`leg${k}`, pts, legR(k), LEG_K)
  const j = JOINT[k[0] as 'F' | 'B']
  const g = SH.legR
  const knee = ellipsoid('knee', add(pts[KNEE_I]!, j.at), mul(j.r, g), 0)
  const hind = k[0] === 'B'
  const side = legSide(k)
  const thigh = hind ? ellipsoid('thigh', add(pts[0]!, [THIGH.at[0], THIGH.at[1], THIGH.at[2] * side]), THIGH.r, 0) : null
  const stifle = hind ? ellipsoid('stifle', add(pts[0]!, [STIFLE.at[0], STIFLE.at[1], STIFLE.at[2] * side]), STIFLE.r, 0) : null
  const fetlock = ellipsoid('fetlock', pts[FETLOCK_I]!, mul(FETLOCK.r, g), 0)
  const [x, , z] = pts[pts.length - 1]!
  const hg = 1 + (g - 1) * 0.6
  const hoof = tube('hoof', [[x + HOOF.toe, 0.03, z], [x, HOOF.top, z]], [HOOF.rSole * hg, HOOF.rTop * hg], 0)
  return {
    ...leg,
    br: leg.br + 0.12,
    dist: (px, py, pz) => {
      let d = smin(leg.dist(px, py, pz), knee.dist(px, py, pz), j.k)
      if (thigh) d = smin(d, thigh.dist(px, py, pz), THIGH.k)
      if (stifle) d = smin(d, stifle.dist(px, py, pz), STIFLE.k)
      d = smin(d, fetlock.dist(px, py, pz), FETLOCK.k)
      d = smin(d, hoof.dist(px, py, pz), 0.025)
      if (py < CLEFT.top + 0.02 && px > x + CLEFT.back - 0.02) {
        const slot = Math.max(Math.abs(pz - z) - CLEFT.w - CLEFT.flare * Math.max(0, px - x - 0.04), x + CLEFT.back - px, py - CLEFT.top)
        d = -smin(-d, slot, CLEFT.k)
      }
      return -smin(-d, py, 0.01)
    },
  }
}

/** Everything but the legs, the tail and the brows. */
function bodyParts(): Part[] {
  const parts: Part[] = []
  const b = SH.barrel
  parts.push(roundBox('barrel', b.c, b.b, b.r, 0, b.sz))
  parts.push(superEllipsoid('rump', SH.rump.c, SH.rump.r, 4, 2, 0.07))
  parts.push(ellipsoid('belly', SH.belly.c, SH.belly.r, 0.13))
  // the front end heavier than the rear: a big chest mass, wider than the hips, and a deep brisket under it
  parts.push(ellipsoid('chest', SH.chest.c, SH.chest.r, 0.12))
  parts.push(ellipsoid('breast', SH.breast.c, SH.breast.r, 0.1))
  const hook = { c: [SH.rump.c[0] + 0.04, 0.915, SH.rump.r[2] * 0.68] as V3, r: [0.09, 0.05, 0.075] as V3 }
  const pin = { c: [SH.rump.c[0] - 0.2, 0.915, SH.rump.r[2] * 0.42] as V3, r: [0.07, 0.05, 0.06] as V3 }
  for (const side of [1, -1]) {
    parts.push(ellipsoid('hook', [hook.c[0], hook.c[1], hook.c[2] * side], hook.r, 0.12))
    parts.push(ellipsoid('pin', [pin.c[0], pin.c[1], pin.c[2] * side], pin.r, 0.07))
    parts.push(ellipsoid('chest', [SH.shoulder.c[0], SH.shoulder.c[1], SH.shoulder.c[2] * side], SH.shoulder.r, 0.08))
  }
  // the morrillo over the shoulders, the thick neck and its crest running on to the poll
  parts.push(ellipsoid('hump', SH.hump.c, SH.hump.r, 0.12))
  parts.push(tube('neck', SH.neck.map(([x, y]) => [x, y, 0] as V3), SH.neck.map(([, , r]) => r), 0.12))
  parts.push(tube('crest', SH.crest.map(([x, y]) => [x, y, 0] as V3), SH.crest.map(([, , r]) => r), 0.1))
  const along = norm([SH.dewlap.along[0], SH.dewlap.along[1], 0])
  parts.push(ellipsoid('dewlap', [SH.dewlap.c[0], SH.dewlap.c[1], 0], SH.dewlap.r, 0.1, [along, [-along[1], along[0], 0], [0, 0, 1]]))
  // the throat: a soft fill under the back of the jaw into the dewlap's top
  parts.push(ellipsoid('dewlap', add(hat([-0.02, -0.3, 0]), [-0.04, 0, 0]), hr([0.14, 0.09, 0.12]), 0.1, HEAD_AXES))
  // the head: a broad cranium, the wide flat poll (the head's widest part), the forelock's dome between the horns
  parts.push(ellipsoid('cranium', HEAD_C, hr([0.19, 0.145, 0.2]), 0.14, HEAD_AXES))
  parts.push(ellipsoid('poll', hat([-0.055, 0.095, 0]), hr([0.12, 0.07, 0.27]), 0.05, HEAD_AXES))
  parts.push(ellipsoid('forelock', hat([-0.04, 0.15, 0]), hr(SH.forelock), 0.05, HEAD_AXES))
  parts.push(ellipsoid('jowl', hat(JOWL.c), hr(JOWL.r), JOWL.k, HEAD_AXES))
  for (const side of [1, -1]) parts.push(ellipsoid('jowl', hat([CHEEK.c[0], CHEEK.c[1], CHEEK.c[2] * side]), hr(CHEEK.r), CHEEK.k, HEAD_AXES))
  const faceTube = tube('face', [hat([0.06, 0.0, 0]), hat([0.3 + SNOUT, -0.015, 0])], [0.15 * HEAD_K * 0.85, 0.11 * HEAD_K * 0.85], 0.07, hdir([0, 1, 0]))
  parts.push(squashed(faceTube, HEAD_C, [0, 0, 1], FACE_SQUEEZE))
  for (const side of [1, -1]) parts.push(ellipsoid('face', hat([MUZZLE_FILL.c[0], MUZZLE_FILL.c[1], MUZZLE_FILL.c[2] * side]), hr(MUZZLE_FILL.r), MUZZLE_FILL.k, HEAD_AXES))
  parts.push(MUZZLE, MUZZLE_FLARE)
  const jaw = tube('chin', JAW_TUBE.map(([x, y]) => hat([x, y, 0])), JAW_TUBE.map(([, , r], i) => r * HEAD_K * (i === 0 ? 0.85 : 1)), JAW_K, hdir([0, 1, 0]))
  parts.push(squashed(jaw, HEAD_C, [0, 0, 1], JAW_SQUEEZE))
  parts.push(ellipsoid('chin', hat(CHIN.c), hr(CHIN.r), CHIN.k, HEAD_AXES))
  parts.push(hornPart(1), hornPart(-1))
  for (const e of EARS) parts.push(e.part)
  return parts
}

/** The brow rolls: one over each eye, laid along the head's side above where the eye sits on `f` (the field without
 * them), so the eyes sit deep under a soft roll (the venado buck's lesson: a male's small eyes under a brow). */
function browParts(f: Field, eyeScale: number): Part[] {
  return ([1, -1] as const).map((side) => {
    const { p, n } = hitSurface(f, hat(EYE_FROM), hdir([EYE_DIR[0], EYE_DIR[1], EYE_DIR[2] * side]))
    const u0 = norm(tangent([0.25, 1, 0], n))
    // (its front end, toward the nose, raised a little: level across the eye it read as a frown, an angry V)
    const across = norm(add(cross(u0, n), u0, BROW.lift))
    const u = norm(cross(n, across))
    const c = add(add(p, u, BROW.up * eyeScale), n, BROW.out * eyeScale * SH.brow)
    return ellipsoid('brow', c, mul(BROW.r, eyeScale * (0.5 + 0.5 * SH.brow)), BROW.k, [across, u, n])
  })
}

const tailPart = () => tube('tail', SH.tail, TAIL_R, TAIL_K)

/** The body's field: the body parts blended in order, the legs unioned with each other, then blended on, then the
 * tail (a little). */
function toroField(body: Part[], legs: Part[], tail: Part): Field {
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
export const REGIONS = ['body', 'belly', 'light', 'nose', 'noseDeep', 'inner', 'band1', 'band2', 'band3', 'hoof', 'horn', 'hornTip', 'hornBand'] as const
export type Region = (typeof REGIONS)[number]
/** regions without paper (plain colour) */
export const BARE_REGIONS: Region[] = ['hoof', 'horn', 'hornTip', 'hornBand']

/** One palette: the colours, which bands go where, and its paper extras. */
export interface PaletteSpec {
  colors: Record<Region, Rgb>
  /** the collar's bands, front to back; the fetlock cuffs' bands, top to bottom; the girth's (or none) */
  collar: Region[]
  cuffs: Region[]
  girth: Region[] | null
  /** a zig-zag on the collar's and girth's edges (fraction of a band; papel picado), 0 for clean rings */
  zig: number
  /** a band painted round each horn near its tip */
  hornBand: boolean
  /** the divisa: a rosette of two paper ribbons on the hump (negro), its colours */
  divisa: [Rgb, Rgb] | null
  /** a brass ring through the nose (colorado) */
  ring: boolean
  /** the streamers' colours (the hump's and the tail's) */
  streamers: Region[]
}

const FUCHSIA: Rgb = [0xee, 0x2a, 0x8a]
const MARIGOLD: Rgb = [0xf7, 0xa6, 0x1b]
export const PALETTES: Record<ToroVariant, PaletteSpec> = {
  // negro: a deep blue-charcoal (never pure black, so the relief reads), a grey-cream muzzle ring (the bocinero),
  // slate belly shading, fuchsia and marigold bands, the divisa's red and green
  negro: {
    colors: {
      body: [0x2f, 0x35, 0x4a],
      belly: [0x55, 0x5c, 0x74],
      light: [0xd9, 0xd3, 0xc3],
      nose: [0x4a, 0x3e, 0x4c],
      noseDeep: [0x38, 0x2e, 0x3a],
      inner: [0x9a, 0x76, 0x88],
      band1: FUCHSIA,
      band2: MARIGOLD,
      band3: FUCHSIA,
      hoof: [0x26, 0x22, 0x28],
      horn: [0xee, 0xe2, 0xc6],
      hornTip: [0x3e, 0x34, 0x30],
      hornBand: [0xee, 0xe2, 0xc6],
    },
    collar: ['band1', 'band2'],
    cuffs: ['band2', 'band1'],
    girth: null,
    zig: 0,
    hornBand: false,
    divisa: [
      [0xd8, 0x22, 0x2e],
      [0x1f, 0x8c, 0x4a],
    ],
    ring: false,
    streamers: ['band1', 'band2', 'light'],
  },
  // colorado: terracotta red, a cream muzzle and belly, a pink nose pad, turquoise and yellow bands, a brass ring
  colorado: {
    colors: {
      body: [0xc0, 0x56, 0x38],
      belly: [0xf6, 0xe8, 0xd0],
      light: [0xf6, 0xe8, 0xd0],
      nose: [0xf2, 0x9c, 0xae],
      noseDeep: [0xe0, 0x7e, 0x96],
      inner: [0xf4, 0xa7, 0xb9],
      band1: [0x1c, 0xbd, 0xbd],
      band2: [0xfb, 0xcc, 0x1e],
      band3: [0x1c, 0xbd, 0xbd],
      hoof: [0x48, 0x30, 0x27],
      horn: [0xf2, 0xe4, 0xc4],
      hornTip: [0xa8, 0x82, 0x58],
      hornBand: [0xf2, 0xe4, 0xc4],
    },
    collar: ['band1', 'band2'],
    cuffs: ['band1', 'band2'],
    girth: null,
    zig: 0,
    hornBand: false,
    divisa: null,
    ring: true,
    streamers: ['band1', 'band2', 'belly'],
  },
  // alebrije: a cobalt body, a marigold muzzle ring, papel-picado bands in fuchsia, lime and marigold round the
  // neck, the girth and the cuffs, fuchsia bands on the horns
  alebrije: {
    colors: {
      body: [0x23, 0x4a, 0xc2],
      belly: [0x3f, 0x6c, 0xdc],
      light: MARIGOLD,
      nose: [0x2c, 0x22, 0x5c],
      noseDeep: [0x1e, 0x17, 0x44],
      inner: FUCHSIA,
      band1: FUCHSIA,
      band2: [0x9a, 0xd2, 0x2c],
      band3: MARIGOLD,
      hoof: [0x26, 0x20, 0x48],
      horn: [0xf4, 0xe8, 0xcc],
      hornTip: [0x34, 0x2a, 0x4c],
      hornBand: FUCHSIA,
    },
    collar: ['band1', 'band2', 'band3'],
    cuffs: ['band1', 'band2', 'band3'],
    girth: ['band3', 'band1', 'band2'],
    zig: 0.5,
    hornBand: true,
    divisa: null,
    ring: false,
    streamers: ['band1', 'band2', 'band3'],
  },
}
let PAL: PaletteSpec = PALETTES.alebrije

export const TORO_PAPER = (variant: ToroVariant, tileScale = 1): Paper => ({
  colors: REGIONS.map((r) => PALETTES[variant].colors[r]),
  tileW: TILE_W * tileScale,
  tileH: TILE_H * tileScale,
  vox: VOX,
})

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/** the collar: whole bands across the neck's own axis in front of the hump, `band` wide each (≥ two tile rows) */
const COLLAR = { c: [0.64, 0.86, 0] as V3, dir: norm([0.95, 0.3, 0]), band: 0.044 }
const collarS = (p: V3) => dot(sub(p, COLLAR.c), COLLAR.dir)
/** a zig-zag offset (± half a band × zig) by the angle round an axis, `teeth` per turn */
const zigAt = (a: number, teeth: number) => {
  const u = (a / (2 * Math.PI)) * teeth
  return Math.abs(u - Math.floor(u) - 0.5) - 0.25
}
/** the girth: bands round the barrel behind the elbows, starting `from` behind the fore legs */
const GIRTH = { from: 0.34, band: 0.044 }
/** the parts no ring band paints over */
const NO_RING = new Set(['hornL', 'hornR', 'earL', 'earR', 'muzzleEnd', 'tail', 'forelock', 'brow', 'cranium', 'poll'])
/** the cuffs: on tile rows (world), from the hoof's top up, each two rows tall */
const CUFF_ROW0 = Math.floor((HOOF.top * TORO_SCALE) / TILE_H)

const HEAD_PARTS = new Set(['cranium', 'poll', 'forelock', 'brow', 'jowl', 'face', 'muzzleEnd', 'chin'])
const UNDER_PARTS = new Set(['barrel', 'belly', 'breast', 'chest', 'rump'])

/** Region layout. `jit` is ±half a tile (drawn units) per region cell, so every free edge steps. */
function regionOf(name: string, info: PartInfo, jit: number, p: V3): Region {
  const [, y] = p
  if (name.startsWith('leg')) {
    if (y < HOOF.top) return 'hoof'
    // the cuffs: whole rings on the tile rows over the hoof (no jitter)
    const row = Math.floor((liftY(y) * TORO_SCALE) / TILE_H) - CUFF_ROW0
    if (row >= 0 && row < PAL.cuffs.length * 2) return PAL.cuffs[Math.floor(row / 2)]!
    return 'body'
  }
  if (name === 'hornL' || name === 'hornR') {
    if (info.t > HORN_PAINT.tip) return 'hornTip'
    if (PAL.hornBand && info.t > HORN_PAINT.band[0] && info.t < HORN_PAINT.band[1]) return 'hornBand'
    return 'horn'
  }
  if (name === 'tail') return 'body'
  if (name === 'earL' || name === 'earR') return inHollow(EARS[name === 'earL' ? 0 : 1], p) ? 'inner' : 'body'
  if (HEAD_PARTS.has(name)) {
    // the nose pad, its deeper centre, and the light ring round it (the bocinero) and the chin
    if (inMask(name, p, jit)) return PAD_CENTRE.dist(...p) + jit * 0.4 < 0 ? 'noseDeep' : 'nose'
    const ring = (MASK.ring * HEAD_K) / 0.78
    if (padDist(p) + jit * 0.5 < ring || (name === 'chin' && hlocal(p)[0] + jit * 0.5 > 0.36 + SNOUT)) return 'light'
  }
  // the collar: whole bands round the neck over every part it crosses (the canguro's lesson), no jitter
  if (!NO_RING.has(name) && !name.startsWith('leg')) {
    let s = collarS(p)
    if (PAL.zig) {
      const perp: V3 = [-COLLAR.dir[1], COLLAR.dir[0], 0]
      s += PAL.zig * COLLAR.band * zigAt(Math.atan2(p[2], dot(sub(p, COLLAR.c), perp)), 14)
    }
    if (s > 0 && s < PAL.collar.length * COLLAR.band) return PAL.collar[Math.floor(s / COLLAR.band)]!
    if (PAL.girth && name !== 'dewlap' && name !== 'crest' && name !== 'neck') {
      let g = SH.legX.F - GIRTH.from - p[0]
      if (PAL.zig) g += PAL.zig * GIRTH.band * zigAt(Math.atan2(p[2], p[1] - SH.barrel.c[1]), 16)
      if (g > 0 && g < PAL.girth.length * GIRTH.band) return PAL.girth[Math.floor(g / GIRTH.band)]!
    }
  }
  // the belly's shading: the underside between the legs, under a level line
  if (UNDER_PARTS.has(name) && y + jit * 0.6 < SH.belly.c[1] - SH.belly.r[1] * 0.42) return 'belly'
  return 'body'
}

/** `bare` is the body's field without the horns: only what stands off it is the horns'. */
function paint(parts: Part[], min: V3, dims: V3, bare: Field): Tiles {
  const S = TORO_SCALE
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p = toDrawn([min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX])
        let best = (VOX * 5) / S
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
        const ear = EARS.find((e) => dist3(...p, e.solid.bc) < e.solid.br + 0.02 && e.part.dist(...p) < 0.02 && inHollow(e, p))
        if (ear) {
          data[i + ni * (j + nj * k)] = REGIONS.indexOf('inner')
          continue
        }
        part.info(...p, info)
        const jit = ((hash(i, j, k, 1) - 0.5) * TILE_H) / S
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
const JAW_HINGE: V3 = [0.15 + SNOUT / 2, -0.1, 0]
let JAW_SHUT = 0.021

/** root · neck · head · ears · tail · upper legs (at the hips) · lower legs (at the knees / hocks) · jaw */
export const BONES = ['root', 'neck', 'head', 'earL', 'earR', 'tail', 'upFL', 'upFR', 'upBL', 'upBR', 'lowFL', 'lowFR', 'lowBL', 'lowBR', 'jaw'] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 2, 0, 0, 0, 0, 0, 6, 7, 8, 9, 2]
const pivotsNow = (): V3[] => [
  [0, 0, 0],
  NECK_PIVOT,
  [SH.poll[0], SH.poll[1], 0],
  EARS[0].base,
  EARS[1].base,
  SH.tail[0]!,
  ...LEGS.map((k) => legPts(k)[0]!),
  ...LEGS.map((k) => legPts(k)[KNEE_I]!),
  hat(JAW_HINGE),
]
export const NECK_BONE = 1
export const HEAD_BONE = 2
export const TAIL_BONE = 5
export const JAW_BONE = 14

/** skinning groups: parts that move together */
const GROUP_OF: Record<string, number> = {
  barrel: 0,
  rump: 0,
  belly: 0,
  breast: 0,
  chest: 0,
  hook: 0,
  pin: 0,
  hump: 0,
  neck: 1,
  crest: 1,
  dewlap: 1,
  cranium: 2,
  poll: 2,
  forelock: 2,
  brow: 2,
  jowl: 2,
  face: 2,
  muzzleEnd: 2,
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
/** between the neck and the head the skin's share is set by how far along the neck it is (the vaca's), from `pad` in
 * front of the collar's end, over `ramp` */
const HEAD_RAMP = { pad: 0.02, ramp: 0.16 }
let COLLAR_LEN = 2 * COLLAR.band

/** Bone weights (all 15) for a rest-pose point; `jawShare` is how much of the head's weight the jaw takes there. */
function skinner(parts: Part[], jawShare: (p: V3) => number) {
  const d = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const e = new Float64Array(GROUPS)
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
    const hn = e[1]! + e[2]!
    const a = smooth(COLLAR_LEN + HEAD_RAMP.pad, COLLAR_LEN + HEAD_RAMP.pad + HEAD_RAMP.ramp, collarS(p))
    e[1] = hn * (1 - a)
    e[2] = hn * a
    w.fill(0)
    for (let g = 0; g < 6; g++) w[g] = e[g]! / sum
    for (let i = 0; i < 4; i++) {
      const lw = e[6 + i]! / sum
      const ky = legPts(LEGS[i]!)[KNEE_I]![1]
      const low = smooth(ky + 0.05, ky - 0.05, p[1])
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

// ── face (the vaca's: eyes in sockets, comma nostrils, the slit mouth that opens) ──────────────────
const EYE_SINK = 0.033
const SOCKET = { out: -0.0045, r: 0.0588, k: 0.01 }
/** where the eyes sit: rays from inside the head out to its sides, turned forward enough that both show head-on */
const EYE_FROM: V3 = [-0.02, 0.07, 0]
const EYE_DIR: V3 = [0.2, 0.2, 0.84]
const MOUTH_CTRL: [number, number, number][] = (
  [
    [0.325, -0.5, 0.0075],
    [0.35, -0.58, 0.009],
    [0.375, -0.58, 0.01],
    [0.4, -0.52, 0.01],
    [0.425, -0.45, 0.0095],
    [0.45, -0.38, 0.009],
  ] as [number, number, number][]
).map(([x, a, r]) => [x + SNOUT, a, r])
const MOUTH_FRONT = { x: 0.39 + SNOUT, th: 1.0, drop: -0.25, steps: 10, r: 0.0085 }
const MOUTH_Y = -0.075
const MOUTH_STEPS = 72
const MOUTH_LINE = { side: -0.0185, front: -0.019 }
let LIP = 0.0105
const LOWER_LIP = { r: 0.0115, drop: 0.004 }
const ROLL = { r: 0.0125, up: 0.0145, in: 0.0065, k: 0.007 }
const LOW_ROLL = { r: 0.0135, over: 0.001, in: 0.0065, k: 0.008 }
/** the slit (the vaca's v5: right through the muzzle in front of the corners, so the open mouth shows daylight) */
const SLIT = {
  h: 0.0105,
  corner: 0.75,
  grow: 0.32,
  hMax: 0.034,
  depth: 0.06,
  depthCorner: 0.35,
  deepen: 0.1,
  back: 0.315 + SNOUT,
  round: 0.03,
  k: 0.012,
  taper: 0.07,
  bowl: 0.45,
  front: 0.22,
  frontZ: [0.03, 0.11] as [number, number],
  through: [0.02, 0.07] as [number, number],
}
const SLIT_THROUGH = 1
/** the slit's half-height, at least (mesher cells) */
const SLIT_CELLS = 1.5
const JAW = {
  ramp: 0.004,
  rampBack: 0.08,
  fade: [0.11 + SNOUT / 2, 0.25 + SNOUT / 2] as [number, number],
  deep: { ramp: 0.018, from: 0.025, to: 0.045 },
}
/** The mouth's and nostrils' ink (the vaca's bands). */
export const MOUTH_INK: Ink = [
  { below: 0.008, color: [0xe4, 0x92, 0xa6] },
  { below: 0.0028, color: [0x5a, 0x22, 0x36] },
  { below: -0.0045, color: [0x24, 0x0c, 0x16] },
  { below: -0.02, color: [0x1a, 0x05, 0x0b] },
  { below: -0.06, color: [0xc8, 0x52, 0x70] },
]
const WALL_INK_MIN = -0.045
const WALL_INK = { lip: 0.005, lipTo: [0.004, 0.008] as [number, number], rim: 0.001, dark: [0.35, 0.6] as [number, number] }
let POCKET_NORMAL = norm(hdir([1, -0.4, 0]))
const LIP_INK = { value: 0.005, bead: 0.004, lower: 0.024 }
const TONGUE_INK = -0.075
const TONGUE = { from: 0.026, drop: 0.012, back: 0.36 + SNOUT, k: 0.014 }
/** the nostrils: big commas on the pad's upper front corners, splayed outward */
const NOSTRIL_AT: V3 = [0.64, 0.5, 0.52]
const NOSTRIL_HEAD: V3 = [0.028, 0.021, 0.027]
const NOSTRIL_TAIL: V3 = [0.042, 0.014, 0.02]
const NOSTRIL_SHADE = { dark: 0.45, depth: 0.014 }

/** Eyes, nostrils and mouth, placed on the plain body field `f`; `carve` cuts them in, `inkAt` and `shadeAt` colour
 * them (the vaca's face, unchanged but for its numbers). */
function face(f: Field, eyeScale: number) {
  const S = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const { p, n } = hitSurface(f, hat(EYE_FROM), hdir([EYE_DIR[0], EYE_DIR[1], EYE_DIR[2] * side]))
    return { p: add(p, n, -EYE_SINK * S), n, up: [0, 1, 0], fwd: norm([1, -0.25, 0]) }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET.out) * S), r: SOCKET.r * S }))

  const up = hdir([0, 1, 0])
  const nostrils: Part[] = []
  for (const side of [1, -1]) {
    const { p, n } = hitSurface(f, hat(MUZZLE_END), hdir(norm([NOSTRIL_AT[0], NOSTRIL_AT[1], NOSTRIL_AT[2] * side])))
    const along = norm(tangent(add(up, [0, 0, side], 0.8), n))
    const across = cross(n, along)
    nostrils.push(ellipsoid('nostril', add(p, n, 0.004), mul(NOSTRIL_HEAD, HEAD_K / 0.742), 0, [along, across, n]))
    nostrils.push(ellipsoid('nostril', add(add(p, along, 0.033 * (HEAD_K / 0.742)), n, 0.003), mul(NOSTRIL_TAIL, HEAD_K / 0.742), 0, [along, across, n]))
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
  const jawShare = (p: V3) => {
    const l = hlocal(p)
    const ramp = JAW.ramp + (JAW.rampBack - JAW.ramp) * (1 - smooth(SLIT.back - 0.03, SLIT.back + 0.02, l[0]))
    const upR = ramp + JAW.deep.ramp * smooth(JAW.deep.from, JAW.deep.to, -f(...p))
    return smooth(-upR, ramp, slitY(l[0], l[2]) - l[1]) * smooth(JAW.fade[0], JAW.fade[1], l[0])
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
      for (const l of lips) if (near(l, p, 0.05)) d = smin(d, l.dist(x, y, z), 0.016)
      d = -smin(-d, slit(p), 0.006)
      if (near(rollLip, p, 0.03)) d = smin(d, rollLip.dist(x, y, z), ROLL.k)
      if (near(lowRollLip, p, 0.03)) d = smin(d, lowRollLip.dist(x, y, z), LOW_ROLL.k)
      if (d > -0.01) d = smin(d, tongue(p), 0.006)
      for (const o of nostrils) if (near(o, p, 0.03)) d = -smin(-d, o.dist(x, y, z), 0.008)
      return d
    }
  const inkAt = (p: V3) => {
    const depth = Math.max(0, -f(...p))
    const o = nearest(nostrils, p, 0.03)
    const n0 = o + 0.007 - 1.5 * depth
    const nose = o < 0.05 ? (n0 > MOUTH_INK[1]!.below ? MOUTH_INK[1]!.below + (n0 - MOUTH_INK[1]!.below) * 6 : n0) : 1
    const low = near(lowRollLip, p, 0.02) ? lowRollLip.dist(...p) : 1
    const upD = near(rollLip, p, 0.02) ? rollLip.dist(...p) : 1
    const lowRim = lineDist(p) < LIP_INK.lower && jawShare(p) > 0.5
    if (slit(p) >= 0.008) return Math.min(low, upD) < LIP_INK.bead || lowRim ? Math.min(nose, LIP_INK.value) : nose
    const into = depth / inkReachAt(hlocal(p))
    let wall = Math.min(nose, WALL_INK.lip + (WALL_INK.rim - WALL_INK.lip) * smooth(WALL_INK.lipTo[0], WALL_INK.lipTo[1], depth))
    wall = wall + (WALL_INK_MIN - wall) * smooth(WALL_INK.dark[0], WALL_INK.dark[1], into)
    const lipD = Math.min(upD, low)
    wall = wall + (Math.max(wall, LIP_INK.value) - wall) * smooth(0.01, 0.002, lipD)
    const l = hlocal(p)
    const below = (slitY(l[0], l[2]) - l[1]) * HEAD_K
    const onTongue = smooth(0.004, 0, tongue(p)) * smooth(0.9, 0.99, jawShare(p)) * smooth(0.004, 0.009, below)
    return Math.min(wall, WALL_INK_MIN + (TONGUE_INK - WALL_INK_MIN) * onTongue)
  }
  const shadeAt = (p: V3) => {
    if (nearest(nostrils, p, 0.03) > 0.01) return 1
    const k = Math.min(1, Math.max(0, -f(...p) / NOSTRIL_SHADE.depth))
    return 1 - NOSTRIL_SHADE.dark * k * k * (3 - 2 * k)
  }
  const pocketAt = (p: V3) => {
    if (slit(p) >= 0.008) return 0
    const into = -f(...p) / inkReachAt(hlocal(p))
    return smooth(WALL_INK.dark[0] - 0.15, WALL_INK.dark[0], into) * smooth(-0.002, 0.004, tongue(p))
  }
  const nose = hitSurface(f, hat(MUZZLE_END), hdir([1, 0.1, 0])).p
  // the septum: the pad's front between the nostrils, a little down (where colorado's ring goes through)
  const septum = hitSurface(f, hat(MUZZLE_END), hdir(norm([1, -0.15, 0])))
  return { eyes, nose, septum, mouth: line, carve, inkAt, lineAt, shadeAt, jawShare, pocketAt }
}

// ── flaps and cards ────────────────────────────────────────────────────────
const tint = (rgb: Rgb, k: number): Rgb => [rgb[0] * k, rgb[1] * k, rgb[2] * k]
/** the share of sampled flaps kept per bone (BONES order): the back and hump, the neck's crest and dewlap, the upper
 * legs; none on the head, jaw, ears or tail (its switch is ribbons) */
const FLAP_KEEP = [0.06, 0.06, 0, 0, 0, 0, 0.03, 0.03, 0.02, 0.02, 0, 0, 0, 0, 0]
/** none where one bone holds less than this of the skin (they float off shared joints as the neck bends) */
const FLAP_OWN = 0.95
const HEAD_CLEAR = 0.42
const NO_FLAP: Region[] = ['hoof', 'horn', 'hornTip', 'hornBand', 'nose', 'noseDeep', 'light', 'inner', 'belly', 'band1', 'band2', 'band3']

/** Silhouette flaps over the body, by the bone they ride. */
function bodyFlaps(body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, avoid: { p: V3; r: number }[]): Flap[][] {
  const toward = norm([-1, -0.45, 0])
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (avoid.some((a) => dist3(...p, a.p) < a.r)) return null
      const r = regionAt(tiles, p)
      if (NO_FLAP.includes(r)) return null
      const w = weights(p)
      const b = dominant(w)
      if (w[b]! < FLAP_OWN) return null
      if (w[HEAD_BONE]! + w[JAW_BONE]! > 0.02 || dist3(...p, toWorld(HEAD_C)) < HEAD_CLEAR * TORO_SCALE * (HEAD_K / 0.78)) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? PAL.colors[r] : null
    },
    (p) => (dominant(weights(p)) >= 6 ? [0, -1, 0] : toward),
    17,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const b = dominant(weights(f.p))
    if (b === 0 && f.n[1] < -0.5) continue
    if (f.n[1] > 0.6) {
      // the topline (the morrillo's crest among it): small, close
      f.scale *= 0.7
      f.lift *= 0.5
    }
    out[b]!.push(f)
  }
  return out
}

/** the streamers: strands of ribbon cards hanging from the hump's crest (`at`: x along the crest from the hump's
 * centre), and the long streamer switch */
const STREAMER = { clear: 0.012, at: [-0.2, -0.12, -0.04, 0.04, 0.12, 0.2], cards: 7, step: 0.062, tail: 7, tailCards: 6 }
/** the forelock's curls: short cards rooted in its dome standing up and forward */
const CURL = { spread: 0.8, lift: 1.15 }

/** A strand's cards draped over the skin from `start` (drawn) toward `down`: each card's root, normal and direction,
 * `step` apart (drawn), each root snapped back onto the surface. */
function drape(f: Field, start: V3, down: V3, count: number, step: number): { p: V3; n: V3; dir: V3 }[] {
  const out: { p: V3; n: V3; dir: V3 }[] = []
  let p = start
  for (let k = 0; k < count; k++) {
    const n = norm(gradient(f, ...p))
    const dir = norm(tangent(norm(down), n))
    out.push({ p, n, dir })
    let q = add(p, dir, step)
    for (let it = 0; it < 4; it++) q = add(q, norm(gradient(f, ...q)), -f(...q))
    p = q
  }
  return out
}

/** Fixed paper: `cards` (the forelock's curls) and `ribbons` (the divisa, the streamers, the streamer switch), per bone. */
function paperCards(f: Field, weights: (p: V3) => Float64Array): { cards: Flap[][]; ribbons: Flap[][] } {
  const cards: Flap[][] = BONES.map(() => [])
  const ribbons: Flap[][] = BONES.map(() => [])
  const rand = seeded(29)
  const colors = PAL.colors
  const tailEnd = SH.tail[SH.tail.length - 1]!
  const [tx, ty, tz] = tailEnd
  // a long streamer switch: strands from round the tail's end, hanging and splaying a little
  for (let i = 0; i < STREAMER.tail; i++) {
    const th = (i / STREAMER.tail) * Math.PI * 2
    const nrm: V3 = [Math.cos(th), 0, Math.sin(th)]
    const dir = norm([nrm[0] * 0.18, -1, nrm[2] * 0.18])
    const color = colors[PAL.streamers[i % PAL.streamers.length]!]
    const root = toWorld([tx + nrm[0] * 0.012, ty + 0.06, tz + nrm[2] * 0.012])
    for (let k = 0; k < STREAMER.tailCards; k++)
      ribbons[TAIL_BONE]!.push({ p: add(root, dir, k * STREAMER.step), n: nrm, dir, lift: 0.02, color: tint(color, 0.95 + rand() * 0.08), scale: 0.8 })
  }
  // the forelock's curls: short cards rooted in the dome, standing up and forward
  const fc = hat([-0.04, 0.15, 0])
  const fwd = norm(add(HEAD_AXES[1], HEAD_AXES[0], 0.4))
  for (let i = 0; i < SH.curls; i++) {
    const a = (i / SH.curls) * Math.PI * 2 + rand() * 0.4
    const rr = Math.sqrt((i + 0.5) / SH.curls) * CURL.spread
    const dir = norm(add(add(HEAD_AXES[1], HEAD_AXES[0], Math.cos(a) * rr * 0.9), [0, 0, 1], Math.sin(a) * rr * 1.4))
    const { p, n } = hitSurface(f, fc, dir, 0.5)
    cards[HEAD_BONE]!.push({ p: toWorld(p), n, dir: fwd, lift: CURL.lift + rand() * 0.3, color: tint(colors.body, 0.95 + rand() * 0.45), scale: 0.85 + rand() * 0.3 })
  }
  // the divisa (negro): a rosette of red and green ribbon cards on the left of the withers, just behind the
  // streamers (on the hump's top it sat edge-on among them), two tails hanging
  if (PAL.divisa) {
    const { p, n } = hitSurface(f, [SH.hump.c[0] - 0.29, SH.hump.c[1] - 0.14, 0], norm([0, 0.3, 0.95]))
    const t1 = norm(tangent([1, 0, 0], n))
    const t2 = norm(cross(n, t1))
    const bone = dominant(weights(p))
    const c = toWorld(p)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2
      ribbons[bone]!.push({ p: c, n, dir: add(mul(t1, Math.cos(a)), t2, Math.sin(a)), lift: 0.4, color: PAL.divisa[i % 2]!, scale: 1.15 })
    }
    for (let s = 0; s < 2; s++)
      for (const q of drape(f, p, [-0.35 + s * 0.3, -1, 0], 3, STREAMER.step / TORO_SCALE))
        ribbons[bone]!.push({ p: add(toWorld(q.p), q.n, 0.005), n: q.n, dir: q.dir, lift: 0.08, color: PAL.divisa[s]!, scale: 1.1 })
  }
  // the streamers: strands from the hump's crest, draped down both sides over the skin (hung straight down from the
  // crest they ran inside the bulging flank)
  STREAMER.at.forEach((dx, i) => {
      for (const side of [1, -1]) {
        const start = hitSurface(f, [SH.hump.c[0] + dx, SH.hump.c[1] - 0.05, 0], norm([0, 1, 0.3 * side]))
        const color = colors[PAL.streamers[(i + (side > 0 ? 0 : 1)) % PAL.streamers.length]!]
        const sway = 0.1 * Math.sin(i * 2.1)
        // hanging straight down from the crest, each card pushed out sideways just clear of the skin: flat ribbons
        // facing out (laid on the skin they read as painted dashes)
        const n: V3 = norm([0, 0.12, side])
        let q = start.p
        for (let k = 0; k < STREAMER.cards; k++) {
          for (let it = 0; it < 60 && f(...q) < STREAMER.clear; it++) q = add(q, [0, 0, side * 0.004])
          const bone = dominant(weights(q))
          ribbons[bone]!.push({ p: toWorld(q), n, dir: [sway, -1, 0], lift: 0.02 + 0.02 * k, color: tint(color, 0.95 + rand() * 0.08), scale: 0.9 })
          q = add(q, norm([sway, -1, 0]), STREAMER.step / TORO_SCALE)
        }
      }
    })
  return { cards, ribbons }
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Toro {
  /** the whole body, skinned to BONES; `ink`, `inkLine`, `shade` and `planeBias` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  /** the eye's scale on this head (× the stage's EYE) */
  eyeScale: number
  flaps: Flap[][]
  cards: Flap[][]
  ribbons: Flap[][]
  /** each bone's pivot (rest pose), the jaw's rest under the head (slid up to shut the mouth) */
  pivots: V3[]
  jawRest: V3
  /** the graze [neck, nod] and the grass tuft (world) */
  graze: N2
  grass: { x: number; h: number }
  /** colorado's nose ring: through the septum (rest pose) and the pad's normal there; null without one */
  ring: { p: V3; n: V3 } | null
  mouth: V3[]
  /** heights for the notes (world): withers, the hump's top, the horn tips; the horns' span over the poll's width */
  size: { withers: number; hump: number; horns: number; span: number }
}

function bounds(parts: Part[], pad: number): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, p.bc[i]! - p.br - pad)
      max[i] = Math.max(max[i]!, p.bc[i]! + p.br + pad)
    }
  min[1] = Math.max(min[1]!, -0.04)
  min[2] = Math.max(min[2]!, -0.62)
  max[2] = Math.min(max[2]!, 0.62)
  return { min, max }
}

/** the face's tiles prefer the forward plane from the brow to the pad (the vaca's) */
const FACE_BIAS = 0.8
const FACE_SPAN: [number, number, number, number] = [-0.28, -0.16, 0.58 + SNOUT, 0.68 + SNOUT]
const FACE_SIDE = 0.7
const BELLY_BIAS = 0.3
const EAR_BIAS = 0.25
const NECK_BIAS = 0.3

/** Sets the module's shape and palette numbers for one build (the shape's are the same every time). */
function applyShape(variant: ToroVariant) {
  PAL = PALETTES[variant]
  LEG_STRETCH.by = SH.legBy
  HEAD_K = SH.headK
  FEAT = (SH.headK / 1.16) * 1.25
  HEAD_PITCH = SH.pitch
  HC = Math.cos(HEAD_PITCH)
  HS = Math.sin(HEAD_PITCH)
  HEAD_C = [SH.head[0], SH.head[1], 0]
  HEAD_AXES = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]
  NECK_PIVOT = [SH.neck[0]![0], SH.neck[0]![1] + 0.02, 0]
  COLLAR.c = [SH.collar[0], SH.collar[1], 0]
  COLLAR.dir = norm([SH.collar[2], SH.collar[3], 0])
  COLLAR_LEN = PAL.collar.length * COLLAR.band
  // the mouth's fine detail at the head's scale, the slit never under SLIT_CELLS mesher cells (the vaca's)
  const MS = HEAD_K / 1.16
  SLIT.h = Math.max(0.0105 * MS, (SLIT_CELLS * MESH_H) / TORO_SCALE)
  SLIT.hMax = Math.max(0.034 * FEAT, SLIT.h * 1.6)
  SLIT.k = 0.012 * MS
  const base = { ROLL: { r: 0.0125, up: 0.0145, in: 0.0065, k: 0.007 }, LOW_ROLL: { r: 0.0135, over: 0.001, in: 0.0065, k: 0.008 }, LOWER_LIP: { r: 0.0115, drop: 0.004 }, MOUTH_LINE: { side: -0.0185, front: -0.019 } }
  for (const [dst, src] of [[ROLL, base.ROLL], [LOW_ROLL, base.LOW_ROLL], [LOWER_LIP, base.LOWER_LIP], [MOUTH_LINE, base.MOUTH_LINE]] as const)
    for (const k of Object.keys(src)) (dst as Record<string, number>)[k] = (src as Record<string, number>)[k]! * FEAT
  ROLL.up = SLIT.h + (0.0145 - 0.0105) * FEAT
  LIP = 0.0105 * FEAT
  JAW_SHUT = Math.max(0.021 * MS, (2 * SLIT.h * 0.021) / (2 * 0.0105))
  POCKET_NORMAL = norm(hdir([1, -0.4, 0]))
  MUZZLE = ellipsoid('muzzleEnd', hat(MUZZLE_END), hr(MUZZLE_R), 0.095, HEAD_AXES)
  MUZZLE_FLARE = ellipsoid('muzzleEnd', hat(FLARE.c), hr(FLARE.r), 0.08, HEAD_AXES)
  LIPS_MASK = ellipsoid('lips', hat(LIPS.c), hr(LIPS.r), 0, HEAD_AXES)
  PAD_CENTRE = ellipsoid('padCentre', hat([0.47 + SNOUT, -0.01, 0]), hr([0.075, 0.085, 0.115]), 0, HEAD_AXES)
  EARS = [earPart(1), earPart(-1)] as const
}

/** `simplify`: null keeps the mesher's full grid (?mesh=full). */
export function buildToro(variant: ToroVariant, eyeScale0: number, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Toro {
  applyShape(variant)
  const eyeScale = eyeScale0 * FEAT
  const core0 = bodyParts()
  const legs = LEGS.map(legPart)
  const tail = tailPart()
  // the brows over the eyes, placed on the body without them
  const brows = browParts(toroField(core0, legs, tail), eyeScale)
  const core = [...core0, ...brows]
  const parts = [...core, ...legs, tail]
  const plain = toroField(core, legs, tail)
  const hornless = toroField(
    core.filter((q) => q.name !== 'hornL' && q.name !== 'hornR'),
    legs,
    tail,
  )
  const horns = core.filter((q) => q.name === 'hornL' || q.name === 'hornR')
  const hornInfo: PartInfo = { t: 0, a: 0, r: 0 }
  const { eyes, nose, septum, mouth, carve, inkAt, lineAt, shadeAt, jawShare, pocketAt } = face(plain, eyeScale)
  const f = carve(plain)
  const S = TORO_SCALE
  const drawn = toDrawn
  const fw: Field = (x, y, z) => S * f(x / S, dropY(y / S), z / S)
  const bd = bounds(parts, 0.04)
  const b = { min: mul(bd.min, S), max: mul(add(bd.max, [0, Math.max(0, LEG_STRETCH.by), 0]), S) }
  const body = surfaceNets(fw, b.min, b.max, MESH_H)
  const weightsDrawn = skinner(parts, jawShare)
  const weights = (p: V3) => weightsDrawn(drawn(p))
  const pos = body.attributes.position as THREE.BufferAttribute
  const nrm = body.attributes.normal as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const shade = new Float32Array(pos.count)
  const bias = new Float32Array(pos.count * 3)
  const lock = new Uint8Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const p = drawn([pos.getX(i), pos.getY(i), pos.getZ(i)])
    ink[i] = inkAt(p)
    inkLine.set(lineAt(p), i * 4)
    let sh = shadeAt(p)
    for (const e of EARS) {
      if (dist3(...p, e.solid.bc) > e.solid.br) continue
      const k = Math.min(1, Math.max(0, -e.solid.dist(...p) / EAR_CUP_SHADE.depth))
      sh = Math.min(sh, 1 - EAR_CUP_SHADE.dark * k * k * (3 - 2 * k))
    }
    if (p[1] < HOOF.top)
      for (const k of LEGS) {
        const [hx, , hz] = legPts(k)[legPts(k).length - 1]!
        if (p[0] < hx + CLEFT.back || Math.abs(p[0] - hx) > 0.15) continue
        sh = Math.min(sh, 1 - CLEFT_SHADE.dark * smooth(CLEFT_SHADE.w, 0, Math.abs(p[2] - hz)) * smooth(HOOF.top, CLEFT.top - 0.01, p[1]))
      }
    const locked = sh < 0.999
    // the horns darken toward their points (a smooth gradient over the painted tip)
    for (const h of horns) {
      if (dist3(...p, h.bc) > h.br + 0.02 || h.dist(...p) > 0.004 || hornless(...p) < HORN_OFF * 0.5) continue
      h.info(...p, hornInfo)
      sh = Math.min(sh, 1 - HORN_PAINT.dark * smooth(HORN_PAINT.from, HORN_PAINT.to, hornInfo.t))
    }
    shade[i] = sh
    const w = weightsDrawn(p)
    const hx = hlocal(p)[0]
    const upN = dot([nrm.getX(i), nrm.getY(i), nrm.getZ(i)], HEAD_AXES[1])
    const faceB = FACE_BIAS * (w[HEAD_BONE]! + w[JAW_BONE]!) * smooth(FACE_SPAN[0], FACE_SPAN[1], hx) * (1 - smooth(FACE_SPAN[2], FACE_SPAN[3], hx)) * smooth(-0.35, 0.05, upN)
    bias[i * 3] = faceB
    for (const [k, e] of EARS.entries()) {
      if (dist3(...p, e.solid.bc) > e.solid.br) continue
      const along = smooth(0.1, 0.28, dot(sub(p, e.base), e.dir) / (SH.earLen * FEAT))
      bias[i * 3] = bias[i * 3]! + along * EAR_BIAS * w[3 + k]! * smooth(-0.1, 0.3, nrm.getX(i))
      bias[i * 3] = bias[i * 3]! + along * EAR_HOLLOW_BIAS * smooth(0.03, 0.006, e.cup.dist(...p)) * smooth(0.25, 0.6, nrm.getX(i))
    }
    bias[i * 3 + 2] = FACE_SIDE * faceB + BELLY_BIAS * w[0]! * smooth(0.6, 0.5, p[1]) + NECK_BIAS * w[1]!
    const pk = pocketAt(p)
    if (pk > 0) {
      const n = norm(add(mul([nrm.getX(i), nrm.getY(i), nrm.getZ(i)], 1 - pk), POCKET_NORMAL, pk))
      nrm.setXYZ(i, n[0], n[1], n[2])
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
  const avoid = [...eyes.map((e) => ({ p: e.p, r: 0.1 * eyeScale })), { p: nose, r: 0.16 }, ...mouth.map((p) => ({ p, r: 0.05 }))].map((a) => ({ p: toWorld(a.p), r: a.r * S }))
  const flaps = bodyFlaps(body, tiles, flapSettings, weights, avoid)
  const { cards, ribbons } = paperCards(f, weightsDrawn)
  const pivots = pivotsNow().map(toWorld)
  const jawRest = add(sub(pivots[JAW_BONE]!, pivots[HEAD_BONE]!), hdir([0, 1, 0]), JAW_SHUT * S)
  // sizes, for the notes
  let hornTop = 0
  let span = 0
  for (const [o] of SH.horn) span = Math.max(span, Math.abs(hat(SH.hornRoot)[2] + o[2]) + 0.01)
  for (const h of horns) hornTop = Math.max(hornTop, h.bc[1] + h.br * 0.5)
  const withers = liftY(SH.barrel.c[1] + SH.barrel.b[1] + SH.barrel.r) * S
  return {
    body: simplify ? simplifyMesh(body, simplify, lock) : body,
    tiles,
    eyes: eyes.map((e) => ({ ...e, p: toWorld(e.p) })),
    eyeScale: FEAT,
    flaps,
    cards,
    ribbons,
    pivots,
    jawRest,
    graze: SH.graze,
    grass: { x: SH.grass[0] * S, h: liftY(SH.grass[1]) * S },
    ring: PAL.ring ? { p: toWorld(septum.p), n: septum.n } : null,
    mouth: mouth.map(toWorld),
    size: { withers, hump: liftY(SH.hump.c[1] + SH.hump.r[1]) * S, horns: liftY(hornTop) * S, span: (2 * span) / (2 * 0.27 * HEAD_K) },
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface ToroPose {
  /** whole-body bob (drawn units) and breath (a tiny vertical swell) */
  bob: number
  breath: number
  /** the body's roll (rad, + = leaning toward the toro's left) and pitch (rad, + = the front up) */
  roll: number
  pitch: number
  /** neck raise and head nod (rad, + = up), head turn (+ = toward the toro's left) */
  neck: number
  nod: number
  headYaw: number
  /** per ear [left, right]: swing back and droop (rad) */
  earBack: [number, number]
  earDroop: [number, number]
  /** tail: swing to the side and lift back (rad) */
  tailSwing: number
  tailLift: number
  /** per leg FL, FR, BL, BR: hip swing (+ = forward) and knee bend (+ = hoof back; a hind hock flexes with −) */
  hip: [number, number, number, number]
  knee: [number, number, number, number]
  /** the jaw: open (rad) and a sideways grind (rad) */
  jaw: number
  jawSide: number
}

export const FROZEN: ToroPose = {
  bob: 0,
  breath: 1,
  roll: 0,
  pitch: 0,
  neck: 0,
  nod: 0,
  headYaw: 0,
  earBack: [0, 0],
  earDroop: [0, 0],
  tailSwing: 0,
  tailLift: 0,
  hip: [0, 0, 0, 0],
  knee: [0, 0, 0, 0],
  jaw: 0,
  jawSide: 0,
}

/** one stride (s): slow and heavy; a lateral-sequence walk (left hind, left fore, right hind, right fore) */
const STRIDE = 1.35
const LEG_PHASE = [-Math.PI / 2, Math.PI / 2, 0, Math.PI]

/** How much of each motion (1 = as designed, 0 = still) and the clip's rate. */
export interface ToroAmount {
  legs: number
  head: number
  ears: number
  tail: number
  bob: number
  rate: number
}
export const TORO_AMOUNT: ToroAmount = { legs: 1, head: 1, ears: 1, tail: 1, bob: 1, rate: 1 }

/** The walk on the spot (the vaca's): the head nods low with each step, the tail sways. */
export function walkPose(t: number, headYaw = 0, a: ToroAmount = TORO_AMOUNT): ToroPose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  const hip = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.3 : 0.26) * Math.sin(ph + o)) as ToroPose['hip']
  const knee = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.8 : -0.55) * Math.max(0, Math.cos(ph + o)) ** 1.3) as ToroPose['knee']
  const slow = Math.sin(2 * Math.PI * 0.23 * t)
  return {
    ...FROZEN,
    bob: -a.bob * 0.01 * (1 - Math.cos(2 * ph)),
    breath: 1 + 0.008 * Math.sin((2 * Math.PI * t) / 3.8),
    roll: -a.bob * 0.022 * Math.sin(ph + Math.PI / 4),
    neck: a.head * (-0.03 + 0.06 * Math.sin(2 * ph + 1.1)),
    nod: a.head * 0.12 * Math.sin(2 * ph + 0.3),
    headYaw: headYaw + a.head * 0.05 * Math.sin(ph),
    earBack: [a.ears * (0.08 + 0.08 * Math.sin(2 * ph - 0.6) + 0.04 * slow), a.ears * (0.08 + 0.08 * Math.sin(2 * ph - 0.2) - 0.04 * slow)],
    earDroop: [a.ears * 0.08 * Math.sin(2 * ph - 1.2), a.ears * 0.08 * Math.sin(2 * ph - 0.9)],
    tailSwing: a.tail * 0.22 * Math.sin(ph + 0.9),
    tailLift: a.tail * 0.03 * (1 + Math.sin(2 * ph)),
    hip,
    knee,
  }
}

/** an ear flick: a quick swing out and a slower settle, once every `period` s at phase `at` */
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
 * Standing proud: a slow deep breath, slow looks round, the ears flicking one after the other, the tail swishing at a
 * fly, and once a loop a head toss (the head swung up and to the side, the horns flashing, and back down).
 */
export function idlePose(t: number, headYaw = 0, a: ToroAmount = TORO_AMOUNT): ToroPose {
  const u = (((t * a.rate) % IDLE) + IDLE) % IDLE
  const look = keyed(
    [
      [0, 0],
      [1.2, 0.25],
      [3.2, 0.25],
      [3.8, -0.15],
      [5.0, -0.15],
      [5.6, 0],
    ],
    u,
  )
  const toss = keyed(
    [
      [5.8, 0],
      [6.15, 1],
      [6.45, 0.25],
      [6.7, 0.7],
      [7.3, 0],
    ],
    u,
  )
  const sw = (t % 3.4) / 3.4
  const swish = Math.sin(sw * Math.PI * 4) * Math.exp(-(((sw - 0.3) / 0.16) ** 2))
  const breath = Math.sin((2 * Math.PI * t) / 3.6)
  const fl = [flick(t, 3.1, 0.2), flick(t, 4.3, 0.6)]
  return {
    ...FROZEN,
    bob: a.bob * -0.005 * (1 - breath),
    breath: 1 + a.bob * 0.014 * breath,
    neck: a.head * (0.02 * breath + 0.22 * toss),
    nod: a.head * (0.3 * toss - 0.03 * Math.abs(look)),
    headYaw: headYaw + a.head * (look + 0.28 * toss * Math.sin(2 * Math.PI * 1.4 * (u - 5.8))),
    earBack: [a.ears * (0.45 * fl[0]! + 0.3 * toss), a.ears * (0.45 * fl[1]! + 0.3 * toss)],
    earDroop: [a.ears * (-0.25 * fl[0]! + 0.04 * Math.sin(t * 0.9)), a.ears * (-0.25 * fl[1]! + 0.04 * Math.sin(t * 0.7 + 1))],
    tailSwing: a.tail * (0.45 * swish + 0.2 * toss),
    tailLift: a.tail * 0.08 * Math.abs(swish),
  }
}

/** one graze (s): down, three bites, back up, chewing, a pause */
const EAT = 6.8
const JAW_OPEN = { bite: 0.44, chew: 0.12 }

/**
 * Grazing (the vaca's): the neck lowers and the head noses into a tall tuft (–0.9 s), the mouth opening as it arrives;
 * three bites, each a wide open, a snap shut and a tug (–2.9 s); the head comes up and chews (–6.0 s).
 */
export function eatPose(t: number, headYaw = 0, a: ToroAmount = TORO_AMOUNT, graze: N2 = SH.graze): ToroPose {
  const u = (t * a.rate) % EAT
  const down = keyed(
    [
      [0, 0],
      [0.9, 1],
      [2.95, 1],
      [3.6, 0],
    ],
    u,
  )
  let bite = 0
  let tug = 0
  for (const at of [0.7, 1.4, 2.1]) {
    const x = u - at
    if (x < 0 || x > 0.7) continue
    bite = Math.max(bite, x < 0.3 ? smooth(0, 0.3, x) : 1 - smooth(0.3, 0.4, x))
    tug = Math.max(tug, smooth(0.35, 0.45, x) * (1 - smooth(0.45, 0.7, x)))
  }
  const chewOn = smooth(3.4, 3.7, u) * (1 - smooth(5.7, 6.0, u))
  const cp = 2 * Math.PI * 1.8 * (u - 3.4)
  const chewOpen = chewOn * (0.5 - 0.5 * Math.cos(cp))
  const grind = chewOn * Math.sin(cp - 0.8)
  const wg = smooth(4.6, 4.7, u) * (1 - smooth(5.3, 5.5, u))
  const breath = Math.sin((2 * Math.PI * t) / 3.6)
  return {
    ...FROZEN,
    bob: a.bob * -0.005 * (1 - breath),
    breath: 1 + a.bob * 0.012 * breath,
    neck: a.head * (graze[0] * down + 0.07 * tug + 0.02 * chewOpen),
    nod: a.head * (graze[1] * down + 0.1 * tug - 0.03 * chewOpen + 0.04 * chewOn),
    headYaw: headYaw * (1 - down) + a.head * 0.05 * grind,
    earBack: [a.ears * (0.1 * down + 0.15 * tug), a.ears * (0.1 * down + 0.15 * tug)],
    earDroop: [a.ears * (0.2 * down), a.ears * (0.2 * down)],
    tailSwing: a.tail * 0.45 * wg * Math.sin(2 * Math.PI * 3 * u),
    tailLift: a.tail * 0.06 * wg,
    hip: [a.legs * 0.1 * down, a.legs * -0.06 * down, 0, 0],
    jaw: a.head * (JAW_OPEN.bite * bite + JAW_OPEN.chew * chewOpen),
    jawSide: a.head * 0.06 * grind,
  }
}

/** one escarbar (s) */
export const ESCARBAR = 6.4
/** the strokes of the left fore hoof (start times, s) and one stroke's length */
const PAW = { at: [0.75, 1.55, 2.35], len: 0.8 }

/**
 * Escarbar, the bull pawing the ground: the head lowers with the horns forward (–0.6 s); the left fore hoof rakes
 * back three times (lifted and reached forward, planted, dragged back), each rake ending in a snort (the nose jerks
 * down and the body puffs); the tail lashes; then a short proud head toss (–4.3 s) and it settles. No charge.
 */
export function escarbarPose(t: number, headYaw = 0, a: ToroAmount = TORO_AMOUNT): ToroPose {
  const u = (((t * a.rate) % ESCARBAR) + ESCARBAR) % ESCARBAR
  const low = keyed(
    [
      [0, 0],
      [0.6, 1],
      [3.2, 1],
      [3.5, 0],
    ],
    u,
  )
  const toss = keyed(
    [
      [3.3, 0],
      [3.7, 1],
      [4.0, 0.35],
      [4.3, 0.75],
      [5.0, 0],
    ],
    u,
  )
  // the stroke: 0–0.3 the hoof lifts and reaches forward, 0.3–0.42 it plants, 0.42–0.85 it rakes back, then back under
  let hipP = 0
  let kneeP = 0
  let snort = 0
  for (const at of PAW.at) {
    const x = (u - at) / PAW.len
    if (x < 0 || x > 1) continue
    hipP = keyed(
      [
        [0, 0],
        [0.3, 0.42],
        [0.42, 0.36],
        [0.85, -0.3],
        [1, 0],
      ],
      x,
    )
    kneeP = keyed(
      [
        [0, 0],
        [0.18, 1.1],
        [0.3, 0.5],
        [0.42, 0.12],
        [0.85, 0.45],
        [1, 0],
      ],
      x,
    )
    const sx = (x - 0.82) / 0.18
    if (sx > 0 && sx < 1) snort = Math.sin(sx * Math.PI)
  }
  const lash = smooth(0.4, 0.8, u) * (1 - smooth(3.6, 4.4, u))
  const breath = Math.sin((2 * Math.PI * t) / 3.0)
  return {
    ...FROZEN,
    bob: a.bob * (-0.006 * low - 0.004 * snort),
    breath: 1 + a.bob * (0.012 * breath + 0.025 * snort),
    pitch: -0.02 * low * a.bob,
    neck: a.head * (-0.22 * low + 0.25 * toss),
    nod: a.head * (-0.28 * low - 0.1 * snort + 0.32 * toss),
    headYaw: headYaw * (1 - low) + a.head * 0.3 * toss * Math.sin(2 * Math.PI * 1.3 * (u - 3.3)),
    earBack: [a.ears * (0.35 * low + 0.2 * toss), a.ears * (0.35 * low + 0.2 * toss)],
    earDroop: [a.ears * (0.1 * low), a.ears * (0.1 * low)],
    tailSwing: a.tail * (0.55 * lash * Math.sin(2 * Math.PI * 2.1 * u) + 0.15 * toss),
    tailLift: a.tail * 0.25 * lash,
    hip: [a.legs * hipP, a.legs * -0.06 * low, a.legs * 0.04 * low, a.legs * 0.04 * low],
    knee: [a.legs * kneeP, 0, 0, 0],
  }
}

/** Sets the rig's bones (BONES order) to a pose; `jawRest` is the model's (the jaw slid up to shut the mouth). */
export function applyPose(bones: THREE.Bone[], pose: ToroPose, jawRest: V3) {
  const [root, neck, head, earL, earR, tail] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  root.position.y = pose.bob * TORO_SCALE
  root.rotation.set(pose.roll, 0, pose.pitch)
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  neck.rotation.set(0, 0, pose.neck)
  head.rotation.set(0, -pose.headYaw, pose.nod, 'YZX')
  earL.rotation.set(pose.earDroop[0], -pose.earBack[0], 0)
  earR.rotation.set(-pose.earDroop[1], pose.earBack[1], 0)
  tail.rotation.set(pose.tailSwing, 0, -pose.tailLift)
  for (let i = 0; i < 4; i++) {
    bones[6 + i]!.rotation.set(0, 0, pose.hip[i]!)
    bones[10 + i]!.rotation.set(0, 0, -pose.knee[i]!)
  }
  bones[JAW_BONE]!.position.set(...jawRest)
  bones[JAW_BONE]!.rotation.set(0, pose.jawSide, -pose.jaw, 'YZX')
}

/** The blinks: every 3–4 s at uneven gaps with the odd double blink (the canguro's). */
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
