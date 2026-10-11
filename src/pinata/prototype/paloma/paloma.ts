// PROTOTYPE — la paloma, the plaza pigeon of the Macroplaza (a feral rock pigeon, Columba livia) as a piñata garden
// bird, built procedurally once, standing, then posed by bones. Started from a copy of ../gallina/gallina.ts (itself the
// gallo's) and reshaped into a pigeon; the gallina is untouched.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a plump egg body sloping down to the tail (the back ~22° off
//             level), a deep chest that puffs forward, a short thick neck in a ruff, a small round head (≈ 0.27 of the
//             length), a slim straight bill with a bulbous cere at its root, a short square tail fan (four flat feathers
//             a side, laid nearly level), and two short legs under the middle of the body (a feathered drumstick, a
//             short bare shank, four toes, soles cut flat on y = 0). The head (head, throat, bill, cere) is drawn in the
//             gallo's head frame and moved and scaled into the pigeon's (headPart), so the gallo's bill — meshed whole,
//             cut along the gape (splitBeak), the jaw hinged just behind the gape so it opens as a V — carries over.
//             Paloma space: +x forward (bill), +y up (the ground is y = 0), +z the pigeon's left.
//   variant — the three kept variants (the user's picks: round 1's three shapes, all in B's pastel colours), a build
//             argument each: AB (A's real build: the photos' proportions) · BB (B's toy build: a 1.3× head, a rounder,
//             puffier body on shorter legs, bigger eyes — see the stage) · CB (C's fiesta build: A's with a fuller
//             courtship chest and ruff and a fanned tail, a denser paper fringe on the chest). One set of colours
//             (PALETTE: lavender, a mint and pink neck, plum bars and tail band); every marking sits on a part's own
//             frame (the neck's axis from the head, the wing's span, each tail feather's length) so it lands in place
//             on every shape.
//   skin    — 15 bones (root, body, two neck bones, head, jaw, two (unused) wing bones, tail, a thigh, shank and foot per
//             leg) weighted by nearness to each group of parts; the jaw takes the lower mandible, split from the head
//             exactly along the bill's cut.
//   wings   — rigid hinged pieces meshed on their own (the gallo's arm + hand: wingPieces / wingRig), the arm folded onto
//             the flank at rest and the long primaries (the hand) tucked under it, reaching back over the tail; opened
//             and beaten by the flap clip.
//   flaps   — tile-sized paper sheets at the silhouette only, sparse: the puffed chest and the tail's edge.
import * as THREE from 'three'
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'

/** Paper tile size — the fox's paper (the paloma is built in fox units, standing on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size: finer than the gallina's (0.008) for the smaller bird's slim bill and short toes. */
const MESH_H = 0.006
/** The body's simplification, the gallina's two passes (see simplifyPaloma): the tail and the shanks and feet on their
 * own, light, first; then the rest at half a cell with the normals weighed 3, the gape's rim pinned. */
export interface PalomaSimplify {
  body: SimplifySettings
  light: SimplifySettings
}
export const MESH_SIMPLIFY: PalomaSimplify = {
  body: { error: 0.003, weights: { normal: 3, planeBias: 4, shade: 4, ink: 3 } },
  light: { error: 0.0045, weights: { normal: 0.5, shade: 1 } },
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

/** The pigeon's shape. The head (headR, cere) is in the GALLO's head units (see headPart): moved to headC and scaled
 * by hs. */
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
  /** the bill's length from its root (× the gallo's) and its girth (× the gallo's) */
  beakLen: number
  beakW: number
  /** the cere (gallo head units): a bulbous lump on the bill's root */
  cere: { c: V3; r: V3 }
  /** the eye's place: a point inside the head (head-local, gallo units) and the direction out to the surface */
  eyeFrom: V3
  eyeDir: V3
  /** the neck collar's band edges, as shares of the neck's length down from the head's centre: slate, emerald, violet */
  collar: [number, number, number]
  tailRoot: V3
  tailBaseC: V3
  tailBaseR: V3
  feathers: Feather[]
  /** how far each tail feather's flat faces turn up from upright (rad, π/2 = lying flat) */
  tailLean: number
  /** where along a feather the dark tail band starts */
  bandAt: number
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
  /** the share of chest flaps kept (C's denser paper fringe) */
  chestFlaps: number
}

const TOES: [number, number][] = [
  [0, 0.068],
  [0.48, 0.056],
  [-0.48, 0.056],
  [Math.PI, 0.045],
]

// A — Paloma real: the photos' proportions (bill tip → tail tip ≈ 1.2 × the height, head ≈ 0.27 of the length, the
// chest the fullest part ahead of the legs, the back sloping ~22° down to a tail that ends low, a short tarsus)
const A: Shape = {
  bodyC: [-0.07, 0.27, 0],
  bodyR: [0.2, 0.13, 0.12],
  bodyTilt: 0.38,
  breastC: [0.07, 0.3, 0],
  breastR: [0.125, 0.135, 0.115],
  rumpC: [-0.2, 0.225, 0],
  rumpR: [0.1, 0.07, 0.08],
  rumpTilt: 0.42,
  bellyC: [-0.04, 0.18, 0],
  bellyR: [0.12, 0.07, 0.1],
  ruffC: [0.06, 0.39, 0],
  ruffR: [0.095, 0.075, 0.09],
  neck: [
    [0.05, 0.36, 0],
    [0.085, 0.415, 0],
    [0.11, 0.46, 0],
    [0.125, 0.49, 0],
  ],
  neckR: [0.082, 0.068, 0.058, 0.054],
  headC: [0.14, 0.52, 0],
  hs: 0.53,
  headR: [0.118, 0.108, 0.1],
  beakLen: 1.2,
  beakW: 0.7,
  cere: { c: [0.448, 0.909, 0], r: [0.036, 0.022, 0.03] },
  eyeFrom: [0.03, 0.03, 0],
  eyeDir: [0.34, 0.24, 0.91],
  collar: [0.42, 0.68, 1.0],
  tailRoot: [-0.24, 0.215, 0],
  tailBaseC: [-0.24, 0.22, 0],
  tailBaseR: [0.075, 0.045, 0.06],
  feathers: [
    { a0: -18, len: 0.22, off: [0, 0.004], z: 0.006, spread: 0, w: 0.026 },
    { a0: -19, len: 0.22, off: [0.004, 0], z: 0.018, spread: 0.006, w: 0.026 },
    { a0: -20, len: 0.215, off: [0.008, -0.004], z: 0.03, spread: 0.011, w: 0.026 },
    { a0: -21, len: 0.21, off: [0.012, -0.008], z: 0.041, spread: 0.016, w: 0.025 },
  ],
  tailLean: 1.42,
  bandAt: 0.72,
  hip: [0.0, 0.165],
  hock: [-0.035, 0.085],
  ankle: [0.0, 0.024],
  legZ: { hip: 0.058, hock: 0.052, ankle: 0.05 },
  thighR: [0.045, 0.04, 0.017],
  shankR: [0.012, 0.0105],
  toes: TOES,
  toeR: [0.0095, 0.0072],
  cuffY: 0.08,
  wing: { arm: 0.27, chord: 0.13, hand: 0.28, handChord: 0.085, at: [-0.19, 0.31], tilt: 0.36, root: [0.03, 0.37, 0.075], over: 0.17, under: 0.02, tuckX: 0.012, fold: 0, lift: 0 },
  peck: { pitch: -0.84, neck: [-1.02, -0.32], nod: 0.8 },
  chestFlaps: 0.22,
}

// B — Palomita juguete: a toy — the head 1.3× (hs), a rounder, puffier egg body held more level on shorter legs, a
// shorter tail; the eyes bigger (the stage's EYE_SCALE)
const B: Shape = {
  ...A,
  bodyC: [-0.06, 0.25, 0],
  bodyR: [0.19, 0.145, 0.14],
  bodyTilt: 0.26,
  breastC: [0.06, 0.27, 0],
  breastR: [0.13, 0.14, 0.13],
  rumpC: [-0.18, 0.22, 0],
  rumpR: [0.1, 0.08, 0.09],
  rumpTilt: 0.3,
  bellyC: [-0.04, 0.16, 0],
  bellyR: [0.13, 0.075, 0.115],
  ruffC: [0.05, 0.37, 0],
  ruffR: [0.1, 0.08, 0.1],
  neck: [
    [0.04, 0.34, 0],
    [0.07, 0.4, 0],
    [0.09, 0.445, 0],
    [0.105, 0.475, 0],
  ],
  neckR: [0.088, 0.074, 0.064, 0.06],
  headC: [0.12, 0.53, 0],
  hs: 0.69,
  beakLen: 1.05,
  cere: { c: [0.446, 0.909, 0], r: [0.034, 0.022, 0.03] },
  tailRoot: [-0.225, 0.22, 0],
  tailBaseC: [-0.225, 0.225, 0],
  tailBaseR: [0.075, 0.05, 0.065],
  feathers: [
    { a0: -10, len: 0.17, off: [0, 0.004], z: 0.007, spread: 0, w: 0.028 },
    { a0: -11, len: 0.17, off: [0.004, 0], z: 0.02, spread: 0.007, w: 0.028 },
    { a0: -12, len: 0.165, off: [0.008, -0.004], z: 0.033, spread: 0.013, w: 0.027 },
    { a0: -13, len: 0.16, off: [0.012, -0.008], z: 0.045, spread: 0.018, w: 0.026 },
  ],
  hip: [0.0, 0.135],
  hock: [-0.03, 0.07],
  ankle: [0.0, 0.022],
  thighR: [0.048, 0.042, 0.017],
  cuffY: 0.065,
  wing: { arm: 0.25, chord: 0.13, hand: 0.23, handChord: 0.085, at: [-0.175, 0.3], tilt: 0.26, root: [0.03, 0.36, 0.085], over: 0.12, under: 0.02, tuckX: 0.012, fold: 0, lift: 0 },
  peck: { pitch: -0.72, neck: [-0.98, -0.3], nod: 0.74 },
}

// C — Paloma de fiesta: A's build puffed for courtship — a fuller, rounder chest pushed forward, a bigger neck ruff, the
// tail fanned wider (five feathers a side, lifted a little), and a denser paper fringe on the chest
const C: Shape = {
  ...A,
  bodyTilt: 0.44,
  breastC: [0.095, 0.315, 0],
  breastR: [0.155, 0.165, 0.14],
  ruffC: [0.075, 0.405, 0],
  ruffR: [0.115, 0.095, 0.115],
  neckR: [0.095, 0.08, 0.066, 0.056],
  headC: [0.15, 0.535, 0],
  tailRoot: [-0.235, 0.22, 0],
  tailBaseC: [-0.235, 0.225, 0],
  tailBaseR: [0.085, 0.05, 0.08],
  feathers: [
    { a0: -4, len: 0.23, off: [0, 0.004], z: 0.006, spread: 0, w: 0.027 },
    { a0: -5, len: 0.23, off: [0.004, 0.001], z: 0.02, spread: 0.03, w: 0.027 },
    { a0: -6, len: 0.225, off: [0.008, -0.002], z: 0.034, spread: 0.06, w: 0.027 },
    { a0: -7, len: 0.22, off: [0.012, -0.005], z: 0.047, spread: 0.09, w: 0.026 },
    { a0: -8, len: 0.21, off: [0.016, -0.008], z: 0.059, spread: 0.12, w: 0.025 },
  ],
  wing: { ...A.wing, at: [-0.185, 0.315], tilt: 0.4 },
  chestFlaps: 0.5,
}

/** The three kept variants (the user's picks: each of round 1's shapes in B's colours), a build argument each. */
export type PalomaVariant = 'AB' | 'BB' | 'CB'
const SHAPES: Record<PalomaVariant, Shape> = { AB: A, BB: B, CB: C }

/** the shape being built (set at the start of buildPaloma; the build is synchronous) */
let S: Shape = A

// ── the head frame ──────────────────────────────────────────────────────────
/** the gallo's head centre: the head's parts are drawn round it in the gallo's units, then moved to the pigeon's */
const GH: V3 = [0.31, 0.915, 0]
/** paloma space → the gallo's head units, and back (for the shape `s`) */
const toGs = (s: Shape, p: V3): V3 => [GH[0] + (p[0] - s.headC[0]) / s.hs, GH[1] + (p[1] - s.headC[1]) / s.hs, GH[2] + (p[2] - s.headC[2]) / s.hs]
const fromGs = (s: Shape, g: V3): V3 => [s.headC[0] + (g[0] - GH[0]) * s.hs, s.headC[1] + (g[1] - GH[1]) * s.hs, s.headC[2] + (g[2] - GH[2]) * s.hs]
const toG = (p: V3) => toGs(S, p)
const fromG = (g: V3) => fromGs(S, g)
/** head-local (gallo units) → paloma space */
const hat = (l: V3): V3 => fromG(add(GH, l))

/** A part drawn in the gallo's head units, moved and scaled into the pigeon's head. */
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

/** the gallo's beak (its units): one cone and a ridge along its top (the culmen) curving down into a small hook; the
 * pigeon's is longer (beakLen, from its root) and slimmer (beakW) */
const BEAK_G: V3[] = [
  [0.39, 0.878, 0],
  [0.44, 0.878, 0],
  [0.486, 0.8785, 0],
  [0.518, 0.879, 0],
]
const BEAK_R = [0.042, 0.028, 0.0175, 0.008]
const CULMEN_G: V3[] = [
  [0.4, 0.9, 0],
  [0.455, 0.898, 0],
  [0.5, 0.891, 0],
  [0.527, 0.884, 0],
  [0.535, 0.876, 0],
]
const CULMEN_R = [0.025, 0.017, 0.0115, 0.0075, 0.0055]
const BEAK_FLAT = 0.8
const BEAK_FACE_X = 0.425
const beakPts = (pts: V3[]): V3[] => pts.map((p) => [0.39 + (p[0] - 0.39) * S.beakLen, p[1], p[2]])

/** the soft throat under the head (gallo units) */
const THROAT_C: V3 = [0.32, 0.85, 0]
const THROAT_R: V3 = [0.06, 0.04, 0.056]

function bodyParts(): Part[] {
  const parts: Part[] = []
  parts.push(ellipsoid('torso', S.bodyC, S.bodyR, 0, tilted(S.bodyTilt)))
  parts.push(ellipsoid('breast', S.breastC, S.breastR, 0.09))
  parts.push(ellipsoid('rump', S.rumpC, S.rumpR, 0.08, tilted(S.rumpTilt)))
  // the belly, low and wide between the thighs
  parts.push(ellipsoid('belly', S.bellyC, S.bellyR, 0.07))
  // the neck's ruff: the short thick neck flows into the chest and shoulders with no step
  parts.push(ellipsoid('ruff', S.ruffC, S.ruffR, 0.08, tilted(0.5)))
  parts.push(ellipsoid('tailBase', S.tailBaseC, S.tailBaseR, 0.05, tilted(-0.3)))
  parts.push(tube('neck', S.neck, S.neckR, 0.07))
  parts.push(headPart(ellipsoid('head', GH, S.headR, 0.06)))
  parts.push(headPart(ellipsoid('throat', THROAT_C, THROAT_R, 0.05)))
  const beakMid: V3 = [0.45, 0.88, 0]
  const w = S.beakW
  parts.push(headPart(squashed(tube('beak', beakPts(BEAK_G), BEAK_R.map((r) => r * w), 0.02), beakMid, [0, 0, 1], BEAK_FLAT)))
  parts.push(headPart(squashed(tube('culmen', beakPts(CULMEN_G), CULMEN_R.map((r) => r * w), 0.01), beakMid, [0, 0, 1], BEAK_FLAT)))
  // the cere: a soft white lump over the bill's root, its two halves swelling a little to the sides
  parts.push(headPart(ellipsoid('cere', S.cere.c, S.cere.r, 0.012)))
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
 * rounded end (a pigeon's tail fan ends square) */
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
function palomaField(parts: Part[], legs: Part[]): Field {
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
  'head',
  'neck1',
  'neck2',
  'back',
  'belly',
  'wing',
  'prim',
  'bar',
  'tail',
  'tailBand',
  'beak',
  'cere',
  'leg',
  'horn',
] as const
export type Region = (typeof REGIONS)[number]

/** The colours (every variant's: round 1's B, pastel toy, on a pale mint page): lavender with a mint and pink neck,
 * plum bars and tail band, a cream belly; coral-pink legs, a plum bill with a white cere. */
export const PALETTE: { colors: Record<Region, Rgb>; bg: string } = {
  colors: {
    body: [0xc7, 0xb5, 0xe8],
    head: [0xa8, 0x92, 0xd8],
    neck1: [0x86, 0xdc, 0xbc],
    neck2: [0xf4, 0x9c, 0xc4],
    back: [0xee, 0xe6, 0xfa],
    belly: [0xf6, 0xef, 0xfa],
    wing: [0xe4, 0xda, 0xf6],
    prim: [0x9a, 0x86, 0xce],
    bar: [0x7c, 0x5c, 0xbe],
    tail: [0xb6, 0xa2, 0xe0],
    tailBand: [0x7c, 0x5c, 0xbe],
    beak: [0x6c, 0x58, 0x7e],
    cere: [0xff, 0xfa, 0xf2],
    leg: [0xf4, 0x96, 0x98],
    horn: [0x8a, 0x6c, 0x84],
  },
  /** the page's background: the light body needs a tinted one */
  bg: '#e2f3ee',
}
/** no paper on the bill, the cere and the claws (the legs are papered: bare skin plain beside tiles reads too smooth) */
export const BARE_REGIONS: Region[] = ['beak', 'cere', 'horn']
export const palomaPaper = (): Paper => ({ colors: REGIONS.map((r) => PALETTE.colors[r]), tileW: TILE_W, tileH: TILE_H, vox: VOX })

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/** the neck's axis (from its root toward the head) and its length, for the shape being built */
const neckAxis = () => norm(sub(S.headC, S.neck[0]!))
const neckLen = () => Math.hypot(...sub(S.headC, S.neck[0]!))
/** how far down the neck a point is, from the head's centre, as a share of the neck's length: planes square to the
 * neck, so the collar's bands are rings round it that reach further down the breast in front than on the back */
const collarS = (p: V3) => dot(sub(S.headC, p), neckAxis()) / neckLen()

interface PaintCtx {
  eyes: V3[]
}

/** where the bill starts (gallo units): a curved line round its root, further back at the top */
const beakX = (g: V3) => BEAK_FACE_X + 0.15 * (GH[1] - 0.03 - g[1]) + 0.6 * g[2] * g[2]

/**
 * Band layout. `jit` is ±half a tile per region cell, so band edges step. The bill and legs by part; the collar by how
 * far down the neck; the belly and back in the body's own tilted frame; the tail along each feather's own length.
 */
function regionOf(name: string, info: PartInfo, jit: number, p: V3, _ctx: PaintCtx): Region {
  if (name === 'legL' || name === 'legR') {
    if (info.a === LEG_SUB.horn) return 'horn'
    if (info.a !== LEG_SUB.thigh) return 'leg'
    return p[1] <= S.cuffY ? 'leg' : 'belly'
  }
  // the cere's white is ink (palomaInk): its region cells reach onto the face round it, so they stay the head's tiles
  if (name === 'cere') return 'head'
  if (name === 'beak' || name === 'culmen') return toG(p)[0] > beakX(toG(p)) + 0.03 ? 'beak' : 'head'
  if (name === 'tail') {
    if (info.t < S.bandAt) return 'tail'
    return 'tailBand'
  }
  if (name === 'head' || name === 'throat') return 'head'
  const s = collarS(p) + (jit * 0.5) / neckLen()
  const [c0, c1, c2] = S.collar
  if (s < c0) return 'head'
  if (s < c1) return 'neck1'
  if (s < c2) return 'neck2'
  if (name === 'tailBase') return p[1] > S.tailRoot[1] ? 'tail' : 'belly'
  // the body's own tilted frame: `up` across it, so the belly and back follow the body's slope
  const t = S.bodyTilt
  const q = sub(p, S.bodyC)
  const up = -Math.sin(t) * q[0] + Math.cos(t) * q[1]
  const along = Math.cos(t) * q[0] + Math.sin(t) * q[1]
  if (up < -0.42 * S.bodyR[1] + jit * 0.4) return 'belly'
  if (up > 0.55 * S.bodyR[1] && along < 0.02 && Math.abs(p[2]) < 0.07) return 'back'
  return 'body'
}

function paint(parts: Part[], min: V3, dims: V3, ctx: PaintCtx): Tiles {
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
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(part.name, info, jit, p, ctx))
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
/** root · body (pivoting at the hips) · two neck bones · head · jaw · two wing bones (unused: the wings are hinged
 * pieces) · tail · thigh, shank and foot per leg */
export const BONES = ['root', 'body', 'neck1', 'neck2', 'head', 'jaw', 'wingL', 'wingR', 'tail', 'thighL', 'thighR', 'shankL', 'shankR', 'footL', 'footR'] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 3, 4, 1, 1, 1, 1, 1, 9, 10, 11, 12]
export const BODY_BONE = 1
export const NECK_BONE = 2
export const HEAD_BONE = 4
export const JAW_BONE = 5
export const TAIL_BONE = 8

/** the rig's pivots (rest-pose paloma space) */
function rigOf(s: Shape) {
  const n = s.neck
  const neck1: V3 = [n[0]![0] + 0.02, n[0]![1] + 0.04, 0]
  const neck2: V3 = [(n[1]![0] + n[2]![0]) / 2, (n[1]![1] + n[2]![1]) / 2, 0]
  const head = fromGs(s, [0.27, 0.85, 0])
  // the jaw's hinge just behind and below the gape's corners, so the lower mandible swings down as a wedge (a V)
  const jaw = fromGs(s, [0.405, 0.866, 0])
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
export const bonePivots = (v: PalomaVariant): V3[] => rigOf(SHAPES[v]).pivots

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
  cere: 2,
  tail: 5,
  legL: 6,
  legR: 7,
}
const GROUPS = 8
const SKIN_TAU = 0.025

/** Bone weights (all 15) for a rest-pose point; `jawShare` is how much of the head's weight the jaw takes there,
 * unless the vertex's own share `jaw` is given (not NaN). */
function skinner(parts: Part[], jawShare: (p: V3) => number) {
  const d = new Float64Array(GROUPS)
  const e = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const { neck2 } = rigOf(S)
  const neckDir = norm(sub(S.neck[2]!, S.neck[1]!))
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
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    w.fill(0)
    w[1] = e[0]! / sum
    const n2 = smooth(-0.035, 0.035, dot(sub(p, neck2), neckDir))
    w[2] = (e[1]! / sum) * (1 - n2)
    w[3] = (e[1]! / sum) * n2
    const head = e[2]! / sum
    const j = head > 1e-4 ? (Number.isNaN(jaw) ? jawShare(p) : jaw) : 0
    w[4] = head * (1 - j)
    w[5] = head * j
    w[8] = e[5]! / sum
    for (let s = 0; s < 2; s++) {
      const lw = e[6 + s]! / sum
      if (lw < 1e-6) continue
      const shank = smooth(S.hock[1] + 0.02, S.hock[1] - 0.015, p[1])
      const foot = smooth(S.ankle[1] + 0.012, S.ankle[1] - 0.008, p[1])
      w[9 + s] = lw * (1 - shank)
      w[11 + s] = lw * (shank - foot)
      w[13 + s] = lw * foot
    }
    return w
  }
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
/** the eyeball sunk well in (the pigeon's head is narrow: less and the eyes stand off it head-on) */
const EYE_SINK = 0.045
const SOCKET_OUT = 0.04
/** The bill's parting (gallo units): the level plane y = y0 from the gape's corners (`back`) forward (see splitBeak). */
const SLIT_G = { y0: 0.88, back: 0.437 }
/** how far forward the jaw reaches (gallo units): past the bill's tip */
const JAW_TIP_G = 0.64
/** the parting in paloma space (for the current shape) */
const slit = () => ({ y0: fromG([0, SLIT_G.y0, 0])[1], back: fromG([SLIT_G.back, 0, 0])[0], tip: fromG([JAW_TIP_G, 0, 0])[0] })
const MOUTH_DARK = -0.004
/** The face's ink (the gallo's, in the PALETTE's colours): the cere's white, the bill's dark horn from its root line,
 * then the mouth's dark (its inside and the gape's line). */
export const palomaInk = (): Ink => [
  { below: 0.0125, color: PALETTE.colors.cere },
  { below: 0.012, color: PALETTE.colors.beak },
  { below: 0.0028, color: [0x3a, 0x14, 0x22] },
]
const BEAK_LINE_W = 0.0028 - 0.0016
const CERE_INK = 0.01225
const BEAK_INK_SLOPE = 3

/** The bill's outline in its parting plane (on the plain field `f`, paloma space): per x from the gape's corners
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

/** Eyes and the bill's parting on the plain field `f`; `carve` cuts the sockets, `inkAt` / `lineAt` colour the bill,
 * its cere and its gape's line. */
function face(f: Field, eyeScale: number, beak: Part[], cere: Part) {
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
  /** the cere: white over its whole lump (the culmen runs through it), above the gape */
  const y0 = slit().y0
  const inkAt = (p: V3) => {
    const b = beakInk(p)
    if (!near(cere, p, 0.01) || p[1] < y0 + 0.004 * S.hs || toG(p)[0] < BEAK_FACE_X - 0.004) return b
    return cere.dist(...p) < 0.0035 ? CERE_INK : b
  }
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
/** Silhouette flaps: only on the puffed chest (the neck's lower band and the breast in front of the legs) and round the
 * tail fan's outer edge; never on the head, bill, legs, back, wings or the belly underneath. */
function bodyFlaps(body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, weights: (p: V3) => Float64Array, avoid: { p: V3; r: number }[]): Flap[][] {
  const tailLen = Math.max(...S.feathers.map((f) => f.len))
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      if (avoid.some((a) => dist3(...p, a.p) < a.r)) return null
      const r = regionAt(tiles, p)
      const b = dominant(weights(p))
      const chest = (b === BODY_BONE || b === NECK_BONE) && (r === 'body' || r === 'neck2') && p[0] > S.hip[0] + 0.03 && p[1] > S.hip[1] + 0.06
      const tail = b === TAIL_BONE && dist3(...p, S.tailRoot) > 0.55 * tailLen
      if (!chest && !tail) return null
      const keep = tail ? 0.35 : S.chestFlaps
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < keep ? PALETTE.colors[r] : null
    },
    (p) => (dominant(weights(p)) === TAIL_BONE ? norm(sub(p, S.tailRoot)) : norm([0.3, -1, 0])),
    29,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const f of flaps) {
    if (f.n[1] > 0.6) {
      f.scale *= 0.7
      f.lift *= 0.5
    }
    out[dominant(weights(f.p))]!.push(f)
  }
  return out
}

// ── wings ───────────────────────────────────────────────────────────────────
/**
 * Each wing is two rigid pieces meshed on their own and hinged (the gallo's): the arm (the coverts and secondaries,
 * the shield on the flank) and the hand (the long primaries). Both drawn in the wing's own frame, open: span along +z
 * from the arm's root, the leading edge toward +x, the upper face toward +y. The outlines are the gallo's, stretched to
 * the shape's spans and chords (the pigeon's hand long and pointed).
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

/** The hand's outline: the pigeon's long folded primaries, a blade with a straight leading edge, full chord over its
 * inner half, then tapering to a rounded point; the primaries' tips scalloped along the trailing edge (fingers, when
 * fanned open). In the wing's frame: from `arm − tuck` out to `arm + hand`. */
function handOutline(w: WingShape): [number, number][] {
  const tuck = (HAND0.tuck * w.hand) / HAND0.len
  const z0 = w.arm - tuck
  const zt = w.arm + w.hand
  const C = w.handChord
  const u = (z: number) => (z - z0) / (zt - z0)
  const le = (z: number) => 0.004 - 0.25 * C * smooth(0.6, 1, u(z)) ** 2
  const te = feathered((z) => -C * (1 - 0.82 * smooth(0.45, 1, u(z)) ** 1.4), zt - 0.02, 0.026, 0.008)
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

/** the two black bars across the folded arm, as shares of its span from the rear root (each slanting back down the
 * wing like a pigeon's, `BAR_SLANT` of the chord): bar, gap, bar */
const BARS: [number, number][] = [
  [0.05, 0.26],
  [0.43, 0.64],
]
const BAR_SLANT = 0.3
/** the folded arm lies above this height; the hand rests open in its own frame below it */
const ARM_FLOOR = 0.09

/** The wings' paper: the folded arm in its own frame (span from the rear root, chord down from the leading edge), pale
 * coverts with two bars across it near the rear, the hand (resting open in the wing's frame, far below) the primaries'
 * dark grey. Placed on the arm's own span, so the bars land the same on every shape. */
function paintWings(min: V3, dims: V3, w: WingShape): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const unfold = foldQ(w.tilt).invert()
  const v = new THREE.Vector3()
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        let r: Region = 'prim'
        if (p[1] > ARM_FLOOR) {
          v.set(p[0] - w.at[0], p[1] - w.at[1], 0).applyQuaternion(unfold)
          // v.z: along the span from the rear root; v.x: the chord (0 the leading edge, − toward the trailing edge)
          const u = (v.z + BAR_SLANT * v.x) / w.arm
          r = 'wing'
          for (const [a, b] of BARS) if (u > a && u < b) r = 'bar'
        } else if ((Math.abs(p[2]) - w.arm) / w.hand < 0.15) r = 'wing'
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(r)
      }
  return { data, min, dims }
}

export interface Wings {
  /** [arm left, hand left, arm right, hand right] */
  pieces: THREE.BufferGeometry[]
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

function wingPieces(body: Field, simplify: boolean): Wings {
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
  // the folded hand: turned end for end under the arm (its trailing edge now on top), that edge `tuckX` under the arm's
  // leading edge, its tip `over` past the arm's root, `under` it
  const handFold: V3 = [-w.handChord - w.tuckX, -w.under, w.hand - w.arm - w.over]
  const q = foldQ(w.tilt)
  return { pieces, fold, foldQ: [q.x, q.y, q.z, q.w], root: w.root, arm: w.arm, handFold, handIn: w.fold, handLift: w.lift, tiles: paintWings(min, dims, w) }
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
export function wingRig(pose: PalomaPose, side: 0 | 1, wings: Pick<Wings, 'fold' | 'foldQ' | 'root' | 'arm' | 'handFold' | 'handIn' | 'handLift'>, out: WingRig) {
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
export interface Paloma {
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

/** `variant`: the kept variant (AB, BB or CB: the shape; the colours are the same); `simplify`: null keeps the
 * mesher's full grid. */
export function buildPaloma(variant: PalomaVariant, eyeScale: number, flapSettings: OutlineFlapSettings, simplify: PalomaSimplify | null): Paloma {
  S = SHAPES[variant]
  const core = bodyParts()
  const plume = plumePart()
  const parts = [...core, plume]
  const legs = [legPart(1), legPart(-1)]
  const plain = palomaField(parts, legs)
  const cere = parts.find((q) => q.name === 'cere')!
  const { eyes, carve, inkAt, lineAt, jawShare } = face(
    plain,
    eyeScale,
    parts.filter((q) => q.name === 'beak' || q.name === 'culmen'),
    cere,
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
  const tiles = paint(all, b.min, dims, { eyes: eyes.map((e) => e.p) })
  const avoid = [...eyes.map((e) => ({ p: e.p, r: 0.1 * eyeScale })), { p: S.headC, r: 0.14 * S.hs }]
  const flaps = bodyFlaps(body, tiles, flapSettings, weights, avoid)
  return { body: simplify ? simplifyPaloma(body, simplify, lock) : body, tiles, eyes, flaps, wings: wingPieces(plain, simplify !== null) }
}

/** the plain field of a shape (for probe scripts: what a wing piece at rest is buried in) */
export function palomaFieldOf(variant: PalomaVariant): Field {
  S = SHAPES[variant]
  return palomaField([...bodyParts(), plumePart()], [legPart(1), legPart(-1)])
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
function simplifyPaloma(body: THREE.BufferGeometry, s: PalomaSimplify, lock: Uint8Array) {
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

export interface PalomaPose {
  /** the body's lift (model units), roll (rad, + = leans onto its right) and pitch (rad, + = breast up) */
  bob: number
  roll: number
  pitch: number
  /** the chest puffed out (1 = at rest) and the neck's ruff swollen (1 = at rest) */
  puff: number
  ruff: number
  /** the neck's two bends (rad, + = back) and its turn (rad, + = toward her left, split over both neck bones); the
   * head's nod (+ = bill up), turn (+ = toward her left) and tilt (+ = her right eye turned down) */
  neck: [number, number]
  neckYaw: number
  nod: number
  headYaw: number
  tilt: number
  /** the bill open (rad, + = the lower mandible drops) */
  jaw: number
  /** each wing [left, right]: lifted off the flank (rad), opened out (0 folded … 1 open) and its stroke (rad, + = up) */
  wing: [number, number]
  spread: [number, number]
  flap: [number, number]
  /** the whole bird moved: up off the ground, forward (model units) and turned about its feet (rad, + = to her left) */
  hop: number
  lunge: number
  turn: number
  /** the tail lifted (rad, + = up) and swung to the side (rad) */
  tail: number
  tailSwing: number
  feet: [Foot, Foot]
}

const PLANTED: Foot = { dx: 0, dy: 0, curl: 0 }

/** Standing: square on her feet, head level. */
export const FROZEN: PalomaPose = {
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
  wing: [0, 0],
  spread: [0, 0],
  flap: [0, 0],
  hop: 0,
  lunge: 0,
  turn: 0,
  tail: 0,
  tailSwing: 0,
  feet: [
    { dx: 0.015, dy: 0, curl: 0 },
    { dx: -0.012, dy: 0, curl: 0 },
  ],
}

/** How much of each motion (1 = as designed, 0 = still) and the rate (× the clip's). */
export interface PalomaAmount {
  legs: number
  head: number
  wings: number
  tail: number
  bob: number
  rate: number
}
export const PALOMA_AMOUNT: PalomaAmount = { legs: 1, head: 1, wings: 1, tail: 1, bob: 1, rate: 1 }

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

/** the neck's lever: from neck1's pivot up to the head (a turn of the neck by a moves the head by about −a × this) */
const neckArm = (s: Shape) => {
  const r = rigOf(s)
  return Math.hypot(r.head[0] - r.neck1[0], r.head[1] - r.neck1[1])
}

/** one full stride (s), its length, how high a foot lifts, how far its toes curl, the share of it a foot is planted: a
 * quick short-stepped pigeon walk */
const STRIDE = { t: 0.72, len: 0.085, lift: 0.04, curl: 0.7, stance: 0.6 }
/** the head-bob: how far the head thrusts forward, and the share of each step it holds still in space */
const HEAD_BOB = { reach: 0.045, hold: 0.6 }

function strideFoot(u: number, a: number): Foot {
  if (u < STRIDE.stance) return { dx: a * STRIDE.len * (0.5 - u / STRIDE.stance), dy: 0, curl: 0 }
  const v = (u - STRIDE.stance) / (1 - STRIDE.stance)
  const s = Math.sin(Math.PI * v)
  return { dx: a * STRIDE.len * (-0.5 + v * v * (3 - 2 * v)), dy: a * STRIDE.lift * s ** 0.8, curl: -a * STRIDE.curl * s ** 1.5 }
}

/**
 * The walk, on the spot: the feet alternate in quick short steps, the body rocks toward the planted foot; the head
 * holds still in space (sliding back against the body as it walks on) then thrusts forward once per step — the
 * pigeon's head-bob; the wings stir, the tail bounces a beat behind.
 */
export function walkPose(t: number, headYaw = 0, a: PalomaAmount = PALOMA_AMOUNT, v: PalomaVariant = 'AB'): PalomaPose {
  const u = ((((t * a.rate) / STRIDE.t) % 1) + 1) % 1
  const w = (u * 2) % 1
  // hold: the head slides back from +1 to −1 while it holds, then snaps forward over the rest of the step
  const hold = w < HEAD_BOB.hold ? 1 - (2 * w) / HEAD_BOB.hold : -1 + 2 * smooth(HEAD_BOB.hold, 1, w)
  const hx = a.head * HEAD_BOB.reach * hold
  const n1 = -hx / neckArm(SHAPES[v])
  const stir = a.wings * 0.03 * (1 + Math.sin(4 * Math.PI * u))
  return {
    ...FROZEN,
    bob: -0.004 - a.bob * 0.006 * (0.5 + 0.5 * Math.cos(4 * Math.PI * (u - 0.05))),
    roll: a.bob * 0.06 * Math.sin(2 * Math.PI * u),
    pitch: -0.03,
    neck: [n1 - 0.05, 0.03],
    nod: -n1 + 0.02,
    headYaw,
    wing: [stir, stir],
    tail: a.tail * 0.05 * Math.sin(4 * Math.PI * u - 1.3),
    tailSwing: a.tail * 0.05 * Math.sin(2 * Math.PI * u - 1),
    feet: [strideFoot(u, a.legs), strideFoot((u + 0.5) % 1, a.legs)],
  }
}

/** one idle loop (s) */
export const IDLE = 7.2
/**
 * Standing about: a slow breath and a glance about; then she preens — the neck turns back and down to her left
 * shoulder, the bill nibbling at the feathers (the bill parting a little with each nibble); back up; a ruffle (every
 * feather puffed at once, a quick shake, the wings lifting a hair, the tail wagging) and she settles sleek again.
 * (The blinks are the stage's, blinkAt.)
 */
export function idlePose(t: number, headYaw = 0, a: PalomaAmount = PALOMA_AMOUNT): PalomaPose {
  const u = (((t * a.rate) % IDLE) + IDLE) % IDLE
  const glance = keyed(
    [
      [0.3, 0],
      [0.55, 1],
      [1.1, 1],
      [1.35, -1],
      [1.9, -1],
      [2.15, 0],
    ],
    u,
  )
  const preen = keyed(
    [
      [2.3, 0],
      [2.75, 1],
      [4.1, 1],
      [4.5, 0],
    ],
    u,
  )
  const nibble = preen * (u > 2.75 && u < 4.1 ? 0.5 - 0.5 * Math.cos(2 * Math.PI * 4 * (u - 2.75)) : 0)
  const fluff = keyed(
    [
      [4.8, 0],
      [5.0, 1],
      [5.6, 1],
      [6.1, 0],
    ],
    u,
  )
  const shake = fluff * Math.sin(2 * Math.PI * 9 * (u - 4.8)) * (1 - smooth(5.4, 5.7, u))
  const breath = Math.sin((2 * Math.PI * t) / 2.6)
  const stir = a.wings * (0.025 + 0.015 * breath + 0.12 * fluff)
  return {
    ...FROZEN,
    bob: a.bob * (0.003 * breath + 0.006 * fluff),
    puff: 1 + a.bob * (0.01 * breath + 0.07 * fluff),
    ruff: 1 + a.bob * (0.1 * fluff),
    roll: a.bob * 0.07 * shake,
    pitch: a.bob * (0.008 * breath - 0.05 * preen),
    neck: [a.head * (-0.02 * breath + 0.25 * preen), a.head * (0.25 * preen - 0.05 * nibble)],
    neckYaw: a.head * 1.0 * preen,
    nod: a.head * (-0.75 * preen - 0.1 * nibble),
    headYaw: headYaw * (1 - preen) + a.head * (0.45 * glance + 0.65 * preen),
    tilt: a.head * (0.3 * glance - 0.4 * preen + 0.25 * shake),
    jaw: a.head * 0.18 * nibble,
    wing: [stir + a.wings * 0.12 * preen, stir],
    tail: a.tail * (0.02 * breath + 0.06 * fluff),
    tailSwing: a.tail * (0.03 * Math.sin((2 * Math.PI * t) / 3.1) + 0.12 * shake),
  }
}

/** one eat loop (s) */
export const EAT = 4.4
/** the pecks: when each starts (s) and where it aims (head turn, rad) — at scattered seed */
const PECKS: [number, number][] = [
  [0.62, 0.1],
  [1.0, -0.12],
  [1.38, 0.04],
  [1.76, -0.06],
]
/** how wide the bill opens (rad): each peck (a V), and the swallow */
const JAW_OPEN = { peck: 0.55, gulp: 0.14 }

/**
 * Pecking seed off the ground: the body tips forward and the head goes down to the ground (–0.6 s), the tail rising;
 * four quick pecks at scattered seed, each a jab down with the bill opening wide as a V and snapping shut (–2.1 s);
 * the head comes up (–2.6 s) and tips back to swallow, the bill parting a little (–3.4 s); then she stands a moment.
 */
export function eatPose(t: number, headYaw = 0, a: PalomaAmount = PALOMA_AMOUNT, v: PalomaVariant = 'AB'): PalomaPose {
  const P = SHAPES[v].peck
  const u = (((t * a.rate) % EAT) + EAT) % EAT
  const down = keyed(
    [
      [0, 0],
      [0.6, 1],
      [2.1, 1],
      [2.6, 0],
    ],
    u,
  )
  let open = 0
  let jab = 0
  const aim = keyed(
    PECKS.flatMap(([at, yaw]): [number, number][] => [
      [at - 0.12, yaw],
      [at + 0.26, yaw],
    ]),
    u,
  )
  for (const [at] of PECKS) {
    const x = u - at
    if (x < 0 || x > 0.34) continue
    open = Math.max(open, x < 0.12 ? smooth(0, 0.12, x) : 1 - smooth(0.16, 0.24, x))
    jab = Math.max(jab, smooth(0.02, 0.13, x) * (1 - smooth(0.19, 0.34, x)))
  }
  const gulpOn = smooth(2.7, 2.85, u) * (1 - smooth(3.3, 3.5, u))
  const gulp = gulpOn * (0.5 - 0.5 * Math.cos(2 * Math.PI * 3 * (u - 2.7)))
  const breath = Math.sin((2 * Math.PI * t) / 2.6)
  const stir = a.wings * (0.04 * down + 0.02 * jab)
  return {
    ...FROZEN,
    bob: a.bob * 0.003 * breath,
    puff: 1 + a.bob * 0.008 * breath,
    pitch: a.bob * P.pitch * down,
    neck: [a.head * (P.neck[0] * down - 0.1 * jab), a.head * (P.neck[1] * down + 0.1 * gulpOn)],
    nod: a.head * (P.nod * down - 0.06 * jab + 0.35 * gulpOn),
    headYaw: headYaw * (1 - down) + a.head * aim * down,
    jaw: a.head * (JAW_OPEN.peck * open * down + JAW_OPEN.gulp * gulp),
    wing: [stir, stir],
    tail: a.tail * (0.18 * down + 0.04 * jab),
    feet: [PLANTED, PLANTED],
  }
}

/** one wing-flapping display (s) */
export const FLAP = 3.2
/**
 * Flapping: she rises onto her toes, breast up, lifts the wings off her flanks and opens them wide above her back
 * (–0.5 s), claps and beats them five times, the body bobbing to each downstroke (–2.2 s), folds them away (–2.7 s)
 * and settles with a shake.
 */
export function flapPose(t: number, headYaw = 0, a: PalomaAmount = PALOMA_AMOUNT): PalomaPose {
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
  // the top of each stroke goes past upright (the clap over the back)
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
    spread: [w * open, w * open],
    flap: [w * stroke * open, w * stroke * open],
    wing: [w * 0.06 * shake, w * 0.06 * shake],
    tail: a.tail * (0.1 * rise + 0.06 * beating * Math.cos(ph - 1)),
    tailSwing: a.tail * 0.07 * shake,
  }
}

/** one courtship loop (s) */
export const COO = 6.4
/**
 * The courtship coo: the neck swells into a ruff and the chest puffs (–0.6 s), the tail lowers and drags, and she
 * turns a full circle in place in short shuffling steps, bowing three times as she goes (the head ducking, the bill
 * parting for the coo, the ruff swelling further with each), then deflates sleek again.
 */
export function cooPose(t: number, headYaw = 0, a: PalomaAmount = PALOMA_AMOUNT): PalomaPose {
  const u = (((t * a.rate) % COO) + COO) % COO
  const swell = keyed(
    [
      [0, 0],
      [0.6, 1],
      [5.4, 1],
      [6.1, 0],
    ],
    u,
  )
  // the turn: a full circle between 0.8 s and 5.2 s, in steps (each foot shuffles as she turns)
  const spin = smooth(0.8, 5.2, u)
  const steps = 0.8 < u && u < 5.2 ? (u - 0.8) / 0.55 : 0
  const ph = steps % 1
  const stepUp = steps > 0 ? Math.sin(Math.PI * ph) : 0
  const left = Math.floor(steps) % 2 === 0
  const foot = (on: boolean): Foot => (on ? { dx: 0.01 * stepUp * a.legs, dy: 0.025 * stepUp * a.legs, curl: -0.4 * stepUp * a.legs } : PLANTED)
  // the bows: at 1.6, 3.0 and 4.4 s
  let bow = 0
  for (const at of [1.6, 3.0, 4.4]) {
    const x = u - at
    if (x > -0.3 && x < 0.6) bow = Math.max(bow, x < 0.15 ? smooth(-0.3, 0.15, x) : 1 - smooth(0.25, 0.6, x))
  }
  const coo = bow * (0.5 - 0.5 * Math.cos(2 * Math.PI * 3 * u))
  return {
    ...FROZEN,
    turn: a.legs * 2 * Math.PI * spin,
    bob: a.bob * (0.004 * swell - 0.008 * bow),
    puff: 1 + a.bob * (0.07 * swell + 0.02 * bow),
    ruff: 1 + a.bob * (0.22 * swell + 0.06 * bow),
    pitch: a.bob * (0.12 * swell - 0.32 * bow),
    neck: [a.head * (0.12 * swell - 0.35 * bow), a.head * (-0.08 * swell - 0.25 * bow)],
    nod: a.head * (-0.1 * swell - 0.15 * bow),
    headYaw: headYaw * (1 - swell),
    jaw: a.head * 0.1 * coo,
    wing: [a.wings * 0.05 * swell, a.wings * 0.05 * swell],
    tail: a.tail * (-0.32 * swell + 0.1 * bow),
    tailSwing: a.tail * 0.06 * Math.sin(2 * Math.PI * 1.8 * u) * swell,
    feet: [foot(left), foot(!left)],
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

/** Sets the rig's bones (BONES order) to a pose, for the shape `v`. */
export function applyPose(bones: THREE.Bone[], pose: PalomaPose, v: PalomaVariant = 'AB') {
  const s = SHAPES[v]
  const [root, body, neck1, neck2, head, jaw, wingL, wingR, tail] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  root.position.set(pose.lunge, pose.hop, 0)
  root.rotation.set(0, pose.turn, 0)
  body.position.set(s.hip[0], s.hip[1] + pose.bob, 0)
  body.rotation.set(pose.roll, 0, pose.pitch)
  body.scale.setScalar(pose.puff)
  const back = 1 / pose.puff
  for (const b of [wingL, wingR, tail, bones[9]!, bones[10]!]) b.scale.setScalar(back)
  neck1.rotation.set(0, pose.neckYaw * 0.5, pose.neck[0])
  neck1.scale.setScalar(back * pose.ruff)
  neck2.rotation.set(0, pose.neckYaw * 0.5, pose.neck[1])
  head.rotation.set(pose.tilt, -pose.headYaw, pose.nod, 'YZX')
  head.scale.setScalar(1 / pose.ruff)
  jaw.rotation.set(0, 0, -pose.jaw)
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
    bones[9 + i]!.rotation.set(0, 0, a1 - thighA - pose.pitch)
    bones[11 + i]!.rotation.set(0, 0, a2 - shankA - (a1 - thighA))
    bones[13 + i]!.rotation.set(0, 0, foot.curl - (a2 - shankA))
  }
}

/** the bill's tip at rest (paloma space) for the shape `v`, for placing the seed under the peck (see the stage) */
export const beakTip = (v: PalomaVariant): V3 => {
  const s = SHAPES[v]
  return fromGs(s, [0.39 + (0.535 - 0.39) * s.beakLen, 0.876, 0])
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
