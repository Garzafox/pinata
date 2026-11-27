// PROTOTYPE — el hipopótamo, the piñata hippo (a common hippopotamus), built procedurally once, standing, then posed by
// bones. Two ages (`stage`) and two coats (`coat`), every pairing built on its own:
//   stage   — adulto: the photos' proportions, a huge barrel on short thick columns, the head low and level in front of
//             the chest, eyes, ears and nostrils on one line along its top (withers 1.3, nose to rump 2.9).
//             cría: a toy calf, a 1.3× head with a shorter, rounder muzzle, a domed crown, a rounder barrel, slightly
//             longer legs for its size, bigger eyes; laid out at a calf's own size (CRIA_SIZE: withers ≈ 0.87, nose to
//             rump ≈ 1.6), never the adult scaled down: every layout length and blend is × the size, while the mesher's
//             cell, the mouth's cut, the ink, the tiles and the eye ring's width stay as they are (fewer tiles, never
//             smaller ones).
//   coat    — real: slate lavender-grey with pink round the eyes, the ear cups, the jowls and underneath, bright cuffs
//             and a collar. fiesta: a cobalt alebrije with marigold and fuchsia chevrons along the flank, marigold eye
//             rings and ears, a fuchsia blush, a pale turquoise underside. Its markings are laid out from the parts and
//             in tile rows, so they sit the same on both stages.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): barrel, shoulder, back, rump, belly and brisket masses, a
//             short thick neck, the head's parts (cranium, a broad deep muzzle, upper-lip pads swelling over the lower
//             jaw, nostril bumps, low brow mounds, deep jowls, the chin and a dewlap), small round disc ears with a sunk cup,
//             a flat paddle tail with a tassel, four short columns (unioned with each other by a tiny blend) on round
//             feet cut flat with four toenail pads each. Eye sockets in the brows and comma nostrils are carved in.
//             Hipopótamo space: +x forward, +y up (the ground is y = 0), +z its left; world units (the fox's).
//   mouth   — the tortuga's recipe for a wide gape: the lower jaw (the chin, the lower half of the lip pads and jowls,
//             the dewlap's front) is cut off the head along the mouth's surface (low along the muzzle, sweeping up and
//             back to a corner under and behind the eye) and meshed as a solid of its own on the jaw bone, hinged
//             behind the corners; closed the two meet flush and the seam is an inked line; open, the cut faces are a
//             ridged pink palate and a pink floor with a tongue, darkening to the throat; pink membranes close the
//             corners only. Ivory teeth (two long curved lower tusks, small incisors, short upper canines) are a mesh of
//             their own, seated in the jaws and hidden inside the upper lip when shut.
//   regions — a 3D grid of regions painted per part (body, a light underside, pink face rings and jowl blush, three
//             band colours, bare toenails and soles); ../paper/tileMaterial.ts lays paper tiles over it, one region per
//             tile. The mouth, the nostrils and the ear cups are ink (per fragment).
//   skin    — 15 bones (root, neck, head, jaw, both ears, tail, an upper and a lower bone per leg); softmax weights over
//             part groups, the nearest leg only; the throat's skin stretches with the jaw.
//   flaps   — sparse tile-sized paper flaps at the silhouette only: the back line, the rump and the tail.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** Paper tile size — the fox's paper (a bigger animal gets more tiles, never bigger ones). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size (the vaca's 0.0165, a little finer for the face). */
const MESH_H = 0.014
/** The body's simplification: about half a mesher cell, the normals weighed 3; only the lips' and the jaw's cut rims
 * are pinned (see buildHipopotamo). */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.007, weights: { normal: 3, ink: 3, planeBias: 4 } }

/** the age (?stage=): a grown hippo, a calf */
export type HipoStage = 'adulto' | 'cria'
export const STAGES: HipoStage[] = ['adulto', 'cria']
/** the coat (?variant=): the real one, the fiesta alebrije */
export type HipoCoat = 'real' | 'fiesta'
export const COATS: HipoCoat[] = ['real', 'fiesta']
/** the cría's layout length (× its own numbers, CRIA below, which are drawn near the adult's scale) */
const CRIA_SIZE = 0.68
/** the stage's size against the adulto's (the page frames its views and the shadow by it) */
export const stageSize = (stage: HipoStage) => (stage === 'cria' ? 0.64 : 1)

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
const dist3 = (x: number, y: number, z: number, c: V3) => Math.hypot(x - c[0], y - c[1], z - c[2])
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
/** smooth max (a carve) */
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k)
const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

// ── the shapes ──────────────────────────────────────────────────────────────
/** [x, y, radius] */
type N3 = [number, number, number]
interface Mass {
  name: string
  c: V3
  r: V3
  k: number
}
interface Shape {
  /** the body's masses (world), in blend order */
  masses: Mass[]
  /** the barrel (the flank's patterns and the back line's flaps are measured from it) */
  barrel: { c: V3; r: V3 }
  /** the neck's tube [x, y, r] (world) */
  neck: N3[]
  /** the head's centre (world) and its length (× the head-local numbers, whose head runs about x −0.5 … 0.5) */
  head: V3
  headK: number
  /** the muzzle's length (× the adulto's, measured forward from the eyes: < 1 a shorter, rounder muzzle) */
  muzzle: number
  /** the upper lip pads' and the jowls' size (× the adulto's) */
  pads: number
  jowl: number
  /** the cranium's size (× the adulto's) */
  dome: number
  /** legs: fore and hind x, z at the top, how much further out the feet stand (bowed out), the leg's spine [dx, y, r]
   * (top → wrist / hock → foot), the foot [radius, height] */
  foreX: number
  hindX: number
  foreZ: number
  hindZ: number
  splay: number
  fore: N3[]
  hind: N3[]
  foot: [number, number]
  /** the round upper arm and thigh masses (offset from the leg's top, radii) */
  arm: { at: V3; r: V3 }
  thigh: { at: V3; r: V3 }
  /** the tail's paddle [x, y, r] (world) and the tassel's size */
  tail: N3[]
  tassel: V3
  /** the eye's size, and the teeth's length (× the adulto's) */
  eye: number
  teeth: number
}

/** The adulto: withers 1.3, nose to rump 2.9, the back to the belly ≈ 0.75 of the withers, the legs showing
 * ≈ 0.23 below the belly, the head ≈ 0.28 of the body's length carried low and level, its crown below the withers. */
const ADULTO: Shape = {
  masses: [
    { name: 'barrel', c: [-0.2, 0.84, 0], r: [1.1, 0.46, 0.56], k: 0 },
    { name: 'shoulder', c: [0.38, 0.86, 0], r: [0.5, 0.44, 0.54], k: 0.25 },
    // the back, rising a little to the rump
    { name: 'barrel', c: [-0.55, 1.0, 0], r: [0.62, 0.32, 0.46], k: 0.24 },
    // the round rump, dropping almost vertically
    { name: 'rump', c: [-0.95, 0.88, 0], r: [0.48, 0.45, 0.5], k: 0.22 },
    { name: 'belly', c: [-0.22, 0.6, 0], r: [0.7, 0.31, 0.6], k: 0.22 },
    { name: 'chest', c: [0.62, 0.68, 0], r: [0.28, 0.36, 0.44], k: 0.2 },
  ],
  barrel: { c: [-0.2, 0.84, 0], r: [1.1, 0.46, 0.56] },
  neck: [
    [0.55, 0.85, 0.36],
    [0.74, 0.73, 0.3],
  ],
  head: [1.08, 0.84, 0],
  headK: 0.88,
  muzzle: 1,
  pads: 1,
  jowl: 1,
  dome: 1,
  foreX: 0.48,
  hindX: -0.9,
  foreZ: 0.33,
  hindZ: 0.33,
  splay: 0.035,
  fore: [
    [0, 0.72, 0.17],
    [0, 0.34, 0.155],
    [0.01, 0.1, 0.155],
  ],
  hind: [
    [0, 0.76, 0.19],
    [0.02, 0.36, 0.16],
    [0, 0.1, 0.155],
  ],
  foot: [0.17, 0.085],
  arm: { at: [0.02, -0.06, 0.03], r: [0.25, 0.3, 0.17] },
  thigh: { at: [0.0, -0.06, 0.04], r: [0.29, 0.34, 0.18] },
  tail: [
    [-1.38, 1.04, 0.055],
    [-1.48, 0.93, 0.05],
    [-1.52, 0.8, 0.042],
  ],
  tassel: [0.04, 0.055, 0.03],
  eye: 0.88,
  teeth: 1,
}

/** The cría: a toy calf (drawn at withers ≈ 1.28, nose to rump ≈ 2.3, built × CRIA_SIZE), a shorter, rounder barrel,
 * slightly longer legs, the head ≈ 0.39 of the body's length (1.3× the adulto's share) with a shorter, rounder muzzle,
 * a domed crown and bigger eyes (1.12× the adulto's for its head). */
const CRIA: Shape = {
  masses: [
    { name: 'barrel', c: [-0.1, 0.82, 0], r: [0.76, 0.46, 0.54], k: 0 },
    { name: 'shoulder', c: [0.27, 0.85, 0], r: [0.43, 0.42, 0.5], k: 0.25 },
    { name: 'barrel', c: [-0.32, 0.97, 0], r: [0.46, 0.31, 0.45], k: 0.24 },
    { name: 'rump', c: [-0.57, 0.86, 0], r: [0.42, 0.42, 0.48], k: 0.22 },
    { name: 'belly', c: [-0.12, 0.64, 0], r: [0.5, 0.31, 0.56], k: 0.22 },
    { name: 'chest', c: [0.42, 0.7, 0], r: [0.25, 0.34, 0.42], k: 0.2 },
  ],
  barrel: { c: [-0.1, 0.82, 0], r: [0.76, 0.46, 0.54] },
  neck: [
    [0.38, 0.87, 0.33],
    [0.55, 0.8, 0.28],
  ],
  head: [0.9, 0.9, 0],
  headK: 1.02,
  muzzle: 0.74,
  pads: 0.95,
  jowl: 0.9,
  dome: 1.16,
  foreX: 0.34,
  hindX: -0.58,
  foreZ: 0.3,
  hindZ: 0.3,
  splay: 0.03,
  fore: [
    [0, 0.75, 0.15],
    [0, 0.36, 0.14],
    [0.01, 0.1, 0.14],
  ],
  hind: [
    [0, 0.78, 0.165],
    [0.02, 0.38, 0.145],
    [0, 0.1, 0.14],
  ],
  foot: [0.152, 0.08],
  arm: { at: [0.02, -0.06, 0.03], r: [0.21, 0.27, 0.15] },
  thigh: { at: [0.0, -0.06, 0.04], r: [0.25, 0.3, 0.16] },
  tail: [
    [-0.96, 1.03, 0.05],
    [-1.05, 0.93, 0.045],
    [-1.09, 0.82, 0.038],
  ],
  tassel: [0.036, 0.05, 0.028],
  eye: 1.12,
  teeth: 0.62,
}

/** a layout at size k: every length and blend × k */
function sized(S: Shape, k: number): Shape {
  const v = (p: V3): V3 => mul(p, k)
  const n = (q: N3): N3 => [q[0] * k, q[1] * k, q[2] * k]
  return {
    ...S,
    masses: S.masses.map((m) => ({ ...m, c: v(m.c), r: v(m.r), k: m.k * k })),
    barrel: { c: v(S.barrel.c), r: v(S.barrel.r) },
    neck: S.neck.map(n),
    head: v(S.head),
    headK: S.headK * k,
    foreX: S.foreX * k,
    hindX: S.hindX * k,
    foreZ: S.foreZ * k,
    hindZ: S.hindZ * k,
    splay: S.splay * k,
    fore: S.fore.map(n),
    hind: S.hind.map(n),
    foot: [S.foot[0] * k, S.foot[1] * k],
    arm: { at: v(S.arm.at), r: v(S.arm.r) },
    thigh: { at: v(S.thigh.at), r: v(S.thigh.r) },
    tail: S.tail.map(n),
    tassel: v(S.tassel),
  }
}

// the head (head-local, the adulto's): x forward, y up, z the left; the head runs about x −0.5 … 0.5
const CRANIUM = { c: [-0.2, 0.04, 0] as V3, r: [0.3, 0.2, 0.25] as V3 }
/** the muzzle: a broad, deep rounded box as wide as the skull */
const MUZZLE = { c: [0.24, -0.05, 0] as V3, r: [0.27, 0.2, 0.25] as V3, k: 0.12 }
/** the upper lip pads, swelling over the lower jaw at the sides (their bottoms at the mouth's surface) */
const PAD = { c: [0.24, -0.1, 0.165] as V3, r: [0.24, 0.15, 0.18] as V3, k: 0.08 }
/** the nostrils' bumps on the front-top of the muzzle */
const NOSE_BUMP = { c: [0.39, 0.1, 0.085] as V3, r: [0.09, 0.065, 0.075] as V3, k: 0.07 }
/** The brow mounds the eyes sit in, about 0.45 of the head back from the nose: low, long front to back and blended
 * broadly into the head (a real hippo's raised brow of wrinkled skin round each eye, not a knob on it), their tops a
 * little over the forehead's line in profile. Each is placed from its eye (`eye`, head-local, the eye's centre on the
 * skin, facing EYE_FACE): its centre is where the ellipsoid's surface point facing EYE_FACE lands on the eye, so the
 * eye sits on the mound's own curve, as level all round as its radii allow. */
const BROW = { eye: [0.08, 0.21, 0.22] as V3, r: [0.21, 0.13, 0.11] as V3, k: 0.12 }
/** the way the eyes face: out to the side, a little ahead and a touch up (a hippo's look out over the water; both show
 * head-on over the muzzle) */
const EYE_FACE: V3 = [0.4, 0, 0.92]
/** the brow's radii (head-local): a bigger eye (the calf's) gets a broader brow, so its seat stays as level */
const browRadii = (eye: number): V3 => mul(BROW.r, Math.sqrt(eye / ADULTO.eye))
/** the eye's axis is the skin's normal, its rise held to this (where a fuller lower head tips the skin up): above it the
 * iris would look rolled up head-on */
const EYE_RISE = 0.15
/** the brow's centre (head-local, the left side's): back from its eye along the ellipsoid's normal there */
const browCentre = (eye: number): V3 => {
  const n = norm(EYE_FACE)
  const [a, b, c] = browRadii(eye)
  const q: V3 = [a * a * n[0], b * b * n[1], c * c * n[2]]
  const l = Math.sqrt(q[0] ** 2 / (a * a) + q[1] ** 2 / (b * b) + q[2] ** 2 / (c * c))
  return sub(BROW.eye, mul(q, 1 / l))
}
/** the deep jowls behind the mouth's corners */
const JOWL = { c: [-0.17, -0.12, 0.14] as V3, r: [0.26, 0.25, 0.16] as V3, k: 0.14 }
/** the lower jaw's chin, a little narrower than the lip pads (so they swell over it) */
const CHIN = { c: [0.13, -0.3, 0] as V3, r: [0.32, 0.11, 0.25] as V3, k: 0.07 }
/** the dewlap under the jaw, into the neck */
const DEWLAP = { c: [-0.22, -0.33, 0] as V3, r: [0.28, 0.15, 0.22] as V3, k: 0.12 }
/** the muzzle's parts are stretched or shortened (Shape.muzzle) forward of this head-local x */
const MUZ_X0 = 0.05
/** The ears (the oso's round ears, small): a disc flattened front to back, its centre `lift` over the crown's surface
 * (found from `base` straight up) at the back corners, a smaller disc sunk into its front as the cup. The disc's
 * radius is ≈ 0.07 of the head, so what shows is ≈ 0.12 of the head's length tall. */
const EAR = { base: [-0.27, 0, 0.18] as V3, dir: [-0.2, 1, 0.8] as V3, r: 0.072, up: 0.07, lift: 0.045, flat: 0.62 }
const EAR_CUP = { r: 0.64, front: 0.55, depth: 0.72, rise: 0.12 }

// ── the design: every number derived from the shape ───────────────────────────────────────────────────────────
/** the mouth (head-local): the lips' front, the low run along the muzzle's side at `low` (just under the lip pads)
 * back to `flat`, then sweeping up and back in a long curve (`curve`, the power of the rise) to the corner at
 * (`corner`, `cornerY`), under and behind the eye */
const MOUTH = { front: 0.44, flat: 0.13, corner: -0.1, cornerY: -0.03, curve: 1.7 }
/**
 * The lower jaw (the tortuga's): everything of the head under the mouth's surface (the line's height, and behind each
 * corner a straight run down and back to the hinge) and in front of its back face, a plane through the hinge `back`
 * rad down from straight ahead; the hinge `behind` and `below` the corners (head-local); `floor` the region's bottom
 * (head-local y). Cut off with a `fillet` (world) along the mouth, none behind the corners.
 */
const JAW = { behind: 0.06, below: 0.06, back: 1.68, floor: -0.62, bend: 0.07, fillet: 0.006 }
// (`bend`, THROAT and MEMBRANE.inset are the adulto's: × the layout's size; the fillet is the mesher's, as it is)
/** the throat stretches with the opening jaw: the jaw bone's share fades from all at the jaw's back face to none `len`
 * behind it, and from none at the mouth's surface to all `depth` under it (world) */
const THROAT = { len: 0.22, depth: 0.06 }

function design(stage: HipoStage) {
  /** the layout's size: every world length and blend below that isn't the paper's or the mesher's is × K */
  const K = stage === 'cria' ? CRIA_SIZE : 1
  const S = sized(stage === 'cria' ? CRIA : ADULTO, K)
  const HC = S.head
  const HK = S.headK
  /** head-local → hipopótamo space */
  const hat = (l: V3): V3 => add(HC, l, HK)
  const hr = (r: V3): V3 => mul(r, HK)
  /** hipopótamo space → head-local */
  const hlocal = (p: V3): V3 => mul(sub(p, HC), 1 / HK)
  /** a muzzle x, stretched by the shape's muzzle */
  const mx = (x: number) => (x > MUZ_X0 ? MUZ_X0 + (x - MUZ_X0) * S.muzzle : x)
  // the mouth's low run sits just under the lip pads' bottoms (bigger pads hang lower)
  const low = PAD.c[1] - PAD.r[1] * S.pads + 0.015
  const M = { front: mx(MOUTH.front), flat: mx(MOUTH.flat), corner: MOUTH.corner, cornerY: MOUTH.cornerY, low }
  const hinge: [number, number] = [M.corner - JAW.behind, M.cornerY - JAW.below]
  /** the mouth's surface: its head-local height at head-local x */
  const slitY = (x: number) => {
    if (x >= M.flat) return M.low
    if (x >= M.corner) {
      const t = (M.flat - x) / (M.flat - M.corner)
      return M.low + (M.cornerY - M.low) * t ** MOUTH.curve
    }
    const t = Math.min(1, (M.corner - x) / (M.corner - hinge[0]))
    return M.cornerY + (hinge[1] - M.cornerY) * t
  }
  return { K, S, HC, HK, hat, hr, hlocal, mx, M, hinge, slitY }
}
type Design = ReturnType<typeof design>

// ── shape ───────────────────────────────────────────────────────────────────
const LEGS = ['FL', 'FR', 'BL', 'BR'] as const
type LegKey = (typeof LEGS)[number]
const legSide = (k: LegKey) => (k === 'FL' || k === 'BL' ? 1 : -1)
const isFore = (k: LegKey) => k[0] === 'F'
/** the leg's spine: shoulder/hip → wrist/hock → foot (the lower bone turns at the middle point), bowed out a little */
function legPts(D: Design, k: LegKey): V3[] {
  const S = D.S
  const x = isFore(k) ? S.foreX : S.hindX
  const z = isFore(k) ? S.foreZ : S.hindZ
  const pts = isFore(k) ? S.fore : S.hind
  return pts.map(([dx, y], i): V3 => [x + dx, y, (z + (S.splay * i) / (pts.length - 1)) * legSide(k)])
}
const legR = (D: Design, k: LegKey) => (isFore(k) ? D.S.fore : D.S.hind).map(([, , r]) => r)
/** legs are unioned with each other this softly (no webs), and that union is blended onto the body by LEG_K */
const LEG_UNION_K = 0.008
const LEG_K = 0.1
/** the toenails: four pads round the foot's front, at these angles (rad from straight ahead) */
const NAILS = [-0.75, -0.25, 0.25, 0.75]

/** A leg: the short column (barely tapered), the round upper arm / thigh bulging as its own volume, the round foot a
 * little wider than the column with four toenail pads round its front, the sole cut flat on y = 0. */
function legPart(D: Design, k: LegKey): { leg: Part; nails: Part[] } {
  const pts = legPts(D, k)
  const col = tube(`leg${k}`, pts, legR(D, k), 0)
  const side = legSide(k)
  const M = isFore(k) ? D.S.arm : D.S.thigh
  const mass = ellipsoid('leg', add(pts[0]!, [M.at[0], M.at[1], M.at[2] * side]), M.r, 0)
  const [fr, fh] = D.S.foot
  const K = D.K
  const f = pts[pts.length - 1]!
  const foot = ellipsoid('foot', [f[0] + 0.012 * K, fh * 0.9, f[2]], [fr, fh, fr * 0.97], 0)
  const nails = NAILS.map((a) =>
    ellipsoid('nail', [f[0] + 0.012 * K + Math.cos(a) * fr * 0.92, fh * 0.5, f[2] + Math.sin(a) * fr * 0.92], mul([0.026, 0.034, 0.034], K), 0, [
      [Math.cos(a), 0, Math.sin(a)],
      [0, 1, 0],
      [-Math.sin(a), 0, Math.cos(a)],
    ]),
  )
  const leg: Part = {
    ...col,
    br: col.br + 0.25 * K,
    dist: (px, py, pz) => {
      let d = col.dist(px, py, pz)
      d = smin(d, mass.dist(px, py, pz), 0.12 * K)
      d = smin(d, foot.dist(px, py, pz), 0.06 * K)
      for (const n of nails) d = smin(d, n.dist(px, py, pz), 0.01 * K)
      return smax(d, -py, 0.01)
    },
  }
  return { leg, nails }
}

/** One ear: a round disc up and out off the crown's back corner, flattened front to back, its front cupped. */
interface Ear {
  part: Part
  solid: Part
  cup: Part
  base: V3
}
function earPart(D: Design, crown: Field, side: 1 | -1): Ear {
  const E = D.HK
  const base = hitSurface(crown, D.hat([EAR.base[0], EAR.base[1], EAR.base[2] * side]), [0, 1, 0]).p
  const d = norm([EAR.dir[0], EAR.dir[1], EAR.dir[2] * side])
  const fv = norm(tangent([1, 0, 0.35 * side], d))
  const lat = norm(cross(d, fv))
  const R = EAR.r * E
  const Ru = EAR.up * E
  const c = add(base, d, EAR.lift * E)
  const solid = ellipsoid(side === 1 ? 'earL' : 'earR', c, [Ru, R, R * EAR.flat], 0.04 * D.K, [d, lat, fv])
  const cupC = add(add(c, d, Ru * EAR_CUP.rise), fv, R * EAR.flat + R * EAR_CUP.front - R * EAR_CUP.depth)
  const cup = ellipsoid('cup', cupC, [Ru * EAR_CUP.r, R * EAR_CUP.r, R * EAR_CUP.front], 0, [d, lat, fv])
  return { part: { ...solid, dist: (x, y, z) => -smin(-solid.dist(x, y, z), cup.dist(x, y, z), 0.01 * D.K) }, solid, cup, base }
}

/** The head's parts (head-local, scaled by the shape's muzzle, pads, jowls and dome). */
function headParts(D: Design): Part[] {
  const { hat, hr, mx, S, K } = D
  const parts: Part[] = []
  const mz = (c: V3): V3 => [mx(c[0]), c[1], c[2]]
  const mr = (r: V3): V3 => [r[0] * S.muzzle, r[1], r[2]]
  parts.push(ellipsoid('cranium', hat(CRANIUM.c), hr(mul(CRANIUM.r, S.dome)), 0.14 * K))
  parts.push(ellipsoid('muzzle', hat(mz(MUZZLE.c)), hr(mr(MUZZLE.r)), MUZZLE.k * K))
  for (const side of [1, -1]) {
    const pc = mz(PAD.c)
    parts.push(ellipsoid('pad', hat([pc[0], pc[1], pc[2] * side]), hr(mul(mr(PAD.r), S.pads)), PAD.k * K))
  }
  for (const side of [1, -1]) parts.push(ellipsoid('jowl', hat([JOWL.c[0], JOWL.c[1], JOWL.c[2] * S.jowl * side]), hr(mul(JOWL.r, S.jowl)), JOWL.k * K))
  for (const side of [1, -1]) {
    const nc = mz(NOSE_BUMP.c)
    parts.push(ellipsoid('nose', hat([nc[0], nc[1], nc[2] * side]), hr(NOSE_BUMP.r), NOSE_BUMP.k * K))
  }
  const bc = browCentre(S.eye)
  for (const side of [1, -1]) parts.push(ellipsoid('brow', hat([bc[0], bc[1], bc[2] * side]), hr(browRadii(S.eye)), BROW.k * K))
  // the chin under the pads (its top a little under the mouth's surface; it drops with bigger pads)
  const cc = mz(CHIN.c)
  parts.push(ellipsoid('chin', hat([cc[0], D.M.low - 0.065, 0]), hr(mr(CHIN.r)), CHIN.k * K))
  parts.push(ellipsoid('dewlap', hat(DEWLAP.c), hr(mul(DEWLAP.r, 0.5 + 0.5 * S.jowl)), DEWLAP.k * K))
  return parts
}

/** Everything but the legs (blended on after, see hipoField); the ears among them. */
function bodyParts(D: Design): { all: Part[]; ears: [Ear, Ear] } {
  const S = D.S
  const all: Part[] = []
  for (const m of S.masses) all.push(ellipsoid(m.name, m.c, m.r, m.k))
  all.push(
    tube(
      'neck',
      S.neck.map(([x, y]): V3 => [x, y, 0]),
      S.neck.map(([, , r]) => r),
      0.16 * D.K,
    ),
  )
  all.push(...headParts(D))
  const crown = fieldOf(all)
  const ears: [Ear, Ear] = [earPart(D, crown, 1), earPart(D, crown, -1)]
  all.push(ears[0].part, ears[1].part)
  // the tail: a short paddle flattened side to side, with a tassel at its tip
  const T = S.tail
  const end = T[T.length - 1]!
  const paddle = tube(
    'tail',
    T.map(([x, y]): V3 => [x, y, 0]),
    T.map(([, , r]) => r),
    0.05 * D.K,
  )
  all.push(squashed(paddle, [T[1]![0], T[1]![1], 0], [0, 0, 1], 0.55))
  all.push(ellipsoid('tassel', [end[0] - 0.004, end[1] - S.tassel[1] * 0.75, 0], S.tassel, 0.025 * D.K))
  return { all, ears }
}

/** The body's field: the body parts in order, the legs unioned with each other (LEG_UNION_K), then that union
 * blended onto the body (LEG_K); both × the layout's size K. */
function hipoField(body: Part[], legs: Part[], K: number): Field {
  const b0 = fieldOf(body)
  return (x, y, z) => {
    const b = b0(x, y, z)
    let l = Infinity
    for (const p of legs) {
      if (dist3(x, y, z, p.bc) - p.br > Math.min(l, b + LEG_K * K)) continue
      l = smin(l, p.dist(x, y, z), LEG_UNION_K * K)
    }
    return smin(b, l, LEG_K * K)
  }
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['body', 'under', 'face', 'blush', 'band1', 'band2', 'band3', 'nail', 'sole'] as const
export type Region = (typeof REGIONS)[number]
/** regions without paper (plain colour): the toenails and the soles */
export const BARE_REGIONS: Region[] = ['nail', 'sole']

/** A colour scheme: the colours by region, the ear cups' ink and where the markings go (see regionOf). */
interface Scheme {
  colors: Record<Region, Rgb>
  /** the ear cups' and the eyelids' pink */
  cup: Rgb
  /** the ankle cuffs: whole rings on tile rows from `from` (rows from y = 0, the adulto's: × the layout's size,
   * rounded, so they start just over the foot on both stages), each band `rows` tall */
  cuffs: { colors: Region[]; from: number; rows: number }
  /** the collar behind the head: bands `cols` tiles wide each, from `gap` (× the layout's size) behind the head's back */
  collar: { colors: Region[]; cols: number; gap: number }
  /** chevrons along the flank (in the barrel's frame; the period and the width × the square root of the layout's
   * size, the width never under two tiles: the calf gets a few less, a little closer), or none */
  chevrons: { colors: Region[]; period: number; width: number; slope: number } | null
  /** the ears' outside: the body's colour or the face's (ear rings) */
  ear: Region
  tassel: Region
}
/** The real coat: slate lavender-grey, pink round the eyes, the ear cups, the jowls and underneath; fuchsia,
 * marigold and turquoise cuffs and a collar. */
const REAL: Scheme = {
  colors: {
    body: [0x7b, 0x77, 0x98],
    under: [0xe7, 0xa6, 0xb6],
    face: [0xe8, 0x9a, 0xac],
    blush: [0xd9, 0x8c, 0xa6],
    band1: [0xe8, 0x2a, 0x8a],
    band2: [0xfb, 0xb0, 0x1e],
    band3: [0x1c, 0xbd, 0xbd],
    nail: [0xef, 0xe2, 0xc4],
    sole: [0x3a, 0x33, 0x44],
  },
  cup: [0xe4, 0x84, 0x9a],
  cuffs: { colors: ['band1', 'band2', 'band3'], from: 6, rows: 2 },
  collar: { colors: ['band2', 'band1'], cols: 2, gap: 0.03 },
  chevrons: null,
  ear: 'body',
  tassel: 'band1',
}
/** The fiesta coat: an alebrije, a cobalt body with marigold and fuchsia chevrons along the flank, marigold rings round
 * the eyes and marigold ears, a fuchsia blush, a pale turquoise underside. */
const FIESTA: Scheme = {
  colors: {
    body: [0x2f, 0x58, 0xc4],
    under: [0x9a, 0xe4, 0xe0],
    face: [0xfb, 0xb0, 0x1e],
    blush: [0xee, 0x2c, 0x8e],
    band1: [0xee, 0x2c, 0x8e],
    band2: [0xfb, 0xb0, 0x1e],
    band3: [0x22, 0xc8, 0xc0],
    nail: [0xf6, 0xe6, 0xc2],
    sole: [0x24, 0x22, 0x3e],
  },
  cup: [0xee, 0x2c, 0x8e],
  cuffs: { colors: ['band2', 'band1', 'band3'], from: 6, rows: 2 },
  collar: { colors: ['band3', 'band2', 'band1'], cols: 2, gap: 0.03 },
  chevrons: { colors: ['band2', 'band1'], period: 0.24, width: 0.08, slope: 0.6 },
  ear: 'face',
  tassel: 'band2',
}
const SCHEMES: Record<HipoCoat, Scheme> = { real: REAL, fiesta: FIESTA }
export const hipoColors = (coat: HipoCoat) => SCHEMES[coat].colors
export const hipoPaper = (coat: HipoCoat): Paper => ({
  colors: REGIONS.map((r) => SCHEMES[coat].colors[r]),
  tileW: TILE_W,
  tileH: TILE_H,
  vox: VOX,
})

const UNDER_NAMES = new Set(['barrel', 'belly', 'chest', 'shoulder', 'rump'])
const HEAD_NAMES = new Set(['cranium', 'muzzle', 'pad', 'jowl', 'nose', 'brow', 'chin', 'dewlap'])
/** An eye's ring of the face colour: every head tile nearer than `r` to `c` (the eye's centre on the skin), so it
 * follows the distance to the eye, not the parts: a calm round ring the same for every coat. */
interface EyeRing {
  c: V3
  r: number
}

/** The fiesta's chevrons along the flank at (x, y), pointing forward, in the barrel's frame: whole ones only, the first
 * with its tip two tiles behind the collar and the rest back from it while a whole chevron, arms and all, fits before
 * the rump (period and width nearly fixed lengths: the adulto gets six, the cría three). They run on over the round
 * upper arm and thigh masses, so an arm crossing the thigh isn't cut off. */
function chevronAt(D: Design, C: Scheme, x: number, y: number): Region | null {
  const V = C.chevrons
  if (!V) return null
  const B = D.S.barrel
  const v = (y - B.c[1]) / B.r[1]
  const u = (x - B.c[0]) / B.r[0]
  if (!(v > -0.5 && v < 0.62 && u > -0.95 && u < 0.62)) return null
  const sk = Math.sqrt(D.K)
  const period = V.period * sk
  const width = Math.max(2 * TILE_W, V.width * sk)
  const front = D.HC[0] - 0.42 * D.HK - C.collar.gap * D.K - C.collar.cols * TILE_W * C.collar.colors.length - 2 * TILE_W
  const rear = B.c[0] - 0.95 * B.r[0] + width + V.slope * 0.56 * B.r[1]
  const w = x + V.slope * Math.abs(y - (B.c[1] + 0.06 * B.r[1]))
  // which chevron, 0 the front one: chevron j covers w in (tip − width, tip], tip = front − j·period
  const j = Math.floor((front - w) / period)
  const tip = front - j * period
  return j >= 0 && tip > rear && w > tip - width ? V.colors[j % V.colors.length]! : null
}

/** Region layout. `jit` is ±half a tile per region cell, for the edges that step. */
function regionOf(D: Design, C: Scheme, rings: EyeRing[], part: Part, p: V3, jit: number): Region {
  const name = part.name
  const [x, y] = p
  if (name === 'nail') return 'nail'
  if (name.startsWith('leg') || name === 'foot') {
    if (y < 0.02) return 'sole'
    const K = C.cuffs
    const from = Math.round(K.from * D.K)
    const row = Math.floor((y / TILE_H - from) / K.rows)
    if (y >= from * TILE_H && row < K.colors.length) return K.colors[row]!
    // the round upper arm and thigh (part of the leg's part) carry the flank's chevrons on
    return (name !== 'foot' && chevronAt(D, C, x, y)) || 'body'
  }
  if (name === 'earL' || name === 'earR') return C.ear
  if (name === 'tassel') return C.tassel
  if (name === 'tail') return 'body'
  // the rings round the eyes (a little jitter, so the ring's edge steps by tiles but stays round)
  if (HEAD_NAMES.has(name)) for (const g of rings) if (dist3(p[0], p[1], p[2], g.c) < g.r + jit * EYE_RING.jit) return 'face'
  const l = D.hlocal(p)
  // the collar behind the head, over every part it crosses (a ring round the body's front, whole)
  const back = D.HC[0] - 0.42 * D.HK - C.collar.gap * D.K
  const band = C.collar.cols * TILE_W
  if (x < back && x > back - band * C.collar.colors.length) {
    const i = Math.min(C.collar.colors.length - 1, Math.floor((back - x) / band))
    return C.collar.colors[i]!
  }
  if (HEAD_NAMES.has(name)) {
    // the throat, the dewlap and the chin's underside light; the jowls' lower half blushing
    if (name === 'dewlap' && l[1] < -0.4 + jit * 0.5 && l[0] < -0.08) return 'under'
    if (name === 'jowl') {
      // a round patch on the jowl's outer side (not seen head-on round the muzzle)
      const J = D.S.jowl
      const nx = (l[0] - JOWL.c[0]) / (JOWL.r[0] * J)
      const ny = (l[1] - JOWL.c[1]) / (JOWL.r[1] * J)
      const nz = (Math.abs(l[2]) - JOWL.c[2] * J) / (JOWL.r[2] * J)
      if (nz > 0.25 && Math.hypot(nx + 0.05, (ny + 0.1 + jit * 1.5) * 1.2) < 0.6 / J) return 'blush'
    }
    return 'body'
  }
  const B = D.S.barrel
  // the light underside: the belly's lower half, a rounded patch between the legs (in the barrel's frame)
  // (an arch: the top of a big ellipse whose centre sits under the belly, so its edge curves down toward the legs)
  const ux = (x - B.c[0]) / (B.r[0] * 0.68)
  const bottom = B.c[1] - B.r[1] * 0.95
  if (UNDER_NAMES.has(name) && ux * ux + ((y + jit * 0.3 - (bottom - 0.6 * B.r[1])) / (B.r[1] * 1.05)) ** 2 < 1) return 'under'
  // chevrons along the flank
  if (UNDER_NAMES.has(name)) return chevronAt(D, C, x, y) ?? 'body'
  return 'body'
}

function paint(D: Design, C: Scheme, rings: EyeRing[], f: Field, parts: Part[], min: V3, dims: V3): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  // blocks of B³ cells far from every surface are skipped (the field is sampled once per block)
  const B = 4
  const reach = VOX * 5 + VOX * B * 0.87
  const bi = Math.ceil(ni / B)
  const bj = Math.ceil(nj / B)
  const near = new Uint8Array(bi * bj * Math.ceil(nk / B))
  for (let k = 0; k < nk; k += B)
    for (let j = 0; j < nj; j += B)
      for (let i = 0; i < ni; i += B) {
        const p: V3 = [min[0] + (i + B / 2) * VOX, min[1] + (j + B / 2) * VOX, min[2] + (k + B / 2) * VOX]
        near[i / B + bi * (j / B + bj * (k / B))] = Math.abs(f(...p)) < reach ? 1 : 0
      }
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        if (!near[Math.floor(i / B) + bi * (Math.floor(j / B) + bj * Math.floor(k / B))]) continue
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        let best = VOX * 5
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
        const jit = (hash(i, j, k, 1) - 0.5) * TILE_H
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(D, C, rings, part, p, jit))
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
/** root · neck · head · jaw · ears · tail · upper legs · lower legs (wrists / hocks) */
export const BONES = ['root', 'neck', 'head', 'jaw', 'earL', 'earR', 'tail', 'upFL', 'upFR', 'upBL', 'upBR', 'lowFL', 'lowFR', 'lowBL', 'lowBR'] as const
export const NECK_BONE = 1
export const HEAD_BONE = 2
export const JAW_BONE = 3
export const EAR_BONES = [4, 5] as const
export const TAIL_BONE = 6
export const UP_BONE = 7
export const LOW_BONE = 11
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 2, 2, 0, 0, 0, 0, 0, 7, 8, 9, 10]
/** the neck's pivot (high in the shoulders, at the withers: the hippo's head tips down from there) and the head's (the
 * poll, behind the skull) */
const NECK_PIVOT = (D: Design): V3 => [D.S.neck[0]![0] - 0.12 * D.K, D.S.neck[0]![1] + 0.08 * D.K, 0]
const POLL = (D: Design): V3 => D.hat([-0.32, 0.05, 0])

/** skinning groups: parts that move together */
const GROUP_OF: Record<string, number> = {
  barrel: 0,
  belly: 0,
  shoulder: 0,
  rump: 0,
  chest: 0,
  neck: 1,
  cranium: 2,
  muzzle: 2,
  pad: 2,
  jowl: 2,
  nose: 2,
  brow: 2,
  chin: 2,
  dewlap: 2,
  earL: 3,
  earR: 4,
  tail: 5,
  tassel: 5,
  ...Object.fromEntries(LEGS.map((k, i) => [`leg${k}`, 6 + i] as const)),
}
const GROUPS = 10
/** the skin's softness between groups (the adulto's; × the layout's size) */
const SKIN_TAU = 0.04

/** Bone weights for a rest-pose point; `jawShare` is how much of the head's weight the jaw takes there. */
function skinner(D: Design, parts: Part[], legs: Part[], jawShare: (p: V3) => number) {
  const d = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const e = new Float64Array(GROUPS)
  const a = NECK_PIVOT(D)
  const b = POLL(D)
  const ndir = norm(sub(b, a))
  const nlen = len(sub(b, a))
  const knees = LEGS.map((k) => legPts(D, k)[1]![1])
  const tau = SKIN_TAU * D.K
  return (p: V3): Float64Array => {
    d.fill(Infinity)
    for (const q of parts) {
      const g = GROUP_OF[q.name]
      if (g === undefined) continue
      if (dist3(...p, q.bc) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
    }
    for (const [i, q] of legs.entries()) d[6 + i] = dist3(...p, q.bc) - q.br > 0.3 ? Infinity : q.dist(...p)
    // only the nearest leg counts (no webs between legs)
    let leg = 6
    for (let g = 7; g < 10; g++) if (d[g]! < d[leg]!) leg = g
    for (let g = 6; g < 10; g++) if (g !== leg) d[g] = Infinity
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / tau)
    for (let g = 0; g < GROUPS; g++) e[g] = e[g]! / sum
    // the body's, the neck's and the head's shares by how far along the neck the point is
    const bnh = e[0]! + e[1]! + e[2]!
    const s = dot(sub(p, a), ndir) / nlen
    const toNeck = smooth(-0.15, 0.4, s)
    const headOwn = e[2]! / (bnh || 1)
    const head = Math.max(smooth(0.95, 1.2, s), headOwn * smooth(0.55, 0.9, s))
    w.fill(0)
    w[0] = bnh * (1 - toNeck) * (1 - head)
    w[NECK_BONE] = bnh * toNeck * (1 - head)
    w[HEAD_BONE] = bnh * head
    w[EAR_BONES[0]] = e[3]!
    w[EAR_BONES[1]] = e[4]!
    w[TAIL_BONE] = e[5]!
    // each leg splits between its upper and lower bone at the wrist / hock
    for (let i = 0; i < 4; i++) {
      const lw = e[6 + i]!
      const ky = knees[i]!
      const lo = smooth(ky + 0.07 * D.K, ky - 0.07 * D.K, p[1])
      w[UP_BONE + i] = lw * (1 - lo)
      w[LOW_BONE + i] = lw * lo
    }
    // the jaw: its share of the head's weight (the lower jaw's solid, and the throat stretching with it)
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
      wt[v * 4 + j] = w[order[j]!]! / (s || 1)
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
/** how deep the eye sits in its socket and the socket's crater (× eye scale; the oso's seating) */
const EYE_SINK = 0.034
const SOCKET = { out: -0.0045, r: 0.0588, k: 0.01 }
/** the face-coloured ring round each eye: from the eye's centre on the skin out past the socket by `width` (world:
 * about a tile's width, so 1–2 tiles all round: a stepped round ring), its edge jittered by `jit` of a tile row (none:
 * jitter frayed the thin ring into loose tiles). Wider (0.044) read as a square patch, narrower broke up. */
const EYE_RING = { width: 0.034, jit: 0 }
/** Round each eye the tiles lean to the eye's own plane (the one it faces most, `planeBias` + `bias` on it), full out
 * to `near` past the ring and fading by `far`: on the brow's curve the planes tie and the ring's edge frayed into loose
 * tiles. Only a nudge: at 0.4 the tiles held the side plane where the skin faced ahead and stood as stretched strips
 * head-on. */
const EYE_PLANE = { bias: 0.15, near: 0.02, far: 0.07 }
/** the nostrils: comma slits on the bumps' tops, slanting back and out (world sizes at the adulto's head; × the head) */
const NOSTRIL = { r: [0.036, 0.013, 0.026] as V3, tail: 0.024 }
/** The ink values (see hipoInk): the mouth's inside from the lips back to the throat, the palate's ridges' step, the
 * tongue, the ear cups. */
const INK = { front: -0.33, back: -1.12, ridge: 0.16, tongue: -3, cup: -5 }
/** the palate's ridges: crosswise every `step` (head-local) over its front `reach` */
const RIDGES = { step: 0.055, reach: 0.34, w: 0.42 }
/** the tongue: a soft lump on the floor behind the lips (head-local, from the mouth's front and its low run) */
const TONGUE = { back: 0.24, down: 0.05, r: [0.24, 0.07, 0.15] as V3 }
/** the corners' membranes: inset (world) from the lips' outer skin, and how far forward of the corner they reach (as
 * a share of the way to the end of the curve) */
const MEMBRANE = { inset: 0.035, reach: 0.75, steps: 10, runSteps: 4 }
/** sRGB: the membranes' rose just behind the lips, darkening back to the corners and down to the hinge; the top row
 * (under the upper lip) `top` of the way darker */
const MEMBRANE_SHADE: { front: Rgb; corner: Rgb; hinge: Rgb; top: number } = { front: [0xd8, 0x74, 0x8c], corner: [0x9a, 0x3c, 0x58], hinge: [0x4a, 0x16, 0x26], top: 0.35 }
/** sRGB bytes → linear 0–1 (a vertex colour) */
const linear = (c: number) => {
  const v = c / 255
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}
/** The ink bands: the mouth's line (dark plum, a darker core) and the nostrils; the mouth's inside from a pale pink at
 * the lips through rose to a dark plum throat; the tongue; the ear cups (the scheme's). */
export function hipoInk(coat: HipoCoat): Ink {
  return [
    { below: 0.0028, color: [0x5a, 0x24, 0x34] },
    { below: -0.0045, color: [0x2a, 0x0e, 0x16] },
    { below: -0.3, color: [0xf6, 0xb4, 0xc0] },
    { below: -0.45, color: [0xee, 0x9a, 0xac] },
    { below: -0.6, color: [0xde, 0x7e, 0x94] },
    { below: -0.75, color: [0xc2, 0x5e, 0x78] },
    { below: -0.9, color: [0x96, 0x3e, 0x58] },
    { below: -1.05, color: [0x5a, 0x1e, 0x30] },
    { below: -2.5, color: [0xf0, 0x7c, 0x94] },
    { below: -4.5, color: SCHEMES[coat].cup },
  ]
}
/** the mouth's line: the amount added to the distance from it (see tileMaterial's `line`) */
const MOUTH_LINE = -0.0045
const MOUTH_STEPS = 96
const MOUTH_SMOOTH = 10

/** Eyes, nostrils and mouth, placed on the plain body field `f`; `whole` carves the sockets and nostrils, `head` cuts
 * the lower jaw off that, `jaw` is the lower jaw alone with the tongue; `inkAt`, `lineAt` colour them; `cheek` the
 * corners' membranes. */
function face(D: Design, f: Field, eyeScale: number, ears: [Ear, Ear]) {
  const { hat, hlocal, HK, HC, M, hinge, slitY, K } = D
  const S = eyeScale
  const R = HK * 0.75 + 0.12 * K
  const nearHead = (x: number, y: number, z: number) => dist3(x, y, z, HC) < R
  // each eye where a ray from its brow's centre through the brow's eye point meets the skin, facing the skin's normal
  // there (the eye's axis is the skin's own, so its seat is level all round: no side of the rim lower than the others)
  const bc = browCentre(D.S.eye)
  const seats = [1, -1].map((side) => {
    const from = hat([bc[0], bc[1], bc[2] * side])
    const to = hat([BROW.eye[0], BROW.eye[1], BROW.eye[2] * side])
    return hitSurface(f, from, sub(to, from))
  })
  const eyes: EyeSpec[] = seats.map(({ p, n: skin }) => {
    const n = norm([skin[0], Math.min(skin[1], EYE_RISE), skin[2]])
    return { p: add(p, n, -EYE_SINK * S), n, up: [0, 1, 0], fwd: [1, 0, 0] }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET.out) * S), r: SOCKET.r * S }))
  const rings: EyeRing[] = seats.map(({ p }) => ({ c: p, r: SOCKET.r * S + EYE_RING.width }))

  // the nostrils: a comma on each bump's top, slanting back and out
  const nostrils: Part[] = []
  const nk = HK / 0.8
  for (const side of [1, -1]) {
    const nc = D.mx(NOSE_BUMP.c[0])
    const { p, n } = hitSurface(f, hat([nc, NOSE_BUMP.c[1] - 0.06, NOSE_BUMP.c[2] * side]), [0.4, 1, 0.1 * side])
    const along = norm(tangent([-0.55, 0, 0.85 * side], n))
    const across = norm(cross(n, along))
    const c = add(p, n, 0.004)
    nostrils.push(ellipsoid('nostril', c, mul(NOSTRIL.r, nk), 0, [along, across, n]))
    // the comma's tail, curling forward and in at the front end
    nostrils.push(ellipsoid('nostril', add(add(c, along, -NOSTRIL.tail * nk), across, 0.008 * side * nk), mul(NOSTRIL.r, 0.62 * nk), 0, [along, across, n]))
  }

  /** the face carved into a field, the jaw still on: the sockets and the nostrils */
  const whole =
    (base: Field): Field =>
    (x, y, z) => {
      let d = base(x, y, z)
      if (!nearHead(x, y, z)) return d
      for (const s of sockets) if (dist3(x, y, z, s.c) < s.r + 0.05) d = smax(d, -(dist3(x, y, z, s.c) - s.r), SOCKET.k)
      for (const o of nostrils) if (dist3(x, y, z, o.bc) < o.br + 0.03) d = smax(d, -o.dist(x, y, z), 0.006)
      return d
    }
  const wholeF = whole(f)

  // the back face's normal (pointing forward, out of the jaw's back)
  const backN: [number, number] = [Math.sin(JAW.back), Math.cos(JAW.back)]
  /** how far (head-local) under the mouth's surface, and in front of the back face */
  const jawDepths = (p: V3): [number, number] => {
    const l = hlocal(p)
    return [slitY(l[0]) - l[1], (l[0] - hinge[0]) * backN[0] + (l[1] - hinge[1]) * backN[1]]
  }
  /** the lower jaw's region (signed world distance, < 0 inside): under the mouth's surface, in front of its back face,
   * above its floor */
  const jawRegion = (p: V3) => {
    const [under, front] = jawDepths(p)
    const l1 = (p[1] - HC[1]) / HK
    return Math.max(-under, -front, JAW.floor - l1) * HK
  }
  /** the cut's fillet: along the mouth in front of the corners, none behind them */
  const filletAt = (p: V3) => JAW.fillet * smooth(M.corner - 0.012, M.corner + 0.01, hlocal(p)[0])
  const tongue = ellipsoid('tongue', hat([M.front - TONGUE.back, M.low - TONGUE.down, 0]), D.hr([TONGUE.r[0] * D.S.muzzle, TONGUE.r[1], TONGUE.r[2]]), 0)
  /** the head and body: the carved field with the lower jaw cut away (its cut face is the palate) */
  const head = (base: Field): Field => {
    const w = whole(base)
    return (x, y, z) => {
      const d = w(x, y, z)
      if (!nearHead(x, y, z)) return d
      const p: V3 = [x, y, z]
      return -smin(-d, jawRegion(p), filletAt(p))
    }
  }
  /** the lower jaw alone: the carved field inside the jaw's region, with the tongue on its floor (inside the lips) */
  const jaw = (base: Field): Field => {
    const w = whole(base)
    return (x, y, z) => {
      const d = w(x, y, z)
      const p: V3 = [x, y, z]
      const j = -smin(-d, -jawRegion(p), filletAt(p))
      return Math.min(j, Math.max(tongue.dist(x, y, z), d + 0.02))
    }
  }

  // the mouth's line: along the left side from the corner to the end of the low run, round the muzzle's front, back
  // along the right side; each point where the mouth's surface meets the skin
  const rough: V3[] = []
  const SIDE_STEPS = 16
  const sideLine = (side: number) => {
    const out: V3[] = []
    for (let i = 0; i <= SIDE_STEPS; i++) {
      const x = M.corner + ((M.flat - M.corner) * i) / SIDE_STEPS
      out.push(hitSurface(f, hat([x, slitY(x), 0]), [0, 0, side], 1.2).p)
    }
    return out
  }
  rough.push(...sideLine(1))
  const FRONT_STEPS = 20
  for (let j = 1; j < FRONT_STEPS; j++) {
    const th = (Math.PI / 2) * (1 - (2 * j) / FRONT_STEPS)
    rough.push(hitSurface(f, hat([M.flat, M.low, 0]), [Math.cos(th), 0, Math.sin(th)], 1.2).p)
  }
  rough.push(...sideLine(-1).reverse())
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
  for (let pass = 0; pass < MOUTH_SMOOTH; pass++) line = line.map((p, i) => (i === 0 || i === line.length - 1 ? p : snap(add(mul(p, 0.5), add(line[i - 1]!, line[i + 1]!), 0.25))))
  const normals = line.map((p) => norm(gradient(f, ...p)))
  const mouthC: V3 = mul(
    line.reduce((a, q) => add(a, q), [0, 0, 0] as V3),
    1 / line.length,
  )
  const mouthR = Math.max(...line.map((q) => len(sub(q, mouthC)))) + 0.06
  /** The mouth's ink line at p (see tileMaterial's `line`): the offset to the nearest point of the line along the
   * surface, and the taper there (fading out at the corners). */
  const lineAt = (p: V3): [number, number, number, number] => {
    if (len(sub(p, mouthC)) > mouthR) return [0.1, 0, 0, 0]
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
      const u = (i + k) / (line.length - 1)
      const fade = 0.004 * (1 - smooth(0, 0.05, Math.min(u, 1 - u)))
      best = [t[0], t[1], t[2], MOUTH_LINE + fade]
    }
    return best
  }

  /** The face's ink at a vertex of the head's mesh (`jawMesh` false) or the jaw's: on the cut faces (the palate, the
   * floor) the mouth's inside, paler at the lips and darker back toward the throat, with ridges across the palate; the
   * tongue; the nostrils (darkest deepest in); the ear cups. */
  const inkAt = (p: V3, jawMesh: boolean) => {
    for (const e of ears) if (dist3(...p, e.cup.bc) < e.cup.br + 0.02 && e.cup.dist(...p) < 0.004 && e.solid.dist(...p) < 0.004) return INK.cup
    if (!nearHead(...p)) return 1
    const w = wholeF(...p)
    const [under] = jawDepths(p)
    if (w < -0.004 && Math.abs(jawRegion(p)) < 0.012 && Math.abs(under) * HK < 0.012) {
      if (jawMesh && tongue.dist(...p) < 0.006) return INK.tongue
      const l = hlocal(p)
      const back = smooth(M.front - 0.05, hinge[0] + 0.05, l[0])
      let v = INK.front + (INK.back - INK.front) * back ** 1.2
      if (!jawMesh) {
        // the palate's ridges, crosswise over its front
        const from = M.front - l[0]
        if (from > 0.04 && from < RIDGES.reach && Math.abs(l[2]) < RIDGES.w) v -= INK.ridge * (Math.floor(from / RIDGES.step) % 2)
      }
      return v
    }
    if (jawMesh && w < -0.006 && tongue.dist(...p) < 0.006) return INK.tongue
    let o = 1
    for (const q of nostrils) if (dist3(...p, q.bc) < q.br + 0.03) o = Math.min(o, q.dist(...p))
    if (o < 0.012) {
      const depth = Math.max(0, -f(...p))
      return 0.006 - depth * 1.6 + Math.max(0, o) * 0.5
    }
    return 1
  }
  /** on the lips' or the jaw's cut rim (pinned when simplifying) */
  const rim = (p: V3) => nearHead(...p) && Math.abs(jawRegion(p)) < 0.014 && wholeF(...p) > -0.025

  // the corners' membranes: from the hinge up to the corner and forward along the curve, inset from the skin onto the
  // mouth's surface; closed they have no height, open the top row stays on the head and the bottom row goes with the
  // jaw, less of it toward the front end (so each is a web in the corner, open in front)
  const cheek = { pts: [] as V3[], tris: [] as number[], colors: [] as number[], open: [] as number[] }
  const MB = MEMBRANE
  const endX = M.corner + (M.flat - M.corner) * MB.reach
  for (const side of [1, -1]) {
    const base = cheek.pts.length
    const n = MB.runSteps + MB.steps + 1
    for (let i = 0; i < n; i++) {
      // the run from the hinge to the corner, then forward along the curve
      const x = i < MB.runSteps ? hinge[0] + ((M.corner - hinge[0]) * i) / MB.runSteps : M.corner + ((endX - M.corner) * (i - MB.runSteps)) / MB.steps
      const y = slitY(x)
      const hit = hitSurface(f, hat([x, y, 0]), [0, 0, side], 1.2).p
      const p: V3 = [hit[0], HC[1] + y * HK, hit[2] - side * MB.inset * K]
      cheek.pts.push(p, p)
      const t = i < MB.runSteps ? 0 : (i - MB.runSteps) / MB.steps
      const run = i < MB.runSteps ? 1 - i / MB.runSteps : 0
      // the share of the jaw's opening the bottom row takes: all at the corner, none at the front end
      cheek.open.push(0, 1 - smooth(0.3, 1, t))
      const S2 = MEMBRANE_SHADE
      const c = [0, 1, 2].map((ch) => {
        const toFront = S2.corner[ch]! + (S2.front[ch]! - S2.corner[ch]!) * smooth(0, 1, t)
        return toFront + (S2.hinge[ch]! - toFront) * run
      })
      cheek.colors.push(...c.map((v, ch) => linear(v + (S2.hinge[ch]! - v) * S2.top)), ...c.map(linear))
    }
    for (let j = 0; j < n - 1; j++) {
      const [a0, a1, b0, b1] = [base + 2 * j, base + 2 * j + 1, base + 2 * j + 2, base + 2 * j + 3]
      cheek.tris.push(a0, b0, a1, a1, b0, b1)
    }
  }

  /** the jaw bone's share at a rest-pose point of the body's throat (THROAT): none above the mouth's surface */
  const throatWeight = (p: V3) => {
    if (!nearHead(...p)) return 0
    const [under, front] = jawDepths(p)
    return smooth(-THROAT.len * K, 0, front * HK) * smooth(0, THROAT.depth * K, under * HK)
  }
  /** the jaw bone's share at a rest-pose point of the lower jaw: all of it past `JAW.bend` in front of the back face,
   * and toward the back face as much as the throat's there, so the two meet */
  const jawWeight = (p: V3) => {
    const [under, front] = jawDepths(p)
    return Math.max(smooth(0, JAW.bend * K, front * HK), smooth(0, THROAT.depth * K, under * HK))
  }
  /** the box the lower jaw lies in (world) */
  const jawBox = (): { min: V3; max: V3 } => {
    const corners: V3[] = []
    for (const x of [hinge[0] - 0.12, M.front + 0.12]) for (const y of [JAW.floor - 0.02, M.cornerY + 0.06]) for (const z of [-0.5, 0.5]) corners.push(hat([x, y, z]))
    return { min: [0, 1, 2].map((a) => Math.min(...corners.map((c) => c[a]!))) as V3, max: [0, 1, 2].map((a) => Math.max(...corners.map((c) => c[a]!))) as V3 }
  }
  return { eyes, rings, whole, head, jaw, inkAt, lineAt, rim, cheek, throatWeight, jawWeight, jawBox, line, hinge: hat([hinge[0], hinge[1], 0]) }
}

// ── teeth ───────────────────────────────────────────────────────────────────
/** A tooth (head-local): from its root (buried in its jaw) through a bend to its tip, its root radius, which jaw. */
interface ToothSpec {
  root: V3
  bend: V3
  tip: V3
  r: number
  lower: boolean
}
/** The teeth (head-local, the adulto's muzzle; mirrored per side): the lower tusks at the jaw's front corners, standing up and
 * curving back, their tips seated inside the upper lip pads when shut; four small lower incisors pointing forward and
 * up; short upper canines hanging from the palate into the lower jaw when shut. Lengths × Shape.teeth about the root. */
const TEETH: ToothSpec[] = [
  { root: [0.27, -0.3, 0.1], bend: [0.285, -0.17, 0.13], tip: [0.24, -0.04, 0.135], r: 0.032, lower: true },
  { root: [0.33, -0.3, 0.035], bend: [0.37, -0.26, 0.035], tip: [0.395, -0.215, 0.035], r: 0.016, lower: true },
  { root: [0.31, -0.3, 0.095], bend: [0.35, -0.26, 0.098], tip: [0.375, -0.215, 0.1], r: 0.016, lower: true },
  { root: [0.2, -0.14, 0.17], bend: [0.2, -0.22, 0.172], tip: [0.21, -0.3, 0.17], r: 0.024, lower: false },
]
const TOOTH_SIDES = 9
const TOOTH_RINGS = 8

/** The teeth as one mesh: each a tapered tube along a quadratic curve, closed to a point at the tip. */
function teethGeometry(D: Design): THREE.BufferGeometry {
  const pos: number[] = []
  const idx: number[] = []
  const bone: number[] = []
  const { S, hat, mx, M } = D
  // the lower teeth sit under the mouth's surface (the low run moves with the pads); the shape's teeth length scales
  // each from its root
  const drop = M.low - -0.235
  for (const t of TEETH)
    for (const side of [1, -1]) {
      const place = (q: V3, k: number): V3 => {
        const r = t.root
        const v: V3 = [r[0] + (q[0] - r[0]) * k, r[1] + (q[1] - r[1]) * k, r[2] + (q[2] - r[2]) * k]
        return hat([mx(v[0]), v[1] + (t.lower ? drop : drop * 0.5), v[2] * side])
      }
      const p0 = place(t.root, 1)
      const p1 = place(t.bend, S.teeth)
      const p2 = place(t.tip, S.teeth)
      const rad = t.r * D.HK * (0.75 + 0.25 * S.teeth)
      const at = (u: number): V3 => add(add(mul(p0, (1 - u) ** 2), p1, 2 * u * (1 - u)), p2, u * u)
      const base = pos.length / 3
      for (let i = 0; i <= TOOTH_RINGS; i++) {
        const u = i / TOOTH_RINGS
        const c = at(u)
        const d = norm(sub(at(Math.min(1, u + 0.02)), at(Math.max(0, u - 0.02))))
        const a = norm(cross(d, Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]))
        const b = cross(d, a)
        const r = i === TOOTH_RINGS ? 0 : rad * (1 - u ** 1.6 * 0.85)
        for (let s = 0; s < TOOTH_SIDES; s++) {
          const th = (2 * Math.PI * s) / TOOTH_SIDES
          const q = add(add(c, a, Math.cos(th) * r), b, Math.sin(th) * r)
          pos.push(...q)
          bone.push(t.lower ? JAW_BONE : HEAD_BONE)
        }
      }
      for (let i = 0; i < TOOTH_RINGS; i++)
        for (let s = 0; s < TOOTH_SIDES; s++) {
          const a0 = base + i * TOOTH_SIDES + s
          const a1 = base + i * TOOTH_SIDES + ((s + 1) % TOOTH_SIDES)
          const b0 = a0 + TOOTH_SIDES
          const b1 = a1 + TOOTH_SIDES
          idx.push(a0, a1, b1, a0, b1, b0)
        }
    }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bone.flatMap((b) => [b, 0, 0, 0]), 4))
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(bone.flatMap(() => [1, 0, 0, 0]), 4))
  return geo
}

// ── flaps ───────────────────────────────────────────────────────────────────
/** the share of sampled flaps kept per bone (BONES order): the back line and rump (root), the tail; none on the face,
 * the mouth, the ears, the legs, the feet or the belly */
const FLAP_KEEP: number[] = BONES.map((b) => (b === 'root' ? 0.08 : b === 'tail' ? 0.75 : 0))

/** Silhouette flaps, grouped by the bone they ride (only where that bone holds ≥ 95% of the skin). */
function bodyFlaps(D: Design, body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, boneAt: (p: V3) => { b: number; w: number }, color: Record<Region, Rgb>): Flap[][] {
  const toward = norm([-1, -0.3, 0])
  const B = D.S.barrel
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      const r = regionAt(tiles, p)
      if (r === 'under' || r === 'face' || r === 'blush' || BARE_REGIONS.includes(r)) return null
      const { b, w } = boneAt(p)
      if (w < 0.95) return null
      if (b === 0) {
        // the back line and the rump only
        if (p[1] < B.c[1] + B.r[1] * 0.5 && p[0] > D.S.hindX) return null
        if (p[1] < B.c[1] - B.r[1] * 0.1) return null
      }
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? color[r] : null
    },
    (p) => (boneAt(p).b === TAIL_BONE ? [0, -1, 0] : toward),
    17,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const { b } = boneAt(f.p)
    if (b === 0 && f.n[1] > 0.7) {
      // the very top of the back: small and lying flat
      f.scale *= 0.7
      f.lift *= 0.5
    }
    out[b]!.push(f)
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Hipopotamo {
  /** the whole body but the lower jaw, skinned to BONES; it carries `ink` and `inkLine` for tileMaterial */
  body: THREE.BufferGeometry
  /** the lower jaw, a solid of its own (the same paper) */
  jaw: THREE.BufferGeometry
  /** the corners' membranes (vertex colours) and the teeth (ivory) */
  cheeks: THREE.BufferGeometry
  teeth: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  eyeScale: number
  flaps: Flap[][]
  /** each bone's pivot (rest pose) */
  pivots: V3[]
  /** the eat clip's graze, solved by forward kinematics: the neck's and the head's turn that bring the front of the
   * lower lip to the tuft's top, and where (world x) the tuft stands */
  graze: { neck: number; nod: number; x: number }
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

/** the eat clip's head turn at the tuft (rad: the head tips down from the withers, then more at the poll, so the
 * front of the muzzle meets the grass) */
const GRAZE_NOD = -0.5
/** the grass tuft's height (its top just under the lips) */
export const TUFT_H = 0.16

/** rotate p about c by angle a in the x–y plane */
const turnZ = (p: V3, c: V3, a: number): V3 => {
  const co = Math.cos(a)
  const si = Math.sin(a)
  const dx = p[0] - c[0]
  const dy = p[1] - c[1]
  return [c[0] + dx * co - dy * si, c[1] + dx * si + dy * co, p[2]]
}

/** The neck's turn that brings the front of the lips (the mouth's line at the muzzle's front) to the tuft's top (the
 * head nodding GRAZE_NOD at the poll); the tuft stands just behind it, where the opening lower lip bites. */
function solveGraze(D: Design, pivots: V3[]): Hipopotamo['graze'] {
  const N = pivots[NECK_BONE]!
  const P = pivots[HEAD_BONE]!
  const lip = D.hat([D.M.front - 0.02, D.M.low, 0])
  const at = (neck: number) => turnZ(turnZ(lip, P, GRAZE_NOD), N, neck)
  let lo = -1.2
  let hi = 0
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (at(mid)[1] < TUFT_H + 0.005) lo = mid
    else hi = mid
  }
  const neck = (lo + hi) / 2
  return { neck, nod: GRAZE_NOD, x: at(neck)[0] - 0.1 * D.K }
}

export function buildHipopotamo(stage: HipoStage, coat: HipoCoat, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Hipopotamo {
  const D = design(stage)
  const C = SCHEMES[coat]
  const eyeScale = D.S.eye * D.HK
  const { all: core, ears } = bodyParts(D)
  const legs = LEGS.map((k) => legPart(D, k))
  const legParts = legs.map((l) => l.leg)
  const parts = [...core, ...legParts, ...legs.flatMap((l) => l.nails)]
  const plain = hipoField(core, legParts, D.K)
  const F = face(D, plain, eyeScale, ears)
  const f = F.head(plain)
  const b = bounds([...core, ...legParts], 0.04)
  const body = surfaceNets(f, b.min, b.max, MESH_H)
  const weights = skinner(D, core, legParts, F.throatWeight)
  // the lower jaw: its own solid, on the body's grid (closed, the two meet flush along the cut)
  const jb = F.jawBox()
  const jmin = [0, 1, 2].map((a) => b.min[a]! + Math.floor((jb.min[a]! - b.min[a]!) / MESH_H) * MESH_H) as V3
  const jaw = surfaceNets(F.jaw(plain), jmin, jb.max, MESH_H)
  const jawWeights = skinner(D, core, legParts, F.jawWeight)
  const meshes = [body, jaw]
  const locks: Uint8Array[] = []
  for (const [gi, g] of meshes.entries()) {
    const pos = g.attributes.position as THREE.BufferAttribute
    const ink = new Float32Array(pos.count)
    const inkLine = new Float32Array(pos.count * 4)
    const lock = new Uint8Array(pos.count)
    const bias = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
      for (const [k, g] of F.rings.entries()) {
        const d = dist3(p[0], p[1], p[2], g.c) - g.r
        if (d > EYE_PLANE.far) continue
        const n = F.eyes[k]!.n
        const a = [0, 1, 2].reduce((m, j) => (Math.abs(n[j]!) > Math.abs(n[m]!) ? j : m), 0)
        bias[i * 3 + a] = Math.max(bias[i * 3 + a]!, EYE_PLANE.bias * smooth(EYE_PLANE.far, EYE_PLANE.near, d))
      }
      ink[i] = F.inkAt(p, gi === 1)
      inkLine.set(F.lineAt(p), i * 4)
      lock[i] = F.rim(p) ? 1 : 0
    }
    g.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
    g.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
    g.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
    addSkin(g, gi === 0 ? weights : jawWeights)
    locks.push(lock)
  }
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]! + 0.2) / VOX) + 1) as V3
  const pmin: V3 = [b.min[0] - 0.1, b.min[1], b.min[2] - 0.1]
  const tiles = paint(D, C, F.rings, f, parts, pmin, dims)
  const boneAt = (p: V3) => {
    const w = weights(p)
    const bb = dominant(w)
    return { b: bb, w: w[bb]! }
  }
  const outBody = simplify ? simplifyMesh(body, simplify, locks[0]!) : body
  const outJaw = simplify ? simplifyMesh(jaw, simplify, locks[1]!) : jaw
  const flaps = bodyFlaps(D, outBody, tiles, flapSettings, boneAt, C.colors)
  // the membranes, skinned to the head (top rows) and partly the jaw (bottom rows)
  const cheeks = new THREE.BufferGeometry()
  const ch = F.cheek
  cheeks.setAttribute('position', new THREE.Float32BufferAttribute(ch.pts.flat(), 3))
  cheeks.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(ch.pts.flatMap(() => [JAW_BONE, HEAD_BONE, 0, 0]), 4))
  cheeks.setAttribute(
    'skinWeight',
    new THREE.Float32BufferAttribute(
      ch.pts.flatMap((p, i) => {
        const w = F.jawWeight(p) * ch.open[i]!
        return [w, 1 - w, 0, 0]
      }),
      4,
    ),
  )
  cheeks.setAttribute('color', new THREE.Float32BufferAttribute(ch.colors, 3))
  cheeks.setIndex(ch.tris)
  cheeks.computeVertexNormals()
  const T = D.S.tail
  const pivots: V3[] = [
    [0, 0, 0],
    NECK_PIVOT(D),
    POLL(D),
    F.hinge,
    ears[0].base,
    ears[1].base,
    [T[0]![0], T[0]![1], 0],
    ...LEGS.map((k) => legPts(D, k)[0]!),
    ...LEGS.map((k) => legPts(D, k)[1]!),
  ]
  return {
    body: outBody,
    jaw: outJaw,
    cheeks,
    teeth: teethGeometry(D),
    tiles,
    eyes: F.eyes,
    eyeScale,
    flaps,
    pivots,
    graze: solveGraze(D, pivots),
  }
}

/** The build's inner pieces, for numeric checks (extents, reach) run on the builder in Node. */
export function hipoParts(stage: HipoStage) {
  const D = design(stage)
  const { all: core, ears } = bodyParts(D)
  const legs = LEGS.map((k) => legPart(D, k).leg)
  const plain = hipoField(core, legs, D.K)
  const F = face(D, plain, D.S.eye * D.HK, ears)
  return { D, core, legs, plain, ears, F }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface HipoPose {
  /** whole-body bob (world units), breath (a tiny swell), the barrel's roll and sway (rad) */
  bob: number
  breath: number
  roll: number
  sway: number
  /** neck raise and head nod (rad, + = up), head turn (+ = toward its left) and the head's roll (a shake) */
  neck: number
  nod: number
  headYaw: number
  headRoll: number
  /** per ear [left, right]: a flick (rad, + = back and out) */
  ears: [number, number]
  /** the jaw: open (rad, + = the lower jaw drops) and a sideways grind */
  jaw: number
  jawSide: number
  /** the tail's wag (rad): sideways and lifted */
  tail: number
  tailUp: number
  /** per leg FL, FR, BL, BR: swing at the shoulder / hip (+ = forward) and fold at the wrist / hock (+ = foot back) */
  hip: [number, number, number, number]
  knee: [number, number, number, number]
}

export const FROZEN: HipoPose = {
  bob: 0,
  breath: 1,
  roll: 0,
  sway: 0,
  neck: 0,
  nod: 0,
  headYaw: 0,
  headRoll: 0,
  ears: [0, 0],
  jaw: 0,
  jawSide: 0,
  tail: 0,
  tailUp: 0,
  hip: [0, 0, 0, 0],
  knee: [0, 0, 0, 0],
}

/** How much of each motion (1 = as designed) and the rate (× the clip's). */
export interface HipoAmount {
  legs: number
  head: number
  jaw: number
  ears: number
  tail: number
  bob: number
  rate: number
}
export const HIPO_AMOUNT: HipoAmount = { legs: 1, head: 1, jaw: 1, ears: 1, tail: 1, bob: 1, rate: 1 }

/** one stride (s): slow and rolling */
export const STRIDE = 1.5
/** leg phases (FL, FR, BL, BR) as fractions of the stride: diagonal pairs (the fore left with the hind right) */
const LEG_PHASE = [0, 0.5, 0.5, 0]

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
 * The walk on the spot: a slow rolling walk in diagonal pairs. Each short leg swings a little from the shoulder / hip,
 * folding at the wrist / hock only on its forward swing; the barrel sways and rolls over the planted pair; the head
 * low and level with a small nod; the ears and tail stirring.
 */
export function walkPose(t: number, headYaw = 0, a: HipoAmount = HIPO_AMOUNT): HipoPose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  const hip = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.17 : 0.15) * Math.sin(ph - 2 * Math.PI * o)) as HipoPose['hip']
  const knee = LEG_PHASE.map((o, i) => a.legs * (i < 2 ? 0.45 : 0.35) * Math.max(0, Math.cos(ph - 2 * Math.PI * o)) ** 1.5) as HipoPose['knee']
  const breath = Math.sin((2 * Math.PI * t) / 3.6)
  return {
    ...FROZEN,
    bob: -a.bob * 0.012 * (1 - Math.cos(2 * ph)),
    breath: 1 + 0.005 * breath,
    roll: a.bob * 0.035 * Math.sin(ph + 0.6),
    sway: a.bob * 0.03 * Math.sin(ph + 1.2),
    neck: a.head * 0.015 * Math.sin(2 * ph + 1.1),
    nod: a.head * 0.035 * Math.sin(2 * ph + 0.4),
    headYaw: headYaw - a.head * 0.04 * Math.sin(ph + 1.0),
    ears: [a.ears * 0.08 * Math.sin(2 * ph), a.ears * 0.08 * Math.sin(2 * ph + 0.7)],
    tail: a.tail * 0.25 * Math.sin(ph + 0.6),
    hip,
    knee,
  }
}

/** quick ear flicks at uneven gaps (s, over IDLE) */
const FLICKS: [number, number][] = [
  [1.1, 0],
  [3.4, 1],
  [3.7, 1],
  [6.2, 0],
  [7.9, 1],
]
/** one idle (s, repeating) */
const IDLE = 9
const flickAt = (u: number, which: number) => {
  let v = 0
  for (const [at, w] of FLICKS) {
    if (w !== which) continue
    const d = u - at
    if (d < 0 || d > 0.32) continue
    v = Math.max(v, Math.sin((d / 0.32) * Math.PI))
  }
  return v
}

/** Standing about (9 s, repeating): breathing (the barrel swelling), quick ear flicks, a slow head sway, the weight
 * shifting, the tail wagging now and then (blinks: blinkAt). */
export function idlePose(t: number, headYaw = 0, a: HipoAmount = HIPO_AMOUNT): HipoPose {
  const u = ((t % IDLE) + IDLE) % IDLE
  const breath = Math.sin((2 * Math.PI * t) / 3.8)
  const shift = Math.sin((2 * Math.PI * t) / 4.6)
  const wag = keyed(
    [
      [4.6, 0],
      [4.8, 1],
      [5.9, 1],
      [6.1, 0],
    ],
    u,
  )
  return {
    ...FROZEN,
    bob: a.bob * -0.006 * (1 - breath),
    breath: 1 + a.bob * 0.012 * breath,
    roll: a.bob * 0.015 * shift,
    neck: a.head * 0.02 * breath,
    nod: a.head * 0.04 * Math.sin((2 * Math.PI * t) / 5.3),
    headYaw: headYaw + a.head * 0.12 * Math.sin((2 * Math.PI * t) / 7.4),
    headRoll: a.head * 0.03 * Math.sin((2 * Math.PI * t) / 7.4 + 0.6),
    ears: [a.ears * 0.45 * flickAt(u, 0), a.ears * 0.45 * flickAt(u, 1)],
    tail: a.tail * 0.4 * wag * Math.sin(2 * Math.PI * 4 * u),
    hip: [a.legs * 0.02 * shift, a.legs * -0.02 * shift, a.legs * 0.02 * shift, a.legs * -0.02 * shift],
  }
}

/** one graze (s) */
export const EAT = 7
/** the eat clip's key times (s): down at the tuft; three crops; up; chewing to */
export const EAT_T = { down: 1.1, bites: [1.3, 2.0, 2.7] as number[], up: 3.9, chewTo: 6.2 }
/** how wide the lips open (rad at the jaw): cropping, and chewing */
const EAT_OPEN = { bite: 0.22, chew: 0.08 }

/**
 * Grazing: the head tips down from the withers until the muzzle lies on the paper tuft (–1.1 s, the turn solved by
 * forward kinematics: Hipopotamo.graze), the lips open about 0.3 rad and crop three times, each with a little tug
 * back and up (–3.3 s), then the head comes up (–3.9 s) and chews with a sideways grind (–6.2 s).
 */
export function eatPose(t: number, headYaw = 0, a: HipoAmount = HIPO_AMOUNT, graze: Hipopotamo['graze'] = { neck: -0.5, nod: GRAZE_NOD, x: 1.6 }): HipoPose {
  const u = (t * a.rate) % EAT
  const T = EAT_T
  const down = keyed(
    [
      [0.1, 0],
      [T.down, 1],
      [T.up - 0.6, 1],
      [T.up, 0],
    ],
    u,
  )
  // each crop: the lips open, close on the grass, then a short tug back and up
  let open = 0
  let tug = 0
  for (const b of T.bites) {
    const d = u - b
    if (d < 0 || d > 0.62) continue
    open = Math.max(open, d < 0.22 ? Math.sin((d / 0.22) * (Math.PI / 2)) : d < 0.34 ? 1 - (d - 0.22) / 0.12 : 0)
    tug = Math.max(tug, d > 0.3 ? Math.sin(((d - 0.3) / 0.32) * Math.PI) : 0)
  }
  const chewOn = smooth(T.up - 0.2, T.up + 0.2, u) * (1 - smooth(T.chewTo - 0.3, T.chewTo, u))
  const cp = 2 * Math.PI * 1.5 * (u - T.up)
  const chew = chewOn * (0.5 - 0.5 * Math.cos(cp))
  const breath = Math.sin((2 * Math.PI * t) / 3.8)
  return {
    ...FROZEN,
    bob: a.bob * -0.006 * (1 - breath),
    breath: 1 + a.bob * 0.01 * breath,
    neck: a.head * (graze.neck * down + 0.05 * tug),
    nod: a.head * (graze.nod * down + 0.06 * tug),
    headYaw: headYaw * (1 - down) + a.head * 0.04 * tug,
    ears: [a.ears * 0.1 * tug, a.ears * 0.1 * tug],
    jaw: a.jaw * (EAT_OPEN.bite * open + EAT_OPEN.chew * chew),
    jawSide: a.jaw * 0.05 * chewOn * Math.sin(cp - 0.8),
    tail: a.tail * 0.12 * Math.sin((2 * Math.PI * t) / 2.3),
    hip: [a.legs * 0.03 * down, a.legs * 0.03 * down, 0, 0],
  }
}

/** one yawn (s) */
export const YAWN = 6.4
/** the yawn's key times (s): the head up; the jaw wide; held; the shake; the snap; back down */
export const YAWN_T = { up: 1.2, wide: 2.0, hold: 3.4, shake: 4.3, snap: 4.55, down: 5.6 }
/** the yawn's jaw at its widest (rad) and the head's lift (neck, nod) */
const YAWN_POSE = { jaw: 1.15, neck: 0.22, nod: 0.55 }

/**
 * The yawn, the hippo's signature: the head lifts and tips back (–1.2 s), the jaw drops wide to ~1.15 rad showing
 * the pink mouth and the tusks (–2.0 s), holds (–3.4 s) with a shake of the head and the ears (–4.3 s), and shuts with
 * a snap (–4.55 s); the head comes back down (–5.6 s).
 */
export function yawnPose(t: number, headYaw = 0, a: HipoAmount = HIPO_AMOUNT): HipoPose {
  const u = (t * a.rate) % YAWN
  const T = YAWN_T
  const up = keyed(
    [
      [0.2, 0],
      [T.up, 1],
      [T.snap, 1],
      [T.down, 0],
    ],
    u,
  )
  const wide = keyed(
    [
      [0.8, 0],
      [T.wide, 1],
      [T.shake, 0.92],
      [T.shake + 0.05, 0.92],
      [T.snap, 0],
    ],
    u,
  )
  const shakeOn = smooth(T.hold, T.hold + 0.15, u) * (1 - smooth(T.shake - 0.15, T.shake, u))
  const shake = shakeOn * Math.sin(2 * Math.PI * 3 * (u - T.hold))
  const breath = Math.sin((2 * Math.PI * t) / 3.8)
  return {
    ...FROZEN,
    bob: a.bob * -0.006 * (1 - breath),
    breath: 1 + a.bob * (0.01 * breath + 0.02 * wide),
    neck: a.head * YAWN_POSE.neck * up,
    nod: a.head * YAWN_POSE.nod * up,
    headYaw: headYaw * (1 - up) + a.head * 0.1 * shake,
    headRoll: a.head * 0.08 * shake,
    ears: [a.ears * (0.25 * wide + 0.3 * Math.abs(shake)), a.ears * (0.25 * wide + 0.3 * Math.abs(shake))],
    jaw: a.jaw * YAWN_POSE.jaw * wide,
    tail: a.tail * 0.3 * shake,
    tailUp: a.tail * 0.15 * up,
    hip: [a.legs * 0.04 * up, a.legs * 0.04 * up, a.legs * -0.02 * up, a.legs * -0.02 * up],
  }
}

/** The blinks: every 3–4 s at uneven gaps with the odd double blink, over one BLINK_PERIOD (s, repeating). */
const BLINKS = [1.3, 4.6, 7.8, 8.12, 11.5]
const BLINK_PERIOD = 14.2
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

/** Sets the rig's bones (in BONES order) to a pose. */
export function applyPose(bones: THREE.Bone[], pose: HipoPose) {
  const [root, neck, head, jaw] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  root.position.set(0, pose.bob, 0)
  root.rotation.set(pose.roll, pose.sway, 0)
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.6)
  neck.rotation.set(0, 0, pose.neck)
  head.rotation.set(pose.headRoll, -pose.headYaw, pose.nod, 'YZX')
  jaw.rotation.set(0, pose.jawSide, -pose.jaw, 'YZX')
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? 1 : -1
    bones[EAR_BONES[i]!]!.rotation.set(-side * pose.ears[i]! * 0.6, 0, pose.ears[i]!)
  }
  bones[TAIL_BONE]!.rotation.set(pose.tail, 0, pose.tailUp)
  for (let i = 0; i < 4; i++) {
    bones[UP_BONE + i]!.rotation.set(0, 0, pose.hip[i]!)
    bones[LOW_BONE + i]!.rotation.set(0, 0, -pose.knee[i]!)
  }
}
