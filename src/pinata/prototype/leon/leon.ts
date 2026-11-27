// PROTOTYPE — el león, a male African lion as the king of the piñata garden: proud, calm, a predator (sleek, small cool
// eyes, a flat mouth), built procedurally once, standing, then posed by bones. Started from a copy of the jaguar
// (../jaguar/jaguar.ts: its cat head frame, muzzle pads, nose piece, jaw with seated teeth, round paws with toes and
// the simplify settings), the jaguar itself left as it is.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a long level barrel (the withers ≈ 1.2 above the ground,
//             about the rump's height), a deep chest down to the elbows, the belly tucked up toward the hind legs,
//             narrow head-on; long legs (the elbows ≈ half the withers' height) on big round paws with toe lobes; a
//             broad flat-topped head carried about level with the back, its long straight Roman nose drawn longer than
//             the jaguar's (MUZ: the head-local muzzle stretched), round disc ears half buried in the mane, a thin tail
//             hanging from the croup in a J with a dark tuft. Eye sockets, the mouth (a slit between the lips, closed
//             at rest, opened by the jaw bone onto a cavity with the teeth and a tongue), the philtrum and the pocket
//             under the nose piece are carved into it; the brows are added over the sockets.
//             León space: +x forward (muzzle), +y up (the ground is y = 0), +z the lion's left.
//   mane    — the signature: sculpted volume blended into the same field (never shells or cards), a hood from the brow
//             and cheeks back over the neck to behind the shoulders and down the chest between the fore legs, wider
//             than the shoulders head-on, its front cut back behind the eyes and cheeks so the face sits in it as in a
//             ring (see MANE_CUT). Each variant builds it its own way (see maneParts): A broad blended lumps seeded
//             along the topline and the ruff's rim (the outline scallops), B two rings of flat petal lobes (a sun
//             piñata's ruff), C flat ribbon locks lying on the surface (the caballo's ribbon()), swept back.
//   nose    — a separately meshed broad nose pad (charcoal or dusty rose, nostrils sculpted in), riding the head.
//   teeth   — four canines and small incisors on rose gums, two separately meshed pieces seated under the lips (the
//             upper riding the head, the lower the jaw).
//   regions — a 3D grid of named regions (REGIONS), coloured per palette (PALETTES, its own build argument): the
//             tawny coat, cream pads, chin, under the eyes, the belly and the legs' insides, the mane in ring bands
//             (or its pieces dealt bright colours), dark ear backs and tail tuft, and the piñata bands: cuffs above the
//             paws (whole tile rows, no jitter) and a band before the tuft.
//   skin    — 25 bones (root, neck, head, ears, four tail bones, two per leg, the face's jaw, lips and brows, and the
//             mane's two sway bones, ruff and hood); only the nearest leg counts; the mane takes the head, neck or
//             body it lies on, a share of its outer part on its sway bone (it swings a beat behind).
//   flaps   — a sparse paper fringe at the silhouette, most of it on the mane's outline.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps, seeded } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import * as THREE from 'three'

/** Paper tile size — the fox's paper (the lion is built in fox units at its own size, never scaled: a bigger animal
 * gets more tiles, not bigger ones). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** cells this near the surface take the region at their projection onto it (see paint) */
const LIFT_BAND = 0.035
/** Region grid cell: half a tile row, its cells centred on multiples of it (see paint) */
export const VOX = TILE_H / 2
/** Mesher cell size. */
const MESH_H = 0.011
/** The body's simplification: about a mesher cell, the normals weighed 2.5 (the jaguar's half a cell with normals 3
 * kept ~22k triangles on A's bigger surface and ~37k on C's locks; the scene's budget is ~20–25k): A ~15.5k, B ~17k,
 * C ~22k (its error × Shape.simp). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.0105, weights: { normal: 2.5, planeBias: 3, shade: 6, ink: 3, inkLine: 20 } }
const PIECE_SIMPLIFY: Record<'nose' | 'teeth', SimplifySettings> = {
  nose: { error: 0.003, weights: { normal: 4, color: 8 } },
  teeth: { error: 0.0045, weights: { normal: 4, color: 8 } },
}
/** vertices this close to an ink feature keep the fine mesh's spacing (see the jaguar's INK_KEEP) */
const INK_KEEP = 0.015

// ── vectors ─────────────────────────────────────────────────────────────────
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const len = (a: V3) => Math.hypot(a[0], a[1], a[2])
const norm = (a: V3): V3 => {
  const l = len(a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const tangent = (a: V3, n: V3) => sub(a, mul(n, dot(a, n)))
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

// ── variants ────────────────────────────────────────────────────────────────
/** A — León real (the photos' proportions, a lumpy mane hood) · B — Leoncito sol (a toy-like young lion, a sunburst
 * petal ruff) · C — León de fiesta (A's body, a mane of ribbon locks). Each palette is its own build argument. */
export const LEON_VARIANTS = ['A', 'B', 'C'] as const
export type LeonVariant = (typeof LEON_VARIANTS)[number]
export type LeonPaletteKey = LeonVariant

interface Shape {
  /** the head's size (head-local → lion space) */
  headK: number
  /** the muzzle drawn this much longer (head-local x past MUZ_X0): a lion's long Roman nose */
  muz: number
  /** the whole body carried this much lower, its legs shortened by as much */
  drop: number
  /** the body's length along x (about x = 0) */
  len: number
  /** the paws' size and the legs' girth */
  paw: number
  legR: number
  /** the eyes' scale (EyeStyle.scale) */
  eye: number
  /** the body's simplify error × this (C's thin locks keep many triangles at the others' error) */
  simp: number
  mane: 'lumps' | 'petals' | 'ribbons'
}
const SHAPES: Record<LeonVariant, Shape> = {
  A: { headK: 0.92, muz: 1.2, drop: 0, len: 1, paw: 1, legR: 1, eye: 0.72, simp: 1, mane: 'lumps' },
  // (head 1.25× A's, the muzzle shorter, the legs shorter and thicker on chunkier paws, the eyes still small)
  B: { headK: 1.15, muz: 0.98, drop: 0.15, len: 0.93, paw: 1.18, legR: 1.12, eye: 0.78, simp: 1.1, mane: 'petals' },
  C: { headK: 0.92, muz: 1.2, drop: 0, len: 1, paw: 1, legR: 1, eye: 0.72, simp: 1.35, mane: 'ribbons' },
}
export const eyeScaleOf = (v: LeonVariant) => SHAPES[v].eye

// ── palettes ────────────────────────────────────────────────────────────────
export const REGIONS = ['body', 'cream', 'mane0', 'mane1', 'mane2', 'dark', 'pink', 'band0', 'band1', 'band2', 'band3'] as const
export type Region = (typeof REGIONS)[number]
export interface LeonPalette {
  colors: Record<Region, Rgb>
  /** the mane in ring bands (mane0 by the face … mane2 behind and on the chest), or each of its pieces (lumps,
   * petals, locks) dealt one of `deal` in turn round the face */
  mane: 'rings' | 'dealt'
  deal: Region[]
  /** the cuffs above the paws, top band first (two tile rows each), and the two bands before the tail's tuft */
  cuffs: [Region, Region, Region]
  tailBands: [Region, Region]
  /** the nose pad and the inside of its nostrils */
  nose: Rgb
  nostril: Rgb
}
export const PALETTES: Record<LeonPaletteKey, LeonPalette> = {
  // A — tawny gold, cream pads and belly, the mane tawny round the face going to dark chocolate behind and on the
  // chest (a Kalahari black-maned lion), fuchsia / turquoise / marigold cuffs and a band before the tuft
  A: {
    colors: {
      body: [0xe2, 0xa4, 0x4c],
      cream: [0xfa, 0xee, 0xd6],
      mane0: [0xe8, 0x9c, 0x38],
      mane1: [0xa6, 0x58, 0x24],
      mane2: [0x4c, 0x2c, 0x1c],
      dark: [0x3a, 0x24, 0x18],
      pink: [0xf0, 0xbc, 0xb0],
      band0: [0xe3, 0x30, 0x8a],
      band1: [0x1f, 0xb5, 0xa8],
      band2: [0xf7, 0xc6, 0x2b],
      band3: [0x2a, 0x4f, 0xc9],
    },
    mane: 'rings',
    deal: ['band0', 'band1', 'band2', 'band3'],
    cuffs: ['band0', 'band1', 'band2'],
    tailBands: ['band1', 'band0'],
    nose: [0x3c, 0x2c, 0x2a],
    nostril: [0x12, 0x0a, 0x08],
  },
  // B — marigold-orange, butter cream pads and belly, the mane's rings fuchsia (by the face) and hot orange
  B: {
    colors: {
      body: [0xf5, 0x9a, 0x1c],
      cream: [0xfd, 0xe8, 0xa8],
      mane0: [0xe8, 0x2f, 0x8c],
      mane1: [0xff, 0x5c, 0x18],
      mane2: [0xd8, 0x46, 0x12],
      dark: [0x9a, 0x26, 0x56],
      pink: [0xf6, 0xc0, 0xc8],
      band0: [0x1f, 0xb5, 0xa8],
      band1: [0xe8, 0x2f, 0x8c],
      band2: [0xff, 0xd8, 0x30],
      band3: [0x2a, 0x4f, 0xc9],
    },
    mane: 'rings',
    deal: ['mane0', 'mane1', 'band0', 'band2'],
    cuffs: ['band0', 'band2', 'band0'],
    tailBands: ['band1', 'band0'],
    nose: [0xb4, 0x5c, 0x6a],
    nostril: [0x3a, 0x12, 0x1a],
  },
  // C — an alebrije: a saffron body, the mane's pieces dealt cobalt, fuchsia, marigold and turquoise, turquoise cuffs
  C: {
    colors: {
      body: [0xf4, 0xb6, 0x1c],
      cream: [0xff, 0xf1, 0xc4],
      mane0: [0xf7, 0x86, 0x1e],
      mane1: [0xe3, 0x30, 0x8a],
      mane2: [0x2a, 0x4f, 0xc9],
      dark: [0x1e, 0x2c, 0x7c],
      pink: [0xf6, 0xb8, 0xc8],
      band0: [0x2a, 0x4f, 0xc9],
      band1: [0xe3, 0x30, 0x8a],
      band2: [0xf7, 0x86, 0x1e],
      band3: [0x1f, 0xb5, 0xa8],
    },
    mane: 'dealt',
    deal: ['band0', 'band1', 'band2', 'band3'],
    cuffs: ['band3', 'band1', 'band3'],
    tailBands: ['band3', 'band1'],
    nose: [0x2c, 0x22, 0x3c],
    nostril: [0x0e, 0x0a, 0x16],
  },
}
/** regions without paper: none (the nose is its own piece, the mouth and the ear cups are ink) */
export const BARE_REGIONS: Region[] = []
export const LEON_PAPER = (palette: LeonPaletteKey, tileScale = 1): Paper => ({
  colors: REGIONS.map((r) => PALETTES[palette].colors[r]),
  tileW: TILE_W * tileScale,
  tileH: TILE_H * tileScale,
  vox: VOX,
})
/** a palette colour as a CSS hex (for the eye lids) */
export const regionHex = (palette: LeonPaletteKey, r: Region) => '#' + PALETTES[palette].colors[r].map((c) => c.toString(16).padStart(2, '0')).join('')

// ── the design: every number of a variant's shape ─────────────────────────────
const LEGS = ['FL', 'FR', 'BL', 'BR'] as const
type LegKey = (typeof LEGS)[number]
const legSide = (k: LegKey) => (k === 'FL' || k === 'BL' ? 1 : -1)
const kneeIdx = (k: LegKey) => (k[0] === 'F' ? 1 : 2)
/** past this head-local x the muzzle is drawn longer (see Shape.muz) */
const MUZ_X0 = 0.1
/** the head's pitch (+ = muzzle up) */
const HEAD_PITCH = -0.12

/** A's legs (hip → elbow / stifle → wrist / hock → ankle; x, y), each point's share of the leg's z, and the radii: the
 * fore legs long, nearly straight posts under the shoulders, the elbow at the chest's floor; the hind legs from the
 * haunch forward to the stifle, back down to an angled hock, then straight down to the paw */
const LEG_BASE = {
  F: { pts: [[0.43, 0.92], [0.35, 0.645], [0.45, 0.22], [0.46, 0.13]] as [number, number][], zk: [0.95, 1, 0.95, 0.97], r: [0.13, 0.112, 0.084, 0.09] },
  B: { pts: [[-0.7, 0.9], [-0.57, 0.6], [-0.78, 0.3], [-0.72, 0.13]] as [number, number][], zk: [0.8, 0.88, 0.92, 0.95], r: [0.16, 0.124, 0.08, 0.088] },
}
/** the legs' z (fore and hind), set inboard: a lion is narrow head-on */
const LEG_Z = 0.15

/** the tail: a Catmull-Rom curve through these (A's, before the body's transform) from the croup, hanging in a J,
 * the tip curling up and back */
const TAIL_CTRL: [number, number][] = [
  [-0.9, 1.07],
  [-1.06, 1.0],
  [-1.2, 0.82],
  [-1.28, 0.6],
  [-1.32, 0.44],
  [-1.37, 0.35],
  [-1.47, 0.35],
  [-1.55, 0.44],
]
/** the tail's radius along its length (0 root … 1 tip): thin, tapering a little */
const TAIL_PROFILE: [number, number][] = [
  [0, 0.06],
  [0.12, 0.046],
  [0.5, 0.037],
  [0.85, 0.033],
  [1, 0.03],
]
const TAIL_SAMPLES = 24
/** the tail bones' pivots: which of the tail's points each of the chain's four bones starts at */
const TAIL_JOINTS = [0, 6, 12, 18]
/** the tuft: past this along the tail (0 … 1) it is dark; its bulb's half-length and radius */
const TUFT_T = 0.87
const TUFT = { along: 0.085, r: 0.058 }

/** the ears (head-local): round cupped discs on the crown's corners, set wide (the oso's EAR_DISC) */
const EAR_BASE: V3 = [0.0, 0.112, 0.165]
const EAR_DIR: V3 = [-0.25, 1, 0.6]
const EAR_DISC = { r: 0.09, up: 0.085, lift: 0.024 }
const EAR_FLAT = 0.62
const EAR_CUP = { r: 0.64, front: 0.55, depth: 0.72, rise: 0.1 }
const EAR_INK = { at: -0.1, slope: 400, margin: 0.002, near: 0.012 }

export interface Ear {
  part: Part
  solid: Part
  cup: Part
  base: V3
  c: V3
  /** the cupped face's direction */
  fv: V3
}

export interface Design {
  v: LeonVariant
  S: Shape
  HK: number
  HEAD_C: V3
  HEAD_AXES: [V3, V3, V3]
  hdir: (l: V3) => V3
  hat: (l: V3) => V3
  hlocal: (p: V3) => V3
  hr: (r: V3) => V3
  /** a muzzle part's radii: drawn longer along x by the muzzle's stretch */
  hm: (r: V3) => V3
  /** A's body coordinates → this variant's */
  bp: (x: number, y: number, z: number) => V3
  legPts: (k: LegKey) => V3[]
  legR: (k: LegKey) => number[]
  paw: { fwd: number; y: number; r: V3; top: number; blend: number }
  toes: { fwd: number; y: number; dz: number; r: number; back: number; blend: number }
  /** the cuffs' first tile row (just above the paw) */
  cuffRow: number
  ears: [Ear, Ear]
  tailPts: V3[]
  tailU: number[]
  tailR: number[]
  neckPts: V3[]
  /** the mouth slit's half-gap at the lips (head-local; the jaguar's 0.0116 world, so the mesher keeps the lips apart) */
  gap: number
  /** the jaw's turn at rest that presses the lips shut (rad) */
  jawShut: number
  pivots: V3[]
}

const designs = new Map<LeonVariant, Design>()

/** The variant's design (cached). Node-safe and cheap: the stage calls it too, for the rig's pivots. */
export function design(v: LeonVariant): Design {
  const hit = designs.get(v)
  if (hit) return hit
  const S = SHAPES[v]
  const HK = S.headK
  const bx = (x: number) => x * S.len
  const by = (y: number) => y - S.drop
  const bp = (x: number, y: number, z: number): V3 => [bx(x), by(y), z]
  const neckEnd = bp(0.95, 1.13, 0)
  const HEAD_C: V3 = [neckEnd[0] + 0.17 * (HK / 0.8), neckEnd[1] + 0.04, 0]
  const HC = Math.cos(HEAD_PITCH)
  const HS = Math.sin(HEAD_PITCH)
  const hdir = (l: V3): V3 => [l[0] * HC - l[1] * HS, l[0] * HS + l[1] * HC, l[2]]
  const warp = (x: number) => (x <= MUZ_X0 ? x : MUZ_X0 + (x - MUZ_X0) * S.muz)
  const unwarp = (x: number) => (x <= MUZ_X0 ? x : MUZ_X0 + (x - MUZ_X0) / S.muz)
  const hat = (l: V3): V3 => add(HEAD_C, hdir([warp(l[0]), l[1], l[2]]), HK)
  const hlocal = (p: V3): V3 => {
    const q = mul(sub(p, HEAD_C), 1 / HK)
    return [unwarp(q[0] * HC + q[1] * HS), -q[0] * HS + q[1] * HC, q[2]]
  }
  const hr = (r: V3): V3 => mul(r, HK)
  const hm = (r: V3): V3 => [r[0] * HK * S.muz, r[1] * HK, r[2] * HK]
  const HEAD_AXES: [V3, V3, V3] = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]

  const legZ = LEG_Z + 0.12 * (S.paw - 1)
  const legPts = (k: LegKey): V3[] => {
    const b = LEG_BASE[k[0] as 'F' | 'B']
    const z = legZ * legSide(k)
    const yh = b.pts[0]![1]
    const yh2 = by(yh)
    return b.pts.map(([x, y], i): V3 => [bx(x), i === b.pts.length - 1 ? y : 0.13 + ((y - 0.13) * (yh2 - 0.13)) / (yh - 0.13), z * b.zk[i]!])
  }
  const legR = (k: LegKey) => LEG_BASE[k[0] as 'F' | 'B'].r.map((r) => r * S.legR)
  const P = S.paw
  const paw = { fwd: 0.035 * P, y: 0.08 * P, r: [0.115 * P, 0.088 * P, 0.112 * P] as V3, top: 0.165 * P, blend: 0.08 }
  const toes = { fwd: 0.1 * P, y: 0.058 * P, dz: 0.062 * P, r: 0.048 * P, back: 0.026 * P, blend: 0.016 }
  const cuffRow = Math.ceil((paw.top + 0.012) / TILE_H)

  // the ears: discs up and out off the crown, flattened front to back, the front cupped by a smaller sunk disc
  const earPart = (side: 1 | -1): Ear => {
    const base = hat([EAR_BASE[0], EAR_BASE[1], EAR_BASE[2] * side])
    const d = norm(hdir([EAR_DIR[0], EAR_DIR[1], EAR_DIR[2] * side]))
    const fv = norm(tangent(hdir([1, 0, 0.3 * side]), d))
    const lat = norm(cross(d, fv))
    const R = EAR_DISC.r * HK
    const Ru = EAR_DISC.up * HK
    const c = add(base, d, EAR_DISC.lift * HK)
    const solid = ellipsoid(side === 1 ? 'earL' : 'earR', c, [Ru, R, R * EAR_FLAT], 0.05, [d, lat, fv])
    const cupC = add(add(c, d, Ru * EAR_CUP.rise), fv, R * EAR_FLAT + R * EAR_CUP.front - R * EAR_CUP.depth)
    const cup = ellipsoid('cup', cupC, [Ru * EAR_CUP.r, R * EAR_CUP.r, R * EAR_CUP.front], 0, [d, lat, fv])
    return { part: { ...solid, dist: (x, y, z) => -smin(-solid.dist(x, y, z), cup.dist(x, y, z), 0.012) }, solid, cup, base, c, fv }
  }
  const ears: [Ear, Ear] = [earPart(1), earPart(-1)]

  // the tail, sampled densely along its Catmull-Rom curve
  const ctrl = TAIL_CTRL.map(([x, y]) => bp(x, y, 0))
  const at = (i: number) => ctrl[Math.min(ctrl.length - 1, Math.max(0, i))]!
  const tailPts: V3[] = []
  for (let s = 0; s <= TAIL_SAMPLES; s++) {
    const g = (s / TAIL_SAMPLES) * (ctrl.length - 1)
    const i = Math.min(ctrl.length - 2, Math.floor(g))
    const u = g - i
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    const w0 = -0.5 * u ** 3 + u * u - 0.5 * u
    const w1 = 1.5 * u ** 3 - 2.5 * u * u + 1
    const w2 = -1.5 * u ** 3 + 2 * u * u + 0.5 * u
    const w3 = 0.5 * u ** 3 - 0.5 * u * u
    tailPts.push([0, 1, 2].map((a) => p0[a]! * w0 + p1[a]! * w1 + p2[a]! * w2 + p3[a]! * w3) as V3)
  }
  const cum = [0]
  for (let i = 1; i < tailPts.length; i++) cum.push(cum[i - 1]! + len(sub(tailPts[i]!, tailPts[i - 1]!)))
  const tailU = cum.map((c) => c / cum[cum.length - 1]!)
  const tailR = tailU.map((u) => lerpTable(TAIL_PROFILE, u))

  const neckPts = [bp(0.5, 1.0, 0), neckEnd]
  const gap = 0.0116 / HK
  // (the lips' gap over the hinge's distance to their front: the turn that brings the lower lip up to the upper)
  const jawShut = (2 * gap * HK) / (0.32 * HK * (0.85 + 0.15 * S.muz))
  const pivots: V3[] = [
    [0, 0, 0],
    bp(0.52, 1.04, 0),
    add(neckEnd, [0, 0.03, 0]),
    ears[0].base,
    ears[1].base,
    ...TAIL_JOINTS.map((i) => tailPts[i]!),
    ...LEGS.map((k) => legPts(k)[0]!),
    ...LEGS.map((k) => legPts(k)[kneeIdx(k)]!),
    hat([JAW_HINGE[0], JAW_HINGE[1], 0]),
    hat(LIP_AT),
    hat([LIP_AT[0], LIP_AT[1], -LIP_AT[2]]),
    hat(LIP_LOW_AT),
    hat(BROW_AT),
    hat([BROW_AT[0], BROW_AT[1], -BROW_AT[2]]),
    hat([-0.1, 0, 0]),
    bp(0.62, 1.13, 0),
  ]
  const D: Design = { v, S, HK, HEAD_C, HEAD_AXES, hdir, hat, hlocal, hr, hm, bp, legPts, legR, paw, toes, cuffRow, ears, tailPts, tailU, tailR, neckPts, gap, jawShut, pivots }
  designs.set(v, D)
  return D
}

// ── bones ───────────────────────────────────────────────────────────────────
export const BONES = [
  'root',
  'neck',
  'head',
  'earL',
  'earR',
  'tail0',
  'tail1',
  'tail2',
  'tail3',
  'upFL',
  'upFR',
  'upBL',
  'upBR',
  'lowFL',
  'lowFR',
  'lowBL',
  'lowBR',
  'jaw',
  'lipL',
  'lipR',
  'lipLow',
  'browL',
  'browR',
  'ruff',
  'hood',
] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 2, 0, 5, 6, 7, 0, 0, 0, 0, 9, 10, 11, 12, 2, 2, 2, 17, 2, 2, 2, 1]
export const HEAD_BONE = 2
export const TAIL_BONE = 5
const UP_BONE = 9
const LOW_BONE = 13
export const JAW_BONE = 17
const LIP_BONE = 18
const LIP_LOW_BONE = 20
const BROW_BONE = 21
const RUFF_BONE = 23
const HOOD_BONE = 24
/** the face bones' pivots (head-local): the jaw's hinge, each lip side over its canine, the lower lip, each brow */
const JAW_HINGE: [number, number] = [-0.02, -0.125]
const LIP_AT: V3 = [0.28, -0.12, 0.06]
const LIP_LOW_AT: V3 = [0.27, -0.2, 0]
const BROW_AT: V3 = [0.205, 0.085, 0.115]

// ── shape ───────────────────────────────────────────────────────────────────
/** the head (head-local): a broad, low, flat-topped skull; the jaguar's square muzzle of two tall whisker pads, its
 * lower jaw and chin, drawn longer (Shape.muz); a long straight bridge (the Roman nose) and a heavy brow roll */
const CRANIUM_R: V3 = [0.215, 0.152, 0.19]
const PAD_C: V3 = [0.282, -0.09, 0.066]
const PAD_R: V3 = [0.074, 0.076, 0.088]
const JAW_C: V3 = [0.13, -0.172, 0]
const JAW_R: V3 = [0.172, 0.056, 0.12]
const CHIN_C: V3 = [0.245, -0.207, 0]
const CHIN_R: V3 = [0.068, 0.054, 0.08]
const MANDIBLE = { pts: [[-0.04, -0.188, 0.11], [0.12, -0.211, 0.085], [0.245, -0.228, 0.045]] as V3[], r: [0.034, 0.03, 0.028], blend: 0.03 }
const JOWL = { c: [-0.04, -0.08, 0.125] as V3, r: [0.14, 0.12, 0.1] as V3 }
const NOSE_DOME_C: V3 = [0.268, -0.027, 0]
const NOSE_DOME_R: V3 = [0.05, 0.042, 0.072]
/** the brow roll over each eye, temple → top of the bridge (head-local, z per side), level (a calm face) */
const BROW = {
  pts: [
    [0.13, 0.1, 0.19],
    [0.205, 0.085, 0.115],
    [0.25, 0.068, 0.045],
  ] as V3[],
  r: [0.015, 0.02, 0.013],
}
const BROW_OVER = 0.03
const FOREHEAD_C: V3 = [0.065, 0.092, 0]
const FOREHEAD_R: V3 = [0.13, 0.06, 0.13]
/** the long straight bridge from between the brows down to the nose pad */
const BRIDGE = { from: [0.14, 0.058, 0] as V3, to: [0.275, 0.03, 0] as V3, r: [0.062, 0.054] as [number, number], blend: 0.04 }
const FACE_C: V3 = [0.06, 0.02, 0]
const FACE_R: V3 = [0.15, 0.09, 0.22]
const THROAT = { c: [0.03, -0.3, 0] as V3, r: [0.17, 0.085, 0.16] as V3, blend: 0.03 }

/** A leg: the tapered tube with its paw and toes blended on (one part, so the union between legs stays tiny). */
export function legPart(D: Design, k: LegKey): Part {
  const pts = D.legPts(k)
  const R = D.legR(k)
  const leg = tube(`leg${k}`, pts, R, LEG_BLEND)
  const [x, , z] = pts[pts.length - 1]!
  const { paw: PAW, toes: TOES } = D
  const pawP = ellipsoid('paw', [x + PAW.fwd, PAW.y, z], PAW.r, 0)
  const toes = [-1, 0, 1].map((i) => ellipsoid('toe', [x + PAW.fwd + TOES.fwd - Math.abs(i) * TOES.back, TOES.y, z + i * TOES.dz], [TOES.r, TOES.r * 0.9, TOES.r * 0.95], 0))
  const pawDist = (px: number, py: number, pz: number) => {
    let d = pawP.dist(px, py, pz)
    for (const t of toes) d = smin(d, t.dist(px, py, pz), TOES.blend)
    return d
  }
  const bc: V3 = [(pts[0]![0] + x) / 2, pts[0]![1] / 2, z]
  const br = Math.max(...pts.map((q, i) => len(sub(q, bc)) + R[i]!), len(sub([x + PAW.fwd, PAW.y, z], bc)) + PAW.r[0] + TOES.fwd) + 0.01
  return { ...leg, bc, br, dist: (px, py, pz) => smax(smin(leg.dist(px, py, pz), pawDist(px, py, pz), PAW.blend), -py, 0.014) }
}
const LEG_UNION_K = 0.008
const LEG_BLEND = 0.07

/** The body's parts: barrel, chest, shoulders, haunches, neck, head, tail (the ears, legs and mane are blended in
 * by leonField). */
export function bodyParts(D: Design): Part[] {
  const { bp, hat, hr, hm, HEAD_AXES: AX } = D
  const parts: Part[] = []
  // the long level barrel, narrow head-on (squashed sideways), the withers its high point
  parts.push(squashed(tube('torso', [bp(0.42, 0.95, 0), bp(-0.2, 0.94, 0), bp(-0.74, 0.93, 0)], [0.27, 0.23, 0.25], 0), bp(0, 0.94, 0), [0, 0, 1], 0.82))
  // the deep chest down to the elbows, running back into the tucked belly
  parts.push(squashed(tube('chest', [bp(0.36, 0.83, 0), bp(-0.24, 0.87, 0)], [0.21, 0.15], 0.12), bp(0, 0.85, 0), [0, 0, 1], 0.85))
  parts.push(ellipsoid('breast', bp(0.6, 0.93, 0), [0.15, 0.21, 0.15], 0.12))
  parts.push(ellipsoid('flank', bp(-0.18, 0.92, 0), [0.48, 0.19, 0.2], 0.12))
  for (const side of [1, -1]) {
    parts.push(ellipsoid('shoulder', bp(0.4, 0.97, 0.11 * side), [0.2, 0.24, 0.13], 0.14))
    parts.push(ellipsoid('blade', bp(0.3, 1.1, 0.08 * side), [0.26, 0.1, 0.09], 0.14))
    parts.push(ellipsoid('haunch', bp(-0.72, 0.93, 0.1 * side), [0.27, 0.28, 0.15], 0.1))
  }
  parts.push(tube('neck', D.neckPts, [0.23, 0.2], 0.14))
  parts.push(ellipsoid('cranium', D.HEAD_C, hr(CRANIUM_R), 0.13, AX))
  for (const side of [1, -1]) parts.push(ellipsoid('cheek', hat([JOWL.c[0], JOWL.c[1], JOWL.c[2] * side]), hr(JOWL.r), 0.1, AX))
  parts.push(ellipsoid('face', hat(FACE_C), hr(FACE_R), 0.12, AX))
  parts.push(ellipsoid('forehead', hat(FOREHEAD_C), hr(FOREHEAD_R), 0.14, AX))
  parts.push(tube('bridge', [hat(BRIDGE.from), hat(BRIDGE.to)], [BRIDGE.r[0] * D.HK, BRIDGE.r[1] * D.HK], BRIDGE.blend))
  parts.push(ellipsoid('muzzle', hat([0.195, -0.06, 0]), hm([0.165, 0.1, 0.15]), 0.08, AX))
  for (const side of [1, -1]) parts.push(ellipsoid('pad', hat([PAD_C[0], PAD_C[1], PAD_C[2] * side]), hm(PAD_R), 0.035, AX))
  parts.push(ellipsoid('jaw', hat(JAW_C), hm(JAW_R), 0.08, AX))
  parts.push(ellipsoid('chin', hat(CHIN_C), hm(CHIN_R), 0.04, AX))
  for (const side of [1, -1])
    parts.push(
      tube(
        'jaw',
        MANDIBLE.pts.map((p) => hat([p[0], p[1], p[2] * side])),
        MANDIBLE.r.map((r) => r * D.HK),
        MANDIBLE.blend,
      ),
    )
  parts.push(ellipsoid('noseDome', hat(NOSE_DOME_C), hm(NOSE_DOME_R), 0.03, AX))
  // a soft swell under the tail's root, then the thin tail and its tuft
  parts.push(ellipsoid('tailRoot', bp(-0.88, 1.04, 0), [0.1, 0.09, 0.075], 0.07))
  parts.push(tube('tail', D.tailPts, D.tailR, 0.05))
  if (D.S.mane !== 'ribbons') parts.push(tuftPart(D))
  return parts
}

/** the tail's position and direction at u (0 … 1) along it */
function tailAt(D: Design, u: number): { p: V3; t: V3 } {
  let i = 1
  while (i < D.tailU.length - 1 && D.tailU[i]! < u) i++
  const k = (u - D.tailU[i - 1]!) / (D.tailU[i]! - D.tailU[i - 1]! || 1)
  return { p: add(mul(D.tailPts[i - 1]!, 1 - k), D.tailPts[i]!, k), t: norm(sub(D.tailPts[i]!, D.tailPts[i - 1]!)) }
}

/** the dark tuft: a bulb round the tail's last stretch, longest along it */
function tuftPart(D: Design): Part {
  const { p, t } = tailAt(D, 0.94)
  const side: V3 = [0, 0, 1]
  const n = norm(cross(t, side))
  return ellipsoid('tuft', p, [TUFT.along, TUFT.r, TUFT.r], 0.03, [t, n, side])
}

/** C's tail tuft: five short flat ribbon locks fanning from the tail's tip */
function tuftRibbons(D: Design): Part[] {
  const { p, t } = tailAt(D, 0.97)
  const side: V3 = [0, 0, 1]
  const n = norm(cross(t, side))
  const out: Part[] = []
  for (let i = 0; i < 5; i++) {
    const a = ((i - 2) / 2) * 0.55
    const d = norm(add(add(t, n, Math.sin(a) * 0.9), side, Math.cos(a * 2.3) * 0.25 * (i % 2 ? 1 : -1)))
    const pts: V3[] = [0, 1, 2, 3, 4].map((s) => add(add(p, t, -0.03 + 0.01 * s), d, 0.04 * s))
    const fl = norm(cross(d, side))
    out.push(ribbon(`tuftLock${i}`, pts, [0.03, 0.036, 0.034, 0.028, 0.016], pts.map(() => (Math.abs(dot(fl, side)) > 0.9 ? n : side)), 0.45, 0.012))
  }
  return out
}

/** The heavy brows, one per side (added over the carved eye sockets). */
const browParts = (D: Design): Part[] =>
  [1, -1].map((side) =>
    tube(
      'brow',
      BROW.pts.map((p) => D.hat([p[0], p[1], p[2] * side])),
      BROW.r.map((r) => r * D.HK),
      0,
    ),
  )

/** A flat ribbon along `pts` (the caballo's ribbon(): an ellipse `w` wide and `flat` × w thick, its flat side facing
 * `ns`), with PartInfo.t its arc length 0 … 1. */
function ribbon(name: string, pts: V3[], w: number[], ns: V3[], flat: number, k = 0): Part {
  const n = pts.length - 1
  const segs = pts.slice(0, n).map((a, i) => {
    const b = pts[i + 1]!
    const ab = sub(b, a)
    const l = Math.hypot(...ab)
    return { a, ab, len: l, l2: l * l || 1, n0: ns[i]!, n1: ns[i + 1]!, w0: w[i]!, w1: w[i + 1]!, mid: add(a, ab, 0.5), rad: l / 2 + Math.max(w[i]!, w[i + 1]!) }
  })
  const cum: number[] = [0]
  for (let i = 0; i < n; i++) cum.push(cum[i]! + segs[i]!.len)
  const total = cum[n]! || 1
  const lo: V3 = [Infinity, Infinity, Infinity]
  const hi: V3 = [-Infinity, -Infinity, -Infinity]
  pts.forEach((p, i) => {
    for (let j = 0; j < 3; j++) {
      lo[j] = Math.min(lo[j]!, p[j]! - w[i]!)
      hi[j] = Math.max(hi[j]!, p[j]! + w[i]!)
    }
  })
  const bc: V3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2]
  const br = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2
  let raw = 0
  const seg = (i: number, x: number, y: number, z: number) => {
    const g = segs[i]!
    const px = x - g.a[0]
    const py = y - g.a[1]
    const pz = z - g.a[2]
    raw = (px * g.ab[0] + py * g.ab[1] + pz * g.ab[2]) / g.l2
    const u = raw < 0 ? 0 : raw > 1 ? 1 : raw
    let nx = g.n0[0] + (g.n1[0] - g.n0[0]) * u
    let ny = g.n0[1] + (g.n1[1] - g.n0[1]) * u
    let nz = g.n0[2] + (g.n1[2] - g.n0[2]) * u
    const nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1
    nx /= nl
    ny /= nl
    nz /= nl
    const wa = g.w0 + (g.w1 - g.w0) * u
    const wb = wa * flat
    const dx = px - g.ab[0] * u
    const dy = py - g.ab[1] * u
    const dz = pz - g.ab[2] * u
    const dn = dx * nx + dy * ny + dz * nz
    const ex = dx - nx * dn
    const ey = dy - ny * dn
    const ez = dz - nz * dn
    const q = Math.sqrt(ex * ex + ey * ey + ez * ez)
    const qa = q / wa
    const nb = dn / wb
    const k0 = Math.sqrt(qa * qa + nb * nb)
    const qa2 = qa / wa
    const nb2 = nb / wb
    const k1 = Math.sqrt(qa2 * qa2 + nb2 * nb2)
    return k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -wb
  }
  const near = (i: number, x: number, y: number, z: number, m: number) => {
    const g = segs[i]!
    const dx = x - g.mid[0]
    const dy = y - g.mid[1]
    const dz = z - g.mid[2]
    const r = m + g.rad
    return r > 0 && dx * dx + dy * dy + dz * dz < r * r
  }
  return {
    name,
    k,
    bc,
    br,
    dist(x, y, z) {
      let m = Infinity
      for (let i = 0; i < n; i++) if (m === Infinity || near(i, x, y, z, m)) m = Math.min(m, seg(i, x, y, z))
      return m
    },
    info(x, y, z, out) {
      let m = Infinity
      for (let i = 0; i < n; i++) {
        if (m !== Infinity && !near(i, x, y, z, m)) continue
        const d = seg(i, x, y, z)
        if (d < m) {
          m = d
          out.t = Math.min(1, Math.max(0, (cum[i]! + raw * segs[i]!.len) / total))
        }
      }
      out.a = 0
      out.r = m
    },
  }
}

/** A torus round the head's forward axis (centre head-local `cl`, ring radius R and tube radius r in lion space);
 * PartInfo.t is the angle round the face (0 at the top, 0.5 under the chin). */
function ruffRing(D: Design, name: string, cl: V3, R: number, r: number, k: number): Part {
  const c = D.hat(cl)
  const ax = D.hdir([1, 0, 0])
  const up = D.hdir([0, 1, 0])
  const ring = (x: number, y: number, z: number) => {
    const q: V3 = [x - c[0], y - c[1], z - c[2]]
    const a = dot(q, ax)
    const perp = sub(q, mul(ax, a))
    return { a, perp, d: Math.hypot(len(perp) - R, a) - r }
  }
  return {
    name,
    k,
    bc: c,
    br: R + r,
    dist: (x, y, z) => ring(x, y, z).d,
    info(x, y, z, out) {
      const { perp, d } = ring(x, y, z)
      out.t = (Math.atan2(perp[2], dot(perp, up)) / (2 * Math.PI) + 1) % 1
      out.a = 0
      out.r = d
    },
  }
}

// ── the mane ────────────────────────────────────────────────────────────────
/** a mane piece's paint: a fixed ring band (petals), or dealt by its index (`idx`), or by distance from the face */
interface ManeMeta {
  kind: 'base' | 'lump' | 'petal' | 'lock'
  ring?: 0 | 1 | 2
  idx?: number
}
/**
 * The mane's front cut (head-local): the mane keeps behind x < MANE_CUT.x0 − MANE_CUT.slope × y, so it stops behind
 * the eyes and cheeks, halfway over the ears on top and forward under the chin: the face sits in the mane as in a
 * ring, not under it.
 */
const MANE_CUT = { x0: 0.0, slope: 0.35, k: 0.03 }
/** the mane's blend into the body, and its lumps' and pieces' blends with each other */
const MANE_BLEND = 0.05
/** the ruff's ring (head-local centre x, ring and tube radii in head units) */
const RUFF = { x: -0.05, R: 0.235, r: 0.115 }
/** the ring bands by the 3D distance from the face's centre (FACE_PT, head-local), in head units (palettes in
 * 'rings': mane0 nearer than d[0], mane1 than d[1], mane2 beyond) */
const FACE_PT: V3 = [0.12, -0.02, 0]
const RING_D: [number, number] = [0.42, 0.58]

export interface Mane {
  parts: Part[]
  meta: Map<Part, ManeMeta>
  /** the mane's field (its front cut included) */
  field: Field
}

/**
 * The variant's mane, sculpted on `core` (the body's field without it): A's base hood with broad lumps on its rim
 * and topline, B's two petal rings round a small hood, C's base hood under ribbon locks swept back and down.
 */
export function maneParts(D: Design, core: Field): Mane {
  const { hat, hdir, HK, bp } = D
  const meta = new Map<Part, ManeMeta>()
  const parts: Part[] = []
  const push = (p: Part, m: ManeMeta) => {
    parts.push(p)
    meta.set(p, m)
  }
  const ax = hdir([1, 0, 0])
  const up = hdir([0, 1, 0])
  const side: V3 = [0, 0, 1]
  const rand = seeded(D.v === 'A' ? 71 : D.v === 'B' ? 72 : 73)
  const ringC = (x: number) => hat([x, 0, 0])
  const radial = (th: number): V3 => add(mul(up, Math.cos(th)), side, Math.sin(th))
  const kind = D.S.mane
  // the base: the ruff's ring round the face, the hood back over the neck to behind the shoulders, the bib down the
  // throat and chest between the fore legs (smaller under B's petals, slimmer under C's locks)
  const slim = kind === 'petals' ? 0.7 : 1
  const ruffR = RUFF.R * HK * (kind === 'petals' ? 0.72 : 1)
  const ruffr = RUFF.r * HK * slim
  push(ruffRing(D, 'ruff', [RUFF.x - (kind === 'petals' ? 0.03 : 0), 0, 0], ruffR, ruffr, MANE_BLEND), { kind: 'base', ...(kind === 'petals' ? { ring: 1 as const } : {}) })
  const hoodPts: V3[] = [hat([-0.14, 0.02, 0]), bp(0.74, 1.15, 0), bp(0.42, 1.09, 0), bp(0.12, 1.02, 0)]
  const hoodR = [0.24, 0.255, 0.23, 0.18].map((r) => r * slim * (kind === 'petals' ? 0.85 : 1))
  push(tube('hood', hoodPts, hoodR, 0.06), { kind: 'base', ...(kind === 'petals' ? { ring: 2 as const } : {}) })
  const bibPts: V3[] = [hat([-0.02, -0.2, 0]), bp(0.74, 0.8, 0), bp(0.62, 0.62, 0)]
  if (kind !== 'petals') push(tube('bib', bibPts, [0.17, 0.18, 0.12].map((r) => r * slim), 0.06), { kind: 'base' })
  const base = fieldOf(parts)
  const g: Field = (x, y, z) => smin(core(x, y, z), base(x, y, z), MANE_BLEND)
  /** a lump of radius r sunk `sink` into the surface hit from `from` along `dir` */
  const lumpAt = (from: V3, dir: V3, r: number, sink: number) => {
    const { p, n } = hitSurface(g, from, dir, 1.2)
    return ellipsoid('lump', add(p, n, -sink), [r, r, r], 0.035)
  }
  if (kind === 'lumps') {
    let i = 0
    // two rows of broad lumps round the ruff's rim (the second behind, staggered), so its outline scallops
    for (const row of [0, 1]) {
      const n = 16
      for (let j = 0; j < n; j++) {
        const th = ((j + row * 0.5) / n) * 2 * Math.PI + (rand() - 0.5) * 0.12
        const r = (0.075 + 0.02 * rand() + 0.01 * row) * (HK / 0.8)
        const c = add(add(ringC(RUFF.x - 0.03 - row * 0.14 - rand() * 0.03), radial(th), ruffR + ruffr * (0.45 + 0.1 * row)), [0, 0, 0])
        push(ellipsoid('lump', c, [r, r, r * 0.92], 0.035), { kind: 'lump', idx: i++ })
      }
    }
    // the topline: broad lumps along the hood's top from the crown back to the withers, seeded first
    const along = (t: number) => {
      const s = t * (hoodPts.length - 1)
      const k = Math.min(hoodPts.length - 2, Math.floor(s))
      return add(mul(hoodPts[k]!, 1 - (s - k)), hoodPts[k + 1]!, s - k)
    }
    for (const t of [0.12, 0.3, 0.48, 0.66, 0.84]) push(lumpAt(along(t), [0.15, 1, 0], 0.1 - 0.025 * t, 0.035), { kind: 'lump', idx: i++ })
    // the hood's sides, two rows a side
    for (const t of [0.2, 0.45, 0.7, 0.9])
      for (const a of [0.95, 1.65])
        for (const s of [1, -1]) push(lumpAt(along(t), [0.1, Math.cos(a), Math.sin(a) * s], 0.088 - 0.02 * t, 0.03), { kind: 'lump', idx: i++ })
    // the bib's front, down the chest
    for (const t of [0.35, 0.6, 0.85]) {
      const s = t * (bibPts.length - 1)
      const k = Math.min(bibPts.length - 2, Math.floor(s))
      const q = add(mul(bibPts[k]!, 1 - (s - k)), bibPts[k + 1]!, s - k)
      for (const zs of [0.55, -0.55]) push(lumpAt(q, [1, -0.25, zs], 0.08, 0.03), { kind: 'lump', idx: i++ })
    }
  } else if (kind === 'petals') {
    // B: two rings of broad flat petals round the face, their points outward (a sun piñata's ruff); the outer ring
    // behind the inner one and staggered between its petals
    let i = 0
    for (const ring of [0, 1] as const) {
      const n = 12
      const x = ring === 0 ? -0.02 : -0.13
      const R0 = (ring === 0 ? 0.17 : 0.2) * HK
      const L0 = (ring === 0 ? 0.17 : 0.215) * HK
      const w = (ring === 0 ? 0.072 : 0.082) * HK
      for (let j = 0; j < n; j++) {
        const th = ((j + ring * 0.5) / n) * 2 * Math.PI
        // (none straight down under the chin: head-on its point poked out between the fore legs as a nub)
        if (ring === 0 && Math.cos(th) < -0.95) continue
        const u = radial(th)
        const root = add(ringC(x), u, R0)
        // (shorter under the chin, so no point pokes down between the fore legs; every petal leaning back a little
        // more toward its tip, so the ruff is a shallow dish with depth from the side, not a flat plate)
        const L = L0 * (1 - 0.3 * smooth(0.6, 0.95, -Math.cos(th)))
        const pts: V3[] = [0, 0.3, 0.55, 0.8, 1].map((s) => add(add(root, u, L * s), ax, -(0.05 + 0.04 * ring) * HK * s * (1 + s)))
        const t = tube('petal', pts, [w * 0.75, w, w * 0.88, w * 0.5, 0.013], 0.02, ax)
        push(squashed(t, root, ax, 0.42), { kind: 'petal', ring: ring === 0 ? 0 : 1, idx: i++ })
      }
    }
  } else {
    // C: flat ribbon locks lying on the hood, from round the ruff's rim swept back over the neck and shoulders and
    // down the chest, each its own colour and banded along its length
    const n = 20
    for (let j = 0; j < n; j++) {
      const th = (j / n) * 2 * Math.PI + (rand() - 0.5) * 0.08
      const c = Math.cos(th)
      const u = radial(th)
      let p = hitSurface(g, ringC(RUFF.x + 0.02), u, 1).p
      let dir = norm(add(add(mul(ax, -(0.75 + 0.25 * c)), [0, -(0.3 + 0.5 * (1 - c) * 0.5), 0]), u, 0.25))
      const pts: V3[] = []
      const ns: V3[] = []
      const steps = 11
      const step = (0.066 + 0.014 * rand()) * (1 + 0.2 * (1 - Math.abs(c)))
      for (let s = 0; s <= steps; s++) {
        const gr = gradient(g, ...p)
        const h = hitSurface(g, add(p, gr, 0.1), mul(gr, -1), 0.3)
        const nn = h.n
        pts.push(add(h.p, nn, 0.006))
        ns.push(nn)
        dir = norm(tangent(dir, nn))
        p = add(h.p, dir, step)
      }
      const w = pts.map((_, s) => (0.068 - 0.03 * (s / steps) ** 1.5) * (HK / 0.92))
      push(ribbon('lock', pts, w, ns, 0.28, 0.012), { kind: 'lock', idx: j })
    }
  }
  const all = fieldOf(parts)
  // (the lumps and locks reach at most `reach` past the base hood: well clear of it, its distance less that is a
  // safe lower bound, and the pieces needn't be evaluated — about half the bake's time)
  const reach = kind === 'lumps' ? 0.1 : kind === 'ribbons' ? 0.06 : Infinity
  const field: Field = (x, y, z) => {
    if (reach < Infinity) {
      const b0 = base(x, y, z)
      if (b0 > reach + 0.05) return b0 - reach
    }
    const d = all(x, y, z)
    if (d > 0.08) return d
    const l = D.hlocal([x, y, z])
    const x0 = kind === 'petals' ? 0.06 : MANE_CUT.x0 - MANE_CUT.slope * l[1]
    return smax(d, (l[0] - x0) * HK, MANE_CUT.k)
  }
  return { parts, meta, field }
}

/** The whole field: the body (the throat's tuck carved), the mane blended on, the ears after it (so they show half
 * out of it), then the legs unioned with each other (LEG_UNION_K) and blended on with their own fillet. */
export function leonField(D: Design, parts: Part[], mane: Mane | null): Field {
  const legs = parts.filter((p) => p.name.startsWith('leg'))
  const body = fieldOf(parts.filter((p) => !p.name.startsWith('leg')))
  const tuck = ellipsoid('throat', D.hat(THROAT.c), D.hr(THROAT.r), 0, D.HEAD_AXES)
  const ears = D.ears
  return (x, y, z) => {
    let b = body(x, y, z)
    if (Math.hypot(x - tuck.bc[0], y - tuck.bc[1], z - tuck.bc[2]) - tuck.br < THROAT.blend) b = smax(b, -tuck.dist(x, y, z), THROAT.blend)
    if (mane) b = smin(b, mane.field(x, y, z), MANE_BLEND)
    for (const e of ears) if (Math.hypot(x - e.part.bc[0], y - e.part.bc[1], z - e.part.bc[2]) - e.part.br < b + 0.05) b = smin(b, e.part.dist(x, y, z), e.part.k)
    let l = Infinity
    for (const p of legs) {
      if (Math.hypot(x - p.bc[0], y - p.bc[1], z - p.bc[2]) - p.br > Math.min(l, b + LEG_BLEND)) continue
      l = smin(l, p.dist(x, y, z), LEG_UNION_K)
    }
    return smin(b, l, LEG_BLEND)
  }
}

// ── the mouth ───────────────────────────────────────────────────────────────
/** The mouth, closed at rest (the jaguar's): the lips meet along a thin slit (head-local height `y` at the front,
 * rising `rise` toward the corners; half-gap Design.gap) inside the footprint ellipse `foot`; behind the lips a flat
 * cavity (POCKET) holds the teeth and the tongue. The jaw bone opens it. */
const MOUTH = { y: -0.168, rise: -0.022, foot: { c: [0.2, 0] as [number, number], r: [0.168, 0.138] as [number, number] }, blend: 0.008 }
/** the slit's height along the muzzle and across it: one flat line, a touch of 'ω' under the philtrum */
const mouthY = (x: number, z = 0) =>
  MOUTH.y + MOUTH.rise * smooth(0.24, 0.08, x) + (0.006 * Math.exp(-((z / 0.022) ** 2)) - 0.003 * Math.exp(-(((Math.abs(z) - 0.07) / 0.03) ** 2))) * smooth(0.18, 0.27, x)
const mouthGapOf = (D: Design) => (x: number) => D.gap * (0.36 + 0.64 * smooth(0.12, 0.3, x))
const POCKET: { c: V3; r: V3 }[] = [
  { c: [0.24, mouthY(0.24), 0], r: [0.05, 0.024, 0.075] },
  { c: [0.15, mouthY(0.15), 0], r: [0.11, 0.03, 0.095] },
]
const TONGUE_C: V3 = [0.19, -0.197, 0]
const TONGUE_R: V3 = [0.075, 0.016, 0.042]

export interface Tooth {
  root: V3
  tip: V3
  r: number
  upper: boolean
  blunt?: boolean
}
/** the teeth (head-local root → tip, z per side; root radius in lion space): four canines seated under the lips (their
 * tips only just into the slit, so shut the lips close over them), small incisors between, two blunt back teeth */
function teethOf(D: Design): Tooth[] {
  const out: Tooth[] = []
  const k = D.HK / 0.86
  const gapAt = mouthGapOf(D)
  const both = (t: Tooth) => {
    out.push(t)
    out.push({ ...t, root: [t.root[0], t.root[1], -t.root[2]], tip: [t.tip[0], t.tip[1], -t.tip[2]] })
  }
  both({ root: [0.304, -0.11, 0.057], tip: [0.298, -0.174, 0.053], r: 0.017 * k, upper: true })
  both({ root: [0.282, -0.218, 0.047], tip: [0.288, -0.19, 0.044], r: 0.013 * k, upper: false })
  for (const z of [0.011, 0.023, 0.035]) {
    both({ root: [0.318 - 4 * z * z, -0.13, z], tip: [0.319 - 4 * z * z, -0.151, z], r: 0.0058 * k, upper: true })
    both({ root: [0.297 - 4 * z * z, -0.206, z * 0.92], tip: [0.299 - 4 * z * z, -0.187, z * 0.92], r: 0.0052 * k, upper: false })
  }
  for (const [x, z, drop] of [
    [0.268, 0.063, 0.001],
    [0.25, 0.067, -0.001],
  ] as [number, number, number][])
    both({ root: [x, -0.14, z], tip: [x, mouthY(x, z) + gapAt(x) - drop, z - 0.001], r: 0.0068 * k, upper: true, blunt: true })
  return out
}

const jawSplitY = (x: number, z = 0) => (x >= 0.06 ? mouthY(x, z) : mouthY(0.06) + (JAW_HINGE[1] - mouthY(0.06)) * Math.min(1, (0.06 - x) / (0.06 - JAW_HINGE[0])))
const mouthFoot = (x: number, z: number) => {
  const { c, r } = MOUTH.foot
  return (Math.hypot((x - c[0]) / r[0], z / r[1]) - 1) * Math.min(r[0], r[1])
}
const lipSide = (u: number) => 0.5 * smooth(-0.07, 0, u) + 0.5 * smooth(0, 0.05, u)

/** How a head vertex (head-local) splits between the head and its face bones (the jaguar's faceWeights). */
function faceWeights(D: Design, l: V3) {
  const [x, y, z] = l
  const gapAt = mouthGapOf(D)
  const cavityHalf = (cx: number, cz: number) => {
    let h = mouthFoot(cx, cz) < 0 ? gapAt(cx) : 0
    for (const { c, r } of POCKET) h = Math.max(h, r[1] * Math.sqrt(Math.max(0, 1 - ((cx - c[0]) / r[0]) ** 2 - (cz / r[2]) ** 2)) + (c[1] - mouthY(cx, cz)))
    return h
  }
  const s = y - jawSplitY(x, z)
  const h = Math.max(0.004, cavityHalf(x, z)) + 0.003
  const hw = h + (0.02 - h) * smooth(-0.004, 0.02, mouthFoot(x, z))
  const jawAll = smooth(hw, -hw, s) * smooth(-0.1, 0, x)
  const lipLow = jawAll * smooth(0.004, -0.004, s) * (1 - smooth(0.012, 0.05, -s)) * smooth(0.19, 0.24, x)
  const up = (1 - jawAll) * smooth(-0.004, 0.004, s) * (1 - smooth(0.012, 0.08, s)) * smooth(0.22, 0.3, x)
  const lip: [number, number] = [up * lipSide(z), up * lipSide(-z)]
  const browAt = (sd: number) => {
    const d = Math.hypot((x - BROW_AT[0]) / 0.07, (y - BROW_AT[1] - 0.005) / 0.045, (z - BROW_AT[2] * sd) / 0.075)
    return (1 - jawAll) * Math.exp(-d * d * 1.5)
  }
  const brow: [number, number] = [browAt(1), browAt(-1)]
  return { jaw: jawAll - lipLow, lipLow, lip, brow, head: 1 - jawAll - lip[0] - lip[1] - brow[0] - brow[1] }
}

// ── skin ────────────────────────────────────────────────────────────────────
const GROUP_OF: Record<string, number> = {
  torso: 0,
  chest: 0,
  breast: 0,
  flank: 0,
  shoulder: 0,
  blade: 0,
  haunch: 0,
  tailRoot: 0,
  neck: 1,
  cranium: 2,
  cheek: 2,
  brow: 2,
  muzzle: 2,
  pad: 2,
  chin: 2,
  jaw: 2,
  bridge: 2,
  face: 2,
  forehead: 2,
  noseDome: 2,
  earL: 3,
  earR: 4,
  tail: 5,
  tuft: 5,
  ...Object.fromEntries(LEGS.map((k, i) => [`leg${k}`, 6 + i] as const)),
}
const GROUPS = 10
const BLADE_RIDE = 0.5
const SKIN_TAU = 0.03
/** the mane's sway: the share of its outer part (how far out of the body's surface, over MANE_SWAY.out) that rides
 * the ruff bone (what lies on the head) or the hood bone (on the neck and body) */
const MANE_SWAY = { share: 0.4, out: [0.02, 0.14] as [number, number] }

/** Bone weights (all of BONES) for a rest-pose point; `core` is the body's field without the mane. */
function skinner(D: Design, parts: Part[], mane: Mane | null, core: Field) {
  const tail = parts.find((p) => p.name === 'tail')!
  const blades = parts.filter((p) => p.name === 'blade')
  const tailT = TAIL_JOINTS.map((i) => D.tailU[i]!)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  const d = new Float64Array(GROUPS)
  const e = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const maneParts = mane?.parts.filter((p) => !p.name.startsWith('tuftLock')) ?? []
  return (p: V3): Float64Array => {
    d.fill(Infinity)
    for (const q of parts) {
      let g = GROUP_OF[q.name]
      if (g === undefined && q.name.startsWith('tuftLock')) g = 5
      if (g === undefined) continue
      if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
    }
    // on the mane (nearer a mane piece than the body under it): it rides the head, neck or body it lies on, never an
    // ear, a leg or the tail
    let onMane = false
    if (maneParts.length) {
      const c = core(...p)
      if (c > 0.006) {
        let m = Infinity
        for (const q of maneParts) if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br < m) m = Math.min(m, q.dist(...p))
        onMane = m < c
      }
      if (onMane) for (const g of [3, 4, 5, 6, 7, 8, 9]) d[g] = Infinity
    }
    let leg = 6
    for (let g = 7; g < 10; g++) if (d[g]! < d[leg]!) leg = g
    for (let g = 6; g < 10; g++) if (g !== leg) d[g] = Infinity
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    w.fill(0)
    for (let g = 0; g < 5; g++) w[g] = e[g]! / sum
    const tw = e[5]! / sum
    if (tw > 1e-6) {
      tail.info(...p, info)
      const past = (j: number) => (j === 0 ? 1 : j > 3 ? 0 : smooth(tailT[j]! - 0.05, tailT[j]! + 0.05, info.t))
      for (let j = 0; j < 4; j++) w[TAIL_BONE + j] = tw * (past(j) - past(j + 1))
    }
    for (let i = 0; i < 4; i++) {
      const lw = e[6 + i]! / sum
      const ky = D.legPts(LEGS[i]!)[kneeIdx(LEGS[i]!)]![1]
      const low = smooth(ky + 0.05, ky - 0.05, p[1])
      w[UP_BONE + i] = lw * (1 - low)
      w[LOW_BONE + i] = lw * low
    }
    if (w[HEAD_BONE]! > 1e-6 && !onMane) {
      const wh = w[HEAD_BONE]!
      const fw = faceWeights(D, D.hlocal(p))
      w[HEAD_BONE] = wh * fw.head
      w[JAW_BONE] = wh * fw.jaw
      w[LIP_LOW_BONE] = wh * fw.lipLow
      w[LIP_BONE] = wh * fw.lip[0]
      w[LIP_BONE + 1] = wh * fw.lip[1]
      w[BROW_BONE] = wh * fw.brow[0]
      w[BROW_BONE + 1] = wh * fw.brow[1]
    }
    for (const b of blades) {
      const k = BLADE_RIDE * (1 - smooth(-0.02, 0.05, b.dist(...p))) * smooth(D.bp(0, 1.0, 0)[1], D.bp(0, 1.1, 0)[1], p[1])
      if (k <= 0 || onMane) continue
      const upb = UP_BONE + (b.bc[2] > 0 ? 0 : 1)
      const moved = w[0]! * k
      w[0] = w[0]! - moved
      w[upb] = w[upb]! + moved
    }
    // the mane's outer part sways on its own bones
    if (onMane) {
      const k = MANE_SWAY.share * smooth(MANE_SWAY.out[0], MANE_SWAY.out[1], core(...p))
      const toRuff = w[HEAD_BONE]! * k
      w[HEAD_BONE] = w[HEAD_BONE]! - toRuff
      w[RUFF_BONE] = toRuff
      const toHood = (w[1]! + w[0]!) * k
      w[1] = w[1]! * (1 - k)
      w[0] = w[0]! * (1 - k)
      w[HOOD_BONE] = toHood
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

// ── face ────────────────────────────────────────────────────────────────────
/** the eyes: rays from inside the head out to the face plate under the brow, turned forward so both show head-on */
const EYE_FROM: V3 = [0.02, 0.04, 0]
const EYE_DIR: V3 = [0.8, -0.03, 0.52]
const EYE_FWD = 0.42
const EYE_SINK = 0.034
const SOCKET_OUT = 0.0294
const SOCKET_R = 0.06
const ORBIT = { out: 0.015, r: [0.1, 0.085, 0.0375] as V3, blend: 0.025 }
const SOCKET_SHADE = { dark: 0.55, width: 0.05, lid: 0.7 }
const EYE_DEEP = 0.022
/** the nose pad: a broad rounded triangle (point down) on the dome, facing nearly straight ahead; corners (across, up;
 * × the head's size against the jaguar's) and the rounding */
const NOSE_TRI: [number, number][] = [
  [-0.054, 0.015],
  [0.054, 0.015],
  [0, -0.026],
]
const NOSE_ROUND = 0.016
const NOSE_PROUD = 0.003
const NOSE_DOME = 0.009
const NOSE_DOME_W = 0.03
const NOSE_TUCK = 0.008
const NOSE_POCKET = 0.02
const NOSE_DEPTH = 0.03
const NOSE_H = 0.0034
const NOSTRIL_AT: [number, number] = [0.022, -0.012]
const NOSTRIL_R: V3 = [0.013, 0.0055, 0.0065]
const PHILTRUM_R = 0.005
const PHILTRUM_OUT = 0.002
const PHILTRUM_W = [0.0026, 0.0017] as [number, number]
const LIP_ROLL = 0.008
const LIP_LINE = { z: 0.13, ph: 1.2, phLow: 0.85, off: 0.005, w: 0.0045, taper: 0.22, back: 0.35 }
export const MOUTH_INK: Ink = [
  { below: 0, color: [0x22, 0x12, 0x0e] },
  { below: -0.005, color: [0x8a, 0x2c, 0x3c] },
  { below: -0.035, color: [0xd0, 0x5c, 0x72] },
  { below: -0.1, color: [0xf0, 0xbc, 0xb0] },
  { below: -0.2, color: [0xd6, 0x8e, 0x8c] },
]
const CORNER_Z: [number, number] = [0.05, 0.08]
const CORNER_ROSE = -0.012
const LINE_CORE = 0.0035
/** the whisker pads' dark-dotted rows (head-local: each row's height and the x of its dots; z found on the pad),
 * painted as single dark tiles: inked dots finer than the mesh smeared into blots */
const WHISKER_ROWS: { y: number; xs: number[] }[] = [
  { y: -0.075, xs: [0.235, 0.285] },
  { y: -0.115, xs: [0.21, 0.26, 0.31] },
]
/** each whisker dot is the tile under it (a dark region cell within this of its centre): one tile, never a dash */
const WHISKER_DOT = 0.011
const MOUTH_BACK_SHADE = 0.45
const TOE = { r: [0.011, 0.013, 0.011], out: -0.002 }
const TEETH_H = 0.003
const FANG_RGB: Rgb = [0xfb, 0xf4, 0xe2]
const FANG_ROOT_RGB: Rgb = [0xe8, 0xd8, 0xb8]
const GUM = {
  upper: { x: 0.311, y: -0.127, z: 0.058, r: 0.0105 },
  lower: { x: 0.29, y: -0.203, z: 0.05, r: 0.009 },
  back: [
    [0.272, -0.133, 0.062],
    [0.25, -0.136, 0.066],
  ] as V3[],
}
const GUM_RGB: Rgb = [0xa8, 0x3e, 0x52]

function sdTri(p: [number, number], v: [number, number][]): number {
  let d = Infinity
  let s = 1
  for (let i = 0, j = 2; i < 3; j = i, i++) {
    const [ax, ay] = v[i]!
    const [bx, by] = v[j]!
    const ex = bx - ax
    const ey = by - ay
    const wx = p[0] - ax
    const wy = p[1] - ay
    const h = Math.min(1, Math.max(0, (wx * ex + wy * ey) / (ex * ex + ey * ey)))
    d = Math.min(d, Math.hypot(wx - ex * h, wy - ey * h))
    const c1 = p[1] >= ay
    const c2 = p[1] < by
    const c3 = ex * wy > ey * wx
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s
  }
  return s * d
}

/** A separately meshed, vertex-coloured piece riding the head or the jaw (the nose pad, the teeth). */
export interface Nose {
  p: V3
  geometry: THREE.BufferGeometry
}

const srgb = ([r, g, b]: Rgb) => new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace)

function resample(src: V3[], n: number) {
  const cum = [0]
  for (let i = 1; i < src.length; i++) cum.push(cum[i - 1]! + len(sub(src[i]!, src[i - 1]!)))
  const total = cum[cum.length - 1]!
  const out: V3[] = []
  for (let i = 0, j = 0; i <= n; i++) {
    const s = (i / n) * total
    while (j < src.length - 2 && cum[j + 1]! < s) j++
    const k = (s - cum[j]!) / (cum[j + 1]! - cum[j]! || 1)
    out.push(add(mul(src[j]!, 1 - k), src[j + 1]!, k))
  }
  return out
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
  min[2] = Math.max(min[2]!, -0.56)
  max[2] = Math.min(max[2]!, 0.56)
  return { min, max }
}

/** Eyes, nose, mouth, teeth and the whisker dots, placed on the plain field `f` (the jaguar's face()). */
export function face(D: Design, f: Field, palette: LeonPalette) {
  const { hat, hdir, hlocal, HK } = D
  const S = D.S.eye
  const gapAt = mouthGapOf(D)
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const hit = hitSurface(f, hat(EYE_FROM), hdir(norm([EYE_DIR[0], EYE_DIR[1], EYE_DIR[2] * side])))
    const n = norm(add(hit.n, hdir([1, 0, 0]), EYE_FWD))
    return { p: add(hit.p, n, -EYE_SINK * S - EYE_DEEP), n, up: hdir([0, 1, 0]), fwd: hdir([1, 0, 0]) }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * S), r: SOCKET_R * S }))
  const orbits = eyes.map((e) => {
    const ax = norm(cross(e.up, e.n))
    return ellipsoid('orbit', add(e.p, e.n, ORBIT.out * S), mul(ORBIT.r, S), 0, [ax, cross(e.n, ax), e.n])
  })
  const brows = browParts(D)

  const slitCut = (x: number, y: number, z: number) => {
    const l = hlocal([x, y, z])
    return smax(Math.abs(l[1] - mouthY(l[0], l[2])) - gapAt(l[0]), mouthFoot(l[0], l[2]), 0.01) * HK
  }
  const pocketParts = POCKET.map(({ c, r }) => ellipsoid('mouth', hat(c), D.hm(r), 0, D.HEAD_AXES))
  const mouthC = hat([0.2, mouthY(0.2), 0])
  const MOUTH_REACH = 0.24 * (HK / 0.86) * (0.6 + 0.4 * D.S.muz)
  const mouthCut = (x: number, y: number, z: number) => {
    let d = slitCut(x, y, z)
    for (const m of pocketParts) d = smin(d, m.dist(x, y, z), 0.015)
    return d
  }
  const open: Field = (x, y, z) => {
    const d = f(x, y, z)
    return Math.hypot(x - mouthC[0], y - mouthC[1], z - mouthC[2]) > MOUTH_REACH ? d : smax(d, -mouthCut(x, y, z), MOUTH.blend)
  }
  const up = hdir([0, 1, 0])
  const fwd = hdir([1, 0, 0])
  const tongue = ellipsoid('tongue', hat(TONGUE_C), D.hm(TONGUE_R), 0, D.HEAD_AXES)

  // the nose pad on the dome, in its own frame (across, up, out along its axis), sized with the head
  const NK = HK / 0.86
  const tri3 = NOSE_TRI.map(([a, b]): [number, number] => [a * NK, b * NK])
  const noseAxis = norm(hdir([1, 0.18, 0]))
  const nc = hitSurface(f, hat([0.12, -0.058, 0]), noseAxis).p
  const across: V3 = [0, 0, 1]
  const nup = norm(cross(across, noseAxis))
  const ahead = (q: V3) => dot(sub(q, nc), noseAxis)
  const tri = (q: V3) => {
    const o = sub(q, nc)
    return sdTri([dot(o, across), dot(o, nup)], tri3) - NOSE_ROUND * NK
  }
  const noseAt = (a: number, u: number) => hitSurface(f, add(add(add(nc, across, a), nup, u), noseAxis, -0.06), noseAxis, 0.2)
  const nostrils: Part[] = [1, -1].map((side) => {
    const { p, n } = noseAt(NOSTRIL_AT[0] * NK * side, NOSTRIL_AT[1] * NK)
    const along = norm(tangent(add(mul(across, side), nup, 0.55), n))
    return ellipsoid('nostril', add(p, n, 0.002), mul(NOSTRIL_R, NK), 0, [along, cross(n, along), n])
  })

  const snap = (g: Field, p: V3): V3 => {
    let q = p
    for (let it = 0; it < 6; it++) q = add(q, gradient(g, ...q), -g(...q))
    return q
  }
  // the philtrum: down the muzzle's front from under the nose's point to the upper lip
  const top = noseAt(0, tri3[2]![1] - NOSE_ROUND * NK - 0.006).p
  const lt = hlocal(top)
  let lip = top
  for (let y = lt[1]; y > -0.2; y -= 0.004) {
    const h = hitSurface(open, hat([0.15, y, 0]), fwd, 0.5).p
    if (hlocal(h)[0] < hlocal(lip)[0] - 0.02) break
    lip = h
  }
  const philtrum = resample([top, add(lip, up, 0.006)], 12).map((q) => snap(f, q))
  const grooves: Part[] = [tube('groove', philtrum.map((q) => add(q, gradient(f, ...q), PHILTRUM_OUT)), philtrum.map(() => PHILTRUM_R), 0)]

  const TEETH = teethOf(D)
  const toothMesh = (upper: boolean): Nose => {
    const list = TEETH.filter((t) => t.upper === upper).map((t) => {
      const [a, b] = [hat(t.root), hat(t.tip)]
      const m = add(mul(add(a, b), 0.5), fwd, 0.002)
      return { part: tube('tooth', [a, m, b], t.blunt ? [t.r, t.r, t.r * 0.8] : [t.r, t.r * 0.75, Math.min(0.0024, t.r * 0.3)], 0), a, b }
    })
    const g = upper ? GUM.upper : GUM.lower
    const arc: V3[] = []
    for (let i = 0; i <= 8; i++) {
      const z = -g.z + (2 * g.z * i) / 8
      arc.push(hat([g.x - 4 * z * z, g.y, z]))
    }
    const back = (s: number): V3[] => (upper ? GUM.back.map(([x, y, z]) => hat([x, y, z * s])) : [])
    const gumPts = [...back(-1).reverse(), ...arc, ...back(1)]
    const gum = tube('gum', gumPts, gumPts.map(() => g.r * NK), 0)
    const field: Field = (x, y, z) => {
      let d = gum.dist(x, y, z)
      for (const t of list) d = Math.min(d, t.part.dist(x, y, z))
      return d
    }
    const tb = bounds([...list.map((t) => t.part), gum], 0.01)
    const geo = surfaceNets(field, tb.min, tb.max, TEETH_H)
    const tp = geo.attributes.position as THREE.BufferAttribute
    const col = new Float32Array(tp.count * 3)
    const [cw, cr, cg] = [srgb(FANG_RGB), srgb(FANG_ROOT_RGB), srgb(GUM_RGB)]
    const c = new THREE.Color()
    for (let i = 0; i < tp.count; i++) {
      const q: V3 = [tp.getX(i), tp.getY(i), tp.getZ(i)]
      if (gum.dist(...q) < 0.0015 && list.every((t) => t.part.dist(...q) > 0.0015)) {
        cg.toArray(col, i * 3)
        continue
      }
      let best = Infinity
      let u = 1
      for (const t of list) {
        const d = t.part.dist(...q)
        if (d >= best) continue
        best = d
        const ab = sub(t.b, t.a)
        u = dot(sub(q, t.a), ab) / dot(ab, ab)
      }
      c.copy(cw).lerp(cr, smooth(0.55, 0.15, u)).toArray(col, i * 3)
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    return { p: mouthC, geometry: geo }
  }
  const teeth = toothMesh(true)
  const lowerTeeth = toothMesh(false)

  // the lips' rims: on the lips' outer skin just outside the slit, round the front of the muzzle
  const plain = (q: V3) => open(...q)
  const rim = (upper: boolean, reach = LIP_LINE.ph): V3[] => {
    const { c, r } = MOUTH.foot
    const pts: V3[] = []
    for (let i = 0; i <= 48; i++) {
      const ph = -reach + (2 * reach * i) / 48
      const out = norm([Math.cos(ph) / r[0], 0, Math.sin(ph) / r[1]])
      let [x, z] = [c[0] + r[0] * Math.cos(ph), r[1] * Math.sin(ph)]
      let q: V3 = [0, 0, 0]
      for (let it = 0; it < 2; it++) {
        const y = mouthY(x, z) + (upper ? 1 : -1) * (gapAt(x) + LIP_LINE.off)
        q = hitSurface(open, hat([x + out[0] * 0.12, y, z + out[2] * 0.12]), hdir(mul(out, -1)), 0.3).p
        ;[x, , z] = hlocal(q)
      }
      // (a ray that missed the lip, through the slit into the cavity or onto the bridge: left out, or the line
      // zig-zagged through the head and its ink drew stray specks on the bridge above it)
      const lq = hlocal(q)
      if (Math.abs(lq[1] - mouthY(lq[0], lq[2])) < 0.03 && Math.abs(plain(q)) < 0.01 && mouthFoot(lq[0], lq[2]) > -0.06) pts.push(q)
    }
    let line = resample(pts, 32)
    for (let pass = 0; pass < 2; pass++) line = line.map((q, j) => (j === 0 || j === line.length - 1 ? q : snap(open, add(mul(q, 0.5), add(line[j - 1]!, line[j + 1]!), 0.25))))
    return line
  }
  const lipW = (u: number) => {
    const e = Math.min(u, 1 - u)
    return LIP_LINE.w * smooth(0, LIP_LINE.taper * 0.6, e) * (0.55 + 0.45 * smooth(LIP_LINE.taper * 0.6, LIP_LINE.back, e))
  }
  // the whisker dots: a short dash on each pad, dropped onto the surface (round, under a tile)
  const dots: V3[] = []
  for (const side of [1, -1])
    for (const row of WHISKER_ROWS)
      for (const x of row.xs) {
        const p = hitSurface(f, hat([x, row.y, 0]), hdir([0.25, 0, side]), 0.4).p
        dots.push(p)
      }
  const inkLines = [
    { pts: philtrum, w: (u: number) => (PHILTRUM_W[1] + (PHILTRUM_W[0] - PHILTRUM_W[1]) * (1 - smooth(0, 0.3, u))) * smooth(0.98, 0.9, u), g: f },
    { pts: rim(true), w: lipW, g: open },
    { pts: rim(false, LIP_LINE.phLow), w: lipW, g: open },
  ].map((l) => {
    const c = l.pts[Math.floor(l.pts.length / 2)]!
    return { ...l, n: l.pts.map((q) => gradient(l.g, ...q)), c, reach: Math.max(...l.pts.map((q) => len(sub(q, c)))) + 0.03 }
  })
  const lineAt = (p: V3): [number, number, number, number] => {
    let best: [number, number, number, number] = [0.1, 0, 0, 0]
    let bd = Infinity
    for (const l of inkLines) {
      if (len(sub(p, l.c)) > l.reach) continue
      for (let i = 0; i < l.pts.length - 1; i++) {
        const a = l.pts[i]!
        const ab = sub(l.pts[i + 1]!, a)
        const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
        const off = sub(add(a, ab, k), p)
        const dd = dot(off, off)
        if (dd >= bd) continue
        const n = norm(add(mul(l.n[i]!, 1 - k), l.n[i + 1]!, k))
        // (only a line on this surface: one passing under it, deep in the head, would show through as specks)
        if (Math.abs(dot(off, n)) > 0.012) continue
        bd = dd
        const t = tangent(off, n)
        const w = l.w((i + k) / (l.pts.length - 1))
        const sc = Math.min(1, LINE_CORE / Math.max(w, 1e-6))
        best = [t[0] * sc, t[1] * sc, t[2] * sc, -w * sc]
      }
    }
    return best
  }

  // the paws' toe creases
  const toeCreases: Part[] = []
  for (const k of LEGS) {
    const pts = D.legPts(k)
    const [x, , z] = pts[pts.length - 1]!
    for (const o of [-D.toes.dz / 2, D.toes.dz / 2]) {
      const a = hitSurface(f, [x + D.paw.fwd, D.paw.y * 0.95, z + o], [1, 0.6, 0], 0.25).p
      const b = hitSurface(f, [x + D.paw.fwd, D.paw.y * 0.5, z + o], [1, 0.15, 0], 0.25).p
      const out = (q: V3) => add(q, gradient(f, ...q), TOE.out)
      toeCreases.push(tube('toe', [out(a), out(add(mul(a, 0.5), b, 0.5)), out(b)], TOE.r, 0))
    }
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
      for (const o of orbits) if (near(o, p, ORBIT.blend)) d = smin(d, o.dist(x, y, z), ORBIT.blend)
      for (const s of sockets) d = -smin(-d, Math.hypot(x - s.c[0], y - s.c[1], z - s.c[2]) - s.r, 0.02)
      for (const b of brows) if (near(b, p, BROW_OVER)) d = smin(d, b.dist(x, y, z), BROW_OVER)
      if (Math.hypot(x - mouthC[0], y - mouthC[1], z - mouthC[2]) < MOUTH_REACH) d = smin(smax(d, -mouthCut(x, y, z), MOUTH.blend), tongue.dist(x, y, z), 0.008)
      for (const g of grooves) if (near(g, p, 0.05)) d = -smin(-d, g.dist(x, y, z), 0.008)
      for (const t of toeCreases) if (near(t, p, 0.03)) d = -smin(-d, t.dist(x, y, z), 0.007)
      if (len(sub(p, nc)) < 0.14) d = Math.max(d, -Math.max(tri(p) + NOSE_TUCK, -base(x, y, z) - NOSE_POCKET, -ahead(p) - 0.06))
      return d
    }

  const proud = (p: V3) => NOSE_PROUD + NOSE_DOME * smooth(0, NOSE_DOME_W * NK, -tri(p)) ** 0.7
  const noseField: Field = (x, y, z) => {
    const p: V3 = [x, y, z]
    const b = f(x, y, z)
    let d = b - proud(p)
    for (const o of nostrils) d = -smin(-d, o.dist(x, y, z), 0.004)
    return Math.max(d, tri(p), -b - NOSE_DEPTH, -ahead(p) - 0.06)
  }
  const box = 0.1 * NK
  const geometry = surfaceNets(noseField, sub(nc, [box, box, box]), add(nc, [box, box, box]), NOSE_H)
  const npos = geometry.attributes.position as THREE.BufferAttribute
  const colors = new Float32Array(npos.count * 3)
  const [cn, cd] = [srgb(palette.nose), srgb(palette.nostril)]
  const c = new THREE.Color()
  for (let i = 0; i < npos.count; i++) {
    const [x, y, z] = [npos.getX(i), npos.getY(i), npos.getZ(i)]
    const depth = proud([x, y, z]) - f(x, y, z)
    const t = nostrils.some((o) => o.dist(x, y, z) < 0.004) ? Math.min(1, Math.max(0, (depth - 0.0008) / 0.004)) : 0
    c.copy(cn).lerp(cd, t).toArray(colors, i * 3)
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const nose: Nose = { p: nc, geometry }

  const inkAt = (p: V3) => {
    let d = 1
    const mc = len(sub(p, mouthC)) < MOUTH_REACH ? mouthCut(...p) : 1
    if (mc < 0.045) {
      const az = Math.abs(hlocal(p)[2])
      const roll = LIP_ROLL * (0.2 + 0.8 * smooth(LIP_LINE.z - 0.018, LIP_LINE.z + 0.008, az))
      let v = Math.max(-0.03, mc + 2 * Math.min(0, f(...p) + roll))
      const corner = smooth(CORNER_Z[0], CORNER_Z[1], az)
      if (v < 0) v = Math.min(v, CORNER_ROSE * corner)
      else if (corner > 0.5) v = 1
      d = Math.min(d, v)
      const td = tongue.dist(...p)
      if (td < 0.01) d = Math.min(d, -0.035 + (td - 0.002) * 3)
    }
    return d < 0.05 ? d : 1
  }
  const shadeAt = (p: V3) => {
    const d = nearest(toeCreases, p, 0.02)
    let sh = d > 0.01 ? 1 : 1 - 0.5 * (1 - smooth(-0.004, 0.01, d))
    sockets.forEach((so, i) => {
      const r = len(sub(p, so.c))
      if (r > so.r + SOCKET_SHADE.width) return
      const e = eyes[i]!
      const lid = Math.min(1, Math.max(0, dot(sub(p, e.p), e.up) / (0.06 * S)))
      const k = 1 - smooth(so.r - 0.004, so.r + SOCKET_SHADE.width, r)
      sh = Math.min(sh, 1 - SOCKET_SHADE.dark * k * (1 - SOCKET_SHADE.lid + SOCKET_SHADE.lid * lid))
    })
    if (len(sub(p, mouthC)) < MOUTH_REACH && mouthCut(...p) < 0.04) sh = Math.min(sh, 1 - MOUTH_BACK_SHADE * smooth(0.01, 0.06, -f(...p)))
    return sh
  }
  const mouth = [...philtrum, ...resample([hat([0.33, MOUTH.y, 0]), hat([0.12, mouthY(0.12), 0.12])], 8), ...resample([hat([0.33, MOUTH.y, 0]), hat([0.12, mouthY(0.12), -0.12])], 8)]
  return { eyes, nose, teeth, lowerTeeth, mouth, carve, inkAt, lineAt, shadeAt, dots }
}

// ── paint ───────────────────────────────────────────────────────────────────
const HEAD_PARTS = new Set(['cranium', 'cheek', 'brow', 'bridge', 'face', 'forehead', 'muzzle', 'pad', 'jaw', 'chin', 'noseDome'])
const BODY_PARTS = new Set(['torso', 'chest', 'breast', 'flank', 'shoulder', 'blade', 'haunch', 'neck', 'tailRoot'])
/** the cream belly: this high above the underline, a slow wave along it */
const BELLY_H = 0.1
const bellyWave = (x: number) => 0.022 * Math.sin(x * 13 + 0.6) + 0.01 * Math.sin(x * 33 + 2.1)
/** the tail's bands before the tuft: two bands of this length along it (0 … 1) */
const TAIL_BAND = 0.06

interface PaintCtx {
  D: Design
  pal: LeonPalette
  mane: Mane | null
  under: (x: number) => number
  axisAt: (p: V3, n: V3) => 0 | 1 | 2
  pads: Part[]
  chin: Part[]
  /** the whisker dots (lion space) */
  dots: V3[]
  /** the eyes (head-local), for the cream under them */
  eyesL: V3[]
  faceC: V3
}

/** the cream under the jaw (head-local): below a line following the jaw's curve, forward of the throat */
const creamJaw = (l: V3, jit: number) => l[1] < -0.15 + 0.012 * Math.exp(-(((l[0] + 0.02) / 0.08) ** 2)) + jit * 0.3 && l[0] > -0.12

function regionOf(ctx: PaintCtx, part: Part, info: PartInfo, jit: number, p: V3): Region {
  const { D, pal } = ctx
  const [x, y, z] = p
  const name = part.name
  const m = ctx.mane?.meta.get(part)
  if (m) {
    if (pal.mane === 'dealt' && m.idx !== undefined) {
      const k = m.idx % pal.deal.length
      const c = pal.deal[k]!
      // the locks banded along their length like crepe streamers: the next colour in a band, then a pale tip
      if (m.kind === 'lock') {
        if (info.t > 0.84) return pal.deal[(k + 1) % pal.deal.length]!
        if (info.t > 0.5 && info.t < 0.62) return pal.deal[(k + 2) % pal.deal.length]!
      }
      return c
    }
    if (m.ring !== undefined) return (['mane0', 'mane1', 'mane2'] as const)[m.ring]
    if (m.kind === 'lock') return info.t < 0.3 + jit ? 'mane0' : info.t < 0.66 + jit ? 'mane1' : 'mane2'
    const d = len(sub(p, ctx.faceC)) / D.HK
    return d < RING_D[0] + jit * 2 ? 'mane0' : d < RING_D[1] + jit * 2 ? 'mane1' : 'mane2'
  }
  if (name.startsWith('tuftLock')) return pal.mane === 'dealt' ? pal.deal[Number(name.slice(8)) % pal.deal.length]! : 'dark'
  if (name.startsWith('leg')) {
    const k = name.slice(3) as LegKey
    const pts = D.legPts(k)
    const side = legSide(k)
    // the cuffs: three bands of two whole tile rows each, just above the paw (no jitter: whole rings)
    const row = Math.floor(y / TILE_H)
    if (row >= D.cuffRow && row < D.cuffRow + 6) return pal.cuffs[(row - D.cuffRow) >> 1]!
    // the legs' inner sides cream, up into the belly's (the hind legs only below the underline)
    const axisZ = (() => {
      for (let i = 1; i < pts.length; i++) {
        const [a, b] = [pts[i - 1]!, pts[i]!]
        if (y >= b[1]) return a[2] + ((b[2] - a[2]) * (a[1] - y)) / (a[1] - b[1] || 1)
      }
      return pts[pts.length - 1]![2]
    })()
    if (y > D.paw.top && (z - axisZ) * side < -0.05 + jit * 0.15 && (k[0] === 'F' || y < ctx.under(x) + 0.02)) return 'cream'
    return 'body'
  }
  if (name === 'tail') {
    if (info.t > TUFT_T) return 'dark'
    const b0 = TUFT_T - 2 * TAIL_BAND
    if (info.t > b0) return pal.tailBands[info.t > b0 + TAIL_BAND ? 1 : 0]
    return 'body'
  }
  if (name === 'tuft') return 'dark'
  if (name === 'earL' || name === 'earR') {
    const e = D.ears[name === 'earL' ? 0 : 1]
    return dot(sub(p, e.c), e.fv) < 0.004 ? 'dark' : 'body'
  }
  if (HEAD_PARTS.has(name)) {
    const l = D.hlocal(p)
    if (ctx.dots.some((q) => len(sub(p, q)) < WHISKER_DOT)) return 'dark'
    // the cream whisker pads and chin, painted from the pads' own distance (so the edge follows their lobes)
    if (ctx.pads.some((q) => q.dist(...p) < 0.014 + jit * 0.2) && l[1] < -0.02) return 'cream'
    if (ctx.chin.some((q) => q.dist(...p) < 0.012) || creamJaw(l, jit)) return 'cream'
    // a pale patch under each eye
    for (const e of ctx.eyesL) {
      const dz = (l[2] - e[2]) / 0.05
      const dy = (l[1] - (e[1] - 0.05)) / 0.022
      const dx = (l[0] - e[0]) / 0.05
      if (dx * dx + dy * dy + dz * dz < 1 + jit * 10) return 'cream'
    }
    return 'body'
  }
  if (BODY_PARTS.has(name)) {
    if (y < ctx.under(x) + (BELLY_H + bellyWave(x)) * (1 - smooth(D.bp(-0.2, 0, 0)[0], D.bp(-0.45, 0, 0)[0], x)) + jit * 0.6) return 'cream'
    return 'body'
  }
  return 'body'
}

/** The region grid (the jaguar's paint): each near-surface cell takes the region of its nearest part at its
 * projection onto the surface along the tile plane's axis; cells far from the surface are skipped (coarse test). */
function paint(parts: Part[], f: Field, min: V3, dims: V3, ctx: PaintCtx): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  const nearestPart = (p: V3) => {
    let best = 0.06
    let part: Part | null = null
    for (const q of parts) {
      if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > best) continue
      const d = q.dist(...p)
      if (d < best) {
        best = d
        part = q
      }
    }
    return part
  }
  // a coarse grid of the field (every 4 cells), to skip cells well clear of the surface
  const C = 4
  const [ci, cj, ck] = [Math.ceil(ni / C) + 1, Math.ceil(nj / C) + 1, Math.ceil(nk / C) + 1]
  const coarse = new Float32Array(ci * cj * ck)
  for (let k = 0; k < ck; k++) for (let j = 0; j < cj; j++) for (let i = 0; i < ci; i++) coarse[i + ci * (j + cj * k)] = f(min[0] + (i * C + 0.5) * VOX, min[1] + (j * C + 0.5) * VOX, min[2] + (k * C + 0.5) * VOX)
  const clear = LIFT_BAND + C * VOX * 0.9
  const regionIdx = new Map(REGIONS.map((r, i) => [r, i]))
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        if (Math.abs(coarse[Math.round(i / C) + ci * (Math.round(j / C) + cj * Math.round(k / C))]!) > clear) continue
        let p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        const d = f(...p)
        if (Math.abs(d) > 0.06) continue
        let part = nearestPart(p)
        if (!part) continue
        let jit = (hash(i, j, k, 1) - 0.5) * TILE_H
        if (Math.abs(d) < LIFT_BAND) {
          const g = gradient(f, ...p)
          const dom = Math.abs(g[0]) >= Math.abs(g[1]) && Math.abs(g[0]) >= Math.abs(g[2]) ? 0 : Math.abs(g[1]) >= Math.abs(g[2]) ? 1 : 2
          let ax: 0 | 1 | 2 = dom
          const a = ctx.axisAt(sub(p, mul(g, d)), g)
          if (Math.abs(g[a]!) > 0.3) ax = a
          const q: V3 = [...p]
          q[ax] = q[ax]! - d / g[ax]!
          q[ax] = q[ax]! - f(...q) / g[ax]!
          const qp = nearestPart(q)
          if (qp && Math.abs(q[ax]! - p[ax]!) < 2 * LIFT_BAND) {
            p = q
            part = qp
            const c = [0, 1, 2].filter((b) => b !== ax).map((b) => Math.round(q[b]! / VOX))
            jit = (hash(c[0]!, c[1]!, ax, 1) - 0.5) * TILE_H
          }
        }
        part.info(...p, info)
        data[i + ni * (j + nj * k)] = regionIdx.get(regionOf(ctx, part, info, jit, p))!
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

/** the barrel's lowest point (y) at each x, on the centre line (on the body without the mane) */
function underline(D: Design, f: Field) {
  const x0 = -1.0
  const step = 0.02
  const ys: number[] = []
  for (let x = x0; x <= 1.0; x += step) ys.push(hitSurface(f, [x, D.bp(0, 0.85, 0)[1], 0], [0, -1, 0], 0.8).p[1])
  return (x: number) => {
    const g = Math.min(ys.length - 1.001, Math.max(0, (x - x0) / step))
    const i = Math.floor(g)
    return ys[i]! + (ys[i + 1]! - ys[i]!) * (g - i)
  }
}

// ── flaps ───────────────────────────────────────────────────────────────────
/** the share of sampled silhouette flaps kept: most on the mane's outline (per mane kind), a few on the tail */
const FLAP_KEEP = { lumps: 0.34, petals: 0.12, ribbons: 0.12, tail: 0.06 }

/** Silhouette flaps per bone: on the mane's outline (lying back and down along the hair) and a few along the tail's
 * middle; none on the face, the body's coat, the paws or where a vertex is shared between bones (under 95% one). */
function bodyFlaps(D: Design, body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, avoid: { p: V3; r: number }[], core: Field, pal: LeonPalette): Flap[][] {
  const keepMane = FLAP_KEEP[D.S.mane]
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (avoid.some((a) => len(sub(p, a.p)) < a.r)) return null
      const w = weights(p)
      const b = dominant(w)
      // riding one bone rigidly: only where it holds nearly all the skin (a sway bone counts with its parent, whose
      // child it is and whose motion it carries: the head with the ruff, the neck with the hood; never the body with
      // the neck or the hood, which part as the neck bends)
      const held = b === HEAD_BONE || b === RUFF_BONE ? w[HEAD_BONE]! + w[RUFF_BONE]! : b === 1 || b === HOOD_BONE ? w[1]! + w[HOOD_BONE]! : w[b]!
      if (held < 0.95) return null
      const r = regionAt(tiles, p)
      const onMane = core(...p) > 0.012
      if (onMane) return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < keepMane ? pal.colors[r] : null
      if (b >= TAIL_BONE && b < TAIL_BONE + 4 && r === 'body') {
        let i = 0
        for (let k = 1; k < D.tailPts.length; k++) if (len(sub(D.tailPts[k]!, p)) < len(sub(D.tailPts[i]!, p))) i = k
        if (D.tailU[i]! < 0.3 || D.tailU[i]! > 0.75) return null
        return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP.tail ? pal.colors[r] : null
      }
      return null
    },
    (p) => {
      const b = dominant(weights(p))
      if (b >= TAIL_BONE && b < TAIL_BONE + 4) {
        let i = 1
        let bd = Infinity
        for (let k = 1; k < D.tailPts.length; k++) {
          const d = len(sub(D.tailPts[k]!, p))
          if (d < bd) [bd, i] = [d, k]
        }
        return norm(sub(D.tailPts[i]!, D.tailPts[i - 1]!))
      }
      return norm([-1, -0.55, 0])
    },
    23,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const w = weights(f.p)
    let b = dominant(w)
    // the mane's flaps ride the bone the skin mostly follows (its sway bone's share is small)
    if (b === RUFF_BONE) b = HEAD_BONE
    if (b === HOOD_BONE) b = 1
    if (b >= TAIL_BONE && b < TAIL_BONE + 4) {
      f.scale *= 0.8
      f.lift *= 0.25
      f.tilt = (f.tilt ?? 0) * 0.4
    } else {
      f.scale *= 0.9
      f.lift *= 0.7
    }
    if (f.n[1] > 0.6) {
      f.lift *= 0.3
      f.tilt = (f.tilt ?? 0) * 0.4
    }
    out[b]!.push(f)
  }
  return out
}

// ── plane bias ──────────────────────────────────────────────────────────────
/** the jaguar's plane bias, trimmed: the face's front on the forward plane, the paw fronts too; the belly's and
 * flanks' sides on the side plane, the tail's sides too; the jaw's underside on the side plane, the chin's on the
 * ground plane (see the jaguar's notes above buildJaguar) */
const FACE_BIAS = 0.35
const FACE_SPAN: [number, number] = [0.1, 0.16]
const FACE_UP: [number, number] = [0.66, 0.84]
const MUZZLE_ZONE: [number, number] = [0.14, 0.0]
const PAW_BIAS = 0.4
const BELLY_BIAS = 0.25
const BACK_BIAS = 0.22
const TAIL_BIAS = 0.18
const BIAS_FACING: [number, number] = [0.42, 0.62]
const JAW_BIAS = 0.4
const JAW_DOWN: [number, number] = [0.3, 0.5]
const JAW_SIDE: [number, number] = [0.38, 0.55]
const CHIN_BIAS = 0.25
const CHIN_DOWN: [number, number] = [0.45, 0.65]
const FACE_DOWN: [number, number] = [0.3, 0.55]

/** the model's revision, passed to the bake as an argument: bumped with each edit, a fresh cache key */
export const LEON_REV = 7

export interface Leon {
  variant: LeonVariant
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  nose: Nose
  teeth: Nose
  lowerTeeth: Nose
  /** silhouette flaps per bone */
  flaps: Flap[][]
}

/** `simplify`: null keeps the mesher's full grid (?mesh=full). */
export function buildLeon(variant: LeonVariant, palette: LeonPaletteKey, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null, rev = LEON_REV): Leon {
  void rev
  const D = design(variant)
  const pal = PALETTES[palette]
  const parts = bodyParts(D)
  for (const k of LEGS) parts.push(legPart(D, k))
  const core = leonField(D, parts, null)
  const mane = maneParts(D, core)
  if (D.S.mane === 'ribbons') for (const t of tuftRibbons(D)) mane.parts.push(t)
  // (C's tail tuft: ribbon locks, part of the body's field like the tail)
  const tufts = D.S.mane === 'ribbons' ? mane.parts.filter((p) => p.name.startsWith('tuftLock')) : []
  const maneOnly: Mane = { ...mane, parts: mane.parts.filter((p) => !p.name.startsWith('tuftLock')) }
  const bodyAndTuft = [...parts, ...tufts.map((t) => ({ ...t, k: 0.012 }))]
  const plain = leonField(D, bodyAndTuft, maneOnly)
  const { eyes, nose, teeth, lowerTeeth, mouth, carve, inkAt, lineAt, shadeAt, dots } = face(D, plain, pal)
  const f = carve(plain)
  const allParts = [...bodyAndTuft, ...maneOnly.parts, ...D.ears.map((e) => e.part)]
  const b = bounds(allParts, 0.04)
  const body = surfaceNets(f, b.min, b.max, MESH_H)
  const weights = skinner(D, bodyAndTuft.concat(D.ears.map((e) => e.part)), maneOnly, core)
  const pos = body.attributes.position as THREE.BufferAttribute
  const nrm = body.attributes.normal as THREE.BufferAttribute
  const under = underline(D, core)
  const headUp = D.hdir([0, 1, 0])
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const shade = new Float32Array(pos.count)
  const biasAt = (p: V3, n: V3, w: Float64Array): V3 => {
    const [hx, , hz] = D.hlocal(p)
    void hz
    const hw = w[HEAD_BONE]! + w[JAW_BONE]! + w[LIP_BONE]! + w[LIP_BONE + 1]! + w[LIP_LOW_BONE]! + w[BROW_BONE]! + w[BROW_BONE + 1]!
    const onMane = w[RUFF_BONE]! + w[HOOD_BONE]! > 1e-4 || core(...p) > 0.01
    const face = onMane ? 0 : hw
    let legs = 0
    for (let j = 0; j < 4; j++) legs += w[UP_BONE + j]! + w[LOW_BONE + j]!
    const tail = w[TAIL_BONE]! + w[TAIL_BONE + 1]! + w[TAIL_BONE + 2]! + w[TAIL_BONE + 3]!
    const u = under(p[0])
    const facing = (a: number) => smooth(BIAS_FACING[0], BIAS_FACING[1], Math.abs(n[a]!))
    const nu = dot(n, headUp)
    const hy = D.hlocal(p)[1]
    const bx =
      facing(0) *
      (FACE_BIAS *
        face *
        smooth(FACE_SPAN[0], FACE_SPAN[1], hx) *
        (1 - smooth(FACE_UP[0], FACE_UP[1], nu) * (1 - smooth(MUZZLE_ZONE[0] - 0.02, MUZZLE_ZONE[0] + 0.02, hx) * smooth(MUZZLE_ZONE[1] + 0.02, MUZZLE_ZONE[1] - 0.02, hy))) *
        (1 - smooth(FACE_DOWN[0], FACE_DOWN[1], -nu)) +
        PAW_BIAS * legs * smooth(D.paw.top + 0.03, D.paw.top - 0.01, p[1]) * smooth(0, 0.3, n[0]))
    const jaw = face * smooth(JAW_DOWN[0], JAW_DOWN[1], -n[1]!)
    const bz =
      facing(2) * ((onMane ? 0 : w[0]!) * (BELLY_BIAS * smooth(u + 0.2, u + 0.1, p[1]) + BACK_BIAS * smooth(u + 0.15, u + 0.25, p[1])) + TAIL_BIAS * tail) +
      JAW_BIAS * jaw * smooth(JAW_SIDE[0], JAW_SIDE[1], Math.abs(n[2]!))
    const by = CHIN_BIAS * face * smooth(CHIN_DOWN[0], CHIN_DOWN[1], -n[1]!) * smooth(JAW_SIDE[1], JAW_SIDE[0], Math.abs(n[2]!))
    return [bx, by, bz]
  }
  const bias = new Float32Array(pos.count * 3)
  const lock = new Uint8Array(pos.count)
  // the ear cups inked pink (the oso's hollow distance: < 0 inside the cup's rim), steeply, so the edge is a hairline
  const earInk = (p: V3) => {
    let d = Infinity
    for (const e of D.ears) {
      if (len(sub(p, e.solid.bc)) > e.solid.br + 0.01) continue
      const c = e.cup.dist(...p)
      const hd = Math.max(c + e.solid.dist(...p) + EAR_INK.margin, c - EAR_INK.near)
      d = Math.min(d, EAR_INK.at - 0.001 + EAR_INK.slope * Math.max(hd, -0.0005))
    }
    return d
  }
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const ei = earInk(p)
    ink[i] = ei < 0.05 ? ei : inkAt(p)
    inkLine.set(lineAt(p), i * 4)
    let sh = shadeAt(p)
    for (const e of D.ears) {
      if (len(sub(p, e.solid.bc)) > e.solid.br) continue
      const k = Math.min(1, Math.max(0, -e.solid.dist(...p) / 0.03))
      sh = Math.min(sh, 1 - 0.55 * k * k * (3 - 2 * k))
    }
    shade[i] = sh
    bias.set(biasAt(p, [nrm.getX(i), nrm.getY(i), nrm.getZ(i)], weights(p)), i * 3)
    const line = inkLine.subarray(i * 4, i * 4 + 3)
    lock[i] = (ink[i]! < INK_KEEP && ink[i]! > -0.09) || Math.hypot(line[0]!, line[1]!, line[2]!) < INK_KEEP ? 1 : 0
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  body.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  addSkin(body, weights)

  const gmin = b.min.map((v) => (Math.floor(v / VOX) - 0.5) * VOX) as V3
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - gmin[i]!) / VOX) + 1) as V3
  const axisAt = (p: V3, n: V3): 0 | 1 | 2 => {
    const bs = biasAt(p, n, weights(p))
    const sc = [0, 1, 2].map((a) => Math.abs(n[a]!) + bs[a]!)
    return sc[0]! >= sc[1]! && sc[0]! >= sc[2]! ? 0 : sc[1]! >= sc[2]! ? 1 : 2
  }
  const pads = parts.filter((p) => p.name === 'pad')
  const chin = parts.filter((p) => p.name === 'chin')
  const ctx: PaintCtx = { D, pal, mane: maneOnly, under, axisAt, pads, chin, dots, eyesL: eyes.map((e) => D.hlocal(add(e.p, e.n, EYE_SINK * D.S.eye + EYE_DEEP))), faceC: D.hat(FACE_PT) }
  const tiles = paint(allParts, f, gmin, dims, ctx)
  const avoid = [...eyes.map((e) => ({ p: e.p, r: 0.1 * D.S.eye })), { p: nose.p, r: 0.12 }, ...mouth.map((p) => ({ p, r: 0.05 }))]
  const flaps = bodyFlaps(D, body, tiles, flapSettings, weights, avoid, core, pal)
  if (!simplify) return { variant, body, tiles, eyes, nose, teeth, lowerTeeth, flaps }
  const thin = (piece: Nose, s: SimplifySettings): Nose => ({ ...piece, geometry: simplifyMesh(piece.geometry, s) })
  return {
    variant,
    body: simplifyMesh(body, { ...simplify, error: simplify.error * D.S.simp }, lock),
    tiles,
    eyes,
    nose: thin(nose, PIECE_SIMPLIFY.nose),
    teeth: thin(teeth, PIECE_SIMPLIFY.teeth),
    lowerTeeth: thin(lowerTeeth, PIECE_SIMPLIFY.teeth),
    flaps,
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface LeonPose {
  /** whole-body bob, breath, shoulder roll (rad), surge forward and pitch (rad, + = front up) */
  bob: number
  breath: number
  roll: number
  surge: number
  pitch: number
  /** neck raise and head nod (rad, + = up), head turn (+ = toward the lion's left) */
  neck: number
  nod: number
  headYaw: number
  earBack: [number, number]
  earOut: [number, number]
  tailSwing: [number, number, number, number]
  tailLift: [number, number, number, number]
  /** per leg FL, FR, BL, BR: hip swing (+ = forward) and knee bend (+ = paw back) */
  hip: [number, number, number, number]
  knee: [number, number, number, number]
  /** the mane's sway (rad): side to side (yaw) and rolled (+ = toward the left) */
  maneYaw: number
  maneRoll: number
  /** the face: the jaw's opening (rad), the upper lip lifted, the lower lip drawn down, the brows drawn down, the lids
   * narrowed, and a blink (1 = shut) */
  jaw: number
  lipUp: number
  lipLow: number
  brow: number
  lid: number
  blink: number
}

export const FROZEN: LeonPose = {
  bob: 0,
  breath: 1,
  roll: 0,
  surge: 0,
  pitch: 0,
  neck: 0,
  nod: 0,
  headYaw: 0,
  earBack: [0, 0],
  earOut: [0, 0],
  tailSwing: [0, 0, 0, 0],
  tailLift: [0, 0, 0, 0],
  hip: [0, 0, 0, 0],
  knee: [0, 0, 0, 0],
  maneYaw: 0,
  maneRoll: 0,
  jaw: 0,
  lipUp: 0,
  lipLow: 0,
  brow: 0,
  lid: 0,
  blink: 0,
}

/** one stride (s): a big cat's unhurried walk */
export const STRIDE = 1.3
/** leg phases: a cat's diagonal walk, each hind leg a quarter cycle ahead of the fore leg on its side */
const LEG_PHASE = [0, Math.PI, Math.PI * 0.5, Math.PI * 1.5]

export interface WalkAmount {
  breathe: number
  head: number
  ears: number
  tail: number
  mane: number
  legs: number
  knees: number
  stride: number
  face: number
  rate: number
}
export const WALK_AMOUNT: WalkAmount = { breathe: 1, head: 1, ears: 1, tail: 1, mane: 1, legs: 1, knees: 1, stride: STRIDE, face: 1, rate: 1 }

const twitch = (t: number, period: number, at: number, w = 0.28) => {
  const u = (((t - at) % period) + period) % period
  return u < w ? Math.sin((Math.PI * u) / w) ** 2 : 0
}
const bump = (u: number, a: number, b: number, c: number, d: number) => smooth(a, b, u) * (1 - smooth(c, d, u))

/** The blinks: every 3–4 s at uneven gaps with the odd double blink (quick down, a little slower up). */
const BLINKS = [1.1, 4.4, 7.1, 7.42, 10.9]
const BLINK_PERIOD = 13.2
const BLINK = { close: 0.07, hold: 0.05, open: 0.14 }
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

/** The walk on the spot: the diagonal gait, the head low and level, the shoulders rolling, the mane swaying a beat
 * behind, the tail swinging in its J with the tuft flicking. */
export function walkPose(t: number, headYaw = 0, a: WalkAmount = WALK_AMOUNT): LeonPose {
  const ph = (2 * Math.PI * t) / a.stride
  const hip = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.34 : 0.3) * Math.sin(ph + o)) as LeonPose['hip']
  const knee = LEG_PHASE.map((o, i) => a.knees * (i < 2 ? 0.75 : 0.6) * Math.max(0, Math.cos(ph + o)) ** 1.3) as LeonPose['knee']
  const tp = ph / 2
  const flick = twitch(t, 2.6, 0.7, 0.4)
  const tailSwing = [0, 1, 2, 3].map((j) => a.tail * (0.12 + 0.06 * j) * Math.sin(tp - 0.8 * j) + (j === 3 ? a.tail * 0.3 * flick : 0)) as LeonPose['tailSwing']
  const tailLift = [0, 1, 2, 3].map((j) => a.tail * (0.04 * Math.sin(ph - 0.6 * j) + (j === 3 ? 0.15 * flick : 0))) as LeonPose['tailLift']
  return {
    bob: -0.012 * a.legs * (1 - Math.cos(2 * ph)),
    breath: 1 + a.breathe * 0.01 * Math.sin((2 * Math.PI * t) / 3.6),
    roll: a.legs * 0.06 * Math.sin(ph),
    surge: 0,
    pitch: 0,
    // the head carried low and level (the neck lowered, the head nodded back up to keep the face level)
    neck: a.head * (-0.1 + 0.025 * Math.sin(2 * ph + 1.1)),
    nod: a.head * (0.08 + 0.04 * Math.sin(2 * ph + 0.4)),
    headYaw,
    earBack: [a.ears * (0.03 + 0.25 * twitch(t, 2.9, 0.6)), a.ears * (0.03 + 0.25 * twitch(t, 3.7, 2.1))],
    earOut: [a.ears * (0.02 + 0.1 * twitch(t, 2.9, 0.62)), a.ears * (0.02 + 0.1 * twitch(t, 3.7, 2.12))],
    tailSwing,
    tailLift,
    hip,
    knee,
    // a beat behind the shoulders' roll
    maneYaw: a.mane * 0.05 * Math.sin(ph - 1.3),
    maneRoll: a.mane * 0.06 * Math.sin(ph - 1.6),
    jaw: 0,
    lipUp: 0,
    lipLow: 0,
    brow: 0,
    lid: 0,
    blink: a.face * blinkAt(t),
  }
}

/** Standing at ease: a slow breath, slow blinks, an ear flick now and then, a slow look round, the tail tip flicking. */
export function idlePose(t: number, headYaw = 0, a: WalkAmount = WALK_AMOUNT): LeonPose {
  const r = t * a.rate
  const tipTwitch = twitch(r, 3.1, 0.9, 0.5)
  return {
    ...FROZEN,
    breath: 1 + a.breathe * 0.014 * Math.sin((2 * Math.PI * r) / 3.8),
    bob: -a.breathe * 0.004 * (1 + Math.sin((2 * Math.PI * r) / 3.8)),
    neck: a.head * 0.03 * Math.sin((2 * Math.PI * r) / 7.1),
    nod: a.head * 0.04 * Math.sin((2 * Math.PI * r) / 5.3 + 1),
    headYaw: headYaw + a.head * 0.32 * Math.sin((2 * Math.PI * r) / 6.2),
    earBack: [a.ears * (0.03 + 0.3 * twitch(r, 3.3, 0.4)), a.ears * (0.03 + 0.3 * twitch(r, 4.7, 2.6))],
    earOut: [a.ears * (0.02 + 0.14 * twitch(r, 3.3, 0.42)), a.ears * (0.02 + 0.14 * twitch(r, 4.7, 2.62))],
    tailSwing: [0, 1, 2, 3].map((j) => a.tail * (0.05 + 0.03 * j) * Math.sin((2 * Math.PI * r) / 4.4 - 0.7 * j) + (j === 3 ? a.tail * 0.4 * tipTwitch : 0)) as LeonPose['tailSwing'],
    tailLift: [0, 0, 0.05 * a.tail * tipTwitch, 0.16 * a.tail * tipTwitch],
    maneYaw: a.mane * 0.02 * Math.sin((2 * Math.PI * r) / 6.2 - 0.8),
    blink: a.face * blinkAt(r),
  }
}

/** Two-bone leg IK in the body's side plane (the jaguar's legIK). */
function legIK(D: Design, k: LegKey, target: [number, number], body: { surge: number; bob: number; pitch: number }): [number, number] {
  const pts = D.legPts(k)
  const hip = pts[0]!
  const knee = pts[kneeIdx(k)]!
  const ank = pts[3]!
  const [tx, ty] = [target[0] - body.surge, target[1] - body.bob]
  const [c, sn] = [Math.cos(-body.pitch), Math.sin(-body.pitch)]
  const Dv: [number, number] = [tx * c - ty * sn - hip[0], tx * sn + ty * c - hip[1]]
  const u0: [number, number] = [knee[0] - hip[0], knee[1] - hip[1]]
  const l0: [number, number] = [ank[0] - knee[0], ank[1] - knee[1]]
  const L1 = Math.hypot(...u0)
  const L2 = Math.hypot(...l0)
  const bend = Math.sign(u0[0] * l0[1] - u0[1] * l0[0]) || 1
  const d = Math.min(L1 + L2 - 1e-4, Math.max(Math.abs(L1 - L2) + 1e-4, Math.hypot(...Dv)))
  const al = Math.acos(Math.min(1, Math.max(-1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))))
  const up = Math.atan2(Dv[1], Dv[0]) - bend * al
  const ux: [number, number] = [L1 * Math.cos(up), L1 * Math.sin(up)]
  const low = Math.atan2(Dv[1] * (d / Math.hypot(...Dv)) - ux[1], Dv[0] * (d / Math.hypot(...Dv)) - ux[0])
  const dUp = up - Math.atan2(u0[1], u0[0])
  const dLow = low - Math.atan2(l0[1], l0[0])
  const wrap = (x: number) => Math.atan2(Math.sin(x), Math.cos(x))
  return [wrap(dUp), -wrap(dLow - dUp)]
}

/** The legs with every paw planted where it stands at rest, for the body surged, bobbed and pitched as given. */
function plantedLegs(D: Design, body: { surge: number; bob: number; pitch: number }): Pick<LeonPose, 'hip' | 'knee'> {
  const hip = [0, 0, 0, 0] as LeonPose['hip']
  const knee = [0, 0, 0, 0] as LeonPose['knee']
  LEGS.forEach((k, i) => {
    const pts = D.legPts(k)
    const r = pts[pts.length - 1]!
    ;[hip[i], knee[i]] = legIK(D, k, [r[0], r[1]], body)
  })
  return { hip, knee }
}

/** the eating loop's length (s), where in it the frozen eat holds (a bite), and the meal's place on the ground in
 * front of the fore paws (A's, × the body's length; the stage puts the food there) */
export const EAT_T = 7
export const EAT_BITE = 1.25
export const eatFood = (v: LeonVariant): V3 => (v === 'B' ? [1.14, 0, 0] : [1.13, 0, 0])
/** down to the meal: the front lowered as the fore legs fold (bob, pitch), the neck down, the head tipped back up on
 * it so the front of the mouth meets the meat (checked by forward kinematics, see the stage's ?probe) */
const FEED: Record<LeonVariant, { bob: number; pitch: number; neck: number; nod: number }> = {
  A: { bob: -0.12, pitch: -0.1, neck: -0.75, nod: 0 },
  B: { bob: -0.04, pitch: -0.1, neck: -0.45, nod: -0.275 },
  C: { bob: -0.12, pitch: -0.1, neck: -0.75, nod: 0 },
}

/**
 * Eating meat: down to the steak on the ground, three bites (the jaw wide as the mouth closes on it, snapped shut,
 * a tug up and to the side, tearing), then the head up to chew (the jaw working, the eyes half shut), a lick, a
 * look round, and down again. Loops.
 */
export function eatPose(v: LeonVariant, t: number, headYaw = 0, a: WalkAmount = WALK_AMOUNT): LeonPose {
  const D = design(v)
  const F = FEED[v]
  const u = (((t * a.rate) % EAT_T) + EAT_T) % EAT_T
  const down = smooth(0, 0.8, u) * (1 - smooth(3.4, 4.0, u))
  let bite = 0
  let tug = 0
  let side = 0
  ;[0.95, 1.8, 2.65].forEach((at, j) => {
    const x = u - at
    if (x < 0 || x > 0.8) return
    bite = Math.max(bite, x < 0.3 ? smooth(0, 0.3, x) : 1 - smooth(0.3, 0.42, x))
    const tr = smooth(0.36, 0.5, x) * (1 - smooth(0.5, 0.8, x))
    tug = Math.max(tug, tr)
    side += tr * (j % 2 ? -1 : 1)
  })
  const chew = smooth(3.9, 4.2, u) * (1 - smooth(5.6, 5.9, u))
  const chewOpen = chew * (0.5 - 0.5 * Math.cos(2 * Math.PI * 2.5 * (u - 3.9)))
  const lick = bump(u, 5.75, 5.9, 6.05, 6.2)
  const look = bump(u, 6.0, 6.3, 6.5, 6.9)
  const body = { surge: 0, bob: a.legs * F.bob * down, pitch: a.legs * F.pitch * down }
  const { hip, knee } = plantedLegs(D, body)
  const flick = twitch(u, 2.4, 0.6, 0.45)
  return {
    ...body,
    breath: 1 + a.breathe * 0.01 * Math.sin((2 * Math.PI * t) / 3.4),
    roll: 0,
    neck: a.head * (F.neck * down + 0.12 * tug + 0.06 * chew - 0.03 * chewOpen),
    nod: a.head * (F.nod * down + 0.18 * tug + 0.06 * chew),
    headYaw: headYaw * (1 - down) + a.head * (0.16 * side + 0.3 * look),
    earBack: [a.ears * (0.12 * down + 0.08 * chew), a.ears * (0.14 * down + 0.08 * chew)],
    earOut: [a.ears * 0.1 * (down + chew), a.ears * 0.1 * (down + chew)],
    tailSwing: [0, 1, 2, 3].map((j) => a.tail * (0.05 + 0.04 * j) * Math.sin((2 * Math.PI * t) / 3.8 - 0.7 * j) + (j === 3 ? a.tail * 0.3 * flick : 0)) as LeonPose['tailSwing'],
    tailLift: [0, 0, 0.04 * a.tail * flick, 0.12 * a.tail * flick],
    hip,
    knee,
    maneYaw: a.mane * 0.05 * side,
    maneRoll: a.mane * 0.04 * tug,
    jaw: a.face * (0.42 * bite + 0.12 * chewOpen + 0.08 * lick),
    lipUp: a.face * 0.5 * bite,
    lipLow: a.face * (0.45 * bite + 0.5 * lick),
    brow: a.face * 0.25 * bite,
    lid: 0,
    blink: a.face * Math.max(0.45 * chew, 0.35 * bite, blinkAt(t)),
  }
}

/** the roar's length (s), and where in it (0 … 1) the roar peaks (a frozen ?clip=roar holds there) */
export const ROAR_T = 4.2
export const ROAR_PEAK = 0.42

/**
 * The roar: the fore legs planted, the body drawing back and down, then the head up and forward with the jaw wide open
 * baring the canines, the lips drawn back, the brows down, the mane shaking out with the call; then settling, a slow
 * blink, a flick of the tail. Loops.
 */
export function roarPose(v: LeonVariant, t: number, headYaw = 0, a: WalkAmount = WALK_AMOUNT): LeonPose {
  const D = design(v)
  const T = ROAR_T / a.rate
  const u = (((t / T) % 1) + 1) % 1
  const draw = bump(u, 0.04, 0.2, 0.26, 0.38)
  const call = bump(u, 0.22, 0.36, 0.62, 0.8)
  const shake = call * Math.sin(2 * Math.PI * 9 * u * (ROAR_T / 4.2))
  const body = { surge: a.legs * (-0.05 * draw - 0.02 * call), bob: a.legs * (-0.05 * draw - 0.02 * call), pitch: a.legs * (-0.03 * draw + 0.05 * call) }
  const { hip, knee } = plantedLegs(D, body)
  const flick = twitch(u * ROAR_T, ROAR_T, 3.3, 0.5)
  return {
    ...body,
    breath: 1 + a.breathe * (0.03 * draw - 0.015 * call),
    roll: 0,
    neck: a.head * (-0.12 * draw + 0.28 * call),
    nod: a.head * (-0.05 * draw + 0.22 * call),
    headYaw: headYaw * (1 - 0.6 * call),
    earBack: [a.ears * (0.05 + 0.35 * call), a.ears * (0.05 + 0.35 * call)],
    earOut: [a.ears * (0.03 + 0.2 * call), a.ears * (0.03 + 0.2 * call)],
    tailSwing: [0, 1, 2, 3].map((j) => a.tail * ((0.1 + 0.06 * j) * call * Math.sin(2 * Math.PI * 1.5 * u * ROAR_T - 0.8 * j) + (j === 3 ? 0.4 * flick : 0))) as LeonPose['tailSwing'],
    tailLift: [0, 1, 2, 3].map((j) => a.tail * (0.08 * call - 0.03 * j * call + (j === 3 ? 0.15 * flick : 0))) as LeonPose['tailLift'],
    hip,
    knee,
    maneYaw: a.mane * 0.06 * shake,
    maneRoll: a.mane * (0.08 * shake + 0.04 * call),
    jaw: a.face * 0.62 * call,
    lipUp: a.face * call,
    lipLow: a.face * call,
    brow: a.face * 0.8 * call,
    lid: a.face * 0.5 * call,
    blink: a.face * Math.max(blinkAt(u * ROAR_T + 2), 0.7 * bump(u, 0.84, 0.88, 0.9, 0.95)),
  }
}

const LIP_LIFT = 0.05
const JAW_LIFT = 0.005
const LIP_DROP = 0.028
const BROW_DROP = 0.013

/** Sets the rig's bones (in BONES order) to a pose. */
export function applyPose(D: Design, bones: THREE.Bone[], pose: LeonPose) {
  const restOffset = (i: number): V3 => {
    const pv = D.pivots[i]!
    const pp: V3 = BONE_PARENT[i]! < 0 ? [0, 0, 0] : D.pivots[BONE_PARENT[i]!]!
    return sub(pv, pp)
  }
  const [root, neck, head, earL, earR] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  root.position.set(pose.surge, pose.bob, 0)
  root.rotation.set(pose.roll, 0, pose.pitch)
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  neck.rotation.set(0, 0, pose.neck)
  head.rotation.set(0, -pose.headYaw, pose.nod, 'YZX')
  earL.rotation.set(pose.earOut[0], 0, pose.earBack[0])
  earR.rotation.set(-pose.earOut[1], 0, pose.earBack[1])
  for (let j = 0; j < 4; j++) bones[TAIL_BONE + j]!.rotation.set(0, pose.tailSwing[j]!, -pose.tailLift[j]!, 'YZX')
  for (let i = 0; i < 4; i++) {
    bones[UP_BONE + i]!.rotation.set(0, 0, pose.hip[i]!)
    bones[LOW_BONE + i]!.rotation.set(0, 0, -pose.knee[i]!)
  }
  bones[JAW_BONE]!.rotation.set(0, 0, D.jawShut - pose.jaw)
  bones[JAW_BONE]!.position.set(...add(restOffset(JAW_BONE), D.hdir([0, 1, 0]), JAW_LIFT))
  for (const side of [1, -1]) {
    const i = side > 0 ? 0 : 1
    bones[LIP_BONE + i]!.position.set(...add(restOffset(LIP_BONE + i), D.hdir([-0.25, 1, 0.2 * side]), LIP_LIFT * pose.lipUp * D.HK))
    bones[BROW_BONE + i]!.position.set(...add(restOffset(BROW_BONE + i), D.hdir([0.25, -1, -0.35 * side]), BROW_DROP * pose.brow * D.HK))
  }
  bones[LIP_LOW_BONE]!.position.set(...add(restOffset(LIP_LOW_BONE), D.hdir([0.15, -1, 0]), LIP_DROP * pose.lipLow * D.HK))
  // the mane's sway bones: the ruff turns about the back of the skull, the hood about the neck's middle
  bones[RUFF_BONE]!.rotation.set(pose.maneRoll, pose.maneYaw, 0)
  bones[HOOD_BONE]!.rotation.set(pose.maneRoll * 0.8, pose.maneYaw * 0.8, 0)
}

/** The front of the mouth (rest-pose head-local point between the lips) — for checking the eat clip's reach. */
export const mouthFront = (D: Design): V3 => D.hat([0.33, MOUTH.y, 0])
