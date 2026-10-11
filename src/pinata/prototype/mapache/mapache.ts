// PROTOTYPE — el mapache, the piñata raccoon (Procyon lotor, the one that raids Monterrey's gardens at night), built
// procedurally once, standing on all fours, then posed by bones. From the photos (docs/reference/animals/mapache): a
// round hunched body with the back highest over the hips, the head carried low and forward, a broad head with full
// cheek ruffs and a pointed muzzle, upright round-topped ears with white rims, short legs on plantigrade feet, long-
// fingered fore paws, a bushy tail about half the body long with 5–6 dark rings; the black bandit mask over the eyes
// framed by white brows and a white muzzle.
//   body    — ONE smooth implicit surface (../paper/sdf.ts), the oso's recipe (it's plantigrade too): rump, barrel,
//             shoulders and chest ellipsoids, a short thick neck, a broad skull with cheek ruffs, a straight tapering
//             muzzle with a nose pad, round cupped ears as sunk discs (the oso's EAR_DISC), four short legs on flat
//             paws (the fore paws long-fingered hands), and a bushy tail tube. Eye sockets, comma nostrils and the
//             mouth (a slit right through the muzzle in front of the corners, lips pressed shut at rest by the jaw's
//             rest pose) are carved in. Variant CB adds a sculpted bandana (a collar roll and a bib).
//             The whole thing is built in a space MAPACHE_G times the real size (so the oso's head numbers, blends
//             and slit carry over), meshed there, then shrunk to the real size before it's painted, given flaps and
//             simplified: the paper's tiles stay the fox's size.
//             Mapache space: +x forward (muzzle), +y up (the ground is y = 0), +z the raccoon's left; world units.
//   regions — a 3D grid of regions painted per part: speckled taupe paper, a cream belly, the mask (a round lilac
//             patch round each eye joined over the bridge, placed from the eyes, in head-local space), white brows,
//             cheeks and muzzle, a lilac stripe from the forehead down the muzzle, white ear rims, lilac/pastel rings
//             along the tail's own axis, dark gloves and pastel cuffs on the paws, CB's bandana.
//             ../paper/tileMaterial.ts lays paper tiles over it.
//   skin    — 21 bones (root, neck, head, both ears, an upper, a lower and a paw bone per leg, the jaw, three tail
//             bones); softmax weights over part groups, the nearest leg only, the neck/head split by the distance along
//             the neck, the tail split along its length.
//   variant — the user's two kept pairings of round 1's shapes and palettes, one build argument: CB (default) shape C
//             (de fiesta: carried high, the tail up, the bandana) in palette B's pastels, and AB shape A (real) in the
//             same pastels. Both share the one palette.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

export type MapacheVariant = 'CB' | 'AB'

/** Paper tile size — the fox's paper (real size: a small animal gets fewer tiles, never smaller ones). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell (real size). */
export const VOX = 0.02
/** The build space: this many times the real size (the oso's scale, so its head, blends and mouth carry over). */
export const MAPACHE_G = 1.76
/** Mesher cell in the build space (0.0068 at the real size). */
const MESH_H = 0.012
/** The body's simplification (real size): about half a real mesher cell, the normals weighed 3; only the mouth's
 * slit and lips are pinned (see lock in buildMapache). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.0036, weights: { normal: 3, planeBias: 4, ink: 7 } }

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

// ── the build's numbers (build space) ─────────────────────────────────────────
/** [x, y, radius] */
type N3 = [number, number, number]
interface Shape {
  /** the barrel: a tube along the spine [x, y, r] from the rump to the withers (rising to the rump: hunched) */
  spine: N3[]
  /** body masses (centre, radii): the round rump, the belly under the barrel, the shoulders, the chest */
  rump: { c: V3; r: V3 }
  belly: { c: V3; r: V3 }
  shoulder: { c: V3; r: V3 }
  chest: { c: V3; r: V3 }
  /** the neck's spine [x, y, r] from the shoulders to the back of the head */
  neck: N3[]
  /** the head's centre (the cranium), its pitch (+ = muzzle up) and its size (× the head-local numbers) */
  head: V3
  pitch: number
  headK: number
  /** the muzzle's length past the stop (× head-local), and the ears' size */
  muzzle: number
  ear: number
  /** legs: fore and hind x, z, the fore leg's spine [dx, y, r] and the hind leg's, the paws [dx, length, width, height] */
  foreX: number
  hindX: number
  foreZ: number
  hindZ: number
  fore: N3[]
  hind: N3[]
  forePaw: [number, number, number, number]
  hindPaw: [number, number, number, number]
  /** the hind thigh (offset from the hip, radii) */
  thigh: { at: V3; r: V3 }
  /** the eye's size (× the head's) */
  eye: number
  /** the tail's spine [x, y, r] from its root in the rump to its tip */
  tail: N3[]
  /** a sculpted bandana (collar roll and bib) */
  bandana: boolean
}

/** Shape A — Mapache real (variant AB): the photos' proportions, hunched (the rump the highest point), the head carried low. */
const SHAPE_A: Shape = {
  spine: [
    [-0.4, 0.92, 0.35],
    [-0.08, 0.88, 0.35],
    [0.2, 0.74, 0.31],
  ],
  rump: { c: [-0.42, 0.88, 0], r: [0.4, 0.4, 0.38] },
  belly: { c: [-0.1, 0.68, 0], r: [0.4, 0.3, 0.36] },
  shoulder: { c: [0.2, 0.72, 0], r: [0.29, 0.29, 0.31] },
  chest: { c: [0.33, 0.6, 0], r: [0.23, 0.24, 0.26] },
  neck: [
    [0.33, 0.72, 0.26],
    [0.47, 0.73, 0.235],
    [0.6, 0.75, 0.21],
  ],
  head: [0.78, 0.75, 0],
  pitch: -0.25,
  headK: 1.42,
  muzzle: 0.95,
  ear: 1,
  foreX: 0.29,
  hindX: -0.42,
  foreZ: 0.19,
  hindZ: 0.21,
  fore: [
    [0, 0.66, 0.16],
    [0.02, 0.38, 0.12],
    [0.04, 0.12, 0.09],
  ],
  hind: [
    [0, 0.8, 0.18],
    [0.1, 0.44, 0.135],
    [-0.06, 0.12, 0.095],
  ],
  forePaw: [0.05, 0.11, 0.09, 0.052],
  hindPaw: [0.04, 0.18, 0.088, 0.054],
  thigh: { at: [-0.04, -0.14, 0], r: [0.22, 0.28, 0.15] },
  eye: 0.5,
  tail: [
    [-0.74, 1.0, 0.13],
    [-1.02, 0.92, 0.16],
    [-1.32, 0.76, 0.165],
    [-1.58, 0.58, 0.13],
    [-1.74, 0.48, 0.07],
  ],
  bandana: false,
}

/** Shape C — Mapache de fiesta (variant CB): A carried higher (longer legs, the neck and head up), a bigger bushy
 * tail held up in a curve, and a sculpted bandana. */
const SHAPE_C: Shape = {
  ...SHAPE_A,
  spine: [
    [-0.4, 1.02, 0.35],
    [-0.08, 0.98, 0.35],
    [0.2, 0.86, 0.31],
  ],
  rump: { c: [-0.42, 0.98, 0], r: [0.4, 0.4, 0.38] },
  belly: { c: [-0.1, 0.79, 0], r: [0.4, 0.29, 0.36] },
  shoulder: { c: [0.2, 0.84, 0], r: [0.29, 0.29, 0.31] },
  chest: { c: [0.33, 0.72, 0], r: [0.23, 0.24, 0.26] },
  neck: [
    [0.33, 0.84, 0.26],
    [0.45, 0.92, 0.235],
    [0.57, 0.99, 0.21],
  ],
  head: [0.75, 1.04, 0],
  pitch: -0.12,
  fore: [
    [0, 0.78, 0.16],
    [0.02, 0.44, 0.12],
    [0.04, 0.12, 0.09],
  ],
  hind: [
    [0, 0.9, 0.18],
    [0.1, 0.5, 0.135],
    [-0.06, 0.12, 0.095],
  ],
  tail: [
    [-0.74, 1.1, 0.15],
    [-1.04, 1.08, 0.2],
    [-1.36, 1.0, 0.21],
    [-1.66, 0.98, 0.17],
    [-1.86, 1.06, 0.09],
  ],
  bandana: true,
}

const SHAPES: Record<MapacheVariant, Shape> = { CB: SHAPE_C, AB: SHAPE_A }

// ── the head (head-local: x forward along the muzzle, y up off it, z left) ───────────────────────────────────────
/** the stop: head-local x past which the muzzle is stretched by the shape's `muzzle` */
const STOP_X = 0.08
/** the cranium: broad and round */
const CRANIUM = { c: [0, 0, 0] as V3, r: [0.19, 0.17, 0.19] as V3 }
/** the brow over the stop, blended wide */
const BROW = { c: [0.08, 0.055, 0] as V3, r: [0.12, 0.09, 0.15] as V3, k: 0.08 }
/** the cheek ruffs: full round masses under and behind the eyes, so head-on the face is broad and tapers to the
 * pointed muzzle */
const CHEEK = { c: [-0.03, -0.05, 0.135] as V3, r: [0.14, 0.125, 0.115] as V3, k: 0.08 }
/** the muzzle: a straight tube from the stop to the nose, tapering more than the bear's (a fox-like point) */
const MUZZLE: N3[] = [
  [0.08, 0.0, 0.095],
  [0.33, -0.03, 0.052],
]
const MUZZLE_K = 0.07
/** the nose pad: a black dome on the muzzle's end, a little past the lower jaw */
const PAD = { c: [0.352, -0.022, 0] as V3, past: 0.02, r: [0.042, 0.038, 0.048] as V3, k: 0.024 }
/** the lower jaw: a tube under the muzzle, tapering to the chin a little behind the nose pad */
const JAW_T: N3[] = [
  [0.05, -0.095, 0.092],
  [0.29, -0.1, 0.055],
]
const JAW_FLAT = 0.9
const JAW_K = 0.06
const CHIN = { c: [0.27, -0.118, 0] as V3, r: [0.045, 0.032, 0.048] as V3, k: 0.04 }
/** the white muzzle: a round envelope over the muzzle's front (head-local), cut by the sculpted muzzle's own distance */
const WHITE_MUZZLE = { c: [0.36, -0.06, 0] as V3, r: [0.3, 0.16, 0.14] as V3, skin: 0.022 }

/** the ears: round-topped cupped discs on the crown's corners, upright, facing forward and a little out */
const EAR_BASE: V3 = [-0.05, 0.14, 0.11]
const EAR_DIR: V3 = [-0.12, 1, 0.42]
/** the disc (× the ear's size): half-width, half-height along EAR_DIR (taller than wide: the raccoon's ear is an upright
 * round-topped oval, ≈ 0.2 of the head's width and ≈ 0.27 of its height above the crown), its centre's lift */
const EAR_DISC = { r: 0.058, up: 0.08, lift: 0.046 }
const EAR_FLAT = 0.62
const EAR_CUP = { r: 0.62, front: 0.55, depth: 0.72, rise: 0.12 }
/** the cups' ink: their own band ABOVE the mouth's (see mapacheInk), so its edge crosses no other band (a band under
 * the mouth's, the oso's way, drew a dark and pink rim round the cup at this size); a value just over the lips' band
 * inside the hollow, rising out of the band at its rim */
const EAR_INK = { value: 0.0088, below: 0.0095, slope: 2, margin: 0.002, near: 0.012 }
/** the ear's white rim: beyond this fraction of the disc's radius (in its own face plane) */
const EAR_RIM = 0.7

// ── the design: every number derived from the shape ───────────────────────────────────────────────────────────
function design(variant: MapacheVariant) {
  const S = SHAPES[variant]
  const HC = S.head
  const HK = S.headK
  const hc = Math.cos(S.pitch)
  const hs = Math.sin(S.pitch)
  const hdir = (l: V3): V3 => [l[0] * hc - l[1] * hs, l[0] * hs + l[1] * hc, l[2]]
  /** head-local → build space (the muzzle stretched past the stop) */
  const hat = (l: V3): V3 => add(HC, hdir([l[0] > STOP_X ? STOP_X + (l[0] - STOP_X) * S.muzzle : l[0], l[1], l[2]]), HK)
  const hr = (r: V3): V3 => mul(r, HK)
  /** build space → head-local */
  const hlocal = (p: V3): V3 => {
    const q = mul(sub(p, HC), 1 / HK)
    const x = q[0] * hc + q[1] * hs
    return [x > STOP_X ? STOP_X + (x - STOP_X) / S.muzzle : x, -q[0] * hs + q[1] * hc, q[2]]
  }
  const HEAD_AXES: [V3, V3, V3] = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]
  const mr = (r: V3): V3 => hr([r[0] * S.muzzle, r[1], r[2]])
  const padC: V3 = [MUZZLE[1]![0] + PAD.past / S.muzzle, PAD.c[1], 0]
  return { S, HC, HK, hdir, hat, hr, mr, hlocal, HEAD_AXES, padC }
}
type Design = ReturnType<typeof design>

// ── shape ───────────────────────────────────────────────────────────────────
const LEGS = ['FL', 'FR', 'BL', 'BR'] as const
type LegKey = (typeof LEGS)[number]
const legSide = (k: LegKey) => (k === 'FL' || k === 'BL' ? 1 : -1)
const isFore = (k: LegKey) => k[0] === 'F'
/** the leg's spine: shoulder/hip → elbow/knee → wrist/heel */
function legPts(D: Design, k: LegKey): V3[] {
  const S = D.S
  const x = isFore(k) ? S.foreX : S.hindX
  const z = (isFore(k) ? S.foreZ : S.hindZ) * legSide(k)
  return (isFore(k) ? S.fore : S.hind).map(([dx, y]): V3 => [x + dx, y, z])
}
const legR = (D: Design, k: LegKey) => (isFore(k) ? D.S.fore : D.S.hind).map(([, , r]) => r)
const LEG_UNION_K = 0.008
const LEG_K = 0.07
/** the fore paws turn in a little (rad) */
const TOE_IN = 0.1

/** the paw: a flattened palm with fingers round its front, the sole cut flat on the ground. The fore paw is a hand:
 * five long fingers fanning forward; the hind paw a long plantigrade sole with five short toes. */
function pawParts(D: Design, k: LegKey) {
  const pts = legPts(D, k)
  const [x, , z] = pts[pts.length - 1]!
  const [dx, len, wid, h] = isFore(k) ? D.S.forePaw : D.S.hindPaw
  const side = legSide(k)
  const yaw = isFore(k) ? TOE_IN * side : 0.04 * side
  const fwd: V3 = [Math.cos(yaw), 0, -Math.sin(yaw)]
  const lat: V3 = [Math.sin(yaw), 0, Math.cos(yaw)]
  const c: V3 = [x + dx + (isFore(k) ? 0 : 0.03), h * 0.72, z]
  const pad = ellipsoid('paw', c, [len, h, wid], 0, [fwd, [0, 1, 0], lat])
  const toes: Part[] = []
  const fore = isFore(k)
  for (let i = 0; i < 5; i++) {
    const a = (i - 2) * (fore ? 0.36 : 0.32)
    const root = add(add(c, fwd, len * 0.55 * Math.cos(a * 0.7)), lat, wid * 0.62 * Math.sin(a))
    const dir = norm(add(mul(fwd, Math.cos(a * 0.9)), lat, Math.sin(a * 0.9)))
    const flen = (fore ? 0.085 : 0.05) * (i === 0 || i === 4 ? 0.8 : 1)
    const tip = add(root, dir, flen)
    toes.push(
      tube(
        'paw',
        [
          [root[0], h * 0.5, root[2]],
          [tip[0], h * 0.36, tip[2]],
        ],
        fore ? [0.032, 0.024] : [0.034, 0.028],
        0,
      ),
    )
  }
  return { pad, toes, c, fwd, len }
}

/** A leg: the tapered 3-point tube, the hind thigh, the fore elbow, and the paw blended on, the sole cut flat. */
function legPart(D: Design, k: LegKey): Part {
  const pts = legPts(D, k)
  const leg = tube(`leg${k}`, pts, legR(D, k), LEG_K)
  const side = legSide(k)
  const T = D.S.thigh
  const thigh = isFore(k) ? null : ellipsoid('thigh', add(pts[0]!, [T.at[0], T.at[1], T.at[2] * side]), T.r, 0)
  const elbow = isFore(k) ? ellipsoid('elbow', add(pts[1]!, [-0.04, 0.09, 0.01 * side]), [0.12, 0.15, 0.1], 0) : null
  const paw = pawParts(D, k)
  return {
    ...leg,
    br: leg.br + 0.2,
    dist: (px, py, pz) => {
      let d = leg.dist(px, py, pz)
      if (thigh) d = smin(d, thigh.dist(px, py, pz), 0.08)
      if (elbow) d = smin(d, elbow.dist(px, py, pz), 0.07)
      let pd = paw.pad.dist(px, py, pz)
      for (const t of paw.toes) pd = smin(pd, t.dist(px, py, pz), 0.018)
      d = smin(d, pd, 0.05)
      return -smin(-d, py, 0.008)
    },
  }
}

interface Ear {
  part: Part
  solid: Part
  cup: Part
  base: V3
  dir: V3
  /** the disc's centre, its across axis and its radii (for the rim's paint) */
  c: V3
  lat: V3
  R: number
  Ru: number
}

/** One ear: a round-topped disc up and out off the crown, flattened front to back, its front cupped (the oso's). */
function earPart(D: Design, side: 1 | -1): Ear {
  const E = D.S.ear * D.HK
  const base = D.hat([EAR_BASE[0], EAR_BASE[1], EAR_BASE[2] * side])
  const d = norm([EAR_DIR[0], EAR_DIR[1], EAR_DIR[2] * side])
  const fv = norm(tangent([1, 0, 0.35 * side], d))
  const lat = norm(cross(d, fv))
  const R = EAR_DISC.r * E
  const Ru = EAR_DISC.up * E
  const c = add(base, d, EAR_DISC.lift * E)
  const solid = ellipsoid(side === 1 ? 'earL' : 'earR', c, [Ru, R, R * EAR_FLAT], 0.045, [d, lat, fv])
  const cupC = add(add(c, d, Ru * EAR_CUP.rise), fv, R * EAR_FLAT + R * EAR_CUP.front - R * EAR_CUP.depth)
  const cup = ellipsoid('cup', cupC, [Ru * EAR_CUP.r, R * EAR_CUP.r, R * EAR_CUP.front], 0, [d, lat, fv])
  return { part: { ...solid, dist: (x, y, z) => -smin(-solid.dist(x, y, z), cup.dist(x, y, z), 0.012) }, solid, cup, base, dir: d, c, lat, R, Ru }
}
const hollowDist = (e: Ear, p: V3) => {
  const c = e.cup.dist(...p)
  return Math.max(c + e.solid.dist(...p) + EAR_INK.margin, c - EAR_INK.near)
}

/** The head's parts (the ears apart). */
function headParts(D: Design): Part[] {
  const { hat, hr, mr, HEAD_AXES } = D
  const parts: Part[] = []
  parts.push(ellipsoid('cranium', hat(CRANIUM.c), hr(CRANIUM.r), 0.12, HEAD_AXES))
  parts.push(ellipsoid('cranium', hat(BROW.c), hr(BROW.r), BROW.k, HEAD_AXES))
  for (const side of [1, -1]) parts.push(ellipsoid('cheek', hat([CHEEK.c[0], CHEEK.c[1], CHEEK.c[2] * side]), hr(CHEEK.r), CHEEK.k, HEAD_AXES))
  const up = D.hdir([0, 1, 0])
  parts.push(squashed(tube('muzzle', MUZZLE.map(([x, y]) => hat([x, y, 0])), MUZZLE.map(([, , r]) => r * D.HK), MUZZLE_K, up), D.HC, [0, 0, 1], 0.94))
  parts.push(ellipsoid('pad', hat(D.padC), hr(PAD.r), PAD.k, HEAD_AXES))
  parts.push(squashed(tube('jaw', JAW_T.map(([x, y]) => hat([x, y, 0])), JAW_T.map(([, , r]) => r * D.HK), JAW_K, up), hat([0.2, -0.1, 0]), up, JAW_FLAT))
  parts.push(ellipsoid('chin', hat(CHIN.c), mr(CHIN.r), CHIN.k, HEAD_AXES))
  return parts
}

/** the tail: a bushy tube out of the rump, rounded at the tip */
const tailPart = (D: Design) =>
  tube(
    'tail',
    D.S.tail.map(([x, y]): V3 => [x, y, 0]),
    D.S.tail.map(([, , r]) => r),
    0.07,
  )

/** Everything but the legs and the bandana (see mapacheField). */
function bodyParts(D: Design, ears: readonly [Ear, Ear]): Part[] {
  const S = D.S
  const parts: Part[] = []
  parts.push(
    tube(
      'barrel',
      S.spine.map(([x, y]): V3 => [x, y, 0]),
      S.spine.map(([, , r]) => r),
      0,
    ),
  )
  parts.push(ellipsoid('rump', S.rump.c, S.rump.r, 0.12))
  parts.push(ellipsoid('barrel', S.belly.c, S.belly.r, 0.16))
  parts.push(ellipsoid('shoulder', S.shoulder.c, S.shoulder.r, 0.14))
  parts.push(ellipsoid('chest', S.chest.c, S.chest.r, 0.12))
  parts.push(tailPart(D))
  parts.push(
    tube(
      'neck',
      S.neck.map(([x, y]): V3 => [x, y, 0]),
      S.neck.map(([, , r]) => r),
      0.12,
    ),
  )
  parts.push(...headParts(D))
  for (const e of ears) parts.push(e.part)
  return parts
}

/** Shape C's bandana: a roll round the neck's base and a bib hanging from it on the chest, laid on the plain field
 * `f` (pushed out a little along its normal, blended in tightly so it stands proud). Painted as a kerchief in the
 * palette's pastels: the roll striped pink and mint, the bib pink with a lilac hem and a butter-yellow point. */
function bandanaParts(D: Design, f: Field): Part[] {
  const N = neckFrame(D)
  const s = 0.32
  const c = add(N.a, N.dir, s * N.len)
  // the ring's plane: across the neck
  const u = norm(tangent([0, 1, 0], N.dir))
  const v = cross(N.dir, u)
  const pts: V3[] = []
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI * 2
    const dir = add(mul(u, Math.cos(a)), v, Math.sin(a))
    const { p, n } = hitSurface(f, c, dir)
    pts.push(add(p, n, 0.012))
  }
  const ring = tube('bandana', pts, pts.map(() => 0.034), 0.03)
  // the bib: from the ring's front-bottom down the chest, a broad flat point
  const { p: top, n: tn } = hitSurface(f, c, norm([0.6, -1, 0]))
  const { p: low, n: ln } = hitSurface(f, D.S.chest.c, norm([1, -1.3, 0]))
  const a = add(top, tn, 0.008)
  const b = add(low, ln, 0.012)
  const nb = norm(add(tn, ln))
  const R: [number, number][] = [
    [0, 0.13],
    [0.5, 0.085],
    [1, 0.022],
  ]
  const blade = squashed(tube('bib', [a, add(mul(add(a, b), 0.5), mul(add(tn, ln), 0.5), 0.012), b], R.map(([, r]) => r), 0.025), mul(add(a, b), 0.5), nb, 0.32)
  // (for the paint: PartInfo.a is how far out to the bib's side edge a point is, 0 on its centre line, 1 at the edge)
  const side = norm(cross(norm(sub(b, a)), nb))
  const bib: Part = {
    ...blade,
    info: (x, y, z, out) => {
      blade.info(x, y, z, out)
      out.a = Math.abs(dot(sub([x, y, z], a), side)) / lerpTable(R, out.t)
    },
  }
  return [ring, bib]
}

/** The body's field: the body parts in order, the legs unioned with each other (LEG_UNION_K), then that union blended
 * onto the body (LEG_K). */
function mapacheField(body: Part[], legs: Part[]): Field {
  const b0 = fieldOf(body)
  return (x, y, z) => {
    const b = b0(x, y, z)
    let l = Infinity
    for (const p of legs) {
      if (dist3(x, y, z, p.bc) - p.br > Math.min(l, b + LEG_K)) continue
      l = smin(l, p.dist(x, y, z), LEG_UNION_K)
    }
    return smin(b, l, LEG_K)
  }
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['body', 'grizzle', 'belly', 'white', 'mask', 'stripe', 'ring0', 'ring1', 'ring2', 'ring3', 'paw', 'pad', 'band1', 'band2', 'band3', 'band4'] as const
export type Region = (typeof REGIONS)[number]

interface PaletteSpec {
  colors: Record<Region, Rgb>
  /** the share of body cells painted 'grizzle' (a speckle of lighter tiles: the grizzled coat) */
  grizzle: number
  /** cuffs above the paws: band regions, two tile rows each */
  cuffs: Region[]
  /** the inside of the ears (ink) */
  earIn: Rgb
}

/** Round 1's palette B, the one both kept variants wear: warm taupe, a cream belly, a lilac round mask, pastel rings
 * and cuffs; CB's bandana in the cuffs' and tail's own pastels, so it reads as part of the paint job. */
const PALETTE: PaletteSpec = {
  colors: {
    body: [0xb0, 0x96, 0x82],
    grizzle: [0xbf, 0xa7, 0x94],
    belly: [0xf1, 0xe4, 0xd2],
    white: [0xfb, 0xf6, 0xee],
    mask: [0x8f, 0x74, 0xbc],
    stripe: [0xa8, 0x8e, 0xc8],
    ring0: [0x8f, 0x74, 0xbc],
    ring1: [0xa6, 0xe0, 0xc8],
    ring2: [0xf6, 0xb4, 0xc8],
    ring3: [0xf8, 0xe0, 0x88],
    paw: [0x6e, 0x58, 0x6a],
    pad: [0x4e, 0x3c, 0x4a],
    band1: [0xf6, 0xb4, 0xc8],
    band2: [0xa6, 0xe0, 0xc8],
    band3: [0xf8, 0xe0, 0x88],
    band4: [0x8f, 0x74, 0xbc],
  },
  grizzle: 0.12,
  cuffs: ['band2', 'band1'],
  earIn: [0xf6, 0xc8, 0xd4],
}

export const mapacheColors = () => PALETTE.colors
/** regions without paper (plain colour): the paw soles */
export const BARE_REGIONS: Region[] = ['pad']
export const mapachePaper = (tileScale = 1): Paper => ({
  colors: REGIONS.map((r) => PALETTE.colors[r]),
  tileW: TILE_W * tileScale,
  tileH: TILE_H * tileScale,
  vox: VOX,
})
/** the paws' dark gloves: below this many tile rows (real size, on a row edge); the cuffs above, two rows each */
const GLOVE_ROWS = 3
const CUFF_ROWS = 2
/** the paw soles (bare pads): everything under this height (real size) on a paw */
const SOLE_Y = 0.008
/** the tail's rings: from `from` along the tail, `count` bands alternating dark (ring0) and light (ring1–3 in turn),
 * ending in the dark tip */
const RINGS = { from: 0.12, count: 11 }
/** CB's bandana paint: stripes round the roll, the bib's hem (beyond this fraction of its half-width) and point (past
 * this far down it) */
const BANDANA = { stripes: 14, hem: 0.6, point: 0.8 }

/** The neck frame: along its axis from the neck's pivot toward the head's, and how far along a point is. */
function neckFrame(D: Design) {
  const a = NECK_PIVOT(D)
  const b = POLL(D)
  const dir = norm(sub(b, a))
  const len = Math.hypot(...sub(b, a))
  const s = (p: V3) => dot(sub(p, a), dir) / len
  const off = (p: V3) => Math.hypot(...tangent(sub(p, a), dir))
  return { a, dir, len, s, off }
}

const HEAD_NAMES = new Set(['cranium', 'cheek', 'muzzle', 'pad', 'jaw', 'chin'])
const MUZZLE_NAMES = new Set(['muzzle', 'pad', 'jaw', 'chin'])
const BODY_NAMES = new Set(['barrel', 'rump', 'shoulder', 'chest'])

interface PaintCtx {
  P: PaletteSpec
  muzzle: Part[]
  /** the left eye's head-local position */
  eye: V3
  ears: readonly [Ear, Ear]
  tail: Part
}

/** The face's regions (head-local l): the mask placed from the eye, the brows and cheeks round it, the stripe down
 * the middle, the white muzzle. */
function faceRegion(D: Design, ctx: PaintCtx, name: string, p: V3, l: V3, jit: number): Region {
  const [ex, ey, ez] = ctx.eye
  const dz = Math.abs(l[2])
  const P = ctx.P
  // the round lilac patch round the eye
  const u = (l[0] - ex + 0.005) / 0.085
  const v = (l[1] - ey + 0.006) / 0.08
  const q = Math.hypot(u, v) + jit * 0.6
  // (the patches are on the face's sides, where the eyes are; between them the bridge)
  const onSide = dz > 0.025
  const bridge = Math.abs(l[1] - ey + 0.01) < 0.04 && l[0] > ex - 0.05 && l[0] < ex + 0.06 && dz <= ez * 0.6
  if (onSide && q < 1) return 'mask'
  if (bridge) return 'stripe'
  // the white brows over the mask, and the white cheeks under it
  if (onSide && v > 0.2 && q < 2.1 && l[0] > ex - 0.2) return 'white'
  if (onSide && v <= 0.2 && q < 2.1 && l[0] > ex - 0.24 && l[1] < ey) return 'white'
  // the stripe from the forehead down the top of the muzzle to the nose
  if (dz < 0.032 && l[0] > ex - 0.14 && l[1] > ey - 0.06) return 'stripe'
  // the white muzzle: inside the round envelope and on the muzzle's own skin (its distance)
  const env = Math.hypot((l[0] - WHITE_MUZZLE.c[0]) / WHITE_MUZZLE.r[0], (l[1] - WHITE_MUZZLE.c[1]) / WHITE_MUZZLE.r[1], l[2] / WHITE_MUZZLE.r[2])
  let near = Infinity
  for (const q2 of ctx.muzzle) near = Math.min(near, q2.dist(...p))
  if ((env + jit * 0.8 < 1 && near < WHITE_MUZZLE.skin) || name === 'chin' || name === 'jaw') return 'white'
  if (name === 'cheek' && l[1] < ey - 0.07 && l[0] > -0.06) return 'white'
  return P.grizzle > 0 && hash(Math.round(p[0] * 50), Math.round(p[1] * 50), Math.round(p[2] * 50), 5) < P.grizzle * 0.6 ? 'grizzle' : 'body'
}

/** Region layout. `fp` is the cell's real-size position (tile rows), `p` the build-space one; `jit` is ±half a tile
 * per region cell, for the edges that step. */
function regionOf(D: Design, ctx: PaintCtx, name: string, part: Part, p: V3, fp: V3, jit: number, cell: number): Region {
  const P = ctx.P
  const y = fp[1]
  if (name.startsWith('leg')) {
    if (y < SOLE_Y) return 'pad'
    if (y < GLOVE_ROWS * TILE_H) return 'paw'
    const row = Math.floor((y - GLOVE_ROWS * TILE_H) / (CUFF_ROWS * TILE_H))
    if (row < P.cuffs.length) return P.cuffs[row]!
  }
  if (name === 'earL' || name === 'earR') {
    const e = ctx.ears[name === 'earL' ? 0 : 1]
    const q = sub(p, e.c)
    const rr = Math.hypot(dot(q, e.dir) / e.Ru, dot(q, e.lat) / e.R)
    return rr > EAR_RIM ? 'white' : 'body'
  }
  if (name === 'tail') {
    const info: PartInfo = { t: 0, a: 0, r: 0 }
    ctx.tail.info(...p, info)
    if (info.t >= RINGS.from) {
      const k = Math.min(RINGS.count - 1, Math.floor(((info.t - RINGS.from) / (1 - RINGS.from)) * RINGS.count))
      if (k % 2 === 0) return 'ring0'
      return (['ring1', 'ring2', 'ring3'] as const)[Math.floor(k / 2) % 3]!
    }
  }
  // the bandana: a rolled kerchief striped along the roll; the bib with a hem down its sides and a point
  if (name === 'bandana') {
    const info: PartInfo = { t: 0, a: 0, r: 0 }
    part.info(...p, info)
    return Math.floor(info.t * BANDANA.stripes) % 2 ? 'band2' : 'band1'
  }
  if (name === 'bib') {
    const info: PartInfo = { t: 0, a: 0, r: 0 }
    part.info(...p, info)
    if (info.t > BANDANA.point) return 'band3'
    if (info.a + jit * 0.5 > BANDANA.hem) return 'band4'
    return 'band1'
  }
  if (HEAD_NAMES.has(name)) return faceRegion(D, ctx, name, p, D.hlocal(p), jit)
  // the lighter belly and chest underside (but not round CB's bib: there the chest stays the coat's, so the
  // kerchief's edge reads against it)
  const bibGround = D.S.bandana && (name === 'chest' || name === 'neck') && p[0] > D.S.shoulder.c[0]
  if ((BODY_NAMES.has(name) || name === 'neck') && !bibGround && p[1] + jit * 0.4 < D.S.belly.c[1] - 0.06) return 'belly'
  if ((name === 'chest' || name === 'neck') && !bibGround && p[0] > D.S.chest.c[0] && p[1] < D.S.chest.c[1] + 0.06) return 'belly'
  return P.grizzle > 0 && cell < P.grizzle ? 'grizzle' : 'body'
}

/** Paints the region grid at the real size: each cell's region from the build-space part nearest it. */
function paint(D: Design, ctx: PaintCtx, parts: Part[], min: V3, dims: V3): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const G = MAPACHE_G
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const fp: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        const p = mul(fp, G)
        let best = VOX * 5 * G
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
        const jit = (hash(i, j, k, 1) - 0.5) * TILE_H * G
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(D, ctx, part.name, part, p, fp, jit, hash(i, j, k, 3)))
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
/** root · neck · head · ears · upper legs · lower legs · jaw · paws · tail (base, middle, tip) */
export const BONES = [
  'root',
  'neck',
  'head',
  'earL',
  'earR',
  'upFL',
  'upFR',
  'upBL',
  'upBR',
  'lowFL',
  'lowFR',
  'lowBL',
  'lowBR',
  'jaw',
  'pawFL',
  'pawFR',
  'pawBL',
  'pawBR',
  'tail0',
  'tail1',
  'tail2',
] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 2, 0, 0, 0, 0, 5, 6, 7, 8, 2, 9, 10, 11, 12, 0, 18, 19]
export const NECK_BONE = 1
export const HEAD_BONE = 2
export const JAW_BONE = 13
export const PAW_BONE = 14
export const TAIL_BONE = 18
/** the tail's bones start at these fractions of its length */
const TAIL_SPLIT = [0, 0.3, 0.62]
const NECK_PIVOT = (D: Design): V3 => {
  const n = D.S.neck[0]!
  return [n[0] - 0.02, n[1] - 0.02, 0]
}
const POLL = (D: Design): V3 => D.hat([-0.14, 0.02, 0])

/** a point along the tail's spine at fraction s of its length */
function tailAt(D: Design, s: number): V3 {
  const pts = D.S.tail.map(([x, y]): V3 => [x, y, 0])
  const lens = pts.slice(1).map((b, i) => Math.hypot(...sub(b, pts[i]!)))
  let want = s * lens.reduce((a, b) => a + b, 0)
  for (let i = 0; i < lens.length; i++) {
    if (want <= lens[i]! || i === lens.length - 1) return add(pts[i]!, sub(pts[i + 1]!, pts[i]!), Math.min(1, want / lens[i]!))
    want -= lens[i]!
  }
  return pts[pts.length - 1]!
}

/** skinning groups: parts that move together (body, neck, head, each ear, each leg, the tail) */
const GROUP_OF: Record<string, number> = {
  rump: 0,
  barrel: 0,
  shoulder: 0,
  chest: 0,
  bandana: 0,
  bib: 0,
  neck: 1,
  cranium: 2,
  cheek: 2,
  muzzle: 2,
  pad: 2,
  jaw: 2,
  chin: 2,
  earL: 3,
  earR: 4,
  ...Object.fromEntries(LEGS.map((k, i) => [`leg${k}`, 5 + i] as const)),
  tail: 9,
}
const GROUPS = 10
const SKIN_TAU = 0.03
const NECK_RAMP = { body: [-0.12, 0.3] as [number, number], head: [0.98, 1.12] as [number, number] }

/** Bone weights (all 21) for a build-space point; `jawShare` is how much of the head's weight the jaw takes there. */
function skinner(D: Design, parts: Part[], tail: Part, jawShare: (p: V3) => number) {
  const d = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const e = new Float64Array(GROUPS)
  const N = neckFrame(D)
  const knees = LEGS.map((k) => legPts(D, k)[1]![1])
  const wrists = LEGS.map((k) => legPts(D, k)[2]![1])
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  return (p: V3): Float64Array => {
    d.fill(Infinity)
    for (const q of parts) {
      const g = GROUP_OF[q.name]
      if (g === undefined) continue
      if (dist3(...p, q.bc) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
    }
    let leg = 5
    for (let g = 6; g < 9; g++) if (d[g]! < d[leg]!) leg = g
    for (let g = 5; g < 9; g++) if (g !== leg) d[g] = Infinity
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    const bnh = e[0]! + e[1]! + e[2]!
    const s = N.s(p)
    const toNeck = smooth(NECK_RAMP.body[0], NECK_RAMP.body[1], s)
    const toHead = smooth(NECK_RAMP.head[0], NECK_RAMP.head[1], s)
    const headOwn = e[2]! / (bnh || 1)
    const head = Math.max(toHead, headOwn * smooth(0.97, 1.02, s))
    e[0] = bnh * (1 - toNeck) * (1 - head)
    e[1] = bnh * toNeck * (1 - head)
    e[2] = bnh * head
    w.fill(0)
    for (let g = 0; g < 5; g++) w[g] = e[g]! / sum
    // each leg splits between its upper bone, its lower bone (below the elbow / knee) and its paw (below the wrist)
    for (let i = 0; i < 4; i++) {
      const lw = e[5 + i]! / sum
      const low = smooth(knees[i]! + 0.06, knees[i]! - 0.06, p[1])
      const paw = smooth(wrists[i]! + 0.03, wrists[i]! - 0.03, p[1])
      w[5 + i] = lw * (1 - low)
      w[9 + i] = lw * low * (1 - paw)
      w[PAW_BONE + i] = lw * low * paw
    }
    // the tail along its length
    const tw = e[9]! / sum
    if (tw > 1e-5) {
      tail.info(...p, info)
      const a = smooth(TAIL_SPLIT[1]! - 0.08, TAIL_SPLIT[1]! + 0.08, info.t)
      const b = smooth(TAIL_SPLIT[2]! - 0.08, TAIL_SPLIT[2]! + 0.08, info.t)
      w[TAIL_BONE] = tw * (1 - a)
      w[TAIL_BONE + 1] = tw * a * (1 - b)
      w[TAIL_BONE + 2] = tw * a * b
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

// ── face (build space) ──────────────────────────────────────────────────────
const EYE_SINK = 0.034
const SOCKET = { out: -0.0045, r: 0.0588, k: 0.01 }
/** where the eyes sit: rays from inside the head out to the sides of the brow, turned well forward (a raccoon's eyes
 * look ahead, set at the top of the muzzle's root inside the mask) */
const EYE_FROM: V3 = [0.06, 0.04, 0]
const EYE_DIR: V3 = [0.7, 0.3, 0.64]
/** the mouth, per side: [head-local x, angle below the side direction (rad), groove radius] (the oso's) */
const MOUTH_CTRL: [number, number, number][] = [
  [0.19, -0.72, 0.007],
  [0.22, -0.64, 0.0085],
  [0.25, -0.55, 0.009],
  [0.275, -0.47, 0.009],
  [0.295, -0.4, 0.009],
]
const MOUTH_FRONT = { x: 0.26, th: 1.1, drop: -0.16, steps: 10, r: 0.0085 }
const MOUTH_Y = -0.065
const MOUTH_STEPS = 72
const MOUTH_LINE = { side: -0.0185, front: -0.019 }
const LIP = 0.0095
const LOWER_LIP = { r: 0.015, drop: 0.006, out: 0.007 }
const SLIT_CELLS = 1.5
const SLIT = {
  h: Math.max(0.0105, SLIT_CELLS * MESH_H),
  corner: 0.75,
  grow: 0.32,
  hMax: 0.03,
  depth: 0.05,
  depthCorner: 0.35,
  deepen: 0.06,
  back: 0.2,
  round: 0.02,
  k: 0.008,
  taper: 0.05,
  bowl: 0.45,
  through: [0.02, 0.06] as [number, number],
}
const ROLL = { r: 0.011, up: SLIT.h + 0.004, in: 0.006, k: 0.007 }
const LOW_ROLL = { r: 0.012, over: 0.001, in: 0.006, k: 0.008 }
const JAW_HINGE: V3 = [SLIT.back - 0.02, -0.06, 0]
const JAW_SHUT = 2.3 * SLIT.h
const JAW = { ramp: 0.004, rampBack: 0.05, fade: [SLIT.back - 0.05, SLIT.back + 0.01] as [number, number], deep: { ramp: 0.015, from: 0.02, to: 0.04 } }
/** The ink bands (build space; mapacheInk shrinks them with the mesh). */
const MOUTH_INK: Ink = [
  { below: 0.008, color: [0, 0, 0] },
  { below: 0.0028, color: [0x2e, 0x1c, 0x24] },
  { below: -0.0045, color: [0x1c, 0x16, 0x1a] },
  { below: -0.02, color: [0x12, 0x08, 0x0b] },
  { below: -0.06, color: [0xc2, 0x5e, 0x74] },
]
/** The ink at the real size: the lips' band in the muzzle's white, the mouth, nostrils and nose pad, the ear cups. */
export const mapacheInk = (): Ink =>
  [
    { below: EAR_INK.below, color: PALETTE.earIn },
    { below: MOUTH_INK[0]!.below, color: PALETTE.colors.white.map((c) => c * 0.86) as Rgb },
    ...MOUTH_INK.slice(1),
  ].map((b) => ({ ...b, below: b.below / MAPACHE_G }))
const PAD_INK = { at: 0.004, slope: 4, floor: -0.012 }
const WALL_INK_MIN = -0.045
const WALL_INK = { lip: 0.005, lipTo: [0.014, 0.024] as [number, number], rim: 0.001, dark: [0.4, 0.65] as [number, number] }
const LIP_INK = { value: 0.005, bead: 0.004, lower: 0.02 }
const TONGUE_INK = -0.075
const TONGUE = { from: 0.022, drop: 0.022, k: 0.012 }
/** the canines: where along the mouth line (fractions, the front arc's sides), how far in behind the lips, and how far
 * their roots sit into the roof / floor (build space) */
const TEETH = { at: [0.4, 0.6], inset: 0.016, root: 0.004, length: 0.016, radius: 0.0055 }
/** a tooth (real size): its root, its direction (toward its tip), and whether it rides the jaw */
export interface Tooth {
  p: V3
  dir: V3
  jaw: boolean
}
export const TOOTH = { length: TEETH.length / MAPACHE_G, radius: TEETH.radius / MAPACHE_G }
const NOSTRIL_AT: V3 = [0.8, 0.12, 0.5]
const NOSTRIL_HEAD: V3 = [0.012, 0.01, 0.012]
const NOSTRIL_TAIL: V3 = [0.017, 0.006, 0.0095]

/** Eyes, nostrils and mouth, placed on the plain body field `f` (the oso's face on the raccoon's head). */
function face(D: Design, f: Field, eyeScale: number) {
  const { hat, hdir, hlocal, HK } = D
  const S = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const { p, n } = hitSurface(f, hat(EYE_FROM), hdir([EYE_DIR[0], EYE_DIR[1], EYE_DIR[2] * side]))
    return { p: add(p, n, -EYE_SINK * S), n, up: [0, 1, 0], fwd: norm(hdir([1, 0.1, 0])) }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET.out) * S), r: SOCKET.r * S }))

  const pad = ellipsoid('pad', hat(D.padC), D.hr(PAD.r), 0, D.HEAD_AXES)
  const up = hdir([0, 1, 0])
  const nostrils: Part[] = []
  for (const side of [1, -1]) {
    const { p, n } = hitSurface(f, hat(D.padC), hdir(norm([NOSTRIL_AT[0], NOSTRIL_AT[1], NOSTRIL_AT[2] * side])))
    const along = norm(tangent(add(mul(up, -0.6), [0, 0, side], 1), n))
    const across = cross(n, along)
    nostrils.push(ellipsoid('nostril', add(p, n, 0.002), mul(NOSTRIL_HEAD, HK), 0, [along, across, n]))
    nostrils.push(ellipsoid('nostril', add(add(p, along, 0.016 * HK), n, 0.002), mul(NOSTRIL_TAIL, HK), 0, [along, across, n]))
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
    lower.push(add(add(P, u, -(SLIT.h + LOWER_LIP.drop)), n, r * 0.25 - LIP * 0.3 + LOWER_LIP.out))
    line[i] = add(p, u, -r * 0.45)
  })
  const lips: Part[] = [tube('lip', upper, radii.map((r) => Math.max(LIP, r * 0.8)), 0), tube('lip', lower, radii.map(() => LOWER_LIP.r), 0)]
  const rollLip = tube('lip', roll, roll.map((_, i) => ROLL.r * (0.55 + 0.45 * Math.sin((Math.PI * i) / (roll.length - 1)))), 0)
  const lowRollLip = tube('lip', lowRoll, lowRoll.map((_, i) => LOW_ROLL.r * (0.5 + 0.5 * Math.sin((Math.PI * i) / (lowRoll.length - 1)))), 0)
  const lineTaper = (t: number) => {
    const mid = Math.abs(t - 0.5) * 2
    return MOUTH_LINE.side + (MOUTH_LINE.front - MOUTH_LINE.side) * (1 - smooth(0.12, 0.34, mid)) + 0.012 * smooth(0.8, 1, mid)
  }
  const mouthC: V3 = mul(line.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 1 / line.length)
  const mouthR = Math.max(...line.map((q) => Math.hypot(...sub(q, mouthC)))) + 0.06
  const reachAt = (l: V3) => {
    const pocket = SLIT.depth * (SLIT.depthCorner + (1 - SLIT.depthCorner) * smooth(SLIT.back, SLIT.back + SLIT.deepen, l[0]))
    const t = smooth(SLIT.back + SLIT.through[0], SLIT.back + SLIT.through[1], l[0])
    return pocket + (1 - pocket) * t
  }
  const inkReachAt = (l: V3) => Math.min(SLIT.depth, reachAt(l))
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
    const smax = (a: number, b: number) => -smin(-a, -b, TONGUE.k)
    return smax(smax(TONGUE.drop - below, TONGUE.from + f(...p)), (SLIT.back + 0.03 - l[0]) * HK)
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
      if (Math.hypot(...sub(p, mouthC)) < mouthR + 0.03) {
        for (const l of lips) if (near(l, p, 0.05)) d = smin(d, l.dist(x, y, z), 0.014)
        d = -smin(-d, slit(p), 0.006)
        if (near(rollLip, p, 0.03)) d = smin(d, rollLip.dist(x, y, z), ROLL.k)
        if (near(lowRollLip, p, 0.03)) d = smin(d, lowRollLip.dist(x, y, z), LOW_ROLL.k)
        if (d > -0.01) d = smin(d, tongue(p), 0.006)
      }
      for (const o of nostrils) if (near(o, p, 0.03)) d = -smin(-d, o.dist(x, y, z), 0.006)
      return d
    }
  const inkAt = (p: V3) => {
    const depth = Math.max(0, -f(...p))
    const pd = near(pad, p, 0.04) ? pad.dist(...p) : 1
    let nose = Math.max(PAD_INK.floor, (pd - PAD_INK.at) * PAD_INK.slope - 0.006)
    const o = nearest(nostrils, p, 0.03)
    if (o < 0.03) nose = Math.min(nose, Math.max(-0.035, o * 2 - 0.004 - 2 * depth))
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
    const below = (slitY(l[0], l[2]) - l[1]) * HK
    const onTongue = smooth(0.004, 0, tongue(p)) * smooth(0.9, 0.99, jawShare(p)) * smooth(0.004, 0.009, below)
    return Math.min(wall, WALL_INK_MIN + (TONGUE_INK - WALL_INK_MIN) * onTongue)
  }
  const shadeAt = (p: V3) => {
    if (nearest(nostrils, p, 0.03) > 0.01) return 1
    const k = Math.min(1, Math.max(0, -f(...p) / 0.01))
    return 1 - 0.45 * k * k * (3 - 2 * k)
  }
  const pocketAt = (p: V3) => {
    if (slit(p) >= 0.008) return 0
    const into = -f(...p) / inkReachAt(hlocal(p))
    return smooth(WALL_INK.dark[0] - 0.15, WALL_INK.dark[0], into) * smooth(-0.002, 0.004, tongue(p))
  }
  const nose = hitSurface(f, hat(D.padC), hdir([1, 0, 0])).p
  const front = line[Math.floor(line.length / 2)]!
  // small canines seated inside the lips, either side of the front: upper ones hanging from the roof of the slit,
  // lower ones standing on its floor (shut, the jaw's rest pose buries them in the closed slit; open, they show)
  const teeth: Tooth[] = []
  for (const at of TEETH.at)
    for (const jaw of [false, true]) {
      const i = Math.round(at * (line.length - 1))
      const p = line[i]!
      const n = normals[i]!
      const u = norm(tangent(up, n))
      const q = add(add(p, n, -TEETH.inset), u, jaw ? -SLIT.h : SLIT.h + 2 * TEETH.root)
      teeth.push({ p: q, dir: jaw ? u : mul(u, -1), jaw })
    }
  return { eyes, nose, front, mouth: line, teeth, carve, inkAt, lineAt, shadeAt, jawShare, pocketAt }
}

// ── flaps (real size) ───────────────────────────────────────────────────────
/** the share of sampled flaps kept per bone (BONES order): the back line and rump (root), the cheek ruffs (head), the
 * backs of the upper legs, the tail; none on the neck, ears, jaw, lower legs or paws */
const FLAP_KEEP = [0.08, 0, 0.4, 0, 0, 0.2, 0.2, 0.25, 0.25, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.3, 0.35, 0.35]
/** shape C's tail: crepe flecos all along its outline, longer and lifted */
const FLECOS = { keep: 0.95, scale: 1.75, lift: 1.6 }
const NO_FLAP: Region[] = ['white', 'mask', 'stripe', 'belly', 'pad', 'paw', 'band1', 'band2', 'band3', 'band4']

function bodyFlaps(
  D: Design,
  body: THREE.BufferGeometry,
  tiles: Tiles,
  s: OutlineFlapSettings,
  weights: (fp: V3) => Float64Array,
  avoid: { p: V3; r: number }[],
  color: Record<Region, Rgb>,
  flecos: boolean,
): Flap[][] {
  const G = MAPACHE_G
  const toward = norm([-1, -0.35, 0])
  const isTail = (b: number) => b >= TAIL_BONE
  const flaps = outlineFlaps(
    body,
    flecos ? { ...s, density: s.density * 1.4 } : s,
    (p) => {
      if (avoid.some((a) => dist3(...p, a.p) < a.r)) return null
      const r = regionAt(tiles, p)
      const w = weights(p)
      const b = dominant(w)
      if (NO_FLAP.includes(r) && !(flecos && isTail(b))) return null
      if (w[b]! < (b >= 5 && b <= 8 ? 0.9 : isTail(b) ? 0.6 : 0.95)) return null
      if (b === HEAD_BONE) {
        const l = D.hlocal(mul(p, G))
        if (l[0] > 0.02 || l[1] > 0.02 || Math.abs(l[2]) < 0.1) return null
      }
      if (b >= 5 && b <= 8 && p[1] < (GLOVE_ROWS + 4) * TILE_H) return null
      if (b === 0 && (p[1] * G < D.S.belly.c[1] || p[0] * G > D.S.shoulder.c[0] + 0.1)) return null
      const keep = flecos && isTail(b) ? FLECOS.keep : FLAP_KEEP[b]!
      return hash(Math.round(p[0] * 2393), Math.round(p[1] * 2393), Math.round(p[2] * 2393), 7) < keep ? color[r] : null
    },
    (p) => {
      const b = dominant(weights(p))
      return b >= 5 && b < TAIL_BONE ? [0, -1, 0] : b === HEAD_BONE ? [-0.4, -1, 0] : toward
    },
    17,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const b = dominant(weights(f.p))
    if (b >= 5 && b <= 8 && f.n[0] > -0.3) continue
    if (b === 0 && f.n[1] > 0.7) {
      f.scale *= 0.7
      f.lift *= 0.5
    }
    if (flecos && isTail(b)) {
      f.scale *= FLECOS.scale
      f.lift *= FLECOS.lift
    }
    out[b]!.push(f)
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Mapache {
  /** the whole body (real size), skinned to BONES; it carries `ink`, `inkLine`, `shade` and `planeBias` */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  eyeScale: number
  flaps: Flap[][]
  /** each bone's pivot (rest pose) and the jaw's rest position under the head (slid up to shut the mouth) */
  pivots: V3[]
  jawRest: V3
  /** the front of the mouth between the lips (rest pose): the bite point */
  bite: V3
  /** the fore paws' palms (rest pose): where the food is held */
  palms: [V3, V3]
  mouth: V3[]
  /** the canines (rest pose) */
  teeth: Tooth[]
  /** the lowest point of the body's own skin (the root's), turned about the hind hips by SEAT_STEP × i rad: how far
   * the body sinks to sit on the ground at that turn (see MapachePose.seat) */
  seatY: number[]
}

/** the seat table's step (rad) and length */
const SEAT_STEP = 0.05
const SEAT_N = 33

/** The lowest root-held vertex at each turn about the hind hip (real size, the simplified mesh). */
function seatTable(body: THREE.BufferGeometry, hip: V3): number[] {
  const pos = body.attributes.position as THREE.BufferAttribute
  const si = body.attributes.skinIndex as THREE.BufferAttribute
  const sw = body.attributes.skinWeight as THREE.BufferAttribute
  const out: number[] = []
  for (let k = 0; k < SEAT_N; k++) {
    const a = k * SEAT_STEP
    const c = Math.cos(a)
    const s = Math.sin(a)
    let y = Infinity
    for (let i = 0; i < pos.count; i++) {
      if (si.getX(i) !== 0 || sw.getX(i) < 0.6) continue
      const dx = pos.getX(i) - hip[0]
      const dy = pos.getY(i) - hip[1]
      y = Math.min(y, hip[1] + dx * s + dy * c)
    }
    out.push(y)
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
  min[2] = Math.max(min[2]!, -0.62)
  max[2] = Math.min(max[2]!, 0.62)
  return { min, max }
}

const FACE_BIAS = 0.6
const EAR_BIAS = 0.5

export function buildMapache(flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null, variant: MapacheVariant = 'CB'): Mapache {
  const G = MAPACHE_G
  const D = design(variant)
  const P = PALETTE
  const eyeScale = D.S.eye * D.HK
  const ears = [earPart(D, 1), earPart(D, -1)] as const
  let core = bodyParts(D, ears)
  const legs = LEGS.map((k) => legPart(D, k))
  if (D.S.bandana) core = [...core, ...bandanaParts(D, mapacheField(core, legs))]
  const parts = [...core, ...legs]
  const tail = core.find((q) => q.name === 'tail')!
  const plain = mapacheField(core, legs)
  const { eyes, nose, front, mouth, teeth, carve, inkAt, lineAt, shadeAt, jawShare, pocketAt } = face(D, plain, eyeScale)
  const f = carve(plain)
  const b = bounds(parts, 0.04)
  const body = surfaceNets(f, b.min, b.max, MESH_H)
  const weights = skinner(D, parts, tail, jawShare)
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
    let k = inkAt(p)
    for (const e of ears) if (dist3(...p, e.solid.bc) < e.solid.br + 0.02) k = Math.min(k, EAR_INK.value + EAR_INK.slope * Math.max(0, hollowDist(e, p) + 0.0004))
    ink[i] = k / G
    const ln = lineAt(p)
    inkLine.set([ln[0] / G, ln[1] / G, ln[2] / G, ln[3] / G], i * 4)
    let sh = shadeAt(p)
    for (const e of ears) {
      if (dist3(...p, e.solid.bc) > e.solid.br) continue
      const t = Math.min(1, Math.max(0, -e.solid.dist(...p) / 0.03))
      sh = Math.min(sh, 1 - 0.3 * t * t * (3 - 2 * t))
    }
    shade[i] = sh
    const w = weights(p)
    const n: V3 = [nrm.getX(i), nrm.getY(i), nrm.getZ(i)]
    const l = D.hlocal(p)
    const upH = dot(n, D.HEAD_AXES[1])
    const faceB = FACE_BIAS * (w[HEAD_BONE]! + w[JAW_BONE]!) * smooth(0.02, 0.12, l[0]) * smooth(-0.35, 0.05, upH)
    bias[i * 3] = faceB
    for (const [ei, e] of ears.entries()) {
      if (dist3(...p, e.solid.bc) > e.solid.br) continue
      bias[i * 3] = bias[i * 3]! + EAR_BIAS * w[3 + ei]! * smooth(-0.1, 0.3, n[0])
    }
    bias[i * 3 + 2] = 0.7 * faceB + 0.3 * w[NECK_BONE]!
    const pk = pocketAt(p)
    if (pk > 0) {
      const q = norm(add(mul(n, 1 - pk), pocketNormal, pk))
      nrm.setXYZ(i, q[0], q[1], q[2])
    }
    lock[i] = Math.hypot(ln[0], ln[1], ln[2]) < 0.035 || (k < 0.008 && dist3(...p, front) < 0.18 * D.HK) ? 1 : 0
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  body.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  addSkin(body, weights)
  // to the real size: everything after this (the paint, the flaps, the simplifier) works at the fox's scale
  body.scale(1 / G, 1 / G, 1 / G)
  const fmin = mul(b.min, 1 / G)
  const fmax = mul(b.max, 1 / G)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((fmax[i]! - fmin[i]!) / VOX) + 1) as V3
  const ctx: PaintCtx = { P, muzzle: parts.filter((q) => MUZZLE_NAMES.has(q.name)), eye: D.hlocal(eyes[0]!.p), ears, tail }
  const tiles = paint(D, ctx, parts, fmin, dims)
  const real = (p: V3) => mul(p, 1 / G)
  const fEyes: EyeSpec[] = eyes.map((e) => ({ ...e, p: real(e.p) }))
  const fEyeScale = eyeScale / G
  const avoid = [...fEyes.map((e) => ({ p: e.p, r: 0.1 * fEyeScale })), { p: real(nose), r: 0.16 / G }, ...mouth.map((p) => ({ p: real(p), r: 0.05 / G }))]
  const flaps = bodyFlaps(D, body, tiles, flapSettings, (fp) => weights(mul(fp, G)), avoid, P.colors, D.S.bandana)
  const pivots: V3[] = (
    [
      [0, 0, 0],
    NECK_PIVOT(D),
    POLL(D),
    ears[0].base,
    ears[1].base,
    ...LEGS.map((k) => legPts(D, k)[0]!),
    ...LEGS.map((k) => legPts(D, k)[1]!),
    D.hat(JAW_HINGE),
    ...LEGS.map((k) => legPts(D, k)[2]!),
    ...TAIL_SPLIT.map((s) => tailAt(D, s)),
    ] as V3[]
  ).map(real)
  const jawRest = real(add(sub(D.hat(JAW_HINGE), POLL(D)), D.hdir([0, 1, 0]), JAW_SHUT))
  const palms = (['FL', 'FR'] as const).map((k) => {
    const pp = pawParts(D, k)
    return real(add(pp.c, pp.fwd, pp.len * 0.6))
  }) as [V3, V3]
  const final = simplify ? simplifyMesh(body, simplify, lock) : body
  return {
    body: final,
    seatY: seatTable(final, pivots[7]!),
    tiles,
    eyes: fEyes,
    eyeScale: fEyeScale,
    flaps,
    pivots,
    jawRest,
    bite: real(front),
    palms,
    mouth: mouth.map(real),
    teeth: teeth.map((t) => ({ ...t, p: real(t.p) })),
  }
}

// ── pose (real size) ────────────────────────────────────────────────────────
export interface MapachePose {
  /** whole-body bob (world units), breath (a tiny swell), and the body's roll (rad, + = leaning to its left) */
  bob: number
  breath: number
  roll: number
  /** the body's turn about the hind hips (rad, + = the front up: a nose-up pitch, sitting, standing), and how far the
   * whole body sinks (world units, + = down: onto the haunches) */
  rear: number
  drop: number
  /** 0 … 1: the body sinks until its rump sits on the ground (sitting); at 0 it only rises clear of the ground */
  seat: number
  /** neck raise and head nod (rad, + = up), head turn (+ = toward its left) */
  neck: number
  nod: number
  headYaw: number
  /** per ear [left, right]: tip back and tip out (rad) */
  earBack: [number, number]
  earOut: [number, number]
  /** per leg FL, FR, BL, BR: swing at the shoulder / hip (+ = forward), bend at the elbow / knee (+ = paw back), and
   * the paw's turn at the wrist / heel (+ = toes up) */
  hip: [number, number, number, number]
  knee: [number, number, number, number]
  paw: [number, number, number, number]
  /** the fore legs drawn in toward the midline (rad): the hands meet in front of the chest */
  foreIn: number
  /** the hind legs solved to keep their feet flat on the ground (0 = off … 1), the feet `hindFwd` forward of where they
   * stand at rest (world units) */
  plant: number
  hindFwd: number
  /** 0 … 1: the fore paws reach (two-joint IK) to just under the lips, wherever the head is (the eat clip's bites) */
  reach: number
  /** the tail, per bone (base, middle, tip): lift (rad, + = up) and sway (+ = toward its left) */
  tailLift: [number, number, number]
  tailYaw: [number, number, number]
  /** the jaw: open (rad, + = the lower lip drops) and a sideways grind */
  jaw: number
  jawSide: number
}

export const FROZEN: MapachePose = {
  bob: 0,
  breath: 1,
  roll: 0,
  rear: 0,
  drop: 0,
  neck: 0,
  nod: 0,
  headYaw: 0,
  earBack: [0, 0],
  earOut: [0, 0],
  hip: [0, 0, 0, 0],
  knee: [0, 0, 0, 0],
  paw: [0, 0, 0, 0],
  foreIn: 0,
  plant: 0,
  hindFwd: 0,
  seat: 0,
  reach: 0,
  tailLift: [0, 0, 0],
  tailYaw: [0, 0, 0],
  jaw: 0,
  jawSide: 0,
}

/** How much of each motion (1 = as designed) and the rate (× the clip's). */
export interface MapacheAmount {
  legs: number
  head: number
  ears: number
  tail: number
  bob: number
  rate: number
}
export const MAPACHE_AMOUNT: MapacheAmount = { legs: 1, head: 1, ears: 1, tail: 1, bob: 1, rate: 1 }

/** one stride (s): a quick waddle */
const STRIDE = 0.86
/** leg phases (FL, FR, BL, BR): a lateral-sequence walk (left hind, left fore, right hind, right fore) */
const LEG_PHASE = [-Math.PI / 2, Math.PI / 2, 0, Math.PI]

/**
 * The walk on the spot: a waddling plantigrade walk. Each leg swings from the shoulder / hip; while it bears weight the
 * elbow / knee turns against the swing so the paw stays flat, and on the forward swing it folds back, lifting the paw.
 * The rump bobs over the hind legs (a pitch), the body rolls side to side, the low head swings, the tail sways.
 */
export function walkPose(t: number, headYaw = 0, a: MapacheAmount = MAPACHE_AMOUNT): MapachePose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  const hip = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.34 : 0.3) * Math.sin(ph + o)) as MapachePose['hip']
  const fold = LEG_PHASE.map((o) => Math.max(0, Math.cos(ph + o)) ** 1.4)
  const knee = LEG_PHASE.map((o, i) => hip[i]! + a.legs * (i < 2 ? 1.2 : 1.0) * fold[i]!) as MapachePose['knee']
  // the paw stays flat while planted and nearly level through the swing (toes a little down), so it never dips
  const paw = knee.map((k, i) => 0.85 * (k - hip[i]!)) as MapachePose['paw']
  const breath = Math.sin((2 * Math.PI * t) / 3.2)
  const sway = (lag: number, amp: number) => a.tail * amp * Math.sin(ph - lag)
  // the rump bobs: the body pitches nose-up and down a little with each hind step (about the hind hips), and rolls;
  // the body rises by what either would push the fore paws or the low side's paws into the ground
  const rear = a.bob * 0.022 * Math.sin(2 * ph + 0.6)
  const roll = -a.bob * 0.05 * Math.sin(ph + Math.PI / 4)
  return {
    ...FROZEN,
    bob: 0.6 * Math.max(0, -rear) + 0.12 * Math.abs(roll),
    breath: 1 + 0.008 * breath,
    roll,
    rear,
    neck: a.head * (-0.04 + 0.04 * Math.sin(2 * ph + 1.1)),
    nod: a.head * 0.06 * Math.sin(2 * ph + 0.3),
    headYaw: headYaw + a.head * 0.12 * Math.sin(ph + 0.4),
    earBack: [a.ears * 0.05 * Math.sin(2 * ph - 0.6), a.ears * 0.05 * Math.sin(2 * ph - 0.2)],
    earOut: [a.ears * 0.04 * Math.sin(2 * ph - 1.2), a.ears * 0.04 * Math.sin(2 * ph - 0.9)],
    hip,
    knee,
    paw,
    tailLift: [a.tail * (0.04 + 0.03 * Math.sin(2 * ph)), a.tail * 0.03 * Math.sin(2 * ph - 0.6), a.tail * 0.03 * Math.sin(2 * ph - 1.2)],
    tailYaw: [sway(0.3, 0.12), sway(0.9, 0.16), sway(1.5, 0.22)],
  }
}

const flick = (t: number, period: number, at: number) => {
  const x = ((t % period) / period - at) * period
  return x > 0 ? Math.exp(-x * 5) * Math.min(1, x * 18) : 0
}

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

const sniff = (t: number, on: number) => on * 0.03 * Math.max(0, Math.sin(2 * Math.PI * 5.5 * t))

/**
 * Sitting on the haunches (idle and eat): the body turned up about the hind hips and sunk until the rump sits on the
 * ground, the hind feet planted flat in front of it, the tail lying back along the ground, the head levelled. `hands`
 * places the fore paws: 0 together in front of the belly (washing), 1 up at the mouth.
 */
export const SIT = { rear: 1.1, fwd: 0.08 }
/** the hands (fore legs) and the head for washing (low, the head dipped to watch) and at the mouth (worked out by
 * forward kinematics on the rig: the palms' midpoint just under the lips with the muzzle tipped down to it) */
const HANDS = {
  low: { hip: 0.15, knee: 0.55, paw: 0.4, foreIn: 0.16, neck: -0.3, nod: -0.5 },
  mouth: { hip: 0.64, knee: 0.58, paw: 0.6, foreIn: 0.22, neck: 0.1, nod: -0.62 },
}
function sitPose(hands: number, a: MapacheAmount): MapachePose {
  const lerp = (x: number, y: number) => x + (y - x) * hands
  const L = HANDS.low
  const M = HANDS.mouth
  const hip = a.legs * lerp(L.hip, M.hip)
  const knee = a.legs * lerp(L.knee, M.knee)
  const paw = lerp(L.paw, M.paw)
  return {
    ...FROZEN,
    rear: SIT.rear,
    seat: 1,
    plant: 1,
    reach: hands,
    hindFwd: SIT.fwd,
    neck: a.head * lerp(L.neck, M.neck),
    nod: a.head * lerp(L.nod, M.nod),
    hip: [hip, hip, 0, 0],
    knee: [knee, knee, 0, 0],
    paw: [paw, paw, 0, 0],
    foreIn: lerp(L.foreIn, M.foreIn),
    tailLift: [SIT.rear + 0.42, 0.2, 0.1],
  }
}

/** Sitting up on its haunches, rubbing its hands together, looking round (blinks: blinkAt). */
export function idlePose(t: number, headYaw = 0, a: MapacheAmount = MAPACHE_AMOUNT): MapachePose {
  const u = t % 9
  const looks: [number, number][] = [
    [0, 0],
    [0.45, 0.05],
    [0.45, 0.05],
    [-0.4, 0.0],
    [0, 0.0],
  ]
  const hold = 1.8
  const i = Math.floor(u / hold)
  const k = Math.min(1, (u - i * hold) / 0.6)
  const ease = k * k * (3 - 2 * k)
  const from = looks[(i + looks.length - 1) % looks.length]!
  const to = looks[i % looks.length]!
  const look = [from[0] + (to[0] - from[0]) * ease, from[1] + (to[1] - from[1]) * ease]
  const lift = keyed(
    [
      [5.2, 0],
      [5.6, 1],
      [7.0, 1],
      [7.5, 0],
    ],
    u,
  )
  const breath = Math.sin((2 * Math.PI * t) / 3.0)
  const fl = [flick(t, 3.3, 0.25), flick(t, 4.7, 0.65)]
  const base = sitPose(0.25, a)
  // rubbing: the hands circle against each other, out of step
  const rub = 2 * Math.PI * 2.2 * t
  const r0 = a.legs * 0.09 * Math.sin(rub)
  const r1 = a.legs * 0.09 * Math.sin(rub + Math.PI)
  return {
    ...base,
    reach: 0,
    bob: a.bob * -0.002 * (1 - breath),
    breath: 1 + a.bob * 0.014 * breath,
    neck: base.neck + a.head * (0.02 * breath + look[1]! + 0.1 * lift),
    nod: base.nod + a.head * (0.2 * lift + sniff(t, lift)),
    headYaw: headYaw * 0.3 + a.head * look[0]! * (1 - lift),
    earBack: [a.ears * (0.5 * fl[0]! - 0.1 * lift), a.ears * (0.5 * fl[1]! - 0.1 * lift)],
    earOut: [a.ears * 0.25 * fl[0]!, a.ears * 0.25 * fl[1]!],
    hip: [base.hip[0] + r0, base.hip[1] + r1, 0, 0],
    knee: [base.knee[0] - r0 * 0.6, base.knee[1] - r1 * 0.6, 0, 0],
    paw: [base.paw[0] + 0.5 * Math.cos(rub) * a.legs * 0.2, base.paw[1] - 0.5 * Math.cos(rub) * a.legs * 0.2, 0, 0],
    tailLift: [base.tailLift[0], base.tailLift[1], base.tailLift[2] + a.tail * 0.18 * flick(t, 2.9, 0.4)],
    tailYaw: [0.1 * a.tail * Math.sin(t * 0.7), 0.15 * a.tail * Math.sin(t * 0.7 - 0.5), 0.2 * a.tail * Math.sin(t * 0.7 - 1)],
  }
}

/** one feed (s): washing the fruit between the hands, up to the mouth, three bites, chewing, back down */
export const EAT = 8.4
/** the washing (s), the lift to the mouth, the bites' times, and back down */
export const WASH = [0.2, 3.1] as const
export const LIFT = [3.1, 3.8] as const
export const BITES = [4.1, 4.9, 5.7]
export const LOWER = [7.0, 7.8] as const
const JAW_OPEN = { bite: 0.56, chew: 0.12 }

/**
 * Eating a paper fruit, sitting up: the raccoon 'washes' it, rubbing it between its hands low in front of its belly
 * with its head dipped to watch (–3.1 s), lifts it to its mouth (–3.8 s), opens wide and bites three times (each a
 * wide open, a snap shut and a tug back), chews with a sideways grind, then lowers its hands (–7.8 s).
 */
export function eatPose(t: number, headYaw = 0, a: MapacheAmount = MAPACHE_AMOUNT): MapachePose {
  const u = (t * a.rate) % EAT
  const up = keyed(
    [
      [LIFT[0], 0],
      [LIFT[1], 1],
      [LOWER[0], 1],
      [LOWER[1], 0],
    ],
    u,
  )
  const base = sitPose(up, a)
  const washing = smooth(WASH[0], WASH[0] + 0.3, u) * (1 - smooth(WASH[1] - 0.3, WASH[1], u))
  const rub = 2 * Math.PI * 2.6 * u
  const r0 = a.legs * 0.12 * washing * Math.sin(rub)
  const r1 = a.legs * 0.12 * washing * Math.sin(rub + Math.PI)
  let bite = 0
  let tug = 0
  for (const at of BITES) {
    const x = u - at
    if (x < -0.35 || x > 0.7) continue
    bite = Math.max(bite, x < 0 ? smooth(-0.35, 0, x) : 1 - smooth(0.2, 0.36, x))
    tug = Math.max(tug, smooth(0.25, 0.38, x) * (1 - smooth(0.38, 0.7, x)))
  }
  const chewOn = smooth(6.1, 6.3, u) * (1 - smooth(6.9, 7.1, u))
  const cp = 2 * Math.PI * 2.2 * (u - 6.1)
  const chewOpen = chewOn * (0.5 - 0.5 * Math.cos(cp))
  const grind = chewOn * Math.sin(cp - 0.8)
  const breath = Math.sin((2 * Math.PI * t) / 3.0)
  // watching the hands while washing (head dipped); meeting the fruit at the mouth
  const look = washing * (1 - up)
  return {
    ...base,
    bob: a.bob * -0.002 * (1 - breath),
    breath: 1 + a.bob * 0.012 * breath,
    neck: base.neck + a.head * (-0.12 * look + 0.04 * tug),
    nod: base.nod + a.head * (-0.3 * look - 0.1 * up + 0.08 * tug + 0.04 * chewOn),
    headYaw: headYaw * 0.2 + a.head * (0.05 * tug + 0.04 * grind),
    earBack: [a.ears * 0.1 * up, a.ears * 0.1 * up],
    earOut: [a.ears * 0.06 * look, a.ears * 0.06 * look],
    hip: [base.hip[0] + r0 - 0.06 * tug, base.hip[1] + r1 - 0.06 * tug, 0, 0],
    knee: [base.knee[0] - r0 * 0.5, base.knee[1] - r1 * 0.5, 0, 0],
    jaw: a.head * (JAW_OPEN.bite * bite + JAW_OPEN.chew * chewOpen),
    jawSide: a.head * 0.06 * grind,
  }
}

/** one stand (s): up, peering round, down, a pause */
export const STAND = 6.6
/** how far it rears (rad), and the fore paws held up in front of the chest */
const REAR = { up: 1.3, foreHip: 0.55, foreKnee: 1.35, forePaw: 0.9, drop: 0.016 }

/**
 * Standing up on the hind legs to peer round: the raccoon rears onto its flat hind feet (–1.2 s), the hands held up in
 * front of its chest, the tail propping it behind; it peers left and right with its nose up (–4.6 s), then drops back
 * onto all fours (–5.7 s).
 */
export function standPose(t: number, headYaw = 0, a: MapacheAmount = MAPACHE_AMOUNT): MapachePose {
  const u = (t * a.rate) % STAND
  const up = keyed(
    [
      [0.2, 0],
      [1.2, 1],
      [4.6, 1],
      [5.6, 0],
    ],
    u,
  )
  const r = REAR.up * up * a.legs
  const sn = keyed(
    [
      [1.1, 0],
      [1.5, 1],
      [4.3, 1],
      [4.7, 0],
    ],
    u,
  )
  const look = sn * 0.5 * Math.sin(2 * Math.PI * 0.3 * (u - 1.5))
  const land = smooth(5.3, 5.5, u) * (1 - smooth(5.5, 6.0, u))
  return {
    ...FROZEN,
    bob: -a.bob * 0.01 * land,
    breath: 1 + 0.01 * Math.sin((2 * Math.PI * t) / 3.2),
    rear: r,
    drop: REAR.drop * up,
    plant: up > 0 ? 1 : 0,
    hindFwd: 0.027 * up,
    neck: a.head * (-0.5 * r + 0.08 * sn),
    nod: a.head * (-0.45 * r + 0.22 * sn + sniff(t, sn)),
    headYaw: headYaw * (1 - up) + a.head * look,
    earBack: [a.ears * -0.12 * sn, a.ears * -0.12 * sn],
    earOut: [a.ears * -0.06 * sn, a.ears * -0.06 * sn],
    hip: [REAR.foreHip * up, REAR.foreHip * up, 0, 0],
    knee: [REAR.foreKnee * up, REAR.foreKnee * up, 0, 0],
    paw: [REAR.forePaw * up, REAR.forePaw * up, 0, 0],
    foreIn: 0.12 * up,
    tailLift: [r - a.tail * 0.02 * up, a.tail * 0.22 * up, a.tail * 0.2 * up],
    tailYaw: [0, 0, a.tail * 0.15 * sn * Math.sin(2 * Math.PI * 0.6 * u)],
  }
}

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

/** z-angle of a 2D vector */
const ang = (x: number, y: number) => Math.atan2(y, x)

/** Sets the rig's bones (in BONES order) to a pose; `rig` is the model's pivots and the jaw's rest. */
/** where the palms reach to with `reach`: this far from the bite point (real size, model space) */
const REACH_AT: V3 = [0.005, -0.068, 0]
const ccd = { j: new THREE.Vector3(), e: new THREE.Vector3(), t: new THREE.Vector3(), ax: new THREE.Vector3(), q: new THREE.Quaternion(), a: new THREE.Vector3(), b: new THREE.Vector3() }

/** Sets the rig's bones (in BONES order) to a pose; `rig` is the model's pivots, the jaw's rest, the bite point, the
 * palms and the seat table. */
export function applyPose(bones: THREE.Bone[], pose: MapachePose, rig: { pivots: V3[]; jawRest: V3; bite: V3; palms: [V3, V3]; seatY: number[] }) {
  const P = rig.pivots
  const [root, neck, head, earL, earR] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  // rearing / sitting turns the body about the hind hips, and the body sinks by `drop`
  const hp = P[7]!
  const c = Math.cos(pose.rear)
  const s = Math.sin(pose.rear)
  // the seat: sink onto the rump (seat 1), or at least keep the rump clear of the ground
  const sk = Math.min(SEAT_N - 1.001, Math.max(0, pose.rear / SEAT_STEP))
  const i0 = Math.floor(sk)
  const low = rig.seatY[i0]! + (rig.seatY[i0 + 1]! - rig.seatY[i0]!) * (sk - i0)
  const sink = pose.seat * low + (1 - pose.seat) * Math.min(0, low)
  const dy = pose.bob - pose.drop - sink
  root.position.set(hp[0] - (hp[0] * c - hp[1] * s), hp[1] - (hp[0] * s + hp[1] * c) + dy, 0)
  root.rotation.set(pose.roll, 0, pose.rear)
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  neck.rotation.set(0, 0, pose.neck)
  head.rotation.set(0, -pose.headYaw, pose.nod, 'YZX')
  earL.rotation.set(pose.earOut[0], 0, pose.earBack[0])
  earR.rotation.set(-pose.earOut[1], 0, pose.earBack[1])
  for (let i = 0; i < 4; i++) {
    const side = i % 2 === 0 ? 1 : -1
    let up = pose.hip[i]!
    let low = -pose.knee[i]!
    let paw = pose.paw[i]!
    if (i >= 2 && pose.plant > 0) {
      // two-bone IK in the side plane: the hip where the body puts it, the heel at its rest spot (+ hindFwd), the
      // knee forward, the foot flat
      const H = [hp[0], hp[1] + dy]
      const K0 = P[9 + i]!
      const F0 = P[PAW_BONE + i]!
      const L1 = Math.hypot(K0[0] - hp[0], K0[1] - hp[1])
      const L2 = Math.hypot(F0[0] - K0[0], F0[1] - K0[1])
      const T = [F0[0] + pose.hindFwd, F0[1]]
      const tx = T[0]! - H[0]!
      const ty = T[1]! - H[1]!
      const d = Math.min(L1 + L2 - 1e-4, Math.max(Math.abs(L1 - L2) + 1e-4, Math.hypot(tx, ty)))
      const a = Math.acos(Math.min(1, Math.max(-1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))))
      const thigh = ang(tx, ty) + a
      const kx = H[0]! + L1 * Math.cos(thigh)
      const ky = H[1]! + L1 * Math.sin(thigh)
      const shin = ang(T[0]! - kx, T[1]! - ky)
      const thigh0 = ang(K0[0] - hp[0], K0[1] - hp[1])
      const shin0 = ang(F0[0] - K0[0], F0[1] - K0[1])
      const p1 = thigh - thigh0
      const p2 = shin - shin0
      const k = pose.plant
      up = up + (p1 - pose.rear - up) * k
      low = low + (p2 - p1 - low) * k
      paw = paw + (-p2 - paw) * k
    }
    bones[5 + i]!.rotation.set(i < 2 ? pose.foreIn * side : 0, 0, up, 'XYZ')
    bones[9 + i]!.rotation.set(0, 0, low)
    bones[PAW_BONE + i]!.rotation.set(0, 0, paw)
  }
  bones[JAW_BONE]!.position.set(...rig.jawRest)
  bones[JAW_BONE]!.rotation.set(0, pose.jawSide, -pose.jaw, 'YZX')
  for (let j = 0; j < 3; j++) bones[TAIL_BONE + j]!.rotation.set(0, pose.tailYaw[j]!, -pose.tailLift[j]!, 'YZX')
  if (pose.reach > 0) reachHands(bones, pose.reach, rig)
}

/** The fore paws reach for a point just under the lips: a few rounds of cyclic coordinate descent on the elbow and the
 * shoulder (about their own z: the side plane), from the pose's angles, blended in by `k`. */
function reachHands(bones: THREE.Bone[], k: number, rig: { pivots: V3[]; bite: V3; palms: [V3, V3] }) {
  const P = rig.pivots
  const root = bones[0]!
  root.updateMatrixWorld(true)
  const C = ccd
  // the target (world): the bite point riding the head, moved by REACH_AT in the model's space
  const head = bones[HEAD_BONE]!
  C.t.set(rig.bite[0] - P[HEAD_BONE]![0], rig.bite[1] - P[HEAD_BONE]![1], rig.bite[2] - P[HEAD_BONE]![2]).applyMatrix4(head.matrixWorld)
  const parent = root.parent
  if (parent) parent.worldToLocal(C.t)
  C.t.add(C.a.set(...REACH_AT))
  if (parent) parent.localToWorld(C.t)
  for (let i = 0; i < 2; i++) {
    const up = bones[5 + i]!
    const lowB = bones[9 + i]!
    const paw = bones[PAW_BONE + i]!
    const from = [up.rotation.z, lowB.rotation.z]
    const palm = rig.palms[i]!
    for (let it = 0; it < 10; it++)
      for (const joint of [lowB, up]) {
        joint.getWorldPosition(C.j)
        C.e.set(palm[0] - P[PAW_BONE + i]![0], palm[1] - P[PAW_BONE + i]![1], palm[2] - P[PAW_BONE + i]![2]).applyMatrix4(paw.matrixWorld)
        joint.getWorldQuaternion(C.q)
        C.ax.set(0, 0, 1).applyQuaternion(C.q)
        C.a.copy(C.e).sub(C.j)
        C.a.addScaledVector(C.ax, -C.a.dot(C.ax))
        C.b.copy(C.t).sub(C.j)
        C.b.addScaledVector(C.ax, -C.b.dot(C.ax))
        const turn = Math.atan2(C.ax.dot(C.e.crossVectors(C.a, C.b)), C.a.dot(C.b))
        joint.rotation.z += turn
        // the elbow only bends one way (the forearm up and forward of the upper arm)
        if (joint === lowB) lowB.rotation.z = Math.min(0.2, Math.max(-2.6, lowB.rotation.z))
        joint.updateMatrixWorld(true)
      }
    up.rotation.z = from[0]! + (up.rotation.z - from[0]!) * k
    lowB.rotation.z = from[1]! + (lowB.rotation.z - from[1]!) * k
  }
}
