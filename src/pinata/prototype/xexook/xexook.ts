// PROTOTYPE — el xexook, an alebrije sea-monster for the piñata garden (after the user's own papier-mâché figure,
// docs/reference/animals/xexook/user-*.jpg): a mantis-shrimp body, a giant clam for a head and three goblin-shark heads
// on long necks rising out of the clam's open mouth, a hydra. Built procedurally once, then posed by bones.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a long, low mantis-shrimp body of soft overlapping plates
//             (a thorax and six abdominal plates, each tilted so its back rim stands over the next: sculpted ridges, one
//             body), three pairs of thin walking legs under the thorax, a row of paddle swimmerets under the abdomen, a
//             flat three-lobed tail fan, a Z-folded raptorial claw either side, the clam (two hollow ribbed valves with
//             a scalloped gape, the upper one hinged open at the back like a fan), three long necks curling out of the
//             lower valve's bowl like a three-headed dragon's (each a smooth spline) and a goblin shark's head on each (a long flat blade snout over a jaw hung low; the mouth a slab cut
//             right through between the jaws, sockets for two eyes each).
//             Xexook space: +x forward, +y up (the ground is y = 0), +z the xexook's left.
//   regions — a 3D grid of band regions painted per part (../paper/tileMaterial.ts lays paper tiles over it).
//   decals  — the alebrije's painted pattern, drawn per fragment over the tiles (see XexookStage's decal patch, the
//             cíclope's technique): each vertex carries a decal's own 2D coordinates and its id, so the chevrons down
//             the back, the dots, the claws' scale net, the tail fan's two big eyes and the sharks' needle teeth are
//             crisp at any mesh size; the clam's scalloped rim is one such band too.
//   ink     — the clam's inside and the sharks' mouths, near black (per fragment: their edges follow the form).
//   skin    — weighted to the bones (root, three abdomen bones and the fan, four per neck + head + jaw, three per claw,
//             two per leg, one per swimmeret pair) by nearness to each group of parts; only the nearest neck, claw
//             and leg count (no webs); each jaw takes what lies under its mouth's slab.
//   flaps   — tile-sized paper flaps at the silhouette only: the plates' top outline.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** Paper tile size — the fox's paper (built in fox units, standing on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size. */
const MESH_H = 0.011
/** The body's simplification: the decals' ids weigh heavily, so a triangle never spans two decals, and the ink holds
 * the clam's dark edges (its inside isn't pinned: pinned, its hollows kept 12k triangles of plain black). Looser than
 * the cerdo's 0.006: at this long body's size it keeps 30k triangles, not 44k, and looks the same. */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.01, weights: { normal: 3, decal: 6, ink: 3 } }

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
const mirror = (p: V3): V3 => [p[0], p[1], -p[2]]
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k)
const hex = (h: number): Rgb => [(h >> 16) & 255, (h >> 8) & 255, h & 255]
/** rotate v about unit axis k by angle a (Rodrigues) */
const rot = (v: V3, k: V3, a: number): V3 => {
  const c = Math.cos(a)
  const s = Math.sin(a)
  return add(add(mul(v, c), cross(k, v), s), k, dot(k, v) * (1 - c))
}
/** a Catmull-Rom curve through `pts`, `n` points per span (the ends held) */
const spline = (pts: V3[], n: number): V3[] => {
  const out: V3[] = [pts[0]!]
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)]!
    const p1 = pts[i]!
    const p2 = pts[i + 1]!
    const p3 = pts[Math.min(pts.length - 1, i + 2)]!
    const steps = Math.max(2, Math.round(n / (pts.length - 1)))
    for (let k = 1; k <= steps; k++) {
      const t = k / steps
      const t2 = t * t
      const t3 = t2 * t
      out.push([0, 1, 2].map((j) => 0.5 * (2 * p1[j]! + (p2[j]! - p0[j]!) * t + (2 * p0[j]! - 5 * p1[j]! + 4 * p2[j]! - p3[j]!) * t2 + (3 * p1[j]! - p0[j]! - 3 * p2[j]! + p3[j]!) * t3)) as V3)
    }
  }
  return out
}
/** radii given at evenly spaced stations, resampled to a spline's points (the same count `spline` makes) */
const resample = (r: number[], n: number): number[] => {
  const spans = r.length - 1
  const steps = Math.max(2, Math.round(n / spans))
  const count = spans * steps + 1
  return Array.from({ length: count }, (_, i) => {
    const x = (i / (count - 1)) * spans
    const k = Math.min(spans - 1, Math.floor(x))
    return r[k]! + (r[k + 1]! - r[k]!) * (x - k)
  })
}
/** an ellipsoid's distance bound at local q (radii r) */
const ellD = (q: V3, r: V3) => {
  const k0 = Math.hypot(q[0] / r[0], q[1] / r[1], q[2] / r[2])
  const k1 = Math.hypot(q[0] / (r[0] * r[0]), q[1] / (r[1] * r[1]), q[2] / (r[2] * r[2]))
  return k1 < 1e-9 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1
}

// ── the shape ───────────────────────────────────────────────────────────────
/** The plates, front to back: the thorax (the carapace) and six abdominal plates: centre, half-length, half-height,
 * half-width. Widest mid-body, tapering to the tail; each tilted (PLATE_TILT) so its back rim stands over the next. */
const PLATES: { c: V3; r: V3 }[] = [
  { c: [0.16, 0.2, 0], r: [0.17, 0.105, 0.15] },
  { c: [-0.05, 0.205, 0], r: [0.08, 0.108, 0.165] },
  { c: [-0.16, 0.205, 0], r: [0.08, 0.108, 0.176] },
  { c: [-0.27, 0.2, 0], r: [0.08, 0.104, 0.172] },
  { c: [-0.38, 0.194, 0], r: [0.08, 0.098, 0.16] },
  { c: [-0.49, 0.185, 0], r: [0.078, 0.09, 0.142] },
  { c: [-0.595, 0.175, 0], r: [0.075, 0.08, 0.118] },
]
const PLATE_TILT = 0.13
/** the walking legs' hips (left side): three pairs spread evenly along the thorax's underside, all six the same leg
 * (the front pair set back clear of the claws' shoulders) */
const LEG_HIPS: V3[] = [
  [0.19, 0.12, 0.09],
  [0.05, 0.12, 0.095],
  [-0.09, 0.12, 0.095],
]
/** one walking leg (hip-relative, left side; every leg the same): a sturdy crustacean leg, the knee raised up, forward
 * and out (a round knob at the joint), the shin stepping down and a little back to a small pale foot pad */
const LEG = {
  knee: [0.09, 0.11, 0.07] as V3,
  foot: [-0.03, -0.12, 0.2] as V3,
  r: [0.032, 0.028, 0.02] as V3,
  knob: 0.036,
  pad: [0.034, 0.02, 0.028] as V3,
}
/** the tail fan: its root (on the last plate's back), tilt up toward the back (rad) and thickness */
const FAN = { o: [-0.655, 0.16, 0] as V3, tilt: 0.22, thick: 0.04 }
/** the fan's lobes in its own plane (a back from the root, b across): the telson, two uropods and the root's disc */
const FAN_LOBES: { c: [number, number]; r: [number, number]; ang: number }[] = [
  { c: [0.14, 0], r: [0.15, 0.058], ang: 0 },
  { c: [0.1, 0.105], r: [0.13, 0.064], ang: 0.55 },
  { c: [0.1, -0.105], r: [0.13, 0.064], ang: -0.55 },
  { c: [0.035, 0], r: [0.07, 0.12], ang: 0 },
]
/** the clam: centre, radii, wall thickness, the radial ribs (count across the fan, height: deep and broad, so each
 * rib spans a couple of tiles and survives the mosaic), the scalloped gape's wave, and the upper valve's opening (rad
 * about the hinge at the back: it stands up behind the necks like a fan) */
const CLAM = { c: [0.42, 0.25, 0] as V3, r: [0.185, 0.14, 0.235] as V3, wall: 0.036, ribs: 14, rib: 0.046, scallop: 0.034, open: 1.25 }
/** the rim's band (a decal along the gape, inside this far from the lip on the valve's outside) */
const RIM_W = 0.034
/** the flutes' teal grooves: where a valve's groove measure (−1 on a rib's crest, 1 mid-groove) passes this (fairly
 * narrow, and a mid-dark teal: round 3's wide dark flutes read as gashes, round 4's light narrow ones left the upper
 * valve a plain dome from the side) */
const FLUTE = 0.45
/** the necks' radii, base (in the clam's bowl) → head, over the spline's length */
const NECK_R = [0.06, 0.052, 0.047, 0.043, 0.04]
/** where each neck's four bones start, as fractions of its length (below the first, the neck rides the body) */
const NECK_T = [0.14, 0.36, 0.58, 0.8]
/** the goblin shark's head (head-local: x forward, y up, z left): the cranium, the blade snout (a flattened tapered
 * tube) and the jaw lobe hung low under it; the neck enters at `neck` */
const HEAD = {
  cranium: { c: [0, 0.002, 0] as V3, r: [0.09, 0.064, 0.062] as V3 },
  snout: { pts: [[0.04, 0.014, 0], [0.14, 0.008, 0], [0.23, 0.0, 0]] as V3[], r: [0.048, 0.036, 0.028], flat: 0.62 },
  // fused up into the snout's underside (the mouth's slab parts them): a solid head, a thin slit at rest
  jaw: { c: [0.06, -0.038, 0] as V3, r: [0.09, 0.032, 0.039] as V3 },
  // the upper lip, filling the snout's underside out over the jaw at the mouth's line (the shut jaw, lifted into it,
  // tucks under it: no pale ledge of lower lip showing from above)
  lip: { c: [0.07, -0.014, 0] as V3, r: [0.095, 0.02, 0.043] as V3 },
  neck: [-0.1, -0.01, 0] as V3,
}
/** the mouth (head-local): its height at the front, how fast it rises toward the corners, the corners (x) and the
 * jaw's hinge partway along it; the lips' front */
const MOUTH = { y: -0.027, rise: 0.2, back: -0.005, hinge: 0.0, front: 0.145 }
/** the slab's half-height, the same from the lips' front to the corners (two mesher cells keep them apart cleanly: a
 * thinner cut at the corners only broke into a jagged black crack) */
const SLAB_H = 0.0105
/** the jaws' rest: lifted up the head the slab's full height and a hair more, so the lips press shut all along, the
 * corners too (a turn about the hinge could only close the front), leaving a hairline seam */
const JAW_LIFT = 2 * SLAB_H + 0.005
/** how deep into the mouth's walls the lips' skin runs before the ink (the ink is MOUTH_INK's scale: its plum band
 * begins where 0.003 − 1.1·depth… crosses it), and where the teeth start */
const LIP_SKIN = 0.008
const TEETH_IN = 0.006
/** the eyes' scale (the shared Eye's units: 1 = the burro's eyeball): small beady black eyes, a deep-sea creature's;
 * how deep they sit, where on the cranium */
export const EYE_SCALE = 0.3
const EYE_SINK = 0.035
const EYE_DIR: V3 = [0.5, 0.5, 0.7]
/** τ for the skin weights' falloff */
const SKIN_TAU = 0.03

interface NeckDesign {
  /** the base, in the clam's bowl */
  base: V3
  /** the spline's control points from the base (offsets); the last is the back of the head */
  path: V3[]
  /** where the head looks */
  look: V3
}
/** The necks, left, middle, right: long Ghidorah curls, each rising out of the clam in one smooth S and its head
 * looking its own way; the middle one tallest (its head carried high, tipped a touch down and turned a little to its
 * left, so its face and eyes read head-on from the front, not its throat and jaw), the left one lower, curling out and forward and looking down-left. */
const NECKS: [NeckDesign, NeckDesign, NeckDesign] = [
  { base: [0.4, 0.2, 0.07], path: [[0.05, 0.26, 0.07], [0.04, 0.5, 0.2], [0.13, 0.66, 0.32], [0.29, 0.7, 0.38]], look: [0.95, -0.2, 0.22] },
  { base: [0.41, 0.2, 0], path: [[0.04, 0.28, 0], [0.01, 0.55, 0], [0.08, 0.78, 0.01], [0.21, 0.85, 0.04]], look: [0.95, -0.08, 0.2] },
  { base: [0.4, 0.2, -0.07], path: [[0.07, 0.24, -0.08], [0.08, 0.48, -0.22], [0.18, 0.65, -0.32], [0.32, 0.72, -0.37]], look: [0.85, 0.05, -0.45] },
]
type Three = [number, number, number]
/** How a claw's three joints (arm, forearm, dactyl) turn for each motion, rad at full amount. */
export interface ClawMotion {
  cock: Three
  strike: Three
  twitch: Three
  sway: Three
}
/**
 * One raptorial claw (the left; the right mirrors it): shoulder s → elbow e (the upper arm) → wrist w (the forearm)
 * → the dactyl's spline (its points after the wrist), with a knob at the elbow and the wrist so the three segments read;
 * the tubes' radii (the dactyl's one per point, the wrist's first), the tubes' `front` (their net's seam runs down the
 * side opposite it, out of sight), each joint's turn axis, the dactyl's colour and the motion.
 */
interface ClawDesign {
  s: V3
  e: V3
  w: V3
  hook: V3[]
  r: { arm: number[]; fore: number[]; hook: number[]; elbow: number; wrist: number }
  front: V3
  axes: [V3, V3, V3]
  hookColor: Rgb
  motion: ClawMotion
}
/** The user's figure's claws (round 4's A): long slim arms in three segments reaching out sideways and down from the
 * clam's flanks, the forearm running forward low and wide of the clam, below its lower valve's rim (at gape height it
 * cut the clam in two from the side), a pale blue-grey dactyl at the tip hooking forward, down and in. They
 * strike by swinging forward and out, the hook unfurling. */
const CLAW: ClawDesign = {
  s: [0.38, 0.19, 0.21],
  e: [0.45, 0.15, 0.45],
  w: [0.72, 0.13, 0.47],
  hook: [[0.79, 0.132, 0.463], [0.845, 0.122, 0.442], [0.875, 0.094, 0.414], [0.868, 0.062, 0.386], [0.842, 0.05, 0.362]],
  r: { arm: [0.03, 0.027], fore: [0.029, 0.034], hook: [0.028, 0.027, 0.025, 0.022, 0.019, 0.017], elbow: 0.037, wrist: 0.034 },
  front: [0.2, 1, 0.35],
  axes: [[0, 1, 0], [0, 1, 0], [0, 1, 0]],
  hookColor: hex(0xa9c6e6),
  motion: { cock: [-0.3, 0.45, 0.3], strike: [0.25, -0.35, -1.2], twitch: [0.1, -0.15, -0.5], sway: [0.1, 0.08, 0.12] },
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['body0', 'body1', 'body2', 'body3', 'belly', 'leg', 'shell', 'rim', 'inside', 'neck', 'head', 'jaw', 'claw', 'hook', 'fan', 'foot'] as const
export type Region = (typeof REGIONS)[number]
/** plain colour, no paper: the clam's inside, the dactyls and the feet */
export const BARE_REGIONS: Region[] = ['inside', 'hook', 'foot']
/** The paper, the cíclope's neon alebrije saturation: the body grades from violet-plum and indigo at the thorax
 * through hot magenta to coral at the tail; goblin-pink necks and heads with pale-pink jaws; a turquoise clam with a
 * yellow rim, its flutes' grooves deep teal; orange claws with an indigo net and pale blue-grey dactyls; bright violet
 * legs on yellow feet. */
export const PALETTE: Record<Region, Rgb> = {
  body0: hex(0x4f2aa3),
  body1: hex(0x8f2aa8),
  body2: hex(0xe3218f),
  body3: hex(0xff6361),
  belly: hex(0xf6bde0),
  leg: hex(0x7d4fe6),
  shell: hex(0x1fc6d6),
  rim: hex(0xffd84a),
  inside: hex(0x120a1a),
  neck: hex(0xe44d98),
  head: hex(0xe44d98),
  jaw: hex(0xffc4dc),
  claw: hex(0xff8a1f),
  hook: hex(0xa9c6e6),
  fan: hex(0xff6f5c),
  foot: hex(0xffe14a),
}
/** The painted pattern's colours: yellow chevrons that read along the whole gradient, white dots on the pink necks. */
const INK = {
  chevron: hex(0xffe14a),
  neckDot: hex(0xffffff),
  plateDot: hex(0xfff6e8),
  plateDot2: hex(0x3fe0ff),
  net: hex(0x2b2080),
  teeth: hex(0xfff4f8),
  rim: hex(0xffd84a),
  flute: hex(0x0e7b95),
  ball: hex(0xffffff),
  iris: hex(0x17c3bb),
  telson: hex(0xffe14a),
  fanDot: hex(0xfff6e8),
}
export const xexookPaper = (tileScale = 1): Paper => ({
  colors: REGIONS.map((r) => PALETTE[r]),
  tileW: TILE_W * tileScale,
  tileH: TILE_H * tileScale,
  vox: VOX,
})

/** The ink (tileMaterial's Ink): a dark plum just inside the clam's lips and the sharks' lips, near black deeper (drawn
 * flat after the lights by the stage, so the hollows read as hollows, not sheets). */
export const MOUTH_INK: Ink = [
  { below: 0.003, color: [0x3a, 0x12, 0x3c] },
  { below: -0.02, color: [0x0c, 0x06, 0x12] },
]

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

// ── decals ──────────────────────────────────────────────────────────────────
/** decal kinds (the stage's shader draws them from the same numbers: keep decalDist and its GLSL in step) */
export const DECAL = { dot: 1, chevron: 2, net: 3, eye: 4, teeth: 5, band: 6 } as const
/** A decal's shape as the shader reads it: [kind, s1, s2, s3] and [s4, s5, s6, s7], and its sRGB colour. The eye's
 * iris colour is b's first three (sRGB bytes). */
export interface Decal {
  a: [number, number, number, number]
  b: [number, number, number, number]
  color: Rgb
}
/** how far past a planar decal's edge its vertices still carry its id (a vertex row round it, so its edge falls
 * inside whole triangles) */
const DECAL_PAD = 0.016

/** A planar decal's signed distance (< 0 painted) at its own 2D coordinates (u, v): the CPU twin of the stage's GLSL
 * (the outline only; the eye's rings and the net are the shader's). */
export function decalDist(d: Decal, u: number, v: number): number {
  const [kind, s1, s2] = d.a
  switch (kind) {
    case DECAL.dot:
    case DECAL.eye:
      return Math.hypot(u, v) - s1
    case DECAL.chevron: {
      // a triangle, its base across at u = −L/2 (width W), its point at u = +L/2
      const L = s1
      const W = s2
      const n = norm([W / 2, L, 0])
      return Math.max(-L / 2 - u, (u - L / 2) * n[0] + Math.abs(v) * n[1])
    }
    case DECAL.band:
      // a band along an edge: u is the (negative) distance in from it, s1 its width
      return -u - s1
  }
  return 1
}

/** A decal placed on the body: its bounding sphere, and the vertex's own coordinates in it (null: not on it). */
interface Placed {
  id: number
  decal: Decal
  bc: V3
  br: number
  uv: (p: V3, n: V3) => [number, number] | null
}

/** a flat decal centred on surface point c (normal n), its u axis along `uDir` (projected onto the surface) */
function planar(id: number, decal: Decal, c: V3, n: V3, uDir: V3, reach: number, depth = 0.04): Placed {
  const t = tangent(uDir, n)
  const e1 = norm(len(t) > 0.3 ? t : tangent([0, 1, 0], n))
  const e2 = cross(n, e1)
  return {
    id,
    decal,
    bc: c,
    br: reach,
    uv: (p, pn) => {
      const q = sub(p, c)
      if (Math.abs(dot(q, n)) > depth || dot(pn, n) < 0.25) return null
      return [dot(q, e1), dot(q, e2)]
    },
  }
}

// ── the model ───────────────────────────────────────────────────────────────
export interface XexookHead {
  bone: number
  jaw: number
  /** the head's forward, up and left (rest pose) */
  f: V3
  u: V3
  l: V3
  /** its neck's four bones, and the bone they hang from: at the neck's foot in the clam's bowl, still in every clip
   * but the hide, which shrinks the neck into the shell about it */
  neck: number[]
  base: number
}
export interface XexookRig {
  bones: string[]
  parent: number[]
  pivot: V3[]
  abd: number[]
  fan: number
  heads: XexookHead[]
  /** per claw (left, right): its bones and the axes its three joints turn about; how they turn for each motion */
  claws: { arm: number; fore: number; hook: number; axes: [V3, V3, V3] }[]
  clawMotion: ClawMotion
  /** per leg (left, right of each pair, front to back): hip and knee bones and the side (+1 left) */
  legs: { hip: number; knee: number; side: number }[]
  swim: number[]
  /** the upper valve, hinged at the back of the clam (the hide clip shuts it) */
  valve: number
  /** per head: the eat clip's dip (its neck's bends and its nod) that brings its mouth down to the ground */
  dips: Dip[]
}
export interface Dip {
  bend: [number, number, number, number]
  nod: number
}
export interface Xexook {
  /** the whole body, skinned to rig.bones; carries `ink` (the clam's inside, the mouths) and `decal` (the pattern) */
  body: THREE.BufferGeometry
  tiles: Tiles
  /** two eyes per head, and the head each rides */
  eyes: { spec: EyeSpec; head: number }[]
  eyeScale: number
  decals: Decal[]
  flaps: Flap[][]
  rig: XexookRig
  /** each head's lips' front (rest pose, riding its jaw) and its snout's tip (riding the head): the eat clip's fish
   * lies between them */
  mouths: V3[]
  snouts: V3[]
  /** where each head holds its fish once it has snapped it up (rest pose, riding its jaw): the fish's centre between
   * the lips, its nose (back and up into the mouth: its tail hangs out of the mouth's front under the blade snout,
   * broadside to the side views; crosswise it read end-on from the side) and its back */
  bites: { p: V3; x: V3; y: V3 }[]
  /** the jaws' rest pose that presses the lips together: a turn (rad) and a lift up the head */
  jawShut: JawShut
}
export interface JawShut {
  turn: number
  lift: number
}

export function buildXexook(flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Xexook {
  // ── body parts ──
  const parts: Part[] = []
  const core = tube('core', [[0.25, 0.18, 0], [-0.05, 0.18, 0], [-0.62, 0.16, 0]], [0.08, 0.085, 0.055], 0)
  parts.push(core)
  const plates = PLATES.map((pl, i) => {
    const t = PLATE_TILT
    // front a little down, back a little up: the back rim stands over the next plate
    const ey: V3 = [Math.sin(t), Math.cos(t), 0]
    const e = ellipsoid(`plate${i}`, pl.c, pl.r, 0.012, [[Math.cos(t), -Math.sin(t), 0], ey, [0, 0, 1]])
    parts.push(e)
    return { part: e, c: pl.c, up: ey, r: pl.r }
  })

  // the tail fan: a flat three-lobed slab with a rounded edge
  const fanD: V3 = [-Math.cos(FAN.tilt), Math.sin(FAN.tilt), 0]
  const fanN: V3 = [Math.sin(FAN.tilt), Math.cos(FAN.tilt), 0]
  const fan = fanPart(FAN.o, fanD, fanN, FAN.thick)
  parts.push(fan)

  // the swimmerets: a flat paddle either side tucked under plates 2–6, lying back along the plate's underside and
  // raked a little down (three mesher cells thick, round-edged)
  const swims: { part: Part; seg: number }[] = []
  for (let j = 2; j <= 6; j++) {
    const pl = PLATES[j]!
    for (const s of [1, -1]) {
      const b = 0.3
      const ex: V3 = [Math.cos(b), -Math.sin(b), 0]
      const ey: V3 = [Math.sin(b), Math.cos(b), 0]
      const part = ellipsoid('swim', [pl.c[0] - 0.02, pl.c[1] - 0.8 * pl.r[1], s * 0.62 * pl.r[2]], [0.05, 0.016, 0.032], 0.012, [ex, ey, [0, 0, 1]])
      parts.push(part)
      swims.push({ part, seg: j - 2 })
    }
  }

  // the walking legs, all six the same: hip → knee up, forward and out (a knob at the joint) → shin down and a little
  // back to a small foot pad on the ground; each leg's parts unioned with a tiny blend first, then blended onto the
  // body; the sole cut flat
  const legs: { upper: Part; lower: Part; hip: V3; knee: V3; foot: V3; side: number }[] = []
  LEG_HIPS.forEach((h0, pi) => {
    for (const s of [1, -1]) {
      const m = (p: V3) => (s > 0 ? p : mirror(p))
      const hip = m(h0)
      const knee = add(hip, m(LEG.knee))
      const foot = add(hip, m(LEG.foot))
      const upper = tube(`legU${pi}`, [hip, knee], [LEG.r[0], LEG.r[1]], 0)
      const knob = ellipsoid('knob', knee, [LEG.knob, LEG.knob, LEG.knob], 0)
      const shin = tube(`legL${pi}`, [knee, foot], [LEG.r[1], LEG.r[2]], 0)
      const pad = ellipsoid('pad', add(foot, [0.012, LEG.pad[1] - 0.004, s * 0.006]), LEG.pad, 0)
      const lower: Part = { ...shin, dist: (x, y, z) => smax(smin(shin.dist(x, y, z), pad.dist(x, y, z), 0.012), -y, 0.008) }
      legs.push({ upper, lower, hip, knee, foot, side: s })
      parts.push(union(`leg${pi}`, [upper, knob, lower], 0.012, 0.03))
    }
  })

  // the raptorial claws: shoulder → elbow → wrist → the dactyl, a knob at each joint so the
  // three segments read; each claw's parts unioned with a tiny blend, then blended onto the body
  const claws = [1, -1].map((s) => {
    const m = (p: V3) => (s > 0 ? p : mirror(p))
    const S = m(CLAW.s)
    const E = m(CLAW.e)
    const W = m(CLAW.w)
    const front = m(CLAW.front)
    const arm = tube('arm', [S, E], CLAW.r.arm, 0, front)
    const fore = tube('fore', [E, W], CLAW.r.fore, 0, front)
    const hook = tube('hook', spline([W, ...CLAW.hook.map(m)], 10), resample(CLAW.r.hook, 10), 0, front)
    const knobs = [ellipsoid('knob', E, [CLAW.r.elbow, CLAW.r.elbow, CLAW.r.elbow], 0)]
    if (CLAW.r.wrist > 0) knobs.push(ellipsoid('knob', W, [CLAW.r.wrist, CLAW.r.wrist, CLAW.r.wrist], 0))
    parts.push(union('claw', [arm, ...knobs, fore, hook], 0.012, 0.03))
    // (a rotation mirrored across z turns about the mirrored axis with its x and y negated: the pair moves as mirror
    // images, each claw in its own lane)
    const axes = CLAW.axes.map((a): V3 => (s > 0 ? a : [-a[0], -a[1], a[2]])) as [V3, V3, V3]
    const elbow = knobs[0]!
    const wrist = knobs[1]
    /** distances to the arm (with the elbow's knob) and the forearm (with the wrist's) */
    const dArm = (p: V3) => Math.min(arm.dist(...p), elbow.dist(...p))
    const dFore = (p: V3) => Math.min(fore.dist(...p), wrist ? wrist.dist(...p) : Infinity)
    const dKnob = (p: V3) => Math.min(elbow.dist(...p), wrist ? wrist.dist(...p) : Infinity)
    return { arm, fore, hook, dArm, dFore, dKnob, S, E, W, axes }
  })

  // the clam: two hollow ribbed valves; the upper one swung open about the hinge at the back, standing up like a fan
  const cc = CLAM.c
  const cax: [V3, V3, V3] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
  const hinge = add(cc, cax[0], -0.9 * CLAM.r[0])
  const lowerV = valvePart('valveL', cc, cax, false)
  const uax = cax.map((a) => rot(a, cax[2], CLAM.open)) as [V3, V3, V3]
  const upperV = valvePart('valveU', add(hinge, rot(sub(cc, hinge), cax[2], CLAM.open)), uax, true)
  parts.push(lowerV, upperV)

  // the necks: out of the bowl, up through the gape, each a smooth spline through its control points (no kinks);
  // unioned with each other with a tiny blend (no webs)
  const necks = NECKS.map((nd, i) => {
    const base = nd.base
    const pts = spline([base, ...nd.path.map((o) => add(base, o))], 24)
    const t = tube(`neck${i}`, pts, resample(NECK_R, 24), 0, [1, 0, 0])
    let L = 0
    const cum = [0]
    for (let k = 1; k < pts.length; k++) cum.push((L += len(sub(pts[k]!, pts[k - 1]!))))
    const at = (s: number): V3 => {
      const x = s * L
      let k = 1
      while (k < cum.length - 1 && cum[k]! < x) k++
      const f = (x - cum[k - 1]!) / (cum[k]! - cum[k - 1]! || 1)
      return add(mul(pts[k - 1]!, 1 - f), pts[k]!, f)
    }
    const dirAt = (s: number) => norm(sub(at(Math.min(1, s + 0.02)), at(Math.max(0, s - 0.02))))
    return { part: t, pts, L, at, dirAt }
  })
  parts.push(union('necks', necks.map((n) => n.part), 0.006, 0.03))

  // the heads: a frame per head (forward, up, left) at the neck's end
  const heads = NECKS.map((nd, i) => {
    const f = norm(nd.look)
    const u = norm(tangent([0, 1, 0], f))
    const l = cross(f, u)
    const end = necks[i]!.pts[necks[i]!.pts.length - 1]!
    const hc = add(add(end, f, -HEAD.neck[0]), u, -HEAD.neck[1])
    const hdir = (v: V3): V3 => add(add(mul(f, v[0]), u, v[1]), l, v[2])
    const hat = (v: V3): V3 => add(hc, hdir(v))
    const hlocal = (p: V3): V3 => {
      const q = sub(p, hc)
      return [dot(q, f), dot(q, u), dot(q, l)]
    }
    const axes: [V3, V3, V3] = [f, u, l]
    const cranium = ellipsoid('cranium', hat(HEAD.cranium.c), HEAD.cranium.r, 0, axes)
    const snoutC = hat(HEAD.snout.pts[1]!)
    const snout = squashed(tube('snout', HEAD.snout.pts.map(hat), HEAD.snout.r, 0, u), snoutC, u, HEAD.snout.flat)
    const jaw = ellipsoid('jawlobe', hat(HEAD.jaw.c), HEAD.jaw.r, 0, axes)
    const lip = ellipsoid('lip', hat(HEAD.lip.c), HEAD.lip.r, 0, axes)
    const list = [cranium, snout, jaw, lip]
    const ks = [0, 0.04, 0.045, 0.02]
    const hp: Part = {
      name: `head${i}`,
      k: 0.04,
      bc: hc,
      br: 0.26,
      dist: (x, y, z) => {
        let d = 1e9
        list.forEach((q, j) => (d = smin(d, q.dist(x, y, z), ks[j]!)))
        return d
      },
      info: (x, y, z, out) => cranium.info(x, y, z, out),
    }
    parts.push(hp)
    return { f, u, l, hc, hdir, hat, hlocal, part: hp }
  })

  const plain = fieldOf(parts)

  // ── face: eyes and their sockets, the mouths ──
  const S = EYE_SCALE
  const eyes: { spec: EyeSpec; head: number }[] = []
  const sockets: { c: V3; r: number }[] = []
  heads.forEach((h, i) => {
    for (const side of [1, -1]) {
      const { p, n } = hitSurface(plain, h.hat([0.0, 0.015, 0]), h.hdir([EYE_DIR[0], EYE_DIR[1], EYE_DIR[2] * side]), 0.3)
      eyes.push({ spec: { p: add(p, n, -EYE_SINK * S), n, up: h.u, fwd: h.f }, head: i })
      sockets.push({ c: add(p, n, (0.065 - EYE_SINK) * S), r: 0.078 * S })
    }
  })
  const mouthY = (x: number) => MOUTH.y + MOUTH.rise * Math.max(0, 0.07 - x) * 0.5
  /** the mouth's slab (head-local): between the lips from the front back to the corners, right through the head */
  const slab = (l: V3) => {
    // (as open at the corners as at the front: the jaw's rest lift closes it all along)
    const dy = Math.abs(l[1] - mouthY(l[0])) - SLAB_H
    return -smin(-dy, l[0] - MOUTH.back, 0.01)
  }
  const nearHead = (p: V3) => heads.findIndex((h) => len(sub(p, h.hc)) < 0.2)
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      const p: V3 = [x, y, z]
      let d = base(x, y, z)
      const hi = nearHead(p)
      if (hi < 0) return d
      for (const s of sockets) if (len(sub(p, s.c)) < s.r + 0.03) d = -smin(-d, len(sub(p, s.c)) - s.r, 0.012)
      // (a tight blend: at this small head a rounded lip flares the slit into an open grin)
      d = -smin(-d, slab(heads[hi]!.hlocal(p)), 0.004)
      return d
    }
  const field = carve(plain)

  // ── mesh ──
  const b = bounds(parts, 0.04)
  const body = surfaceNets(field, b.min, b.max, MESH_H)
  const pos = body.attributes.position as THREE.BufferAttribute
  const nrm = body.attributes.normal as THREE.BufferAttribute

  // ── rig ──
  const bones: string[] = ['root', 'ab0', 'ab1', 'ab2', 'fan']
  const parent: number[] = [-1, 0, 1, 2, 3]
  /** the abdomen bones' x (between plates 1|2, 3|4, 5|6) */
  const AB_X = [-0.105, -0.325, -0.545]
  const bodyY = (x: number) => 0.18 + 0.02 * smooth(-0.6, 0.1, x)
  const pivot: V3[] = [[0.05, 0.17, 0], ...AB_X.map((x): V3 => [x, bodyY(x), 0]), FAN.o]
  const HEADS: XexookHead[] = heads.map((h, i) => {
    const n = necks[i]!
    bones.push(`neckBase${i}`)
    parent.push(0)
    pivot.push(NECKS[i]!.base)
    const base = bones.length - 1
    const neck = NECK_T.map((t, j) => {
      bones.push(`neck${i}_${j}`)
      parent.push(j === 0 ? base : bones.length - 2)
      pivot.push(n.at(t))
      return bones.length - 1
    })
    bones.push(`head${i}`)
    parent.push(neck[3]!)
    pivot.push(n.pts[n.pts.length - 1]!)
    const bone = bones.length - 1
    bones.push(`jaw${i}`)
    parent.push(bone)
    pivot.push(h.hat([MOUTH.hinge, mouthY(MOUTH.hinge) + 0.01, 0]))
    return { bone, jaw: bones.length - 1, f: h.f, u: h.u, l: h.l, neck, base }
  })
  const CLAWS = claws.map((c, s) => {
    const name = s === 0 ? 'L' : 'R'
    bones.push(`arm${name}`, `fore${name}`, `hook${name}`)
    const arm = bones.length - 3
    parent.push(0, arm, arm + 1)
    pivot.push(c.S, c.E, c.W)
    return { arm, fore: arm + 1, hook: arm + 2, axes: c.axes }
  })
  const LEGS = legs.map((lg, k) => {
    bones.push(`hip${k}`, `knee${k}`)
    const hip = bones.length - 2
    parent.push(0, hip)
    pivot.push(lg.hip, lg.knee)
    return { hip, knee: hip + 1, side: lg.side }
  })
  const SWIM = [0, 1, 2, 3, 4].map((j) => {
    bones.push(`swim${j}`)
    const pl = PLATES[j + 2]!
    // each pair rides the abdomen bone its plate sits on
    const x = pl.c[0]
    parent.push(x > AB_X[0]! ? 0 : x > AB_X[1]! ? 1 : x > AB_X[2]! ? 2 : 3)
    pivot.push([x, pl.c[1] - 0.6 * pl.r[1], 0])
    return bones.length - 1
  })
  bones.push('valve')
  parent.push(0)
  pivot.push(hinge)
  const VALVE = bones.length - 1
  const nb = bones.length

  /** Each head's dip for the eat clip, by forward kinematics on the rest pivots (the neck's bends about z, then the
   * head's nod about its own left): a bend travelling up the neck, strongest at its base (DIP_SHAPE), deepened until
   * the snout's tip comes down just over the ground (DIP_TIP: the lowest point of the head, it never digs in) with the
   * fish lying under the gape behind it, the head pitched down and forward (DIP_PITCH). */
  const mouthRest = heads.map((h) => h.hat([MOUTH.front, mouthY(MOUTH.front) - 0.012, 0]))
  const snoutTips = heads.map((h) => h.hat(HEAD.snout.pts[2]!))
  const bites = heads.map((h) => ({ p: h.hat([0.15, MOUTH.y - 0.045, 0]), x: norm(add(mul(h.f, -Math.cos(0.75)), h.u, Math.sin(0.75))), y: norm(add(mul(h.u, Math.cos(0.75)), h.f, Math.sin(0.75))) }))
  const dips = HEADS.map((H, i) => {
    const piv = [...H.neck.map((bi) => pivot[bi]!), pivot[H.bone]!]
    const rz = (v: V3, a: number): V3 => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a), v[2]]
    const solve = (b0: number) => {
      const bend = DIP_SHAPE.map((k) => k * b0) as Four
      let c = 0
      let p = piv[0]!
      for (let j = 0; j < 4; j++) {
        c += bend[j]!
        p = add(p, rz(sub(piv[j + 1]!, piv[j]!), c))
      }
      // the nod: the turn about the head's (bent) left that points its forward down at DIP_PITCH, along its heading
      const fr = rz(H.f, c)
      const lr = rz(H.l, c)
      const heading = Math.hypot(H.f[0], H.f[2]) > 0.2 ? norm([H.f[0], 0, H.f[2]]) : ([1, 0, 0] as V3)
      const want = norm(tangent(add(mul(heading, Math.cos(DIP_PITCH)), [0, 1, 0], Math.sin(DIP_PITCH)), lr))
      const nod = Math.atan2(dot(cross(fr, want), lr), dot(fr, want))
      const m = add(p, rot(rz(sub(snoutTips[i]!, piv[4]!), c), lr, nod))
      return { bend, nod, y: m[1] }
    }
    // the shallowest dip that brings the snout's tip down to the ground (or, failing that, the nearest)
    let best = solve(0)
    for (let b0 = -0.01; b0 >= -1.7 && best.y > DIP_TIP; b0 -= 0.01) {
      const s = solve(b0)
      if (Math.abs(s.y - DIP_TIP) < Math.abs(best.y - DIP_TIP) || s.y <= DIP_TIP) best = s
    }
    return { bend: best.bend, nod: best.nod }
  })

  /** each jaw's share of its head's weight: a step across the slab's mid-surface, whole to the mouth's corners (so the
   * rest lift closes them), fading out behind them */
  const jawShare = (l: V3) => smooth(0.004, -0.004, l[1] - mouthY(l[0])) * smooth(MOUTH.back - 0.06, MOUTH.back, l[0])
  const trunkParts = [core, ...plates.map((p) => p.part)]
  const weights = (p: V3): Float64Array => {
    const w = new Float64Array(nb)
    const put = (i: number, x: number) => (w[i] = w[i]! + x)
    // the groups: trunk, fan, clam, each neck, each head, each claw's arm/fore/hook, each leg's upper/lower, each
    // swimmeret pair
    const g: { d: number; to: (share: number) => void }[] = []
    const md = (list: Part[]) => {
      let m = Infinity
      for (const q of list) if (len(sub(p, q.bc)) - q.br < 0.3) m = Math.min(m, q.dist(...p))
      return m
    }
    g.push({
      d: md(trunkParts),
      to: (share) => {
        // split down the abdomen's bones by x
        let rest = share
        for (let j = 2; j >= 0; j--) {
          const k = smooth(AB_X[j]! + 0.03, AB_X[j]! - 0.03, p[0])
          put(1 + j, rest * k)
          rest -= rest * k
        }
        put(0, rest)
      },
    })
    g.push({ d: fan.dist(...p), to: (share) => put(4, share) })
    g.push({ d: lowerV.dist(...p), to: (share) => put(0, share) })
    g.push({ d: upperV.dist(...p), to: (share) => put(VALVE, share) })
    // the necks and heads: only the nearest neck counts
    let nearN = 0
    let nd = Infinity
    necks.forEach((n, i) => {
      const d = Math.min(n.part.dist(...p), heads[i]!.part.dist(...p))
      if (d < nd) {
        nd = d
        nearN = i
      }
    })
    {
      const n = necks[nearN]!
      const H = HEADS[nearN]!
      const info: PartInfo = { t: 0, a: 0, r: 0 }
      // near the head the neck and the head share a wider blend (twice τ), so a nod bends the joint smoothly, no crease
      const soft = len(sub(p, heads[nearN]!.hc)) < 0.2 ? 0.5 : 1
      g.push({
        d: n.part.dist(...p) * soft,
        to: (share) => {
          n.part.info(...p, info)
          let rest = share
          for (let j = 3; j >= 0; j--) {
            const k = smooth(NECK_T[j]! - 0.04, NECK_T[j]! + 0.04, info.t)
            put(H.neck[j]!, rest * k)
            rest -= rest * k
          }
          put(H.base, rest)
        },
      })
      const hl = heads[nearN]!.hlocal(p)
      g.push({
        d: heads[nearN]!.part.dist(...p) * soft,
        to: (share) => {
          const j = jawShare(hl)
          put(H.jaw, share * j)
          put(H.bone, share * (1 - j))
        },
      })
    }
    // the claws: only the nearer
    {
      const s = p[2] >= 0 ? 0 : 1
      const c = claws[s]!
      const C = CLAWS[s]!
      g.push({ d: c.dArm(p), to: (share) => put(C.arm, share) })
      g.push({ d: c.dFore(p), to: (share) => put(C.fore, share) })
      g.push({ d: c.hook.dist(...p), to: (share) => put(C.hook, share) })
    }
    // the legs: only the nearest
    {
      let nl = 0
      let dl = Infinity
      legs.forEach((lg, k) => {
        const d = Math.min(lg.upper.dist(...p), lg.lower.dist(...p))
        if (d < dl) {
          dl = d
          nl = k
        }
      })
      const lg = legs[nl]!
      const L = LEGS[nl]!
      g.push({ d: lg.upper.dist(...p), to: (share) => put(L.hip, share) })
      g.push({ d: lg.lower.dist(...p), to: (share) => put(L.knee, share) })
    }
    // the swimmerets: the nearest pair
    {
      let ns = 0
      let ds = Infinity
      swims.forEach((sw, k) => {
        const d = sw.part.dist(...p)
        if (d < ds) {
          ds = d
          ns = k
        }
      })
      const seg = swims[ns]!.seg
      g.push({ d: ds, to: (share) => put(SWIM[seg]!, share) })
    }
    let m = Infinity
    for (const q of g) m = Math.min(m, q.d)
    const e = g.map((q) => Math.exp(-(q.d - m) / SKIN_TAU))
    const sum = e.reduce((s, x) => s + x, 0)
    g.forEach((q, i) => {
      const share = e[i]! / sum
      if (share > 1e-5) q.to(share)
    })
    return w
  }

  // ── paint ──
  const clawOf = (p: V3) => claws[p[2] >= 0 ? 0 : 1]!
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const tiles = paint(parts, b.min, dims, (name, _info, jit, p) => {
    if (name === 'core') return 'belly'
    if (name.startsWith('plate')) {
      const pl = plates[Number(name.slice(5))]!
      if (dot(sub(p, pl.c), pl.up) < -0.35 * pl.r[1] + jit * 0.5) return 'belly'
      // the gradient, a band per plate or two: indigo-plum thorax, plum, hot magenta, coral at the tail
      const x = p[0] + jit
      return x > 0.0 ? 'body0' : x > -0.21 ? 'body1' : x > -0.43 ? 'body2' : 'body3'
    }
    if (name === 'fan') return 'fan'
    if (name === 'swim') return 'leg'
    if (name.startsWith('leg')) return p[1] < 0.046 ? 'foot' : 'leg'
    if (name === 'claw') {
      // (the dactyl's colour is a crisp decal band; its tiles only well inside it, so no stepped cell of it shows past
      // the band's edge)
      const c = clawOf(p)
      return c.hook.dist(...p) < Math.min(c.dArm(p), c.dFore(p)) - 0.02 ? 'hook' : 'claw'
    }
    if (name === 'valveL' || name === 'valveU') {
      const v = name === 'valveL' ? lowerV : upperV
      if (v.hollow(p) < 0.012) return 'inside'
      // (under the rim's band decal; only the strips paper shows it)
      // (the flutes' grooves are a decal over the shell's tiles: tile-painted too, their stepped edges showed past it)
      return v.lip(p) > -0.022 ? 'rim' : 'shell'
    }
    if (name === 'necks') return 'neck'
    if (name.startsWith('head')) {
      // the lower jaw and the chin pale, from the mouth's line down
      // (only under the mouth: behind the corners the throat keeps the neck's pink, no pale band round the joint)
      const l = heads[Number(name.slice(4))]!.hlocal(p)
      return l[0] > MOUTH.back - 0.035 + jit * 0.5 && l[1] < mouthY(Math.max(l[0], MOUTH.back)) - 0.002 + jit * 0.3 ? 'jaw' : 'head'
    }
    return 'body1'
  })

  // ── decals: the alebrije's pattern ──
  const decals: Decal[] = [{ a: [0, 0, 0, 0], b: [0, 0, 0, 0], color: [0, 0, 0] }]
  const addDecal = (d: Decal) => (decals.push(d), decals.length - 1)
  const placed: Placed[] = []
  /** dots share an id per size and colour, two ids alternating (neighbours never share one: a triangle between two
   * dots of one id would draw a smear) */
  const dotIds = new Map<string, [number, number]>()
  let dotTurn = 0
  const dotAt = (p: V3, n: V3, r: number, color: Rgb) => {
    const key = `${r}:${color.join(',')}`
    let ids = dotIds.get(key)
    if (!ids) {
      const d: Decal = { a: [DECAL.dot, r, 0, 0], b: [0, 0, 0, 0], color }
      ids = [addDecal(d), addDecal(d)]
      dotIds.set(key, ids)
    }
    const id = ids[dotTurn++ % 2]!
    placed.push(planar(id, decals[id]!, p, n, [1, 0, 0], r + DECAL_PAD + 0.01))
  }
  const onSurface = (from: V3, dir: V3) => hitSurface(plain, from, dir, 1.2)

  // the chevrons down the back (a triangle on each plate, its point toward the tail), and a dot either side of each
  // plate's top and one lower on its flank
  plates.forEach((pl, i) => {
    const top = onSurface(add(pl.c, pl.up, 0.6), mul(pl.up, -1))
    const L = i === 0 ? 0.16 : 0.1
    const W = Math.min(0.2, 1.15 * pl.r[2])
    const id = addDecal({ a: [DECAL.chevron, L, W, 0], b: [0, 0, 0, 0], color: INK.chevron })
    placed.push(planar(id, decals[id]!, top.p, top.n, [-1, 0, 0], Math.hypot(L, W) / 2 + DECAL_PAD + 0.01, 0.08))
    for (const s of [1, -1]) {
      // (only where the ray lands on the plate itself, never on a leg or a claw in front of it)
      const a = onSurface(add(add(pl.c, pl.up, 0.35 * pl.r[1]), [0, 0, s * 0.6]), [0, -0.25, -s])
      if (pl.part.dist(...a.p) < 0.012) dotAt(a.p, a.n, 0.0125, INK.plateDot)
      if (i > 0) {
        const lo = onSurface(add(add(pl.c, pl.up, -0.1 * pl.r[1]), [0.01, 0, s * 0.6]), [0, 0, -s])
        if (pl.part.dist(...lo.p) < 0.012) dotAt(lo.p, lo.n, 0.0095, INK.plateDot2)
      }
    }
  })
  // the necks: dots along each, two opposite a ring and the ring turning as it goes, above the clam's lip
  const lipY = cc[1] + 0.03
  necks.forEach((n) => {
    const step = 0.07 / n.L
    let k = 0
    for (let s = 0.12; s < 0.96; s += step, k++) {
      const c = n.at(s)
      if (c[1] < lipY + 0.05) continue
      const d = n.dirAt(s)
      const e1 = norm(tangent([0, 0, 1], d))
      const e2 = cross(d, e1)
      for (const j of [0, 1]) {
        const a = k * 1.25 + j * Math.PI
        const dir = add(mul(e1, Math.cos(a)), e2, Math.sin(a))
        const h = onSurface(add(c, dir, 0.2), mul(dir, -1))
        dotAt(h.p, h.n, 0.0105, INK.neckDot)
      }
    }
  })
  // the heads: a few dots over the cranium and down the snout
  heads.forEach((h) => {
    for (const at of [[-0.045, 0.06, 0.03], [-0.045, 0.06, -0.03], [0.03, 0.058, 0], [0.105, 0.03, 0.02], [0.105, 0.03, -0.02], [0.18, 0.02, 0]] as V3[]) {
      const q = onSurface(h.hat(add(at, [0, 0.12, 0])), mul(h.u, -1))
      dotAt(q.p, q.n, 0.0075, INK.neckDot)
    }
  })
  // the tail fan: two big cartoon eyes on the uropods, a disc on the telson with dots round it, dots on the rim
  {
    const fanAt = (a: number, bb: number) => onSurface(add(add(add(FAN.o, fanD, a), [0, 0, 1], bb), fanN, 0.2), mul(fanN, -1))
    const eyeDecal: Decal = { a: [DECAL.eye, 0.056, 0.036, 0.018], b: [...INK.iris, 0], color: INK.ball }
    const eyeIds = [addDecal(eyeDecal), addDecal(eyeDecal)]
    ;[1, -1].forEach((s, i) => {
      const q = fanAt(0.1, s * 0.108)
      placed.push(planar(eyeIds[i]!, eyeDecal, q.p, q.n, fanD, 0.056 + DECAL_PAD + 0.01))
    })
    const t = fanAt(0.215, 0)
    dotAt(t.p, t.n, 0.024, INK.telson)
    for (const [a, bb] of [[0.03, 0.05], [0.03, -0.05], [0.265, 0.0]] as [number, number][]) {
      const q = fanAt(a, bb)
      dotAt(q.p, q.n, 0.009, INK.fanDot)
    }
  }
  // the claws' scale net: a diamond lattice in each tube's own coordinates (u along, v round), one decal per tube, whole
  // round it but for a strip down the side facing away from the tube's `front` (where v wraps: out of sight) and the
  // end caps (where v spins round the pole into dark wedges); the knobs bare, so the joints read
  const NET = { period: 0.04, hw: 0.0036 }
  const netDecal: Decal = { a: [DECAL.net, NET.period, NET.hw, 0], b: [0, 0, 0, 0], color: INK.net }
  const netIds = claws.map(() => [addDecal(netDecal), addDecal(netDecal)])
  // the dactyls' colour: a band decal whose u is how much nearer the dactyl than the arm a vertex lies, so its edge
  // runs crisp round the joint's fillet (tile-painted it stepped)
  const hookDecal: Decal = { a: [DECAL.band, 0, 0, 0], b: [0, 0, 0, 0], color: CLAW.hookColor }
  const hookIds = claws.map(() => addDecal(hookDecal))
  // the sharks' needle teeth: pale spikes on the lips' inside walls, pointing into the mouth
  const teethId = addDecal({ a: [DECAL.teeth, 0.011, 0.0042, 0.015], b: [0.002, 0, 0, 0], color: INK.teeth })
  // the clam's rim: one clean yellow band along each valve's scalloped gape (its edge follows the scallops)
  const rimDecal: Decal = { a: [DECAL.band, RIM_W, 0, 0], b: [0, 0, 0, 0], color: INK.rim }
  const rimIds = [addDecal(rimDecal), addDecal(rimDecal)]
  // the flutes: each groove between two ribs a deep teal band fanning from the hinge, crisp (a band decal whose u is
  // how far into the groove the vertex lies: tile-painted, the bands stepped into blotches)
  const fluteDecal: Decal = { a: [DECAL.band, 0, 0, 0], b: [0, 0, 0, 0], color: INK.flute }
  const fluteIds = [addDecal(fluteDecal), addDecal(fluteDecal)]
  const neckField = parts.find((q) => q.name === 'necks')!

  // ── per-vertex attributes: ink (the clam's inside, the mouths), decal, skin ──
  const ink = new Float32Array(pos.count)
  const decal = new Float32Array(pos.count * 4)
  const lock = new Uint8Array(pos.count)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  const inMouthAt = (p: V3) => {
    const hi = nearHead(p)
    return hi >= 0 && slab(heads[hi]!.hlocal(p)) < 0.01 ? hi : -1
  }
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const pn: V3 = [nrm.getX(i), nrm.getY(i), nrm.getZ(i)]
    let k = 1
    let dec: [number, number, number, number] = [0, 0, 0, 0]
    // the clam's inside: near black on the hollows' walls, a plum line just inside the lips
    if (len(sub(p, cc)) < 0.5) k = Math.min(k, Math.min(lowerV.hollow(p), upperV.hollow(p)) * 2 - 0.03)
    // the mouths: the lips' rounded edges keep their skin (shut, the lips meet in a hairline seam, no dark groove), plum
    // just inside, near black deeper; the teeth on the walls a little way in, so the shut lips hide them
    const hm = inMouthAt(p)
    if (hm >= 0) {
      const depth = Math.max(0, -plain(...p))
      const l = heads[hm]!.hlocal(p)
      // (the throat darker at the back, but not on the lips' corners)
      k = Math.min(k, LIP_SKIN - 1.1 * depth - 0.03 * smooth(MOUTH.back + 0.05, MOUTH.back + 0.01, l[0]) * smooth(0.003, 0.012, depth))
      if (depth > TEETH_IN && depth < 0.034 && l[0] > MOUTH.back + 0.03) dec = [Math.atan2(l[2], l[0] + 0.02) * 0.07, depth - TEETH_IN, teethId, 1]
      lock[i] = 1
    }
    ink[i] = k
    if (hm < 0 && k > 0) {
      // the claws' net
      const c = clawOf(p)
      const cs = p[2] >= 0 ? 0 : 1
      const dA = c.arm.dist(...p)
      const dF = c.fore.dist(...p)
      const dH = c.hook.dist(...p)
      const dAF = Math.min(dA, dF, c.dKnob(p))
      if (Math.min(dAF, dH) < 0.012) {
        if (dH < dAF + 0.014) dec = [dAF - dH, 0, hookIds[cs]!, 1]
        else if (c.dKnob(p) > Math.min(dA, dF) + 0.002) {
          const tb = dA < dF ? c.arm : c.fore
          tb.info(...p, info)
          const L = dA < dF ? len(sub(c.E, c.S)) : len(sub(c.W, c.E))
          if (info.t > 0.002 && info.t < 0.998 && Math.abs(info.a) < 0.86 * Math.PI) dec = [info.t * L, info.a * info.r, netIds[cs]![dA < dF ? 0 : 1]!, 1]
        }
      } else if (len(sub(p, cc)) < 0.45 && Math.min(lowerV.dist(...p), upperV.dist(...p)) < Math.min(0.02, neckField.dist(...p) - 0.01)) {
        // the clam's rim band, on the nearer valve
        const vi = lowerV.dist(...p) < upperV.dist(...p) ? 0 : 1
        const lip = (vi === 0 ? lowerV : upperV).lip(p)
        if (lip > -(RIM_W + DECAL_PAD)) dec = [lip, 0, rimIds[vi]!, 1]
        else dec = [((vi === 0 ? lowerV : upperV).groove(p) - FLUTE) * 0.1, 0, fluteIds[vi]!, 1]
      } else {
        // the planar decals: the nearest within reach
        let bd = DECAL_PAD
        for (const pl of placed) {
          if (len(sub(p, pl.bc)) > pl.br) continue
          const uv = pl.uv(p, pn)
          if (!uv) continue
          const dd = decalDist(pl.decal, uv[0], uv[1])
          if (dd < bd) {
            bd = dd
            dec = [uv[0], uv[1], pl.id, 1]
          }
        }
      }
    }
    decal.set(dec, i * 4)
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('decal', new THREE.BufferAttribute(decal, 4))
  addSkin(body, weights, nb)

  // ── flaps: sparse, at the outline, only on the plates' top, where one bone holds the skin (on the necks' round
  // tubes, however laid, they stood out of the outline like little flags) ──
  const flapKeep = (bone: number) => (bone <= 3 ? 0.12 : 0)
  const sampled = outlineFlaps(
    body,
    flapSettings,
    (p) => {
      if (len(sub(p, cc)) < 0.34 || inMouthAt(p) >= 0 || heads.some((h) => len(sub(p, h.hc)) < 0.16)) return null
      if (p[0] < FAN.o[0] + 0.02) return null
      const w = weights(p)
      let bi = 0
      for (let j = 1; j < w.length; j++) if (w[j]! > w[bi]!) bi = j
      if (w[bi]! < 0.95) return null
      const r = regionAt(tiles, p)
      if (r === 'belly' || r === 'leg' || r === 'inside' || r === 'rim' || r === 'shell') return null
      // the plates: only their top half
      if (bi <= 3 && p[1] < 0.2) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < flapKeep(bi) ? PALETTE[r] : null
    },
    (p) => (p[1] > 0.4 ? [0, -1, 0] : [-1, -0.3, 0]),
    23,
  )
  const flaps: Flap[][] = bones.map(() => [])
  for (const fl of sampled) {
    const w = weights(fl.p)
    let bi = 0
    for (let j = 1; j < w.length; j++) if (w[j]! > w[bi]!) bi = j
    if (fl.n[1] > 0.6) {
      fl.scale *= 0.7
      fl.lift *= 0.5
    }
    flaps[bi]!.push(fl)
  }

  const rig: XexookRig = { bones, parent, pivot, abd: [1, 2, 3], fan: 4, heads: HEADS, claws: CLAWS, clawMotion: CLAW.motion, legs: LEGS, swim: SWIM, valve: VALVE, dips }
  return {
    body: simplify ? simplifyMesh(body, simplify, lock) : body,
    tiles,
    eyes,
    eyeScale: S,
    decals,
    flaps,
    rig,
    mouths: mouthRest,
    snouts: snoutTips,
    bites,
    jawShut: { turn: 0, lift: JAW_LIFT },
  }
}

// ── parts ───────────────────────────────────────────────────────────────────
/** Several parts unioned with a tiny blend (`k`), blended as one onto what came before with `kOut`. */
function union(name: string, list: Part[], k: number, kOut: number): Part {
  const lo: V3 = [Infinity, Infinity, Infinity]
  const hi: V3 = [-Infinity, -Infinity, -Infinity]
  for (const q of list)
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i]!, q.bc[i]! - q.br)
      hi[i] = Math.max(hi[i]!, q.bc[i]! + q.br)
    }
  return {
    name,
    k: kOut,
    bc: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2],
    br: Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2,
    dist: (x, y, z) => {
      let d = 1e9
      for (const q of list) if (Math.hypot(x - q.bc[0], y - q.bc[1], z - q.bc[2]) - q.br < d + k) d = smin(d, q.dist(x, y, z), k)
      return d
    },
    info: (x, y, z, out) => {
      let best = list[0]!
      let bd = Infinity
      for (const q of list) {
        const d = q.dist(x, y, z)
        if (d < bd) {
          bd = d
          best = q
        }
      }
      best.info(x, y, z, out)
    },
  }
}

/**
 * A clam valve: half of a hollow ellipsoid (the clam's radii and wall) in the frame (o, ax), its outside ribbed with
 * radial ribs fanning from the hinge at the back, cut along a scalloped gape (the ribs' wave: the two valves' lips
 * would interlock). The lower valve keeps the half below the gape, the upper one the half above.
 */
function valvePart(name: string, o: V3, ax: [V3, V3, V3], upper: boolean): Part & { hollow: (p: V3) => number; lip: (p: V3) => number; groove: (p: V3) => number } {
  const R = CLAM.r
  const Ri: V3 = [R[0] - CLAM.wall, R[1] - CLAM.wall, R[2] - CLAM.wall]
  const local = (p: V3): V3 => {
    const q = sub(p, o)
    return [dot(q, ax[0]), dot(q, ax[1]), dot(q, ax[2])]
  }
  /** the fan angle seen from the hinge (the umbo) */
  const fanAngle = (q: V3) => Math.atan2(q[2], q[0] + 0.9 * R[0])
  // broad round crests, narrow V grooves (a Tridacna's flutes: the grooves' shadow reads from the side)
  const rib = (q: V3) => CLAM.rib * Math.sqrt(0.5 + 0.5 * Math.cos(CLAM.ribs * fanAngle(q))) * smooth(-0.8 * R[0], 0.1 * R[0], q[0])
  const cut = (q: V3) => CLAM.scallop * Math.cos(CLAM.ribs * fanAngle(q)) * smooth(-0.85 * R[0], -0.2 * R[0], q[0])
  /** > 0 on the side the valve doesn't keep */
  const side = (q: V3) => (upper ? cut(q) - q[1] : q[1] - cut(q))
  return {
    name,
    k: 0.02,
    bc: o,
    br: Math.max(...R) + 0.03,
    dist: (x, y, z) => {
      const q = local([x, y, z])
      const shell = smax(ellD(q, R) - rib(q), -ellD(q, Ri), 0.006)
      return smax(shell, side(q), 0.012)
    },
    info: (x, y, z, out) => {
      const q = local([x, y, z])
      out.t = (q[0] / R[0] + 1) / 2
      out.a = fanAngle(q)
      out.r = Math.hypot(q[1], q[2])
    },
    hollow: (p) => {
      const q = local(p)
      return Math.max(ellD(q, Ri), side(q))
    },
    lip: (p) => side(local(p)),
    /** 1 in the middle of a groove between two ribs, −1 on a crest (0 near the hinge, where the ribs fade) */
    groove: (p) => {
      const q = local(p)
      return -Math.cos(CLAM.ribs * fanAngle(q)) * smooth(-0.7 * R[0], -0.3 * R[0], q[0])
    },
  }
}

/** The tail fan: the lobes' 2D outline (FAN_LOBES, smoothly unioned) in its plane (origin o, back along d, normal n),
 * `thick` thick with a fully rounded edge. */
function fanPart(o: V3, d: V3, n: V3, thick: number): Part {
  const rr = thick / 2
  const lobes = FAN_LOBES.map((lb) => ({ ...lb, cos: Math.cos(lb.ang), s: Math.sin(lb.ang) }))
  const outline = (a: number, b: number) => {
    let dd = 1e9
    for (const lb of lobes) {
      const da = a - lb.c[0]
      const db = b - lb.c[1]
      const x = da * lb.cos + db * lb.s
      const y = -da * lb.s + db * lb.cos
      const k0 = Math.hypot(x / lb.r[0], y / lb.r[1])
      const k1 = Math.hypot(x / (lb.r[0] * lb.r[0]), y / (lb.r[1] * lb.r[1]))
      dd = smin(dd, k1 < 1e-9 ? -lb.r[1] : (k0 * (k0 - 1)) / k1, 0.025)
    }
    return dd
  }
  return {
    name: 'fan',
    k: 0.03,
    bc: add(o, d, 0.14),
    br: 0.26,
    dist: (x, y, z) => {
      const q: V3 = [x - o[0], y - o[1], z - o[2]]
      const ex = outline(dot(q, d), q[2]) + rr
      const ey = Math.abs(dot(q, n))
      return Math.hypot(Math.max(ex, 0), Math.max(ey, 0)) + Math.min(Math.max(ex, ey), 0) - rr
    },
    info: (x, y, z, out) => {
      const q: V3 = [x - o[0], y - o[1], z - o[2]]
      out.t = dot(q, d) / 0.3
      out.a = Math.atan2(q[2], dot(q, d))
      out.r = Math.abs(q[2])
    },
  }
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
  return { min, max }
}

function paint(parts: Part[], min: V3, dims: V3, regionOf: (name: string, info: PartInfo, jit: number, p: V3) => Region): Tiles {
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
          if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > best) continue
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

/** The four biggest weights, renormalised, as skinIndex / skinWeight. */
function addSkin(geo: THREE.BufferGeometry, weights: (p: V3) => Float64Array, n: number) {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const idx = new Uint16Array(pos.count * 4)
  const wt = new Float32Array(pos.count * 4)
  const order = Array.from({ length: n }, (_, i) => i)
  for (let v = 0; v < pos.count; v++) {
    const w = weights([pos.getX(v), pos.getY(v), pos.getZ(v)])
    order.sort((a, b) => w[b]! - w[a]!)
    let s = 0
    for (let j = 0; j < 4; j++) s += w[order[j]!]!
    for (let j = 0; j < 4; j++) {
      idx[v * 4 + j] = order[j]!
      wt[v * 4 + j] = w[order[j]!]! / (s || 1)
    }
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4))
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wt, 4))
}

// ── pose ────────────────────────────────────────────────────────────────────
type Four = [number, number, number, number]
type Six = [number, number, number, number, number, number]
export interface XexookPose {
  /** whole-body bob and rock (model units), breath (a small swell) and sway (yaw, rad) */
  bob: number
  rock: number
  breath: number
  sway: number
  /** the body's pitch (rad about z, + = nose up) */
  pitch: number
  /** the abdomen's bones: side bend (rad about y) and lift (about z, + = the tail up); the tail fan's bob */
  abd: Three
  abdLift: Three
  fan: number
  /** per neck (left, middle, right), per bone (4): bend (about z, + = back) and lean (about x, + = toward its left) */
  bend: [Four, Four, Four]
  lean: [Four, Four, Four]
  /** per head: nod (+ = up), turn (+ = toward its left), jaw open (rad from shut) and thrust (forward, model units) */
  nod: Three
  yaw: Three
  jaw: Three
  thrust: Three
  /** per claw (left, right), 0 … 1 (the sway −1 … 1): how far into its cock, strike, twitch and sway (the rig's
   * clawMotion says how each turns the joints) */
  cock: [number, number]
  strike: [number, number]
  twitch: [number, number]
  clawSway: [number, number]
  /** per walking leg: swing (+ = forward), lift and knee */
  swing: Six
  lift: Six
  knee: Six
  /** per swimmeret pair: the paddles' flutter (rad about z) */
  swim: [number, number, number, number, number]
  /** per neck, 0 … 1: how far it has hidden in the shell (shrunk about its foot and telescoped down into the bowl);
   * the upper valve's shut, 0 (hinged open, the rest) … 1 (closed down on the lower one) */
  hide: Three
  shut: number
}

const zero4 = (): Four => [0, 0, 0, 0]
export const FROZEN: XexookPose = {
  bob: 0,
  rock: 0,
  breath: 1,
  sway: 0,
  pitch: 0,
  abd: [0, 0, 0],
  abdLift: [0, 0, 0],
  fan: 0,
  bend: [zero4(), zero4(), zero4()],
  lean: [zero4(), zero4(), zero4()],
  nod: [0, 0, 0],
  yaw: [0, 0, 0],
  jaw: [0, 0, 0],
  thrust: [0, 0, 0],
  cock: [0, 0],
  strike: [0, 0],
  twitch: [0, 0],
  clawSway: [0, 0],
  swing: [0, 0, 0, 0, 0, 0],
  lift: [0, 0, 0, 0, 0, 0],
  knee: [0, 0, 0, 0, 0, 0],
  swim: [0, 0, 0, 0, 0],
  hide: [0, 0, 0],
  shut: 0,
}

/** How much of each motion (1 = as designed) and the rate. */
export interface XexookAmount {
  legs: number
  necks: number
  heads: number
  jaws: number
  claws: number
  tail: number
  swim: number
  bob: number
  rate: number
}
export const XEXOOK_AMOUNT: XexookAmount = { legs: 1, necks: 1, heads: 1, jaws: 1, claws: 1, tail: 1, swim: 1, bob: 1, rate: 1 }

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

/** each neck's own rhythm (Hz for the bend and the lean, and phases): a hydra's heads never move together */
const WEAVE = [
  { fb: 0.23, fl: 0.17, pb: 0, pl: 1.1 },
  { fb: 0.31, fl: 0.27, pb: 2.1, pl: 0.3 },
  { fb: 0.19, fl: 0.21, pb: 4.0, pl: 2.6 },
]
/** a neck's weave at time t: a bend and a lean travelling up its four bones */
const weave = (i: number, t: number, bend: number, lean: number): { bend: Four; lean: Four } => {
  const w = WEAVE[i]!
  const b = [0, 1, 2, 3].map((j) => bend * Math.sin(2 * Math.PI * w.fb * t + w.pb - j * 0.7)) as Four
  const l = [0, 1, 2, 3].map((j) => lean * Math.sin(2 * Math.PI * w.fl * t + w.pl - j * 0.8)) as Four
  return { bend: b, lean: l }
}

/** a quick twitch (0 → 1 → 0 in 0.25 s) every `period` s */
const twitch = (t: number, period: number, at = 0.5) => {
  const x = (((t % period) + period) % period) - at
  return x < 0 || x > 0.25 ? 0 : Math.sin((x / 0.25) * Math.PI)
}

/** one stride (s): a quick scuttle */
const STRIDE = 0.8

/** The walk on the spot: the six legs scuttle in a ripple running front to back (a metachronal wave, the two sides
 * half a stride apart), the swimmerets flutter, the body sways side to side with the abdomen following, each neck
 * sways to its own rhythm, the tail fan bobs. */
export function walkPose(t: number, a: XexookAmount = XEXOOK_AMOUNT): XexookPose {
  const u = t * a.rate
  const ph = (2 * Math.PI * u) / STRIDE
  const swing = [0, 1, 2, 3, 4, 5].map((k) => a.legs * 0.32 * Math.sin(ph - (k >> 1) * ((2 * Math.PI) / 3) + (k & 1 ? Math.PI : 0))) as Six
  const lift = [0, 1, 2, 3, 4, 5].map((k) => a.legs * 0.3 * Math.max(0, Math.cos(ph - (k >> 1) * ((2 * Math.PI) / 3) + (k & 1 ? Math.PI : 0))) ** 1.5) as Six
  const necks = [0, 1, 2].map((i) => weave(i, u * 2, 0.05 * a.necks, 0.05 * a.necks))
  return {
    ...FROZEN,
    bob: -a.bob * 0.004 * (1 - Math.cos(3 * ph)),
    breath: 1 + 0.006 * Math.sin((2 * Math.PI * t) / 3.4),
    sway: a.bob * 0.035 * Math.sin(ph / 2),
    abd: [0, 1, 2].map((j) => a.tail * 0.05 * Math.sin(ph / 2 - (j + 1) * 0.7)) as Three,
    abdLift: [0, 1, 2].map((j) => a.tail * 0.015 * Math.sin(ph - j * 0.6)) as Three,
    fan: a.tail * 0.1 * Math.sin(ph - 2.2),
    bend: necks.map((n) => n.bend) as XexookPose['bend'],
    lean: necks.map((n) => n.lean) as XexookPose['lean'],
    nod: [0, 1, 2].map((i) => a.heads * 0.05 * Math.sin(ph + i * 2)) as Three,
    yaw: [0, 1, 2].map((i) => a.heads * 0.08 * Math.sin(ph / 2 + i * 1.7)) as Three,
    clawSway: [a.claws * Math.sin(ph / 2), a.claws * Math.sin(ph / 2 + Math.PI)],
    swing,
    lift,
    knee: lift.map((l) => 0.7 * l) as Six,
    swim: [0, 1, 2, 3, 4].map((j) => a.swim * 0.4 * Math.sin((2 * Math.PI * u) / 0.45 - j * 0.8)) as XexookPose['swim'],
  }
}

/** Each head's glances ([turn, nod], −1 … 1) and how long it holds each: they look round at their own times. */
const GLANCES: { hold: number; looks: [number, number][] }[] = [
  { hold: 1.7, looks: [[0, 0], [0.8, 0.2], [0.3, -0.6], [-0.4, 0.3], [0.9, -0.2]] },
  { hold: 2.2, looks: [[0, 0], [-0.5, 0.5], [0.6, 0.1], [0, -0.5]] },
  { hold: 1.3, looks: [[0, 0], [-0.8, 0.1], [-0.2, 0.6], [-0.9, -0.4], [0.3, 0.2], [0, -0.3]] },
]
const glance = (i: number, t: number): [number, number] => {
  const g = GLANCES[i]!
  const k0 = Math.floor(t / g.hold)
  const k = Math.min(1, (t - k0 * g.hold) / 0.3)
  const e = k * k * (3 - 2 * k)
  const from = g.looks[(k0 + g.looks.length - 1) % g.looks.length]!
  const to = g.looks[k0 % g.looks.length]!
  return [from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e]
}

/** Standing about: the three necks weave on their own like a hydra's, each head glancing round at its own times, the
 * claws twitching now and then, a slow breath, the swimmerets and the fan barely moving. */
export function idlePose(t: number, a: XexookAmount = XEXOOK_AMOUNT): XexookPose {
  const necks = [0, 1, 2].map((i) => weave(i, t, 0.09 * a.necks, 0.12 * a.necks))
  const looks = [0, 1, 2].map((i) => glance(i, t))
  const breath = Math.sin((2 * Math.PI * t) / 3.2)
  return {
    ...FROZEN,
    bob: a.bob * -0.004 * (1 - breath),
    breath: 1 + a.bob * 0.012 * breath,
    abd: [0, 1, 2].map((j) => a.tail * 0.02 * Math.sin((2 * Math.PI * t) / 5 - j * 0.8)) as Three,
    fan: a.tail * 0.06 * Math.sin((2 * Math.PI * t) / 3.7),
    bend: necks.map((n) => n.bend) as XexookPose['bend'],
    lean: necks.map((n) => n.lean) as XexookPose['lean'],
    yaw: looks.map((l) => a.heads * 0.4 * l[0]) as Three,
    nod: looks.map((l) => a.heads * 0.25 * l[1]) as Three,
    jaw: [0, 1, 2].map((i) => a.jaws * 0.12 * twitch(t + i * 1.9, 5.3, 2)) as Three,
    twitch: [a.claws * twitch(t, 3.1), a.claws * twitch(t + 1.4, 3.7)],
    clawSway: [a.claws * 0.4 * Math.sin((2 * Math.PI * t) / 4.3), a.claws * 0.4 * Math.sin((2 * Math.PI * t) / 4.3 + 2)],
    swim: [0, 1, 2, 3, 4].map((j) => a.swim * 0.08 * Math.sin((2 * Math.PI * t) / 1.2 - j * 0.8)) as XexookPose['swim'],
  }
}

/** one head's turn at the food (s); the heads go middle, left, right */
export const EAT_TURN = 3.4
export const EAT_ORDER = [1, 0, 2]
/** the eat clip's dip: how the bend spreads up the neck's four bones, and the head's pitch at the bottom (rad) */
const DIP_SHAPE = [1, 0.45, 0.2, 0.1]
const DIP_PITCH = -0.85
/** the snout tip's centre at the bottom of the dip (its underside a couple of cells over the ground) */
const DIP_TIP = 0.04
/** a dip for rigs that don't carry their own */
const DIP: Dip = { bend: [-1, -0.45, -0.2, -0.1], nod: 0.55 }
/** A head's part of the meal at u (s into its turn): 0 … 1 for the dip, the jaw's open and its chews. */
export const eatPhase = (u: number) => ({
  down: keyed([[0, 0], [0.7, 1], [1.3, 1], [1.7, 0.5], [2.4, 0.5], [3.1, 0]], u),
  open: keyed([[0.5, 0], [0.8, 1], [1.2, 1], [1.33, 0.05], [1.45, 0]], u),
  chew: smooth(1.5, 1.6, u) * (1 - smooth(2.3, 2.45, u)) * (0.5 - 0.5 * Math.cos(2 * Math.PI * 2.4 * (u - 1.5))),
})

/**
 * Eating, the heads taking turns: each dips toward its paper fish on the ground (–0.7 s), the jaw shoots forward and
 * gapes wide, dark inside with its needle teeth showing (–1.2 s), snaps shut on the fish and lifts it halfway (–1.7 s),
 * a couple of chews with the fish's tail hanging out, a gulp (–2.4 s) and back up; then the next head. The heads waiting weave slowly.
 */
export function eatPose(t: number, a: XexookAmount = XEXOOK_AMOUNT, dips: Dip[] = [DIP, DIP, DIP]): XexookPose {
  const u = (t * a.rate) % (EAT_TURN * 3)
  const turn = Math.floor(u / EAT_TURN)
  const head = EAT_ORDER[turn]!
  const ph = eatPhase(u - turn * EAT_TURN)
  const base = idlePose(t, { ...a, necks: a.necks * 0.4, heads: a.heads * 0.4, jaws: 0, claws: a.claws * 0.5 })
  const bend = base.bend.map((b) => [...b]) as XexookPose['bend']
  const lean = base.lean.map((b) => [...b]) as XexookPose['lean']
  const nod = [...base.nod] as Three
  const yaw = [...base.yaw] as Three
  const jaw: Three = [0, 0, 0]
  const thrust: Three = [0, 0, 0]
  const d = ph.down * a.necks
  const dip = dips[head] ?? DIP
  bend[head] = bend[head]!.map((v, j) => v * (1 - ph.down) + dip.bend[j]! * d) as Four
  lean[head] = lean[head]!.map((v) => v * (1 - ph.down)) as Four
  nod[head] = nod[head]! * (1 - ph.down) + dip.nod * d + 0.05 * ph.chew
  yaw[head] = yaw[head]! * (1 - ph.down) + 0.05 * ph.chew
  jaw[head] = a.jaws * (0.62 * ph.open + 0.18 * ph.chew)
  // the goblin shark's jaw shoots forward as it opens
  thrust[head] = a.jaws * (0.04 * ph.open + 0.008 * ph.chew)
  return { ...base, bend, lean, nod, yaw, jaw, thrust }
}

/** the peeking neck's bend forward, per bone (rad, − = forward) */
const PEEK_BEND = [-1.0, -0.3, 0.2, 0.35]
/** one hide (s): duck in, hold, peek, duck again, burst back out, look round */
export const HIDE_T = 8.4
/** a hidden neck: how much it shrinks about its foot and how far its bones telescope into each other */
const HIDE = { shrink: 0.72, tele: 0.85 }
/**
 * Hiding in the shell: a start (the heads rear back and gape), the three necks whip down into the bowl one after
 * another (the middle first) as the upper valve slams shut with a bounce, the claws tucked; a
 * shiver; the valve lifts a crack and the middle head peeks out, looks left and right, ducks; then the valve pops
 * open and all three burst out with an overshoot, and the necks settle back into their weave.
 */
export function hidePose(t: number, a: XexookAmount = XEXOOK_AMOUNT): XexookPose {
  const u = (t * a.rate) % HIDE_T
  const base = idlePose(t, { ...a, jaws: 0 })
  // the start: rear back, gape
  const start = keyed([[0, 0], [0.25, 1], [0.45, 0.6], [0.7, 0]], u)
  // each neck goes in a little after the one before (the middle, then the left, then the right) and comes out together
  const lag = [0.08, 0, 0.14]
  const out = keyed([[5.9, 1], [6.35, -0.08], [6.6, 0.03], [6.85, 0]], u)
  const hide = lag.map((l, i) => {
    const down = keyed([[0.35 + l, 0], [0.75 + l, 1]], u)
    // the middle one peeks: out halfway through the crack, back in
    const peek = i === 1 ? keyed([[3.3, 0], [3.75, 0.5], [4.95, 0.5], [5.2, 0]], u) : 0
    return u < 5.9 ? down - peek : out
  }) as Three
  const shut = keyed([[0.55, 0], [0.9, 1], [1.0, 0.86], [1.12, 1], [3.1, 1], [3.35, 0.6], [5.0, 0.6], [5.25, 1], [5.75, 1], [6.05, 0]], u)
  const tuck = keyed([[0.4, 0], [0.8, 1], [5.8, 1], [6.3, 0]], u)
  const shiver = smooth(1.1, 1.2, u) * (1 - smooth(1.7, 1.9, u)) * Math.sin(2 * Math.PI * 11 * u)
  // the peeking head looks left, then right
  const look = keyed([[3.8, 0], [4.1, 0.55], [4.45, 0.55], [4.7, -0.55], [4.95, -0.55], [5.1, 0]], u)
  // the weave, faded while hidden; the heads come level as they go in
  const fade = (i: number) => 1 - Math.min(1, Math.abs(hide[i]!))
  const bend = base.bend.map((b, i) => b.map((v, j) => v * fade(i) + a.necks * 0.18 * start * (j === 0 ? 0.3 : 1))) as XexookPose['bend']
  // the peeking neck leans forward from its foot (bent before it rises), so it comes out through the crack at the
  // front; straight up it went through the valve lying over it. Its head nods back up level.
  const lunge = keyed([[3.15, 0], [3.5, 1], [5.05, 1], [5.3, 0]], u)
  bend[1] = bend[1].map((v, j) => v + a.necks * lunge * PEEK_BEND[j]!) as Four
  const lean = base.lean.map((b, i) => b.map((v) => v * fade(i))) as XexookPose['lean']
  return {
    ...base,
    rock: a.bob * 0.004 * shiver,
    bend,
    lean,
    nod: base.nod.map((v, i) => v * fade(i) + a.heads * 0.25 * start + (i === 1 ? -a.necks * lunge * (PEEK_BEND[0]! + PEEK_BEND[1]! + PEEK_BEND[2]! + PEEK_BEND[3]!) : 0)) as Three,
    yaw: base.yaw.map((v, i) => v * fade(i) + (i === 1 ? a.heads * look : 0)) as Three,
    jaw: [0, 1, 2].map(() => a.jaws * 0.35 * start) as Three,
    cock: [a.claws * 0.7 * tuck, a.claws * 0.7 * tuck],
    twitch: base.twitch.map((v) => v * (1 - tuck)) as [number, number],
    clawSway: base.clawSway.map((v) => v * (1 - tuck)) as [number, number],
    hide: hide.map((h) => a.necks * h) as Three,
    shut: a.necks * shut,
  }
}

/** one swimming stroke (s): the abdomen's wave and the tail fan's paddle; the swimmerets beat three times in it */
const STROKE = 1.15
/** how the swimming necks reach forward, per bone (rad, − = forward); the heads nod back up level */
const SWIM_REACH = [-0.3, -0.2, -0.12, -0.05]
/**
 * Swimming, like a mantis shrimp: lifted off the ground and gliding, the swimmerets beating fast in a ripple running
 * from the tail forward, the abdomen and tail fan undulating up and down (a stronger flick every third stroke surges
 * it forward), the walking legs tucked back under the thorax and the claws folded tight; the three necks reach forward
 * like eels, each rippling side to side on its own phase with its head held level, the jaws just parted.
 */
export function swimPose(t: number, a: XexookAmount = XEXOOK_AMOUNT): XexookPose {
  const u = t * a.rate
  const ph = (2 * Math.PI * u) / STROKE
  // every third stroke a stronger flick (0 … 1, peaking mid-stroke)
  const kick = Math.max(0, Math.sin(ph / 3 - 0.4)) ** 4
  const wave = (j: number) => Math.sin(ph - j * 0.9)
  const reach = SWIM_REACH.reduce((x, y) => x + y, 0)
  const bend = [0, 1, 2].map((i) => SWIM_REACH.map((r, j) => a.necks * (r + 0.05 * Math.sin(ph + i * 2.1 - j * 0.8)))) as XexookPose['bend']
  const lean = [0, 1, 2].map((i) => [0, 1, 2, 3].map((j) => a.necks * 0.14 * Math.sin(ph * 0.8 + i * 2.3 - j * 1.1))) as XexookPose['lean']
  return {
    ...FROZEN,
    bob: a.bob * (0.16 + 0.018 * Math.sin(ph + 1.4) + 0.012 * kick),
    rock: a.bob * 0.03 * kick,
    pitch: a.bob * (0.04 * Math.sin(ph + 0.6) - 0.03 * kick),
    breath: 1 + 0.008 * Math.sin((2 * Math.PI * t) / 2.8),
    sway: a.bob * 0.03 * Math.sin(ph * 0.5),
    abd: [0, 1, 2].map((j) => a.tail * 0.03 * Math.sin(ph * 0.5 - j * 0.7)) as Three,
    abdLift: [0, 1, 2].map((j) => a.tail * (0.07 + 0.1 * kick) * wave(j + 1)) as Three,
    fan: a.tail * (0.22 + 0.25 * kick) * wave(4),
    bend,
    lean,
    // (the lean's ripple turns the head; turn it back so it keeps looking where it swims)
    yaw: [0, 1, 2].map((i) => -a.heads * 0.25 * Math.sin(ph * 0.8 + i * 2.3 - 3 * 1.1)) as Three,
    nod: [0, 1, 2].map((i) => -a.necks * reach + a.heads * 0.04 * Math.sin(ph + i)) as Three,
    jaw: [0, 1, 2].map((i) => a.jaws * (0.05 + 0.05 * Math.sin(ph * 0.5 + i * 1.7))) as Three,
    cock: [a.claws * 0.8, a.claws * 0.8],
    clawSway: [a.claws * 0.15 * Math.sin(ph), a.claws * 0.15 * Math.sin(ph)],
    // swung back to trail under the thorax, the knees folded a little, fluttering (lifted, they folded up into the
    // flanks)
    swing: [0, 1, 2, 3, 4, 5].map((k) => a.legs * (-0.6 + 0.08 * Math.sin(ph - (k >> 1)))) as Six,
    knee: [0, 1, 2, 3, 4, 5].map((k) => a.legs * (0.35 + 0.08 * Math.sin(ph - (k >> 1) - 0.8))) as Six,
    // the swimmerets: three quick beats a stroke, the ripple running forward from the tail
    swim: [0, 1, 2, 3, 4].map((j) => a.swim * (0.55 + 0.2 * kick) * Math.sin(3 * ph + j * 0.9)) as XexookPose['swim'],
  }
}

/** one strike (s) */
const STRIKE = 2.4
/** The mantis shrimp's punch: the claws cock back tight, flick out fast (the club swinging up level and out in front,
 * the dactyl snapping open forward from its fold), hold a beat, then fold slowly back; the necks rear as it cocks. */
export function strikePose(t: number, a: XexookAmount = XEXOOK_AMOUNT): XexookPose {
  const u = (t * a.rate) % STRIKE
  const cock = keyed([[0, 0], [0.6, 1], [0.72, 1], [0.8, 0]], u)
  const strike = keyed([[0.72, 0], [0.82, 1], [1.1, 1], [1.9, 0]], u)
  const base = idlePose(t, { ...a, claws: 0, necks: a.necks * 0.5, jaws: 0 })
  const bend = base.bend.map((b) => b.map((v, j) => v + a.necks * (0.06 * cock - 0.04 * strike) * (j === 0 ? 0.5 : 1))) as XexookPose['bend']
  // (how each joint turns: see ClawDesign.motion)
  return {
    ...base,
    rock: a.bob * (-0.015 * cock + 0.02 * strike),
    bend,
    cock: [a.claws * cock, a.claws * cock],
    strike: [a.claws * strike, a.claws * strike],
  }
}

const _q = new THREE.Quaternion()
const _q2 = new THREE.Quaternion()
const _v = new THREE.Vector3()
/** Sets the rig's bones to a pose (the jaws' rest is `jawShut`, pressing the lips together). */
export function applyPose(bones: THREE.Bone[], rig: XexookRig, jawShut: JawShut, pose: XexookPose) {
  const rest = (i: number): V3 => {
    const pi = rig.parent[i]!
    const pv = rig.pivot[i]!
    return pi < 0 ? pv : sub(pv, rig.pivot[pi]!)
  }
  const root = bones[0]!
  const r0 = rest(0)
  root.position.set(r0[0] + pose.rock, r0[1] + pose.bob, r0[2])
  root.rotation.set(0, pose.sway, pose.pitch)
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  rig.abd.forEach((bi, j) => bones[bi]!.rotation.set(0, pose.abd[j]!, pose.abdLift[j]!))
  bones[rig.fan]!.rotation.set(0, 0, pose.fan)
  bones[rig.valve]!.rotation.set(0, 0, -CLAM.open * pose.shut)
  rig.heads.forEach((h, i) => {
    // the hide: the neck shrinks about its foot in the bowl and its bones telescope down into each other
    const r = pose.hide[i]!
    bones[h.base]!.scale.setScalar(1 - HIDE.shrink * r)
    const tele = 1 - HIDE.tele * r
    for (const bi of [...h.neck, h.bone]) {
      const q = rest(bi)
      bones[bi]!.position.set(q[0] * tele, q[1] * tele, q[2] * tele)
    }
    h.neck.forEach((bi, j) => bones[bi]!.rotation.set(pose.lean[i]![j]!, 0, pose.bend[i]![j]!))
    // the head turns about its own up, then nods about its own left; the jaw drops about the head's left (− opens)
    _q.setFromAxisAngle(_v.set(...h.u), pose.yaw[i]!)
    _q2.setFromAxisAngle(_v.set(...h.l), pose.nod[i]!)
    bones[h.bone]!.quaternion.copy(_q).multiply(_q2)
    const jaw = bones[h.jaw]!
    jaw.quaternion.setFromAxisAngle(_v.set(...h.l), jawShut.turn - pose.jaw[i]!)
    const rj = rest(h.jaw)
    const th = pose.thrust[i]!
    const up = jawShut.lift
    jaw.position.set(rj[0] + h.f[0] * th + h.u[0] * up, rj[1] + h.f[1] * th + h.u[1] * up, rj[2] + h.f[2] * th + h.u[2] * up)
  })
  const m = rig.clawMotion
  rig.claws.forEach((c, s) => {
    ;[c.arm, c.fore, c.hook].forEach((bi, j) => {
      const a = pose.cock[s]! * m.cock[j]! + pose.strike[s]! * m.strike[j]! + pose.twitch[s]! * m.twitch[j]! + pose.clawSway[s]! * m.sway[j]!
      bones[bi]!.quaternion.setFromAxisAngle(_v.set(...c.axes[j]!), a)
    })
  })
  rig.legs.forEach((lg, k) => {
    bones[lg.hip]!.rotation.set(-lg.side * pose.lift[k]!, lg.side * pose.swing[k]!, 0)
    bones[lg.knee]!.rotation.set(-lg.side * pose.knee[k]!, 0, 0)
  })
  rig.swim.forEach((bi, j) => bones[bi]!.rotation.set(0, 0, pose.swim[j]!))
}
