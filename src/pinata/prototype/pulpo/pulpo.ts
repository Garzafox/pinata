// PROTOTYPE — el pulpo, the piñata octopus (a Caribbean reef octopus, Octopus briareus, of the Gulf of Mexico and the
// Yucatán reefs), built procedurally once, floating through the garden air like the medusa, the koi and the tiburón
// (it hovers, its arm tips ≈ 0.4 above the grass), then posed by bones.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a soft bulbous mantle sack hanging up and back behind the
//             head, the head with an eye bulge either side and a brow roll over each eye, a short siphon under the
//             mantle's edge on its left, the arm crown under the head, a web of skin joining the arm bases (its edge
//             scalloped between them) and eight arms swept as tapered tubes that droop and curl at the tips, with two
//             staggered rows of sucker domes along each one's oral side. NO FACE on the mantle (the medusa's lesson):
//             the expression is the eyes and brows; the only mouth is the real one, a ring of lips round a dark
//             opening at the centre of the arm crown underneath, the parrot beak (the stage's) seated inside, a
//             cross-shaped slit through the lips whose four quarters swing apart to open it wide.
//             Pulpo space: +x its front (where the eyes look), +y up (the ground is y = 0; it hovers), +z its left.
//   regions — a 3D grid of band regions painted per part (the body colour, the light oral side of the arms and the web,
//             rings stepped along each arm at shares of its length, bands round the mantle on its own axis, an eye
//             ring, the lips); ../paper/tileMaterial.ts lays paper tiles over it, one region per tile. The
//             suckers are per-fragment ink of their own (the `sucker` attribute: cream discs with a darker pit, smooth
//             edges, no tiles), the mouth and the siphon's opening ink by depth (`ink`).
//   skin    — root · mantle (it squeezes for the jet and breathes) · 4 lip bones round the mouth · 6 bones down each
//             arm; the web between two arms follows the nearer one, the crown and head ride the root.
//   flaps   — tile-sized paper sheets at the silhouette only (../paper/flaps.ts outline mode): on the mantle and along
//             the web's edge, where one bone holds the skin; never on the arms, the head or the eyes.
// Variants (`variant`, a build argument, so each bakes on its own): the six shape × colours pairings the user kept from
// round 1 (VARIANTS), the first letter the shape, the second the colours. Shapes: A 'Pulpo de arrecife' (the real reef
// octopus: a big mantle, long slender arms), B 'Pulpito juguete' (a toy: a big round mantle, big eyes, short chunky
// arms with fat curled tips), C 'Pulpo de fiesta' (A with longer flowing arms ending in paper streamers and a ruffled
// web edge). Colours (placed on the parts' own terms so any shape takes either): A coral-rust, B bubblegum pink.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** Paper tile size — the fox's paper (the pulpo is built in fox units at its own size). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size. */
const MESH_H = 0.011
/** The body's simplification: about half a mesher cell, the normals weighing 3, the mouth's and the suckers' ink 3. */
const MESH_SIMPLIFY: SimplifySettings = { error: 0.0095, weights: { normal: 2.5, ink: 3, sucker: 2 } }

type ShapeKey = 'A' | 'B' | 'C'
export type Palette = 'A' | 'B'
/** The kept variants: shape then colours (CB, the user's pick, the default). */
export type PulpoVariant = 'CB' | 'AA' | 'BA' | 'CA' | 'BB' | 'AB'
/** The kept variants, the panel's names for them. */
export const VARIANTS: { key: PulpoVariant; label: string }[] = [
  { key: 'CB', label: 'CB · Pulpo de fiesta rosa' },
  { key: 'AA', label: 'AA · Pulpo de arrecife' },
  { key: 'BA', label: 'BA · Pulpito coral' },
  { key: 'CA', label: 'CA · Pulpo de fiesta coral' },
  { key: 'BB', label: 'BB · Pulpito juguete' },
  { key: 'AB', label: 'AB · Pulpo de arrecife rosa' },
]
const shapeOf = (v: PulpoVariant) => v[0] as ShapeKey
export const paletteOf = (v: PulpoVariant) => v[1] as Palette
/** A variant's simplification: C's longer arms carry ~30% more suckers, so it thins a little harder (≈ 1.2 mesher
 * cells) to keep the body near 23k triangles (30k at A's setting), the streamers' 1.5k on top. */
export const meshSimplify = (v: PulpoVariant): SimplifySettings => (shapeOf(v) === 'C' ? { ...MESH_SIMPLIFY, error: 0.0135 } : MESH_SIMPLIFY)

// ── vectors ─────────────────────────────────────────────────────────────────
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const len3 = (a: V3) => Math.hypot(a[0], a[1], a[2])
const norm = (a: V3): V3 => {
  const l = len3(a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k)
const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

// ── the shapes ──────────────────────────────────────────────────────────────
interface ArmShape {
  /** centre-line length, and ± this share of it per arm (seeded, so the eight don't hang like a comb) */
  len: number
  jitter: number
  /** radius at the root and at the tip; the taper's exponent (1 straight, > 1 thinning fast near the root) */
  r: [number, number]
  taper: number
  /** the root's distance out from the axis and its height (crown space) */
  rootR: number
  rootY: number
  /** elevation (rad, − = down) at the root and at `bend` (share of the length), where the droop is full */
  dip: [number, number]
  bend: number
  /** the tip curls out and up by this (rad) from `curlFrom` (share) on */
  curl: number
  curlFrom: number
  /** each arm swings round the axis by this over its length (rad, alternating in turn): flowing arms */
  turn: number
  /** a sucker's radius, a share of the arm's there */
  sucker: number
}

interface Shape {
  /** the arm crown under the head (radii, centred on the crown's origin) */
  crown: V3
  /** the head over it: centre and radii */
  head: { c: V3; r: V3 }
  /** the eye bulge on the +z side (mirrored): centre and radius */
  bulge: { c: V3; r: number }
  /** the mantle: centre, radii (along its own axis, front–back, side) and its axis's tilt back from vertical */
  mantle: { c: V3; r: V3; tilt: number; k: number }
  /** the eyes: size (the Eye's scale) and the direction they're set at from the bulge's centre (+z side) */
  eye: { scale: number; dir: V3 }
  /** the brow roll over each eye: its tube radius (0 = none) */
  brow: number
  /** the siphon on the left (+z): from under the mantle's edge out to its opening; radii */
  siphon: { from: V3; to: V3; r: [number, number] }
  /** the web joining the arm bases: how far along the arms (share), how much its edge dips in between them (share of
   * that reach), its half thickness, and a ruffle along the edge (amplitude, waves round) */
  web: { reach: number; dip: number; thick: number; ruffle: [number, number] }
  arm: ArmShape
  /** C's streamer tips: two flat crepe ribbons from each arm's tip (length, width at root and tip) */
  streamers: { len: number; width: [number, number] } | null
  /** the lips' ring round the mouth: its radius and tube radius */
  lips: { R: number; r: number }
}

/** A 'Pulpo de arrecife' — the real reef octopus: a big soft mantle hanging back, the head narrower under it, long slender
 * arms ≈ 2.6× the mantle's length drooping from a web a quarter of their length, the tips curling gently out. */
const SHAPE_A: Shape = {
  crown: [0.2, 0.12, 0.2],
  head: { c: [0.03, 0.17, 0], r: [0.22, 0.18, 0.23] },
  bulge: { c: [0.08, 0.245, 0.16], r: 0.105 },
  mantle: { c: [-0.17, 0.53, 0], r: [0.37, 0.29, 0.29], tilt: 0.5, k: 0.13 },
  eye: { scale: 1.12, dir: [0.42, 0.32, 0.85] },
  brow: 0.03,
  siphon: { from: [-0.1, 0.08, 0.15], to: [0.01, -0.03, 0.27], r: [0.05, 0.04] },
  web: { reach: 0.3, dip: 0.36, thick: 0.03, ruffle: [0, 0] },
  arm: { len: 1.5, jitter: 0.06, r: [0.09, 0.02], taper: 1.3, rootR: 0.14, rootY: -0.04, dip: [-0.35, -1.35], bend: 0.45, curl: 1.8, curlFrom: 0.55, turn: 0.12, sucker: 0.42 },
  streamers: null,
  lips: { R: 0.052, r: 0.021 },
}

/** B 'Pulpito juguete' — a toy: a big round mantle sitting up on a round head with big eyes, short chunky arms whose
 * fat tips roll up in a spiral, a fuller web. */
const SHAPE_B: Shape = {
  crown: [0.22, 0.13, 0.22],
  head: { c: [0.03, 0.18, 0], r: [0.24, 0.2, 0.25] },
  bulge: { c: [0.09, 0.27, 0.165], r: 0.12 },
  mantle: { c: [-0.1, 0.52, 0], r: [0.34, 0.33, 0.33], tilt: 0.28, k: 0.14 },
  eye: { scale: 1.62, dir: [0.5, 0.3, 0.81] },
  brow: 0.024,
  siphon: { from: [-0.08, 0.07, 0.19], to: [0.0, 0.0, 0.285], r: [0.05, 0.042] },
  web: { reach: 0.34, dip: 0.3, thick: 0.03, ruffle: [0, 0] },
  arm: { len: 0.86, jitter: 0.04, r: [0.112, 0.05], taper: 1, rootR: 0.15, rootY: -0.045, dip: [-0.3, -1.2], bend: 0.42, curl: 3.3, curlFrom: 0.4, turn: 0.08, sucker: 0.4 },
  streamers: null,
  lips: { R: 0.058, r: 0.023 },
}

/** C 'Pulpo de fiesta' — A's mantle and head, longer flowing arms that sweep round as they hang and roll up at the tips,
 * each ending in two paper streamers, a ruffled web edge. */
const SHAPE_C: Shape = {
  ...SHAPE_A,
  web: { reach: 0.25, dip: 0.3, thick: 0.026, ruffle: [0.028, 40] },
  arm: { ...SHAPE_A.arm, len: 1.85, r: [0.088, 0.02], dip: [-0.15, -1.15], bend: 0.45, curl: 2.3, curlFrom: 0.5, turn: 0.42 },
  streamers: { len: 0.42, width: [0.064, 0.042] },
}

const SHAPES: Record<ShapeKey, Shape> = { A: SHAPE_A, B: SHAPE_B, C: SHAPE_C }

/** the arms' azimuths (0 = +x, the front; + toward +z, its left): the front pair either side of the front */
export const ARM_COUNT = 8
export const ARM_AZ = Array.from({ length: ARM_COUNT }, (_, k) => ((k + 0.5) * 2 * Math.PI) / ARM_COUNT)
/** bones per arm, and where the first one starts along it (share; the root bone holds the skin before) */
export const ARM_BONES = 6
const KNOT0 = 0.09
const knotAt = (j: number) => KNOT0 + (j * (1 - KNOT0)) / ARM_BONES

// ── the paints ──────────────────────────────────────────────────────────────
/** `body` the mantle, head and the arms' tops, `under` the oral side of the arms and the web, `web` the web's top,
 * `edge` the web's edge band, `band1`/`band2` rings and bands, `ring` round the eyes, `brow` the brow rolls, `lip`
 * the lips round the mouth, `siphon`, `st1`/`st2` C's streamers */
export const REGIONS = ['body', 'under', 'web', 'edge', 'band1', 'band2', 'ring', 'brow', 'lip', 'siphon', 'st1', 'st2'] as const
export type Region = (typeof REGIONS)[number]

interface Paint {
  colors: Partial<Record<Region, Rgb>>
  /** rings round every arm: centred at a share of its length, `rows` tile rows wide */
  rings: { at: number; rows: number; region: Region }[]
  /** bands round the mantle on its own axis: centred at a share of its length (0 its bottom, 1 its tip) */
  bands: { at: number; rows: number; region: Region }[]
  /** the suckers' disc and pit colours */
  sucker: [Rgb, Rgb]
  /** the eye: iris colour, rim colour */
  eye: { iris: string; rim: string }
  bg: string
}

const TURQUOISE: Rgb = [0x1c, 0xb8, 0xb4]

/** A: coral-rust with cream suckers, a pale salmon underside, turquoise rings down the arms and a turquoise band round
 * the mantle's middle, a cream web edge, amber eyes (on C's shape: turquoise and cream streamers). */
const PAINT_A: Paint = {
  colors: {
    body: [0xd8, 0x5a, 0x3a],
    under: [0xf6, 0xc8, 0xa8],
    web: [0xd8, 0x5a, 0x3a],
    edge: [0xf6, 0xd6, 0xb4],
    band1: TURQUOISE,
    band2: [0xf6, 0xd6, 0xb4],
    ring: [0xf3, 0xc2, 0x62],
    brow: [0xb4, 0x3e, 0x2a],
    lip: [0xf0, 0x9a, 0x86],
    siphon: [0xc4, 0x4c, 0x32],
    st1: TURQUOISE,
    st2: [0xf6, 0xd6, 0xb4],
  },
  rings: [
    { at: 0.36, rows: 2, region: 'band1' },
    { at: 0.52, rows: 2, region: 'band1' },
    { at: 0.66, rows: 2, region: 'band1' },
    { at: 0.79, rows: 2, region: 'band2' },
  ],
  bands: [
    { at: 0.42, rows: 3, region: 'band1' },
    { at: 0.62, rows: 2, region: 'band2' },
  ],
  sucker: [
    [0xfb, 0xf0, 0xdc],
    [0xd8, 0x8a, 0x74],
  ],
  eye: { iris: '#d9922a', rim: '#7a2a1c' },
  bg: '#cfe8ee',
}

/** B: bubblegum pink with a lilac underside and web edge, lilac and white rings, a white band and a lilac band round
 * the mantle, a lilac eye ring, cream suckers (on C's shape: lilac and white streamers). */
const PAINT_B: Paint = {
  colors: {
    body: [0xf4, 0x7c, 0xb0],
    under: [0xd8, 0xc4, 0xf4],
    web: [0xf4, 0x7c, 0xb0],
    edge: [0xb6, 0x9c, 0xf0],
    band1: [0xb6, 0x9c, 0xf0],
    band2: [0xfd, 0xf2, 0xf6],
    ring: [0xc8, 0xb0, 0xf6],
    brow: [0xe0, 0x5c, 0x9a],
    lip: [0xfb, 0xc8, 0xdc],
    siphon: [0xe6, 0x68, 0xa0],
    st1: [0xb6, 0x9c, 0xf0],
    st2: [0xfd, 0xf2, 0xf6],
  },
  rings: [
    { at: 0.4, rows: 2, region: 'band2' },
    { at: 0.6, rows: 2, region: 'band1' },
    { at: 0.8, rows: 2, region: 'band2' },
  ],
  bands: [
    { at: 0.36, rows: 2, region: 'band2' },
    { at: 0.5, rows: 3, region: 'band1' },
  ],
  sucker: [
    [0xfd, 0xf4, 0xe8],
    [0xe8, 0x8c, 0xb0],
  ],
  eye: { iris: '#8a5cc8', rim: '#a83a74' },
  bg: '#e8e0f6',
}

const PAINTS: Record<Palette, Paint> = { A: PAINT_A, B: PAINT_B }

export const pulpoPaper = (p: Palette): Paper => ({
  colors: REGIONS.map((r) => PAINTS[p].colors[r] ?? PAINTS[p].colors.body ?? [0xff, 0xff, 0xff]),
  tileW: TILE_W,
  tileH: TILE_H,
  vox: VOX,
})
/** the scene's background, the suckers' colours and the eye's for a palette */
export const backgroundOf = (p: Palette) => PAINTS[p].bg
export const suckerColors = (p: Palette) => PAINTS[p].sucker
export const eyeColors = (p: Palette) => ({ ...PAINTS[p].eye, lid: PAINTS[p].colors.body ?? [0xff, 0xff, 0xff] })

// ── the mouth ───────────────────────────────────────────────────────────────
/** The mouth: a cross-shaped slit up through the lips (its slots along ±x and ±z, `w` half wide: ≥ 1.5 mesher cells
 * or the lips fuse into a curtain), a round pocket over its middle where the beak sits, open at the bottom (shut, the
 * mouth reads as a small dark hole in the ring of lips with the beak's tip in it, as on a real octopus). */
const MOUTH = { len: 0.085, w: 1.5 * MESH_H, depth: 0.075, pocket: 0.04, k: 0.01 }
/** the mouth's and the siphon's ink: a plum line round the edges, the dark lining just inside, the near-black pocket
 * (drawn flat by the stage after the lights) */
export const MOUTH_INKS: Ink = [
  { below: 0.0042, color: [0x5a, 0x16, 0x34] },
  { below: -0.004, color: [0x2c, 0x0a, 0x1e] },
  { below: -0.02, color: [0x10, 0x05, 0x0c] },
]
const INK_CLEAR = 0.08
/** the sucker ink's scale (model units per sucker radius) and where the pit starts */
const SUCKER_INK = 0.03
export const SUCKER_PIT = -0.6 * SUCKER_INK

// ── bones ───────────────────────────────────────────────────────────────────
export const ROOT_BONE = 0
export const MANTLE_BONE = 1
const LIP_AZ = [0, 1, 2, 3].map((k) => Math.PI / 4 + (k * Math.PI) / 2)
export const LIP_BONES = LIP_AZ.map((_, k) => 2 + k)
const FIRST_ARM_BONE = 2 + LIP_AZ.length
export const armBone = (k: number, j: number) => FIRST_ARM_BONE + k * ARM_BONES + j

// ── arms ────────────────────────────────────────────────────────────────────
interface Arm {
  k: number
  az: number
  len: number
  /** centre line (local: the crown at the origin), its tangents, the oral side's normals, radii, and the share along */
  pts: V3[]
  T: V3[]
  N: V3[]
  rad: number[]
  s: number[]
  part: Part
  /** the suckers: centre on the surface, outward direction, radius */
  suckers: { c: V3; n: V3; r: number }[]
  /** the web's table: radial distance out from the axis and height of the centre line, while it still runs outward */
  rho: number[]
  yAt: number[]
}

function armOf(sh: Shape, k: number): Arm {
  const A = sh.arm
  const az = ARM_AZ[k]!
  const h = hash(k, 1, 2, 3)
  const len = A.len * (1 + A.jitter * (h * 2 - 1))
  const n = 32
  const step = len / n
  const turnSign = k % 2 ? 1 : -1
  const pts: V3[] = [[Math.cos(az) * A.rootR, A.rootY, Math.sin(az) * A.rootR]]
  const T: V3[] = []
  const N: V3[] = []
  const rad: number[] = []
  const ss: number[] = []
  const droop = A.dip[1] * (1 + 0.08 * (hash(k, 4, 5, 6) * 2 - 1))
  for (let i = 0; i <= n; i++) {
    const s = i / n
    const e = A.dip[0] + (droop - A.dip[0]) * smooth(0, A.bend, s) + A.curl * smooth(A.curlFrom, 1, s) ** 1.3
    const a = az + A.turn * turnSign * smooth(0.25, 1, s)
    const out: V3 = [Math.cos(a), 0, Math.sin(a)]
    const side: V3 = [-Math.sin(a), 0, Math.cos(a)]
    const dir = norm(add(mul(out, Math.cos(e)), [0, 1, 0], Math.sin(e)))
    T.push(dir)
    // the oral side: down at the root, in toward the axis as the arm hangs, out as the tip curls up
    N.push(norm(cross(dir, side)))
    rad.push(A.r[1] + (A.r[0] - A.r[1]) * (1 - s) ** A.taper)
    ss.push(s)
    if (i < n) pts.push(add(pts[i]!, dir, step))
  }
  const part = tube(`arm${k}`, pts, rad, 0)
  // the suckers: two staggered rows either side of the oral line, from near the mouth to where they get too small to
  // mesh, spaced by their own size
  const suckers: Arm['suckers'] = []
  let s = 0.03
  let row = 0
  while (s < 0.97) {
    const i = Math.min(n - 1, Math.floor(s * n))
    const f = s * n - i
    const r = rad[i]! + (rad[i + 1]! - rad[i]!) * f
    const rs = r * A.sucker
    if (rs < 0.012) break
    const c = add(pts[i]!, sub(pts[i + 1]!, pts[i]!), f)
    const t = norm(add(T[i]!, sub(T[i + 1]!, T[i]!), f))
    const nn = norm(add(N[i]!, sub(N[i + 1]!, N[i]!), f))
    const b = norm(cross(t, nn))
    const th = (row % 2 ? 1 : -1) * 0.42
    const dir = norm(add(mul(nn, Math.cos(th)), b, Math.sin(th)))
    suckers.push({ c: add(c, dir, r), n: dir, r: rs })
    s += (rs * 1.4) / len
    row++
  }
  // the web's table, out to where the arm stops running outward
  const rho: number[] = []
  const yAt: number[] = []
  for (const p of pts) {
    const r = Math.hypot(p[0], p[2])
    if (rho.length && r <= rho[rho.length - 1]!) break
    rho.push(r)
    yAt.push(p[1])
  }
  return { k, az, len, pts, T, N, rad, s: ss, part, suckers, rho, yAt }
}

/** the nearest point of an arm's centre line: share along it, the centre and the sample index */
function armProj(a: Arm, p: V3): { s: number; c: V3; i: number; d: number } {
  let best = Infinity
  let bs = 0
  let bc: V3 = a.pts[0]!
  let bi = 0
  const n = a.pts.length - 1
  for (let i = 0; i < n; i++) {
    const p0 = a.pts[i]!
    const e = sub(a.pts[i + 1]!, p0)
    const l2 = dot(e, e)
    const u = Math.min(1, Math.max(0, dot(sub(p, p0), e) / l2))
    const c = add(p0, e, u)
    const d = len3(sub(p, c)) - (a.rad[i]! + (a.rad[i + 1]! - a.rad[i]!) * u)
    if (d < best) {
      best = d
      bs = (i + u) / n
      bc = c
      bi = i
    }
  }
  return { s: bs, c: bc, i: bi, d: best }
}

/** the height of the arm's centre line at radial distance ρ (clamped to the table) */
function yOfRho(a: Arm, r: number) {
  const { rho, yAt } = a
  if (r <= rho[0]!) return yAt[0]!
  for (let i = 1; i < rho.length; i++)
    if (r <= rho[i]!) {
      const f = (r - rho[i - 1]!) / (rho[i]! - rho[i - 1]!)
      return yAt[i - 1]! + (yAt[i]! - yAt[i - 1]!) * f
    }
  return yAt[yAt.length - 1]!
}
/** the share along the arm at radial distance ρ (while it runs outward) */
function sOfRho(a: Arm, r: number) {
  const { rho } = a
  const n = a.pts.length - 1
  if (r <= rho[0]!) return 0
  for (let i = 1; i < rho.length; i++) if (r <= rho[i]!) return (i - 1 + (r - rho[i - 1]!) / (rho[i]! - rho[i - 1]!)) / n
  return (rho.length - 1) / n
}

/** the radial distance where an arm reaches share s along */
const rhoAtS = (a: Arm, s: number) => {
  const i = Math.min(a.pts.length - 1, Math.round(s * (a.pts.length - 1)))
  const p = a.pts[i]!
  return Math.hypot(p[0], p[2])
}

// ── the web ─────────────────────────────────────────────────────────────────
interface Web {
  dist: Field
  /** at a point: the two arms either side, the share between them (0 at `a`, 1 at `b`), the edge's radial distance */
  at: (p: V3) => { a: number; b: number; f: number; edge: number; rho: number }
}

function webOf(sh: Shape, arms: Arm[]): Web {
  const W = sh.web
  const reach = arms.map((a) => rhoAtS(a, W.reach))
  const step = (2 * Math.PI) / ARM_COUNT
  const at = (p: V3) => {
    const phi = (Math.atan2(p[2], p[0]) + 2 * Math.PI) % (2 * Math.PI)
    const g = (phi - ARM_AZ[0]! + 2 * Math.PI) % (2 * Math.PI)
    const a = Math.floor(g / step) % ARM_COUNT
    const f = g / step - Math.floor(g / step)
    const b = (a + 1) % ARM_COUNT
    const rho = Math.hypot(p[0], p[2])
    let edge = (reach[a]! * (1 - f) + reach[b]! * f) * (1 - W.dip * Math.sin(Math.PI * f) ** 1.5)
    if (W.ruffle[0] > 0) edge += W.ruffle[0] * Math.sin(W.ruffle[1] * phi) * Math.sin(Math.PI * f) ** 0.5
    return { a, b, f, edge, rho }
  }
  const maxReach = Math.max(...reach) + 0.05
  const dist: Field = (x, y, z) => {
    const rho = Math.hypot(x, z)
    if (rho > maxReach) return rho - maxReach + 0.02
    const w = at([x, y, z])
    const ya = yOfRho(arms[w.a]!, rho)
    const yb = yOfRho(arms[w.b]!, rho)
    let yw = ya * (1 - w.f) + yb * w.f - 0.02 * Math.sin(Math.PI * w.f) * smooth(0.1, 0.3, rho)
    if (W.ruffle[0] > 0) yw += W.ruffle[0] * 0.7 * Math.cos(W.ruffle[1] * Math.atan2(z, x)) * smooth(0.55 * w.edge, w.edge, rho) * Math.sin(Math.PI * w.f) ** 0.5
    // (the sheet's slope: its height's distance shrinks by the cosine)
    const slope = Math.abs(yOfRho(arms[w.a]!, rho + 0.02) - ya) / 0.02
    const th = W.thick * (1 - 0.3 * smooth(0.5 * w.edge, w.edge, rho))
    return smax(Math.abs(y - yw) / Math.sqrt(1 + slope * slope) - th, rho - w.edge, 0.016)
  }
  return { dist, at }
}

// ── skin ────────────────────────────────────────────────────────────────────
/** an arm's bone shares at share s along it (the root's before the first knot) */
function chainShares(s: number, out: Map<number, number>, k: number, w: number) {
  const bl = 0.035
  let prev = 1 - smooth(knotAt(0) - bl, knotAt(0) + bl, s)
  out.set(ROOT_BONE, (out.get(ROOT_BONE) ?? 0) + w * prev)
  for (let j = 0; j < ARM_BONES; j++) {
    const upper = j + 1 < ARM_BONES ? smooth(knotAt(j + 1) - bl, knotAt(j + 1) + bl, s) : 0
    const x = smooth(knotAt(j) - bl, knotAt(j) + bl, s) - upper
    if (x > 1e-4) out.set(armBone(k, j), (out.get(armBone(k, j)) ?? 0) + w * x)
    prev = upper
  }
}

function addSkin(geo: THREE.BufferGeometry, count: number, weights: Map<number, number>[]) {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const idx = new Uint16Array(pos.count * 4)
  const wt = new Float32Array(pos.count * 4)
  for (let v = 0; v < pos.count; v++) {
    const w = [...weights[v]!.entries()].filter(([b, x]) => b < count && x > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4)
    const s = w.reduce((t, [, x]) => t + x, 0) || 1
    w.forEach(([b, x], j) => {
      idx[v * 4 + j] = b
      wt[v * 4 + j] = x / s
    })
    if (!w.length) wt[v * 4] = 1
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4))
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wt, 4))
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface PulpoArm {
  az: number
  bones: number[]
  /** the tip's rest-pose point (world) */
  tip: V3
}

export interface Pulpo {
  variant: PulpoVariant
  palette: Palette
  /** the body, skinned; `ink` for the mouth and the siphon, `sucker` for the suckers */
  body: THREE.BufferGeometry
  /** C's streamers, skinned to the arms' last bones (null without) */
  ribbons: THREE.BufferGeometry | null
  tiles: Tiles
  flaps: Flap[][]
  eyes: EyeSpec[]
  eyeScale: number
  bones: string[]
  parent: number[]
  pivots: V3[]
  arms: PulpoArm[]
  /** the mouth's middle (rest pose, world), where the crab goes; the siphon's opening and its direction */
  mouth: V3
  siphon: { p: V3; dir: V3 }
  /** the crown's height over the ground and the mantle's top, for the stage's framing and shadow; the arms' reach */
  y0: number
  top: number
  reach: number
}

/** where the arm tips hang: this far over the ground */
const HOVER = 0.4

type Kind = 'mantle' | 'head' | 'siphon' | 'brow' | 'web' | 'arm'

export function buildPulpo(variant: PulpoVariant, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null = null): Pulpo {
  const sh = SHAPES[shapeOf(variant)]
  const palette = paletteOf(variant)
  const pt = PAINTS[palette]
  const arms = Array.from({ length: ARM_COUNT }, (_, k) => armOf(sh, k))
  // the crown's height: the lowest point of any arm HOVER over the ground
  let low = Infinity
  for (const a of arms) a.pts.forEach((p, i) => (low = Math.min(low, p[1] - a.rad[i]!)))
  const y0 = HOVER - low
  const web = webOf(sh, arms)

  // ── the body's parts (local: the crown at the origin)
  const M = sh.mantle
  const mAxis: V3 = [-Math.sin(M.tilt), Math.cos(M.tilt), 0]
  const mFront: V3 = [Math.cos(M.tilt), Math.sin(M.tilt), 0]
  const crown = ellipsoid('crown', [0, 0, 0], sh.crown, 0)
  const head = ellipsoid('head', sh.head.c, sh.head.r, 0.1)
  const bulges = [1, -1].map((side) => ellipsoid(`bulge${side}`, [sh.bulge.c[0], sh.bulge.c[1], sh.bulge.c[2] * side], [sh.bulge.r, sh.bulge.r, sh.bulge.r], 0.075))
  const mantle = ellipsoid('mantle', M.c, M.r, M.k, [mAxis, mFront, [0, 0, 1]])
  const siphon = tube('siphon', [sh.siphon.from, sh.siphon.to], [sh.siphon.r[0], sh.siphon.r[1]], 0.045)
  const bodyField = fieldOf([crown, head, ...bulges, mantle, siphon])

  // the arms, each with its suckers (domes, a little proud, blended in), unioned with a tiny blend so no web grows
  // between them where they hang close, then blended onto the body
  const armDist = (a: Arm, x: number, y: number, z: number) => {
    const lb = Math.hypot(x - a.part.bc[0], y - a.part.bc[1], z - a.part.bc[2]) - a.part.br
    if (lb > 0.12) return lb
    let d = a.part.dist(x, y, z)
    if (d < 0.05)
      for (const su of a.suckers) {
        const q = Math.hypot(x - su.c[0] + su.n[0] * su.r * 0.42, y - su.c[1] + su.n[1] * su.r * 0.42, z - su.c[2] + su.n[2] * su.r * 0.42) - su.r * 0.9
        if (q < 0.03) d = smin(d, q, 0.008)
      }
    return d
  }
  const armsField: Field = (x, y, z) => {
    let d = 1e9
    for (const a of arms) d = smin(d, armDist(a, x, y, z), 0.006)
    return d
  }
  const lips = (x: number, y: number, z: number) => Math.hypot(Math.hypot(x, z) - sh.lips.R, y - yMouth) - sh.lips.r
  const yMouth = sh.arm.rootY - sh.arm.r[0] * 0.75
  const plainNoBrow: Field = (x, y, z) => {
    let d = smin(smin(bodyField(x, y, z), web.dist(x, y, z), 0.05), armsField(x, y, z), 0.06)
    if (Math.hypot(x, z) < sh.lips.R + sh.lips.r + 0.05 && y < yMouth + 0.08) d = smin(d, lips(x, y, z), 0.022)
    return d
  }

  // ── the eyes: on the bulges, turned forward enough that both show from the front, sunk a little in a socket
  const S = sh.eye.scale
  const EYE_SINK = 0.03
  const SOCKET_OUT = 0.035
  const eyesLocal: EyeSpec[] = [1, -1].map((side) => {
    const c: V3 = [sh.bulge.c[0], sh.bulge.c[1], sh.bulge.c[2] * side]
    const dir: V3 = [sh.eye.dir[0], sh.eye.dir[1], sh.eye.dir[2] * side]
    const { p, n } = hitSurface(plainNoBrow, c, dir)
    return { p: add(p, n, -EYE_SINK * S), n, up: [0, 1, 0], fwd: [1, 0, 0] }
  })
  const sockets = eyesLocal.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * S), r: 0.078 * S }))
  // the brows: a roll arching over each eye's top, on the surface, a little in front of the rim
  const brows: Part[] =
    sh.brow > 0
      ? eyesLocal.map((e, i) => {
          const n = e.n
          const up = norm(sub([0, 1, 0], mul(n, n[1])))
          const across = norm(cross(up, n))
          const R = 0.078 * S
          const pts = [-0.95, -0.45, 0, 0.45, 0.85].map((a) => {
            const q = add(add(e.p, up, Math.cos(a) * R * 1.05), across, Math.sin(a) * R * 1.12)
            return hitSurface(plainNoBrow, add(q, n, 0.12), mul(n, -1)).p
          })
          return tube(`brow${i}`, pts, [0.6, 0.9, 1, 0.9, 0.6].map((k) => sh.brow * k), 0.03)
        })
      : []
  const plain: Field = (x, y, z) => {
    let d = plainNoBrow(x, y, z)
    for (const b of brows) if (Math.hypot(x - b.bc[0], y - b.bc[1], z - b.bc[2]) < b.br + 0.04) d = smin(d, b.dist(x, y, z), b.k)
    return d
  }

  // ── carving: the eye sockets, the mouth (the slit's slots and the pocket), the siphon's opening
  const slit: Field = (x, y, z) => {
    const arm = Math.min(Math.abs(x), Math.abs(z)) - MOUTH.w
    const cross = smax(arm, Math.hypot(x, z) - MOUTH.len, MOUTH.k)
    const pocket = Math.hypot(x, y - (yMouth + MOUTH.pocket * 0.7), z) - MOUTH.pocket
    return Math.min(smax(cross, y - (yMouth + MOUTH.depth), MOUTH.k), pocket)
  }
  const sDir = norm(sub(sh.siphon.to, sh.siphon.from))
  const sHole = add(sh.siphon.to, sDir, 0.012)
  const holeR = sh.siphon.r[1] * 0.55
  const siphonHole: Field = (x, y, z) => Math.hypot(x - sHole[0], y - sHole[1], z - sHole[2]) - holeR
  const local: Field = (x, y, z) => {
    let d = plain(x, y, z)
    for (const s of sockets) {
      const q = Math.hypot(x - s.c[0], y - s.c[1], z - s.c[2]) - s.r
      if (q < 0.03) d = -smin(-d, q, 0.02)
    }
    if (y < yMouth + MOUTH.depth + 0.05 && Math.hypot(x, z) < MOUTH.len + 0.05) d = smax(d, -slit(x, y, z), MOUTH.k)
    const h = siphonHole(x, y, z)
    if (h < 0.03) d = smax(d, -h, 0.008)
    return d
  }
  const full: Field = (x, y, z) => local(x, y - y0, z)
  const W = (p: V3): V3 => [p[0], p[1] + y0, p[2]]
  const L = (p: V3): V3 => [p[0], p[1] - y0, p[2]]

  // ── bones: root (the crown), the mantle, the lips, then each arm's chain
  const bones: string[] = ['root', 'mantle', ...LIP_AZ.map((_, k) => `lip${k}`)]
  const parent: number[] = [-1, ROOT_BONE, ...LIP_AZ.map(() => ROOT_BONE)]
  const pivots: V3[] = [
    W([0, 0, 0]),
    W(add(M.c, mAxis, -M.r[0] * 0.55)),
    ...LIP_AZ.map((a) => W([Math.cos(a) * 0.02, yMouth + 0.07, Math.sin(a) * 0.02])),
  ]
  const pulpoArms: PulpoArm[] = arms.map((a) => {
    const ids: number[] = []
    for (let j = 0; j < ARM_BONES; j++) {
      const i = Math.round(knotAt(j) * (a.pts.length - 1))
      bones.push(`arm${a.k}_${j}`)
      parent.push(j === 0 ? ROOT_BONE : bones.length - 2)
      pivots.push(W(a.pts[i]!))
      ids.push(bones.length - 1)
    }
    return { az: a.az, bones: ids, tip: W(a.pts[a.pts.length - 1]!) }
  })

  // ── classifying a point (local): which kind of part it lies on, and for an arm, where along it
  const bodyParts: { kind: Kind; part: Part }[] = [
    { kind: 'head', part: crown },
    { kind: 'head', part: head },
    ...bulges.map((part) => ({ kind: 'head' as Kind, part })),
    { kind: 'mantle', part: mantle },
    { kind: 'siphon', part: siphon },
    ...brows.map((part) => ({ kind: 'brow' as Kind, part })),
  ]
  const classify = (p: V3) => {
    let kind: Kind = 'head'
    let d = Infinity
    for (const b of bodyParts) {
      const q = b.part.dist(...p)
      if (q < d) {
        d = q
        kind = b.kind
      }
    }
    const lipD = lips(...p)
    if (lipD < d) {
      d = lipD
      kind = 'head'
    }
    const dm = mantle.dist(...p)
    const dh = Math.min(...bodyParts.filter((b) => b.kind !== 'mantle').map((b) => b.part.dist(...p)), lipD)
    const dw = web.dist(...p)
    let arm = -1
    let da = Infinity
    for (const a of arms) {
      const q = armDist(a, ...p)
      if (q < da) {
        da = q
        arm = a.k
      }
    }
    if (dw < d && dw < da) return { kind: 'web' as Kind, d: dw, arm, dm, dh, da, dw }
    if (da < d) return { kind: 'arm' as Kind, d: da, arm, dm, dh, da, dw }
    return { kind, d, arm, dm, dh, da, dw }
  }

  /** the bone weights at a point (local) */
  const weightsAt = (p: V3) => {
    const c = classify(p)
    const w = new Map<number, number>()
    if (c.kind === 'arm') {
      // the arms within reach of the nearest, softly (a fold between two hanging close stays whole)
      const near = arms.map((a) => ({ a, d: armDist(a, ...p) })).filter((o) => o.d < c.da + 0.06)
      const ex = near.map((o) => Math.exp(-(o.d - c.da) / 0.02))
      const sum = ex.reduce((t, x) => t + x, 0)
      near.forEach((o, i) => chainShares(armProj(o.a, p).s, w, o.a.k, ex[i]! / sum))
      // (the crown's skin near the arms' roots: the root's)
      const body = smooth(0.02, -0.02, c.dh - c.da)
      if (body > 0) {
        for (const [b, x] of w) w.set(b, x * (1 - body))
        w.set(ROOT_BONE, (w.get(ROOT_BONE) ?? 0) + body)
      }
    } else if (c.kind === 'web') {
      // the web follows the nearer arm, with a narrow blend half-way between two
      const at = web.at(p)
      const g = smooth(0.4, 0.6, at.f)
      chainShares(sOfRho(arms[at.a]!, at.rho), w, at.a, 1 - g)
      chainShares(sOfRho(arms[at.b]!, at.rho), w, at.b, g)
    } else {
      // the mantle and the head (the root), softly across the waist between them
      const m = 1 / (1 + Math.exp((c.dm - c.dh) / 0.035))
      w.set(MANTLE_BONE, m)
      w.set(ROOT_BONE, 1 - m)
    }
    // the lips: each quarter of the mouth's ring (hard across the slots, whose walls are separate surfaces; soft past
    // their ends), fading out up into the crown
    const r = Math.hypot(p[0], p[2])
    const down = smooth(yMouth + 0.075, yMouth + 0.03, p[1]) * smooth(MOUTH.len + 0.04, MOUTH.len, r)
    if (down > 0) {
      const phi = (Math.atan2(p[2], p[0]) + 2 * Math.PI) % (2 * Math.PI)
      const k = Math.min(3, Math.floor(phi / (Math.PI / 2)))
      const psi = phi - LIP_AZ[k]!
      const hard = smooth(MOUTH.len + 0.03, MOUTH.len + 0.005, r)
      const other = (1 - hard) * 0.5 * smooth(Math.PI / 4 - 0.35, Math.PI / 4, Math.abs(psi))
      const nb = (k + (psi > 0 ? 1 : 3)) % 4
      for (const [b, x] of w) w.set(b, x * (1 - down))
      w.set(LIP_BONES[k]!, (w.get(LIP_BONES[k]!) ?? 0) + down * (1 - other))
      w.set(LIP_BONES[nb]!, (w.get(LIP_BONES[nb]!) ?? 0) + down * other)
    }
    return { w, c }
  }

  // ── the body's mesh: ink, sucker ink, skin
  const ext = Math.max(...arms.flatMap((a) => a.pts.map((p) => Math.hypot(p[0], p[2]) + 0.12)), sh.web.reach + 0.5)
  const top = M.c[1] + Math.hypot(M.r[0] * mAxis[1], M.r[1] * mFront[1]) + 0.04
  const min: V3 = [-ext, HOVER - 0.04, -ext]
  const max: V3 = [ext, y0 + top + 0.04, ext]
  const body0 = surfaceNets(full, min, max, MESH_H)
  const pos = body0.attributes.position as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const sucker = new Float32Array(pos.count)
  const lock = new Uint8Array(pos.count)
  const bodyW: Map<number, number>[] = []
  for (let i = 0; i < pos.count; i++) {
    const p = L([pos.getX(i), pos.getY(i), pos.getZ(i)])
    let v = INK_CLEAR
    if (p[1] < yMouth + MOUTH.depth + 0.04 && Math.hypot(p[0], p[2]) < MOUTH.len + 0.04) {
      // round the slots' and the pocket's edges, then inside by depth under the plain surface
      const edge = Math.max(0, slit(...p))
      const depth = Math.max(0, -plain(...p))
      v = Math.min(INK_CLEAR, edge, 0.02 - 3 * depth)
      if (edge < 0.02) lock[i] = 1
    }
    const hd = siphonHole(...p)
    if (hd < 0.04) v = Math.min(v, Math.max(-0.03, hd * 0.5 - 0.004))
    ink[i] = v
    // the suckers: the nearest one's distance over its radius (0 at its rim)
    let sv = 0.05
    for (const a of arms) {
      if (Math.hypot(p[0] - a.part.bc[0], p[1] - a.part.bc[1], p[2] - a.part.bc[2]) > a.part.br + 0.06) continue
      for (const su of a.suckers) {
        // (from the dome's top, so the pit sits on it)
        const q = Math.hypot(p[0] - su.c[0] - su.n[0] * su.r * 0.45, p[1] - su.c[1] - su.n[1] * su.r * 0.45, p[2] - su.c[2] - su.n[2] * su.r * 0.45) / su.r
        if (q < 2.7) sv = Math.min(sv, (q - 0.95) * SUCKER_INK)
      }
    }
    sucker[i] = sv
    bodyW.push(weightsAt(p).w)
  }
  body0.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body0.setAttribute('sucker', new THREE.BufferAttribute(sucker, 1))
  addSkin(body0, bones.length, bodyW)

  // ── C's streamers: two flat crepe ribbons from each arm's tip, splayed, waving a little, each riding its arm's last bone
  const ribbonPts: { pts: V3[]; B: V3[]; w: number[]; region: Region }[] = []
  let ribbons: THREE.BufferGeometry | null = null
  if (sh.streamers) {
    const S2 = sh.streamers
    const rpos: number[] = []
    const ridx: number[] = []
    const rw: Map<number, number>[] = []
    arms.forEach((a, k) => {
      const n = a.pts.length - 1
      const tip = a.pts[n]!
      const t = a.T[n]!
      const nn = a.N[n]!
      const b = norm(cross(t, nn))
      ;[-1, 1].forEach((side, si) => {
        const segs = 12
        const pts: V3[] = []
        const B: V3[] = []
        const ws: number[] = []
        let dir = norm(add(add(t, b, 0.55 * side), [0, -1, 0], 1.2))
        let p = add(tip, t, -a.rad[n]! * 0.5)
        for (let i = 0; i <= segs; i++) {
          const s = i / segs
          pts.push(p)
          const wave = 0.5 * Math.sin(3.2 * s + k + si * 1.7)
          const across = norm(add(mul(nn, Math.cos(1.2 * s + wave * 0.4)), b, Math.sin(1.2 * s + wave * 0.4)))
          B.push(across)
          ws.push(S2.width[0] + (S2.width[1] - S2.width[0]) * s)
          dir = norm(add(add(dir, mul(b, 0.14 * Math.sin(2.5 * s + side + k))), [0, -1, 0], 0.08))
          p = add(p, dir, S2.len / segs)
        }
        const region: Region = (k + si) % 2 ? 'st2' : 'st1'
        ribbonPts.push({ pts: pts.map(W), B, w: ws, region })
        const base = rpos.length / 3
        const th = 0.006
        pts.forEach((q, i) => {
          const hw = ws[i]! / 2
          const nrm = norm(cross(i < segs ? sub(pts[i + 1]!, q) : sub(q, pts[i - 1]!), B[i]!))
          for (const [u, v] of [
            [1, 1],
            [-1, 1],
            [-1, -1],
            [1, -1],
          ] as const) {
            rpos.push(...W(add(add(q, B[i]!, u * hw), nrm, v * th)))
            rw.push(new Map([[armBone(k, ARM_BONES - 1), 1]]))
          }
          if (i > 0) {
            const b0 = base + (i - 1) * 4
            const b1 = base + i * 4
            for (let e = 0; e < 4; e++) {
              const e1 = (e + 1) % 4
              ridx.push(b0 + e, b1 + e, b1 + e1, b0 + e, b1 + e1, b0 + e1)
            }
          }
        })
      })
    })
    ribbons = new THREE.BufferGeometry()
    ribbons.setAttribute('position', new THREE.Float32BufferAttribute(rpos, 3))
    ribbons.setIndex(ridx)
    ribbons.computeVertexNormals()
    addSkin(ribbons, bones.length, rw)
  }

  // ── paint: the voxels near the surface (around the mesh's vertices), each classified once
  const gmin: V3 = [min[0] - 0.06, min[1] - 0.06, min[2] - 0.06]
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((max[i]! - min[i]! + 0.12) / VOX) + 1) as V3
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const done = new Uint8Array(ni * nj * nk)
  const rowEdge = (x: number) => Math.round(x / TILE_H) * TILE_H
  const regionOf = (p: V3): Region => {
    const c = classify(p)
    if (c.kind === 'arm') {
      const a = arms[c.arm]!
      const pr = armProj(a, p)
      const arc = pr.s * a.len
      for (const r of pt.rings) {
        const at = rowEdge(r.at * a.len)
        if (Math.abs(arc - at) < (r.rows * TILE_H) / 2) return r.region
      }
      const off = norm(sub(p, pr.c))
      if (dot(off, a.N[pr.i]!) > 0.25) return 'under'
      return 'body'
    }
    if (c.kind === 'web') {
      const n = gradient(local, ...p, 0.006)
      const at = web.at(p)
      if (n[1] < -0.15) return 'under'
      if (at.rho > at.edge - 0.045) return 'edge'
      return 'web'
    }
    if (c.kind === 'brow') return 'brow'
    if (c.kind === 'siphon') return 'siphon'
    for (const e of eyesLocal) if (len3(sub(p, e.p)) < 0.083 * S + 0.008) return 'ring'
    const r = Math.hypot(p[0], p[2])
    if (r < sh.lips.R + sh.lips.r + 0.02 && p[1] < yMouth + 0.04) return 'lip'
    if (c.kind === 'mantle') {
      const t = dot(sub(p, M.c), mAxis) / M.r[0]
      const arcT = t * M.r[0]
      for (const b of pt.bands) {
        const at = (b.at * 2 - 1) * M.r[0]
        if (Math.abs(arcT - at) < (b.rows * TILE_H) / 2) return b.region
      }
      return 'body'
    }
    // the crown's underside, round the arms' roots
    const n = gradient(local, ...p, 0.006)
    if (n[1] < -0.45 && r > sh.lips.R + sh.lips.r) return 'under'
    return 'body'
  }
  for (let v = 0; v < pos.count; v++) {
    const i0 = Math.floor((pos.getX(v) - gmin[0]) / VOX)
    const j0 = Math.floor((pos.getY(v) - gmin[1]) / VOX)
    const k0 = Math.floor((pos.getZ(v) - gmin[2]) / VOX)
    for (let dk = -1; dk <= 1; dk++)
      for (let dj = -1; dj <= 1; dj++)
        for (let di = -1; di <= 1; di++) {
          const i = i0 + di
          const j = j0 + dj
          const k = k0 + dk
          if (i < 0 || j < 0 || k < 0 || i >= ni || j >= nj || k >= nk) continue
          const at = i + ni * (j + nj * k)
          if (done[at]) continue
          done[at] = 1
          const p: V3 = [gmin[0] + (i + 0.5) * VOX, gmin[1] + (j + 0.5) * VOX, gmin[2] + (k + 0.5) * VOX]
          data[at] = REGIONS.indexOf(regionOf(L(p)))
        }
  }
  // the streamers: every voxel within reach of one takes its colour
  for (const rb of ribbonPts)
    rb.pts.forEach((c, q) => {
      const reach = rb.w[q]! / 2 + VOX
      const span = Math.ceil(reach / VOX) + 1
      const ic = Math.floor((c[0] - gmin[0]) / VOX)
      const jc = Math.floor((c[1] - gmin[1]) / VOX)
      const kc = Math.floor((c[2] - gmin[2]) / VOX)
      for (let dk = -span; dk <= span; dk++)
        for (let dj = -span; dj <= span; dj++)
          for (let di = -span; di <= span; di++) {
            const i = ic + di
            const j = jc + dj
            const k = kc + dk
            if (i < 0 || j < 0 || k < 0 || i >= ni || j >= nj || k >= nk) continue
            const p: V3 = [gmin[0] + (i + 0.5) * VOX, gmin[1] + (j + 0.5) * VOX, gmin[2] + (k + 0.5) * VOX]
            if (len3(sub(p, c)) > reach) continue
            if (full(...p) < 0.015 && full(...p) > -0.03) continue
            data[i + ni * (j + nj * k)] = REGIONS.indexOf(rb.region)
          }
    })
  const tiles: Tiles = { data, min: gmin, dims }
  const colors = pulpoPaper(palette).colors

  // ── flaps: on the mantle and along the web's edge, where one bone holds the skin
  const flaps: Flap[][] = bones.map(() => [])
  const sample = outlineFlaps(
    body0,
    flapSettings,
    (pw) => {
      const p = L(pw)
      const c = classify(p)
      if (c.kind === 'mantle') {
        if (eyesLocal.some((e) => len3(sub(p, e.p)) < 0.2 * S)) return null
        return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < 0.18 ? colors[REGIONS.indexOf(regionOf(p))]! : null
      }
      if (c.kind === 'web') {
        const at = web.at(p)
        if (at.rho < at.edge - 0.05) return null
        return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 9) < 0.55 ? colors[REGIONS.indexOf(regionOf(p))]! : null
      }
      return null
    },
    (pw) => {
      const p = L(pw)
      const c = classify(p)
      return c.kind === 'mantle' ? mul(mAxis, -1) : norm([p[0], -0.4, p[2]])
    },
    31,
  )
  for (const f of sample) {
    const { w } = weightsAt(L(f.p))
    const [b, x] = [...w.entries()].sort((a, c) => c[1] - a[1])[0]!
    if (x >= 0.95) flaps[b]!.push(f)
  }

  const eyes = eyesLocal.map((e) => ({ ...e, p: W(e.p) }))
  return {
    variant,
    palette,
    body: simplify ? simplifyMesh(body0, simplify, lock) : body0,
    ribbons,
    tiles,
    flaps,
    eyes,
    eyeScale: S,
    bones,
    parent,
    pivots,
    arms: pulpoArms,
    mouth: W([0, yMouth, 0]),
    siphon: { p: W(sHole), dir: sDir },
    y0,
    top: y0 + top,
    reach: ext,
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface PulpoPose {
  /** the whole pulpo: forward, up and sideways (model units), pitch (+ = the front up, the mantle back), roll, yaw */
  fwd: number
  bob: number
  side: number
  pitch: number
  roll: number
  yaw: number
  /** the mantle: + squeezed (the jet), − filled; a slow breath rides on it */
  squeeze: number
  /** the mouth under the crown: 0 shut, 1 wide open (the lips swung apart); the beak: 0 shut, 1 open */
  mouth: number
  beak: number
  /** every arm: spread out and up at the root (+) or gathered in (−); the tips curled further (+) or unrolled (−) */
  flare: number
  curl: number
  /** a ripple running down every arm (rad) and its phase */
  wave: number
  wavePh: number
  /** every arm leaning toward a direction in the crown's frame (rad, and its unit (x, z)) */
  trail: number
  trailDir: [number, number]
  /** the front pair: − reaching out and up, + curled in under to the mouth */
  grab: number
}

/** A pleasant rest pose for screenshots: still, the arms as built. */
export const FROZEN: PulpoPose = {
  fwd: 0,
  bob: 0,
  side: 0,
  pitch: 0,
  roll: 0,
  yaw: 0,
  squeeze: 0,
  mouth: 0,
  beak: 0,
  flare: 0,
  curl: 0,
  wave: 0,
  wavePh: 0,
  trail: 0,
  trailDir: [-1, 0],
  grab: 0,
}

/** How much of each motion (1 = as designed) and the rate. The animation panel's sliders. */
export interface PulpoAmount {
  arms: number
  mantle: number
  drift: number
  rate: number
}
export const PULPO_AMOUNT: PulpoAmount = { arms: 1, mantle: 1, drift: 1, rate: 1 }

/** a keyed value: [time, value] pairs, eased between them, held before the first and after the last */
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

/** one jet stroke (s) */
const STROKE = 1.7

/**
 * Swimming (the jet, mantle first like the real one: it goes backward from its gaze, so the game turns it round): the
 * body lies back nearly level, the mantle leading; each stroke the mantle squeezes hard and the body surges, the arms
 * trailing together behind, straightened; then a glide; then the mantle fills as the arms flare open and pull back
 * together for the next.
 */
export function swimPose(t: number, a: PulpoAmount = PULPO_AMOUNT): PulpoPose {
  const ph = (t * a.rate) / STROKE
  const f = ph - Math.floor(ph)
  const jet = smooth(0, 0.12, f) * (1 - smooth(0.18, 0.5, f))
  const open = smooth(0.55, 0.75, f) * (1 - smooth(0.82, 0.98, f))
  return {
    ...FROZEN,
    fwd: -a.drift * 0.09 * (smooth(0.02, 0.35, f) - smooth(0.35, 1, f)),
    bob: a.drift * 0.03 * Math.sin(2 * Math.PI * f),
    pitch: a.drift * (1.12 + 0.05 * Math.sin(2 * Math.PI * f)),
    roll: a.drift * 0.04 * Math.sin((2 * Math.PI * t) / 4.7),
    squeeze: a.mantle * (jet - 0.45 * open),
    flare: a.arms * (-0.3 * (1 - open) + 0.5 * open - 0.1 * jet),
    curl: a.arms * (-0.9 + 0.5 * open),
    wave: a.arms * 0.1,
    wavePh: 2 * Math.PI * ph,
  }
}

/** Hovering: a slow bob, the mantle breathing, ripples running down the arms, the tips curling and uncurling, a look
 * round now and then. */
export function idlePose(t: number, a: PulpoAmount = PULPO_AMOUNT): PulpoPose {
  const u = t * a.rate
  const slow = (2 * Math.PI * u) / 6.3
  const look = keyed(
    [
      [0, 0],
      [2.4, 0],
      [3.0, 0.35],
      [4.8, 0.35],
      [5.5, -0.3],
      [7.2, -0.3],
      [7.9, 0],
      [11, 0],
    ],
    u % 11,
  )
  return {
    ...FROZEN,
    bob: a.drift * 0.045 * Math.sin(slow),
    side: a.drift * 0.015 * Math.sin(slow * 0.6),
    pitch: a.drift * 0.04 * Math.sin(slow + 1.1),
    roll: a.drift * 0.03 * Math.sin(slow * 0.7),
    yaw: a.drift * look,
    squeeze: a.mantle * 0.22 * Math.sin((2 * Math.PI * u) / 3.6),
    flare: a.arms * 0.07 * Math.sin(slow + 0.6),
    curl: a.arms * 0.25 * Math.sin((2 * Math.PI * u) / 4.4),
    wave: a.arms * 0.16,
    wavePh: (2 * Math.PI * u) / 2.6,
  }
}

/** one feed (s) */
const EAT = 7.4
/** how far each lip swings out when the mouth is wide open (rad) */
export const MOUTH_OPEN = 0.55
/**
 * The eat clip's timing, for the stage (s): the paper crab drifts in to the front arms' reach over `drift`, is caught
 * and held at their tips over `hold`, rides them in under the crown over `carry`, goes up into the mouth over `mouth`;
 * `open` is a wide moment (for screenshots).
 */
export const EAT_TIMES = {
  period: EAT,
  drift: [0, 1.5] as [number, number],
  hold: [1.5, 1.8] as [number, number],
  carry: [1.8, 2.9] as [number, number],
  mouth: [2.9, 3.35] as [number, number],
  open: 3.05,
}

/**
 * Feeding: a paper crab drifts in from the front; the front pair reaches out and up to it (0.6–1.5 s), catches it and
 * curls in under the crown (1.8–2.9) as the body tips back to bring the mouth round; the mouth opens wide (2.7–3.1),
 * the crab goes in, the lips close on it, three chews with the beak working (3.5–5.3), then the arms relax.
 */
export function eatPose(t: number, a: PulpoAmount = PULPO_AMOUNT): PulpoPose {
  const u = (t * a.rate) % EAT
  const base = idlePose(t, { ...a, drift: a.drift * 0.4, arms: a.arms * 0.6 })
  const mouth = keyed(
    [
      [0, 0],
      [2.6, 0],
      [2.95, 1],
      [3.25, 1],
      [3.5, 0.05],
      [3.8, 0.4],
      [4.1, 0.05],
      [4.4, 0.4],
      [4.7, 0.05],
      [5.0, 0.4],
      [5.3, 0],
    ],
    u,
  )
  const beak = keyed(
    [
      [0, 0],
      [2.7, 0],
      [2.95, 1],
      [3.3, 1],
      [3.5, 0],
      [3.8, 1],
      [4.1, 0],
      [4.4, 1],
      [4.7, 0],
      [5.0, 1],
      [5.3, 0],
    ],
    u,
  )
  const grab = keyed(
    [
      [0, 0],
      [0.6, 0],
      [1.4, -0.7],
      [1.7, -0.6],
      [2.8, 1],
      [3.4, 1],
      [4.2, 0.5],
      [6.2, 0],
    ],
    u,
  )
  const tilt = keyed(
    [
      [0, 0],
      [1.6, 0],
      [2.6, 0.32],
      [5.4, 0.28],
      [6.6, 0],
    ],
    u,
  )
  return {
    ...base,
    pitch: base.pitch + a.drift * tilt,
    mouth,
    beak,
    grab: a.arms * grab,
  }
}

/** one escape (s) */
const INK = 6
/**
 * The ink escape's timing, for the stage (s): the cloud bursts from the siphon at `burst`, swells to its full size by
 * `full` and fades out by `gone` (it stays where it was let out while the pulpo jets away).
 */
export const INK_TIMES = { period: INK, burst: 0.75, full: 2.0, gone: 4.2 }

/**
 * The ink escape (tinta): startled, the arms flare and the mantle fills (0–0.6 s); it squeezes hard and a paper cloud
 * of ink bursts from the siphon (0.7); it jets away backward, lying back, arms trailing straight together (0.8–1.7);
 * glides, then drifts back to where it was and settles, the cloud fading behind it.
 */
export function inkPose(t: number, a: PulpoAmount = PULPO_AMOUNT): PulpoPose {
  const u = (t * a.rate) % INK
  const base = idlePose(t, { ...a, drift: a.drift * 0.3 })
  const startle = keyed(
    [
      [0, 0],
      [0.15, 0],
      [0.55, 1],
      [0.75, 0],
    ],
    u,
  )
  const jet = keyed(
    [
      [0, 0],
      [0.65, 0],
      [0.8, 1],
      [1.5, 0.6],
      [2.4, 0],
    ],
    u,
  )
  const away = keyed(
    [
      [0, 0],
      [0.7, 0],
      [1.5, 1],
      [2.3, 1.08],
      [5.6, 0],
    ],
    u,
  )
  const lie = keyed(
    [
      [0, 0],
      [0.65, 0],
      [0.95, 1],
      [2.3, 0.9],
      [3.6, 0],
    ],
    u,
  )
  return {
    ...base,
    fwd: -a.drift * 1.15 * away,
    bob: base.bob + a.drift * 0.22 * away,
    pitch: base.pitch + a.drift * 1.05 * lie,
    squeeze: a.mantle * (-0.5 * startle + 1.1 * jet),
    flare: a.arms * (0.45 * startle - 0.35 * lie),
    curl: a.arms * (-0.2 * startle - 1.0 * lie),
    wave: a.arms * 0.12 * (1 - lie),
    wavePh: base.wavePh,
  }
}

/** the mantle's squash per unit of squeeze (narrower across, a little longer) */
const SQUASH = { wide: 0.13, tall: 0.07 }
/** each arm bone's share of the flare (most at the root), the curl (most at the tip), the ripple, the trail */
const FLARE_SHARE = [0.55, 0.2, 0.1, 0.06, 0.05, 0.04]
const CURL_SHARE = [0, 0.04, 0.1, 0.2, 0.3, 0.36]
const WAVE_SHARE = [0.25, 0.4, 0.55, 0.7, 0.85, 1]
const TRAIL_SHARE = [0.35, 0.25, 0.15, 0.1, 0.1, 0.05]
/** the ripple's lag per bone down a chain (rad) */
const WAVE_LAG = 0.85
/** the front pair's grab per bone (rad, about the arm's own across axis: + curls it in under, − lifts it) */
const GRAB_SHARE = [0.25, 0.45, 0.55, 0.55, 0.5, 0.4]

const q = new THREE.Quaternion()
const axis = new THREE.Vector3()

/** a bone's rotation from a rotation vector (rad × unit axis, in its rest frame) */
function setRot(b: THREE.Bone, rx: number, ry: number, rz: number) {
  const l = Math.hypot(rx, ry, rz)
  if (l < 1e-6) {
    b.quaternion.identity()
    return
  }
  axis.set(rx / l, ry / l, rz / l)
  b.quaternion.copy(q.setFromAxisAngle(axis, l))
}

/** the front pair (the eat clip's): the arms either side of the front */
export const FRONT_ARMS = [0, ARM_COUNT - 1]

/** Sets the rig's bones to a pose. */
export function applyPose(bones: THREE.Bone[], pose: PulpoPose, m: Pulpo) {
  const rest = (i: number): V3 => {
    const p = m.parent[i]!
    return sub(m.pivots[i]!, p < 0 ? [0, 0, 0] : m.pivots[p]!)
  }
  const root = bones[ROOT_BONE]!
  const r0 = rest(ROOT_BONE)
  root.position.set(r0[0] + pose.fwd, r0[1] + pose.bob, r0[2] + pose.side)
  root.rotation.set(pose.roll, pose.yaw, pose.pitch, 'YZX')
  const sq = pose.squeeze
  bones[MANTLE_BONE]!.scale.set(1 - SQUASH.wide * sq, 1 + SQUASH.tall * sq, 1 - SQUASH.wide * sq)
  LIP_BONES.forEach((b, k) => {
    const a = LIP_AZ[k]!
    setRot(bones[b]!, -Math.sin(a) * MOUTH_OPEN * pose.mouth, 0, Math.cos(a) * MOUTH_OPEN * pose.mouth)
  })
  const [dx, dz] = pose.trailDir
  m.arms.forEach((arm, k) => {
    const a = arm.az
    const t: V3 = [-Math.sin(a), 0, Math.cos(a)]
    const rr: V3 = [Math.cos(a), 0, Math.sin(a)]
    const front = FRONT_ARMS.includes(k)
    arm.bones.forEach((b, j) => {
      let rx = 0
      let ry = 0
      let rz = 0
      const turn = (v: V3, amt: number) => {
        rx += v[0] * amt
        ry += v[1] * amt
        rz += v[2] * amt
      }
      // (a turn about the across axis t lifts the arm out and up, and curls a hanging tip outward)
      turn(t, pose.flare * FLARE_SHARE[j]! + pose.curl * CURL_SHARE[j]! + pose.wave * WAVE_SHARE[j]! * Math.sin(pose.wavePh - WAVE_LAG * j + 1.7 * k))
      // (about its own out axis, a hanging arm sways sideways)
      turn(rr, pose.wave * 0.6 * WAVE_SHARE[j]! * Math.cos(0.7 * pose.wavePh - WAVE_LAG * j + 2.3 * k))
      turn([-dz, 0, dx], pose.trail * TRAIL_SHARE[j]!)
      if (front) turn(t, -pose.grab * GRAB_SHARE[j]! * (pose.grab > 0 ? 1.2 : 1))
      setRot(bones[b]!, rx, ry, rz)
    })
  })
}

/** The blinks: every 3–4 s at uneven gaps with the odd double blink, over one BLINK_PERIOD (s, repeating). */
const BLINKS = [1.3, 4.6, 7.9, 8.22, 11.5]
const BLINK_PERIOD = 14
const BLINK = { close: 0.08, hold: 0.05, open: 0.15 }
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
