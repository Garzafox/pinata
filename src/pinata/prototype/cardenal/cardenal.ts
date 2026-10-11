// PROTOTYPE — el cardenal, the northern cardinal (Cardinalis cardinalis, cardenal norteño) of Monterrey's backyards as
// a piñata garden bird, built procedurally once, standing, then posed by bones. Started from a copy of
// ../paloma/paloma.ts (itself the gallina's and the gallo's) and reshaped into a cardinal; the paloma is untouched.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a round chunky body, a short thick neck, a big head with a
//             tall pointed crest swept back off the crown (a blade, thin head-on, on a bone of its own so it rises and
//             falls), a short thick conical seed-cracker bill, a long tail of flat feathers about as long as the body,
//             and two short legs under the middle of the body (a feathered drumstick, a short bare shank, four toes,
//             soles cut flat on y = 0). The head (head, throat, bill, crest) is drawn in the gallo's head frame and
//             moved and scaled into the cardinal's (headPart), so the gallo's bill — meshed whole, cut along the gape
//             (splitBeak), the jaw hinged just behind the gape so it opens as a V — carries over.
//             Cardenal space: +x forward (bill), +y up (the ground is y = 0), +z the bird's left.
//   variant — a build argument: the two kept pairings (the user's picks), a shape then its colours, both in the
//             hembra's (the female's) colours — AD (shape A, the real cardinal: the photos' proportions) · CD (shape
//             C, the fiesta bird: sleeker and taller-crested, a longer forked fan of tail feathers). The colours: warm
//             buff-tan, a paler breast, the crest, wings and tail tinged red, a grey mask, the orange bill. Every
//             marking sits on a part's own frame (the mask in the head frame round the eye and the bill).
//   skin    — 16 bones (root, body, two neck bones, head, jaw, crest, two (unused) wing bones, tail, a thigh, shank and
//             foot per leg) weighted by nearness to each group of parts; the jaw takes the lower mandible, split from
//             the head exactly along the bill's cut.
//   wings   — rigid hinged pieces meshed on their own (the gallo's arm + hand: wingPieces / wingRig), the arm folded onto
//             the flank at rest and the primaries (the hand) tucked under it, reaching back over the tail; opened and
//             beaten by the flap clip.
//   flaps   — tile-sized paper sheets at the silhouette only, sparse: the crest's edge and the tail's edge (the wings'
//             edges are cards on the wing pieces, see the stage).
import * as THREE from 'three'
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'

/** Paper tile size — the fox's paper (the cardenal is built in fox units, standing on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size: a hair coarser than the paloma's (0.006): the cardinal's head and bill are ~1.6× hers. */
const MESH_H = 0.0072
/** The body's simplification, the gallina's two passes (see simplifyCardenal): the tail and the shanks and feet on
 * their own, light, first; then the rest at half a cell with the normals weighed 3, the gape's rim pinned. */
export interface CardenalSimplify {
  body: SimplifySettings
  light: SimplifySettings
}
export const MESH_SIMPLIFY: CardenalSimplify = {
  body: { error: 0.0036, weights: { normal: 3, planeBias: 4, shade: 4, ink: 3 } },
  light: { error: 0.005, weights: { normal: 0.5, shade: 1 } },
}
/** Vertices this close to ink (the bill and its gape) keep the fine mesh's spacing near the gape. */
const INK_KEEP = 0.0125

// ── vectors ─────────────────────────────────────────────────────────────────
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const norm = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
const tangent = (a: V3, n: V3) => sub(a, mul(n, dot(a, n)))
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
const dist3 = (x: number, y: number, z: number, c: V3) => Math.hypot(x - c[0], y - c[1], z - c[2])
const tilted = (a: number): [V3, V3, V3] => [
  [Math.cos(a), Math.sin(a), 0],
  [-Math.sin(a), Math.cos(a), 0],
  [0, 0, 1],
]

// ── shape ───────────────────────────────────────────────────────────────────
/** A tail feather: [a0 its angle (deg up from straight back; − = down), len, off (its root from the tail's root, x y),
 * z (out from the middle), spread (how much further out its tip leans), w (its widest half-width)] */
interface Feather {
  a0: number
  len: number
  off: [number, number]
  z: number
  spread: number
  w: number
}

/** The folded and opened wing: the arm's span and root chord, the hand's (primaries') length and chord, where the
 * folded arm's rear root sits (x, y) and its slope (rad, + = front up), the shoulder the open wing hinges at, and the
 * folded hand's place under the arm: its overhang past the arm's root, its depth under it, how far its top edge sits
 * under the arm's, its turn in toward the tail and its tip's lift (rad) to lie along the back over the tail. */
interface WingShape {
  arm: number
  chord: number
  hand: number
  handChord: number
  at: [number, number]
  tilt: number
  root: V3
  over: number
  under: number
  tuckX: number
  fold: number
  lift: number
}

/** The crest (the gallo's head units, relative to the head's centre GH, in the side plane): a blade along `pts` from
 * its root inside the crown to its pointed tip, `r` its radii there, flattened across (`flat`, × the width); and a
 * ridge up its front edge from the forehead (`front`, `frontR`) so the brow rises straight off the bill into it. */
interface Crest {
  pts: [number, number][]
  r: number[]
  flat: number
  front: [number, number][]
  frontR: number[]
}

/** The cardinal's shape. The head (headR, crest, bill) is in the GALLO's head units (see headPart): moved to headC and
 * scaled by hs. */
interface Shape {
  bodyC: V3
  bodyR: V3
  bodyTilt: number
  breastC: V3
  breastR: V3
  rumpC: V3
  rumpR: V3
  rumpTilt: number
  bellyC: V3
  bellyR: V3
  ruffC: V3
  ruffR: V3
  neck: V3[]
  neckR: number[]
  headC: V3
  /** the head's scale against the gallo's (so the gallo's bill, gape and mouth fit it) */
  hs: number
  headR: V3
  crest: Crest
  /** the bill's length from its root (× the gallo's) and its girth (× the cardinal's own radii) */
  beakLen: number
  beakW: number
  /** the eye's place: a point inside the head (head-local, gallo units) and the direction out to the surface */
  eyeFrom: V3
  eyeDir: V3
  tailRoot: V3
  tailBaseC: V3
  tailBaseR: V3
  feathers: Feather[]
  /** how far each tail feather's flat faces turn up from upright (rad, π/2 = lying flat) */
  tailLean: number
  hip: [number, number]
  hock: [number, number]
  ankle: [number, number]
  legZ: { hip: number; hock: number; ankle: number }
  thighR: [number, number, number]
  shankR: [number, number]
  toes: [number, number][]
  toeR: [number, number]
  /** where the drumstick's feathers end (y) */
  cuffY: number
  wing: WingShape
  /** the peck's reach: the body's pitch, the neck's bends and the head's nod (see eatPose) */
  peck: { pitch: number; neck: [number, number]; nod: number }
}

const TOES: [number, number][] = [
  [0, 0.08],
  [0.48, 0.066],
  [-0.48, 0.066],
  [Math.PI, 0.056],
]

// A — Cardenal real: the photos' proportions (bill tip → tail tip ≈ 1.75 × the crest's height; the head with its bill
// ≈ 0.27 of the length, the bill ≈ 0.5 of the head's depth and as deep at its root as 0.4 of it; the round body; the
// tail about as long as the body, held a little down; short legs under the middle; the crest's tip ≈ 0.55 of the
// head's depth above the crown, swept back)
const A: Shape = {
  bodyC: [-0.08, 0.25, 0],
  bodyR: [0.24, 0.15, 0.135],
  bodyTilt: 0.3,
  breastC: [0.06, 0.27, 0],
  breastR: [0.15, 0.155, 0.135],
  rumpC: [-0.26, 0.205, 0],
  rumpR: [0.12, 0.085, 0.095],
  rumpTilt: 0.4,
  bellyC: [-0.06, 0.17, 0],
  bellyR: [0.16, 0.085, 0.12],
  ruffC: [0.06, 0.37, 0],
  ruffR: [0.11, 0.09, 0.105],
  neck: [
    [0.05, 0.36, 0],
    [0.07, 0.4, 0],
    [0.085, 0.43, 0],
    [0.095, 0.45, 0],
  ],
  neckR: [0.1, 0.092, 0.086, 0.082],
  headC: [0.1, 0.48, 0],
  hs: 0.92,
  headR: [0.118, 0.11, 0.104],
  crest: {
    pts: [
      [0.03, 0.06],
      [-0.012, 0.14],
      [-0.06, 0.208],
      [-0.1, 0.258],
    ],
    r: [0.078, 0.056, 0.03, 0.009],
    flat: 0.42,
    front: [
      [0.09, 0.05],
      [0.052, 0.115],
      [0.004, 0.18],
    ],
    frontR: [0.034, 0.032, 0.024],
  },
  beakLen: 1.08,
  beakW: 1.2,
  eyeFrom: [0.04, 0.025, 0],
  eyeDir: [0.42, 0.12, 0.9],
  tailRoot: [-0.33, 0.205, 0],
  tailBaseC: [-0.33, 0.21, 0],
  tailBaseR: [0.08, 0.05, 0.065],
  feathers: [
    { a0: -14, len: 0.44, off: [0, 0.004], z: 0.005, spread: 0, w: 0.022 },
    { a0: -15, len: 0.44, off: [0.004, 0], z: 0.015, spread: 0.004, w: 0.022 },
    { a0: -16, len: 0.43, off: [0.008, -0.004], z: 0.025, spread: 0.008, w: 0.022 },
    { a0: -17, len: 0.42, off: [0.012, -0.008], z: 0.034, spread: 0.012, w: 0.021 },
  ],
  tailLean: 1.42,
  hip: [-0.02, 0.15],
  hock: [-0.055, 0.08],
  ankle: [-0.015, 0.025],
  legZ: { hip: 0.065, hock: 0.058, ankle: 0.056 },
  thighR: [0.05, 0.044, 0.019],
  shankR: [0.0145, 0.0125],
  toes: TOES,
  toeR: [0.011, 0.0085],
  cuffY: 0.078,
  wing: { arm: 0.31, chord: 0.15, hand: 0.25, handChord: 0.09, at: [-0.27, 0.315], tilt: 0.3, root: [0.03, 0.38, 0.09], over: 0.12, under: 0.02, tuckX: 0.012, fold: 0, lift: 0 },
  peck: { pitch: -0.62, neck: [-0.95, -0.45], nod: 0.55 },
}

// C — Cardenal de fiesta: A sleeker and carried taller — a slimmer body tipped up, a longer neck line, a taller, more
// upright crest, longer legs, and a long forked fan of tail feathers (five a side, the outer ones longest)
const C: Shape = {
  ...A,
  bodyC: [-0.08, 0.27, 0],
  bodyR: [0.235, 0.14, 0.125],
  bodyTilt: 0.4,
  breastC: [0.06, 0.29, 0],
  breastR: [0.14, 0.15, 0.125],
  rumpC: [-0.265, 0.21, 0],
  rumpR: [0.11, 0.075, 0.085],
  rumpTilt: 0.5,
  bellyC: [-0.06, 0.19, 0],
  bellyR: [0.15, 0.075, 0.11],
  ruffC: [0.06, 0.4, 0],
  ruffR: [0.1, 0.09, 0.095],
  neck: [
    [0.05, 0.39, 0],
    [0.07, 0.43, 0],
    [0.085, 0.465, 0],
    [0.095, 0.485, 0],
  ],
  neckR: [0.092, 0.085, 0.08, 0.076],
  headC: [0.105, 0.51, 0],
  hs: 0.82,
  crest: {
    pts: [
      [0.035, 0.06],
      [0.0, 0.16],
      [-0.035, 0.26],
      [-0.06, 0.345],
    ],
    r: [0.075, 0.054, 0.03, 0.009],
    flat: 0.4,
    front: [
      [0.09, 0.05],
      [0.058, 0.13],
      [0.02, 0.225],
    ],
    frontR: [0.032, 0.03, 0.022],
  },
  tailRoot: [-0.335, 0.21, 0],
  tailBaseC: [-0.335, 0.215, 0],
  tailBaseR: [0.08, 0.048, 0.07],
  feathers: [
    { a0: -8, len: 0.46, off: [0, 0.004], z: 0.005, spread: 0, w: 0.022 },
    { a0: -9, len: 0.48, off: [0.004, 0.001], z: 0.016, spread: 0.025, w: 0.022 },
    { a0: -10, len: 0.51, off: [0.008, -0.002], z: 0.027, spread: 0.05, w: 0.022 },
    { a0: -11, len: 0.55, off: [0.012, -0.005], z: 0.037, spread: 0.08, w: 0.021 },
    { a0: -12, len: 0.6, off: [0.016, -0.008], z: 0.047, spread: 0.11, w: 0.02 },
  ],
  hip: [-0.02, 0.17],
  hock: [-0.06, 0.095],
  ankle: [-0.015, 0.026],
  cuffY: 0.09,
  wing: { arm: 0.31, chord: 0.14, hand: 0.27, handChord: 0.085, at: [-0.275, 0.335], tilt: 0.38, root: [0.03, 0.41, 0.085], over: 0.14, under: 0.02, tuckX: 0.012, fold: 0, lift: 0 },
  peck: { pitch: -0.66, neck: [-0.95, -0.45], nod: 0.55 },
}

/** The kept variants (the user's picks): a shape (A real, C fiesta), then the colours it wears (D, the hembra's). */
export const VARIANTS = ['AD', 'CD'] as const
export type CardenalVariant = (typeof VARIANTS)[number]
const SHAPES: Record<CardenalVariant, Shape> = { AD: A, CD: C }

/** the shape being built (set at the start of buildCardenal; the build is synchronous) */
let S: Shape = A

// ── the head frame ──────────────────────────────────────────────────────────
/** the gallo's head centre: the head's parts are drawn round it in the gallo's units, then moved to the cardinal's */
const GH: V3 = [0.31, 0.915, 0]
/** cardenal space → the gallo's head units, and back (for the shape `s`) */
const toGs = (s: Shape, p: V3): V3 => [GH[0] + (p[0] - s.headC[0]) / s.hs, GH[1] + (p[1] - s.headC[1]) / s.hs, GH[2] + (p[2] - s.headC[2]) / s.hs]
const fromGs = (s: Shape, g: V3): V3 => [s.headC[0] + (g[0] - GH[0]) * s.hs, s.headC[1] + (g[1] - GH[1]) * s.hs, s.headC[2] + (g[2] - GH[2]) * s.hs]
const toG = (p: V3) => toGs(S, p)
const fromG = (g: V3) => fromGs(S, g)
/** head-local (gallo units) → cardenal space */
const hat = (l: V3): V3 => fromG(add(GH, l))

/** A part drawn in the gallo's head units, moved and scaled into the cardinal's head. */
function headPart(q: Part): Part {
  const s = S
  const hs = s.hs
  return {
    name: q.name,
    k: q.k * hs,
    bc: fromGs(s, q.bc),
    br: q.br * hs,
    dist: (x, y, z) => q.dist(...toGs(s, [x, y, z])) * hs,
    info(x, y, z, out) {
      q.info(...toGs(s, [x, y, z]), out)
      out.r *= hs
    },
  }
}

/** the cardinal's bill (gallo units): a thick cone, as deep as it is wide at its root, its axis a hair under the gape so
 * the lower mandible is nearly as deep as the upper, and a ridge along its top (the culmen) running nearly straight
 * down to a sharp point at the gape — a seed-cracker, no hook. The length (beakLen) is from its root. */
const BEAK_G: V3[] = [
  [0.39, 0.873, 0],
  [0.44, 0.874, 0],
  [0.49, 0.876, 0],
  [0.53, 0.879, 0],
]
const BEAK_R = [0.056, 0.042, 0.025, 0.008]
const CULMEN_G: V3[] = [
  [0.4, 0.905, 0],
  [0.45, 0.898, 0],
  [0.5, 0.889, 0],
  [0.535, 0.881, 0],
]
const CULMEN_R = [0.034, 0.025, 0.014, 0.006]
const BEAK_FLAT = 0.8
const BEAK_FACE_X = 0.425
const beakPts = (pts: V3[]): V3[] => pts.map((p) => [0.39 + (p[0] - 0.39) * S.beakLen, p[1], p[2]])

/** the soft throat under the head (gallo units) */
const THROAT_C: V3 = [0.33, 0.85, 0]
const THROAT_R: V3 = [0.075, 0.05, 0.07]

/** the crest's parts (gallo units): the blade and its front ridge, both flattened across the head */
function crestParts(c: Crest): Part[] {
  const at = (l: [number, number]): V3 => [GH[0] + l[0], GH[1] + l[1], 0]
  const mid = at(c.pts[1]!)
  const blade = squashed(tube('crest', c.pts.map(at), c.r, 0.05), mid, [0, 0, 1], c.flat)
  const front = squashed(tube('crestFront', c.front.map(at), c.frontR, 0.04), mid, [0, 0, 1], Math.min(1, c.flat * 1.35))
  return [blade, front]
}

function bodyParts(): Part[] {
  const parts: Part[] = []
  parts.push(ellipsoid('torso', S.bodyC, S.bodyR, 0, tilted(S.bodyTilt)))
  parts.push(ellipsoid('breast', S.breastC, S.breastR, 0.09))
  parts.push(ellipsoid('rump', S.rumpC, S.rumpR, 0.08, tilted(S.rumpTilt)))
  // the belly, low and wide between the thighs
  parts.push(ellipsoid('belly', S.bellyC, S.bellyR, 0.07))
  // the neck's base: the short thick neck flows into the chest and shoulders with no step
  parts.push(ellipsoid('ruff', S.ruffC, S.ruffR, 0.08, tilted(0.5)))
  parts.push(ellipsoid('tailBase', S.tailBaseC, S.tailBaseR, 0.05, tilted(-0.3)))
  parts.push(tube('neck', S.neck, S.neckR, 0.07))
  parts.push(headPart(ellipsoid('head', GH, S.headR, 0.06)))
  parts.push(headPart(ellipsoid('throat', THROAT_C, THROAT_R, 0.05)))
  for (const c of crestParts(S.crest)) parts.push(headPart(c))
  const beakMid: V3 = [0.45, 0.88, 0]
  const w = S.beakW
  parts.push(headPart(squashed(tube('beak', beakPts(BEAK_G), BEAK_R.map((r) => r * w), 0.025), beakMid, [0, 0, 1], BEAK_FLAT)))
  parts.push(headPart(squashed(tube('culmen', beakPts(CULMEN_G), CULMEN_R.map((r) => r * w), 0.012), beakMid, [0, 0, 1], BEAK_FLAT)))
  return parts
}

/**
 * A ribbon: a flat feather along a polyline (the gallo's), its flat faces toward ±`normal` (one per point, so it can
 * turn). Per sample a half-width `w`; half-thickness `th`; in section a rounded rectangle. info: `t` along it (0 … 1).
 */
function ribbon(name: string, pts: V3[], w: number[], normal: V3[], th: number, edge = th): Part {
  const segs = pts.slice(0, -1).map((a, i) => {
    const b = pts[i + 1]!
    const ab = sub(b, a)
    const len = Math.hypot(...ab)
    const n = norm(tangent(add(normal[i]!, normal[i + 1]!), norm(ab)))
    return { a, ab, len, l2: len * len || 1, w0: w[i]!, w1: w[i + 1]!, n, mid: add(a, ab, 0.5), rad: len / 2 + Math.max(w[i]!, w[i + 1]!) + th }
  })
  const cum: number[] = [0]
  for (const s of segs) cum.push(cum[cum.length - 1]! + s.len)
  const total = cum[cum.length - 1]! || 1
  const lo: V3 = [Infinity, Infinity, Infinity]
  const hi: V3 = [-Infinity, -Infinity, -Infinity]
  pts.forEach((p, i) => {
    for (let j = 0; j < 3; j++) {
      lo[j] = Math.min(lo[j]!, p[j]! - w[i]! - th)
      hi[j] = Math.max(hi[j]!, p[j]! + w[i]! + th)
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
    const wa = g.w0 + (g.w1 - g.w0) * u
    const dx = px - g.ab[0] * u
    const dy = py - g.ab[1] * u
    const dz = pz - g.ab[2] * u
    const dn = dx * g.n[0] + dy * g.n[1] + dz * g.n[2]
    const q = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - dn * dn))
    const qx = q - Math.max(wa, edge + 0.002) + edge
    const qy = Math.abs(dn) - th + edge
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - edge
  }
  const near = (i: number, x: number, y: number, z: number, m: number) => {
    const g = segs[i]!
    const r = m + g.rad
    return r > 0 && dist3(x, y, z, g.mid) < r
  }
  return {
    name,
    k: 0,
    bc,
    br,
    dist(x, y, z) {
      let m = Infinity
      for (let i = 0; i < segs.length; i++) if (m === Infinity || near(i, x, y, z, m)) m = Math.min(m, seg(i, x, y, z))
      return m
    },
    info(x, y, z, out) {
      let m = Infinity
      for (let i = 0; i < segs.length; i++) {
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

/** points along a tail feather in the side plane (x, y), root to tip, straight at its angle */
function featherPath(s: Feather, n: number): [number, number][] {
  const a = (s.a0 * Math.PI) / 180
  const x0 = S.tailRoot[0] + s.off[0]
  const y0 = S.tailRoot[1] + s.off[1]
  const pts: [number, number][] = []
  for (let i = 0; i <= n; i++) pts.push([x0 - (Math.cos(a) * s.len * i) / n, y0 + (Math.sin(a) * s.len * i) / n])
  return pts
}
/** a feather's half-width along it (× its widest): a narrower root, full and straight-sided to a square, barely
 * rounded end (a cardinal's long tail ends nearly square) */
const FEATHER_W: [number, number][] = [
  [0, 0.55],
  [0.15, 0.9],
  [0.5, 1],
  [0.9, 1],
  [0.97, 0.85],
  [1, 0.55],
]
/** a feather's half-thickness: three mesh cells through; its edges rounded by FEATHER_EDGE */
const FEATHER_TH = 0.009
const FEATHER_EDGE = 0.0045
const PLUME_K = 0.006

/** The tail fan: every feather, both sides, lying nearly flat (their faces up), the inner ones on top, blended a little
 * into one fan and onto the rump. info: `t` along the nearest feather, `a` its index. */
function plumePart(): Part {
  const locks: { part: Part; i: number }[] = []
  S.feathers.forEach((s, i) => {
    const flat = featherPath(s, 12)
    const n = flat.length - 1
    const w = flat.map((_, j) => s.w * lerpTable(FEATHER_W, j / n))
    const a = (s.a0 * Math.PI) / 180
    for (const side of [1, -1]) {
      const pts = flat.map(([x, y], j) => [x, y, side * (s.z + s.spread * (j / n) ** 1.3)] as V3)
      // the faces turned from upright by tailLean (nearly flat), the outer feathers banking down a hair more
      const l = S.tailLean - 0.04 * i
      const normals = flat.map((): V3 => [Math.sin(a) * Math.sin(l), Math.cos(a) * Math.sin(l), side * Math.cos(l)])
      locks.push({ part: ribbon(`feather${i}`, pts, w, normals, FEATHER_TH, FEATHER_EDGE), i })
    }
  })
  const lo: V3 = [Infinity, Infinity, Infinity]
  const hi: V3 = [-Infinity, -Infinity, -Infinity]
  for (const { part: q } of locks)
    for (let j = 0; j < 3; j++) {
      lo[j] = Math.min(lo[j]!, q.bc[j]! - q.br)
      hi[j] = Math.max(hi[j]!, q.bc[j]! + q.br)
    }
  const bc: V3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2]
  const br = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2
  return {
    name: 'tail',
    k: 0.03,
    bc,
    br,
    dist(x, y, z) {
      let d = 1e9
      for (const { part: q } of locks) {
        if (dist3(x, y, z, q.bc) - q.br > d + PLUME_K) continue
        d = smin(d, q.dist(x, y, z), PLUME_K)
      }
      return d
    },
    info(x, y, z, out) {
      let bd = Infinity
      let best = locks[0]!
      for (const l of locks) {
        if (dist3(x, y, z, l.part.bc) - l.part.br > bd) continue
        const d = l.part.dist(x, y, z)
        if (d < bd) {
          bd = d
          best = l
        }
      }
      best.part.info(x, y, z, out)
      out.a = best.i
    },
  }
}

/** leg sub-parts (PartInfo.a of a leg) */
const LEG_SUB = { thigh: 0, shank: 1, toe: 2, horn: 3 } as const

/** One leg (side +1 = left): the feathered drumstick down and back to the hock, the short bare shank forward and down
 * to the ankle, four toes flat on the ground with a claw each. The sole is cut flat on y = 0. */
function legPart(side: 1 | -1): Part {
  const z = S.legZ.ankle * side
  const hip: V3 = [S.hip[0], S.hip[1], S.legZ.hip * side]
  const hock: V3 = [S.hock[0], S.hock[1], S.legZ.hock * side]
  const ankle: V3 = [S.ankle[0], S.ankle[1], z]
  const pieces: { part: Part; sub: number; k: number }[] = [
    { part: tube('thigh', [hip, add(hip, sub(hock, hip), 0.4), add(hock, sub(hock, hip), 0.06)], S.thighR, 0), sub: LEG_SUB.thigh, k: 0 },
    { part: tube('shank', [add(hock, [0.003, 0.012, 0]), ankle], S.shankR, 0), sub: LEG_SUB.shank, k: 0.016 },
  ]
  const foot: V3 = [S.ankle[0], 0.013, z]
  for (const [a, len] of S.toes) {
    const d: V3 = [Math.cos(a), 0, Math.sin(a) * side]
    const back = a > 3
    const from: V3 = back ? [foot[0] - 0.006, 0.012, z] : foot
    const tip: V3 = [foot[0] + d[0] * len, back ? 0.008 : 0.009, z + d[2] * len]
    pieces.push({ part: tube('toe', [from, tip], back ? [S.toeR[0] * 0.85, S.toeR[1] * 0.85] : S.toeR, 0), sub: LEG_SUB.toe, k: 0.01 })
    pieces.push({ part: tube('claw', [add(tip, d, 0.004), add(add(tip, d, 0.017), [0, -0.004, 0])], [0.0068, 0.0032], 0), sub: LEG_SUB.horn, k: 0.004 })
  }
  const lo: V3 = [Infinity, Infinity, Infinity]
  const hi: V3 = [-Infinity, -Infinity, -Infinity]
  for (const { part: q } of pieces)
    for (let j = 0; j < 3; j++) {
      lo[j] = Math.min(lo[j]!, q.bc[j]! - q.br)
      hi[j] = Math.max(hi[j]!, q.bc[j]! + q.br)
    }
  const bc: V3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2]
  const br = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2
  return {
    name: side === 1 ? 'legL' : 'legR',
    k: 0,
    bc,
    br,
    dist(x, y, zz) {
      let d = 1e9
      for (const { part: q, k } of pieces) {
        if (dist3(x, y, zz, q.bc) - q.br > d + k) continue
        d = smin(d, q.dist(x, y, zz), k)
      }
      return -smin(-d, y, 0.003)
    },
    info(x, y, zz, out) {
      let bd = Infinity
      let best = pieces[0]!
      for (const p of pieces) {
        const d = p.part.dist(x, y, zz)
        if (d < bd) {
          bd = d
          best = p
        }
      }
      best.part.info(x, y, zz, out)
      out.a = best.sub
    },
  }
}

const LEG_UNION_K = 0.006
const LEG_K = 0.035

/** The whole field: the body's parts blended in order, the legs unioned with each other, then onto the body. */
function cardenalField(parts: Part[], legs: Part[]): Field {
  const body = fieldOf(parts)
  return (x, y, z) => {
    const b = body(x, y, z)
    let l = Infinity
    for (const p of legs) {
      if (dist3(x, y, z, p.bc) - p.br > Math.min(l, b + LEG_K)) continue
      l = smin(l, p.dist(x, y, z), LEG_UNION_K)
    }
    return smin(b, l, LEG_K)
  }
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = [
  'body',
  'breast',
  'back',
  'head',
  'crest',
  'mask',
  'wing',
  'prim',
  'tail',
  'beak',
  'leg',
  'horn',
] as const
export type Region = (typeof REGIONS)[number]

/** The colours, the page's background and the eye's iris. */
export interface CardenalPalette {
  colors: Record<Region, Rgb>
  bg: string
  iris: string
}

const hex = (h: number): Rgb => [(h >> 16) & 255, (h >> 8) & 255, h & 255]
const colors = (c: Record<Region, number>) => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, hex(v)])) as Record<Region, Rgb>

/** D — hembra (the female): warm buff-tan, a paler buff breast, a greyer back, the crest, wings and tail tinged red, a
 * grey mask, the orange bill */
export const PALETTE: CardenalPalette = {
  colors: colors({
    body: 0xc9a87c,
    breast: 0xdcc296,
    back: 0xa8926e,
    head: 0xbfa077,
    crest: 0xc4644a,
    mask: 0x5c5452,
    wing: 0xbd5c48,
    prim: 0x9c4a3c,
    tail: 0xb04a3c,
    beak: 0xf37a3a,
    leg: 0xc49284,
    horn: 0x6a4e46,
  }),
  bg: '#e9f1e2',
  iris: '#2a1810',
}

/** no paper on the bill and the claws (the legs are papered: bare skin plain beside tiles reads too smooth) */
export const BARE_REGIONS: Region[] = ['beak', 'horn']
export const cardenalPaper = (): Paper => ({ colors: REGIONS.map((r) => PALETTE.colors[r]), tileW: TILE_W, tileH: TILE_H, vox: VOX })

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/**
 * The black mask, in the head frame (gallo units, from the head's centre; the same on every shape, scaled with the
 * head): round the bill's root, through the lores and round the eye (the eye at its upper back corner, a tile of black
 * above it), down over the chin and the throat as a bib; its top dips to a thin band over the bill's root, its back
 * edge slants forward as it goes down.
 */
const MASK = { eyeX: 0.075, top: 0.082, brow: 0.7, back: 0.02, slant: 0.2, bottom: -0.17, nape: 0.55 }
function inMask(p: V3, jit: number) {
  const g = toG(p)
  const x = g[0] - GH[0]
  const y = g[1] - GH[1] + jit
  if (y < MASK.bottom) return false
  const top = MASK.top - (x > MASK.eyeX ? MASK.brow * (x - MASK.eyeX) : MASK.nape * (MASK.eyeX - x))
  if (y > top) return false
  return x > MASK.back + MASK.slant * Math.max(0, 0.035 - y)
}

/**
 * Band layout. `jit` is ±half a tile per region cell, so band edges step. The bill and legs by part; the mask in the
 * head frame; the crest by part; the breast and back in the body's own tilted frame; the tail along each feather's
 * own length.
 */
function regionOf(name: string, info: PartInfo, jit: number, p: V3): Region {
  if (name === 'legL' || name === 'legR') {
    if (info.a === LEG_SUB.horn) return 'horn'
    if (info.a !== LEG_SUB.thigh) return 'leg'
    return p[1] <= S.cuffY ? 'leg' : 'breast'
  }
  if (name === 'tail') return 'tail'
  // the bill's colour is ink (cardenalInk): its region cells reach onto the face round it, so they stay the mask's
  // (the mask is bounded in the head frame, so the throat's bib takes whichever part is nearest there: neck, ruff or
  // the breast's top)
  if (name !== 'tailBase' && inMask(p, (jit * 0.4) / S.hs)) return 'mask'
  if (name === 'crest' || name === 'crestFront') return 'crest'
  if (name === 'head' || name === 'throat' || name === 'beak' || name === 'culmen') return 'head'
  if (name === 'tailBase') return p[1] > S.tailRoot[1] ? 'tail' : 'breast'
  // the body's own tilted frame: `up` across it, so the breast and back follow the body's slope
  const t = S.bodyTilt
  const q = sub(p, S.bodyC)
  const up = -Math.sin(t) * q[0] + Math.cos(t) * q[1]
  const along = Math.cos(t) * q[0] + Math.sin(t) * q[1]
  if (up < -0.35 * S.bodyR[1] + jit * 0.4 || (along > 0.35 * S.bodyR[0] && up < 0.35 * S.bodyR[1] + jit * 0.4)) return 'breast'
  if (up > 0.55 * S.bodyR[1] && along < 0.05 && Math.abs(p[2]) < 0.08) return 'back'
  return 'body'
}

function paint(parts: Part[], min: V3, dims: V3): Tiles {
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
/** root · body (pivoting at the hips) · two neck bones · head · jaw · crest · two (unused) wing bones (the wings are
 * hinged pieces) · tail · thigh, shank and foot per leg */
export const BONES = ['root', 'body', 'neck1', 'neck2', 'head', 'jaw', 'crest', 'wingL', 'wingR', 'tail', 'thighL', 'thighR', 'shankL', 'shankR', 'footL', 'footR'] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 3, 4, 4, 1, 1, 1, 1, 1, 10, 11, 12, 13]
export const BODY_BONE = 1
export const NECK_BONE = 2
export const HEAD_BONE = 4
export const JAW_BONE = 5
export const CREST_BONE = 6
export const TAIL_BONE = 9
const THIGH_BONE = 10

/** the rig's pivots (rest-pose cardenal space) */
function rigOf(s: Shape) {
  const n = s.neck
  const neck1: V3 = [n[0]![0] + 0.02, n[0]![1] + 0.03, 0]
  const neck2: V3 = [(n[1]![0] + n[2]![0]) / 2, (n[1]![1] + n[2]![1]) / 2, 0]
  const head = fromGs(s, [0.28, 0.85, 0])
  // the jaw's hinge just behind and below the gape's corners, so the lower mandible swings down as a wedge (a V)
  const jaw = fromGs(s, [0.405, 0.866, 0])
  // the crest's hinge at its root on the crown, so it rises and lies back about it
  const c0 = s.crest.pts[0]!
  const crest = fromGs(s, [GH[0] + c0[0] - 0.01, GH[1] + c0[1] + 0.02, 0])
  const w = s.wing.root
  const shoulder: V3 = [w[0], w[1] - 0.01, w[2] + 0.02]
  const tail: V3 = [s.tailRoot[0] + 0.03, s.tailRoot[1] - 0.005, 0]
  const pivots: V3[] = [
    [0, 0, 0],
    [s.hip[0], s.hip[1], 0],
    neck1,
    neck2,
    head,
    jaw,
    crest,
    shoulder,
    [shoulder[0], shoulder[1], -shoulder[2]],
    tail,
    [s.hip[0], s.hip[1], s.legZ.hip],
    [s.hip[0], s.hip[1], -s.legZ.hip],
    [s.hock[0], s.hock[1], s.legZ.hock],
    [s.hock[0], s.hock[1], -s.legZ.hock],
    [s.ankle[0], s.ankle[1], s.legZ.ankle],
    [s.ankle[0], s.ankle[1], -s.legZ.ankle],
  ]
  return { pivots, neck1, neck2, head }
}
/** each bone's pivot (BONES order) for a shape */
export const bonePivots = (v: CardenalVariant): V3[] => rigOf(SHAPES[v]).pivots

/** skinning groups: parts that move together */
const GROUP_OF: Record<string, number> = {
  torso: 0,
  breast: 0,
  rump: 0,
  belly: 0,
  tailBase: 0,
  ruff: 1,
  neck: 1,
  head: 2,
  throat: 2,
  beak: 2,
  culmen: 2,
  crestFront: 2,
  crest: 3,
  tail: 5,
  legL: 6,
  legR: 7,
}
const GROUPS = 8
const SKIN_TAU = 0.025

/** Bone weights (all 16) for a rest-pose point; `jawShare` is how much of the head's weight the jaw takes there,
 * unless the vertex's own share `jaw` is given (not NaN). */
function skinner(parts: Part[], jawShare: (p: V3) => number) {
  const d = new Float64Array(GROUPS)
  const e = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const { neck2 } = rigOf(S)
  const neckDir = norm(sub(S.neck[2]!, S.neck[1]!))
  // the crest's own share: rigid out on the blade, fading in from the crown's surface (the plain head ellipsoid), above
  // the eyes and behind the bill — so the crown never lifts with it and the blade turns whole (its flaps ride it)
  const skull = parts.find((q) => q.name === 'head')!
  return (p: V3, jaw: number): Float64Array => {
    d.fill(Infinity)
    for (const q of parts) {
      const g = GROUP_OF[q.name]
      if (g === undefined) continue
      if (dist3(...p, q.bc) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
    }
    if (d[6]! < d[7]!) d[7] = Infinity
    else d[6] = Infinity
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Number.isFinite(d[g]!) ? Math.exp(-(d[g]! - m) / SKIN_TAU) : 0
    w.fill(0)
    w[1] = e[0]! / sum
    const n2 = smooth(-0.035, 0.035, dot(sub(p, neck2), neckDir))
    w[2] = (e[1]! / sum) * (1 - n2)
    w[3] = (e[1]! / sum) * n2
    const crest = ((e[3]! + e[2]!) / sum) * crestShare(p, skull)
    const head = (e[2]! + e[3]!) / sum - crest
    const j = head > 1e-4 ? (Number.isNaN(jaw) ? jawShare(p) : jaw) : 0
    w[4] = head * (1 - j)
    w[5] = head * j
    w[6] = crest
    w[9] = e[5]! / sum
    for (let s = 0; s < 2; s++) {
      const lw = e[6 + s]! / sum
      if (lw < 1e-6) continue
      const shank = smooth(S.hock[1] + 0.02, S.hock[1] - 0.015, p[1])
      const foot = smooth(S.ankle[1] + 0.012, S.ankle[1] - 0.008, p[1])
      w[THIGH_BONE + s] = lw * (1 - shank)
      w[THIGH_BONE + 2 + s] = lw * (shank - foot)
      w[THIGH_BONE + 4 + s] = lw * foot
    }
    return w
  }
}

/** how much of the head's weight the crest takes at `p` (see skinner) */
function crestShare(p: V3, skull: Part) {
  const g = toG(p)
  const out = skull.dist(...p) / S.hs
  return smooth(0.004, 0.03, out) * smooth(0.04, 0.07, g[1] - GH[1]) * smooth(0.11, 0.08, g[0] - GH[0])
}

function addSkin(geo: THREE.BufferGeometry, weights: (i: number, p: V3) => Float64Array) {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const idx = new Uint16Array(pos.count * 4)
  const wt = new Float32Array(pos.count * 4)
  const order = BONES.map((_, i) => i)
  for (let v = 0; v < pos.count; v++) {
    const w = weights(v, [pos.getX(v), pos.getY(v), pos.getZ(v)])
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
/** the eyeball sunk well in, so it sits flush in the mask (never a knob standing off the head) */
const EYE_SINK = 0.045
const SOCKET_OUT = 0.04
/** The bill's parting (gallo units): the level plane y = y0 from the gape's corners (`back`) forward (see splitBeak). */
const SLIT_G = { y0: 0.88, back: 0.437 }
/** how far forward the jaw reaches (gallo units): past the bill's tip */
const JAW_TIP_G = 0.64
/** the parting in cardenal space (for the current shape) */
const slit = () => ({ y0: fromG([0, SLIT_G.y0, 0])[1], back: fromG([SLIT_G.back, 0, 0])[0], tip: fromG([JAW_TIP_G, 0, 0])[0] })
const MOUTH_DARK = -0.004
/** The face's ink (the gallo's, in the palette's colours): the bill's colour from its root line, then the mouth's dark
 * (its inside and the gape's line). */
export const cardenalInk = (): Ink => [
  { below: 0.012, color: PALETTE.colors.beak },
  { below: 0.0028, color: [0x3a, 0x14, 0x22] },
]
const BEAK_LINE_W = 0.0028 - 0.0016
const BEAK_INK_SLOPE = 3
/** where the bill starts (gallo units): a curved line round its root, further back at the top */
const beakX = (g: V3) => BEAK_FACE_X + 0.15 * (GH[1] - 0.03 - g[1]) + 0.6 * g[2] * g[2]

/** The bill's outline in its parting plane (on the plain field `f`, cardenal space): per x from the gape's corners
 * forward, the half-width there, and the x where the bill ends. */
function beakOutline(f: Field): { side: [number, number][]; tipX: number } {
  const sl = slit()
  const edgeZ = (x: number) => {
    let z = 0.06 * S.hs
    while (z > 0 && f(x, sl.y0, z) > 0) z -= 0.0005
    return z
  }
  const side: [number, number][] = []
  for (let x = sl.back; x < sl.tip; x += 0.004 * S.hs) {
    const z = edgeZ(x)
    if (z > 0) side.push([x, z])
  }
  let tipX = side[side.length - 1]![0]
  while (f(tipX, sl.y0, 0) < 0) tipX += 0.0005
  return { side, tipX }
}

/** Eyes and the bill's parting on the plain field `f`; `carve` cuts the sockets, `inkAt` / `lineAt` colour the bill and
 * its gape's line. */
function face(f: Field, eyeScale: number, beak: Part[]) {
  const E = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const dir = S.eyeDir
    const { p, n } = hitSurface(f, hat(S.eyeFrom), [dir[0], dir[1], dir[2] * side])
    return { p: add(p, n, -EYE_SINK * E), n, up: [0, 1, 0], fwd: [1, 0, 0] }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * E), r: 0.078 * E }))
  /** the jaw's share of the head's weight (in gallo units, the gallo's rule): all of it under the parting from the gape's
   * corners forward, a ramp behind them */
  const jawShare = (p: V3) => {
    const g = toG(p)
    if (Math.abs(g[2]) > 0.09 || g[1] > 0.92 || g[1] < 0.7) return 0
    const below = g[0] >= SLIT_G.back ? (g[1] < SLIT_G.y0 ? 1 : 0) : smooth(-0.004, 0.004, SLIT_G.y0 - g[1])
    return below * smooth(SLIT_G.back - 0.05, SLIT_G.back, g[0]) * smooth(JAW_TIP_G + 0.004, JAW_TIP_G - 0.002, g[0])
  }
  const near = (q: Part, p: V3, m: number) => dist3(...p, q.bc) - q.br < m
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      let d = base(x, y, z)
      for (const s of sockets) d = -smin(-d, dist3(x, y, z, s.c) - s.r, 0.02 * Math.min(1, S.hs / 0.53))
      return d
    }
  const beakInk = (p: V3) => {
    let d = 1
    for (const b of beak) if (near(b, p, 0.04)) d = Math.min(d, b.dist(...p))
    if (d > 0.03) return 1
    const g = toG(p)
    const out = Math.max((beakX(g) - g[0]) * S.hs, d - 0.008)
    return 0.012 + Math.min(0.05, Math.max(-0.0075, BEAK_INK_SLOPE * out))
  }
  const inkAt = beakInk
  const sl = slit()
  const { side, tipX } = beakOutline(f)
  const line: V3[] = [...side.map(([x, z]): V3 => [x, sl.y0, z]), [tipX, sl.y0, 0], ...[...side].reverse().map(([x, z]): V3 => [x, sl.y0, -z])]
  const lineC: V3 = [(sl.back + tipX) / 2, sl.y0, 0]
  const lineR = (tipX - sl.back) / 2 + 0.05
  const lineAt = (p: V3): [number, number, number, number] => {
    if (dist3(...p, lineC) > lineR) return [0.1, 0, 0, 0]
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
      const fade = smooth(sl.back + 0.012 * S.hs, sl.back, a[0] + ab[0] * k)
      best = [off[0], off[1], off[2], BEAK_LINE_W * 0.8 + 0.004 * fade]
    }
    return best
  }
  return { eyes, carve, inkAt, lineAt, jawShare }
}

/** Cuts the mesh along the bill's parting (the gallo's): every bill triangle crossing y = y0 from the gape's corners
 * forward is split there, each cut edge's new vertex doubled (+1 the upper copy, −1 the lower, 0 elsewhere). */
function splitBeak(geo: THREE.BufferGeometry): { geo: THREE.BufferGeometry; cut: Int8Array } {
  const sl = slit()
  const pos = Array.from(geo.attributes.position!.array as Float32Array)
  const nrm = Array.from(geo.attributes.normal!.array as Float32Array)
  const index = Array.from(geo.index!.array)
  const cut: number[] = new Array(pos.length / 3).fill(0)
  const y = (v: number) => pos[v * 3 + 1]!
  const up = (v: number) => y(v) >= sl.y0
  const zMax = 0.06 * S.hs
  const yBand = 0.03 * S.hs
  const inBeak = (a: number, b: number, c: number) => {
    const cx = (pos[a * 3]! + pos[b * 3]! + pos[c * 3]!) / 3
    const cz = (pos[a * 3 + 2]! + pos[b * 3 + 2]! + pos[c * 3 + 2]!) / 3
    return cx >= sl.back && cx < sl.tip && Math.abs(cz) < zMax && Math.abs(y(a) - sl.y0) < yBand
  }
  const made = new Map<string, [number, number]>()
  const crossing = (a: number, b: number): [number, number] => {
    const key = a < b ? `${a},${b}` : `${b},${a}`
    const had = made.get(key)
    if (had) return had
    const t = (sl.y0 - y(a)) / (y(b) - y(a))
    const p = [0, 1, 2].map((j) => pos[a * 3 + j]! + (pos[b * 3 + j]! - pos[a * 3 + j]!) * t)
    const n = norm([0, 1, 2].map((j) => nrm[a * 3 + j]! + (nrm[b * 3 + j]! - nrm[a * 3 + j]!) * t) as V3)
    const pair: [number, number] = [pos.length / 3, pos.length / 3 + 1]
    for (const side of [1, -1]) {
      pos.push(p[0]!, sl.y0, p[2]!)
      nrm.push(...n)
      cut.push(side)
    }
    made.set(key, pair)
    return pair
  }
  const out: number[] = []
  for (let i = 0; i < index.length; i += 3) {
    const tri = [index[i]!, index[i + 1]!, index[i + 2]!]
    const ups = tri.filter(up).length
    if (ups === 0 || ups === 3 || !inBeak(tri[0]!, tri[1]!, tri[2]!)) {
      out.push(...tri)
      continue
    }
    const alone = ups === 1 ? tri.findIndex(up) : tri.findIndex((v) => !up(v))
    const [l, p, q] = [tri[alone]!, tri[(alone + 1) % 3]!, tri[(alone + 2) % 3]!]
    const x = crossing(l, p)
    const z = crossing(l, q)
    const [xl, xo] = up(l) ? x : [x[1], x[0]]
    const [zl, zo] = up(l) ? z : [z[1], z[0]]
    out.push(l, xl, zl)
    out.push(xo, p, q, xo, q, zo)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nrm), 3))
  g.setIndex(out)
  return { geo: g, cut: Int8Array.from(cut) }
}

interface MouthPiece {
  pos: number[]
  nrm: number[]
  idx: number[]
  jaw: number[]
}

/**
 * The mouth's inside (the gallo's), hidden in the closed bill: the roof (on the head) and the floor (on the jaw) on the
 * cut, a dark sheet in the bill's middle plane whose rows fan from the head to the jaw, notched so the dark stays in
 * the throat of the V, and a wall across the back of the mouth.
 */
const MOUTH_SHEET = { x0: 0.428, half: 0.004, cols: 18, rows: 11, gap: 0.0006, notch: 0.45 }
function mouthParts(side: [number, number][], tipX: number): MouthPiece {
  const sl = slit()
  const m: MouthPiece = { pos: [], nrm: [], idx: [], jaw: [] }
  const vert = (p: V3, n: V3, jaw: number) => {
    m.pos.push(...p)
    m.nrm.push(...n)
    m.jaw.push(jaw)
    return m.jaw.length - 1
  }
  const tri = (a: number, b: number, c: number, n: V3) => {
    const P = (i: number): V3 => [m.pos[i * 3]!, m.pos[i * 3 + 1]!, m.pos[i * 3 + 2]!]
    const ab = sub(P(b), P(a))
    const ac = sub(P(c), P(a))
    const f: V3 = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]]
    if (dot(f, n) >= 0) m.idx.push(a, b, c)
    else m.idx.push(a, c, b)
  }
  const grid = (rows: number, cols: number, at: (r: number, c: number) => V3, n: V3, jaw: (r: number) => number) => {
    const base = m.jaw.length
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) vert(at(r, c), n, jaw(r))
    for (let r = 0; r < rows - 1; r++)
      for (let c = 0; c < cols - 1; c++) {
        const a = base + r * cols + c
        tri(a, a + cols, a + 1, n)
        tri(a + 1, a + cols, a + cols + 1, n)
      }
  }
  const outline: [number, number][] = [...side, [tipX - 0.002, 0]]
  for (const [n, jaw] of [
    [[0, -1, 0], 0],
    [[0, 1, 0], 1],
  ] as [V3, number][])
    grid(3, outline.length, (r, c) => [outline[c]![0], sl.y0, outline[c]![1] * 0.94 * (1 - r)], n, () => jaw)
  const { cols, rows, notch } = MOUTH_SHEET
  const x0 = fromG([MOUTH_SHEET.x0, 0, 0])[0]
  const half0 = MOUTH_SHEET.half * S.hs
  const x1 = tipX - 0.003
  const xMid = x0 + notch * (x1 - x0)
  for (const s of [1, -1])
    grid(
      rows,
      cols,
      (r, c) => {
        const v = Math.abs(1 - (2 * r) / (rows - 1))
        const xEnd = xMid + (x1 - xMid) * v ** 1.6
        const x = x0 + ((xEnd - x0) * c) / (cols - 1)
        const half = half0 * Math.min(1, (x1 + 0.002 - x) / 0.012)
        return [x, sl.y0 + half * (1 - (2 * r) / (rows - 1)), s * MOUTH_SHEET.gap]
      },
      [0, 0, s],
      (r) => r / (rows - 1),
    )
  const zb = side[0]![1] * 0.94
  grid(rows, 9, (r, c) => [sl.back + 0.002, sl.y0 + half0 * (1 - (2 * r) / (rows - 1)), zb * (c / 4 - 1)], [1, 0, 0], (r) => r / (rows - 1))
  return m
}

function withMouth(geo: THREE.BufferGeometry, m: MouthPiece): THREE.BufferGeometry {
  const p0 = geo.attributes.position!.array as Float32Array
  const n0 = geo.attributes.normal!.array as Float32Array
  const count = p0.length / 3
  const join = (a: Float32Array, b: number[]) => {
    const o = new Float32Array(a.length + b.length)
    o.set(a)
    o.set(b, a.length)
    return o
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(join(p0, m.pos), 3))
  out.setAttribute('normal', new THREE.BufferAttribute(join(n0, m.nrm), 3))
  out.setIndex([...Array.from(geo.index!.array), ...m.idx.map((i) => i + count)])
  return out
}

// ── flaps ───────────────────────────────────────────────────────────────────
/** Silhouette flaps: only along the crest's edge (pointing out along its blade, ragged feather tips) and round the tail's
 * outer end; never on the face, mask, bill, legs, body or belly. (The wings' edges get theirs on the wing pieces.) */
function bodyFlaps(body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, avoid: { p: V3; r: number }[]): Flap[][] {
  const tailLen = Math.max(...S.feathers.map((f) => f.len))
  const crestRoot = rigOf(S).pivots[CREST_BONE]!
  // the crest's reach (root → tip): its flaps thin out up the blade and none ride its top third, where head-on they
  // stacked into a ragged antenna (the fiesta crest's, tall and upright)
  const tip = S.crest.pts[S.crest.pts.length - 1]!
  const crestLen = dist3(...fromG([GH[0] + tip[0], GH[1] + tip[1], 0]), crestRoot)
  const crestKeep = (p: V3) => 0.6 * (1 - smooth(0.35, 0.68, dist3(...p, crestRoot) / crestLen))
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (avoid.some((a) => dist3(...p, a.p) < a.r)) return null
      const r = regionAt(tiles, p)
      const b = dominant(weights(p))
      const crest = b === CREST_BONE && r === 'crest' && weights(p)[CREST_BONE]! > 0.92
      const tail = b === TAIL_BONE && dist3(...p, S.tailRoot) > 0.6 * tailLen
      if (!crest && !tail) return null
      const keep = tail ? 0.35 : crestKeep(p)
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < keep ? PALETTE.colors[r] : null
    },
    (p) => (dominant(weights(p)) === TAIL_BONE ? norm(sub(p, S.tailRoot)) : norm(sub(p, crestRoot))),
    29,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    const b = dominant(weights(f.p))
    if (b === CREST_BONE) f.scale *= 0.75
    else if (f.n[1] > 0.6) {
      f.scale *= 0.7
      f.lift *= 0.5
    }
    out[b]!.push(f)
  }
  return out
}

// ── wings ───────────────────────────────────────────────────────────────────
/**
 * Each wing is two rigid pieces meshed on their own and hinged (the gallo's): the arm (the coverts and secondaries,
 * the shield on the flank) and the hand (the long primaries). Both drawn in the wing's own frame, open: span along +z
 * from the arm's root, the leading edge toward +x, the upper face toward +y. The outlines are the gallo's, stretched to
 * the shape's spans and chords (the cardinal's hand short and rounded, a songbird's).
 */
const WING_TH = 0.0085
const WING_RIM = 0.006
const WING_H = 0.0045
const WING_SIMPLIFY: SimplifySettings = { error: 0.0025, weights: { normal: 2 } }
const X_AXIS = new THREE.Vector3(1, 0, 0)
const Y_AXIS = new THREE.Vector3(0, 1, 0)
const Z_AXIS = new THREE.Vector3(0, 0, 1)
/** the folded arm's turn: span (+z) back along the flank, the leading edge (+x) up, the upper face (+y) out; then
 * sloped front-up by `tilt` with the body */
const foldQ = (tilt: number) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), tilt).multiply(new THREE.Quaternion(0.5, 0.5, 0.5, 0.5))
const WING_SWEEP = -0.2
const WING_TWIST = 0.5
const HAND_OPEN_Y = -0.01

function outlineSdf(pts: [number, number][]) {
  return (x: number, z: number) => {
    let d = Infinity
    let inside = false
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [ax, az] = pts[j]!
      const [bx, bz] = pts[i]!
      const ex = bx - ax
      const ez = bz - az
      const k = Math.min(1, Math.max(0, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)))
      d = Math.min(d, Math.hypot(x - ax - ex * k, z - az - ez * k))
      if (az > z !== bz > z && x < ax + ((z - az) * ex) / ez) inside = !inside
    }
    return inside ? -d : d
  }
}

const feathered = (base: (z: number) => number, z0: number, pitch: number, depth: number) => (z: number) => {
  const q = (((((z - z0) / pitch) % 1) + 1) % 1) * 2 - 1
  return base(z) + depth * (1 - Math.sqrt(Math.max(0, 1 - q * q)))
}

/** the gallo's arm: span 0.33, chord ≈ 0.23 at the root */
const ARM0 = { span: 0.33, chord: 0.23 }
/** the gallo's hand: 0.3 long, chord ≈ 0.19, tucked 0.07 under the arm */
const HAND0 = { len: 0.3, chord: 0.19, tuck: 0.07 }

/** The arm's outline (the gallo's, stretched): a straight leading edge, a round front at the wrist, the secondaries
 * scalloped along the trailing edge. */
function armOutline(w: WingShape): [number, number][] {
  const L = ARM0.span
  const R = 0.11
  const zc = L - R
  const le = (z: number) => 0.022 + (0.02 * z) / zc
  const xc = le(zc) - R
  const te = feathered((z) => -0.21 + (xc - R + 0.21) * (z / zc), zc, 0.036, 0.013)
  const pts: [number, number][] = []
  for (let z = 0.012; z < zc; z += 0.01) pts.push([le(z), z])
  for (let i = 0; i <= 16; i++) pts.push([xc + R * Math.cos((Math.PI * i) / 16), zc + R * Math.sin((Math.PI * i) / 16)])
  for (let z = zc; z > 0.03; z -= 0.003) pts.push([te(z), z])
  pts.push([-0.195, 0.012], [-0.1, 0], [0, 0], [0.016, 0.004])
  const kx = w.chord / ARM0.chord
  const kz = w.arm / ARM0.span
  return pts.map(([x, z]) => [x * kx, z * kz])
}

/** The hand's outline: the cardinal's folded primaries, a blade with a straight leading edge, full chord over its
 * inner half, then tapering to a rounded point; the primaries' tips scalloped along the trailing edge (fingers, when
 * fanned open). In the wing's frame: from `arm − tuck` out to `arm + hand`. */
function handOutline(w: WingShape): [number, number][] {
  const tuck = (HAND0.tuck * w.hand) / HAND0.len
  const z0 = w.arm - tuck
  const zt = w.arm + w.hand
  const C = w.handChord
  const u = (z: number) => (z - z0) / (zt - z0)
  const le = (z: number) => 0.004 - 0.25 * C * smooth(0.6, 1, u(z)) ** 2
  const te = feathered((z) => -C * (1 - 0.6 * smooth(0.45, 1, u(z)) ** 1.4), zt - 0.02, 0.026, 0.008)
  const pts: [number, number][] = []
  for (let z = z0; z < zt - 0.02; z += 0.006) pts.push([le(z), z])
  const xe = le(zt - 0.02)
  const xt = te(zt - 0.02)
  for (let i = 0; i <= 8; i++) {
    const a = (Math.PI * i) / 8
    pts.push([(xe + xt) / 2 + ((xe - xt) / 2) * Math.cos(a), zt - 0.02 + 0.02 * Math.sin(a)])
  }
  for (let z = zt - 0.02; z > z0; z -= 0.003) pts.push([te(z), z])
  pts.push([te(z0), z0])
  return pts
}

function wingField(outline: [number, number][], mid: (x: number, z: number) => number): Field {
  const d2 = outlineSdf(outline)
  return (x, y, z) => {
    const a = d2(x, z) + WING_RIM
    const b = Math.abs(y - mid(x, z)) - WING_TH + WING_RIM
    return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - WING_RIM
  }
}
const armMid = (w: WingShape) => (x: number, z: number) => -0.02 * ((z - w.arm / 2) / (w.arm / 2)) ** 2 - 0.009 * ((x + 0.04) / 0.07) ** 2
const handMid = (w: WingShape) => (_x: number, z: number) => -0.012 * Math.max(0, (z - w.arm) / w.hand) ** 2

/** The flank's surface (z, the left side) over a grid of (x, y): `at(x, y)` the body's side there. */
function flankOf(body: Field, min: [number, number], max: [number, number], cell: number) {
  const nx = Math.ceil((max[0] - min[0]) / cell) + 1
  const ny = Math.ceil((max[1] - min[1]) / cell) + 1
  const z = new Float64Array(nx * ny)
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const x = min[0] + i * cell
      const y = min[1] + j * cell
      let lo = 0
      let hi = 0.3
      if (body(x, y, 0) >= 0) hi = 0
      else {
        let s = 0
        while (body(x, y, s) < 0 && s < 0.3) s += 0.008
        lo = Math.max(0, s - 0.008)
        hi = s
        for (let k = 0; k < 12; k++) {
          const m = (lo + hi) / 2
          if (body(x, y, m) < 0) lo = m
          else hi = m
        }
      }
      z[i + nx * j] = hi
    }
  return (x: number, y: number) => {
    const fx = Math.min(nx - 1.001, Math.max(0, (x - min[0]) / cell))
    const fy = Math.min(ny - 1.001, Math.max(0, (y - min[1]) / cell))
    const i = Math.floor(fx)
    const j = Math.floor(fy)
    const u = fx - i
    const v = fy - j
    const at = (a: number, b: number) => z[a + nx * b]!
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v
  }
}

const WING_SINK = 0.003

/** The arm folded onto the flank (the gallo's foldedArm): turned into its folded place, each point pushed so the arm's
 * midsurface lies on the body's side there, its thickness kept. */
function foldedArm(geo: THREE.BufferGeometry, body: Field, w: WingShape): { geo: THREE.BufferGeometry; fold: V3 } {
  const flank = flankOf(body, [-0.4, 0.05], [0.3, 0.55], 0.004)
  const q = foldQ(w.tilt)
  const mid = armMid(w)
  const pos = geo.attributes.position as THREE.BufferAttribute
  const v = new THREE.Vector3()
  const mids: number[] = []
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    const h = v.y - mid(v.x, v.z)
    v.y = 0
    v.applyQuaternion(q)
    const x = v.x + w.at[0]
    const y = v.y + w.at[1]
    const m = flank(x, y) + WING_TH - WING_SINK
    mids.push(m)
    pos.setXYZ(i, x, y, m + h)
  }
  geo.computeVertexNormals()
  mids.sort((a, b) => a - b)
  return { geo, fold: [w.at[0], w.at[1], mids[mids.length >> 1]!] }
}

function mirrored(geo: THREE.BufferGeometry) {
  const g = geo.clone()
  const pos = g.attributes.position as THREE.BufferAttribute
  const nrm = g.attributes.normal as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    pos.setZ(i, -pos.getZ(i))
    nrm.setZ(i, -nrm.getZ(i))
  }
  const idx = Array.from(g.index!.array)
  for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2]!, idx[i + 1]!]
  g.setIndex(idx)
  return g
}

/** the folded arm lies above this height; the hand rests open in its own frame below it */
const ARM_FLOOR = 0.09

/** The wings' paper: the folded arm (above ARM_FLOOR) the coverts' red-tinged tan; the hand (resting open in the
 * wing's frame, far below) the primaries' darker red-brown past its root. */
function paintWings(min: V3, dims: V3, w: WingShape): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        const r: Region = p[1] > ARM_FLOOR || (Math.abs(p[2]) - w.arm) / w.hand < 0.15 ? 'wing' : 'prim'
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(r)
      }
  return { data, min, dims }
}

export interface Wings {
  /** [arm left, hand left, arm right, hand right] */
  pieces: THREE.BufferGeometry[]
  /** each piece's outline flaps (its own coordinates), the same order */
  flaps: Flap[][]
  /** the left arm's folded root (the right mirrors it) */
  fold: V3
  /** the folded arm's turn, as a quaternion [x, y, z, w] */
  foldQ: [number, number, number, number]
  /** the open wing's root at the shoulder (the left's) */
  root: V3
  /** the arm's span (the hand hinges at its tip) and the folded hand's place: [x, y, z] offset from where it opens and
   * its turn in toward the tail */
  arm: number
  handFold: V3
  handIn: number
  handLift: number
  tiles: Tiles
}

/** Sparse silhouette flaps along a wing piece's edges (its trailing edge and tip read ragged, feather by feather),
 * pointing back off the folded arm and out along the hand's span. */
function wingFlaps(geo: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, dir: V3, seed: number): Flap[] {
  return outlineFlaps(
    geo,
    { ...s, density: s.density * 0.8 },
    (p) => (hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 11) < 0.3 ? PALETTE.colors[regionAt(tiles, p)] : null),
    () => dir,
    seed,
  ).map((f) => ({ ...f, scale: f.scale * 0.8, lift: f.lift * 0.6 }))
}
const mirrorFlap = (f: Flap): Flap => ({ ...f, p: [f.p[0], f.p[1], -f.p[2]], n: [f.n[0], f.n[1], -f.n[2]], dir: [f.dir[0], f.dir[1], -f.dir[2]] })

function wingPieces(body: Field, simplify: boolean, flapSettings: OutlineFlapSettings): Wings {
  const w = S.wing
  const arm = wingField(armOutline(w), armMid(w))
  const hand = wingField(handOutline(w), handMid(w))
  const tuck = (HAND0.tuck * w.hand) / HAND0.len
  const { geo: armFine, fold } = foldedArm(surfaceNets(arm, [-w.chord - 0.03, -0.05, -0.02], [0.04, 0.025, w.arm + 0.02], WING_H), body, w)
  const handFine = surfaceNets(hand, [-w.handChord - 0.04, -0.05, w.arm - tuck - 0.02], [0.04, 0.025, w.arm + w.hand + 0.02], WING_H)
  const [armGeo, handGeo] = [armFine, handFine].map((g) => (simplify ? simplifyMesh(g, WING_SIMPLIFY) : g)) as [THREE.BufferGeometry, THREE.BufferGeometry]
  const pieces = [armGeo, handGeo, mirrored(armGeo), mirrored(handGeo)]
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const g of pieces) {
    g.computeBoundingBox()
    const b = g.boundingBox!
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, b.min.getComponent(i) - 0.03)
      max[i] = Math.max(max[i]!, b.max.getComponent(i) + 0.03)
    }
  }
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((max[i]! - min[i]!) / VOX) + 1) as V3
  const tiles = paintWings(min, dims, w)
  // the folded hand: turned end for end under the arm (its trailing edge now on top), that edge `tuckX` under the arm's
  // leading edge, its tip `over` past the arm's root, `under` it
  const handFold: V3 = [-w.handChord - w.tuckX, -w.under, w.hand - w.arm - w.over]
  const q = foldQ(w.tilt)
  const armFlaps = wingFlaps(armGeo, tiles, flapSettings, norm([-1, -0.35, 0]), 41)
  const handFlaps = wingFlaps(handGeo, tiles, flapSettings, [0, 0, 1], 43)
  return {
    pieces,
    flaps: [armFlaps, handFlaps, armFlaps.map(mirrorFlap), handFlaps.map(mirrorFlap)],
    fold,
    foldQ: [q.x, q.y, q.z, q.w],
    root: w.root,
    arm: w.arm,
    handFold,
    handIn: w.fold,
    handLift: w.lift,
    tiles,
  }
}

export interface WingRig {
  armPos: THREE.Vector3
  armQ: THREE.Quaternion
  handPos: THREE.Vector3
  handQ: THREE.Quaternion
}
const _open = new THREE.Quaternion()
const _turn = new THREE.Quaternion()
const _fold = new THREE.Quaternion()
/**
 * The wing `side` (0 left, 1 right) for a pose (the gallo's wingRig): folded against the flank (spread 0), lifted off
 * it (`wing`), or open out to the side (spread 1) and beating (`flap`, + = up), the hand unfolding from under the arm.
 */
export function wingRig(pose: CardenalPose, side: 0 | 1, wings: Pick<Wings, 'fold' | 'foldQ' | 'root' | 'arm' | 'handFold' | 'handIn' | 'handLift'>, out: WingRig) {
  const { fold, root, handFold: hf } = wings
  const s = pose.spread[side]
  const k = 1 - s
  out.armPos.set(fold[0] + (root[0] - fold[0]) * s, fold[1] + (root[1] - fold[1]) * s, fold[2] + (root[2] - fold[2]) * s)
  _open.setFromAxisAngle(Z_AXIS, WING_TWIST)
  _turn.setFromAxisAngle(Y_AXIS, WING_SWEEP)
  _open.premultiply(_turn)
  _turn.setFromAxisAngle(X_AXIS, -pose.flap[side])
  _open.premultiply(_turn)
  _fold.set(...wings.foldQ)
  out.armQ.copy(_fold).slerp(_open, s)
  _turn.setFromAxisAngle(X_AXIS, pose.wing[side])
  out.armQ.premultiply(_turn)
  out.handPos.set(hf[0] * k, hf[1] * k + HAND_OPEN_Y * s, wings.arm + hf[2] * k)
  out.handQ.setFromAxisAngle(Y_AXIS, -(Math.PI + wings.handLift) * k)
  _turn.setFromAxisAngle(X_AXIS, wings.handIn * k)
  out.handQ.premultiply(_turn)
  if (side === 1) {
    for (const v of [out.armPos, out.handPos]) v.z = -v.z
    for (const q of [out.armQ, out.handQ]) q.set(-q.x, -q.y, q.z, q.w)
  }
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Cardenal {
  /** the whole body, skinned to BONES; it carries `ink`, `inkLine`, `planeBias` and `shade` for tileMaterial */
  body: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  flaps: Flap[][]
  wings: Wings
}

function bounds(parts: Part[], pad: number): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, p.bc[i]! - p.br - pad)
      max[i] = Math.max(max[i]!, p.bc[i]! + p.br + pad)
    }
  min[1] = Math.max(min[1]!, -0.02)
  min[2] = Math.max(min[2]!, -0.25)
  max[2] = Math.min(max[2]!, 0.25)
  return { min, max }
}

const TAIL_BIAS = 0.45
const AO_STEPS: [number, number][] = [
  [0.01, 0.5],
  [0.02, 0.3],
  [0.032, 0.2],
]
const AO_K = 0.9
const AO_MIN = 0.45

/** `variant`: the kept pairing (AD or CD); `simplify`: null keeps the mesher's full grid. */
export function buildCardenal(variant: CardenalVariant, eyeScale: number, flapSettings: OutlineFlapSettings, simplify: CardenalSimplify | null): Cardenal {
  S = SHAPES[variant]
  const core = bodyParts()
  const plume = plumePart()
  const parts = [...core, plume]
  const legs = [legPart(1), legPart(-1)]
  const plain = cardenalField(parts, legs)
  const { eyes, carve, inkAt, lineAt, jawShare } = face(
    plain,
    eyeScale,
    parts.filter((q) => q.name === 'beak' || q.name === 'culmen'),
  )
  const f = carve(plain)
  const all = [...parts, ...legs]
  const b = bounds(all, 0.025)
  const { geo: whole, cut } = splitBeak(surfaceNets(f, b.min, b.max, MESH_H))
  const { side, tipX } = beakOutline(plain)
  const mouth = mouthParts(side, tipX)
  const body = withMouth(whole, mouth)
  const jawOf = new Float32Array(body.attributes.position!.count).fill(NaN)
  cut.forEach((c, i) => c && (jawOf[i] = c > 0 ? 0 : 1))
  mouth.jaw.forEach((j, i) => (jawOf[cut.length + i] = j))
  const skin = skinner(all, jawShare)
  const weights = (p: V3) => skin(p, NaN)
  const weightsOf = (i: number, p: V3) => skin(p, jawOf[i]!)
  const pos = body.attributes.position as THREE.BufferAttribute
  const nrm = body.attributes.normal as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const inkLine = new Float32Array(pos.count * 4)
  const bias = new Float32Array(pos.count * 3)
  const shade = new Float32Array(pos.count)
  const lock = new Uint8Array(pos.count)
  const sl = slit()
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const mouthIn = i >= cut.length
    ink[i] = mouthIn ? MOUTH_DARK : inkAt(p)
    inkLine.set(mouthIn ? [0.1, 0, 0, 0] : lineAt(p), i * 4)
    const w = weightsOf(i, p)
    // the tail fan lies flat: its tiles on the top (y) plane
    bias[i * 3 + 1] = TAIL_BIAS * w[TAIL_BONE]!
    // pin only the gape's cut rim and the mouth's inside (the bill's ink is weighed, not pinned: the pato's lesson)
    lock[i] = mouthIn || cut[i] || (Math.abs(p[1] - sl.y0) < 0.008 && p[0] > sl.back - 0.006 && ink[i]! < INK_KEEP) ? 1 : 0
    shade[i] = 1
    const onHead = w[HEAD_BONE]! + w[JAW_BONE]!
    if (onHead < 0.9) {
      const n: V3 = [nrm.getX(i), nrm.getY(i), nrm.getZ(i)]
      let occ = 0
      for (const [h, k] of AO_STEPS) occ += (k * Math.max(0, h - f(...add(p, n, h)))) / h
      shade[i] = 1 - (1 - onHead) * Math.min(1 - AO_MIN, AO_K * occ)
    }
  }
  body.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  body.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
  body.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  body.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  addSkin(body, weightsOf)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]!) / VOX) + 1) as V3
  const tiles = paint(all, b.min, dims)
  const avoid = eyes.map((e) => ({ p: e.p, r: 0.1 * eyeScale }))
  const flaps = bodyFlaps(body, tiles, flapSettings, weights, avoid)
  return { body: simplify ? simplifyCardenal(body, simplify, lock) : body, tiles, eyes, flaps, wings: wingPieces(plain, simplify !== null, flapSettings) }
}

/** the plain field of a shape (for probe scripts: what a wing piece at rest is buried in) */
export function cardenalFieldOf(variant: CardenalVariant): Field {
  S = SHAPES[variant]
  return cardenalField([...bodyParts(), plumePart()], [legPart(1), legPart(-1)])
}

const LIGHT_BONES = new Set(['tail', 'shankL', 'shankR', 'footL', 'footR'].map((b) => BONES.indexOf(b as (typeof BONES)[number])))

function lightShare(geo: THREE.BufferGeometry) {
  const si = geo.attributes.skinIndex!.array
  const sw = geo.attributes.skinWeight!.array
  const out = new Float32Array(si.length / 4)
  for (let v = 0; v < out.length; v++) for (let j = 0; j < 4; j++) if (LIGHT_BONES.has(si[v * 4 + j]!)) out[v] = out[v]! + sw[v * 4 + j]!
  return out
}

/** The light bones thinned on their own first with the rest pinned, then the rest with them pinned; `lock` in both. */
function simplifyCardenal(body: THREE.BufferGeometry, s: CardenalSimplify, lock: Uint8Array) {
  const light0 = lightShare(body)
  body.setAttribute('lock', new THREE.BufferAttribute(Float32Array.from(lock), 1))
  const first = simplifyMesh(body, s.light, lock.map((l, v) => (l || light0[v]! < 0.5 ? 1 : 0)))
  const light1 = lightShare(first)
  const locked = first.attributes.lock!.array
  const second = simplifyMesh(first, s.body, Uint8Array.from(light1, (t, v) => (t >= 0.5 || locked[v]! > 0.5 ? 1 : 0)))
  second.deleteAttribute('lock')
  return second
}

// ── pose ────────────────────────────────────────────────────────────────────
/** A foot's target: the ankle moved (dx, dy) from its rest place, and the toes curled (rad, − = toes down). */
export interface Foot {
  dx: number
  dy: number
  curl: number
}

export interface CardenalPose {
  /** the body's lift (model units), roll (rad, + = leans onto its right) and pitch (rad, + = breast up) */
  bob: number
  roll: number
  pitch: number
  /** the chest puffed out (1 = at rest) and the throat swollen (1 = at rest) */
  puff: number
  ruff: number
  /** the neck's two bends (rad, + = back) and its turn (rad, + = toward his left, split over both neck bones); the
   * head's nod (+ = bill up), turn (+ = toward his left) and tilt (+ = his right eye turned down) */
  neck: [number, number]
  neckYaw: number
  nod: number
  headYaw: number
  tilt: number
  /** the bill open (rad, + = the lower mandible drops) and the lower mandible's sideways grind (rad) */
  jaw: number
  jawSide: number
  /** the crest raised (0 = swept back at rest, 1 = up, − = laid flat) */
  crest: number
  /** each wing [left, right]: lifted off the flank (rad), opened out (0 folded … 1 open) and its stroke (rad, + = up) */
  wing: [number, number]
  spread: [number, number]
  flap: [number, number]
  /** the whole bird moved: up off the ground, forward (model units) and turned about its feet (rad, + = to his left) */
  hop: number
  lunge: number
  turn: number
  /** the tail lifted (rad, + = up) and swung to the side (rad) */
  tail: number
  tailSwing: number
  feet: [Foot, Foot]
}

const PLANTED: Foot = { dx: 0, dy: 0, curl: 0 }

/** Standing: square on his feet, head level, the crest a little raised. */
export const FROZEN: CardenalPose = {
  bob: 0,
  roll: 0,
  pitch: 0,
  puff: 1,
  ruff: 1,
  neck: [0, 0],
  neckYaw: 0,
  nod: 0,
  headYaw: 0,
  tilt: 0,
  jaw: 0,
  jawSide: 0,
  crest: 0,
  wing: [0, 0],
  spread: [0, 0],
  flap: [0, 0],
  hop: 0,
  lunge: 0,
  turn: 0,
  tail: 0,
  tailSwing: 0,
  feet: [
    { dx: 0.012, dy: 0, curl: 0 },
    { dx: -0.01, dy: 0, curl: 0 },
  ],
}

/** How much of each motion (1 = as designed, 0 = still) and the rate (× the clip's). */
export interface CardenalAmount {
  legs: number
  head: number
  crest: number
  wings: number
  tail: number
  bob: number
  rate: number
}
export const CARDENAL_AMOUNT: CardenalAmount = { legs: 1, head: 1, crest: 1, wings: 1, tail: 1, bob: 1, rate: 1 }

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

/** one hop (s), how high it goes, how deep the crouch before it and the landing's give: the cardinal goes about the
 * ground in two-footed hops */
const HOP = { t: 0.66, height: 0.07, crouch: 0.028, land: 0.02 }

/**
 * The walk — two-footed hops, on the spot: a crouch on both feet (knees folding, the tail dipping), a spring up with
 * the feet tucked and the toes curled, the crest pressed back by the air, a landing that gives on both legs with a
 * flick of the tail up; the wings stir with each spring.
 */
export function walkPose(t: number, headYaw = 0, a: CardenalAmount = CARDENAL_AMOUNT): CardenalPose {
  const u = ((((t * a.rate) / HOP.t) % 1) + 1) % 1
  // the flight: 0.3 → 0.72 of the hop, a parabola
  const air = u > 0.3 && u < 0.72 ? (u - 0.3) / 0.42 : -1
  const up = air >= 0 ? 4 * air * (1 - air) : 0
  const crouch = keyed(
    [
      [0, 0.4],
      [0.12, 0],
      [0.18, 0],
      [0.3, 1],
      [0.34, 0],
      [0.72, 0],
      [0.78, 0.75],
      [0.92, 0.3],
      [1, 0.4],
    ],
    u,
  )
  const tuck = air >= 0 ? Math.sin(Math.PI * air) : 0
  const foot = (): Foot => ({ dx: -0.012 * tuck * a.legs, dy: 0.018 * tuck * a.legs, curl: -0.5 * tuck * a.legs })
  const flick = keyed(
    [
      [0, 0.3],
      [0.1, 0],
      [0.72, 0],
      [0.8, 1],
      [0.95, 0.5],
      [1, 0.3],
    ],
    u,
  )
  return {
    ...FROZEN,
    hop: a.bob * HOP.height * up,
    bob: -a.legs * (HOP.crouch * crouch * (u < 0.5 ? 1 : HOP.land / HOP.crouch)),
    pitch: a.bob * (-0.06 * crouch + 0.04 * tuck),
    neck: [a.head * (0.04 * crouch - 0.03 * tuck), a.head * 0.02 * tuck],
    nod: a.head * (0.02 * crouch - 0.03 * tuck),
    headYaw,
    crest: a.crest * (0.2 - 0.35 * tuck + 0.1 * crouch),
    wing: [a.wings * 0.08 * tuck, a.wings * 0.08 * tuck],
    tail: a.tail * (-0.08 * crouch + 0.28 * flick - 0.05),
    feet: [foot(), foot()],
  }
}

/** one idle loop (s) */
export const IDLE = 7.6
/**
 * Standing about, alert: a slow breath; the crest rises and lies back again; the head flicks from one side to the other
 * in quick turns, holding each look with a tilt (an eye on the sky); the tail flicks up twice; a short look down.
 * (The blinks are the stage's, blinkAt.)
 */
export function idlePose(t: number, headYaw = 0, a: CardenalAmount = CARDENAL_AMOUNT): CardenalPose {
  const u = (((t * a.rate) % IDLE) + IDLE) % IDLE
  // quick head flicks: each turn takes 0.08 s, then holds
  const look = keyed(
    [
      [0.4, 0],
      [0.48, 0.7],
      [1.3, 0.7],
      [1.38, -0.5],
      [2.1, -0.5],
      [2.18, 0.25],
      [3.4, 0.25],
      [3.48, -0.8],
      [4.3, -0.8],
      [4.38, 0],
    ],
    u,
  )
  const cock = keyed(
    [
      [0.4, 0],
      [0.48, 0.35],
      [1.3, 0.35],
      [1.38, -0.2],
      [2.1, -0.2],
      [2.18, 0],
      [3.48, -0.45],
      [4.3, -0.45],
      [4.38, 0],
    ],
    u,
  )
  const crest = keyed(
    [
      [0, 0],
      [1.0, 0],
      [1.6, 1],
      [3.0, 1],
      [3.8, -0.3],
      [5.6, -0.3],
      [6.6, 0],
    ],
    u,
  )
  let flick = 0
  for (const at of [2.6, 5.9]) {
    const x = u - at
    if (x > 0 && x < 0.45) flick = Math.max(flick, x < 0.08 ? x / 0.08 : 1 - smooth(0.08, 0.45, x))
  }
  const peer = keyed(
    [
      [4.8, 0],
      [5.1, 1],
      [5.6, 1],
      [5.9, 0],
    ],
    u,
  )
  const breath = Math.sin((2 * Math.PI * t) / 2.4)
  return {
    ...FROZEN,
    bob: a.bob * 0.003 * breath,
    puff: 1 + a.bob * 0.012 * breath,
    pitch: a.bob * (0.008 * breath - 0.08 * peer),
    neck: [a.head * (-0.02 * breath - 0.15 * peer), a.head * -0.1 * peer],
    nod: a.head * (-0.25 * peer),
    headYaw: headYaw + a.head * look,
    tilt: a.head * cock,
    crest: a.crest * (0.15 + 0.85 * crest),
    wing: [a.wings * (0.02 + 0.06 * flick), a.wings * (0.02 + 0.06 * flick)],
    tail: a.tail * (0.02 * breath + 0.38 * flick),
    tailSwing: a.tail * 0.02 * Math.sin((2 * Math.PI * t) / 3.1),
  }
}

/** one eat loop (s) */
export const EAT = 4.8
/** how wide the bill opens (rad): the gape at the seed, holding it, each crack, and the swallow */
const JAW_OPEN = { gape: 0.55, hold: 0.07, crack: 0.26, gulp: 0.1 }
/** the seed's story: it lies on the ground until the bill closes on it (`take`), rides in the bill, cracked and
 * shrinking, until it's swallowed (`gone`) */
export const SEED = { take: 0.92, gone: 3.75 }
/** the cracks: when each starts (s); each opens the bill and grinds the lower mandible to one side */
const CRACKS = [1.6, 2.0, 2.4, 2.8, 3.2]

/**
 * Cracking a paper sunflower seed: the body tips forward and the head goes down to the seed on the ground (–0.6 s),
 * the bill gapes wide (a V) over it and closes on it (–0.95 s); the head comes up with the seed held in the bill
 * (–1.5 s); five cracks, the bill opening and the lower mandible grinding sideways, the head rocking with each, the
 * seed shrinking (–3.6 s); a swallow (the head tipping back, the bill parting a little) and a look about.
 */
export function eatPose(t: number, headYaw = 0, a: CardenalAmount = CARDENAL_AMOUNT, v: CardenalVariant = 'AD'): CardenalPose {
  const Pk = SHAPES[v].peck
  const u = (((t * a.rate) % EAT) + EAT) % EAT
  const down = keyed(
    [
      [0, 0],
      [0.6, 1],
      [0.98, 1],
      [1.45, 0],
    ],
    u,
  )
  const gape = keyed(
    [
      [0.45, 0],
      [0.72, 1],
      [0.84, 1],
      [0.95, 0],
    ],
    u,
  )
  const held = u > 0.9 && u < SEED.gone ? 1 : 0
  let crack = 0
  let side = 0
  CRACKS.forEach((at, i) => {
    const x = u - at
    if (x < 0 || x > 0.38) return
    const k = x < 0.1 ? smooth(0, 0.1, x) : 1 - smooth(0.16, 0.36, x)
    crack = Math.max(crack, k)
    side = (i % 2 ? -1 : 1) * Math.sin((Math.PI * x) / 0.38)
  })
  const gulpOn = smooth(3.62, 3.75, u) * (1 - smooth(4.0, 4.15, u))
  const look = keyed(
    [
      [4.15, 0],
      [4.25, 0.5],
      [4.6, 0.5],
      [4.7, 0],
    ],
    u,
  )
  const breath = Math.sin((2 * Math.PI * t) / 2.4)
  const stir = a.wings * (0.04 * down + 0.02 * crack)
  return {
    ...FROZEN,
    bob: a.bob * 0.003 * breath,
    puff: 1 + a.bob * 0.008 * breath,
    pitch: a.bob * Pk.pitch * down,
    neck: [a.head * (Pk.neck[0] * down - 0.04 * crack), a.head * (Pk.neck[1] * down + 0.1 * gulpOn)],
    nod: a.head * (Pk.nod * down + 0.05 * crack + 0.3 * gulpOn),
    headYaw: headYaw * (1 - down) + a.head * (0.08 * side + look),
    tilt: a.head * 0.1 * side,
    jaw: a.head * (JAW_OPEN.gape * gape + JAW_OPEN.hold * held * (1 - gape) + JAW_OPEN.crack * crack + JAW_OPEN.gulp * gulpOn),
    jawSide: a.head * 0.14 * side,
    crest: a.crest * (0.1 + 0.25 * crack - 0.2 * down),
    wing: [stir, stir],
    tail: a.tail * (0.2 * down + 0.04 * crack),
    feet: [PLANTED, PLANTED],
  }
}

/** The seed at time t of the eat clip: where it is (on the ground / held in the bill / gone) and its size (× its
 * whole size: it shrinks as it's cracked). */
export function seedAt(t: number, rate = 1): { held: boolean; shown: boolean; scale: number } {
  const u = (((t * rate) % EAT) + EAT) % EAT
  const eaten = CRACKS.filter((at) => u > at + 0.12).length
  return { held: u > SEED.take, shown: u < SEED.gone, scale: 1 - 0.12 * eaten }
}

/** one wing-flapping display (s) */
export const FLAP = 3.2
/**
 * Flapping: he rises onto his toes, breast up, crest raised, lifts the wings off his flanks and opens them wide above
 * his back (–0.5 s), beats them five times, the body bobbing to each downstroke (–2.2 s), folds them away (–2.7 s) and
 * settles with a shake.
 */
export function flapPose(t: number, headYaw = 0, a: CardenalAmount = CARDENAL_AMOUNT): CardenalPose {
  const u = (((t * a.rate) % FLAP) + FLAP) % FLAP
  const open = keyed(
    [
      [0.15, 0],
      [0.5, 1],
      [2.2, 1],
      [2.65, 0],
    ],
    u,
  )
  const rise = keyed(
    [
      [0, 0],
      [0.4, 1],
      [2.25, 1],
      [2.75, 0],
    ],
    u,
  )
  const beating = smooth(0.4, 0.55, u) * (1 - smooth(2.0, 2.25, u))
  const ph = 2 * Math.PI * 2.9 * (u - 0.45)
  const up = 0.5 + 0.5 * Math.cos(ph)
  const stroke = 0.6 + beating * 0.85 * Math.cos(ph)
  const shake = smooth(2.65, 2.75, u) * (1 - smooth(3.0, 3.15, u)) * Math.sin(2 * Math.PI * 12 * u)
  const w = a.wings
  return {
    ...FROZEN,
    bob: a.bob * (0.016 * rise + 0.012 * beating * (1 - up)),
    pitch: a.bob * 0.2 * rise,
    puff: 1 + a.bob * 0.03 * rise,
    neck: [a.head * 0.08 * rise, a.head * -0.12 * rise],
    nod: a.head * (0.06 * rise - 0.05 * beating * up),
    headYaw: headYaw * (1 - rise),
    crest: a.crest * (0.9 * rise - 0.2 * beating * up),
    spread: [w * open, w * open],
    flap: [w * stroke * open, w * stroke * open],
    wing: [w * 0.06 * shake, w * 0.06 * shake],
    tail: a.tail * (0.1 * rise + 0.08 * beating * Math.cos(ph - 1)),
    tailSwing: a.tail * 0.07 * shake,
  }
}

/** one song (s) */
export const SING = 5.6
/** the song's notes: [start (s), length (s), how wide the bill opens (rad)] — "cheer, cheer, cheer" (three slow wide
 * notes) then "purty-purty-purty-purty" (quick small ones) */
const NOTES: [number, number, number][] = [
  [0.9, 0.34, 0.34],
  [1.4, 0.34, 0.34],
  [1.9, 0.34, 0.36],
  [2.5, 0.14, 0.2],
  [2.68, 0.14, 0.24],
  [2.86, 0.14, 0.2],
  [3.04, 0.14, 0.24],
  [3.22, 0.14, 0.2],
  [3.4, 0.14, 0.24],
]

/**
 * Singing from a perch: the crest goes up and the head lifts, bill to the sky (–0.7 s), the throat swells; three slow
 * wide "cheer"s and a run of quick "purty"s, the bill opening and closing with each note and the head bobbing to the
 * phrase, the tail pressed down; then the head comes back down and the crest settles.
 */
export function singPose(t: number, headYaw = 0, a: CardenalAmount = CARDENAL_AMOUNT): CardenalPose {
  const u = (((t * a.rate) % SING) + SING) % SING
  const lift = keyed(
    [
      [0.1, 0],
      [0.7, 1],
      [3.8, 1],
      [4.5, 0],
    ],
    u,
  )
  let note = 0
  for (const [at, len, open] of NOTES) {
    const x = u - at
    if (x < 0 || x > len) continue
    note = Math.max(note, open * Math.sin((Math.PI * x) / len))
  }
  const breath = Math.sin((2 * Math.PI * t) / 2.4)
  return {
    ...FROZEN,
    bob: a.bob * (0.003 * breath + 0.006 * lift),
    puff: 1 + a.bob * (0.008 * breath + 0.03 * lift),
    ruff: 1 + a.bob * 0.08 * lift * (0.4 + note),
    pitch: a.bob * 0.12 * lift,
    neck: [a.head * 0.12 * lift, a.head * (0.15 * lift - 0.1 * note)],
    nod: a.head * (0.42 * lift + 0.15 * note),
    headYaw: headYaw * (1 - lift) + a.head * 0.15 * lift * Math.sin((2 * Math.PI * u) / 2.6),
    jaw: a.head * note,
    crest: a.crest * (0.1 + 1.4 * lift),
    wing: [a.wings * 0.04 * lift, a.wings * 0.04 * lift],
    tail: a.tail * (-0.14 * lift + 0.04 * note),
    tailSwing: a.tail * 0.03 * Math.sin((2 * Math.PI * t) / 3.1),
  }
}

/** Two-bone IK in the side plane: the drumstick's and shank's angles that put the ankle at (x, y) from the hip, the hock
 * bending back (a bird's). */
function legIK(L1: number, L2: number, hx: number, hy: number, x: number, y: number): [number, number] {
  const dx = x - hx
  const dy = y - hy
  const d = Math.min(L1 + L2 - 1e-4, Math.max(Math.abs(L1 - L2) + 1e-4, Math.hypot(dx, dy)))
  const phi = Math.atan2(dy, dx)
  const alpha = Math.acos(Math.min(1, Math.max(-1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))))
  const a1 = phi - alpha
  const kx = hx + L1 * Math.cos(a1)
  const ky = hy + L1 * Math.sin(a1)
  return [a1, Math.atan2(y - ky, x - kx)]
}

/** how far the crest turns (rad) per unit of the pose's `crest` (+ = up toward upright) */
const CREST_TURN = 0.42

/** Sets the rig's bones (BONES order) to a pose, for the shape `v`. */
export function applyPose(bones: THREE.Bone[], pose: CardenalPose, v: CardenalVariant = 'AD') {
  const s = SHAPES[v]
  const [root, body, neck1, neck2, head, jaw, crest, wingL, wingR, tail] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  root.position.set(pose.lunge, pose.hop, 0)
  root.rotation.set(0, pose.turn, 0)
  body.position.set(s.hip[0], s.hip[1] + pose.bob, 0)
  body.rotation.set(pose.roll, 0, pose.pitch)
  body.scale.setScalar(pose.puff)
  const back = 1 / pose.puff
  for (const b of [wingL, wingR, tail, bones[THIGH_BONE]!, bones[THIGH_BONE + 1]!]) b.scale.setScalar(back)
  neck1.rotation.set(0, pose.neckYaw * 0.5, pose.neck[0])
  neck1.scale.setScalar(back * pose.ruff)
  neck2.rotation.set(0, pose.neckYaw * 0.5, pose.neck[1])
  head.rotation.set(pose.tilt, -pose.headYaw, pose.nod, 'YZX')
  head.scale.setScalar(1 / pose.ruff)
  jaw.rotation.set(0, pose.jawSide, -pose.jaw)
  crest.rotation.set(0, 0, -CREST_TURN * pose.crest)
  wingL.rotation.set(-pose.wing[0], 0, 0)
  wingR.rotation.set(pose.wing[1], 0, 0)
  tail.rotation.set(pose.tailSwing, 0, -pose.tail)
  const thighA = Math.atan2(s.hock[1] - s.hip[1], s.hock[0] - s.hip[0])
  const shankA = Math.atan2(s.ankle[1] - s.hock[1], s.ankle[0] - s.hock[0])
  const L1 = Math.hypot(s.hock[0] - s.hip[0], s.hock[1] - s.hip[1])
  const L2 = Math.hypot(s.ankle[0] - s.hock[0], s.ankle[1] - s.hock[1])
  for (let i = 0; i < 2; i++) {
    const foot = pose.feet[i]!
    const [a1, a2] = legIK(L1, L2, s.hip[0], s.hip[1] + pose.bob, s.ankle[0] + foot.dx, s.ankle[1] + foot.dy)
    bones[THIGH_BONE + i]!.rotation.set(0, 0, a1 - thighA - pose.pitch)
    bones[THIGH_BONE + 2 + i]!.rotation.set(0, 0, a2 - shankA - (a1 - thighA))
    bones[THIGH_BONE + 4 + i]!.rotation.set(0, 0, foot.curl - (a2 - shankA))
  }
}

/** the bill's tip at rest (cardenal space) for the shape `v`, for placing the seed (see the stage) */
export const beakTip = (v: CardenalVariant): V3 => {
  const s = SHAPES[v]
  return fromGs(s, [0.39 + (0.535 - 0.39) * s.beakLen, 0.879, 0])
}
/** where a seed held in the bill sits (rest pose, cardenal space): between the mandibles, a little behind the tip */
export const seedHold = (v: CardenalVariant): V3 => {
  const s = SHAPES[v]
  return fromGs(s, [0.39 + (0.535 - 0.39) * s.beakLen - 0.045, 0.874, 0])
}

/** The blinks: every 3–4 s at uneven gaps with the odd double blink (the pato's). */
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
