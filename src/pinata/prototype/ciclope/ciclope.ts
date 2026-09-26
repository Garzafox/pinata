// PROTOTYPE — el cíclope, a neon alebrije lizard spirit for the piñata garden (after the user's photo of a hand-painted
// Oaxacan alebrije, docs/reference/animals/ciclope/user-alebrije.png), built procedurally once, standing, then posed by
// bones.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a compact chameleon body flattened side to side with its
//             back arched up to the shoulders, a short thick neck, a round head that is almost all eye, slim straight
//             fore legs, crouched hind legs under big bulging haunches (each its own blended volume), mitten feet, a
//             halo of leaf plumes rooted in a ridge over the top and back of the skull, and a tail that rises from the
//             rump and coils into a flat spiral (an explicit planar spiral tube, tapering to a round tip). The eye's
//             socket (an almond cut into the face, inked dark), two thick lid rolls laid on the head round it (meeting
//             in points at the corners), two comma nostrils on a small snout and a wide mouth (a slab cut under the
//             snout into a thin cavity: palate, tongue floor and throat) are sculpted in.
//             Cíclope space: +x forward, +y up (the ground is y = 0), +z the cíclope's left.
//   regions — a 3D grid of band regions painted per part (indigo body grading to violet at the haunches, violet lids,
//             mint leaves); ../paper/tileMaterial.ts lays paper tiles over it. The light blue underside and the violet
//             lids are smooth per-vertex `wash`es over the tiles (by how much the surface faces down; by nearness to
//             the lid rolls), so their edges follow the form without the grid's steps.
//   decals  — the alebrije's painted pattern, drawn per fragment over the tiles (see CiclopeStage's decal patch): each
//             vertex carries a decal's own 2D coordinates and its id, so dots are round and spirals, comb strokes, leaf
//             motifs and the crest's rims and herringbone veins are crisp at any mesh size. Wave rings are per-vertex
//             distances.
//   skin    — weighted to the bones (root, neck, head, jaw, a tail root and eight bones down the coil, an upper and a lower bone per
//             leg, one per leaf) by nearness to each group of parts; the jaw takes what lies under the mouth's slab.
//   flaps   — tile-sized paper flaps at the silhouette only (../paper/flaps.ts outline mode): back, haunches, tail.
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
/**
 * The body's simplification, in two passes (the gallo's, see simplifyCiclope). The crest on its own first: the leaves
 * are thin plates whose normals turn right round at every rim, so a heavy normal weight keeps them dense for nothing;
 * theirs is light, with the rim's ink weighed so its line holds. Then everything else with the crest pinned, at the
 * guide's error (about half a mesher cell) and normal weight. In both the decals' ids weigh heavily, so a triangle never
 * spans two decals, and the washes keep enough vertices to hold their edges; the mouth, the socket and the wave rings
 * stay pinned (`keep`).
 */
/** the wave rings' vertices this close to a ring's edge (its per-vertex distance) stay pinned: their line is that
 * distance interpolated, so it needs the fine mesh's spacing right at the edge, not a wide band round it */
const RING_KEEP = 0.012
export interface CiclopeSimplify {
  body: SimplifySettings
  crest: SimplifySettings
}
export const MESH_SIMPLIFY: CiclopeSimplify = {
  body: { error: 0.006, weights: { normal: 3.5, decal: 6, wash: 3 } },
  crest: { error: 0.004, weights: { normal: 1, decal: 6, ink: 3 } },
}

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
/** rotate v about unit axis k by angle a (Rodrigues) */
const rot = (v: V3, k: V3, a: number): V3 => {
  const c = Math.cos(a)
  const s = Math.sin(a)
  return add(add(mul(v, c), cross(k, v), s), k, dot(k, v) * (1 - c))
}

// ── the shape ───────────────────────────────────────────────────────────────
interface Leg {
  /** hip (or shoulder) → knee (or elbow) → ankle (or wrist), left side (+z); the right mirrors it */
  pts: [V3, V3, V3]
  r: [number, number, number]
  /** the foot's centre and radii (a flat mitten, two toe lobes in front) */
  foot: V3
  footR: V3
}

/** The body: the torso squashed side to side, the back's arch up to the shoulders and the belly's swell. */
const TORSO = { chest: [0.1, 0.44, 0] as V3, rump: [-0.2, 0.4, 0] as V3, r: [0.17, 0.16] as [number, number], flat: 0.76 }
const BACK = { c: [0.0, 0.54, 0] as V3, r: [0.24, 0.1, 0.09] as V3 }
const BELLY = { c: [-0.05, 0.36, 0] as V3, r: [0.24, 0.12, 0.11] as V3 }
const NECK = { pts: [[0.1, 0.52, 0], [0.2, 0.66, 0]] as V3[], r: [0.14, 0.14] }
/** the head: centre, radius, pitch (+ = up) and its ellipsoid's radii as fractions of R */
const HEAD = { c: [0.3, 0.83, 0] as V3, R: 0.21, pitch: 0, shape: [0.95, 1, 1.12] as V3 }
/** the eye (head-local, fractions of R): its centre, radius and tilt up (rad: the ball faces the way the head's front
 * does there, so its lower half doesn't sink behind the lower lid); the almond's corner and its upper and lower heights
 * (fractions of the eye's radius; the corner inside the ball's disc and the rolls' ends, so no empty socket shows past
 * the ball), how round its arcs are (1: a parabola, pointed where they meet), the upper and lower lid rolls' radius at
 * their middle (fractions of the eye's radius) and at their ends (fractions of the middle's), and how deep they sink */
const EYE = { at: [0.42, 0.08, 0] as V3, r: 0.8, tilt: 0.12, corner: 1.38, up: 0.96, down: 0.8, round: 1, lidU: 0.15, lidL: 0.13, lidEnd: 0.3, sink: 0.3 }
/** the lower face (head-local, fractions of R): the snout under the eye and the jaw lobe under it, and the mouth's
 * height at the front */
const FACE = { snout: [0.78, -0.78, 0] as V3, snoutR: [0.28, 0.15, 0.46] as V3, chin: [0.42, -0.9, 0] as V3, chinR: [0.6, 0.28, 0.72] as V3, mouth: -0.9 }
/** straight, slim fore legs under the chest; crouched hind legs under the haunches */
const FRONT: Leg = { pts: [[0.12, 0.36, 0.085], [0.14, 0.2, 0.11], [0.15, 0.07, 0.115]], r: [0.056, 0.044, 0.037], foot: [0.18, 0.03, 0.118], footR: [0.054, 0.03, 0.041] }
const HIND: Leg = { pts: [[-0.19, 0.24, 0.14], [-0.07, 0.12, 0.16], [-0.19, 0.055, 0.15]], r: [0.06, 0.045, 0.037], foot: [-0.12, 0.03, 0.155], footR: [0.054, 0.03, 0.041] }
/** the haunch: its own bulging volume over the hind leg's hip */
const HAUNCH = { c: [-0.19, 0.25, 0.1] as V3, r: [0.14, 0.14, 0.095] as V3 }
/**
 * The crest: a halo of leaves fanned from a pivot inside the skull (head-local, fractions of R), rooted in a ridge over
 * its top and back. Leaf f ∈ [−1, 1] across the fan leans back from straight up by `tilt` (the middle leaf a little,
 * the outer ones nearly flat behind the head, so from the side the fan arcs over the back of the head) and out to its
 * side by `spread`·f (so from the front it opens wide); its face turns toward the front and out to its side by `face`
 * (the middle leaf's to the least, the outer ones' to the most).
 * Lengths and half-widths run from the middle leaf to the outer ones; `thick` is the leaves' thickness and `twist` how
 * much alternate leaves turn about their length (rad).
 */
const CREST = {
  n: 11,
  pivot: [-0.3, 0.1, 0] as V3,
  tilt: [0.18, 1.42] as [number, number],
  spread: 1.08,
  face: [0.75, 0.95] as [number, number],
  len: [0.47, 0.4] as [number, number],
  width: [0.08, 0.07] as [number, number],
  thick: 0.036,
  twist: 0.22,
}
/** the tail: lead-in points from the rump to the coil, the coil's centre, outer and inner radius, turns, start angle
 * (rad, in the xy plane) and direction (−1 clockwise seen from the left side), tube radius at the root, the coil's
 * start and the tip */
const TAIL = {
  lead: [[-0.27, 0.45, 0], [-0.4, 0.49, 0], [-0.53, 0.5, 0]] as V3[],
  c: [-0.66, 0.72, 0] as V3,
  r0: 0.22,
  r1: 0.05,
  turns: 1.5,
  th0: -Math.PI / 2,
  dir: -1 as 1 | -1,
  tube: [0.075, 0.042, 0.027] as [number, number, number],
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['indigo', 'cobalt', 'purple', 'violet', 'magenta', 'lid', 'mint', 'teal', 'foot'] as const
export type Region = (typeof REGIONS)[number]
export const PALETTE: Record<Region, Rgb> = {
  // a deep neon indigo, a brighter cobalt on the head and neck, grading through purple to violet and magenta at the
  // haunches; violet lids; mint leaves on a teal ridge (the light blue underside is WASH, over the tiles)
  indigo: [0x2a, 0x2a, 0xa8],
  cobalt: [0x24, 0x40, 0xd0],
  purple: [0x4c, 0x2c, 0xb8],
  violet: [0x7a, 0x2f, 0xc2],
  magenta: [0xa4, 0x2a, 0xb4],
  lid: [0x9b, 0x4d, 0xff],
  mint: [0x55, 0xff, 0xbc],
  teal: [0x1c, 0x8c, 0xc8],
  foot: [0x2a, 0x2a, 0xa8],
}
export const BARE_REGIONS: Region[] = []
/** the washes' colours (see `wash`): the throat's and belly's light blue where the surface faces down, the lids' violet */
export const WASH: [Rgb, Rgb] = [[0x56, 0x8c, 0xff], PALETTE.lid]
export const CICLOPE_PAPER = (tileScale = 1): Paper => ({
  colors: REGIONS.map((r) => PALETTE[r]),
  tileW: TILE_W * tileScale,
  tileH: TILE_H * tileScale,
  vox: VOX,
})
/** the pattern's colours */
const INK_COL = {
  orange: [0xff, 0x8a, 0x1f] as Rgb,
  yellow: [0xff, 0xd3, 0x1f] as Rgb,
  cyan: [0x2f, 0xd8, 0xff] as Rgb,
  red: [0xff, 0x2e, 0x7a] as Rgb,
  navy: [0x1b, 0x1f, 0x7a] as Rgb,
  tongue: [0xff, 0x6e, 0xa0] as Rgb,
  palate: [0x6a, 0x16, 0x46] as Rgb,
}

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

// ── decals ──────────────────────────────────────────────────────────────────
/** decal kinds (the stage's shader draws them from the same numbers: keep decalDist and its GLSL in step) */
export const DECAL = { dot: 1, spiral: 2, comb: 3, almond: 4, leaf: 5, dist: 6, fill: 7, comma: 8, wave: 9 } as const
/** A decal's shape as the shader reads it: [kind, s1, s2, s3] and [s4, s5, s6, s7], and its sRGB colour. */
export interface Decal {
  a: [number, number, number, number]
  b: [number, number, number, number]
  color: Rgb
}
/** the leaves' ink: rim width (in from the outline, over the rounded edge onto the face), midrib half-width, vein
 * half-width, vein spacing and slant, and where along the leaf (from its base, model units) the ink starts: past the
 * casque, where the leaf turns mint */
export const LEAF_INK = { rim: 0.011, mid: 0.004, vein: 0.003, period: 0.04, slant: 0.9, from: 0.135 }

/** A decal's signed distance (< 0 inked) at its own 2D coordinates (u, v): the CPU twin of the stage's GLSL. */
export function decalDist(d: Decal, u: number, v: number): number {
  const [kind, s1, s2, s3] = d.a
  const [s4, s5] = d.b
  switch (kind) {
    case DECAL.dot:
      return Math.hypot(u, v) - s1
    case DECAL.spiral: {
      // an Archimedean spiral of `turns` turns out to radius R, stroke half-width hw, with a round dot at its heart
      const R = s1
      const turns = s2
      const hw = s3
      const a = R / (2 * Math.PI * turns)
      const rho = Math.hypot(u, v)
      let th = Math.atan2(v, u)
      if (th < 0) th += 2 * Math.PI
      const t = Math.floor((rho / a - th) / (2 * Math.PI))
      let best = rho - hw * 1.3
      for (const k of [t, t + 1]) {
        const r = a * (th + 2 * Math.PI * k)
        if (r < 0 || r > R) continue
        best = Math.min(best, Math.abs(rho - r) - hw)
      }
      return best
    }
    case DECAL.comb: {
      // `count` tapered strokes stacked along v, each running along u (slanted by s5), from hw s4 at the root to 0.35×
      const count = s1
      const gap = s2
      const L = s3
      const hw = s4
      const slant = s5
      const k = Math.round(v / gap + (count - 1) / 2)
      let best = 1
      for (const j of [k - 1, k, k + 1]) {
        if (j < 0 || j > count - 1) continue
        const v0 = (j - (count - 1) / 2) * gap
        const du = u
        const dv = v - v0 - u * slant
        const h = Math.min(1, Math.max(0, du / L))
        best = Math.min(best, Math.hypot(du - h * L, dv) - hw * (1 - 0.65 * h))
      }
      return best
    }
    case DECAL.almond:
      return vesica(Math.abs(v), Math.abs(u), s1 / 2, s2)
    case DECAL.leaf:
      return leafInk(u, v, s1, s2)
    case DECAL.dist:
      return u
    case DECAL.fill:
      return -1
    case DECAL.comma: {
      // a round head of radius s1 at the origin and a tail leaving it along +u, curling toward −v (+v when s4 < 0: the
      // other nostril's mirror) on a circle of radius s3 through `s2` rad, tapering to a point
      const r = s1
      const span = s2
      const c = s3
      const w = s4 < 0 ? -v : v
      const phi = Math.min(span, Math.max(0, Math.atan2(u, w + c)))
      const tu = c * Math.sin(phi)
      const tv = -c + c * Math.cos(phi)
      return Math.min(Math.hypot(u, w) - r, Math.hypot(u - tu, w - tv) - r * 0.8 * (1 - phi / span))
    }
    case DECAL.wave: {
      // a wavy stroke along u: half-length s1, amplitude s2, wavelength s3, half-width s4
      const k = (2 * Math.PI) / s3
      const dv = Math.abs(v - s2 * Math.sin(k * u)) / Math.hypot(1, s2 * k * Math.cos(k * u))
      return Math.max(dv - s4, Math.abs(u) - s1)
    }
  }
  return 1
}

/** iq's vesica (a lens pointed at both ends along y): half-length b, half-width w; x, y ≥ 0 */
function vesica(x: number, y: number, b: number, w: number) {
  const r = (b * b) / w / 2 + w / 2
  const d = r - w
  return (y - b) * d > x * b ? Math.hypot(x, y - b) : Math.hypot(x + d, y) - r
}
/** the vesica's half-width at y (from its middle) */
function vesicaWidth(y: number, b: number, w: number) {
  const r = (b * b) / w / 2 + w / 2
  return Math.sqrt(Math.max(0, r * r - y * y)) - (r - w)
}
/** A leaf's navy ink at (u along from its base, v across): the midrib and herringbone veins (its rim is the body's
 * ink, see buildCiclope). */
function leafInk(u: number, v: number, L: number, W: number) {
  const w = vesicaWidth(u - L / 2, L / 2, W)
  const av = Math.abs(v)
  let d = 1
  // (from where the leaf turns mint above the casque: at the root the ink broke into sawtooth scraps)
  if (u > Math.max(0.1 * L, LEAF_INK.from) && u < 0.9 * L) d = Math.min(d, av - LEAF_INK.mid)
  if (av > LEAF_INK.mid && av < w - LEAF_INK.rim && u > Math.max(0.12 * L, LEAF_INK.from + 0.02) && u < 0.84 * L) {
    const t = u - LEAF_INK.slant * av
    const e = Math.abs(((t / LEAF_INK.period + 0.5) % 1 + 1) % 1 - 0.5) * LEAF_INK.period
    d = Math.min(d, e / Math.hypot(1, LEAF_INK.slant) - LEAF_INK.vein)
  }
  return d
}

/** A decal placed on the body: its bounding sphere, and the vertex's own coordinates in it (null: not on it). */
interface Placed {
  decal: Decal
  bc: V3
  br: number
  uv: (p: V3, n: V3) => [number, number] | null
}

/** a flat decal centred on surface point c (normal n), its u axis along `uDir` (projected onto the surface) */
function planar(decal: Decal, c: V3, n: V3, uDir: V3, reach: number, depth = 0.04): Placed {
  const t = tangent(uDir, n)
  const e1 = norm(len(t) > 0.3 ? t : tangent([0, 1, 0], n))
  const e2 = cross(n, e1)
  return {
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
export interface CiclopeRig {
  bones: string[]
  parent: number[]
  pivot: V3[]
  /** per leaf: its bone, the fan's sideways position (−1 … 1), its face normal and its fan tangent */
  leaves: { bone: number; phi: number; n: V3; t: V3 }[]
  /** the tail bones' curl direction: rotation about +z that tightens the coil */
  curl: number
}
export interface Ciclope {
  /** the whole body, skinned to rig.bones; carries `ink` (the socket's and the mouth's walls, the leaves' rims), `decal` (the pattern, see
   * Decal) for the stage's patch */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  /** the eye's scale (the shared Eye's units) */
  eyeScale: number
  decals: Decal[]
  flaps: Flap[][]
  rig: CiclopeRig
  /** the tongue (rest pose, riding the jaw): its root, direction forward, length at rest and flicked out, and its root's
   * radius */
  tongue: { p: V3; dir: V3; len: number; reach: number; r: number }
  /** where the eat clip's flower stands (on the ground) and how tall */
  food: { x: number; h: number }
  /** how far the jaw is raised at rest (model units, along the head's up) to press the lips together: the slab's whole
   * gap, so the lips meet along the mouth's full length and round its corners (a hinge rotation shut only the front,
   * leaving a dark slot at each corner); the lift fades out as the jaw opens */
  jawShut: number
}

/** The body's ink (tileMaterial's Ink): navy along the lips, round the eye's socket and round the leaves' rims; near
 * black deep in the mouth (drawn flat after the lights by the stage: the stretched throat reads as a hollow, not a
 * sheet). */
export const MOUTH_INK: Ink = [
  { below: 0.003, color: [0x1b, 0x1f, 0x7a] },
  { below: -0.02, color: [0x08, 0x04, 0x10] },
]

/** the bones: the tail's root, then TAIL_N down its coil; the upper and lower leg bones (FL, FR, BL, BR) after them */
const TAIL0 = 4
const TAIL_N = 8
const LEG_UP = TAIL0 + 1 + TAIL_N
const LEG_LOW = LEG_UP + 4

/** how far the flicked tongue reaches from its root (× the head's radius): the old rest length (0.8R less the root) × 2.1 */
const TONGUE_REACH = 0.82
/** the slab's half-height at the lips (two mesher cells keep them apart) */
const SLAB_H = 0.0105
/** τ for the skin weights' falloff */
const SKIN_TAU = 0.03

/** the painted motifs' size */
const MOTIF = 1

export function buildCiclope(flapSettings: OutlineFlapSettings, simplify: CiclopeSimplify | null): Ciclope {
  const R = HEAD.R
  const H = HEAD.c
  const HC = Math.cos(HEAD.pitch)
  const HS = Math.sin(HEAD.pitch)
  /** head-local (x forward, y up, z left; model units) → model space */
  const hdir = (l: V3): V3 => [l[0] * HC - l[1] * HS, l[0] * HS + l[1] * HC, l[2]]
  const hat = (l: V3): V3 => add(H, hdir(l))
  const hlocal = (p: V3): V3 => {
    const q = sub(p, H)
    return [q[0] * HC + q[1] * HS, -q[0] * HS + q[1] * HC, q[2]]
  }
  const HEAD_AXES: [V3, V3, V3] = [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]]
  const mirror = (p: V3): V3 => [p[0], p[1], -p[2]]

  // ── body parts ──
  const parts: Part[] = []
  const torso = squashed(tube('torso', [TORSO.chest, TORSO.rump], TORSO.r, 0), [0, 0, 0], [0, 0, 1], TORSO.flat)
  parts.push(torso)
  parts.push(ellipsoid('back', BACK.c, BACK.r, 0.09))
  parts.push(ellipsoid('belly', BELLY.c, BELLY.r, 0.08))
  parts.push(tube('neck', NECK.pts, NECK.r, 0.09))
  const head = ellipsoid('head', H, [HEAD.shape[0] * R, HEAD.shape[1] * R, HEAD.shape[2] * R], 0.1, HEAD_AXES)
  parts.push(head)
  // the lower face: a soft jaw lobe under the eye, and the small snout on it
  parts.push(ellipsoid('chin', hat(mul(FACE.chin, R)), mul(FACE.chinR, R), 0.07, HEAD_AXES))
  parts.push(ellipsoid('snout', hat(mul(FACE.snout, R)), mul(FACE.snoutR, R), 0.05, HEAD_AXES))

  // the tail: the lead-in from the rump, then the coil (radius shrinking linearly with its angle), tapering throughout
  const T = TAIL
  const tailPts: V3[] = [...T.lead]
  const tailR: number[] = T.lead.map((_, i) => T.tube[0] + ((T.tube[1] - T.tube[0]) * i) / T.lead.length)
  const coilN = Math.round(T.turns * 28)
  for (let i = 0; i <= coilN; i++) {
    const s = i / coilN
    const th = T.th0 + T.dir * s * T.turns * 2 * Math.PI
    const r = T.r0 + (T.r1 - T.r0) * s
    tailPts.push([T.c[0] + r * Math.cos(th), T.c[1] + r * Math.sin(th), 0])
    tailR.push(T.tube[1] + (T.tube[2] - T.tube[1]) * s)
  }
  const tail = tube('tail', tailPts, tailR, 0.05, [0, 0, 1])
  parts.push(tail)
  let tailLen = 0
  const tailCum = [0]
  for (let i = 1; i < tailPts.length; i++) tailCum.push((tailLen += len(sub(tailPts[i]!, tailPts[i - 1]!))))
  // the lead-in's share of the tail's length (where the coil starts)
  const coilStart = tailCum[T.lead.length]! / tailLen

  // the haunches: each its own bulging volume, blended wide so it swells out of the flank
  for (const side of [1, -1]) {
    const c = side > 0 ? HAUNCH.c : mirror(HAUNCH.c)
    parts.push(ellipsoid(side > 0 ? 'haunchL' : 'haunchR', c, HAUNCH.r, 0.05))
  }
  // the legs: each leg's tubes, foot and toes unioned with a tiny blend first, then blended onto the body
  const LEGS = ['FL', 'FR', 'BL', 'BR'] as const
  const legParts: Record<string, { upper: Part[]; lower: Part[] }> = {}
  for (const k of LEGS) {
    const L = k[0] === 'F' ? FRONT : HIND
    const side = k[1] === 'L' ? 1 : -1
    const m = (p: V3): V3 => (side > 0 ? p : mirror(p))
    const [a, b, c] = L.pts.map(m) as [V3, V3, V3]
    const upper = tube(`up${k}`, [a, b], [L.r[0], L.r[1]], 0)
    const lower = tube(`low${k}`, [b, c], [L.r[1], L.r[2]], 0)
    const f = m(L.foot)
    const fr = L.footR
    const footE = ellipsoid(`foot${k}`, f, fr, 0)
    // two mitten toes in front, a little apart
    const toes = [1, -1].map((s) => ellipsoid(`toe${k}`, add(f, [fr[0] * 0.8, -fr[1] * 0.15, s * fr[2] * 0.42]), [fr[0] * 0.55, fr[1] * 0.8, fr[2] * 0.48], 0))
    const foot: Part = {
      ...footE,
      br: footE.br + fr[0],
      dist: (x, y, z) => {
        let d = footE.dist(x, y, z)
        for (const t of toes) d = smin(d, t.dist(x, y, z), 0.012)
        // the sole cut flat on the ground
        return -smin(-d, y, 0.01)
      },
    }
    legParts[k] = { upper: [upper], lower: [lower, foot] }
    parts.push(union(`leg${k}`, [upper, lower, foot], 0.012, 0.05))
  }

  // ── the crest: a halo of leaves fanned from a pivot inside the skull, rooted in a ridge over its top and back ──
  const coreField = fieldOf(parts)
  const C = CREST
  const pivot = hat(mul(C.pivot, R))
  const FWD = hdir([1, 0, 0])
  /** leaf f's direction: leaning back from straight up by its tilt, out to its side by its spread */
  const leafDir = (f: number) => {
    const th = C.tilt[0] + (C.tilt[1] - C.tilt[0]) * Math.abs(f) ** 1.15
    // (spaced wider in the middle, where the fan faces the front and its leaves would crowd)
    const ps = C.spread * Math.sign(f) * Math.abs(f) ** 0.8
    return norm(add(mul(hdir([-Math.sin(th), Math.cos(th), 0]), Math.cos(ps)), [0, 0, 1], Math.sin(ps)))
  }
  const leaves: { part: Part; base: V3; d: V3; l: V3; n: V3; L: number; W: number; phi: number; root: V3 }[] = []
  const ridgePts: V3[] = []
  for (let i = 0; i < C.n; i++) {
    const f = C.n === 1 ? 0 : (i / (C.n - 1)) * 2 - 1
    const d = leafDir(f)
    // its face: toward the front and out to its own side (so it reads face-on from the front and from the side),
    // alternate leaves turned a little about their length, so the fan isn't one sheet
    const want = add(FWD, [0, 0, Math.sign(f) || 1], C.face[0] + (C.face[1] - C.face[0]) * Math.abs(f) ** 0.8)
    let n = norm(tangent(want, d))
    n = rot(n, d, (i % 2 ? 1 : -1) * C.twist)
    const l = cross(n, d)
    const L = C.len[0] + (C.len[1] - C.len[0]) * Math.abs(f) ** 1.4
    const W = C.width[0] + (C.width[1] - C.width[0]) * Math.abs(f)
    const root = hitSurface(coreField, pivot, d, 1).p
    ridgePts.push(root)
    const base = add(root, d, -0.06)
    leaves.push({ part: leafPart(`leaf${i}`, base, d, l, n, L + 0.06, W, C.thick), base, d, l, n, L: L + 0.06, W, phi: f, root })
  }
  // the casque the leaves grow from: a thick rounded crescent over the top and back of the skull through their roots,
  // blended wide into it
  const ridge = tube('ridge', ridgePts, ridgePts.map((_, i) => 0.042 + 0.02 * Math.sin((Math.PI * (i + 0.5)) / ridgePts.length)), 0.05)
  parts.push(ridge)
  for (const lf of leaves) parts.push({ ...lf.part, k: 0.022 })

  // ── the eye, its socket and lid rolls ──
  const re = EYE.r * R
  const eyeC = hat(mul(EYE.at, R))
  const en = hdir([Math.cos(EYE.tilt), Math.sin(EYE.tilt), 0])
  const eup = hdir([-Math.sin(EYE.tilt), Math.cos(EYE.tilt), 0])
  const elat: V3 = [0, 0, 1]
  const cornerW = EYE.corner * re
  /** the almond's upper and lower edge heights at lateral ζ (fraction of the corner): arcs meeting in points */
  const arc = (zeta: number, h: number) => h * re * Math.max(0, 1 - zeta * zeta) ** EYE.round
  /** A lid roll: a tube along the almond's edge laid on the head's round front (so its ends wrap back round the head
   * and the head closes round it), sunk a third into it, thick in the middle and thinning to a point at the corners. */
  const lidPts = (sign: 1 | -1, h: number, thick: number) => {
    const pts: V3[] = []
    const radii: number[] = []
    for (let i = 0; i <= 20; i++) {
      const zeta = (i / 20) * 2 - 1
      const q = add(add(eyeC, elat, zeta * cornerW), eup, sign * arc(zeta, h))
      const rr = thick * re * (EYE.lidEnd + (1 - EYE.lidEnd) * Math.sqrt(1 - zeta * zeta))
      // (out from the almond's edge by most of its radius: the roll is whole, its inner edge laps just over the ball)
      const s = hitSurface(head.dist, add(add(q, eup, sign * 0.7 * rr), en, 0.3), mul(en, -1), 0.6).p
      pts.push(add(s, en, -EYE.sink * rr))
      radii.push(rr)
    }
    return { pts, radii }
  }
  const up = lidPts(1, EYE.up, EYE.lidU)
  const dn = lidPts(-1, EYE.down, EYE.lidL)
  // (blended tight: a crease round each roll, so it reads as a roll on the head, not a swelling of it)
  const lidRollParts = [tube('lidU', up.pts, up.radii, 0.014, en), tube('lidL', dn.pts, dn.radii, 0.014, en)]
  /** the head without its lid rolls: the socket is cut from it, and the rolls blended on after, whole (cut with it, their
   * inner halves showed as a flat dark wall round the ball; whole, they lap round over its edge) */
  const unlidded = fieldOf(parts)
  parts.push(...lidRollParts)
  /** the socket: the almond's inside, cut down to a cup a hair behind the eyeball's dome (the shared Eye's ball is a
   * sphere squashed to half along its axis), so no tunnel of socket wall shows between the ball and the lids */
  const socket = (p: V3) => {
    const q = sub(p, eyeC)
    const a = dot(q, en)
    const l = dot(q, elat)
    const v = dot(q, eup)
    const zeta = Math.min(1, Math.abs(l) / cornerW)
    const top = arc(zeta, EYE.up)
    const bot = -arc(zeta, EYE.down)
    const inside = Math.max(v - top, bot - v, Math.abs(l) - cornerW) * 0.8
    const r = Math.hypot(l, v) / re
    const cup = 0.5 * re * Math.sqrt(Math.max(0, 1 - r * r)) - 0.05 * re
    return Math.max(inside, (cup - a) * 0.8)
  }

  // ── face: nostrils and the mouth ──
  const plain = fieldOf(parts)
  const snoutC = hat(mul(FACE.snout, R))
  // the nostrils: a small shallow pit each at the snout's front, the comma itself inked over it (a decal: the carved
  // comma's ink came out as blotches)
  const nostrils: Part[] = []
  const nostrilAt: { p: V3; n: V3; along: V3; side: number }[] = []
  for (const side of [1, -1]) {
    const { p, n } = hitSurface(plain, snoutC, hdir(norm([0.9, 0.3, 0.3 * side])), 0.5)
    const along = norm(tangent(add(hdir([0, 1, 0]), [0, 0, side], 0.7), n))
    const across = cross(n, along)
    nostrils.push(ellipsoid('nostril', add(p, n, 0.004), [0.008, 0.007, 0.008], 0, [along, across, n]))
    nostrilAt.push({ p, n, along, side })
  }
  // the mouth: a slab under the snout, its mid-surface y = mouthY(x, z) head-local, rising toward the back corners and
  // domed up across the middle (so no line of sight runs straight through), cut from the front back to the corners
  /** the mouth: its height at the front, how fast it rises toward the corners, its dome across the middle, where its
   * corners are (head-local x), and the jaw's hinge partway along it (only the front of the mouth opens: hinged at the
   * corners, the whole lower head swung open like a hanging box) */
  const MOUTH = { y: FACE.mouth * R, rise: 0.3, dome: 0.012, back: 0.33 * R, width: 0.75 * R, hinge: 0.36 * R }
  const mouthY = (x: number, z: number) => MOUTH.y + MOUTH.rise * Math.max(0, 0.9 * R - x) * 0.5 + MOUTH.dome * Math.max(0, 1 - (z / MOUTH.width) ** 2)
  const slab = (p: V3) => {
    const l = hlocal(p)
    // two cells apart all the way to the corners (a thinner slit meshes into torn, bridged holes), ending at the
    // corners (at the jaw's hinge, so they stay put as it opens) in a rounded commissure: the lips curl into each other
    const dy = Math.abs(l[1] - mouthY(l[0], l[2])) - SLAB_H
    const dx = MOUTH.back - l[0]
    const rc = SLAB_H * 0.9
    return Math.hypot(Math.max(dx + rc, 0), Math.max(dy + rc, 0)) + Math.min(Math.max(dx, dy) + rc, 0) - rc
  }
  const mouthC = hat([0.45 * R, FACE.mouth * R, 0])
  const JAW_HINGE_L: V3 = [MOUTH.hinge, mouthY(MOUTH.hinge, 0) + 0.012, 0]
  /** the jaw's share of the head's weight: a step across the slab's mid-surface, gone by the corners (behind them the
   * skin is whole: a step there sheared open into a crack running back from the corner) */
  const jawShare = (p: V3) => {
    const l = hlocal(p)
    return smooth(0.004, -0.004, l[1] - mouthY(l[0], l[2])) * smooth(MOUTH.back - 0.03, MOUTH.back + 0.006, l[0])
  }
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      const p: V3 = [x, y, z]
      let d = base(x, y, z)
      if (len(sub(p, eyeC)) < re * 1.8) {
        d = -smin(-unlidded(x, y, z), socket(p), 0.012)
        for (const q of lidRollParts) d = smin(d, q.dist(x, y, z), q.k)
      }
      if (len(sub(p, mouthC)) < 1.0 * R) d = -smin(-d, slab(p), 0.01)
      for (const o of nostrils) if (len(sub(p, o.bc)) < 0.04) d = -smin(-d, o.dist(x, y, z), 0.007)
      return d
    }
  const f = carve(plain)
  const eyes: EyeSpec[] = [{ p: eyeC, n: en, up: eup, fwd: hdir([1, 0, 0]) }]

  // ── mesh ──
  const b = bounds(parts, 0.04)
  const body = surfaceNets(f, b.min, b.max, MESH_H)
  const pos = body.attributes.position as THREE.BufferAttribute
  const nrm = body.attributes.normal as THREE.BufferAttribute

  // ── rig ──
  const tailBones = Array.from({ length: TAIL_N + 1 }, (_, i) => `tail${i}`)
  const bones = ['root', 'neck', 'head', 'jaw', ...tailBones, 'upFL', 'upFR', 'upBL', 'upBR', 'lowFL', 'lowFR', 'lowBL', 'lowBR']
  const parent = [-1, 0, 1, 2, 0, ...tailBones.slice(1).map((_, i) => TAIL0 + i), 0, 0, 0, 0, LEG_UP, LEG_UP + 1, LEG_UP + 2, LEG_UP + 3]
  const tailAt = (t: number): V3 => {
    const s = t * tailLen
    let i = 1
    while (i < tailCum.length - 1 && tailCum[i]! < s) i++
    const k = (s - tailCum[i - 1]!) / (tailCum[i]! - tailCum[i - 1]! || 1)
    return add(mul(tailPts[i - 1]!, 1 - k), tailPts[i]!, k)
  }
  /** where the tail's bones start (as fractions of its length): the root, then eight down the coil (enough joints that
   * the display can unroll it to half a turn and roll it back without kinks) */
  const TAIL_T = [0, ...Array.from({ length: TAIL_N }, (_, i) => coilStart + ((1 - coilStart) * i) / TAIL_N)]
  const legPivots = LEGS.map((k) => {
    const L = k[0] === 'F' ? FRONT : HIND
    const pv = k[0] === 'B' ? HAUNCH.c : L.pts[0]
    return k[1] === 'L' ? pv : mirror(pv)
  })
  const kneePivots = LEGS.map((k) => {
    const L = k[0] === 'F' ? FRONT : HIND
    return k[1] === 'L' ? L.pts[1] : mirror(L.pts[1])
  })
  const pivot0: V3[] = [
    [0, 0, 0],
    NECK.pts[0]!,
    add(NECK.pts[NECK.pts.length - 1]!, [0.0, 0.02, 0]),
    hat(JAW_HINGE_L),
    ...TAIL_T.map(tailAt),
    ...legPivots,
    ...kneePivots,
  ]
  const leafBone0 = bones.length
  leaves.forEach((lf, i) => {
    bones.push(`leaf${i}`)
    parent.push(2)
    pivot0.push(lf.root)
  })
  const HEAD_BONE = 2
  const JAW_BONE = 3

  /** bone weights for a rest-pose point */
  const groupOf = (name: string): number | null => {
    if (name === 'torso' || name === 'back' || name === 'belly') return 0
    if (name === 'neck') return 1
    if (['head', 'chin', 'snout', 'ridge', 'lidU', 'lidL'].includes(name)) return 2
    if (name === 'tail') return 3
    if (name === 'haunchL') return 4 + 2
    if (name === 'haunchR') return 4 + 3
    return null
  }
  const nw = bones.length
  const weights = (p: V3): Float64Array => {
    const w = new Float64Array(nw)
    // groups: 0 body, 1 neck, 2 head, 3 tail, 4-7 upper legs, 8-11 lower legs, 12+ leaves
    const G = 12 + leaves.length
    const d = new Float64Array(G).fill(Infinity)
    for (const q of parts) {
      if (len(sub(p, q.bc)) - q.br > 0.25) continue
      const g = groupOf(q.name)
      if (g !== null) d[g] = Math.min(d[g]!, q.dist(...p))
    }
    LEGS.forEach((k, i) => {
      const lp = legParts[k]!
      for (const q of lp.upper) d[4 + i] = Math.min(d[4 + i]!, q.dist(...p))
      for (const q of lp.lower) d[8 + i] = Math.min(d[8 + i]!, q.dist(...p))
    })
    leaves.forEach((lf, i) => (d[12 + i] = lf.part.dist(...p)))
    // only the nearest leg counts (no webs between legs)
    let nearLeg = -1
    let nd = Infinity
    for (let i = 0; i < 4; i++) {
      const m = Math.min(d[4 + i]!, d[8 + i]!)
      if (m < nd) {
        nd = m
        nearLeg = i
      }
    }
    for (let i = 0; i < 4; i++)
      if (i !== nearLeg) {
        // the haunch stays with its leg even when another leg is nearer? no: other legs out
        d[4 + i] = Infinity
        d[8 + i] = Infinity
      }
    let m = Infinity
    for (let g = 0; g < G; g++) m = Math.min(m, d[g]!)
    const e = new Float64Array(G)
    let sum = 0
    for (let g = 0; g < G; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    w[0] = e[0]! / sum
    w[1] = e[1]! / sum
    w[HEAD_BONE] = e[2]! / sum
    // the tail's share split down its bones by where along it p is
    const tw = e[3]! / sum
    if (tw > 1e-5) {
      const info: PartInfo = { t: 0, a: 0, r: 0 }
      tail.info(...p, info)
      const t = info.t
      let rest = tw
      for (let j = TAIL_T.length - 1; j >= 0; j--) {
        const from = TAIL_T[j]!
        const k = j === 0 ? 1 : smooth(from - 0.035, from + 0.035, t)
        w[TAIL0 + j] = rest * k
        rest -= rest * k
      }
    }
    for (let i = 0; i < 4; i++) {
      w[LEG_UP + i] = e[4 + i]! / sum
      w[LEG_LOW + i] = e[8 + i]! / sum
    }
    leaves.forEach((_, i) => (w[leafBone0 + i] = e[12 + i]! / sum))
    if (w[HEAD_BONE]! > 1e-4) {
      const j = jawShare(p)
      w[JAW_BONE] = w[HEAD_BONE]! * j
      w[HEAD_BONE] = w[HEAD_BONE]! * (1 - j)
    }
    return w
  }

  // ── paint ──
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const tiles = paint(parts, b.min, dims, (name, info, jit, p) => {
    const [x, y, z] = p
    // the leaves mint from where they leave the casque; the casque the head's own blue (its edge on the head would
    // step tile by tile), so it reads by its swell
    if (name.startsWith('leaf')) return info.t * (leaves[Number(name.slice(4))]?.L ?? 0.5) + jit * 0.5 < 0.1 ? 'cobalt' : 'mint'
    if (name === 'ridge') return 'cobalt'
    // the head, the lids and the neck cobalt (the lids' violet and the throat's light blue are washes)
    if (name === 'lidU' || name === 'lidL' || name === 'head' || name === 'chin' || name === 'snout' || name === 'neck') return 'cobalt'
    if (name === 'tail') return info.t * tailLen + jit < 0.05 ? 'purple' : 'indigo'
    if (name.startsWith('haunch')) {
      // a magenta heart on the haunch's outer face, violet round it
      const hc = name === 'haunchL' ? HAUNCH.c : mirror(HAUNCH.c)
      const out = Math.hypot(x - hc[0], y - hc[1]) + jit
      return out < HAUNCH.r[0] * 0.55 && Math.abs(z) > Math.abs(hc[2]) ? 'magenta' : 'violet'
    }
    if (name.startsWith('leg')) {
      if (y + jit * 0.3 < 0.05) return 'foot'
      return name.startsWith('legB') ? 'purple' : 'indigo'
    }
    // the torso: indigo at the front grading through purple to violet at the rump
    const bx = x + jit
    if (bx < TORSO.rump[0] + 0.02) return 'violet'
    if (bx < (TORSO.chest[0] + TORSO.rump[0]) / 2) return 'purple'
    return 'indigo'
  })

  // ── decals: the alebrije's pattern ──
  const MS = MOTIF
  const decals: Decal[] = [{ a: [0, 0, 0, 0], b: [0, 0, 0, 0], color: [0, 0, 0] }]
  const placed: Placed[] = []
  const addDecal = (d: Decal) => (decals.push(d), decals.length - 1)
  const place = (p: Placed) => placed.push(p)
  const dotAt = (p: V3, n: V3, r: number, color: Rgb) =>
    place(planar({ a: [DECAL.dot, r, 0, 0], b: [0, 0, 0, 0], color }, p, n, [1, 0, 0], r + 0.03))
  const onSurface = (from: V3, dir: V3) => hitSurface(coreField, from, dir, 1.2)
  // dots along the spine from the neck to the tail's root, orange and yellow in turn: two rows either side of the
  // ridge, staggered (so the side views see them, and neither side is the other's mirror image)
  {
    const x0 = NECK.pts[0]![0] + 0.02
    const x1 = TORSO.rump[0] - 0.1
    const step = 0.05 * MS
    const n = Math.max(4, Math.round((x0 - x1) / step))
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n
      const side = i % 2 ? 1 : -1
      const { p, n: sn } = onSurface([x, 1.6, side * 0.55], [0, -1, -side * 0.42])
      if (p[1] < 0.3) continue
      dotAt(p, sn, 0.0175 * MS, (i >> 1) % 2 ? INK_COL.yellow : INK_COL.orange)
    }
  }
  // the tail: dots down both flat faces (between the rings), wave rings round it
  const RINGS: number[] = []
  {
    const step = 0.12 * MS
    for (let s = 0.06; s < tailLen - 0.08; s += step) RINGS.push(s)
    const dotStep = step / 2
    for (let s = 0.06 + dotStep; s < tailLen - 0.05; s += step) {
      const t = s / tailLen
      const c = tailAt(t)
      for (const side of [1, -1]) {
        const { p, n } = onSurface(add(c, [0, 0, side * 0.2]), [0, 0, -side])
        const r = Math.min(0.0125 * MS, len(sub(p, c)) * 0.34)
        dotAt(p, n, r, Math.round(s / step) % 2 ? INK_COL.orange : INK_COL.yellow)
      }
    }
  }
  const ringIds = RINGS.map(() => addDecal({ a: [DECAL.dist, 0, 0, 0], b: [0, 0, 0, 0], color: INK_COL.cyan }))
  // the collar: a cyan zigzag ring round the neck
  const collarId = addDecal({ a: [DECAL.dist, 0, 0, 0], b: [0, 0, 0, 0], color: INK_COL.cyan })
  const neckA = NECK.pts[0]!
  const neckB = NECK.pts[NECK.pts.length - 1]!
  const neckAxis = norm(sub(neckB, neckA))
  const neckLen = len(sub(neckB, neckA))
  const collarAt = (p: V3) => {
    const q = sub(p, neckA)
    const s = dot(q, neckAxis)
    const r = tangent(q, neckAxis)
    const e1 = norm(tangent([0, 0, 1], neckAxis))
    const e2 = cross(neckAxis, e1)
    const a = Math.atan2(dot(r, e2), dot(r, e1))
    // a triangle wave: seven teeth round the neck
    const zig = (2 / Math.PI) * Math.asin(Math.sin(7 * a))
    return Math.abs(s - neckLen * 0.55 - 0.017 * MS * zig) - 0.0085 * MS
  }
  // per side: an orange spiral and magenta leaf motifs on the haunch, a spiral and a yellow comb on the shoulder, a few
  // dots on the legs, orange dots at the toe tips. Placed a little differently each side (not a stamped mirror image).
  for (const side of [1, -1] as const) {
    const jx = side > 0 ? 0 : 0.012
    const jy = side > 0 ? 0 : -0.01
    const hc = side > 0 ? HAUNCH.c : mirror(HAUNCH.c)
    const h = onSurface(add(hc, [jx, jy, 0]), [0.05, 0.08, side])
    const spiralR = 0.068 * MS
    place(planar({ a: [DECAL.spiral, spiralR, 1.6, 0.0095 * MS], b: [0, 0, 0, 0], color: INK_COL.orange }, h.p, h.n, [side > 0 ? 1 : -1, 0.3, 0], spiralR + 0.02))
    const angles = side > 0 ? [1.9, 3.3, 4.9] : [1.5, 2.9, 4.4, 5.6]
    for (const ang of angles) {
      const e1 = norm(tangent([1, 0, 0], h.n))
      const e2 = cross(h.n, e1)
      const ring = spiralR + 0.055 * MS
      const dir = add(mul(e1, Math.cos(ang)), e2, Math.sin(ang))
      const q = onSurface(add(hc, dir, ring), norm(add(h.n, dir, 0.3)))
      place(planar({ a: [DECAL.almond, 0.09 * MS, 0.024 * MS, 0], b: [0, 0, 0, 0], color: INK_COL.red }, q.p, q.n, dir, 0.075 * MS))
    }
    // the shoulder: a spiral on the chest's side above the fore leg, and a comb of yellow strokes down the upper leg
    const F = FRONT
    const sh = onSurface(add(add(F.pts[0], [-0.05 + jx, 0.06 + jy, 0]), [0, 0, 0]), [0, 0.1, side])
    const shR = 0.05 * MS
    place(planar({ a: [DECAL.spiral, shR, 1.4, 0.0085 * MS], b: [0, 0, 0, 0], color: INK_COL.orange }, sh.p, sh.n, [side > 0 ? -1 : 1, 0.2, 0], shR + 0.02))
    const armC: V3 = add(side > 0 ? F.pts[1] : mirror(F.pts[1]), [0, 0.035 + jy, 0])
    const arm = onSurface(add(armC, [0.1, 0, side * 0.1]), norm([-1, 0, -side]))
    place(
      planar(
        { a: [DECAL.comb, 5, 0.029 * MS, 0.05 * MS], b: [0.0115 * MS, 0.45, 0, 0], color: INK_COL.yellow },
        arm.p,
        arm.n,
        norm([side > 0 ? 0.4 : 0.5, -0.2, side]),
        0.11 * MS,
        0.06,
      ),
    )
    // the toe tips and a few dots on each leg
    for (const k of side > 0 ? (['FL', 'BL'] as const) : (['FR', 'BR'] as const)) {
      const L = k[0] === 'F' ? FRONT : HIND
      const fc = side > 0 ? L.foot : mirror(L.foot)
      for (const s of [1, -1]) {
        const tip = onSurface(add(fc, [0, 0.0, s * L.footR[2] * 0.42]), [1, 0.15, 0])
        dotAt(tip.p, tip.n, 0.0095 * MS, INK_COL.orange)
      }
      const lp = (side > 0 ? L.pts : L.pts.map(mirror)) as [V3, V3, V3]
      const mid = add(mul(lp[1], 0.5), lp[2], 0.5)
      const dt = onSurface(add(mid, [0.03, 0, side * 0.2]), [0, 0, -side])
      dotAt(dt.p, dt.n, 0.011 * MS, INK_COL.yellow)
    }
  }
  // the front half (the photo paints it as densely as the back): a cyan wave across the chest (read from the front), an
  // orange dot row under it, and a yellow dot row down each side of the neck to the shoulder (not mirrored)
  {
    const ch = onSurface([0.7, 0.42, 0], [-1, 0, 0])
    place(planar({ a: [DECAL.wave, 0.105 * MS, 0.012 * MS, 0.058 * MS], b: [0.0075 * MS, 0, 0, 0], color: INK_COL.cyan }, ch.p, ch.n, [0, 0, 1], 0.13, 0.09))
    for (const z of [-0.06, -0.02, 0.02, 0.06]) {
      const q = onSurface([0.7, 0.375 - 0.12 * z * z, z], [-1, 0, 0])
      dotAt(q.p, q.n, 0.011 * MS, INK_COL.orange)
    }
    for (const side of [1, -1] as const) {
      const n = side > 0 ? 5 : 4
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1)
        const x = 0.2 + 0.02 * Math.sin(Math.PI * t) + (side > 0 ? 0 : 0.012)
        const y = 0.52 - (side > 0 ? 0.17 : 0.15) * t
        const q = onSurface([x, y, side * 0.5], [0, 0, -side])
        dotAt(q.p, q.n, 0.0115 * MS, INK_COL.yellow)
      }
    }
  }
  // the nostrils' commas, each curling out to its own side
  for (const o of nostrilAt)
    place(planar({ a: [DECAL.comma, 0.0052, 2.0, 0.011], b: [o.side, 0, 0, 0], color: INK_COL.navy }, o.p, o.n, o.along, 0.03, 0.02))
  const placedIds = placed.map((p) => addDecal(p.decal))
  // the leaves' ink, one decal each (u from the base, v across)
  const leafIds = leaves.map((lf) => addDecal({ a: [DECAL.leaf, lf.L, lf.W, 0], b: [0, 0, 0, 0], color: INK_COL.navy }))
  // the mouth's inside: a pink tongue floor and a dark palate
  const floorId = addDecal({ a: [DECAL.fill, 0, 0, 0], b: [0, 0, 0, 0], color: INK_COL.tongue })
  const palateId = addDecal({ a: [DECAL.fill, 0, 0, 0], b: [0, 0, 0, 0], color: INK_COL.palate })

  // ── per-vertex attributes: ink (the eye's socket, the mouth's walls, the leaves' rims), wash, decal, skin ──
  const ink = new Float32Array(pos.count)
  const wash = new Float32Array(pos.count * 2)
  const decal = new Float32Array(pos.count * 4)
  /** the parts the underside's wash stays off (legs, tail, haunches, crest, lids) */
  const unwashed = parts.filter((q) => /^(leg|tail|haunch|leaf|lid|ridge)/.test(q.name))
  const lidRolls = parts.filter((q) => q.name === 'lidU' || q.name === 'lidL')
  const faceParts = parts.filter((q) => q.name === 'head' || q.name === 'chin' || q.name === 'snout')
  const lock = new Uint8Array(pos.count)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const pn: V3 = [nrm.getX(i), nrm.getY(i), nrm.getZ(i)]
    const depth = Math.max(0, -plain(...p))
    // the mouth's walls: navy at the lips, near black at the throat
    let k = 1
    // the socket's walls round the eyeball navy (so the almond reads as one dark eye, no ring of tiles round it): the
    // eyeball's own navy all the way into the corners (the throat's near black there read as a tunnel behind the ball)
    if (len(sub(p, eyeC)) < cornerW + 0.03 && Math.abs(socket(p)) < 0.012) k = Math.min(k, Math.max(-0.012, 0.006 - 1.2 * depth))
    let dec: [number, number, number, number] = [0, 0, 0, 0]
    const inMouth = len(sub(p, mouthC)) < 1.0 * R && slab(p) < 0.01
    if (inMouth) {
      const l = hlocal(p)
      // (the throat's black only inside: on the outer skin round the corner it drew a crack running back)
      const throat = smooth(MOUTH.back + 0.05, MOUTH.back + 0.015, l[0]) * smooth(0.003, 0.012, depth)
      k = Math.min(k, 0.004 - 1.1 * depth - 0.04 * throat)
      // deeper than the lips: the floor pink, the palate dark rose (the throat stays near black)
      if (depth > 0.02 && throat < 0.5) dec = [0, 0, l[1] < mouthY(l[0], l[2]) ? floorId : palateId, 1]
      lock[i] = 1
    }
    ink[i] = k
    if (k < 0.03) lock[i] = 1
    // the light blue underside: where the surface faces down (chin, throat, chest, belly), fading up the sides
    if (!inMouth) {
      let dm = Infinity
      for (const q of unwashed) if (len(sub(p, q.bc)) - q.br < 0.04) dm = Math.min(dm, q.dist(...p))
      wash[i * 2] = smooth(-0.12, -0.62, pn[1]) * smooth(0.004, 0.04, dm)
    }
    // the lids violet up to the crease where a roll meets the head: a signed distance to the crease (0.5 on it), which
    // the stage cuts hard (the violet stops at the crease as a clean band, no airbrushed fade onto the head)
    if (len(sub(p, eyeC)) < cornerW + 0.08) {
      const dl = Math.min(...lidRolls.map((q) => q.dist(...p)))
      const dh = Math.min(...faceParts.map((q) => q.dist(...p)))
      wash[i * 2 + 1] = 0.5 + Math.max(-0.5, Math.min(0.5, (dh - dl) / 0.03))
    }
    if (!inMouth) {
      // the leaves: by nearness (their own coordinates) for the midrib and veins; the navy rim is ink (a distance
      // that interpolates smoothly from one leaf to the next, where a decal's id would break into steps)
      let best = 0.012
      for (let j = 0; j < leaves.length; j++) {
        const lf = leaves[j]!
        if (len(sub(p, lf.part.bc)) > lf.part.br + 0.02) continue
        const dd = lf.part.dist(...p)
        if (dd < best) {
          const q = sub(p, lf.base)
          const u = dot(q, lf.d)
          const v = dot(q, lf.l)
          best = dd
          dec = [u, v, leafIds[j]!, 1]
          k = Math.max(-0.015, vesicaWidth(u - lf.L / 2, lf.L / 2, lf.W) - Math.abs(v) - LEAF_INK.rim + 0.003)
          // (no rim at the root, down in the casque's swell: there it broke into sawtooth scraps between leaves)
          k = Math.max(k, (LEAF_INK.from - 0.01 - u) * 0.4)
        }
      }
      ink[i] = Math.min(ink[i]!, k)
      if (!dec[2]) {
        let bd = 0.05
        // the planar decals
        for (let j = 0; j < placed.length; j++) {
          const pl = placed[j]!
          if (len(sub(p, pl.bc)) > pl.br) continue
          const uv = pl.uv(p, pn)
          if (!uv) continue
          const dd = decalDist(pl.decal, uv[0], uv[1])
          if (dd < bd) {
            bd = dd
            dec = [uv[0], uv[1], placedIds[j]!, 1]
          }
        }
        // the wave rings (per-vertex distances: the mesh keeps its spacing near them)
        if (bd > 0) {
          const q = sub(p, neckA)
          const along = dot(q, neckAxis)
          if (along > -0.05 && along < neckLen + 0.05 && len(tangent(q, neckAxis)) < Math.max(...NECK.r) + 0.03 && tail.dist(...p) > 0.03) {
            const cd = collarAt(p)
            if (cd < bd) {
              bd = cd
              dec = [cd, 0, collarId, 1]
            }
          }
          if (tail.dist(...p) < 0.02 && len(sub(p, T.lead[0]!)) > 0.03) {
            tail.info(...p, info)
            const s = info.t * tailLen
            for (let j = 0; j < RINGS.length; j++) {
              const rd = Math.abs(s - RINGS[j]! - 0.011 * MS * Math.sin(6 * info.a)) - 0.008 * MS
              if (rd < bd) {
                bd = rd
                dec = [rd, 0, ringIds[j]!, 1]
              }
            }
          }
          if (dec[2] && decals[dec[2]]!.a[0] === DECAL.dist && Math.abs(dec[0]) < RING_KEEP) lock[i] = 1
        }
      }
    }
    decal.set(dec, i * 4)
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('wash', new THREE.BufferAttribute(wash, 2))
  body.setAttribute('decal', new THREE.BufferAttribute(decal, 4))
  addSkin(body, weights, nw)

  // ── flaps: sparse, at the outline, only on the back, the haunches and the tail, where one bone holds the skin ──
  const avoid = (p: V3) => len(sub(p, eyeC)) < re * 1.6 || len(sub(p, H)) < R * 1.25
  const flapKeep = (bone: number) => (bone === 0 ? 0.1 : bone >= TAIL0 && bone <= TAIL0 + TAIL_N ? 0.22 : bone === LEG_UP + 2 || bone === LEG_UP + 3 ? 0.12 : 0)
  const sampled = outlineFlaps(
    body,
    flapSettings,
    (p) => {
      if (avoid(p)) return null
      const w = weights(p)
      let bi = 0
      for (let j = 1; j < w.length; j++) if (w[j]! > w[bi]!) bi = j
      if (w[bi]! < 0.95) return null
      // the back's top only (not the belly, not the chest), haunches, the tail
      if (bi === 0 && p[1] < TORSO.chest[1] + 0.05) return null
      const r = regionAt(tiles, p)
      if (r === 'foot' || r === 'mint' || r === 'lid') return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < flapKeep(bi) ? PALETTE[r] : null
    },
    (p) => (p[0] < TORSO.rump[0] - 0.12 ? [0, -1, 0] : norm([-1, -0.4, 0])),
    17,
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

  // ── the tongue: lying on the floor of the mouth, sunk half into it, well short of the lips at rest (its tip at 0.8R
  // came up through the lower lip's rounded front while the jaw hardly opened to chew; the flick keeps its reach) ──
  const tongueRoot = hat([MOUTH.hinge + 0.01, mouthY(MOUTH.hinge + 0.01, 0) - SLAB_H - 0.007, 0])
  const tongueTip = hat([0.65 * R, mouthY(0.65 * R, 0) - SLAB_H - 0.007, 0])

  const rig: CiclopeRig = {
    bones,
    parent,
    pivot: pivot0,
    leaves: leaves.map((lf, i) => ({ bone: leafBone0 + i, phi: lf.phi, n: lf.n, t: lf.l })),
    curl: T.dir,
  }
  return {
    body: simplify ? simplifyCiclope(body, simplify, lock, leafBone0) : body,
    tiles,
    eyes,
    eyeScale: re / 0.058,
    decals,
    flaps,
    rig,
    tongue: { p: tongueRoot, dir: norm(sub(tongueTip, tongueRoot)), len: len(sub(tongueTip, tongueRoot)), reach: TONGUE_REACH * R, r: 0.019 },
    food: { x: H[0] + 1.25 * R + 0.03, h: Math.max(0.2, H[1] + FACE.mouth * R - 0.2) },
    // the slab's gap (a hair more: the lips press into each other, a seam line with no dark showing)
    jawShut: 2.1 * SLAB_H,
  }
}

// ── helpers ─────────────────────────────────────────────────────────────────
/** Several parts unioned with a tiny blend (`k`), blended as one onto what came before with `kOut`. */
function union(name: string, list: Part[], k: number, kOut: number): Part {
  const lo: V3 = [Infinity, Infinity, Infinity]
  const hi: V3 = [-Infinity, -Infinity, -Infinity]
  for (const q of list)
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i]!, q.bc[i]! - q.br)
      hi[i] = Math.max(hi[i]!, q.bc[i]! + q.br)
    }
  const bc: V3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2]
  const br = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2
  return {
    name,
    k: kOut,
    bc,
    br,
    dist: (x, y, z) => {
      let d = 1e9
      for (const q of list) d = smin(d, q.dist(x, y, z), k)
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

/** A leaf plume: an almond (pointed at both ends) of length L and half-width W from `base` along d, across l, T
 * thick with a fully rounded edge (normal n). */
function leafPart(name: string, base: V3, d: V3, l: V3, n: V3, L: number, W: number, T: number): Part {
  const rr = T / 2
  return {
    name,
    k: 0.02,
    bc: add(base, d, L / 2),
    br: L / 2 + T,
    dist: (x, y, z) => {
      const q: V3 = [x - base[0], y - base[1], z - base[2]]
      const u = dot(q, d)
      const v = dot(q, l)
      const w = dot(q, n)
      const sd = vesica(Math.abs(v), Math.abs(u - L / 2), L / 2, W)
      const ex = sd + rr
      const ey = Math.abs(w)
      return Math.hypot(Math.max(ex, 0), Math.max(ey, 0)) + Math.min(Math.max(ex, ey), 0) - rr
    },
    info: (x, y, z, out) => {
      const q: V3 = [x - base[0], y - base[1], z - base[2]]
      out.t = dot(q, d) / L
      out.a = Math.atan2(dot(q, n), dot(q, l))
      out.r = Math.abs(dot(q, l))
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
/** each vertex's share of the leaves' bones (the last ones, from `leaf0` on) */
function crestShare(geo: THREE.BufferGeometry, leaf0: number) {
  const si = geo.attributes.skinIndex!.array
  const sw = geo.attributes.skinWeight!.array
  const out = new Float32Array(si.length / 4)
  for (let v = 0; v < out.length; v++) for (let j = 0; j < 4; j++) if (si[v * 4 + j]! >= leaf0) out[v] = out[v]! + sw[v * 4 + j]!
  return out
}

/** The crest thinned at its own settings with the rest pinned, then the rest with the crest pinned; `lock` (mouth,
 * socket, wave rings) in both, carried through the first pass as a `keep` attribute and dropped after. */
function simplifyCiclope(body: THREE.BufferGeometry, s: CiclopeSimplify, lock: Uint8Array, leaf0: number) {
  body.setAttribute('keep', new THREE.BufferAttribute(Float32Array.from(lock), 1))
  const crest0 = crestShare(body, leaf0)
  const first = simplifyMesh(body, s.crest, lock.map((l, v) => (l || crest0[v]! < 0.5 ? 1 : 0)))
  const crest1 = crestShare(first, leaf0)
  const keep = first.attributes.keep!.array
  const out = simplifyMesh(first, s.body, Uint8Array.from(crest1, (c, v) => (c >= 0.5 || keep[v]! > 0.5 ? 1 : 0)))
  body.deleteAttribute('keep')
  out.deleteAttribute('keep')
  return out
}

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
export interface CiclopePose {
  /** whole-body bob (model units), breath (a small swell), rock (forward/back, model units) and sway (roll, rad) */
  bob: number
  breath: number
  rock: number
  sway: number
  /** climbing: the body pitched nose up (rad, about CLIMB.pivot) and lifted up the trunk (model units) */
  pitch: number
  lift: number
  /** where the body pitches about (x, y): under the belly; the throw rears up about its hind hips */
  pivot: [number, number]
  /** where each foot holds (model space, FL, FR, BL, BR), reached by two-bone IK (climbing, throwing); null = the hip
   * and knee angles above. `poles`: each knee's bend, as a direction from its hip (model space; null = CLIMB_POLE) */
  feet: [V3, V3, V3, V3] | null
  poles: [V3, V3, V3, V3] | null
  /** the thrown stone: where it is (model space) and its spin (rad); null = not shown */
  stone: { p: V3; spin: number } | null
  /** the laser: the iris charging (0 … 1: the stroma's colour, the pupil closing, the glow), the stroma's spin (rad) and
   * the beam (0 … 1) */
  charge: number
  spin: number
  beam: number
  /** neck raise, head nod (rad, + = up) and head turn (+ = toward its left) */
  neck: number
  nod: number
  headYaw: number
  /** the jaw open (rad, from shut) and the tongue out (0 in … 1 all the way) */
  jaw: number
  tongue: number
  /** the tail's lift at the root, and the coil's curl over its outer, middle and inner third (rad, + = tighter) */
  tailLift: number
  curl: [number, number, number]
  /** per leg FL, FR, BL, BR: swing (+ = forward) and knee/elbow bend */
  hip: [number, number, number, number]
  knee: [number, number, number, number]
  /** the crest: fanned wider (rad, about the head's forward axis), risen (rad, the leaning leaves swung up), and a
   * ripple's amount and phase */
  fan: number
  rise: number
  /** the leaves grown (× 1 + grow, from their roots: raised and spread, as a displaying bird's plumes) */
  grow: number
  ripple: number
  rippleT: number
  /** the eye: where the iris looks ([-1, 1] each way) and how closed the lids are (0 … 1) */
  look: [number, number]
  blink: number
}

export const FROZEN: CiclopePose = {
  bob: 0,
  breath: 1,
  rock: 0,
  sway: 0,
  pitch: 0,
  lift: 0,
  pivot: [0, 0.35],
  feet: null,
  poles: null,
  stone: null,
  charge: 0,
  spin: 0,
  beam: 0,
  neck: 0,
  nod: 0,
  headYaw: 0,
  jaw: 0,
  tongue: 0,
  tailLift: 0,
  curl: [0, 0, 0],
  hip: [0, 0, 0, 0],
  knee: [0, 0, 0, 0],
  fan: 0,
  rise: 0,
  grow: 0,
  ripple: 0,
  rippleT: 0,
  look: [0, 0],
  blink: 0,
}

/** How much of each motion (1 = as designed) and the rate. */
export interface CiclopeAmount {
  legs: number
  head: number
  eye: number
  crest: number
  tail: number
  bob: number
  rate: number
}
export const CICLOPE_AMOUNT: CiclopeAmount = { legs: 1, head: 1, eye: 1, crest: 1, tail: 1, bob: 1, rate: 1 }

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

/** blinks: quick close, quick open, every `period` s */
const blinkAt = (t: number, period: number, at = 0.8) => {
  const x = (t % period) - at
  return x < 0 || x > 0.22 ? 0 : Math.sin((x / 0.22) * Math.PI)
}

/** one stride (s): a slow chameleon step */
const STRIDE = 1.7
/** diagonal pairs: FL with BR, FR with BL */
const LEG_PHASE = [0, Math.PI, Math.PI, 0]

/** The walk on the spot: a slow, deliberate chameleon step in diagonal pairs, the body rocking forward and back, the
 * coil flexing, the eye glancing ahead. */
export function walkPose(t: number, headYaw = 0, a: CiclopeAmount = CICLOPE_AMOUNT): CiclopePose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  // a hesitant step: the swing eases in and out (a chameleon pauses mid-stride)
  const sw = (o: number) => {
    const s = Math.sin(ph + o)
    return Math.sign(s) * Math.abs(s) ** 0.7
  }
  const hip = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.3 : 0.24) * sw(o)) as CiclopePose['hip']
  const knee = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.7 : 0.55) * Math.max(0, Math.cos(ph + o)) ** 1.4) as CiclopePose['knee']
  return {
    ...FROZEN,
    bob: -a.bob * 0.01 * (1 - Math.cos(2 * ph)),
    breath: 1 + 0.008 * Math.sin((2 * Math.PI * t) / 3.4),
    rock: a.bob * 0.022 * Math.sin(2 * ph + 0.6),
    sway: a.bob * 0.035 * Math.sin(ph),
    neck: a.head * 0.04 * Math.sin(2 * ph + 1.2),
    nod: -a.head * 0.05 * Math.sin(2 * ph + 1.2),
    headYaw: headYaw + a.head * 0.08 * Math.sin(ph + 0.5),
    tailLift: a.tail * 0.04 * Math.sin(2 * ph),
    curl: [a.tail * 0.1 * Math.sin(ph + 0.6), a.tail * 0.12 * Math.sin(ph + 1.2), a.tail * 0.14 * Math.sin(ph + 1.8)],
    hip,
    knee,
    ripple: a.crest * 0.5,
    rippleT: t * 1.3,
    look: [a.eye * 0.4 * Math.sin(ph * 0.5), 0],
    blink: a.eye * blinkAt(t, 3.7),
  }
}

/**
 * The climb: the body pitched straight up against a tree trunk in front of it, belly to the bark, hauling itself up
 * one limb at a time. Each foot holds on the bark (a point on the trunk, in model space) and stays exactly there while
 * the body moves (two-bone IK in applyPose, the elbows and knees bent out to the sides): a front hand reaches up to
 * the next hold, the body waits, then pulls up in a surge; the hind foot on the other side steps up under it.
 * The body pitches about `pivot` (x, y) a little short of upright, the chest to the bark and the hind end out (a
 * climbing lizard hugs with its chest; it brings the front hands in reach of a hold round the trunk's side). The trunk
 * is thin, so the hands wrap round it and show past the body's outline from behind.
 */
export const CLIMB = {
  pivot: [0, 0.35] as [number, number],
  pitch: Math.PI / 2 - 0.25,
  r: 0.15,
  /** one cycle (s: each limb reaches once), how far the body climbs in it, and cycles up */
  cycle: 1.4,
  step: 0.26,
  cycles: 2,
  /** the lowest the body sits (its tail's coil clears the ground) */
  base: 0.12,
  /** per leg (FL, FR, BL, BR): its place in the cycle (0 … 1: its reach starts), its hold's angle round the trunk
   * (rad from the side facing the cíclope), and how far above its hip the hold is when the foot lands */
  phase: [0, 0.5, 0.75, 0.25],
  around: [0.95, 0.95, 1.0, 1.0],
  ahead: [0.13, 0.13, 0.08, 0.08],
  /** the foot's centre off the bark (its sole's thickness), how far it lifts off the bark mid-reach, and the part of
   * the cycle a reach takes */
  sole: 0.025,
  lift: 0.07,
  reach: 0.25,
}
/** the trunk's centre (x; on z = 0): measured from the mesh, pitched, so the body (the chest, the haunches, the head;
 * not the legs, which reach) clears the bark by 0.015; the holds are then 66% (front) and 73% (hind) of a leg's
 * length away across the bark, which leaves room to reach up and pull */
export const TREE_X = 0.336
/** the turn of the whole cíclope and its tree while climbing: the three-quarter camera sees it from its side and a
 * little behind (straight from behind, the body hid the limbs and the crest splayed out like wings), the trunk beside
 * and behind it; no view sees the trunk in front of it */
export const CLIMB_YAW = 1.8
/** one climb (s): up, a look round at the top, back down the same holds (the way up rewound), a rest at the bottom */
const CLIMB_T = { up: CLIMB.cycles * CLIMB.cycle, top: 1.4, rest: 0.8 }
export const CLIMB_LENGTH = 2 * CLIMB_T.up + CLIMB_T.top + CLIMB_T.rest
/** the hips' heights once pitched (model units, before the lift): front, hind */
const CLIMB_HIP = [
  [0.12, 0.36],
  [-0.19, 0.25],
].map(([x, y]) => CLIMB.pivot[1] + (x! - CLIMB.pivot[0]) * Math.sin(CLIMB.pitch) + (y! - CLIMB.pivot[1]) * Math.cos(CLIMB.pitch))

/** how far the body has climbed at time `s` (s) into the way up: steady, but slow while a front hand reaches (the
 * cycle's 0 and ½) and quick as it pulls (¼, ¾) */
const climbed = (s: number) => CLIMB.step * (s / CLIMB.cycle - (0.4 / (4 * Math.PI)) * Math.sin((4 * Math.PI * s) / CLIMB.cycle))

/** leg i's foot at time `s` into the way up: on its hold, or reaching from the last hold to the next, off the bark */
function climbFoot(i: number, s: number): V3 {
  const c = s / CLIMB.cycle - CLIMB.phase[i]!
  const n = Math.floor(c)
  const f = c - n
  const hold = (k: number) => CLIMB.base + CLIMB_HIP[i < 2 ? 0 : 1]! + CLIMB.ahead[i]! + CLIMB.step * (k + CLIMB.phase[i]! + CLIMB.reach)
  const w = f < CLIMB.reach ? smooth(0, 1, f / CLIMB.reach) : 1
  const y = hold(n - 1) + (hold(n) - hold(n - 1)) * w
  const off = CLIMB.r + CLIMB.sole + CLIMB.lift * Math.sin(Math.PI * (f < CLIMB.reach ? f / CLIMB.reach : 0))
  const a = CLIMB.around[i]! * (i % 2 === 0 ? 1 : -1)
  return [TREE_X - off * Math.cos(a), y, off * Math.sin(a)]
}

export function climbPose(t: number, headYaw = 0, a: CiclopeAmount = CICLOPE_AMOUNT): CiclopePose {
  const u = (t * a.rate) % CLIMB_LENGTH
  const downFrom = CLIMB_T.up + CLIMB_T.top
  // the way down is the way up rewound
  const s = u < CLIMB_T.up ? u : u < downFrom ? CLIMB_T.up : Math.max(0, CLIMB_T.up - (u - downFrom))
  const moving = smooth(0, 0.25, s) * (1 - smooth(CLIMB_T.up - 0.25, CLIMB_T.up, s)) * (u < downFrom - 0.01 || u > downFrom ? 1 : 0)
  const ph = (2 * Math.PI * s) / CLIMB.cycle
  // at the top: a turn of the head to the viewer, the crest fanned, the eye looking round
  const top = keyed(
    [
      [CLIMB_T.up, 0],
      [CLIMB_T.up + 0.4, 1],
      [downFrom - 0.4, 1],
      [downFrom, 0],
    ],
    u,
  )
  const glance = Math.sin(2 * Math.PI * 0.6 * (u - CLIMB_T.up)) * top
  const breath = Math.sin((2 * Math.PI * t) / 3.2)
  return {
    ...FROZEN,
    pivot: CLIMB.pivot,
    pitch: CLIMB.pitch,
    lift: CLIMB.base + climbed(s),
    breath: 1 + a.bob * 0.01 * breath,
    // the body rolls toward the reaching hand's side and back (a lizard's side-to-side haul)
    sway: a.bob * 0.09 * Math.sin(ph) * moving,
    // the head held along the trunk, looking up, turning a little against the roll
    neck: a.head * -0.3,
    nod: a.head * (0.28 + 0.06 * Math.sin(2 * ph) * moving + 0.1 * top),
    headYaw: headYaw * top + a.head * (-0.12 * Math.sin(ph) * moving + 0.55 * top + 0.12 * glance),
    // the tail hangs along the trunk, its coil a little open, swinging with the haul
    tailLift: a.tail * -0.3,
    curl: [
      a.tail * (-0.25 + 0.12 * Math.sin(ph + 0.6) * moving + 0.15 * top),
      a.tail * (-0.35 + 0.14 * Math.sin(ph + 1.2) * moving + 0.2 * top),
      a.tail * (-0.2 + 0.16 * Math.sin(ph + 1.8) * moving + 0.25 * top),
    ],
    feet: [0, 1, 2, 3].map((i) => climbFoot(i, s)) as [V3, V3, V3, V3],
    // the crest folded in and laid back along the spine while climbing (fanned, from behind it read as wings or a
    // ruff round the neck), opened again at the top
    fan: a.crest * (-0.45 * (1 - top) + 0.7 * top),
    rise: a.crest * (-0.35 * (1 - top) + 0.2 * top),
    ripple: a.crest * 0.5,
    rippleT: t * 1.3,
    look: [a.eye * (0.5 * glance), a.eye * (0.3 * top)],
    blink: a.eye * blinkAt(u, CLIMB_LENGTH, 4.1),
  }
}

/** a rest-pose point pitched by `pitch` about `pivot` (x, y) and moved up by `dy` (as applyPose moves the root) */
const pitched = (p: V3, pivot: [number, number], pitch: number, dy = 0): V3 => {
  const c = Math.cos(pitch)
  const s = Math.sin(pitch)
  const x = p[0] - pivot[0]
  const y = p[1] - pivot[1]
  return [pivot[0] + x * c - y * s, pivot[1] + x * s + y * c + dy, p[2]]
}
const vadd = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const vlerp = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]

/** a path through keyed points, eased between them; each point is worked out at the time asked (a point riding the
 * moving hip stays on it), held before the first key and after the last */
function pathAt(keys: [number, () => V3][], u: number): V3 {
  if (u <= keys[0]![0]) return keys[0]![1]()
  for (let i = 1; i < keys.length; i++) {
    const [t1, p1] = keys[i]!
    const [t0, p0] = keys[i - 1]!
    if (u <= t1) {
      const k = (u - t0) / (t1 - t0)
      return vlerp(p0(), p1(), k * k * (3 - 2 * k))
    }
  }
  return keys[keys.length - 1]![1]()
}

/** each foot's rest place (model space: FL, FR, BL, BR) */
const REST_FEET: V3[] = [
  FRONT.foot,
  [FRONT.foot[0], FRONT.foot[1], -FRONT.foot[2]],
  HIND.foot,
  [HIND.foot[0], HIND.foot[1], -HIND.foot[2]],
]
const REST_HIPS: V3[] = [FRONT.pts[0], [FRONT.pts[0][0], FRONT.pts[0][1], -FRONT.pts[0][2]], HAUNCH.c, [HAUNCH.c[0], HAUNCH.c[1], -HAUNCH.c[2]]]

/**
 * The throw: it leans to a stone on the ground in front of its left hand (the side the side and three-quarter cameras
 * see; thrown with the far hand, the wind-up was hidden), picks it up, rears up on its hind legs
 * (pitched about the hind hips, the hind feet and the tail's coil on the ground), winds the stone back over its
 * shoulder, and hurls it forward overarm; the stone flies off in an arc (out of the frame) as it watches, then it drops
 * back onto its front feet. Its feet are placed by the same IK as the climb's (the hind feet stay where they stand).
 */
export const THROW = {
  length: 4.4,
  /** the stone: where it lies (model space), its radius, its speed as it leaves the hand, gravity, and when it's let go */
  at: [0.3, 0.06, 0.11] as V3,
  r: 0.06,
  v: [3.0, 1.7, 0.15] as V3,
  g: 6,
  release: 2.25,
  pivot: [-0.19, 0.25] as [number, number],
}
/** the throw's knee bends: the front elbows back and a little out (arms, while it stands), the hind knees forward and
 * out, as they stand */
const THROW_POLE: [V3, V3, V3, V3] = [
  [-0.12, -0.04, 0.08],
  [-0.12, -0.04, -0.08],
  [0.12, -0.13, 0.08],
  [0.12, -0.13, -0.08],
]

const throwPitch = (u: number) =>
  keyed(
    [
      [0, 0],
      [0.5, -0.14],
      [1.15, -0.14],
      [1.8, 0.72],
      [2.1, 0.78],
      [2.3, 0.58],
      [2.9, 0.62],
      [3.55, 0],
    ],
    u,
  )
/** where the throwing (left) hand lets the stone go, relative to its hip, and how far the stone sits under the hand */
const RELEASE: V3 = [0.26, 0.12, 0.03]
const PALM = 0.065

export function throwPose(t: number, headYaw = 0, a: CiclopeAmount = CICLOPE_AMOUNT): CiclopePose {
  const u = (t * a.rate) % THROW.length
  const pitch = throwPitch(u)
  const hip = (i: number) => pitched(REST_HIPS[i]!, THROW.pivot, pitch)
  const grab = vadd(THROW.at, [0, PALM, 0])
  // the throwing hand (FL): to the stone, up high over the shoulder, whipped forward, and back to its foot
  const arm = pathAt(
    [
      [0.45, () => REST_FEET[0]!],
      [1.05, () => grab],
      [1.2, () => grab],
      [1.75, () => vadd(hip(0), [0.06, 0.06, 0.08])],
      // (wound back beside the head, out to the side: its arm is short, and drawn straight back the stone hid behind
      // the neck)
      [2.05, () => vadd(hip(0), [-0.1, 0.24, 0.18])],
      [2.12, () => vadd(hip(0), [-0.11, 0.25, 0.18])],
      [THROW.release, () => vadd(hip(0), RELEASE)],
      [2.45, () => vadd(hip(0), [0.2, -0.17, 0.02])],
      [2.9, () => vadd(hip(0), [0.16, -0.22, 0.02])],
      [3.55, () => REST_FEET[0]!],
    ],
    u,
  )
  // the other hand (FR): stays down while it picks the stone up, tucked to the chest as it rears, swung back a little
  // against the throw for balance, down again as it lands
  const other = pathAt(
    [
      [1.2, () => REST_FEET[1]!],
      [1.75, () => vadd(hip(1), [0.1, -0.15, -0.02])],
      [2.1, () => vadd(hip(1), [0.1, -0.15, -0.02])],
      [2.35, () => vadd(hip(1), [0.0, -0.14, -0.09])],
      [2.9, () => vadd(hip(1), [0.08, -0.2, -0.05])],
      [3.55, () => REST_FEET[1]!],
    ],
    u,
  )
  // the stone: on the ground, then in the hand (just under the palm), then flying
  let stone: V3
  let spin = 0
  if (u < 1.05) stone = THROW.at
  else if (u < THROW.release) stone = vadd(arm, [0, -PALM, 0])
  else {
    const from = vadd(vadd(pitched(REST_HIPS[0]!, THROW.pivot, throwPitch(THROW.release)), RELEASE), [0, -PALM, 0])
    const dt = u - THROW.release
    const y = from[1] + THROW.v[1] * dt - 0.5 * THROW.g * dt * dt
    stone = [from[0] + THROW.v[0] * dt, Math.max(THROW.r, y), from[2] + THROW.v[2] * dt]
    spin = 9 * dt
  }
  // the head: down to the stone, back with the wind-up, forward with the throw, then up after the stone
  const nod = keyed(
    [
      [0, 0],
      [0.5, -0.32],
      [1.2, -0.32],
      [1.8, 0.02],
      [2.1, 0.12],
      [2.35, -0.14],
      [2.6, 0.05],
      [3.2, 0.1],
      [3.8, 0],
    ],
    u,
  )
  const windup = keyed(
    [
      [1.5, 0],
      [2.05, 1],
      [2.15, 1],
      [2.35, 0],
    ],
    u,
  )
  const follow = keyed(
    [
      [2.2, 0],
      [2.4, 1],
      [3.3, 1],
      [3.8, 0],
    ],
    u,
  )
  // reared up, the head bends back down to look ahead, where the stone goes (else the eye faces the sky)
  const rear = Math.max(0, pitch) / 0.78
  const breath = Math.sin((2 * Math.PI * t) / 3.2)
  return {
    ...FROZEN,
    pivot: THROW.pivot,
    pitch,
    breath: 1 + a.bob * 0.01 * breath,
    neck: a.head * (0.12 * windup - 0.08 * follow - 0.22 * rear),
    nod: a.head * (nod - 0.5 * rear),
    headYaw: headYaw * (1 - follow) + a.head * (-0.12 * windup),
    // a grunt with the effort
    jaw: a.head * 0.16 * keyed([[2.1, 0], [2.25, 1], [2.5, 1], [2.8, 0]], u),
    // the tail's coil pressed to the ground as it rears (a prop), whipped round with the throw
    tailLift: a.tail * -0.25 * smooth(1.2, 1.8, u) * (1 - smooth(2.9, 3.6, u)),
    curl: [a.tail * (-0.2 * windup + 0.25 * follow), a.tail * (-0.3 * windup + 0.3 * follow), a.tail * (-0.2 * windup + 0.2 * follow)],
    feet: [arm, other, REST_FEET[2]!, REST_FEET[3]!],
    poles: THROW_POLE,
    stone: { p: stone, spin },
    fan: a.crest * (0.5 * windup + 0.3 * follow),
    rise: a.crest * (0.3 * windup),
    ripple: a.crest * (0.4 + 0.8 * follow * (1 - smooth(2.4, 3.4, u))),
    rippleT: t * 1.6,
    look: [a.eye * 0.25 * follow, a.eye * (-0.7 * keyed([[0.2, 0], [0.5, 1], [1.3, 1], [1.7, 0]], u) + 0.35 * follow)],
    blink: a.eye * (0.2 * windup + blinkAt(u, THROW.length, 3.9)),
  }
}

/** The laser: it crouches and charges for a good while (the stroma swirling faster and faster as its colour runs from
 * cyan through violet and magenta to a white-hot orange, the pupil closing, the crest trembling up), aims at the ground
 * ahead, fires a beam from the eye that sweeps a little across it, recoiling, then cools back down to cyan. */
export const LASER = { length: 6.2, fire: 3.15, off: 4.25 }
const laserCharge = (u: number) =>
  keyed(
    [
      [0.4, 0],
      [3.0, 1],
      [LASER.off, 1],
      [5.9, 0],
    ],
    u,
  )
/** the stroma's spin speed (rad/s): slow at rest, whirling at full charge */
const spinSpeed = (u: number) => 0.4 + 16 * laserCharge(u) ** 2
const spinTo = (u: number) => {
  let sum = 0
  for (let x = 0; x < u; x += 0.01) sum += spinSpeed(x) * Math.min(0.01, u - x)
  return sum
}
/** one clip's spin, scaled to a whole number of the stroma's 24 spokes, so it loops without a jump */
const SPIN_SCALE = (() => {
  const total = spinTo(LASER.length)
  const step = (2 * Math.PI) / 24
  return (Math.round(total / step) * step) / total
})()

export function laserPose(t: number, headYaw = 0, a: CiclopeAmount = CICLOPE_AMOUNT): CiclopePose {
  const u = (t * a.rate) % LASER.length
  const charge = laserCharge(u)
  const beam = keyed(
    [
      [LASER.fire - 0.04, 0],
      [LASER.fire + 0.06, 1],
      [LASER.off - 0.2, 1],
      [LASER.off, 0],
    ],
    u,
  )
  // the head aims down at the ground ahead while charging, stays on it through the shot
  const aim = keyed(
    [
      [0.4, 0],
      [1.4, 1],
      [LASER.off + 0.2, 1],
      [5.2, 0],
    ],
    u,
  )
  // the building charge (before the shot): crouch and tremble
  const build = charge * (1 - smooth(LASER.fire - 0.05, LASER.fire + 0.05, u))
  const tremble = build * build * Math.sin(2 * Math.PI * 11 * t)
  // the shot's kick, and the beam sweeping across the ground
  const kick = keyed(
    [
      [LASER.fire, 0],
      [LASER.fire + 0.08, 1],
      [LASER.fire + 0.5, 0.35],
      [LASER.off, 0],
    ],
    u,
  )
  const sweep = beam * Math.sin(2 * Math.PI * 0.55 * (u - LASER.fire))
  const breath = Math.sin((2 * Math.PI * t) / 3.2)
  return {
    ...FROZEN,
    bob: a.bob * (-0.028 * build + 0.004 * tremble),
    breath: 1 + a.bob * 0.01 * breath,
    rock: a.bob * (-0.035 * kick),
    // (aimed about 40° down: the beam meets the ground well inside the frame)
    neck: a.head * (-0.25 * aim),
    nod: a.head * (-0.72 * aim + 0.07 * kick + 0.01 * tremble),
    headYaw: headYaw * (1 - aim) + a.head * 0.16 * sweep,
    hip: [0, 0, a.legs * 0.06 * build, a.legs * 0.06 * build],
    knee: [0, 0, a.legs * 0.12 * build, a.legs * 0.12 * build],
    tailLift: a.tail * (0.1 * build - 0.05 * kick),
    curl: [a.tail * 0.2 * charge, a.tail * 0.3 * charge, a.tail * 0.35 * charge],
    fan: a.crest * (0.55 * charge + 0.2 * kick),
    rise: a.crest * 0.3 * charge,
    grow: a.crest * 0.08 * charge,
    ripple: a.crest * (0.3 + 1.1 * build),
    rippleT: t * 1.3 + 0.25 * spinTo(u),
    look: [0, 0],
    blink: a.eye * blinkAt(u, LASER.length, 5.5),
    charge,
    spin: SPIN_SCALE * spinTo(u),
    beam,
  }
}

/** Standing about: a slow breath, the big eye looking round (the iris slides, held glances), blinking, the leaves
 * rippling, the coil tightening and loosening. */
export function idlePose(t: number, headYaw = 0, a: CiclopeAmount = CICLOPE_AMOUNT): CiclopePose {
  const looks: [number, number][] = [
    [0, 0],
    [0.9, 0.2],
    [0.8, -0.5],
    [-0.9, 0.1],
    [-0.4, 0.7],
    [0, -0.3],
  ]
  const hold = 1.35
  const i = Math.floor(t / hold)
  const k = Math.min(1, (t - i * hold) / 0.18)
  const ease = k * k * (3 - 2 * k)
  const from = looks[(i + looks.length - 1) % looks.length]!
  const to = looks[i % looks.length]!
  const look: [number, number] = [a.eye * (from[0] + (to[0] - from[0]) * ease), a.eye * (from[1] + (to[1] - from[1]) * ease)]
  const breath = Math.sin((2 * Math.PI * t) / 3.2)
  const coil = Math.sin((2 * Math.PI * t) / 4.6)
  return {
    ...FROZEN,
    bob: a.bob * -0.005 * (1 - breath),
    breath: 1 + a.bob * 0.012 * breath,
    neck: a.head * 0.02 * breath,
    nod: a.head * 0.06 * look[1],
    headYaw: headYaw + a.head * 0.1 * look[0],
    tailLift: a.tail * 0.03 * coil,
    curl: [a.tail * 0.12 * coil, a.tail * 0.16 * coil, a.tail * 0.2 * coil],
    ripple: a.crest,
    rippleT: t,
    look,
    blink: a.eye * Math.max(blinkAt(t, 2.9, 0.5), blinkAt(t + 1.1, 6.1, 0.4)),
  }
}

/** one meal (s) */
const EAT = 6.4
/**
 * Eating: the head dips toward a paper flower (–0.9 s), the jaw opens wide and the pink tongue flicks out and back
 * (–1.9 s), a snap shut on it, then a few chews with the mouth visibly open as the head comes back up (–5.4 s), and a
 * blink before the next.
 */
export function eatPose(t: number, headYaw = 0, a: CiclopeAmount = CICLOPE_AMOUNT): CiclopePose {
  const u = (t * a.rate) % EAT
  const down = keyed(
    [
      [0, 0],
      [0.9, 1],
      [2.3, 1],
      [3.1, 0.25],
      [5.4, 0.25],
      [6.0, 0],
    ],
    u,
  )
  const open = keyed(
    [
      [0.5, 0],
      [0.9, 1],
      [1.85, 1],
      [2.0, 0.1],
      [2.3, 0],
    ],
    u,
  )
  const tongue = keyed(
    [
      [0.95, 0],
      [1.2, 1],
      [1.4, 1],
      [1.7, 0],
    ],
    u,
  )
  const chewOn = smooth(2.9, 3.2, u) * (1 - smooth(5.2, 5.5, u))
  const chew = chewOn * (0.5 - 0.5 * Math.cos(2 * Math.PI * 1.7 * (u - 2.9)))
  const breath = Math.sin((2 * Math.PI * t) / 3.2)
  return {
    ...FROZEN,
    bob: a.bob * -0.005 * (1 - breath),
    breath: 1 + a.bob * 0.01 * breath,
    rock: a.bob * 0.02 * down,
    neck: a.head * -0.38 * down,
    nod: a.head * (-0.1 * down + 0.03 * chew),
    headYaw: headYaw * (1 - down) + a.head * 0.04 * chew,
    jaw: a.head * (0.42 * open + 0.22 * chew),
    tongue: a.head * tongue,
    hip: [a.legs * 0.08 * down, a.legs * 0.08 * down, 0, 0],
    curl: [a.tail * 0.05 * chew, a.tail * 0.06 * chew, 0],
    ripple: a.crest * 0.4,
    rippleT: t,
    look: [0, a.eye * -0.6 * down],
    blink: a.eye * blinkAt(u, EAT, 5.7),
  }
}

/** one display (s) */
const DISPLAY = 5
/**
 * Showing off: the crest fans wide (the outer leaves splayed out toward level) and rises, the tail unrolls from its
 * one and a half turns to about half a turn and rolls back up, the head held high with a slow proud sway of the
 * body and a turn of the head to each side.
 */
export function displayPose(t: number, headYaw = 0, a: CiclopeAmount = CICLOPE_AMOUNT): CiclopePose {
  const u = (t * a.rate) % DISPLAY
  const show = keyed(
    [
      [0, 0],
      [0.7, 1],
      [3.7, 1],
      [4.6, 0],
    ],
    u,
  )
  const uncurl = keyed(
    [
      [0.2, 0],
      [1.5, 1],
      [2.9, 1],
      [4.4, 0],
    ],
    u,
  )
  const sway = Math.sin(2 * Math.PI * 0.45 * (u - 0.7)) * show
  return {
    ...FROZEN,
    bob: a.bob * 0.01 * show,
    breath: 1 + 0.03 * show,
    rock: a.bob * -0.012 * show,
    sway: a.bob * 0.1 * sway,
    neck: a.head * 0.22 * show,
    nod: a.head * (0.16 * show + 0.05 * sway),
    headYaw: headYaw + a.head * 0.3 * sway,
    tailLift: a.tail * 0.2 * show,
    curl: [-a.tail * 0.8 * uncurl, -a.tail * 1.7 * uncurl, -a.tail * 2.5 * uncurl],
    hip: [a.legs * -0.08 * show, a.legs * -0.08 * show, a.legs * 0.04 * show, a.legs * 0.04 * show],
    fan: a.crest * 1.25 * show,
    rise: a.crest * 0.3 * show,
    grow: a.crest * 0.22 * show,
    ripple: a.crest * (0.3 + 0.5 * show),
    rippleT: t * 2,
    look: [a.eye * 0.35 * sway, a.eye * 0.25 * show],
    blink: a.eye * blinkAt(u, DISPLAY, 4.7),
  }
}

const _q = new THREE.Quaternion()
const _m = new THREE.Matrix4()
const _h = new THREE.Vector3()
const _k0 = new THREE.Vector3()
const _f0 = new THREE.Vector3()
const _t = new THREE.Vector3()
const _p = new THREE.Vector3()
const _u = new THREE.Vector3()
const _w = new THREE.Vector3()
const _kn = new THREE.Vector3()
const _d = new THREE.Vector3()

/** each leg's knee (elbow) bend, as a direction from its hip in model space while climbing: out to its side and away
 * from the bark, the front elbows pointing down the trunk and the hind knees up it (a lizard on a wall) */
const CLIMB_POLE: V3[] = [
  [-0.1, -0.12, 0.25],
  [-0.1, -0.12, -0.25],
  [-0.1, 0.14, 0.25],
  [-0.1, 0.14, -0.25],
]

/**
 * Two-bone IK: turns each leg's upper and lower bone so its foot reaches `feet[i]` (model space), the knee bending
 * toward its CLIMB_POLE. Works in the root's space (the legs' parent), where the rest pose is the pivots: the upper
 * bone runs from the hip pivot to the knee's, the lower from there to the foot. A hold out of reach is met as near as
 * the leg stretches (never quite straight).
 */
function reachFeet(bones: THREE.Bone[], rig: CiclopeRig, root: THREE.Bone, feet: [V3, V3, V3, V3], poles: V3[]) {
  root.updateMatrix()
  _m.copy(root.matrix).invert()
  for (let i = 0; i < 4; i++) {
    const L = i < 2 ? FRONT : HIND
    const side = i % 2 === 0 ? 1 : -1
    _h.set(...rig.pivot[LEG_UP + i]!)
    _k0.set(...rig.pivot[LEG_LOW + i]!)
    _f0.set(L.foot[0], L.foot[1], L.foot[2] * side)
    const l1 = _k0.distanceTo(_h)
    const l2 = _f0.distanceTo(_k0)
    _t.set(...feet[i]!).applyMatrix4(_m)
    // the pole: the hip's place in model space, plus the bend's direction, back into the root's space
    _p.copy(_h).applyMatrix4(root.matrix).add(_d.set(...poles[i]!)).applyMatrix4(_m)
    _u.subVectors(_t, _h)
    const d = Math.min(Math.max(_u.length(), Math.abs(l1 - l2) + 1e-4), (l1 + l2) * 0.995)
    _u.normalize()
    _w.subVectors(_p, _h)
    _w.addScaledVector(_u, -_w.dot(_u)).normalize()
    const cosA = Math.min(1, Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)))
    const sinA = Math.sqrt(1 - cosA * cosA)
    // the knee's new place, and the foot's
    _kn.copy(_h).addScaledVector(_u, l1 * cosA).addScaledVector(_w, l1 * sinA)
    _t.copy(_h).addScaledVector(_u, d)
    const up = bones[LEG_UP + i]!
    const low = bones[LEG_LOW + i]!
    up.quaternion.setFromUnitVectors(_d.subVectors(_k0, _h).normalize(), _p.subVectors(_kn, _h).normalize())
    // the lower bone in the upper's frame
    _p.subVectors(_t, _kn).normalize().applyQuaternion(_q.copy(up.quaternion).invert())
    low.quaternion.setFromUnitVectors(_d.subVectors(_f0, _k0).normalize(), _p)
  }
}
const _q2 = new THREE.Quaternion()
const _v = new THREE.Vector3()
/** Sets the rig's bones to a pose (the jaw raised by `jawShut` at rest, pressing the lips together). */
export function applyPose(bones: THREE.Bone[], rig: CiclopeRig, jawShut: number, pose: CiclopePose) {
  const [root, neck, head, jaw] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  // (pitched about the climb's pivot, not the root's own, which is on the ground under the body)
  const c = Math.cos(pose.pitch)
  const s = Math.sin(pose.pitch)
  const [px, py] = pose.pivot
  root.position.set(pose.rock + px - (c * px - s * py), pose.bob + pose.lift + py - (s * px + c * py), 0)
  root.rotation.set(pose.sway, 0, pose.pitch)
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  neck.rotation.set(0, 0, pose.neck)
  head.rotation.set(0, -pose.headYaw, pose.nod, 'YZX')
  // − about z drops the lower jaw; at rest it is raised by the slab's gap (the lift gone once it opens a little)
  const jp = rig.pivot[3]!
  const hp = rig.pivot[2]!
  jaw.position.set(jp[0] - hp[0], jp[1] - hp[1] + jawShut * (1 - smooth(0, 0.14, pose.jaw)), jp[2] - hp[2])
  jaw.rotation.set(0, 0, -pose.jaw)
  // the tail's root lifts it; each coil bone curls about z (the coil's own plane)
  bones[TAIL0]!.rotation.set(0, 0, -rig.curl * pose.tailLift)
  // (the pose's three curls, for the coil's outer, middle and inner third, shared out over its bones)
  for (let i = 0; i < TAIL_N; i++) {
    const f = (i / (TAIL_N - 1)) * 2
    const c = f < 1 ? pose.curl[0] + (pose.curl[1] - pose.curl[0]) * f : pose.curl[1] + (pose.curl[2] - pose.curl[1]) * (f - 1)
    bones[TAIL0 + 1 + i]!.rotation.set(0, 0, (rig.curl * c * 3) / TAIL_N)
  }
  for (let i = 0; i < 4; i++) {
    bones[LEG_UP + i]!.rotation.set(0, 0, pose.hip[i]!)
    // front elbows fold back (−z), hind knees forward
    bones[LEG_LOW + i]!.rotation.set(0, 0, (i < 2 ? -1 : 1) * pose.knee[i]!)
  }
  if (pose.feet) reachFeet(bones, rig, root, pose.feet, pose.poles ?? CLIMB_POLE)
  // the leaves (in the head's frame): risen (the leaning ones swung up about the head's side axis, the outer ones most,
  // the upright middle one hardly: it would tip over the eye), then fanned apart about its forward axis (each out to
  // its own side, the ones between the middle and the ends most: the outer ones, already near level, stop about
  // level), and a ripple running across the fan (about each leaf's own width, toward its face)
  for (const lf of rig.leaves) {
    const b = bones[lf.bone]!
    const ph = Math.abs(lf.phi)
    const ripple = pose.ripple * 0.07 * Math.sin(2 * Math.PI * 0.9 * pose.rippleT - lf.phi * 2.4)
    _q.setFromAxisAngle(_v.set(1, 0, 0), pose.fan * lf.phi * (1 - 0.8 * ph * ph))
    _q2.setFromAxisAngle(_v.set(0, 0, 1), -pose.rise * (0.1 + 0.9 * ph))
    b.quaternion.copy(_q).multiply(_q2)
    _q2.setFromAxisAngle(_v.set(...lf.t), -ripple)
    b.quaternion.multiply(_q2)
    b.scale.setScalar(1 + pose.grow)
  }
}
