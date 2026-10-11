// PROTOTYPE — la araña, the piñata spider (a Mexican redknee tarantula, Brachypelma hamorii; a toy; a garden orb
// weaver, Argiope aurantia), built procedurally once, standing, then posed by bones.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): the carapace (a flat round slab cut flat under its rim, so
//             the rim overhangs), the sternum and mouthparts' mass under it, the narrow waist (pedicel) and the abdomen,
//             the eye tubercle blended broadly into the carapace's front. The two front median eyes sit in sockets on
//             the tubercle (Eye specs); the six others are small dimples inked dark; the mouth is a pocket carved under
//             the carapace's front behind the chelicerae, dark by depth.
//   pieces  — everything that moves on its own is a rigid piece meshed on its own riding one bone (the alacrán's): 8 legs
//             and 2 pedipalps of 3 pieces each (femur; patella + tibia; metatarsus + tarsus), two chelicerae and their two
//             fangs (folded back under them at rest, unfolding down and forward). Each joint is a round cap about its
//             pivot shared by both pieces, so a bend never opens a gap; a leg never blends with its neighbour (no webs).
//   skin    — the body rides two bones (the cephalothorax on the root, the abdomen on its own bone, blended across the
//             waist); every piece rides its bone rigidly. The legs and palps stand on the ground by two-bone IK
//             (applyPose): a pose gives each foot a target and the femur and knee angles are solved for it.
//   regions — a 3D grid of band regions painted per part, by each part's own coordinates (bands from a leg segment's own
//             joints, the abdomen's pattern on its own length and width), so every shape takes every palette on purpose.
//   flaps   — sparse outline hairs on the legs, the abdomen and the carapace's rim (the hairy shapes A and B; none on C).
// Araña space: +x forward (the chelicerae), +y up (the ground is y = 0), +z the spider's left.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, hitSurface, smin, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** the three shapes, all kept (any of them in any palette): A the real tarantula, B a toy, C the garden orb weaver */
export type AranaShape = 'A' | 'B' | 'C'
/** the three colourings, separate from the shape (any palette on any shape) */
export type AranaPalette = 'A' | 'B' | 'C'

/** Paper tile size — the fox's paper (tiles stay the fox's size on every piñata). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell for the body (fine enough for the eye dimples) and for the rigid pieces (at least ~2.3 cells across
 * their thinnest radius, see pieceH). */
const BODY_H = 0.0075
const PIECE_H = 0.0055
/** The body's simplification (about half a body cell, the normals weighed 3, the ink 3) and the pieces'. */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.0042, weights: { normal: 3, ink: 3 } }
const PIECE_SIMPLIFY: SimplifySettings = { error: 0.0036, weights: { normal: 2.5 } }

// ── vectors ─────────────────────────────────────────────────────────────────
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
const len = (a: V3) => Math.hypot(a[0], a[1], a[2])
const norm = (a: V3): V3 => {
  const l = len(a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const lerp3 = (a: V3, b: V3, k: number): V3 => add(mul(a, 1 - k), b, k)
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const deg = (d: number) => (d * Math.PI) / 180
const UP: V3 = [0, 1, 0]

// ── shape ───────────────────────────────────────────────────────────────────
/** a leg's or palp's layout in its own vertical plane: [out from the root along its heading, height above the ground] */
type Plane2 = [number, number]

/**
 * One shape's proportions, in model units (the tarantula's measured from the photos, docs/reference/animals/arana:
 * the carapace ≈ 0.45 of the body's length, the abdomen a little bigger, leg span ≈ 2 body lengths, knees above the
 * carapace).
 */
interface Shape {
  /** the front median eyes' scale (EyeStyle.scale) */
  eye: number
  /** the carapace: centre, radii (half-length, half-height, half-width), narrowing toward the front, height falling
   * off toward the sides, the flat cut under its rim (null: a round head, no cut) */
  cara: { c: V3; r: V3; taper: number; dome: number; cutY: number | null }
  /** the sternum and coxae's mass under the carapace, and the mouthparts' base in front of it (centre, radii) */
  core: { c: V3; r: V3 }
  blob: { c: V3; r: V3 }
  /** the pedicel: a short tube front → back, its radius, its blend */
  waist: { a: V3; b: V3; r: number; k: number }
  /** the abdomen: centre, radii (half-length, half-height, half-width), pitch (+ lifts the rear), shield (+ broadens
   * the front and narrows the rear), lobes (a scalloped edge), its blend */
  abd: { c: V3; r: V3; pitch: number; shield: number; lobes: number; k: number }
  /** the skin's blend across the waist (root ↔ abdomen bone) */
  tau: number
  /** the eye tubercle: how far back from the carapace's front, radii (null: the eyes sit on the head's face, B) */
  tuber: { back: number; r: V3 } | null
  /** where the eyes look out from (relative to the tubercle's centre, or the head's centre without one) and the dots'
   * radius */
  eyes: { ame: V3; dots: V3[]; dotR: number }
  /** the face (a front cap of the carapace, past this fraction of its half-length; 2 = none) and the rim's width */
  faceAt: number
  rimW: number
  /** the legs, front pair (0) to back (3): roots (x per pair, y, z per pair), headings (deg from +x, outward), reach
   * (× the 2D layout), the layout of knee, ankle and foot, radii [femur, tibia, metatarsus, tip], a round foot pad
   * (radius, 0 = none) */
  legs: { x: number[]; y: number; z: number[]; heading: number[]; reach: number[]; knee: Plane2; ankle: Plane2; foot: Plane2; r: [number, number, number, number]; pad: number }
  /** the pedipalps (leg-like, shorter, forward): root (left), heading, layout, radii */
  palp: { root: V3; heading: number; knee: Plane2; ankle: Plane2; foot: Plane2; r: [number, number, number, number]; pad: number }
  /** the chelicerae: base x → front x, height, radius, half-gap (z of each), the fang's length */
  cheli: { x0: number; x1: number; y: number; r: number; z: number; fang: number }
  /** a walk stride (model units, each foot's swing fore and aft) */
  stride: number
  /** sparse hairs at the outline (none on the sleek orb weaver) */
  hairy: boolean
}

const SHAPES: Record<AranaShape, Shape> = {
  // A · Tarántula de rodillas rojas: the real Brachypelma — a flat round carapace with a raised rim, a narrow waist, a
  // bigger oval abdomen, thick legs whose knees stand above the carapace, the feet planted wide
  A: {
    eye: 0.27,
    cara: { c: [0.17, 0.165, 0], r: [0.14, 0.056, 0.126], taper: 0.14, dome: 0.3, cutY: 0.13 },
    core: { c: [0.17, 0.122, 0], r: [0.12, 0.04, 0.095] },
    blob: { c: [0.268, 0.124, 0], r: [0.052, 0.036, 0.056] },
    waist: { a: [0.05, 0.15, 0], b: [-0.03, 0.162, 0], r: 0.036, k: 0.022 },
    abd: { c: [-0.18, 0.186, 0], r: [0.188, 0.13, 0.142], pitch: 0.08, shield: 0, lobes: 0, k: 0.03 },
    tau: 0.014,
    tuber: { back: 0.07, r: [0.046, 0.024, 0.05] },
    eyes: {
      ame: [0.8, 0.46, 0.4],
      dots: [[0.6, 0.2, 0.78], [0.12, 0.86, 0.5], [-0.36, 0.48, 0.8]],
      dotR: 0.0092,
    },
    faceAt: 2,
    rimW: 0.028,
    legs: {
      x: [0.24, 0.2, 0.15, 0.1],
      y: 0.12,
      z: [0.07, 0.085, 0.085, 0.07],
      heading: [36, 72, 112, 150],
      reach: [1.0, 0.93, 0.88, 1.06],
      knee: [0.17, 0.33],
      ankle: [0.36, 0.12],
      foot: [0.56, 0],
      r: [0.036, 0.032, 0.026, 0.016],
      pad: 0,
    },
    palp: { root: [0.28, 0.12, 0.062], heading: 30, knee: [0.12, 0.23], ankle: [0.24, 0.1], foot: [0.31, 0], r: [0.03, 0.027, 0.023, 0.016], pad: 0 },
    cheli: { x0: 0.25, x1: 0.33, y: 0.128, r: 0.036, z: 0.037, fang: 0.06 },
    stride: 0.075,
    hairy: true,
  },
  // B · Arañita juguete: a toy — a round fuzzy ball where head and abdomen are almost one, a big face with two big
  // front eyes, short chunky legs on round feet, little fangs
  B: {
    eye: 0.82,
    cara: { c: [0.11, 0.215, 0], r: [0.145, 0.132, 0.145], taper: 0, dome: 0, cutY: null },
    core: { c: [0.1, 0.15, 0], r: [0.12, 0.06, 0.1] },
    blob: { c: [0.22, 0.14, 0], r: [0.05, 0.042, 0.062] },
    waist: { a: [0.02, 0.22, 0], b: [-0.04, 0.23, 0], r: 0.12, k: 0.06 },
    abd: { c: [-0.08, 0.255, 0], r: [0.19, 0.195, 0.2], pitch: 0.15, shield: 0, lobes: 0, k: 0.09 },
    tau: 0.03,
    tuber: null,
    eyes: {
      ame: [0.88, 0.2, 0.44],
      dots: [[0.66, 0.5, 0.56], [0.56, 0.8, 0.16], [0.34, 0.8, 0.5]],
      dotR: 0.0105,
    },
    faceAt: 0.2,
    rimW: 0.034,
    legs: {
      x: [0.2, 0.15, 0.09, 0.03],
      y: 0.14,
      z: [0.08, 0.1, 0.1, 0.08],
      heading: [40, 74, 108, 142],
      reach: [1, 1, 1, 1],
      knee: [0.14, 0.27],
      ankle: [0.27, 0.11],
      foot: [0.33, 0],
      r: [0.046, 0.043, 0.04, 0.04],
      pad: 0.05,
    },
    palp: { root: [0.21, 0.13, 0.065], heading: 26, knee: [0.1, 0.2], ankle: [0.18, 0.08], foot: [0.22, 0], r: [0.036, 0.033, 0.03, 0.03], pad: 0.036 },
    cheli: { x0: 0.21, x1: 0.27, y: 0.13, r: 0.03, z: 0.031, fang: 0.035 },
    stride: 0.055,
    hairy: true,
  },
  // C · Argiope de jardín: the garden orb weaver — a small flat cephalothorax, a huge shield abdomen held high, long
  // thin legs held in pairs (the two front pairs together forward, the third short, the fourth back: an X), sleek
  C: {
    eye: 0.24,
    cara: { c: [0.2, 0.2, 0], r: [0.095, 0.04, 0.08], taper: 0.25, dome: 0.2, cutY: 0.18 },
    core: { c: [0.2, 0.177, 0], r: [0.08, 0.03, 0.064] },
    blob: { c: [0.27, 0.176, 0], r: [0.036, 0.028, 0.04] },
    waist: { a: [0.12, 0.2, 0], b: [0.07, 0.222, 0], r: 0.022, k: 0.015 },
    abd: { c: [-0.13, 0.31, 0], r: [0.22, 0.09, 0.16], pitch: 0.42, shield: 0.35, lobes: 1, k: 0.02 },
    tau: 0.012,
    tuber: { back: 0.05, r: [0.034, 0.018, 0.04] },
    eyes: {
      ame: [0.8, 0.46, 0.4],
      dots: [[0.6, 0.2, 0.78], [0.12, 0.86, 0.5], [-0.36, 0.48, 0.8]],
      dotR: 0.0075,
    },
    faceAt: 2,
    rimW: 0.026,
    legs: {
      x: [0.25, 0.22, 0.18, 0.15],
      y: 0.17,
      z: [0.05, 0.06, 0.06, 0.05],
      heading: [24, 42, 98, 156],
      reach: [1.0, 0.92, 0.56, 0.95],
      knee: [0.26, 0.45],
      ankle: [0.52, 0.2],
      foot: [0.7, 0],
      r: [0.019, 0.016, 0.012, 0.0085],
      pad: 0,
    },
    palp: { root: [0.27, 0.165, 0.04], heading: 32, knee: [0.06, 0.22], ankle: [0.13, 0.12], foot: [0.17, 0.045], r: [0.014, 0.0125, 0.011, 0.0085], pad: 0 },
    cheli: { x0: 0.255, x1: 0.3, y: 0.168, r: 0.02, z: 0.021, fang: 0.026 },
    stride: 0.09,
    hairy: false,
  },
}

/**
 * The size against the fox: the shapes above are laid out a little small; built at SIZE × every length (never the tiles
 * or the mesher's cells), the tarantula's legs span about the fox's body and its carapace's top stands near the fox's
 * knee.
 */
const SIZE = 1.25
function sized(sh: Shape, k: number): Shape {
  const v = (a: V3): V3 => mul(a, k)
  const two = (a: Plane2): Plane2 => [a[0] * k, a[1] * k]
  const four = (a: [number, number, number, number]) => a.map((r) => r * k) as [number, number, number, number]
  return {
    ...sh,
    eye: sh.eye * k,
    cara: { ...sh.cara, c: v(sh.cara.c), r: v(sh.cara.r), cutY: sh.cara.cutY === null ? null : sh.cara.cutY * k },
    core: { c: v(sh.core.c), r: v(sh.core.r) },
    blob: { c: v(sh.blob.c), r: v(sh.blob.r) },
    waist: { a: v(sh.waist.a), b: v(sh.waist.b), r: sh.waist.r * k, k: sh.waist.k * k },
    abd: { ...sh.abd, c: v(sh.abd.c), r: v(sh.abd.r), k: sh.abd.k * k },
    tau: sh.tau * k,
    tuber: sh.tuber && { back: sh.tuber.back * k, r: v(sh.tuber.r) },
    eyes: { ...sh.eyes, dotR: sh.eyes.dotR * k },
    rimW: sh.rimW * k,
    legs: {
      ...sh.legs,
      x: sh.legs.x.map((x) => x * k),
      y: sh.legs.y * k,
      z: sh.legs.z.map((z) => z * k),
      knee: two(sh.legs.knee),
      ankle: two(sh.legs.ankle),
      foot: two(sh.legs.foot),
      r: four(sh.legs.r),
      pad: sh.legs.pad * k,
    },
    palp: { ...sh.palp, root: v(sh.palp.root), knee: two(sh.palp.knee), ankle: two(sh.palp.ankle), foot: two(sh.palp.foot), r: four(sh.palp.r), pad: sh.palp.pad * k },
    cheli: { x0: sh.cheli.x0 * k, x1: sh.cheli.x1 * k, y: sh.cheli.y * k, r: sh.cheli.r * k, z: sh.cheli.z * k, fang: sh.cheli.fang * k },
    stride: sh.stride * k,
  }
}

/** the eye scale per shape (the stage's EyeStyle takes it; the build places the sockets with it) */
export const EYE_SCALE: Record<AranaShape, number> = { A: SHAPES.A.eye * SIZE, B: SHAPES.B.eye * SIZE, C: SHAPES.C.eye * SIZE }

/**
 * A soft rounded slab (the carapace): an ellipsoid narrowing toward its front by `taper`, its height falling off toward
 * the sides by `dome`, cut flat underneath at `cutY` (a smooth max), so its rim overhangs what lies under it. Its
 * distance is a lower bound (exact enough at the surface for blends and painting). PartInfo.t runs back → front.
 */
function slab(name: string, c: V3, r: V3, k: number, o: { taper: number; dome: number; cutY: number | null }): Part {
  const raw = (x: number, y: number, z: number) => {
    const lx = x - c[0]
    const ly = y - c[1]
    const lz = z - c[2]
    const g = Math.min(1.6, Math.max(0.45, 1 - (o.taper * lx) / r[0]))
    const zz = lz / (r[2] * g)
    const ry = r[1] * (1 - o.dome * Math.min(1, zz * zz))
    const q = Math.hypot(lx / r[0], ly / ry, zz)
    return (q - 1) * Math.min(r[0], ry, r[2] * g)
  }
  return {
    name,
    k,
    bc: c,
    br: Math.max(...r) * 1.6,
    dist: (x, y, z) => {
      const d = raw(x, y, z)
      return o.cutY === null ? d : -smin(-d, y - o.cutY, 0.006)
    },
    info(x, y, z, out) {
      out.t = ((x - c[0]) / r[0] + 1) / 2
      out.a = Math.atan2(z - c[2], y - c[1])
      out.r = Math.hypot(y - c[1], z - c[2])
    },
  }
}

/** the abdomen's own frame: a point in local coordinates (lx along, + front; ly up; lz left) and its width there */
function abdLocal(a: Shape['abd'], p: V3) {
  const ct = Math.cos(a.pitch)
  const st = Math.sin(a.pitch)
  const dx = p[0] - a.c[0]
  const dy = p[1] - a.c[1]
  // pitch + lifts the rear: the local front axis is (cos, −sin) in x, y
  const lx = dx * ct - dy * st
  const ly = dx * st + dy * ct
  const lz = p[2] - a.c[2]
  const tn = Math.max(-1, Math.min(1, lx / a.r[0]))
  // a shield: broader in front, narrower toward the rear; lobes scallop its edge
  const w = a.r[2] * (1 + a.shield * (0.5 * tn - 0.1)) * (1 + a.lobes * 0.05 * Math.cos(tn * Math.PI * 2.5))
  return { lx, ly, lz, tn, w }
}

/** The abdomen: an ellipsoid in its pitched frame whose width follows abdLocal's shield. PartInfo.t runs front → rear. */
function abdomen(name: string, a: Shape['abd']): Part {
  return {
    name,
    k: a.k,
    bc: a.c,
    br: Math.max(...a.r) * 1.5,
    dist: (x, y, z) => {
      const { lx, ly, lz, w } = abdLocal(a, [x, y, z])
      const q = Math.hypot(lx / a.r[0], ly / a.r[1], lz / w)
      return (q - 1) * Math.min(a.r[0], a.r[1], w)
    },
    info(x, y, z, out) {
      const { lx, ly, lz } = abdLocal(a, [x, y, z])
      out.t = (1 - lx / a.r[0]) / 2
      out.a = Math.atan2(lz, ly)
      out.r = Math.hypot(ly, lz)
    },
  }
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['cara', 'rim', 'face', 'tuber', 'belly', 'abd', 'abd2', 'abd3', 'spot', 'leg', 'knee', 'ring', 'pad', 'cheli', 'fang'] as const
export type Region = (typeof REGIONS)[number]

/** A palette: a colour per region, and the hairs' colours (the abdomen's and rim's fringe, the legs'). */
interface PaletteDef {
  colors: Record<Region, Rgb>
  hair: Rgb
  legHair: Rgb
}

export const PALETTES: Record<AranaPalette, PaletteDef> = {
  // A · the redknee's own: black body and legs (a blue-black, so the tiles still read), orange-red knees, cream-tan
  // joint rings, a rusty-orange carapace rim and hair fringe
  A: {
    colors: {
      cara: [0x2e, 0x2a, 0x34],
      rim: [0xd0, 0x7c, 0x3e],
      face: [0x2e, 0x2a, 0x34],
      tuber: [0x26, 0x22, 0x2a],
      belly: [0x2a, 0x26, 0x2c],
      abd: [0x2c, 0x27, 0x2e],
      abd2: [0x3a, 0x2c, 0x2c],
      abd3: [0x3a, 0x2c, 0x2c],
      spot: [0x8a, 0x44, 0x26],
      leg: [0x2b, 0x28, 0x31],
      knee: [0xee, 0x5c, 0x1e],
      ring: [0xe6, 0xc8, 0x98],
      pad: [0x22, 0x20, 0x26],
      cheli: [0x34, 0x2e, 0x34],
      fang: [0x16, 0x0e, 0x10],
    },
    hair: [0xc0, 0x5e, 0x2c],
    legHair: [0x9a, 0x86, 0x72],
  },
  // B · a pastel toy: lavender, mint knee bands, a peach face and chelicerae, a lilac heart on the back
  B: {
    colors: {
      cara: [0xc4, 0xae, 0xec],
      rim: [0xa8, 0x8e, 0xde],
      face: [0xff, 0xc8, 0xa6],
      tuber: [0xff, 0xc8, 0xa6],
      belly: [0xe6, 0xda, 0xf8],
      abd: [0xc4, 0xae, 0xec],
      abd2: [0xec, 0xe2, 0xfc],
      abd3: [0x9e, 0xe6, 0xc6],
      spot: [0x9e, 0xe6, 0xc6],
      leg: [0xb6, 0x9e, 0xe4],
      knee: [0x9e, 0xe6, 0xc6],
      ring: [0xec, 0xe2, 0xfc],
      pad: [0xff, 0xc8, 0xa6],
      cheli: [0xff, 0xb8, 0x94],
      fang: [0x6a, 0x40, 0x58],
    },
    hair: [0xdc, 0xcc, 0xf8],
    legHair: [0xd4, 0xc4, 0xf2],
  },
  // C · fiesta orb weaver: the Argiope's black-and-marigold abdomen as fuchsia, marigold and turquoise bands with cream
  // spots, a cream cephalothorax with a turquoise rim, legs banded black and turquoise
  C: {
    colors: {
      cara: [0xf6, 0xec, 0xd6],
      rim: [0x1c, 0xb5, 0xb0],
      face: [0xf6, 0xec, 0xd6],
      tuber: [0xf6, 0xec, 0xd6],
      belly: [0x2c, 0x28, 0x32],
      abd: [0xe8, 0x2a, 0x82],
      abd2: [0xfb, 0xb8, 0x1e],
      abd3: [0x1c, 0xb5, 0xb0],
      spot: [0xff, 0xf2, 0xd8],
      leg: [0x2b, 0x28, 0x31],
      knee: [0x1c, 0xb5, 0xb0],
      ring: [0x7e, 0xdc, 0xd2],
      pad: [0x2b, 0x28, 0x31],
      cheli: [0xf6, 0xec, 0xd6],
      fang: [0x16, 0x0e, 0x10],
    },
    hair: [0xfb, 0xb8, 0x1e],
    legHair: [0x5a, 0xc8, 0xc0],
  },
}

/** regions without paper (plain colour): the fangs */
export const BARE_REGIONS: Region[] = ['fang']
export const aranaPaper = (palette: AranaPalette): Paper => ({
  colors: REGIONS.map((r) => PALETTES[palette].colors[r]),
  tileW: TILE_W,
  tileH: TILE_H,
  vox: VOX,
})

/** what each part is, for painting and skinning */
type Kind = 'cara' | 'core' | 'blob' | 'waist' | 'tuber' | 'abd' | 'femur' | 'tibia' | 'tarsus' | 'pad' | 'cheli' | 'fang'
interface Tag {
  kind: Kind
  /** a part's length along its axis (absolute units) */
  len: number
}

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

// ── bones ───────────────────────────────────────────────────────────────────
/** the ten jointed chains: the legs, front pair (0) to back (3), left before right, then the two pedipalps */
const CHAIN_KEYS = ['L0', 'R0', 'L1', 'R1', 'L2', 'R2', 'L3', 'R3', 'PL', 'PR'] as const
export const CHAINS = CHAIN_KEYS.length
export const chainSide = (c: number) => (c % 2 === 0 ? 1 : -1)
/** root (cephalothorax) · abdomen · chelicerae · fangs · each chain's femur, tibia, tarsus */
export const BONES = ['root', 'abd', 'chelL', 'chelR', 'fangL', 'fangR', ...CHAIN_KEYS.flatMap((k) => [`fem${k}`, `tib${k}`, `tar${k}`])] as const
export const ABD_BONE = 1
export const CHEL_BONE = 2
export const FANG_BONE = 4
export const CHAIN_BONE = 6
export const BONE_PARENT: number[] = BONES.map((_, i) => {
  if (i === 0) return -1
  if (i < FANG_BONE) return 0
  if (i < CHAIN_BONE) return i - 2
  return (i - CHAIN_BONE) % 3 === 0 ? 0 : i - 1
})

/** A chain's rest layout (for the IK): its root, knee and foot (rest, model space) and its heading (horizontal). */
export interface Chain {
  root: V3
  knee: V3
  foot: V3
  dir: V3
}

// ── layout ──────────────────────────────────────────────────────────────────
interface Piece {
  bone: number
  parts: Part[]
  h: number
}

interface Layout {
  body: Part[]
  /** the abdomen part (its distance splits the body's skin) */
  abdPart: Part
  pieces: Piece[]
  tags: Map<string, Tag>
  pivots: V3[]
  chains: Chain[]
  /** the mouth (in front of the chelicerae, at their underside) */
  mouth: V3
}

function layout(sh: Shape): Layout {
  const tags = new Map<string, Tag>()
  const tag = (name: string, kind: Kind, l = 0) => tags.set(name, { kind, len: l })
  const pivots: V3[] = BONES.map(() => [0, 0, 0])

  // the body: the sternum's mass and the mouthparts' base, the carapace over them (its cut rim overhanging), the waist
  // and the abdomen behind it
  const body: Part[] = []
  body.push(ellipsoid('core', sh.core.c, sh.core.r, 0))
  tag('core', 'core')
  body.push(ellipsoid('blob', sh.blob.c, sh.blob.r, 0.02))
  tag('blob', 'blob')
  body.push(slab('cara', sh.cara.c, sh.cara.r, 0.012, sh.cara))
  tag('cara', 'cara')
  body.push(tube('waist', [sh.waist.a, sh.waist.b], [sh.waist.r, sh.waist.r * 1.1], sh.waist.k))
  tag('waist', 'waist')
  const abdPart = abdomen('abd', sh.abd)
  body.push(abdPart)
  tag('abd', 'abd')
  if (sh.tuber) {
    const plain0 = fieldOf(body)
    const tx = sh.cara.c[0] + sh.cara.r[0] - sh.tuber.back
    const top = hitSurface(plain0, [tx, 0.6, 0], [0, -1, 0], 0.6).p
    // low and broad, blended wide (a tall narrow one stands up as a horn)
    body.push(ellipsoid('tuber', add(top, [0, -sh.tuber.r[1] * 0.7, 0]), sh.tuber.r, 0.03))
    tag('tuber', 'tuber')
  }

  const pieces: Piece[] = []
  const pieceH = (rMin: number) => Math.min(PIECE_H, rMin / 2.3)

  // the chains: the femur up and out to the knee (above the carapace), the patella-tibia down and out to the ankle, the
  // metatarsus-tarsus to the ground; each joint's two round caps share its pivot
  const chains: Chain[] = []
  CHAIN_KEYS.forEach((key, c) => {
    const s = chainSide(c)
    const palp = c >= 8
    const j = c >> 1
    const L = palp ? sh.palp : sh.legs
    const heading = palp ? sh.palp.heading : sh.legs.heading[j]!
    const reach = palp ? 1 : sh.legs.reach[j]!
    const th = deg(heading)
    const h: V3 = [Math.cos(th), 0, Math.sin(th) * s]
    const root: V3 = palp ? [sh.palp.root[0], sh.palp.root[1], sh.palp.root[2] * s] : [sh.legs.x[j]!, sh.legs.y, sh.legs.z[j]! * s]
    const at = ([u, y]: Plane2): V3 => [root[0] + h[0] * u * reach, y, root[2] + h[2] * u * reach]
    const knee = at(L.knee)
    const ankle = at(L.ankle)
    const foot = at(L.foot)
    const [rf, rt, rs, rp] = L.r
    // the foot rests on the ground (a pad's bottom, or the tip's)
    const pad = L.pad
    foot[1] = Math.max(foot[1], pad > 0 ? pad * 0.8 : rp)
    const b = CHAIN_BONE + c * 3
    pivots[b] = root
    pivots[b + 1] = knee
    pivots[b + 2] = ankle
    const femur = tube(`femur${key}`, [root, lerp3(root, knee, 0.5), knee], [rf * 0.95, rf, rf * 0.9], 0)
    const coxa = ellipsoid(`femur${key}c`, root, [rf * 1.15, rf * 1.15, rf * 1.15], 0)
    pieces.push({ bone: b, parts: [coxa, { ...femur, k: 0.02 }], h: pieceH(rf * 0.9) })
    pieces.push({ bone: b + 1, parts: [tube(`tibia${key}`, [knee, lerp3(knee, ankle, 0.3), ankle], [rf * 0.92, rt, rt * 0.9], 0)], h: pieceH(rt * 0.9) })
    const tarsus = tube(`tarsus${key}`, [ankle, lerp3(ankle, foot, 0.55), foot], [rt * 0.92, rs, rp], 0)
    const tparts: Part[] = [tarsus]
    if (pad > 0) {
      // a round foot: a flattened ball under the tip, its sole on the ground
      const pc: V3 = [foot[0] + h[0] * pad * 0.25, pad * 0.8, foot[2] + h[2] * pad * 0.25]
      tparts.push({ ...ellipsoid(`pad${key}`, pc, [pad * 1.15, pad * 0.8, pad], 0, [h, UP, cross(h, UP)]), k: 0.025 })
      tag(`pad${key}`, 'pad')
    }
    pieces.push({ bone: b + 2, parts: tparts, h: pieceH(rp) })
    tag(`femur${key}`, 'femur', len(sub(knee, root)))
    tag(`femur${key}c`, 'femur', len(sub(knee, root)))
    tag(`tibia${key}`, 'tibia', len(sub(ankle, knee)))
    tag(`tarsus${key}`, 'tarsus', len(sub(foot, ankle)))
    chains.push({ root, knee, foot, dir: h })
  })

  // the chelicerae: two thick jaws side by side under the carapace's front, hinged at their rear outer corner so they
  // part sideways; each fang folded back along its jaw's underside, hinged at the jaw's front
  const ch = sh.cheli
  for (const s of [1, -1] as const) {
    const r = ch.r
    const z = ch.z * s
    const a: V3 = [ch.x0, ch.y, z]
    const bb: V3 = [ch.x1, ch.y - r * 0.3, z]
    const side = s === 1 ? 'L' : 'R'
    const bone = s === 1 ? CHEL_BONE : CHEL_BONE + 1
    pivots[bone] = [a[0], a[1] + r * 0.3, z + s * r * 0.8]
    pieces.push({ bone, parts: [tube(`cheli${side}`, [a, lerp3(a, bb, 0.6), bb], [r, r * 1.04, r * 0.82], 0)], h: pieceH(r * 0.82) })
    tag(`cheli${side}`, 'cheli', len(sub(bb, a)))
    // the fang: from the jaw's front underside, curving back under it (its tip toward the mouth)
    const fr = Math.max(r * 0.36, 0.0085)
    const f0: V3 = add(bb, [r * 0.15, -r * 0.62, 0])
    const f1: V3 = add(f0, [-ch.fang * 0.5, -r * 0.18, -s * r * 0.08])
    const f2: V3 = add(f0, [-ch.fang, -r * 0.02, -s * r * 0.2])
    const fb = s === 1 ? FANG_BONE : FANG_BONE + 1
    pivots[fb] = f0
    pieces.push({ bone: fb, parts: [tube(`fang${side}`, [f0, f1, f2], [fr, fr * 0.8, 0.0085], 0)], h: pieceH(0.0085) })
    tag(`fang${side}`, 'fang')
  }
  const mouth: V3 = [ch.x1 + ch.r * 0.6, ch.y - ch.r * 0.7, 0]

  return { body, abdPart, pieces, tags, pivots, chains, mouth }
}

// ── paint ───────────────────────────────────────────────────────────────────
/**
 * Band layout. `jit` is ±half a tile (model units) per region cell. Every marking is placed by its part's own
 * coordinates (a leg segment's distance from its joints, the abdomen's own length and width, the carapace's own plan),
 * never by absolute position, so it lands on purpose on every shape.
 */
function regionOf(t: Tag, info: PartInfo, p: V3, jit: number, sh: Shape, pal: AranaPalette): Region {
  switch (t.kind) {
    case 'core':
      return 'belly'
    case 'waist':
      return 'cara'
    case 'blob':
      return 'cheli'
    case 'tuber':
      return 'tuber'
    case 'cara': {
      const cr = sh.cara.r
      if (sh.cara.cutY !== null && p[1] < sh.cara.cutY + 0.008) return 'belly'
      const lx = p[0] - sh.cara.c[0]
      const g = Math.min(1.6, Math.max(0.45, 1 - (sh.cara.taper * lx) / cr[0]))
      // the rim: a band round the plan's outline, measured inward from it (absolute width)
      const q = Math.hypot(lx / cr[0], (p[2] - sh.cara.c[2]) / (cr[2] * g))
      const inward = (1 - q) * Math.min(cr[0], cr[2] * g)
      const tn = lx / cr[0]
      if (tn > sh.faceAt) return 'face'
      if (sh.cara.cutY === null && p[1] < sh.cara.c[1] - cr[1] * 0.35) return 'belly'
      if (inward + jit * 0.3 < sh.rimW) return 'rim'
      return 'cara'
    }
    case 'abd': {
      const a = sh.abd
      const { lx, ly, lz, w } = abdLocal(a, p)
      if (ly < -a.r[1] * 0.45) return 'belly'
      // along the abdomen from its front (absolute) and across it (a fraction of its width there)
      const along = a.r[0] - lx
      const u = along / (2 * a.r[0])
      const sx = Math.abs(lz) / w
      if (pal === 'A') return 'abd'
      if (pal === 'B') {
        // a lilac heart down the front of the back, narrowing to a point; a mint spot each side toward the rear
        const hw = 0.06 * (1 - u / 0.62)
        if (u < 0.62 && Math.abs(lz) + jit * 0.3 < hw && ly > 0) return 'abd2'
        const d = Math.hypot((u - 0.72) * 2 * a.r[0], Math.abs(lz) - w * 0.45)
        if (ly > -a.r[1] * 0.1 && d < 0.042) return 'abd3'
        return 'abd'
      }
      // C: a cream band at the front, then fuchsia fields with marigold side lobes and paired cream spots, crossed by
      // turquoise bands, a marigold tip
      const spot = (cu: number, cs: number) => Math.hypot((u - cu) * 2 * a.r[0], (sx - cs) * w) < 0.032
      if (u < 0.15) return 'spot'
      if (u > 0.9) return 'abd2'
      if ((u > 0.42 && u < 0.54) || (u > 0.78 && u < 0.9)) return 'abd3'
      if (spot(0.29, 0.26) || spot(0.66, 0.24)) return 'spot'
      if (sx + jit * 0.4 > 0.52) return 'abd2'
      return 'abd'
    }
    case 'femur':
      // a cream-tan joint ring just before the knee
      if ((1 - info.t) * t.len < 0.045) return 'ring'
      if (pal === 'C' && Math.abs(info.t - 0.5) * t.len < 0.026) return 'knee'
      return 'leg'
    case 'tibia':
      // the knee band (the patella), its length from the knee along the segment
      if (info.t * t.len < Math.min(0.1, Math.max(0.055, 0.35 * t.len))) return 'knee'
      if (pal === 'C' && (1 - info.t) * t.len < 0.05) return 'ring'
      return 'leg'
    case 'tarsus':
      // a joint ring where the metatarsus starts
      if (info.t * t.len < 0.045) return 'ring'
      if (pal === 'C' && Math.abs(info.t - 0.55) * t.len < 0.026) return 'knee'
      return 'leg'
    case 'pad':
      return 'pad'
    case 'cheli':
      return 'cheli'
    case 'fang':
      return 'fang'
  }
}

function paint(all: Part[], tags: Map<string, Tag>, min: V3, dims: V3, sh: Shape, pal: AranaPalette): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        let best = VOX * 3
        let part: Part | null = null
        for (const q of all) {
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
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(tags.get(part.name)!, info, p, jit, sh, pal))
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

// ── face ────────────────────────────────────────────────────────────────────
/** how deep the eye sits in its socket, and how far out the socket's sphere sits (× eye scale), as the burro's */
const EYE_SINK = 0.045
const SOCKET_OUT = 0.035
/** the mouth's ink by depth under the plain surface: a dark plum rim, then near black (the deepest drawn flat, after
 * the lights, by the stage: see flatMouth); the six small eyes take the deepest band */
export const MOUTH_INK: Ink = [
  { below: 0.0, color: [0x5a, 0x22, 0x30] },
  { below: -0.006, color: [0x1c, 0x08, 0x10] },
  { below: -0.014, color: [0x0a, 0x03, 0x06] },
]
const POCKET_INK = 2.6

function face(f: Field, sh: Shape) {
  const E = sh.eye
  // where the eyes look out from: inside the tubercle, or the head's centre
  let centre: V3
  if (sh.tuber) {
    const tx = sh.cara.c[0] + sh.cara.r[0] - sh.tuber.back
    const top = hitSurface(f, [tx, 0.6, 0], [0, -1, 0], 0.6).p
    centre = add(top, [0, -sh.tuber.r[1] * 1.1, 0])
  } else centre = sh.cara.c
  const look = (d: V3, side: number) => hitSurface(f, centre, norm([d[0], d[1], d[2] * side]), 0.5)
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const { p, n } = look(sh.eyes.ame, side)
    return { p: add(p, n, -EYE_SINK * E), n, up: norm([0, 1, -0.2 * side]), fwd: [1, 0, 0] }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * E), r: 0.078 * E }))
  // the six small eyes: dimples, inked
  const dr = sh.eyes.dotR
  const dots = sh.eyes.dots.flatMap((d) =>
    [1, -1].map((side) => {
      const { p, n } = look(d, side)
      return { p, c: add(p, n, dr * 0.45), r: dr }
    }),
  )
  // the mouth: a pocket in the mouthparts' base, behind the chelicerae, reaching out between them
  const ch = sh.cheli
  const pc: V3 = [ch.x0 + (ch.x1 - ch.x0) * 0.55, ch.y - ch.r * 0.25, 0]
  const pr: V3 = [ch.r * 1.3, ch.r * 0.9, ch.r * 0.85]
  const pocket = ellipsoid('pocket', pc, pr, 0)
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      let d = base(x, y, z)
      for (const s of sockets) d = -smin(-d, Math.hypot(x - s.c[0], y - s.c[1], z - s.c[2]) - s.r, 0.02)
      for (const s of dots) if (Math.hypot(x - s.c[0], y - s.c[1], z - s.c[2]) < s.r * 2) d = -smin(-d, Math.hypot(x - s.c[0], y - s.c[1], z - s.c[2]) - s.r, 0.004)
      if (Math.hypot(x - pc[0], y - pc[1], z - pc[2]) < pr[0] * 1.6) d = -smin(-d, pocket.dist(x, y, z), 0.008)
      return d
    }
  /** the pocket's walls dark by depth under the plain surface; the dots black inside, a thin plum ring round them */
  const inkAt = (p: V3) => {
    let ink = 1
    if (pocket.dist(...p) < 0.006) ink = 0.003 - POCKET_INK * Math.max(0, -f(...p))
    for (const s of dots) {
      const dd = Math.hypot(p[0] - s.p[0], p[1] - s.p[1], p[2] - s.p[2]) - s.r * 1.05
      if (dd < 0.006) ink = Math.min(ink, dd * 8 - 0.016)
    }
    return ink
  }
  return { eyes, carve, inkAt }
}

// ── flaps ───────────────────────────────────────────────────────────────────
/** the share of sampled flaps kept: on the legs' femurs and tibiae, the abdomen, the carapace's rim */
const KEEP = { leg: 0.2, abd: 0.35, rim: 0.5 }

/** Sparse outline hairs: the legs' (hanging down), the abdomen's (swept back) and the carapace rim's, each riding its
 * bone (the body's by its dominant bone). */
function hairFlaps(geo: THREE.BufferGeometry, boneOf: Uint16Array, tiles: Tiles, s: OutlineFlapSettings, pal: PaletteDef): Flap[][] {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const grid = new Map<string, number[]>()
  const cell = 0.03
  const key = (x: number, y: number, z: number) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`
  for (let v = 0; v < pos.count; v++) {
    const k = key(pos.getX(v), pos.getY(v), pos.getZ(v))
    const list = grid.get(k) ?? []
    list.push(v)
    grid.set(k, list)
  }
  const boneAt = (p: V3) => {
    let best = -1
    let bd = Infinity
    const [ci, cj, ck] = [Math.floor(p[0] / cell), Math.floor(p[1] / cell), Math.floor(p[2] / cell)]
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++)
        for (let c = -1; c <= 1; c++)
          for (const v of grid.get(`${ci + a},${cj + b},${ck + c}`) ?? []) {
            const d = (pos.getX(v) - p[0]) ** 2 + (pos.getY(v) - p[1]) ** 2 + (pos.getZ(v) - p[2]) ** 2
            if (d < bd) {
              bd = d
              best = v
            }
          }
    return best < 0 ? 0 : boneOf[best]!
  }
  const isLeg = (b: number) => b >= CHAIN_BONE && b < CHAIN_BONE + 24 && (b - CHAIN_BONE) % 3 < 2
  const mix = (a: Rgb, b: Rgb, k: number): Rgb => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
  const roll = (p: V3) => hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7)
  const flaps = outlineFlaps(
    geo,
    s,
    (p) => {
      const b = boneAt(p)
      const r = regionAt(tiles, p)
      if (isLeg(b)) return roll(p) < KEEP.leg ? mix(pal.colors[r], pal.legHair, 0.55) : null
      if (b === ABD_BONE) return r !== 'belly' && roll(p) < KEEP.abd ? pal.hair : null
      if (b === 0 && r === 'rim') return roll(p) < KEEP.rim ? pal.hair : null
      return null
    },
    (p) => (isLeg(boneAt(p)) ? [0, -1, 0] : norm([-1, -0.4, 0])),
    17,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const b = boneAt(f.p)
    if (isLeg(b)) {
      f.scale *= 0.7
      f.lift *= 0.8
    }
    out[b]!.push(f)
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Arana {
  /** everything in one geometry (skinIndex / skinWeight: the body on the root and abdomen bones, every piece on its own
   * bone); `ink` colours the mouth and the small eyes */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  /** sparse hair flaps per bone */
  flaps: Flap[][]
  /** rest pivots (BONES order) */
  pivots: V3[]
  /** the ten chains' rest layouts (legs, then palps) */
  chains: Chain[]
  /** the mouth (in front of the chelicerae), rest */
  mouth: V3
  /** the walk's stride */
  stride: number
}

function bounds(parts: Part[], pad: number): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, p.bc[i]! - p.br - pad)
      max[i] = Math.max(max[i]!, p.bc[i]! + p.br + pad)
    }
  min[1] = Math.max(min[1]!, -0.01)
  return { min, max }
}

/** one rigid piece meshed, simplified, with no ink */
function meshPiece(pc: Piece, simplify: SimplifySettings | null): THREE.BufferGeometry {
  const f = fieldOf(pc.parts)
  const b = bounds(pc.parts, pc.h * 2)
  const g = surfaceNets(f, b.min, b.max, pc.h)
  const ink = new Float32Array((g.attributes.position as THREE.BufferAttribute).count).fill(1)
  g.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  return simplify ? simplifyMesh(g, PIECE_SIMPLIFY) : g
}

/** All meshes into one indexed geometry with skinIndex / skinWeight: a piece on its one bone, the body by `skin` (the
 * abdomen bone's share per vertex); returns each vertex's dominant bone too. */
function merge(geos: { g: THREE.BufferGeometry; bone: number; skin?: (p: V3) => number }[]): { geo: THREE.BufferGeometry; boneOf: Uint16Array } {
  let nv = 0
  let ni = 0
  for (const { g } of geos) {
    nv += (g.attributes.position as THREE.BufferAttribute).count
    ni += g.index!.count
  }
  const pos = new Float32Array(nv * 3)
  const nrm = new Float32Array(nv * 3)
  const ink = new Float32Array(nv)
  const idx = new Uint32Array(ni)
  const si = new Uint16Array(nv * 4)
  const sw = new Float32Array(nv * 4)
  const boneOf = new Uint16Array(nv)
  let v0 = 0
  let i0 = 0
  for (const { g, bone, skin } of geos) {
    const gp = g.attributes.position as THREE.BufferAttribute
    const n = gp.count
    pos.set(gp.array as Float32Array, v0 * 3)
    nrm.set((g.attributes.normal as THREE.BufferAttribute).array as Float32Array, v0 * 3)
    ink.set((g.attributes.ink as THREE.BufferAttribute).array as Float32Array, v0)
    const index = g.index!.array
    for (let i = 0; i < index.length; i++) idx[i0 + i] = index[i]! + v0
    for (let v = 0; v < n; v++) {
      const w = skin ? skin([gp.getX(v), gp.getY(v), gp.getZ(v)]) : 0
      si[(v0 + v) * 4] = bone
      sw[(v0 + v) * 4] = 1 - w
      si[(v0 + v) * 4 + 1] = ABD_BONE
      sw[(v0 + v) * 4 + 1] = w
      boneOf[v0 + v] = w > 0.5 ? ABD_BONE : bone
    }
    v0 += n
    i0 += index.length
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3))
  geo.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4))
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4))
  geo.setIndex(new THREE.BufferAttribute(idx, 1))
  geo.computeBoundingSphere()
  return { geo, boneOf }
}

/**
 * The araña: `shape` is the body (A tarantula, B toy, C orb weaver), `palette` its colours (default: the shape's own).
 * `simplify`: null keeps the mesher's full grid.
 */
export function buildArana(shape: AranaShape, palette: AranaPalette, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Arana {
  const sh = sized(SHAPES[shape], SIZE)
  const pal = PALETTES[palette]
  const lay = layout(sh)
  const plain = fieldOf(lay.body)
  const { eyes, carve, inkAt } = face(plain, sh)
  const f = carve(plain)
  const bb = bounds(lay.body, 0.02)
  const body = surfaceNets(f, bb.min, bb.max, BODY_H)
  const bpos = body.attributes.position as THREE.BufferAttribute
  const ink = new Float32Array(bpos.count)
  const lock = new Uint8Array(bpos.count)
  for (let i = 0; i < bpos.count; i++) {
    ink[i] = inkAt([bpos.getX(i), bpos.getY(i), bpos.getZ(i)])
    // the pocket's rim and the dots' edges keep the fine mesh (their ink edge)
    lock[i] = ink[i]! < 0.008 && ink[i]! > -0.02 ? 1 : 0
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  // the body's skin: the abdomen bone's share by how much nearer the abdomen is than the rest of the body
  const front = fieldOf(lay.body.filter((p) => p.name !== 'abd' && p.name !== 'waist'))
  const skin = (p: V3) => {
    const dA = lay.abdPart.dist(...p)
    const dC = front(...p)
    return 1 / (1 + Math.exp((dA - dC) / sh.tau))
  }
  const geos: { g: THREE.BufferGeometry; bone: number; skin?: (p: V3) => number }[] = [{ g: simplify ? simplifyMesh(body, simplify, lock) : body, bone: 0, skin }]
  for (const pc of lay.pieces) geos.push({ g: meshPiece(pc, simplify), bone: pc.bone })
  const { geo, boneOf } = merge(geos)

  const all = [...lay.body, ...lay.pieces.flatMap((p) => p.parts)]
  const b = bounds(all, 0.04)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const tiles = paint(all, lay.tags, b.min, dims, sh, palette)
  const flaps = sh.hairy ? hairFlaps(geo, boneOf, tiles, flapSettings, pal) : BONES.map(() => [])
  return { body: geo, tiles, eyes, flaps, pivots: lay.pivots, chains: lay.chains, mouth: lay.mouth, stride: sh.stride }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface AranaPose {
  /** the body: a bob (model units), a pitch about z (+ = the front up) about the point (pitchX, pitchY) */
  bob: number
  pitch: number
  pitchX: number
  pitchY: number
  /** the abdomen: its breath (a scale about the waist), a lift (+ = its rear up) and a sway (rad about y) */
  breath: number
  abdLift: number
  abdYaw: number
  /** per chain (8 legs, 2 palps): the foot's target offset from its rest spot (world: ground-relative) */
  feet: V3[]
  /** per chain: 0 = the foot on its IK target, 1 = posed by angles (fkYaw, fkLift, fkFold) from rest */
  fk: number[]
  fkYaw: number[]
  fkLift: number[]
  fkFold: number[]
  /** the chelicerae: parted sideways (rad), pumping (one up while the other's down, −1…1); the fangs unfolded (0…1) */
  chel: number
  chelPump: number
  fang: number
}

const zeros = (n: number) => Array.from({ length: n }, () => 0)
const zeros3 = (n: number) => Array.from({ length: n }, (): V3 => [0, 0, 0])

/** A clean standing pose: every foot on its rest spot, the jaws shut, the fangs folded. */
export const FROZEN: AranaPose = {
  bob: 0,
  pitch: 0,
  pitchX: 0,
  pitchY: 0.1,
  breath: 1,
  abdLift: 0,
  abdYaw: 0,
  feet: zeros3(CHAINS),
  fk: zeros(CHAINS),
  fkYaw: zeros(CHAINS),
  fkLift: zeros(CHAINS),
  fkFold: zeros(CHAINS),
  chel: 0,
  chelPump: 0,
  fang: 0,
}

/** How much of each motion (1 = as designed, 0 = still) and the clip's rate. */
export interface AranaAmount {
  legs: number
  palps: number
  body: number
  mouth: number
  rate: number
}
export const ARANA_AMOUNT: AranaAmount = { legs: 1, palps: 1, body: 1, mouth: 1, rate: 1 }

/** what the clips need from the model: the chains, the mouth, the stride */
export interface RigInfo {
  chains: Chain[]
  mouth: V3
  stride: number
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

/** one stride (s) */
const STRIDE = 1.0
/** the alternating tetrapod: L0, R1, L2, R3 step together, then R0, L1, R2, L3; a small wave front to back */
const legPhase = (c: number) => {
  const j = c >> 1
  const left = c % 2 === 0
  return ((j % 2 === 0) === left ? 0 : Math.PI) - j * 0.25
}

/** The walk on the spot: the alternating tetrapod gait, each foot sliding back along the ground and lifting as it
 * swings forward (IK), the body level, the palps feeling ahead, the abdomen swaying a little. */
export function walkPose(t: number, rig: RigInfo, a: AranaAmount = ARANA_AMOUNT): AranaPose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  const feet: V3[] = []
  for (let c = 0; c < 8; c++) {
    const p = ph + legPhase(c)
    const up = Math.max(0, Math.cos(p)) ** 1.4
    feet.push([a.legs * rig.stride * Math.sin(p), a.legs * rig.stride * up, 0])
  }
  for (let c = 8; c < 10; c++) {
    const p = ph * 2 + (c === 8 ? 0 : Math.PI)
    feet.push([a.palps * 0.025 * Math.sin(p), a.palps * 0.03 * Math.max(0, Math.cos(p)), 0])
  }
  return {
    ...FROZEN,
    bob: a.body * 0.004 * Math.sin(2 * ph),
    feet,
    abdYaw: a.body * 0.05 * Math.sin(ph),
    abdLift: a.body * 0.02 * Math.sin(2 * ph),
  }
}

/** Standing about: the abdomen breathing, the palps tapping the ground in turn, one leg at a time shifting its grip,
 * the chelicerae twitching now and then. */
export function idlePose(t: number, _rig: RigInfo, a: AranaAmount = ARANA_AMOUNT): AranaPose {
  const breath = Math.sin((2 * Math.PI * t) / 3.2)
  const feet = zeros3(CHAINS)
  // one leg at a time: lift, shift a little forward, set down, then back
  const step = 0.9
  const order = [0, 5, 2, 7, 1, 4, 3, 6]
  const leg = order[Math.floor(t / step) % 8]!
  const k = (t % step) / step
  feet[leg] = [a.legs * 0.02 * Math.sin(Math.PI * k), a.legs * 0.05 * Math.sin(Math.PI * k), 0]
  // the palps tap the ground, left then right, a double tap now and then
  const tap = (x: number) => Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, x))))
  const u = t % 2.4
  feet[8] = [a.palps * 0.01 * tap((u - 0.2) / 0.3), a.palps * 0.045 * (tap((u - 0.2) / 0.3) + tap((u - 0.6) / 0.25)), 0]
  feet[9] = [a.palps * 0.01 * tap((u - 1.3) / 0.3), a.palps * 0.045 * tap((u - 1.3) / 0.3), 0]
  const twitch = Math.exp(-((((t % 4.3) / 4.3 - 0.7) / 0.04) ** 2))
  return {
    ...FROZEN,
    bob: a.body * 0.003 * breath,
    breath: 1 + a.body * 0.03 * breath,
    abdLift: a.body * 0.02 * breath,
    feet,
    chel: a.mouth * 0.08 * twitch,
    chelPump: a.mouth * twitch * Math.sin(t * 30),
  }
}

/** one meal (s): the palps reach a paper cricket and pull it in under the chelicerae, the fangs unfold, the jaws part
 * and work at it, it's gone, the fangs fold back */
export const EAT = 8
/** the meal's moments: the palps on the cricket, it's under the mouth, the chewing stops */
export const EAT_AT = { grab: 1.1, held: 2.3, done: 6.6 }
/** the cricket's share left at time u (1 whole … 0 gone) */
export const cricketLeft = (u: number) => 1 - 0.55 * smooth(EAT_AT.held, EAT_AT.done, u) - 0.45 * smooth(EAT_AT.done, EAT_AT.done + 0.2, u)
/** the cricket's place at time u: on the ground ahead, pulled in to just under the mouth (rest coordinates) */
export function cricketAt(u: number, rig: RigInfo): V3 {
  const m = rig.mouth
  const spot: V3 = [m[0] + 0.24, 0.026, 0]
  const held: V3 = [m[0] + 0.035, Math.max(0.026, m[1] - 0.075), 0]
  return lerp3(spot, held, smooth(EAT_AT.grab, EAT_AT.held, u))
}

/**
 * Eating: the palps reach forward onto a paper cricket (–1.1 s) and pull it in under the chelicerae (–2.3 s) while the
 * fangs unfold; the chelicerae part wide and work at it, one jaw then the other (–6.6 s); the fangs fold back, the
 * palps settle.
 */
export function eatPose(t: number, rig: RigInfo, a: AranaAmount = ARANA_AMOUNT): AranaPose {
  const u = (t * a.rate) % EAT
  const reach = keyed([[0, 0], [0.9, 1], [EAT_AT.done, 1], [EAT_AT.done + 0.8, 0]], u)
  const fang = keyed([[EAT_AT.grab + 0.3, 0], [EAT_AT.held, 1], [EAT_AT.done, 1], [EAT_AT.done + 0.6, 0]], u)
  // chewing: the jaws part wide and close, about twice a second, one ahead of the other
  const chewOn = smooth(EAT_AT.held - 0.3, EAT_AT.held + 0.1, u) * (1 - smooth(EAT_AT.done - 0.3, EAT_AT.done, u))
  const cp = 2 * Math.PI * 2 * (u - EAT_AT.held)
  const chew = chewOn * (0.6 + 0.4 * Math.sin(cp))
  const breath = Math.sin((2 * Math.PI * t) / 3.2)
  const feet = zeros3(CHAINS)
  // the palps hold the cricket's sides, a little above it
  const cr = cricketAt(u, rig)
  for (const c of [8, 9]) {
    const ch = rig.chains[c]!
    const s = chainSide(c)
    const target: V3 = [cr[0] - 0.035, cr[1] + 0.02, s * 0.17]
    const off = sub(target, ch.foot)
    feet[c] = mul(off, a.palps * reach)
  }
  return {
    ...FROZEN,
    bob: a.body * (-0.012 * reach + 0.002 * breath),
    pitch: a.body * 0.04 * reach,
    pitchX: rig.chains[6]!.root[0],
    breath: 1 + a.body * 0.02 * breath,
    feet,
    chel: a.mouth * 0.75 * chew,
    chelPump: a.mouth * chewOn * Math.sin(cp * 0.5),
    fang: a.mouth * fang,
  }
}

/** one threat display (s) */
export const THREAT = 6.4

/**
 * The threat pose: the front rears up on the back legs, the first two pairs of legs and the palps raised high and
 * trembling, the fangs bared; then a hind leg flicks hairs off the abdomen (rubbing it fast), and down again.
 */
export function threatPose(t: number, rig: RigInfo, a: AranaAmount = ARANA_AMOUNT): AranaPose {
  const u = (t * a.rate) % THREAT
  const rear = keyed([[0, 0], [0.6, 1], [5.3, 1], [6.1, 0]], u)
  const flick = keyed([[3.0, 0], [3.3, 1], [4.7, 1], [5.0, 0]], u)
  const tremble = 0.03 * Math.sin(u * 37) * rear
  const fk = zeros(CHAINS)
  const fkYaw = zeros(CHAINS)
  const fkLift = zeros(CHAINS)
  const fkFold = zeros(CHAINS)
  for (let c = 0; c < 4; c++) {
    const s = chainSide(c)
    const front = c < 2
    fk[c] = rear
    fkYaw[c] = s * (front ? 0.12 : 0.05) * a.legs
    fkLift[c] = a.legs * ((front ? 0.45 : 0.3) + tremble)
    fkFold[c] = a.legs * (front ? -0.95 : -0.6)
  }
  for (const c of [8, 9]) {
    fk[c] = rear
    fkLift[c] = a.palps * (0.45 + tremble)
    fkFold[c] = a.palps * -0.3
  }
  // the left hind leg rubs the abdomen: swung back and up against its side, flicking fast
  const hind = 6
  const rub = Math.sin(u * 26)
  fk[hind] = flick
  fkYaw[hind] = -0.35 * a.legs
  fkLift[hind] = a.legs * (0.55 + 0.18 * rub)
  fkFold[hind] = a.legs * (0.7 + 0.15 * rub)
  return {
    ...FROZEN,
    bob: a.body * 0.03 * rear,
    pitch: a.body * 0.32 * rear,
    pitchX: rig.chains[6]!.root[0],
    pitchY: 0.08,
    abdLift: a.body * (-0.25 * rear + 0.08 * flick),
    abdYaw: a.body * 0.22 * flick,
    fk,
    fkYaw,
    fkLift,
    fkFold,
    chel: a.mouth * 0.12 * rear,
    chelPump: a.mouth * 0.4 * rear * Math.sin(u * 9),
    fang: a.mouth * rear,
  }
}

const qa = new THREE.Quaternion()
const qb = new THREE.Quaternion()
const vA = new THREE.Vector3()
const vB = new THREE.Vector3()
const vAxis = new THREE.Vector3()
const Y = new THREE.Vector3(0, 1, 0)
const Z = new THREE.Vector3(0, 0, 1)
/** the horizontal axis a chain (heading h) lifts about: + turns h upward */
const liftAxis = (h: V3) => vAxis.set(...norm(cross(h, UP)))
/** a horizontal direction's angle about +y (a turn about +y by θ adds θ) */
const yawOf = (x: number, z: number) => Math.atan2(-z, x)
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/**
 * Two-bone IK in a chain's own vertical plane: the femur (root → knee) and the rest of the leg (knee → foot, held at
 * its rest bend) reach the target `w` (from the root, root-local). Returns the yaw about y, the femur's lift and the
 * knee's fold from rest (the knee always up).
 */
function solveChain(ch: Chain, w: V3) {
  const h = ch.dir
  const ru = (p: V3) => (p[0] - ch.root[0]) * h[0] + (p[2] - ch.root[2]) * h[2]
  const ku = ru(ch.knee)
  const kv = ch.knee[1] - ch.root[1]
  const fu = ru(ch.foot)
  const fv = ch.foot[1] - ch.root[1]
  const L1 = Math.hypot(ku, kv)
  const L2 = Math.hypot(fu - ku, fv - kv)
  const law = (a: number, b: number, c: number) => Math.acos(Math.max(-1, Math.min(1, (a * a + b * b - c * c) / (2 * a * b))))
  const d0 = Math.hypot(fu, fv)
  const a0 = Math.atan2(kv, ku)
  const g0 = law(L1, L2, d0)
  const yaw = wrap(yawOf(w[0], w[2]) - yawOf(h[0], h[2]))
  const u = Math.hypot(w[0], w[2])
  const v = w[1]
  const d = Math.max(Math.abs(L1 - L2) + 1e-4, Math.min((L1 + L2) * 0.999, Math.hypot(u, v)))
  const alpha = Math.atan2(v, u) + law(L1, d, L2)
  const gamma = law(L1, L2, d)
  return { yaw, lift: alpha - a0, fold: g0 - gamma }
}

/** Sets the rig's bones (in BONES order) to a pose; the feet reach their targets by IK (see solveChain). */
export function applyPose(bones: THREE.Bone[], pose: AranaPose, chains: Chain[]) {
  const root = bones[0]!
  // the body pitched about (pitchX, pitchY) and bobbed
  qa.setFromAxisAngle(Z, pose.pitch)
  root.quaternion.copy(qa)
  vA.set(pose.pitchX, pose.pitchY, 0)
  root.position.copy(vA).sub(vB.copy(vA).applyQuaternion(qa))
  root.position.y += pose.bob
  const abd = bones[ABD_BONE]!
  abd.quaternion.setFromAxisAngle(Y, pose.abdYaw).multiply(qb.setFromAxisAngle(Z, -pose.abdLift))
  abd.scale.set(1 + (pose.breath - 1) * 0.6, pose.breath, pose.breath)
  // parting, the jaws also tip up a little, baring the mouth between them; the fangs swing down and forward
  bones[CHEL_BONE]!.quaternion.setFromAxisAngle(Y, -pose.chel).multiply(qb.setFromAxisAngle(Z, 0.2 * pose.chel + 0.1 * pose.chelPump))
  bones[CHEL_BONE + 1]!.quaternion.setFromAxisAngle(Y, pose.chel).multiply(qb.setFromAxisAngle(Z, 0.2 * pose.chel - 0.1 * pose.chelPump))
  bones[FANG_BONE]!.quaternion.setFromAxisAngle(Z, 2.0 * pose.fang)
  bones[FANG_BONE + 1]!.quaternion.setFromAxisAngle(Z, 2.0 * pose.fang)
  // the root's inverse, to bring each foot's target (world) into the body's frame
  qb.copy(qa).invert()
  for (let c = 0; c < chains.length; c++) {
    const ch = chains[c]!
    const off = pose.feet[c] ?? [0, 0, 0]
    vA.set(ch.foot[0] + off[0], ch.foot[1] + off[1], ch.foot[2] + off[2]).sub(root.position).applyQuaternion(qb)
    const ik = solveChain(ch, [vA.x - ch.root[0], vA.y - ch.root[1], vA.z - ch.root[2]])
    const k = pose.fk[c] ?? 0
    const yaw = ik.yaw * (1 - k) + (pose.fkYaw[c] ?? 0) * k
    const lift = ik.lift * (1 - k) + (pose.fkLift[c] ?? 0) * k
    const fold = ik.fold * (1 - k) + (pose.fkFold[c] ?? 0) * k
    const axis = liftAxis(ch.dir)
    const b = CHAIN_BONE + c * 3
    bones[b]!.quaternion.setFromAxisAngle(Y, yaw).multiply(qa.setFromAxisAngle(axis, lift))
    bones[b + 1]!.quaternion.setFromAxisAngle(axis, -fold)
    bones[b + 2]!.quaternion.setFromAxisAngle(axis, -0.4 * (pose.fkFold[c] ?? 0) * k)
  }
}

/** The blinks (every animal blinks): every 3–4 s at uneven gaps with the odd double blink, over one BLINK_PERIOD (s,
 * repeating); each closes quickly, holds a moment and opens slower. */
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
