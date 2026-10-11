// PROTOTYPE — el tucán: the keel-billed toucan (Ramphastos sulfuratus, the tucán pico canoa of the southern jungles), a
// piñata garden bird built procedurally once, standing, then posed by bones. Started from the loro's recipe
// (../loro/loro.ts: the bill as two solids of its own, hinged wing pieces, the flap clip, the leg IK).
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a plump egg body carried fairly upright, a short neck under
//             a nape mass, a small round head, a long squared tail held on from the back line and short legs with
//             zygodactyl feet (two toes forward, two back) standing under the body's mass. Tucán space: +x forward (the
//             bill), +y up (the ground is y = 0), +z the bird's left.
//   bill    — THE bill: two solids meshed on their own, each a lens-sectioned tube laterally flattened, deep at the base
//             and curving gently down to the tip (the upper mandible on the head bone, the lower on the jaw bone, hinged
//             at the gape's back corner so it drops as a V), their inner faces inked dark, a dark pocket carved into the
//             face behind them. Its colour bands are tiles laid along the bill's own length and depth (`billOf`).
//   variant — the three kept variants (the user's picks: every shape in the alebrije colours), AC, BC and CC: a shape,
//             SHAPES[shapeOf(variant)] (A the real keel-billed toucan, B a toy: round, big head and eyes, a short fat
//             bill; C a fiesta toco: carried more upright, a longer tail and a longer, more curved bill), then the
//             colours C (COLORS: the turquoise alebrije with the toco's bill).
//   colours — every marking is laid on a part's own frame (the torso's axis and the angle round it, head-local lines,
//             the bill's length and depth, the wing's tile rows, each tail feather's length), so it fits every shape.
//   skin    — 16 bones (root, body, two neck bones, head, jaw, two unused wing bones, tail, thigh, shank and foot per
//             leg, the nape) weighted by nearness to each group of parts.
//   wings   — rigid hinged pieces meshed on their own (the gallo's arm + hand: wingPieces / wingRig), folded onto the
//             flank at rest along the tipped body, opened and beaten by the flap clip.
//   flaps   — tile-sized paper sheets at the silhouette only: the back, the rump and the tail's edges.
import * as THREE from 'three'
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type PartInfo, type V3, ellipsoid, fieldOf, hitSurface, smin, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'

/** Paper tile size — the fox's paper (the tucán is built in fox units, standing on y = 0 like the fox). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size: the eye sockets and the mouth pocket hold their shape at this. */
const MESH_H = 0.008
/** The bill's own mesher cell: a big hard piece with a thin tip. */
const BILL_H = 0.0045
/** The body's simplification: half a cell, the normals weighed 3 (the vaca's); the bill thinned on its own. */
export interface TucanSimplify {
  body: SimplifySettings
  bill: SimplifySettings
}
export const MESH_SIMPLIFY: TucanSimplify = {
  body: { error: 0.004, weights: { normal: 3, planeBias: 4, shade: 4, ink: 3 } },
  bill: { error: 0.0014, weights: { normal: 2, ink: 4 } },
}

/** The kept variants (the user's picks): a shape, then the colours it wears (C, the alebrije, on all three). */
export const VARIANTS = ['CC', 'AC', 'BC'] as const
export type TucanVariant = (typeof VARIANTS)[number]
type TucanShape = 'A' | 'B' | 'C'
const shapeOf = (v: TucanVariant) => v[0] as TucanShape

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
const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
/** smooth max (an intersection) */
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k)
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
/** A tail feather (a flat ribbon): its root's offset from the tail's root along the tail (x) and up (y), out from the
 * middle (z), its length, its widest half-width, its tip (0 square … 1 a point) and how far its tip leans out. */
interface TailFeather {
  off: [number, number]
  z: number
  len: number
  w: number
  point: number
  spread: number
  /** its own extra angle (rad) below the tail's heading */
  droop: number
}

/** The bill in head units (from the head's centre): its length, the upper's and lower's depth at the base, its half
 * width at the base and how far the gape curves down by the tip. */
interface BillShape {
  len: number
  up: number
  lo: number
  w: number
  drop: number
}

interface Shape {
  /** the torso: an egg tipped up `tilt` rad from horizontal, radii (along, deep, wide) */
  torso: { c: V3; r: V3; tilt: number }
  breast: { c: V3; r: V3 }
  belly: { c: V3; r: V3 }
  /** the nape mass behind the head that the back runs into */
  nape: { c: V3; r: V3 }
  neck: V3[]
  neckR: number[]
  /** where the head is and its scale (the head and bill are drawn round HC in head units, see headPart) */
  headC: V3
  head: number
  headR: V3
  /** the eye's size (× the stage's base eye scale) */
  eye: number
  bill: BillShape
  /** the tail: its root, heading (rad below straight back) and feathers */
  tail: { root: V3; angle: number; feathers: TailFeather[] }
  hip: [number, number]
  hock: [number, number]
  ankle: [number, number]
  legZ: { hip: number; hock: number; ankle: number }
  thighR: [number, number, number]
  shankR: [number, number]
  /** where the leg's feathered thigh ends (y): below it the bare papered shank */
  cuffY: number
  /** the wing: the folded arm's root (x, y), the fold's tilt (rad: along the body), the open wing's root at the
   * shoulder, the arm's and hand's lengths and the chord */
  wing: { at: [number, number]; tilt: number; root: V3; arm: number; hand: number; chord: number; handFold: V3 }
  /** the eat clip's dip (rad: the body's pitch, the neck's bends, the head's nod; − = down), found by forward kinematics
   * so the open bill's tip meets a fruit on the ground in front */
  eat: { pitch: number; neck: [number, number]; nod: number }
}

/** zygodactyl toes: [angle out from straight forward (rad, + = toward the outside), length] */
const TOES: [number, number][] = [
  [0.16, 0.07],
  [-0.42, 0.064],
  [Math.PI - 0.5, 0.058],
  [Math.PI + 0.3, 0.05],
]

/** the head units' centre: the head and bill are drawn round it, then moved (and scaled) to the shape's head */
const HC: V3 = [0.08, 0.53, 0]

const feathers = (len: number, w: number, n: number, step: number): TailFeather[] =>
  Array.from({ length: n }, (_, i) => ({ off: [i * 0.008, -i * 0.004] as [number, number], z: 0.012 + i * 0.022, len: len - i * step, w, point: 0.12, spread: 0.01 * i, droop: 0.02 * i }))

const SHAPES: Record<TucanShape, Shape> = {
  // A — the real keel-billed toucan: a plump egg tipped ~57°, a small head, the bill ≈ 0.6 of the body (0.28 long,
  // 0.12 deep at the base), the long square tail on from the back line
  A: {
    torso: { c: [-0.045, 0.3, 0], r: [0.215, 0.13, 0.125], tilt: 1.0 },
    breast: { c: [0.03, 0.33, 0], r: [0.115, 0.135, 0.12] },
    belly: { c: [-0.04, 0.21, 0], r: [0.1, 0.08, 0.108] },
    nape: { c: [0.0, 0.49, 0], r: [0.072, 0.08, 0.072] },
    neck: [
      [0.035, 0.4, 0],
      [0.055, 0.455, 0],
      [0.068, 0.5, 0],
    ],
    neckR: [0.1, 0.085, 0.076],
    headC: [0.075, 0.53, 0],
    head: 1,
    headR: [0.085, 0.082, 0.074],
    eye: 1,
    bill: { len: 0.34, up: 0.08, lo: 0.05, w: 0.029, drop: 0.05 },
    tail: { root: [-0.165, 0.2, 0], angle: 0.5, feathers: feathers(0.34, 0.03, 4, 0.025) },
    hip: [0.0, 0.18],
    hock: [-0.03, 0.1],
    ankle: [0.015, 0.035],
    legZ: { hip: 0.06, hock: 0.06, ankle: 0.055 },
    thighR: [0.045, 0.038, 0.022],
    shankR: [0.017, 0.015],
    cuffY: 0.1,
    wing: { at: [-0.135, 0.19], tilt: 1.0, root: [0.0, 0.4, 0.085], arm: 0.24, hand: 0.27, chord: 0.15, handFold: [-0.05, -0.03, -0.035] },
    eat: { pitch: -0.5, neck: [-0.05, -0.05], nod: -0.56 },
  },
  // B — a toy toucan: a rounder, shorter body, a 1.3× head with bigger eyes, a short fat bill (0.7 of A's length),
  // a shorter tail and stubby legs
  B: {
    torso: { c: [-0.04, 0.29, 0], r: [0.19, 0.145, 0.14], tilt: 1.05 },
    breast: { c: [0.03, 0.31, 0], r: [0.125, 0.145, 0.135] },
    belly: { c: [-0.03, 0.2, 0], r: [0.11, 0.09, 0.12] },
    nape: { c: [-0.005, 0.475, 0], r: [0.085, 0.085, 0.085] },
    neck: [
      [0.03, 0.39, 0],
      [0.05, 0.44, 0],
      [0.062, 0.48, 0],
    ],
    neckR: [0.11, 0.096, 0.088],
    headC: [0.07, 0.53, 0],
    head: 1.3,
    headR: [0.085, 0.082, 0.076],
    eye: 1.45,
    bill: { len: 0.183, up: 0.07, lo: 0.047, w: 0.028, drop: 0.025 },
    tail: { root: [-0.15, 0.2, 0], angle: 0.42, feathers: feathers(0.24, 0.032, 4, 0.02) },
    hip: [0.0, 0.17],
    hock: [-0.025, 0.1],
    ankle: [0.015, 0.035],
    legZ: { hip: 0.066, hock: 0.066, ankle: 0.06 },
    thighR: [0.05, 0.042, 0.024],
    shankR: [0.02, 0.018],
    cuffY: 0.1,
    wing: { at: [-0.13, 0.19], tilt: 1.05, root: [0.0, 0.39, 0.1], arm: 0.22, hand: 0.22, chord: 0.15, handFold: [-0.05, -0.03, -0.04] },
    eat: { pitch: -0.65, neck: [-0.05, -0.05], nod: -0.72 },
  },
  // C — a fiesta toco: carried more upright (~66°), a longer tail, a longer bill (1.12× A's) with more curve
  C: {
    torso: { c: [-0.05, 0.31, 0], r: [0.22, 0.13, 0.125], tilt: 1.15 },
    breast: { c: [0.02, 0.36, 0], r: [0.11, 0.14, 0.12] },
    belly: { c: [-0.045, 0.21, 0], r: [0.095, 0.08, 0.105] },
    nape: { c: [-0.005, 0.52, 0], r: [0.072, 0.08, 0.072] },
    neck: [
      [0.025, 0.43, 0],
      [0.045, 0.485, 0],
      [0.058, 0.53, 0],
    ],
    neckR: [0.1, 0.085, 0.076],
    headC: [0.068, 0.565, 0],
    head: 1.08,
    headR: [0.085, 0.082, 0.074],
    eye: 1.05,
    bill: { len: 0.352, up: 0.078, lo: 0.046, w: 0.028, drop: 0.075 },
    tail: { root: [-0.15, 0.19, 0], angle: 0.62, feathers: feathers(0.42, 0.03, 4, 0.03) },
    hip: [-0.005, 0.18],
    hock: [-0.035, 0.1],
    ankle: [0.01, 0.035],
    legZ: { hip: 0.06, hock: 0.06, ankle: 0.055 },
    thighR: [0.045, 0.038, 0.022],
    shankR: [0.017, 0.015],
    cuffY: 0.1,
    wing: { at: [-0.125, 0.2], tilt: 1.15, root: [0.0, 0.42, 0.085], arm: 0.25, hand: 0.27, chord: 0.15, handFold: [-0.05, -0.03, -0.035] },
    eat: { pitch: -0.5, neck: [-0.05, -0.05], nod: -0.5 },
  },
}

/** the eye's scale for a shape (× the stage's base) */
export const eyeScaleOf = (variant: TucanVariant) => SHAPES[shapeOf(variant)].eye

// ── the head frame ──────────────────────────────────────────────────────────
/** tucán space → head units (round HC) and back */
const toH = (s: Shape, p: V3): V3 => [HC[0] + (p[0] - s.headC[0]) / s.head, HC[1] + (p[1] - s.headC[1]) / s.head, HC[2] + (p[2] - s.headC[2]) / s.head]
/** head-local (head units, from HC) → tucán space */
const hat = (s: Shape, l: V3): V3 => [s.headC[0] + l[0] * s.head, s.headC[1] + l[1] * s.head, s.headC[2] + l[2] * s.head]
/** tucán space → head-local (head units) */
const local = (s: Shape, p: V3): V3 => sub(toH(s, p), HC)

/** A part drawn in head units, moved (and scaled) into the shape's head. */
function headPart(s: Shape, q: Part): Part {
  return {
    name: q.name,
    k: q.k * s.head,
    bc: hat(s, sub(q.bc, HC)),
    br: q.br * s.head,
    dist: (x, y, z) => q.dist(...toH(s, [x, y, z])) * s.head,
    info: (x, y, z, out) => {
      q.info(...toH(s, [x, y, z]), out)
      out.r *= s.head
    },
  }
}

/** the bill's root (head-local x): the front of the head */
const BILL_X0 = 0.05
/** the gape's height at the bill's root (head-local y) */
const GAPE_Y = -0.02
/** how far the bill's solids run back into the face behind the root */
const BILL_BACK = 0.035
/** the gap between the mandibles (head units) */
const BILL_GAP = 0.0015
/** the jaw's hinge (head-local): at the gape's back corner, a hair above it */
const JAW_HINGE_L: V3 = [BILL_X0 + 0.004, GAPE_Y + 0.004, 0]
/** the mouth's pocket carved into the face behind the bill (head-local) */
const POCKET = { c: [BILL_X0 - 0.008, GAPE_Y - 0.003, 0] as V3, r: [0.03, 0.011, 0.018] as V3 }

function bodyParts(s: Shape): Part[] {
  const parts: Part[] = []
  parts.push(ellipsoid('torso', s.torso.c, s.torso.r, 0, tilted(s.torso.tilt)))
  parts.push(ellipsoid('breast', s.breast.c, s.breast.r, 0.08))
  parts.push(ellipsoid('belly', s.belly.c, s.belly.r, 0.07))
  parts.push(tube('neck', s.neck, s.neckR, 0.07))
  parts.push(ellipsoid('nape', s.nape.c, s.nape.r, 0.07))
  parts.push(headPart(s, ellipsoid('head', HC, s.headR, 0.06)))
  // the face round the bill's root: as deep as the bill's base, so the bill sits in it, not on it
  const B = s.bill
  parts.push(headPart(s, ellipsoid('face', add(HC, [BILL_X0 - 0.03, GAPE_Y + (B.up - B.lo) * 0.35, 0]), [0.045, (B.up + B.lo) * 0.62, B.w + 0.018], 0.035)))
  // a soft throat under the bill
  parts.push(headPart(s, ellipsoid('throat', add(HC, [0.0, -0.06, 0]), [0.065, 0.048, 0.06], 0.05)))
  return parts
}

// ── the bill ────────────────────────────────────────────────────────────────
/** the bill's profiles along it (t = 0 at the root … 1 at the tip), head units */
function billProfile(B: BillShape) {
  const tOf = (x: number) => clamp01((x - BILL_X0) / B.len)
  /** the gape: straight from the root, curving down toward the tip */
  const gape = (t: number) => GAPE_Y - B.drop * t ** 2.4 - 0.004 * t
  /** the upper's depth over the gape: deep at the root, tapering into a rounded point */
  const up = (t: number) => B.up * (1 - 0.4 * t) * Math.sqrt(Math.max(0, 1 - t ** 4)) + 0.0025
  /** the lower's depth under the gape: ending a little short of the upper's tip */
  const lo = (t: number) => {
    const u = t / 0.97
    return u >= 1 ? 0.002 : B.lo * (1 - 0.45 * t) * Math.sqrt(Math.max(0, 1 - u ** 4)) + 0.002
  }
  /** the half-width: laterally flattened, narrowing toward the tip */
  const w = (t: number) => B.w * (1 - 0.55 * t) + 0.0025
  /** a lens section: narrower toward the gape (the cutting edges), fullest up the side */
  const lens = (v: number) => 0.6 + 0.4 * smooth(0, 0.5, v)
  return { tOf, gape, up, lo, w, lens }
}

/** The two mandibles' fields in head-local units: the upper cut flat along the gape, the lower cut flat a gap under
 * it. Their info: `t` along the bill, `a` the height in the section (0 at the gape … 1 at the culmen or the keel). */
function billFields(s: Shape) {
  const B = s.bill
  const P = billProfile(B)
  const tipX = BILL_X0 + B.len
  const upperF: Field = (x, y, z) => {
    const t = P.tOf(x)
    const g = P.gape(t)
    const h = P.up(t)
    const v = (y - g) / h
    const rz = P.w(t) * P.lens(v)
    const e = (Math.hypot(v, z / rz) - 1) * Math.min(h, rz)
    return smax(smax(e, g - y, 0.0012), Math.max(BILL_X0 - BILL_BACK - x, x - tipX - 0.002), 0.002)
  }
  const lowerF: Field = (x, y, z) => {
    const t = P.tOf(x)
    const g = P.gape(t) - BILL_GAP
    const h = P.lo(t)
    const v = (g - y) / h
    const rz = P.w(t) * P.lens(v)
    const e = (Math.hypot(v, z / rz) - 1) * Math.min(h, rz)
    return smax(smax(e, y - g, 0.0012), Math.max(BILL_X0 - BILL_BACK - x, x - (BILL_X0 + 0.97 * B.len)), 0.002)
  }
  const upperInfo = (x: number, y: number, out: PartInfo) => {
    const t = P.tOf(x)
    out.t = t
    out.a = clamp01((y - P.gape(t)) / P.up(t))
  }
  const lowerInfo = (x: number, y: number, out: PartInfo) => {
    const t = P.tOf(x)
    out.t = t
    out.a = clamp01((P.gape(t) - BILL_GAP - y) / P.lo(t))
  }
  return { upperF, lowerF, upperInfo, lowerInfo, P }
}

/** The mandibles as parts in tucán space (for painting: the bill's bands are tiles laid on its own length and depth). */
function billParts(s: Shape): Part[] {
  const { upperF, lowerF, upperInfo, lowerInfo } = billFields(s)
  const B = s.bill
  const bc = hat(s, [BILL_X0 + B.len / 2 - BILL_BACK / 2, GAPE_Y - B.drop / 2, 0])
  const br = (B.len + BILL_BACK) * 0.6 * s.head + 0.04
  const mk = (name: string, f: Field, info: (x: number, y: number, out: PartInfo) => void): Part => ({
    name,
    k: 0,
    bc,
    br,
    dist: (x, y, z) => f(...local(s, [x, y, z])) * s.head,
    info: (x, y, z, out) => {
      const l = local(s, [x, y, z])
      info(l[0], l[1], out)
      out.r = 0
    },
  })
  return [mk('billU', upperF, upperInfo), mk('billL', lowerF, lowerInfo)]
}

// ── tail ────────────────────────────────────────────────────────────────────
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
  for (const g of segs) cum.push(cum[cum.length - 1]! + g.len)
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

/** a feather's half-width along it (× its widest) for a square tip (point 0) and a pointed one (point 1) */
const W_SQUARE: [number, number][] = [
  [0, 0.7],
  [0.2, 0.95],
  [0.85, 1],
  [0.96, 0.9],
  [1, 0.62],
]
const W_POINT: [number, number][] = [
  [0, 0.75],
  [0.2, 1],
  [0.55, 0.85],
  [0.85, 0.42],
  [1, 0.08],
]
/** a tail feather's half-thickness: three mesh cells through */
const FEATHER_TH = 0.011
const FEATHER_EDGE = 0.0055
/** how far the feathers' flat faces lean out (rad): a shallow tent from behind */
const FEATHER_LEAN = 0.2
const PLUME_K = 0.006
const SEAM = { dark: 0.35, reach: 0.022 }

/** The tail: every feather, both sides, blended a little into one plate, blended onto the rump. info: `t` along the
 * nearest feather, `a` its index. */
function tailPart(s: Shape): Part & { seam: (p: V3) => number } {
  const locks: { part: Part; i: number; side: number }[] = []
  const T = s.tail
  T.feathers.forEach((f, i) => {
    const a = T.angle + f.droop
    const dir: V3 = [-Math.cos(a), -Math.sin(a), 0]
    const upN: V3 = [-Math.sin(a), Math.cos(a), 0]
    const n = 12
    for (const side of [1, -1]) {
      const root = add(add(T.root, [-f.off[0] * Math.cos(a), -f.off[0] * Math.sin(a) + f.off[1], 0]), [0, 0, side * f.z])
      const pts: V3[] = []
      const w: number[] = []
      const normals: V3[] = []
      for (let j = 0; j <= n; j++) {
        const u = j / n
        const p = add(root, dir, f.len * u)
        p[2] += side * f.spread * u ** 1.5
        pts.push(p)
        w.push(f.w * ((1 - f.point) * lerpTable(W_SQUARE, u) + f.point * lerpTable(W_POINT, u)))
        normals.push(norm(add(mul(upN, Math.cos(FEATHER_LEAN)), [0, 0, side * Math.sin(FEATHER_LEAN)])))
      }
      locks.push({ part: ribbon(`feather${i}`, pts, w, normals, FEATHER_TH, FEATHER_EDGE), i, side })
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
    k: 0.04,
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
    /** darker along the edge of every feather lying over the one a point is on (the inner ones lie on top) */
    seam(p) {
      let bd = Infinity
      let best = locks[0]!
      for (const l of locks) {
        const d = l.part.dist(...p)
        if (d < bd) {
          bd = d
          best = l
        }
      }
      let lit = 1
      for (const l of locks) {
        if (l.side !== best.side || l.i >= best.i) continue
        if (dist3(...p, l.part.bc) - l.part.br > SEAM.reach) continue
        lit = Math.min(lit, smooth(0.002, SEAM.reach, l.part.dist(...p)))
      }
      return 1 - SEAM.dark * (1 - lit)
    },
  }
}

// ── legs ────────────────────────────────────────────────────────────────────
/** leg sub-parts (PartInfo.a of a leg) */
const LEG_SUB = { thigh: 0, shank: 1, toe: 2, claw: 3 } as const

/** One leg (side +1 = left): the feathered thigh down and back to the hock (in the belly), the bare shank forward and
 * down to the ankle, four zygodactyl toes flat on the ground with a dark claw each. The sole is cut flat on y = 0. */
function legPart(s: Shape, side: 1 | -1): Part {
  const z = s.legZ.ankle * side
  const hip: V3 = [s.hip[0], s.hip[1], s.legZ.hip * side]
  const hock: V3 = [s.hock[0], s.hock[1], s.legZ.hock * side]
  const ankle: V3 = [s.ankle[0], s.ankle[1], z]
  const pieces: { part: Part; sub: number; k: number }[] = [
    { part: tube('thigh', [hip, add(hip, sub(hock, hip), 0.5), add(hock, sub(hock, hip), 0.1)], s.thighR, 0), sub: LEG_SUB.thigh, k: 0 },
    { part: tube('shank', [add(hock, [0.004, 0.012, 0]), ankle], s.shankR, 0), sub: LEG_SUB.shank, k: 0.022 },
  ]
  const foot: V3 = [s.ankle[0], 0.02, z]
  for (const [a, len] of TOES) {
    const d: V3 = [Math.cos(a), 0, Math.sin(a) * side]
    const tip: V3 = [foot[0] + d[0] * len, 0.013, z + d[2] * len]
    pieces.push({ part: tube('toe', [foot, add(foot, sub(tip, foot), 0.55), tip], [0.015, 0.0135, 0.011], 0), sub: LEG_SUB.toe, k: 0.012 })
    pieces.push({ part: tube('claw', [add(tip, d, 0.006), add(add(tip, d, 0.02), [0, -0.007, 0])], [0.0085, 0.004], 0), sub: LEG_SUB.claw, k: 0.005 })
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

const LEG_UNION_K = 0.008
const LEG_K = 0.04

/** The whole field: the body's parts blended in order, the legs unioned with each other, then onto the body. */
function tucanField(parts: Part[], legs: Part[]): Field {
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
  'bib',
  'bibBand',
  'vent',
  'rump',
  'wing',
  'primary',
  'barA',
  'barB',
  'tail',
  'tailTip',
  'leg',
  'claw',
  'bill1',
  'bill2',
  'bill3',
  'bill4',
  'billLine',
] as const
export type Region = (typeof REGIONS)[number]
type BillRegion = 'bill1' | 'bill2' | 'bill3' | 'bill4' | 'billLine'

/** The colours and where the markings go (each laid on a part's own frame). */
export interface TucanColors {
  colors: Record<Region, Rgb>
  /** the bare skin round the eye and the ring right round it (ink), the iris */
  face: Rgb
  eyeRing: Rgb
  iris: string
  /** the page's background */
  bg: string
  /** the bib: its lower edge at the breast's front (share of the torso's half-length from its centre, + = up), how
   * fast it rises round the sides (× the angle²), and how far round from the front it reaches (rad) */
  bib: { low: number; rise: number; half: number }
  /** the bib on the head: the black cap's edge (head-local y at the bill's root) and its slope back */
  cap: { y: number; slope: number }
  /** bars across the folded arm: each WING_BAR_ROWS whole tile rows (so its edges run straight along the mosaic),
   * centred at this share of the arm's span: [share, region] */
  wingBars: [number, 'barA' | 'barB'][]
  /** spots down the back [share along the torso], alternating barA / barB */
  backDots: number[]
  /** a band at each tail feather's tip (tailTip), from this share of its length */
  tailTip: number
  /** the bill's bands, by its own length t (0 root … 1 tip) and height in the section v (0 gape … 1 culmen/keel) */
  bill: (t: number, v: number, upper: boolean) => BillRegion
}

const rgb = (hex: number): Rgb => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255]

const COLORS: TucanColors = {
  // the alebrije toco: a turquoise body with a fuchsia and a marigold bar across the folded wing and spots down the back,
  // a white bib over a marigold band, a fuchsia vent and tail tips, orange face skin round a blue eye ring, and the
  // toco's bill: orange with a red culmen stripe, a black root and a black tip
  colors: {
    body: rgb(0x16b2ae),
    bib: rgb(0xfcf8ee),
    bibBand: rgb(0xf8a81c),
    vent: rgb(0xe02a7e),
    rump: rgb(0xfcf8ee),
    wing: rgb(0x10a09c),
    primary: rgb(0x1c50b0),
    barA: rgb(0xe02a7e),
    barB: rgb(0xf8a81c),
    tail: rgb(0x14a8a4),
    tailTip: rgb(0xe02a7e),
    leg: rgb(0x6e90c0),
    claw: rgb(0x2e3448),
    bill1: rgb(0xf8901e),
    bill2: rgb(0xe0402a),
    bill3: rgb(0xfbae36),
    bill4: rgb(0x1e1c26),
    billLine: rgb(0x1e1c26),
  },
  face: rgb(0xf8a032),
  eyeRing: rgb(0x2c78d8),
  iris: '#3a2418',
  bg: '#f6f3fb',
  bib: { low: 0.62, rise: 0.16, half: 1.6 },
  cap: { y: 0.008, slope: 0.3 },
  wingBars: [
    [0.32, 'barA'],
    [0.78, 'barB'],
  ],
  backDots: [-0.45, 0.05],
  tailTip: 0.8,
  bill: (t, v, upper) => {
    if (t < 0.07) return 'billLine'
    if (upper) {
      if (t > 0.84) return 'bill4'
      if (v > 0.78) return 'bill2'
      return 'bill1'
    }
    return t > 0.9 ? 'bill4' : 'bill3'
  },
}

/** the colours (the stage's eyes, background and paper) */
export const TUCAN_COLORS = COLORS
/** the claws stay plain; the bare legs are papered (the avestruz) */
export const BARE_REGIONS: Region[] = ['claw']
export const TUCAN_PAPER: Paper = { colors: REGIONS.map((r) => COLORS.colors[r]), tileW: TILE_W, tileH: TILE_H, vox: VOX }

/** The face's ink (bands in order, each over the last): the bare face skin, the eye ring, the mouth's dark inside. */
export const TUCAN_INK: Ink = [
  { below: 0.03, color: COLORS.face },
  { below: 0.02, color: COLORS.eyeRing },
  { below: 0.0045, color: [0x24, 0x12, 0x1c] },
]
const INK = { face: 0.026, ring: 0.016, ringMin: 0.011, dark: 0.0035, none: 1 }

const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

interface PaintCtx {
  s: Shape
  pal: TucanColors
}

const HEADS = new Set(['head', 'face', 'throat'])
const TORSO = new Set(['torso', 'breast', 'belly', 'neck', 'nape'])

/** a point in the torso's own frame: along its axis (−1 rump … +1 chest top), round it (0 at the breast's front … π at
 * the back) and the distance out from the axis */
function torsoFrame(s: Shape, p: V3) {
  const T = s.torso
  const ax: V3 = [Math.cos(T.tilt), Math.sin(T.tilt), 0]
  const fw: V3 = [Math.sin(T.tilt), -Math.cos(T.tilt), 0]
  const q = sub(p, T.c)
  const along = dot(q, ax) / T.r[0]
  const f = dot(q, fw)
  return { along, around: Math.atan2(Math.abs(q[2]), f), out: Math.hypot(f, q[2]) }
}

/**
 * Band layout. `jit` is ±half a tile per region cell, so band edges step. The bib and its band on the torso's axis
 * (its lower edge a U rising round the sides, the band two tile rows under it), the cap by a head-local line, the vent
 * and rump about the tail's root in the tail's own frame, the tail along each feather, the legs by their sub-parts, the
 * bill by its own length and depth.
 */
function regionOf(name: string, info: PartInfo, jit: number, p: V3, ctx: PaintCtx): Region {
  const { s, pal } = ctx
  if (name === 'billU' || name === 'billL') return pal.bill(info.t, info.a, name === 'billU')
  if (name === 'legL' || name === 'legR') {
    if (info.a === LEG_SUB.claw) return 'claw'
    if (info.a === LEG_SUB.toe || info.a === LEG_SUB.shank) return 'leg'
    return p[1] <= s.cuffY ? 'leg' : 'body'
  }
  const T = s.tail
  const tailDir: V3 = [-Math.cos(T.angle), -Math.sin(T.angle), 0]
  const tailUp: V3 = [-Math.sin(T.angle), Math.cos(T.angle), 0]
  const tq = sub(p, T.root)
  const tAlong = dot(tq, tailDir)
  const tUp = dot(tq, tailUp)
  if (name === 'tail') {
    if (info.t < 0.14 && tAlong < 0.07) return tUp < 0 ? 'vent' : 'rump'
    return info.t >= pal.tailTip ? 'tailTip' : 'tail'
  }
  // the undertail coverts under the tail's root, the uppertail coverts over it
  if (!HEADS.has(name) && tAlong > -0.11 && Math.abs(p[2]) < 0.085) {
    if (tUp < -0.012 && tAlong > -0.08) return 'vent'
    if (tUp > 0.012 && tAlong > -0.035) return 'rump'
  }
  const l = local(s, p)
  if (HEADS.has(name) || ((name === 'neck' || name === 'nape') && l[1] > -0.11)) {
    // the black cap: above a line from the bill's root back and down to the nape; the throat's yellow runs back under
    // the eye and down the neck's front, its back edge leaning back as it goes down
    const capY = pal.cap.y + pal.cap.slope * (l[0] - BILL_X0) + jit * 0.2
    const backX = -0.06 - 0.45 * Math.max(0, -l[1] - 0.01)
    return l[1] < capY && l[0] > backX && name !== 'nape' ? 'bib' : 'body'
  }
  if (TORSO.has(name)) {
    const f = torsoFrame(s, p)
    const B = pal.bib
    if (f.around < B.half && name !== 'nape') {
      const edge = B.low + B.rise * f.around * f.around
      const along = f.along + (jit * 0.5) / s.torso.r[0]
      const rows = (2 * TILE_H) / s.torso.r[0]
      if (along >= edge) return 'bib'
      // the band only across the bottom of the bib, not up its sides
      if (along >= edge - rows && f.around < 0.95) return 'bibBand'
    }
    // spots down the back
    for (let i = 0; i < pal.backDots.length; i++) {
      const a = pal.backDots[i]!
      const dd = Math.hypot((f.along - a) * s.torso.r[0], (Math.PI - f.around) * f.out)
      if (dd < 0.05) return i % 2 ? 'barB' : 'barA'
    }
  }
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
/** root · body (pivoting at the hips) · two neck bones · head · jaw · two (unused) wing bones · tail · thigh, shank and
 * foot per leg · the nape */
export const BONES = ['root', 'body', 'neck1', 'neck2', 'head', 'jaw', 'wingL', 'wingR', 'tail', 'thighL', 'thighR', 'shankL', 'shankR', 'footL', 'footR', 'nape'] as const
export const BONE_PARENT: number[] = [-1, 0, 1, 2, 3, 4, 1, 1, 1, 1, 1, 9, 10, 11, 12, 3]
export const BODY_BONE = 1
export const HEAD_BONE = 4
export const JAW_BONE = 5
export const TAIL_BONE = 8
export const NAPE_BONE = 15

/** the rig's pivots (rest-pose tucán space) */
function rigOf(s: Shape) {
  const n = s.neck
  const neck1: V3 = [n[0]![0] + 0.01, n[0]![1] + 0.025, 0]
  const neck2: V3 = [(n[1]![0] + n[2]![0]) / 2, (n[1]![1] + n[2]![1]) / 2, 0]
  const head = hat(s, [-0.03, -0.05, 0])
  const jaw = hat(s, JAW_HINGE_L)
  const nape = hat(s, [-0.03, -0.08, 0])
  const shoulder: V3 = [s.wing.root[0], s.wing.root[1], s.wing.root[2]]
  const T = s.tail
  const tail: V3 = [T.root[0] + 0.03, T.root[1] + 0.01, 0]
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
    nape,
  ]
  return { pivots, neck1, neck2, head }
}
/** each bone's pivot (BONES order) */
export const bonePivots = (variant: TucanVariant): V3[] => rigOf(SHAPES[shapeOf(variant)]).pivots

/** skinning groups: parts that move together */
const GROUP_OF: Record<string, number> = {
  torso: 0,
  breast: 0,
  belly: 0,
  nape: 1,
  neck: 1,
  head: 2,
  face: 2,
  throat: 2,
  tail: 3,
  legL: 4,
  legR: 5,
}
const GROUPS = 6
const SKIN_TAU = 0.03

/** Bone weights (all 16) for a rest-pose point. */
function skinner(s: Shape, parts: Part[]) {
  const d = new Float64Array(GROUPS)
  const e = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const { neck2 } = rigOf(s)
  const neckDir = norm(sub(s.neck[2]!, s.neck[1]!))
  return (p: V3): Float64Array => {
    d.fill(Infinity)
    for (const q of parts) {
      const g = GROUP_OF[q.name]
      if (g === undefined) continue
      if (dist3(...p, q.bc) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
    }
    if (d[4]! < d[5]!) d[5] = Infinity
    else d[4] = Infinity
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    w.fill(0)
    w[1] = e[0]! / sum
    const n2 = smooth(-0.05, 0.05, dot(sub(p, neck2), neckDir))
    w[2] = (e[1]! / sum) * (1 - n2)
    w[3] = (e[1]! / sum) * n2
    w[4] = e[2]! / sum
    w[8] = e[3]! / sum
    for (let k = 0; k < 2; k++) {
      const lw = e[4 + k]! / sum
      if (lw < 1e-6) continue
      const shank = smooth(s.hock[1] + 0.025, s.hock[1] - 0.015, p[1])
      const foot = smooth(s.ankle[1] + 0.012, s.ankle[1] - 0.01, p[1])
      w[9 + k] = lw * (1 - shank)
      w[11 + k] = lw * (shank - foot)
      w[13 + k] = lw * foot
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
const EYE_SINK = 0.036
const SOCKET_OUT = 0.035
/** the eye ring's radius (× the eye's scale) and how fast its ink fades out */
const RING_R = 0.07
const RING_SLOPE = 0.5
/** the bare face skin round the eye (head-local, from the eye's centre; × the eye's scale) */
const FACE_PATCH = { dx: 0.01, dy: -0.004, r: [0.085, 0.068] as [number, number] }

/** Eyes and the mouth's pocket on the plain field `f`; `carve` cuts the sockets and the pocket, `inkAt` colours the
 * face skin round the eye, the eye ring and the pocket's walls. */
function face(s: Shape, f: Field, eyeScale: number) {
  const E = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    const { p, n } = hitSurface(f, hat(s, [0.005, 0.025, 0]), norm([0.32, 0.16, 0.93 * side]))
    return { p: add(p, n, -EYE_SINK * E), n, up: [0, 1, 0], fwd: [1, 0, 0] }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * E), r: 0.078 * E }))
  const pc = hat(s, POCKET.c)
  const pr = mul(POCKET.r, s.head)
  const pocket = (x: number, y: number, z: number) => {
    const k0 = Math.hypot((x - pc[0]) / pr[0], (y - pc[1]) / pr[1], (z - pc[2]) / pr[2])
    return (k0 - 1) * Math.min(pr[0], pr[1], pr[2])
  }
  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      let d = base(x, y, z)
      for (const k of sockets) d = -smin(-d, dist3(x, y, z, k.c) - k.r, 0.02)
      if (dist3(x, y, z, pc) < 0.08) d = -smin(-d, pocket(x, y, z), 0.005)
      return d
    }
  const ringR = RING_R * E
  const eyeL = eyes.map((e) => local(s, e.p))
  const patch: [number, number] = [(FACE_PATCH.r[0] * E) / s.head, (FACE_PATCH.r[1] * E) / s.head]
  // every term rises smoothly away from its mark (no cut-offs): the shader anti-aliases ink by its screen gradient, so a
  // jump in the attribute between neighbouring vertices smears a faint line of the face's colour across the feathers
  const inkAt = (p: V3) => {
    let ink = INK.none
    for (const e of eyes) {
      const q = sub(p, e.p)
      const h = Math.max(0, Math.abs(dot(q, e.n)) - 0.05 * E)
      const r = Math.hypot(...tangent(q, e.n))
      ink = Math.min(ink, Math.max(INK.ringMin, INK.ring + RING_SLOPE * (r - ringR + h)))
    }
    // the bare face skin: an oval round the eye on each side of the head, reaching forward to the bill's root
    const l = local(s, p)
    const el = eyeL[l[2] > 0 ? 0 : 1]!
    const ex = l[0] - el[0] - FACE_PATCH.dx
    const ey = l[1] - el[1] - FACE_PATCH.dy
    const e = (Math.hypot(ex / patch[0], ey / patch[1]) - 1) * patch[1] * s.head
    ink = Math.min(ink, INK.face + RING_SLOPE * Math.max(0, e))
    ink = Math.min(ink, INK.dark + Math.max(0, pocket(...p)) * 2)
    return ink
  }
  return { eyes, carve, inkAt, pocketC: pc }
}

// ── the bill's meshes ───────────────────────────────────────────────────────
interface BillMesh {
  geo: THREE.BufferGeometry
  /** 0 the upper (head), 1 the lower (jaw), per vertex */
  jaw: Uint8Array
}

/** Meshes both mandibles on their own (head-local fields, moved into tucán space), their inner faces along the gape
 * inked dark (the palate, the floor of the mouth), the rest left to the paper. */
function billMesh(s: Shape, simplify: SimplifySettings | null): BillMesh {
  const { upperF, lowerF, P } = billFields(s)
  const B = s.bill
  const inTucan =
    (g: Field): Field =>
    (x, y, z) =>
      g(...local(s, [x, y, z])) * s.head
  const pieces: { geo: THREE.BufferGeometry; jaw: number }[] = []
  const lo = hat(s, [BILL_X0 - BILL_BACK - 0.01, GAPE_Y - B.lo - B.drop - 0.02, -B.w - 0.02])
  const hi = hat(s, [BILL_X0 + B.len + 0.015, GAPE_Y + B.up + 0.02, B.w + 0.02])
  for (const [g, jaw] of [
    [upperF, 0],
    [lowerF, 1],
  ] as [Field, number][]) {
    const fine = surfaceNets(inTucan(g), lo, hi, BILL_H)
    const pos = fine.attributes.position as THREE.BufferAttribute
    const nrm = fine.attributes.normal as THREE.BufferAttribute
    const ink = new Float32Array(pos.count)
    for (let i = 0; i < pos.count; i++) {
      const l = local(s, [pos.getX(i), pos.getY(i), pos.getZ(i)])
      const ny = nrm.getY(i)
      const gy = P.gape(P.tOf(l[0]))
      // the palate (the upper's flat underside) and the floor (the lower's flat top)
      // (not under the upper's tip, where the mandibles part by a hair and the dark would show as a crack)
      const inner = P.tOf(l[0]) < 0.85 && (jaw === 0 ? ny < -0.55 && l[1] < gy + 0.003 : ny > 0.55 && l[1] > gy - BILL_GAP - 0.003)
      ink[i] = inner ? INK.dark : INK.none
    }
    fine.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
    pieces.push({ geo: simplify ? simplifyMesh(fine, simplify) : fine, jaw })
  }
  const geo = joinGeos(pieces.map((p) => p.geo))
  const jaw = new Uint8Array(geo.attributes.position!.count)
  let o = 0
  for (const p of pieces) {
    const n = p.geo.attributes.position!.count
    jaw.fill(p.jaw, o, o + n)
    o += n
  }
  return { geo, jaw }
}

/** Geometries joined (indexed), keeping the attributes they all have. */
function joinGeos(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const names = Object.keys(geos[0]!.attributes).filter((n) => geos.every((g) => g.attributes[n]))
  const out = new THREE.BufferGeometry()
  for (const n of names) {
    const a0 = geos[0]!.attributes[n] as THREE.BufferAttribute
    const total = geos.reduce((t, g) => t + g.attributes[n]!.array.length, 0)
    const Arr = a0.array.constructor as new (n: number) => Float32Array
    const arr = new Arr(total)
    let o = 0
    for (const g of geos) {
      arr.set(g.attributes[n]!.array as Float32Array, o)
      o += g.attributes[n]!.array.length
    }
    out.setAttribute(n, new THREE.BufferAttribute(arr, a0.itemSize))
  }
  const idx: number[] = []
  let base = 0
  for (const g of geos) {
    for (const i of g.index!.array) idx.push(i + base)
    base += g.attributes.position!.count
  }
  out.setIndex(idx)
  return out
}

// ── flaps ───────────────────────────────────────────────────────────────────
/** the share of sampled flaps kept, per bone (BONES order): a sparse fringe on the back, rump and tail */
const FLAP_KEEP = [0, 0.22, 0, 0, 0, 0, 0, 0, 0.3, 0, 0, 0, 0, 0, 0, 0]

/** Silhouette flaps: only on the back, the rump and the tail's edges; never on the head, bill, bib, belly or legs. */
function bodyFlaps(s: Shape, body: THREE.BufferGeometry, tiles: Tiles, set: OutlineFlapSettings, weights: (p: V3) => Float64Array, pal: TucanColors): Flap[][] {
  const tailDir = norm([-Math.cos(s.tail.angle), -Math.sin(s.tail.angle), 0])
  const back = norm([-Math.sin(s.torso.tilt), Math.cos(s.torso.tilt) * 0.3, 0])
  const flaps = outlineFlaps(
    body,
    set,
    (p) => {
      const r = regionAt(tiles, p)
      const b = dominant(weights(p))
      let ok = false
      if (b === TAIL_BONE) ok = r === 'tail' || r === 'tailTip' || r === 'rump'
      else if (b === BODY_BONE) ok = (r === 'body' || r === 'rump') && torsoFrame(s, p).around > 2.0
      if (!ok) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? pal.colors[r] : null
    },
    (p) => (dominant(weights(p)) === TAIL_BONE ? tailDir : back),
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
 * Each wing is two rigid pieces meshed on their own and hinged (the gallo's): the arm (the coverts and secondaries)
 * and the hand (the primaries). Both drawn in the wing's own frame, open: span along +z from the arm's root, the
 * leading edge toward +x, the upper face toward +y.
 */
const HAND_TUCK = 0.07
const WING_TH = 0.0105
const WING_RIM = 0.0075
const WING_H = 0.006
const WING_SIMPLIFY: SimplifySettings = { error: 0.003, weights: { normal: 2 } }
const X_AXIS = new THREE.Vector3(1, 0, 0)
const Y_AXIS = new THREE.Vector3(0, 1, 0)
const Z_AXIS = new THREE.Vector3(0, 0, 1)
/** the folded arm's turn: the wing's frame onto the flank, its span along the tipped body */
const foldQ = (tilt: number) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), tilt).multiply(new THREE.Quaternion(0.5, 0.5, 0.5, 0.5))
const WING_SWEEP = -0.18
const WING_TWIST = 0.55
const HAND_OPEN_Y = -0.012
const HAND_FOLD_IN = -0.1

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

/** The arm's outline: a straight leading edge, a round front at the wrist, the secondaries scalloped along the trailing
 * edge (a toucan's short, broad, rounded wing). */
function armOutline(W: Shape['wing']): [number, number][] {
  const R = 0.08
  const zc = W.arm - R
  const le = (z: number) => 0.022 + (0.016 * z) / zc
  const xc = le(zc) - R
  const te = feathered((z) => -W.chord + (xc - R + W.chord) * (z / zc), zc, 0.034, 0.012)
  const pts: [number, number][] = []
  for (let z = 0.012; z < zc; z += 0.01) pts.push([le(z), z])
  for (let i = 0; i <= 16; i++) pts.push([xc + R * Math.cos((Math.PI * i) / 16), zc + R * Math.sin((Math.PI * i) / 16)])
  for (let z = zc; z > 0.03; z -= 0.003) pts.push([te(z), z])
  pts.push([-W.chord + 0.01, 0.012], [-0.08, 0], [0, 0], [0.016, 0.004])
  return pts
}

/** The hand's outline: out to a broad rounded tip, the primaries' tips fingered along the trailing edge. */
function handOutline(W: Shape['wing']): [number, number][] {
  const z0 = W.arm - HAND_TUCK
  const zt = W.arm + W.hand
  const u = (z: number) => (z - z0) / (zt - z0)
  const le = (z: number) => 0.03 - 0.03 * u(z) ** 2
  const te = feathered((z) => -W.chord * 0.95 + W.chord * 0.5 * u(z) ** 1.6, zt - 0.03, 0.036, 0.02)
  const pts: [number, number][] = []
  for (let z = z0; z < zt - 0.03; z += 0.01) pts.push([le(z), z])
  pts.push([le(zt - 0.03) - 0.008, zt - 0.012], [-0.03, zt], [-0.05, zt - 0.012])
  for (let z = zt - 0.03; z > z0; z -= 0.003) pts.push([te(z), z])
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
      let hi = 0.4
      if (body(x, y, 0) >= 0) hi = 0
      else {
        let st = 0
        while (body(x, y, st) < 0 && st < 0.4) st += 0.01
        lo = Math.max(0, st - 0.01)
        hi = st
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

const WING_SINK = 0.004

/** The arm folded onto the flank: turned into its folded place along the tipped body, each point pushed so the arm's
 * midsurface lies on the body's side there, its thickness kept. */
function foldedArm(s: Shape, geo: THREE.BufferGeometry, body: Field, armMid: (x: number, z: number) => number): { geo: THREE.BufferGeometry; fold: V3 } {
  const flank = flankOf(body, [-0.42, 0.02], [0.3, 0.75], 0.005)
  const q = foldQ(s.wing.tilt)
  const pos = geo.attributes.position as THREE.BufferAttribute
  const v = new THREE.Vector3()
  const mids: number[] = []
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    const h = v.y - armMid(v.x, v.z)
    v.y = 0
    v.applyQuaternion(q)
    const x = v.x + s.wing.at[0]
    const y = v.y + s.wing.at[1]
    const mid = flank(x, y) + WING_TH - WING_SINK
    mids.push(mid)
    pos.setXYZ(i, x, y, mid + h)
  }
  geo.computeVertexNormals()
  mids.sort((a, b) => a - b)
  return { geo, fold: [s.wing.at[0], s.wing.at[1], mids[mids.length >> 1]!] }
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

/** each wing bar's height in tile rows */
const WING_BAR_ROWS = 2

/** The wings' paper. The folded arm (on the flank, faced by the mosaic's level rows) takes the wing colour and the
 * bars across it, each WING_BAR_ROWS whole tile rows (the region a tile takes is the one at its centre, so a bar laid
 * on whole rows has straight edges, where one laid across the span stepped and read as a blob). The hand (resting open
 * in the wing's frame, far below) the primary colour. */
function paintWings(s: Shape, pal: TucanColors, min: V3, dims: V3): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const W = s.wing
  const q = foldQ(W.tilt)
  const v = new THREE.Vector3()
  // each bar's rows: centred on the folded arm's mid-chord at its share of the span
  const rows = new Map<number, Region>()
  for (const [share, reg] of pal.wingBars) {
    v.set(-W.chord / 2, 0, share * W.arm).applyQuaternion(q)
    const r0 = Math.round((v.y + W.at[1]) / TILE_H - WING_BAR_ROWS / 2)
    for (let r = r0; r < r0 + WING_BAR_ROWS; r++) rows.set(r, reg)
  }
  for (let j = 0; j < nj; j++) {
    // the tile row whose centre lies in this cell (a cell is shorter than a row, so at most one), else the cell's own
    const y0 = min[1] + j * VOX
    const rc = Math.ceil(y0 / TILE_H - 0.5)
    const row = (rc + 0.5) * TILE_H < y0 + VOX ? rc : Math.floor((y0 + VOX / 2) / TILE_H)
    for (let k = 0; k < nk; k++)
      for (let i = 0; i < ni; i++) {
        const z = Math.abs(min[2] + (k + 0.5) * VOX)
        const y = y0 + VOX / 2
        let r: Region = 'wing'
        if (y < 0.1 && z > W.arm - HAND_TUCK - 0.04) r = 'primary'
        else r = rows.get(row) ?? 'wing'
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(r)
      }
  }
  return { data, min, dims }
}

export interface Wings {
  /** [arm left, hand left, arm right, hand right] */
  pieces: THREE.BufferGeometry[]
  /** the left arm's folded root (the right mirrors it) */
  fold: V3
  /** the folded arm's turn [x, y, z, w] (undone on the open wing) */
  foldQ: [number, number, number, number]
  /** the open wing's root at the shoulder (the left's) */
  root: V3
  /** the arm's length (the hand hangs at its wrist) and where the hand folds to */
  arm: number
  handFold: V3
  tiles: Tiles
  /** outline flaps on each hand's tip [left, right], in the hand piece's own coordinates */
  flaps: [Flap[], Flap[]]
}

function wingPieces(s: Shape, pal: TucanColors, body: Field, simplify: boolean, set: OutlineFlapSettings): Wings {
  const W = s.wing
  const armMid = (x: number, z: number) => -0.022 * ((z - W.arm / 2) / (W.arm / 2)) ** 2 - 0.012 * ((x + 0.06) / 0.1) ** 2
  const handMid = (_x: number, z: number) => -0.014 * Math.max(0, (z - W.arm) / W.hand) ** 2
  const arm = wingField(armOutline(W), armMid)
  const hand = wingField(handOutline(W), handMid)
  const { geo: armFine, fold } = foldedArm(s, surfaceNets(arm, [-W.chord - 0.05, -0.07, -0.02], [0.07, 0.03, W.arm + 0.02], WING_H), body, armMid)
  const handFine = surfaceNets(hand, [-W.chord - 0.05, -0.06, W.arm - HAND_TUCK - 0.02], [0.06, 0.03, W.arm + W.hand + 0.02], WING_H)
  const [armGeo, handGeo] = [armFine, handFine].map((g) => (simplify ? simplifyMesh(g, WING_SIMPLIFY) : g)) as [THREE.BufferGeometry, THREE.BufferGeometry]
  const handR = mirrored(handGeo)
  const pieces = [armGeo, handGeo, mirrored(armGeo), handR]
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
  const q = foldQ(W.tilt)
  // a few flaps at each wing tip's outline (the primaries' ends)
  const tipFlaps = (g: THREE.BufferGeometry, seed: number) =>
    outlineFlaps(
      g,
      { ...set, density: set.density * 0.8 },
      (p) => ((Math.abs(p[2]) - W.arm) / W.hand > 0.6 && hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), seed) < 0.35 ? pal.colors.primary : null),
      () => [0, 0, Math.sign(seed - 40)],
      seed,
    )
  return {
    pieces,
    fold,
    foldQ: [q.x, q.y, q.z, q.w],
    root: W.root,
    arm: W.arm,
    handFold: W.handFold,
    tiles: paintWings(s, pal, min, dims),
    flaps: [tipFlaps(handGeo, 41), tipFlaps(handR, 37)],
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
export function wingRig(pose: TucanPose, side: 0 | 1, wings: Pick<Wings, 'fold' | 'root' | 'foldQ' | 'arm' | 'handFold'>, out: WingRig) {
  const { fold, root } = wings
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
  const H = wings.handFold
  out.handPos.set(H[0] * k, H[1] * k + HAND_OPEN_Y * s, wings.arm + H[2] * k)
  out.handQ.setFromAxisAngle(Y_AXIS, -Math.PI * k)
  _turn.setFromAxisAngle(X_AXIS, HAND_FOLD_IN * k)
  out.handQ.premultiply(_turn)
  if (side === 1) {
    for (const v of [out.armPos, out.handPos]) v.z = -v.z
    for (const q of [out.armQ, out.handQ]) q.set(-q.x, -q.y, q.z, q.w)
  }
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Tucan {
  /** the whole body (bill included), skinned to BONES; it carries `ink`, `planeBias` and `shade` for tileMaterial */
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
  min[2] = Math.max(min[2]!, -0.3)
  max[2] = Math.min(max[2]!, 0.3)
  return { min, max }
}

const TAIL_BIAS = 0.45
const AO_STEPS: [number, number][] = [
  [0.012, 0.5],
  [0.024, 0.3],
  [0.04, 0.2],
]
const AO_K = 0.9
const AO_MIN = 0.45

/** `variant`: the shape × colours pairing (AC, BC, CC). `simplify`: null keeps the mesher's full grid. */
export function buildTucan(variant: TucanVariant, eyeScale: number, flapSettings: OutlineFlapSettings, simplify: TucanSimplify | null): Tucan {
  const s = SHAPES[shapeOf(variant)]
  const pal = COLORS
  const core = bodyParts(s)
  const tail = tailPart(s)
  const parts = [...core, tail]
  const legs = [legPart(s, 1), legPart(s, -1)]
  const plain = tucanField(parts, legs)
  const E = eyeScale * s.eye
  const { eyes, carve, inkAt, pocketC } = face(s, plain, E)
  const f = carve(plain)
  const all = [...parts, ...legs]
  const b = bounds(all, 0.03)
  const whole = surfaceNets(f, b.min, b.max, MESH_H)
  const skin = skinner(s, all)
  const pos = whole.attributes.position as THREE.BufferAttribute
  const nrm = whole.attributes.normal as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const bias = new Float32Array(pos.count * 3)
  const shade = new Float32Array(pos.count)
  const lock = new Uint8Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    ink[i] = inkAt(p)
    const w = skin(p)
    bias[i * 3 + 2] = TAIL_BIAS * w[TAIL_BONE]!
    // pin the mouth pocket's rim (its look depends on the spacing)
    lock[i] = dist3(...p, pocketC) < 0.045 && ink[i]! < 0.01 ? 1 : 0
    shade[i] = 1
    const onHead = w[HEAD_BONE]!
    if (onHead < 0.9) {
      const n: V3 = [nrm.getX(i), nrm.getY(i), nrm.getZ(i)]
      let occ = 0
      for (const [h, k] of AO_STEPS) occ += (k * Math.max(0, h - f(...add(p, n, h)))) / h
      shade[i] = 1 - (1 - onHead) * Math.min(1 - AO_MIN, AO_K * occ)
      if (w[TAIL_BONE]! > 0.2) shade[i] = Math.min(shade[i]!, tail.seam(p))
    }
  }
  whole.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  whole.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  whole.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
  addSkin(whole, (_, p) => skin(p))
  const thinned = simplify ? simplifyMesh(whole, simplify.body, lock) : whole
  // the bill: its own two solids, the upper on the head, the lower on the jaw
  const bill = billMesh(s, simplify?.bill ?? null)
  const bn = bill.geo.attributes.position!.count
  bill.geo.setAttribute('planeBias', new THREE.BufferAttribute(new Float32Array(bn * 3), 3))
  bill.geo.setAttribute('shade', new THREE.BufferAttribute(new Float32Array(bn).fill(1), 1))
  const bIdx = new Uint16Array(bn * 4)
  const bWt = new Float32Array(bn * 4)
  for (let i = 0; i < bn; i++) {
    bIdx[i * 4] = bill.jaw[i] ? JAW_BONE : HEAD_BONE
    bWt[i * 4] = 1
  }
  bill.geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bIdx, 4))
  bill.geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(bWt, 4))
  const body = joinGeos([thinned, bill.geo])
  // the region grid covers the bill too (its bands are tiles)
  const bills = billParts(s)
  const bb = bounds([...all, ...bills], 0.03)
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((bb.max[i]! - bb.min[i]!) / VOX) + 1) as V3
  const tiles = paint([...all, ...bills], bb.min, dims, { s, pal })
  const flaps = bodyFlaps(s, thinned, tiles, flapSettings, skin, pal)
  return { body, tiles, eyes, flaps, wings: wingPieces(s, pal, plain, simplify !== null, flapSettings) }
}

// ── pose ────────────────────────────────────────────────────────────────────
/** A foot's target: the ankle moved (dx, dy) from its rest place, and the toes curled (rad, − = toes down). */
export interface Foot {
  dx: number
  dy: number
  curl: number
}

export interface TucanPose {
  /** the body's lift (model units), roll (rad, + = leans onto its right), pitch (rad, + = breast up) and yaw */
  bob: number
  roll: number
  pitch: number
  yaw: number
  /** the body puffed out (1 = at rest) */
  puff: number
  /** the neck's two bends (rad, + = back), the head's nod (+ = bill up), turn (+ = toward its left) and tilt (+ = its
   * right eye turned down) */
  neck: [number, number]
  nod: number
  headYaw: number
  tilt: number
  /** the bill open (rad, + = the lower mandible drops) */
  jaw: number
  /** each wing [left, right]: lifted off the flank (rad), opened out (0 folded … 1 open) and its stroke (rad, + = up) */
  wing: [number, number]
  spread: [number, number]
  flap: [number, number]
  /** the whole bird moved up off the ground (model units) */
  hop: number
  /** the tail lifted (rad, + = up), swung to the side (rad) and fanned (1 = at rest) */
  tail: number
  tailSwing: number
  tailFan: number
  feet: [Foot, Foot]
}

const PLANTED: Foot = { dx: 0, dy: 0, curl: 0 }

/** Standing: square on its feet, head level. */
export const FROZEN: TucanPose = {
  bob: 0,
  roll: 0,
  pitch: 0,
  yaw: 0,
  puff: 1,
  neck: [0, 0],
  nod: 0,
  headYaw: 0,
  tilt: 0,
  jaw: 0,
  wing: [0, 0],
  spread: [0, 0],
  flap: [0, 0],
  hop: 0,
  tail: 0,
  tailSwing: 0,
  tailFan: 1,
  feet: [PLANTED, PLANTED],
}

/** How much of each motion (1 = as designed, 0 = still) and the rate (× the clip's). */
export interface TucanAmount {
  legs: number
  head: number
  wings: number
  tail: number
  bob: number
  rate: number
}
export const TUCAN_AMOUNT: TucanAmount = { legs: 1, head: 1, wings: 1, tail: 1, bob: 1, rate: 1 }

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

/** one hop (s) */
export const HOP = 0.8

/**
 * The walk, on the spot, as a perching bird moves on the ground: two-footed hops. It crouches (the legs fold, the body
 * tips forward), springs up with both feet tucked and the wings stirring, lands, absorbs it with the tail flicking up,
 * and settles; the head stays steady against the body.
 */
export function walkPose(t: number, headYaw = 0, a: TucanAmount = TUCAN_AMOUNT, _v: TucanVariant = 'CC'): TucanPose {
  const u = ((((t * a.rate) / HOP) % 1) + 1) % 1
  const crouch = keyed(
    [
      [0, 0],
      [0.2, 1],
      [0.3, 0],
      [0.64, 0.1],
      [0.74, 0.8],
      [0.92, 0],
    ],
    u,
  )
  const air = u > 0.28 && u < 0.66 ? Math.sin((Math.PI * (u - 0.28)) / 0.38) : 0
  const land = keyed(
    [
      [0.62, 0],
      [0.72, 1],
      [0.95, 0],
    ],
    u,
  )
  const tuck: Foot = { dx: a.legs * 0.01 * air, dy: a.legs * 0.018 * air, curl: -a.legs * 0.4 * air }
  return {
    ...FROZEN,
    hop: a.legs * 0.075 * air,
    bob: -a.bob * 0.028 * crouch,
    pitch: -a.bob * (0.14 * crouch - 0.04 * air),
    neck: [a.head * 0.06 * crouch, a.head * 0.04 * crouch],
    nod: a.head * (0.1 * crouch - 0.04 * air),
    headYaw,
    wing: [a.wings * 0.12 * air, a.wings * 0.12 * air],
    tail: a.tail * (0.18 * land - 0.06 * air),
    feet: [tuck, tuck],
  }
}

/** one idle loop (s) */
export const IDLE = 6.6
/**
 * Perched about: a slow breath; the head tilts to look with its right eye, then the left; the bill clacks twice; a
 * quick look up; the tail wags; the wings stir. (The blinks are the stage's, blinkAt.)
 */
export function idlePose(t: number, headYaw = 0, a: TucanAmount = TUCAN_AMOUNT, _v: TucanVariant = 'CC'): TucanPose {
  const u = (((t * a.rate) % IDLE) + IDLE) % IDLE
  const right = keyed(
    [
      [0.5, 0],
      [0.8, 1],
      [1.8, 1],
      [2.1, 0],
    ],
    u,
  )
  const left = keyed(
    [
      [2.3, 0],
      [2.6, 1],
      [3.4, 1],
      [3.7, 0],
    ],
    u,
  )
  let clack = 0
  for (const at of [4.0, 4.35]) {
    const x = u - at
    if (x > 0 && x < 0.25) clack = Math.max(clack, Math.sin((Math.PI * x) / 0.25))
  }
  const up = keyed(
    [
      [4.9, 0],
      [5.15, 1],
      [5.7, 1],
      [6.0, 0],
    ],
    u,
  )
  const wag = smooth(6.0, 6.1, u) * (1 - smooth(6.45, 6.55, u)) * Math.sin(2 * Math.PI * 6 * u)
  const breath = Math.sin((2 * Math.PI * t) / 3.0)
  const look = right + left
  const stir = a.wings * (0.02 + 0.012 * breath)
  return {
    ...FROZEN,
    bob: a.bob * 0.003 * breath,
    puff: 1 + a.bob * 0.01 * breath,
    pitch: a.bob * 0.01 * breath,
    neck: [a.head * (-0.02 * breath - 0.04 * look + 0.08 * up), a.head * (0.03 * look - 0.06 * up)],
    nod: a.head * (-0.08 * look + 0.25 * up + 0.04 * clack),
    headYaw: headYaw * (1 - look) + a.head * (0.45 * right - 0.45 * left),
    tilt: a.head * (0.5 * right - 0.5 * left),
    jaw: a.head * 0.22 * clack,
    wing: [stir, stir],
    tail: a.tail * (0.02 * breath + 0.05 * up),
    tailSwing: a.tail * (0.03 * Math.sin((2 * Math.PI * t) / 3.4) + 0.12 * wag),
  }
}

/** one eat loop (s) */
export const EAT = 5.6
/** the eat clip's beats (s): the bill closes on the fruit, carries it, then the fruit slides down the gape as the head
 * tosses back, and is gone */
export const EAT_PICK = 1.12
export const EAT_SLIDE: [number, number] = [1.98, 2.42]

/**
 * Eating a paper fruit: it looks down at the fruit on the ground in front, dips (the body tipping forward, the neck
 * bending along its length) with the bill opening, closes the bill's tip on the fruit (–1.12 s), lifts it, tosses its
 * head back with the bill wide open so the fruit slides down the gape into its throat (–2.4 s), swallows with a gulp,
 * clacks the bill twice and settles.
 */
export function eatPose(t: number, headYaw = 0, a: TucanAmount = TUCAN_AMOUNT, v: TucanVariant = 'CC'): TucanPose {
  const D = SHAPES[shapeOf(v)].eat
  const u = (((t * a.rate) % EAT) + EAT) % EAT
  const look = keyed(
    [
      [0, 0],
      [0.35, 1],
      [0.6, 0],
    ],
    u,
  )
  const dip = keyed(
    [
      [0.35, 0],
      [0.98, 1],
      [1.25, 1],
      [1.75, 0],
    ],
    u,
  )
  const toss = keyed(
    [
      [1.75, 0],
      [2.02, 1],
      [2.45, 1],
      [2.75, 0],
    ],
    u,
  )
  const gulp = smooth(2.6, 2.7, u) * (1 - smooth(2.8, 2.95, u))
  const jaw = keyed(
    [
      [0.55, 0],
      [0.92, 0.42],
      [EAT_PICK - 0.04, 0.42],
      [EAT_PICK + 0.06, 0.2],
      [1.85, 0.2],
      [2.0, 0.5],
      [2.45, 0.5],
      [2.6, 0],
      [3.15, 0],
      [3.25, 0.18],
      [3.35, 0],
      [3.5, 0.18],
      [3.6, 0],
    ],
    u,
  )
  const breath = Math.sin((2 * Math.PI * t) / 3.0)
  return {
    ...FROZEN,
    bob: a.bob * (0.003 * breath - 0.045 * dip),
    pitch: a.bob * (D.pitch * dip + 0.08 * toss),
    neck: [a.head * (-0.08 * look + D.neck[0] * dip + 0.15 * toss - 0.08 * gulp), a.head * (-0.06 * look + D.neck[1] * dip + 0.2 * toss + 0.1 * gulp)],
    nod: a.head * (-0.25 * look + D.nod * dip + 0.32 * toss),
    headYaw: headYaw * (1 - Math.max(look, dip, toss)),
    tilt: a.head * 0.12 * look,
    jaw: a.head * jaw,
    wing: [a.wings * 0.04 * dip, a.wings * 0.04 * dip],
    tail: a.tail * (0.12 * dip - 0.05 * toss),
  }
}

/** one wing-flapping display (s) */
export const FLAP = 3.4
/** the widest stroke (s), for the frozen flap renders */
export const FLAP_WIDE = 0.62
/**
 * Flapping: it rises, breast up, lifts the wings off its flanks and opens them out wide (–0.55 s), beats them four
 * times, the body bobbing to each downstroke (–2.3 s), folds them away (–2.8 s) and shakes its feathers.
 */
export function flapPose(t: number, headYaw = 0, a: TucanAmount = TUCAN_AMOUNT, _v: TucanVariant = 'CC'): TucanPose {
  const u = (((t * a.rate) % FLAP) + FLAP) % FLAP
  const open = keyed(
    [
      [0.2, 0],
      [0.55, 1],
      [2.3, 1],
      [2.75, 0],
    ],
    u,
  )
  const rise = keyed(
    [
      [0, 0],
      [0.45, 1],
      [2.35, 1],
      [2.85, 0],
    ],
    u,
  )
  const beating = smooth(0.42, 0.6, u) * (1 - smooth(2.1, 2.35, u))
  const ph = 2 * Math.PI * 2.3 * (u - 0.5)
  const up = 0.5 + 0.5 * Math.cos(ph)
  const stroke = 0.35 + beating * 0.7 * Math.cos(ph)
  const shake = smooth(2.75, 2.85, u) * (1 - smooth(3.15, 3.35, u)) * Math.sin(2 * Math.PI * 12 * u)
  const w = a.wings
  return {
    ...FROZEN,
    bob: a.bob * (0.02 * rise + 0.014 * beating * (1 - up)),
    pitch: a.bob * 0.1 * rise,
    puff: 1 + a.bob * 0.03 * rise,
    neck: [a.head * 0.06 * rise, a.head * -0.08 * rise],
    nod: a.head * (0.04 * rise - 0.05 * beating * up),
    headYaw: headYaw * (1 - rise),
    spread: [w * open, w * open],
    flap: [w * stroke * open, w * stroke * open],
    wing: [w * 0.06 * shake, w * 0.06 * shake],
    tail: a.tail * (0.1 * rise + 0.05 * beating * Math.cos(ph - 1)),
    tailFan: 1 + a.tail * 0.2 * rise,
    tailSwing: a.tail * 0.07 * shake,
  }
}

/** one bill-fencing loop (s) */
export const FENCE = 4.4
/**
 * Bill fencing, as toucans do: the bill raised and swung from side to side in wide sweeps (the head turning on the
 * neck, the body counter-turning), a clack of the bill at each end of a sweep; then it tosses the head up with the
 * bill open and settles.
 */
export function fencePose(t: number, headYaw = 0, a: TucanAmount = TUCAN_AMOUNT, _v: TucanVariant = 'CC'): TucanPose {
  const u = (((t * a.rate) % FENCE) + FENCE) % FENCE
  const on = keyed(
    [
      [0, 0],
      [0.3, 1],
      [2.9, 1],
      [3.15, 0],
    ],
    u,
  )
  const sweep = Math.sin(2 * Math.PI * 0.85 * (u - 0.2))
  const clack = on * smooth(0.82, 0.98, Math.abs(sweep))
  const toss = keyed(
    [
      [3.1, 0],
      [3.4, 1],
      [3.75, 1],
      [4.1, 0],
    ],
    u,
  )
  const h = a.head
  return {
    ...FROZEN,
    yaw: -a.bob * 0.14 * on * sweep,
    roll: a.bob * 0.05 * on * sweep,
    neck: [h * (0.06 * on + 0.12 * toss), h * (-0.04 * on + 0.1 * toss)],
    nod: h * (0.16 * on + 0.5 * toss),
    headYaw: headYaw * (1 - on) + h * 0.62 * on * sweep,
    tilt: h * 0.22 * on * sweep,
    jaw: h * (0.2 * clack + 0.45 * toss),
    wing: [a.wings * 0.05 * on, a.wings * 0.05 * on],
    tail: a.tail * 0.05 * on,
    tailSwing: a.tail * 0.18 * on * sweep,
  }
}

/** Two-bone IK in the side plane: the thigh's and shank's angles that put the ankle at (x, y) from the hip, the hock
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

/** Sets the rig's bones (BONES order) to a pose. */
export function applyPose(bones: THREE.Bone[], pose: TucanPose, variant: TucanVariant) {
  const s = SHAPES[shapeOf(variant)]
  const [root, body, neck1, neck2, head, jaw, wingL, wingR, tail] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  root.position.set(0, pose.hop, 0)
  root.rotation.set(0, pose.yaw, 0)
  body.position.set(s.hip[0], s.hip[1] + pose.bob, 0)
  body.rotation.set(pose.roll, 0, pose.pitch)
  body.scale.setScalar(pose.puff)
  const back = 1 / pose.puff
  for (const b of [wingL, wingR, tail, bones[9]!, bones[10]!]) b.scale.setScalar(back)
  neck1.rotation.set(0, 0, pose.neck[0])
  neck1.scale.setScalar(back)
  neck2.rotation.set(0, 0, pose.neck[1])
  head.rotation.set(pose.tilt, -pose.headYaw, pose.nod, 'YZX')
  jaw.rotation.set(0, 0, -pose.jaw)
  wingL.rotation.set(-pose.wing[0], 0, 0)
  wingR.rotation.set(pose.wing[1], 0, 0)
  tail.rotation.set(pose.tailSwing, 0, -pose.tail)
  tail.scale.set(back, back, back * pose.tailFan)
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

/** Where the fruit sits in the bill (rest-pose tucán space): `tip` held between the mandibles' tips (on the head bone);
 * then, as the head tosses back, it rolls down the lower mandible's floor (on the jaw bone) from `floorTip` to
 * `floorMouth`, at the gape's back corner, where it is swallowed. */
export function billGrip(variant: TucanVariant): { tip: V3; floorTip: V3; floorMouth: V3 } {
  const s = SHAPES[shapeOf(variant)]
  const P = billProfile(s.bill)
  const t = 0.86
  const x = BILL_X0 + t * s.bill.len
  const r = 0.024 / s.head
  return {
    tip: hat(s, [x, P.gape(t) - 0.022 / s.head, 0]),
    floorTip: hat(s, [x - 0.02, P.gape(t - 0.02 / s.bill.len) - BILL_GAP + r, 0]),
    floorMouth: hat(s, [BILL_X0 + 0.012, GAPE_Y - BILL_GAP + r * 0.6, 0]),
  }
}

/** The blinks: every 3–4 s at uneven gaps with the odd double blink. */
const BLINKS = [1.3, 4.6, 7.8, 8.12, 11.5]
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
