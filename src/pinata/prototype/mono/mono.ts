// PROTOTYPE — el mono araña, a Geoffroy's spider monkey (Ateles geoffroyi, the Mexican species) for the piñata garden,
// built procedurally once, standing on all fours, then posed by bones. One shape (A, the user's pick: SHAPE) in three
// kept palettes (?variant=AA|AB|AC, PALETTES): markings are laid on tile rows and the parts' own axes.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a slim chest and a narrow waist on an arched back, a small
//             pelvis, a short neck, a small round head (a round skull, a flat face under a soft brow roll, a short
//             muzzle jutting a little with a small flat nose pad and a pouting upper lip, a small chin, a ruff of cheeks
//             and throat, small round ears half hidden in it), very thin long arms (≈1.3× the legs) ending in hooked
//             hands with no thumb (the four fingers curled together, knuckles forward on the ground), folded legs with
//             long hand-like feet, and a long prehensile tail built STRAIGHT UP from the rump (its rest curl is a pose:
//             the tile rows then ring it level, and its rings sit on whole rows). The limbs are unioned with a tiny
//             blend before they are blended onto the body (no webs between them). Eye sockets, two comma nostrils
//             opening sideways and the mouth (a slab cut right through the muzzle in front of its corners, so the jaw
//             drops away from the upper lip and the open mouth shows through from the side) are carved into it.
//             Mono space: +x forward (the face), +y up (the ground is y = 0), +z the monkey's left.
//             The mesher's even grid is then thinned (../paper/simplify.ts) to about half a cell, normals weighed 3.
//   regions — a 3D grid of band regions painted per part (body, darker limbs, a cap swept down to the brow in a V, a
//             dark face mask, pale spectacles from the eyes' own distance, pale lips and chin, a pale ruff and chest,
//             a bare friction pad under the tail's last third, cuffs and tail rings on whole tile rows);
//             ../paper/tileMaterial.ts lays paper tiles over it, one region per tile.
//   skin    — 29 bones (root, chest, neck, head, jaw, per arm a shoulder, an elbow and a hand, per leg a hip, a knee and
//             a foot, a 12-bone tail chain): softmax part-group weights (only the nearest limb counts), the body shared
//             between the root (the rump) and the chest by how far forward it is, the limbs split at their joints, the
//             tail split along its own length, the jaw taking what lies under the mouth's slab.
//   flaps   — tile-sized paper sheets at the silhouette only, on the body, the tail's upper side, the crown and the
//             cheek ruff (../paper/flaps.ts outline mode). An optional crest (the 'mohawk', ?crest=1 or the panel's
//             switch): paper cards standing up and forward from a low sculpted ridge along the crown, both meshed on
//             their own and riding the head bone, so showing it never rebuilds the body.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** Paper tile size — the fox's paper (the monkey is built in fox units, standing on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size (finer than the gorila's: the head and the limbs are small). */
const MESH_H = 0.009
/** The body's simplification: about half a mesher cell, the normals weighed 3 (the cerdo's, the vaca's). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.0045, weights: { normal: 3, planeBias: 4 } }
/** Vertices this close to an ink feature (the nostrils, the mouth's line and slab) keep the fine mesh's spacing. */
const INK_KEEP = 0.01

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
/** z mirrored (the right side from the left's numbers) */
const side = (p: V3, s: number): V3 => [p[0], p[1], p[2] * s]

// ── regions and palettes ────────────────────────────────────────────────────
export const REGIONS = ['body', 'limbs', 'hand', 'cap', 'face', 'spec', 'muzzle', 'ruff', 'pad', 'nose', 'band1', 'band2', 'band3'] as const
export type Region = (typeof REGIONS)[number]
/** regions without paper (plain colour): the hands and feet, the tail's friction pad, the nose pad */
export const BARE_REGIONS: Region[] = ['hand', 'pad', 'nose']

/** the kept variants: shape A in A's colours (Geoffroy's), in B's (the black coat) and in C's (the alebrije) */
export type MonoVariant = 'AA' | 'AB' | 'AC'
export const VARIANTS: MonoVariant[] = ['AA', 'AB', 'AC']

export interface MonoPalette {
  colors: Record<Region, Rgb>
  /** the cuffs at the wrists and ankles, bottom up, two tile rows each */
  cuffs: Region[]
  /** tail rings: groups of bands (two tile rows each, bottom up) starting at these fractions of the tail's length */
  rings: { at: number[]; bands: Region[] }
  /** or, instead, bold rings alternating with the body colour all down the tail from this fraction */
  alternate: { from: number; bands: Region[] } | null
  /** the upper lid's colour (the face's) */
  lid: string
  /** the optional crest's cards, front to back, cycling; its ridge is the cap's colour */
  crest: Region[]
}

const MARIGOLD: Rgb = [0xfb, 0xb4, 0x1e]
const FUCHSIA: Rgb = [0xee, 0x2a, 0x8a]
const TURQUOISE: Rgb = [0x1c, 0xbd, 0xbd]
const hex = (c: Rgb) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`

const FACE_A: Rgb = [0x3c, 0x2e, 0x3a]
const FACE_B: Rgb = [0x44, 0x32, 0x38]
const FACE_C: Rgb = [0x2c, 0x2a, 0x78]
export const PALETTES: Record<MonoVariant, MonoPalette> = {
  /** Geoffroy's: a rufous-orange coat, charcoal-black limbs and cap, a dark mask with cream spectacles, lips and chest;
   * fuchsia and marigold cuffs and tail rings */
  AA: {
    colors: {
      body: [0xd6, 0x6c, 0x2c],
      limbs: [0x34, 0x2a, 0x36],
      hand: [0x3e, 0x32, 0x3a],
      cap: [0x2e, 0x26, 0x32],
      face: FACE_A,
      spec: [0xf4, 0xe0, 0xbc],
      muzzle: [0xf0, 0xd6, 0xb2],
      ruff: [0xf2, 0xd8, 0xa6],
      pad: [0xc8, 0xa8, 0x9c],
      nose: [0x28, 0x1c, 0x24],
      band1: FUCHSIA,
      band2: MARIGOLD,
      band3: TURQUOISE,
    },
    cuffs: ['band1', 'band2'],
    rings: { at: [0.3, 0.56], bands: ['band1', 'band2'] },
    alternate: null,
    lid: hex(FACE_A),
    // the cap's charcoal, a fuchsia and a marigold card among them
    crest: ['cap', 'band1', 'cap', 'cap', 'band2', 'cap'],
  },
  /** a black-coated monkey (the brown-headed's coat) with a warm tan ring round the eyes and tan lips, a plum-grey
   * ruff; turquoise and marigold cuffs and rings, a pink-cream tail pad */
  AB: {
    colors: {
      body: [0x33, 0x2e, 0x3c],
      limbs: [0x26, 0x22, 0x2e],
      hand: [0x40, 0x34, 0x3c],
      cap: [0x22, 0x1e, 0x2a],
      face: FACE_B,
      spec: [0xe2, 0xa4, 0x70],
      muzzle: [0xe6, 0xb8, 0x8c],
      ruff: [0x5e, 0x50, 0x66],
      pad: [0xf2, 0xc6, 0xbe],
      nose: [0x2a, 0x1c, 0x22],
      band1: TURQUOISE,
      band2: MARIGOLD,
      band3: TURQUOISE,
    },
    cuffs: ['band1', 'band2'],
    rings: { at: [0.26, 0.5], bands: ['band1', 'band2'] },
    alternate: null,
    lid: hex(FACE_B),
    // the black cap's, a marigold and a turquoise card among them
    crest: ['cap', 'band2', 'cap', 'cap', 'band1', 'cap'],
  },
  /** an alebrije: a marigold coat, cobalt limbs, a plum cap, a cobalt mask with fuchsia spectacles; three-ring cuffs and
   * bold rings alternating with the marigold all down the tail */
  AC: {
    colors: {
      body: [0xf7, 0xa6, 0x1c],
      limbs: [0x2c, 0x4a, 0xc4],
      hand: [0x26, 0x34, 0x8a],
      cap: [0x6a, 0x2c, 0x9e],
      face: FACE_C,
      spec: FUCHSIA,
      muzzle: [0xfa, 0xd2, 0xdc],
      ruff: [0xfb, 0xe8, 0xc2],
      pad: [0xf4, 0xb4, 0xcc],
      nose: [0x24, 0x1c, 0x44],
      band1: FUCHSIA,
      band2: TURQUOISE,
      band3: [0x6a, 0x2c, 0x9e],
    },
    cuffs: ['band1', 'band2', 'band3'],
    rings: { at: [], bands: [] },
    alternate: { from: 0.1, bands: ['band1', 'band2', 'band3'] },
    lid: hex(FACE_C),
    // C's: plum and fuchsia alternating
    crest: ['cap', 'band1'],
  },
}

export const MONO_PAPER = (palette: MonoVariant): Paper => ({
  colors: REGIONS.map((r) => PALETTES[palette].colors[r]),
  tileW: TILE_W,
  tileH: TILE_H,
  vox: VOX,
})

// ── the shapes ──────────────────────────────────────────────────────────────
/** Tail bones (a chain up the tail, evenly spaced along its length). */
export const TAIL_N = 12

/**
 * A monkey's masses: the torso, the limbs (the left side; the right mirrors it), the head's frame, the tail and its
 * rest curl. Numbers in mono space; head parts in head-local space (x forward, y up, z left, about `head.c`, drawn
 * `head.k` bigger).
 */
export interface MonoShape {
  pelvis: { c: V3; r: V3 }
  /** the back: a tube from over the pelvis across the arched, narrow waist to the chest */
  back: { pts: [V3, V3, V3]; r: [number, number, number] }
  chest: { c: V3; r: V3 }
  neck: { a: V3; b: V3; r: [number, number] }
  head: { c: V3; k: number; pitch: number }
  /** the muzzle's length (× the shared head-local muzzle) */
  muzzle: number
  /** the arm's joints (left): shoulder, elbow, wrist; and its radius at each */
  arm: [V3, V3, V3]
  armR: [number, number, number]
  /** the hooked hand from the wrist: the knuckles (forward, on the ground) and the curled fingertips; radii */
  hand: { knuckle: V3; tip: V3; r: [number, number, number] }
  /** the leg's joints (left): hip, knee, ankle, and radii */
  leg: [V3, V3, V3]
  legR: [number, number, number]
  /** the long foot from the ankle: the ball and the toes; radii */
  foot: { ball: V3; toe: V3; r: [number, number, number] }
  /** the tail: its root on the rump, its length (built straight up), radii at the root, a third along and the tip */
  tail: { root: V3; len: number; r: [number, number, number] }
  /** the tail's rest curl: each bone's bend (rad, about z; + = back, toward the tail's underside) */
  curl: number[]
  eye: { scale: number; y: number; dir: V3 }
}

/** Geoffroy clásico (shape A, the user's pick): the real proportions (side-walking.jpg): a slim small-headed monkey, the longest arms, a long
 * thin tail in a high question mark (up and a little forward over the back, the tip hooking back). */
export const SHAPE: MonoShape = {
  pelvis: { c: [-0.37, 0.71, 0], r: [0.125, 0.115, 0.1] },
  back: {
    pts: [
      [-0.33, 0.74, 0],
      [-0.1, 0.8, 0],
      [0.1, 0.78, 0],
    ],
    r: [0.095, 0.082, 0.1],
  },
  chest: { c: [0.12, 0.745, 0], r: [0.15, 0.125, 0.112] },
  neck: { a: [0.2, 0.81, 0], b: [0.35, 0.88, 0], r: [0.076, 0.068] },
  head: { c: [0.43, 0.92, 0], k: 1.25, pitch: -0.05 },
  muzzle: 1,
  arm: [
    [0.19, 0.8, 0.1],
    [0.225, 0.45, 0.125],
    [0.25, 0.105, 0.125],
  ],
  armR: [0.05, 0.038, 0.031],
  hand: { knuckle: [0.305, 0.036, 0.127], tip: [0.27, 0.024, 0.129], r: [0.031, 0.029, 0.024] },
  leg: [
    [-0.37, 0.62, 0.075],
    [-0.24, 0.38, 0.1],
    [-0.35, 0.1, 0.095],
  ],
  legR: [0.07, 0.044, 0.031],
  foot: { ball: [-0.26, 0.034, 0.095], toe: [-0.195, 0.024, 0.095], r: [0.034, 0.029, 0.024] },
  tail: { root: [-0.45, 0.76, 0], len: 1.7, r: [0.05, 0.036, 0.023] },
  curl: [0.2, -0.2, -0.22, -0.22, -0.15, 0.2, 0.55, 0.7, 0.75, 0.75, 0.7, 0.55],
  eye: { scale: 0.78, y: 0.012, dir: [0.84, 0, 0.56] },
}


// ── the head's frame ────────────────────────────────────────────────────────
/** head-local ↔ mono space for a shape's head (centre, pitch: + = face up, drawn k bigger) */
function headFrame(shape: MonoShape) {
  const { c, k, pitch } = shape.head
  const HC = Math.cos(pitch)
  const HS = Math.sin(pitch)
  const hdir = (l: V3): V3 => [l[0] * HC - l[1] * HS, l[0] * HS + l[1] * HC, l[2]]
  const hat = (l: V3): V3 => add(c, hdir(l), k)
  const hlocal = (p: V3): V3 => {
    const q = mul(sub(p, c), 1 / k)
    return [q[0] * HC + q[1] * HS, -q[0] * HS + q[1] * HC, q[2]]
  }
  const axes: [V3, V3, V3] = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]
  return { hdir, hat, hlocal, axes, k }
}
type HeadFrame = ReturnType<typeof headFrame>

/** head-local features: the round skull, the flat lower face, a soft brow roll, the short muzzle (its x × the shape's
 * `muzzle`), the small flat nose pad on its top front, the chin, the ruff (cheeks and throat) and
 * the small round ears low on the sides, half in the ruff */
const CRANIUM = { c: [-0.005, 0.012, 0] as V3, r: [0.1, 0.1, 0.097] as V3, k: 0.07 }
const LOWFACE = { c: [0.04, -0.028, 0] as V3, r: [0.066, 0.066, 0.078] as V3, k: 0.04 }
const BROW = { c: [0.066, 0.042, 0] as V3, r: [0.03, 0.019, 0.07] as V3, k: 0.03 }
const MUZZLE = { c: [0.08, -0.047, 0] as V3, r: [0.054, 0.04, 0.05] as V3, k: 0.035 }
const NOSE_PAD = { c: [0.124, -0.021, 0] as V3, r: [0.011, 0.015, 0.025] as V3, k: 0.012 }
const CHIN = { c: [0.078, -0.088, 0] as V3, r: [0.038, 0.024, 0.04] as V3, k: 0.025 }
const CHEEK = { c: [-0.005, -0.045, 0.066] as V3, r: [0.058, 0.058, 0.045] as V3, k: 0.05 }
const THROAT = { c: [0.005, -0.088, 0] as V3, r: [0.05, 0.036, 0.064] as V3, k: 0.05 }
const EAR = { c: [-0.022, -0.005, 0.099] as V3, r: [0.022, 0.027, 0.012] as V3, k: 0.01 }
/** the muzzle's parts stretched along x by the shape's `muzzle` about the face (x = 0.03) */
const stretch = (c: V3, r: V3, m: number): [V3, V3] => [[0.03 + (c[0] - 0.03) * m, c[1], c[2]], [r[0] * (0.4 + 0.6 * m), r[1], r[2]]]
/** the dark mask (painting only, head-local): a lobe round each eye, the bridge and the upper muzzle blended by `k`,
 * reaching `pad` past them */
const MASK = {
  eye: { c: [0.055, 0.014, 0.048] as V3, r: [0.06, 0.066, 0.066] as V3 },
  bridge: { c: [0.09, 0.012, 0] as V3, r: [0.045, 0.066, 0.045] as V3 },
  muzzle: { c: [0.095, -0.03, 0] as V3, r: [0.05, 0.036, 0.052] as V3 },
  k: 0.03,
  pad: 0.01,
}
/** the spectacles: bare skin out to this many eyeball radii from each eye's centre (round, from the eye's own distance) */
const SPEC_R = 1.5
/** the nose pad's paint: its ellipsoid a little bigger, so the whole pad is dark with a clean edge */
const NOSE_PAINT = 1.25
/** the cap's edge (head-local): above y + slope·x + side·z² + vee·|z| — down to the brow in the middle (a V head-on,
 * never straight across: that reads as a hat) and down the back of the head toward the nape */
const CAP = { y: 0.012, slope: 0.36, side: 1.1, vee: 0.16 }

// ── shape ───────────────────────────────────────────────────────────────────
/** the limbs' union blend with each other (tiny: no webs), and their blend onto the body */
const LIMB_UNION_K = 0.008
const LIMB_K = 0.05
/** the arms' blend onto the body: tight, so the thin upper arm hangs clear of the chest */
const ARM_K = 0.03
/** the tail's blend onto the rump */
const TAIL_K = 0.05
/** soles and knuckles cut flat on the ground, the edge just rounded */
const SOLE_K = 0.01

const flat = (p: Part): Part => ({ ...p, dist: (x, y, z) => -smin(-p.dist(x, y, z), y, SOLE_K) })

interface Parts {
  body: Part[]
  head: Part[]
  limbs: Part[]
  tail: Part
  all: Part[]
  /** the painting-only face mask parts */
  mask: Part[]
  /** the nose pad's paint */
  nosePaint: Part
  /** the muzzle's and chin's parts (the pale lips follow them) */
  lips: Part[]
}

/** the tail's radius at s along it (0 at the root): thick at the root, tapering, a rounded tip */
function tailRadius(shape: MonoShape, s: number) {
  const [r0, r1, r2] = shape.tail.r
  const u = s / shape.tail.len
  return u < 0.33 ? r0 + (r1 - r0) * smooth(0, 0.33, u) : r1 + (r2 - r1) * smooth(0.33, 1, u)
}

function monoParts(shape: MonoShape, H: HeadFrame): Parts {
  const body: Part[] = []
  body.push(ellipsoid('pelvis', shape.pelvis.c, shape.pelvis.r, 0))
  body.push(tube('back', shape.back.pts, shape.back.r, 0.08))
  body.push(ellipsoid('chest', shape.chest.c, shape.chest.r, 0.08))
  body.push(tube('neck', [shape.neck.a, shape.neck.b], shape.neck.r, 0.06))

  // the tail, straight up from the rump (13 points, 12 bones' worth), the tip rounded
  const T = shape.tail
  const tpts: V3[] = []
  const trs: number[] = []
  for (let i = 0; i <= TAIL_N; i++) {
    const s = (T.len * i) / TAIL_N
    tpts.push([T.root[0], T.root[1] + s, T.root[2]])
    trs.push(tailRadius(shape, s))
  }
  const tail = tube('tail', tpts, trs, TAIL_K)

  const head: Part[] = []
  const hr = (r: V3): V3 => mul(r, H.k)
  const m = shape.muzzle
  head.push(ellipsoid('cranium', H.hat(CRANIUM.c), hr(CRANIUM.r), CRANIUM.k, H.axes))
  head.push(ellipsoid('lowface', H.hat(LOWFACE.c), hr(LOWFACE.r), LOWFACE.k, H.axes))
  head.push(ellipsoid('brow', H.hat(BROW.c), hr(BROW.r), BROW.k, H.axes))
  const [mc, mr] = stretch(MUZZLE.c, MUZZLE.r, m)
  const muzzle = ellipsoid('muzzle', H.hat(mc), hr(mr), MUZZLE.k, H.axes)
  head.push(muzzle)
  const [nc] = stretch(NOSE_PAD.c, NOSE_PAD.r, m)
  head.push(ellipsoid('nosePad', H.hat(nc), hr(NOSE_PAD.r), NOSE_PAD.k, H.axes))
  const [cc, cr] = stretch(CHIN.c, CHIN.r, m)
  const chin = ellipsoid('chin', H.hat(cc), hr(cr), CHIN.k, H.axes)
  head.push(chin)
  for (const s of [1, -1]) head.push(ellipsoid('cheek', H.hat(side(CHEEK.c, s)), hr(CHEEK.r), CHEEK.k, H.axes))
  head.push(ellipsoid('throat', H.hat(THROAT.c), hr(THROAT.r), THROAT.k, H.axes))
  for (const s of [1, -1]) head.push(ellipsoid('ear', H.hat(side(EAR.c, s)), hr(EAR.r), EAR.k, H.axes))

  const limbs: Part[] = []
  for (const s of [1, -1] as const) {
    const L = s > 0 ? 'L' : 'R'
    const arm = shape.arm.map((p) => side(p, s)) as [V3, V3, V3]
    limbs.push(tube(`arm${L}`, arm, shape.armR, 0))
    // the hooked hand: the palm down and forward to the knuckles on the ground, the fingers curled back under
    const hd = shape.hand
    limbs.push(flat({ ...tube(`hand${L}`, [arm[2], side(hd.knuckle, s), side(hd.tip, s)], hd.r, 0), k: 0.012 }))
    const leg = shape.leg.map((p) => side(p, s)) as [V3, V3, V3]
    limbs.push(tube(`leg${L}`, leg, shape.legR, 0))
    const ft = shape.foot
    limbs.push(flat({ ...tube(`foot${L}`, [leg[2], side(ft.ball, s), side(ft.toe, s)], ft.r, 0), k: 0.012 }))
  }
  const mask: Part[] = [
    ellipsoid('mask', H.hat(MASK.bridge.c), hr(MASK.bridge.r), 0, H.axes),
    ...[1, -1].map((s) => ellipsoid('mask', H.hat(side(MASK.eye.c, s)), hr(MASK.eye.r), MASK.k, H.axes)),
    ellipsoid('mask', H.hat(stretch(MASK.muzzle.c, MASK.muzzle.r, m)[0]), hr(stretch(MASK.muzzle.c, MASK.muzzle.r, m)[1]), MASK.k, H.axes),
  ]
  const nosePaint = ellipsoid('nose', H.hat(nc), hr(mul(NOSE_PAD.r, NOSE_PAINT)), 0, H.axes)
  return { body, head, limbs, tail, all: [...body, tail, ...head, ...limbs], mask, nosePaint, lips: [muzzle, chin] }
}

/** which limb a part belongs to: 'A' + side for an arm and its hand, 'L' + side for a leg and its foot */
const ARM_PART = /^(arm|hand)/
const LEG_PART = /^(leg|foot)/
const HAND_PART = /^(hand|foot)/
const limbKey = (name: string) => (ARM_PART.test(name) ? 'A' : 'L') + name.slice(-1)

/** The plain field: the body, the tail and the head blended in order, the limbs unioned with a tiny blend, then blended on. */
function monoField(P: Parts): Field {
  const b0 = fieldOf([...P.body, P.tail, ...P.head])
  const groups = new Map<string, Part[]>()
  for (const p of P.limbs) {
    const key = limbKey(p.name)
    groups.set(key, [...(groups.get(key) ?? []), p])
  }
  const limbFields = [...groups.entries()].map(([key, list]) => {
    const f = fieldOf(list)
    let c: V3 = [0, 0, 0]
    for (const p of list) c = add(c, p.bc, 1 / list.length)
    const r = Math.max(...list.map((p) => dist3(...p.bc, c) + p.br))
    return { f, c, r, arm: key.startsWith('A') }
  })
  return (x, y, z) => {
    const b = b0(x, y, z)
    let l = Infinity
    let a = Infinity
    for (const g of limbFields) {
      if (dist3(x, y, z, g.c) - g.r > Math.min(g.arm ? a : l, b + LIMB_K)) continue
      if (g.arm) a = smin(a, g.f(x, y, z), LIMB_UNION_K)
      else l = smin(l, g.f(x, y, z), LIMB_UNION_K)
    }
    return smin(smin(b, l, LIMB_K), a, ARM_K)
  }
}

// ── paint ───────────────────────────────────────────────────────────────────
const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/**
 * The tile row a region cell's centre stands for: side-plane rows are TILE_H tall from y = 0, and each row's centre
 * looks up the region cell it falls in (VOX from the grid's min at y = −0.04), so a band painted by rows is whole
 * rows, clean all round.
 */
function rowAt(y: number) {
  const a = y - VOX / 2
  const r = Math.ceil(a / TILE_H - 0.5)
  return (r + 0.5) * TILE_H < a + VOX ? r : Math.round(y / TILE_H - 0.5)
}
/** the cuffs: bare hands below row `from`, then the palette's bands, two rows each (wrists and ankles alike) */
const CUFF_ROW = 4
/** the forearm and shin (the darker limbs) from this far before the elbow and knee */
const LIMB_FROM = 0.03
/** the pale underside: where the body's surface faces down more than this (the chest, the belly) */
const UNDER = -0.5

function painter(shape: MonoShape, H: HeadFrame, P: Parts, pal: MonoPalette, field: Field, eyes: EyeSpec[]) {
  const mask = fieldOf(P.mask)
  const nose = P.nosePaint
  const lips = P.lips
  const eyeR = 0.058 * shape.eye.scale
  const T = shape.tail
  const tailTop = T.root[1] + T.len
  // the tail rings' first rows, on the tail's own length
  const ringRows = pal.rings.at.map((f) => Math.round((T.root[1] + f * T.len) / TILE_H))
  const altRow = pal.alternate ? Math.round((T.root[1] + pal.alternate.from * T.len) / TILE_H) : 0
  const arms = [1, -1].map((s) => {
    const [, E, W] = shape.arm.map((p) => side(p, s)) as [V3, V3, V3]
    return { E, fore: norm(sub(W, E)) }
  })
  const legs = [1, -1].map((s) => {
    const [Hp, K, A] = shape.leg.map((p) => side(p, s)) as [V3, V3, V3]
    return { Hp, K, low: norm(sub(A, K)) }
  })
  const cuff = (y: number): Region | null => {
    const r = rowAt(y) - CUFF_ROW
    if (r < 0) return 'hand'
    const i = Math.floor(r / 2)
    return i < pal.cuffs.length ? pal.cuffs[i]! : null
  }
  /** Band layout. `jit` is ±half a tile per region cell, so every free boundary steps. */
  return (name: string, _info: PartInfo, jit: number, p: V3): Region => {
    const [x, y, z] = p
    if (HAND_PART.test(name)) return 'hand'
    if (ARM_PART.test(name)) {
      const c = cuff(y)
      if (c) return c
      const A = arms[z > 0 ? 0 : 1]!
      return dot(sub(p, A.E), A.fore) > -LIMB_FROM ? 'limbs' : 'body'
    }
    if (LEG_PART.test(name)) {
      const c = cuff(y)
      if (c) return c
      const L = legs[z > 0 ? 0 : 1]!
      if (dot(sub(p, L.K), L.low) > -LIMB_FROM) return 'limbs'
      // the inner thigh pale
      return Math.abs(z) + jit * 0.3 < Math.abs(L.Hp[2]) - 0.015 && y < L.Hp[1] ? 'ruff' : 'body'
    }
    if (name === 'tail') {
      const s = y - T.root[1]
      const r = rowAt(y)
      // the bare friction pad: the underside (−x, back in the rest pose) of the last third
      if (s > T.len * 0.64 && x - T.root[0] < -0.35 * tailRadius(shape, s)) return 'pad'
      if (y > tailTop - 0.02) return 'body'
      for (const r0 of ringRows) {
        const i = Math.floor((r - r0) / 2)
        if (r >= r0 && i < pal.rings.bands.length) return pal.rings.bands[i]!
      }
      if (pal.alternate && r >= altRow) {
        const i = Math.floor((r - altRow) / 2)
        if (i % 2 === 0) return pal.alternate.bands[(i / 2) % pal.alternate.bands.length]!
      }
      return 'body'
    }
    const l = H.hlocal(p)
    if (name === 'ear') return 'face'
    if (name === 'cranium' || name === 'lowface' || name === 'brow' || name === 'muzzle' || name === 'nosePad' || name === 'chin' || name === 'cheek' || name === 'throat') {
      if (nose.dist(...p) < 0.005 && l[1] < NOSE_PAD.c[1] + NOSE_PAD.r[1] * 1.1) return 'nose'
      // the spectacles: round each eye by its own distance (never cut by planes: those read as a band head-on)
      if (l[0] > 0.02 && eyes.some((e) => dist3(x, y, z, e.p) + jit * 0.25 < eyeR * SPEC_R)) return 'spec'
      // the pale lips and chin: the muzzle's and chin's own lobes, under the nose pad
      if (l[1] < NOSE_PAD.c[1] - NOSE_PAD.r[1] && l[0] > 0.035 && lips.some((q) => q.dist(...p) < 0.01)) return 'muzzle'
      // the dark mask: round the spectacles, the bridge, the upper muzzle
      if (l[1] < BROW.c[1] + 0.022 && mask(...p) + jit * 0.15 < MASK.pad * H.k) return 'face'
      // (the brow roll over the eyes in the mask's colour: a rim in the cap's reads as a visor)
      if (name === 'brow' && Math.abs(l[2]) < 0.05 && l[0] > 0.05) return 'face'
      const capAt = l[1] + jit * 0.3 - (CAP.y + CAP.slope * l[0] + CAP.side * l[2] * l[2] + CAP.vee * Math.abs(l[2]))
      if (capAt > 0) return 'cap'
      // the ruff: the cheeks, the jaw and the throat round the face
      if (l[0] > -0.045 || l[1] < -0.05) return 'ruff'
      return 'body'
    }
    // the torso and neck: pale underneath (the chest, the belly, the throat)
    const n = gradient(field, x, y, z)
    if (name === 'neck') return n[1] + jit * 2 < -0.2 && x > shape.neck.a[0] ? 'ruff' : 'body'
    if (n[1] + jit * 2 < UNDER && x > shape.pelvis.c[0] + 0.05) return 'ruff'
    // the chest's front, below the throat
    if (name === 'chest' && n[0] + jit * 2 > 0.55 && n[1] < 0.1) return 'ruff'
    return 'body'
  }
}

function paint(parts: Part[], min: V3, dims: V3, regionOf: ReturnType<typeof painter>): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        let best = VOX * 3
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
/** root · chest (about the waist) · neck · head · jaw · per arm shoulder, elbow, hand · per leg hip, knee, foot · the
 * tail's chain (12, root to tip) */
export const BONES = [
  'root',
  'chest',
  'neck',
  'head',
  'jaw',
  'shL',
  'elL',
  'haL',
  'shR',
  'elR',
  'haR',
  'hipL',
  'kneeL',
  'footL',
  'hipR',
  'kneeR',
  'footR',
  ...Array.from({ length: TAIL_N }, (_, i) => `tail${i}`),
] as const
export const CHEST_BONE = 1
export const NECK_BONE = 2
export const HEAD_BONE = 3
export const JAW_BONE = 4
/** [shoulder, elbow, hand] bone per arm, [hip, knee, foot] per leg; index 0 = left */
export const ARM_BONES: [number, number, number][] = [
  [5, 6, 7],
  [8, 9, 10],
]
export const LEG_BONES: [number, number, number][] = [
  [11, 12, 13],
  [14, 15, 16],
]
export const TAIL_BONE = 17
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 3, 1, 5, 6, 1, 8, 9, 0, 11, 12, 0, 14, 15, ...Array.from({ length: TAIL_N }, (_, i) => (i === 0 ? 0 : TAIL_BONE + i - 1))]
/** the chest bone pivots about the waist */
const CHEST_PIVOT = (shape: MonoShape): V3 => [shape.back.pts[1][0], shape.back.pts[1][1] - 0.04, 0]
/** the body's share of the chest bone rises across these x (from the waist's; the rest is the root's: the pelvis) */
const CHEST_RAMP: [number, number] = [-0.14, 0.08]

/** The mouth: a slab cut right through the muzzle in front of its corners (see face). Head-local. */
const MOUTH_Y = -0.058
/**
 * The slab: its half-height in mesher cells (at least 1.5, or the lips fuse into a curtain: the vaca's SLIT_CELLS), its
 * back edge (head-local x) at `back` in the middle, curving forward by `round` at |z| = `zc` (seen from above it is the
 * U the lips make round the muzzle; its corners are where that curve leaves the surface), its edges rounded by `k`.
 */
const SLIT = { cells: 1.6, back: 0.078, round: 0.034, zc: 0.045, k: 0.006 }
/** the jaw's hinge (head-local): partway along the mouth, a little above the slab, so the front opens in an O and the
 * corners stay shut */
const JAW_HINGE: V3 = [SLIT.back - 0.008, MOUTH_Y + 0.02, 0]
/** the jaw's share of the head's weight: a step across the slab's mid-plane (half-width `ramp` in front of the corners,
 * `rampBack` behind them, where the cheek stretches), fading out behind the corners over `fade` (head-local) */
const JAW = { ramp: 0.003, rampBack: 0.025, fade: [0.02, 0.045] as [number, number] }
/** how far the jaw slides forward per radian it opens (mono units) */
const JAW_SLIDE = 0.03

export interface Pivots {
  pivot: V3[]
  /** the jaw bone's rest offset from the head's pivot, slid up by the slab's whole gap so the lips press shut */
  jawRest: V3
  /** each hand's grip (rest, [left, right]): where a held fruit's centre sits, in front of the hooked fingers */
  grip: [V3, V3]
  /** the mouth's front middle, and a point further forward along the face (rest) */
  mouth: V3
  mouthFwd: V3
  /** the tail's rest curl (the shape's) and its bone length */
  curl: number[]
  tailSeg: number
  /** the tail tip's radius (the hang's branch fits inside the wrap) */
  tailTipR: number
  /** the fruit's radius and where it lies on the ground for the eat clip */
  fruit: { at: V3; r: number }
}

export function monoPivots(shape: MonoShape): Pivots {
  const H = headFrame(shape)
  const pivot: V3[] = [[0, 0, 0], CHEST_PIVOT(shape), [shape.neck.a[0] + 0.03, shape.neck.a[1], 0], H.hat([-0.06, -0.02, 0]), H.hat(JAW_HINGE)]
  for (const s of [1, -1]) pivot.push(...shape.arm.map((p) => side(p, s)))
  for (const s of [1, -1]) pivot.push(...shape.leg.map((p) => side(p, s)))
  const seg = shape.tail.len / TAIL_N
  for (let i = 0; i < TAIL_N; i++) pivot.push([shape.tail.root[0], shape.tail.root[1] + seg * i, shape.tail.root[2]])
  const h = (SLIT.cells * MESH_H) / H.k
  const jawRest = add(sub(pivot[JAW_BONE]!, pivot[HEAD_BONE]!), H.hdir([0, 1, 0]), 2 * h * H.k * 0.92)
  const r = 0.034 * (shape.hand.r[1] / 0.029)
  const grip = [1, -1].map((s) => side(add(shape.hand.knuckle, [0.03, r * 0.75, -0.004]), s)) as [V3, V3]
  const kn = shape.hand.knuckle
  return {
    pivot,
    jawRest,
    grip,
    // (the muzzle's front, stretched with it: see stretch)
    mouth: H.hat([0.05 + 0.083 * shape.muzzle, MOUTH_Y, 0]),
    mouthFwd: H.hat([0.3, MOUTH_Y, 0]),
    curl: shape.curl,
    tailSeg: seg,
    tailTipR: shape.tail.r[2],
    fruit: { at: [kn[0] + 0.14, r, -kn[2] - 0.06], r },
  }
}

/** skinning groups: body (shared by root and chest), neck, head, then each limb, then the tail */
const GROUPS = 8
const TAIL_GROUP = 7
const BODY_NAMES = new Set(['pelvis', 'back', 'chest'])
const groupOf = (name: string): number => {
  if (BODY_NAMES.has(name)) return 0
  if (name === 'neck') return 1
  if (name === 'tail') return TAIL_GROUP
  const left = name.endsWith('L')
  if (ARM_PART.test(name)) return left ? 3 : 4
  if (LEG_PART.test(name)) return left ? 5 : 6
  return 2
}
/** how quickly a vertex's weight falls off with its distance to a group, past the nearest one */
const SKIN_TAU = 0.025
/** the tail's bones hand over across this much either side of each joint (mono units) */
const TAIL_BLEND = 0.035

/** Bone weights (all 29) for a rest-pose point; `jawShare` is how much of the head's weight the jaw takes there. */
function skinner(shape: MonoShape, parts: Part[], jawShare: (p: V3) => number) {
  const d = new Float64Array(GROUPS)
  const e = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const groups = parts.map((q) => groupOf(q.name))
  const arm = [1, -1].map((s) => {
    const [, E, W] = shape.arm.map((p) => side(p, s)) as [V3, V3, V3]
    return { E, W, fore: norm(sub(W, E)) }
  })
  const leg = [1, -1].map((s) => {
    const [, K, A] = shape.leg.map((p) => side(p, s)) as [V3, V3, V3]
    return { K, A, low: norm(sub(A, K)) }
  })
  const seg = shape.tail.len / TAIL_N
  const root = shape.tail.root
  return (p: V3): Float64Array => {
    d.fill(Infinity)
    parts.forEach((q, i) => {
      const g = groups[i]!
      if (dist3(...p, q.bc) - q.br > d[g]!) return
      d[g] = Math.min(d[g]!, q.dist(...p))
    })
    // only the nearest limb counts (no webs between limbs)
    let limb = 3
    for (let g = 4; g < 7; g++) if (d[g]! < d[limb]!) limb = g
    for (let g = 3; g < 7; g++) if (g !== limb) d[g] = Infinity
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    w.fill(0)
    const chest = smooth(CHEST_RAMP[0], CHEST_RAMP[1], p[0])
    w[0] = (e[0]! / sum) * (1 - chest)
    w[CHEST_BONE] = (e[0]! / sum) * chest
    w[NECK_BONE] = e[1]! / sum
    w[HEAD_BONE] = e[2]! / sum
    for (let i = 0; i < 2; i++) {
      const a = e[3 + i]! / sum
      if (a > 0) {
        const A = arm[i]!
        const fore = smooth(-0.04, 0.04, dot(sub(p, A.E), A.fore))
        const hand = smooth(-0.03, 0.02, dot(sub(p, A.W), A.fore))
        const [sh, el, ha] = ARM_BONES[i]!
        w[sh] = a * (1 - fore)
        w[el] = a * fore * (1 - hand)
        w[ha] = a * fore * hand
      }
      const l = e[5 + i]! / sum
      if (l > 0) {
        const L = leg[i]!
        const low = smooth(-0.04, 0.04, dot(sub(p, L.K), L.low))
        const foot = smooth(-0.03, 0.02, dot(sub(p, L.A), L.low))
        const [hip, knee, ft] = LEG_BONES[i]!
        w[hip] = l * (1 - low)
        w[knee] = l * low * (1 - foot)
        w[ft] = l * low * foot
      }
    }
    // the tail: split along its own length between the chain's bones; its first stretch stays the root's
    const t = e[TAIL_GROUP]! / sum
    if (t > 1e-5) {
      const s = p[1] - root[1]
      let prev = 1
      for (let i = 0; i < TAIL_N; i++) {
        const next = i + 1 < TAIL_N ? smooth(seg * (i + 1) - TAIL_BLEND, seg * (i + 1) + TAIL_BLEND, s) : 0
        w[TAIL_BONE + i] = t * (prev - next)
        prev = next
      }
      const own = smooth(-0.02, 0.06, s)
      w[0] = w[0]! + w[TAIL_BONE]! * (1 - own)
      w[TAIL_BONE] = w[TAIL_BONE]! * own
    }
    // the jaw: whatever of the head lies under the mouth's slab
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

// ── face ────────────────────────────────────────────────────────────────────
/** how deep the eye sits in its socket (× eye scale) and the socket's crater (the vaca's: the rim just proud of it) */
const EYE_SINK = 0.04
/** how much of the face's upward tilt the eye keeps */
const EYE_LEVEL = 0.2
const SOCKET = { out: -0.0045, r: 0.0588, k: 0.009 }
/** the mouth's ink line (tileMaterial's `line`: the amount added to the distance from it; more negative = wider) */
const MOUTH_LINE = { mid: -0.0065, corner: -0.003 }
/** the upper lip's bead (the pout): its radius (head-local), just over the slab */
const LIP = 0.0095
/** the mouth's and nostrils' ink: a rose rim, then dark, then near black deepest (drawn flat by the stage) */
export const MOUTH_INK: Ink = [
  { below: 0.0028, color: [0x7a, 0x2c, 0x44] },
  { below: -0.003, color: [0x3a, 0x12, 0x20] },
  { below: -0.014, color: [0x16, 0x06, 0x0c] },
]
/** how fast the slab's walls darken going in from the lips (ink per unit depth under the plain surface) */
const SLIT_INK = 3.5
/** the nostrils: small commas on the flat nose pad's sides, set wide and opening sideways: the direction from the
 * pad's centre (head-local, z per side), the radii of the round head and of the tail sweeping down and back */
const NOSTRIL_AT: V3 = [0.3, -0.25, 0.92]
const NOSTRIL_HEAD: V3 = [0.0075, 0.007, 0.0075]
const NOSTRIL_TAIL: V3 = [0.0055, 0.005, 0.0055]
const NOSTRIL_CURL = { down: 0.8, at: 0.009 }
const NOSTRIL_SHADE = { dark: 0.45, depth: 0.01 }

/** Eyes, nostrils and mouth, placed on the plain field `f`; `carve` cuts them in, the rest colour and skin them. */
function face(shape: MonoShape, H: HeadFrame, f: Field) {
  const S = shape.eye.scale
  const eyes: EyeSpec[] = [1, -1].map((s) => {
    const d = shape.eye.dir
    const hit = hitSurface(f, H.hat([0, shape.eye.y, 0]), H.hdir([d[0], d[1], d[2] * s]))
    // forward and a little out, level: the primate's eyes look ahead, both seen from the front
    const [a0, a1] = H.axes
    const n = norm(add(add(mul(a0, dot(hit.n, a0)), a1, dot(hit.n, a1) * EYE_LEVEL), [0, 0, 1], hit.n[2]))
    return { p: add(hit.p, n, -EYE_SINK * S), n, up: [0, 1, 0], fwd: H.hdir([1, 0, 0]) }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET.out) * S), r: SOCKET.r * S }))

  // nostrils: on the pad's sides, each tail sweeping down and back (opening sideways, a New World monkey's)
  const up = H.hdir([0, 1, 0])
  const [nc] = stretch(NOSE_PAD.c, NOSE_PAD.r, shape.muzzle)
  const nostrils: Part[] = []
  for (const s of [1, -1]) {
    const { p, n } = hitSurface(f, H.hat(nc), H.hdir(norm([NOSTRIL_AT[0], NOSTRIL_AT[1], NOSTRIL_AT[2] * s])))
    const along = norm(tangent(add(mul(up, -NOSTRIL_CURL.down), H.hdir([-1, 0, 0])), n))
    const across = cross(n, along)
    nostrils.push(ellipsoid('nostril', add(p, n, 0.003), mul(NOSTRIL_HEAD, H.k), 0, [along, across, n]))
    nostrils.push(ellipsoid('nostril', add(add(p, along, NOSTRIL_CURL.at * H.k), n, 0.002), mul(NOSTRIL_TAIL, H.k), 0, [along, across, n]))
  }

  // the slab: head-local, half-height h (in mono units, at least SLIT.cells mesher cells)
  const h = SLIT.cells * MESH_H
  const back0 = 0.03 + (SLIT.back - 0.03) * shape.muzzle
  const backAt = (z: number) => back0 + SLIT.round * (z / SLIT.zc) ** 2
  const slit = (p: V3) => {
    const l = H.hlocal(p)
    if (l[0] < back0 - 0.04 || Math.abs(l[1] - MOUTH_Y) > 0.06) return 1
    const dy = Math.abs(l[1] - MOUTH_Y) * H.k - h
    const behind = (backAt(l[2]) - l[0]) * H.k
    return -smin(-dy, -behind, SLIT.k)
  }
  // the mouth line: where the slab's top leaves the plain surface (the upper lip's edge), by rays across the muzzle at
  // that height, kept in front of the corners, smoothed and snapped back
  const top = MOUTH_Y + h / H.k
  const rough: V3[] = []
  for (let i = 0; i <= 40; i++) {
    const th = -1.45 + (2.9 * i) / 40
    const { p } = hitSurface(f, H.hat([back0 - 0.03, top, 0]), H.hdir([Math.cos(th), 0, Math.sin(th)]), 0.4)
    const l = H.hlocal(p)
    if (l[0] > backAt(l[2]) + 0.003) rough.push(p)
  }
  const snap = (p: V3): V3 => {
    let q = p
    for (let it = 0; it < 6; it++) q = add(q, gradient(f, ...q), -f(...q))
    return q
  }
  let line = rough
  for (let pass = 0; pass < 4; pass++)
    line = line.map((p, i) => (i === 0 || i === line.length - 1 ? p : snap(add(mul(p, 0.5), add(line[i - 1]!, line[i + 1]!), 0.25))))
  const normals = line.map((p) => gradient(f, ...p))
  // the upper lip's bead (the pout), just over the line, sunk half in
  const bead: V3[] = line.map((p, i) => add(add(p, norm(tangent(up, normals[i]!)), LIP * 0.8 * H.k), normals[i]!, -LIP * 0.4 * H.k))
  const lip = tube('lip', bead, bead.map((_, i) => LIP * H.k * (0.55 + 0.45 * Math.sin((Math.PI * i) / (bead.length - 1)))), 0)
  const mouthC: V3 = mul(
    line.reduce((a, q) => add(a, q), [0, 0, 0] as V3),
    1 / Math.max(1, line.length),
  )
  const mouthR = Math.max(...line.map((q) => Math.hypot(...sub(q, mouthC)))) + 0.03

  /** how much of the head's weight at p the jaw takes: all of it under the slab's mid-plane in front of the corners */
  const jawShare = (p: V3) => {
    const l = H.hlocal(p)
    const back = backAt(l[2])
    const ramp = JAW.ramp + (JAW.rampBack - JAW.ramp) * (1 - smooth(back - 0.02, back + 0.006, l[0]))
    return smooth(-ramp, ramp, MOUTH_Y - l[1]) * smooth(back0 - JAW.fade[1], back0 - JAW.fade[0], l[0] - (back - back0))
  }
  /** The mouth's ink line at p (tileMaterial's `line`): the offset to the nearest point of the line along the surface,
   * and its width there (fine at the corners). */
  const lineAt = (p: V3): [number, number, number, number] => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return [0.1, 0, 0, 0]
    let best: [number, number, number, number] = [0.1, 0, 0, 0]
    let bd = Infinity
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i]!
      const ab = sub(line[i + 1]!, a)
      const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
      const off = sub(add(a, ab, k), p)
      const dd = dot(off, off)
      if (dd >= bd) continue
      bd = dd
      const n = norm(add(mul(normals[i]!, 1 - k), normals[i + 1]!, k))
      const t = tangent(off, n)
      const u = Math.abs((i + k) / (line.length - 1) - 0.5) * 2
      best = [t[0], t[1], t[2], MOUTH_LINE.mid + (MOUTH_LINE.corner - MOUTH_LINE.mid) * smooth(0.6, 1, u)]
    }
    return best
  }

  const near = (g: Part, p: V3, m: number) => dist3(...p, g.bc) - g.br < m
  const nearest = (list: Part[], p: V3, m: number) => {
    let d = 1
    for (const g of list) if (near(g, p, m)) d = Math.min(d, g.dist(...p))
    return d
  }
  /** the face carved into a field: sockets, the lip bead (added), the slab, the nostrils */
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      const p: V3 = [x, y, z]
      let d = base(x, y, z)
      for (const s of sockets) if (dist3(x, y, z, s.c) < s.r + 0.03) d = -smin(-d, dist3(x, y, z, s.c) - s.r, SOCKET.k)
      if (near(lip, p, 0.02)) d = smin(d, lip.dist(x, y, z), 0.008)
      if (dist3(x, y, z, mouthC) < mouthR + 0.06) d = -smin(-d, slit(p), 0.005)
      for (const o of nostrils) if (near(o, p, 0.02)) d = -smin(-d, o.dist(x, y, z), 0.006)
      return d
    }
  /** the nostrils' ink (past a little depth) and the slab's walls (rose at the lips, dark deeper in) */
  const inkAt = (p: V3) => {
    const depth = Math.max(0, -f(...p))
    const o = nearest(nostrils, p, 0.02)
    const nose = o < 0.04 ? o + 0.0028 - 4 * depth : 1
    return slit(p) < 0.008 ? Math.min(nose, 0.004 - SLIT_INK * depth) : nose
  }
  const shadeAt = (p: V3) => {
    if (nearest(nostrils, p, 0.02) > 0.008) return 1
    const k = Math.min(1, Math.max(0, -f(...p) / NOSTRIL_SHADE.depth))
    return 1 - NOSTRIL_SHADE.dark * k * k * (3 - 2 * k)
  }
  const inMouth = (p: V3) => slit(p) < 0.01 || Math.hypot(...sub(p, mouthC)) < mouthR
  const nosePoint = hitSurface(f, H.hat(nc), H.hdir([1, 0, 0])).p
  return { eyes, nosePoint, carve, inkAt, lineAt, shadeAt, jawShare, inMouth }
}

// ── flaps and cards ─────────────────────────────────────────────────────────
/** the share of sampled flaps kept per bone (BONES order): the rump and back, the chest's top, the crown and ruff, the
 * shoulders and thighs a few, the tail's bones; none on the face, the jaw, the forearms, hands, shins or feet */
const FLAP_KEEP = [0.12, 0.12, 0.06, 0.16, 0, 0.08, 0, 0, 0.08, 0, 0, 0.06, 0, 0, 0.06, 0, 0, ...Array.from({ length: TAIL_N }, () => 0.12)]
/** only where one bone holds this much of the skin (a flap riding one bone floats off skin shared with another) */
const FLAP_SOLE = 0.95
const FLAP_OK: Region[] = ['body', 'cap', 'ruff']

function bodyFlaps(
  shape: MonoShape,
  pal: MonoPalette,
  H: HeadFrame,
  body: THREE.BufferGeometry,
  tiles: Tiles,
  s: OutlineFlapSettings,
  weights: (p: V3) => Float64Array,
  avoid: { p: V3; r: number }[],
  inMouth: (p: V3) => boolean,
): Flap[][] {
  const root = shape.tail.root
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (avoid.some((a) => dist3(...p, a.p) < a.r) || inMouth(p)) return null
      const r = regionAt(tiles, p)
      if (!FLAP_OK.includes(r)) return null
      const w = weights(p)
      const b = dominant(w)
      if (w[b]! < FLAP_SOLE) return null
      if (b >= TAIL_BONE) {
        // the tail's upper side only (+x in the rest pose, the outside of its curl)
        if (p[0] - root[0] < 0.2 * tailRadius(shape, p[1] - root[1])) return null
      } else if (b === HEAD_BONE) {
        // the crown and the cheek ruff, not the face
        const l = H.hlocal(p)
        if (!(r === 'cap' || (r === 'ruff' && Math.abs(l[2]) > 0.06 && l[0] < 0.06))) return null
      } else if (r === 'ruff') return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? pal.colors[r] : null
    },
    (p) => {
      const b = dominant(weights(p))
      // along the tail toward its tip; elsewhere the fur lies back
      return b >= TAIL_BONE ? [0, 1, 0] : b === HEAD_BONE ? norm([-1, -0.6, 0]) : norm([-1, -0.35, 0])
    },
    19,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const b = dominant(weights(f.p))
    if (b >= TAIL_BONE) {
      // small and close along the thin tail
      f.scale *= 0.75
      f.lift *= 0.7
    } else if (f.n[1] > 0.6) {
      // the tops: small and nearly flat, so the outline stays smooth
      f.scale *= 0.7
      f.lift *= 0.5
    }
    out[b]!.push(f)
  }
  return out
}

/** The optional crest (the 'mohawk', mexico-quintanaroo.jpg): a low ridge sculpted along the crown's middle (head-local
 * x from `from` to `to`, sunk `sink` of its radius into the skull) and paper cards standing up and swept forward from
 * it, clear of the brow and the eyes. */
const CREST = { n: 13, from: -0.07, to: 0.05, spread: 0.022, ridge: [0.014, 0.02, 0.013] as V3, sink: 0.35 }

/** the ridge's spine: points on the crown's middle, a little sunk into it */
function crestSpine(H: HeadFrame, f: Field): V3[] {
  return [CREST.from - 0.012, (CREST.from + CREST.to) / 2 - 0.01, CREST.to + 0.008].map((x, i) => {
    const { p, n } = hitSurface(f, H.hat([x, 0.2, 0]), H.hdir([0.1, -1, 0]))
    return add(p, n, -CREST.sink * CREST.ridge[i]! * H.k)
  })
}

/** the ridge, meshed on its own (the part that shows, above the skull), with the cap's colour in tile-sized patches of
 * value jitter, so it reads as paper next to the head's tiles */
function crestRidge(H: HeadFrame, f: Field, pal: MonoPalette): THREE.BufferGeometry {
  const spine = crestSpine(H, f)
  const ridge = tube('crest', spine, CREST.ridge.map((r) => r * H.k), 0)
  const rf = fieldOf([ridge])
  const pad = 0.02
  const geo = surfaceNets(
    (x, y, z) => Math.max(rf(x, y, z), -f(x, y, z) - 0.004),
    [ridge.bc[0] - ridge.br - pad, ridge.bc[1] - ridge.br - pad, ridge.bc[2] - ridge.br - pad],
    [ridge.bc[0] + ridge.br + pad, ridge.bc[1] + ridge.br + pad, ridge.bc[2] + ridge.br + pad],
    MESH_H * 0.6,
  )
  const pos = geo.attributes.position as THREE.BufferAttribute
  const col = new Float32Array(pos.count * 3)
  // (vertex colours are linear: the palette's sRGB converted)
  const c = new THREE.Color().setRGB(pal.colors.cap[0] / 255, pal.colors.cap[1] / 255, pal.colors.cap[2] / 255, THREE.SRGBColorSpace)
  for (let i = 0; i < pos.count; i++) {
    const l = H.hlocal([pos.getX(i), pos.getY(i), pos.getZ(i)])
    const k = 0.85 + 0.3 * hash(Math.floor(l[0] / (TILE_W / H.k)), Math.floor(l[2] / (TILE_H / H.k)), 0, 11)
    col.set([c.r * k, c.g * k, c.b * k], i * 3)
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return geo
}

/** the crest's cards, rooted in the ridge along the crown's middle, standing up and swept forward, coloured from the
 * palette's `crest` cycle */
function crestCards(H: HeadFrame, f: Field, pal: MonoPalette): Flap[] {
  const spine = crestSpine(H, f)
  const ridge = fieldOf([tube('crest', spine, CREST.ridge.map((r) => r * H.k), 0)])
  const g: Field = (x, y, z) => Math.min(f(x, y, z), ridge(x, y, z))
  const out: Flap[] = []
  for (let i = 0; i < CREST.n; i++) {
    const u = i / (CREST.n - 1)
    const x = CREST.from + (CREST.to - CREST.from) * u
    // two rows either side of the middle, and one down it, staggered
    const z = (i % 3 === 0 ? 0 : i % 3 === 1 ? 1 : -1) * CREST.spread
    const { p, n } = hitSurface(g, H.hat([x, 0.2, z * 0.6]), H.hdir([0, -1, -z * 2]))
    // tallest in the middle of the run, leaning forward
    const tall = 0.75 + 0.5 * Math.sin(Math.PI * (0.15 + 0.7 * u))
    out.push({
      p: add(p, n, -0.004),
      n,
      dir: norm(add(H.hdir([0.55, 1, 0]), [0, 0, z * 4])),
      lift: 1.15 + 0.1 * Math.sin(i * 2.1),
      color: pal.colors[pal.crest[i % pal.crest.length]!],
      scale: tall,
      tilt: (i % 2 ? 1 : -1) * 0.25,
    })
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Mono {
  variant: MonoVariant
  /** the whole body, skinned to BONES; it carries `ink`, `inkLine`, `shade` and `planeBias` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  /** silhouette flaps per bone */
  flaps: Flap[][]
  /** the optional crest: its cards and its ridge (plain colours), both riding the head, shown or hidden live */
  crest: { cards: Flap[]; ridge: THREE.BufferGeometry }
}

function bounds(parts: Part[], pad: number): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, p.bc[i]! - p.br - pad)
      max[i] = Math.max(max[i]!, p.bc[i]! + p.br + pad)
    }
  // nothing reaches below the ground
  min[1] = Math.max(min[1]!, -0.04)
  return { min, max }
}

/** the face's tiles lie on the forward plane (their rows run straight across the brow and muzzle head-on) */
const FACE_BIAS = 0.4

/** `simplify`: null keeps the mesher's full grid (?mesh=full). */
export function buildMono(variant: MonoVariant, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Mono {
  const shape = SHAPE
  const pal = PALETTES[variant] ?? PALETTES.AA
  const H = headFrame(shape)
  const P = monoParts(shape, H)
  const plain = monoField(P)
  const fc = face(shape, H, plain)
  const f = fc.carve(plain)
  const b = bounds(P.all, 0.03)
  const body = surfaceNets(f, b.min, b.max, MESH_H)
  const weights = skinner(shape, P.all, fc.jawShare)
  const pos = body.attributes.position as THREE.BufferAttribute
  const nrm = body.attributes.normal as THREE.BufferAttribute
  const fwd = H.hdir([1, 0, 0])
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const shade = new Float32Array(pos.count)
  const bias = new Float32Array(pos.count * 3)
  const lock = new Uint8Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    ink[i] = fc.inkAt(p)
    inkLine.set(fc.lineAt(p), i * 4)
    shade[i] = fc.shadeAt(p)
    const w = weights(p)
    const l = H.hlocal(p)
    // the face (in front of the cheeks, under the brow) keeps its tiles on the forward plane
    const facing = nrm.getX(i) * fwd[0] + nrm.getY(i) * fwd[1] + nrm.getZ(i) * fwd[2]
    bias[i * 3] =
      FACE_BIAS * (w[HEAD_BONE]! + w[JAW_BONE]!) * smooth(0.02, 0.07, l[0]) * (1 - smooth(0.03, 0.05, l[1])) * smooth(0, 0.01, P.nosePaint.dist(...p)) * smooth(0.6, 0.8, facing)
    const line = inkLine.subarray(i * 4, i * 4 + 3)
    lock[i] = ink[i]! < INK_KEEP || Math.hypot(line[0]!, line[1]!, line[2]!) < INK_KEEP ? 1 : 0
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  body.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  addSkin(body, weights)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const tiles = paint(P.all, b.min, dims, painter(shape, H, P, pal, plain, fc.eyes))
  const avoid = [...fc.eyes.map((e) => ({ p: e.p, r: 0.12 * shape.eye.scale })), { p: fc.nosePoint, r: 0.1 * H.k }]
  const flaps = bodyFlaps(shape, pal, H, body, tiles, flapSettings, weights, avoid, fc.inMouth)
  return {
    variant,
    body: simplify ? simplifyMesh(body, simplify, lock) : body,
    tiles,
    eyes: fc.eyes,
    flaps,
    crest: { cards: crestCards(H, plain, pal), ridge: crestRidge(H, plain, pal) },
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
/** one arm's bones: the shoulder's, the elbow's and the hand's rotations (Euler XYZ, rest-space axes) */
export interface ArmPose {
  sh: V3
  el: V3
  ha: V3
}
/** one leg: the hip (Euler XYZ; z + = forward), the knee's bend (+ = the foot back) and the foot's (+ = toes up) */
export interface LegPose {
  hip: V3
  knee: number
  foot: number
}
export interface MonoPose {
  /** whole-body bob (model units) and breath (a small swell of the chest) */
  bob: number
  breath: number
  /** the whole body's turn (Euler XYZ about the origin) and shift (the hang clip's) */
  root: V3
  lift: V3
  /** the chest about the waist (Euler XYZ: x a roll; y a turn; z the pitch, + = the front up) */
  chest: V3
  /** neck raise and head nod (rad, + = up), head turn (+ = toward the monkey's left) and roll */
  neck: number
  nod: number
  headYaw: number
  headRoll: number
  /** the jaw: open (rad, + = the lower lip drops) */
  jaw: number
  arm: [ArmPose, ArmPose]
  leg: [LegPose, LegPose]
  /** the tail's bones: the bend of each (about z, + = back toward its underside) and a sideways lean (about x) */
  tail: number[]
  tailSide: number[]
}

const ZERO: V3 = [0, 0, 0]
const still = (): ArmPose => ({ sh: ZERO, el: ZERO, ha: ZERO })
const planted = (): LegPose => ({ hip: ZERO, knee: 0, foot: 0 })

/** The blinks: every 3–4 s at uneven gaps with the odd double blink, over one BLINK_PERIOD (s, repeating); each closes
 * in `close` s, holds `hold` s, opens in `open` s (a blink is quick down, a little slower up). */
const BLINKS = [1.1, 4.4, 7.1, 7.42, 10.9]
const BLINK_PERIOD = 13.2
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

/** Standing square on all four, the tail in its rest curl (the shape's). */
export function frozenPose(pv: Pivots, headYaw = 0): MonoPose {
  return {
    bob: 0,
    breath: 1,
    root: ZERO,
    lift: ZERO,
    chest: ZERO,
    neck: 0,
    nod: 0,
    headYaw,
    headRoll: 0,
    jaw: 0,
    arm: [still(), still()],
    leg: [planted(), planted()],
    tail: [...pv.curl],
    tailSide: pv.curl.map(() => 0),
  }
}

/** How much of each motion (1 = as designed, 0 = still) and the rate (× the clip's). */
export interface MonoAmount {
  arms: number
  legs: number
  head: number
  jaw: number
  tail: number
  bob: number
  rate: number
}
export const MONO_AMOUNT: MonoAmount = { arms: 1, legs: 1, head: 1, jaw: 1, tail: 1, bob: 1, rate: 1 }

/** one stride (s) */
const STRIDE = 1.05
/** limb phases [armL, armR, legL, legR]: diagonal pairs (the left arm with the right leg) move together */
const PHASE = [0, Math.PI, Math.PI, 0]

/** the tail's secondary motion over its rest curl: a sway travelling up it, the tip curling and uncurling */
function tailMotion(pose: MonoPose, ph: number, sway: number, curlTip: number) {
  for (let i = 0; i < TAIL_N; i++) {
    const u = i / (TAIL_N - 1)
    pose.tailSide[i] = sway * (0.3 + 0.7 * u) * Math.sin(ph - i * 0.45)
    pose.tail[i] = pose.tail[i]! + curlTip * smooth(0.45, 1, u) * Math.sin(ph * 0.5 - i * 0.3)
  }
}

/**
 * The walk (side-walking.jpg): a diagonal gait, the long arms reaching far forward from the shoulders and planting the
 * hooked hands, the elbow and wrist folding on the forward swing; the folded legs taking quicker, shorter steps; a
 * springy bob; the tail held up in its curl, swaying, the tip curling and uncurling.
 */
export function walkPose(t: number, headYaw: number, a: MonoAmount, pv: Pivots): MonoPose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  const arm = [0, 1].map((i): ArmPose => {
    const q = ph + PHASE[i]!
    const lift = Math.max(0, Math.cos(q)) ** 1.3
    return { sh: [0, 0, a.arms * 0.42 * Math.sin(q)], el: [0, 0, a.arms * 0.5 * lift], ha: [0, 0, -a.arms * 0.55 * lift] }
  }) as [ArmPose, ArmPose]
  const leg = [2, 3].map((i): LegPose => {
    const q = ph + PHASE[i]!
    const lift = Math.max(0, Math.cos(q)) ** 1.3
    return { hip: [0, 0, a.legs * 0.34 * Math.sin(q)], knee: a.legs * 0.6 * lift, foot: a.legs * 0.3 * lift }
  }) as [LegPose, LegPose]
  const roll = 0.05 * Math.sin(ph)
  const pose = frozenPose(pv, headYaw)
  pose.bob = a.bob * (0.018 * Math.max(0, Math.sin(2 * ph)) - 0.022 * (1 - Math.cos(2 * ph)) * 0.5)
  pose.breath = 1 + 0.008 * Math.sin((2 * Math.PI * t) / 3.2)
  pose.chest = [roll * a.bob, 0.05 * Math.sin(ph + 0.4) * a.arms, a.bob * 0.025 * Math.cos(2 * ph)]
  pose.nod = a.head * 0.04 * Math.sin(2 * ph + 0.6)
  pose.headRoll = -roll * 0.6
  pose.arm = arm
  pose.leg = leg
  tailMotion(pose, ph, a.tail * 0.09, a.tail * 0.14)
  return pose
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

/**
 * Standing about: a slow breath, the head looking round (quick turns, held), the tail tip slowly curling and
 * uncurling, and every few seconds one hand lifted, turned and set down again.
 */
export function idlePose(t: number, headYaw: number, a: MonoAmount, pv: Pivots): MonoPose {
  const looks: [number, number][] = [
    [0, 0],
    [0.5, 0.06],
    [0.5, -0.1],
    [-0.4, 0.04],
    [-0.1, 0.14],
  ]
  const hold = 1.6
  const i = Math.floor(t / hold)
  const k = smooth(0, 0.3, t - i * hold)
  const from = looks[(i + looks.length - 1) % looks.length]!
  const to = looks[i % looks.length]!
  const look = [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k]
  const breath = Math.sin((2 * Math.PI * t) / 3.2)
  const shift = (at: number) => {
    const x = (t % 8) - at
    return x > 0 && x < 0.8 ? Math.sin((Math.PI * x) / 0.8) : 0
  }
  const pose = frozenPose(pv, headYaw + a.head * look[0]!)
  pose.bob = a.bob * -0.004 * (1 - breath)
  pose.breath = 1 + a.bob * 0.016 * breath
  pose.neck = a.head * 0.03 * breath
  pose.nod = a.head * look[1]!
  pose.arm = [shift(2), shift(5.8)].map((s): ArmPose => ({ sh: [0, 0, a.arms * 0.14 * s], el: [0, 0, a.arms * 0.5 * s], ha: [0, 0, -a.arms * 0.5 * s] })) as [ArmPose, ArmPose]
  tailMotion(pose, (2 * Math.PI * t) / 4.2, a.tail * 0.05, a.tail * 0.3)
  return pose
}

// ── forward and inverse kinematics (rest space, for the eat and hang clips) ──
const fkRigs = new WeakMap<Pivots, THREE.Bone[]>()
/** A skeleton of our own for a pivot set (never drawn), to find where a pose puts things. */
function fkBones(pv: Pivots) {
  let bones = fkRigs.get(pv)
  if (!bones) {
    const b = BONES.map(() => new THREE.Bone())
    b.forEach((bone, i) => {
      const parent = BONE_PARENT[i]!
      const p = pv.pivot[i]!
      const pp: V3 = parent < 0 ? [0, 0, 0] : pv.pivot[parent]!
      bone.position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2])
      if (parent >= 0) b[parent]!.add(bone)
    })
    fkRigs.set(pv, b)
    bones = b
  }
  return bones
}
/** the bones posed (world = mono space) */
function fk(pv: Pivots, pose: MonoPose) {
  const bones = fkBones(pv)
  applyPose(bones, pose, pv)
  bones[0]!.updateMatrixWorld(true)
  return bones
}
/** a rest-space point riding bone b, posed */
const posedAt = (pv: Pivots, bones: THREE.Bone[], b: number, p: V3) => {
  const q = pv.pivot[b]!
  return new THREE.Vector3(p[0] - q[0], p[1] - q[1], p[2] - q[2]).applyMatrix4(bones[b]!.matrixWorld)
}
/** a bone's rest frame (rest space → mono space) in the posed skeleton */
const restFrame = (pv: Pivots, bones: THREE.Bone[], b: number) => {
  const q = pv.pivot[b]!
  return bones[b]!.matrixWorld.clone().multiply(new THREE.Matrix4().makeTranslation(-q[0], -q[1], -q[2]))
}

/**
 * Two-bone IK for an arm (i: 0 left, 1 right): the shoulder's and the elbow's rotations that put the hand's grip at
 * `target` (in the chest's rest frame), the elbow bending toward `pole`. The hand keeps its rest turn on the forearm.
 */
function reachArm(pv: Pivots, i: number, target: THREE.Vector3, pole: THREE.Vector3): ArmPose {
  const [sh, el] = ARM_BONES[i]!
  const S = new THREE.Vector3(...pv.pivot[sh]!)
  const E0 = new THREE.Vector3(...pv.pivot[el]!)
  const F0 = new THREE.Vector3(...pv.grip[i]!)
  const a = E0.distanceTo(S)
  const b = F0.distanceTo(E0)
  const dir = target.clone().sub(S)
  const d = THREE.MathUtils.clamp(dir.length(), Math.abs(a - b) + 1e-3, a + b - 1e-3)
  dir.normalize()
  const cosA = (a * a + d * d - b * b) / (2 * a * d)
  const perp = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize()
  const E = S.clone().addScaledVector(dir, a * cosA).addScaledVector(perp, a * Math.sqrt(Math.max(0, 1 - cosA * cosA)))
  const F = S.clone().addScaledVector(dir, d)
  const q1 = new THREE.Quaternion().setFromUnitVectors(E0.clone().sub(S).normalize(), E.clone().sub(S).normalize())
  const foreNow = F0.clone().sub(E0).applyQuaternion(q1).normalize()
  const q12 = new THREE.Quaternion().setFromUnitVectors(foreNow, F.clone().sub(E).normalize()).multiply(q1)
  const q2 = q1.clone().invert().multiply(q12)
  const eul = (q: THREE.Quaternion): V3 => {
    const e = new THREE.Euler().setFromQuaternion(q, 'XYZ')
    return [e.x, e.y, e.z]
  }
  return { sh: eul(q1), el: eul(q2), ha: ZERO }
}

/** blends two arm poses (per Euler angle; they stay near each other where this is used) */
const mixArm = (p: ArmPose, q: ArmPose, k: number): ArmPose => {
  const m = (a: V3, b: V3): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
  return { sh: m(p.sh, q.sh), el: m(p.el, q.el), ha: m(p.ha, q.ha) }
}

/** one eat (s): pick up the fig, two bites with chews, set the hand down */
export const EAT = 7.4
/** the eat clip's phases (s) */
export const EAT_T = { lift: 0.3, grip: 1.0, mouth: 1.9, bite: 2.25, chew: 3.5, mouth2: 3.95, bite2: 4.3, chew2: 5.6, down: 6.4, back: 7.0 }
/** how wide the jaw opens: the bite (a round O), and chewing */
const JAW_OPEN = { bite: 0.5, chew: 0.14 }
/** how much of the fig is left: whole, after the first bite, after the second (the stage scales it) */
export function figLeft(u: number) {
  return u < EAT_T.bite ? 1 : u < EAT_T.bite2 ? 0.8 : 0.6
}

/**
 * Eating on three limbs (mexico-quintanaroo.jpg): the right hand leaves the ground, picks up a paper fig beside it
 * and brings it up to the mouth while the head dips to meet it; the mouth opens in a round O, bites, the hand draws
 * back a little and the jaw chews; again; then the hand goes back to the ground. The chest leans onto the left arm and
 * lifts as the hand comes up.
 */
export function eatPose(t: number, headYaw: number, a: MonoAmount, pv: Pivots): MonoPose {
  const u = (t * a.rate) % EAT
  const T = EAT_T
  const off = keyed(
    [
      [T.lift, 0],
      [T.lift + 0.3, 1],
      [T.back - 0.3, 1],
      [T.back, 0],
    ],
    u,
  )
  // to the mouth and back: 0 at the fig on the ground, 1 at the mouth, 0.7 held under it to chew
  const up = keyed(
    [
      [T.grip + 0.1, 0],
      [T.mouth, 1],
      [T.bite + 0.1, 1],
      [T.bite + 0.4, 0.72],
      [T.chew, 0.72],
      [T.mouth2, 1],
      [T.bite2 + 0.1, 1],
      [T.bite2 + 0.4, 0.72],
      [T.chew2, 0.72],
      [T.down, 0],
    ],
    u,
  )
  // the jaw drops before the fig arrives (it comes up into an open mouth), bites shut on it
  const bite = (m: number, b: number) =>
    keyed(
      [
        [m - 0.6, 0],
        [m - 0.3, 1],
        [b, 1],
        [b + 0.12, 0.05],
      ],
      u,
    ) * (u < b + 0.3 ? 1 : 0)
  const open = Math.max(bite(T.mouth, T.bite), bite(T.mouth2, T.bite2))
  const chewing = (from: number, to: number) => {
    const on = smooth(from, from + 0.15, u) * (1 - smooth(to - 0.25, to, u))
    return on * (0.5 - 0.5 * Math.cos(2 * Math.PI * 2.2 * (u - from)))
  }
  const chew = chewing(T.bite + 0.25, T.chew) + chewing(T.bite2 + 0.25, T.chew2)
  const breath = Math.sin((2 * Math.PI * t) / 3.2)
  const look = keyed(
    [
      [0, 0],
      [T.lift + 0.3, 1],
      [T.grip + 0.2, 1],
      [T.mouth, 0],
      [T.chew2, 0],
      [T.down - 0.3, 1],
      [T.back, 0],
    ],
    u,
  )
  const pose = frozenPose(pv, headYaw * (1 - Math.max(off, look)))
  pose.bob = a.bob * -0.004 * (1 - breath) - 0.012 * off
  pose.breath = 1 + a.bob * 0.012 * breath
  // leaning onto the left arm, the front raised a little as the fig comes up
  pose.chest = [0.05 * off, -0.05 * off, 0.1 * up]
  pose.neck = a.head * (-0.14 * look + 0.02 * up)
  pose.nod = a.head * (-0.3 * look - 0.1 * up)
  pose.headYaw += a.head * -0.3 * look
  pose.jaw = a.jaw * (JAW_OPEN.bite * open + JAW_OPEN.chew * chew)
  tailMotion(pose, (2 * Math.PI * t) / 4, a.tail * 0.04, a.tail * 0.12)
  if (off <= 0) return pose
  // the right hand: at the fig, then its fig just in the open mouth, then held under it to chew
  const ground = new THREE.Vector3(...pv.fruit.at)
  const hover = ground.clone().add(new THREE.Vector3(-0.03, 0.08, 0.01))
  const near = keyed(
    [
      [T.lift, 0],
      [T.grip - 0.25, 0.4],
      [T.grip, 1],
      [T.down, 1],
      [T.back - 0.25, 0.4],
      [T.back, 0],
    ],
    u,
  )
  const low = hover.clone().lerp(ground, smooth(0.4, 1, near))
  const bones = fk(pv, pose)
  const mouth = posedAt(pv, bones, HEAD_BONE, pv.mouth)
  const ahead = posedAt(pv, bones, HEAD_BONE, pv.mouthFwd).sub(mouth).normalize()
  // (the fig's centre a little in front of the lips, so its front half is in the open mouth)
  const at = mouth.clone().addScaledVector(ahead, pv.fruit.r * 0.55)
  const target = low.lerp(at, up)
  // into the chest's rest frame (the arm hangs from it)
  target.applyMatrix4(restFrame(pv, bones, CHEST_BONE).invert())
  const reach = reachArm(pv, 1, target, new THREE.Vector3(-0.3, -0.7, -0.6).normalize())
  pose.arm = [still(), mixArm(still(), reach, off)]
  return pose
}

/** one hang (s): hanging and swinging, reaching; pulling up to the branch; letting go again */
export const HANG = 9.6
export const HANG_T = { pull: 5.0, up: 6.2, hold: 7.4, drop: 8.8 }
/** the branch's middle (mono space): high enough that the hanging monkey's hands stay off the ground */
export const HANG_BRANCH: V3 = [0.05, 1.88, 0]
/** the wrap's bend per bone (rad): about five bones a turn */
const WRAP = 1.26
/** the body's turn hanging (head down, a little forward) and pulled up to the branch */
const HANG_TURN = { down: -1.3, up: 0.55 }

/** the hang's branch radius for a pivot set: inside the wrap, clear of the tail's tip */
export function hangBranchR(pv: Pivots) {
  return (pv.tailSeg / (2 * Math.sin(WRAP / 2))) * Math.cos(WRAP / 2) - pv.tailTipR * 1.15
}

/** the circle through three points (its centre) */
function circumcentre(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) {
  const ab = b.clone().sub(a)
  const ac = c.clone().sub(a)
  const n = ab.clone().cross(ac)
  const t1 = n.clone().cross(ab).multiplyScalar(ac.lengthSq())
  const t2 = ac.clone().cross(n).multiplyScalar(ab.lengthSq())
  return a.clone().add(t1.add(t2).multiplyScalar(1 / (2 * n.lengthSq() || 1)))
}

/**
 * Hanging by the tail (hanging-tail.jpg): the tail rises from the rump to a paper branch and wraps once round it, the
 * body hangs head-down beneath, swinging gently, the arms dangling and reaching in turn, the legs folded up toward the
 * branch; then it pulls up (the body swings up, the tail's base curling, the hands reaching for the branch), holds,
 * and lets go back into the hang. The wrap stays put on the branch: every turn of the body is taken up by the tail's
 * base, and the whole is placed so the wrap's centre is the branch's.
 */
export function hangPose(t: number, headYaw: number, a: MonoAmount, pv: Pivots): MonoPose {
  const u = (t * a.rate) % HANG
  const T = HANG_T
  const k = keyed(
    [
      [T.pull, 0],
      [T.up, 1],
      [T.hold, 1],
      [T.drop, 0],
    ],
    u,
  )
  const swing = a.bob * 0.2 * Math.sin((2 * Math.PI * t) / 2.8) * (1 - k)
  const turn = HANG_TURN.down + (HANG_TURN.up - HANG_TURN.down) * k + swing
  const pose = frozenPose(pv, headYaw)
  // the tail: its base (bones 0–3) takes up the body's turn so the rest points straight up at the branch, then wraps
  for (let i = 0; i < TAIL_N; i++) pose.tail[i] = i < 4 ? -turn / 4 : WRAP * (i < 11 ? 1 : 0.7)
  for (let i = 0; i < TAIL_N; i++) pose.tailSide[i] = i < 4 ? 0 : 0.05
  // the head: looking about (hanging, the face turned toward the camera side and up a little)
  pose.nod = a.head * (0.35 - 0.3 * k + 0.12 * Math.sin((2 * Math.PI * t) / 3.7))
  pose.headYaw = headYaw + a.head * 0.25 * Math.sin((2 * Math.PI * t) / 5.1)
  pose.chest = [0, 0, 0.25 * k]
  pose.breath = 1 + 0.01 * Math.sin((2 * Math.PI * t) / 3.2)
  // the legs folded up toward the branch
  pose.leg = [0, 1].map((i): LegPose => ({ hip: [0.08 * (i ? -1 : 1), 0, a.legs * (-0.75 + 0.15 * Math.sin((2 * Math.PI * t) / 3.1 + i))], knee: a.legs * 1.1, foot: 0.3 })) as [LegPose, LegPose]
  // the arms: dangling (straight down whatever the body's turn), reaching in turn, the elbows soft
  const dangle = [0, 1].map((i): ArmPose => {
    const r = Math.sin((2 * Math.PI * u) / 2.4 + i * Math.PI)
    return { sh: [0.12 * (i ? -1 : 1), 0, -(HANG_TURN.down + swing * 0.6) + a.arms * 0.35 * r], el: [0, 0, a.arms * (0.25 + 0.2 * Math.max(0, r))], ha: [0, 0, -0.3] }
  }) as [ArmPose, ArmPose]
  pose.arm = dangle
  // placed: the wrap's centre on the branch, the body turned about it
  pose.root = ZERO
  pose.lift = ZERO
  let bones = fk(pv, pose)
  const J = (i: number) => bones[TAIL_BONE + i]!.getWorldPosition(new THREE.Vector3())
  const centre = circumcentre(J(5), J(6), J(7))
  const R = new THREE.Matrix4().makeRotationZ(turn)
  const lift = new THREE.Vector3(...HANG_BRANCH).sub(centre.applyMatrix4(R))
  pose.root = [0, 0, turn]
  pose.lift = [lift.x, lift.y, lift.z]
  // pulled up, the hands reach for the branch either side of the wrap
  if (k > 0) {
    bones = fk(pv, pose)
    const chest = restFrame(pv, bones, CHEST_BONE).invert()
    const hold = smooth(0.3, 0.9, k)
    pose.arm = [0, 1].map((i) => {
      const s = i ? -1 : 1
      const target = new THREE.Vector3(HANG_BRANCH[0] + 0.02, HANG_BRANCH[1] - 0.02, HANG_BRANCH[2] + 0.2 * s).applyMatrix4(chest)
      return mixArm(dangle[i]!, reachArm(pv, i, target, new THREE.Vector3(-0.2, -0.4, 0.9 * s).normalize()), hold)
    }) as [ArmPose, ArmPose]
  }
  return pose
}

/** Sets the rig's bones (in BONES order) to a pose. */
export function applyPose(bones: THREE.Bone[], pose: MonoPose, pv: Pivots) {
  const root = bones[0]!
  root.position.set(pose.lift[0], pose.lift[1] + pose.bob, pose.lift[2])
  root.rotation.set(pose.root[0], pose.root[1], pose.root[2])
  const chest = bones[CHEST_BONE]!
  chest.rotation.set(pose.chest[0], pose.chest[1], pose.chest[2])
  chest.scale.set(1 + (pose.breath - 1) * 0.5, pose.breath, 1 + (pose.breath - 1))
  bones[NECK_BONE]!.rotation.set(0, 0, pose.neck)
  bones[HEAD_BONE]!.rotation.set(pose.headRoll, -pose.headYaw, pose.nod, 'YZX')
  // − about z drops the lower lip; the jaw slides forward a little as it opens, so the chin drops down and ahead
  bones[JAW_BONE]!.position.set(pv.jawRest[0] + JAW_SLIDE * pose.jaw, pv.jawRest[1], pv.jawRest[2])
  bones[JAW_BONE]!.rotation.set(0, 0, -pose.jaw)
  for (let i = 0; i < 2; i++) {
    const [sh, el, ha] = ARM_BONES[i]!
    const p = pose.arm[i]!
    bones[sh]!.rotation.set(...p.sh)
    bones[el]!.rotation.set(...p.el)
    bones[ha]!.rotation.set(...p.ha)
    const [hip, knee, foot] = LEG_BONES[i]!
    const l = pose.leg[i]!
    bones[hip]!.rotation.set(...l.hip)
    bones[knee]!.rotation.set(0, 0, -l.knee)
    bones[foot]!.rotation.set(0, 0, l.foot)
  }
  for (let i = 0; i < TAIL_N; i++) bones[TAIL_BONE + i]!.rotation.set(pose.tailSide[i] ?? 0, 0, pose.tail[i] ?? 0)
}
