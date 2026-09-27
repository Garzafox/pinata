// PROTOTYPE — la rana, the piñata frog, built procedurally once, sitting, then posed by bones. Four kept shapes (the
// `variant` build argument, ?variant=A|B|C|D, picked in the panel) and four colourings (`palette`, ?palette=A|B|C|D:
// any shape in any colours, by default the variant's own), each pairing baked on its own:
//   A 'Ojos rojos'     — the red-eyed tree frog of southern Mexico (Agalychnis callidryas): slim and long-limbed, a
//                        narrow waist, a short rounded snout, the biggest eyes, round finger and toe discs.
//   B 'Rana toro'      — a plump ground frog (bullfrog, leopard frog): a broad flat head with a wide rounded snout,
//                        small eyes with a big tympanum behind each, heavy haunches, short thick arms, no discs, webbed
//                        hind feet.
//   C 'Rana de fiesta' — the Mexican leaf frog (Pachymedusa dacnicolor) as an alebrije: a broad smooth round head and
//                        body, big eyes, heavier forearms, discs.
//   D 'Dardo azul'     — the blue poison dart frog (Dendrobates tinctorius "azureus"): a slim body whose back slopes
//                        gently to a rounded rump, a short narrow blunt head, upright on straight slim arms, slim long
//                        legs, all-black eyes on the head's sides in a gentle bulge, discs;
//                        shaded dark on top and light underneath (a cobalt back and crown, azure flanks, a pale sky-blue
//                        belly and throat), under a seeded scatter of round black spots (see dartSpots).
//   body    — ONE smooth implicit surface (../paper/sdf.ts): chest, waist and rump ellipsoids (the chest propped up on
//             straight fore legs, so the back slopes down to the rump), a wide flat head in a frame of its own pitched
//             nose-up that blends straight into the chest (no neck), two eye turrets (a dome of skin under each eye,
//             its cap cut away where the eye sits), and four legs, each unioned with a tiny blend and only then blended
//             onto the body: the fore legs straight under the chest to four-fingered hands, the hind legs folded in a
//             tight Z beside the body (a big thigh forward along the flank as its own volume, the shank back, the long
//             foot forward again flat on the ground, five toes). Two inked nostril dots, a shallow tympanum disc behind
//             each eye and the mouth line (inked) are carved into it. Frog space: +x forward (snout), +y up (the ground
//             is y = 0), +z the frog's left. Fox units.
//   jaw     — the lower jaw (everything of the head under the mouth's plane, from the corners under the backs of the
//             eyes round the snout, down to a floor under the chin) cut off the head and meshed as a solid of its own
//             (the tortuga's recipe): closed, the two meet along the mouth line; open, the pink palate and the pink
//             floor of the mouth show (the tongue is the stage's own piece, lying on the floor, attached at the front).
//             The jaw's back and the throat behind it bend open (a weight field both meshes share), so no seam opens.
//   regions — a 3D grid of band regions painted per part by the palette's rules, laid on the parts' own axes (the
//             torso's axis and angle round it, each limb's length), so every shape takes every palette.
//   skin    — 18 bones (root, body, belly, head, jaw, throat, two eyes, an upper and a lower bone per arm, thigh, shank
//             and foot per hind leg), weighted by the nearest group of parts (only the nearest leg counts).
//   flaps   — tile-sized paper sheets at the silhouette only, sparse, along the back, the haunches and the arms.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

export const VARIANTS = ['A', 'B', 'C', 'D'] as const
export type RanaVariant = (typeof VARIANTS)[number]

/** Paper tile size — the fox's paper (the frog is built at real size in fox units, standing on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size. */
const MESH_H = 0.011
/** The body's simplification (the cerdo's and the vaca's: about half a mesher cell, the normals weighing 3). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.0062, weights: { normal: 3, planeBias: 4 } }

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

// ── shape ───────────────────────────────────────────────────────────────────
/** An ellipsoid: centre and radii. */
type Ell = { c: V3; r: V3 }

interface Shape {
  /** the torso: the chest (propped up on the arms), the waist and the rump (sitting low between the haunches) */
  chest: Ell
  waist: Ell
  rump: Ell
  /** the waist's and rump's blend onto the chest */
  torsoK: number
  /** the head, in a frame of its own: its centre, its pitch (rad, nose up) and its blend onto the chest; the parts are
   * head-local (x along the head, y up out of its top, z to its left) */
  head: { c: V3; pitch: number; k: number; cranium: Ell; snout: Ell; under: Ell }
  /** the eyes: each eye's centre (head-local, the left one), the way it faces (head-local, left) and its size (the
   * stage's EyeStyle scale: the eye is 0.122 × scale across its rim) */
  eye: { c: V3; dir: V3; scale: number }
  /** the tympanum: its radius and where behind the eye it sits (head-local x, y) */
  tymp: { r: number; x: number; y: number }
  /** the mouth's surface (head-local: y = y0 + slope · x + smile · z², its sides curving up so head-on the line smiles
   * rather than frowns) and the jaw's hinge (head-local x; just behind the corners, under the back of the eye) */
  mouth: { y0: number; slope: number; smile: number; hinge: number }
  /** each arm (left): shoulder → elbow → (forearm points) → wrist, and the radius at each */
  arm: { pts: V3[]; r: number[] }
  /** the hand: the palm (left), the fingers' headings (rad from straight ahead toward the outside), their length and
   * radius, and each finger's disc (0: none) */
  hand: { c: V3; r: V3; fingers: number[]; len: number; fr: number; disc: number }
  /** each hind leg (left): hip → knee (forward along the flank) → ankle (back beside the rump) → the foot's front (the
   * long foot forward again on the ground), and the thigh's, shank's and foot's radii */
  leg: { hip: V3; knee: V3; ankle: V3; meta: V3; thigh: [number, number, number]; shank: [number, number]; foot: [number, number] }
  /** the toes: headings (inner → outer), lengths, radius, discs (0: none) and webs between them */
  toes: { angles: number[]; lens: number[]; r: number; disc: number; web: boolean }
}

const TABLES: Record<RanaVariant, Shape> = {
  // the red-eyed tree frog: slim, long-limbed, a narrow waist, a short rounded snout, the biggest eyes, round discs
  A: {
    chest: { c: [0.12, 0.44, 0], r: [0.22, 0.22, 0.2] },
    waist: { c: [-0.14, 0.33, 0], r: [0.2, 0.17, 0.155] },
    rump: { c: [-0.36, 0.25, 0], r: [0.2, 0.2, 0.18] },
    torsoK: 0.1,
    head: {
      c: [0.34, 0.63, 0],
      pitch: 0.22,
      k: 0.13,
      cranium: { c: [-0.02, 0, 0], r: [0.21, 0.12, 0.225] },
      snout: { c: [0.09, -0.012, 0], r: [0.14, 0.092, 0.165] },
      under: { c: [-0.02, -0.07, 0], r: [0.21, 0.08, 0.21] },
    },
    eye: { c: [0.035, 0.1, 0.155], dir: [0.42, 0.56, 0.72], scale: 1.31 },
    tymp: { r: 0.04, x: -0.14, y: -0.01 },
    mouth: { y0: -0.046, slope: 0.06, smile: 0.5, hinge: -0.065 },
    arm: {
      pts: [
        [0.15, 0.34, 0.14],
        [0.12, 0.19, 0.2],
        [0.27, 0.05, 0.21],
      ],
      r: [0.05, 0.038, 0.03],
    },
    hand: { c: [0.305, 0.02, 0.2], r: [0.034, 0.017, 0.03], fingers: [-0.95, -0.4, 0.1, 0.6], len: 0.09, fr: 0.013, disc: 0.022 },
    leg: { hip: [-0.34, 0.27, 0.12], knee: [0.0, 0.19, 0.25], ankle: [-0.39, 0.05, 0.325], meta: [-0.07, 0.025, 0.36], thigh: [0.098, 0.104, 0.058], shank: [0.052, 0.042], foot: [0.035, 0.026] },
    toes: { angles: [-0.5, -0.24, 0.02, 0.28, 0.56], lens: [0.06, 0.085, 0.115, 0.14, 0.1], r: 0.012, disc: 0.02, web: false },
  },
  // the ground frog: plump, a broad flat head and wide round snout, small eyes, a big tympanum, heavy haunches, short
  // thick arms, no discs, webbed hind feet
  B: {
    chest: { c: [0.12, 0.45, 0], r: [0.25, 0.24, 0.25] },
    waist: { c: [-0.15, 0.34, 0], r: [0.23, 0.21, 0.235] },
    rump: { c: [-0.37, 0.25, 0], r: [0.22, 0.21, 0.225] },
    torsoK: 0.1,
    head: {
      c: [0.36, 0.64, 0],
      pitch: 0.15,
      k: 0.14,
      cranium: { c: [-0.03, 0, 0], r: [0.22, 0.1, 0.285] },
      snout: { c: [0.1, -0.015, 0], r: [0.155, 0.08, 0.225] },
      under: { c: [-0.02, -0.07, 0], r: [0.23, 0.085, 0.27] },
    },
    eye: { c: [0.03, 0.082, 0.185], dir: [0.38, 0.58, 0.72], scale: 1.0 },
    tymp: { r: 0.055, x: -0.15, y: -0.01 },
    mouth: { y0: -0.044, slope: 0.05, smile: 0.36, hinge: -0.07 },
    arm: {
      pts: [
        [0.16, 0.32, 0.16],
        [0.15, 0.18, 0.23],
        [0.25, 0.05, 0.235],
      ],
      r: [0.066, 0.054, 0.042],
    },
    hand: { c: [0.285, 0.022, 0.235], r: [0.042, 0.02, 0.038], fingers: [-0.9, -0.35, 0.15, 0.65], len: 0.06, fr: 0.016, disc: 0 },
    leg: { hip: [-0.35, 0.28, 0.13], knee: [0.0, 0.2, 0.29], ankle: [-0.41, 0.052, 0.37], meta: [-0.1, 0.027, 0.4], thigh: [0.122, 0.13, 0.074], shank: [0.062, 0.05], foot: [0.04, 0.03] },
    toes: { angles: [-0.46, -0.2, 0.06, 0.32, 0.6], lens: [0.07, 0.1, 0.13, 0.16, 0.12], r: 0.013, disc: 0, web: true },
  },
  // the Mexican leaf frog as an alebrije: broad, smooth and round, big eyes, heavier forearms, discs
  C: {
    chest: { c: [0.12, 0.45, 0], r: [0.24, 0.23, 0.23] },
    waist: { c: [-0.14, 0.34, 0], r: [0.22, 0.2, 0.215] },
    rump: { c: [-0.36, 0.26, 0], r: [0.21, 0.21, 0.2] },
    torsoK: 0.12,
    head: {
      c: [0.35, 0.645, 0],
      pitch: 0.18,
      k: 0.14,
      cranium: { c: [-0.02, 0.01, 0], r: [0.21, 0.14, 0.255] },
      snout: { c: [0.09, -0.012, 0], r: [0.15, 0.1, 0.2] },
      under: { c: [-0.02, -0.07, 0], r: [0.22, 0.09, 0.24] },
    },
    eye: { c: [0.035, 0.105, 0.165], dir: [0.42, 0.54, 0.74], scale: 1.22 },
    tymp: { r: 0.04, x: -0.14, y: -0.01 },
    mouth: { y0: -0.047, slope: 0.055, smile: 0.42, hinge: -0.065 },
    arm: {
      pts: [
        [0.15, 0.34, 0.15],
        [0.12, 0.19, 0.215],
        [0.19, 0.115, 0.225],
        [0.26, 0.05, 0.225],
      ],
      r: [0.056, 0.05, 0.058, 0.04],
    },
    hand: { c: [0.295, 0.021, 0.22], r: [0.04, 0.019, 0.036], fingers: [-0.95, -0.4, 0.1, 0.6], len: 0.078, fr: 0.015, disc: 0.024 },
    leg: { hip: [-0.34, 0.28, 0.12], knee: [0.0, 0.195, 0.26], ankle: [-0.39, 0.05, 0.335], meta: [-0.07, 0.026, 0.37], thigh: [0.105, 0.112, 0.062], shank: [0.055, 0.044], foot: [0.036, 0.027] },
    toes: { angles: [-0.5, -0.24, 0.02, 0.28, 0.56], lens: [0.06, 0.085, 0.11, 0.135, 0.1], r: 0.0125, disc: 0.021, web: false },
  },
  // the blue poison dart frog: a slim body whose back slopes gently from the chest down to a rounded rump (as the
  // others', no hump), a short narrow head with a blunt round snout, the chest propped on straight slim arms, slim long
  // legs, side-set eyes in a gentle bulge, round discs, no webs
  D: {
    chest: { c: [0.1, 0.47, 0], r: [0.21, 0.2, 0.17] },
    waist: { c: [-0.14, 0.35, 0], r: [0.2, 0.18, 0.16] },
    rump: { c: [-0.35, 0.26, 0], r: [0.19, 0.19, 0.165] },
    torsoK: 0.1,
    head: {
      c: [0.33, 0.655, 0],
      pitch: 0.12,
      k: 0.12,
      cranium: { c: [-0.02, 0, 0], r: [0.17, 0.105, 0.17] },
      snout: { c: [0.075, -0.012, 0], r: [0.12, 0.085, 0.13] },
      under: { c: [-0.02, -0.06, 0], r: [0.17, 0.075, 0.165] },
    },
    eye: { c: [0.02, 0.05, 0.148], dir: [0.3, 0.38, 0.88], scale: 0.75 },
    tymp: { r: 0.028, x: -0.11, y: -0.005 },
    mouth: { y0: -0.04, slope: 0.05, smile: 0.55, hinge: -0.05 },
    arm: {
      pts: [
        [0.14, 0.35, 0.12],
        [0.17, 0.2, 0.155],
        [0.25, 0.05, 0.165],
      ],
      r: [0.046, 0.037, 0.03],
    },
    hand: { c: [0.28, 0.018, 0.17], r: [0.03, 0.015, 0.027], fingers: [-0.95, -0.4, 0.1, 0.6], len: 0.085, fr: 0.011, disc: 0.021 },
    leg: { hip: [-0.33, 0.27, 0.115], knee: [0.0, 0.19, 0.225], ankle: [-0.38, 0.05, 0.3], meta: [-0.07, 0.024, 0.33], thigh: [0.095, 0.102, 0.056], shank: [0.047, 0.037], foot: [0.031, 0.022] },
    toes: { angles: [-0.5, -0.24, 0.02, 0.28, 0.56], lens: [0.055, 0.08, 0.105, 0.13, 0.095], r: 0.011, disc: 0.019, web: false },
  },
}

/** the eyes' size per shape (the stage's EyeStyle scale; an argument of nothing: the builder reads it from here) */
/**
 * The tables above are written at 1/SIZE of the frog's size and grown here, every length at once (the tiles stay the
 * fox's: a bigger frog gets more of them). At SIZE the eyes top out at about 0.9 and the frog sits about 1.27 from nose
 * to rump, a garden peer of the fox (3 units nose to tail), not a bug beside it.
 */
const SIZE = 1.12
const grow = (S: Shape, k: number): Shape => {
  const v = (p: V3): V3 => mul(p, k)
  const e = (x: Ell): Ell => ({ c: v(x.c), r: v(x.r) })
  return {
    chest: e(S.chest),
    waist: e(S.waist),
    rump: e(S.rump),
    torsoK: S.torsoK * k,
    head: { c: v(S.head.c), pitch: S.head.pitch, k: S.head.k * k, cranium: e(S.head.cranium), snout: e(S.head.snout), under: e(S.head.under) },
    eye: { c: v(S.eye.c), dir: S.eye.dir, scale: S.eye.scale * k },
    tymp: { r: S.tymp.r * k, x: S.tymp.x * k, y: S.tymp.y * k },
    mouth: { y0: S.mouth.y0 * k, slope: S.mouth.slope, smile: S.mouth.smile / k, hinge: S.mouth.hinge * k },
    arm: { pts: S.arm.pts.map(v), r: S.arm.r.map((r) => r * k) },
    hand: { ...S.hand, c: v(S.hand.c), r: v(S.hand.r), len: S.hand.len * k, fr: S.hand.fr * k, disc: S.hand.disc * k },
    leg: {
      hip: v(S.leg.hip),
      knee: v(S.leg.knee),
      ankle: v(S.leg.ankle),
      meta: v(S.leg.meta),
      thigh: S.leg.thigh.map((r) => r * k) as [number, number, number],
      shank: S.leg.shank.map((r) => r * k) as [number, number],
      foot: S.leg.foot.map((r) => r * k) as [number, number],
    },
    toes: { ...S.toes, lens: S.toes.lens.map((l) => l * k), r: S.toes.r * k, disc: S.toes.disc * k },
  }
}
const SHAPES: Record<RanaVariant, Shape> = { A: grow(TABLES.A, SIZE), B: grow(TABLES.B, SIZE), C: grow(TABLES.C, SIZE), D: grow(TABLES.D, SIZE) }

export const EYE_SCALE: Record<RanaVariant, number> = { A: SHAPES.A.eye.scale, B: SHAPES.B.eye.scale, C: SHAPES.C.eye.scale, D: SHAPES.D.eye.scale }

/** The head's frame: head-local points and directions to frog space and back. */
function headFrame(S: Shape) {
  const c = Math.cos(S.head.pitch)
  const s = Math.sin(S.head.pitch)
  const o = S.head.c
  const hat = (l: V3): V3 => [o[0] + l[0] * c - l[1] * s, o[1] + l[0] * s + l[1] * c, o[2] + l[2]]
  const hdir = (l: V3): V3 => [l[0] * c - l[1] * s, l[0] * s + l[1] * c, l[2]]
  const hlocal = (p: V3): V3 => {
    const dx = p[0] - o[0]
    const dy = p[1] - o[1]
    return [dx * c + dy * s, -dx * s + dy * c, p[2] - o[2]]
  }
  const axes: [V3, V3, V3] = [
    [c, s, 0],
    [-s, c, 0],
    [0, 0, 1],
  ]
  return { hat, hdir, hlocal, axes }
}
type HeadFrame = ReturnType<typeof headFrame>

/** The eye rim's radius and how far in front of the eye's centre the paper stops (eye units, × the eye's scale: see
 * ../paper/Eye's rim and its flattened eyeball) */
const EYE_RIM = 0.061
const EYE_CUT = 0.01
/** the turret: a dome of skin round the eye (radius × the rim's), blended onto the head */
const TURRET_R = 1.02
const TURRET_K = 0.035

/** leg keys (left legs at +z) */
const LEGS = ['FL', 'FR', 'BL', 'BR'] as const
type LegKey = (typeof LEGS)[number]
const legSide = (k: LegKey) => (k === 'FL' || k === 'BL' ? 1 : -1)
const side3 = (p: V3, side: number): V3 => [p[0], p[1], p[2] * side]

/** the legs' union with each other (only closes slivers; no web between them), and their blend onto the body */
const LEG_UNION_K = 0.008
const LEG_K = 0.045
/** a web between two toes: how far along them it reaches, and its half-thickness */
const WEB = { reach: 0.72, t: 0.0085 }

/** A part with a distance of its own and no axis (a web between toes). */
function slab(name: string, a: V3, b: V3, c: V3, t: number): Part {
  const bc = mul(add(add(a, b), c), 1 / 3)
  const br = Math.max(len(sub(a, bc)), len(sub(b, bc)), len(sub(c, bc))) + t
  return {
    name,
    k: 0,
    bc,
    br,
    dist: (x, y, z) => triDist([x, y, z], a, b, c) - t,
    info: (x, y, z, out) => {
      out.t = 0
      out.a = 0
      out.r = 0
    },
  }
}

/** distance from p to the triangle abc (Ericson's closest point) */
function triDist(p: V3, a: V3, b: V3, c: V3): number {
  const ab = sub(b, a)
  const ac = sub(c, a)
  const ap = sub(p, a)
  const d1 = dot(ab, ap)
  const d2 = dot(ac, ap)
  if (d1 <= 0 && d2 <= 0) return len(ap)
  const bp = sub(p, b)
  const d3 = dot(ab, bp)
  const d4 = dot(ac, bp)
  if (d3 >= 0 && d4 <= d3) return len(bp)
  const vc = d1 * d4 - d3 * d2
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return len(sub(p, add(a, ab, d1 / (d1 - d3))))
  const cp = sub(p, c)
  const d5 = dot(ab, cp)
  const d6 = dot(ac, cp)
  if (d6 >= 0 && d5 <= d6) return len(cp)
  const vb = d5 * d2 - d1 * d6
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return len(sub(p, add(a, ac, d2 / (d2 - d6))))
  const va = d3 * d6 - d5 * d4
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return len(sub(p, add(b, sub(c, b), (d4 - d3) / (d4 - d3 + (d5 - d6)))))
  const den = 1 / (va + vb + vc)
  return len(sub(p, add(add(a, ab, vb * den), ac, vc * den)))
}

/** One leg: its parts (named by what they are, then the leg: `thighBL`, `toeBL`…), which bone each rides (upper,
 * lower, foot), and its own field (the parts blended together, then the leg's bounding sphere). */
interface Leg {
  key: LegKey
  parts: Part[]
  /** per part: 0 the upper bone (arm, thigh), 1 the lower (forearm and hand, shank), 2 the foot */
  seg: number[]
  dist: (x: number, y: number, z: number) => number
  bc: V3
  br: number
}

function legOf(S: Shape, k: LegKey): Leg {
  const side = legSide(k)
  const parts: Part[] = []
  const seg: number[] = []
  const put = (p: Part, s: number) => {
    parts.push(p)
    seg.push(s)
  }
  let field: (x: number, y: number, z: number) => number
  if (k[0] === 'F') {
    const pts = S.arm.pts.map((p) => side3(p, side))
    const upper = tube(`arm${k}`, pts.slice(0, 2), S.arm.r.slice(0, 2), 0, [0, 0, side])
    const lower = tube(`forearm${k}`, pts.slice(1), S.arm.r.slice(1), 0, [0, 0, side])
    const H = S.hand
    const pc = side3(H.c, side)
    const palm = ellipsoid(`hand${k}`, pc, H.r, 0)
    put(upper, 0)
    put(lower, 1)
    put(palm, 1)
    const fingers: Part[] = []
    const discs: Part[] = []
    for (const a of H.fingers) {
      const d: V3 = [Math.cos(a), 0, Math.sin(a) * side]
      const root: V3 = [pc[0] + d[0] * 0.012, 0.018, pc[2] + d[2] * 0.012]
      const tip: V3 = [pc[0] + d[0] * H.len, H.fr * 0.95, pc[2] + d[2] * H.len]
      const f = tube(`finger${k}`, [root, tip], [H.fr, H.fr * 0.82], 0)
      fingers.push(f)
      put(f, 1)
      if (H.disc > 0) {
        const c: V3 = [tip[0] + d[0] * H.disc * 0.35, H.disc * 0.62, tip[2] + d[2] * H.disc * 0.35]
        const disc = ellipsoid(`fdisc${k}`, c, [H.disc, H.disc * 0.62, H.disc], 0)
        discs.push(disc)
        put(disc, 1)
      }
    }
    field = (x, y, z) => {
      let d = smin(upper.dist(x, y, z), lower.dist(x, y, z), 0.02)
      d = smin(d, palm.dist(x, y, z), 0.022)
      for (const f of fingers) d = smin(d, f.dist(x, y, z), 0.008)
      for (const c of discs) d = smin(d, c.dist(x, y, z), 0.006)
      return d
    }
  } else {
    const L = S.leg
    const hip = side3(L.hip, side)
    const knee = side3(L.knee, side)
    const ankle = side3(L.ankle, side)
    const meta = side3(L.meta, side)
    // the thigh's angle 0 is its top (for the cream underside); the shank's too
    // the thigh swells past the hip into a big round haunch (its middle pushed out from the flank), tapering to the knee
    const bulge: V3 = add(add(mul(hip, 0.55), knee, 0.45), [0, 0.01, 0.018 * side])
    const thigh = tube(`thigh${k}`, [hip, bulge, knee], L.thigh, 0, [0, 1, 0])
    const shank = tube(`shank${k}`, [knee, ankle], L.shank, 0, [0, 1, 0])
    // the foot: a flattened tube lying on the ground, heel to the toes' roots
    const mid = mul(add(ankle, meta), 0.5)
    const foot = squashed(tube(`foot${k}`, [ankle, meta], L.foot, 0, [0, 1, 0]), mid, [0, 1, 0], 0.72)
    put(thigh, 0)
    put(shank, 1)
    put(foot, 2)
    const T = S.toes
    const toes: Part[] = []
    const discs: Part[] = []
    const webs: Part[] = []
    const tips: V3[] = []
    const dirs: V3[] = []
    T.angles.forEach((a, i) => {
      const d: V3 = [Math.cos(a), 0, Math.sin(a) * side]
      const l = T.lens[i]!
      const root: V3 = [meta[0] - d[0] * 0.01, 0.02, meta[2] - d[2] * 0.01]
      const tip: V3 = [meta[0] + d[0] * l, T.r * 0.95, meta[2] + d[2] * l]
      tips.push(tip)
      dirs.push(d)
      const t = tube(`toe${k}`, [root, tip], [T.r * 1.05, T.r * 0.8], 0)
      toes.push(t)
      put(t, 2)
      if (T.disc > 0) {
        const c: V3 = [tip[0] + d[0] * T.disc * 0.35, T.disc * 0.62, tip[2] + d[2] * T.disc * 0.35]
        const disc = ellipsoid(`tdisc${k}`, c, [T.disc, T.disc * 0.62, T.disc], 0)
        discs.push(disc)
        put(disc, 2)
      }
    })
    if (T.web)
      for (let i = 0; i < tips.length - 1; i++) {
        const at = (j: number): V3 => {
          const l = T.lens[j]! * WEB.reach
          return [meta[0] + dirs[j]![0] * l, WEB.t + 0.004, meta[2] + dirs[j]![2] * l]
        }
        const w = slab(`web${k}`, [meta[0], WEB.t + 0.006, meta[2]], at(i), at(i + 1), WEB.t)
        webs.push(w)
        put(w, 2)
      }
    field = (x, y, z) => {
      let d = smin(thigh.dist(x, y, z), shank.dist(x, y, z), 0.012)
      d = smin(d, foot.dist(x, y, z), 0.024)
      for (const t of toes) d = smin(d, t.dist(x, y, z), 0.01)
      for (const c of discs) d = smin(d, c.dist(x, y, z), 0.006)
      for (const w of webs) d = smin(d, w.dist(x, y, z), 0.006)
      return d
    }
  }
  const lo: V3 = [Infinity, Infinity, Infinity]
  const hi: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i]!, p.bc[i]! - p.br)
      hi[i] = Math.max(hi[i]!, p.bc[i]! + p.br)
    }
  const bc = mul(add(lo, hi), 0.5)
  return { key: k, parts, seg, dist: field, bc, br: len(sub(hi, lo)) / 2 }
}

/** The body's own parts (torso, head, turrets). */
function coreParts(S: Shape, H: HeadFrame): Part[] {
  const h = S.head
  const ell = (name: string, e: Ell, k: number) => ellipsoid(name, H.hat(e.c), e.r, k, H.axes)
  const eyeR = EYE_RIM * S.eye.scale * TURRET_R
  return [
    ellipsoid('chest', S.chest.c, S.chest.r, 0),
    ellipsoid('waist', S.waist.c, S.waist.r, S.torsoK),
    ellipsoid('rump', S.rump.c, S.rump.r, S.torsoK),
    ell('cranium', h.cranium, h.k),
    ell('snout', h.snout, 0.07),
    ell('under', h.under, 0.07),
    ellipsoid('turretL', H.hat(S.eye.c), [eyeR, eyeR, eyeR], TURRET_K),
    ellipsoid('turretR', H.hat(side3(S.eye.c, -1)), [eyeR, eyeR, eyeR], TURRET_K),
  ]
}

/** The whole plain field: the body, and the legs (their union) blended onto it, the soles cut flat on the ground. */
function assemble(core: Part[], legs: Leg[]): Field {
  const body = fieldOf(core)
  return (x, y, z) => {
    let d = body(x, y, z)
    let l = Infinity
    for (const g of legs) {
      if (Math.hypot(x - g.bc[0], y - g.bc[1], z - g.bc[2]) - g.br > Math.min(l, d + LEG_K)) continue
      l = smin(l, g.dist(x, y, z), LEG_UNION_K)
    }
    d = smin(d, l, LEG_K)
    return -smin(-d, y, 0.006)
  }
}

// ── paint ───────────────────────────────────────────────────────────────────
/** (D's `mid`, the azure between its pale back and cobalt flanks, and `limb`, its ultramarine legs, come last so the
 * others keep their indices) */
export const REGIONS = ['skin', 'belly', 'lip', 'tymp', 'flank', 'bar', 'spot', 'spotRing', 'ridge', 'ringA', 'ringB', 'hand', 'disc', 'web', 'mid', 'limb'] as const
export type Region = (typeof REGIONS)[number]
/** regions without paper (plain colour): the finger and toe discs */
export const BARE_REGIONS: Region[] = ['disc']

interface Palette {
  colors: Record<Region, Rgb>
  /** how far under the mouth's line the jaw keeps the body's colour before the cream throat (model units) */
  jawSkin: number
  /** the lip line along the upper jaw (its height over the mouth line), or 0 */
  lip: number
}

const PALETTES: Record<RanaVariant, Palette> = {
  // leaf green, a cobalt flank band with cream bars, marigold-orange hands and feet, a cream-yellow lip line
  A: {
    colors: {
      skin: [0x74, 0xc2, 0x2a],
      belly: [0xfb, 0xf0, 0xd0],
      lip: [0xf6, 0xe4, 0x7c],
      tymp: [0x5a, 0x9e, 0x24],
      flank: [0x2a, 0x5a, 0xd2],
      bar: [0xf8, 0xee, 0xc6],
      spot: [0x5a, 0x9e, 0x24],
      spotRing: [0xf8, 0xee, 0xc6],
      ridge: [0xf6, 0xe4, 0x7c],
      ringA: [0x2a, 0x5a, 0xd2],
      ringB: [0xff, 0x8c, 0x1a],
      hand: [0xff, 0x8a, 0x18],
      disc: [0xf2, 0x6c, 0x10],
      web: [0xff, 0x8a, 0x18],
      mid: [0x74, 0xc2, 0x2a],
      limb: [0x74, 0xc2, 0x2a],
    },
    jawSkin: 0,
    lip: 0.045,
  },
  // jade with darker rounded spots ringed in cream on the back, marigold dorsolateral lines, bold crossbars on the legs,
  // a bronze tympanum
  B: {
    colors: {
      skin: [0x3a, 0xaa, 0x6c],
      belly: [0xf6, 0xef, 0xd2],
      lip: [0x3a, 0xaa, 0x6c],
      tymp: [0xb8, 0x7a, 0x30],
      flank: [0x3a, 0xaa, 0x6c],
      bar: [0x3a, 0xaa, 0x6c],
      spot: [0x1c, 0x66, 0x44],
      spotRing: [0xf4, 0xe8, 0xc0],
      ridge: [0xfb, 0xae, 0x1e],
      ringA: [0x1c, 0x66, 0x44],
      ringB: [0x1c, 0x66, 0x44],
      hand: [0x3a, 0xaa, 0x6c],
      disc: [0x2a, 0x86, 0x56],
      web: [0x2c, 0x8e, 0x5a],
      mid: [0x3a, 0xaa, 0x6c],
      limb: [0x3a, 0xaa, 0x6c],
    },
    jawSkin: 0.04,
    lip: 0,
  },
  // turquoise, fuchsia and marigold rings stepped across the legs, a marigold zig-zag along the flank, rosa discs, a
  // pale lip line
  C: {
    colors: {
      skin: [0x1c, 0xb8, 0xb0],
      belly: [0xfb, 0xf0, 0xd6],
      lip: [0xfa, 0xf2, 0xe0],
      tymp: [0x12, 0x8c, 0x8a],
      flank: [0xfb, 0xae, 0x1e],
      bar: [0xfb, 0xae, 0x1e],
      spot: [0xe6, 0x1e, 0x8c],
      spotRing: [0xfb, 0xae, 0x1e],
      ridge: [0xe6, 0x1e, 0x8c],
      ringA: [0xe6, 0x1e, 0x8c],
      ringB: [0xfb, 0xae, 0x1e],
      hand: [0x1c, 0xb8, 0xb0],
      disc: [0xf7, 0x9a, 0xc2],
      web: [0x14, 0x9a, 0x94],
      mid: [0x1c, 0xb8, 0xb0],
      limb: [0x1c, 0xb8, 0xb0],
    },
    jawSkin: 0,
    lip: 0.045,
  },
  // the blue dart frog, shaded dark on top and light underneath: a deep cobalt back and crown, azure down the flanks,
  // pale sky blue on the lower flanks, the throat and the belly; cobalt limbs with pale undersides, round black spots
  // (see dartSpots), pale blue-white discs, no lip line
  D: {
    colors: {
      skin: [0x2c, 0x56, 0xcc],
      belly: [0xb4, 0xe2, 0xf8],
      lip: [0x2c, 0x56, 0xcc],
      tymp: [0x4a, 0x90, 0xe4],
      flank: [0x86, 0xc8, 0xf4],
      bar: [0x86, 0xc8, 0xf4],
      spot: [0x14, 0x14, 0x22],
      spotRing: [0x14, 0x14, 0x22],
      ridge: [0x86, 0xc8, 0xf4],
      ringA: [0x2c, 0x56, 0xcc],
      ringB: [0x2c, 0x56, 0xcc],
      hand: [0x3a, 0x66, 0xd6],
      disc: [0xd8, 0xee, 0xfc],
      web: [0x3a, 0x66, 0xd6],
      mid: [0x52, 0xa2, 0xec],
      limb: [0x30, 0x5c, 0xd0],
    },
    jawSkin: 0,
    lip: 0,
  },
}

/** a palette's colours, for the page's eyes, lids, tongue and sac */
export const paletteColor = (palette: RanaVariant, r: Region): Rgb => PALETTES[palette].colors[r]

export const RANA_PAPER = (palette: RanaVariant, tileScale = 1): Paper => ({
  colors: REGIONS.map((r) => PALETTES[palette].colors[r]),
  tileW: TILE_W * tileScale,
  tileH: TILE_H * tileScale,
  vox: VOX,
})

/** The torso's own axis (rump → chest) and the angle round it: markings are laid on it, so they fit any shape. */
function torsoFrame(S: Shape) {
  const o = S.rump.c
  const A = norm(sub(S.chest.c, S.rump.c))
  const U = norm(tangent([0, 1, 0], A))
  const Z = cross(A, U)
  /** s: along the axis from the rump's centre; a: the angle round it (0 the spine, ± toward the left / right flank, ±π
   * the belly); R: the distance from the axis */
  return (p: V3) => {
    const v = sub(p, o)
    const s = dot(v, A)
    const r = tangent(v, A)
    return { s, a: Math.atan2(dot(r, Z), dot(r, U)), R: len(r) }
  }
}

/** Markings on the torso, per palette, in the torso's frame (s along it, a round it). */
const BELLY_A = { A: 1.95, B: 1.9, C: 1.95, D: 2.45 } as const
/** A: the cobalt flank band (|a| range, s range) and its cream bars (every `period` along s, `bar` wide) */
const FLANK = { a: [0.98, 1.95] as [number, number], s: [0.0, 0.46] as [number, number], period: 0.14, bar: 0.06 }
/** B: the dorsolateral ridge lines (|a| range, s from) and the spots (s, a), each a dark disc ringed in cream */
const RIDGE = { a: [0.74, 1.0] as [number, number], s: -0.2 }
const SPOTS: [number, number][] = [
  [-0.13, 0.02],
  [0.13, -0.03],
  [0.39, 0.02],
  [-0.04, 1.52],
  [0.24, 1.5],
  [0.08, -1.52],
  [0.36, -1.5],
]
const SPOT = { r: 0.056, ring: 0.09 }
/** C: the zig-zag along the flank (its middle |a|, swing, period along s, half-width in rad) */
const ZIGZAG = { a: 1.25, swing: 0.24, period: 0.24, half: 0.2, s: [-0.16, 0.46] as [number, number] }
/** B's crossbars and C's rings along a limb: every `period` along it from its root */
const BARS = { period: 0.1, band: 0.05 }
const RINGS = { period: 0.16, bands: [[0.02, 0.07, 'ringA'] as const, [0.1, 0.15, 'ringB'] as const] }

const HEAD_PARTS = new Set(['cranium', 'snout', 'under', 'turretL', 'turretR'])
const TORSO_PARTS = new Set(['chest', 'waist', 'rump'])

/** what the face gives the paint: the mouth's plane, the lip, the tympana */
interface PaintFace {
  /** head-local: how far under the mouth's plane p is (+ under) and whether it's in the lower jaw */
  under: (p: V3) => number
  inJaw: (p: V3) => boolean
  tymp: { c: V3; r: number }[]
}

/** D: the torso's bands round its axis (|a| where the dark back gives way to azure, then to the pale lower flank; `rear`
 * lower at the rump's end, over s `fade` from the rump's centre, so the pale rises up the flank toward the rump and the
 * thighs) and the face's by height over the mouth's line (under the first pale, under the second azure; the crown and
 * snout dark) */
const DART = { a: [1.25, 1.62] as [number, number], rear: 0.35, fade: [0.0, 0.4] as [number, number], face: [0.034, 0.07] as [number, number], limbEdge: 0.035 }
/** the limb parts that grow out of the torso (see paint) */
const ROOTED = /^(arm|thigh)/

/** A spot of D's (a ball: the surface inside it is black), on one group of parts only, so none spills over a fillet. */
interface DartSpot {
  c: V3
  r: number
  group: string
}
/** which group a part's spots belong to: the torso, the head, each thigh (none elsewhere) */
const spotGroup = (name: string) => (TORSO_PARTS.has(name) ? 'torso' : HEAD_PARTS.has(name) ? 'head' : name.startsWith('thigh') ? name : null)

/** D's colours for a part: the spots, then the bands (see DART: the palette makes the top the darkest step), cobalt
 * limbs with pale undersides to the hind legs, hands and feet. */
function dartRegion(name: string, info: PartInfo, jit: number, p: V3, torso: ReturnType<typeof torsoFrame>, F: PaintFace, spots: DartSpot[]): Region {
  const group = spotGroup(name)
  if (group) for (const sp of spots) if (sp.group === group && len(sub(p, sp.c)) < sp.r) return 'spot'
  if (HEAD_PARTS.has(name)) {
    for (const t of F.tymp) if (len(sub(p, t.c)) < t.r) return 'tymp'
    const u = F.under(p)
    if (F.inJaw(p) || u > 0) return 'belly'
    const h = -u + jit * 0.4
    return h < DART.face[0] ? 'flank' : h < DART.face[1] ? 'mid' : 'skin'
  }
  if (TORSO_PARTS.has(name)) {
    const { s, a } = torso(p)
    const aa = Math.abs(a) + jit * 4 + DART.rear * (1 - smooth(DART.fade[0], DART.fade[1], s))
    return aa > BELLY_A.D ? 'belly' : aa > DART.a[1] ? 'flank' : aa > DART.a[0] ? 'mid' : 'skin'
  }
  // the hind legs pale where they face down (angle 0 is a tube's top), like the belly
  if ((name.startsWith('thigh') || name.startsWith('shank')) && Math.abs(info.a) > 2.0 + jit * 0.3) return 'belly'
  if (name.startsWith('arm') || name.startsWith('forearm') || name.startsWith('thigh') || name.startsWith('shank')) return 'limb'
  return 'hand'
}

/**
 * Band layout, by part and palette. `jit` is ±half a tile per region cell (for edges that should step). Markings sit on
 * the parts' own axes: the torso's (see torsoFrame), each limb's length, the mouth's plane; D's spots on the surface
 * (see dartSpots).
 */
function regionOf(part: Part, info: PartInfo, jit: number, p: V3, pal: RanaVariant, torso: ReturnType<typeof torsoFrame>, F: PaintFace, spots: DartSpot[]): Region {
  const P = PALETTES[pal]
  const name = part.name
  if (name.startsWith('fdisc') || name.startsWith('tdisc')) return 'disc'
  if (name.startsWith('web')) return 'web'
  if (pal === 'D') return dartRegion(name, info, jit, p, torso, F, spots)
  if (HEAD_PARTS.has(name)) {
    for (const t of F.tymp) if (len(sub(p, t.c)) < t.r) return 'tymp'
    const u = F.under(p)
    if (F.inJaw(p) || u > 0) return u > P.jawSkin + jit * 0.2 ? 'belly' : 'skin'
    if (P.lip > 0 && -u < P.lip && !name.startsWith('turret')) return 'lip'
    return 'skin'
  }
  // the limbs: a part's own length (info.t × its length) for bars and rings
  const limb = (bands: 'bars' | 'rings', s: number): Region | null => {
    if (bands === 'bars') return ((s % BARS.period) + BARS.period) % BARS.period < BARS.band ? 'ringA' : null
    const u = ((s % RINGS.period) + RINGS.period) % RINGS.period
    for (const [a, b, r] of RINGS.bands) if (u >= a && u < b) return r
    return null
  }
  const tubeLen = (a: number, b: number) => a * b
  if (name.startsWith('thigh') || name.startsWith('shank')) {
    // the underside cream (the thigh's, where it faces down)
    if (name.startsWith('thigh') && Math.abs(info.a) > 2.0 + jit * 0.3) return 'belly'
    const L = name.startsWith('thigh') ? 0.38 : 0.44
    const s = tubeLen(info.t, L)
    if (pal === 'B') return limb('bars', s + 0.03) ?? 'skin'
    if (pal === 'C') return limb('rings', s) ?? 'skin'
    return 'skin'
  }
  if (name.startsWith('arm') || name.startsWith('forearm')) {
    if (pal === 'A' && name.startsWith('forearm') && info.t > 0.55) return 'hand'
    const s = tubeLen(info.t, 0.16) + (name.startsWith('forearm') ? 0.16 : 0)
    if (pal === 'B') return limb('bars', s) ?? 'skin'
    if (pal === 'C') return limb('rings', s + 0.03) ?? 'skin'
    return 'skin'
  }
  if (name.startsWith('hand') || name.startsWith('finger') || name.startsWith('foot') || name.startsWith('toe')) return 'hand'
  if (TORSO_PARTS.has(name)) {
    const { s, a, R } = torso(p)
    const aa = Math.abs(a)
    if (aa > BELLY_A[pal] + jit * 0.5) return 'belly'
    if (pal === 'A' && aa > FLANK.a[0] && s > FLANK.s[0] && s < FLANK.s[1]) {
      const u = (((s - FLANK.s[0]) % FLANK.period) + FLANK.period) % FLANK.period
      return u > FLANK.period - FLANK.bar ? 'bar' : 'flank'
    }
    if (pal === 'B') {
      for (const [ss, sa] of SPOTS) {
        const d = Math.hypot(s - ss, (a - sa) * R)
        if (d < SPOT.r) return 'spot'
        if (d < SPOT.ring) return 'spotRing'
      }
      if (aa > RIDGE.a[0] && aa < RIDGE.a[1] && s > RIDGE.s) return 'ridge'
    }
    if (pal === 'C' && s > ZIGZAG.s[0] && s < ZIGZAG.s[1]) {
      const w = (((s / ZIGZAG.period) % 1) + 1) % 1
      const tri = 4 * Math.abs(w - 0.5) - 1
      if (Math.abs(aa - (ZIGZAG.a + ZIGZAG.swing * tri)) < ZIGZAG.half) return 'ringB'
    }
    return 'skin'
  }
  return 'skin'
}

function paint(parts: Part[], min: V3, dims: V3, pal: RanaVariant, torso: ReturnType<typeof torsoFrame>, F: PaintFace, spots: DartSpot[]): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        let best = VOX * 3
        let part: Part | null = null
        let bestTorso = Infinity
        let torsoPart: Part | null = null
        for (const q of parts) {
          const isTorso = pal === 'D' && TORSO_PARTS.has(q.name)
          if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > (isTorso ? best + DART.limbEdge : best)) continue
          const d = q.dist(...p)
          if (isTorso && d < bestTorso) {
            bestTorso = d
            torsoPart = q
          }
          if (d < best) {
            best = d
            part = q
          }
        }
        if (!part) continue
        // D: the arms and thighs are only ultramarine where they stand out of the torso (buried in its flank, they'd
        // darken the whole lower body)
        if (torsoPart && part !== torsoPart && ROOTED.test(part.name) && bestTorso < best + DART.limbEdge) part = torsoPart
        part.info(...p, info)
        const jit = (hash(i, j, k, 1) - 0.5) * TILE_H
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(part, info, jit, p, pal, torso, F, spots))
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
/** root · body (about the hips) · belly (the flanks' swell) · head · jaw · throat (the floor of the mouth) · two eyes
 * (they sink to swallow) · upper and lower arm bones · thigh, shank and foot per hind leg */
export const BONES = [
  'root',
  'body',
  'belly',
  'head',
  'jaw',
  'throat',
  'eyeL',
  'eyeR',
  'armL',
  'armR',
  'forearmL',
  'forearmR',
  'thighL',
  'thighR',
  'shankL',
  'shankR',
  'footL',
  'footR',
] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 1, 3, 4, 3, 3, 1, 1, 8, 9, 1, 1, 12, 13, 14, 15]
export const BODY_BONE = 1
export const BELLY_BONE = 2
export const HEAD_BONE = 3
export const JAW_BONE = 4
export const THROAT_BONE = 5
export const EYE_BONES = [6, 7] as const
/** per leg (FL, FR, BL, BR): its bones for the upper, lower and foot segments (the arms have no foot bone) */
const LEG_BONES: [number, number, number][] = [
  [8, 10, 10],
  [9, 11, 11],
  [12, 14, 16],
  [13, 15, 17],
]

/** skinning groups: 0 torso, 1 head, 2–3 the eye turrets, 4–7 the legs */
const GROUPS = 8
const SKIN_TAU = 0.03
/** within a leg, how sharply the skin goes to the nearest segment */
const SEG_TAU = 0.012

// ── face ────────────────────────────────────────────────────────────────────
/** the nostrils: two small ink dots near the snout's tip (head-local direction from the snout's centre, z per side),
 * each a hair sunk in; the dot's width term (see tileMaterial's `line`: its radius is about −w) */
const NOSTRIL = { at: [0.7, 0.62, 0.28] as V3, dot: -0.0085, sink: 0.0035, r: 0.009 }
/** the tympanum's shallow dish: how deep its middle sits */
const TYMP_DEPTH = 0.0045
/** samples along the mouth line, and its ink width (see tileMaterial's `line`: more negative = wider) */
const MOUTH_STEPS = 80
const MOUTH_LINE = -0.0042
/**
 * The lower jaw: under the mouth's plane, in front of its back face (a plane through the hinge's axis, `back` rad from
 * straight ahead: a little past straight down, the tortuga's) and above a floor `depth` under the plane (so the chest
 * under the head stays on the body), cut off with a `fillet` along the mouth (the closed mouth's groove; none on the back
 * face nor the floor, where the two solids meet flush). The hinge sits `below` the plane.
 */
const JAW = { back: 1.68, depth: 0.12, fillet: 0.006, below: 0.012 }
/**
 * The jaw's weight, one field both meshes share (so the seams at the back face and the floor never open): in the jaw,
 * all of it `bend` in front of the back face or `full` under the plane, none at the corner; behind the back face and
 * under the floor, fading out over `back` and `floor` (the throat stretches as the mouth opens).
 */
const JAW_W = { bend: 0.05, full: 0.035, back: 0.12, floor: 0.1 }
/** the throat bone's share of the jaw's: the floor of the mouth, deep under the plane, between the chin and the chest */
const GULAR = { under: [0.03, 0.075] as [number, number], front: [-0.14, -0.02] as [number, number], chin: [0.1, 0.18] as [number, number] }
/** ink values: the mouth's inside, and deeper in (toward the hinge) */
const MOUTH_INSIDE = -0.5
const MOUTH_DEEP = -1.5
/** The face's ink: the mouth line and the nostrils (plum), the mouth's inside (pink), darker toward the back. */
export const MOUTH_INK: Ink = [
  { below: 0.0028, color: [0x4a, 0x12, 0x2c] },
  { below: -0.3, color: [0xd8, 0x62, 0x84] },
  { below: -1.2, color: [0x9a, 0x2c, 0x52] },
]

/** Eyes, nostrils, tympana and the mouth, on the plain field `f`; `head` carves the face and cuts the lower jaw off,
 * `jaw` is the lower jaw alone; `inkAt`, `lineAt` colour them; `jawW`, `gular` weigh the jaw's and throat's bones. */
function face(f: Field, S: Shape, H: HeadFrame) {
  const E = S.eye
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const p = H.hat(side3(E.c, side))
    const n = norm(H.hdir(norm(side3(E.dir, side))))
    return { p, n, up: [0, 1, 0], fwd: H.hdir([1, 0, 0]) }
  })
  const cut = EYE_CUT * E.scale
  const turretR = EYE_RIM * E.scale * TURRET_R

  // the nostrils: two ink dots, a hair sunk in
  const snoutC = H.hat(S.head.snout.c)
  const nostrils = [1, -1].map((side) => {
    const { p, n } = hitSurface(f, snoutC, H.hdir(norm(side3(NOSTRIL.at, side))))
    return { p, n }
  })

  // the tympana: a shallow dish behind each eye
  const tymp = [1, -1].map((side) => {
    const from = H.hat([S.tymp.x, S.tymp.y, 0])
    const { p, n } = hitSurface(f, from, H.hdir(norm([-0.1, 0.15, side])))
    const R = (S.tymp.r * S.tymp.r) / (2 * TYMP_DEPTH)
    return { c: p, n, r: S.tymp.r, sphere: add(p, n, R - TYMP_DEPTH), R }
  })

  // the mouth's plane (head-local), and the line where it meets the head: along each side from the corner, and round
  // the snout's front
  const M = S.mouth
  const slitY = (x: number, z = 0) => M.y0 + M.slope * x + M.smile * z * z
  const hinge: V3 = [M.hinge, slitY(M.hinge) - JAW.below, 0]
  /** where the mouth's surface meets the head, going out from head-local (x0, z0) along (dx, dz) */
  const onMouth = (x0: number, z0: number, dx: number, dz: number): V3 => {
    const at = (r: number) => f(...H.hat([x0 + dx * r, slitY(x0 + dx * r, z0 + dz * r), z0 + dz * r]))
    let lo = 0
    let hi = 0.6
    for (let r = 0; r < 0.6; r += 0.004)
      if (at(r) > 0) {
        hi = r
        lo = Math.max(0, r - 0.004)
        break
      }
    for (let i = 0; i < 24; i++) {
      const m = (lo + hi) / 2
      if (at(m) > 0) hi = m
      else lo = m
    }
    const r = (lo + hi) / 2
    return H.hat([x0 + dx * r, slitY(x0 + dx * r, z0 + dz * r), z0 + dz * r])
  }
  const frontX = 0.06
  const rough: V3[] = []
  const sideRun = (side: number) => {
    const out: V3[] = []
    const steps = 14
    for (let i = 0; i <= steps; i++) {
      const x = M.hinge + 0.004 + (frontX - M.hinge - 0.004) * (i / steps)
      out.push(onMouth(x, 0, 0, side))
    }
    return out
  }
  rough.push(...sideRun(1))
  for (let j = 1; j < 20; j++) {
    const th = (Math.PI / 2) * (1 - (2 * j) / 20)
    rough.push(onMouth(frontX, 0, Math.cos(th), Math.sin(th)))
  }
  rough.push(...sideRun(-1).reverse())
  const cum = [0]
  for (let i = 1; i < rough.length; i++) cum.push(cum[i - 1]! + len(sub(rough[i]!, rough[i - 1]!)))
  const total = cum[cum.length - 1]!
  let line: V3[] = []
  for (let i = 0, j = 0; i <= MOUTH_STEPS; i++) {
    const s = (i / MOUTH_STEPS) * total
    while (j < rough.length - 2 && cum[j + 1]! < s) j++
    const k = (s - cum[j]!) / (cum[j + 1]! - cum[j]! || 1)
    line.push(add(mul(rough[j]!, 1 - k), rough[j + 1]!, k))
  }
  const snap = (p: V3): V3 => {
    let q = p
    for (let it = 0; it < 6; it++) q = add(q, gradient(f, ...q), -f(...q))
    return q
  }
  for (let pass = 0; pass < 4; pass++) line = line.map((p, i) => (i === 0 || i === line.length - 1 ? p : snap(add(mul(p, 0.5), add(line[i - 1]!, line[i + 1]!), 0.25))))
  const normals = line.map((p) => gradient(f, ...p))
  const mouthC: V3 = mul(
    line.reduce((a, q) => add(a, q), [0, 0, 0] as V3),
    1 / line.length,
  )
  const mouthR = Math.max(...line.map((q) => len(sub(q, mouthC)))) + 0.06
  const headC = H.hat([0, 0, 0])

  // the jaw's region: under the plane, in front of the back face, above the floor
  const backN: [number, number] = [Math.sin(JAW.back), Math.cos(JAW.back)]
  /** head-local: how far under the plane, in front of the back face and above the floor */
  const depths = (p: V3): [number, number, number] => {
    const l = H.hlocal(p)
    const under = slitY(l[0], l[2]) - l[1]
    const front = (l[0] - hinge[0]) * backN[0] + (l[1] - hinge[1]) * backN[1]
    return [under, front, JAW.depth - under]
  }
  const nearHead = (p: V3) => len(sub(p, headC)) < 0.45
  /** < 0 inside the lower jaw */
  const jawRegion = (p: V3) => {
    const [u, fr, fl] = depths(p)
    return Math.max(-u, -fr, -fl)
  }
  /** the fillet: along the plane only (none where the back face or the floor is the nearer boundary) */
  const filletAt = (p: V3) => {
    const [u, fr, fl] = depths(p)
    return JAW.fillet * smooth(-0.004, 0.004, Math.min(fr, fl) - u)
  }

  const eyeCut = (x: number, y: number, z: number, d: number) => {
    for (const e of eyes) {
      const v: V3 = [x - e.p[0], y - e.p[1], z - e.p[2]]
      const r = len(v)
      if (r > turretR * 1.6) continue
      // the dome's cap in front of the eye's rim, cut away (the eye's lens sits there)
      d = -smin(-d, Math.max(cut - dot(v, e.n), r - turretR * 1.45), 0.004)
    }
    return d
  }
  /** the face carved into a field, the jaw still on */
  const whole =
    (base: Field): Field =>
    (x, y, z) => {
      let d = base(x, y, z)
      const p: V3 = [x, y, z]
      if (!nearHead(p)) return d
      d = eyeCut(x, y, z, d)
      for (const t of tymp) if (len(sub(p, t.c)) < t.r * 1.6) d = -smin(-d, len(sub(p, t.sphere)) - t.R, 0.008)
      for (const n of nostrils) if (len(sub(p, n.p)) < 0.03) d = -smin(-d, len(sub(p, add(n.p, n.n, NOSTRIL.r - NOSTRIL.sink))) - NOSTRIL.r, 0.004)
      return d
    }
  /** the head and body: the face carved, the lower jaw cut away (its cut face is the palate) */
  const head = (base: Field): Field => {
    const w = whole(base)
    return (x, y, z) => {
      const d = w(x, y, z)
      const p: V3 = [x, y, z]
      if (!nearHead(p)) return d
      return -smin(-d, jawRegion(p), filletAt(p))
    }
  }
  /** the lower jaw alone */
  const jaw = (base: Field): Field => {
    const w = whole(base)
    return (x, y, z) => {
      const p: V3 = [x, y, z]
      if (!nearHead(p)) return 1
      return -smin(-w(x, y, z), -jawRegion(p), filletAt(p))
    }
  }
  const wholeF = whole(f)
  /** the mouth's inside, on the cut faces along the plane: pink, darker toward the hinge */
  const inkAt = (p: V3) => {
    if (!nearHead(p)) return 1
    const [u, fr] = depths(p)
    if (Math.abs(u) > 0.01 || wholeF(...p) > -0.0028) return 1
    return fr < 0.06 ? MOUTH_DEEP : MOUTH_INSIDE
  }
  /** a clean line round the mouth, fading out at the corners */
  const lineTaper = (t: number) => MOUTH_LINE + 0.0045 * smooth(0.9, 1, Math.abs(t - 0.5) * 2)
  /** The ink line at p (see tileMaterial's `line`): near a nostril its dot, else the mouth's line. */
  const lineAt = (p: V3): [number, number, number, number] => {
    for (const n of nostrils) {
      const off = sub(n.p, p)
      if (len(off) < 0.03) {
        const t = tangent(off, n.n)
        return [t[0], t[1], t[2], NOSTRIL.dot]
      }
    }
    if (len(sub(p, mouthC)) > mouthR) return [0.1, 0, 0, 0]
    let best: [number, number, number, number] = [0.1, 0, 0, 0]
    let bd = Infinity
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i]!
      const ab = sub(line[i + 1]!, a)
      const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
      const off = sub(add(a, ab, k), p)
      const d = dot(off, off)
      if (d >= bd) continue
      bd = d
      const n = norm(add(mul(normals[i]!, 1 - k), normals[i + 1]!, k))
      const t = tangent(off, n)
      best = [t[0], t[1], t[2], lineTaper((i + k) / (line.length - 1))]
    }
    return best
  }
  /** The jaw bone's share at p (both meshes: see JAW_W). */
  const jawW = (p: V3, onJaw: boolean) => {
    if (!nearHead(p)) return 0
    const [u, fr, fl] = depths(p)
    // (the jaw's floor is on the plane: its vertices sit a hair either side of it, and all of them go with the jaw)
    if (onJaw) return Math.max(smooth(0, JAW_W.bend, fr), smooth(0, JAW_W.full, u))
    if (u <= 0) return 0
    // the body's vertices a hair under the plane in front of the back face are the palate's: none
    return smooth(0, JAW_W.full, u) * smooth(-JAW_W.back, 0, fr) * smooth(-JAW_W.floor, 0, fl) * (1 - smooth(0.004, 0.012, Math.min(fr, fl)))
  }
  /** the throat bone's share of the jaw's (see GULAR) */
  const gular = (p: V3) => {
    if (!nearHead(p)) return 0
    const [u, fr] = depths(p)
    const lx = H.hlocal(p)[0]
    return smooth(GULAR.under[0], GULAR.under[1], u) * smooth(GULAR.front[0], GULAR.front[1], fr) * (1 - smooth(GULAR.chin[0], GULAR.chin[1], lx))
  }
  /** near the mouth, a nostril or a tympanum: the tiles keep to the plane of the uncarved surface */
  const nearFeature = (p: V3) => {
    for (const n of nostrils) if (len(sub(p, n.p)) < 0.025) return true
    for (const t of tymp) if (len(sub(p, t.c)) < t.r + 0.015) return true
    if (len(sub(p, mouthC)) > mouthR) return false
    return line.some((q) => len(sub(p, q)) < 0.03)
  }
  /** vertices to pin when simplifying: the lips and the cut faces near the plane, and the seams at the back face and
   * the floor (both meshes must keep them the same) */
  const pin = (p: V3) => {
    if (!nearHead(p)) return false
    const [u, fr, fl] = depths(p)
    for (const n of nostrils) if (len(sub(p, n.p)) < 0.02) return true
    // only where the cuts meet the skin: the flat cut faces inside thin freely
    if (Math.abs(wholeF(...p)) > 0.012) return false
    if (Math.abs(u) < 0.014 && fr > -0.02) return true
    if (u > -0.004 && Math.abs(fr) < 0.013 && fl > -0.02) return true
    if (u > -0.004 && Math.abs(fl) < 0.013 && fr > -0.02) return true
    return false
  }
  /** on the outer skin where the lower jaw's back face or floor meets the body (flush, no groove), the uncut face's
   * normal, so both meshes shade the same across the seam; null elsewhere */
  const seamNormal = (p: V3): V3 | null => {
    if (!nearHead(p)) return null
    const [u, fr, fl] = depths(p)
    if (u < -0.01 || Math.abs(Math.min(fr, fl)) > 0.02 || Math.min(fr, fl) > u) return null
    if (Math.abs(wholeF(...p)) > 0.004) return null
    return gradient(wholeF, ...p)
  }
  const paintFace: PaintFace = {
    under: (p) => {
      const l = H.hlocal(p)
      return slitY(l[0], l[2]) - l[1]
    },
    inJaw: (p) => nearHead(p) && jawRegion(p) < 0,
    tymp: tymp.map((t) => ({ c: t.c, r: t.r })),
  }
  // the snout's front (on the mouth's plane), the tongue's root on the floor behind the front lips, and where the fly
  // hovers in front of the mouth
  const front = H.hlocal(hitSurface(f, H.hat([0, slitY(0), 0]), H.hdir(norm([1, M.slope, 0]))).p)[0]
  const rootX = front - 0.075
  const planeN = norm(H.hdir([-M.slope, 1, 0]))
  const tongue = {
    root: add(H.hat([rootX, slitY(rootX), 0]), planeN, 0.004),
    back: norm(H.hdir([-1, -M.slope, 0])),
    up: planeN,
    len: Math.min(0.13, rootX - hinge[0] - 0.04),
  }
  // the vocal sac grows from the throat's surface under the head, down and forward
  const sacAt = hitSurface(f, H.hat([-0.02, -0.06, 0]), H.hdir(norm([0.35, -1, 0])))
  const fly = H.hat([front + 0.3, slitY(front) + 0.03, 0])
  return { eyes, nostrils, head, jaw, inkAt, lineAt, jawW, gular, nearFeature, pin, seamNormal, paintFace, hinge: H.hat(hinge), tongue, sac: { c: sacAt.p, n: sacAt.n }, fly, mouth: line }
}
type Face = ReturnType<typeof face>

/**
 * D's spots, a seeded scatter placed on whichever shape carries the palette, relative to its parts: over the torso
 * (drawn round its axis: bigger on the back, smaller down the flanks), the head (clear of the eyes, the nostrils, the
 * tympana and the lips) and a few on each thigh. Each keeps a gap to the others, stays on its own group of parts, and
 * lies off the tile planes' seams (every sample over it faces the same plane, by a margin), so none tears.
 */
const DART_SPOTS = {
  /** radii: the back's range, the flanks', the head's range, the thighs' (never under 0.05: 2×2 tiles; under ~0.06 the
   * brick grid clips them into crosses) */
  back: [0.066, 0.084] as [number, number],
  side: 0.061,
  head: [0.056, 0.062] as [number, number],
  thigh: 0.058,
  /** the clear gap between two spots, and the most on one thigh */
  gap: 0.03,
  thighMax: 3,
  /** the seam test: the facing plane's lead over the next, at the spot's middle and over its rim */
  lead: [0.12, 0.05] as [number, number],
}

function dartSpots(S: Shape, H: HeadFrame, f: Field, parts: Part[], F: Face): DartSpot[] {
  const groupAt = (p: V3) => {
    let best = Infinity
    let name = ''
    for (const q of parts) {
      if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > best) continue
      const d = q.dist(...p)
      if (d < best) {
        best = d
        name = q.name
      }
    }
    return spotGroup(name)
  }
  /** the tile plane a normal faces (0 x, 1 y, 2 z) and its lead over the next */
  const planeOf = (n: V3) => {
    const a = n.map(Math.abs)
    const i = a.indexOf(Math.max(...a))
    const [m0, m1] = [...a].sort((x, y) => y - x) as [number, number]
    return { i, lead: m0 - m1 }
  }
  const snap = (p: V3): V3 => {
    let q = p
    for (let it = 0; it < 5; it++) q = add(q, gradient(f, ...q), -f(...q))
    return q
  }
  const eyeClear = EYE_RIM * S.eye.scale * 1.7
  const out: DartSpot[] = []
  const perThigh = new Map<string, number>()
  const place = (c: V3, r: number, group: string) => {
    if (group.startsWith('thigh') && (perThigh.get(group) ?? 0) >= DART_SPOTS.thighMax) return
    for (const q of out) if (len(sub(c, q.c)) < r + q.r + DART_SPOTS.gap) return
    for (const e of F.eyes) if (len(sub(c, e.p)) < eyeClear + r) return
    for (const n of F.nostrils) if (len(sub(c, n.p)) < r + 0.03) return
    for (const t of F.paintFace.tymp) if (len(sub(c, t.c)) < t.r + r + 0.01) return
    // none on the lips or the jaw
    if (F.paintFace.inJaw(c) || (group === 'head' && -F.paintFace.under(c) < r + 0.025)) return
    if (groupAt(c) !== group) return
    const n = gradient(f, ...c)
    const pl = planeOf(n)
    if (pl.lead < DART_SPOTS.lead[0]) return
    const t1 = norm(cross(n, Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]))
    const t2 = cross(n, t1)
    for (let k = 0; k < 8; k++) {
      const th = (k / 8) * Math.PI * 2
      const q = snap(add(add(c, t1, Math.cos(th) * r * 0.9), t2, Math.sin(th) * r * 0.9))
      if (groupAt(q) !== group) return
      const pq = planeOf(gradient(f, ...q))
      if (pq.i !== pl.i || pq.lead < DART_SPOTS.lead[1]) return
    }
    out.push({ c, r, group })
    if (group.startsWith('thigh')) perThigh.set(group, (perThigh.get(group) ?? 0) + 1)
  }
  const cands: DartSpot[] = []
  // the torso: round its axis (as torsoFrame), from the rump's back to the chest's front
  const O = S.rump.c
  const A = norm(sub(S.chest.c, S.rump.c))
  const U = norm(tangent([0, 1, 0], A))
  const Z = cross(A, U)
  const s0 = -S.rump.r[0] * 0.75
  const s1 = len(sub(S.chest.c, S.rump.c)) + S.chest.r[0] * 0.6
  for (let i = 0; i < 700; i++) {
    const s = s0 + (s1 - s0) * hash(i, 1, 0, 31)
    const a = (hash(i, 2, 0, 31) * 2 - 1) * 1.8
    const from = add(O, A, s)
    if (f(...from) > -0.02) continue
    const { p } = hitSurface(f, from, add(mul(U, Math.cos(a)), Z, Math.sin(a)), 0.6)
    const back = 1 - smooth(0.35, 1.35, Math.abs(a))
    const big = DART_SPOTS.back[0] + (DART_SPOTS.back[1] - DART_SPOTS.back[0]) * hash(i, 3, 0, 31)
    cands.push({ c: p, r: DART_SPOTS.side + (big - DART_SPOTS.side) * back, group: 'torso' })
  }
  // the head: over its top and sides
  const hc = H.hat([0.02, 0, 0])
  for (let i = 0; i < 260; i++) {
    const th = hash(i, 1, 1, 37) * Math.PI * 2
    const el = Math.asin(0.1 + 0.9 * hash(i, 2, 1, 37))
    const { p } = hitSurface(f, hc, H.hdir([Math.cos(el) * Math.cos(th), Math.sin(el), Math.cos(el) * Math.sin(th)]), 0.6)
    cands.push({ c: p, r: DART_SPOTS.head[0] + (DART_SPOTS.head[1] - DART_SPOTS.head[0]) * hash(i, 3, 1, 37), group: 'head' })
  }
  // the thighs: along the middle of each, over its top and outside
  for (const k of ['BL', 'BR'] as const) {
    const side = legSide(k)
    const L = S.leg
    const hip = side3(L.hip, side)
    const knee = side3(L.knee, side)
    const d = norm(sub(knee, hip))
    const up = norm(tangent([0, 1, 0], d))
    const outward = mul(norm(cross(d, up)), dot(cross(d, up), [0, 0, side]) > 0 ? 1 : -1)
    for (let i = 0; i < 80; i++) {
      const t = 0.3 + 0.5 * hash(i, 1, 2, 41 + side)
      const a = -0.3 + 1.6 * hash(i, 2, 2, 41 + side)
      const from = add(hip, sub(knee, hip), t)
      const { p } = hitSurface(f, from, add(mul(up, Math.cos(a)), outward, Math.sin(a)), 0.4)
      cands.push({ c: p, r: DART_SPOTS.thigh, group: `thigh${k}` })
    }
  }
  // the biggest first (the back's), then down the flanks, the head and the legs
  cands.sort((x, y) => y.r - x.r)
  for (const c of cands) place(c.c, c.r, c.group)
  return out
}

// ── skin ────────────────────────────────────────────────────────────────────
/** Bone weights (all 18) for a rest-pose point; `onJaw` for the lower jaw's vertices (see JAW_W). */
function skinner(core: Part[], legs: Leg[], F: Face, S: Shape) {
  const d = new Float64Array(GROUPS)
  const e = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const groupOf = (name: string) => (TORSO_PARTS.has(name) ? 0 : name === 'turretL' ? 2 : name === 'turretR' ? 3 : 1)
  const bellyC = S.waist.c
  return (p: V3, onJaw = false): Float64Array => {
    d.fill(Infinity)
    for (const q of core) {
      const g = groupOf(q.name)
      if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
    }
    // each leg's distance, and which of its parts is nearest (for its bones)
    const segD: number[][] = legs.map((l) => {
      const out = [Infinity, Infinity, Infinity]
      if (Math.hypot(p[0] - l.bc[0], p[1] - l.bc[1], p[2] - l.bc[2]) - l.br > 0.2) return out
      l.parts.forEach((q, i) => {
        const s = l.seg[i]!
        out[s] = Math.min(out[s]!, q.dist(...p))
      })
      return out
    })
    segD.forEach((sd, i) => (d[4 + i] = Math.min(...sd)))
    // only the nearest leg counts (no webs between them)
    let leg = 4
    for (let g = 5; g < 8; g++) if (d[g]! < d[leg]!) leg = g
    for (let g = 4; g < 8; g++) if (g !== leg) d[g] = Infinity
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    w.fill(0)
    // the torso: the flanks of the waist swell with the belly bone
    const tw = e[0]! / sum
    const flank = Math.exp(-(((p[0] - bellyC[0]) / 0.2) ** 2)) * smooth(0.04, 0.14, Math.abs(p[2])) * smooth(0.06, 0.16, p[1])
    w[BODY_BONE] = tw * (1 - 0.85 * flank)
    w[BELLY_BONE] = tw * 0.85 * flank
    w[HEAD_BONE] = e[1]! / sum
    w[EYE_BONES[0]] = e[2]! / sum
    w[EYE_BONES[1]] = e[3]! / sum
    const li = leg - 4
    const lw = e[leg]! / sum
    if (lw > 0) {
      const sd = segD[li]!
      const sm = Math.min(...sd)
      const se = sd.map((x) => Math.exp(-(x - sm) / SEG_TAU))
      const ss = se.reduce((a, b) => a + b, 0)
      se.forEach((x, s) => {
        const bi = LEG_BONES[li]![s]!
        w[bi] = w[bi]! + (lw * x) / ss
      })
    }
    // the lower jaw's share of the head and torso, and the throat's of the jaw's
    const J = F.jawW(p, onJaw)
    if (J > 0) {
      w[JAW_BONE] = (w[HEAD_BONE]! + w[BODY_BONE]!) * J
      w[HEAD_BONE] = w[HEAD_BONE]! * (1 - J)
      w[BODY_BONE] = w[BODY_BONE]! * (1 - J)
      const g = F.gular(p)
      w[THROAT_BONE] = w[JAW_BONE]! * g
      w[JAW_BONE] = w[JAW_BONE]! * (1 - g)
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

// ── flaps ───────────────────────────────────────────────────────────────────
/** the share of sampled flaps kept, per bone (BONES order): a sparse fringe along the back, the haunches and the arms'
 * outline; none on the head, jaw, eyes, feet or hands */
const FLAP_KEEP = [0, 0.2, 0.16, 0, 0, 0, 0, 0, 0.25, 0.25, 0.18, 0.18, 0.22, 0.22, 0.16, 0.16, 0, 0]
/** a flap rides one bone rigidly: only where that bone holds this much of the skin */
const FLAP_SOLE = 0.95
const FLAP_REGIONS = new Set<Region>(['skin', 'flank', 'bar', 'spot', 'spotRing', 'ridge', 'ringA', 'ringB', 'mid', 'limb'])

function bodyFlaps(body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, pal: RanaVariant, avoid: { p: V3; r: number }[]): Flap[][] {
  const toward = norm([-1, -0.25, 0])
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (avoid.some((a) => len(sub(p, a.p)) < a.r)) return null
      // none on the hands and feet (low), nor the underside
      if (p[1] < 0.08) return null
      const r = regionAt(tiles, p)
      // (D's black spots would stand off its outline as thorns)
      if (!FLAP_REGIONS.has(r) || (pal === 'D' && r === 'spot')) return null
      const w = weights(p)
      const b = dominant(w)
      if (w[b]! < FLAP_SOLE) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? PALETTES[pal].colors[r] : null
    },
    (p) => (p[1] < 0.3 && Math.abs(p[2]) > 0.18 ? [0, -1, 0] : toward),
    19,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    if (f.n[1] < -0.35) continue
    const b = dominant(weights(f.p))
    if (f.n[1] > 0.6) {
      // the top of the back: small and nearly flat, so the outline stays smooth
      f.scale *= 0.7
      f.lift *= 0.5
    }
    out[b]!.push(f)
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Rana {
  /** the whole body but the lower jaw, skinned to BONES; it carries `ink` (the mouth's inside), `inkLine` (the mouth
   * line and the nostrils) and `planeBias` for tileMaterial */
  body: THREE.BufferGeometry
  /** the lower jaw, a solid of its own, skinned the same way (see JAW_W) */
  jaw: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  /** silhouette flaps per bone */
  flaps: Flap[][]
  /** each bone's pivot, rest pose */
  pivots: V3[]
  /** the tongue (the stage's piece): its root on the floor of the mouth behind the front lips, the way it lies (back
   * along the floor), the floor's up and its length at rest (rest pose; it rides the jaw) */
  tongue: { root: V3; back: V3; up: V3; len: number }
  /** the vocal sac: where it grows from the throat (rest pose, on the head) and which way */
  sac: { c: V3; n: V3 }
  /** where the eat clip's fly hovers (rest pose) */
  fly: V3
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

/** round the mouth, the nostrils and the tympana the tiles keep to the plane the uncarved surface faces most */
const FEATURE_BIAS = 0.5
/** on the fillets where the legs grow out of the body, the tiles keep to the plane the body without them faces */
const ROOT_BIAS = 0.45
const ROOT_FADE: [number, number] = [0.02, 0.05]
/** the feet and hands (low) keep to the ground plane's tiles */
const FOOT_Y = 0.045
const FOOT_BIAS = 0.35

/** The paper's attributes on a mesh (ink, the ink line, the planes' bias); returns the vertices to pin. */
function paperAttributes(geo: THREE.BufferGeometry, F: Face, plain: Field, noLegs: Field, weights: (p: V3) => Float64Array): Uint8Array {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const bias = new Float32Array(pos.count * 3)
  const lock = new Uint8Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    ink[i] = F.inkAt(p)
    inkLine.set(F.lineAt(p), i * 4)
    const w = weights(p)
    let legW = 0
    for (let j = 8; j < 18; j++) legW += w[j]!
    if (legW > 0.01) {
      const d = noLegs(...p)
      if (d < ROOT_FADE[1]) {
        const n = gradient(noLegs, ...p).map(Math.abs)
        bias[i * 3 + n.indexOf(Math.max(...n))]! += ROOT_BIAS * (1 - smooth(ROOT_FADE[0], ROOT_FADE[1], d))
      }
    }
    if (F.nearFeature(p)) {
      const n = gradient(plain, ...p).map(Math.abs)
      const m = Math.max(...n)
      bias[i * 3 + n.indexOf(m)]! += FEATURE_BIAS * smooth(0.62, 0.8, m)
    }
    if (legW > 0.5 && p[1] < FOOT_Y) bias[i * 3 + 1]! += FOOT_BIAS
    lock[i] = F.pin(p) ? 1 : 0
  }
  // the seams between the two meshes shade as one surface
  const nrm = geo.attributes.normal as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const n = F.seamNormal([pos.getX(i), pos.getY(i), pos.getZ(i)])
    if (n) nrm.setXYZ(i, n[0], n[1], n[2])
  }
  geo.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  geo.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  geo.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  return lock
}

/** `variant` the shape, `palette` the colours; `simplify`: null keeps the mesher's full grid (?mesh=full). */
export function buildRana(variant: RanaVariant, palette: RanaVariant, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null = null): Rana {
  const S = SHAPES[variant]
  const H = headFrame(S)
  const core = coreParts(S, H)
  const legs = LEGS.map((k) => legOf(S, k))
  const parts = [...core, ...legs.flatMap((l) => l.parts)]
  const plain = assemble(core, legs)
  const noLegs = assemble(core, [])
  const F = face(plain, S, H)
  const b = bounds(parts, 0.03)
  const body0 = surfaceNets(F.head(plain), b.min, b.max, MESH_H)
  const weights = skinner(core, legs, F, S)
  const lock = paperAttributes(body0, F, plain, noLegs, weights)
  addSkin(body0, (p) => weights(p, false))
  // the lower jaw, on the body's own grid (closed, the two meet flush along the back face and the floor)
  const hc = H.hat([0, 0, 0])
  const reach = 0.36
  const jmin = [0, 1, 2].map((a) => b.min[a]! + Math.floor((Math.max(b.min[a]!, hc[a]! - reach) - b.min[a]!) / MESH_H) * MESH_H) as V3
  const jmax = [0, 1, 2].map((a) => Math.min(b.max[a]!, hc[a]! + reach)) as V3
  const jaw0 = surfaceNets(F.jaw(plain), jmin, jmax, MESH_H)
  const jlock = paperAttributes(jaw0, F, plain, noLegs, weights)
  addSkin(jaw0, (p) => weights(p, true))
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const spots = palette === 'D' ? dartSpots(S, H, plain, parts, F) : []
  const tiles = paint(parts, b.min, dims, palette, torsoFrame(S), F.paintFace, spots)
  const avoid = [...F.eyes.map((e) => ({ p: e.p, r: 0.13 * S.eye.scale })), { p: H.hat([0.05, 0, 0]), r: 0.3 }]
  const flaps = bodyFlaps(body0, tiles, flapSettings, (p) => weights(p, false), palette, avoid)
  const body = simplify ? simplifyMesh(body0, simplify, lock) : body0
  const jaw = simplify ? simplifyMesh(jaw0, simplify, jlock) : jaw0
  const L = S.leg
  const pivots: V3[] = [
    [0, 0, 0],
    [L.hip[0], L.hip[1], 0],
    S.waist.c,
    H.hat([-0.2, -0.04, 0]),
    F.hinge,
    H.hat([0.0, -0.1, 0]),
    F.eyes[0]!.p,
    F.eyes[1]!.p,
    S.arm.pts[0]!,
    side3(S.arm.pts[0]!, -1),
    S.arm.pts[1]!,
    side3(S.arm.pts[1]!, -1),
    L.hip,
    side3(L.hip, -1),
    L.knee,
    side3(L.knee, -1),
    L.ankle,
    side3(L.ankle, -1),
  ]
  return { body, jaw, tiles, eyes: F.eyes, flaps, pivots, tongue: F.tongue, sac: F.sac, fly: F.fly }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface RanaPose {
  /** the root's travel over the ground (model units) and heading (rad about y) */
  x: number
  y: number
  yaw: number
  /** the body's pitch about the hips (rad, + = nose up) and the flanks' swell (0 at rest) */
  pitch: number
  breath: number
  /** head turn (+ = toward its left) and nod (+ = up) */
  headYaw: number
  nod: number
  /** the jaw's opening (rad), the throat's drop (model units), the vocal sac's inflation (0 … 1) */
  jaw: number
  throat: number
  sac: number
  /** the eyes pulled down into the head (0 … 1, to swallow) and turned (rad, + = toward the front) */
  eyeSink: number
  eyeTurn: number
  /** per arm (L, R): the upper arm's swing (+ = forward) and the forearm's (+ = forward) */
  arm: [number, number]
  forearm: [number, number]
  /** per hind leg (L, R): each segment's turn about the frog's side axis (+ = its far end forward/up) */
  thigh: [number, number]
  shank: [number, number]
  foot: [number, number]
  /** the hind legs rolled out to the sides about the body's axis (rad; the hop's fold) */
  legRoll: number
  /** the tongue: 0 lying on the floor of the mouth … 1 out at the fly */
  tongue: number
}

/** The sitting rest pose for screenshots. */
export const FROZEN: RanaPose = {
  x: 0,
  y: 0,
  yaw: 0,
  pitch: 0,
  breath: 0,
  headYaw: 0,
  nod: 0,
  jaw: 0,
  throat: 0,
  sac: 0,
  eyeSink: 0,
  eyeTurn: 0,
  arm: [0, 0],
  forearm: [0, 0],
  thigh: [0, 0],
  shank: [0, 0],
  foot: [0, 0],
  legRoll: 0,
  tongue: 0,
}

/** How much of each motion (1 = as designed) and the clip's rate: the animation panel's sliders. */
export interface RanaAmount {
  legs: number
  body: number
  head: number
  mouth: number
  throat: number
  eyes: number
  rate: number
}
export const RANA_AMOUNT: RanaAmount = { legs: 1, body: 1, head: 1, mouth: 1, throat: 1, eyes: 1, rate: 1 }

/** a value eased (smoothstep) between keys [time, value] */
const keyed = (tab: [number, number][], t: number) => {
  if (t <= tab[0]![0]) return tab[0]![1]
  for (let i = 1; i < tab.length; i++) {
    const [t1, v1] = tab[i]!
    const [t0, v0] = tab[i - 1]!
    if (t <= t1) return v0 + (v1 - v0) * smooth(t0, t1, t)
  }
  return tab[tab.length - 1]![1]
}
const pair = (v: number): [number, number] => [v, v]

/** a slow breath (s) and the throat's quick shallow pumping (Hz) */
const BREATH = 3.2
const PUMP = 3.4

/** One hop (s: crouch, launch, flight, landing on the hands, the legs folding back; then a pause) and its length. */
export const HOP = 1.35
const HOP_D = 0.34
/** the hops of one loop: forward twice, a turning hop, forward twice back, a turning hop */
const HOP_PLAN: { from: number; to: number; turn: number }[] = [
  { from: -HOP_D, to: 0, turn: 0 },
  { from: 0, to: HOP_D, turn: 0 },
  { from: HOP_D, to: HOP_D, turn: 1 },
  { from: HOP_D, to: 0, turn: 0 },
  { from: 0, to: -HOP_D, turn: 0 },
  { from: -HOP_D, to: -HOP_D, turn: 1 },
]
/** the leap's full extension (rad): the thigh swung back, the knee and ankle opened (the legs straight back) */
const LEAP = { thigh: -2.35, shank: 2.45, foot: -2.3 }

/**
 * The limbs as 2D chains in the frog's side plane, for keeping the posed feet and hands out of the ground: each chain's
 * joints from its root, and the radius at each joint. A, B and C share the A shape's (within a few percent); D, taller
 * on longer arms, has its own.
 */
const chainOf = (S: Shape) => {
  const L = S.leg
  const hip = L.hip
  const toe = add(L.meta, [S.toes.lens[3]!, 0, 0])
  const [sh, el, ...fore] = S.arm.pts as [V3, V3, ...V3[]]
  const wr = fore[fore.length - 1]!
  const tip = add(S.hand.c, [S.hand.len, 0, 0])
  return {
    hip: [hip[0], hip[1]] as [number, number],
    leg: [sub(L.knee, hip), sub(L.ankle, L.knee), sub(toe, L.ankle)].map((d) => [d[0], d[1], d[2]] as V3),
    legR: [L.shank[0], L.shank[1], S.toes.r],
    shoulder: [sh[0] - hip[0], sh[1] - hip[1]] as [number, number],
    arm: [sub(el, sh), sub(wr, el), sub(tip, wr)].map((d) => [d[0], d[1], d[2]] as V3),
    armR: [S.arm.r[1]!, S.arm.r[S.arm.r.length - 1]!, S.hand.fr],
  }
}
const CHAIN_A = chainOf(SHAPES.A)
const CHAINS: Record<RanaVariant, ReturnType<typeof chainOf>> = { A: CHAIN_A, B: CHAIN_A, C: CHAIN_A, D: chainOf(SHAPES.D) }
const rot2 = (d: V3, a: number): [number, number] => [d[0] * Math.cos(a) - d[1] * Math.sin(a), d[0] * Math.sin(a) + d[1] * Math.cos(a)]
/** How high the root must stand so that no posed joint of the chains (pitched about the hips, the legs rolled out by
 * `roll`) dips under the ground: the height its lowest joint (less its radius) sits under y = 0. */
function groundLift(CHAIN: ReturnType<typeof chainOf>, pitch: number, arm: number, forearm: number, thigh: number, shank: number, foot: number, roll: number) {
  let need = -Infinity
  // the hind leg: from the hip (the body's pivot: its pitch doesn't move it)
  let y = CHAIN.hip[1]
  let a = pitch
  const legTurn = [thigh, shank, foot]
  CHAIN.leg.forEach((d, i) => {
    a += legTurn[i]!
    const [, dy] = rot2(d, a)
    // rolled out about the body's axis: the drop shrinks, the joint rises with its sideways reach
    y += dy * Math.cos(roll) + Math.abs(d[2]) * Math.sin(Math.abs(roll))
    need = Math.max(need, CHAIN.legR[i]! - y)
  })
  // the arm: from the shoulder, pitched about the hips
  const [, sy] = rot2([CHAIN.shoulder[0], CHAIN.shoulder[1], 0], pitch)
  y = CHAIN.hip[1] + sy
  a = pitch
  const armTurn = [arm, forearm, 0]
  CHAIN.arm.forEach((d, i) => {
    a += armTurn[i]!
    y += rot2(d, a)[1]
    need = Math.max(need, CHAIN.armR[i]! - y)
  })
  return Math.max(0, need)
}

/**
 * The hop: a crouch, the hind legs kicking straight back as the body launches level, the arms reaching forward, landing
 * on the hands first (nose down), the legs folding back into the Z, then a pause. It travels (two hops forward, a turn in
 * the air, two back, a turn), and the feet stay planted between hops.
 */
export function hopPose(t: number, headYaw = 0, a: RanaAmount = RANA_AMOUNT, variant: RanaVariant = 'A'): RanaPose {
  const T = t * a.rate
  const n = Math.floor(T / HOP)
  const u = T - n * HOP
  const plan = HOP_PLAN[((n % HOP_PLAN.length) + HOP_PLAN.length) % HOP_PLAN.length]!
  const turns = HOP_PLAN.slice(0, ((n % HOP_PLAN.length) + HOP_PLAN.length) % HOP_PLAN.length).reduce((s, h) => s + h.turn, 0)
  const go = smooth(0.2, 0.64, u)
  const x = plan.from + (plan.to - plan.from) * go
  const yaw = Math.PI * (turns + plan.turn * smooth(0.24, 0.62, u))
  // the height: a flight arc, and on the way down low enough that the hands meet the ground first (the ground keeps
  // every joint above it: see groundLift, which also lifts the body as the legs push off)
  const arc = a.body * keyed([[0.2, 0], [0.28, 0.47], [0.34, 0.47], [0.46, 0.37], [0.56, 0.24], [0.64, 0.02], [0.92, 0]], u)
  const pitch = a.body * keyed([[0, 0], [0.18, -0.05], [0.26, 0.06], [0.4, -0.3], [0.56, -0.36], [0.66, -0.42], [0.94, 0]], u)
  // the thighs straighten back with the push and swing forward last; the knees and ankles open a little after them
  // and fold first on landing, so the leg comes forward short
  const ext = a.legs * keyed([[0.19, 0], [0.33, 1], [0.6, 0.94], [0.93, 0]], u)
  const extLow = a.legs * keyed([[0.21, 0], [0.36, 1], [0.6, 0.94], [0.74, 0.18], [0.93, 0]], u)
  // folding forward, the legs roll out to the sides, so the knees sweep round clear of the ground
  const roll = a.legs * 0.85 * Math.sin(Math.PI * smooth(0.6, 0.93, u)) * (u > 0.6 ? 1 : 0)
  // on the ground (no extension) the thighs undo the body's pitch, so the hind feet stay put
  const thigh = LEAP.thigh * ext - pitch * (1 - ext)
  const shank = LEAP.shank * extLow
  const foot = LEAP.foot * extLow
  const reach = a.legs * keyed([[0.12, 0], [0.19, -0.3], [0.34, 1.05], [0.54, 1.1], [0.64, 0.75], [0.94, 0]], u)
  const arm = reach - pitch
  const fore = a.legs * keyed([[0.12, 0], [0.19, 0.5], [0.34, -0.2], [0.62, 0.05], [0.8, -0.2], [0.94, 0]], u)
  const y = Math.max(arc, groundLift(CHAINS[variant], pitch, arm, fore, thigh, shank, foot, roll))
  const breath = Math.sin((2 * Math.PI * t) / BREATH)
  return {
    ...FROZEN,
    x,
    y,
    yaw,
    pitch,
    breath: 0.02 * breath,
    headYaw: headYaw * (1 - ext),
    nod: a.head * (0.28 * -pitch * smooth(0.2, 0.34, u) * (1 - smooth(0.6, 0.9, u)) + 0.02 * breath),
    arm: pair(arm),
    forearm: pair(fore),
    thigh: pair(thigh),
    shank: pair(shank),
    foot: pair(foot),
    legRoll: roll,
    throat: a.throat * 0.004 * (1 + Math.sin(2 * Math.PI * PUMP * t)) * (1 - ext),
  }
}

/** The blinks: every 3–4 s at uneven gaps with the odd double blink, over one BLINK_PERIOD (s, repeating); each closes
 * quick and opens slower. (The xolo's.) */
const BLINKS = [1.1, 4.4, 7.6, 7.92, 11.3]
const BLINK_PERIOD = 13.8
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

/** Sitting: the throat pumping fast and shallow, a slow breath, the head and eyes turning now and then. */
export function idlePose(t: number, headYaw = 0, a: RanaAmount = RANA_AMOUNT): RanaPose {
  const breath = Math.sin((2 * Math.PI * t) / BREATH)
  const looks: [number, number, number][] = [
    [0, 0, 0],
    [0.18, 0.03, 0.1],
    [0.18, 0.03, -0.06],
    [-0.14, 0.0, 0.12],
    [0, 0.05, 0],
  ]
  const hold = 2.3
  const i = Math.floor(t / hold)
  const k = smooth(0, 0.35, t - i * hold)
  const from = looks[(i + looks.length - 1) % looks.length]!
  const to = looks[i % looks.length]!
  const look = from.map((v, j) => v + (to[j]! - v) * k)
  return {
    ...FROZEN,
    breath: a.body * 0.03 * breath,
    pitch: a.body * 0.008 * breath,
    arm: pair(-a.body * 0.008 * breath),
    thigh: pair(-a.body * 0.008 * breath),
    headYaw: headYaw + a.head * look[0]!,
    nod: a.head * look[1]!,
    eyeTurn: a.eyes * look[2]!,
    throat: a.throat * 0.006 * (0.5 + 0.5 * Math.sin(2 * Math.PI * PUMP * t)),
  }
}

/** one meal (s): the fly hovering, the lean, the strike, two gulps, settling, and a new fly */
export const EAT = 5.4
/** the jaw's gape (rad) and the lean toward the fly (rad, the body's pitch) */
const EAT_JAW = 0.56
const EAT_LEAN = -0.12
/** the strike (s): the jaw open, the tongue out and back, the jaw shut */
const STRIKE = { open: [0.84, 0.96] as [number, number], out: [0.98, 1.1] as [number, number], back: [1.14, 1.34] as [number, number], shut: [1.34, 1.48] as [number, number] }
const GULPS = [1.75, 2.4]

/** The fly's part in the meal at time t: stuck on the tongue (`caught`), gone (`shown` 0) or hovering (its size). */
export function eatFly(t: number, a: RanaAmount = RANA_AMOUNT) {
  const u = (t * a.rate) % EAT
  const caught = u >= STRIKE.out[1] - 0.01 && u < STRIKE.back[1]
  const shown = u < STRIKE.back[1] - 0.04 ? 1 : smooth(4.3, 4.8, u)
  return { caught, shown }
}

/**
 * Eating a fly: it watches the paper fly hovering in front, leans toward it, the jaw drops wide and the sticky tongue
 * flips out from the front of the jaw to the fly and back with it, the mouth shuts, then it swallows by pulling its eyes
 * down into its head, twice, and settles as a new fly comes.
 */
export function eatPose(t: number, headYaw = 0, a: RanaAmount = RANA_AMOUNT): RanaPose {
  const u = (t * a.rate) % EAT
  const lean = keyed([[0.3, 0], [0.8, 1], [1.5, 1], [1.7, 0.4], [3.0, 0]], u)
  const open = smooth(STRIKE.open[0], STRIKE.open[1], u) * (1 - smooth(STRIKE.shut[0], STRIKE.shut[1], u))
  const tongue = smooth(STRIKE.out[0], STRIKE.out[1], u) * (1 - smooth(STRIKE.back[0], STRIKE.back[1], u))
  let gulp = 0
  for (const g of GULPS) {
    const x = u - g
    if (x > 0 && x < 0.5) gulp = Math.max(gulp, Math.sin((Math.PI * x) / 0.5) ** 2)
  }
  const breath = Math.sin((2 * Math.PI * t) / BREATH)
  const pitch = a.body * (EAT_LEAN * lean + 0.006 * breath)
  return {
    ...FROZEN,
    pitch,
    breath: a.body * 0.025 * breath,
    arm: pair(-pitch),
    thigh: pair(-pitch),
    headYaw: headYaw * (1 - lean),
    nod: a.head * (0.06 * lean - 0.05 * gulp),
    jaw: a.mouth * EAT_JAW * open,
    tongue: a.mouth * tongue,
    eyeSink: a.eyes * gulp,
    throat: a.throat * (0.012 * gulp + 0.004 * (1 - lean) * (0.5 + 0.5 * Math.sin(2 * Math.PI * PUMP * t))),
  }
}

/** one croak (s): two calls, each a round throat sac blown up about as big as the head, held, let go */
export const CROAK = 4.4
/** The croak: the vocal sac inflating into a round balloon under the chin and deflating, twice, the flanks pumping in as
 * it fills and the head lifting a little. */
export function croakPose(t: number, headYaw = 0, a: RanaAmount = RANA_AMOUNT): RanaPose {
  const u = (t * a.rate) % CROAK
  const sac = keyed([[0.3, 0], [0.75, 1], [1.2, 1], [1.55, 0.04], [2.2, 0], [2.65, 1], [3.1, 1], [3.45, 0.04], [4.1, 0]], u)
  // the call itself: a quick tremble while it's full
  const tremble = sac > 0.9 ? 0.03 * Math.sin(2 * Math.PI * 18 * u) : 0
  const breath = Math.sin((2 * Math.PI * t) / BREATH)
  return {
    ...FROZEN,
    breath: a.body * (-0.09 * sac + 0.02 * breath),
    pitch: a.body * 0.03 * sac,
    arm: pair(-a.body * 0.03 * sac),
    thigh: pair(-a.body * 0.03 * sac),
    headYaw,
    nod: a.head * 0.07 * sac,
    sac: a.throat * Math.max(0, sac + tremble),
  }
}

/** how far the eyes sink to swallow (model units, down into the head) */
const EYE_SINK = 0.045
const _v = new THREE.Vector3()

/** Sets the rig's bones (in BONES order) to a pose; `pivots` the model's (see Rana.pivots). */
export function applyPose(bones: THREE.Bone[], pose: RanaPose, pivots: V3[]) {
  const [root, body, belly, head, jaw, throat] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  root.position.set(pose.x, pose.y, 0)
  root.rotation.set(0, pose.yaw, 0)
  body.rotation.set(0, 0, pose.pitch)
  belly.scale.set(1, 1 + pose.breath * 0.5, 1 + pose.breath)
  head.rotation.set(0, pose.headYaw, pose.nod, 'YZX')
  jaw.rotation.set(0, 0, -pose.jaw)
  const tp = pivots[THROAT_BONE]!
  const jp = pivots[JAW_BONE]!
  throat.position.set(tp[0] - jp[0], tp[1] - jp[1] - pose.throat, tp[2] - jp[2])
  const hp = pivots[HEAD_BONE]!
  EYE_BONES.forEach((b, i) => {
    const ep = pivots[b]!
    _v.set(ep[0] - hp[0], ep[1] - hp[1] - EYE_SINK * pose.eyeSink, ep[2] - hp[2])
    bones[b]!.position.copy(_v)
    bones[b]!.rotation.set(0, (i === 0 ? 1 : -1) * pose.eyeTurn, 0)
  })
  for (let i = 0; i < 2; i++) {
    bones[8 + i]!.rotation.set(0, 0, pose.arm[i]!)
    bones[10 + i]!.rotation.set(0, 0, pose.forearm[i]!)
    // (Euler XYZ: the swing about the side axis first, then the roll out, left and right mirrored)
    bones[12 + i]!.rotation.set((i === 0 ? -1 : 1) * pose.legRoll, 0, pose.thigh[i]!)
    bones[14 + i]!.rotation.set(0, 0, pose.shank[i]!)
    bones[16 + i]!.rotation.set(0, 0, pose.foot[i]!)
  }
}
