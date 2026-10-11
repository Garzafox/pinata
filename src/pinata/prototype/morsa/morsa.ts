// PROTOTYPE — la morsa, the piñata walrus (a Pacific walrus, Odobenus rosmarus divergens) hauled out on the garden
// lawn, built procedurally once, at rest, then posed by bones. One shape, the bellowing bull sitting tall, in three
// colour schemes: the kept variants (the user's picks), `variant` CA | CB | CC (shape C, then its colours):
//   shape   — the bellowing bull's posture: sitting tall (head top ≈ 2.2) on long straight fore flippers, a massive
//             vertical chest and thick upright neck, the hind body short and tucked under, a small round head, the
//             long tusks and the moustache.
//   colours — A: cinnamon-pink skin, a cream whisker pad, darker flippers, ivory tusks. B: pastel peach, a butter-cream
//             pad, lilac flippers. C: a cobalt alebrije, marigold, fuchsia and turquoise bands on the fat rolls,
//             turquoise flippers, gold-tipped tusks. The bands are laid out on the rolls (along the spine).
//   body    — ONE smooth implicit surface (../paper/sdf.ts): the body's masses and the neck, ringed with fat rolls (soft
//             creases every ROLL along the spine, carved into the field and darkened by a baked `shade`), the head's
//             parts (cranium, a broad square muzzle, the two moustache lobes, nostril bumps, low brows for the small
//             eyes, the chin, the throat), fore flippers (a tapered arm into a flat paddle on the ground), hind flippers
//             turned forward under the hips, a stub tail; the belly cut flat on the ground.
//             Morsa space: +x forward, +y up (the ground is y = 0), +z its left; world units (the fox's).
//   mouth   — the hipopótamo's recipe: the lower lip and chin, between the tusks, are cut off the head along the
//             mouth's surface (a plane under the moustache) and meshed as a solid of their own on the jaw bone; closed
//             they meet flush and the seam is an inked line; open, the cut faces are a pink palate and a floor with a
//             tongue, darkening to the throat. The tusks root in the upper jaw under the moustache's lobes and come out
//             at the upper lip's corners, outside the lower lip, so the jaw drops between them.
//   regions — a 3D grid of regions painted per part (body, the moustache with darker bristle follicles, flippers, the
//             band colours on the rolls, bare palms); ../paper/tileMaterial.ts lays paper tiles over it. The mouth and
//             the nostrils are ink (per fragment).
//   skin    — 16 bones (root, rear, neck, the neck's pouch, head, jaw, the moustache, three per fore flipper, one per
//             hind flipper, tail); softmax weights over part groups.
//   flaps   — sparse tile-sized paper flaps on the back line only.
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'
import * as THREE from 'three'

/** Paper tile size — the fox's paper (a bigger animal gets more tiles, never bigger ones). */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** Region grid cell. */
export const VOX = 0.02
/** Mesher cell size. */
const MESH_H = 0.014
/** The body's simplification: about half a mesher cell, the normals weighed 3; the lips' cut rim is pinned. */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.011, weights: { normal: 3, ink: 3, shade: 3, planeBias: 4 } }

/** The kept variants (the user's picks): shape C, then the colours it wears (A, B or C). */
export const VARIANTS = ['CA', 'CB', 'CC'] as const
export type MorsaVariant = (typeof VARIANTS)[number]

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
/** rotate p about c by angle a in the x–y plane */
const turnZ = (p: V3, c: V3, a: number): V3 => {
  const co = Math.cos(a)
  const si = Math.sin(a)
  const dx = p[0] - c[0]
  const dy = p[1] - c[1]
  return [c[0] + dx * co - dy * si, c[1] + dx * si + dy * co, p[2]]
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
/** A flipper: the arm's spine (shoulder / hip → elbow → wrist / ankle, the left side's), its radii, and the flat paddle
 * on the ground (centre, radii [length, thickness, width], turned `yaw` out from straight ahead). */
interface Flipper {
  pts: V3[]
  r: number[]
  paddle: { c: V3; r: V3; yaw: number }
}
interface Shape {
  /** the body's masses (world), in blend order */
  masses: Mass[]
  /** the neck's tube [x, y, r] (world) */
  neck: N3[]
  /** the head's centre (world), its length (× the head-local numbers, whose head runs about x −0.5 … 0.5) and its
   * pitch (rad, − = nose down) */
  head: V3
  headK: number
  pitch: number
  /** the cranium's, the muzzle's and the moustache's size (× the base head's) */
  dome: number
  muzzle: number
  pads: number
  /** the eye's size (× the head) and the tusks' length (× the base head's) */
  eye: number
  tusk: number
  /** the spine (x, y; tail → poll): the rolls ring it, the rear bone takes the skin behind `rearAt` (arc length) */
  spine: [number, number][]
  /** the fat rolls: creases every `period` (arc length along the spine) from `from` to `to` (from the tail), `depth`
   * deep (world) and `width` wide */
  rolls: { from: number; to: number; period: number; depth: number; width: number }
  /** the pivots: the root (the body tips about it), the rear (the hind body heaves about it), the neck (the head and
   * neck turn about it) */
  rootPivot: V3
  rearPivot: V3
  neckPivot: V3
  fore: Flipper
  hind: Flipper
  tail: { c: V3; r: V3 }
  /** the views' framing: the body's middle (x, y), its size (the side view's half-width) and the front view's */
  frame: { x: number; y: number; size: number; front: number }
}

/** The shape (C): sitting tall, the bellowing bull's posture. The head top ≈ 2.2, nose to tail ≈ 2.0: a massive vertical chest
 * propped high on long straight fore flippers (the chest's bottom 0.33 off the ground), a thick upright neck, the
 * hind body short and tucked under with the hind flippers forward beside it. */
const SHAPE: Shape = {
  masses: [
    { name: 'hips', c: [-0.72, 0.3, 0], r: [0.5, 0.3, 0.44], k: 0 },
    { name: 'flank', c: [-0.32, 0.6, 0], r: [0.5, 0.56, 0.56], k: 0.25 },
    { name: 'chest', c: [0.02, 1.0, 0], r: [0.5, 0.68, 0.62], k: 0.25 },
    { name: 'shoulder', c: [-0.12, 1.38, 0], r: [0.46, 0.46, 0.58], k: 0.22 },
  ],
  neck: [
    [0.04, 1.6, 0.46],
    [0.27, 1.88, 0.36],
  ],
  head: [0.5, 2.05, 0],
  headK: 0.56,
  pitch: 0.16,
  dome: 1,
  muzzle: 1,
  pads: 1.05,
  eye: 0.78,
  tusk: 1.3,
  spine: [
    [-1.25, 0.25],
    [-0.72, 0.3],
    [-0.32, 0.58],
    [-0.08, 1.0],
    [-0.06, 1.4],
    [0.2, 1.82],
    [0.4, 1.98],
  ],
  rolls: { from: 0.45, to: 2.3, period: 0.17, depth: 0.017, width: 0.024 },
  rootPivot: [-0.6, 0.12, 0],
  rearPivot: [-0.4, 0.45, 0],
  neckPivot: [-0.1, 1.46, 0],
  fore: {
    pts: [
      [0.2, 1.02, 0.46],
      [0.3, 0.56, 0.55],
      [0.38, 0.085, 0.58],
    ],
    r: [0.22, 0.16, 0.11],
    paddle: { c: [0.58, 0.038, 0.64], r: [0.26, 0.04, 0.15], yaw: 0.35 },
  },
  hind: {
    pts: [
      [-0.95, 0.16, 0.24],
      [-1.1, 0.07, 0.34],
    ],
    r: [0.12, 0.08],
    paddle: { c: [-0.84, 0.03, 0.46], r: [0.2, 0.032, 0.11], yaw: 0.5 },
  },
  tail: { c: [-1.24, 0.18, 0], r: [0.07, 0.055, 0.06] },
  frame: { x: -0.2, y: 1.12, size: 1.85, front: 1.95 },
}
/** the views' framing (the page frames each view by it) */
export const MORSA_FRAME = SHAPE.frame
/** the tail's x (the page stands the fox behind it) */
export const MORSA_TAIL_X = SHAPE.tail.c[0] - SHAPE.tail.r[0]

// the head (head-local, the base head's): x forward, y up, z the left; the head runs about x −0.5 … 0.5
const CRANIUM = { c: [-0.2, 0.06, 0] as V3, r: [0.3, 0.27, 0.3] as V3 }
/** the muzzle: broad and square, as wide as the skull */
const MUZZLE = { c: [0.14, -0.06, 0] as V3, r: [0.28, 0.24, 0.31] as V3, k: 0.12 }
/** the moustache: two round lobes on the muzzle's front, their bottoms the upper lip */
const PAD = { c: [0.3, -0.1, 0.14] as V3, r: [0.18, 0.2, 0.19] as V3, k: 0.06 }
/** the nostrils' bumps on the muzzle's top, behind the moustache */
const NOSE_BUMP = { c: [0.28, 0.12, 0.075] as V3, r: [0.1, 0.06, 0.07] as V3, k: 0.06 }
/** The low brows the small eyes sit in, high and well back on the head (a walrus's eyes look out over the moustache):
 * placed from the eye (`eye`, head-local, on the skin, facing EYE_FACE) as the hipopótamo's are. */
const BROW = { eye: [-0.06, 0.18, 0.25] as V3, r: [0.14, 0.085, 0.085] as V3, k: 0.1 }
const EYE_FACE: V3 = [0.32, 0.18, 0.93]
/** the eye's size BROW.r was drawn for (the long bull's, deleted) */
const BROW_EYE = 0.8
const browRadii = (eye: number): V3 => mul(BROW.r, Math.sqrt(eye / BROW_EYE))
/** the eye's axis is the skin's normal, its rise held to this */
const EYE_RISE = 0.22
const browCentre = (eye: number): V3 => {
  const n = norm(EYE_FACE)
  const [a, b, c] = browRadii(eye)
  const q: V3 = [a * a * n[0], b * b * n[1], c * c * n[2]]
  const l = Math.sqrt(q[0] ** 2 / (a * a) + q[1] ** 2 / (b * b) + q[2] ** 2 / (c * c))
  return sub(BROW.eye, mul(q, 1 / l))
}
/** the lower lip and chin, between the tusks and under the moustache */
const CHIN = { c: [0.22, 0, 0] as V3, r: [0.15, 0.08, 0.1] as V3, k: 0.06, drop: 0.065 }
/** the throat under the head, into the neck (behind the jaw's hinge) */
const THROAT_PART = { c: [-0.28, -0.24, 0] as V3, r: [0.27, 0.2, 0.26] as V3, k: 0.12 }
/** the muzzle's parts are stretched or shortened (Shape.muzzle) forward of this head-local x */
const MUZ_X0 = 0.0
/** the tusks (head-local, the base head's, the left one): rooted in the upper jaw under the moustache's lobe, out at the upper
 * lip's corner, hanging down past the chin and a little apart; `r` the root's radius */
const TUSK = { root: [0.25, 0.07, 0.175] as V3, bend: [0.24, -0.33, 0.185] as V3, tip: [0.18, -0.82, 0.205] as V3, r: 0.054 }

// ── the design: every number derived from the shape ───────────────────────────────────────────────────────────
/** The lower jaw: under the mouth's surface (a head-local plane `low` under the moustache), within `halfW` of the
 * middle (inside the tusks) and inside an oval round the chin (`rx`, `ry` about the chin's middle, `dy` from the
 * plane): the lower lip and chin alone, never a strip of the throat the head is sunk into. Hinged just behind the oval
 * (`back` in from its back end) and `below` the plane. */
const JAW = { halfW: 0.118, rx: 0.21, ry: 0.13, dy: -0.05, back: 0.02, below: 0.03, fillet: 0.006 }
/** the throat stretches with the opening jaw: the jaw bone's share fades from all at the jaw's cut to none `len` out
 * from it (world), and from none at the mouth's plane to all `depth` under it (world) */
const THROAT = { len: 0.13, depth: 0.04 }

/** the spine's soft nearest (world): see design's spineS */
const SPINE_SOFT = 0.12

function design() {
  const S = SHAPE
  const HC = S.head
  const HK = S.headK
  const co = Math.cos(S.pitch)
  const si = Math.sin(S.pitch)
  /** a head-local direction → morsa space */
  const hdir = (v: V3): V3 => [v[0] * co - v[1] * si, v[0] * si + v[1] * co, v[2]]
  /** head-local → morsa space */
  const hat = (l: V3): V3 => add(HC, hdir(l), HK)
  /** morsa space → head-local */
  const hlocal = (p: V3): V3 => {
    const d = mul(sub(p, HC), 1 / HK)
    return [d[0] * co + d[1] * si, -d[0] * si + d[1] * co, d[2]]
  }
  /** a muzzle x, stretched by the shape's muzzle */
  const mx = (x: number) => (x > MUZ_X0 ? MUZ_X0 + (x - MUZ_X0) * S.muzzle : x)
  /** the mouth's plane: just under the moustache's bottoms (a bigger moustache hangs lower) */
  const low = PAD.c[1] - PAD.r[1] * S.pads + 0.016
  /** the oval round the chin the lower jaw is cut inside (head-local x, y and its radii) */
  const chinCut = { x: mx(CHIN.c[0]), y: low + JAW.dy, rx: JAW.rx * S.muzzle, ry: JAW.ry }
  const hinge: [number, number] = [chinCut.x - chinCut.rx + JAW.back, low - JAW.below]
  // the spine rounded (Chaikin, three passes: at a sharp corner the rings of the two segments either side fan out into
  // wedges of one roll), and its arc lengths
  let spine = S.spine
  for (let pass = 0; pass < 3; pass++) {
    const out: [number, number][] = [spine[0]!]
    for (let i = 0; i < spine.length - 1; i++) {
      const [ax, ay] = spine[i]!
      const [bx, by] = spine[i + 1]!
      out.push([0.75 * ax + 0.25 * bx, 0.75 * ay + 0.25 * by], [0.25 * ax + 0.75 * bx, 0.25 * ay + 0.75 * by])
    }
    out.push(spine[spine.length - 1]!)
    spine = out
  }
  const cum = [0]
  for (let i = 1; i < spine.length; i++) cum.push(cum[i - 1]! + Math.hypot(spine[i]![0] - spine[i - 1]![0], spine[i]![1] - spine[i - 1]![1]))
  /** The arc length (from the tail) along the spine at (x, y): the segments' own projections, blended by how near each
   * is (a soft nearest, SPINE_SOFT): the plain nearest point jumps across the inside of a bend, and the rings there
   * pinched the bands into wedges (C, sitting upright). */
  const ds = new Float64Array(spine.length)
  const ss = new Float64Array(spine.length)
  const spineS = (x: number, y: number) => {
    let best = Infinity
    for (let i = 0; i < spine.length - 1; i++) {
      const [ax, ay] = spine[i]!
      const [bx, by] = spine[i + 1]!
      const dx = bx - ax
      const dy = by - ay
      const l2 = dx * dx + dy * dy
      const k = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / l2))
      ds[i] = Math.hypot(x - ax - dx * k, y - ay - dy * k)
      ss[i] = cum[i]! + k * Math.sqrt(l2)
      best = Math.min(best, ds[i]!)
    }
    let sw = 0
    let s = 0
    for (let i = 0; i < spine.length - 1; i++) {
      const w = Math.exp(-(ds[i]! - best) / SPINE_SOFT)
      sw += w
      s += w * ss[i]!
    }
    return s / sw
  }
  return { S, HC, HK, hat, hdir, hlocal, mx, low, chinCut, hinge, spineS, rearAt: spineS(S.rearPivot[0], S.rearPivot[1]) }
}
type Design = ReturnType<typeof design>

// ── shape ───────────────────────────────────────────────────────────────────
/** how deep a crease is at arc length s (0 … 1: 1 in the crease's middle), and which roll s is on (0 the front one) */
function rollAt(D: Design, s: number): { crease: number; roll: number } {
  const R = D.S.rolls
  if (s < R.from - R.period || s > R.to + R.period) return { crease: 0, roll: -1 }
  const mask = smooth(R.from - R.period, R.from + R.period * 0.5, s) * (1 - smooth(R.to - R.period * 0.5, R.to + R.period, s))
  // the rolls a little uneven (a real walrus's folds are never evenly spaced): the spine warped, each crease its own
  // depth, the creases shallower toward the tail
  const w = s + 0.22 * R.period * Math.sin(s * 9.1) + 0.12 * R.period * Math.sin(s * 23.7 + 1.3)
  const i = Math.floor(w / R.period)
  const u = w / R.period - i
  const d = Math.min(u, 1 - u) * R.period
  const near = u < 0.5 ? i : i + 1
  const deep = (0.55 + 0.45 * hash(near, 7, 3, 11)) * (0.5 + 0.5 * smooth(R.from, R.from + (R.to - R.from) * 0.6, s))
  return { crease: mask * deep * Math.exp(-((d / R.width) ** 2)), roll: Math.floor((R.to - w) / R.period) }
}
/** The fat rolls over the body's field: a soft crease every ROLL period along the spine, ringing the body. */
function rolled(D: Design, f: Field): Field {
  const R = D.S.rolls
  return (x, y, z) => {
    const b = f(x, y, z)
    if (b > 0.08) return b
    const { crease } = rollAt(D, D.spineS(x, y))
    return b + R.depth * crease
  }
}

const FLIPPERS = ['FL', 'FR', 'HL', 'HR'] as const
type FlipperKey = (typeof FLIPPERS)[number]
const flipperSide = (k: FlipperKey) => (k === 'FL' || k === 'HL' ? 1 : -1)
const isFore = (k: FlipperKey) => k[0] === 'F'
const flipperOf = (D: Design, k: FlipperKey) => (isFore(k) ? D.S.fore : D.S.hind)
/** a flipper's spine on its side */
const flipperPts = (D: Design, k: FlipperKey): V3[] => flipperOf(D, k).pts.map((p): V3 => [p[0], p[1], p[2] * flipperSide(k)])
/** flippers are unioned with each other this softly (no webs), and that union is blended onto the body by FLIP_K */
const FLIP_UNION_K = 0.008
const FLIP_K = 0.08

/** A flipper: the tapered arm and the flat paddle on the ground (its own part, the hand), turned out by its yaw. */
function flipperParts(D: Design, k: FlipperKey): { arm: Part; raw: Part; paddle: Part } {
  const F = flipperOf(D, k)
  const side = flipperSide(k)
  const pts = flipperPts(D, k)
  const arm = tube(isFore(k) ? `fore${k}` : `hind${k}`, pts, F.r, 0)
  const P = F.paddle
  const a = P.yaw * side
  // the paddle's long axis turned out from straight ahead (toward its own side)
  const ax: V3 = [Math.cos(a), 0, Math.sin(a)]
  const az: V3 = [-Math.sin(a), 0, Math.cos(a)]
  const pad = ellipsoid(isFore(k) ? `hand${k}` : `foot${k}`, [P.c[0], P.c[1], P.c[2] * side], P.r, 0, [ax, [0, 1, 0], az])
  // the arm blends into the paddle's back
  const armB: Part = { ...arm, br: arm.br + 0.05, dist: (x, y, z) => smin(arm.dist(x, y, z), pad.dist(x, y, z), 0.05) }
  return { arm: armB, raw: arm, paddle: pad }
}

/** The head's parts (head-local, scaled by the shape's muzzle, moustache and dome). */
function headParts(D: Design): Part[] {
  const { hat, HK, mx, S, low } = D
  const hr = (r: V3): V3 => mul(r, HK)
  const parts: Part[] = []
  const mz = (c: V3): V3 => [mx(c[0]), c[1], c[2]]
  const mr = (r: V3): V3 => [r[0] * S.muzzle, r[1], r[2]]
  // the head's parts are ellipsoids in the head's own (pitched) frame
  const axes: [V3, V3, V3] = [D.hdir([1, 0, 0]), D.hdir([0, 1, 0]), [0, 0, 1]]
  const el = (name: string, c: V3, r: V3, k: number) => ellipsoid(name, hat(c), hr(r), k, axes)
  parts.push(el('cranium', CRANIUM.c, mul(CRANIUM.r, S.dome), 0.14))
  parts.push(el('muzzle', mz(MUZZLE.c), mr(MUZZLE.r), MUZZLE.k))
  for (const side of [1, -1]) {
    const pc = mz(PAD.c)
    parts.push(el('pad', [pc[0], pc[1], pc[2] * side * Math.sqrt(S.pads)], mul(mr(PAD.r), S.pads), PAD.k))
  }
  for (const side of [1, -1]) {
    const nc = mz(NOSE_BUMP.c)
    parts.push(el('nose', [nc[0] - 0.03 * (S.pads - 1), nc[1] + 0.05 * (S.pads - 1), nc[2] * side], NOSE_BUMP.r, NOSE_BUMP.k))
  }
  const bc = browCentre(S.eye)
  for (const side of [1, -1]) parts.push(el('brow', [bc[0], bc[1], bc[2] * side], browRadii(S.eye), BROW.k))
  // the lower lip and chin under the moustache (its top a little under the mouth's plane)
  parts.push(el('chin', [mx(CHIN.c[0]), low - CHIN.drop, 0], mr(CHIN.r), CHIN.k))
  parts.push(el('throat', THROAT_PART.c, THROAT_PART.r, THROAT_PART.k))
  return parts
}

/** The body's parts: the masses and the neck (rolled), then the head; the flippers and the tail are blended on after. */
function bodyParts(D: Design): { core: Part[]; head: Part[]; tail: Part } {
  const S = D.S
  const core: Part[] = S.masses.map((m) => ellipsoid(m.name, m.c, m.r, m.k))
  core.push(
    tube(
      'neck',
      S.neck.map(([x, y]): V3 => [x, y, 0]),
      S.neck.map(([, , r]) => r),
      0.18,
    ),
  )
  return { core, head: headParts(D), tail: ellipsoid('tail', S.tail.c, S.tail.r, 0.05) }
}

/** The body's field: the rolled core, the head's parts blended on in order, the tail, then the flippers (unioned with
 * each other by FLIP_UNION_K, blended on by FLIP_K); the belly cut flat on the ground. */
function morsaField(D: Design, core: Part[], head: Part[], tail: Part, flippers: Part[]): Field {
  const c0 = rolled(D, fieldOf(core))
  return (x, y, z) => {
    let b = c0(x, y, z)
    for (const p of [...head, tail]) {
      if (dist3(x, y, z, p.bc) - p.br > b + p.k) continue
      b = smin(b, p.dist(x, y, z), p.k)
    }
    let l = Infinity
    for (const p of flippers) {
      if (dist3(x, y, z, p.bc) - p.br > Math.min(l, b + FLIP_K)) continue
      l = smin(l, p.dist(x, y, z), FLIP_UNION_K)
    }
    return smax(smin(b, l, FLIP_K), -y, 0.015)
  }
}

// ── paint ───────────────────────────────────────────────────────────────────
export const REGIONS = ['body', 'pad', 'dots', 'flipper', 'band1', 'band2', 'band3', 'palm'] as const
export type Region = (typeof REGIONS)[number]
/** regions without paper (plain colour): the flippers' palms */
export const BARE_REGIONS: Region[] = ['palm']

/** A colour scheme: the colours by region, the tusks' and bristles' colours and the rolls' bands (front first). */
interface Scheme {
  colors: Record<Region, Rgb>
  /** the tusks' ivory, their tips (the last `tipShare` of the length) and the bristles */
  tusk: Rgb
  tip: Rgb
  tipShare: number
  bristle: Rgb
  /** the rolls' colours from the neck's front roll back, repeating ('body' leaves a roll plain), or none */
  rolls: Region[] | null
  /** the eye ring's colour (the lid and the rim) */
  lid: Rgb
}
/** A: the real walrus, cinnamon-pink skin, a cream moustache, darker flippers, ivory tusks. */
const PAL_A: Scheme = {
  colors: {
    body: [0xc9, 0x86, 0x6c],
    pad: [0xee, 0xd9, 0xb8],
    dots: [0x9a, 0x66, 0x4c],
    flipper: [0x9e, 0x5c, 0x4e],
    band1: [0xd8, 0x8c, 0x7e],
    band2: [0xd8, 0x8c, 0x7e],
    band3: [0xd8, 0x8c, 0x7e],
    palm: [0x5a, 0x34, 0x30],
  },
  tusk: [0xf3, 0xea, 0xd2],
  tip: [0xf3, 0xea, 0xd2],
  tipShare: 0,
  bristle: [0xf4, 0xe6, 0xc8],
  rolls: null,
  lid: [0xb2, 0x6c, 0x5c],
}
/** B: pastel peach, a butter-cream moustache, lilac flippers. */
const PAL_B: Scheme = {
  colors: {
    body: [0xf6, 0xc0, 0xa0],
    pad: [0xfb, 0xec, 0xb4],
    dots: [0xd8, 0xa8, 0x70],
    flipper: [0xc2, 0xa6, 0xe2],
    band1: [0xc2, 0xa6, 0xe2],
    band2: [0xfb, 0xec, 0xb4],
    band3: [0xc2, 0xa6, 0xe2],
    palm: [0x8a, 0x70, 0xae],
  },
  tusk: [0xfb, 0xf4, 0xe2],
  tip: [0xfb, 0xf4, 0xe2],
  tipShare: 0,
  bristle: [0xf4, 0xe2, 0xa8],
  rolls: null,
  lid: [0xe4, 0x9c, 0x84],
}
/** C: a fiesta alebrije, cobalt with marigold, fuchsia and turquoise bands on the fat rolls, turquoise flippers, a
 * marigold-cream moustache, gold-tipped tusks. */
const PAL_C: Scheme = {
  colors: {
    body: [0x2f, 0x58, 0xc4],
    pad: [0xfc, 0xde, 0x8c],
    dots: [0xc8, 0x84, 0x22],
    flipper: [0x22, 0xc0, 0xb8],
    band1: [0xfb, 0xb0, 0x1e],
    band2: [0xee, 0x2c, 0x8e],
    band3: [0x22, 0xc8, 0xc0],
    palm: [0x1a, 0x26, 0x66],
  },
  tusk: [0xf6, 0xec, 0xd4],
  tip: [0xf0, 0xb8, 0x2a],
  tipShare: 0.3,
  bristle: [0xf2, 0xd4, 0x7c],
  rolls: ['band1', 'body', 'band2', 'body', 'band3', 'body'],
  lid: [0x24, 0x40, 0x9a],
}
const PALETTES = { A: PAL_A, B: PAL_B, C: PAL_C } as const
/** a variant's colour scheme (its second letter) */
const schemeOf = (v: MorsaVariant): Scheme => PALETTES[v[1] as keyof typeof PALETTES]
export const morsaColors = (v: MorsaVariant) => schemeOf(v).colors
export const morsaLid = (v: MorsaVariant) => schemeOf(v).lid
export const morsaPaper = (v: MorsaVariant): Paper => ({
  colors: REGIONS.map((r) => schemeOf(v).colors[r]),
  tileW: TILE_W,
  tileH: TILE_H,
  vox: VOX,
})

const ROLL_NAMES = new Set(['chest', 'shoulder', 'flank', 'hips', 'neck'])
const HEAD_NAMES = new Set(['cranium', 'muzzle', 'pad', 'nose', 'brow', 'chin', 'throat'])

/** In the moustache: near the lobes' own surface (so the patch's edge follows the sculpted lobes, never a plane's cut:
 * a grown ellipsoid tore it into loose tiles where the muzzle bulged past the lobes), in front of the muzzle's middle
 * and under the nostrils. */
function inPad(D: Design, pads: Part[], p: V3, l: V3): boolean {
  if (l[0] < D.mx(-0.02) || l[1] > NOSE_BUMP.c[1] - 0.04) return false
  let d = Infinity
  for (const q of pads) d = Math.min(d, q.dist(...p))
  return d < PAD_PAINT * D.HK
}
/** how far out of the lobes (head-local × the head) the moustache's colour reaches */
const PAD_PAINT = 0.1

/** Region layout. `jit` is ±half a tile per region cell (unused on whole bands). */
function regionOf(D: Design, C: Scheme, pads: Part[], part: Part, p: V3, cell: [number, number, number]): Region {
  const name = part.name
  if (name.startsWith('hand') || name.startsWith('foot') || name.startsWith('fore') || name.startsWith('hind')) {
    if (p[1] < 0.016) return 'palm'
    // the flipper's colour from a little over the elbow (the fore) or the ankle (the hind) down; the arm above it is
    // the body's skin, so the limb grows out of the body rather than standing in a boot
    const F = name.includes('F') && !name.startsWith('foot') ? D.S.fore : D.S.hind
    const knee = F.pts[1]![1]
    return p[1] > knee + 0.04 + Math.min(0.06, (knee - F.pts[F.pts.length - 1]![1]) * 0.3) ? 'body' : 'flipper'
  }
  if (name === 'tail') return 'body'
  if (HEAD_NAMES.has(name)) {
    const l = D.hlocal(p)
    if (inPad(D, pads, p, l)) return hash(cell[0], cell[1], cell[2], 3) < 0.09 ? 'dots' : 'pad'
    return 'body'
  }
  if (ROLL_NAMES.has(name) && C.rolls) {
    const { roll } = rollAt(D, D.spineS(p[0], p[1]))
    if (roll >= 0 && D.spineS(p[0], p[1]) > D.S.rolls.from) return C.rolls[roll % C.rolls.length]!
  }
  return 'body'
}

function paint(D: Design, C: Scheme, f: Field, parts: Part[], min: V3, dims: V3): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const pads = parts.filter((q) => q.name === 'pad')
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
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(D, C, pads, part, p, [i, j, k]))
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
/** root · rear (the hind body) · neck · pouch (the neck's throat, puffed in the bellow) · head · jaw · moustache ·
 * fore flippers (upper arm, forearm, hand) · hind flippers · tail */
export const BONES = ['root', 'rear', 'neck', 'pouch', 'head', 'jaw', 'pad', 'upFL', 'upFR', 'lowFL', 'lowFR', 'handFL', 'handFR', 'hindL', 'hindR', 'tail'] as const
export const REAR_BONE = 1
export const NECK_BONE = 2
export const POUCH_BONE = 3
export const HEAD_BONE = 4
export const JAW_BONE = 5
export const PAD_BONE = 6
export const UP_BONE = 7
export const LOW_BONE = 9
export const HAND_BONE = 11
export const HIND_BONE = 13
export const TAIL_BONE = 15
export const BONE_PARENT: number[] = [-1, 0, 0, 2, 2, 4, 4, 0, 0, 7, 8, 9, 10, 1, 1, 1]
/** the head's pivot (the poll, behind the skull) */
const POLL = (D: Design): V3 => D.hat([-0.32, 0.02, 0])
/** the moustache's pivot (it twitches up about the muzzle's middle) */
const PAD_PIVOT = (D: Design): V3 => D.hat([0.08, -0.02, 0])
/** the pouch's pivot: the neck's middle, a little up (it swells the throat out and down from there) */
const POUCH_PIVOT = (D: Design): V3 => {
  const a = D.S.neckPivot
  const b = POLL(D)
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.04, 0]
}

/** skinning groups: parts that move together */
const GROUP_OF: Record<string, number> = {
  chest: 0,
  shoulder: 0,
  flank: 0,
  hips: 0,
  neck: 1,
  cranium: 2,
  muzzle: 2,
  pad: 2,
  nose: 2,
  brow: 2,
  chin: 2,
  throat: 2,
  tail: 3,
}
/** groups 4–7 are the flippers (FL, FR, HL, HR) */
const GROUPS = 8
const SKIN_TAU = 0.035

/** Bone weights for a rest-pose point; `jawShare` is how much of the head's weight the jaw takes there. */
function skinner(D: Design, parts: Part[], flips: { raw: Part; paddle: Part }[], jawShare: (p: V3) => number) {
  const d = new Float64Array(GROUPS)
  const w = new Float64Array(BONES.length)
  const e = new Float64Array(GROUPS)
  const a = D.S.neckPivot
  const b = POLL(D)
  const ndir = norm(sub(b, a))
  const nlen = len(sub(b, a))
  const elbows = FLIPPERS.map((k) => flipperPts(D, k)[1]!)
  const pouchC = POUCH_PIVOT(D)
  return (p: V3): Float64Array => {
    d.fill(Infinity)
    for (const q of parts) {
      const g = GROUP_OF[q.name]
      if (g === undefined) continue
      if (dist3(...p, q.bc) - q.br > d[g]!) continue
      d[g] = Math.min(d[g]!, q.dist(...p))
    }
    const handOn: number[] = []
    for (const [i, f] of flips.entries()) {
      const da = dist3(...p, f.raw.bc) - f.raw.br > 0.3 ? Infinity : f.raw.dist(...p)
      const dp = dist3(...p, f.paddle.bc) - f.paddle.br > 0.3 ? Infinity : f.paddle.dist(...p)
      d[4 + i] = Math.min(da, dp)
      // (both out of reach: Infinity − Infinity would poison every weight with NaN)
      handOn.push(Number.isFinite(dp) ? (Number.isFinite(da) ? smooth(-0.02, 0.03, da - dp) : 1) : 0)
    }
    // only the nearest fore and the nearest hind flipper count (no webs between them)
    if (d[4]! < d[5]!) d[5] = Infinity
    else d[4] = Infinity
    if (d[6]! < d[7]!) d[7] = Infinity
    else d[6] = Infinity
    let m = Infinity
    for (let g = 0; g < GROUPS; g++) m = Math.min(m, d[g]!)
    let sum = 0
    for (let g = 0; g < GROUPS; g++) sum += e[g] = Math.exp(-(d[g]! - m) / SKIN_TAU)
    for (let g = 0; g < GROUPS; g++) e[g] = e[g]! / sum
    // the body's, the neck's and the head's shares by how far along the neck the point is
    const bnh = e[0]! + e[1]! + e[2]!
    const s = dot(sub(p, a), ndir) / nlen
    const toNeck = smooth(-0.35, 0.35, s)
    const headOwn = e[2]! / (bnh || 1)
    const head = Math.max(smooth(0.95, 1.2, s), headOwn * smooth(0.55, 0.9, s))
    w.fill(0)
    const body = bnh * (1 - toNeck) * (1 - head)
    // the body splits between the root and the rear along the spine
    const rear = smooth(D.rearAt + 0.3, D.rearAt - 0.3, D.spineS(p[0], p[1]))
    w[0] = body * (1 - rear)
    w[REAR_BONE] = body * rear + e[3]!
    w[NECK_BONE] = bnh * toNeck * (1 - head)
    w[HEAD_BONE] = bnh * head
    // the pouch: the neck's underside (below its axis), fading toward the body and the head
    const below = dot(sub(p, pouchC), [ndir[1], -ndir[0], 0])
    const pouch = smooth(0.0, 0.18, below) * smooth(-0.1, 0.25, s) * (1 - smooth(0.75, 1.05, s))
    w[POUCH_BONE] = w[NECK_BONE]! * pouch
    w[NECK_BONE] = w[NECK_BONE]! * (1 - pouch)
    // the fore flippers split between the upper arm, the forearm (at the elbow) and the hand (the paddle)
    for (let i = 0; i < 2; i++) {
      const lw = e[4 + i]!
      const ky = elbows[i]![1]
      const lo = smooth(ky + 0.06, ky - 0.06, p[1])
      const hand = handOn[i]!
      w[UP_BONE + i] = lw * (1 - lo) * (1 - hand)
      w[LOW_BONE + i] = lw * lo * (1 - hand)
      w[HAND_BONE + i] = lw * hand
    }
    w[HIND_BONE] = e[6]!
    w[HIND_BONE + 1] = e[7]!
    // the jaw: its share of the head's weight (the lower jaw's solid, and the throat stretching with it); the
    // moustache: the lobes' front above the mouth
    if (w[HEAD_BONE]! > 1e-4) {
      const j = jawShare(p)
      const l = D.hlocal(p)
      const pad = (1 - j) * smooth(D.mx(0.16), D.mx(0.32), l[0]) * smooth(D.low - 0.01, D.low + 0.05, l[1]) * (1 - smooth(0.06, 0.14, l[1]))
      w[JAW_BONE] = w[HEAD_BONE]! * j
      w[PAD_BONE] = w[HEAD_BONE]! * pad
      w[HEAD_BONE] = w[HEAD_BONE]! * (1 - j - pad)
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
/** how deep the eye sits in its socket and the socket's crater (× eye scale; the hipopótamo's seating) */
const EYE_SINK = 0.034
const SOCKET = { out: -0.0045, r: 0.0588, k: 0.01 }
/** the tiles round each eye lean to the eye's own plane (see the hipopótamo's EYE_PLANE) */
const EYE_PLANE = { bias: 0.15, near: 0.02, far: 0.07 }
/** the nostrils: comma slits on the bumps' tops, slanting back and out (world sizes at the base head; × the head) */
const NOSTRIL = { r: [0.03, 0.011, 0.02] as V3, tail: 0.02 }
/** The ink values (see morsaInk): the mouth's inside from the lips back to the throat, the tongue. */
const INK = { front: -0.33, back: -1.12, tongue: -3 }
/** the tongue: a soft lump on the floor behind the lower lip (head-local) */
const TONGUE = { back: 0.16, down: 0.05, r: [0.13, 0.05, 0.08] as V3 }
/** the crease's darkening (baked `shade`) at its deepest */
const CREASE_SHADE = 0.3
/** The ink bands: the mouth's line (dark plum, a darker core) and the nostrils; the mouth's inside from a pale pink at
 * the lips through rose to a dark plum throat; the tongue. */
export function morsaInk(): Ink {
  return [
    { below: 0.0028, color: [0x5a, 0x24, 0x34] },
    { below: -0.0045, color: [0x2a, 0x0e, 0x16] },
    { below: -0.3, color: [0xf0, 0xa4, 0xb0] },
    { below: -0.45, color: [0xe4, 0x8a, 0x9c] },
    { below: -0.6, color: [0xcc, 0x6c, 0x84] },
    { below: -0.75, color: [0xa8, 0x4c, 0x66] },
    { below: -0.9, color: [0x7c, 0x30, 0x48] },
    { below: -1.05, color: [0x4a, 0x18, 0x28] },
    { below: -2.5, color: [0xe8, 0x74, 0x8c] },
  ]
}
/** the mouth's line: the amount added to the distance from it (see tileMaterial's `line`) */
const MOUTH_LINE = -0.0045
const MOUTH_STEPS = 48
const MOUTH_SMOOTH = 8

/** Eyes, nostrils and mouth, placed on the plain body field `f`; `whole` carves the sockets and nostrils, `head` cuts
 * the lower jaw off that, `jaw` is the lower jaw alone with the tongue; `inkAt`, `lineAt` colour them. */
function face(D: Design, f: Field, eyeScale: number) {
  const { hat, hdir, hlocal, HK, HC, low, hinge } = D
  const S = eyeScale
  const R = HK * 0.75 + 0.12
  const nearHead = (x: number, y: number, z: number) => dist3(x, y, z, HC) < R
  // each eye where a ray from its brow's centre through the brow's eye point meets the skin, facing the skin's normal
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

  // the nostrils: a comma on each bump's top, slanting back and out
  const nostrils: Part[] = []
  const nk = HK / 0.56
  for (const side of [1, -1]) {
    const nx = D.mx(NOSE_BUMP.c[0])
    const { p, n } = hitSurface(f, hat([nx, NOSE_BUMP.c[1] - 0.08, NOSE_BUMP.c[2] * side]), hdir([0.5, 1, 0.1 * side]))
    const along = norm(tangent(hdir([-0.6, 0, 0.8 * side]), n))
    const across = norm(cross(n, along))
    const c = add(p, n, 0.003)
    nostrils.push(ellipsoid('nostril', c, mul(NOSTRIL.r, nk), 0, [along, across, n]))
    nostrils.push(ellipsoid('nostril', add(add(c, along, -NOSTRIL.tail * nk), across, 0.006 * side * nk), mul(NOSTRIL.r, 0.62 * nk), 0, [along, across, n]))
  }

  /** the face carved into a field, the jaw still on: the sockets and the nostrils */
  const whole =
    (base: Field): Field =>
    (x, y, z) => {
      let d = base(x, y, z)
      if (!nearHead(x, y, z)) return d
      for (const s of sockets) if (dist3(x, y, z, s.c) < s.r + 0.05) d = smax(d, -(dist3(x, y, z, s.c) - s.r), SOCKET.k)
      for (const o of nostrils) if (dist3(x, y, z, o.bc) < o.br + 0.03) d = smax(d, -o.dist(x, y, z), 0.005)
      return d
    }
  const wholeF = whole(f)

  const O = D.chinCut
  /** how far (head-local) under the mouth's plane, out of the chin's oval (about), and in from the jaw's side */
  const jawDepths = (p: V3): [number, number, number] => {
    const l = hlocal(p)
    return [low - l[1], (Math.hypot((l[0] - O.x) / O.rx, (l[1] - O.y) / O.ry) - 1) * O.ry, JAW.halfW - Math.abs(l[2])]
  }
  /** the lower jaw's region (signed world distance, < 0 inside): under the mouth's plane, inside the chin's oval and
   * inside the tusks */
  const jawRegion = (p: V3) => {
    const [under, out, side] = jawDepths(p)
    return Math.max(-under, out, -side) * HK
  }
  const tongue = ellipsoid('tongue', hat([D.mx(CHIN.c[0] + CHIN.r[0]) - TONGUE.back, low - TONGUE.down, 0]), mul(TONGUE.r, HK), 0, [hdir([1, 0, 0]), hdir([0, 1, 0]), [0, 0, 1]])
  /** the head and body: the carved field with the lower jaw cut away (its cut face is the palate) */
  const head = (base: Field): Field => {
    const w = whole(base)
    return (x, y, z) => {
      const d = w(x, y, z)
      if (!nearHead(x, y, z)) return d
      return -smin(-d, jawRegion([x, y, z]), JAW.fillet)
    }
  }
  /** the lower jaw alone: the carved field inside the jaw's region, with the tongue on its floor */
  const jaw = (base: Field): Field => {
    const w = whole(base)
    return (x, y, z) => {
      const d = w(x, y, z)
      const j = -smin(-d, -jawRegion([x, y, z]), JAW.fillet)
      return Math.min(j, Math.max(tongue.dist(x, y, z), d + 0.015))
    }
  }

  // the mouth's line: where the mouth's plane meets the skin, across the front from one side of the jaw to the other
  let line: V3[] = []
  for (let i = 0; i <= MOUTH_STEPS; i++) {
    const z = JAW.halfW * (1 - (2 * i) / MOUTH_STEPS)
    line.push(hitSurface(f, hat([hinge[0] + 0.05, low, z]), hdir([1, 0, 0]), 1.2).p)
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
   * surface, and the taper there (fading out at the ends). */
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
      const fade = 0.004 * (1 - smooth(0, 0.12, Math.min(u, 1 - u)))
      best = [t[0], t[1], t[2], MOUTH_LINE + fade]
    }
    return best
  }

  /** The face's ink at a vertex of the head's mesh (`jawMesh` false) or the jaw's: on the cut faces (the palate, the
   * floor, the side walls) the mouth's inside, paler at the lips and darker back toward the throat; the tongue; the
   * nostrils (darkest deepest in). */
  const inkAt = (p: V3, jawMesh: boolean) => {
    if (!nearHead(...p)) return 1
    const w = wholeF(...p)
    if (w < -0.004 && Math.abs(jawRegion(p)) < 0.012) {
      if (jawMesh && tongue.dist(...p) < 0.006) return INK.tongue
      const l = hlocal(p)
      const front = D.mx(CHIN.c[0] + CHIN.r[0])
      const back = smooth(front - 0.04, hinge[0] + 0.03, l[0])
      return INK.front + (INK.back - INK.front) * back ** 1.2
    }
    if (jawMesh && w < -0.006 && tongue.dist(...p) < 0.006) return INK.tongue
    let o = 1
    for (const q of nostrils) if (dist3(...p, q.bc) < q.br + 0.03) o = Math.min(o, q.dist(...p))
    if (o < 0.01) {
      const depth = Math.max(0, -f(...p))
      return 0.005 - depth * 1.6 + Math.max(0, o) * 0.5
    }
    return 1
  }
  /** on the lips' or the jaw's cut rim (pinned when simplifying) */
  const rim = (p: V3) => nearHead(...p) && Math.abs(jawRegion(p)) < 0.014 && wholeF(...p) > -0.025

  /** the jaw bone's share at a rest-pose point of the body round the lower jaw (THROAT): all of it at the jaw's cut,
   * fading out from it, none at the mouth's plane (the palate stays) */
  const throatWeight = (p: V3) => {
    if (!nearHead(...p)) return 0
    const [under] = jawDepths(p)
    return (1 - smooth(0, THROAT.len, jawRegion(p))) * smooth(0, THROAT.depth, under * HK)
  }
  /** the lower jaw goes with the jaw bone */
  const jawWeight = () => 1
  /** the box the lower jaw lies in (world) */
  const jawBox = (): { min: V3; max: V3 } => {
    const corners: V3[] = []
    for (const x of [O.x - O.rx - 0.04, O.x + O.rx + 0.04]) for (const y of [O.y - O.ry - 0.04, low + 0.04]) for (const z of [-JAW.halfW - 0.03, JAW.halfW + 0.03]) corners.push(hat([x, y, z]))
    return { min: [0, 1, 2].map((a) => Math.min(...corners.map((c) => c[a]!))) as V3, max: [0, 1, 2].map((a) => Math.max(...corners.map((c) => c[a]!))) as V3 }
  }
  // the front of the lower lip: the point the clam is slurped into (between the lips, a little in)
  const mouth = hat([D.mx(CHIN.c[0] + CHIN.r[0]) - 0.06, low - 0.02, 0])
  return { eyes, whole, head, jaw, inkAt, lineAt, rim, throatWeight, jawWeight, jawBox, mouth, hinge: hat([hinge[0], hinge[1], 0]) }
}

// ── tusks and bristles ──────────────────────────────────────────────────────
const TUSK_SIDES = 10
const TUSK_RINGS = 12
/** the bristles: short pale quills along the moustache's lower front rim, pointing down and forward */
const BRISTLE = { rows: 1, perRow: 6, len: 0.085, r: 0.006, from: 0.85, to: 1.75 }

/** A tapered tube along a quadratic curve, closed to a point (or a rounded tip) at its end, appended to the arrays. */
function curveTube(out: { pos: number[]; idx: number[]; col: number[]; bone: number[] }, p0: V3, p1: V3, p2: V3, rad: number, sides: number, rings: number, color: (u: number) => Rgb, bone: number, tipK: number) {
  const at = (u: number): V3 => add(add(mul(p0, (1 - u) ** 2), p1, 2 * u * (1 - u)), p2, u * u)
  const base = out.pos.length / 3
  for (let i = 0; i <= rings; i++) {
    const u = i / rings
    const c = at(u)
    const d = norm(sub(at(Math.min(1, u + 0.02)), at(Math.max(0, u - 0.02))))
    const a = norm(cross(d, Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]))
    const b = cross(d, a)
    const r = i === rings ? 0 : rad * (1 - u ** 1.8 * tipK)
    const col = color(u).map((v) => {
      const s = v / 255
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
    })
    for (let s = 0; s < sides; s++) {
      const th = (2 * Math.PI * s) / sides
      out.pos.push(...add(add(c, a, Math.cos(th) * r), b, Math.sin(th) * r))
      out.col.push(...col)
      out.bone.push(bone)
    }
  }
  for (let i = 0; i < rings; i++)
    for (let s = 0; s < sides; s++) {
      const a0 = base + i * sides + s
      const a1 = base + i * sides + ((s + 1) % sides)
      const b0 = a0 + sides
      const b1 = a1 + sides
      out.idx.push(a0, a1, b1, a0, b1, b0)
    }
}

/** The tusks (rooted in the upper jaw, on the head) and the bristles (on the moustache) as one vertex-coloured mesh. */
function tuskGeometry(D: Design, C: Scheme, f: Field): { geo: THREE.BufferGeometry; tips: V3[] } {
  const out = { pos: [] as number[], idx: [] as number[], col: [] as number[], bone: [] as number[] }
  const { S, hat, mx, low, HK } = D
  const tips: V3[] = []
  for (const side of [1, -1]) {
    // (TUSK's heights are from the mouth's plane; the lengths scale about the root)
    const place = (q: V3, k: number): V3 => {
      const r = TUSK.root
      const v: V3 = [r[0] + (q[0] - r[0]) * k, r[1] + (q[1] - r[1]) * k, r[2] + (q[2] - r[2]) * k]
      return hat([mx(v[0]), v[1] + low, v[2] * side])
    }
    const p0 = place(TUSK.root, 1)
    const p1 = place(TUSK.bend, S.tusk)
    const p2 = place(TUSK.tip, S.tusk)
    const rad = TUSK.r * HK * (0.7 + 0.3 * S.tusk)
    const tipFrom = 1 - C.tipShare
    curveTube(out, p0, p1, p2, rad, TUSK_SIDES, TUSK_RINGS, (u) => (C.tipShare > 0 && u > tipFrom ? C.tip : C.tusk), HEAD_BONE, S.tusk < 0.4 ? 0.45 : 0.82)
    tips.push(p2)
  }
  // the bristles: rooted a little inside the moustache's lower front rim, along it, pointing out of the skin and down
  for (const side of [1, -1]) {
    const pc: V3 = [mx(PAD.c[0]), PAD.c[1], PAD.c[2] * Math.sqrt(S.pads) * side]
    for (let row = 0; row < BRISTLE.rows; row++)
      for (let i = 0; i < BRISTLE.perRow; i++) {
        // round the lobe's front and outer side, low
        const a = BRISTLE.from + ((BRISTLE.to - BRISTLE.from) * (i + 0.5 * row)) / (BRISTLE.perRow - 0.5)
        const el = -0.35 - 0.28 * row
        const dirL: V3 = [Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el) * side]
        const { p, n } = hitSurface(f, hat(pc), D.hdir(dirL), 1.2)
        const nn = norm(n)
        const down = D.hdir([0.35, -1, 0])
        const dir = norm(add(mul(nn, 1), down, 0.3))
        const l = BRISTLE.len * HK * (0.75 + 0.5 * hash(i, row, side + 2, 9)) * Math.sqrt(S.pads)
        const p0 = add(p, nn, -0.012)
        const p2 = add(p0, dir, l)
        const p1 = add(add(p0, dir, l * 0.5), down, l * 0.08)
        curveTube(out, p0, p1, p2, BRISTLE.r * Math.sqrt(HK / 0.56), 5, 3, () => C.bristle, PAD_BONE, 0.7)
      }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(out.col, 3))
  geo.setIndex(out.idx)
  geo.computeVertexNormals()
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(out.bone.flatMap((b) => [b, 0, 0, 0]), 4))
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(out.bone.flatMap(() => [1, 0, 0, 0]), 4))
  return { geo, tips }
}

// ── flaps ───────────────────────────────────────────────────────────────────
/** the share of sampled flaps kept per bone (BONES order): the back line only */
const FLAP_KEEP: number[] = BONES.map((b) => (b === 'root' || b === 'rear' ? 0.07 : b === 'neck' ? 0.05 : 0))

/** Silhouette flaps on the back line, grouped by the bone they ride (only where that bone holds ≥ 95% of the skin). */
function bodyFlaps(f: Field, body: THREE.BufferGeometry, tiles: Tiles, s: OutlineFlapSettings, boneAt: (p: V3) => { b: number; w: number }, color: Record<Region, Rgb>): Flap[][] {
  const flaps = outlineFlaps(
    body,
    s,
    (p) => {
      const r = regionAt(tiles, p)
      if (r !== 'body' && r !== 'band1' && r !== 'band2' && r !== 'band3') return null
      const { b, w } = boneAt(p)
      if (w < 0.95) return null
      // the back line: facing up
      if (norm(gradient(f, ...p))[1] < 0.35) return null
      return hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 7) < FLAP_KEEP[b]! ? color[r] : null
    },
    () => [-1, -0.2, 0],
    17,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const fl of flaps) {
    const { b } = boneAt(fl.p)
    if (fl.n[1] > 0.7) {
      fl.scale *= 0.7
      fl.lift *= 0.5
    }
    out[b]!.push(fl)
  }
  return out
}

// ── assemble ────────────────────────────────────────────────────────────────
/** what the clips need of a model: its pivots, the fore flippers' wrists, the eat clip's dig solved by FK */
export interface MorsaRig {
  pivots: V3[]
  /** the eat clip's dig: the body's tip (root, rad), its drop, the neck's and the head's turn that bring the mouth down
   * to the sand (the tusks clear of it), and where the clam lies (world) */
  dig: { pitch: number; bob: number; neck: number; nod: number; clam: V3 }
}
export interface Morsa {
  /** the whole body but the lower jaw, skinned to BONES; it carries `ink`, `inkLine`, `shade` and `planeBias` */
  body: THREE.BufferGeometry
  /** the lower jaw, a solid of its own (the same paper) */
  jaw: THREE.BufferGeometry
  /** the tusks and bristles (vertex colours) */
  tusks: THREE.BufferGeometry
  tiles: Tiles
  eyes: EyeSpec[]
  eyeScale: number
  flaps: Flap[][]
  /** the mouth's point the clam goes into (rest pose, world; it rides the jaw) */
  mouth: V3
  rig: MorsaRig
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

/** the eat clip's head turn at the sand (rad at the poll: the face turned down so the moustache roots) and the body's
 * tip per shape (C, sitting tall, leans forward over its fore flippers to reach) */
const DIG = { nod: -0.35, pitch: -0.32, bob: -0.03 } as const
/** the neck's turn is held to this (rad): further, the head tucks back under the neck and the face hides */
const DIG_NECK = -0.75
/** the lowest the mouth and the tusks' tips come (world y) */
const DIG_CLEAR = { mouth: 0.07, tip: 0.035 }

/** The neck's turn that brings the mouth as low as it goes with the tusks' tips clear of the sand (the head nodding
 * DIG.nod at the poll, the body tipped DIG.pitch about the root's pivot). */
function solveDig(pivots: V3[], mouth: V3, tips: V3[]): MorsaRig['dig'] {
  const { nod, pitch, bob } = DIG
  const R = pivots[0]!
  const N = pivots[NECK_BONE]!
  const P = pivots[HEAD_BONE]!
  const pose = (p: V3, neck: number): V3 => {
    const q = turnZ(turnZ(turnZ(p, P, nod), N, neck), R, pitch)
    return [q[0], q[1] + bob, q[2]]
  }
  const ok = (neck: number) => pose(mouth, neck)[1] >= DIG_CLEAR.mouth && tips.every((t) => pose(t, neck)[1] >= DIG_CLEAR.tip)
  let lo = DIG_NECK
  let hi = 0
  if (ok(lo)) hi = lo
  else
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2
      if (ok(mid)) hi = mid
      else lo = mid
    }
  const m = pose(mouth, hi)
  return { pitch, bob, neck: hi, nod, clam: [m[0] + 0.02, 0, 0] }
}

/** `variant`: the kept pairing (CA, CB, CC), the colours its second letter. `simplify`: null keeps the full grid. */
export function buildMorsa(variant: MorsaVariant, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Morsa {
  const D = design()
  const C = schemeOf(variant)
  const eyeScale = D.S.eye * D.HK
  const { core, head: headPs, tail } = bodyParts(D)
  const flips = FLIPPERS.map((k) => flipperParts(D, k))
  const flipParts = flips.map((fl) => fl.arm)
  const parts = [...core, ...headPs, tail, ...flips.flatMap((fl) => [fl.arm, fl.paddle])]
  const plain = morsaField(D, core, headPs, tail, flipParts)
  const F = face(D, plain, eyeScale)
  const f = F.head(plain)
  const b = bounds(parts, 0.05)
  const body = surfaceNets(f, b.min, b.max, MESH_H)
  const weights = skinner(D, [...core, ...headPs, tail], flips, F.throatWeight)
  // the lower jaw: its own solid, on the body's grid (closed, the two meet flush along the cut)
  const jb = F.jawBox()
  const jmin = [0, 1, 2].map((a) => b.min[a]! + Math.floor((jb.min[a]! - b.min[a]!) / MESH_H) * MESH_H) as V3
  const jaw = surfaceNets(F.jaw(plain), jmin, jb.max, MESH_H)
  const jawWeights = skinner(D, [...core, ...headPs, tail], flips, F.jawWeight)
  const meshes = [body, jaw]
  const locks: Uint8Array[] = []
  const coreF = fieldOf(core)
  for (const [gi, g] of meshes.entries()) {
    const pos = g.attributes.position as THREE.BufferAttribute
    const ink = new Float32Array(pos.count)
    const inkLine = new Float32Array(pos.count * 4)
    const shade = new Float32Array(pos.count)
    const lock = new Uint8Array(pos.count)
    const bias = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
      for (const e of F.eyes) {
        const d = dist3(p[0], p[1], p[2], e.p) - SOCKET.r * eyeScale - 0.03
        if (d > EYE_PLANE.far) continue
        const n = e.n
        const a = [0, 1, 2].reduce((m, j) => (Math.abs(n[j]!) > Math.abs(n[m]!) ? j : m), 0)
        bias[i * 3 + a] = Math.max(bias[i * 3 + a]!, EYE_PLANE.bias * smooth(EYE_PLANE.far, EYE_PLANE.near, d))
      }
      ink[i] = F.inkAt(p, gi === 1)
      inkLine.set(F.lineAt(p), i * 4)
      // the creases between the rolls, darker (only on the body and the neck: none on the head or the flippers)
      const onCore = coreF(...p) < 0.03
      shade[i] = onCore ? 1 - CREASE_SHADE * rollAt(D, D.spineS(p[0], p[1])).crease : 1
      lock[i] = F.rim(p) ? 1 : 0
    }
    g.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
    g.setAttribute('inkLine', new THREE.BufferAttribute(inkLine, 4))
    g.setAttribute('shade', new THREE.BufferAttribute(shade, 1))
    g.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
    addSkin(g, gi === 0 ? weights : jawWeights)
    locks.push(lock)
  }
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((b.max[i]! - b.min[i]! + 0.2) / VOX) + 1) as V3
  const pmin: V3 = [b.min[0] - 0.1, b.min[1], b.min[2] - 0.1]
  const tiles = paint(D, C, f, parts, pmin, dims)
  const boneAt = (p: V3) => {
    const w = weights(p)
    const bb = dominant(w)
    return { b: bb, w: w[bb]! }
  }
  const outBody = simplify ? simplifyMesh(body, simplify, locks[0]!) : body
  const outJaw = simplify ? simplifyMesh(jaw, simplify, locks[1]!) : jaw
  const flaps = bodyFlaps(f, outBody, tiles, flapSettings, boneAt, C.colors)
  const tusks = tuskGeometry(D, C, f)
  const S = D.S
  const pivots: V3[] = [
    S.rootPivot,
    S.rearPivot,
    S.neckPivot,
    POUCH_PIVOT(D),
    POLL(D),
    F.hinge,
    PAD_PIVOT(D),
    ...(['FL', 'FR'] as const).map((k) => flipperPts(D, k)[0]!),
    ...(['FL', 'FR'] as const).map((k) => flipperPts(D, k)[1]!),
    ...(['FL', 'FR'] as const).map((k) => flipperPts(D, k)[2]!),
    ...(['HL', 'HR'] as const).map((k) => flipperPts(D, k)[0]!),
    [S.tail.c[0] + 0.04, S.tail.c[1], 0],
  ]
  return {
    body: outBody,
    jaw: outJaw,
    tusks: tusks.geo,
    tiles,
    eyes: F.eyes,
    eyeScale,
    flaps,
    mouth: F.mouth,
    rig: { pivots, dig: solveDig(pivots, F.mouth, tusks.tips) },
  }
}

/** The build's inner pieces, for numeric checks (extents, reach) run on the builder in Node. */
export function morsaParts() {
  const D = design()
  const { core, head, tail } = bodyParts(D)
  const flips = FLIPPERS.map((k) => flipperParts(D, k))
  const plain = morsaField(D, core, head, tail, flips.map((fl) => fl.arm))
  const F = face(D, plain, D.S.eye * D.HK)
  return { D, core, head, tail, flips, plain, F }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface MorsaPose {
  /** the body: bob (world y), heave (world x), its tip forward or back about the root's pivot (rad, + = nose up),
   * roll (rad), breath (a swell) */
  bob: number
  heave: number
  pitch: number
  roll: number
  breath: number
  /** the hind body's heave (rad, + = its end up) and sway */
  rear: number
  rearYaw: number
  /** neck raise and head nod (rad, + = up), head turn (+ = toward its left), the head's roll */
  neck: number
  nod: number
  headYaw: number
  headRoll: number
  /** the jaw: open (rad) and a sideways grind; the moustache's twitch (rad, + = up); the neck's pouch puffed (× 1 +) */
  jaw: number
  jawSide: number
  pad: number
  puff: number
  /** the fore flippers [left, right]: the upper arm's swing (+ = forward), its lift out (rad), the forearm's and the
   * hand's turn (+ = forward) */
  up: [number, number]
  lift: [number, number]
  low: [number, number]
  hand: [number, number]
  /** the hind flippers' flutter [left, right] and the tail's wag */
  hind: [number, number]
  tail: number
}

export const FROZEN: MorsaPose = {
  bob: 0,
  heave: 0,
  pitch: 0,
  roll: 0,
  breath: 1,
  rear: 0,
  rearYaw: 0,
  neck: 0,
  nod: 0,
  headYaw: 0,
  headRoll: 0,
  jaw: 0,
  jawSide: 0,
  pad: 0,
  puff: 0,
  up: [0, 0],
  lift: [0, 0],
  low: [0, 0],
  hand: [0, 0],
  hind: [0, 0],
  tail: 0,
}

/** How much of each motion (1 = as designed) and the rate (× the clip's). */
export interface MorsaAmount {
  flippers: number
  body: number
  head: number
  jaw: number
  whiskers: number
  rate: number
}
export const MORSA_AMOUNT: MorsaAmount = { flippers: 1, body: 1, head: 1, jaw: 1, whiskers: 1, rate: 1 }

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
 * The fore flippers' turns that keep each hand at `target` (world, x–y; the rest wrist plus an offset) while the body
 * bobs, heaves and tips: two-bone IK in the side plane, the elbow bending the way it rests, the hand turned back flat.
 */
function reachFore(rig: MorsaRig, pose: MorsaPose, offsets: [V3, V3]): Pick<MorsaPose, 'up' | 'low' | 'hand'> {
  const pv = rig.pivots
  const R = pv[0]!
  const up: [number, number] = [0, 0]
  const low: [number, number] = [0, 0]
  const hand: [number, number] = [0, 0]
  for (let i = 0; i < 2; i++) {
    const S = pv[UP_BONE + i]!
    const E = pv[LOW_BONE + i]!
    const W = pv[HAND_BONE + i]!
    const l1 = Math.hypot(E[0] - S[0], E[1] - S[1])
    const l2 = Math.hypot(W[0] - E[0], W[1] - E[1])
    const s0 = turnZ(S, R, pose.pitch)
    const sx = s0[0] + pose.heave
    const sy = s0[1] + pose.bob
    const o = offsets[i]!
    const tx = W[0] + o[0]
    const ty = W[1] + o[1]
    let dx = tx - sx
    let dy = ty - sy
    let d = Math.hypot(dx, dy)
    const dMax = l1 + l2 - 1e-3
    const dMin = Math.abs(l1 - l2) + 1e-3
    if (d > dMax || d < dMin) {
      const k = Math.min(dMax, Math.max(dMin, d)) / d
      dx *= k
      dy *= k
      d *= k
    }
    // the bend's side as it rests (the elbow behind the line from the shoulder to the wrist)
    const bend = Math.sign((E[0] - S[0]) * (W[1] - S[1]) - (E[1] - S[1]) * (W[0] - S[0])) || 1
    const a = Math.atan2(dy, dx)
    const al = Math.acos(Math.min(1, Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))))
    const t1 = a + bend * al
    const ex = sx + Math.cos(t1) * l1
    const ey = sy + Math.sin(t1) * l1
    const t2 = Math.atan2(sy + dy - ey, sx + dx - ex)
    const r1 = Math.atan2(E[1] - S[1], E[0] - S[0])
    const r2 = Math.atan2(W[1] - E[1], W[0] - E[0])
    up[i] = t1 - r1 - pose.pitch
    low[i] = t2 - r2 - (t1 - r1)
    hand[i] = -(t2 - r2)
  }
  return { up, low, hand }
}

/** one galumph (s): a step of each fore flipper, the hind body heaving after each */
export const STRIDE = 1.6

/**
 * The galumph (the walk on land, on the spot): each fore flipper in turn lifts, reaches forward and plants; the chest
 * rises over the planted flipper and the body is hauled forward on it, the hind body humping up and sliding after it;
 * the fat jiggles a beat behind (the breath's swell, the rear's sway); the head nods to each heave.
 */
export function walkPose(t: number, headYaw = 0, a: MorsaAmount = MORSA_AMOUNT, rig?: MorsaRig): MorsaPose {
  const ph = (2 * Math.PI * t * a.rate) / STRIDE
  // the heave: twice a stride, after each flipper's plant
  const heave = Math.sin(2 * ph - 0.6)
  const hump = Math.max(0, Math.sin(2 * ph - 1.2))
  const jiggle = Math.sin(2 * ph - 2.0)
  const pose: MorsaPose = {
    ...FROZEN,
    bob: a.body * (0.06 * Math.max(0, heave) - 0.01),
    heave: a.body * 0.07 * heave,
    pitch: a.body * 0.055 * heave,
    roll: a.body * 0.045 * Math.sin(ph),
    breath: 1 + a.body * 0.018 * jiggle,
    rear: a.body * 0.09 * hump,
    rearYaw: a.body * 0.08 * Math.sin(ph - 0.8),
    neck: a.head * (0.07 * Math.sin(2 * ph - 1.4) - 0.03),
    nod: a.head * 0.08 * Math.sin(2 * ph - 2.0),
    headYaw: headYaw + a.head * 0.06 * Math.sin(ph - 0.4),
    pad: a.whiskers * 0.02 * Math.sin(4 * ph),
    hind: [a.flippers * 0.12 * Math.sin(ph + 1.5), a.flippers * 0.12 * Math.sin(ph + 1.5 + Math.PI)],
    tail: a.body * 0.12 * Math.sin(ph),
  }
  if (!rig) return pose
  // each hand: lifted and carried forward over its swing, planted and drawn back under the body as it heaves
  const step = (o: number): V3 => {
    const q = ph - o
    const swing = Math.max(0, Math.sin(q))
    return [a.flippers * 0.16 * Math.cos(q + Math.PI), a.flippers * 0.13 * swing ** 1.5, 0]
  }
  const f = reachFore(rig, pose, [step(0), step(Math.PI)])
  return { ...pose, ...f, lift: [a.flippers * 0.05, a.flippers * 0.05] }
}

/** one idle (s, repeating) */
export const IDLE = 11
export const IDLE_T = { scratch: [2.2, 5.0] as [number, number], loll: [5.8, 8.6] as [number, number], grunt: 9.4 }

/**
 * Lounging (11 s, repeating): breathing (the barrel swelling), the moustache twitching now and then, a fore flipper up
 * to scratch the neck (2.2–5.0 s), a sleepy loll of the head to one side, nodding off (5.8–8.6 s) and a grunt (the
 * jaw dropping a little, the body jolting, 9.4 s).
 */
export function idlePose(t: number, headYaw = 0, a: MorsaAmount = MORSA_AMOUNT, rig?: MorsaRig): MorsaPose {
  const u = ((t % IDLE) + IDLE) % IDLE
  const breath = Math.sin((2 * Math.PI * t) / 4.2)
  const T = IDLE_T
  const scratch = keyed(
    [
      [T.scratch[0], 0],
      [T.scratch[0] + 0.6, 1],
      [T.scratch[1] - 0.6, 1],
      [T.scratch[1], 0],
    ],
    u,
  )
  const rub = scratch * Math.sin(2 * Math.PI * 3.2 * (u - T.scratch[0]))
  const loll = keyed(
    [
      [T.loll[0], 0],
      [T.loll[0] + 1.0, 1],
      [T.loll[1] - 0.7, 1],
      [T.loll[1] - 0.45, 0.2],
      [T.loll[1], 0],
    ],
    u,
  )
  const g = u - T.grunt
  const grunt = g > 0 && g < 0.5 ? Math.sin((g / 0.5) * Math.PI) : 0
  // the twitches: quick and small, at uneven gaps
  let twitch = 0
  for (const at of [0.8, 1.05, 4.4, 7.1, 10.2]) {
    const d = u - at
    if (d > 0 && d < 0.18) twitch = Math.max(twitch, Math.sin((d / 0.18) * Math.PI))
  }
  const pose: MorsaPose = {
    ...FROZEN,
    bob: a.body * (-0.005 * (1 - breath) + 0.012 * grunt),
    breath: 1 + a.body * (0.014 * breath + 0.02 * grunt),
    roll: a.body * 0.04 * scratch,
    neck: a.head * (0.02 * breath - 0.12 * loll + 0.04 * grunt),
    nod: a.head * (-0.22 * loll + 0.06 * grunt + 0.05 * scratch),
    headYaw: headYaw + a.head * (0.08 * Math.sin((2 * Math.PI * t) / 8.3) - 0.25 * scratch + 0.1 * loll),
    headRoll: a.head * (0.2 * loll - 0.12 * scratch),
    jaw: a.jaw * 0.14 * grunt,
    pad: a.whiskers * (0.06 * twitch + 0.03 * grunt),
    puff: a.body * 0.05 * grunt,
    hind: [a.flippers * 0.06 * Math.sin((2 * Math.PI * t) / 3.1), a.flippers * 0.06 * Math.sin((2 * Math.PI * t) / 3.1 + 1)],
    tail: a.body * 0.08 * Math.sin((2 * Math.PI * t) / 3.1),
  }
  if (!rig) return pose
  const f = reachFore(rig, pose, [
    [0, 0, 0],
    [0, 0, 0],
  ])
  // the left flipper comes up and forward to the neck's side and rubs
  const k = a.flippers * scratch
  return {
    ...pose,
    up: [f.up[0] * (1 - scratch) + k * 1.25, f.up[1]],
    lift: [k * 0.55, 0],
    low: [f.low[0] * (1 - scratch) + k * (0.9 + 0.25 * rub), f.low[1]],
    hand: [f.hand[0] * (1 - scratch) + k * 0.6, f.hand[1]],
  }
}

/** one dig (s) */
export const EAT = 8
/** the eat clip's key times (s): down at the sand; rooting; the gape and the slurp; up; chewing to */
export const EAT_T = { down: 1.3, root: [1.4, 2.7] as [number, number], open: 2.9, slurp: [3.0, 3.45] as [number, number], shut: 3.6, up: 4.6, chewTo: 6.8 }
/** how wide the mouth opens (rad at the jaw): the slurp's gape, and chewing */
const EAT_OPEN = { gape: 0.42, chew: 0.12 }

/**
 * Eating a clam: the head goes down until the moustache is in the sand (–1.3 s, the reach solved by forward
 * kinematics: MorsaRig.dig; C leans over its flippers), roots side to side with the bristles twitching (–2.7 s), the
 * mouth opens wide (–2.9 s) and slurps the paper clam out of the sand (–3.45 s, see the page), shuts, the head comes
 * up (–4.6 s) and chews (–6.8 s).
 */
export function eatPose(t: number, headYaw = 0, a: MorsaAmount = MORSA_AMOUNT, rig?: MorsaRig): MorsaPose {
  const u = (t * a.rate) % EAT
  const T = EAT_T
  const dig = rig?.dig ?? { pitch: 0, bob: 0, neck: -0.6, nod: -0.7, clam: [1.6, 0, 0] as V3 }
  const down = keyed(
    [
      [0.15, 0],
      [T.down, 1],
      [T.up - 0.8, 1],
      [T.up, 0],
    ],
    u,
  )
  const rootOn = smooth(T.root[0], T.root[0] + 0.2, u) * (1 - smooth(T.root[1] - 0.2, T.root[1], u))
  const rp = 2 * Math.PI * 1.6 * (u - T.root[0])
  const gape = keyed(
    [
      [T.open - 0.25, 0],
      [T.open, 1],
      [T.slurp[1], 0.85],
      [T.shut, 0],
    ],
    u,
  )
  const chewOn = smooth(T.up - 0.3, T.up + 0.1, u) * (1 - smooth(T.chewTo - 0.3, T.chewTo, u))
  const cp = 2 * Math.PI * 1.7 * (u - T.up)
  const chew = chewOn * (0.5 - 0.5 * Math.cos(cp))
  const breath = Math.sin((2 * Math.PI * t) / 4.2)
  const slurp = u > T.slurp[0] && u < T.slurp[1] + 0.2 ? Math.sin(((u - T.slurp[0]) / (T.slurp[1] + 0.2 - T.slurp[0])) * Math.PI) : 0
  // the head lifts a little off the sand for the gape, so the open mouth faces forward and the clam comes up into it
  const lift = keyed(
    [
      [T.open - 0.45, 0],
      [T.open - 0.05, 1],
      [T.shut, 1],
      [T.shut + 0.35, 0],
    ],
    u,
  )
  const pose: MorsaPose = {
    ...FROZEN,
    bob: a.body * (dig.bob * down - 0.005 * (1 - breath)),
    pitch: a.body * dig.pitch * down,
    breath: 1 + a.body * (0.01 * breath - 0.015 * slurp),
    neck: a.head * (dig.neck * down + 0.22 * lift * down + 0.025 * Math.sin(rp * 0.5) * rootOn),
    nod: a.head * (dig.nod * down + 0.42 * lift * down + 0.06 * Math.sin(rp) * rootOn - 0.04 * slurp),
    headYaw: headYaw * (1 - down) + a.head * 0.16 * Math.sin(rp) * rootOn,
    headRoll: a.head * 0.08 * Math.sin(rp + 0.7) * rootOn,
    jaw: a.jaw * (EAT_OPEN.gape * gape + EAT_OPEN.chew * chew),
    jawSide: a.jaw * 0.04 * chewOn * Math.sin(cp - 0.8),
    pad: a.whiskers * (0.07 * Math.sin(rp * 2.3) * rootOn + 0.05 * slurp + 0.03 * chew),
    puff: a.body * 0.04 * slurp,
    tail: a.body * 0.08 * Math.sin((2 * Math.PI * t) / 2.6),
  }
  if (!rig) return pose
  // the hands stay planted as the body tips (C)
  const f = reachFore(rig, pose, [
    [0, 0, 0],
    [0, 0, 0],
  ])
  return { ...pose, ...f }
}
/** the clam's journey (0 lying in the sand … 1 in the mouth) at clip time t, and whether it shows */
export function clamAt(t: number, rate = 1): { k: number; show: boolean } {
  const u = (t * rate) % EAT
  const T = EAT_T
  return { k: smooth(T.slurp[0], T.slurp[1], u), show: u < T.slurp[1] + 0.02 }
}

/** one bellow (s) */
export const BELLOW = 6.5
export const BELLOW_T = { up: 1.2, calls: [1.5, 2.6, 3.7] as number[], down: 5.4 }

/**
 * The bellow (a bull's call): the chest swells, the head is thrown back (–1.2 s), and three calls follow, each the
 * mouth opening wide with the neck's pouch puffed out and the body shuddering (–4.6 s); then the head comes down.
 */
export function bellowPose(t: number, headYaw = 0, a: MorsaAmount = MORSA_AMOUNT, rig?: MorsaRig): MorsaPose {
  const u = (t * a.rate) % BELLOW
  const T = BELLOW_T
  const up = keyed(
    [
      [0.2, 0],
      [T.up, 1],
      [T.down - 0.6, 1],
      [T.down, 0],
    ],
    u,
  )
  let call = 0
  for (const c of T.calls) {
    const d = u - c
    if (d < 0 || d > 0.95) continue
    call = Math.max(call, d < 0.25 ? Math.sin((d / 0.25) * (Math.PI / 2)) : d < 0.7 ? 1 : 1 - (d - 0.7) / 0.25)
  }
  const shudder = call * Math.sin(2 * Math.PI * 9 * u)
  const pose: MorsaPose = {
    ...FROZEN,
    bob: a.body * (0.02 * up + 0.004 * shudder),
    pitch: a.body * 0.06 * up,
    breath: 1 + a.body * (0.03 * up + 0.02 * call),
    neck: a.head * (0.32 * up + 0.04 * call),
    nod: a.head * (0.62 * up + 0.08 * call),
    headYaw: headYaw * (1 - up),
    headRoll: a.head * 0.03 * shudder,
    jaw: a.jaw * (0.12 * up + 0.42 * call),
    pad: a.whiskers * (0.04 * up + 0.04 * shudder),
    puff: a.body * (0.05 * up + 0.13 * call),
    tail: a.body * 0.1 * shudder,
  }
  if (!rig) return pose
  const f = reachFore(rig, pose, [
    [0, 0, 0],
    [0, 0, 0],
  ])
  return { ...pose, ...f }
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

/** Sets the rig's bones (in BONES order) to a pose; `pivots` are the rest pivots (the root's sits at its own). */
export function applyPose(bones: THREE.Bone[], pose: MorsaPose, pivots: V3[]) {
  const [root, rear, neck, pouch, head, jaw, pad] = bones as [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone]
  const R = pivots[0]!
  root.position.set(R[0] + pose.heave, R[1] + pose.bob, R[2])
  root.rotation.set(pose.roll, 0, pose.pitch)
  root.scale.set(1, pose.breath, 1 + (pose.breath - 1) * 0.8)
  rear.rotation.set(0, pose.rearYaw, pose.rear)
  neck.rotation.set(0, 0, pose.neck)
  pouch.scale.setScalar(1 + pose.puff)
  head.rotation.set(pose.headRoll, -pose.headYaw, pose.nod, 'YZX')
  jaw.rotation.set(0, pose.jawSide, -pose.jaw, 'YZX')
  pad.rotation.set(0, 0, pose.pad)
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? 1 : -1
    bones[UP_BONE + i]!.rotation.set(-side * pose.lift[i]!, 0, pose.up[i]!)
    bones[LOW_BONE + i]!.rotation.set(0, 0, pose.low[i]!)
    bones[HAND_BONE + i]!.rotation.set(0, 0, pose.hand[i]!)
    bones[HIND_BONE + i]!.rotation.set(side * pose.hind[i]! * 0.5, 0, pose.hind[i]!)
  }
  bones[TAIL_BONE]!.rotation.set(0, pose.tail, 0)
}
