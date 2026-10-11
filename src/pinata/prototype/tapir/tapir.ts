// PROTOTYPE — el tapir: Baird's tapir (danta, tapir centroamericano, Tapirus bairdii), Mexico's largest wild land
// mammal, from the jungles of Chiapas and the Yucatán, as a piñata, built procedurally once, standing, then posed by
// bones.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a heavy pear-shaped barrel, the rump higher and rounder
//             than the shoulders under a rounded arched back, a short thick neck with a slight crest, a long head whose
//             muzzle runs on into a short flexible proboscis (the nose and upper lip together) drooping past the lower
//             lip, small oval upright ears, short stout legs on small toes (4 in front, 3 behind), a stub tail. Small
//             eye sockets, the nostrils at the proboscis' tip and the mouth (the jabalí's slit under the muzzle from
//             corner to corner, a small upper lip over it, a thin ink line along it) are carved into it.
//             Design space: +x forward (the proboscis), +y up (the ground is y = 0), +z the tapir's left, at the
//             jabalí's design size (so its face recipe carries over); the finished mesh is scaled by the shape's `size`
//             to fox units, and the paper (tiles, region grid, flaps) is laid out at that real size, so the tiles stay
//             the fox's size.
//   regions — a 3D grid of regions painted per part, by the palette (see PALETTES): a darker back, a cream throat,
//             cheeks and chin, white lips and ear rims, a bare dark proboscis tip and toes; the calf's cream stripes
//             and rows of spots along the barrel (palette B); the Malayan white saddle with marigold and fuchsia
//             edging (palette C). ../paper/tileMaterial.ts lays paper tiles over it. The nostrils, the mouth and the
//             ear cups are ink; the proboscis tip and toes bare.
//   skin    — 18 bones (root, neck, head, both ears, tail, an upper and a lower bone per leg, the jaw, the proboscis'
//             three), weighted by nearness to each group of parts; the jaw takes what lies under the mouth's slit, so
//             the lips part; the proboscis' share is split along its own length, so it curls smoothly.
//   flaps   — tile-sized paper sheets at the silhouette only (sparse), a few short bristle cards along the neck's crest.
//   variant — the kept variants (the user's picks, ?variant=AA|AB|AC): the one shape, the real Baird's tapir, then the
//             colours it wears (A Baird's dusky grey-brown, B the calf's watermelon stripes, C a fiesta Malayan
//             saddle).
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps, seeded } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** The kept variants (the user's picks): shape A (the real Baird's tapir), then the colours it wears. */
export const VARIANTS = ['AA', 'AB', 'AC'] as const
export type TapirVariant = (typeof VARIANTS)[number]
export type TapirPalette = 'A' | 'B' | 'C'
export const paletteKeyOf = (v: TapirVariant) => v[1] as TapirPalette

/** Paper tile size — the fox's paper (real size). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell (real size). */
export const VOX = 0.0227
/** Mesher cell (real size; the design space meshes at this / the shape's size). */
const MESH_CELL = 0.0118
/** The body's simplification (real size): about half a mesher cell, the normals weighed 3 (the cerdo's). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.006, weights: { normal: 3, planeBias: 4 } }
/** Vertices this close to an ink feature (nostrils, the mouth's line) keep the fine mesh's spacing. */
const INK_KEEP = 0.03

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
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

// ── the shape (design space) ──────────────────────────────────────────────────
type N2 = [number, number]
interface EarSpec {
  /** length along the spine, root half-width, the half-width before the tip closes, half-thickness root → tip */
  len: number
  w: number
  tip: number
  thick: N2
  /** the root (head-local, the left ear; mirrored), the spine's direction and the cupped face's facing (head-local) */
  root: V3
  dir: V3
  facing: V3
  /** the cup: its share of the half-width and its depth; the leaf's curl across */
  cupW: number
  cupDepth: number
  curl: number
}
interface Shape {
  /** real = design × size */
  size: number
  /** the barrel: chest → rump centres and radii (the pear: the rump end the bigger) */
  chest: V3
  rump: V3
  barrelR: N2
  /** the shoulders, the arched back over the loins, the belly, and each round haunch (the left one; mirrored) */
  withers: { c: V3; r: V3 }
  back: { c: V3; r: V3 }
  belly: { c: V3; r: V3 }
  haunch: { c: V3; r: V3 }
  /** the neck: shoulders → back of the head, radii */
  neck: [V3, V3]
  neckR: N2
  /** the head's frame: its centre (the cranium), pitch (+ = nose up) and scale (× the head-local numbers) */
  head: V3
  pitch: number
  headK: number
  /** head-local: the cranium's radii, the round cheeks, the face tube from the cranium to the muzzle's root */
  cranium: V3
  jowl: { c: V3; r: V3 }
  faceR: N2
  /** the brow over each eye (head-local, the left; mirrored) */
  brow: { c: V3; r: V3 }
  /** the muzzle (head-local): from x0 (its root, in the face) to x1, its axis at height y turned up `pitch` from the
   * head's x, its half-height and half-width, and how much it thickens toward the face (`root` over `rootLen` × its
   * length) */
  snout: { x0: number; x1: number; y: number; pitch: number; ry: number; rz: number; root: number; rootLen: number }
  /** the proboscis, running on from the muzzle: its spine in muzzle-local [along (from the muzzle's root), down] and
   * radii, the first point inside the muzzle's end */
  trunk: { pts: N2[]; r: number[] }
  ear: EarSpec
  /** legs: fore and hind x, z either side, the hip and knee heights, radii hip → knee → pastern */
  foreX: number
  hindX: number
  legZ: number
  hipY: number
  kneeY: number
  foreR: [number, number, number]
  hindR: [number, number, number]
  /** the foot: its top, radius at the top and at the sole, and the toes' size */
  hoof: { top: number; rTop: number; rSole: number; toe: number }
  /** the tail's line and radii (root first, in the rump) */
  tail: V3[]
  tailR: number[]
  /** the crest: a ridge along the topline from head-local x `from` on the crown back to design x `to`, its radius at
   * the crown, the peak and the end (`peak` along it), and how far it stands proud (× its radius) */
  mane: { from: number; r: [number, number, number]; peak: number; proud: number; to: number }
  /** the crest's bristle cards: how many, their length and width (real), curl, lift (rad), rows */
  cards: { n: number; len: number; width: number; curl: number; lift: number; rows: number }
  /** the eye's size (real Eye scale) and its direction from the cranium's centre (head-local) */
  eye: number
  eyeDir: V3
  /** pivots: the neck bends at the shoulders, the head at the back of the skull */
  neckPivot: V3
  poll: V3
}

/** The shape — the real Baird's tapir, the photos' proportions (brevard.jpg, belize-side.jpg): a heavy pear-shaped
 * barrel, the back arching to its highest over the loins and the round rump higher than the withers, a deep chest, short
 * stout legs ≈ 0.42 of the withers, a short thick neck, the head ≈ 0.4 of nose-to-rump carried low, the muzzle running
 * on into the drooping proboscis, small oval ears ≈ 0.3 of the head's length. */
const SHAPE: Shape = {
  size: 1.75,
  chest: [0.22, 0.47, 0],
  rump: [-0.36, 0.5, 0],
  barrelR: [0.19, 0.21],
  withers: { c: [0.18, 0.52, 0], r: [0.2, 0.15, 0.16] },
  back: { c: [-0.14, 0.56, 0], r: [0.32, 0.15, 0.2] },
  belly: { c: [-0.06, 0.43, 0], r: [0.36, 0.17, 0.22] },
  haunch: { c: [-0.37, 0.5, 0.07], r: [0.2, 0.2, 0.13] },
  neck: [
    [0.28, 0.51, 0],
    [0.42, 0.51, 0],
  ],
  neckR: [0.16, 0.12],
  head: [0.53, 0.49, 0],
  pitch: -0.36,
  headK: 1.0,
  cranium: [0.135, 0.118, 0.098],
  jowl: { c: [-0.02, -0.055, 0], r: [0.115, 0.09, 0.098] },
  faceR: [0.1, 0.08],
  brow: { c: [0.06, 0.05, 0.06], r: [0.06, 0.022, 0.035] },
  snout: { x0: 0.1, x1: 0.3, y: -0.035, pitch: 0.02, ry: 0.056, rz: 0.052, root: 0.4, rootLen: 0.9 },
  trunk: {
    pts: [
      [0.16, 0.0],
      [0.22, -0.006],
      [0.27, -0.025],
      [0.3, -0.058],
      [0.308, -0.085],
    ],
    r: [0.054, 0.047, 0.04, 0.035, 0.033],
  },
  ear: { len: 0.155, w: 0.064, tip: 0.056, thick: [0.02, 0.012], root: [-0.075, 0.085, 0.07], dir: [-0.28, 0.85, 0.42], facing: [0.85, 0.05, 0.5], cupW: 0.66, cupDepth: 0.013, curl: 1.3 },
  foreX: 0.2,
  hindX: -0.38,
  legZ: 0.115,
  hipY: 0.42,
  kneeY: 0.17,
  foreR: [0.085, 0.052, 0.045],
  hindR: [0.11, 0.056, 0.045],
  hoof: { top: 0.05, rTop: 0.045, rSole: 0.05, toe: 1 },
  tail: [
    [-0.55, 0.6, 0],
    [-0.6, 0.56, 0],
    [-0.615, 0.51, 0],
  ],
  tailR: [0.032, 0.024, 0.016],
  mane: { from: -0.06, r: [0.014, 0.024, 0.01], peak: 0.45, proud: 0.4, to: 0.2 },
  cards: { n: 10, len: 0.045, width: 0.02, curl: 0.25, lift: 0.45, rows: 1 },
  eye: 0.52,
  eyeDir: [0.38, 0.3, 0.87],
  neckPivot: [0.28, 0.51, 0],
  poll: [0.46, 0.55, 0],
}

// ── the design: every number derived from the shape ───────────────────────────
const LEGS = ['FL', 'FR', 'BL', 'BR'] as const
type LegKey = (typeof LEGS)[number]
const legSide = (k: LegKey) => (k === 'FL' || k === 'BL' ? 1 : -1)

function design(S: Shape) {
  const K = S.headK
  const hc = Math.cos(S.pitch)
  const hs = Math.sin(S.pitch)
  /** head-local (x forward along the head, y up, z left) → design space */
  const hdir = (l: V3): V3 => [l[0] * hc - l[1] * hs, l[0] * hs + l[1] * hc, l[2]]
  const hat = (l: V3): V3 => add(S.head, hdir(l), K)
  const hr = (r: V3): V3 => mul(r, K)
  const hlocal = (p: V3): V3 => {
    const q = mul(sub(p, S.head), 1 / K)
    return [q[0] * hc + q[1] * hs, -q[0] * hs + q[1] * hc, q[2]]
  }
  const HEAD_AXES: [V3, V3, V3] = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]
  const SN = S.snout
  const SN_LEN = SN.x1 - SN.x0
  const spc = Math.cos(SN.pitch)
  const sps = Math.sin(SN.pitch)
  /** muzzle-local (x along it from its root, y up, z left) → head-local, and back */
  const snoutToHead = (s: V3): V3 => [SN.x0 + s[0] * spc - s[1] * sps, SN.y + s[0] * sps + s[1] * spc, s[2]]
  const headToSnout = (l: V3): V3 => {
    const dx = l[0] - SN.x0
    const dy = l[1] - SN.y
    return [dx * spc + dy * sps, -dx * sps + dy * spc, l[2]]
  }
  const SNOUT_DIR = hdir([spc, sps, 0])
  /** the muzzle's radius factor along it: thicker toward the face */
  const grow = (s: number) => 1 + SN.root * (1 - smooth(0, SN.rootLen * SN_LEN, s))
  /** the proboscis' spine (design space) and its radii (design) */
  const trunkPts: V3[] = S.trunk.pts.map(([s, y]) => hat(snoutToHead([s, y, 0])))
  const trunkR = S.trunk.r.map((r) => r * K)
  /** the proboscis' bone chain: from the muzzle's axis a little behind its end, through the proboscis' spine */
  const chain: V3[] = [hat(snoutToHead([SN_LEN - 0.07, 0, 0])), ...trunkPts]
  const chainCum = [0]
  for (let i = 1; i < chain.length; i++) chainCum.push(chainCum[i - 1]! + Math.hypot(...sub(chain[i]!, chain[i - 1]!)))
  const chainLen = chainCum[chainCum.length - 1]!
  const chainAt = (s: number): V3 => {
    let i = 1
    while (i < chain.length - 1 && chainCum[i]! < s) i++
    const t = Math.min(1, Math.max(0, (s - chainCum[i - 1]!) / (chainCum[i]! - chainCum[i - 1]! || 1)))
    return add(chain[i - 1]!, sub(chain[i]!, chain[i - 1]!), t)
  }
  /** the arc length along the chain of the spine point nearest p, and p's distance from the spine */
  const chainS = (p: V3): N2 => {
    let bd = Infinity
    let bs = 0
    for (let i = 1; i < chain.length; i++) {
      const a = chain[i - 1]!
      const ab = sub(chain[i]!, a)
      const L = dot(ab, ab) || 1
      const raw = dot(sub(p, a), ab) / L
      const k = i === 1 ? Math.min(1, raw) : Math.min(1, Math.max(0, raw))
      const dd = Math.hypot(...sub(add(a, ab, k), p))
      if (dd < bd) {
        bd = dd
        bs = chainCum[i - 1]! + k * Math.sqrt(L)
      }
    }
    return [bs, bd]
  }
  /** the mouth's corners: just in front of the muzzle's root */
  const corner = SN.x0 + 0.025
  /** the lower jaw (head-local): an oval bar from deep in the cheeks forward under the muzzle to near its end (the
   * lower lip, under the proboscis' root), its top tucked just under the muzzle's underside */
  const jb = snoutToHead([SN_LEN * 0.8, -SN.ry * grow(SN_LEN * 0.8) - 0.034, 0])
  const LOWER_JAW = { a: [SN.x0 - 0.1, jb[1] - 0.035] as N2, b: [jb[0], jb[1]] as N2, ry: [0.062, 0.024] as N2, rz: [0.078, 0.036] as N2, k: 0.06 }
  /** the mouth line's control rows: [head-local x, angle below the side direction, groove radius], the corner first */
  const MOUTH_CTRL: [number, number, number][] = [0, 1, 2, 3, 4].map((i) => [corner + ((SN.x1 - 0.05 - corner) * i) / 4, [-0.86, -0.9, -0.95, -1.02, -1.12][i]!, [0.0082, 0.0086, 0.009, 0.009, 0.009][i]!])
  const MOUTH_FRONT = { x: SN.x1 - 0.06, th: 0.9, drop: -2.0, steps: 10, r: 0.0088 }
  /** the slit (the cerdo's): half-height at the lips, growth inward, caps, where it closes at the corners */
  const SLIT = { h: 0.0098, grow: 0.4, hMax: 0.03, hMaxDown: 0.012, back: corner + 0.007, close: 0.025, k: 0.01 }
  const JAW = { ramp: 0.004, rampBack: 0.06, fade: [corner - 0.025, corner + 0.05] as N2, part: 0.006 }
  /** the jaw's hinge (head-local): at the mouth's corners, a little above the slit */
  const axisY = (x: number) => SN.y + (x - SN.x0) * Math.tan(SN.pitch)
  const JAW_HINGE: V3 = [corner + 0.005, axisY(corner) - 0.75 * SN.ry, 0]
  return { S, K, hdir, hat, hr, hlocal, HEAD_AXES, SN, SN_LEN, spc, sps, snoutToHead, headToSnout, SNOUT_DIR, grow, trunkPts, trunkR, chain, chainLen, chainAt, chainS, corner, LOWER_JAW, MOUTH_CTRL, MOUTH_FRONT, SLIT, JAW, JAW_HINGE }
}
type Design = ReturnType<typeof design>

/** hip → knee → the pastern above the foot; the hind legs from the haunch a little forward (the stifle), back to the
 * hock, forward again to the foot */
function legPts(D: Design, k: LegKey): V3[] {
  const S = D.S
  const hind = k[0] === 'B'
  const x = hind ? S.hindX : S.foreX
  const z = S.legZ * legSide(k)
  return [
    [x + (hind ? 0.06 : 0), S.hipY + (hind ? 0.04 : 0), z],
    [x + (hind ? -0.06 : 0.006), S.kneeY + (hind ? 0.04 : 0), z],
    [x + 0.01, 0.07, z],
  ]
}
const legR = (D: Design, k: LegKey) => (k[0] === 'B' ? D.S.hindR : D.S.foreR)

// ── ears ────────────────────────────────────────────────────────────────────
interface Ear {
  part: Part
  solid: Part
  base: V3
  dir: V3
}
/** the cup's depth along the ear (0 root … 1 tip) */
const earCupEnv = (u: number) => smooth(0.1, 0.36, u) * (1 - smooth(0.72, 0.96, u))
/** the tip's closing (1 … 0 over the last fifth): a round oval tip */
const earEnd = (u: number) => {
  const k = Math.min(1, Math.max(0, (u - 0.72) / 0.28))
  return Math.sqrt(1 - k * k)
}
const EAR_OUTER = 0.6

/**
 * One ear (the jabalí's leaf made an upright oval): rooted high on the back corner of the skull, cupped forward.
 * PartInfo: t along it (0 root … 1 tip), a through it (+1 the cupped front face), r across (over the half-width).
 */
function earPart(D: Design, side: 1 | -1): Ear {
  const E = D.S.ear
  const K = D.K
  const len = E.len * K
  const w0 = E.w * K
  const tip = E.tip * K
  const th: N2 = [E.thick[0] * K, E.thick[1] * K]
  const bury = 0.035 * K
  const earW = (u: number) => {
    const b = Math.min(1, Math.max(0, (u + 0.02) / 0.3))
    // an oval: narrow at the root, fullest a little past the middle, round at the tip
    return (w0 + (tip - w0) * u) * earEnd(u) * (0.55 + 0.45 * Math.sqrt(1 - (1 - b) ** 2))
  }
  const earT = (u: number) => (th[0] + (th[1] - th[0]) * u) * (0.45 + 0.55 * earEnd(u))
  const earSpan = (u: number, k: number): N2 => {
    const W = earW(u) * k
    const out = W * (EAR_OUTER + (1 - EAR_OUTER) * smooth(0, 0.55, u))
    return [(out - W) / 2, (out + W) / 2]
  }
  const base = D.hat([E.root[0], E.root[1], E.root[2] * side])
  const d0 = norm(D.hdir([E.dir[0], E.dir[1], E.dir[2] * side]))
  const f0 = norm(tangent(D.hdir([E.facing[0], E.facing[1], E.facing[2] * side]), d0))
  const sw = cross(d0, f0)
  const s0 = sw[2] * side < 0 ? mul(sw, -1) : sw
  const a = add(base, d0, -bury)
  const local = (x: number, y: number, z: number) => {
    const r = sub([x, y, z], a)
    const u = dot(r, d0) - bury
    const along = Math.min(len, Math.max(0, u))
    const q = sub(r, mul(d0, along + bury))
    const v = dot(q, s0)
    return { u, v, w: dot(q, f0) - E.curl * v * v }
  }
  const solidDist = (x: number, y: number, z: number) => {
    const { u, v, w } = local(x, y, z)
    const uc = Math.min(1, Math.max(0, u / len))
    const T = earT(uc)
    const [c, W] = earSpan(uc, u < 0 ? 0.4 + 0.6 * smooth(-bury, 0, u) : 1)
    const e = Math.max(0, W - T)
    const b = 0.02 * K * (1 - 0.6 * uc) * Math.max(0, 1 - ((v - c) / Math.max(W, 1e-3)) ** 2) * 0.5
    const d2 = Math.hypot(Math.max(0, Math.abs(v - c) - e), w + b) - T - b
    const dt = u - len
    const d = Math.min(Math.max(d2, dt), 0) + Math.hypot(Math.max(d2, 0), Math.max(dt, 0))
    return Math.max(d, -(u + bury)) * 0.9
  }
  const cupDist = (x: number, y: number, z: number) => {
    const { u, v, w } = local(x, y, z)
    const uc = Math.min(1, Math.max(0, u / len))
    const [c, W] = earSpan(uc, 1)
    const wc = W * E.cupW
    const depth = E.cupDepth * K * earCupEnv(uc) * Math.max(0, 1 - ((v - c) / Math.max(wc, 1e-3)) ** 2)
    return Math.max(Math.abs(v - c) - wc, earT(uc) - depth - w, -u)
  }
  const info = (x: number, y: number, z: number, out: PartInfo) => {
    const { u, v, w } = local(x, y, z)
    const uc = Math.min(1, Math.max(0, u / len))
    out.t = uc
    out.a = w / earT(uc)
    const [c, W] = earSpan(uc, 1)
    out.r = Math.abs(v - c) / Math.max(W, 1e-3)
  }
  const bc = add(base, d0, len / 2)
  const br = len / 2 + w0 + bury + 0.02
  const name = side === 1 ? 'earL' : 'earR'
  const solid: Part = { name, k: 0.05, bc, br, dist: solidDist, info }
  return { part: { ...solid, dist: (x, y, z) => -smin(-solidDist(x, y, z), cupDist(x, y, z), 0.006) }, solid, base, dir: d0 }
}

// ── head parts ─────────────────────────────────────────────────────────────
/** The lower jaw: an oval-sectioned bar tapering from a to b in the head's middle plane (the cerdo's). */
function lowerJawPart(D: Design): Part {
  const { a, b, ry, rz } = D.LOWER_JAW
  const ax = b[0] - a[0]
  const ay = b[1] - a[1]
  const L = Math.hypot(ax, ay)
  const c = D.hat([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0])
  return {
    name: 'chin',
    k: D.LOWER_JAW.k,
    bc: c,
    br: (L / 2 + Math.max(...rz, ...ry) + 0.03) * D.K,
    dist(px, py, pz) {
      const l = D.hlocal([px, py, pz])
      const s = ((l[0] - a[0]) * ax + (l[1] - a[1]) * ay) / L
      const t = Math.min(1, Math.max(0, s / L))
      const h = ry[0] + (ry[1] - ry[0]) * t
      const w = rz[0] + (rz[1] - rz[0]) * t
      const cy = a[1] + ay * t
      const cx = a[0] + ax * t
      const across = (-(l[0] - cx) * ay + (l[1] - cy) * ax) / L
      const past = s < 0 ? s : s > L ? s - L : 0
      return (Math.hypot(across / h, l[2] / w, past / h) - 1) * Math.min(h, w) * D.K
    },
    info(px, py, pz, out) {
      const l = D.hlocal([px, py, pz])
      out.t = Math.min(1, Math.max(0, ((l[0] - a[0]) * ax + (l[1] - a[1]) * ay) / (L * L)))
      out.a = Math.atan2(l[2], -(l[1] - a[1]))
      out.r = 0
    },
  }
}

/** The muzzle: an oval tube tapering from the face to its rounded end, where the proboscis runs on. PartInfo: t along
 * it (0 the root … 1 the end), a round it (0 = down), r its radial fraction. */
function snoutPart(D: Design): Part {
  const { ry, rz } = D.SN
  const len = D.SN_LEN
  const rm = Math.min(ry, rz)
  const cyl = (s: V3) => {
    const g = D.grow(s[0])
    const q = Math.hypot(s[1] / (ry * g), s[2] / (rz * g))
    const dr = (q - 1) * rm * g
    const dd = Math.abs(s[0] - len / 2) - len / 2
    return Math.min(Math.max(dr, dd), 0) + Math.hypot(Math.max(dr, 0), Math.max(dd, 0))
  }
  const c = D.hat(D.snoutToHead([len / 2, 0, 0]))
  return {
    name: 'snout',
    k: 0.04,
    bc: c,
    br: (len / 2 + Math.max(ry, rz) * (1 + D.SN.root) + 0.03) * D.K,
    dist(px, py, pz) {
      return cyl(D.headToSnout(D.hlocal([px, py, pz]))) * D.K
    },
    info(px, py, pz, out) {
      const s = D.headToSnout(D.hlocal([px, py, pz]))
      out.t = s[0] / len
      out.a = Math.atan2(s[2], -s[1])
      out.r = Math.hypot(s[1] / ry, s[2] / rz)
    },
  }
}

/** The proboscis: a tapering tube along its spine from inside the muzzle's end, drooping, with a blunt round tip. */
function trunkPart(D: Design): Part {
  return tube('trunk', D.trunkPts, D.trunkR, 0.035)
}

/** Everything but the crest ridge (which is laid along this body's own topline). */
function bodyParts(D: Design): Part[] {
  const S = D.S
  const parts: Part[] = []
  parts.push(tube('torso', [S.chest, S.rump], S.barrelR, 0))
  parts.push(ellipsoid('belly', S.belly.c, S.belly.r, 0.1))
  parts.push(ellipsoid('back', S.back.c, S.back.r, 0.1))
  parts.push(ellipsoid('withers', S.withers.c, S.withers.r, 0.1))
  for (const side of [1, -1]) parts.push(ellipsoid(side === 1 ? 'hipL' : 'hipR', [S.haunch.c[0], S.haunch.c[1], S.haunch.c[2] * side], S.haunch.r, 0.07))
  parts.push(tube('neck', S.neck, S.neckR, 0.1))
  parts.push(ellipsoid('cranium', S.head, D.hr(S.cranium), 0.1, D.HEAD_AXES))
  parts.push(ellipsoid('jowl', D.hat(S.jowl.c), D.hr(S.jowl.r), 0.08, D.HEAD_AXES))
  // the face: from the cranium forward, tapering into the muzzle's root
  const rootR = D.SN.ry * (1 + D.SN.root) * 1.02
  parts.push(tube('face', [D.hat([0.0, -0.012, 0]), D.hat(D.snoutToHead([0.03, 0, 0]))], [S.faceR[0] * D.K, Math.max(S.faceR[1], rootR) * D.K], 0.07, D.hdir([0, 1, 0])))
  for (const side of [1, -1]) parts.push(ellipsoid(side === 1 ? 'browL' : 'browR', D.hat([S.brow.c[0], S.brow.c[1], S.brow.c[2] * side]), D.hr(S.brow.r), 0.04, D.HEAD_AXES))
  parts.push(snoutPart(D))
  parts.push(trunkPart(D))
  parts.push(lowerJawPart(D))
  for (const e of [earPart(D, 1), earPart(D, -1)]) parts.push(e.part)
  // the stub tail's root blends into the rump; its tip hangs free
  parts.push(tube('tailRoot', S.tail.slice(0, 2), S.tailR.slice(0, 2), 0.03))
  parts.push(tube('tail', S.tail.slice(1), S.tailR.slice(1), 0.006))
  for (const k of LEGS) {
    parts.push(tube(`leg${k}`, legPts(D, k), legR(D, k), 0.05))
    parts.push(footPart(D, k))
  }
  return parts
}

/** The foot: a short round column to a flat sole, with the toes round its front (4 on a fore foot, the fourth small and
 * set back on the outside; 3 on a hind foot). PartInfo: t = 1 on a toe, 0 on the foot. */
function footPart(D: Design, k: LegKey): Part {
  const S = D.S
  const H = S.hoof
  const [x, , z] = legPts(D, k)[2]!
  const fore = k[0] === 'F'
  const side = legSide(k)
  const col = tube(`foot${k}`, [[x + 0.004, 0.022, z], [x, H.top + 0.02, z]], [H.rSole, H.rTop], 0.02)
  const tr = 0.021 * H.toe
  const angles = fore ? [-0.75, -0.18, 0.4, 1.15] : [-0.6, 0, 0.6]
  const toes = angles.map((a, i) => {
    const last = fore && i === 3
    const r = H.rSole * (last ? 0.72 : 0.86)
    const c: V3 = [x + 0.004 + Math.cos(a) * r, 0.022, z + Math.sin(a) * r * side]
    return ellipsoid('toe', c, [tr * (last ? 0.75 : 1), tr * (last ? 0.85 : 1.05), tr * (last ? 0.7 : 0.85)], 0, [norm([Math.cos(a), 0, Math.sin(a) * side]), [0, 1, 0], norm([-Math.sin(a) * side, 0, Math.cos(a)])])
  })
  const toeDist = (px: number, py: number, pz: number) => {
    let m = Infinity
    for (const t of toes) m = Math.min(m, t.dist(px, py, pz))
    return m
  }
  return {
    name: `hoof${k}`,
    k: 0.02,
    bc: col.bc,
    br: col.br + 0.04,
    dist(px, py, pz) {
      const d = smin(col.dist(px, py, pz), toeDist(px, py, pz), 0.008)
      // the sole cut flat
      return -smin(-d, py, 0.006)
    },
    info(px, py, pz, out) {
      out.t = toeDist(px, py, pz) < col.dist(px, py, pz) + 0.003 ? 1 : 0
      out.a = 0
      out.r = 0
    },
  }
}

const LEG_UNION_K = 0.008
const LEG_K = { fore: 0.05, hind: 0.08 }
/** The body's field: the rest blended, the legs joined to each other with a hair of blend, then onto the body. */
function tapirField(parts: Part[]): Field {
  const isLeg = (q: Part) => q.name.startsWith('leg') || q.name.startsWith('hoof')
  const body = fieldOf(parts.filter((q) => !isLeg(q)))
  const legs = LEGS.map((k) => [parts.find((q) => q.name === `leg${k}`)!, parts.find((q) => q.name === `hoof${k}`)!] as const)
  return (x, y, z) => {
    const b = body(x, y, z)
    let l = Infinity
    for (const [leg, hoof] of legs) {
      if (Math.hypot(x - leg.bc[0], y - leg.bc[1], z - leg.bc[2]) - leg.br > 0.15) continue
      l = smin(l, smin(leg.dist(x, y, z), hoof.dist(x, y, z), hoof.k), LEG_UNION_K)
    }
    return smin(b, l, LEG_K.fore + (LEG_K.hind - LEG_K.fore) * smooth(0.0, -0.15, x))
  }
}

/** The crest ridge: the plain body's topline sampled at z = 0 from the crown back along the neck, sunk in so the ridge
 * stands `proud` × its radius over it. Returns the ridge and its top line. */
function maneRidge(D: Design, plain: Field): { part: Part; top: V3[]; u: number[] } {
  const M = D.S.mane
  const x0 = D.hat([M.from, 0.1, 0])[0]
  const x1 = M.to
  const n = 16
  const pts: V3[] = []
  const radii: number[] = []
  const top: V3[] = []
  const us: number[] = []
  for (let i = 0; i <= n; i++) {
    const u = i / n
    const x = x0 + (x1 - x0) * u
    const { p, n: nn } = hitSurface(plain, [x, 1.4, 0], [0, -1, 0], 1.4)
    const r = u < M.peak ? M.r[0] + (M.r[1] - M.r[0]) * smooth(0, M.peak, u) : M.r[1] + (M.r[2] - M.r[1]) * smooth(M.peak, 1, u)
    // (the ends taper to nothing, so the ridge grows out of the crown and fades on the withers)
    const env = smooth(0, 0.12, u) * smooth(1, 0.85, u)
    const rr = Math.max(0.004, r * (0.35 + 0.65 * env))
    pts.push(add(p, norm(nn), -rr * (1 - M.proud)))
    radii.push(rr)
    top.push(add(p, norm(nn), rr * M.proud))
    us.push(u)
  }
  return { part: tube('mane', pts, radii, 0.05), top, u: us }
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['body', 'back', 'cream', 'lips', 'rim', 'nose', 'socks', 'hoof', 'stripe', 'spot', 'saddle', 'band1', 'band2'] as const
export type Region = (typeof REGIONS)[number]
export interface PaletteSpec {
  colors: Record<Region, Rgb>
  /** the share of the body's tiles a shade lighter or darker (a soft mottle) */
  mottle: number
  /** the calf's cream stripes and rows of spots along the barrel (palette B) */
  stripes: boolean
  /** the Malayan saddle over the back and rump, edged by two bands (palette C) */
  saddle: boolean
  /** ink: the ear cups, the lips' inner rim, the plum edge, the dark inside */
  ink: [Rgb, Rgb, Rgb, Rgb]
}
const PALETTES: Record<TapirPalette, PaletteSpec> = {
  // A — Baird's own colours: a dusky grey-brown coat, the back a shade darker, a cream throat, cheeks and chin, white
  // ear rims, the bare proboscis tip and toes darker
  A: {
    colors: {
      body: [0x6c, 0x60, 0x5a],
      back: [0x55, 0x4a, 0x47],
      cream: [0xe2, 0xd2, 0xb4],
      lips: [0xec, 0xe0, 0xc6],
      rim: [0xfa, 0xf6, 0xee],
      nose: [0x3a, 0x30, 0x30],
      socks: [0x4c, 0x42, 0x40],
      hoof: [0x2e, 0x26, 0x24],
      stripe: [0x6c, 0x60, 0x5a],
      spot: [0x6c, 0x60, 0x5a],
      saddle: [0x6c, 0x60, 0x5a],
      band1: [0x6c, 0x60, 0x5a],
      band2: [0x6c, 0x60, 0x5a],
    },
    mottle: 0.12,
    stripes: false,
    saddle: false,
    ink: [
      [0x3e, 0x34, 0x34],
      [0xb8, 0x8a, 0x86],
      [0x52, 0x26, 0x26],
      [0x1c, 0x0e, 0x0e],
    ],
  },
  // B — the calf's watermelon coat: chestnut with cream stripes and rows of cream spots along the body, a cream
  // throat and white ear rims
  B: {
    colors: {
      body: [0x8e, 0x4c, 0x2c],
      back: [0x74, 0x3c, 0x24],
      cream: [0xf0, 0xdc, 0xb6],
      lips: [0xf4, 0xe4, 0xc4],
      rim: [0xfc, 0xf6, 0xea],
      nose: [0x4c, 0x2c, 0x24],
      socks: [0x70, 0x3a, 0x22],
      hoof: [0x36, 0x22, 0x1c],
      stripe: [0xf4, 0xe2, 0xbc],
      spot: [0xfa, 0xec, 0xcc],
      saddle: [0x8e, 0x4c, 0x2c],
      band1: [0x8e, 0x4c, 0x2c],
      band2: [0x8e, 0x4c, 0x2c],
    },
    mottle: 0.1,
    stripes: true,
    saddle: false,
    ink: [
      [0x5a, 0x30, 0x24],
      [0xc8, 0x88, 0x7c],
      [0x5e, 0x22, 0x1e],
      [0x20, 0x0c, 0x0a],
    ],
  },
  // C — fiesta Malayan: the front half, head and legs charcoal-black, a big white saddle over the back and rump, edged
  // in front by a marigold and a fuchsia band; white lips and ear rims
  C: {
    colors: {
      body: [0x2a, 0x28, 0x30],
      back: [0x2a, 0x28, 0x30],
      cream: [0x2a, 0x28, 0x30],
      lips: [0x9a, 0x96, 0x98],
      rim: [0xfa, 0xf8, 0xf2],
      nose: [0x18, 0x16, 0x1c],
      socks: [0x22, 0x20, 0x28],
      hoof: [0x16, 0x14, 0x18],
      stripe: [0x2a, 0x28, 0x30],
      spot: [0x2a, 0x28, 0x30],
      saddle: [0xf6, 0xf2, 0xea],
      band1: [0xf7, 0xae, 0x1e],
      band2: [0xe0, 0x2a, 0x8a],
    },
    mottle: 0.1,
    stripes: false,
    saddle: true,
    ink: [
      [0x14, 0x12, 0x18],
      [0xb0, 0x7c, 0x88],
      [0x4a, 0x1c, 0x2c],
      [0x14, 0x08, 0x0e],
    ],
  },
}
export const paletteOf = (p: TapirPalette) => PALETTES[p]
export const BARE_REGIONS: Region[] = ['hoof', 'nose']
export const TAPIR_PAPER = (palette: TapirPalette, tileScale = 1): Paper => ({
  colors: REGIONS.map((r) => PALETTES[palette].colors[r]),
  tileW: TILE_W * tileScale,
  tileH: TILE_H * tileScale,
  vox: VOX,
})
/** a share (× the palette's `mottle`) of the outline flaps a shade lighter than the tiles under them */
const MOTTLE = 1.08

/** The ink bands, from the paper down: the ear cups' tone, the lips' inner rim, a plum edge, the dark inside. */
const EAR_INK_BELOW = 0.0046
export function mouthInk(palette: TapirPalette): Ink {
  const [ear, rim, plum, dark] = PALETTES[palette].ink
  return [
    { below: EAR_INK_BELOW, color: ear },
    { below: 0.0036, color: rim },
    { below: 0.0028, color: plum },
    { below: -0.0045, color: dark },
  ]
}

const BODY_PARTS = new Set(['torso', 'belly', 'back', 'withers', 'hipL', 'hipR', 'tailRoot'])
const HEAD_PARTS = new Set(['cranium', 'jowl', 'face', 'chin', 'browL', 'browR', 'snout'])
/** the calf's markings along the barrel (palette B): rows at a height fraction (0 the belly line … 1 the back line),
 * each a stripe broken into long dashes or a row of spots (real units: a stripe two tile rows tall, spots ≥ 2×2 tiles) */
const CALF_ROWS: { h: number; kind: 'stripe' | 'spot'; phase: number }[] = [
  { h: 0.84, kind: 'stripe', phase: 0.1 },
  { h: 0.65, kind: 'spot', phase: 0.0 },
  { h: 0.46, kind: 'stripe', phase: 0.55 },
  { h: 0.27, kind: 'spot', phase: 0.5 },
]
const CALF = { stripeH: 0.025, dash: 0.36, gap: 0.06, spotR: 0.044, spotGap: 0.15 }
/** the saddle (palette C, real units): its front edge a slanted plane behind the shoulders (leaning back as it goes
 * down), each edging band two tile columns wide */
const SADDLE = { lean: 0.35, band: 0.064 }
/** the lips' paint: within this of the mouth's line (design units) */
const LIP_W = 0.017
/** the proboscis' bare tip: this far back from its end (head units) */
const NOSE_TIP = 0.012
/** the cream cheek patch (head-local): an oval low on the cheek and chin, its edge following the jowl's round */
const CREAM = { c: [0.04, -0.135] as N2, r: [0.21, 0.115] as N2 }

function painter(D: Design, P: PaletteSpec, mane: Part, mouth: V3[], tipEnd: V3, tipDir: V3) {
  const S = D.S
  const G = S.size
  /** the height fraction at p (0 the belly line … 1 the back line), between straight back and belly lines from the
   * withers' top and the brisket to the rump's top and bottom */
  const top0 = S.rump[1] + S.barrelR[1]
  const top1 = S.withers.c[1] + S.withers.r[1] * 0.9
  const bot0 = S.rump[1] - S.barrelR[1]
  const bot1 = S.belly.c[1] - S.belly.r[1]
  const heightAt = (p: V3) => {
    const t = Math.min(1, Math.max(0, (p[0] - S.rump[0]) / (S.chest[0] - S.rump[0])))
    const top = top0 + (top1 - top0) * t
    const bot = bot0 + (bot1 - bot0) * t
    return { h: (p[1] - bot) / Math.max(0.05, top - bot), span: top - bot }
  }
  // the markings' run along the barrel: from the haunch's back to just behind the shoulder
  const runBack = S.rump[0] - S.barrelR[1] * 0.7
  const runFront = S.chest[0] + 0.02
  /** the saddle's front edge (design x at height y): behind the withers, leaning back as it goes down */
  const edgeX = (y: number) => S.withers.c[0] - S.withers.r[0] * 0.55 + SADDLE.lean * (y - top1)
  const neckDir = norm(sub(S.neck[1], S.neck[0]))
  const neckLen = Math.hypot(...sub(S.neck[1], S.neck[0]))
  const nearMouth = (p: V3) => {
    let m = Infinity
    for (let i = 0; i < mouth.length; i += 2) m = Math.min(m, Math.hypot(...sub(mouth[i]!, p)))
    return m
  }
  const mouthC = mul(mouth.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 1 / mouth.length)
  const pollX = D.hlocal(S.poll)[0]
  return (name: string, info: PartInfo, p: V3, pr: V3, cell: [number, number, number]): Region => {
    void cell
    if (name.startsWith('hoof')) return info.t > 0.5 && p[1] < S.hoof.top ? 'hoof' : 'socks'
    if (name.startsWith('leg')) return p[1] < S.kneeY - 0.02 ? 'socks' : P.saddle && name.startsWith('legB') && p[1] > S.hipY - 0.06 ? 'saddle' : 'body'
    if (name === 'tail' || name === 'tailRoot') return P.saddle ? 'saddle' : 'back'
    if (name === 'earL' || name === 'earR') return info.t > 0.3 && (info.r > 0.8 || info.t > 0.9) ? 'rim' : 'body'
    if (name === 'trunk') return dot(sub(p, tipEnd), tipDir) > -NOSE_TIP * D.K ? 'nose' : 'body'
    if (name === 'mane' || mane.dist(...p) < 0.01) return P.saddle ? 'body' : 'back'
    const l = D.hlocal(p)
    if (HEAD_PARTS.has(name) || (name === 'neck' && l[0] > pollX)) {
      // the lower lip: a band along the mouth and the chin's front
      if (name === 'chin' && Math.hypot(...sub(p, mouthC)) < 0.2 && (nearMouth(p) < LIP_W * 1.6 || l[0] > S.snout.x0 + 0.13)) return 'lips'
      if (name === 'chin' || ((l[0] - CREAM.c[0]) / CREAM.r[0]) ** 2 + ((l[1] - CREAM.c[1]) / CREAM.r[1]) ** 2 < 1) return 'cream'
      return 'body'
    }
    if (name === 'neck') {
      // the throat: the neck's underside, cream on into the chest's top
      const t = Math.min(1, Math.max(0, dot(sub(p, S.neck[0]), neckDir) / neckLen))
      const ax = add(S.neck[0], neckDir, t * neckLen)
      const r = S.neckR[0] + (S.neckR[1] - S.neckR[0]) * t
      if (p[1] - ax[1] < -0.3 * r && t > 0.15) return 'cream'
      if (p[1] - ax[1] > 0.7 * r) return P.saddle ? 'body' : 'back'
      return 'body'
    }
    if (BODY_PARTS.has(name)) {
      const { h, span } = heightAt(p)
      if (P.saddle) {
        const ex = edgeX(p[1])
        const dx = (p[0] - ex) * G
        if (dx < 0) return 'saddle'
        if (dx < SADDLE.band) return 'band1'
        if (dx < 2 * SADDLE.band) return 'band2'
        return 'body'
      }
      if (P.stripes && p[0] > runBack && p[0] < runFront) {
        const along = (p[0] - runBack) * G
        const runLen = (runFront - runBack) * G
        for (const row of CALF_ROWS) {
          const dy = (h - row.h) * span * G
          if (row.kind === 'stripe') {
            if (Math.abs(dy) > CALF.stripeH) continue
            const period = CALF.dash + CALF.gap
            const u = (((along / period + row.phase) % 1) + 1) % 1
            // (the ends of the run tapered off: no stripe right at the haunch's back or the shoulder)
            if (u * period < CALF.dash && along > 0.04 && along < runLen - 0.04) return 'stripe'
          } else {
            const k = Math.round(along / CALF.spotGap - row.phase)
            const cx = (k + row.phase) * CALF.spotGap
            if (cx < 0.05 || cx > runLen - 0.05) continue
            if (Math.hypot(along - cx, dy) < CALF.spotR) return 'spot'
          }
        }
      }
      if (h > 0.86) return 'back'
      return 'body'
    }
    void pr
    return 'body'
  }
}

function paint(parts: Part[], G: number, minR: V3, dims: V3, regionOf: ReturnType<typeof painter>): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const pr: V3 = [minR[0] + (i + 0.5) * VOX, minR[1] + (j + 0.5) * VOX, minR[2] + (k + 0.5) * VOX]
        const p = mul(pr, 1 / G)
        let best = (VOX * 3) / G
        let part: Part | null = null
        for (const q of parts) {
          if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > best) continue
          const d = q.dist(...p)
          if (d < best) {
            best = d
            part = q
          }
        }
        if (!part) continue
        part.info(...p, info)
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(part.name, info, p, pr, [i, j, k]))
      }
  return { data, min: minR, dims }
}

export function regionAt(tiles: Tiles, p: V3): Region {
  const [ni, nj, nk] = tiles.dims
  const i = Math.min(ni - 1, Math.max(0, Math.floor((p[0] - tiles.min[0]) / VOX)))
  const j = Math.min(nj - 1, Math.max(0, Math.floor((p[1] - tiles.min[1]) / VOX)))
  const k = Math.min(nk - 1, Math.max(0, Math.floor((p[2] - tiles.min[2]) / VOX)))
  return REGIONS[tiles.data[i + ni * (j + nj * k)]!]!
}

// ── bones ───────────────────────────────────────────────────────────────────
/** root · neck · head · ears · tail · upper legs · lower legs · jaw · the proboscis' three */
export const BONES = ['root', 'neck', 'head', 'earL', 'earR', 'tail', 'upFL', 'upFR', 'upBL', 'upBR', 'lowFL', 'lowFR', 'lowBL', 'lowBR', 'jaw', 'nose1', 'nose2', 'nose3'] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 2, 0, 0, 0, 0, 0, 6, 7, 8, 9, 2, 2, 15, 16]
export const ROOT_BONE = 0
export const NECK_BONE = 1
export const HEAD_BONE = 2
export const TAIL_BONE = 5
export const JAW_BONE = 14
export const NOSE_BONE = 15
/** the proboscis' joints along its chain (fractions of its length): the tip curls on the most */
const NOSE_JOINTS = [0.3, 0.58, 0.8]
/** how wide the proboscis' weights blend across a joint (design) */
const NOSE_BLEND = 0.028
/** the jaw's rest lift (design units, along the head's up): presses the lips shut (the cerdo's JAW_LIFT) */
const JAW_LIFT = 0.027

const GROUP_OF: Record<string, number> = {
  torso: 0,
  belly: 0,
  back: 0,
  withers: 0,
  hipL: 0,
  hipR: 0,
  tailRoot: 0,
  neck: 1,
  mane: 1,
  cranium: 2,
  jowl: 2,
  face: 2,
  browL: 2,
  browR: 2,
  snout: 2,
  trunk: 2,
  chin: 2,
  earL: 3,
  earR: 4,
  tail: 5,
  ...Object.fromEntries(LEGS.flatMap((k, i) => [[`leg${k}`, 6 + i] as const, [`hoof${k}`, 6 + i] as const])),
}
const GROUPS = 10
const SKIN_TAU = 0.03
/** how much farther the neck's parts count in front of the poll (design) */
const HEAD_OVER_NECK = 0.06

/** Bone weights (all 18) for a design-space point; `jawShare` is how much of the head's weight the jaw takes there. */
function skinner(D: Design, parts: Part[], jawShare: (p: V3) => number, mouthFront: number) {
  const snout = parts.find((q) => q.name === 'snout')!
  const trunk = parts.find((q) => q.name === 'trunk')!
  const chin = parts.find((q) => q.name === 'chin')!
  const others = parts.filter((q) => ['cranium', 'jowl', 'face', 'browL', 'browR'].includes(q.name))
  const d = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const kneeY = D.S.kneeY
  const joints = NOSE_JOINTS.map((t) => t * D.chainLen)
  return (p: V3): Float64Array => {
    d.fill(Infinity)
    for (const q of parts) {
      const g = GROUP_OF[q.name]
      if (g === undefined) continue
      if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
    }
    let leg = 6
    for (let g = 7; g < 10; g++) if (d[g]! < d[leg]!) leg = g
    for (let g = 6; g < 10; g++) if (g !== leg) d[g] = Infinity
    // (the neck's tube runs on inside the jowls: in front of the poll the head's parts win)
    d[NECK_BONE] = d[NECK_BONE]! + HEAD_OVER_NECK * smooth(-0.06, 0.02, D.hlocal(p)[0] - D.hlocal(D.S.poll)[0])
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    const e = new Float64Array(GROUPS)
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    w.fill(0)
    for (let g = 0; g < 6; g++) w[g] = e[g]! / sum
    for (let i = 0; i < 4; i++) {
      const lw = e[6 + i]! / sum
      const low = smooth(kneeY + 0.04, kneeY - 0.04, p[1])
      w[6 + i] = lw * (1 - low)
      w[10 + i] = lw * low
    }
    if (w[HEAD_BONE]! > 1e-4) {
      const l = D.hlocal(p)
      const noseD = Math.min(snout.dist(...p), trunk.dist(...p))
      // past the mouth's front, what is nearer the muzzle and proboscis than the chin stays up (the proboscis hanging
      // past the lower lip); behind it the slit alone decides, so the whole lower lip goes with the jaw
      const front = smooth(mouthFront, mouthFront + 0.015, l[0])
      const j = jawShare(p) * (1 - front * smooth(D.JAW.part, -D.JAW.part, noseD - chin.dist(...p)))
      w[JAW_BONE] = w[HEAD_BONE]! * j
      const hw = w[HEAD_BONE]! * (1 - j)
      // the proboscis: the head's share split along the chain (only on the muzzle and the proboscis themselves)
      let other = Infinity
      for (const q of others) other = Math.min(other, q.dist(...p))
      const gate = smooth(0.012, -0.012, noseD - other)
      const [s] = D.chainS(p)
      let prev = smooth(joints[0]! - NOSE_BLEND, joints[0]! + NOSE_BLEND, s) * gate
      w[HEAD_BONE] = hw * (1 - prev)
      for (let i = 0; i < 3; i++) {
        const next = i < 2 ? smooth(joints[i + 1]! - NOSE_BLEND, joints[i + 1]! + NOSE_BLEND, s) * gate : 0
        w[NOSE_BONE + i] = hw * (prev - next)
        prev = next
      }
    }
    return w
  }
}

/** The four biggest weights, renormalised, as skinIndex / skinWeight (positions read in design space). */
function addSkin(geo: THREE.BufferGeometry, weights: (p: V3) => Float64Array, G: number) {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const idx = new Uint16Array(pos.count * 4)
  const wt = new Float32Array(pos.count * 4)
  const order = BONES.map((_, i) => i)
  for (let v = 0; v < pos.count; v++) {
    const w = weights([pos.getX(v) / G, pos.getY(v) / G, pos.getZ(v) / G])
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
const EYE_SINK = 0.03
const SOCKET_OUT = 0.035
const GROOVE = { wide: 1.7, depth: 0.34, ends: 0.14, lip: 2.2, bead: { w: 1.3, h: 0.3 }, lipSides: [0.55, 0.95] as N2 }
const MOUTH_STEPS = 72
const MOUTH_LINE = { side: -0.012, front: -0.012 }
const SLIT_INK = 3
const SLIT_LIP = 0.0044
/** the nostrils: commas in the proboscis tip's end, either side of its middle */
const NOSTRIL = { z: 0.016, r: [0.014, 0.008, 0.009] as V3, lean: 0.4 }
const NOSTRIL_INK = { edge: 0.0028, k: 3, reach: 0.014 }
const LINE_FAR = 0.01
/** a vertex further than this from the mouth's line (design units) takes the far default */
const LINE_NEAR = 0.03
const NOSTRIL_SHADE = { dark: 0.45, depth: 0.012 }

/** Eyes (in sockets under a low brow), nostrils (at the proboscis' tip) and mouth (the cerdo's recipe, under the
 * muzzle), placed on the plain body field `f` (design space); `carve` cuts them in, `inkAt` / `lineAt` / `shadeAt`
 * colour them, `jawShare` weights the jaw. */
function face(D: Design, f: Field) {
  const S = D.S
  const E = S.eye / S.size
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const { p, n } = hitSurface(f, D.hat([0.03, 0.02, 0]), D.hdir(norm([S.eyeDir[0], S.eyeDir[1], S.eyeDir[2] * side])))
    return { p: add(p, n, -EYE_SINK * E), n, up: [0, 1, 0], fwd: D.hdir([1, 0, 0]) }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * E), r: 0.078 * E }))

  const fwd = D.hdir([1, 0, 0])
  const up = D.hdir([0, 1, 0])
  // the nostrils: on the proboscis tip's end face, either side, slanting up and in
  const tp = D.trunkPts
  const tipEnd = tp[tp.length - 1]!
  const tipDir = norm(sub(tipEnd, tp[tp.length - 2]!))
  const tipR = D.trunkR[D.trunkR.length - 1]!
  const nostrils: Part[] = []
  const ovals: { c: V3; along: V3; across: V3; n: V3 }[] = []
  const nk = tipR / 0.034
  for (const side of [1, -1]) {
    const from = add(tipEnd, [0, 0, side * NOSTRIL.z * nk])
    const { p, n } = hitSurface(f, from, norm(add(tipDir, fwd, 0.3)), 0.3)
    const along = norm(tangent(add(fwd, [0, 0, side], NOSTRIL.lean), n))
    const across = cross(n, along)
    nostrils.push(ellipsoid('nostril', add(p, n, 0.003), mul(NOSTRIL.r, nk), 0, [along, across, n]))
    ovals.push({ c: p, along, across, n })
  }

  // the mouth line: down one side under the muzzle, round the front under the proboscis' root, back up the other
  const ctrl = (k: number, t: number) => {
    const C = D.MOUTH_CTRL
    const u = t * (C.length - 1)
    const i = Math.min(C.length - 2, Math.floor(u))
    return C[i]![k]! + (C[i + 1]![k]! - C[i]![k]!) * (u - i)
  }
  const axisAt = (x: number): V3 => D.snoutToHead([(x - D.SN.x0) / D.spc, 0, 0])
  const rough: { p: V3; r: number }[] = []
  const sideLine = (side: number) => {
    const out: { p: V3; r: number }[] = []
    for (let i = 0; i <= 10; i++) {
      const t = i / 10
      const ang = ctrl(1, t)
      const a = axisAt(ctrl(0, t))
      const { p } = hitSurface(f, D.hat([a[0], a[1], 0]), D.hdir([0, Math.sin(ang), Math.cos(ang) * side]), 0.6)
      out.push({ p, r: ctrl(2, t) })
    }
    return out
  }
  rough.push(...sideLine(1))
  for (let i = 1; i < D.MOUTH_FRONT.steps; i++) {
    const th = D.MOUTH_FRONT.th * (1 - (2 * i) / D.MOUTH_FRONT.steps)
    const a = axisAt(D.MOUTH_FRONT.x)
    const { p } = hitSurface(f, D.hat([a[0], a[1], 0]), D.hdir(norm([Math.cos(th), D.MOUTH_FRONT.drop, Math.sin(th)])), 0.6)
    rough.push({ p, r: D.MOUTH_FRONT.r })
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
  const lineLocal = line.map(D.hlocal)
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
  const surf = line.slice()
  const normals = line.map((p) => gradient(f, ...p))
  line.forEach((p, i) => {
    const n = normals[i]!
    const u = norm(tangent(add(up, fwd, 1.6 * Math.max(0, -dot(n, up))), n))
    upper.push(snap(add(p, u, radii[i]! * GROOVE.lip)))
  })
  const nearestOn = (P: V3[], p: V3): N2 => {
    let bd = Infinity
    let bt = 0
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i]!
      const ab = sub(P[i + 1]!, a)
      const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
      const dd = Math.hypot(...sub(add(a, ab, k), p))
      if (dd < bd) {
        bd = dd
        bt = i + k
      }
    }
    return [bd, bt]
  }
  const radiusAt = (t: number) => {
    const i = Math.min(radii.length - 2, Math.floor(t))
    return radii[i]! + (radii[i + 1]! - radii[i]!) * (t - i)
  }
  const lineTaper = (t: number) => {
    const mid = Math.abs(t - 0.5) * 2
    return MOUTH_LINE.side + (MOUTH_LINE.front - MOUTH_LINE.side) * (1 - smooth(0.2, 0.5, mid)) + 0.017 * smooth(0.8, 1, mid)
  }
  const mouthC: V3 = mul(line.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 1 / line.length)
  const mouthR = Math.max(...line.map((q) => Math.hypot(...sub(q, mouthC)))) + 0.06
  const mouthCarve = (p: V3) => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return 0
    const [dg, tg] = nearestOn(surf, p)
    const rg = radiusAt(tg)
    const t = tg / MOUTH_STEPS
    const env = smooth(0, GROOVE.ends, t) * smooth(1, 1 - GROOVE.ends, t)
    let d = GROOVE.depth * rg * env * Math.exp(-((dg / (GROOVE.wide * rg)) ** 2))
    const [db, tb] = nearestOn(upper, p)
    const rb = radiusAt(tb)
    const lipEnv = smooth(GROOVE.lipSides[1], GROOVE.lipSides[0], Math.abs(tb / MOUTH_STEPS - 0.5) * 2) * env
    d -= GROOVE.bead.h * rb * lipEnv * Math.exp(-((db / (GROOVE.bead.w * rb)) ** 2))
    return d
  }
  const inside = (x: number, z: number) => {
    let d = Infinity
    let sign = 1
    const n = lineLocal.length
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const a = lineLocal[j]!
      const b = lineLocal[i]!
      const ex = b[0] - a[0]
      const ez = b[2] - a[2]
      const wx = x - a[0]
      const wz = z - a[2]
      const k = Math.min(1, Math.max(0, (wx * ex + wz * ez) / (ex * ex + ez * ez || 1)))
      d = Math.min(d, Math.hypot(wx - ex * k, wz - ez * k))
      if (a[2] > z !== b[2] > z && x < a[0] + ((z - a[2]) * ex) / (ez || 1e-9)) sign = -sign
    }
    return sign * d
  }
  const SLIT = D.SLIT
  /** the slit: negative inside (the cerdo's: right through the muzzle between the corners) */
  const slit = (p: V3) => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return 1
    const l = D.hlocal(p)
    const s = inside(l[0], l[2]) * D.K
    const inward = Math.max(0, -s)
    const lips = SLIT.h * smooth(SLIT.back, SLIT.back + SLIT.close, l[0])
    const upw = (l[1] - slitY(l[0], l[2])) * D.K
    const dy = Math.abs(upw) - Math.min(upw > 0 ? SLIT.hMax : SLIT.hMaxDown, lips + SLIT.grow * inward)
    return -smin(-dy, -s, SLIT.k)
  }
  const jawShare = (p: V3) => {
    const l = D.hlocal(p)
    const ramp = D.JAW.ramp + (D.JAW.rampBack - D.JAW.ramp) * (1 - smooth(SLIT.back - 0.03, SLIT.back + 0.02, l[0]))
    return smooth(-ramp, ramp, slitY(l[0], l[2]) - l[1]) * smooth(D.JAW.fade[0], D.JAW.fade[1], l[0])
  }
  const nostrilLine = (p: V3): [number, number, number, number] | null => {
    let best: [number, number, number, number] | null = null
    let bv = Infinity
    const { k, edge } = NOSTRIL_INK
    const r0 = NOSTRIL.r[0] * nk
    const r1 = NOSTRIL.r[1] * nk
    for (const v of ovals) {
      const q = sub(v.c, p)
      if (Math.abs(dot(q, v.n)) > 0.016 || Math.hypot(...q) > 0.05) continue
      const o = add(mul(v.along, (dot(q, v.along) * k * r1) / r0), v.across, dot(q, v.across) * k)
      const w = edge - k * r1
      const val = Math.hypot(...o) + w
      if (val < bv && val < edge + k * NOSTRIL_INK.reach) {
        bv = val
        best = [o[0], o[1], o[2], w]
      }
    }
    return best
  }
  const lineAt = (p: V3): [number, number, number, number] => {
    const nl = nostrilLine(p)
    if (nl) return nl
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return [0.1, 0, 0, 0]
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
    return Math.hypot(best[0], best[1], best[2]) + best[3] > LINE_FAR || bd > LINE_NEAR ** 2 ? [0.1, 0, 0, 0] : best
  }
  const near = (g: Part, p: V3, m: number) => Math.hypot(p[0] - g.bc[0], p[1] - g.bc[1], p[2] - g.bc[2]) - g.br < m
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
      for (const s of sockets) d = -smin(-d, Math.hypot(x - s.c[0], y - s.c[1], z - s.c[2]) - s.r, 0.025)
      d += mouthCarve(p)
      d = -smin(-d, slit(p), 0.006)
      for (const o of nostrils) if (near(o, p, 0.03)) d = -smin(-d, o.dist(x, y, z), 0.008)
      return d
    }
  const inkAt = (p: V3) => {
    const depth = Math.max(0, -f(...p))
    return slit(p) < 0.008 ? SLIT_LIP - SLIT_INK * depth : 1
  }
  const shadeAt = (p: V3) => {
    if (nearest(nostrils, p, 0.03) > 0.01) return 1
    const k = Math.min(1, Math.max(0, -f(...p) / NOSTRIL_SHADE.depth))
    return 1 - NOSTRIL_SHADE.dark * k * k * (3 - 2 * k)
  }
  // the bite point: the middle of the mouth's front, between the lips
  const bite = line[Math.round(MOUTH_STEPS / 2)]!
  const front = Math.max(...lineLocal.map((q) => q[0]))
  return { eyes, tip: add(tipEnd, tipDir, tipR * 0.6), tipEnd, tipDir, bite, mouth: line, front, normals, carve, inkAt, lineAt, shadeAt, jawShare, up }
}

// ── flaps and cards ─────────────────────────────────────────────────────────────
const tint = (rgb: Rgb, k: number): Rgb => [Math.min(255, rgb[0] * k), Math.min(255, rgb[1] * k), Math.min(255, rgb[2] * k)]
/** the share of sampled outline flaps kept, per bone (BONES order): a sparse fringe on the back and haunches, the
 * neck's crest, the cheeks and the ears' edges; none on the legs */
const FLAP_KEEP = [0.08, 0.08, 0.08, 0.1, 0.1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]

function bodyFlaps(
  D: Design,
  body: THREE.BufferGeometry,
  tiles: Tiles,
  s: OutlineFlapSettings,
  weights: (p: V3) => Float64Array,
  avoid: { p: V3; r: number }[],
  P: PaletteSpec,
): Flap[][] {
  const S = D.S
  const G = S.size
  const toward = norm([-1, -0.45, 0])
  const wAt = (p: V3) => weights(mul(p, 1 / G))
  const keep = FLAP_KEEP
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (avoid.some((a) => Math.hypot(p[0] - a.p[0], p[1] - a.p[1], p[2] - a.p[2]) < a.r)) return null
      const r = regionAt(tiles, p)
      const w = wAt(p)
      const b = dominant(w)
      if (r === 'hoof' || r === 'nose' || r === 'lips' || r === 'stripe' || r === 'spot' || r === 'band1' || r === 'band2' || r === 'rim') return null
      if (b === JAW_BONE || b >= NOSE_BONE) return null
      if (b >= 6) return null
      const l = D.hlocal(mul(p, 1 / G))
      // the head: only the cheeks' back (behind the eyes, under them), never the muzzle or the brow
      if (b === HEAD_BONE && (l[0] > 0.0 || l[1] > 0.0)) return null
      if (b === 1 && w[1]! < 0.9) return null
      if (b === 0 && w[0]! < 0.9) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < keep[b]! ? tint(P.colors[r], hash(Math.round(p[0] * 911), Math.round(p[1] * 911), 3, 5) < P.mottle * 3 ? MOTTLE : 1) : null
    },
    (p) => {
      const b = dominant(wAt(p))
      if (b === 3 || b === 4) return [0, 1, 0]
      if (b >= 6 && b < 14) return [0, -1, 0]
      return toward
    },
    17,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const b = dominant(wAt(f.p))
    // none on the belly line
    if (b === 0 && f.n[1] < 0.3 && f.n[0] > -0.55) continue
    if (b === 3 || b === 4) {
      f.scale *= 0.55
      f.lift *= 0.5
    } else if (b === HEAD_BONE) {
      f.scale *= 0.75
      f.lift *= 0.7
    } else if (f.n[1] > 0.6) {
      f.scale *= 0.7
      f.lift *= 0.5
    }
    out[b]!.push(f)
  }
  return out
}

/** The crest's bristle cards along the ridge's top (real), lying back along the neck. */
function crestCards(D: Design, f: Field, top: V3[], us: number[], weights: (p: V3) => Float64Array, P: PaletteSpec): Flap[][] {
  const S = D.S
  const G = S.size
  const C = S.cards
  const rand = seeded(41)
  const out: Flap[][] = BONES.map(() => [])
  const M = S.mane
  for (let i = 0; i < C.n; i++) {
    const u = (i + 0.5) / C.n
    const t = u * (top.length - 1)
    const j = Math.min(top.length - 2, Math.floor(t))
    const a = top[j]!
    const b = top[j + 1]!
    const k = t - j
    const along = norm(sub(b, a))
    const row = C.rows > 1 ? (i % C.rows === 0 ? 1 : -1) : 0
    const guess: V3 = add(add(mul(a, 1 - k), b, k), [0, 0, 1], row * 0.012)
    const { p, n } = hitSurface(f, add(guess, [0, 0.2, 0], 1), [0, -1, 0], 0.5)
    const nn = norm(add(norm(n), [0, 0, 1], row * 0.35))
    const uu = us[j]! + (us[j + 1]! - us[j]!) * k
    const size = uu < M.peak ? 0.6 + 0.5 * smooth(0, M.peak, uu) : 1.1 - 0.5 * smooth(M.peak, 1, uu)
    const dir = norm(add(along, [0, 0.3, 0]))
    const w = weights(p)
    const bone = w[HEAD_BONE]! > 0.5 ? HEAD_BONE : w[NECK_BONE]! > w[ROOT_BONE]! ? NECK_BONE : ROOT_BONE
    const shade = 0.9 + rand() * 0.2
    const color = P.saddle ? P.colors.body : P.colors.back
    out[bone]!.push({ p: mul(p, G), n: nn, dir, lift: C.lift + (rand() - 0.5) * 0.15, color: tint(color, shade), scale: size * (0.9 + rand() * 0.2) })
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Tapir {
  /** the whole body (real size), skinned to BONES; it carries `ink`, `inkLine`, `shade` and `planeBias` */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  eyeScale: number
  flaps: Flap[][]
  /** the crest's bristle cards per bone */
  cards: Flap[][]
  /** each bone's pivot (rest, real) and the jaw's rest offset under the head's pivot (lifted shut) */
  pivots: V3[]
  jawRest: V3
  /** the front of the mouth between the lips, a point inside the shut mouth behind it, and the proboscis' tip (rest,
   * real) */
  bite: V3
  mouthIn: V3
  tip: V3
  /** the real height of the withers and the rump (for framing) */
  withersY: number
  rumpY: number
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
  min[2] = Math.max(min[2]!, -0.42)
  max[2] = Math.min(max[2]!, 0.42)
  return { min, max }
}

/** the brow's seam moves up onto the crown; the legs' lower parts never take the up plane's tiles */
const BROW_BIAS = 0.4
const LEG_UP_BIAS = 0.5
const EAR_CUP_INK = { u0: 0.48, ur: 0.4, r: 0.62, tone: 0.0039, slope: 0.01 }
const EAR_CUP_SHADE = { dark: 0.3, depth: 0.012 }

/** `simplify`: null keeps the mesher's full grid (?mesh=full). */
export function buildTapir(variant: TapirVariant, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Tapir {
  const D = design(SHAPE)
  const S = D.S
  const G = S.size
  const P = PALETTES[paletteKeyOf(variant)]
  const base = bodyParts(D)
  const plain0 = tapirField(base)
  const ridge = maneRidge(D, plain0)
  const parts = [...base, ridge.part]
  const plain = tapirField(parts)
  const F = face(D, plain)
  const f = F.carve(plain)
  const b = bounds(parts, 0.04)
  const body = surfaceNets(f, b.min, b.max, MESH_CELL / G)
  const weights = skinner(D, parts, F.jawShare, F.front)
  const pos = body.attributes.position as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const shade = new Float32Array(pos.count)
  const bias = new Float32Array(pos.count * 3)
  const earSolids = [earPart(D, 1).solid, earPart(D, -1).solid]
  const eInfo: PartInfo = { t: 0, a: 0, r: 0 }
  const lock = new Uint8Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    ink[i] = F.inkAt(p)
    inkLine.set(F.lineAt(p), i * 4)
    let sh = F.shadeAt(p)
    for (const e of earSolids) {
      if (Math.hypot(p[0] - e.bc[0], p[1] - e.bc[1], p[2] - e.bc[2]) > e.br) continue
      const ed = e.dist(...p)
      const k = Math.min(1, Math.max(0, -ed / EAR_CUP_SHADE.depth))
      sh = Math.min(sh, 1 - EAR_CUP_SHADE.dark * k * k * (3 - 2 * k))
      if (ed < 0.012) {
        e.info(...p, eInfo)
        if (eInfo.a > -0.2) {
          const { u0, ur, r, tone, slope } = EAR_CUP_INK
          const c = 1 - (eInfo.r / r) ** 2 - ((eInfo.t - u0) / ur) ** 6
          ink[i] = Math.min(ink[i]!, tone + Math.max(0, -c * slope))
        }
      }
    }
    shade[i] = sh
    const w = weights(p)
    const l = D.hlocal(p)
    const brow = BROW_BIAS * (w[HEAD_BONE]! + w[JAW_BONE]!) * smooth(-0.1, -0.07, l[0])
    bias[i * 3] = brow
    bias[i * 3 + 2] = brow
    let legW = 0
    for (let g = 6; g < 14; g++) legW += w[g]!
    bias[i * 3 + 1] = -LEG_UP_BIAS * legW * smooth(0.2, 0.14, p[1])
    const line = inkLine.subarray(i * 4, i * 4 + 3)
    lock[i] = ink[i]! < INK_KEEP || Math.hypot(line[0]!, line[1]!, line[2]!) + Math.min(0, inkLine[i * 4 + 3]!) < INK_KEEP || shade[i]! < 0.999 ? 1 : 0
  }
  // to real size (the ink, line and shade stay as built: they are read by value, not against positions)
  body.scale(G, G, G)
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  body.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  addSkin(body, weights, G)
  const minR = mul(b.min, G)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil(((b.max[i]! - b.min[i]!) * G) / VOX) + 1) as V3
  const tiles = paint(parts, G, minR, dims, painter(D, P, ridge.part, F.mouth, F.tipEnd, F.tipDir))
  const eyes: EyeSpec[] = F.eyes.map((e) => ({ ...e, p: mul(e.p, G) }))
  const avoid = [
    ...eyes.map((e) => ({ p: e.p, r: 0.1 * S.eye })),
    ...D.trunkPts.map((p) => ({ p: mul(p, G), r: 0.09 * G })),
    ...F.mouth.map((p) => ({ p: mul(p, G), r: 0.05 })),
    { p: mul(S.tail[0]!, G), r: 0.08 },
  ]
  const flaps = bodyFlaps(D, body, tiles, flapSettings, weights, avoid, P)
  const cards = crestCards(D, f, ridge.top, ridge.u, weights, P)
  const joints = NOSE_JOINTS.map((t) => D.chainAt(t * D.chainLen))
  const rest: V3[] = [
    [0, 0, 0],
    S.neckPivot,
    S.poll,
    earPart(D, 1).base,
    earPart(D, -1).base,
    S.tail[0]!,
    ...LEGS.map((k) => legPts(D, k)[0]!),
    ...LEGS.map((k) => legPts(D, k)[1]!),
    D.hat(D.JAW_HINGE),
    ...joints,
  ]
  const pivots = rest.map((p) => mul(p, G))
  const jawRest = add(sub(pivots[JAW_BONE]!, pivots[HEAD_BONE]!), D.hdir([0, 1, 0]), JAW_LIFT * G)
  return {
    body: simplify ? simplifyMesh(body, simplify, lock) : body,
    tiles,
    eyes,
    eyeScale: S.eye,
    flaps,
    cards,
    pivots,
    jawRest,
    bite: mul(F.bite, G),
    mouthIn: mul(add(F.bite, sub(D.hat(D.JAW_HINGE), F.bite), 0.3), G),
    tip: mul(F.tip, G),
    withersY: (S.withers.c[1] + S.withers.r[1]) * G,
    rumpY: (S.rump[1] + S.barrelR[1]) * G,
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface TapirPose {
  /** whole-body bob (real units), breath, roll (rad) */
  bob: number
  breath: number
  roll: number
  /** neck raise and head nod (rad, + = up), head turn (+ = toward the tapir's left) */
  neck: number
  nod: number
  headYaw: number
  /** per ear [left, right]: lean back and splay out (rad) */
  earBack: [number, number]
  earOut: [number, number]
  /** tail: swing to the side and lift (rad) */
  tailSwing: number
  tailLift: number
  hip: [number, number, number, number]
  knee: [number, number, number, number]
  /** the jaw: open (rad) and a sideways grind (rad) */
  jaw: number
  jawSide: number
  /** the proboscis, per joint (3): bend (rad, + = the tip up and forward, − = down and under) and sideways swing */
  nose: [number, number, number]
  noseSide: [number, number, number]
}

export const FROZEN: TapirPose = {
  bob: 0,
  breath: 1,
  roll: 0,
  neck: 0,
  nod: 0,
  headYaw: 0,
  earBack: [0, 0],
  earOut: [0, 0],
  tailSwing: 0,
  tailLift: 0,
  hip: [0, 0, 0, 0],
  knee: [0, 0, 0, 0],
  jaw: 0,
  jawSide: 0,
  nose: [0, 0, 0],
  noseSide: [0, 0, 0],
}

export interface TapirAmount {
  legs: number
  head: number
  nose: number
  ears: number
  tail: number
  bob: number
  rate: number
}
export const TAPIR_AMOUNT: TapirAmount = { legs: 1, head: 1, nose: 1, ears: 1, tail: 1, bob: 1, rate: 1 }

/** one stride (s): an unhurried walk */
const STRIDE = 1.2
const LEG_PHASE = [0, Math.PI, Math.PI, 0]
const N3 = (f: (i: number) => number): [number, number, number] => [f(0), f(1), f(2)]

/** The walk: diagonal pairs, the head carried low and nodding, the proboscis swinging like a pendulum (each joint
 * lagging the one above), the ears flicking, the stub tail swinging. */
export function walkPose(t: number, headYaw = 0, a: TapirAmount = TAPIR_AMOUNT): TapirPose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  const hip = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.36 : 0.34) * Math.sin(ph + o)) as TapirPose['hip']
  const knee = LEG_PHASE.map((o) => a.legs * 0.85 * Math.max(0, Math.cos(ph + o)) ** 1.3) as TapirPose['knee']
  return {
    ...FROZEN,
    bob: -a.bob * 0.014 * (1 - Math.cos(2 * ph)),
    breath: 1 + 0.008 * Math.sin((2 * Math.PI * t) / 3.4),
    roll: a.bob * 0.03 * Math.sin(ph),
    neck: a.head * (-0.12 + 0.03 * Math.sin(2 * ph + 1.1)),
    nod: a.head * (-0.06 + 0.05 * Math.sin(2 * ph + 0.3)),
    headYaw: headYaw + a.head * 0.05 * Math.sin(ph),
    earBack: [a.ears * 0.15 * Math.sin(2 * ph - 1.2), a.ears * 0.15 * Math.sin(2 * ph - 0.9)],
    earOut: [a.ears * 0.06 * Math.sin(ph + 0.4), -a.ears * 0.06 * Math.sin(ph + 0.4)],
    tailSwing: a.tail * 0.35 * Math.sin(ph + 0.9),
    tailLift: a.tail * 0.08 * Math.sin(2 * ph + 0.5),
    hip,
    knee,
    nose: N3((i) => a.nose * (0.03 + 0.09 * Math.sin(2 * ph - 0.9 - 0.7 * i))),
    noseSide: N3((i) => a.nose * 0.12 * Math.sin(ph - 1.2 - 0.6 * i)),
  }
}

/** Standing about: the proboscis sniffing the air (it lifts, twitches and curls), the head looking round, the ears
 * flicking one at a time, the stub tail twitching; a slow breath. */
export function idlePose(t: number, headYaw = 0, a: TapirAmount = TAPIR_AMOUNT): TapirPose {
  const looks: N2[] = [
    [0, 0],
    [0.3, 0.06],
    [0.3, -0.04],
    [-0.28, 0.1],
    [0, -0.03],
  ]
  const hold = 1.8
  const i = Math.floor(t / hold)
  const k = Math.min(1, (t - i * hold) / 0.35)
  const ease = k * k * (3 - 2 * k)
  const from = looks[(i + looks.length - 1) % looks.length]!
  const to = looks[i % looks.length]!
  const look = [from[0] + (to[0] - from[0]) * ease, from[1] + (to[1] - from[1]) * ease]
  const flick = (period: number, at: number) => {
    const x = ((t % period) / period - at) * period
    return x > 0 ? Math.exp(-x * 6) * Math.min(1, x * 20) : 0
  }
  // a sniff every 4.2 s: the proboscis lifts and twitches; then it curls under and relaxes
  const sn = t % 4.2
  const lift = smooth(0.4, 0.8, sn) * (1 - smooth(1.9, 2.3, sn))
  const twitch = lift * Math.sin(sn * 28)
  const curl = smooth(2.3, 2.8, sn) * (1 - smooth(3.4, 4.0, sn))
  const breath = Math.sin((2 * Math.PI * t) / 3.2)
  const tw = flick(2.7, 0.3)
  return {
    ...FROZEN,
    bob: a.bob * -0.004 * (1 - breath),
    breath: 1 + a.bob * 0.012 * breath,
    neck: a.head * (0.02 * breath + 0.25 * look[1]! + 0.05 * lift),
    nod: a.head * (0.35 * look[1]! + 0.1 * lift),
    headYaw: headYaw + a.head * look[0]!,
    earBack: [a.ears * 0.5 * flick(3.1, 0.2), a.ears * 0.5 * flick(3.7, 0.6)],
    earOut: [a.ears * 0.05 * Math.sin(t * 0.9), a.ears * 0.05 * Math.sin(t * 0.7 + 1)],
    tailSwing: a.tail * 0.45 * tw * Math.sin(t * 30),
    tailLift: a.tail * 0.15 * tw,
    nose: N3((j) => a.nose * ([0.18, 0.28, 0.32][j]! * lift + [0.02, 0.06, 0.1][j]! * twitch - [0.1, 0.3, 0.5][j]! * curl + 0.03 * Math.sin(t * 1.3 - j))),
    noseSide: N3((j) => a.nose * (0.05 * Math.sin(t * 0.8 - 0.5 * j) + 0.06 * twitch * (j === 2 ? 1 : 0.5))),
  }
}

/** a keyframed value: [time, value] pairs, eased between them, held before the first and after the last */
const keyed = (tab: N2[], t: number) => {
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

/** one feed (s) */
export const EAT = 6.8
/** the eat clip's key times (s): the proboscis' tip closes on the leaf at `grab`, it reaches the opened mouth by
 * `feed`, the lips close on it at `take`, it is chewed away by `gone` */
export const EAT_TIMES = { grab: 1.45, feed: 2.55, take: 2.95, gone: 5.9 }

/**
 * Browsing a leaf off a low twig: the head lowers a little and the proboscis reaches forward, lifting (–1.2 s), its
 * tip curls round the leaf (–1.45 s) and the whole proboscis curls under, pulling it back to the mouth while the jaw
 * opens wide (–2.6 s); the lips close on it (2.95 s), the proboscis relaxes, the head comes up a touch and the jaw
 * chews, grinding sideways (–5.9 s), then settles.
 */
export function eatPose(t: number, headYaw = 0, a: TapirAmount = TAPIR_AMOUNT): TapirPose {
  const u = (t * a.rate) % EAT
  const down = keyed(
    [
      [0, 0],
      [0.8, 1],
      [2.8, 1],
      [3.5, 0.3],
      [6.2, 0.3],
      [6.8, 0],
    ],
    u,
  )
  const reach = keyed(
    [
      [0.2, 0],
      [1.0, 1],
      [1.4, 1],
      [1.9, 0],
    ],
    u,
  )
  const grip = keyed(
    [
      [1.15, 0],
      [1.45, 1],
      [2.7, 1],
      [3.2, 0],
    ],
    u,
  )
  const pull = keyed(
    [
      [1.5, 0],
      [2.45, 1],
      [2.85, 1],
      [3.5, 0],
    ],
    u,
  )
  const open = keyed(
    [
      [1.9, 0],
      [2.45, 1],
      [2.8, 1],
      [2.95, 0.08],
    ],
    u,
  )
  const chewOn = smooth(3.1, 3.3, u) * (1 - smooth(5.7, 6.0, u))
  const cp = 2 * Math.PI * 1.9 * (u - 3.1)
  const chewOpen = chewOn * (0.5 - 0.5 * Math.cos(cp))
  const grind = chewOn * Math.sin(cp - 0.8)
  const breath = Math.sin((2 * Math.PI * t) / 3.2)
  const wag = smooth(4.4, 4.5, u) * (1 - smooth(5.0, 5.2, u))
  return {
    ...FROZEN,
    bob: a.bob * (-0.004 * (1 - breath) - 0.008 * down),
    breath: 1 + a.bob * 0.012 * breath,
    neck: a.head * (-0.2 * down + 0.03 * chewOpen),
    nod: a.head * (-0.14 * down + 0.08 * pull - 0.03 * chewOpen),
    headYaw: headYaw * (1 - down) + a.head * 0.04 * grind,
    earBack: [a.ears * (0.12 * down - 0.1 * reach), a.ears * (0.12 * down - 0.1 * reach)],
    earOut: [a.ears * 0.05 * grind, -a.ears * 0.05 * grind],
    tailSwing: a.tail * 0.4 * wag * Math.sin(2 * Math.PI * 4 * u),
    tailLift: a.tail * 0.06 * wag,
    jaw: a.head * (0.46 * open + 0.16 * chewOpen),
    jawSide: a.head * 0.06 * grind,
    nose: N3((i) => a.nose * ([0.22, 0.3, 0.25][i]! * reach - [0, 0, 0.75][i]! * grip - [0.3, 0.6, 0.55][i]! * pull + [0.02, 0.04, 0.06][i]! * chewOpen)),
    noseSide: N3((i) => a.nose * 0.04 * grind * (i + 1)),
  }
}

/** one call (s) */
export const WHISTLE = 4.8
/**
 * The call (a tapir's high whistle): the head comes up with the nose to the sky (–0.8 s), the ears turn forward, the
 * proboscis lifts high and wiggles as the mouth opens under it in three pulses of the whistle (–3.4 s), then it lowers
 * and shakes its ears.
 */
export function whistlePose(t: number, headYaw = 0, a: TapirAmount = TAPIR_AMOUNT): TapirPose {
  const u = (t * a.rate) % WHISTLE
  const up = keyed(
    [
      [0, 0],
      [0.8, 1],
      [3.5, 1],
      [4.3, 0],
    ],
    u,
  )
  let pulse = 0
  for (const at of [1.0, 1.85, 2.7]) {
    const x = u - at
    if (x < 0 || x > 0.7) continue
    pulse = Math.max(pulse, smooth(0, 0.12, x) * (1 - smooth(0.45, 0.7, x)))
  }
  const wig = Math.sin(u * 26)
  const shake = smooth(3.9, 4.0, u) * (1 - smooth(4.4, 4.6, u))
  return {
    ...FROZEN,
    bob: a.bob * 0.006 * up,
    breath: 1 + a.bob * 0.02 * pulse,
    neck: a.head * 0.3 * up,
    nod: a.head * (0.42 * up + 0.04 * pulse),
    headYaw: headYaw * (1 - up) + a.head * 0.08 * shake * Math.sin(u * 30),
    earBack: [a.ears * (-0.3 * up + 0.4 * shake * Math.sin(u * 40)), a.ears * (-0.3 * up - 0.4 * shake * Math.sin(u * 40))],
    earOut: [a.ears * -0.05 * up, a.ears * -0.05 * up],
    tailSwing: a.tail * 0.2 * shake * Math.sin(u * 30),
    tailLift: a.tail * 0.1 * up,
    jaw: a.head * (0.06 * up + 0.2 * pulse),
    nose: N3((i) => a.nose * ([0.35, 0.5, 0.5][i]! * up + [0, 0.08, 0.16][i]! * pulse * wig)),
    noseSide: N3((i) => a.nose * [0.02, 0.06, 0.1][i]! * pulse * Math.sin(u * 19 - i)),
  }
}

/** Sets the rig's bones (in BONES order) to a pose; `jawRest` from the model (the jaw lifted shut under the head). */
export function applyPose(bones: THREE.Bone[], pose: TapirPose, jawRest: V3) {
  const [root, neck, head, earL, earR, tail] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  root.position.set(0, pose.bob, 0)
  root.rotation.set(pose.roll, 0, 0)
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  neck.rotation.set(0, 0, pose.neck)
  head.rotation.set(0, -pose.headYaw, pose.nod, 'YZX')
  earL.rotation.set(pose.earOut[0], 0, pose.earBack[0])
  earR.rotation.set(-pose.earOut[1], 0, pose.earBack[1])
  tail.rotation.set(0, pose.tailSwing, -pose.tailLift)
  for (let i = 0; i < 4; i++) {
    bones[6 + i]!.rotation.set(0, 0, pose.hip[i]!)
    bones[10 + i]!.rotation.set(0, 0, -pose.knee[i]!)
  }
  const jaw = bones[JAW_BONE]!
  jaw.position.set(jawRest[0], jawRest[1], jawRest[2])
  jaw.rotation.set(0, pose.jawSide, -pose.jaw, 'YZX')
  for (let i = 0; i < 3; i++) bones[NOSE_BONE + i]!.rotation.set(0, pose.noseSide[i]!, pose.nose[i]!, 'YZX')
}

/** blinks: how shut the eyes are at time t (0 open … 1 shut) */
const BLINKS = [1.3, 4.6, 7.8, 8.1, 11.5]
const BLINK_PERIOD = 13.4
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
